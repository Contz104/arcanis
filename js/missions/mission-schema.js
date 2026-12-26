/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Schema, Migration, Validation & Query Helpers (Phase 05 — Milestone 01)
 *
 * Pure, framework-free validation, migration (Phase 04 v1 -> Phase 05 v2),
 * status transition enforcement, dashboard statistics calculation, and
 * search/filter/sort utilities for personal productivity & simulation missions.
 */

import {
  DEFAULT_MISSION_CATEGORIES,
  MISSION_PRIORITIES,
  MISSION_SORT_OPTIONS,
  MISSION_STATUSES,
  MISSION_STATUS_TRANSITIONS,
  OBJECTIVE_STATUSES,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'MissionSchema',
  milestone: 'Phase 05 — Milestone 01',
  implemented: true,
});

export const MISSION_SCHEMA_VERSION = 2;

const VALID_STATUSES = new Set(Object.values(MISSION_STATUSES));
const VALID_OBJECTIVE_STATUSES = new Set(Object.values(OBJECTIVE_STATUSES));
const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

export const PRIORITY_WEIGHT = Object.freeze({
  Critical: 4,
  High: 3,
  Normal: 2,
  Low: 1,
});

/**
 * Normalize priority case-insensitively (supports both Phase 04 'HIGH' and Phase 05 'High').
 * @param {unknown} value
 * @returns {'Low' | 'Normal' | 'High' | 'Critical'}
 */
export function normalizeMissionPriority(value) {
  const s = String(value || '').trim().toLowerCase();
  if (s === 'critical') return MISSION_PRIORITIES.CRITICAL;
  if (s === 'high') return MISSION_PRIORITIES.HIGH;
  if (s === 'low') return MISSION_PRIORITIES.LOW;
  return MISSION_PRIORITIES.NORMAL;
}

/**
 * Normalize status case-insensitively.
 * @param {unknown} value
 * @param {string} [fallback='Draft']
 */
export function normalizeMissionStatus(value, fallback = MISSION_STATUSES.DRAFT) {
  const s = String(value || '').trim().toLowerCase();
  for (const st of VALID_STATUSES) {
    if (st.toLowerCase() === s) return st;
  }
  return fallback;
}

/**
 * Validate whether transitioning a mission from `fromStatus` to `toStatus` is allowed.
 * @param {string} fromStatus
 * @param {string} toStatus
 */
export function validateStatusTransition(fromStatus, toStatus) {
  if (!VALID_STATUSES.has(toStatus)) {
    return { valid: false, error: `Unsupported mission status "${toStatus}".` };
  }
  if (fromStatus === toStatus) {
    return { valid: true, unchanged: true };
  }
  const allowed = MISSION_STATUS_TRANSITIONS[fromStatus] || [];
  if (!allowed.includes(toStatus)) {
    return {
      valid: false,
      error: `Invalid status transition: cannot change directly from "${fromStatus}" to "${toStatus}". Allowed next states: ${allowed.join(', ')}.`,
    };
  }
  return { valid: true, unchanged: false };
}

/**
 * Parse and validate an optional date field (YYYY-MM-DD or ISO string).
 * Returns normalized YYYY-MM-DD (or null when empty).
 * @param {unknown} raw
 */
export function parseOptionalDate(raw) {
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return { valid: true, value: null };
  }
  const str = String(raw).trim();
  const parsed = Date.parse(str);
  if (!Number.isFinite(parsed)) {
    return { valid: false, error: `Invalid date value "${str}".` };
  }
  // Keep clean YYYY-MM-DD date string for consistent mobile <input type="date"> handling
  const isoDate = /^\d{4}-\d{2}-\d{2}$/.test(str) ? str : new Date(parsed).toISOString().slice(0, 10);
  return { valid: true, value: isoDate };
}

/**
 * Parse and sanitize mission tags from either string[] or comma-separated string.
 * @param {unknown} raw
 */
export function normalizeTags(raw) {
  const list = Array.isArray(raw)
    ? raw
    : typeof raw === 'string'
      ? raw.split(',')
      : [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const clean = sanitizeText(String(item || ''), 32).replace(/^#+/, '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= 12) break;
  }
  return out;
}

/**
 * Compute mission progress metrics strictly from actual associated objectives.
 * @param {Array<{ status: string }>} objectives
 */
export function computeMissionProgress(objectives) {
  const list = Array.isArray(objectives) ? objectives : [];
  const total = list.length;
  if (total === 0) {
    return {
      totalObjectives: 0,
      completedObjectives: 0,
      inProgressObjectives: 0,
      blockedObjectives: 0,
      progressPct: 0,
    };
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

/**
 * Validate user input for creating or updating a mission.
 * Rejects empty names, executable script markers, invalid dates, or dueDate < startDate.
 * @param {Record<string, unknown>} input
 * @param {{ allowedCategories?: string[], partial?: boolean }} [opts]
 */
export function validateMissionInput(input, { allowedCategories = DEFAULT_MISSION_CATEGORIES, partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'Mission payload must be an object.' };
  }

  const textFields = ['name', 'description', 'category', 'location', 'notes'];
  for (const field of textFields) {
    if (typeof input[field] === 'string' && SCRIPT_GUARD.test(input[field])) {
      return { valid: false, error: `Executable script content is not allowed in "${field}".` };
    }
  }

  const out = {};

  if (!partial || input.name !== undefined) {
    const cleanName = sanitizeText(input.name, 100);
    if (!cleanName) {
      return { valid: false, error: 'Mission Name is required.' };
    }
    out.name = cleanName;
  }

  if (!partial || input.description !== undefined) {
    out.description = sanitizeText(input.description || '', 500);
  }

  if (!partial || input.category !== undefined) {
    const rawCat = sanitizeText(input.category || 'Personal', 40) || 'Personal';
    const matched = allowedCategories.find((c) => c.toLowerCase() === rawCat.toLowerCase());
    out.category = matched || rawCat;
  }

  if (!partial || input.priority !== undefined) {
    out.priority = normalizeMissionPriority(input.priority);
  }

  if (!partial || input.status !== undefined) {
    const candidate = String(input.status || '').trim();
    if (candidate) {
      const normalized = normalizeMissionStatus(candidate, '');
      if (!normalized) {
        return { valid: false, error: `Unsupported mission status "${candidate}".` };
      }
      out.status = normalized;
    } else if (!partial) {
      out.status = MISSION_STATUSES.ACTIVE;
    }
  }

  if (!partial || input.startDate !== undefined) {
    const startCheck = parseOptionalDate(input.startDate);
    if (!startCheck.valid) return startCheck;
    out.startDate = startCheck.value;
  }

  if (!partial || input.dueDate !== undefined) {
    const dueCheck = parseOptionalDate(input.dueDate);
    if (!dueCheck.valid) return dueCheck;
    out.dueDate = dueCheck.value;
  }

  if (out.startDate && out.dueDate && out.dueDate < out.startDate) {
    return { valid: false, error: 'Due Date cannot be earlier than Start Date.' };
  }

  if (!partial || input.location !== undefined) {
    out.location = sanitizeText(input.location || '', 120);
  }

  if (!partial || input.notes !== undefined) {
    out.notes = sanitizeText(input.notes || '', 1500);
  }

  if (!partial || input.tags !== undefined) {
    out.tags = normalizeTags(input.tags);
  }

  return { valid: true, data: out };
}

/**
 * Safely migrate any persisted v1 (Phase 04) or v2 (Phase 05) mission record
 * into the canonical Phase 05 v2 mission structure without data loss.
 * @param {Record<string, unknown>} raw
 */
export function migrateMissionRecord(raw) {
  if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || typeof raw.name !== 'string') {
    return null;
  }

  const nowIso = new Date().toISOString();
  const createdAt = Number.isFinite(Date.parse(raw.createdAt)) ? new Date(raw.createdAt).toISOString() : nowIso;
  const updatedAt = Number.isFinite(Date.parse(raw.updatedAt)) ? new Date(raw.updatedAt).toISOString() : createdAt;

  const objectives = Array.isArray(raw.objectives)
    ? raw.objectives
        .filter((o) => o && typeof o.id === 'string' && typeof o.title === 'string')
        .map((o) => ({
          id: sanitizeText(o.id, 64),
          title: sanitizeText(o.title, 120),
          status: VALID_OBJECTIVE_STATUSES.has(o.status) ? o.status : OBJECTIVE_STATUSES.PENDING,
          createdAt: Number.isFinite(Date.parse(o.createdAt)) ? o.createdAt : createdAt,
          updatedAt: Number.isFinite(Date.parse(o.updatedAt)) ? o.updatedAt : updatedAt,
        }))
    : [];

  const startRes = parseOptionalDate(raw.startDate);
  const dueRes = parseOptionalDate(raw.dueDate);

  return {
    id: sanitizeText(raw.id, 64),
    name: sanitizeText(raw.name, 100),
    description: sanitizeText(raw.description || '', 500),
    category: sanitizeText(raw.category || 'Personal', 40) || 'Personal',
    priority: normalizeMissionPriority(raw.priority),
    status: normalizeMissionStatus(raw.status, MISSION_STATUSES.DRAFT),
    createdAt,
    updatedAt,
    startDate: startRes.valid ? startRes.value : null,
    dueDate: dueRes.valid ? dueRes.value : null,
    location: sanitizeText(raw.location || '', 120),
    tags: normalizeTags(raw.tags),
    notes: sanitizeText(raw.notes || '', 1500),
    objectives,
    progress: computeMissionProgress(objectives),
    metadata: {
      schemaVersion: MISSION_SCHEMA_VERSION,
      duplicatedFrom: raw.metadata?.duplicatedFrom ? sanitizeText(raw.metadata.duplicatedFrom, 64) : null,
      source: sanitizeText(raw.metadata?.source || 'ARCANIS', 40),
      migratedAt: raw.metadata?.schemaVersion === MISSION_SCHEMA_VERSION ? raw.metadata.migratedAt || null : nowIso,
    },
  };
}

/**
 * Filter and sort missions cleanly without mutating the source array.
 * @param {Array<object>} missions
 * @param {{ search?: string, category?: string, priority?: string, status?: string, sortBy?: string }} [query]
 */
export function queryMissionList(missions, query = {}) {
  const q = String(query.search || '').trim().toLowerCase();
  const cat = query.category && query.category !== 'all' ? String(query.category).toLowerCase() : null;
  const prio = query.priority && query.priority !== 'all' ? normalizeMissionPriority(query.priority) : null;
  const st = query.status && query.status !== 'all' ? normalizeMissionStatus(query.status, '') : null;
  const sortBy = query.sortBy || MISSION_SORT_OPTIONS.RECENTLY_UPDATED;

  const filtered = (missions || []).filter((m) => {
    if (cat && String(m.category || '').toLowerCase() !== cat) return false;
    if (prio && m.priority !== prio) return false;
    if (st && m.status !== st) return false;
    if (q) {
      const hay = [
        m.id,
        m.name,
        m.description,
        m.category,
        m.location,
        m.notes,
        ...(Array.isArray(m.tags) ? m.tags : []),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return filtered.sort((a, b) => {
    if (sortBy === MISSION_SORT_OPTIONS.PRIORITY_DESC) {
      const diff = (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
      if (diff !== 0) return diff;
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    }
    if (sortBy === MISSION_SORT_OPTIONS.CREATED_DESC) {
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    }
    if (sortBy === MISSION_SORT_OPTIONS.DUE_DATE_ASC) {
      const aDue = a.dueDate || '9999-12-31';
      const bDue = b.dueDate || '9999-12-31';
      if (aDue !== bDue) return aDue.localeCompare(bDue);
      return (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0);
    }
    // Default: Recently Updated
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });
}

/**
 * Compute genuine dashboard statistics strictly from actual stored mission records.
 * @param {Array<object>} missions
 * @param {number} [nowMs]
 */
export function computeMissionDashboardStats(missions, nowMs = Date.now()) {
  const list = Array.isArray(missions) ? missions : [];
  const counts = {
    total: list.length,
    draft: 0,
    active: 0,
    paused: 0,
    completed: 0,
    cancelled: 0,
    highPriorityCount: 0,
    upcomingDeadlinesCount: 0,
    averageProgressPct: 0,
  };

  const todayIso = new Date(nowMs).toISOString().slice(0, 10);
  const sevenDaysIso = new Date(nowMs + 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);

  let pctSum = 0;
  const upcomingDeadlines = [];
  const highPriorityMissions = [];

  for (const m of list) {
    if (m.status === MISSION_STATUSES.DRAFT) counts.draft += 1;
    else if (m.status === MISSION_STATUSES.ACTIVE) counts.active += 1;
    else if (m.status === MISSION_STATUSES.PAUSED) counts.paused += 1;
    else if (m.status === MISSION_STATUSES.COMPLETED) counts.completed += 1;
    else if (m.status === MISSION_STATUSES.CANCELLED) counts.cancelled += 1;

    pctSum += Number(m.progress?.progressPct || 0);

    const isOpen = m.status !== MISSION_STATUSES.COMPLETED && m.status !== MISSION_STATUSES.CANCELLED;
    if (isOpen && (m.priority === MISSION_PRIORITIES.HIGH || m.priority === MISSION_PRIORITIES.CRITICAL)) {
      counts.highPriorityCount += 1;
      highPriorityMissions.push(m);
    }

    if (isOpen && m.dueDate && m.dueDate >= todayIso && m.dueDate <= sevenDaysIso) {
      counts.upcomingDeadlinesCount += 1;
      upcomingDeadlines.push(m);
    }
  }

  if (counts.total > 0) {
    counts.averageProgressPct = Math.round(pctSum / counts.total);
  }

  upcomingDeadlines.sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)));
  highPriorityMissions.sort((a, b) => (PRIORITY_WEIGHT[b.priority] || 0) - (PRIORITY_WEIGHT[a.priority] || 0));

  const recentlyUpdated = list
    .slice()
    .sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')))
    .slice(0, 5);

  return {
    ...counts,
    upcomingDeadlines: upcomingDeadlines.slice(0, 5),
    highPriorityMissions: highPriorityMissions.slice(0, 5),
    recentlyUpdated,
  };
}
