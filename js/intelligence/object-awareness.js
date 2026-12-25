/**
 * ARCANIS — The Arcane Vision Engine
 * Object Awareness System (Phase 02 — Milestone 04)
 *
 * Maintains temporary session object records associated with current visual
 * observations, tracks short-term appearance/disappearance changes, and prunes
 * outdated records cleanly. Strictly non-biometric: never identifies people or
 * infers identity, emotions, intentions, or behavior.
 */

export const MODULE_META = Object.freeze({
  name: 'ObjectAwarenessSystem',
  milestone: 'Phase 02 — Milestone 04',
  implemented: true,
});

const DEFAULT_STALE_MS = 10_000;

export class ObjectAwarenessSystem {
  /**
   * @param {{ staleTimeoutMs?: number }} [options]
   */
  constructor(options = {}) {
    this.staleTimeoutMs = Number(options.staleTimeoutMs) > 0 ? Number(options.staleTimeoutMs) : DEFAULT_STALE_MS;
    this._recordCounter = 0;
    /** @type {Array<object>} */
    this._records = [];
  }

  /**
   * Synchronize temporary awareness records with a new SceneAnalysisEngine observation.
   * Associates each detected object with its temporary session ID and observation ID,
   * while pruning outdated records cleanly.
   * @param {object} observation
   */
  updateFromObservation(observation) {
    if (!observation || typeof observation !== 'object') {
      return this.getActiveRecords();
    }

    const nowMs = Date.now();
    const nowIso = observation.timestamp || new Date(nowMs).toISOString();
    const positions = Array.isArray(observation.positions) ? observation.positions : [];

    // Mark previously active records from older observations for expiry check
    const previousActive = this._records.filter((r) => r.status === 'active');
    const matchedPrevIds = new Set();

    const nextActive = positions.map((pos) => {
      // Match temporary session record only by generic COCO category + coarse 2D proximity (non-biometric!)
      const match = previousActive.find(
        (prev) =>
          !matchedPrevIds.has(prev.sessionId) &&
          prev.category === pos.category &&
          Math.abs(prev.normalized2D.centerX - pos.normalized2D.centerX) <= 0.18 &&
          Math.abs(prev.normalized2D.centerY - pos.normalized2D.centerY) <= 0.18
      );

      if (match) {
        matchedPrevIds.add(match.sessionId);
        return {
          ...match,
          observationId: observation.observationId,
          tempLabel: pos.tempId,
          confidencePct: pos.confidencePct,
          certainty: pos.certainty,
          boundingBox: pos.boundingBox,
          normalized2D: pos.normalized2D,
          lastSeenAt: nowIso,
          lastSeenMs: nowMs,
          observationsSeen: match.observationsSeen + 1,
          status: 'active',
        };
      }

      this._recordCounter += 1;
      return {
        sessionId: `ENV-OBJ-${String(this._recordCounter).padStart(3, '0')}`,
        observationId: observation.observationId,
        tempLabel: pos.tempId,
        category: pos.category,
        confidencePct: pos.confidencePct,
        certainty: pos.certainty,
        boundingBox: pos.boundingBox,
        normalized2D: pos.normalized2D,
        firstSeenAt: nowIso,
        lastSeenAt: nowIso,
        lastSeenMs: nowMs,
        observationsSeen: 1,
        status: 'active',
      };
    });

    // Retain recently disappeared records briefly as 'not-visible' before pruning
    const retainedFaded = previousActive
      .filter((prev) => !matchedPrevIds.has(prev.sessionId) && nowMs - prev.lastSeenMs <= this.staleTimeoutMs)
      .map((prev) => ({
        ...prev,
        status: 'not-visible',
      }));

    this._records = [...nextActive, ...retainedFaded].slice(0, 32);
    return this.getRecords();
  }

  /**
   * Prune any records older than staleTimeoutMs.
   * @param {number} [nowMs=Date.now()]
   */
  pruneStale(nowMs = Date.now()) {
    const before = this._records.length;
    this._records = this._records.filter((rec) => nowMs - rec.lastSeenMs <= this.staleTimeoutMs);
    return before - this._records.length;
  }

  getActiveRecords() {
    return this._records.filter((r) => r.status === 'active');
  }

  getRecords() {
    return this._records.slice();
  }

  clear() {
    this._records = [];
  }
}
