/**
 * ARCANIS — Centralized IndexedDB Manager (Phase 01 — Milestone 05)
 *
 * Implements the exact 7 versioned stores required by Section 7.1:
 *   1. application_settings
 *   2. detection_sessions
 *   3. detection_records
 *   4. tracking_records
 *   5. device_records
 *   6. synchronization_queue
 *   7. analytics_summaries
 *
 * Provides full async CRUD, index queries, version upgrade handling, error
 * recovery, and an honest in-memory fallback when IndexedDB is unavailable.
 * Never inserts fabricated detection records.
 */

import { DB_CONFIG } from '../utils/constants.js';

const S = DB_CONFIG.STORES;

export const STORE_SCHEMAS = Object.freeze([
  Object.freeze({
    name: S.APPLICATION_SETTINGS,
    keyPath: 'key',
    indexes: Object.freeze([{ name: 'by_updatedAt', keyPath: 'updatedAt', unique: false }]),
  }),
  Object.freeze({
    name: S.DETECTION_SESSIONS,
    keyPath: 'sessionId',
    indexes: Object.freeze([
      { name: 'by_deviceId', keyPath: 'deviceId', unique: false },
      { name: 'by_startTime', keyPath: 'startTime', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.DETECTION_RECORDS,
    keyPath: 'recordId',
    indexes: Object.freeze([
      { name: 'by_sessionId', keyPath: 'sessionId', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.TRACKING_RECORDS,
    keyPath: 'trackingId',
    indexes: Object.freeze([
      { name: 'by_sessionId', keyPath: 'sessionId', unique: false },
      { name: 'by_category', keyPath: 'category', unique: false },
      { name: 'by_status', keyPath: 'status', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.DEVICE_RECORDS,
    keyPath: 'deviceId',
    indexes: Object.freeze([
      { name: 'by_deviceType', keyPath: 'deviceType', unique: false },
      { name: 'by_connectionStatus', keyPath: 'connectionStatus', unique: false },
      { name: 'by_lastSeen', keyPath: 'lastSeen', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.SYNCHRONIZATION_QUEUE,
    keyPath: 'queueId',
    indexes: Object.freeze([
      { name: 'by_status', keyPath: 'status', unique: false },
      { name: 'by_createdAt', keyPath: 'createdAt', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.ANALYTICS_SUMMARIES,
    keyPath: 'summaryId',
    indexes: Object.freeze([
      { name: 'by_sessionId', keyPath: 'sessionId', unique: false },
      { name: 'by_createdAt', keyPath: 'createdAt', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.FACE_SESSIONS,
    keyPath: 'sessionId',
    indexes: Object.freeze([
      { name: 'by_deviceId', keyPath: 'deviceId', unique: false },
      { name: 'by_cameraSource', keyPath: 'cameraSource', unique: false },
      { name: 'by_startTime', keyPath: 'startTime', unique: false },
    ]),
  }),
  Object.freeze({
    name: S.FACE_DETECTION_RECORDS,
    keyPath: 'recordId',
    indexes: Object.freeze([
      { name: 'by_sessionId', keyPath: 'sessionId', unique: false },
      { name: 'by_deviceId', keyPath: 'deviceId', unique: false },
      { name: 'by_cameraSource', keyPath: 'cameraSource', unique: false },
      { name: 'by_timestamp', keyPath: 'timestamp', unique: false },
    ]),
  }),
]);

export const SCHEMA_BY_NAME = Object.freeze(
  Object.fromEntries(STORE_SCHEMAS.map((def) => [def.name, def]))
);

export function applySchemaUpgrade(db, tx = null) {
  for (const def of STORE_SCHEMAS) {
    let store;
    if (!db.objectStoreNames.contains(def.name)) {
      store = db.createObjectStore(def.name, { keyPath: def.keyPath });
    } else if (tx) {
      store = tx.objectStore(def.name);
    }
    if (store) {
      for (const idx of def.indexes) {
        if (!store.indexNames.contains(idx.name)) {
          store.createIndex(idx.name, idx.keyPath, { unique: Boolean(idx.unique) });
        }
      }
    }
  }
}

export class IndexedDBManager {
  /**
   * @param {{ dbName?: string, version?: number, idbFactory?: IDBFactory | null }} [options]
   */
  constructor(options = {}) {
    this.dbName = options.dbName || DB_CONFIG.NAME;
    this.version = options.version || DB_CONFIG.VERSION;
    this._idbFactory = options.idbFactory !== undefined ? options.idbFactory : null;

    /** @type {IDBDatabase | null} */
    this._db = null;
    this._mode = 'uninitialized'; // 'indexeddb' | 'memory-fallback'
    this._lastError = null;
    this._lastInitializedAt = null;
    /** @type {Map<string, Map<string, object>>} */
    this._memoryStores = new Map(STORE_SCHEMAS.map((d) => [d.name, new Map()]));
  }

  async init() {
    const factory = this._resolveFactory();
    if (!factory || typeof factory.open !== 'function') {
      this._mode = 'memory-fallback';
      this._lastInitializedAt = new Date().toISOString();
      return { ready: true, mode: this._mode, version: this.version, initializedAt: this._lastInitializedAt };
    }

    try {
      this._db = await new Promise((resolve, reject) => {
        const req = factory.open(this.dbName, this.version);
        req.onupgradeneeded = (event) => {
          applySchemaUpgrade(event.target.result, event.target.transaction);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB.'));
        req.onblocked = () => reject(new Error('IndexedDB upgrade blocked by another open tab.'));
      });
      this._mode = 'indexeddb';
      this._lastError = null;
      this._lastInitializedAt = new Date().toISOString();
      return { ready: true, mode: this._mode, version: this.version, initializedAt: this._lastInitializedAt };
    } catch (err) {
      this._lastError = err instanceof Error ? err.message : String(err);
      this._mode = 'memory-fallback';
      this._lastInitializedAt = new Date().toISOString();
      return {
        ready: false,
        mode: this._mode,
        version: this.version,
        initializedAt: this._lastInitializedAt,
        error: this._lastError,
      };
    }
  }

  _assertStore(storeName) {
    const schema = SCHEMA_BY_NAME[storeName];
    if (!schema) throw new Error(`[ARCANIS IndexedDB] Unknown store "${storeName}".`);
    return schema;
  }

  async insert(storeName, record) {
    const schema = this._assertStore(storeName);
    const key = record?.[schema.keyPath];
    if (!key) throw new Error(`[ARCANIS IndexedDB] Record missing keyPath "${schema.keyPath}".`);

    if (this._mode !== 'indexeddb' || !this._db) {
      const map = this._memoryStores.get(storeName);
      if (map.has(String(key))) {
        throw new Error(`[ARCANIS IndexedDB] Duplicate key "${key}" in "${storeName}".`);
      }
      map.set(String(key), structuredClone(record));
      return record;
    }

    return this._runTx(storeName, 'readwrite', (store) => store.add(record)).then(() => record);
  }

  async put(storeName, record) {
    const schema = this._assertStore(storeName);
    const key = record?.[schema.keyPath];
    if (!key) throw new Error(`[ARCANIS IndexedDB] Record missing keyPath "${schema.keyPath}".`);

    if (this._mode !== 'indexeddb' || !this._db) {
      this._memoryStores.get(storeName).set(String(key), structuredClone(record));
      return record;
    }

    return this._runTx(storeName, 'readwrite', (store) => store.put(record)).then(() => record);
  }

  async update(storeName, key, patch = {}) {
    const existing = await this.get(storeName, key);
    if (!existing) throw new Error(`[ARCANIS IndexedDB] Record "${key}" not found in "${storeName}".`);
    const schema = this._assertStore(storeName);
    const merged = { ...existing, ...patch, [schema.keyPath]: existing[schema.keyPath] };
    return this.put(storeName, merged);
  }

  async get(storeName, key) {
    this._assertStore(storeName);
    if (this._mode !== 'indexeddb' || !this._db) {
      const hit = this._memoryStores.get(storeName).get(String(key));
      return hit ? structuredClone(hit) : null;
    }
    const res = await this._runTx(storeName, 'readonly', (store) => store.get(key));
    return res ?? null;
  }

  async getAll(storeName) {
    this._assertStore(storeName);
    if (this._mode !== 'indexeddb' || !this._db) {
      return Array.from(this._memoryStores.get(storeName).values()).map((r) => structuredClone(r));
    }
    const res = await this._runTx(storeName, 'readonly', (store) => store.getAll());
    return Array.isArray(res) ? res : [];
  }

  async queryByIndex(storeName, indexName, value) {
    const schema = this._assertStore(storeName);
    const idxDef = schema.indexes.find((i) => i.name === indexName);
    if (!idxDef) throw new Error(`[ARCANIS IndexedDB] Unknown index "${indexName}" on "${storeName}".`);

    if (this._mode !== 'indexeddb' || !this._db) {
      return Array.from(this._memoryStores.get(storeName).values())
        .filter((r) => r?.[idxDef.keyPath] === value)
        .map((r) => structuredClone(r));
    }

    return this._runTx(storeName, 'readonly', (store) => store.index(indexName).getAll(value));
  }

  async delete(storeName, key) {
    this._assertStore(storeName);
    if (this._mode !== 'indexeddb' || !this._db) {
      return this._memoryStores.get(storeName).delete(String(key));
    }
    await this._runTx(storeName, 'readwrite', (store) => store.delete(key));
    return true;
  }

  async count(storeName) {
    this._assertStore(storeName);
    if (this._mode !== 'indexeddb' || !this._db) {
      return this._memoryStores.get(storeName).size;
    }
    const n = await this._runTx(storeName, 'readonly', (store) => store.count());
    return Number(n) || 0;
  }

  async clearStore(storeName) {
    this._assertStore(storeName);
    if (this._mode !== 'indexeddb' || !this._db) {
      this._memoryStores.get(storeName).clear();
      return true;
    }
    await this._runTx(storeName, 'readwrite', (store) => store.clear());
    return true;
  }

  async clearAll() {
    for (const def of STORE_SCHEMAS) {
      await this.clearStore(def.name);
    }
    return true;
  }

  async getAllCounts() {
    const counts = {};
    for (const def of STORE_SCHEMAS) {
      counts[def.name] = await this.count(def.name);
    }
    return counts;
  }

  getInfo() {
    return {
      dbName: this.dbName,
      version: this.version,
      mode: this._mode,
      indexedDbReady: this._mode === 'indexeddb',
      lastInitializedAt: this._lastInitializedAt,
      lastError: this._lastError,
      stores: STORE_SCHEMAS.map((d) => d.name),
    };
  }

  close() {
    if (this._db) {
      this._db.close();
      this._db = null;
    }
  }

  _runTx(storeName, mode, op) {
    return new Promise((resolve, reject) => {
      try {
        const tx = this._db.transaction(storeName, mode);
        const store = tx.objectStore(storeName);
        const req = op(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error || new Error(`IndexedDB request failed on ${storeName}.`));
      } catch (err) {
        reject(err);
      }
    });
  }

  _resolveFactory() {
    if (this._idbFactory !== null) return this._idbFactory;
    if (typeof window !== 'undefined' && window.indexedDB) return window.indexedDB;
    if (typeof globalThis !== 'undefined' && globalThis.indexedDB) return globalThis.indexedDB;
    return null;
  }
}
