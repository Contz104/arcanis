/**
 * ARCANIS — The Arcane Vision Engine
 * Camera Management System (Phase 01 — Milestone 04)
 *
 * Real WebRTC MediaDevices camera controller supporting:
 * - Desktop webcams & Android Front/Rear cameras
 * - Explicit user-triggered permission & stream startup (NEVER auto-starts)
 * - Clean track teardown before switching cameras (zero duplicate streams)
 * - Resolution profiles: Low (640×360), Balanced (960×540), High (1280×720)
 *   with automatic graceful fallback if constraints are unsupported
 * - Live measured video FPS (never fabricated)
 * - All 7 official permission/error states + devicechange & pagehide cleanup
 */

import {
  CAMERA_STATES,
  EVENTS,
  MODULE_STATUS,
  RESOLUTION_PROFILES,
} from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'camera-manager',
  name: 'Camera Management System',
  domain: 'camera',
  phase: 'Phase 01',
  milestone: 'P01-M04',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: true,
  description: 'Explicit-consent Desktop & Android WebRTC camera manager with lens switching, resolution profiles, live FPS, and safe track cleanup.',
  dependencies: ['core-app', 'privacy-guard'],
});

export function mapCameraError(err) {
  const name = String(err?.name || '');
  const message = String(err?.message || '');

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      state: CAMERA_STATES.PERMISSION_DENIED,
      code: 'PERMISSION_DENIED',
      message: 'Camera permission was denied. Allow camera access in your browser site settings to use live video.',
    };
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      state: CAMERA_STATES.CAMERA_UNAVAILABLE,
      code: 'CAMERA_UNAVAILABLE',
      message: 'No compatible camera device was detected on this system.',
    };
  }
  if (name === 'NotReadableError' || name === 'TrackStartError' || name === 'AbortError') {
    return {
      state: CAMERA_STATES.CAMERA_BUSY,
      code: 'CAMERA_BUSY',
      message: 'The camera is currently busy or locked by another application.',
    };
  }
  return {
    state: CAMERA_STATES.CAMERA_ERROR,
    code: name || 'CAMERA_ERROR',
    message: message || 'Unable to start camera stream.',
  };
}

export class CameraManager {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   configManager?: import('../core/config.js').ConfigManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   *   errorHandler?: import('../core/error-handler.js').ErrorHandler | null,
   *   mediaDevices?: MediaDevices | null,
   *   isSecureContext?: boolean | null,
   * }} deps
   */
  constructor({
    stateStore,
    eventBus,
    configManager = null,
    logger = null,
    errorHandler = null,
    mediaDevices = null,
    isSecureContext = null,
  }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.configManager = configManager;
    this.logger = logger;
    this.errorHandler = errorHandler;
    this._mediaDevicesOverride = mediaDevices;
    this._secureContextOverride = isSecureContext;

    /** @type {MediaStream | null} */
    this._stream = null;
    /** @type {HTMLVideoElement | null} */
    this._videoEl = null;
    this._activeDeviceId = '';
    this._facingMode = 'environment';
    this._resolutionProfile = 'balanced';
    this._availableDevices = [];
    this._starting = false;

    this._fpsHandle = null;
    this._fpsFrames = 0;
    this._fpsWindowStart = 0;
    this._lastVideoTime = -1;
    this._boundCleanups = [];
  }

  init() {
    if (this.configManager) {
      this._activeDeviceId = this.configManager.get('selectedCameraId') || '';
      this._facingMode = this.configManager.get('preferredFacingMode') || 'environment';
      this._resolutionProfile = this.configManager.get('resolutionProfile') || 'balanced';
    }

    this._bindLifecycleListeners();
    this._syncState();
    return this.getSnapshot();
  }

  attachVideoElement(videoEl) {
    this._videoEl = videoEl || null;
    if (this._videoEl && this._stream) {
      this._bindStreamToVideo(this._stream);
    }
  }

  isActive() {
    return Boolean(this._stream && this._stream.getVideoTracks().some((t) => t.readyState === 'live'));
  }

  getStream() {
    return this._stream;
  }

  getSnapshot() {
    return this.stateStore.getSlice('camera');
  }

  async enumerateCameras() {
    const md = this._resolveMediaDevices();
    if (!md || typeof md.enumerateDevices !== 'function') {
      this._availableDevices = [];
      this._syncState();
      return [];
    }
    try {
      const devices = await md.enumerateDevices();
      this._availableDevices = (devices || [])
        .filter((d) => d && d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId || '',
          label: d.label || `Camera ${idx + 1}`,
        }));
      this._syncState();
      return this._availableDevices.slice();
    } catch {
      return this._availableDevices.slice();
    }
  }

  /**
   * Explicitly start the camera stream (must only be called from user gesture/action).
   */
  async startCamera({
    deviceId = null,
    facingMode = null,
    resolutionProfile = null,
    videoElement = null,
  } = {}) {
    if (this._starting) {
      return { ok: false, error: 'Camera initialization is already in progress.' };
    }
    if (videoElement) this._videoEl = videoElement;
    if (resolutionProfile && RESOLUTION_PROFILES[resolutionProfile]) {
      this._resolutionProfile = resolutionProfile;
    }
    if (facingMode === 'user' || facingMode === 'environment') {
      this._facingMode = facingMode;
    }
    if (typeof deviceId === 'string') {
      this._activeDeviceId = deviceId;
    }

    // 1. Validate secure context & browser API
    if (!this._isSecure()) {
      const msg = 'HTTPS or localhost is required to access camera hardware.';
      this._setErrorState(CAMERA_STATES.SECURE_CONTEXT_REQUIRED, 'SECURE_CONTEXT_REQUIRED', msg);
      return { ok: false, state: CAMERA_STATES.SECURE_CONTEXT_REQUIRED, error: msg };
    }

    const md = this._resolveMediaDevices();
    if (!md || typeof md.getUserMedia !== 'function') {
      const msg = 'This browser does not support navigator.mediaDevices.getUserMedia().';
      this._setErrorState(CAMERA_STATES.UNSUPPORTED_BROWSER, 'UNSUPPORTED_BROWSER', msg);
      return { ok: false, state: CAMERA_STATES.UNSUPPORTED_BROWSER, error: msg };
    }

    this._starting = true;
    // Always tear down any previous stream first to prevent duplicate camera streams
    if (this._stream) {
      this._releaseStreamOnly();
    }

    this.stateStore.updateSlice('camera', {
      status: CAMERA_STATES.INITIALIZING,
      active: false,
      error: null,
    });

    try {
      const constraints = this._buildConstraints();
      let stream;
      try {
        stream = await md.getUserMedia(constraints);
      } catch (firstErr) {
        // Graceful fallback if specific resolution/deviceId is overconstrained
        if (firstErr?.name === 'OverconstrainedError' || firstErr?.name === 'ConstraintNotSatisfiedError') {
          this.logger?.warn('Camera', 'Requested resolution/camera constraint unsupported; falling back to default video stream.');
          stream = await md.getUserMedia({ video: true, audio: false });
        } else {
          throw firstErr;
        }
      }

      this._stream = stream;
      const track = stream.getVideoTracks()[0];
      const settings = typeof track?.getSettings === 'function' ? track.getSettings() : {};

      if (settings.deviceId) this._activeDeviceId = settings.deviceId;
      if (settings.facingMode === 'user' || settings.facingMode === 'environment') {
        this._facingMode = settings.facingMode;
      }

      if (track && typeof track.addEventListener === 'function') {
        track.addEventListener('ended', () => {
          if (this._stream === stream) {
            this.logger?.warn('Camera', 'Video track ended by system or hardware disconnect.');
            this.stopCamera('track-ended');
          }
        });
      }

      if (this._videoEl) {
        await this._bindStreamToVideo(stream);
      }

      await this.enumerateCameras();

      const width = Number(settings.width || this._videoEl?.videoWidth || 0);
      const height = Number(settings.height || this._videoEl?.videoHeight || 0);
      const sourceLabel = track?.label || (this._facingMode === 'user' ? 'Front Camera' : 'Rear / Primary Camera');
      const nowIso = new Date().toISOString();

      this.configManager?.update({
        selectedCameraId: this._activeDeviceId,
        preferredFacingMode: this._facingMode,
        resolutionProfile: this._resolutionProfile,
      });

      this.stateStore.updateSlice('privacy', {
        cameraPermission: 'granted',
        cameraActive: true,
      });

      this.stateStore.updateSlice('camera', {
        status: CAMERA_STATES.ACTIVE,
        active: true,
        sourceLabel,
        deviceId: this._activeDeviceId,
        facingMode: this._facingMode,
        resolutionProfile: this._resolutionProfile,
        resolution: { width, height },
        fps: 0,
        availableDevices: this._availableDevices.slice(),
        error: null,
        lastStartedAt: nowIso,
      });

      this._startFpsMeter();
      this.logger?.info('Camera', `Camera live: ${sourceLabel} (${width}×${height}, ${this._resolutionProfile}).`);
      this.eventBus.emit(EVENTS.CAMERA_READY, {
        sourceLabel,
        deviceId: this._activeDeviceId,
        facingMode: this._facingMode,
        resolution: { width, height },
        resolutionProfile: this._resolutionProfile,
        startedAt: nowIso,
      });

      return { ok: true, state: CAMERA_STATES.PERMISSION_GRANTED, resolution: { width, height }, sourceLabel };
    } catch (err) {
      const mapped = mapCameraError(err);
      if (mapped.state === CAMERA_STATES.PERMISSION_DENIED) {
        this.stateStore.updateSlice('privacy', { cameraPermission: 'denied', cameraActive: false });
      }
      this._setErrorState(mapped.state, mapped.code, mapped.message);
      return { ok: false, state: mapped.state, code: mapped.code, error: mapped.message };
    } finally {
      this._starting = false;
    }
  }

  /**
   * Immediately stop all active media tracks and clear the preview element.
   */
  stopCamera(reason = 'user') {
    const wasActive = Boolean(this._stream);
    this._stopFpsMeter();
    this._releaseStreamOnly();

    const nowIso = new Date().toISOString();
    this.stateStore.updateSlice('privacy', { cameraActive: false });
    this.stateStore.updateSlice('camera', {
      status: CAMERA_STATES.IDLE,
      active: false,
      sourceLabel: 'Inactive',
      resolution: { width: 0, height: 0 },
      fps: 0,
      lastStoppedAt: nowIso,
    });

    if (wasActive) {
      this.logger?.info('Camera', `Camera stopped cleanly (${reason}).`);
      this.eventBus.emit(EVENTS.CAMERA_STOPPED, { reason, stoppedAt: nowIso });
    }
    return { ok: true, reason };
  }

  /**
   * Switch between available cameras (Front ↔ Rear on mobile, or next enumerated webcam on desktop).
   */
  async switchCamera() {
    const wasActive = this.isActive();
    await this.enumerateCameras();

    if (this._availableDevices.length >= 2) {
      const idx = this._availableDevices.findIndex((d) => d.deviceId === this._activeDeviceId);
      const next = this._availableDevices[(idx + 1) % this._availableDevices.length];
      this._activeDeviceId = next.deviceId;
      this._facingMode = this._facingMode === 'user' ? 'environment' : 'user';
    } else {
      // Mobile fallback: flip facingMode directly without fixed deviceId
      this._activeDeviceId = '';
      this._facingMode = this._facingMode === 'user' ? 'environment' : 'user';
    }

    this.configManager?.update({
      selectedCameraId: this._activeDeviceId,
      preferredFacingMode: this._facingMode,
    });

    this.eventBus.emit(EVENTS.CAMERA_CHANGED, {
      deviceId: this._activeDeviceId,
      facingMode: this._facingMode,
      active: wasActive,
    });

    if (wasActive) {
      return this.startCamera({
        deviceId: this._activeDeviceId,
        facingMode: this._facingMode,
        resolutionProfile: this._resolutionProfile,
      });
    }

    this._syncState();
    return { ok: true, facingMode: this._facingMode, deviceId: this._activeDeviceId };
  }

  async selectCamera(deviceId) {
    this._activeDeviceId = String(deviceId || '');
    this.configManager?.update({ selectedCameraId: this._activeDeviceId });
    this.eventBus.emit(EVENTS.CAMERA_CHANGED, {
      deviceId: this._activeDeviceId,
      facingMode: this._facingMode,
      active: this.isActive(),
    });
    if (this.isActive()) {
      return this.startCamera({ deviceId: this._activeDeviceId });
    }
    this._syncState();
    return { ok: true, deviceId: this._activeDeviceId };
  }

  async setResolutionProfile(profileId) {
    if (!RESOLUTION_PROFILES[profileId]) {
      return { ok: false, error: `Unsupported resolution profile "${profileId}".` };
    }
    this._resolutionProfile = profileId;
    this.configManager?.update({ resolutionProfile: profileId });
    if (this.isActive()) {
      return this.startCamera({ resolutionProfile: profileId });
    }
    this._syncState();
    return { ok: true, resolutionProfile: profileId };
  }

  async toggleFullscreen(containerEl) {
    if (typeof document === 'undefined' || !containerEl) {
      return { ok: false, error: 'Fullscreen preview is unavailable in this environment.' };
    }
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return { ok: true, fullscreen: false };
      }
      if (typeof containerEl.requestFullscreen === 'function') {
        await containerEl.requestFullscreen();
        return { ok: true, fullscreen: true };
      }
      return { ok: false, error: 'Browser does not support the Fullscreen API.' };
    } catch (err) {
      return { ok: false, error: err?.message || 'Unable to toggle fullscreen preview.' };
    }
  }

  destroy() {
    this.stopCamera('destroy');
    for (const cleanup of this._boundCleanups) cleanup();
    this._boundCleanups = [];
  }

  // ---- Internal Helpers ----

  _buildConstraints() {
    const prof = RESOLUTION_PROFILES[this._resolutionProfile] || RESOLUTION_PROFILES.balanced;
    const video = {
      width: { ideal: prof.width },
      height: { ideal: prof.height },
      frameRate: { ideal: prof.targetFps },
    };

    if (this._activeDeviceId) {
      video.deviceId = { exact: this._activeDeviceId };
    } else {
      video.facingMode = { ideal: this._facingMode };
    }

    return { video, audio: false };
  }

  async _bindStreamToVideo(stream) {
    if (!this._videoEl) return;
    this._videoEl.muted = true;
    this._videoEl.playsInline = true;
    this._videoEl.autoplay = true;
    this._videoEl.srcObject = stream;
    if (typeof this._videoEl.play === 'function') {
      try {
        await this._videoEl.play();
      } catch {
        // Mobile autoplay race — stream stays attached
      }
    }
  }

  _releaseStreamOnly() {
    if (this._stream) {
      for (const track of this._stream.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track teardown errors
        }
      }
      this._stream = null;
    }
    if (this._videoEl) {
      try {
        this._videoEl.srcObject = null;
      } catch {
        // Non-fatal
      }
    }
  }

  _startFpsMeter() {
    this._stopFpsMeter();
    if (!this._videoEl || typeof performance === 'undefined') return;

    this._fpsFrames = 0;
    this._fpsWindowStart = performance.now();
    this._lastVideoTime = -1;

    const recordFrame = (now) => {
      this._fpsFrames += 1;
      const elapsed = now - this._fpsWindowStart;
      if (elapsed >= 1000) {
        const fps = Math.round((this._fpsFrames * 1000) / elapsed);
        this._fpsFrames = 0;
        this._fpsWindowStart = now;
        const w = this._videoEl?.videoWidth || this.stateStore.getSlice('camera').resolution.width;
        const h = this._videoEl?.videoHeight || this.stateStore.getSlice('camera').resolution.height;
        if (this.isActive()) {
          this.stateStore.updateSlice('camera', { fps, resolution: { width: w, height: h } });
        }
      }
    };

    if (typeof this._videoEl.requestVideoFrameCallback === 'function') {
      const onVfc = (now) => {
        if (!this.isActive()) return;
        recordFrame(now);
        this._fpsHandle = this._videoEl.requestVideoFrameCallback(onVfc);
      };
      this._fpsHandle = this._videoEl.requestVideoFrameCallback(onVfc);
    } else if (typeof requestAnimationFrame === 'function') {
      const onRaf = (now) => {
        if (!this.isActive()) return;
        const vt = this._videoEl?.currentTime ?? -1;
        if (vt !== this._lastVideoTime) {
          this._lastVideoTime = vt;
          recordFrame(now);
        }
        this._fpsHandle = requestAnimationFrame(onRaf);
      };
      this._fpsHandle = requestAnimationFrame(onRaf);
    }
  }

  _stopFpsMeter() {
    if (this._fpsHandle !== null) {
      if (this._videoEl && typeof this._videoEl.cancelVideoFrameCallback === 'function') {
        try { this._videoEl.cancelVideoFrameCallback(this._fpsHandle); } catch {}
      }
      if (typeof cancelAnimationFrame === 'function') {
        try { cancelAnimationFrame(this._fpsHandle); } catch {}
      }
      this._fpsHandle = null;
    }
  }

  _setErrorState(cameraState, code, message) {
    this.stateStore.updateSlice('camera', {
      status: cameraState,
      active: false,
      error: message,
      fps: 0,
    });
    this.errorHandler?.handle('CameraManager', message, { code });
  }

  _syncState() {
    this.stateStore.updateSlice('camera', {
      deviceId: this._activeDeviceId,
      facingMode: this._facingMode,
      resolutionProfile: this._resolutionProfile,
      availableDevices: this._availableDevices.slice(),
    });
  }

  _bindLifecycleListeners() {
    const md = this._resolveMediaDevices();
    if (md && typeof md.addEventListener === 'function') {
      const onDeviceChange = () => { void this.enumerateCameras(); };
      md.addEventListener('devicechange', onDeviceChange);
      this._boundCleanups.push(() => md.removeEventListener('devicechange', onDeviceChange));
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onExit = () => {
        if (this.isActive()) this.stopCamera('page-unload');
      };
      window.addEventListener('pagehide', onExit);
      window.addEventListener('beforeunload', onExit);
      this._boundCleanups.push(() => {
        window.removeEventListener('pagehide', onExit);
        window.removeEventListener('beforeunload', onExit);
      });
    }
  }

  _resolveMediaDevices() {
    if (this._mediaDevicesOverride !== null) return this._mediaDevicesOverride;
    if (typeof navigator !== 'undefined' && navigator.mediaDevices) return navigator.mediaDevices;
    return null;
  }

  _isSecure() {
    if (this._secureContextOverride !== null) return Boolean(this._secureContextOverride);
    if (typeof window === 'undefined') return true;
    return Boolean(window.isSecureContext);
  }
}
