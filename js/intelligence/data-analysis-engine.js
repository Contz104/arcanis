/**
 * ARCANIS — The Arcane Vision Engine
 * Data Analysis Engine (Phase 02 — Milestone 01)
 *
 * Orchestrates safe JSON/dataset input parsing, validation, execution through
 * the existing Core Intelligence Processing Pipeline, standardized result
 * formatting, and privacy-respecting IndexedDB history management.
 */

import {
  ANALYSIS_TYPES,
  PIPELINE_STATUSES,
  PROCESSING_METHODS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { InformationProcessor } from './information-processor.js';

export const MODULE_META = Object.freeze({
  name: 'DataAnalysisEngine',
  milestone: 'Phase 02 — Milestone 01',
  implemented: true,
});

const SUPPORTED_ANALYSIS_TYPES = new Set(Object.values(ANALYSIS_TYPES));

export class DataAnalysisEngine {
  /**
   * @param {{
   *   processingPipeline: import('./processing-pipeline.js').ProcessingPipeline,
   *   storageService: import('../services/storage-service.js').StorageService,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   * }} deps
   */
  constructor({ processingPipeline, storageService, stateManager, eventManager }) {
    this.processingPipeline = processingPipeline;
    this.storageService = storageService;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.infoProcessor = new InformationProcessor();

    this._initialized = false;
    this._resultCounter = 0;
  }

  /**
   * Initialize engine and load genuine stored analysis history from IndexedDB.
   */
  async init() {
    if (this._initialized) return true;
    this._initialized = true;
    await this.loadHistory();
    return true;
  }

  isInitialized() {
    return this._initialized;
  }

  /**
   * Safely parse raw JSON text (or pass already-structured JS data).
   * Strictly uses JSON.parse — never evaluates executable code.
   * @param {unknown} rawInput
   * @returns {{ ok: boolean, data?: unknown, inputSummary?: object, error?: string }}
   */
  parseAndValidateInput(rawInput) {
    let parsed = rawInput;

    if (typeof rawInput === 'string') {
      const trimmed = rawInput.trim();
      if (!trimmed) {
        return { ok: false, error: 'Input is empty. Provide valid JSON (array, object, numeric series, or event records).' };
      }

      try {
        parsed = JSON.parse(trimmed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Syntax error';
        return { ok: false, error: `Invalid JSON input: ${msg}` };
      }
    }

    const validation = this.infoProcessor.validateData(parsed);
    if (!validation.valid) {
      return {
        ok: false,
        error: `Validation failed: ${validation.issues.join(' ')}`,
        inputSummary: {
          structureType: validation.structureType,
          recordCount: validation.recordCount,
        },
      };
    }

    return {
      ok: true,
      data: parsed,
      validation,
      inputSummary: {
        structureType: validation.structureType,
        recordCount: validation.recordCount,
        detectedTypes: validation.detectedTypes,
        missingValueCount: validation.missingValueCount,
      },
    };
  }

  /**
   * Run a supported analysis task through ProcessingPipeline and normalize
   * into the official ARCANIS Intelligence Result Format.
   * @param {{ analysisType: string, rawInput: unknown, signal?: AbortSignal | null }} params
   */
  async runAnalysis({ analysisType, rawInput, signal = null }) {
    const resultId = `res-${Date.now()}-${++this._resultCounter}`;
    const timestamp = new Date().toISOString();

    if (!SUPPORTED_ANALYSIS_TYPES.has(analysisType)) {
      const unsupportedResult = Object.freeze({
        resultId,
        taskId: null,
        analysisType: String(analysisType || 'unknown'),
        status: PIPELINE_STATUSES.UNSUPPORTED,
        inputSummary: null,
        data: null,
        confidence: null,
        processingMethod: PROCESSING_METHODS.RULE_BASED,
        processorId: null,
        fallbackUsed: false,
        durationMs: 0,
        timestamp,
        error: `Unsupported analysis type "${analysisType}".`,
      });
      this._recordTaskStats(unsupportedResult);
      this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_FAILED, unsupportedResult);
      return unsupportedResult;
    }

    const parsedCheck = this.parseAndValidateInput(rawInput);
    if (!parsedCheck.ok) {
      const failedResult = Object.freeze({
        resultId,
        taskId: null,
        analysisType,
        status: PIPELINE_STATUSES.FAILED,
        inputSummary: parsedCheck.inputSummary || null,
        data: null,
        confidence: null,
        processingMethod: PROCESSING_METHODS.RULE_BASED,
        processorId: null,
        fallbackUsed: false,
        durationMs: 0,
        timestamp,
        error: parsedCheck.error,
      });
      this._recordTaskStats(failedResult);
      this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_FAILED, failedResult);
      return failedResult;
    }

    this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_STARTED, {
      resultId,
      analysisType,
      inputSummary: parsedCheck.inputSummary,
    });

    // Respect user Intelligence preferences (always Free AI Policy; external consent false by default)
    const intelPrefs = this.stateManager.getSlice('settings').intelligence;
    const allowExternal =
      intelPrefs.processingMode === 'local-first' && Boolean(intelPrefs.externalConsent);

    const envelope = await this.processingPipeline.process({
      taskType: analysisType,
      input: parsedCheck.data,
      preferredProviderId: intelPrefs.preferredProviderId || 'local-engine',
      allowExternal,
      signal,
    });

    const method =
      envelope.selectedProcessor === 'local-engine'
        ? PROCESSING_METHODS.RULE_BASED
        : envelope.selectedProcessor
          ? PROCESSING_METHODS.LOCAL_AI
          : PROCESSING_METHODS.RULE_BASED;

    const standardResult = Object.freeze({
      resultId,
      taskId: envelope.taskId,
      analysisType,
      status: envelope.status,
      inputSummary: parsedCheck.inputSummary,
      data: envelope.result,
      // Deterministic calculations do not invent artificial confidence scores
      confidence: null,
      processingMethod: method,
      processorId: envelope.selectedProcessor,
      fallbackUsed: Boolean(envelope.fallbackUsed),
      durationMs: envelope.durationMs,
      timestamp: envelope.timestamp,
      error: envelope.error,
    });

    this._recordTaskStats(standardResult);

    if (standardResult.status === PIPELINE_STATUSES.COMPLETED) {
      this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_COMPLETED, standardResult);
      await this._saveResultIfPermitted(standardResult);
    } else if (standardResult.status === PIPELINE_STATUSES.CANCELLED) {
      this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_CANCELLED, standardResult);
    } else {
      this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_FAILED, standardResult);
    }

    return standardResult;
  }

  /**
   * Load persisted analysis records from IndexedDB sorted newest-first.
   */
  async loadHistory() {
    try {
      const all = await this.storageService.getAllRecords(STORAGE_STORES.INTELLIGENCE_HISTORY);
      const sorted = [...all].sort((a, b) =>
        String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
      );

      const completed = sorted.filter((r) => r.status === PIPELINE_STATUSES.COMPLETED).length;
      const failed = sorted.filter(
        (r) => r.status === PIPELINE_STATUSES.FAILED || r.status === PIPELINE_STATUSES.UNSUPPORTED
      ).length;

      const current = this.stateManager.getSlice('intelligence');
      this.stateManager.updateSlice('intelligence', {
        analysis: {
          ...current.analysis,
          totalTasks: Math.max(current.analysis.totalTasks, sorted.length),
          completedTasks: Math.max(current.analysis.completedTasks, completed),
          failedTasks: Math.max(current.analysis.failedTasks, failed),
          latestTimestamp: current.analysis.latestTimestamp || (sorted[0]?.timestamp ?? null),
          history: sorted,
        },
      });

      return sorted;
    } catch {
      return [];
    }
  }

  /**
   * Filter loaded history records by search text, analysis type, and status.
   * @param {{ query?: string, analysisType?: string, status?: string }} [criteria]
   */
  filterHistory({ query = '', analysisType = 'all', status = 'all' } = {}) {
    const history = this.stateManager.getSlice('intelligence').analysis?.history || [];
    const q = query.trim().toLowerCase();

    return history.filter((item) => {
      const itemType = item.analysisType || item.taskType || '';
      if (analysisType !== 'all' && itemType !== analysisType) return false;
      if (status !== 'all' && item.status !== status) return false;
      if (!q) return true;

      const haystack = `${item.id || ''} ${itemType} ${item.summary || ''} ${item.processingMethod || ''} ${item.status || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }

  /**
   * Delete a single stored analysis history record.
   * @param {string} recordId
   */
  async deleteHistoryRecord(recordId) {
    await this.storageService.deleteRecord(STORAGE_STORES.INTELLIGENCE_HISTORY, recordId);
    const remaining = await this.storageService.getAllRecords(STORAGE_STORES.INTELLIGENCE_HISTORY);
    const sorted = [...remaining].sort((a, b) =>
      String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
    );

    const current = this.stateManager.getSlice('intelligence');
    this.stateManager.updateSlice('intelligence', {
      analysis: {
        ...current.analysis,
        history: sorted,
      },
    });
    return true;
  }

  /**
   * Clear all stored analysis history records.
   */
  async clearHistory() {
    await this.storageService.clearStore(STORAGE_STORES.INTELLIGENCE_HISTORY);
    const current = this.stateManager.getSlice('intelligence');
    this.stateManager.updateSlice('intelligence', {
      analysis: {
        ...current.analysis,
        history: [],
      },
    });
    this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_HISTORY_CLEARED, {
      clearedAt: new Date().toISOString(),
    });
    return true;
  }

  _recordTaskStats(result) {
    const current = this.stateManager.getSlice('intelligence');
    const prev = current.analysis;
    const isCompleted = result.status === PIPELINE_STATUSES.COMPLETED;
    const isFailed =
      result.status === PIPELINE_STATUSES.FAILED ||
      result.status === PIPELINE_STATUSES.UNSUPPORTED;

    this.stateManager.updateSlice('intelligence', {
      analysis: {
        ...prev,
        totalTasks: prev.totalTasks + 1,
        completedTasks: prev.completedTasks + (isCompleted ? 1 : 0),
        failedTasks: prev.failedTasks + (isFailed ? 1 : 0),
        latestTimestamp: result.timestamp,
        latestResult: result,
      },
    });
  }

  async _saveResultIfPermitted(result) {
    const privacy = this.stateManager.getSlice('settings').privacy;
    if (privacy && privacy.diagnosticLogging === false) {
      return false;
    }

    const record = {
      id: result.resultId,
      taskId: result.taskId,
      analysisType: result.analysisType,
      taskType: result.analysisType,
      status: result.status,
      processingMethod: result.processingMethod,
      processorId: result.processorId,
      durationMs: result.durationMs,
      inputSummary: result.inputSummary,
      summary: result.data?.summary || '',
      timestamp: result.timestamp,
      error: result.error || null,
    };

    try {
      await this.storageService.putRecord(STORAGE_STORES.INTELLIGENCE_HISTORY, record);
      const limit = privacy?.retentionLimit || 50;
      await this.storageService.enforceRetention(STORAGE_STORES.INTELLIGENCE_HISTORY, limit);
      await this.loadHistory();

      this.eventManager.emit(SYSTEM_EVENTS.ANALYSIS_RESULT_SAVED, {
        id: record.id,
        analysisType: record.analysisType,
      });
      return true;
    } catch {
      return false;
    }
  }
}
