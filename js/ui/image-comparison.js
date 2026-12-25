/**
 * ARCANIS — The Arcane Vision Engine
 * Original vs. Processed Image Comparison Component (Phase 03 — Milestone 01)
 *
 * Supports both Side-by-Side layout and interactive Before/After Slider
 * comparison on the exact same source image, with touch-friendly controls
 * and a Reset Comparison action.
 */

export const MODULE_META = Object.freeze({
  name: 'ImageComparisonView',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

export class ImageComparisonView {
  /**
   * @param {{
   *   stageEl: HTMLElement | null,
   *   processedLayerEl: HTMLElement | null,
   *   sliderInputEl: HTMLInputElement | null,
   *   sliderWrapEl: HTMLElement | null,
   *   sliderReadoutEl: HTMLElement | null,
   *   modeBtnEl: HTMLButtonElement | null,
   *   resetBtnEl: HTMLButtonElement | null,
   * }} els
   */
  constructor(els = {}) {
    this.els = els;
    this.mode = 'side-by-side'; // 'side-by-side' | 'slider'
    this.position = 50;
    this._cleanups = [];
  }

  init() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._cleanups.push(() => el.removeEventListener(evt, fn));
    };

    on(this.els.modeBtnEl, 'click', () => {
      this.setMode(this.mode === 'side-by-side' ? 'slider' : 'side-by-side');
    });

    on(this.els.sliderInputEl, 'input', (e) => {
      this.setSliderPosition(Number(e.target.value));
    });

    on(this.els.resetBtnEl, 'click', () => {
      this.reset();
    });

    this.applyDomState();
  }

  setMode(nextMode) {
    this.mode = nextMode === 'slider' ? 'slider' : 'side-by-side';
    this.applyDomState();
  }

  setSliderPosition(pct) {
    const n = Number(pct);
    this.position = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 50;
    this.applyDomState();
  }

  reset() {
    this.mode = 'side-by-side';
    this.position = 50;
    this.applyDomState();
  }

  applyDomState() {
    if (this.els.stageEl) {
      this.els.stageEl.dataset.compareMode = this.mode;
    }
    if (this.els.modeBtnEl) {
      this.els.modeBtnEl.textContent =
        this.mode === 'side-by-side' ? 'Switch to Slider View' : 'Switch to Side-by-Side';
    }
    if (this.els.sliderWrapEl) {
      this.els.sliderWrapEl.hidden = this.mode !== 'slider';
    }
    if (this.els.sliderInputEl) {
      this.els.sliderInputEl.value = String(this.position);
    }
    if (this.els.sliderReadoutEl) {
      this.els.sliderReadoutEl.textContent = `Split: ${this.position}% Processed`;
    }
    if (this.els.processedLayerEl) {
      if (this.mode === 'slider') {
        const rightInset = 100 - this.position;
        this.els.processedLayerEl.style.clipPath = `inset(0 ${rightInset}% 0 0)`;
      } else {
        this.els.processedLayerEl.style.clipPath = 'none';
      }
    }
  }

  destroy() {
    for (const off of this._cleanups) off();
    this._cleanups = [];
  }
}
