/**
 * ARCANIS — The Arcane Vision Engine
 * Tactical Information & Decision Support View (Phase 05 — Milestone 03)
 *
 * Renders the 7 Milestone 03 productivity, research & simulation panels inside
 * ARCANIS's Missions workspace:
 *  1. Unified 6-Domain Search & Filter Bar
 *  2. Configurable Information Intelligence Panels (Add/Remove/Rearrange/Resize/Reset)
 *  3. Tactical Information Records & Real-Data Visual Summaries (with explicit Verify step)
 *  4. General-Purpose Resource Overview & History
 *  5. Decision Support & User-Weighted Option Comparison Matrix
 *  6. Cross-Entity Information Relationship Mapper
 *  7. Mission Intelligence Report Generator (On-screen, Print, JSON, CSV, Share)
 */

import {
  DECISION_STATUSES,
  DEFAULT_RESOURCE_CATEGORIES,
  MISSION_PRIORITIES,
  RELATIONSHIP_ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  RESOURCE_STATUSES,
  TACTICAL_INFO_STATUSES,
  TACTICAL_PANEL_TYPES,
} from '../utils/constants.js';
import { scoreDecisionOptions } from '../missions/tactical-info-schema.js';

export const MODULE_META = Object.freeze({
  name: 'TacticalInfoView',
  milestone: 'Phase 05 — Milestone 03',
  implemented: true,
});

function formatShort(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function downloadBlob(fileName, content, mimeType) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export class TacticalInfoView {
  constructor({
    tacticalEngine,
    missionEngine,
    objectiveEngine,
    stateManager,
    eventManager,
    onNavigate = null,
    onFocusObjective = null,
    onConfirmAction = null,
  }) {
    this.tacticalEngine = tacticalEngine;
    this.missionEngine = missionEngine;
    this.objectiveEngine = objectiveEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.onNavigate = onNavigate;
    this.onFocusObjective = onFocusObjective;
    this.onConfirmAction = onConfirmAction;

    this._els = {};
    this._unbinds = [];
    this._editingInfoId = null;
    this._editingResourceId = null;
    this._infoFilter = { missionId: 'all', category: 'all', status: 'all', search: '' };
    this._resFilter = { missionId: 'all', status: 'all', search: '' };
  }

  init() {
    if (typeof document === 'undefined') return;
    const $ = (id) => document.getElementById(id);

    this._els = {
      // Unified Search
      searchSection: $('ti-search-section'),
      uSearchInput: $('ti-u-search'),
      uDomainSelect: $('ti-u-domain'),
      uMissionSelect: $('ti-u-mission'),
      uPrioritySelect: $('ti-u-priority'),
      uTagInput: $('ti-u-tag'),
      uDateFrom: $('ti-u-date-from'),
      uDateTo: $('ti-u-date-to'),
      btnUSearch: $('btn-ti-u-search'),
      btnUClear: $('btn-ti-u-clear'),
      uResultsList: $('ti-u-results'),
      uResultsEmpty: $('ti-u-empty'),

      // Configurable Panels
      panelsSection: $('ti-panels-section'),
      panelNameInput: $('ti-panel-name'),
      panelTypeSelect: $('ti-panel-type'),
      panelMissionSelect: $('ti-panel-mission'),
      panelSizeSelect: $('ti-panel-size'),
      btnPanelAdd: $('btn-ti-panel-add'),
      btnPanelReset: $('btn-ti-panel-reset'),
      panelsGrid: $('ti-panels-grid'),

      // Visual Summaries
      vizGrid: $('ti-visual-summaries'),

      // Tactical Information Records
      infoSection: $('ti-info-section'),
      infoError: $('ti-info-error'),
      infoMissionSelect: $('ti-info-mission'),
      infoTitleInput: $('ti-info-title'),
      infoCatSelect: $('ti-info-category'),
      infoSourceInput: $('ti-info-source'),
      infoStatusSelect: $('ti-info-status'),
      infoPrioSelect: $('ti-info-priority'),
      infoTagsInput: $('ti-info-tags'),
      infoDescInput: $('ti-info-desc'),
      infoSimCheck: $('ti-info-simulated'),
      btnInfoSave: $('btn-ti-info-save'),
      btnInfoCancel: $('btn-ti-info-cancel'),
      infoCustomCatInput: $('ti-info-custom-cat'),
      btnInfoAddCat: $('btn-ti-info-add-cat'),
      infoFilterMission: $('ti-info-filter-mission'),
      infoFilterStatus: $('ti-info-filter-status'),
      infoFilterSearch: $('ti-info-filter-search'),
      infoList: $('ti-info-list'),
      infoEmpty: $('ti-info-empty'),

      // Resource Overview
      resSection: $('ti-resources-section'),
      resKpiTotal: $('ti-res-kpi-total'),
      resKpiAvail: $('ti-res-kpi-avail'),
      resKpiLimited: $('ti-res-kpi-limited'),
      resKpiUnavail: $('ti-res-kpi-unavail'),
      resError: $('ti-res-error'),
      resMissionSelect: $('ti-res-mission'),
      resNameInput: $('ti-res-name'),
      resCatSelect: $('ti-res-category'),
      resQtyInput: $('ti-res-qty'),
      resUnitInput: $('ti-res-unit'),
      resStatusSelect: $('ti-res-status'),
      resDescInput: $('ti-res-desc'),
      resNotesInput: $('ti-res-notes'),
      btnResSave: $('btn-ti-res-save'),
      btnResCancel: $('btn-ti-res-cancel'),
      resFilterStatus: $('ti-res-filter-status'),
      resFilterSearch: $('ti-res-filter-search'),
      resList: $('ti-res-list'),
      resEmpty: $('ti-res-empty'),

      // Decision Support
      decSection: $('ti-decisions-section'),
      decError: $('ti-dec-error'),
      decMissionSelect: $('ti-dec-mission'),
      decTitleInput: $('ti-dec-title'),
      decPrioSelect: $('ti-dec-priority'),
      decDescInput: $('ti-dec-desc'),
      btnDecCreate: $('btn-ti-dec-create'),
      decList: $('ti-dec-list'),
      decEmpty: $('ti-dec-empty'),
      decDetailEmpty: $('ti-dec-detail-empty'),
      decDetailBody: $('ti-dec-detail-body'),
      decDetailTitle: $('ti-dec-detail-title'),
      decDetailStatusSel: $('ti-dec-detail-status'),
      decDetailNotes: $('ti-dec-detail-notes'),
      btnDecSaveNotes: $('btn-ti-dec-save-notes'),
      decCritName: $('ti-dec-crit-name'),
      decCritWeight: $('ti-dec-crit-weight'),
      btnDecAddCrit: $('btn-ti-dec-add-crit'),
      decCritList: $('ti-dec-crit-list'),
      decOptName: $('ti-dec-opt-name'),
      decOptAdv: $('ti-dec-opt-adv'),
      decOptDisadv: $('ti-dec-opt-disadv'),
      decOptCons: $('ti-dec-opt-cons'),
      btnDecAddOpt: $('btn-ti-dec-add-opt'),
      decCompareWrap: $('ti-dec-compare-wrap'),
      decDisclaimer: $('ti-dec-disclaimer'),

      // Relationships
      relSection: $('ti-relations-section'),
      relError: $('ti-rel-error'),
      relSrcType: $('ti-rel-src-type'),
      relSrcId: $('ti-rel-src-id'),
      relType: $('ti-rel-type'),
      relTgtType: $('ti-rel-tgt-type'),
      relTgtId: $('ti-rel-tgt-id'),
      relNote: $('ti-rel-note'),
      btnRelAdd: $('btn-ti-rel-add'),
      relList: $('ti-rel-list'),
      relEmpty: $('ti-rel-empty'),

      // Mission Intelligence Reports
      repSection: $('ti-reports-section'),
      repMissionSelect: $('ti-rep-mission'),
      btnRepGenerate: $('btn-ti-rep-generate'),
      btnRepPrint: $('btn-ti-rep-print'),
      btnRepJson: $('btn-ti-rep-json'),
      btnRepCsv: $('btn-ti-rep-csv'),
      btnRepShare: $('btn-ti-rep-share'),
      repOutputEmpty: $('ti-rep-empty'),
      repOutputBody: $('ti-rep-body'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._unbinds.push(() => el.removeEventListener(evt, fn));
    };

    // Quick section jump buttons in Missions header
    document.querySelectorAll('[data-mission-jump]').forEach((btn) => {
      on(btn, 'click', () => {
        const target = document.getElementById(btn.dataset.missionJump);
        target?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      });
    });

    // Unified Search
    const runSearch = () => this._renderUnifiedSearchResults();
    on(this._els.btnUSearch, 'click', runSearch);
    on(this._els.uSearchInput, 'input', runSearch);
    on(this._els.uDomainSelect, 'change', runSearch);
    on(this._els.uMissionSelect, 'change', runSearch);
    on(this._els.uPrioritySelect, 'change', runSearch);
    on(this._els.uTagInput, 'input', runSearch);
    on(this._els.uDateFrom, 'change', runSearch);
    on(this._els.uDateTo, 'change', runSearch);
    on(this._els.btnUClear, 'click', () => {
      if (this._els.uSearchInput) this._els.uSearchInput.value = '';
      if (this._els.uDomainSelect) this._els.uDomainSelect.value = 'all';
      if (this._els.uMissionSelect) this._els.uMissionSelect.value = 'all';
      if (this._els.uPrioritySelect) this._els.uPrioritySelect.value = 'all';
      if (this._els.uTagInput) this._els.uTagInput.value = '';
      if (this._els.uDateFrom) this._els.uDateFrom.value = '';
      if (this._els.uDateTo) this._els.uDateTo.value = '';
      runSearch();
    });

    // Panels
    on(this._els.btnPanelAdd, 'click', () => {
      const res = this.tacticalEngine.addPanel({
        name: this._els.panelNameInput?.value || 'Custom Panel',
        type: this._els.panelTypeSelect?.value || TACTICAL_PANEL_TYPES.CUSTOM_PANEL,
        missionId: this._els.panelMissionSelect?.value || 'all',
        size: this._els.panelSizeSelect?.value || 'standard',
      });
      if (!res.ok) {
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }
      if (this._els.panelNameInput) this._els.panelNameInput.value = '';
    });
    on(this._els.btnPanelReset, 'click', () => {
      this.tacticalEngine.restoreDefaultPanels();
      this.eventManager.emit('ui:toast', { message: 'Restored default Information Panels.', variant: 'cyan' });
    });

    // Information Records
    on(this._els.btnInfoSave, 'click', async () => {
      this._showErr(this._els.infoError, '');
      const payload = {
        missionId: this._els.infoMissionSelect?.value || null,
        title: this._els.infoTitleInput?.value || '',
        category: this._els.infoCatSelect?.value || 'General Information',
        sourceDescription: this._els.infoSourceInput?.value || 'User-Provided Entry',
        status: this._els.infoStatusSelect?.value || TACTICAL_INFO_STATUSES.NEW,
        priority: this._els.infoPrioSelect?.value || MISSION_PRIORITIES.NORMAL,
        tags: this._els.infoTagsInput?.value || '',
        description: this._els.infoDescInput?.value || '',
        isSimulated: Boolean(this._els.infoSimCheck?.checked),
      };
      const res = this._editingInfoId
        ? await this.tacticalEngine.updateInfoRecord(this._editingInfoId, payload)
        : await this.tacticalEngine.createInfoRecord(payload);
      if (!res.ok) {
        this._showErr(this._els.infoError, res.error);
        return;
      }
      this._resetInfoForm();
    });
    on(this._els.btnInfoCancel, 'click', () => this._resetInfoForm());
    on(this._els.btnInfoAddCat, 'click', () => {
      const res = this.tacticalEngine.addCustomInfoCategory(this._els.infoCustomCatInput?.value || '');
      if (!res.ok) {
        this._showErr(this._els.infoError, res.error);
        return;
      }
      if (this._els.infoCustomCatInput) this._els.infoCustomCatInput.value = '';
      if (this._els.infoCatSelect) this._els.infoCatSelect.value = res.category;
    });
    on(this._els.infoFilterMission, 'change', (e) => { this._infoFilter.missionId = e.target.value; this._renderInfoList(); });
    on(this._els.infoFilterStatus, 'change', (e) => { this._infoFilter.status = e.target.value; this._renderInfoList(); });
    on(this._els.infoFilterSearch, 'input', (e) => { this._infoFilter.search = e.target.value; this._renderInfoList(); });

    // Resources
    on(this._els.btnResSave, 'click', async () => {
      this._showErr(this._els.resError, '');
      const payload = {
        missionId: this._els.resMissionSelect?.value || null,
        name: this._els.resNameInput?.value || '',
        category: this._els.resCatSelect?.value || DEFAULT_RESOURCE_CATEGORIES[0],
        quantity: this._els.resQtyInput?.value,
        unit: this._els.resUnitInput?.value || '',
        status: this._els.resStatusSelect?.value || RESOURCE_STATUSES.AVAILABLE,
        description: this._els.resDescInput?.value || '',
        notes: this._els.resNotesInput?.value || '',
      };
      const res = this._editingResourceId
        ? await this.tacticalEngine.updateResource(this._editingResourceId, payload)
        : await this.tacticalEngine.createResource(payload);
      if (!res.ok) {
        this._showErr(this._els.resError, res.error);
        return;
      }
      this._resetResourceForm();
    });
    on(this._els.btnResCancel, 'click', () => this._resetResourceForm());
    on(this._els.resFilterStatus, 'change', (e) => { this._resFilter.status = e.target.value; this._renderResources(); });
    on(this._els.resFilterSearch, 'input', (e) => { this._resFilter.search = e.target.value; this._renderResources(); });

    // Decisions
    on(this._els.btnDecCreate, 'click', async () => {
      this._showErr(this._els.decError, '');
      const res = await this.tacticalEngine.createDecision({
        missionId: this._els.decMissionSelect?.value || null,
        title: this._els.decTitleInput?.value || '',
        priority: this._els.decPrioSelect?.value || MISSION_PRIORITIES.NORMAL,
        description: this._els.decDescInput?.value || '',
      });
      if (!res.ok) {
        this._showErr(this._els.decError, res.error);
        return;
      }
      if (this._els.decTitleInput) this._els.decTitleInput.value = '';
      if (this._els.decDescInput) this._els.decDescInput.value = '';
    });

    const getDecId = () => this.stateManager.getSlice('tacticalInfo')?.selectedDecisionId;
    on(this._els.decDetailStatusSel, 'change', async (e) => {
      const id = getDecId();
      if (id) await this.tacticalEngine.updateDecision(id, { status: e.target.value });
    });
    on(this._els.btnDecSaveNotes, 'click', async () => {
      const id = getDecId();
      if (!id) return;
      const res = await this.tacticalEngine.updateDecision(id, { finalNotes: this._els.decDetailNotes?.value || '' });
      if (res.ok) this.eventManager.emit('ui:toast', { message: 'Final decision notes saved.', variant: 'cyan' });
    });
    on(this._els.btnDecAddCrit, 'click', async () => {
      const id = getDecId();
      if (!id) return;
      const res = await this.tacticalEngine.addDecisionCriterion(id, {
        name: this._els.decCritName?.value || '',
        weight: Number(this._els.decCritWeight?.value || 50),
      });
      if (!res.ok) { this._showErr(this._els.decError, res.error); return; }
      if (this._els.decCritName) this._els.decCritName.value = '';
    });
    on(this._els.btnDecAddOpt, 'click', async () => {
      const id = getDecId();
      if (!id) return;
      const res = await this.tacticalEngine.addDecisionOption(id, {
        name: this._els.decOptName?.value || '',
        advantages: this._els.decOptAdv?.value || '',
        disadvantages: this._els.decOptDisadv?.value || '',
        consequences: this._els.decOptCons?.value || '',
      });
      if (!res.ok) { this._showErr(this._els.decError, res.error); return; }
      if (this._els.decOptName) this._els.decOptName.value = '';
      if (this._els.decOptAdv) this._els.decOptAdv.value = '';
      if (this._els.decOptDisadv) this._els.decOptDisadv.value = '';
      if (this._els.decOptCons) this._els.decOptCons.value = '';
    });

    // Relationships
    on(this._els.relSrcType, 'change', () => this._populateEntitySelect(this._els.relSrcId, this._els.relSrcType.value));
    on(this._els.relTgtType, 'change', () => this._populateEntitySelect(this._els.relTgtId, this._els.relTgtType.value));
    on(this._els.btnRelAdd, 'click', async () => {
      this._showErr(this._els.relError, '');
      const res = await this.tacticalEngine.createRelationship({
        sourceType: this._els.relSrcType?.value,
        sourceId: this._els.relSrcId?.value,
        type: this._els.relType?.value,
        targetType: this._els.relTgtType?.value,
        targetId: this._els.relTgtId?.value,
        note: this._els.relNote?.value || '',
      });
      if (!res.ok) {
        this._showErr(this._els.relError, res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }
      if (this._els.relNote) this._els.relNote.value = '';
    });

    // Reports
    on(this._els.btnRepGenerate, 'click', () => {
      const mid = this._els.repMissionSelect?.value || '';
      const res = this.tacticalEngine.generateMissionReport(mid);
      if (!res.ok) {
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' });
        return;
      }
      this.eventManager.emit('ui:toast', { message: `Generated ${res.report.reportId}.`, variant: 'cyan' });
    });
    on(this._els.btnRepJson, 'click', () => {
      const exp = this.tacticalEngine.exportReportJson();
      if (!exp.ok) { this.eventManager.emit('ui:toast', { message: exp.error, variant: 'warn' }); return; }
      downloadBlob(exp.fileName, exp.json, 'application/json');
    });
    on(this._els.btnRepCsv, 'click', () => {
      const exp = this.tacticalEngine.exportReportCsv();
      if (!exp.ok) { this.eventManager.emit('ui:toast', { message: exp.error, variant: 'warn' }); return; }
      downloadBlob(exp.fileName, exp.csv, 'text/csv;charset=utf-8');
    });
    on(this._els.btnRepPrint, 'click', () => {
      const rep = this.stateManager.getSlice('tacticalInfo')?.lastReport;
      if (!rep) { this.eventManager.emit('ui:toast', { message: 'Generate a report first.', variant: 'warn' }); return; }
      if (typeof window !== 'undefined' && typeof window.print === 'function') {
        window.print();
      }
    });
    on(this._els.btnRepShare, 'click', async () => {
      const res = await this.tacticalEngine.shareMissionReport();
      if (!res.ok) { this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' }); return; }
      this.eventManager.emit('ui:toast', { message: `Packaged report for Information Sharing.`, variant: 'cyan' });
      if (typeof this.onNavigate === 'function') this.onNavigate('communication');
    });
  }

  render(state) {
    if (typeof document === 'undefined' || !this._els.panelsGrid) return;
    const ti = state.tacticalInfo;
    if (!ti) return;

    this._renderMissionDropdowns(state.missions?.records || []);
    this._renderInfoCategoryDropdown(ti.categories || []);
    this._renderPanels(state, ti);
    this._renderVisualSummaries();
    this._renderInfoList();
    this._renderResources(ti);
    this._renderDecisions(ti);
    this._renderRelationships(ti);
    this._renderReport(ti.lastReport);
    this._renderUnifiedSearchResults();
  }

  _renderMissionDropdowns(missions) {
    const fill = (el, emptyLabel, keepValue) => {
      if (!el) return;
      const prev = keepValue !== undefined ? keepValue : el.value;
      el.replaceChildren();
      if (emptyLabel !== null) {
        const opt = document.createElement('option');
        opt.value = emptyLabel === 'All Missions' ? 'all' : '';
        opt.textContent = emptyLabel;
        el.appendChild(opt);
      }
      for (const m of missions) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.status})`;
        el.appendChild(opt);
      }
      if (prev && (prev === 'all' || prev === '' || missions.some((m) => m.id === prev))) {
        el.value = prev;
      } else if (emptyLabel === null && missions[0]) {
        el.value = missions[0].id;
      }
    };

    fill(this._els.uMissionSelect, 'All Missions');
    fill(this._els.panelMissionSelect, 'All Missions');
    fill(this._els.infoMissionSelect, 'Unassigned (General)');
    fill(this._els.infoFilterMission, 'All Missions', this._infoFilter.missionId);
    fill(this._els.resMissionSelect, 'Unassigned (General)');
    fill(this._els.decMissionSelect, 'Unassigned (General)');
    fill(this._els.repMissionSelect, missions.length === 0 ? 'No Missions Available' : null);

    if (this._els.relSrcType) this._populateEntitySelect(this._els.relSrcId, this._els.relSrcType.value);
    if (this._els.relTgtType) this._populateEntitySelect(this._els.relTgtId, this._els.relTgtType.value);
  }

  _populateEntitySelect(selectEl, entityType) {
    if (!selectEl) return;
    const prev = selectEl.value;
    const list = this.tacticalEngine.listEntitiesByType(entityType);
    selectEl.replaceChildren();
    if (list.length === 0) {
      const opt = document.createElement('option');
      opt.value = '';
      opt.textContent = `No ${entityType} records available`;
      selectEl.appendChild(opt);
      return;
    }
    for (const item of list) {
      const opt = document.createElement('option');
      opt.value = item.id;
      opt.textContent = `${item.label} (${item.id})`;
      selectEl.appendChild(opt);
    }
    if (list.some((x) => x.id === prev)) selectEl.value = prev;
  }

  _renderInfoCategoryDropdown(categories) {
    if (!this._els.infoCatSelect) return;
    const prev = this._els.infoCatSelect.value;
    this._els.infoCatSelect.replaceChildren();
    for (const c of categories) {
      const opt = document.createElement('option');
      opt.value = c;
      opt.textContent = c;
      this._els.infoCatSelect.appendChild(opt);
    }
    if (categories.includes(prev)) this._els.infoCatSelect.value = prev;
  }

  _renderPanels(state, ti) {
    const grid = this._els.panelsGrid;
    if (!grid) return;
    grid.replaceChildren();

    const panels = ti.panels || [];
    panels.forEach((panel, idx) => {
      const card = document.createElement('article');
      card.className = `widget-customizer-panel ti-panel ti-panel--${panel.size || 'standard'}${panel.visible ? '' : ' ti-panel--hidden'}`;

      const head = document.createElement('div');
      head.className = 'hud-panel__header';
      head.style.padding = '0 0 8px';

      const titleWrap = document.createElement('div');
      const title = document.createElement('h4');
      title.className = 'viz-title';
      title.style.margin = '0';
      title.textContent = panel.name;
      const meta = document.createElement('span');
      meta.className = 'camera-privacy-note';
      meta.textContent = `${panel.type} · Updated ${formatShort(panel.updatedAt)}`;
      titleWrap.append(title, meta);

      const ctrls = document.createElement('div');
      ctrls.className = 'da-history-item__actions';

      const up = document.createElement('button');
      up.type = 'button'; up.className = 'hud-btn hud-btn--ghost hud-btn--sm'; up.textContent = '▲'; up.disabled = idx === 0;
      up.addEventListener('click', () => this.tacticalEngine.reorderPanel(panel.id, 'up'));

      const dn = document.createElement('button');
      dn.type = 'button'; dn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; dn.textContent = '▼'; dn.disabled = idx === panels.length - 1;
      dn.addEventListener('click', () => this.tacticalEngine.reorderPanel(panel.id, 'down'));

      const sz = document.createElement('button');
      sz.type = 'button'; sz.className = 'hud-btn hud-btn--ghost hud-btn--sm'; sz.textContent = panel.size === 'wide' ? '1×' : '2×';
      sz.addEventListener('click', () => this.tacticalEngine.updatePanel(panel.id, { size: panel.size === 'wide' ? 'standard' : 'wide' }));

      const vis = document.createElement('button');
      vis.type = 'button'; vis.className = 'hud-btn hud-btn--ghost hud-btn--sm'; vis.textContent = panel.visible ? 'Hide' : 'Show';
      vis.addEventListener('click', () => this.tacticalEngine.updatePanel(panel.id, { visible: !panel.visible }));

      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'hud-btn hud-btn--ghost hud-btn--sm'; rm.textContent = '✕';
      rm.addEventListener('click', () => this.tacticalEngine.removePanel(panel.id));

      ctrls.append(up, dn, sz, vis, rm);
      head.append(titleWrap, ctrls);
      card.appendChild(head);

      if (panel.visible) {
        const body = document.createElement('p');
        body.className = 'camera-privacy-note';
        body.style.margin = '8px 0 0';
        body.textContent = this._computePanelBodyText(panel, state, ti);
        card.appendChild(body);
      }

      grid.appendChild(card);
    });
  }

  _computePanelBodyText(panel, state, ti) {
    const mid = panel.missionId && panel.missionId !== 'all' ? panel.missionId : null;
    const msns = (state.missions?.records || []).filter((m) => !mid || m.id === mid);
    const objs = (state.objectives?.records || []).filter((o) => !mid || o.missionId === mid);
    const ress = (ti.resources || []).filter((r) => !mid || r.missionId === mid);
    const infs = (ti.records || []).filter((i) => !mid || i.missionId === mid);

    switch (panel.type) {
      case TACTICAL_PANEL_TYPES.MISSION_OVERVIEW:
        return `${msns.length} mission(s) tracked · Active: ${msns.filter((m) => m.status === 'Active').length} · Completed: ${msns.filter((m) => m.status === 'Completed').length}.`;
      case TACTICAL_PANEL_TYPES.OBJECTIVE_OVERVIEW:
        return `${objs.length} objective(s) · Completed: ${objs.filter((o) => o.status === 'Completed').length} · Overdue: ${objs.filter((o) => o.deadline?.isOverdue).length}.`;
      case TACTICAL_PANEL_TYPES.RESOURCE_OVERVIEW:
        return `${ress.length} resource(s) · Available: ${ress.filter((r) => r.status === 'Available').length} · Limited: ${ress.filter((r) => r.status === 'Limited').length} · Unavailable: ${ress.filter((r) => r.status === 'Unavailable').length}.`;
      case TACTICAL_PANEL_TYPES.LOCATION_OVERVIEW: {
        const locs = msns.map((m) => m.location).filter(Boolean);
        return locs.length > 0 ? `Recorded mission locations: ${locs.slice(0, 4).join(', ')}.` : 'No mission locations recorded yet.';
      }
      case TACTICAL_PANEL_TYPES.AGENT_OVERVIEW: {
        const st = state.communication?.stats || {};
        return `${st.totalAgents || 0} registered agents (${st.onlineAgents || 0} Online · ${st.offlineAgents || 0} Offline).`;
      }
      case TACTICAL_PANEL_TYPES.SYSTEM_DIAGNOSTICS:
        return `Core: ${state.system?.statusLabel || 'READY'} · DB v${state.storage?.databaseVersion || 15} · Online: ${state.system?.online ? 'Yes' : 'Offline'}.`;
      default:
        return `${infs.length} information record(s) (${infs.filter((i) => i.status === 'Verified').length} user-verified) · ${(ti.decisions || []).length} decision record(s).`;
    }
  }

  _renderVisualSummaries() {
    const el = this._els.vizGrid;
    if (!el) return;
    const v = this.tacticalEngine.getVisualSummaries();
    el.replaceChildren();

    const makeCard = (title, valueText, pct) => {
      const div = document.createElement('div');
      div.className = 'overview-metric';
      const lbl = document.createElement('span');
      lbl.className = 'overview-metric__label';
      lbl.textContent = title;
      const val = document.createElement('span');
      val.className = 'overview-metric__value overview-metric__value--cyan';
      val.textContent = valueText;
      div.append(lbl, val);
      if (typeof pct === 'number') {
        const trk = document.createElement('div');
        trk.className = 'msn-progress-track';
        const fill = document.createElement('div');
        fill.className = 'msn-progress-fill';
        fill.style.width = `${Math.max(0, Math.min(100, pct))}%`;
        trk.appendChild(fill);
        div.appendChild(trk);
      }
      return div;
    };

    const resSummary = Object.entries(v.resourceAvailability).map(([k, c]) => `${k}: ${c}`).join(' · ') || 'No resources';
    const decSummary = Object.entries(v.decisionStatuses).map(([k, c]) => `${k}: ${c}`).join(' · ') || 'No decisions';
    const catCount = Object.keys(v.infoCategories).length;

    el.append(
      makeCard('Mission Progress Avg', `${v.missionProgressAvg}%`, v.missionProgressAvg),
      makeCard('Objective Completion', `${v.objectiveCompletionPct}%`, v.objectiveCompletionPct),
      makeCard('Info Verification', `${v.infoVerification.Verified} Verified / ${v.infoVerification.UnverifiedOrNew} Unverified`),
      makeCard('Active Info Categories', catCount > 0 ? `${catCount} categories` : 'No records'),
      makeCard('Resource Availability', resSummary),
      makeCard('Decision Status', decSummary)
    );
  }

  _renderInfoList() {
    const list = this._els.infoList;
    if (!list) return;
    const items = this.tacticalEngine.getInfoRecords(this._infoFilter);
    list.replaceChildren();
    list.hidden = items.length === 0;
    if (this._els.infoEmpty) this._els.infoEmpty.hidden = items.length > 0;

    for (const rec of items) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      const simTag = rec.isSimulated ? ' [SIMULATED]' : '';
      const verTag = rec.status === TACTICAL_INFO_STATUSES.VERIFIED ? ' ✓ VERIFIED' : '';
      title.textContent = `${rec.title}${simTag}${verTag}`;
      const meta = document.createElement('span');
      meta.textContent = `${rec.category} · ${rec.status} · ${rec.priority} · Source: ${rec.sourceDescription} · ${formatShort(rec.updatedAt)}`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      if (rec.status !== TACTICAL_INFO_STATUSES.VERIFIED && !rec.isSimulated) {
        const verBtn = document.createElement('button');
        verBtn.type = 'button'; verBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm'; verBtn.textContent = 'Verify';
        verBtn.addEventListener('click', () => {
          const run = () => void this.tacticalEngine.verifyInfoRecord(rec.id, 'User confirmed via ARCANIS UI');
          if (typeof this.onConfirmAction === 'function') {
            this.onConfirmAction({
              title: 'Explicitly Verify Information?',
              message: `Confirm that "${rec.title}" has been independently checked and should be marked User-Verified.`,
              confirmLabel: 'Mark Verified',
              onConfirm: run,
            });
          } else run();
        });
        actions.appendChild(verBtn);
      }

      const editBtn = document.createElement('button');
      editBtn.type = 'button'; editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => this._beginEditInfo(rec));

      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => this._confirmDel('Delete Information Record?', `Delete "${rec.title}"?`, () => void this.tacticalEngine.deleteInfoRecord(rec.id)));

      actions.append(editBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _renderResources(ti) {
    const s = ti?.stats || this.tacticalEngine.getStats();
    if (this._els.resKpiTotal) this._els.resKpiTotal.textContent = String(s.totalResources || 0);
    if (this._els.resKpiAvail) this._els.resKpiAvail.textContent = String(s.availableResources || 0);
    if (this._els.resKpiLimited) this._els.resKpiLimited.textContent = String(s.limitedResources || 0);
    if (this._els.resKpiUnavail) this._els.resKpiUnavail.textContent = String(s.unavailableResources || 0);

    const list = this._els.resList;
    if (!list) return;
    const items = this.tacticalEngine.getResources(this._resFilter);
    list.replaceChildren();
    list.hidden = items.length === 0;
    if (this._els.resEmpty) this._els.resEmpty.hidden = items.length > 0;

    for (const r of items) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      const qtyTxt = r.quantity !== null && r.quantity !== undefined ? ` (${r.quantity}${r.unit ? ' ' + r.unit : ''})` : '';
      title.textContent = `${r.name}${qtyTxt}`;
      const meta = document.createElement('span');
      meta.textContent = `${r.category} · ${r.status} · Updated ${formatShort(r.updatedAt)}${r.notes ? ` · ${r.notes}` : ''}`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const stSel = document.createElement('select');
      stSel.className = 'hud-select hud-select--compact';
      for (const st of Object.values(RESOURCE_STATUSES)) {
        const opt = document.createElement('option');
        opt.value = st; opt.textContent = st; opt.selected = st === r.status;
        stSel.appendChild(opt);
      }
      stSel.addEventListener('change', (e) => void this.tacticalEngine.updateResource(r.id, { status: e.target.value }));

      const editBtn = document.createElement('button');
      editBtn.type = 'button'; editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => this._beginEditResource(r));

      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => this._confirmDel('Delete Resource?', `Delete "${r.name}"?`, () => void this.tacticalEngine.deleteResource(r.id)));

      actions.append(stSel, editBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _renderDecisions(ti) {
    const list = this._els.decList;
    if (!list) return;
    const decs = ti.decisions || [];
    list.replaceChildren();
    list.hidden = decs.length === 0;
    if (this._els.decEmpty) this._els.decEmpty.hidden = decs.length > 0;

    for (const d of decs) {
      const li = document.createElement('li');
      li.className = `da-history-item${d.id === ti.selectedDecisionId ? ' msn-item--selected' : ''}`;
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = d.title;
      const meta = document.createElement('span');
      meta.textContent = `${d.status} · ${d.priority} · ${(d.options || []).length} option(s) · ${(d.criteria || []).length} criteria`;
      info.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';
      const openBtn = document.createElement('button');
      openBtn.type = 'button'; openBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      openBtn.textContent = d.id === ti.selectedDecisionId ? 'Selected' : 'Compare';
      openBtn.addEventListener('click', () => this.tacticalEngine.selectDecision(d.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button'; delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => this._confirmDel('Delete Decision?', `Delete "${d.title}"?`, () => void this.tacticalEngine.deleteDecision(d.id)));

      actions.append(openBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }

    const sel = decs.find((d) => d.id === ti.selectedDecisionId) || null;
    if (this._els.decDetailEmpty) this._els.decDetailEmpty.hidden = Boolean(sel);
    if (this._els.decDetailBody) this._els.decDetailBody.hidden = !sel;
    if (!sel) return;

    if (this._els.decDetailTitle) this._els.decDetailTitle.textContent = sel.title;
    if (this._els.decDetailStatusSel) this._els.decDetailStatusSel.value = sel.status;
    if (this._els.decDetailNotes && document.activeElement !== this._els.decDetailNotes) {
      this._els.decDetailNotes.value = sel.finalNotes || '';
    }

    // Criteria chips
    if (this._els.decCritList) {
      this._els.decCritList.replaceChildren();
      for (const c of sel.criteria || []) {
        const chip = document.createElement('span');
        chip.className = 'm5-tag-chip';
        const lbl = document.createElement('span');
        lbl.textContent = `${c.name} (w=${c.weight})`;
        const rm = document.createElement('button');
        rm.type = 'button'; rm.className = 'm5-tag-chip__remove'; rm.textContent = '✕';
        rm.addEventListener('click', () => void this.tacticalEngine.removeDecisionCriterion(sel.id, c.id));
        chip.append(lbl, rm);
        this._els.decCritList.appendChild(chip);
      }
    }

    // Comparison matrix with transparent weighted formula
    const comp = scoreDecisionOptions(sel);
    if (this._els.decDisclaimer) this._els.decDisclaimer.textContent = comp.disclaimer;
    if (this._els.decCompareWrap) {
      this._els.decCompareWrap.replaceChildren();
      if ((sel.options || []).length === 0) {
        const p = document.createElement('p');
        p.className = 'camera-privacy-note';
        p.textContent = 'Add two or more options above to compare advantages, disadvantages, consequences, and user-weighted scores.';
        this._els.decCompareWrap.appendChild(p);
      } else {
        for (const opt of sel.options) {
          const scored = comp.options.find((o) => o.optionId === opt.id);
          const card = document.createElement('div');
          card.className = 'widget-customizer-panel';
          card.style.marginTop = '8px';

          const h = document.createElement('div');
          h.className = 'hud-panel__header';
          h.style.padding = '0 0 6px';
          const name = document.createElement('strong');
          name.textContent = `${opt.name} — User Score: ${scored?.weightedScore !== null ? `${scored.weightedScore}/10` : 'Unscored'}`;
          const rmOpt = document.createElement('button');
          rmOpt.type = 'button'; rmOpt.className = 'hud-btn hud-btn--ghost hud-btn--sm'; rmOpt.textContent = 'Remove';
          rmOpt.addEventListener('click', () => void this.tacticalEngine.removeDecisionOption(sel.id, opt.id));
          h.append(name, rmOpt);

          const formula = document.createElement('p');
          formula.className = 'camera-privacy-note';
          formula.textContent = `Formula: ${scored?.formulaText || '—'}`;

          const details = document.createElement('p');
          details.className = 'camera-privacy-note';
          details.textContent = `Pros: ${(opt.advantages || []).join(', ') || 'None'} | Cons: ${(opt.disadvantages || []).join(', ') || 'None'}${opt.consequences ? ` | Consequences: ${opt.consequences}` : ''}`;

          const scoreRow = document.createElement('div');
          scoreRow.className = 'da-history-filters';
          scoreRow.style.marginTop = '6px';
          for (const c of sel.criteria || []) {
            const lbl = document.createElement('label');
            lbl.className = 'm5-field';
            const span = document.createElement('span');
            span.className = 'm5-field__label';
            span.textContent = `${c.name} (0-10)`;
            const inp = document.createElement('input');
            inp.type = 'number'; inp.className = 'hud-input'; inp.min = '0'; inp.max = '10'; inp.step = '1';
            inp.value = String(opt.scores?.[c.id] ?? 5);
            inp.addEventListener('change', (e) => void this.tacticalEngine.updateOptionScore(sel.id, opt.id, c.id, Number(e.target.value)));
            lbl.append(span, inp);
            scoreRow.appendChild(lbl);
          }

          card.append(h, formula, details, scoreRow);
          this._els.decCompareWrap.appendChild(card);
        }
      }
    }
  }

  _renderRelationships(ti) {
    const list = this._els.relList;
    if (!list) return;
    const rels = ti.relationships || [];
    list.replaceChildren();
    list.hidden = rels.length === 0;
    if (this._els.relEmpty) this._els.relEmpty.hidden = rels.length > 0;

    for (const r of rels) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = `[${r.sourceType.toUpperCase()}] ${r.sourceLabel} — ${r.type} → [${r.targetType.toUpperCase()}] ${r.targetLabel}`;
      const meta = document.createElement('span');
      meta.textContent = `${r.note ? `${r.note} · ` : ''}${formatShort(r.createdAt)}`;
      info.append(title, meta);

      const rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'hud-btn hud-btn--ghost hud-btn--sm'; rm.textContent = 'Remove';
      rm.addEventListener('click', () => void this.tacticalEngine.deleteRelationship(r.id));

      li.append(info, rm);
      list.appendChild(li);
    }
  }

  _renderReport(report) {
    if (!this._els.repOutputBody) return;
    if (this._els.repOutputEmpty) this._els.repOutputEmpty.hidden = Boolean(report);
    this._els.repOutputBody.hidden = !report;
    if (!report) return;

    const lines = [
      `REPORT ID: ${report.reportId} | GENERATED: ${formatShort(report.generatedAt)}`,
      `MISSION: ${report.mission.name} [${report.mission.status} · ${report.mission.priority} · ${report.mission.category}] (${report.mission.provenance})`,
      `DATES: Start ${report.mission.startDate} | Due ${report.mission.dueDate} | Location: ${report.mission.location}`,
      `OBJECTIVE PROGRESS: ${report.objectiveProgress.overallProgressPct}% (${report.objectiveProgress.completed}/${report.objectiveProgress.total} completed · ${report.objectiveProgress.outstandingCount} outstanding) [${report.objectiveProgress.provenance}]`,
      `INFORMATION RECORDS: ${report.informationRecords.total} total (${report.informationRecords.verified} User-Verified · ${report.informationRecords.unverifiedOrNew} Unverified/New · ${report.informationRecords.simulated} Simulated)`,
      `RESOURCES: ${report.resourceAvailability.total} total (${report.resourceAvailability.available} Available · ${report.resourceAvailability.limited} Limited · ${report.resourceAvailability.unavailable} Unavailable)`,
      `PENDING DECISIONS: ${report.decisions.pendingCount} pending out of ${report.decisions.total}`,
      `MISSING / NOT RECORDED: ${report.provenanceLegend.missing.length > 0 ? report.provenanceLegend.missing.join('; ') : 'None'}`,
    ];
    this._els.repOutputBody.textContent = lines.join('\n');
  }

  _renderUnifiedSearchResults() {
    const list = this._els.uResultsList;
    if (!list) return;
    const results = this.tacticalEngine.searchAll({
      search: this._els.uSearchInput?.value || '',
      domain: this._els.uDomainSelect?.value || 'all',
      missionId: this._els.uMissionSelect?.value || 'all',
      priority: this._els.uPrioritySelect?.value || 'all',
      tag: this._els.uTagInput?.value || '',
      dateFrom: this._els.uDateFrom?.value || '',
      dateTo: this._els.uDateTo?.value || '',
    });

    list.replaceChildren();
    list.hidden = results.length === 0;
    if (this._els.uResultsEmpty) this._els.uResultsEmpty.hidden = results.length > 0;

    for (const item of results.slice(0, 25)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = `[${item.entityType.toUpperCase()}] ${item.title}`;
      const meta = document.createElement('span');
      meta.textContent = `${item.category} · ${item.status} · ${item.priority}`;
      info.append(title, meta);

      const jump = document.createElement('button');
      jump.type = 'button'; jump.className = 'hud-btn hud-btn--ghost hud-btn--sm'; jump.textContent = 'Open';
      jump.addEventListener('click', () => this._jumpToEntity(item));

      li.append(info, jump);
      list.appendChild(li);
    }
  }

  _jumpToEntity(item) {
    if (item.entityType === 'mission') {
      this.missionEngine?.selectMission(item.id);
      document.getElementById('m5-detail-section')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    } else if (item.entityType === 'objective' && typeof this.onFocusObjective === 'function') {
      this.onFocusObjective(item.id);
    } else if (item.entityType === 'info') {
      this.tacticalEngine.selectInfoRecord(item.id);
      this._els.infoSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    } else if (item.entityType === 'resource') {
      this.tacticalEngine.selectResource(item.id);
      this._els.resSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    } else if (item.entityType === 'decision') {
      this.tacticalEngine.selectDecision(item.id);
      this._els.decSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    } else if (item.entityType === 'agent' && typeof this.onNavigate === 'function') {
      this.onNavigate('communication');
    }
  }

  _beginEditInfo(rec) {
    this._editingInfoId = rec.id;
    if (this._els.infoMissionSelect) this._els.infoMissionSelect.value = rec.missionId || '';
    if (this._els.infoTitleInput) this._els.infoTitleInput.value = rec.title || '';
    if (this._els.infoCatSelect) this._els.infoCatSelect.value = rec.category || 'General Information';
    if (this._els.infoSourceInput) this._els.infoSourceInput.value = rec.sourceDescription || '';
    if (this._els.infoStatusSelect) this._els.infoStatusSelect.value = rec.status === 'Verified' ? 'Reviewed' : rec.status;
    if (this._els.infoPrioSelect) this._els.infoPrioSelect.value = rec.priority || 'Normal';
    if (this._els.infoTagsInput) this._els.infoTagsInput.value = (rec.tags || []).join(', ');
    if (this._els.infoDescInput) this._els.infoDescInput.value = rec.description || '';
    if (this._els.infoSimCheck) this._els.infoSimCheck.checked = Boolean(rec.isSimulated);
    if (this._els.btnInfoSave) this._els.btnInfoSave.textContent = 'Save Info';
    if (this._els.btnInfoCancel) this._els.btnInfoCancel.hidden = false;
  }

  _resetInfoForm() {
    this._editingInfoId = null;
    if (this._els.infoTitleInput) this._els.infoTitleInput.value = '';
    if (this._els.infoSourceInput) this._els.infoSourceInput.value = '';
    if (this._els.infoTagsInput) this._els.infoTagsInput.value = '';
    if (this._els.infoDescInput) this._els.infoDescInput.value = '';
    if (this._els.infoSimCheck) this._els.infoSimCheck.checked = false;
    if (this._els.btnInfoSave) this._els.btnInfoSave.textContent = 'Add Information';
    if (this._els.btnInfoCancel) this._els.btnInfoCancel.hidden = true;
  }

  _beginEditResource(r) {
    this._editingResourceId = r.id;
    if (this._els.resMissionSelect) this._els.resMissionSelect.value = r.missionId || '';
    if (this._els.resNameInput) this._els.resNameInput.value = r.name || '';
    if (this._els.resCatSelect) this._els.resCatSelect.value = r.category || DEFAULT_RESOURCE_CATEGORIES[0];
    if (this._els.resQtyInput) this._els.resQtyInput.value = r.quantity ?? '';
    if (this._els.resUnitInput) this._els.resUnitInput.value = r.unit || '';
    if (this._els.resStatusSelect) this._els.resStatusSelect.value = r.status || RESOURCE_STATUSES.AVAILABLE;
    if (this._els.resDescInput) this._els.resDescInput.value = r.description || '';
    if (this._els.resNotesInput) this._els.resNotesInput.value = r.notes || '';
    if (this._els.btnResSave) this._els.btnResSave.textContent = 'Save Resource';
    if (this._els.btnResCancel) this._els.btnResCancel.hidden = false;
  }

  _resetResourceForm() {
    this._editingResourceId = null;
    if (this._els.resNameInput) this._els.resNameInput.value = '';
    if (this._els.resQtyInput) this._els.resQtyInput.value = '';
    if (this._els.resUnitInput) this._els.resUnitInput.value = '';
    if (this._els.resDescInput) this._els.resDescInput.value = '';
    if (this._els.resNotesInput) this._els.resNotesInput.value = '';
    if (this._els.btnResSave) this._els.btnResSave.textContent = 'Add Resource';
    if (this._els.btnResCancel) this._els.btnResCancel.hidden = true;
  }

  _confirmDel(title, message, onConfirm) {
    if (typeof this.onConfirmAction === 'function') {
      this.onConfirmAction({ title, message, confirmLabel: 'Delete', onConfirm });
    } else {
      onConfirm();
    }
  }

  _showErr(el, msg) {
    if (!el) return;
    el.hidden = !msg;
    el.textContent = msg || '';
  }

  destroy() {
    for (const off of this._unbinds) off();
    this._unbinds = [];
  }
}
