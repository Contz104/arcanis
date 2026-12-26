/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Information Management View (Phase 05 — Milestone 01)
 *
 * Dedicated Phase 05 Mission Assistance workspace providing:
 * 1. Real-data Mission Dashboard (KPIs, Upcoming Deadlines, Recently Updated, High-Priority).
 * 2. Create / Edit Mission Form with custom categories & inline validation.
 * 3. Search, Category/Priority/Status Filters, and Date/Priority/Updated Sorting.
 * 4. Mission Detail Panel with valid status transitions, Timeline, Notes,
 *    Objectives Preview (Milestone 02 hook), Progress Overview & Information Sharing link.
 *
 * Strictly uses safe DOM creation with textContent (zero innerHTML on user data).
 */

import {
  DEFAULT_MISSION_CATEGORIES,
  MISSION_PRIORITIES,
  MISSION_SORT_OPTIONS,
  MISSION_STATUSES,
  MISSION_STATUS_TRANSITIONS,
  PACKAGE_TYPES,
  STORAGE_KEYS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'MissionsView',
  milestone: 'Phase 05 — Milestone 01',
  implemented: true,
});

function formatDateTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString([], {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function priorityClass(priority) {
  switch (String(priority || '').toLowerCase()) {
    case 'critical':
      return 'prio-badge prio-badge--critical';
    case 'high':
      return 'prio-badge prio-badge--high';
    case 'low':
      return 'prio-badge prio-badge--low';
    default:
      return 'prio-badge prio-badge--normal';
  }
}

function statusClass(status) {
  switch (status) {
    case MISSION_STATUSES.ACTIVE:
      return 'hud-status hud-status--ready';
    case MISSION_STATUSES.COMPLETED:
      return 'hud-status hud-status--cyan';
    case MISSION_STATUSES.PAUSED:
      return 'hud-status hud-status--warn';
    case MISSION_STATUSES.CANCELLED:
      return 'hud-status hud-status--error';
    default:
      return 'hud-status hud-status--muted';
  }
}

export class MissionsView {
  /**
   * @param {{
   *   missionEngine: import('../missions/mission-info-engine.js').MissionInformationEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   infoSharingManager?: import('../communication/info-sharing-manager.js').InformationSharingManager | null,
   *   onNavigate?: (mode: string) => void,
   *   onConfirmAction?: (cfg: { title: string, message: string, confirmLabel?: string, onConfirm: () => void }) => void,
   * }} deps
   */
  constructor({
    missionEngine,
    stateManager,
    eventManager,
    storageService = null,
    infoSharingManager = null,
    onNavigate = null,
    onSelectObjective = null,
    onConfirmAction = null,
  }) {
    this.missionEngine = missionEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.infoSharingManager = infoSharingManager;
    this.onNavigate = onNavigate;
    this.onSelectObjective = onSelectObjective;
    this.onConfirmAction = onConfirmAction;

    this._els = {};
    this._unbinds = [];
    this._editingMissionId = null;
    this._query = {
      search: '',
      category: 'all',
      priority: 'all',
      status: 'all',
      sortBy: MISSION_SORT_OPTIONS.RECENTLY_UPDATED,
    };
  }

  init() {
    if (typeof document === 'undefined') return;

    this._loadViewPrefs();

    const $ = (id) => document.getElementById(id);
    this._els = {
      errorBanner: $('m5-error-banner'),
      loadingBanner: $('m5-loading-banner'),

      // Dashboard KPIs
      kpiTotal: $('m5-kpi-total'),
      kpiActive: $('m5-kpi-active'),
      kpiCompleted: $('m5-kpi-completed'),
      kpiPaused: $('m5-kpi-paused'),
      kpiCancelled: $('m5-kpi-cancelled'),
      kpiUpcoming: $('m5-kpi-upcoming'),
      kpiHighPrio: $('m5-kpi-high-prio'),
      kpiDraft: $('m5-kpi-draft'),

      // Dashboard Highlights
      upcomingList: $('m5-upcoming-list'),
      upcomingEmpty: $('m5-upcoming-empty'),
      recentList: $('m5-recent-list'),
      recentEmpty: $('m5-recent-empty'),
      highPrioList: $('m5-highprio-list'),
      highPrioEmpty: $('m5-highprio-empty'),

      // Form
      formHeading: $('m5-form-heading'),
      formBadge: $('m5-form-badge'),
      formError: $('m5-form-error'),
      inputName: $('m5-input-name'),
      selectCategory: $('m5-select-category'),
      selectPriority: $('m5-select-priority'),
      selectStatus: $('m5-select-status'),
      inputStartDate: $('m5-input-start-date'),
      inputDueDate: $('m5-input-due-date'),
      inputLocation: $('m5-input-location'),
      inputTags: $('m5-input-tags'),
      inputDesc: $('m5-input-desc'),
      inputNotes: $('m5-input-notes'),
      btnSave: $('btn-m5-save'),
      btnCancelEdit: $('btn-m5-cancel-edit'),
      btnResetForm: $('btn-m5-reset-form'),
      inputCustomCat: $('m5-input-custom-cat'),
      btnAddCat: $('btn-m5-add-cat'),
      customCatsList: $('m5-custom-cats-list'),

      // Directory
      searchInput: $('m5-search-input'),
      filterCategory: $('m5-filter-category'),
      filterPriority: $('m5-filter-priority'),
      filterStatus: $('m5-filter-status'),
      sortSelect: $('m5-sort-select'),
      btnClearFilters: $('btn-m5-clear-filters'),
      resultsCount: $('m5-results-count'),
      directoryList: $('m5-directory-list'),
      directoryEmpty: $('m5-directory-empty'),

      // Detail Panel
      detailSection: $('m5-detail-section'),
      detailEmpty: $('m5-detail-empty'),
      detailBody: $('m5-detail-body'),
      detailTitle: $('m5-detail-title'),
      detailStatusBadge: $('m5-detail-status-badge'),
      detailPrioBadge: $('m5-detail-prio-badge'),
      detailCatBadge: $('m5-detail-cat-badge'),
      detailError: $('m5-detail-error'),
      detailId: $('m5-detail-id'),
      detailCreated: $('m5-detail-created'),
      detailUpdated: $('m5-detail-updated'),
      detailStart: $('m5-detail-start'),
      detailDue: $('m5-detail-due'),
      detailLocation: $('m5-detail-location'),
      detailTags: $('m5-detail-tags'),
      detailDesc: $('m5-detail-desc'),
      detailNotes: $('m5-detail-notes'),
      detailStatusSelect: $('m5-detail-status-select'),
      btnDetailEdit: $('btn-m5-detail-edit'),
      btnDetailDuplicate: $('btn-m5-detail-duplicate'),
      btnDetailShare: $('btn-m5-detail-share'),
      btnDetailDelete: $('btn-m5-detail-delete'),
      detailProgressFill: $('m5-detail-progress-fill'),
      detailProgressLabel: $('m5-detail-progress-label'),
      detailObjList: $('m5-detail-obj-list'),
      detailObjEmpty: $('m5-detail-obj-empty'),
      detailTimelineList: $('m5-detail-timeline-list'),
      detailTimelineEmpty: $('m5-detail-timeline-empty'),
    };

    if (this._els.sortSelect) this._els.sortSelect.value = this._query.sortBy;

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._unbinds.push(() => el.removeEventListener(evt, fn));
    };

    // Save (Create or Edit)
    on(this._els.btnSave, 'click', async () => {
      this._showFormError('');
      const payload = {
        name: this._els.inputName?.value || '',
        category: this._els.selectCategory?.value || 'Personal',
        priority: this._els.selectPriority?.value || MISSION_PRIORITIES.NORMAL,
        status: this._els.selectStatus?.value || MISSION_STATUSES.ACTIVE,
        startDate: this._els.inputStartDate?.value || '',
        dueDate: this._els.inputDueDate?.value || '',
        location: this._els.inputLocation?.value || '',
        tags: this._els.inputTags?.value || '',
        description: this._els.inputDesc?.value || '',
        notes: this._els.inputNotes?.value || '',
      };

      const res = this._editingMissionId
        ? await this.missionEngine.updateMission(this._editingMissionId, payload)
        : await this.missionEngine.createMission(payload);

      if (!res.ok) {
        this._showFormError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }

      const wasEdit = Boolean(this._editingMissionId);
      this._resetForm();
      this.eventManager.emit('ui:toast', {
        message: wasEdit ? `Mission "${res.mission.name}" updated.` : `Mission "${res.mission.name}" created.`,
        variant: 'cyan',
      });
    });

    on(this._els.btnCancelEdit, 'click', () => this._resetForm());
    on(this._els.btnResetForm, 'click', () => this._resetForm());

    // Add custom category
    on(this._els.btnAddCat, 'click', () => {
      const val = this._els.inputCustomCat?.value || '';
      const res = this.missionEngine.addCustomCategory(val);
      if (!res.ok) {
        this._showFormError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' });
        return;
      }
      this._showFormError('');
      if (this._els.inputCustomCat) this._els.inputCustomCat.value = '';
      if (this._els.selectCategory) this._els.selectCategory.value = res.category;
      this.eventManager.emit('ui:toast', { message: `Added category "${res.category}".`, variant: 'cyan' });
    });

    // Directory search / filter / sort
    on(this._els.searchInput, 'input', (e) => {
      this._query.search = e.target.value;
      this._renderDirectory(this.stateManager.getSlice('missions'));
    });
    on(this._els.filterCategory, 'change', (e) => {
      this._query.category = e.target.value;
      this._renderDirectory(this.stateManager.getSlice('missions'));
    });
    on(this._els.filterPriority, 'change', (e) => {
      this._query.priority = e.target.value;
      this._renderDirectory(this.stateManager.getSlice('missions'));
    });
    on(this._els.filterStatus, 'change', (e) => {
      this._query.status = e.target.value;
      this._renderDirectory(this.stateManager.getSlice('missions'));
    });
    on(this._els.sortSelect, 'change', (e) => {
      this._query.sortBy = e.target.value;
      this._saveViewPrefs();
      this._renderDirectory(this.stateManager.getSlice('missions'));
    });
    on(this._els.btnClearFilters, 'click', () => {
      this._query = {
        search: '',
        category: 'all',
        priority: 'all',
        status: 'all',
        sortBy: MISSION_SORT_OPTIONS.RECENTLY_UPDATED,
      };
      if (this._els.searchInput) this._els.searchInput.value = '';
      if (this._els.filterCategory) this._els.filterCategory.value = 'all';
      if (this._els.filterPriority) this._els.filterPriority.value = 'all';
      if (this._els.filterStatus) this._els.filterStatus.value = 'all';
      if (this._els.sortSelect) this._els.sortSelect.value = this._query.sortBy;
      this._saveViewPrefs();
      this._renderDirectory(this.stateManager.getSlice('missions'));
    });

    // Detail actions
    on(this._els.detailStatusSelect, 'change', async (e) => {
      this._showDetailError('');
      const selectedId = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (!selectedId) return;
      const res = await this.missionEngine.updateMission(selectedId, { status: e.target.value });
      if (!res.ok) {
        this._showDetailError(res.error);
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        this._renderDetail(this.stateManager.getSlice('missions'));
      }
    });

    on(this._els.btnDetailEdit, 'click', () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (id) this._beginEdit(id);
    });

    on(this._els.btnDetailDuplicate, 'click', async () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (!id) return;
      const res = await this.missionEngine.duplicateMission(id);
      if (res.ok) {
        this.eventManager.emit('ui:toast', { message: `Duplicated as "${res.mission.name}".`, variant: 'cyan' });
      }
    });

    on(this._els.btnDetailShare, 'click', async () => {
      if (!this.infoSharingManager) return;
      const res = await this.infoSharingManager.createFromAppSource(PACKAGE_TYPES.MISSION_INFO);
      if (!res.ok) {
        this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' });
        return;
      }
      this.eventManager.emit('ui:toast', {
        message: `Packaged "${res.package.packageName}" for Information Sharing.`,
        variant: 'cyan',
      });
      if (typeof this.onNavigate === 'function') {
        this.onNavigate('communication');
      }
    });

    on(this._els.btnDetailDelete, 'click', () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (id) this._confirmDelete(id);
    });
  }

  render(state) {
    if (typeof document === 'undefined' || !this._els.kpiTotal) return;
    const m = state.missions;
    if (!m) return;

    if (this._els.loadingBanner) this._els.loadingBanner.hidden = !m.loading;
    if (this._els.errorBanner) {
      this._els.errorBanner.hidden = !m.lastError;
      if (m.lastError) this._els.errorBanner.textContent = m.lastError;
    }

    this._renderDashboard(m);
    this._renderCategorySelectors(m);
    this._renderDirectory(m);
    this._renderDetail(m);
  }

  _renderDashboard(m) {
    const s = m.stats || {};
    if (this._els.kpiTotal) this._els.kpiTotal.textContent = String(s.total || 0);
    if (this._els.kpiActive) this._els.kpiActive.textContent = String(s.active || 0);
    if (this._els.kpiCompleted) this._els.kpiCompleted.textContent = String(s.completed || 0);
    if (this._els.kpiPaused) this._els.kpiPaused.textContent = String(s.paused || 0);
    if (this._els.kpiCancelled) this._els.kpiCancelled.textContent = String(s.cancelled || 0);
    if (this._els.kpiUpcoming) this._els.kpiUpcoming.textContent = String(s.upcomingDeadlinesCount || 0);
    if (this._els.kpiHighPrio) this._els.kpiHighPrio.textContent = String(s.highPriorityCount || 0);
    if (this._els.kpiDraft) this._els.kpiDraft.textContent = String(s.draft || 0);

    this._renderCompactMissionList(
      this._els.upcomingList,
      this._els.upcomingEmpty,
      s.upcomingDeadlines || [],
      (rec) => `Due ${rec.dueDate} · ${rec.status} · ${rec.priority}`
    );
    this._renderCompactMissionList(
      this._els.recentList,
      this._els.recentEmpty,
      s.recentlyUpdated || [],
      (rec) => `${rec.status} · ${rec.category} · Updated ${formatDateTime(rec.updatedAt)}`
    );
    this._renderCompactMissionList(
      this._els.highPrioList,
      this._els.highPrioEmpty,
      s.highPriorityMissions || [],
      (rec) => `${rec.priority} · ${rec.status}${rec.dueDate ? ` · Due ${rec.dueDate}` : ''}`
    );
  }

  _renderCompactMissionList(listEl, emptyEl, items, metaFn) {
    if (!listEl) return;
    listEl.replaceChildren();
    listEl.hidden = items.length === 0;
    if (emptyEl) emptyEl.hidden = items.length > 0;

    for (const rec of items) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const strong = document.createElement('strong');
      strong.textContent = rec.name;
      const meta = document.createElement('span');
      meta.textContent = metaFn(rec);
      info.append(strong, meta);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      btn.textContent = 'View';
      btn.addEventListener('click', () => {
        this.missionEngine.selectMission(rec.id);
        this._els.detailSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      });

      li.append(info, btn);
      listEl.appendChild(li);
    }
  }

  _renderCategorySelectors(m) {
    const categories = Array.isArray(m.categories) && m.categories.length > 0
      ? m.categories
      : [...DEFAULT_MISSION_CATEGORIES];

    if (this._els.selectCategory) {
      const current = this._els.selectCategory.value || 'Personal';
      this._els.selectCategory.replaceChildren();
      for (const cat of categories) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        this._els.selectCategory.appendChild(opt);
      }
      this._els.selectCategory.value = categories.includes(current) ? current : categories[0];
    }

    if (this._els.filterCategory) {
      const prev = this._query.category;
      this._els.filterCategory.replaceChildren();
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = 'All Categories';
      this._els.filterCategory.appendChild(allOpt);
      for (const cat of categories) {
        const opt = document.createElement('option');
        opt.value = cat;
        opt.textContent = cat;
        this._els.filterCategory.appendChild(opt);
      }
      this._els.filterCategory.value = prev === 'all' || categories.includes(prev) ? prev : 'all';
    }

    if (this._els.customCatsList) {
      const custom = m.customCategories || [];
      this._els.customCatsList.replaceChildren();
      this._els.customCatsList.hidden = custom.length === 0;
      for (const cat of custom) {
        const chip = document.createElement('span');
        chip.className = 'm5-tag-chip';
        const label = document.createElement('span');
        label.textContent = cat;
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'm5-tag-chip__remove';
        rm.setAttribute('aria-label', `Remove custom category ${cat}`);
        rm.textContent = '✕';
        rm.addEventListener('click', () => this.missionEngine.removeCustomCategory(cat));
        chip.append(label, rm);
        this._els.customCatsList.appendChild(chip);
      }
    }
  }

  _renderDirectory(m) {
    const list = this._els.directoryList;
    if (!list) return;

    const results = this.missionEngine.queryMissions(this._query);
    if (this._els.resultsCount) {
      this._els.resultsCount.textContent = `${results.length} of ${(m.records || []).length} mission(s)`;
    }

    list.replaceChildren();
    list.hidden = results.length === 0;
    if (this._els.directoryEmpty) this._els.directoryEmpty.hidden = results.length > 0;

    for (const rec of results) {
      const li = document.createElement('li');
      li.className = `da-history-item m5-mission-card${rec.id === m.selectedMissionId ? ' msn-item--selected' : ''}`;

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const head = document.createElement('div');
      head.className = 'notif-card__head';
      const prio = document.createElement('span');
      prio.className = priorityClass(rec.priority);
      prio.textContent = rec.priority;
      const title = document.createElement('strong');
      title.textContent = rec.name;
      head.append(prio, title);

      const meta = document.createElement('span');
      const dueTxt = rec.dueDate ? ` · Due ${rec.dueDate}` : '';
      const locTxt = rec.location ? ` · ${rec.location}` : '';
      meta.textContent = `${rec.status} · ${rec.category}${dueTxt}${locTxt} · Progress ${rec.progress?.progressPct ?? 0}%`;

      info.append(head, meta);

      if (rec.tags && rec.tags.length > 0) {
        const tagRow = document.createElement('div');
        tagRow.className = 'm5-tag-row';
        for (const t of rec.tags.slice(0, 5)) {
          const chip = document.createElement('span');
          chip.className = 'm5-tag-chip';
          chip.textContent = `#${t}`;
          tagRow.appendChild(chip);
        }
        info.appendChild(tagRow);
      }

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const viewBtn = document.createElement('button');
      viewBtn.type = 'button';
      viewBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      viewBtn.textContent = rec.id === m.selectedMissionId ? 'Viewing' : 'Details';
      viewBtn.addEventListener('click', () => {
        this.missionEngine.selectMission(rec.id);
        this._els.detailSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      editBtn.textContent = 'Edit';
      editBtn.addEventListener('click', () => this._beginEdit(rec.id));

      const dupBtn = document.createElement('button');
      dupBtn.type = 'button';
      dupBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      dupBtn.textContent = 'Duplicate';
      dupBtn.addEventListener('click', async () => {
        const res = await this.missionEngine.duplicateMission(rec.id);
        if (res.ok) {
          this.eventManager.emit('ui:toast', { message: `Duplicated as "${res.mission.name}".`, variant: 'cyan' });
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => this._confirmDelete(rec.id));

      actions.append(viewBtn, editBtn, dupBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _renderDetail(m) {
    const selected = (m.records || []).find((r) => r.id === m.selectedMissionId) || null;
    if (this._els.detailEmpty) this._els.detailEmpty.hidden = Boolean(selected);
    if (this._els.detailBody) this._els.detailBody.hidden = !selected;
    if (!selected) return;

    if (this._els.detailTitle) this._els.detailTitle.textContent = selected.name;
    if (this._els.detailStatusBadge) {
      this._els.detailStatusBadge.textContent = selected.status.toUpperCase();
      this._els.detailStatusBadge.className = statusClass(selected.status);
    }
    if (this._els.detailPrioBadge) {
      this._els.detailPrioBadge.textContent = selected.priority;
      this._els.detailPrioBadge.className = priorityClass(selected.priority);
    }
    if (this._els.detailCatBadge) this._els.detailCatBadge.textContent = selected.category;

    if (this._els.detailId) this._els.detailId.textContent = selected.id;
    if (this._els.detailCreated) this._els.detailCreated.textContent = formatDateTime(selected.createdAt);
    if (this._els.detailUpdated) this._els.detailUpdated.textContent = formatDateTime(selected.updatedAt);
    if (this._els.detailStart) this._els.detailStart.textContent = selected.startDate || 'Not set';
    if (this._els.detailDue) this._els.detailDue.textContent = selected.dueDate || 'Not set';
    if (this._els.detailLocation) this._els.detailLocation.textContent = selected.location || 'Not specified';
    if (this._els.detailDesc) this._els.detailDesc.textContent = selected.description || 'No mission description provided.';
    if (this._els.detailNotes) this._els.detailNotes.textContent = selected.notes || 'No mission notes recorded.';

    if (this._els.detailTags) {
      this._els.detailTags.replaceChildren();
      const tags = selected.tags || [];
      if (tags.length === 0) {
        const none = document.createElement('span');
        none.className = 'camera-privacy-note';
        none.textContent = 'No tags';
        this._els.detailTags.appendChild(none);
      } else {
        for (const t of tags) {
          const chip = document.createElement('span');
          chip.className = 'm5-tag-chip';
          chip.textContent = `#${t}`;
          this._els.detailTags.appendChild(chip);
        }
      }
    }

    // Status dropdown showing current status + allowed transitions clearly
    if (this._els.detailStatusSelect) {
      const allowed = new Set([selected.status, ...(MISSION_STATUS_TRANSITIONS[selected.status] || [])]);
      this._els.detailStatusSelect.replaceChildren();
      for (const st of Object.values(MISSION_STATUSES)) {
        const opt = document.createElement('option');
        opt.value = st;
        opt.textContent = allowed.has(st) ? st : `${st} (Requires valid transition)`;
        opt.selected = st === selected.status;
        this._els.detailStatusSelect.appendChild(opt);
      }
    }

    // Progress Overview & Tracked Objectives Integration (Milestone 02)
    const pct = selected.progress?.progressPct ?? 0;
    const totalObj = selected.progress?.totalObjectives ?? 0;
    const doneObj = selected.progress?.completedObjectives ?? 0;
    const remObj = selected.progress?.remainingObjectives ?? Math.max(0, totalObj - doneObj);
    const blockedObj = selected.progress?.blockedObjectives ?? 0;

    if (this._els.detailProgressFill) this._els.detailProgressFill.style.width = `${pct}%`;
    if (this._els.detailProgressLabel) {
      this._els.detailProgressLabel.textContent =
        totalObj > 0
          ? `${pct}% overall · ${doneObj}/${totalObj} completed · ${remObj} remaining${blockedObj > 0 ? ` · ${blockedObj} blocked` : ''}`
          : '0% · No objectives associated with this mission yet. Create objectives below.';
    }

    if (this._els.detailObjList) {
      const objs = selected.objectives || [];
      this._els.detailObjList.replaceChildren();
      this._els.detailObjList.hidden = objs.length === 0;
      if (this._els.detailObjEmpty) this._els.detailObjEmpty.hidden = objs.length > 0;
      for (const obj of objs) {
        const li = document.createElement('li');
        li.className = 'da-history-item';
        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = `${obj.title}${obj.isBlocked ? ' [BLOCKED]' : ''}`;
        const meta = document.createElement('span');
        const pTxt = typeof obj.progressPct === 'number' ? ` · ${obj.progressPct}%` : '';
        meta.textContent = `${obj.status}${pTxt}${obj.dueDate ? ` · Due ${obj.dueDate}` : ''}`;
        info.append(title, meta);

        li.appendChild(info);
        if (typeof this.onSelectObjective === 'function') {
          const openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
          openBtn.textContent = 'Track';
          openBtn.addEventListener('click', () => this.onSelectObjective(obj.id));
          li.appendChild(openBtn);
        }
        this._els.detailObjList.appendChild(li);
      }
    }

    // Mission Timeline scoped to selected mission
    if (this._els.detailTimelineList) {
      const entries = this.missionEngine.getTimeline({ missionId: selected.id });
      this._els.detailTimelineList.replaceChildren();
      this._els.detailTimelineList.hidden = entries.length === 0;
      if (this._els.detailTimelineEmpty) this._els.detailTimelineEmpty.hidden = entries.length > 0;
      for (const entry of entries.slice(0, 20)) {
        const li = document.createElement('li');
        li.className = 'da-history-item';
        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = entry.category;
        const meta = document.createElement('span');
        meta.textContent = `${entry.summary} · ${formatDateTime(entry.timestamp)}`;
        info.append(title, meta);
        li.appendChild(info);
        this._els.detailTimelineList.appendChild(li);
      }
    }
  }

  _beginEdit(missionId) {
    const rec = this.missionEngine.getMission(missionId);
    if (!rec) return;
    this._editingMissionId = rec.id;
    this._showFormError('');

    if (this._els.formHeading) this._els.formHeading.textContent = `Edit Mission (${rec.id})`;
    if (this._els.formBadge) this._els.formBadge.textContent = 'EDIT MODE';
    if (this._els.btnSave) this._els.btnSave.textContent = 'Save Changes';
    if (this._els.btnCancelEdit) this._els.btnCancelEdit.hidden = false;

    if (this._els.inputName) this._els.inputName.value = rec.name || '';
    if (this._els.selectCategory) this._els.selectCategory.value = rec.category || 'Personal';
    if (this._els.selectPriority) this._els.selectPriority.value = rec.priority || MISSION_PRIORITIES.NORMAL;
    if (this._els.selectStatus) this._els.selectStatus.value = rec.status || MISSION_STATUSES.ACTIVE;
    if (this._els.inputStartDate) this._els.inputStartDate.value = rec.startDate || '';
    if (this._els.inputDueDate) this._els.inputDueDate.value = rec.dueDate || '';
    if (this._els.inputLocation) this._els.inputLocation.value = rec.location || '';
    if (this._els.inputTags) this._els.inputTags.value = (rec.tags || []).join(', ');
    if (this._els.inputDesc) this._els.inputDesc.value = rec.description || '';
    if (this._els.inputNotes) this._els.inputNotes.value = rec.notes || '';

    this._els.formHeading?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  }

  _resetForm() {
    this._editingMissionId = null;
    this._showFormError('');

    if (this._els.formHeading) this._els.formHeading.textContent = 'Create New Mission';
    if (this._els.formBadge) this._els.formBadge.textContent = 'NEW RECORD';
    if (this._els.btnSave) this._els.btnSave.textContent = 'Create Mission';
    if (this._els.btnCancelEdit) this._els.btnCancelEdit.hidden = true;

    if (this._els.inputName) this._els.inputName.value = '';
    if (this._els.selectCategory) this._els.selectCategory.value = 'Personal';
    if (this._els.selectPriority) this._els.selectPriority.value = MISSION_PRIORITIES.NORMAL;
    if (this._els.selectStatus) this._els.selectStatus.value = MISSION_STATUSES.ACTIVE;
    if (this._els.inputStartDate) this._els.inputStartDate.value = '';
    if (this._els.inputDueDate) this._els.inputDueDate.value = '';
    if (this._els.inputLocation) this._els.inputLocation.value = '';
    if (this._els.inputTags) this._els.inputTags.value = '';
    if (this._els.inputDesc) this._els.inputDesc.value = '';
    if (this._els.inputNotes) this._els.inputNotes.value = '';
  }

  _confirmDelete(missionId) {
    const rec = this.missionEngine.getMission(missionId);
    if (!rec) return;
    const run = async () => {
      if (this._editingMissionId === missionId) this._resetForm();
      const res = await this.missionEngine.deleteMission(missionId);
      if (res.ok) {
        this.eventManager.emit('ui:toast', { message: `Deleted mission "${rec.name}".`, variant: 'warn' });
      }
    };
    if (typeof this.onConfirmAction === 'function') {
      this.onConfirmAction({
        title: 'Delete Mission?',
        message: `Permanently delete "${rec.name}" (${rec.id}) from local IndexedDB storage? This cannot be undone.`,
        confirmLabel: 'Delete Mission',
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
    const saved = this.storageService.getLocal(STORAGE_KEYS.MISSION_VIEW_PREFS, null);
    if (saved && typeof saved === 'object' && typeof saved.sortBy === 'string') {
      this._query.sortBy = saved.sortBy;
    }
  }

  _saveViewPrefs() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.MISSION_VIEW_PREFS, { sortBy: this._query.sortBy });
    } catch {
      // Non-fatal
    }
  }

  destroy() {
    for (const off of this._unbinds) off();
    this._unbinds = [];
  }
}
