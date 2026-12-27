/**
 * ARCANIS — AI Model Provider Architecture (Phase 02 — Milestone 01)
 *
 * Provider-independent AI model lifecycle & hardware acceleration registry.
 * Enforces exact 7 states:
 *   NOT_LOADED | LOADING | READY | RUNNING | ERROR | UNAVAILABLE | DISPOSED
 *
 * Never reports READY until real initialization succeeds.
 */

import { EVENTS, MODEL_STATES, MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'ai-model-manager',
  name: 'AI Model Integration & Provider Manager',
  domain: 'detection',
  phase: 'Phase 02',
  milestone: 'P02-M01',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Modular local AI model provider abstraction with WebGL/WebGPU/CPU acceleration probing and lifecycle management.',
  dependencies: ['core-app'],
});

export function detectHardwareAcceleration(env = {}) {
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
  const doc = env.document ?? (typeof document !== 'undefined' ? document : null);

  let webgl = false;
  try {
    if (doc && typeof doc.createElement === 'function') {
      const c = doc.createElement('canvas');
      webgl = Boolean(c && (c.getContext('webgl2') || c.getContext('webgl')));
    }
  } catch {
    webgl = false;
  }

  return {
    webgpu: Boolean(nav && 'gpu' in nav && nav.gpu),
    webgl,
    wasm: typeof WebAssembly === 'object',
    cpu: true,
  };
}

export class ModelProviderManager {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   logger?: import('../core/logger.js').Logger | null,
   *   errorHandler?: import('../core/error-handler.js').ErrorHandler | null,
   * }} deps
   */
  constructor({ stateStore, eventBus, logger = null, errorHandler = null }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.logger = logger;
    this.errorHandler = errorHandler;

    /** @type {Map<string, object>} */
    this._providers = new Map();
    this._activeProviderId = null;
    this._status = MODEL_STATES.NOT_LOADED;
    this._backend = 'None';
    this._lastError = null;
    this._acceleration = detectHardwareAcceleration();
  }

  init() {
    this._acceleration = detectHardwareAcceleration();
    this._syncState();
    return { acceleration: { ...this._acceleration }, status: this._status };
  }

  registerProvider(provider) {
    if (!provider || !provider.id || typeof provider.load !== 'function' || typeof provider.detectVideo !== 'function') {
      throw new TypeError('[ARCANIS ModelProviderManager] Provider must implement id, load(), detectVideo(), and dispose().');
    }
    this._providers.set(provider.id, provider);
    if (!this._activeProviderId) this._activeProviderId = provider.id;
    this._syncState();
    return provider.id;
  }

  getActiveProvider() {
    return this._activeProviderId ? this._providers.get(this._activeProviderId) || null : null;
  }

  getStatus() {
    return {
      status: this._status,
      providerId: this._activeProviderId,
      backend: this._backend,
      acceleration: { ...this._acceleration },
      modelInfo: this.getActiveProvider()?.getModelInfo?.() || null,
      error: this._lastError,
    };
  }

  isReady() {
    return this._status === MODEL_STATES.READY || this._status === MODEL_STATES.RUNNING;
  }

  async loadActiveModel(options = {}) {
    const provider = this.getActiveProvider();
    if (!provider) {
      this._status = MODEL_STATES.UNAVAILABLE;
      this._lastError = 'No compatible AI model provider is registered.';
      this._syncState();
      return { ok: false, status: this._status, error: this._lastError };
    }

    if (typeof provider.checkCompatibility === 'function') {
      const compat = provider.checkCompatibility(this._acceleration);
      if (!compat.compatible) {
        this._status = MODEL_STATES.UNAVAILABLE;
        this._lastError = compat.reason || 'Current browser environment cannot run this vision model.';
        this._syncState();
        this.eventBus.emit(EVENTS.MODEL_ERROR, { providerId: provider.id, error: this._lastError });
        return { ok: false, status: this._status, error: this._lastError };
      }
    }

    if (this.isReady()) {
      if (typeof provider.configure === 'function') {
        await provider.configure(options);
      }
      return { ok: true, status: this._status, backend: this._backend };
    }

    this._status = MODEL_STATES.LOADING;
    this._lastError = null;
    this._syncState();
    this.logger?.info('AIModel', `Loading ${provider.getModelInfo().name}…`);

    try {
      const res = await provider.load(options);
      this._status = MODEL_STATES.READY;
      this._backend = res?.backend || 'CPU';
      this._lastError = null;
      this._syncState();

      this.logger?.info('AIModel', `Model ready (${provider.getModelInfo().name} on ${this._backend} backend).`);
      this.eventBus.emit(EVENTS.MODEL_LOADED, {
        providerId: provider.id,
        modelInfo: provider.getModelInfo(),
        backend: this._backend,
        loadMs: res?.loadMs ?? 0,
      });
      return { ok: true, status: this._status, backend: this._backend, loadMs: res?.loadMs ?? 0 };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Model failed to initialize.');
      this._status = MODEL_STATES.ERROR;
      this._backend = 'None';
      this._lastError = msg;
      this._syncState();
      this.errorHandler?.handle('AIModelManager', msg, { code: 'MODEL_LOAD_FAILED' });
      this.eventBus.emit(EVENTS.MODEL_ERROR, { providerId: provider.id, error: msg });
      return { ok: false, status: this._status, error: msg };
    }
  }

  setRunning(isRunning) {
    if (!this.isReady()) return;
    this._status = isRunning ? MODEL_STATES.RUNNING : MODEL_STATES.READY;
    this._syncState();
  }

  async configureActiveModel(options = {}) {
    const provider = this.getActiveProvider();
    if (!provider || !this.isReady() || typeof provider.configure !== 'function') return false;
    await provider.configure(options);
    return true;
  }

  disposeActiveModel() {
    const provider = this.getActiveProvider();
    if (provider && typeof provider.dispose === 'function') {
      provider.dispose();
    }
    this._status = MODEL_STATES.DISPOSED;
    this._backend = 'None';
    this._lastError = null;
    this._syncState();
    this.logger?.info('AIModel', 'AI model resources released cleanly.');
    return { ok: true, status: this._status };
  }

  _syncState() {
    const provider = this.getActiveProvider();
    this.stateStore.updateSlice('detection', {
      modelStatus: this._status,
      modelId: provider?.id || null,
      modelInfo: provider?.getModelInfo?.() || null,
      backend: this._backend,
      accelerationSupport: { ...this._acceleration },
      error: this._lastError,
    });
  }
}
