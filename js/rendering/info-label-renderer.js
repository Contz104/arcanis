/**
 * ARCANIS — The Arcane Vision Engine
 * Reusable Information Label Canvas Renderer (Phase 03 — Milestone 02)
 *
 * Formats and renders non-overlapping object labels with configurable elements
 * (Object ID, category, confidence %, status, optional timestamp), text size,
 * colors, background opacity, and truncation for narrow mobile viewports.
 */

export const MODULE_META = Object.freeze({
  name: 'InformationLabelRenderer',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

/**
 * Build a sanitized, truncated label string from actual detected object metadata.
 * @param {object} obj
 * @param {{
 *   showObjectId?: boolean,
 *   showConfidence?: boolean,
 *   showStatus?: boolean,
 *   showTimestamp?: boolean,
 *   maxChars?: number,
 * }} config
 */
export function buildLabelText(obj, config = {}) {
  if (!obj || typeof obj !== 'object') return '';
  const parts = [];

  if (config.showObjectId !== false && obj.id) {
    parts.push(String(obj.id));
  }
  if (obj.category) {
    parts.push(String(obj.category));
  }
  if (config.showConfidence !== false && typeof obj.confidencePct === 'number') {
    parts.push(`${obj.confidencePct}%`);
  }
  if (config.showStatus && obj.status) {
    parts.push(String(obj.status));
  }
  if (config.showTimestamp && obj.timestamp) {
    try {
      parts.push(new Date(obj.timestamp).toLocaleTimeString());
    } catch {
      // Skip invalid timestamp
    }
  }

  const raw = parts.join(' · ').replace(/[<>]/g, '').trim();
  const maxChars = Math.max(12, Number(config.maxChars || 42));
  return raw.length > maxChars ? `${raw.slice(0, maxChars - 1)}…` : raw;
}

export class InformationLabelRenderer {
  /**
   * Draw an upright, collision-free label pill near a projected bounding box.
   * Mutates `placedLabels` array to track occupied rectangles within the current frame.
   * @param {CanvasRenderingContext2D} ctx
   * @param {object} obj
   * @param {{ x: number, y: number, width: number, height: number }} box
   * @param {{ width: number, height: number }} bounds
   * @param {Array<{ x: number, y: number, w: number, h: number }>} placedLabels
   * @param {object} style
   */
  drawLabel(ctx, obj, box, bounds, placedLabels, style = {}) {
    const textSize = Math.max(10, Math.min(18, Number(style.textSize || 12)));
    const maxChars = bounds.width < 420 ? 28 : 44;
    const labelText = buildLabelText(obj, {
      showObjectId: style.showObjectId,
      showConfidence: style.showConfidence,
      showStatus: style.showStatus,
      showTimestamp: style.showTimestamp,
      maxChars,
    });
    if (!labelText) return null;

    ctx.font = `600 ${textSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.textBaseline = 'top';

    const padX = 7;
    const padY = 4;
    const labelH = textSize + padY * 2;
    const measuredW = typeof ctx.measureText === 'function' ? ctx.measureText(labelText).width : labelText.length * textSize * 0.6;
    const labelW = Math.min(Math.max(24, bounds.width - 8), measuredW + padX * 2);

    let lx = Math.max(4, Math.min(box.x, bounds.width - labelW - 4));
    let ly = box.y >= labelH + 4 ? box.y - labelH - 3 : box.y + 4;

    // Collision avoidance across already-placed labels in the current frame
    for (let pass = 0; pass < 3; pass += 1) {
      let collided = false;
      for (const prev of placedLabels) {
        const overlapsX = lx < prev.x + prev.w && lx + labelW > prev.x;
        const overlapsY = ly < prev.y + prev.h && ly + labelH > prev.y;
        if (overlapsX && overlapsY) {
          ly = Math.min(bounds.height - labelH - 4, prev.y + prev.h + 3);
          collided = true;
        }
      }
      if (!collided) break;
    }

    const rect = { x: lx, y: ly, w: labelW, h: labelH };
    placedLabels.push(rect);

    const bgAlpha = Math.max(0.2, Math.min(1, Number(style.labelBgOpacity ?? 0.86)));
    ctx.fillStyle = `rgba(11, 11, 22, ${bgAlpha})`;
    ctx.fillRect(lx, ly, labelW, labelH);

    ctx.strokeStyle = style.borderColor || '#D4AF37';
    ctx.lineWidth = 1;
    ctx.strokeRect(lx, ly, labelW, labelH);

    ctx.fillStyle = style.textColor || '#E6E6F0';
    ctx.fillText(labelText, lx + padX, ly + padY);

    return rect;
  }
}
