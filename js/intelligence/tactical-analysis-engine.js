/**
 * ARCANIS — The Arcane Vision Engine
 * Tactical Analysis & Intelligence Integration Engine (Phase 02 — Milestone 05)
 *
 * Orchestrates IntelligenceFusionEngine, DataCorrelationEngine,
 * InformationPriorityEngine, DecisionSupportSystem, IntelligenceReportGenerator,
 * historical comparisons, and IndexedDB report persistence (`intelligence_reports`).
 *
 * Strictly transparent rule-based local synthesis — never presents rule-based
 * logic as advanced AI and never violates the Strict Free AI Policy.
 */

import {
  DEFAULT_TACTICAL_CONFIG,
  PRIORITY_LEVELS,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { IntelligenceFusionEngine } from './intelligence-fusion-engine.js';
import { DataCorrelationEngine } from './data-correlation-engine.js';
import { InformationPriorityEngine } from './priority-engine.js';
import { DecisionSupportSystem } from './decision-support.js';
import { IntelligenceReportGenerator } from './report-generator.js';

export const MODULE_META = Object.freeze({
  name: 'TacticalAnalysisEngine',
  milestone: 'Phase 02 — Milestone 05',
  implemented: true,
});

export class TacticalAnalysisEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   systemManager?: import('../core/system-manager.js').SystemManager | null,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   informationTimeline?: import('./information-timeline.js').InformationTimeline | null,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    systemManager = null,
    storageService = null,
    informationTimeline = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.systemManager = systemManager;
    this.storageService = storageService;
    this.informationTimeline = informationTimeline;

    this.fusionEngine = new IntelligenceFusionEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      systemManager: this.systemManager,
    });
    this.correlationEngine = new DataCorrelationEngine({
      windowMs: DEFAULT_TACTICAL_CONFIG.correlationWindowMs,
    });
    this.priorityEngine = new InformationPriorityEngine({
      rules: DEFAULT_TACTICAL_CONFIG.priorityRules,
    });
    this.decisionSupport = new DecisionSupportSystem({
      rules: DEFAULT_TACTICAL_CONFIG.decisionRules,
    });
    this.reportGenerator = new IntelligenceReportGenerator();

    this._initialized = false;
    this._config = this._cloneDefaultConfig();
    this._previousFusion = null;
    this._reports = [];
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadConfig();
    await this.loadReports();

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, ({ scope, stores } = {}) => {
        if (scope === 'full' || (Array.isArray(stores) && stores.includes(STORAGE_STORES.INTELLIGENCE_REPORTS))) {
          this._reports = [];
          this._syncState();
        }
      })
    );

    this._syncState({ status: 'READY' });
  }

  /**
   * Execute a full local Tactical Analysis cycle:
   * Fusion -> Correlation -> Priority Assessment -> Historical Comparison -> Decision Support -> Summary
   * @param {{ explicitState?: object | null }} [options]
   */
  runTacticalSynthesis({ explicitState = null } = {}) {
    try {
      this._syncState({ status: 'PROCESSING', lastError: null });

      const fusedSnapshot = this.fusionEngine.fuse({
        enabledSources: this._config.enabledSources,
        explicitState,
      });

      this.correlationEngine.setWindowMs(this._config.correlationWindowMs);
      const correlations = this.correlationEngine.correlate(fusedSnapshot.records);
      if (correlations.length > 0) {
        this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_CORRELATED, {
          fusionId: fusedSnapshot.fusionId,
          correlationCount: correlations.length,
          timestamp: fusedSnapshot.timestamp,
        });
      }

      const priorityResult = this.priorityEngine.assessAll(fusedSnapshot.records);
      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PRIORITY_ASSIGNED, {
        fusionId: fusedSnapshot.fusionId,
        overallPriority: priorityResult.overallPriority,
        assessedCount: priorityResult.assessed.length,
        timestamp: fusedSnapshot.timestamp,
      });

      const historicalComparison = this._compareWithHistory(fusedSnapshot);
      const recommendations = this.decisionSupport.evaluate({
        fusedSnapshot,
        correlations,
        priorityResult,
      });

      const summary = {
        fusionId: fusedSnapshot.fusionId,
        timestamp: fusedSnapshot.timestamp,
        processingMethod: 'Rule-Based Local Synthesis (No Paid AI)',
        headline: fusedSnapshot.summary,
        overallPriority: priorityResult.overallPriority,
        correlationCount: correlations.length,
        recommendationCount: recommendations.length,
        conflictsCount: fusedSnapshot.conflicts.length,
        historicalComparison,
        explanation:
          'Synthesized locally via deterministic normalization, metadata correlation, configurable priority rules, and informational decision support.',
      };

      this._previousFusion = fusedSnapshot;

      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_SUMMARY_GENERATED, summary);

      this.stateManager.updateSlice('tactical', {
        initialized: true,
        status: 'COMPLETED',
        lastFusionAt: fusedSnapshot.timestamp,
        fusedSnapshot,
        correlations,
        priorities: priorityResult.assessed,
        overallPriority: priorityResult.overallPriority,
        recommendations,
        historicalComparison,
        summary,
        reports: this._reports.slice(),
        config: this.getConfig(),
        lastError: null,
      });

      return {
        ok: true,
        fusedSnapshot,
        correlations,
        priorityResult,
        recommendations,
        historicalComparison,
        summary,
      };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._syncState({ status: 'ERROR', lastError: msg });
      return { ok: false, error: msg };
    }
  }

  /**
   * Generate a structured Intelligence Report from the latest (or freshly run) tactical synthesis
   * and persist it locally to IndexedDB (`intelligence_reports`).
   * @param {{ title?: string }} [options]
   */
  async createReport({ title = '' } = {}) {
    let tac = this.stateManager.getSlice('tactical');
    if (!tac.fusedSnapshot) {
      const synth = this.runTacticalSynthesis();
      if (!synth.ok) return { ok: false, error: synth.error };
      tac = this.stateManager.getSlice('tactical');
    }

    const timelineSample =
      this._config.reportPreferences.includeTimelineSample && this.informationTimeline
        ? this.informationTimeline.getEntries().slice(0, 15)
        : [];

    const report = this.reportGenerator.generate({
      title,
      fusedSnapshot: tac.fusedSnapshot,
      correlations: tac.correlations || [],
      priorityResult: {
        overallPriority: tac.overallPriority || PRIORITY_LEVELS.INFORMATIONAL,
        assessed: tac.priorities || [],
        counts: this._countPriorities(tac.priorities || []),
      },
      recommendations: tac.recommendations || [],
      historicalComparison: tac.historicalComparison,
      timelineSample,
      includeSimulated: this._config.reportPreferences.includeSimulated,
    });

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.INTELLIGENCE_REPORTS, report);
        await this.storageService.enforceRetention(
          STORAGE_STORES.INTELLIGENCE_REPORTS,
          this._config.reportPreferences.maxStoredReports || 25
        );
        await this.loadReports();
      } catch {
        this._reports = [report, ...this._reports].slice(0, 25);
        this._syncState();
      }
    } else {
      this._reports = [report, ...this._reports].slice(0, 25);
      this._syncState();
    }

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_REPORT_CREATED, {
      reportId: report.reportId,
      title: report.title,
      overallPriority: report.overallPriority,
      createdAt: report.createdAt,
    });

    return { ok: true, report };
  }

  /**
   * Export an existing report as JSON, CSV, or print-friendly HTML string and emit intelligence:report-exported.
   * @param {string} reportId
   * @param {'json' | 'csv' | 'html'} format
   */
  exportReport(reportId, format = 'json') {
    const report = this._reports.find((r) => r.reportId === reportId || r.id === reportId);
    if (!report) return { ok: false, error: `Report "${reportId}" not found.` };

    let content = '';
    let mimeType = 'application/json';
    let ext = 'json';

    if (format === 'csv') {
      content = this.reportGenerator.toCSV(report);
      mimeType = 'text/csv;charset=utf-8';
      ext = 'csv';
    } else if (format === 'html') {
      content = this.reportGenerator.toPrintableHtml(report);
      mimeType = 'text/html;charset=utf-8';
      ext = 'html';
    } else {
      content = this.reportGenerator.toJSON(report);
    }

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_REPORT_EXPORTED, {
      reportId: report.reportId,
      format,
      exportedAt: new Date().toISOString(),
    });

    return {
      ok: true,
      filename: `${report.reportId.toLowerCase()}.${ext}`,
      mimeType,
      content,
      report,
    };
  }

  async loadReports() {
    if (!this.storageService) return this._reports;
    try {
      const list = await this.storageService.getAllRecords(STORAGE_STORES.INTELLIGENCE_REPORTS);
      list.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
      this._reports = list;
      this._syncState();
      return this._reports;
    } catch {
      return this._reports;
    }
  }

  async deleteReport(reportId) {
    if (this.storageService) {
      await this.storageService.deleteRecord(STORAGE_STORES.INTELLIGENCE_REPORTS, reportId);
      await this.loadReports();
    } else {
      this._reports = this._reports.filter((r) => r.id !== reportId);
      this._syncState();
    }
    return true;
  }

  async clearReports() {
    if (this.storageService) {
      await this.storageService.clearStore(STORAGE_STORES.INTELLIGENCE_REPORTS);
    }
    this._reports = [];
    this._syncState();
    return true;
  }

  getConfig() {
    return {
      enabledSources: { ...this._config.enabledSources },
      correlationWindowMs: this._config.correlationWindowMs,
      priorityRules: { ...this._config.priorityRules },
      decisionRules: { ...this._config.decisionRules },
      reportPreferences: { ...this._config.reportPreferences },
    };
  }

  updateConfig(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getConfig();

    if (patch.enabledSources && typeof patch.enabledSources === 'object') {
      for (const k of Object.keys(DEFAULT_TACTICAL_CONFIG.enabledSources)) {
        if (typeof patch.enabledSources[k] === 'boolean') {
          this._config.enabledSources[k] = patch.enabledSources[k];
        }
      }
    }
    if (typeof patch.correlationWindowMs === 'number' && Number.isFinite(patch.correlationWindowMs)) {
      this._config.correlationWindowMs = Math.max(1000, Math.min(120_000, Math.round(patch.correlationWindowMs)));
      this.correlationEngine.setWindowMs(this._config.correlationWindowMs);
    }
    if (patch.priorityRules) {
      this._config.priorityRules = this.priorityEngine.updateRules(patch.priorityRules);
    }
    if (patch.decisionRules) {
      this._config.decisionRules = this.decisionSupport.updateRules(patch.decisionRules);
    }
    if (patch.reportPreferences && typeof patch.reportPreferences === 'object') {
      const rp = patch.reportPreferences;
      if (typeof rp.includeSimulated === 'boolean') this._config.reportPreferences.includeSimulated = rp.includeSimulated;
      if (typeof rp.includeTimelineSample === 'boolean') this._config.reportPreferences.includeTimelineSample = rp.includeTimelineSample;
      if (typeof rp.maxStoredReports === 'number' && Number.isFinite(rp.maxStoredReports)) {
        this._config.reportPreferences.maxStoredReports = Math.max(5, Math.min(100, Math.round(rp.maxStoredReports)));
      }
    }

    this._saveConfig();
    this._syncState();
    return this.getConfig();
  }

  /**
   * Enrich existing InformationTimeline entries with computed priority tier and correlation links
   * without duplicating event storage.
   * @param {{ module?: string, category?: string, priority?: string }} [filters]
   */
  getIntegratedTimeline({ module = 'all', category = 'all', priority = 'all' } = {}) {
    if (!this.informationTimeline) return [];
    const baseEntries = this.informationTimeline.getEntries({ module, category });
    const corrs = this.stateManager.getSlice('tactical')?.correlations || [];

    return baseEntries
      .map((entry) => {
        const severity =
          entry.category === 'Error' ? 'error' : entry.category === 'Warning' ? 'warning' : 'info';
        const assessed = this.priorityEngine.assessItem({
          id: entry.id,
          sourceModule: entry.module,
          category: entry.category,
          severity,
          timestamp: entry.timestamp,
          summary: entry.summary,
        });
        const relatedLinks = corrs.filter(
          (c) => (c.sources || []).includes(entry.module) || (c.recordIds || []).includes(entry.id)
        );
        return {
          ...entry,
          priorityLevel: assessed.level,
          priorityReasons: assessed.reasons,
          relationshipCount: relatedLinks.length,
        };
      })
      .filter((item) => priority === 'all' || item.priorityLevel === priority);
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  _compareWithHistory(currentFusion) {
    if (!this._previousFusion) {
      return {
        available: false,
        summary: 'Baseline tactical fusion established. Run a subsequent fusion to compare changes over time.',
      };
    }

    const prev = this._previousFusion;
    const recordDelta = currentFusion.records.length - prev.records.length;
    const prevAnom = prev.modules?.anomalySystem?.activeCount || 0;
    const currAnom = currentFusion.modules?.anomalySystem?.activeCount || 0;
    const anomDelta = currAnom - prevAnom;

    return {
      available: true,
      previousFusionId: prev.fusionId,
      previousTimestamp: prev.timestamp,
      recordDelta,
      anomalyDelta: anomDelta,
      summary:
        `Compared to ${prev.fusionId}: fused records ${recordDelta >= 0 ? `+${recordDelta}` : recordDelta} ` +
        `(${prev.records.length} → ${currentFusion.records.length}), active anomalies ` +
        `${anomDelta >= 0 ? `+${anomDelta}` : anomDelta} (${prevAnom} → ${currAnom}).`,
    };
  }

  _countPriorities(assessed) {
    const counts = {
      [PRIORITY_LEVELS.CRITICAL]: 0,
      [PRIORITY_LEVELS.HIGH]: 0,
      [PRIORITY_LEVELS.NORMAL]: 0,
      [PRIORITY_LEVELS.LOW]: 0,
      [PRIORITY_LEVELS.INFORMATIONAL]: 0,
    };
    for (const item of assessed) {
      if (item.level in counts) counts[item.level] += 1;
    }
    return counts;
  }

  _cloneDefaultConfig() {
    return {
      enabledSources: { ...DEFAULT_TACTICAL_CONFIG.enabledSources },
      correlationWindowMs: DEFAULT_TACTICAL_CONFIG.correlationWindowMs,
      priorityRules: { ...DEFAULT_TACTICAL_CONFIG.priorityRules },
      decisionRules: { ...DEFAULT_TACTICAL_CONFIG.decisionRules },
      reportPreferences: { ...DEFAULT_TACTICAL_CONFIG.reportPreferences },
    };
  }

  _loadConfig() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.TACTICAL_CONFIG, null);
    if (saved && typeof saved === 'object') {
      this.updateConfig(saved);
    }
  }

  _saveConfig() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.TACTICAL_CONFIG, this._config);
    } catch {
      // Graceful fallback
    }
  }

  _syncState(patch = {}) {
    const curr = this.stateManager.getSlice('tactical');
    this.stateManager.updateSlice('tactical', {
      ...curr,
      initialized: this._initialized,
      reports: this._reports.slice(),
      config: this.getConfig(),
      ...patch,
    });
  }
}
