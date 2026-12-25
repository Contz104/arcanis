/**
 * ARCANIS — The Arcane Vision Engine
 * Core System Manager
 *
 * Tracks browser capabilities, module availability, overall system readiness,
 * and centralized non-fatal application error reporting.
 */

import { SYSTEM_EVENTS } from '../utils/constants.js';

export class SystemManager {
  /**
   * @param {{ stateManager: import('./state-manager.js').StateManager, eventManager: import('./event-manager.js').EventManager }} deps
   */
  constructor({ stateManager, eventManager }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    /** @type {Map<string, { name: string, status: string, milestone: string, implemented: boolean }>} */
    this._modules = new Map();
    this._errors = [];
  }

  /**
   * Inspect basic browser and Web API capabilities without requesting permissions.
   * @returns {Record<string, boolean>}
   */
  detectCapabilities() {
    const hasWindow = typeof window !== 'undefined';
    const hasNav = typeof navigator !== 'undefined';

    const capabilities = {
      secureContext: hasWindow && Boolean(window.isSecureContext),
      cameraApi: hasNav && Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia),
      canvas2d: this._checkCanvas2DSupport(),
      webAssembly: typeof WebAssembly === 'object',
      localStorage: this._checkLocalStorageSupport(),
      indexedDb: hasWindow && 'indexedDB' in window,
      serviceWorker: hasNav && 'serviceWorker' in navigator,
      geolocationApi: hasNav && 'geolocation' in navigator,
      permissionsApi: hasNav && Boolean(navigator.permissions && navigator.permissions.query),
      webShare: hasNav && typeof navigator.share === 'function',
    };

    this.stateManager.updateSlice('system', { capabilities });
    this.eventManager.emit(SYSTEM_EVENTS.CAPABILITIES_CHECKED, capabilities);
    return capabilities;
  }

  /**
   * Register a core or staged module so availability is tracked centrally.
   * @param {{ name: string, status?: string, milestone?: string, implemented?: boolean }} moduleInfo
   */
  registerModule(moduleInfo) {
    if (!moduleInfo || !moduleInfo.name) return;

    const entry = {
      name: moduleInfo.name,
      status: moduleInfo.status || (moduleInfo.implemented ? 'active' : 'staged'),
      milestone: moduleInfo.milestone || 'Stage 01 — Milestone 01',
      implemented: Boolean(moduleInfo.implemented),
    };

    this._modules.set(entry.name, entry);
    this.stateManager.updateSlice('system', {
      modules: Object.fromEntries(this._modules.entries()),
    });
  }

  /**
   * Return registered module summary counts.
   */
  getModuleSummary() {
    let active = 0;
    let staged = 0;
    for (const mod of this._modules.values()) {
      if (mod.implemented) active += 1;
      else staged += 1;
    }
    return { total: this._modules.size, active, staged };
  }

  /**
   * Update system readiness status ('booting' | 'ready' | 'degraded' | 'error').
   * @param {string} readiness
   */
  setReadiness(readiness) {
    this.stateManager.updateSlice('system', { readiness });
    this.eventManager.emit(SYSTEM_EVENTS.SYSTEM_STATUS_UPDATED, { readiness });
  }

  /**
   * Record and report an application error gracefully without crashing the shell.
   * @param {string} context
   * @param {unknown} error
   */
  reportError(context, error) {
    const message = error instanceof Error ? error.message : String(error);
    const record = {
      context,
      message,
      timestamp: new Date().toISOString(),
    };

    this._errors.push(record);
    if (this._errors.length > 25) {
      this._errors.shift();
    }

    console.error(`[ARCANIS SystemManager] (${context}):`, error);
    this.stateManager.updateSlice('system', { lastError: record });
    this.eventManager.emit(SYSTEM_EVENTS.SYSTEM_ERROR, record);
  }

  /**
   * Return recent recorded errors.
   */
  getErrors() {
    return [...this._errors];
  }

  _checkCanvas2DSupport() {
    try {
      if (typeof document === 'undefined') return false;
      const canvas = document.createElement('canvas');
      return Boolean(canvas && typeof canvas.getContext === 'function' && canvas.getContext('2d'));
    } catch {
      return false;
    }
  }

  _checkLocalStorageSupport() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      const probeKey = '__arcanis_probe__';
      window.localStorage.setItem(probeKey, '1');
      window.localStorage.removeItem(probeKey);
      return true;
    } catch {
      return false;
    }
  }
}
