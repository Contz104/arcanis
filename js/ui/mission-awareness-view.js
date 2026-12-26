/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Awareness System View (Phase 05 — Milestone 04)
 *
 * Renders the 5 unified Mission Awareness panels inside ARCANIS's Missions workspace:
 *  1. Unified Mission Awareness Dashboard (Mission/Objective/Location/Agent/Situation overviews + Health Monitor)
 *  2. Location Information & Map Panel (Explicit Geolocation, Manual Pins, Online OSM Embed + Offline Canvas Grid)
 *  3. Non-Biometric Agent Identification & Registry Panel (User Profiles + Phase 04 Agents + Remote Devices)
 *  4. Situation Assessment Engine & History Panel (Generate, Compare, Export JSON, Share with Strip-Sensitive Guard)
 *  5. Unified Mission Activity Timeline (Search, Category, Mission, Date Filters & Clear Confirmation)
 */

import {
  AGENT_PROFILE_STATUSES,
  AGENT_PROFILE_TYPES,
  MISSION_HEALTH_STATES,
} from '../utils/constants.js';
import { buildOsmEmbedUrl, renderOfflineCoordinateGrid } from '../missions/location-engine.js';

export const MODULE_META = Object.freeze({
  name: 'MissionAwarenessView',
  milestone: 'Phase 05 — Milestone 04',
  implemented: true,
});

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString([], { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
}

function downloadJson(fileName, text) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined') return;
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function healthBadgeClass(health) {
  if (health === MISSION_HEALTH_STATES.DELAYED) return 'm5-dl-badge m5-dl-badge--overdue';
  if (health === MISSION_HEALTH_STATES.NEEDS_ATTENTION) return 'm5-dl-badge m5-dl-badge--upcoming';
  if (health === MISSION_HEALTH_STATES.COMPLETED || health === MISSION_HEALTH_STATES.ON_TRACK) return 'm5-dl-badge m5-dl-badge--done';
  return 'm5-dl-badge';
}

export class MissionAwarenessView {
  constructor({ awarenessManager, missionEngine, stateManager, eventManager, onNavigate = null, onConfirmAction = null }) {
    this.awarenessManager = awarenessManager;
    this.missionEngine = missionEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.onNavigate = onNavigate;
    this.onConfirmAction = onConfirmAction;

    this._els = {};
    this._unbinds = [];
    this._editingProfileId = null;
    this._healthFilter = 'all';
    this._healthSort = 'health';
    this._agentFilter = { type: 'all', status: 'all', search: '' };
    this._locSearch = '';
    this._tlFilter = { category: 'all', missionId: 'all', date: '', search: '' };
    this._lastOsmUrl = '';
  }

  init() {
    if (typeof document === 'undefined') return;
    const $ = (id) => document.getElementById(id);

    this._els = {
      // 1. Unified Awareness Dashboard & Health Monitor
      awSection: $('aw-dashboard-section'),
      ovMissionSummary: $('aw-ov-missions'),
      ovObjSummary: $('aw-ov-objectives'),
      ovLocSummary: $('aw-ov-location'),
      ovAgentSummary: $('aw-ov-agents'),
      ovSitSummary: $('aw-ov-situation'),
      healthFilter: $('aw-health-filter'),
      healthSort: $('aw-health-sort'),
      healthList: $('aw-health-list'),
      healthEmpty: $('aw-health-empty'),
      statusHistList: $('aw-status-hist-list'),
      statusHistEmpty: $('aw-status-hist-empty'),
      btnShareStatus: $('btn-aw-share-status'),

      // 2. Location Information & Map
      locSection: $('aw-location-section'),
      locPermBadge: $('aw-loc-perm-badge'),
      locError: $('aw-loc-error'),
      locCoords: $('aw-loc-coords'),
      locAccuracy: $('aw-loc-accuracy'),
      locUpdated: $('aw-loc-updated'),
      btnLocRequest: $('btn-aw-loc-request'),
      btnLocRefresh: $('btn-aw-loc-refresh'),
      btnLocStop: $('btn-aw-loc-stop'),
      chkLocHistory: $('chk-aw-loc-history'),
      btnLocClearHist: $('btn-aw-loc-clear-hist'),
      btnLocClearAll: $('btn-aw-loc-clear-all'),
      btnLocShare: $('btn-aw-loc-share'),
      locMapMode: $('aw-loc-map-mode'),
      locOsmWrap: $('aw-loc-osm-wrap'),
      locOsmFrame: $('aw-loc-osm-frame'),
      locGridCanvas: $('aw-loc-grid-canvas'),
      locManualName: $('aw-loc-manual-name'),
      locManualLat: $('aw-loc-manual-lat'),
      locManualLon: $('aw-loc-manual-lon'),
      locManualNotes: $('aw-loc-manual-notes'),
      btnLocSaveManual: $('btn-aw-loc-save-manual'),
      locSearchInput: $('aw-loc-search'),
      locSavedList: $('aw-loc-saved-list'),
      locSavedEmpty: $('aw-loc-saved-empty'),

      // 3. Non-Biometric Agent Identification & Registry
      agtSection: $('aw-agents-section'),
      agtError: $('aw-agt-error'),
      agtNameInput: $('aw-agt-name'),
      agtTypeSelect: $('aw-agt-type'),
      agtRoleInput: $('aw-agt-role'),
      agtStatusSelect: $('aw-agt-status'),
      agtTagsInput: $('aw-agt-tags'),
      agtDescInput: $('aw-agt-desc'),
      btnAgtSave: $('btn-aw-agt-save'),
      btnAgtCancel: $('btn-aw-agt-cancel'),
      btnAgtShare: $('btn-aw-agt-share'),
      agtFilterType: $('aw-agt-filter-type'),
      agtFilterStatus: $('aw-agt-filter-status'),
      agtFilterSearch: $('aw-agt-filter-search'),
      agtList: $('aw-agt-list'),
      agtEmpty: $('aw-agt-empty'),
      agtActList: $('aw-agt-activity-list'),

      // 4. Situation Assessment
      assmSection: $('aw-assessment-section'),
      assmMissionSelect: $('aw-assm-mission'),
      btnAssmGenerate: $('btn-aw-assm-generate'),
      btnAssmExport: $('btn-aw-assm-export'),
      btnAssmShare: $('btn-aw-assm-share'),
      chkAssmStrip: $('chk-aw-assm-strip'),
      assmEmpty: $('aw-assm-empty'),
      assmBody: $('aw-assm-body'),
      assmHistList: $('aw-assm-hist-list'),
      assmHistEmpty: $('aw-assm-hist-empty'),
      assmCompareA: $('aw-assm-cmp-a'),
      assmCompareB: $('aw-assm-cmp-b'),
      btnAssmCompare: $('btn-aw-assm-compare'),
      assmCompareOut: $('aw-assm-cmp-out'),

      // 5. Unified Mission Activity Timeline
      tlSection: $('aw-timeline-section'),
      tlMissionFilter: $('aw-tl-mission'),
      tlCatFilter: $('aw-tl-category'),
      tlDateFilter: $('aw-tl-date'),
      tlSearchInput: $('aw-tl-search'),
      btnTlShare: $('btn-aw-tl-share'),
      btnTlClear: $('btn-aw-tl-clear'),
      tlList: $('aw-tl-list'),
      tlEmpty: $('aw-tl-empty'),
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

    // Health filters
    on(this._els.healthFilter, 'change', (e) => { this._healthFilter = e.target.value; this._renderHealthMonitor(); });
    on(this._els.healthSort, 'change', (e) => { this._healthSort = e.target.value; this._renderHealthMonitor(); });

    // Location explicit controls
    on(this._els.btnLocRequest, 'click', async () => {
      const res = await this.awarenessManager.locationEngine.requestCurrentLocation();
      if (!res.ok) this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' });
    });
    on(this._els.btnLocRefresh, 'click', async () => {
      const res = await this.awarenessManager.locationEngine.refreshLocation();
      if (!res.ok) this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' });
    });
    on(this._els.btnLocStop, 'click', () => {
      this.awarenessManager.locationEngine.stopLocationUpdates();
      this.eventManager.emit('ui:toast', { message: 'Location updates stopped.', variant: 'cyan' });
    });
    on(this._els.chkLocHistory, 'change', (e) => {
      this.awarenessManager.locationEngine.setHistoryEnabled(e.target.checked);
    });
    on(this._els.btnLocClearHist, 'click', () => this._confirm('Clear Location History?', 'Remove opt-in geolocation history records?', () => void this.awarenessManager.locationEngine.clearLocationHistory()));
    on(this._els.btnLocClearAll, 'click', () => this._confirm('Clear All Locations?', 'Remove all saved pins and location history from IndexedDB?', () => void this.awarenessManager.locationEngine.clearAllLocations()));

    on(this._els.btnLocSaveManual, 'click', async () => {
      this._showErr(this._els.locError, '');
      const res = await this.awarenessManager.locationEngine.addSavedLocation({
        name: this._els.locManualName?.value || '',
        latitude: this._els.locManualLat?.value,
        longitude: this._els.locManualLon?.value,
        notes: this._els.locManualNotes?.value || '',
      });
      if (!res.ok) { this._showErr(this._els.locError, res.error); return; }
      if (this._els.locManualName) this._els.locManualName.value = '';
      if (this._els.locManualLat) this._els.locManualLat.value = '';
      if (this._els.locManualLon) this._els.locManualLon.value = '';
      if (this._els.locManualNotes) this._els.locManualNotes.value = '';
    });
    on(this._els.locSearchInput, 'input', (e) => { this._locSearch = e.target.value; this._renderLocation(this.stateManager.getState()); });
    on(this._els.locMapMode, 'change', () => this._renderLocation(this.stateManager.getState()));

    // Agents
    on(this._els.btnAgtSave, 'click', async () => {
      this._showErr(this._els.agtError, '');
      const payload = {
        name: this._els.agtNameInput?.value || '',
        type: this._els.agtTypeSelect?.value || AGENT_PROFILE_TYPES.CUSTOM_AGENT,
        role: this._els.agtRoleInput?.value || 'General Operator',
        status: this._els.agtStatusSelect?.value || AGENT_PROFILE_STATUSES.UNKNOWN,
        tags: this._els.agtTagsInput?.value || '',
        description: this._els.agtDescInput?.value || '',
      };
      const res = this._editingProfileId
        ? await this.awarenessManager.agentEngine.editProfile(this._editingProfileId, payload)
        : await this.awarenessManager.agentEngine.registerProfile(payload);
      if (!res.ok) { this._showErr(this._els.agtError, res.error); return; }
      this._resetAgentForm();
    });
    on(this._els.btnAgtCancel, 'click', () => this._resetAgentForm());
    on(this._els.agtFilterType, 'change', (e) => { this._agentFilter.type = e.target.value; this._renderAgents(); });
    on(this._els.agtFilterStatus, 'change', (e) => { this._agentFilter.status = e.target.value; this._renderAgents(); });
    on(this._els.agtFilterSearch, 'input', (e) => { this._agentFilter.search = e.target.value; this._renderAgents(); });

    // Situation Assessment
    on(this._els.btnAssmGenerate, 'click', async () => {
      const mid = this._els.assmMissionSelect?.value || 'all';
      const res = await this.awarenessManager.generateAssessment(mid === 'all' ? null : mid);
      if (!res.ok) { this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' }); return; }
      this.eventManager.emit('ui:toast', { message: `Generated Situation Assessment ${res.assessment.id}.`, variant: 'cyan' });
    });
    on(this._els.btnAssmExport, 'click', () => {
      const exp = this.awarenessManager.exportAssessmentJson();
      if (!exp.ok) { this.eventManager.emit('ui:toast', { message: exp.error, variant: 'warn' }); return; }
      downloadJson(exp.fileName, exp.json);
    });
    on(this._els.btnAssmCompare, 'click', () => {
      const a = this._els.assmCompareA?.value;
      const b = this._els.assmCompareB?.value;
      const res = this.awarenessManager.compareAssessmentIds(a, b);
      if (!res.ok) {
        if (this._els.assmCompareOut) this._els.assmCompareOut.textContent = res.error;
        return;
      }
      const c = res.comparison;
      if (this._els.assmCompareOut) {
        this._els.assmCompareOut.textContent =
          `Compare ${c.olderId} → ${c.newerId}: Status ${c.statusChange} | Completed Obj Δ ${c.completedObjectivesDelta >= 0 ? '+' : ''}${c.completedObjectivesDelta} | Overdue Δ ${c.overdueObjectivesDelta >= 0 ? '+' : ''}${c.overdueObjectivesDelta} | Pending Decisions Δ ${c.pendingDecisionsDelta >= 0 ? '+' : ''}${c.pendingDecisionsDelta}`;
      }
    });

    // Explicit-confirmation Information Sharing actions
    const shareWithConfirm = (kind, title, msg, extraOpts = {}) => {
      this._confirm(title, msg, async () => {
        const res = await this.awarenessManager.packageForSharing(kind, extraOpts);
        if (!res.ok) { this.eventManager.emit('ui:toast', { message: res.error, variant: 'warn' }); return; }
        this.eventManager.emit('ui:toast', { message: `Packaged "${res.package.packageName}" for Information Sharing.`, variant: 'cyan' });
        if (typeof this.onNavigate === 'function') this.onNavigate('communication');
      });
    };

    on(this._els.btnShareStatus, 'click', () =>
      shareWithConfirm('mission-status', 'Share Mission Status Report?', 'Stage a Mission Status Report in the Information Sharing Hub? You can still review before transmitting.')
    );
    on(this._els.btnLocShare, 'click', () =>
      shareWithConfirm('location', 'Share Selected Location?', 'Location coordinates are sensitive. Confirm packaging the selected location for Information Sharing?', {
        explicitLocationConsent: true,
        stripSensitive: true,
      })
    );
    on(this._els.btnAgtShare, 'click', () =>
      shareWithConfirm('agent-summary', 'Share Agent Registry Summary?', 'Stage a non-biometric Agent Registry summary in Information Sharing?')
    );
    on(this._els.btnAssmShare, 'click', () => {
      const strip = this._els.chkAssmStrip ? this._els.chkAssmStrip.checked : true;
      shareWithConfirm(
        'situation-assessment',
        'Share Situation Assessment?',
        strip
          ? 'Stage the selected Situation Assessment with private location coordinates stripped?'
          : 'Stage the selected Situation Assessment including location context?',
        { stripSensitive: strip }
      );
    });
    on(this._els.btnTlShare, 'click', () =>
      shareWithConfirm('activity-timeline', 'Share Activity Timeline?', 'Stage recent Mission Activity Timeline entries for Information Sharing?')
    );

    // Unified Timeline filters
    on(this._els.tlMissionFilter, 'change', (e) => { this._tlFilter.missionId = e.target.value; this._renderTimeline(); });
    on(this._els.tlCatFilter, 'change', (e) => { this._tlFilter.category = e.target.value; this._renderTimeline(); });
    on(this._els.tlDateFilter, 'change', (e) => { this._tlFilter.date = e.target.value; this._renderTimeline(); });
    on(this._els.tlSearchInput, 'input', (e) => { this._tlFilter.search = e.target.value; this._renderTimeline(); });
    on(this._els.btnTlClear, 'click', () => this._confirm('Clear Unified Activity Timeline?', 'Clear recorded mission activity history from local storage?', () => void this.awarenessManager.clearUnifiedTimeline()));
  }

  render(state) {
    if (typeof document === 'undefined' || !this._els.awSection) return;
    const aw = state.awareness;
    if (!aw) return;

    this._renderMissionDropdowns(state.missions?.records || []);
    this._renderOverview(state, aw);
    this._renderHealthMonitor(aw);
    this._renderLocation(state);
    this._renderAgents();
    this._renderAssessments(aw);
    this._renderTimeline();
  }

  _renderMissionDropdowns(missions) {
    const fill = (el, prevVal) => {
      if (!el) return;
      const keep = prevVal !== undefined ? prevVal : el.value || 'all';
      el.replaceChildren();
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = 'All Missions (Workspace)';
      el.appendChild(allOpt);
      for (const m of missions) {
        const opt = document.createElement('option');
        opt.value = m.id;
        opt.textContent = `${m.name} (${m.status})`;
        el.appendChild(opt);
      }
      el.value = keep === 'all' || missions.some((m) => m.id === keep) ? keep : 'all';
    };
    fill(this._els.assmMissionSelect);
    fill(this._els.tlMissionFilter, this._tlFilter.missionId);
  }

  _renderOverview(state, aw) {
    const ms = state.missions?.stats || {};
    const os = state.objectives?.stats || {};
    const loc = aw.location || {};
    const ag = aw.agents?.counts || {};
    const latest = aw.assessments?.[0] || null;
    const ti = state.tacticalInfo?.stats || {};

    if (this._els.ovMissionSummary) {
      this._els.ovMissionSummary.textContent =
        `Total: ${ms.total || 0} · Active: ${ms.active || 0} · Completed: ${ms.completed || 0} · Paused: ${ms.paused || 0} · Delayed: ${aw.dashboard?.delayedMissions || 0}`;
    }
    if (this._els.ovObjSummary) {
      this._els.ovObjSummary.textContent =
        `Total: ${os.total || 0} · Done: ${os.completed || 0} · In Progress: ${os.inProgress || 0} · Blocked: ${os.blocked || 0} · Overdue: ${os.overdue || 0}`;
    }
    if (this._els.ovLocSummary) {
      const sel = loc.selected;
      this._els.ovLocSummary.textContent = sel
        ? `Permission: ${String(loc.permission || 'unknown').toUpperCase()} · ${sel.name} (${sel.latitude}, ${sel.longitude}) · Acc: ${sel.accuracyMeters != null ? `±${sel.accuracyMeters}m` : 'Manual'}`
        : `Permission: ${String(loc.permission || 'unknown').toUpperCase()} · No location selected`;
    }
    if (this._els.ovAgentSummary) {
      this._els.ovAgentSummary.textContent =
        `Registered: ${ag.total || 0} · Connected Devices: ${ag.connectedDevices || 0} · Online: ${ag.available || 0} · Offline: ${ag.offline || 0} · Unknown: ${ag.unknown || 0}`;
    }
    if (this._els.ovSitSummary) {
      this._els.ovSitSummary.textContent = latest
        ? `Latest: ${latest.id} (${latest.currentStatus}) · Pending Decisions: ${ti.pendingDecisions || 0} · ${aw.dashboard?.dataCompletenessLabel}`
        : `No Situation Assessment generated yet · Pending Decisions: ${ti.pendingDecisions || 0}`;
    }
  }

  _renderHealthMonitor(aw) {
    const snaps = this.awarenessManager.getMissionStatusSnapshots({
      health: this._healthFilter,
      sortBy: this._healthSort,
    });
    if (this._els.healthList) {
      this._els.healthList.replaceChildren();
      this._els.healthList.hidden = snaps.length === 0;
      if (this._els.healthEmpty) this._els.healthEmpty.hidden = snaps.length > 0;
      for (const s of snaps) {
        const li = document.createElement('li');
        li.className = 'da-history-item';
        const info = document.createElement('div');
        info.className = 'da-history-item__info';

        const head = document.createElement('div');
        head.className = 'notif-card__head';
        const badge = document.createElement('span');
        badge.className = healthBadgeClass(s.health);
        badge.textContent = s.health;
        const title = document.createElement('strong');
        title.textContent = `${s.missionName} (${s.overallProgressPct}%)`;
        head.append(badge, title);

        const meta = document.createElement('span');
        meta.textContent = `${s.status} · ${s.priority} · Obj ${s.objectiveCompletion.completed}/${s.objectiveCompletion.total} (${s.objectiveCompletion.overdue} overdue) · Res ${s.resourceAvailability.available}/${s.resourceAvailability.total} · ${s.healthReason}`;
        info.append(head, meta);
        li.appendChild(info);
        this._els.healthList.appendChild(li);
      }
    }

    const hist = aw?.statusHistory || this.awarenessManager.getStatusHistory();
    if (this._els.statusHistList) {
      this._els.statusHistList.replaceChildren();
      this._els.statusHistList.hidden = hist.length === 0;
      if (this._els.statusHistEmpty) this._els.statusHistEmpty.hidden = hist.length > 0;
      for (const h of hist.slice(0, 10)) {
        const li = document.createElement('li');
        li.className = 'camera-privacy-note';
        li.textContent = `${fmtTime(h.timestamp)} · ${h.missionName}: ${h.previousStatus} → ${h.currentStatus} (${h.progressPct}%)`;
        this._els.statusHistList.appendChild(li);
      }
    }
  }

  _renderLocation(state) {
    const loc = state.awareness?.location;
    if (!loc) return;

    if (this._els.locPermBadge) this._els.locPermBadge.textContent = String(loc.permission || 'unknown').toUpperCase();
    if (this._els.chkLocHistory) this._els.chkLocHistory.checked = Boolean(loc.historyEnabled);
    if (this._els.btnLocStop) this._els.btnLocStop.disabled = !loc.watching;
    this._showErr(this._els.locError, loc.lastError || '');

    const sel = loc.selected;
    if (this._els.locCoords) this._els.locCoords.textContent = sel ? `${sel.latitude}, ${sel.longitude}` : 'Not set';
    if (this._els.locAccuracy) this._els.locAccuracy.textContent = sel?.accuracyMeters != null ? `±${sel.accuracyMeters} m` : sel ? 'Manual Pin' : '—';
    if (this._els.locUpdated) this._els.locUpdated.textContent = sel ? fmtTime(sel.updatedAt || sel.timestamp) : '—';

    // Map Visualization: Online OpenStreetMap embed OR Offline Canvas 2D Coordinate Grid
    const mode = this._els.locMapMode?.value || 'auto';
    const online = Boolean(state.system?.online);
    const useOsm = Boolean(sel) && online && mode === 'osm';

    if (this._els.locOsmWrap) this._els.locOsmWrap.hidden = !useOsm;
    if (this._els.locGridCanvas) this._els.locGridCanvas.hidden = useOsm;

    if (useOsm && this._els.locOsmFrame) {
      const url = buildOsmEmbedUrl(sel.latitude, sel.longitude);
      if (url && url !== this._lastOsmUrl) {
        this._lastOsmUrl = url;
        this._els.locOsmFrame.src = url;
      }
    } else if (this._els.locGridCanvas) {
      renderOfflineCoordinateGrid(this._els.locGridCanvas, {
        current: loc.current,
        selected: sel,
        savedLocations: loc.savedLocations,
      });
    }

    // Saved locations list
    const saved = this.awarenessManager.locationEngine.searchSavedLocations(this._locSearch);
    if (this._els.locSavedList) {
      this._els.locSavedList.replaceChildren();
      this._els.locSavedList.hidden = saved.length === 0;
      if (this._els.locSavedEmpty) this._els.locSavedEmpty.hidden = saved.length > 0;
      for (const item of saved) {
        const li = document.createElement('li');
        li.className = `da-history-item${loc.selectedLocationId === item.id ? ' msn-item--selected' : ''}`;
        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = `${item.name} (${item.latitude}, ${item.longitude})`;
        const meta = document.createElement('span');
        meta.textContent = `${item.notes || 'No notes'} · ${fmtTime(item.updatedAt)}`;
        info.append(title, meta);

        const acts = document.createElement('div');
        acts.className = 'da-history-item__actions';
        const selBtn = document.createElement('button');
        selBtn.type = 'button'; selBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
        selBtn.textContent = loc.selectedLocationId === item.id ? 'Selected' : 'Show';
        selBtn.addEventListener('click', () => this.awarenessManager.locationEngine.selectLocation(item.id));

        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', () => void this.awarenessManager.locationEngine.deleteSavedLocation(item.id));

        acts.append(selBtn, delBtn);
        li.append(info, acts);
        this._els.locSavedList.appendChild(li);
      }
    }
  }

  _renderAgents() {
    const list = this._els.agtList;
    if (!list) return;
    const items = this.awarenessManager.agentEngine.getUnifiedAgents(this._agentFilter);
    list.replaceChildren();
    list.hidden = items.length === 0;
    if (this._els.agtEmpty) this._els.agtEmpty.hidden = items.length > 0;

    for (const a of items) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = `${a.name} [${a.type}]`;
      const meta = document.createElement('span');
      meta.textContent = `Status: ${a.status} · Role: ${a.role} · Source: ${a.source}${a.capabilities?.length ? ` · Caps: ${a.capabilities.slice(0, 3).join(', ')}` : ''}`;
      info.append(title, meta);

      const acts = document.createElement('div');
      acts.className = 'da-history-item__actions';
      if (a.editable) {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button'; toggleBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        toggleBtn.textContent = a.enabled ? 'Disable' : 'Enable';
        toggleBtn.addEventListener('click', () => void this.awarenessManager.agentEngine.setProfileEnabled(a.id, !a.enabled));

        const editBtn = document.createElement('button');
        editBtn.type = 'button'; editBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; editBtn.textContent = 'Edit';
        editBtn.addEventListener('click', () => this._beginEditAgent(a));

        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; delBtn.textContent = 'Remove';
        delBtn.addEventListener('click', () => this._confirm('Remove Agent Profile?', `Remove "${a.name}" from local registry?`, () => void this.awarenessManager.agentEngine.removeProfile(a.id)));
        acts.append(toggleBtn, editBtn, delBtn);
      }
      li.append(info, acts);
      list.appendChild(li);
    }

    if (this._els.agtActList) {
      const hist = this.awarenessManager.agentEngine.getSnapshot().activityHistory.slice(0, 8);
      this._els.agtActList.replaceChildren();
      for (const h of hist) {
        const li = document.createElement('li');
        li.className = 'camera-privacy-note';
        li.textContent = `${fmtTime(h.timestamp)} · ${h.agentName}: ${h.summary}`;
        this._els.agtActList.appendChild(li);
      }
    }
  }

  _renderAssessments(aw) {
    const list = aw.assessments || [];
    const sel = list.find((a) => a.id === aw.selectedAssessmentId) || list[0] || null;

    if (this._els.assmEmpty) this._els.assmEmpty.hidden = Boolean(sel);
    if (this._els.assmBody) {
      this._els.assmBody.hidden = !sel;
      if (sel) {
        const lines = [
          `ASSESSMENT: ${sel.id} | SCOPE: ${sel.scopeLabel} | STATUS: ${sel.currentStatus}`,
          `SUMMARY: ${sel.summary}`,
          `DATA COMPLETENESS: ${sel.categories.informationCompleteness.completenessLabel} (Freshness: ${fmtTime(sel.provenance.freshnessTimestamp)})`,
          `PROVENANCE: Confirmed=${sel.provenance.confirmedDataCount} | User-Provided=${sel.provenance.userProvidedDataCount} | Auto-Collected=${sel.provenance.autoCollectedDataCount} | Simulated=${sel.provenance.simulatedDataCount}`,
          `ESTIMATE NOTE: ${sel.provenance.estimatedDataNote}`,
          `DATA GAPS: ${sel.dataGaps.length > 0 ? sel.dataGaps.join('; ') : 'None identified'}`,
          `SUGGESTED FOLLOW-UPS:\n- ${sel.suggestedActions.join('\n- ')}`,
        ];
        this._els.assmBody.textContent = lines.join('\n');
      }
    }

    if (this._els.assmHistList) {
      this._els.assmHistList.replaceChildren();
      this._els.assmHistList.hidden = list.length === 0;
      if (this._els.assmHistEmpty) this._els.assmHistEmpty.hidden = list.length > 0;
      for (const a of list) {
        const li = document.createElement('li');
        li.className = `da-history-item${sel && sel.id === a.id ? ' msn-item--selected' : ''}`;
        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = `${a.id} · ${a.scopeLabel} (${a.currentStatus})`;
        const meta = document.createElement('span');
        meta.textContent = `${fmtTime(a.createdAt)} · ${a.categories.informationCompleteness.completenessLabel}`;
        info.append(title, meta);

        const acts = document.createElement('div');
        acts.className = 'da-history-item__actions';
        const viewBtn = document.createElement('button');
        viewBtn.type = 'button'; viewBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm'; viewBtn.textContent = 'View';
        viewBtn.addEventListener('click', () => this.awarenessManager.selectAssessment(a.id));

        const delBtn = document.createElement('button');
        delBtn.type = 'button'; delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm'; delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => this._confirm('Delete Assessment?', `Delete ${a.id}?`, () => void this.awarenessManager.deleteAssessment(a.id)));

        acts.append(viewBtn, delBtn);
        li.append(info, acts);
        this._els.assmHistList.appendChild(li);
      }
    }

    // Populate compare selectors
    const fillCmp = (el, defaultIdx) => {
      if (!el) return;
      const prev = el.value;
      el.replaceChildren();
      for (const a of list) {
        const opt = document.createElement('option');
        opt.value = a.id;
        opt.textContent = `${a.id} (${a.currentStatus})`;
        el.appendChild(opt);
      }
      if (list.some((a) => a.id === prev)) el.value = prev;
      else if (list[defaultIdx]) el.value = list[defaultIdx].id;
    };
    fillCmp(this._els.assmCompareA, 1);
    fillCmp(this._els.assmCompareB, 0);
  }

  _renderTimeline() {
    const list = this._els.tlList;
    if (!list) return;
    const entries = this.awarenessManager.getUnifiedTimeline(this._tlFilter);
    list.replaceChildren();
    list.hidden = entries.length === 0;
    if (this._els.tlEmpty) this._els.tlEmpty.hidden = entries.length > 0;

    for (const e of entries.slice(0, 50)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = `[${e.category}]`;
      const meta = document.createElement('span');
      meta.textContent = `${e.summary} · ${fmtTime(e.timestamp)}`;
      info.append(title, meta);
      li.appendChild(info);
      list.appendChild(li);
    }
  }

  _beginEditAgent(a) {
    this._editingProfileId = a.id;
    if (this._els.agtNameInput) this._els.agtNameInput.value = a.name || '';
    if (this._els.agtTypeSelect) this._els.agtTypeSelect.value = a.type || AGENT_PROFILE_TYPES.CUSTOM_AGENT;
    if (this._els.agtRoleInput) this._els.agtRoleInput.value = a.role || '';
    if (this._els.agtStatusSelect) this._els.agtStatusSelect.value = a.status || AGENT_PROFILE_STATUSES.UNKNOWN;
    if (this._els.agtTagsInput) this._els.agtTagsInput.value = (a.tags || []).join(', ');
    if (this._els.agtDescInput) this._els.agtDescInput.value = a.description || '';
    if (this._els.btnAgtSave) this._els.btnAgtSave.textContent = 'Save Profile';
    if (this._els.btnAgtCancel) this._els.btnAgtCancel.hidden = false;
  }

  _resetAgentForm() {
    this._editingProfileId = null;
    if (this._els.agtNameInput) this._els.agtNameInput.value = '';
    if (this._els.agtRoleInput) this._els.agtRoleInput.value = '';
    if (this._els.agtTagsInput) this._els.agtTagsInput.value = '';
    if (this._els.agtDescInput) this._els.agtDescInput.value = '';
    if (this._els.btnAgtSave) this._els.btnAgtSave.textContent = 'Register Agent';
    if (this._els.btnAgtCancel) this._els.btnAgtCancel.hidden = true;
  }

  _confirm(title, message, onConfirm) {
    if (typeof this.onConfirmAction === 'function') {
      this.onConfirmAction({ title, message, confirmLabel: 'Confirm', onConfirm });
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
