/**
 * ARCANIS — The Arcane Vision Engine
 * Visual Recognition Manager (Phase 02 — Milestone 02)
 *
 * Coordinates:
 * - Real-time camera object recognition reusing the active CameraManager stream
 * - Local image upload validation, preview rendering & object detection
 * - Throttled inference intervals governed by Performance/Balanced/Quality profiles
 * - Start, Pause, Resume, Stop lifecycle with zero duplicate processing loops
 * - Non-sensitive IndexedDB recognition history (never stores raw video or images)
 */

import {
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { getCappedDevicePixelRatio } from '../utils/performance.js';
import { getRecognitionProfile } from './object-detector.js';
import { DetectionOverlay } from '../rendering/detection-overlay.js';

export const MODULE_META = Object.freeze({
  name: 'VisualRecognitionManager',
  milestone: 'Phase 02 — Milestone 02',
  implemented: true,
});

const ALLOWED_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
]);
const MAX_UPLOAD_BYTES = 15 * 1024 * 1024; // 15 MB safety cap

export class VisualRecognitionManager {
  /**
   * @param {{
   *   objectDetector: import('./object-detector.js').ObjectDetectionEngine,
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   storageService: import('../services/storage-service.js').StorageService,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   overlay?: DetectionOverlay,
   * }} deps
   */
  constructor({ objectDetector, cameraManager, storageService, stateManager, eventManager, overlay }) {
    this.detector = objectDetector;
    this.cameraManager = cameraManager;
    this.storageService = storageService;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.overlay = overlay || new DetectionOverlay();

    this._liveCanvas = null;
    this._uploadCanvas = null;
    this._videoEl = null;

    this._running = false;
    this._paused = false;
    this._inFlight = false;
    this._loopToken = 0;
    this._timerId = null;

    // Track live session stats so we save ONE concise summary on stop (no per-frame spam)
    this._liveSessionSummary = null;
    this._activeUploadObjectUrl = null;
    this._loadedUploadImage = null;

    this._boundVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && this._running) {
        this.stopCameraRecognition('backgrounded');
      }
    };
  }

  /**
   * Initialize manager, subscribe to camera stop events, and load stored recognition history.
   */
  async init() {
    this.eventManager.on(SYSTEM_EVENTS.CAMERA_STOPPED, () => {
      if (this._running || this._paused) {
        this.stopCameraRecognition('camera-stopped');
      }
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._boundVisibility);
    }

    await this.loadHistory();
  }

  /**
   * Attach DOM canvas/video references from RecognitionView.
   */
  attachElements({ videoEl = null, liveCanvas = null, uploadCanvas = null } = {}) {
    this._videoEl = videoEl;
    this._liveCanvas = liveCanvas;
    this._uploadCanvas = uploadCanvas;
  }

  /**
   * Explicitly initialize the MediaPipe ObjectDetector model on demand.
   */
  async initializeModel(runningMode = 'IMAGE') {
    const profileId = this.stateManager.getSlice('performance').profileId;
    this.stateManager.updateSlice('recognition', {
      status: RECOGNITION_STATUSES.LOADING_MODEL,
      modelStatus: SERVICE_STATUS.INITIALIZING,
      error: null,
    });

    const res = await this.detector.initModel({ runningMode, profileId });
    if (res.ok) {
      this.stateManager.updateSlice('recognition', {
        status: RECOGNITION_STATUSES.MODEL_READY,
        modelStatus: SERVICE_STATUS.READY,
        error: null,
      });
      this.stateManager.updateSlice('system', {
        visionEngineStatus: SERVICE_STATUS.READY,
      });
      return { ok: true };
    }

    this.stateManager.updateSlice('recognition', {
      status: RECOGNITION_STATUSES.ERROR,
      modelStatus: SERVICE_STATUS.ERROR,
      error: res.error,
    });
    this.stateManager.updateSlice('system', {
      visionEngineStatus: SERVICE_STATUS.ERROR,
    });
    this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_FAILED, {
      inputType: 'model-init',
      error: res.error,
    });
    return { ok: false, error: res.error };
  }

  // ---- Real-Time Camera Recognition ----

  /**
   * Start throttled real-time object recognition on the existing active CameraManager stream.
   */
  async startCameraRecognition() {
    if (this._running && !this._paused) return true;

    if (!this.cameraManager.isActive()) {
      const msg = 'Start the camera first before activating live object recognition.';
      this.stateManager.updateSlice('recognition', { error: msg });
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, { message: msg, variant: 'warn' });
      return false;
    }

    if (!this.detector.isModelReady()) {
      const loaded = await this.initializeModel('VIDEO');
      if (!loaded.ok) return false;
    } else {
      const profileId = this.stateManager.getSlice('performance').profileId;
      await this.detector.configure({ runningMode: 'VIDEO', profileId });
    }

    // Re-verify camera is still active after async model load
    if (!this.cameraManager.isActive()) {
      return false;
    }

    this._running = true;
    this._paused = false;
    const token = ++this._loopToken;
    this._liveSessionSummary = {
      startedAt: new Date().toISOString(),
      framesProcessed: 0,
      maxObjects: 0,
      categories: new Set(),
      totalDurationMs: 0,
      model: null,
    };

    this.stateManager.updateSlice('recognition', {
      status: RECOGNITION_STATUSES.RUNNING,
      activeInputType: 'live-camera',
      error: null,
    });

    this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_STARTED, {
      inputType: 'live-camera',
      profileId: this.stateManager.getSlice('performance').profileId,
    });

    this._scheduleNextFrame(token);
    return true;
  }

  pauseCameraRecognition() {
    if (!this._running || this._paused) return false;
    this._paused = true;
    this._clearTimer();

    this.stateManager.updateSlice('recognition', {
      status: RECOGNITION_STATUSES.PAUSED,
    });
    this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_PAUSED, { inputType: 'live-camera' });
    return true;
  }

  resumeCameraRecognition() {
    if (!this._running || !this._paused) return false;
    if (!this.cameraManager.isActive()) {
      this.stopCameraRecognition('camera-inactive');
      return false;
    }

    this._paused = false;
    const token = ++this._loopToken;
    this.stateManager.updateSlice('recognition', {
      status: RECOGNITION_STATUSES.RUNNING,
      error: null,
    });
    this._scheduleNextFrame(token);
    return true;
  }

  stopCameraRecognition(reason = 'user') {
    const wasActive = this._running || this._paused;
    this._running = false;
    this._paused = false;
    this._inFlight = false;
    this._loopToken += 1;
    this._clearTimer();
    this.overlay.clear(this._liveCanvas);

    if (wasActive && this._liveSessionSummary && this._liveSessionSummary.framesProcessed > 0) {
      const avgDuration = Number(
        (this._liveSessionSummary.totalDurationMs / this._liveSessionSummary.framesProcessed).toFixed(1)
      );
      void this._saveHistoryRecord({
        recognitionId: `rec-live-${Date.now()}`,
        timestamp: new Date().toISOString(),
        inputType: 'live-camera',
        categories: Array.from(this._liveSessionSummary.categories).map((c) => ({ category: c })),
        objectCount: this._liveSessionSummary.maxObjects,
        model: this._liveSessionSummary.model || this.detector.getModelStatus().modelInfo,
        processingDurationMs: avgDuration,
        summary: `Live session (${this._liveSessionSummary.framesProcessed} frames, peak ${this._liveSessionSummary.maxObjects} object(s)).`,
      });
    }
    this._liveSessionSummary = null;

    this.stateManager.updateSlice('recognition', {
      status: wasActive ? RECOGNITION_STATUSES.STOPPED : this.stateManager.getSlice('recognition').status,
      activeInputType: null,
      objects: [],
      categories: [],
    });

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_STOPPED, { reason });
    }
  }

  _scheduleNextFrame(token) {
    if (!this._running || this._paused || token !== this._loopToken) return;
    const profile = getRecognitionProfile(this.stateManager.getSlice('performance').profileId);
    this._clearTimer();
    this._timerId = setTimeout(() => {
      void this._runSingleLiveFrame(token);
    }, profile.intervalMs);
  }

  async _runSingleLiveFrame(token) {
    if (!this._running || this._paused || token !== this._loopToken) return;
    if (!this.cameraManager.isActive() || !this._videoEl) {
      this.stopCameraRecognition('camera-lost');
      return;
    }

    if (this._inFlight) {
      this._scheduleNextFrame(token);
      return;
    }

    this._inFlight = true;
    try {
      const profileId = this.stateManager.getSlice('performance').profileId;
      const result = await this.detector.detectVideoFrame(this._videoEl, { profileId });

      // Discard stale frame if stopped or paused while inference was in flight
      if (!this._running || this._paused || token !== this._loopToken) return;

      const cam = this.stateManager.getSlice('camera');
      const maxDpr = getCappedDevicePixelRatio(profileId);
      // Avoid double-drawing on #vision-canvas when DigitalOverlayManager owns the live overlay
      if (!this.stateManager.getSlice('overlay')?.running) {
        this.overlay.renderLiveOverlay(this._liveCanvas, result.objects, result.imageDimensions, {
          mirrored: Boolean(cam.isMirrored),
          maxDpr,
        });
      }

      if (this._liveSessionSummary) {
        this._liveSessionSummary.framesProcessed += 1;
        this._liveSessionSummary.totalDurationMs += result.processingDurationMs;
        this._liveSessionSummary.maxObjects = Math.max(this._liveSessionSummary.maxObjects, result.objectCount);
        this._liveSessionSummary.model = result.model;
        for (const cat of result.categories) {
          this._liveSessionSummary.categories.add(cat.category);
        }
      }

      this.stateManager.updateSlice('recognition', {
        lastProcessingMs: result.processingDurationMs,
        lastTimestamp: result.timestamp,
        imageDimensions: result.imageDimensions,
        objects: result.objects,
        categories: result.categories,
        lastResult: result,
        error: null,
      });

      if (result.objectCount > 0) {
        this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_OBJECT_DETECTED, {
          inputType: 'live-camera',
          objectCount: result.objectCount,
          categories: result.categories.map((c) => c.category),
        });
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.stateManager.updateSlice('recognition', { error: msg });
      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_FAILED, {
        inputType: 'live-camera',
        error: msg,
      });
    } finally {
      this._inFlight = false;
      if (this._running && !this._paused && token === this._loopToken) {
        this._scheduleNextFrame(token);
      }
    }
  }

  // ---- Image Upload Recognition ----

  /**
   * Validate an uploaded File object before attempting local decode.
   * @param {File | { type?: string, size?: number, name?: string }} file
   */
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

  /**
   * Load and preview a local image file cleanly without uploading anywhere.
   * @param {File} file
   */
  async loadUploadedImage(file) {
    const check = this.validateImageFile(file);
    if (!check.ok) {
      this.stateManager.updateSlice('recognition', { error: check.error });
      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_FAILED, {
        inputType: 'image-upload',
        error: check.error,
      });
      return { ok: false, error: check.error };
    }

    this.clearUploadedImage();

    try {
      const objectUrl = URL.createObjectURL(file);
      this._activeUploadObjectUrl = objectUrl;

      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image file appears corrupted or cannot be decoded by this browser.'));
        el.src = objectUrl;
      });

      this._loadedUploadImage = img;
      this.overlay.renderStaticImageWithBoxes(this._uploadCanvas, img, []);
      this.stateManager.updateSlice('recognition', {
        error: null,
        imageDimensions: { width: img.naturalWidth, height: img.naturalHeight },
      });

      return { ok: true, image: img };
    } catch (error) {
      this.clearUploadedImage();
      const msg = error instanceof Error ? error.message : 'Unable to decode uploaded image.';
      this.stateManager.updateSlice('recognition', { error: msg });
      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_FAILED, {
        inputType: 'image-upload',
        error: msg,
      });
      return { ok: false, error: msg };
    }
  }

  /**
   * Run local object detection on an HTMLImageElement (uploaded preview or test source).
   * @param {HTMLImageElement | null} [explicitImage=null]
   */
  async recognizeImage(explicitImage = null) {
    const targetImg = explicitImage || this._loadedUploadImage;
    if (!targetImg) {
      const msg = 'Select a valid image first before running image recognition.';
      this.stateManager.updateSlice('recognition', { error: msg });
      return { ok: false, error: msg };
    }

    // Pause live camera recognition while running single-image detection on shared detector
    const wasLive = this._running && !this._paused;
    if (wasLive) this.pauseCameraRecognition();

    this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_STARTED, { inputType: 'image-upload' });

    try {
      const profileId = this.stateManager.getSlice('performance').profileId;
      const result = await this.detector.detectImage(targetImg, {
        inputType: 'image-upload',
        profileId,
      });

      if (this._uploadCanvas && targetImg === this._loadedUploadImage) {
        this.overlay.renderStaticImageWithBoxes(this._uploadCanvas, targetImg, result.objects);
      }

      this.stateManager.updateSlice('recognition', {
        status: RECOGNITION_STATUSES.MODEL_READY,
        modelStatus: SERVICE_STATUS.READY,
        activeInputType: 'image-upload',
        lastProcessingMs: result.processingDurationMs,
        lastTimestamp: result.timestamp,
        imageDimensions: result.imageDimensions,
        objects: result.objects,
        categories: result.categories,
        lastResult: result,
        error: null,
      });
      this.stateManager.updateSlice('system', { visionEngineStatus: SERVICE_STATUS.READY });

      if (result.objectCount > 0) {
        this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_OBJECT_DETECTED, {
          inputType: 'image-upload',
          objectCount: result.objectCount,
          categories: result.categories.map((c) => c.category),
        });
      }

      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_COMPLETED, result);
      await this._saveHistoryRecord(result);

      return { ok: true, result };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this.stateManager.updateSlice('recognition', {
        status: RECOGNITION_STATUSES.ERROR,
        error: msg,
      });
      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_FAILED, {
        inputType: 'image-upload',
        error: msg,
      });
      return { ok: false, error: msg };
    }
  }

  clearUploadedImage() {
    if (this._activeUploadObjectUrl) {
      try {
        URL.revokeObjectURL(this._activeUploadObjectUrl);
      } catch {
        // Ignore revoke errors
      }
      this._activeUploadObjectUrl = null;
    }
    this._loadedUploadImage = null;
    this.overlay.clear(this._uploadCanvas);
  }

  // ---- Recognition History (IndexedDB Metadata Only) ----

  async loadHistory() {
    try {
      const all = await this.storageService.getAllRecords(STORAGE_STORES.RECOGNITION_HISTORY);
      const sorted = [...all].sort((a, b) =>
        String(b.timestamp || '').localeCompare(String(a.timestamp || ''))
      );
      this.stateManager.updateSlice('recognition', { history: sorted });
      return sorted;
    } catch {
      return [];
    }
  }

  async deleteHistoryRecord(recordId) {
    await this.storageService.deleteRecord(STORAGE_STORES.RECOGNITION_HISTORY, recordId);
    await this.loadHistory();
    return true;
  }

  async clearHistory() {
    await this.storageService.clearStore(STORAGE_STORES.RECOGNITION_HISTORY);
    this.stateManager.updateSlice('recognition', { history: [] });
    this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_HISTORY_CLEARED, {
      clearedAt: new Date().toISOString(),
    });
    return true;
  }

  async _saveHistoryRecord(result) {
    const privacy = this.stateManager.getSlice('settings').privacy;
    if (privacy && privacy.diagnosticLogging === false) {
      return false;
    }

    // Store strictly non-sensitive metadata (NEVER raw camera frames or image bytes)
    const record = {
      id: result.recognitionId,
      timestamp: result.timestamp,
      inputType: result.inputType,
      categories: (result.categories || []).map((c) => c.category || c),
      objectCount: result.objectCount || 0,
      model: result.model?.name || 'EfficientDet-Lite0',
      library: result.model?.library || 'MediaPipe Tasks Vision',
      processingDurationMs: result.processingDurationMs || 0,
      summary: result.summary || '',
    };

    try {
      await this.storageService.putRecord(STORAGE_STORES.RECOGNITION_HISTORY, record);
      const limit = privacy?.retentionLimit || 50;
      await this.storageService.enforceRetention(STORAGE_STORES.RECOGNITION_HISTORY, limit);
      await this.loadHistory();
      this.eventManager.emit(SYSTEM_EVENTS.RECOGNITION_HISTORY_SAVED, {
        id: record.id,
        objectCount: record.objectCount,
      });
      return true;
    } catch {
      return false;
    }
  }

  _clearTimer() {
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
  }
}
