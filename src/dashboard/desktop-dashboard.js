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
  DESKTOP_NAV_ITEMS,
  EVENTS,
  MODULE_STATUS,
  PRIVACY_RULES,
  TECHNICAL_LIMITATIONS,
} from '../utils/constants.js';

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
    this.moduleRegistry = moduleRegistry;
    this.modal = modal;
    this.onRefreshDiagnostics = onRefreshDiagnostics;

    this.el = {};
    this._mounted = false;
    this._notifOpen = false;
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
      ovActivityList: $('desk-ov-activity-list'),
      ovActivityEmpty: $('desk-ov-activity-empty'),
      btnQuickOpenCam: $('desk-btn-quick-cam'),
      btnRefreshDiag: $('desk-btn-refresh-diag'),

      // Live Cameras — Desktop Card
      camContainer: $('desk-cam-stage'),
      camVideo: $('desk-cam-video'),
      camEmpty: $('desk-cam-empty'),
      camLiveBadge: $('desk-cam-live-badge'),
      camStatus: $('desk-cam-status'),
      camSource: $('desk-cam-source'),
      camResolution: $('desk-cam-resolution'),
      camFps: $('desk-cam-fps'),
      camErrorBox: $('desk-cam-error'),
      camBtnStart: $('desk-cam-btn-start'),
      camBtnStop: $('desk-cam-btn-stop'),
      camBtnSwitch: $('desk-cam-btn-switch'),
      camBtnFull: $('desk-cam-btn-full'),
      camSelectDevice: $('desk-cam-select-device'),
      camSelectRes: $('desk-cam-select-res'),

      // Live Cameras — Smartphone Card (honest disconnected state)
      phoneStatusBadge: $('desk-phone-status-badge'),
      phoneLastSync: $('desk-phone-last-sync'),
      phoneDeviceInfo: $('desk-phone-device-info'),

      // History & Storage
      histSessionCount: $('desk-hist-sessions-count'),
      histRecordCount: $('desk-hist-records-count'),
      histTrackingCount: $('desk-hist-tracking-count'),
      histQueueCount: $('desk-hist-queue-count'),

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
  }

  getVideoElement() {
    return this.el.camVideo || null;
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
        message: 'Permanently delete all 7 IndexedDB stores and reset LocalStorage preferences?',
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
      this.el.ovPhoneStatus.textContent = `${state.camera.smartphoneRemote.status} (Phase 06)`;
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
    if (this.el.camEmpty) this.el.camEmpty.hidden = cam.active;
    if (this.el.camLiveBadge) this.el.camLiveBadge.hidden = !cam.active;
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
    this._mounted = false;
  }
}
