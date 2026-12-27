/**
 * ARCANIS — Facial Detection Analytics & Privacy-Safe IndexedDB Persistence
 * Phase 03 — Milestone 04
 *
 * Tracks real facial detection observations, confidence overview (avg/min/max),
 * observable cue counts, timeline activity over time, and session summaries.
 *
 * PRIVACY GUARANTEE:
 * Stores aggregate metadata ONLY (`face_sessions`, `face_detection_records`) —
 * NEVER saves facial images, raw video frames, or raw 478 landmark vectors.
 * Supports filtering by session, device, and camera source + confirmed clear.
 */

import { DB_CONFIG, EVENTS, MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'face-analytics',
  name: 'Facial Detection Analytics & History',
  domain: 'face',
  phase: 'Phase 03',
  milestone: 'P03-M04',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Computes real-time face counts, confidence stats, cue activity timeline, and privacy-safe IndexedDB summaries.',
  dependencies: ['face-detection', 'storage-engine'],
});

const BATCH_FLUSH_FRAMES = 20;
const MAX_TIMELINE = 30;

export class FaceAnalyticsEngine {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   storageManager?: import('../storage/storage-manager.js').StorageManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   * }} deps
   */
  constructor({ stateStore, eventBus, storageManager = null, logger = null }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.storageManager = storageManager;
    this.logger = logger;

    this._activeSession = null;
    this._stats = this._emptyStats();
    this._confSum = 0;
    this._confCount = 0;
    this._infSum = 0;
    this._fpsStart = 0;
    this._fpsFrames = 0;
    this._framesSinceFlush = 0;
    this._pendingRecords = [];
    this._unsubs = [];
  }

  async init() {
    this._unsubs.push(
      this.eventBus.on(EVENTS.FACE_DETECTION_STARTED, (p) => void this._onStart(p)),
      this.eventBus.on(EVENTS.FACE_DETECTION_UPDATED, (p) => void this._onUpdate(p)),
      this.eventBus.on(EVENTS.FACE_DETECTION_STOPPED, (p) => void this._onStop(p)),
      this.eventBus.on(EVENTS.STORAGE_UPDATED, () => void this.refreshHistory())
    );
    await this.refreshHistory();
  }

  async refreshHistory() {
    if (!this.storageManager) return { sessions: [], records: [] };
    try {
      const sessions = await this.storageManager.getAll(DB_CONFIG.STORES.FACE_SESSIONS);
      const records = await this.storageManager.getAll(DB_CONFIG.STORES.FACE_DETECTION_RECORDS);
      sessions.sort((a, b) => String(b.startTime || '').localeCompare(String(a.startTime || '')));
      records.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
      this.stateStore.updateSlice('face', {
        savedSessions: sessions.slice(0, 40),
        savedRecords: records.slice(0, 80),
      });
      return { sessions, records };
    } catch {
      return { sessions: [], records: [] };
    }
  }

  /**
   * Filter stored facial detection records by sessionId, deviceId, and cameraSource.
   */
  filterSavedRecords({ sessionId = 'all', deviceId = 'all', cameraSource = 'all' } = {}) {
    const records = this.stateStore.getSlice('face')?.savedRecords || [];
    return records.filter((r) => {
      if (sessionId !== 'all' && r.sessionId !== sessionId) return false;
      if (deviceId !== 'all' && r.deviceId !== deviceId) return false;
      if (cameraSource !== 'all' && r.cameraSource !== cameraSource) return false;
      return true;
    });
  }

  async clearHistory({ confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit confirmation required to clear facial detection history.' };
    }
    if (this.storageManager) {
      await this.storageManager.clearStore(DB_CONFIG.STORES.FACE_SESSIONS, { confirmed: true });
      await this.storageManager.clearStore(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, { confirmed: true });
    }
    this._stats = this._emptyStats();
    this.stateStore.updateSlice('face', {
      analytics: this._cloneStats(),
      savedSessions: [],
      savedRecords: [],
    });
    this.logger?.warn('FaceAnalytics', 'Cleared stored facial detection history.');
    return { ok: true };
  }

  _emptyStats() {
    return {
      totalFaceObservations: 0,
      maxSimultaneousFaces: 0,
      framesProcessed: 0,
      lastInferenceMs: 0,
      averageInferenceMs: 0,
      processingFps: 0,
      averageConfidence: 0,
      minConfidence: 0,
      maxConfidence: 0,
      cueCounts: {},
      timeline: [],
      sessionStartedAt: null,
    };
  }

  _cloneStats() {
    return {
      ...this._stats,
      cueCounts: { ...this._stats.cueCounts },
      timeline: this._stats.timeline.slice(),
    };
  }

  async _onStart(payload) {
    this._stats = this._emptyStats();
    this._stats.sessionStartedAt = payload.startedAt || new Date().toISOString();
    this._confSum = 0;
    this._confCount = 0;
    this._infSum = 0;
    this._fpsStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._fpsFrames = 0;
    this._framesSinceFlush = 0;
    this._pendingRecords = [];

    this._activeSession = {
      sessionId: payload.sessionId,
      deviceId: payload.deviceId || 'local-device',
      cameraSource: payload.cameraSource || 'Camera',
      startTime: this._stats.sessionStartedAt,
      endTime: null,
      status: 'active',
      modelId: payload.modelInfo?.id || 'mediapipe-face-landmarker',
      backend: payload.backend || 'Unknown',
      summary: {
        totalFaceObservations: 0,
        maxSimultaneousFaces: 0,
        averageConfidence: 0,
        cueCounts: {},
      },
    };

    if (this.storageManager) {
      try {
        await this.storageManager.put(DB_CONFIG.STORES.FACE_SESSIONS, this._activeSession);
        await this.refreshHistory();
      } catch {
        // Non-fatal
      }
    }
    this._syncAndEmit();
  }

  async _onUpdate(payload) {
    if (!payload) return;
    const faces = Array.isArray(payload.publicFaces) ? payload.publicFaces : [];
    const cues = Array.isArray(payload.observedCues) ? payload.observedCues : [];

    this._stats.framesProcessed += 1;
    this._stats.lastInferenceMs = Number(payload.inferenceMs || 0);
    this._infSum += this._stats.lastInferenceMs;
    this._stats.averageInferenceMs = Math.round(this._infSum / this._stats.framesProcessed);

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._fpsFrames += 1;
    const elapsed = now - this._fpsStart;
    if (elapsed >= 1000) {
      this._stats.processingFps = Number(((this._fpsFrames * 1000) / elapsed).toFixed(1));
      this._fpsFrames = 0;
      this._fpsStart = now;
    } else if (this._stats.processingFps === 0 && this._stats.lastInferenceMs > 0) {
      this._stats.processingFps = Number(Math.min(60, 1000 / Math.max(16, payload.effectiveIntervalMs || this._stats.lastInferenceMs)).toFixed(1));
    }

    this._stats.totalFaceObservations += faces.length;
    if (faces.length > this._stats.maxSimultaneousFaces) {
      this._stats.maxSimultaneousFaces = faces.length;
    }

    for (const f of faces) {
      const conf = Number(f.confidence || 0);
      this._confSum += conf;
      this._confCount += 1;
      this._stats.averageConfidence = Number((this._confSum / this._confCount).toFixed(3));
      this._stats.minConfidence = this._confCount === 1 ? conf : Math.min(this._stats.minConfidence, conf);
      this._stats.maxConfidence = Math.max(this._stats.maxConfidence, conf);
    }

    for (const c of cues) {
      this._stats.cueCounts[c.label] = (this._stats.cueCounts[c.label] || 0) + 1;
    }

    if (faces.length > 0) {
      const cueSummary = cues.length > 0 ? cues.map((c) => c.label).slice(0, 3).join(', ') : 'No cues active';
      this._stats.timeline = [
        {
          timestamp: payload.timestamp,
          faceCount: faces.length,
          avgConfidence: Number((faces.reduce((s, f) => s + f.confidence, 0) / faces.length).toFixed(2)),
          cueSummary,
          inferenceMs: this._stats.lastInferenceMs,
        },
        ...this._stats.timeline,
      ].slice(0, MAX_TIMELINE);

      // Privacy-safe metadata sample ONLY (zero images, zero 478 landmark arrays!)
      if (this._pendingRecords.length < 40) {
        const primary = faces[0];
        this._pendingRecords.push({
          recordId: `${payload.sessionId}-${primary.detectionId}`,
          sessionId: payload.sessionId,
          deviceId: payload.deviceId || 'local-device',
          cameraSource: payload.cameraSource || 'Camera',
          timestamp: payload.timestamp,
          faceCount: faces.length,
          confidence: primary.confidence,
          status: primary.status,
          cues: primary.cues.map((c) => c.label),
        });
      }
    }

    this._framesSinceFlush += 1;
    if (this._framesSinceFlush >= BATCH_FLUSH_FRAMES) {
      this._framesSinceFlush = 0;
      await this._flushBatch('active');
    }

    this._syncAndEmit();
  }

  async _onStop(payload) {
    if (!this._activeSession) return;
    await this._flushBatch('completed', payload?.stoppedAt || new Date().toISOString());
    this._activeSession = null;
    this._syncAndEmit();
  }

  async _flushBatch(status, endTime = null) {
    if (!this.storageManager || !this._activeSession) return;
    try {
      this._activeSession.status = status;
      if (endTime) this._activeSession.endTime = endTime;
      this._activeSession.summary = {
        totalFaceObservations: this._stats.totalFaceObservations,
        maxSimultaneousFaces: this._stats.maxSimultaneousFaces,
        framesProcessed: this._stats.framesProcessed,
        averageConfidence: this._stats.averageConfidence,
        averageInferenceMs: this._stats.averageInferenceMs,
        processingFps: this._stats.processingFps,
        cueCounts: { ...this._stats.cueCounts },
      };

      await this.storageManager.put(DB_CONFIG.STORES.FACE_SESSIONS, this._activeSession);
      const batch = this._pendingRecords.splice(0, 20);
      for (const rec of batch) {
        await this.storageManager.put(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, rec);
      }
      await this.refreshHistory();
    } catch (err) {
      this.logger?.warn('FaceAnalytics', `Batched face session flush failed: ${err?.message || err}`);
    }
  }

  _syncAndEmit() {
    const snap = this._cloneStats();
    this.stateStore.updateSlice('face', { analytics: snap });
    this.eventBus.emit(EVENTS.FACE_ANALYTICS_UPDATED, snap);
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
  }
}
