/**
 * ARCANIS — The Arcane Vision Engine
 * Intelligence Infrastructure & Diagnostics View Controller (Phase 01 — Milestone 04)
 *
 * Displays genuine AI Provider availability, Local Processing modules,
 * Processing Pipeline status, and real Browser Capability checks.
 * Never displays fabricated AI connections or simulated performance scores.
 */

import {
  APP_MODES,
  CAPABILITY_STATES,
  PIPELINE_STATUSES,
  PROVIDER_STATUSES,
  SERVICE_STATUS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'IntelligenceView',
  milestone: 'Phase 01 — Milestone 04',
  implemented: true,
});

export class IntelligenceView {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   providerManager: import('../services/ai-provider-service.js').AIProviderManager,
   *   processingPipeline: import('../intelligence/processing-pipeline.js').ProcessingPipeline,
   *   onRefreshDiagnostics: () => Promise<void>,
   *   onNavigate: (mode: string) => void,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    providerManager,
    processingPipeline,
    onRefreshDiagnostics,
    onNavigate,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.providerManager = providerManager;
    this.processingPipeline = processingPipeline;
    this.onRefreshDiagnostics = onRefreshDiagnostics;
    this.onNavigate = onNavigate;
    this.elements = {};
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // Dashboard Intelligence Infrastructure summary section
      dashProvidersSummary: document.getElementById('dash-intel-providers'),
      dashLocalStatus: document.getElementById('dash-intel-local'),
      dashPipelineStatus: document.getElementById('dash-intel-pipeline'),
      dashCapSummary: document.getElementById('dash-intel-capabilities'),
      dashOpenBtn: document.getElementById('btn-dash-open-intel'),

      // Full Intelligence Diagnostics view
      countRegistered: document.getElementById('intel-count-registered'),
      countAvailable: document.getElementById('intel-count-available'),
      countConnected: document.getElementById('intel-count-connected'),
      countDisabled: document.getElementById('intel-count-disabled'),
      providerList: document.getElementById('intel-provider-list'),

      localStatus: document.getElementById('intel-local-status'),
      pipelineStatus: document.getElementById('intel-pipeline-status'),
      fallbackCount: document.getElementById('intel-fallback-count'),
      localModulesList: document.getElementById('intel-local-modules'),

      capabilitiesGrid: document.getElementById('intel-capabilities-grid'),

      sysOnline: document.getElementById('intel-sys-online'),
      sysSummary: document.getElementById('intel-sys-summary'),
      sysLastUpdate: document.getElementById('intel-sys-updated'),
      sysProcessing: document.getElementById('intel-sys-processing'),

      lastTaskBox: document.getElementById('intel-last-task'),
      refreshBtn: document.getElementById('btn-intel-refresh'),
      runCheckBtn: document.getElementById('btn-intel-run-check'),
      testFallbackBtn: document.getElementById('btn-intel-test-fallback'),
    };

    if (this.elements.dashOpenBtn) {
      this.elements.dashOpenBtn.addEventListener('click', () => {
        this.onNavigate(APP_MODES.INTELLIGENCE);
      });
    }

    if (this.elements.refreshBtn) {
      this.elements.refreshBtn.addEventListener('click', () => {
        void this.onRefreshDiagnostics();
      });
    }

    if (this.elements.runCheckBtn) {
      this.elements.runCheckBtn.addEventListener('click', () => {
        void this._runGenuineLocalCheck();
      });
    }

    if (this.elements.testFallbackBtn) {
      this.elements.testFallbackBtn.addEventListener('click', () => {
        void this._runFallbackUnsupportedCheck();
      });
    }

    this.render(this.stateManager.getState());
  }

  /**
   * Synchronize both Dashboard summary and full Diagnostics view with real state.
   * @param {object} state
   */
  render(state) {
    const intel = state.intelligence;
    if (!intel) return;

    const counts = intel.providerCounts || { registered: 0, available: 0, connected: 0, disabled: 0 };

    // 1. Dashboard Intelligence Infrastructure Summary
    this._setMetric(
      this.elements.dashProvidersSummary,
      `${counts.available}/${counts.registered} Available · ${counts.connected} Connected`,
      counts.available > 0 ? 'cyan' : 'muted'
    );
    this._setMetric(
      this.elements.dashLocalStatus,
      intel.localEngineStatus,
      intel.localEngineStatus === SERVICE_STATUS.READY ? 'ready' : 'warn'
    );
    this._setMetric(
      this.elements.dashPipelineStatus,
      intel.pipelineStatus,
      intel.pipelineStatus === 'PROCESSING' ? 'warn' : 'cyan'
    );
    if (this.elements.dashCapSummary) {
      this.elements.dashCapSummary.textContent = intel.capabilitySummary || 'Checking…';
    }

    // 2. AI Infrastructure Counts & Provider List
    this._setMetric(this.elements.countRegistered, String(counts.registered), 'cyan');
    this._setMetric(this.elements.countAvailable, String(counts.available), counts.available > 0 ? 'ready' : 'muted');
    this._setMetric(this.elements.countConnected, String(counts.connected), counts.connected > 0 ? 'ready' : 'muted');
    this._setMetric(this.elements.countDisabled, String(counts.disabled), counts.disabled > 0 ? 'warn' : 'muted');
    this._renderProviderList(intel.providers || []);

    // 3. Local Processing Engine & Pipeline
    this._setMetric(
      this.elements.localStatus,
      intel.localEngineStatus,
      intel.localEngineStatus === SERVICE_STATUS.READY ? 'ready' : 'warn'
    );
    this._setMetric(
      this.elements.pipelineStatus,
      intel.pipelineStatus,
      intel.pipelineStatus === 'PROCESSING' ? 'warn' : 'cyan'
    );
    this._setMetric(this.elements.fallbackCount, String(intel.fallbackCount || 0), 'warn');
    this._renderLocalModules(intel.localModules || []);

    // 4. Browser Capabilities Grid
    this._renderCapabilities(intel.capabilities || {});

    // 5. System Information
    this._setMetric(
      this.elements.sysOnline,
      state.system.online ? 'ONLINE' : 'OFFLINE',
      state.system.online ? 'ready' : 'error'
    );
    if (this.elements.sysSummary) {
      this.elements.sysSummary.textContent = intel.capabilitySummary || '—';
    }
    if (this.elements.sysLastUpdate) {
      this.elements.sysLastUpdate.textContent = intel.lastDiagnosticUpdate
        ? new Date(intel.lastDiagnosticUpdate).toLocaleTimeString()
        : '—';
    }
    this._setMetric(
      this.elements.sysProcessing,
      intel.pipelineStatus,
      intel.pipelineStatus === 'PROCESSING' ? 'warn' : 'cyan'
    );

    // 6. Last Pipeline Task Envelope
    this._renderLastTask(intel.lastTask);
  }

  _renderProviderList(providers) {
    const container = this.elements.providerList;
    if (!container) return;
    container.replaceChildren();

    for (const p of providers) {
      const card = document.createElement('div');
      card.className = 'intel-provider-row';

      const head = document.createElement('div');
      head.className = 'intel-provider-row__head';

      const titleWrap = document.createElement('div');
      const name = document.createElement('strong');
      name.className = 'intel-provider-row__name';
      name.textContent = p.name;

      const meta = document.createElement('span');
      meta.className = 'intel-provider-row__meta';
      meta.textContent = `${p.type} · FREE ONLY${p.requiresBackend ? ' · Backend Required' : ''}`;
      titleWrap.append(name, meta);

      const badge = document.createElement('span');
      badge.className = `hud-status ${this._providerStatusClass(p.status)}`;
      const dot = document.createElement('span');
      dot.className = 'hud-status__dot';
      dot.setAttribute('aria-hidden', 'true');
      const txt = document.createElement('span');
      txt.textContent = p.status;
      badge.append(dot, txt);

      head.append(titleWrap, badge);

      const desc = document.createElement('p');
      desc.className = 'intel-provider-row__desc';
      desc.textContent = p.description;

      const capsRow = document.createElement('div');
      capsRow.className = 'intel-provider-row__footer';

      const caps = document.createElement('span');
      caps.className = 'intel-provider-row__caps';
      caps.textContent = `Capabilities: ${p.capabilities.join(', ') || 'None'}`;
      capsRow.appendChild(caps);

      // Allow safely toggling local-engine enabled/disabled to test availability & fallback
      if (p.id === 'local-engine') {
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        const isDisabled = p.status === PROVIDER_STATUSES.DISABLED;
        toggleBtn.textContent = isDisabled ? 'Enable' : 'Disable';
        toggleBtn.addEventListener('click', async () => {
          await this.providerManager.setProviderEnabled(p.id, isDisabled);
          await this.onRefreshDiagnostics();
        });
        capsRow.appendChild(toggleBtn);
      }

      card.append(head, desc, capsRow);
      container.appendChild(card);
    }
  }

  _renderLocalModules(modules) {
    const container = this.elements.localModulesList;
    if (!container) return;
    container.replaceChildren();

    for (const mod of modules) {
      const item = document.createElement('div');
      item.className = 'diag-row';

      const left = document.createElement('div');
      const title = document.createElement('strong');
      title.className = 'intel-mod-name';
      title.textContent = mod.name;
      const desc = document.createElement('span');
      desc.className = 'intel-mod-desc';
      desc.textContent = mod.description;
      left.append(title, desc);

      const badge = document.createElement('span');
      badge.className = `hud-status ${mod.status === SERVICE_STATUS.READY ? 'hud-status--ready' : 'hud-status--muted'}`;
      badge.textContent = mod.status;

      item.append(left, badge);
      container.appendChild(item);
    }
  }

  _renderCapabilities(capabilities) {
    const grid = this.elements.capabilitiesGrid;
    if (!grid) return;
    grid.replaceChildren();

    for (const cap of Object.values(capabilities)) {
      const cell = document.createElement('div');
      cell.className = 'overview-metric';

      const label = document.createElement('span');
      label.className = 'overview-metric__label';
      label.textContent = cap.label;

      const value = document.createElement('span');
      const cls =
        cap.state === CAPABILITY_STATES.SUPPORTED
          ? 'ready'
          : cap.state === CAPABILITY_STATES.LIMITED
            ? 'warn'
            : cap.state === CAPABILITY_STATES.UNSUPPORTED
              ? 'error'
              : 'muted';
      value.className = `overview-metric__value overview-metric__value--${cls}`;
      value.textContent = cap.state;

      const detail = document.createElement('span');
      detail.className = 'intel-cap-detail';
      detail.textContent = cap.detail;

      cell.append(label, value, detail);
      grid.appendChild(cell);
    }
  }

  _renderLastTask(task) {
    const box = this.elements.lastTaskBox;
    if (!box) return;
    box.replaceChildren();

    if (!task) {
      const p = document.createElement('p');
      p.className = 'camera-privacy-note';
      p.textContent = 'No pipeline task executed yet. Run a local check above to inspect real structured pipeline output.';
      box.appendChild(p);
      return;
    }

    const pre = document.createElement('pre');
    pre.className = 'intel-task-output';
    pre.textContent = JSON.stringify(
      {
        taskId: task.taskId,
        taskType: task.taskType,
        status: task.status,
        selectedProcessor: task.selectedProcessor,
        fallbackUsed: task.fallbackUsed,
        fallbackReason: task.fallbackReason,
        durationMs: task.durationMs,
        result: task.result,
        error: task.error,
      },
      null,
      2
    );
    box.appendChild(pre);
  }

  async _runGenuineLocalCheck() {
    const caps = Object.values(this.stateManager.getSlice('intelligence').capabilities || {});
    const numericScores = caps.map((c) => (c.state === CAPABILITY_STATES.SUPPORTED ? 1 : 0));

    const envelope = await this.processingPipeline.process({
      taskType: 'data-analysis',
      input: { values: numericScores },
      preferredProviderId: 'gemini-free-tier', // Deliberately unconfigured to demonstrate controlled local fallback!
      allowExternal: false,
    });

    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message:
        envelope.status === PIPELINE_STATUSES.COMPLETED
          ? `Pipeline check completed via ${envelope.selectedProcessor} (${envelope.durationMs}ms).`
          : `Pipeline returned ${envelope.status}: ${envelope.error}`,
      variant: envelope.status === PIPELINE_STATUSES.COMPLETED ? 'cyan' : 'warn',
    });
  }

  async _runFallbackUnsupportedCheck() {
    const envelope = await this.processingPipeline.process({
      taskType: 'vision-frame',
      input: { width: 0, height: 0 },
      preferredProviderId: 'mediapipe-local',
      allowExternal: false,
    });

    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: `Pipeline status: ${envelope.status} — Vision model not loaded yet.`,
      variant: 'warn',
    });
  }

  _providerStatusClass(status) {
    if (status === PROVIDER_STATUSES.AVAILABLE || status === PROVIDER_STATUSES.CONNECTED) {
      return 'hud-status--ready';
    }
    if (status === PROVIDER_STATUSES.INITIALIZING || status === PROVIDER_STATUSES.NOT_CONFIGURED) {
      return 'hud-status--warn';
    }
    if (status === PROVIDER_STATUSES.ERROR) {
      return 'hud-status--error';
    }
    return 'hud-status--muted';
  }

  _setMetric(el, value, variant) {
    if (!el) return;
    el.textContent = value;
    el.className = `overview-metric__value overview-metric__value--${variant}`;
  }
}
