/**
 * ARCANIS — The Arcane Vision Engine
 * Face Processor (Architectural Placeholder — Phase 01)
 *
 * Will normalize raw MediaPipe Face Landmarker results into a shared
 * VisionFrame payload (bounding boxes, mirrored coordinates, multi-face IDs).
 */

export const MODULE_META = Object.freeze({
  name: 'FaceProcessor',
  milestone: 'Phase 01 — Milestone 03',
  implemented: false,
});

export class FaceProcessor {
  constructor() {
    this.lastFrame = null;
  }
}
