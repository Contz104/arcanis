/**
 * ARCANIS — The Arcane Vision Engine
 * Tracking History Manager (Phase 03 — Milestone 03)
 *
 * Persists completed/expired temporary tracking session metadata locally in
 * IndexedDB (`tracking_history`) with configurable retention. Strictly avoids
 * storing raw camera footage or personal identity profiles.
 */

import { STORAGE_STORES, SYSTEM_EVENTS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'TrackingHistoryManager',
  milestone: 'Phase 03 — Milestone 03',
  implemented: true,
});

export class TrackingHistoryManager {
  /**
   * @param {{
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   * }} deps
   */
  constructor({ storageService = null, stateManager, eventManager }) {
    this.storageService = storageService;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this._records = [];
  }

  async load() {
    if (!this.storageService) return this._records;
    try {
      const all = await this.storageService.getAllRecords(STORAGE_STORES.TRACKING_HISTORY);
      all.sort((a, b) => String(b.lastSeenAt || '').localeCompare(String(a.lastSeenAt || '')));
      this._records = all;
    } catch {
      // Graceful fallback
    }
    return this._records.slice();
  }

  /**
   * Save a non-sensitive tracking record summary to IndexedDB.
   * @param {object} trackRecord
   * @param {number} [retentionCap=50]
   */
  async saveTrackRecord(trackRecord, retentionCap = 50) {
    if (!trackRecord || !trackRecord.trackingId) return null;

    const privacy = this.stateManager.getSlice('settings')?.privacy;
    if (privacy && privacy.diagnosticLogging === false) {
      return null;
    }

    const entry = {
      id: `${trackRecord.sessionId || 'trk'}-${trackRecord.trackingId}-${Date.now()}`,
      trackingId: trackRecord.trackingId,
      sessionId: trackRecord.sessionId || null,
      category: trackRecord.category,
      firstSeenAt: trackRecord.firstSeenAt,
      lastSeenAt: trackRecord.lastSeenAt,
      updateCount: trackRecord.updateCount,
      trackingDurationMs: trackRecord.trackingDurationMs,
      status: trackRecord.status,
      lastConfidencePct: trackRecord.confidencePct,
      positionSample: (trackRecord.trail || []).slice(-8).map((pt) => ({ x: pt.x, y: pt.y })),
    };

    this._records = [entry, ...this._records].slice(0, Math.max(10, Number(retentionCap) || 50));

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.TRACKING_HISTORY, entry);
        await this.storageService.enforceRetention(
          STORAGE_STORES.TRACKING_HISTORY,
          Math.max(10, Number(retentionCap) || 50)
        );
        await this.load();
      } catch {
        // Non-fatal in memory-only mode
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.TRACKING_HISTORY_SAVED, {
      id: entry.id,
      trackingId: entry.trackingId,
      category: entry.category,
      updateCount: entry.updateCount,
    });
    return entry;
  }

  async deleteRecord(id) {
    if (this.storageService) {
      await this.storageService.deleteRecord(STORAGE_STORES.TRACKING_HISTORY, id);
      await this.load();
    } else {
      this._records = this._records.filter((r) => r.id !== id);
    }
    return this._records.slice();
  }

  async clearHistory() {
    if (this.storageService) {
      await this.storageService.clearStore(STORAGE_STORES.TRACKING_HISTORY);
    }
    this._records = [];
    this.eventManager.emit(SYSTEM_EVENTS.TRACKING_HISTORY_CLEARED, {
      clearedAt: new Date().toISOString(),
    });
    return [];
  }

  getRecords() {
    return this._records.slice();
  }

  clearInMemory() {
    this._records = [];
  }
}
