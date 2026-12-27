/**
 * ARCANIS — PWA & Offline Readiness Manager (Phase 01 — Milestone 03)
 *
 * Registers the relative-scope Service Worker (./service-worker.js), listens
 * to browser installability (`beforeinstallprompt`) and standalone display state,
 * and reports honest offline/PWA readiness to StateStore.
 */

import { EVENTS, MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'pwa-manager',
  name: 'PWA & Offline Shell Manager',
  domain: 'platform',
  phase: 'Phase 01',
  milestone: 'P01-M03',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Manages Service Worker lifecycle, offline shell status, and native PWA install prompts.',
  dependencies: ['core-app'],
});

export class PWAManager {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   logger?: import('../core/logger.js').Logger | null,
   * }} deps
   */
  constructor({ stateStore, eventBus, logger = null }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.logger = logger;
    this._deferredPrompt = null;
    this._listeners = [];
  }

  async init({ registerWorker = true } = {}) {
    const installed = this._detectStandalone();
    const swSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

    this.stateStore.updateSlice('pwa', {
      swSupported,
      installed,
      installable: false,
      swStatus: swSupported ? 'initializing' : 'unsupported',
      offlineReady: false,
    });

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onBeforeInstall = (e) => {
        e.preventDefault();
        this._deferredPrompt = e;
        this.stateStore.updateSlice('pwa', { installable: true });
        this.eventBus.emit(EVENTS.PWA_STATUS_CHANGED, this.stateStore.getSlice('pwa'));
        this.logger?.info('PWA', 'Native PWA install prompt is available.');
      };
      const onAppInstalled = () => {
        this._deferredPrompt = null;
        this.stateStore.updateSlice('pwa', { installed: true, installable: false });
        this.eventBus.emit(EVENTS.PWA_STATUS_CHANGED, this.stateStore.getSlice('pwa'));
        this.logger?.info('PWA', 'ARCANIS installed as a standalone PWA.');
      };
      window.addEventListener('beforeinstallprompt', onBeforeInstall);
      window.addEventListener('appinstalled', onAppInstalled);
      this._listeners.push(
        ['beforeinstallprompt', onBeforeInstall],
        ['appinstalled', onAppInstalled]
      );
    }

    if (!registerWorker || !swSupported) return this.stateStore.getSlice('pwa');

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      this.stateStore.updateSlice('pwa', { swStatus: 'requires-https', offlineReady: false });
      return this.stateStore.getSlice('pwa');
    }

    try {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloadedForUpdate = false;
      navigator.serviceWorker.addEventListener?.('controllerchange', () => {
        if (hadController && !reloadedForUpdate && typeof window !== 'undefined' && window.location) {
          reloadedForUpdate = true;
          window.location.reload();
        }
      });

      const reg = await navigator.serviceWorker.register('./service-worker.js', { scope: './' });
      void reg.update?.().catch(() => {});
      const active = Boolean(reg.active);
      const status = active ? 'active' : reg.installing ? 'installing' : 'registered';
      this.stateStore.updateSlice('pwa', { swStatus: status, offlineReady: active });
      this.eventBus.emit(EVENTS.PWA_STATUS_CHANGED, this.stateStore.getSlice('pwa'));
      this.logger?.info('PWA', `Service Worker ${status} (scope: ${reg.scope || './'}).`);
    } catch (err) {
      this.stateStore.updateSlice('pwa', { swStatus: 'registration-failed', offlineReady: false });
      this.logger?.warn('PWA', `Service Worker registration failed: ${err?.message || err}`);
    }

    return this.stateStore.getSlice('pwa');
  }

  async promptInstall() {
    if (!this._deferredPrompt) {
      return {
        ok: false,
        message: 'Automatic install prompt is not available right now. Use your browser menu ("Install App" / "Add to Home Screen").',
      };
    }
    try {
      this._deferredPrompt.prompt();
      const choice = await this._deferredPrompt.userChoice;
      this._deferredPrompt = null;
      this.stateStore.updateSlice('pwa', { installable: false });
      return { ok: choice?.outcome === 'accepted', outcome: choice?.outcome || 'dismissed' };
    } catch (err) {
      return { ok: false, message: err?.message || 'Install prompt failed.' };
    }
  }

  _detectStandalone() {
    if (typeof window === 'undefined') return false;
    return Boolean(
      window.matchMedia?.('(display-mode: standalone)')?.matches ||
        window.navigator?.standalone === true
    );
  }

  destroy() {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      for (const [evt, fn] of this._listeners) {
        window.removeEventListener(evt, fn);
      }
    }
    this._listeners = [];
  }
}
