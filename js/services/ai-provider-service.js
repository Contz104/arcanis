/**
 * ARCANIS — The Arcane Vision Engine
 * AI Provider Manager (Phase 01 — Milestone 04)
 *
 * Provider-independent adapter architecture strictly enforcing the ARCANIS
 * Free AI Provider Policy:
 * - Free AI tiers, open-source models, and browser-based local processing ONLY.
 * - Never accepts paid APIs, paid fallback services, automatic billing, or
 *   secret API keys embedded in frontend code.
 * - Registered providers are never falsely reported as CONNECTED unless
 *   genuinely configured, verified, and approved by the user.
 */

import { AI_POLICY, PROVIDER_STATUSES, SYSTEM_EVENTS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'AIProviderManager',
  milestone: 'Phase 01 — Milestone 04',
  implemented: true,
});

const SELECTABLE_STATUSES = new Set([
  PROVIDER_STATUSES.AVAILABLE,
  PROVIDER_STATUSES.CONNECTED,
]);

export class AIProviderManager {
  /**
   * @param {{ eventManager?: import('../core/event-manager.js').EventManager | null }} [deps]
   */
  constructor({ eventManager = null } = {}) {
    this._eventManager = eventManager;
    /** @type {Map<string, object>} */
    this._providers = new Map();
    this._activeProviderId = null;
  }

  /**
   * Initialize the provider manager with safe default free/open-source adapters.
   * External cloud providers remain NOT_CONFIGURED until explicitly configured
   * via a secure free backend and approved by the user.
   * @param {{ localEngine?: import('../intelligence/local-processing-engine.js').LocalProcessingEngine | null }} [options]
   */
  init({ localEngine = null } = {}) {
    this._providers.clear();
    this._activeProviderId = null;

    // 1. Local Browser Processing Engine (Primary Free On-Device Adapter)
    this.registerProvider({
      id: 'local-engine',
      name: 'ARCANIS Local Processing Engine',
      type: 'local',
      isExternal: false,
      isPaid: false,
      requiresBackend: false,
      requiresConsent: false,
      capabilities: ['data-processing', 'pattern-analysis', 'information-processing'],
      status: localEngine ? PROVIDER_STATUSES.AVAILABLE : PROVIDER_STATUSES.UNAVAILABLE,
      initialized: Boolean(localEngine),
      description: 'On-device Vanilla JS processing for data analysis, rule-based pattern checks, and structured normalization.',
      checkAvailability: async () => ({
        status: localEngine && localEngine.isReady()
          ? PROVIDER_STATUSES.AVAILABLE
          : PROVIDER_STATUSES.UNAVAILABLE,
        error: null,
      }),
      execute: localEngine
        ? (task) => localEngine.execute(task)
        : null,
    });

    // 2. Open-Source MediaPipe On-Device Vision Adapter (EfficientDet-Lite0 Object Detection)
    this.registerProvider({
      id: 'mediapipe-local',
      name: 'MediaPipe On-Device Vision (EfficientDet-Lite0)',
      type: 'open-source-local',
      isExternal: false,
      isPaid: false,
      requiresBackend: false,
      requiresConsent: false,
      capabilities: ['vision-processing'],
      status: PROVIDER_STATUSES.UNAVAILABLE,
      initialized: false,
      description: 'Open-source MediaPipe Tasks Vision adapter (EfficientDet-Lite0 loads on demand in Vision tab; Face/Iris staged).',
      checkAvailability: async () => ({
        status: PROVIDER_STATUSES.UNAVAILABLE,
        error: 'Load Detection Model on demand in Vision tab to activate EfficientDet-Lite0.',
      }),
      execute: null,
    });

    // 3. Google Gemini Free Tier Adapter Placeholder (Safe Unconfigured Adapter)
    this.registerProvider({
      id: 'gemini-free-tier',
      name: 'Google Gemini Free Tier (Placeholder)',
      type: 'free-cloud-adapter',
      isExternal: true,
      isPaid: false,
      requiresBackend: true,
      requiresConsent: true,
      capabilities: ['tactical-summary', 'text-analysis'],
      status: PROVIDER_STATUSES.NOT_CONFIGURED,
      initialized: false,
      description: 'Safe adapter placeholder for official zero-billing Gemini Free Tier. Requires a secure backend proxy (no frontend API keys) and explicit user approval.',
      checkAvailability: async () => ({
        status: PROVIDER_STATUSES.NOT_CONFIGURED,
        error: 'Requires secure zero-billing backend configuration and explicit user consent.',
      }),
      execute: null,
    });

    if (localEngine && localEngine.isReady()) {
      this.selectProvider('local-engine');
    }

    return this.getSummary();
  }

  /**
   * Register a free/open-source/local AI provider adapter.
   * Enforces Strict Free AI Policy and forbids embedded frontend API keys.
   * @param {object} adapter
   */
  registerProvider(adapter) {
    if (!adapter || typeof adapter.id !== 'string' || !adapter.id.trim()) {
      throw new TypeError('[ARCANIS AIProviderManager] Provider adapter must define a non-empty string id.');
    }

    if (adapter.isPaid === true) {
      throw new Error(
        `[ARCANIS AIProviderManager] Policy Violation: Paid provider "${adapter.id}" is forbidden under the Strict Free AI Policy.`
      );
    }

    // Security guard: forbid passing secret keys/tokens into frontend provider definitions
    if (adapter.apiKey || adapter.secretKey || adapter.token) {
      throw new Error(
        `[ARCANIS AIProviderManager] Security Violation: Provider "${adapter.id}" must never store secret API keys in frontend code.`
      );
    }

    const record = {
      id: adapter.id,
      name: adapter.name || adapter.label || adapter.id,
      type: adapter.type || 'local',
      isExternal: Boolean(adapter.isExternal),
      isPaid: false,
      isSimulated: Boolean(adapter.isSimulated),
      requiresBackend: Boolean(adapter.requiresBackend),
      requiresConsent: Boolean(adapter.requiresConsent),
      capabilities: Array.isArray(adapter.capabilities) ? [...adapter.capabilities] : [],
      status: adapter.status || PROVIDER_STATUSES.NOT_CONFIGURED,
      initialized: Boolean(adapter.initialized),
      error: adapter.error || null,
      description: adapter.description || '',
      checkAvailability: typeof adapter.checkAvailability === 'function' ? adapter.checkAvailability : null,
      execute: typeof adapter.execute === 'function' ? adapter.execute : null,
    };

    this._providers.set(record.id, record);

    if (this._eventManager) {
      this._eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PROVIDER_REGISTERED, {
        provider: this._toSafeSnapshot(record),
      });
    }

    return this._toSafeSnapshot(record);
  }

  /**
   * Unregister a provider by ID.
   * @param {string} providerId
   * @returns {boolean}
   */
  unregisterProvider(providerId) {
    const existed = this._providers.delete(providerId);
    if (existed && this._activeProviderId === providerId) {
      this._activeProviderId = null;
    }
    return existed;
  }

  /**
   * Retrieve internal provider record (used by ProcessingPipeline).
   * @param {string} providerId
   */
  getProvider(providerId) {
    return this._providers.get(providerId) || null;
  }

  /**
   * List safe UI snapshots of all registered providers.
   */
  listProviders() {
    return Array.from(this._providers.values()).map((p) => this._toSafeSnapshot(p));
  }

  /**
   * Retrieve available/connected providers, optionally filtered by capability and consent.
   * @param {{ capability?: string, allowExternal?: boolean }} [filter]
   */
  getAvailableProviders({ capability = null, allowExternal = false } = {}) {
    const matches = [];
    for (const provider of this._providers.values()) {
      if (!SELECTABLE_STATUSES.has(provider.status)) continue;
      if (provider.isExternal && !allowExternal) continue;
      if (capability && !provider.capabilities.includes(capability)) continue;
      if (typeof provider.execute !== 'function') continue;
      matches.push(provider);
    }
    return matches;
  }

  /**
   * Run availability probe for a single provider and emit status events.
   * @param {string} providerId
   */
  async checkAvailability(providerId) {
    const provider = this._providers.get(providerId);
    if (!provider) return null;

    if (provider.status === PROVIDER_STATUSES.DISABLED) {
      return this._toSafeSnapshot(provider);
    }

    if (typeof provider.checkAvailability === 'function') {
      try {
        const result = await provider.checkAvailability();
        provider.status = result?.status || PROVIDER_STATUSES.UNAVAILABLE;
        provider.error = result?.error || null;
        provider.initialized = SELECTABLE_STATUSES.has(provider.status);
      } catch (error) {
        provider.status = PROVIDER_STATUSES.ERROR;
        provider.error = error instanceof Error ? error.message : String(error);
        provider.initialized = false;
      }
    }

    const snap = this._toSafeSnapshot(provider);
    if (this._eventManager) {
      const eventName = SELECTABLE_STATUSES.has(provider.status)
        ? SYSTEM_EVENTS.INTELLIGENCE_PROVIDER_AVAILABLE
        : SYSTEM_EVENTS.INTELLIGENCE_PROVIDER_UNAVAILABLE;
      this._eventManager.emit(eventName, { provider: snap });
    }

    return snap;
  }

  /**
   * Probe availability across all registered providers.
   */
  async checkAllAvailability() {
    const results = [];
    for (const id of this._providers.keys()) {
      results.push(await this.checkAvailability(id));
    }
    return results;
  }

  /**
   * Enable or disable a provider safely.
   * @param {string} providerId
   * @param {boolean} enabled
   */
  async setProviderEnabled(providerId, enabled) {
    const provider = this._providers.get(providerId);
    if (!provider) return null;

    if (!enabled) {
      provider.status = PROVIDER_STATUSES.DISABLED;
      if (this._activeProviderId === providerId) {
        this._activeProviderId = null;
      }
      const snap = this._toSafeSnapshot(provider);
      if (this._eventManager) {
        this._eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PROVIDER_UNAVAILABLE, { provider: snap });
      }
      return snap;
    }

    provider.status = PROVIDER_STATUSES.INITIALIZING;
    return this.checkAvailability(providerId);
  }

  /**
   * Select an active provider, rejecting unsupported, disabled, or unconfigured providers.
   * @param {string} providerId
   * @param {string | null} [requiredCapability=null]
   */
  selectProvider(providerId, requiredCapability = null) {
    const provider = this._providers.get(providerId);
    if (!provider) {
      throw new Error(`[ARCANIS AIProviderManager] Unknown provider "${providerId}".`);
    }

    if (!SELECTABLE_STATUSES.has(provider.status)) {
      throw new Error(
        `[ARCANIS AIProviderManager] Provider "${providerId}" cannot be selected while status is ${provider.status}.`
      );
    }

    if (requiredCapability && !provider.capabilities.includes(requiredCapability)) {
      throw new Error(
        `[ARCANIS AIProviderManager] Provider "${providerId}" does not support capability "${requiredCapability}".`
      );
    }

    this._activeProviderId = provider.id;

    if (this._eventManager) {
      this._eventManager.emit(SYSTEM_EVENTS.AI_PROVIDER_CHANGED, {
        provider: this._toSafeSnapshot(provider),
      });
    }

    return this._toSafeSnapshot(provider);
  }

  /**
   * Backward-compatible alias for Milestone 01 callers.
   * @param {string} providerId
   */
  setActiveProvider(providerId) {
    return this.selectProvider(providerId);
  }

  /**
   * Return safe snapshot of the currently selected provider (or null).
   */
  getActiveProvider() {
    const provider = this._providers.get(this._activeProviderId);
    return provider ? this._toSafeSnapshot(provider) : null;
  }

  /**
   * Compute accurate provider counts for Diagnostics Panel.
   */
  getCounts() {
    let available = 0;
    let connected = 0;
    let disabled = 0;

    for (const p of this._providers.values()) {
      if (p.status === PROVIDER_STATUSES.AVAILABLE) available += 1;
      if (p.status === PROVIDER_STATUSES.CONNECTED) connected += 1;
      if (p.status === PROVIDER_STATUSES.DISABLED) disabled += 1;
    }

    return {
      registered: this._providers.size,
      available,
      connected,
      disabled,
    };
  }

  /**
   * Return safe manager summary for HUD/state synchronization.
   */
  getSummary() {
    const active = this.getActiveProvider();
    const counts = this.getCounts();
    return {
      policy: AI_POLICY,
      activeProviderId: active ? active.id : null,
      activeProviderLabel: active ? active.name : 'None Selected',
      counts,
      providers: this.listProviders(),
    };
  }

  _toSafeSnapshot(record) {
    return Object.freeze({
      id: record.id,
      name: record.name,
      type: record.type,
      isExternal: record.isExternal,
      isPaid: false,
      isSimulated: record.isSimulated,
      requiresBackend: record.requiresBackend,
      requiresConsent: record.requiresConsent,
      capabilities: [...record.capabilities],
      status: record.status,
      initialized: record.initialized,
      error: record.error,
      description: record.description,
    });
  }
}

// Backward-compatible export alias preserved from Milestone 01
export { AIProviderManager as AIProviderService };
