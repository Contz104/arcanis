/**
 * ARCANIS — The Arcane Vision Engine
 * Augmented Reality Interface Engine & Session Manager (Phase 03 — Milestone 05)
 *
 * Coordinates live 2D camera-space AR rendering, AR modes, AR visual effects,
 * session lifecycle (Start, Pause, Resume, Stop), LocalStorage persistence,
 * optional Fullscreen preview, and synchronization with Camera, Visual
 * Recognition, Visual Information Tracking, Target Selection, and Settings.
 *
 * STRICT CONSTRAINTS:
 * - Never creates duplicate camera streams or duplicate AI inference loops.
 * - Strictly 2D camera-space positioning (no fabricated 3D world tracking/depth).
 * - Respects both global Settings reducedMotion and AR-specific reducedMotion.
 * - Strict Free AI & Zero Paid AR SDKs policy.
 */

import {
  AR_INTERFACE_MODES,
  CAMERA_STATES,
  DEFAULT_AR_SETTINGS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
  TRACKING_STATUSES,
} from '../utils/constants.js';
import { getCappedDevicePixelRatio } from '../utils/performance.js';
import { ARVisualElementsRenderer } from '../rendering/ar-elements-renderer.js';
import { filterObjectsByCategory } from './category-filter.js';

export const MODULE_META = Object.freeze({
  name: 'ARInterfaceEngine',
  milestone: 'Phase 03 — Milestone 05',
  implemented: true,
});

const VALID_MODE_IDS = new Set(Object.keys(AR_INTERFACE_MODES));
const VALID_GRID_STYLES = new Set(['square', 'perspective', 'dots']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

const FRAME_INTERVAL_BY_PROFILE = Object.freeze({
  performance: 50, // ~20 fps
  balanced: 33,    // ~30 fps
  quality: 22,     // ~45 fps
});

const ACTIVATION_DURATION_MS = 850;

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeAnnotation(val) {
  if (typeof val !== 'string') return '';
  return val.replace(/[<>]/g, '').trim().slice(0, 48);
}

/**
 * Strictly validate and normalize AR Interface configuration settings.
 * @param {unknown} raw
 */
export function validateARSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    modeId: VALID_MODE_IDS.has(src.modeId) ? src.modeId : DEFAULT_AR_SETTINGS.modeId,
    showMarkers: typeof src.showMarkers === 'boolean' ? src.showMarkers : DEFAULT_AR_SETTINGS.showMarkers,
    showLabels: typeof src.showLabels === 'boolean' ? src.showLabels : DEFAULT_AR_SETTINGS.showLabels,
    showFloatingPanels:
      typeof src.showFloatingPanels === 'boolean'
        ? src.showFloatingPanels
        : DEFAULT_AR_SETTINGS.showFloatingPanels,
    showGrid: typeof src.showGrid === 'boolean' ? src.showGrid : DEFAULT_AR_SETTINGS.showGrid,
    gridStyle: VALID_GRID_STYLES.has(src.gridStyle) ? src.gridStyle : DEFAULT_AR_SETTINGS.gridStyle,
    gridOpacity: Number(clampNum(src.gridOpacity, 0.05, 0.8, DEFAULT_AR_SETTINGS.gridOpacity).toFixed(2)),
    gridSize: Math.round(clampNum(src.gridSize, 24, 96, DEFAULT_AR_SETTINGS.gridSize)),
    showConnectionLines:
      typeof src.showConnectionLines === 'boolean'
        ? src.showConnectionLines
        : DEFAULT_AR_SETTINGS.showConnectionLines,
    showEffects: typeof src.showEffects === 'boolean' ? src.showEffects : DEFAULT_AR_SETTINGS.showEffects,
    showParticles: typeof src.showParticles === 'boolean' ? src.showParticles : DEFAULT_AR_SETTINGS.showParticles,
    showScanAnimation:
      typeof src.showScanAnimation === 'boolean'
        ? src.showScanAnimation
        : DEFAULT_AR_SETTINGS.showScanAnimation,
    effectIntensity: Number(clampNum(src.effectIntensity, 0.1, 1.0, DEFAULT_AR_SETTINGS.effectIntensity).toFixed(2)),
    animationSpeed: Number(clampNum(src.animationSpeed, 0.25, 2.0, DEFAULT_AR_SETTINGS.animationSpeed).toFixed(2)),
    glowIntensity: Number(clampNum(src.glowIntensity, 0, 1.0, DEFAULT_AR_SETTINGS.glowIntensity).toFixed(2)),
    hudOpacity: Number(clampNum(src.hudOpacity, 0.2, 1.0, DEFAULT_AR_SETTINGS.hudOpacity).toFixed(2)),
    accentColor:
      typeof src.accentColor === 'string' && HEX_COLOR_RE.test(src.accentColor)
        ? src.accentColor
        : DEFAULT_AR_SETTINGS.accentColor,
    secondaryColor:
      typeof src.secondaryColor === 'string' && HEX_COLOR_RE.test(src.secondaryColor)
        ? src.secondaryColor
        : DEFAULT_AR_SETTINGS.secondaryColor,
    reducedMotion: typeof src.reducedMotion === 'boolean' ? src.reducedMotion : DEFAULT_AR_SETTINGS.reducedMotion,
    customAnnotation: sanitizeAnnotation(src.customAnnotation),
  };
}

export class ARInterfaceEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   renderer?: ARVisualElementsRenderer | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null, renderer = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.renderer = renderer || new ARVisualElementsRenderer();

    this._initialized = false;
    this._canvas = null;
    this._settings = validateARSettings(DEFAULT_AR_SETTINGS);
    this._customSettings = validateARSettings({ ...DEFAULT_AR_SETTINGS, modeId: 'custom' });
    this._hiddenPanelIds = new Set();

    // Session lifecycle tracking
    this._sessionActive = false;
    this._sessionPaused = false;
    this._status = 'STANDBY';
    this._sessionStartedAt = null;
    this._accumulatedDurationMs = 0;
    this._segmentStartedAtMs = 0;
    this._activationStartedAtMs = 0;

    // Single guarded animation loop
    this._rafId = null;
    this._lastFrameTimeMs = 0;
    this._lastDurationBroadcastMs = 0;
    this._lastRenderResult = {
      renderedObjectsCount: 0,
      lastRenderMs: 0,
      activeElements: [],
      placedCallouts: [],
      projectedObjects: [],
      particleCount: 0,
    };
    this._lastError = null;
    this._pausedByVisibility = false;
    this._unsubs = [];

    this._boundResize = () => {
      if (this._sessionActive && !this._sessionPaused) {
        this.renderCurrentFrame();
      }
    };

    this._boundVisibility = () => {
      if (typeof document === 'undefined') return;
      if (document.hidden && this._sessionActive && !this._sessionPaused) {
        this._pausedByVisibility = true;
        this.pauseSession('Page backgrounded');
      } else if (!document.hidden && this._pausedByVisibility && this._sessionActive && this._sessionPaused) {
        this._pausedByVisibility = false;
        this.resumeSession();
      }
    };
  }

  // ---- Browser Capability Detection ----

  isCanvasSupported() {
    if (this._canvas && typeof this._canvas.getContext === 'function') {
      return Boolean(this._canvas.getContext('2d'));
    }
    if (typeof document === 'undefined') {
      // Headless / test environment without DOM: assume supported unless canvas explicitly lacks 2D
      return true;
    }
    try {
      const testCanvas = document.createElement('canvas');
      return Boolean(testCanvas && typeof testCanvas.getContext === 'function' && testCanvas.getContext('2d'));
    } catch {
      return false;
    }
  }

  isFullscreenSupported() {
    if (typeof document === 'undefined') return false;
    const root = document.documentElement;
    return Boolean(
      document.fullscreenEnabled &&
        root &&
        (typeof root.requestFullscreen === 'function' || typeof root.webkitRequestFullscreen === 'function')
    );
  }

  async toggleFullscreen(containerEl) {
    if (!this.isFullscreenSupported() || !containerEl) {
      return {
        supported: false,
        active: false,
        error: 'Fullscreen preview is not supported by this browser.',
      };
    }

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return { supported: true, active: false, error: null };
      }
      if (typeof containerEl.requestFullscreen === 'function') {
        await containerEl.requestFullscreen();
      } else if (typeof containerEl.webkitRequestFullscreen === 'function') {
        containerEl.webkitRequestFullscreen();
      }
      return { supported: true, active: true, error: null };
    } catch (err) {
      return {
        supported: true,
        active: Boolean(document.fullscreenElement),
        error: err?.message || 'Unable to toggle fullscreen preview.',
      };
    }
  }

  // ---- Initialization & Lifecycle ----

  init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadPersistedSettings();
    this._attachListeners();

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', this._boundResize);
      window.addEventListener('orientationchange', this._boundResize);
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._boundVisibility);
    }

    const supported = this.isCanvasSupported();
    this.stateManager.updateSlice('ar', {
      initialized: true,
      supported,
      status: supported ? 'STANDBY' : 'UNAVAILABLE',
      settings: { ...this._settings },
      lastError: supported ? null : 'Canvas 2D is unavailable in this browser.',
    });
  }

  attachCanvas(canvas) {
    this._canvas = canvas || null;
    this.renderer.attach(this._canvas);
    const supported = this.isCanvasSupported();
    this.stateManager.updateSlice('ar', {
      supported,
      status: !supported ? 'UNAVAILABLE' : this._status,
    });
    if (this._sessionActive && !this._sessionPaused) {
      this.renderCurrentFrame();
    }
  }

  detachCanvas() {
    this.renderer.detach();
    this._canvas = null;
  }

  // ---- AR Session Manager ----

  startSession() {
    if (!this.isCanvasSupported()) {
      this._lastError = 'AR rendering requires Canvas 2D support, which is unavailable on this browser.';
      this._status = 'UNAVAILABLE';
      this.stateManager.updateSlice('ar', {
        supported: false,
        sessionActive: false,
        sessionPaused: false,
        status: 'UNAVAILABLE',
        lastError: this._lastError,
      });
      return false;
    }

    if (this._sessionActive && this._sessionPaused) {
      return this.resumeSession();
    }
    if (this._sessionActive) {
      this.renderCurrentFrame();
      return true;
    }

    const nowMs = Date.now();
    this._sessionActive = true;
    this._sessionPaused = false;
    this._status = 'ACTIVE';
    this._sessionStartedAt = new Date(nowMs).toISOString();
    this._accumulatedDurationMs = 0;
    this._segmentStartedAtMs = nowMs;
    this._activationStartedAtMs = nowMs;
    this._lastDurationBroadcastMs = nowMs;
    this._lastError = null;

    if (this._canvas && 'hidden' in this._canvas) {
      this._canvas.hidden = false;
    }

    this.renderCurrentFrame(nowMs);
    this._startLoopIfNeeded();
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.AR_SESSION_STARTED, {
      modeId: this._settings.modeId,
      startedAt: this._sessionStartedAt,
      cameraStatus: this.stateManager.getState().camera?.status || CAMERA_STATES.IDLE,
    });

    return true;
  }

  pauseSession(reason = 'User paused AR session') {
    if (!this._sessionActive || this._sessionPaused) return false;

    this._stopLoop();
    const nowMs = Date.now();
    if (this._segmentStartedAtMs > 0) {
      this._accumulatedDurationMs += Math.max(0, nowMs - this._segmentStartedAtMs);
      this._segmentStartedAtMs = 0;
    }
    this._sessionPaused = true;
    this._status = 'PAUSED';
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.AR_SESSION_PAUSED, {
      reason,
      durationMs: this._accumulatedDurationMs,
      modeId: this._settings.modeId,
    });
    return true;
  }

  resumeSession() {
    if (!this._sessionActive || !this._sessionPaused) return false;

    const nowMs = Date.now();
    this._sessionPaused = false;
    this._status = 'ACTIVE';
    this._segmentStartedAtMs = nowMs;
    this._lastDurationBroadcastMs = nowMs;

    this.renderCurrentFrame(nowMs);
    this._startLoopIfNeeded();
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.AR_SESSION_RESUMED, {
      modeId: this._settings.modeId,
      durationMs: this.getSessionDurationMs(nowMs),
    });
    return true;
  }

  stopSession(reason = 'User stopped AR session') {
    const wasActive = this._sessionActive;
    this._stopLoop();

    const nowMs = Date.now();
    const totalDurationMs = this.getSessionDurationMs(nowMs);
    this._sessionActive = false;
    this._sessionPaused = false;
    this._pausedByVisibility = false;
    this._status = this.isCanvasSupported() ? 'STANDBY' : 'UNAVAILABLE';
    this._segmentStartedAtMs = 0;
    this._accumulatedDurationMs = 0;
    this._sessionStartedAt = null;
    this._lastRenderResult = {
      renderedObjectsCount: 0,
      lastRenderMs: 0,
      activeElements: [],
      placedCallouts: [],
      projectedObjects: [],
      particleCount: 0,
    };

    if (this._canvas) {
      this.renderer.clear(this._canvas);
      if ('hidden' in this._canvas) {
        this._canvas.hidden = true;
      }
    }

    this._syncState();

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.AR_SESSION_STOPPED, {
        reason,
        durationMs: totalDurationMs,
        modeId: this._settings.modeId,
      });
    }
    return true;
  }

  getSessionDurationMs(nowMs = Date.now()) {
    if (!this._sessionActive) return 0;
    if (this._sessionPaused || this._segmentStartedAtMs <= 0) {
      return this._accumulatedDurationMs;
    }
    return this._accumulatedDurationMs + Math.max(0, nowMs - this._segmentStartedAtMs);
  }

  getSessionSummary() {
    const state = this.stateManager.getState();
    const modeDef = AR_INTERFACE_MODES[this._settings.modeId] || AR_INTERFACE_MODES.standard;
    return {
      status: this._status,
      active: this._sessionActive,
      paused: this._sessionPaused,
      modeId: this._settings.modeId,
      modeLabel: modeDef.label,
      durationMs: this.getSessionDurationMs(),
      activeElements: [...this._lastRenderResult.activeElements],
      renderedObjectsCount: this._lastRenderResult.renderedObjectsCount,
      cameraStatus: state.camera?.status || CAMERA_STATES.IDLE,
      hiddenPanelCount: this._hiddenPanelIds.size,
    };
  }

  // ---- AR Modes & Configuration ----

  applyMode(modeId) {
    if (!VALID_MODE_IDS.has(modeId)) return false;

    const prevMode = this._settings.modeId;
    if (modeId === 'custom') {
      this._settings = validateARSettings({ ...this._customSettings, modeId: 'custom' });
    } else {
      const preset = AR_INTERFACE_MODES[modeId].settings;
      this._settings = validateARSettings({
        ...preset,
        // Preserve user's reducedMotion preference and custom annotation across modes
        reducedMotion: this._settings.reducedMotion,
        customAnnotation: this._settings.customAnnotation,
        modeId,
      });
    }

    this._persistSettings();
    this._syncState();

    if (this._sessionActive && !this._sessionPaused) {
      this.renderCurrentFrame();
      this._startLoopIfNeeded();
    }

    this.eventManager.emit(SYSTEM_EVENTS.AR_MODE_CHANGED, {
      previousMode: prevMode,
      modeId: this._settings.modeId,
      label: AR_INTERFACE_MODES[this._settings.modeId]?.label || this._settings.modeId,
    });
    this.eventManager.emit(SYSTEM_EVENTS.AR_SETTINGS_UPDATED, {
      settings: { ...this._settings },
    });
    return true;
  }

  updateSettings(patch = {}) {
    if (!patch || typeof patch !== 'object') return this._settings;

    const nextRaw = {
      ...this._settings,
      ...patch,
    };

    // If modifying visual parameters without explicitly naming a preset, transition to custom mode
    const keys = Object.keys(patch);
    const visualKeysChanged = keys.some((k) => k !== 'modeId' && k !== 'reducedMotion' && k !== 'customAnnotation');
    if (!('modeId' in patch) && visualKeysChanged && this._settings.modeId !== 'custom') {
      nextRaw.modeId = 'custom';
    }

    this._settings = validateARSettings(nextRaw);
    if (this._settings.modeId === 'custom') {
      this._customSettings = validateARSettings({ ...this._settings, modeId: 'custom' });
    }

    this._persistSettings();
    this._syncState();

    if (this._sessionActive && !this._sessionPaused) {
      this.renderCurrentFrame();
      if (this._needsContinuousAnimation()) {
        this._startLoopIfNeeded();
      } else {
        this._stopLoop();
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.AR_SETTINGS_UPDATED, {
      settings: { ...this._settings },
    });
    return { ...this._settings };
  }

  saveCustomMode() {
    this._settings = validateARSettings({ ...this._settings, modeId: 'custom' });
    this._customSettings = validateARSettings({ ...this._settings, modeId: 'custom' });
    this._persistSettings(true);
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.AR_SETTINGS_UPDATED, {
      settings: { ...this._settings },
      savedCustom: true,
    });
    return { ...this._customSettings };
  }

  resetToDefaults() {
    const prevMode = this._settings.modeId;
    this._settings = validateARSettings(DEFAULT_AR_SETTINGS);
    this._hiddenPanelIds.clear();
    this._persistSettings();
    this._syncState();

    if (this._sessionActive && !this._sessionPaused) {
      this.renderCurrentFrame();
      if (!this._needsContinuousAnimation()) {
        this._stopLoop();
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.AR_MODE_CHANGED, {
      previousMode: prevMode,
      modeId: this._settings.modeId,
      label: AR_INTERFACE_MODES.standard.label,
    });
    this.eventManager.emit(SYSTEM_EVENTS.AR_SETTINGS_UPDATED, {
      settings: { ...this._settings },
      reset: true,
    });
    return { ...this._settings };
  }

  // ---- Individual Floating Panel Visibility ----

  hideObjectPanel(objectId) {
    if (!objectId) return false;
    this._hiddenPanelIds.add(String(objectId));
    this._syncState();
    if (this._sessionActive && !this._sessionPaused) {
      this.renderCurrentFrame();
    }
    return true;
  }

  showObjectPanel(objectId) {
    if (!objectId) return false;
    const removed = this._hiddenPanelIds.delete(String(objectId));
    if (removed) {
      this._syncState();
      if (this._sessionActive && !this._sessionPaused) {
        this.renderCurrentFrame();
      }
    }
    return removed;
  }

  restoreHiddenPanels() {
    this._hiddenPanelIds.clear();
    this._syncState();
    if (this._sessionActive && !this._sessionPaused) {
      this.renderCurrentFrame();
    }
  }

  // ---- Frame Rendering ----

  renderCurrentFrame(nowMs = Date.now()) {
    if (!this._sessionActive || this._sessionPaused) {
      return this._lastRenderResult;
    }

    const state = this.stateManager.getState();
    const objects = this._gatherLiveObjects(state);
    const cam = state.camera || {};
    const selectedIds = Array.isArray(state.selection?.selectedIds) ? state.selection.selectedIds : [];

    const sourceWidth = cam.resolution?.width || state.recognition?.lastImageDimensions?.width || 640;
    const sourceHeight = cam.resolution?.height || state.recognition?.lastImageDimensions?.height || 480;
    const previewWidth =
      this._canvas?.clientWidth ||
      this._canvas?.width ||
      state.overlay?.canvasSize?.width ||
      640;
    const previewHeight =
      this._canvas?.clientHeight ||
      this._canvas?.height ||
      state.overlay?.canvasSize?.height ||
      360;

    const globalReducedMotion = Boolean(state.settings?.reducedMotion);
    const effectiveReducedMotion = globalReducedMotion || Boolean(this._settings.reducedMotion);
    const performanceProfile = state.performance?.profileId || 'balanced';
    const elapsedMs = Math.max(0, nowMs - this._activationStartedAtMs);
    const activationProgress = effectiveReducedMotion
      ? 1
      : Math.min(1, elapsedMs / ACTIVATION_DURATION_MS);

    const result = this.renderer.renderFrame(this._canvas, {
      objects,
      selectedIds,
      hiddenPanelIds: Array.from(this._hiddenPanelIds),
      sourceWidth,
      sourceHeight,
      previewWidth,
      previewHeight,
      dpr: getCappedDevicePixelRatio(performanceProfile === 'performance' ? 1.5 : 2),
      mirrored: cam.facingMode === 'user',
      fit: 'cover',
      settings: this._settings,
      reducedMotion: effectiveReducedMotion,
      performanceProfile,
      elapsedMs,
      activationProgress,
    });

    this._lastRenderResult = result;
    return result;
  }

  // ---- Internal Helpers ----

  _gatherLiveObjects(state) {
    const trk = state.tracking || {};
    const recog = state.recognition || {};
    const camActive = state.camera?.status === CAMERA_STATES.ACTIVE;
    const activeFilter = state.selection?.activeCategoryFilter || 'all';

    let pool = [];
    if (trk.config?.enabled && trk.active && Array.isArray(trk.records) && trk.records.length > 0) {
      pool = trk.records.filter((r) => r.status !== TRACKING_STATUSES.EXPIRED);
    } else if (camActive && recog.activeInputType === 'live-camera' && Array.isArray(recog.objects)) {
      pool = recog.objects;
    }

    return filterObjectsByCategory(pool, activeFilter);
  }

  _needsContinuousAnimation() {
    const state = this.stateManager.getState();
    const reduced = Boolean(state.settings?.reducedMotion || this._settings.reducedMotion);
    if (reduced) return false;
    return Boolean(
      this._settings.showEffects &&
        (this._settings.showScanAnimation ||
          this._settings.showParticles ||
          this._settings.showMarkers)
    );
  }

  _startLoopIfNeeded() {
    if (this._rafId !== null) return;
    if (typeof requestAnimationFrame !== 'function') return;
    if (!this._needsContinuousAnimation()) return;

    const tick = (frameTime) => {
      if (!this._sessionActive || this._sessionPaused) {
        this._rafId = null;
        return;
      }

      const profile = this.stateManager.getState().performance?.profileId || 'balanced';
      const minInterval = FRAME_INTERVAL_BY_PROFILE[profile] || FRAME_INTERVAL_BY_PROFILE.balanced;

      if (frameTime - this._lastFrameTimeMs >= minInterval) {
        this._lastFrameTimeMs = frameTime;
        const nowMs = Date.now();
        this.renderCurrentFrame(nowMs);

        // Broadcast duration & telemetry at most once per second to avoid noisy state churn
        if (nowMs - this._lastDurationBroadcastMs >= 1000) {
          this._lastDurationBroadcastMs = nowMs;
          this._syncState();
        }
      }

      if (this._needsContinuousAnimation()) {
        this._rafId = requestAnimationFrame(tick);
      } else {
        this._rafId = null;
      }
    };

    this._rafId = requestAnimationFrame(tick);
  }

  _stopLoop() {
    if (this._rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this._rafId);
    }
    this._rafId = null;
  }

  _attachListeners() {
    const refreshIfActive = () => {
      if (this._sessionActive && !this._sessionPaused) {
        this.renderCurrentFrame();
        this._syncState();
      }
    };

    const eventsToRefresh = [
      SYSTEM_EVENTS.CAMERA_STARTED,
      SYSTEM_EVENTS.CAMERA_SWITCHED,
      SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED,
      SYSTEM_EVENTS.RECOGNITION_COMPLETED,
      SYSTEM_EVENTS.RECOGNITION_STOPPED,
      SYSTEM_EVENTS.TRACKING_RECORD_CREATED,
      SYSTEM_EVENTS.TRACKING_RECORD_UPDATED,
      SYSTEM_EVENTS.TRACKING_RECORD_MISSING,
      SYSTEM_EVENTS.TRACKING_RECORD_REACQUIRED,
      SYSTEM_EVENTS.TRACKING_RECORD_EXPIRED,
      SYSTEM_EVENTS.TRACKING_STOPPED,
      SYSTEM_EVENTS.SELECTION_CHANGED,
      SYSTEM_EVENTS.SELECTION_CLEARED,
      SYSTEM_EVENTS.SELECTION_EXPIRED,
      SYSTEM_EVENTS.SELECTION_FILTER_CHANGED,
      SYSTEM_EVENTS.SETTINGS_UPDATED,
    ].filter(Boolean);

    for (const evt of eventsToRefresh) {
      this._unsubs.push(this.eventManager.on(evt, refreshIfActive));
    }

    // Handle camera interruptions gracefully without crashing
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.CAMERA_STOPPED, () => {
        if (this._sessionActive) {
          this.renderCurrentFrame();
          this._syncState();
        }
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.CAMERA_ERROR, () => {
        if (this._sessionActive && !this._sessionPaused) {
          this.pauseSession('Camera interruption');
        }
      })
    );
  }

  _loadPersistedSettings() {
    if (!this.storageService) return;
    try {
      const saved = this.storageService.getLocal(STORAGE_KEYS.AR_SETTINGS, null);
      if (saved && typeof saved === 'object') {
        this._settings = validateARSettings(saved);
      }
      const savedCustom = this.storageService.getLocal(STORAGE_KEYS.AR_CUSTOM_MODE, null);
      if (savedCustom && typeof savedCustom === 'object') {
        this._customSettings = validateARSettings({ ...savedCustom, modeId: 'custom' });
      }
    } catch {
      // Fallback cleanly to defaults
    }
  }

  _persistSettings(saveCustom = false) {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.AR_SETTINGS, this._settings);
      if (saveCustom || this._settings.modeId === 'custom') {
        this.storageService.setLocal(STORAGE_KEYS.AR_CUSTOM_MODE, this._customSettings);
      }
    } catch {
      // Non-fatal if storage quota/private mode blocks writes
    }
  }

  _syncState() {
    this.stateManager.updateSlice('ar', {
      initialized: this._initialized,
      sessionActive: this._sessionActive,
      sessionPaused: this._sessionPaused,
      status: this._status,
      sessionStartedAt: this._sessionStartedAt,
      sessionDurationMs: this.getSessionDurationMs(),
      activeElements: [...this._lastRenderResult.activeElements],
      hiddenPanelIds: Array.from(this._hiddenPanelIds),
      renderedObjectsCount: this._lastRenderResult.renderedObjectsCount,
      lastRenderMs: this._lastRenderResult.lastRenderMs,
      supported: this.isCanvasSupported(),
      settings: { ...this._settings },
      lastError: this._lastError,
    });
  }

  destroy() {
    this.stopSession('Engine destroyed');
    for (const unsub of this._unsubs) {
      if (typeof unsub === 'function') unsub();
    }
    this._unsubs = [];

    if (typeof window !== 'undefined') {
      window.removeEventListener('resize', this._boundResize);
      window.removeEventListener('orientationchange', this._boundResize);
    }
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._boundVisibility);
    }

    this.detachCanvas();
    this._initialized = false;
  }
}
