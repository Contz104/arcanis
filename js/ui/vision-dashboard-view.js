/**
 * ARCANIS — The Arcane Vision Engine
 * Unified Vision & Perception Dashboard View (Phase 03 — Milestone 06)
 *
 * Binds:
 *   - Unified Vision Session Controls (Start / Pause / Resume / Stop / Shutdown Camera / Reset)
 *   - 5 Official Advanced Visual Indicator Cards (Camera, Recognition, Tracking, Selection, AR)
 *   - Unified Vision Telemetry (Camera, Recognition, Tracking, Selection, AR, Performance & Memory)
 *   - Visual Feedback & Adaptive Performance Controls (Visibility, Reduced Motion, Reduced Processing,
 *     Adaptive Profile, Animation Intensity/Speed, Glow Intensity, HUD Opacity)
 *   - Advanced Visual Diagnostics Panel (11 real non-invasive checks with troubleshooting guidance)
 */

import { AR_INTERFACE_MODES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'VisionDashboardView',
  milestone: 'Phase 03 — Milestone 06',
  implemented: true,
});

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatTime(iso) {
  if (!iso) return 'Not run yet';
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return String(iso);
  }
}

function healthVariant(health) {
  if (health === 'HEALTHY') return 'ready';
  if (health === 'DEGRADED') return 'warn';
  if (health === 'ISSUES_FOUND') return 'error';
  return 'muted';
}

function sessionVariant(status) {
  if (status === 'ACTIVE') return 'ready';
  if (status === 'PAUSED') return 'warn';
  if (status === 'ERROR') return 'error';
  return 'muted';
}

export class VisionDashboardView {
  /**
   * @param {{
   *   sessionManager: import('../vision/vision-session-manager.js').VisionSessionManager,
   *   feedbackEngine: import('../vision/visual-feedback-engine.js').VisualFeedbackEngine,
   *   diagnosticsEngine: import('../vision/visual-diagnostics.js').VisualDiagnosticsEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   * }} deps
   */
  constructor({ sessionManager, feedbackEngine, diagnosticsEngine, stateManager }) {
    this.sessionManager = sessionManager;
    this.feedbackEngine = feedbackEngine;
    this.diagnosticsEngine = diagnosticsEngine;
    this.stateManager = stateManager;

    this.elements = {};
    this._cleanups = [];
    this._lastDiagSig = '';
    this._lastIndSig = '';
    this._feedbackNote = '';
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // Session Header & Controls
      sessionBadge: document.getElementById('vis-session-badge'),
      sessionDuration: document.getElementById('vis-session-duration'),
      sessionModules: document.getElementById('vis-session-modules'),
      sessionMessage: document.getElementById('vis-session-message'),
      startBtn: document.getElementById('btn-vis-session-start'),
      pauseBtn: document.getElementById('btn-vis-session-pause'),
      stopBtn: document.getElementById('btn-vis-session-stop'),
      shutdownCamBtn: document.getElementById('btn-vis-session-shutdown-cam'),
      resetBtn: document.getElementById('btn-vis-session-reset'),

      // 5 Advanced Visual Indicator Cards + Warnings/Completion
      indicatorsGrid: document.getElementById('vis-advanced-indicators-grid'),
      warningsBox: document.getElementById('vis-feedback-warnings'),
      lastCompletionEl: document.getElementById('vis-last-completion'),

      // Unified Vision Telemetry Readouts
      camStatus: document.getElementById('vis-dash-cam-status'),
      camType: document.getElementById('vis-dash-cam-type'),
      camRes: document.getElementById('vis-dash-cam-res'),
      camFps: document.getElementById('vis-dash-cam-fps'),

      recStatus: document.getElementById('vis-dash-rec-status'),
      recCount: document.getElementById('vis-dash-rec-count'),
      recProc: document.getElementById('vis-dash-rec-proc'),

      trkCount: document.getElementById('vis-dash-trk-count'),
      trkStatus: document.getElementById('vis-dash-trk-status'),
      trkReacq: document.getElementById('vis-dash-trk-reacq'),

      selCount: document.getElementById('vis-dash-sel-count'),
      selCat: document.getElementById('vis-dash-sel-cat'),
      selStatus: document.getElementById('vis-dash-sel-status'),

      arMode: document.getElementById('vis-dash-ar-mode'),
      arStatus: document.getElementById('vis-dash-ar-status'),
      arElements: document.getElementById('vis-dash-ar-elements'),

      perfAvgFps: document.getElementById('vis-dash-perf-fps'),
      perfProcMs: document.getElementById('vis-dash-perf-proc-ms'),
      perfRenderMs: document.getElementById('vis-dash-perf-render-ms'),
      perfMemory: document.getElementById('vis-dash-perf-memory'),
      perfLoad: document.getElementById('vis-dash-perf-load'),

      // Feedback & Performance Settings Controls
      toggleVisible: document.getElementById('vis-fb-visible'),
      toggleReducedMotion: document.getElementById('vis-fb-reduced-motion'),
      toggleReducedProc: document.getElementById('vis-fb-reduced-processing'),
      toggleAdaptive: document.getElementById('vis-fb-adaptive'),
      toggleScanPulse: document.getElementById('vis-fb-scan-pulse'),
      toggleRecPulse: document.getElementById('vis-fb-rec-pulse'),
      profileSelect: document.getElementById('vis-perf-profile-select'),
      animIntensityInput: document.getElementById('vis-fb-anim-intensity'),
      animIntensityVal: document.getElementById('vis-fb-anim-intensity-val'),
      animSpeedInput: document.getElementById('vis-fb-anim-speed'),
      animSpeedVal: document.getElementById('vis-fb-anim-speed-val'),
      glowInput: document.getElementById('vis-fb-glow'),
      glowVal: document.getElementById('vis-fb-glow-val'),
      hudOpacityInput: document.getElementById('vis-fb-hud-opacity'),
      hudOpacityVal: document.getElementById('vis-fb-hud-opacity-val'),
      resetFeedbackBtn: document.getElementById('btn-vis-fb-reset'),

      // Diagnostics Panel
      runDiagBtn: document.getElementById('btn-vis-run-diagnostics'),
      diagHealthBadge: document.getElementById('vis-diag-health-badge'),
      diagTimestamp: document.getElementById('vis-diag-timestamp'),
      diagSummary: document.getElementById('vis-diag-summary'),
      diagList: document.getElementById('vis-diag-results-list'),
      diagEmpty: document.getElementById('vis-diag-empty'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _listen(el, event, handler) {
    if (!el) return;
    el.addEventListener(event, handler);
    this._cleanups.push(() => el.removeEventListener(event, handler));
  }

  _setNote(msg) {
    this._feedbackNote = msg;
    if (this.elements.sessionMessage) {
      this.elements.sessionMessage.textContent = msg;
    }
  }

  _bindEvents() {
    const e = this.elements;

    this._listen(e.startBtn, 'click', async () => {
      await this.sessionManager.startSession({ startCamera: false });
      this._setNote('Unified Vision session started across active Phase 03 modules.');
    });

    this._listen(e.pauseBtn, 'click', () => {
      const sess = this.stateManager.getState().vision?.session;
      if (sess?.paused) {
        this.sessionManager.resumeSession();
        this._setNote('Unified Vision session resumed.');
      } else if (sess?.active) {
        this.sessionManager.pauseSession('User paused session');
        this._setNote('Unified Vision session paused.');
      }
    });

    this._listen(e.stopBtn, 'click', async () => {
      await this.sessionManager.stopSession('User stopped session', { stopCamera: false });
      this._setNote('Unified Vision session stopped and non-sensitive metadata saved locally.');
    });

    this._listen(e.shutdownCamBtn, 'click', async () => {
      await this.sessionManager.stopSession('Emergency camera shutdown', { stopCamera: true });
      this._setNote('Vision session stopped and camera hardware released.');
    });

    this._listen(e.resetBtn, 'click', async () => {
      await this.sessionManager.resetSession();
      this._setNote('Visual session reset cleanly.');
    });

    // Feedback & Performance Controls
    this._listen(e.toggleVisible, 'change', (ev) => {
      this.feedbackEngine.updateSettings({ visible: Boolean(ev.target.checked) });
    });
    this._listen(e.toggleReducedMotion, 'change', (ev) => {
      this.feedbackEngine.updateSettings({ reducedMotion: Boolean(ev.target.checked) });
    });
    this._listen(e.toggleReducedProc, 'change', (ev) => {
      this.sessionManager.setReducedProcessingMode(Boolean(ev.target.checked));
    });
    this._listen(e.toggleAdaptive, 'change', (ev) => {
      this.feedbackEngine.updateSettings({ adaptivePerformance: Boolean(ev.target.checked) });
    });
    this._listen(e.toggleScanPulse, 'change', (ev) => {
      this.feedbackEngine.updateSettings({ enableScanPulse: Boolean(ev.target.checked) });
    });
    this._listen(e.toggleRecPulse, 'change', (ev) => {
      this.feedbackEngine.updateSettings({ enableRecognitionPulse: Boolean(ev.target.checked) });
    });
    this._listen(e.profileSelect, 'change', (ev) => {
      this.sessionManager.setPerformanceProfile(ev.target.value);
    });
    this._listen(e.animIntensityInput, 'input', (ev) => {
      this.feedbackEngine.updateSettings({ animationIntensity: Number(ev.target.value) });
    });
    this._listen(e.animSpeedInput, 'input', (ev) => {
      this.feedbackEngine.updateSettings({ animationSpeed: Number(ev.target.value) });
    });
    this._listen(e.glowInput, 'input', (ev) => {
      this.feedbackEngine.updateSettings({ glowIntensity: Number(ev.target.value) });
    });
    this._listen(e.hudOpacityInput, 'input', (ev) => {
      this.feedbackEngine.updateSettings({ hudOpacity: Number(ev.target.value) });
    });
    this._listen(e.resetFeedbackBtn, 'click', () => {
      this.feedbackEngine.resetSettings();
      this._setNote('Visual feedback preferences reset to defaults.');
    });

    // Diagnostics
    this._listen(e.runDiagBtn, 'click', () => {
      const report = this.diagnosticsEngine.runDiagnostics();
      this._setNote(
        `Diagnostics complete: ${report.summary.pass} passed, ${report.summary.warn} warnings, ${report.summary.fail} failures.`
      );
    });
  }

  render(state) {
    if (!state || !state.vision) return;
    const e = this.elements;
    const vis = state.vision;
    const sess = vis.session || {};
    const fb = vis.feedback || {};
    const fs = fb.settings || {};
    const metrics = vis.metrics || {};

    // Session Status & Controls
    if (e.sessionBadge) {
      e.sessionBadge.textContent = sess.status || 'STANDBY';
      e.sessionBadge.className = `hud-status hud-status--${sessionVariant(sess.status)}`;
    }
    if (e.sessionDuration) {
      e.sessionDuration.textContent = formatDuration(sess.durationMs);
    }
    if (e.sessionModules) {
      e.sessionModules.textContent =
        Array.isArray(sess.activeModules) && sess.activeModules.length > 0
          ? sess.activeModules.join(' · ')
          : 'None active';
    }
    if (e.sessionMessage && this._feedbackNote) {
      e.sessionMessage.textContent = this._feedbackNote;
    }

    if (e.startBtn) {
      e.startBtn.disabled = Boolean(sess.active && !sess.paused);
      e.startBtn.textContent = sess.paused ? 'Resume Session' : 'Start Vision Session';
    }
    if (e.pauseBtn) {
      e.pauseBtn.disabled = !sess.active;
      e.pauseBtn.textContent = sess.paused ? 'Resume' : 'Pause';
    }
    if (e.stopBtn) {
      e.stopBtn.disabled = !sess.active;
    }
    if (e.shutdownCamBtn) {
      e.shutdownCamBtn.disabled = !sess.active && state.camera?.status !== 'ACTIVE';
    }

    // Render 5 Advanced Visual Indicators
    this._renderIndicators(fb.indicators, fs.visible !== false);

    // Genuine Warnings & Last Completion
    if (e.warningsBox) {
      const warnings = Array.isArray(fb.warnings) ? fb.warnings : [];
      if (warnings.length === 0) {
        e.warningsBox.hidden = true;
        e.warningsBox.textContent = '';
      } else {
        e.warningsBox.hidden = false;
        e.warningsBox.textContent = warnings.join(' • ');
      }
    }
    if (e.lastCompletionEl) {
      const c = fb.lastCompletion;
      e.lastCompletionEl.textContent = c
        ? `${c.source}: ${c.message} (${formatTime(c.timestamp)})`
        : 'No completed operations yet.';
    }

    // Unified Telemetry Grid
    const cam = state.camera || {};
    if (e.camStatus) e.camStatus.textContent = cam.displayStatus || 'NOT CONNECTED';
    if (e.camType) e.camType.textContent = cam.facingMode === 'environment' ? 'Back (environment)' : 'Front (user)';
    if (e.camRes) {
      e.camRes.textContent = cam.resolution?.width ? `${cam.resolution.width}×${cam.resolution.height}` : 'Unavailable';
    }
    if (e.camFps) e.camFps.textContent = metrics.cameraFps !== null ? `${metrics.cameraFps} FPS` : 'Unavailable';

    const rec = state.recognition || {};
    if (e.recStatus) e.recStatus.textContent = rec.modelStatus || 'UNAVAILABLE';
    if (e.recCount) e.recCount.textContent = String(rec.objects?.length || 0);
    if (e.recProc) e.recProc.textContent = rec.status || 'IDLE';

    const trk = state.tracking || {};
    if (e.trkCount) e.trkCount.textContent = String(trk.counts?.active || 0);
    if (e.trkStatus) e.trkStatus.textContent = trk.active ? 'ACTIVE' : trk.status || 'IDLE';
    if (e.trkReacq) e.trkReacq.textContent = String(trk.counts?.reacquired || 0);

    const sel = state.selection || {};
    if (e.selCount) e.selCount.textContent = String(sel.selectedIds?.length || 0);
    if (e.selCat) {
      const cats = Array.from(new Set((sel.selectedItems || []).map((i) => i.category).filter(Boolean)));
      e.selCat.textContent = cats.length > 0 ? cats.join(', ') : 'None';
    }
    if (e.selStatus) e.selStatus.textContent = sel.visualState || 'Unselected';

    const ar = state.ar || {};
    if (e.arMode) e.arMode.textContent = AR_INTERFACE_MODES[ar.settings?.modeId]?.label || 'Standard AR';
    if (e.arStatus) e.arStatus.textContent = ar.status || 'STANDBY';
    if (e.arElements) {
      e.arElements.textContent =
        Array.isArray(ar.activeElements) && ar.activeElements.length > 0
          ? `${ar.activeElements.length} active`
          : 'None';
    }

    if (e.perfAvgFps) e.perfAvgFps.textContent = metrics.averageFps !== null ? `${metrics.averageFps} FPS` : 'Unavailable';
    if (e.perfProcMs) {
      e.perfProcMs.textContent = metrics.processingDurationMs !== null ? `${metrics.processingDurationMs} ms` : 'Unavailable';
    }
    if (e.perfRenderMs) {
      e.perfRenderMs.textContent = metrics.renderingDurationMs !== null ? `${metrics.renderingDurationMs} ms` : 'Unavailable';
    }
    if (e.perfMemory) e.perfMemory.textContent = metrics.memory?.label || 'Unavailable';
    if (e.perfLoad) e.perfLoad.textContent = metrics.loadLevel || 'NORMAL';

    // Sync Feedback & Performance Controls
    if (e.toggleVisible) e.toggleVisible.checked = Boolean(fs.visible);
    if (e.toggleReducedMotion) e.toggleReducedMotion.checked = Boolean(fs.reducedMotion);
    if (e.toggleReducedProc) e.toggleReducedProc.checked = Boolean(fs.reducedProcessingMode);
    if (e.toggleAdaptive) e.toggleAdaptive.checked = Boolean(fs.adaptivePerformance);
    if (e.toggleScanPulse) e.toggleScanPulse.checked = Boolean(fs.enableScanPulse);
    if (e.toggleRecPulse) e.toggleRecPulse.checked = Boolean(fs.enableRecognitionPulse);
    if (e.profileSelect && state.performance?.profileId && e.profileSelect.value !== state.performance.profileId) {
      e.profileSelect.value = state.performance.profileId;
    }
    if (e.animIntensityInput) e.animIntensityInput.value = String(fs.animationIntensity ?? 0.7);
    if (e.animIntensityVal) e.animIntensityVal.textContent = `${Math.round((fs.animationIntensity ?? 0.7) * 100)}%`;
    if (e.animSpeedInput) e.animSpeedInput.value = String(fs.animationSpeed ?? 1.0);
    if (e.animSpeedVal) e.animSpeedVal.textContent = `${Number(fs.animationSpeed ?? 1.0).toFixed(2)}×`;
    if (e.glowInput) e.glowInput.value = String(fs.glowIntensity ?? 0.6);
    if (e.glowVal) e.glowVal.textContent = `${Math.round((fs.glowIntensity ?? 0.6) * 100)}%`;
    if (e.hudOpacityInput) e.hudOpacityInput.value = String(fs.hudOpacity ?? 0.92);
    if (e.hudOpacityVal) e.hudOpacityVal.textContent = `${Math.round((fs.hudOpacity ?? 0.92) * 100)}%`;

    // Render Diagnostics
    this._renderDiagnostics(vis.diagnostics);
  }

  _renderIndicators(indicators, visible) {
    const grid = this.elements.indicatorsGrid;
    if (!grid) return;

    grid.hidden = !visible;
    if (!visible || !indicators) return;

    const list = [
      indicators.camera,
      indicators.recognition,
      indicators.tracking,
      indicators.selection,
      indicators.ar,
    ].filter(Boolean);

    const sig = list.map((i) => `${i.id}:${i.state}:${i.severity}:${i.detail}`).join('|');
    if (sig === this._lastIndSig) return;
    this._lastIndSig = sig;

    grid.replaceChildren();
    for (const item of list) {
      const card = document.createElement('div');
      card.className = 'overview-metric';

      const label = document.createElement('span');
      label.className = 'overview-metric__label';
      label.textContent = `${item.icon} ${item.title}`;

      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${item.severity}`;
      badge.style.marginTop = '4px';
      badge.textContent = item.state;

      const detail = document.createElement('span');
      detail.className = 'camera-privacy-note';
      detail.style.marginTop = '4px';
      detail.textContent = item.detail;

      card.append(label, badge, detail);
      grid.appendChild(card);
    }
  }

  _renderDiagnostics(diag) {
    const e = this.elements;
    if (!diag) return;

    if (e.diagHealthBadge) {
      e.diagHealthBadge.textContent = diag.overallHealth || 'NOT RUN';
      e.diagHealthBadge.className = `hud-status hud-status--${healthVariant(diag.overallHealth)}`;
    }
    if (e.diagTimestamp) {
      e.diagTimestamp.textContent = formatTime(diag.lastRunAt);
    }
    if (e.diagSummary) {
      const s = diag.summary || { pass: 0, warn: 0, fail: 0, total: 0 };
      e.diagSummary.textContent =
        s.total > 0 ? `${s.pass} Pass · ${s.warn} Warn · ${s.fail} Fail (${s.total} checks)` : 'Not run yet';
    }

    if (!e.diagList || !e.diagEmpty) return;
    const checks = Array.isArray(diag.checks) ? diag.checks : [];
    const sig = `${diag.lastRunAt || ''}:${checks.length}`;
    if (sig === this._lastDiagSig) return;
    this._lastDiagSig = sig;

    if (checks.length === 0) {
      e.diagList.hidden = true;
      e.diagEmpty.hidden = false;
      return;
    }

    e.diagEmpty.hidden = true;
    e.diagList.hidden = false;
    e.diagList.replaceChildren();

    for (const check of checks) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';

      const title = document.createElement('strong');
      title.textContent = `${check.name} (${check.moduleStatus})`;

      const pill = document.createElement('span');
      const sev = check.status === 'PASS' ? 'ready' : check.status === 'WARN' ? 'warn' : 'error';
      pill.className = `hud-status hud-status--${sev}`;
      pill.textContent = check.status;

      head.append(title, pill);

      const desc = document.createElement('p');
      desc.className = 'camera-privacy-note';
      desc.style.margin = '4px 0 0';
      desc.textContent = `${check.detail}${check.status !== 'PASS' ? ` — Fix: ${check.suggestion}` : ''}`;

      li.append(head, desc);
      e.diagList.appendChild(li);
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
