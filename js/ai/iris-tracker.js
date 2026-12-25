/**
 * ARCANIS — The Arcane Vision Engine
 * Iris Tracker (Architectural Placeholder — Phase 02)
 *
 * Will extract left and right iris landmarks (468-477), pupil center positions,
 * and iris radii from shared FaceProcessor output.
 */

export const MODULE_META = Object.freeze({
  name: 'IrisTracker',
  milestone: 'Phase 02 — Core Vision',
  implemented: false,
});

export class IrisTracker {
  constructor() {
    this.ready = false;
  }
}
