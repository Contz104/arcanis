/**
 * ARCANIS — The Arcane Vision Engine
 * Core Application Bootstrap (Phase 01 — Milestone 01)
 *
 * Orchestrates clean startup without prompting permissions or fabricating
 * unavailable computer vision modules:
 * 1. Register core & domain module contracts
 * 2. Detect Desktop vs Smartphone runtime profile
 * 3. Detect read-only browser & vision API capabilities
 * 4. Inspect camera permission passively via PrivacyGuard
 * 5. Mount Phase 01 M01 Foundation Shell UI (when DOM is present)
 * 6. Register PWA Service Worker (when supported & secure context)
 */

import { APP_INFO, EVENTS, MODULE_STATUS } from '../utils/constants.js';
import { EventBus } from './event-bus.js';
import { StateStore } from './state-store.js';
import { ModuleRegistry } from './module-registry.js';
import { detectDeviceProfile } from './device-profile.js';
import { detectSystemCapabilities } from './system-capabilities.js';
import { PrivacyGuard, MODULE_CONTRACT as privacyContract } from '../privacy/privacy-guard.js';
import { FoundationShell, MODULE_CONTRACT as shellContract } from '../dashboard/foundation-shell.js';

import { MODULE_CONTRACT as cameraContract } from '../camera/index.js';
import { MODULE_CONTRACT as storageContract } from '../storage/index.js';
import { MODULE_CONTRACT as detectionContract } from '../detection/index.js';
import { MODULE_CONTRACT as faceContract } from '../face/index.js';
import { MODULE_CONTRACT as trackingContract } from '../tracking/index.js';
import { MODULE_CONTRACT as movementContract } from '../movement/index.js';
import { MODULE_CONTRACT as predictionContract } from '../prediction/index.js';
import { MODULE_CONTRACT as analyticsContract } from '../analytics/index.js';
import { MODULE_CONTRACT as devicesContract } from '../devices/index.js';
import { MODULE_CONTRACT as syncContract } from '../synchronization/index.js';
import { MODULE_CONTRACT as commContract } from '../communication/index.js';

export const CORE_CONTRACT = Object.freeze({
  id: 'core-app',
  name: 'Core Application Architecture',
  domain: 'core',
  phase: 'Phase 01',
  milestone: 'P01-M01',
  status: MODULE_STATUS.IMPLEMENTED,
  description: 'EventBus, StateStore, DeviceProfile, Capability Inspector, ModuleRegistry, and ordered bootstrap.',
  dependencies: [],
});

export class ArcanisApp {
  /**
   * @param {{ eventBus?: EventBus, stateStore?: StateStore, registerSw?: boolean }} [options]
   */
  constructor(options = {}) {
    this.eventBus = options.eventBus || new EventBus();
    this.stateStore = options.stateStore || new StateStore(this.eventBus);
    this.moduleRegistry = new ModuleRegistry({ stateStore: this.stateStore, eventBus: this.eventBus });
    this.privacyGuard = new PrivacyGuard({ stateStore: this.stateStore, eventBus: this.eventBus });
    this.foundationShell = null;

    this._registerSwEnabled = options.registerSw !== false;
    this._booted = false;
    this._windowListeners = [];
  }

  async init() {
    if (this._booted) return this;
    this._booted = true;

    this.stateStore.updateSlice('app', { status: 'INITIALIZING', lastError: null });
    this.eventBus.emit(EVENTS.APP_BOOTING, { version: APP_INFO.VERSION });

    try {
      this._registerAllModules();
      this.refreshDiagnostics();
      await this.privacyGuard.inspectCameraPermission();
      this._bindNetworkListeners();

      if (typeof document !== 'undefined') {
        this.foundationShell = new FoundationShell({
          stateStore: this.stateStore,
          eventBus: this.eventBus,
          moduleRegistry: this.moduleRegistry,
          onRefreshDiagnostics: async () => {
            this.refreshDiagnostics();
            await this.privacyGuard.inspectCameraPermission();
          },
        });
        this.foundationShell.init();
      }

      if (this._registerSwEnabled) {
        await this._registerServiceWorker();
      }

      const bootedAt = new Date().toISOString();
      this.stateStore.updateSlice('app', { status: 'READY', bootedAt });
      this.eventBus.emit(EVENTS.APP_READY, {
        version: APP_INFO.VERSION,
        bootedAt,
        modules: this.moduleRegistry.getSummary(),
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.stateStore.updateSlice('app', { status: 'ERROR', lastError: message });
      this.eventBus.emit(EVENTS.APP_ERROR, { context: 'ArcanisApp.init', message });
      console.error('[ARCANIS] Bootstrap error:', error);
    }

    return this;
  }

  refreshDiagnostics() {
    const device = detectDeviceProfile();
    this.stateStore.updateSlice('device', device);
    this.eventBus.emit(EVENTS.DEVICE_DETECTED, device);

    const caps = detectSystemCapabilities();
    this.stateStore.updateSlice('capabilities', caps);
    this.eventBus.emit(EVENTS.CAPABILITIES_DETECTED, caps);

    return { device, capabilities: caps };
  }

  _registerAllModules() {
    const contracts = [
      CORE_CONTRACT,
      privacyContract,
      shellContract,
      cameraContract,
      storageContract,
      detectionContract,
      faceContract,
      trackingContract,
      movementContract,
      predictionContract,
      analyticsContract,
      devicesContract,
      syncContract,
      commContract,
    ];
    for (const c of contracts) {
      this.moduleRegistry.register(c);
    }
  }

  _bindNetworkListeners() {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const onOnline = () => {
      this.stateStore.updateSlice('app', { online: true });
      this.eventBus.emit(EVENTS.NETWORK_CHANGED, { online: true });
    };
    const onOffline = () => {
      this.stateStore.updateSlice('app', { online: false });
      this.eventBus.emit(EVENTS.NETWORK_CHANGED, { online: false });
    };
    const onResize = () => {
      const device = detectDeviceProfile();
      this.stateStore.updateSlice('device', device);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('resize', onResize);
    this._windowListeners.push(
      ['online', onOnline],
      ['offline', onOffline],
      ['resize', onResize]
    );
  }

  async _registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      this.stateStore.updateSlice('serviceWorker', { supported: false, status: 'unsupported' });
      return;
    }
    if (typeof window !== 'undefined' && !window.isSecureContext) {
      this.stateStore.updateSlice('serviceWorker', { supported: true, status: 'requires-https' });
      return;
    }
    try {
      const reg = await navigator.serviceWorker.register('./service-worker.js', { scope: './' });
      const status = reg.active ? 'active' : reg.installing ? 'installing' : 'registered';
      this.stateStore.updateSlice('serviceWorker', { supported: true, status });
      this.eventBus.emit(EVENTS.SW_STATUS_CHANGED, { status });
    } catch {
      this.stateStore.updateSlice('serviceWorker', { supported: true, status: 'registration-failed' });
    }
  }

  destroy() {
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      for (const [evt, fn] of this._windowListeners) {
        window.removeEventListener(evt, fn);
      }
    }
    this._windowListeners = [];
    this.foundationShell?.destroy();
    this._booted = false;
  }
}
