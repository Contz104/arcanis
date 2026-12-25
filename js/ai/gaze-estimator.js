/**
 * ARCANIS — The Arcane Vision Engine
 * Gaze Estimator (Architectural Placeholder — Phase 02)
 *
 * Will provide approximate calibrated gaze estimation and smoothing from
 * iris-to-socket relative offsets for Iris Tracking and Eye Tracking Challenge.
 */

export const MODULE_META = Object.freeze({
  name: 'GazeEstimator',
  milestone: 'Phase 02 — Core Vision',
  implemented: false,
});

export class GazeEstimator {
  constructor() {
    this.calibrated = false;
  }
}
