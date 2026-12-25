/**
 * ARCANIS — The Arcane Vision Engine
 * MediaPipe Face Landmarker Singleton (Architectural Placeholder — Phase 01)
 *
 * Architecture Rule: Exactly one shared FaceLandmarker instance serves all
 * ARCANIS modes so AI inference is never duplicated across features.
 */

export const MODULE_META = Object.freeze({
  name: 'FaceLandmarkerService',
  milestone: 'Phase 01 — Milestone 03',
  implemented: false,
});

export class FaceLandmarkerService {
  constructor() {
    this.instance = null;
  }
}
