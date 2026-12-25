/**
 * ARCANIS — The Arcane Vision Engine
 * Camera Controls & HUD View Controller (Phase 01 — Milestone 03)
 *
 * Keeps interface binding and DOM updates cleanly separated from WebRTC
 * stream management inside CameraManager.
 */

import {
  CAMERA_FACING_MODES,
  CAMERA_RESOLUTION_PROFILES,
  CAMERA_STATES,
} from '../utils/constants.js';
import { getCameraResolutionProfile } from './camera-manager.js';

export const MODULE_META = Object.freeze({
  name: 'CameraControls',
  milestone: 'Phase 01 — Milestone 03',
  implemented: true,
});

export class CameraControls {
  /**
   * @param {{
   *   cameraManager: import('./camera-manager.js').CameraManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   * }} deps
   */
  constructor({ cameraManager, stateManager }) {
    this.cameraManager = cameraManager;
    this.stateManager = stateManager;
    this.elements = {};
  }

  /**
   * Bind camera HUD DOM controls and attach the preview <video> element.
   */
  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      video: document.getElementById('camera-video'),
      frame: document.getElementById('camera-hud-frame'),
      liveBadge: document.getElementById('camera-live-badge'),
      modeOverlay: document.getElementById('camera-mode-overlay'),
      scanAccent: document.getElementById('camera-scan-accent'),
      loadingOverlay: document.getElementById('camera-loading-overlay'),
      emptyState: document.getElementById('camera-empty-state'),
      errorState: document.getElementById('camera-error-state'),
      errorMessage: document.getElementById('camera-error-message'),

      startBtn: document.getElementById('btn-camera-start'),
      emptyStartBtn: document.getElementById('btn-camera-empty-start'),
      stopBtn: document.getElementById('btn-camera-stop'),
      switchBtn: document.getElementById('btn-camera-switch'),
      retryBtn: document.getElementById('btn-camera-retry'),
      resolutionButtons: Array.from(document.querySelectorAll('.resolution-option[data-resolution-id]')),
      resolutionHint: document.getElementById('camera-resolution-hint'),

      infoStatus: document.getElementById('cam-info-status'),
      infoFacing: document.getElementById('cam-info-facing'),
      infoWidth: document.getElementById('cam-info-width'),
      infoHeight: document.getElementById('cam-info-height'),
      infoAspect: document.getElementById('cam-info-aspect'),
      infoTrack: document.getElementById('cam-info-track'),
      infoDevices: document.getElementById('cam-info-devices'),
    };

    this.cameraManager.init(this.elements.video);

    const handleStart = () => {
      void this.cameraManager.start();
    };

    if (this.elements.startBtn) {
      this.elements.startBtn.addEventListener('click', handleStart);
    }
    if (this.elements.emptyStartBtn) {
      this.elements.emptyStartBtn.addEventListener('click', handleStart);
    }
    if (this.elements.retryBtn) {
      this.elements.retryBtn.addEventListener('click', handleStart);
    }
    if (this.elements.stopBtn) {
      this.elements.stopBtn.addEventListener('click', () => {
        this.cameraManager.stop('user');
      });
    }
    if (this.elements.switchBtn) {
      this.elements.switchBtn.addEventListener('click', () => {
        void this.cameraManager.switchCamera();
      });
    }

    for (const btn of this.elements.resolutionButtons) {
      btn.addEventListener('click', () => {
        const resId = btn.dataset.resolutionId;
        if (resId) {
          void this.cameraManager.setResolutionProfile(resId);
        }
      });
    }

    this.render(this.stateManager.getState());
  }

  /**
   * Synchronize Camera HUD visuals, buttons, and real telemetry with state.
   * @param {object} state
   */
  render(state) {
    if (!this.elements.frame) return;

    const cam = state.camera;
    const isLive = cam.status === CAMERA_STATES.ACTIVE;
    const isLoading = cam.status === CAMERA_STATES.REQUESTING;
    const hasError = Boolean(cam.error) && (cam.status === CAMERA_STATES.ERROR || cam.status === CAMERA_STATES.DENIED);

    // Video element live & mirror state
    if (this.elements.video) {
      this.elements.video.classList.toggle('is-live', isLive);
      this.elements.video.classList.toggle('is-mirrored', Boolean(cam.isMirrored));
    }

    // Frame active class & overlays
    this.elements.frame.classList.toggle('is-live', isLive);
    if (this.elements.liveBadge) this.elements.liveBadge.hidden = !isLive;
    if (this.elements.scanAccent) this.elements.scanAccent.hidden = !isLive;
    if (this.elements.loadingOverlay) this.elements.loadingOverlay.hidden = !isLoading;
    if (this.elements.emptyState) this.elements.emptyState.hidden = isLive || isLoading || hasError;
    if (this.elements.errorState) this.elements.errorState.hidden = !hasError;

    if (hasError && this.elements.errorMessage) {
      this.elements.errorMessage.textContent = cam.error.message;
    }

    const facingShort = cam.facingMode === CAMERA_FACING_MODES.ENVIRONMENT ? 'BACK' : 'FRONT';
    const facingFull =
      cam.facingMode === CAMERA_FACING_MODES.ENVIRONMENT
        ? 'Back Camera (environment)'
        : 'Front Camera (user)';

    if (this.elements.modeOverlay) {
      const resLabel =
        isLive && cam.resolution.width > 0 && cam.resolution.height > 0
          ? `${facingShort} · ${cam.resolution.width}×${cam.resolution.height}`
          : `${facingShort} · STANDBY`;
      this.elements.modeOverlay.textContent = resLabel;
    }

    // Control buttons
    if (this.elements.startBtn) {
      this.elements.startBtn.disabled = isLive || isLoading;
    }
    if (this.elements.stopBtn) {
      this.elements.stopBtn.disabled = !isLive && !isLoading;
    }
    if (this.elements.switchBtn) {
      const singleCamLocked = cam.deviceCount === 1;
      this.elements.switchBtn.disabled = isLoading || singleCamLocked;
      this.elements.switchBtn.textContent = singleCamLocked
        ? 'Single Camera'
        : `Switch (${cam.facingMode === CAMERA_FACING_MODES.USER ? 'Back' : 'Front'})`;
    }

    // Resolution profile selector
    const profile = getCameraResolutionProfile(cam.resolutionProfileId);
    for (const btn of this.elements.resolutionButtons) {
      const selected = btn.dataset.resolutionId === profile.id;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
      btn.disabled = isLoading;
    }

    if (this.elements.resolutionHint) {
      const actualNote =
        isLive && cam.resolution.width > 0
          ? `Actual stream: ${cam.resolution.width} × ${cam.resolution.height}`
          : 'Actual resolution is reported after the camera starts.';
      this.elements.resolutionHint.textContent = `Preferred target: ${profile.label} (${profile.targetText}). ${actualNote}`;
    }

    // Real Camera Information Readout (zero fabricated data)
    this._setInfo(
      this.elements.infoStatus,
      cam.displayStatus,
      isLive ? 'ready' : hasError ? 'error' : isLoading ? 'warn' : 'muted'
    );
    this._setInfo(this.elements.infoFacing, facingFull, isLive ? 'cyan' : 'muted');
    this._setInfo(
      this.elements.infoWidth,
      isLive && cam.resolution.width > 0 ? `${cam.resolution.width} px` : '—',
      isLive ? 'cyan' : 'muted'
    );
    this._setInfo(
      this.elements.infoHeight,
      isLive && cam.resolution.height > 0 ? `${cam.resolution.height} px` : '—',
      isLive ? 'cyan' : 'muted'
    );
    this._setInfo(
      this.elements.infoAspect,
      isLive && cam.aspectRatio ? cam.aspectRatio : '—',
      isLive ? 'warn' : 'muted'
    );
    this._setInfo(
      this.elements.infoTrack,
      cam.trackStatus || 'inactive',
      cam.trackStatus === 'live' ? 'ready' : 'muted'
    );

    if (this.elements.infoDevices) {
      const deviceText =
        typeof cam.deviceCount === 'number'
          ? `${cam.deviceCount} camera${cam.deviceCount === 1 ? '' : 's'} detected`
          : 'Detected after permission';
      this._setInfo(this.elements.infoDevices, deviceText, typeof cam.deviceCount === 'number' ? 'cyan' : 'muted');
    }
  }

  _setInfo(el, value, variant) {
    if (!el) return;
    el.textContent = value;
    el.className = `overview-metric__value overview-metric__value--${variant}`;
  }
}

export { CAMERA_RESOLUTION_PROFILES };
