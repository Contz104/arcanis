/**
 * ARCANIS — The Arcane Vision Engine
 * Real-Time Intelligence Dashboard View Controller (Phase 02 — Milestone 03)
 *
 * Renders the dedicated Intelligence Dashboard, Reusable Information Panels
 * across all 8 widgets, Widget Layout Manager controls, Dynamic HUD preferences,
 * Processing Performance & Category Visualizations, Notification Center, and
 * Information Timeline. Uses targeted event-driven updates and clean teardown.
 */

import {
  NOTIFICATION_CATEGORIES,
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { InformationPanel } from './info-panel.js';
import {
  createActivitySummary,
  createFrequencyBarChart,
  createLineChart,
  createProgressIndicator,
} from './visualizations.js';

export const MODULE_META = Object.freeze({
  name: 'IntelligenceDashboardView',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

export class IntelligenceDashboardView {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   realtimeEngine: import('../intelligence/realtime-data-engine.js').RealTimeDataEngine,
   *   widgetManager: import('../intelligence/widget-manager.js').InformationWidgetManager,
   *   notificationCenter: import('../intelligence/notification-center.js').NotificationCenter,
   *   informationTimeline: import('../intelligence/information-timeline.js').InformationTimeline,
   *   dynamicHud: import('./dynamic-hud.js').DynamicHUD,
   *   modalManager?: import('./modal-manager.js').ModalManager | null,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    realtimeEngine,
    widgetManager,
    notificationCenter,
    informationTimeline,
    dynamicHud,
    modalManager = null,
    onConfirmAction = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.realtimeEngine = realtimeEngine;
    this.widgetManager = widgetManager;
    this.notificationCenter = notificationCenter;
    this.informationTimeline = informationTimeline;
    this.dynamicHud = dynamicHud;
    this.modalManager = modalManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    /** @type {Map<string, InformationPanel>} */
    this._panels = new Map();
    this._lastLayoutKey = '';
    this._notifCategoryFilter = 'all';
    this._timelineModuleFilter = 'all';
    this._timelineCategoryFilter = 'all';
    this._unsubs = [];
    this._domCleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // Real-Time Control Bar
      statusBadge: document.getElementById('rt-status-badge'),
      eventsCount: document.getElementById('rt-events-count'),
      activeModulesCount: document.getElementById('rt-active-modules-count'),
      unreadCount: document.getElementById('rt-unread-count'),
      lastUpdated: document.getElementById('rt-last-updated'),
      pauseBtn: document.getElementById('btn-rt-toggle-pause'),
      intervalSelect: document.getElementById('select-rt-interval'),
      hudVisibleToggle: document.getElementById('btn-hud-toggle-visible'),
      hudDensitySelect: document.getElementById('select-hud-density'),
      hudElementCheckboxes: Array.from(document.querySelectorAll('[data-hud-element]')),

      // Widget Manager Controls & Grid
      widgetCustomizeToggle: document.getElementById('btn-widget-customize'),
      widgetCustomizerPanel: document.getElementById('widget-customizer-panel'),
      widgetCatalogList: document.getElementById('widget-catalog-list'),
      restoreLayoutBtn: document.getElementById('btn-widget-restore-default'),
      widgetGrid: document.getElementById('intel-widget-grid'),
      widgetEmptyState: document.getElementById('intel-widget-empty'),

      // Real-Time Visualization Panel
      vizPerfContainer: document.getElementById('rt-viz-performance'),
      vizCategoryContainer: document.getElementById('rt-viz-categories'),

      // Notification Center
      notifCategorySelect: document.getElementById('select-notif-category'),
      notifUnreadBadge: document.getElementById('notif-center-unread'),
      notifMarkAllBtn: document.getElementById('btn-notif-mark-all'),
      notifClearBtn: document.getElementById('btn-notif-clear'),
      notifPrefsToggle: document.getElementById('btn-notif-prefs-toggle'),
      notifPrefsPanel: document.getElementById('notif-prefs-panel'),
      notifPrefsGrid: document.getElementById('notif-prefs-grid'),
      notifList: document.getElementById('notif-center-list'),
      notifEmpty: document.getElementById('notif-center-empty'),

      // Information Timeline
      timelineModuleSelect: document.getElementById('select-timeline-module'),
      timelineCategorySelect: document.getElementById('select-timeline-category'),
      timelineClearBtn: document.getElementById('btn-timeline-clear'),
      timelineList: document.getElementById('info-timeline-list'),
      timelineEmpty: document.getElementById('info-timeline-empty'),
    };

    this._bindDomEvents();
    this._bindRealtimeSubscriptions();
    this.render(this.stateManager.getState());
  }

  /**
   * Targeted render triggered by state/event updates.
   * Respects pause state for non-essential visual churn while keeping controls accurate.
   * @param {object} state
   */
  render(state) {
    if (!this.elements.widgetGrid) return;
    const rt = state.realtime;
    if (!rt) return;

    this._renderControlBar(rt);
    this._renderWidgetCustomizer();
    this._renderNotifications(rt);
    this._renderTimeline(rt);

    if (!rt.paused) {
      this._renderWidgets(state, rt);
      this._renderVisualizations(state, rt);
    }
  }

  /**
   * Scroll smoothly to the Notification Center panel inside the Intelligence view.
   */
  focusNotifications() {
    const el = document.getElementById('notif-center-heading');
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  /**
   * Remove all DOM listeners and EventManager/RealTimeDataEngine subscriptions cleanly.
   */
  destroy() {
    for (const off of this._domCleanups) off();
    for (const unsub of this._unsubs) unsub();
    this._domCleanups = [];
    this._unsubs = [];
    this._panels.clear();
  }

  _bindDomEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._domCleanups.push(() => el.removeEventListener(evt, fn));
    };

    on(this.elements.pauseBtn, 'click', () => {
      const paused = !this.stateManager.getSlice('realtime').paused;
      this.realtimeEngine.setPaused(paused);
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: paused ? 'Non-essential visual updates paused.' : 'Real-time visual updates resumed.',
        variant: paused ? 'warn' : 'cyan',
      });
    });

    on(this.elements.intervalSelect, 'change', (e) => {
      this.realtimeEngine.setUpdateInterval(Number(e.target.value));
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: `Real-time update interval set to ${e.target.value}ms.`,
        variant: 'cyan',
      });
    });

    on(this.elements.hudVisibleToggle, 'click', () => {
      const next = !this.dynamicHud.getPreferences().visible;
      this.dynamicHud.updatePreferences({ visible: next });
    });

    on(this.elements.hudDensitySelect, 'change', (e) => {
      this.dynamicHud.updatePreferences({ density: e.target.value });
    });

    for (const cb of this.elements.hudElementCheckboxes) {
      on(cb, 'change', () => {
        const key = cb.dataset.hudElement;
        if (!key) return;
        this.dynamicHud.updatePreferences({ elements: { [key]: cb.checked } });
      });
    }

    on(this.elements.widgetCustomizeToggle, 'click', () => {
      if (!this.elements.widgetCustomizerPanel) return;
      const nextHidden = !this.elements.widgetCustomizerPanel.hidden;
      this.elements.widgetCustomizerPanel.hidden = nextHidden;
      this.elements.widgetCustomizeToggle.setAttribute('aria-expanded', String(!nextHidden));
    });

    on(this.elements.restoreLayoutBtn, 'click', () => {
      this.widgetManager.restoreDefaultLayout();
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Intelligence Dashboard layout restored to default.',
        variant: 'cyan',
      });
    });

    on(this.elements.notifCategorySelect, 'change', (e) => {
      this._notifCategoryFilter = e.target.value;
      this._renderNotifications(this.stateManager.getSlice('realtime'));
    });

    on(this.elements.notifMarkAllBtn, 'click', () => {
      this.notificationCenter.markAllAsRead();
    });

    on(this.elements.notifClearBtn, 'click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Notification History?',
          message: 'All notifications currently listed in the Notification Center will be removed.',
          confirmLabel: 'Clear Notifications',
          onConfirm: () => this.notificationCenter.clearHistory(),
        });
      } else {
        this.notificationCenter.clearHistory();
      }
    });

    on(this.elements.notifPrefsToggle, 'click', () => {
      if (!this.elements.notifPrefsPanel) return;
      this.elements.notifPrefsPanel.hidden = !this.elements.notifPrefsPanel.hidden;
    });

    on(this.elements.timelineModuleSelect, 'change', (e) => {
      this._timelineModuleFilter = e.target.value;
      this._renderTimeline(this.stateManager.getSlice('realtime'));
    });

    on(this.elements.timelineCategorySelect, 'change', (e) => {
      this._timelineCategoryFilter = e.target.value;
      this._renderTimeline(this.stateManager.getSlice('realtime'));
    });

    on(this.elements.timelineClearBtn, 'click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Information Timeline?',
          message: 'This will remove stored chronological event records from IndexedDB (information_timeline).',
          confirmLabel: 'Clear Timeline',
          onConfirm: () => this.informationTimeline.clearHistory(),
        });
      } else {
        void this.informationTimeline.clearHistory();
      }
    });
  }

  _bindRealtimeSubscriptions() {
    this._unsubs.push(
      this.realtimeEngine.subscribe(() => {
        const state = this.stateManager.getState();
        this._renderWidgets(state, state.realtime);
        this._renderVisualizations(state, state.realtime);
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, () => {
        const state = this.stateManager.getState();
        this._renderControlBar(state.realtime);
        this._renderWidgetCustomizer();
        this._renderWidgets(state, state.realtime);
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_CREATED, () => {
        this._renderNotifications(this.stateManager.getSlice('realtime'));
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_NOTIFICATION_READ, () => {
        this._renderNotifications(this.stateManager.getSlice('realtime'));
      })
    );

    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_TIMELINE_UPDATED, () => {
        this._renderTimeline(this.stateManager.getSlice('realtime'));
      })
    );
  }

  _renderControlBar(rt) {
    if (this.elements.statusBadge) {
      this.elements.statusBadge.textContent = rt.paused ? 'UPDATES PAUSED' : 'LIVE EVENT STREAM';
      this.elements.statusBadge.className = `hud-status ${rt.paused ? 'hud-status--warn' : 'hud-status--ready'}`;
    }
    if (this.elements.eventsCount) {
      this.elements.eventsCount.textContent = String(rt.eventsProcessed || 0);
    }
    if (this.elements.activeModulesCount) {
      this.elements.activeModulesCount.textContent = String(rt.categories?.system?.activeModules ?? 0);
    }
    if (this.elements.unreadCount) {
      this.elements.unreadCount.textContent = String(rt.notifications?.unreadCount ?? 0);
    }
    if (this.elements.lastUpdated) {
      this.elements.lastUpdated.textContent = rt.lastUpdatedAt
        ? new Date(rt.lastUpdatedAt).toLocaleTimeString()
        : '—';
    }
    if (this.elements.pauseBtn) {
      this.elements.pauseBtn.textContent = rt.paused ? 'Resume Updates' : 'Pause Updates';
      this.elements.pauseBtn.setAttribute('aria-pressed', String(Boolean(rt.paused)));
    }
    if (this.elements.intervalSelect) {
      this.elements.intervalSelect.value = String(rt.updateIntervalMs ?? 250);
    }

    const hudPrefs = this.dynamicHud.getPreferences();
    if (this.elements.hudVisibleToggle) {
      this.elements.hudVisibleToggle.textContent = hudPrefs.visible ? 'HUD: Visible' : 'HUD: Hidden';
      this.elements.hudVisibleToggle.setAttribute('aria-pressed', String(hudPrefs.visible));
    }
    if (this.elements.hudDensitySelect) {
      this.elements.hudDensitySelect.value = hudPrefs.density;
    }
    for (const cb of this.elements.hudElementCheckboxes) {
      const key = cb.dataset.hudElement;
      if (key && typeof hudPrefs.elements[key] === 'boolean') {
        cb.checked = hudPrefs.elements[key];
      }
    }
  }

  _renderWidgetCustomizer() {
    const list = this.elements.widgetCatalogList;
    if (!list) return;

    const catalog = this.widgetManager.getCatalog();
    list.replaceChildren();

    for (const w of catalog) {
      const row = document.createElement('div');
      row.className = 'widget-custom-row';

      const meta = document.createElement('div');
      meta.className = 'widget-custom-row__info';
      const title = document.createElement('strong');
      title.textContent = w.title;
      const cat = document.createElement('span');
      cat.textContent = `${w.category} · ${w.added ? (w.enabled && w.visible ? 'Visible' : 'Hidden') : 'Removed'}`;
      meta.append(title, cat);

      const controls = document.createElement('div');
      controls.className = 'widget-custom-row__actions';

      if (!w.added) {
        const addBtn = document.createElement('button');
        addBtn.type = 'button';
        addBtn.className = 'hud-btn hud-btn--primary hud-btn--sm';
        addBtn.textContent = 'Add';
        addBtn.addEventListener('click', () => this.widgetManager.addWidget(w.id));
        controls.appendChild(addBtn);
      } else {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `hud-btn ${w.enabled && w.visible ? 'hud-btn--secondary' : 'hud-btn--ghost'} hud-btn--sm`;
        toggleBtn.textContent = w.enabled && w.visible ? 'Hide' : 'Show';
        toggleBtn.addEventListener('click', () => {
          const next = !(w.enabled && w.visible);
          this.widgetManager.setWidgetEnabled(w.id, next);
          this.widgetManager.setWidgetVisible(w.id, next);
        });

        const remBtn = document.createElement('button');
        remBtn.type = 'button';
        remBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        remBtn.textContent = 'Remove';
        remBtn.addEventListener('click', () => this.widgetManager.removeWidget(w.id));

        controls.append(toggleBtn, remBtn);
      }

      row.append(meta, controls);
      list.appendChild(row);
    }
  }

  _renderWidgets(state, rt) {
    const visibleWidgets = this.widgetManager.getVisibleWidgets();
    const layoutKey = visibleWidgets.map((w) => `${w.id}:${w.collapsed}`).join('|');

    if (visibleWidgets.length === 0) {
      this.elements.widgetGrid.hidden = true;
      if (this.elements.widgetEmptyState) this.elements.widgetEmptyState.hidden = false;
      this._lastLayoutKey = '';
      return;
    }

    this.elements.widgetGrid.hidden = false;
    if (this.elements.widgetEmptyState) this.elements.widgetEmptyState.hidden = true;

    // Rebuild grid ordering only when widget list/order changes
    if (layoutKey !== this._lastLayoutKey) {
      this._lastLayoutKey = layoutKey;
      this.elements.widgetGrid.replaceChildren();

      for (const w of visibleWidgets) {
        let panel = this._panels.get(w.id);
        if (!panel) {
          panel = new InformationPanel({
            id: w.id,
            title: w.title,
            category: w.category,
            source: w.source,
            description: w.description,
            type: w.type,
            collapsed: w.collapsed,
            eventManager: this.eventManager,
            onToggleCollapse: (id, collapsed) => this.widgetManager.setWidgetCollapsed(id, collapsed),
            onMove: (id, dir) => this.widgetManager.reorderWidget(id, dir),
            onRemove: (id) => this.widgetManager.removeWidget(id),
          });
          this._panels.set(w.id, panel);
        } else {
          panel.setCollapsed(w.collapsed);
        }
        this.elements.widgetGrid.appendChild(panel.mount());
      }
    }

    // Update each visible panel in place with real current data
    for (const w of visibleWidgets) {
      const panel = this._panels.get(w.id);
      if (!panel) continue;
      panel.update(this._buildWidgetPayload(w.id, state, rt));
    }
  }

  _buildWidgetPayload(widgetId, state, rt) {
    const cats = rt.categories || {};
    const now = rt.lastUpdatedAt;

    switch (widgetId) {
      case 'system-status': {
        const s = cats.system || {};
        return {
          status: s.status || SERVICE_STATUS.INITIALIZING,
          lastUpdated: s.updatedAt || now,
          type: 'status',
          value: [
            { label: 'Core Readiness', value: s.status || SERVICE_STATUS.INITIALIZING, variant: s.online ? 'ready' : 'error' },
            { label: 'Active Modules', value: `${s.activeModules ?? 0} Active`, variant: 'cyan' },
            { label: 'PWA / Cache', value: `${s.cachedAssets ?? 0} Cached`, variant: 'warn' },
            { label: 'Storage Layer', value: s.storageMode || 'Checking', variant: 'cyan' },
          ],
        };
      }

      case 'camera-status': {
        const c = cats.camera || {};
        return {
          status: c.status || SERVICE_STATUS.NOT_CONNECTED,
          lastUpdated: c.updatedAt || now,
          type: 'status',
          value: [
            { label: 'Stream State', value: c.status || SERVICE_STATUS.NOT_CONNECTED, variant: c.active ? 'ready' : 'muted' },
            { label: 'Facing Mode', value: c.facingMode === 'environment' ? 'Back (environment)' : 'Front (user)', variant: 'cyan' },
            { label: 'Actual Resolution', value: c.resolutionLabel || 'Standby', variant: c.active ? 'warn' : 'muted' },
            { label: 'Track Status', value: c.trackStatus || 'inactive', variant: c.active ? 'ready' : 'muted' },
          ],
        };
      }

      case 'visual-recognition': {
        const r = cats.recognition || {};
        return {
          status: r.status || RECOGNITION_STATUSES.IDLE,
          lastUpdated: r.updatedAt || now,
          type: 'recognition',
          value: {
            metrics: [
              { label: 'Model Status', value: r.modelStatus || SERVICE_STATUS.UNAVAILABLE, variant: r.modelStatus === SERVICE_STATUS.READY ? 'ready' : 'warn' },
              { label: 'Detected Objects', value: String(r.objectCount ?? 0), variant: r.objectCount > 0 ? 'cyan' : 'muted' },
              { label: 'Last Inference', value: r.lastProcessingMs ? `${r.lastProcessingMs}ms` : '—', variant: 'warn' },
              { label: 'Stored Sessions', value: String(r.historyCount ?? 0), variant: 'cyan' },
            ],
            categories: r.categories || [],
            emptyNote: 'No detected objects in current session. Start camera recognition or upload an image in the Vision tab.',
          },
        };
      }

      case 'data-analysis': {
        const a = cats.analysis || {};
        const completionPct =
          a.totalTasks > 0 ? Math.round((a.completedTasks / a.totalTasks) * 100) : null;
        return {
          status: a.completedTasks > 0 ? SERVICE_STATUS.READY : 'IDLE',
          description: a.latestSummary || 'No analysis executed in this session yet.',
          lastUpdated: a.updatedAt || now,
          type: 'number',
          value: [
            { label: 'Total Tasks', value: String(a.totalTasks ?? 0), variant: 'cyan' },
            { label: 'Completed', value: String(a.completedTasks ?? 0), variant: a.completedTasks > 0 ? 'ready' : 'muted' },
            { label: 'Failed', value: String(a.failedTasks ?? 0), variant: a.failedTasks > 0 ? 'error' : 'muted' },
            { label: 'Success Rate', value: completionPct !== null ? `${completionPct}%` : '—', variant: 'warn' },
          ],
        };
      }

      case 'processing-performance': {
        const p = cats.performance || {};
        const providerPct =
          p.providersRegistered > 0
            ? Math.round((p.providersAvailable / p.providersRegistered) * 100)
            : null;
        return {
          status: p.localEngineStatus || SERVICE_STATUS.INITIALIZING,
          lastUpdated: p.updatedAt || now,
          type: 'chart',
          value: {
            heading: 'Measured Processing Latency (ms)',
            unit: 'ms',
            metrics: [
              { label: 'Profile', value: String(p.profileId || 'balanced').toUpperCase(), variant: 'warn' },
              { label: 'Avg Latency', value: p.averageLatencyMs !== null && p.averageLatencyMs !== undefined ? `${p.averageLatencyMs}ms` : '—', variant: 'cyan' },
              { label: 'Fallbacks', value: String(p.fallbackCount ?? 0), variant: 'warn' },
            ],
            progress: {
              label: `Free-Policy Providers Available (${p.providersAvailable ?? 0}/${p.providersRegistered ?? 0})`,
              value: providerPct,
              max: 100,
              unit: '%',
              variant: 'gold',
            },
            points: (p.latencyHistory || []).map((pt) => ({ label: pt.label, value: pt.durationMs })),
          },
        };
      }

      case 'recent-notifications': {
        const items = (rt.notifications?.items || []).slice(0, 5);
        return {
          status: (rt.notifications?.unreadCount || 0) > 0 ? `${rt.notifications.unreadCount} UNREAD` : 'CLEAR',
          lastUpdated: items[0]?.timestamp || now,
          type: 'list',
          value: items.map((n) => ({
            title: `[${n.category}] ${n.title}`,
            detail: n.description,
          })),
        };
      }

      case 'module-activity': {
        const rows = (cats.modules || []).map((m) => ({
          Module: m.module,
          Status: m.status,
          'Last Event': m.lastEvent,
        }));
        return {
          status: SERVICE_STATUS.READY,
          lastUpdated: now,
          type: 'table',
          value: {
            columns: ['Module', 'Status', 'Last Event'],
            rows,
          },
        };
      }

      case 'information-summary': {
        const sum = cats.summary || {};
        return {
          status: SERVICE_STATUS.READY,
          lastUpdated: now,
          type: 'text',
          value: sum.headline || 'Awaiting live telemetry from ARCANIS modules…',
        };
      }

      default:
        return { status: 'IDLE', value: null, lastUpdated: now };
    }
  }

  _renderVisualizations(state, rt) {
    if (this.elements.vizPerfContainer) {
      this.elements.vizPerfContainer.replaceChildren();
      const latencyPoints = (rt.latencyHistory || []).map((pt) => ({
        label: pt.label,
        value: pt.durationMs,
      }));
      this.elements.vizPerfContainer.appendChild(
        createLineChart(latencyPoints, {
          heading: 'Real-Time Local Processing Latency (ms)',
          unit: 'ms',
        })
      );

      const a = rt.categories?.analysis || {};
      const completionVal = a.totalTasks > 0 ? Math.round((a.completedTasks / a.totalTasks) * 100) : null;
      this.elements.vizPerfContainer.appendChild(
        createProgressIndicator({
          label: 'Local Analysis Task Completion',
          value: completionVal,
          max: 100,
          unit: '%',
          variant: 'cyan',
        })
      );
    }

    if (this.elements.vizCategoryContainer) {
      this.elements.vizCategoryContainer.replaceChildren();

      // Category distribution across Timeline / Notification events (genuine data only)
      const entries = rt.timeline?.entries || [];
      const catCounts = new Map();
      for (const e of entries) {
        catCounts.set(e.category, (catCounts.get(e.category) || 0) + 1);
      }
      const total = entries.length || 1;
      const barItems = Array.from(catCounts.entries())
        .map(([label, count]) => ({
          label,
          count,
          percentage: Math.round((count / total) * 100),
        }))
        .sort((a, b) => b.count - a.count);

      this.elements.vizCategoryContainer.appendChild(
        createFrequencyBarChart(barItems, 'Recorded Event Category Distribution')
      );

      const summaryChips = [
        { label: 'Events', count: rt.eventsProcessed || 0, variant: 'cyan' },
        { label: 'Deduped', count: rt.duplicatesSkipped || 0, variant: 'purple' },
        { label: 'Timeline', count: entries.length, variant: 'warn' },
        { label: 'Unread', count: rt.notifications?.unreadCount || 0, variant: (rt.notifications?.unreadCount || 0) > 0 ? 'warn' : 'muted' },
      ];
      this.elements.vizCategoryContainer.appendChild(
        createActivitySummary(summaryChips, 'Session Intelligence Activity')
      );
    }
  }

  _renderNotifications(rt) {
    if (!this.elements.notifList) return;

    const unread = rt.notifications?.unreadCount || 0;
    if (this.elements.notifUnreadBadge) {
      this.elements.notifUnreadBadge.textContent = `${unread} UNREAD`;
      this.elements.notifUnreadBadge.className = `hud-status ${unread > 0 ? 'hud-status--warn' : 'hud-status--muted'}`;
    }

    // Render preference category toggles
    if (this.elements.notifPrefsGrid) {
      const prefs = this.notificationCenter.getPreferences();
      this.elements.notifPrefsGrid.replaceChildren();
      for (const cat of Object.values(NOTIFICATION_CATEGORIES)) {
        const label = document.createElement('label');
        label.className = 'hud-check-pill';
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = prefs.enabledCategories[cat] !== false;
        cb.addEventListener('change', () => {
          this.notificationCenter.updatePreferences({
            enabledCategories: { [cat]: cb.checked },
          });
        });
        const span = document.createElement('span');
        span.textContent = cat;
        label.append(cb, span);
        this.elements.notifPrefsGrid.appendChild(label);
      }
    }

    const filtered = this.notificationCenter.getNotifications({
      category: this._notifCategoryFilter,
    });

    this.elements.notifList.replaceChildren();
    if (filtered.length === 0) {
      this.elements.notifList.hidden = true;
      if (this.elements.notifEmpty) this.elements.notifEmpty.hidden = false;
      return;
    }

    this.elements.notifList.hidden = false;
    if (this.elements.notifEmpty) this.elements.notifEmpty.hidden = true;

    for (const item of filtered.slice(0, 25)) {
      const li = document.createElement('li');
      li.className = `notif-item notif-item--${item.severity}${item.read ? ' is-read' : ' is-unread'}`;

      const info = document.createElement('div');
      info.className = 'notif-item__info';

      const top = document.createElement('div');
      top.className = 'notif-item__top';

      const catBadge = document.createElement('span');
      catBadge.className = 'hud-activity-item__tag';
      catBadge.textContent = item.category;

      const title = document.createElement('strong');
      title.className = 'notif-item__title';
      title.textContent = item.title;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(item.timestamp).toLocaleTimeString();

      top.append(catBadge, title, time);

      const desc = document.createElement('p');
      desc.className = 'notif-item__desc';
      desc.textContent = `${item.description} (${item.sourceModule})`;

      info.append(top, desc);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      if (!item.read) {
        const readBtn = document.createElement('button');
        readBtn.type = 'button';
        readBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
        readBtn.textContent = 'Read';
        readBtn.addEventListener('click', () => this.notificationCenter.markAsRead(item.id));
        actions.appendChild(readBtn);
      }

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      delBtn.setAttribute('aria-label', `Delete notification ${item.title}`);
      delBtn.textContent = '✕';
      delBtn.addEventListener('click', () => this.notificationCenter.deleteNotification(item.id));
      actions.appendChild(delBtn);

      li.append(info, actions);
      this.elements.notifList.appendChild(li);
    }
  }

  _renderTimeline() {
    if (!this.elements.timelineList) return;

    // Populate dynamic filter dropdowns safely preserving user selection
    this._syncFilterSelect(
      this.elements.timelineModuleSelect,
      'All Modules',
      this.informationTimeline.getAvailableModules(),
      this._timelineModuleFilter
    );
    this._syncFilterSelect(
      this.elements.timelineCategorySelect,
      'All Categories',
      this.informationTimeline.getAvailableCategories(),
      this._timelineCategoryFilter
    );

    const entries = this.informationTimeline.getEntries({
      module: this._timelineModuleFilter,
      category: this._timelineCategoryFilter,
    });

    this.elements.timelineList.replaceChildren();
    if (entries.length === 0) {
      this.elements.timelineList.hidden = true;
      if (this.elements.timelineEmpty) this.elements.timelineEmpty.hidden = false;
      return;
    }

    this.elements.timelineList.hidden = false;
    if (this.elements.timelineEmpty) this.elements.timelineEmpty.hidden = true;

    for (const entry of entries.slice(0, 30)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const modTag = document.createElement('span');
      modTag.className = 'hud-activity-item__tag';
      modTag.textContent = entry.module;

      const catTag = document.createElement('span');
      catTag.className = 'hud-status hud-status--purple';
      catTag.textContent = entry.category;

      const title = document.createElement('strong');
      title.textContent = entry.title;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = new Date(entry.timestamp).toLocaleTimeString();

      top.append(modTag, catTag, title, time);

      const summary = document.createElement('p');
      summary.className = 'da-history-item__summary';
      summary.textContent = entry.summary;

      info.append(top, summary);

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const detailsBtn = document.createElement('button');
      detailsBtn.type = 'button';
      detailsBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      detailsBtn.textContent = 'Details';
      detailsBtn.addEventListener('click', () => this._openTimelineModal(entry));
      actions.appendChild(detailsBtn);

      li.append(info, actions);
      this.elements.timelineList.appendChild(li);
    }
  }

  _syncFilterSelect(selectEl, allLabel, options, selectedValue) {
    if (!selectEl) return;
    const desired = ['all', ...options];
    const current = Array.from(selectEl.options).map((o) => o.value);
    if (desired.join('|') === current.join('|')) {
      selectEl.value = desired.includes(selectedValue) ? selectedValue : 'all';
      return;
    }

    selectEl.replaceChildren();
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = allLabel;
    selectEl.appendChild(allOpt);

    for (const val of options) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = val;
      selectEl.appendChild(opt);
    }
    selectEl.value = desired.includes(selectedValue) ? selectedValue : 'all';
  }

  _openTimelineModal(entry) {
    if (!this.modalManager) return;
    const container = document.createElement('div');

    const p = document.createElement('p');
    p.textContent = entry.summary;
    container.appendChild(p);

    const pre = document.createElement('pre');
    pre.className = 'intel-task-output';
    pre.textContent = JSON.stringify(
      {
        id: entry.id,
        timestamp: entry.timestamp,
        module: entry.module,
        category: entry.category,
        eventName: entry.eventName,
        details: entry.details,
      },
      null,
      2
    );
    container.appendChild(pre);

    this.modalManager.open({
      title: `Timeline Event — ${entry.title}`,
      content: container,
      actions: [{ label: 'Close', variant: 'primary' }],
    });
  }
}
