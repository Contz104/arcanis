/**
 * ARCANIS — The Arcane Vision Engine
 * Master UI Orchestrator (Phase 01 — Milestone 02)
 *
 * Coordinates Navigation, Dashboard, Activity Panel, Settings, Modals, and
 * Status Toasts via StateManager and EventManager without tight coupling.
 */

import { APP_CONFIG, SYSTEM_EVENTS } from '../utils/constants.js';
import { NavigationManager } from './navigation-manager.js';
import { DashboardView } from './dashboard-view.js';
import { ModalManager } from './modal-manager.js';
import { SettingsManager } from './settings.js';
import { CameraControls } from '../camera/camera-controls.js';
import { IntelligenceView } from './intelligence-view.js';

export class UIManager {
  /**
   * @param {{
   *   appState: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   systemManager: import('../core/system-manager.js').SystemManager,
   *   storageService: import('../services/storage-service.js').StorageService,
   *   activityManager: import('./activity-manager.js').ActivityManager,
   * }} deps
   */
  constructor({
    appState,
    eventManager,
    systemManager,
    storageService,
    activityManager,
    cameraManager,
    providerManager,
    processingPipeline,
    onRefreshDiagnostics,
  }) {
    this.appState = appState;
    this.eventManager = eventManager;
    this.systemManager = systemManager;
    this.storageService = storageService;
    this.activityManager = activityManager;
    this.cameraManager = cameraManager;

    this.rootEl = null;
    this.modalManager = new ModalManager();
    this.cameraControls = new CameraControls({
      cameraManager: this.cameraManager,
      stateManager: this.appState,
    });
    this.navigationManager = new NavigationManager({
      stateManager: this.appState,
      eventManager: this.eventManager,
    });
    this.intelligenceView = new IntelligenceView({
      stateManager: this.appState,
      eventManager: this.eventManager,
      providerManager,
      processingPipeline,
      onRefreshDiagnostics,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
    });
    this.dashboardView = new DashboardView({
      stateManager: this.appState,
      eventManager: this.eventManager,
      onNavigate: (mode) => this.navigationManager.navigate(mode),
      onOpenDiagnostics: () => this.openDiagnosticsModal(),
    });
    this.settingsManager = new SettingsManager({
      stateManager: this.appState,
      eventManager: this.eventManager,
      storageService: this.storageService,
      providerManager,
      onRefreshDiagnostics,
      onOpenDiagnostics: () => this.openDiagnosticsModal(),
      onConfirmAction: (cfg) => this.openConfirmationModal(cfg),
      onFullResetComplete: () => {
        this.activityManager.clear();
      },
    });
  }

  /**
   * Restore persisted UI preferences and mount all Milestone 02 HUD controllers.
   */
  init() {
    this.settingsManager.loadPersistedSettings();

    if (typeof document === 'undefined') return;

    this.rootEl = document.getElementById('arcanis-app');
    this.modalManager.init();
    this.navigationManager.init();
    this.dashboardView.init();
    this.intelligenceView.init();
    this.cameraControls.init();
    this.settingsManager.init();
    this.activityManager.mount();

    this.render(this.appState.getState());
    this.eventManager.emit(SYSTEM_EVENTS.UI_LOADED, { version: APP_CONFIG.VERSION });
  }

  /**
   * Synchronize all UI views cleanly with centralized state.
   * @param {object} state
   */
  render(state) {
    if (this.rootEl) {
      this.rootEl.dataset.mode = state.mode.current;
      this.rootEl.dataset.profile = state.performance.profileId;
      this.rootEl.dataset.readiness = state.system.readiness;
      this.rootEl.dataset.reducedMotion = String(Boolean(state.settings.reducedMotion));
    }

    this.navigationManager.render(state);
    this.dashboardView.render(state);
    this.intelligenceView.render(state);
    this.cameraControls.render(state);
    this.settingsManager.render(state);
    this.activityManager.render(state);
  }

  /**
   * Open the real-time System Diagnostics & Module Readiness modal.
   */
  openDiagnosticsModal() {
    const state = this.appState.getState();
    const caps = state.system.capabilities || {};
    const summary = this.systemManager.getModuleSummary();

    const container = document.createElement('div');

    const intro = document.createElement('p');
    intro.textContent = 'Live diagnostic snapshot reported by SystemManager. Unimplemented hardware/AI services are accurately flagged as unloaded.';
    container.appendChild(intro);

    const dl = document.createElement('dl');
    dl.className = 'diag-list';

    const rows = [
      ['Version', `v${state.app.version} (${state.app.milestone})`],
      ['System Status', state.system.online ? state.system.statusLabel : 'OFFLINE'],
      ['Modules Tracked', `${summary.active} Active · ${summary.staged} Staged`],
      ['Camera API / State', `${caps.cameraApi ? 'Supported' : 'Unavailable'} · ${state.camera.displayStatus}`],
      ['WebAssembly / Canvas 2D', `${caps.webAssembly ? 'Yes' : 'No'} · ${caps.canvas2d ? 'Yes' : 'No'}`],
      ['Storage Layer', `${state.system.storageMode}${state.system.indexedDbReady ? ' + IndexedDB' : ''}`],
      ['Free AI Policy', 'STRICT FREE ONLY · No Paid APIs'],
      ['PWA Worker', state.serviceWorker.status],
    ];

    for (const [label, value] of rows) {
      const row = document.createElement('div');
      row.className = 'diag-row';
      const dt = document.createElement('dt');
      dt.textContent = label;
      const dd = document.createElement('dd');
      dd.textContent = value;
      row.append(dt, dd);
      dl.appendChild(row);
    }

    container.appendChild(dl);

    this.modalManager.open({
      title: 'ARCANIS System Diagnostics',
      content: container,
      actions: [
        { label: 'Close', variant: 'primary' },
      ],
    });
  }

  /**
   * Open a reusable destructive/settings confirmation modal.
   * @param {{ title: string, message: string, confirmLabel: string, onConfirm: () => Promise<void> | void }} config
   */
  openConfirmationModal({ title, message, confirmLabel, onConfirm }) {
    this.modalManager.open({
      title,
      content: message,
      actions: [
        { label: 'Cancel', variant: 'ghost' },
        {
          label: confirmLabel || 'Confirm',
          variant: 'primary',
          onClick: () => {
            if (typeof onConfirm === 'function') {
              void onConfirm();
            }
          },
        },
      ],
    });
  }
}
