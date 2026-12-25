/**
 * ARCANIS — The Arcane Vision Engine
 * Tactical Intelligence Dashboard View (Phase 02 — Milestone 05)
 *
 * Renders the unified Phase 02 Tactical Intelligence Dashboard:
 * 1. Intelligence Overview & Controls    7. Anomaly & Alert Summary
 * 2. Overall System Status               8. Data Correlation Results
 * 3. Active Intelligence Modules         9. Information Priority Overview
 * 4. Data Analysis Summary              10. Decision Support Recommendations
 * 5. Visual Recognition Summary         11. Recent Intelligence Reports (Preview/JSON/CSV/Print)
 * 6. Environmental Awareness Summary    12. Integrated Priority-Filtered Timeline
 */

import { PRIORITY_LEVELS, SYSTEM_EVENTS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'TacticalIntelligenceView',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

function priorityVariant(level) {
  if (level === PRIORITY_LEVELS.CRITICAL) return 'error';
  if (level === PRIORITY_LEVELS.HIGH) return 'warn';
  if (level === PRIORITY_LEVELS.NORMAL) return 'cyan';
  if (level === PRIORITY_LEVELS.LOW) return 'purple';
  return 'muted';
}

export class TacticalIntelligenceView {
  /**
   * @param {{
   *   tacticalEngine: import('../intelligence/tactical-analysis-engine.js').TacticalAnalysisEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   modalManager?: import('./modal-manager.js').ModalManager | null,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({
    tacticalEngine,
    stateManager,
    eventManager,
    modalManager = null,
    onConfirmAction = null,
  }) {
    this.tacticalEngine = tacticalEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._priorityFilter = 'all';
    this._cleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      statusBadge: document.getElementById('tac-status-badge'),
      overallPriority: document.getElementById('tac-overall-priority'),
      activeSourcesVal: document.getElementById('tac-active-sources'),
      corrCountVal: document.getElementById('tac-corr-count'),
      recCountVal: document.getElementById('tac-rec-count'),
      summaryHeadline: document.getElementById('tac-summary-headline'),
      historyComparison: document.getElementById('tac-history-comparison'),

      // Action buttons & configuration
      runFusionBtn: document.getElementById('btn-tac-run-fusion'),
      createReportBtn: document.getElementById('btn-tac-create-report'),
      configToggleBtn: document.getElementById('btn-tac-config-toggle'),
      configPanel: document.getElementById('tac-config-panel'),
      sourceCheckboxes: Array.from(document.querySelectorAll('[data-tac-source]')),
      boostSelect: document.getElementById('select-tac-boost'),
      includeSimCheckbox: document.getElementById('check-tac-include-sim'),

      // Module overview summaries
      modSystemVal: document.getElementById('tac-mod-system'),
      modAnalysisVal: document.getElementById('tac-mod-analysis'),
      modVisionVal: document.getElementById('tac-mod-vision'),
      modEnvVal: document.getElementById('tac-mod-env'),
      modAnomalyVal: document.getElementById('tac-mod-anomaly'),
      modMissingText: document.getElementById('tac-mod-missing'),

      // Correlations
      corrList: document.getElementById('tac-correlations-list'),
      corrEmpty: document.getElementById('tac-correlations-empty'),

      // Priority Overview
      priorityList: document.getElementById('tac-priorities-list'),
      priorityEmpty: document.getElementById('tac-priorities-empty'),

      // Decision Support
      recsList: document.getElementById('tac-recommendations-list'),
      recsEmpty: document.getElementById('tac-recommendations-empty'),

      // Recent Intelligence Reports
      reportsList: document.getElementById('tac-reports-list'),
      reportsEmpty: document.getElementById('tac-reports-empty'),
      clearReportsBtn: document.getElementById('btn-tac-clear-reports'),

      // Integrated Priority-Filtered Timeline
      timelinePrioritySelect: document.getElementById('select-tac-timeline-priority'),
      timelineList: document.getElementById('tac-timeline-list'),
      timelineEmpty: document.getElementById('tac-timeline-empty'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    if (!this.elements.statusBadge) return;
    const tac = state.tactical;
    if (!tac) return;

    this._renderOverview(tac, state);
    this._renderConfig(tac.config);
    this._renderCorrelations(tac.correlations || []);
    this._renderPriorities(tac.priorities || []);
    this._renderRecommendations(tac.recommendations || []);
    this._renderReports(tac.reports || []);
    this._renderIntegratedTimeline();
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

    on(this.elements.runFusionBtn, 'click', () => {
      const res = this.tacticalEngine.runTacticalSynthesis();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: res.ok
          ? `Tactical fusion complete: ${res.correlations.length} correlation(s), ${res.recommendations.length} recommendation(s).`
          : `Fusion failed: ${res.error}`,
        variant: res.ok ? 'cyan' : 'error',
      });
    });

    on(this.elements.createReportBtn, 'click', async () => {
      const res = await this.tacticalEngine.createReport();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: res.ok
          ? `Intelligence Report ${res.report.reportId} created locally.`
          : `Report creation failed: ${res.error}`,
        variant: res.ok ? 'cyan' : 'error',
      });
    });

    on(this.elements.configToggleBtn, 'click', () => {
      if (!this.elements.configPanel) return;
      const hidden = !this.elements.configPanel.hidden;
      this.elements.configPanel.hidden = hidden;
      this.elements.configToggleBtn.setAttribute('aria-expanded', String(!hidden));
    });

    for (const cb of this.elements.sourceCheckboxes) {
      on(cb, 'change', () => {
        const key = cb.dataset.tacSource;
        if (!key) return;
        this.tacticalEngine.updateConfig({ enabledSources: { [key]: cb.checked } });
      });
    }

    on(this.elements.boostSelect, 'change', (e) => {
      this.tacticalEngine.updateConfig({ priorityRules: { userImportanceBoost: e.target.value } });
    });

    on(this.elements.includeSimCheckbox, 'change', (e) => {
      this.tacticalEngine.updateConfig({ reportPreferences: { includeSimulated: e.target.checked } });
    });

    on(this.elements.clearReportsBtn, 'click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Stored Intelligence Reports?',
          message: 'This will remove all locally saved reports from IndexedDB (intelligence_reports).',
          confirmLabel: 'Clear Reports',
          onConfirm: () => this.tacticalEngine.clearReports(),
        });
      } else {
        void this.tacticalEngine.clearReports();
      }
    });

    on(this.elements.timelinePrioritySelect, 'change', (e) => {
      this._priorityFilter = e.target.value;
      this._renderIntegratedTimeline();
    });
  }

  _renderOverview(tac, state) {
    this.elements.statusBadge.textContent = String(tac.status || 'READY').toUpperCase();
    this.elements.statusBadge.className = `hud-status ${tac.status === 'COMPLETED' ? 'hud-status--ready' : tac.status === 'ERROR' ? 'hud-status--error' : 'hud-status--cyan'}`;

    const snap = tac.fusedSnapshot;
    if (this.elements.overallPriority) {
      this.elements.overallPriority.textContent = tac.overallPriority || PRIORITY_LEVELS.INFORMATIONAL;
      this.elements.overallPriority.className = `overview-metric__value overview-metric__value--${priorityVariant(tac.overallPriority)}`;
    }
    if (this.elements.activeSourcesVal) {
      this.elements.activeSourcesVal.textContent = snap ? `${snap.activeSources.length} Active` : 'Awaiting Fusion';
    }
    if (this.elements.corrCountVal) {
      this.elements.corrCountVal.textContent = String((tac.correlations || []).length);
    }
    if (this.elements.recCountVal) {
      this.elements.recCountVal.textContent = String((tac.recommendations || []).length);
    }
    if (this.elements.summaryHeadline) {
      this.elements.summaryHeadline.textContent =
        tac.summary?.headline ||
        'Tap "Run Tactical Fusion" to correlate genuine outputs across Data Analysis, Visual Recognition, Environmental Awareness, and System Status.';
    }
    if (this.elements.historyComparison) {
      this.elements.historyComparison.textContent =
        tac.historicalComparison?.summary || 'Historical comparison becomes available after two fusion runs.';
    }

    // Honest live module status summaries
    if (this.elements.modSystemVal) {
      this.elements.modSystemVal.textContent = state.system.online ? state.system.statusLabel : 'OFFLINE';
    }
    if (this.elements.modAnalysisVal) {
      const a = state.intelligence?.analysis;
      this.elements.modAnalysisVal.textContent = `${a?.completedTasks ?? 0} done · ${a?.failedTasks ?? 0} failed`;
    }
    if (this.elements.modVisionVal) {
      const r = state.recognition;
      this.elements.modVisionVal.textContent = `${r?.status || 'IDLE'} · ${(r?.objects || []).length} obj`;
    }
    if (this.elements.modEnvVal) {
      const e = state.environment;
      this.elements.modEnvVal.textContent = e?.currentObservation
        ? `${e.currentObservation.observationId} (${e.status})`
        : e?.status || 'Scanner Offline';
    }
    if (this.elements.modAnomalyVal) {
      const active = (state.environment?.anomalies || []).filter((a) => !a.dismissed);
      this.elements.modAnomalyVal.textContent = `${active.length} active`;
    }
    if (this.elements.modMissingText) {
      const missing = snap?.missingSources || [];
      this.elements.modMissingText.textContent =
        missing.length > 0
          ? `Incomplete / idle sources: ${missing.join(', ')}.`
          : snap
            ? 'All enabled intelligence sources contributed data to the latest fusion.'
            : 'Source coverage will be verified when Tactical Fusion runs.';
    }
  }

  _renderConfig(config) {
    if (!config) return;
    for (const cb of this.elements.sourceCheckboxes) {
      const key = cb.dataset.tacSource;
      if (key && typeof config.enabledSources?.[key] === 'boolean') {
        cb.checked = config.enabledSources[key];
      }
    }
    if (this.elements.boostSelect && config.priorityRules?.userImportanceBoost) {
      this.elements.boostSelect.value = config.priorityRules.userImportanceBoost;
    }
    if (this.elements.includeSimCheckbox && typeof config.reportPreferences?.includeSimulated === 'boolean') {
      this.elements.includeSimCheckbox.checked = config.reportPreferences.includeSimulated;
    }
  }

  _renderCorrelations(correlations) {
    const list = this.elements.corrList;
    if (!list) return;
    list.replaceChildren();

    if (correlations.length === 0) {
      list.hidden = true;
      if (this.elements.corrEmpty) this.elements.corrEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.corrEmpty) this.elements.corrEmpty.hidden = true;

    for (const c of correlations.slice(0, 12)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const typeTag = document.createElement('span');
      typeTag.className = 'hud-activity-item__tag';
      typeTag.textContent = c.type;

      const src = document.createElement('strong');
      src.textContent = (c.sources || []).join(' ↔ ');

      top.append(typeTag, src);

      if (c.simulated) {
        const simTag = document.createElement('span');
        simTag.className = 'hud-status hud-status--purple';
        simTag.textContent = 'SIMULATED';
        top.appendChild(simTag);
      }

      const exp = document.createElement('p');
      exp.className = 'da-history-item__summary';
      exp.textContent = c.explanation;

      info.append(top, exp);
      li.appendChild(info);
      list.appendChild(li);
    }
  }

  _renderPriorities(items) {
    const list = this.elements.priorityList;
    if (!list) return;
    list.replaceChildren();

    if (items.length === 0) {
      list.hidden = true;
      if (this.elements.priorityEmpty) this.elements.priorityEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.priorityEmpty) this.elements.priorityEmpty.hidden = true;

    for (const item of items.slice(0, 10)) {
      const li = document.createElement('li');
      li.className = 'recog-object-item';

      const head = document.createElement('div');
      head.className = 'recog-object-item__head';

      const title = document.createElement('strong');
      title.textContent = `${item.sourceModule} · ${item.category}`;

      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${priorityVariant(item.level)}`;
      badge.textContent = item.level;

      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'recog-object-item__meta';
      meta.textContent = `${item.summary} | Rule explanation: ${(item.reasons || []).join(' ')}`;

      li.append(head, meta);
      list.appendChild(li);
    }
  }

  _renderRecommendations(recs) {
    const list = this.elements.recsList;
    if (!list) return;
    list.replaceChildren();

    if (recs.length === 0) {
      list.hidden = true;
      if (this.elements.recsEmpty) this.elements.recsEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.recsEmpty) this.elements.recsEmpty.hidden = true;

    for (const r of recs) {
      const li = document.createElement('li');
      li.className = 'recog-object-item';

      const head = document.createElement('div');
      head.className = 'recog-object-item__head';

      const title = document.createElement('strong');
      title.textContent = r.title;

      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${priorityVariant(r.priority)}`;
      badge.textContent = r.priority;

      head.append(title, badge);

      const body = document.createElement('p');
      body.className = 'recog-object-item__meta';
      body.textContent =
        `Observation: ${r.observationSummary} · Quality: ${r.informationQuality} · ` +
        `Suggested Action: ${r.suggestedAction}`;

      li.append(head, body);
      list.appendChild(li);
    }
  }

  _renderReports(reports) {
    const list = this.elements.reportsList;
    if (!list) return;
    list.replaceChildren();

    if (reports.length === 0) {
      list.hidden = true;
      if (this.elements.reportsEmpty) this.elements.reportsEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.reportsEmpty) this.elements.reportsEmpty.hidden = true;

    for (const rpt of reports.slice(0, 15)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const idTag = document.createElement('span');
      idTag.className = 'hud-activity-item__tag';
      idTag.textContent = rpt.reportId;

      const title = document.createElement('strong');
      title.textContent = rpt.overallPriority || PRIORITY_LEVELS.INFORMATIONAL;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(rpt.createdAt).toLocaleTimeString();

      top.append(idTag, title, time);

      const sum = document.createElement('p');
      sum.className = 'da-history-item__summary';
      sum.textContent = rpt.summary?.headline || rpt.title;

      info.append(top, sum);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const previewBtn = document.createElement('button');
      previewBtn.type = 'button';
      previewBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      previewBtn.textContent = 'Preview';
      previewBtn.addEventListener('click', () => this._openReportPreview(rpt));

      const jsonBtn = document.createElement('button');
      jsonBtn.type = 'button';
      jsonBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      jsonBtn.textContent = 'JSON';
      jsonBtn.addEventListener('click', () => this._downloadExport(rpt.reportId, 'json'));

      const csvBtn = document.createElement('button');
      csvBtn.type = 'button';
      csvBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      csvBtn.textContent = 'CSV';
      csvBtn.addEventListener('click', () => this._downloadExport(rpt.reportId, 'csv'));

      const printBtn = document.createElement('button');
      printBtn.type = 'button';
      printBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      printBtn.textContent = 'Print';
      printBtn.addEventListener('click', () => this._printReport(rpt.reportId));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.setAttribute('aria-label', `Delete report ${rpt.reportId}`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        void this.tacticalEngine.deleteReport(rpt.id);
      });

      actions.append(previewBtn, jsonBtn, csvBtn, printBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _renderIntegratedTimeline() {
    const list = this.elements.timelineList;
    if (!list) return;

    const entries = this.tacticalEngine.getIntegratedTimeline({
      priority: this._priorityFilter,
    });

    list.replaceChildren();
    if (entries.length === 0) {
      list.hidden = true;
      if (this.elements.timelineEmpty) this.elements.timelineEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.timelineEmpty) this.elements.timelineEmpty.hidden = true;

    for (const e of entries.slice(0, 15)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const mod = document.createElement('span');
      mod.className = 'hud-activity-item__tag';
      mod.textContent = e.module;

      const prio = document.createElement('span');
      prio.className = `hud-status hud-status--${priorityVariant(e.priorityLevel)}`;
      prio.textContent = e.priorityLevel;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(e.timestamp).toLocaleTimeString();

      top.append(mod, prio, time);

      if (e.relationshipCount > 0) {
        const rel = document.createElement('span');
        rel.className = 'hud-status hud-status--cyan';
        rel.textContent = `${e.relationshipCount} LINK(S)`;
        top.appendChild(rel);
      }

      const sum = document.createElement('p');
      sum.className = 'da-history-item__summary';
      sum.textContent = `${e.title}: ${e.summary}`;

      info.append(top, sum);
      li.appendChild(info);
      list.appendChild(li);
    }
  }

  _openReportPreview(report) {
    if (!this.modalManager) return;
    const pre = document.createElement('pre');
    pre.className = 'intel-task-output';
    pre.textContent = JSON.stringify(report, null, 2);

    this.modalManager.open({
      title: report.title || report.reportId,
      content: pre,
      actions: [
        {
          label: 'Export JSON',
          variant: 'secondary',
          onClick: () => this._downloadExport(report.reportId, 'json'),
        },
        {
          label: 'Export CSV',
          variant: 'secondary',
          onClick: () => this._downloadExport(report.reportId, 'csv'),
        },
        { label: 'Close', variant: 'primary' },
      ],
    });
  }

  _downloadExport(reportId, format) {
    const exp = this.tacticalEngine.exportReport(reportId, format);
    if (!exp.ok) return;
    const blob = new Blob([exp.content], { type: exp.mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = exp.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: `Exported ${exp.filename} locally.`,
      variant: 'cyan',
    });
  }

  _printReport(reportId) {
    const exp = this.tacticalEngine.exportReport(reportId, 'html');
    if (!exp.ok || typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'noopener,noreferrer');
    if (!win) {
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Popup blocked. Allow popups or export JSON/CSV instead.',
        variant: 'warn',
      });
      return;
    }
    win.document.open();
    win.document.write(exp.content);
    win.document.close();
    win.focus();
    win.print();
  }
}
