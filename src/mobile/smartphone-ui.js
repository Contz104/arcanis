/**
 * ARCANIS — Dedicated Smartphone Interface Controller (Phase 01 — Milestone 03)
 *
 * Mobile-first touch interface (NEVER a squeezed desktop layout) with
 * 5 dedicated bottom tabs: Home | Camera | Detection | Devices | Settings.
 * Shares CameraManager, StorageManager, ConfigManager, and PWAManager cleanly.
 */

import {
  CAMERA_STATES,
  DEFAULT_CONFIG,
  EVENTS,
  MOBILE_NAV_ITEMS,
  MODEL_STATES,
  MODULE_STATUS,
} from '../utils/constants.js';
import { renderQRToCanvas } from '../devices/index.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'smartphone-ui',
  name: 'Smartphone Mobile Interface',
  domain: 'mobile',
  phase: 'Phase 01',
  milestone: 'P01-M03',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Dedicated Android-first touch interface with 5-tab bottom navigation, front/rear camera controls, and PWA install controls.',
  dependencies: ['core-app', 'camera-manager', 'storage-engine', 'pwa-manager'],
});

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toTimeString().slice(0, 8);
}

export class SmartphoneUI {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   configManager: import('../core/config.js').ConfigManager,
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   storageManager: import('../storage/storage-manager.js').StorageManager,
   *   pwaManager: import('../platform/pwa-manager.js').PWAManager,
   *   modal: import('../dashboard/modal-dialog.js').ModalDialog,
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
    trackingEngine = null,
    analyticsEngine = null,
    deviceRegistry = null,
    peerTransport = null,
    syncManager = null,
    modal,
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
    this.trackingEngine = trackingEngine;
    this.analyticsEngine = analyticsEngine;
    this.deviceRegistry = deviceRegistry;
    this.peerTransport = peerTransport;
    this.syncManager = syncManager;
    this.modal = modal;

    this.el = {};
    this._mounted = false;
    this._lastMobQrUrl = '';
    this._promptedMobToken = null;
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      shell: $('mobile-shell'),
      topNetPill: $('mob-top-net'),
      topCamLed: $('mob-top-cam-led'),
      bottomNav: $('mob-bottom-nav'),

      // Home
      homeStatus: $('mob-home-status'),
      homeCamAvail: $('mob-home-cam-avail'),
      homeDetAvail: $('mob-home-det-avail'),
      homePairStatus: $('mob-home-pair-status'),
      homeStorage: $('mob-home-storage'),
      homeAnalytics: $('mob-home-analytics'),
      homeActivityList: $('mob-home-activity-list'),
      homeActivityEmpty: $('mob-home-activity-empty'),
      btnOpenCam: $('mob-btn-open-cam'),

      // Camera Page
      camStage: $('mob-cam-stage'),
      camVideo: $('mob-cam-video'),
      camOverlay: $('mob-cam-overlay'),
      camEmpty: $('mob-cam-empty'),
      camLiveBadge: $('mob-cam-live-badge'),
      camStreamBadge: $('mob-cam-stream-badge'),
      camStatus: $('mob-cam-status'),
      camResolution: $('mob-cam-resolution'),
      camFps: $('mob-cam-fps'),
      camDetStatus: $('mob-cam-det-status'),
      camDetCount: $('mob-cam-det-count'),
      camError: $('mob-cam-error'),
      camBtnStart: $('mob-cam-btn-start'),
      camBtnStop: $('mob-cam-btn-stop'),
      camBtnFlip: $('mob-cam-btn-flip'),
      camBtnFull: $('mob-cam-btn-full'),
      camBtnDetectStart: $('mob-cam-btn-detect-start'),
      camBtnDetectStop: $('mob-cam-btn-detect-stop'),
      camBtnFaceStart: $('mob-cam-btn-face-start'),
      camBtnFaceStop: $('mob-cam-btn-face-stop'),
      camBtnStreamStart: $('mob-cam-btn-stream-start'),
      camBtnStreamStop: $('mob-cam-btn-stream-stop'),
      camSelectRes: $('mob-cam-select-res'),

      // Mobile Face Detection Controls
      faceStatus: $('mob-face-status'),
      faceCount: $('mob-face-count'),
      faceCues: $('mob-face-cues'),
      faceOptLandmarks: $('mob-face-opt-landmarks'),
      faceError: $('mob-face-error'),

      // Mobile Tracking & Motion Controls (Phase 04)
      trkStatus: $('mob-trk-status'),
      trkActive: $('mob-trk-active'),
      trkMoving: $('mob-trk-moving'),
      trkPredAvail: $('mob-trk-pred-avail'),
      trkOptEnabled: $('mob-trk-opt-enabled'),
      trkOptTrails: $('mob-trk-opt-trails'),
      trkOptPred: $('mob-trk-opt-pred'),
      trkBtnClear: $('mob-trk-btn-clear'),

      // Mobile Phase 06 Devices, QR Pairing, Sync & Opt-In Streaming
      devLocalId: $('mob-dev-local-id'),
      devSyncStatus: $('mob-dev-sync-status'),
      devPendingCount: $('mob-dev-pending'),
      devQrCanvas: $('mob-pair-qr-canvas'),
      devQrCode: $('mob-pair-code-text'),
      devQrExpiry: $('mob-pair-expiry'),
      devBtnGenQr: $('mob-pair-btn-generate'),
      devBtnCopyQr: $('mob-pair-btn-copy'),
      devPairInput: $('mob-pair-input'),
      devBtnPairSubmit: $('mob-pair-btn-submit'),
      devBtnLocalSync: $('mob-sync-btn-local'),
      devBtnSyncNow: $('mob-sync-btn-now'),
      devBtnStreamStart: $('mob-stream-btn-start'),
      devBtnStreamStop: $('mob-stream-btn-stop'),
      devFeedback: $('mob-dev-feedback'),
      devPeersList: $('mob-dev-peers-list'),
      devPeersEmpty: $('mob-dev-peers-empty'),

      // Detection Page
      detModelStatus: $('mob-det-model-status'),
      detBackend: $('mob-det-backend'),
      detBtnLoad: $('mob-det-btn-load'),
      detBtnDispose: $('mob-det-btn-dispose'),
      detBtnStart: $('mob-det-btn-start'),
      detBtnStop: $('mob-det-btn-stop'),
      detProfile: $('mob-det-profile'),
      detCategory: $('mob-det-category'),
      detStyle: $('mob-det-style'),
      detCntPeople: $('mob-det-cnt-people'),
      detCntAnimals: $('mob-det-cnt-animals'),
      detCntTotal: $('mob-det-cnt-total'),
      detInfMs: $('mob-det-inf-ms'),
      detError: $('mob-det-error'),

      // Settings & PWA
      setTheme: $('mob-set-theme'),
      setUiMode: $('mob-set-ui-mode'),
      setResolution: $('mob-set-resolution'),
      setMirror: $('mob-set-mirror'),
      pwaStatus: $('mob-pwa-status'),
      btnInstallPwa: $('mob-btn-install-pwa'),
      stSummary: $('mob-st-summary'),
      btnClearAll: $('mob-btn-clear-all'),
    };

    this._buildBottomNav();
    this._bindEvents();
  }

  getVideoElement() {
    return this.el.camVideo || null;
  }

  getOverlayCanvas() {
    return this.el.camOverlay || null;
  }

  navigate(viewId) {
    if (!MOBILE_NAV_ITEMS.some((i) => i.id === viewId)) return;
    this.stateStore.updateSlice('ui', { mobileView: viewId });
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
    this.eventBus.emit(EVENTS.NAV_CHANGED, { layout: 'smartphone', view: viewId });
  }

  _buildBottomNav() {
    if (!this.el.bottomNav) return;
    this.el.bottomNav.replaceChildren();
    for (const item of MOBILE_NAV_ITEMS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mob-tab';
      btn.dataset.mobNav = item.id;

      const icon = document.createElement('span');
      icon.className = 'mob-tab__icon';
      icon.setAttribute('aria-hidden', 'true');
      icon.textContent = item.icon;

      const lbl = document.createElement('span');
      lbl.className = 'mob-tab__label';
      lbl.textContent = item.label;

      btn.append(icon, lbl);
      btn.addEventListener('click', () => this.navigate(item.id));
      this.el.bottomNav.appendChild(btn);
    }
  }

  _bindEvents() {
    this.el.btnOpenCam?.addEventListener('click', () => this.navigate('camera'));

    this.el.camBtnStart?.addEventListener('click', async () => {
      await this.cameraManager.startCamera({
        videoElement: this.el.camVideo,
        facingMode: this.configManager.get('preferredFacingMode') || 'environment',
        resolutionProfile: this.el.camSelectRes?.value || this.configManager.get('resolutionProfile'),
      });
    });
    this.el.camBtnStop?.addEventListener('click', () => {
      this.cameraManager.stopCamera('user');
    });
    this.el.camBtnFlip?.addEventListener('click', async () => {
      await this.cameraManager.switchCamera();
    });
    this.el.camBtnFull?.addEventListener('click', async () => {
      await this.cameraManager.toggleFullscreen(this.el.camStage);
    });
    this.el.camSelectRes?.addEventListener('change', async (e) => {
      await this.cameraManager.setResolutionProfile(e.target.value);
    });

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
    this.el.detCategory?.addEventListener('change', (e) => {
      void this.detectionEngine?.updateOptions({ categoryFilter: e.target.value });
    });
    this.el.detStyle?.addEventListener('change', (e) => {
      this.configManager.update({ overlayPreferences: { style: e.target.value } });
    });

    this.el.camBtnFaceStart?.addEventListener('click', async () => {
      await this.faceDetectionEngine?.startDetection({ videoElement: this.el.camVideo });
    });
    this.el.camBtnFaceStop?.addEventListener('click', () => {
      this.faceDetectionEngine?.stopDetection('user');
    });
    this.el.faceOptLandmarks?.addEventListener('change', (e) => {
      void this.faceDetectionEngine?.updatePreferences({ showLandmarks: e.target.checked });
    });

    // Mobile Phase 04 Tracking Controls
    this.el.trkOptEnabled?.addEventListener('change', (e) => {
      this.trackingEngine?.updatePreferences({ enabled: e.target.checked });
    });
    this.el.trkOptTrails?.addEventListener('change', (e) => {
      this.trackingEngine?.updatePreferences({ showTrails: e.target.checked });
    });
    this.el.trkOptPred?.addEventListener('change', (e) => {
      this.trackingEngine?.updatePreferences({ showPredictions: e.target.checked });
    });
    this.el.trkBtnClear?.addEventListener('click', () => {
      this.trackingEngine?.clearSession({ reason: 'user' });
    });

    // Mobile Phase 06 Devices, QR Pairing & Sync Controls
    this.el.devBtnGenQr?.addEventListener('click', async () => {
      const ses = this.deviceRegistry?.createPairingSession();
      if (ses && this.el.devQrCanvas) {
        renderQRToCanvas(this.el.devQrCanvas, ses.qrUrl, { pixelSize: 220 });
        this._lastMobQrUrl = ses.qrUrl;
        if (this.el.devFeedback) {
          this.el.devFeedback.hidden = false;
          this.el.devFeedback.className = 'cam-info-box';
          this.el.devFeedback.textContent = 'QR ready! Listening via WebRTC P2P…';
        }
        await this.peerTransport?.hostPairingPeer(ses.token);
      }
    });
    this.el.devBtnCopyQr?.addEventListener('click', async () => {
      const url = this.deviceRegistry?.getActivePairingSession()?.qrUrl;
      if (!url) return;
      try {
        await navigator.clipboard?.writeText(url);
        if (this.el.devFeedback) {
          this.el.devFeedback.hidden = false;
          this.el.devFeedback.className = 'cam-info-box';
          this.el.devFeedback.textContent = 'Pairing link copied to clipboard.';
        }
      } catch {
        // Ignore clipboard failure
      }
    });
    this.el.devBtnPairSubmit?.addEventListener('click', () => {
      const raw = this.el.devPairInput?.value || '';
      const res = this.deviceRegistry?.parsePairingInput(raw);
      if (!res?.ok) {
        if (this.el.devFeedback) {
          this.el.devFeedback.hidden = false;
          this.el.devFeedback.textContent = res?.error || 'Invalid pairing link.';
        }
        return;
      }
      this._promptMobPairing(res.request);
    });
    this.el.devBtnLocalSync?.addEventListener('click', () => {
      this.peerTransport?.enableLocalChannel();
    });
    this.el.devBtnSyncNow?.addEventListener('click', () => {
      void this.syncManager?.flushQueue();
    });
    const onStartMobStream = () => {
      this.modal.open({
        title: 'Stream Smartphone Camera to Desktop',
        message: 'Stream your active smartphone camera (including live detection overlays) to your connected Desktop? Streaming is never recorded and can be stopped immediately.',
        confirmLabel: 'Start Streaming',
        onConfirm: () => {
          const res = this.peerTransport?.startOutgoingStream({ consentGiven: true });
          if (!res?.ok && this.el.camError) {
            this.el.camError.hidden = false;
            this.el.camError.textContent = res?.error || 'Cannot start streaming — pair with Desktop first.';
          }
        },
      });
    };
    const onStopMobStream = () => this.peerTransport?.stopOutgoingStream('user');

    this.el.devBtnStreamStart?.addEventListener('click', onStartMobStream);
    this.el.devBtnStreamStop?.addEventListener('click', onStopMobStream);
    this.el.camBtnStreamStart?.addEventListener('click', onStartMobStream);
    this.el.camBtnStreamStop?.addEventListener('click', onStopMobStream);

    this.el.setTheme?.addEventListener('change', (e) => this.configManager.update({ theme: e.target.value }));
    this.el.setUiMode?.addEventListener('change', (e) => this.configManager.update({ uiMode: e.target.value }));
    this.el.setResolution?.addEventListener('change', (e) => {
      void this.cameraManager.setResolutionProfile(e.target.value);
    });
    this.el.setMirror?.addEventListener('change', (e) => {
      this.configManager.update({ mirrorFrontCamera: e.target.checked });
    });

    this.el.btnInstallPwa?.addEventListener('click', async () => {
      await this.pwaManager.promptInstall();
    });

    this.el.btnClearAll?.addEventListener('click', () => {
      this.modal.open({
        title: 'Clear Local ARCANIS Data',
        message: 'Permanently delete all IndexedDB stores and reset preferences?',
        confirmLabel: 'Clear Data',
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
    const activeView = state.ui.mobileView || 'home';

    if (this.el.topNetPill) {
      this.el.topNetPill.textContent = state.app.online ? 'ONLINE' : 'OFFLINE';
      this.el.topNetPill.className = `pill ${state.app.online ? 'pill--cyan' : 'pill--warn'}`;
    }
    if (this.el.topCamLed) this.el.topCamLed.hidden = !state.camera.active;

    const tabs = this.el.bottomNav?.querySelectorAll('[data-mob-nav]') || [];
    for (const t of tabs) {
      const isAct = t.dataset.mobNav === activeView;
      t.classList.toggle('is-active', isAct);
      t.setAttribute('aria-current', isAct ? 'page' : 'false');
    }
    const views = this.el.shell?.querySelectorAll('.mob-view[data-mob-view]') || [];
    for (const v of views) {
      v.hidden = v.dataset.mobView !== activeView;
    }

    // Home
    if (this.el.homeStatus) this.el.homeStatus.textContent = `${state.app.status} · v${state.app.version}`;
    if (this.el.homeCamAvail) {
      this.el.homeCamAvail.textContent = state.capabilities.items?.cameraApi?.supported
        ? `Supported (${state.camera.status})`
        : 'Unavailable';
    }
    if (this.el.homeDetAvail) {
      this.el.homeDetAvail.textContent = `${state.detection.modelStatus} (${state.detection.backend})`;
    }
    if (this.el.homePairStatus) this.el.homePairStatus.textContent = `${state.sync.status} (${state.sync.pairedDevices || 0} paired)`;
    if (this.el.homeStorage) {
      this.el.homeStorage.textContent = `${state.storage.indexedDbMode} · v${state.storage.databaseVersion}`;
    }
    if (this.el.homeAnalytics) {
      const ov = state.analytics?.overview || {};
      this.el.homeAnalytics.textContent = `${ov.totalDetections ?? 0} dets · ${ov.totalFaces ?? 0} faces · ${ov.activeTracked ?? 0} tracked`;
    }

    const entries = state.activity.entries || [];
    if (this.el.homeActivityList && this.el.homeActivityEmpty) {
      this.el.homeActivityList.replaceChildren();
      this.el.homeActivityEmpty.hidden = entries.length > 0;
      this.el.homeActivityList.hidden = entries.length === 0;
      for (const e of entries.slice(0, 8)) {
        const li = document.createElement('li');
        li.className = `activity-row activity-row--${e.level}`;
        li.textContent = `[${fmtTime(e.timestamp)}] ${e.message}`;
        this.el.homeActivityList.appendChild(li);
      }
    }

    // Camera page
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
      this.el.camVideo.classList.toggle('is-mirrored', cam.facingMode === 'user' && state.config.mirrorFrontCamera);
    }
    if (this.el.camStatus) this.el.camStatus.textContent = `${cam.status} (${cam.facingMode === 'user' ? 'Front' : 'Rear'})`;
    if (this.el.camResolution) {
      this.el.camResolution.textContent = cam.resolution.width
        ? `${cam.resolution.width}×${cam.resolution.height}`
        : cam.resolutionProfile;
    }
    if (this.el.camFps) this.el.camFps.textContent = cam.active ? `${cam.fps} FPS` : '—';
    if (this.el.camError) {
      this.el.camError.hidden = !cam.error;
      this.el.camError.textContent = cam.error || '';
    }
    if (this.el.camBtnStart) this.el.camBtnStart.disabled = cam.active || cam.status === CAMERA_STATES.INITIALIZING;
    if (this.el.camBtnStop) this.el.camBtnStop.disabled = !cam.active;
    if (this.el.camSelectRes && this.el.camSelectRes.value !== cam.resolutionProfile) {
      this.el.camSelectRes.value = cam.resolutionProfile;
    }

    // Mobile Detection Controls & Telemetry
    const det = state.detection;
    const dp = state.config.detectionPreferences || DEFAULT_CONFIG.detectionPreferences;
    const ovp = state.config.overlayPreferences || DEFAULT_CONFIG.overlayPreferences;
    if (this.el.camDetStatus) this.el.camDetStatus.textContent = det.running ? `RUNNING (${det.analytics?.lastInferenceMs || 0}ms)` : det.modelStatus;
    if (this.el.camDetCount) this.el.camDetCount.textContent = `${det.counters?.totalActive ?? 0} (${det.counters?.people ?? 0} people)`;
    if (this.el.camBtnDetectStart) this.el.camBtnDetectStart.disabled = !cam.active || det.running || det.modelStatus === MODEL_STATES.LOADING;
    if (this.el.camBtnDetectStop) this.el.camBtnDetectStop.disabled = !det.running;

    if (this.el.detModelStatus) this.el.detModelStatus.textContent = det.modelStatus;
    if (this.el.detBackend) this.el.detBackend.textContent = det.backend || 'None';
    if (this.el.detBtnLoad) this.el.detBtnLoad.disabled = det.modelStatus === MODEL_STATES.LOADING || det.modelStatus === MODEL_STATES.READY || det.modelStatus === MODEL_STATES.RUNNING;
    if (this.el.detBtnDispose) this.el.detBtnDispose.disabled = det.modelStatus === MODEL_STATES.NOT_LOADED || det.modelStatus === MODEL_STATES.DISPOSED;
    if (this.el.detBtnStart) this.el.detBtnStart.disabled = !cam.active || det.running || det.modelStatus === MODEL_STATES.LOADING;
    if (this.el.detBtnStop) this.el.detBtnStop.disabled = !det.running;
    if (this.el.detProfile) this.el.detProfile.value = dp.profileId;
    if (this.el.detCategory) this.el.detCategory.value = dp.categoryFilter;
    if (this.el.detStyle) this.el.detStyle.value = ovp.style || 'arcane-hud';
    if (this.el.detCntPeople) this.el.detCntPeople.textContent = String(det.counters?.people ?? 0);
    if (this.el.detCntAnimals) this.el.detCntAnimals.textContent = String(det.counters?.animals ?? 0);
    if (this.el.detCntTotal) this.el.detCntTotal.textContent = String(det.counters?.totalActive ?? 0);
    if (this.el.detInfMs) this.el.detInfMs.textContent = det.analytics?.framesProcessed ? `${det.analytics.lastInferenceMs}ms · ${det.analytics.processingFps} FPS` : '—';
    if (this.el.detError) {
      this.el.detError.hidden = !det.error;
      this.el.detError.textContent = det.error || '';
    }

    // Mobile Face Detection Controls
    const face = state.face;
    const fp = state.config.facePreferences || DEFAULT_CONFIG.facePreferences;
    if (this.el.camBtnFaceStart) this.el.camBtnFaceStart.disabled = !cam.active || face.running || face.modelStatus === MODEL_STATES.LOADING;
    if (this.el.camBtnFaceStop) this.el.camBtnFaceStop.disabled = !face.running;
    if (this.el.faceStatus) this.el.faceStatus.textContent = face.running ? `${face.landmarkStatus}` : face.modelStatus;
    if (this.el.faceCount) this.el.faceCount.textContent = String(face.currentFaces ?? 0);
    if (this.el.faceCues) {
      const cues = face.observedCues || [];
      this.el.faceCues.textContent = cues.length > 0 ? cues.map((c) => c.label).slice(0, 3).join(' · ') : 'None detected';
    }
    if (this.el.faceOptLandmarks) this.el.faceOptLandmarks.checked = fp.showLandmarks !== false;
    if (this.el.faceError) {
      this.el.faceError.hidden = !face.error;
      this.el.faceError.textContent = face.error || '';
    }

    // Mobile Phase 04 Tracking Telemetry & Controls
    const trk = state.tracking || {};
    const trkSum = trk.summary || {};
    const tp = state.config.trackingPreferences || DEFAULT_CONFIG.trackingPreferences;
    if (this.el.trkStatus) this.el.trkStatus.textContent = trk.status || 'Standby';
    if (this.el.trkActive) this.el.trkActive.textContent = String(trkSum.activeCount ?? 0);
    if (this.el.trkMoving) this.el.trkMoving.textContent = String(trkSum.movingCount ?? 0);
    if (this.el.trkPredAvail) this.el.trkPredAvail.textContent = String(trkSum.predictionsAvailable ?? 0);
    if (this.el.trkOptEnabled) this.el.trkOptEnabled.checked = tp.enabled !== false;
    if (this.el.trkOptTrails) this.el.trkOptTrails.checked = tp.showTrails !== false;
    if (this.el.trkOptPred) this.el.trkOptPred.checked = tp.showPredictions !== false;

    // Settings
    if (this.el.setTheme) this.el.setTheme.value = state.config.theme;
    if (this.el.setUiMode) this.el.setUiMode.value = state.config.uiMode;
    if (this.el.setResolution) this.el.setResolution.value = state.config.resolutionProfile;
    if (this.el.setMirror) this.el.setMirror.checked = Boolean(state.config.mirrorFrontCamera);
    if (this.el.pwaStatus) {
      this.el.pwaStatus.textContent = state.pwa.installed
        ? 'Installed (Standalone)'
        : `SW: ${state.pwa.swStatus.toUpperCase()}`;
    }
    if (this.el.btnInstallPwa) this.el.btnInstallPwa.hidden = !state.pwa.installable || state.pwa.installed;
    if (this.el.stSummary) {
      const c = state.storage.counts || {};
      this.el.stSummary.textContent = `${state.storage.indexedDbMode} · ${c.detection_sessions ?? 0} sessions · ${c.detection_records ?? 0} records`;
    }

    // Mobile Phase 06 Devices & Sync View
    const sync = state.sync || {};
    if (sync.pendingIncomingRequest && sync.pendingIncomingRequest.token !== this._promptedMobToken) {
      this._promptedMobToken = sync.pendingIncomingRequest.token;
      this._promptMobPairing(sync.pendingIncomingRequest);
    }
    if (this.el.devLocalId && sync.localDevice) {
      this.el.devLocalId.textContent = `${sync.localDevice.deviceName} (${sync.localDevice.deviceId})`;
    }
    if (this.el.devSyncStatus) this.el.devSyncStatus.textContent = `${sync.status || 'Disconnected'} · ${sync.transportMode || 'disconnected'}`;
    if (this.el.devPendingCount) this.el.devPendingCount.textContent = `${sync.pendingQueueCount ?? 0} pending · ${sync.syncedCount ?? 0} synced`;
    const mobSes = sync.activePairingSession;
    if (this.el.devQrCanvas) this.el.devQrCanvas.hidden = !mobSes;
    if (this.el.devBtnCopyQr) this.el.devBtnCopyQr.disabled = !mobSes;
    if (this.el.devQrCode) this.el.devQrCode.textContent = mobSes ? `Code: ${mobSes.code}` : 'No active QR session';
    if (this.el.devQrExpiry) this.el.devQrExpiry.textContent = mobSes ? `Expires ${fmtTime(mobSes.expiresAtIso)}` : 'Tap Generate QR Code to pair with Desktop.';
    if (mobSes && this.el.devQrCanvas && mobSes.qrUrl !== this._lastMobQrUrl) {
      renderQRToCanvas(this.el.devQrCanvas, mobSes.qrUrl, { pixelSize: 200 });
      this._lastMobQrUrl = mobSes.qrUrl;
    }
    const canMobStream = Boolean(state.camera?.active && sync.transportConnected && sync.transportMode?.startsWith('webrtc') && !sync.outgoingStreamActive);
    if (this.el.devBtnStreamStart) this.el.devBtnStreamStart.disabled = !canMobStream;
    if (this.el.devBtnStreamStop) this.el.devBtnStreamStop.disabled = !sync.outgoingStreamActive;
    if (this.el.camBtnStreamStart) this.el.camBtnStreamStart.disabled = !canMobStream;
    if (this.el.camBtnStreamStop) this.el.camBtnStreamStop.disabled = !sync.outgoingStreamActive;
    if (this.el.camStreamBadge) {
      this.el.camStreamBadge.hidden = !sync.outgoingStreamActive;
      this.el.camStreamBadge.style.display = sync.outgoingStreamActive ? '' : 'none';
    }
    if (this.el.devPeersList && this.el.devPeersEmpty) {
      const peers = sync.devices || [];
      this.el.devPeersList.replaceChildren();
      this.el.devPeersEmpty.hidden = peers.length > 0;
      this.el.devPeersList.hidden = peers.length === 0;
      for (const p of peers) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `${p.deviceName} (${p.deviceType}) · ${p.connectionStatus}`;
        this.el.devPeersList.appendChild(li);
      }
    }
  }

  _promptMobPairing(request) {
    this.modal.open({
      title: 'Confirm Device Pairing',
      message: `Pair with "${request.deviceName}" (${request.deviceType})? Camera streaming stays off unless you explicitly start it.`,
      confirmLabel: 'Approve Pairing',
      onConfirm: async () => {
        const res = await this.deviceRegistry?.confirmPairing(request, { confirmed: true });
        if (!res?.ok) {
          if (this.el.devFeedback) {
            this.el.devFeedback.hidden = false;
            this.el.devFeedback.className = 'cam-error-box';
            this.el.devFeedback.textContent = res?.error || 'Pairing failed.';
          }
          return;
        }
        this.navigate('devices');
        if (this.el.devFeedback) {
          this.el.devFeedback.hidden = false;
          this.el.devFeedback.className = 'cam-info-box';
          this.el.devFeedback.textContent = `Connecting to ${res.device.deviceName} via WebRTC P2P…`;
        }
        const connRes = await this.peerTransport?.connectToPairingPeer(request.token);
        if (this.el.devFeedback) {
          this.el.devFeedback.hidden = false;
          this.el.devFeedback.className = connRes?.ok ? 'cam-info-box' : 'cam-error-box';
          this.el.devFeedback.textContent = connRes?.ok
            ? `Connected live to ${res.device.deviceName}! Metadata sync is active.`
            : `Paired locally, but could not reach host (${connRes?.error || 'make sure Desktop QR tab is open'}).`;
        }
      },
    });
  }

  destroy() {
    this._mounted = false;
  }
}
