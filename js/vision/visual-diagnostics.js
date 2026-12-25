/**
 * ARCANIS — The Arcane Vision Engine
 * Advanced Visual Diagnostics System (Phase 03 — Milestone 06)
 *
 * Performs 11 non-invasive diagnostic checks across the complete Vision &
 * Perception stack (Camera, Permissions, Canvas, Visual Processing, Recognition,
 * Tracking, Selection, Overlay, AR Interface, and Module Event Communication)
 * with honest status reporting and actionable troubleshooting guidance.
 *
 * Never attempts to bypass browser permissions or hardware security restrictions.
 */

import { CAMERA_STATES, SERVICE_STATUS, SYSTEM_EVENTS } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'VisualDiagnosticsEngine',
  milestone: 'Phase 03 — Milestone 06',
  implemented: true,
});

export class VisualDiagnosticsEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   cameraManager?: object | null,
   *   perceptionManager?: object | null,
   *   recognitionManager?: object | null,
   *   trackingEngine?: object | null,
   *   selectionEngine?: object | null,
   *   overlayManager?: object | null,
   *   arEngine?: object | null,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    cameraManager = null,
    perceptionManager = null,
    recognitionManager = null,
    trackingEngine = null,
    selectionEngine = null,
    overlayManager = null,
    arEngine = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.cameraManager = cameraManager;
    this.perceptionManager = perceptionManager;
    this.recognitionManager = recognitionManager;
    this.trackingEngine = trackingEngine;
    this.selectionEngine = selectionEngine;
    this.overlayManager = overlayManager;
    this.arEngine = arEngine;

    this._lastReport = null;
  }

  getLastReport() {
    return this._lastReport;
  }

  /**
   * Run all 11 non-invasive Vision & Perception diagnostic checks.
   */
  runDiagnostics() {
    const state = this.stateManager.getState();
    const checks = [
      this._checkCameraAvailability(state),
      this._checkCameraPermission(state),
      this._checkCameraStream(state),
      this._checkCanvasRendering(state),
      this._checkVisualProcessing(state),
      this._checkRecognitionEngine(state),
      this._checkTrackingEngine(state),
      this._checkSelectionEngine(state),
      this._checkOverlayRendering(state),
      this._checkARInterface(state),
      this._checkModuleCommunication(),
    ];

    const pass = checks.filter((c) => c.status === 'PASS').length;
    const warn = checks.filter((c) => c.status === 'WARN').length;
    const fail = checks.filter((c) => c.status === 'FAIL').length;
    const overallHealth = fail > 0 ? 'ISSUES_FOUND' : warn > 0 ? 'DEGRADED' : 'HEALTHY';
    const lastRunAt = new Date().toISOString();

    const report = {
      running: false,
      lastRunAt,
      overallHealth,
      summary: { pass, warn, fail, total: checks.length },
      checks,
    };

    this._lastReport = report;
    this.stateManager.updateSlice('vision', {
      diagnostics: report,
    });

    this.eventManager.emit(SYSTEM_EVENTS.VISION_DIAGNOSTICS_COMPLETED, {
      overallHealth,
      summary: report.summary,
      lastRunAt,
    });

    return report;
  }

  // ---- Individual Non-Invasive Checks ----

  _checkCameraAvailability(state) {
    const hasApi =
      (typeof navigator !== 'undefined' &&
        Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function')) ||
      state.system?.capabilities?.cameraApi === true;
    const secureContext = typeof window === 'undefined' ? true : Boolean(window.isSecureContext);

    if (!hasApi) {
      return {
        id: 'camera-availability',
        name: 'Camera Availability',
        status: 'FAIL',
        moduleStatus: 'UNAVAILABLE',
        detail: 'navigator.mediaDevices.getUserMedia() is not exposed by this browser.',
        suggestion: 'Open ARCANIS over HTTPS in a modern browser (Android Chrome or Desktop Chromium/Firefox).',
      };
    }
    if (!secureContext) {
      return {
        id: 'camera-availability',
        name: 'Camera Availability',
        status: 'WARN',
        moduleStatus: 'INSECURE CONTEXT',
        detail: 'Page is not in a secure HTTPS context; browsers restrict camera access.',
        suggestion: 'Serve ARCANIS over HTTPS (e.g., https://contz104.github.io/arcanis/) or localhost.',
      };
    }
    return {
      id: 'camera-availability',
      name: 'Camera Availability',
      status: 'PASS',
      moduleStatus: 'SUPPORTED',
      detail: 'WebRTC MediaDevices API available in secure context.',
      suggestion: 'No action required.',
    };
  }

  _checkCameraPermission(state) {
    const perm = state.permissions?.camera || 'unknown';
    const camStatus = state.camera?.status;

    if (perm === 'denied' || camStatus === CAMERA_STATES.PERMISSION_DENIED) {
      return {
        id: 'camera-permission',
        name: 'Camera Permission',
        status: 'FAIL',
        moduleStatus: 'DENIED',
        detail: 'Camera permission is currently blocked by the browser or OS.',
        suggestion: 'Open browser site settings for ARCANIS, set Camera to Allow, then press Retry Camera.',
      };
    }
    if (perm === 'granted' || camStatus === CAMERA_STATES.ACTIVE) {
      return {
        id: 'camera-permission',
        name: 'Camera Permission',
        status: 'PASS',
        moduleStatus: 'GRANTED',
        detail: 'Camera permission has been explicitly granted by the user.',
        suggestion: 'No action required.',
      };
    }
    return {
      id: 'camera-permission',
      name: 'Camera Permission',
      status: 'WARN',
      moduleStatus: perm.toUpperCase(),
      detail: 'Camera permission has not been requested yet (honoring explicit user consent).',
      suggestion: 'Press Start Camera when ready to approve the browser permission prompt.',
    };
  }

  _checkCameraStream(state) {
    const cam = state.camera || {};
    if (cam.status === CAMERA_STATES.ACTIVE) {
      const dims = cam.resolution?.width ? `${cam.resolution.width}×${cam.resolution.height}` : 'active';
      return {
        id: 'camera-stream',
        name: 'Camera Stream Status',
        status: 'PASS',
        moduleStatus: 'LIVE',
        detail: `Stream active (${cam.facingMode}, ${dims}, track: ${cam.trackStatus}).`,
        suggestion: 'No action required.',
      };
    }
    if (cam.status === CAMERA_STATES.ERROR) {
      return {
        id: 'camera-stream',
        name: 'Camera Stream Status',
        status: 'FAIL',
        moduleStatus: 'ERROR',
        detail: cam.error || 'Camera stream encountered an error.',
        suggestion: 'Ensure no other app is using the camera, then tap Retry Camera.',
      };
    }
    return {
      id: 'camera-stream',
      name: 'Camera Stream Status',
      status: 'WARN',
      moduleStatus: cam.displayStatus || 'STANDBY',
      detail: 'Camera stream is currently inactive (standby).',
      suggestion: 'Tap Start Camera in the Camera System panel to begin live video.',
    };
  }

  _checkCanvasRendering(state) {
    let canvasSupported = state.system?.capabilities?.canvas2d !== false;
    let missingLayers = [];

    if (typeof document !== 'undefined') {
      try {
        const probe = document.createElement('canvas');
        canvasSupported = Boolean(probe && typeof probe.getContext === 'function' && probe.getContext('2d'));
      } catch {
        canvasSupported = false;
      }
      for (const id of ['perception-canvas', 'ar-canvas', 'vision-canvas']) {
        if (!document.getElementById(id)) missingLayers.push(id);
      }
    }

    if (!canvasSupported) {
      return {
        id: 'canvas-rendering',
        name: 'Canvas 2D Rendering',
        status: 'FAIL',
        moduleStatus: 'UNAVAILABLE',
        detail: 'HTML5 Canvas 2D rendering context could not be initialized.',
        suggestion: 'Enable hardware acceleration or switch to a standards-compliant browser.',
      };
    }
    if (missingLayers.length > 0) {
      return {
        id: 'canvas-rendering',
        name: 'Canvas 2D Rendering',
        status: 'WARN',
        moduleStatus: 'PARTIAL DOM',
        detail: `Canvas 2D supported, but missing layer(s): ${missingLayers.join(', ')}.`,
        suggestion: 'Reload the page to restore the complete Vision canvas stack.',
      };
    }
    return {
      id: 'canvas-rendering',
      name: 'Canvas 2D Rendering',
      status: 'PASS',
      moduleStatus: 'READY',
      detail: 'Canvas 2D context operational across Perception, AR, and Overlay layers.',
      suggestion: 'No action required.',
    };
  }

  _checkVisualProcessing(state) {
    const perc = state.perception || {};
    if (!this.perceptionManager || !perc.initialized) {
      return {
        id: 'visual-processing',
        name: 'Visual Processing Engine',
        status: 'FAIL',
        moduleStatus: 'UNINITIALIZED',
        detail: 'Enhanced Visual Perception engine is not initialized.',
        suggestion: 'Refresh the application to reinitialize Phase 03 modules.',
      };
    }
    if (perc.lastError) {
      return {
        id: 'visual-processing',
        name: 'Visual Processing Engine',
        status: 'FAIL',
        moduleStatus: 'ERROR',
        detail: perc.lastError,
        suggestion: 'Switch to Performance mode or Reset Visual Perception settings.',
      };
    }
    return {
      id: 'visual-processing',
      name: 'Visual Processing Engine',
      status: 'PASS',
      moduleStatus: perc.liveActive ? 'LIVE' : 'READY',
      detail: `Profile: ${perc.performanceMode || 'balanced'}${perc.lastProcessingMs ? ` · last frame ${perc.lastProcessingMs}ms` : ''}.`,
      suggestion: 'No action required.',
    };
  }

  _checkRecognitionEngine(state) {
    const rec = state.recognition || {};
    if (!this.recognitionManager) {
      return {
        id: 'recognition-engine',
        name: 'Visual Recognition Engine',
        status: 'FAIL',
        moduleStatus: 'MISSING',
        detail: 'VisualRecognitionManager is not attached.',
        suggestion: 'Reload ARCANIS to restore Visual Recognition.',
      };
    }
    if (rec.lastError || rec.modelStatus === SERVICE_STATUS.ERROR) {
      return {
        id: 'recognition-engine',
        name: 'Visual Recognition Engine',
        status: 'FAIL',
        moduleStatus: 'ERROR',
        detail: rec.lastError || 'Detection model failed to load.',
        suggestion: 'Check internet connectivity for first-time MediaPipe model load, then click Load Detection Model.',
      };
    }
    if (rec.modelStatus === SERVICE_STATUS.READY) {
      return {
        id: 'recognition-engine',
        name: 'Visual Recognition Engine',
        status: 'PASS',
        moduleStatus: rec.status || 'MODEL READY',
        detail: `EfficientDet-Lite0 ready · ${rec.objects?.length || 0} object(s) in current result.`,
        suggestion: 'No action required.',
      };
    }
    return {
      id: 'recognition-engine',
      name: 'Visual Recognition Engine',
      status: 'WARN',
      moduleStatus: 'MODEL NOT LOADED',
      detail: 'Recognition manager initialized; free MediaPipe model loads on demand to conserve bandwidth.',
      suggestion: 'Press Load Detection Model in the Visual Recognition section before starting live recognition.',
    };
  }

  _checkTrackingEngine(state) {
    const trk = state.tracking || {};
    if (!this.trackingEngine || !trk.initialized) {
      return {
        id: 'tracking-engine',
        name: 'Visual Tracking Engine',
        status: 'FAIL',
        moduleStatus: 'UNINITIALIZED',
        detail: 'ObjectTrackingEngine is not initialized.',
        suggestion: 'Reload ARCANIS to restore tracking.',
      };
    }
    return {
      id: 'tracking-engine',
      name: 'Visual Tracking Engine',
      status: 'PASS',
      moduleStatus: trk.active ? 'TRACKING ACTIVE' : 'READY',
      detail: `${trk.records?.length || 0} record(s) · threshold ${trk.config?.associationThreshold ?? 0.25}.`,
      suggestion: 'No action required.',
    };
  }

  _checkSelectionEngine(state) {
    const sel = state.selection || {};
    if (!this.selectionEngine || !sel.initialized) {
      return {
        id: 'selection-engine',
        name: 'Target Selection Engine',
        status: 'FAIL',
        moduleStatus: 'UNINITIALIZED',
        detail: 'ObjectSelectionEngine is not initialized.',
        suggestion: 'Reload ARCANIS to restore target selection.',
      };
    }
    return {
      id: 'selection-engine',
      name: 'Target Selection Engine',
      status: 'PASS',
      moduleStatus: sel.visualState || 'Unselected',
      detail: `Mode: ${sel.multiSelect ? 'Multi-Select' : 'Single-Select'} · Filter: ${sel.activeCategoryFilter || 'all'}.`,
      suggestion: 'No action required.',
    };
  }

  _checkOverlayRendering(state) {
    const ov = state.overlay || {};
    if (!this.overlayManager || !ov.initialized) {
      return {
        id: 'overlay-rendering',
        name: 'Digital Overlay Rendering',
        status: 'FAIL',
        moduleStatus: 'UNINITIALIZED',
        detail: 'DigitalOverlayManager is not initialized.',
        suggestion: 'Reload ARCANIS to restore overlay rendering.',
      };
    }
    if (ov.lastError) {
      return {
        id: 'overlay-rendering',
        name: 'Digital Overlay Rendering',
        status: 'FAIL',
        moduleStatus: 'ERROR',
        detail: ov.lastError,
        suggestion: 'Reset Digital Overlay settings to default.',
      };
    }
    return {
      id: 'overlay-rendering',
      name: 'Digital Overlay Rendering',
      status: 'PASS',
      moduleStatus: ov.running ? 'RUNNING' : 'READY',
      detail: `Preset: ${ov.settings?.presetId || 'standard'} · ${ov.renderedObjectsCount || 0} object(s) drawn.`,
      suggestion: 'No action required.',
    };
  }

  _checkARInterface(state) {
    const ar = state.ar || {};
    if (!this.arEngine || !ar.initialized) {
      return {
        id: 'ar-interface',
        name: 'Augmented Reality Interface',
        status: 'FAIL',
        moduleStatus: 'UNINITIALIZED',
        detail: 'ARInterfaceEngine is not initialized.',
        suggestion: 'Reload ARCANIS to restore AR Interface.',
      };
    }
    if (!ar.supported || ar.lastError) {
      return {
        id: 'ar-interface',
        name: 'Augmented Reality Interface',
        status: 'FAIL',
        moduleStatus: 'UNAVAILABLE',
        detail: ar.lastError || 'Canvas 2D support required for 2D camera-space AR.',
        suggestion: 'Use a browser with Canvas 2D support enabled.',
      };
    }
    return {
      id: 'ar-interface',
      name: 'Augmented Reality Interface',
      status: 'PASS',
      moduleStatus: ar.status || 'STANDBY',
      detail: `Mode: ${ar.settings?.modeId || 'standard'} · 2D camera-space layer operational.`,
      suggestion: 'No action required.',
    };
  }

  _checkModuleCommunication() {
    if (!this.eventManager || typeof this.eventManager.on !== 'function') {
      return {
        id: 'module-communication',
        name: 'Module Communication Bus',
        status: 'FAIL',
        moduleStatus: 'MISSING',
        detail: 'Central EventManager bus is unavailable.',
        suggestion: 'Reload the application.',
      };
    }

    let delivered = false;
    const probeEvent = 'diagnostics:bus-probe';
    const unsub = this.eventManager.on(probeEvent, () => {
      delivered = true;
    });
    this.eventManager.emit(probeEvent, { probe: true });
    if (typeof unsub === 'function') unsub();

    return {
      id: 'module-communication',
      name: 'Module Communication Bus',
      status: delivered ? 'PASS' : 'FAIL',
      moduleStatus: delivered ? 'CONNECTED' : 'ERROR',
      detail: delivered
        ? 'Central EventManager delivered synchronous round-trip probe and unsubscribed cleanly.'
        : 'EventManager probe failed to deliver.',
      suggestion: delivered ? 'No action required.' : 'Inspect console logs for event bus errors.',
    };
  }
}
