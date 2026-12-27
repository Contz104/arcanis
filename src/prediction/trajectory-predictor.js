/**
 * ARCANIS — Short-Term Trajectory Prediction Engine (Phase 04 — Milestone 03)
 *
 * Estimates short-term image-space positions based strictly on recent observed
 * tracking history and movement trends.
 *
 * Strict honesty & ethical boundaries:
 * - Represents short-term image-space movement estimates ONLY.
 * - Never claims destination, human intention, plans, or certainty.
 * - Explicitly reports Insufficient Tracking Data / Tracking Lost / Uncertain
 *   Prediction / Prediction Disabled instead of fabricating paths.
 */

import { MODULE_STATUS, MOVEMENT_STATES, PREDICTION_STATES, TRACKING_STATES } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'trajectory-prediction',
  name: 'Short-Term Trajectory Prediction',
  domain: 'prediction',
  phase: 'Phase 04',
  milestone: 'P04-M03',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Short-term image-space trajectory estimation with explicit uncertainty and insufficient-data states.',
  dependencies: ['movement-analysis'],
});

export const DEFAULT_PREDICTION_OPTIONS = Object.freeze({
  enabled: true,
  horizonSeconds: 1.2, // Configurable forecast window (0.5s – 3.0s)
  steps: 4, // Predicted future markers along the trajectory
  minHistoryPoints: 3, // Require >= 3 observed frames before predicting
  minObservationSpanMs: 220, // Minimum elapsed observation time
  coherenceThreshold: 0.55, // Below this -> Uncertain Prediction
});

function clamp01(v) {
  return Math.max(0, Math.min(1, Number(v)));
}

export class TrajectoryPredictionEngine {
  /**
   * @param {Partial<typeof DEFAULT_PREDICTION_OPTIONS>} [options]
   */
  constructor(options = {}) {
    this.options = { ...DEFAULT_PREDICTION_OPTIONS, ...options };
  }

  configure(patch = {}) {
    const next = { ...this.options, ...patch };
    next.horizonSeconds = Math.max(0.4, Math.min(3.5, Number(next.horizonSeconds ?? 1.2)));
    next.steps = Math.max(2, Math.min(8, Math.round(Number(next.steps ?? 4))));
    next.minHistoryPoints = Math.max(2, Math.min(10, Math.round(Number(next.minHistoryPoints ?? 3))));
    this.options = next;
  }

  /**
   * Generate a short-term image-space trajectory estimate for a tracked object.
   * @param {object} track
   * @param {object} movement - Output of MovementAnalysisEngine.analyzeTrack()
   */
  predictTrack(track, movement) {
    const scopeNote = 'Short-term image-space estimate only (not destination or intent).';

    if (!this.options.enabled) {
      return {
        state: PREDICTION_STATES.DISABLED,
        available: false,
        uncertain: false,
        confidence: 0,
        horizonSeconds: this.options.horizonSeconds,
        points: [],
        reason: 'Trajectory prediction is disabled by user control.',
        scopeNote,
      };
    }

    if (!track || track.status === TRACKING_STATES.MISSING || track.status === TRACKING_STATES.EXPIRED) {
      return {
        state: PREDICTION_STATES.TRACKING_LOST,
        available: false,
        uncertain: true,
        confidence: 0,
        horizonSeconds: this.options.horizonSeconds,
        points: [],
        reason: 'Object tracking is currently lost or expired.',
        scopeNote,
      };
    }

    const history = Array.isArray(track.history) ? track.history : [];
    if (history.length < this.options.minHistoryPoints) {
      return {
        state: PREDICTION_STATES.INSUFFICIENT_DATA,
        available: false,
        uncertain: true,
        confidence: 0,
        horizonSeconds: this.options.horizonSeconds,
        points: [],
        reason: `Requires at least ${this.options.minHistoryPoints} observed frames (${history.length} available).`,
        scopeNote,
      };
    }

    const recent = history.slice(-Math.min(6, history.length));
    const spanMs = recent[recent.length - 1].timestampMs - recent[0].timestampMs;
    if (spanMs < this.options.minObservationSpanMs) {
      return {
        state: PREDICTION_STATES.INSUFFICIENT_DATA,
        available: false,
        uncertain: true,
        confidence: 0,
        horizonSeconds: this.options.horizonSeconds,
        points: [],
        reason: 'Observation time span is too brief for short-term estimation.',
        scopeNote,
      };
    }

    const cur = recent[recent.length - 1];

    // Weighted average of recent segment velocities (newer segments weighted higher)
    let wSum = 0;
    let vxWeighted = 0;
    let vyWeighted = 0;
    const stepVelocities = [];

    for (let i = 1; i < recent.length; i++) {
      const a = recent[i - 1];
      const b = recent[i];
      const dtSec = Math.max(0.016, (b.timestampMs - a.timestampMs) / 1000);
      const svx = (b.x - a.x) / dtSec;
      const svy = (b.y - a.y) / dtSec;
      const weight = i; // linear recency weighting
      vxWeighted += svx * weight;
      vyWeighted += svy * weight;
      wSum += weight;
      stepVelocities.push({ vx: svx, vy: svy, mag: Math.hypot(svx, svy) });
    }

    const vx = wSum > 0 ? vxWeighted / wSum : 0;
    const vy = wSum > 0 ? vyWeighted / wSum : 0;
    const speedMag = Math.hypot(vx, vy);

    // Stationary short-term hold estimate (high stability, small uncertainty halo)
    if (movement?.status === MOVEMENT_STATES.STATIONARY || speedMag < 0.015) {
      const points = [];
      for (let s = 1; s <= this.options.steps; s++) {
        const offsetSeconds = Number(((this.options.horizonSeconds * s) / this.options.steps).toFixed(2));
        points.push({
          x: Number(clamp01(cur.x).toFixed(4)),
          y: Number(clamp01(cur.y).toFixed(4)),
          offsetSeconds,
          uncertaintyRadiusNorm: Number((0.012 + 0.008 * s).toFixed(4)),
        });
      }
      return {
        state: PREDICTION_STATES.AVAILABLE,
        available: true,
        uncertain: false,
        confidence: 0.78,
        coherence: 1,
        horizonSeconds: this.options.horizonSeconds,
        points,
        reason: 'Object appears stationary; short-term position expected near current coordinates.',
        scopeNote,
      };
    }

    // Measure directional coherence across recent steps (1 = perfectly steady heading, 0 = erratic)
    let dotAcc = 0;
    let dotCount = 0;
    for (const sv of stepVelocities) {
      if (sv.mag < 0.005) continue;
      const cosSim = (sv.vx * vx + sv.vy * vy) / (sv.mag * speedMag);
      dotAcc += Math.max(0, (cosSim + 1) / 2); // normalize [-1..1] -> [0..1]
      dotCount += 1;
    }
    const coherence = dotCount > 0 ? dotAcc / dotCount : 0.5;

    // Gentle acceleration trend (strongly damped to prevent overshoot)
    let ax = 0;
    let ay = 0;
    if (stepVelocities.length >= 2) {
      const prevV = stepVelocities[stepVelocities.length - 2];
      const lastV = stepVelocities[stepVelocities.length - 1];
      const avgDt = Math.max(0.05, spanMs / 1000 / stepVelocities.length);
      ax = Math.max(-0.35, Math.min(0.35, ((lastV.vx - prevV.vx) / avgDt) * 0.25));
      ay = Math.max(-0.35, Math.min(0.35, ((lastV.vy - prevV.vy) / avgDt) * 0.25));
    }

    const isUncertain = Boolean(movement?.directionChanged) || coherence < this.options.coherenceThreshold;
    const historyFactor = Math.min(1, history.length / 6);
    const rawConfidence = Math.max(0.18, Math.min(0.92, coherence * 0.75 + historyFactor * 0.2));
    const confidence = Number((isUncertain ? Math.min(0.48, rawConfidence * 0.7) : rawConfidence).toFixed(2));

    const points = [];
    for (let s = 1; s <= this.options.steps; s++) {
      const t = (this.options.horizonSeconds * s) / this.options.steps;
      // Apply mild damping if direction just changed so visual estimate stays conservative
      const damp = isUncertain ? 0.65 : 0.92;
      const px = clamp01(cur.x + vx * t * damp + 0.5 * ax * t * t * 0.5);
      const py = clamp01(cur.y + vy * t * damp + 0.5 * ay * t * t * 0.5);
      const baseUnc = isUncertain ? 0.032 : 0.016;
      const uncertaintyRadiusNorm = Number(Math.min(0.18, baseUnc + t * (isUncertain ? 0.045 : 0.022)).toFixed(4));

      points.push({
        x: Number(px.toFixed(4)),
        y: Number(py.toFixed(4)),
        offsetSeconds: Number(t.toFixed(2)),
        uncertaintyRadiusNorm,
      });
    }

    return {
      state: isUncertain ? PREDICTION_STATES.UNCERTAIN : PREDICTION_STATES.AVAILABLE,
      available: true,
      uncertain: isUncertain,
      confidence,
      coherence: Number(coherence.toFixed(2)),
      horizonSeconds: this.options.horizonSeconds,
      points,
      reason: isUncertain
        ? 'Recent direction change or irregular motion detected; estimate has higher uncertainty.'
        : 'Short-term linear trend projected from recent image-space positions.',
      scopeNote,
    };
  }
}
