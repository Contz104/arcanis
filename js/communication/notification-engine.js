/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Notification Engine (Phase 04 — Milestone 04)
 *
 * Replaces duplicate notification logic by serving as the unified notification
 * backbone across Phase 01–04 (System, Agent, Remote Communication, Information
 * Sharing, Vision & Perception, Mission, and Intelligence).
 *
 * Capabilities:
 * - Create, Receive, Display, Update, Mark Read/Unread, Dismiss, Delete, Clear All
 * - Strict payload validation & text sanitization (never executes notification text)
 * - Priority levels (LOW, NORMAL, HIGH, CRITICAL) with honest severity mapping
 * - Duplicate suppression & notification grouping
 * - Expiration timestamps with automatic expiry cleanup
 * - Persistent local storage via IndexedDB (notifications store) & LocalStorage prefs
 * - In-app toast dispatch (respecting DND, visibility, duration, position, reduced motion)
 * - Explicit-consent Browser & Service Worker notification integration
 * - Registered logical 'notification-engine' agent on AgentCommunicationProtocol
 */

import {
  AGENT_STATES,
  DEFAULT_NOTIFICATION_PREFS,
  MESSAGE_TYPES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_PRIORITIES,
  NOTIFICATION_SEVERITIES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { BrowserNotificationAdapter } from './browser-notification-adapter.js';

export const MODULE_META = Object.freeze({
  name: 'NotificationEngine',
  milestone: 'Phase 04 — Milestone 04',
  implemented: true,
});

const VALID_CATEGORIES = new Set(Object.values(NOTIFICATION_CATEGORIES));
const VALID_PRIORITIES = new Set(Object.values(NOTIFICATION_PRIORITIES));
const VALID_SEVERITIES = new Set(Object.values(NOTIFICATION_SEVERITIES));
const VALID_TOAST_POSITIONS = new Set(['top-right', 'top-center', 'bottom-right', 'bottom-center']);

const PRIORITY_RANK = Object.freeze({
  LOW: 0,
  NORMAL: 1,
  HIGH: 2,
  CRITICAL: 3,
});

/**
 * Map legacy Phase 02 sub-categories into the 6 official Phase 04 Notification Center groups.
 */
export function resolveNotificationGroup(category) {
  switch (category) {
    case NOTIFICATION_CATEGORIES.AGENT:
      return NOTIFICATION_CATEGORIES.AGENT;
    case NOTIFICATION_CATEGORIES.REMOTE:
      return NOTIFICATION_CATEGORIES.REMOTE;
    case NOTIFICATION_CATEGORIES.SHARING:
      return NOTIFICATION_CATEGORIES.SHARING;
    case NOTIFICATION_CATEGORIES.VISION:
    case NOTIFICATION_CATEGORIES.RECOGNITION:
      return NOTIFICATION_CATEGORIES.VISION;
    case NOTIFICATION_CATEGORIES.MISSION:
      return NOTIFICATION_CATEGORIES.MISSION;
    default:
      return NOTIFICATION_CATEGORIES.SYSTEM;
  }
}

function severityToDefaultPriority(severity) {
  if (severity === NOTIFICATION_SEVERITIES.ERROR) return NOTIFICATION_PRIORITIES.HIGH;
  if (severity === NOTIFICATION_SEVERITIES.WARNING) return NOTIFICATION_PRIORITIES.NORMAL;
  return NOTIFICATION_PRIORITIES.NORMAL;
}

function priorityToToastVariant(priority, severity) {
  if (priority === NOTIFICATION_PRIORITIES.CRITICAL || severity === NOTIFICATION_SEVERITIES.ERROR) return 'error';
  if (priority === NOTIFICATION_PRIORITIES.HIGH || severity === NOTIFICATION_SEVERITIES.WARNING) return 'warn';
  if (severity === NOTIFICATION_SEVERITIES.SUCCESS) return 'cyan';
  return 'default';
}

function safeIsoTimestamp(value, fallbackIso = null) {
  if (!value) return fallbackIso;
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) return fallbackIso;
  return new Date(parsed).toISOString();
}

export class NotificationEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('./communication-protocol.js').AgentCommunicationProtocol | null,
   *   onNotificationClick?: (payload: { notificationId?: string, category?: string }) => void,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    storageService = null,
    communicationProtocol = null,
    onNotificationClick = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;

    this.browserAdapter = new BrowserNotificationAdapter({
      eventManager,
      onNotificationClick,
    });

    this._initialized = false;
    this._counter = 0;
    this._items = [];
    this._prefs = this._cloneDefaultPrefs();
    this._unsubs = [];
    this._expiryTimer = null;
    this._lastError = null;
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadPreferences();
    this.browserAdapter.init();
    await this._loadPersistedNotifications();
    this.purgeExpired();
    this._attachGenuineEventListeners();
    this._startExpirySweep();
    this._syncState();
  }

  /**
   * Attach to Milestone 01 AgentCommunicationProtocol once it is initialized.
   * @param {import('./communication-protocol.js').AgentCommunicationProtocol} protocol
   */
  attachCommunicationProtocol(protocol) {
    if (!protocol) return;
    this.communicationProtocol = protocol;
    if (protocol.registry?.getAgent('notification-engine')) return;

    protocol.registerAgent(
      {
        id: 'notification-engine',
        name: 'Notification Engine Agent',
        type: 'notification',
        description: 'Centralized system notification engine with priority filtering, persistence, and explicit browser integration.',
        capabilities: ['create-notification', 'priority-alerts', 'dnd', 'browser-notifications'],
        status: AGENT_STATES.ONLINE,
        statusNote: `${this.getUnreadCount()} unread`,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        if (msg.type === MESSAGE_TYPES.NOTIFICATION && msg.payload && typeof msg.payload === 'object') {
          const created = this.createNotification({
            title: msg.payload.title || 'Agent Notification',
            message: msg.payload.message || msg.payload.description || 'Message received via Agent Bus.',
            category: msg.payload.category || NOTIFICATION_CATEGORIES.AGENT,
            priority: msg.payload.priority || msg.priority || NOTIFICATION_PRIORITIES.NORMAL,
            sourceModule: msg.senderId || 'AgentBus',
            relatedRecordId: msg.id,
          });
          ack(created ? 'Notification recorded' : 'Notification filtered by preferences');
          return created;
        }

        const snapshot = {
          total: this._items.length,
          unreadCount: this.getUnreadCount(),
          criticalUnreadCount: this.getCriticalUnreadCount(),
          dndEnabled: this._prefs.dndEnabled,
        };
        ack('Notification Engine status returned');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'notification-engine') {
          protocol.sendMessage({
            senderId: 'notification-engine',
            receiverId: msg.senderId,
            type: MESSAGE_TYPES.DATA_RESPONSE,
            priority: msg.priority,
            payload: { inReplyTo: msg.id, snapshot },
          });
        }
        return snapshot;
      }
    );
  }

  /**
   * Validate a raw notification payload strictly before displaying or storing.
   * @param {Record<string, unknown>} raw
   */
  validateNotificationPayload(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { valid: false, error: 'Notification payload must be an object.' };
    }

    const title = sanitizeText(raw.title, 100);
    const message = sanitizeText(raw.message ?? raw.description ?? '', 260);
    if (!title) {
      return { valid: false, error: 'Notification title is required.' };
    }

    // Reject script injection markers cleanly
    const combined = `${String(raw.title || '')} ${String(raw.message ?? raw.description ?? '')}`;
    if (/<script\b|javascript:/i.test(combined)) {
      return { valid: false, error: 'Executable script markers are rejected in notifications.' };
    }

    const category = VALID_CATEGORIES.has(raw.category)
      ? raw.category
      : NOTIFICATION_CATEGORIES.SYSTEM;

    const severity = VALID_SEVERITIES.has(raw.severity)
      ? raw.severity
      : NOTIFICATION_SEVERITIES.INFO;

    const priority = VALID_PRIORITIES.has(raw.priority)
      ? raw.priority
      : severityToDefaultPriority(severity);

    const nowIso = new Date().toISOString();
    const createdAt = safeIsoTimestamp(raw.timestamp || raw.createdAt, nowIso);

    let expiresAt = null;
    if (raw.expiresAt !== undefined && raw.expiresAt !== null) {
      expiresAt = safeIsoTimestamp(raw.expiresAt, null);
      if (!expiresAt) {
        return { valid: false, error: 'Invalid expiration timestamp.' };
      }
    } else if (typeof raw.ttlMs === 'number' && Number.isFinite(raw.ttlMs) && raw.ttlMs > 0) {
      expiresAt = new Date(Date.now() + raw.ttlMs).toISOString();
    } else if (this._prefs.defaultExpiryHours > 0) {
      expiresAt = new Date(Date.now() + this._prefs.defaultExpiryHours * 3600 * 1000).toISOString();
    }

    const sourceModule = sanitizeText(raw.sourceModule || 'CoreSystem', 56) || 'CoreSystem';
    const relatedRecordId = raw.relatedRecordId ? sanitizeText(raw.relatedRecordId, 64) : null;
    const groupKey = raw.groupKey
      ? sanitizeText(raw.groupKey, 80)
      : `${category}|${sourceModule}|${title.toLowerCase()}`;

    return {
      valid: true,
      normalized: {
        title,
        message,
        description: message, // backward compatibility with Phase 02 callers
        category,
        group: resolveNotificationGroup(category),
        priority,
        severity,
        sourceModule,
        timestamp: createdAt,
        createdAt,
        updatedAt: createdAt,
        expiresAt,
        relatedRecordId,
        groupKey,
        isSensitive: Boolean(raw.isSensitive),
      },
    };
  }

  /**
   * Create, validate, deduplicate/group, persist, and optionally display a notification.
   * @param {Record<string, unknown>} config
   */
  createNotification(config) {
    if (!this._prefs.enabled) return null;

    const checked = this.validateNotificationPayload(config);
    if (!checked.valid) {
      this._lastError = checked.error;
      return null;
    }

    const n = checked.normalized;
    const group = n.group;

    // Respect category preferences (check both exact category and mapped Phase 04 group)
    if (this._prefs.enabledCategories[n.category] === false || this._prefs.enabledCategories[group] === false) {
      return null;
    }

    // Respect minimum priority filter (CRITICAL is never silently dropped unless notifications globally off)
    const minRank = PRIORITY_RANK[this._prefs.minPriority] ?? 0;
    const itemRank = PRIORITY_RANK[n.priority] ?? 1;
    if (itemRank < minRank && n.priority !== NOTIFICATION_PRIORITIES.CRITICAL) {
      return null;
    }

    // Duplicate prevention & grouping within configured window
    const nowMs = Date.now();
    const dedupeWindow = Math.max(0, Number(this._prefs.dedupeWindowMs) || 4000);
    const duplicate = this._items.find((existing) => {
      if (existing.dismissed) return false;
      if (existing.groupKey !== n.groupKey) return false;
      const existingMs = Date.parse(existing.updatedAt || existing.timestamp);
      return Number.isFinite(existingMs) && nowMs - existingMs <= dedupeWindow && existing.message === n.message;
    });

    if (duplicate) {
      duplicate.occurrences = (duplicate.occurrences || 1) + 1;
      duplicate.updatedAt = new Date().toISOString();
      duplicate.read = false;
      void this._persistNotification(duplicate);
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_UPDATED, duplicate);
      return duplicate;
    }

    this._counter += 1;
    const record = {
      id: `notif-${nowMs}-${this._counter}`,
      title: n.title,
      message: n.message,
      description: n.message,
      category: n.category,
      group: n.group,
      priority: n.priority,
      severity: n.severity,
      sourceModule: n.sourceModule,
      timestamp: n.createdAt,
      createdAt: n.createdAt,
      updatedAt: n.updatedAt,
      expiresAt: n.expiresAt,
      relatedRecordId: n.relatedRecordId,
      groupKey: n.groupKey,
      isSensitive: n.isSensitive,
      read: false,
      dismissed: false,
      occurrences: 1,
    };

    const maxStored = Math.max(10, Math.min(300, Number(this._prefs.maxStored) || 100));
    this._items = [record, ...this._items].slice(0, maxStored);

    void this._persistNotification(record);
    this._syncState();

    // Emit both legacy Phase 02 event & new Phase 04 event
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_CREATED, record);
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_CREATED, record);

    // Display in-app toast + sound + optional browser notification unless Do Not Disturb suppresses it
    const suppressInterrupt = this._prefs.dndEnabled && record.priority !== NOTIFICATION_PRIORITIES.CRITICAL;
    if (!suppressInterrupt) {
      if (this._prefs.toastVisible && !config.silentToast) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `[${record.category}] ${record.title}`,
          variant: priorityToToastVariant(record.priority, record.severity),
          priority: record.priority,
          durationMs: this._prefs.toastDurationMs,
          position: this._prefs.toastPosition,
          reducedMotion: Boolean(this._prefs.reducedMotion || !this._prefs.animationsEnabled),
        });
      }
      if (this._prefs.soundEnabled) {
        this._playSubtleTone(record.priority);
      }
      if (this._prefs.browserNotificationsEnabled) {
        void this.browserAdapter.dispatch(record);
      }
    }

    return record;
  }

  /**
   * Backward-compatible alias for Phase 02 NotificationCenter.notify().
   */
  notify(config) {
    return this.createNotification(config);
  }

  /**
   * Receive an external/agent notification payload and process it cleanly.
   */
  receiveNotification(payload) {
    return this.createNotification(payload);
  }

  /**
   * Update an existing notification's title, message, priority, or expiration.
   * @param {string} id
   * @param {{ title?: string, message?: string, priority?: string, expiresAt?: string | null }} patch
   */
  updateNotification(id, patch = {}) {
    const item = this._items.find((n) => n.id === id);
    if (!item) return null;

    if (typeof patch.title === 'string') {
      const clean = sanitizeText(patch.title, 100);
      if (clean && !/<script\b|javascript:/i.test(patch.title)) {
        item.title = clean;
      }
    }
    if (typeof patch.message === 'string' || typeof patch.description === 'string') {
      const rawMsg = patch.message ?? patch.description;
      const clean = sanitizeText(rawMsg, 260);
      if (!/<script\b|javascript:/i.test(String(rawMsg))) {
        item.message = clean;
        item.description = clean;
      }
    }
    if (patch.priority && VALID_PRIORITIES.has(patch.priority)) {
      item.priority = patch.priority;
    }
    if (patch.expiresAt !== undefined) {
      item.expiresAt = patch.expiresAt === null ? null : safeIsoTimestamp(patch.expiresAt, item.expiresAt);
    }

    item.updatedAt = new Date().toISOString();
    void this._persistNotification(item);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_UPDATED, item);
    return item;
  }

  markAsRead(id) {
    const item = this._items.find((n) => n.id === id);
    if (!item || item.read) return false;
    item.read = true;
    item.updatedAt = new Date().toISOString();
    void this._persistNotification(item);
    this._syncState();
    const payload = { id, read: true, unreadCount: this.getUnreadCount() };
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_READ, payload);
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_READ, payload);
    return true;
  }

  markAsUnread(id) {
    const item = this._items.find((n) => n.id === id);
    if (!item || !item.read) return false;
    item.read = false;
    item.updatedAt = new Date().toISOString();
    void this._persistNotification(item);
    this._syncState();
    const payload = { id, read: false, unreadCount: this.getUnreadCount() };
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_READ, payload);
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_READ, payload);
    return true;
  }

  markAllAsRead() {
    let changed = 0;
    const nowIso = new Date().toISOString();
    for (const item of this._items) {
      if (!item.read) {
        item.read = true;
        item.updatedAt = nowIso;
        void this._persistNotification(item);
        changed += 1;
      }
    }
    if (changed === 0) return 0;
    this._syncState();
    const payload = { all: true, markedCount: changed, unreadCount: 0 };
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_READ, payload);
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_READ, payload);
    return changed;
  }

  dismissNotification(id) {
    const item = this._items.find((n) => n.id === id);
    if (!item || item.dismissed) return false;
    item.dismissed = true;
    item.read = true;
    item.updatedAt = new Date().toISOString();
    void this._persistNotification(item);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_DISMISSED, { id });
    return true;
  }

  deleteNotification(id) {
    const before = this._items.length;
    this._items = this._items.filter((n) => n.id !== id);
    if (this._items.length === before) return false;
    if (this.storageService) {
      void this.storageService.deleteRecord(STORAGE_STORES.NOTIFICATIONS, id).catch(() => {});
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_DELETED, { id });
    return true;
  }

  clearAllNotifications() {
    this._items = [];
    if (this.storageService) {
      void this.storageService.clearStore(STORAGE_STORES.NOTIFICATIONS).catch(() => {});
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_CLEARED, { clearedAt: new Date().toISOString() });
    return true;
  }

  /** Backward-compatible alias for Phase 02 clearHistory(). */
  clearHistory() {
    return this.clearAllNotifications();
  }

  /**
   * Remove expired notifications cleanly.
   * @param {number} [nowMs]
   */
  purgeExpired(nowMs = Date.now()) {
    const expiredIds = [];
    const kept = [];
    for (const item of this._items) {
      if (item.expiresAt) {
        const expMs = Date.parse(item.expiresAt);
        if (Number.isFinite(expMs) && expMs <= nowMs) {
          expiredIds.push(item.id);
          continue;
        }
      }
      kept.push(item);
    }
    if (expiredIds.length === 0) return 0;
    this._items = kept;
    if (this.storageService) {
      for (const id of expiredIds) {
        void this.storageService.deleteRecord(STORAGE_STORES.NOTIFICATIONS, id).catch(() => {});
      }
    }
    this._syncState();
    return expiredIds.length;
  }

  /**
   * Query notifications with category/group, priority, read/unread, dismissed, and search filters.
   * @param {{
   *   category?: string,
   *   priority?: string,
   *   readState?: 'all' | 'unread' | 'read',
   *   unreadOnly?: boolean,
   *   includeDismissed?: boolean,
   *   search?: string,
   * }} [filter]
   */
  getNotifications({
    category = 'all',
    priority = 'all',
    readState = 'all',
    unreadOnly = false,
    includeDismissed = false,
    search = '',
  } = {}) {
    this.purgeExpired();
    const q = String(search || '').trim().toLowerCase();

    return this._items.filter((item) => {
      if (!includeDismissed && item.dismissed) return false;
      if (category && category !== 'all') {
        if (item.category !== category && item.group !== category) return false;
      }
      if (priority && priority !== 'all' && item.priority !== priority) return false;
      if (unreadOnly || readState === 'unread') {
        if (item.read) return false;
      } else if (readState === 'read') {
        if (!item.read) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.message} ${item.category} ${item.sourceModule} ${item.priority}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getNotificationById(id) {
    return this._items.find((n) => n.id === id) || null;
  }

  getUnreadCount() {
    return this._items.reduce((acc, item) => acc + (!item.read && !item.dismissed ? 1 : 0), 0);
  }

  getDismissedCount() {
    return this._items.reduce((acc, item) => acc + (item.dismissed ? 1 : 0), 0);
  }

  getCriticalUnreadCount() {
    return this._items.reduce(
      (acc, item) => acc + (!item.read && !item.dismissed && item.priority === NOTIFICATION_PRIORITIES.CRITICAL ? 1 : 0),
      0
    );
  }

  getPreferences() {
    return {
      ...this._prefs,
      enabledCategories: { ...this._prefs.enabledCategories },
    };
  }

  /**
   * Update and persist notification preferences safely.
   */
  updatePreferences(patch = {}) {
    if (typeof patch.enabled === 'boolean') this._prefs.enabled = patch.enabled;
    if (typeof patch.dndEnabled === 'boolean') this._prefs.dndEnabled = patch.dndEnabled;
    if (typeof patch.soundEnabled === 'boolean') this._prefs.soundEnabled = patch.soundEnabled;
    if (typeof patch.animationsEnabled === 'boolean') this._prefs.animationsEnabled = patch.animationsEnabled;
    if (typeof patch.reducedMotion === 'boolean') this._prefs.reducedMotion = patch.reducedMotion;
    if (typeof patch.toastVisible === 'boolean') this._prefs.toastVisible = patch.toastVisible;
    if (typeof patch.browserNotificationsEnabled === 'boolean') {
      this._prefs.browserNotificationsEnabled = patch.browserNotificationsEnabled;
    }
    if (typeof patch.maxStored === 'number' && Number.isFinite(patch.maxStored)) {
      this._prefs.maxStored = Math.max(10, Math.min(300, Math.round(patch.maxStored)));
    }
    if (typeof patch.toastDurationMs === 'number' && Number.isFinite(patch.toastDurationMs)) {
      this._prefs.toastDurationMs = Math.max(1500, Math.min(10000, Math.round(patch.toastDurationMs)));
    }
    if (typeof patch.defaultExpiryHours === 'number' && Number.isFinite(patch.defaultExpiryHours)) {
      this._prefs.defaultExpiryHours = Math.max(0, Math.min(720, Math.round(patch.defaultExpiryHours)));
    }
    if (typeof patch.dedupeWindowMs === 'number' && Number.isFinite(patch.dedupeWindowMs)) {
      this._prefs.dedupeWindowMs = Math.max(0, Math.min(60000, Math.round(patch.dedupeWindowMs)));
    }
    if (patch.minPriority && VALID_PRIORITIES.has(patch.minPriority)) {
      this._prefs.minPriority = patch.minPriority;
    }
    if (patch.toastPosition && VALID_TOAST_POSITIONS.has(patch.toastPosition)) {
      this._prefs.toastPosition = patch.toastPosition;
    }
    if (patch.enabledCategories && typeof patch.enabledCategories === 'object') {
      for (const [cat, val] of Object.entries(patch.enabledCategories)) {
        if (VALID_CATEGORIES.has(cat) && typeof val === 'boolean') {
          this._prefs.enabledCategories[cat] = val;
        }
      }
    }

    // Enforce retention immediately if reduced
    if (this._items.length > this._prefs.maxStored) {
      this._items = this._items.slice(0, this._prefs.maxStored);
    }

    this._savePreferences();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_PREFS_UPDATED, this.getPreferences());
    return this.getPreferences();
  }

  resetPreferences() {
    this._prefs = this._cloneDefaultPrefs();
    this._savePreferences();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.NOTIFICATION_PREFS_UPDATED, this.getPreferences());
    return this.getPreferences();
  }

  async requestBrowserNotificationPermission() {
    const res = await this.browserAdapter.requestPermission();
    if (res.ok) {
      this.updatePreferences({ browserNotificationsEnabled: true });
    } else {
      this._syncState();
    }
    return res;
  }

  getBrowserCapabilities() {
    return this.browserAdapter.getCapabilities();
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    if (this._expiryTimer) {
      clearInterval(this._expiryTimer);
      this._expiryTimer = null;
    }
    this.browserAdapter.destroy();
    this._initialized = false;
  }

  _startExpirySweep() {
    if (typeof setInterval === 'undefined') return;
    this._expiryTimer = setInterval(() => {
      this.purgeExpired();
    }, 60000);
    if (typeof this._expiryTimer?.unref === 'function') {
      this._expiryTimer.unref();
    }
  }

  _playSubtleTone(priority) {
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value =
        priority === NOTIFICATION_PRIORITIES.CRITICAL
          ? 880
          : priority === NOTIFICATION_PRIORITIES.HIGH
            ? 660
            : 520;
      gain.gain.value = 0.04;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.11);
      setTimeout(() => void ctx.close().catch(() => {}), 200);
    } catch {
      // Autoplay policies may block audio prior to gesture — silent fallback
    }
  }

  _attachGenuineEventListeners() {
    const on = (eventName, handler) => {
      this._unsubs.push(this.eventManager.on(eventName, handler));
    };

    // === A. SYSTEM NOTIFICATIONS ===
    on(SYSTEM_EVENTS.APP_READY, ({ version, readiness }) => {
      this.createNotification({
        title: 'ARCANIS Application Started',
        message: `System initialized (v${version}) with status ${String(readiness).toUpperCase()}.`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'CoreSystem',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.PWA_UPDATE_AVAILABLE, () => {
      this.createNotification({
        title: 'Application Update Available',
        message: 'A newer ARCANIS Service Worker version is ready to apply from the Dashboard.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'PWAService',
      });
    });

    on(SYSTEM_EVENTS.NETWORK_OFFLINE, () => {
      this.createNotification({
        title: 'System Status Changed: Offline',
        message: 'Operating in local-only offline mode. Cached shell and local engines remain available.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'NetworkStatusManager',
      });
    });

    on(SYSTEM_EVENTS.NETWORK_ONLINE, () => {
      this.createNotification({
        title: 'System Status Changed: Online',
        message: 'Browser reports restored network connectivity.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'NetworkStatusManager',
      });
    });

    on(SYSTEM_EVENTS.SYSTEM_ERROR, ({ context, message }) => {
      this.createNotification({
        title: `System Error (${context || 'runtime'})`,
        message: message || 'An unexpected runtime error was captured.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.CRITICAL,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'SystemManager',
      });
    });

    on(SYSTEM_EVENTS.INTELLIGENCE_INITIALIZED, ({ counts }) => {
      this.createNotification({
        title: 'Intelligence Infrastructure Online',
        message: `${counts?.available ?? 0}/${counts?.registered ?? 0} free-policy providers available locally.`,
        category: NOTIFICATION_CATEGORIES.INTELLIGENCE,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'AIProviderManager',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.ANALYSIS_COMPLETED, ({ analysisType, durationMs, processingMethod }) => {
      this.createNotification({
        title: 'Data Analysis Completed',
        message: `Completed ${analysisType} via ${processingMethod} in ${durationMs}ms.`,
        category: NOTIFICATION_CATEGORIES.ANALYSIS,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'DataAnalysisEngine',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.ANALYSIS_FAILED, ({ analysisType, error }) => {
      this.createNotification({
        title: 'Data Analysis Warning',
        message: `${analysisType || 'analysis'}: ${error || 'Validation or processing failed.'}`,
        category: NOTIFICATION_CATEGORIES.WARNING,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'DataAnalysisEngine',
      });
    });

    on(SYSTEM_EVENTS.INTELLIGENCE_FALLBACK_ACTIVATED, ({ preferredProviderId, selectedProcessor }) => {
      this.createNotification({
        title: 'Provider Fallback Activated',
        message: `${preferredProviderId} unavailable — routed cleanly to ${selectedProcessor}.`,
        category: NOTIFICATION_CATEGORIES.PERFORMANCE,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'ProcessingPipeline',
      });
    });

    on(SYSTEM_EVENTS.STORAGE_DATA_EXPORTED, ({ totalRecords }) => {
      this.createNotification({
        title: 'Local Backup Exported',
        message: `Exported ${totalRecords} non-sensitive ARCANIS record(s) to JSON.`,
        category: NOTIFICATION_CATEGORIES.STORAGE,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'StorageService',
      });
    });

    on(SYSTEM_EVENTS.STORAGE_DATA_IMPORTED, ({ importedCount }) => {
      this.createNotification({
        title: 'Local Backup Imported',
        message: `Validated and restored ${importedCount} record(s).`,
        category: NOTIFICATION_CATEGORIES.STORAGE,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'StorageService',
      });
    });

    on(SYSTEM_EVENTS.STORAGE_OPERATION_FAILED, ({ operation, message }) => {
      this.createNotification({
        title: `Storage Warning (${operation || 'io'})`,
        message: message || 'Local storage operation encountered an error.',
        category: NOTIFICATION_CATEGORIES.STORAGE,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'StorageService',
      });
    });

    // === B. AGENT NOTIFICATIONS ===
    on(SYSTEM_EVENTS.COMM_AGENT_STATUS_CHANGED, ({ agentId, status, previousStatus }) => {
      if (!agentId || status === previousStatus) return;
      const isErr = status === AGENT_STATES.ERROR;
      this.createNotification({
        title: isErr ? `Agent Error: ${agentId}` : `Agent Status Changed: ${agentId}`,
        message: `Agent "${agentId}" transitioned from ${previousStatus || 'unknown'} to ${status}.`,
        category: NOTIFICATION_CATEGORIES.AGENT,
        priority: isErr ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.LOW,
        severity: isErr ? NOTIFICATION_SEVERITIES.ERROR : NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'AgentRegistry',
        relatedRecordId: agentId,
        silentToast: !isErr,
      });
    });

    on(SYSTEM_EVENTS.COMM_AGENT_REMOVED, ({ agentId }) => {
      this.createNotification({
        title: `Agent Disconnected: ${agentId}`,
        message: `Agent "${agentId}" was unregistered from the local communication bus.`,
        category: NOTIFICATION_CATEGORIES.AGENT,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'AgentRegistry',
        relatedRecordId: agentId,
      });
    });

    on(SYSTEM_EVENTS.COMM_MESSAGE_FAILED, ({ message, error }) => {
      this.createNotification({
        title: 'Agent Communication Error',
        message: `${message?.senderId || 'unknown'} → ${message?.receiverId || 'unknown'}: ${error || 'Delivery failed.'}`,
        category: NOTIFICATION_CATEGORIES.AGENT,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'InternalMessageEngine',
        relatedRecordId: message?.id || null,
      });
    });

    // === C. REMOTE COMMUNICATION NOTIFICATIONS ===
    on(SYSTEM_EVENTS.REMOTE_PAIRING_CREATED, ({ pairingCode }) => {
      this.createNotification({
        title: 'Device Pairing Request Created',
        message: `Temporary pairing code ${pairingCode || ''} generated. Mutual confirmation required.`,
        category: NOTIFICATION_CATEGORIES.REMOTE,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'DevicePairingManager',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.REMOTE_PAIRING_CONFIRMED, ({ device }) => {
      this.createNotification({
        title: 'Device Pairing Completed',
        message: `Paired with "${device?.displayName || device?.id || 'remote device'}".`,
        category: NOTIFICATION_CATEGORIES.REMOTE,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'DevicePairingManager',
        relatedRecordId: device?.id || null,
      });
    });

    on(SYSTEM_EVENTS.REMOTE_CONNECTED, ({ deviceId, transport }) => {
      this.createNotification({
        title: 'Remote Device Connected',
        message: `Connected to ${deviceId} via ${transport || 'remote transport'}.`,
        category: NOTIFICATION_CATEGORIES.REMOTE,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'RemoteConnectionEngine',
        relatedRecordId: deviceId || null,
      });
    });

    on(SYSTEM_EVENTS.REMOTE_DISCONNECTED, ({ deviceId, reason }) => {
      this.createNotification({
        title: 'Remote Device Disconnected',
        message: `Connection to ${deviceId} closed (${reason || 'disconnected'}).`,
        category: NOTIFICATION_CATEGORIES.REMOTE,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'RemoteConnectionEngine',
        relatedRecordId: deviceId || null,
      });
    });

    on(SYSTEM_EVENTS.REMOTE_MESSAGE_RECEIVED, ({ envelope }) => {
      if (!envelope) return;
      this.createNotification({
        title: 'Remote Message Received',
        message: `${envelope.messageType || 'MESSAGE'} received from device ${envelope.senderDeviceId || 'remote'}.`,
        category: NOTIFICATION_CATEGORIES.REMOTE,
        priority: envelope.priority === 'HIGH' ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'RemoteCommunicationManager',
        relatedRecordId: envelope.messageId || null,
      });
    });

    on(SYSTEM_EVENTS.REMOTE_ERROR, ({ error, context }) => {
      this.createNotification({
        title: `Remote Connection Error (${context || 'remote'})`,
        message: error || 'Remote communication encountered an error.',
        category: NOTIFICATION_CATEGORIES.REMOTE,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'RemoteCommunicationManager',
      });
    });

    // === D. INFORMATION SHARING NOTIFICATIONS ===
    on(SYSTEM_EVENTS.SHARE_PACKAGE_SENT, ({ pkg, targetDeviceId }) => {
      this.createNotification({
        title: 'Information Package Sent',
        message: `Sent "${pkg?.packageName || 'package'}" to ${targetDeviceId || 'target'}.`,
        category: NOTIFICATION_CATEGORIES.SHARING,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'InformationSharingManager',
        relatedRecordId: pkg?.packageId || null,
      });
    });

    on(SYSTEM_EVENTS.SHARE_PACKAGE_RECEIVED, ({ pkg, source }) => {
      this.createNotification({
        title: 'Information Package Received',
        message: `Staged "${pkg?.packageName || 'package'}" from ${source || 'peer'} for import confirmation.`,
        category: NOTIFICATION_CATEGORIES.SHARING,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'InformationSharingManager',
        relatedRecordId: pkg?.packageId || null,
      });
    });

    on(SYSTEM_EVENTS.SHARE_PACKAGE_IMPORTED, ({ pkg }) => {
      this.createNotification({
        title: 'Information Transfer Completed',
        message: `Imported "${pkg?.packageName || 'package'}" locally after validation.`,
        category: NOTIFICATION_CATEGORIES.SHARING,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'InformationSharingManager',
        relatedRecordId: pkg?.packageId || null,
      });
    });

    on(SYSTEM_EVENTS.SHARE_TRANSFER_FAILED, ({ transfer, error }) => {
      this.createNotification({
        title: 'Information Transfer Failed',
        message: `${transfer?.packageName || 'Transfer'}: ${error || 'Unable to complete transfer.'}`,
        category: NOTIFICATION_CATEGORIES.SHARING,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'InformationSharingManager',
        relatedRecordId: transfer?.transferId || null,
      });
    });

    on(SYSTEM_EVENTS.SYNC_COMPLETED, ({ record }) => {
      this.createNotification({
        title: 'Synchronization Completed',
        message: `Synchronized ${record?.sentCount ?? 0} package(s) with ${record?.targetDeviceId || 'peer'}.`,
        category: NOTIFICATION_CATEGORIES.SHARING,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'InformationSyncEngine',
        relatedRecordId: record?.syncId || null,
      });
    });

    on(SYSTEM_EVENTS.SYNC_CONFLICT_DETECTED, ({ conflict }) => {
      this.createNotification({
        title: 'Synchronization Conflict Detected',
        message: `Conflict on "${conflict?.packageName || conflict?.packageId || 'record'}". User resolution required.`,
        category: NOTIFICATION_CATEGORIES.SHARING,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'InformationSyncEngine',
        relatedRecordId: conflict?.conflictId || null,
      });
    });

    // === E. VISION & PERCEPTION NOTIFICATIONS ===
    on(SYSTEM_EVENTS.CAMERA_STARTED, ({ facingMode, width, height }) => {
      this.createNotification({
        title: 'Camera Status Changed: Active',
        message: `Local preview started (${facingMode}, ${width}×${height}). Not recording.`,
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'CameraManager',
      });
    });

    on(SYSTEM_EVENTS.CAMERA_STOPPED, () => {
      this.createNotification({
        title: 'Camera Status Changed: Stopped',
        message: 'Local camera stream released cleanly.',
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'CameraManager',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.CAMERA_ERROR, ({ code, message }) => {
      this.createNotification({
        title: `Camera Error (${code || 'error'})`,
        message: message || 'Unable to access local camera device.',
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'CameraManager',
      });
    });

    on(SYSTEM_EVENTS.RECOGNITION_COMPLETED, ({ inputType, objectCount, processingDurationMs }) => {
      if (inputType === 'image') {
        this.createNotification({
          title: 'Visual Recognition Completed',
          message: `Detected ${objectCount} supported object(s) in ${processingDurationMs}ms on-device.`,
          category: NOTIFICATION_CATEGORIES.VISION,
          priority: NOTIFICATION_PRIORITIES.LOW,
          severity: NOTIFICATION_SEVERITIES.SUCCESS,
          sourceModule: 'VisualRecognitionManager',
        });
      }
    });

    on(SYSTEM_EVENTS.RECOGNITION_FAILED, ({ inputType, error }) => {
      this.createNotification({
        title: 'Visual Recognition Error',
        message: `${inputType || 'vision'}: ${error || 'Detection failed.'}`,
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.ERROR,
        sourceModule: 'VisualRecognitionManager',
      });
    });

    on(SYSTEM_EVENTS.TRACKING_STARTED, () => {
      this.createNotification({
        title: 'Tracking Status Changed: Active',
        message: 'Temporary visual object tracking started.',
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'ObjectTrackingEngine',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.AR_SESSION_STARTED, ({ modeId }) => {
      this.createNotification({
        title: 'AR Session Started',
        message: `Augmented Reality interface active in "${modeId || 'standard'}" mode.`,
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'ARInterfaceEngine',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.AR_SESSION_STOPPED, () => {
      this.createNotification({
        title: 'AR Session Stopped',
        message: 'Augmented Reality interface returned to standby.',
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'ARInterfaceEngine',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.VISION_DIAGNOSTICS_COMPLETED, ({ overallHealth, summary }) => {
      this.createNotification({
        title: 'Vision Diagnostics Completed',
        message: `Health: ${overallHealth || 'DONE'} (${summary?.pass ?? 0} pass, ${summary?.warn ?? 0} warn, ${summary?.fail ?? 0} fail).`,
        category: NOTIFICATION_CATEGORIES.VISION,
        priority: summary?.fail > 0 ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.LOW,
        severity: summary?.fail > 0 ? NOTIFICATION_SEVERITIES.WARNING : NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'VisualDiagnosticsEngine',
      });
    });

    // === F. MISSION NOTIFICATIONS ===
    on(SYSTEM_EVENTS.MISSION_CREATED, ({ mission }) => {
      if (!mission) return;
      const isCrit = String(mission.priority || '').toUpperCase() === 'CRITICAL';
      this.createNotification({
        title: `Mission Created: ${mission.name}`,
        message: `Category: ${mission.category || 'Personal'} · Status: ${mission.status} · Priority: ${mission.priority}.`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: isCrit ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'MissionInformationEngine',
        relatedRecordId: mission.id,
      });
    });

    on(SYSTEM_EVENTS.MISSION_UPDATED, ({ mission }) => {
      if (!mission) return;
      this.createNotification({
        title: `Mission Updated: ${mission.name}`,
        message: `Updated mission details (${mission.status} · ${mission.priority}).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'MissionUpdateManager',
        relatedRecordId: mission.id,
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.MISSION_OBJECTIVE_UPDATED, ({ mission, objective, currentStatus }) => {
      if (!mission || !objective) return;
      this.createNotification({
        title: `Objective Updated: ${objective.title}`,
        message: `Mission "${mission.name}" objective is now ${currentStatus} (${mission.progress?.progressPct ?? 0}%).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: currentStatus === 'Blocked' ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.LOW,
        severity: currentStatus === 'Blocked' ? NOTIFICATION_SEVERITIES.WARNING : NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'MissionUpdateManager',
        relatedRecordId: mission.id,
        silentToast: currentStatus !== 'Blocked',
      });
    });

    on(SYSTEM_EVENTS.MISSION_PROGRESS_CHANGED, ({ mission, progressPct }) => {
      if (!mission) return;
      this.createNotification({
        title: `Mission Progress Changed: ${progressPct}%`,
        message: `"${mission.name}" is now ${progressPct}% complete (${mission.progress?.completedObjectives ?? 0}/${mission.progress?.totalObjectives ?? 0} objectives).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'MissionUpdateManager',
        relatedRecordId: mission.id,
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.MISSION_COMPLETED, ({ mission }) => {
      if (!mission) return;
      this.createNotification({
        title: `Mission Completed: ${mission.name}`,
        message: `Mission marked Completed (${mission.progress?.progressPct ?? 100}% objectives done).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'MissionUpdateManager',
        relatedRecordId: mission.id,
      });
    });

    on(SYSTEM_EVENTS.MISSION_CANCELLED, ({ mission }) => {
      if (!mission) return;
      this.createNotification({
        title: `Mission Cancelled: ${mission.name}`,
        message: `Mission status changed to Cancelled.`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'MissionInformationEngine',
        relatedRecordId: mission.id,
      });
    });

    on(SYSTEM_EVENTS.MISSION_DELETED, ({ missionId, missionName }) => {
      if (!missionName) return;
      this.createNotification({
        title: `Mission Deleted: ${missionName}`,
        message: `Removed mission record (${missionId || 'local'}) from local IndexedDB.`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'MissionInformationEngine',
        relatedRecordId: missionId || null,
        silentToast: true,
      });
    });

    // === OBJECTIVE TRACKING NOTIFICATIONS (Phase 05 Milestone 02) ===
    on(SYSTEM_EVENTS.OBJECTIVE_COMPLETED, ({ objective }) => {
      if (!objective) return;
      this.createNotification({
        title: `Objective Completed: ${objective.name}`,
        message: `Marked Completed (${objective.progressPct ?? 100}% · Priority: ${objective.priority}).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'ObjectiveTrackingEngine',
        relatedRecordId: objective.id,
      });
    });

    on(SYSTEM_EVENTS.OBJECTIVE_OVERDUE, ({ objective, deadline }) => {
      if (!objective) return;
      this.createNotification({
        title: `Objective Overdue: ${objective.name}`,
        message: `${deadline?.label || `Due ${objective.dueDate}`} · Status: ${objective.status}.`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'ObjectiveTrackingEngine',
        relatedRecordId: objective.id,
      });
    });

    on(SYSTEM_EVENTS.OBJECTIVE_UPCOMING_DEADLINE, ({ objective, deadline }) => {
      if (!objective) return;
      this.createNotification({
        title: `Upcoming Deadline: ${objective.name}`,
        message: `${deadline?.label || `Due ${objective.dueDate}`} · Progress: ${objective.progressPct ?? 0}%.`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'ObjectiveTrackingEngine',
        relatedRecordId: objective.id,
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.OBJECTIVE_BLOCKED, ({ objective, unmetPrerequisites }) => {
      if (!objective) return;
      const count = Array.isArray(unmetPrerequisites) ? unmetPrerequisites.length : 1;
      this.createNotification({
        title: `Objective Blocked: ${objective.name}`,
        message: `Waiting on ${count} incomplete prerequisite objective(s).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.HIGH,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'ObjectiveTrackingEngine',
        relatedRecordId: objective.id,
      });
    });

    on(SYSTEM_EVENTS.OBJECTIVE_PROGRESS_UPDATED, ({ objective, previousPct, progressPct, significant }) => {
      if (!objective || !significant || progressPct === previousPct) return;
      this.createNotification({
        title: `Objective Progress: ${objective.name} (${progressPct}%)`,
        message: `Progress moved from ${previousPct}% to ${progressPct}% (${objective.progressPolicy?.mode || 'auto'} mode).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'ObjectiveTrackingEngine',
        relatedRecordId: objective.id,
        silentToast: true,
      });
    });

    // === TACTICAL INFO, RESOURCES & DECISIONS (Phase 05 Milestone 03) ===
    on(SYSTEM_EVENTS.TACTICAL_INFO_VERIFIED, ({ record }) => {
      if (!record) return;
      this.createNotification({
        title: `Information Verified: ${record.title}`,
        message: `Explicitly verified by user (${record.category}).`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'TacticalInformationEngine',
        relatedRecordId: record.id,
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.RESOURCE_UPDATED, ({ resource, previousStatus }) => {
      if (!resource || resource.status === previousStatus) return;
      if (resource.status === 'Unavailable' || resource.status === 'Limited') {
        this.createNotification({
          title: `Resource ${resource.status}: ${resource.name}`,
          message: `Availability changed from ${previousStatus} to ${resource.status}.`,
          category: NOTIFICATION_CATEGORIES.MISSION,
          priority: resource.status === 'Unavailable' ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.NORMAL,
          severity: NOTIFICATION_SEVERITIES.WARNING,
          sourceModule: 'TacticalInformationEngine',
          relatedRecordId: resource.id,
        });
      }
    });

    on(SYSTEM_EVENTS.DECISION_STATUS_CHANGED, ({ decision, currentStatus }) => {
      if (!decision) return;
      this.createNotification({
        title: `Decision ${currentStatus}: ${decision.title}`,
        message: `Decision status updated manually to ${currentStatus}.`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: currentStatus === 'Approved' ? NOTIFICATION_SEVERITIES.SUCCESS : NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'TacticalInformationEngine',
        relatedRecordId: decision.id,
      });
    });

    on(SYSTEM_EVENTS.MISSION_REPORT_GENERATED, ({ report }) => {
      if (!report) return;
      this.createNotification({
        title: `Mission Report Generated (${report.reportId})`,
        message: `Compiled report for "${report.mission?.name || 'Mission'}".`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'TacticalInformationEngine',
        relatedRecordId: report.reportId,
        silentToast: true,
      });
    });

    // === MISSION AWARENESS & ASSESSMENTS (Phase 05 Milestone 04) ===
    on(SYSTEM_EVENTS.ASSESSMENT_GENERATED, ({ assessment }) => {
      if (!assessment) return;
      this.createNotification({
        title: `Situation Assessment Completed (${assessment.id})`,
        message: `${assessment.scopeLabel}: ${assessment.currentStatus} · ${assessment.categories?.informationCompleteness?.completenessLabel || ''}`,
        category: NOTIFICATION_CATEGORIES.MISSION,
        priority: assessment.currentStatus === 'Delayed' ? NOTIFICATION_PRIORITIES.HIGH : NOTIFICATION_PRIORITIES.NORMAL,
        severity: assessment.currentStatus === 'Delayed' ? NOTIFICATION_SEVERITIES.WARNING : NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'MissionAwarenessManager',
        relatedRecordId: assessment.id,
      });
    });

    on(SYSTEM_EVENTS.AGENT_PROFILE_REGISTERED, ({ profile }) => {
      if (!profile) return;
      this.createNotification({
        title: `Agent Registered: ${profile.name}`,
        message: `${profile.type} (${profile.role}) added to local non-biometric registry.`,
        category: NOTIFICATION_CATEGORIES.AGENT,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'AgentIdentificationEngine',
        relatedRecordId: profile.id,
        silentToast: true,
      });
    });

    // === OVERRIDE MODE & SAFE RECOVERY (Phase 06 Milestone 01) ===
    on(SYSTEM_EVENTS.OVERRIDE_ACTIVATED, ({ profileId }) => {
      this.createNotification({
        title: 'Override Mode Activated',
        message: `Application-level system control active (Profile: ${profileId || 'normal'}).`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'OverrideControlEngine',
      });
    });

    on(SYSTEM_EVENTS.OVERRIDE_DEACTIVATED, () => {
      this.createNotification({
        title: 'Override Mode Deactivated',
        message: 'Restored Normal Mode operation cleanly.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'OverrideControlEngine',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.OVERRIDE_PROFILE_CHANGED, ({ profile }) => {
      if (!profile) return;
      this.createNotification({
        title: `Operational Profile: ${profile.name}`,
        message: profile.description || `Switched active operational profile to ${profile.name}.`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'OverrideControlEngine',
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.OVERRIDE_EMERGENCY_EXECUTED, ({ actionId, summary }) => {
      this.createNotification({
        title: `Safe Control Executed (${actionId || 'action'})`,
        message: summary || 'Application resources released safely; persistent user data preserved.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.WARNING,
        sourceModule: 'OverrideControlEngine',
      });
    });

    on(SYSTEM_EVENTS.OVERRIDE_RECOVERY_EXECUTED, ({ opId, summary }) => {
      this.createNotification({
        title: `Recovery Completed (${opId || 'recovery'})`,
        message: summary || 'Safe application recovery finished without altering saved records.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'OverrideControlEngine',
      });
    });

    // === ARCANIS ATLAS (Phase 06 Milestone 02) ===
    on(SYSTEM_EVENTS.ATLAS_MARKER_CREATED, ({ marker }) => {
      if (!marker) return;
      this.createNotification({
        title: `Atlas Marker Created: ${marker.name}`,
        message: `${marker.category} (${marker.latitude.toFixed(4)}, ${marker.longitude.toFixed(4)}).`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.LOW,
        severity: NOTIFICATION_SEVERITIES.INFO,
        sourceModule: 'AtlasEngine',
        relatedRecordId: marker.id,
        silentToast: true,
      });
    });

    on(SYSTEM_EVENTS.ATLAS_DATA_IMPORTED, ({ importedLocations, importedMarkers, importedCollections }) => {
      this.createNotification({
        title: 'Atlas Data Imported',
        message: `Imported ${importedLocations} locations, ${importedMarkers} markers, and ${importedCollections} collections.`,
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        severity: NOTIFICATION_SEVERITIES.SUCCESS,
        sourceModule: 'AtlasEngine',
      });
    });
  }

  async _persistNotification(record) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.NOTIFICATIONS, record);
      await this.storageService.enforceRetention(
        STORAGE_STORES.NOTIFICATIONS,
        Math.max(10, Math.min(300, Number(this._prefs.maxStored) || 100))
      );
    } catch (err) {
      this._lastError = err?.message || 'Unable to persist notification';
    }
  }

  async _loadPersistedNotifications() {
    if (!this.storageService) return;
    try {
      const saved = await this.storageService.getAllRecords(STORAGE_STORES.NOTIFICATIONS);
      if (Array.isArray(saved)) {
        this._items = saved
          .filter((n) => n && typeof n.id === 'string' && typeof n.title === 'string')
          .map((n) => ({
            ...n,
            message: n.message ?? n.description ?? '',
            description: n.description ?? n.message ?? '',
            group: n.group || resolveNotificationGroup(n.category),
            priority: VALID_PRIORITIES.has(n.priority) ? n.priority : NOTIFICATION_PRIORITIES.NORMAL,
            read: Boolean(n.read),
            dismissed: Boolean(n.dismissed),
            occurrences: Number(n.occurrences) || 1,
          }))
          .sort((a, b) => String(b.updatedAt || b.timestamp || '').localeCompare(String(a.updatedAt || a.timestamp || '')))
          .slice(0, this._prefs.maxStored);
      }
    } catch (err) {
      this._lastError = err?.message || 'Unable to load persisted notifications';
      this._items = [];
    }
  }

  _cloneDefaultPrefs() {
    return {
      ...DEFAULT_NOTIFICATION_PREFS,
      enabledCategories: { ...DEFAULT_NOTIFICATION_PREFS.enabledCategories },
    };
  }

  _loadPreferences() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.NOTIFICATION_PREFS, null);
    if (!saved || typeof saved !== 'object') return;

    if (typeof saved.enabled === 'boolean') this._prefs.enabled = saved.enabled;
    if (typeof saved.dndEnabled === 'boolean') this._prefs.dndEnabled = saved.dndEnabled;
    if (typeof saved.soundEnabled === 'boolean') this._prefs.soundEnabled = saved.soundEnabled;
    if (typeof saved.animationsEnabled === 'boolean') this._prefs.animationsEnabled = saved.animationsEnabled;
    if (typeof saved.reducedMotion === 'boolean') this._prefs.reducedMotion = saved.reducedMotion;
    if (typeof saved.toastVisible === 'boolean') this._prefs.toastVisible = saved.toastVisible;
    if (typeof saved.browserNotificationsEnabled === 'boolean') {
      this._prefs.browserNotificationsEnabled = saved.browserNotificationsEnabled;
    }
    if (typeof saved.maxStored === 'number' && Number.isFinite(saved.maxStored)) {
      this._prefs.maxStored = Math.max(10, Math.min(300, Math.round(saved.maxStored)));
    }
    if (typeof saved.toastDurationMs === 'number' && Number.isFinite(saved.toastDurationMs)) {
      this._prefs.toastDurationMs = Math.max(1500, Math.min(10000, Math.round(saved.toastDurationMs)));
    }
    if (typeof saved.defaultExpiryHours === 'number' && Number.isFinite(saved.defaultExpiryHours)) {
      this._prefs.defaultExpiryHours = Math.max(0, Math.min(720, Math.round(saved.defaultExpiryHours)));
    }
    if (typeof saved.dedupeWindowMs === 'number' && Number.isFinite(saved.dedupeWindowMs)) {
      this._prefs.dedupeWindowMs = Math.max(0, Math.min(60000, Math.round(saved.dedupeWindowMs)));
    }
    if (saved.minPriority && VALID_PRIORITIES.has(saved.minPriority)) {
      this._prefs.minPriority = saved.minPriority;
    }
    if (saved.toastPosition && VALID_TOAST_POSITIONS.has(saved.toastPosition)) {
      this._prefs.toastPosition = saved.toastPosition;
    }
    if (saved.enabledCategories && typeof saved.enabledCategories === 'object') {
      for (const [cat, val] of Object.entries(saved.enabledCategories)) {
        if (VALID_CATEGORIES.has(cat) && typeof val === 'boolean') {
          this._prefs.enabledCategories[cat] = val;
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
    const unreadCount = this.getUnreadCount();
    const dismissedCount = this.getDismissedCount();
    const criticalUnreadCount = this.getCriticalUnreadCount();
    const browserSupport = this.browserAdapter.getCapabilities();
    const prefs = this.getPreferences();

    // Update new dedicated Phase 04 notifications slice
    this.stateManager.updateSlice('notifications', {
      initialized: this._initialized,
      items: this._items.slice(),
      unreadCount,
      dismissedCount,
      criticalUnreadCount,
      browserSupport,
      preferences: prefs,
      lastError: this._lastError,
    });

    // Keep legacy Phase 02 realtime.notifications slice in lockstep for DynamicHUD & Intelligence Dashboard
    const rt = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      ...rt,
      notifications: {
        items: this._items.filter((n) => !n.dismissed).slice(),
        unreadCount,
        preferences: prefs,
      },
    });

    if (this.communicationProtocol?.registry?.getAgent('notification-engine')) {
      this.communicationProtocol.updateAgentStatus(
        'notification-engine',
        AGENT_STATES.ONLINE,
        `${unreadCount} unread${this._prefs.dndEnabled ? ' · DND' : ''}`
      );
    }
  }
}
