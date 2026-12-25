/**
 * ARCANIS — The Arcane Vision Engine
 * Camera Manager (Architectural Placeholder — Phase 01, Milestone 02)
 *
 * Will handle explicit user-activated WebRTC getUserMedia capture,
 * resolution constraints (480p-720p), and strict MediaStreamTrack teardown.
 */

export const MODULE_META = Object.freeze({
  name: 'CameraManager',
  milestone: 'Phase 01 — Milestone 02',
  implemented: false,
});

export class CameraManager {
  constructor() {
    this.stream = null;
  }
}
