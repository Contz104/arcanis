/**
 * ARCANIS — Desktop Analytics, Charts, History & Reports UI Controller
 * Phase 05 — Milestones 01, 02, 03 & 04
 *
 * Modular UI controller attached cleanly inside DesktopDashboard.
 * - Renders 7 responsive Canvas 2D real-time charts only when Analytics view is visible
 * - Powers searchable, filterable, sortable, paginated Detection History & Session History
 * - Generates real-data Analytical Reports with CSV, JSON, and Print-to-PDF exports
 * - Enforces explicit modal confirmation (plus optional export-before-delete) on destructive actions
 */

import {
  attachChartTooltip,
  buildSessionReport,
  captureChartDataUrl,
  exportRecordsToCSV,
  exportReportToJSON,
  openPrintablePDFReport,
  renderBarChart,
  renderLineChart,
  triggerBrowserDownload,
} from '../analytics/index.js';

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toLocaleString();
}

function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec || 0)));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}m ${r}s`;
}

export class AnalyticsPanelController {
  /**
   * @param {{
   *   analyticsEngine: import('../analytics/analytics-engine.js').AnalyticsEngine | null,
   *   configManager: import('../core/config.js').ConfigManager,
   *   stateStore: import('../core/state-store.js').StateStore,
   *   modal: import('./modal-dialog.js').ModalDialog,
   * }} deps
   */
  constructor({ analyticsEngine = null, configManager, stateStore, modal }) {
    this.analyticsEngine = analyticsEngine;
    this.configManager = configManager;
    this.stateStore = stateStore;
    this.modal = modal;

    this.el = {};
    this._mounted = false;
    this._chartFilters = {
      timeRange: 'all',
      sessionId: 'all',
      deviceId: 'all',
      cameraSource: 'all',
      category: 'all',
      customFrom: '',
      customTo: '',
    };
    this._histFilters = {
      search: '',
      date: '',
      sessionId: 'all',
      deviceId: 'all',
      cameraSource: 'all',
      minConfidence: 0,
      sort: 'newest',
      page: 1,
      pageSize: 15,
    };
    this._lastReport = null;
    this._generatingReport = false;
    this._lastChartRenderMs = 0;
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      // Unified Overview extra KPIs (M01)
      ovTotalDet: $('desk-ov-total-det'),
      ovTotalFaces: $('desk-ov-total-faces'),
      ovTotalObjects: $('desk-ov-total-objects'),
      ovActiveTracked: $('desk-ov-active-tracked'),
      ovMovingObjects: $('desk-ov-moving-objects'),
      ovPredAvail: $('desk-ov-pred-avail'),
      ovCamSessions: $('desk-ov-cam-sessions'),
      ovConnectedDevs: $('desk-ov-connected-devs'),
      ovCatSummary: $('desk-ov-cat-summary'),
      ovFacialSummary: $('desk-ov-facial-summary'),
      ovMovementSummary: $('desk-ov-movement-summary'),

      // Analytics & Charts Filters (M02)
      anTimeRange: $('desk-an-time-range'),
      anCustomFrom: $('desk-an-custom-from'),
      anCustomTo: $('desk-an-custom-to'),
      anCustomWrap: $('desk-an-custom-wrap'),
      anFilterSession: $('desk-an-filter-session'),
      anFilterDevice: $('desk-an-filter-device'),
      anFilterCamera: $('desk-an-filter-camera'),
      anFilterCategory: $('desk-an-filter-category'),
      anBtnRefresh: $('desk-an-btn-refresh'),
      anBtnClearFilters: $('desk-an-btn-clear-filters'),
      anRecordCount: $('desk-an-record-count'),

      // 7 Required Canvas 2D Charts
      chartTimeline: $('chart-detection-timeline'),
      chartCategory: $('chart-category-dist'),
      chartSource: $('chart-source-compare'),
      chartConfidence: $('chart-confidence-overview'),
      chartMovement: $('chart-movement-activity'),
      chartFacialCues: $('chart-facial-cues'),
      chartTracking: $('chart-tracking-timeline'),

      // Detection History & Pagination (M03)
      histSearch: $('desk-hist-search'),
      histDate: $('desk-hist-date'),
      histFilterSession: $('desk-hist-filter-session'),
      histFilterDevice: $('desk-hist-filter-device'),
      histFilterCamera: $('desk-hist-filter-camera'),
      histMinConf: $('desk-hist-min-conf'),
      histSort: $('desk-hist-sort'),
      histBtnExportCsv: $('desk-hist-btn-export-csv'),
      histBtnExportJson: $('desk-hist-btn-export-json'),
      histBtnDelSession: $('desk-hist-btn-del-session'),
      histBtnClearAll: $('desk-hist-btn-clear-all'),
      histRecordsBody: $('desk-hist-records-body'),
      histRecordsEmpty: $('desk-hist-records-empty'),
      histBtnPrev: $('desk-hist-btn-prev'),
      histBtnNext: $('desk-hist-btn-next'),
      histPageInfo: $('desk-hist-page-info'),
      histSessionsDetailList: $('desk-hist-sessions-detail-list'),
      histSessionsDetailEmpty: $('desk-hist-sessions-detail-empty'),

      // Reports View (M03)
      repSessionSelect: $('desk-rep-session-select'),
      repTitleInput: $('desk-rep-title-input'),
      repBtnGenerate: $('desk-rep-btn-generate'),
      repBtnCsv: $('desk-rep-btn-csv'),
      repBtnJson: $('desk-rep-btn-json'),
      repBtnPdf: $('desk-rep-btn-pdf'),
      repPreview: $('desk-rep-preview'),
      repStatus: $('desk-rep-status'),
    };

    // Load persisted default timeRange preference
    const savedTr = this.configManager?.get('analyticsPreferences')?.timeRange;
    if (savedTr) this._chartFilters.timeRange = savedTr;

    for (const c of [
      this.el.chartTimeline,
      this.el.chartCategory,
      this.el.chartSource,
      this.el.chartConfidence,
      this.el.chartMovement,
      this.el.chartFacialCues,
      this.el.chartTracking,
    ]) {
      attachChartTooltip(c);
    }

    this._bindEvents();
  }

  _bindEvents() {
    const refreshChartsNow = () => {
      this._lastChartRenderMs = 0;
      this.renderCharts(true);
    };

    this.el.anTimeRange?.addEventListener('change', (e) => {
      this._chartFilters.timeRange = e.target.value || 'all';
      if (this.el.anCustomWrap) this.el.anCustomWrap.hidden = this._chartFilters.timeRange !== 'custom';
      this.configManager?.update({ analyticsPreferences: { timeRange: this._chartFilters.timeRange } });
      refreshChartsNow();
    });
    this.el.anCustomFrom?.addEventListener('change', (e) => {
      this._chartFilters.customFrom = e.target.value || '';
      refreshChartsNow();
    });
    this.el.anCustomTo?.addEventListener('change', (e) => {
      this._chartFilters.customTo = e.target.value || '';
      refreshChartsNow();
    });
    this.el.anFilterSession?.addEventListener('change', (e) => {
      this._chartFilters.sessionId = e.target.value || 'all';
      refreshChartsNow();
    });
    this.el.anFilterDevice?.addEventListener('change', (e) => {
      this._chartFilters.deviceId = e.target.value || 'all';
      refreshChartsNow();
    });
    this.el.anFilterCamera?.addEventListener('change', (e) => {
      this._chartFilters.cameraSource = e.target.value || 'all';
      refreshChartsNow();
    });
    this.el.anFilterCategory?.addEventListener('change', (e) => {
      this._chartFilters.category = e.target.value || 'all';
      refreshChartsNow();
    });
    this.el.anBtnRefresh?.addEventListener('click', async () => {
      await this.analyticsEngine?.refreshFromStorage();
      refreshChartsNow();
    });
    this.el.anBtnClearFilters?.addEventListener('click', () => {
      this._chartFilters = {
        timeRange: 'all',
        sessionId: 'all',
        deviceId: 'all',
        cameraSource: 'all',
        category: 'all',
        customFrom: '',
        customTo: '',
      };
      if (this.el.anTimeRange) this.el.anTimeRange.value = 'all';
      if (this.el.anCustomWrap) this.el.anCustomWrap.hidden = true;
      if (this.el.anFilterSession) this.el.anFilterSession.value = 'all';
      if (this.el.anFilterDevice) this.el.anFilterDevice.value = 'all';
      if (this.el.anFilterCamera) this.el.anFilterCamera.value = 'all';
      if (this.el.anFilterCategory) this.el.anFilterCategory.value = 'all';
      refreshChartsNow();
    });

    // History Search, Filtering, Sorting & Pagination
    const resetAndRenderHistory = () => {
      this._histFilters.page = 1;
      this.renderHistory();
    };
    this.el.histSearch?.addEventListener('input', (e) => {
      this._histFilters.search = e.target.value || '';
      resetAndRenderHistory();
    });
    this.el.histDate?.addEventListener('change', (e) => {
      this._histFilters.date = e.target.value || '';
      resetAndRenderHistory();
    });
    this.el.histFilterSession?.addEventListener('change', (e) => {
      this._histFilters.sessionId = e.target.value || 'all';
      resetAndRenderHistory();
    });
    this.el.histFilterDevice?.addEventListener('change', (e) => {
      this._histFilters.deviceId = e.target.value || 'all';
      resetAndRenderHistory();
    });
    this.el.histFilterCamera?.addEventListener('change', (e) => {
      this._histFilters.cameraSource = e.target.value || 'all';
      resetAndRenderHistory();
    });
    this.el.histMinConf?.addEventListener('change', (e) => {
      this._histFilters.minConfidence = Number(e.target.value || 0);
      resetAndRenderHistory();
    });
    this.el.histSort?.addEventListener('change', (e) => {
      this._histFilters.sort = e.target.value === 'oldest' ? 'oldest' : 'newest';
      resetAndRenderHistory();
    });
    this.el.histBtnPrev?.addEventListener('click', () => {
      if (this._histFilters.page > 1) {
        this._histFilters.page -= 1;
        this.renderHistory();
      }
    });
    this.el.histBtnNext?.addEventListener('click', () => {
      this._histFilters.page += 1;
      this.renderHistory();
    });

    // History Exports & Confirmed Deletion
    this.el.histBtnExportCsv?.addEventListener('click', () => this._exportFilteredHistoryCSV());
    this.el.histBtnExportJson?.addEventListener('click', () => this._exportFilteredHistoryJSON());
    this.el.histBtnDelSession?.addEventListener('click', () => {
      const sid = this._histFilters.sessionId;
      if (!sid || sid === 'all') return;
      this.modal.open({
        title: `Delete Session "${sid}"`,
        message: `Permanently delete session "${sid}" and all associated detection, facial, and tracking records from IndexedDB? Tip: export CSV/JSON first if you want a backup.`,
        confirmLabel: 'Delete Session',
        danger: true,
        onConfirm: async () => {
          await this.analyticsEngine?.deleteSession(sid, { confirmed: true });
          this._histFilters.sessionId = 'all';
          this.renderHistory();
        },
      });
    });
    this.el.histBtnClearAll?.addEventListener('click', () => {
      this.modal.open({
        title: 'Clear All Detection History',
        message: 'Permanently delete all detection sessions, detection records, facial metadata, and tracking records from IndexedDB? Export your data first if needed.',
        confirmLabel: 'Clear All History',
        danger: true,
        onConfirm: async () => {
          await this.analyticsEngine?.clearAllHistory({ confirmed: true });
          this.renderHistory();
          this.renderCharts(true);
        },
      });
    });

    // Reports View (auto-refreshes on session select change & explicit Generate Preview click)
    this.el.repSessionSelect?.addEventListener('change', () => void this._generateAndPreviewReport(true));
    this.el.repBtnGenerate?.addEventListener('click', () => void this._generateAndPreviewReport(true));
    this.el.repBtnCsv?.addEventListener('click', () => this._exportReportCSV());
    this.el.repBtnJson?.addEventListener('click', () => this._exportReportJSON());
    this.el.repBtnPdf?.addEventListener('click', () => {
      const rep = this._buildCurrentReport(true);
      openPrintablePDFReport(rep);
    });
  }

  _populateSelect(sel, values, allLabel) {
    if (!sel) return;
    const uniq = [...new Set((values || []).filter(Boolean))];
    const sig = uniq.join('|');
    if (sel.dataset.sig === sig && sel.options.length > 0) return;
    sel.dataset.sig = sig;
    const prev = sel.value;
    sel.replaceChildren();
    const def = document.createElement('option');
    def.value = 'all';
    def.textContent = allLabel;
    sel.appendChild(def);
    for (const v of uniq) {
      const opt = document.createElement('option');
      opt.value = v;
      opt.textContent = v;
      sel.appendChild(opt);
    }
    if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
  }

  render(state) {
    if (!this._mounted || !state || !this.analyticsEngine) return;
    const an = state.analytics || {};
    const ov = an.overview || {};
    const opts = an.filterOptions || {};

    // 1. Unified Dashboard Overview (M01)
    if (this.el.ovTotalDet) this.el.ovTotalDet.textContent = String(ov.totalDetections ?? 0);
    if (this.el.ovTotalFaces) this.el.ovTotalFaces.textContent = String(ov.totalFaces ?? 0);
    if (this.el.ovTotalObjects) this.el.ovTotalObjects.textContent = String(ov.totalObjects ?? 0);
    if (this.el.ovActiveTracked) this.el.ovActiveTracked.textContent = String(ov.activeTracked ?? 0);
    if (this.el.ovMovingObjects) this.el.ovMovingObjects.textContent = String(ov.movingObjects ?? 0);
    if (this.el.ovPredAvail) this.el.ovPredAvail.textContent = String(ov.predictionsAvailable ?? 0);
    if (this.el.ovCamSessions) this.el.ovCamSessions.textContent = String(ov.activeCameraSessions ?? 0);
    if (this.el.ovConnectedDevs) this.el.ovConnectedDevs.textContent = String(ov.connectedDevices ?? 0);

    if (this.el.ovCatSummary) {
      const c = ov.categories || {};
      this.el.ovCatSummary.textContent = `People: ${c.people ?? 0} · Animals: ${c.animals ?? 0} · Vehicles: ${c.vehicles ?? 0} · General: ${c.general ?? 0} · Faces: ${c.faces ?? 0}`;
    }
    if (this.el.ovFacialSummary) {
      const cueEntries = Object.entries(ov.facialCueCounts || {}).sort((a, b) => b[1] - a[1]);
      this.el.ovFacialSummary.textContent =
        cueEntries.length > 0
          ? cueEntries.slice(0, 4).map(([k, v]) => `${k} (${v})`).join(' · ')
          : 'No observable facial cues recorded yet.';
    }
    if (this.el.ovMovementSummary) {
      const dirs = Object.entries(ov.movementDirections || {});
      this.el.ovMovementSummary.textContent =
        dirs.length > 0
          ? `Moving: ${ov.movingObjects ?? 0} · Stationary: ${ov.stationaryObjects ?? 0} · ${dirs.map(([k, v]) => `${k}: ${v}`).join(', ')}`
          : `Moving: ${ov.movingObjects ?? 0} · Stationary: ${ov.stationaryObjects ?? 0} · Predictions: ${ov.predictionsAvailable ?? 0}`;
    }

    // Populate filter dropdowns cleanly across Analytics, History, and Reports
    this._populateSelect(this.el.anFilterSession, opts.sessionIds, 'All Sessions');
    this._populateSelect(this.el.anFilterDevice, opts.deviceIds, 'All Devices');
    this._populateSelect(this.el.anFilterCamera, opts.cameraSources, 'All Cameras');
    this._populateSelect(this.el.anFilterCategory, opts.categories, 'All Categories');

    this._populateSelect(this.el.histFilterSession, opts.sessionIds, 'All Sessions');
    this._populateSelect(this.el.histFilterDevice, opts.deviceIds, 'All Devices');
    this._populateSelect(this.el.histFilterCamera, opts.cameraSources, 'All Cameras');
    this._populateSelect(this.el.repSessionSelect, opts.sessionIds, 'All Stored Sessions');

    if (this.el.anTimeRange && this.el.anTimeRange.value !== this._chartFilters.timeRange) {
      this.el.anTimeRange.value = this._chartFilters.timeRange;
    }

    const activeView = state.ui?.desktopView;
    if (activeView === 'analytics') {
      this.renderCharts(false);
    } else if (activeView === 'history') {
      this.renderHistory();
    } else if (activeView === 'reports' && !this._lastReport && !this._generatingReport) {
      void this._generateAndPreviewReport(false);
    }
  }

  renderCharts(force = false) {
    if (!this.analyticsEngine) return;
    const now = Date.now();
    if (!force && now - this._lastChartRenderMs < 400) return;
    this._lastChartRenderMs = now;

    const ds = this.analyticsEngine.computeChartDatasets(this._chartFilters);
    if (this.el.anRecordCount) {
      this.el.anRecordCount.textContent = `${ds.recordCount} filtered record(s)`;
    }

    renderLineChart(
      this.el.chartTimeline,
      [{ name: 'Detections', color: '#00E5FF', points: ds.detectionTimeline }],
      { emptyMessage: 'No detection data available.' }
    );
    renderBarChart(this.el.chartCategory, ds.categoryDistribution, {
      horizontal: true,
      emptyMessage: 'No detection data available.',
    });
    renderBarChart(this.el.chartSource, ds.sourceComparison, {
      color: '#D4AF37',
      emptyMessage: 'No camera source data available.',
    });
    renderBarChart(this.el.chartConfidence, ds.confidenceOverview, {
      color: '#8B5CF6',
      emptyMessage: 'No confidence records available.',
    });
    renderLineChart(
      this.el.chartMovement,
      [
        { name: 'Moving', color: '#00E5FF', points: ds.movementActivity.map((p) => ({ label: p.label, value: p.moving })) },
        { name: 'Stationary', color: '#D4AF37', points: ds.movementActivity.map((p) => ({ label: p.label, value: p.stationary })) },
      ],
      { emptyMessage: 'No movement activity data available.' }
    );
    renderBarChart(this.el.chartFacialCues, ds.facialCueActivity, {
      horizontal: true,
      color: '#8B5CF6',
      emptyMessage: 'No observable facial cue data available.',
    });
    renderLineChart(
      this.el.chartTracking,
      [
        { name: 'Active Tracks', color: '#00E5FF', points: ds.trackingTimeline.map((p) => ({ label: p.label, value: p.active })) },
        { name: 'Predictions', color: '#D4AF37', points: ds.trackingTimeline.map((p) => ({ label: p.label, value: p.predictions })) },
      ],
      { emptyMessage: 'No tracking activity data available.' }
    );
  }

  renderHistory() {
    if (!this.analyticsEngine) return;
    const res = this.analyticsEngine.queryHistory(this._histFilters);
    this._histFilters.page = res.page;

    if (this.el.histBtnDelSession) {
      this.el.histBtnDelSession.disabled = !this._histFilters.sessionId || this._histFilters.sessionId === 'all';
    }
    if (this.el.histPageInfo) {
      this.el.histPageInfo.textContent = `Page ${res.page} / ${res.totalPages} (${res.totalCount} records)`;
    }
    if (this.el.histBtnPrev) this.el.histBtnPrev.disabled = res.page <= 1;
    if (this.el.histBtnNext) this.el.histBtnNext.disabled = res.page >= res.totalPages;

    if (this.el.histRecordsBody && this.el.histRecordsEmpty) {
      this.el.histRecordsBody.replaceChildren();
      this.el.histRecordsEmpty.hidden = res.items.length > 0;
      for (const r of res.items) {
        const tr = document.createElement('tr');
        const cells = [
          r.detectionId,
          r.sessionId,
          fmtTime(r.timestamp),
          r.cameraSource,
          r.category,
          r.confidence !== null ? `${Math.round(r.confidence * 100)}%` : '—',
          r.trackingId || '—',
          r.movementStatus || '—',
          r.facialCues?.length ? r.facialCues.join(', ') : '—',
        ];
        for (const text of cells) {
          const td = document.createElement('td');
          td.textContent = text;
          tr.appendChild(td);
        }
        this.el.histRecordsBody.appendChild(tr);
      }
    }

    // Session History Detail List
    if (this.el.histSessionsDetailList && this.el.histSessionsDetailEmpty) {
      const sessions = this.analyticsEngine.getSessionSummaries();
      this.el.histSessionsDetailList.replaceChildren();
      this.el.histSessionsDetailEmpty.hidden = sessions.length > 0;
      this.el.histSessionsDetailList.hidden = sessions.length === 0;
      for (const s of sessions.slice(0, 25)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        const cats = Object.entries(s.categoryDistribution || {})
          .slice(0, 4)
          .map(([k, v]) => `${k}:${v}`)
          .join(', ') || 'None';
        li.textContent = `${s.sessionId} · ${s.cameraSource} · ${fmtDuration(s.durationSec)} · ${s.totalDetections} dets (${cats}) · Tracks: ${s.trackingSummary.totalTracks}`;
        this.el.histSessionsDetailList.appendChild(li);
      }
    }
  }

  _buildCurrentReport(includeCharts = false) {
    const sid = this.el.repSessionSelect?.value || 'all';
    const title = this.el.repTitleInput?.value?.trim() || 'ARCANIS Detection & Movement Analytical Report';
    const filters = { sessionId: sid };
    const { filteredRecords } = this.analyticsEngine.queryHistory({ ...filters, pageSize: 100 });
    const sessionSummary =
      sid !== 'all' ? this.analyticsEngine.getSessionSummaries().find((s) => s.sessionId === sid) || null : null;

    const chartImages = {};
    if (includeCharts) {
      this.renderCharts(true);
      const map = [
        ['Detection Activity Timeline', this.el.chartTimeline],
        ['Object Category Distribution', this.el.chartCategory],
        ['Confidence Overview', this.el.chartConfidence],
        ['Movement Activity', this.el.chartMovement],
      ];
      for (const [label, canvas] of map) {
        const url = captureChartDataUrl(canvas);
        if (url) chartImages[label] = url;
      }
    }

    const report = buildSessionReport({
      title,
      sessionSummary,
      records: filteredRecords,
      filters,
      chartImages,
    });
    this._lastReport = { report, records: filteredRecords };
    return report;
  }

  async _generateAndPreviewReport(refreshStorage = false) {
    if (!this.analyticsEngine || this._generatingReport) return;
    this._generatingReport = true;
    try {
      if (refreshStorage) {
        await this.analyticsEngine.refreshFromStorage();
      }
      const report = this._buildCurrentReport(false);
      const stats = report.detectionStatistics || {};
      const ses = report.selectedSession || {};

    if (this.el.repStatus) {
      this.el.repStatus.textContent = `Preview Ready · ${stats.totalRecordsInReport ?? 0} records`;
      this.el.repStatus.className = 'pill pill--ok';
    }
    if (!this.el.repPreview) return;

    this.el.repPreview.className = 'report-preview-card';
    this.el.repPreview.replaceChildren();

    // Header
    const head = document.createElement('div');
    head.className = 'report-preview-card__head';
    const titleEl = document.createElement('span');
    titleEl.className = 'report-preview-card__title';
    titleEl.textContent = report.title;
    const metaEl = document.createElement('span');
    metaEl.className = 'pill pill--cyan';
    metaEl.textContent = `${ses.sessionId || 'All Sessions'} · ${fmtTime(report.generatedAt)}`;
    head.append(titleEl, metaEl);
    this.el.repPreview.appendChild(head);

    // 4 KPI Summary Cards
    const grid = document.createElement('div');
    grid.className = 'metrics-grid';
    const kpis = [
      ['Records in Report', String(stats.totalRecordsInReport ?? 0)],
      ['Unique Tracked IDs', String(stats.uniqueTrackedIds ?? 0)],
      ['Avg Confidence', stats.averageConfidence !== null && stats.averageConfidence !== undefined ? `${Math.round(stats.averageConfidence * 100)}%` : 'N/A'],
      ['Session Duration', ses.durationSec !== undefined ? fmtDuration(ses.durationSec) : 'Multi-Session'],
    ];
    for (const [label, val] of kpis) {
      const card = document.createElement('div');
      card.className = 'metric';
      const l = document.createElement('span');
      l.className = 'metric__label';
      l.textContent = label;
      const v = document.createElement('span');
      v.className = 'metric__value';
      v.textContent = val;
      card.append(l, v);
      grid.appendChild(card);
    }
    this.el.repPreview.appendChild(grid);

    // Helper for tagged breakdown rows
    const appendSection = (heading, entries, emptyText, pillStyle = 'pill--muted') => {
      const wrap = document.createElement('div');
      const ey = document.createElement('span');
      ey.className = 'eyebrow';
      ey.textContent = heading;
      wrap.appendChild(ey);
      if (entries.length === 0) {
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = emptyText;
        wrap.appendChild(p);
      } else {
        const tags = document.createElement('div');
        tags.className = 'report-tags';
        for (const [k, v] of entries) {
          const pill = document.createElement('span');
          pill.className = `pill ${pillStyle}`;
          pill.textContent = `${k}: ${v}`;
          tags.appendChild(pill);
        }
        wrap.appendChild(tags);
      }
      this.el.repPreview.appendChild(wrap);
    };

    appendSection(
      'Category Distribution',
      Object.entries(report.categoryDistribution || {}).sort((a, b) => b[1] - a[1]),
      'No detection categories recorded in this selection.',
      'pill--cyan'
    );
    appendSection(
      'Movement Statistics',
      Object.entries(report.movementStatistics || {}),
      'No movement tracking records in this selection.',
      'pill--ok'
    );
    appendSection(
      'Observable Facial Cues',
      Object.entries(report.facialCueStatistics || {}),
      'No observable facial cues recorded in this selection.',
      'pill--warn'
    );

    const note = document.createElement('p');
    note.className = 'muted';
    note.style.fontSize = '0.76rem';
    note.textContent = report.dataLimitations?.[0] || 'Actual browser-local model observations only.';
    this.el.repPreview.appendChild(note);
    } finally {
      this._generatingReport = false;
    }
  }

  _exportFilteredHistoryCSV() {
    const { filteredRecords } = this.analyticsEngine.queryHistory(this._histFilters);
    const csv = exportRecordsToCSV(filteredRecords);
    triggerBrowserDownload(csv, `arcanis-history-${Date.now()}.csv`, 'text/csv;charset=utf-8');
  }

  _exportFilteredHistoryJSON() {
    const { filteredRecords } = this.analyticsEngine.queryHistory(this._histFilters);
    const report = buildSessionReport({
      title: 'ARCANIS Filtered Detection History Export',
      records: filteredRecords,
      filters: this._histFilters,
    });
    const json = exportReportToJSON(report, filteredRecords);
    triggerBrowserDownload(json, `arcanis-history-${Date.now()}.json`, 'application/json;charset=utf-8');
  }

  _exportReportCSV() {
    this._buildCurrentReport(false);
    const csv = exportRecordsToCSV(this._lastReport?.records || []);
    triggerBrowserDownload(csv, `arcanis-report-${Date.now()}.csv`, 'text/csv;charset=utf-8');
  }

  _exportReportJSON() {
    this._buildCurrentReport(false);
    const json = exportReportToJSON(this._lastReport?.report, this._lastReport?.records || []);
    triggerBrowserDownload(json, `arcanis-report-${Date.now()}.json`, 'application/json;charset=utf-8');
  }

  destroy() {
    this._mounted = false;
  }
}
