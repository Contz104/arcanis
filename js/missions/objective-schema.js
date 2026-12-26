/**
 * ARCANIS — The Arcane Vision Engine
 * Objective Schema, Progress Engine, Dependency Graph & Deadlines (Phase 05 — Milestone 02)
 *
 * Pure, deterministic utilities for:
 * - Objective / Sub-Objective / Checklist validation & safe migration
 * - Status transition validation (Not Started / In Progress / On Hold / Completed / Cancelled)
 * - Conflict-free Progress Calculation Engine (Manual, Automatic, Hybrid policies)
 * - Directed Dependency Graph cycle detection (DFS) & blocked-state calculation
 * - Local-timezone deadline detection (Overdue / Due Today / Upcoming <=7d)
 * - Multi-axis filtering, deadline sorting & real-data Dashboard statistics
 */

import {
  DEFAULT_OBJECTIVE_CATEGORIES,
  MISSION_PRIORITIES,
  OBJECTIVE_STATUS_TRANSITIONS,
  OBJECTIVE_TRACKING_STATUSES,
  PROGRESS_CALC_MODES,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import {
  PRIORITY_WEIGHT,
  normalizeMissionPriority,
  normalizeTags,
  parseOptionalDate,
} from './mission-schema.js';

export const MODULE_META = Object.freeze({
  name: 'ObjectiveSchema',
  milestone: 'Phase 05 — Milestone 02',
  implemented: true,
});

export const OBJECTIVE_SCHEMA_VERSION = 1;

const VALID_STATUSES = new Set(Object.values(OBJECTIVE_TRACKING_STATUSES));
const VALID_MODES = new Set(Object.values(PROGRESS_CALC_MODES));
const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

/**
 * Return today's date as YYYY-MM-DD in the user's LOCAL timezone (never UTC).
 * @param {Date} [now]
 */
export function getLocalTodayIso(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Add days to a local YYYY-MM-DD date string safely.
 * @param {string} baseIso
 * @param {number} days
 */
export function addLocalDaysIso(baseIso, days) {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + days);
  return getLocalTodayIso(dt);
}

/**
 * Normalize objective status (maps Phase 04 'Pending' -> 'Not Started', 'Blocked' -> 'On Hold').
 * @param {unknown} value
 * @param {string} [fallback='Not Started']
 */
export function normalizeObjectiveStatus(value, fallback = OBJECTIVE_TRACKING_STATUSES.NOT_STARTED) {
  const s = String(value || '').trim().toLowerCase();
  if (s === 'pending' || s === 'not started') return OBJECTIVE_TRACKING_STATUSES.NOT_STARTED;
  if (s === 'in progress') return OBJECTIVE_TRACKING_STATUSES.IN_PROGRESS;
  if (s === 'on hold' || s === 'blocked') return OBJECTIVE_TRACKING_STATUSES.ON_HOLD;
  if (s === 'completed') return OBJECTIVE_TRACKING_STATUSES.COMPLETED;
  if (s === 'cancelled' || s === 'canceled') return OBJECTIVE_TRACKING_STATUSES.CANCELLED;
  return fallback;
}

/**
 * Validate whether an objective status transition is permitted.
 * @param {string} fromStatus
 * @param {string} toStatus
 */
export function validateObjectiveStatusTransition(fromStatus, toStatus) {
  if (!VALID_STATUSES.has(toStatus)) {
    return { valid: false, error: `Unsupported objective status "${toStatus}".` };
  }
  if (fromStatus === toStatus) return { valid: true, unchanged: true };
  const allowed = OBJECTIVE_STATUS_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    return {
      valid: false,
      error: `Invalid status transition: cannot move directly from "${fromStatus}" to "${toStatus}". Allowed next states: ${allowed.join(', ')}.`,
    };
  }
  return { valid: true, unchanged: false };
}

/**
 * Normalize a progress calculation policy cleanly so no conflicting weights occur.
 * @param {unknown} raw
 */
export function normalizeProgressPolicy(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = VALID_MODES.has(src.mode) ? src.mode : PROGRESS_CALC_MODES.AUTOMATIC;
  const includeChecklist = src.includeChecklist !== false;
  const includeSubObjectives = src.includeSubObjectives !== false;
  const checklistWeight = Math.max(0, Math.min(100, Number.isFinite(Number(src.checklistWeight)) ? Math.round(Number(src.checklistWeight)) : 50));
  const subObjectiveWeight = Math.max(0, Math.min(100, Number.isFinite(Number(src.subObjectiveWeight)) ? Math.round(Number(src.subObjectiveWeight)) : 50));
  const manualProgressPct = Math.max(0, Math.min(100, Number.isFinite(Number(src.manualProgressPct)) ? Math.round(Number(src.manualProgressPct)) : 0));

  return {
    mode,
    includeChecklist,
    includeSubObjectives,
    checklistWeight,
    subObjectiveWeight,
    manualProgressPct,
  };
}

/**
 * Compute checklist completion stats cleanly.
 * @param {Array<{ completed: boolean }>} checklist
 */
export function computeChecklistStats(checklist) {
  const list = Array.isArray(checklist) ? checklist : [];
  const total = list.length;
  const completed = list.reduce((acc, item) => acc + (item.completed ? 1 : 0), 0);
  const remaining = total - completed;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, remaining, pct };
}

/**
 * Compute sub-objective completion stats cleanly.
 * @param {Array<{ status: string }>} subObjectives
 */
export function computeSubObjectiveStats(subObjectives) {
  const list = Array.isArray(subObjectives) ? subObjectives : [];
  const active = list.filter((s) => s.status !== OBJECTIVE_TRACKING_STATUSES.CANCELLED);
  const total = active.length;
  const completed = active.reduce((acc, item) => acc + (item.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED ? 1 : 0), 0);
  const remaining = total - completed;
  const pct = total > 0 ? Math.round((completed / total) * 100) : 0;
  return { total, completed, remaining, pct };
}

/**
 * Deterministic, conflict-free Progress Tracking Engine calculation (0..100%).
 *
 * - Manual mode: strictly uses policy.manualProgressPct (user controlled).
 * - Automatic mode: calculates from enabled checklist items and/or sub-objectives;
 *   if none exist, returns 100 when status is Completed, otherwise 0.
 * - Hybrid mode: combines enabled checklist % and sub-objective % using normalized
 *   user weights; if neither source has items, falls back cleanly to manualProgressPct.
 *
 * @param {object} obj
 */
export function calculateObjectiveProgress(obj) {
  const policy = normalizeProgressPolicy(obj?.progressPolicy);
  const chk = computeChecklistStats(obj?.checklist);
  const sub = computeSubObjectiveStats(obj?.subObjectives);

  if (policy.mode === PROGRESS_CALC_MODES.MANUAL) {
    return {
      progressPct: policy.manualProgressPct,
      mode: policy.mode,
      explanation: `Manual mode: ${policy.manualProgressPct}% (user-controlled).`,
      checklist: chk,
      subObjectives: sub,
    };
  }

  const useChecklist = policy.includeChecklist && chk.total > 0;
  const useSub = policy.includeSubObjectives && sub.total > 0;

  if (policy.mode === PROGRESS_CALC_MODES.AUTOMATIC) {
    if (useChecklist && useSub) {
      const done = chk.completed + sub.completed;
      const tot = chk.total + sub.total;
      const pct = Math.max(0, Math.min(100, Math.round((done / tot) * 100)));
      return {
        progressPct: pct,
        mode: policy.mode,
        explanation: `Automatic mode: ${done}/${tot} items done (${chk.completed}/${chk.total} checklist + ${sub.completed}/${sub.total} sub-objectives).`,
        checklist: chk,
        subObjectives: sub,
      };
    }
    if (useChecklist) {
      return {
        progressPct: chk.pct,
        mode: policy.mode,
        explanation: `Automatic mode: ${chk.completed}/${chk.total} checklist items completed (${chk.pct}%).`,
        checklist: chk,
        subObjectives: sub,
      };
    }
    if (useSub) {
      return {
        progressPct: sub.pct,
        mode: policy.mode,
        explanation: `Automatic mode: ${sub.completed}/${sub.total} sub-objectives completed (${sub.pct}%).`,
        checklist: chk,
        subObjectives: sub,
      };
    }
    const fallbackPct = obj?.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED ? 100 : 0;
    return {
      progressPct: fallbackPct,
      mode: policy.mode,
      explanation: `Automatic mode: no checklist or sub-objectives (${fallbackPct}% from status).`,
      checklist: chk,
      subObjectives: sub,
    };
  }

  // Hybrid mode: weighted combination of enabled sources (or manual fallback if empty)
  let weightSum = 0;
  let weightedPct = 0;
  const parts = [];

  if (useChecklist && policy.checklistWeight > 0) {
    weightSum += policy.checklistWeight;
    weightedPct += chk.pct * policy.checklistWeight;
    parts.push(`Checklist ${chk.pct}% (w=${policy.checklistWeight})`);
  }
  if (useSub && policy.subObjectiveWeight > 0) {
    weightSum += policy.subObjectiveWeight;
    weightedPct += sub.pct * policy.subObjectiveWeight;
    parts.push(`Sub-objectives ${sub.pct}% (w=${policy.subObjectiveWeight})`);
  }

  if (weightSum > 0) {
    const pct = Math.max(0, Math.min(100, Math.round(weightedPct / weightSum)));
    return {
      progressPct: pct,
      mode: policy.mode,
      explanation: `Hybrid mode: ${parts.join(' + ')} → ${pct}%.`,
      checklist: chk,
      subObjectives: sub,
    };
  }

  return {
    progressPct: policy.manualProgressPct,
    mode: policy.mode,
    explanation: `Hybrid mode: using manual progress ${policy.manualProgressPct}% (no weighted sub-items active).`,
    checklist: chk,
    subObjectives: sub,
  };
}

/**
 * Detect whether adding `prerequisiteId` to `objectiveId.dependencies` creates a cycle.
 * Uses DFS over the directed prerequisite graph.
 * @param {Array<{ id: string, dependencies?: string[] }>} allObjectives
 * @param {string} objectiveId
 * @param {string} prerequisiteId
 */
export function wouldCreateDependencyCycle(allObjectives, objectiveId, prerequisiteId) {
  if (!objectiveId || !prerequisiteId) return false;
  if (objectiveId === prerequisiteId) return true;

  const byId = new Map((allObjectives || []).map((o) => [o.id, o]));
  const visited = new Set();
  const stack = [prerequisiteId];

  while (stack.length > 0) {
    const currentId = stack.pop();
    if (currentId === objectiveId) return true;
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const node = byId.get(currentId);
    if (node && Array.isArray(node.dependencies)) {
      for (const depId of node.dependencies) {
        if (!visited.has(depId)) stack.push(depId);
      }
    }
  }
  return false;
}

/**
 * Evaluate prerequisite completion & blocked state for an objective.
 * Never auto-completes dependent objectives.
 * @param {Array<object>} allObjectives
 * @param {object} obj
 */
export function computeDependencyState(allObjectives, obj) {
  const deps = Array.isArray(obj?.dependencies) ? obj.dependencies : [];
  if (deps.length === 0) {
    return {
      totalPrerequisites: 0,
      completedPrerequisites: 0,
      unmetPrerequisites: [],
      prerequisites: [],
      isBlocked: false,
    };
  }

  const byId = new Map((allObjectives || []).map((o) => [o.id, o]));
  const prerequisites = [];
  const unmetPrerequisites = [];
  let completedPrerequisites = 0;

  for (const depId of deps) {
    const target = byId.get(depId);
    if (!target) continue;
    const done = target.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED;
    if (done) completedPrerequisites += 1;
    else unmetPrerequisites.push({ id: target.id, name: target.name, status: target.status });
    prerequisites.push({
      id: target.id,
      name: target.name,
      status: target.status,
      completed: done,
    });
  }

  const isOpen =
    obj.status !== OBJECTIVE_TRACKING_STATUSES.COMPLETED &&
    obj.status !== OBJECTIVE_TRACKING_STATUSES.CANCELLED;

  return {
    totalPrerequisites: prerequisites.length,
    completedPrerequisites,
    unmetPrerequisites,
    prerequisites,
    isBlocked: isOpen && unmetPrerequisites.length > 0,
  };
}

/**
 * Classify an objective's deadline strictly using the user's local timezone date.
 * Completed and Cancelled objectives are NEVER flagged as overdue.
 * @param {object} obj
 * @param {string} [todayIso]
 */
export function classifyObjectiveDeadline(obj, todayIso = getLocalTodayIso()) {
  if (!obj?.dueDate) {
    return { state: 'none', label: 'No Due Date', isOverdue: false, isUpcoming: false, isToday: false };
  }
  if (obj.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED) {
    return { state: 'completed', label: `Completed (${obj.completedAt ? obj.completedAt.slice(0, 10) : obj.dueDate})`, isOverdue: false, isUpcoming: false, isToday: false };
  }
  if (obj.status === OBJECTIVE_TRACKING_STATUSES.CANCELLED) {
    return { state: 'cancelled', label: 'Cancelled', isOverdue: false, isUpcoming: false, isToday: false };
  }

  const due = String(obj.dueDate);
  if (due < todayIso) {
    return { state: 'overdue', label: `Overdue (${due})`, isOverdue: true, isUpcoming: false, isToday: false };
  }
  if (due === todayIso) {
    return { state: 'today', label: `Due Today (${due})`, isOverdue: false, isUpcoming: true, isToday: true };
  }
  const sevenDays = addLocalDaysIso(todayIso, 7);
  if (due <= sevenDays) {
    return { state: 'upcoming', label: `Upcoming (${due})`, isOverdue: false, isUpcoming: true, isToday: false };
  }
  return { state: 'scheduled', label: `Due ${due}`, isOverdue: false, isUpcoming: false, isToday: false };
}

/**
 * Validate input when creating or editing an Objective.
 * @param {Record<string, unknown>} input
 * @param {{ partial?: boolean }} [opts]
 */
export function validateObjectiveInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'Objective payload must be an object.' };
  }

  for (const field of ['name', 'description', 'category', 'notes']) {
    if (typeof input[field] === 'string' && SCRIPT_GUARD.test(input[field])) {
      return { valid: false, error: `Executable script content is not allowed in "${field}".` };
    }
  }

  const out = {};

  if (!partial || input.missionId !== undefined) {
    const mid = sanitizeText(input.missionId || '', 64);
    if (!mid) return { valid: false, error: 'An existing Mission ID is required.' };
    out.missionId = mid;
  }

  if (!partial || input.name !== undefined) {
    const cleanName = sanitizeText(input.name || '', 120);
    if (!cleanName) return { valid: false, error: 'Objective Name is required.' };
    out.name = cleanName;
  }

  if (!partial || input.description !== undefined) {
    out.description = sanitizeText(input.description || '', 500);
  }

  if (!partial || input.category !== undefined) {
    out.category = sanitizeText(input.category || DEFAULT_OBJECTIVE_CATEGORIES[0], 40) || 'General';
  }

  if (!partial || input.priority !== undefined) {
    out.priority = normalizeMissionPriority(input.priority);
  }

  if (!partial || input.status !== undefined) {
    const raw = String(input.status || '').trim();
    if (raw) {
      const normalized = normalizeObjectiveStatus(raw, '');
      if (!normalized) return { valid: false, error: `Unsupported objective status "${raw}".` };
      out.status = normalized;
    } else if (!partial) {
      out.status = OBJECTIVE_TRACKING_STATUSES.NOT_STARTED;
    }
  }

  if (!partial || input.startDate !== undefined) {
    const s = parseOptionalDate(input.startDate);
    if (!s.valid) return s;
    out.startDate = s.value;
  }

  if (!partial || input.dueDate !== undefined) {
    const d = parseOptionalDate(input.dueDate);
    if (!d.valid) return d;
    out.dueDate = d.value;
  }

  if (out.startDate && out.dueDate && out.dueDate < out.startDate) {
    return { valid: false, error: 'Objective Due Date cannot be earlier than Start Date.' };
  }

  if (!partial || input.notes !== undefined) {
    out.notes = sanitizeText(input.notes || '', 1500);
  }

  if (!partial || input.tags !== undefined) {
    out.tags = normalizeTags(input.tags);
  }

  if (input.progressPolicy !== undefined) {
    out.progressPolicy = normalizeProgressPolicy(input.progressPolicy);
  }

  if (typeof input.enforceDependencies === 'boolean') {
    out.enforceDependencies = input.enforceDependencies;
  }

  return { valid: true, data: out };
}

/**
 * Safely migrate any stored objective record into the canonical Milestone 02 shape.
 */
export function migrateObjectiveRecord(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.missionId !== 'string') {
    return null;
  }
  const nowIso = new Date().toISOString();
  const createdAt = Number.isFinite(Date.parse(raw.createdAt)) ? new Date(raw.createdAt).toISOString() : nowIso;
  const updatedAt = Number.isFinite(Date.parse(raw.updatedAt)) ? new Date(raw.updatedAt).toISOString() : createdAt;
  const status = normalizeObjectiveStatus(raw.status, OBJECTIVE_TRACKING_STATUSES.NOT_STARTED);
  const completedAt =
    status === OBJECTIVE_TRACKING_STATUSES.COMPLETED
      ? Number.isFinite(Date.parse(raw.completedAt))
        ? new Date(raw.completedAt).toISOString()
        : updatedAt
      : null;

  const subObjectives = Array.isArray(raw.subObjectives)
    ? raw.subObjectives
        .filter((s) => s && typeof s.id === 'string' && typeof s.name === 'string')
        .map((s) => ({
          id: sanitizeText(s.id, 64),
          parentObjectiveId: sanitizeText(raw.id, 64),
          name: sanitizeText(s.name, 120),
          description: sanitizeText(s.description || '', 300),
          status: normalizeObjectiveStatus(s.status, OBJECTIVE_TRACKING_STATUSES.NOT_STARTED),
          priority: normalizeMissionPriority(s.priority),
          dueDate: parseOptionalDate(s.dueDate).value,
          completedAt: s.completedAt || null,
          createdAt: s.createdAt || createdAt,
          updatedAt: s.updatedAt || updatedAt,
        }))
    : [];

  const checklist = Array.isArray(raw.checklist)
    ? raw.checklist
        .filter((c) => c && typeof c.id === 'string' && typeof c.text === 'string')
        .map((c) => ({
          id: sanitizeText(c.id, 64),
          text: sanitizeText(c.text, 160),
          completed: Boolean(c.completed),
          createdAt: c.createdAt || createdAt,
          updatedAt: c.updatedAt || updatedAt,
        }))
    : [];

  const dependencies = Array.isArray(raw.dependencies)
    ? [...new Set(raw.dependencies.map((d) => sanitizeText(d, 64)).filter((d) => d && d !== raw.id))]
    : [];

  const base = {
    id: sanitizeText(raw.id, 64),
    missionId: sanitizeText(raw.missionId, 64),
    name: sanitizeText(raw.name || raw.title || 'Untitled Objective', 120),
    description: sanitizeText(raw.description || '', 500),
    category: sanitizeText(raw.category || 'General', 40) || 'General',
    priority: normalizeMissionPriority(raw.priority),
    status,
    createdAt,
    updatedAt,
    startDate: parseOptionalDate(raw.startDate).value,
    dueDate: parseOptionalDate(raw.dueDate).value,
    completedAt,
    progressPolicy: normalizeProgressPolicy(raw.progressPolicy),
    progressHistory: Array.isArray(raw.progressHistory) ? raw.progressHistory.slice(0, 30) : [],
    notes: sanitizeText(raw.notes || '', 1500),
    tags: normalizeTags(raw.tags),
    subObjectives,
    checklist,
    dependencies,
    enforceDependencies: Boolean(raw.enforceDependencies),
    schemaVersion: OBJECTIVE_SCHEMA_VERSION,
  };

  const calc = calculateObjectiveProgress(base);
  base.progressPct = calc.progressPct;
  return base;
}

/**
 * Filter and sort objectives by Mission, Status, Priority, Category, Due Date, and Search.
 */
export function queryObjectiveList(objectives, query = {}, todayIso = getLocalTodayIso()) {
  const q = String(query.search || '').trim().toLowerCase();
  const missionId = query.missionId && query.missionId !== 'all' ? query.missionId : null;
  const status = query.status && query.status !== 'all' ? normalizeObjectiveStatus(query.status, '') : null;
  const priority = query.priority && query.priority !== 'all' ? normalizeMissionPriority(query.priority) : null;
  const category = query.category && query.category !== 'all' ? String(query.category).toLowerCase() : null;
  const dueFilter = query.dueFilter && query.dueFilter !== 'all' ? query.dueFilter : null;
  const sortBy = query.sortBy || 'due-asc';

  const filtered = (objectives || []).filter((obj) => {
    if (missionId && obj.missionId !== missionId) return false;
    if (status && obj.status !== status) return false;
    if (priority && obj.priority !== priority) return false;
    if (category && String(obj.category || '').toLowerCase() !== category) return false;

    if (dueFilter) {
      const dl = classifyObjectiveDeadline(obj, todayIso);
      if (dueFilter === 'overdue' && !dl.isOverdue) return false;
      if (dueFilter === 'upcoming' && !dl.isUpcoming) return false;
      if (dueFilter === 'today' && !dl.isToday) return false;
      if (dueFilter === 'no-date' && obj.dueDate) return false;
    }

    if (q) {
      const hay = [obj.id, obj.name, obj.description, obj.category, obj.notes, ...(obj.tags || [])]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortBy === 'priority-desc') {
      const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (diff !== 0) return diff;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    }
    if (sortBy === 'progress-desc') {
      return (b.progressPct || 0) - (a.progressPct || 0);
    }
    if (sortBy === 'updated-desc') {
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    }
    // Default: Deadline (soonest first, undated last)
    const aDue = a.dueDate || '9999-12-31';
    const bDue = b.dueDate || '9999-12-31';
    if (aDue !== bDue) return aDue.localeCompare(bDue);
    return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
  });
}

/**
 * Compute genuine Objective Dashboard statistics from actual stored records.
 * Empty set returns 0% overall completion (never 100%).
 */
export function computeObjectiveDashboardStats(objectives, todayIso = getLocalTodayIso()) {
  const list = Array.isArray(objectives) ? objectives : [];
  const stats = {
    total: list.length,
    notStarted: 0,
    inProgress: 0,
    onHold: 0,
    completed: 0,
    cancelled: 0,
    overdue: 0,
    upcoming: 0,
    blocked: 0,
    overallCompletionPct: 0,
  };

  let activeCount = 0;
  let pctSum = 0;

  for (const obj of list) {
    if (obj.status === OBJECTIVE_TRACKING_STATUSES.NOT_STARTED) stats.notStarted += 1;
    else if (obj.status === OBJECTIVE_TRACKING_STATUSES.IN_PROGRESS) stats.inProgress += 1;
    else if (obj.status === OBJECTIVE_TRACKING_STATUSES.ON_HOLD) stats.onHold += 1;
    else if (obj.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED) stats.completed += 1;
    else if (obj.status === OBJECTIVE_TRACKING_STATUSES.CANCELLED) stats.cancelled += 1;

    const dl = classifyObjectiveDeadline(obj, todayIso);
    if (dl.isOverdue) stats.overdue += 1;
    else if (dl.isUpcoming) stats.upcoming += 1;

    const depState = computeDependencyState(list, obj);
    if (depState.isBlocked) stats.blocked += 1;

    if (obj.status !== OBJECTIVE_TRACKING_STATUSES.CANCELLED) {
      activeCount += 1;
      pctSum += Number(obj.progressPct || 0);
    }
  }

  if (activeCount > 0) {
    stats.overallCompletionPct = Math.round(pctSum / activeCount);
  }

  return stats;
}
