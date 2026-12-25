/**
 * ARCANIS — The Arcane Vision Engine
 * Status Indicator & Notification Toast Manager (Milestone 02)
 */

import { SERVICE_STATUS, SYSTEM_EVENTS } from '../utils/constants.js';

export class StatusManager {
  /**
   * @param {{ eventManager?: import('../core/event-manager.js').EventManager | null }} [deps]
   */
  constructor({ eventManager = null } = {}) {
    this.eventManager = eventManager;
    this.elements = {
      systemPill: document.getElementById('status-system'),
      toastRegion: document.getElementById('status-toast-region'),
    };
  }

  init() {
    if (this.eventManager) {
      this.eventManager.on(SYSTEM_EVENTS.TOAST_SHOW, ({ message, variant, durationMs }) => {
        this.showToast(message, variant, durationMs);
      });
    }
  }

  /**
   * Synchronize Top Header system status indicator with real state.
   * @param {object} state
   */
  render(state) {
    const pill = this.elements.systemPill;
    if (!pill) return;

    let label = state.system.statusLabel || SERVICE_STATUS.INITIALIZING;
    let variant = 'warn';

    if (!state.system.online) {
      label = SERVICE_STATUS.OFFLINE;
      variant = 'offline';
    } else if (label === SERVICE_STATUS.READY) {
      variant = 'ready';
    } else if (label === SERVICE_STATUS.ERROR) {
      variant = 'error';
    }

    pill.className = `hud-status hud-status--${variant}`;
    const labelEl = pill.querySelector('.hud-status__text');
    if (labelEl) {
      labelEl.textContent = label;
    }
  }

  /**
   * Display a dismissible notification toast.
   * @param {string} message
   * @param {'default' | 'cyan' | 'warn' | 'error'} [variant='default']
   * @param {number} [durationMs=3200]
   */
  showToast(message, variant = 'default', durationMs = 3200) {
    if (!this.elements.toastRegion) return;

    const toast = document.createElement('div');
    toast.className = `hud-toast${variant !== 'default' ? ` hud-toast--${variant}` : ''}`;
    toast.setAttribute('role', 'status');

    const text = document.createElement('span');
    text.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'hud-toast__close';
    closeBtn.setAttribute('aria-label', 'Dismiss notification');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => toast.remove());

    toast.append(text, closeBtn);
    this.elements.toastRegion.appendChild(toast);

    window.setTimeout(() => {
      if (toast.isConnected) {
        toast.remove();
      }
    }, durationMs);
  }
}
