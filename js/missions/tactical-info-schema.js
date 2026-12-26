/**
 * ARCANIS — The Arcane Vision Engine
 * Tactical Information Schema, Decision Scoring, Relationships, Reports & Unified Search
 * (Phase 05 — Milestone 03)
 *
 * Pure, framework-free logic for general-purpose personal productivity, research,
 * project management, and simulation (NOT real-world combat or operational violence).
 */

import {
  DECISION_STATUSES,
  DEFAULT_RESOURCE_CATEGORIES,
  DEFAULT_TACTICAL_INFO_CATEGORIES,
  RELATIONSHIP_ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  RESOURCE_STATUSES,
  TACTICAL_INFO_STATUSES,
  TACTICAL_PANEL_TYPES,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { PRIORITY_WEIGHT, normalizeMissionPriority, normalizeTags } from './mission-schema.js';

export const MODULE_META = Object.freeze({
  name: 'TacticalInfoSchema',
  milestone: 'Phase 05 — Milestone 03',
  implemented: true,
});

export const TACTICAL_SCHEMA_VERSION = 1;

const VALID_INFO_STATUSES = new Set(Object.values(TACTICAL_INFO_STATUSES));
const VALID_RESOURCE_STATUSES = new Set(Object.values(RESOURCE_STATUSES));
const VALID_DECISION_STATUSES = new Set(Object.values(DECISION_STATUSES));
const VALID_ENTITY_TYPES = new Set(Object.values(RELATIONSHIP_ENTITY_TYPES));
const VALID_REL_TYPES = new Set(Object.values(RELATIONSHIP_TYPES));
const VALID_PANEL_TYPES = new Set(Object.values(TACTICAL_PANEL_TYPES));
const VALID_PANEL_SIZES = new Set(['compact', 'standard', 'wide']);
const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

function hasScriptMarker(values) {
  for (const v of values) {
    if (typeof v === 'string' && SCRIPT_GUARD.test(v)) return true;
  }
  return false;
}

// ============================================================================
// 1. INFORMATION RECORD VALIDATION
// ============================================================================

/**
 * Validate Tactical Information record input.
 * Strict rule: status cannot be set to "Verified" unless explicitVerify === true.
 * @param {Record<string, unknown>} input
 * @param {{ allowedCategories?: string[], partial?: boolean, explicitVerify?: boolean }} [opts]
 */
export function validateInfoRecordInput(
  input,
  { allowedCategories = DEFAULT_TACTICAL_INFO_CATEGORIES, partial = false, explicitVerify = false } = {}
) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'Information record payload must be an object.' };
  }
  if (hasScriptMarker([input.title, input.description, input.category, input.sourceDescription])) {
    return { valid: false, error: 'Executable script content is rejected in information records.' };
  }

  const out = {};

  if (!partial || input.missionId !== undefined) {
    out.missionId = input.missionId ? sanitizeText(input.missionId, 64) : null;
  }

  if (!partial || input.title !== undefined) {
    const clean = sanitizeText(input.title || '', 120);
    if (!clean) return { valid: false, error: 'Information Title is required.' };
    out.title = clean;
  }

  if (!partial || input.description !== undefined) {
    out.description = sanitizeText(input.description || '', 1500);
  }

  if (!partial || input.category !== undefined) {
    const rawCat = sanitizeText(input.category || 'General Information', 48) || 'General Information';
    const match = allowedCategories.find((c) => c.toLowerCase() === rawCat.toLowerCase());
    out.category = match || rawCat;
  }

  if (!partial || input.sourceDescription !== undefined) {
    out.sourceDescription = sanitizeText(input.sourceDescription || 'User-Provided Entry', 160) || 'User-Provided Entry';
  }

  if (!partial || input.status !== undefined) {
    const st = String(input.status || '').trim() || TACTICAL_INFO_STATUSES.NEW;
    if (!VALID_INFO_STATUSES.has(st)) {
      return { valid: false, error: `Unsupported information status "${st}".` };
    }
    if (st === TACTICAL_INFO_STATUSES.VERIFIED && !explicitVerify) {
      return {
        valid: false,
        error: 'Information cannot be marked Verified without an explicit user verification step.',
      };
    }
    out.status = st;
  }

  if (!partial || input.priority !== undefined) {
    out.priority = normalizeMissionPriority(input.priority);
  }

  if (!partial || input.tags !== undefined) {
    out.tags = normalizeTags(input.tags);
  }

  if (Array.isArray(input.attachments)) {
    out.attachments = input.attachments.slice(0, 10).map((a) => ({
      name: sanitizeText(a?.name || 'Attachment', 96),
      mimeType: sanitizeText(a?.mimeType || 'application/octet-stream', 64),
      size: Math.max(0, Number(a?.size) || 0),
    }));
  } else if (!partial) {
    out.attachments = [];
  }

  if (input.isSimulated !== undefined) {
    out.isSimulated = Boolean(input.isSimulated);
  } else if (!partial) {
    out.isSimulated = false;
  }

  return { valid: true, data: out };
}

// ============================================================================
// 2. RESOURCE VALIDATION
// ============================================================================

/**
 * Validate general-purpose Resource record input.
 * @param {Record<string, unknown>} input
 * @param {{ partial?: boolean }} [opts]
 */
export function validateResourceInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'Resource payload must be an object.' };
  }
  if (hasScriptMarker([input.name, input.category, input.description, input.unit, input.notes])) {
    return { valid: false, error: 'Executable script content is rejected in resource records.' };
  }

  const out = {};

  if (!partial || input.missionId !== undefined) {
    out.missionId = input.missionId ? sanitizeText(input.missionId, 64) : null;
  }

  if (!partial || input.name !== undefined) {
    const clean = sanitizeText(input.name || '', 120);
    if (!clean) return { valid: false, error: 'Resource Name is required.' };
    out.name = clean;
  }

  if (!partial || input.category !== undefined) {
    out.category = sanitizeText(input.category || DEFAULT_RESOURCE_CATEGORIES[0], 48) || DEFAULT_RESOURCE_CATEGORIES[0];
  }

  if (!partial || input.description !== undefined) {
    out.description = sanitizeText(input.description || '', 500);
  }

  if (!partial || input.quantity !== undefined) {
    if (input.quantity === null || input.quantity === '' || input.quantity === undefined) {
      out.quantity = null;
    } else {
      const n = Number(input.quantity);
      if (!Number.isFinite(n) || n < 0) {
        return { valid: false, error: 'Resource quantity must be a non-negative number.' };
      }
      out.quantity = n;
    }
  }

  if (!partial || input.unit !== undefined) {
    out.unit = sanitizeText(input.unit || '', 32);
  }

  if (!partial || input.status !== undefined) {
    const st = String(input.status || '').trim() || RESOURCE_STATUSES.AVAILABLE;
    if (!VALID_RESOURCE_STATUSES.has(st)) {
      return { valid: false, error: `Unsupported resource status "${st}".` };
    }
    out.status = st;
  }

  if (!partial || input.notes !== undefined) {
    out.notes = sanitizeText(input.notes || '', 1000);
  }

  return { valid: true, data: out };
}

// ============================================================================
// 3. DECISION SUPPORT & TRANSPARENT WEIGHTED COMPARISON SCORING
// ============================================================================

/**
 * Validate a Decision Support record.
 * @param {Record<string, unknown>} input
 * @param {{ partial?: boolean }} [opts]
 */
export function validateDecisionInput(input, { partial = false } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { valid: false, error: 'Decision payload must be an object.' };
  }
  if (hasScriptMarker([input.title, input.description, input.finalNotes])) {
    return { valid: false, error: 'Executable script content is rejected in decision records.' };
  }

  const out = {};

  if (!partial || input.missionId !== undefined) {
    out.missionId = input.missionId ? sanitizeText(input.missionId, 64) : null;
  }

  if (!partial || input.title !== undefined) {
    const clean = sanitizeText(input.title || '', 120);
    if (!clean) return { valid: false, error: 'Decision Title is required.' };
    out.title = clean;
  }

  if (!partial || input.description !== undefined) {
    out.description = sanitizeText(input.description || '', 800);
  }

  if (!partial || input.priority !== undefined) {
    out.priority = normalizeMissionPriority(input.priority);
  }

  if (!partial || input.status !== undefined) {
    const st = String(input.status || '').trim() || DECISION_STATUSES.PENDING;
    if (!VALID_DECISION_STATUSES.has(st)) {
      return { valid: false, error: `Unsupported decision status "${st}".` };
    }
    out.status = st;
  }

  if (!partial || input.finalNotes !== undefined) {
    out.finalNotes = sanitizeText(input.finalNotes || '', 1000);
  }

  return { valid: true, data: out };
}

/**
 * Compute transparent user-defined weighted comparison scores for a decision's options.
 * Formula: weightedScore = round((Σ(optionScore[c] * criterion.weight) / Σ(criterion.weight)) * 10) / 10 (0..10 scale)
 *
 * Explicitly explains the math and clarifies it is a user-defined comparison aid,
 * NOT an objective prediction or automatic decision.
 *
 * @param {object} decision
 */
export function scoreDecisionOptions(decision) {
  const criteria = Array.isArray(decision?.criteria) ? decision.criteria : [];
  const options = Array.isArray(decision?.options) ? decision.options : [];
  const totalWeight = criteria.reduce((acc, c) => acc + Math.max(0, Number(c.weight) || 0), 0);

  const scoredOptions = options.map((opt) => {
    const breakdown = [];
    let weightedSum = 0;

    for (const c of criteria) {
      const w = Math.max(0, Number(c.weight) || 0);
      const rawScore = Number(opt.scores?.[c.id]);
      const score = Number.isFinite(rawScore) ? Math.max(0, Math.min(10, rawScore)) : 0;
      weightedSum += score * w;
      breakdown.push({
        criterionId: c.id,
        criterionName: c.name,
        weight: w,
        score,
        contribution: Number((score * w).toFixed(2)),
      });
    }

    const weightedScore = totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(2)) : null;
    const formulaText =
      totalWeight > 0
        ? `(${breakdown.map((b) => `${b.score}×${b.weight}`).join(' + ')}) / ${totalWeight} = ${weightedScore} / 10`
        : 'Add criteria with weight > 0 to compute a user-defined weighted score.';

    return {
      optionId: opt.id,
      optionName: opt.name,
      weightedScore,
      weightedPct: weightedScore !== null ? Math.round((weightedScore / 10) * 100) : 0,
      formulaText,
      breakdown,
    };
  });

  const ranked = scoredOptions
    .slice()
    .sort((a, b) => (b.weightedScore ?? -1) - (a.weightedScore ?? -1));

  return {
    totalWeight,
    criteriaCount: criteria.length,
    optionCount: options.length,
    options: scoredOptions,
    ranked,
    disclaimer:
      'User-defined comparison aid calculated strictly from your manually entered criteria weights and ratings — not an objective prediction or automated decision.',
  };
}

// ============================================================================
// 4. RELATIONSHIP MAPPING & DFS CIRCULAR DEPENDENCY DETECTION
// ============================================================================

export function makeEntityKey(entityType, entityId) {
  return `${String(entityType || '').toLowerCase()}:${String(entityId || '')}`;
}

/**
 * Check whether adding a directed "Depends On" relationship creates a circular dependency.
 * Also rejects self-references for any relationship type.
 */
export function wouldCreateRelationshipCycle(relationships, sourceType, sourceId, targetType, targetId, relType) {
  const srcKey = makeEntityKey(sourceType, sourceId);
  const tgtKey = makeEntityKey(targetType, targetId);
  if (srcKey === tgtKey) return true;
  if (relType !== RELATIONSHIP_TYPES.DEPENDS_ON) return false;

  // Build adjacency for existing Depends On edges: source -> [targets]
  const adj = new Map();
  for (const r of relationships || []) {
    if (r.type !== RELATIONSHIP_TYPES.DEPENDS_ON) continue;
    const from = makeEntityKey(r.sourceType, r.sourceId);
    const to = makeEntityKey(r.targetType, r.targetId);
    if (!adj.has(from)) adj.set(from, []);
    adj.get(from).push(to);
  }

  // Adding srcKey -> tgtKey creates a cycle iff tgtKey can already reach srcKey
  const visited = new Set();
  const stack = [tgtKey];
  while (stack.length > 0) {
    const cur = stack.pop();
    if (cur === srcKey) return true;
    if (visited.has(cur)) continue;
    visited.add(cur);
    const nexts = adj.get(cur) || [];
    for (const n of nexts) {
      if (!visited.has(n)) stack.push(n);
    }
  }
  return false;
}

export function validateRelationshipInput(input) {
  if (!input || typeof input !== 'object') {
    return { valid: false, error: 'Relationship payload must be an object.' };
  }
  const sourceType = String(input.sourceType || '').toLowerCase();
  const targetType = String(input.targetType || '').toLowerCase();
  const sourceId = sanitizeText(input.sourceId || '', 64);
  const targetId = sanitizeText(input.targetId || '', 64);
  const type = String(input.type || RELATIONSHIP_TYPES.RELATED_TO).trim();
  const note = sanitizeText(input.note || '', 200);

  if (!VALID_ENTITY_TYPES.has(sourceType) || !VALID_ENTITY_TYPES.has(targetType)) {
    return { valid: false, error: 'Invalid relationship entity type.' };
  }
  if (!sourceId || !targetId) {
    return { valid: false, error: 'Both source and target record IDs are required.' };
  }
  if (!VALID_REL_TYPES.has(type)) {
    return { valid: false, error: `Unsupported relationship type "${type}".` };
  }
  if (hasScriptMarker([input.note])) {
    return { valid: false, error: 'Executable script content is rejected in relationship notes.' };
  }

  return { valid: true, data: { sourceType, sourceId, targetType, targetId, type, note } };
}

// ============================================================================
// 5. DEFAULT INFORMATION INTELLIGENCE PANELS
// ============================================================================

export function createDefaultPanels() {
  const nowIso = new Date().toISOString();
  return [
    { id: 'panel-mission-overview', name: 'Mission Overview', type: TACTICAL_PANEL_TYPES.MISSION_OVERVIEW, missionId: 'all', size: 'standard', visible: true, updatedAt: nowIso },
    { id: 'panel-objective-overview', name: 'Objective Overview', type: TACTICAL_PANEL_TYPES.OBJECTIVE_OVERVIEW, missionId: 'all', size: 'standard', visible: true, updatedAt: nowIso },
    { id: 'panel-resource-overview', name: 'Resource Overview', type: TACTICAL_PANEL_TYPES.RESOURCE_OVERVIEW, missionId: 'all', size: 'standard', visible: true, updatedAt: nowIso },
    { id: 'panel-info-summary', name: 'Information Summary', type: TACTICAL_PANEL_TYPES.INFO_SUMMARY, missionId: 'all', size: 'standard', visible: true, updatedAt: nowIso },
    { id: 'panel-agent-overview', name: 'Agent Overview', type: TACTICAL_PANEL_TYPES.AGENT_OVERVIEW, missionId: 'all', size: 'compact', visible: true, updatedAt: nowIso },
    { id: 'panel-system-diag', name: 'System Diagnostics', type: TACTICAL_PANEL_TYPES.SYSTEM_DIAGNOSTICS, missionId: 'all', size: 'compact', visible: true, updatedAt: nowIso },
  ];
}

export function normalizePanelConfig(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = VALID_PANEL_TYPES.has(raw.type) ? raw.type : TACTICAL_PANEL_TYPES.CUSTOM_PANEL;
  const size = VALID_PANEL_SIZES.has(raw.size) ? raw.size : 'standard';
  return {
    id: sanitizeText(raw.id || `panel-${Date.now()}`, 64),
    name: sanitizeText(raw.name || 'Information Panel', 64) || 'Information Panel',
    type,
    missionId: sanitizeText(raw.missionId || 'all', 64) || 'all',
    selectedSources: Array.isArray(raw.selectedSources) ? raw.selectedSources.slice(0, 6) : ['missions', 'objectives', 'info'],
    size,
    visible: raw.visible !== false,
    updatedAt: raw.updatedAt || new Date().toISOString(),
  };
}

// ============================================================================
// 6. MISSION INTELLIGENCE REPORT GENERATOR (HONEST PROVENANCE + JSON/CSV)
// ============================================================================

/**
 * Generate a structured Mission Intelligence Report strictly from actual stored data.
 * Clearly labels Missing, User-Provided, Computed, and Simulated sections.
 */
export function buildMissionIntelligenceReport({
  mission,
  objectives = [],
  infoRecords = [],
  resources = [],
  decisions = [],
  relationships = [],
  timeline = [],
}) {
  if (!mission) {
    return { ok: false, error: 'Select a valid mission to generate a Mission Intelligence Report.' };
  }

  const nowIso = new Date().toISOString();
  const missionObjs = objectives.filter((o) => o.missionId === mission.id);
  const outstandingObjs = missionObjs.filter((o) => o.status !== 'Completed' && o.status !== 'Cancelled');
  const missionInfo = infoRecords.filter((i) => i.missionId === mission.id);
  const missionRes = resources.filter((r) => r.missionId === mission.id);
  const missionDecs = decisions.filter((d) => d.missionId === mission.id);
  const pendingDecs = missionDecs.filter((d) => d.status === DECISION_STATUSES.PENDING || d.status === DECISION_STATUSES.UNDER_REVIEW);
  const missionTl = timeline.filter((t) => t.missionId === mission.id).slice(0, 10);

  const missingDataFlags = [];
  if (!mission.description) missingDataFlags.push('Mission description not provided');
  if (!mission.dueDate) missingDataFlags.push('Mission due date not set');
  if (missionObjs.length === 0) missingDataFlags.push('No objectives associated with this mission');
  if (missionInfo.length === 0) missingDataFlags.push('No tactical information records logged');
  if (missionRes.length === 0) missingDataFlags.push('No mission resources recorded');

  const simulatedCount = missionInfo.filter((i) => i.isSimulated).length;

  const report = {
    reportId: `MIR-${Date.now().toString(36).toUpperCase()}`,
    generatedAt: nowIso,
    schemaVersion: TACTICAL_SCHEMA_VERSION,
    provenanceLegend: {
      userProvided: 'Entered manually by the user',
      computed: 'Calculated strictly from stored local IndexedDB records',
      simulated: simulatedCount > 0 ? `${simulatedCount} simulated information record(s) explicitly tagged` : 'None',
      missing: missingDataFlags,
    },
    mission: {
      id: mission.id,
      name: mission.name,
      category: mission.category,
      priority: mission.priority,
      status: mission.status,
      startDate: mission.startDate || 'Not Recorded',
      dueDate: mission.dueDate || 'Not Recorded',
      location: mission.location || 'Not Recorded',
      description: mission.description || 'Not Provided',
      provenance: 'User-Provided',
    },
    objectiveProgress: {
      total: missionObjs.length,
      completed: missionObjs.filter((o) => o.status === 'Completed').length,
      outstandingCount: outstandingObjs.length,
      overallProgressPct: mission.progress?.progressPct ?? 0,
      outstanding: outstandingObjs.map((o) => ({
        id: o.id,
        name: o.name,
        status: o.status,
        priority: o.priority,
        dueDate: o.dueDate || 'No Due Date',
        progressPct: o.progressPct ?? 0,
      })),
      provenance: 'Computed From Stored Records',
    },
    informationRecords: {
      total: missionInfo.length,
      verified: missionInfo.filter((i) => i.status === TACTICAL_INFO_STATUSES.VERIFIED).length,
      unverifiedOrNew: missionInfo.filter((i) => i.status !== TACTICAL_INFO_STATUSES.VERIFIED && i.status !== TACTICAL_INFO_STATUSES.ARCHIVED).length,
      simulated: simulatedCount,
      items: missionInfo.map((i) => ({
        id: i.id,
        title: i.title,
        category: i.category,
        status: i.status,
        priority: i.priority,
        source: i.sourceDescription,
        dataLabel: i.isSimulated ? 'Simulated' : i.status === TACTICAL_INFO_STATUSES.VERIFIED ? 'User-Verified' : 'User-Provided (Unverified)',
      })),
    },
    resourceAvailability: {
      total: missionRes.length,
      available: missionRes.filter((r) => r.status === RESOURCE_STATUSES.AVAILABLE).length,
      inUse: missionRes.filter((r) => r.status === RESOURCE_STATUSES.IN_USE).length,
      limited: missionRes.filter((r) => r.status === RESOURCE_STATUSES.LIMITED).length,
      unavailable: missionRes.filter((r) => r.status === RESOURCE_STATUSES.UNAVAILABLE).length,
      items: missionRes.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        quantity: r.quantity !== null && r.quantity !== undefined ? `${r.quantity}${r.unit ? ' ' + r.unit : ''}` : 'Not Specified',
        status: r.status,
      })),
      provenance: 'User-Provided',
    },
    decisions: {
      total: missionDecs.length,
      pendingCount: pendingDecs.length,
      pending: pendingDecs.map((d) => {
        const scored = scoreDecisionOptions(d);
        return {
          id: d.id,
          title: d.title,
          status: d.status,
          priority: d.priority,
          optionCount: scored.optionCount,
          topUserScoredOption: scored.ranked[0]?.weightedScore !== null && scored.ranked[0]
            ? `${scored.ranked[0].optionName} (${scored.ranked[0].weightedScore}/10 — user-weighted aid)`
            : 'No weighted options scored',
        };
      }),
      provenance: 'User-Provided Comparison Records',
    },
    relationshipsCount: relationships.filter((r) => r.sourceId === mission.id || r.targetId === mission.id).length,
    importantUpdates: missionTl.map((t) => ({
      timestamp: t.timestamp,
      category: t.category,
      summary: t.summary,
    })),
  };

  return { ok: true, report };
}

function csvEscape(val) {
  const s = String(val ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * Convert a generated Mission Intelligence Report into a clean, spreadsheet-safe CSV string.
 */
export function exportReportToCsv(report) {
  if (!report) return '';
  const rows = [
    ['Section', 'Record ID', 'Name / Title', 'Category / Type', 'Status', 'Details / Provenance'],
    [
      'Mission',
      report.mission.id,
      report.mission.name,
      report.mission.category,
      report.mission.status,
      `Priority: ${report.mission.priority} | Due: ${report.mission.dueDate} | Progress: ${report.objectiveProgress.overallProgressPct}% (${report.mission.provenance})`,
    ],
  ];

  for (const o of report.objectiveProgress.outstanding) {
    rows.push(['Outstanding Objective', o.id, o.name, o.priority, o.status, `Progress: ${o.progressPct}% | Due: ${o.dueDate}`]);
  }
  for (const i of report.informationRecords.items) {
    rows.push(['Information Record', i.id, i.title, i.category, i.status, `${i.dataLabel} | Source: ${i.source}`]);
  }
  for (const r of report.resourceAvailability.items) {
    rows.push(['Resource', r.id, r.name, r.category, r.status, `Quantity: ${r.quantity}`]);
  }
  for (const d of report.decisions.pending) {
    rows.push(['Pending Decision', d.id, d.title, d.priority, d.status, `Options: ${d.optionCount} | ${d.topUserScoredOption}`]);
  }

  return rows.map((row) => row.map(csvEscape).join(',')).join('\r\n');
}

// ============================================================================
// 7. UNIFIED 6-DOMAIN SEARCH & VISUAL ANALYTICS
// ============================================================================

/**
 * Unified search across Information Records, Resources, Decisions, Missions, Objectives & Agents.
 */
export function runUnifiedSearch(
  { infoRecords = [], resources = [], decisions = [], missions = [], objectives = [], agents = [] },
  query = {}
) {
  const q = String(query.search || '').trim().toLowerCase();
  const domain = query.domain && query.domain !== 'all' ? query.domain : null;
  const missionId = query.missionId && query.missionId !== 'all' ? query.missionId : null;
  const category = query.category && query.category !== 'all' ? String(query.category).toLowerCase() : null;
  const status = query.status && query.status !== 'all' ? String(query.status).toLowerCase() : null;
  const priority = query.priority && query.priority !== 'all' ? normalizeMissionPriority(query.priority).toLowerCase() : null;
  const tag = String(query.tag || '').trim().toLowerCase().replace(/^#+/, '');
  const dateFrom = query.dateFrom ? String(query.dateFrom).slice(0, 10) : null;
  const dateTo = query.dateTo ? String(query.dateTo).slice(0, 10) : null;

  const items = [];
  const pushItem = (rec) => {
    if (domain && rec.entityType !== domain) return;
    if (missionId && rec.missionId !== missionId) return;
    if (category && String(rec.category || '').toLowerCase() !== category) return;
    if (status && String(rec.status || '').toLowerCase() !== status) return;
    if (priority && String(rec.priority || '').toLowerCase() !== priority) return;
    if (tag && !(rec.tags || []).some((t) => String(t).toLowerCase().includes(tag))) return;

    const recDate = String(rec.updatedAt || rec.createdAt || '').slice(0, 10);
    if (dateFrom && recDate && recDate < dateFrom) return;
    if (dateTo && recDate && recDate > dateTo) return;

    if (q) {
      const hay = `${rec.id} ${rec.title} ${rec.subtitle} ${rec.category} ${rec.status} ${(rec.tags || []).join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return;
    }
    items.push(rec);
  };

  for (const i of infoRecords) {
    pushItem({ entityType: 'info', id: i.id, missionId: i.missionId, title: i.title, subtitle: i.description || i.sourceDescription, category: i.category, status: i.status, priority: i.priority, tags: i.tags || [], updatedAt: i.updatedAt, createdAt: i.createdAt });
  }
  for (const r of resources) {
    pushItem({ entityType: 'resource', id: r.id, missionId: r.missionId, title: r.name, subtitle: r.description || r.notes, category: r.category, status: r.status, priority: 'Normal', tags: [], updatedAt: r.updatedAt, createdAt: r.createdAt });
  }
  for (const d of decisions) {
    pushItem({ entityType: 'decision', id: d.id, missionId: d.missionId, title: d.title, subtitle: d.description, category: 'Decision', status: d.status, priority: d.priority, tags: [], updatedAt: d.updatedAt, createdAt: d.createdAt });
  }
  for (const m of missions) {
    pushItem({ entityType: 'mission', id: m.id, missionId: m.id, title: m.name, subtitle: m.description, category: m.category, status: m.status, priority: m.priority, tags: m.tags || [], updatedAt: m.updatedAt, createdAt: m.createdAt });
  }
  for (const o of objectives) {
    pushItem({ entityType: 'objective', id: o.id, missionId: o.missionId, title: o.name, subtitle: o.description, category: o.category, status: o.status, priority: o.priority, tags: o.tags || [], updatedAt: o.updatedAt, createdAt: o.createdAt });
  }
  for (const a of agents) {
    pushItem({ entityType: 'agent', id: a.id, missionId: null, title: a.name, subtitle: a.description, category: a.type || 'Agent', status: a.status, priority: 'Normal', tags: a.capabilities || [], updatedAt: a.lastActiveAt || a.registeredAt, createdAt: a.registeredAt });
  }

  return items.sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
}

/**
 * Compute real-data visualization breakdowns strictly from stored records.
 */
export function computeTacticalVisualSummaries({ missions = [], objectives = [], infoRecords = [], resources = [], decisions = [] }) {
  const countBy = (arr, fn) => {
    const map = {};
    for (const item of arr) {
      const k = fn(item) || 'Unspecified';
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  };

  return {
    missionProgressAvg:
      missions.length > 0
        ? Math.round(missions.reduce((acc, m) => acc + Number(m.progress?.progressPct || 0), 0) / missions.length)
        : 0,
    objectiveCompletionPct:
      objectives.length > 0
        ? Math.round((objectives.filter((o) => o.status === 'Completed').length / objectives.length) * 100)
        : 0,
    resourceAvailability: countBy(resources, (r) => r.status),
    infoCategories: countBy(infoRecords, (i) => i.category),
    decisionStatuses: countBy(decisions, (d) => d.status),
    infoVerification: {
      Verified: infoRecords.filter((i) => i.status === TACTICAL_INFO_STATUSES.VERIFIED).length,
      Reviewed: infoRecords.filter((i) => i.status === TACTICAL_INFO_STATUSES.REVIEWED).length,
      UnverifiedOrNew: infoRecords.filter((i) =>
        i.status === TACTICAL_INFO_STATUSES.NEW ||
        i.status === TACTICAL_INFO_STATUSES.UNREVIEWED ||
        i.status === TACTICAL_INFO_STATUSES.UNVERIFIED
      ).length,
      Archived: infoRecords.filter((i) => i.status === TACTICAL_INFO_STATUSES.ARCHIVED).length,
    },
  };
}

export { PRIORITY_WEIGHT };
