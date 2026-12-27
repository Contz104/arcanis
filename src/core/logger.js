/**
 * ARCANIS — Centralized Logger (Phase 01 — Milestone 01)
 *
 * Maintains a bounded ring buffer of genuine runtime activity events
 * and notifies subscribers cleanly without console noise in tests.
 */

import { EVENTS } from '../utils/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

const MAX_LOGS = 80;

export class Logger {
  /**
   * @param {{ eventBus?: import('./event-bus.js').EventBus | null, stateStore?: import('./state-store.js').StateStore | null, silentConsole?: boolean }} [deps]
   */
  constructor({ eventBus = null, stateStore = null, silentConsole = false } = {}) {
    this.eventBus = eventBus;
    this.stateStore = stateStore;
    this.silentConsole = Boolean(silentConsole);
    this._entries = [];
    this._seq = 0;
  }

  log(level, source, message, meta = null) {
    this._seq += 1;
    const entry = {
      id: `log-${Date.now().toString(36)}-${this._seq}`,
      level: ['info', 'warn', 'error'].includes(level) ? level : 'info',
      source: sanitizeText(source || 'Core', 40),
      message: sanitizeText(message || '', 260),
      meta: meta && typeof meta === 'object' ? { ...meta } : null,
      timestamp: new Date().toISOString(),
    };

    this._entries = [entry, ...this._entries].slice(0, MAX_LOGS);

    if (!this.silentConsole) {
      const prefix = `[ARCANIS:${entry.source}]`;
      if (entry.level === 'error') console.error(prefix, entry.message);
      else if (entry.level === 'warn') console.warn(prefix, entry.message);
    }

    if (this.stateStore) {
      this.stateStore.updateSlice('activity', { entries: this._entries.slice() });
    }
    if (this.eventBus) {
      this.eventBus.emit(EVENTS.LOG_RECORDED, entry);
    }
    return entry;
  }

  info(source, message, meta = null) {
    return this.log('info', source, message, meta);
  }

  warn(source, message, meta = null) {
    return this.log('warn', source, message, meta);
  }

  error(source, message, meta = null) {
    return this.log('error', source, message, meta);
  }

  getEntries(limit = 50) {
    return this._entries.slice(0, limit);
  }

  clear() {
    this._entries = [];
    if (this.stateStore) {
      this.stateStore.updateSlice('activity', { entries: [] });
    }
  }
}
