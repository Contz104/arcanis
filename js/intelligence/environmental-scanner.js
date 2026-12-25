/**
 * ARCANIS — The Arcane Vision Engine
 * Environmental Scanner & Status Engine (Phase 02 — Milestone 04)
 *
 * Coordinates live camera environmental scanning and local image upload scanning
 * by reusing the existing CameraManager stream and shared ObjectDetectionEngine
 * (zero duplicate MediaPipe instances, zero duplicate inference loops, zero extra
 * camera permission requests, and zero stored camera footage).
 *
 * Integrates SceneAnalysisEngine, ObjectAwarenessSystem, ChangeDetectionEngine,
 * AnomalyDetectionEngine, and IndexedDB observation history (`environment_observations`).
 */

import {
  ENVIRONMENT_STATUSES,
  RECOGNITION_STATUSES,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { SceneAnalysisEngine } from './scene-analysis-engine.js';
import { ObjectAwarenessSystem } from './object-awareness.js';
import { ChangeDetectionEngine } from './change-detection-engine.js';
import { AnomalyDetectionEngine } from './anomaly-detection-engine.js';

export const MODULE_META = Object.freeze({
  name: 'EnvironmentalScanner',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

const ALLOWED_SCAN_INTERVALS = Object.freeze([500, 1000, 2000, 3000]);

export class EnvironmentalScanner {
  /**
   * @param {{
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   objectDetector: import('./object-detector.js').ObjectDetectionEngine,
   *   recognitionManager: import('./visual-recognition-manager.js').VisualRecognitionManager,
   *   storageService: import('../services/storage-service.js').StorageService,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   notificationCenter?: import('./notification-center.js').NotificationCenter | null,
   * }} deps
   */
  constructor({
    cameraManager,
    objectDetector,
    recognitionManager,
    storageService,
    stateManager,
    eventManager,
    notificationCenter = null,
  }) {
    this.cameraManager = cameraManager;
    this.detector = objectDetector;
    this.recognitionManager = recognitionManager;
    this.storageService = storageService;
    this.stateManager = stateManager;
    this.eventManager = eventManager;

    this.sceneAnalyzer = new SceneAnalysisEngine();
    this.objectAwareness = new ObjectAwarenessSystem();
    this.changeDetector = new ChangeDetectionEngine({ comparisonIntervalMs: 1000 });
    this.anomalyEngine = new AnomalyDetectionEngine({
      eventManager: this.eventManager,
      notificationCenter,
      storageService: this.storageService,
    });

    this._videoEl = null;
    this._initialized = false;
    this._running = false;
    this._paused = false;
    this._inFlight = false;
    this._loopToken = 0;
    this._timerId = null;
    this._scanIntervalMs = 1000;
    this._consecutiveFailures = 0;
    this._lastError = null;
    this._currentObservation = null;
    this._history = [];
    this._unsubs = [];

    this._boundVisibility = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && this._running) {
        this.stopLiveScan('backgrounded');
      }
    };
  }

  /**
   * Initialize Environmental Scanner, load saved anomaly rules and IndexedDB observation history,
   * and attach camera interruption & storage clear listeners.
   */
  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this.anomalyEngine.init();
    await this.loadHistory();

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.CAMERA_STOPPED, ({ reason } = {}) => {
        if (this._running || this._paused) {
          const unexpected = reason !== 'user' && reason !== 'backgrounded' && reason !== 'update';
          if (unexpected) {
            this.anomalyEngine.evaluate({ cameraInterrupted: true });
          }
          this.stopLiveScan(unexpected ? 'camera-interrupted' : 'camera-stopped', {
            interrupted: unexpected,
          });
        }
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.CAMERA_ERROR, ({ message } = {}) => {
        if (this._running || this._paused) {
          this.anomalyEngine.evaluate({ cameraInterrupted: true });
          this.stopLiveScan('camera-error', { interrupted: true, error: message });
        }
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, ({ scope, stores } = {}) => {
        if (scope === 'full' || (Array.isArray(stores) && stores.includes(STORAGE_STORES.ENVIRONMENT_OBSERVATIONS))) {
          this._history = [];
          this._syncState();
        }
      })
    );

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this._boundVisibility);
    }

    this._syncState();
  }

  /**
   * Attach existing #camera-video element reference without creating any new stream.
   * @param {HTMLVideoElement | null} videoEl
   */
  attachVideoElement(videoEl) {
    this._videoEl = videoEl;
  }

  setScanInterval(ms) {
    const val = Number(ms);
    if (ALLOWED_SCAN_INTERVALS.includes(val)) {
      this._scanIntervalMs = val;
      this.changeDetector.setComparisonInterval(val);
      this._syncState();
    }
  }

  /**
   * Centralized Environmental Status Engine computing accurate real status from actual state.
   */
  computeStatus({ processing = false } = {}) {
    const activeAlerts = this.anomalyEngine.getActiveAlerts();
    if (activeAlerts.some((a) => a.simulated)) {
      return ENVIRONMENT_STATUSES.SIMULATION_ACTIVE;
    }
    if (activeAlerts.length > 0) {
      return ENVIRONMENT_STATUSES.ANOMALY_DETECTED;
    }
    if (processing) {
      return ENVIRONMENT_STATUSES.ANALYSIS_PROCESSING;
    }
    if (this._lastError && this._lastError.toLowerCase().includes('model')) {
      return ENVIRONMENT_STATUSES.MODEL_UNAVAILABLE;
    }
    if (this._running && !this._paused) {
      return ENVIRONMENT_STATUSES.OBSERVATION_ACTIVE;
    }
    if (this._currentObservation && !this._running) {
      return ENVIRONMENT_STATUSES.ANALYSIS_COMPLETED;
    }
    if (!this.cameraManager.isActive() && this._lastError === 'camera-unavailable') {
      return ENVIRONMENT_STATUSES.INPUT_UNAVAILABLE;
    }
    return ENVIRONMENT_STATUSES.SCANNER_OFFLINE;
  }

  /**
   * Start live environmental scanning reusing the active CameraManager stream and
   * single shared ObjectDetectionEngine (never requests extra camera permissions).
   */
  async startLiveScan() {
    if (this._running && !this._paused) return true;

    if (!this.cameraManager.isActive()) {
      this._lastError = 'camera-unavailable';
      this._syncState({ statusOverride: ENVIRONMENT_STATUSES.INPUT_UNAVAILABLE });
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Start the Camera first (in Vision tab) before activating Environmental Scanner.',
        variant: 'warn',
      });
      return false;
    }

    this._lastError = null;
    this._syncState({ statusOverride: ENVIRONMENT_STATUSES.SCANNER_INITIALIZING });

    if (!this.detector.isModelReady()) {
      const profileId = this.stateManager.getSlice('performance').profileId;
      const initRes = await this.detector.initModel({ runningMode: 'VIDEO', profileId });
      if (!initRes.ok) {
        this._consecutiveFailures += 1;
        this._lastError = `Model error: ${initRes.error}`;
        this.anomalyEngine.evaluate({
          modelError: initRes.error,
          consecutiveFailures: this._consecutiveFailures,
        });
        this._syncState({ statusOverride: ENVIRONMENT_STATUSES.MODEL_UNAVAILABLE });
        return false;
      }
    }

    if (!this.cameraManager.isActive()) {
      this._lastError = 'camera-unavailable';
      this._syncState({ statusOverride: ENVIRONMENT_STATUSES.INPUT_UNAVAILABLE });
      return false;
    }

    this._running = true;
    this._paused = false;
    this._consecutiveFailures = 0;
    const token = ++this._loopToken;

    this._syncState({ statusOverride: ENVIRONMENT_STATUSES.OBSERVATION_ACTIVE });
    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_SCANNER_STARTED, {
      inputType: 'live-camera',
      scanIntervalMs: this._scanIntervalMs,
      timestamp: new Date().toISOString(),
    });

    this._scheduleNextScan(token);
    return true;
  }

  pauseLiveScan() {
    if (!this._running || this._paused) return false;
    this._paused = true;
    this._clearTimer();
    this._syncState({ statusOverride: ENVIRONMENT_STATUSES.SCANNER_OFFLINE });
    return true;
  }

  resumeLiveScan() {
    if (!this._running || !this._paused) return false;
    if (!this.cameraManager.isActive()) {
      this.stopLiveScan('camera-inactive', { interrupted: true });
      return false;
    }
    this._paused = false;
    const token = ++this._loopToken;
    this._syncState({ statusOverride: ENVIRONMENT_STATUSES.OBSERVATION_ACTIVE });
    this._scheduleNextScan(token);
    return true;
  }

  stopLiveScan(reason = 'user', { interrupted = false, error = null } = {}) {
    const wasActive = this._running || this._paused;
    this._running = false;
    this._paused = false;
    this._inFlight = false;
    this._loopToken += 1;
    this._clearTimer();

    if (error) this._lastError = error;
    const statusOverride = interrupted
      ? ENVIRONMENT_STATUSES.INPUT_UNAVAILABLE
      : this.computeStatus();

    this._syncState({ statusOverride });

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_SCANNER_STOPPED, {
        reason,
        interrupted,
        timestamp: new Date().toISOString(),
      });
    }
  }

  /**
   * Scan a local uploaded image file through the shared Visual Recognition detector
   * without uploading the image anywhere or storing raw image bytes.
   * @param {File} file
   */
  async scanUploadedImageFile(file) {
    const check = this.recognitionManager.validateImageFile(file);
    if (!check.ok) {
      this._lastError = check.error;
      this._syncState();
      return { ok: false, error: check.error };
    }

    let objectUrl = null;
    try {
      objectUrl = URL.createObjectURL(file);
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Image appears corrupted or unsupported by this browser.'));
        el.src = objectUrl;
      });

      return await this.scanImageElement(img, 'image-upload');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._lastError = msg;
      this._syncState();
      return { ok: false, error: msg };
    } finally {
      if (objectUrl) {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {
          // Ignore revoke issues
        }
      }
    }
  }

  /**
   * Scan a decoded HTMLImageElement or canvas-like image source cleanly.
   * @param {HTMLImageElement | object} imageSource
   * @param {string} [inputType='image-upload']
   */
  async scanImageElement(imageSource, inputType = 'image-upload') {
    const wasLive = this._running && !this._paused;
    if (wasLive) this.pauseLiveScan();

    this._lastError = null;
    this._syncState({ statusOverride: ENVIRONMENT_STATUSES.ANALYSIS_PROCESSING });

    try {
      const profileId = this.stateManager.getSlice('performance').profileId;
      const recogResult = await this.detector.detectImage(imageSource, {
        inputType,
        profileId,
      });

      this._consecutiveFailures = 0;
      const processed = await this.processRecognitionResult(recogResult, {
        persistHistory: true,
        forceCompare: true,
      });
      return { ok: true, ...processed };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._consecutiveFailures += 1;
      this._lastError = `Model error: ${msg}`;
      this.anomalyEngine.evaluate({
        modelError: msg,
        consecutiveFailures: this._consecutiveFailures,
      });
      this._syncState({ statusOverride: ENVIRONMENT_STATUSES.MODEL_UNAVAILABLE });
      return { ok: false, error: msg };
    }
  }

  /**
   * Core environmental processing pipeline:
   * Recognition Result -> SceneAnalysisEngine -> ObjectAwareness -> ChangeDetection -> AnomalyDetection -> History
   * @param {object} recognitionResult
   * @param {{ persistHistory?: boolean, forceCompare?: boolean }} [options]
   */
  async processRecognitionResult(recognitionResult, { persistHistory = true, forceCompare = false } = {}) {
    const scannerStatus = this._running
      ? ENVIRONMENT_STATUSES.OBSERVATION_ACTIVE
      : ENVIRONMENT_STATUSES.ANALYSIS_COMPLETED;

    const observation = this.sceneAnalyzer.analyzeRecognitionResult(recognitionResult, {
      scannerStatus,
    });
    this._currentObservation = observation;

    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_OBSERVATION_CREATED, observation);

    const awareObjects = this.objectAwareness.updateFromObservation(observation);
    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_OBJECT_UPDATED, {
      observationId: observation.observationId,
      activeCount: this.objectAwareness.getActiveRecords().length,
      totalRecords: awareObjects.length,
    });

    const changeOutcome = this.changeDetector.compare(observation, { force: forceCompare });
    if (changeOutcome.changes.length > 0) {
      this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_CHANGE_DETECTED, {
        observationId: observation.observationId,
        changes: changeOutcome.changes,
        timestamp: observation.timestamp,
      });
    }

    const sysState = this.stateManager.getSlice('system');
    const triggeredAnomalies = this.anomalyEngine.evaluate({
      observation,
      changes: changeOutcome.changes,
      consecutiveFailures: this._consecutiveFailures,
      systemOnline: sysState.online,
      systemStatus: sysState.statusLabel,
    });

    if (persistHistory) {
      await this._saveObservationRecord(observation, changeOutcome.changes, triggeredAnomalies);
    }

    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_ANALYSIS_COMPLETED, {
      observationId: observation.observationId,
      objectCount: observation.objectCount,
      categories: observation.categories,
      changesCount: changeOutcome.changes.length,
      anomaliesCount: triggeredAnomalies.length,
      durationMs: observation.processingMetadata.durationMs,
    });

    this._syncState();
    return {
      observation,
      awareObjects,
      changes: changeOutcome.changes,
      anomalies: triggeredAnomalies,
    };
  }

  /**
   * Update anomaly detection rules and sync to state.
   */
  updateAnomalyRules(patch) {
    const updated = this.anomalyEngine.updateRules(patch);
    this._syncState();
    return updated;
  }

  /**
   * Trigger an explicitly labeled Simulated Anomaly Scenario.
   */
  triggerSimulatedAnomaly(scenarioId) {
    const alert = this.anomalyEngine.triggerSimulatedScenario(scenarioId);
    this._syncState();
    return alert;
  }

  /**
   * Dismiss an active anomaly alert.
   */
  dismissAlert(alertId) {
    const ok = this.anomalyEngine.dismissAlert(alertId);
    this._syncState();
    return ok;
  }

  // ---- IndexedDB Observation History (Metadata Only, Zero Footage) ----

  async loadHistory() {
    try {
      const records = await this.storageService.getAllRecords(STORAGE_STORES.ENVIRONMENT_OBSERVATIONS);
      records.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
      this._history = records;
      this._syncState();
      return this._history;
    } catch {
      return [];
    }
  }

  async deleteObservationRecord(id) {
    await this.storageService.deleteRecord(STORAGE_STORES.ENVIRONMENT_OBSERVATIONS, id);
    await this.loadHistory();
    return true;
  }

  async clearHistory() {
    await this.storageService.clearStore(STORAGE_STORES.ENVIRONMENT_OBSERVATIONS);
    this._history = [];
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.ENVIRONMENT_HISTORY_CLEARED, {
      clearedAt: new Date().toISOString(),
    });
    return true;
  }

  destroy() {
    this.stopLiveScan('destroy');
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this._boundVisibility);
    }
    this._initialized = false;
  }

  _scheduleNextScan(token) {
    if (!this._running || this._paused || token !== this._loopToken) return;
    this._clearTimer();
    this._timerId = setTimeout(() => {
      void this._runSingleLiveScan(token);
    }, this._scanIntervalMs);
  }

  async _runSingleLiveScan(token) {
    if (!this._running || this._paused || token !== this._loopToken) return;
    if (!this.cameraManager.isActive()) {
      this.anomalyEngine.evaluate({ cameraInterrupted: true });
      this.stopLiveScan('camera-lost', { interrupted: true });
      return;
    }
    if (this._inFlight) {
      this._scheduleNextScan(token);
      return;
    }

    this._inFlight = true;
    try {
      const recogState = this.stateManager.getSlice('recognition');
      let recognitionResult = null;

      // Zero duplicate inference loop: reuse latest live VisualRecognition result if already running!
      if (
        recogState?.status === RECOGNITION_STATUSES.RUNNING &&
        recogState?.lastResult &&
        recogState.lastResult.inputType === 'live-camera'
      ) {
        recognitionResult = recogState.lastResult;
      } else {
        const videoEl = this._videoEl || (typeof document !== 'undefined' ? document.getElementById('camera-video') : null);
        if (!videoEl) {
          throw new Error('Camera preview video element is unavailable.');
        }
        const profileId = this.stateManager.getSlice('performance').profileId;
        recognitionResult = await this.detector.detectVideoFrame(videoEl, { profileId });
      }

      if (!this._running || this._paused || token !== this._loopToken) return;

      this._consecutiveFailures = 0;
      // Persist live observation records only when changes or anomalies occur (prevents DB spam)
      const beforeChangeCount = this.changeDetector.getRecentChanges().length;
      const processed = await this.processRecognitionResult(recognitionResult, {
        persistHistory: false,
      });
      const hasNewChanges = processed.changes.length > 0 || beforeChangeCount === 0;
      if (hasNewChanges || processed.anomalies.length > 0 || this._history.length === 0) {
        await this._saveObservationRecord(processed.observation, processed.changes, processed.anomalies);
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._consecutiveFailures += 1;
      this._lastError = `Model error: ${msg}`;
      this.anomalyEngine.evaluate({
        modelError: msg,
        consecutiveFailures: this._consecutiveFailures,
      });
      this._syncState();
    } finally {
      this._inFlight = false;
      if (this._running && !this._paused && token === this._loopToken) {
        this._scheduleNextScan(token);
      }
    }
  }

  async _saveObservationRecord(observation, changes, anomalies) {
    const privacy = this.stateManager.getSlice('settings')?.privacy;
    if (privacy && privacy.diagnosticLogging === false) {
      return false;
    }

    // Store strictly non-sensitive metadata — NEVER raw camera footage or uploaded images
    const record = {
      id: `${observation.observationId}-${Date.now()}`,
      observationId: observation.observationId,
      timestamp: observation.timestamp,
      inputType: observation.inputType,
      status: observation.analysisStatus,
      categories: observation.categories,
      objectCount: observation.objectCount,
      sceneSummary: observation.summary,
      changes: (changes || []).map((c) => ({ type: c.type, summary: c.summary, uncertain: c.uncertain })),
      anomalies: (anomalies || []).map((a) => ({
        id: a.id,
        ruleId: a.ruleId,
        title: a.title,
        severity: a.severity,
        simulated: a.simulated,
      })),
      processingMetadata: observation.processingMetadata,
    };

    try {
      await this.storageService.putRecord(STORAGE_STORES.ENVIRONMENT_OBSERVATIONS, record);
      const limit = privacy?.retentionLimit || 50;
      await this.storageService.enforceRetention(STORAGE_STORES.ENVIRONMENT_OBSERVATIONS, limit);
      await this.loadHistory();
      return true;
    } catch {
      return false;
    }
  }

  _syncState({ statusOverride = null } = {}) {
    const activeAlerts = this.anomalyEngine.getActiveAlerts();
    const status = statusOverride || this.computeStatus();

    this.stateManager.updateSlice('environment', {
      initialized: this._initialized,
      status,
      scannerRunning: this._running,
      scannerPaused: this._paused,
      simulationActive: activeAlerts.some((a) => a.simulated),
      scanIntervalMs: this._scanIntervalMs,
      comparisonIntervalMs: this.changeDetector.comparisonIntervalMs,
      consecutiveFailures: this._consecutiveFailures,
      lastError: this._lastError,
      currentObservation: this._currentObservation,
      awareObjects: this.objectAwareness.getRecords(),
      recentChanges: this.changeDetector.getRecentChanges(),
      anomalies: this.anomalyEngine.getAllAlerts(),
      rules: this.anomalyEngine.getRules(),
      history: this._history.slice(),
    });
  }

  _clearTimer() {
    if (this._timerId !== null) {
      clearTimeout(this._timerId);
      this._timerId = null;
    }
  }
}
