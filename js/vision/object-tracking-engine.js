/**
 * ARCANIS — The Arcane Vision Engine
 * Object Tracking Engine (Phase 03 — Milestone 03)
 *
 * Consumes existing Visual Recognition detections passively (zero duplicate
 * camera streams or inference loops), associates repeated detections via IoU +
 * proximity, manages temporary tracking lifecycle states (New, Active,
 * Temporarily Missing, Reacquired, Expired), persists non-sensitive session
 * history in IndexedDB, and feeds tracked records + image-space trails into
 * the existing Digital Overlay System.
 */

import {
  DEFAULT_TRACKING_CONFIG,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
  TRACKING_STATUSES,
} from '../utils/constants.js';
import { TrackingIdManager } from './tracking-id-manager.js';
import { DetectionAssociationEngine } from './detection-association.js';
import { TrackingHistoryManager } from './tracking-history.js';

export const MODULE_META = Object.freeze({
  name: 'ObjectTrackingEngine',
  milestone: 'Phase 03 — Milestone 03',
  implemented: true,
});

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function validateTrackingConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_TRACKING_CONFIG.enabled,
    maxActiveRecords: Math.round(clampNum(src.maxActiveRecords, 1, 16, DEFAULT_TRACKING_CONFIG.maxActiveRecords)),
    associationThreshold: Number(
      clampNum(src.associationThreshold, 0.1, 0.8, DEFAULT_TRACKING_CONFIG.associationThreshold).toFixed(2)
    ),
    missedFrameTolerance: Math.round(
      clampNum(src.missedFrameTolerance, 1, 15, DEFAULT_TRACKING_CONFIG.missedFrameTolerance)
    ),
    historyRetention: Math.round(clampNum(src.historyRetention, 10, 200, DEFAULT_TRACKING_CONFIG.historyRetention)),
    showTrails: typeof src.showTrails === 'boolean' ? src.showTrails : DEFAULT_TRACKING_CONFIG.showTrails,
    trailDurationMs: Math.round(clampNum(src.trailDurationMs, 1000, 8000, DEFAULT_TRACKING_CONFIG.trailDurationMs)),
    showTrackingLabels:
      typeof src.showTrackingLabels === 'boolean' ? src.showTrackingLabels : DEFAULT_TRACKING_CONFIG.showTrackingLabels,
    showTrackingStatus:
      typeof src.showTrackingStatus === 'boolean' ? src.showTrackingStatus : DEFAULT_TRACKING_CONFIG.showTrackingStatus,
  };
}

export class ObjectTrackingEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;

    this.idManager = new TrackingIdManager();
    this.associationEngine = new DetectionAssociationEngine();
    this.historyManager = new TrackingHistoryManager({
      storageService: this.storageService,
      stateManager: this.stateManager,
      eventManager: this.eventManager,
    });

    this._initialized = false;
    this._active = false;
    this._config = validateTrackingConfig(DEFAULT_TRACKING_CONFIG);
    this._lastProcessingMs = 0;
    this._lastRecogTimestamp = null;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadConfig();
    await this.historyManager.load();
    this._attachListeners();
    this._syncState({ status: this._config.enabled ? 'READY' : 'DISABLED' });
  }

  startSession() {
    if (!this._config.enabled) return false;
    if (this._active) return true;
    this._active = true;
    const sessionId = this.idManager.resetSession();
    this._syncState({ status: 'TRACKING ACTIVE' });
    this.eventManager.emit(SYSTEM_EVENTS.TRACKING_STARTED, {
      sessionId,
      timestamp: new Date().toISOString(),
    });
    return true;
  }

  async stopSession(reason = 'user') {
    const wasActive = this._active;
    this._active = false;

    const expired = this.idManager.expireAll();
    for (const rec of expired) {
      this.eventManager.emit(SYSTEM_EVENTS.TRACKING_RECORD_EXPIRED, {
        trackingId: rec.trackingId,
        category: rec.category,
        updateCount: rec.updateCount,
        reason,
      });
      if (rec.updateCount >= 2) {
        await this.historyManager.saveTrackRecord(rec, this._config.historyRetention);
      }
    }

    this._syncState({ status: this._config.enabled ? 'READY' : 'DISABLED' });

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.TRACKING_STOPPED, {
        reason,
        expiredCount: expired.length,
        timestamp: new Date().toISOString(),
      });
    }
  }

  async resetSession() {
    await this.stopSession('reset');
    if (this._config.enabled) {
      this.startSession();
    }
  }

  /**
   * Process a frame's object detections through DetectionAssociationEngine and update all tracking records.
   * Works cleanly for both live camera recognition frames and deterministic unit-test inputs.
   * @param {Array<object>} detections
   * @param {{ imageDims?: { width: number, height: number }, nowMs?: number }} [options]
   */
  processFrameDetections(detections, { imageDims = { width: 640, height: 480 }, nowMs = Date.now() } = {}) {
    if (!this._config.enabled) {
      return { processed: false, records: [] };
    }

    if (!this._active) {
      this.startSession();
    }

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const activeBefore = this.idManager.getActiveRecords();

    const { matchedPairs, unmatchedDetections, unmatchedTracks } = this.associationEngine.associate(
      activeBefore,
      detections,
      {
        threshold: this._config.associationThreshold,
        imageDims,
      }
    );

    // 1. Update matched tracks (New/Active/Reacquired)
    for (const pair of matchedPairs) {
      const updated = this.idManager.updateRecord(pair.track.trackingId, pair.detection, {
        score: pair.score,
        trailDurationMs: this._config.trailDurationMs,
        nowMs,
      });
      if (!updated) continue;

      if (updated.reacquired) {
        this.eventManager.emit(SYSTEM_EVENTS.TRACKING_RECORD_REACQUIRED, {
          trackingId: updated.record.trackingId,
          category: updated.record.category,
          score: pair.score,
        });
      }
      this.eventManager.emit(SYSTEM_EVENTS.TRACKING_RECORD_UPDATED, {
        trackingId: updated.record.trackingId,
        category: updated.record.category,
        status: updated.record.status,
        displacementPx: updated.record.displacementPx,
      });
    }

    // 2. Mark unmatched existing tracks as Temporarily Missing or Expired
    for (const missingTrack of unmatchedTracks) {
      const outcome = this.idManager.markMissed(missingTrack.trackingId, {
        missedFrameTolerance: this._config.missedFrameTolerance,
        trailDurationMs: this._config.trailDurationMs,
        nowMs,
      });
      if (!outcome) continue;

      if (outcome.expired) {
        this.eventManager.emit(SYSTEM_EVENTS.TRACKING_RECORD_EXPIRED, {
          trackingId: outcome.record.trackingId,
          category: outcome.record.category,
          updateCount: outcome.record.updateCount,
          trackingDurationMs: outcome.record.trackingDurationMs,
        });
        void this.historyManager.saveTrackRecord(outcome.record, this._config.historyRetention).then(() => {
          this._syncState();
        });
      } else if (outcome.newlyMissing) {
        this.eventManager.emit(SYSTEM_EVENTS.TRACKING_RECORD_MISSING, {
          trackingId: outcome.record.trackingId,
          category: outcome.record.category,
          missedFrames: outcome.record.missedFrames,
        });
      }
    }

    // 3. Create new tracking records for unmatched detections up to maxActiveRecords cap
    for (const det of unmatchedDetections) {
      if (this.idManager.getActiveRecords().length >= this._config.maxActiveRecords) {
        break;
      }
      const created = this.idManager.createRecord(det, nowMs);
      this.eventManager.emit(SYSTEM_EVENTS.TRACKING_RECORD_CREATED, {
        trackingId: created.trackingId,
        category: created.category,
        confidencePct: created.confidencePct,
      });
    }

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._lastProcessingMs = Number(Math.max(0, end - start).toFixed(2));
    this._syncState({ status: 'TRACKING ACTIVE' });

    return {
      processed: true,
      records: this.idManager.getActiveRecords(),
      processingMs: this._lastProcessingMs,
    };
  }

  getConfig() {
    return { ...this._config };
  }

  updateConfig(patch = {}) {
    const prevEnabled = this._config.enabled;
    this._config = validateTrackingConfig({ ...this._config, ...patch });
    this._persistConfig();

    if (prevEnabled && !this._config.enabled) {
      void this.stopSession('disabled');
    } else {
      this._syncState({
        status: this._active ? 'TRACKING ACTIVE' : this._config.enabled ? 'READY' : 'DISABLED',
      });
    }
    return this.getConfig();
  }

  async deleteHistoryRecord(id) {
    await this.historyManager.deleteRecord(id);
    this._syncState();
  }

  async clearHistory() {
    await this.historyManager.clearHistory();
    this._syncState();
  }

  destroy() {
    void this.stopSession('destroy');
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  _attachListeners() {
    // Passively consume live Visual Recognition frames from StateManager (zero duplicate inference)
    this._unsubs.push(
      this.stateManager.subscribe((state, slice) => {
        if (slice !== 'recognition' || !this._config.enabled) return;
        const recog = state.recognition;
        if (recog?.activeInputType !== 'live-camera') return;
        if (!recog.lastTimestamp || recog.lastTimestamp === this._lastRecogTimestamp) return;

        this._lastRecogTimestamp = recog.lastTimestamp;
        this.processFrameDetections(recog.objects || [], {
          imageDims: recog.imageDimensions || { width: 640, height: 480 },
        });
      })
    );

    const on = (evt, fn) => {
      this._unsubs.push(this.eventManager.on(evt, fn));
    };

    on(SYSTEM_EVENTS.RECOGNITION_STOPPED, ({ reason } = {}) => {
      if (this._active) void this.stopSession(reason || 'recognition-stopped');
    });
    on(SYSTEM_EVENTS.CAMERA_STOPPED, ({ reason } = {}) => {
      if (this._active) void this.stopSession(reason || 'camera-stopped');
    });
    on(SYSTEM_EVENTS.CAMERA_ERROR, () => {
      if (this._active) void this.stopSession('camera-error');
    });
    on(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, ({ scope, stores } = {}) => {
      if (scope === 'full' || (Array.isArray(stores) && stores.includes(STORAGE_STORES.TRACKING_HISTORY))) {
        this.historyManager.clearInMemory();
        this._syncState();
      }
    });
  }

  _loadConfig() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.TRACKING_CONFIG, null);
    if (saved && typeof saved === 'object') {
      this._config = validateTrackingConfig(saved);
    }
  }

  _persistConfig() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.TRACKING_CONFIG, this._config);
    } catch {
      // Graceful fallback
    }
  }

  _syncState(patch = {}) {
    const activeRecords = this.idManager.getActiveRecords();
    const counts = {
      active: activeRecords.length,
      new: activeRecords.filter((r) => r.status === TRACKING_STATUSES.NEW).length,
      missing: activeRecords.filter((r) => r.status === TRACKING_STATUSES.MISSING).length,
      reacquired: activeRecords.filter((r) => r.status === TRACKING_STATUSES.REACQUIRED).length,
      expiredSessionTotal: this.idManager.getExpiredCount(),
    };

    const categories = Array.from(new Set(activeRecords.map((r) => r.category))).sort();
    const longestDurationMs = activeRecords.reduce(
      (max, r) => Math.max(max, r.trackingDurationMs || 0),
      0
    );

    const curr = this.stateManager.getSlice('tracking');
    this.stateManager.updateSlice('tracking', {
      ...curr,
      initialized: this._initialized,
      active: this._active,
      sessionId: this.idManager.getSessionId(),
      records: activeRecords.map((r) => ({
        ...r,
        currentBox: { ...r.currentBox },
        previousBox: { ...r.previousBox },
        center: { ...r.center },
        displacementPx: { ...r.displacementPx },
        sizeDeltaPx: { ...r.sizeDeltaPx },
        trail: r.trail.slice(),
      })),
      counts,
      categories,
      longestDurationMs,
      lastProcessingMs: this._lastProcessingMs,
      lastUpdatedAt: new Date().toISOString(),
      config: this.getConfig(),
      history: this.historyManager.getRecords(),
      ...patch,
    });
  }
}
