/**
 * ARCANIS — Desktop Intelligence Dashboard Controller (Phase 01 — Milestone 02)
 *
 * Manages the 7-section Desktop Workspace:
 *   1. Overview  2. Live Cameras  3. Detection  4. Analytics
 *   5. Devices   6. History       7. Settings
 *
 * Zero fabricated detections, zero simulated smartphone feeds, zero innerHTML.
 */

import {
  APP_INFO,
  CAMERA_STATES,
  DEFAULT_CONFIG,
  DESKTOP_NAV_ITEMS,
  EVENTS,
  MODEL_STATES,
  MODULE_STATUS,
  PRIVACY_RULES,
  TECHNICAL_LIMITATIONS,
} from '../utils/constants.js';
import { AnalyticsPanelController } from './analytics-panel.js';
import { DevicesPanelController } from './devices-panel.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'desktop-dashboard',
  name: 'Core Interface & Desktop Dashboard',
  domain: 'dashboard',
  phase: 'Phase 01',
  milestone: 'P01-M02',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: '7-section Desktop control center with sidebar navigation, live dual-camera workspace, notifications, and storage settings.',
  dependencies: ['core-app', 'camera-manager', 'storage-engine'],
});

function pillClass(status) {
  const s = String(status || '');
  if (s === 'READY' || s === MODULE_STATUS.READY || s === CAMERA_STATES.ACTIVE || s === 'ONLINE') return 'pill--ok';
  if (s === MODULE_STATUS.ERROR || s === 'ERROR' || s === CAMERA_STATES.PERMISSION_DENIED || s === CAMERA_STATES.CAMERA_ERROR) {
    return 'pill--alert';
  }
  if (s === MODULE_STATUS.INITIALIZING || s === CAMERA_STATES.INITIALIZING || s === 'OFFLINE' || s === CAMERA_STATES.CAMERA_BUSY) {
    return 'pill--warn';
  }
  return 'pill--muted';
}

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toTimeString().slice(0, 8);
}

function fmtBytes(bytes) {
  if (!Number.isFinite(bytes)) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class DesktopDashboard {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   configManager: import('../core/config.js').ConfigManager,
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   storageManager: import('../storage/storage-manager.js').StorageManager,
   *   pwaManager: import('../platform/pwa-manager.js').PWAManager,
   *   moduleRegistry: import('../core/module-registry.js').ModuleRegistry,
   *   modal: import('./modal-dialog.js').ModalDialog,
   *   onRefreshDiagnostics?: () => Promise<void> | void,
   * }} deps
   */
  constructor({
    stateStore,
    eventBus,
    configManager,
    cameraManager,
    storageManager,
    pwaManager,
    modelManager = null,
    detectionEngine = null,
    faceDetectionEngine = null,
    faceAnalytics = null,
    trackingEngine = null,
    analyticsEngine = null,
    deviceRegistry = null,
    peerTransport = null,
    syncManager = null,
    geminiAssistant = null,
    moduleRegistry,
    modal,
    onRefreshDiagnostics = null,
  }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.configManager = configManager;
    this.cameraManager = cameraManager;
    this.storageManager = storageManager;
    this.pwaManager = pwaManager;
    this.modelManager = modelManager;
    this.detectionEngine = detectionEngine;
    this.faceDetectionEngine = faceDetectionEngine;
    this.faceAnalytics = faceAnalytics;
    this.trackingEngine = trackingEngine;
    this.analyticsEngine = analyticsEngine;
    this.moduleRegistry = moduleRegistry;
    this.modal = modal;
    this.onRefreshDiagnostics = onRefreshDiagnostics;
    this.analyticsPanel = new AnalyticsPanelController({
      analyticsEngine,
      configManager,
      stateStore,
      modal,
    });
    this.devicesPanel = new DevicesPanelController({
      deviceRegistry,
      peerTransport,
      syncManager,
      geminiAssistant,
      modal,
    });

    this.el = {};
    this._mounted = false;
    this._notifOpen = false;
    this._faceFilters = { sessionId: 'all', deviceId: 'all', cameraSource: 'all' };
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      shell: $('desktop-shell'),
      sidebarNav: $('desk-sidebar-nav'),
      topViewTitle: $('desk-top-view-title'),
      topStatusPill: $('desk-top-status'),
      topCamLed: $('desk-top-cam-led'),
      topNetPill: $('desk-top-net'),
      topInstallBtn: $('desk-btn-install-pwa'),
      topNotifBtn: $('desk-btn-notifs'),
      topNotifCount: $('desk-notif-count'),
      notifDrawer: $('desk-notif-drawer'),
      notifList: $('desk-notif-list'),
      notifEmpty: $('desk-notif-empty'),
      btnClearNotifs: $('desk-btn-clear-notifs'),

      // Overview metrics
      ovSystemStatus: $('desk-ov-system-status'),
      ovDesktopCam: $('desk-ov-desktop-cam'),
      ovPhoneStatus: $('desk-ov-phone-status'),
      ovPerfInfo: $('desk-ov-perf-info'),
      ovStorageStatus: $('desk-ov-storage-status'),
      ovModulesCount: $('desk-ov-modules-count'),
      ovDetActive: $('desk-ov-det-active'),
      ovDetPeople: $('desk-ov-det-people'),
      ovDetAnimals: $('desk-ov-det-animals'),
      ovDetPerf: $('desk-ov-det-perf'),
      ovDetEmpty: $('desk-ov-det-empty'),
      ovActivityList: $('desk-ov-activity-list'),
      ovActivityEmpty: $('desk-ov-activity-empty'),
      btnQuickOpenCam: $('desk-btn-quick-cam'),
      btnRefreshDiag: $('desk-btn-refresh-diag'),

      // Live Cameras — Desktop Card
      camContainer: $('desk-cam-stage'),
      camVideo: $('desk-cam-video'),
      camOverlay: $('desk-cam-overlay'),
      camEmpty: $('desk-cam-empty'),
      camLiveBadge: $('desk-cam-live-badge'),
      camModelPill: $('desk-cam-model-pill'),
      camStatus: $('desk-cam-status'),
      camSource: $('desk-cam-source'),
      camResolution: $('desk-cam-resolution'),
      camFps: $('desk-cam-fps'),
      camErrorBox: $('desk-cam-error'),
      camBtnStart: $('desk-cam-btn-start'),
      camBtnStop: $('desk-cam-btn-stop'),
      camBtnSwitch: $('desk-cam-btn-switch'),
      camBtnFull: $('desk-cam-btn-full'),
      camBtnDetectStart: $('desk-cam-btn-detect-start'),
      camBtnDetectStop: $('desk-cam-btn-detect-stop'),
      camBtnFaceStart: $('desk-cam-btn-face-start'),
      camBtnFaceStop: $('desk-cam-btn-face-stop'),
      camSelectDevice: $('desk-cam-select-device'),
      camSelectRes: $('desk-cam-select-res'),

      // Phase 03 Dedicated Facial Features Dashboard
      faceModelStatus: $('desk-face-model-status'),
      faceBackend: $('desk-face-backend'),
      faceLandmarkStatus: $('desk-face-landmark-status'),
      faceError: $('desk-face-error'),
      faceBtnLoad: $('desk-face-btn-load'),
      faceBtnDispose: $('desk-face-btn-dispose'),
      faceBtnStart: $('desk-face-btn-start'),
      faceBtnStop: $('desk-face-btn-stop'),
      faceThreshold: $('desk-face-threshold'),
      faceThresholdVal: $('desk-face-threshold-val'),
      faceMax: $('desk-face-max'),
      faceOptBoxes: $('desk-face-opt-boxes'),
      faceOptLandmarks: $('desk-face-opt-landmarks'),
      faceOptConnectors: $('desk-face-opt-connectors'),
      faceOptOutline: $('desk-face-opt-outline'),
      faceOptRegions: $('desk-face-opt-regions'),
      faceOptCues: $('desk-face-opt-cues'),
      cueSmile: $('desk-cue-smile'),
      cueMouth: $('desk-cue-mouth'),
      cueEyes: $('desk-cue-eyes'),
      cueBrow: $('desk-cue-brow'),
      cueMove: $('desk-cue-move'),
      faceCount: $('desk-face-count'),
      faceMaxCount: $('desk-face-max-count'),
      faceTotalObs: $('desk-face-total-obs'),
      faceConfAvg: $('desk-face-conf-avg'),
      faceConfRange: $('desk-face-conf-range'),
      faceInfMs: $('desk-face-inf-ms'),
      faceFps: $('desk-face-fps'),
      faceLiveCues: $('desk-face-live-cues'),
      faceLiveCuesEmpty: $('desk-face-live-cues-empty'),
      faceTimeline: $('desk-face-timeline'),
      faceTimelineEmpty: $('desk-face-timeline-empty'),
      faceFilterSession: $('desk-face-filter-session'),
      faceFilterDevice: $('desk-face-filter-device'),
      faceFilterCamera: $('desk-face-filter-camera'),
      faceBtnClearHistory: $('desk-face-btn-clear-history'),
      faceSessionsList: $('desk-face-sessions-list'),
      faceSessionsEmpty: $('desk-face-sessions-empty'),
      faceRecordsList: $('desk-face-records-list'),
      faceRecordsEmpty: $('desk-face-records-empty'),

      // Phase 04 Tracking & Movement Analysis View
      trkStatus: $('desk-trk-status'),
      trkActive: $('desk-trk-active'),
      trkMoving: $('desk-trk-moving'),
      trkStationary: $('desk-trk-stationary'),
      trkLost: $('desk-trk-lost'),
      trkPredAvail: $('desk-trk-pred-avail'),
      trkPredUncertain: $('desk-trk-pred-uncertain'),
      trkExpired: $('desk-trk-expired'),
      trkSession: $('desk-trk-session'),
      trkOptEnabled: $('desk-trk-opt-enabled'),
      trkOptMovement: $('desk-trk-opt-movement'),
      trkOptPrediction: $('desk-trk-opt-prediction'),
      trkOptTrails: $('desk-trk-opt-trails'),
      trkOptPredLines: $('desk-trk-opt-pred-lines'),
      trkOptArrows: $('desk-trk-opt-arrows'),
      trkHorizon: $('desk-trk-horizon'),
      trkHorizonVal: $('desk-trk-horizon-val'),
      trkBtnClear: $('desk-trk-btn-clear'),
      trkDirections: $('desk-trk-directions'),
      trkDirectionsEmpty: $('desk-trk-directions-empty'),
      trkLiveList: $('desk-trk-live-list'),
      trkLiveEmpty: $('desk-trk-live-empty'),

      // Phase 02 Detection Control & Analytics View
      detModelStatus: $('desk-det-model-status'),
      detModelName: $('desk-det-model-name'),
      detBackend: $('desk-det-backend'),
      detAccel: $('desk-det-accel'),
      detError: $('desk-det-error'),
      detBtnLoad: $('desk-det-btn-load'),
      detBtnDispose: $('desk-det-btn-dispose'),
      detBtnStart: $('desk-det-btn-start'),
      detBtnStop: $('desk-det-btn-stop'),
      detProfile: $('desk-det-profile'),
      detThreshold: $('desk-det-threshold'),
      detThresholdVal: $('desk-det-threshold-val'),
      detCategory: $('desk-det-category'),
      detMax: $('desk-det-max'),
      ovlStyle: $('desk-ovl-style'),
      ovlIntensity: $('desk-ovl-intensity'),
      ovlIntensityVal: $('desk-ovl-intensity-val'),
      ovlBoxes: $('desk-ovl-boxes'),
      ovlLabels: $('desk-ovl-labels'),
      ovlConf: $('desk-ovl-conf'),
      ovlMarkers: $('desk-ovl-markers'),
      ovlBtnReset: $('desk-ovl-btn-reset'),
      cntTotal: $('desk-cnt-total'),
      cntPeople: $('desk-cnt-people'),
      cntMaxPeople: $('desk-cnt-max-people'),
      cntAnimals: $('desk-cnt-animals'),
      cntVehicles: $('desk-cnt-vehicles'),
      cntEveryday: $('desk-cnt-everyday'),
      cntObs: $('desk-cnt-obs'),
      cntInfMs: $('desk-cnt-inf-ms'),
      cntProcFps: $('desk-cnt-proc-fps'),
      detBreakdown: $('desk-det-breakdown'),
      detBreakdownEmpty: $('desk-det-breakdown-empty'),
      detEvents: $('desk-det-events'),
      detEventsEmpty: $('desk-det-events-empty'),

      // Live Cameras — Smartphone Card (honest disconnected state)
      phoneStatusBadge: $('desk-phone-status-badge'),
      phoneLastSync: $('desk-phone-last-sync'),
      phoneDeviceInfo: $('desk-phone-device-info'),

      // History & Storage
      histSessionCount: $('desk-hist-sessions-count'),
      histRecordCount: $('desk-hist-records-count'),
      histTrackingCount: $('desk-hist-tracking-count'),
      histQueueCount: $('desk-hist-queue-count'),
      histSessionsList: $('desk-hist-sessions-list'),
      histSessionsEmpty: $('desk-hist-sessions-empty'),

      // Settings & Storage Management
      setTheme: $('desk-set-theme'),
      setLayout: $('desk-set-layout'),
      setUiMode: $('desk-set-ui-mode'),
      setResolution: $('desk-set-resolution'),
      setMirrorFront: $('desk-set-mirror'),
      btnResetPrefs: $('desk-btn-reset-prefs'),

      stIdbStatus: $('desk-st-idb-status'),
      stDbVersion: $('desk-st-db-version'),
      stSessions: $('desk-st-sessions'),
      stRecords: $('desk-st-records'),
      stQuota: $('desk-st-quota'),
      stLastInit: $('desk-st-last-init'),
      stClearSelect: $('desk-st-clear-select'),
      stBtnClearStore: $('desk-st-btn-clear-store'),
      stBtnClearAll: $('desk-st-btn-clear-all'),

      // Diagnostics lists
      modulesList: $('desk-modules-list'),
      capsList: $('desk-caps-list'),
      privacyList: $('desk-privacy-list'),
      limitationsList: $('desk-limitations-list'),
      versionFooter: $('desk-version-footer'),
    };

    this._buildSidebarNav();
    this._renderStaticDocs();
    this._bindEvents();
    this.analyticsPanel.init();
    this.devicesPanel.init();
  }

  getVideoElement() {
    return this.el.camVideo || null;
  }

  getOverlayCanvas() {
    return this.el.camOverlay || null;
  }

  navigate(viewId) {
    const valid = DESKTOP_NAV_ITEMS.some((i) => i.id === viewId);
    if (!valid) return;
    this.stateStore.updateSlice('ui', { desktopView: viewId });
    this.eventBus.emit(EVENTS.NAV_CHANGED, { layout: 'desktop', view: viewId });
  }

  _buildSidebarNav() {
    if (!this.el.sidebarNav) return;
    this.el.sidebarNav.replaceChildren();
    for (const item of DESKTOP_NAV_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'nav-item';
      btn.dataset.deskNav = item.id;

      const icon = document.createElement('span');
      icon.className = 'nav-item__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = item.icon;

      const label = document.createElement('span');
      label.className = 'nav-item__label';
      label.textContent = item.label;

      btn.append(icon, label);

      if (!item.ready) {
        const tag = document.createElement('span');
        tag.className = 'nav-item__tag';
        tag.textContent = item.phase;
        btn.appendChild(tag);
      }

      btn.addEventListener('click', () => this.navigate(item.id));
      this.el.sidebarNav.appendChild(btn);
    }
  }

  _renderStaticDocs() {
    if (this.el.versionFooter) {
      this.el.versionFooter.textContent = `${APP_INFO.NAME} v${APP_INFO.VERSION} · ${APP_INFO.DEVELOPER}`;
    }
    if (this.el.privacyList) {
      this.el.privacyList.replaceChildren();
      for (const rule of PRIVACY_RULES) {
        const li = document.createElement('li');
        li.textContent = rule;
        this.el.privacyList.appendChild(li);
      }
    }
    if (this.el.limitationsList) {
      this.el.limitationsList.replaceChildren();
      for (const lim of TECHNICAL_LIMITATIONS) {
        const div = document.createElement('div');
        div.className = 'info-card';
        const h = document.createElement('strong');
        h.textContent = lim.title;
        const p = document.createElement('p');
        p.className = 'muted';
        p.textContent = lim.detail;
        div.append(h, p);
        this.el.limitationsList.appendChild(div);
      }
    }
  }

  _bindEvents() {
    this.el.btnQuickOpenCam?.addEventListener('click', () => this.navigate('cameras'));
    this.el.btnRefreshDiag?.addEventListener('click', () => {
      if (typeof this.onRefreshDiagnostics === 'function') void this.onRefreshDiagnostics();
    });

    this.el.topNotifBtn?.addEventListener('click', () => {
      this._notifOpen = !this._notifOpen;
      if (this.el.notifDrawer) this.el.notifDrawer.hidden = !this._notifOpen;
    });
    this.el.btnClearNotifs?.addEventListener('click', () => {
      this.stateStore.updateSlice('notifications', { items: [] });
    });

    this.el.topInstallBtn?.addEventListener('click', async () => {
      await this.pwaManager.promptInstall();
    });

    // Camera controls
    this.el.camBtnStart?.addEventListener('click', async () => {
      await this.cameraManager.startCamera({
        videoElement: this.el.camVideo,
        deviceId: this.el.camSelectDevice?.value || '',
        resolutionProfile: this.el.camSelectRes?.value || this.configManager.get('resolutionProfile'),
      });
    });
    this.el.camBtnStop?.addEventListener('click', () => {
      this.cameraManager.stopCamera('user');
    });
    this.el.camBtnSwitch?.addEventListener('click', async () => {
      await this.cameraManager.switchCamera();
    });
    this.el.camBtnFull?.addEventListener('click', async () => {
      await this.cameraManager.toggleFullscreen(this.el.camContainer);
    });
    this.el.camSelectDevice?.addEventListener('change', async (e) => {
      await this.cameraManager.selectCamera(e.target.value);
    });
    this.el.camSelectRes?.addEventListener('change', async (e) => {
      await this.cameraManager.setResolutionProfile(e.target.value);
    });

    // Phase 02 AI Model, Detection & Overlay Controls
    const startDet = async () => {
      await this.detectionEngine?.startDetection({ videoElement: this.el.camVideo });
    };
    const stopDet = () => {
      this.detectionEngine?.stopDetection('user');
    };
    this.el.camBtnDetectStart?.addEventListener('click', startDet);
    this.el.camBtnDetectStop?.addEventListener('click', stopDet);
    this.el.detBtnStart?.addEventListener('click', startDet);
    this.el.detBtnStop?.addEventListener('click', stopDet);
    this.el.detBtnLoad?.addEventListener('click', async () => {
      const dp = this.configManager.get('detectionPreferences');
      await this.modelManager?.loadActiveModel({
        scoreThreshold: dp?.confidenceThreshold,
        maxResults: dp?.maxDetections,
      });
    });
    this.el.detBtnDispose?.addEventListener('click', () => {
      this.detectionEngine?.stopDetection('model-disposed');
      this.modelManager?.disposeActiveModel();
    });
    this.el.detProfile?.addEventListener('change', (e) => {
      void this.detectionEngine?.applyProfile(e.target.value);
    });
    this.el.detThreshold?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.el.detThresholdVal) this.el.detThresholdVal.textContent = `${Math.round(val * 100)}%`;
      void this.detectionEngine?.updateOptions({ confidenceThreshold: val });
    });
    this.el.detCategory?.addEventListener('change', (e) => {
      void this.detectionEngine?.updateOptions({ categoryFilter: e.target.value });
    });
    this.el.detMax?.addEventListener('change', (e) => {
      void this.detectionEngine?.updateOptions({ maxDetections: Number(e.target.value) });
    });

    const updateOverlay = (patch) => this.configManager.update({ overlayPreferences: patch });
    this.el.ovlStyle?.addEventListener('change', (e) => updateOverlay({ style: e.target.value }));
    this.el.ovlIntensity?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.el.ovlIntensityVal) this.el.ovlIntensityVal.textContent = `${Math.round(val * 100)}%`;
      updateOverlay({ intensity: val });
    });
    this.el.ovlBoxes?.addEventListener('change', (e) => updateOverlay({ showBoxes: e.target.checked }));
    this.el.ovlLabels?.addEventListener('change', (e) => updateOverlay({ showLabels: e.target.checked }));
    this.el.ovlConf?.addEventListener('change', (e) => updateOverlay({ showConfidence: e.target.checked }));
    this.el.ovlMarkers?.addEventListener('change', (e) => updateOverlay({ showMarkers: e.target.checked }));
    this.el.ovlBtnReset?.addEventListener('click', () => {
      this.configManager.update({ overlayPreferences: { ...DEFAULT_CONFIG.overlayPreferences } });
    });

    // Phase 03 Facial Detection, Landmarks, Cue Toggles & History Filters
    const startFace = async () => {
      await this.faceDetectionEngine?.startDetection({ videoElement: this.el.camVideo });
    };
    const stopFace = () => {
      this.faceDetectionEngine?.stopDetection('user');
    };
    this.el.camBtnFaceStart?.addEventListener('click', startFace);
    this.el.camBtnFaceStop?.addEventListener('click', stopFace);
    this.el.faceBtnStart?.addEventListener('click', startFace);
    this.el.faceBtnStop?.addEventListener('click', stopFace);
    this.el.faceBtnLoad?.addEventListener('click', () => void this.faceDetectionEngine?.loadModel());
    this.el.faceBtnDispose?.addEventListener('click', () => this.faceDetectionEngine?.disposeModel());

    this.el.faceThreshold?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.el.faceThresholdVal) this.el.faceThresholdVal.textContent = `${Math.round(val * 100)}%`;
      void this.faceDetectionEngine?.updatePreferences({ confidenceThreshold: val });
    });
    this.el.faceMax?.addEventListener('change', (e) => {
      void this.faceDetectionEngine?.updatePreferences({ maxFaces: Number(e.target.value) });
    });

    const updateFaceVis = (patch) => void this.faceDetectionEngine?.updatePreferences(patch);
    this.el.faceOptBoxes?.addEventListener('change', (e) => updateFaceVis({ showFaceBoxes: e.target.checked }));
    this.el.faceOptLandmarks?.addEventListener('change', (e) => updateFaceVis({ showLandmarks: e.target.checked }));
    this.el.faceOptConnectors?.addEventListener('change', (e) => updateFaceVis({ showConnectors: e.target.checked }));
    this.el.faceOptOutline?.addEventListener('change', (e) => updateFaceVis({ showFaceOutline: e.target.checked }));
    this.el.faceOptRegions?.addEventListener('change', (e) => updateFaceVis({ showEyeMouthRegions: e.target.checked }));
    this.el.faceOptCues?.addEventListener('change', (e) => updateFaceVis({ showCueLabels: e.target.checked }));

    const updateCue = (key, val) => void this.faceDetectionEngine?.updatePreferences({ cues: { [key]: val } });
    this.el.cueSmile?.addEventListener('change', (e) => updateCue('smile', e.target.checked));
    this.el.cueMouth?.addEventListener('change', (e) => updateCue('mouthState', e.target.checked));
    this.el.cueEyes?.addEventListener('change', (e) => updateCue('eyeState', e.target.checked));
    this.el.cueBrow?.addEventListener('change', (e) => updateCue('eyebrowRaised', e.target.checked));
    this.el.cueMove?.addEventListener('change', (e) => updateCue('facialMovement', e.target.checked));

    this.el.faceFilterSession?.addEventListener('change', (e) => {
      this._faceFilters.sessionId = e.target.value || 'all';
      this.render(this.stateStore.getState());
    });
    this.el.faceFilterDevice?.addEventListener('change', (e) => {
      this._faceFilters.deviceId = e.target.value || 'all';
      this.render(this.stateStore.getState());
    });
    this.el.faceFilterCamera?.addEventListener('change', (e) => {
      this._faceFilters.cameraSource = e.target.value || 'all';
      this.render(this.stateStore.getState());
    });
    this.el.faceBtnClearHistory?.addEventListener('click', () => {
      this.modal.open({
        title: 'Clear Facial Detection History',
        message: 'Permanently delete all stored facial detection session summaries and metadata records from IndexedDB?',
        confirmLabel: 'Clear Facial History',
        danger: true,
        onConfirm: () => this.faceAnalytics?.clearHistory({ confirmed: true }),
      });
    });

    // Phase 04 Tracking, Movement & Prediction Controls
    const updateTrackPref = (patch) => this.trackingEngine?.updatePreferences(patch);
    this.el.trkOptEnabled?.addEventListener('change', (e) => updateTrackPref({ enabled: e.target.checked }));
    this.el.trkOptMovement?.addEventListener('change', (e) => updateTrackPref({ movementEnabled: e.target.checked }));
    this.el.trkOptPrediction?.addEventListener('change', (e) => updateTrackPref({ predictionEnabled: e.target.checked }));
    this.el.trkOptTrails?.addEventListener('change', (e) => updateTrackPref({ showTrails: e.target.checked }));
    this.el.trkOptPredLines?.addEventListener('change', (e) => updateTrackPref({ showPredictions: e.target.checked }));
    this.el.trkOptArrows?.addEventListener('change', (e) => updateTrackPref({ showDirectionArrows: e.target.checked }));
    this.el.trkHorizon?.addEventListener('input', (e) => {
      const val = Number(e.target.value);
      if (this.el.trkHorizonVal) this.el.trkHorizonVal.textContent = `${val.toFixed(1)}s`;
      updateTrackPref({ predictionHorizonSec: val });
    });
    this.el.trkBtnClear?.addEventListener('click', () => {
      this.trackingEngine?.clearSession({ reason: 'user' });
    });

    // Preferences
    this.el.setTheme?.addEventListener('change', (e) => this.configManager.update({ theme: e.target.value }));
    this.el.setLayout?.addEventListener('change', (e) => this.configManager.update({ dashboardLayout: e.target.value }));
    this.el.setUiMode?.addEventListener('change', (e) => this.configManager.update({ uiMode: e.target.value }));
    this.el.setResolution?.addEventListener('change', (e) => {
      void this.cameraManager.setResolutionProfile(e.target.value);
    });
    this.el.setMirrorFront?.addEventListener('change', (e) => {
      this.configManager.update({ mirrorFrontCamera: e.target.checked });
    });
    this.el.btnResetPrefs?.addEventListener('click', () => {
      this.modal.open({
        title: 'Reset Interface Preferences',
        message: 'Restore default theme, layout, and camera preferences stored in LocalStorage? IndexedDB records remain intact.',
        confirmLabel: 'Reset Preferences',
        onConfirm: () => this.configManager.reset(),
      });
    });

    // Storage Management (confirmed destructive actions)
    this.el.stBtnClearStore?.addEventListener('click', () => {
      const store = this.el.stClearSelect?.value;
      if (!store) return;
      this.modal.open({
        title: `Clear Store "${store}"`,
        message: `Permanently delete all records inside IndexedDB store "${store}"? This cannot be undone.`,
        confirmLabel: 'Clear Store',
        danger: true,
        onConfirm: () => this.storageManager.clearStore(store, { confirmed: true }),
      });
    });
    this.el.stBtnClearAll?.addEventListener('click', () => {
      this.modal.open({
        title: 'Clear All ARCANIS Local Data',
        message: 'Permanently delete all 9 IndexedDB stores and reset LocalStorage preferences?',
        confirmLabel: 'Delete All Data',
        danger: true,
        onConfirm: async () => {
          await this.storageManager.clearAllData({ confirmed: true, includePreferences: true });
          this.configManager.reset();
        },
      });
    });
  }

  render(state) {
    if (!this._mounted || !state) return;

    const activeView = state.ui.desktopView || 'overview';
    const navMeta = DESKTOP_NAV_ITEMS.find((i) => i.id === activeView) || DESKTOP_NAV_ITEMS[0];

    if (this.el.topViewTitle) this.el.topViewTitle.textContent = navMeta.label;
    if (this.el.topStatusPill) {
      this.el.topStatusPill.textContent = state.app.status;
      this.el.topStatusPill.className = `pill ${pillClass(state.app.status)}`;
    }
    if (this.el.topNetPill) {
      this.el.topNetPill.textContent = state.app.online ? 'ONLINE' : 'OFFLINE';
      this.el.topNetPill.className = `pill ${state.app.online ? 'pill--cyan' : 'pill--warn'}`;
    }
    if (this.el.topCamLed) {
      this.el.topCamLed.hidden = !state.camera.active;
    }
    if (this.el.topInstallBtn) {
      this.el.topInstallBtn.hidden = !state.pwa.installable || state.pwa.installed;
    }

    // Active sidebar & view visibility
    const navButtons = this.el.sidebarNav?.querySelectorAll('[data-desk-nav]') || [];
    for (const btn of navButtons) {
      const isAct = btn.dataset.deskNav === activeView;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-current', isAct ? 'page' : 'false');
    }
    const views = this.el.shell?.querySelectorAll('.desk-view[data-desk-view]') || [];
    for (const v of views) {
      v.hidden = v.dataset.deskView !== activeView;
    }

    // Notifications
    const notifs = state.notifications.items || [];
    if (this.el.topNotifCount) this.el.topNotifCount.textContent = String(notifs.length);
    if (this.el.notifList && this.el.notifEmpty) {
      this.el.notifList.replaceChildren();
      this.el.notifEmpty.hidden = notifs.length > 0;
      this.el.notifList.hidden = notifs.length === 0;
      for (const n of notifs.slice(0, 10)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `[${fmtTime(n.timestamp)}] ${n.title}: ${n.message}`;
        this.el.notifList.appendChild(li);
      }
    }

    // Overview Dashboard
    if (this.el.ovSystemStatus) {
      this.el.ovSystemStatus.textContent = `${state.app.status} · v${state.app.version} (${state.app.bootDurationMs}ms boot)`;
    }
    if (this.el.ovDesktopCam) {
      this.el.ovDesktopCam.textContent = state.camera.active
        ? `LIVE · ${state.camera.resolution.width}×${state.camera.resolution.height} @ ${state.camera.fps} FPS`
        : state.camera.status;
    }
    if (this.el.ovPhoneStatus) {
      this.el.ovPhoneStatus.textContent = `${state.camera.smartphoneRemote.status} (${state.sync?.pairedDevices || 0} paired)`;
    }
    if (this.el.ovPerfInfo) {
      this.el.ovPerfInfo.textContent = `${state.device.platform} · ${state.device.browser} · ${state.capabilities.supportedCount}/${state.capabilities.totalCount} APIs`;
    }
    if (this.el.ovStorageStatus) {
      this.el.ovStorageStatus.textContent = `${state.storage.indexedDbMode} (v${state.storage.databaseVersion})`;
    }
    if (this.el.ovModulesCount) {
      const m = state.modules.summary;
      this.el.ovModulesCount.textContent = `${m.ready} Ready · ${m.notInitialized} Planned`;
    }

    // Activity Log
    const entries = state.activity.entries || [];
    if (this.el.ovActivityList && this.el.ovActivityEmpty) {
      this.el.ovActivityList.replaceChildren();
      this.el.ovActivityEmpty.hidden = entries.length > 0;
      this.el.ovActivityList.hidden = entries.length === 0;
      for (const e of entries.slice(0, 12)) {
        const li = document.createElement('li');
        li.className = `activity-row activity-row--${e.level}`;
        li.textContent = `[${fmtTime(e.timestamp)}] [${e.source}] ${e.message}`;
        this.el.ovActivityList.appendChild(li);
      }
    }

    // Live Cameras — Desktop
    const cam = state.camera;
    if (this.el.camEmpty) {
      this.el.camEmpty.hidden = cam.active;
      this.el.camEmpty.style.display = cam.active ? 'none' : '';
    }
    if (this.el.camLiveBadge) {
      this.el.camLiveBadge.hidden = !cam.active;
      this.el.camLiveBadge.style.display = cam.active ? '' : 'none';
    }
    if (this.el.camVideo) {
      const shouldMirror = cam.facingMode === 'user' && state.config.mirrorFrontCamera;
      this.el.camVideo.classList.toggle('is-mirrored', shouldMirror);
    }
    if (this.el.camStatus) {
      this.el.camStatus.textContent = cam.status;
      this.el.camStatus.className = `pill ${pillClass(cam.status)}`;
    }
    if (this.el.camSource) this.el.camSource.textContent = cam.sourceLabel || 'Inactive';
    if (this.el.camResolution) {
      this.el.camResolution.textContent = cam.resolution.width
        ? `${cam.resolution.width} × ${cam.resolution.height} (${cam.resolutionProfile})`
        : '—';
    }
    if (this.el.camFps) this.el.camFps.textContent = cam.active ? `${cam.fps} FPS` : '—';
    if (this.el.camErrorBox) {
      this.el.camErrorBox.hidden = !cam.error;
      this.el.camErrorBox.textContent = cam.error || '';
    }
    if (this.el.camBtnStart) this.el.camBtnStart.disabled = cam.active || cam.status === CAMERA_STATES.INITIALIZING;
    if (this.el.camBtnStop) this.el.camBtnStop.disabled = !cam.active;
    if (this.el.camSelectRes && this.el.camSelectRes.value !== cam.resolutionProfile) {
      this.el.camSelectRes.value = cam.resolutionProfile;
    }

    // Enumerated camera list (only rebuild if changed)
    if (this.el.camSelectDevice) {
      const devs = cam.availableDevices || [];
      const sig = devs.map((d) => `${d.deviceId}:${d.label}`).join('|');
      if (this.el.camSelectDevice.dataset.sig !== sig) {
        this.el.camSelectDevice.dataset.sig = sig;
        this.el.camSelectDevice.replaceChildren();
        const def = document.createElement('option');
        def.value = '';
        def.textContent = devs.length ? 'Auto / Default Camera' : 'Default Camera (Grant permission to list)';
        this.el.camSelectDevice.appendChild(def);
        for (const d of devs) {
          const opt = document.createElement('option');
          opt.value = d.deviceId;
          opt.textContent = d.label;
          this.el.camSelectDevice.appendChild(opt);
        }
      }
      if (cam.deviceId && [...this.el.camSelectDevice.options].some((o) => o.value === cam.deviceId)) {
        this.el.camSelectDevice.value = cam.deviceId;
      }
    }

    // Smartphone Remote Card
    if (this.el.phoneStatusBadge) this.el.phoneStatusBadge.textContent = cam.smartphoneRemote.status.toUpperCase();
    if (this.el.phoneLastSync) this.el.phoneLastSync.textContent = cam.smartphoneRemote.lastSyncAt || 'Never';
    if (this.el.phoneDeviceInfo) this.el.phoneDeviceInfo.textContent = cam.smartphoneRemote.deviceName;

    // History & Storage counts
    const c = state.storage.counts || {};
    if (this.el.histSessionCount) this.el.histSessionCount.textContent = String(c.detection_sessions ?? 0);
    if (this.el.histRecordCount) this.el.histRecordCount.textContent = String(c.detection_records ?? 0);
    if (this.el.histTrackingCount) this.el.histTrackingCount.textContent = String(c.tracking_records ?? 0);
    if (this.el.histQueueCount) this.el.histQueueCount.textContent = String(c.synchronization_queue ?? 0);

    // Phase 02 Detection Live State, Counters, Breakdown & Saved Sessions
    const det = state.detection;
    const dp = state.config.detectionPreferences || DEFAULT_CONFIG.detectionPreferences;
    const ovp = state.config.overlayPreferences || DEFAULT_CONFIG.overlayPreferences;

    if (this.el.ovDetActive) this.el.ovDetActive.textContent = String(det.counters?.totalActive ?? 0);
    if (this.el.ovDetPeople) this.el.ovDetPeople.textContent = String(det.counters?.people ?? 0);
    if (this.el.ovDetAnimals) this.el.ovDetAnimals.textContent = String(det.counters?.animals ?? 0);
    if (this.el.ovDetPerf) {
      this.el.ovDetPerf.textContent = det.running
        ? `${det.analytics?.lastInferenceMs || 0}ms · ${det.analytics?.processingFps || 0} FPS (${det.backend})`
        : `${det.modelStatus} (${det.backend})`;
    }
    if (this.el.ovDetEmpty) {
      this.el.ovDetEmpty.hidden = Boolean(det.running || (det.analytics?.totalObservations || 0) > 0);
    }

    if (this.el.camModelPill) {
      this.el.camModelPill.textContent = det.running ? `DETECTING (${det.counters?.totalActive || 0})` : `AI: ${det.modelStatus}`;
      this.el.camModelPill.className = `pill ${det.running ? 'pill--ok' : det.modelStatus === MODEL_STATES.ERROR ? 'pill--alert' : 'pill--muted'}`;
    }
    if (this.el.camBtnDetectStart) this.el.camBtnDetectStart.disabled = !cam.active || det.running || det.modelStatus === MODEL_STATES.LOADING;
    if (this.el.camBtnDetectStop) this.el.camBtnDetectStop.disabled = !det.running;

    if (this.el.detModelStatus) {
      this.el.detModelStatus.textContent = det.modelStatus;
      this.el.detModelStatus.className = `pill ${
        det.modelStatus === MODEL_STATES.READY || det.modelStatus === MODEL_STATES.RUNNING
          ? 'pill--ok'
          : det.modelStatus === MODEL_STATES.ERROR
            ? 'pill--alert'
            : det.modelStatus === MODEL_STATES.LOADING
              ? 'pill--warn'
              : 'pill--muted'
      }`;
    }
    if (this.el.detModelName) this.el.detModelName.textContent = `${det.modelInfo?.name || '—'} · ${det.modelInfo?.license || ''}`;
    if (this.el.detBackend) this.el.detBackend.textContent = det.backend || 'None';
    if (this.el.detAccel) {
      const acc = det.accelerationSupport || {};
      this.el.detAccel.textContent = `WebGPU: ${acc.webgpu ? 'Yes' : 'No'} · WebGL: ${acc.webgl ? 'Yes' : 'No'} · WASM: ${acc.wasm ? 'Yes' : 'No'} · CPU: Yes`;
    }
    if (this.el.detError) {
      this.el.detError.hidden = !det.error;
      this.el.detError.textContent = det.error || '';
    }
    if (this.el.detBtnLoad) this.el.detBtnLoad.disabled = det.modelStatus === MODEL_STATES.LOADING || det.modelStatus === MODEL_STATES.READY || det.modelStatus === MODEL_STATES.RUNNING;
    if (this.el.detBtnDispose) this.el.detBtnDispose.disabled = det.modelStatus === MODEL_STATES.NOT_LOADED || det.modelStatus === MODEL_STATES.DISPOSED;
    if (this.el.detBtnStart) this.el.detBtnStart.disabled = !cam.active || det.running || det.modelStatus === MODEL_STATES.LOADING;
    if (this.el.detBtnStop) this.el.detBtnStop.disabled = !det.running;

    if (this.el.detProfile) this.el.detProfile.value = dp.profileId;
    if (this.el.detThreshold) this.el.detThreshold.value = String(dp.confidenceThreshold);
    if (this.el.detThresholdVal) this.el.detThresholdVal.textContent = `${Math.round(dp.confidenceThreshold * 100)}%`;
    if (this.el.detCategory) this.el.detCategory.value = dp.categoryFilter;
    if (this.el.detMax) this.el.detMax.value = String(dp.maxDetections);

    if (this.el.ovlStyle) this.el.ovlStyle.value = ovp.style || 'arcane-hud';
    if (this.el.ovlIntensity) this.el.ovlIntensity.value = String(ovp.intensity ?? 0.85);
    if (this.el.ovlIntensityVal) this.el.ovlIntensityVal.textContent = `${Math.round((ovp.intensity ?? 0.85) * 100)}%`;
    if (this.el.ovlBoxes) this.el.ovlBoxes.checked = ovp.showBoxes !== false;
    if (this.el.ovlLabels) this.el.ovlLabels.checked = ovp.showLabels !== false;
    if (this.el.ovlConf) this.el.ovlConf.checked = ovp.showConfidence !== false;
    if (this.el.ovlMarkers) this.el.ovlMarkers.checked = ovp.showMarkers !== false;

    if (this.el.cntTotal) this.el.cntTotal.textContent = String(det.counters?.totalActive ?? 0);
    if (this.el.cntPeople) this.el.cntPeople.textContent = String(det.counters?.people ?? 0);
    if (this.el.cntMaxPeople) this.el.cntMaxPeople.textContent = String(det.analytics?.maxSimultaneousPeople ?? 0);
    if (this.el.cntAnimals) this.el.cntAnimals.textContent = String(det.counters?.animals ?? 0);
    if (this.el.cntVehicles) this.el.cntVehicles.textContent = String(det.counters?.vehicles ?? 0);
    if (this.el.cntEveryday) {
      const other = (det.counters?.everyday || 0) + (det.counters?.furniture || 0) + (det.counters?.electronics || 0);
      this.el.cntEveryday.textContent = String(other);
    }
    if (this.el.cntObs) this.el.cntObs.textContent = String(det.analytics?.totalObservations ?? 0);
    if (this.el.cntInfMs) this.el.cntInfMs.textContent = det.analytics?.framesProcessed ? `${det.analytics.lastInferenceMs}ms (avg ${det.analytics.averageInferenceMs}ms)` : '—';
    if (this.el.cntProcFps) this.el.cntProcFps.textContent = det.running ? `${det.analytics?.processingFps || 0} FPS` : '—';

    if (this.el.detBreakdown && this.el.detBreakdownEmpty) {
      const dist = Object.entries(det.analytics?.categoryDistribution || {}).sort((a, b) => b[1] - a[1]);
      this.el.detBreakdown.replaceChildren();
      this.el.detBreakdownEmpty.hidden = dist.length > 0;
      this.el.detBreakdown.hidden = dist.length === 0;
      for (const [cat, count] of dist.slice(0, 15)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `${cat}: ${count} observation(s)`;
        this.el.detBreakdown.appendChild(li);
      }
    }

    if (this.el.detEvents && this.el.detEventsEmpty) {
      const evs = det.analytics?.recentEvents || [];
      this.el.detEvents.replaceChildren();
      this.el.detEventsEmpty.hidden = evs.length > 0;
      this.el.detEvents.hidden = evs.length === 0;
      for (const ev of evs.slice(0, 12)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `[${fmtTime(ev.timestamp)}] ${ev.summary} (${ev.inferenceMs}ms)`;
        this.el.detEvents.appendChild(li);
      }
    }

    if (this.el.histSessionsList && this.el.histSessionsEmpty) {
      const sessions = det.savedSessions || [];
      this.el.histSessionsList.replaceChildren();
      this.el.histSessionsEmpty.hidden = sessions.length > 0;
      this.el.histSessionsList.hidden = sessions.length === 0;
      for (const s of sessions.slice(0, 15)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        const obs = s.summary?.totalObservations ?? 0;
        const ppl = s.summary?.maxSimultaneousPeople ?? 0;
        li.textContent = `${s.sessionId} · ${s.cameraSource} · ${s.status} · ${obs} obs (max ${ppl} people) · ${fmtTime(s.startTime)}`;
        this.el.histSessionsList.appendChild(li);
      }
    }

    // Phase 03 Facial Detection Dashboard & Analytics Render
    const face = state.face;
    const fp = state.config.facePreferences || DEFAULT_CONFIG.facePreferences;
    const fCues = fp.cues || DEFAULT_CONFIG.facePreferences.cues;
    const fa = face.analytics || {};

    if (this.el.camBtnFaceStart) this.el.camBtnFaceStart.disabled = !cam.active || face.running || face.modelStatus === MODEL_STATES.LOADING;
    if (this.el.camBtnFaceStop) this.el.camBtnFaceStop.disabled = !face.running;

    if (this.el.faceModelStatus) {
      this.el.faceModelStatus.textContent = face.modelStatus;
      this.el.faceModelStatus.className = `pill ${
        face.modelStatus === MODEL_STATES.READY || face.modelStatus === MODEL_STATES.RUNNING
          ? 'pill--ok'
          : face.modelStatus === MODEL_STATES.ERROR
            ? 'pill--alert'
            : face.modelStatus === MODEL_STATES.LOADING
              ? 'pill--warn'
              : 'pill--muted'
      }`;
    }
    if (this.el.faceBackend) this.el.faceBackend.textContent = face.backend || 'None';
    if (this.el.faceLandmarkStatus) this.el.faceLandmarkStatus.textContent = face.landmarkStatus || 'Inactive';
    if (this.el.faceError) {
      this.el.faceError.hidden = !face.error;
      this.el.faceError.textContent = face.error || '';
    }
    if (this.el.faceBtnLoad) this.el.faceBtnLoad.disabled = face.modelStatus === MODEL_STATES.LOADING || face.modelStatus === MODEL_STATES.READY || face.modelStatus === MODEL_STATES.RUNNING;
    if (this.el.faceBtnDispose) this.el.faceBtnDispose.disabled = face.modelStatus === MODEL_STATES.NOT_LOADED || face.modelStatus === MODEL_STATES.DISPOSED;
    if (this.el.faceBtnStart) this.el.faceBtnStart.disabled = !cam.active || face.running || face.modelStatus === MODEL_STATES.LOADING;
    if (this.el.faceBtnStop) this.el.faceBtnStop.disabled = !face.running;

    if (this.el.faceThreshold) this.el.faceThreshold.value = String(fp.confidenceThreshold);
    if (this.el.faceThresholdVal) this.el.faceThresholdVal.textContent = `${Math.round(fp.confidenceThreshold * 100)}%`;
    if (this.el.faceMax) this.el.faceMax.value = String(fp.maxFaces);

    if (this.el.faceOptBoxes) this.el.faceOptBoxes.checked = fp.showFaceBoxes !== false;
    if (this.el.faceOptLandmarks) this.el.faceOptLandmarks.checked = fp.showLandmarks !== false;
    if (this.el.faceOptConnectors) this.el.faceOptConnectors.checked = fp.showConnectors !== false;
    if (this.el.faceOptOutline) this.el.faceOptOutline.checked = fp.showFaceOutline !== false;
    if (this.el.faceOptRegions) this.el.faceOptRegions.checked = fp.showEyeMouthRegions !== false;
    if (this.el.faceOptCues) this.el.faceOptCues.checked = fp.showCueLabels !== false;

    if (this.el.cueSmile) this.el.cueSmile.checked = fCues.smile !== false;
    if (this.el.cueMouth) this.el.cueMouth.checked = fCues.mouthState !== false;
    if (this.el.cueEyes) this.el.cueEyes.checked = fCues.eyeState !== false;
    if (this.el.cueBrow) this.el.cueBrow.checked = fCues.eyebrowRaised !== false;
    if (this.el.cueMove) this.el.cueMove.checked = fCues.facialMovement !== false;

    if (this.el.faceCount) this.el.faceCount.textContent = String(face.currentFaces ?? 0);
    if (this.el.faceMaxCount) this.el.faceMaxCount.textContent = String(fa.maxSimultaneousFaces ?? 0);
    if (this.el.faceTotalObs) this.el.faceTotalObs.textContent = String(fa.totalFaceObservations ?? 0);
    if (this.el.faceConfAvg) this.el.faceConfAvg.textContent = fa.averageConfidence ? `${Math.round(fa.averageConfidence * 100)}%` : '—';
    if (this.el.faceConfRange) {
      this.el.faceConfRange.textContent = fa.maxConfidence
        ? `${Math.round(fa.minConfidence * 100)}% – ${Math.round(fa.maxConfidence * 100)}%`
        : '—';
    }
    if (this.el.faceInfMs) this.el.faceInfMs.textContent = fa.framesProcessed ? `${fa.lastInferenceMs}ms (avg ${fa.averageInferenceMs}ms)` : '—';
    if (this.el.faceFps) this.el.faceFps.textContent = face.running ? `${fa.processingFps || 0} FPS` : '—';

    if (this.el.faceLiveCues && this.el.faceLiveCuesEmpty) {
      const cues = face.observedCues || [];
      this.el.faceLiveCues.replaceChildren();
      this.el.faceLiveCuesEmpty.hidden = cues.length > 0;
      this.el.faceLiveCues.hidden = cues.length === 0;
      for (const cItem of cues.slice(0, 12)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `${cItem.faceRef} · ${cItem.label} (${Math.round(cItem.score * 100)}% · ${cItem.reliability})`;
        this.el.faceLiveCues.appendChild(li);
      }
    }

    if (this.el.faceTimeline && this.el.faceTimelineEmpty) {
      const tl = fa.timeline || [];
      this.el.faceTimeline.replaceChildren();
      this.el.faceTimelineEmpty.hidden = tl.length > 0;
      this.el.faceTimeline.hidden = tl.length === 0;
      for (const row of tl.slice(0, 12)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `[${fmtTime(row.timestamp)}] ${row.faceCount} face(s) · ${Math.round(row.avgConfidence * 100)}% · ${row.cueSummary}`;
        this.el.faceTimeline.appendChild(li);
      }
    }

    // Populate filter dropdowns cleanly from actual saved records
    const allRecs = face.savedRecords || [];
    const fillSelect = (sel, values, allLabel) => {
      if (!sel) return;
      const uniq = [...new Set(values.filter(Boolean))];
      const sig = uniq.join('|');
      if (sel.dataset.sig === sig && sel.options.length > 0) return;
      sel.dataset.sig = sig;
      const prev = sel.value;
      sel.replaceChildren();
      const def = document.createElement('option');
      def.value = 'all';
      def.textContent = allLabel;
      sel.appendChild(def);
      for (const v of uniq) {
        const opt = document.createElement('option');
        opt.value = v;
        opt.textContent = v;
        sel.appendChild(opt);
      }
      if (prev && [...sel.options].some((o) => o.value === prev)) sel.value = prev;
    };
    fillSelect(this.el.faceFilterSession, allRecs.map((r) => r.sessionId), 'All Sessions');
    fillSelect(this.el.faceFilterDevice, allRecs.map((r) => r.deviceId), 'All Devices');
    fillSelect(this.el.faceFilterCamera, allRecs.map((r) => r.cameraSource), 'All Cameras');

    if (this.el.faceSessionsList && this.el.faceSessionsEmpty) {
      const fSes = face.savedSessions || [];
      this.el.faceSessionsList.replaceChildren();
      this.el.faceSessionsEmpty.hidden = fSes.length > 0;
      this.el.faceSessionsList.hidden = fSes.length === 0;
      for (const s of fSes.slice(0, 12)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `${s.sessionId} · ${s.cameraSource} · ${s.status} · ${s.summary?.totalFaceObservations ?? 0} obs (max ${s.summary?.maxSimultaneousFaces ?? 0} faces)`;
        this.el.faceSessionsList.appendChild(li);
      }
    }

    if (this.el.faceRecordsList && this.el.faceRecordsEmpty) {
      const filteredRecs = this.faceAnalytics ? this.faceAnalytics.filterSavedRecords(this._faceFilters) : allRecs;
      this.el.faceRecordsList.replaceChildren();
      this.el.faceRecordsEmpty.hidden = filteredRecs.length > 0;
      this.el.faceRecordsList.hidden = filteredRecs.length === 0;
      for (const r of filteredRecs.slice(0, 15)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `[${fmtTime(r.timestamp)}] ${r.sessionId} · ${r.cameraSource} · ${r.faceCount} face(s) (${Math.round(r.confidence * 100)}%) · ${(r.cues || []).join(', ') || 'No cues'}`;
        this.el.faceRecordsList.appendChild(li);
      }
    }

    // Phase 04 Tracking & Movement Analysis View
    const trk = state.tracking || {};
    const trkSum = trk.summary || {};
    const tp = state.config.trackingPreferences || DEFAULT_CONFIG.trackingPreferences;
    if (this.el.trkStatus) {
      this.el.trkStatus.textContent = trk.status || 'Standby';
      this.el.trkStatus.className = `pill ${
        !trk.enabled ? 'pill--warn' : trk.activeTracks > 0 ? 'pill--ok' : 'pill--muted'
      }`;
    }
    if (this.el.trkActive) this.el.trkActive.textContent = String(trkSum.activeCount ?? 0);
    if (this.el.trkMoving) this.el.trkMoving.textContent = String(trkSum.movingCount ?? 0);
    if (this.el.trkStationary) this.el.trkStationary.textContent = String(trkSum.stationaryCount ?? 0);
    if (this.el.trkLost) this.el.trkLost.textContent = String(trkSum.lostCount ?? 0);
    if (this.el.trkPredAvail) this.el.trkPredAvail.textContent = String(trkSum.predictionsAvailable ?? 0);
    if (this.el.trkPredUncertain) this.el.trkPredUncertain.textContent = String(trkSum.predictionsUncertain ?? 0);
    if (this.el.trkExpired) this.el.trkExpired.textContent = String(trkSum.expiredCount ?? 0);
    if (this.el.trkSession) this.el.trkSession.textContent = trk.sessionId || 'None';

    if (this.el.trkOptEnabled) this.el.trkOptEnabled.checked = tp.enabled !== false;
    if (this.el.trkOptMovement) this.el.trkOptMovement.checked = tp.movementEnabled !== false;
    if (this.el.trkOptPrediction) this.el.trkOptPrediction.checked = tp.predictionEnabled !== false;
    if (this.el.trkOptTrails) this.el.trkOptTrails.checked = tp.showTrails !== false;
    if (this.el.trkOptPredLines) this.el.trkOptPredLines.checked = tp.showPredictions !== false;
    if (this.el.trkOptArrows) this.el.trkOptArrows.checked = tp.showDirectionArrows !== false;
    if (this.el.trkHorizon) this.el.trkHorizon.value = String(tp.predictionHorizonSec ?? 1.2);
    if (this.el.trkHorizonVal) this.el.trkHorizonVal.textContent = `${Number(tp.predictionHorizonSec ?? 1.2).toFixed(1)}s`;

    if (this.el.trkDirections && this.el.trkDirectionsEmpty) {
      const dirs = Object.entries(trkSum.directionCounts || {});
      this.el.trkDirections.replaceChildren();
      this.el.trkDirectionsEmpty.hidden = dirs.length > 0;
      this.el.trkDirections.hidden = dirs.length === 0;
      for (const [dir, cnt] of dirs) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `${dir}: ${cnt}`;
        this.el.trkDirections.appendChild(li);
      }
    }

    if (this.el.trkLiveList && this.el.trkLiveEmpty) {
      const liveTracks = trk.tracks || [];
      this.el.trkLiveList.replaceChildren();
      this.el.trkLiveEmpty.hidden = liveTracks.length > 0;
      this.el.trkLiveList.hidden = liveTracks.length === 0;
      for (const t of liveTracks.slice(0, 15)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        const dir = t.movement?.direction || 'Insufficient Data';
        const spd = t.movement?.speedPxPerSec ? `${t.movement.speedPxPerSec} px/s` : '0 px/s';
        const pred = t.prediction?.state || 'Insufficient Tracking Data';
        li.textContent = `${t.trackingId} · ${t.displayLabel} [${t.status}] · ${dir} (${spd}) · ${pred}`;
        this.el.trkLiveList.appendChild(li);
      }
    }

    // Phase 05 Unified Analytics, 7 Charts, Searchable History & Reports
    this.analyticsPanel.render(state);
    // Phase 06 Device Pairing, Sync, Dual-Camera Streaming & Optional Gemini Assistant
    this.devicesPanel.render(state);

    // Settings
    if (this.el.setTheme) this.el.setTheme.value = state.config.theme;
    if (this.el.setLayout) this.el.setLayout.value = state.config.dashboardLayout;
    if (this.el.setUiMode) this.el.setUiMode.value = state.config.uiMode;
    if (this.el.setResolution) this.el.setResolution.value = state.config.resolutionProfile;
    if (this.el.setMirrorFront) this.el.setMirrorFront.checked = Boolean(state.config.mirrorFrontCamera);

    // Storage Panel
    if (this.el.stIdbStatus) this.el.stIdbStatus.textContent = state.storage.indexedDbMode;
    if (this.el.stDbVersion) this.el.stDbVersion.textContent = `v${state.storage.databaseVersion}`;
    if (this.el.stSessions) this.el.stSessions.textContent = String(c.detection_sessions ?? 0);
    if (this.el.stRecords) this.el.stRecords.textContent = String(c.detection_records ?? 0);
    if (this.el.stQuota) {
      const q = state.storage.quotaEstimate;
      this.el.stQuota.textContent = q ? `${fmtBytes(q.usage)} / ${fmtBytes(q.quota)}` : 'Quota API unavailable';
    }
    if (this.el.stLastInit) this.el.stLastInit.textContent = fmtTime(state.storage.lastInitializedAt);

    // Module Registry & Capabilities
    if (this.el.modulesList) {
      this.el.modulesList.replaceChildren();
      for (const mod of state.modules.list || []) {
        const card = document.createElement('div');
        card.className = 'info-card';
        const head = document.createElement('div');
        head.className = 'row-between';
        const title = document.createElement('strong');
        title.textContent = mod.name;
        const badge = document.createElement('span');
        badge.className = `pill ${pillClass(mod.status)}`;
        badge.textContent = mod.status.toUpperCase();
        head.append(title, badge);
        const sub = document.createElement('p');
        sub.className = 'muted';
        sub.textContent = `${mod.phase} (${mod.milestone}) — ${mod.description}`;
        card.append(head, sub);
        this.el.modulesList.appendChild(card);
      }
    }

    if (this.el.capsList) {
      this.el.capsList.replaceChildren();
      for (const cap of Object.values(state.capabilities.items || {})) {
        const card = document.createElement('div');
        card.className = 'info-card';
        const head = document.createElement('div');
        head.className = 'row-between';
        const title = document.createElement('strong');
        title.textContent = cap.label;
        const badge = document.createElement('span');
        badge.className = `pill ${cap.supported ? 'pill--ok' : 'pill--warn'}`;
        badge.textContent = cap.supported ? 'SUPPORTED' : 'UNAVAILABLE';
        head.append(title, badge);
        const sub = document.createElement('p');
        sub.className = 'muted';
        sub.textContent = cap.requiredFor;
        card.append(head, sub);
        this.el.capsList.appendChild(card);
      }
    }
  }

  destroy() {
    this.devicesPanel.destroy();
    this.analyticsPanel.destroy();
    this._mounted = false;
  }
}
