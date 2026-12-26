/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Status Monitoring & Situation Assessment Engine (Phase 05 — Milestone 04)
 *
 * Pure, transparent rule-based calculations strictly from actual stored records:
 * - Mission Status & Health evaluation (On Track / Needs Attention / Delayed / Completed / Insufficient Data)
 * - 8-Category Situation Assessment synthesis across all 9 real ARCANIS inputs
 * - Honest Data Provenance & Completeness (Confirmed / User-Provided / Auto-Collected /
 *   Estimated / Simulated / Missing — never fabricates a scientific certainty score)
 * - Assessment Comparison & JSON Export helpers
 */

import {
  DECISION_STATUSES,
  MISSION_HEALTH_STATES,
  MISSION_STATUSES,
  OBJECTIVE_TRACKING_STATUSES,
  RESOURCE_STATUSES,
  TACTICAL_INFO_STATUSES,
} from '../utils/constants.js';
import { classifyObjectiveDeadline, computeDependencyState, getLocalTodayIso } from './objective-schema.js';

export const MODULE_META = Object.freeze({
  name: 'SituationAssessmentEngine',
  milestone: 'Phase 05 — Milestone 04',
  implemented: true,
});

/**
 * Compute transparent Mission Status & Health snapshot strictly from actual stored records.
 * Never claims "On Track" for a mission with insufficient data.
 */
export function evaluateMissionStatus(
  mission,
  { objectives = [], infoRecords = [], resources = [], decisions = [], todayIso = getLocalTodayIso() }
) {
  const mObjs = objectives.filter((o) => o.missionId === mission.id);
  const mInfo = infoRecords.filter((i) => i.missionId === mission.id);
  const mRes = resources.filter((r) => r.missionId === mission.id);
  const mDec = decisions.filter((d) => d.missionId === mission.id);

  const openObjs = mObjs.filter(
    (o) => o.status !== OBJECTIVE_TRACKING_STATUSES.COMPLETED && o.status !== OBJECTIVE_TRACKING_STATUSES.CANCELLED
  );
  const completedObjs = mObjs.filter((o) => o.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED);
  const overdueObjs = openObjs.filter((o) => classifyObjectiveDeadline(o, todayIso).isOverdue);
  const upcomingObjs = openObjs.filter((o) => classifyObjectiveDeadline(o, todayIso).isUpcoming);
  const blockedObjs = openObjs.filter((o) => computeDependencyState(objectives, o).isBlocked);

  const unavailableRes = mRes.filter((r) => r.status === RESOURCE_STATUSES.UNAVAILABLE);
  const limitedRes = mRes.filter((r) => r.status === RESOURCE_STATUSES.LIMITED);
  const pendingDecs = mDec.filter(
    (d) => d.status === DECISION_STATUSES.PENDING || d.status === DECISION_STATUSES.UNDER_REVIEW
  );

  const isMissionDuePast =
    Boolean(mission.dueDate) &&
    mission.status !== MISSION_STATUSES.COMPLETED &&
    mission.status !== MISSION_STATUSES.CANCELLED &&
    mission.dueDate < todayIso;

  let health = MISSION_HEALTH_STATES.ON_TRACK;
  let healthReason = 'Active mission with no overdue tasks, blockers, or critical constraints.';

  if (mission.status === MISSION_STATUSES.COMPLETED) {
    health = MISSION_HEALTH_STATES.COMPLETED;
    healthReason = 'Mission is marked Completed.';
  } else if (mission.status === MISSION_STATUSES.CANCELLED) {
    health = MISSION_HEALTH_STATES.INSUFFICIENT_DATA;
    healthReason = 'Mission is Cancelled.';
  } else if (mObjs.length === 0 && mInfo.length === 0 && mRes.length === 0 && mDec.length === 0) {
    health = MISSION_HEALTH_STATES.INSUFFICIENT_DATA;
    healthReason = 'No objectives, information records, resources, or decisions recorded yet.';
  } else if (overdueObjs.length > 0 || isMissionDuePast) {
    health = MISSION_HEALTH_STATES.DELAYED;
    healthReason = `${overdueObjs.length} overdue objective(s)${isMissionDuePast ? ' and mission due date passed' : ''}.`;
  } else if (
    blockedObjs.length > 0 ||
    unavailableRes.length > 0 ||
    limitedRes.length > 0 ||
    pendingDecs.length > 0 ||
    mission.status === MISSION_STATUSES.PAUSED
  ) {
    health = MISSION_HEALTH_STATES.NEEDS_ATTENTION;
    const reasons = [];
    if (blockedObjs.length > 0) reasons.push(`${blockedObjs.length} blocked objective(s)`);
    if (unavailableRes.length > 0) reasons.push(`${unavailableRes.length} unavailable resource(s)`);
    if (limitedRes.length > 0) reasons.push(`${limitedRes.length} limited resource(s)`);
    if (pendingDecs.length > 0) reasons.push(`${pendingDecs.length} pending decision(s)`);
    if (mission.status === MISSION_STATUSES.PAUSED) reasons.push('mission is Paused');
    healthReason = reasons.join(', ');
  }

  return {
    missionId: mission.id,
    missionName: mission.name,
    category: mission.category,
    status: mission.status,
    priority: mission.priority,
    dueDate: mission.dueDate || null,
    overallProgressPct: mission.progress?.progressPct ?? 0,
    objectiveCompletion: {
      total: mObjs.length,
      completed: completedObjs.length,
      outstanding: openObjs.length,
      overdue: overdueObjs.length,
      upcoming: upcomingObjs.length,
      blocked: blockedObjs.length,
    },
    resourceAvailability: {
      total: mRes.length,
      available: mRes.filter((r) => r.status === RESOURCE_STATUSES.AVAILABLE).length,
      limited: limitedRes.length,
      unavailable: unavailableRes.length,
    },
    pendingDecisionsCount: pendingDecs.length,
    infoCount: mInfo.length,
    health,
    healthReason,
    updatedAt: mission.updatedAt,
  };
}

/**
 * Generate a comprehensive, provenance-labeled Situation Assessment from all 9 real inputs.
 */
export function buildSituationAssessment({
  mission = null,
  missions = [],
  objectives = [],
  infoRecords = [],
  resources = [],
  decisions = [],
  timeline = [],
  locationSnapshot = null,
  agentSnapshot = null,
  notifications = [],
  systemState = null,
  todayIso = getLocalTodayIso(),
}) {
  const nowIso = new Date().toISOString();
  const scopedMissions = mission ? [mission] : missions;
  const missionIds = new Set(scopedMissions.map((m) => m.id));

  const scopedObjs = mission ? objectives.filter((o) => o.missionId === mission.id) : objectives;
  const scopedInfo = mission ? infoRecords.filter((i) => i.missionId === mission.id) : infoRecords;
  const scopedRes = mission ? resources.filter((r) => r.missionId === mission.id) : resources;
  const scopedDecs = mission ? decisions.filter((d) => d.missionId === mission.id) : decisions;
  const scopedTl = (mission ? timeline.filter((t) => t.missionId === mission.id) : timeline).slice(0, 10);

  const snapshots = scopedMissions.map((m) =>
    evaluateMissionStatus(m, { objectives, infoRecords, resources, decisions, todayIso })
  );

  const outstandingTasks = scopedObjs
    .filter((o) => o.status !== OBJECTIVE_TRACKING_STATUSES.COMPLETED && o.status !== OBJECTIVE_TRACKING_STATUSES.CANCELLED)
    .map((o) => ({
      id: o.id,
      name: o.name,
      status: o.status,
      priority: o.priority,
      dueDate: o.dueDate || 'No Due Date',
      overdue: classifyObjectiveDeadline(o, todayIso).isOverdue,
      progressPct: o.progressPct ?? 0,
    }));

  const overdueTasks = outstandingTasks.filter((t) => t.overdue);
  const resourceConstraints = scopedRes
    .filter((r) => r.status === RESOURCE_STATUSES.LIMITED || r.status === RESOURCE_STATUSES.UNAVAILABLE)
    .map((r) => ({ id: r.id, name: r.name, status: r.status, category: r.category }));

  const pendingDecisions = scopedDecs
    .filter((d) => d.status === DECISION_STATUSES.PENDING || d.status === DECISION_STATUSES.UNDER_REVIEW)
    .map((d) => ({ id: d.id, title: d.title, status: d.status, priority: d.priority }));

  // Identified data gaps (never fabricate missing info)
  const dataGaps = [];
  if (scopedMissions.length === 0) dataGaps.push('No missions exist in local storage');
  if (scopedObjs.length === 0) dataGaps.push('No objectives tracked for this scope');
  if (scopedInfo.length === 0) dataGaps.push('No tactical information records logged');
  if (scopedRes.length === 0) dataGaps.push('No resource availability records logged');
  if (!locationSnapshot?.selected) dataGaps.push('No location selected or granted');

  // Provenance breakdown (honest — NO arbitrary scientific certainty percentage!)
  const verifiedInfoCount = scopedInfo.filter((i) => i.status === TACTICAL_INFO_STATUSES.VERIFIED).length;
  const simulatedInfoCount = scopedInfo.filter((i) => i.isSimulated).length;
  const userProvidedCount = scopedMissions.length + scopedObjs.length + scopedRes.length + scopedDecs.length + (scopedInfo.length - verifiedInfoCount - simulatedInfoCount);
  const autoCollectedCount = (agentSnapshot?.counts?.total || 0) + (notifications?.length || 0) + (locationSnapshot?.current ? 1 : 0);

  const presentDimensions = [
    scopedMissions.length > 0,
    scopedObjs.length > 0,
    scopedInfo.length > 0,
    scopedRes.length > 0,
    scopedDecs.length > 0,
    Boolean(locationSnapshot?.selected),
    (agentSnapshot?.counts?.total || 0) > 0,
  ].filter(Boolean).length;

  const completenessLabel =
    presentDimensions >= 6
      ? 'High Data Coverage (6–7/7 inputs present)'
      : presentDimensions >= 3
        ? `Partial Data Coverage (${presentDimensions}/7 inputs present)`
        : `Limited Data Coverage (${presentDimensions}/7 inputs present)`;

  // General productivity follow-up suggestions derived strictly from real gaps & blockers
  const suggestions = [];
  if (overdueTasks.length > 0) {
    suggestions.push(`Review ${overdueTasks.length} overdue objective(s) and update due dates or priorities.`);
  }
  if (resourceConstraints.length > 0) {
    suggestions.push(`Address ${resourceConstraints.length} limited/unavailable resource(s) affecting scope.`);
  }
  if (pendingDecisions.length > 0) {
    suggestions.push(`Review ${pendingDecisions.length} pending decision(s) in the Decision Support workbench.`);
  }
  const unverifiedInfo = scopedInfo.filter((i) => !i.isSimulated && i.status !== TACTICAL_INFO_STATUSES.VERIFIED && i.status !== TACTICAL_INFO_STATUSES.ARCHIVED);
  if (unverifiedInfo.length > 0) {
    suggestions.push(`Verify or review ${unverifiedInfo.length} unverified tactical information record(s).`);
  }
  if (scopedObjs.length === 0 && scopedMissions.length > 0) {
    suggestions.push('Break active mission(s) into trackable objectives so progress can be monitored accurately.');
  }
  if (suggestions.length === 0) {
    suggestions.push('All currently recorded items are up to date; continue monitoring deadlines and milestones.');
  }

  const currentStatus =
    snapshots.length === 0
      ? MISSION_HEALTH_STATES.INSUFFICIENT_DATA
      : snapshots.some((s) => s.health === MISSION_HEALTH_STATES.DELAYED)
        ? MISSION_HEALTH_STATES.DELAYED
        : snapshots.some((s) => s.health === MISSION_HEALTH_STATES.NEEDS_ATTENTION)
          ? MISSION_HEALTH_STATES.NEEDS_ATTENTION
          : snapshots.every((s) => s.health === MISSION_HEALTH_STATES.COMPLETED)
            ? MISSION_HEALTH_STATES.COMPLETED
            : snapshots.every((s) => s.health === MISSION_HEALTH_STATES.INSUFFICIENT_DATA)
              ? MISSION_HEALTH_STATES.INSUFFICIENT_DATA
              : MISSION_HEALTH_STATES.ON_TRACK;

  const scopeLabel = mission ? `Mission "${mission.name}"` : `Workspace (${scopedMissions.length} mission(s))`;
  const summary =
    `${scopeLabel} status is ${currentStatus}. ` +
    `${outstandingTasks.length} outstanding objective(s) (${overdueTasks.length} overdue), ` +
    `${resourceConstraints.length} resource constraint(s), and ${pendingDecisions.length} pending decision(s). ` +
    `Completeness: ${completenessLabel}.`;

  return {
    id: `ASM-${Date.now().toString(36).toUpperCase()}`,
    missionId: mission ? mission.id : null,
    scopeLabel,
    createdAt: nowIso,
    currentStatus,
    summary,
    categories: {
      missionProgress: {
        missionCount: scopedMissions.length,
        avgProgressPct:
          snapshots.length > 0
            ? Math.round(snapshots.reduce((a, s) => a + s.overallProgressPct, 0) / snapshots.length)
            : 0,
        healthBreakdown: snapshots.map((s) => ({ missionId: s.missionId, name: s.missionName, health: s.health, reason: s.healthReason })),
      },
      objectiveStatus: {
        total: scopedObjs.length,
        completed: scopedObjs.filter((o) => o.status === OBJECTIVE_TRACKING_STATUSES.COMPLETED).length,
        outstanding: outstandingTasks.length,
        overdue: overdueTasks.length,
      },
      resourceAvailability: {
        total: scopedRes.length,
        constraints: resourceConstraints,
      },
      informationCompleteness: {
        completenessLabel,
        verifiedInfoCount,
        totalInfoCount: scopedInfo.length,
        dataGaps,
      },
      deadlineStatus: {
        overdueCount: overdueTasks.length,
        upcomingCount: scopedObjs.filter((o) => classifyObjectiveDeadline(o, todayIso).isUpcoming).length,
      },
      pendingDecisions: {
        count: pendingDecisions.length,
        items: pendingDecisions,
      },
      agentAvailability: agentSnapshot?.counts || { total: 0, connectedDevices: 0, available: 0, offline: 0, unknown: 0 },
      generalSystemStatus: {
        coreStatus: systemState?.statusLabel || 'READY',
        online: systemState?.online !== false,
        unreadNotifications: notifications.filter((n) => !n.read && !n.dismissed).length,
      },
    },
    provenance: {
      confirmedDataCount: verifiedInfoCount,
      userProvidedDataCount: userProvidedCount,
      autoCollectedDataCount: autoCollectedCount,
      estimatedDataNote: 'Rule-based health indicators are derived estimates from recorded dates & counts, not scientific certainty.',
      simulatedDataCount: simulatedInfoCount,
      missingData: dataGaps,
      freshnessTimestamp: nowIso,
    },
    locationContext: locationSnapshot?.selected
      ? {
          name: locationSnapshot.selected.name,
          latitude: locationSnapshot.selected.latitude,
          longitude: locationSnapshot.selected.longitude,
          accuracyMeters: locationSnapshot.selected.accuracyMeters ?? null,
          source: locationSnapshot.selected.source,
        }
      : null,
    importantUpdates: scopedTl.map((t) => ({ timestamp: t.timestamp, category: t.category, summary: t.summary })),
    outstandingTasks,
    dataGaps,
    resourceConstraints,
    pendingDecisions,
    suggestedActions: suggestions,
    sourceRecordIds: {
      missionIds: [...missionIds],
      objectiveIds: scopedObjs.map((o) => o.id),
      infoIds: scopedInfo.map((i) => i.id),
      resourceIds: scopedRes.map((r) => r.id),
      decisionIds: scopedDecs.map((d) => d.id),
    },
  };
}

/**
 * Compare two saved Situation Assessments clearly without fabricating trends.
 */
export function compareAssessments(older, newer) {
  if (!older || !newer) return null;
  const oldObj = older.categories?.objectiveStatus || {};
  const newObj = newer.categories?.objectiveStatus || {};
  const oldDec = older.categories?.pendingDecisions?.count ?? 0;
  const newDec = newer.categories?.pendingDecisions?.count ?? 0;
  const oldRes = older.resourceConstraints?.length ?? 0;
  const newRes = newer.resourceConstraints?.length ?? 0;

  return {
    olderId: older.id,
    newerId: newer.id,
    statusChange: `${older.currentStatus} → ${newer.currentStatus}`,
    completedObjectivesDelta: (newObj.completed || 0) - (oldObj.completed || 0),
    overdueObjectivesDelta: (newObj.overdue || 0) - (oldObj.overdue || 0),
    pendingDecisionsDelta: newDec - oldDec,
    resourceConstraintsDelta: newRes - oldRes,
    comparedAt: new Date().toISOString(),
  };
}
