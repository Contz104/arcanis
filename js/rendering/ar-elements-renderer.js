/**
 * ARCANIS — The Arcane Vision Engine
 * AR Visual Elements Renderer (Phase 03 — Milestone 05)
 *
 * Renders modular 2D camera-space Augmented Reality visual components over the
 * live camera preview using HTML5 Canvas 2D and the shared OverlayCoordinateManager:
 *   A. Floating AR Information Callout Panels (auto-repositioned, individually hidable)
 *   B. AR Markers (object, tracking, selection, recognition & position indicators)
 *   C. Spatial Connection Lines (object-to-callout & multi-selected relationships)
 *   D. AR Grid (square, perspective, dots — adjustable opacity & size)
 *   E. Digital Labels (category, temporary ID, status, optional user annotation)
 *   F. Optional AR Effects (scan sweep, subtle glow, performance-capped particles,
 *      activation animation — fully honoring reduced-motion preferences)
 *
 * IMPORTANT: All positioning is 2D camera-space coordinate mapping only.
 * Never fabricates 3D world coordinates, physical depth, or real-world measurements.
 */

import { OverlayCoordinateManager } from './overlay-coordinates.js';
import { DEFAULT_AR_SETTINGS, TRACKING_STATUSES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'ARVisualElementsRenderer',
  milestone: 'Phase 03 — Milestone 05',
  implemented: true,
});

const PARTICLE_CAP_BY_PROFILE = Object.freeze({
  performance: 10,
  balanced: 22,
  quality: 36,
});

function hexToRgba(hex, alpha = 1) {
  const safeHex = typeof hex === 'string' && /^#[0-9a-fA-F]{6}$/.test(hex) ? hex : '#D4AF37';
  const r = parseInt(safeHex.slice(1, 3), 16);
  const g = parseInt(safeHex.slice(3, 5), 16);
  const b = parseInt(safeHex.slice(5, 7), 16);
  const a = Math.max(0, Math.min(1, Number(alpha) || 0));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function truncateText(text, maxLen = 28) {
  const str = String(text ?? '');
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

/**
 * Deterministic lightweight particle seeds so motion stays smooth without GC churn.
 */
function createParticleSeeds(count = 36) {
  const seeds = [];
  for (let i = 0; i < count; i += 1) {
    const t = (i + 1) * 1.6180339;
    seeds.push({
      xFrac: (t * 0.73) % 1,
      yFrac: (t * 0.41) % 1,
      speedX: ((i % 2 === 0 ? 1 : -1) * (0.008 + (i % 5) * 0.003)),
      speedY: -(0.014 + (i % 7) * 0.004),
      radius: 1.2 + (i % 3) * 0.7,
      phase: (i * 0.9) % (Math.PI * 2),
    });
  }
  return seeds;
}

function drawRoundedRect(ctx, x, y, w, h, r = 6) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

export class ARVisualElementsRenderer {
  constructor() {
    this.coords = new OverlayCoordinateManager();
    this._canvas = null;
    this._particleSeeds = createParticleSeeds(36);
  }

  /**
   * Attach a Canvas 2D element for AR rendering.
   * @param {HTMLCanvasElement | null} canvas
   */
  attach(canvas) {
    this._canvas = canvas || null;
  }

  detach() {
    if (this._canvas) {
      this.clear(this._canvas);
    }
    this._canvas = null;
  }

  /**
   * Clear the attached or provided canvas cleanly.
   * @param {HTMLCanvasElement | null} [canvas]
   */
  clear(canvas = this._canvas) {
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save();
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    }
    ctx.clearRect(0, 0, canvas.width || 0, canvas.height || 0);
    ctx.restore();
  }

  /**
   * Render one complete 2D camera-space AR frame.
   * @param {HTMLCanvasElement | null} canvas
   * @param {{
   *   objects?: Array<object>,
   *   selectedIds?: Array<string>,
   *   hiddenPanelIds?: Array<string>,
   *   sourceWidth?: number,
   *   sourceHeight?: number,
   *   previewWidth?: number,
   *   previewHeight?: number,
   *   dpr?: number,
   *   mirrored?: boolean,
   *   fit?: 'cover' | 'contain',
   *   settings?: object,
   *   reducedMotion?: boolean,
   *   performanceProfile?: 'performance' | 'balanced' | 'quality',
   *   elapsedMs?: number,
   *   activationProgress?: number,
   * }} payload
   */
  renderFrame(canvas = this._canvas, payload = {}) {
    const startMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    const emptyResult = {
      renderedObjectsCount: 0,
      lastRenderMs: 0,
      activeElements: [],
      placedCallouts: [],
      projectedObjects: [],
      particleCount: 0,
    };

    if (!canvas || typeof canvas.getContext !== 'function') {
      return emptyResult;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return emptyResult;

    const previewWidth = Math.max(0, Math.round(Number(payload.previewWidth) || canvas.clientWidth || 0));
    const previewHeight = Math.max(0, Math.round(Number(payload.previewHeight) || canvas.clientHeight || 0));
    if (previewWidth <= 0 || previewHeight <= 0) {
      this.clear(canvas);
      return emptyResult;
    }

    const dpr = clamp(Number(payload.dpr) || 1, 1, 2);
    const targetW = Math.round(previewWidth * dpr);
    const targetH = Math.round(previewHeight * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const settings = { ...DEFAULT_AR_SETTINGS, ...(payload.settings || {}) };
    const effectiveReducedMotion = Boolean(payload.reducedMotion || settings.reducedMotion);
    const elapsedMs = Math.max(0, Number(payload.elapsedMs) || 0);
    const activationProgress = clamp(
      payload.activationProgress === undefined ? 1 : Number(payload.activationProgress),
      0,
      1
    );
    const speed = effectiveReducedMotion ? 0 : clamp(Number(settings.animationSpeed) || 1, 0.25, 2.0);
    const intensity = clamp(Number(settings.effectIntensity) || 0.7, 0.1, 1.0);
    const glow = effectiveReducedMotion ? 0 : clamp(Number(settings.glowIntensity) || 0, 0, 1.0);
    const hudOpacity = clamp(Number(settings.hudOpacity) || 0.9, 0.2, 1.0);
    const accent = settings.accentColor || '#D4AF37';
    const secondary = settings.secondaryColor || '#00E5FF';

    const sourceWidth = Number(payload.sourceWidth) || previewWidth;
    const sourceHeight = Number(payload.sourceHeight) || previewHeight;
    this.coords.sync({
      sourceWidth,
      sourceHeight,
      previewWidth,
      previewHeight,
      dpr,
      mirrored: Boolean(payload.mirrored),
      fit: payload.fit === 'contain' ? 'contain' : 'cover',
    });

    const selectedSet = new Set(Array.isArray(payload.selectedIds) ? payload.selectedIds : []);
    const hiddenSet = new Set(Array.isArray(payload.hiddenPanelIds) ? payload.hiddenPanelIds : []);
    const rawObjects = Array.isArray(payload.objects) ? payload.objects : [];

    // Project real object bounding boxes into 2D preview coordinates
    const projectedObjects = [];
    for (const obj of rawObjects) {
      const box = obj?.currentBox || obj?.boundingBox;
      if (!box) continue;
      const projected = this.coords.project(box);
      if (!projected || !projected.inBounds) continue;

      const id = String(obj.trackingId || obj.id || '');
      if (!id) continue;

      projectedObjects.push({
        id,
        category: String(obj.category || 'Object'),
        confidencePct: typeof obj.confidencePct === 'number' ? obj.confidencePct : null,
        status: String(obj.status || obj.trackingStatus || 'Detected'),
        isSelected: selectedSet.has(id),
        isHiddenPanel: hiddenSet.has(id),
        box: projected,
        centerX: projected.x + projected.width / 2,
        centerY: projected.y + projected.height / 2,
      });
    }

    const activeElements = [];
    const placedCallouts = [];
    let particleCount = 0;

    ctx.save();
    if (typeof ctx.setTransform === 'function') {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    ctx.clearRect(0, 0, previewWidth, previewHeight);
    ctx.globalAlpha = hudOpacity;

    // 1. AR Grid Overlay
    if (settings.showGrid) {
      this._drawGrid(ctx, previewWidth, previewHeight, settings, accent, secondary);
      activeElements.push(`AR Grid (${settings.gridStyle})`);
    }

    // 2. Optional AR Visual Effects (Activation Ring, Scan Sweep, Floating Particles)
    if (settings.showEffects) {
      if (!effectiveReducedMotion && activationProgress < 1) {
        this._drawActivationEffect(ctx, previewWidth, previewHeight, activationProgress, accent, secondary);
        activeElements.push('AR Activation Animation');
      }

      if (settings.showScanAnimation) {
        this._drawScanAnimation(
          ctx,
          previewWidth,
          previewHeight,
          elapsedMs,
          speed,
          intensity,
          accent,
          secondary,
          effectiveReducedMotion
        );
        activeElements.push('Scanning Animation');
      }

      if (settings.showParticles && !effectiveReducedMotion) {
        const cap = PARTICLE_CAP_BY_PROFILE[payload.performanceProfile] || PARTICLE_CAP_BY_PROFILE.balanced;
        particleCount = this._drawParticles(
          ctx,
          previewWidth,
          previewHeight,
          elapsedMs,
          speed,
          intensity,
          cap,
          accent,
          secondary
        );
        if (particleCount > 0) {
          activeElements.push('Floating Particles');
        }
      }
    }

    // 3. Multi-Selected Spatial Relationship Lines
    if (settings.showConnectionLines) {
      const selectedObjects = projectedObjects.filter((item) => item.isSelected);
      if (selectedObjects.length >= 2) {
        this._drawSelectedRelationships(ctx, selectedObjects, accent, secondary, glow);
      }
    }

    // 4. AR Markers for each detected/tracked object
    if (settings.showMarkers && projectedObjects.length > 0) {
      for (const item of projectedObjects) {
        this._drawObjectMarker(ctx, item, {
          modeId: settings.modeId,
          accent,
          secondary,
          glow,
          elapsedMs,
          speed,
          intensity,
          reducedMotion: effectiveReducedMotion,
        });
      }
      activeElements.push('AR Markers');
    }

    // 5. Floating AR Information Callouts + Object-to-Panel Spatial Connection Lines
    if (settings.showFloatingPanels && projectedObjects.length > 0) {
      for (const item of projectedObjects) {
        if (item.isHiddenPanel) continue;
        const calloutRect = this._computeCalloutRect(item, previewWidth, previewHeight, placedCallouts, settings);
        if (!calloutRect) continue;
        placedCallouts.push({ id: item.id, ...calloutRect });

        if (settings.showConnectionLines) {
          this._drawCalloutConnection(ctx, item, calloutRect, item.isSelected ? '#D4AF37' : accent, glow);
        }

        this._drawFloatingCallout(ctx, item, calloutRect, {
          modeId: settings.modeId,
          accent,
          secondary,
          customAnnotation: settings.customAnnotation || '',
          glow,
        });
      }

      if (placedCallouts.length > 0) {
        activeElements.push('Floating AR Panels');
        if (settings.showConnectionLines) {
          activeElements.push('Spatial Connection Lines');
        }
      }
    } else if (settings.showConnectionLines && projectedObjects.filter((i) => i.isSelected).length >= 2) {
      activeElements.push('Spatial Connection Lines');
    }

    // 6. Digital Labels
    if (settings.showLabels && projectedObjects.length > 0) {
      for (const item of projectedObjects) {
        this._drawDigitalLabel(ctx, item, previewWidth, previewHeight, {
          accent,
          secondary,
          showStatus: !settings.showFloatingPanels || item.isHiddenPanel,
          customAnnotation: !settings.showFloatingPanels ? settings.customAnnotation || '' : '',
        });
      }
      activeElements.push('Digital Labels');
    }

    ctx.restore();

    const endMs = typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now();
    return {
      renderedObjectsCount: projectedObjects.length,
      lastRenderMs: Number(Math.max(0, endMs - startMs).toFixed(2)),
      activeElements,
      placedCallouts,
      projectedObjects,
      particleCount,
    };
  }

  // ---- Grid Rendering ----

  _drawGrid(ctx, w, h, settings, accent, secondary) {
    const gridOpacity = clamp(Number(settings.gridOpacity) || 0.24, 0.05, 0.8);
    const gridSize = clamp(Math.round(Number(settings.gridSize) || 44), 24, 96);
    const style = settings.gridStyle || 'square';

    ctx.save();
    ctx.lineWidth = 1;

    if (style === 'dots') {
      ctx.fillStyle = hexToRgba(accent, gridOpacity * 1.15);
      for (let y = gridSize / 2; y < h; y += gridSize) {
        for (let x = gridSize / 2; x < w; x += gridSize) {
          ctx.beginPath();
          ctx.arc(x, y, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (style === 'perspective') {
      // 2D perspective-style grid lines (visual HUD cue only, not 3D depth)
      const horizonY = h * 0.34;
      const vanishX = w * 0.5;
      ctx.strokeStyle = hexToRgba(accent, gridOpacity);

      // Horizontal bands tightening near horizon
      const rows = Math.max(4, Math.round((h - horizonY) / (gridSize * 0.85)));
      for (let i = 0; i <= rows; i += 1) {
        const t = i / rows;
        const y = horizonY + (h - horizonY) * (t * t);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Radiating rays from horizon midpoint
      const cols = Math.max(6, Math.round(w / gridSize));
      for (let i = -cols; i <= cols; i += 1) {
        const bottomX = vanishX + i * gridSize * 1.45;
        ctx.beginPath();
        ctx.moveTo(vanishX, horizonY);
        ctx.lineTo(bottomX, h);
        ctx.stroke();
      }

      // Subtle horizon hairline
      ctx.strokeStyle = hexToRgba(secondary, gridOpacity * 1.2);
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      ctx.lineTo(w, horizonY);
      ctx.stroke();
    } else {
      // Default square tactical grid
      ctx.strokeStyle = hexToRgba(accent, gridOpacity);
      ctx.beginPath();
      for (let x = gridSize; x < w; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
      }
      for (let y = gridSize; y < h; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();

      // Subtle intersection ticks
      ctx.strokeStyle = hexToRgba(secondary, gridOpacity * 1.25);
      for (let y = gridSize; y < h; y += gridSize * 2) {
        for (let x = gridSize; x < w; x += gridSize * 2) {
          ctx.beginPath();
          ctx.moveTo(x - 3, y);
          ctx.lineTo(x + 3, y);
          ctx.moveTo(x, y - 3);
          ctx.lineTo(x, y + 3);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  // ---- Optional AR Visual Effects ----

  _drawActivationEffect(ctx, w, h, progress, accent, secondary) {
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(w, h) * 0.55;
    const radius = maxR * progress;
    const alpha = (1 - progress) * 0.65;

    ctx.save();
    ctx.strokeStyle = hexToRgba(accent, alpha);
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = hexToRgba(secondary, alpha * 0.7);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  _drawScanAnimation(ctx, w, h, elapsedMs, speed, intensity, accent, secondary, reducedMotion) {
    const cycleMs = 3600 / Math.max(0.25, speed || 1);
    const posFrac = reducedMotion ? 0.5 : (elapsedMs % cycleMs) / cycleMs;
    const y = posFrac * h;
    const bandH = 32 * intensity;

    ctx.save();
    if (typeof ctx.createLinearGradient === 'function') {
      const grad = ctx.createLinearGradient(0, Math.max(0, y - bandH), 0, y);
      grad.addColorStop(0, hexToRgba(accent, 0));
      grad.addColorStop(1, hexToRgba(accent, 0.22 * intensity));
      ctx.fillStyle = grad;
      ctx.fillRect(0, Math.max(0, y - bandH), w, bandH);
    }

    ctx.strokeStyle = hexToRgba(secondary, 0.65 * intensity);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
    ctx.restore();
  }

  _drawParticles(ctx, w, h, elapsedMs, speed, intensity, cap, accent, secondary) {
    const count = Math.min(cap, this._particleSeeds.length);
    const tSec = (elapsedMs / 1000) * speed;

    ctx.save();
    for (let i = 0; i < count; i += 1) {
      const p = this._particleSeeds[i];
      const x = (((p.xFrac + tSec * p.speedX) % 1) + 1) % 1;
      const y = (((p.yFrac + tSec * p.speedY) % 1) + 1) % 1;
      const pulse = 0.45 + 0.55 * Math.sin(tSec * 2.1 + p.phase);
      const alpha = clamp(pulse * 0.55 * intensity, 0.08, 0.7);
      ctx.fillStyle = hexToRgba(i % 2 === 0 ? accent : secondary, alpha);
      ctx.beginPath();
      ctx.arc(x * w, y * h, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    return count;
  }

  // ---- AR Object Markers ----

  _drawObjectMarker(ctx, item, opts) {
    const { box, centerX, centerY, isSelected, status } = item;
    const { modeId, accent, secondary, glow, elapsedMs, speed, intensity, reducedMotion } = opts;
    const primaryColor = isSelected ? '#D4AF37' : accent;
    const ringRadius = clamp(Math.min(box.width, box.height) * 0.22, 12, 34);
    const pulse = reducedMotion ? 0 : Math.sin((elapsedMs / 480) * speed) * 2.5 * intensity;

    ctx.save();
    if (glow > 0) {
      ctx.shadowColor = hexToRgba(primaryColor, 0.65 * glow);
      ctx.shadowBlur = Math.round(glow * 12);
    }

    // Center crosshair / position indicator
    ctx.strokeStyle = hexToRgba(primaryColor, 0.85);
    ctx.lineWidth = isSelected ? 2 : 1.4;
    ctx.beginPath();
    ctx.moveTo(centerX - 6, centerY);
    ctx.lineTo(centerX + 6, centerY);
    ctx.moveTo(centerX, centerY - 6);
    ctx.lineTo(centerX, centerY + 6);
    ctx.stroke();

    // Animated ring or Arcane diamond sigil
    const rot = reducedMotion ? 0 : ((elapsedMs / 1600) * speed) % (Math.PI * 2);
    if (modeId === 'arcane') {
      ctx.save();
      ctx.translate(centerX, centerY);
      ctx.rotate(rot);
      const r = ringRadius + pulse;
      ctx.strokeStyle = hexToRgba(isSelected ? '#D4AF37' : '#8B5CF6', 0.88);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(r, 0);
      ctx.lineTo(0, r);
      ctx.lineTo(-r, 0);
      ctx.closePath();
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(secondary, 0.55);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (modeId !== 'minimal') {
      ctx.strokeStyle = hexToRgba(primaryColor, 0.78);
      ctx.lineWidth = isSelected ? 2 : 1.4;
      ctx.beginPath();
      ctx.arc(centerX, centerY, ringRadius + pulse, rot, rot + Math.PI * 1.35);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba(secondary, 0.55);
      ctx.beginPath();
      ctx.arc(centerX, centerY, Math.max(6, ringRadius * 0.62), -rot, -rot + Math.PI * 1.1);
      ctx.stroke();
    }

    // Selection halo / corner pins
    if (isSelected) {
      const pad = 4;
      ctx.strokeStyle = hexToRgba('#D4AF37', 0.92);
      ctx.lineWidth = 2;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([6, 4]);
      drawRoundedRect(ctx, box.x - pad, box.y - pad, box.width + pad * 2, box.height + pad * 2, 6);
      ctx.stroke();
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    }

    // Tracking / recognition status dot at top-right corner of box
    const statusColor =
      status === TRACKING_STATUSES.MISSING
        ? '#F59E0B'
        : status === TRACKING_STATUSES.NEW || status === TRACKING_STATUSES.REACQUIRED
          ? '#00E5FF'
          : '#22C55E';
    ctx.shadowBlur = 0;
    ctx.fillStyle = statusColor;
    ctx.beginPath();
    ctx.arc(box.x + box.width - 5, box.y + 5, 3.4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  // ---- Spatial Connection Lines ----

  _drawSelectedRelationships(ctx, selectedObjects, accent, secondary, glow) {
    ctx.save();
    ctx.strokeStyle = hexToRgba(secondary, 0.72);
    ctx.lineWidth = 1.4;
    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([5, 5]);
    if (glow > 0) {
      ctx.shadowColor = hexToRgba(secondary, 0.5 * glow);
      ctx.shadowBlur = Math.round(glow * 8);
    }

    for (let i = 0; i < selectedObjects.length - 1; i += 1) {
      const a = selectedObjects[i];
      const b = selectedObjects[i + 1];
      ctx.beginPath();
      ctx.moveTo(a.centerX, a.centerY);
      ctx.lineTo(b.centerX, b.centerY);
      ctx.stroke();

      // Midpoint indicator diamond
      const mx = (a.centerX + b.centerX) / 2;
      const my = (a.centerY + b.centerY) / 2;
      ctx.fillStyle = hexToRgba(accent, 0.9);
      ctx.beginPath();
      ctx.arc(mx, my, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
    ctx.restore();
  }

  _drawCalloutConnection(ctx, item, rect, color, glow) {
    const panelMidY = rect.y + rect.height / 2;
    const panelAnchorX = rect.x >= item.centerX ? rect.x : rect.x + rect.width;
    const objAnchorX =
      rect.x >= item.centerX
        ? clamp(item.box.x + item.box.width, item.centerX, panelAnchorX)
        : clamp(item.box.x, panelAnchorX, item.centerX);
    const objAnchorY = clamp(item.box.y + item.box.height * 0.25, item.box.y, item.box.y + item.box.height);
    const elbowX = (objAnchorX + panelAnchorX) / 2;

    ctx.save();
    ctx.strokeStyle = hexToRgba(color, 0.8);
    ctx.lineWidth = 1.3;
    if (glow > 0) {
      ctx.shadowColor = hexToRgba(color, 0.5 * glow);
      ctx.shadowBlur = Math.round(glow * 6);
    }

    ctx.beginPath();
    ctx.moveTo(objAnchorX, objAnchorY);
    ctx.lineTo(elbowX, panelMidY);
    ctx.lineTo(panelAnchorX, panelMidY);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(objAnchorX, objAnchorY, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---- Floating AR Callout Panels (Auto-Repositioned) ----

  _computeCalloutRect(item, viewW, viewH, placedCallouts, settings) {
    const hasNote = Boolean(settings.customAnnotation && settings.customAnnotation.trim());
    const panelW = clamp(Math.round(viewW * 0.34), 132, 186);
    const panelH = hasNote ? 66 : 52;
    const margin = 10;
    const topSafe = 46;
    const bottomSafe = 12;

    // Prefer right side of object; flip left if overflow; otherwise place above/below
    let x = item.box.x + item.box.width + 14;
    if (x + panelW > viewW - margin) {
      x = item.box.x - panelW - 14;
    }
    if (x < margin) {
      x = clamp(item.centerX - panelW / 2, margin, Math.max(margin, viewW - panelW - margin));
    }

    let y = clamp(item.box.y, topSafe, Math.max(topSafe, viewH - panelH - bottomSafe));

    // Avoid colliding with previously placed callout panels
    for (let attempts = 0; attempts < 5; attempts += 1) {
      const overlaps = placedCallouts.some(
        (other) =>
          x < other.x + other.width + 6 &&
          x + panelW + 6 > other.x &&
          y < other.y + other.height + 6 &&
          y + panelH + 6 > other.y
      );
      if (!overlaps) break;
      y += panelH + 8;
      if (y + panelH > viewH - bottomSafe) {
        y = topSafe;
      }
    }

    return {
      x: Math.round(clamp(x, margin, Math.max(margin, viewW - panelW - margin))),
      y: Math.round(clamp(y, topSafe, Math.max(topSafe, viewH - panelH - bottomSafe))),
      width: panelW,
      height: panelH,
    };
  }

  _drawFloatingCallout(ctx, item, rect, opts) {
    const { modeId, accent, secondary, customAnnotation, glow } = opts;
    const borderCol = item.isSelected ? '#D4AF37' : modeId === 'arcane' ? '#D4AF37' : accent;
    const confStr = item.confidencePct !== null ? `${item.confidencePct}%` : 'Unscored';

    ctx.save();
    if (glow > 0) {
      ctx.shadowColor = hexToRgba(borderCol, 0.35 * glow);
      ctx.shadowBlur = Math.round(glow * 8);
    }

    // Panel background
    ctx.fillStyle = 'rgba(11, 11, 22, 0.84)';
    ctx.strokeStyle = hexToRgba(borderCol, 0.85);
    ctx.lineWidth = item.isSelected ? 1.8 : 1.2;
    drawRoundedRect(ctx, rect.x, rect.y, rect.width, rect.height, 7);
    ctx.fill();
    ctx.stroke();

    // Accent bar on left edge
    ctx.shadowBlur = 0;
    ctx.fillStyle = borderCol;
    ctx.fillRect(rect.x + 1, rect.y + 6, 3, rect.height - 12);

    // Header: Category + ID
    ctx.fillStyle = '#E6E6F0';
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(truncateText(`${item.category} · ${item.id}`, 24), rect.x + 10, rect.y + 7);

    // Line 2: Confidence & Status
    ctx.fillStyle = secondary;
    ctx.font = '500 10px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(truncateText(`${confStr} · ${item.status}`, 26), rect.x + 10, rect.y + 23);

    // Line 3: 2D Space indicator or user annotation
    ctx.fillStyle = 'rgba(230, 230, 240, 0.72)';
    ctx.font = '400 9.5px system-ui, -apple-system, sans-serif';
    const boxLine = `2D Box ${Math.round(item.box.width)}×${Math.round(item.box.height)}px`;
    ctx.fillText(boxLine, rect.x + 10, rect.y + 37);

    if (customAnnotation && customAnnotation.trim()) {
      ctx.fillStyle = '#D4AF37';
      ctx.fillText(truncateText(`Note: ${customAnnotation.trim()}`, 26), rect.x + 10, rect.y + 50);
    }

    ctx.restore();
  }

  // ---- Digital Labels ----

  _drawDigitalLabel(ctx, item, viewW, viewH, opts) {
    const { accent, secondary, showStatus, customAnnotation } = opts;
    const textParts = [`${item.category}`, item.id];
    if (showStatus && item.status) textParts.push(item.status);
    if (customAnnotation && customAnnotation.trim()) textParts.push(customAnnotation.trim());
    const labelText = truncateText(textParts.join(' · '), 34);

    ctx.save();
    ctx.font = '600 10.5px system-ui, -apple-system, sans-serif';
    const measuredW = typeof ctx.measureText === 'function' ? ctx.measureText(labelText).width : labelText.length * 6.5;
    const pillW = Math.min(viewW - 16, Math.ceil(measuredW + 14));
    const pillH = 20;

    const x = clamp(item.box.x, 8, Math.max(8, viewW - pillW - 8));
    let y = item.box.y - pillH - 6;
    if (y < 42) {
      y = clamp(item.box.y + item.box.height + 6, 42, Math.max(42, viewH - pillH - 8));
    }

    ctx.fillStyle = 'rgba(11, 11, 22, 0.82)';
    ctx.strokeStyle = hexToRgba(item.isSelected ? '#D4AF37' : secondary || accent, 0.85);
    ctx.lineWidth = 1.1;
    drawRoundedRect(ctx, x, y, pillW, pillH, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = item.isSelected ? '#D4AF37' : '#E6E6F0';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, x + 7, y + pillH / 2 + 0.5);
    ctx.restore();
  }
}
