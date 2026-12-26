/**
 * ARCANIS — The Arcane Vision Engine
 * Objective Tracking Engine (Phase 05 — Milestone 02)
 *
 * Centralized Objective Tracking System integrated with Milestone 01
 * MissionInformationEngine, IndexedDB (objectives & objective_timeline),
 * NotificationEngine, and AgentCommunicationProtocol.
 *
 * Capabilities:
 * - Objective CRUD strictly validated against existing missions
 * - Sub-objective CRUD, reordering & completion
 * - Checklist CRUD, reordering, completion & configurable progress contribution
 * - Deterministic Progress Tracking Engine (Manual / Automatic / Hybrid) + history
 * - Dependency Graph with DFS circular dependency prevention & blocked detection
 * - Local-timezone Overdue & Upcoming deadline detection with deduped notifications
 * - Automatic Mission Progress Synchronization (empty mission = 0%, never false 100%)
 * - Referential integrity cleanup on MISSION_DELETED & legacy inline objective migration
 */

import {
  AGENT_STATES,
  MESSAGE_TYPES,
  OBJECTIVE_TIMELINE_CATEGORIES,
  OBJECTIVE_TRACKING_STATUSES,
  PROGRESS_CALC_MODES,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { normalizeMissionPriority, parseOptionalDate } from './mission-schema.js';
import {
  OBJECTIVE_SCHEMA_VERSION,
  addLocalDaysIso,
  calculateObjectiveProgress,
  classifyObjectiveDeadline,
  computeDependencyState,
  computeObjectiveDashboardStats,
  getLocalTodayIso,
  migrateObjectiveRecord,
  normalizeObjectiveStatus,
  normalizeProgressPolicy,
  queryObjectiveList,
  validateObjectiveInput,
  validateObjectiveStatusTransition,
  wouldCreateDependencyCycle,
} from './objective-schema.js';

export const MODULE_META = Object.freeze({
  name: 'ObjectiveTrackingEngine',
  milestone: 'Phase 05 — Milestone 02',
  implemented: true,
});

const MAX_OBJECTIVES = 500;
const MAX_TIMELINE_ENTRIES = 400;
const MAX_PROGRESS_HISTORY = 30;
const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

export class ObjectiveTrackingEngine {
  /**
   * @param {{
   *   missionEngine: import('./mission-info-engine.js').MissionInformationEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('../communication/communication-protocol.js').AgentCommunicationProtocol | null,
   * }} deps
   */
  constructor({ missionEngine, stateManager, eventManager, storageService = null, communicationProtocol = null }) {
    this.missionEngine = missionEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;

    this._initialized = false;
    this._loading = false;
    this._objectives = [];
    this._timeline = [];
    this._selectedObjectiveId = null;
    this._lastError = null;
    this._counter = 0;
    this._emittedDeadlineKeys = new Set();
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;
    this._loading = true;
    this._syncState();

    await this._loadPersistedData();
    await this._migrateLegacyMissionObjectives();
    this._attachMissionLifecycleListeners();
    this._registerAgent();
    this._syncAllMissionProgress();
    this.evaluateDeadlines();

    this._loading = false;
    this._syncState();
  }

  // ---- Objective CRUD ----

  /**
   * Create a new objective strictly associated with an existing mission.
   * @param {Record<string, unknown>} spec
   */
  async createObjective(spec = {}) {
    const checked = validateObjectiveInput(spec, { partial: false });
    if (!checked.valid) {
      this._lastError = checked.error;
      this._syncState();
      return { ok: false, error: checked.error };
    }

    const d = checked.data;
    const parentMission = this.missionEngine?.getMission(d.missionId);
    if (!parentMission) {
      const err = `Associated Mission "${d.missionId}" does not exist. Select a valid mission first.`;
      this._lastError = err;
      this._syncState();
      return { ok: false, error: err };
    }

    const nowIso = new Date().toISOString();
    const id = this._generateUniqueId('OBJ');
    const policy = normalizeProgressPolicy(d.progressPolicy);
    const completedAt = d.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED ? nowIso : null;

    const obj = {
      id,
      missionId: parentMission.id,
      name: d.name,
      description: d.description,
      category: d.category,
      priority: d.priority,
      status: d.status,
      createdAt: nowIso,
      updatedAt: nowIso,
      startDate: d.startDate,
      dueDate: d.dueDate,
      completedAt,
      progressPolicy: policy,
      progressPct: 0,
      progressHistory: [],
      notes: d.notes,
      tags: d.tags,
      subObjectives: [],
      checklist: [],
      dependencies: [],
      enforceDependencies: Boolean(d.enforceDependencies),
      schemaVersion: OBJECTIVE_SCHEMA_VERSION,
    };

    const calc = calculateObjectiveProgress(obj);
    obj.progressPct = calc.progressPct;
    obj.progressHistory = [{ progressPct: obj.progressPct, mode: policy.mode, reason: 'Objective created', timestamp: nowIso }];

    this._objectives = [obj, ...this._objectives].slice(0, MAX_OBJECTIVES);
    this._selectedObjectiveId = obj.id;
    this._lastError = null;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.CREATED,
      summary: `Created objective "${obj.name}" (${obj.status} · ${obj.priority} · ${policy.mode} progress).`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_CREATED, { objective: obj, mission: parentMission });
    this.evaluateDeadlines(obj.id);
    return { ok: true, objective: obj };
  }

  /**
   * Edit an existing objective (metadata, status, dates, priority, or progress policy).
   * @param {string} objectiveId
   * @param {Record<string, unknown>} patch
   */
  async updateObjective(objectiveId, patch = {}) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const checked = validateObjectiveInput(patch, { partial: true });
    if (!checked.valid) {
      this._lastError = checked.error;
      this._syncState();
      return { ok: false, error: checked.error };
    }

    const d = checked.data;
    const prevMissionId = obj.missionId;

    if (d.missionId !== undefined && d.missionId !== prevMissionId) {
      if (!this.missionEngine?.getMission(d.missionId)) {
        return { ok: false, error: `Target Mission "${d.missionId}" does not exist.` };
      }
    }

    const nextStart = d.startDate !== undefined ? d.startDate : obj.startDate;
    const nextDue = d.dueDate !== undefined ? d.dueDate : obj.dueDate;
    if (nextStart && nextDue && nextDue < nextStart) {
      const err = 'Objective Due Date cannot be earlier than Start Date.';
      this._lastError = err;
      this._syncState();
      return { ok: false, error: err };
    }

    const prevStatus = obj.status;
    const prevDue = obj.dueDate;
    const prevPct = obj.progressPct;

    if (d.status !== undefined && d.status !== prevStatus) {
      const trans = validateObjectiveStatusTransition(prevStatus, d.status);
      if (!trans.valid) {
        this._lastError = trans.error;
        this._syncState();
        return { ok: false, error: trans.error };
      }
      // Optional strict dependency enforcement check (never prevents editing other fields)
      if (d.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED && obj.enforceDependencies) {
        const depState = computeDependencyState(this._objectives, obj);
        if (depState.isBlocked) {
          const names = depState.unmetPrerequisites.map((p) => p.name).join(', ');
          const err = `Blocked by unmet prerequisites: ${names}. Complete them first or disable strict dependency enforcement.`;
          this._lastError = err;
          this._syncState();
          return { ok: false, error: err };
        }
      }
    }

    const nowIso = new Date().toISOString();
    let changed = false;
    for (const f of ['missionId', 'name', 'description', 'category', 'priority', 'status', 'startDate', 'dueDate', 'notes', 'enforceDependencies']) {
      if (d[f] !== undefined && d[f] !== obj[f]) {
        obj[f] = d[f];
        changed = true;
      }
    }
    if (d.tags !== undefined && JSON.stringify(d.tags) !== JSON.stringify(obj.tags || [])) {
      obj.tags = d.tags;
      changed = true;
    }
    if (d.progressPolicy !== undefined) {
      obj.progressPolicy = normalizeProgressPolicy({ ...obj.progressPolicy, ...d.progressPolicy });
      changed = true;
    }

    if (!changed) return { ok: true, objective: obj, unchanged: true };

    // Auto-record Completion Date when Completed; clear when reopened
    if (obj.status !== prevStatus) {
      if (obj.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED) {
        obj.completedAt = nowIso;
        if (obj.progressPolicy.mode === PROGRESS_CALC_MODES.MANUAL) {
          obj.progressPolicy.manualProgressPct = 100;
        }
      } else if (prevStatus === OBJECTIVE_TRACKING_STATUSES.COMPLETED) {
        obj.completedAt = null;
      }
    }

    this._recomputeProgress(obj, obj.status !== prevStatus ? `Status → ${obj.status}` : 'Objective updated', nowIso);
    obj.updatedAt = nowIso;
    this._lastError = null;

    await this._persistObjective(obj);

    if (obj.status !== prevStatus) {
      const cat =
        obj.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED
          ? OBJECTIVE_TIMELINE_CATEGORIES.COMPLETED
          : OBJECTIVE_TIMELINE_CATEGORIES.STATUS_CHANGED;
      await this._recordTimeline({
        objectiveId: obj.id,
        missionId: obj.missionId,
        objectiveName: obj.name,
        category: cat,
        summary: `Status changed: ${prevStatus} → ${obj.status}.`,
      });
      this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_STATUS_CHANGED, {
        objective: obj,
        previousStatus: prevStatus,
        currentStatus: obj.status,
      });
      if (obj.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED) {
        this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_COMPLETED, { objective: obj });
      } else if (obj.status === OBJECTIVE_TRACKING_STATUSES.CANCELLED) {
        this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_CANCELLED, { objective: obj });
      }
    }

    if (obj.dueDate !== prevDue) {
      await this._recordTimeline({
        objectiveId: obj.id,
        missionId: obj.missionId,
        objectiveName: obj.name,
        category: OBJECTIVE_TIMELINE_CATEGORIES.DEADLINE_CHANGED,
        summary: `Due date updated: ${prevDue || 'None'} → ${obj.dueDate || 'None'}.`,
      });
    }

    if (obj.progressPct !== prevPct) {
      this._emitProgressIfSignificant(obj, prevPct);
    }

    await this._syncMissionProgress(obj.missionId);
    if (prevMissionId !== obj.missionId) {
      await this._syncMissionProgress(prevMissionId);
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_UPDATED, { objective: obj });
    this.evaluateDeadlines(obj.id);
    return { ok: true, objective: obj };
  }

  async deleteObjective(objectiveId) {
    const existing = this._objectives.find((o) => o.id === objectiveId);
    if (!existing) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    this._objectives = this._objectives.filter((o) => o.id !== objectiveId);

    // Clean up any dangling dependency references pointing to the deleted objective
    for (const other of this._objectives) {
      if (Array.isArray(other.dependencies) && other.dependencies.includes(objectiveId)) {
        other.dependencies = other.dependencies.filter((d) => d !== objectiveId);
        other.updatedAt = new Date().toISOString();
        void this._persistObjective(other);
      }
    }

    if (this._selectedObjectiveId === objectiveId) {
      this._selectedObjectiveId = this._objectives[0]?.id || null;
    }

    if (this.storageService) {
      try {
        await this.storageService.deleteRecord(STORAGE_STORES.OBJECTIVES, objectiveId);
      } catch (err) {
        this._lastError = err?.message || 'Unable to delete objective from storage.';
      }
    }

    await this._syncMissionProgress(existing.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_DELETED, {
      objectiveId,
      missionId: existing.missionId,
      objectiveName: existing.name,
    });
    return { ok: true, deletedId: objectiveId };
  }

  // ---- Progress Tracking Engine ----

  async setManualProgress(objectiveId, progressPct) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const clamped = Math.max(0, Math.min(100, Math.round(Number(progressPct))));
    if (!Number.isFinite(clamped)) return { ok: false, error: 'Progress must be a number between 0 and 100.' };

    const prevPct = obj.progressPct;
    const nowIso = new Date().toISOString();
    obj.progressPolicy = normalizeProgressPolicy({
      ...obj.progressPolicy,
      mode: obj.progressPolicy.mode === PROGRESS_CALC_MODES.AUTOMATIC ? PROGRESS_CALC_MODES.MANUAL : obj.progressPolicy.mode,
      manualProgressPct: clamped,
    });

    this._recomputeProgress(obj, `Manual progress set to ${clamped}%`, nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.PROGRESS_UPDATED,
      summary: `Progress updated (${obj.progressPolicy.mode}): ${prevPct}% → ${obj.progressPct}%.`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this._emitProgressIfSignificant(obj, prevPct);
    return { ok: true, objective: obj };
  }

  async setProgressPolicy(objectiveId, policyPatch) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const prevPct = obj.progressPct;
    const nowIso = new Date().toISOString();
    obj.progressPolicy = normalizeProgressPolicy({ ...obj.progressPolicy, ...policyPatch });
    this._recomputeProgress(obj, `Progress mode → ${obj.progressPolicy.mode}`, nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.PROGRESS_UPDATED,
      summary: `Calculation policy switched to ${obj.progressPolicy.mode} (${obj.progressPct}%).`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    if (obj.progressPct !== prevPct) this._emitProgressIfSignificant(obj, prevPct);
    return { ok: true, objective: obj };
  }

  // ---- Sub-Objective Management ----

  async addSubObjective(objectiveId, spec = {}) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Parent Objective "${objectiveId}" not found.` };

    const name = sanitizeText(spec.name || '', 120);
    if (!name) return { ok: false, error: 'Sub-objective Name is required.' };
    if (SCRIPT_GUARD.test(String(spec.name || '')) || SCRIPT_GUARD.test(String(spec.description || ''))) {
      return { ok: false, error: 'Executable script content is not allowed.' };
    }

    const dueCheck = parseOptionalDate(spec.dueDate);
    if (!dueCheck.valid) return dueCheck;

    const nowIso = new Date().toISOString();
    const status = normalizeObjectiveStatus(spec.status, OBJECTIVE_TRACKING_STATUSES.NOT_STARTED);
    const sub = {
      id: this._generateUniqueId('SUB'),
      parentObjectiveId: obj.id,
      name,
      description: sanitizeText(spec.description || '', 300),
      status,
      priority: normalizeMissionPriority(spec.priority),
      dueDate: dueCheck.value,
      completedAt: status === OBJECTIVE_TRACKING_STATUSES.COMPLETED ? nowIso : null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const prevPct = obj.progressPct;
    obj.subObjectives = [...obj.subObjectives, sub];
    this._recomputeProgress(obj, `Added sub-objective "${sub.name}"`, nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.SUBOBJECTIVE_UPDATED,
      summary: `Added sub-objective "${sub.name}" (${sub.status}).`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_SUBOBJECTIVE_UPDATED, { objective: obj, subObjective: sub, action: 'added' });
    if (obj.progressPct !== prevPct) this._emitProgressIfSignificant(obj, prevPct);
    return { ok: true, objective: obj, subObjective: sub };
  }

  async updateSubObjective(objectiveId, subId, patch = {}) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Parent Objective "${objectiveId}" not found.` };

    const sub = obj.subObjectives.find((s) => s.id === subId);
    if (!sub) return { ok: false, error: `Sub-objective "${subId}" not found.` };

    // Prevent invalid parent-child reparenting / circular reference
    if (patch.parentObjectiveId && patch.parentObjectiveId !== obj.id) {
      return { ok: false, error: 'Invalid parent-child relationship: cannot reparent sub-objective to itself or another parent directly.' };
    }

    const nowIso = new Date().toISOString();
    if (typeof patch.name === 'string') {
      const clean = sanitizeText(patch.name, 120);
      if (!clean || SCRIPT_GUARD.test(patch.name)) return { ok: false, error: 'Invalid sub-objective name.' };
      sub.name = clean;
    }
    if (typeof patch.description === 'string') {
      if (SCRIPT_GUARD.test(patch.description)) return { ok: false, error: 'Invalid sub-objective description.' };
      sub.description = sanitizeText(patch.description, 300);
    }
    if (patch.priority !== undefined) sub.priority = normalizeMissionPriority(patch.priority);
    if (patch.dueDate !== undefined) {
      const check = parseOptionalDate(patch.dueDate);
      if (!check.valid) return check;
      sub.dueDate = check.value;
    }
    if (patch.status !== undefined) {
      const nextSt = normalizeObjectiveStatus(patch.status, '');
      if (!nextSt) return { ok: false, error: `Unsupported sub-objective status "${patch.status}".` };
      sub.status = nextSt;
      sub.completedAt = nextSt === OBJECTIVE_TRACKING_STATUSES.COMPLETED ? nowIso : null;
    }

    sub.updatedAt = nowIso;
    const prevPct = obj.progressPct;
    this._recomputeProgress(obj, `Sub-objective "${sub.name}" → ${sub.status}`, nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.SUBOBJECTIVE_UPDATED,
      summary: `Sub-objective "${sub.name}" updated (${sub.status} · Objective ${obj.progressPct}%).`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_SUBOBJECTIVE_UPDATED, { objective: obj, subObjective: sub, action: 'updated' });
    if (obj.progressPct !== prevPct) this._emitProgressIfSignificant(obj, prevPct);
    return { ok: true, objective: obj, subObjective: sub };
  }

  async deleteSubObjective(objectiveId, subId) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Parent Objective "${objectiveId}" not found.` };
    const before = obj.subObjectives.length;
    obj.subObjectives = obj.subObjectives.filter((s) => s.id !== subId);
    if (obj.subObjectives.length === before) return { ok: false, error: `Sub-objective "${subId}" not found.` };

    const nowIso = new Date().toISOString();
    this._recomputeProgress(obj, 'Sub-objective deleted', nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_SUBOBJECTIVE_UPDATED, { objective: obj, subId, action: 'deleted' });
    return { ok: true, objective: obj };
  }

  async reorderSubObjective(objectiveId, subId, direction) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Parent Objective "${objectiveId}" not found.` };
    const idx = obj.subObjectives.findIndex((s) => s.id === subId);
    if (idx < 0) return { ok: false, error: `Sub-objective "${subId}" not found.` };
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= obj.subObjectives.length) return { ok: true, objective: obj, unchanged: true };

    const arr = obj.subObjectives.slice();
    [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
    obj.subObjectives = arr;
    obj.updatedAt = new Date().toISOString();
    await this._persistObjective(obj);
    this._syncState();
    return { ok: true, objective: obj };
  }

  // ---- Checklist Management ----

  async addChecklistItem(objectiveId, text) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const clean = sanitizeText(text || '', 160);
    if (!clean || SCRIPT_GUARD.test(String(text || ''))) {
      return { ok: false, error: 'Valid checklist item text is required.' };
    }

    const nowIso = new Date().toISOString();
    const item = {
      id: this._generateUniqueId('CHK'),
      text: clean,
      completed: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const prevPct = obj.progressPct;
    obj.checklist = [...obj.checklist, item];
    this._recomputeProgress(obj, `Checklist item added`, nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.CHECKLIST_UPDATED,
      summary: `Added checklist item "${item.text}".`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_CHECKLIST_UPDATED, { objective: obj, item, action: 'added' });
    if (obj.progressPct !== prevPct) this._emitProgressIfSignificant(obj, prevPct);
    return { ok: true, objective: obj, item };
  }

  async updateChecklistItem(objectiveId, itemId, patch = {}) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const item = obj.checklist.find((c) => c.id === itemId);
    if (!item) return { ok: false, error: `Checklist item "${itemId}" not found.` };

    const nowIso = new Date().toISOString();
    if (typeof patch.text === 'string') {
      const clean = sanitizeText(patch.text, 160);
      if (!clean || SCRIPT_GUARD.test(patch.text)) return { ok: false, error: 'Invalid checklist item text.' };
      item.text = clean;
    }
    if (typeof patch.completed === 'boolean') {
      item.completed = patch.completed;
    }
    item.updatedAt = nowIso;

    const prevPct = obj.progressPct;
    this._recomputeProgress(obj, `Checklist "${item.text}" ${item.completed ? 'completed' : 'unchecked'}`, nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.CHECKLIST_UPDATED,
      summary: `Checklist "${item.text}" marked ${item.completed ? 'completed' : 'incomplete'} (Objective ${obj.progressPct}%).`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_CHECKLIST_UPDATED, { objective: obj, item, action: 'updated' });
    if (obj.progressPct !== prevPct) this._emitProgressIfSignificant(obj, prevPct);
    return { ok: true, objective: obj, item };
  }

  async deleteChecklistItem(objectiveId, itemId) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };
    const before = obj.checklist.length;
    obj.checklist = obj.checklist.filter((c) => c.id !== itemId);
    if (obj.checklist.length === before) return { ok: false, error: `Checklist item "${itemId}" not found.` };

    const nowIso = new Date().toISOString();
    this._recomputeProgress(obj, 'Checklist item deleted', nowIso);
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_CHECKLIST_UPDATED, { objective: obj, itemId, action: 'deleted' });
    return { ok: true, objective: obj };
  }

  async reorderChecklistItem(objectiveId, itemId, direction) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };
    const idx = obj.checklist.findIndex((c) => c.id === itemId);
    if (idx < 0) return { ok: false, error: `Checklist item "${itemId}" not found.` };
    const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= obj.checklist.length) return { ok: true, objective: obj, unchanged: true };

    const arr = obj.checklist.slice();
    [arr[idx], arr[targetIdx]] = [arr[targetIdx], arr[idx]];
    obj.checklist = arr;
    obj.updatedAt = new Date().toISOString();
    await this._persistObjective(obj);
    this._syncState();
    return { ok: true, objective: obj };
  }

  // ---- Objective Dependency System ----

  async addDependency(objectiveId, prerequisiteId) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };

    const prereq = this._objectives.find((o) => o.id === prerequisiteId);
    if (!prereq) return { ok: false, error: `Prerequisite objective "${prerequisiteId}" not found.` };

    if (obj.dependencies.includes(prerequisiteId)) {
      return { ok: false, error: `"${prereq.name}" is already a dependency.` };
    }

    if (wouldCreateDependencyCycle(this._objectives, objectiveId, prerequisiteId)) {
      return {
        ok: false,
        error: `Circular dependency detected: "${obj.name}" cannot depend on "${prereq.name}" because it creates a dependency cycle.`,
      };
    }

    const nowIso = new Date().toISOString();
    obj.dependencies = [...obj.dependencies, prerequisiteId];
    obj.updatedAt = nowIso;

    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.DEPENDENCY_UPDATED,
      summary: `Added prerequisite dependency: "${prereq.name}" (${prereq.status}).`,
    });

    const depState = computeDependencyState(this._objectives, obj);
    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_DEPENDENCY_UPDATED, { objective: obj, prerequisite: prereq, depState });

    if (depState.isBlocked) {
      this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_BLOCKED, {
        objective: obj,
        unmetPrerequisites: depState.unmetPrerequisites,
      });
    }
    return { ok: true, objective: obj, depState };
  }

  async removeDependency(objectiveId, prerequisiteId) {
    const obj = this._objectives.find((o) => o.id === objectiveId);
    if (!obj) return { ok: false, error: `Objective "${objectiveId}" not found.` };
    const before = obj.dependencies.length;
    obj.dependencies = obj.dependencies.filter((d) => d !== prerequisiteId);
    if (obj.dependencies.length === before) return { ok: false, error: 'Dependency not found.' };

    obj.updatedAt = new Date().toISOString();
    await this._persistObjective(obj);
    await this._recordTimeline({
      objectiveId: obj.id,
      missionId: obj.missionId,
      objectiveName: obj.name,
      category: OBJECTIVE_TIMELINE_CATEGORIES.DEPENDENCY_UPDATED,
      summary: `Removed prerequisite dependency (${prerequisiteId}).`,
    });

    await this._syncMissionProgress(obj.missionId);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_DEPENDENCY_UPDATED, { objective: obj, removedId: prerequisiteId });
    return { ok: true, objective: obj };
  }

  getDependencyState(objectiveId) {
    const obj = this.getObjective(objectiveId);
    if (!obj) return { totalPrerequisites: 0, completedPrerequisites: 0, unmetPrerequisites: [], prerequisites: [], isBlocked: false };
    return computeDependencyState(this._objectives, obj);
  }

  // ---- Deadlines, Queries, Selection & Timeline ----

  /**
   * Scan open objectives using the user's local timezone and emit deduplicated
   * Overdue or Upcoming (<=3 days) events without generating false alerts.
   * @param {string | null} [onlyObjectiveId]
   * @param {string} [todayIso]
   */
  evaluateDeadlines(onlyObjectiveId = null, todayIso = getLocalTodayIso()) {
    const soonIso = addLocalDaysIso(todayIso, 3);
    const list = onlyObjectiveId
      ? this._objectives.filter((o) => o.id === onlyObjectiveId)
      : this._objectives;

    const triggered = [];
    for (const obj of list) {
      const dl = classifyObjectiveDeadline(obj, todayIso);
      if (dl.isOverdue) {
        const key = `${obj.id}|overdue|${obj.dueDate}`;
        if (!this._emittedDeadlineKeys.has(key)) {
          this._emittedDeadlineKeys.add(key);
          this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_OVERDUE, { objective: obj, deadline: dl });
          triggered.push({ id: obj.id, kind: 'overdue' });
        }
      } else if (dl.isUpcoming && obj.dueDate && obj.dueDate <= soonIso) {
        const key = `${obj.id}|upcoming|${obj.dueDate}`;
        if (!this._emittedDeadlineKeys.has(key)) {
          this._emittedDeadlineKeys.add(key);
          this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_UPCOMING_DEADLINE, { objective: obj, deadline: dl });
          triggered.push({ id: obj.id, kind: 'upcoming' });
        }
      }
    }
    return triggered;
  }

  selectObjective(objectiveId) {
    const exists = this._objectives.some((o) => o.id === objectiveId);
    this._selectedObjectiveId = exists ? objectiveId : null;
    this._syncState();
    return this.getObjective(this._selectedObjectiveId);
  }

  getObjective(objectiveId) {
    return this._objectives.find((o) => o.id === objectiveId) || null;
  }

  getObjectivesForMission(missionId) {
    return this._objectives.filter((o) => o.missionId === missionId);
  }

  queryObjectives(query = {}, todayIso = getLocalTodayIso()) {
    return queryObjectiveList(this._objectives, query, todayIso);
  }

  getDashboardStats(todayIso = getLocalTodayIso()) {
    return computeObjectiveDashboardStats(this._objectives, todayIso);
  }

  getTimeline({ objectiveId = 'all', missionId = 'all', category = 'all', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    return this._timeline.filter((e) => {
      if (objectiveId && objectiveId !== 'all' && e.objectiveId !== objectiveId) return false;
      if (missionId && missionId !== 'all' && e.missionId !== missionId) return false;
      if (category && category !== 'all' && e.category !== category) return false;
      if (q) {
        const hay = `${e.objectiveName} ${e.category} ${e.summary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  async clearTimeline() {
    this._timeline = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.OBJECTIVE_TIMELINE);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_TIMELINE_UPDATED, { cleared: true, count: 0 });
    return true;
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal Helpers ----

  _recomputeProgress(obj, reason, nowIso) {
    const prev = obj.progressPct;
    const calc = calculateObjectiveProgress(obj);
    obj.progressPct = calc.progressPct;
    if (obj.progressPct !== prev || !Array.isArray(obj.progressHistory) || obj.progressHistory.length === 0) {
      const entry = {
        progressPct: obj.progressPct,
        mode: calc.mode,
        reason: sanitizeText(reason || 'Progress recalculated', 90),
        timestamp: nowIso,
      };
      obj.progressHistory = [entry, ...(obj.progressHistory || [])].slice(0, MAX_PROGRESS_HISTORY);
    }
    return calc;
  }

  _emitProgressIfSignificant(obj, prevPct) {
    const delta = Math.abs((obj.progressPct || 0) - (prevPct || 0));
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_PROGRESS_UPDATED, {
      objective: obj,
      previousPct: prevPct,
      progressPct: obj.progressPct,
      significant: delta >= 25 || obj.progressPct === 100,
    });
  }

  async _syncMissionProgress(missionId) {
    if (!missionId || !this.missionEngine || typeof this.missionEngine.syncObjectivesFromTracker !== 'function') return;
    const missionObjs = this.getObjectivesForMission(missionId).map((o) => {
      const depState = computeDependencyState(this._objectives, o);
      return {
        id: o.id,
        title: o.name,
        status: o.status,
        priority: o.priority,
        dueDate: o.dueDate,
        progressPct: o.progressPct,
        isBlocked: depState.isBlocked,
        createdAt: o.createdAt,
        updatedAt: o.updatedAt,
      };
    });
    await this.missionEngine.syncObjectivesFromTracker(missionId, missionObjs);
  }

  _syncAllMissionProgress() {
    if (!this.missionEngine) return;
    const missions = this.missionEngine.getMissions();
    for (const m of missions) {
      const objs = this.getObjectivesForMission(m.id);
      if (objs.length > 0) {
        void this._syncMissionProgress(m.id);
      }
    }
  }

  _attachMissionLifecycleListeners() {
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.MISSION_DELETED, async ({ missionId }) => {
        if (!missionId) return;
        const orphans = this._objectives.filter((o) => o.missionId === missionId);
        if (orphans.length === 0) return;
        for (const orph of orphans) {
          await this.deleteObjective(orph.id);
        }
      })
    );
  }

  async _migrateLegacyMissionObjectives() {
    if (!this.missionEngine) return;
    const existingIds = new Set(this._objectives.map((o) => o.id));
    const missions = this.missionEngine.getMissions();

    for (const m of missions) {
      if (!Array.isArray(m.objectives) || m.objectives.length === 0) continue;
      for (const inlineObj of m.objectives) {
        if (!inlineObj || !inlineObj.id || existingIds.has(inlineObj.id)) continue;
        const migrated = migrateObjectiveRecord({
          id: inlineObj.id,
          missionId: m.id,
          name: inlineObj.title || inlineObj.name || 'Migrated Objective',
          status: inlineObj.status,
          priority: m.priority,
          createdAt: inlineObj.createdAt || m.createdAt,
          updatedAt: inlineObj.updatedAt || m.updatedAt,
        });
        if (migrated) {
          existingIds.add(migrated.id);
          this._objectives.push(migrated);
          await this._persistObjective(migrated);
        }
      }
    }
  }

  _generateUniqueId(prefix) {
    const used = new Set(this._objectives.map((o) => o.id));
    let candidate = '';
    do {
      this._counter += 1;
      const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
      candidate = `${prefix}-${Date.now().toString(36).toUpperCase()}-${this._counter}${rand}`;
    } while (used.has(candidate));
    return candidate;
  }

  async _recordTimeline({ objectiveId, missionId, objectiveName, category, summary }) {
    this._counter += 1;
    const entry = {
      id: `OTL-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      objectiveId: sanitizeText(objectiveId, 64),
      missionId: sanitizeText(missionId, 64),
      objectiveName: sanitizeText(objectiveName, 120),
      category: sanitizeText(category, 48),
      summary: sanitizeText(summary, 240),
      timestamp: new Date().toISOString(),
    };
    this._timeline = [entry, ...this._timeline].slice(0, MAX_TIMELINE_ENTRIES);

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.OBJECTIVE_TIMELINE, entry);
        await this.storageService.enforceRetention(STORAGE_STORES.OBJECTIVE_TIMELINE, MAX_TIMELINE_ENTRIES);
      } catch {
        // Non-fatal
      }
    }
    this.eventManager.emit(SYSTEM_EVENTS.OBJECTIVE_TIMELINE_UPDATED, { entry, count: this._timeline.length });
    return entry;
  }

  async _persistObjective(obj) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.OBJECTIVES, obj);
    } catch (err) {
      this._lastError = err?.message || 'Unable to persist objective record.';
    }
  }

  async _loadPersistedData() {
    if (!this.storageService) return;
    try {
      const saved = await this.storageService.getAllRecords(STORAGE_STORES.OBJECTIVES);
      if (Array.isArray(saved)) {
        const seen = new Set();
        const valid = [];
        for (const raw of saved) {
          const rec = migrateObjectiveRecord(raw);
          if (!rec || seen.has(rec.id)) continue;
          // Referential integrity: retain only if missionEngine has no missions yet or mission exists
          if (this.missionEngine && this.missionEngine.getMissions().length > 0 && !this.missionEngine.getMission(rec.missionId)) {
            continue;
          }
          seen.add(rec.id);
          valid.push(rec);
        }
        this._objectives = valid
          .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
          .slice(0, MAX_OBJECTIVES);
        this._selectedObjectiveId = this._objectives[0]?.id || null;
      }
    } catch (err) {
      this._lastError = err?.message || 'Unable to load objectives.';
      this._objectives = [];
    }

    try {
      const savedTl = await this.storageService.getAllRecords(STORAGE_STORES.OBJECTIVE_TIMELINE);
      if (Array.isArray(savedTl)) {
        this._timeline = savedTl
          .filter((e) => e && typeof e.id === 'string' && typeof e.summary === 'string')
          .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
          .slice(0, MAX_TIMELINE_ENTRIES);
      }
    } catch {
      this._timeline = [];
    }
  }

  _registerAgent() {
    if (!this.communicationProtocol) return;
    if (this.communicationProtocol.registry?.getAgent('objective-tracker')) return;

    this.communicationProtocol.registerAgent(
      {
        id: 'objective-tracker',
        name: 'Objective Tracking Agent',
        type: 'mission',
        description: 'Tracks mission objectives, sub-objectives, checklists, progress policies, dependencies, and deadlines locally.',
        capabilities: ['objective-crud', 'sub-objectives', 'checklists', 'dependencies', 'deadline-monitor'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this._objectives.length} objective(s)`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        const snapshot = {
          stats: this.getDashboardStats(),
          objectives: this._objectives.slice(0, 10).map((o) => ({
            id: o.id,
            missionId: o.missionId,
            name: o.name,
            status: o.status,
            priority: o.priority,
            progressPct: o.progressPct,
            dueDate: o.dueDate,
          })),
        };
        ack('Objective Tracking Agent responded');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'objective-tracker') {
          this.communicationProtocol.sendMessage({
            senderId: 'objective-tracker',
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
    const stats = this.getDashboardStats();
    this.stateManager.updateSlice('objectives', {
      initialized: this._initialized,
      loading: this._loading,
      records: this._objectives.map((o) => ({
        ...o,
        tags: [...(o.tags || [])],
        subObjectives: (o.subObjectives || []).map((s) => ({ ...s })),
        checklist: (o.checklist || []).map((c) => ({ ...c })),
        dependencies: [...(o.dependencies || [])],
        progressPolicy: { ...o.progressPolicy },
        progressHistory: (o.progressHistory || []).slice(),
        dependencyState: computeDependencyState(this._objectives, o),
        deadline: classifyObjectiveDeadline(o),
      })),
      selectedObjectiveId: this._selectedObjectiveId,
      timeline: this._timeline.slice(),
      stats,
      lastError: this._lastError,
    });

    if (this.communicationProtocol?.registry?.getAgent('objective-tracker')) {
      this.communicationProtocol.updateAgentStatus(
        'objective-tracker',
        AGENT_STATES.ONLINE,
        `${stats.completed}/${stats.total} done · ${stats.overdue} overdue`
      );
    }
  }
}
