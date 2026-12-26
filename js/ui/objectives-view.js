/**
 * ARCANIS — The Arcane Vision Engine
 * Objective Tracking System View (Phase 05 — Milestone 02)
 *
 * Renders:
 * 1. Objective Dashboard (9 real-data KPIs + status distribution bar + multi-axis filters).
 * 2. Create / Edit Objective Panel (strictly linked to existing missions).
 * 3. Objective Directory & Inspector Workspace (Manual/Automatic/Hybrid Progress Engine,
 *    Sub-Objectives Manager with reorder, Checklist Manager with reorder & contribution,
 *    Dependency Visualizer & Cycle Guard).
 * 4. Metadata-only Objective Timeline Panel.
 */

import {
  DEFAULT_OBJECTIVE_CATEGORIES,
  MISSION_PRIORITIES,
  OBJECTIVE_STATUS_TRANSITIONS,
  OBJECTIVE_TRACKING_STATUSES,
  PROGRESS_CALC_MODES,
  STORAGE_KEYS,
} from '../utils/constants.js';
import {
  calculateObjectiveProgress,
  computeChecklistStats,
  computeSubObjectiveStats,
} from '../missions/objective-schema.js';

export const MODULE_META = Object.freeze({
  name: 'ObjectivesView',
  milestone: 'Phase 05 — Milestone 02',
  implemented: true,
});

function formatTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function prioClass(p) {
  const s = String(p || 'normal').toLowerCase();
  return `prio-badge prio-badge--${s}`;
}

function deadlineBadgeClass(state) {
  if (state === 'overdue') return 'm5-dl-badge m5-dl-badge--overdue';
  if (state === 'today' || state === 'upcoming') return 'm5-dl-badge m5-dl-badge--upcoming';
  if (state === 'completed') return 'm5-dl-badge m5-dl-badge--done';
  return 'm5-dl-badge';
}

export class ObjectivesView {
  /**
   * @param {{
   *   objectiveEngine: import('../missions/objective-engine.js').ObjectiveTrackingEngine,
   *   missionEngine: import('../missions/mission-info-engine.js').MissionInformationEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   onConfirmAction?: (cfg: { title: string, message: string, confirmLabel?: string, onConfirm: () => void }) => void,
   * }} deps
   */
  constructor({ objectiveEngine, missionEngine, stateManager, eventManager, storageService = null, onConfirmAction = null }) {
    this.objectiveEngine = objectiveEngine;
    this.missionEngine = missionEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.onConfirmAction = onConfirmAction;

    this._els = {};
    this._unbinds = [];
    this._editingObjectiveId = null;

    this._query = {
      search: '',
      missionId: 'all',
      status: 'all',
      priority: 'all',
      category: 'all',
      dueFilter: 'all',
      sortBy: 'due-asc',
    };
    this._timelineQuery = {
      missionId: 'all',
      category: 'all',
      search: '',
    };
  }

  init() {
    if (typeof document === 'undefined') return;
    this._loadViewPrefs();

    const $ = (id) => document.getElementById(id);
    this._els = {
      // KPIs
      kpiTotal: $('obj-kpi-total'),
      kpiNotStarted: $('obj-kpi-not-started'),
      kpiInProgress: $('obj-kpi-in-progress'),
      kpiOnHold: $('obj-kpi-on-hold'),
      kpiCompleted: $('obj-kpi-completed'),
      kpiCancelled: $('obj-kpi-cancelled'),
      kpiOverdue: $('obj-kpi-overdue'),
      kpiUpcoming: $('obj-kpi-upcoming'),
      kpiOverallPct: $('obj-kpi-overall-pct'),
      statusChart: $('obj-status-chart'),

      // Form
      formHeading: $('obj-form-heading'),
      formBadge: $('obj-form-badge'),
      formError: $('obj-form-error'),
      noMissionNotice: $('obj-no-mission-notice'),
      selectMission: $('obj-select-mission'),
      inputName: $('obj-input-name'),
      selectCategory: $('obj-select-category'),
      selectPriority: $('obj-select-priority'),
      selectStatus: $('obj-select-status'),
      inputStartDate: $('obj-input-start-date'),
      inputDueDate: $('obj-input-due-date'),
      selectProgressMode: $('obj-select-progress-mode'),
      inputTags: $('obj-input-tags'),
      inputDesc: $('obj-input-desc'),
      inputNotes: $('obj-input-notes'),
      btnSave: $('btn-obj-save'),
      btnCancelEdit: $('btn-obj-cancel-edit'),
      btnResetForm: $('btn-obj-reset-form'),

      // Directory
      searchInput: $('obj-search-input'),
      filterMission: $('obj-filter-mission'),
      filterStatus: $('obj-filter-status'),
      filterPriority: $('obj-filter-priority'),
      filterCategory: $('obj-filter-category'),
      filterDue: $('obj-filter-due'),
      sortSelect: $('obj-sort-select'),
      btnClearFilters: $('btn-obj-clear-filters'),
      resultsCount: $('obj-results-count'),
      directoryList: $('obj-directory-list'),
      directoryEmpty: $('obj-directory-empty'),

      // Inspector
      inspectorSection: $('obj-inspector-section'),
      inspectorEmpty: $('obj-inspector-empty'),
      inspectorBody: $('obj-inspector-body'),
      detailTitle: $('obj-detail-title'),
      detailStatusBadge: $('obj-detail-status-badge'),
      detailPrioBadge: $('obj-detail-prio-badge'),
      detailDeadlineBadge: $('obj-detail-deadline-badge'),
      detailBlockedBadge: $('obj-detail-blocked-badge'),
      detailError: $('obj-detail-error'),
      detailMissionName: $('obj-detail-mission-name'),
      detailDates: $('obj-detail-dates'),
      detailCompletedAt: $('obj-detail-completed-at'),
      detailDesc: $('obj-detail-desc'),
      detailNotes: $('obj-detail-notes'),
      detailStatusSelect: $('obj-detail-status-select'),
      detailPrioritySelect: $('obj-detail-priority-select'),
      btnDetailEdit: $('btn-obj-detail-edit'),
      btnDetailComplete: $('btn-obj-detail-complete'),
      btnDetailDelete: $('btn-obj-detail-delete'),

      // Progress Engine
      progressFill: $('obj-progress-fill'),
      progressPct: $('obj-progress-pct'),
      progressPolicyLabel: $('obj-progress-policy-label'),
      policyModeSelect: $('obj-policy-mode-select'),
      manualSliderWrap: $('obj-manual-slider-wrap'),
      manualSlider: $('obj-manual-slider'),
      manualSliderVal: $('obj-manual-slider-val'),
      chkContribChecklist: $('obj-chk-contrib-checklist'),
      chkContribSub: $('obj-chk-contrib-sub'),
      weightControls: $('obj-weight-controls'),
      weightChecklist: $('obj-weight-checklist'),
      weightSub: $('obj-weight-sub'),
      progressHistoryList: $('obj-progress-history-list'),

      // Sub-Objectives
      subNameInput: $('obj-sub-name-input'),
      subPrioritySelect: $('obj-sub-priority-select'),
      subDueInput: $('obj-sub-due-input'),
      btnSubAdd: $('btn-obj-sub-add'),
      subList: $('obj-sub-list'),
      subEmpty: $('obj-sub-empty'),
      subSummary: $('obj-sub-summary'),

      // Checklist
      chkTextInput: $('obj-chk-text-input'),
      btnChkAdd: $('btn-obj-chk-add'),
      chkList: $('obj-chk-list'),
      chkEmpty: $('obj-chk-empty'),
      chkSummary: $('obj-chk-summary'),

      // Dependencies
      depSelect: $('obj-dep-select'),
      btnDepAdd: $('btn-obj-dep-add'),
      depEnforceCheck: $('obj-dep-enforce-check'),
      depList: $('obj-dep-list'),
      depEmpty: $('obj-dep-empty'),
      depStatusBanner: $('obj-dep-status-banner'),

      // Timeline
      otlMissionFilter: $('otl-mission-filter'),
      otlCategoryFilter: $('otl-category-filter'),
      otlSearch: $('otl-search-input'),
      btnOtlClear: $('btn-otl-clear'),
      otlList: $('otl-list'),
      otlEmpty: $('otl-empty'),
    };

    if (this._els.sortSelect) this._els.sortSelect.value = this._query.sortBy;
    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  focusObjectiveInspector() {
    this._els.inspectorSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._unbinds.push(() => el.removeEventListener(evt, fn));
    };

    // Create / Edit Objective
    on(this._els.btnSave, 'click', async () => {
      this._showFormError('');
      const payload = {
        missionId: this._els.selectMission?.value || '',
        name: this._els.inputName?.value || '',
        category: this._els.selectCategory?.value || 'General',
        priority: this._els.selectPriority?.value || MISSION_PRIORITIES.NORMAL,
        status: this._els.selectStatus?.value || OBJECTIVE_TRACKING_STATUSES.NOT_STARTED,
        startDate: this._els.inputStartDate?.value || '',
        dueDate: this._els.inputDueDate?.value || '',
        tags: this._els.inputTags?.value || '',
        description: this._els.inputDesc?.value || '',
        notes: this._els.inputNotes?.value || '',
        progressPolicy: { mode: this._els.selectProgressMode?.value || PROGRESS_CALC_MODES.AUTOMATIC },
      };

      const res = this._editingObjectiveId
        ? await this.objectiveEngine.updateObjective(this._editingObjectiveId, payload)
        : await this.objectiveEngine.createObjective(payload);

      if (!res.ok) {
        this._showFormError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }

      const wasEdit = Boolean(this._editingObjectiveId);
      this._resetForm();
      this.eventManager.emit('ui:toast', {
        message: wasEdit ? `Objective "${res.objective.name}" updated.` : `Objective "${res.objective.name}" created.`,
        variant: 'cyan',
      });
    });

    on(this._els.btnCancelEdit, 'click', () => this._resetForm());
    on(this._els.btnResetForm, 'click', () => this._resetForm());

    // Directory Filters
    on(this._els.searchInput, 'input', (e) => { this._query.search = e.target.value; this._renderDirectory(); });
    on(this._els.filterMission, 'change', (e) => { this._query.missionId = e.target.value; this._renderDirectory(); });
    on(this._els.filterStatus, 'change', (e) => { this._query.status = e.target.value; this._renderDirectory(); });
    on(this._els.filterPriority, 'change', (e) => { this._query.priority = e.target.value; this._renderDirectory(); });
    on(this._els.filterCategory, 'change', (e) => { this._query.category = e.target.value; this._renderDirectory(); });
    on(this._els.filterDue, 'change', (e) => { this._query.dueFilter = e.target.value; this._renderDirectory(); });
    on(this._els.sortSelect, 'change', (e) => {
      this._query.sortBy = e.target.value;
      this._saveViewPrefs();
      this._renderDirectory();
    });
    on(this._els.btnClearFilters, 'click', () => {
      this._query = { search: '', missionId: 'all', status: 'all', priority: 'all', category: 'all', dueFilter: 'all', sortBy: 'due-asc' };
      if (this._els.searchInput) this._els.searchInput.value = '';
      if (this._els.filterMission) this._els.filterMission.value = 'all';
      if (this._els.filterStatus) this._els.filterStatus.value = 'all';
      if (this._els.filterPriority) this._els.filterPriority.value = 'all';
      if (this._els.filterCategory) this._els.filterCategory.value = 'all';
      if (this._els.filterDue) this._els.filterDue.value = 'all';
      if (this._els.sortSelect) this._els.sortSelect.value = 'due-asc';
      this._renderDirectory();
    });

    // Inspector Actions
    const getSelectedId = () => this.stateManager.getSlice('objectives')?.selectedObjectiveId;

    on(this._els.detailStatusSelect, 'change', async (e) => {
      this._showDetailError('');
      const id = getSelectedId();
      if (!id) return;
      const res = await this.objectiveEngine.updateObjective(id, { status: e.target.value });
      if (!res.ok) {
        this._showDetailError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        this._renderInspector(this.stateManager.getState());
      }
    });

    on(this._els.detailPrioritySelect, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.updateObjective(id, { priority: e.target.value });
    });

    on(this._els.btnDetailEdit, 'click', () => {
      const id = getSelectedId();
      if (id) this._beginEdit(id);
    });

    on(this._els.btnDetailComplete, 'click', async () => {
      this._showDetailError('');
      const id = getSelectedId();
      if (!id) return;
      const res = await this.objectiveEngine.updateObjective(id, { status: OBJECTIVE_TRACKING_STATUSES.COMPLETED });
      if (!res.ok) {
        this._showDetailError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
      }
    });

    on(this._els.btnDetailDelete, 'click', () => {
      const id = getSelectedId();
      if (id) this._confirmDelete(id);
    });

    // Progress Policy & Manual Slider
    on(this._els.policyModeSelect, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.setProgressPolicy(id, { mode: e.target.value });
    });
    on(this._els.manualSlider, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.setManualProgress(id, Number(e.target.value));
    });
    on(this._els.manualSlider, 'input', (e) => {
      if (this._els.manualSliderVal) this._els.manualSliderVal.textContent = `${e.target.value}%`;
    });
    on(this._els.chkContribChecklist, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.setProgressPolicy(id, { includeChecklist: e.target.checked });
    });
    on(this._els.chkContribSub, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.setProgressPolicy(id, { includeSubObjectives: e.target.checked });
    });
    on(this._els.weightChecklist, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.setProgressPolicy(id, { checklistWeight: Number(e.target.value) });
    });
    on(this._els.weightSub, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.setProgressPolicy(id, { subObjectiveWeight: Number(e.target.value) });
    });

    // Sub-Objectives
    on(this._els.btnSubAdd, 'click', async () => {
      const id = getSelectedId();
      if (!id) return;
      const res = await this.objectiveEngine.addSubObjective(id, {
        name: this._els.subNameInput?.value || '',
        priority: this._els.subPrioritySelect?.value || MISSION_PRIORITIES.NORMAL,
        dueDate: this._els.subDueInput?.value || '',
      });
      if (!res.ok) {
        this._showDetailError(res.error);
        return;
      }
      this._showDetailError('');
      if (this._els.subNameInput) this._els.subNameInput.value = '';
      if (this._els.subDueInput) this._els.subDueInput.value = '';
    });

    // Checklist
    on(this._els.btnChkAdd, 'click', async () => {
      const id = getSelectedId();
      if (!id) return;
      const res = await this.objectiveEngine.addChecklistItem(id, this._els.chkTextInput?.value || '');
      if (!res.ok) {
        this._showDetailError(res.error);
        return;
      }
      this._showDetailError('');
      if (this._els.chkTextInput) this._els.chkTextInput.value = '';
    });

    // Dependencies
    on(this._els.btnDepAdd, 'click', async () => {
      const id = getSelectedId();
      const prereqId = this._els.depSelect?.value || '';
      if (!id || !prereqId) return;
      const res = await this.objectiveEngine.addDependency(id, prereqId);
      if (!res.ok) {
        this._showDetailError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }
      this._showDetailError('');
    });

    on(this._els.depEnforceCheck, 'change', async (e) => {
      const id = getSelectedId();
      if (id) await this.objectiveEngine.updateObjective(id, { enforceDependencies: e.target.checked });
    });

    // Timeline
    on(this._els.otlMissionFilter, 'change', (e) => { this._timelineQuery.missionId = e.target.value; this._renderTimeline(); });
    on(this._els.otlCategoryFilter, 'change', (e) => { this._timelineQuery.category = e.target.value; this._renderTimeline(); });
    on(this._els.otlSearch, 'input', (e) => { this._timelineQuery.search = e.target.value; this._renderTimeline(); });
    on(this._els.btnOtlClear, 'click', () => {
      const run = () => void this.objectiveEngine.clearTimeline();
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Objective Timeline?',
          message: 'Removes metadata timeline entries from IndexedDB without modifying your objectives.',
          confirmLabel: 'Clear Timeline',
          onConfirm: run,
        });
      } else {
        run();
      }
    });
  }

  render(state) {
    if (typeof document === 'undefined' || !this._els.kpiTotal) return;
    const objSlice = state.objectives;
    const msnSlice = state.missions;
    if (!objSlice || !msnSlice) return;

    this._renderDashboard(objSlice);
    this._renderMissionSelects(msnSlice);
    this._renderDirectory();
    this._renderInspector(state);
    this._renderTimeline();
  }

  _renderDashboard(o) {
    const s = o.stats || {};
    if (this._els.kpiTotal) this._els.kpiTotal.textContent = String(s.total || 0);
    if (this._els.kpiNotStarted) this._els.kpiNotStarted.textContent = String(s.notStarted || 0);
    if (this._els.kpiInProgress) this._els.kpiInProgress.textContent = String(s.inProgress || 0);
    if (this._els.kpiOnHold) this._els.kpiOnHold.textContent = String(s.onHold || 0);
    if (this._els.kpiCompleted) this._els.kpiCompleted.textContent = String(s.completed || 0);
    if (this._els.kpiCancelled) this._els.kpiCancelled.textContent = String(s.cancelled || 0);
    if (this._els.kpiOverdue) this._els.kpiOverdue.textContent = String(s.overdue || 0);
    if (this._els.kpiUpcoming) this._els.kpiUpcoming.textContent = String(s.upcoming || 0);
    if (this._els.kpiOverallPct) this._els.kpiOverallPct.textContent = `${s.overallCompletionPct || 0}%`;

    // Segmented progress chart bar
    if (this._els.statusChart) {
      this._els.statusChart.replaceChildren();
      const total = s.total || 0;
      if (total > 0) {
        const segs = [
          { count: s.completed, cls: 'obj-seg--completed', label: 'Completed' },
          { count: s.inProgress, cls: 'obj-seg--progress', label: 'In Progress' },
          { count: s.onHold, cls: 'obj-seg--hold', label: 'On Hold' },
          { count: s.notStarted, cls: 'obj-seg--notstarted', label: 'Not Started' },
          { count: s.cancelled, cls: 'obj-seg--cancelled', label: 'Cancelled' },
        ];
        for (const seg of segs) {
          if (!seg.count) continue;
          const div = document.createElement('div');
          div.className = `obj-seg ${seg.cls}`;
          div.style.width = `${(seg.count / total) * 100}%`;
          div.title = `${seg.label}: ${seg.count}`;
          this._els.statusChart.appendChild(div);
        }
      }
    }
  }

  _renderMissionSelects(msnSlice) {
    const missions = msnSlice.records || [];
    const hasMissions = missions.length > 0;
    if (this._els.noMissionNotice) this._els.noMissionNotice.hidden = hasMissions;
    if (this._els.btnSave) this._els.btnSave.disabled = !hasMissions && !this._editingObjectiveId;

    const populate = (el, includeAll, prevVal) => {
      if (!el) return;
      el.replaceChildren();
      if (includeAll) {
        const opt = document.createElement('option');
        opt.value = 'all';
        opt.textContent = 'All Missions';
        el.appendChild(opt);
      }
      for (const m of missions) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.status})`;
        el.appendChild(opt);
      }
      if (prevVal && (prevVal === 'all' || missions.some((m) => m.id === prevVal))) {
        el.value = prevVal;
      } else if (!includeAll && missions[0]) {
        el.value = msnSlice.selectedMissionId || missions[0].id;
      }
    };

    populate(this._els.selectMission, false, this._els.selectMission?.value);
    populate(this._els.filterMission, true, this._query.missionId);
    populate(this._els.otlMissionFilter, true, this._timelineQuery.missionId);
  }

  _renderDirectory() {
    const list = this._els.directoryList;
    if (!list) return;

    const allObjs = this.stateManager.getSlice('objectives')?.records || [];
    const selectedId = this.stateManager.getSlice('objectives')?.selectedObjectiveId;
    const filtered = this.objectiveEngine.queryObjectives(this._query);

    if (this._els.resultsCount) {
      this._els.resultsCount.textContent = `${filtered.length} of ${allObjs.length} objective(s)`;
    }

    list.replaceChildren();
    list.hidden = filtered.length === 0;
    if (this._els.directoryEmpty) this._els.directoryEmpty.hidden = filtered.length > 0;

    for (const obj of filtered) {
      const fullRec = allObjs.find((r) => r.id === obj.id) || obj;
      const mission = this.missionEngine.getMission(obj.missionId);
      const chk = computeChecklistStats(obj.checklist);
      const sub = computeSubObjectiveStats(obj.subObjectives);
      const dl = fullRec.deadline || { state: 'none', label: 'No Due Date' };
      const blocked = fullRec.dependencyState?.isBlocked;

      const li = document.createElement('li');
      li.className = `da-history-item${obj.id === selectedId ? ' msn-item--selected' : ''}`;

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const head = document.createElement('div');
      head.className = 'notif-card__head';

      const prio = document.createElement('span');
      prio.className = prioClass(obj.priority);
      prio.textContent = obj.priority;

      const title = document.createElement('strong');
      title.textContent = `${obj.name} (${obj.progressPct}%)`;

      head.append(prio, title);

      if (dl.state !== 'none') {
        const dlBadge = document.createElement('span');
        dlBadge.className = deadlineBadgeClass(dl.state);
        dlBadge.textContent = dl.label;
        head.appendChild(dlBadge);
      }

      if (blocked) {
        const blk = document.createElement('span');
        blk.className = 'm5-dl-badge m5-dl-badge--blocked';
        blk.textContent = `BLOCKED (${fullRec.dependencyState.unmetPrerequisites.length})`;
        head.appendChild(blk);
      }

      const meta = document.createElement('span');
      meta.textContent = `Mission: ${mission?.name || obj.missionId} · ${obj.status} · ${obj.category} · Checklist ${chk.completed}/${chk.total} · Sub-obj ${sub.completed}/${sub.total}`;

      const barTrack = document.createElement('div');
      barTrack.className = 'msn-progress-track';
      const barFill = document.createElement('div');
      barFill.className = 'msn-progress-fill';
      barFill.style.width = `${obj.progressPct}%`;
      barTrack.appendChild(barFill);

      info.append(head, meta, barTrack);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      openBtn.textContent = obj.id === selectedId ? 'Selected' : 'Track';
      openBtn.addEventListener('click', () => {
        this.objectiveEngine.selectObjective(obj.id);
        this.focusObjectiveInspector();
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => this._beginEdit(obj.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => this._confirmDelete(obj.id));

      actions.append(openBtn, editBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _renderInspector(state) {
    const objSlice = state.objectives;
    const allObjs = objSlice.records || [];
    const sel = allObjs.find((o) => o.id === objSlice.selectedObjectiveId) || null;

    if (this._els.inspectorEmpty) this._els.inspectorEmpty.hidden = Boolean(sel);
    if (this._els.inspectorBody) this._els.inspectorBody.hidden = !sel;
    if (!sel) return;

    const mission = this.missionEngine.getMission(sel.missionId);
    const calc = calculateObjectiveProgress(sel);
    const depState = sel.dependencyState || { totalPrerequisites: 0, completedPrerequisites: 0, unmetPrerequisites: [], prerequisites: [], isBlocked: false };
    const dl = sel.deadline || { state: 'none', label: 'No Due Date' };

    if (this._els.detailTitle) this._els.detailTitle.textContent = sel.name;
    if (this._els.detailStatusBadge) this._els.detailStatusBadge.textContent = sel.status.toUpperCase();
    if (this._els.detailPrioBadge) {
      this._els.detailPrioBadge.textContent = sel.priority;
      this._els.detailPrioBadge.className = prioClass(sel.priority);
    }
    if (this._els.detailDeadlineBadge) {
      this._els.detailDeadlineBadge.textContent = dl.label;
      this._els.detailDeadlineBadge.className = deadlineBadgeClass(dl.state);
    }
    if (this._els.detailBlockedBadge) {
      this._els.detailBlockedBadge.hidden = !depState.isBlocked;
      this._els.detailBlockedBadge.textContent = `BLOCKED BY ${depState.unmetPrerequisites.length} PREREQ`;
    }

    if (this._els.detailMissionName) this._els.detailMissionName.textContent = mission ? `${mission.name} (${mission.id})` : sel.missionId;
    if (this._els.detailDates) this._els.detailDates.textContent = `Start: ${sel.startDate || '—'} · Due: ${sel.dueDate || '—'}`;
    if (this._els.detailCompletedAt) this._els.detailCompletedAt.textContent = sel.completedAt ? formatTime(sel.completedAt) : 'Not completed';
    if (this._els.detailDesc) this._els.detailDesc.textContent = sel.description || 'No description.';
    if (this._els.detailNotes) this._els.detailNotes.textContent = sel.notes || 'No local notes.';

    // Status transitions dropdown
    if (this._els.detailStatusSelect) {
      const allowed = new Set([sel.status, ...(OBJECTIVE_STATUS_TRANSITIONS[sel.status] || [])]);
      this._els.detailStatusSelect.replaceChildren();
      for (const st of Object.values(OBJECTIVE_TRACKING_STATUSES)) {
        const opt = document.createElement('option');
        opt.value = st;
        opt.textContent = allowed.has(st) ? st : `${st} (Invalid direct transition)`;
        opt.selected = st === sel.status;
        this._els.detailStatusSelect.appendChild(opt);
      }
    }
    if (this._els.detailPrioritySelect) this._els.detailPrioritySelect.value = sel.priority;

    // Progress Engine panel
    if (this._els.progressFill) this._els.progressFill.style.width = `${sel.progressPct}%`;
    if (this._els.progressPct) this._els.progressPct.textContent = `${sel.progressPct}%`;
    if (this._els.progressPolicyLabel) this._els.progressPolicyLabel.textContent = calc.explanation;
    if (this._els.policyModeSelect) this._els.policyModeSelect.value = sel.progressPolicy.mode;
    if (this._els.manualSliderWrap) {
      this._els.manualSliderWrap.hidden = sel.progressPolicy.mode === PROGRESS_CALC_MODES.AUTOMATIC;
    }
    if (this._els.manualSlider) this._els.manualSlider.value = String(sel.progressPolicy.manualProgressPct ?? sel.progressPct);
    if (this._els.manualSliderVal) this._els.manualSliderVal.textContent = `${sel.progressPolicy.manualProgressPct ?? sel.progressPct}%`;
    if (this._els.chkContribChecklist) this._els.chkContribChecklist.checked = sel.progressPolicy.includeChecklist !== false;
    if (this._els.chkContribSub) this._els.chkContribSub.checked = sel.progressPolicy.includeSubObjectives !== false;
    if (this._els.weightControls) this._els.weightControls.hidden = sel.progressPolicy.mode !== PROGRESS_CALC_MODES.HYBRID;
    if (this._els.weightChecklist) this._els.weightChecklist.value = String(sel.progressPolicy.checklistWeight ?? 50);
    if (this._els.weightSub) this._els.weightSub.value = String(sel.progressPolicy.subObjectiveWeight ?? 50);

    // Progress History
    if (this._els.progressHistoryList) {
      this._els.progressHistoryList.replaceChildren();
      for (const h of (sel.progressHistory || []).slice(0, 6)) {
        const li = document.createElement('li');
        li.className = 'camera-privacy-note';
        li.textContent = `${formatTime(h.timestamp)} · ${h.progressPct}% (${h.mode}) — ${h.reason}`;
        this._els.progressHistoryList.appendChild(li);
      }
    }

    // Sub-Objectives Manager
    const subs = sel.subObjectives || [];
    const subStats = computeSubObjectiveStats(subs);
    if (this._els.subSummary) {
      this._els.subSummary.textContent = `${subStats.completed}/${subStats.total} completed (${subStats.pct}%)`;
    }
    if (this._els.subList) {
      this._els.subList.replaceChildren();
      this._els.subList.hidden = subs.length === 0;
      if (this._els.subEmpty) this._els.subEmpty.hidden = subs.length > 0;
      subs.forEach((sub, idx) => {
        const li = document.createElement('li');
        li.className = 'da-history-item';

        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = sub.name;
        const meta = document.createElement('span');
        meta.textContent = `${sub.status} · ${sub.priority}${sub.dueDate ? ` · Due ${sub.dueDate}` : ''}`;
        info.append(title, meta);

        const actions = document.createElement('div');
        actions.className = 'da-history-item__actions';

        const stSel = document.createElement('select');
        stSel.className = 'hud-select hud-select--compact';
        for (const st of Object.values(OBJECTIVE_TRACKING_STATUSES)) {
          const opt = document.createElement('option');
          opt.value = st;
          opt.textContent = st;
          opt.selected = st === sub.status;
          stSel.appendChild(opt);
        }
        stSel.addEventListener('change', (e) => void this.objectiveEngine.updateSubObjective(sel.id, sub.id, { status: e.target.value }));

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        upBtn.textContent = '▲';
        upBtn.disabled = idx === 0;
        upBtn.addEventListener('click', () => void this.objectiveEngine.reorderSubObjective(sel.id, sub.id, 'up'));

        const dnBtn = document.createElement('button');
        dnBtn.type = 'button';
        dnBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        dnBtn.textContent = '▼';
        dnBtn.disabled = idx === subs.length - 1;
        dnBtn.addEventListener('click', () => void this.objectiveEngine.reorderSubObjective(sel.id, sub.id, 'down'));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', () => void this.objectiveEngine.deleteSubObjective(sel.id, sub.id));

        actions.append(stSel, upBtn, dnBtn, delBtn);
        li.append(info, actions);
        this._els.subList.appendChild(li);
      });
    }

    // Checklist Manager
    const chks = sel.checklist || [];
    const chkStats = computeChecklistStats(chks);
    if (this._els.chkSummary) {
      this._els.chkSummary.textContent = `${chkStats.completed}/${chkStats.total} done · ${chkStats.remaining} remaining (${chkStats.pct}%)`;
    }
    if (this._els.chkList) {
      this._els.chkList.replaceChildren();
      this._els.chkList.hidden = chks.length === 0;
      if (this._els.chkEmpty) this._els.chkEmpty.hidden = chks.length > 0;
      chks.forEach((item, idx) => {
        const li = document.createElement('li');
        li.className = 'da-history-item obj-chk-row';

        const label = document.createElement('label');
        label.className = 'obj-chk-label';
        const box = document.createElement('input');
        box.type = 'checkbox';
        box.checked = Boolean(item.completed);
        box.addEventListener('change', (e) => void this.objectiveEngine.updateChecklistItem(sel.id, item.id, { completed: e.target.checked }));
        const span = document.createElement('span');
        span.textContent = item.text;
        if (item.completed) span.className = 'obj-chk-done';
        label.append(box, span);

        const actions = document.createElement('div');
        actions.className = 'da-history-item__actions';

        const upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        upBtn.textContent = '▲';
        upBtn.disabled = idx === 0;
        upBtn.addEventListener('click', () => void this.objectiveEngine.reorderChecklistItem(sel.id, item.id, 'up'));

        const dnBtn = document.createElement('button');
        dnBtn.type = 'button';
        dnBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        dnBtn.textContent = '▼';
        dnBtn.disabled = idx === chks.length - 1;
        dnBtn.addEventListener('click', () => void this.objectiveEngine.reorderChecklistItem(sel.id, item.id, 'down'));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        delBtn.textContent = '✕';
        delBtn.addEventListener('click', () => void this.objectiveEngine.deleteChecklistItem(sel.id, item.id));

        actions.append(upBtn, dnBtn, delBtn);
        li.append(label, actions);
        this._els.chkList.appendChild(li);
      });
    }

    // Dependencies Visualizer & Selector
    if (this._els.depEnforceCheck) this._els.depEnforceCheck.checked = Boolean(sel.enforceDependencies);
    if (this._els.depSelect) {
      this._els.depSelect.replaceChildren();
      const candidates = allObjs.filter((o) => o.id !== sel.id && !(sel.dependencies || []).includes(o.id));
      const placeholder = document.createElement('option');
      placeholder.value = '';
      placeholder.textContent = candidates.length > 0 ? 'Select prerequisite objective…' : 'No other objectives available';
      this._els.depSelect.appendChild(placeholder);
      for (const c of candidates) {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.textContent = `${c.name} (${c.status})`;
        this._els.depSelect.appendChild(opt);
      }
    }
    if (this._els.depStatusBanner) {
      this._els.depStatusBanner.textContent =
        depState.totalPrerequisites === 0
          ? 'No prerequisite dependencies configured.'
          : depState.isBlocked
            ? `Blocked: ${depState.completedPrerequisites}/${depState.totalPrerequisites} prerequisite(s) completed.`
            : `All ${depState.totalPrerequisites} prerequisite(s) satisfied.`;
    }
    if (this._els.depList) {
      this._els.depList.replaceChildren();
      this._els.depList.hidden = depState.prerequisites.length === 0;
      if (this._els.depEmpty) this._els.depEmpty.hidden = depState.prerequisites.length > 0;
      for (const pre of depState.prerequisites) {
        const li = document.createElement('li');
        li.className = 'da-history-item';
        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = `${pre.completed ? '✓' : '⏳'} ${pre.name} → ${sel.name}`;
        const meta = document.createElement('span');
        meta.textContent = `Prerequisite status: ${pre.status}`;
        info.append(title, meta);

        const rmBtn = document.createElement('button');
        rmBtn.type = 'button';
        rmBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        rmBtn.textContent = 'Remove';
        rmBtn.addEventListener('click', () => void this.objectiveEngine.removeDependency(sel.id, pre.id));

        li.append(info, rmBtn);
        this._els.depList.appendChild(li);
      }
    }
  }

  _renderTimeline() {
    const list = this._els.otlList;
    if (!list) return;
    const entries = this.objectiveEngine.getTimeline(this._timelineQuery);
    list.replaceChildren();
    list.hidden = entries.length === 0;
    if (this._els.otlEmpty) this._els.otlEmpty.hidden = entries.length > 0;

    for (const e of entries.slice(0, 50)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = `[${e.category}] ${e.objectiveName}`;
      const meta = document.createElement('span');
      meta.textContent = `${e.summary} · ${formatTime(e.timestamp)}`;
      info.append(title, meta);
      li.appendChild(info);
      list.appendChild(li);
    }
  }

  _beginEdit(objectiveId) {
    const obj = this.objectiveEngine.getObjective(objectiveId);
    if (!obj) return;
    this._editingObjectiveId = obj.id;
    this._showFormError('');

    if (this._els.formHeading) this._els.formHeading.textContent = `Edit Objective (${obj.id})`;
    if (this._els.formBadge) this._els.formBadge.textContent = 'EDIT MODE';
    if (this._els.btnSave) { this._els.btnSave.textContent = 'Save Objective'; this._els.btnSave.disabled = false; }
    if (this._els.btnCancelEdit) this._els.btnCancelEdit.hidden = false;

    if (this._els.selectMission) this._els.selectMission.value = obj.missionId;
    if (this._els.inputName) this._els.inputName.value = obj.name || '';
    if (this._els.selectCategory) this._els.selectCategory.value = obj.category || DEFAULT_OBJECTIVE_CATEGORIES[0];
    if (this._els.selectPriority) this._els.selectPriority.value = obj.priority || MISSION_PRIORITIES.NORMAL;
    if (this._els.selectStatus) this._els.selectStatus.value = obj.status || OBJECTIVE_TRACKING_STATUSES.NOT_STARTED;
    if (this._els.inputStartDate) this._els.inputStartDate.value = obj.startDate || '';
    if (this._els.inputDueDate) this._els.inputDueDate.value = obj.dueDate || '';
    if (this._els.selectProgressMode) this._els.selectProgressMode.value = obj.progressPolicy?.mode || PROGRESS_CALC_MODES.AUTOMATIC;
    if (this._els.inputTags) this._els.inputTags.value = (obj.tags || []).join(', ');
    if (this._els.inputDesc) this._els.inputDesc.value = obj.description || '';
    if (this._els.inputNotes) this._els.inputNotes.value = obj.notes || '';

    this._els.formHeading?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  _resetForm() {
    this._editingObjectiveId = null;
    this._showFormError('');
    if (this._els.formHeading) this._els.formHeading.textContent = 'Create Objective';
    if (this._els.formBadge) this._els.formBadge.textContent = 'NEW OBJECTIVE';
    if (this._els.btnSave) this._els.btnSave.textContent = 'Create Objective';
    if (this._els.btnCancelEdit) this._els.btnCancelEdit.hidden = true;

    if (this._els.inputName) this._els.inputName.value = '';
    if (this._els.selectCategory) this._els.selectCategory.value = 'General';
    if (this._els.selectPriority) this._els.selectPriority.value = MISSION_PRIORITIES.NORMAL;
    if (this._els.selectStatus) this._els.selectStatus.value = OBJECTIVE_TRACKING_STATUSES.NOT_STARTED;
    if (this._els.inputStartDate) this._els.inputStartDate.value = '';
    if (this._els.inputDueDate) this._els.inputDueDate.value = '';
    if (this._els.selectProgressMode) this._els.selectProgressMode.value = PROGRESS_CALC_MODES.AUTOMATIC;
    if (this._els.inputTags) this._els.inputTags.value = '';
    if (this._els.inputDesc) this._els.inputDesc.value = '';
    if (this._els.inputNotes) this._els.inputNotes.value = '';
  }

  _confirmDelete(objectiveId) {
    const obj = this.objectiveEngine.getObjective(objectiveId);
    if (!obj) return;
    const run = async () => {
      if (this._editingObjectiveId === objectiveId) this._resetForm();
      await this.objectiveEngine.deleteObjective(objectiveId);
      this.eventManager.emit('ui:toast', { message: `Deleted objective "${obj.name}".`, variant: 'warn' });
    };
    if (typeof this.onConfirmAction === 'function') {
      this.onConfirmAction({
        title: 'Delete Objective?',
        message: `Permanently delete "${obj.name}" along with its sub-objectives and checklist items?`,
        confirmLabel: 'Delete Objective',
        onConfirm: () => void run(),
      });
    } else {
      void run();
    }
  }

  _showFormError(msg) {
    if (!this._els.formError) return;
    this._els.formError.hidden = !msg;
    this._els.formError.textContent = msg || '';
  }

  _showDetailError(msg) {
    if (!this._els.detailError) return;
    this._els.detailError.hidden = !msg;
    this._els.detailError.textContent = msg || '';
  }

  _loadViewPrefs() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.OBJECTIVE_VIEW_PREFS, null);
    if (saved && typeof saved.sortBy === 'string') this._query.sortBy = saved.sortBy;
  }

  _saveViewPrefs() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.OBJECTIVE_VIEW_PREFS, { sortBy: this._query.sortBy });
    } catch {
      // Non-fatal
    }
  }

  destroy() {
    for (const off of this._unbinds) off();
    this._unbinds = [];
  }
}
