/**
 * ARCANIS — Core Object Detection Engine (Phase 02 — Milestones 02 & 03)
 *
 * Consumes frames strictly from the existing CameraManager (zero duplicate
 * camera streams, refuses stopped/inactive cameras), executes browser-local
 * AI inference through ModelProviderManager, normalizes bounding boxes,
 * tracks specialized Person & Animal counts, adapts cadence when latency is
 * high on mobile devices, and emits official Phase 02 events.
 */

import {
  DETECTION_PROFILES,
  EVENTS,
  MODULE_STATUS,
} from '../utils/constants.js';
import {
  computeFrameCounters,
  normalizeFrameDetections,
} from './category-classifier.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'detection-engine',
  name: 'Object Detection Engine',
  domain: 'detection',
  phase: 'Phase 02',
  milestone: 'P02-M02',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Runs configurable browser-local inference on live CameraManager video frames with normalized boxes and Person/Animal specialization.',
  dependencies: ['camera-manager', 'ai-model-manager'],
});

export class ObjectDetectionEngine {
  /**
   * @param {{
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   modelManager: import('./model-provider.js').ModelProviderManager,
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   configManager?: import('../core/config.js').ConfigManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   *   errorHandler?: import('../core/error-handler.js').ErrorHandler | null,
   * }} deps
   */
  constructor({
    cameraManager,
    modelManager,
    stateStore,
    eventBus,
    configManager = null,
    logger = null,
    errorHandler = null,
  }) {
    this.cameraManager = cameraManager;
    this.modelManager = modelManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.configManager = configManager;
    this.logger = logger;
    this.errorHandler = errorHandler;

    this._running = false;
    this._inFlight = false;
    this._loopTimer = null;
    this._sessionId = null;
    this._obsSeq = 0;
    this._lastTimestampMs = 0;
    this._effectiveIntervalMs = DETECTION_PROFILES.balanced.intervalMs;
    this._unsubs = [];
  }

  init() {
    const prefs = this._getPrefs();
    this._effectiveIntervalMs = prefs.inferenceIntervalMs;

    // Automatically stop detection cleanly if the camera stops
    this._unsubs.push(
      this.eventBus.on(EVENTS.CAMERA_STOPPED, () => {
        if (this._running) {
          this.stopDetection('camera-stopped');
        }
      })
    );
  }

  isRunning() {
    return this._running;
  }

  getSessionId() {
    return this._sessionId;
  }

  async applyProfile(profileId) {
    const prof = DETECTION_PROFILES[profileId];
    if (!prof) return { ok: false, error: `Unknown detection profile "${profileId}".` };
    this.configManager?.update({
      detectionPreferences: {
        profileId: prof.id,
        confidenceThreshold: prof.confidenceThreshold,
        maxDetections: prof.maxDetections,
        inferenceIntervalMs: prof.intervalMs,
      },
    });
    this._effectiveIntervalMs = prof.intervalMs;
    await this.modelManager.configureActiveModel({
      scoreThreshold: prof.confidenceThreshold,
      maxResults: prof.maxDetections,
    });
    return { ok: true, profile: prof };
  }

  async updateOptions(patch = {}) {
    this.configManager?.update({ detectionPreferences: patch });
    const prefs = this._getPrefs();
    this._effectiveIntervalMs = prefs.inferenceIntervalMs;
    await this.modelManager.configureActiveModel({
      scoreThreshold: prefs.confidenceThreshold,
      maxResults: prefs.maxDetections,
    });
    return prefs;
  }

  async startDetection({ videoElement = null } = {}) {
    if (this._running) return { ok: true, alreadyRunning: true, sessionId: this._sessionId };

    // Strict guard: never run inference on inactive or stopped camera streams
    if (!this.cameraManager.isActive()) {
      const msg = 'Start the camera first before enabling AI detection.';
      this.stateStore.updateSlice('detection', { error: msg });
      return { ok: false, error: msg };
    }

    const video = videoElement || this.cameraManager._videoEl;
    if (!video) {
      const msg = 'No active video element is attached to the Camera Manager.';
      this.stateStore.updateSlice('detection', { error: msg });
      return { ok: false, error: msg };
    }

    const prefs = this._getPrefs();
    if (!this.modelManager.isReady()) {
      const loaded = await this.modelManager.loadActiveModel({
        scoreThreshold: prefs.confidenceThreshold,
        maxResults: prefs.maxDetections,
      });
      if (!loaded.ok) {
        return { ok: false, error: loaded.error || 'AI detection model failed to load.' };
      }
    }

    this._running = true;
    this._obsSeq = 0;
    this._effectiveIntervalMs = prefs.inferenceIntervalMs;
    this._sessionId = `SES-${Date.now().toString(36).toUpperCase()}`;
    const camSnap = this.cameraManager.getSnapshot();

    this.modelManager.setRunning(true);
    this.stateStore.updateSlice('detection', {
      running: true,
      sessionId: this._sessionId,
      cameraSource: camSnap.sourceLabel || 'Camera',
      currentDetections: [],
      error: null,
    });

    this.logger?.info('Detection', `Object detection started (session ${this._sessionId}, profile=${prefs.profileId}).`);
    this.eventBus.emit(EVENTS.DETECTION_STARTED, {
      sessionId: this._sessionId,
      cameraSource: camSnap.sourceLabel || 'Camera',
      deviceId: this.stateStore.getSlice('device').deviceId,
      modelInfo: this.modelManager.getStatus().modelInfo,
      backend: this.modelManager.getStatus().backend,
      startedAt: new Date().toISOString(),
    });

    this._scheduleNextFrame(video, 0);
    return { ok: true, sessionId: this._sessionId };
  }

  stopDetection(reason = 'user') {
    if (!this._running) return { ok: true, alreadyStopped: true };
    const endedSessionId = this._sessionId;
    this._running = false;
    this._inFlight = false;
    if (this._loopTimer !== null) {
      clearTimeout(this._loopTimer);
      this._loopTimer = null;
    }

    this.modelManager.setRunning(false);
    this.stateStore.updateSlice('detection', {
      running: false,
      currentDetections: [],
      counters: computeFrameCounters([]),
    });

    this.logger?.info('Detection', `Object detection stopped (${reason}).`);
    this.eventBus.emit(EVENTS.DETECTION_STOPPED, {
      sessionId: endedSessionId,
      reason,
      stoppedAt: new Date().toISOString(),
    });
    return { ok: true, sessionId: endedSessionId, reason };
  }

  /**
   * Process a single video frame synchronously/asynchronously (also callable
   * directly in deterministic automated tests).
   */
  async processFrame(videoElement, nowMs = null) {
    if (!this._running || !this.cameraManager.isActive()) return null;
    if (this._inFlight) return null; // Frame skipping when previous pass still busy

    const vw = Number(videoElement?.videoWidth || 0);
    const vh = Number(videoElement?.videoHeight || 0);
    if (vw <= 0 || vh <= 0) return null;

    const provider = this.modelManager.getActiveProvider();
    if (!provider) return null;

    this._inFlight = true;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    // MediaPipe VIDEO mode requires strictly monotonically increasing timestamps
    const tsMs = Math.max(this._lastTimestampMs + 1, Math.round(nowMs ?? t0));
    this._lastTimestampMs = tsMs;

    try {
      const rawRes = await provider.detectVideo(videoElement, tsMs);
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const inferenceMs = Math.max(1, Math.round(t1 - t0));

      // Adaptive performance throttling for low-powered Android devices
      const prefs = this._getPrefs();
      if (inferenceMs > prefs.inferenceIntervalMs * 0.85) {
        this._effectiveIntervalMs = Math.min(1500, Math.round(inferenceMs * 1.45));
      } else {
        this._effectiveIntervalMs = prefs.inferenceIntervalMs;
      }

      const camSnap = this.cameraManager.getSnapshot();
      const deviceId = this.stateStore.getSlice('device').deviceId || 'local-device';
      const iso = new Date().toISOString();

      const detections = normalizeFrameDetections(rawRes?.detections || [], {
        frameWidth: vw,
        frameHeight: vh,
        sessionId: this._sessionId,
        deviceId,
        cameraSource: camSnap.sourceLabel || 'Camera',
        modelId: provider.id,
        timestamp: iso,
        confidenceThreshold: prefs.confidenceThreshold,
        maxDetections: prefs.maxDetections,
        categoryFilter: prefs.categoryFilter,
        nextObservationId: (group) => {
          this._obsSeq += 1;
          const prefix = group === 'people' ? 'PER' : group === 'animals' ? 'ANM' : 'OBJ';
          return `${prefix}-${String(this._obsSeq).padStart(4, '0')}`;
        },
      });

      const counters = computeFrameCounters(detections);

      this.stateStore.updateSlice('detection', {
        currentDetections: detections,
        counters,
        cameraSource: camSnap.sourceLabel || 'Camera',
        error: null,
      });

      const payload = {
        sessionId: this._sessionId,
        cameraSource: camSnap.sourceLabel || 'Camera',
        deviceId,
        frameDimensions: { width: vw, height: vh },
        detections,
        counters,
        inferenceMs,
        effectiveIntervalMs: this._effectiveIntervalMs,
        timestamp: iso,
      };

      this.eventBus.emit(EVENTS.DETECTION_UPDATED, payload);
      return payload;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Inference error');
      this.errorHandler?.handle('ObjectDetectionEngine', msg, { code: 'INFERENCE_ERROR' });
      this.stateStore.updateSlice('detection', { error: msg });
      return null;
    } finally {
      this._inFlight = false;
    }
  }

  _scheduleNextFrame(videoElement, delayMs) {
    if (!this._running) return;
    this._loopTimer = setTimeout(async () => {
      if (!this._running) return;
      const activeVideo = this.cameraManager._videoEl || videoElement;
      await this.processFrame(activeVideo);
      if (this._running) {
        this._scheduleNextFrame(activeVideo, this._effectiveIntervalMs);
      }
    }, Math.max(16, delayMs));
  }

  _getPrefs() {
    const cfg = this.configManager?.get('detectionPreferences');
    if (cfg) return cfg;
    return {
      profileId: 'balanced',
      confidenceThreshold: 0.35,
      maxDetections: 8,
      inferenceIntervalMs: 250,
      categoryFilter: 'all',
    };
  }

  destroy() {
    this.stopDetection('destroy');
    for (const u of this._unsubs) u();
    this._unsubs = [];
  }
}
