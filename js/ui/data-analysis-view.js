/**
 * ARCANIS — The Arcane Vision Engine
 * Data Analysis & Information Processing UI Controller (Phase 02 — Milestone 01)
 *
 * Binds Analysis Overview, Data Input Panel, 4 Analysis Tools, Results &
 * Visualizations Panel, and Searchable History Panel cleanly to DataAnalysisEngine.
 */

import { ANALYSIS_TYPES, PIPELINE_STATUSES, SYSTEM_EVENTS } from '../utils/constants.js';
import {
  createFrequencyBarChart,
  createStructuredTable,
  createSummaryCards,
  createTrendChart,
} from './visualizations.js';

export const MODULE_META = Object.freeze({
  name: 'DataAnalysisView',
  milestone: 'Phase 02 — Milestone 01',
  implemented: true,
});

// Controlled test datasets loaded ONLY when the user explicitly clicks a sample preset
const ON_DEMAND_SAMPLES = Object.freeze({
  numeric: JSON.stringify([18, 22, 24, 21, 26, 28, 25, 30, 29, 32], null, 2),
  events: JSON.stringify(
    [
      { id: 'ev-1', category: 'camera', status: 'ok', value: 24, timestamp: '2026-12-26T00:10:00Z' },
      { id: 'ev-2', category: 'camera', status: 'ok', value: 25, timestamp: '2026-12-26T00:11:00Z' },
      { id: 'ev-3', category: 'system', status: 'warn', value: 11, timestamp: '2026-12-26T00:12:00Z' },
      { id: 'ev-4', category: 'camera', status: 'ok', value: 26, timestamp: '2026-12-26T00:13:00Z' },
      { id: 'ev-2', category: 'camera', status: 'ok', value: 25, timestamp: '2026-12-26T00:11:00Z' },
    ],
    null,
    2
  ),
  imageMeta: JSON.stringify(
    {
      label: 'front-camera-sample',
      width: 1280,
      height: 720,
      aspectRatio: '16:9',
      mimeType: 'image/png',
      cameraFacing: 'user',
      timestamp: '2026-12-26T00:15:00Z',
      tags: ['local', 'hd', 'optical'],
    },
    null,
    2
  ),
});

export class DataAnalysisView {
  /**
   * @param {{
   *   dataAnalysisEngine: import('../intelligence/data-analysis-engine.js').DataAnalysisEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   modalManager: import('./modal-manager.js').ModalManager,
   *   onConfirmAction: (cfg: { title: string, message: string, confirmLabel: string, onConfirm: () => Promise<void> | void }) => void,
   * }} deps
   */
  constructor({ dataAnalysisEngine, stateManager, eventManager, modalManager, onConfirmAction }) {
    this.engine = dataAnalysisEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._filterState = { query: '', analysisType: 'all', status: 'all' };
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      overviewTotal: document.getElementById('da-overview-total'),
      overviewCompleted: document.getElementById('da-overview-completed'),
      overviewFailed: document.getElementById('da-overview-failed'),
      overviewLatest: document.getElementById('da-overview-latest'),

      inputTextarea: document.getElementById('da-input-json'),
      validationBadge: document.getElementById('da-validation-badge'),
      validationMessage: document.getElementById('da-validation-message'),
      sampleSelect: document.getElementById('da-sample-select'),
      loadSampleBtn: document.getElementById('btn-da-load-sample'),
      loadActivityBtn: document.getElementById('btn-da-load-activity'),
      clearInputBtn: document.getElementById('btn-da-clear-input'),

      toolButtons: Array.from(document.querySelectorAll('.da-tool-btn[data-analysis-type]')),

      resultEmpty: document.getElementById('da-result-empty'),
      resultContent: document.getElementById('da-result-content'),
      resultMeta: document.getElementById('da-result-meta'),
      resultSummary: document.getElementById('da-result-summary'),
      resultError: document.getElementById('da-result-error'),
      resultViz: document.getElementById('da-result-viz'),
      resultJson: document.getElementById('da-result-json'),

      historySearch: document.getElementById('da-history-search'),
      historyTypeFilter: document.getElementById('da-history-type-filter'),
      historyList: document.getElementById('da-history-list'),
      historyEmpty: document.getElementById('da-history-empty'),
      clearHistoryBtn: document.getElementById('btn-da-clear-history'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    const analysis = state.intelligence?.analysis;
    if (!analysis || !this.elements.overviewTotal) return;

    this._setMetric(this.elements.overviewTotal, String(analysis.totalTasks || 0), 'cyan');
    this._setMetric(this.elements.overviewCompleted, String(analysis.completedTasks || 0), 'ready');
    this._setMetric(
      this.elements.overviewFailed,
      String(analysis.failedTasks || 0),
      analysis.failedTasks > 0 ? 'error' : 'muted'
    );
    this._setMetric(
      this.elements.overviewLatest,
      analysis.latestTimestamp ? new Date(analysis.latestTimestamp).toLocaleTimeString() : '—',
      analysis.latestTimestamp ? 'warn' : 'muted'
    );

    this._renderLatestResult(analysis.latestResult);
    this._renderHistoryList();
  }

  _bindEvents() {
    this.elements.inputTextarea?.addEventListener('input', () => {
      this._validateLiveInput();
    });

    this.elements.loadSampleBtn?.addEventListener('click', () => {
      const key = this.elements.sampleSelect?.value || 'numeric';
      if (this.elements.inputTextarea && ON_DEMAND_SAMPLES[key]) {
        this.elements.inputTextarea.value = ON_DEMAND_SAMPLES[key];
        this._validateLiveInput();
      }
    });

    this.elements.loadActivityBtn?.addEventListener('click', () => {
      const entries = this.stateManager.getSlice('activity')?.entries || [];
      if (this.elements.inputTextarea) {
        this.elements.inputTextarea.value = JSON.stringify(entries, null, 2);
        this._validateLiveInput();
      }
    });

    this.elements.clearInputBtn?.addEventListener('click', () => {
      if (this.elements.inputTextarea) {
        this.elements.inputTextarea.value = '';
        this._validateLiveInput();
      }
    });

    for (const btn of this.elements.toolButtons) {
      btn.addEventListener('click', () => {
        const type = btn.dataset.analysisType;
        if (type) {
          void this._executeTool(type);
        }
      });
    }

    this.elements.historySearch?.addEventListener('input', (e) => {
      this._filterState.query = e.target.value;
      this._renderHistoryList();
    });

    this.elements.historyTypeFilter?.addEventListener('change', (e) => {
      this._filterState.analysisType = e.target.value;
      this._renderHistoryList();
    });

    this.elements.clearHistoryBtn?.addEventListener('click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Analysis History?',
          message: 'This will permanently delete all locally stored analysis history records in intelligence_history.',
          confirmLabel: 'Clear History',
          onConfirm: async () => {
            await this.engine.clearHistory();
            this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
              message: 'Analysis history cleared.',
              variant: 'warn',
            });
          },
        });
      }
    });
  }

  _validateLiveInput() {
    const raw = this.elements.inputTextarea?.value ?? '';
    if (!raw.trim()) {
      this._setValidationBadge('AWAITING INPUT', 'hud-status--muted', 'Enter JSON data or load a sample dataset to analyze locally.');
      return;
    }

    const check = this.engine.parseAndValidateInput(raw);
    if (check.ok) {
      const sum = check.inputSummary;
      this._setValidationBadge(
        'VALID JSON',
        'hud-status--ready',
        `Structure: ${sum.structureType} · ${sum.recordCount} item(s)${sum.missingValueCount ? ` · ${sum.missingValueCount} missing value(s)` : ''}`
      );
    } else {
      this._setValidationBadge('INVALID INPUT', 'hud-status--error', check.error);
    }
  }

  async _executeTool(analysisType) {
    const raw = this.elements.inputTextarea?.value ?? '';
    const res = await this.engine.runAnalysis({ analysisType, rawInput: raw });

    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message:
        res.status === PIPELINE_STATUSES.COMPLETED
          ? `${analysisType} completed (${res.durationMs}ms via ${res.processingMethod}).`
          : `Analysis ${res.status}: ${res.error}`,
      variant: res.status === PIPELINE_STATUSES.COMPLETED ? 'cyan' : 'error',
    });
  }

  _renderLatestResult(result) {
    if (!this.elements.resultEmpty || !this.elements.resultContent) return;

    if (!result) {
      this.elements.resultEmpty.hidden = false;
      this.elements.resultContent.hidden = true;
      return;
    }

    this.elements.resultEmpty.hidden = true;
    this.elements.resultContent.hidden = false;

    // Metadata strip
    if (this.elements.resultMeta) {
      this.elements.resultMeta.replaceChildren();
      const pills = [
        { text: `TYPE: ${result.analysisType}`, cls: 'hud-status--cyan' },
        { text: `METHOD: ${result.processingMethod}`, cls: 'hud-status--purple' },
        {
          text: `STATUS: ${result.status}`,
          cls: result.status === PIPELINE_STATUSES.COMPLETED ? 'hud-status--ready' : 'hud-status--error',
        },
        { text: `${result.durationMs}ms`, cls: 'hud-status--warn' },
      ];
      for (const p of pills) {
        const span = document.createElement('span');
        span.className = `hud-status ${p.cls}`;
        span.textContent = p.text;
        this.elements.resultMeta.appendChild(span);
      }
    }

    // Error vs Summary
    if (result.error) {
      if (this.elements.resultError) {
        this.elements.resultError.hidden = false;
        this.elements.resultError.textContent = result.error;
      }
      if (this.elements.resultSummary) this.elements.resultSummary.hidden = true;
      if (this.elements.resultViz) this.elements.resultViz.replaceChildren();
    } else {
      if (this.elements.resultError) this.elements.resultError.hidden = true;
      if (this.elements.resultSummary) {
        this.elements.resultSummary.hidden = false;
        this.elements.resultSummary.textContent = result.data?.summary || 'Analysis completed.';
      }
      this._renderVisualizations(result);
    }

    if (this.elements.resultJson) {
      this.elements.resultJson.textContent = JSON.stringify(result, null, 2);
    }
  }

  _renderVisualizations(result) {
    const container = this.elements.resultViz;
    if (!container) return;
    container.replaceChildren();

    const data = result.data;
    if (!data) return;

    if (result.analysisType === ANALYSIS_TYPES.STATISTICAL && data.metrics) {
      const m = data.metrics;
      container.appendChild(
        createSummaryCards(
          [
            { label: 'Count', value: m.count, variant: 'cyan' },
            { label: 'Sum', value: m.sum, variant: 'cyan' },
            { label: 'Average', value: m.average, variant: 'ready' },
            { label: 'Median', value: m.median, variant: 'ready' },
            { label: 'Minimum', value: m.min, variant: 'warn' },
            { label: 'Maximum', value: m.max, variant: 'warn' },
          ],
          'Statistical Summary'
        )
      );

      if (Array.isArray(data.series) && data.series.length >= 2) {
        container.appendChild(
          createTrendChart(data.series, `Trend (${data.trend?.direction || 'series'})`)
        );
      }

      if (Array.isArray(data.frequencyDistribution) && data.frequencyDistribution.length > 0) {
        container.appendChild(createFrequencyBarChart(data.frequencyDistribution, 'Value Frequency Distribution'));
      }
    } else if (result.analysisType === ANALYSIS_TYPES.TRANSFORMATION) {
      container.appendChild(
        createSummaryCards(
          [
            { label: 'Input Items', value: data.inputCount ?? 0, variant: 'cyan' },
            { label: 'Unique Output', value: data.outputCount ?? 0, variant: 'ready' },
            { label: 'Duplicates Removed', value: data.duplicatesRemoved ?? 0, variant: 'warn' },
          ],
          'Transformation Summary'
        )
      );
      if (Array.isArray(data.groups) && data.groups.length > 0) {
        container.appendChild(createFrequencyBarChart(data.groups, `Grouped by "${data.groupKey}"`));
      }
      if (Array.isArray(data.tableColumns) && Array.isArray(data.transformedRecords)) {
        container.appendChild(createStructuredTable(data.tableColumns, data.transformedRecords, 'Normalized Records'));
      }
    } else if (result.analysisType === ANALYSIS_TYPES.PATTERN) {
      container.appendChild(
        createSummaryCards(
          [
            { label: 'Evaluated Items', value: data.totalItems ?? 0, variant: 'cyan' },
            { label: 'Repeated Values', value: data.repeatedValues?.length ?? 0, variant: 'warn' },
            { label: 'Duplicate Records', value: data.duplicateRecords?.length ?? 0, variant: 'warn' },
            { label: 'Anomaly Flags', value: data.anomalyIndicators?.length ?? 0, variant: data.anomalyIndicators?.length ? 'error' : 'ready' },
          ],
          'Rule-Based Pattern Summary'
        )
      );
      if (data.eventCorrelation?.distribution?.length) {
        container.appendChild(
          createFrequencyBarChart(data.eventCorrelation.distribution, `Event Correlation (${data.eventCorrelation.groupedBy})`)
        );
      } else if (data.frequencyPatterns?.length) {
        container.appendChild(createFrequencyBarChart(data.frequencyPatterns, 'Frequency Patterns'));
      }
      if (data.disclaimer) {
        const note = document.createElement('p');
        note.className = 'camera-privacy-note';
        note.textContent = data.disclaimer;
        container.appendChild(note);
      }
    } else if (result.analysisType === ANALYSIS_TYPES.EXTRACTION) {
      container.appendChild(
        createSummaryCards(
          [
            { label: 'Fields Extracted', value: data.fieldCount ?? 0, variant: 'cyan' },
            { label: 'Timestamps', value: data.timestamps?.length ?? 0, variant: 'warn' },
            { label: 'Labels / Tags', value: data.labels?.length ?? 0, variant: 'ready' },
            { label: 'Image Metadata', value: data.imageMetadata ? 'Detected' : 'None', variant: data.imageMetadata ? 'ready' : 'muted' },
          ],
          'Extraction Summary'
        )
      );
      if (data.imageMetadata) {
        const rows = Object.entries(data.imageMetadata).map(([field, value]) => ({ field, value }));
        container.appendChild(createStructuredTable(['field', 'value'], rows, 'Extracted Image Metadata'));
      }
    }
  }

  _renderHistoryList() {
    const listEl = this.elements.historyList;
    const emptyEl = this.elements.historyEmpty;
    if (!listEl || !emptyEl) return;

    const filtered = this.engine.filterHistory(this._filterState);
    listEl.replaceChildren();

    if (filtered.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    for (const rec of filtered) {
      const item = document.createElement('li');
      item.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const typeLabel = document.createElement('strong');
      typeLabel.textContent = rec.analysisType || rec.taskType || 'analysis';

      const time = document.createElement('span');
      time.className = 'hud-activity-item__time';
      time.textContent = rec.timestamp ? new Date(rec.timestamp).toLocaleTimeString() : '—';

      top.append(typeLabel, time);

      const summary = document.createElement('p');
      summary.className = 'da-history-item__summary';
      summary.textContent = rec.summary || `${rec.status} (${rec.processingMethod || 'Local'})`;

      info.append(top, summary);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      viewBtn.textContent = 'Details';
      viewBtn.addEventListener('click', () => this._openRecordDetails(rec));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.setAttribute('aria-label', `Delete record ${rec.id}`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => {
        void this.engine.deleteHistoryRecord(rec.id);
      });

      actions.append(viewBtn, delBtn);
      item.append(info, actions);
      listEl.appendChild(item);
    }
  }

  _openRecordDetails(rec) {
    const pre = document.createElement('pre');
    pre.className = 'intel-task-output';
    pre.textContent = JSON.stringify(rec, null, 2);

    this.modalManager.open({
      title: `Analysis Record · ${rec.analysisType || rec.taskType || 'Details'}`,
      content: pre,
      actions: [{ label: 'Close', variant: 'primary' }],
    });
  }

  _setValidationBadge(text, cls, message) {
    if (this.elements.validationBadge) {
      this.elements.validationBadge.className = `hud-status ${cls}`;
      this.elements.validationBadge.textContent = text;
    }
    if (this.elements.validationMessage) {
      this.elements.validationMessage.textContent = message;
    }
  }

  _setMetric(el, value, variant) {
    if (!el) return;
    el.textContent = value;
    el.className = `overview-metric__value overview-metric__value--${variant}`;
  }
}
