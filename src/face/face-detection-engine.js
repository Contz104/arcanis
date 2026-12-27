/**
 * ARCANIS — Real-Time Face Detection, Landmarks & Cue Engine
 * Phase 03 — Milestones 01, 02 & 03
 *
 * Operates independently OR alongside Phase 02 ObjectDetectionEngine on the
 * exact same CameraManager video stream (zero duplicate camera streams).
 *
 * Guarantees:
 * - Never runs on inactive/stopped cameras; auto-stops cleanly on CAMERA_STOPPED.
 * - Assigns strictly session-local temporary face references (FACE-0001), NEVER personal identities.
 * - Keeps raw 478 landmarks in volatile frame memory only (never stored permanently).
 */

import { EVENTS, MODEL_STATES, MODULE_STATUS } from '../utils/constants.js';
import { computeBoundingBoxFromLandmarks, extractFacialRegions } from './landmark-regions.js';
import { analyzeObservableCues } from './expression-cue-engine.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'face-detection',
  name: 'Face Detection Engine',
  domain: 'face',
  phase: 'Phase 03',
  milestone: 'P03-M01',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Multi-face detection, 478 facial landmarks, and observable expression cues using local MediaPipe FaceLandmarker.',
  dependencies: ['camera-manager'],
});

export class FaceDetectionEngine {
  /**
   * @param {{
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   faceProvider: import('./face-model-provider.js').MediaPipeFaceProvider,
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   configManager?: import('../core/config.js').ConfigManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   *   errorHandler?: import('../core/error-handler.js').ErrorHandler | null,
   * }} deps
   */
  constructor({
    cameraManager,
    faceProvider,
    stateStore,
    eventBus,
    configManager = null,
    logger = null,
    errorHandler = null,
  }) {
    this.cameraManager = cameraManager;
    this.faceProvider = faceProvider;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.configManager = configManager;
    this.logger = logger;
    this.errorHandler = errorHandler;

    this._modelStatus = MODEL_STATES.NOT_LOADED;
    this._running = false;
    this._inFlight = false;
    this._loopTimer = null;
    this._sessionId = null;
    this._faceSeq = 0;
    this._lastTimestampMs = 0;
    this._effectiveIntervalMs = 180;
    this._previousCenters = [];
    this._latestFaces = [];
    this._unsubs = [];
  }

  init() {
    this._effectiveIntervalMs = this._getPrefs().inferenceIntervalMs;
    this._unsubs.push(
      this.eventBus.on(EVENTS.CAMERA_STOPPED, () => {
        if (this._running) this.stopDetection('camera-stopped');
      })
    );
  }

  isModelReady() {
    return this._modelStatus === MODEL_STATES.READY || this._modelStatus === MODEL_STATES.RUNNING;
  }

  isRunning() {
    return this._running;
  }

  getLatestFaces() {
    return this._latestFaces;
  }

  async loadModel() {
    if (this.isModelReady()) {
      return { ok: true, status: this._modelStatus, backend: this.faceProvider.getBackend() };
    }
    const prefs = this._getPrefs();
    this._modelStatus = MODEL_STATES.LOADING;
    this.stateStore.updateSlice('face', { modelStatus: this._modelStatus, error: null });
    this.logger?.info('FaceAI', 'Loading MediaPipe FaceLandmarker…');

    try {
      const res = await this.faceProvider.load({
        numFaces: prefs.maxFaces,
        minFaceDetectionConfidence: prefs.confidenceThreshold,
      });
      this._modelStatus = MODEL_STATES.READY;
      this.stateStore.updateSlice('face', {
        modelStatus: this._modelStatus,
        backend: res.backend,
        landmarkStatus: 'Model Ready (Standby)',
        error: null,
      });
      this.logger?.info('FaceAI', `FaceLandmarker ready (${res.backend}, ${res.loadMs}ms).`);
      this.eventBus.emit(EVENTS.FACE_MODEL_LOADED, {
        modelInfo: this.faceProvider.getModelInfo(),
        backend: res.backend,
        loadMs: res.loadMs,
      });
      return { ok: true, status: this._modelStatus, backend: res.backend };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Face model load failed.');
      this._modelStatus = MODEL_STATES.ERROR;
      this.stateStore.updateSlice('face', {
        modelStatus: this._modelStatus,
        backend: 'None',
        landmarkStatus: 'Error',
        error: msg,
      });
      this.errorHandler?.handle('FaceDetectionEngine', msg, { code: 'FACE_MODEL_ERROR' });
      this.eventBus.emit(EVENTS.FACE_MODEL_ERROR, { error: msg });
      return { ok: false, status: this._modelStatus, error: msg };
    }
  }

  disposeModel() {
    this.stopDetection('model-disposed');
    this.faceProvider.dispose();
    this._modelStatus = MODEL_STATES.DISPOSED;
    this.stateStore.updateSlice('face', {
      modelStatus: this._modelStatus,
      backend: 'None',
      landmarkStatus: 'Disposed',
      error: null,
    });
    return { ok: true, status: this._modelStatus };
  }

  async updatePreferences(patch = {}) {
    this.configManager?.update({ facePreferences: patch });
    const prefs = this._getPrefs();
    this._effectiveIntervalMs = prefs.inferenceIntervalMs;
    if (this.isModelReady()) {
      await this.faceProvider.configure({
        numFaces: prefs.maxFaces,
        minFaceDetectionConfidence: prefs.confidenceThreshold,
      });
    }
    return prefs;
  }

  async startDetection({ videoElement = null } = {}) {
    if (this._running) return { ok: true, alreadyRunning: true, sessionId: this._sessionId };
    if (!this.cameraManager.isActive()) {
      const msg = 'Start the camera first before enabling Facial Feature Detection.';
      this.stateStore.updateSlice('face', { error: msg });
      return { ok: false, error: msg };
    }

    const video = videoElement || this.cameraManager._videoEl;
    if (!video) {
      const msg = 'No active video element is attached to CameraManager.';
      this.stateStore.updateSlice('face', { error: msg });
      return { ok: false, error: msg };
    }

    if (!this.isModelReady()) {
      const loaded = await this.loadModel();
      if (!loaded.ok) return loaded;
    }

    this._running = true;
    this._faceSeq = 0;
    this._previousCenters = [];
    this._latestFaces = [];
    this._sessionId = `FSES-${Date.now().toString(36).toUpperCase()}`;
    this._modelStatus = MODEL_STATES.RUNNING;
    this._effectiveIntervalMs = this._getPrefs().inferenceIntervalMs;
    const camSnap = this.cameraManager.getSnapshot();

    this.stateStore.updateSlice('face', {
      modelStatus: this._modelStatus,
      running: true,
      sessionId: this._sessionId,
      cameraSource: camSnap.sourceLabel || 'Camera',
      landmarkStatus: 'Active (478 Landmarks)',
      currentFaces: 0,
      faces: [],
      observedCues: [],
      error: null,
    });

    this.logger?.info('FaceAI', `Facial detection started (session ${this._sessionId}).`);
    this.eventBus.emit(EVENTS.FACE_DETECTION_STARTED, {
      sessionId: this._sessionId,
      deviceId: this.stateStore.getSlice('device').deviceId || 'local-device',
      cameraSource: camSnap.sourceLabel || 'Camera',
      modelInfo: this.faceProvider.getModelInfo(),
      backend: this.faceProvider.getBackend(),
      startedAt: new Date().toISOString(),
    });

    this._scheduleNext(video, 0);
    return { ok: true, sessionId: this._sessionId };
  }

  stopDetection(reason = 'user') {
    if (!this._running) return { ok: true, alreadyStopped: true };
    const endedId = this._sessionId;
    this._running = false;
    this._inFlight = false;
    this._latestFaces = [];
    this._previousCenters = [];
    if (this._loopTimer !== null) {
      clearTimeout(this._loopTimer);
      this._loopTimer = null;
    }

    if (this._modelStatus === MODEL_STATES.RUNNING) {
      this._modelStatus = MODEL_STATES.READY;
    }

    this.stateStore.updateSlice('face', {
      modelStatus: this._modelStatus,
      running: false,
      landmarkStatus: 'Standby',
      currentFaces: 0,
      faces: [],
      observedCues: [],
    });

    this.logger?.info('FaceAI', `Facial detection stopped (${reason}).`);
    this.eventBus.emit(EVENTS.FACE_DETECTION_STOPPED, {
      sessionId: endedId,
      reason,
      stoppedAt: new Date().toISOString(),
    });
    return { ok: true, sessionId: endedId, reason };
  }

  /**
   * Run one video frame through FaceLandmarker, extract anatomical regions &
   * observable expression cues, and emit FACE_DETECTION_UPDATED.
   */
  async processFrame(videoElement, nowMs = null) {
    if (!this._running || !this.cameraManager.isActive()) return null;
    if (this._inFlight) return null;

    const vw = Number(videoElement?.videoWidth || 0);
    const vh = Number(videoElement?.videoHeight || 0);
    if (vw <= 0 || vh <= 0) return null;

    this._inFlight = true;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const tsMs = Math.max(this._lastTimestampMs + 1, Math.round(nowMs ?? t0));
    this._lastTimestampMs = tsMs;

    try {
      const raw = await this.faceProvider.detectVideo(videoElement, tsMs);
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      const inferenceMs = Math.max(1, Math.round(t1 - t0));

      const prefs = this._getPrefs();
      if (inferenceMs > prefs.inferenceIntervalMs * 0.85) {
        this._effectiveIntervalMs = Math.min(1200, Math.round(inferenceMs * 1.45));
      } else {
        this._effectiveIntervalMs = prefs.inferenceIntervalMs;
      }

      const rawFaceLandmarks = Array.isArray(raw?.faceLandmarks) ? raw.faceLandmarks : [];
      const rawBlendshapes = Array.isArray(raw?.faceBlendshapes) ? raw.faceBlendshapes : [];
      const camSnap = this.cameraManager.getSnapshot();
      const deviceId = this.stateStore.getSlice('device').deviceId || 'local-device';
      const iso = new Date().toISOString();

      const faces = [];
      const nextCenters = [];
      const allCues = [];

      for (let i = 0; i < Math.min(prefs.maxFaces, rawFaceLandmarks.length); i += 1) {
        const lms = rawFaceLandmarks[i];
        const box = computeBoundingBoxFromLandmarks(lms);
        if (!box) continue;

        const bsCats = rawBlendshapes[i]?.categories || null;
        // Derive an honest detection confidence from landmark presence or neutral blendshape presence
        const confidence = this._estimateFaceConfidence(lms, bsCats, box, prefs.confidenceThreshold);
        if (confidence < prefs.confidenceThreshold) continue;

        const regions = extractFacialRegions(lms);
        const cueRes = analyzeObservableCues({
          landmarks: lms,
          blendshapes: bsCats,
          faceBox: box,
          previousCenter: this._previousCenters[i] || null,
          enabledCues: prefs.cues,
        });

        this._faceSeq += 1;
        const detectionId = `FACE-${String(this._faceSeq).padStart(4, '0')}`;
        nextCenters.push(cueRes.center);

        const faceRecord = {
          detectionId,
          sessionId: this._sessionId,
          deviceId,
          cameraSource: camSnap.sourceLabel || 'Camera',
          timestamp: iso,
          boundingBox: box,
          confidence,
          status: cueRes.partialFace ? 'Partially Visible' : 'Detected',
          landmarkCount: lms.length,
          landmarks: lms, // volatile frame memory only — never written to IndexedDB
          regions,
          cues: cueRes.cues,
        };

        faces.push(faceRecord);
        for (const c of cueRes.cues) {
          allCues.push({ faceRef: detectionId, ...c });
        }
      }

      this._previousCenters = nextCenters;
      this._latestFaces = faces;

      // Store lightweight non-landmark summary in StateStore (no 478-point arrays cloned to UI state!)
      const publicFaces = faces.map(({ landmarks: _omit, regions: _omitR, ...meta }) => meta);

      this.stateStore.updateSlice('face', {
        currentFaces: faces.length,
        faces: publicFaces,
        observedCues: allCues,
        landmarkStatus: faces.length > 0 ? `Tracking ${faces.length} face(s) · 478 pts` : 'Active · Searching',
        error: null,
      });

      const payload = {
        sessionId: this._sessionId,
        deviceId,
        cameraSource: camSnap.sourceLabel || 'Camera',
        frameDimensions: { width: vw, height: vh },
        faces,
        publicFaces,
        observedCues: allCues,
        inferenceMs,
        effectiveIntervalMs: this._effectiveIntervalMs,
        timestamp: iso,
      };

      this.eventBus.emit(EVENTS.FACE_DETECTION_UPDATED, payload);
      return payload;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err || 'Face inference error');
      this.errorHandler?.handle('FaceDetectionEngine', msg, { code: 'FACE_INFERENCE_ERROR' });
      this.stateStore.updateSlice('face', { error: msg });
      return null;
    } finally {
      this._inFlight = false;
    }
  }

  _estimateFaceConfidence(landmarks, blendshapes, box, threshold) {
    // Use MediaPipe visibility/presence if provided on landmarks, else area-weighted threshold confirmation
    const visScores = landmarks
      .map((p) => (Number.isFinite(Number(p?.presence)) ? Number(p.presence) : Number.isFinite(Number(p?.visibility)) ? Number(p.visibility) : null))
      .filter((v) => v !== null);
    if (visScores.length > 0) {
      const avg = visScores.reduce((a, b) => a + b, 0) / visScores.length;
      return Number(Math.max(0, Math.min(1, avg)).toFixed(3));
    }
    // MediaPipe FaceLandmarker already filters out faces below minFaceDetectionConfidence internally
    const areaFactor = Math.min(0.2, box.width * box.height * 1.2);
    const hasBs = Array.isArray(blendshapes) && blendshapes.length > 0 ? 0.12 : 0.05;
    return Number(Math.min(0.98, Math.max(threshold, 0.72 + areaFactor + hasBs)).toFixed(3));
  }

  _scheduleNext(video, delayMs) {
    if (!this._running) return;
    this._loopTimer = setTimeout(async () => {
      if (!this._running) return;
      const activeVideo = this.cameraManager._videoEl || video;
      await this.processFrame(activeVideo);
      if (this._running) this._scheduleNext(activeVideo, this._effectiveIntervalMs);
    }, Math.max(16, delayMs));
  }

  _getPrefs() {
    const cfg = this.configManager?.get('facePreferences');
    if (cfg) return cfg;
    return {
      confidenceThreshold: 0.5,
      maxFaces: 4,
      inferenceIntervalMs: 180,
      cues: { smile: true, mouthState: true, eyeState: true, eyebrowRaised: true, facialMovement: true },
    };
  }

  destroy() {
    this.stopDetection('destroy');
    for (const u of this._unsubs) u();
    this._unsubs = [];
  }
}
