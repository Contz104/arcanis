/**
 * ARCANIS — The Arcane Vision Engine
 * Digital Overlay Configuration Dashboard View (Phase 03 — Milestone 02)
 *
 * Binds live preview overlay controls, 8 real Overlay Presets, Bounding Box &
 * Information Label settings, Floating Panel configuration, Visual Indicators,
 * and Reset/Save Custom actions cleanly for Android and desktop screens.
 */

import {
  FLOATING_PANEL_TYPES,
  OVERLAY_PRESETS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { VisualIndicatorSystem } from './visual-indicators.js';
import { FloatingPanelSystem } from './floating-panels.js';

export const MODULE_META = Object.freeze({
  name: 'DigitalOverlayView',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

export class DigitalOverlayView {
  /**
   * @param {{
   *   overlayManager: import('../vision/digital-overlay-manager.js').DigitalOverlayManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   * }} deps
   */
  constructor({ overlayManager, stateManager, eventManager }) {
    this.manager = overlayManager;
    this.stateManager = stateManager;
    this.eventManager = eventManager;

    this.elements = {};
    this.indicatorSystem = new VisualIndicatorSystem();
    this.floatingPanels = new FloatingPanelSystem({
      onClosePanel: (id) => this.manager.closeFloatingPanel(id),
    });
    this._cleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      visionCanvas: document.getElementById('vision-canvas'),
      floatingContainer: document.getElementById('camera-floating-panels'),
      indicatorContainer: document.getElementById('overlay-visual-indicators'),

      // Status & Readouts
      statusBadge: document.getElementById('ovl-status-badge'),
      presetVal: document.getElementById('ovl-preset-val'),
      objCountVal: document.getElementById('ovl-obj-count'),
      canvasSizeVal: document.getElementById('ovl-canvas-size'),
      renderMsVal: document.getElementById('ovl-render-ms'),

      // Master controls & presets
      toggleVisibleBtn: document.getElementById('btn-ovl-toggle-visible'),
      toggleEngineBtn: document.getElementById('btn-ovl-toggle-engine'),
      presetSelect: document.getElementById('select-ovl-preset'),
      saveCustomBtn: document.getElementById('btn-ovl-save-custom'),
      resetBtn: document.getElementById('btn-ovl-reset'),

      // Bounding box & style controls
      showBoxesCheck: document.getElementById('check-ovl-boxes'),
      styleSelect: document.getElementById('select-ovl-style'),
      colorSelect: document.getElementById('select-ovl-color'),
      opacitySlider: document.getElementById('range-ovl-opacity'),
      opacityVal: document.getElementById('val-ovl-opacity'),
      thicknessSlider: document.getElementById('range-ovl-thickness'),
      thicknessVal: document.getElementById('val-ovl-thickness'),

      // Label settings
      showLabelsCheck: document.getElementById('check-ovl-labels'),
      showIdCheck: document.getElementById('check-ovl-obj-id'),
      showConfCheck: document.getElementById('check-ovl-confidence'),
      showStatusCheck: document.getElementById('check-ovl-status'),
      showTimeCheck: document.getElementById('check-ovl-timestamp'),
      textSizeSlider: document.getElementById('range-ovl-text-size'),
      textSizeVal: document.getElementById('val-ovl-text-size'),

      // HUD & Indicators settings
      showHudCheck: document.getElementById('check-ovl-hud'),
      showBottomBarCheck: document.getElementById('check-ovl-bottom-bar'),
      showScanCheck: document.getElementById('check-ovl-scan'),
      showIndicatorsCheck: document.getElementById('check-ovl-indicators'),
      densitySelect: document.getElementById('select-ovl-density'),

      // Floating panel controls
      showPanelsCheck: document.getElementById('check-ovl-panels'),
      panelExpandedCheck: document.getElementById('check-ovl-panel-expanded'),
      panelPositionSelect: document.getElementById('select-ovl-panel-pos'),
      reopenPanelsBtn: document.getElementById('btn-ovl-reopen-panels'),
      panelCheckboxes: Array.from(document.querySelectorAll('[data-ovl-panel]')),
    };

    this._populatePresets();

    if (this.elements.visionCanvas) {
      this.manager.attachCanvas(this.elements.visionCanvas);
    }
    this.indicatorSystem.attachContainer(this.elements.indicatorContainer);
    this.floatingPanels.attachContainer(this.elements.floatingContainer);

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    if (!this.elements.statusBadge) return;
    const ovl = state.overlay;
    if (!ovl) return;
    const s = ovl.settings;

    // Visual Indicators & Floating Panels
    this.indicatorSystem.render(state, { visible: s.visible && s.showIndicators });
    this.floatingPanels.render(state);

    // Status & Telemetry
    const badgeVariant = !ovl.running ? 'muted' : s.visible ? 'ready' : 'warn';
    this.elements.statusBadge.textContent = !ovl.running ? 'STOPPED' : s.visible ? 'ACTIVE' : 'HIDDEN';
    this.elements.statusBadge.className = `hud-status hud-status--${badgeVariant}`;

    if (this.elements.presetVal) {
      this.elements.presetVal.textContent = OVERLAY_PRESETS[s.presetId]?.label || s.presetId;
    }
    if (this.elements.objCountVal) {
      this.elements.objCountVal.textContent = String(ovl.renderedObjectsCount || 0);
    }
    if (this.elements.canvasSizeVal) {
      const sz = ovl.canvasSize;
      this.elements.canvasSizeVal.textContent = sz?.width > 0 ? `${sz.width}×${sz.height}` : '—';
    }
    if (this.elements.renderMsVal) {
      this.elements.renderMsVal.textContent = `${ovl.lastRenderMs || 0} ms`;
    }

    // Master buttons
    if (this.elements.toggleVisibleBtn) {
      this.elements.toggleVisibleBtn.textContent = s.visible ? 'Overlay: Visible' : 'Overlay: Hidden';
      this.elements.toggleVisibleBtn.setAttribute('aria-pressed', String(s.visible));
    }
    if (this.elements.toggleEngineBtn) {
      this.elements.toggleEngineBtn.textContent = ovl.running ? 'Stop Renderer' : 'Start Renderer';
    }
    if (this.elements.presetSelect) this.elements.presetSelect.value = s.presetId;

    // Sync controls
    this._syncCheck(this.elements.showBoxesCheck, s.showBoxes);
    if (this.elements.styleSelect) this.elements.styleSelect.value = s.style;
    if (this.elements.colorSelect) this.elements.colorSelect.value = s.color;
    this._syncRange(this.elements.opacitySlider, this.elements.opacityVal, Math.round(s.opacity * 100), `${Math.round(s.opacity * 100)}%`);
    this._syncRange(this.elements.thicknessSlider, this.elements.thicknessVal, s.borderThickness, `${s.borderThickness} px`);

    this._syncCheck(this.elements.showLabelsCheck, s.showLabels);
    this._syncCheck(this.elements.showIdCheck, s.showObjectId);
    this._syncCheck(this.elements.showConfCheck, s.showConfidence);
    this._syncCheck(this.elements.showStatusCheck, s.showStatus);
    this._syncCheck(this.elements.showTimeCheck, s.showTimestamp);
    this._syncRange(this.elements.textSizeSlider, this.elements.textSizeVal, s.textSize, `${s.textSize} px`);

    this._syncCheck(this.elements.showHudCheck, s.showHudOverlay);
    this._syncCheck(this.elements.showBottomBarCheck, s.showBottomBar);
    this._syncCheck(this.elements.showScanCheck, s.showScanIndicator);
    this._syncCheck(this.elements.showIndicatorsCheck, s.showIndicators);
    if (this.elements.densitySelect) this.elements.densitySelect.value = s.density;

    this._syncCheck(this.elements.showPanelsCheck, s.showPanels);
    this._syncCheck(this.elements.panelExpandedCheck, s.panelExpanded);
    if (this.elements.panelPositionSelect) this.elements.panelPositionSelect.value = s.panelPosition;
    if (this.elements.reopenPanelsBtn) {
      this.elements.reopenPanelsBtn.disabled = (ovl.closedPanels || []).length === 0;
    }

    const enabledSet = new Set(s.enabledPanels || []);
    for (const cb of this.elements.panelCheckboxes) {
      const id = cb.dataset.ovlPanel;
      if (id) cb.checked = enabledSet.has(id);
    }
  }

  destroy() {
    for (const off of this._cleanups) off();
    this._cleanups = [];
  }

  _populatePresets() {
    if (!this.elements.presetSelect) return;
    this.elements.presetSelect.replaceChildren();
    for (const preset of Object.values(OVERLAY_PRESETS)) {
      const opt = document.createElement('option');
      opt.value = preset.id;
      opt.textContent = preset.label;
      this.elements.presetSelect.appendChild(opt);
    }
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._cleanups.push(() => el.removeEventListener(evt, fn));
    };

    on(this.elements.toggleVisibleBtn, 'click', () => {
      this.manager.updateSettings({ visible: !this.manager.getSettings().visible });
    });
    on(this.elements.toggleEngineBtn, 'click', () => {
      if (this.manager.isRunning()) this.manager.stop('user');
      else this.manager.start();
    });
    on(this.elements.presetSelect, 'change', (e) => this.manager.applyPreset(e.target.value));
    on(this.elements.saveCustomBtn, 'click', () => {
      this.manager.saveCustomPreset();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Custom Digital Overlay preset saved locally.',
        variant: 'cyan',
      });
    });
    on(this.elements.resetBtn, 'click', () => {
      this.manager.resetToDefaults();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Digital Overlay settings restored to Standard View.',
        variant: 'warn',
      });
    });

    // Box & Style controls
    on(this.elements.showBoxesCheck, 'change', (e) => this.manager.updateSettings({ showBoxes: e.target.checked }));
    on(this.elements.styleSelect, 'change', (e) => this.manager.updateSettings({ style: e.target.value }));
    on(this.elements.colorSelect, 'change', (e) => this.manager.updateSettings({ color: e.target.value }));
    on(this.elements.opacitySlider, 'input', (e) => this.manager.updateSettings({ opacity: Number(e.target.value) / 100 }));
    on(this.elements.thicknessSlider, 'input', (e) => this.manager.updateSettings({ borderThickness: Number(e.target.value) }));

    // Label controls
    on(this.elements.showLabelsCheck, 'change', (e) => this.manager.updateSettings({ showLabels: e.target.checked }));
    on(this.elements.showIdCheck, 'change', (e) => this.manager.updateSettings({ showObjectId: e.target.checked }));
    on(this.elements.showConfCheck, 'change', (e) => this.manager.updateSettings({ showConfidence: e.target.checked }));
    on(this.elements.showStatusCheck, 'change', (e) => this.manager.updateSettings({ showStatus: e.target.checked }));
    on(this.elements.showTimeCheck, 'change', (e) => this.manager.updateSettings({ showTimestamp: e.target.checked }));
    on(this.elements.textSizeSlider, 'input', (e) => this.manager.updateSettings({ textSize: Number(e.target.value) }));

    // HUD & Indicators controls
    on(this.elements.showHudCheck, 'change', (e) => this.manager.updateSettings({ showHudOverlay: e.target.checked }));
    on(this.elements.showBottomBarCheck, 'change', (e) => this.manager.updateSettings({ showBottomBar: e.target.checked }));
    on(this.elements.showScanCheck, 'change', (e) => this.manager.updateSettings({ showScanIndicator: e.target.checked }));
    on(this.elements.showIndicatorsCheck, 'change', (e) => this.manager.updateSettings({ showIndicators: e.target.checked }));
    on(this.elements.densitySelect, 'change', (e) => this.manager.updateSettings({ density: e.target.value }));

    // Floating Panels controls
    on(this.elements.showPanelsCheck, 'change', (e) => this.manager.updateSettings({ showPanels: e.target.checked }));
    on(this.elements.panelExpandedCheck, 'change', (e) => this.manager.updateSettings({ panelExpanded: e.target.checked }));
    on(this.elements.panelPositionSelect, 'change', (e) => this.manager.updateSettings({ panelPosition: e.target.value }));
    on(this.elements.reopenPanelsBtn, 'click', () => this.manager.reopenClosedPanels());

    for (const cb of this.elements.panelCheckboxes) {
      on(cb, 'change', () => {
        const id = cb.dataset.ovlPanel;
        if (id && FLOATING_PANEL_TYPES.some((p) => p.id === id)) {
          this.manager.setPanelEnabled(id, cb.checked);
        }
      });
    }
  }

  _syncCheck(el, val) {
    if (el) el.checked = Boolean(val);
  }

  _syncRange(el, readout, val, text) {
    if (el) el.value = String(val);
    if (readout) readout.textContent = text;
  }
}
