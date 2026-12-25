/**
 * ARCANIS — The Arcane Vision Engine
 * Blink Detector (Architectural Placeholder — Phase 02)
 *
 * Will detect left-eye, right-eye, and simultaneous blink events using
 * MediaPipe blendshapes with Eye Aspect Ratio (EAR) fallback and debounce.
 */

export const MODULE_META = Object.freeze({
  name: 'BlinkDetector',
  milestone: 'Phase 02 — Core Vision',
  implemented: false,
});

export class BlinkDetector {
  constructor() {
    this.ready = false;
  }
}
