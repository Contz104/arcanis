/**
 * ARCANIS — The Arcane Vision Engine
 * Enhanced Visual Perception Dashboard View (Phase 03 — Milestone 01)
 *
 * Binds live camera processing controls, 8 visual presets, 6 enhancement sliders,
 * 13 standard + ARCANIS color filters, Sobel edge detection, visual clarity,
 * uploaded image comparison (side-by-side / slider), and PNG download cleanly.
 */

import {
  CAMERA_STATES,
  PERCEPTION_FILTERS,
  PERCEPTION_PRESETS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { ImageComparisonView } from './image-comparison.js';

export const MODULE_META = Object.freeze({
  name: 'VisualPerceptionView',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

export class VisualPerceptionView {
  /**
   * @param {{
   *   perceptionManager: import('../vision/visual-perception-manager.js').VisualPerceptionManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   * }} deps
   */
  constructor({ perceptionManager, stateManager, eventManager }) {
    this.manager = perceptionManager;
    this.stateManager = stateManager;
    this.eventManager = eventManager;

    this.elements = {};
    this.comparisonView = null;
    this._cleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // Status & Telemetry
      statusBadge: document.getElementById('perc-status-badge'),
      perfResVal: document.getElementById('perc-res-val'),
      perfMsVal: document.getElementById('perc-ms-val'),
      perfFpsVal: document.getElementById('perc-fps-val'),
      perfPresetVal: document.getElementById('perc-preset-val'),
      errorBanner: document.getElementById('perc-error-banner'),

      // Live Camera Processing Controls
      liveCanvas: document.getElementById('perception-canvas'),
      startBtn: document.getElementById('btn-perc-start'),
      pauseBtn: document.getElementById('btn-perc-pause'),
      stopBtn: document.getElementById('btn-perc-stop'),
      perfModeSelect: document.getElementById('select-perc-perf-mode'),

      // Profiles
      presetSelect: document.getElementById('select-perc-preset'),
      saveCustomBtn: document.getElementById('btn-perc-save-custom'),
      resetAllBtn: document.getElementById('btn-perc-reset-all'),

      // Enhancement Sliders
      brightnessSlider: document.getElementById('range-perc-brightness'),
      brightnessVal: document.getElementById('val-perc-brightness'),
      contrastSlider: document.getElementById('range-perc-contrast'),
      contrastVal: document.getElementById('val-perc-contrast'),
      saturationSlider: document.getElementById('range-perc-saturation'),
      saturationVal: document.getElementById('val-perc-saturation'),
      gammaSlider: document.getElementById('range-perc-gamma'),
      gammaVal: document.getElementById('val-perc-gamma'),
      exposureSlider: document.getElementById('range-perc-exposure'),
      exposureVal: document.getElementById('val-perc-exposure'),
      tempSlider: document.getElementById('range-perc-temp'),
      tempVal: document.getElementById('val-perc-temp'),

      // Clarity & Edge Detection
      sharpnessSlider: document.getElementById('range-perc-sharpness'),
      sharpnessVal: document.getElementById('val-perc-sharpness'),
      denoiseCheck: document.getElementById('check-perc-denoise'),
      edgeCheck: document.getElementById('check-perc-edge'),
      edgeSlider: document.getElementById('range-perc-edge-intensity'),
      edgeVal: document.getElementById('val-perc-edge-intensity'),

      // Color Filters
      filterSelect: document.getElementById('select-perc-filter'),
      filterIntensitySlider: document.getElementById('range-perc-filter-intensity'),
      filterIntensityVal: document.getElementById('val-perc-filter-intensity'),
      customTintBox: document.getElementById('perc-custom-tint-box'),
      customRSlider: document.getElementById('range-perc-tint-r'),
      customGSlider: document.getElementById('range-perc-tint-g'),
      customBSlider: document.getElementById('range-perc-tint-b'),

      // Image Upload & Original vs Processed Comparison
      uploadBtn: document.getElementById('btn-perc-upload-img'),
      uploadInput: document.getElementById('input-perc-upload'),
      downloadBtn: document.getElementById('btn-perc-download-img'),
      clearImgBtn: document.getElementById('btn-perc-clear-img'),
      compareEmpty: document.getElementById('perc-compare-empty'),
      compareWrap: document.getElementById('perc-compare-wrap'),
      compareStage: document.getElementById('perc-compare-stage'),
      compareProcessedLayer: document.getElementById('perc-compare-processed-layer'),
      compareModeBtn: document.getElementById('btn-perc-compare-mode'),
      compareResetBtn: document.getElementById('btn-perc-compare-reset'),
      compareSliderWrap: document.getElementById('perc-compare-slider-wrap'),
      compareSliderInput: document.getElementById('range-perc-compare-slider'),
      compareSliderReadout: document.getElementById('val-perc-compare-slider'),
      originalCanvas: document.getElementById('perc-original-canvas'),
      processedCanvas: document.getElementById('perc-processed-canvas'),
    };

    this._populateSelectors();

    this.manager.attachElements({
      videoEl: document.getElementById('camera-video'),
      liveOutputCanvas: this.elements.liveCanvas,
      originalImageCanvas: this.elements.originalCanvas,
      processedImageCanvas: this.elements.processedCanvas,
    });

    this.comparisonView = new ImageComparisonView({
      stageEl: this.elements.compareStage,
      processedLayerEl: this.elements.compareProcessedLayer,
      sliderInputEl: this.elements.compareSliderInput,
      sliderWrapEl: this.elements.compareSliderWrap,
      sliderReadoutEl: this.elements.compareSliderReadout,
      modeBtnEl: this.elements.compareModeBtn,
      resetBtnEl: this.elements.compareResetBtn,
    });
    this.comparisonView.init();

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    if (!this.elements.statusBadge) return;
    const p = state.perception;
    if (!p) return;

    const camActive = state.camera?.status === CAMERA_STATES.ACTIVE;
    const s = p.settings;

    // Status & Telemetry
    const statusVariant = p.liveActive
      ? p.livePaused
        ? 'warn'
        : 'ready'
      : p.status === 'ERROR'
        ? 'error'
        : 'muted';
    this.elements.statusBadge.textContent = p.status || 'IDLE';
    this.elements.statusBadge.className = `hud-status hud-status--${statusVariant}`;

    if (this.elements.perfResVal) {
      const r = p.processingResolution;
      this.elements.perfResVal.textContent = r?.width > 0 ? `${r.width}×${r.height}` : '—';
    }
    if (this.elements.perfMsVal) {
      this.elements.perfMsVal.textContent = p.lastProcessingMs > 0 ? `${p.lastProcessingMs} ms` : '—';
    }
    if (this.elements.perfFpsVal) {
      this.elements.perfFpsVal.textContent = p.liveActive && p.effectiveFps > 0 ? `${p.effectiveFps} FPS` : '—';
    }
    if (this.elements.perfPresetVal) {
      const label = PERCEPTION_PRESETS[s.presetId]?.label || s.presetId;
      this.elements.perfPresetVal.textContent = label;
    }
    if (this.elements.errorBanner) {
      this.elements.errorBanner.hidden = !p.lastError;
      this.elements.errorBanner.textContent = p.lastError || '';
    }

    // Live camera controls
    if (this.elements.startBtn) {
      this.elements.startBtn.disabled = !camActive || (p.liveActive && !p.livePaused);
    }
    if (this.elements.pauseBtn) {
      this.elements.pauseBtn.disabled = !p.liveActive;
      this.elements.pauseBtn.textContent = p.livePaused ? 'Resume' : 'Pause';
    }
    if (this.elements.stopBtn) {
      this.elements.stopBtn.disabled = !p.liveActive && !p.livePaused;
    }
    if (this.elements.perfModeSelect) {
      this.elements.perfModeSelect.value = p.performanceMode || 'balanced';
    }

    // Sync sliders & dropdowns
    if (this.elements.presetSelect) this.elements.presetSelect.value = s.presetId;
    this._syncRange(this.elements.brightnessSlider, this.elements.brightnessVal, s.brightness, String(s.brightness));
    this._syncRange(this.elements.contrastSlider, this.elements.contrastVal, s.contrast, String(s.contrast));
    this._syncRange(this.elements.saturationSlider, this.elements.saturationVal, s.saturation, String(s.saturation));
    this._syncRange(this.elements.gammaSlider, this.elements.gammaVal, s.gamma, s.gamma.toFixed(2));
    this._syncRange(this.elements.exposureSlider, this.elements.exposureVal, s.exposure, `${s.exposure > 0 ? '+' : ''}${s.exposure.toFixed(1)}`);
    this._syncRange(this.elements.tempSlider, this.elements.tempVal, s.temperature, String(s.temperature));
    this._syncRange(this.elements.sharpnessSlider, this.elements.sharpnessVal, s.sharpness, `${s.sharpness}%`);
    this._syncRange(this.elements.edgeSlider, this.elements.edgeVal, s.edgeIntensity, `${s.edgeIntensity}%`);
    this._syncRange(this.elements.filterIntensitySlider, this.elements.filterIntensityVal, s.filterIntensity, `${s.filterIntensity}%`);

    if (this.elements.denoiseCheck) this.elements.denoiseCheck.checked = Boolean(s.noiseReduction);
    if (this.elements.edgeCheck) this.elements.edgeCheck.checked = Boolean(s.edgeDetectionEnabled);
    if (this.elements.filterSelect) this.elements.filterSelect.value = s.filterId;
    if (this.elements.customTintBox) this.elements.customTintBox.hidden = s.filterId !== 'custom';
    if (this.elements.customRSlider) this.elements.customRSlider.value = String(s.customTint?.r ?? 0);
    if (this.elements.customGSlider) this.elements.customGSlider.value = String(s.customTint?.g ?? 0);
    if (this.elements.customBSlider) this.elements.customBSlider.value = String(s.customTint?.b ?? 0);

    // Uploaded image comparison visibility
    if (this.elements.compareEmpty) this.elements.compareEmpty.hidden = p.hasUploadedImage;
    if (this.elements.compareWrap) this.elements.compareWrap.hidden = !p.hasUploadedImage;
    if (this.elements.downloadBtn) this.elements.downloadBtn.disabled = !p.hasUploadedImage;
    if (this.elements.clearImgBtn) this.elements.clearImgBtn.disabled = !p.hasUploadedImage;
  }

  destroy() {
    for (const off of this._cleanups) off();
    this._cleanups = [];
    this.comparisonView?.destroy();
  }

  _populateSelectors() {
    if (this.elements.presetSelect) {
      this.elements.presetSelect.replaceChildren();
      for (const preset of Object.values(PERCEPTION_PRESETS)) {
        const opt = document.createElement('option');
        opt.value = preset.id;
        opt.textContent = preset.label;
        this.elements.presetSelect.appendChild(opt);
      }
    }

    if (this.elements.filterSelect) {
      this.elements.filterSelect.replaceChildren();
      for (const f of PERCEPTION_FILTERS) {
        const opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.label;
        this.elements.filterSelect.appendChild(opt);
      }
    }
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._cleanups.push(() => el.removeEventListener(evt, fn));
    };

    on(this.elements.startBtn, 'click', () => this.manager.startLiveProcessing());
    on(this.elements.pauseBtn, 'click', () => {
      const p = this.stateManager.getSlice('perception');
      if (p.livePaused) this.manager.resumeLiveProcessing();
      else this.manager.pauseLiveProcessing();
    });
    on(this.elements.stopBtn, 'click', () => this.manager.stopLiveProcessing('user'));
    on(this.elements.perfModeSelect, 'change', (e) => this.manager.setPerformanceMode(e.target.value));

    on(this.elements.presetSelect, 'change', (e) => this.manager.applyPreset(e.target.value));
    on(this.elements.saveCustomBtn, 'click', () => {
      this.manager.saveCustomPreset();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Custom visual processing profile saved locally.',
        variant: 'cyan',
      });
    });
    on(this.elements.resetAllBtn, 'click', () => {
      this.manager.resetSettings();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Visual perception controls reset to Natural View.',
        variant: 'warn',
      });
    });

    // Enhancement, Clarity & Edge Sliders
    on(this.elements.brightnessSlider, 'input', (e) => this.manager.updateSettings({ brightness: Number(e.target.value) }));
    on(this.elements.contrastSlider, 'input', (e) => this.manager.updateSettings({ contrast: Number(e.target.value) }));
    on(this.elements.saturationSlider, 'input', (e) => this.manager.updateSettings({ saturation: Number(e.target.value) }));
    on(this.elements.gammaSlider, 'input', (e) => this.manager.updateSettings({ gamma: Number(e.target.value) }));
    on(this.elements.exposureSlider, 'input', (e) => this.manager.updateSettings({ exposure: Number(e.target.value) }));
    on(this.elements.tempSlider, 'input', (e) => this.manager.updateSettings({ temperature: Number(e.target.value) }));
    on(this.elements.sharpnessSlider, 'input', (e) => this.manager.updateSettings({ sharpness: Number(e.target.value) }));
    on(this.elements.denoiseCheck, 'change', (e) => this.manager.updateSettings({ noiseReduction: e.target.checked }));
    on(this.elements.edgeCheck, 'change', (e) => this.manager.updateSettings({ edgeDetectionEnabled: e.target.checked }));
    on(this.elements.edgeSlider, 'input', (e) => this.manager.updateSettings({ edgeIntensity: Number(e.target.value) }));

    // Filters
    on(this.elements.filterSelect, 'change', (e) => this.manager.updateSettings({ filterId: e.target.value }));
    on(this.elements.filterIntensitySlider, 'input', (e) =>
      this.manager.updateSettings({ filterIntensity: Number(e.target.value) })
    );
    const updateTint = () => {
      this.manager.updateSettings({
        customTint: {
          r: Number(this.elements.customRSlider?.value || 0),
          g: Number(this.elements.customGSlider?.value || 0),
          b: Number(this.elements.customBSlider?.value || 0),
        },
      });
    };
    on(this.elements.customRSlider, 'input', updateTint);
    on(this.elements.customGSlider, 'input', updateTint);
    on(this.elements.customBSlider, 'input', updateTint);

    // Uploaded Image Processing & Download
    on(this.elements.uploadBtn, 'click', () => this.elements.uploadInput?.click());
    on(this.elements.uploadInput, 'change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const res = await this.manager.loadUploadedImage(file);
      if (res.ok) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `Image loaded locally (${res.width}×${res.height}) for visual perception processing.`,
          variant: 'cyan',
        });
      }
    });
    on(this.elements.downloadBtn, 'click', () => {
      const dataUrl = this.manager.exportProcessedImageDataUrl();
      if (!dataUrl) return;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `arcanis-perception-${Date.now()}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Processed image downloaded locally as PNG.',
        variant: 'cyan',
      });
    });
    on(this.elements.clearImgBtn, 'click', () => {
      this.manager.clearUploadedImage();
      this.comparisonView?.reset();
    });
  }

  _syncRange(inputEl, readoutEl, val, label) {
    if (inputEl) inputEl.value = String(val);
    if (readoutEl) readoutEl.textContent = label;
  }
}
