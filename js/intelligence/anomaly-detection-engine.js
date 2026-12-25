/**
 * ARCANIS — The Arcane Vision Engine
 * Rule-Based Anomaly & Alert Engine (Phase 02 — Milestone 04)
 *
 * Evaluates transparent, configurable system & metric anomaly rules and
 * explicitly tagged simulated test scenarios.
 *
 * STRICT SAFETY BOUNDARY:
 * - Does NOT detect real-world security threats.
 * - NEVER classifies people as threats or infers intent, emotion, or behavior.
 * - Only raises alerts for real system anomalies (camera/model/latency/failures/
 *   configurable count delta) or explicitly simulated test scenarios.
 */

import {
  DEFAULT_ANOMALY_RULES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SEVERITIES,
  SIMULATED_ANOMALY_SCENARIOS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from './realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'AnomalyDetectionEngine',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

const MAX_ALERTS = 30;

export class AnomalyDetectionEngine {
  /**
   * @param {{
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   notificationCenter?: import('./notification-center.js').NotificationCenter | null,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ eventManager, notificationCenter = null, storageService = null }) {
    this.eventManager = eventManager;
    this.notificationCenter = notificationCenter;
    this.storageService = storageService;

    this._rules = { ...DEFAULT_ANOMALY_RULES };
    this._alertCounter = 0;
    /** @type {Array<object>} */
    this._alerts = [];
    /** @type {Map<string, number>} */
    this._recentKeys = new Map();
  }

  init() {
    this._loadRules();
    return this.getRules();
  }

  getRules() {
    return { ...this._rules };
  }

  /**
   * Update and persist configurable anomaly detection rules safely.
   * @param {Partial<typeof DEFAULT_ANOMALY_RULES>} patch
   */
  updateRules(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getRules();

    for (const boolKey of [
      'cameraUnavailable',
      'modelFailure',
      'unexpectedSystemState',
      'suddenCountDelta',
      'repeatedFailures',
      'highProcessingLatency',
    ]) {
      if (typeof patch[boolKey] === 'boolean') {
        this._rules[boolKey] = patch[boolKey];
      }
    }

    if (typeof patch.suddenCountThreshold === 'number' && Number.isFinite(patch.suddenCountThreshold)) {
      this._rules.suddenCountThreshold = Math.max(1, Math.min(20, Math.round(patch.suddenCountThreshold)));
    }
    if (typeof patch.repeatedFailureThreshold === 'number' && Number.isFinite(patch.repeatedFailureThreshold)) {
      this._rules.repeatedFailureThreshold = Math.max(1, Math.min(10, Math.round(patch.repeatedFailureThreshold)));
    }
    if (typeof patch.latencyThresholdMs === 'number' && Number.isFinite(patch.latencyThresholdMs)) {
      this._rules.latencyThresholdMs = Math.max(200, Math.min(10_000, Math.round(patch.latencyThresholdMs)));
    }

    this._saveRules();
    return this.getRules();
  }

  /**
   * Evaluate rule-based system & metric checks on a real observation or runtime condition.
   * Never classifies people or normal scene content as a threat.
   * @param {{
   *   observation?: object | null,
   *   changes?: Array<object>,
   *   cameraInterrupted?: boolean,
   *   modelError?: string | null,
   *   consecutiveFailures?: number,
   *   systemOnline?: boolean,
   *   systemStatus?: string,
   * }} context
   */
  evaluate(context = {}) {
    const triggered = [];

    // Rule 1: Camera feed unavailable / interrupted
    if (this._rules.cameraUnavailable && context.cameraInterrupted) {
      const a = this._createAlert({
        dedupKey: 'rule:cameraUnavailable',
        ruleId: 'cameraUnavailable',
        title: 'Camera Feed Unavailable',
        severity: NOTIFICATION_SEVERITIES.WARNING,
        explanation: 'Rule triggered: Active environmental scan lost access to the local camera stream.',
        sourceModule: 'EnvironmentalScanner',
        simulated: false,
        details: { rule: 'cameraUnavailable' },
      });
      if (a) triggered.push(a);
    }

    // Rule 2: Recognition model failure
    if (this._rules.modelFailure && context.modelError) {
      const a = this._createAlert({
        dedupKey: `rule:modelFailure:${sanitizeText(context.modelError, 60)}`,
        ruleId: 'modelFailure',
        title: 'Recognition Model Failure',
        severity: NOTIFICATION_SEVERITIES.ERROR,
        explanation: `Rule triggered: Local vision model returned an error — ${sanitizeText(context.modelError, 140)}`,
        sourceModule: 'ObjectDetectionEngine',
        simulated: false,
        details: { rule: 'modelFailure', error: sanitizeText(context.modelError, 160) },
      });
      if (a) triggered.push(a);
    }

    // Rule 3: Repeated processing failures
    if (
      this._rules.repeatedFailures &&
      typeof context.consecutiveFailures === 'number' &&
      context.consecutiveFailures >= this._rules.repeatedFailureThreshold
    ) {
      const a = this._createAlert({
        dedupKey: `rule:repeatedFailures:${context.consecutiveFailures}`,
        ruleId: 'repeatedFailures',
        title: 'Repeated Processing Failures',
        severity: NOTIFICATION_SEVERITIES.ERROR,
        explanation: `Rule triggered: ${context.consecutiveFailures} consecutive environmental scan failures reached threshold (${this._rules.repeatedFailureThreshold}).`,
        sourceModule: 'EnvironmentalScanner',
        simulated: false,
        details: {
          rule: 'repeatedFailures',
          consecutiveFailures: context.consecutiveFailures,
          threshold: this._rules.repeatedFailureThreshold,
        },
      });
      if (a) triggered.push(a);
    }

    // Rule 4: Unexpected system state
    if (
      this._rules.unexpectedSystemState &&
      (context.systemStatus === 'ERROR' || context.systemStatus === 'DEGRADED')
    ) {
      const a = this._createAlert({
        dedupKey: `rule:unexpectedSystemState:${context.systemStatus}`,
        ruleId: 'unexpectedSystemState',
        title: `Unexpected System State (${context.systemStatus})`,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        explanation: `Rule triggered: Core system reported "${context.systemStatus}" while environmental awareness is active.`,
        sourceModule: 'SystemManager',
        simulated: false,
        details: { rule: 'unexpectedSystemState', systemStatus: context.systemStatus },
      });
      if (a) triggered.push(a);
    }

    // Rule 5: Sudden change in total detected object count (purely numeric, non-personal)
    if (this._rules.suddenCountDelta && Array.isArray(context.changes)) {
      const countChange = context.changes.find((c) => c.type === 'count-changed');
      const absDelta = countChange ? Math.abs(Number(countChange.details?.delta) || 0) : 0;
      if (absDelta >= this._rules.suddenCountThreshold) {
        const a = this._createAlert({
          dedupKey: `rule:suddenCountDelta:${context.observation?.observationId || Date.now()}`,
          ruleId: 'suddenCountDelta',
          title: 'Sudden Detection Count Delta',
          severity: NOTIFICATION_SEVERITIES.INFO,
          explanation: `Rule triggered: Total detected object count changed by ${absDelta} (threshold: ${this._rules.suddenCountThreshold}). Visual metric notice only.`,
          sourceModule: 'ChangeDetectionEngine',
          simulated: false,
          details: {
            rule: 'suddenCountDelta',
            observationId: context.observation?.observationId || null,
            delta: countChange.details?.delta,
            threshold: this._rules.suddenCountThreshold,
          },
        });
        if (a) triggered.push(a);
      }
    }

    // Rule 6: High processing latency (or measurable JS heap utilization where exposed)
    const durationMs = Number(context.observation?.processingMetadata?.durationMs || 0);
    if (this._rules.highProcessingLatency && durationMs >= this._rules.latencyThresholdMs) {
      const a = this._createAlert({
        dedupKey: `rule:highLatency:${Math.floor(Date.now() / 5000)}`,
        ruleId: 'highProcessingLatency',
        title: 'High Local Processing Latency',
        severity: NOTIFICATION_SEVERITIES.WARNING,
        explanation: `Rule triggered: Frame analysis took ${durationMs}ms, exceeding configured ${this._rules.latencyThresholdMs}ms threshold. Consider switching to Performance profile.`,
        sourceModule: 'SceneAnalysisEngine',
        simulated: false,
        details: {
          rule: 'highProcessingLatency',
          durationMs,
          thresholdMs: this._rules.latencyThresholdMs,
        },
      });
      if (a) triggered.push(a);
    }

    return triggered;
  }

  /**
   * Trigger an explicitly labeled Simulated Anomaly Scenario for testing the alert workflow.
   * @param {string} scenarioId
   */
  triggerSimulatedScenario(scenarioId) {
    const scenario = SIMULATED_ANOMALY_SCENARIOS.find((s) => s.id === scenarioId);
    if (!scenario) {
      return null;
    }

    return this._createAlert({
      dedupKey: `sim:${scenario.id}:${Date.now()}`,
      ruleId: scenario.ruleId,
      title: `[SIMULATION] ${scenario.label}`,
      severity: scenario.severity,
      explanation: scenario.explanation,
      sourceModule: 'AnomalySimulation',
      simulated: true,
      details: {
        scenarioId: scenario.id,
        rule: scenario.ruleId,
        simulated: true,
        note: 'Explicitly triggered simulation for testing alert UI and Notification Center integration.',
      },
    });
  }

  /**
   * Dismiss an alert by ID so users can acknowledge and clear active anomaly notices.
   * @param {string} alertId
   */
  dismissAlert(alertId) {
    const target = this._alerts.find((a) => a.id === alertId);
    if (!target || target.dismissed) return false;
    target.dismissed = true;
    target.dismissedAt = new Date().toISOString();

    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_ALERT_DISMISSED, {
      alertId: target.id,
      ruleId: target.ruleId,
      simulated: target.simulated,
    });
    return true;
  }

  getActiveAlerts() {
    return this._alerts.filter((a) => !a.dismissed);
  }

  getAllAlerts() {
    return this._alerts.slice();
  }

  getAlertById(id) {
    return this._alerts.find((a) => a.id === id) || null;
  }

  clearAlerts() {
    this._alerts = [];
    this._recentKeys.clear();
  }

  _createAlert({ dedupKey, ruleId, title, severity, explanation, sourceModule, simulated, details }) {
    const now = Date.now();
    const lastTs = this._recentKeys.get(dedupKey);
    // Prevent duplicate alerts within 3 seconds for real rules
    if (!simulated && lastTs !== undefined && now - lastTs < 3000) {
      return null;
    }
    this._recentKeys.set(dedupKey, now);

    this._alertCounter += 1;
    const alert = {
      id: `anom-${now}-${this._alertCounter}`,
      ruleId,
      title: sanitizeText(title, 100),
      severity,
      explanation: sanitizeText(explanation, 240),
      timestamp: new Date(now).toISOString(),
      sourceModule: sanitizeText(sourceModule, 50),
      simulated: Boolean(simulated),
      dismissed: false,
      dismissedAt: null,
      details: details || {},
    };

    this._alerts = [alert, ...this._alerts].slice(0, MAX_ALERTS);

    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_ANOMALY_DETECTED, alert);

    if (this.notificationCenter) {
      const category =
        severity === NOTIFICATION_SEVERITIES.ERROR
          ? NOTIFICATION_CATEGORIES.ERROR
          : NOTIFICATION_CATEGORIES.WARNING;
      this.notificationCenter.notify({
        title: alert.title,
        description: alert.explanation,
        category,
        severity: alert.severity,
        sourceModule: alert.sourceModule,
      });
    }

    return alert;
  }

  _loadRules() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.ANOMALY_RULES, null);
    if (saved && typeof saved === 'object') {
      this.updateRules(saved);
    }
  }

  _saveRules() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.ANOMALY_RULES, this._rules);
    } catch {
      // Graceful fallback
    }
  }
}
