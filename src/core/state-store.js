/**
 * ARCANIS — Centralized Detection-First State Store
 * Phase 01 — Complete Foundation (M01–M06)
 */

import {
  APP_INFO,
  CAMERA_STATES,
  DB_CONFIG,
  DEFAULT_CONFIG,
  DETECTION_MODEL_INFO,
  DUAL_CAMERA_MODES,
  EVENTS,
  FACE_MODEL_INFO,
  MODEL_STATES,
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
      detectionPreferences: { ...DEFAULT_CONFIG.detectionPreferences },
      facePreferences: {
        ...DEFAULT_CONFIG.facePreferences,
        cues: { ...DEFAULT_CONFIG.facePreferences.cues },
      },
      trackingPreferences: { ...DEFAULT_CONFIG.trackingPreferences },
      analyticsPreferences: { ...DEFAULT_CONFIG.analyticsPreferences },
      geminiPreferences: { ...DEFAULT_CONFIG.geminiPreferences },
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
        face_sessions: 0,
        face_detection_records: 0,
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
    // Phase 02 Core Detection Engine live state (zero fabricated detections)
    detection: {
      implemented: true,
      modelStatus: MODEL_STATES.NOT_LOADED,
      modelId: DETECTION_MODEL_INFO.id,
      modelInfo: DETECTION_MODEL_INFO,
      backend: 'None',
      accelerationSupport: { webgpu: false, webgl: false, wasm: false, cpu: true },
      running: false,
      sessionId: null,
      cameraSource: 'Inactive',
      currentDetections: [],
      counters: {
        people: 0,
        animals: 0,
        vehicles: 0,
        furniture: 0,
        electronics: 0,
        everyday: 0,
        totalActive: 0,
      },
      analytics: {
        totalObservations: 0,
        peopleObservations: 0,
        maxSimultaneousPeople: 0,
        animalObservations: 0,
        categoryDistribution: {},
        lastInferenceMs: 0,
        averageInferenceMs: 0,
        processingFps: 0,
        framesProcessed: 0,
        recentEvents: [],
        sessionStartedAt: null,
      },
      savedSessions: [],
      error: null,
    },
    // Phase 03 Facial Feature Detection live state (strictly non-biometric, zero emotion claims)
    face: {
      implemented: true,
      modelStatus: MODEL_STATES.NOT_LOADED,
      modelInfo: FACE_MODEL_INFO,
      backend: 'None',
      running: false,
      sessionId: null,
      cameraSource: 'Inactive',
      landmarkStatus: 'Inactive',
      currentFaces: 0,
      faces: [],
      observedCues: [],
      analytics: {
        totalFaceObservations: 0,
        maxSimultaneousFaces: 0,
        framesProcessed: 0,
        lastInferenceMs: 0,
        averageInferenceMs: 0,
        processingFps: 0,
        averageConfidence: 0,
        minConfidence: 0,
        maxConfidence: 0,
        cueCounts: {},
        timeline: [],
        sessionStartedAt: null,
      },
      savedSessions: [],
      savedRecords: [],
      error: null,
    },
    tracking: {
      implemented: true,
      enabled: true,
      movementEnabled: true,
      predictionEnabled: true,
      status: 'Standby',
      sessionId: null,
      cameraSource: 'Inactive',
      activeTracks: 0,
      tracks: [],
      summary: {
        totalTracked: 0,
        activeCount: 0,
        movingCount: 0,
        stationaryCount: 0,
        lostCount: 0,
        expiredCount: 0,
        predictionsAvailable: 0,
        predictionsUncertain: 0,
        directionCounts: {},
      },
    },
    analytics: {
      implemented: true,
      lastUpdatedAt: null,
      timeRange: 'all',
      overview: {
        totalDetections: 0,
        activeDetections: 0,
        totalPeople: 0,
        totalAnimals: 0,
        totalVehicles: 0,
        totalObjects: 0,
        totalFaces: 0,
        activeTracked: 0,
        movingObjects: 0,
        stationaryObjects: 0,
        lostTracks: 0,
        predictionsAvailable: 0,
        activeCameraSessions: 0,
        connectedDevices: 0,
        categories: { people: 0, animals: 0, vehicles: 0, general: 0, faces: 0 },
        facialCueCounts: {},
        movementDirections: {},
      },
      sessions: [],
      filterOptions: { sessionIds: [], deviceIds: [], cameraSources: [], categories: [] },
    },
    sync: {
      implemented: true,
      status: SYNC_STATES.DISCONNECTED,
      localDevice: null,
      pairedDevices: 0,
      connectedDevices: 0,
      devices: [],
      activePairingSession: null,
      pendingIncomingRequest: null,
      transportMode: 'disconnected',
      transportConnected: false,
      signalingUrl: '',
      outgoingStreamActive: false,
      incomingStreamActive: false,
      connectionQuality: { state: 'Idle', rttMs: null, bitrateKbps: null, lastCheckedAt: null },
      pendingQueueCount: 0,
      syncedCount: 0,
      conflictsResolved: 0,
      remoteActivity: [],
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
