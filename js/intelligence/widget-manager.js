/**
 * ARCANIS — The Arcane Vision Engine
 * Information Widget Manager (Phase 02 — Milestone 03)
 *
 * Manages adding, removing, enabling/disabling, reordering, configuring
 * visibility, saving, and restoring default dashboard layouts for the
 * 8 official ARCANIS Intelligence Dashboard widgets.
 */

import {
  STORAGE_KEYS,
  SYSTEM_EVENTS,
  WIDGET_CATALOG,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'InformationWidgetManager',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

const CATALOG_MAP = new Map(WIDGET_CATALOG.map((w) => [w.id, w]));

export function createDefaultWidgetLayout() {
  return WIDGET_CATALOG.map((item, idx) => ({
    id: item.id,
    enabled: item.defaultEnabled,
    visible: item.defaultVisible,
    collapsed: false,
    order: idx,
  }));
}

/**
 * Validate persisted widget layout safely against the official catalog.
 * Unknown or corrupted entries are ignored; layout order is preserved cleanly.
 * @param {unknown} raw
 */
export function validateWidgetLayout(raw) {
  if (!Array.isArray(raw)) {
    return createDefaultWidgetLayout();
  }

  const seen = new Set();
  const cleaned = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const id = typeof entry.id === 'string' ? entry.id : '';
    if (!CATALOG_MAP.has(id) || seen.has(id)) continue;
    seen.add(id);

    cleaned.push({
      id,
      enabled: typeof entry.enabled === 'boolean' ? entry.enabled : true,
      visible: typeof entry.visible === 'boolean' ? entry.visible : true,
      collapsed: typeof entry.collapsed === 'boolean' ? entry.collapsed : false,
      order: cleaned.length,
    });
  }

  if (cleaned.length === 0) {
    return createDefaultWidgetLayout();
  }

  return cleaned;
}

export class InformationWidgetManager {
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

    /** @type {Array<{ id: string, enabled: boolean, visible: boolean, collapsed: boolean, order: number }>} */
    this._layout = createDefaultWidgetLayout();
  }

  init() {
    this.loadLayout();
    return this.getLayout();
  }

  /**
   * Return the full official catalog with current layout metadata merged.
   */
  getCatalog() {
    const activeMap = new Map(this._layout.map((item) => [item.id, item]));
    return WIDGET_CATALOG.map((meta) => {
      const current = activeMap.get(meta.id);
      return {
        ...meta,
        added: Boolean(current),
        enabled: current ? current.enabled : false,
        visible: current ? current.visible : false,
        collapsed: current ? current.collapsed : false,
        order: current ? current.order : -1,
      };
    });
  }

  /**
   * Return the current ordered widget layout entries enriched with catalog metadata.
   */
  getLayout() {
    return this._layout.map((entry, idx) => ({
      ...CATALOG_MAP.get(entry.id),
      ...entry,
      order: idx,
    }));
  }

  /**
   * Return only widgets currently added, enabled, and visible.
   */
  getVisibleWidgets() {
    return this.getLayout().filter((w) => w.enabled && w.visible);
  }

  /**
   * Add a supported widget from the catalog into the dashboard layout.
   * @param {string} widgetId
   */
  addWidget(widgetId) {
    const meta = CATALOG_MAP.get(widgetId);
    if (!meta) return { ok: false, error: `Unsupported widget: "${widgetId}"` };

    const existing = this._layout.find((w) => w.id === widgetId);
    if (existing) {
      existing.enabled = true;
      existing.visible = true;
    } else {
      this._layout.push({
        id: widgetId,
        enabled: true,
        visible: true,
        collapsed: false,
        order: this._layout.length,
      });
    }

    this._reindex();
    this.saveLayout();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_WIDGET_ADDED, {
      widgetId,
      title: meta.title,
      totalWidgets: this._layout.length,
    });
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'widget-added',
      widgetId,
    });
    return { ok: true, widget: this._layout.find((w) => w.id === widgetId) };
  }

  /**
   * Remove a widget from the active dashboard layout.
   * @param {string} widgetId
   */
  removeWidget(widgetId) {
    const idx = this._layout.findIndex((w) => w.id === widgetId);
    if (idx === -1) return { ok: false, error: `Widget "${widgetId}" is not in the layout.` };

    const meta = CATALOG_MAP.get(widgetId);
    this._layout.splice(idx, 1);
    this._reindex();
    this.saveLayout();

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_WIDGET_REMOVED, {
      widgetId,
      title: meta?.title || widgetId,
      totalWidgets: this._layout.length,
    });
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'widget-removed',
      widgetId,
    });
    return { ok: true };
  }

  /**
   * Enable or disable a widget in place.
   * @param {string} widgetId
   * @param {boolean} enabled
   */
  setWidgetEnabled(widgetId, enabled) {
    const target = this._layout.find((w) => w.id === widgetId);
    if (!target) return false;
    target.enabled = Boolean(enabled);
    this.saveLayout();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'widget-toggled',
      widgetId,
      enabled: target.enabled,
    });
    return true;
  }

  /**
   * Show or hide a widget without removing it from the layout.
   * @param {string} widgetId
   * @param {boolean} visible
   */
  setWidgetVisible(widgetId, visible) {
    const target = this._layout.find((w) => w.id === widgetId);
    if (!target) return false;
    target.visible = Boolean(visible);
    this.saveLayout();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'widget-visibility',
      widgetId,
      visible: target.visible,
    });
    return true;
  }

  /**
   * Persist panel expand/collapse state for a widget.
   * @param {string} widgetId
   * @param {boolean} collapsed
   */
  setWidgetCollapsed(widgetId, collapsed) {
    const target = this._layout.find((w) => w.id === widgetId);
    if (!target) return false;
    target.collapsed = Boolean(collapsed);
    this.saveLayout();
    return true;
  }

  /**
   * Reorder a widget up/down or to a specific target index.
   * @param {string} widgetId
   * @param {'up' | 'down' | number} target
   */
  reorderWidget(widgetId, target) {
    const currentIndex = this._layout.findIndex((w) => w.id === widgetId);
    if (currentIndex === -1) return false;

    let nextIndex = currentIndex;
    if (target === 'up') nextIndex = currentIndex - 1;
    else if (target === 'down') nextIndex = currentIndex + 1;
    else if (typeof target === 'number' && Number.isInteger(target)) nextIndex = target;

    nextIndex = Math.max(0, Math.min(this._layout.length - 1, nextIndex));
    if (nextIndex === currentIndex) return false;

    const [moved] = this._layout.splice(currentIndex, 1);
    this._layout.splice(nextIndex, 0, moved);
    this._reindex();
    this.saveLayout();

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'widget-reordered',
      widgetId,
      order: nextIndex,
    });
    return true;
  }

  /**
   * Persist the current dashboard layout to LocalStorage and synchronize StateManager.
   */
  saveLayout() {
    this._syncState();
    if (!this.storageService) return false;
    try {
      this.storageService.setLocal(STORAGE_KEYS.DASHBOARD_LAYOUT, {
        schemaVersion: 1,
        savedAt: new Date().toISOString(),
        widgets: this._layout,
      });
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Load persisted layout safely, falling back to default layout if missing or invalid.
   */
  loadLayout() {
    if (this.storageService) {
      const saved = this.storageService.getLocal(STORAGE_KEYS.DASHBOARD_LAYOUT, null);
      if (saved && Array.isArray(saved.widgets)) {
        this._layout = validateWidgetLayout(saved.widgets);
      } else {
        this._layout = createDefaultWidgetLayout();
      }
    } else {
      this._layout = createDefaultWidgetLayout();
    }
    this._reindex();
    this._syncState();
    return this.getLayout();
  }

  /**
   * Restore all 8 official widgets in their default order and visibility.
   */
  restoreDefaultLayout() {
    this._layout = createDefaultWidgetLayout();
    this.saveLayout();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason: 'layout-restored',
    });
    return this.getLayout();
  }

  _reindex() {
    this._layout.forEach((item, idx) => {
      item.order = idx;
    });
  }

  _syncState() {
    const current = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      ...current,
      widgets: this.getLayout(),
    });
  }
}
