/**
 * ARCANIS — The Arcane Vision Engine
 * Reusable Dynamic Information Panel System (Phase 02 — Milestone 03)
 *
 * Renders a standardized, XSS-safe, expandable/collapsible HUD panel supporting
 * 8 information types: text, number, percentage, status, list, table, chart,
 * and recognition summaries. Updates in place without full-page re-renders.
 */

import { SYSTEM_EVENTS } from '../utils/constants.js';
import {
  createFrequencyBarChart,
  createLineChart,
  createProgressIndicator,
  createStructuredTable,
  createSummaryCards,
} from './visualizations.js';

export const MODULE_META = Object.freeze({
  name: 'InformationPanel',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

function formatTimestamp(iso) {
  if (!iso || iso === '—') return '—';
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return String(iso);
  }
}

function statusToVariant(status) {
  const s = String(status || '').toUpperCase();
  if (s === 'READY' || s === 'LIVE' || s === 'RUNNING' || s === 'ONLINE' || s === 'MODEL READY') {
    return 'ready';
  }
  if (s === 'ERROR' || s === 'DENIED' || s === 'OFFLINE' || s === 'FAILED') {
    return 'error';
  }
  if (s === 'PAUSED' || s === 'INITIALIZING' || s === 'LOADING MODEL' || s === 'DEGRADED' || s === 'WARNING') {
    return 'warn';
  }
  if (s === 'IDLE' || s === 'STANDBY') {
    return 'cyan';
  }
  return 'muted';
}

export class InformationPanel {
  /**
   * @param {{
   *   id: string,
   *   title: string,
   *   category: string,
   *   source: string,
   *   description?: string,
   *   type?: 'text' | 'number' | 'percentage' | 'status' | 'list' | 'table' | 'chart' | 'recognition',
   *   collapsed?: boolean,
   *   eventManager?: import('../core/event-manager.js').EventManager | null,
   *   onToggleCollapse?: (id: string, collapsed: boolean) => void,
   *   onMove?: (id: string, direction: 'up' | 'down') => void,
   *   onRemove?: (id: string) => void,
   * }} config
   */
  constructor(config) {
    this.id = config.id;
    this.title = config.title;
    this.category = config.category || 'System';
    this.source = config.source || 'ARCANIS';
    this.description = config.description || '';
    this.type = config.type || 'text';
    this.collapsed = Boolean(config.collapsed);
    this.eventManager = config.eventManager || null;
    this.onToggleCollapse = config.onToggleCollapse || null;
    this.onMove = config.onMove || null;
    this.onRemove = config.onRemove || null;

    this.el = null;
    this._els = {};
    this._lastSignature = '';
  }

  /**
   * Construct and return the panel's root DOM element.
   */
  mount() {
    if (this.el) return this.el;

    const article = document.createElement('article');
    article.className = 'info-panel';
    article.dataset.panelId = this.id;
    article.dataset.collapsed = String(this.collapsed);

    // Header
    const header = document.createElement('header');
    header.className = 'info-panel__header';

    const titleGroup = document.createElement('div');
    titleGroup.className = 'info-panel__titles';

    const cat = document.createElement('span');
    cat.className = 'info-panel__category';
    cat.textContent = this.category;

    const titleEl = document.createElement('h3');
    titleEl.className = 'info-panel__title';
    titleEl.textContent = this.title;

    titleGroup.append(cat, titleEl);

    const actions = document.createElement('div');
    actions.className = 'info-panel__actions';

    const statusBadge = document.createElement('span');
    statusBadge.className = 'hud-status hud-status--muted';
    const dot = document.createElement('span');
    dot.className = 'hud-status__dot';
    dot.setAttribute('aria-hidden', 'true');
    const statusText = document.createElement('span');
    statusText.textContent = 'IDLE';
    statusBadge.append(dot, statusText);
    actions.appendChild(statusBadge);

    if (typeof this.onMove === 'function') {
      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'info-panel__ctrl-btn';
      upBtn.title = `Move ${this.title} up`;
      upBtn.setAttribute('aria-label', `Move ${this.title} up`);
      upBtn.textContent = '↑';
      upBtn.addEventListener('click', () => this.onMove(this.id, 'up'));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'info-panel__ctrl-btn';
      downBtn.title = `Move ${this.title} down`;
      downBtn.setAttribute('aria-label', `Move ${this.title} down`);
      downBtn.textContent = '↓';
      downBtn.addEventListener('click', () => this.onMove(this.id, 'down'));

      actions.append(upBtn, downBtn);
    }

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'info-panel__ctrl-btn';
    toggleBtn.setAttribute('aria-expanded', String(!this.collapsed));
    toggleBtn.setAttribute('aria-label', `${this.collapsed ? 'Expand' : 'Collapse'} ${this.title}`);
    toggleBtn.textContent = this.collapsed ? '+' : '−';
    toggleBtn.addEventListener('click', () => {
      this.setCollapsed(!this.collapsed);
    });
    actions.appendChild(toggleBtn);

    if (typeof this.onRemove === 'function') {
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'info-panel__ctrl-btn info-panel__ctrl-btn--danger';
      removeBtn.title = `Hide ${this.title} widget`;
      removeBtn.setAttribute('aria-label', `Remove ${this.title} widget`);
      removeBtn.textContent = '✕';
      removeBtn.addEventListener('click', () => this.onRemove(this.id));
      actions.appendChild(removeBtn);
    }

    header.append(titleGroup, actions);

    // Body
    const body = document.createElement('div');
    body.className = 'info-panel__body';
    body.hidden = this.collapsed;

    const descEl = document.createElement('p');
    descEl.className = 'info-panel__desc';
    descEl.textContent = this.description;

    const contentEl = document.createElement('div');
    contentEl.className = 'info-panel__content';

    const footer = document.createElement('footer');
    footer.className = 'info-panel__footer';

    const sourceEl = document.createElement('span');
    sourceEl.className = 'info-panel__meta';
    sourceEl.textContent = `Source: ${this.source}`;

    const timeEl = document.createElement('span');
    timeEl.className = 'info-panel__meta';
    timeEl.textContent = 'Updated: —';

    footer.append(sourceEl, timeEl);
    body.append(descEl, contentEl, footer);

    article.append(header, body);

    this.el = article;
    this._els = {
      statusBadge,
      statusText,
      toggleBtn,
      body,
      descEl,
      contentEl,
      sourceEl,
      timeEl,
    };

    return article;
  }

  /**
   * Expand or collapse the panel body cleanly.
   * @param {boolean} collapsed
   */
  setCollapsed(collapsed) {
    this.collapsed = Boolean(collapsed);
    if (this.el) {
      this.el.dataset.collapsed = String(this.collapsed);
    }
    if (this._els.body) {
      this._els.body.hidden = this.collapsed;
    }
    if (this._els.toggleBtn) {
      this._els.toggleBtn.setAttribute('aria-expanded', String(!this.collapsed));
      this._els.toggleBtn.setAttribute('aria-label', `${this.collapsed ? 'Expand' : 'Collapse'} ${this.title}`);
      this._els.toggleBtn.textContent = this.collapsed ? '+' : '−';
    }
    if (typeof this.onToggleCollapse === 'function') {
      this.onToggleCollapse(this.id, this.collapsed);
    }
  }

  /**
   * Update the panel content dynamically when underlying real-time data changes.
   * Skips DOM churn when nothing meaningful changed.
   * @param {{
   *   status?: string,
   *   description?: string,
   *   value?: unknown,
   *   type?: string,
   *   lastUpdated?: string,
   *   source?: string,
   * }} payload
   */
  update(payload = {}) {
    if (!this.el) this.mount();

    const nextType = payload.type || this.type;
    const status = payload.status || 'IDLE';
    const lastUpdated = payload.lastUpdated || null;
    const signature = JSON.stringify({
      status,
      desc: payload.description || this.description,
      type: nextType,
      value: payload.value,
      source: payload.source || this.source,
    });

    if (signature === this._lastSignature) {
      if (lastUpdated && this._els.timeEl) {
        this._els.timeEl.textContent = `Updated: ${formatTimestamp(lastUpdated)}`;
      }
      return false;
    }
    this._lastSignature = signature;

    const variant = statusToVariant(status);
    this._els.statusBadge.className = `hud-status hud-status--${variant}`;
    this._els.statusText.textContent = String(status);

    if (payload.description !== undefined) {
      this._els.descEl.textContent = String(payload.description);
    }
    if (payload.source) {
      this._els.sourceEl.textContent = `Source: ${payload.source}`;
    }
    this._els.timeEl.textContent = `Updated: ${formatTimestamp(lastUpdated)}`;

    this._renderContent(nextType, payload.value);

    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_PANEL_UPDATED, {
        panelId: this.id,
        category: this.category,
        status,
        timestamp: lastUpdated || new Date().toISOString(),
      });
    }
    return true;
  }

  _renderContent(type, value) {
    const container = this._els.contentEl;
    container.replaceChildren();

    if (value === null || value === undefined) {
      const empty = document.createElement('p');
      empty.className = 'camera-privacy-note';
      empty.textContent = 'No live data reported by this module yet.';
      container.appendChild(empty);
      return;
    }

    if (type === 'text') {
      const p = document.createElement('p');
      p.className = 'info-panel__text-val';
      p.textContent = String(value);
      container.appendChild(p);
      return;
    }

    if (type === 'number' || type === 'status') {
      if (Array.isArray(value)) {
        container.appendChild(createSummaryCards(value));
      } else {
        const strong = document.createElement('div');
        strong.className = 'info-panel__big-value';
        strong.textContent = String(value);
        container.appendChild(strong);
      }
      return;
    }

    if (type === 'percentage') {
      const cfg = typeof value === 'object' ? value : { label: this.title, value: Number(value) };
      container.appendChild(createProgressIndicator(cfg));
      return;
    }

    if (type === 'list') {
      const items = Array.isArray(value) ? value : [];
      if (items.length === 0) {
        const empty = document.createElement('p');
        empty.className = 'camera-privacy-note';
        empty.textContent = 'No items recorded yet.';
        container.appendChild(empty);
        return;
      }
      const ul = document.createElement('ul');
      ul.className = 'info-panel__list';
      for (const item of items.slice(0, 8)) {
        const li = document.createElement('li');
        li.className = 'info-panel__list-item';
        if (typeof item === 'object' && item !== null) {
          const title = document.createElement('strong');
          title.textContent = String(item.title || item.label || 'Item');
          const detail = document.createElement('span');
          detail.textContent = String(item.detail || item.description || '');
          li.append(title, detail);
        } else {
          li.textContent = String(item);
        }
        ul.appendChild(li);
      }
      container.appendChild(ul);
      return;
    }

    if (type === 'table') {
      const columns = Array.isArray(value.columns) ? value.columns : [];
      const rows = Array.isArray(value.rows) ? value.rows : [];
      container.appendChild(createStructuredTable(columns, rows, value.heading || ''));
      return;
    }

    if (type === 'chart') {
      if (Array.isArray(value.metrics) && value.metrics.length > 0) {
        container.appendChild(createSummaryCards(value.metrics));
      }
      if (value.progress) {
        container.appendChild(createProgressIndicator(value.progress));
      }
      if (value.chartKind === 'bar') {
        container.appendChild(createFrequencyBarChart(value.items || [], value.heading || 'Distribution'));
      } else {
        container.appendChild(
          createLineChart(value.points || [], {
            heading: value.heading || 'Measured Processing Latency (ms)',
            unit: value.unit || 'ms',
          })
        );
      }
      return;
    }

    if (type === 'recognition') {
      const metrics = Array.isArray(value.metrics) ? value.metrics : [];
      if (metrics.length > 0) {
        container.appendChild(createSummaryCards(metrics));
      }
      const categories = Array.isArray(value.categories) ? value.categories : [];
      if (categories.length > 0) {
        container.appendChild(
          createFrequencyBarChart(
            categories.map((c) => ({ label: c.category || c.label, count: c.count })),
            'Detected Categories (Current Session)'
          )
        );
      } else {
        const note = document.createElement('p');
        note.className = 'camera-privacy-note';
        note.textContent = value.emptyNote || 'No objects detected yet. Run Live Camera or Image Recognition in Vision.';
        container.appendChild(note);
      }
    }
  }
}

export function createInformationPanel(config) {
  return new InformationPanel(config);
}
