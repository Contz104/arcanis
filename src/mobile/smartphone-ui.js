/**
 * ARCANIS — Dedicated Smartphone Interface Controller (Phase 01 — Milestone 03)
 *
 * Mobile-first touch interface (NEVER a squeezed desktop layout) with
 * 5 dedicated bottom tabs: Home | Camera | Detection | Devices | Settings.
 * Shares CameraManager, StorageManager, ConfigManager, and PWAManager cleanly.
 */

import {
  CAMERA_STATES,
  EVENTS,
  MOBILE_NAV_ITEMS,
  MODULE_STATUS,
} from '../utils/constants.js';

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
  constructor({ stateStore, eventBus, configManager, cameraManager, storageManager, pwaManager, modal }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.configManager = configManager;
    this.cameraManager = cameraManager;
    this.storageManager = storageManager;
    this.pwaManager = pwaManager;
    this.modal = modal;

    this.el = {};
    this._mounted = false;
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
      homeActivityList: $('mob-home-activity-list'),
      homeActivityEmpty: $('mob-home-activity-empty'),
      btnOpenCam: $('mob-btn-open-cam'),

      // Camera Page
      camStage: $('mob-cam-stage'),
      camVideo: $('mob-cam-video'),
      camEmpty: $('mob-cam-empty'),
      camLiveBadge: $('mob-cam-live-badge'),
      camStatus: $('mob-cam-status'),
      camResolution: $('mob-cam-resolution'),
      camFps: $('mob-cam-fps'),
      camError: $('mob-cam-error'),
      camBtnStart: $('mob-cam-btn-start'),
      camBtnStop: $('mob-cam-btn-stop'),
      camBtnFlip: $('mob-cam-btn-flip'),
      camBtnFull: $('mob-cam-btn-full'),
      camSelectRes: $('mob-cam-select-res'),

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

  navigate(viewId) {
    if (!MOBILE_NAV_ITEMS.some((i) => i.id === viewId)) return;
    this.stateStore.updateSlice('ui', { mobileView: viewId });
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
    if (this.el.homeDetAvail) this.el.homeDetAvail.textContent = state.detection.status;
    if (this.el.homePairStatus) this.el.homePairStatus.textContent = `${state.sync.status} (Phase 06)`;
    if (this.el.homeStorage) {
      this.el.homeStorage.textContent = `${state.storage.indexedDbMode} · v${state.storage.databaseVersion}`;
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
    if (this.el.camEmpty) this.el.camEmpty.hidden = cam.active;
    if (this.el.camLiveBadge) this.el.camLiveBadge.hidden = !cam.active;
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
  }

  destroy() {
    this._mounted = false;
  }
}
