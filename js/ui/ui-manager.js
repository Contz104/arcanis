/**
 * ARCANIS — The Arcane Vision Engine
 * Main UI & Navigation Shell Manager (Phase 01 — Milestone 01)
 */

import { APP_MODES, MODE_METADATA, SYSTEM_EVENTS } from '../utils/constants.js';

export class UIManager {
  /**
   * @param {{ appState: import('../core/state-manager.js').StateManager, eventManager?: import('../core/event-manager.js').EventManager | null }} deps
   */
  constructor({ appState, eventManager = null }) {
    this.appState = appState;
    this.eventManager = eventManager;
    this.rootEl = document.getElementById('arcanis-app');
    this.navButtons = Array.from(document.querySelectorAll('.nav-btn[data-mode]'));
    this.modePanel = document.getElementById('mode-panel');
    this.modePanelTitle = document.getElementById('mode-panel-title');
    this.modePanelBody = document.getElementById('mode-panel-body');
    this.closePanelBtn = document.getElementById('btn-close-panel');
  }

  /**
   * Bind foundational navigation listeners without starting camera or future features.
   */
  init() {
    for (const button of this.navButtons) {
      button.addEventListener('click', () => {
        const nextMode = button.dataset.mode;
        if (nextMode) {
          this.selectMode(nextMode);
        }
      });
    }

    if (this.closePanelBtn) {
      this.closePanelBtn.addEventListener('click', () => {
        this.hideModePanel();
      });
    }

    this.render(this.appState.getState());
  }

  /**
   * Switch active application mode cleanly in centralized state and emit event.
   * @param {string} nextMode
   */
  selectMode(nextMode) {
    const current = this.appState.getState().mode.current;
    if (nextMode === current) {
      if (nextMode !== APP_MODES.CAMERA) {
        this._openModePlaceholder(nextMode);
      }
      return;
    }

    this.appState.updateSlice('mode', {
      previous: current,
      current: nextMode,
    });

    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.MODE_CHANGED, {
        previous: current,
        current: nextMode,
      });
    }

    if (nextMode === APP_MODES.CAMERA) {
      this.hideModePanel();
    } else {
      this._openModePlaceholder(nextMode);
    }
  }

  /**
   * Synchronize root attributes and active navigation states with state store.
   * @param {object} state
   */
  render(state) {
    if (this.rootEl) {
      this.rootEl.dataset.mode = state.mode.current;
      this.rootEl.dataset.profile = state.performance.profileId;
      this.rootEl.dataset.readiness = state.system.readiness;
    }

    for (const button of this.navButtons) {
      const isActive = button.dataset.mode === state.mode.current;
      button.classList.toggle('is-active', isActive);
      button.setAttribute('aria-selected', String(isActive));
    }
  }

  hideModePanel() {
    if (this.modePanel) {
      this.modePanel.hidden = true;
    }
  }

  _openModePlaceholder(modeId) {
    const meta = MODE_METADATA[modeId];
    if (!meta || !this.modePanel || !this.modePanelTitle || !this.modePanelBody) return;

    this.modePanelTitle.textContent = meta.label;
    this.modePanelBody.replaceChildren();

    const summaryP = document.createElement('p');
    summaryP.textContent = meta.summary;

    const statusP = document.createElement('p');
    statusP.textContent = 'Module architecture is registered in SystemManager and reserved for its scheduled milestone.';

    const badge = document.createElement('span');
    badge.className = 'mode-panel-meta';
    badge.textContent = `Scheduled: ${meta.milestone}`;

    this.modePanelBody.append(summaryP, statusP, badge);
    this.modePanel.hidden = false;
  }
}
