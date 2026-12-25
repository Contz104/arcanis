/**
 * ARCANIS — The Arcane Vision Engine
 * Target Identification & Visual Selection UI Controller (Phase 03 — Milestone 04)
 *
 * Binds tap-to-select (Android) and click/hover/Escape (desktop) directly on
 * the live camera overlay canvas (#vision-canvas) and uploaded image canvas
 * (#recog-upload-canvas), renders the responsive Selected Object Information
 * Panel, Smart Disambiguation Picker, Category Filter Bar, and Selection History.
 */

import { SELECTION_STATES, SYSTEM_EVENTS } from '../utils/constants.js';
import { getCategoryGroupLabel } from '../vision/category-filter.js';

export const MODULE_META = Object.freeze({
  name: 'VisualSelectionView',
  milestone: 'Phase 03 — Milestone 04',
  implemented: true,
});

function formatTime(iso) {
  if (!iso) return 'Unavailable';
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return 'Unavailable';
  }
}

function stateVariant(vs) {
  if (vs === SELECTION_STATES.SELECTED) return 'ready';
  if (vs === SELECTION_STATES.MULTI_SELECTED) return 'purple';
  if (vs === SELECTION_STATES.MISSING) return 'warn';
  if (vs === SELECTION_STATES.EXPIRED) return 'error';
  return 'muted';
}

export class VisualSelectionView {
  /**
   * @param {{
   *   selectionEngine: import('../vision/object-selection-engine.js').ObjectSelectionEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ selectionEngine, stateManager, eventManager, onConfirmAction = null }) {
    this.engine = selectionEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._cleanups = [];
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      liveCanvas: document.getElementById('vision-canvas'),
      uploadCanvas: document.getElementById('recog-upload-canvas'),

      // Selection Controls & Filter Bar
      statusBadge: document.getElementById('sel-status-badge'),
      filterIndicator: document.getElementById('sel-filter-indicator'),
      statusMessage: document.getElementById('sel-status-message'),
      multiSelectBtn: document.getElementById('btn-sel-multi-toggle'),
      clearSelectionBtn: document.getElementById('btn-sel-clear'),
      clearFilterBtn: document.getElementById('btn-sel-clear-filter'),
      categoryFilterBar: document.getElementById('sel-category-filter-bar'),

      // Smart Overlap Disambiguation Picker
      disambigBox: document.getElementById('sel-disambiguation-box'),
      disambigList: document.getElementById('sel-disambiguation-list'),

      // Dedicated Selected Object Information Panel
      infoPanel: document.getElementById('sel-info-panel'),
      infoPanelEmpty: document.getElementById('sel-info-empty'),
      closePanelBtn: document.getElementById('btn-sel-close-panel'),
      panelClearBtn: document.getElementById('btn-sel-panel-clear'),
      infoTargetTitle: document.getElementById('sel-info-target'),
      infoCategory: document.getElementById('sel-info-category'),
      infoTrackId: document.getElementById('sel-info-track-id'),
      infoConfidence: document.getElementById('sel-info-confidence'),
      infoTrackStatus: document.getElementById('sel-info-track-status'),
      infoRecogStatus: document.getElementById('sel-info-recog-status'),
      infoVisibility: document.getElementById('sel-info-visibility'),
      infoBBox: document.getElementById('sel-info-bbox'),
      infoFirstSeen: document.getElementById('sel-info-first-seen'),
      infoLastUpdated: document.getElementById('sel-info-last-updated'),
      infoSelectedAt: document.getElementById('sel-info-selected-at'),
      multiList: document.getElementById('sel-multi-list'),

      // Selection History (IndexedDB)
      historyList: document.getElementById('sel-history-list'),
      historyEmpty: document.getElementById('sel-history-empty'),
      clearHistoryBtn: document.getElementById('btn-sel-clear-history'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  render(state) {
    if (!this.elements.statusBadge) return;
    const sel = state.selection;
    if (!sel) return;

    this.elements.statusBadge.textContent = (sel.visualState || SELECTION_STATES.UNSELECTED).toUpperCase();
    this.elements.statusBadge.className = `hud-status hud-status--${stateVariant(sel.visualState)}`;

    if (this.elements.filterIndicator) {
      this.elements.filterIndicator.textContent = `Filter: ${getCategoryGroupLabel(sel.activeCategoryFilter)}`;
    }
    if (this.elements.statusMessage) {
      this.elements.statusMessage.textContent =
        sel.lastStatusMessage ||
        'Tap or click any detected object bounding box on the live camera or uploaded image preview to inspect it.';
    }

    if (this.elements.multiSelectBtn) {
      this.elements.multiSelectBtn.textContent = sel.multiSelect ? 'Mode: Multi-Select' : 'Mode: Single Select';
      this.elements.multiSelectBtn.setAttribute('aria-pressed', String(Boolean(sel.multiSelect)));
    }
    if (this.elements.clearSelectionBtn) {
      this.elements.clearSelectionBtn.disabled = (sel.selectedIds || []).length === 0 && (sel.disambiguationCandidates || []).length === 0;
    }
    if (this.elements.clearFilterBtn) {
      this.elements.clearFilterBtn.disabled = sel.activeCategoryFilter === 'all';
    }

    this._renderCategoryFilters(sel);
    this._renderDisambiguation(sel);
    this._renderInfoPanel(sel);
    this._renderHistory(sel.history || []);
  }

  destroy() {
    for (const off of this._cleanups) off();
    this._cleanups = [];
  }

  _bindEvents() {
    const on = (el, evt, fn) => {
      if (!el) return;
      el.addEventListener(evt, fn);
      this._cleanups.push(() => el.removeEventListener(evt, fn));
    };

    const bindCanvasSelection = (canvasEl, source) => {
      if (!canvasEl) return;

      on(canvasEl, 'pointerup', (e) => {
        const rect = canvasEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const pointerX = e.clientX - rect.left;
        const pointerY = e.clientY - rect.top;
        this.engine.handlePointerSelection({
          pointerX,
          pointerY,
          previewWidth: rect.width,
          previewHeight: rect.height,
          source,
          isTouch: e.pointerType === 'touch',
        });
      });

      on(canvasEl, 'pointermove', (e) => {
        if (e.pointerType === 'touch') return;
        const rect = canvasEl.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const hit = this.engine.hasHitAtPoint({
          pointerX: e.clientX - rect.left,
          pointerY: e.clientY - rect.top,
          previewWidth: rect.width,
          previewHeight: rect.height,
          source,
        });
        canvasEl.style.cursor = hit ? 'pointer' : 'default';
      });
    };

    bindCanvasSelection(this.elements.liveCanvas, 'live');
    bindCanvasSelection(this.elements.uploadCanvas, 'upload');

    // Keyboard Escape clears active selection on desktop
    if (typeof window !== 'undefined') {
      const onKeyDown = (e) => {
        if (e.key === 'Escape' && this.stateManager.getSlice('selection')?.selectedIds?.length > 0) {
          this.engine.clearSelection('escape-key');
        }
      };
      window.addEventListener('keydown', onKeyDown);
      this._cleanups.push(() => window.removeEventListener('keydown', onKeyDown));
    }

    on(this.elements.multiSelectBtn, 'click', () => {
      this.engine.setMultiSelect(!this.stateManager.getSlice('selection').multiSelect);
    });
    on(this.elements.clearSelectionBtn, 'click', () => this.engine.clearSelection('user'));
    on(this.elements.panelClearBtn, 'click', () => this.engine.clearSelection('user'));
    on(this.elements.closePanelBtn, 'click', () => this.engine.closeInfoPanel());
    on(this.elements.clearFilterBtn, 'click', () => this.engine.clearCategoryFilter());

    on(this.elements.clearHistoryBtn, 'click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Clear Selection History?',
          message: 'This will remove locally saved object selection metadata from IndexedDB (selection_history).',
          confirmLabel: 'Clear History',
          onConfirm: () => this.engine.clearHistory(),
        });
      } else {
        void this.engine.clearHistory();
      }
    });
  }

  _renderCategoryFilters(sel) {
    const bar = this.elements.categoryFilterBar;
    if (!bar) return;
    bar.replaceChildren();

    const options = sel.availableCategories?.length
      ? sel.availableCategories
      : [{ id: 'all', label: 'Show All', count: 0 }];

    for (const opt of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      const active = sel.activeCategoryFilter === opt.id;
      btn.className = `hud-btn hud-btn--sm ${active ? 'hud-btn--primary' : 'hud-btn--secondary'}`;
      btn.setAttribute('aria-pressed', String(active));
      btn.textContent = opt.count > 0 ? `${opt.label} (${opt.count})` : opt.label;
      btn.addEventListener('click', () => this.engine.setCategoryFilter(opt.id));
      bar.appendChild(btn);
    }
  }

  _renderDisambiguation(sel) {
    const box = this.elements.disambigBox;
    const list = this.elements.disambigList;
    if (!box || !list) return;

    const cands = sel.disambiguationCandidates || [];
    if (cands.length === 0) {
      box.hidden = true;
      return;
    }

    box.hidden = false;
    list.replaceChildren();

    for (const item of cands) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      const conf = typeof item.confidencePct === 'number' ? ` · ${item.confidencePct}%` : '';
      btn.textContent = `${item.trackingId} · ${item.category}${conf}`;
      btn.addEventListener('click', () => {
        this.engine.selectObjectById(item.id, {
          source: item.inputType === 'image-upload' ? 'upload' : 'live',
        });
      });
      list.appendChild(btn);
    }
  }

  _renderInfoPanel(sel) {
    const items = sel.selectedItems || [];
    const showPanel = sel.panelOpen && items.length > 0;

    if (this.elements.infoPanel) this.elements.infoPanel.hidden = !showPanel;
    if (this.elements.infoPanelEmpty) this.elements.infoPanelEmpty.hidden = showPanel;

    if (!showPanel) return;

    const primary = items[items.length - 1];
    this._setText(this.elements.infoTargetTitle, `${primary.trackingId} · ${primary.category}`);
    this._setText(this.elements.infoCategory, `${primary.category} (${primary.categoryGroup})`);
    this._setText(this.elements.infoTrackId, primary.trackingId || 'Unavailable');
    this._setText(
      this.elements.infoConfidence,
      typeof primary.confidencePct === 'number' ? `${primary.confidencePct}% (${primary.certainty})` : 'Unavailable'
    );
    this._setText(this.elements.infoTrackStatus, primary.trackingStatus || 'Unavailable');
    this._setText(this.elements.infoRecogStatus, primary.recognitionStatus || 'Unavailable');
    this._setText(this.elements.infoVisibility, primary.visibilityStatus || 'Unavailable');
    const b = primary.boundingBox;
    this._setText(
      this.elements.infoBBox,
      b ? `x:${Math.round(b.x)}, y:${Math.round(b.y)}, ${Math.round(b.width)}×${Math.round(b.height)}px` : 'Unavailable'
    );
    this._setText(this.elements.infoFirstSeen, formatTime(primary.firstDetectedAt));
    this._setText(this.elements.infoLastUpdated, formatTime(primary.lastUpdatedAt));
    this._setText(this.elements.infoSelectedAt, formatTime(primary.selectionTimestamp));

    if (this.elements.multiList) {
      this.elements.multiList.replaceChildren();
      this.elements.multiList.hidden = items.length <= 1;
      for (const item of items) {
        const chip = document.createElement('span');
        chip.className = 'hud-status hud-status--purple';
        chip.textContent = `${item.trackingId} · ${item.category} (${item.visibilityStatus})`;
        this.elements.multiList.appendChild(chip);
      }
    }
  }

  _renderHistory(history) {
    const list = this.elements.historyList;
    if (!list) return;
    list.replaceChildren();

    if (history.length === 0) {
      list.hidden = true;
      if (this.elements.historyEmpty) this.elements.historyEmpty.hidden = false;
      return;
    }

    list.hidden = false;
    if (this.elements.historyEmpty) this.elements.historyEmpty.hidden = true;

    for (const rec of history.slice(0, 15)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const info = document.createElement('div');
      info.className = 'da-history-item__info';

      const top = document.createElement('div');
      top.className = 'da-history-item__top';

      const tag = document.createElement('span');
      tag.className = 'hud-activity-item__tag';
      tag.textContent = rec.trackingId;

      const title = document.createElement('strong');
      title.textContent = rec.category;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = formatTime(rec.selectionTimestamp);

      top.append(tag, title, time);

      const sum = document.createElement('p');
      sum.className = 'da-history-item__summary';
      const conf = typeof rec.confidencePct === 'number' ? `${rec.confidencePct}%` : 'Unscored';
      sum.textContent = `Status at selection: ${rec.trackingStatus} · Confidence: ${conf} · Source: ${rec.inputType}`;

      info.append(top, sum);
      li.appendChild(info);
      list.appendChild(li);
    }
  }

  _setText(el, val) {
    if (el) el.textContent = val;
  }
}
