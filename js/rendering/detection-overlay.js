/**
 * ARCANIS — The Arcane Vision Engine
 * Multi-Object Bounding Box & Label Canvas Renderer (Phase 02 — Milestone 02)
 *
 * Projects object bounding boxes accurately onto HTML5 Canvas 2D for both:
 * - Live camera overlays (matching CSS object-fit: cover & front-camera mirroring
 *   while keeping label text upright and readable).
 * - Uploaded static image previews (drawing image + overlays at fitted scale).
 */

export const MODULE_META = Object.freeze({
  name: 'DetectionOverlay',
  milestone: 'Phase 02 — Milestone 02',
  implemented: true,
});

const COLORS = Object.freeze({
  gold: '#D4AF37',
  cyan: '#00E5FF',
  purple: '#8B5CF6',
  bgLabel: 'rgba(11, 11, 22, 0.88)',
  text: '#E6E6F0',
});

/**
 * Compute projected bounding box coordinates for cover/contain fitting + optional horizontal mirror.
 * Exported for deterministic geometry testing.
 */
export function projectBoundingBox(box, srcW, srcH, dstW, dstH, { fit = 'cover', mirrored = false } = {}) {
  const scale =
    fit === 'cover'
      ? Math.max(dstW / srcW, dstH / srcH)
      : Math.min(dstW / srcW, dstH / srcH);

  const renderW = srcW * scale;
  const renderH = srcH * scale;
  const offsetX = (dstW - renderW) / 2;
  const offsetY = (dstH - renderH) / 2;

  const width = box.width * scale;
  const height = box.height * scale;
  const rawX = offsetX + box.x * scale;
  const x = mirrored ? dstW - (rawX + width) : rawX;
  const y = offsetY + box.y * scale;

  return { x, y, width, height };
}

export class DetectionOverlay {
  /**
   * Clear a Canvas 2D element completely.
   * @param {HTMLCanvasElement | null} canvas
   */
  clear(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  }

  /**
   * Render detected objects over the live camera preview canvas.
   * @param {HTMLCanvasElement | null} canvas
   * @param {Array<object>} objects
   * @param {{ width: number, height: number }} sourceDims
   * @param {{ mirrored?: boolean, maxDpr?: number }} [options]
   */
  renderLiveOverlay(canvas, objects, sourceDims, options = {}) {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width));
    const cssH = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, options.maxDpr || 1.5);

    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, cssW, cssH);

    this._drawObjects(ctx, objects, sourceDims, cssW, cssH, {
      fit: 'cover',
      mirrored: Boolean(options.mirrored),
    });

    ctx.restore();
  }

  /**
   * Render an uploaded image and its detected bounding boxes onto a preview canvas.
   * @param {HTMLCanvasElement | null} canvas
   * @param {HTMLImageElement} imageEl
   * @param {Array<object>} objects
   */
  renderStaticImageWithBoxes(canvas, imageEl, objects) {
    if (!canvas || !imageEl) return;
    const srcW = imageEl.naturalWidth || imageEl.width || 1;
    const srcH = imageEl.naturalHeight || imageEl.height || 1;

    // Fit cleanly into a responsive high-DPI canvas preserving aspect ratio
    const maxDim = 960;
    const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
    const drawW = Math.max(1, Math.round(srcW * ratio));
    const drawH = Math.max(1, Math.round(srcH * ratio));

    canvas.width = drawW;
    canvas.height = drawH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, drawW, drawH);
    ctx.drawImage(imageEl, 0, 0, drawW, drawH);

    if (Array.isArray(objects) && objects.length > 0) {
      this._drawObjects(ctx, objects, { width: srcW, height: srcH }, drawW, drawH, {
        fit: 'contain',
        mirrored: false,
      });
    }
  }

  _drawObjects(ctx, objects, sourceDims, dstW, dstH, projOpts) {
    if (!Array.isArray(objects) || objects.length === 0) return;

    const placedLabels = [];
    ctx.font = '600 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'top';

    for (let i = 0; i < objects.length; i += 1) {
      const obj = objects[i];
      const box = projectBoundingBox(
        obj.boundingBox,
        sourceDims.width,
        sourceDims.height,
        dstW,
        dstH,
        projOpts
      );

      // Skip boxes completely outside viewport crop
      if (box.x + box.width < 0 || box.y + box.height < 0 || box.x > dstW || box.y > dstH) {
        continue;
      }

      const strokeColor = i % 2 === 0 ? COLORS.gold : COLORS.cyan;

      // Translucent bounding border
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.strokeRect(box.x, box.y, box.width, box.height);

      // Subtle corner brackets
      const corner = Math.min(14, box.width * 0.25, box.height * 0.25);
      ctx.lineWidth = 3;
      this._drawCorner(ctx, box.x, box.y, corner, corner);
      this._drawCorner(ctx, box.x + box.width, box.y, -corner, corner);
      this._drawCorner(ctx, box.x, box.y + box.height, corner, -corner);
      this._drawCorner(ctx, box.x + box.width, box.y + box.height, -corner, -corner);

      // Non-overlapping label pill
      const labelText = obj.displayLabel || `${obj.id} · ${obj.category}`;
      const padX = 7;
      const labelH = 22;
      const textW = ctx.measureText(labelText).width;
      const labelW = Math.min(dstW - 8, textW + padX * 2);

      let lx = Math.max(4, Math.min(box.x, dstW - labelW - 4));
      let ly = box.y >= labelH + 4 ? box.y - labelH - 3 : box.y + 4;

      // Nudge downward cleanly if overlapping a previously placed label
      for (const prev of placedLabels) {
        const overlapsX = lx < prev.x + prev.w && lx + labelW > prev.x;
        const overlapsY = ly < prev.y + prev.h && ly + labelH > prev.y;
        if (overlapsX && overlapsY) {
          ly = Math.min(dstH - labelH - 4, prev.y + prev.h + 3);
        }
      }
      placedLabels.push({ x: lx, y: ly, w: labelW, h: labelH });

      ctx.fillStyle = COLORS.bgLabel;
      ctx.fillRect(lx, ly, labelW, labelH);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1;
      ctx.strokeRect(lx, ly, labelW, labelH);

      ctx.fillStyle = COLORS.text;
      ctx.fillText(labelText, lx + padX, ly + 5);
    }
  }

  _drawCorner(ctx, x, y, dx, dy) {
    ctx.beginPath();
    ctx.moveTo(x + dx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + dy);
    ctx.stroke();
  }
}
