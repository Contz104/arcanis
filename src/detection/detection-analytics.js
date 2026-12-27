/**
 * ARCANIS — Detection Analytics & Batched Session Persistence Engine
 * Phase 02 — Milestone 05
 *
 * Collects real detection observation counts, category distribution, person &
 * animal totals, max simultaneous people, inference duration, and processing FPS.
 * Clearly distinguishes frame observations from Phase 04 unique tracked objects.
 * Persists session summaries cleanly into IndexedDB using batched aggregation
 * (never writes every frame and never stores raw camera footage or face images).
 */

import { DB_CONFIG, EVENTS, MODULE_STATUS } from '../utils/constants.js';
import { createDetectionRecord, createDetectionSession } from '../storage/data-models.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'detection-analytics',
  name: 'Detection Analytics & Persistence Engine',
  domain: 'detection',
  phase: 'Phase 02',
  milestone: 'P02-M05',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Aggregates real inference observations, computes processing FPS, and batches session summaries to IndexedDB.',
  dependencies: ['detection-engine', 'storage-engine'],
});

const BATCH_FLUSH_FRAMES = 20;
const MAX_RECENT_EVENTS = 25;

export class DetectionAnalyticsEngine {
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
    this._stats = this._createEmptyStats();
    this._inferenceSumMs = 0;
    this._framesSinceFlush = 0;
    this._fpsWindowStart = 0;
    this._fpsWindowFrames = 0;
    this._pendingSampleRecords = [];
    this._unsubs = [];
  }

  async init() {
    this._unsubs.push(
      this.eventBus.on(EVENTS.DETECTION_STARTED, (payload) => {
        void this._onSessionStart(payload);
      }),
      this.eventBus.on(EVENTS.DETECTION_UPDATED, (payload) => {
        void this._onDetectionUpdated(payload);
      }),
      this.eventBus.on(EVENTS.DETECTION_STOPPED, (payload) => {
        void this._onSessionStop(payload);
      }),
      this.eventBus.on(EVENTS.STORAGE_UPDATED, () => {
        void this.refreshSavedSessions();
      })
    );

    await this.refreshSavedSessions();
  }

  async refreshSavedSessions() {
    if (!this.storageManager) return [];
    try {
      const sessions = await this.storageManager.getAll(DB_CONFIG.STORES.DETECTION_SESSIONS);
      sessions.sort((a, b) => String(b.startTime || '').localeCompare(String(a.startTime || '')));
      this.stateStore.updateSlice('detection', { savedSessions: sessions.slice(0, 30) });
      return sessions;
    } catch {
      return [];
    }
  }

  getStats() {
    return {
      ...this._stats,
      categoryDistribution: { ...this._stats.categoryDistribution },
      recentEvents: this._stats.recentEvents.slice(),
    };
  }

  _createEmptyStats() {
    return {
      totalObservations: 0,
      peopleObservations: 0,
      maxSimultaneousPeople: 0,
      animalObservations: 0,
      categoryDistribution: {},
      lastInferenceMs: 0,
      averageInferenceMs: 0,
      processingFps: 0,
      framesProcessed: 0,
      recentEvents: [],
      sessionStartedAt: null,
    };
  }

  async _onSessionStart(payload) {
    this._stats = this._createEmptyStats();
    this._stats.sessionStartedAt = payload.startedAt || new Date().toISOString();
    this._inferenceSumMs = 0;
    this._framesSinceFlush = 0;
    this._fpsWindowStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._fpsWindowFrames = 0;
    this._pendingSampleRecords = [];

    this._activeSession = createDetectionSession({
      sessionId: payload.sessionId,
      deviceId: payload.deviceId || 'local-device',
      cameraSource: payload.cameraSource || 'Camera',
      startTime: this._stats.sessionStartedAt,
      status: 'active',
      summary: {
        modelId: payload.modelInfo?.id || 'unknown',
        modelName: payload.modelInfo?.name || 'unknown',
        backend: payload.backend || 'Unknown',
        totalObservations: 0,
        peopleObservations: 0,
        maxSimultaneousPeople: 0,
        animalObservations: 0,
        categoryDistribution: {},
      },
    });

    if (this.storageManager) {
      try {
        await this.storageManager.put(DB_CONFIG.STORES.DETECTION_SESSIONS, this._activeSession);
        await this.refreshSavedSessions();
      } catch {
        // Non-fatal
      }
    }

    this._syncAndEmit();
  }

  async _onDetectionUpdated(payload) {
    if (!payload) return;
    const detections = Array.isArray(payload.detections) ? payload.detections : [];
    const counters = payload.counters || {};

    this._stats.framesProcessed += 1;
    this._stats.lastInferenceMs = Number(payload.inferenceMs || 0);
    this._inferenceSumMs += this._stats.lastInferenceMs;
    this._stats.averageInferenceMs = Math.round(this._inferenceSumMs / this._stats.framesProcessed);

    // Real processing FPS window
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._fpsWindowFrames += 1;
    const elapsed = now - this._fpsWindowStart;
    if (elapsed >= 1000) {
      this._stats.processingFps = Number(((this._fpsWindowFrames * 1000) / elapsed).toFixed(1));
      this._fpsWindowFrames = 0;
      this._fpsWindowStart = now;
    } else if (this._stats.lastInferenceMs > 0 && this._stats.processingFps === 0) {
      this._stats.processingFps = Number(Math.min(60, 1000 / Math.max(16, payload.effectiveIntervalMs || this._stats.lastInferenceMs)).toFixed(1));
    }

    this._stats.totalObservations += detections.length;
    this._stats.peopleObservations += Number(counters.people || 0);
    this._stats.animalObservations += Number(counters.animals || 0);
    if (Number(counters.people || 0) > this._stats.maxSimultaneousPeople) {
      this._stats.maxSimultaneousPeople = Number(counters.people || 0);
    }

    for (const d of detections) {
      this._stats.categoryDistribution[d.category] = (this._stats.categoryDistribution[d.category] || 0) + 1;
    }

    if (detections.length > 0) {
      const labels = detections.map((d) => `${d.displayLabel} (${Math.round(d.confidence * 100)}%)`).join(', ');
      this._stats.recentEvents = [
        {
          timestamp: payload.timestamp,
          count: detections.length,
          summary: labels,
          inferenceMs: this._stats.lastInferenceMs,
        },
        ...this._stats.recentEvents,
      ].slice(0, MAX_RECENT_EVENTS);

      // Buffer metadata sample (never raw video/images) for batched DB persistence
      if (this._pendingSampleRecords.length < 40) {
        const top = detections[0];
        this._pendingSampleRecords.push({
          ...createDetectionRecord({
            recordId: `${payload.sessionId}-${top.detectionId}`,
            sessionId: payload.sessionId,
            deviceId: payload.deviceId,
            category: top.category,
            trackingId: null,
            confidence: top.confidence,
            boundingBox: top.boundingBox,
            timestamp: top.timestamp,
          }),
          cameraSource: payload.cameraSource || 'Camera',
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

  async _onSessionStop(payload) {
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
        ...this._activeSession.summary,
        framesProcessed: this._stats.framesProcessed,
        totalObservations: this._stats.totalObservations,
        peopleObservations: this._stats.peopleObservations,
        maxSimultaneousPeople: this._stats.maxSimultaneousPeople,
        animalObservations: this._stats.animalObservations,
        averageInferenceMs: this._stats.averageInferenceMs,
        processingFps: this._stats.processingFps,
        categoryDistribution: { ...this._stats.categoryDistribution },
      };

      await this.storageManager.put(DB_CONFIG.STORES.DETECTION_SESSIONS, this._activeSession);

      if (status === 'completed') {
        await this.storageManager.put(DB_CONFIG.STORES.ANALYTICS_SUMMARIES, {
          summaryId: `SUM-${this._activeSession.sessionId}`,
          sessionId: this._activeSession.sessionId,
          createdAt: endTime || new Date().toISOString(),
          ...this._activeSession.summary,
        });
      }

      const toFlush = this._pendingSampleRecords.splice(0, 20);
      for (const rec of toFlush) {
        await this.storageManager.put(DB_CONFIG.STORES.DETECTION_RECORDS, rec);
      }
      await this.refreshSavedSessions();
    } catch (err) {
      this.logger?.warn('Analytics', `Batched session flush failed: ${err?.message || err}`);
    }
  }

  _syncAndEmit() {
    const snapshot = this.getStats();
    this.stateStore.updateSlice('detection', { analytics: snapshot });
    this.eventBus.emit(EVENTS.DETECTION_ANALYTICS_UPDATED, snapshot);
    this.eventBus.emit(EVENTS.ANALYTICS_UPDATED, snapshot);
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
  }
}
