/**
 * ARCANIS — The Arcane Vision Engine
 * Intelligence Processing Pipeline & Controlled Fallback (Phase 01 — Milestone 04)
 *
 * Executes structured intelligence requests through a deterministic 8-step flow:
 *   INPUT -> INPUT VALIDATION -> TASK CLASSIFICATION -> CAPABILITY CHECK ->
 *   PROCESSOR SELECTION (Controlled Fallback) -> PROCESSING ->
 *   RESULT NORMALIZATION -> OUTPUT
 *
 * Enforces Strict Free AI Policy and Privacy Rules:
 * - Never silently falls back to a paid provider.
 * - Never routes to an external provider without explicit allowExternal consent.
 * - Never selects a processor lacking the required capability.
 */

import { PIPELINE_STATUSES, PROVIDER_STATUSES, SYSTEM_EVENTS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'ProcessingPipeline',
  milestone: 'Phase 01 — Milestone 04',
  implemented: true,
});

const TASK_CAPABILITY_MAP = Object.freeze({
  'data-analysis': 'data-processing',
  'data-processing': 'data-processing',
  'statistical-analysis': 'data-processing',
  'data-transformation': 'information-processing',
  'pattern-analysis': 'pattern-analysis',
  'event-correlation': 'pattern-analysis',
  'information-processing': 'information-processing',
  'information-normalization': 'information-processing',
  'information-extraction': 'information-processing',
  'vision-frame': 'vision-processing',
  'vision-processing': 'vision-processing',
  'tactical-summary': 'tactical-summary',
  'text-analysis': 'text-analysis',
});

export class ProcessingPipeline {
  /**
   * @param {{
   *   providerManager: import('../services/ai-provider-service.js').AIProviderManager,
   *   eventManager?: import('../core/event-manager.js').EventManager | null,
   *   stateManager?: import('../core/state-manager.js').StateManager | null,
   * }} deps
   */
  constructor({ providerManager, eventManager = null, stateManager = null }) {
    this.providerManager = providerManager;
    this.eventManager = eventManager;
    this.stateManager = stateManager;

    this._taskCounter = 0;
    /** @type {Set<string>} */
    this._cancelledTasks = new Set();
    /** @type {Set<string>} */
    this._activeTasks = new Set();
  }

  /**
   * Request cooperative cancellation for a queued or running task ID.
   * @param {string} taskId
   * @returns {boolean}
   */
  cancelTask(taskId) {
    if (!taskId) return false;
    this._cancelledTasks.add(taskId);
    return this._activeTasks.has(taskId);
  }

  /**
   * Process a structured intelligence request through the full 8-step pipeline.
   * @param {{
   *   taskId?: string,
   *   taskType: string,
   *   input: unknown,
   *   preferredProviderId?: string | null,
   *   allowExternal?: boolean,
   *   signal?: AbortSignal | null,
   * }} request
   */
  async process(request) {
    const startTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const taskId = request?.taskId || `arc-task-${++this._taskCounter}`;
    const timestamp = new Date().toISOString();
    const taskType = typeof request?.taskType === 'string' ? request.taskType.trim() : '';
    const inputMeta = this._describeInput(request?.input);

    // Step 1 & 2: INPUT & INPUT VALIDATION
    if (!request || !taskType) {
      return this._finalize({
        taskId,
        taskType: taskType || 'invalid',
        requiredCapability: null,
        inputMeta,
        selectedProcessor: null,
        fallbackUsed: false,
        fallbackReason: null,
        status: PIPELINE_STATUSES.FAILED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: null,
        error: 'Validation failed: request must specify a non-empty taskType.',
      });
    }

    if (request.input === undefined || request.input === null) {
      return this._finalize({
        taskId,
        taskType,
        requiredCapability: null,
        inputMeta,
        selectedProcessor: null,
        fallbackUsed: false,
        fallbackReason: null,
        status: PIPELINE_STATUSES.FAILED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: null,
        error: 'Validation failed: request input payload cannot be null or undefined.',
      });
    }

    if (this._isCancelled(taskId, request.signal)) {
      return this._finalize({
        taskId,
        taskType,
        requiredCapability: null,
        inputMeta,
        selectedProcessor: null,
        fallbackUsed: false,
        fallbackReason: null,
        status: PIPELINE_STATUSES.CANCELLED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: null,
        error: 'Task was cancelled before execution.',
      });
    }

    // Step 3: TASK CLASSIFICATION
    const requiredCapability = TASK_CAPABILITY_MAP[taskType] || null;
    if (!requiredCapability) {
      return this._finalize({
        taskId,
        taskType,
        requiredCapability: null,
        inputMeta,
        selectedProcessor: null,
        fallbackUsed: false,
        fallbackReason: null,
        status: PIPELINE_STATUSES.UNSUPPORTED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: null,
        error: `Unsupported task type "${taskType}". No compatible processor classification exists.`,
      });
    }

    // Step 4 & 5: CAPABILITY CHECK & CONTROLLED FALLBACK PROCESSOR SELECTION
    const selection = this._selectProcessorWithFallback({
      taskId,
      requiredCapability,
      preferredProviderId: request.preferredProviderId || null,
      allowExternal: Boolean(request.allowExternal),
    });

    if (!selection.provider) {
      return this._finalize({
        taskId,
        taskType,
        requiredCapability,
        inputMeta,
        selectedProcessor: null,
        fallbackUsed: selection.fallbackUsed,
        fallbackReason: selection.fallbackReason,
        status: PIPELINE_STATUSES.UNSUPPORTED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: null,
        error: selection.error,
      });
    }

    // Step 6: PROCESSING
    this._activeTasks.add(taskId);
    this._updatePipelineState('PROCESSING');

    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_STARTED, {
        taskId,
        taskType,
        selectedProcessor: selection.provider.id,
      });
    }

    try {
      const rawResult = await selection.provider.execute({
        taskId,
        taskType,
        requiredCapability,
        input: request.input,
      });

      if (this._isCancelled(taskId, request.signal)) {
        return this._finalize({
          taskId,
          taskType,
          requiredCapability,
          inputMeta,
          selectedProcessor: selection.provider.id,
          fallbackUsed: selection.fallbackUsed,
          fallbackReason: selection.fallbackReason,
          status: PIPELINE_STATUSES.CANCELLED,
          timestamp,
          durationMs: this._elapsed(startTime),
          result: null,
          error: 'Task was cancelled before completion.',
        });
      }

      // Step 7 & 8: RESULT NORMALIZATION & OUTPUT
      return this._finalize({
        taskId,
        taskType,
        requiredCapability,
        inputMeta,
        selectedProcessor: selection.provider.id,
        fallbackUsed: selection.fallbackUsed,
        fallbackReason: selection.fallbackReason,
        status: PIPELINE_STATUSES.COMPLETED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: rawResult,
        error: null,
      });
    } catch (error) {
      return this._finalize({
        taskId,
        taskType,
        requiredCapability,
        inputMeta,
        selectedProcessor: selection.provider.id,
        fallbackUsed: selection.fallbackUsed,
        fallbackReason: selection.fallbackReason,
        status: PIPELINE_STATUSES.FAILED,
        timestamp,
        durationMs: this._elapsed(startTime),
        result: null,
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      this._activeTasks.delete(taskId);
      this._cancelledTasks.delete(taskId);
      this._updatePipelineState(this._activeTasks.size > 0 ? 'PROCESSING' : 'IDLE');
    }
  }

  _selectProcessorWithFallback({ taskId, requiredCapability, preferredProviderId, allowExternal }) {
    const isSelectable = (provider) =>
      Boolean(
        provider &&
          !provider.isPaid &&
          (provider.status === PROVIDER_STATUSES.AVAILABLE ||
            provider.status === PROVIDER_STATUSES.CONNECTED) &&
          (!provider.isExternal || allowExternal) &&
          provider.capabilities.includes(requiredCapability) &&
          typeof provider.execute === 'function'
      );

    let fallbackReason = null;

    // 1. Check explicitly requested preferred provider first
    if (preferredProviderId) {
      const preferred = this.providerManager.getProvider(preferredProviderId);
      if (isSelectable(preferred)) {
        return { provider: preferred, fallbackUsed: false, fallbackReason: null, error: null };
      }

      if (!preferred) {
        fallbackReason = `Preferred provider "${preferredProviderId}" is not registered.`;
      } else if (preferred.isExternal && !allowExternal) {
        fallbackReason = `Preferred external provider "${preferredProviderId}" requires explicit user consent.`;
      } else if (!preferred.capabilities.includes(requiredCapability)) {
        fallbackReason = `Preferred provider "${preferredProviderId}" does not support "${requiredCapability}".`;
      } else {
        fallbackReason = `Preferred provider "${preferredProviderId}" is ${preferred.status}.`;
      }
    }

    // 2. Controlled fallback: prefer local compatible free providers first
    const compatibleLocal = this.providerManager.getAvailableProviders({
      capability: requiredCapability,
      allowExternal: false,
    });

    if (compatibleLocal.length > 0) {
      const chosen = compatibleLocal[0];
      const fallbackUsed = Boolean(preferredProviderId && chosen.id !== preferredProviderId);

      if (fallbackUsed) {
        this._recordFallback(taskId, preferredProviderId, chosen.id, fallbackReason);
      }

      return { provider: chosen, fallbackUsed, fallbackReason, error: null };
    }

    // 3. Only check external free providers if explicit user consent was provided
    if (allowExternal) {
      const compatibleExternal = this.providerManager.getAvailableProviders({
        capability: requiredCapability,
        allowExternal: true,
      });
      if (compatibleExternal.length > 0) {
        const chosen = compatibleExternal[0];
        const fallbackUsed = Boolean(preferredProviderId && chosen.id !== preferredProviderId);
        if (fallbackUsed) {
          this._recordFallback(taskId, preferredProviderId, chosen.id, fallbackReason);
        }
        return { provider: chosen, fallbackUsed, fallbackReason, error: null };
      }
    }

    return {
      provider: null,
      fallbackUsed: Boolean(preferredProviderId),
      fallbackReason,
      error: fallbackReason
        ? `${fallbackReason} No compatible local fallback processor supports "${requiredCapability}".`
        : `No available processor currently supports "${requiredCapability}".`,
    };
  }

  _recordFallback(taskId, preferredProviderId, selectedProcessor, reason) {
    if (this.stateManager) {
      const prev = this.stateManager.getSlice('intelligence')?.fallbackCount || 0;
      this.stateManager.updateSlice('intelligence', { fallbackCount: prev + 1 });
    }
    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_FALLBACK_ACTIVATED, {
        taskId,
        preferredProviderId,
        selectedProcessor,
        reason,
      });
    }
  }

  _finalize(envelope) {
    const frozen = Object.freeze(envelope);

    if (this.stateManager) {
      this.stateManager.updateSlice('intelligence', { lastTask: frozen });
    }

    if (this.eventManager) {
      if (envelope.status === PIPELINE_STATUSES.COMPLETED) {
        this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_COMPLETED, frozen);
      } else if (
        envelope.status === PIPELINE_STATUSES.FAILED ||
        envelope.status === PIPELINE_STATUSES.UNSUPPORTED ||
        envelope.status === PIPELINE_STATUSES.CANCELLED
      ) {
        this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_FAILED, frozen);
      }
    }

    return frozen;
  }

  _updatePipelineState(status) {
    if (this.stateManager) {
      this.stateManager.updateSlice('intelligence', { pipelineStatus: status });
    }
  }

  _isCancelled(taskId, signal) {
    return this._cancelledTasks.has(taskId) || Boolean(signal && signal.aborted);
  }

  _elapsed(startTime) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return Number(Math.max(0, now - startTime).toFixed(2));
  }

  _describeInput(input) {
    if (input === null) return { type: 'null' };
    if (Array.isArray(input)) return { type: 'array', length: input.length };
    if (typeof input === 'object') return { type: 'object', keys: Object.keys(input).length };
    return { type: typeof input };
  }
}
