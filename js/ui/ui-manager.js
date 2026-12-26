/**
 * ARCANIS — The Arcane Vision Engine
 * Master UI Orchestrator (Phase 01 — Milestone 02)
 *
 * Coordinates Navigation, Dashboard, Activity Panel, Settings, Modals, and
 * Status Toasts via StateManager and EventManager without tight coupling.
 */

import { APP_CONFIG, APP_MODES, SYSTEM_EVENTS } from '../utils/constants.js';
import { NavigationManager } from './navigation-manager.js';
import { DashboardView } from './dashboard-view.js';
import { ModalManager } from './modal-manager.js';
import { SettingsManager } from './settings.js';
import { CameraControls } from '../camera/camera-controls.js';
import { IntelligenceView } from './intelligence-view.js';
import { DataAnalysisView } from './data-analysis-view.js';
import { RecognitionView } from './recognition-view.js';
import { DynamicHUD } from './dynamic-hud.js';
import { IntelligenceDashboardView } from './intelligence-dashboard-view.js';
import { EnvironmentalDashboardView } from './environment-view.js';
import { TacticalIntelligenceView } from './tactical-view.js';
import { VisualPerceptionView } from './perception-view.js';
import { DigitalOverlayView } from './overlay-view.js';
import { VisualTrackingView } from './tracking-view.js';
import { VisualSelectionView } from './selection-view.js';
import { ARInterfaceView } from './ar-view.js';
import { VisionDashboardView } from './vision-dashboard-view.js';
import { CommunicationView } from './communication-view.js';
import { RemoteCommunicationView } from './remote-comm-view.js';
import { InformationSharingView } from './info-sharing-view.js';
import { NotificationMissionView } from './notification-mission-view.js';
import { MissionsView } from './missions-view.js';
import { ObjectivesView } from './objectives-view.js';
import { TacticalInfoView } from './tactical-info-view.js';
import { MissionAwarenessView } from './mission-awareness-view.js';
import { OverrideView } from './override-view.js';
import { AtlasView } from './atlas-view.js';

export class UIManager {
  /**
   * @param {{
   *   appState: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   systemManager: import('../core/system-manager.js').SystemManager,
   *   storageService: import('../services/storage-service.js').StorageService,
   *   activityManager: import('./activity-manager.js').ActivityManager,
   * }} deps
   */
  constructor({
    appState,
    eventManager,
    systemManager,
    storageService,
    activityManager,
    cameraManager,
    providerManager,
    processingPipeline,
    dataAnalysisEngine,
    recognitionManager,
    realtimeDataEngine,
    widgetManager,
    notificationCenter,
    informationTimeline,
    environmentalScanner,
    tacticalAnalysisEngine,
    perceptionManager,
    overlayManager,
    trackingEngine,
    selectionEngine,
    arEngine,
    visionSessionManager,
    visualFeedbackEngine,
    visualDiagnosticsEngine,
    communicationProtocol,
    remoteCommManager,
    infoSharingManager,
    missionUpdateManager,
    objectiveTrackingEngine,
    tacticalInfoEngine,
    missionAwarenessManager,
    overrideControlEngine,
    atlasEngine,
    pwaService,
    onRefreshDiagnostics,
  }) {
    this.appState = appState;
    this.eventManager = eventManager;
    this.systemManager = systemManager;
    this.storageService = storageService;
    this.activityManager = activityManager;
    this.cameraManager = cameraManager;
    this.pwaService = pwaService;

    this.rootEl = null;
    this.modalManager = new ModalManager();
    this.cameraControls = new CameraControls({
      cameraManager: this.cameraManager,
      stateManager: this.appState,
    });
    this.navigationManager = new NavigationManager({
      stateManager: this.appState,
      eventManager: this.eventManager,
    });
    this.intelligenceView = new IntelligenceView({
      stateManager: this.appState,
      eventManager: this.eventManager,
      providerManager,
      processingPipeline,
      onRefreshDiagnostics,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
    });
    this.dataAnalysisView = new DataAnalysisView({
      dataAnalysisEngine,
      stateManager: this.appState,
      eventManager: this.eventManager,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.recognitionView = new RecognitionView({
      recognitionManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
      onSendToDataAnalysis: (metadataJson) => {
        if (this.dataAnalysisView.elements.inputTextarea) {
          this.dataAnalysisView.elements.inputTextarea.value = metadataJson;
          this.dataAnalysisView._validateLiveInput();
        }
        this.navigationManager.navigate(APP_MODES.INTELLIGENCE);
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: 'Visual recognition metadata loaded into Data Analysis.',
          variant: 'cyan',
        });
      },
    });
    this.dynamicHud = new DynamicHUD({
      stateManager: this.appState,
      eventManager: this.eventManager,
      storageService: this.storageService,
      onOpenNotifications: () => {
        this.navigationManager.navigate(APP_MODES.COMMUNICATION);
        this.notificationMissionView.focusNotificationCenter();
      },
    });
    this.intelligenceDashboardView = new IntelligenceDashboardView({
      stateManager: this.appState,
      eventManager: this.eventManager,
      realtimeEngine: realtimeDataEngine,
      widgetManager,
      notificationCenter,
      informationTimeline,
      dynamicHud: this.dynamicHud,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.environmentView = new EnvironmentalDashboardView({
      environmentalScanner,
      stateManager: this.appState,
      eventManager: this.eventManager,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.tacticalView = new TacticalIntelligenceView({
      tacticalEngine: tacticalAnalysisEngine,
      stateManager: this.appState,
      eventManager: this.eventManager,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.perceptionView = new VisualPerceptionView({
      perceptionManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
    });
    this.overlayView = new DigitalOverlayView({
      overlayManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
    });
    this.trackingView = new VisualTrackingView({
      trackingEngine,
      stateManager: this.appState,
      eventManager: this.eventManager,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.selectionView = new VisualSelectionView({
      selectionEngine,
      stateManager: this.appState,
      eventManager: this.eventManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.arView = new ARInterfaceView({
      arEngine,
      stateManager: this.appState,
    });
    this.visionDashboardView = new VisionDashboardView({
      sessionManager: visionSessionManager,
      feedbackEngine: visualFeedbackEngine,
      diagnosticsEngine: visualDiagnosticsEngine,
      stateManager: this.appState,
    });
    this.communicationView = new CommunicationView({
      protocol: communicationProtocol,
      stateManager: this.appState,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.remoteCommView = new RemoteCommunicationView({
      remoteManager: remoteCommManager,
      stateManager: this.appState,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.infoSharingView = new InformationSharingView({
      sharingManager: infoSharingManager,
      stateManager: this.appState,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.notificationMissionView = new NotificationMissionView({
      notificationEngine: notificationCenter,
      missionManager: missionUpdateManager,
      stateManager: this.appState,
      modalManager: this.modalManager,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.missionsView = new MissionsView({
      missionEngine: missionUpdateManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
      storageService: this.storageService,
      infoSharingManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onSelectObjective: (objId) => {
        objectiveTrackingEngine?.selectObjective(objId);
        this.objectivesView?.focusObjectiveInspector();
      },
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.objectivesView = new ObjectivesView({
      objectiveEngine: objectiveTrackingEngine,
      missionEngine: missionUpdateManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
      storageService: this.storageService,
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.tacticalInfoView = new TacticalInfoView({
      tacticalEngine: tacticalInfoEngine,
      missionEngine: missionUpdateManager,
      objectiveEngine: objectiveTrackingEngine,
      stateManager: this.appState,
      eventManager: this.eventManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onFocusObjective: (id) => {
        objectiveTrackingEngine?.selectObjective(id);
        this.objectivesView?.focusObjectiveInspector();
      },
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.missionAwarenessView = new MissionAwarenessView({
      awarenessManager: missionAwarenessManager,
      missionEngine: missionUpdateManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.overrideView = new OverrideView({
      overrideEngine: overrideControlEngine,
      stateManager: this.appState,
      eventManager: this.eventManager,
      modalManager: this.modalManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.atlasView = new AtlasView({
      atlasEngine,
      missionEngine: missionUpdateManager,
      stateManager: this.appState,
      eventManager: this.eventManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
    });
    this.dashboardView = new DashboardView({
      stateManager: this.appState,
      eventManager: this.eventManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onOpenDiagnostics: () => this.openDiagnosticsModal(),
      onInstallPwa: () => {
        if (this.pwaService) void this.pwaService.promptInstall();
      },
      onUpdatePwa: () => this.handlePwaUpdateRequest(),
      onShowInstallGuide: () => this.openInstallGuideModal(),
    });
    this.settingsManager = new SettingsManager({
      stateManager: this.appState,
      eventManager: this.eventManager,
      storageService: this.storageService,
      providerManager,
      onRefreshDiagnostics,
      onOpenDiagnostics: () => this.openDiagnosticsModal(),
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
      onFullResetComplete: () => {
        this.activityManager.clear();
      },
    });
  }

  /**
   * Restore persisted UI preferences and mount all Milestone 02 HUD controllers.
   */
  init() {
    this.settingsManager.loadPersistedSettings();

    if (typeof document === 'undefined') return;

    this.rootEl = document.getElementById('arcanis-app');
    this.modalManager.init();
    this.navigationManager.init();
    this.dynamicHud.init();
    this.dashboardView.init();
    this.intelligenceDashboardView.init();
    this.tacticalView.init();
    this.environmentView.init();
    this.intelligenceView.init();
    this.dataAnalysisView.init();
    this.cameraControls.init();
    this.perceptionView.init();
    this.overlayView.init();
    this.trackingView.init();
    this.selectionView.init();
    this.arView.init();
    this.visionDashboardView.init();
    this.communicationView.init();
    this.remoteCommView.init();
    this.infoSharingView.init();
    this.notificationMissionView.init();
    this.missionsView.init();
    this.objectivesView.init();
    this.tacticalInfoView.init();
    this.missionAwarenessView.init();
    this.overrideView.init();
    this.atlasView.init();
    this.recognitionView.init();
    this.settingsManager.init();
    this.activityManager.mount();

    this.render(this.appState.getState());
    this.eventManager.emit(SYSTEM_EVENTS.UI_LOADED, { version: APP_CONFIG.VERSION });
  }

  /**
   * Synchronize all UI views cleanly with centralized state.
   * @param {object} state
   */
  render(state) {
    if (this.rootEl) {
      this.rootEl.dataset.mode = state.mode.current;
      this.rootEl.dataset.profile = state.performance.profileId;
      this.rootEl.dataset.readiness = state.system.readiness;
      this.rootEl.dataset.reducedMotion = String(Boolean(state.settings.reducedMotion));
    }

    this.navigationManager.render(state);
    this.dynamicHud.render(state);
    this.dashboardView.render(state);
    this.intelligenceDashboardView.render(state);
    this.tacticalView.render(state);
    this.environmentView.render(state);
    this.intelligenceView.render(state);
    this.dataAnalysisView.render(state);
    this.cameraControls.render(state);
    this.perceptionView.render(state);
    this.overlayView.render(state);
    this.trackingView.render(state);
    this.selectionView.render(state);
    this.arView.render(state);
    this.visionDashboardView.render(state);
    this.communicationView.render(state);
    this.remoteCommView.render(state);
    this.infoSharingView.render(state);
    this.notificationMissionView.render(state);
    this.missionsView.render(state);
    this.objectivesView.render(state);
    this.tacticalInfoView.render(state);
    this.missionAwarenessView.render(state);
    this.overrideView.render(state);
    this.atlasView.render(state);
    this.recognitionView.render(state);
    this.settingsManager.render(state);
    this.activityManager.render(state);
  }

  /**
   * Release UI subscriptions cleanly to prevent memory leaks.
   */
  destroy() {
    this.dynamicHud.destroy();
    this.intelligenceDashboardView.destroy();
    this.tacticalView.destroy();
    this.environmentView.destroy();
    this.perceptionView.destroy();
    this.overlayView.destroy();
    this.trackingView.destroy();
    this.selectionView.destroy();
    this.arView.destroy();
    this.visionDashboardView.destroy();
    this.communicationView.destroy();
    this.remoteCommView.destroy();
    this.infoSharingView.destroy();
    this.notificationMissionView.destroy();
    this.missionsView.destroy();
    this.objectivesView.destroy();
    this.tacticalInfoView.destroy();
    this.missionAwarenessView.destroy();
    this.overrideView.destroy();
    this.atlasView.destroy();
  }

  /**
   * Open the real-time System Diagnostics & Module Readiness modal.
   */
  openDiagnosticsModal() {
    const state = this.appState.getState();
    const caps = state.system.capabilities || {};
    const summary = this.systemManager.getModuleSummary();

    const container = document.createElement('div');

    const intro = document.createElement('p');
    intro.textContent = 'Live diagnostic snapshot reported by SystemManager. Unimplemented hardware/AI services are accurately flagged as unloaded.';
    container.appendChild(intro);

    const dl = document.createElement('dl');
    dl.className = 'diag-list';

    const rows = [
      ['Version', `v${state.app.version} (${state.app.milestone})`],
      ['System Status', state.system.online ? state.system.statusLabel : 'OFFLINE'],
      ['Modules Tracked', `${summary.active} Active · ${summary.staged} Staged`],
      ['Camera API / State', `${caps.cameraApi ? 'Supported' : 'Unavailable'} · ${state.camera.displayStatus}`],
      ['WebAssembly / Canvas 2D', `${caps.webAssembly ? 'Yes' : 'No'} · ${caps.canvas2d ? 'Yes' : 'No'}`],
      ['Storage Layer', `${state.system.storageMode}${state.system.indexedDbReady ? ' + IndexedDB' : ''}`],
      ['Free AI Policy', 'STRICT FREE ONLY · No Paid APIs'],
      ['PWA Worker', state.serviceWorker.status],
    ];

    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.className = 'diag-row';
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      row.append(dt, dd);
      dl.appendChild(row);
    }

    container.appendChild(dl);

    this.modalManager.open({
      title: 'ARCANIS System Diagnostics',
      content: container,
      actions: [
        { label: 'Close', variant: 'primary' },
      ],
    });
  }

  /**
   * Safely apply a waiting Service Worker update. Warns if camera is active.
   */
  handlePwaUpdateRequest() {
    if (!this.pwaService) return;

    if (this.cameraManager && this.cameraManager.isActive()) {
      this.openConfirmationModal({
        title: 'Active Camera Stream Detected',
        message:
          'Updating ARCANIS will stop your active camera stream and reload the application. Your saved settings and IndexedDB data will be preserved.',
        confirmLabel: 'Stop Camera & Update',
        onConfirm: () => {
          this.cameraManager.stop('update');
          this.pwaService.applyUpdate();
        },
      });
      return;
    }

    this.pwaService.applyUpdate();
  }

  /**
   * Display browser-specific manual PWA installation instructions.
   */
  openInstallGuideModal() {
    const steps = this.pwaService ? this.pwaService.getManualInstallGuide() : [];
    const container = document.createElement('div');

    const intro = document.createElement('p');
    intro.textContent =
      'If your browser does not display an automatic install prompt, you can install ARCANIS manually using your browser menu:';
    container.appendChild(intro);

    const list = document.createElement('ul');
    list.className = 'placeholder-list';
    for (const step of steps) {
      const li = document.createElement('li');
      li.textContent = step;
      list.appendChild(li);
    }
    container.appendChild(list);

    this.modalManager.open({
      title: 'Install ARCANIS (PWA)',
      content: container,
      actions: [{ label: 'Got It', variant: 'primary' }],
    });
  }

  /**
   * Open a reusable destructive/settings confirmation modal.
   * @param {{ title: string, message: string, confirmLabel: string, onConfirm: () => Promise<void> | void }} config
   */
  openConfirmationModal({ title, message, confirmLabel, onConfirm }) {
    this.modalManager.open({
      title,
      content: message,
      actions: [
        { label: 'Cancel', variant: 'ghost' },
        {
          label: confirmLabel || 'Confirm',
          variant: 'primary',
          onClick: () => {
            if (typeof onConfirm === 'function') {
              void onConfirm();
            }
          },
        },
      ],
    });
  }
}
