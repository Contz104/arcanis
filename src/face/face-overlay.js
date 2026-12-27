/**
 * ARCANIS — Facial Landmark & Cue Canvas 2D Overlay Renderer
 * Phase 03 — Milestone 02 & 03
 *
 * Projects normalized [0..1] face bounding boxes and 478 facial landmarks
 * using exact `object-fit: cover` alignment + front-camera horizontal mirroring.
 * Composites cleanly onto the shared Canvas 2D overlay without clearing
 * Phase 02 object bounding boxes.
 */

import { projectNormalizedBox } from '../detection/detection-overlay.js';

/**
 * Project a single normalized [0..1] landmark point onto an `object-fit: cover` canvas.
 */
export function projectNormalizedPoint(pt, { videoWidth, videoHeight, canvasWidth, canvasHeight, mirrored = false }) {
  if (!pt || videoWidth <= 0 || videoHeight <= 0 || canvasWidth <= 0 || canvasHeight <= 0) return null;
  const videoAspect = videoWidth / videoHeight;
  const canvasAspect = canvasWidth / canvasHeight;

  let drawW = canvasWidth;
  let drawH = canvasHeight;
  let offsetX = 0;
  let offsetY = 0;

  if (videoAspect > canvasAspect) {
    drawH = canvasHeight;
    drawW = canvasHeight * videoAspect;
    offsetX = (canvasWidth - drawW) / 2;
  } else {
    drawW = canvasWidth;
    drawH = canvasWidth / videoAspect;
    offsetY = (canvasHeight - drawH) / 2;
  }

  const nx = mirrored ? 1 - Number(pt.x) : Number(pt.x);
  return {
    x: offsetX + nx * drawW,
    y: offsetY + Number(pt.y) * drawH,
  };
}

export class FaceOverlayRenderer {
  /**
   * Draw face boxes, 478 landmark points, anatomical region connectors,
   * eye/mouth indicator boxes, and observable cue tags onto an existing 2D context.
   * Does NOT call clearRect() so it layers cleanly with Phase 02 object detection.
   */
  drawOnContext(ctx, faces, options = {}) {
    if (!ctx || !Array.isArray(faces) || faces.length === 0) return false;

    const cw = Number(options.canvasWidth || ctx.canvas?.width || 640);
    const ch = Number(options.canvasHeight || ctx.canvas?.height || 360);
    const vw = Number(options.videoWidth || cw);
    const vh = Number(options.videoHeight || ch);
    const mirrored = Boolean(options.mirrored);
    const projOpts = { videoWidth: vw, videoHeight: vh, canvasWidth: cw, canvasHeight: ch, mirrored };

    const showFaceBoxes = options.showFaceBoxes !== false;
    const showLandmarks = options.showLandmarks !== false;
    const showConnectors = options.showConnectors !== false;
    const showFaceOutline = options.showFaceOutline !== false;
    const showEyeMouthRegions = options.showEyeMouthRegions !== false;
    const showCueLabels = options.showCueLabels !== false;
    const pointSize = Math.max(1, Math.min(4, Number(options.pointSize ?? 1.6)));
    const intensity = Math.max(0.2, Math.min(1, Number(options.intensity ?? 0.85)));

    ctx.save();
    ctx.globalAlpha = intensity;

    for (const face of faces) {
      const box = projectNormalizedBox(face.boundingBox, projOpts);
      if (!box) continue;

      // 1. Face Bounding Box (Arcane Gold #D4AF37)
      if (showFaceBoxes) {
        ctx.strokeStyle = '#D4AF37';
        ctx.lineWidth = 2;
        ctx.strokeRect(box.x, box.y, box.width, box.height);

        const header = `${face.detectionId} · ${Math.round(face.confidence * 100)}%`;
        ctx.font = '600 11px monospace';
        const tw = ctx.measureText(header).width;
        const lx = Math.max(2, Math.min(cw - tw - 12, box.x));
        const ly = box.y >= 22 ? box.y - 20 : box.y + 4;
        ctx.fillStyle = 'rgba(11, 11, 22, 0.88)';
        ctx.fillRect(lx, ly, tw + 10, 18);
        ctx.strokeStyle = '#D4AF37';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx, ly, tw + 10, 18);
        ctx.fillStyle = '#D4AF37';
        ctx.textBaseline = 'middle';
        ctx.fillText(header, lx + 5, ly + 9);
      }

      const regions = face.regions;

      // 2. Face Outline Connector (Mystic Purple #8B5CF6)
      if (showFaceOutline && regions?.faceOutline?.length > 2) {
        this._drawPolyline(ctx, regions.faceOutline, projOpts, '#8B5CF6', 1.4, true);
      }

      // 3. Eye, Eyebrow, Nose & Mouth Connectors (Electric Cyan #00E5FF)
      if (showConnectors && regions) {
        this._drawPolyline(ctx, regions.leftEye, projOpts, '#00E5FF', 1.3, true);
        this._drawPolyline(ctx, regions.rightEye, projOpts, '#00E5FF', 1.3, true);
        this._drawPolyline(ctx, regions.leftEyebrow, projOpts, '#D4AF37', 1.2, false);
        this._drawPolyline(ctx, regions.rightEyebrow, projOpts, '#D4AF37', 1.2, false);
        this._drawPolyline(ctx, regions.nose, projOpts, '#8B5CF6', 1.1, false);
        this._drawPolyline(ctx, regions.mouthOuter, projOpts, '#00E5FF', 1.3, true);
      }

      // 4. Eye & Mouth Region Indicator Boxes
      if (showEyeMouthRegions && regions?.boxes) {
        ctx.strokeStyle = 'rgba(0, 229, 255, 0.55)';
        ctx.lineWidth = 1;
        for (const rBox of [regions.boxes.leftEye, regions.boxes.rightEye, regions.boxes.mouth]) {
          if (!rBox) continue;
          const p = projectNormalizedBox(rBox, projOpts);
          if (p) ctx.strokeRect(p.x, p.y, p.width, p.height);
        }
      }

      // 5. Landmark Points (subsampled every 2nd point on 478 mesh for crisp Android 60fps Canvas performance)
      if (showLandmarks && Array.isArray(face.landmarks)) {
        ctx.fillStyle = '#00E5FF';
        const step = face.landmarks.length > 200 ? 2 : 1;
        for (let i = 0; i < face.landmarks.length; i += step) {
          const pt = projectNormalizedPoint(face.landmarks[i], projOpts);
          if (!pt) continue;
          ctx.fillRect(pt.x - pointSize / 2, pt.y - pointSize / 2, pointSize, pointSize);
        }
      }

      // 6. Observable Cue Badges below face box
      if (showCueLabels && Array.isArray(face.cues) && face.cues.length > 0) {
        const text = face.cues.map((c) => c.label).slice(0, 3).join(' · ');
        ctx.font = '600 11px system-ui, -apple-system, sans-serif';
        const tw = ctx.measureText(text).width;
        const lx = Math.max(2, Math.min(cw - tw - 12, box.x));
        const ly = Math.min(ch - 20, box.y + box.height + 4);
        ctx.fillStyle = 'rgba(11, 11, 22, 0.88)';
        ctx.fillRect(lx, ly, tw + 10, 18);
        ctx.strokeStyle = '#8B5CF6';
        ctx.lineWidth = 1;
        ctx.strokeRect(lx, ly, tw + 10, 18);
        ctx.fillStyle = '#E6E6F0';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, lx + 5, ly + 9);
      }
    }

    ctx.restore();
    return true;
  }

  _drawPolyline(ctx, points, projOpts, color, width, closed) {
    if (!Array.isArray(points) || points.length < 2) return;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    let started = false;
    for (const pt of points) {
      const p = projectNormalizedPoint(pt, projOpts);
      if (!p) continue;
      if (!started) {
        ctx.moveTo(p.x, p.y);
        started = true;
      } else {
        ctx.lineTo(p.x, p.y);
      }
    }
    if (started && closed) ctx.closePath();
    if (started) ctx.stroke();
  }
}
