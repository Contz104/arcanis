/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Reactive Application State Store
 */

import {
  AI_STATES,
  APP_CONFIG,
  APP_MODES,
  CAMERA_STATES,
  INIT_STATES,
  PERFORMANCE_PROFILES,
} from './utils/constants.js';

function createInitialState() {
  return {
    app: {
      name: APP_CONFIG.NAME,
      fullName: APP_CONFIG.FULL_NAME,
      version: APP_CONFIG.VERSION,
      phase: APP_CONFIG.PHASE,
      milestone: APP_CONFIG.MILESTONE,
      initStatus: INIT_STATES.UNINITIALIZED,
    },
    mode: {
      current: APP_MODES.CAMERA,
      previous: null,
    },
    camera: {
      status: CAMERA_STATES.STANDBY,
      facingMode: 'user',
      isMirrored: true,
      resolution: { width: 0, height: 0 },
    },
    ai: {
      status: AI_STATES.UNLOADED,
      modelReady: false,
      lastInferenceMs: 0,
    },
    performance: {
      profileId: PERFORMANCE_PROFILES.BALANCED.id,
      currentAiFps: 0,
      averageAiFps: 0,
      canvasFps: 0,
    },
    faceDetection: {
      isTracking: false,
      currentFaceCount: 0,
      lastUpdatedAt: null,
    },
    serviceWorker: {
      supported: 'serviceWorker' in navigator,
      status: 'pending',
    },
  };
}

class StateStore {
  constructor() {
    this._state = createInitialState();
    this._listeners = new Set();
  }

  /**
   * Read the current application state snapshot.
   */
  getState() {
    return this._state;
  }

  /**
   * Merge a partial update into a top-level state slice and notify subscribers.
   * @param {string} sliceKey
   * @param {Record<string, unknown>} patch
   */
  updateSlice(sliceKey, patch) {
    if (!(sliceKey in this._state)) {
      throw new Error(`[ARCANIS State] Unknown state slice: "${sliceKey}"`);
    }

    const previousSlice = this._state[sliceKey];
    const nextSlice = { ...previousSlice, ...patch };
    this._state = {
      ...this._state,
      [sliceKey]: nextSlice,
    };

    for (const listener of this._listeners) {
      listener(this._state, sliceKey);
    }
  }

  /**
   * Subscribe to state changes. Returns an unsubscribe function.
   * @param {(state: ReturnType<typeof createInitialState>, changedSlice: string) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }
}

export const appState = new StateStore();
