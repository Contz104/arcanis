/**
 * ARCANIS — The Arcane Vision Engine
 * Core Application Manager (Phase 01 — Milestone 02)
 *
 * Preserves Milestone 01 core managers & services while orchestrating
 * ActivityManager, StatusManager, UIManager, and live online/offline tracking.
 */

import {
  ANALYSIS_TYPES,
  APP_CONFIG,
  APP_MODES,
  INIT_STATES,
  SERVICE_STATUS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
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
import { NetworkStatusManager, MODULE_META as networkServiceMeta } from '../services/network-service.js';
import { PWAService, MODULE_META as pwaServiceMeta } from '../services/pwa-service.js';
import { LocalProcessingEngine, MODULE_META as localEngineMeta } from '../intelligence/local-processing-engine.js';
import { ProcessingPipeline, MODULE_META as pipelineMeta } from '../intelligence/processing-pipeline.js';
import { DataAnalysisEngine, MODULE_META as dataAnalysisEngineMeta } from '../intelligence/data-analysis-engine.js';
import { MODULE_META as statAnalyzerMeta } from '../intelligence/statistical-analyzer.js';
import { MODULE_META as patternAnalyzerMeta } from '../intelligence/pattern-analyzer.js';
import { MODULE_META as infoProcessorMeta } from '../intelligence/information-processor.js';
import { ObjectDetectionEngine, MODULE_META as objectDetectorMeta } from '../intelligence/object-detector.js';
import { MODULE_META as objectClassifierMeta } from '../intelligence/object-classifier.js';
import { VisualRecognitionManager, MODULE_META as recognitionManagerMeta } from '../intelligence/visual-recognition-manager.js';
import { RealTimeDataEngine, MODULE_META as realtimeEngineMeta } from '../intelligence/realtime-data-engine.js';
import { InformationWidgetManager, MODULE_META as widgetManagerMeta } from '../intelligence/widget-manager.js';
import { NotificationCenter, MODULE_META as notificationCenterMeta } from '../intelligence/notification-center.js';
import { InformationTimeline, MODULE_META as informationTimelineMeta } from '../intelligence/information-timeline.js';
import { EnvironmentalScanner, MODULE_META as environmentalScannerMeta } from '../intelligence/environmental-scanner.js';
import { MODULE_META as sceneAnalysisMeta } from '../intelligence/scene-analysis-engine.js';
import { MODULE_META as objectAwarenessMeta } from '../intelligence/object-awareness.js';
import { MODULE_META as changeDetectionMeta } from '../intelligence/change-detection-engine.js';
import { MODULE_META as anomalyDetectionMeta } from '../intelligence/anomaly-detection-engine.js';
import { TacticalAnalysisEngine, MODULE_META as tacticalAnalysisMeta } from '../intelligence/tactical-analysis-engine.js';
import { MODULE_META as intelligenceFusionMeta } from '../intelligence/intelligence-fusion-engine.js';
import { MODULE_META as dataCorrelationMeta } from '../intelligence/data-correlation-engine.js';
import { MODULE_META as priorityEngineMeta } from '../intelligence/priority-engine.js';
import { MODULE_META as decisionSupportMeta } from '../intelligence/decision-support.js';
import { MODULE_META as reportGeneratorMeta } from '../intelligence/report-generator.js';
import { VisualPerceptionManager, MODULE_META as visualPerceptionMeta } from '../vision/visual-perception-manager.js';
import { DigitalOverlayManager, MODULE_META as digitalOverlayManagerMeta } from '../vision/digital-overlay-manager.js';
import { ObjectTrackingEngine, MODULE_META as objectTrackingMeta } from '../vision/object-tracking-engine.js';
import { ObjectSelectionEngine, MODULE_META as objectSelectionMeta } from '../vision/object-selection-engine.js';
import { ARInterfaceEngine, MODULE_META as arInterfaceEngineMeta } from '../vision/ar-interface-engine.js';
import { VisualFeedbackEngine, MODULE_META as visualFeedbackMeta } from '../vision/visual-feedback-engine.js';
import { VisualDiagnosticsEngine, MODULE_META as visualDiagnosticsMeta } from '../vision/visual-diagnostics.js';
import { VisionSessionManager, MODULE_META as visionSessionMeta } from '../vision/vision-session-manager.js';
import { AgentCommunicationProtocol, MODULE_META as commProtocolMeta } from '../communication/communication-protocol.js';
import { MODULE_META as agentRegistryMeta } from '../communication/agent-registry.js';
import { MODULE_META as messageEngineMeta } from '../communication/message-engine.js';
import { MODULE_META as commLogMeta } from '../communication/communication-log.js';
import { registerBuiltinAgents, MODULE_META as builtinAdaptersMeta } from '../communication/builtin-adapters.js';
import { RemoteCommunicationManager, MODULE_META as remoteCommManagerMeta } from '../communication/remote-comm-manager.js';
import { MODULE_META as qrCodecMeta } from '../communication/qr-codec.js';
import { MODULE_META as remoteRegistryMeta } from '../communication/remote-device-registry.js';
import { MODULE_META as devicePairingMeta } from '../communication/device-pairing.js';
import { MODULE_META as remoteConnMeta } from '../communication/remote-connection-engine.js';
import { InformationSharingManager, MODULE_META as infoSharingMeta } from '../communication/info-sharing-manager.js';
import { MODULE_META as infoPackageMeta } from '../communication/info-package.js';
import { MODULE_META as sharingHistoryMeta } from '../communication/sharing-history.js';
import { MODULE_META as infoSyncMeta } from '../communication/info-sync-engine.js';
import { MODULE_META as browserNotifMeta } from '../communication/browser-notification-adapter.js';
import { MODULE_META as notificationEngineMeta } from '../communication/notification-engine.js';
import { MissionUpdateManager, MODULE_META as missionUpdateMeta } from '../communication/mission-update-manager.js';
import { MODULE_META as missionSchemaMeta } from '../missions/mission-schema.js';
import { MODULE_META as missionInfoEngineMeta } from '../missions/mission-info-engine.js';
import { MODULE_META as objectiveSchemaMeta } from '../missions/objective-schema.js';
import { ObjectiveTrackingEngine, MODULE_META as objectiveEngineMeta } from '../missions/objective-engine.js';
import { MODULE_META as tacticalInfoSchemaMeta } from '../missions/tactical-info-schema.js';
import { TacticalInformationEngine, MODULE_META as tacticalInfoEngineMeta } from '../missions/tactical-info-engine.js';
import { MODULE_META as locationEngineMeta } from '../missions/location-engine.js';
import { MODULE_META as agentIdEngineMeta } from '../missions/agent-identification-engine.js';
import { MODULE_META as situationAssessmentMeta } from '../missions/situation-assessment-engine.js';
import { MODULE_META as missionAwarenessMeta, MissionAwarenessManager } from '../missions/mission-awareness-manager.js';
import { MODULE_META as overrideCatalogMeta } from '../override/override-catalog.js';
import { MODULE_META as overrideDiagnosticsMeta } from '../override/override-diagnostics.js';
import { OverrideControlEngine, MODULE_META as overrideEngineMeta } from '../override/override-engine.js';
import { MODULE_META as atlasSchemaMeta } from '../atlas/atlas-schema.js';
import { MODULE_META as atlasMapRendererMeta } from '../atlas/atlas-map-renderer.js';
import { MODULE_META as atlasGeocoderMeta } from '../atlas/atlas-geocoder.js';
import { AtlasEngine, MODULE_META as atlasEngineMeta } from '../atlas/atlas-engine.js';
import { MODULE_META as categoryFilterMeta } from '../vision/category-filter.js';
import { MODULE_META as trackingIdMeta } from '../vision/tracking-id-manager.js';
import { MODULE_META as detectionAssocMeta } from '../vision/detection-association.js';
import { MODULE_META as trackingHistoryMeta } from '../vision/tracking-history.js';
import { MODULE_META as visualProcessingMeta } from '../vision/visual-processing-engine.js';
import { MODULE_META as imageEnhancerMeta } from '../vision/image-enhancer.js';
import { MODULE_META as colorFilterMeta } from '../vision/color-filter-engine.js';
import { MODULE_META as edgeDetectorMeta } from '../vision/edge-detector.js';
import { MODULE_META as visualClarityMeta } from '../vision/visual-clarity.js';
import { MODULE_META as detectionOverlayMeta } from '../rendering/detection-overlay.js';
import { MODULE_META as overlayCoordsMeta } from '../rendering/overlay-coordinates.js';
import { MODULE_META as infoLabelRendererMeta } from '../rendering/info-label-renderer.js';
import { MODULE_META as overlayEngineMeta } from '../rendering/overlay-engine.js';
import { MODULE_META as movementVisualizerMeta } from '../rendering/movement-visualizer.js';
import { MODULE_META as arElementsRendererMeta } from '../rendering/ar-elements-renderer.js';
import { CameraManager, MODULE_META as cameraManagerMeta } from '../camera/camera-manager.js';
import { MODULE_META as cameraControlsMeta } from '../camera/camera-controls.js';

import { UIManager } from '../ui/ui-manager.js';
import { StatusManager } from '../ui/status-manager.js';
import { ActivityManager } from '../ui/activity-manager.js';
import { MODULE_META as intelligenceViewMeta } from '../ui/intelligence-view.js';
import { MODULE_META as dataAnalysisViewMeta } from '../ui/data-analysis-view.js';
import { MODULE_META as recognitionViewMeta } from '../ui/recognition-view.js';
import { MODULE_META as infoPanelMeta } from '../ui/info-panel.js';
import { MODULE_META as dynamicHudMeta } from '../ui/dynamic-hud.js';
import { MODULE_META as intelDashboardViewMeta } from '../ui/intelligence-dashboard-view.js';
import { MODULE_META as environmentMapMeta } from '../ui/environment-map.js';
import { MODULE_META as environmentViewMeta } from '../ui/environment-view.js';
import { MODULE_META as tacticalViewMeta } from '../ui/tactical-view.js';
import { MODULE_META as imageComparisonMeta } from '../ui/image-comparison.js';
import { MODULE_META as perceptionViewMeta } from '../ui/perception-view.js';
import { MODULE_META as visualIndicatorsMeta } from '../ui/visual-indicators.js';
import { MODULE_META as floatingPanelsMeta } from '../ui/floating-panels.js';
import { MODULE_META as overlayViewMeta } from '../ui/overlay-view.js';
import { MODULE_META as trackingViewMeta } from '../ui/tracking-view.js';
import { MODULE_META as selectionViewMeta } from '../ui/selection-view.js';
import { MODULE_META as arViewMeta } from '../ui/ar-view.js';
import { MODULE_META as visionDashboardViewMeta } from '../ui/vision-dashboard-view.js';
import { MODULE_META as communicationViewMeta } from '../ui/communication-view.js';
import { MODULE_META as remoteCommViewMeta } from '../ui/remote-comm-view.js';
import { MODULE_META as infoSharingViewMeta } from '../ui/info-sharing-view.js';
import { MODULE_META as notificationMissionViewMeta } from '../ui/notification-mission-view.js';
import { MODULE_META as missionsViewMeta } from '../ui/missions-view.js';
import { MODULE_META as objectivesViewMeta } from '../ui/objectives-view.js';
import { MODULE_META as tacticalInfoViewMeta } from '../ui/tactical-info-view.js';
import { MODULE_META as missionAwarenessViewMeta } from '../ui/mission-awareness-view.js';
import { MODULE_META as overrideViewMeta } from '../ui/override-view.js';
import { MODULE_META as atlasViewMeta } from '../ui/atlas-view.js';
import { MODULE_META as visualizationsMeta } from '../ui/visualizations.js';

import { MODULE_META as settingsMeta } from '../ui/settings.js';

// Staged architectural modules registered via lightweight metadata descriptors
// (avoids 16 unnecessary cold-boot HTTP module fetches on GitHub Pages)
const STAGED_MODULES = Object.freeze([
  cameraManagerMeta,
  cameraControlsMeta,
  settingsMeta,
  Object.freeze({ name: 'FaceLandmarker', milestone: 'Staged — Vision AI', implemented: false }),
  Object.freeze({ name: 'FaceProcessor', milestone: 'Staged — Vision AI', implemented: false }),
  Object.freeze({ name: 'IrisTracker', milestone: 'Staged — Vision AI', implemented: false }),
  Object.freeze({ name: 'BlinkDetector', milestone: 'Staged — Vision AI', implemented: false }),
  Object.freeze({ name: 'GazeEstimator', milestone: 'Staged — Vision AI', implemented: false }),
  Object.freeze({ name: 'CanvasRenderer', milestone: 'Staged — Rendering', implemented: false }),
  Object.freeze({ name: 'FaceOverlay', milestone: 'Staged — Rendering', implemented: false }),
  Object.freeze({ name: 'IrisOverlay', milestone: 'Staged — Rendering', implemented: false }),
  Object.freeze({ name: 'HudRenderer', milestone: 'Staged — Rendering', implemented: false }),
  Object.freeze({ name: 'ScanRenderer', milestone: 'Staged — Rendering', implemented: false }),
  Object.freeze({ name: 'FilterRenderer', milestone: 'Staged — Rendering', implemented: false }),
  Object.freeze({ name: 'FaceScan', milestone: 'Staged — Creative Features', implemented: false }),
  Object.freeze({ name: 'EyeChallenge', milestone: 'Staged — Creative Features', implemented: false }),
  Object.freeze({ name: 'VisionStatistics', milestone: 'Staged — Creative Features', implemented: false }),
  Object.freeze({ name: 'ARFilterManager', milestone: 'Staged — Creative Features', implemented: false }),
  Object.freeze({ name: 'StatisticsUI', milestone: 'Staged — Creative Features', implemented: false }),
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
    this.networkService = new NetworkStatusManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.pwaService = new PWAService({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.localProcessingEngine = new LocalProcessingEngine();
    this.aiProviderService = new AIProviderManager({ eventManager: this.eventManager });
    this.processingPipeline = new ProcessingPipeline({
      providerManager: this.aiProviderService,
      eventManager: this.eventManager,
      stateManager: this.stateManager,
    });
    this.dataAnalysisEngine = new DataAnalysisEngine({
      processingPipeline: this.processingPipeline,
      storageService: this.storageService,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.cameraManager = new CameraManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.objectDetectionEngine = new ObjectDetectionEngine({
      providerManager: this.aiProviderService,
      localProcessingEngine: this.localProcessingEngine,
    });
    this.visualRecognitionManager = new VisualRecognitionManager({
      objectDetector: this.objectDetectionEngine,
      cameraManager: this.cameraManager,
      storageService: this.storageService,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.realtimeDataEngine = new RealTimeDataEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      systemManager: this.systemManager,
      storageService: this.storageService,
    });
    this.widgetManager = new InformationWidgetManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.notificationCenter = new NotificationCenter({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      onNotificationClick: () => {
        this.uiManager?.navigationManager?.navigate(APP_MODES.COMMUNICATION);
        this.uiManager?.notificationMissionView?.focusNotificationCenter();
      },
    });
    this.notificationEngine = this.notificationCenter;
    this.informationTimeline = new InformationTimeline({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.environmentalScanner = new EnvironmentalScanner({
      cameraManager: this.cameraManager,
      objectDetector: this.objectDetectionEngine,
      recognitionManager: this.visualRecognitionManager,
      storageService: this.storageService,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      notificationCenter: this.notificationCenter,
    });
    this.tacticalAnalysisEngine = new TacticalAnalysisEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      systemManager: this.systemManager,
      storageService: this.storageService,
      informationTimeline: this.informationTimeline,
    });
    this.visualPerceptionManager = new VisualPerceptionManager({
      cameraManager: this.cameraManager,
      storageService: this.storageService,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });
    this.digitalOverlayManager = new DigitalOverlayManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.objectTrackingEngine = new ObjectTrackingEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.objectSelectionEngine = new ObjectSelectionEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.arInterfaceEngine = new ARInterfaceEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.visualFeedbackEngine = new VisualFeedbackEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.visualDiagnosticsEngine = new VisualDiagnosticsEngine({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      cameraManager: this.cameraManager,
      perceptionManager: this.visualPerceptionManager,
      recognitionManager: this.visualRecognitionManager,
      trackingEngine: this.objectTrackingEngine,
      selectionEngine: this.objectSelectionEngine,
      overlayManager: this.digitalOverlayManager,
      arEngine: this.arInterfaceEngine,
    });
    this.visionSessionManager = new VisionSessionManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      cameraManager: this.cameraManager,
      perceptionManager: this.visualPerceptionManager,
      recognitionManager: this.visualRecognitionManager,
      trackingEngine: this.objectTrackingEngine,
      selectionEngine: this.objectSelectionEngine,
      overlayManager: this.digitalOverlayManager,
      arEngine: this.arInterfaceEngine,
      feedbackEngine: this.visualFeedbackEngine,
    });
    this.communicationProtocol = new AgentCommunicationProtocol({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this.remoteCommManager = new RemoteCommunicationManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
      notificationCenter: this.notificationCenter,
    });
    this.infoSharingManager = new InformationSharingManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
      remoteManager: this.remoteCommManager,
    });
    this.missionUpdateManager = new MissionUpdateManager({
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
    });
    this.missionInfoEngine = this.missionUpdateManager;
    this.objectiveTrackingEngine = new ObjectiveTrackingEngine({
      missionEngine: this.missionInfoEngine,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
    });
    this.tacticalInfoEngine = new TacticalInformationEngine({
      missionEngine: this.missionInfoEngine,
      objectiveEngine: this.objectiveTrackingEngine,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
      infoSharingManager: this.infoSharingManager,
    });
    this.missionAwarenessManager = new MissionAwarenessManager({
      missionEngine: this.missionInfoEngine,
      objectiveEngine: this.objectiveTrackingEngine,
      tacticalEngine: this.tacticalInfoEngine,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
      remoteManager: this.remoteCommManager,
      infoSharingManager: this.infoSharingManager,
    });
    this.overrideControlEngine = new OverrideControlEngine({
      app: this,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
      communicationProtocol: this.communicationProtocol,
    });
    this.atlasEngine = new AtlasEngine({
      locationEngine: this.missionAwarenessManager.locationEngine,
      missionEngine: this.missionInfoEngine,
      overrideEngine: this.overrideControlEngine,
      infoSharingManager: this.infoSharingManager,
      communicationProtocol: this.communicationProtocol,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
      storageService: this.storageService,
    });
    this._builtinAgentsHandle = null;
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

      // 6. Initialize Network Status Manager & PWA Service (single deduplicated registration)
      this.networkService.init();
      this.eventManager.on(SYSTEM_EVENTS.NETWORK_STATUS_CHANGED, () => {
        void this.refreshIntelligenceDiagnostics({ silent: true });
      });
      await this.pwaService.init();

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
      networkServiceMeta,
      pwaServiceMeta,
      aiProviderMeta,
      localEngineMeta,
      pipelineMeta,
      dataAnalysisEngineMeta,
      statAnalyzerMeta,
      patternAnalyzerMeta,
      infoProcessorMeta,
      objectDetectorMeta,
      objectClassifierMeta,
      recognitionManagerMeta,
      realtimeEngineMeta,
      widgetManagerMeta,
      notificationCenterMeta,
      informationTimelineMeta,
      environmentalScannerMeta,
      sceneAnalysisMeta,
      objectAwarenessMeta,
      changeDetectionMeta,
      anomalyDetectionMeta,
      tacticalAnalysisMeta,
      intelligenceFusionMeta,
      dataCorrelationMeta,
      priorityEngineMeta,
      decisionSupportMeta,
      reportGeneratorMeta,
      visualPerceptionMeta,
      digitalOverlayManagerMeta,
      objectTrackingMeta,
      objectSelectionMeta,
      arInterfaceEngineMeta,
      visualFeedbackMeta,
      visualDiagnosticsMeta,
      visionSessionMeta,
      commProtocolMeta,
      agentRegistryMeta,
      messageEngineMeta,
      commLogMeta,
      builtinAdaptersMeta,
      remoteCommManagerMeta,
      qrCodecMeta,
      remoteRegistryMeta,
      devicePairingMeta,
      remoteConnMeta,
      infoSharingMeta,
      infoPackageMeta,
      sharingHistoryMeta,
      infoSyncMeta,
      browserNotifMeta,
      notificationEngineMeta,
      missionUpdateMeta,
      missionSchemaMeta,
      missionInfoEngineMeta,
      objectiveSchemaMeta,
      objectiveEngineMeta,
      tacticalInfoSchemaMeta,
      tacticalInfoEngineMeta,
      locationEngineMeta,
      agentIdEngineMeta,
      situationAssessmentMeta,
      missionAwarenessMeta,
      overrideCatalogMeta,
      overrideDiagnosticsMeta,
      overrideEngineMeta,
      atlasSchemaMeta,
      atlasMapRendererMeta,
      atlasGeocoderMeta,
      atlasEngineMeta,
      categoryFilterMeta,
      trackingIdMeta,
      detectionAssocMeta,
      trackingHistoryMeta,
      visualProcessingMeta,
      imageEnhancerMeta,
      colorFilterMeta,
      edgeDetectorMeta,
      visualClarityMeta,
      detectionOverlayMeta,
      overlayCoordsMeta,
      infoLabelRendererMeta,
      overlayEngineMeta,
      movementVisualizerMeta,
      arElementsRendererMeta,
      intelligenceViewMeta,
      dataAnalysisViewMeta,
      recognitionViewMeta,
      infoPanelMeta,
      dynamicHudMeta,
      intelDashboardViewMeta,
      environmentMapMeta,
      environmentViewMeta,
      tacticalViewMeta,
      imageComparisonMeta,
      perceptionViewMeta,
      visualIndicatorsMeta,
      floatingPanelsMeta,
      overlayViewMeta,
      trackingViewMeta,
      selectionViewMeta,
      arViewMeta,
      visionDashboardViewMeta,
      communicationViewMeta,
      remoteCommViewMeta,
      infoSharingViewMeta,
      notificationMissionViewMeta,
      missionsViewMeta,
      objectivesViewMeta,
      tacticalInfoViewMeta,
      missionAwarenessViewMeta,
      overrideViewMeta,
      atlasViewMeta,
      visualizationsMeta,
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

      await this.dataAnalysisEngine.init();
      await this.visualRecognitionManager.init();
      this.widgetManager.init();
      await this.notificationCenter.init();
      await this.informationTimeline.init();
      await this.environmentalScanner.init();
      await this.tacticalAnalysisEngine.init();
      this.visualPerceptionManager.init();
      this.digitalOverlayManager.init();
      await this.objectTrackingEngine.init();
      await this.objectSelectionEngine.init();
      this.arInterfaceEngine.init();
      this.visualFeedbackEngine.init();
      this.visionSessionManager.init();
      await this.communicationProtocol.init();
      this._builtinAgentsHandle = registerBuiltinAgents(this.communicationProtocol, this);
      this.notificationEngine.attachCommunicationProtocol(this.communicationProtocol);
      await this.remoteCommManager.init();
      await this.infoSharingManager.init();
      await this.missionUpdateManager.init();
      await this.objectiveTrackingEngine.init();
      await this.tacticalInfoEngine.init();
      await this.missionAwarenessManager.init();
      await this.overrideControlEngine.init();
      await this.atlasEngine.init();
      this.realtimeDataEngine.init();

      this.stateManager.updateSlice('system', {
        visionEngineStatus: SERVICE_STATUS.READY,
      });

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
    const analysisManagedTypes = new Set(Object.values(ANALYSIS_TYPES));
    const saveTask = async (envelope) => {
      if (!envelope || !this.stateManager.getSlice('settings').privacy.diagnosticLogging) return;
      // Avoid duplicate persistence: DataAnalysisEngine persists its own richer analysis records
      if (analysisManagedTypes.has(envelope.taskType)) return;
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
      dataAnalysisEngine: this.dataAnalysisEngine,
      recognitionManager: this.visualRecognitionManager,
      realtimeDataEngine: this.realtimeDataEngine,
      widgetManager: this.widgetManager,
      notificationCenter: this.notificationCenter,
      informationTimeline: this.informationTimeline,
      environmentalScanner: this.environmentalScanner,
      tacticalAnalysisEngine: this.tacticalAnalysisEngine,
      perceptionManager: this.visualPerceptionManager,
      overlayManager: this.digitalOverlayManager,
      trackingEngine: this.objectTrackingEngine,
      selectionEngine: this.objectSelectionEngine,
      arEngine: this.arInterfaceEngine,
      visionSessionManager: this.visionSessionManager,
      visualFeedbackEngine: this.visualFeedbackEngine,
      visualDiagnosticsEngine: this.visualDiagnosticsEngine,
      communicationProtocol: this.communicationProtocol,
      remoteCommManager: this.remoteCommManager,
      infoSharingManager: this.infoSharingManager,
      missionUpdateManager: this.missionUpdateManager,
      objectiveTrackingEngine: this.objectiveTrackingEngine,
      tacticalInfoEngine: this.tacticalInfoEngine,
      missionAwarenessManager: this.missionAwarenessManager,
      overrideControlEngine: this.overrideControlEngine,
      atlasEngine: this.atlasEngine,
      pwaService: this.pwaService,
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

    // Handle clickable QR deep-links (#pair=... and #share=...) opened from Android/Desktop scanners
    this._handleUrlHashDeepLink();
    if (typeof window !== 'undefined') {
      window.addEventListener('hashchange', () => this._handleUrlHashDeepLink());
    }
  }

  _handleUrlHashDeepLink() {
    if (typeof window === 'undefined' || !window.location) return;
    const hash = String(window.location.hash || '');
    if (!hash) return;

    if (hash.startsWith('#pair=')) {
      const res = this.remoteCommManager.submitQrPairing(window.location.href);
      this.uiManager?.navigationManager?.navigate(APP_MODES.COMMUNICATION);
      this.statusManager?.showToast(
        res.ok
          ? `QR Pairing detected (${res.confirmation.displayName}). Confirm trust in Communication.`
          : `QR Pairing invalid: ${res.error}`,
        res.ok ? 'cyan' : 'error'
      );
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch {
        // Non-fatal
      }
    } else if (hash.startsWith('#share=')) {
      const res = this.infoSharingManager.stageQrImport(window.location.href);
      this.uiManager?.navigationManager?.navigate(APP_MODES.COMMUNICATION);
      this.statusManager?.showToast(
        res.ok
          ? `Shared package detected (${res.preview.package.packageName}). Review & confirm import.`
          : `QR Share invalid: ${res.error}`,
        res.ok ? 'cyan' : 'error'
      );
      try {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      } catch {
        // Non-fatal
      }
    }
  }

  async _inspectPermissions() {
    try {
      const snapshot = await this.permissionService.queryAll();
      this.stateManager.updateSlice('permissions', snapshot);
    } catch (error) {
      this.systemManager.reportError('PermissionService.queryAll', error);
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
  }
}
