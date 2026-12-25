/**
 * ARCANIS — The Arcane Vision Engine
 * LocalStorage Adapter (Phase 01 — Milestone 05)
 *
 * Isolates lightweight key-value persistence under the "arcanis:" namespace.
 * Never modifies or clears unrelated browser LocalStorage keys.
 * Automatically falls back to in-memory storage when LocalStorage is unavailable.
 */

export const MODULE_META = Object.freeze({
  name: 'LocalStorageAdapter',
  milestone: 'Phase 01 — Milestone 05',
  implemented: true,
});

const KEY_PREFIX = 'arcanis:';

export class LocalStorageAdapter {
  /**
   * @param {{ storage?: Storage | null }} [options]
   */
  constructor(options = {}) {
    this._injectedStorage = options.storage !== undefined ? options.storage : null;
    this._available = false;
    /** @type {Map<string, string>} */
    this._memory = new Map();
  }

  /**
   * Probe LocalStorage read/write capability safely.
   * @returns {boolean}
   */
  init() {
    const store = this._resolveStore();
    if (!store) {
      this._available = false;
      return false;
    }

    try {
      const probe = `${KEY_PREFIX}__probe__`;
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

  /**
   * Serialize and write a namespaced key.
   * @param {string} key
   * @param {unknown} value
   * @returns {boolean}
   */
  set(key, value) {
    const fullKey = `${KEY_PREFIX}${key}`;
    const serialized = JSON.stringify(value);

    if (this._available) {
      const store = this._resolveStore();
      if (store) {
        try {
          store.setItem(fullKey, serialized);
          return true;
        } catch {
          // Fall through to memory fallback if quota exceeded or blocked
        }
      }
    }

    this._memory.set(fullKey, serialized);
    return true;
  }

  /**
   * Read and parse a namespaced key. Returns fallbackValue on missing or corrupted JSON.
   * @template T
   * @param {string} key
   * @param {T} [fallbackValue=null]
   * @returns {{ value: T, corrupted: boolean, found: boolean }}
   */
  getWithMeta(key, fallbackValue = null) {
    const fullKey = `${KEY_PREFIX}${key}`;
    let raw = null;

    if (this._available) {
      const store = this._resolveStore();
      if (store) {
        try {
          raw = store.getItem(fullKey);
        } catch {
          raw = null;
        }
      }
    }

    if (raw === null && this._memory.has(fullKey)) {
      raw = this._memory.get(fullKey);
    }

    if (raw === null || raw === undefined) {
      return { value: fallbackValue, corrupted: false, found: false };
    }

    try {
      return { value: JSON.parse(raw), corrupted: false, found: true };
    } catch {
      return { value: fallbackValue, corrupted: true, found: true };
    }
  }

  /**
   * Convenience getter returning the parsed value or fallbackValue.
   * @template T
   * @param {string} key
   * @param {T} [fallbackValue=null]
   * @returns {T}
   */
  get(key, fallbackValue = null) {
    return this.getWithMeta(key, fallbackValue).value;
  }

  /**
   * Merge a patch into an existing JSON object stored under key.
   * @param {string} key
   * @param {Record<string, unknown>} patch
   */
  update(key, patch) {
    const existing = this.get(key, {});
    const base = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing : {};
    const merged = { ...base, ...patch };
    this.set(key, merged);
    return merged;
  }

  /**
   * Remove a single ARCANIS key.
   * @param {string} key
   */
  remove(key) {
    const fullKey = `${KEY_PREFIX}${key}`;
    this._memory.delete(fullKey);

    if (this._available) {
      const store = this._resolveStore();
      if (store) {
        try {
          store.removeItem(fullKey);
        } catch {
          // Ignore removal failures in restricted environments
        }
      }
    }
  }

  /**
   * List all ARCANIS-owned keys (without the prefix).
   * @returns {string[]}
   */
  listOwnedKeys() {
    const keys = new Set();

    if (this._available) {
      const store = this._resolveStore();
      if (store) {
        try {
          for (let i = 0; i < store.length; i += 1) {
            const k = store.key(i);
            if (k && k.startsWith(KEY_PREFIX)) {
              keys.add(k.slice(KEY_PREFIX.length));
            }
          }
        } catch {
          // Ignore enumeration failures
        }
      }
    }

    for (const k of this._memory.keys()) {
      if (k.startsWith(KEY_PREFIX)) {
        keys.add(k.slice(KEY_PREFIX.length));
      }
    }

    return Array.from(keys);
  }

  /**
   * Clear ONLY ARCANIS-prefixed keys; never touches unrelated site storage.
   * @returns {number} Count of cleared keys
   */
  clearOwnedKeys() {
    const owned = this.listOwnedKeys();
    for (const k of owned) {
      this.remove(k);
    }
    return owned.length;
  }

  _resolveStore() {
    if (this._injectedStorage !== null) {
      return this._injectedStorage;
    }
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
    return null;
  }
}
