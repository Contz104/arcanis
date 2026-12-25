/**
 * ARCANIS — The Arcane Vision Engine
 * Temporary Movement Visualization Module (Phase 03 — Milestone 03)
 *
 * Draws subtle image-space movement trails and directional center markers
 * directly inside the existing OverlayRenderingEngine (no duplicate overlay
 * canvas). Trails represent 2D image-space observation history only — NEVER
 * physical world distances.
 */

export const MODULE_META = Object.freeze({
  name: 'MovementVisualizer',
  milestone: 'Phase 03 — Milestone 03',
  implemented: true,
});

export class MovementVisualizer {
  /**
   * Draw bounded, subtle image-space movement trails for tracked objects.
   * @param {CanvasRenderingContext2D} ctx
   * @param {Array<object>} trackedObjects
   * @param {import('./overlay-coordinates.js').OverlayCoordinateManager} coordManager
   * @param {{ color?: string, maxTrailPoints?: number }} [options]
   */
  drawTrails(ctx, trackedObjects, coordManager, options = {}) {
    if (!ctx || !coordManager || !Array.isArray(trackedObjects) || trackedObjects.length === 0) {
      return 0;
    }

    let drawnTrails = 0;
    const strokeColor = options.color || '#00E5FF';
    const maxPts = Math.max(2, Math.min(18, Number(options.maxTrailPoints || 16)));

    for (const obj of trackedObjects) {
      const trail = Array.isArray(obj.trail) ? obj.trail.slice(-maxPts) : [];
      if (trail.length < 2) continue;

      // Project each image-space center point using the shared OverlayCoordinateManager
      const projectedPts = [];
      for (const pt of trail) {
        const proj = coordManager.project({ x: pt.x, y: pt.y, width: 1, height: 1 });
        if (proj) {
          projectedPts.push({ x: proj.x, y: proj.y });
        }
      }

      if (projectedPts.length < 2) continue;
      drawnTrails += 1;

      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(projectedPts[0].x, projectedPts[0].y);
      for (let i = 1; i < projectedPts.length; i += 1) {
        ctx.lineTo(projectedPts[i].x, projectedPts[i].y);
      }
      ctx.stroke();

      // Subtle anchor dot at latest projected image-space position
      const latest = projectedPts[projectedPts.length - 1];
      ctx.fillStyle = '#D4AF37';
      ctx.beginPath();
      if (typeof ctx.arc === 'function') {
        ctx.arc(latest.x, latest.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    return drawnTrails;
  }
}
