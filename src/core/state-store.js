/**
 * ARCANIS — Centralized Detection-First State Store
 * Phase 01 — Milestone 01
 *
 * Holds honest live runtime state across the ARCANIS pipeline:
 * CAMERA -> DETECTION -> TRACKING -> ANALYSIS -> DASHBOARD -> SYNCHRONIZATION
 */

import {
  APP_INFO,
  DUAL_CAMERA_MODES,
  EVENTS,
  PERFORMANCE_PROFILES,
  SYNC_STATES,
} from '../utils/constants.js';

export function createInitialState() {
  return {
    app: {
      name: APP_INFO.NAME,
      fullName: APP_INFO.FULL_NAME,
      version: APP_INFO.VERSION,
      phase: APP_INFO.PHASE,
      milestone: APP_INFO.MILESTONE,
      status: 'INITIALIZING',
      online: typeof navigator !== 'undefined' ? navigator.onLine !== false : true,
      bootedAt: null,
      lastError: null,
    },
    device: {
      role: 'Desktop',
      platform: 'Unknown',
      browser: 'Unknown',
      touchSupported: false,
      hardwareConcurrency: null,
      viewport: { width: 0, height: 0 },
      recommendedProfileId: PERFORMANCE_PROFILES.BALANCED.id,
      cameraMode: DUAL_CAMERA_MODES.DESKTOP_ONLY,
    },
    capabilities: {
      checked: false,
      checkedAt: null,
      supportedCount: 0,
      totalCount: 0,
      items: {},
    },
    privacy: {
      cameraPermission: 'unknown',
      cameraActive: false,
      autoActivationBlocked: true,
      biometricRecognition: false,
      localProcessingDefault: true,
      checkedAt: null,
    },
    modules: {
      summary: { total: 0, implemented: 0, notImplemented: 0, blocked: 0 },
      list: [],
    },
    serviceWorker: {
      supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      status: 'unregistered',
    },
    // Downstream pipeline slices initialized honestly as inactive until their milestones are built
    camera: {
      implemented: false,
      status: 'NOT_IMPLEMENTED',
      activeStreams: 0,
    },
    detection: {
      implemented: false,
      status: 'NOT_IMPLEMENTED',
      activeModel: null,
      currentObjects: 0,
      currentPeople: 0,
      fps: 0,
    },
    face: {
      implemented: false,
      status: 'NOT_IMPLEMENTED',
      currentFaces: 0,
    },
    tracking: {
      implemented: false,
      status: 'NOT_IMPLEMENTED',
      activeTracks: 0,
    },
    sync: {
      implemented: false,
      status: SYNC_STATES.DISCONNECTED,
      pairedDevices: 0,
    },
  };
}

export class StateStore {
  /**
   * @param {import('./event-bus.js').EventBus | null} [eventBus]
   */
  constructor(eventBus = null) {
    this._state = createInitialState();
    this._eventBus = eventBus;
    /** @type {Set<(state: ReturnType<typeof createInitialState>, sliceKey: string) => void>} */
    this._subscribers = new Set();
  }

  getState() {
    return this._state;
  }

  getSlice(sliceKey) {
    return this._state[sliceKey];
  }

  updateSlice(sliceKey, patch) {
    if (!(sliceKey in this._state)) {
      throw new Error(`[ARCANIS StateStore] Unknown state slice "${sliceKey}".`);
    }
    this._state = {
      ...this._state,
      [sliceKey]: { ...this._state[sliceKey], ...patch },
    };

    for (const listener of Array.from(this._subscribers)) {
      try {
        listener(this._state, sliceKey);
      } catch (error) {
        console.error(`[ARCANIS StateStore] Subscriber error on "${sliceKey}":`, error);
      }
    }

    if (this._eventBus) {
      this._eventBus.emit(EVENTS.STATE_CHANGED, { slice: sliceKey, state: this._state });
    }
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._subscribers.add(listener);
    return () => this._subscribers.delete(listener);
  }

  reset() {
    this._state = createInitialState();
    for (const listener of Array.from(this._subscribers)) {
      try {
        listener(this._state, '*');
      } catch (error) {
        console.error('[ARCANIS StateStore] Subscriber error on reset:', error);
      }
    }
  }
}
