/**
 * ARCANIS — The Arcane Vision Engine
 * Network Status Manager (Phase 01 — Milestone 06)
 *
 * Detects browser online/offline transitions without duplicate listeners,
 * updates global application state, and emits structured network events.
 *
 * Important: navigator.onLine indicates local network interface connectivity
 * only — it is NOT proof that an external AI or remote server is reachable.
 */

import { PWA_STATUSES, SYSTEM_EVENTS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'NetworkStatusManager',
  milestone: 'Phase 01 — Milestone 06',
  implemented: true,
});

export class NetworkStatusManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   * }} deps
   */
  constructor({ stateManager, eventManager }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this._initialized = false;
    this._onOnline = () => this._handleChange(true);
    this._onOffline = () => this._handleChange(false);
  }

  /**
   * Initialize network state detection and bind single deduplicated window listeners.
   */
  init() {
    if (this._initialized) return this.getStatus();
    this._initialized = true;

    const status = this.detectStatus();
    this._syncState(status);

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('online', this._onOnline);
      window.addEventListener('offline', this._onOffline);
    }

    return status;
  }

  /**
   * Read current connectivity status accurately.
   * @returns {{ online: boolean | null, label: string }}
   */
  detectStatus() {
    if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
      return { online: null, label: PWA_STATUSES.NET_UNKNOWN };
    }
    return navigator.onLine
      ? { online: true, label: PWA_STATUSES.NET_ONLINE }
      : { online: false, label: PWA_STATUSES.NET_OFFLINE };
  }

  getStatus() {
    return this.detectStatus();
  }

  isOnline() {
    return this.detectStatus().online === true;
  }

  destroy() {
    if (!this._initialized) return;
    this._initialized = false;
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('online', this._onOnline);
      window.removeEventListener('offline', this._onOffline);
    }
  }

  _handleChange(isOnline) {
    const status = {
      online: Boolean(isOnline),
      label: isOnline ? PWA_STATUSES.NET_ONLINE : PWA_STATUSES.NET_OFFLINE,
    };

    this._syncState(status);

    this.eventManager.emit(
      isOnline ? SYSTEM_EVENTS.NETWORK_ONLINE : SYSTEM_EVENTS.NETWORK_OFFLINE,
      status
    );
    this.eventManager.emit(SYSTEM_EVENTS.NETWORK_STATUS_CHANGED, status);
    // Preserve backward-compatible Milestone 02 event
    this.eventManager.emit(SYSTEM_EVENTS.NETWORK_CHANGED, { online: status.online });

    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: isOnline
        ? 'Network connection restored (ONLINE).'
        : 'Offline Mode active — cached local HUD, settings, and IndexedDB remain available.',
      variant: isOnline ? 'cyan' : 'warn',
    });
  }

  _syncState(status) {
    this.stateManager.updateSlice('system', {
      online: status.online !== false,
    });
    this.stateManager.updateSlice('pwa', {
      networkStatus: status.label,
    });
  }
}
