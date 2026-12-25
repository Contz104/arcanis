/**
 * ARCANIS — The Arcane Vision Engine
 * Augmented Reality Interface UI Controller (Phase 03 — Milestone 05)
 *
 * Binds the Augmented Reality Interface panel in the Vision workspace to
 * ARInterfaceEngine: session controls (Start/Pause/Resume/Stop/Fullscreen),
 * 6 AR Modes, AR element toggles, grid & visual effects customization,
 * per-object floating panel hide/restore controls, and live session telemetry.
 */

import { AR_INTERFACE_MODES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'ARInterfaceView',
  milestone: 'Phase 03 — Milestone 05',
  implemented: true,
});

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function statusVariant(status) {
  if (status === 'ACTIVE') return 'ready';
  if (status === 'PAUSED') return 'warn';
  if (status === 'UNAVAILABLE') return 'error';
  return 'muted';
}

export class ARInterfaceView {
  /**
   * @param {{
   *   arEngine: import('../vision/ar-interface-engine.js').ARInterfaceEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   * }} deps
   */
  constructor({ arEngine, stateManager }) {
    this.engine = arEngine;
    this.stateManager = stateManager;

    this.elements = {};
    this._cleanups = [];
    this._lastPanelChipSig = '';
    this._feedbackMessage = '';
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      canvas: document.getElementById('ar-canvas'),
      cameraFrame: document.getElementById('camera-hud-frame'),

      // Status & Telemetry
      statusBadge: document.getElementById('ar-status-badge'),
      modeBadge: document.getElementById('ar-mode-badge'),
      durationEl: document.getElementById('ar-session-duration'),
      activeElementsEl: document.getElementById('ar-active-elements'),
      renderedObjectsEl: document.getElementById('ar-rendered-objects'),
      cameraStatusEl: document.getElementById('ar-camera-status'),
      renderMsEl: document.getElementById('ar-render-ms'),
      statusMessage: document.getElementById('ar-status-message'),

      // Session Controls
      startBtn: document.getElementById('btn-ar-start'),
      pauseBtn: document.getElementById('btn-ar-pause'),
      stopBtn: document.getElementById('btn-ar-stop'),
      fullscreenBtn: document.getElementById('btn-ar-fullscreen'),

      // Mode & Presets
      modeSelect: document.getElementById('ar-mode-select'),
      saveCustomBtn: document.getElementById('btn-ar-save-custom'),
      resetBtn: document.getElementById('btn-ar-reset'),

      // Element & Effect Toggles
      toggleMarkers: document.getElementById('ar-toggle-markers'),
      toggleLabels: document.getElementById('ar-toggle-labels'),
      toggleFloatingPanels: document.getElementById('ar-toggle-floating-panels'),
      toggleGrid: document.getElementById('ar-toggle-grid'),
      toggleConnections: document.getElementById('ar-toggle-connections'),
      toggleEffects: document.getElementById('ar-toggle-effects'),
      toggleParticles: document.getElementById('ar-toggle-particles'),
      toggleScan: document.getElementById('ar-toggle-scan'),
      toggleReducedMotion: document.getElementById('ar-toggle-reduced-motion'),

      // Sliders & Pickers
      gridStyleSelect: document.getElementById('ar-grid-style'),
      gridOpacityInput: document.getElementById('ar-grid-opacity'),
      gridOpacityVal: document.getElementById('ar-grid-opacity-val'),
      gridSizeInput: document.getElementById('ar-grid-size'),
      gridSizeVal: document.getElementById('ar-grid-size-val'),
      effectIntensityInput: document.getElementById('ar-effect-intensity'),
      effectIntensityVal: document.getElementById('ar-effect-intensity-val'),
      animationSpeedInput: document.getElementById('ar-animation-speed'),
      animationSpeedVal: document.getElementById('ar-animation-speed-val'),
      glowIntensityInput: document.getElementById('ar-glow-intensity'),
      glowIntensityVal: document.getElementById('ar-glow-intensity-val'),
      hudOpacityInput: document.getElementById('ar-hud-opacity'),
      hudOpacityVal: document.getElementById('ar-hud-opacity-val'),
      accentColorSelect: document.getElementById('ar-accent-color'),
      customAnnotationInput: document.getElementById('ar-custom-annotation'),

      // Per-object Floating Panel Controls
      panelVisibilityList: document.getElementById('ar-panel-visibility-list'),
      restorePanelsBtn: document.getElementById('btn-ar-restore-panels'),
    };

    if (this.elements.canvas) {
      this.engine.attachCanvas(this.elements.canvas);
    }

    // Hide/disable fullscreen control gracefully when browser does not support it
    if (this.elements.fullscreenBtn && !this.engine.isFullscreenSupported()) {
      this.elements.fullscreenBtn.disabled = true;
      this.elements.fullscreenBtn.title = 'Fullscreen API is not supported on this browser.';
    }

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _listen(el, event, handler) {
    if (!el) return;
    el.addEventListener(event, handler);
    this._cleanups.push(() => el.removeEventListener(event, handler));
  }

  _setFeedback(msg) {
    this._feedbackMessage = msg;
    if (this.elements.statusMessage) {
      this.elements.statusMessage.textContent = msg;
    }
  }

  _bindEvents() {
    const e = this.elements;

    this._listen(e.startBtn, 'click', () => {
      const ok = this.engine.startSession();
      this._setFeedback(
        ok
          ? 'AR Interface session active (2D camera-space positioning).'
          : 'Unable to start AR session: Canvas 2D unavailable.'
      );
    });

    this._listen(e.pauseBtn, 'click', () => {
      const ar = this.stateManager.getState().ar;
      if (ar.sessionPaused) {
        this.engine.resumeSession();
        this._setFeedback('AR Interface session resumed.');
      } else if (ar.sessionActive) {
        this.engine.pauseSession('User paused AR session');
        this._setFeedback('AR Interface session paused.');
      }
    });

    this._listen(e.stopBtn, 'click', () => {
      this.engine.stopSession('User stopped AR session');
      this._setFeedback('AR Interface stopped and canvas resources released.');
    });

    this._listen(e.fullscreenBtn, 'click', async () => {
      const res = await this.engine.toggleFullscreen(e.cameraFrame);
      if (res.error) {
        this._setFeedback(res.error);
      } else {
        this._setFeedback(res.active ? 'Entered fullscreen AR preview.' : 'Exited fullscreen AR preview.');
      }
    });

    this._listen(e.modeSelect, 'change', (ev) => {
      const modeId = ev.target.value;
      if (this.engine.applyMode(modeId)) {
        const label = AR_INTERFACE_MODES[modeId]?.label || modeId;
        this._setFeedback(`Switched to ${label}.`);
      }
    });

    this._listen(e.saveCustomBtn, 'click', () => {
      this.engine.saveCustomMode();
      this._setFeedback('Saved current configuration to Custom AR.');
    });

    this._listen(e.resetBtn, 'click', () => {
      this.engine.resetToDefaults();
      this._setFeedback('AR Interface settings reset to Standard AR defaults.');
    });

    // Toggles
    const bindToggle = (el, key) => {
      this._listen(el, 'change', (ev) => {
        this.engine.updateSettings({ [key]: Boolean(ev.target.checked) });
      });
    };

    bindToggle(e.toggleMarkers, 'showMarkers');
    bindToggle(e.toggleLabels, 'showLabels');
    bindToggle(e.toggleFloatingPanels, 'showFloatingPanels');
    bindToggle(e.toggleGrid, 'showGrid');
    bindToggle(e.toggleConnections, 'showConnectionLines');
    bindToggle(e.toggleEffects, 'showEffects');
    bindToggle(e.toggleParticles, 'showParticles');
    bindToggle(e.toggleScan, 'showScanAnimation');
    bindToggle(e.toggleReducedMotion, 'reducedMotion');

    // Sliders & Pickers
    this._listen(e.gridStyleSelect, 'change', (ev) => {
      this.engine.updateSettings({ gridStyle: ev.target.value });
    });

    this._listen(e.gridOpacityInput, 'input', (ev) => {
      this.engine.updateSettings({ gridOpacity: Number(ev.target.value) });
    });

    this._listen(e.gridSizeInput, 'input', (ev) => {
      this.engine.updateSettings({ gridSize: Number(ev.target.value) });
    });

    this._listen(e.effectIntensityInput, 'input', (ev) => {
      this.engine.updateSettings({ effectIntensity: Number(ev.target.value) });
    });

    this._listen(e.animationSpeedInput, 'input', (ev) => {
      this.engine.updateSettings({ animationSpeed: Number(ev.target.value) });
    });

    this._listen(e.glowIntensityInput, 'input', (ev) => {
      this.engine.updateSettings({ glowIntensity: Number(ev.target.value) });
    });

    this._listen(e.hudOpacityInput, 'input', (ev) => {
      this.engine.updateSettings({ hudOpacity: Number(ev.target.value) });
    });

    this._listen(e.accentColorSelect, 'change', (ev) => {
      this.engine.updateSettings({ accentColor: ev.target.value });
    });

    this._listen(e.customAnnotationInput, 'input', (ev) => {
      this.engine.updateSettings({ customAnnotation: ev.target.value });
    });

    this._listen(e.restorePanelsBtn, 'click', () => {
      this.engine.restoreHiddenPanels();
      this._setFeedback('Restored all hidden floating AR object panels.');
    });
  }

  render(state) {
    if (!state || !state.ar) return;
    const ar = state.ar;
    const s = ar.settings || {};
    const e = this.elements;

    // Badges & Telemetry
    if (e.statusBadge) {
      e.statusBadge.textContent = ar.status || 'STANDBY';
      e.statusBadge.className = `hud-status hud-status--${statusVariant(ar.status)}`;
    }

    const modeLabel = AR_INTERFACE_MODES[s.modeId]?.label || 'Standard AR';
    if (e.modeBadge) {
      e.modeBadge.textContent = modeLabel;
    }

    if (e.durationEl) {
      e.durationEl.textContent = formatDuration(ar.sessionDurationMs);
    }

    if (e.activeElementsEl) {
      e.activeElementsEl.textContent =
        Array.isArray(ar.activeElements) && ar.activeElements.length > 0
          ? ar.activeElements.join(', ')
          : ar.sessionActive
            ? 'AR Canvas Active (Awaiting Objects)'
            : 'Inactive';
    }

    if (e.renderedObjectsEl) {
      e.renderedObjectsEl.textContent = String(ar.renderedObjectsCount ?? 0);
    }

    if (e.cameraStatusEl) {
      e.cameraStatusEl.textContent = state.camera?.status || 'IDLE';
    }

    if (e.renderMsEl) {
      e.renderMsEl.textContent = ar.sessionActive ? `${ar.lastRenderMs ?? 0} ms` : '—';
    }

    if (e.statusMessage) {
      if (ar.lastError) {
        e.statusMessage.textContent = ar.lastError;
      } else if (this._feedbackMessage) {
        e.statusMessage.textContent = this._feedbackMessage;
      }
    }

    // Session Buttons
    if (e.startBtn) {
      e.startBtn.disabled = !ar.supported || (ar.sessionActive && !ar.sessionPaused);
      e.startBtn.textContent = ar.sessionPaused ? 'Resume AR' : 'Start AR Interface';
    }
    if (e.pauseBtn) {
      e.pauseBtn.disabled = !ar.sessionActive;
      e.pauseBtn.textContent = ar.sessionPaused ? 'Resume' : 'Pause';
    }
    if (e.stopBtn) {
      e.stopBtn.disabled = !ar.sessionActive;
    }

    // Sync form controls without clobbering focused text input
    if (e.modeSelect && e.modeSelect.value !== s.modeId) {
      e.modeSelect.value = s.modeId || 'standard';
    }
    if (e.toggleMarkers) e.toggleMarkers.checked = Boolean(s.showMarkers);
    if (e.toggleLabels) e.toggleLabels.checked = Boolean(s.showLabels);
    if (e.toggleFloatingPanels) e.toggleFloatingPanels.checked = Boolean(s.showFloatingPanels);
    if (e.toggleGrid) e.toggleGrid.checked = Boolean(s.showGrid);
    if (e.toggleConnections) e.toggleConnections.checked = Boolean(s.showConnectionLines);
    if (e.toggleEffects) e.toggleEffects.checked = Boolean(s.showEffects);
    if (e.toggleParticles) e.toggleParticles.checked = Boolean(s.showParticles);
    if (e.toggleScan) e.toggleScan.checked = Boolean(s.showScanAnimation);
    if (e.toggleReducedMotion) e.toggleReducedMotion.checked = Boolean(s.reducedMotion);

    if (e.gridStyleSelect && e.gridStyleSelect.value !== s.gridStyle) {
      e.gridStyleSelect.value = s.gridStyle || 'square';
    }
    if (e.gridOpacityInput) e.gridOpacityInput.value = String(s.gridOpacity ?? 0.24);
    if (e.gridOpacityVal) e.gridOpacityVal.textContent = `${Math.round((s.gridOpacity ?? 0.24) * 100)}%`;

    if (e.gridSizeInput) e.gridSizeInput.value = String(s.gridSize ?? 44);
    if (e.gridSizeVal) e.gridSizeVal.textContent = `${s.gridSize ?? 44}px`;

    if (e.effectIntensityInput) e.effectIntensityInput.value = String(s.effectIntensity ?? 0.7);
    if (e.effectIntensityVal) e.effectIntensityVal.textContent = `${Math.round((s.effectIntensity ?? 0.7) * 100)}%`;

    if (e.animationSpeedInput) e.animationSpeedInput.value = String(s.animationSpeed ?? 1.0);
    if (e.animationSpeedVal) e.animationSpeedVal.textContent = `${Number(s.animationSpeed ?? 1.0).toFixed(2)}×`;

    if (e.glowIntensityInput) e.glowIntensityInput.value = String(s.glowIntensity ?? 0.6);
    if (e.glowIntensityVal) e.glowIntensityVal.textContent = `${Math.round((s.glowIntensity ?? 0.6) * 100)}%`;

    if (e.hudOpacityInput) e.hudOpacityInput.value = String(s.hudOpacity ?? 0.9);
    if (e.hudOpacityVal) e.hudOpacityVal.textContent = `${Math.round((s.hudOpacity ?? 0.9) * 100)}%`;

    if (e.accentColorSelect && e.accentColorSelect.value !== s.accentColor) {
      e.accentColorSelect.value = s.accentColor || '#D4AF37';
    }

    if (
      e.customAnnotationInput &&
      typeof document !== 'undefined' &&
      document.activeElement !== e.customAnnotationInput
    ) {
      e.customAnnotationInput.value = s.customAnnotation || '';
    }

    // Per-Object Floating Panel Hide/Show chips
    this._renderPanelVisibilityChips(state);

    if (e.restorePanelsBtn) {
      const hiddenCount = Array.isArray(ar.hiddenPanelIds) ? ar.hiddenPanelIds.length : 0;
      e.restorePanelsBtn.disabled = hiddenCount === 0;
      e.restorePanelsBtn.textContent =
        hiddenCount > 0 ? `Restore Hidden Panels (${hiddenCount})` : 'Restore Hidden Panels';
    }
  }

  _renderPanelVisibilityChips(state) {
    const container = this.elements.panelVisibilityList;
    if (!container) return;

    const hiddenSet = new Set(Array.isArray(state.ar?.hiddenPanelIds) ? state.ar.hiddenPanelIds : []);
    const trkRecords =
      state.tracking?.active && Array.isArray(state.tracking.records) ? state.tracking.records : [];
    const recogObjects = Array.isArray(state.recognition?.objects) ? state.recognition.objects : [];
    const pool = trkRecords.length > 0 ? trkRecords : recogObjects;

    const items = pool.map((obj) => ({
      id: String(obj.trackingId || obj.id || ''),
      category: String(obj.category || 'Object'),
      hidden: hiddenSet.has(String(obj.trackingId || obj.id || '')),
    })).filter((i) => i.id);

    const sig = items.map((i) => `${i.id}:${i.hidden ? 1 : 0}`).join('|');
    if (sig === this._lastPanelChipSig) return;
    this._lastPanelChipSig = sig;

    container.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'text-muted';
      empty.textContent = 'No live detected objects yet. Start Camera & Visual Recognition to manage individual callout panels.';
      container.appendChild(empty);
      return;
    }

    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = item.hidden ? 'hud-btn hud-btn--ghost hud-btn--sm' : 'hud-btn hud-btn--secondary hud-btn--sm';
      btn.textContent = item.hidden
        ? `Show ${item.category} (${item.id})`
        : `Hide ${item.category} (${item.id})`;
      btn.addEventListener('click', () => {
        if (item.hidden) {
          this.engine.showObjectPanel(item.id);
        } else {
          this.engine.hideObjectPanel(item.id);
        }
      });
      container.appendChild(btn);
    }
  }

  destroy() {
    for (const fn of this._cleanups) {
      try {
        fn();
      } catch {
        // Ignore cleanup errors
      }
    }
    this._cleanups = [];
  }
}
