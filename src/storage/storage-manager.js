/**
 * ARCANIS — Unified Storage Manager (Phase 01 — Milestone 05)
 *
 * Coordinates IndexedDBManager (7 structured stores) + LocalStorageManager
 * (lightweight settings), refreshes live counts & quota estimates into StateStore,
 * and enforces explicit-confirmation safe deletion.
 */

import { EVENTS, MODULE_STATUS } from '../utils/constants.js';
import { IndexedDBManager, STORE_SCHEMAS } from './indexeddb-manager.js';
import { LocalStorageManager } from './local-storage-manager.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'storage-engine',
  name: 'Local Storage & Detection Data Architecture',
  domain: 'storage',
  phase: 'Phase 01',
  milestone: 'P01-M05',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'IndexedDB (9 stores with indexes & versioning) + LocalStorage lightweight settings + quota diagnostics.',
  dependencies: ['core-app'],
});

export class StorageManager {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   logger?: import('../core/logger.js').Logger | null,
   *   errorHandler?: import('../core/error-handler.js').ErrorHandler | null,
   *   idbManager?: IndexedDBManager,
   *   localStorageManager?: LocalStorageManager,
   * }} deps
   */
  constructor({
    stateStore,
    eventBus,
    logger = null,
    errorHandler = null,
    idbManager = null,
    localStorageManager = null,
  }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.logger = logger;
    this.errorHandler = errorHandler;
    this.idb = idbManager || new IndexedDBManager();
    this.local = localStorageManager || new LocalStorageManager();
  }

  async init() {
    const localOk = this.local.init();
    const idbRes = await this.idb.init();
    await this.refreshStats();

    if (idbRes.error) {
      this.errorHandler?.handle('StorageManager.init', idbRes.error, { code: 'IDB_FALLBACK' });
    } else {
      this.logger?.info(
        'Storage',
        `Initialized (${idbRes.mode === 'indexeddb' ? `IndexedDB v${idbRes.version}` : 'Memory Fallback'}, LocalStorage: ${localOk ? 'OK' : 'Fallback'}).`
      );
    }

    this.eventBus.emit(EVENTS.STORAGE_READY, this.stateStore.getSlice('storage'));
    return this.stateStore.getSlice('storage');
  }

  async insert(storeName, record) {
    const res = await this.idb.insert(storeName, record);
    await this.refreshStats();
    this.eventBus.emit(EVENTS.STORAGE_UPDATED, { action: 'insert', storeName });
    return res;
  }

  async put(storeName, record) {
    const res = await this.idb.put(storeName, record);
    await this.refreshStats();
    this.eventBus.emit(EVENTS.STORAGE_UPDATED, { action: 'put', storeName });
    return res;
  }

  async update(storeName, key, patch) {
    const res = await this.idb.update(storeName, key, patch);
    await this.refreshStats();
    this.eventBus.emit(EVENTS.STORAGE_UPDATED, { action: 'update', storeName });
    return res;
  }

  async get(storeName, key) {
    return this.idb.get(storeName, key);
  }

  async getAll(storeName) {
    return this.idb.getAll(storeName);
  }

  async queryByIndex(storeName, indexName, value) {
    return this.idb.queryByIndex(storeName, indexName, value);
  }

  async delete(storeName, key) {
    const res = await this.idb.delete(storeName, key);
    await this.refreshStats();
    this.eventBus.emit(EVENTS.STORAGE_UPDATED, { action: 'delete', storeName });
    return res;
  }

  async clearStore(storeName, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation required before clearing a store.' };
    }
    await this.idb.clearStore(storeName);
    await this.refreshStats();
    this.logger?.warn('Storage', `Cleared store "${storeName}".`);
    this.eventBus.emit(EVENTS.STORAGE_UPDATED, { action: 'clearStore', storeName });
    return { ok: true, storeName };
  }

  async clearAllData({ confirmed = false, includePreferences = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit confirmation required before clearing all local data.' };
    }
    await this.idb.clearAll();
    if (includePreferences) this.local.clearNamespace();
    await this.refreshStats();
    this.logger?.warn('Storage', `Cleared all IndexedDB stores${includePreferences ? ' and LocalStorage preferences' : ''}.`);
    this.eventBus.emit(EVENTS.STORAGE_UPDATED, { action: 'clearAll' });
    return { ok: true };
  }

  async refreshStats() {
    const info = this.idb.getInfo();
    const counts = await this.idb.getAllCounts();
    let quotaEstimate = null;

    if (typeof navigator !== 'undefined' && navigator.storage && typeof navigator.storage.estimate === 'function') {
      try {
        const est = await navigator.storage.estimate();
        if (est && typeof est.usage === 'number' && typeof est.quota === 'number') {
          quotaEstimate = { usage: est.usage, quota: est.quota };
        }
      } catch {
        quotaEstimate = null;
      }
    }

    this.stateStore.updateSlice('storage', {
      indexedDbReady: info.indexedDbReady,
      indexedDbMode: info.mode === 'indexeddb' ? 'IndexedDB Ready' : 'Memory Fallback',
      localStorageAvailable: this.local.isAvailable(),
      databaseName: info.dbName,
      databaseVersion: info.version,
      lastInitializedAt: info.lastInitializedAt,
      counts,
      quotaEstimate,
      lastError: info.lastError,
    });

    return this.stateStore.getSlice('storage');
  }

  getStoreNames() {
    return STORE_SCHEMAS.map((s) => s.name);
  }
}
