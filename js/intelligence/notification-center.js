/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Notification Center (Phase 02 — Milestone 03)
 *
 * Collects genuine system, intelligence, recognition, analysis, performance,
 * storage, warning, and error notifications from actual ARCANIS events.
 * Supports category filtering, read/unread state, deletion, clearing, and
 * persisted notification preferences. Never fabricates alarming alerts.
 */

import {
  DEFAULT_NOTIFICATION_PREFS,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_SEVERITIES,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from './realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'NotificationCenter',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

const VALID_CATEGORIES = new Set(Object.values(NOTIFICATION_CATEGORIES));
const VALID_SEVERITIES = new Set(Object.values(NOTIFICATION_SEVERITIES));

export class NotificationCenter {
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
    /** @type {Array<{ id: string, title: string, description: string, category: string, severity: string, timestamp: string, read: boolean, sourceModule: string }>} */
    this._items = [];
    this._prefs = {
      enabled: DEFAULT_NOTIFICATION_PREFS.enabled,
      maxStored: DEFAULT_NOTIFICATION_PREFS.maxStored,
      enabledCategories: { ...DEFAULT_NOTIFICATION_PREFS.enabledCategories },
    };
    /** @type {Array<() => void>} */
    this._unsubs = [];
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;
    this._loadPreferences();
    this._attachGenuineEventListeners();
    this._syncState();
  }

  /**
   * Create and record a validated notification if notifications and its category are enabled.
   * @param {{
   *   title: string,
   *   description: string,
   *   category?: string,
   *   severity?: string,
   *   sourceModule?: string,
   * }} config
   */
  notify({ title, description, category = NOTIFICATION_CATEGORIES.SYSTEM, severity = NOTIFICATION_SEVERITIES.INFO, sourceModule = 'Core' }) {
    if (!this._prefs.enabled) return null;

    const safeCategory = VALID_CATEGORIES.has(category) ? category : NOTIFICATION_CATEGORIES.SYSTEM;
    if (this._prefs.enabledCategories[safeCategory] === false) {
      return null;
    }

    const safeSeverity = VALID_SEVERITIES.has(severity) ? severity : NOTIFICATION_SEVERITIES.INFO;
    const cleanTitle = sanitizeText(title, 90);
    const cleanDesc = sanitizeText(description, 220);
    if (!cleanTitle) return null;

    this._counter += 1;
    const record = {
      id: `notif-${Date.now()}-${this._counter}`,
      title: cleanTitle,
      description: cleanDesc,
      category: safeCategory,
      severity: safeSeverity,
      timestamp: new Date().toISOString(),
      read: false,
      sourceModule: sanitizeText(sourceModule, 50) || 'Core',
    };

    const maxStored = Math.max(10, Math.min(200, Number(this._prefs.maxStored) || 50));
    this._items = [record, ...this._items].slice(0, maxStored);
    this._syncState();

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_CREATED, record);
    return record;
  }

  /**
   * Mark a single notification as read.
   * @param {string} id
   */
  markAsRead(id) {
    const item = this._items.find((n) => n.id === id);
    if (!item || item.read) return false;
    item.read = true;
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_READ, {
      id,
      unreadCount: this.getUnreadCount(),
    });
    return true;
  }

  /**
   * Mark all notifications as read.
   */
  markAllAsRead() {
    let changed = 0;
    for (const item of this._items) {
      if (!item.read) {
        item.read = true;
        changed += 1;
      }
    }
    if (changed === 0) return 0;
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_READ, {
      all: true,
      markedCount: changed,
      unreadCount: 0,
    });
    return changed;
  }

  /**
   * Delete a single notification by ID.
   * @param {string} id
   */
  deleteNotification(id) {
    const before = this._items.length;
    this._items = this._items.filter((n) => n.id !== id);
    if (this._items.length === before) return false;
    this._syncState();
    return true;
  }

  /**
   * Clear all notifications from the center.
   */
  clearHistory() {
    this._items = [];
    this._syncState();
    return true;
  }

  /**
   * Filter notifications by category and optional unread-only flag.
   * @param {{ category?: string, unreadOnly?: boolean }} [filter]
   */
  getNotifications({ category = 'all', unreadOnly = false } = {}) {
    return this._items.filter((item) => {
      if (category && category !== 'all' && item.category !== category) return false;
      if (unreadOnly && item.read) return false;
      return true;
    });
  }

  getUnreadCount() {
    return this._items.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);
  }

  getPreferences() {
    return {
      ...this._prefs,
      enabledCategories: { ...this._prefs.enabledCategories },
    };
  }

  /**
   * Update and persist notification preferences safely.
   * @param {{ enabled?: boolean, maxStored?: number, enabledCategories?: Record<string, boolean> }} patch
   */
  updatePreferences(patch = {}) {
    if (typeof patch.enabled === 'boolean') {
      this._prefs.enabled = patch.enabled;
    }
    if (typeof patch.maxStored === 'number' && Number.isFinite(patch.maxStored)) {
      this._prefs.maxStored = Math.max(10, Math.min(200, Math.round(patch.maxStored)));
    }
    if (patch.enabledCategories && typeof patch.enabledCategories === 'object') {
      for (const [cat, val] of Object.entries(patch.enabledCategories)) {
        if (VALID_CATEGORIES.has(cat) && typeof val === 'boolean') {
          this._prefs.enabledCategories[cat] = val;
        }
      }
    }

    this._savePreferences();
    this._syncState();
    return this.getPreferences();
  }

  /**
   * Clean up all EventManager subscriptions.
   */
  destroy() {
    for (const unsub of this._unsubs) {
      unsub();
    }
    this._unsubs = [];
    this._initialized = false;
  }

  _attachGenuineEventListeners() {
    const on = (eventName, handler) => {
      this._unsubs.push(this.eventManager.on(eventName, handler));
    };

    on(SYSTEM_EVENTS.APP_READY, ({ version, readiness }) => {
      this.notify({
        title: 'ARCANIS Core Ready',
        description: `System initialized (v${version}) with status ${String(readiness).toUpperCase()}.`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'CoreSystem',
      });
    });

    on(SYSTEM_EVENTS.NETWORK_OFFLINE, () => {
      this.notify({
        title: 'Network Connection Offline',
        description: 'Operating in local-only offline mode. Cached shell and local processing remain available.',
        category: NOTIFICATION_CATEGORIES.WARNING,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'NetworkStatusManager',
      });
    });

    on(SYSTEM_EVENTS.NETWORK_ONLINE, () => {
      this.notify({
        title: 'Network Connection Restored',
        description: 'Browser reports online connectivity.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'NetworkStatusManager',
      });
    });

    on(SYSTEM_EVENTS.PWA_UPDATE_AVAILABLE, () => {
      this.notify({
        title: 'Application Update Available',
        description: 'A newer ARCANIS Service Worker version is ready to apply from the Dashboard.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'PWAService',
      });
    });

    on(SYSTEM_EVENTS.CAMERA_STARTED, ({ facingMode, width, height }) => {
      this.notify({
        title: 'Camera Stream Active',
        description: `Local preview started (${facingMode}, ${width}×${height}). Not recording.`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'CameraManager',
      });
    });

    on(SYSTEM_EVENTS.CAMERA_ERROR, ({ code, message }) => {
      this.notify({
        title: `Camera Error (${code || 'error'})`,
        description: message || 'Unable to access local camera device.',
        category: NOTIFICATION_CATEGORIES.ERROR,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'CameraManager',
      });
    });

    on(SYSTEM_EVENTS.RECOGNITION_COMPLETED, ({ inputType, objectCount, processingDurationMs }) => {
      if (inputType === 'image') {
        this.notify({
          title: 'Image Recognition Completed',
          description: `Detected ${objectCount} supported object(s) in ${processingDurationMs}ms on-device.`,
          category: NOTIFICATION_CATEGORIES.RECOGNITION,
          severity: NOTIFICATION_SEVERITIES.SUCCESS,
          sourceModule: 'VisualRecognitionManager',
        });
      }
    });

    on(SYSTEM_EVENTS.RECOGNITION_STARTED, ({ inputType }) => {
      if (inputType === 'camera') {
        this.notify({
          title: 'Live Camera Recognition Active',
          description: 'On-device MediaPipe object detection loop started over live camera preview.',
          category: NOTIFICATION_CATEGORIES.RECOGNITION,
          severity: NOTIFICATION_SEVERITIES.INFO,
          sourceModule: 'VisualRecognitionManager',
        });
      }
    });

    on(SYSTEM_EVENTS.RECOGNITION_FAILED, ({ inputType, error }) => {
      this.notify({
        title: 'Visual Recognition Error',
        description: `${inputType || 'vision'}: ${error || 'Detection failed.'}`,
        category: NOTIFICATION_CATEGORIES.ERROR,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'VisualRecognitionManager',
      });
    });

    on(SYSTEM_EVENTS.ANALYSIS_COMPLETED, ({ analysisType, durationMs, processingMethod }) => {
      this.notify({
        title: 'Data Analysis Completed',
        description: `Completed ${analysisType} via ${processingMethod} in ${durationMs}ms.`,
        category: NOTIFICATION_CATEGORIES.ANALYSIS,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'DataAnalysisEngine',
      });
    });

    on(SYSTEM_EVENTS.ANALYSIS_FAILED, ({ analysisType, error }) => {
      this.notify({
        title: 'Data Analysis Warning',
        description: `${analysisType || 'analysis'}: ${error || 'Validation or processing failed.'}`,
        category: NOTIFICATION_CATEGORIES.WARNING,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'DataAnalysisEngine',
      });
    });

    on(SYSTEM_EVENTS.INTELLIGENCE_FALLBACK_ACTIVATED, ({ preferredProviderId, selectedProcessor }) => {
      this.notify({
        title: 'Provider Fallback Activated',
        description: `${preferredProviderId} unavailable — routed cleanly to ${selectedProcessor}.`,
        category: NOTIFICATION_CATEGORIES.PERFORMANCE,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'ProcessingPipeline',
      });
    });

    on(SYSTEM_EVENTS.INTELLIGENCE_INITIALIZED, ({ counts }) => {
      this.notify({
        title: 'Intelligence Infrastructure Online',
        description: `${counts?.available ?? 0}/${counts?.registered ?? 0} free-policy providers available locally.`,
        category: NOTIFICATION_CATEGORIES.INTELLIGENCE,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'AIProviderManager',
      });
    });

    on(SYSTEM_EVENTS.STORAGE_DATA_EXPORTED, ({ totalRecords }) => {
      this.notify({
        title: 'Local Backup Exported',
        description: `Exported ${totalRecords} non-sensitive ARCANIS record(s) to JSON.`,
        category: NOTIFICATION_CATEGORIES.STORAGE,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'StorageService',
      });
    });

    on(SYSTEM_EVENTS.STORAGE_DATA_IMPORTED, ({ importedCount }) => {
      this.notify({
        title: 'Local Backup Imported',
        description: `Validated and restored ${importedCount} record(s).`,
        category: NOTIFICATION_CATEGORIES.STORAGE,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'StorageService',
      });
    });

    on(SYSTEM_EVENTS.STORAGE_OPERATION_FAILED, ({ operation, message }) => {
      this.notify({
        title: `Storage Issue (${operation || 'io'})`,
        description: message || 'Local storage operation encountered an error.',
        category: NOTIFICATION_CATEGORIES.STORAGE,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'StorageService',
      });
    });

    on(SYSTEM_EVENTS.SYSTEM_ERROR, ({ context, message }) => {
      this.notify({
        title: `System Error (${context || 'runtime'})`,
        description: message || 'An unexpected runtime error was captured.',
        category: NOTIFICATION_CATEGORIES.ERROR,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'SystemManager',
      });
    });
  }

  _loadPreferences() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.NOTIFICATION_PREFS, null);
    if (!saved || typeof saved !== 'object') return;
    if (typeof saved.enabled === 'boolean') this._prefs.enabled = saved.enabled;
    if (typeof saved.maxStored === 'number' && Number.isFinite(saved.maxStored)) {
      this._prefs.maxStored = Math.max(10, Math.min(200, Math.round(saved.maxStored)));
    }
    if (saved.enabledCategories && typeof saved.enabledCategories === 'object') {
      for (const [k, v] of Object.entries(saved.enabledCategories)) {
        if (VALID_CATEGORIES.has(k) && typeof v === 'boolean') {
          this._prefs.enabledCategories[k] = v;
        }
      }
    }
  }

  _savePreferences() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.NOTIFICATION_PREFS, this._prefs);
    } catch {
      // Graceful fallback
    }
  }

  _syncState() {
    const current = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      ...current,
      notifications: {
        items: this._items.slice(),
        unreadCount: this.getUnreadCount(),
        preferences: this.getPreferences(),
      },
    });
  }
}
