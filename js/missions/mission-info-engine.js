/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Information Engine (Phase 05 — Milestone 01)
 *
 * Centralized, local-first Mission Information Management System for personal
 * productivity and simulations (NOT real-world combat coordination).
 *
 * Unifies and extends Phase 04's MissionUpdateManager with:
 * - Full Phase 05 v2 mission schema (Category, Priority, Status, Start/Due Dates,
 *   Location, Tags, Notes, Objectives preview, Progress, Metadata)
 * - Custom user-defined categories (persisted in LocalStorage)
 * - Strict status transition validation (Draft/Active/Paused/Completed/Cancelled)
 * - Duplicate Mission support with guaranteed unique Mission IDs
 * - Search, multi-axis Filter (Category/Priority/Status), and Sort (Date/Priority/Updated)
 * - Real-data Mission Dashboard statistics (zero fabricated counts)
 * - Safe migration of Phase 04 v1 records in IndexedDB (mission_records & mission_timeline)
 * - Full integration with EventManager, NotificationEngine, InformationSharing & Agent Bus
 */

import {
  AGENT_STATES,
  DEFAULT_MISSION_CATEGORIES,
  MESSAGE_TYPES,
  MISSION_ACTIVITY_CATEGORIES,
  MISSION_STATUSES,
  OBJECTIVE_STATUSES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import {
  MISSION_SCHEMA_VERSION,
  computeMissionDashboardStats,
  computeMissionProgress,
  migrateMissionRecord,
  queryMissionList,
  validateMissionInput,
  validateStatusTransition,
} from './mission-schema.js';

export const MODULE_META = Object.freeze({
  name: 'MissionInformationEngine',
  milestone: 'Phase 05 — Milestone 01',
  implemented: true,
});

const VALID_OBJECTIVE_STATUSES = new Set(Object.values(OBJECTIVE_STATUSES));
const MAX_MISSIONS = 200;
const MAX_TIMELINE_ENTRIES = 300;

export class MissionInformationEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('../communication/communication-protocol.js').AgentCommunicationProtocol | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null, communicationProtocol = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;

    this._initialized = false;
    this._loading = false;
    this._missions = [];
    this._timeline = [];
    this._customCategories = [];
    this._selectedMissionId = null;
    this._lastError = null;
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;
    this._loading = true;
    this._syncState();

    this._loadCustomCategories();
    await this._loadPersistedData();
    this._registerMissionAgent();
    this._attachNotificationLinkListener();

    this._loading = false;
    this._syncState();
  }

  // ---- Categories ----

  getCategories() {
    const merged = [...DEFAULT_MISSION_CATEGORIES];
    for (const c of this._customCategories) {
      if (!merged.some((existing) => existing.toLowerCase() === c.toLowerCase())) {
        merged.push(c);
      }
    }
    return merged;
  }

  getCustomCategories() {
    return this._customCategories.slice();
  }

  addCustomCategory(rawName) {
    const clean = sanitizeText(rawName, 40);
    if (!clean) {
      return { ok: false, error: 'Category name is required.' };
    }
    if (/<script\b|javascript:/i.test(String(rawName || ''))) {
      return { ok: false, error: 'Invalid characters in category name.' };
    }
    if (this.getCategories().some((c) => c.toLowerCase() === clean.toLowerCase())) {
      return { ok: false, error: `Category "${clean}" already exists.` };
    }
    if (this._customCategories.length >= 20) {
      return { ok: false, error: 'Maximum of 20 custom categories reached.' };
    }

    this._customCategories.push(clean);
    this._saveCustomCategories();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_CATEGORIES_UPDATED, {
      categories: this.getCategories(),
      added: clean,
    });
    return { ok: true, category: clean, categories: this.getCategories() };
  }

  removeCustomCategory(name) {
    const target = String(name || '').trim().toLowerCase();
    const before = this._customCategories.length;
    this._customCategories = this._customCategories.filter((c) => c.toLowerCase() !== target);
    if (this._customCategories.length === before) {
      return { ok: false, error: 'Built-in categories cannot be deleted or category was not found.' };
    }
    this._saveCustomCategories();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_CATEGORIES_UPDATED, {
      categories: this.getCategories(),
      removed: name,
    });
    return { ok: true, categories: this.getCategories() };
  }

  // ---- Mission CRUD & Lifecycle ----

  /**
   * Create a new validated mission record with guaranteed unique ID.
   * @param {Record<string, unknown>} spec
   */
  async createMission(spec = {}) {
    const checked = validateMissionInput(spec, { allowedCategories: this.getCategories(), partial: false });
    if (!checked.valid) {
      this._lastError = checked.error;
      this._syncState();
      return { ok: false, error: checked.error };
    }

    const d = checked.data;
    const nowIso = new Date().toISOString();
    const id = this._generateUniqueId('MSN');

    const initialObjectives = [];
    if (Array.isArray(spec.objectives)) {
      for (const rawObj of spec.objectives.slice(0, 25)) {
        const title = sanitizeText(typeof rawObj === 'string' ? rawObj : rawObj?.title, 120);
        if (!title) continue;
        initialObjectives.push({
          id: this._generateUniqueId('OBJ'),
          title,
          status: VALID_OBJECTIVE_STATUSES.has(rawObj?.status) ? rawObj.status : OBJECTIVE_STATUSES.PENDING,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    const mission = {
      id,
      name: d.name,
      description: d.description,
      category: d.category,
      priority: d.priority,
      status: d.status,
      createdAt: nowIso,
      updatedAt: nowIso,
      startDate: d.startDate,
      dueDate: d.dueDate,
      location: d.location,
      tags: d.tags,
      notes: d.notes,
      objectives: initialObjectives,
      progress: computeMissionProgress(initialObjectives),
      metadata: {
        schemaVersion: MISSION_SCHEMA_VERSION,
        duplicatedFrom: spec.duplicatedFrom ? sanitizeText(spec.duplicatedFrom, 64) : null,
        source: 'ARCANIS',
        migratedAt: null,
      },
    };

    // Add custom category automatically if user typed a new valid one
    if (!this.getCategories().some((c) => c.toLowerCase() === mission.category.toLowerCase())) {
      this._customCategories.push(mission.category);
      this._saveCustomCategories();
    }

    this._missions = [mission, ...this._missions].slice(0, MAX_MISSIONS);
    this._selectedMissionId = mission.id;
    this._lastError = null;

    await this._persistMission(mission);
    await this._recordTimeline({
      missionId: mission.id,
      missionName: mission.name,
      category: MISSION_ACTIVITY_CATEGORIES.MISSION_CREATED,
      summary: `Mission "${mission.name}" created [${mission.category} · ${mission.status} · ${mission.priority}].`,
    });

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_CREATED, { mission });
    return { ok: true, mission };
  }

  /**
   * Edit an existing mission record with input & status transition validation.
   * @param {string} missionId
   * @param {Record<string, unknown>} patch
   */
  async updateMission(missionId, patch = {}) {
    const mission = this._missions.find((m) => m.id === missionId);
    if (!mission) {
      return { ok: false, error: `Mission "${missionId}" not found.` };
    }

    const checked = validateMissionInput(patch, { allowedCategories: this.getCategories(), partial: true });
    if (!checked.valid) {
      this._lastError = checked.error;
      this._syncState();
      return { ok: false, error: checked.error };
    }

    const d = checked.data;

    // Cross-validate effective startDate & dueDate
    const nextStart = d.startDate !== undefined ? d.startDate : mission.startDate;
    const nextDue = d.dueDate !== undefined ? d.dueDate : mission.dueDate;
    if (nextStart && nextDue && nextDue < nextStart) {
      const err = 'Due Date cannot be earlier than Start Date.';
      this._lastError = err;
      this._syncState();
      return { ok: false, error: err };
    }

    // Enforce valid status transitions
    const prevStatus = mission.status;
    if (d.status !== undefined && d.status !== prevStatus) {
      const transition = validateStatusTransition(prevStatus, d.status);
      if (!transition.valid) {
        this._lastError = transition.error;
        this._syncState();
        return { ok: false, error: transition.error };
      }
    }

    let changed = false;
    const fields = ['name', 'description', 'category', 'priority', 'status', 'startDate', 'dueDate', 'location', 'notes'];
    for (const f of fields) {
      if (d[f] !== undefined && d[f] !== mission[f]) {
        mission[f] = d[f];
        changed = true;
      }
    }
    if (d.tags !== undefined) {
      const prevTags = JSON.stringify(mission.tags || []);
      const nextTags = JSON.stringify(d.tags);
      if (prevTags !== nextTags) {
        mission.tags = d.tags;
        changed = true;
      }
    }

    if (!changed) {
      return { ok: true, mission, unchanged: true };
    }

    mission.updatedAt = new Date().toISOString();
    this._lastError = null;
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
        summary: `Mission "${mission.name}" updated (${mission.category} · ${mission.priority}).`,
      });
      this.eventManager.emit(SYSTEM_EVENTS.MISSION_UPDATED, { mission });
    }

    this._syncState();
    return { ok: true, mission };
  }

  /**
   * Duplicate an existing mission into a fresh Draft copy with a new unique Mission ID.
   * @param {string} missionId
   */
  async duplicateMission(missionId) {
    const src = this._missions.find((m) => m.id === missionId);
    if (!src) {
      return { ok: false, error: `Mission "${missionId}" not found.` };
    }

    const copyName = sanitizeText(`${src.name} (Copy)`, 100);
    const res = await this.createMission({
      name: copyName,
      description: src.description,
      category: src.category,
      priority: src.priority,
      status: MISSION_STATUSES.DRAFT,
      startDate: src.startDate,
      dueDate: src.dueDate,
      location: src.location,
      tags: Array.isArray(src.tags) ? [...src.tags] : [],
      notes: src.notes,
      objectives: (src.objectives || []).map((o) => ({ title: o.title, status: OBJECTIVE_STATUSES.PENDING })),
      duplicatedFrom: src.id,
    });

    if (res.ok) {
      this.eventManager.emit(SYSTEM_EVENTS.MISSION_DUPLICATED, {
        sourceMissionId: src.id,
        mission: res.mission,
      });
    }
    return res;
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
      } catch (err) {
        this._lastError = err?.message || 'Unable to delete mission from storage.';
      }
    }

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.MISSION_DELETED, {
      missionId,
      missionName: existing.name,
    });
    return { ok: true, deletedId: missionId };
  }

  /**
   * Synchronize a mission's objective summary & overall progress from Milestone 02's
   * ObjectiveTrackingEngine without overwriting manually maintained mission fields.
   * Empty objectives cleanly yield 0% (never false 100%).
   * @param {string} missionId
   * @param {Array<{ id: string, title: string, status: string, progressPct: number, isBlocked?: boolean }>} trackedObjectives
   */
  async syncObjectivesFromTracker(missionId, trackedObjectives = []) {
    const mission = this._missions.find((m) => m.id === missionId);
    if (!mission) return null;

    const list = Array.isArray(trackedObjectives) ? trackedObjectives : [];
    const active = list.filter((o) => o.status !== 'Cancelled');
    const total = active.length;
    let completed = 0;
    let inProgress = 0;
    let blocked = 0;
    let pctSum = 0;

    for (const o of active) {
      if (o.status === 'Completed') completed += 1;
      else if (o.status === 'In Progress') inProgress += 1;
      if (o.isBlocked) blocked += 1;
      pctSum += Number(o.progressPct || 0);
    }

    const prevPct = mission.progress?.progressPct ?? 0;
    const progressPct = total > 0 ? Math.round(pctSum / total) : 0;

    mission.objectives = list.map((o) => ({ ...o }));
    mission.progress = {
      totalObjectives: total,
      completedObjectives: completed,
      inProgressObjectives: inProgress,
      blockedObjectives: blocked,
      remainingObjectives: Math.max(0, total - completed),
      progressPct,
      source: 'objective-tracker',
    };
    mission.updatedAt = new Date().toISOString();

    await this._persistMission(mission);
    this._syncState();

    if (progressPct !== prevPct) {
      this.eventManager.emit(SYSTEM_EVENTS.MISSION_PROGRESS_CHANGED, {
        mission,
        previousPct: prevPct,
        progressPct,
      });
    }
    return mission;
  }

  // ---- Objectives Support (Preserved for Phase 04 & Ready for Phase 05 Milestone 02) ----

  async addObjective(missionId, spec = {}) {
    const mission = this._missions.find((m) => m.id === missionId);
    if (!mission) return { ok: false, error: `Mission "${missionId}" not found.` };

    const title = sanitizeText(spec.title, 120);
    if (!title) return { ok: false, error: 'Objective title is required.' };

    const status = VALID_OBJECTIVE_STATUSES.has(spec.status) ? spec.status : OBJECTIVE_STATUSES.PENDING;
    const nowIso = new Date().toISOString();

    const objective = {
      id: this._generateUniqueId('OBJ'),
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

  // ---- Querying, Selection, Timeline & Dashboard Stats ----

  selectMission(missionId) {
    const exists = this._missions.some((m) => m.id === missionId);
    this._selectedMissionId = exists ? missionId : null;
    this._syncState();
    return this.getMission(this._selectedMissionId);
  }

  getMission(missionId) {
    return this._missions.find((m) => m.id === missionId) || null;
  }

  getMissions(query = {}) {
    return queryMissionList(this._missions, query);
  }

  queryMissions(query = {}) {
    return queryMissionList(this._missions, query);
  }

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
    return computeMissionDashboardStats(this._missions);
  }

  getDashboardStats() {
    return computeMissionDashboardStats(this._missions);
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal Helpers ----

  _generateUniqueId(prefix) {
    const existingIds = new Set(this._missions.map((m) => m.id));
    let candidate = '';
    do {
      this._counter += 1;
      const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
      candidate = `${prefix}-${Date.now().toString(36).toUpperCase()}-${this._counter}${rand}`;
    } while (existingIds.has(candidate));
    return candidate;
  }

  async _recordTimeline({ missionId, missionName, category, summary, relatedNotificationId = null }) {
    this._counter += 1;
    const entry = {
      id: `MTL-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      missionId: sanitizeText(missionId, 64),
      missionName: sanitizeText(missionName, 100),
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
    } catch (err) {
      this._lastError = err?.message || 'Unable to persist mission record.';
    }
  }

  async _loadPersistedData() {
    if (!this.storageService) return;
    try {
      const savedMissions = await this.storageService.getAllRecords(STORAGE_STORES.MISSION_RECORDS);
      if (Array.isArray(savedMissions)) {
        const seen = new Set();
        const migrated = [];
        for (const raw of savedMissions) {
          const rec = migrateMissionRecord(raw);
          if (!rec || seen.has(rec.id)) continue;
          seen.add(rec.id);
          migrated.push(rec);
          // Persist safely migrated v1 -> v2 records transparently
          if (raw?.metadata?.schemaVersion !== MISSION_SCHEMA_VERSION) {
            void this._persistMission(rec);
          }
        }
        this._missions = migrated
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
          .slice(0, MAX_MISSIONS);
        this._selectedMissionId = this._missions[0]?.id || null;
      }
    } catch (err) {
      this._lastError = err?.message || 'Unable to load persisted missions.';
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

  _loadCustomCategories() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.MISSION_CUSTOM_CATEGORIES, []);
    if (Array.isArray(saved)) {
      this._customCategories = saved
        .map((c) => sanitizeText(c, 40))
        .filter((c) => c && !DEFAULT_MISSION_CATEGORIES.some((d) => d.toLowerCase() === c.toLowerCase()))
        .slice(0, 20);
    }
  }

  _saveCustomCategories() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.MISSION_CUSTOM_CATEGORIES, this._customCategories);
    } catch {
      // Non-fatal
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
    if (this.communicationProtocol.registry?.getAgent('mission-updates')) return;

    this.communicationProtocol.registerAgent(
      {
        id: 'mission-updates',
        name: 'Mission Information Agent',
        type: 'mission',
        description: 'Manages local personal productivity & simulation mission records, categories, status transitions, and activity timeline.',
        capabilities: ['mission-crud', 'mission-search', 'mission-duplicate', 'objective-preview', 'activity-timeline'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this._missions.length} mission(s)`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        const snapshot = {
          stats: this.getStats(),
          categories: this.getCategories(),
          missions: this._missions.slice(0, 10).map((m) => ({
            id: m.id,
            name: m.name,
            category: m.category,
            status: m.status,
            priority: m.priority,
            dueDate: m.dueDate,
            progressPct: m.progress?.progressPct ?? 0,
          })),
        };
        ack('Mission Information Agent processed request');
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
      loading: this._loading,
      records: this._missions.map((m) => ({
        ...m,
        tags: Array.isArray(m.tags) ? [...m.tags] : [],
        objectives: Array.isArray(m.objectives) ? [...m.objectives] : [],
        progress: { ...m.progress },
        metadata: { ...m.metadata },
      })),
      categories: this.getCategories(),
      customCategories: this.getCustomCategories(),
      selectedMissionId: this._selectedMissionId,
      timeline: this._timeline.slice(),
      stats,
      lastError: this._lastError,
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
