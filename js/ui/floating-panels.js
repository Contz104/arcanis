/**
 * ARCANIS — The Arcane Vision Engine
 * Floating Information Panel System (Phase 03 — Milestone 02)
 *
 * Displays contextual, non-obstructive floating information panels over or
 * beside the Vision workspace across 6 official panel types:
 * 1. Object Information        4. System Status
 * 2. Recognition Information   5. Processing Information
 * 3. Environmental Summary     6. Intelligence Summary
 *
 * Supports compact/expanded modes, configurable positioning, collapse/expand,
 * close/reopen, source attribution, and live timestamps.
 */

import { CAMERA_STATES, FLOATING_PANEL_TYPES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'FloatingPanelSystem',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

const PANEL_META_MAP = new Map(FLOATING_PANEL_TYPES.map((p) => [p.id, p]));

/**
 * Extract genuine contextual text and timestamp for each of the 6 floating panel types.
 * @param {string} panelId
 * @param {object} state
 */
export function buildFloatingPanelData(panelId, state) {
  const meta = PANEL_META_MAP.get(panelId);
  if (!meta) return null;

  switch (panelId) {
    case 'object-info': {
      const objs = state.recognition?.objects || [];
      const top = objs[0];
      return {
        ...meta,
        headline: objs.length > 0 ? `${objs.length} object(s) in frame` : 'No objects detected',
        detail: top
          ? `${top.id} · ${top.category} (${typeof top.confidencePct === 'number' ? `${top.confidencePct}%` : top.certainty})`
          : 'Start live recognition or upload an image to populate object data.',
        updatedAt: state.recognition?.lastTimestamp || null,
      };
    }

    case 'recognition-info': {
      const r = state.recognition || {};
      return {
        ...meta,
        headline: `${r.status || 'IDLE'} · Model: ${r.modelStatus || 'UNAVAILABLE'}`,
        detail: r.lastProcessingMs
          ? `Last inference: ${r.lastProcessingMs}ms · Categories: ${(r.categories || []).slice(0, 3).map((c) => c.category || c).join(', ') || 'none'}`
          : 'MediaPipe EfficientDet-Lite0 ready on demand (local-only).',
        updatedAt: r.lastTimestamp || null,
      };
    }

    case 'environmental-summary': {
      const e = state.environment || {};
      const obs = e.currentObservation;
      return {
        ...meta,
        headline: obs ? `${obs.observationId} · ${e.status}` : e.status || 'Scanner Offline',
        detail: obs ? obs.summary : 'No environmental observation recorded yet.',
        updatedAt: obs?.timestamp || null,
      };
    }

    case 'system-status': {
      const s = state.system || {};
      return {
        ...meta,
        headline: s.online ? `Core: ${s.statusLabel || 'READY'}` : 'OFFLINE MODE',
        detail: `Camera: ${state.camera?.displayStatus || 'NOT CONNECTED'} · Storage: ${s.storageMode || 'LocalStorage'}`,
        updatedAt: state.realtime?.lastUpdatedAt || null,
      };
    }

    case 'processing-info': {
      const p = state.perception || {};
      const res = p.processingResolution?.width > 0 ? `${p.processingResolution.width}×${p.processingResolution.height}` : 'Standby';
      return {
        ...meta,
        headline: `${p.status || 'IDLE'} · ${p.settings?.presetId || 'natural'}`,
        detail: `Filter: ${p.settings?.filterId || 'none'} · Res: ${res} · Latency: ${p.lastProcessingMs ? `${p.lastProcessingMs}ms` : '—'}`,
        updatedAt: state.realtime?.lastUpdatedAt || null,
      };
    }

    case 'intelligence-summary': {
      const t = state.tactical || {};
      return {
        ...meta,
        headline: `Priority: ${t.overallPriority || 'Informational'}`,
        detail: t.summary?.headline || 'Run Tactical Fusion in Intelligence tab to correlate module outputs.',
        updatedAt: t.lastFusionAt || null,
      };
    }

    default:
      return null;
  }
}

export class FloatingPanelSystem {
  /**
   * @param {{
   *   containerEl?: HTMLElement | null,
   *   onClosePanel?: (panelId: string) => void,
   *   onToggleExpanded?: (expanded: boolean) => void,
   * }} [deps]
   */
  constructor({ containerEl = null, onClosePanel = null, onToggleExpanded = null } = {}) {
    this.containerEl = containerEl;
    this.onClosePanel = onClosePanel;
    this.onToggleExpanded = onToggleExpanded;
    this._collapsedIds = new Set();
  }

  attachContainer(el) {
    this.containerEl = el;
  }

  /**
   * Render enabled floating panels safely without obstructing camera controls.
   * @param {object} state
   */
  render(state) {
    if (!this.containerEl) return;
    const overlay = state.overlay;
    const settings = overlay?.settings;
    const cameraActive = state.camera?.status === CAMERA_STATES.ACTIVE;
    const arActive = Boolean(state.ar?.sessionActive);

    // Keep Camera Standby & Error overlays completely unobstructed on mobile & desktop
    if (!settings || !settings.visible || !settings.showPanels || (!cameraActive && !arActive)) {
      this.containerEl.hidden = true;
      return;
    }

    const closedSet = new Set(overlay.closedPanels || []);
    const activeIds = (settings.enabledPanels || []).filter((id) => PANEL_META_MAP.has(id) && !closedSet.has(id));

    if (activeIds.length === 0) {
      this.containerEl.hidden = true;
      return;
    }

    this.containerEl.hidden = false;
    this.containerEl.dataset.position = settings.panelPosition || 'bottom-left';
    this.containerEl.dataset.expanded = String(Boolean(settings.panelExpanded));
    this.containerEl.replaceChildren();

    for (const panelId of activeIds) {
      const data = buildFloatingPanelData(panelId, state);
      if (!data) continue;

      const isCollapsed = this._collapsedIds.has(panelId);
      const card = document.createElement('article');
      card.className = 'floating-hud-panel';
      card.dataset.panelId = panelId;

      const head = document.createElement('header');
      head.className = 'floating-hud-panel__head';

      const title = document.createElement('strong');
      title.className = 'floating-hud-panel__title';
      title.textContent = data.label;

      const actions = document.createElement('div');
      actions.className = 'floating-hud-panel__actions';

      const collapseBtn = document.createElement('button');
      collapseBtn.type = 'button';
      collapseBtn.className = 'floating-hud-panel__btn';
      collapseBtn.setAttribute('aria-label', `${isCollapsed ? 'Expand' : 'Collapse'} ${data.label}`);
      collapseBtn.textContent = isCollapsed ? '+' : '−';
      collapseBtn.addEventListener('click', () => {
        if (this._collapsedIds.has(panelId)) this._collapsedIds.delete(panelId);
        else this._collapsedIds.add(panelId);
        this.render(state);
      });

      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'floating-hud-panel__btn';
      closeBtn.setAttribute('aria-label', `Close ${data.label}`);
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', () => {
        if (typeof this.onClosePanel === 'function') {
          this.onClosePanel(panelId);
        }
      });

      actions.append(collapseBtn, closeBtn);
      head.append(title, actions);
      card.appendChild(head);

      if (!isCollapsed) {
        const body = document.createElement('div');
        body.className = 'floating-hud-panel__body';

        const hl = document.createElement('p');
        hl.className = 'floating-hud-panel__headline';
        hl.textContent = data.headline;
        body.appendChild(hl);

        if (settings.panelExpanded || settings.density === 'detailed') {
          const det = document.createElement('p');
          det.className = 'floating-hud-panel__detail';
          det.textContent = data.detail;
          body.appendChild(det);
        }

        const foot = document.createElement('footer');
        foot.className = 'floating-hud-panel__meta';
        const timeStr = data.updatedAt ? new Date(data.updatedAt).toLocaleTimeString() : '—';
        foot.textContent = `${data.source} · ${timeStr}`;
        body.appendChild(foot);

        card.appendChild(body);
      }

      this.containerEl.appendChild(card);
    }
  }
}
