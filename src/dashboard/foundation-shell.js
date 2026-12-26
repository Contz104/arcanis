/**
 * ARCANIS — Phase 01 Milestone 01 Foundation Shell Controller
 *
 * Renders live, genuine runtime diagnostics, device role detection, privacy
 * invariants, module architecture registry, and the 7-phase / 30-milestone
 * roadmap. Strictly avoids innerHTML and never fabricates detections or metrics.
 */

import {
  APP_INFO,
  CORE_PIPELINE,
  MODULE_STATUS,
  PRIVACY_RULES,
  ROADMAP_PHASES,
  TECHNICAL_LIMITATIONS,
} from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'foundation-shell',
  name: 'Foundation Architecture Shell',
  domain: 'dashboard',
  phase: 'Phase 01',
  milestone: 'P01-M01',
  status: MODULE_STATUS.IMPLEMENTED,
  description: 'Responsive Desktop & Android foundation status interface displaying live capabilities, module registry, and roadmap.',
  dependencies: ['core-app', 'privacy-guard'],
});

function badgeClassForStatus(status) {
  if (status === MODULE_STATUS.IMPLEMENTED || status === 'READY') return 'pill--ok';
  if (status === MODULE_STATUS.BLOCKED || status === 'ERROR') return 'pill--alert';
  if (status === MODULE_STATUS.PARTIAL) return 'pill--warn';
  return 'pill--muted';
}

export class FoundationShell {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   moduleRegistry: import('../core/module-registry.js').ModuleRegistry,
   *   onRefreshDiagnostics?: () => Promise<void> | void,
   * }} deps
   */
  constructor({ stateStore, eventBus, moduleRegistry, onRefreshDiagnostics = null }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.moduleRegistry = moduleRegistry;
    this.onRefreshDiagnostics = onRefreshDiagnostics;

    this.el = {};
    this._phaseFilter = 'all';
    this._statusFilter = 'all';
    this._unsub = null;
    this._mounted = false;
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      appStatusBadge: $('arcanis-status-badge'),
      versionLabel: $('arcanis-version-label'),
      deviceRoleBadge: $('arcanis-device-role'),
      networkBadge: $('arcanis-network-badge'),

      metricDevice: $('metric-device-platform'),
      metricProfile: $('metric-recommended-profile'),
      metricCapabilities: $('metric-capabilities-ratio'),
      metricModules: $('metric-modules-ratio'),
      metricCameraPerm: $('metric-camera-permission'),
      metricSwStatus: $('metric-sw-status'),

      pipelineList: $('arcanis-pipeline-list'),
      capabilitiesGrid: $('arcanis-capabilities-grid'),
      privacyList: $('arcanis-privacy-list'),
      limitationsList: $('arcanis-limitations-list'),

      filterPhase: $('arcanis-filter-phase'),
      filterStatus: $('arcanis-filter-status'),
      modulesGrid: $('arcanis-modules-grid'),
      roadmapGrid: $('arcanis-roadmap-grid'),
      btnRefresh: $('arcanis-btn-refresh'),
    };

    this._renderStaticSections();
    this._bindEvents();
    this._unsub = this.stateStore.subscribe((state) => this.render(state));
    this.render(this.stateStore.getState());
  }

  _bindEvents() {
    this.el.filterPhase?.addEventListener('change', (e) => {
      this._phaseFilter = e.target.value || 'all';
      this._renderModules(this.stateStore.getState());
    });
    this.el.filterStatus?.addEventListener('change', (e) => {
      this._statusFilter = e.target.value || 'all';
      this._renderModules(this.stateStore.getState());
    });
    this.el.btnRefresh?.addEventListener('click', () => {
      if (typeof this.onRefreshDiagnostics === 'function') {
        void this.onRefreshDiagnostics();
      }
    });
  }

  _renderStaticSections() {
    if (this.el.versionLabel) {
      this.el.versionLabel.textContent = `v${APP_INFO.VERSION} · ${APP_INFO.MILESTONE}`;
    }

    if (this.el.pipelineList) {
      this.el.pipelineList.replaceChildren();
      for (const step of CORE_PIPELINE) {
        const li = document.createElement('li');
        li.className = 'pipeline-step';
        li.textContent = step;
        this.el.pipelineList.appendChild(li);
      }
    }

    if (this.el.privacyList) {
      this.el.privacyList.replaceChildren();
      for (const rule of PRIVACY_RULES) {
        const li = document.createElement('li');
        li.textContent = rule;
        this.el.privacyList.appendChild(li);
      }
    }

    if (this.el.limitationsList) {
      this.el.limitationsList.replaceChildren();
      for (const lim of TECHNICAL_LIMITATIONS) {
        const item = document.createElement('div');
        item.className = 'limitation-card';
        const title = document.createElement('strong');
        title.textContent = lim.title;
        const p = document.createElement('p');
        p.textContent = lim.detail;
        item.append(title, p);
        this.el.limitationsList.appendChild(item);
      }
    }

    if (this.el.roadmapGrid) {
      this.el.roadmapGrid.replaceChildren();
      for (const phase of ROADMAP_PHASES) {
        const card = document.createElement('article');
        card.className = 'roadmap-card';

        const header = document.createElement('div');
        header.className = 'roadmap-card__head';
        const tag = document.createElement('span');
        tag.className = 'eyebrow';
        tag.textContent = phase.phase;
        const h3 = document.createElement('h3');
        h3.textContent = phase.name;
        header.append(tag, h3);

        const ul = document.createElement('ul');
        ul.className = 'roadmap-milestones';
        for (const m of phase.milestones) {
          const li = document.createElement('li');
          li.className = 'roadmap-milestone';
          const name = document.createElement('span');
          name.textContent = `${m.id} — ${m.name}`;
          const pill = document.createElement('span');
          pill.className = `pill ${badgeClassForStatus(m.status)}`;
          pill.textContent = m.status === MODULE_STATUS.IMPLEMENTED ? 'ACTIVE' : 'STAGED';
          li.append(name, pill);
          ul.appendChild(li);
        }

        card.append(header, ul);
        this.el.roadmapGrid.appendChild(card);
      }
    }
  }

  render(state) {
    if (!this._mounted || !state) return;

    if (this.el.appStatusBadge) {
      this.el.appStatusBadge.textContent = state.app.status;
      this.el.appStatusBadge.className = `pill ${badgeClassForStatus(state.app.status)}`;
    }
    if (this.el.deviceRoleBadge) {
      this.el.deviceRoleBadge.textContent = `${state.device.role.toUpperCase()} MODE`;
    }
    if (this.el.networkBadge) {
      this.el.networkBadge.textContent = state.app.online ? 'ONLINE' : 'OFFLINE';
      this.el.networkBadge.className = `pill ${state.app.online ? 'pill--cyan' : 'pill--warn'}`;
    }

    if (this.el.metricDevice) {
      const vp = state.device.viewport;
      this.el.metricDevice.textContent = `${state.device.role} · ${state.device.platform} (${state.device.browser})${vp.width ? ` · ${vp.width}×${vp.height}` : ''}`;
    }
    if (this.el.metricProfile) {
      this.el.metricProfile.textContent = state.device.recommendedProfileId.toUpperCase();
    }
    if (this.el.metricCapabilities) {
      this.el.metricCapabilities.textContent = `${state.capabilities.supportedCount} / ${state.capabilities.totalCount} APIs`;
    }
    if (this.el.metricModules) {
      const s = state.modules.summary;
      this.el.metricModules.textContent = `${s.implemented} Implemented · ${s.notImplemented} Planned`;
    }
    if (this.el.metricCameraPerm) {
      this.el.metricCameraPerm.textContent = `${state.privacy.cameraPermission.toUpperCase()} (Auto-start blocked)`;
    }
    if (this.el.metricSwStatus) {
      this.el.metricSwStatus.textContent = state.serviceWorker.status.toUpperCase();
    }

    this._renderCapabilities(state);
    this._renderModules(state);
  }

  _renderCapabilities(state) {
    if (!this.el.capabilitiesGrid) return;
    this.el.capabilitiesGrid.replaceChildren();
    for (const cap of Object.values(state.capabilities.items || {})) {
      const card = document.createElement('div');
      card.className = 'cap-card';

      const head = document.createElement('div');
      head.className = 'cap-card__head';
      const title = document.createElement('strong');
      title.textContent = cap.label;
      const pill = document.createElement('span');
      pill.className = `pill ${cap.supported ? 'pill--ok' : 'pill--warn'}`;
      pill.textContent = cap.supported ? 'SUPPORTED' : 'UNAVAILABLE';
      head.append(title, pill);

      const note = document.createElement('p');
      note.className = 'muted';
      note.textContent = cap.requiredFor;

      card.append(head, note);
      this.el.capabilitiesGrid.appendChild(card);
    }
  }

  _renderModules() {
    if (!this.el.modulesGrid) return;
    const modules = this.moduleRegistry.list({
      phase: this._phaseFilter,
      status: this._statusFilter,
    });
    this.el.modulesGrid.replaceChildren();

    if (modules.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No modules match the selected filter.';
      this.el.modulesGrid.appendChild(empty);
      return;
    }

    for (const mod of modules) {
      const card = document.createElement('article');
      card.className = 'module-card';

      const head = document.createElement('div');
      head.className = 'module-card__head';
      const name = document.createElement('strong');
      name.textContent = mod.name;
      const pill = document.createElement('span');
      pill.className = `pill ${badgeClassForStatus(mod.status)}`;
      pill.textContent = mod.status.replace(/_/g, ' ');
      head.append(name, pill);

      const meta = document.createElement('p');
      meta.className = 'module-card__meta';
      meta.textContent = `${mod.phase} · ${mod.milestone} · src/${mod.domain}/`;

      const desc = document.createElement('p');
      desc.className = 'muted';
      desc.textContent = mod.description;

      card.append(head, meta, desc);
      this.el.modulesGrid.appendChild(card);
    }
  }

  destroy() {
    if (this._unsub) {
      this._unsub();
      this._unsub = null;
    }
    this._mounted = false;
  }
}
