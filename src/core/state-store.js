/**
 * ARCANIS — Centralized Detection-First State Store
 * Phase 01 — Complete Foundation (M01–M06)
 */

import {
  APP_INFO,
  CAMERA_STATES,
  DB_CONFIG,
  DEFAULT_CONFIG,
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
      bootDurationMs: 0,
      lastError: null,
    },
    config: {
      ...DEFAULT_CONFIG,
      overlayPreferences: { ...DEFAULT_CONFIG.overlayPreferences },
    },
    ui: {
      activeLayout: 'desktop', // 'desktop' | 'smartphone'
      desktopView: 'overview',
      mobileView: 'home',
    },
    device: {
      deviceId: 'local-device',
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
      summary: {
        total: 0,
        ready: 0,
        available: 0,
        initializing: 0,
        notInitialized: 0,
        unavailable: 0,
        error: 0,
      },
      list: [],
    },
    camera: {
      status: CAMERA_STATES.IDLE,
      active: false,
      sourceLabel: 'Inactive',
      deviceId: '',
      facingMode: 'environment',
      resolutionProfile: 'balanced',
      resolution: { width: 0, height: 0 },
      fps: 0,
      availableDevices: [],
      error: null,
      lastStartedAt: null,
      lastStoppedAt: null,
      smartphoneRemote: {
        status: SYNC_STATES.DISCONNECTED,
        deviceName: 'No smartphone paired',
        lastSyncAt: null,
        streamActive: false,
      },
    },
    storage: {
      indexedDbReady: false,
      indexedDbMode: 'Initializing',
      localStorageAvailable: false,
      databaseName: DB_CONFIG.NAME,
      databaseVersion: DB_CONFIG.VERSION,
      lastInitializedAt: null,
      counts: {
        application_settings: 0,
        detection_sessions: 0,
        detection_records: 0,
        tracking_records: 0,
        device_records: 0,
        synchronization_queue: 0,
        analytics_summaries: 0,
      },
      quotaEstimate: null,
      lastError: null,
    },
    pwa: {
      swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      swStatus: 'unregistered',
      installable: false,
      installed: false,
      offlineReady: false,
    },
    activity: {
      entries: [],
    },
    notifications: {
      items: [],
    },
    // Future Phase 02–06 slices kept honestly inactive & zeroed
    detection: {
      implemented: false,
      status: 'Not Initialized (Phase 02)',
      currentObjects: 0,
      currentPeople: 0,
      fps: 0,
    },
    face: {
      implemented: false,
      status: 'Not Initialized (Phase 03)',
      currentFaces: 0,
    },
    tracking: {
      implemented: false,
      status: 'Not Initialized (Phase 04)',
      activeTracks: 0,
    },
    sync: {
      implemented: false,
      status: SYNC_STATES.DISCONNECTED,
      pairedDevices: 0,
      lastSyncAt: null,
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
