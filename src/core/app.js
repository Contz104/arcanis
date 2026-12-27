/**
 * ARCANIS — The Arcane Vision Engine
 * Master Application Orchestrator — Complete Phase 01 (Milestones 01–06)
 *
 * Integrates:
 * - M01: EventBus, StateStore, Logger, ErrorHandler, ConfigManager, ModuleRegistry, PlatformDetector, PrivacyGuard
 * - M02: DesktopDashboard (7-section desktop control center)
 * - M03: SmartphoneUI (5-tab dedicated touch interface) + PWAManager
 * - M04: CameraManager (real WebRTC camera access, switching, FPS, cleanup)
 * - M05: StorageManager (IndexedDB 7 stores + LocalStorage preferences)
 * - M06: Full cross-module event & state integration
 */

import { APP_INFO, EVENTS, MODULE_STATUS } from '../utils/constants.js';
import { EventBus } from './event-bus.js';
import { StateStore } from './state-store.js';
import { Logger } from './logger.js';
import { ErrorHandler } from './error-handler.js';
import { ConfigManager } from './config.js';
import { ModuleRegistry } from './module-registry.js';
import {
  detectDeviceProfile,
  detectSystemCapabilities,
  resolveActiveLayout,
  MODULE_CONTRACT as platformContract,
} from '../platform/platform-detector.js';
import { PWAManager, MODULE_CONTRACT as pwaContract } from '../platform/pwa-manager.js';
import { PrivacyGuard, MODULE_CONTRACT as privacyContract } from '../privacy/privacy-guard.js';
import { StorageManager, MODULE_CONTRACT as storageContract } from '../storage/storage-manager.js';
import { CameraManager, MODULE_CONTRACT as cameraContract } from '../camera/camera-manager.js';
import { ModalDialog } from '../dashboard/modal-dialog.js';
import { DesktopDashboard, MODULE_CONTRACT as desktopContract } from '../dashboard/desktop-dashboard.js';
import { SmartphoneUI, MODULE_CONTRACT as mobileContract } from '../mobile/smartphone-ui.js';
import {
  ModelProviderManager,
  MediaPipeObjectProvider,
  ObjectDetectionEngine,
  DetectionOverlayRenderer,
  DetectionAnalyticsEngine,
  AI_MODEL_CONTRACT,
  CLASSIFIER_CONTRACT,
  OVERLAY_CONTRACT,
  ANALYTICS_CONTRACT,
  MODULE_CONTRACT as detectionContract,
} from '../detection/index.js';
import {
  MediaPipeFaceProvider,
  FaceDetectionEngine,
  FaceOverlayRenderer,
  FaceAnalyticsEngine,
  LANDMARK_CONTRACT,
  CUE_CONTRACT,
  FACE_ANALYTICS_CONTRACT,
  MODULE_CONTRACT as faceContract,
} from '../face/index.js';

import {
  ObjectTrackingEngine,
  TrackingOverlayRenderer,
  TRACKING_OVERLAY_CONTRACT,
  MODULE_CONTRACT as trackingContract,
} from '../tracking/index.js';
import {
  MovementAnalysisEngine,
  MODULE_CONTRACT as movementContract,
} from '../movement/index.js';
import {
  TrajectoryPredictionEngine,
  MODULE_CONTRACT as predictionContract,
} from '../prediction/index.js';

import {
  AnalyticsEngine,
  MODULE_CONTRACT as analyticsContract,
  CHARTS_CONTRACT,
  HISTORY_CONTRACT,
  REPORTS_CONTRACT,
} from '../analytics/index.js';
import { GeminiAssistantService, GEMINI_CONTRACT } from '../analytics/gemini-assistant.js';
import { STANDARDIZATION_CONTRACT } from './ai-architecture.js';
import { DeviceRegistry, MODULE_CONTRACT as devicesContract } from '../devices/index.js';
import { PeerTransportManager, MODULE_CONTRACT as commContract } from '../communication/index.js';
import {
  SynchronizationManager,
  MODULE_CONTRACT as syncContract,
  OFFLINE_SYNC_CONTRACT,
} from '../synchronization/index.js';

export const CORE_CONTRACT = Object.freeze({
  id: 'core-app',
  name: 'Core Application Architecture',
  domain: 'core',
  phase: 'Phase 01',
  milestone: 'P01-M01',
  status: MODULE_STATUS.INITIALIZING,
  implemented: true,
  description: 'EventBus, StateStore, ConfigManager, Logger, ErrorHandler, and ModuleRegistry.',
  dependencies: [],
});

export class ArcanisApp {
  /**
   * @param {{
   *   registerSw?: boolean,
   *   silentConsole?: boolean,
   *   mediaDevices?: MediaDevices | null,
   *   isSecureContext?: boolean | null,
   *   idbManager?: import('../storage/indexeddb-manager.js').IndexedDBManager | null,
   *   localStorageManager?: import('../storage/local-storage-manager.js').LocalStorageManager | null,
   * }} [options]
   */
  constructor(options = {}) {
    this.eventBus = new EventBus();
    this.stateStore = new StateStore(this.eventBus);
    this.logger = new Logger({
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      silentConsole: Boolean(options.silentConsole),
    });
    this.errorHandler = new ErrorHandler({
      eventBus: this.eventBus,
      stateStore: this.stateStore,
      logger: this.logger,
    });
    this.moduleRegistry = new ModuleRegistry({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
    });
    this.storageManager = new StorageManager({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      logger: this.logger,
      errorHandler: this.errorHandler,
      idbManager: options.idbManager || null,
      localStorageManager: options.localStorageManager || null,
    });
    this.configManager = new ConfigManager({
      localStorageManager: this.storageManager.local,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
    });
    this.privacyGuard = new PrivacyGuard({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
    });
    this.cameraManager = new CameraManager({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      configManager: this.configManager,
      logger: this.logger,
      errorHandler: this.errorHandler,
      mediaDevices: options.mediaDevices !== undefined ? options.mediaDevices : null,
      isSecureContext: options.isSecureContext !== undefined ? options.isSecureContext : null,
    });
    this.pwaManager = new PWAManager({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      logger: this.logger,
    });
    this.modelManager = new ModelProviderManager({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      logger: this.logger,
      errorHandler: this.errorHandler,
    });
    this.mediaPipeProvider = new MediaPipeObjectProvider({
      runtimeLoader: options.detectionRuntimeLoader || null,
    });
    this.detectionEngine = new ObjectDetectionEngine({
      cameraManager: this.cameraManager,
      modelManager: this.modelManager,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      configManager: this.configManager,
      logger: this.logger,
      errorHandler: this.errorHandler,
    });
    this.overlayRenderer = new DetectionOverlayRenderer();
    this.detectionAnalytics = new DetectionAnalyticsEngine({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      storageManager: this.storageManager,
      logger: this.logger,
    });
    this.faceProvider = new MediaPipeFaceProvider({
      runtimeLoader: options.faceRuntimeLoader || null,
    });
    this.faceDetectionEngine = new FaceDetectionEngine({
      cameraManager: this.cameraManager,
      faceProvider: this.faceProvider,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      configManager: this.configManager,
      logger: this.logger,
      errorHandler: this.errorHandler,
    });
    this.faceOverlayRenderer = new FaceOverlayRenderer();
    this.faceAnalytics = new FaceAnalyticsEngine({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      storageManager: this.storageManager,
      logger: this.logger,
    });
    this.movementAnalyzer = new MovementAnalysisEngine();
    this.trajectoryPredictor = new TrajectoryPredictionEngine();
    this.trackingEngine = new ObjectTrackingEngine({
      movementAnalyzer: this.movementAnalyzer,
      trajectoryPredictor: this.trajectoryPredictor,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      configManager: this.configManager,
      storageManager: this.storageManager,
      logger: this.logger,
    });
    this.trackingOverlayRenderer = new TrackingOverlayRenderer();
    this.analyticsEngine = new AnalyticsEngine({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      storageManager: this.storageManager,
      configManager: this.configManager,
      logger: this.logger,
    });
    this.geminiAssistant = new GeminiAssistantService({
      analyticsEngine: this.analyticsEngine,
      configManager: this.configManager,
      logger: this.logger,
      fetchImpl: options.geminiFetch || null,
    });
    this.deviceRegistry = new DeviceRegistry({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      storageManager: this.storageManager,
      logger: this.logger,
    });
    this.peerTransport = new PeerTransportManager({
      deviceRegistry: this.deviceRegistry,
      cameraManager: this.cameraManager,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      logger: this.logger,
      rtcFactory: options.rtcFactory || null,
      wsFactory: options.wsFactory || null,
      peerJsLoader: options.peerJsLoader || null,
    });
    this.syncManager = new SynchronizationManager({
      deviceRegistry: this.deviceRegistry,
      transport: this.peerTransport,
      storageManager: this.storageManager,
      analyticsEngine: this.analyticsEngine,
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      logger: this.logger,
    });

    this.modal = new ModalDialog();
    this.desktopDashboard = null;
    this.smartphoneUI = null;

    this._registerSw = options.registerSw !== false;
    this._booted = false;
    this._unsubs = [];
    this._windowListeners = [];
    this._docListeners = [];
    this._overlayRafId = null;
    this._pendingFrameDims = null;
    this._pausedOnHide = { detection: false, face: false };
  }

  async init() {
    if (this._booted) return this;
    this._booted = true;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

    this.errorHandler.attachGlobalHandlers();
    this.stateStore.updateSlice('app', { status: 'INITIALIZING', lastError: null });
    this.eventBus.emit(EVENTS.APP_BOOTING, { version: APP_INFO.VERSION });

    try {
      // 1. Register all Phase 01 active modules + Phase 02–06 future contracts
      this._registerAllModules();

      // 2. Initialize Storage (M05) & ConfigManager (M01)
      this.moduleRegistry.setStatus('storage-engine', MODULE_STATUS.INITIALIZING);
      await this.storageManager.init();
      this.configManager.init();
      this.moduleRegistry.setStatus('storage-engine', MODULE_STATUS.READY);

      // 3. Detect Platform, Capabilities & Passive Camera Permission (never prompts!)
      this.refreshDiagnostics();
      await this.privacyGuard.inspectCameraPermission();
      this.moduleRegistry.setStatus('platform-detector', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('privacy-guard', MODULE_STATUS.READY);

      // 4. Initialize CameraManager (M04 — idle standby until explicit user click)
      this.moduleRegistry.setStatus('camera-manager', MODULE_STATUS.INITIALIZING);
      this.cameraManager.init();
      const camSupported = Boolean(this.stateStore.getSlice('capabilities').items?.cameraApi?.supported);
      this.moduleRegistry.setStatus(
        'camera-manager',
        camSupported || typeof window === 'undefined' ? MODULE_STATUS.READY : MODULE_STATUS.UNAVAILABLE,
        camSupported ? 'Standby (explicit start required)' : 'Camera API unsupported in this browser'
      );

      // 5. Initialize PWA Manager (M03)
      this.moduleRegistry.setStatus('pwa-manager', MODULE_STATUS.INITIALIZING);
      await this.pwaManager.init({ registerWorker: this._registerSw });
      this.moduleRegistry.setStatus('pwa-manager', MODULE_STATUS.READY);

      // 5B. Initialize Phase 02 Core Detection Engine (M01–M05)
      this.modelManager.init();
      this.modelManager.registerProvider(this.mediaPipeProvider);
      this.detectionEngine.init();
      await this.detectionAnalytics.init();
      this.moduleRegistry.setStatus('ai-model-manager', MODULE_STATUS.READY, 'Model standby (click Load Model)');
      this.moduleRegistry.setStatus('detection-engine', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('person-animal-classifier', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('detection-overlay', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('detection-analytics', MODULE_STATUS.READY);

      // 5C. Initialize Phase 03 Facial Feature Detection (M01–M04)
      this.faceDetectionEngine.init();
      await this.faceAnalytics.init();
      this.moduleRegistry.setStatus('face-detection', MODULE_STATUS.READY, 'Model standby (click Load Face Model)');
      this.moduleRegistry.setStatus('facial-landmarks', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('expression-cues', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('face-analytics', MODULE_STATUS.READY);

      // 5D. Initialize Phase 04 Tracking, Movement Analysis & Short-Term Prediction (M01–M04)
      this.trackingEngine.init();
      this.moduleRegistry.setStatus('tracking-engine', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('movement-analysis', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('trajectory-prediction', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('tracking-overlay', MODULE_STATUS.READY);

      // 5E. Initialize Phase 05 Unified Intelligence Dashboard & Analytics (M01–M04)
      await this.analyticsEngine.init();
      this.moduleRegistry.setStatus('analytics-engine', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('analytics-charts', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('detection-history', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('analytics-reports', MODULE_STATUS.READY);

      // 5F. Initialize Phase 06 Device Pairing, Sync, Streaming & AI Architecture (M01–M04)
      await this.deviceRegistry.init();
      this.peerTransport.init();
      await this.syncManager.init();
      this.moduleRegistry.setStatus('device-pairing', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('communication-transport', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('sync-engine', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('offline-sync-queue', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('ai-architecture-registry', MODULE_STATUS.READY);
      this.moduleRegistry.setStatus('gemini-assistant', MODULE_STATUS.READY, 'Optional (Disabled by default)');

      // Unified composite Canvas 2D renderer coalesced per animation frame (Phase 07 M02)
      const redrawCompositeOverlay = (frameDimensions = null) => {
        const st = this.stateStore.getState();
        const mirrored = st.camera.facingMode === 'user' && st.config.mirrorFrontCamera;
        const vw = frameDimensions?.width || st.camera.resolution?.width || 640;
        const vh = frameDimensions?.height || st.camera.resolution?.height || 360;

        this.overlayRenderer.render(st.detection.running ? st.detection.currentDetections : [], {
          videoWidth: vw,
          videoHeight: vh,
          mirrored,
          ...st.config.overlayPreferences,
        });

        const canvas = this.overlayRenderer.canvas;
        const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
        if (ctx && st.tracking.enabled && st.tracking.tracks?.length > 0) {
          this.trackingOverlayRenderer.drawOnContext(ctx, st.tracking.tracks, {
            videoWidth: vw,
            videoHeight: vh,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            mirrored,
            intensity: st.config.overlayPreferences?.intensity,
            ...st.config.trackingPreferences,
          });
        }
        if (ctx && st.face.running) {
          this.faceOverlayRenderer.drawOnContext(ctx, this.faceDetectionEngine.getLatestFaces(), {
            videoWidth: vw,
            videoHeight: vh,
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            mirrored,
            intensity: st.config.overlayPreferences?.intensity,
            ...st.config.facePreferences,
          });
        }
      };

      const scheduleCompositeOverlay = (frameDimensions = null) => {
        if (frameDimensions) this._pendingFrameDims = frameDimensions;
        if (typeof requestAnimationFrame !== 'function') {
          redrawCompositeOverlay(this._pendingFrameDims);
          return;
        }
        if (this._overlayRafId !== null) return;
        this._overlayRafId = requestAnimationFrame(() => {
          this._overlayRafId = null;
          redrawCompositeOverlay(this._pendingFrameDims);
        });
      };

      this._unsubs.push(
        this.eventBus.on(EVENTS.DETECTION_UPDATED, (payload) => scheduleCompositeOverlay(payload.frameDimensions)),
        this.eventBus.on(EVENTS.TRACKING_UPDATED, (payload) => scheduleCompositeOverlay(payload.frameDimensions)),
        this.eventBus.on(EVENTS.FACE_DETECTION_UPDATED, (payload) => scheduleCompositeOverlay(payload.frameDimensions)),
        this.eventBus.on(EVENTS.DETECTION_STOPPED, () => scheduleCompositeOverlay()),
        this.eventBus.on(EVENTS.FACE_DETECTION_STOPPED, () => scheduleCompositeOverlay()),
        this.eventBus.on(EVENTS.CAMERA_STOPPED, () => {
          if (this._overlayRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this._overlayRafId);
            this._overlayRafId = null;
          }
          this.overlayRenderer.clear();
        })
      );

      // 6. Mount Desktop (M02) & Smartphone (M03) Interfaces sharing one StateStore
      this._initUI();
      this._bindGlobalListeners();

      this.moduleRegistry.setStatus('core-app', MODULE_STATUS.READY);

      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const bootDurationMs = Math.max(1, Math.round(t1 - t0));
      const bootedAt = new Date().toISOString();

      this.stateStore.updateSlice('app', {
        status: 'READY',
        bootedAt,
        bootDurationMs,
      });

      this.logger.info('Core', `ARCANIS v${APP_INFO.VERSION} ready (${bootDurationMs}ms, layout=${this.stateStore.getSlice('ui').activeLayout}).`);
      this.eventBus.emit(EVENTS.APP_READY, {
        version: APP_INFO.VERSION,
        bootedAt,
        bootDurationMs,
        modules: this.moduleRegistry.getSummary(),
      });
    } catch (error) {
      this.moduleRegistry.setStatus('core-app', MODULE_STATUS.ERROR, error?.message || 'Boot failure');
      this.errorHandler.handle('ArcanisApp.init', error, { code: 'BOOT_FAILED', fatal: true });
    }

    return this;
  }

  refreshDiagnostics() {
    const device = detectDeviceProfile();
    this.stateStore.updateSlice('device', device);
    this.eventBus.emit(EVENTS.DEVICE_DETECTED, device);

    const capabilities = detectSystemCapabilities();
    this.stateStore.updateSlice('capabilities', capabilities);
    this.eventBus.emit(EVENTS.CAPABILITIES_DETECTED, capabilities);

    this._applyActiveLayout();
    return { device, capabilities };
  }

  _registerAllModules() {
    const contracts = [
      CORE_CONTRACT,
      platformContract,
      privacyContract,
      storageContract,
      cameraContract,
      pwaContract,
      desktopContract,
      mobileContract,
      // Phase 02 Core Detection Engine (M01–M05)
      AI_MODEL_CONTRACT,
      detectionContract,
      CLASSIFIER_CONTRACT,
      OVERLAY_CONTRACT,
      ANALYTICS_CONTRACT,
      // Phase 03 Facial Feature Detection (M01–M04)
      faceContract,
      LANDMARK_CONTRACT,
      CUE_CONTRACT,
      FACE_ANALYTICS_CONTRACT,
      // Phase 04 Tracking, Movement & Short-Term Prediction (M01–M04)
      trackingContract,
      movementContract,
      predictionContract,
      TRACKING_OVERLAY_CONTRACT,
      // Phase 05 Unified Intelligence Dashboard & Analytics (M01–M04)
      analyticsContract,
      CHARTS_CONTRACT,
      HISTORY_CONTRACT,
      REPORTS_CONTRACT,
      // Phase 06 Device Pairing, Sync, Optional Streaming & AI Architecture (M01–M04)
      devicesContract,
      commContract,
      syncContract,
      OFFLINE_SYNC_CONTRACT,
      STANDARDIZATION_CONTRACT,
      GEMINI_CONTRACT,
    ];
    for (const c of contracts) {
      this.moduleRegistry.register(c);
    }
  }

  _initUI() {
    if (typeof document === 'undefined') {
      this.moduleRegistry.setStatus('desktop-dashboard', MODULE_STATUS.AVAILABLE, 'Non-DOM environment');
      this.moduleRegistry.setStatus('smartphone-ui', MODULE_STATUS.AVAILABLE, 'Non-DOM environment');
      return;
    }

    this.modal.init();

    this.desktopDashboard = new DesktopDashboard({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      configManager: this.configManager,
      cameraManager: this.cameraManager,
      storageManager: this.storageManager,
      pwaManager: this.pwaManager,
      modelManager: this.modelManager,
      detectionEngine: this.detectionEngine,
      faceDetectionEngine: this.faceDetectionEngine,
      faceAnalytics: this.faceAnalytics,
      trackingEngine: this.trackingEngine,
      analyticsEngine: this.analyticsEngine,
      deviceRegistry: this.deviceRegistry,
      peerTransport: this.peerTransport,
      syncManager: this.syncManager,
      geminiAssistant: this.geminiAssistant,
      moduleRegistry: this.moduleRegistry,
      modal: this.modal,
      onRefreshDiagnostics: async () => {
        this.refreshDiagnostics();
        await this.privacyGuard.inspectCameraPermission();
        await this.storageManager.refreshStats();
      },
    });
    this.desktopDashboard.init();
    this.moduleRegistry.setStatus('desktop-dashboard', MODULE_STATUS.READY);

    this.smartphoneUI = new SmartphoneUI({
      stateStore: this.stateStore,
      eventBus: this.eventBus,
      configManager: this.configManager,
      cameraManager: this.cameraManager,
      storageManager: this.storageManager,
      pwaManager: this.pwaManager,
      modelManager: this.modelManager,
      detectionEngine: this.detectionEngine,
      faceDetectionEngine: this.faceDetectionEngine,
      trackingEngine: this.trackingEngine,
      analyticsEngine: this.analyticsEngine,
      deviceRegistry: this.deviceRegistry,
      peerTransport: this.peerTransport,
      syncManager: this.syncManager,
      modal: this.modal,
    });
    this.smartphoneUI.init();
    this.moduleRegistry.setStatus('smartphone-ui', MODULE_STATUS.READY);

    this._applyActiveLayout();
    this._syncAllUI(this.stateStore.getState());

    this._unsubs.push(
      this.stateStore.subscribe((nextState) => {
        this._syncAllUI(nextState);
      })
    );

    this._unsubs.push(
      this.eventBus.on(EVENTS.CONFIG_UPDATED, () => {
        this._applyActiveLayout();
      })
    );
  }

  _applyActiveLayout() {
    const state = this.stateStore.getState();
    const layout = resolveActiveLayout(state.device, state.config.uiMode);
    const layoutChanged = state.ui.activeLayout !== layout;
    if (layoutChanged) {
      this.stateStore.updateSlice('ui', { activeLayout: layout });
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo(0, 0);
      }
    }

    if (typeof document !== 'undefined') {
      const root = document.documentElement;
      root.dataset.theme = state.config.theme;
      root.dataset.density = state.config.dashboardLayout;
      root.dataset.layout = layout;

      const deskEl = document.getElementById('desktop-shell');
      const mobEl = document.getElementById('mobile-shell');
      if (deskEl) deskEl.hidden = layout !== 'desktop';
      if (mobEl) mobEl.hidden = layout !== 'smartphone';

      // Re-attach active MediaStream & Detection Overlay canvas cleanly to visible layout
      const activeVideo =
        layout === 'smartphone'
          ? this.smartphoneUI?.getVideoElement()
          : this.desktopDashboard?.getVideoElement();
      const activeOverlay =
        layout === 'smartphone'
          ? this.smartphoneUI?.getOverlayCanvas()
          : this.desktopDashboard?.getOverlayCanvas();
      if (activeVideo) {
        this.cameraManager.attachVideoElement(activeVideo);
      }
      this.overlayRenderer.attach(activeOverlay, activeVideo);
    }
  }

  _syncAllUI(state) {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.theme = state.config.theme;
      document.documentElement.dataset.density = state.config.dashboardLayout;
    }
    // Performance optimization (Phase 07 M02): render only the active visible layout shell
    if (state.ui?.activeLayout === 'smartphone') {
      this.smartphoneUI?.render(state);
    } else {
      this.desktopDashboard?.render(state);
    }
  }

  /**
   * Pause/resume active inference cleanly when tab goes to background (Android battery optimization).
   */
  handleVisibilityChange(isHidden) {
    if (isHidden) {
      if (this.detectionEngine.isRunning()) {
        this._pausedOnHide.detection = true;
        this.detectionEngine.stopDetection('tab-hidden');
      }
      if (this.faceDetectionEngine.isRunning()) {
        this._pausedOnHide.face = true;
        this.faceDetectionEngine.stopDetection('tab-hidden');
      }
      if (this._pausedOnHide.detection || this._pausedOnHide.face) {
        this.logger.info('Performance', 'Paused active AI inference while tab is hidden to conserve battery/CPU.');
      }
    } else {
      if (this.cameraManager.isActive()) {
        if (this._pausedOnHide.detection) {
          this._pausedOnHide.detection = false;
          void this.detectionEngine.startDetection();
        }
        if (this._pausedOnHide.face) {
          this._pausedOnHide.face = false;
          void this.faceDetectionEngine.startDetection();
        }
      } else {
        this._pausedOnHide = { detection: false, face: false };
      }
    }
  }

  _bindGlobalListeners() {
    if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return;
    const onOnline = () => {
      this.stateStore.updateSlice('app', { online: true });
      this.logger.info('Network', 'Browser reports ONLINE connectivity.');
      this.eventBus.emit(EVENTS.NETWORK_CHANGED, { online: true });
    };
    const onOffline = () => {
      this.stateStore.updateSlice('app', { online: false });
      this.logger.warn('Network', 'Browser reports OFFLINE connectivity — local shell active.');
      this.eventBus.emit(EVENTS.NETWORK_CHANGED, { online: false });
    };
    const onResize = () => {
      const device = detectDeviceProfile();
      this.stateStore.updateSlice('device', device);
      this._applyActiveLayout();
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('resize', onResize);
    this._windowListeners.push(['online', onOnline], ['offline', onOffline], ['resize', onResize]);

    if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
      const onVis = () => this.handleVisibilityChange(Boolean(document.hidden));
      document.addEventListener('visibilitychange', onVis);
      this._docListeners.push(['visibilitychange', onVis]);

      // Keep Starless Studio range slider filled-track gradient synced dynamically
      const syncRangeProgress = (el) => {
        if (!el || el.tagName !== 'INPUT' || el.type !== 'range') return;
        const min = Number(el.min || 0);
        const max = Number(el.max || 100);
        const val = Number(el.value || min);
        const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
        el.style.setProperty('--range-pct', `${pct.toFixed(1)}%`);
      };
      const syncAllRanges = () => {
        for (const r of document.querySelectorAll('input[type="range"]')) syncRangeProgress(r);
      };
      const onRangeEvent = (ev) => syncRangeProgress(ev.target);
      syncAllRanges();
      document.addEventListener('input', onRangeEvent);
      document.addEventListener('change', onRangeEvent);
      this._docListeners.push(['input', onRangeEvent], ['change', onRangeEvent]);
      this._unsubs.push(this.eventBus.on(EVENTS.CONFIG_UPDATED, syncAllRanges));
    }
  }

  destroy() {
    if (this._overlayRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._overlayRafId);
      this._overlayRafId = null;
    }
    for (const u of this._unsubs) u();
    this._unsubs = [];
    if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
      for (const [evt, fn] of this._windowListeners) window.removeEventListener(evt, fn);
    }
    this._windowListeners = [];
    if (typeof document !== 'undefined' && typeof document.removeEventListener === 'function') {
      for (const [evt, fn] of this._docListeners) document.removeEventListener(evt, fn);
    }
    this._docListeners = [];
    this.syncManager.destroy();
    this.peerTransport.destroy();
    this.analyticsEngine.destroy();
    this.trackingEngine.destroy();
    this.faceDetectionEngine.destroy();
    this.faceAnalytics.destroy();
    this.faceProvider.dispose();
    this.detectionEngine.destroy();
    this.detectionAnalytics.destroy();
    this.modelManager.disposeActiveModel();
    this.cameraManager.destroy();
    this.pwaManager.destroy();
    this.errorHandler.detachGlobalHandlers();
    this.desktopDashboard?.destroy();
    this.smartphoneUI?.destroy();
    this._booted = false;
  }
}
