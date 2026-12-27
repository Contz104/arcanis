/**
 * ARCANIS — Centralized Error Handler (Phase 01 — Milestone 01)
 *
 * Captures and normalizes runtime errors, logs them via Logger, updates
 * centralized error state, pushes a user-visible notification, and emits
 * SYSTEM_ERROR on the EventBus without crashing the application shell.
 */

import { EVENTS } from '../utils/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

const MAX_ERRORS = 40;

export class ErrorHandler {
  /**
   * @param {{
   *   eventBus: import('./event-bus.js').EventBus,
   *   stateStore: import('./state-store.js').StateStore,
   *   logger?: import('./logger.js').Logger | null,
   * }} deps
   */
  constructor({ eventBus, stateStore, logger = null }) {
    this.eventBus = eventBus;
    this.stateStore = stateStore;
    this.logger = logger;
    this._errors = [];
    this._globalBound = false;
    this._onWindowError = null;
    this._onRejection = null;
  }

  attachGlobalHandlers() {
    if (this._globalBound || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
      return;
    }
    this._globalBound = true;
    this._onWindowError = (event) => {
      this.handle('window.onerror', event?.error || event?.message || 'Unhandled runtime error');
    };
    this._onRejection = (event) => {
      this.handle('unhandledrejection', event?.reason || 'Unhandled promise rejection');
    };
    window.addEventListener('error', this._onWindowError);
    window.addEventListener('unhandledrejection', this._onRejection);
  }

  detachGlobalHandlers() {
    if (!this._globalBound || typeof window === 'undefined') return;
    if (this._onWindowError) window.removeEventListener('error', this._onWindowError);
    if (this._onRejection) window.removeEventListener('unhandledrejection', this._onRejection);
    this._globalBound = false;
  }

  /**
   * Record and broadcast a structured application error.
   * @param {string} context
   * @param {unknown} err
   * @param {{ code?: string, fatal?: boolean }} [opts]
   */
  handle(context, err, opts = {}) {
    const rawMsg = err instanceof Error ? err.message : String(err ?? 'Unknown error');
    const record = {
      id: `err-${Date.now().toString(36)}-${this._errors.length + 1}`,
      context: sanitizeText(context || 'System', 60),
      code: sanitizeText(opts.code || (err?.name || 'RUNTIME_ERROR'), 48),
      message: sanitizeText(rawMsg, 260),
      fatal: Boolean(opts.fatal),
      timestamp: new Date().toISOString(),
    };

    this._errors = [record, ...this._errors].slice(0, MAX_ERRORS);
    this.logger?.error(record.context, `${record.code}: ${record.message}`);

    this.stateStore.updateSlice('app', {
      lastError: record,
      ...(record.fatal ? { status: 'ERROR' } : {}),
    });

    const currentNotifs = this.stateStore.getSlice('notifications')?.items || [];
    const notif = {
      id: record.id,
      level: 'error',
      title: `${record.context} Error`,
      message: record.message,
      timestamp: record.timestamp,
      read: false,
    };
    this.stateStore.updateSlice('notifications', {
      items: [notif, ...currentNotifs].slice(0, 20),
    });

    this.eventBus.emit(EVENTS.SYSTEM_ERROR, record);
    this.eventBus.emit(EVENTS.NOTIFICATION_ADDED, notif);
    return record;
  }

  getErrors() {
    return this._errors.slice();
  }

  clear() {
    this._errors = [];
    this.stateStore.updateSlice('app', { lastError: null });
  }
}
