/**
 * ARCANIS — The Arcane Vision Engine
 * PWA Lifecycle, Installation & Update Manager (Phase 01 — Milestone 06)
 *
 * Manages:
 * - Single deduplicated Service Worker registration (relative scope './')
 * - Installation detection (standalone mode, beforeinstallprompt, appinstalled)
 * - Manual installation guidance for browsers without native install prompts
 * - Safe update detection & user-approved activation (never forces unexpected reloads)
 * - Accurate Cache Storage inspection (CACHE READY / CACHE INITIALIZING / CACHE ERROR)
 */

import { PATHS, PWA_STATUSES, SYSTEM_EVENTS } from '../utils/constants.js';
import { isSecureOrigin } from '../utils/helpers.js';

export const MODULE_META = Object.freeze({
  name: 'PWAService',
  milestone: 'Phase 01 — Milestone 06',
  implemented: true,
});

const STATIC_CACHE_PREFIX = 'arcanis-static-';

export class PWAService {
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
    /** @type {BeforeInstallPromptEvent | null} */
    this._deferredInstallPrompt = null;
    /** @type {ServiceWorkerRegistration | null} */
    this._registration = null;
    /** @type {ServiceWorker | null} */
    this._waitingWorker = null;
    this._reloadingForUpdate = false;

    this._onBeforeInstallPrompt = (event) => this._handleBeforeInstallPrompt(event);
    this._onAppInstalled = () => this._handleAppInstalled();
    this._onControllerChange = () => this._handleControllerChange();
  }

  /**
   * Initialize PWA detection, listeners, Service Worker registration, and cache status.
   */
  async init() {
    if (this._initialized) return this.stateManager.getSlice('pwa');
    this._initialized = true;

    const isInstalled = this._detectStandaloneMode();
    this.stateManager.updateSlice('pwa', {
      isInstalled,
      appStatus: isInstalled ? PWA_STATUSES.APP_INSTALLED : PWA_STATUSES.APP_BROWSER,
    });

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('beforeinstallprompt', this._onBeforeInstallPrompt);
      window.addEventListener('appinstalled', this._onAppInstalled);
    }

    await this._registerServiceWorker();
    await this.refreshCacheStatus();

    return this.stateManager.getSlice('pwa');
  }

  /**
   * Trigger the native PWA installation prompt when available.
   * Handles accepted and dismissed outcomes cleanly.
   * @returns {Promise<{ ok: boolean, outcome: 'accepted' | 'dismissed' | 'unavailable' }>}
   */
  async promptInstall() {
    if (!this._deferredInstallPrompt) {
      return { ok: false, outcome: 'unavailable' };
    }

    try {
      const promptEvent = this._deferredInstallPrompt;
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice;
      const outcome = choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';

      if (outcome === 'accepted') {
        this._deferredInstallPrompt = null;
        this.stateManager.updateSlice('pwa', {
          installAvailable: false,
        });
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: 'Installing ARCANIS to your device…',
          variant: 'cyan',
        });
      } else {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: 'Installation cancelled. You can install ARCANIS anytime from the Dashboard.',
          variant: 'warn',
        });
      }

      return { ok: outcome === 'accepted', outcome };
    } catch {
      return { ok: false, outcome: 'dismissed' };
    }
  }

  /**
   * Activate a waiting Service Worker update after explicit user approval.
   * Never touches LocalStorage or IndexedDB user data.
   * @returns {boolean}
   */
  applyUpdate() {
    const waiting = this._waitingWorker || this._registration?.waiting || null;
    if (!waiting) {
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'No pending application update is waiting to install.',
        variant: 'warn',
      });
      return false;
    }

    this._reloadingForUpdate = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
    return true;
  }

  /**
   * Inspect Cache Storage to report genuine CACHE READY / INITIALIZING / ERROR status.
   */
  async refreshCacheStatus() {
    if (typeof window === 'undefined' || !('caches' in window)) {
      this.stateManager.updateSlice('pwa', {
        cacheStatus: PWA_STATUSES.CACHE_ERROR,
        cachedAssetCount: 0,
      });
      return { status: PWA_STATUSES.CACHE_ERROR, count: 0 };
    }

    try {
      const names = await window.caches.keys();
      const staticName = names.find((n) => n.startsWith(STATIC_CACHE_PREFIX));
      if (!staticName) {
        const swSupported = this.stateManager.getSlice('serviceWorker').supported;
        const nextStatus = swSupported ? PWA_STATUSES.CACHE_INITIALIZING : PWA_STATUSES.CACHE_ERROR;
        this.stateManager.updateSlice('pwa', {
          cacheStatus: nextStatus,
          cachedAssetCount: 0,
        });
        return { status: nextStatus, count: 0 };
      }

      const cache = await window.caches.open(staticName);
      const keys = await cache.keys();
      const status = keys.length > 0 ? PWA_STATUSES.CACHE_READY : PWA_STATUSES.CACHE_INITIALIZING;

      this.stateManager.updateSlice('pwa', {
        cacheStatus: status,
        cachedAssetCount: keys.length,
      });

      this.eventManager.emit(SYSTEM_EVENTS.PWA_CACHE_UPDATED, {
        status,
        count: keys.length,
      });

      return { status, count: keys.length };
    } catch {
      this.stateManager.updateSlice('pwa', {
        cacheStatus: PWA_STATUSES.CACHE_ERROR,
        cachedAssetCount: 0,
      });
      return { status: PWA_STATUSES.CACHE_ERROR, count: 0 };
    }
  }

  /**
   * Return honest manual installation instructions for browsers that do not
   * expose beforeinstallprompt (e.g. iOS Safari or Firefox).
   */
  getManualInstallGuide() {
    return [
      'Android Chrome: Open the browser menu (⋮) and tap "Install app" or "Add to Home screen".',
      'iOS / iPadOS Safari: Tap the Share button and choose "Add to Home Screen".',
      'Desktop Chrome / Edge: Click the Install icon in the address bar or open Menu → "Install ARCANIS".',
    ];
  }

  destroy() {
    if (!this._initialized) return;
    this._initialized = false;
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      window.removeEventListener('beforeinstallprompt', this._onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', this._onAppInstalled);
    }
    if (typeof navigator !== 'undefined' && navigator.serviceWorker) {
      navigator.serviceWorker.removeEventListener('controllerchange', this._onControllerChange);
    }
  }

  async _registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      this.stateManager.updateSlice('serviceWorker', { supported: false, status: 'Unsupported' });
      this.stateManager.updateSlice('pwa', { pwaStatus: PWA_STATUSES.SW_UNAVAILABLE });
      return;
    }

    if (!isSecureOrigin()) {
      this.stateManager.updateSlice('serviceWorker', { supported: true, status: 'Requires HTTPS' });
      this.stateManager.updateSlice('pwa', { pwaStatus: PWA_STATUSES.SW_UNAVAILABLE });
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register(PATHS.SERVICE_WORKER, {
        scope: './',
      });
      this._registration = registration;

      navigator.serviceWorker.addEventListener('controllerchange', this._onControllerChange);

      const isActive = Boolean(registration.active);
      this.stateManager.updateSlice('serviceWorker', {
        supported: true,
        status: isActive ? 'Active' : 'Registered',
      });
      this.stateManager.updateSlice('pwa', {
        pwaStatus: isActive ? PWA_STATUSES.SW_PWA_READY : PWA_STATUSES.SW_ACTIVE,
      });

      // Check if an updated worker is already waiting
      if (registration.waiting && navigator.serviceWorker.controller) {
        this._markUpdateAvailable(registration.waiting);
      }

      // Listen for future updates without forcing reloads
      registration.addEventListener('updatefound', () => {
        const installing = registration.installing;
        if (!installing) return;

        installing.addEventListener('statechange', () => {
          if (installing.state === 'installed') {
            if (navigator.serviceWorker.controller) {
              this._markUpdateAvailable(installing);
            } else {
              // First-time precache finished cleanly
              this.stateManager.updateSlice('serviceWorker', { status: 'Active' });
              this.stateManager.updateSlice('pwa', { pwaStatus: PWA_STATUSES.SW_PWA_READY });
              void this.refreshCacheStatus();
            }
          }
        });
      });
    } catch (error) {
      console.error('[ARCANIS PWAService] Service Worker registration failed:', error);
      this.stateManager.updateSlice('serviceWorker', { supported: true, status: 'Reg. Failed' });
      this.stateManager.updateSlice('pwa', {
        pwaStatus: PWA_STATUSES.SW_UNAVAILABLE,
        cacheStatus: PWA_STATUSES.CACHE_ERROR,
      });
    }
  }

  _markUpdateAvailable(waitingWorker) {
    this._waitingWorker = waitingWorker;
    this.stateManager.updateSlice('pwa', {
      updateAvailable: true,
      appStatus: PWA_STATUSES.APP_UPDATE_AVAILABLE,
    });
    this.eventManager.emit(SYSTEM_EVENTS.PWA_UPDATE_AVAILABLE, {
      message: 'A new version of ARCANIS is ready to install.',
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: 'Update available for ARCANIS. Open Dashboard to apply safely.',
      variant: 'cyan',
    });
  }

  _handleBeforeInstallPrompt(event) {
    event.preventDefault();
    this._deferredInstallPrompt = event;

    const current = this.stateManager.getSlice('pwa');
    this.stateManager.updateSlice('pwa', {
      installAvailable: true,
      appStatus: current.updateAvailable
        ? PWA_STATUSES.APP_UPDATE_AVAILABLE
        : PWA_STATUSES.APP_INSTALL_AVAILABLE,
    });

    this.eventManager.emit(SYSTEM_EVENTS.PWA_INSTALL_AVAILABLE, { available: true });
  }

  _handleAppInstalled() {
    this._deferredInstallPrompt = null;
    this.stateManager.updateSlice('pwa', {
      isInstalled: true,
      installAvailable: false,
      appStatus: PWA_STATUSES.APP_INSTALLED,
    });
    this.eventManager.emit(SYSTEM_EVENTS.PWA_INSTALLED, { installedAt: new Date().toISOString() });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: 'ARCANIS installed successfully.',
      variant: 'cyan',
    });
  }

  _handleControllerChange() {
    if (this._reloadingForUpdate && typeof window !== 'undefined' && window.location) {
      this._reloadingForUpdate = false;
      window.location.reload();
    }
  }

  _detectStandaloneMode() {
    if (typeof window === 'undefined') return false;
    const displayStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches;
    const iosStandalone = typeof navigator !== 'undefined' && navigator.standalone === true;
    return Boolean(displayStandalone || iosStandalone);
  }
}
