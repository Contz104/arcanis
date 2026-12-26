/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Updates & System Notifications View (Phase 04 — Milestone 04)
 *
 * Renders:
 * 1. Dedicated Notification Center (search, category/priority/read filters,
 *    read/unread toggles, dismiss, delete, details modal, critical alert banner).
 * 2. Notification Settings & Explicit Browser/Service Worker Integration panel.
 * 3. General-purpose Mission Update Manager (Draft/Active/Paused/Completed/Cancelled,
 *    objectives, automatic progress tracking).
 * 4. Mission Activity Timeline (filter by mission, category, search, open mission).
 *
 * Uses strictly safe DOM textContent creation (zero innerHTML on untrusted text).
 */

import {
  MISSION_ACTIVITY_CATEGORIES,
  MISSION_PRIORITIES,
  MISSION_STATUSES,
  NOTIFICATION_CATEGORIES,
  NOTIFICATION_PRIORITIES,
  OBJECTIVE_STATUSES,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'NotificationMissionView',
  milestone: 'Phase 04 — Milestone 04',
  implemented: true,
});

function formatShortTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function priorityBadgeClass(priority) {
  switch (priority) {
    case NOTIFICATION_PRIORITIES.CRITICAL:
      return 'prio-badge prio-badge--critical';
    case NOTIFICATION_PRIORITIES.HIGH:
      return 'prio-badge prio-badge--high';
    case NOTIFICATION_PRIORITIES.LOW:
      return 'prio-badge prio-badge--low';
    default:
      return 'prio-badge prio-badge--normal';
  }
}

export class NotificationMissionView {
  /**
   * @param {{
   *   notificationEngine: import('../communication/notification-engine.js').NotificationEngine,
   *   missionManager: import('../communication/mission-update-manager.js').MissionUpdateManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   modalManager?: import('./modal-manager.js').ModalManager | null,
   *   onConfirmAction?: (cfg: { title: string, message: string, confirmLabel?: string, onConfirm: () => void }) => void,
   * }} deps
   */
  constructor({ notificationEngine, missionManager, stateManager, modalManager = null, onConfirmAction = null }) {
    this.notificationEngine = notificationEngine;
    this.missionManager = missionManager;
    this.stateManager = stateManager;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;

    this._els = {};
    this._unbinds = [];

    this._notifFilters = {
      search: '',
      category: 'all',
      priority: 'all',
      readState: 'all',
    };
    this._missionStatusFilter = 'all';
    this._timelineFilters = {
      missionId: 'all',
      category: 'all',
      search: '',
    };
  }

  init() {
    if (typeof document === 'undefined') return;

    const $ = (id) => document.getElementById(id);
    this._els = {
      // Notification Center
      notifSection: $('notif-center-section'),
      statTotal: $('notif-stat-total'),
      statUnread: $('notif-stat-unread'),
      statCritical: $('notif-stat-critical'),
      statDismissed: $('notif-stat-dismissed'),
      statBrowser: $('notif-stat-browser'),
      statDnd: $('notif-stat-dnd'),
      criticalBanner: $('notif-critical-banner'),
      criticalText: $('notif-critical-text'),
      notifSearch: $('notif-search-input'),
      notifCategory: $('notif-category-filter'),
      notifPriority: $('notif-priority-filter'),
      notifReadFilter: $('notif-read-filter'),
      btnMarkAllRead: $('btn-notif-mark-all-read'),
      btnClearAll: $('btn-notif-clear-all'),
      btnPurgeExpired: $('btn-notif-purge-expired'),
      btnToggleDnd: $('btn-notif-toggle-dnd'),
      notifList: $('notif-center-list'),
      notifEmpty: $('notif-center-empty'),

      // Notification Settings & Browser Integration
      chkEnabled: $('check-notif-enabled'),
      chkDnd: $('check-notif-dnd'),
      chkSound: $('check-notif-sound'),
      chkAnimations: $('check-notif-animations'),
      chkReducedMotion: $('check-notif-reduced-motion'),
      chkToastVisible: $('check-notif-toast-visible'),
      chkBrowserEnabled: $('check-notif-browser-enabled'),
      selMinPriority: $('select-notif-min-priority'),
      selToastPos: $('select-notif-toast-position'),
      selToastDur: $('select-notif-toast-duration'),
      selRetention: $('select-notif-retention'),
      selExpiry: $('select-notif-expiry'),
      catChecks: {
        [NOTIFICATION_CATEGORIES.SYSTEM]: $('check-notif-cat-system'),
        [NOTIFICATION_CATEGORIES.AGENT]: $('check-notif-cat-agent'),
        [NOTIFICATION_CATEGORIES.REMOTE]: $('check-notif-cat-remote'),
        [NOTIFICATION_CATEGORIES.SHARING]: $('check-notif-cat-sharing'),
        [NOTIFICATION_CATEGORIES.VISION]: $('check-notif-cat-vision'),
        [NOTIFICATION_CATEGORIES.MISSION]: $('check-notif-cat-mission'),
      },
      capWeb: $('notif-cap-web'),
      capSw: $('notif-cap-sw'),
      capPush: $('notif-cap-push'),
      capPwa: $('notif-cap-pwa'),
      browserStatusMsg: $('notif-browser-status-msg'),
      btnRequestBrowser: $('btn-notif-request-browser'),
      btnSendTest: $('btn-notif-send-test'),
      btnResetSettings: $('btn-notif-reset-settings'),

      // Mission Update Manager
      msnSection: $('mission-updates-section'),
      msnStatTotal: $('msn-stat-total'),
      msnStatActive: $('msn-stat-active'),
      msnStatCompleted: $('msn-stat-completed'),
      msnStatProgress: $('msn-stat-progress'),
      msnInputName: $('msn-input-name'),
      msnInputDesc: $('msn-input-desc'),
      msnSelectPriority: $('msn-select-priority'),
      msnSelectStatus: $('msn-select-status'),
      msnInputInitialObj: $('msn-input-initial-obj'),
      btnMsnCreate: $('btn-msn-create'),
      msnStatusFilter: $('msn-status-filter'),
      msnList: $('msn-list'),
      msnEmpty: $('msn-empty'),

      // Selected Mission Details
      msnDetailEmpty: $('msn-detail-empty'),
      msnDetailCard: $('msn-detail-card'),
      msnDetailName: $('msn-detail-name'),
      msnDetailStatusBadge: $('msn-detail-status-badge'),
      msnDetailDesc: $('msn-detail-desc'),
      msnDetailProgressBar: $('msn-detail-progress-bar'),
      msnDetailProgressText: $('msn-detail-progress-text'),
      msnDetailStatusSelect: $('msn-detail-status-select'),
      msnDetailPrioritySelect: $('msn-detail-priority-select'),
      msnInputAddObj: $('msn-input-add-obj'),
      btnMsnAddObj: $('btn-msn-add-obj'),
      msnObjectivesList: $('msn-objectives-list'),
      msnObjectivesEmpty: $('msn-objectives-empty'),
      btnMsnComplete: $('btn-msn-complete'),
      btnMsnCancel: $('btn-msn-cancel'),
      btnMsnDelete: $('btn-msn-delete'),

      // Mission Activity Timeline
      mtlMissionFilter: $('mtl-mission-filter'),
      mtlCategoryFilter: $('mtl-category-filter'),
      mtlSearch: $('mtl-search-input'),
      btnMtlClear: $('btn-mtl-clear'),
      mtlList: $('mtl-list'),
      mtlEmpty: $('mtl-empty'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  focusNotificationCenter() {
    if (this._els.notifSection && typeof this._els.notifSection.scrollIntoView === 'function') {
      this._els.notifSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._unbinds.push(() => el.removeEventListener(evt, fn));
    };

    // --- Notification Center Filters & Actions ---
    on(this._els.notifSearch, 'input', (e) => {
      this._notifFilters.search = e.target.value;
      this._renderNotificationList();
    });
    on(this._els.notifCategory, 'change', (e) => {
      this._notifFilters.category = e.target.value;
      this._renderNotificationList();
    });
    on(this._els.notifPriority, 'change', (e) => {
      this._notifFilters.priority = e.target.value;
      this._renderNotificationList();
    });
    on(this._els.notifReadFilter, 'change', (e) => {
      this._notifFilters.readState = e.target.value;
      this._renderNotificationList();
    });
    on(this._els.btnMarkAllRead, 'click', () => {
      this.notificationEngine.markAllAsRead();
    });
    on(this._els.btnPurgeExpired, 'click', () => {
      const removed = this.notificationEngine.purgeExpired();
      this.notificationEngine.eventManager.emit('ui:toast', {
        message: removed > 0 ? `Purged ${removed} expired notification(s).` : 'No expired notifications found.',
        variant: 'cyan',
      });
    });
    on(this._els.btnToggleDnd, 'click', () => {
      const cur = this.notificationEngine.getPreferences().dndEnabled;
      this.notificationEngine.updatePreferences({ dndEnabled: !cur });
    });
    on(this._els.btnClearAll, 'click', () => {
      const run = () => this.notificationEngine.clearAllNotifications();
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear All Notifications?',
          message: 'This permanently deletes all stored notifications from local IndexedDB.',
          confirmLabel: 'Clear All',
          onConfirm: run,
        });
      } else {
        run();
      }
    });

    // --- Notification Settings ---
    on(this._els.chkEnabled, 'change', (e) => this.notificationEngine.updatePreferences({ enabled: e.target.checked }));
    on(this._els.chkDnd, 'change', (e) => this.notificationEngine.updatePreferences({ dndEnabled: e.target.checked }));
    on(this._els.chkSound, 'change', (e) => this.notificationEngine.updatePreferences({ soundEnabled: e.target.checked }));
    on(this._els.chkAnimations, 'change', (e) =>
      this.notificationEngine.updatePreferences({ animationsEnabled: e.target.checked })
    );
    on(this._els.chkReducedMotion, 'change', (e) =>
      this.notificationEngine.updatePreferences({ reducedMotion: e.target.checked })
    );
    on(this._els.chkToastVisible, 'change', (e) =>
      this.notificationEngine.updatePreferences({ toastVisible: e.target.checked })
    );
    on(this._els.chkBrowserEnabled, 'change', (e) =>
      this.notificationEngine.updatePreferences({ browserNotificationsEnabled: e.target.checked })
    );
    on(this._els.selMinPriority, 'change', (e) =>
      this.notificationEngine.updatePreferences({ minPriority: e.target.value })
    );
    on(this._els.selToastPos, 'change', (e) =>
      this.notificationEngine.updatePreferences({ toastPosition: e.target.value })
    );
    on(this._els.selToastDur, 'change', (e) =>
      this.notificationEngine.updatePreferences({ toastDurationMs: Number(e.target.value) })
    );
    on(this._els.selRetention, 'change', (e) =>
      this.notificationEngine.updatePreferences({ maxStored: Number(e.target.value) })
    );
    on(this._els.selExpiry, 'change', (e) =>
      this.notificationEngine.updatePreferences({ defaultExpiryHours: Number(e.target.value) })
    );

    for (const [cat, el] of Object.entries(this._els.catChecks)) {
      on(el, 'change', (e) => {
        this.notificationEngine.updatePreferences({
          enabledCategories: { [cat]: e.target.checked },
        });
      });
    }

    on(this._els.btnRequestBrowser, 'click', async () => {
      const res = await this.notificationEngine.requestBrowserNotificationPermission();
      if (this._els.browserStatusMsg) {
        this._els.browserStatusMsg.textContent = res.message;
      }
      this.notificationEngine.eventManager.emit('ui:toast', {
        message: res.message,
        variant: res.ok ? 'cyan' : 'warn',
      });
    });

    on(this._els.btnSendTest, 'click', () => {
      this.notificationEngine.createNotification({
        title: 'Local System Notification Check',
        message: 'User-initiated local notification check verifying display, priority badge, and persistence.',
        category: NOTIFICATION_CATEGORIES.SYSTEM,
        priority: NOTIFICATION_PRIORITIES.NORMAL,
        sourceModule: 'NotificationCenterUI',
      });
    });

    on(this._els.btnResetSettings, 'click', () => {
      this.notificationEngine.resetPreferences();
      this.notificationEngine.eventManager.emit('ui:toast', {
        message: 'Notification settings reset to defaults.',
        variant: 'cyan',
      });
    });

    // --- Mission Update Manager ---
    on(this._els.btnMsnCreate, 'click', async () => {
      const name = this._els.msnInputName?.value || '';
      const description = this._els.msnInputDesc?.value || '';
      const priority = this._els.msnSelectPriority?.value || MISSION_PRIORITIES.NORMAL;
      const status = this._els.msnSelectStatus?.value || MISSION_STATUSES.ACTIVE;
      const rawObj = String(this._els.msnInputInitialObj?.value || '').trim();
      const objectives = rawObj ? [rawObj] : [];

      const res = await this.missionManager.createMission({ name, description, priority, status, objectives });
      if (!res.ok) {
        this.notificationEngine.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }
      if (this._els.msnInputName) this._els.msnInputName.value = '';
      if (this._els.msnInputDesc) this._els.msnInputDesc.value = '';
      if (this._els.msnInputInitialObj) this._els.msnInputInitialObj.value = '';
    });

    on(this._els.msnStatusFilter, 'change', (e) => {
      this._missionStatusFilter = e.target.value;
      this._renderMissions(this.stateManager.getSlice('missions'));
    });

    on(this._els.msnDetailStatusSelect, 'change', async (e) => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (id) await this.missionManager.updateMission(id, { status: e.target.value });
    });

    on(this._els.msnDetailPrioritySelect, 'change', async (e) => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (id) await this.missionManager.updateMission(id, { priority: e.target.value });
    });

    on(this._els.btnMsnAddObj, 'click', async () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      const title = this._els.msnInputAddObj?.value || '';
      if (!id) return;
      const res = await this.missionManager.addObjective(id, { title });
      if (!res.ok) {
        this.notificationEngine.eventManager.emit('ui:toast', { message: res.error, variant: 'error' });
        return;
      }
      if (this._els.msnInputAddObj) this._els.msnInputAddObj.value = '';
    });

    on(this._els.btnMsnComplete, 'click', async () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (id) await this.missionManager.completeMission(id);
    });

    on(this._els.btnMsnCancel, 'click', async () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (id) await this.missionManager.cancelMission(id);
    });

    on(this._els.btnMsnDelete, 'click', () => {
      const id = this.stateManager.getSlice('missions')?.selectedMissionId;
      if (!id) return;
      const run = () => void this.missionManager.deleteMission(id);
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Delete Mission Record?',
          message: 'This deletes the selected mission and its objectives from local IndexedDB.',
          confirmLabel: 'Delete Mission',
          onConfirm: run,
        });
      } else {
        run();
      }
    });

    // --- Mission Activity Timeline ---
    on(this._els.mtlMissionFilter, 'change', (e) => {
      this._timelineFilters.missionId = e.target.value;
      this._renderTimeline();
    });
    on(this._els.mtlCategoryFilter, 'change', (e) => {
      this._timelineFilters.category = e.target.value;
      this._renderTimeline();
    });
    on(this._els.mtlSearch, 'input', (e) => {
      this._timelineFilters.search = e.target.value;
      this._renderTimeline();
    });
    on(this._els.btnMtlClear, 'click', () => {
      const run = () => void this.missionManager.clearTimeline();
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Mission Activity Timeline?',
          message: 'Removes mission activity history from local IndexedDB without deleting missions.',
          confirmLabel: 'Clear Timeline',
          onConfirm: run,
        });
      } else {
        run();
      }
    });
  }

  render(state) {
    if (typeof document === 'undefined' || !this._els.notifSection) return;
    const notifSlice = state.notifications;
    const missionSlice = state.missions;

    if (notifSlice) {
      this._renderNotificationStatsAndSettings(notifSlice);
      this._renderNotificationList();
    }
    if (missionSlice) {
      this._renderMissions(missionSlice);
      this._renderTimeline(missionSlice);
    }
  }

  _renderNotificationStatsAndSettings(n) {
    const activeItems = (n.items || []).filter((i) => !i.dismissed);
    if (this._els.statTotal) this._els.statTotal.textContent = String(activeItems.length);
    if (this._els.statUnread) this._els.statUnread.textContent = String(n.unreadCount || 0);
    if (this._els.statCritical) this._els.statCritical.textContent = String(n.criticalUnreadCount || 0);
    if (this._els.statDismissed) this._els.statDismissed.textContent = String(n.dismissedCount || 0);

    const caps = n.browserSupport || {};
    if (this._els.statBrowser) {
      this._els.statBrowser.textContent = String(caps.permission || 'unsupported').toUpperCase();
    }
    if (this._els.statDnd) {
      this._els.statDnd.textContent = n.preferences?.dndEnabled ? 'ON (DND)' : 'OFF';
    }
    if (this._els.btnToggleDnd) {
      this._els.btnToggleDnd.textContent = n.preferences?.dndEnabled ? 'Disable DND' : 'Do Not Disturb';
      this._els.btnToggleDnd.setAttribute('aria-pressed', String(Boolean(n.preferences?.dndEnabled)));
    }

    // Critical unread alert banner
    if (this._els.criticalBanner) {
      const critCount = n.criticalUnreadCount || 0;
      this._els.criticalBanner.hidden = critCount === 0;
      if (critCount > 0 && this._els.criticalText) {
        this._els.criticalText.textContent = `${critCount} unread CRITICAL system alert(s) require attention.`;
      }
    }

    // Settings controls sync
    const p = n.preferences || {};
    if (this._els.chkEnabled) this._els.chkEnabled.checked = p.enabled !== false;
    if (this._els.chkDnd) this._els.chkDnd.checked = Boolean(p.dndEnabled);
    if (this._els.chkSound) this._els.chkSound.checked = Boolean(p.soundEnabled);
    if (this._els.chkAnimations) this._els.chkAnimations.checked = p.animationsEnabled !== false;
    if (this._els.chkReducedMotion) this._els.chkReducedMotion.checked = Boolean(p.reducedMotion);
    if (this._els.chkToastVisible) this._els.chkToastVisible.checked = p.toastVisible !== false;
    if (this._els.chkBrowserEnabled) this._els.chkBrowserEnabled.checked = Boolean(p.browserNotificationsEnabled);
    if (this._els.selMinPriority) this._els.selMinPriority.value = p.minPriority || 'LOW';
    if (this._els.selToastPos) this._els.selToastPos.value = p.toastPosition || 'bottom-right';
    if (this._els.selToastDur) this._els.selToastDur.value = String(p.toastDurationMs || 3600);
    if (this._els.selRetention) this._els.selRetention.value = String(p.maxStored || 100);
    if (this._els.selExpiry) this._els.selExpiry.value = String(p.defaultExpiryHours ?? 72);

    for (const [cat, el] of Object.entries(this._els.catChecks)) {
      if (el) el.checked = p.enabledCategories?.[cat] !== false;
    }

    // Browser capability matrix
    if (this._els.capWeb) this._els.capWeb.textContent = caps.webNotificationsApi ? `Supported (${caps.permission})` : 'Unsupported';
    if (this._els.capSw) this._els.capSw.textContent = caps.serviceWorkerNotifications ? 'Supported' : 'Unsupported';
    if (this._els.capPush) this._els.capPush.textContent = caps.pushApi ? 'API Present (No Static Push Server)' : 'Unsupported';
    if (this._els.capPwa) this._els.capPwa.textContent = caps.pwaStandalone ? 'Installed PWA' : 'Browser Tab';
    if (this._els.btnRequestBrowser) {
      this._els.btnRequestBrowser.disabled = !caps.webNotificationsApi || caps.permission === 'granted' || caps.permission === 'denied';
      this._els.btnRequestBrowser.textContent =
        caps.permission === 'granted'
          ? 'Permission Granted'
          : caps.permission === 'denied'
            ? 'Blocked in Browser Settings'
            : 'Request Browser Permission';
    }
  }

  _renderNotificationList() {
    const list = this._els.notifList;
    const empty = this._els.notifEmpty;
    if (!list) return;

    const items = this.notificationEngine.getNotifications({
      category: this._notifFilters.category,
      priority: this._notifFilters.priority,
      readState: this._notifFilters.readState,
      search: this._notifFilters.search,
    });

    list.replaceChildren();
    list.hidden = items.length === 0;
    if (empty) empty.hidden = items.length > 0;

    for (const item of items.slice(0, 60)) {
      const li = document.createElement('li');
      li.className = `da-history-item notif-card${item.read ? ' notif-card--read' : ' notif-card--unread'} notif-card--${String(item.priority || 'normal').toLowerCase()}`;

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const head = document.createElement('div');
      head.className = 'notif-card__head';

      const prio = document.createElement('span');
      prio.className = priorityBadgeClass(item.priority);
      prio.textContent = item.priority;

      const title = document.createElement('strong');
      title.textContent = item.occurrences > 1 ? `${item.title} (×${item.occurrences})` : item.title;

      head.append(prio, title);

      const meta = document.createElement('span');
      meta.textContent = `${item.group || item.category} · ${item.sourceModule} · ${formatShortTime(item.updatedAt || item.timestamp)}${item.read ? ' · Read' : ' · Unread'}`;

      const msg = document.createElement('p');
      msg.className = 'notif-card__msg';
      msg.textContent = item.message;

      info.append(head, msg, meta);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const readBtn = document.createElement('button');
      readBtn.type = 'button';
      readBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      readBtn.textContent = item.read ? 'Unread' : 'Read';
      readBtn.addEventListener('click', () => {
        if (item.read) this.notificationEngine.markAsUnread(item.id);
        else this.notificationEngine.markAsRead(item.id);
      });

      const detailsBtn = document.createElement('button');
      detailsBtn.type = 'button';
      detailsBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      detailsBtn.textContent = 'Details';
      detailsBtn.addEventListener('click', () => this._openNotificationDetails(item));

      const dismissBtn = document.createElement('button');
      dismissBtn.type = 'button';
      dismissBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      dismissBtn.textContent = 'Dismiss';
      dismissBtn.addEventListener('click', () => this.notificationEngine.dismissNotification(item.id));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.textContent = 'Delete';
      delBtn.addEventListener('click', () => this.notificationEngine.deleteNotification(item.id));

      actions.append(readBtn, detailsBtn, dismissBtn, delBtn);
      li.append(info, actions);
      list.appendChild(li);
    }
  }

  _openNotificationDetails(item) {
    this.notificationEngine.markAsRead(item.id);
    if (!this.modalManager) return;

    const wrap = document.createElement('div');
    const dl = document.createElement('dl');
    dl.className = 'diag-list';
    const rows = [
      ['Notification ID', item.id],
      ['Category / Group', `${item.category} (${item.group || item.category})`],
      ['Priority', item.priority],
      ['Source Module', item.sourceModule],
      ['Created', item.createdAt || item.timestamp],
      ['Expires', item.expiresAt || 'No expiration'],
      ['Occurrences', String(item.occurrences || 1)],
      ['Related Record', item.relatedRecordId || 'None'],
    ];
    for (const [label, val] of rows) {
      const row = document.createElement('div');
      row.className = 'diag-list__row';
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = String(val);
      row.append(dt, dd);
      dl.appendChild(row);
    }
    const p = document.createElement('p');
    p.style.marginTop = '10px';
    p.textContent = item.message;
    wrap.append(dl, p);

    this.modalManager.open({
      title: item.title,
      body: wrap,
      actions: [{ label: 'Close', variant: 'primary' }],
    });
  }

  _renderMissions(m) {
    const stats = m.stats || {};
    if (this._els.msnStatTotal) this._els.msnStatTotal.textContent = String(stats.total || 0);
    if (this._els.msnStatActive) this._els.msnStatActive.textContent = String(stats.active || 0);
    if (this._els.msnStatCompleted) this._els.msnStatCompleted.textContent = String(stats.completed || 0);
    if (this._els.msnStatProgress) this._els.msnStatProgress.textContent = `${stats.averageProgressPct || 0}%`;

    const allMissions = m.records || [];
    const filtered =
      this._missionStatusFilter === 'all'
        ? allMissions
        : allMissions.filter((rec) => rec.status === this._missionStatusFilter);

    if (this._els.msnList) {
      this._els.msnList.replaceChildren();
      this._els.msnList.hidden = filtered.length === 0;
      if (this._els.msnEmpty) this._els.msnEmpty.hidden = filtered.length > 0;

      for (const rec of filtered) {
        const li = document.createElement('li');
        li.className = `da-history-item${rec.id === m.selectedMissionId ? ' msn-item--selected' : ''}`;

        const info = document.createElement('div');
        info.className = 'da-history-item__info';
        const title = document.createElement('strong');
        title.textContent = `${rec.name} (${rec.progress?.progressPct ?? 0}%)`;
        const meta = document.createElement('span');
        meta.textContent = `${rec.id} · ${rec.status} · ${rec.priority} · ${rec.progress?.completedObjectives ?? 0}/${rec.progress?.totalObjectives ?? 0} objectives`;
        info.append(title, meta);

        const actions = document.createElement('div');
        actions.className = 'da-history-item__actions';
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
        openBtn.textContent = rec.id === m.selectedMissionId ? 'Selected' : 'Inspect';
        openBtn.addEventListener('click', () => this.missionManager.selectMission(rec.id));
        actions.appendChild(openBtn);

        li.append(info, actions);
        this._els.msnList.appendChild(li);
      }
    }

    // Selected mission detail inspector
    const selected = allMissions.find((rec) => rec.id === m.selectedMissionId) || null;
    if (this._els.msnDetailEmpty) this._els.msnDetailEmpty.hidden = Boolean(selected);
    if (this._els.msnDetailCard) this._els.msnDetailCard.hidden = !selected;

    if (selected) {
      if (this._els.msnDetailName) this._els.msnDetailName.textContent = `${selected.name} (${selected.id})`;
      if (this._els.msnDetailStatusBadge) this._els.msnDetailStatusBadge.textContent = selected.status.toUpperCase();
      if (this._els.msnDetailDesc) {
        this._els.msnDetailDesc.textContent = selected.description || 'No description provided.';
      }
      const pct = selected.progress?.progressPct ?? 0;
      if (this._els.msnDetailProgressBar) this._els.msnDetailProgressBar.style.width = `${pct}%`;
      if (this._els.msnDetailProgressText) {
        this._els.msnDetailProgressText.textContent = `${pct}% (${selected.progress?.completedObjectives ?? 0}/${selected.progress?.totalObjectives ?? 0} objectives completed)`;
      }
      if (this._els.msnDetailStatusSelect) this._els.msnDetailStatusSelect.value = selected.status;
      if (this._els.msnDetailPrioritySelect) this._els.msnDetailPrioritySelect.value = selected.priority;

      if (this._els.msnObjectivesList) {
        this._els.msnObjectivesList.replaceChildren();
        const objs = selected.objectives || [];
        this._els.msnObjectivesList.hidden = objs.length === 0;
        if (this._els.msnObjectivesEmpty) this._els.msnObjectivesEmpty.hidden = objs.length > 0;

        for (const obj of objs) {
          const li = document.createElement('li');
          li.className = 'da-history-item';

          const info = document.createElement('div');
          info.className = 'da-history-item__info';
          const title = document.createElement('strong');
          title.textContent = obj.title;
          const meta = document.createElement('span');
          meta.textContent = `${obj.id} · ${obj.status} · Updated ${formatShortTime(obj.updatedAt)}`;
          info.append(title, meta);

          const actions = document.createElement('div');
          actions.className = 'da-history-item__actions';

          const statusSel = document.createElement('select');
          statusSel.className = 'hud-select hud-select--compact';
          statusSel.setAttribute('aria-label', `Status for ${obj.title}`);
          for (const st of Object.values(OBJECTIVE_STATUSES)) {
            const opt = document.createElement('option');
            opt.value = st;
            opt.textContent = st;
            opt.selected = st === obj.status;
            statusSel.appendChild(opt);
          }
          statusSel.addEventListener('change', (e) => {
            void this.missionManager.updateObjectiveStatus(selected.id, obj.id, e.target.value);
          });
          actions.appendChild(statusSel);

          li.append(info, actions);
          this._els.msnObjectivesList.appendChild(li);
        }
      }
    }

    // Refresh timeline mission filter dropdown cleanly
    if (this._els.mtlMissionFilter) {
      const prevVal = this._timelineFilters.missionId;
      this._els.mtlMissionFilter.replaceChildren();
      const allOpt = document.createElement('option');
      allOpt.value = 'all';
      allOpt.textContent = 'All Missions';
      this._els.mtlMissionFilter.appendChild(allOpt);

      for (const rec of allMissions) {
        const opt = document.createElement('option');
        opt.value = rec.id;
        opt.textContent = `${rec.name} (${rec.id})`;
        this._els.mtlMissionFilter.appendChild(opt);
      }
      this._els.mtlMissionFilter.value = allMissions.some((r) => r.id === prevVal) ? prevVal : 'all';
    }
  }

  _renderTimeline() {
    const list = this._els.mtlList;
    const empty = this._els.mtlEmpty;
    if (!list) return;

    const entries = this.missionManager.getTimeline(this._timelineFilters);
    list.replaceChildren();
    list.hidden = entries.length === 0;
    if (empty) empty.hidden = entries.length > 0;

    for (const entry of entries.slice(0, 60)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';
      const title = document.createElement('strong');
      title.textContent = `[${entry.category}] ${entry.missionName}`;
      const desc = document.createElement('span');
      desc.textContent = `${entry.summary} · ${formatShortTime(entry.timestamp)}`;
      info.append(title, desc);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';
      if (this.missionManager.getMission(entry.missionId)) {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        jumpBtn.textContent = 'Open Mission';
        jumpBtn.addEventListener('click', () => {
          this.missionManager.selectMission(entry.missionId);
          this._els.msnSection?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
        });
        actions.appendChild(jumpBtn);
      }

      li.append(info, actions);
      list.appendChild(li);
    }
  }

  destroy() {
    for (const off of this._unbinds) off();
    this._unbinds = [];
  }
}
