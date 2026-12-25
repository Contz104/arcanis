/**
 * ARCANIS — The Arcane Vision Engine
 * Tracking ID Manager (Phase 03 — Milestone 03)
 *
 * Generates collision-free session-scoped temporary tracking IDs (TRK-001, …)
 * and maintains active visual tracking records with image-space center,
 * displacement (pixels only — never physical distance), bounding box size delta,
 * status lifecycle, and bounded timestamped trail history.
 *
 * STRICT PRIVACY RULE: Temporary session tracking IDs represent visual bounding
 * boxes only — NEVER real personal identities or biometric profiles.
 */

import { TRACKING_STATUSES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'TrackingIdManager',
  milestone: 'Phase 03 — Milestone 03',
  implemented: true,
});

const MAX_TRAIL_POINTS = 18;

export function computeBoxCenter(box) {
  const x = Number(box?.x ?? 0);
  const y = Number(box?.y ?? 0);
  const w = Number(box?.width ?? 0);
  const h = Number(box?.height ?? 0);
  return {
    x: Number((x + w / 2).toFixed(1)),
    y: Number((y + h / 2).toFixed(1)),
  };
}

export class TrackingIdManager {
  constructor() {
    this._sessionId = null;
    this._idCounter = 0;
    /** @type {Map<string, object>} */
    this._records = new Map();
    this._expiredCount = 0;
    this.resetSession();
  }

  /**
   * Reset session counters and clear active tracking records for a new session.
   */
  resetSession() {
    this._sessionId = `trk-sess-${Date.now()}`;
    this._idCounter = 0;
    this._records.clear();
    this._expiredCount = 0;
    return this._sessionId;
  }

  getSessionId() {
    return this._sessionId;
  }

  getExpiredCount() {
    return this._expiredCount;
  }

  /**
   * Generate a unique temporary tracking ID guaranteed collision-free within the active session.
   */
  nextTrackingId() {
    let candidate = '';
    do {
      this._idCounter += 1;
      candidate = `TRK-${String(this._idCounter).padStart(3, '0')}`;
    } while (this._records.has(candidate));
    return candidate;
  }

  /**
   * Create a new temporary tracking record from a validated object detection.
   * @param {object} detection
   * @param {number} [nowMs=Date.now()]
   */
  createRecord(detection, nowMs = Date.now()) {
    const trackingId = this.nextTrackingId();
    const nowIso = new Date(nowMs).toISOString();
    const box = {
      x: Math.round(Number(detection.boundingBox.x) || 0),
      y: Math.round(Number(detection.boundingBox.y) || 0),
      width: Math.round(Number(detection.boundingBox.width) || 0),
      height: Math.round(Number(detection.boundingBox.height) || 0),
    };
    const center = computeBoxCenter(box);

    const record = {
      trackingId,
      sessionId: this._sessionId,
      category: String(detection.category || 'Unknown').replace(/[<>]/g, '').slice(0, 48),
      currentBox: box,
      previousBox: { ...box },
      center,
      displacementPx: { dx: 0, dy: 0, magnitude: 0 },
      sizeDeltaPx: { dw: 0, dh: 0 },
      firstSeenAt: nowIso,
      firstSeenMs: nowMs,
      lastSeenAt: nowIso,
      lastSeenMs: nowMs,
      trackingDurationMs: 0,
      confidencePct: typeof detection.confidencePct === 'number' ? detection.confidencePct : null,
      certainty: detection.certainty || 'Unscored',
      status: TRACKING_STATUSES.NEW,
      updateCount: 1,
      missedFrames: 0,
      lastAssociationScore: null,
      trail: [{ x: center.x, y: center.y, ts: nowMs }],
    };

    this._records.set(trackingId, record);
    return record;
  }

  /**
   * Update an existing tracking record with a newly associated detection.
   * Transitions `Temporarily Missing` -> `Reacquired`, or `New` / `Reacquired` -> `Active`.
   * @param {string} trackingId
   * @param {object} detection
   * @param {{ score?: number, trailDurationMs?: number, nowMs?: number }} [options]
   */
  updateRecord(trackingId, detection, { score = null, trailDurationMs = 3000, nowMs = Date.now() } = {}) {
    const record = this._records.get(trackingId);
    if (!record) return null;

    const prevBox = { ...record.currentBox };
    const nextBox = {
      x: Math.round(Number(detection.boundingBox.x) || 0),
      y: Math.round(Number(detection.boundingBox.y) || 0),
      width: Math.round(Number(detection.boundingBox.width) || 0),
      height: Math.round(Number(detection.boundingBox.height) || 0),
    };

    const prevCenter = record.center;
    const nextCenter = computeBoxCenter(nextBox);
    const dx = Number((nextCenter.x - prevCenter.x).toFixed(1));
    const dy = Number((nextCenter.y - prevCenter.y).toFixed(1));
    const magnitude = Number(Math.sqrt(dx * dx + dy * dy).toFixed(1));

    const wasMissing = record.status === TRACKING_STATUSES.MISSING;
    const nextStatus = wasMissing ? TRACKING_STATUSES.REACQUIRED : TRACKING_STATUSES.ACTIVE;

    const minTrailTs = nowMs - Math.max(500, Number(trailDurationMs) || 3000);
    const nextTrail = [...record.trail, { x: nextCenter.x, y: nextCenter.y, ts: nowMs }]
      .filter((pt) => pt.ts >= minTrailTs)
      .slice(-MAX_TRAIL_POINTS);

    record.previousBox = prevBox;
    record.currentBox = nextBox;
    record.center = nextCenter;
    record.displacementPx = { dx, dy, magnitude };
    record.sizeDeltaPx = {
      dw: nextBox.width - prevBox.width,
      dh: nextBox.height - prevBox.height,
    };
    record.lastSeenAt = new Date(nowMs).toISOString();
    record.lastSeenMs = nowMs;
    record.trackingDurationMs = Math.max(0, nowMs - record.firstSeenMs);
    record.confidencePct = typeof detection.confidencePct === 'number' ? detection.confidencePct : record.confidencePct;
    record.certainty = detection.certainty || record.certainty;
    record.status = nextStatus;
    record.updateCount += 1;
    record.missedFrames = 0;
    record.lastAssociationScore = score;
    record.trail = nextTrail;

    return { record, reacquired: wasMissing };
  }

  /**
   * Mark an unmatched record as Temporarily Missing; expire it once missedFrames exceeds tolerance.
   * @param {string} trackingId
   * @param {{ missedFrameTolerance?: number, trailDurationMs?: number, nowMs?: number }} [options]
   */
  markMissed(trackingId, { missedFrameTolerance = 4, trailDurationMs = 3000, nowMs = Date.now() } = {}) {
    const record = this._records.get(trackingId);
    if (!record) return null;

    record.missedFrames += 1;
    const minTrailTs = nowMs - Math.max(500, Number(trailDurationMs) || 3000);
    record.trail = record.trail.filter((pt) => pt.ts >= minTrailTs);

    if (record.missedFrames > Math.max(1, Number(missedFrameTolerance) || 4)) {
      record.status = TRACKING_STATUSES.EXPIRED;
      record.trackingDurationMs = Math.max(0, record.lastSeenMs - record.firstSeenMs);
      this._records.delete(trackingId);
      this._expiredCount += 1;
      return { record, expired: true, newlyMissing: false };
    }

    const newlyMissing = record.status !== TRACKING_STATUSES.MISSING;
    record.status = TRACKING_STATUSES.MISSING;
    return { record, expired: false, newlyMissing };
  }

  /**
   * Finalize and remove all active records (e.g. when tracking stops or camera disconnects).
   */
  expireAll() {
    const expired = [];
    for (const record of this._records.values()) {
      record.status = TRACKING_STATUSES.EXPIRED;
      record.trackingDurationMs = Math.max(0, record.lastSeenMs - record.firstSeenMs);
      record.trail = [];
      expired.push(record);
      this._expiredCount += 1;
    }
    this._records.clear();
    return expired;
  }

  getActiveRecords() {
    return Array.from(this._records.values());
  }

  getRecord(trackingId) {
    return this._records.get(trackingId) || null;
  }
}
