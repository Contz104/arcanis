/**
 * ARCANIS — The Arcane Vision Engine
 * Visual Information Tracking Dashboard View (Phase 03 — Milestone 03)
 *
 * Displays genuine tracking engine metrics, active temporary tracking records,
 * lifecycle counts (New / Active / Missing / Reacquired / Expired), tracking
 * configuration controls, and IndexedDB tracking history.
 */

import { SYSTEM_EVENTS, TRACKING_STATUSES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'VisualTrackingView',
  milestone: 'Phase 03 — Milestone 03',
  implemented: true,
});

function formatDuration(ms) {
  const n = Number(ms) || 0;
  if (n < 1000) return `${n} ms`;
  return `${(n / 1000).toFixed(1)} s`;
}

function statusVariant(status) {
  if (status === TRACKING_STATUSES.ACTIVE || status === TRACKING_STATUSES.REACQUIRED) return 'ready';
  if (status === TRACKING_STATUSES.NEW) return 'cyan';
  if (status === TRACKING_STATUSES.MISSING) return 'warn';
  return 'muted';
}

export class VisualTrackingView {
  /**
   * @param {{
   *   trackingEngine: import('../vision/object-tracking-engine.js').ObjectTrackingEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   modalManager?: import('./modal-manager.js').ModalManager | null,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ trackingEngine, stateManager, eventManager, modalManager = null, onConfirmAction = null }) {
    this.engine = trackingEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._cleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      statusBadge: document.getElementById('trk-status-badge'),
      activeCountVal: document.getElementById('trk-count-active'),
      newCountVal: document.getElementById('trk-count-new'),
      missingCountVal: document.getElementById('trk-count-missing'),
      expiredCountVal: document.getElementById('trk-count-expired'),
      categoriesVal: document.getElementById('trk-categories-val'),
      durationVal: document.getElementById('trk-duration-val'),
      perfMsVal: document.getElementById('trk-perf-ms'),

      // Controls
      toggleEnabledBtn: document.getElementById('btn-trk-toggle-enabled'),
      resetSessionBtn: document.getElementById('btn-trk-reset-session'),
      stopSessionBtn: document.getElementById('btn-trk-stop-session'),

      // Configuration inputs
      maxRecordsSlider: document.getElementById('range-trk-max-records'),
      maxRecordsVal: document.getElementById('val-trk-max-records'),
      thresholdSlider: document.getElementById('range-trk-threshold'),
      thresholdVal: document.getElementById('val-trk-threshold'),
      missedSlider: document.getElementById('range-trk-missed'),
      missedVal: document.getElementById('val-trk-missed'),
      trailDurSlider: document.getElementById('range-trk-trail-dur'),
      trailDurVal: document.getElementById('val-trk-trail-dur'),
      retentionSelect: document.getElementById('select-trk-retention'),
      showTrailsCheck: document.getElementById('check-trk-trails'),
      showLabelsCheck: document.getElementById('check-trk-labels'),
      showStatusCheck: document.getElementById('check-trk-status'),

      // Active records & history
      recordsList: document.getElementById('trk-records-list'),
      recordsEmpty: document.getElementById('trk-records-empty'),
      historyList: document.getElementById('trk-history-list'),
      historyEmpty: document.getElementById('trk-history-empty'),
      clearHistoryBtn: document.getElementById('btn-trk-clear-history'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    if (!this.elements.statusBadge) return;
    const trk = state.tracking;
    if (!trk) return;
    const cfg = trk.config;

    // Status & Counters
    const badgeVariant = !cfg.enabled ? 'muted' : trk.active ? 'ready' : 'cyan';
    this.elements.statusBadge.textContent = trk.status || 'READY';
    this.elements.statusBadge.className = `hud-status hud-status--${badgeVariant}`;

    if (this.elements.activeCountVal) this.elements.activeCountVal.textContent = String(trk.counts?.active ?? 0);
    if (this.elements.newCountVal) this.elements.newCountVal.textContent = String(trk.counts?.new ?? 0);
    if (this.elements.missingCountVal) this.elements.missingCountVal.textContent = String(trk.counts?.missing ?? 0);
    if (this.elements.expiredCountVal) this.elements.expiredCountVal.textContent = String(trk.counts?.expiredSessionTotal ?? 0);
    if (this.elements.categoriesVal) {
      this.elements.categoriesVal.textContent =
        trk.categories?.length > 0 ? trk.categories.slice(0, 4).join(', ') : 'None';
    }
    if (this.elements.durationVal) {
      this.elements.durationVal.textContent = formatDuration(trk.longestDurationMs || 0);
    }
    if (this.elements.perfMsVal) {
      this.elements.perfMsVal.textContent = `${trk.lastProcessingMs || 0} ms`;
    }

    // Buttons & Config controls
    if (this.elements.toggleEnabledBtn) {
      this.elements.toggleEnabledBtn.textContent = cfg.enabled ? 'Tracking: Enabled' : 'Tracking: Disabled';
      this.elements.toggleEnabledBtn.setAttribute('aria-pressed', String(cfg.enabled));
    }
    if (this.elements.stopSessionBtn) {
      this.elements.stopSessionBtn.disabled = !trk.active;
    }

    this._syncRange(this.elements.maxRecordsSlider, this.elements.maxRecordsVal, cfg.maxActiveRecords, String(cfg.maxActiveRecords));
    this._syncRange(this.elements.thresholdSlider, this.elements.thresholdVal, Math.round(cfg.associationThreshold * 100), `${Math.round(cfg.associationThreshold * 100)}%`);
    this._syncRange(this.elements.missedSlider, this.elements.missedVal, cfg.missedFrameTolerance, `${cfg.missedFrameTolerance} frames`);
    this._syncRange(this.elements.trailDurSlider, this.elements.trailDurVal, cfg.trailDurationMs, `${(cfg.trailDurationMs / 1000).toFixed(1)} s`);
    if (this.elements.retentionSelect) this.elements.retentionSelect.value = String(cfg.historyRetention);
    if (this.elements.showTrailsCheck) this.elements.showTrailsCheck.checked = Boolean(cfg.showTrails);
    if (this.elements.showLabelsCheck) this.elements.showLabelsCheck.checked = Boolean(cfg.showTrackingLabels);
    if (this.elements.showStatusCheck) this.elements.showStatusCheck.checked = Boolean(cfg.showTrackingStatus);

    this._renderActiveRecords(trk.records || []);
    this._renderHistory(trk.history || []);
  }

  destroy() {
    for (const off of this._cleanups) off();
    this._cleanups = [];
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._cleanups.push(() => el.removeEventListener(evt, fn));
    };

    on(this.elements.toggleEnabledBtn, 'click', () => {
      const next = !this.engine.getConfig().enabled;
      this.engine.updateConfig({ enabled: next });
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: `Visual Information Tracking ${next ? 'enabled' : 'disabled'}.`,
        variant: next ? 'cyan' : 'warn',
      });
    });

    on(this.elements.resetSessionBtn, 'click', () => {
      void this.engine.resetSession();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Temporary tracking session IDs reset.',
        variant: 'cyan',
      });
    });

    on(this.elements.stopSessionBtn, 'click', () => {
      void this.engine.stopSession('user');
    });

    on(this.elements.maxRecordsSlider, 'input', (e) => this.engine.updateConfig({ maxActiveRecords: Number(e.target.value) }));
    on(this.elements.thresholdSlider, 'input', (e) => this.engine.updateConfig({ associationThreshold: Number(e.target.value) / 100 }));
    on(this.elements.missedSlider, 'input', (e) => this.engine.updateConfig({ missedFrameTolerance: Number(e.target.value) }));
    on(this.elements.trailDurSlider, 'input', (e) => this.engine.updateConfig({ trailDurationMs: Number(e.target.value) }));
    on(this.elements.retentionSelect, 'change', (e) => this.engine.updateConfig({ historyRetention: Number(e.target.value) }));
    on(this.elements.showTrailsCheck, 'change', (e) => this.engine.updateConfig({ showTrails: e.target.checked }));
    on(this.elements.showLabelsCheck, 'change', (e) => this.engine.updateConfig({ showTrackingLabels: e.target.checked }));
    on(this.elements.showStatusCheck, 'change', (e) => this.engine.updateConfig({ showTrackingStatus: e.target.checked }));

    on(this.elements.clearHistoryBtn, 'click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Tracking History?',
          message: 'This will remove locally saved temporary tracking session summaries from IndexedDB (tracking_history).',
          confirmLabel: 'Clear History',
          onConfirm: () => this.engine.clearHistory(),
        });
      } else {
        void this.engine.clearHistory();
      }
    });
  }

  _renderActiveRecords(records) {
    const list = this.elements.recordsList;
    if (!list) return;
    list.replaceChildren();

    if (records.length === 0) {
      list.hidden = true;
      if (this.elements.recordsEmpty) this.elements.recordsEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.recordsEmpty) this.elements.recordsEmpty.hidden = true;

    for (const rec of records) {
      const li = document.createElement('li');
      li.className = 'recog-object-item';

      const head = document.createElement('div');
      head.className = 'recog-object-item__head';

      const title = document.createElement('strong');
      title.textContent = `${rec.trackingId} · ${rec.category}`;

      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${statusVariant(rec.status)}`;
      badge.textContent = rec.status;

      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'recog-object-item__meta';
      const conf = typeof rec.confidencePct === 'number' ? `${rec.confidencePct}%` : rec.certainty;
      meta.textContent =
        `Updates: ${rec.updateCount} · Duration: ${formatDuration(rec.trackingDurationMs)} · ` +
        `Image Δ: ${rec.displacementPx?.magnitude ?? 0}px · Box: ${rec.currentBox?.width}×${rec.currentBox?.height}px · Conf: ${conf}`;

      li.append(head, meta);
      list.appendChild(li);
    }
  }

  _renderHistory(history) {
    const list = this.elements.historyList;
    if (!list) return;
    list.replaceChildren();

    if (history.length === 0) {
      list.hidden = true;
      if (this.elements.historyEmpty) this.elements.historyEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.historyEmpty) this.elements.historyEmpty.hidden = true;

    for (const item of history.slice(0, 20)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const tag = document.createElement('span');
      tag.className = 'hud-activity-item__tag';
      tag.textContent = item.trackingId;

      const title = document.createElement('strong');
      title.textContent = `${item.category} (${item.updateCount} updates)`;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(item.lastSeenAt).toLocaleTimeString();

      top.append(tag, title, time);

      const sum = document.createElement('p');
      sum.className = 'da-history-item__summary';
      sum.textContent = `Duration: ${formatDuration(item.trackingDurationMs)} · Final Status: ${item.status}`;

      info.append(top, sum);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const detBtn = document.createElement('button');
      detBtn.type = 'button';
      detBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      detBtn.textContent = 'Details';
      detBtn.addEventListener('click', () => this._openDetailsModal(item));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.setAttribute('aria-label', `Delete tracking record ${item.trackingId}`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        void this.engine.deleteHistoryRecord(item.id);
      });

      actions.append(detBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _openDetailsModal(item) {
    if (!this.modalManager) return;
    const pre = document.createElement('pre');
    pre.className = 'intel-task-output';
    pre.textContent = JSON.stringify(item, null, 2);
    this.modalManager.open({
      title: `Tracking Session — ${item.trackingId}`,
      content: pre,
      actions: [{ label: 'Close', variant: 'primary' }],
    });
  }

  _syncRange(el, readout, val, text) {
    if (el) el.value = String(val);
    if (readout) readout.textContent = text;
  }
}
