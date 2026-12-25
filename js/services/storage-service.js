/**
 * ARCANIS — The Arcane Vision Engine
 * Storage Service (LocalStorage + IndexedDB Foundation)
 *
 * Provides a consistent local-first persistence layer with automatic
 * in-memory fallback when browser storage APIs are restricted or unavailable.
 */

import { STORAGE_KEYS, STORAGE_STORES } from '../utils/constants.js';

const KEY_PREFIX = 'arcanis:';

export class StorageService {
  constructor() {
    this._memoryFallback = new Map();
    this._localStorageAvailable = false;
    this._indexedDbAvailable = false;
    /** @type {IDBDatabase | null} */
    this._db = null;
  }

  /**
   * Probe LocalStorage and initialize the IndexedDB schema safely.
   * Never throws if storage is blocked in private browsing mode.
   */
  async init() {
    this._localStorageAvailable = this._probeLocalStorage();
    this._indexedDbAvailable = typeof window !== 'undefined' && 'indexedDB' in window;

    let indexedDbReady = false;
    if (this._indexedDbAvailable) {
      try {
        this._db = await this._openDatabase();
        indexedDbReady = Boolean(this._db);
      } catch (error) {
        console.warn('[ARCANIS StorageService] IndexedDB unavailable, using fallback:', error);
        indexedDbReady = false;
      }
    }

    return {
      localStorageAvailable: this._localStorageAvailable,
      indexedDbAvailable: this._indexedDbAvailable,
      indexedDbReady,
    };
  }

  /**
   * Store a JSON-serializable value in LocalStorage (or memory fallback).
   * @param {string} key
   * @param {unknown} value
   * @returns {boolean}
   */
  setLocal(key, value) {
    const namespaced = `${KEY_PREFIX}${key}`;
    const serialized = JSON.stringify(value);

    if (this._localStorageAvailable) {
      try {
        window.localStorage.setItem(namespaced, serialized);
        return true;
      } catch (error) {
        console.warn(`[ARCANIS StorageService] setLocal fallback for "${key}":`, error);
      }
    }

    this._memoryFallback.set(namespaced, serialized);
    return true;
  }

  /**
   * Read and parse a value from LocalStorage (or memory fallback).
   * @template T
   * @param {string} key
   * @param {T} [fallbackValue=null]
   * @returns {T}
   */
  getLocal(key, fallbackValue = null) {
    const namespaced = `${KEY_PREFIX}${key}`;
    let raw = null;

    if (this._localStorageAvailable) {
      try {
        raw = window.localStorage.getItem(namespaced);
      } catch {
        raw = null;
      }
    }

    if (raw === null && this._memoryFallback.has(namespaced)) {
      raw = this._memoryFallback.get(namespaced);
    }

    if (raw === null || raw === undefined) {
      return fallbackValue;
    }

    try {
      return JSON.parse(raw);
    } catch {
      return fallbackValue;
    }
  }

  /**
   * Remove a key from LocalStorage and memory fallback.
   * @param {string} key
   */
  removeLocal(key) {
    const namespaced = `${KEY_PREFIX}${key}`;
    this._memoryFallback.delete(namespaced);
    if (this._localStorageAvailable) {
      try {
        window.localStorage.removeItem(namespaced);
      } catch {
        // Ignore removal errors in restricted storage contexts
      }
    }
  }

  /**
   * Put a record into a named IndexedDB store (no-op returning false if unavailable).
   * @param {string} storeName
   * @param {Record<string, unknown>} record
   * @returns {Promise<boolean>}
   */
  async putRecord(storeName, record) {
    if (!this._db) return false;

    return new Promise((resolve, reject) => {
      const tx = this._db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  /**
   * Read all records from a named IndexedDB store (returns [] if unavailable).
   * @param {string} storeName
   * @returns {Promise<any[]>}
   */
  async getAllRecords(storeName) {
    if (!this._db) return [];

    return new Promise((resolve, reject) => {
      const tx = this._db.transaction(storeName, 'readonly');
      const request = tx.objectStore(storeName).getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  }

  /**
   * Clear all records from a named IndexedDB store.
   * @param {string} storeName
   * @returns {Promise<boolean>}
   */
  async clearStore(storeName) {
    if (!this._db) return false;

    return new Promise((resolve, reject) => {
      const tx = this._db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  _probeLocalStorage() {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return false;
      const probe = `${KEY_PREFIX}__probe__`;
      window.localStorage.setItem(probe, 'ok');
      window.localStorage.removeItem(probe);
      return true;
    } catch {
      return false;
    }
  }

  _openDatabase() {
    return new Promise((resolve, reject) => {
      const request = window.indexedDB.open(STORAGE_KEYS.INDEXED_DB_NAME, STORAGE_KEYS.INDEXED_DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        const stores = Object.values(STORAGE_STORES);
        for (const storeName of stores) {
          if (!db.objectStoreNames.contains(storeName)) {
            db.createObjectStore(storeName, { keyPath: 'id' });
          }
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
}
