/**
 * ARCANIS — The Arcane Vision Engine
 * Status & Notification Manager (Foundation)
 */

import {
  AI_STATES,
  CAMERA_STATES,
  INIT_STATES,
  MODE_METADATA,
} from '../utils/constants.js';
import { getPerformanceProfile } from '../utils/performance.js';

const CAMERA_LABEL_MAP = Object.freeze({
  [CAMERA_STATES.STANDBY]: { text: 'Camera Standby', variant: 'idle' },
  [CAMERA_STATES.REQUESTING]: { text: 'Requesting Camera', variant: 'warn' },
  [CAMERA_STATES.ACTIVE]: { text: 'Camera Live', variant: 'active' },
  [CAMERA_STATES.STOPPED]: { text: 'Camera Stopped', variant: 'idle' },
  [CAMERA_STATES.DENIED]: { text: 'Permission Denied', variant: 'error' },
  [CAMERA_STATES.ERROR]: { text: 'Camera Error', variant: 'error' },
});

const AI_LABEL_MAP = Object.freeze({
  [AI_STATES.UNLOADED]: { text: 'AI Unloaded', variant: 'idle' },
  [AI_STATES.LOADING]: { text: 'Loading AI…', variant: 'warn' },
  [AI_STATES.READY]: { text: 'AI Ready', variant: 'active' },
  [AI_STATES.CACHED]: { text: 'AI Cached', variant: 'active' },
  [AI_STATES.ERROR]: { text: 'AI Error', variant: 'error' },
});

const INIT_LABEL_MAP = Object.freeze({
  [INIT_STATES.UNINITIALIZED]: 'Pending',
  [INIT_STATES.INITIALIZING]: 'Initializing…',
  [INIT_STATES.READY]: 'Foundation Ready',
  [INIT_STATES.ERROR]: 'Init Error',
});

export class StatusManager {
  constructor() {
    this.elements = {
      appVersion: document.getElementById('app-version'),
      cameraPill: document.getElementById('status-camera'),
      aiPill: document.getElementById('status-ai'),
      readoutInit: document.getElementById('readout-init'),
      readoutMode: document.getElementById('readout-mode'),
      readoutProfile: document.getElementById('readout-profile'),
      readoutSw: document.getElementById('readout-sw'),
      toastRegion: document.getElementById('status-toast-region'),
    };
  }

  /**
   * Synchronize status indicators with centralized application state.
   * @param {object} state
   */
  render(state) {
    if (this.elements.appVersion) {
      this.elements.appVersion.textContent = state.app.version;
    }

    const camMeta = CAMERA_LABEL_MAP[state.camera.status] || CAMERA_LABEL_MAP[CAMERA_STATES.STANDBY];
    this._applyPill(this.elements.cameraPill, camMeta.text, camMeta.variant);

    const aiMeta = AI_LABEL_MAP[state.ai.status] || AI_LABEL_MAP[AI_STATES.UNLOADED];
    this._applyPill(this.elements.aiPill, aiMeta.text, aiMeta.variant);

    if (this.elements.readoutInit) {
      this.elements.readoutInit.textContent = INIT_LABEL_MAP[state.app.initStatus] || state.app.initStatus;
    }

    if (this.elements.readoutMode) {
      const modeInfo = MODE_METADATA[state.mode.current];
      this.elements.readoutMode.textContent = modeInfo ? modeInfo.label : state.mode.current;
    }

    if (this.elements.readoutProfile) {
      const profile = getPerformanceProfile(state.performance.profileId);
      this.elements.readoutProfile.textContent = profile.label;
    }

    if (this.elements.readoutSw) {
      this.elements.readoutSw.textContent = state.serviceWorker.status;
    }
  }

  /**
   * Display a brief non-intrusive status toast.
   * @param {string} message
   * @param {number} durationMs
   */
  showToast(message, durationMs = 2600) {
    if (!this.elements.toastRegion) return;

    const toast = document.createElement('div');
    toast.className = 'toast-item';
    toast.textContent = message;
    this.elements.toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, durationMs);
  }

  _applyPill(pillEl, label, variant) {
    if (!pillEl) return;
    pillEl.className = `status-pill status-pill--${variant}`;
    const labelEl = pillEl.querySelector('.status-label');
    if (labelEl) {
      labelEl.textContent = label;
    }
  }
}
