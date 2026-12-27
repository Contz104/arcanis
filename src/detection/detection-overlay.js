/**
 * ARCANIS — Unified Canvas 2D Detection Overlay Renderer (Phase 02 — Milestone 04)
 *
 * Renders aligned bounding boxes, labels, confidence scores, and HUD markers
 * directly over the live <video> element without creating DOM nodes per object.
 *
 * Key guarantees:
 * - Exact `object-fit: cover` projection math from videoWidth×videoHeight to
 *   rendered canvas pixels across desktop, Android portrait/landscape, and fullscreen.
 * - Front-camera horizontal mirroring alignment (`mirrored === true`).
 * - 5 official visual styles: Standard | Minimal | Intelligence | Arcane HUD | Cyber HUD.
 */

import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'detection-overlay',
  name: 'Detection Overlay & Visual Feedback',
  domain: 'detection',
  phase: 'Phase 02',
  milestone: 'P02-M04',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Canvas 2D aspect-ratio-accurate bounding box, label, confidence, and 5-style Arcane HUD renderer.',
  dependencies: ['detection-engine'],
});

const STYLE_PALETTES = Object.freeze({
  standard: {
    people: '#00E5FF',
    animals: '#10F5A0',
    vehicles: '#D4AF37',
    default: '#8B5CF6',
    lineWidth: 2,
    cornersOnly: false,
    fillAlpha: 0.08,
  },
  minimal: {
    people: '#E6E6F0',
    animals: '#10F5A0',
    vehicles: '#D4AF37',
    default: '#9FA3C0',
    lineWidth: 1.5,
    cornersOnly: false,
    fillAlpha: 0,
  },
  intelligence: {
    people: '#D4AF37',
    animals: '#00E5FF',
    vehicles: '#8B5CF6',
    default: '#00E5FF',
    lineWidth: 2,
    cornersOnly: false,
    fillAlpha: 0.11,
  },
  'arcane-hud': {
    people: '#D4AF37',
    animals: '#8B5CF6',
    vehicles: '#00E5FF',
    default: '#00E5FF',
    lineWidth: 2.2,
    cornersOnly: true,
    fillAlpha: 0.1,
  },
  'cyber-hud': {
    people: '#00E5FF',
    animals: '#8B5CF6',
    vehicles: '#F59E0B',
    default: '#00E5FF',
    lineWidth: 2.2,
    cornersOnly: true,
    fillAlpha: 0.14,
  },
});

/**
 * Compute pixel rectangle on a canvas displaying an `object-fit: cover` video.
 * Handles portrait/landscape cropping and optional front-camera horizontal mirroring.
 */
export function projectNormalizedBox(normBox, { videoWidth, videoHeight, canvasWidth, canvasHeight, mirrored = false }) {
  if (videoWidth <= 0 || videoHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) {
    return null;
  }

  const videoAspect = videoWidth / videoHeight;
  const canvasAspect = canvasWidth / canvasHeight;

  let drawW = canvasWidth;
  let drawH = canvasHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > canvasAspect) {
    // Video is wider than container -> cropped horizontally
    drawH = canvasHeight;
    drawW = canvasHeight * videoAspect;
    offsetX = (canvasWidth - drawW) / 2;
  } else {
    // Video is taller than container -> cropped vertically
    drawW = canvasWidth;
    drawH = canvasWidth / videoAspect;
    offsetY = (canvasHeight - drawH) / 2;
  }

  const nx = mirrored ? 1 - (normBox.x + normBox.width) : normBox.x;
  const x = offsetX + nx * drawW;
  const y = offsetY + normBox.y * drawH;
  const width = normBox.width * drawW;
  const height = normBox.height * drawH;

  return {
    x: Math.round(x),
    y: Math.round(y),
    width: Math.round(width),
    height: Math.round(height),
  };
}

export class DetectionOverlayRenderer {
  constructor() {
    /** @type {HTMLCanvasElement | null} */
    this.canvas = null;
    /** @type {HTMLVideoElement | null} */
    this.video = null;
  }

  attach(canvas, video) {
    this.canvas = canvas || null;
    this.video = video || null;
  }

  clear() {
    if (!this.canvas || typeof this.canvas.getContext !== 'function') return;
    const ctx = this.canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  render(detections, options = {}) {
    if (!this.canvas || typeof this.canvas.getContext !== 'function') return false;

    const rect = this.canvas.getBoundingClientRect?.();
    const cw = Math.max(1, Math.round(rect?.width || this.canvas.width || 640));
    const ch = Math.max(1, Math.round(rect?.height || this.canvas.height || 360));
    if (this.canvas.width !== cw || this.canvas.height !== ch) {
      this.canvas.width = cw;
      this.canvas.height = ch;
    }

    const ctx = this.canvas.getContext('2d');
    if (!ctx) return false;
    ctx.clearRect(0, 0, cw, ch);

    if (!Array.isArray(detections) || detections.length === 0) return true;

    const vw = Number(options.videoWidth || this.video?.videoWidth || cw);
    const vh = Number(options.videoHeight || this.video?.videoHeight || ch);
    const mirrored = Boolean(options.mirrored);
    const styleId = options.style && STYLE_PALETTES[options.style] ? options.style : 'arcane-hud';
    const palette = STYLE_PALETTES[styleId];
    const intensity = Math.max(0.2, Math.min(1, Number(options.intensity ?? 0.85)));

    const showBoxes = options.showBoxes !== false;
    const showLabels = options.showLabels !== false;
    const showConfidence = options.showConfidence !== false;
    const showMarkers = options.showMarkers !== false;

    ctx.save();
    ctx.globalAlpha = intensity;

    for (const det of detections) {
      const box = projectNormalizedBox(det.boundingBox, {
        videoWidth: vw,
        videoHeight: vh,
        canvasWidth: cw,
        canvasHeight: ch,
        mirrored,
      });
      if (!box || box.width <= 2 || box.height <= 2) continue;

      const color = palette[det.group] || palette.default;

      if (showBoxes) {
        if (palette.fillAlpha > 0) {
          ctx.fillStyle = color;
          ctx.globalAlpha = intensity * palette.fillAlpha;
          ctx.fillRect(box.x, box.y, box.width, box.height);
          ctx.globalAlpha = intensity;
        }

        ctx.strokeStyle = color;
        ctx.lineWidth = palette.lineWidth;

        if (palette.cornersOnly) {
          this._drawCornerBrackets(ctx, box);
        } else {
          ctx.strokeRect(box.x, box.y, box.width, box.height);
        }
      }

      if (showMarkers) {
        const cx = box.x + box.width / 2;
        const cy = box.y + box.height / 2;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (showLabels) {
        const pct = showConfidence ? ` ${Math.round(det.confidence * 100)}%` : '';
        const text = `${det.displayLabel}${pct} · ${det.detectionId}`;
        ctx.font = '600 12px system-ui, -apple-system, sans-serif';
        const textW = ctx.measureText(text).width;
        const padX = 6;
        const labelH = 20;
        const lx = Math.max(2, Math.min(cw - textW - padX * 2 - 2, box.x));
        const ly = box.y >= labelH + 4 ? box.y - labelH - 2 : box.y + 4;

        ctx.fillStyle = 'rgba(11, 11, 22, 0.88)';
        ctx.fillRect(lx, ly, textW + padX * 2, labelH);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx, ly, textW + padX * 2, labelH);

        ctx.fillStyle = '#E6E6F0';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, lx + padX, ly + labelH / 2 + 0.5);
      }
    }

    ctx.restore();
    return true;
  }

  _drawCornerBrackets(ctx, { x, y, width, height }) {
    const len = Math.max(10, Math.min(24, Math.round(Math.min(width, height) * 0.25)));
    ctx.beginPath();
    // Top-left
    ctx.moveTo(x, y + len); ctx.lineTo(x, y); ctx.lineTo(x + len, y);
    // Top-right
    ctx.moveTo(x + width - len, y); ctx.lineTo(x + width, y); ctx.lineTo(x + width, y + len);
    // Bottom-right
    ctx.moveTo(x + width, y + height - len); ctx.lineTo(x + width, y + height); ctx.lineTo(x + width - len, y + height);
    // Bottom-left
    ctx.moveTo(x + len, y + height); ctx.lineTo(x, y + height); ctx.lineTo(x, y + height - len);
    ctx.stroke();
  }
}
