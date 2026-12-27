/**
 * ARCANIS — LocalStorage Preferences Manager (Phase 01 — Milestone 05)
 *
 * Isolates lightweight settings under the "arcanis_v2:" prefix.
 * Falls back cleanly to an in-memory Map when LocalStorage is unavailable
 * or blocked (e.g., private browsing or Node test environments).
 */

import { LOCAL_STORAGE_KEYS } from '../utils/constants.js';

export class LocalStorageManager {
  /**
   * @param {{ storage?: Storage | null }} [options]
   */
  constructor(options = {}) {
    this._injected = options.storage !== undefined ? options.storage : null;
    this._available = false;
    this._memory = new Map();
  }

  init() {
    const store = this._resolveStore();
    if (!store) {
      this._available = false;
      return false;
    }
    try {
      const probe = `${LOCAL_STORAGE_KEYS.PREFIX}__probe__`;
      store.setItem(probe, '1');
      store.removeItem(probe);
      this._available = true;
      return true;
    } catch {
      this._available = false;
      return false;
    }
  }

  isAvailable() {
    return this._available;
  }

  get(key, fallback = null) {
    const fullKey = `${LOCAL_STORAGE_KEYS.PREFIX}${key}`;
    const store = this._resolveStore();
    let raw = null;
    if (this._available && store) {
      try {
        raw = store.getItem(fullKey);
      } catch {
        raw = this._memory.get(fullKey) ?? null;
      }
    } else {
      raw = this._memory.get(fullKey) ?? null;
    }
    if (raw === null || raw === undefined) return fallback;
    try {
      return JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  set(key, value) {
    const fullKey = `${LOCAL_STORAGE_KEYS.PREFIX}${key}`;
    const serialized = JSON.stringify(value);
    this._memory.set(fullKey, serialized);
    const store = this._resolveStore();
    if (this._available && store) {
      try {
        store.setItem(fullKey, serialized);
        return true;
      } catch {
        return false;
      }
    }
    return true;
  }

  remove(key) {
    const fullKey = `${LOCAL_STORAGE_KEYS.PREFIX}${key}`;
    this._memory.delete(fullKey);
    const store = this._resolveStore();
    if (this._available && store) {
      try {
        store.removeItem(fullKey);
      } catch {
        // Non-fatal
      }
    }
  }

  clearNamespace() {
    this._memory.clear();
    const store = this._resolveStore();
    if (!this._available || !store) return;
    try {
      const toRemove = [];
      for (let i = 0; i < store.length; i += 1) {
        const k = store.key(i);
        if (k && k.startsWith(LOCAL_STORAGE_KEYS.PREFIX)) toRemove.push(k);
      }
      for (const k of toRemove) store.removeItem(k);
    } catch {
      // Non-fatal
    }
  }

  _resolveStore() {
    if (this._injected !== null) return this._injected;
    if (typeof window !== 'undefined' && window.localStorage) return window.localStorage;
    if (typeof globalThis !== 'undefined' && globalThis.localStorage) return globalThis.localStorage;
    return null;
  }
}
