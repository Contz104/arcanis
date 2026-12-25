/**
 * ARCANIS — The Arcane Vision Engine
 * Core Application Manager (Phase 01 — Milestone 02)
 *
 * Preserves Milestone 01 core managers & services while orchestrating
 * ActivityManager, StatusManager, UIManager, and live online/offline tracking.
 */

import {
  APP_CONFIG,
  APP_MODES,
  INIT_STATES,
  PATHS,
  SERVICE_STATUS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { isSecureOrigin } from '../utils/helpers.js';
import { getCappedDevicePixelRatio } from '../utils/performance.js';

import { EventManager } from './event-manager.js';
import { StateManager } from './state-manager.js';
import { SystemManager } from './system-manager.js';

import { StorageService, MODULE_META as storageServiceMeta } from '../services/storage-service.js';
import { MODULE_META as localStorageMeta } from '../services/local-storage-adapter.js';
import { MODULE_META as indexedDbMeta } from '../services/indexeddb-adapter.js';
import { PermissionService } from '../services/permission-service.js';
import { AIProviderManager, MODULE_META as aiProviderMeta } from '../services/ai-provider-service.js';
import { CapabilityService, MODULE_META as capabilityServiceMeta } from '../services/capability-service.js';
import { LocalProcessingEngine, MODULE_META as localEngineMeta } from '../intelligence/local-processing-engine.js';
import { ProcessingPipeline, MODULE_META as pipelineMeta } from '../intelligence/processing-pipeline.js';
import { CameraManager, MODULE_META as cameraManagerMeta } from '../camera/camera-manager.js';
import { MODULE_META as cameraControlsMeta } from '../camera/camera-controls.js';

import { UIManager } from '../ui/ui-manager.js';
import { StatusManager } from '../ui/status-manager.js';
import { ActivityManager } from '../ui/activity-manager.js';
import { MODULE_META as intelligenceViewMeta } from '../ui/intelligence-view.js';

// Staged architectural modules (verified for valid imports; NOT activated early)
import { MODULE_META as settingsMeta } from '../ui/settings.js';
import { MODULE_META as statisticsUiMeta } from '../ui/statistics-ui.js';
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

    this.storageService = new StorageService({
      eventManager: this.eventManager,
      stateManager: this.stateManager,
    });
    this.permissionService = new PermissionService();
    this.capabilityService = new CapabilityService();
    this.localProcessingEngine = new LocalProcessingEngine();
    this.aiProviderService = new AIProviderManager({ eventManager: this.eventManager });
    this.processingPipeline = new ProcessingPipeline({
      providerManager: this.aiProviderService,
      eventManager: this.eventManager,
      stateManager: this.stateManager,
    });
    this.cameraManager = new CameraManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.activityManager = new ActivityManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });

    this.statusManager = null;
    this.uiManager = null;
    this._booted = false;
  }

  /**
   * Execute the ordered Phase 01 initialization sequence.
   */
  async init() {
    if (this._booted) return this;
    this._booted = true;

    this.activityManager.attachListeners();
    this._bindGlobalHandlers();

    this.stateManager.updateSlice('app', { initStatus: INIT_STATES.INITIALIZING });
    this.stateManager.updateSlice('system', { statusLabel: SERVICE_STATUS.INITIALIZING });
    this.eventManager.emit(SYSTEM_EVENTS.APP_BOOTING, { version: APP_CONFIG.VERSION });

    try {
      // 1. Register core and staged modules
      this._registerModules();

      // 2. Detect browser capabilities (read-only)
      const capabilities = this.systemManager.detectCapabilities();

      // 3. Initialize core services with safe fallbacks
      await this._initServices();

      // 4. Initialize Milestone 02 HUD & UI controllers
      this._initUI();

      // 5. Inspect permissions passively (never prompts)
      await this._inspectPermissions();

      // 6. Safely register foundation Service Worker where supported
      await this._registerServiceWorker();

      // 7. Mark core readiness accurately (unimplemented modules stay NOT CONNECTED / UNAVAILABLE)
      const readiness = capabilities.canvas2d ? 'ready' : 'degraded';
      const statusLabel = readiness === 'ready' ? SERVICE_STATUS.READY : SERVICE_STATUS.DEGRADED;

      this.systemManager.setReadiness(readiness);
      this.stateManager.updateSlice('system', { statusLabel });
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
          `(${summary.active} active, ${summary.staged} staged modules, DPR cap=${cappedDpr}).`
      );
    } catch (error) {
      this.systemManager.reportError('App.init', error);
      this.systemManager.setReadiness('error');
      this.stateManager.updateSlice('system', { statusLabel: SERVICE_STATUS.ERROR });
      this.stateManager.updateSlice('app', { initStatus: INIT_STATES.ERROR });
    }

    return this;
  }

  _registerModules() {
    const coreModules = [
      { name: 'EventManager', implemented: true },
      { name: 'StateManager', implemented: true },
      { name: 'SystemManager', implemented: true },
      storageServiceMeta,
      localStorageMeta,
      indexedDbMeta,
      { name: 'PermissionService', implemented: true },
      capabilityServiceMeta,
      aiProviderMeta,
      localEngineMeta,
      pipelineMeta,
      intelligenceViewMeta,
      { name: 'ActivityManager', implemented: true },
      { name: 'NavigationManager', implemented: true },
      { name: 'DashboardView', implemented: true },
      { name: 'ModalManager', implemented: true },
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
      this.localProcessingEngine.init();
      this.aiProviderService.init({ localEngine: this.localProcessingEngine });

      // Apply persisted localProcessingEnabled preference before initial diagnostics
      const persistedSettings = this.storageService.getLocal('settings_v1', null);
      if (persistedSettings?.intelligence?.localProcessingEnabled === false) {
        await this.aiProviderService.setProviderEnabled('local-engine', false);
      }

      await this.refreshIntelligenceDiagnostics({ silent: true });

      this.stateManager.updateSlice('intelligence', { initialized: true });
      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_INITIALIZED, {
        counts: this.aiProviderService.getCounts(),
      });

      this._bindIntelligenceHistoryPersistence();
    } catch (error) {
      this.systemManager.reportError('Intelligence.init', error);
    }
  }

  _bindIntelligenceHistoryPersistence() {
    const saveTask = async (envelope) => {
      if (!envelope || !this.stateManager.getSlice('settings').privacy.diagnosticLogging) return;
      try {
        await this.storageService.putRecord(STORAGE_STORES.INTELLIGENCE_HISTORY, {
          id: envelope.taskId,
          taskType: envelope.taskType,
          selectedProcessor: envelope.selectedProcessor,
          fallbackUsed: Boolean(envelope.fallbackUsed),
          status: envelope.status,
          durationMs: envelope.durationMs,
          timestamp: envelope.timestamp,
          error: envelope.error || null,
        });
        const limit = this.stateManager.getSlice('settings').privacy.retentionLimit || 50;
        await this.storageService.enforceRetention(STORAGE_STORES.INTELLIGENCE_HISTORY, limit);
      } catch {
        // Non-fatal in restricted storage modes
      }
    };

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_COMPLETED, (env) => {
      void saveTask(env);
    });
    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_FAILED, (env) => {
      void saveTask(env);
    });
  }

  /**
   * Re-run real browser capability detection and provider availability checks.
   * @param {{ silent?: boolean }} [options]
   */
  async refreshIntelligenceDiagnostics({ silent = false } = {}) {
    await this.aiProviderService.checkAllAvailability();
    const capReport = this.capabilityService.detectAll();
    const localStatus = this.localProcessingEngine.getStatus();
    const providerSummary = this.aiProviderService.getSummary();

    const aiStatusLabel =
      providerSummary.counts.connected > 0
        ? SERVICE_STATUS.READY
        : providerSummary.counts.available > 0
          ? 'LOCAL AVAILABLE'
          : SERVICE_STATUS.NOT_CONNECTED;

    this.stateManager.updateSlice('system', {
      aiProvider: aiStatusLabel,
    });

    this.stateManager.updateSlice('intelligence', {
      localEngineStatus: localStatus.status,
      activeProviderId: providerSummary.activeProviderId,
      providers: providerSummary.providers,
      providerCounts: providerSummary.counts,
      localModules: localStatus.modules,
      capabilities: capReport.capabilities,
      capabilitySummary: capReport.summary,
      lastDiagnosticUpdate: capReport.detectedAt,
    });

    if (!silent) {
      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DIAGNOSTICS_UPDATED, {
        updatedAt: capReport.detectedAt,
        counts: providerSummary.counts,
      });
    }
  }

  _initUI() {
    if (typeof document === 'undefined') return;

    this.statusManager = new StatusManager({ eventManager: this.eventManager });
    this.uiManager = new UIManager({
      appState: this.stateManager,
      eventManager: this.eventManager,
      systemManager: this.systemManager,
      storageService: this.storageService,
      activityManager: this.activityManager,
      cameraManager: this.cameraManager,
      providerManager: this.aiProviderService,
      processingPipeline: this.processingPipeline,
      onRefreshDiagnostics: () => this.refreshIntelligenceDiagnostics({ silent: false }),
    });

    this.stateManager.subscribe((nextState) => {
      this.statusManager.render(nextState);
      this.uiManager.render(nextState);
    });

    this.eventManager.on(SYSTEM_EVENTS.SYSTEM_ERROR, (record) => {
      this.statusManager.showToast(`System Error: ${record.message}`, 'error');
    });

    this.statusManager.init();
    this.uiManager.init();

    // Apply startup page preference (default page or resume last visited)
    const startupPage = this.uiManager.settingsManager.getStartupPage();
    if (startupPage && startupPage !== APP_MODES.DASHBOARD) {
      this.uiManager.navigationManager.navigate(startupPage);
    }

    this.eventManager.on(SYSTEM_EVENTS.MODE_CHANGED, ({ current }) => {
      this.uiManager.settingsManager.recordLastVisitedPage(current);
    });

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

  _bindGlobalHandlers() {
    if (typeof window === 'undefined') return;

    window.addEventListener('error', (event) => {
      this.systemManager.reportError('Window.error', event.error || event.message);
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.systemManager.reportError('Window.unhandledrejection', event.reason);
    });

    window.addEventListener('online', () => {
      this.stateManager.updateSlice('system', { online: true });
      void this.refreshIntelligenceDiagnostics({ silent: true });
      this.eventManager.emit(SYSTEM_EVENTS.NETWORK_CHANGED, { online: true });
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Network connection restored.',
        variant: 'cyan',
      });
    });

    window.addEventListener('offline', () => {
      this.stateManager.updateSlice('system', { online: false });
      void this.refreshIntelligenceDiagnostics({ silent: true });
      this.eventManager.emit(SYSTEM_EVENTS.NETWORK_CHANGED, { online: false });
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'You are currently offline. Local HUD remains operational.',
        variant: 'warn',
      });
    });
  }
}
