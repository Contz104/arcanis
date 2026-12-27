/**
 * ARCANIS — Real-Time & Offline Detection Synchronization Manager
 * Phase 06 — Milestones 02 & 04-A
 *
 * Synchronizes compact, non-biometric detection metadata across paired devices:
 * - Detection records (category, confidence, sessionId, deviceId, cameraSource)
 * - Session summaries, temporary tracking IDs, movement metadata & observable facial cues
 * - Persists offline queue in IndexedDB `synchronization_queue`
 * - Automatic retry on reconnect/online + manual Sync Now
 * - Strict deduplication, payload validation, and safe Last-Write-Wins conflict handling
 * - NEVER uploads raw video recordings, facial images, or 478 landmark arrays
 */

import { DB_CONFIG, EVENTS, MODULE_STATUS, SYNC_STATES } from '../utils/constants.js';
import { validateSafePayload } from '../utils/sanitize.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'sync-engine',
  name: 'Real-Time & Offline Synchronization Engine',
  domain: 'synchronization',
  phase: 'Phase 06',
  milestone: 'P06-M02',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Metadata-only sync across paired devices with IndexedDB offline queue, deduplication, auto-retry, and conflict handling.',
  dependencies: ['device-pairing', 'communication-transport', 'storage-engine'],
});

export const OFFLINE_SYNC_CONTRACT = Object.freeze({
  id: 'offline-sync-queue',
  name: 'Offline Synchronization Queue & Recovery',
  domain: 'synchronization',
  phase: 'Phase 06',
  milestone: 'P06-M04',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'IndexedDB offline sync queue with automatic reconnection recovery and safe conflict resolution.',
  dependencies: ['sync-engine', 'storage-engine'],
});

const FORBIDDEN_SYNC_FIELDS = new Set(['imageData', 'rawFrame', 'videoBlob', 'landmarks', 'faceEmbedding', 'apiKey', 'secret']);

export function sanitizeSyncMetadata(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  for (const [k, v] of Object.entries(raw)) {
    if (FORBIDDEN_SYNC_FIELDS.has(k)) continue;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      clean[k] = sanitizeSyncMetadata(v);
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export class SynchronizationManager {
  /**
   * @param {{
   *   deviceRegistry: import('../devices/device-registry.js').DeviceRegistry,
   *   transport: import('../communication/peer-transport.js').PeerTransportManager,
   *   storageManager: import('../storage/storage-manager.js').StorageManager,
   *   analyticsEngine?: import('../analytics/analytics-engine.js').AnalyticsEngine | null,
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   logger?: import('../core/logger.js').Logger | null,
   * }} deps
   */
  constructor({
    deviceRegistry,
    transport,
    storageManager,
    analyticsEngine = null,
    stateStore,
    eventBus,
    logger = null,
  }) {
    this.deviceRegistry = deviceRegistry;
    this.transport = transport;
    this.storageManager = storageManager;
    this.analyticsEngine = analyticsEngine;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.logger = logger;

    this._seenEnvelopeIds = new Set();
    this._remoteActivity = [];
    this._conflictsResolved = 0;
    this._syncedCount = 0;
    this._lastDetEmitAt = 0;
    this._lastFaceEmitAt = 0;
    this._lastTrackEmitAt = 0;
    this._flushing = false;
    this._unsubs = [];
  }

  async init() {
    this._unsubs.push(
      this.transport.onMessage((msg) => {
        void this.receiveEnvelope(msg);
      }),
      this.eventBus.on(EVENTS.DETECTION_UPDATED, (p) => {
        void this._captureLocalDetection(p);
      }),
      this.eventBus.on(EVENTS.FACE_DETECTION_UPDATED, (p) => {
        void this._captureLocalFace(p);
      }),
      this.eventBus.on(EVENTS.TRACKING_UPDATED, (p) => {
        void this._captureLocalTracking(p);
      }),
      this.eventBus.on(EVENTS.DEVICE_CONNECTED, () => {
        void this.flushQueue();
      }),
      this.eventBus.on(EVENTS.NETWORK_CHANGED, (p) => {
        if (p?.online) void this.flushQueue();
      })
    );

    await this._refreshQueueStats();
  }

  async _captureLocalDetection(payload) {
    if (!payload?.detections?.length) return;
    const now = Date.now();
    if (now - this._lastDetEmitAt < 1500) return; // throttle sync traffic cleanly
    this._lastDetEmitAt = now;

    const top = payload.detections[0];
    const local = this.deviceRegistry.getLocalDevice();
    await this.enqueueOrSend('DETECTION_METADATA', {
      recordId: `${payload.sessionId}-${top.detectionId}`,
      sessionId: payload.sessionId,
      deviceId: local?.deviceId || payload.deviceId || 'local-device',
      cameraSource: payload.cameraSource || `${local?.deviceType || 'Desktop'} Camera`,
      category: top.category,
      confidence: top.confidence,
      boundingBox: top.boundingBox,
      timestamp: top.timestamp || payload.timestamp || new Date().toISOString(),
      counters: payload.counters || {},
    });
  }

  async _captureLocalFace(payload) {
    if (!payload?.publicFaces?.length) return;
    const now = Date.now();
    if (now - this._lastFaceEmitAt < 2000) return;
    this._lastFaceEmitAt = now;

    const primary = payload.publicFaces[0];
    const local = this.deviceRegistry.getLocalDevice();
    await this.enqueueOrSend('FACE_CUE_SUMMARY', {
      recordId: `${payload.sessionId}-${primary.detectionId}`,
      sessionId: payload.sessionId,
      deviceId: local?.deviceId || payload.deviceId || 'local-device',
      cameraSource: payload.cameraSource || `${local?.deviceType || 'Desktop'} Camera`,
      faceCount: payload.publicFaces.length,
      confidence: primary.confidence,
      status: primary.status,
      cues: (primary.cues || []).map((c) => c.label),
      timestamp: payload.timestamp || new Date().toISOString(),
    });
  }

  async _captureLocalTracking(payload) {
    if (!payload?.tracks?.length) return;
    const now = Date.now();
    if (now - this._lastTrackEmitAt < 2000) return;
    this._lastTrackEmitAt = now;

    const trk = payload.tracks[0];
    const local = this.deviceRegistry.getLocalDevice();
    await this.enqueueOrSend('TRACKING_METADATA', {
      trackingId: `${payload.sessionId}-${trk.trackingId}`,
      shortTrackingId: trk.trackingId,
      sessionId: payload.sessionId,
      deviceId: local?.deviceId || 'local-device',
      cameraSource: payload.cameraSource || `${local?.deviceType || 'Desktop'} Camera`,
      category: trk.category,
      status: trk.status,
      movementDirection: trk.movement?.direction || 'Insufficient Data',
      speedPxPerSec: trk.movement?.speedPxPerSec || 0,
      predictionState: trk.prediction?.state || 'Insufficient Tracking Data',
      firstSeen: trk.firstSeen,
      lastSeen: trk.lastSeen,
      positions: (trk.history || []).slice(-5).map((p) => ({ x: p.x, y: p.y, timestamp: p.timestamp })),
    });
  }

  /**
   * Queue a metadata envelope into IndexedDB `synchronization_queue` and transmit immediately if connected.
   */
  async enqueueOrSend(kind, rawPayload) {
    const cleanPayload = sanitizeSyncMetadata(rawPayload);
    const safe = validateSafePayload(cleanPayload);
    if (!safe.valid) return { ok: false, error: safe.error };

    const queueId = `SYNC-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    const envelope = {
      queueId,
      type: 'ARCANIS_SYNC_ENVELOPE',
      kind,
      payload: cleanPayload,
      createdAt: new Date().toISOString(),
      status: 'pending',
      retries: 0,
    };

    // Only queue if at least one paired device exists OR explicitly called for offline queue
    const hasPeers = this.deviceRegistry.getPairedDevices().length > 0;
    if (this.transport.isConnected()) {
      const sent = this.transport.send(envelope);
      if (sent.ok) {
        this._syncedCount += 1;
        this._updateSyncState(SYNC_STATES.SYNCHRONIZED);
        return { ok: true, delivered: true, queueId };
      }
    }

    if (hasPeers || kind.startsWith('MANUAL_')) {
      await this.storageManager.put(DB_CONFIG.STORES.SYNCHRONIZATION_QUEUE, envelope);
      await this._refreshQueueStats();
      return { ok: true, queued: true, queueId };
    }
    return { ok: true, skippedNoPeers: true };
  }

  /**
   * Attempt to flush all pending records from IndexedDB `synchronization_queue`.
   */
  async flushQueue() {
    if (this._flushing) return { ok: true, alreadyFlushing: true };
    const pending = await this.getPendingQueue();
    if (pending.length === 0) {
      await this._refreshQueueStats();
      return { ok: true, flushed: 0, remaining: 0 };
    }
    if (!this.transport.isConnected()) {
      await this._refreshQueueStats();
      return { ok: false, flushed: 0, remaining: pending.length, error: 'No active peer connection.' };
    }

    this._flushing = true;
    this._updateSyncState(SYNC_STATES.SYNCHRONIZING);
    this.eventBus.emit(EVENTS.SYNC_STARTED, { pending: pending.length });

    let flushed = 0;
    try {
      for (const item of pending) {
        const res = this.transport.send(item);
        if (res.ok) {
          await this.storageManager.delete(DB_CONFIG.STORES.SYNCHRONIZATION_QUEUE, item.queueId);
          flushed += 1;
          this._syncedCount += 1;
        } else {
          await this.storageManager.put(DB_CONFIG.STORES.SYNCHRONIZATION_QUEUE, {
            ...item,
            retries: Number(item.retries || 0) + 1,
            lastAttemptAt: new Date().toISOString(),
          });
        }
      }
    } finally {
      this._flushing = false;
    }

    const remaining = (await this.getPendingQueue()).length;
    this._updateSyncState(remaining === 0 ? SYNC_STATES.SYNCHRONIZED : SYNC_STATES.CONNECTED);
    await this._refreshQueueStats();
    this.eventBus.emit(EVENTS.SYNC_COMPLETED, { flushed, remaining, completedAt: new Date().toISOString() });
    this.logger?.info('Sync', `Synchronized ${flushed} queued record(s); ${remaining} pending.`);
    return { ok: true, flushed, remaining };
  }

  /**
   * Receive, validate, deduplicate, resolve conflicts, and merge an incoming remote metadata envelope.
   */
  async receiveEnvelope(envelope) {
    if (!envelope || envelope.type !== 'ARCANIS_SYNC_ENVELOPE' || !envelope.queueId || !envelope.payload) {
      return { ok: false, ignored: true };
    }

    // 1. Strict deduplication by envelope ID
    if (this._seenEnvelopeIds.has(envelope.queueId)) {
      return { ok: true, duplicate: true };
    }

    // 2. Validate safety & strip any forbidden raw video/biometric keys
    const safe = validateSafePayload(envelope.payload);
    if (!safe.valid) {
      return { ok: false, error: safe.error };
    }
    const clean = sanitizeSyncMetadata(envelope.payload);
    this._seenEnvelopeIds.add(envelope.queueId);
    if (this._seenEnvelopeIds.size > 2000) {
      const first = this._seenEnvelopeIds.values().next().value;
      this._seenEnvelopeIds.delete(first);
    }

    // 3. Merge into IndexedDB preserving original deviceId & sessionId with LWW conflict resolution
    let conflictResolved = false;
    if (envelope.kind === 'DETECTION_METADATA' && clean.recordId && clean.sessionId) {
      const existing = await this.storageManager.get(DB_CONFIG.STORES.DETECTION_RECORDS, clean.recordId);
      if (existing) {
        const oldTs = Date.parse(existing.timestamp || '') || 0;
        const newTs = Date.parse(clean.timestamp || '') || 0;
        if (newTs <= oldTs) {
          this._conflictsResolved += 1;
          return { ok: true, duplicate: true, conflictPolicy: 'kept-newer-local' };
        }
        conflictResolved = true;
        this._conflictsResolved += 1;
      }
      await this.storageManager.put(DB_CONFIG.STORES.DETECTION_RECORDS, {
        ...clean,
        syncedFromRemote: true,
        syncedAt: new Date().toISOString(),
      });
    } else if (envelope.kind === 'FACE_CUE_SUMMARY' && clean.recordId && clean.sessionId) {
      const existing = await this.storageManager.get(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, clean.recordId);
      if (existing && (Date.parse(clean.timestamp || '') || 0) <= (Date.parse(existing.timestamp || '') || 0)) {
        this._conflictsResolved += 1;
        return { ok: true, duplicate: true, conflictPolicy: 'kept-newer-local' };
      }
      await this.storageManager.put(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, {
        ...clean,
        syncedFromRemote: true,
        syncedAt: new Date().toISOString(),
      });
    } else if (envelope.kind === 'TRACKING_METADATA' && clean.trackingId && clean.sessionId) {
      const existing = await this.storageManager.get(DB_CONFIG.STORES.TRACKING_RECORDS, clean.trackingId);
      if (existing && (Date.parse(clean.lastSeen || '') || 0) <= (Date.parse(existing.lastSeen || '') || 0)) {
        this._conflictsResolved += 1;
        return { ok: true, duplicate: true, conflictPolicy: 'kept-newer-local' };
      }
      await this.storageManager.put(DB_CONFIG.STORES.TRACKING_RECORDS, {
        ...clean,
        syncedFromRemote: true,
        syncedAt: new Date().toISOString(),
      });
    }

    // 4. Record live remote activity log & refresh Phase 05 Analytics
    this._remoteActivity = [
      {
        queueId: envelope.queueId,
        kind: envelope.kind,
        deviceId: clean.deviceId || envelope.senderDeviceId || 'Remote Peer',
        cameraSource: clean.cameraSource || 'Remote Camera',
        summary:
          envelope.kind === 'DETECTION_METADATA'
            ? `${clean.category} (${Math.round(Number(clean.confidence || 0) * 100)}%)`
            : envelope.kind === 'FACE_CUE_SUMMARY'
              ? `${clean.faceCount || 1} face(s): ${(clean.cues || []).join(', ') || 'Detected'}`
              : `${clean.shortTrackingId || clean.trackingId} · ${clean.movementDirection}`,
        receivedAt: new Date().toISOString(),
      },
      ...this._remoteActivity,
    ].slice(0, 30);

    if (clean.deviceId) {
      await this.deviceRegistry.setPeerStatus(clean.deviceId, SYNC_STATES.SYNCHRONIZED);
    }

    await this.analyticsEngine?.refreshFromStorage();
    this._updateSyncState(SYNC_STATES.SYNCHRONIZED);
    return { ok: true, merged: true, conflictResolved };
  }

  async getPendingQueue() {
    if (!this.storageManager) return [];
    const all = await this.storageManager.getAll(DB_CONFIG.STORES.SYNCHRONIZATION_QUEUE);
    return all.sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
  }

  async clearQueue({ confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit confirmation required to clear sync queue.' };
    }
    await this.storageManager.clearStore(DB_CONFIG.STORES.SYNCHRONIZATION_QUEUE, { confirmed: true });
    await this._refreshQueueStats();
    return { ok: true };
  }

  async _refreshQueueStats() {
    const pending = await this.getPendingQueue();
    this.stateStore.updateSlice('sync', {
      pendingQueueCount: pending.length,
      syncedCount: this._syncedCount,
      conflictsResolved: this._conflictsResolved,
      remoteActivity: this._remoteActivity.slice(),
    });
  }

  _updateSyncState(status) {
    const nowIso = new Date().toISOString();
    this.stateStore.updateSlice('sync', {
      status,
      lastSyncAt: nowIso,
      syncedCount: this._syncedCount,
      conflictsResolved: this._conflictsResolved,
      remoteActivity: this._remoteActivity.slice(),
    });
    const cam = this.stateStore.getSlice('camera');
    if (cam) {
      this.stateStore.updateSlice('camera', {
        smartphoneRemote: {
          ...cam.smartphoneRemote,
          lastSyncAt: nowIso,
        },
      });
    }
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
  }
}
