/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Update Manager & Activity Timeline (Phase 04 — Milestone 04)
 *
 * General-purpose mission & task update manager for personal productivity and
 * simulations (NOT real-world combat coordination).
 *
 * Manages Mission CRUD, Objective creation & status changes, automatic progress
 * calculation, Mission Activity Timeline persisted in IndexedDB (mission_records
 * and mission_timeline), and integrates with AgentCommunicationProtocol.
 */

import {
  AGENT_STATES,
  MESSAGE_TYPES,
  MISSION_ACTIVITY_CATEGORIES,
  MISSION_PRIORITIES,
  MISSION_STATUSES,
  OBJECTIVE_STATUSES,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'MissionUpdateManager',
  milestone: 'Phase 04 — Milestone 04',
  implemented: true,
});

const VALID_MISSION_STATUSES = new Set(Object.values(MISSION_STATUSES));
const VALID_MISSION_PRIORITIES = new Set(Object.values(MISSION_PRIORITIES));
const VALID_OBJECTIVE_STATUSES = new Set(Object.values(OBJECTIVE_STATUSES));
const MAX_MISSIONS = 100;
const MAX_TIMELINE_ENTRIES = 250;

function computeMissionProgress(objectives) {
  const list = Array.isArray(objectives) ? objectives : [];
  const total = list.length;
  if (total === 0) {
    return { totalObjectives: 0, completedObjectives: 0, inProgressObjectives: 0, blockedObjectives: 0, progressPct: 0 };
  }
  let completed = 0;
  let inProgress = 0;
  let blocked = 0;
  for (const obj of list) {
    if (obj.status === OBJECTIVE_STATUSES.COMPLETED) completed += 1;
    else if (obj.status === OBJECTIVE_STATUSES.IN_PROGRESS) inProgress += 1;
    else if (obj.status === OBJECTIVE_STATUSES.BLOCKED) blocked += 1;
  }
  return {
    totalObjectives: total,
    completedObjectives: completed,
    inProgressObjectives: inProgress,
    blockedObjectives: blocked,
    progressPct: Math.round((completed / total) * 100),
  };
}

export class MissionUpdateManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('./communication-protocol.js').AgentCommunicationProtocol | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null, communicationProtocol = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;

    this._initialized = false;
    this._missions = [];
    this._timeline = [];
    this._selectedMissionId = null;
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    await this._loadPersistedData();
    this._registerMissionAgent();
    this._attachNotificationLinkListener();
    this._syncState();
  }

  /**
   * Create a new personal productivity / simulation mission.
   * @param {{ name: string, description?: string, priority?: string, status?: string, objectives?: Array<string | { title: string }> }} spec
   */
  async createMission(spec = {}) {
    const name = sanitizeText(spec.name, 90);
    if (!name) {
      return { ok: false, error: 'Mission Name is required.' };
    }

    const description = sanitizeText(spec.description || '', 300);
    const priority = VALID_MISSION_PRIORITIES.has(spec.priority) ? spec.priority : MISSION_PRIORITIES.NORMAL;
    const status = VALID_MISSION_STATUSES.has(spec.status) ? spec.status : MISSION_STATUSES.ACTIVE;
    const nowIso = new Date().toISOString();

    this._counter += 1;
    const id = `MSN-${Date.now().toString(36).toUpperCase()}-${this._counter}`;

    const initialObjectives = [];
    if (Array.isArray(spec.objectives)) {
      for (const rawObj of spec.objectives.slice(0, 25)) {
        const title = sanitizeText(typeof rawObj === 'string' ? rawObj : rawObj?.title, 120);
        if (!title) continue;
        this._counter += 1;
        initialObjectives.push({
          id: `OBJ-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
          title,
          status: OBJECTIVE_STATUSES.PENDING,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    const progress = computeMissionProgress(initialObjectives);
    const mission = {
      id,
      name,
      description,
      status,
      priority,
      createdAt: nowIso,
      updatedAt: nowIso,
      objectives: initialObjectives,
      progress,
    };

    this._missions = [mission, ...this._missions].slice(0, MAX_MISSIONS);
    this._selectedMissionId = mission.id;

    await this._persistMission(mission);
    await this._recordTimeline({
      missionId: mission.id,
      missionName: mission.name,
      category: MISSION_ACTIVITY_CATEGORIES.MISSION_CREATED,
      summary: `Mission "${mission.name}" created (${mission.status} · ${mission.priority} priority).`,
    });

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_CREATED, { mission });
    return { ok: true, mission };
  }

  /**
   * Update mission metadata (name, description, priority, or status).
   * @param {string} missionId
   * @param {{ name?: string, description?: string, priority?: string, status?: string }} patch
   */
  async updateMission(missionId, patch = {}) {
    const mission = this._missions.find((m) => m.id === missionId);
    if (!mission) {
      return { ok: false, error: `Mission "${missionId}" not found.` };
    }

    const prevStatus = mission.status;
    let changed = false;

    if (typeof patch.name === 'string') {
      const cleanName = sanitizeText(patch.name, 90);
      if (!cleanName) return { ok: false, error: 'Mission Name cannot be empty.' };
      if (cleanName !== mission.name) {
        mission.name = cleanName;
        changed = true;
      }
    }

    if (typeof patch.description === 'string') {
      const cleanDesc = sanitizeText(patch.description, 300);
      if (cleanDesc !== mission.description) {
        mission.description = cleanDesc;
        changed = true;
      }
    }

    if (patch.priority && VALID_MISSION_PRIORITIES.has(patch.priority) && patch.priority !== mission.priority) {
      mission.priority = patch.priority;
      changed = true;
    }

    if (patch.status && VALID_MISSION_STATUSES.has(patch.status) && patch.status !== mission.status) {
      mission.status = patch.status;
      changed = true;
    }

    if (!changed) {
      return { ok: true, mission, unchanged: true };
    }

    mission.updatedAt = new Date().toISOString();
    await this._persistMission(mission);

    if (mission.status !== prevStatus) {
      const cat =
        mission.status === MISSION_STATUSES.COMPLETED
          ? MISSION_ACTIVITY_CATEGORIES.MISSION_COMPLETED
          : mission.status === MISSION_STATUSES.CANCELLED
            ? MISSION_ACTIVITY_CATEGORIES.MISSION_CANCELLED
            : MISSION_ACTIVITY_CATEGORIES.STATUS_CHANGED;

      await this._recordTimeline({
        missionId: mission.id,
        missionName: mission.name,
        category: cat,
        summary: `Mission "${mission.name}" status changed: ${prevStatus} → ${mission.status}.`,
      });

      this.eventManager.emit(SYSTEM_EVENTS.MISSION_STATUS_CHANGED, {
        mission,
        previousStatus: prevStatus,
        currentStatus: mission.status,
      });

      if (mission.status === MISSION_STATUSES.COMPLETED) {
        this.eventManager.emit(SYSTEM_EVENTS.MISSION_COMPLETED, { mission });
      } else if (mission.status === MISSION_STATUSES.CANCELLED) {
        this.eventManager.emit(SYSTEM_EVENTS.MISSION_CANCELLED, { mission });
      }
    } else {
      await this._recordTimeline({
        missionId: mission.id,
        missionName: mission.name,
        category: MISSION_ACTIVITY_CATEGORIES.MISSION_UPDATED,
        summary: `Mission "${mission.name}" details updated (${mission.priority} priority).`,
      });
      this.eventManager.emit(SYSTEM_EVENTS.MISSION_UPDATED, { mission });
    }

    this._syncState();
    return { ok: true, mission };
  }

  /**
   * Add a new objective to an existing mission and recompute progress.
   * @param {string} missionId
   * @param {{ title: string, status?: string }} spec
   */
  async addObjective(missionId, spec = {}) {
    const mission = this._missions.find((m) => m.id === missionId);
    if (!mission) return { ok: false, error: `Mission "${missionId}" not found.` };

    const title = sanitizeText(spec.title, 120);
    if (!title) return { ok: false, error: 'Objective title is required.' };

    const status = VALID_OBJECTIVE_STATUSES.has(spec.status) ? spec.status : OBJECTIVE_STATUSES.PENDING;
    const nowIso = new Date().toISOString();
    this._counter += 1;

    const objective = {
      id: `OBJ-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      title,
      status,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const prevPct = mission.progress?.progressPct ?? 0;
    mission.objectives = [...mission.objectives, objective];
    mission.progress = computeMissionProgress(mission.objectives);
    mission.updatedAt = nowIso;

    await this._persistMission(mission);
    await this._recordTimeline({
      missionId: mission.id,
      missionName: mission.name,
      category: MISSION_ACTIVITY_CATEGORIES.OBJECTIVE_UPDATED,
      summary: `Added objective "${objective.title}" (${objective.status}) to "${mission.name}".`,
    });

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_OBJECTIVE_ADDED, { mission, objective });
    if (mission.progress.progressPct !== prevPct) {
      this.eventManager.emit(SYSTEM_EVENTS.MISSION_PROGRESS_CHANGED, {
        mission,
        previousPct: prevPct,
        progressPct: mission.progress.progressPct,
      });
    }
    return { ok: true, mission, objective };
  }

  /**
   * Update an objective's status and automatically update mission progress.
   * @param {string} missionId
   * @param {string} objectiveId
   * @param {string} nextStatus
   */
  async updateObjectiveStatus(missionId, objectiveId, nextStatus) {
    const mission = this._missions.find((m) => m.id === missionId);
    if (!mission) return { ok: false, error: `Mission "${missionId}" not found.` };
    if (!VALID_OBJECTIVE_STATUSES.has(nextStatus)) {
      return { ok: false, error: `Unsupported objective status "${nextStatus}".` };
    }

    const objective = mission.objectives.find((o) => o.id === objectiveId);
    if (!objective) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const prevObjStatus = objective.status;
    if (prevObjStatus === nextStatus) return { ok: true, mission, objective, unchanged: true };

    const prevPct = mission.progress?.progressPct ?? 0;
    const nowIso = new Date().toISOString();
    objective.status = nextStatus;
    objective.updatedAt = nowIso;
    mission.progress = computeMissionProgress(mission.objectives);
    mission.updatedAt = nowIso;

    await this._persistMission(mission);
    await this._recordTimeline({
      missionId: mission.id,
      missionName: mission.name,
      category: MISSION_ACTIVITY_CATEGORIES.OBJECTIVE_UPDATED,
      summary: `Objective "${objective.title}": ${prevObjStatus} → ${nextStatus} (${mission.progress.progressPct}% complete).`,
    });

    this.eventManager.emit(SYSTEM_EVENTS.MISSION_OBJECTIVE_UPDATED, {
      mission,
      objective,
      previousStatus: prevObjStatus,
      currentStatus: nextStatus,
    });

    if (mission.progress.progressPct !== prevPct) {
      await this._recordTimeline({
        missionId: mission.id,
        missionName: mission.name,
        category: MISSION_ACTIVITY_CATEGORIES.PROGRESS_CHANGED,
        summary: `Mission "${mission.name}" progress updated: ${prevPct}% → ${mission.progress.progressPct}%.`,
      });
      this.eventManager.emit(SYSTEM_EVENTS.MISSION_PROGRESS_CHANGED, {
        mission,
        previousPct: prevPct,
        progressPct: mission.progress.progressPct,
      });
    }

    this._syncState();
    return { ok: true, mission, objective };
  }

  async completeMission(missionId) {
    return this.updateMission(missionId, { status: MISSION_STATUSES.COMPLETED });
  }

  async cancelMission(missionId) {
    return this.updateMission(missionId, { status: MISSION_STATUSES.CANCELLED });
  }

  async deleteMission(missionId) {
    const existing = this._missions.find((m) => m.id === missionId);
    if (!existing) return { ok: false, error: `Mission "${missionId}" not found.` };

    this._missions = this._missions.filter((m) => m.id !== missionId);
    if (this._selectedMissionId === missionId) {
      this._selectedMissionId = this._missions[0]?.id || null;
    }

    if (this.storageService) {
      try {
        await this.storageService.deleteRecord(STORAGE_STORES.MISSION_RECORDS, missionId);
      } catch {
        // Non-fatal
      }
    }

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_DELETED, { missionId, missionName: existing.name });
    return { ok: true };
  }

  selectMission(missionId) {
    const exists = this._missions.some((m) => m.id === missionId);
    this._selectedMissionId = exists ? missionId : null;
    this._syncState();
    return this.getMission(this._selectedMissionId);
  }

  getMission(missionId) {
    return this._missions.find((m) => m.id === missionId) || null;
  }

  getMissions({ status = 'all' } = {}) {
    if (!status || status === 'all') return this._missions.slice();
    return this._missions.filter((m) => m.status === status);
  }

  /**
   * Filter Mission Activity Timeline by mission, category, and search query.
   * @param {{ missionId?: string, category?: string, search?: string }} [filter]
   */
  getTimeline({ missionId = 'all', category = 'all', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    return this._timeline.filter((entry) => {
      if (missionId && missionId !== 'all' && entry.missionId !== missionId) return false;
      if (category && category !== 'all' && entry.category !== category) return false;
      if (q) {
        const hay = `${entry.missionName} ${entry.category} ${entry.summary} ${entry.relatedNotificationId || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  async clearTimeline() {
    this._timeline = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.MISSION_TIMELINE);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_TIMELINE_UPDATED, { cleared: true, count: 0 });
    return true;
  }

  getStats() {
    const counts = {
      total: this._missions.length,
      draft: 0,
      active: 0,
      paused: 0,
      completed: 0,
      cancelled: 0,
      averageProgressPct: 0,
    };
    let pctSum = 0;
    for (const m of this._missions) {
      if (m.status === MISSION_STATUSES.DRAFT) counts.draft += 1;
      else if (m.status === MISSION_STATUSES.ACTIVE) counts.active += 1;
      else if (m.status === MISSION_STATUSES.PAUSED) counts.paused += 1;
      else if (m.status === MISSION_STATUSES.COMPLETED) counts.completed += 1;
      else if (m.status === MISSION_STATUSES.CANCELLED) counts.cancelled += 1;
      pctSum += Number(m.progress?.progressPct || 0);
    }
    if (counts.total > 0) {
      counts.averageProgressPct = Math.round(pctSum / counts.total);
    }
    return counts;
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  async _recordTimeline({ missionId, missionName, category, summary, relatedNotificationId = null }) {
    this._counter += 1;
    const entry = {
      id: `MTL-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      missionId: sanitizeText(missionId, 48),
      missionName: sanitizeText(missionName, 90),
      category: sanitizeText(category, 48),
      summary: sanitizeText(summary, 240),
      relatedNotificationId: relatedNotificationId ? sanitizeText(relatedNotificationId, 64) : null,
      timestamp: new Date().toISOString(),
    };

    this._timeline = [entry, ...this._timeline].slice(0, MAX_TIMELINE_ENTRIES);

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.MISSION_TIMELINE, entry);
        await this.storageService.enforceRetention(STORAGE_STORES.MISSION_TIMELINE, MAX_TIMELINE_ENTRIES);
      } catch {
        // Non-fatal
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.MISSION_TIMELINE_UPDATED, { entry, count: this._timeline.length });
    return entry;
  }

  async _persistMission(mission) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.MISSION_RECORDS, mission);
    } catch {
      // Non-fatal
    }
  }

  async _loadPersistedData() {
    if (!this.storageService) return;
    try {
      const savedMissions = await this.storageService.getAllRecords(STORAGE_STORES.MISSION_RECORDS);
      if (Array.isArray(savedMissions)) {
        this._missions = savedMissions
          .filter((m) => m && typeof m.id === 'string' && typeof m.name === 'string')
          .map((m) => ({
            ...m,
            objectives: Array.isArray(m.objectives) ? m.objectives : [],
            progress: computeMissionProgress(m.objectives),
          }))
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
          .slice(0, MAX_MISSIONS);
        this._selectedMissionId = this._missions[0]?.id || null;
      }
    } catch {
      this._missions = [];
    }

    try {
      const savedTimeline = await this.storageService.getAllRecords(STORAGE_STORES.MISSION_TIMELINE);
      if (Array.isArray(savedTimeline)) {
        this._timeline = savedTimeline
          .filter((t) => t && typeof t.id === 'string' && typeof t.summary === 'string')
          .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
          .slice(0, MAX_TIMELINE_ENTRIES);
      }
    } catch {
      this._timeline = [];
    }
  }

  _attachNotificationLinkListener() {
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.NOTIFICATION_CREATED, (notif) => {
        if (!notif || notif.category !== 'Mission' || !notif.relatedRecordId) return;
        const mission = this.getMission(notif.relatedRecordId);
        if (!mission) return;
        void this._recordTimeline({
          missionId: mission.id,
          missionName: mission.name,
          category: MISSION_ACTIVITY_CATEGORIES.NOTIFICATION_LINKED,
          summary: `Notification [${notif.priority}]: ${notif.title}`,
          relatedNotificationId: notif.id,
        });
      })
    );
  }

  _registerMissionAgent() {
    if (!this.communicationProtocol) return;
    this.communicationProtocol.registerAgent(
      {
        id: 'mission-updates',
        name: 'Mission Updates Agent',
        type: 'mission',
        description: 'Manages local personal productivity & simulation mission updates, objectives, progress, and activity timeline.',
        capabilities: ['mission-crud', 'objective-progress', 'activity-timeline'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this._missions.length} mission(s)`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        const snapshot = {
          stats: this.getStats(),
          missions: this._missions.slice(0, 10).map((m) => ({
            id: m.id,
            name: m.name,
            status: m.status,
            priority: m.priority,
            progressPct: m.progress?.progressPct ?? 0,
          })),
        };
        ack('Mission Updates Agent processed request');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'mission-updates') {
          this.communicationProtocol.sendMessage({
            senderId: 'mission-updates',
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
    const stats = this.getStats();
    this.stateManager.updateSlice('missions', {
      initialized: this._initialized,
      records: this._missions.map((m) => ({ ...m, objectives: m.objectives.slice(), progress: { ...m.progress } })),
      selectedMissionId: this._selectedMissionId,
      timeline: this._timeline.slice(),
      stats,
      lastError: null,
    });

    if (this.communicationProtocol?.registry?.getAgent('mission-updates')) {
      this.communicationProtocol.updateAgentStatus(
        'mission-updates',
        AGENT_STATES.ONLINE,
        `${stats.active} active · ${stats.total} total`
      );
    }
  }
}
