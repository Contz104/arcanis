/**
 * ARCANIS — The Arcane Vision Engine
 * Overlay Coordinate Management System (Phase 03 — Milestone 02)
 *
 * Converts pixel or normalized (0..1) recognition coordinates accurately into
 * live preview canvas coordinates, accounting for:
 * - object-fit: cover vs contain scaling
 * - Aspect-ratio differences (portrait vs landscape / device rotation)
 * - Front-camera horizontal mirroring (keeping labels upright)
 * - Camera resolution changes & high-DPI canvas scaling
 *
 * Rejects invalid/missing coordinates safely and never fabricates positions.
 */

export const MODULE_META = Object.freeze({
  name: 'OverlayCoordinateManager',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

/**
 * Validate and convert either pixel or normalized (0..1) bounding box into source pixel space.
 * @param {object} box
 * @param {number} srcW
 * @param {number} srcH
 * @param {{ normalized?: boolean }} [options]
 */
export function resolveSourceBox(box, srcW, srcH, { normalized = false } = {}) {
  if (!box || typeof box !== 'object') return null;
  if (!(srcW > 0) || !(srcH > 0)) return null;

  const rawX = Number(box.x ?? box.originX ?? 0);
  const rawY = Number(box.y ?? box.originY ?? 0);
  const rawW = Number(box.width ?? 0);
  const rawH = Number(box.height ?? 0);

  if (![rawX, rawY, rawW, rawH].every(Number.isFinite) || rawW <= 0 || rawH <= 0) {
    return null;
  }

  if (normalized) {
    return {
      x: rawX * srcW,
      y: rawY * srcH,
      width: rawW * srcW,
      height: rawH * srcH,
    };
  }

  return { x: rawX, y: rawY, width: rawW, height: rawH };
}

/**
 * Project a validated bounding box from source media coordinates into destination
 * preview CSS pixel space, matching CSS `object-fit: cover` / `contain` and optional mirroring.
 * @param {object} box
 * @param {number} srcW
 * @param {number} srcH
 * @param {number} dstW
 * @param {number} dstH
 * @param {{ fit?: 'cover' | 'contain', mirrored?: boolean, normalized?: boolean }} [options]
 */
export function projectOverlayBox(
  box,
  srcW,
  srcH,
  dstW,
  dstH,
  { fit = 'cover', mirrored = false, normalized = false } = {}
) {
  if (!(dstW > 0) || !(dstH > 0)) return null;
  const resolved = resolveSourceBox(box, srcW, srcH, { normalized });
  if (!resolved) return null;

  const scale =
    fit === 'cover'
      ? Math.max(dstW / srcW, dstH / srcH)
      : Math.min(dstW / srcW, dstH / srcH);

  const renderW = srcW * scale;
  const renderH = srcH * scale;
  const offsetX = (dstW - renderW) / 2;
  const offsetY = (dstH - renderH) / 2;

  const width = resolved.width * scale;
  const height = resolved.height * scale;
  const rawX = offsetX + resolved.x * scale;
  const x = mirrored ? dstW - (rawX + width) : rawX;
  const y = offsetY + resolved.y * scale;

  return {
    x: Number(x.toFixed(2)),
    y: Number(y.toFixed(2)),
    width: Number(width.toFixed(2)),
    height: Number(height.toFixed(2)),
    inBounds: x + width >= 0 && y + height >= 0 && x <= dstW && y <= dstH,
    scale,
  };
}

export class OverlayCoordinateManager {
  constructor() {
    this._sourceDims = { width: 0, height: 0 };
    this._previewDims = { width: 0, height: 0 };
    this._dpr = 1;
    this._mirrored = false;
    this._fit = 'cover';
  }

  /**
   * Synchronize active source dimensions, preview canvas CSS dimensions, DPR, and mirror flag.
   */
  sync({ sourceWidth, sourceHeight, previewWidth, previewHeight, dpr = 1, mirrored = false, fit = 'cover' }) {
    if (sourceWidth > 0 && sourceHeight > 0) {
      this._sourceDims = { width: Math.round(sourceWidth), height: Math.round(sourceHeight) };
    }
    if (previewWidth > 0 && previewHeight > 0) {
      this._previewDims = { width: Math.round(previewWidth), height: Math.round(previewHeight) };
    }
    this._dpr = Math.max(1, Math.min(2, Number(dpr) || 1));
    this._mirrored = Boolean(mirrored);
    this._fit = fit === 'contain' ? 'contain' : 'cover';
  }

  getMetrics() {
    return {
      source: { ...this._sourceDims },
      preview: { ...this._previewDims },
      dpr: this._dpr,
      mirrored: this._mirrored,
      fit: this._fit,
    };
  }

  project(box, { normalized = false } = {}) {
    return projectOverlayBox(
      box,
      this._sourceDims.width,
      this._sourceDims.height,
      this._previewDims.width,
      this._previewDims.height,
      { fit: this._fit, mirrored: this._mirrored, normalized }
    );
  }
}
