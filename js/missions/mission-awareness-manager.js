/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Awareness Manager (Phase 05 — Milestone 04)
 *
 * Unified coordinator for Phase 05 Milestone 04:
 * - Mission Status & Health Monitoring + Status Change History (IndexedDB)
 * - LocationInformationEngine (explicit consent, manual pins, OSM + offline grid)
 * - AgentIdentificationEngine (non-biometric registry merged with Phase 04)
 * - SituationAssessmentEngine (8 categories, 9 inputs, provenance, history & compare)
 * - Unified Mission Activity Timeline (real events across Phase 04–05)
 * - Explicit-confirmation Information Sharing with sensitive-field stripping
 */

import {
  AGENT_STATES,
  MESSAGE_TYPES,
  MISSION_HEALTH_STATES,
  PACKAGE_TYPES,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { LocationInformationEngine } from './location-engine.js';
import { AgentIdentificationEngine } from './agent-identification-engine.js';
import {
  buildSituationAssessment,
  compareAssessments,
  evaluateMissionStatus,
} from './situation-assessment-engine.js';

export const MODULE_META = Object.freeze({
  name: 'MissionAwarenessManager',
  milestone: 'Phase 05 — Milestone 04',
  implemented: true,
});

const MAX_ASSESSMENTS = 60;
const MAX_STATUS_HISTORY = 120;
const MAX_UNIFIED_EVENTS = 250;

export class MissionAwarenessManager {
  constructor({
    missionEngine,
    objectiveEngine,
    tacticalEngine,
    stateManager,
    eventManager,
    storageService = null,
    communicationProtocol = null,
    remoteManager = null,
    infoSharingManager = null,
    geolocationProvider = null,
  }) {
    this.missionEngine = missionEngine;
    this.objectiveEngine = objectiveEngine;
    this.tacticalEngine = tacticalEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;
    this.remoteManager = remoteManager;
    this.infoSharingManager = infoSharingManager;

    this.locationEngine = new LocationInformationEngine({
      eventManager,
      storageService,
      geolocationProvider,
      onChange: () => this._syncState(),
    });

    this.agentEngine = new AgentIdentificationEngine({
      eventManager,
      storageService,
      communicationProtocol,
      remoteManager,
      onChange: () => this._syncState(),
    });

    this._initialized = false;
    this._statusHistory = [];
    this._assessments = [];
    this._selectedAssessmentId = null;
    this._unifiedTimeline = [];
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    await this.locationEngine.init();
    await this.agentEngine.init();
    await this._loadPersistedData();
    this._attachListeners();
    this._registerAgent();
    this._syncState();
  }

  // ---- Mission Status Monitoring ----

  getMissionStatusSnapshots({ status = 'all', health = 'all', sortBy = 'updated-desc' } = {}) {
    const missions = this.missionEngine?.getMissions() || [];
    const objectives = this.objectiveEngine?.queryObjectives() || [];
    const infoRecords = this.tacticalEngine?.getInfoRecords() || [];
    const resources = this.tacticalEngine?.getResources() || [];
    const decisions = this.stateManager.getSlice('tacticalInfo')?.decisions || [];

    const snaps = missions
      .map((m) => evaluateMissionStatus(m, { objectives, infoRecords, resources, decisions }))
      .filter((s) => {
        if (status !== 'all' && s.status !== status) return false;
        if (health !== 'all' && s.health !== health) return false;
        return true;
      });

    return snaps.sort((a, b) => {
      if (sortBy === 'progress-desc') return b.overallProgressPct - a.overallProgressPct;
      if (sortBy === 'health') {
        const rank = { Delayed: 4, 'Needs Attention': 3, 'On Track': 2, 'Insufficient Data': 1, Completed: 0 };
        return (rank[b.health] || 0) - (rank[a.health] || 0);
      }
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  }

  getStatusHistory(missionId = 'all') {
    if (missionId === 'all') return this._statusHistory.slice();
    return this._statusHistory.filter((h) => h.missionId === missionId);
  }

  // ---- Situation Assessment Engine ----

  async generateAssessment(missionId = null) {
    const missions = this.missionEngine?.getMissions() || [];
    const mission = missionId && missionId !== 'all' ? this.missionEngine?.getMission(missionId) : null;
    if (missionId && missionId !== 'all' && !mission) {
      return { ok: false, error: `Mission "${missionId}" not found.` };
    }

    const objectives = this.objectiveEngine?.queryObjectives() || [];
    const infoRecords = this.tacticalEngine?.getInfoRecords() || [];
    const resources = this.tacticalEngine?.getResources() || [];
    const decisions = this.stateManager.getSlice('tacticalInfo')?.decisions || [];
    const timeline = this.missionEngine?.getTimeline() || [];
    const notifications = this.stateManager.getSlice('notifications')?.items || [];
    const systemState = this.stateManager.getSlice('system');

    const assessment = buildSituationAssessment({
      mission,
      missions,
      objectives,
      infoRecords,
      resources,
      decisions,
      timeline,
      locationSnapshot: this.locationEngine.getSnapshot(),
      agentSnapshot: this.agentEngine.getSnapshot(),
      notifications,
      systemState,
    });

    this._assessments = [assessment, ...this._assessments].slice(0, MAX_ASSESSMENTS);
    this._selectedAssessmentId = assessment.id;
    await this._put(STORAGE_STORES.SITUATION_ASSESSMENTS, assessment);
    this._recordUnifiedEvent({
      category: 'Situation Assessment',
      missionId: assessment.missionId,
      summary: `Generated assessment ${assessment.id} (${assessment.currentStatus}) for ${assessment.scopeLabel}.`,
    });

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ASSESSMENT_GENERATED, { assessment });
    return { ok: true, assessment };
  }

  selectAssessment(id) {
    this._selectedAssessmentId = this._assessments.some((a) => a.id === id) ? id : null;
    this._syncState();
  }

  getAssessments() {
    return this._assessments.slice();
  }

  compareAssessmentIds(olderId, newerId) {
    const older = this._assessments.find((a) => a.id === olderId);
    const newer = this._assessments.find((a) => a.id === newerId);
    if (!older || !newer) return { ok: false, error: 'Select two saved assessments to compare.' };
    return { ok: true, comparison: compareAssessments(older, newer) };
  }

  exportAssessmentJson(id = this._selectedAssessmentId) {
    const rec = this._assessments.find((a) => a.id === id) || this._assessments[0];
    if (!rec) return { ok: false, error: 'No assessment available to export.' };
    return {
      ok: true,
      fileName: `${rec.id.toLowerCase()}.json`,
      json: JSON.stringify(rec, null, 2),
    };
  }

  async deleteAssessment(id) {
    const before = this._assessments.length;
    this._assessments = this._assessments.filter((a) => a.id !== id);
    if (this._assessments.length === before) return { ok: false, error: 'Assessment not found.' };
    if (this._selectedAssessmentId === id) this._selectedAssessmentId = this._assessments[0]?.id || null;
    await this._delete(STORAGE_STORES.SITUATION_ASSESSMENTS, id);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ASSESSMENT_DELETED, { assessmentId: id });
    return { ok: true };
  }

  // ---- Unified Mission Activity Timeline ----

  getUnifiedTimeline({ category = 'all', missionId = 'all', date = '', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    const dateFilter = String(date || '').trim().slice(0, 10);

    // Combine persisted mission & objective timelines with live cross-module awareness events
    const missionTl = (this.missionEngine?.getTimeline() || []).map((t) => ({
      id: t.id,
      category: t.category,
      missionId: t.missionId,
      summary: `${t.missionName}: ${t.summary}`,
      timestamp: t.timestamp,
      source: 'MissionEngine',
    }));

    const merged = [...this._unifiedTimeline, ...missionTl];
    const seen = new Set();
    const deduped = [];
    for (const e of merged) {
      if (!e || seen.has(e.id)) continue;
      seen.add(e.id);
      deduped.push(e);
    }

    return deduped
      .filter((e) => {
        if (category !== 'all' && e.category !== category) return false;
        if (missionId !== 'all' && e.missionId !== missionId) return false;
        if (dateFilter && String(e.timestamp || '').slice(0, 10) !== dateFilter) return false;
        if (q && !`${e.category} ${e.summary} ${e.source}`.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
  }

  async clearUnifiedTimeline() {
    this._unifiedTimeline = [];
    if (this.missionEngine) await this.missionEngine.clearTimeline();
    this._syncState();
    return true;
  }

  // ---- Explicit-Confirmation Information Sharing Integration ----

  /**
   * Prepare & package selected Mission Awareness data for Phase 04 Information Sharing.
   * Never shares automatically; strips location/sensitive fields when stripSensitive === true.
   * @param {'mission-status' | 'situation-assessment' | 'location' | 'agent-summary' | 'activity-timeline'} shareKind
   * @param {{ stripSensitive?: boolean, explicitLocationConsent?: boolean, assessmentId?: string }} [opts]
   */
  async packageForSharing(shareKind, { stripSensitive = true, explicitLocationConsent = false, assessmentId = null } = {}) {
    if (!this.infoSharingManager) {
      return { ok: false, error: 'Information Sharing Engine is unavailable.' };
    }

    if (shareKind === 'location') {
      if (!explicitLocationConsent) {
        return { ok: false, error: 'Explicit user confirmation is required before packaging location coordinates.' };
      }
      const sel = this.locationEngine.getSelectedLocation();
      if (!sel) return { ok: false, error: 'No location is currently selected to share.' };
      const payload = {
        name: sel.name,
        latitude: sel.latitude,
        longitude: sel.longitude,
        accuracyMeters: sel.accuracyMeters,
        source: sel.source,
        notes: stripSensitive ? '' : sel.notes || '',
      };
      return this.infoSharingManager.createTextOrNotePackage({
        packageName: `Location Share: ${sel.name}`,
        packageType: PACKAGE_TYPES.TEXT,
        text: JSON.stringify(payload, null, 2),
        isSensitive: true,
      });
    }

    if (shareKind === 'situation-assessment') {
      const rec = this._assessments.find((a) => a.id === (assessmentId || this._selectedAssessmentId)) || this._assessments[0];
      if (!rec) return { ok: false, error: 'Generate a Situation Assessment first.' };
      const sanitized = { ...rec };
      if (stripSensitive) {
        sanitized.locationContext = null;
      }
      return this.infoSharingManager.createTextOrNotePackage({
        packageName: `Situation Assessment ${rec.id}`,
        packageType: PACKAGE_TYPES.REPORT,
        text: JSON.stringify(sanitized, null, 2),
        isSensitive: !stripSensitive && Boolean(rec.locationContext),
      });
    }

    if (shareKind === 'agent-summary') {
      const snap = this.agentEngine.getSnapshot();
      const payload = {
        counts: snap.counts,
        agents: snap.unified.map((a) => ({
          id: a.id,
          name: a.name,
          type: a.type,
          role: a.role,
          status: a.status,
        })),
      };
      return this.infoSharingManager.createTextOrNotePackage({
        packageName: `Agent Registry Summary (${snap.counts.total})`,
        packageType: PACKAGE_TYPES.REPORT,
        text: JSON.stringify(payload, null, 2),
      });
    }

    if (shareKind === 'activity-timeline') {
      const events = this.getUnifiedTimeline().slice(0, 30);
      if (events.length === 0) return { ok: false, error: 'No activity timeline events recorded yet.' };
      return this.infoSharingManager.createTextOrNotePackage({
        packageName: `Mission Activity Timeline (${events.length} events)`,
        packageType: PACKAGE_TYPES.REPORT,
        text: JSON.stringify(events, null, 2),
      });
    }

    // Default: mission-status report
    const snaps = this.getMissionStatusSnapshots();
    if (snaps.length === 0) return { ok: false, error: 'No missions exist yet to package a status report.' };
    return this.infoSharingManager.createTextOrNotePackage({
      packageName: `Mission Status Report (${snaps.length} missions)`,
      packageType: PACKAGE_TYPES.REPORT,
      text: JSON.stringify({ generatedAt: new Date().toISOString(), missions: snaps }, null, 2),
    });
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this.locationEngine.destroy();
    this.agentEngine.destroy();
    this._initialized = false;
  }

  // ---- Internal ----

  _recordUnifiedEvent({ category, missionId = null, summary }) {
    this._counter += 1;
    this._unifiedTimeline = [
      {
        id: `UAT-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
        category: sanitizeText(category, 48),
        missionId: missionId ? sanitizeText(missionId, 64) : null,
        summary: sanitizeText(summary, 240),
        timestamp: new Date().toISOString(),
        source: 'MissionAwareness',
      },
      ...this._unifiedTimeline,
    ].slice(0, MAX_UNIFIED_EVENTS);
  }

  async _recordStatusHistory(mission, previousStatus, currentStatus) {
    this._counter += 1;
    const entry = {
      id: `MSH-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      missionId: mission.id,
      missionName: mission.name,
      previousStatus,
      currentStatus,
      progressPct: mission.progress?.progressPct ?? 0,
      timestamp: new Date().toISOString(),
    };
    this._statusHistory = [entry, ...this._statusHistory].slice(0, MAX_STATUS_HISTORY);
    await this._put(STORAGE_STORES.MISSION_STATUS_HISTORY, entry);
  }

  _attachListeners() {
    const on = (evt, fn) => this._unsubs.push(this.eventManager.on(evt, fn));

    on(SYSTEM_EVENTS.MISSION_STATUS_CHANGED, ({ mission, previousStatus, currentStatus }) => {
      if (mission) void this._recordStatusHistory(mission, previousStatus, currentStatus);
      this._syncState();
    });

    on(SYSTEM_EVENTS.MISSION_CREATED, () => this._syncState());
    on(SYSTEM_EVENTS.MISSION_UPDATED, () => this._syncState());
    on(SYSTEM_EVENTS.MISSION_DELETED, () => this._syncState());
    on(SYSTEM_EVENTS.OBJECTIVE_CREATED, () => this._syncState());
    on(SYSTEM_EVENTS.OBJECTIVE_UPDATED, () => this._syncState());
    on(SYSTEM_EVENTS.OBJECTIVE_COMPLETED, ({ objective }) => {
      if (objective) {
        this._recordUnifiedEvent({
          category: 'Objective Completed',
          missionId: objective.missionId,
          summary: `Completed objective "${objective.name}" (${objective.progressPct}%).`,
        });
      }
      this._syncState();
    });
    on(SYSTEM_EVENTS.OBJECTIVE_PROGRESS_UPDATED, ({ objective, progressPct, significant }) => {
      if (objective && significant) {
        this._recordUnifiedEvent({
          category: 'Objective Progress',
          missionId: objective.missionId,
          summary: `Objective "${objective.name}" progress reached ${progressPct}%.`,
        });
      }
      this._syncState();
    });
    on(SYSTEM_EVENTS.RESOURCE_UPDATED, ({ resource }) => {
      if (resource) {
        this._recordUnifiedEvent({
          category: 'Resource Updated',
          missionId: resource.missionId,
          summary: `Resource "${resource.name}" status: ${resource.status}.`,
        });
      }
      this._syncState();
    });
    on(SYSTEM_EVENTS.DECISION_CREATED, ({ decision }) => {
      if (decision) {
        this._recordUnifiedEvent({
          category: 'Decision Recorded',
          missionId: decision.missionId,
          summary: `Created decision "${decision.title}" (${decision.status}).`,
        });
      }
      this._syncState();
    });
    on(SYSTEM_EVENTS.AGENT_PROFILE_REGISTERED, ({ profile }) => {
      if (profile) {
        this._recordUnifiedEvent({
          category: 'Agent Registered',
          summary: `Registered ${profile.type}: "${profile.name}" (${profile.role}).`,
        });
      }
      this._syncState();
    });
    on(SYSTEM_EVENTS.REMOTE_CONNECTED, ({ deviceId }) => {
      this._recordUnifiedEvent({
        category: 'Device Connected',
        summary: `Authorized remote device ${deviceId} connected.`,
      });
      this._syncState();
    });
    on(SYSTEM_EVENTS.LOCATION_UPDATED, ({ location, historyEnabled }) => {
      // Strictly log location timeline events ONLY when user explicitly enabled location history
      if (historyEnabled && location) {
        this._recordUnifiedEvent({
          category: 'Location Updated',
          summary: `Recorded location fix (±${location.accuracyMeters ?? '?'}m accuracy).`,
        });
      }
      this._syncState();
    });
  }

  async _put(store, rec) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(store, rec);
    } catch {
      // Non-fatal
    }
  }

  async _delete(store, id) {
    if (!this.storageService) return;
    try {
      await this.storageService.deleteRecord(store, id);
    } catch {
      // Non-fatal
    }
  }

  async _loadPersistedData() {
    if (!this.storageService) return;
    try {
      const savedAssm = await this.storageService.getAllRecords(STORAGE_STORES.SITUATION_ASSESSMENTS);
      if (Array.isArray(savedAssm)) {
        this._assessments = savedAssm
          .filter((a) => a && typeof a.id === 'string')
          .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))
          .slice(0, MAX_ASSESSMENTS);
        this._selectedAssessmentId = this._assessments[0]?.id || null;
      }
    } catch {
      this._assessments = [];
    }

    try {
      const savedHist = await this.storageService.getAllRecords(STORAGE_STORES.MISSION_STATUS_HISTORY);
      if (Array.isArray(savedHist)) {
        this._statusHistory = savedHist
          .filter((h) => h && typeof h.id === 'string')
          .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
          .slice(0, MAX_STATUS_HISTORY);
      }
    } catch {
      this._statusHistory = [];
    }
  }

  _registerAgent() {
    if (!this.communicationProtocol) return;
    if (this.communicationProtocol.registry?.getAgent('mission-awareness')) return;

    this.communicationProtocol.registerAgent(
      {
        id: 'mission-awareness',
        name: 'Mission Awareness Agent',
        type: 'mission',
        description: 'Coordinates Mission Status Monitoring, explicit Location Information, non-biometric Agent Registry, and Situation Assessments.',
        capabilities: ['mission-health', 'location-info', 'agent-profiles', 'situation-assessment'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this._assessments.length} assessment(s)`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        const snapshot = {
          missionCount: this.getMissionStatusSnapshots().length,
          assessmentsCount: this._assessments.length,
          agentCounts: this.agentEngine.getCounts(),
          locationPermission: this.locationEngine.getSnapshot().permission,
        };
        ack('Mission Awareness Agent responded');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'mission-awareness') {
          this.communicationProtocol.sendMessage({
            senderId: 'mission-awareness',
            receiverId: msg.senderId,
            type: MESSAGE_TYPES.DATA_RESPONSE,
            priority: msg.priority,
            payload: { inReplyTo: msg.id, snapshot },
          });
        }
        return snapshot;
      }
    );
  }

  _syncState() {
    const missionSnapshots = this.getMissionStatusSnapshots();
    const delayedMissions = missionSnapshots.filter((s) => s.health === MISSION_HEALTH_STATES.DELAYED).length;
    const latestAssm = this._assessments[0] || null;

    this.stateManager.updateSlice('awareness', {
      initialized: this._initialized,
      missionSnapshots,
      statusHistory: this._statusHistory.slice(),
      location: this.locationEngine.getSnapshot(),
      agents: this.agentEngine.getSnapshot(),
      assessments: this._assessments.slice(),
      selectedAssessmentId: this._selectedAssessmentId,
      dashboard: {
        delayedMissions,
        dataCompletenessLabel: latestAssm?.categories?.informationCompleteness?.completenessLabel || 'No Assessment Yet',
      },
      lastError: null,
    });

    if (this.communicationProtocol?.registry?.getAgent('mission-awareness')) {
      this.communicationProtocol.updateAgentStatus(
        'mission-awareness',
        AGENT_STATES.ONLINE,
        `${delayedMissions} delayed · ${this._assessments.length} assessment(s)`
      );
    }
  }
}
