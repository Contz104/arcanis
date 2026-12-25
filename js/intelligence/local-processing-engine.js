/**
 * ARCANIS — The Arcane Vision Engine
 * Local Processing Engine (Phase 01 — Milestone 04)
 *
 * Provides privacy-first, on-device JavaScript processing across four
 * extensible categories without requiring any external cloud AI service:
 *   A. Data Processing (validation, filtering, transformation, aggregation, stats)
 *   B. Vision Processing (extensible frame/image interface for future MediaPipe)
 *   C. Pattern Analysis (rule-based pattern detection, correlation, threshold foundation)
 *   D. Information Processing (structured normalization & metadata attachment)
 */

import { ANALYSIS_TYPES, SERVICE_STATUS } from '../utils/constants.js';
import { StatisticalAnalyzer } from './statistical-analyzer.js';
import { PatternAnalyzer } from './pattern-analyzer.js';
import { InformationProcessor } from './information-processor.js';

export const MODULE_META = Object.freeze({
  name: 'LocalProcessingEngine',
  milestone: 'Phase 01 — Milestone 04',
  implemented: true,
});

export class LocalProcessingEngine {
  constructor() {
    this._ready = false;
    /** @type {Map<string, Function>} */
    this._visionTasks = new Map();
    this.statisticalAnalyzer = new StatisticalAnalyzer();
    this.patternAnalyzer = new PatternAnalyzer();
    this.informationProcessor = new InformationProcessor();
    this._categories = [
      {
        id: 'data-processing',
        name: 'Data Processing',
        status: SERVICE_STATUS.READY,
        description: 'Local validation, filtering, transformation, aggregation, and basic statistics.',
      },
      {
        id: 'vision-processing',
        name: 'Vision Processing',
        status: SERVICE_STATUS.UNAVAILABLE,
        description: 'Extensible frame/image task interface staged for MediaPipe integration.',
      },
      {
        id: 'pattern-analysis',
        name: 'Pattern Analysis',
        status: SERVICE_STATUS.READY,
        description: 'Deterministic rule-based pattern detection, event correlation, and anomaly bounds.',
      },
      {
        id: 'information-processing',
        name: 'Information Processing',
        status: SERVICE_STATUS.READY,
        description: 'Structured payload normalization, metadata tagging, and completeness metrics.',
      },
    ];
  }

  /**
   * Initialize the local processing engine.
   */
  init() {
    this._ready = true;
    return this.getStatus();
  }

  isReady() {
    return this._ready;
  }

  /**
   * Register a future vision frame handler (e.g., MediaPipe Face Landmarker in later milestones).
   * @param {string} taskId
   * @param {(frameInput: unknown) => Promise<unknown> | unknown} handler
   */
  registerVisionTask(taskId, handler) {
    if (typeof taskId !== 'string' || typeof handler !== 'function') {
      throw new TypeError('[ARCANIS LocalProcessingEngine] registerVisionTask requires (string, function).');
    }
    this._visionTasks.set(taskId, handler);
    const visionCat = this._categories.find((c) => c.id === 'vision-processing');
    if (visionCat) {
      visionCat.status = SERVICE_STATUS.READY;
    }
  }

  /**
   * List registered vision task identifiers.
   */
  listVisionTasks() {
    return Array.from(this._visionTasks.keys());
  }

  /**
   * Return current engine status and processing category descriptors.
   */
  getStatus() {
    return {
      ready: this._ready,
      status: this._ready ? SERVICE_STATUS.READY : SERVICE_STATUS.INITIALIZING,
      modules: this._categories.map((c) => Object.freeze({ ...c })),
      visionTasksRegistered: this._visionTasks.size,
    };
  }

  /**
   * Execute a validated local processing task.
   * Never fabricates results when inputs are missing or unsupported.
   * @param {{ taskType: string, requiredCapability: string, input: any }} task
   */
  async execute(task) {
    if (!this._ready) {
      throw new Error('LocalProcessingEngine is not initialized.');
    }

    const taskType = task.taskType;
    const capability = task.requiredCapability || task.taskType;

    // Phase 02 dedicated analysis task types
    if (taskType === ANALYSIS_TYPES.STATISTICAL) {
      return this.statisticalAnalyzer.analyze(task.input);
    }
    if (taskType === ANALYSIS_TYPES.TRANSFORMATION) {
      return this.informationProcessor.transformAndOrganize(task.input);
    }
    if (taskType === ANALYSIS_TYPES.EXTRACTION) {
      return this.informationProcessor.extractInformation(task.input);
    }
    if (taskType === ANALYSIS_TYPES.PATTERN && !task.input?.bounds) {
      return this.patternAnalyzer.analyze(task.input);
    }

    switch (capability) {
      case 'data-processing':
        return this._runDataProcessing(task.input);
      case 'pattern-analysis':
        return this._runPatternAnalysis(task.input);
      case 'information-processing':
        return this._runInformationProcessing(task.input);
      case 'vision-processing':
        return this._runVisionProcessing(task.input);
      default:
        throw new Error(`LocalProcessingEngine does not support task capability "${capability}".`);
    }
  }

  /**
   * A. Data Processing: validation, filtering, optional transform, basic statistics.
   * @param {{ values?: unknown[], minFilter?: number, maxFilter?: number, scale?: number }} input
   */
  _runDataProcessing(input) {
    const rawValues = Array.isArray(input) ? input : Array.isArray(input?.values) ? input.values : null;
    if (!rawValues) {
      throw new Error('Data Processing requires an array of numeric values in input or input.values.');
    }

    const validNumbers = rawValues.filter((v) => typeof v === 'number' && Number.isFinite(v));
    const filtered = validNumbers.filter((v) => {
      if (typeof input?.minFilter === 'number' && v < input.minFilter) return false;
      if (typeof input?.maxFilter === 'number' && v > input.maxFilter) return false;
      return true;
    });

    const scale = typeof input?.scale === 'number' && Number.isFinite(input.scale) ? input.scale : 1;
    const transformed = filtered.map((v) => Number((v * scale).toFixed(4)));

    const count = transformed.length;
    const sum = transformed.reduce((acc, n) => acc + n, 0);
    const min = count > 0 ? Math.min(...transformed) : null;
    const max = count > 0 ? Math.max(...transformed) : null;
    const mean = count > 0 ? Number((sum / count).toFixed(4)) : null;

    return {
      category: 'data-processing',
      inputCount: rawValues.length,
      validCount: validNumbers.length,
      filteredCount: count,
      stats: { count, sum: Number(sum.toFixed(4)), min, max, mean },
      transformed,
    };
  }

  /**
   * B. Vision Processing: extensible frame/image dispatch interface.
   * @param {{ visionTaskId?: string, frame?: unknown }} input
   */
  async _runVisionProcessing(input) {
    const taskId = input?.visionTaskId;
    if (!taskId || !this._visionTasks.has(taskId)) {
      throw new Error('No vision processing task is registered yet (MediaPipe integration arrives in a future milestone).');
    }
    const handler = this._visionTasks.get(taskId);
    return handler(input.frame);
  }

  /**
   * C. Pattern Analysis: deterministic rule evaluation, event correlation, anomaly bounds.
   * @param {{ events?: Array<{ category?: string, value?: number }>, bounds?: { min?: number, max?: number } }} input
   */
  _runPatternAnalysis(input) {
    const events = Array.isArray(input?.events) ? input.events : [];
    const bounds = input?.bounds || {};

    /** @type {Record<string, number>} */
    const correlationByCategory = {};
    const anomalies = [];

    for (let i = 0; i < events.length; i += 1) {
      const item = events[i];
      const cat = item && typeof item.category === 'string' ? item.category : 'uncategorized';
      correlationByCategory[cat] = (correlationByCategory[cat] || 0) + 1;

      if (typeof item?.value === 'number' && Number.isFinite(item.value)) {
        if (typeof bounds.min === 'number' && item.value < bounds.min) {
          anomalies.push({ index: i, category: cat, value: item.value, rule: `below-min(${bounds.min})` });
        }
        if (typeof bounds.max === 'number' && item.value > bounds.max) {
          anomalies.push({ index: i, category: cat, value: item.value, rule: `above-max(${bounds.max})` });
        }
      }
    }

    return {
      category: 'pattern-analysis',
      eventsEvaluated: events.length,
      correlationByCategory,
      anomaliesDetected: anomalies.length,
      anomalies,
      note: 'Deterministic local rule analysis only.',
    };
  }

  /**
   * D. Information Processing: structured normalization & completeness metadata.
   * @param {Record<string, unknown>} input
   */
  _runInformationProcessing(input) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new Error('Information Processing requires a structured object payload.');
    }

    const keys = Object.keys(input);
    const normalized = {};
    let populated = 0;

    for (const key of keys) {
      const val = input[key];
      if (val !== undefined && val !== null && val !== '') {
        populated += 1;
        normalized[key] = typeof val === 'string' ? val.trim() : val;
      }
    }

    const completeness = keys.length > 0 ? Number((populated / keys.length).toFixed(2)) : 0;

    return {
      category: 'information-processing',
      normalized,
      metadata: {
        fieldCount: keys.length,
        populatedFields: populated,
        completenessRatio: completeness,
        normalizedAt: new Date().toISOString(),
      },
    };
  }
}
