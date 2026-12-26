/**
 * ARCANIS — The Arcane Vision Engine
 * Browser & Service Worker Notification Adapter (Phase 04 — Milestone 04)
 *
 * Evaluates Web Notifications API, Service Worker Notifications, Push API,
 * and PWA standalone support honestly.
 *
 * Security & Privacy Rules:
 * - Requests permission ONLY after an explicit user click.
 * - Never repeatedly prompts when permission is denied.
 * - Never exposes private/sensitive payloads in OS/browser notifications.
 * - Never assumes GitHub Pages provides a push server or paid push service.
 */

import { SYSTEM_EVENTS } from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'BrowserNotificationAdapter',
  milestone: 'Phase 04 — Milestone 04',
  implemented: true,
});

const SENSITIVE_PATTERN = /\b(api[_-]?key|secret|password|token|private[_-]?key|bearer)\b/i;

export class BrowserNotificationAdapter {
  /**
   * @param {{
   *   eventManager?: import('../core/event-manager.js').EventManager | null,
   *   onNotificationClick?: (payload: { notificationId?: string, category?: string }) => void,
   * }} [deps]
   */
  constructor({ eventManager = null, onNotificationClick = null } = {}) {
    this.eventManager = eventManager;
    this.onNotificationClick = onNotificationClick;
    this._promptedThisSession = false;
    this._swMessageBound = null;
  }

  init() {
    if (typeof navigator !== 'undefined' && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === 'function') {
      this._swMessageBound = (event) => {
        const data = event?.data;
        if (data && data.type === 'ARCANIS_NOTIFICATION_CLICK') {
          if (typeof this.onNotificationClick === 'function') {
            this.onNotificationClick({
              notificationId: data.notificationId,
              category: data.category,
            });
          }
        }
      };
      navigator.serviceWorker.addEventListener('message', this._swMessageBound);
    }
  }

  /**
   * Inspect actual browser notification capabilities without prompting the user.
   */
  getCapabilities() {
    const hasWindow = typeof window !== 'undefined';
    const hasNavigator = typeof navigator !== 'undefined';
    const webNotificationsApi = hasWindow && 'Notification' in window;
    const serviceWorkerSupported = hasNavigator && 'serviceWorker' in navigator;
    const serviceWorkerNotifications =
      serviceWorkerSupported &&
      typeof ServiceWorkerRegistration !== 'undefined' &&
      'showNotification' in ServiceWorkerRegistration.prototype;
    const pushApi = hasWindow && 'PushManager' in window && serviceWorkerSupported;

    let pwaStandalone = false;
    if (hasWindow) {
      try {
        pwaStandalone =
          Boolean(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
          Boolean(hasNavigator && navigator.standalone === true);
      } catch {
        pwaStandalone = false;
      }
    }

    const permission = webNotificationsApi
      ? String(window.Notification.permission || 'default')
      : 'unsupported';

    return {
      webNotificationsApi,
      serviceWorkerNotifications,
      pushApi,
      pwaStandalone,
      permission,
      pushBackendNote:
        'GitHub Pages is static hosting and does not provide a Push/VAPID backend server. Local Web & Service Worker notifications work while ARCANIS is open; background web push would require a separate free-tier push server.',
    };
  }

  /**
   * Request browser notification permission strictly on explicit user interaction.
   * Respects denied permission and avoids repeated permission prompts.
   */
  async requestPermission() {
    const caps = this.getCapabilities();
    if (!caps.webNotificationsApi) {
      return {
        ok: false,
        permission: 'unsupported',
        message: 'Web Notifications API is not supported in this browser. In-app notifications remain active.',
      };
    }

    if (caps.permission === 'granted') {
      return {
        ok: true,
        permission: 'granted',
        message: 'Browser notification permission is already granted.',
      };
    }

    if (caps.permission === 'denied') {
      return {
        ok: false,
        permission: 'denied',
        message: 'Browser notifications are blocked in browser/site settings. ARCANIS respects this choice and uses in-app notifications.',
      };
    }

    if (this._promptedThisSession) {
      return {
        ok: false,
        permission: caps.permission,
        message: 'Permission was already requested in this session. Reload or update site settings to change it.',
      };
    }

    this._promptedThisSession = true;
    try {
      const result = await window.Notification.requestPermission();
      const normalized = String(result || 'default');
      if (this.eventManager) {
        this.eventManager.emit(SYSTEM_EVENTS.BROWSER_NOTIFICATION_PERMISSION_CHANGED, {
          permission: normalized,
          capabilities: this.getCapabilities(),
        });
      }
      return {
        ok: normalized === 'granted',
        permission: normalized,
        message:
          normalized === 'granted'
            ? 'Browser notifications enabled.'
            : normalized === 'denied'
              ? 'Permission denied. Falling back to in-app notifications.'
              : 'Permission dismissed. In-app notifications remain active.',
      };
    } catch (err) {
      return {
        ok: false,
        permission: caps.permission,
        message: err?.message || 'Unable to request browser notification permission.',
      };
    }
  }

  /**
   * Dispatch a privacy-safe browser/Service Worker notification if permitted.
   * Never exposes sensitive or private content through OS-level notifications.
   * @param {{
   *   id: string,
   *   title: string,
   *   message: string,
   *   category: string,
   *   priority: string,
   *   isSensitive?: boolean,
   * }} notif
   */
  async dispatch(notif) {
    const caps = this.getCapabilities();
    if (!caps.webNotificationsApi || caps.permission !== 'granted') {
      return { dispatched: false, channel: 'in-app-fallback', reason: caps.permission };
    }

    const redact = Boolean(notif.isSensitive) || SENSITIVE_PATTERN.test(`${notif.title} ${notif.message}`);
    const safeTitle = redact
      ? `ARCANIS · ${sanitizeText(notif.category || 'System', 32)}`
      : sanitizeText(notif.title || 'ARCANIS Notification', 80);
    const safeBody = redact
      ? 'Private details hidden from system notification. Open ARCANIS to review.'
      : sanitizeText(notif.message || '', 160);

    const options = {
      body: safeBody,
      icon: './assets/icons/icon-192.png',
      badge: './assets/icons/icon-192.png',
      tag: `arcanis-${sanitizeText(notif.category || 'general', 24).toLowerCase()}-${notif.id}`,
      silent: notif.priority === 'LOW',
      data: {
        notificationId: notif.id,
        category: notif.category,
      },
    };

    // Prefer active Service Worker registration (better PWA/Android compatibility)
    if (caps.serviceWorkerNotifications && navigator.serviceWorker) {
      try {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(safeTitle, options);
          return { dispatched: true, channel: 'service-worker' };
        }
      } catch {
        // Fall through to standard Window Notification
      }
    }

    try {
      const instance = new window.Notification(safeTitle, options);
      instance.onclick = () => {
        try {
          window.focus();
        } catch {
          // Ignore
        }
        if (typeof this.onNotificationClick === 'function') {
          this.onNotificationClick({
            notificationId: notif.id,
            category: notif.category,
          });
        }
        instance.close();
      };
      return { dispatched: true, channel: 'web-notification' };
    } catch (err) {
      return {
        dispatched: false,
        channel: 'in-app-fallback',
        reason: err?.message || 'notification-error',
      };
    }
  }

  destroy() {
    if (
      this._swMessageBound &&
      typeof navigator !== 'undefined' &&
      navigator.serviceWorker &&
      typeof navigator.serviceWorker.removeEventListener === 'function'
    ) {
      navigator.serviceWorker.removeEventListener('message', this._swMessageBound);
    }
    this._swMessageBound = null;
  }
}
