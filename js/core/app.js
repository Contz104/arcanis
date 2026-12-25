/**
 * ARCANIS — The Arcane Vision Engine
 * Core Application Manager
 *
 * Controls application lifecycle, initializes core managers and services,
 * coordinates staged module registration, binds global error safeguards,
 * and boots the foundational ARCANIS interface.
 */

import { APP_CONFIG, INIT_STATES, PATHS, SYSTEM_EVENTS } from '../utils/constants.js';
import { isSecureOrigin } from '../utils/helpers.js';
import { getCappedDevicePixelRatio } from '../utils/performance.js';

import { EventManager } from './event-manager.js';
import { StateManager } from './state-manager.js';
import { SystemManager } from './system-manager.js';

import { StorageService } from '../services/storage-service.js';
import { PermissionService } from '../services/permission-service.js';
import { AIProviderService } from '../services/ai-provider-service.js';

import { UIManager } from '../ui/ui-manager.js';
import { StatusManager } from '../ui/status-manager.js';

// Staged architectural modules (verified for valid imports; NOT activated in Milestone 01)
import { MODULE_META as settingsMeta } from '../ui/settings.js';
import { MODULE_META as statisticsUiMeta } from '../ui/statistics-ui.js';
import { MODULE_META as cameraManagerMeta } from '../camera/camera-manager.js';
import { MODULE_META as cameraControlsMeta } from '../camera/camera-controls.js';
import { MODULE_META as faceLandmarkerMeta } from '../ai/face-landmarker.js';
import { MODULE_META as faceProcessorMeta } from '../ai/face-processor.js';
import { MODULE_META as irisTrackerMeta } from '../ai/iris-tracker.js';
import { MODULE_META as blinkDetectorMeta } from '../ai/blink-detector.js';
import { MODULE_META as gazeEstimatorMeta } from '../ai/gaze-estimator.js';
import { MODULE_META as canvasRendererMeta } from '../rendering/canvas-renderer.js';
import { MODULE_META as faceOverlayMeta } from '../rendering/face-overlay.js';
import { MODULE_META as irisOverlayMeta } from '../rendering/iris-overlay.js';
import { MODULE_META as hudRendererMeta } from '../rendering/hud-renderer.js';
import { MODULE_META as scanRendererMeta } from '../rendering/scan-renderer.js';
import { MODULE_META as filterRendererMeta } from '../rendering/filter-renderer.js';
import { MODULE_META as faceScanMeta } from '../features/face-scan.js';
import { MODULE_META as eyeChallengeMeta } from '../features/eye-challenge.js';
import { MODULE_META as visionStatisticsMeta } from '../features/vision-statistics.js';
import { MODULE_META as arFilterMeta } from '../features/ar-filter-manager.js';

const STAGED_MODULES = Object.freeze([
  cameraManagerMeta,
  cameraControlsMeta,
  faceLandmarkerMeta,
  faceProcessorMeta,
  irisTrackerMeta,
  blinkDetectorMeta,
  gazeEstimatorMeta,
  canvasRendererMeta,
  faceOverlayMeta,
  irisOverlayMeta,
  hudRendererMeta,
  scanRendererMeta,
  filterRendererMeta,
  faceScanMeta,
  eyeChallengeMeta,
  visionStatisticsMeta,
  arFilterMeta,
  settingsMeta,
  statisticsUiMeta,
]);

export class ArcanisApp {
  /**
   * @param {{ stateManager?: StateManager, eventManager?: EventManager }} [options]
   */
  constructor(options = {}) {
    this.eventManager = options.eventManager || new EventManager();
    this.stateManager = options.stateManager || new StateManager(this.eventManager);
    this.stateManager.attachEventManager(this.eventManager);

    this.systemManager = new SystemManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });

    this.storageService = new StorageService();
    this.permissionService = new PermissionService();
    this.aiProviderService = new AIProviderService({ eventManager: this.eventManager });

    this.statusManager = null;
    this.uiManager = null;
    this._booted = false;
  }

  /**
   * Execute the ordered Milestone 01 initialization sequence.
   */
  async init() {
    if (this._booted) return this;
    this._booted = true;

    this._bindGlobalErrorHandlers();
    this.stateManager.updateSlice('app', { initStatus: INIT_STATES.INITIALIZING });
    this.eventManager.emit(SYSTEM_EVENTS.APP_BOOTING, { version: APP_CONFIG.VERSION });

    try {
      // 1. Register active core managers and staged modules
      this._registerModules();

      // 2. Detect browser capabilities (read-only, zero permission prompts)
      const capabilities = this.systemManager.detectCapabilities();

      // 3. Initialize foundational services with graceful degradation
      await this._initServices();

      // 4. Initialize foundational UI & status controllers (when DOM is present)
      this._initUI();

      // 5. Query permission states safely without requesting any permission
      await this._inspectPermissions();

      // 6. Safely register foundational Service Worker where supported
      await this._registerServiceWorker();

      // 7. Compute readiness state
      const readiness = capabilities.canvas2d ? 'ready' : 'degraded';
      this.systemManager.setReadiness(readiness);
      this.stateManager.updateSlice('app', { initStatus: INIT_STATES.READY });

      const cappedDpr = getCappedDevicePixelRatio(this.stateManager.getState().performance.profileId);
      const summary = this.systemManager.getModuleSummary();

      this.eventManager.emit(SYSTEM_EVENTS.APP_READY, {
        version: APP_CONFIG.VERSION,
        readiness,
        modules: summary,
      });

      console.info(
        `[${APP_CONFIG.NAME}] ${APP_CONFIG.FULL_NAME} v${APP_CONFIG.VERSION} ready ` +
          `(${summary.active} core active, ${summary.staged} staged modules, DPR cap=${cappedDpr}).`
      );
    } catch (error) {
      this.systemManager.reportError('App.init', error);
      this.systemManager.setReadiness('error');
      this.stateManager.updateSlice('app', { initStatus: INIT_STATES.ERROR });
    }

    return this;
  }

  _registerModules() {
    const coreModules = [
      { name: 'EventManager', implemented: true },
      { name: 'StateManager', implemented: true },
      { name: 'SystemManager', implemented: true },
      { name: 'StorageService', implemented: true },
      { name: 'PermissionService', implemented: true },
      { name: 'AIProviderService', implemented: true },
      { name: 'UIManager', implemented: true },
      { name: 'StatusManager', implemented: true },
    ];

    for (const mod of coreModules) {
      this.systemManager.registerModule(mod);
    }

    for (const mod of STAGED_MODULES) {
      this.systemManager.registerModule(mod);
    }
  }

  async _initServices() {
    try {
      const storageStatus = await this.storageService.init();
      this.stateManager.updateSlice('system', {
        storageMode: storageStatus.localStorageAvailable ? 'LocalStorage' : 'Memory Fallback',
        indexedDbReady: storageStatus.indexedDbReady,
      });
    } catch (error) {
      this.systemManager.reportError('StorageService.init', error);
      this.stateManager.updateSlice('system', {
        storageMode: 'Memory Fallback',
        indexedDbReady: false,
      });
    }

    try {
      const aiSummary = this.aiProviderService.init();
      this.stateManager.updateSlice('system', {
        aiProvider: aiSummary.activeProviderLabel,
      });
    } catch (error) {
      this.systemManager.reportError('AIProviderService.init', error);
    }
  }

  _initUI() {
    if (typeof document === 'undefined') return;

    this.statusManager = new StatusManager();
    this.uiManager = new UIManager({
      appState: this.stateManager,
      eventManager: this.eventManager,
    });

    this.stateManager.subscribe((nextState) => {
      this.statusManager.render(nextState);
      this.uiManager.render(nextState);
    });

    this.eventManager.on(SYSTEM_EVENTS.SYSTEM_ERROR, (record) => {
      this.statusManager.showToast(`System Notice: ${record.message}`);
    });

    this.uiManager.init();
    this.statusManager.render(this.stateManager.getState());
  }

  async _inspectPermissions() {
    try {
      const snapshot = await this.permissionService.queryAll();
      this.stateManager.updateSlice('permissions', snapshot);
    } catch (error) {
      this.systemManager.reportError('PermissionService.queryAll', error);
    }
  }

  async _registerServiceWorker() {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
      this.stateManager.updateSlice('serviceWorker', { supported: false, status: 'Unsupported' });
      return;
    }

    if (!isSecureOrigin()) {
      this.stateManager.updateSlice('serviceWorker', { supported: true, status: 'Requires HTTPS' });
      return;
    }

    try {
      const registration = await navigator.serviceWorker.register(PATHS.SERVICE_WORKER, {
        scope: './',
      });
      const statusLabel = registration.active ? 'Active' : 'Registered';
      this.stateManager.updateSlice('serviceWorker', { supported: true, status: statusLabel });
    } catch (error) {
      this.systemManager.reportError('ServiceWorker.register', error);
      this.stateManager.updateSlice('serviceWorker', { supported: true, status: 'Reg. Failed' });
    }
  }

  _bindGlobalErrorHandlers() {
    if (typeof window === 'undefined') return;

    window.addEventListener('error', (event) => {
      this.systemManager.reportError('Window.error', event.error || event.message);
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.systemManager.reportError('Window.unhandledrejection', event.reason);
    });
  }
}
