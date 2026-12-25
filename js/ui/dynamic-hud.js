/**
 * ARCANIS — The Arcane Vision Engine
 * Dynamic HUD Controller (Phase 02 — Milestone 03)
 *
 * Enhances the existing ARCANIS header and camera HUD with a configurable,
 * non-obstructive real-time intelligence strip, live recognition telemetry
 * overlay chip, and unread notification badge. Does not duplicate Milestone 02/03 HUD.
 */

import {
  APP_MODES,
  CAMERA_STATES,
  DEFAULT_HUD_PREFS,
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'DynamicHUD',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

const VALID_DENSITIES = new Set(['compact', 'standard', 'detailed']);

export class DynamicHUD {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   onOpenNotifications?: () => void,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null, onOpenNotifications = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.onOpenNotifications = onOpenNotifications;

    this._prefs = this._cloneDefaults();
    this._els = {};
    this._unsubs = [];
    this._boundHandlers = [];
  }

  init() {
    this._loadPreferences();
    this._syncState();

    if (typeof document === 'undefined') return;

    this._els = {
      strip: document.getElementById('dynamic-hud-strip'),
      chipSystem: document.getElementById('hud-chip-system'),
      chipCamera: document.getElementById('hud-chip-camera'),
      chipRecognition: document.getElementById('hud-chip-recognition'),
      chipProcessing: document.getElementById('hud-chip-processing'),
      chipAlerts: document.getElementById('hud-chip-alerts'),
      detailLine: document.getElementById('dynamic-hud-detail'),
      headerNotifBtn: document.getElementById('btn-header-notifications'),
      headerNotifBadge: document.getElementById('header-notif-badge'),
      cameraRecogChip: document.getElementById('camera-recog-hud-chip'),
    };

    const bind = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._boundHandlers.push(() => el.removeEventListener(evt, fn));
    };

    bind(this._els.headerNotifBtn, 'click', () => {
      if (typeof this.onOpenNotifications === 'function') {
        this.onOpenNotifications();
      }
    });

    bind(this._els.chipAlerts, 'click', () => {
      if (typeof this.onOpenNotifications === 'function') {
        this.onOpenNotifications();
      }
    });

    this.render(this.stateManager.getState());
  }

  getPreferences() {
    return {
      ...this._prefs,
      elements: { ...this._prefs.elements },
    };
  }

  /**
   * Update Dynamic HUD visibility, density, or individual element toggles and persist locally.
   * @param {{
   *   visible?: boolean,
   *   density?: 'compact' | 'standard' | 'detailed',
   *   elements?: Partial<typeof DEFAULT_HUD_PREFS.elements>,
   * }} patch
   */
  updatePreferences(patch = {}) {
    if (typeof patch.visible === 'boolean') {
      this._prefs.visible = patch.visible;
    }
    if (patch.density && VALID_DENSITIES.has(patch.density)) {
      this._prefs.density = patch.density;
    }
    if (patch.elements && typeof patch.elements === 'object') {
      for (const key of Object.keys(DEFAULT_HUD_PREFS.elements)) {
        if (typeof patch.elements[key] === 'boolean') {
          this._prefs.elements[key] = patch.elements[key];
        }
      }
    }

    this._savePreferences();
    this._syncState();
    this.render(this.stateManager.getState());
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'hud-preferences-updated',
      hud: this.getPreferences(),
    });
    return this.getPreferences();
  }

  /**
   * Synchronize Dynamic HUD strip, header notification badge, and Camera recognition overlay chip.
   * @param {object} state
   */
  render(state) {
    if (typeof document === 'undefined' || !this._els.strip) return;

    const rt = state.realtime;
    const hud = this._prefs;
    const unread = rt?.notifications?.unreadCount || 0;
    const isCameraActive = state.camera?.status === CAMERA_STATES.ACTIVE;
    const recog = state.recognition || {};

    // 1. Header Notification Indicator (never overlaps camera controls)
    if (this._els.headerNotifBtn) {
      this._els.headerNotifBtn.hidden = !hud.elements.notificationsIndicator;
      this._els.headerNotifBtn.classList.toggle('is-active', unread > 0);
    }
    if (this._els.headerNotifBadge) {
      this._els.headerNotifBadge.hidden = unread === 0;
      this._els.headerNotifBadge.textContent = unread > 99 ? '99+' : String(unread);
    }

    // 2. Dynamic Intelligence HUD Strip
    this._els.strip.hidden = !hud.visible;
    this._els.strip.dataset.density = hud.density;

    if (hud.visible) {
      const sysLabel = state.system.online ? state.system.statusLabel : SERVICE_STATUS.OFFLINE;
      this._updateChip(
        this._els.chipSystem,
        hud.elements.systemStatus,
        `SYS: ${sysLabel}`,
        sysLabel === SERVICE_STATUS.READY ? 'ready' : sysLabel === SERVICE_STATUS.OFFLINE ? 'error' : 'warn'
      );

      const camLabel = isCameraActive
        ? `CAM: LIVE ${state.camera.resolution?.width || 0}×${state.camera.resolution?.height || 0}`
        : `CAM: ${state.camera.displayStatus || SERVICE_STATUS.NOT_CONNECTED}`;
      this._updateChip(
        this._els.chipCamera,
        hud.elements.cameraStatus,
        camLabel,
        isCameraActive ? 'ready' : 'muted'
      );

      const objCount = Array.isArray(recog.objects) ? recog.objects.length : 0;
      const recogLabel =
        recog.status === RECOGNITION_STATUSES.RUNNING
          ? `VISION: ${objCount} OBJ (${recog.lastProcessingMs || 0}ms)`
          : `VISION: ${recog.status || RECOGNITION_STATUSES.IDLE}`;
      this._updateChip(
        this._els.chipRecognition,
        hud.elements.recognitionOverlay,
        recogLabel,
        recog.status === RECOGNITION_STATUSES.RUNNING ? 'cyan' : recog.status === RECOGNITION_STATUSES.ERROR ? 'error' : 'muted'
      );

      const procLabel = rt?.paused
        ? 'STREAM: PAUSED'
        : `PROC: ${state.intelligence?.pipelineStatus || 'IDLE'}`;
      this._updateChip(
        this._els.chipProcessing,
        hud.elements.processingStatus,
        procLabel,
        rt?.paused ? 'warn' : 'purple'
      );

      this._updateChip(
        this._els.chipAlerts,
        hud.elements.notificationsIndicator,
        unread > 0 ? `ALERTS: ${unread} UNREAD` : 'ALERTS: 0',
        unread > 0 ? 'warn' : 'muted'
      );

      if (this._els.detailLine) {
        this._els.detailLine.hidden = hud.density !== 'detailed';
        if (hud.density === 'detailed') {
          this._els.detailLine.textContent =
            rt?.categories?.summary?.headline || 'Awaiting real-time module telemetry…';
        }
      }
    }

    // 3. Non-Obstructive Camera Preview Recognition Overlay Chip (inside Vision HUD)
    if (this._els.cameraRecogChip) {
      const showCamChip =
        hud.visible &&
        hud.elements.recognitionOverlay &&
        state.mode.current === APP_MODES.VISION &&
        (isCameraActive || recog.status === RECOGNITION_STATUSES.RUNNING || recog.status === RECOGNITION_STATUSES.PAUSED);

      this._els.cameraRecogChip.hidden = !showCamChip;
      if (showCamChip) {
        const count = Array.isArray(recog.objects) ? recog.objects.length : 0;
        const topCat = recog.categories?.[0]?.category ? ` · ${recog.categories[0].category}` : '';
        this._els.cameraRecogChip.textContent =
          recog.status === RECOGNITION_STATUSES.RUNNING
            ? `AI: ${count} OBJ${topCat} · ${recog.lastProcessingMs || 0}ms`
            : `AI: ${recog.status || RECOGNITION_STATUSES.IDLE}`;
      }
    }
  }

  destroy() {
    for (const off of this._boundHandlers) off();
    for (const unsub of this._unsubs) unsub();
    this._boundHandlers = [];
    this._unsubs = [];
  }

  _updateChip(el, visible, text, variant) {
    if (!el) return;
    el.hidden = !visible;
    el.textContent = text;
    el.className = `dynamic-hud-chip dynamic-hud-chip--${variant}`;
  }

  _cloneDefaults() {
    return {
      visible: DEFAULT_HUD_PREFS.visible,
      density: DEFAULT_HUD_PREFS.density,
      pauseNonEssentialUpdates: DEFAULT_HUD_PREFS.pauseNonEssentialUpdates,
      updateIntervalMs: DEFAULT_HUD_PREFS.updateIntervalMs,
      elements: { ...DEFAULT_HUD_PREFS.elements },
    };
  }

  _loadPreferences() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.HUD_PREFS, null);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.visible === 'boolean') this._prefs.visible = saved.visible;
    if (VALID_DENSITIES.has(saved.density)) this._prefs.density = saved.density;
    if (saved.elements && typeof saved.elements === 'object') {
      for (const key of Object.keys(DEFAULT_HUD_PREFS.elements)) {
        if (typeof saved.elements[key] === 'boolean') {
          this._prefs.elements[key] = saved.elements[key];
        }
      }
    }
  }

  _savePreferences() {
    if (!this.storageService) return;
    try {
      const existing = this.storageService.getLocal(STORAGE_KEYS.HUD_PREFS, {}) || {};
      this.storageService.setLocal(STORAGE_KEYS.HUD_PREFS, {
        ...existing,
        ...this._prefs,
        elements: { ...this._prefs.elements },
      });
    } catch {
      // Graceful fallback
    }
  }

  _syncState() {
    const current = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      ...current,
      hud: {
        ...current.hud,
        visible: this._prefs.visible,
        density: this._prefs.density,
        elements: { ...this._prefs.elements },
      },
    });
  }
}
