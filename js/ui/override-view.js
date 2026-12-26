/**
 * ARCANIS — The Arcane Vision Engine
 * Override Mode Dashboard UI Controller (Phase 06 — Milestone 01)
 *
 * Manages the dedicated Override Mode view (`data-view="override"`):
 * 1. Override Dashboard & Explicit Activation/Deactivation Panel
 * 2. Operational Profile Selector (5 Official + Custom Profiles)
 * 3. Module Control Center grouped by Phase (01–06) with dependency guards
 * 4. Safe Emergency Control Panel (8 confirmed application-level actions)
 * 5. 13-Point System Diagnostics Panel
 * 6. Recovery & Restoration Panel (7 safe recovery operations)
 * 7. Override Event Log (search, type/date filters, JSON export, clear)
 */

import {
  APP_MODES,
  DIAGNOSTIC_HEALTH_STATES,
  OVERRIDE_STATES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'OverrideView',
  milestone: 'Phase 06 — Milestone 01',
  implemented: true,
});

const EMERGENCY_BUTTONS = Object.freeze([
  {
    domId: 'ovr-emg-stop-vision',
    actionId: 'stop-vision',
    title: 'Stop Vision & Release Camera',
    message: 'Stop active AR, Tracking, Visual Recognition, Perception, Environmental Scanner, and release the local camera stream? Saved data is preserved.',
  },
  {
    domId: 'ovr-emg-stop-location',
    actionId: 'stop-location',
    title: 'Stop Location Updates',
    message: 'Stop any active browser geolocation watch updates? Saved location records remain intact.',
  },
  {
    domId: 'ovr-emg-stop-background',
    actionId: 'stop-background',
    title: 'Stop Background Processing',
    message: 'Pause the Real-Time Data Engine and stop active scanning/recognition loops?',
  },
  {
    domId: 'ovr-emg-disconnect-remote',
    actionId: 'disconnect-remote',
    title: 'Disconnect Remote Sessions',
    message: 'Close active remote device connections? Paired device records in IndexedDB remain preserved.',
  },
  {
    domId: 'ovr-emg-pause-optional',
    actionId: 'pause-optional',
    title: 'Pause Optional Modules',
    message: 'Pause optional Vision, Remote, and Sharing modules while keeping Core and Mission data active?',
  },
  {
    domId: 'ovr-emg-disable-animations',
    actionId: 'disable-animations',
    title: 'Disable Animations (Reduced Motion)',
    message: 'Disable optional HUD and notification animations and enable Reduced Motion mode?',
  },
  {
    domId: 'ovr-emg-restore-interface',
    actionId: 'restore-interface',
    title: 'Restore Default Interface',
    message: 'Restore default HUD density, dashboard widget layout, and Normal Operational Profile?',
  },
  {
    domId: 'ovr-emg-reset-session',
    actionId: 'reset-session',
    title: 'Reset Temporary Session State',
    message: 'Clear temporary in-memory selections and pending import previews? All persistent IndexedDB records (Missions, Objectives, Logs) are preserved.',
  },
]);

const RECOVERY_BUTTONS = Object.freeze([
  {
    domId: 'ovr-rec-default-profile',
    opId: 'restore-default-profile',
    title: 'Restore Default Operational Profile',
    message: 'Switch back to the Normal Operational Profile without modifying user data?',
  },
  {
    domId: 'ovr-rec-default-dashboard',
    opId: 'restore-default-dashboard',
    title: 'Restore Default Dashboard Layout',
    message: 'Reset Intelligence widgets, Tactical Information Panels, and HUD layout to defaults?',
  },
  {
    domId: 'ovr-rec-module-config',
    opId: 'restore-module-config',
    title: 'Restore Default Module Configuration',
    message: 'Re-enable all controllable modules to their default enabled state?',
  },
  {
    domId: 'ovr-rec-restart-modules',
    opId: 'restart-supported-modules',
    title: 'Restart Supported Modules',
    message: 'Resume paused real-time telemetry, purge expired notifications, and refresh intelligence diagnostics?',
  },
  {
    domId: 'ovr-rec-clear-temp',
    opId: 'clear-temp-session',
    title: 'Clear Temporary Session State',
    message: 'Clear temporary session buffers while keeping all persistent IndexedDB records intact?',
  },
  {
    domId: 'ovr-rec-recover-config',
    opId: 'recover-invalid-config',
    title: 'Recover Invalid Override Configuration',
    message: 'Validate and sanitize stored Override Mode configuration against the official schema?',
  },
  {
    domId: 'ovr-rec-validate-settings',
    opId: 'validate-stored-settings',
    title: 'Validate Stored ARCANIS Settings',
    message: 'Validate stored application settings against the v1 schema without deleting saved records?',
  },
]);

function formatShortTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return `${d.toISOString().slice(0, 10)} ${d.toTimeString().slice(0, 8)}`;
}

function healthVariant(status) {
  switch (status) {
    case DIAGNOSTIC_HEALTH_STATES.HEALTHY:
      return 'ready';
    case DIAGNOSTIC_HEALTH_STATES.ERROR:
      return 'error';
    case DIAGNOSTIC_HEALTH_STATES.WARNING:
      return 'warn';
    default:
      return 'muted';
  }
}

export class OverrideView {
  /**
   * @param {{
   *   overrideEngine: import('../override/override-engine.js').OverrideControlEngine,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   modalManager?: import('./modal-manager.js').ModalManager | null,
   *   onNavigate?: (mode: string) => void,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ overrideEngine, stateManager, eventManager, modalManager = null, onNavigate = null, onConfirmAction = null }) {
    this.overrideEngine = overrideEngine;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.modalManager = modalManager;
    this.onNavigate = onNavigate;
    this.onConfirmAction = onConfirmAction;

    this.el = {};
    this._phaseFilter = 'all';
    this._logFilters = { search: '', eventType: 'all', date: '' };
    this._mounted = false;
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      modeBadge: $('ovr-mode-badge'),
      currentState: $('ovr-current-state'),
      activeProfile: $('ovr-active-profile'),
      systemHealth: $('ovr-system-health'),
      activeModulesCount: $('ovr-active-modules-count'),
      activeTasksCount: $('ovr-active-tasks-count'),
      activatedAt: $('ovr-activated-at'),
      deactivatedAt: $('ovr-deactivated-at'),
      btnActivate: $('ovr-btn-activate'),
      btnDeactivate: $('ovr-btn-deactivate'),
      btnSetReady: $('ovr-btn-set-ready'),
      btnSetRestricted: $('ovr-btn-set-restricted'),
      tasksList: $('ovr-tasks-list'),
      tasksEmpty: $('ovr-tasks-empty'),
      historyList: $('ovr-history-list'),
      historyEmpty: $('ovr-history-empty'),

      profilesGrid: $('ovr-profiles-grid'),
      btnRestorePrevProfile: $('ovr-btn-restore-prev-profile'),
      customProfileForm: $('ovr-custom-profile-form'),
      cpName: $('ovr-cp-name'),
      cpDesc: $('ovr-cp-desc'),
      cpTarget: $('ovr-cp-target'),
      cpHudDensity: $('ovr-cp-hud-density'),
      cpHudVisible: $('ovr-cp-hud-visible'),

      modulePhaseFilter: $('ovr-module-phase-filter'),
      modulesContainer: $('ovr-modules-container'),

      btnOpenFullReset: $('ovr-btn-open-full-reset'),

      btnRunDiagnostics: $('ovr-btn-run-diagnostics'),
      diagOverall: $('ovr-diag-overall'),
      diagLastRun: $('ovr-diag-last-run'),
      diagHealthyCount: $('ovr-diag-healthy-count'),
      diagWarnCount: $('ovr-diag-warn-count'),
      diagErrCount: $('ovr-diag-err-count'),
      diagList: $('ovr-diag-list'),
      diagEmpty: $('ovr-diag-empty'),

      logSearch: $('ovr-log-search'),
      logType: $('ovr-log-type'),
      logDate: $('ovr-log-date'),
      btnExportLogs: $('ovr-btn-export-logs'),
      btnClearLogs: $('ovr-btn-clear-logs'),
      logList: $('ovr-log-list'),
      logEmpty: $('ovr-log-empty'),
    };

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _confirm(cfg) {
    if (typeof this.onConfirmAction === 'function') {
      this.onConfirmAction(cfg);
    } else if (typeof cfg.onConfirm === 'function') {
      void cfg.onConfirm();
    }
  }

  _toast(message, variant = 'cyan') {
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, { message, variant });
  }

  _bindEvents() {
    this.el.btnActivate?.addEventListener('click', () => {
      this._confirm({
        title: 'Activate Override Mode',
        message:
          'Activate application-level Override Mode? This unlocks profile switching, module toggles, and safe recovery controls strictly inside ARCANIS permissions.',
        confirmLabel: 'Activate Override',
        onConfirm: async () => {
          const res = await this.overrideEngine.activateOverride({ confirmed: true });
          this._toast(res.ok ? 'Override Mode activated.' : res.error, res.ok ? 'cyan' : 'error');
        },
      });
    });

    this.el.btnDeactivate?.addEventListener('click', async () => {
      const res = await this.overrideEngine.deactivateOverride();
      this._toast(res.ok ? 'Override Mode deactivated; Normal Mode restored.' : res.error, res.ok ? 'default' : 'error');
    });

    this.el.btnSetReady?.addEventListener('click', () => {
      const res = this.overrideEngine.setOverrideState(OVERRIDE_STATES.READY, 'User prepared Override Ready state');
      this._toast(res.ok ? 'Override state set to Override Ready.' : res.error, res.ok ? 'cyan' : 'error');
    });

    this.el.btnSetRestricted?.addEventListener('click', () => {
      this._confirm({
        title: 'Enter Restricted Mode',
        message: 'Switch Override Control to Restricted Mode? Override activation will be blocked until Normal or Override Ready is restored.',
        confirmLabel: 'Set Restricted Mode',
        onConfirm: () => {
          const res = this.overrideEngine.setOverrideState(OVERRIDE_STATES.RESTRICTED, 'User enabled Restricted Mode');
          this._toast(res.ok ? 'Override state set to Restricted Mode.' : res.error, res.ok ? 'warn' : 'error');
        },
      });
    });

    this.el.btnRestorePrevProfile?.addEventListener('click', async () => {
      const res = await this.overrideEngine.restorePreviousProfile();
      this._toast(res.ok ? `Restored profile: ${res.profile.name}` : res.error, res.ok ? 'cyan' : 'error');
    });

    this.el.customProfileForm?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const res = await this.overrideEngine.createCustomProfile({
        name: this.el.cpName?.value || '',
        description: this.el.cpDesc?.value || '',
        targetMode: this.el.cpTarget?.value || APP_MODES.DASHBOARD,
        hudDensity: this.el.cpHudDensity?.value || 'standard',
        hudVisible: this.el.cpHudVisible ? this.el.cpHudVisible.checked : true,
      });
      if (res.ok) {
        this.el.customProfileForm.reset();
        if (this.el.cpHudVisible) this.el.cpHudVisible.checked = true;
        this._toast(`Saved custom profile "${res.profile.name}".`, 'cyan');
      } else {
        this._toast(res.error || 'Unable to save custom profile.', 'error');
      }
    });

    this.el.modulePhaseFilter?.addEventListener('change', (e) => {
      this._phaseFilter = e.target.value || 'all';
      this.render(this.stateManager.getState());
    });

    for (const cfg of EMERGENCY_BUTTONS) {
      const btn = document.getElementById(cfg.domId);
      btn?.addEventListener('click', () => {
        this._confirm({
          title: cfg.title,
          message: cfg.message,
          confirmLabel: 'Execute Control',
          onConfirm: async () => {
            const res = await this.overrideEngine.runEmergencyControl(cfg.actionId, { confirmed: true });
            this._toast(res.ok ? res.summary : res.error, res.ok ? 'warn' : 'error');
          },
        });
      });
    }

    this.el.btnOpenFullReset?.addEventListener('click', () => {
      if (typeof this.onNavigate === 'function') {
        this.onNavigate(APP_MODES.SETTINGS);
        this._toast('Opened Settings → Storage for explicit Full Data Reset.', 'default');
      }
    });

    this.el.btnRunDiagnostics?.addEventListener('click', async () => {
      const res = await this.overrideEngine.runSystemDiagnostics();
      this._toast(
        `Diagnostics complete: ${res.overallHealth} (${res.summary.healthy}/${res.summary.total} healthy).`,
        res.overallHealth === DIAGNOSTIC_HEALTH_STATES.ERROR ? 'error' : 'cyan'
      );
    });

    for (const cfg of RECOVERY_BUTTONS) {
      const btn = document.getElementById(cfg.domId);
      btn?.addEventListener('click', () => {
        this._confirm({
          title: cfg.title,
          message: cfg.message,
          confirmLabel: 'Run Recovery',
          onConfirm: async () => {
            const res = await this.overrideEngine.runRecovery(cfg.opId, { confirmed: true });
            this._toast(res.ok ? res.summary : res.error, res.ok ? 'cyan' : 'error');
          },
        });
      });
    }

    this.el.logSearch?.addEventListener('input', (e) => {
      this._logFilters.search = e.target.value || '';
      this._renderLogs();
    });
    this.el.logType?.addEventListener('change', (e) => {
      this._logFilters.eventType = e.target.value || 'all';
      this._renderLogs();
    });
    this.el.logDate?.addEventListener('change', (e) => {
      this._logFilters.date = e.target.value || '';
      this._renderLogs();
    });

    this.el.btnExportLogs?.addEventListener('click', () => {
      const exported = this.overrideEngine.exportLogsJson();
      if (typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof document !== 'undefined') {
        const blob = new Blob([exported.json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = exported.fileName;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      this._toast(`Exported ${exported.fileName}.`, 'cyan');
    });

    this.el.btnClearLogs?.addEventListener('click', () => {
      this._confirm({
        title: 'Clear Override Event Logs',
        message: 'Clear stored Override Mode event history from local IndexedDB? This does not affect Missions, Objectives, or Settings.',
        confirmLabel: 'Clear Override Logs',
        onConfirm: async () => {
          await this.overrideEngine.clearLogs();
          this._toast('Cleared Override event logs.', 'warn');
        },
      });
    });
  }

  render(state) {
    if (!this._mounted || !this.overrideEngine) return;
    const ovr = state?.override;
    if (!ovr) return;

    this._renderOverview(ovr);
    this._renderProfiles(ovr);
    this._renderModules(ovr);
    this._renderDiagnostics(ovr);
    this._renderLogs();
  }

  _renderOverview(ovr) {
    const isActive = ovr.state === OVERRIDE_STATES.ACTIVE;
    const isRestricted = ovr.state === OVERRIDE_STATES.RESTRICTED;

    if (this.el.modeBadge) {
      this.el.modeBadge.textContent = String(ovr.state || OVERRIDE_STATES.NORMAL).toUpperCase();
      this.el.modeBadge.className = `hud-status hud-status--${isActive ? 'warn' : isRestricted ? 'error' : 'ready'}`;
    }
    if (this.el.currentState) this.el.currentState.textContent = ovr.state || OVERRIDE_STATES.NORMAL;

    const allProfiles = this.overrideEngine.getAllProfiles();
    const activeProf = allProfiles.find((p) => p.id === ovr.activeProfileId);
    if (this.el.activeProfile) this.el.activeProfile.textContent = activeProf ? activeProf.name : ovr.activeProfileId;

    if (this.el.systemHealth) {
      const h = ovr.diagnostics?.overallHealth || DIAGNOSTIC_HEALTH_STATES.NOT_TESTED;
      this.el.systemHealth.textContent = h;
      this.el.systemHealth.className = `overview-metric__value overview-metric__value--${healthVariant(h)}`;
    }

    const modules = Array.isArray(ovr.modules) ? ovr.modules : [];
    const enabledCount = modules.filter((m) => m.enabled).length;
    if (this.el.activeModulesCount) this.el.activeModulesCount.textContent = `${enabledCount}/${modules.length}`;

    const tasks = Array.isArray(ovr.activeTasks) ? ovr.activeTasks : [];
    if (this.el.activeTasksCount) this.el.activeTasksCount.textContent = String(tasks.length);
    if (this.el.activatedAt) this.el.activatedAt.textContent = formatShortTime(ovr.activatedAt);
    if (this.el.deactivatedAt) this.el.deactivatedAt.textContent = formatShortTime(ovr.deactivatedAt);

    if (this.el.btnActivate) this.el.btnActivate.disabled = isActive || isRestricted;
    if (this.el.btnDeactivate) this.el.btnDeactivate.disabled = ovr.state === OVERRIDE_STATES.NORMAL;

    if (this.el.tasksList && this.el.tasksEmpty) {
      this.el.tasksList.replaceChildren();
      if (tasks.length === 0) {
        this.el.tasksList.hidden = true;
        this.el.tasksEmpty.hidden = false;
      } else {
        this.el.tasksEmpty.hidden = true;
        this.el.tasksList.hidden = false;
        for (const t of tasks) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          li.textContent = t;
          this.el.tasksList.appendChild(li);
        }
      }
    }

    if (this.el.historyList && this.el.historyEmpty) {
      const hist = Array.isArray(ovr.activationHistory) ? ovr.activationHistory.slice(0, 8) : [];
      this.el.historyList.replaceChildren();
      if (hist.length === 0) {
        this.el.historyList.hidden = true;
        this.el.historyEmpty.hidden = false;
      } else {
        this.el.historyEmpty.hidden = true;
        this.el.historyList.hidden = false;
        for (const h of hist) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          li.textContent = `${h.action} (${h.profileId}) · ${formatShortTime(h.timestamp)}`;
          this.el.historyList.appendChild(li);
        }
      }
    }
  }

  _renderProfiles(ovr) {
    if (!this.el.profilesGrid) return;
    const profiles = this.overrideEngine.getAllProfiles();
    this.el.profilesGrid.replaceChildren();

    for (const prof of profiles) {
      const isCurrent = prof.id === ovr.activeProfileId;
      const card = document.createElement('div');
      card.className = `ovr-profile-card${isCurrent ? ' ovr-profile-card--active' : ''}`;

      const top = document.createElement('div');
      top.className = 'ovr-profile-card__head';

      const title = document.createElement('strong');
      title.textContent = prof.name;

      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${isCurrent ? 'ready' : prof.builtIn ? 'muted' : 'warn'}`;
      badge.textContent = isCurrent ? 'ACTIVE' : prof.builtIn ? 'OFFICIAL' : 'CUSTOM';
      top.append(title, badge);

      const desc = document.createElement('p');
      desc.className = 'setting-row__desc';
      desc.textContent = prof.description;

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.textContent = `Target: ${prof.targetMode} · HUD: ${prof.hudDensity}${prof.hudVisible === false ? ' (hidden)' : ''}`;

      const actions = document.createElement('div');
      actions.className = 'intel-actions-row';

      const applyBtn = document.createElement('button');
      applyBtn.type = 'button';
      applyBtn.className = `hud-btn hud-btn--sm ${isCurrent ? 'hud-btn--ghost' : 'hud-btn--primary'}`;
      applyBtn.textContent = isCurrent ? 'Applied' : 'Activate';
      applyBtn.disabled = isCurrent;
      applyBtn.addEventListener('click', async () => {
        const res = await this.overrideEngine.applyProfile(prof.id, { navigate: false });
        this._toast(res.ok ? `Switched to ${prof.name}.` : res.error, res.ok ? 'cyan' : 'error');
      });

      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      openBtn.textContent = 'Apply & Open';
      openBtn.addEventListener('click', async () => {
        const res = await this.overrideEngine.applyProfile(prof.id, { navigate: true });
        this._toast(res.ok ? `Opened ${prof.name}.` : res.error, res.ok ? 'cyan' : 'error');
      });

      actions.append(applyBtn, openBtn);

      if (!prof.builtIn) {
        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'hud-btn camera-btn--danger hud-btn--sm';
        delBtn.textContent = 'Delete';
        delBtn.addEventListener('click', () => {
          this._confirm({
            title: `Delete Custom Profile "${prof.name}"`,
            message: 'Remove this custom operational profile from LocalStorage?',
            confirmLabel: 'Delete Profile',
            onConfirm: async () => {
              const res = await this.overrideEngine.deleteCustomProfile(prof.id);
              this._toast(res.ok ? `Deleted profile "${prof.name}".` : res.error, res.ok ? 'warn' : 'error');
            },
          });
        });
        actions.appendChild(delBtn);
      }

      card.append(top, desc, meta, actions);
      this.el.profilesGrid.appendChild(card);
    }
  }

  _renderModules(ovr) {
    if (!this.el.modulesContainer) return;
    const modules = Array.isArray(ovr.modules) ? ovr.modules : [];
    const filtered =
      this._phaseFilter === 'all' ? modules : modules.filter((m) => m.phase.startsWith(this._phaseFilter));

    this.el.modulesContainer.replaceChildren();

    const grouped = new Map();
    for (const m of filtered) {
      if (!grouped.has(m.phase)) grouped.set(m.phase, []);
      grouped.get(m.phase).push(m);
    }

    for (const [phaseName, items] of grouped.entries()) {
      const group = document.createElement('div');
      group.className = 'ovr-module-group';

      const heading = document.createElement('h3');
      heading.className = 'hud-section-eyebrow ovr-module-group__title';
      heading.textContent = phaseName;
      group.appendChild(heading);

      const list = document.createElement('div');
      list.className = 'ovr-module-grid';

      for (const mod of items) {
        const card = document.createElement('div');
        card.className = 'ovr-module-card';

        const head = document.createElement('div');
        head.className = 'ovr-profile-card__head';
        const nameEl = document.createElement('strong');
        nameEl.textContent = mod.name;
        const statusEl = document.createElement('span');
        statusEl.className = `hud-status hud-status--${healthVariant(mod.health)}`;
        statusEl.textContent = `${mod.state} · ${mod.health}`;
        head.append(nameEl, statusEl);

        const desc = document.createElement('p');
        desc.className = 'setting-row__desc';
        desc.textContent = mod.description;

        const depLine = document.createElement('p');
        depLine.className = 'camera-privacy-note';
        depLine.textContent = `Deps: ${mod.dependencies.length ? mod.dependencies.join(', ') : 'None'}${mod.critical ? ' · CRITICAL' : ''}`;

        const actions = document.createElement('div');
        actions.className = 'intel-actions-row';

        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = `hud-btn hud-btn--sm ${mod.enabled ? 'hud-btn--secondary' : 'hud-btn--primary'}`;
        toggleBtn.textContent = mod.critical ? 'Protected' : mod.enabled ? 'Disable' : 'Enable';
        toggleBtn.disabled = mod.critical || !mod.available;
        toggleBtn.addEventListener('click', async () => {
          const nextEnabled = !mod.enabled;
          const res = await this.overrideEngine.setModuleEnabled(mod.id, nextEnabled);
          if (res.requiresConfirmation) {
            this._confirm({
              title: `Disable ${mod.name}?`,
              message: res.warning,
              confirmLabel: 'Disable Anyway',
              onConfirm: async () => {
                const confirmed = await this.overrideEngine.setModuleEnabled(mod.id, false, {
                  acknowledgeDependencyWarning: true,
                });
                this._toast(confirmed.ok ? `${mod.name} disabled.` : confirmed.error, confirmed.ok ? 'warn' : 'error');
              },
            });
          } else {
            this._toast(res.ok ? `${mod.name} ${nextEnabled ? 'enabled' : 'disabled'}.` : res.error, res.ok ? 'cyan' : 'error');
          }
        });

        const restartBtn = document.createElement('button');
        restartBtn.type = 'button';
        restartBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        restartBtn.textContent = 'Restart';
        restartBtn.disabled = !mod.available;
        restartBtn.addEventListener('click', async () => {
          const res = await this.overrideEngine.restartModule(mod.id);
          this._toast(res.ok ? `Restarted ${mod.name}.` : res.error, res.ok ? 'cyan' : 'error');
        });

        const diagBtn = document.createElement('button');
        diagBtn.type = 'button';
        diagBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
        diagBtn.textContent = 'Check';
        diagBtn.addEventListener('click', async () => {
          const res = await this.overrideEngine.runModuleDiagnostic(mod.id);
          if (res.ok) {
            this._openModuleInspectModal(mod, res.report);
          }
        });

        actions.append(toggleBtn, restartBtn, diagBtn);
        card.append(head, desc, depLine, actions);
        list.appendChild(card);
      }

      group.appendChild(list);
      this.el.modulesContainer.appendChild(group);
    }
  }

  _openModuleInspectModal(mod, report) {
    if (!this.modalManager) {
      this._toast(`${mod.name}: ${report.health} (${report.state})`, 'cyan');
      return;
    }
    const container = document.createElement('div');
    const dl = document.createElement('dl');
    dl.className = 'diag-list';
    const rows = [
      ['Module ID', mod.id],
      ['Phase', mod.phase],
      ['Runtime State', report.state],
      ['Health', report.health],
      ['Version', `v${mod.version}`],
      ['Critical Protected', mod.critical ? 'Yes' : 'No'],
      ['Dependencies', mod.dependencies.length ? mod.dependencies.join(', ') : 'None'],
      ['Checked At', formatShortTime(report.checkedAt)],
    ];
    for (const [k, v] of rows) {
      const row = document.createElement('div');
      row.className = 'diag-row';
      const dt = document.createElement('dt');
      dt.textContent = k;
      const dd = document.createElement('dd');
      dd.textContent = v;
      row.append(dt, dd);
      dl.appendChild(row);
    }
    container.appendChild(dl);
    this.modalManager.open({
      title: `Module Diagnostic — ${mod.name}`,
      content: container,
      actions: [{ label: 'Close', variant: 'primary' }],
    });
  }

  _renderDiagnostics(ovr) {
    const diag = ovr.diagnostics;
    if (!diag) return;

    if (this.el.diagOverall) {
      this.el.diagOverall.textContent = diag.overallHealth || DIAGNOSTIC_HEALTH_STATES.NOT_TESTED;
      this.el.diagOverall.className = `hud-status hud-status--${healthVariant(diag.overallHealth)}`;
    }
    if (this.el.diagLastRun) this.el.diagLastRun.textContent = formatShortTime(diag.lastRunAt);
    if (this.el.diagHealthyCount) this.el.diagHealthyCount.textContent = String(diag.summary?.healthy ?? 0);
    if (this.el.diagWarnCount) this.el.diagWarnCount.textContent = String(diag.summary?.warning ?? 0);
    if (this.el.diagErrCount) this.el.diagErrCount.textContent = String(diag.summary?.error ?? 0);

    if (!this.el.diagList || !this.el.diagEmpty) return;
    const checks = Array.isArray(diag.checks) ? diag.checks : [];
    this.el.diagList.replaceChildren();

    if (checks.length === 0) {
      this.el.diagList.hidden = true;
      this.el.diagEmpty.hidden = false;
      return;
    }

    this.el.diagEmpty.hidden = true;
    this.el.diagList.hidden = false;

    for (const c of checks) {
      const li = document.createElement('li');
      li.className = 'ovr-diag-row';

      const info = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = c.label;
      const detail = document.createElement('p');
      detail.className = 'setting-row__desc';
      detail.textContent = c.detail;
      info.append(title, detail);

      const pill = document.createElement('span');
      pill.className = `hud-status hud-status--${healthVariant(c.status)}`;
      pill.textContent = c.status;

      li.append(info, pill);
      this.el.diagList.appendChild(li);
    }
  }

  _renderLogs() {
    if (!this.el.logList || !this.el.logEmpty || !this.overrideEngine) return;
    const logs = this.overrideEngine.getLogs(this._logFilters);
    this.el.logList.replaceChildren();

    if (logs.length === 0) {
      this.el.logList.hidden = true;
      this.el.logEmpty.hidden = false;
      return;
    }

    this.el.logEmpty.hidden = true;
    this.el.logList.hidden = false;

    for (const entry of logs.slice(0, 60)) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const head = document.createElement('div');
      head.className = 'ovr-profile-card__head';
      const title = document.createElement('strong');
      title.textContent = `${entry.eventType} · ${entry.relatedModule}`;
      const res = document.createElement('span');
      res.className = `hud-status hud-status--${entry.result === 'SUCCESS' ? 'ready' : entry.result === 'BLOCKED' ? 'warn' : 'error'}`;
      res.textContent = entry.result;
      head.append(title, res);

      const desc = document.createElement('p');
      desc.className = 'setting-row__desc';
      desc.textContent = entry.description;

      const time = document.createElement('p');
      time.className = 'camera-privacy-note';
      time.textContent = `${entry.id} · ${formatShortTime(entry.timestamp)}`;

      li.append(head, desc, time);
      this.el.logList.appendChild(li);
    }
  }

  destroy() {
    this._mounted = false;
  }
}
