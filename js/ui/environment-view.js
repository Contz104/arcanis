/**
 * ARCANIS — The Arcane Vision Engine
 * Environmental Awareness & Anomaly Dashboard View (Phase 02 — Milestone 04)
 *
 * Renders all 10 Environmental Awareness sections inside the Intelligence view:
 * 1. Scanner Status & Controls   6. Recent Changes
 * 2. Current Observation         7. Anomaly & Alert Summary (+ Rules & Simulations)
 * 3. Detected Object Summary     8. Processing Information
 * 4. Object Category Distribution 9. Observation History (IndexedDB)
 * 5. 2D Environmental Mapping    10. System Limitations & Safety Notice
 */

import {
  ENVIRONMENT_STATUSES,
  SIMULATED_ANOMALY_SCENARIOS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { EnvironmentalMap } from './environment-map.js';
import { createFrequencyBarChart } from './visualizations.js';

export const MODULE_META = Object.freeze({
  name: 'EnvironmentalDashboardView',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

export class EnvironmentalDashboardView {
  /**
   * @param {{
   *   environmentalScanner: import('../intelligence/environmental-scanner.js').EnvironmentalScanner,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   modalManager?: import('./modal-manager.js').ModalManager | null,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({
    environmentalScanner,
    stateManager,
    eventManager,
    modalManager = null,
    onConfirmAction = null,
  }) {
    this.scanner = environmentalScanner;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this.envMap = null;
    this._mapCategoryFilter = 'all';
    this._cleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      statusBadge: document.getElementById('env-status-badge'),
      obsIdVal: document.getElementById('env-obs-id'),
      obsCountVal: document.getElementById('env-obs-count'),
      obsCatsVal: document.getElementById('env-obs-cats'),
      obsAnalysisVal: document.getElementById('env-obs-analysis'),
      obsSummaryText: document.getElementById('env-obs-summary'),
      errorBanner: document.getElementById('env-error-banner'),

      // Scanner controls
      startBtn: document.getElementById('btn-env-start'),
      pauseBtn: document.getElementById('btn-env-pause'),
      stopBtn: document.getElementById('btn-env-stop'),
      intervalSelect: document.getElementById('select-env-interval'),
      uploadBtn: document.getElementById('btn-env-upload-scan'),
      uploadInput: document.getElementById('input-env-upload'),

      // Object Awareness & Category Distribution
      objectsList: document.getElementById('env-objects-list'),
      objectsEmpty: document.getElementById('env-objects-empty'),
      categoryChart: document.getElementById('env-category-chart'),

      // 2D Environmental Mapping
      mapFilterSelect: document.getElementById('select-env-map-category'),
      mapStage: document.getElementById('env-map-stage'),
      mapInspector: document.getElementById('env-map-inspector'),

      // Change Detection
      changesList: document.getElementById('env-changes-list'),
      changesEmpty: document.getElementById('env-changes-empty'),

      // Anomaly & Alert System
      anomalyBadge: document.getElementById('env-anomaly-count'),
      anomalyList: document.getElementById('env-anomalies-list'),
      anomalyEmpty: document.getElementById('env-anomalies-empty'),
      simScenarioSelect: document.getElementById('select-env-sim-scenario'),
      simTriggerBtn: document.getElementById('btn-env-trigger-sim'),
      ruleCheckboxes: Array.from(document.querySelectorAll('[data-anomaly-rule]')),

      // Processing Information
      procModel: document.getElementById('env-proc-model'),
      procDuration: document.getElementById('env-proc-duration'),
      procInterval: document.getElementById('env-proc-interval'),
      procFailures: document.getElementById('env-proc-failures'),

      // Observation History
      historyList: document.getElementById('env-history-list'),
      historyEmpty: document.getElementById('env-history-empty'),
      clearHistoryBtn: document.getElementById('btn-env-clear-history'),
    };

    this.envMap = new EnvironmentalMap({
      containerEl: this.elements.mapStage,
      inspectorEl: this.elements.mapInspector,
    });

    const videoEl = document.getElementById('camera-video');
    if (videoEl) this.scanner.attachVideoElement(videoEl);

    this._populateSimulationScenarios();
    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    if (!this.elements.statusBadge) return;
    const env = state.environment;
    if (!env) return;

    this._renderStatusAndControls(env, state.camera);
    this._renderObservationSummary(env);
    this._renderAwareObjects(env);
    this._renderCategoryChart(env);
    this._renderMap(env);
    this._renderChanges(env);
    this._renderAnomalies(env);
    this._renderProcessingInfo(env);
    this._renderHistory(env);
  }

  destroy() {
    for (const off of this._cleanups) off();
    this._cleanups = [];
  }

  _populateSimulationScenarios() {
    const sel = this.elements.simScenarioSelect;
    if (!sel) return;
    sel.replaceChildren();
    for (const sc of SIMULATED_ANOMALY_SCENARIOS) {
      const opt = document.createElement('option');
      opt.value = sc.id;
      opt.textContent = sc.label;
      sel.appendChild(opt);
    }
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._cleanups.push(() => el.removeEventListener(evt, fn));
    };

    on(this.elements.startBtn, 'click', () => {
      void this.scanner.startLiveScan();
    });

    on(this.elements.pauseBtn, 'click', () => {
      const env = this.stateManager.getSlice('environment');
      if (env.scannerPaused) {
        this.scanner.resumeLiveScan();
      } else {
        this.scanner.pauseLiveScan();
      }
    });

    on(this.elements.stopBtn, 'click', () => {
      this.scanner.stopLiveScan('user');
    });

    on(this.elements.intervalSelect, 'change', (e) => {
      this.scanner.setScanInterval(Number(e.target.value));
    });

    on(this.elements.uploadBtn, 'click', () => {
      this.elements.uploadInput?.click();
    });

    on(this.elements.uploadInput, 'change', async (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;
      const res = await this.scanner.scanUploadedImageFile(file);
      if (res.ok) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `Environmental scan completed (${res.observation.observationId}: ${res.observation.objectCount} object(s)).`,
          variant: 'cyan',
        });
      } else if (res.error) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: res.error,
          variant: 'error',
        });
      }
    });

    on(this.elements.mapFilterSelect, 'change', (e) => {
      this._mapCategoryFilter = e.target.value;
      this._renderMap(this.stateManager.getSlice('environment'));
    });

    on(this.elements.simTriggerBtn, 'click', () => {
      const scenarioId = this.elements.simScenarioSelect?.value;
      if (!scenarioId) return;
      const alert = this.scanner.triggerSimulatedAnomaly(scenarioId);
      if (alert) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `${alert.title} triggered (Simulation).`,
          variant: 'warn',
        });
      }
    });

    for (const cb of this.elements.ruleCheckboxes) {
      on(cb, 'change', () => {
        const key = cb.dataset.anomalyRule;
        if (!key) return;
        this.scanner.updateAnomalyRules({ [key]: cb.checked });
      });
    }

    on(this.elements.clearHistoryBtn, 'click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Environmental Observation History?',
          message: 'This will remove all locally stored observation metadata from IndexedDB (environment_observations).',
          confirmLabel: 'Clear Observations',
          onConfirm: () => this.scanner.clearHistory(),
        });
      } else {
        void this.scanner.clearHistory();
      }
    });
  }

  _renderStatusAndControls(env, cam) {
    const status = env.status || ENVIRONMENT_STATUSES.SCANNER_OFFLINE;
    const badgeVariant =
      status === ENVIRONMENT_STATUSES.OBSERVATION_ACTIVE || status === ENVIRONMENT_STATUSES.ANALYSIS_COMPLETED
        ? 'ready'
        : status === ENVIRONMENT_STATUSES.ANOMALY_DETECTED || status === ENVIRONMENT_STATUSES.MODEL_UNAVAILABLE
          ? 'error'
          : status === ENVIRONMENT_STATUSES.SIMULATION_ACTIVE ||
              status === ENVIRONMENT_STATUSES.SCANNER_INITIALIZING ||
              status === ENVIRONMENT_STATUSES.ANALYSIS_PROCESSING
            ? 'warn'
            : 'muted';

    this.elements.statusBadge.textContent = status.toUpperCase();
    this.elements.statusBadge.className = `hud-status hud-status--${badgeVariant}`;

    const camActive = cam?.status === 'active';
    if (this.elements.startBtn) {
      this.elements.startBtn.disabled = !camActive || (env.scannerRunning && !env.scannerPaused);
    }
    if (this.elements.pauseBtn) {
      this.elements.pauseBtn.disabled = !env.scannerRunning;
      this.elements.pauseBtn.textContent = env.scannerPaused ? 'Resume Scan' : 'Pause Scan';
    }
    if (this.elements.stopBtn) {
      this.elements.stopBtn.disabled = !env.scannerRunning && !env.scannerPaused;
    }
    if (this.elements.intervalSelect) {
      this.elements.intervalSelect.value = String(env.scanIntervalMs || 1000);
    }
    if (this.elements.errorBanner) {
      const hasErr = Boolean(env.lastError);
      this.elements.errorBanner.hidden = !hasErr;
      this.elements.errorBanner.textContent = hasErr ? env.lastError : '';
    }
  }

  _renderObservationSummary(env) {
    const obs = env.currentObservation;
    if (this.elements.obsIdVal) this.elements.obsIdVal.textContent = obs ? obs.observationId : '—';
    if (this.elements.obsCountVal) this.elements.obsCountVal.textContent = obs ? String(obs.objectCount) : '0';
    if (this.elements.obsCatsVal) {
      this.elements.obsCatsVal.textContent =
        obs && obs.categories.length > 0 ? obs.categories.slice(0, 4).join(', ') : 'None';
    }
    if (this.elements.obsAnalysisVal) {
      this.elements.obsAnalysisVal.textContent = obs ? obs.analysisStatus : 'Awaiting Scan';
    }
    if (this.elements.obsSummaryText) {
      this.elements.obsSummaryText.textContent = obs
        ? obs.summary
        : 'No environmental observation recorded yet. Start Live Camera Scan (after activating the Camera) or run Image Upload Scan.';
    }
  }

  _renderAwareObjects(env) {
    const list = this.elements.objectsList;
    if (!list) return;
    const records = env.awareObjects || [];
    list.replaceChildren();

    if (records.length === 0) {
      list.hidden = true;
      if (this.elements.objectsEmpty) this.elements.objectsEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.objectsEmpty) this.elements.objectsEmpty.hidden = true;

    for (const rec of records.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'recog-object-item';

      const head = document.createElement('div');
      head.className = 'recog-object-item__head';

      const title = document.createElement('strong');
      title.textContent = `${rec.sessionId} · ${rec.category}`;

      const badge = document.createElement('span');
      badge.className = `hud-status ${rec.status === 'active' ? 'hud-status--ready' : 'hud-status--muted'}`;
      badge.textContent = rec.status === 'active' ? 'IN FRAME' : 'NOT VISIBLE';

      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'recog-object-item__meta';
      const conf = typeof rec.confidencePct === 'number' ? `${rec.confidencePct}%` : rec.certainty;
      meta.textContent =
        `Obs: ${rec.observationId} · Conf: ${conf} · 2D Region: ${rec.normalized2D?.region || '—'} · ` +
        `Box: ${rec.boundingBox?.width || 0}×${rec.boundingBox?.height || 0}px · Seen: ${rec.observationsSeen}x`;

      li.append(head, meta);
      list.appendChild(li);
    }
  }

  _renderCategoryChart(env) {
    const el = this.elements.categoryChart;
    if (!el) return;
    el.replaceChildren();
    const dist = env.currentObservation?.categoryDistribution || [];
    el.appendChild(
      createFrequencyBarChart(
        dist.map((d) => ({ label: d.category, count: d.count, percentage: d.percentage })),
        'Current Observation Category Distribution'
      )
    );
  }

  _renderMap(env) {
    const obs = env.currentObservation;
    const sel = this.elements.mapFilterSelect;
    if (sel) {
      const cats = obs?.categories || [];
      const desired = ['all', ...cats];
      const existing = Array.from(sel.options).map((o) => o.value);
      if (desired.join('|') !== existing.join('|')) {
        sel.replaceChildren();
        const allOpt = document.createElement('option');
        allOpt.value = 'all';
        allOpt.textContent = 'All Categories';
        sel.appendChild(allOpt);
        for (const cat of cats) {
          const opt = document.createElement('option');
          opt.value = cat;
          opt.textContent = cat;
          sel.appendChild(opt);
        }
      }
      if (!desired.includes(this._mapCategoryFilter)) this._mapCategoryFilter = 'all';
      sel.value = this._mapCategoryFilter;
    }

    if (this.envMap) {
      this.envMap.render(obs, this._mapCategoryFilter);
    }
  }

  _renderChanges(env) {
    const list = this.elements.changesList;
    if (!list) return;
    const changes = env.recentChanges || [];
    list.replaceChildren();

    if (changes.length === 0) {
      list.hidden = true;
      if (this.elements.changesEmpty) this.elements.changesEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.changesEmpty) this.elements.changesEmpty.hidden = true;

    for (const chg of changes.slice(0, 10)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const tag = document.createElement('span');
      tag.className = 'hud-activity-item__tag';
      tag.textContent = chg.observationId;

      const cert = document.createElement('span');
      cert.className = `hud-status ${chg.uncertain ? 'hud-status--warn' : 'hud-status--cyan'}`;
      cert.textContent = chg.uncertain ? 'UNCERTAIN (<50%)' : 'DETECTED';

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(chg.timestamp).toLocaleTimeString();

      top.append(tag, cert, time);

      const p = document.createElement('p');
      p.className = 'da-history-item__summary';
      p.textContent = chg.summary;

      info.append(top, p);
      li.appendChild(info);
      list.appendChild(li);
    }
  }

  _renderAnomalies(env) {
    // Sync configurable rule checkboxes
    const rules = env.rules || {};
    for (const cb of this.elements.ruleCheckboxes) {
      const key = cb.dataset.anomalyRule;
      if (key && typeof rules[key] === 'boolean') cb.checked = rules[key];
    }

    const active = (env.anomalies || []).filter((a) => !a.dismissed);
    if (this.elements.anomalyBadge) {
      this.elements.anomalyBadge.textContent = `${active.length} ACTIVE`;
      this.elements.anomalyBadge.className = `hud-status ${active.length > 0 ? 'hud-status--warn' : 'hud-status--ready'}`;
    }

    const list = this.elements.anomalyList;
    if (!list) return;
    list.replaceChildren();

    if (active.length === 0) {
      list.hidden = true;
      if (this.elements.anomalyEmpty) this.elements.anomalyEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.anomalyEmpty) this.elements.anomalyEmpty.hidden = true;

    for (const alert of active) {
      const li = document.createElement('li');
      li.className = `notif-item notif-item--${alert.severity}`;

      const info = document.createElement('div');
      info.className = 'notif-item__info';

      const top = document.createElement('div');
      top.className = 'notif-item__top';

      const tag = document.createElement('span');
      tag.className = `hud-status ${alert.simulated ? 'hud-status--purple' : 'hud-status--warn'}`;
      tag.textContent = alert.simulated ? 'SIMULATION' : alert.severity.toUpperCase();

      const title = document.createElement('strong');
      title.className = 'notif-item__title';
      title.textContent = alert.title;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(alert.timestamp).toLocaleTimeString();

      top.append(tag, title, time);

      const desc = document.createElement('p');
      desc.className = 'notif-item__desc';
      desc.textContent = alert.explanation;

      info.append(top, desc);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const detailBtn = document.createElement('button');
      detailBtn.type = 'button';
      detailBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      detailBtn.textContent = 'Inspect';
      detailBtn.addEventListener('click', () => this._openDetailsModal(`Alert Details — ${alert.title}`, alert));

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.addEventListener('click', () => this.scanner.dismissAlert(alert.id));

      actions.append(detailBtn, dismissBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _renderProcessingInfo(env) {
    const pm = env.currentObservation?.processingMetadata;
    if (this.elements.procModel) {
      this.elements.procModel.textContent = pm ? `${pm.modelName} (${pm.delegate})` : 'EfficientDet-Lite0 (Idle)';
    }
    if (this.elements.procDuration) {
      this.elements.procDuration.textContent = pm ? `${pm.durationMs} ms` : '—';
    }
    if (this.elements.procInterval) {
      this.elements.procInterval.textContent = `${env.scanIntervalMs || 1000} ms`;
    }
    if (this.elements.procFailures) {
      this.elements.procFailures.textContent = String(env.consecutiveFailures || 0);
    }
  }

  _renderHistory(env) {
    const list = this.elements.historyList;
    if (!list) return;
    const records = env.history || [];
    list.replaceChildren();

    if (records.length === 0) {
      list.hidden = true;
      if (this.elements.historyEmpty) this.elements.historyEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.historyEmpty) this.elements.historyEmpty.hidden = true;

    for (const rec of records.slice(0, 20)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const tag = document.createElement('span');
      tag.className = 'hud-activity-item__tag';
      tag.textContent = rec.observationId || 'ENV';

      const count = document.createElement('strong');
      count.textContent = `${rec.objectCount} object(s) · ${rec.inputType}`;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(rec.timestamp).toLocaleTimeString();

      top.append(tag, count, time);

      const summary = document.createElement('p');
      summary.className = 'da-history-item__summary';
      summary.textContent = rec.sceneSummary || 'Environmental observation record';

      info.append(top, summary);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const detailsBtn = document.createElement('button');
      detailsBtn.type = 'button';
      detailsBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      detailsBtn.textContent = 'Details';
      detailsBtn.addEventListener('click', () =>
        this._openDetailsModal(`Observation ${rec.observationId}`, rec)
      );

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.setAttribute('aria-label', `Delete observation ${rec.observationId}`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        void this.scanner.deleteObservationRecord(rec.id);
      });

      actions.append(detailsBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _openDetailsModal(title, data) {
    if (!this.modalManager) return;
    const pre = document.createElement('pre');
    pre.className = 'intel-task-output';
    pre.textContent = JSON.stringify(data, null, 2);
    this.modalManager.open({
      title,
      content: pre,
      actions: [{ label: 'Close', variant: 'primary' }],
    });
  }
}
