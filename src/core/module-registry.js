/**
 * ARCANIS — Centralized Module Registry (Phase 01 — Milestone 01)
 *
 * Tracks every ARCANIS module across the 7-phase roadmap using the exact
 * 6 official lifecycle states:
 *   Available | Not Initialized | Initializing | Ready | Unavailable | Error
 *
 * Never reports future unbuilt modules as Ready merely because contracts exist.
 */

import { EVENTS, MODULE_STATUS } from '../utils/constants.js';

const VALID_STATES = new Set(Object.values(MODULE_STATUS));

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

  register(descriptor) {
    if (!descriptor || !descriptor.id || !descriptor.name) {
      throw new TypeError('[ARCANIS ModuleRegistry] Module descriptor requires id and name.');
    }

    const rawStatus = descriptor.status || MODULE_STATUS.NOT_INITIALIZED;
    const status = VALID_STATES.has(rawStatus) ? rawStatus : MODULE_STATUS.NOT_INITIALIZED;

    const entry = {
      id: descriptor.id,
      name: descriptor.name,
      domain: descriptor.domain || 'core',
      phase: descriptor.phase || 'Phase 01',
      milestone: descriptor.milestone || 'P01-M01',
      status,
      implemented: Boolean(descriptor.implemented),
      description: descriptor.description || '',
      dependencies: Array.isArray(descriptor.dependencies) ? [...descriptor.dependencies] : [],
      note: descriptor.note || '',
      updatedAt: new Date().toISOString(),
    };

    this._modules.set(entry.id, entry);
    this._sync();
    this.eventBus.emit(EVENTS.MODULE_REGISTERED, { ...entry });
    return { ...entry };
  }

  setStatus(id, nextStatus, note = '') {
    const mod = this._modules.get(id);
    if (!mod) return null;
    if (!VALID_STATES.has(nextStatus)) {
      throw new TypeError(`[ARCANIS ModuleRegistry] Invalid module status "${nextStatus}".`);
    }
    const previous = mod.status;
    mod.status = nextStatus;
    if (note !== undefined) mod.note = String(note);
    mod.updatedAt = new Date().toISOString();
    this._sync();
    this.eventBus.emit(EVENTS.MODULE_STATUS_CHANGED, {
      id: mod.id,
      previous,
      current: nextStatus,
      note: mod.note,
    });
    return { ...mod };
  }

  get(id) {
    const mod = this._modules.get(id);
    return mod ? { ...mod } : null;
  }

  list({ phase = 'all', status = 'all' } = {}) {
    return Array.from(this._modules.values())
      .filter((m) => {
        if (phase !== 'all' && m.phase !== phase) return false;
        if (status !== 'all' && m.status !== status) return false;
        return true;
      })
      .map((m) => ({ ...m }));
  }

  getSummary() {
    const counts = {
      total: this._modules.size,
      ready: 0,
      available: 0,
      initializing: 0,
      notInitialized: 0,
      unavailable: 0,
      error: 0,
    };
    for (const m of this._modules.values()) {
      if (m.status === MODULE_STATUS.READY) counts.ready += 1;
      else if (m.status === MODULE_STATUS.AVAILABLE) counts.available += 1;
      else if (m.status === MODULE_STATUS.INITIALIZING) counts.initializing += 1;
      else if (m.status === MODULE_STATUS.UNAVAILABLE) counts.unavailable += 1;
      else if (m.status === MODULE_STATUS.ERROR) counts.error += 1;
      else counts.notInitialized += 1;
    }
    return counts;
  }

  _sync() {
    this.stateStore.updateSlice('modules', {
      summary: this.getSummary(),
      list: this.list(),
    });
  }
}
