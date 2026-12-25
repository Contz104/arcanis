/**
 * ARCANIS — The Arcane Vision Engine
 * Unified Vision Session Manager & Performance Optimizer (Phase 03 — Milestone 06)
 *
 * Coordinates the complete Phase 03 Vision & Perception pipeline:
 *   - Camera System (explicit consent respected; never creates duplicate streams)
 *   - Enhanced Visual Perception (M01)
 *   - Digital Overlay System (M02)
 *   - Visual Information Tracking (M03)
 *   - Target Identification & Visual Selection (M04)
 *   - Augmented Reality Interface (M05)
 *   - Visual Feedback Engine & Adaptive Performance Optimization (M06)
 *
 * Persists only non-sensitive session metadata to IndexedDB (`vision_sessions`)
 * — never stores raw video frames or biometric data.
 */

import {
  CAMERA_STATES,
  PERFORMANCE_PROFILES,
  SERVICE_STATUS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import {
  RollingFpsMeter,
  evaluateDeviceLoad,
  readMemoryTelemetry,
} from '../utils/performance.js';

export const MODULE_META = Object.freeze({
  name: 'VisionSessionManager',
  milestone: 'Phase 03 — Milestone 06',
  implemented: true,
});

export class VisionSessionManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   cameraManager?: object | null,
   *   perceptionManager?: object | null,
   *   recognitionManager?: object | null,
   *   trackingEngine?: object | null,
   *   selectionEngine?: object | null,
   *   overlayManager?: object | null,
   *   arEngine?: object | null,
   *   feedbackEngine?: object | null,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    storageService = null,
    cameraManager = null,
    perceptionManager = null,
    recognitionManager = null,
    trackingEngine = null,
    selectionEngine = null,
    overlayManager = null,
    arEngine = null,
    feedbackEngine = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.cameraManager = cameraManager;
    this.perceptionManager = perceptionManager;
    this.recognitionManager = recognitionManager;
    this.trackingEngine = trackingEngine;
    this.selectionEngine = selectionEngine;
    this.overlayManager = overlayManager;
    this.arEngine = arEngine;
    this.feedbackEngine = feedbackEngine;

    this._initialized = false;
    this._sessionId = null;
    this._sessionActive = false;
    this._sessionPaused = false;
    this._status = 'STANDBY';
    this._startedAt = null;
    this._accumulatedDurationMs = 0;
    this._segmentStartedAtMs = 0;
    this._peakObjectCount = 0;
    this._lastError = null;
    this._metricsTimer = null;

    this._fpsMeter = new RollingFpsMeter(2500);
    this._unsubs = [];
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    this._attachListeners();
    this.refreshMetrics();
    this._syncSessionState();
  }

  // ---- Unified Session Lifecycle ----

  /**
   * Start a coordinated Vision & Perception session across existing Phase 03 modules.
   * Never creates duplicate camera streams or duplicate animation loops.
   * @param {{ startCamera?: boolean }} [options]
   */
  async startSession({ startCamera = false } = {}) {
    if (this._sessionActive && this._sessionPaused) {
      return this.resumeSession();
    }
    if (this._sessionActive) {
      this._syncSessionState();
      return true;
    }

    const nowMs = Date.now();
    this._sessionId = `VIS-${nowMs}`;
    this._sessionActive = true;
    this._sessionPaused = false;
    this._status = 'ACTIVE';
    this._startedAt = new Date(nowMs).toISOString();
    this._accumulatedDurationMs = 0;
    this._segmentStartedAtMs = nowMs;
    this._peakObjectCount = 0;
    this._lastError = null;
    this._fpsMeter.reset();

    // Optional explicit camera activation (only when explicitly requested and not already live)
    if (startCamera && this.cameraManager && !this.cameraManager.isActive?.()) {
      try {
        await this.cameraManager.start();
      } catch (err) {
        this._lastError = err?.message || 'Camera activation was not granted.';
      }
    }

    // Activate dependent Vision & Perception modules cleanly without duplicating loops
    const state = this.stateManager.getState();
    const camActive = state.camera?.status === CAMERA_STATES.ACTIVE;

    if (this.overlayManager && !state.overlay?.running) {
      this.overlayManager.start();
    }
    if (this.arEngine && !state.ar?.sessionActive && state.ar?.supported !== false) {
      this.arEngine.startSession();
    }
    if (this.trackingEngine && !state.tracking?.active) {
      this.trackingEngine.startSession();
    }
    if (camActive && this.perceptionManager && !state.perception?.liveActive) {
      const reducedProc = Boolean(this.feedbackEngine?.getSettings?.().reducedProcessingMode);
      if (!reducedProc) {
        this.perceptionManager.startLiveProcessing();
      }
    }
    if (
      camActive &&
      this.recognitionManager &&
      state.recognition?.modelStatus === SERVICE_STATUS.READY &&
      state.recognition?.status !== 'RUNNING'
    ) {
      try {
        await this.recognitionManager.startCameraRecognition();
      } catch {
        // Non-fatal if recognition cannot start immediately
      }
    }

    this._startMetricsPolling();
    this.refreshMetrics();
    this._syncSessionState();

    this.eventManager.emit(SYSTEM_EVENTS.VISION_SESSION_STARTED, {
      sessionId: this._sessionId,
      startedAt: this._startedAt,
      activeModules: this._getActiveModulesList(),
    });

    return true;
  }

  pauseSession(reason = 'User paused Vision session') {
    if (!this._sessionActive || this._sessionPaused) return false;

    const nowMs = Date.now();
    if (this._segmentStartedAtMs > 0) {
      this._accumulatedDurationMs += Math.max(0, nowMs - this._segmentStartedAtMs);
      this._segmentStartedAtMs = 0;
    }

    this._sessionPaused = true;
    this._status = 'PAUSED';
    this._stopMetricsPolling();

    const state = this.stateManager.getState();
    if (this.arEngine && state.ar?.sessionActive && !state.ar?.sessionPaused) {
      this.arEngine.pauseSession(reason);
    }
    if (this.perceptionManager && state.perception?.liveActive && !state.perception?.livePaused) {
      this.perceptionManager.pauseLiveProcessing();
    }
    if (this.recognitionManager && state.recognition?.status === 'RUNNING') {
      this.recognitionManager.pauseCameraRecognition();
    }

    this._syncSessionState();
    this.eventManager.emit(SYSTEM_EVENTS.VISION_SESSION_PAUSED, {
      sessionId: this._sessionId,
      reason,
      durationMs: this._accumulatedDurationMs,
    });
    return true;
  }

  resumeSession() {
    if (!this._sessionActive || !this._sessionPaused) return false;

    this._sessionPaused = false;
    this._status = 'ACTIVE';
    this._segmentStartedAtMs = Date.now();

    const state = this.stateManager.getState();
    if (this.arEngine && state.ar?.sessionActive && state.ar?.sessionPaused) {
      this.arEngine.resumeSession();
    }
    if (this.perceptionManager && state.perception?.liveActive && state.perception?.livePaused) {
      this.perceptionManager.resumeLiveProcessing();
    }
    if (this.recognitionManager && state.recognition?.status === 'PAUSED') {
      this.recognitionManager.resumeCameraRecognition();
    }

    this._startMetricsPolling();
    this.refreshMetrics();
    this._syncSessionState();

    this.eventManager.emit(SYSTEM_EVENTS.VISION_SESSION_RESUMED, {
      sessionId: this._sessionId,
      durationMs: this.getSessionDurationMs(),
    });
    return true;
  }

  /**
   * Stop the unified Vision session cleanly, release loops & expired data,
   * optionally shut down camera hardware, and save metadata-only summary.
   * @param {string} [reason]
   * @param {{ stopCamera?: boolean }} [options]
   */
  async stopSession(reason = 'User stopped Vision session', { stopCamera = false } = {}) {
    const wasActive = this._sessionActive;
    const prevId = this._sessionId;
    const totalDurationMs = this.getSessionDurationMs();
    const activeModules = this._getActiveModulesList();

    this._stopMetricsPolling();

    const state = this.stateManager.getState();
    if (this.arEngine && state.ar?.sessionActive) {
      this.arEngine.stopSession(reason);
    }
    if (this.perceptionManager && state.perception?.liveActive) {
      this.perceptionManager.stopLiveProcessing(reason);
    }
    if (this.recognitionManager && (state.recognition?.status === 'RUNNING' || state.recognition?.status === 'PAUSED')) {
      this.recognitionManager.stopCameraRecognition(reason);
    }
    if (this.trackingEngine && state.tracking?.active) {
      await this.trackingEngine.stopSession(reason);
    }
    if (this.selectionEngine && (state.selection?.selectedIds?.length || 0) > 0) {
      this.selectionEngine.clearSelection(reason);
    }
    if (stopCamera && this.cameraManager && this.cameraManager.isActive?.()) {
      this.cameraManager.stop(reason);
    }

    this._sessionActive = false;
    this._sessionPaused = false;
    this._status = 'STANDBY';
    this._segmentStartedAtMs = 0;
    this._accumulatedDurationMs = 0;
    this._startedAt = null;
    this._fpsMeter.reset();

    if (wasActive && prevId) {
      await this._persistSessionMetadata({
        id: prevId,
        durationMs: totalDurationMs,
        peakObjectCount: this._peakObjectCount,
        activeModules,
        reason,
        endedAt: new Date().toISOString(),
      });
    }

    this._sessionId = null;
    this.refreshMetrics();
    this._syncSessionState();

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.VISION_SESSION_STOPPED, {
        sessionId: prevId,
        reason,
        durationMs: totalDurationMs,
        stopCamera,
      });
    }
    return true;
  }

  /**
   * Reset visual session state, clear temporary selections/hidden panels, and clean expired records.
   */
  async resetSession() {
    await this.stopSession('Session reset', { stopCamera: false });

    if (this.trackingEngine && typeof this.trackingEngine.resetSession === 'function') {
      await this.trackingEngine.resetSession();
    }
    if (this.selectionEngine) {
      this.selectionEngine.clearSelection('reset');
      this.selectionEngine.clearCategoryFilter?.();
    }
    if (this.arEngine) {
      this.arEngine.restoreHiddenPanels?.();
    }
    if (this.overlayManager) {
      this.overlayManager.refreshOverlay?.();
    }

    this._lastError = null;
    this._peakObjectCount = 0;
    this.refreshMetrics();
    this._syncSessionState();

    this.eventManager.emit(SYSTEM_EVENTS.VISION_SESSION_RESET, {
      timestamp: new Date().toISOString(),
    });
    return true;
  }

  getSessionDurationMs(nowMs = Date.now()) {
    if (!this._sessionActive) return 0;
    if (this._sessionPaused || this._segmentStartedAtMs <= 0) {
      return this._accumulatedDurationMs;
    }
    return this._accumulatedDurationMs + Math.max(0, nowMs - this._segmentStartedAtMs);
  }

  // ---- Adaptive Performance & Reduced Processing Mode ----

  setPerformanceProfile(profileId) {
    const valid = Object.values(PERFORMANCE_PROFILES).find((p) => p.id === profileId);
    if (!valid) return false;

    this.stateManager.updateSlice('performance', { profileId: valid.id });
    if (this.perceptionManager && typeof this.perceptionManager.setPerformanceMode === 'function') {
      const mapped = valid.id === 'performance' ? 'fast' : valid.id === 'quality' ? 'high-quality' : 'balanced';
      this.perceptionManager.setPerformanceMode(mapped);
    }

    this.eventManager.emit(SYSTEM_EVENTS.VISION_PERFORMANCE_ADAPTED, {
      profileId: valid.id,
      reason: 'Profile updated',
    });
    this.refreshMetrics();
    return true;
  }

  setReducedProcessingMode(enabled) {
    const active = Boolean(enabled);
    if (this.feedbackEngine) {
      this.feedbackEngine.updateSettings({ reducedProcessingMode: active });
    }
    if (active) {
      // Gracefully reduce heavy work while preserving core camera & overlay visibility
      this.setPerformanceProfile('performance');
      if (this.arEngine) {
        this.arEngine.updateSettings({ showParticles: false, showScanAnimation: false });
      }
      const state = this.stateManager.getState();
      if (this.perceptionManager && state.perception?.liveActive && !state.perception?.livePaused) {
        this.perceptionManager.pauseLiveProcessing();
      }
    }
    this.refreshMetrics();
    return active;
  }

  refreshMetrics() {
    const state = this.stateManager.getState();
    const averageFps = this._fpsMeter.getFps();
    const perceptionMs = Number(state.perception?.lastProcessingMs) || 0;
    const recogMs = Number(state.recognition?.lastDurationMs) || 0;
    const processingDurationMs = perceptionMs > 0 || recogMs > 0 ? Number((perceptionMs + recogMs).toFixed(1)) : null;

    const overlayMs = Number(state.overlay?.lastRenderMs) || 0;
    const arMs = Number(state.ar?.lastRenderMs) || 0;
    const renderingDurationMs = overlayMs > 0 || arMs > 0 ? Number((overlayMs + arMs).toFixed(2)) : null;

    const objectCount = Math.max(
      state.recognition?.objects?.length || 0,
      state.tracking?.records?.length || 0
    );
    if (objectCount > this._peakObjectCount) {
      this._peakObjectCount = objectCount;
    }

    const memory = readMemoryTelemetry();
    const feedbackSettings = this.feedbackEngine?.getSettings?.() || state.vision?.feedback?.settings || {};
    const currentProfileId = state.performance?.profileId || 'balanced';

    const loadEval = evaluateDeviceLoad({
      renderMs: renderingDurationMs || 0,
      processingMs: processingDurationMs || 0,
      objectCount,
      currentProfileId,
      adaptiveEnabled: Boolean(feedbackSettings.adaptivePerformance),
    });

    if (loadEval.shouldStepDown && loadEval.recommendedProfileId !== currentProfileId) {
      this.stateManager.updateSlice('performance', { profileId: loadEval.recommendedProfileId });
      this.eventManager.emit(SYSTEM_EVENTS.VISION_PERFORMANCE_ADAPTED, {
        profileId: loadEval.recommendedProfileId,
        previousProfileId: currentProfileId,
        reason: loadEval.reason,
      });
    }

    const cameraFps = state.camera?.status === CAMERA_STATES.ACTIVE ? averageFps : null;

    this.stateManager.updateSlice('vision', {
      metrics: {
        cameraFps,
        averageFps,
        processingDurationMs,
        renderingDurationMs,
        memory,
        loadLevel: loadEval.loadLevel,
        reducedProcessingMode: Boolean(feedbackSettings.reducedProcessingMode),
      },
    });
  }

  // ---- Internal Helpers ----

  _getActiveModulesList() {
    const state = this.stateManager.getState();
    const active = [];
    if (state.camera?.status === CAMERA_STATES.ACTIVE) active.push('Camera');
    if (state.perception?.liveActive && !state.perception?.livePaused) active.push('Perception');
    if (state.recognition?.status === 'RUNNING') active.push('Recognition');
    if (state.tracking?.active) active.push('Tracking');
    if ((state.selection?.selectedIds?.length || 0) > 0) active.push('Selection');
    if (state.overlay?.running) active.push('Overlay');
    if (state.ar?.sessionActive && !state.ar?.sessionPaused) active.push('AR Interface');
    return active;
  }

  _syncSessionState() {
    this.stateManager.updateSlice('vision', {
      initialized: this._initialized,
      session: {
        id: this._sessionId,
        status: this._status,
        active: this._sessionActive,
        paused: this._sessionPaused,
        startedAt: this._startedAt,
        durationMs: this.getSessionDurationMs(),
        activeModules: this._getActiveModulesList(),
        lastError: this._lastError,
      },
    });
  }

  _startMetricsPolling() {
    if (this._metricsTimer !== null || typeof setInterval !== 'function') return;
    this._metricsTimer = setInterval(() => {
      if (!this._sessionActive || this._sessionPaused) return;
      this.refreshMetrics();
      this._syncSessionState();
    }, 1000);
  }

  _stopMetricsPolling() {
    if (this._metricsTimer !== null && typeof clearInterval === 'function') {
      clearInterval(this._metricsTimer);
    }
    this._metricsTimer = null;
  }

  _attachListeners() {
    const recordFrameAndRefresh = () => {
      this._fpsMeter.recordFrame();
      this.refreshMetrics();
      if (this._sessionActive) {
        this._syncSessionState();
      }
    };

    const frameEvents = [
      SYSTEM_EVENTS.RECOGNITION_COMPLETED,
      SYSTEM_EVENTS.PERCEPTION_PROCESSING_UPDATED,
      SYSTEM_EVENTS.OVERLAY_UPDATED,
    ].filter(Boolean);

    for (const evt of frameEvents) {
      this._unsubs.push(this.eventManager.on(evt, recordFrameAndRefresh));
    }

    const syncEvents = [
      SYSTEM_EVENTS.CAMERA_STARTED,
      SYSTEM_EVENTS.CAMERA_STOPPED,
      SYSTEM_EVENTS.TRACKING_STARTED,
      SYSTEM_EVENTS.TRACKING_STOPPED,
      SYSTEM_EVENTS.SELECTION_CHANGED,
      SYSTEM_EVENTS.AR_SESSION_STARTED,
      SYSTEM_EVENTS.AR_SESSION_STOPPED,
    ].filter(Boolean);

    for (const evt of syncEvents) {
      this._unsubs.push(
        this.eventManager.on(evt, () => {
          this.refreshMetrics();
          this._syncSessionState();
        })
      );
    }
  }

  async _persistSessionMetadata(record) {
    if (!this.storageService || !this.stateManager.getSlice('storage')?.indexedDbReady) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.VISION_SESSIONS, record);
      const limit = this.stateManager.getSlice('settings')?.privacy?.retentionLimit || 50;
      await this.storageService.enforceRetention(STORAGE_STORES.VISION_SESSIONS, limit);
    } catch {
      // Non-fatal in private/restricted storage contexts
    }
  }

  destroy() {
    this._stopMetricsPolling();
    for (const unsub of this._unsubs) {
      if (typeof unsub === 'function') unsub();
    }
    this._unsubs = [];
    this._initialized = false;
  }
}
