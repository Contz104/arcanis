/**
 * ARCANIS — Centralized Pub/Sub Event Bus
 * Phase 01 — Milestone 01
 *
 * Isolates listener failures so one faulty subscriber cannot crash other
 * detection, tracking, dashboard, or synchronization modules.
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
  }

  /**
   * Subscribe to an event. Returns an unsubscribe callback.
   * @param {string} eventName
   * @param {(payload?: any) => void} handler
   * @returns {() => void}
   */
  on(eventName, handler) {
    if (typeof eventName !== 'string' || !eventName.trim()) {
      throw new TypeError('[ARCANIS EventBus] eventName must be a non-empty string.');
    }
    if (typeof handler !== 'function') {
      throw new TypeError('[ARCANIS EventBus] handler must be a function.');
    }
    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(handler);
    return () => this.off(eventName, handler);
  }

  once(eventName, handler) {
    const wrapped = (payload) => {
      this.off(eventName, wrapped);
      handler(payload);
    };
    return this.on(eventName, wrapped);
  }

  off(eventName, handler) {
    const set = this._listeners.get(eventName);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) this._listeners.delete(eventName);
  }

  emit(eventName, payload) {
    const set = this._listeners.get(eventName);
    if (!set || set.size === 0) return;
    for (const handler of Array.from(set)) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[ARCANIS EventBus] Listener error on "${eventName}":`, error);
      }
    }
  }

  listenerCount(eventName) {
    if (eventName) return this._listeners.get(eventName)?.size || 0;
    let total = 0;
    for (const set of this._listeners.values()) total += set.size;
    return total;
  }

  clear(eventName) {
    if (eventName) this._listeners.delete(eventName);
    else this._listeners.clear();
  }
}
