/**
 * ARCANIS — The Arcane Vision Engine
 * Information Timeline Manager (Phase 02 — Milestone 03)
 *
 * Records chronological system, vision, analysis, intelligence, and storage
 * events in IndexedDB (`information_timeline`), supports filtering by module
 * and category, inspecting details, and clearing history. Strictly avoids
 * storing raw camera frames or sensitive personal information.
 */

import {
  DEFAULT_TIMELINE_PREFS,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from './realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'InformationTimeline',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

export class InformationTimeline {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;

    this._initialized = false;
    this._counter = 0;
    /** @type {Array<{ id: string, timestamp: string, module: string, category: string, eventName: string, title: string, summary: string, details: Record<string, unknown> }>} */
    this._entries = [];
    this._prefs = { ...DEFAULT_TIMELINE_PREFS };
    /** @type {Array<() => void>} */
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;
    this._loadPreferences();
    await this.loadFromStorage();
    this._attachListeners();
    this._syncState();
  }

  /**
   * Load persisted timeline records from IndexedDB (`information_timeline`).
   */
  async loadFromStorage() {
    if (!this.storageService) return this._entries;
    try {
      const records = await this.storageService.getAllRecords(STORAGE_STORES.INFORMATION_TIMELINE);
      if (Array.isArray(records)) {
        records.sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')));
        this._entries = records.slice(0, this._prefs.maxEntries);
      }
    } catch {
      // Non-fatal in restricted storage environments
    }
    this._syncState();
    return this._entries;
  }

  /**
   * Record a validated, non-sensitive event into the chronological Information Timeline.
   * @param {{
   *   module: string,
   *   category: string,
   *   eventName: string,
   *   title: string,
   *   summary: string,
   *   details?: Record<string, unknown>,
   * }} input
   */
  async recordEvent({ module, category, eventName, title, summary, details = {} }) {
    if (!this._prefs.enabled) return null;

    this._counter += 1;
    const safeDetails = {};
    if (details && typeof details === 'object' && !Array.isArray(details)) {
      for (const [k, v] of Object.entries(details).slice(0, 12)) {
        if (k === 'imageData' || k === 'frame' || k === 'stream' || k === 'apiKey' || k === 'secret') {
          continue;
        }
        if (typeof v === 'string') safeDetails[k] = sanitizeText(v, 140);
        else if (typeof v === 'number' && Number.isFinite(v)) safeDetails[k] = v;
        else if (typeof v === 'boolean') safeDetails[k] = v;
      }
    }

    const entry = {
      id: `tl-${Date.now()}-${this._counter}`,
      timestamp: new Date().toISOString(),
      module: sanitizeText(module || 'Core', 48),
      category: sanitizeText(category || 'System', 36),
      eventName: sanitizeText(eventName || 'system:event', 64),
      title: sanitizeText(title || 'System Event', 90),
      summary: sanitizeText(summary || '', 200),
      details: safeDetails,
    };

    this._entries = [entry, ...this._entries].slice(0, this._prefs.maxEntries);
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_TIMELINE_UPDATED, {
      action: 'recorded',
      entry,
      total: this._entries.length,
    });

    if (this.storageService && this.stateManager.getSlice('storage')?.initialized) {
      const privacy = this.stateManager.getSlice('settings')?.privacy;
      if (!privacy || privacy.recordActivityHistory !== false) {
        try {
          await this.storageService.putRecord(STORAGE_STORES.INFORMATION_TIMELINE, entry);
          await this.storageService.enforceRetention(
            STORAGE_STORES.INFORMATION_TIMELINE,
            this._prefs.maxEntries
          );
        } catch {
          // Graceful storage fallback
        }
      }
    }

    return entry;
  }

  /**
   * Filter timeline entries by module, category, and/or search keyword.
   * @param {{ module?: string, category?: string, search?: string }} [filters]
   */
  getEntries({ module = 'all', category = 'all', search = '' } = {}) {
    const q = sanitizeText(search, 80).toLowerCase();
    return this._entries.filter((entry) => {
      if (module && module !== 'all' && entry.module !== module) return false;
      if (category && category !== 'all' && entry.category !== category) return false;
      if (q) {
        const hay = `${entry.title} ${entry.summary} ${entry.module} ${entry.category} ${entry.eventName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getEventById(id) {
    return this._entries.find((e) => e.id === id) || null;
  }

  getAvailableModules() {
    return Array.from(new Set(this._entries.map((e) => e.module))).sort();
  }

  getAvailableCategories() {
    return Array.from(new Set(this._entries.map((e) => e.category))).sort();
  }

  async clearHistory() {
    this._entries = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.INFORMATION_TIMELINE);
      } catch {
        // Ignore if unavailable
      }
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_TIMELINE_UPDATED, {
      action: 'cleared',
      total: 0,
    });
    return true;
  }

  updatePreferences(patch = {}) {
    if (typeof patch.enabled === 'boolean') this._prefs.enabled = patch.enabled;
    if (typeof patch.maxEntries === 'number' && Number.isFinite(patch.maxEntries)) {
      this._prefs.maxEntries = Math.max(20, Math.min(250, Math.round(patch.maxEntries)));
    }
    if (this.storageService) {
      try {
        this.storageService.setLocal(STORAGE_KEYS.TIMELINE_PREFS, this._prefs);
      } catch {
        // Graceful fallback
      }
    }
    this._syncState();
    return { ...this._prefs };
  }

  destroy() {
    for (const unsub of this._unsubs) {
      unsub();
    }
    this._unsubs = [];
    this._initialized = false;
  }

  _attachListeners() {
    const on = (eventName, handler) => {
      this._unsubs.push(this.eventManager.on(eventName, handler));
    };

    on(SYSTEM_EVENTS.INTELLIGENCE_DATA_UPDATED, ({ event }) => {
      if (!event) return;
      // Avoid flooding timeline on continuous live camera detection frames; record key transitions & image runs
      if (
        event.eventName === SYSTEM_EVENTS.RECOGNITION_COMPLETED &&
        event.metadata?.inputType === 'camera'
      ) {
        return;
      }

      void this.recordEvent({
        module: event.sourceModule,
        category: event.category,
        eventName: event.eventName,
        title: this._formatEventTitle(event.eventName),
        summary: this._formatEventSummary(event),
        details: event.metadata,
      });
    });

    on(SYSTEM_EVENTS.INTELLIGENCE_WIDGET_ADDED, ({ widgetId, title }) => {
      void this.recordEvent({
        module: 'Dashboard',
        category: 'Intelligence',
        eventName: SYSTEM_EVENTS.INTELLIGENCE_WIDGET_ADDED,
        title: 'Widget Added',
        summary: `Added "${title || widgetId}" widget to Intelligence Dashboard.`,
        details: { widgetId },
      });
    });

    on(SYSTEM_EVENTS.INTELLIGENCE_WIDGET_REMOVED, ({ widgetId, title }) => {
      void this.recordEvent({
        module: 'Dashboard',
        category: 'Intelligence',
        eventName: SYSTEM_EVENTS.INTELLIGENCE_WIDGET_REMOVED,
        title: 'Widget Removed',
        summary: `Removed "${title || widgetId}" widget from Intelligence Dashboard.`,
        details: { widgetId },
      });
    });

    on(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, ({ scope, stores }) => {
      if (scope === 'full' || (Array.isArray(stores) && stores.includes(STORAGE_STORES.INFORMATION_TIMELINE))) {
        this._entries = [];
        this._syncState();
        this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_TIMELINE_UPDATED, {
          action: 'cleared',
          total: 0,
        });
      }
    });
  }

  _formatEventTitle(eventName) {
    return String(eventName)
      .split(/[:\-_]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }

  _formatEventSummary(event) {
    const m = event.metadata || {};
    if (event.eventName === SYSTEM_EVENTS.CAMERA_STARTED) {
      return `Camera active (${m.facingMode || 'unknown'}, ${m.width || 0}×${m.height || 0}).`;
    }
    if (event.eventName === SYSTEM_EVENTS.RECOGNITION_COMPLETED) {
      return `Recognized ${m.objectCount ?? 0} object(s) from ${m.inputType || 'input'} in ${m.processingDurationMs ?? 0}ms.`;
    }
    if (event.eventName === SYSTEM_EVENTS.ANALYSIS_COMPLETED) {
      return `Completed ${m.analysisType || 'analysis'} (${m.durationMs ?? 0}ms, ${m.processingMethod || 'local'}).`;
    }
    if (event.eventName === SYSTEM_EVENTS.INTELLIGENCE_FALLBACK_ACTIVATED) {
      return `Fallback routed from ${m.preferredProviderId || 'preferred'} to ${m.selectedProcessor || 'local'}.`;
    }
    if (m.summary) return String(m.summary);
    if (m.message) return String(m.message);
    if (m.error) return String(m.error);
    return `Event "${event.eventName}" recorded from ${event.sourceModule}.`;
  }

  _loadPreferences() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.TIMELINE_PREFS, null);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.enabled === 'boolean') this._prefs.enabled = saved.enabled;
    if (typeof saved.maxEntries === 'number' && Number.isFinite(saved.maxEntries)) {
      this._prefs.maxEntries = Math.max(20, Math.min(250, Math.round(saved.maxEntries)));
    }
  }

  _syncState() {
    const current = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      ...current,
      timeline: {
        entries: this._entries.slice(),
        preferences: { ...this._prefs },
      },
    });
  }
}
