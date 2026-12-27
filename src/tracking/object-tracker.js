/**
 * ARCANIS — Real-Time Object Tracking Engine (Phase 04 — Milestone 01)
 *
 * Tracks detected objects across consecutive camera frames using IoU,
 * bounding-box proximity, category matching, and frame timestamps.
 * Coordinates MovementAnalysisEngine (M02) and TrajectoryPredictionEngine (M03),
 * persists non-biometric metadata summaries into IndexedDB `tracking_records`,
 * and maintains strictly session-local temporary Tracking IDs (`TRK-XXXX`).
 *
 * Strict privacy & honesty guarantees:
 * - Tracking IDs exist ONLY within their active camera/detection session.
 * - Zero biometric identity recognition or cross-camera person matching.
 * - Never stores raw video frames.
 */

import {
  DB_CONFIG,
  DEFAULT_CONFIG,
  EVENTS,
  MODULE_STATUS,
  MOVEMENT_STATES,
  PREDICTION_STATES,
  TRACKING_STATES,
} from '../utils/constants.js';
import { createTrackingRecord } from '../storage/data-models.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'tracking-engine',
  name: 'Object Tracking Engine (IoU & Continuity)',
  domain: 'tracking',
  phase: 'Phase 04',
  milestone: 'P04-M01',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Session-local temporary multi-object tracking using IoU, proximity, category matching, loss grace periods, and expiration.',
  dependencies: ['detection-engine'],
});

export function computeBoundingBoxCenter(box) {
  if (!box) return { x: 0.5, y: 0.5 };
  return {
    x: Number((Number(box.x || 0) + Number(box.width || 0) / 2).toFixed(4)),
    y: Number((Number(box.y || 0) + Number(box.height || 0) / 2).toFixed(4)),
  };
}

export function computeIoU(a, b) {
  if (!a || !b) return 0;
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const interArea = interW * interH;
  if (interArea <= 0) return 0;
  const areaA = Math.max(0, a.width) * Math.max(0, a.height);
  const areaB = Math.max(0, b.width) * Math.max(0, b.height);
  const union = areaA + areaB - interArea;
  return union > 0 ? interArea / union : 0;
}

export function computeCenterDistance(posA, posB) {
  if (!posA || !posB) return 1;
  return Math.hypot(Number(posA.x) - Number(posB.x), Number(posA.y) - Number(posB.y));
}

function sizeSimilarity(a, b) {
  const areaA = Math.max(1e-5, Number(a?.width || 0) * Number(a?.height || 0));
  const areaB = Math.max(1e-5, Number(b?.width || 0) * Number(b?.height || 0));
  return Math.min(areaA, areaB) / Math.max(areaA, areaB);
}

export class ObjectTrackingEngine {
  /**
   * @param {{
   *   movementAnalyzer: import('../movement/movement-analyzer.js').MovementAnalysisEngine,
   *   trajectoryPredictor: import('../prediction/trajectory-predictor.js').TrajectoryPredictionEngine,
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   configManager?: import('../core/config.js').ConfigManager | null,
   *   storageManager?: import('../storage/storage-manager.js').StorageManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   * }} deps
   */
  constructor({
    movementAnalyzer,
    trajectoryPredictor,
    stateStore,
    eventBus,
    configManager = null,
    storageManager = null,
    logger = null,
  }) {
    this.movementAnalyzer = movementAnalyzer;
    this.trajectoryPredictor = trajectoryPredictor;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.configManager = configManager;
    this.storageManager = storageManager;
    this.logger = logger;

    /** @type {Map<string, object>} */
    this._tracks = new Map();
    this._trackSeq = 0;
    this._expiredCount = 0;
    this._sessionId = null;
    this._cameraSource = 'Inactive';
    this._deviceId = 'local-device';
    this._lastFrameDimensions = { width: 640, height: 360 };
    this._lastPersistAt = 0;
    this._unsubs = [];
  }

  init() {
    this._applyPreferencesToSubEngines();

    this._unsubs.push(
      this.eventBus.on(EVENTS.CONFIG_UPDATED, () => {
        this._applyPreferencesToSubEngines();
      }),
      this.eventBus.on(EVENTS.DETECTION_STARTED, (payload) => {
        this.startSession({
          sessionId: payload?.sessionId,
          cameraSource: payload?.cameraSource,
          deviceId: payload?.deviceId,
        });
      }),
      this.eventBus.on(EVENTS.DETECTION_UPDATED, (payload) => {
        this.processFrame(payload);
      }),
      this.eventBus.on(EVENTS.DETECTION_STOPPED, () => {
        void this._flushAllTracksToStorage();
        this._markTracksPausedOrCleared();
      }),
      this.eventBus.on(EVENTS.CAMERA_STOPPED, () => {
        void this._flushAllTracksToStorage();
        this.clearSession({ reason: 'camera-stopped' });
      })
    );

    this._publishState();
  }

  _getPrefs() {
    return {
      ...DEFAULT_CONFIG.trackingPreferences,
      ...(this.configManager?.get('trackingPreferences') || {}),
    };
  }

  _applyPreferencesToSubEngines() {
    const p = this._getPrefs();
    this.movementAnalyzer.configure({
      enabled: p.movementEnabled !== false,
      stationaryThresholdNorm: p.stationaryThresholdNorm,
    });
    this.trajectoryPredictor.configure({
      enabled: p.predictionEnabled !== false,
      horizonSeconds: p.predictionHorizonSec,
    });
  }

  updatePreferences(patch = {}) {
    const current = this._getPrefs();
    this.configManager?.update({
      trackingPreferences: { ...current, ...patch },
    });
    this._applyPreferencesToSubEngines();
    // Re-evaluate existing tracks immediately so UI toggles reflect right away
    this._reanalyzeActiveTracks();
    this._publishState();
    this.eventBus.emit(EVENTS.TRACKING_UPDATED, {
      sessionId: this._sessionId,
      cameraSource: this._cameraSource,
      tracks: this.getActiveTracks(),
      summary: this.getSummary(),
      frameDimensions: this._lastFrameDimensions,
    });
  }

  startSession({ sessionId = null, cameraSource = 'Camera', deviceId = null } = {}) {
    this._tracks.clear();
    this._trackSeq = 0;
    this._expiredCount = 0;
    this._sessionId = sessionId || `TRK-SES-${Date.now().toString(36).toUpperCase()}`;
    this._cameraSource = cameraSource || 'Camera';
    this._deviceId = deviceId || this.stateStore.getSlice('device')?.deviceId || 'local-device';
    this._publishState();
  }

  clearSession({ reason = 'user' } = {}) {
    this._tracks.clear();
    this._expiredCount = 0;
    this._publishState();
    this.eventBus.emit(EVENTS.TRACKING_UPDATED, {
      sessionId: this._sessionId,
      cameraSource: this._cameraSource,
      tracks: [],
      summary: this.getSummary(),
      frameDimensions: this._lastFrameDimensions,
      cleared: true,
      reason,
    });
    if (reason === 'user') {
      this.logger?.info('Tracking', 'Active tracking session cleared by user.');
    }
  }

  _markTracksPausedOrCleared() {
    // Keep last summary metrics cleared cleanly when detection stops
    this._tracks.clear();
    this._publishState();
    this.eventBus.emit(EVENTS.TRACKING_UPDATED, {
      sessionId: this._sessionId,
      cameraSource: this._cameraSource,
      tracks: [],
      summary: this.getSummary(),
      frameDimensions: this._lastFrameDimensions,
    });
  }

  getActiveTracks() {
    return Array.from(this._tracks.values());
  }

  /**
   * Process a single frame of Phase 02 object detections.
   * @param {{
   *   sessionId?: string,
   *   cameraSource?: string,
   *   detections?: Array<object>,
   *   frameDimensions?: { width: number, height: number },
   *   timestampMs?: number,
   * }} payload
   */
  processFrame(payload = {}) {
    const prefs = this._getPrefs();
    const frameDims = payload.frameDimensions || this._lastFrameDimensions;
    this._lastFrameDimensions = frameDims;

    if (!prefs.enabled) {
      if (this._tracks.size > 0) this._tracks.clear();
      this._publishState();
      return { tracks: [], summary: this.getSummary() };
    }

    const nowMs = Number.isFinite(Number(payload.timestampMs)) ? Number(payload.timestampMs) : Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const detections = Array.isArray(payload.detections) ? payload.detections : [];

    // Ensure session continuity (new camera or session resets session-local IDs)
    if (payload.sessionId && payload.sessionId !== this._sessionId) {
      this.startSession({
        sessionId: payload.sessionId,
        cameraSource: payload.cameraSource || this._cameraSource,
        deviceId: this.stateStore.getSlice('device')?.deviceId,
      });
    } else if (!this._sessionId) {
      this.startSession({
        sessionId: `TRK-SES-${Date.now().toString(36).toUpperCase()}`,
        cameraSource: payload.cameraSource || 'Camera',
      });
    }
    if (payload.cameraSource) this._cameraSource = payload.cameraSource;

    const existingTracks = Array.from(this._tracks.values());
    const iouThreshold = Number(prefs.iouThreshold ?? 0.18);
    const maxProximity = Number(prefs.maxProximity ?? 0.18);
    const maxHistory = Math.max(5, Math.min(60, Number(prefs.maxHistoryLength ?? 28)));
    const lostGraceMs = Math.max(300, Number(prefs.lostGraceMs ?? 1200));
    const expireTimeoutMs = Math.max(lostGraceMs + 400, Number(prefs.expireTimeoutMs ?? 3500));
    const maxActiveTracks = Math.max(8, Math.min(64, Number(prefs.maxActiveTracks ?? 32)));

    // 1. Score all valid (track, detection) candidate pairs (same category)
    const candidates = [];
    for (let ti = 0; ti < existingTracks.length; ti++) {
      const trk = existingTracks[ti];
      if (trk.status === TRACKING_STATES.EXPIRED) continue;

      for (let di = 0; di < detections.length; di++) {
        const det = detections[di];
        if (!det?.boundingBox) continue;
        if (trk.category !== det.category) continue;

        const detCenter = computeBoundingBoxCenter(det.boundingBox);
        const iou = computeIoU(trk.currentBox, det.boundingBox);
        const dist = computeCenterDistance(trk.currentPosition, detCenter);
        const sizeSim = sizeSimilarity(trk.currentBox, det.boundingBox);

        const passesIoU = iou >= iouThreshold;
        const passesProximity = dist <= maxProximity && sizeSim >= 0.35;
        if (!passesIoU && !passesProximity) continue;

        const proximityScore = Math.max(0, 1 - dist / Math.max(0.01, maxProximity));
        const recencyBonus = trk.status === TRACKING_STATES.MISSING ? -0.05 : 0.05;
        const score = iou * 0.65 + proximityScore * 0.35 + recencyBonus;
        candidates.push({ ti, di, score, iou, dist });
      }
    }

    // 2. Greedy 1-to-1 optimal assignment
    candidates.sort((a, b) => b.score - a.score);
    const matchedTrackIdx = new Set();
    const matchedDetIdx = new Set();

    for (const c of candidates) {
      if (matchedTrackIdx.has(c.ti) || matchedDetIdx.has(c.di)) continue;
      matchedTrackIdx.add(c.ti);
      matchedDetIdx.add(c.di);

      const trk = existingTracks[c.ti];
      const det = detections[c.di];
      const center = computeBoundingBoxCenter(det.boundingBox);
      const wasMissing = trk.status === TRACKING_STATES.MISSING;

      trk.detectionId = det.detectionId || trk.detectionId;
      trk.confidence = Number(det.confidence ?? trk.confidence);
      trk.previousBox = { ...trk.currentBox };
      trk.currentBox = { ...det.boundingBox };
      trk.previousPosition = { ...trk.currentPosition };
      trk.currentPosition = { x: center.x, y: center.y, timestampMs: nowMs, timestamp: nowIso };
      trk.lastDetectedAt = nowMs;
      trk.lastSeen = nowIso;
      trk.missedFrames = 0;
      trk.hitCount += 1;
      trk.status = wasMissing ? TRACKING_STATES.REACQUIRED : TRACKING_STATES.ACTIVE;
      trk.history.push({ x: center.x, y: center.y, timestampMs: nowMs, timestamp: nowIso });
      if (trk.history.length > maxHistory) {
        trk.history.splice(0, trk.history.length - maxHistory);
      }
    }

    // 3. Handle unmatched existing tracks (temporary loss vs expiration)
    const expiredTracks = [];
    for (let ti = 0; ti < existingTracks.length; ti++) {
      if (matchedTrackIdx.has(ti)) continue;
      const trk = existingTracks[ti];
      trk.missedFrames += 1;
      const elapsedLostMs = nowMs - trk.lastDetectedAt;

      if (elapsedLostMs >= expireTimeoutMs) {
        trk.status = TRACKING_STATES.EXPIRED;
        expiredTracks.push(trk);
        this._tracks.delete(trk.trackingId);
        this._expiredCount += 1;
      } else if (elapsedLostMs >= lostGraceMs || trk.missedFrames >= 2) {
        trk.status = TRACKING_STATES.MISSING;
      }
    }

    // 4. Spawn new temporary tracks for unmatched detections (bounded by maxActiveTracks)
    for (let di = 0; di < detections.length; di++) {
      if (matchedDetIdx.has(di)) continue;
      if (this._tracks.size >= maxActiveTracks) break;
      const det = detections[di];
      if (!det?.boundingBox) continue;

      this._trackSeq += 1;
      const trackingId = `TRK-${String(this._trackSeq).padStart(4, '0')}`;
      const center = computeBoundingBoxCenter(det.boundingBox);
      const pos = { x: center.x, y: center.y, timestampMs: nowMs, timestamp: nowIso };

      const newTrack = {
        trackingId,
        detectionId: det.detectionId || trackingId,
        category: det.category || 'object',
        displayLabel: det.displayLabel || det.category || 'Object',
        group: det.group || 'everyday',
        confidence: Number(det.confidence ?? 0),
        currentBox: { ...det.boundingBox },
        previousBox: null,
        currentPosition: pos,
        previousPosition: null,
        firstDetectedAt: nowMs,
        lastDetectedAt: nowMs,
        firstSeen: nowIso,
        lastSeen: nowIso,
        status: TRACKING_STATES.NEW,
        cameraSource: this._cameraSource,
        sessionId: this._sessionId,
        deviceId: this._deviceId,
        missedFrames: 0,
        hitCount: 1,
        history: [pos],
        movement: null,
        prediction: null,
      };
      this._tracks.set(trackingId, newTrack);
    }

    // 5. Run Movement Analysis (M02) & Short-Term Trajectory Prediction (M03)
    this._reanalyzeActiveTracks(frameDims);

    // 6. Persist expired tracks + periodic active snapshots to IndexedDB (metadata only)
    for (const exp of expiredTracks) {
      void this._persistTrack(exp);
    }
    if (this._tracks.size > 0 && nowMs - this._lastPersistAt >= 3000) {
      this._lastPersistAt = nowMs;
      void this._flushAllTracksToStorage();
    }

    // 7. Update centralized StateStore & emit TRACKING_UPDATED
    this._publishState();
    const tracks = this.getActiveTracks();
    const summary = this.getSummary();

    this.eventBus.emit(EVENTS.TRACKING_UPDATED, {
      sessionId: this._sessionId,
      cameraSource: this._cameraSource,
      tracks,
      summary,
      frameDimensions: frameDims,
      timestampMs: nowMs,
    });

    return { tracks, summary };
  }

  _reanalyzeActiveTracks(frameDims = this._lastFrameDimensions) {
    for (const trk of this._tracks.values()) {
      trk.movement = this.movementAnalyzer.analyzeTrack(trk, frameDims);
      trk.prediction = this.trajectoryPredictor.predictTrack(trk, trk.movement);
    }
  }

  getSummary() {
    const tracks = this.getActiveTracks();
    let activeCount = 0;
    let movingCount = 0;
    let stationaryCount = 0;
    let lostCount = 0;
    let predictionsAvailable = 0;
    let predictionsUncertain = 0;
    const directionCounts = {};

    for (const t of tracks) {
      if (t.status === TRACKING_STATES.MISSING) {
        lostCount += 1;
      } else if (t.status !== TRACKING_STATES.EXPIRED) {
        activeCount += 1;
      }

      const dir = t.movement?.direction || MOVEMENT_STATES.INSUFFICIENT_DATA;
      directionCounts[dir] = (directionCounts[dir] || 0) + 1;

      if (t.movement?.status === MOVEMENT_STATES.STATIONARY) {
        stationaryCount += 1;
      } else if (
        t.movement?.status === MOVEMENT_STATES.MOVING ||
        t.movement?.status === MOVEMENT_STATES.DIRECTION_CHANGING
      ) {
        movingCount += 1;
      }

      if (t.prediction?.state === PREDICTION_STATES.AVAILABLE) {
        predictionsAvailable += 1;
      } else if (t.prediction?.state === PREDICTION_STATES.UNCERTAIN) {
        predictionsUncertain += 1;
      }
    }

    return {
      totalTracked: tracks.length,
      activeCount,
      movingCount,
      stationaryCount,
      lostCount,
      expiredCount: this._expiredCount,
      predictionsAvailable,
      predictionsUncertain,
      directionCounts,
    };
  }

  async _persistTrack(track) {
    if (!this.storageManager || !track?.sessionId || !track?.trackingId) return;
    try {
      // Save compact non-biometric metadata only (bounded last 15 normalized points, zero video)
      const compactPositions = (track.history || []).slice(-15).map((p) => ({
        x: p.x,
        y: p.y,
        timestamp: p.timestamp,
      }));
      const rec = createTrackingRecord({
        trackingId: `${track.sessionId}-${track.trackingId}`,
        sessionId: track.sessionId,
        category: track.category,
        positions: compactPositions,
        firstSeen: track.firstSeen,
        lastSeen: track.lastSeen,
        status: track.status,
      });
      await this.storageManager.put(DB_CONFIG.STORES.TRACKING_RECORDS, {
        ...rec,
        shortTrackingId: track.trackingId,
        cameraSource: track.cameraSource,
        deviceId: track.deviceId,
        movementDirection: track.movement?.direction || MOVEMENT_STATES.INSUFFICIENT_DATA,
        speedPxPerSec: track.movement?.speedPxPerSec || 0,
        predictionState: track.prediction?.state || PREDICTION_STATES.INSUFFICIENT_DATA,
      });
    } catch {
      // Non-fatal persistence failure never stalls real-time tracking
    }
  }

  async _flushAllTracksToStorage() {
    for (const trk of this._tracks.values()) {
      await this._persistTrack(trk);
    }
  }

  _publishState() {
    const prefs = this._getPrefs();
    const tracks = this.getActiveTracks();
    const summary = this.getSummary();
    this.stateStore.updateSlice('tracking', {
      implemented: true,
      enabled: prefs.enabled !== false,
      movementEnabled: prefs.movementEnabled !== false,
      predictionEnabled: prefs.predictionEnabled !== false,
      status: !prefs.enabled
        ? 'Disabled'
        : tracks.length > 0
          ? `Tracking (${summary.activeCount} active)`
          : 'Standby',
      sessionId: this._sessionId,
      cameraSource: this._cameraSource,
      activeTracks: summary.activeCount,
      tracks,
      summary,
    });
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
    this._tracks.clear();
  }
}
