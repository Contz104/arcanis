/**
 * ARCANIS — Tracking & Trajectory Prediction Overlay Renderer
 * Phase 04 — Milestone 04
 *
 * Renders distinct visual layers onto the shared Canvas 2D overlay without
 * clearing Phase 02 object detections or Phase 03 facial landmarks:
 * - Tracked object frame & temporary Tracking ID badge (`TRK-XXXX`)
 * - Actual movement trail (solid Electric Cyan #00E5FF polyline)
 * - Current position reticle & movement direction arrow
 * - Predicted short-term trajectory line (dashed Arcane Gold #D4AF37 or
 *   Mystic Purple #8B5CF6 when Uncertain) + predicted markers + uncertainty halo
 * - Movement status & prediction availability badges
 *
 * Aligns accurately with `object-fit: cover` and front-camera mirroring.
 */

import { MODULE_STATUS, MOVEMENT_STATES, PREDICTION_STATES, TRACKING_STATES } from '../utils/constants.js';
import { projectNormalizedBox } from '../detection/detection-overlay.js';
import { projectNormalizedPoint } from '../face/face-overlay.js';

export const OVERLAY_CONTRACT = Object.freeze({
  id: 'tracking-overlay',
  name: 'Tracking & Prediction Visualization',
  domain: 'tracking',
  phase: 'Phase 04',
  milestone: 'P04-M04',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Canvas 2D renderer for tracking boxes, movement trails, direction vectors, and short-term predicted trajectories.',
  dependencies: ['tracking-engine', 'movement-analysis', 'trajectory-prediction'],
});

export class TrackingOverlayRenderer {
  /**
   * Composite tracking & trajectory visuals onto an existing 2D context.
   * Does NOT call clearRect() so Phase 02 & Phase 03 overlays stay intact.
   */
  drawOnContext(ctx, tracks, options = {}) {
    if (!ctx || !Array.isArray(tracks) || tracks.length === 0) return false;

    const cw = Number(options.canvasWidth || ctx.canvas?.width || 640);
    const ch = Number(options.canvasHeight || ctx.canvas?.height || 360);
    const vw = Number(options.videoWidth || cw);
    const vh = Number(options.videoHeight || ch);
    const mirrored = Boolean(options.mirrored);
    const projOpts = { videoWidth: vw, videoHeight: vh, canvasWidth: cw, canvasHeight: ch, mirrored };

    const showTrails = options.showTrails !== false;
    const showPredictions = options.showPredictions !== false;
    const showDirectionArrows = options.showDirectionArrows !== false;
    const showTrackBoxes = options.showTrackBoxes !== false;
    const intensity = Math.max(0.25, Math.min(1, Number(options.intensity ?? 0.9)));

    ctx.save();
    ctx.globalAlpha = intensity;

    for (const trk of tracks) {
      if (!trk?.currentBox || trk.status === TRACKING_STATES.EXPIRED) continue;
      const isLost = trk.status === TRACKING_STATES.MISSING;
      const box = projectNormalizedBox(trk.currentBox, projOpts);
      const curPt = projectNormalizedPoint(trk.currentPosition, projOpts);
      if (!box || !curPt) continue;

      // 1. Actual Movement Trail (Solid Electric Cyan #00E5FF)
      if (showTrails && Array.isArray(trk.history) && trk.history.length >= 2) {
        ctx.save();
        ctx.setLineDash([]);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < trk.history.length; i++) {
          const p0 = projectNormalizedPoint(trk.history[i - 1], projOpts);
          const p1 = projectNormalizedPoint(trk.history[i], projOpts);
          if (!p0 || !p1) continue;
          const fade = 0.25 + 0.75 * (i / trk.history.length);
          ctx.strokeStyle = isLost ? `rgba(245, 158, 11, ${fade})` : `rgba(0, 229, 255, ${fade})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2. Predicted Short-Term Trajectory (Dashed Arcane Gold #D4AF37 or Mystic Purple #8B5CF6 if Uncertain)
      const pred = trk.prediction;
      if (showPredictions && pred?.available && Array.isArray(pred.points) && pred.points.length > 0 && !isLost) {
        const isUncertain = pred.state === PREDICTION_STATES.UNCERTAIN;
        const predColor = isUncertain ? '#8B5CF6' : '#D4AF37';

        ctx.save();
        ctx.strokeStyle = predColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(curPt.x, curPt.y);

        const projectedPred = [];
        for (const pt of pred.points) {
          const pp = projectNormalizedPoint(pt, projOpts);
          if (!pp) continue;
          projectedPred.push({ ...pp, uncNorm: pt.uncertaintyRadiusNorm });
          ctx.lineTo(pp.x, pp.y);
        }
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw uncertainty halos + predicted position markers
        for (let i = 0; i < projectedPred.length; i++) {
          const pp = projectedPred[i];
          const uncPx = Math.max(5, Math.min(48, Math.round(pp.uncNorm * Math.min(cw, ch))));

          // Translucent uncertainty indicator circle
          ctx.fillStyle = isUncertain ? 'rgba(139, 92, 246, 0.14)' : 'rgba(212, 175, 55, 0.12)';
          ctx.strokeStyle = isUncertain ? 'rgba(139, 92, 246, 0.55)' : 'rgba(212, 175, 55, 0.55)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, uncPx, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Predicted marker diamond/dot
          ctx.fillStyle = predColor;
          ctx.beginPath();
          ctx.arc(pp.x, pp.y, i === projectedPred.length - 1 ? 4 : 3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // 3. Tracking Bounding Box Accent (distinct from raw Phase 02 box)
      if (showTrackBoxes) {
        ctx.save();
        ctx.strokeStyle = isLost ? '#F59E0B' : '#00E5FF';
        ctx.lineWidth = isLost ? 1.8 : 1.5;
        if (isLost) ctx.setLineDash([5, 4]);
        ctx.strokeRect(box.x - 2, box.y - 2, box.width + 4, box.height + 4);
        ctx.restore();
      }

      // 4. Current Position Reticle + Movement Direction Vector Arrow
      ctx.save();
      ctx.fillStyle = isLost ? '#F59E0B' : '#00E5FF';
      ctx.beginPath();
      ctx.arc(curPt.x, curPt.y, 4, 0, Math.PI * 2);
      ctx.fill();

      if (
        showDirectionArrows &&
        !isLost &&
        trk.movement?.status &&
        trk.movement.status !== MOVEMENT_STATES.STATIONARY &&
        trk.movement.status !== MOVEMENT_STATES.INSUFFICIENT_DATA &&
        trk.movement.velocityNorm
      ) {
        const vx = (mirrored ? -1 : 1) * Number(trk.movement.velocityNorm.vx || 0);
        const vy = Number(trk.movement.velocityNorm.vy || 0);
        const mag = Math.hypot(vx, vy);
        if (mag > 0.005) {
          const arrowLen = Math.max(18, Math.min(44, Math.round(mag * 140)));
          const ux = vx / mag;
          const uy = vy / mag;
          const ex = curPt.x + ux * arrowLen;
          const ey = curPt.y + uy * arrowLen;

          ctx.strokeStyle = '#00E5FF';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(curPt.x, curPt.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();

          // Arrowhead
          const head = 7;
          const ang = Math.atan2(uy, ux);
          ctx.beginPath();
          ctx.moveTo(ex, ey);
          ctx.lineTo(ex - head * Math.cos(ang - 0.5), ey - head * Math.sin(ang - 0.5));
          ctx.lineTo(ex - head * Math.cos(ang + 0.5), ey - head * Math.sin(ang + 0.5));
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();

      // 5. Tracking ID + Movement Status + Prediction Badge (below bounding box)
      const moveLabel = isLost
        ? 'Tracking Lost'
        : trk.movement?.direction || MOVEMENT_STATES.INSUFFICIENT_DATA;
      let predTag = '';
      if (pred?.state === PREDICTION_STATES.AVAILABLE) {
        predTag = ` · Pred ${Math.round(pred.confidence * 100)}%`;
      } else if (pred?.state === PREDICTION_STATES.UNCERTAIN) {
        predTag = ' · Pred Uncertain';
      } else if (pred?.state === PREDICTION_STATES.INSUFFICIENT_DATA) {
        predTag = ' · Gathering History';
      }

      const badgeText = `${trk.trackingId} · ${moveLabel}${predTag}`;
      ctx.font = '600 11px monospace';
      const tw = ctx.measureText(badgeText).width;
      const padX = 6;
      const badgeH = 18;
      const bx = Math.max(2, Math.min(cw - tw - padX * 2 - 2, box.x));
      const by = Math.min(ch - badgeH - 2, box.y + box.height + 4);

      ctx.fillStyle = 'rgba(11, 11, 22, 0.9)';
      ctx.fillRect(bx, by, tw + padX * 2, badgeH);
      ctx.strokeStyle = isLost ? '#F59E0B' : pred?.state === PREDICTION_STATES.UNCERTAIN ? '#8B5CF6' : '#00E5FF';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, by, tw + padX * 2, badgeH);
      ctx.fillStyle = '#E6E6F0';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + padX, by + badgeH / 2 + 0.5);
    }

    ctx.restore();
    return true;
  }
}
