/**
 * ARCANIS — The Arcane Vision Engine
 * Safe Informational Decision Support System (Phase 02 — Milestone 05)
 *
 * Summarizes fused system state, highlights incomplete or conflicting module
 * outputs, flags low-confidence visual detections, and recommends transparent
 * information-management actions (e.g., review failed process, repeat scan).
 *
 * STRICT SAFETY BOUNDARY:
 * - Purely informational and explainable.
 * - NEVER provides attack, targeting, physical confrontation, or surveillance guidance.
 */

import { DEFAULT_TACTICAL_CONFIG, PRIORITY_LEVELS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'DecisionSupportSystem',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

export class DecisionSupportSystem {
  /**
   * @param {{ rules?: Partial<typeof DEFAULT_TACTICAL_CONFIG.decisionRules> }} [options]
   */
  constructor(options = {}) {
    this._rules = {
      ...DEFAULT_TACTICAL_CONFIG.decisionRules,
      ...(options.rules || {}),
    };
    this._recCounter = 0;
  }

  updateRules(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getRules();
    for (const k of ['warnOnLowConfidence', 'warnOnMissingSources', 'warnOnConflicts', 'suggestReviewOnFailures']) {
      if (typeof patch[k] === 'boolean') this._rules[k] = patch[k];
    }
    return this.getRules();
  }

  getRules() {
    return { ...this._rules };
  }

  /**
   * Generate structured, explainable informational recommendations from fused intelligence data.
   * @param {{
   *   fusedSnapshot: object,
   *   correlations: Array<object>,
   *   priorityResult: object,
   * }} context
   */
  evaluate({ fusedSnapshot, correlations = [], priorityResult = null }) {
    const recommendations = [];
    const addRec = ({ title, observationSummary, systemStatus, informationQuality, suggestedAction, priority, sourceModules, ruleApplied }) => {
      this._recCounter += 1;
      recommendations.push({
        id: `rec-ds-${Date.now()}-${this._recCounter}`,
        title,
        observationSummary,
        systemStatus,
        informationQuality,
        suggestedAction,
        priority,
        sourceModules,
        ruleApplied,
        method: 'Rule-Based Decision Support',
        timestamp: new Date().toISOString(),
      });
    };

    if (!fusedSnapshot) {
      addRec({
        title: 'Run Intelligence Fusion',
        observationSummary: 'No fused intelligence snapshot is available yet.',
        systemStatus: 'Awaiting fusion execution.',
        informationQuality: 'No module data fused.',
        suggestedAction: 'Run Intelligence Fusion to collect and correlate current module outputs.',
        priority: PRIORITY_LEVELS.INFORMATIONAL,
        sourceModules: ['IntelligenceFusionEngine'],
        ruleApplied: 'baseline-empty-check',
      });
      return recommendations;
    }

    // 1. Conflicting information between modules
    if (this._rules.warnOnConflicts && Array.isArray(fusedSnapshot.conflicts) && fusedSnapshot.conflicts.length > 0) {
      for (const conflict of fusedSnapshot.conflicts) {
        addRec({
          title: 'Conflicting Module Information Detected',
          observationSummary: conflict.description,
          systemStatus: 'Cross-module discrepancy flagged.',
          informationQuality: 'Conflicting outputs across modules.',
          suggestedAction: 'Inspect both source modules and refresh diagnostics or repeat the latest scan before relying on this summary.',
          priority: PRIORITY_LEVELS.HIGH,
          sourceModules: conflict.sources || ['IntelligenceFusionEngine'],
          ruleApplied: 'warnOnConflicts',
        });
      }
    }

    // 2. Low-confidence visual recognition / environmental observations
    const envObs = fusedSnapshot.modules?.environmentalAwareness?.currentObservation;
    const lowConfCount = envObs?.confidenceSummary?.lowConfidenceCount || 0;
    const recogLowConf = (fusedSnapshot.modules?.visualRecognition?.objects || []).filter(
      (o) => typeof o.confidencePct === 'number' && o.confidencePct < 50
    ).length;

    if (this._rules.warnOnLowConfidence && (lowConfCount > 0 || recogLowConf > 0)) {
      const catCount = (envObs?.categories || fusedSnapshot.modules?.visualRecognition?.categories || []).length;
      addRec({
        title: 'Low-Confidence Visual Detections Present',
        observationSummary: `${catCount} supported object category(ies) detected with ${Math.max(lowConfCount, recogLowConf)} low-confidence (<50%) result(s).`,
        systemStatus: 'Recognition completed with uncertain detections.',
        informationQuality: 'Some model predictions have low confidence (<50%).',
        suggestedAction: 'Review the original observation and consider repeating the scan under clearer lighting or framing before relying on the summary.',
        priority: PRIORITY_LEVELS.NORMAL,
        sourceModules: ['VisualRecognitionManager', 'EnvironmentalScanner'],
        ruleApplied: 'warnOnLowConfidence',
      });
    }

    // 3. Failed processing tasks or active technical anomalies
    const failedAnalysis = fusedSnapshot.modules?.dataAnalysis?.failedTasks || 0;
    const realAnomalies = (fusedSnapshot.modules?.anomalySystem?.activeAlerts || []).filter((a) => !a.simulated);
    if (this._rules.suggestReviewOnFailures && (failedAnalysis > 0 || realAnomalies.length > 0)) {
      addRec({
        title: 'Review Failed Tasks or Active System Anomalies',
        observationSummary: `${failedAnalysis} failed analysis task(s) and ${realAnomalies.length} active system anomaly alert(s) recorded.`,
        systemStatus: 'Degraded or error conditions reported by at least one module.',
        informationQuality: 'Partial failure history present.',
        suggestedAction: 'Inspect the Anomaly & Alert System and Data Analysis error messages, resolve input/model issues, and re-run affected tasks.',
        priority: realAnomalies.some((a) => a.severity === 'error')
          ? PRIORITY_LEVELS.CRITICAL
          : PRIORITY_LEVELS.HIGH,
        sourceModules: ['DataAnalysisEngine', 'AnomalyDetectionEngine'],
        ruleApplied: 'suggestReviewOnFailures',
      });
    }

    // 4. Incomplete / unavailable intelligence sources
    const missingModules = fusedSnapshot.missingSources || [];
    if (this._rules.warnOnMissingSources && missingModules.length > 0) {
      addRec({
        title: 'Incomplete Module Coverage',
        observationSummary: `${missingModules.length} configured source(s) have not produced data yet (${missingModules.join(', ')}).`,
        systemStatus: 'Partial intelligence coverage.',
        informationQuality: 'Incomplete dataset — only active modules contributed to this summary.',
        suggestedAction: 'Run Data Analysis, Visual Recognition, or Environmental Scan if you want fuller cross-module correlation.',
        priority: PRIORITY_LEVELS.LOW,
        sourceModules: missingModules,
        ruleApplied: 'warnOnMissingSources',
      });
    }

    // 5. Positive informational summary when everything is healthy & correlated
    if (recommendations.length === 0) {
      addRec({
        title: 'System Information Consistent',
        observationSummary: `Fused ${fusedSnapshot.records.length} normalized record(s) with ${correlations.length} metadata correlation(s) and no detected conflicts.`,
        systemStatus: fusedSnapshot.modules?.systemStatus?.status || 'READY',
        informationQuality: `Overall priority: ${priorityResult?.overallPriority || PRIORITY_LEVELS.INFORMATIONAL}.`,
        suggestedAction: 'Export a JSON or CSV Intelligence Report if you want a local snapshot of this session.',
        priority: PRIORITY_LEVELS.INFORMATIONAL,
        sourceModules: fusedSnapshot.activeSources || ['SystemManager'],
        ruleApplied: 'healthy-summary',
      });
    }

    return recommendations;
  }
}
