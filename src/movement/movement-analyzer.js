/**
 * ARCANIS — Movement Analysis Engine (Phase 04 — Milestone 02)
 *
 * Analyzes tracked object positions across actual frame timestamps in image-space
 * coordinates (normalized [0..1] and pixel coordinates).
 *
 * Strict honesty rules:
 * - Uses actual frame timestamps and positions only.
 * - Never claims real-world speed in metres/second without camera calibration.
 * - Applies configurable noise-suppression thresholds so tiny camera jitter is
 *   classified as Stationary rather than false movement.
 */

import { MODULE_STATUS, MOVEMENT_STATES } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'movement-analysis',
  name: 'Movement Analysis Engine',
  domain: 'movement',
  phase: 'Phase 04',
  milestone: 'P04-M02',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Image-space movement direction, displacement, pixel-rate estimation, stationary classification, and direction-change detection.',
  dependencies: ['tracking-engine'],
});

export const DEFAULT_MOVEMENT_OPTIONS = Object.freeze({
  enabled: true,
  stationaryThresholdNorm: 0.012, // ~1.2% of frame width/height per step
  stationarySpeedNormPerSec: 0.025, // ~2.5% of frame per second
  directionChangeAngleDeg: 48, // minimum heading turn to classify Changing Direction
  smoothingWindow: 4, // recent samples used to dampen detector jitter
});

function clampAngleDiffDeg(a, b) {
  let diff = Math.abs(a - b) % 360;
  if (diff > 180) diff = 360 - diff;
  return diff;
}

/**
 * Classify a 2D image-space velocity vector into practical movement states.
 */
export function classifyMovementDirection(vx, vy, { directionChanged = false } = {}) {
  if (directionChanged) return MOVEMENT_STATES.DIRECTION_CHANGING;
  const ax = Math.abs(vx);
  const ay = Math.abs(vy);
  if (ax < 1e-6 && ay < 1e-6) return MOVEMENT_STATES.STATIONARY;

  // Require dominant axis ratio (>= 1.25x) for cardinal direction, else generic Moving
  if (ax >= ay * 1.25) {
    return vx > 0 ? MOVEMENT_STATES.MOVING_RIGHT : MOVEMENT_STATES.MOVING_LEFT;
  }
  if (ay >= ax * 1.25) {
    return vy > 0 ? MOVEMENT_STATES.MOVING_DOWN : MOVEMENT_STATES.MOVING_UP;
  }
  return MOVEMENT_STATES.MOVING;
}

export class MovementAnalysisEngine {
  /**
   * @param {Partial<typeof DEFAULT_MOVEMENT_OPTIONS>} [options]
   */
  constructor(options = {}) {
    this.options = { ...DEFAULT_MOVEMENT_OPTIONS, ...options };
  }

  configure(patch = {}) {
    this.options = { ...this.options, ...patch };
  }

  /**
   * Analyze a single tracked object's bounded position history.
   * @param {object} track
   * @param {{ width: number, height: number }} [frameDimensions]
   */
  analyzeTrack(track, frameDimensions = { width: 640, height: 360 }) {
    const fw = Math.max(1, Number(frameDimensions?.width || 640));
    const fh = Math.max(1, Number(frameDimensions?.height || 360));
    const history = Array.isArray(track?.history) ? track.history : [];
    const currentPos = track?.currentPosition || (history.length > 0 ? history[history.length - 1] : null);
    const prevPos = history.length >= 2 ? history[history.length - 2] : track?.previousPosition || null;

    if (!this.options.enabled) {
      return {
        enabled: false,
        currentPosition: currentPos ? { x: currentPos.x, y: currentPos.y } : null,
        previousPosition: prevPos ? { x: prevPos.x, y: prevPos.y } : null,
        direction: MOVEMENT_STATES.INSUFFICIENT_DATA,
        status: 'Disabled',
        angleDeg: null,
        displacementNorm: 0,
        displacementPx: 0,
        speedNormPerSec: 0,
        speedPxPerSec: 0,
        speedUnit: 'px/s (image-space)',
        velocityNorm: { vx: 0, vy: 0 },
        directionChanged: false,
        historyLength: history.length,
        lastUpdatedAt: currentPos?.timestampMs || Date.now(),
      };
    }

    if (history.length < 2 || !currentPos || !prevPos) {
      return {
        enabled: true,
        currentPosition: currentPos ? { x: currentPos.x, y: currentPos.y } : null,
        previousPosition: prevPos ? { x: prevPos.x, y: prevPos.y } : null,
        direction: MOVEMENT_STATES.INSUFFICIENT_DATA,
        status: MOVEMENT_STATES.INSUFFICIENT_DATA,
        angleDeg: null,
        displacementNorm: 0,
        displacementPx: 0,
        speedNormPerSec: 0,
        speedPxPerSec: 0,
        speedUnit: 'px/s (image-space)',
        velocityNorm: { vx: 0, vy: 0 },
        directionChanged: false,
        historyLength: history.length,
        lastUpdatedAt: currentPos?.timestampMs || Date.now(),
      };
    }

    // Immediate step displacement (image-space)
    const stepDx = currentPos.x - prevPos.x;
    const stepDy = currentPos.y - prevPos.y;
    const stepDistNorm = Math.hypot(stepDx, stepDy);
    const stepPxX = stepDx * fw;
    const stepPxY = stepDy * fh;
    const stepDistPx = Math.hypot(stepPxX, stepPxY);
    const stepDtSec = Math.max(0.016, (currentPos.timestampMs - prevPos.timestampMs) / 1000);

    // Smoothed displacement over recent window to suppress detector jitter
    const winStartIdx = Math.max(0, history.length - Math.max(2, this.options.smoothingWindow));
    const winStart = history[winStartIdx];
    const winDx = currentPos.x - winStart.x;
    const winDy = currentPos.y - winStart.y;
    const winDistNorm = Math.hypot(winDx, winDy);
    const winDtSec = Math.max(0.016, (currentPos.timestampMs - winStart.timestampMs) / 1000);

    const vxNorm = winDx / winDtSec;
    const vyNorm = winDy / winDtSec;
    const speedNormPerSec = Math.hypot(vxNorm, vyNorm);
    const speedPxPerSec = Math.hypot(vxNorm * fw, vyNorm * fh);

    // Determine stationary vs moving using both net displacement and velocity thresholds
    const isMoving =
      (winDistNorm >= this.options.stationaryThresholdNorm || stepDistNorm >= this.options.stationaryThresholdNorm * 1.25) &&
      speedNormPerSec >= this.options.stationarySpeedNormPerSec;

    let angleDeg = null;
    let directionChanged = false;

    if (isMoving) {
      angleDeg = Number(((Math.atan2(vyNorm, vxNorm) * 180) / Math.PI).toFixed(1));

      // Detect significant direction change by comparing prior segment vs latest segment
      if (history.length >= 3) {
        const p2 = history[history.length - 1];
        const p1 = history[history.length - 2];
        const p0 = history[Math.max(0, history.length - 4)];
        const prevSegDx = p1.x - p0.x;
        const prevSegDy = p1.y - p0.y;
        const currSegDx = p2.x - p1.x;
        const currSegDy = p2.y - p1.y;
        const prevSegMag = Math.hypot(prevSegDx, prevSegDy);
        const currSegMag = Math.hypot(currSegDx, currSegDy);

        if (
          prevSegMag >= this.options.stationaryThresholdNorm &&
          currSegMag >= this.options.stationaryThresholdNorm * 0.85
        ) {
          const prevAngle = (Math.atan2(prevSegDy, prevSegDx) * 180) / Math.PI;
          const currAngle = (Math.atan2(currSegDy, currSegDx) * 180) / Math.PI;
          const turnDeg = clampAngleDiffDeg(currAngle, prevAngle);
          if (turnDeg >= this.options.directionChangeAngleDeg) {
            directionChanged = true;
          }
        }
      }
    }

    const direction = isMoving
      ? classifyMovementDirection(vxNorm, vyNorm, { directionChanged })
      : MOVEMENT_STATES.STATIONARY;

    const status = !isMoving
      ? MOVEMENT_STATES.STATIONARY
      : directionChanged
        ? MOVEMENT_STATES.DIRECTION_CHANGING
        : MOVEMENT_STATES.MOVING;

    return {
      enabled: true,
      currentPosition: { x: Number(currentPos.x.toFixed(4)), y: Number(currentPos.y.toFixed(4)) },
      previousPosition: { x: Number(prevPos.x.toFixed(4)), y: Number(prevPos.y.toFixed(4)) },
      direction,
      status,
      angleDeg,
      displacementNorm: Number(stepDistNorm.toFixed(4)),
      displacementPx: Number(stepDistPx.toFixed(1)),
      stepDtMs: Math.round(stepDtSec * 1000),
      speedNormPerSec: Number(speedNormPerSec.toFixed(4)),
      speedPxPerSec: Number(speedPxPerSec.toFixed(1)),
      speedUnit: 'px/s (image-space)',
      velocityNorm: {
        vx: Number(vxNorm.toFixed(4)),
        vy: Number(vyNorm.toFixed(4)),
      },
      directionChanged,
      historyLength: history.length,
      lastUpdatedAt: currentPos.timestampMs,
    };
  }
}
