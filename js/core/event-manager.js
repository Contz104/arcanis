/**
 * ARCANIS — The Arcane Vision Engine
 * Core Event Manager (Centralized Pub/Sub Event Bus)
 *
 * Enables decoupled communication across core managers, services, and future
 * domain modules with isolated listener error handling.
 */

export class EventManager {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._listeners = new Map();
  }

  /**
   * Register a listener for a named event.
   * Returns an unsubscribe function for convenient cleanup.
   * @param {string} eventName
   * @param {(payload?: any) => void} handler
   * @returns {() => void}
   */
  on(eventName, handler) {
    if (typeof eventName !== 'string' || !eventName.trim()) {
      throw new TypeError('[ARCANIS EventManager] eventName must be a non-empty string.');
    }
    if (typeof handler !== 'function') {
      throw new TypeError('[ARCANIS EventManager] handler must be a function.');
    }

    if (!this._listeners.has(eventName)) {
      this._listeners.set(eventName, new Set());
    }
    this._listeners.get(eventName).add(handler);

    return () => this.off(eventName, handler);
  }

  /**
   * Register a one-time listener that automatically unsubscribes after first invocation.
   * @param {string} eventName
   * @param {(payload?: any) => void} handler
   * @returns {() => void}
   */
  once(eventName, handler) {
    const wrapper = (payload) => {
      this.off(eventName, wrapper);
      handler(payload);
    };
    return this.on(eventName, wrapper);
  }

  /**
   * Remove a previously registered listener.
   * @param {string} eventName
   * @param {Function} handler
   */
  off(eventName, handler) {
    const set = this._listeners.get(eventName);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) {
      this._listeners.delete(eventName);
    }
  }

  /**
   * Emit an event to all registered listeners.
   * Listener exceptions are caught and logged individually so one failure
   * cannot break other subscribers or crash the application.
   * @param {string} eventName
   * @param {any} [payload]
   */
  emit(eventName, payload) {
    const set = this._listeners.get(eventName);
    if (!set || set.size === 0) return;

    for (const handler of Array.from(set)) {
      try {
        handler(payload);
      } catch (error) {
        console.error(`[ARCANIS EventManager] Listener error on "${eventName}":`, error);
      }
    }
  }

  /**
   * Count active listeners for a specific event (or across all events if omitted).
   * @param {string} [eventName]
   * @returns {number}
   */
  listenerCount(eventName) {
    if (eventName) {
      return this._listeners.get(eventName)?.size || 0;
    }
    let total = 0;
    for (const set of this._listeners.values()) {
      total += set.size;
    }
    return total;
  }

  /**
   * Clear listeners for a single event or all events.
   * @param {string} [eventName]
   */
  clear(eventName) {
    if (eventName) {
      this._listeners.delete(eventName);
    } else {
      this._listeners.clear();
    }
  }
}
