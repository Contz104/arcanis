/**
 * ARCANIS — The Arcane Vision Engine
 * Local Communication Log Manager (Phase 04 — Milestone 01)
 *
 * Persists metadata-only agent communication logs locally in IndexedDB
 * (`communication_logs`). Never stores raw sensitive payloads or external secrets.
 * Supports searching, filtering, configurable retention, and safe clearing.
 */

import { DEFAULT_COMM_CONFIG, STORAGE_STORES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'CommunicationLogManager',
  milestone: 'Phase 04 — Milestone 01',
  implemented: true,
});

function sanitizeMeta(val, maxLen = 140) {
  return String(val ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

export class CommunicationLogManager {
  /**
   * @param {{
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   retentionLimit?: number,
   * }} [deps]
   */
  constructor({ storageService = null, retentionLimit = DEFAULT_COMM_CONFIG.logRetention } = {}) {
    this.storageService = storageService;
    this._retentionLimit = Math.max(20, Math.min(500, Number(retentionLimit) || DEFAULT_COMM_CONFIG.logRetention));
    this._logs = [];
    this._seq = 0;
  }

  getRetentionLimit() {
    return this._retentionLimit;
  }

  setRetentionLimit(limit) {
    const parsed = Math.round(Number(limit));
    if (!Number.isFinite(parsed)) return this._retentionLimit;
    this._retentionLimit = Math.max(20, Math.min(500, parsed));
    if (this._logs.length > this._retentionLimit) {
      this._logs.length = this._retentionLimit;
    }
    if (this.storageService) {
      void this.storageService
        .enforceRetention(STORAGE_STORES.COMMUNICATION_LOGS, this._retentionLimit)
        .catch(() => {});
    }
    return this._retentionLimit;
  }

  /**
   * Load persisted communication logs from IndexedDB sorted newest-first.
   */
  async loadLogs() {
    if (!this.storageService) return [...this._logs];
    try {
      const records = await this.storageService.getAllRecords(STORAGE_STORES.COMMUNICATION_LOGS);
      if (Array.isArray(records)) {
        records.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        this._logs = records.slice(0, this._retentionLimit);
      }
    } catch {
      // Safe fallback to in-memory list
    }
    return [...this._logs];
  }

  /**
   * Record metadata-only communication log entry (never stores full raw payload).
   * @param {object} message
   */
  async recordMessage(message) {
    if (!message || typeof message !== 'object') return null;

    this._seq += 1;
    const entry = {
      id: `clog-${Date.now()}-${this._seq}`,
      messageId: sanitizeMeta(message.id, 64),
      senderId: sanitizeMeta(message.senderId, 48),
      receiverId: sanitizeMeta(message.receiverId, 48),
      messageType: sanitizeMeta(message.type, 32),
      priority: sanitizeMeta(message.priority || 'NORMAL', 16),
      timestamp: message.timestamp || new Date().toISOString(),
      deliveryStatus: sanitizeMeta(message.status, 24),
      error: message.error ? sanitizeMeta(message.error, 160) : null,
    };

    // Update existing log entry if same messageId transitioned (e.g., DELIVERED -> ACKNOWLEDGED / TIMED_OUT)
    const existingIdx = this._logs.findIndex((item) => item.messageId === entry.messageId);
    if (existingIdx >= 0) {
      entry.id = this._logs[existingIdx].id;
      this._logs[existingIdx] = entry;
    } else {
      this._logs.unshift(entry);
      if (this._logs.length > this._retentionLimit) {
        this._logs.length = this._retentionLimit;
      }
    }

    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.COMMUNICATION_LOGS, entry);
        await this.storageService.enforceRetention(STORAGE_STORES.COMMUNICATION_LOGS, this._retentionLimit);
      } catch {
        // Non-fatal in private/restricted browser storage
      }
    }

    return entry;
  }

  /**
   * Query logs by search text, message type, delivery status, or agent ID.
   * @param {{ search?: string, type?: string, status?: string, agentId?: string }} [filter]
   */
  queryLogs(filter = {}) {
    const q = filter.search ? String(filter.search).trim().toLowerCase() : '';
    const type = filter.type && filter.type !== 'all' ? filter.type : null;
    const status = filter.status && filter.status !== 'all' ? filter.status : null;
    const agentId = filter.agentId && filter.agentId !== 'all' ? filter.agentId.toLowerCase() : null;

    return this._logs.filter((entry) => {
      if (type && entry.messageType !== type) return false;
      if (status && entry.deliveryStatus !== status) return false;
      if (agentId && entry.senderId.toLowerCase() !== agentId && entry.receiverId.toLowerCase() !== agentId) {
        return false;
      }
      if (q) {
        const hay = `${entry.messageId} ${entry.senderId} ${entry.receiverId} ${entry.messageType} ${entry.deliveryStatus} ${entry.error || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getLogs() {
    return [...this._logs];
  }

  async clearLogs() {
    this._logs = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.COMMUNICATION_LOGS);
      } catch {
        // Non-fatal
      }
    }
    return true;
  }
}
