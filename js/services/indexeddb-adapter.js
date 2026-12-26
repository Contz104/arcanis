/**
 * ARCANIS — The Arcane Vision Engine
 * IndexedDB Adapter (Phase 01 — Milestone 05)
 *
 * Manages versioned structured local storage across six dedicated stores:
 * - app_activity
 * - vision_sessions
 * - intelligence_history
 * - mission_records
 * - user_profiles
 * - app_metadata
 *
 * Falls back cleanly to in-memory store maps when IndexedDB is unavailable.
 */

import { STORAGE_KEYS, STORAGE_STORES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'IndexedDBAdapter',
  milestone: 'Phase 01 — Milestone 05',
  implemented: true,
});

export const STORE_DEFINITIONS = Object.freeze([
  Object.freeze({
    name: STORAGE_STORES.APP_ACTIVITY,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.VISION_SESSIONS,
    keyPath: 'id',
    indexes: [
      { name: 'by_startedAt', keyPath: 'startedAt', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.INTELLIGENCE_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_taskType', keyPath: 'taskType', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.RECOGNITION_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_inputType', keyPath: 'inputType', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.INFORMATION_TIMELINE,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_module', keyPath: 'module', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.ENVIRONMENT_OBSERVATIONS,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_inputType', keyPath: 'inputType', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.INTELLIGENCE_REPORTS,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'createdAt', unique: false },
      { name: 'by_priority', keyPath: 'overallPriority', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.TRACKING_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'lastSeenAt', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.SELECTION_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'selectionTimestamp', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_trackingId', keyPath: 'trackingId', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.COMMUNICATION_LOGS,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_sender', keyPath: 'senderId', unique: false },
      { name: 'by_type', keyPath: 'messageType', unique: false },
      { name: 'by_status', keyPath: 'deliveryStatus', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.REMOTE_DEVICES,
    keyPath: 'id',
    indexes: [
      { name: 'by_status', keyPath: 'connectionStatus', unique: false },
      { name: 'by_pairing', keyPath: 'pairingStatus', unique: false },
      { name: 'by_lastActive', keyPath: 'lastActiveAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.REMOTE_QUEUE,
    keyPath: 'id',
    indexes: [
      { name: 'by_receiver', keyPath: 'receiverDeviceId', unique: false },
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.SHARED_PACKAGES,
    keyPath: 'id',
    indexes: [
      { name: 'by_type', keyPath: 'packageType', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_createdAt', keyPath: 'createdAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.SHARING_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_method', keyPath: 'sharingMethod', unique: false },
      { name: 'by_status', keyPath: 'transferStatus', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.NOTIFICATIONS,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_priority', keyPath: 'priority', unique: false },
      { name: 'by_read', keyPath: 'read', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.MISSION_RECORDS,
    keyPath: 'id',
    indexes: [
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_priority', keyPath: 'priority', unique: false },
      { name: 'by_dueDate', keyPath: 'dueDate', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.MISSION_TIMELINE,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.OBJECTIVES,
    keyPath: 'id',
    indexes: [
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_priority', keyPath: 'priority', unique: false },
      { name: 'by_dueDate', keyPath: 'dueDate', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.OBJECTIVE_TIMELINE,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_objectiveId', keyPath: 'objectiveId', unique: false },
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.TACTICAL_INFO,
    keyPath: 'id',
    indexes: [
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_priority', keyPath: 'priority', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.MISSION_RESOURCES,
    keyPath: 'id',
    indexes: [
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.MISSION_DECISIONS,
    keyPath: 'id',
    indexes: [
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_priority', keyPath: 'priority', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.INFO_RELATIONSHIPS,
    keyPath: 'id',
    indexes: [
      { name: 'by_sourceId', keyPath: 'sourceId', unique: false },
      { name: 'by_targetId', keyPath: 'targetId', unique: false },
      { name: 'by_type', keyPath: 'type', unique: false },
      { name: 'by_createdAt', keyPath: 'createdAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.LOCATION_RECORDS,
    keyPath: 'id',
    indexes: [
      { name: 'by_kind', keyPath: 'kind', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.SITUATION_ASSESSMENTS,
    keyPath: 'id',
    indexes: [
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_createdAt', keyPath: 'createdAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.MISSION_STATUS_HISTORY,
    keyPath: 'id',
    indexes: [
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.OVERRIDE_LOGS,
    keyPath: 'id',
    indexes: [
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
      { name: 'by_type', keyPath: 'eventType', unique: false },
      { name: 'by_module', keyPath: 'relatedModule', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.ATLAS_MARKERS,
    keyPath: 'id',
    indexes: [
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_missionId', keyPath: 'missionId', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.ATLAS_COLLECTIONS,
    keyPath: 'id',
    indexes: [
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.USER_PROFILES,
    keyPath: 'id',
    indexes: [
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
  Object.freeze({
    name: STORAGE_STORES.APP_METADATA,
    keyPath: 'id',
    indexes: [
      { name: 'by_updatedAt', keyPath: 'updatedAt', unique: false },
    ],
  }),
]);

export const VALID_STORE_NAMES = Object.freeze(STORE_DEFINITIONS.map((d) => d.name));

/**
 * Apply schema creation / upgrades inside an IndexedDB onupgradeneeded handler.
 * Exported so upgrade paths can also be unit-tested cleanly.
 * @param {IDBDatabase} db
 * @param {IDBTransaction | null} [upgradeTx]
 */
export function applyDatabaseSchemaUpgrade(db, upgradeTx = null) {
  for (const def of STORE_DEFINITIONS) {
    let store;
    if (!db.objectStoreNames.contains(def.name)) {
      store = db.createObjectStore(def.name, { keyPath: def.keyPath });
    } else if (upgradeTx) {
      store = upgradeTx.objectStore(def.name);
    }

    if (store && Array.isArray(def.indexes)) {
      for (const idx of def.indexes) {
        if (!store.indexNames.contains(idx.name)) {
          store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
        }
      }
    }
  }
}

export class IndexedDBAdapter {
  /**
   * @param {{ indexedDB?: IDBFactory | null, dbName?: string, dbVersion?: number }} [options]
   */
  constructor(options = {}) {
    this._injectedIdb = options.indexedDB !== undefined ? options.indexedDB : null;
    this.dbName = options.dbName || STORAGE_KEYS.INDEXED_DB_NAME;
    this.dbVersion = options.dbVersion || STORAGE_KEYS.INDEXED_DB_VERSION;

    /** @type {IDBDatabase | null} */
    this._db = null;
    this._available = false;
    this._ready = false;

    /** @type {Map<string, Map<string, Record<string, unknown>>>} */
    this._memoryStores = new Map();
    for (const name of VALID_STORE_NAMES) {
      this._memoryStores.set(name, new Map());
    }
  }

  /**
   * Open and upgrade the ARCANIS IndexedDB database safely.
   */
  async init() {
    const idb = this._resolveIdb();
    this._available = Boolean(idb && typeof idb.open === 'function');

    if (!this._available) {
      this._ready = false;
      return { available: false, ready: false, version: this.dbVersion };
    }

    try {
      this._db = await new Promise((resolve, reject) => {
        const request = idb.open(this.dbName, this.dbVersion);

        request.onupgradeneeded = (event) => {
          const db = event.target.result;
          const tx = event.target.transaction || null;
          applyDatabaseSchemaUpgrade(db, tx);
        };

        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('IndexedDB open failed.'));
        request.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another open tab.'));
      });

      this._ready = Boolean(this._db);
      return { available: true, ready: this._ready, version: this._db.version || this.dbVersion };
    } catch (error) {
      console.warn('[ARCANIS IndexedDBAdapter] Falling back to in-memory stores:', error);
      this._db = null;
      this._ready = false;
      return { available: this._available, ready: false, version: this.dbVersion };
    }
  }

  isAvailable() {
    return this._available;
  }

  isReady() {
    return this._ready;
  }

  /**
   * Insert or update a structured record with a required unique `id`.
   * @param {string} storeName
   * @param {Record<string, unknown>} record
   */
  async put(storeName, record) {
    this._assertValidStore(storeName);
    if (!record || typeof record !== 'object' || typeof record.id !== 'string' || !record.id.trim()) {
      throw new TypeError(`[ARCANIS IndexedDBAdapter] Record for "${storeName}" must include a non-empty string id.`);
    }

    const enriched = {
      ...record,
      updatedAt: record.updatedAt || new Date().toISOString(),
    };

    if (this._db) {
      await new Promise((resolve, reject) => {
        const tx = this._db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(enriched);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return enriched;
    }

    this._memoryStores.get(storeName).set(enriched.id, enriched);
    return enriched;
  }

  /**
   * Read a single record by ID.
   * @param {string} storeName
   * @param {string} id
   */
  async get(storeName, id) {
    this._assertValidStore(storeName);

    if (this._db) {
      return new Promise((resolve, reject) => {
        const tx = this._db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    }

    return this._memoryStores.get(storeName).get(id) || null;
  }

  /**
   * Read all records from a store.
   * @param {string} storeName
   */
  async getAll(storeName) {
    this._assertValidStore(storeName);

    if (this._db) {
      return new Promise((resolve, reject) => {
        const tx = this._db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(req.result || []);
        req.onerror = () => reject(req.error);
      });
    }

    return Array.from(this._memoryStores.get(storeName).values());
  }

  /**
   * Delete a single record by ID.
   * @param {string} storeName
   * @param {string} id
   */
  async delete(storeName, id) {
    this._assertValidStore(storeName);

    if (this._db) {
      await new Promise((resolve, reject) => {
        const tx = this._db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(id);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    }

    return this._memoryStores.get(storeName).delete(id);
  }

  /**
   * Count records in a store.
   * @param {string} storeName
   */
  async count(storeName) {
    this._assertValidStore(storeName);

    if (this._db) {
      return new Promise((resolve, reject) => {
        const tx = this._db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).count();
        req.onsuccess = () => resolve(Number(req.result) || 0);
        req.onerror = () => reject(req.error);
      });
    }

    return this._memoryStores.get(storeName).size;
  }

  /**
   * Clear all records in a single ARCANIS store.
   * @param {string} storeName
   */
  async clearStore(storeName) {
    this._assertValidStore(storeName);

    if (this._db) {
      await new Promise((resolve, reject) => {
        const tx = this._db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).clear();
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
      return true;
    }

    this._memoryStores.get(storeName).clear();
    return true;
  }

  /**
   * Clear all ARCANIS stores.
   */
  async clearAllStores() {
    for (const name of VALID_STORE_NAMES) {
      await this.clearStore(name);
    }
    return true;
  }

  /**
   * Retrieve accurate record counts across all 6 ARCANIS stores.
   */
  async getStoreCounts() {
    /** @type {Record<string, number>} */
    const counts = {};
    for (const name of VALID_STORE_NAMES) {
      counts[name] = await this.count(name);
    }
    return counts;
  }

  /**
   * Query browser StorageManager quota estimate where supported.
   * Returned values are explicitly approximate estimates, never exact measurements.
   */
  async estimateQuota() {
    if (typeof navigator === 'undefined' || !navigator.storage || typeof navigator.storage.estimate !== 'function') {
      return null;
    }

    try {
      const est = await navigator.storage.estimate();
      return {
        usageBytes: typeof est.usage === 'number' ? est.usage : null,
        quotaBytes: typeof est.quota === 'number' ? est.quota : null,
        estimated: true,
      };
    } catch {
      return null;
    }
  }

  _assertValidStore(storeName) {
    if (!VALID_STORE_NAMES.includes(storeName)) {
      throw new Error(`[ARCANIS IndexedDBAdapter] Unknown object store: "${storeName}".`);
    }
  }

  _resolveIdb() {
    if (this._injectedIdb !== null) {
      return this._injectedIdb;
    }
    if (typeof window !== 'undefined' && window.indexedDB) {
      return window.indexedDB;
    }
    return null;
  }
}
