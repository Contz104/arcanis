/**
 * ARCANIS — The Arcane Vision Engine
 * Local Information Sharing History Manager (Phase 04 — Milestone 03)
 *
 * Persists metadata-only sharing transfer history locally in IndexedDB
 * (`sharing_history`). Never stores raw sensitive package payloads.
 */

import { DEFAULT_SHARING_CONFIG, STORAGE_STORES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'SharingHistoryManager',
  milestone: 'Phase 04 — Milestone 03',
  implemented: true,
});

function sanitize(val, maxLen = 120) {
  return String(val ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

export class SharingHistoryManager {
  /**
   * @param {{ storageService?: import('../services/storage-service.js').StorageService | null, retentionLimit?: number }} [deps]
   */
  constructor({ storageService = null, retentionLimit = DEFAULT_SHARING_CONFIG.historyRetention } = {}) {
    this.storageService = storageService;
    this._retentionLimit = Math.max(20, Math.min(500, Number(retentionLimit) || DEFAULT_SHARING_CONFIG.historyRetention));
    this._entries = [];
    this._seq = 0;
  }

  getRetentionLimit() {
    return this._retentionLimit;
  }

  setRetentionLimit(limit) {
    const parsed = Math.round(Number(limit));
    if (!Number.isFinite(parsed)) return this._retentionLimit;
    this._retentionLimit = Math.max(20, Math.min(500, parsed));
    if (this._entries.length > this._retentionLimit) {
      this._entries.length = this._retentionLimit;
    }
    if (this.storageService) {
      void this.storageService
        .enforceRetention(STORAGE_STORES.SHARING_HISTORY, this._retentionLimit)
        .catch(() => {});
    }
    return this._retentionLimit;
  }

  async load() {
    if (!this.storageService) return [...this._entries];
    try {
      const rows = await this.storageService.getAllRecords(STORAGE_STORES.SHARING_HISTORY);
      if (Array.isArray(rows)) {
        rows.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        this._entries = rows.slice(0, this._retentionLimit);
      }
    } catch {
      // Safe fallback
    }
    return [...this._entries];
  }

  async record({
    packageId,
    packageName,
    senderId,
    receiverId,
    sharingMethod,
    transferStatus,
    dataSize = 0,
    error = null,
  }) {
    this._seq += 1;
    const entry = {
      id: `shist-${Date.now()}-${this._seq}`,
      packageId: sanitize(packageId, 64),
      packageName: sanitize(packageName, 80),
      senderId: sanitize(senderId, 48),
      receiverId: sanitize(receiverId, 48),
      sharingMethod: sanitize(sharingMethod, 32),
      timestamp: new Date().toISOString(),
      transferStatus: sanitize(transferStatus, 24),
      dataSize: Math.max(0, Math.round(Number(dataSize) || 0)),
      error: error ? sanitize(error, 160) : null,
    };

    this._entries.unshift(entry);
    if (this._entries.length > this._retentionLimit) {
      this._entries.length = this._retentionLimit;
    }

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.SHARING_HISTORY, entry);
        await this.storageService.enforceRetention(STORAGE_STORES.SHARING_HISTORY, this._retentionLimit);
      } catch {
        // Non-fatal
      }
    }
    return entry;
  }

  query({ search = '', method = 'all', status = 'all' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    return this._entries.filter((item) => {
      if (method && method !== 'all' && item.sharingMethod !== method) return false;
      if (status && status !== 'all' && item.transferStatus !== status) return false;
      if (q) {
        const hay = `${item.packageId} ${item.packageName} ${item.senderId} ${item.receiverId} ${item.sharingMethod} ${item.transferStatus} ${item.error || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getAll() {
    return [...this._entries];
  }

  async clear() {
    this._entries = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.SHARING_HISTORY);
      } catch {
        // Non-fatal
      }
    }
    return true;
  }
}
