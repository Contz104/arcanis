/**
 * ARCANIS — The Arcane Vision Engine
 * AI Provider Service (Provider-Independent Strict Free AI Foundation)
 *
 * Establishes a decoupled provider registry governed by ARCANIS's Strict Free AI Policy:
 * - Free AI services, open-source models, and local algorithms ONLY.
 * - No paid APIs, no paid subscriptions, no automatic billing, no secrets in frontend code.
 * - Actual AI inference is intentionally NOT implemented in Milestone 01.
 */

import { AI_POLICY, SYSTEM_EVENTS } from '../utils/constants.js';

export class AIProviderService {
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
   * Register the baseline local standby provider descriptor.
   */
  init() {
    this.registerProvider({
      id: 'local-standby',
      label: 'Local Engine (Standby)',
      tier: 'local-free',
      requiresNetwork: false,
      isPaid: false,
      implemented: false,
      description: 'On-device local MediaPipe & deterministic JS provider slot (staged for future milestones).',
    });

    this.setActiveProvider('local-standby');
    return this.getSummary();
  }

  /**
   * Register a provider adapter descriptor. Rejects any paid provider by policy.
   * @param {{ id: string, label: string, tier: string, isPaid?: boolean, requiresNetwork?: boolean, implemented?: boolean, description?: string }} provider
   */
  registerProvider(provider) {
    if (!provider || !provider.id) {
      throw new TypeError('[ARCANIS AIProviderService] Provider must define an id.');
    }

    if (provider.isPaid === true) {
      throw new Error(
        `[ARCANIS AIProviderService] Policy Violation: Paid provider "${provider.id}" is forbidden under the Strict Free AI Policy.`
      );
    }

    this._providers.set(provider.id, Object.freeze({ ...provider, isPaid: false }));
  }

  /**
   * Switch active provider by ID without coupling callers to provider details.
   * @param {string} providerId
   */
  setActiveProvider(providerId) {
    if (!this._providers.has(providerId)) {
      throw new Error(`[ARCANIS AIProviderService] Unknown provider "${providerId}".`);
    }
    this._activeProviderId = providerId;

    if (this._eventManager) {
      this._eventManager.emit(SYSTEM_EVENTS.AI_PROVIDER_CHANGED, {
        provider: this.getActiveProvider(),
      });
    }
  }

  /**
   * Return the active provider descriptor.
   */
  getActiveProvider() {
    return this._providers.get(this._activeProviderId) || null;
  }

  /**
   * Return all registered provider descriptors.
   */
  listProviders() {
    return Array.from(this._providers.values());
  }

  /**
   * Return a safe summary suitable for HUD/diagnostics display.
   */
  getSummary() {
    const active = this.getActiveProvider();
    return {
      policy: AI_POLICY,
      activeProviderId: active ? active.id : null,
      activeProviderLabel: active ? active.label : 'Unconfigured',
      registeredCount: this._providers.size,
    };
  }
}
