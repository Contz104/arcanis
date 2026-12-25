/**
 * ARCANIS — The Arcane Vision Engine
 * Digital Overlay Manager (Phase 03 — Milestone 02)
 *
 * Central coordinator for the Digital Overlay System:
 * - Manages OverlayRenderingEngine lifecycle on #vision-canvas (above raw video & processed canvas)
 * - Synchronizes coordinates on window resize, device orientation change, and camera resolution change
 * - Applies all 8 real Overlay Presets + saves/restores Custom View in LocalStorage
 * - Handles camera interruptions cleanly and emits all 8 overlay:* events
 */

import {
  CAMERA_STATES,
  DEFAULT_OVERLAY_SETTINGS,
  FLOATING_PANEL_TYPES,
  OVERLAY_PRESETS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { getCappedDevicePixelRatio } from '../utils/performance.js';
import { OverlayRenderingEngine } from '../rendering/overlay-engine.js';
import { filterObjectsByCategory } from './category-filter.js';
import { computeVisualIndicators } from '../ui/visual-indicators.js';

export const MODULE_META = Object.freeze({
  name: 'DigitalOverlayManager',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

const VALID_STYLES = new Set(['brackets', 'solid', 'cyber', 'minimal']);
const VALID_DENSITIES = new Set(['compact', 'standard', 'detailed']);
const VALID_POSITIONS = new Set(['top-left', 'bottom-left', 'bottom-right']);
const VALID_PANEL_IDS = new Set(FLOATING_PANEL_TYPES.map((p) => p.id));
const VALID_PRESETS = new Set(Object.keys(OVERLAY_PRESETS));
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Strictly validate and sanitize overlay customization settings.
 * @param {unknown} raw
 */
export function validateOverlaySettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const enabledPanels = Array.isArray(src.enabledPanels)
    ? Array.from(new Set(src.enabledPanels.filter((id) => VALID_PANEL_IDS.has(id))))
    : [...DEFAULT_OVERLAY_SETTINGS.enabledPanels];

  return {
    presetId: VALID_PRESETS.has(src.presetId) ? src.presetId : DEFAULT_OVERLAY_SETTINGS.presetId,
    visible: typeof src.visible === 'boolean' ? src.visible : DEFAULT_OVERLAY_SETTINGS.visible,
    showBoxes: typeof src.showBoxes === 'boolean' ? src.showBoxes : DEFAULT_OVERLAY_SETTINGS.showBoxes,
    showLabels: typeof src.showLabels === 'boolean' ? src.showLabels : DEFAULT_OVERLAY_SETTINGS.showLabels,
    showObjectId: typeof src.showObjectId === 'boolean' ? src.showObjectId : DEFAULT_OVERLAY_SETTINGS.showObjectId,
    showConfidence: typeof src.showConfidence === 'boolean' ? src.showConfidence : DEFAULT_OVERLAY_SETTINGS.showConfidence,
    showStatus: typeof src.showStatus === 'boolean' ? src.showStatus : DEFAULT_OVERLAY_SETTINGS.showStatus,
    showTimestamp: typeof src.showTimestamp === 'boolean' ? src.showTimestamp : DEFAULT_OVERLAY_SETTINGS.showTimestamp,
    showPanels: typeof src.showPanels === 'boolean' ? src.showPanels : DEFAULT_OVERLAY_SETTINGS.showPanels,
    showHudOverlay: typeof src.showHudOverlay === 'boolean' ? src.showHudOverlay : DEFAULT_OVERLAY_SETTINGS.showHudOverlay,
    showBottomBar: typeof src.showBottomBar === 'boolean' ? src.showBottomBar : DEFAULT_OVERLAY_SETTINGS.showBottomBar,
    showCornerIndicators:
      typeof src.showCornerIndicators === 'boolean'
        ? src.showCornerIndicators
        : DEFAULT_OVERLAY_SETTINGS.showCornerIndicators,
    showScanIndicator:
      typeof src.showScanIndicator === 'boolean'
        ? src.showScanIndicator
        : DEFAULT_OVERLAY_SETTINGS.showScanIndicator,
    showIndicators: typeof src.showIndicators === 'boolean' ? src.showIndicators : DEFAULT_OVERLAY_SETTINGS.showIndicators,
    opacity: Number(clampNum(src.opacity, 0.2, 1.0, DEFAULT_OVERLAY_SETTINGS.opacity).toFixed(2)),
    borderThickness: Math.round(clampNum(src.borderThickness, 1, 5, DEFAULT_OVERLAY_SETTINGS.borderThickness)),
    textSize: Math.round(clampNum(src.textSize, 10, 18, DEFAULT_OVERLAY_SETTINGS.textSize)),
    color: typeof src.color === 'string' && HEX_COLOR_RE.test(src.color) ? src.color : DEFAULT_OVERLAY_SETTINGS.color,
    secondaryColor:
      typeof src.secondaryColor === 'string' && HEX_COLOR_RE.test(src.secondaryColor)
        ? src.secondaryColor
        : DEFAULT_OVERLAY_SETTINGS.secondaryColor,
    labelBgOpacity: Number(clampNum(src.labelBgOpacity, 0.2, 1.0, DEFAULT_OVERLAY_SETTINGS.labelBgOpacity).toFixed(2)),
    style: VALID_STYLES.has(src.style) ? src.style : DEFAULT_OVERLAY_SETTINGS.style,
    density: VALID_DENSITIES.has(src.density) ? src.density : DEFAULT_OVERLAY_SETTINGS.density,
    panelPosition: VALID_POSITIONS.has(src.panelPosition) ? src.panelPosition : DEFAULT_OVERLAY_SETTINGS.panelPosition,
    panelExpanded: typeof src.panelExpanded === 'boolean' ? src.panelExpanded : DEFAULT_OVERLAY_SETTINGS.panelExpanded,
    enabledPanels,
  };
}

export class DigitalOverlayManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   renderingEngine?: OverlayRenderingEngine,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null, renderingEngine = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.engine = renderingEngine || new OverlayRenderingEngine();

    this._initialized = false;
    this._running = false;
    this._settings = validateOverlaySettings(DEFAULT_OVERLAY_SETTINGS);
    this._customPreset = validateOverlaySettings({ ...DEFAULT_OVERLAY_SETTINGS, presetId: 'custom' });
    this._closedPanels = new Set();
    this._unsubs = [];

    this._boundResize = () => {
      if (this._running) {
        this.refreshOverlay();
      }
    };
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadPersistedSettings();
    this._attachListeners();
    this._syncState({ status: 'READY' });

    this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_INITIALIZED, {
      presetId: this._settings.presetId,
      visible: this._settings.visible,
    });
  }

  attachCanvas(canvas) {
    this.engine.attachCanvas(canvas);
    if (!this._running) {
      this.start();
    } else {
      this.refreshOverlay();
    }
  }

  start() {
    if (this._running) return true;
    this._running = true;
    this.engine.start();
    this._syncState({ status: 'ACTIVE' });
    this.refreshOverlay();
    this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_STARTED, {
      presetId: this._settings.presetId,
      timestamp: new Date().toISOString(),
    });
    return true;
  }

  stop(reason = 'user') {
    const wasRunning = this._running;
    this._running = false;
    this.engine.stop();
    this._syncState({ status: 'STOPPED' });
    if (wasRunning) {
      this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_STOPPED, {
        reason,
        timestamp: new Date().toISOString(),
      });
    }
  }

  isRunning() {
    return this._running;
  }

  getSettings() {
    return {
      ...this._settings,
      enabledPanels: [...this._settings.enabledPanels],
    };
  }

  /**
   * Update overlay customization settings, persist locally, and trigger an immediate canvas redraw.
   * @param {Partial<typeof DEFAULT_OVERLAY_SETTINGS>} patch
   */
  updateSettings(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getSettings();
    const prevVisible = this._settings.visible;
    const merged = {
      ...this._settings,
      ...patch,
    };
    if (!patch.presetId) {
      merged.presetId = 'custom';
    }

    this._settings = validateOverlaySettings(merged);
    this._persistSettings();
    this.refreshOverlay();

    if (this._settings.visible !== prevVisible) {
      this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_VISIBILITY_CHANGED, {
        visible: this._settings.visible,
      });
    }
    this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_SETTINGS_UPDATED, {
      settings: this.getSettings(),
    });
    return this.getSettings();
  }

  /**
   * Toggle an individual floating panel type on or off.
   * @param {string} panelId
   * @param {boolean} enabled
   */
  setPanelEnabled(panelId, enabled) {
    if (!VALID_PANEL_IDS.has(panelId)) return false;
    const next = new Set(this._settings.enabledPanels);
    if (enabled) {
      next.add(panelId);
      this._closedPanels.delete(panelId);
    } else {
      next.delete(panelId);
    }
    this.updateSettings({ enabledPanels: Array.from(next) });
    return true;
  }

  closeFloatingPanel(panelId) {
    if (!VALID_PANEL_IDS.has(panelId)) return false;
    this._closedPanels.add(panelId);
    this._syncState();
    return true;
  }

  reopenClosedPanels() {
    this._closedPanels.clear();
    this._syncState();
  }

  /**
   * Apply one of the 8 real functional Overlay Presets.
   * @param {string} presetId
   */
  applyPreset(presetId) {
    let source = null;
    if (presetId === 'custom') {
      source = { ...this._customPreset, presetId: 'custom' };
    } else if (OVERLAY_PRESETS[presetId]) {
      source = { ...OVERLAY_PRESETS[presetId].settings, presetId };
    } else {
      return { ok: false, error: `Unknown overlay preset "${presetId}".` };
    }

    this._closedPanels.clear();
    this._settings = validateOverlaySettings(source);
    this._persistSettings();
    this.refreshOverlay();

    this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_PRESET_CHANGED, {
      presetId: this._settings.presetId,
      settings: this.getSettings(),
    });
    return { ok: true, settings: this.getSettings() };
  }

  saveCustomPreset() {
    this._customPreset = validateOverlaySettings({ ...this._settings, presetId: 'custom' });
    this._settings = { ...this._customPreset, enabledPanels: [...this._customPreset.enabledPanels] };
    if (this.storageService) {
      try {
        this.storageService.setLocal(STORAGE_KEYS.OVERLAY_CUSTOM_PRESET, this._customPreset);
      } catch {
        // Ignore
      }
    }
    this._persistSettings();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_PRESET_CHANGED, {
      presetId: 'custom',
      saved: true,
    });
    return this.getSettings();
  }

  resetToDefaults() {
    this._closedPanels.clear();
    this._settings = validateOverlaySettings(DEFAULT_OVERLAY_SETTINGS);
    this._persistSettings();
    this.refreshOverlay();
    this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_SETTINGS_UPDATED, {
      reset: true,
      settings: this.getSettings(),
    });
    return this.getSettings();
  }

  /**
   * Push latest genuine ARCANIS module data into OverlayRenderingEngine and update state stats.
   */
  refreshOverlay() {
    try {
      const state = this.stateManager.getState();
      const cam = state.camera || {};
      const recog = state.recognition || {};
      const perc = state.perception || {};
      const trk = state.tracking || {};
      const sel = state.selection || {};

      // Prefer active temporary tracking records (TRK-### + status + trails) when Visual Tracking is enabled & active
      const useTrackedObjects =
        cam.status === CAMERA_STATES.ACTIVE &&
        Boolean(trk.config?.enabled) &&
        Boolean(trk.active) &&
        Array.isArray(trk.records);

      const isLiveCameraObjects =
        cam.status === CAMERA_STATES.ACTIVE &&
        recog.activeInputType === 'live-camera' &&
        Array.isArray(recog.objects);

      const rawObjects = useTrackedObjects
        ? trk.records.map((rec) => ({
            id: rec.trackingId,
            category: rec.category,
            confidencePct: rec.confidencePct,
            status: rec.status,
            timestamp: rec.lastSeenAt,
            boundingBox: rec.currentBox,
            trail: rec.trail,
            isTracked: true,
          }))
        : isLiveCameraObjects
          ? recog.objects
          : [];

      // Apply non-destructive category filter if active (never mutates recognition/tracking source arrays)
      const objects = filterObjectsByCategory(rawObjects, sel.activeCategoryFilter || 'all');

      const sourceDims =
        recog.imageDimensions?.width > 0 && recog.imageDimensions?.height > 0
          ? recog.imageDimensions
          : cam.resolution?.width > 0 && cam.resolution?.height > 0
            ? cam.resolution
            : { width: 640, height: 480 };

      const maxDpr = getCappedDevicePixelRatio(state.performance?.profileId || 'balanced');

      this.engine.setData({
        objects,
        sourceDims,
        mirrored: Boolean(cam.isMirrored),
        maxDpr,
        telemetry: {
          cameraStatus: cam.displayStatus || 'STANDBY',
          recognitionStatus: useTrackedObjects ? `TRACKING (${objects.length})` : recog.status || 'IDLE',
          processingStatus: perc.liveActive ? 'FILTERED' : 'RAW',
          objectCount: objects.length,
        },
        trackingOptions: {
          showTrails: Boolean(useTrackedObjects && trk.config?.showTrails),
          showTrackingLabels: useTrackedObjects ? Boolean(trk.config?.showTrackingLabels) : true,
          showTrackingStatus: Boolean(useTrackedObjects && trk.config?.showTrackingStatus),
        },
        selectionOptions: {
          selectedIds: Array.isArray(sel.selectedIds) ? sel.selectedIds : [],
          multiSelect: Boolean(sel.multiSelect),
        },
        settings: this._settings,
      });

      const stats = this.engine.getStats();
      this._syncState({
        renderedObjectsCount: stats.renderedObjectsCount,
        canvasSize: stats.canvasSize,
        lastRenderMs: stats.lastRenderMs,
        lastUpdatedAt: new Date().toISOString(),
        lastError: null,
      });

      this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_UPDATED, {
        renderedObjectsCount: stats.renderedObjectsCount,
        presetId: this._settings.presetId,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._syncState({ lastError: msg, status: 'ERROR' });
      this.eventManager.emit(SYSTEM_EVENTS.OVERLAY_RENDERING_FAILED, { error: msg });
    }
  }

  destroy() {
    this.stop('destroy');
    this.engine.dispose();
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this._boundResize);
      window.removeEventListener('orientationchange', this._boundResize);
    }
    this._initialized = false;
  }

  _attachListeners() {
    const on = (evt, fn) => {
      this._unsubs.push(this.eventManager.on(evt, fn));
    };

    // React cleanly to live recognition, camera changes, and perception updates
    on(SYSTEM_EVENTS.RECOGNITION_OBJECT_DETECTED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.RECOGNITION_STOPPED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.RECOGNITION_PAUSED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.CAMERA_STARTED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.CAMERA_SWITCHED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.CAMERA_STOPPED, () => {
      this.engine.clear();
      this.refreshOverlay();
    });
    on(SYSTEM_EVENTS.CAMERA_ERROR, () => {
      this.engine.clear();
      this.refreshOverlay();
    });
    on(SYSTEM_EVENTS.PERCEPTION_STARTED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.PERCEPTION_STOPPED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.SELECTION_CHANGED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.SELECTION_CLEARED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.SELECTION_EXPIRED, () => this.refreshOverlay());
    on(SYSTEM_EVENTS.SELECTION_FILTER_CHANGED, () => this.refreshOverlay());

    // Ensure outdated bounding boxes & tracking overlays refresh immediately on state updates
    let lastRecogTs = null;
    let lastTrackTs = null;
    this._unsubs.push(
      this.stateManager.subscribe((state, slice) => {
        if (slice === 'recognition' && state.recognition?.lastTimestamp !== lastRecogTs) {
          lastRecogTs = state.recognition?.lastTimestamp || null;
          if (this._running) this.refreshOverlay();
        }
        if (slice === 'tracking' && state.tracking?.lastUpdatedAt !== lastTrackTs) {
          lastTrackTs = state.tracking?.lastUpdatedAt || null;
          if (this._running) this.refreshOverlay();
        }
      })
    );

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._boundResize);
      window.addEventListener('orientationchange', this._boundResize);
    }
  }

  _loadPersistedSettings() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.OVERLAY_SETTINGS, null);
    if (saved && typeof saved === 'object') {
      this._settings = validateOverlaySettings(saved);
    }
    const savedCustom = this.storageService.getLocal(STORAGE_KEYS.OVERLAY_CUSTOM_PRESET, null);
    if (savedCustom && typeof savedCustom === 'object') {
      this._customPreset = validateOverlaySettings({ ...savedCustom, presetId: 'custom' });
    }
  }

  _persistSettings() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.OVERLAY_SETTINGS, this._settings);
    } catch {
      // Graceful fallback
    }
  }

  _syncState(patch = {}) {
    const state = this.stateManager.getState();
    const indicators = computeVisualIndicators(state);
    this.stateManager.updateSlice('overlay', {
      ...state.overlay,
      initialized: this._initialized,
      running: this._running,
      indicators,
      closedPanels: Array.from(this._closedPanels),
      settings: this.getSettings(),
      ...patch,
    });
  }
}
