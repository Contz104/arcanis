/**
 * ARCANIS — The Arcane Vision Engine
 * Camera Manager (Phase 01 — Milestone 03)
 *
 * Manages explicit user-triggered WebRTC camera capture, front/back lens
 * switching, preferred resolution profiles with graceful constraint fallback,
 * real track telemetry inspection, and strict resource cleanup.
 *
 * Privacy & Safety Guarantees:
 * - Never auto-starts on application boot.
 * - Never records video, captures frames automatically, or uploads streams.
 * - Immediately stops all MediaStreamTracks on stop, background hide, or unload.
 */

import {
  CAMERA_FACING_MODES,
  CAMERA_RESOLUTION_PROFILES,
  CAMERA_STATES,
  SERVICE_STATUS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'CameraManager',
  milestone: 'Phase 01 — Milestone 03',
  implemented: true,
});

/**
 * Resolve a resolution profile object by ID (defaults safely to High 1280x720).
 * @param {string} profileId
 */
export function getCameraResolutionProfile(profileId) {
  const profiles = Object.values(CAMERA_RESOLUTION_PROFILES);
  return profiles.find((p) => p.id === profileId) || CAMERA_RESOLUTION_PROFILES.HIGH;
}

/**
 * Compute human-readable aspect ratio string from real pixel dimensions.
 * @param {number} width
 * @param {number} height
 * @returns {string | null}
 */
export function computeAspectRatio(width, height) {
  if (!width || !height || width <= 0 || height <= 0) return null;
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const w = Math.round(width);
  const h = Math.round(height);
  const divisor = gcd(w, h);
  const rw = Math.round(w / divisor);
  const rh = Math.round(h / divisor);
  const decimal = (w / h).toFixed(2);
  // Show clean integer ratio when compact (e.g. 16:9, 4:3), else decimal
  return rw <= 32 && rh <= 32 ? `${rw}:${rh} (${decimal})` : `${decimal}:1`;
}

/**
 * Map WebRTC getUserMedia errors to clear, actionable ARCANIS error descriptors.
 * @param {unknown} error
 */
export function mapCameraError(error) {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return {
      code: 'DENIED',
      status: CAMERA_STATES.DENIED,
      displayStatus: SERVICE_STATUS.DENIED,
      message: 'Camera permission was denied. Please allow camera access in your browser site settings and tap Retry.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      code: 'NOT_FOUND',
      status: CAMERA_STATES.ERROR,
      displayStatus: SERVICE_STATUS.UNAVAILABLE,
      message: 'No compatible camera hardware was detected on this device.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      code: 'IN_USE',
      status: CAMERA_STATES.ERROR,
      displayStatus: SERVICE_STATUS.ERROR,
      message: 'Camera appears to be in use by another application or browser tab. Close the other app and tap Retry.',
    };
  }

  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return {
      code: 'OVERCONSTRAINED',
      status: CAMERA_STATES.ERROR,
      displayStatus: SERVICE_STATUS.ERROR,
      message: 'This device could not satisfy the requested camera constraints. Try switching to Standard resolution.',
    };
  }

  if (name === 'UNSUPPORTED') {
    return {
      code: 'UNSUPPORTED',
      status: CAMERA_STATES.ERROR,
      displayStatus: SERVICE_STATUS.UNAVAILABLE,
      message: 'Camera API is unavailable in this browser or requires a secure HTTPS / localhost connection.',
    };
  }

  const rawMsg = error instanceof Error && error.message ? error.message : 'Unable to access camera.';
  return {
    code: 'ERROR',
    status: CAMERA_STATES.ERROR,
    displayStatus: SERVICE_STATUS.ERROR,
    message: `Camera initialization failed: ${rawMsg}`,
  };
}

export class CameraManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   mediaDevices?: MediaDevices | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, mediaDevices = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this._injectedMediaDevices = mediaDevices;

    /** @type {HTMLVideoElement | null} */
    this._videoEl = null;
    /** @type {MediaStream | null} */
    this._stream = null;
    /** @type {MediaStreamTrack | null} */
    this._activeTrack = null;

    this._operationId = 0;
    this._isTransitioning = false;
    this._boundTrackEnded = null;
    this._boundVisibilityChange = () => this._handleVisibilityChange();
    this._boundPageHide = () => {
      if (this.isActive() || this._isTransitioning) {
        this.stop('page-unload');
      }
    };
    this._lifecycleBound = false;
  }

  /**
   * Attach lifecycle listeners (visibility & unload cleanup). Does NOT start camera.
   * @param {HTMLVideoElement | null} [videoElement]
   */
  init(videoElement = null) {
    if (videoElement) {
      this.attachVideoElement(videoElement);
    }

    if (!this._lifecycleBound) {
      this._lifecycleBound = true;
      if (typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', this._boundVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.addEventListener('pagehide', this._boundPageHide);
        window.addEventListener('beforeunload', this._boundPageHide);
      }
    }
  }

  /**
   * Bind the HTMLVideoElement used for live preview rendering.
   * @param {HTMLVideoElement} videoElement
   */
  attachVideoElement(videoElement) {
    this._videoEl = videoElement;
  }

  /**
   * Check whether a live camera stream is currently active.
   * @returns {boolean}
   */
  isActive() {
    return Boolean(this._stream && this._activeTrack && this._activeTrack.readyState === 'live');
  }

  /**
   * Explicitly start the camera after user interaction.
   * Guards against duplicate streams and race conditions.
   * @param {{ facingMode?: string, resolutionProfileId?: string }} [options]
   * @returns {Promise<boolean>}
   */
  async start(options = {}) {
    if (this._isTransitioning) {
      return false;
    }

    const mediaDevices = this._getMediaDevices();
    if (!mediaDevices || typeof mediaDevices.getUserMedia !== 'function') {
      const errInfo = mapCameraError({ name: 'UNSUPPORTED' });
      this._applyError(errInfo);
      return false;
    }

    const currentCamera = this.stateManager.getSlice('camera');
    const targetFacing = options.facingMode || currentCamera.facingMode || CAMERA_FACING_MODES.USER;
    const targetProfile = getCameraResolutionProfile(
      options.resolutionProfileId || currentCamera.resolutionProfileId
    );

    this._isTransitioning = true;
    const opId = ++this._operationId;

    // Always release any existing stream first to prevent duplicate active tracks
    this._releaseStream();

    this.stateManager.updateSlice('camera', {
      status: CAMERA_STATES.REQUESTING,
      displayStatus: SERVICE_STATUS.INITIALIZING,
      facingMode: targetFacing,
      resolutionProfileId: targetProfile.id,
      error: null,
    });

    this.eventManager.emit(SYSTEM_EVENTS.CAMERA_REQUEST, {
      facingMode: targetFacing,
      resolutionProfile: targetProfile.id,
    });

    try {
      const { stream, fallbackUsed } = await this._acquireStreamWithFallback(
        mediaDevices,
        targetFacing,
        targetProfile
      );

      // Guard: if stop() or another start() ran while permission dialog was open, immediately release
      if (opId !== this._operationId) {
        this._stopRawStream(stream);
        return false;
      }

      const videoTrack = stream.getVideoTracks()[0] || null;
      if (!videoTrack) {
        this._stopRawStream(stream);
        throw new Error('No video track returned by camera stream.');
      }

      this._stream = stream;
      this._activeTrack = videoTrack;
      this._bindTrackEndedListener(videoTrack);

      await this._attachStreamToVideo(stream);

      // Re-check race condition after awaiting video playback metadata
      if (opId !== this._operationId) {
        this._releaseStream();
        return false;
      }

      const deviceInfo = await this._inspectVideoDevices(mediaDevices);
      const telemetry = this._extractRealTelemetry(videoTrack, targetFacing);

      const mirrorPref = this.stateManager.getSlice('settings')?.camera?.mirrorFrontPreview !== false;

      this.stateManager.updateSlice('camera', {
        status: CAMERA_STATES.ACTIVE,
        displayStatus: SERVICE_STATUS.LIVE,
        facingMode: telemetry.facingMode,
        resolutionProfileId: targetProfile.id,
        isMirrored: telemetry.facingMode === CAMERA_FACING_MODES.USER && mirrorPref,
        resolution: { width: telemetry.width, height: telemetry.height },
        aspectRatio: telemetry.aspectRatio,
        trackStatus: telemetry.trackStatus,
        trackLabel: telemetry.trackLabel,
        deviceCount: deviceInfo.deviceCount,
        canSwitchCamera: deviceInfo.canSwitchCamera,
        error: null,
      });

      this.stateManager.updateSlice('permissions', { camera: 'granted' });

      this.eventManager.emit(SYSTEM_EVENTS.CAMERA_STARTED, {
        ...telemetry,
        resolutionProfile: targetProfile.id,
        fallbackUsed,
      });

      if (fallbackUsed) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `Camera started with device fallback resolution (${telemetry.width}×${telemetry.height}).`,
          variant: 'cyan',
        });
      }

      return true;
    } catch (error) {
      if (opId !== this._operationId) {
        return false;
      }
      const errInfo = mapCameraError(error);
      this._applyError(errInfo);
      if (errInfo.code === 'DENIED') {
        this.stateManager.updateSlice('permissions', { camera: 'denied' });
      }
      return false;
    } finally {
      if (opId === this._operationId) {
        this._isTransitioning = false;
      }
    }
  }

  /**
   * Stop all active camera tracks, release hardware resources, and clear video preview.
   * @param {string} [reason='user']
   */
  stop(reason = 'user') {
    // Invalidate any in-flight getUserMedia request
    this._operationId += 1;
    this._isTransitioning = false;

    const wasActive = this.isActive() || this.stateManager.getSlice('camera').status === CAMERA_STATES.REQUESTING;
    this._releaseStream();

    const nextDisplay = reason === 'user' || reason === 'backgrounded'
      ? SERVICE_STATUS.STOPPED
      : SERVICE_STATUS.NOT_CONNECTED;

    this.stateManager.updateSlice('camera', {
      status: CAMERA_STATES.STOPPED,
      displayStatus: nextDisplay,
      resolution: { width: 0, height: 0 },
      aspectRatio: null,
      trackStatus: 'inactive',
      trackLabel: '',
      error: null,
    });

    if (wasActive) {
      this.eventManager.emit(SYSTEM_EVENTS.CAMERA_STOPPED, { reason });
    }
  }

  /**
   * Switch between Front (user) and Back (environment) cameras where supported.
   * Releases the previous stream cleanly before acquiring the new lens.
   * @returns {Promise<boolean>}
   */
  async switchCamera() {
    if (this._isTransitioning) return false;

    const current = this.stateManager.getSlice('camera');
    if (current.deviceCount === 1) {
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Only one camera was detected on this device.',
        variant: 'warn',
      });
      return false;
    }

    const previousFacing = current.facingMode;
    const nextFacing =
      previousFacing === CAMERA_FACING_MODES.USER
        ? CAMERA_FACING_MODES.ENVIRONMENT
        : CAMERA_FACING_MODES.USER;

    // If camera is inactive, update preferred facing mode without auto-starting
    if (!this.isActive()) {
      this.stateManager.updateSlice('camera', {
        facingMode: nextFacing,
        isMirrored: nextFacing === CAMERA_FACING_MODES.USER,
      });
      this.eventManager.emit(SYSTEM_EVENTS.CAMERA_SWITCHED, {
        previousFacing,
        facingMode: nextFacing,
        active: false,
      });
      return true;
    }

    // Release previous stream first, then acquire the opposite facing mode
    const switched = await this.start({
      facingMode: nextFacing,
      resolutionProfileId: current.resolutionProfileId,
    });

    if (switched) {
      this.eventManager.emit(SYSTEM_EVENTS.CAMERA_SWITCHED, {
        previousFacing,
        facingMode: this.stateManager.getSlice('camera').facingMode,
        active: true,
      });
      return true;
    }

    // Graceful recovery: attempt to restore previous camera if switch failed
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: 'Unable to switch to the requested camera lens. Attempting to restore previous lens.',
      variant: 'warn',
    });
    await this.start({
      facingMode: previousFacing,
      resolutionProfileId: current.resolutionProfileId,
    });
    return false;
  }

  /**
   * Change preferred resolution profile (Standard / High / Maximum).
   * Applies cleanly to live track (with graceful fallback) or stores preference when inactive.
   * @param {string} profileId
   * @returns {Promise<boolean>}
   */
  async setResolutionProfile(profileId) {
    const profile = getCameraResolutionProfile(profileId);
    const current = this.stateManager.getSlice('camera');

    this.stateManager.updateSlice('camera', { resolutionProfileId: profile.id });

    if (!this.isActive() || !this._activeTrack) {
      this.eventManager.emit(SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED, {
        profileId: profile.id,
        target: profile.targetText,
        actual: null,
      });
      return true;
    }

    // Try non-disruptive applyConstraints first; fall back to clean stream restart if needed
    try {
      if (typeof this._activeTrack.applyConstraints === 'function') {
        await this._activeTrack.applyConstraints({
          width: { ideal: profile.width },
          height: { ideal: profile.height },
        });
      }

      const telemetry = this._extractRealTelemetry(this._activeTrack, current.facingMode);
      this.stateManager.updateSlice('camera', {
        resolution: { width: telemetry.width, height: telemetry.height },
        aspectRatio: telemetry.aspectRatio,
        trackStatus: telemetry.trackStatus,
      });

      this.eventManager.emit(SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED, {
        profileId: profile.id,
        target: profile.targetText,
        actual: { width: telemetry.width, height: telemetry.height },
      });
      return true;
    } catch {
      // Fallback: restart stream with the new preferred constraints
      const restarted = await this.start({
        facingMode: current.facingMode,
        resolutionProfileId: profile.id,
      });
      if (restarted) {
        const updated = this.stateManager.getSlice('camera').resolution;
        this.eventManager.emit(SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED, {
          profileId: profile.id,
          target: profile.targetText,
          actual: updated,
        });
      }
      return restarted;
    }
  }

  /**
   * Return current camera telemetry snapshot from StateManager.
   */
  getCameraInfo() {
    return this.stateManager.getSlice('camera');
  }

  /**
   * Clean up listeners and active streams completely.
   */
  destroy() {
    this.stop('destroy');
    if (this._lifecycleBound) {
      this._lifecycleBound = false;
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', this._boundVisibilityChange);
      }
      if (typeof window !== 'undefined') {
        window.removeEventListener('pagehide', this._boundPageHide);
        window.removeEventListener('beforeunload', this._boundPageHide);
      }
    }
  }

  async _acquireStreamWithFallback(mediaDevices, facingMode, profile) {
    const attempts = [
      {
        fallback: false,
        constraints: {
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: profile.width },
            height: { ideal: profile.height },
          },
        },
      },
      {
        fallback: true,
        constraints: {
          audio: false,
          video: {
            facingMode: { ideal: facingMode },
          },
        },
      },
      {
        fallback: true,
        constraints: {
          audio: false,
          video: true,
        },
      },
    ];

    let lastError = null;
    for (const attempt of attempts) {
      try {
        const stream = await mediaDevices.getUserMedia(attempt.constraints);
        return { stream, fallbackUsed: attempt.fallback };
      } catch (error) {
        lastError = error;
        const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
        // Do not retry if user denied permission, no camera exists, or camera is locked by another app
        if (
          name === 'NotAllowedError' ||
          name === 'PermissionDeniedError' ||
          name === 'SecurityError' ||
          name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          name === 'NotReadableError' ||
          name === 'TrackStartError'
        ) {
          throw error;
        }
      }
    }

    throw lastError || new Error('Camera constraints failed.');
  }

  async _attachStreamToVideo(stream) {
    if (!this._videoEl) return;

    this._videoEl.srcObject = stream;
    this._videoEl.muted = true;
    this._videoEl.playsInline = true;
    this._videoEl.autoplay = true;

    await new Promise((resolve) => {
      if (!this._videoEl) {
        resolve();
        return;
      }

      if (this._videoEl.readyState >= 1 && this._videoEl.videoWidth > 0) {
        resolve();
        return;
      }

      const timeout = setTimeout(resolve, 1500);
      const onMeta = () => {
        clearTimeout(timeout);
        resolve();
      };
      this._videoEl.addEventListener('loadedmetadata', onMeta, { once: true });
    });

    if (this._videoEl && typeof this._videoEl.play === 'function') {
      try {
        await this._videoEl.play();
      } catch {
        // Mobile Safari/Chrome may resolve play asynchronously after user tap
      }
    }
  }

  _extractRealTelemetry(track, requestedFacing) {
    const settings = typeof track.getSettings === 'function' ? track.getSettings() : {};
    const videoW = this._videoEl && this._videoEl.videoWidth ? this._videoEl.videoWidth : 0;
    const videoH = this._videoEl && this._videoEl.videoHeight ? this._videoEl.videoHeight : 0;

    const width = videoW || Number(settings.width) || 0;
    const height = videoH || Number(settings.height) || 0;
    const reportedFacing =
      settings.facingMode === CAMERA_FACING_MODES.USER ||
      settings.facingMode === CAMERA_FACING_MODES.ENVIRONMENT
        ? settings.facingMode
        : requestedFacing;

    return {
      width,
      height,
      aspectRatio: computeAspectRatio(width, height),
      facingMode: reportedFacing,
      trackStatus: track.readyState || 'live',
      trackLabel: track.label || '',
    };
  }

  async _inspectVideoDevices(mediaDevices) {
    if (typeof mediaDevices.enumerateDevices !== 'function') {
      return { deviceCount: null, canSwitchCamera: true };
    }

    try {
      const devices = await mediaDevices.enumerateDevices();
      const cameras = devices.filter((d) => d.kind === 'videoinput');
      const count = cameras.length;
      return {
        deviceCount: count,
        canSwitchCamera: count === 0 ? false : count > 1,
      };
    } catch {
      return { deviceCount: null, canSwitchCamera: true };
    }
  }

  _bindTrackEndedListener(track) {
    this._boundTrackEnded = () => {
      if (this._activeTrack !== track) return;
      this.stop('track-ended');
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Camera stream ended unexpectedly. Tap Start Camera to reconnect.',
        variant: 'warn',
      });
    };
    if (typeof track.addEventListener === 'function') {
      track.addEventListener('ended', this._boundTrackEnded, { once: true });
    }
  }

  _handleVisibilityChange() {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden' && (this.isActive() || this._isTransitioning)) {
      this.stop('backgrounded');
    }
  }

  _releaseStream() {
    if (this._activeTrack && this._boundTrackEnded && typeof this._activeTrack.removeEventListener === 'function') {
      this._activeTrack.removeEventListener('ended', this._boundTrackEnded);
    }
    this._boundTrackEnded = null;

    if (this._stream) {
      this._stopRawStream(this._stream);
    }
    this._stream = null;
    this._activeTrack = null;

    if (this._videoEl) {
      if (typeof this._videoEl.pause === 'function') {
        try {
          this._videoEl.pause();
        } catch {
          // Ignore pause errors on detached elements
        }
      }
      this._videoEl.srcObject = null;
    }
  }

  _stopRawStream(stream) {
    if (!stream || typeof stream.getTracks !== 'function') return;
    for (const track of stream.getTracks()) {
      try {
        track.stop();
      } catch {
        // Ignore stop errors on already-ended tracks
      }
    }
  }

  _applyError(errInfo) {
    this._releaseStream();
    this.stateManager.updateSlice('camera', {
      status: errInfo.status,
      displayStatus: errInfo.displayStatus,
      resolution: { width: 0, height: 0 },
      aspectRatio: null,
      trackStatus: 'inactive',
      trackLabel: '',
      error: {
        code: errInfo.code,
        message: errInfo.message,
      },
    });

    this.eventManager.emit(SYSTEM_EVENTS.CAMERA_ERROR, {
      code: errInfo.code,
      message: errInfo.message,
    });
  }

  _getMediaDevices() {
    if (this._injectedMediaDevices !== null) {
      return this._injectedMediaDevices;
    }
    if (typeof navigator !== 'undefined' && navigator.mediaDevices) {
      return navigator.mediaDevices;
    }
    return null;
  }
}
