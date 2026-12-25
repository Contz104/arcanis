/**
 * ARCANIS — The Arcane Vision Engine
 * Visual Perception Manager (Phase 03 — Milestone 01)
 *
 * Orchestrates:
 * - Real-time local camera visual processing (reusing active CameraManager stream)
 * - Local uploaded image visual processing & PNG export (zero cloud uploads)
 * - 8 Visual Processing Profiles + custom profile persistence in LocalStorage
 * - 3 Performance Modes (Performance / Balanced / Quality) with anti-duplicate loop guards
 * - Exposes processed frames cleanly while preserving raw #camera-video untouched
 */

import {
  DEFAULT_PERCEPTION_SETTINGS,
  PERCEPTION_PERFORMANCE_PROFILES,
  PERCEPTION_PRESETS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import {
  VisualProcessingEngine,
  getPerceptionPerformanceProfile,
  validatePerceptionSettings,
} from './visual-processing-engine.js';

export const MODULE_META = Object.freeze({
  name: 'VisualPerceptionManager',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
]);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export class VisualPerceptionManager {
  /**
   * @param {{
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   processingEngine?: VisualProcessingEngine,
   * }} deps
   */
  constructor({ cameraManager, storageService = null, stateManager, eventManager, processingEngine = null }) {
    this.cameraManager = cameraManager;
    this.storageService = storageService;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.engine = processingEngine || new VisualProcessingEngine();

    this._videoEl = null;
    this._liveOutputCanvas = null;
    this._originalImageCanvas = null;
    this._processedImageCanvas = null;

    this._initialized = false;
    this._settings = validatePerceptionSettings(DEFAULT_PERCEPTION_SETTINGS);
    this._customPresetSettings = validatePerceptionSettings({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'custom',
    });
    this._performanceMode = 'balanced';

    this._liveActive = false;
    this._livePaused = false;
    this._inFlight = false;
    this._loopToken = 0;
    this._timerId = null;

    this._uploadedImage = null;
    this._uploadedObjectUrl = null;
    this._lastProcessingMs = 0;
    this._effectiveFps = 0;
    this._lastFrameTimestamp = 0;
    this._processingResolution = { width: 0, height: 0 };
    this._lastError = null;
    this._unsubs = [];

    this._boundVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && this._liveActive) {
        this.stopLiveProcessing('backgrounded');
      }
    };
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadPersistedPreferences();

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.CAMERA_STOPPED, ({ reason } = {}) => {
        if (this._liveActive || this._livePaused) {
          this.stopLiveProcessing(reason === 'user' ? 'camera-stopped' : 'camera-interrupted');
        }
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.CAMERA_ERROR, () => {
        if (this._liveActive || this._livePaused) {
          this.stopLiveProcessing('camera-error');
        }
      })
    );

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._boundVisibility);
    }

    this._syncState({ status: 'IDLE' });
  }

  /**
   * Attach DOM elements from VisualPerceptionView without creating extra camera streams.
   */
  attachElements({
    videoEl = null,
    liveOutputCanvas = null,
    originalImageCanvas = null,
    processedImageCanvas = null,
  } = {}) {
    this._videoEl = videoEl;
    this._liveOutputCanvas = liveOutputCanvas;
    this._originalImageCanvas = originalImageCanvas;
    this._processedImageCanvas = processedImageCanvas;
  }

  // ---- Processing Settings, Filters & Profiles ----

  getSettings() {
    return {
      ...this._settings,
      customTint: { ...this._settings.customTint },
    };
  }

  /**
   * Update one or more visual processing parameters, persist locally, and refresh live/uploaded preview.
   * @param {Partial<typeof DEFAULT_PERCEPTION_SETTINGS>} patch
   */
  updateSettings(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getSettings();
    const prevFilter = this._settings.filterId;
    const merged = {
      ...this._settings,
      ...patch,
      customTint: {
        ...this._settings.customTint,
        ...(patch.customTint || {}),
      },
    };
    if (!patch.presetId) {
      merged.presetId = 'custom';
    }

    this._settings = validatePerceptionSettings(merged);
    this._persistSettings();
    this._syncState();

    if (this._settings.filterId !== prevFilter) {
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_FILTER_CHANGED, {
        filterId: this._settings.filterId,
        intensity: this._settings.filterIntensity,
      });
    }

    this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROCESSING_UPDATED, {
      settings: this.getSettings(),
    });

    if (this._uploadedImage) {
      this.reprocessUploadedImage();
    }
    return this.getSettings();
  }

  /**
   * Select one of the 8 official Visual Processing Profiles.
   * @param {string} presetId
   */
  applyPreset(presetId) {
    let targetSettings = null;
    if (presetId === 'custom') {
      targetSettings = { ...this._customPresetSettings, presetId: 'custom' };
    } else if (PERCEPTION_PRESETS[presetId]) {
      targetSettings = { ...PERCEPTION_PRESETS[presetId].settings, presetId };
    } else {
      return { ok: false, error: `Unknown visual preset "${presetId}".` };
    }

    const prevFilter = this._settings.filterId;
    this._settings = validatePerceptionSettings(targetSettings);
    this._persistSettings();
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROFILE_CHANGED, {
      presetId: this._settings.presetId,
      performanceMode: this._performanceMode,
    });
    if (this._settings.filterId !== prevFilter) {
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_FILTER_CHANGED, {
        filterId: this._settings.filterId,
        intensity: this._settings.filterIntensity,
      });
    }

    if (this._uploadedImage) {
      this.reprocessUploadedImage();
    }
    return { ok: true, settings: this.getSettings() };
  }

  /**
   * Save current parameters as the user's persisted Custom Profile.
   */
  saveCustomPreset() {
    this._customPresetSettings = validatePerceptionSettings({
      ...this._settings,
      presetId: 'custom',
    });
    this._settings = { ...this._customPresetSettings, customTint: { ...this._customPresetSettings.customTint } };

    if (this.storageService) {
      try {
        this.storageService.setLocal(STORAGE_KEYS.PERCEPTION_CUSTOM_PRESET, this._customPresetSettings);
      } catch {
        // Graceful fallback
      }
    }
    this._persistSettings();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROFILE_CHANGED, {
      presetId: 'custom',
      saved: true,
    });
    return this.getSettings();
  }

  /**
   * Reset all enhancements, filters, edge detection, and clarity controls back to Natural View.
   */
  resetSettings({ restoreCustom = false } = {}) {
    this._settings = validatePerceptionSettings(DEFAULT_PERCEPTION_SETTINGS);
    if (restoreCustom) {
      this._customPresetSettings = validatePerceptionSettings({
        ...DEFAULT_PERCEPTION_SETTINGS,
        presetId: 'custom',
      });
      if (this.storageService) {
        try {
          this.storageService.removeLocal(STORAGE_KEYS.PERCEPTION_CUSTOM_PRESET);
        } catch {
          // Ignore
        }
      }
    }

    this._persistSettings();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_SETTINGS_RESET, {
      restoreCustom,
      timestamp: new Date().toISOString(),
    });

    if (this._uploadedImage) {
      this.reprocessUploadedImage();
    }
    return this.getSettings();
  }

  /**
   * Switch live visual processing performance mode: performance | balanced | quality.
   * @param {string} modeId
   */
  setPerformanceMode(modeId) {
    if (!PERCEPTION_PERFORMANCE_PROFILES[modeId]) return false;
    this._performanceMode = modeId;
    this._persistSettings();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROFILE_CHANGED, {
      presetId: this._settings.presetId,
      performanceMode: this._performanceMode,
    });
    return true;
  }

  // ---- Live Camera Visual Processing ----

  startLiveProcessing() {
    if (this._liveActive && !this._livePaused) return true;

    if (!this.cameraManager.isActive()) {
      const msg = 'Start the Camera first before activating Enhanced Visual Perception.';
      this._lastError = msg;
      this._syncState({ status: 'IDLE' });
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, { message: msg, variant: 'warn' });
      return false;
    }

    this._liveActive = true;
    this._livePaused = false;
    this._lastError = null;
    this._lastFrameTimestamp = 0;
    const token = ++this._loopToken;

    if (this._liveOutputCanvas) {
      this._liveOutputCanvas.hidden = false;
    }

    this._syncState({ status: 'LIVE PROCESSING' });
    this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_STARTED, {
      mode: 'live-camera',
      performanceMode: this._performanceMode,
      presetId: this._settings.presetId,
    });

    this._scheduleLiveFrame(token);
    return true;
  }

  pauseLiveProcessing() {
    if (!this._liveActive || this._livePaused) return false;
    this._livePaused = true;
    this._clearTimer();
    this._syncState({ status: 'PAUSED' });
    return true;
  }

  resumeLiveProcessing() {
    if (!this._liveActive || !this._livePaused) return false;
    if (!this.cameraManager.isActive()) {
      this.stopLiveProcessing('camera-inactive');
      return false;
    }
    this._livePaused = false;
    const token = ++this._loopToken;
    this._syncState({ status: 'LIVE PROCESSING' });
    this._scheduleLiveFrame(token);
    return true;
  }

  stopLiveProcessing(reason = 'user') {
    const wasActive = this._liveActive || this._livePaused;
    this._liveActive = false;
    this._livePaused = false;
    this._inFlight = false;
    this._loopToken += 1;
    this._clearTimer();
    this._effectiveFps = 0;

    if (this._liveOutputCanvas) {
      const ctx = this._liveOutputCanvas.getContext?.('2d');
      if (ctx) ctx.clearRect(0, 0, this._liveOutputCanvas.width, this._liveOutputCanvas.height);
      this._liveOutputCanvas.hidden = true;
    }

    this._syncState({ status: 'IDLE' });

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_STOPPED, {
        reason,
        timestamp: new Date().toISOString(),
      });
    }
  }

  _scheduleLiveFrame(token) {
    if (!this._liveActive || this._livePaused || token !== this._loopToken) return;
    const perf = getPerceptionPerformanceProfile(this._performanceMode);
    this._clearTimer();
    this._timerId = setTimeout(() => {
      this._processSingleCameraFrame(token);
    }, perf.intervalMs);
  }

  _processSingleCameraFrame(token) {
    if (!this._liveActive || this._livePaused || token !== this._loopToken) return;
    if (!this.cameraManager.isActive()) {
      this.stopLiveProcessing('camera-lost');
      return;
    }
    if (this._inFlight) {
      this._scheduleLiveFrame(token);
      return;
    }

    this._inFlight = true;
    try {
      const video = this._videoEl || (typeof document !== 'undefined' ? document.getElementById('camera-video') : null);
      if (!video || !this._liveOutputCanvas) {
        throw new Error('Camera preview or perception output canvas is unavailable.');
      }

      const perf = getPerceptionPerformanceProfile(this._performanceMode);
      const cam = this.stateManager.getSlice('camera');
      const res = this.engine.processSourceToCanvas(video, this._liveOutputCanvas, this._settings, {
        maxDimension: perf.maxDimension,
        mirrored: Boolean(cam.isMirrored),
      });

      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (this._lastFrameTimestamp > 0) {
        const dt = Math.max(1, now - this._lastFrameTimestamp);
        this._effectiveFps = Number((1000 / dt).toFixed(1));
      }
      this._lastFrameTimestamp = now;
      this._lastProcessingMs = res.durationMs;
      this._processingResolution = { width: res.width, height: res.height };
      this._lastError = null;
      this._syncState({ status: 'LIVE PROCESSING' });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._lastError = msg;
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROCESSING_FAILED, {
        mode: 'live-camera',
        error: msg,
      });
      this._syncState({ status: 'ERROR' });
    } finally {
      this._inFlight = false;
      if (this._liveActive && !this._livePaused && token === this._loopToken) {
        this._scheduleLiveFrame(token);
      }
    }
  }

  // ---- Uploaded Image Visual Processing ----

  validateImageFile(file) {
    if (!file || typeof file !== 'object') {
      return { ok: false, error: 'No image file selected.' };
    }
    if (!ALLOWED_IMAGE_MIMES.has(file.type)) {
      return {
        ok: false,
        error: `Unsupported image format "${file.type || 'unknown'}". Use JPEG, PNG, WebP, GIF, or BMP.`,
      };
    }
    if (typeof file.size === 'number' && file.size <= 0) {
      return { ok: false, error: 'Selected image file is empty (0 bytes).' };
    }
    if (typeof file.size === 'number' && file.size > MAX_UPLOAD_BYTES) {
      return { ok: false, error: 'Image exceeds the 15 MB local processing limit.' };
    }
    return { ok: true };
  }

  async loadUploadedImage(file) {
    const check = this.validateImageFile(file);
    if (!check.ok) {
      this._lastError = check.error;
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROCESSING_FAILED, {
        mode: 'image-upload',
        error: check.error,
      });
      return { ok: false, error: check.error };
    }

    this.clearUploadedImage();

    try {
      const objectUrl = URL.createObjectURL(file);
      this._uploadedObjectUrl = objectUrl;

      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Selected image appears corrupted or cannot be decoded.'));
        el.src = objectUrl;
      });

      this._uploadedImage = img;
      this._lastError = null;
      this._renderOriginalUploadedImage(img);
      this.reprocessUploadedImage();

      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_IMAGE_LOADED, {
        width: img.naturalWidth,
        height: img.naturalHeight,
        timestamp: new Date().toISOString(),
      });

      return { ok: true, width: img.naturalWidth, height: img.naturalHeight };
    } catch (error) {
      this.clearUploadedImage();
      const msg = error instanceof Error ? error.message : String(error);
      this._lastError = msg;
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROCESSING_FAILED, {
        mode: 'image-upload',
        error: msg,
      });
      return { ok: false, error: msg };
    }
  }

  reprocessUploadedImage() {
    if (!this._uploadedImage || !this._processedImageCanvas) return { ok: false };
    try {
      const perf = getPerceptionPerformanceProfile(this._performanceMode);
      const maxDim = Math.max(perf.maxDimension, 960);
      const res = this.engine.processSourceToCanvas(
        this._uploadedImage,
        this._processedImageCanvas,
        this._settings,
        { maxDimension: maxDim, mirrored: false }
      );
      this._lastProcessingMs = res.durationMs;
      this._processingResolution = { width: res.width, height: res.height };
      this._lastError = null;
      this._syncState();
      return { ok: true, ...res };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._lastError = msg;
      this.eventManager.emit(SYSTEM_EVENTS.PERCEPTION_PROCESSING_FAILED, {
        mode: 'image-upload',
        error: msg,
      });
      this._syncState();
      return { ok: false, error: msg };
    }
  }

  /**
   * Export the locally processed uploaded image as a downloadable PNG data URL.
   */
  exportProcessedImageDataUrl() {
    if (!this._uploadedImage || !this._processedImageCanvas || typeof this._processedImageCanvas.toDataURL !== 'function') {
      return null;
    }
    try {
      return this._processedImageCanvas.toDataURL('image/png');
    } catch {
      return null;
    }
  }

  clearUploadedImage() {
    if (this._uploadedObjectUrl) {
      try {
        URL.revokeObjectURL(this._uploadedObjectUrl);
      } catch {
        // Ignore
      }
      this._uploadedObjectUrl = null;
    }
    this._uploadedImage = null;

    for (const c of [this._originalImageCanvas, this._processedImageCanvas]) {
      if (c && typeof c.getContext === 'function') {
        const ctx = c.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, c.width, c.height);
      }
    }
    this._syncState();
  }

  /**
   * Clean cross-module interface exposing the latest processed canvas & metadata.
   */
  getProcessedFrame() {
    return {
      liveCanvas: this._liveActive ? this._liveOutputCanvas : null,
      uploadedCanvas: this._uploadedImage ? this._processedImageCanvas : null,
      ...this.engine.getLastProcessedFrame(),
    };
  }

  destroy() {
    this.stopLiveProcessing('destroy');
    this.clearUploadedImage();
    this.engine.dispose();
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._boundVisibility);
    }
    this._initialized = false;
  }

  _renderOriginalUploadedImage(img) {
    const canvas = this._originalImageCanvas;
    if (!canvas || typeof canvas.getContext !== 'function') return;
    const perf = getPerceptionPerformanceProfile(this._performanceMode);
    const maxDim = Math.max(perf.maxDimension, 960);
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const w = Math.max(4, Math.round(img.naturalWidth * scale));
    const h = Math.max(4, Math.round(img.naturalHeight * scale));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
    }
  }

  _loadPersistedPreferences() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.PERCEPTION_SETTINGS, null);
    if (saved && typeof saved === 'object') {
      if (saved.settings) {
        this._settings = validatePerceptionSettings(saved.settings);
      }
      if (PERCEPTION_PERFORMANCE_PROFILES[saved.performanceMode]) {
        this._performanceMode = saved.performanceMode;
      }
    }
    const savedCustom = this.storageService.getLocal(STORAGE_KEYS.PERCEPTION_CUSTOM_PRESET, null);
    if (savedCustom && typeof savedCustom === 'object') {
      this._customPresetSettings = validatePerceptionSettings({ ...savedCustom, presetId: 'custom' });
    }
  }

  _persistSettings() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.PERCEPTION_SETTINGS, {
        schemaVersion: 1,
        performanceMode: this._performanceMode,
        settings: this._settings,
      });
    } catch {
      // Graceful fallback
    }
  }

  _syncState(patch = {}) {
    const current = this.stateManager.getSlice('perception');
    this.stateManager.updateSlice('perception', {
      ...current,
      initialized: this._initialized,
      liveActive: this._liveActive,
      livePaused: this._livePaused,
      performanceMode: this._performanceMode,
      processingResolution: { ...this._processingResolution },
      lastProcessingMs: this._lastProcessingMs,
      effectiveFps: this._effectiveFps,
      hasUploadedImage: Boolean(this._uploadedImage),
      uploadedDimensions: this._uploadedImage
        ? { width: this._uploadedImage.naturalWidth || 0, height: this._uploadedImage.naturalHeight || 0 }
        : { width: 0, height: 0 },
      settings: this.getSettings(),
      lastError: this._lastError,
      ...patch,
    });
  }

  _clearTimer() {
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
  }
}
