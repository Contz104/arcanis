/**
 * ARCANIS — The Arcane Vision Engine
 * Modular Digital Overlay Rendering Engine (Phase 03 — Milestone 02)
 *
 * Independent Canvas 2D renderer sitting cleanly above both raw #camera-video
 * and processed #perception-canvas (so visual filters never distort overlay UI).
 * Uses dirty-flagged single requestAnimationFrame scheduling to avoid duplicate
 * loops and redundant redraws on Android devices.
 */

import { DEFAULT_OVERLAY_SETTINGS } from '../utils/constants.js';
import { OverlayCoordinateManager } from './overlay-coordinates.js';
import { InformationLabelRenderer } from './info-label-renderer.js';
import { MovementVisualizer } from './movement-visualizer.js';

export const MODULE_META = Object.freeze({
  name: 'OverlayRenderingEngine',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

const MAX_RENDERED_OBJECTS = 16;

export class OverlayRenderingEngine {
  /**
   * @param {{
   *   coordinateManager?: OverlayCoordinateManager,
   *   labelRenderer?: InformationLabelRenderer,
   * }} [deps]
   */
  constructor(deps = {}) {
    this.coordManager = deps.coordinateManager || new OverlayCoordinateManager();
    this.labelRenderer = deps.labelRenderer || new InformationLabelRenderer();
    this.movementVisualizer = deps.movementVisualizer || new MovementVisualizer();

    this._canvas = null;
    this._running = false;
    this._dirty = false;
    this._rafId = null;
    this._scanPhase = 0;

    this._framePayload = {
      objects: [],
      sourceDims: { width: 0, height: 0 },
      mirrored: false,
      maxDpr: 1.5,
      telemetry: {
        cameraStatus: 'STANDBY',
        recognitionStatus: 'IDLE',
        processingStatus: 'IDLE',
        objectCount: 0,
      },
      trackingOptions: {
        showTrails: false,
        showTrackingLabels: true,
        showTrackingStatus: true,
      },
      selectionOptions: {
        selectedIds: [],
        multiSelect: false,
      },
      settings: { ...DEFAULT_OVERLAY_SETTINGS },
    };

    this._lastStats = {
      renderedObjectsCount: 0,
      canvasSize: { width: 0, height: 0 },
      lastRenderMs: 0,
    };
  }

  attachCanvas(canvas) {
    this._canvas = canvas;
    this.markDirty();
  }

  start() {
    if (this._running) return;
    this._running = true;
    this.markDirty();
  }

  stop() {
    this._running = false;
    this._dirty = false;
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = null;
    this.clear();
  }

  clear() {
    if (!this._canvas) return;
    const ctx = this._canvas.getContext?.('2d');
    if (ctx) {
      ctx.clearRect(0, 0, this._canvas.width, this._canvas.height);
    }
    this._lastStats.renderedObjectsCount = 0;
  }

  /**
   * Update overlay source data and schedule a single batched rAF redraw.
   * @param {Partial<typeof this._framePayload>} nextPayload
   */
  setData(nextPayload = {}) {
    this._framePayload = {
      ...this._framePayload,
      ...nextPayload,
      telemetry: {
        ...this._framePayload.telemetry,
        ...(nextPayload.telemetry || {}),
      },
      trackingOptions: {
        ...this._framePayload.trackingOptions,
        ...(nextPayload.trackingOptions || {}),
      },
      selectionOptions: {
        ...this._framePayload.selectionOptions,
        ...(nextPayload.selectionOptions || {}),
      },
      settings: {
        ...this._framePayload.settings,
        ...(nextPayload.settings || {}),
      },
    };
    this.markDirty();
  }

  markDirty() {
    this._dirty = true;
    if (!this._running) return;
    if (this._rafId !== null) return;

    if (typeof requestAnimationFrame === 'function') {
      this._rafId = requestAnimationFrame(() => {
        this._rafId = null;
        if (this._dirty && this._running) {
          this._dirty = false;
          this.renderNow();
        }
      });
    } else {
      this._dirty = false;
      this.renderNow();
    }
  }

  /**
   * Synchronously render the current overlay snapshot onto the attached Canvas 2D.
   */
  renderNow() {
    if (!this._canvas) return this._lastStats;

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const { objects, sourceDims, mirrored, maxDpr, telemetry, trackingOptions, selectionOptions, settings } = this._framePayload;

    const rect =
      typeof this._canvas.getBoundingClientRect === 'function'
        ? this._canvas.getBoundingClientRect()
        : { width: this._canvas.width || 640, height: this._canvas.height || 480 };
    const cssW = Math.max(1, Math.round(rect.width || this._canvas.width || 640));
    const cssH = Math.max(1, Math.round(rect.height || this._canvas.height || 480));
    const rawDpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
    const dpr = Math.min(rawDpr, maxDpr || 1.5);

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (this._canvas.width !== targetW || this._canvas.height !== targetH) {
      this._canvas.width = targetW;
      this._canvas.height = targetH;
    }

    const ctx = this._canvas.getContext?.('2d');
    if (!ctx) return this._lastStats;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    if (!settings.visible) {
      ctx.restore();
      this._lastStats = {
        renderedObjectsCount: 0,
        canvasSize: { width: cssW, height: cssH },
        lastRenderMs: 0,
      };
      return this._lastStats;
    }

    ctx.globalAlpha = Math.max(0.2, Math.min(1, Number(settings.opacity ?? 0.92)));

    this.coordManager.sync({
      sourceWidth: sourceDims?.width || cssW,
      sourceHeight: sourceDims?.height || cssH,
      previewWidth: cssW,
      previewHeight: cssH,
      dpr,
      mirrored: Boolean(mirrored),
      fit: 'cover',
    });

    // 1. Optional HUD Corner Indicators & Visual Scan Line on Canvas
    if (settings.showHudOverlay && settings.showCornerIndicators) {
      this._drawCanvasCorners(ctx, cssW, cssH, settings.color);
    }

    if (settings.showHudOverlay && settings.showScanIndicator) {
      this._scanPhase = (this._scanPhase + 0.08) % 1;
      const scanY = 24 + this._scanPhase * Math.max(40, cssH - 64);
      ctx.strokeStyle = settings.secondaryColor || '#00E5FF';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(16, scanY);
      ctx.lineTo(cssW - 16, scanY);
      ctx.stroke();
    }

    // 2. Optional Image-Space Movement Trails (Phase 03 Milestone 03 — reuses same canvas)
    const safeObjects = Array.isArray(objects) ? objects.slice(0, MAX_RENDERED_OBJECTS) : [];
    if (trackingOptions?.showTrails) {
      this.movementVisualizer.drawTrails(ctx, safeObjects, this.coordManager, {
        color: settings.secondaryColor || '#00E5FF',
      });
    }

    // 3. Bounding Boxes, Target Selection Highlighting & Information Labels
    let drawnCount = 0;
    const placedLabels = [];
    const selectedIds = Array.isArray(selectionOptions?.selectedIds) ? selectionOptions.selectedIds : [];
    const selectedSet = new Set(selectedIds);
    const hasActiveSelection = selectedSet.size > 0;
    const baseAlpha = Math.max(0.2, Math.min(1, Number(settings.opacity ?? 0.92)));

    for (let i = 0; i < safeObjects.length; i += 1) {
      const obj = safeObjects[i];
      const box = this.coordManager.project(obj.boundingBox);
      if (!box || !box.inBounds) continue;

      const isSelected = selectedSet.has(obj.id);
      const isMissing = String(obj.status || '') === 'Temporarily Missing';
      const isMulti = isSelected && selectedSet.size > 1;
      const boxColor = isSelected
        ? isMulti
          ? '#8B5CF6'
          : '#D4AF37'
        : i % 2 === 0
          ? settings.color
          : settings.secondaryColor || settings.color;

      drawnCount += 1;
      ctx.globalAlpha = hasActiveSelection && !isSelected ? Math.max(0.25, baseAlpha * 0.52) : baseAlpha;

      if (settings.showBoxes || isSelected) {
        this._drawBoundingBox(ctx, box, {
          color: boxColor,
          thickness: isSelected ? Math.min(5, (settings.borderThickness || 2) + 1) : settings.borderThickness,
          style: isSelected ? 'brackets' : settings.style,
          selected: isSelected,
          multiSelected: isMulti,
          missing: isMissing,
          selectionIndex: isMulti ? selectedIds.indexOf(obj.id) + 1 : 0,
        });
      }

      if (settings.showLabels && trackingOptions?.showTrackingLabels !== false) {
        const displayObj = isSelected
          ? {
              ...obj,
              status: isMissing
                ? 'MISSING'
                : isMulti
                  ? `SELECTED #${selectedIds.indexOf(obj.id) + 1}`
                  : 'SELECTED',
            }
          : obj;
        this.labelRenderer.drawLabel(ctx, displayObj, box, { width: cssW, height: cssH }, placedLabels, {
          showObjectId: settings.showObjectId,
          showConfidence: settings.showConfidence,
          showStatus: isSelected || settings.showStatus || Boolean(obj.isTracked && trackingOptions?.showTrackingStatus),
          showTimestamp: settings.showTimestamp,
          textSize: settings.textSize,
          borderColor: isSelected ? '#00E5FF' : boxColor,
          labelBgOpacity: isSelected ? 0.94 : settings.labelBgOpacity,
        });
      }
    }
    ctx.globalAlpha = baseAlpha;

    // 3. Optional Bottom Telemetry Strip inside Canvas (only when camera live or objects drawn; never overlaps Camera Standby UI)
    const cameraIsLive = String(telemetry?.cameraStatus || '').toUpperCase() === 'LIVE';
    if (settings.showHudOverlay && settings.showBottomBar && cssW >= 240 && (cameraIsLive || drawnCount > 0)) {
      this._drawBottomTelemetryBar(ctx, cssW, cssH, telemetry, settings);
    }

    ctx.restore();

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._lastStats = {
      renderedObjectsCount: drawnCount,
      canvasSize: { width: cssW, height: cssH },
      lastRenderMs: Number(Math.max(0, end - start).toFixed(2)),
    };
    return this._lastStats;
  }

  getStats() {
    return { ...this._lastStats };
  }

  dispose() {
    this.stop();
    this._canvas = null;
  }

  _drawBoundingBox(ctx, box, { color, thickness, style, selected = false, multiSelected = false, missing = false } = {}) {
    const lw = Math.max(1, Math.min(5, Number(thickness || 2)));
    ctx.strokeStyle = color || '#D4AF37';

    // Selected target distinct visual emphasis (double outline + cyan/gold corner reticles)
    if (selected) {
      if (missing && typeof ctx.setLineDash === 'function') {
        ctx.setLineDash([6, 4]);
      }
      ctx.lineWidth = lw;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

      // Outer selection accent halo
      ctx.strokeStyle = multiSelected ? '#D4AF37' : '#00E5FF';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(box.x - 3, box.y - 3, box.width + 6, box.height + 6);

      // Bold corner markers
      const c = Math.min(18, box.width * 0.28, box.height * 0.28);
      ctx.strokeStyle = color || '#D4AF37';
      ctx.lineWidth = lw + 1.5;
      this._corner(ctx, box.x - 3, box.y - 3, c, c);
      this._corner(ctx, box.x + box.width + 3, box.y - 3, -c, c);
      this._corner(ctx, box.x - 3, box.y + box.height + 3, c, -c);
      this._corner(ctx, box.x + box.width + 3, box.y + box.height + 3, -c, -c);
      return;
    }

    if (style === 'minimal') {
      ctx.lineWidth = 1;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      return;
    }

    if (style === 'solid') {
      ctx.lineWidth = lw;
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      return;
    }

    if (style === 'cyber') {
      ctx.lineWidth = lw;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([6, 4]);
      ctx.strokeRect(box.x, box.y, box.width, box.height);
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      ctx.beginPath();
      ctx.moveTo(cx - 6, cy);
      ctx.lineTo(cx + 6, cy);
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx, cy + 6);
      ctx.stroke();
      return;
    }

    // Default 'brackets' Arcane HUD style
    ctx.lineWidth = Math.max(1, lw - 0.5);
    ctx.strokeRect(box.x, box.y, box.width, box.height);

    const c = Math.min(16, box.width * 0.25, box.height * 0.25);
    ctx.lineWidth = lw + 1;
    this._corner(ctx, box.x, box.y, c, c);
    this._corner(ctx, box.x + box.width, box.y, -c, c);
    this._corner(ctx, box.x, box.y + box.height, c, -c);
    this._corner(ctx, box.x + box.width, box.y + box.height, -c, -c);
  }

  _corner(ctx, x, y, dx, dy) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy);
    ctx.stroke();
  }

  _drawCanvasCorners(ctx, w, h, color) {
    ctx.strokeStyle = color || '#D4AF37';
    ctx.lineWidth = 1.5;
    const m = 22;
    const len = 10;
    this._corner(ctx, m, m, len, len);
    this._corner(ctx, w - m, m, -len, len);
    this._corner(ctx, m, h - m, len, -len);
    this._corner(ctx, w - m, h - m, -len, -len);
  }

  _drawBottomTelemetryBar(ctx, w, h, telemetry, settings) {
    const barH = 22;
    const y = h - barH - 6;
    const isNarrow = w < 480;
    let text =
      settings.density === 'compact' || isNarrow
        ? `CAM: ${telemetry.cameraStatus} · AI: ${telemetry.recognitionStatus} · OBJ: ${telemetry.objectCount}`
        : `CAM: ${telemetry.cameraStatus} · AI: ${telemetry.recognitionStatus} · PROC: ${telemetry.processingStatus} · OBJ: ${telemetry.objectCount}`;

    ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    const maxPillW = Math.max(80, w - 24);
    const maxTextW = Math.max(40, maxPillW - 18);
    const measure = (str) => (typeof ctx.measureText === 'function' ? ctx.measureText(str).width : str.length * 6);

    while (text.length > 6 && measure(text) > maxTextW) {
      text = `${text.slice(0, -2)}…`;
    }

    const textW = measure(text);
    const pillW = Math.min(maxPillW, textW + 18);
    const x = Math.max(12, w - pillW - 12);

    ctx.fillStyle = 'rgba(11, 11, 22, 0.78)';
    ctx.fillRect(x, y, pillW, barH);
    ctx.strokeStyle = settings.color || '#D4AF37';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, pillW, barH);

    ctx.fillStyle = '#E6E6F0';
    ctx.fillText(text, x + 9, y + barH / 2, maxTextW);
  }
}
