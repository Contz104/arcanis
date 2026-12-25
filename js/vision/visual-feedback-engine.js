/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Visual Feedback Engine (Phase 03 — Milestone 06)
 *
 * Coordinates genuine visual feedback across all Vision & Perception modules:
 *   - Camera System
 *   - Enhanced Visual Perception
 *   - Visual Recognition System
 *   - Digital Overlay System
 *   - Visual Information Tracking
 *   - Target Identification & Visual Selection
 *   - Augmented Reality Interface
 *
 * Computes the 5 official Advanced Visual Indicators (Camera, Recognition,
 * Tracking, Selection, AR) strictly from real live module states — never
 * displays success states when operations fail or modules are unavailable.
 */

import {
  CAMERA_STATES,
  DEFAULT_FEEDBACK_SETTINGS,
  RECOGNITION_STATUSES,
  SELECTION_STATES,
  SERVICE_STATUS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
  TRACKING_STATUSES,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'VisualFeedbackEngine',
  milestone: 'Phase 03 — Milestone 06',
  implemented: true,
});

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Validate and normalize user-configurable visual feedback preferences.
 * @param {unknown} raw
 */
export function validateFeedbackSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    visible: typeof src.visible === 'boolean' ? src.visible : DEFAULT_FEEDBACK_SETTINGS.visible,
    animationIntensity: Number(
      clampNum(src.animationIntensity, 0.1, 1.0, DEFAULT_FEEDBACK_SETTINGS.animationIntensity).toFixed(2)
    ),
    animationSpeed: Number(
      clampNum(src.animationSpeed, 0.25, 2.0, DEFAULT_FEEDBACK_SETTINGS.animationSpeed).toFixed(2)
    ),
    glowIntensity: Number(
      clampNum(src.glowIntensity, 0.0, 1.0, DEFAULT_FEEDBACK_SETTINGS.glowIntensity).toFixed(2)
    ),
    hudOpacity: Number(
      clampNum(src.hudOpacity, 0.2, 1.0, DEFAULT_FEEDBACK_SETTINGS.hudOpacity).toFixed(2)
    ),
    reducedMotion:
      typeof src.reducedMotion === 'boolean' ? src.reducedMotion : DEFAULT_FEEDBACK_SETTINGS.reducedMotion,
    reducedProcessingMode:
      typeof src.reducedProcessingMode === 'boolean'
        ? src.reducedProcessingMode
        : DEFAULT_FEEDBACK_SETTINGS.reducedProcessingMode,
    adaptivePerformance:
      typeof src.adaptivePerformance === 'boolean'
        ? src.adaptivePerformance
        : DEFAULT_FEEDBACK_SETTINGS.adaptivePerformance,
    enableScanPulse:
      typeof src.enableScanPulse === 'boolean'
        ? src.enableScanPulse
        : DEFAULT_FEEDBACK_SETTINGS.enableScanPulse,
    enableRecognitionPulse:
      typeof src.enableRecognitionPulse === 'boolean'
        ? src.enableRecognitionPulse
        : DEFAULT_FEEDBACK_SETTINGS.enableRecognitionPulse,
    enableTrackingLinks:
      typeof src.enableTrackingLinks === 'boolean'
        ? src.enableTrackingLinks
        : DEFAULT_FEEDBACK_SETTINGS.enableTrackingLinks,
    enablePanelTransitions:
      typeof src.enablePanelTransitions === 'boolean'
        ? src.enablePanelTransitions
        : DEFAULT_FEEDBACK_SETTINGS.enablePanelTransitions,
  };
}

/**
 * Evaluate the 5 official Advanced Visual Indicators from actual live state.
 * @param {object} state
 */
export function computeAdvancedIndicators(state) {
  const s = state || {};

  // A. Camera Indicator
  const cam = s.camera || {};
  const caps = s.system?.capabilities || {};
  const perm = s.permissions?.camera || 'unknown';
  let camera;
  if (cam.status === CAMERA_STATES.ACTIVE) {
    const res = cam.resolution?.width ? `${cam.resolution.width}×${cam.resolution.height}` : 'live';
    camera = {
      id: 'camera',
      title: 'Camera',
      state: 'Camera Active',
      severity: 'ready',
      icon: '●',
      detail: `${cam.facingMode === 'environment' ? 'Back' : 'Front'} camera · ${res}`,
    };
  } else if (cam.status === CAMERA_STATES.PERMISSION_DENIED || perm === 'denied') {
    camera = {
      id: 'camera',
      title: 'Camera',
      state: 'Camera Permission Required',
      severity: 'warn',
      icon: '⚠',
      detail: 'Explicit browser camera permission is required before activating live video.',
    };
  } else if (cam.status === CAMERA_STATES.UNSUPPORTED || caps.cameraApi === false) {
    camera = {
      id: 'camera',
      title: 'Camera',
      state: 'Camera Unavailable',
      severity: 'error',
      icon: '✕',
      detail: cam.error || 'Camera API not supported on this device/browser.',
    };
  } else if (s.vision?.session?.paused && cam.status !== CAMERA_STATES.ERROR) {
    camera = {
      id: 'camera',
      title: 'Camera',
      state: 'Camera Paused',
      severity: 'warn',
      icon: '❚❚',
      detail: 'Vision session paused.',
    };
  } else if (cam.status === CAMERA_STATES.ERROR) {
    camera = {
      id: 'camera',
      title: 'Camera',
      state: 'Camera Unavailable',
      severity: 'error',
      icon: '✕',
      detail: cam.error || 'Camera hardware error occurred.',
    };
  } else {
    camera = {
      id: 'camera',
      title: 'Camera',
      state: perm === 'prompt' ? 'Camera Permission Required' : 'Camera Ready',
      severity: perm === 'prompt' ? 'cyan' : 'muted',
      icon: '◎',
      detail: 'Standing by for explicit user activation.',
    };
  }

  // B. Recognition Indicator
  const rec = s.recognition || {};
  const objCount = Array.isArray(rec.objects) ? rec.objects.length : 0;
  let recognition;
  if (rec.lastError || rec.status === RECOGNITION_STATUSES.ERROR) {
    recognition = {
      id: 'recognition',
      title: 'Recognition',
      state: 'Recognition Error',
      severity: 'error',
      icon: '✕',
      detail: rec.lastError || 'Recognition inference failed.',
    };
  } else if (rec.modelStatus === SERVICE_STATUS.ERROR || rec.modelStatus === SERVICE_STATUS.UNAVAILABLE) {
    recognition = {
      id: 'recognition',
      title: 'Recognition',
      state: 'Recognition Unavailable',
      severity: 'muted',
      icon: '◌',
      detail: 'Detection model not loaded yet (click Load Detection Model).',
    };
  } else if (rec.status === RECOGNITION_STATUSES.RUNNING || rec.status === RECOGNITION_STATUSES.DETECTING) {
    recognition = objCount > 0
      ? {
          id: 'recognition',
          title: 'Recognition',
          state: 'Object Found',
          severity: 'ready',
          icon: '✦',
          detail: `${objCount} supported object(s) detected in frame.`,
        }
      : {
          id: 'recognition',
          title: 'Recognition',
          state: 'Detecting',
          severity: 'cyan',
          icon: '◉',
          detail: 'Running local object detection on frames.',
        };
  } else if (rec.lastResult) {
    recognition = objCount > 0
      ? {
          id: 'recognition',
          title: 'Recognition',
          state: 'Object Found',
          severity: 'ready',
          icon: '✦',
          detail: `${objCount} object(s) from last completed detection.`,
        }
      : {
          id: 'recognition',
          title: 'Recognition',
          state: 'Recognition Completed',
          severity: 'cyan',
          icon: '✓',
          detail: 'Last detection finished cleanly with 0 supported objects.',
        };
  } else {
    recognition = {
      id: 'recognition',
      title: 'Recognition',
      state: 'Recognition Unavailable',
      severity: 'muted',
      icon: '◌',
      detail: 'Idle — awaiting detection model or input frame.',
    };
  }

  // C. Tracking Indicator
  const trk = s.tracking || {};
  const counts = trk.counts || {};
  let tracking;
  if (!trk.initialized) {
    tracking = {
      id: 'tracking',
      title: 'Tracking',
      state: 'Initializing',
      severity: 'warn',
      icon: '◔',
      detail: 'Visual Information Tracking initializing.',
    };
  } else if (trk.active) {
    if ((counts.reacquired || 0) > 0) {
      tracking = {
        id: 'tracking',
        title: 'Tracking',
        state: 'Object Reacquired',
        severity: 'cyan',
        icon: '↻',
        detail: `${counts.active || 0} active · ${counts.reacquired} reacquired.`,
      };
    } else if ((counts.active || 0) > 0 || (counts.new || 0) > 0) {
      tracking = {
        id: 'tracking',
        title: 'Tracking',
        state: 'Tracking Active',
        severity: 'ready',
        icon: '⌖',
        detail: `${(counts.active || 0) + (counts.new || 0)} temporary object track(s) active.`,
      };
    } else if ((counts.missing || 0) > 0) {
      tracking = {
        id: 'tracking',
        title: 'Tracking',
        state: 'Temporarily Missing',
        severity: 'warn',
        icon: '◌',
        detail: `${counts.missing} object(s) temporarily out of frame.`,
      };
    } else if ((counts.expiredSessionTotal || 0) > 0) {
      tracking = {
        id: 'tracking',
        title: 'Tracking',
        state: 'Tracking Expired',
        severity: 'muted',
        icon: '⊘',
        detail: `${counts.expiredSessionTotal} previous track(s) expired cleanly.`,
      };
    } else {
      tracking = {
        id: 'tracking',
        title: 'Tracking',
        state: 'Tracking Active',
        severity: 'cyan',
        icon: '⌖',
        detail: 'Session active — waiting for detections.',
      };
    }
  } else if ((counts.expiredSessionTotal || 0) > 0) {
    tracking = {
      id: 'tracking',
      title: 'Tracking',
      state: 'Tracking Expired',
      severity: 'muted',
      icon: '⊘',
      detail: 'Previous tracking session ended.',
    };
  } else {
    tracking = {
      id: 'tracking',
      title: 'Tracking',
      state: 'Initializing',
      severity: 'muted',
      icon: '◔',
      detail: 'Ready — activates automatically with live recognition.',
    };
  }

  // D. Selection Indicator
  const sel = s.selection || {};
  const selectedCount = Array.isArray(sel.selectedIds) ? sel.selectedIds.length : 0;
  let selection;
  if (sel.visualState === SELECTION_STATES.EXPIRED) {
    selection = {
      id: 'selection',
      title: 'Selection',
      state: 'Selection Expired',
      severity: 'warn',
      icon: '⊘',
      detail: sel.lastStatusMessage || 'Selected object expired from tracking.',
    };
  } else if (sel.visualState === SELECTION_STATES.MISSING && selectedCount > 0) {
    selection = {
      id: 'selection',
      title: 'Selection',
      state: 'Selection Invalid',
      severity: 'warn',
      icon: '⚠',
      detail: 'Selected target is temporarily missing from view.',
    };
  } else if (selectedCount > 1 || sel.visualState === SELECTION_STATES.MULTI_SELECTED) {
    selection = {
      id: 'selection',
      title: 'Selection',
      state: 'Multiple Objects Selected',
      severity: 'purple',
      icon: '◈',
      detail: `${selectedCount} objects selected simultaneously.`,
    };
  } else if (selectedCount === 1 || sel.visualState === SELECTION_STATES.SELECTED) {
    const first = sel.selectedItems?.[0];
    selection = {
      id: 'selection',
      title: 'Selection',
      state: 'Object Selected',
      severity: 'ready',
      icon: '◆',
      detail: first ? `${first.category} (${first.trackingId})` : '1 target selected.',
    };
  } else {
    selection = {
      id: 'selection',
      title: 'Selection',
      state: 'No Selection',
      severity: 'muted',
      icon: '◇',
      detail: 'Tap or click a detected bounding box to inspect.',
    };
  }

  // E. AR Indicator
  const ar = s.ar || {};
  let arInd;
  if (ar.lastError || ar.status === 'UNAVAILABLE' || !ar.supported) {
    arInd = {
      id: 'ar',
      title: 'AR Interface',
      state: 'AR Error',
      severity: 'error',
      icon: '✕',
      detail: ar.lastError || 'Canvas 2D AR rendering unavailable.',
    };
  } else if (!ar.initialized) {
    arInd = {
      id: 'ar',
      title: 'AR Interface',
      state: 'Initializing AR',
      severity: 'cyan',
      icon: '◔',
      detail: 'Initializing Augmented Reality Interface.',
    };
  } else if (ar.sessionActive && ar.sessionPaused) {
    arInd = {
      id: 'ar',
      title: 'AR Interface',
      state: 'AR Paused',
      severity: 'warn',
      icon: '❚❚',
      detail: `Paused (${ar.settings?.modeId || 'standard'} mode).`,
    };
  } else if (ar.sessionActive) {
    arInd = {
      id: 'ar',
      title: 'AR Interface',
      state: 'AR Active',
      severity: 'ready',
      icon: '❖',
      detail: `${ar.settings?.modeId || 'standard'} mode · ${ar.renderedObjectsCount || 0} object(s).`,
    };
  } else {
    arInd = {
      id: 'ar',
      title: 'AR Interface',
      state: 'AR Inactive',
      severity: 'muted',
      icon: '✧',
      detail: 'Standby — 2D camera-space AR ready to launch.',
    };
  }

  return {
    camera,
    recognition,
    tracking,
    selection,
    ar: arInd,
  };
}

export class VisualFeedbackEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;

    this._initialized = false;
    this._settings = validateFeedbackSettings(DEFAULT_FEEDBACK_SETTINGS);
    this._lastCompletion = null;
    this._unsubs = [];
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadSettings();
    this._attachListeners();
    this.refreshFeedback();
  }

  getSettings() {
    return { ...this._settings };
  }

  updateSettings(patch = {}) {
    if (!patch || typeof patch !== 'object') return this.getSettings();
    this._settings = validateFeedbackSettings({
      ...this._settings,
      ...patch,
    });

    if (this.storageService) {
      try {
        this.storageService.setLocal(STORAGE_KEYS.VISION_FEEDBACK_SETTINGS, this._settings);
      } catch {
        // Non-fatal
      }
    }

    this._applyCssProperties();
    this.refreshFeedback();

    this.eventManager.emit(SYSTEM_EVENTS.VISION_FEEDBACK_SETTINGS_UPDATED, {
      settings: this.getSettings(),
    });
    return this.getSettings();
  }

  resetSettings() {
    return this.updateSettings({ ...DEFAULT_FEEDBACK_SETTINGS });
  }

  recordCompletion(source, message) {
    this._lastCompletion = {
      source: String(source || 'Vision'),
      message: String(message || 'Operation completed'),
      timestamp: new Date().toISOString(),
    };
    this.refreshFeedback();
  }

  refreshFeedback() {
    const state = this.stateManager.getState();
    const indicators = computeAdvancedIndicators(state);

    // Genuine warnings strictly derived from actual state
    const warnings = [];
    if (!state.system?.online) {
      warnings.push('Offline Mode — local vision works, external model fetches may be unavailable.');
    }
    if (state.camera?.error) {
      warnings.push(`Camera: ${state.camera.error}`);
    }
    if (state.recognition?.lastError) {
      warnings.push(`Recognition: ${state.recognition.lastError}`);
    }
    if (state.ar?.lastError) {
      warnings.push(`AR Interface: ${state.ar.lastError}`);
    }
    if (state.vision?.metrics?.loadLevel === 'OVERLOADED') {
      warnings.push('High device load detected — Reduced Processing or Performance profile recommended.');
    }

    const hasError = Object.values(indicators).some((i) => i.severity === 'error');
    const hasActive = Object.values(indicators).some((i) => i.severity === 'ready' || i.severity === 'purple');
    const overallStatus = hasError
      ? 'ERROR'
      : warnings.length > 0
        ? 'WARNING'
        : hasActive
          ? 'ACTIVE'
          : 'STANDBY';

    const currentVision = state.vision || {};
    this.stateManager.updateSlice('vision', {
      initialized: true,
      feedback: {
        indicators,
        warnings,
        lastCompletion: this._lastCompletion,
        overallStatus,
        settings: { ...this._settings },
      },
      metrics: {
        ...(currentVision.metrics || {}),
        reducedProcessingMode: this._settings.reducedProcessingMode,
      },
    });

    this._applyCssProperties();
    this.eventManager.emit(SYSTEM_EVENTS.VISION_FEEDBACK_UPDATED, {
      overallStatus,
      warningsCount: warnings.length,
    });
    return { indicators, warnings, overallStatus };
  }

  _applyCssProperties() {
    if (typeof document === 'undefined') return;
    const frame = document.getElementById('camera-hud-frame');
    if (!frame) return;

    const globalReduced = Boolean(this.stateManager.getState().settings?.reducedMotion);
    const effectiveReduced = globalReduced || Boolean(this._settings.reducedMotion);

    frame.style.setProperty('--vision-hud-opacity', String(this._settings.hudOpacity));
    frame.style.setProperty('--vision-glow-intensity', String(effectiveReduced ? 0 : this._settings.glowIntensity));
    frame.style.setProperty('--vision-anim-speed', String(effectiveReduced ? 0 : this._settings.animationSpeed));
    frame.style.setProperty('--vision-anim-intensity', String(effectiveReduced ? 0 : this._settings.animationIntensity));
    frame.dataset.feedbackVisible = String(Boolean(this._settings.visible));
    frame.dataset.feedbackReducedMotion = String(effectiveReduced);
    frame.dataset.feedbackScanPulse = String(Boolean(this._settings.enableScanPulse && !effectiveReduced));
  }

  _loadSettings() {
    if (!this.storageService) return;
    try {
      const saved = this.storageService.getLocal(STORAGE_KEYS.VISION_FEEDBACK_SETTINGS, null);
      if (saved && typeof saved === 'object') {
        this._settings = validateFeedbackSettings(saved);
      }
    } catch {
      // Safe fallback to defaults
    }
  }

  _attachListeners() {
    const refresh = () => this.refreshFeedback();

    const watched = [
      SYSTEM_EVENTS.CAMERA_STARTED,
      SYSTEM_EVENTS.CAMERA_STOPPED,
      SYSTEM_EVENTS.CAMERA_SWITCHED,
      SYSTEM_EVENTS.CAMERA_ERROR,
      SYSTEM_EVENTS.PERCEPTION_STARTED,
      SYSTEM_EVENTS.PERCEPTION_STOPPED,
      SYSTEM_EVENTS.RECOGNITION_STARTED,
      SYSTEM_EVENTS.RECOGNITION_PAUSED,
      SYSTEM_EVENTS.RECOGNITION_STOPPED,
      SYSTEM_EVENTS.RECOGNITION_FAILED,
      SYSTEM_EVENTS.TRACKING_STARTED,
      SYSTEM_EVENTS.TRACKING_STOPPED,
      SYSTEM_EVENTS.TRACKING_RECORD_CREATED,
      SYSTEM_EVENTS.TRACKING_RECORD_MISSING,
      SYSTEM_EVENTS.TRACKING_RECORD_REACQUIRED,
      SYSTEM_EVENTS.TRACKING_RECORD_EXPIRED,
      SYSTEM_EVENTS.SELECTION_CHANGED,
      SYSTEM_EVENTS.SELECTION_CLEARED,
      SYSTEM_EVENTS.SELECTION_EXPIRED,
      SYSTEM_EVENTS.OVERLAY_STARTED,
      SYSTEM_EVENTS.OVERLAY_STOPPED,
      SYSTEM_EVENTS.AR_SESSION_STARTED,
      SYSTEM_EVENTS.AR_SESSION_PAUSED,
      SYSTEM_EVENTS.AR_SESSION_RESUMED,
      SYSTEM_EVENTS.AR_SESSION_STOPPED,
      SYSTEM_EVENTS.SETTINGS_UPDATED,
      SYSTEM_EVENTS.NETWORK_STATUS_CHANGED,
    ].filter(Boolean);

    for (const evt of watched) {
      this._unsubs.push(this.eventManager.on(evt, refresh));
    }

    // Track genuine operation completion notices
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_COMPLETED, ({ objectCount } = {}) => {
        this.recordCompletion('Recognition', `Detection completed (${objectCount ?? 0} object(s)).`);
      })
    );
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.VISION_DIAGNOSTICS_COMPLETED, ({ overallHealth } = {}) => {
        this.recordCompletion('Diagnostics', `Vision diagnostics completed (${overallHealth || 'DONE'}).`);
      })
    );
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.VISION_SESSION_STARTED, () => {
        this.recordCompletion('Vision Session', 'Unified Vision session started.');
      })
    );
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.VISION_SESSION_STOPPED, () => {
        this.recordCompletion('Vision Session', 'Unified Vision session stopped cleanly.');
      })
    );
  }

  destroy() {
    for (const unsub of this._unsubs) {
      if (typeof unsub === 'function') unsub();
    }
    this._unsubs = [];
    this._initialized = false;
  }
}
