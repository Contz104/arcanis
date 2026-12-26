/**
 * ARCANIS — The Arcane Vision Engine
 * Core State Manager (Centralized Reactive Global Store)
 *
 * Manages global application state, tracks active navigation view, system status,
 * preferences, and activity records while broadcasting updates via EventManager.
 */

import {
  AI_STATES,
  APP_CONFIG,
  APP_MODES,
  CAMERA_FACING_MODES,
  CAMERA_RESOLUTION_PROFILES,
  CAMERA_STATES,
  DEFAULT_ANOMALY_RULES,
  DEFAULT_AR_SETTINGS,
  DEFAULT_COMM_CONFIG,
  DEFAULT_FEEDBACK_SETTINGS,
  DEFAULT_REMOTE_CONFIG,
  DEFAULT_SHARING_CONFIG,
  DEFAULT_SHARING_PERMISSIONS,
  DEFAULT_HUD_PREFS,
  DEFAULT_MISSION_CATEGORIES,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_TACTICAL_INFO_CATEGORIES,
  DEFAULT_OVERLAY_SETTINGS,
  DEFAULT_PERCEPTION_SETTINGS,
  DEFAULT_SETTINGS,
  DEFAULT_TACTICAL_CONFIG,
  DEFAULT_TIMELINE_PREFS,
  DEFAULT_TRACKING_CONFIG,
  ENVIRONMENT_STATUSES,
  INIT_STATES,
  PERFORMANCE_PROFILES,
  PRIORITY_LEVELS,
  PWA_STATUSES,
  RECOGNITION_MODEL_INFO,
  RECOGNITION_STATUSES,
  SELECTION_STATES,
  SERVICE_STATUS,
  STORAGE_KEYS,
  SYNC_STATES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export function createInitialState() {
  const isOnline = typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
    ? navigator.onLine
    : true;

  return {
    app: {
      name: APP_CONFIG.NAME,
      fullName: APP_CONFIG.FULL_NAME,
      version: APP_CONFIG.VERSION,
      phase: APP_CONFIG.PHASE,
      milestone: APP_CONFIG.MILESTONE,
      initStatus: INIT_STATES.UNINITIALIZED,
    },
    system: {
      readiness: 'booting',
      statusLabel: SERVICE_STATUS.INITIALIZING,
      online: isOnline,
      capabilities: {},
      modules: {},
      lastError: null,
      storageMode: 'checking',
      indexedDbReady: false,
      aiProvider: SERVICE_STATUS.NOT_CONNECTED,
      visionEngineStatus: SERVICE_STATUS.UNAVAILABLE,
    },
    mode: {
      current: APP_MODES.DASHBOARD,
      previous: null,
    },
    camera: {
      status: CAMERA_STATES.STANDBY,
      displayStatus: SERVICE_STATUS.NOT_CONNECTED,
      facingMode: CAMERA_FACING_MODES.USER,
      resolutionProfileId: CAMERA_RESOLUTION_PROFILES.HIGH.id,
      isMirrored: true,
      resolution: { width: 0, height: 0 },
      aspectRatio: null,
      trackStatus: 'inactive',
      trackLabel: '',
      deviceCount: null,
      canSwitchCamera: true,
      error: null,
    },
    ai: {
      status: AI_STATES.UNLOADED,
      displayStatus: SERVICE_STATUS.NOT_CONNECTED,
      modelReady: false,
      lastInferenceMs: 0,
    },
    permissions: {
      camera: 'unknown',
      geolocation: 'unknown',
      notifications: 'unknown',
    },
    settings: {
      schemaVersion: DEFAULT_SETTINGS.schemaVersion,
      general: { ...DEFAULT_SETTINGS.general },
      appearance: { ...DEFAULT_SETTINGS.appearance },
      camera: { ...DEFAULT_SETTINGS.camera },
      intelligence: { ...DEFAULT_SETTINGS.intelligence },
      privacy: { ...DEFAULT_SETTINGS.privacy },
      reducedMotion: DEFAULT_SETTINGS.appearance.reducedMotion,
      compactHud: false,
    },
    storage: {
      initialized: false,
      localStorageAvailable: false,
      indexedDbAvailable: false,
      indexedDbReady: false,
      databaseVersion: STORAGE_KEYS.INDEXED_DB_VERSION,
      counts: {
        app_activity: 0,
        vision_sessions: 0,
        intelligence_history: 0,
        recognition_history: 0,
        information_timeline: 0,
        environment_observations: 0,
        intelligence_reports: 0,
        tracking_history: 0,
        selection_history: 0,
        communication_logs: 0,
        remote_devices: 0,
        remote_queue: 0,
        shared_packages: 0,
        sharing_history: 0,
        notifications: 0,
        mission_records: 0,
        mission_timeline: 0,
        objectives: 0,
        objective_timeline: 0,
        tactical_info: 0,
        mission_resources: 0,
        mission_decisions: 0,
        info_relationships: 0,
        location_records: 0,
        situation_assessments: 0,
        mission_status_history: 0,
        override_logs: 0,
        atlas_markers: 0,
        atlas_collections: 0,
        user_profiles: 0,
        app_metadata: 0,
      },
      quotaEstimate: null,
      lastOperation: 'Not initialized',
      lastOperationOk: true,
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
    activity: {
      entries: [],
    },
    intelligence: {
      initialized: false,
      localEngineStatus: SERVICE_STATUS.INITIALIZING,
      pipelineStatus: 'IDLE',
      activeProviderId: null,
      providers: [],
      providerCounts: {
        registered: 0,
        available: 0,
        connected: 0,
        disabled: 0,
      },
      localModules: [],
      capabilities: {},
      capabilitySummary: 'Checking capabilities…',
      lastDiagnosticUpdate: null,
      lastTask: null,
      fallbackCount: 0,
      analysis: {
        totalTasks: 0,
        completedTasks: 0,
        failedTasks: 0,
        latestTimestamp: null,
        latestResult: null,
        history: [],
      },
    },
    serviceWorker: {
      supported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
      status: 'pending',
    },
    pwa: {
      appStatus: PWA_STATUSES.APP_BROWSER,
      networkStatus:
        typeof navigator !== 'undefined' && typeof navigator.onLine === 'boolean'
          ? navigator.onLine
            ? PWA_STATUSES.NET_ONLINE
            : PWA_STATUSES.NET_OFFLINE
          : PWA_STATUSES.NET_UNKNOWN,
      cacheStatus: PWA_STATUSES.CACHE_INITIALIZING,
      pwaStatus: PWA_STATUSES.SW_UNAVAILABLE,
      isInstalled: false,
      installAvailable: false,
      updateAvailable: false,
      cachedAssetCount: 0,
    },
    recognition: {
      status: RECOGNITION_STATUSES.IDLE,
      modelStatus: SERVICE_STATUS.UNAVAILABLE,
      modelInfo: RECOGNITION_MODEL_INFO,
      activeInputType: null,
      lastProcessingMs: 0,
      lastTimestamp: null,
      imageDimensions: { width: 0, height: 0 },
      objects: [],
      categories: [],
      lastResult: null,
      error: null,
      history: [],
    },
    realtime: {
      initialized: false,
      paused: false,
      updateIntervalMs: DEFAULT_HUD_PREFS.updateIntervalMs,
      eventsProcessed: 0,
      duplicatesSkipped: 0,
      lastUpdatedAt: null,
      categories: {
        system: null,
        camera: null,
        recognition: null,
        analysis: null,
        performance: null,
        modules: [],
        summary: null,
      },
      latencyHistory: [],
      hud: {
        visible: DEFAULT_HUD_PREFS.visible,
        density: DEFAULT_HUD_PREFS.density,
        pauseNonEssentialUpdates: DEFAULT_HUD_PREFS.pauseNonEssentialUpdates,
        updateIntervalMs: DEFAULT_HUD_PREFS.updateIntervalMs,
        elements: { ...DEFAULT_HUD_PREFS.elements },
      },
      widgets: [],
      notifications: {
        items: [],
        unreadCount: 0,
        preferences: {
          ...DEFAULT_NOTIFICATION_PREFS,
          enabledCategories: { ...DEFAULT_NOTIFICATION_PREFS.enabledCategories },
        },
      },
      timeline: {
        entries: [],
        preferences: { ...DEFAULT_TIMELINE_PREFS },
      },
    },
    environment: {
      initialized: false,
      status: ENVIRONMENT_STATUSES.SCANNER_OFFLINE,
      scannerRunning: false,
      scannerPaused: false,
      simulationActive: false,
      scanIntervalMs: 1000,
      comparisonIntervalMs: 1000,
      consecutiveFailures: 0,
      lastError: null,
      currentObservation: null,
      awareObjects: [],
      recentChanges: [],
      anomalies: [],
      rules: { ...DEFAULT_ANOMALY_RULES },
      history: [],
    },
    tactical: {
      initialized: false,
      status: 'IDLE',
      lastFusionAt: null,
      fusedSnapshot: null,
      correlations: [],
      priorities: [],
      overallPriority: PRIORITY_LEVELS.INFORMATIONAL,
      recommendations: [],
      historicalComparison: null,
      summary: null,
      reports: [],
      config: {
        enabledSources: { ...DEFAULT_TACTICAL_CONFIG.enabledSources },
        correlationWindowMs: DEFAULT_TACTICAL_CONFIG.correlationWindowMs,
        priorityRules: { ...DEFAULT_TACTICAL_CONFIG.priorityRules },
        decisionRules: { ...DEFAULT_TACTICAL_CONFIG.decisionRules },
        reportPreferences: { ...DEFAULT_TACTICAL_CONFIG.reportPreferences },
      },
      lastError: null,
    },
    perception: {
      initialized: false,
      status: 'IDLE',
      liveActive: false,
      livePaused: false,
      performanceMode: 'balanced',
      processingResolution: { width: 0, height: 0 },
      lastProcessingMs: 0,
      effectiveFps: 0,
      hasUploadedImage: false,
      uploadedDimensions: { width: 0, height: 0 },
      comparisonMode: 'side-by-side',
      sliderPosition: 50,
      settings: {
        ...DEFAULT_PERCEPTION_SETTINGS,
        customTint: { ...DEFAULT_PERCEPTION_SETTINGS.customTint },
      },
      lastError: null,
    },
    overlay: {
      initialized: false,
      running: false,
      status: 'READY',
      renderedObjectsCount: 0,
      canvasSize: { width: 0, height: 0 },
      lastRenderMs: 0,
      lastUpdatedAt: null,
      indicators: [],
      closedPanels: [],
      settings: {
        ...DEFAULT_OVERLAY_SETTINGS,
        enabledPanels: [...DEFAULT_OVERLAY_SETTINGS.enabledPanels],
      },
      lastError: null,
    },
    tracking: {
      initialized: false,
      active: false,
      status: 'IDLE',
      sessionId: null,
      records: [],
      counts: {
        active: 0,
        new: 0,
        missing: 0,
        reacquired: 0,
        expiredSessionTotal: 0,
      },
      categories: [],
      longestDurationMs: 0,
      lastProcessingMs: 0,
      lastUpdatedAt: null,
      config: { ...DEFAULT_TRACKING_CONFIG },
      history: [],
    },
    selection: {
      initialized: false,
      multiSelect: false,
      visualState: SELECTION_STATES.UNSELECTED,
      selectedIds: [],
      selectedItems: [],
      panelOpen: false,
      activeCategoryFilter: 'all',
      availableCategories: [],
      disambiguationCandidates: [],
      lastStatusMessage: null,
      history: [],
    },
    ar: {
      initialized: false,
      sessionActive: false,
      sessionPaused: false,
      status: 'STANDBY',
      sessionStartedAt: null,
      sessionDurationMs: 0,
      activeElements: [],
      hiddenPanelIds: [],
      renderedObjectsCount: 0,
      lastRenderMs: 0,
      supported: true,
      settings: { ...DEFAULT_AR_SETTINGS },
      lastError: null,
    },
    vision: {
      initialized: false,
      session: {
        id: null,
        status: 'STANDBY',
        active: false,
        paused: false,
        startedAt: null,
        durationMs: 0,
        activeModules: [],
        lastError: null,
      },
      feedback: {
        indicators: {
          camera: null,
          recognition: null,
          tracking: null,
          selection: null,
          ar: null,
        },
        warnings: [],
        lastCompletion: null,
        overallStatus: 'STANDBY',
        settings: { ...DEFAULT_FEEDBACK_SETTINGS },
      },
      diagnostics: {
        running: false,
        lastRunAt: null,
        overallHealth: 'NOT_RUN',
        summary: { pass: 0, warn: 0, fail: 0, total: 0 },
        checks: [],
      },
      metrics: {
        cameraFps: null,
        averageFps: null,
        processingDurationMs: null,
        renderingDurationMs: null,
        memory: { supported: false, label: 'Unavailable' },
        loadLevel: 'NORMAL',
        reducedProcessingMode: false,
      },
    },
    communication: {
      initialized: false,
      active: false,
      agents: [],
      stats: {
        totalAgents: 0,
        onlineAgents: 0,
        offlineAgents: 0,
        busyAgents: 0,
        errorAgents: 0,
        activeMessages: 0,
        deliveredMessages: 0,
        acknowledgedMessages: 0,
        failedMessages: 0,
      },
      recentMessages: [],
      logs: [],
      selectedAgentId: null,
      diagnostics: {
        lastRunAt: null,
        overallHealth: 'NOT_RUN',
        summary: { pass: 0, warn: 0, fail: 0, total: 0 },
        checks: [],
      },
      config: { ...DEFAULT_COMM_CONFIG },
      lastError: null,
    },
    remote: {
      initialized: false,
      localDevice: null,
      devices: [],
      stats: {
        registeredDevices: 0,
        connectedDevices: 0,
        disconnectedDevices: 0,
        activeConnections: 0,
        incomingMessages: 0,
        outgoingMessages: 0,
        queuedMessages: 0,
        connectionErrors: 0,
      },
      activePairing: null,
      pendingConfirmations: [],
      queue: [],
      incomingMessages: [],
      outgoingMessages: [],
      errors: [],
      selectedDeviceId: null,
      signalingStatus: 'Not Configured',
      lastCommunicationAt: null,
      lastMeasuredRttMs: null,
      reconnectAttemptsTotal: 0,
      diagnostics: {
        lastRunAt: null,
        overallHealth: 'NOT_RUN',
        summary: { pass: 0, warn: 0, fail: 0, total: 0 },
        checks: [],
      },
      config: { ...DEFAULT_REMOTE_CONFIG },
      lastError: null,
    },
    sharing: {
      initialized: false,
      packages: [],
      pendingImport: null,
      activeTransfers: [],
      history: [],
      stats: {
        availablePackages: 0,
        sentPackages: 0,
        receivedPackages: 0,
        pendingTransfers: 0,
        failedTransfers: 0,
        activeSyncs: 0,
      },
      activeQrShare: null,
      sync: {
        status: SYNC_STATES.IDLE,
        lastSyncAt: null,
        activeCount: 0,
        conflicts: [],
        history: [],
        lastError: null,
      },
      permissions: {
        ...DEFAULT_SHARING_PERMISSIONS,
        allowedTypes: [...DEFAULT_SHARING_PERMISSIONS.allowedTypes],
      },
      config: { ...DEFAULT_SHARING_CONFIG },
      lastError: null,
    },
    notifications: {
      initialized: false,
      items: [],
      unreadCount: 0,
      dismissedCount: 0,
      criticalUnreadCount: 0,
      browserSupport: {
        webNotificationsApi: false,
        serviceWorkerNotifications: false,
        pushApi: false,
        pwaStandalone: false,
        permission: 'unsupported',
      },
      preferences: {
        ...DEFAULT_NOTIFICATION_PREFS,
        enabledCategories: { ...DEFAULT_NOTIFICATION_PREFS.enabledCategories },
      },
      lastError: null,
    },
    missions: {
      initialized: false,
      loading: false,
      records: [],
      categories: [...DEFAULT_MISSION_CATEGORIES],
      customCategories: [],
      selectedMissionId: null,
      timeline: [],
      stats: {
        total: 0,
        draft: 0,
        active: 0,
        paused: 0,
        completed: 0,
        cancelled: 0,
        highPriorityCount: 0,
        upcomingDeadlinesCount: 0,
        averageProgressPct: 0,
        upcomingDeadlines: [],
        highPriorityMissions: [],
        recentlyUpdated: [],
      },
      lastError: null,
    },
    objectives: {
      initialized: false,
      loading: false,
      records: [],
      selectedObjectiveId: null,
      timeline: [],
      stats: {
        total: 0,
        notStarted: 0,
        inProgress: 0,
        onHold: 0,
        completed: 0,
        cancelled: 0,
        overdue: 0,
        upcoming: 0,
        blocked: 0,
        overallCompletionPct: 0,
      },
      lastError: null,
    },
    tacticalInfo: {
      initialized: false,
      loading: false,
      records: [],
      categories: [...DEFAULT_TACTICAL_INFO_CATEGORIES],
      customCategories: [],
      selectedInfoId: null,
      panels: [],
      resources: [],
      selectedResourceId: null,
      decisions: [],
      selectedDecisionId: null,
      relationships: [],
      lastReport: null,
      stats: {
        totalInfo: 0,
        verifiedInfo: 0,
        unverifiedInfo: 0,
        totalResources: 0,
        availableResources: 0,
        limitedResources: 0,
        unavailableResources: 0,
        totalDecisions: 0,
        pendingDecisions: 0,
        approvedDecisions: 0,
        totalRelationships: 0,
      },
      lastError: null,
    },
    awareness: {
      initialized: false,
      missionSnapshots: [],
      statusHistory: [],
      location: {
        permission: 'unknown',
        watching: false,
        historyEnabled: false,
        current: null,
        selectedLocationId: null,
        savedLocations: [],
        history: [],
        lastError: null,
      },
      agents: {
        profiles: [],
        unified: [],
        selectedAgentId: null,
        activityHistory: [],
        counts: { total: 0, connectedDevices: 0, available: 0, offline: 0, unknown: 0 },
      },
      assessments: [],
      selectedAssessmentId: null,
      dashboard: {
        delayedMissions: 0,
        dataCompletenessLabel: 'No Assessment Yet',
      },
      lastError: null,
    },
    override: {
      initialized: false,
      state: 'Normal Mode',
      active: false,
      activeProfileId: 'normal',
      previousProfileId: 'normal',
      activatedAt: null,
      deactivatedAt: null,
      activationHistory: [],
      customProfiles: [],
      modules: [],
      moduleOverrides: {},
      diagnostics: {
        lastRunAt: null,
        overallHealth: 'Not Tested',
        summary: { healthy: 0, warning: 0, error: 0, unavailable: 0, notTested: 0, total: 0 },
        checks: [],
      },
      activeTasks: [],
      logs: [],
      lastError: null,
    },
    atlas: {
      initialized: false,
      disabledByOverride: false,
      connectivity: 'online',
      tileStatus: 'idle',
      viewport: { latitude: 3.139, longitude: 101.6869, zoom: 12 },
      activeBaseLayer: 'standard',
      overlays: {
        savedLocations: true,
        customMarkers: true,
        missionLayer: true,
      },
      missionFilterId: 'all',
      selectedItem: null,
      markers: [],
      collections: [],
      customCategories: [],
      searchResults: [],
      searchStatus: 'idle',
      searchMessage: '',
      recentUpdates: [],
      stats: {
        savedLocations: 0,
        totalMarkers: 0,
        collections: 0,
        missionLocations: 0,
        historyCount: 0,
      },
      lastError: null,
    },
  };
}

export class StateManager {
  /**
   * @param {import('./event-manager.js').EventManager | null} [eventManager]
   */
  constructor(eventManager = null) {
    this._state = createInitialState();
    this._listeners = new Set();
    this._eventManager = eventManager;
  }

  /**
   * Attach an EventManager instance so state mutations also emit bus events.
   * @param {import('./event-manager.js').EventManager} eventManager
   */
  attachEventManager(eventManager) {
    this._eventManager = eventManager;
  }

  /**
   * Return the current application state snapshot.
   */
  getState() {
    return this._state;
  }

  /**
   * Return a specific top-level state slice.
   * @param {string} sliceKey
   */
  getSlice(sliceKey) {
    return this._state[sliceKey];
  }

  /**
   * Merge a partial patch into a top-level slice and notify subscribers.
   * @param {string} sliceKey
   * @param {Record<string, unknown>} patch
   */
  updateSlice(sliceKey, patch) {
    if (!(sliceKey in this._state)) {
      throw new Error(`[ARCANIS StateManager] Unknown state slice: "${sliceKey}"`);
    }

    const previousSlice = this._state[sliceKey];
    const nextSlice = { ...previousSlice, ...patch };
    this._state = {
      ...this._state,
      [sliceKey]: nextSlice,
    };

    for (const listener of Array.from(this._listeners)) {
      try {
        listener(this._state, sliceKey);
      } catch (error) {
        console.error(`[ARCANIS StateManager] Subscriber error on slice "${sliceKey}":`, error);
      }
    }

    if (this._eventManager) {
      this._eventManager.emit(SYSTEM_EVENTS.STATE_CHANGED, {
        slice: sliceKey,
        state: this._state,
      });
    }
  }

  /**
   * Reset state back to initial defaults.
   */
  reset() {
    this._state = createInitialState();
    for (const listener of Array.from(this._listeners)) {
      try {
        listener(this._state, '*');
      } catch (error) {
        console.error('[ARCANIS StateManager] Subscriber error on reset:', error);
      }
    }
  }

  /**
   * Subscribe directly to state updates. Returns an unsubscribe function.
   * @param {(state: ReturnType<typeof createInitialState>, changedSlice: string) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    this._listeners.add(listener);
    return () => this._listeners.delete(listener);
  }
}
