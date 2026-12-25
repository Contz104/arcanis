/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Intelligence Fusion Engine (Phase 02 — Milestone 05)
 *
 * Collects, validates, normalizes, deduplicates, and integrates live outputs
 * from all Phase 02 and Core ARCANIS modules while preserving strict source
 * attribution, timestamps, missing-module handling, and cross-module conflict
 * detection. Never fabricates missing module data.
 */

import { SYSTEM_EVENTS } from '../utils/constants.js';
import { sanitizeText } from './realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'IntelligenceFusionEngine',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

export class IntelligenceFusionEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   systemManager?: import('../core/system-manager.js').SystemManager | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, systemManager = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.systemManager = systemManager;
    this._fusionCounter = 0;
  }

  /**
   * Fuse current state across all enabled ARCANIS intelligence sources.
   * Gracefully handles missing/unavailable modules and detects cross-module conflicts.
   * @param {{
   *   enabledSources?: Record<string, boolean>,
   *   explicitState?: object | null,
   * }} [options]
   */
  fuse({ enabledSources = null, explicitState = null } = {}) {
    const fusionId = `fus-${Date.now()}-${++this._fusionCounter}`;
    const startedAt = new Date().toISOString();

    this.eventManager.emit(SYSTEM_EVENTS.FUSION_STARTED, {
      fusionId,
      timestamp: startedAt,
    });

    try {
      const state = explicitState || this.stateManager.getState();
      const enabled = enabledSources || {
        dataAnalysis: true,
        visualRecognition: true,
        realtimeEngine: true,
        environmentalAwareness: true,
        anomalySystem: true,
        notificationCenter: true,
        systemStatus: true,
      };

      const activeSources = [];
      const missingSources = [];
      const records = [];
      const seenRecordKeys = new Set();
      let duplicatesRemoved = 0;

      const addRecord = (rec) => {
        if (!rec || !rec.id || !rec.sourceModule) return;
        const dedupKey = `${rec.sourceModule}|${rec.id}|${rec.category}|${rec.summary}`;
        if (seenRecordKeys.has(dedupKey)) {
          duplicatesRemoved += 1;
          return;
        }
        seenRecordKeys.add(dedupKey);
        records.push({
          ...rec,
          summary: sanitizeText(rec.summary, 220),
          timestamp: rec.timestamp || startedAt,
        });
      };

      const modules = {};

      // 1. System Status Manager
      if (enabled.systemStatus) {
        if (state.system) {
          activeSources.push('SystemManager');
          const modSummary = this.systemManager ? this.systemManager.getModuleSummary() : null;
          const sysStatus = state.system.online ? state.system.statusLabel : 'OFFLINE';
          modules.systemStatus = {
            available: true,
            status: sysStatus,
            online: Boolean(state.system.online),
            activeModules: modSummary?.active ?? state.realtime?.categories?.system?.activeModules ?? 0,
            lastError: state.system.lastError || null,
          };
          addRecord({
            id: `sys-${sysStatus}`,
            sourceModule: 'SystemManager',
            category: 'System',
            categories: ['System'],
            severity: sysStatus === 'ERROR' ? 'error' : sysStatus === 'OFFLINE' || sysStatus === 'DEGRADED' ? 'warning' : 'info',
            failed: sysStatus === 'ERROR',
            timestamp: startedAt,
            summary: `Core system status: ${sysStatus} (${modules.systemStatus.activeModules} active modules).`,
          });
        } else {
          missingSources.push('SystemManager');
          modules.systemStatus = { available: false };
        }
      }

      // 2. Data Analysis & Information Processing Engine
      if (enabled.dataAnalysis) {
        const analysis = state.intelligence?.analysis;
        if (analysis) {
          activeSources.push('DataAnalysisEngine');
          modules.dataAnalysis = {
            available: true,
            totalTasks: analysis.totalTasks || 0,
            completedTasks: analysis.completedTasks || 0,
            failedTasks: analysis.failedTasks || 0,
            latestTimestamp: analysis.latestTimestamp || null,
            latestSummary: analysis.latestResult?.summary || null,
          };
          if (analysis.latestResult) {
            addRecord({
              id: analysis.latestResult.resultId || 'da-latest',
              sourceModule: 'DataAnalysisEngine',
              category: 'Analysis',
              categories: ['Analysis', analysis.latestResult.analysisType || 'local-analysis'],
              severity: analysis.latestResult.status === 'FAILED' ? 'warning' : 'info',
              failed: analysis.latestResult.status === 'FAILED',
              timestamp: analysis.latestResult.timestamp || analysis.latestTimestamp || startedAt,
              summary: analysis.latestResult.summary || `Completed ${analysis.latestResult.analysisType}.`,
            });
          } else {
            missingSources.push('DataAnalysisEngine (no tasks run)');
          }
        } else {
          missingSources.push('DataAnalysisEngine');
          modules.dataAnalysis = { available: false };
        }
      }

      // 3. Visual Recognition System
      if (enabled.visualRecognition) {
        const recog = state.recognition;
        if (recog) {
          activeSources.push('VisualRecognitionManager');
          const catNames = (recog.categories || []).map((c) => c.category || c);
          modules.visualRecognition = {
            available: true,
            status: recog.status,
            modelStatus: recog.modelStatus,
            objectCount: (recog.objects || []).length,
            categories: catNames,
            objects: recog.objects || [],
            lastProcessingMs: recog.lastProcessingMs || 0,
            error: recog.error || null,
          };
          if (recog.lastResult || recog.error) {
            addRecord({
              id: recog.lastResult?.recognitionId || `recog-${recog.status}`,
              sourceModule: 'VisualRecognitionManager',
              category: 'Recognition',
              categories: ['Recognition', ...catNames],
              severity: recog.error ? 'error' : 'info',
              failed: Boolean(recog.error),
              timestamp: recog.lastTimestamp || startedAt,
              summary: recog.error
                ? `Visual recognition error: ${recog.error}`
                : `Detected ${(recog.objects || []).length} object(s) (${catNames.join(', ') || 'none'}).`,
            });
          } else {
            missingSources.push('VisualRecognitionManager (idle)');
          }
        } else {
          missingSources.push('VisualRecognitionManager');
          modules.visualRecognition = { available: false };
        }
      }

      // 4. Real-Time Intelligence Engine
      if (enabled.realtimeEngine) {
        const rt = state.realtime;
        if (rt && rt.initialized) {
          activeSources.push('RealTimeDataEngine');
          modules.realtimeEngine = {
            available: true,
            paused: Boolean(rt.paused),
            eventsProcessed: rt.eventsProcessed || 0,
            duplicatesSkipped: rt.duplicatesSkipped || 0,
            averageLatencyMs: rt.categories?.performance?.averageLatencyMs ?? null,
          };
          addRecord({
            id: `rt-snap-${rt.eventsProcessed || 0}`,
            sourceModule: 'RealTimeDataEngine',
            category: 'Intelligence',
            categories: ['Intelligence'],
            severity: 'info',
            timestamp: rt.lastUpdatedAt || startedAt,
            summary: `Processed ${rt.eventsProcessed || 0} normalized event(s) (${rt.duplicatesSkipped || 0} duplicates skipped).`,
          });
        } else {
          missingSources.push('RealTimeDataEngine');
          modules.realtimeEngine = { available: false };
        }
      }

      // 5. Environmental Awareness System
      if (enabled.environmentalAwareness) {
        const env = state.environment;
        if (env && env.initialized) {
          activeSources.push('EnvironmentalScanner');
          const obs = env.currentObservation;
          modules.environmentalAwareness = {
            available: true,
            status: env.status,
            currentObservation: obs || null,
            recentChangesCount: (env.recentChanges || []).length,
            historyCount: (env.history || []).length,
          };
          if (obs) {
            addRecord({
              id: obs.observationId,
              sourceModule: 'EnvironmentalScanner',
              category: 'Environment',
              categories: ['Environment', ...(obs.categories || [])],
              relatedIds: [obs.observationId],
              severity: 'info',
              timestamp: obs.timestamp || startedAt,
              summary: obs.summary,
            });
          } else {
            missingSources.push('EnvironmentalScanner (no observations yet)');
          }
        } else {
          missingSources.push('EnvironmentalScanner');
          modules.environmentalAwareness = { available: false };
        }
      }

      // 6. Anomaly & Alert System
      if (enabled.anomalySystem) {
        const env = state.environment;
        if (env && Array.isArray(env.anomalies)) {
          activeSources.push('AnomalyDetectionEngine');
          const activeAlerts = env.anomalies.filter((a) => !a.dismissed);
          const ruleCounts = new Map();
          for (const a of activeAlerts) {
            ruleCounts.set(a.ruleId, (ruleCounts.get(a.ruleId) || 0) + 1);
          }

          modules.anomalySystem = {
            available: true,
            activeCount: activeAlerts.length,
            simulatedCount: activeAlerts.filter((a) => a.simulated).length,
            activeAlerts,
          };

          for (const alert of activeAlerts.slice(0, 10)) {
            addRecord({
              id: alert.id,
              sourceModule: alert.sourceModule || 'AnomalyDetectionEngine',
              category: alert.simulated ? 'Simulation' : 'Anomaly',
              categories: [alert.simulated ? 'Simulation' : 'Anomaly', alert.ruleId],
              relatedIds: alert.details?.observationId ? [alert.details.observationId] : [],
              severity: alert.severity || 'warning',
              failed: alert.severity === 'error',
              repeatedAnomalyCount: ruleCounts.get(alert.ruleId) || 1,
              simulated: Boolean(alert.simulated),
              timestamp: alert.timestamp || startedAt,
              summary: `${alert.title}: ${alert.explanation}`,
            });
          }
        } else {
          missingSources.push('AnomalyDetectionEngine');
          modules.anomalySystem = { available: false, activeAlerts: [] };
        }
      }

      // 7. Notification Center
      if (enabled.notificationCenter) {
        const notif = state.realtime?.notifications;
        if (notif) {
          activeSources.push('NotificationCenter');
          modules.notificationCenter = {
            available: true,
            total: (notif.items || []).length,
            unreadCount: notif.unreadCount || 0,
          };
          for (const item of (notif.items || []).slice(0, 5)) {
            addRecord({
              id: item.id,
              sourceModule: 'NotificationCenter',
              category: item.category || 'System',
              categories: [item.category || 'System'],
              severity: item.severity || 'info',
              timestamp: item.timestamp || startedAt,
              summary: `${item.title} — ${item.description}`,
            });
          }
        } else {
          missingSources.push('NotificationCenter');
          modules.notificationCenter = { available: false };
        }
      }

      // 8. Detect genuine cross-module conflicts without fabricating assumptions
      const conflicts = this._detectConflicts(state, modules);

      const snapshot = {
        fusionId,
        timestamp: startedAt,
        activeSources,
        missingSources,
        records,
        duplicatesRemoved,
        conflicts,
        modules,
        summary: `Fused ${records.length} validated record(s) from ${activeSources.length} active module(s)${conflicts.length > 0 ? ` (${conflicts.length} conflict(s) flagged)` : ''}.`,
      };

      this.eventManager.emit(SYSTEM_EVENTS.FUSION_COMPLETED, {
        fusionId,
        recordCount: records.length,
        activeSourcesCount: activeSources.length,
        conflictsCount: conflicts.length,
        timestamp: startedAt,
      });

      return snapshot;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.eventManager.emit(SYSTEM_EVENTS.FUSION_FAILED, {
        fusionId,
        error: msg,
        timestamp: new Date().toISOString(),
      });
      throw error;
    }
  }

  _detectConflicts(state, modules) {
    const conflicts = [];

    // Conflict A: Visual Recognition and Environmental Observation have diverging counts from the same input type
    const recog = modules.visualRecognition;
    const envObs = modules.environmentalAwareness?.currentObservation;
    if (
      recog?.available &&
      envObs &&
      recog.objectCount > 0 &&
      envObs.objectCount !== recog.objectCount &&
      state.recognition?.lastTimestamp &&
      Math.abs(Date.parse(state.recognition.lastTimestamp) - Date.parse(envObs.timestamp)) <= 30_000
    ) {
      conflicts.push({
        id: 'conflict-vision-env-count',
        type: 'object-count-divergence',
        sources: ['VisualRecognitionManager', 'EnvironmentalScanner'],
        description: `Visual Recognition reports ${recog.objectCount} object(s) while Environmental Observation (${envObs.observationId}) reports ${envObs.objectCount} object(s) within the same window.`,
      });
    }

    // Conflict B: System status reports READY while non-simulated error anomalies are active
    const realErrors = (modules.anomalySystem?.activeAlerts || []).filter(
      (a) => !a.simulated && a.severity === 'error'
    );
    if (modules.systemStatus?.status === 'READY' && realErrors.length > 0) {
      conflicts.push({
        id: 'conflict-sys-ready-with-error',
        type: 'status-vs-anomaly-mismatch',
        sources: ['SystemManager', 'AnomalyDetectionEngine'],
        description: `Core System reports READY while ${realErrors.length} un-dismissed ERROR-level anomaly alert(s) remain active.`,
      });
    }

    return conflicts;
  }
}
