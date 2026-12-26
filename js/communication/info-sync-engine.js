/**
 * ARCANIS — The Arcane Vision Engine
 * Information Synchronization Engine (Phase 04 — Milestone 03)
 *
 * Coordinates manual & selected-data synchronization between authorized paired
 * ARCANIS devices with genuine Conflict Detection & explicit Conflict Resolution.
 * Never overwrites newer local data silently.
 */

import {
  MESSAGE_PRIORITIES,
  MESSAGE_TYPES,
  PAIRING_STATUSES,
  SYNC_STATES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { validateInformationPackage } from './info-package.js';

export const MODULE_META = Object.freeze({
  name: 'InformationSyncEngine',
  milestone: 'Phase 04 — Milestone 03',
  implemented: true,
});

export class InformationSyncEngine {
  /**
   * @param {{
   *   remoteManager: import('./remote-comm-manager.js').RemoteCommunicationManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   getLocalPackages: () => Array<object>,
   *   upsertLocalPackage: (pkg: object) => Promise<void>,
   *   getPermissions: () => object,
   *   onStateChange?: () => void,
   * }} deps
   */
  constructor({
    remoteManager,
    eventManager,
    getLocalPackages,
    upsertLocalPackage,
    getPermissions,
    onStateChange = null,
  }) {
    this.remoteManager = remoteManager;
    this.eventManager = eventManager;
    this._getLocalPackages = getLocalPackages;
    this._upsertLocalPackage = upsertLocalPackage;
    this._getPermissions = getPermissions;
    this._onStateChange = onStateChange;

    this._status = SYNC_STATES.IDLE;
    this._lastSyncAt = null;
    this._activeCount = 0;
    this._conflicts = [];
    this._history = [];
    this._lastError = null;
    this._lastSyncRequest = null;
  }

  getState() {
    return {
      status: this._status,
      lastSyncAt: this._lastSyncAt,
      activeCount: this._activeCount,
      conflicts: [...this._conflicts],
      history: [...this._history],
      lastError: this._lastError,
    };
  }

  /**
   * Initiate manual synchronization of selected package types to an authorized paired device.
   * @param {{ targetDeviceId: string, selectedTypes?: string[] }} options
   */
  async startSync({ targetDeviceId, selectedTypes = [] }) {
    const perms = this._getPermissions();
    if (!perms.allowSync) {
      return this._failSync('Synchronization is disabled in Sharing Permissions.', targetDeviceId);
    }

    const devId = String(targetDeviceId || '').trim().toUpperCase();
    const device = this.remoteManager?.deviceRegistry?.getDevice(devId);
    if (!device || device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      return this._failSync('Select a paired target device before synchronizing.', devId);
    }
    if (!device.permissions.canRequestSync) {
      return this._failSync(`Device "${device.displayName}" does not have "Can Request Sync" enabled.`, devId);
    }

    this._lastSyncRequest = { targetDeviceId: devId, selectedTypes: [...selectedTypes] };
    this._status = SYNC_STATES.PREPARING;
    this._activeCount += 1;
    this._lastError = null;
    this._notify();

    this.eventManager.emit(SYSTEM_EVENTS.SYNC_STARTED, {
      targetDeviceId: devId,
      selectedTypes,
    });

    const typeSet = new Set(Array.isArray(selectedTypes) ? selectedTypes : []);
    const candidates = this._getLocalPackages().filter(
      (pkg) => !pkg.isSensitive && (typeSet.size === 0 || typeSet.has(pkg.packageType))
    );

    if (candidates.length === 0) {
      this._activeCount = Math.max(0, this._activeCount - 1);
      return this._failSync('No eligible non-sensitive packages matched the selected sync categories.', devId);
    }

    this._status = SYNC_STATES.SYNCING;
    this._notify();

    let syncedCount = 0;
    let failedCount = 0;
    const syncBatchId = `SYNC-${Date.now()}`;

    for (const pkg of candidates) {
      const res = await this.remoteManager.sendRemoteMessage({
        receiverDeviceId: devId,
        senderAgentId: 'info-sharing',
        messageType: MESSAGE_TYPES.INFORMATION,
        priority: MESSAGE_PRIORITIES.NORMAL,
        payload: {
          kind: 'ARCANIS_SYNC_ITEM',
          syncBatchId,
          package: pkg,
        },
        allowQueueIfOffline: false,
      });

      if (res.ok) syncedCount += 1;
      else failedCount += 1;
    }

    this._activeCount = Math.max(0, this._activeCount - 1);
    const nowIso = new Date().toISOString();

    if (failedCount > 0 && syncedCount === 0) {
      return this._failSync(`Sync failed: target device "${device.displayName}" is disconnected or unreachable.`, devId);
    }

    this._status = SYNC_STATES.COMPLETED;
    this._lastSyncAt = nowIso;
    this._recordHistory({
      id: syncBatchId,
      targetDeviceId: devId,
      status: SYNC_STATES.COMPLETED,
      syncedCount,
      failedCount,
      timestamp: nowIso,
    });
    this._notify();

    this.eventManager.emit(SYSTEM_EVENTS.SYNC_COMPLETED, {
      syncBatchId,
      targetDeviceId: devId,
      syncedCount,
      failedCount,
    });

    return { ok: true, status: this._status, syncedCount, failedCount };
  }

  /**
   * Process an incoming remote sync package with safe conflict detection.
   * Never silently overwrites newer local data.
   * @param {string} fromDeviceId
   * @param {object} rawPkg
   */
  async handleIncomingSyncPackage(fromDeviceId, rawPkg) {
    const perms = this._getPermissions();
    if (!perms.allowSync || !perms.allowImports) {
      return { ok: false, error: 'Incoming synchronization rejected by local Sharing Permissions.' };
    }

    const check = validateInformationPackage(rawPkg);
    if (!check.valid) {
      return { ok: false, error: check.error };
    }

    const incoming = check.package;
    const existing = this._getLocalPackages().find((p) => p.packageId === incoming.packageId);

    if (!existing) {
      await this._upsertLocalPackage({ ...incoming, status: 'Imported' });
      this._lastSyncAt = new Date().toISOString();
      this._status = this._conflicts.length > 0 ? SYNC_STATES.CONFLICT_DETECTED : SYNC_STATES.COMPLETED;
      this._notify();
      return { ok: true, action: 'imported', packageId: incoming.packageId };
    }

    // Identical content -> no-op
    if (existing.checksum === incoming.checksum) {
      return { ok: true, action: 'unchanged', packageId: incoming.packageId };
    }

    // Conflict detected (both copies differ — never overwrite newer local data silently!)
    const localTime = Date.parse(existing.updatedAt || existing.createdAt || 0);
    const remoteTime = Date.parse(incoming.updatedAt || incoming.createdAt || 0);
    const conflict = {
      conflictId: `CNF-SYNC-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      packageId: incoming.packageId,
      packageName: incoming.packageName,
      fromDeviceId,
      localPackage: existing,
      remotePackage: incoming,
      localNewer: localTime >= remoteTime,
      detectedAt: new Date().toISOString(),
    };

    this._conflicts.unshift(conflict);
    this._status = SYNC_STATES.CONFLICT_DETECTED;
    this._notify();

    this.eventManager.emit(SYSTEM_EVENTS.SYNC_CONFLICT_DETECTED, {
      conflictId: conflict.conflictId,
      packageId: conflict.packageId,
      localNewer: conflict.localNewer,
    });

    return { ok: false, conflict: true, conflictId: conflict.conflictId };
  }

  /**
   * Explicitly resolve a detected synchronization conflict.
   * @param {string} conflictId
   * @param {'keep-local' | 'accept-remote' | 'keep-both'} resolution
   */
  async resolveConflict(conflictId, resolution) {
    const idx = this._conflicts.findIndex((c) => c.conflictId === conflictId);
    if (idx === -1) return { ok: false, error: 'Conflict record not found.' };

    const conflict = this._conflicts[idx];
    if (resolution === 'accept-remote') {
      await this._upsertLocalPackage({ ...conflict.remotePackage, status: 'Imported' });
    } else if (resolution === 'keep-both') {
      const copyId = `${conflict.remotePackage.packageId}-REMOTE`;
      await this._upsertLocalPackage({
        ...conflict.remotePackage,
        id: copyId,
        packageId: copyId,
        packageName: `${conflict.remotePackage.packageName} (Remote Copy)`,
        status: 'Imported',
      });
    }
    // 'keep-local' preserves existing untouched

    this._conflicts.splice(idx, 1);
    this._status = this._conflicts.length > 0 ? SYNC_STATES.CONFLICT_DETECTED : SYNC_STATES.COMPLETED;
    this._lastSyncAt = new Date().toISOString();
    this._recordHistory({
      id: `RES-${Date.now()}`,
      targetDeviceId: conflict.fromDeviceId,
      status: `Resolved (${resolution})`,
      syncedCount: resolution === 'keep-local' ? 0 : 1,
      failedCount: 0,
      timestamp: this._lastSyncAt,
    });
    this._notify();

    this.eventManager.emit(SYSTEM_EVENTS.SYNC_CONFLICT_RESOLVED, {
      conflictId,
      packageId: conflict.packageId,
      resolution,
    });

    return { ok: true, resolution, packageId: conflict.packageId };
  }

  async retryLastSync() {
    if (!this._lastSyncRequest) {
      return { ok: false, error: 'No previous synchronization attempt to retry.' };
    }
    return this.startSync(this._lastSyncRequest);
  }

  _failSync(message, targetDeviceId) {
    this._status = SYNC_STATES.FAILED;
    this._lastError = message;
    this._recordHistory({
      id: `SYNC-FAIL-${Date.now()}`,
      targetDeviceId: targetDeviceId || 'unknown',
      status: SYNC_STATES.FAILED,
      syncedCount: 0,
      failedCount: 1,
      error: message,
      timestamp: new Date().toISOString(),
    });
    this._notify();
    this.eventManager.emit(SYSTEM_EVENTS.SYNC_FAILED, {
      targetDeviceId,
      error: message,
    });
    return { ok: false, status: SYNC_STATES.FAILED, error: message };
  }

  _recordHistory(entry) {
    this._history.unshift(entry);
    if (this._history.length > 30) this._history.length = 30;
  }

  _notify() {
    if (typeof this._onStateChange === 'function') this._onStateChange();
  }
}
