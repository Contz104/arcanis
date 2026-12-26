/**
 * ARCANIS — Centralized Module Registry
 * Phase 01 — Milestone 01
 *
 * Tracks every domain subsystem across the 7-phase roadmap with honest
 * implementation status so unbuilt features are never presented as active.
 */

import { EVENTS, MODULE_STATUS } from '../utils/constants.js';

export class ModuleRegistry {
  /**
   * @param {{ stateStore: import('./state-store.js').StateStore, eventBus: import('./event-bus.js').EventBus }} deps
   */
  constructor({ stateStore, eventBus }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    /** @type {Map<string, object>} */
    this._modules = new Map();
  }

  /**
   * Register a domain module contract or active core module.
   * @param {{
   *   id: string,
   *   name: string,
   *   domain: string,
   *   phase: string,
   *   milestone: string,
   *   status: string,
   *   description: string,
   *   dependencies?: string[],
   * }} descriptor
   */
  register(descriptor) {
    if (!descriptor || !descriptor.id || !descriptor.name) {
      throw new TypeError('[ARCANIS ModuleRegistry] Module descriptor requires id and name.');
    }

    const entry = Object.freeze({
      id: descriptor.id,
      name: descriptor.name,
      domain: descriptor.domain || 'core',
      phase: descriptor.phase || 'Phase 01',
      milestone: descriptor.milestone || 'P01-M01',
      status: descriptor.status || MODULE_STATUS.NOT_IMPLEMENTED,
      description: descriptor.description || '',
      dependencies: Object.freeze(Array.isArray(descriptor.dependencies) ? [...descriptor.dependencies] : []),
    });

    this._modules.set(entry.id, entry);
    this._sync();
    this.eventBus.emit(EVENTS.MODULE_REGISTERED, entry);
    return entry;
  }

  get(id) {
    return this._modules.get(id) || null;
  }

  list({ phase = 'all', status = 'all' } = {}) {
    return Array.from(this._modules.values()).filter((m) => {
      if (phase !== 'all' && m.phase !== phase) return false;
      if (status !== 'all' && m.status !== status) return false;
      return true;
    });
  }

  getSummary() {
    let implemented = 0;
    let notImplemented = 0;
    let blocked = 0;
    for (const m of this._modules.values()) {
      if (m.status === MODULE_STATUS.IMPLEMENTED) implemented += 1;
      else if (m.status === MODULE_STATUS.BLOCKED) blocked += 1;
      else notImplemented += 1;
    }
    return {
      total: this._modules.size,
      implemented,
      notImplemented,
      blocked,
    };
  }

  _sync() {
    this.stateStore.updateSlice('modules', {
      summary: this.getSummary(),
      list: Array.from(this._modules.values()),
    });
  }
}
