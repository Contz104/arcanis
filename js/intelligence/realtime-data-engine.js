/**
 * ARCANIS — The Arcane Vision Engine
 * Real-Time Data Engine (Phase 02 — Milestone 03)
 *
 * Centralizes event ingestion across existing ARCANIS modules, validates and
 * normalizes incoming payloads, deduplicates burst signals, organizes current
 * system state by category, records genuine processing latencies, and notifies
 * subscribed UI components with configurable update intervals and pause support.
 */

import {
  CAMERA_STATES,
  DEFAULT_HUD_PREFS,
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'RealTimeDataEngine',
  milestone: 'Phase 02 — Milestone 03',
  implemented: true,
});

const ALLOWED_INTERVALS_MS = Object.freeze([0, 250, 500, 1000]);
const DEDUP_WINDOW_MS = 120;
const MAX_LATENCY_POINTS = 20;

/**
 * Safely sanitize a text value for display and normalization.
 * @param {unknown} value
 * @param {number} [maxLen=160]
 * @returns {string}
 */
export function sanitizeText(value, maxLen = 160) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

/**
 * Validate and normalize an incoming event payload into a canonical envelope.
 * Rejects malformed non-string event names and strips disallowed large binary fields.
 * @param {string} eventName
 * @param {unknown} rawPayload
 * @param {string} sourceModule
 * @param {string} category
 */
export function normalizeEventPayload(eventName, rawPayload, sourceModule, category) {
  if (typeof eventName !== 'string' || !eventName.trim()) {
    return null;
  }

  const safePayload =
    rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload)
      ? rawPayload
      : rawPayload !== undefined && rawPayload !== null
        ? { value: rawPayload }
        : {};

  // Strip any raw media blobs/frames/data URLs so real-time intelligence stays lightweight & private
  const metadata = {};
  for (const [key, val] of Object.entries(safePayload)) {
    if (
      key === 'imageData' ||
      key === 'frame' ||
      key === 'stream' ||
      key === 'videoElement' ||
      key === 'canvas' ||
      key === 'apiKey' ||
      key === 'secret' ||
      key === 'password' ||
      key === 'token'
    ) {
      continue;
    }

    if (typeof val === 'string') {
      metadata[key] = sanitizeText(val, 180);
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      metadata[key] = val;
    } else if (typeof val === 'boolean') {
      metadata[key] = val;
    } else if (Array.isArray(val)) {
      metadata[key] = val.slice(0, 12).map((item) =>
        typeof item === 'object' && item !== null ? sanitizeShallowObject(item) : sanitizeText(item, 60)
      );
    } else if (val && typeof val === 'object') {
      metadata[key] = sanitizeShallowObject(val);
    }
  }

  const nowIso = new Date().toISOString();
  return {
    eventName: sanitizeText(eventName, 80),
    sourceModule: sanitizeText(sourceModule || 'Core', 60),
    category: sanitizeText(category || 'System', 40),
    timestamp: nowIso,
    metadata,
  };
}

function sanitizeShallowObject(obj) {
  const clean = {};
  const entries = Object.entries(obj).slice(0, 10);
  for (const [k, v] of entries) {
    if (typeof v === 'string') clean[k] = sanitizeText(v, 80);
    else if (typeof v === 'number' && Number.isFinite(v)) clean[k] = v;
    else if (typeof v === 'boolean') clean[k] = v;
  }
  return clean;
}

const SUBSCRIBED_SOURCES = Object.freeze([
  { event: SYSTEM_EVENTS.APP_READY, source: 'CoreSystem', category: 'System' },
  { event: SYSTEM_EVENTS.MODE_CHANGED, source: 'Navigation', category: 'System' },
  { event: SYSTEM_EVENTS.NETWORK_STATUS_CHANGED, source: 'Network', category: 'System' },
  { event: SYSTEM_EVENTS.SYSTEM_ERROR, source: 'SystemManager', category: 'Error' },
  { event: SYSTEM_EVENTS.SETTINGS_UPDATED, source: 'Settings', category: 'System' },
  { event: SYSTEM_EVENTS.SETTINGS_RESET, source: 'Settings', category: 'System' },
  { event: SYSTEM_EVENTS.STORAGE_DATA_EXPORTED, source: 'Storage', category: 'Storage' },
  { event: SYSTEM_EVENTS.STORAGE_DATA_IMPORTED, source: 'Storage', category: 'Storage' },
  { event: SYSTEM_EVENTS.STORAGE_DATA_CLEARED, source: 'Storage', category: 'Storage' },
  { event: SYSTEM_EVENTS.PWA_UPDATE_AVAILABLE, source: 'PWA', category: 'System' },
  { event: SYSTEM_EVENTS.PWA_INSTALLED, source: 'PWA', category: 'System' },
  { event: SYSTEM_EVENTS.CAMERA_STARTED, source: 'Camera', category: 'Vision' },
  { event: SYSTEM_EVENTS.CAMERA_STOPPED, source: 'Camera', category: 'Vision' },
  { event: SYSTEM_EVENTS.CAMERA_SWITCHED, source: 'Camera', category: 'Vision' },
  { event: SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED, source: 'Camera', category: 'Vision' },
  { event: SYSTEM_EVENTS.CAMERA_ERROR, source: 'Camera', category: 'Error' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_INITIALIZED, source: 'Intelligence', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_DIAGNOSTICS_UPDATED, source: 'Intelligence', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_COMPLETED, source: 'Pipeline', category: 'Performance' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_FAILED, source: 'Pipeline', category: 'Warning' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_FALLBACK_ACTIVATED, source: 'Pipeline', category: 'Performance' },
  { event: SYSTEM_EVENTS.ANALYSIS_STARTED, source: 'DataAnalysis', category: 'Analysis' },
  { event: SYSTEM_EVENTS.ANALYSIS_COMPLETED, source: 'DataAnalysis', category: 'Analysis' },
  { event: SYSTEM_EVENTS.ANALYSIS_FAILED, source: 'DataAnalysis', category: 'Warning' },
  { event: SYSTEM_EVENTS.ANALYSIS_HISTORY_CLEARED, source: 'DataAnalysis', category: 'Analysis' },
  { event: SYSTEM_EVENTS.RECOGNITION_STARTED, source: 'VisualRecognition', category: 'Recognition' },
  { event: SYSTEM_EVENTS.RECOGNITION_COMPLETED, source: 'VisualRecognition', category: 'Recognition' },
  { event: SYSTEM_EVENTS.RECOGNITION_PAUSED, source: 'VisualRecognition', category: 'Recognition' },
  { event: SYSTEM_EVENTS.RECOGNITION_STOPPED, source: 'VisualRecognition', category: 'Recognition' },
  { event: SYSTEM_EVENTS.RECOGNITION_FAILED, source: 'VisualRecognition', category: 'Error' },
  { event: SYSTEM_EVENTS.RECOGNITION_HISTORY_CLEARED, source: 'VisualRecognition', category: 'Recognition' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_SCANNER_STARTED, source: 'Environment', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_SCANNER_STOPPED, source: 'Environment', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_ANALYSIS_COMPLETED, source: 'Environment', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_CHANGE_DETECTED, source: 'Environment', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_ANOMALY_DETECTED, source: 'Environment', category: 'Warning' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_ALERT_DISMISSED, source: 'Environment', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.ENVIRONMENT_HISTORY_CLEARED, source: 'Environment', category: 'Storage' },
  { event: SYSTEM_EVENTS.FUSION_COMPLETED, source: 'TacticalFusion', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.FUSION_FAILED, source: 'TacticalFusion', category: 'Error' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_CORRELATED, source: 'TacticalFusion', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_PRIORITY_ASSIGNED, source: 'TacticalFusion', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_REPORT_CREATED, source: 'ReportGenerator', category: 'Storage' },
  { event: SYSTEM_EVENTS.INTELLIGENCE_REPORT_EXPORTED, source: 'ReportGenerator', category: 'Storage' },
  { event: SYSTEM_EVENTS.PERCEPTION_STARTED, source: 'VisualPerception', category: 'Vision' },
  { event: SYSTEM_EVENTS.PERCEPTION_STOPPED, source: 'VisualPerception', category: 'Vision' },
  { event: SYSTEM_EVENTS.PERCEPTION_FILTER_CHANGED, source: 'VisualPerception', category: 'Vision' },
  { event: SYSTEM_EVENTS.PERCEPTION_PROFILE_CHANGED, source: 'VisualPerception', category: 'Vision' },
  { event: SYSTEM_EVENTS.PERCEPTION_IMAGE_LOADED, source: 'VisualPerception', category: 'Vision' },
  { event: SYSTEM_EVENTS.PERCEPTION_PROCESSING_FAILED, source: 'VisualPerception', category: 'Error' },
  { event: SYSTEM_EVENTS.OVERLAY_STARTED, source: 'DigitalOverlay', category: 'Vision' },
  { event: SYSTEM_EVENTS.OVERLAY_STOPPED, source: 'DigitalOverlay', category: 'Vision' },
  { event: SYSTEM_EVENTS.OVERLAY_PRESET_CHANGED, source: 'DigitalOverlay', category: 'Vision' },
  { event: SYSTEM_EVENTS.OVERLAY_RENDERING_FAILED, source: 'DigitalOverlay', category: 'Error' },
  { event: SYSTEM_EVENTS.TRACKING_STARTED, source: 'VisualTracking', category: 'Vision' },
  { event: SYSTEM_EVENTS.TRACKING_STOPPED, source: 'VisualTracking', category: 'Vision' },
  { event: SYSTEM_EVENTS.TRACKING_RECORD_CREATED, source: 'VisualTracking', category: 'Vision' },
  { event: SYSTEM_EVENTS.TRACKING_RECORD_EXPIRED, source: 'VisualTracking', category: 'Vision' },
  { event: SYSTEM_EVENTS.TRACKING_HISTORY_CLEARED, source: 'VisualTracking', category: 'Storage' },
  { event: SYSTEM_EVENTS.SELECTION_CHANGED, source: 'VisualSelection', category: 'Vision' },
  { event: SYSTEM_EVENTS.SELECTION_CLEARED, source: 'VisualSelection', category: 'Vision' },
  { event: SYSTEM_EVENTS.SELECTION_EXPIRED, source: 'VisualSelection', category: 'Vision' },
  { event: SYSTEM_EVENTS.SELECTION_FILTER_CHANGED, source: 'VisualSelection', category: 'Vision' },
  { event: SYSTEM_EVENTS.AR_SESSION_STARTED, source: 'ARInterface', category: 'Vision' },
  { event: SYSTEM_EVENTS.AR_SESSION_PAUSED, source: 'ARInterface', category: 'Vision' },
  { event: SYSTEM_EVENTS.AR_SESSION_RESUMED, source: 'ARInterface', category: 'Vision' },
  { event: SYSTEM_EVENTS.AR_SESSION_STOPPED, source: 'ARInterface', category: 'Vision' },
  { event: SYSTEM_EVENTS.AR_MODE_CHANGED, source: 'ARInterface', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_SESSION_STARTED, source: 'VisionSession', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_SESSION_PAUSED, source: 'VisionSession', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_SESSION_RESUMED, source: 'VisionSession', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_SESSION_STOPPED, source: 'VisionSession', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_SESSION_RESET, source: 'VisionSession', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_DIAGNOSTICS_COMPLETED, source: 'VisionDiagnostics', category: 'Vision' },
  { event: SYSTEM_EVENTS.VISION_PERFORMANCE_ADAPTED, source: 'VisionSession', category: 'Performance' },
  { event: SYSTEM_EVENTS.COMM_AGENT_REGISTERED, source: 'AgentComm', category: 'System' },
  { event: SYSTEM_EVENTS.COMM_AGENT_STATUS_CHANGED, source: 'AgentComm', category: 'System' },
  { event: SYSTEM_EVENTS.COMM_MESSAGE_DELIVERED, source: 'AgentComm', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.COMM_MESSAGE_FAILED, source: 'AgentComm', category: 'Warning' },
  { event: SYSTEM_EVENTS.COMM_DIAGNOSTICS_COMPLETED, source: 'AgentComm', category: 'System' },
  { event: SYSTEM_EVENTS.REMOTE_PAIRING_CONFIRMED, source: 'RemoteComm', category: 'System' },
  { event: SYSTEM_EVENTS.REMOTE_CONNECTED, source: 'RemoteComm', category: 'System' },
  { event: SYSTEM_EVENTS.REMOTE_DISCONNECTED, source: 'RemoteComm', category: 'System' },
  { event: SYSTEM_EVENTS.REMOTE_MESSAGE_RECEIVED, source: 'RemoteComm', category: 'Intelligence' },
  { event: SYSTEM_EVENTS.REMOTE_ERROR, source: 'RemoteComm', category: 'Warning' },
  { event: SYSTEM_EVENTS.SHARE_PACKAGE_SENT, source: 'InfoSharing', category: 'System' },
  { event: SYSTEM_EVENTS.SHARE_PACKAGE_IMPORTED, source: 'InfoSharing', category: 'System' },
  { event: SYSTEM_EVENTS.SYNC_COMPLETED, source: 'InfoSync', category: 'System' },
  { event: SYSTEM_EVENTS.SYNC_CONFLICT_DETECTED, source: 'InfoSync', category: 'Warning' },
  { event: SYSTEM_EVENTS.NOTIFICATION_CREATED, source: 'NotificationEngine', category: 'System' },
  { event: SYSTEM_EVENTS.MISSION_CREATED, source: 'MissionUpdates', category: 'System' },
  { event: SYSTEM_EVENTS.MISSION_OBJECTIVE_UPDATED, source: 'MissionUpdates', category: 'System' },
  { event: SYSTEM_EVENTS.MISSION_COMPLETED, source: 'MissionUpdates', category: 'System' },
  { event: SYSTEM_EVENTS.MISSION_CANCELLED, source: 'MissionUpdates', category: 'Warning' },
  { event: SYSTEM_EVENTS.OBJECTIVE_CREATED, source: 'ObjectiveTracker', category: 'System' },
  { event: SYSTEM_EVENTS.OBJECTIVE_COMPLETED, source: 'ObjectiveTracker', category: 'System' },
  { event: SYSTEM_EVENTS.OBJECTIVE_OVERDUE, source: 'ObjectiveTracker', category: 'Warning' },
  { event: SYSTEM_EVENTS.OBJECTIVE_BLOCKED, source: 'ObjectiveTracker', category: 'Warning' },
  { event: SYSTEM_EVENTS.TACTICAL_INFO_CREATED, source: 'TacticalInfo', category: 'System' },
  { event: SYSTEM_EVENTS.TACTICAL_INFO_VERIFIED, source: 'TacticalInfo', category: 'System' },
  { event: SYSTEM_EVENTS.RESOURCE_UPDATED, source: 'TacticalInfo', category: 'System' },
  { event: SYSTEM_EVENTS.DECISION_STATUS_CHANGED, source: 'TacticalInfo', category: 'System' },
  { event: SYSTEM_EVENTS.MISSION_REPORT_GENERATED, source: 'TacticalInfo', category: 'System' },
  { event: SYSTEM_EVENTS.ASSESSMENT_GENERATED, source: 'MissionAwareness', category: 'System' },
  { event: SYSTEM_EVENTS.AGENT_PROFILE_REGISTERED, source: 'MissionAwareness', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_ACTIVATED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_DEACTIVATED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_STATE_CHANGED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_PROFILE_CHANGED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_MODULE_CHANGED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_DIAGNOSTICS_COMPLETED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.OVERRIDE_EMERGENCY_EXECUTED, source: 'OverrideControl', category: 'Warning' },
  { event: SYSTEM_EVENTS.OVERRIDE_RECOVERY_EXECUTED, source: 'OverrideControl', category: 'System' },
  { event: SYSTEM_EVENTS.ATLAS_LAYER_CHANGED, source: 'ArcanisAtlas', category: 'System' },
  { event: SYSTEM_EVENTS.ATLAS_MARKER_CREATED, source: 'ArcanisAtlas', category: 'System' },
  { event: SYSTEM_EVENTS.ATLAS_COLLECTION_CREATED, source: 'ArcanisAtlas', category: 'System' },
  { event: SYSTEM_EVENTS.ATLAS_DATA_IMPORTED, source: 'ArcanisAtlas', category: 'Storage' },
]);

export class RealTimeDataEngine {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   systemManager?: import('../core/system-manager.js').SystemManager | null,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, systemManager = null, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.systemManager = systemManager;
    this.storageService = storageService;

    this._initialized = false;
    this._paused = false;
    this._updateIntervalMs = DEFAULT_HUD_PREFS.updateIntervalMs;
    this._eventsProcessed = 0;
    this._duplicatesSkipped = 0;

    /** @type {Array<() => void>} */
    this._eventUnsubs = [];
    /** @type {Set<(snapshot: object) => void>} */
    this._subscribers = new Set();
    /** @type {Map<string, number>} */
    this._recentFingerprints = new Map();
    /** @type {Map<string, { module: string, status: string, lastEvent: string, updatedAt: string }>} */
    this._moduleActivity = new Map();
    /** @type {Array<{ source: string, label: string, durationMs: number, timestamp: string }>} */
    this._latencyHistory = [];

    this._pendingTimer = null;
    this._pendingDirty = false;
    this._lastFlushAt = 0;
  }

  /**
   * Initialize the Real-Time Data Engine, load saved interval/pause preferences,
   * attach deduplicated EventManager listeners, and build the initial live snapshot.
   */
  init() {
    if (this._initialized) return this.getSnapshot();
    this._initialized = true;

    this._loadPreferences();
    this._attachEventListeners();

    const snapshot = this.refreshSnapshot({ reason: 'init', immediate: true });
    return snapshot;
  }

  /**
   * Subscribe a UI component to throttled normalized real-time updates.
   * Prevents duplicate subscriptions via Set semantics and returns an unsubscribe callback.
   * @param {(snapshot: object) => void} listener
   * @returns {() => void}
   */
  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this._subscribers.add(listener);
    return () => {
      this._subscribers.delete(listener);
    };
  }

  /**
   * Pause non-essential visual update broadcasts while still collecting state safely.
   * @param {boolean} paused
   */
  setPaused(paused) {
    this._paused = Boolean(paused);
    const current = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      paused: this._paused,
      hud: { ...current.hud, pauseNonEssentialUpdates: this._paused },
    });
    this._saveHudPatch({ pauseNonEssentialUpdates: this._paused });

    if (!this._paused && this._pendingDirty) {
      this._flushNotification('resumed');
    }
  }

  /**
   * Configure update throttling interval in milliseconds (0, 250, 500, or 1000).
   * @param {number} intervalMs
   */
  setUpdateInterval(intervalMs) {
    const parsed = Number(intervalMs);
    const valid = ALLOWED_INTERVALS_MS.includes(parsed) ? parsed : DEFAULT_HUD_PREFS.updateIntervalMs;
    this._updateIntervalMs = valid;

    const current = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      updateIntervalMs: valid,
      hud: { ...current.hud, updateIntervalMs: valid },
    });
    this._saveHudPatch({ updateIntervalMs: valid });
  }

  /**
   * Manually ingest and normalize an event payload (also used by internal EventManager listeners).
   * Returns `{ accepted, duplicate, normalized }`.
   * @param {string} eventName
   * @param {unknown} payload
   * @param {string} [sourceModule='External']
   * @param {string} [category='System']
   */
  ingestEvent(eventName, payload, sourceModule = 'Core', category = 'System') {
    const normalized = normalizeEventPayload(eventName, payload, sourceModule, category);
    if (!normalized) {
      return { accepted: false, duplicate: false, normalized: null };
    }

    // Prevent duplicate event processing within a tight dedup window
    const now = Date.now();
    const fingerprint = `${normalized.eventName}|${JSON.stringify(normalized.metadata)}`;
    const prevTs = this._recentFingerprints.get(fingerprint);
    if (prevTs !== undefined && now - prevTs < DEDUP_WINDOW_MS) {
      this._duplicatesSkipped += 1;
      return { accepted: false, duplicate: true, normalized: null };
    }
    this._recentFingerprints.set(fingerprint, now);
    if (this._recentFingerprints.size > 120) {
      for (const [fp, ts] of this._recentFingerprints.entries()) {
        if (now - ts > DEDUP_WINDOW_MS * 4) this._recentFingerprints.delete(fp);
      }
    }

    this._eventsProcessed += 1;
    this._recordModuleActivity(normalized);
    this._recordGenuineLatency(normalized);

    this.refreshSnapshot({ reason: normalized.eventName, normalizedEvent: normalized, immediate: false });
    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DATA_UPDATED, {
      reason: normalized.eventName,
      event: normalized,
      eventsProcessed: this._eventsProcessed,
      timestamp: normalized.timestamp,
    });
    return { accepted: true, duplicate: false, normalized };
  }

  /**
   * Build and store a fresh, normalized snapshot across all ARCANIS categories
   * derived strictly from genuine live application state.
   * @param {{ reason?: string, normalizedEvent?: object | null, immediate?: boolean }} [options]
   */
  refreshSnapshot({ reason = 'refresh', normalizedEvent = null, immediate = false } = {}) {
    const state = this.stateManager.getState();
    const nowIso = new Date().toISOString();
    const modSummary = this.systemManager
      ? this.systemManager.getModuleSummary()
      : { active: 0, staged: 0, total: 0 };

    const categories = {
      system: {
        status: state.system.online ? state.system.statusLabel : SERVICE_STATUS.OFFLINE,
        readiness: state.system.readiness,
        online: Boolean(state.system.online),
        activeMode: state.mode.current,
        activeModules: modSummary.active,
        stagedModules: modSummary.staged,
        pwaStatus: state.pwa?.pwaStatus || SERVICE_STATUS.UNAVAILABLE,
        cacheStatus: state.pwa?.cacheStatus || SERVICE_STATUS.UNAVAILABLE,
        cachedAssets: state.pwa?.cachedAssetCount || 0,
        storageMode: state.system.storageMode,
        updatedAt: nowIso,
      },
      camera: {
        available: Boolean(state.system.capabilities?.cameraApi),
        active: state.camera.status === CAMERA_STATES.ACTIVE,
        status: state.camera.displayStatus || SERVICE_STATUS.NOT_CONNECTED,
        rawStatus: state.camera.status,
        facingMode: state.camera.facingMode,
        resolutionProfileId: state.camera.resolutionProfileId,
        width: state.camera.resolution?.width || 0,
        height: state.camera.resolution?.height || 0,
        resolutionLabel:
          state.camera.resolution?.width && state.camera.resolution?.height
            ? `${state.camera.resolution.width} × ${state.camera.resolution.height}`
            : 'Standby',
        aspectRatio: state.camera.aspectRatio || '—',
        trackStatus: state.camera.trackStatus || 'inactive',
        updatedAt: nowIso,
      },
      recognition: {
        status: state.recognition?.status || RECOGNITION_STATUSES.IDLE,
        modelStatus: state.recognition?.modelStatus || SERVICE_STATUS.UNAVAILABLE,
        modelName: state.recognition?.modelInfo?.name || 'EfficientDet-Lite0 (float16)',
        inputType: state.recognition?.activeInputType || null,
        objectCount: Array.isArray(state.recognition?.objects) ? state.recognition.objects.length : 0,
        objects: Array.isArray(state.recognition?.objects) ? state.recognition.objects.slice(0, 10) : [],
        categories: Array.isArray(state.recognition?.categories) ? state.recognition.categories.slice(0, 10) : [],
        lastProcessingMs: state.recognition?.lastProcessingMs || 0,
        historyCount: Array.isArray(state.recognition?.history) ? state.recognition.history.length : 0,
        error: state.recognition?.error || null,
        updatedAt: state.recognition?.lastTimestamp || nowIso,
      },
      analysis: {
        totalTasks: state.intelligence?.analysis?.totalTasks || 0,
        completedTasks: state.intelligence?.analysis?.completedTasks || 0,
        failedTasks: state.intelligence?.analysis?.failedTasks || 0,
        latestTimestamp: state.intelligence?.analysis?.latestTimestamp || null,
        latestType: state.intelligence?.analysis?.latestResult?.analysisType || null,
        latestSummary: state.intelligence?.analysis?.latestResult?.summary || 'No analysis executed in this session yet.',
        latestMethod: state.intelligence?.analysis?.latestResult?.processingMethod || null,
        historyCount: Array.isArray(state.intelligence?.analysis?.history)
          ? state.intelligence.analysis.history.length
          : 0,
        updatedAt: state.intelligence?.analysis?.latestTimestamp || nowIso,
      },
      performance: {
        profileId: state.performance?.profileId || 'balanced',
        localEngineStatus: state.intelligence?.localEngineStatus || SERVICE_STATUS.UNAVAILABLE,
        pipelineStatus: state.intelligence?.pipelineStatus || 'IDLE',
        providersAvailable: state.intelligence?.providerCounts?.available || 0,
        providersRegistered: state.intelligence?.providerCounts?.registered || 0,
        fallbackCount: state.intelligence?.fallbackCount || 0,
        latencyCount: this._latencyHistory.length,
        averageLatencyMs: this._computeAverageLatencyMs(),
        lastLatencyMs: this._latencyHistory.length
          ? this._latencyHistory[this._latencyHistory.length - 1].durationMs
          : null,
        latencyHistory: this._latencyHistory.slice(),
        updatedAt: nowIso,
      },
      modules: this._buildModulesTable(state),
      summary: this._buildOperationalSummary(state, modSummary),
    };

    const currentRealtime = this.stateManager.getSlice('realtime');
    this.stateManager.updateSlice('realtime', {
      initialized: true,
      paused: this._paused,
      updateIntervalMs: this._updateIntervalMs,
      eventsProcessed: this._eventsProcessed,
      duplicatesSkipped: this._duplicatesSkipped,
      lastUpdatedAt: nowIso,
      categories,
      latencyHistory: this._latencyHistory.slice(),
      // Keep nested slices intact
      hud: currentRealtime.hud,
      widgets: currentRealtime.widgets,
      notifications: currentRealtime.notifications,
      timeline: currentRealtime.timeline,
    });

    const snapshot = this.getSnapshot();
    this._scheduleBroadcast(reason, normalizedEvent, immediate);
    return snapshot;
  }

  /**
   * Return the latest normalized real-time intelligence snapshot.
   */
  getSnapshot() {
    const rt = this.stateManager.getSlice('realtime');
    return {
      initialized: rt.initialized,
      paused: rt.paused,
      updateIntervalMs: rt.updateIntervalMs,
      eventsProcessed: rt.eventsProcessed,
      duplicatesSkipped: rt.duplicatesSkipped,
      lastUpdatedAt: rt.lastUpdatedAt,
      categories: rt.categories,
      latencyHistory: rt.latencyHistory,
    };
  }

  /**
   * Clean up all EventManager subscriptions, subscriber references, and pending timers.
   */
  destroy() {
    for (const unsub of this._eventUnsubs) {
      unsub();
    }
    this._eventUnsubs = [];
    this._subscribers.clear();
    if (this._pendingTimer !== null) {
      clearTimeout(this._pendingTimer);
      this._pendingTimer = null;
    }
    this._initialized = false;
  }

  _attachEventListeners() {
    for (const src of SUBSCRIBED_SOURCES) {
      const unsub = this.eventManager.on(src.event, (payload) => {
        this.ingestEvent(src.event, payload, src.source, src.category);
      });
      this._eventUnsubs.push(unsub);
    }
  }

  _recordModuleActivity(normalized) {
    this._moduleActivity.set(normalized.sourceModule, {
      module: normalized.sourceModule,
      status: normalized.category === 'Error' ? SERVICE_STATUS.ERROR : SERVICE_STATUS.READY,
      lastEvent: normalized.eventName,
      updatedAt: normalized.timestamp,
    });
  }

  _recordGenuineLatency(normalized) {
    const m = normalized.metadata || {};
    let durationMs = null;
    let label = normalized.eventName;

    if (normalized.eventName === SYSTEM_EVENTS.RECOGNITION_COMPLETED && typeof m.processingDurationMs === 'number') {
      durationMs = m.processingDurationMs;
      label = `Vision (${m.inputType || 'frame'})`;
    } else if (normalized.eventName === SYSTEM_EVENTS.ANALYSIS_COMPLETED && typeof m.durationMs === 'number') {
      durationMs = m.durationMs;
      label = `Analysis (${m.analysisType || 'local'})`;
    } else if (
      normalized.eventName === SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_COMPLETED &&
      typeof m.durationMs === 'number'
    ) {
      durationMs = m.durationMs;
      label = `Pipeline (${m.taskType || 'task'})`;
    } else if (
      normalized.eventName === SYSTEM_EVENTS.ENVIRONMENT_ANALYSIS_COMPLETED &&
      typeof m.durationMs === 'number'
    ) {
      durationMs = m.durationMs;
      label = `Environment (${m.observationId || 'obs'})`;
    }

    if (durationMs !== null && Number.isFinite(durationMs) && durationMs >= 0) {
      this._latencyHistory.push({
        source: normalized.sourceModule,
        label: sanitizeText(label, 48),
        durationMs: Number(durationMs.toFixed(1)),
        timestamp: normalized.timestamp,
      });
      if (this._latencyHistory.length > MAX_LATENCY_POINTS) {
        this._latencyHistory.shift();
      }
    }
  }

  _computeAverageLatencyMs() {
    if (this._latencyHistory.length === 0) return null;
    const sum = this._latencyHistory.reduce((acc, item) => acc + item.durationMs, 0);
    return Number((sum / this._latencyHistory.length).toFixed(1));
  }

  _buildModulesTable(state) {
    const baseModules = [
      {
        module: 'Core System',
        status: state.system.online ? state.system.statusLabel : SERVICE_STATUS.OFFLINE,
        lastEvent: this._moduleActivity.get('CoreSystem')?.lastEvent || 'app:ready',
        updatedAt: this._moduleActivity.get('CoreSystem')?.updatedAt || '—',
      },
      {
        module: 'Camera System',
        status: state.camera.displayStatus || SERVICE_STATUS.NOT_CONNECTED,
        lastEvent: this._moduleActivity.get('Camera')?.lastEvent || 'standby',
        updatedAt: this._moduleActivity.get('Camera')?.updatedAt || '—',
      },
      {
        module: 'Visual Recognition',
        status: state.recognition?.status || RECOGNITION_STATUSES.IDLE,
        lastEvent: this._moduleActivity.get('VisualRecognition')?.lastEvent || 'idle',
        updatedAt: this._moduleActivity.get('VisualRecognition')?.updatedAt || '—',
      },
      {
        module: 'Data Analysis',
        status:
          (state.intelligence?.analysis?.completedTasks || 0) > 0
            ? `${state.intelligence.analysis.completedTasks} COMPLETED`
            : SERVICE_STATUS.READY,
        lastEvent: this._moduleActivity.get('DataAnalysis')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('DataAnalysis')?.updatedAt || '—',
      },
      {
        module: 'Local Intelligence',
        status: state.intelligence?.localEngineStatus || SERVICE_STATUS.INITIALIZING,
        lastEvent: this._moduleActivity.get('Pipeline')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('Pipeline')?.updatedAt || '—',
      },
      {
        module: 'Environmental Awareness',
        status: state.environment?.status || 'Scanner Offline',
        lastEvent: this._moduleActivity.get('Environment')?.lastEvent || 'standby',
        updatedAt: this._moduleActivity.get('Environment')?.updatedAt || '—',
      },
      {
        module: 'Tactical Integration',
        status: state.tactical?.status || 'READY',
        lastEvent: this._moduleActivity.get('TacticalFusion')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('TacticalFusion')?.updatedAt || '—',
      },
      {
        module: 'Visual Perception',
        status: state.perception?.status || 'IDLE',
        lastEvent: this._moduleActivity.get('VisualPerception')?.lastEvent || 'idle',
        updatedAt: this._moduleActivity.get('VisualPerception')?.updatedAt || '—',
      },
      {
        module: 'Digital Overlay',
        status: state.overlay?.status || 'READY',
        lastEvent: this._moduleActivity.get('DigitalOverlay')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('DigitalOverlay')?.updatedAt || '—',
      },
      {
        module: 'Visual Tracking',
        status: state.tracking?.status || 'READY',
        lastEvent: this._moduleActivity.get('VisualTracking')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('VisualTracking')?.updatedAt || '—',
      },
      {
        module: 'Target Selection',
        status: state.selection?.visualState || 'Unselected',
        lastEvent: this._moduleActivity.get('VisualSelection')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('VisualSelection')?.updatedAt || '—',
      },
      {
        module: 'AR Interface',
        status: state.ar?.status || 'STANDBY',
        lastEvent: this._moduleActivity.get('ARInterface')?.lastEvent || 'standby',
        updatedAt: this._moduleActivity.get('ARInterface')?.updatedAt || '—',
      },
      {
        module: 'Vision Hub & Feedback',
        status: state.vision?.session?.status || 'STANDBY',
        lastEvent: this._moduleActivity.get('VisionSession')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('VisionSession')?.updatedAt || '—',
      },
      {
        module: 'Agent Communication',
        status: state.communication?.active
          ? `${state.communication.stats?.onlineAgents || 0}/${state.communication.stats?.totalAgents || 0} ONLINE`
          : 'SHUT DOWN',
        lastEvent: this._moduleActivity.get('AgentComm')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('AgentComm')?.updatedAt || '—',
      },
      {
        module: 'Remote Communication',
        status: `${state.remote?.stats?.connectedDevices || 0}/${state.remote?.stats?.registeredDevices || 0} CONNECTED`,
        lastEvent: this._moduleActivity.get('RemoteComm')?.lastEvent || 'standby',
        updatedAt: this._moduleActivity.get('RemoteComm')?.updatedAt || '—',
      },
      {
        module: 'Information Sharing',
        status: `${state.sharing?.stats?.availablePackages || 0} PKG · SYNC ${state.sharing?.sync?.status || 'Idle'}`,
        lastEvent: this._moduleActivity.get('InfoSharing')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('InfoSharing')?.updatedAt || '—',
      },
      {
        module: 'Mission Updates',
        status: `${state.missions?.stats?.active || 0} ACTIVE / ${state.missions?.stats?.total || 0} TOTAL`,
        lastEvent: this._moduleActivity.get('MissionUpdates')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('MissionUpdates')?.updatedAt || '—',
      },
      {
        module: 'Objective Tracker',
        status: `${state.objectives?.stats?.completed || 0}/${state.objectives?.stats?.total || 0} DONE · ${state.objectives?.stats?.overallCompletionPct || 0}%`,
        lastEvent: this._moduleActivity.get('ObjectiveTracker')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('ObjectiveTracker')?.updatedAt || '—',
      },
      {
        module: 'Tactical Info & Decisions',
        status: `${state.tacticalInfo?.stats?.totalInfo || 0} INFO · ${state.tacticalInfo?.stats?.totalResources || 0} RES · ${state.tacticalInfo?.stats?.totalDecisions || 0} DEC`,
        lastEvent: this._moduleActivity.get('TacticalInfo')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('TacticalInfo')?.updatedAt || '—',
      },
      {
        module: 'Mission Awareness',
        status: `${state.awareness?.assessments?.length || 0} ASSM · ${state.awareness?.dashboard?.delayedMissions || 0} DELAYED`,
        lastEvent: this._moduleActivity.get('MissionAwareness')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('MissionAwareness')?.updatedAt || '—',
      },
      {
        module: 'Override Mode',
        status: `${state.override?.state || 'Normal Mode'} · ${state.override?.activeProfileId || 'normal'}`,
        lastEvent: this._moduleActivity.get('OverrideControl')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('OverrideControl')?.updatedAt || '—',
      },
      {
        module: 'ARCANIS Atlas',
        status: state.atlas?.disabledByOverride
          ? 'DISABLED (OVERRIDE)'
          : `${state.atlas?.stats?.savedLocations || 0} LOC · ${state.atlas?.stats?.totalMarkers || 0} MRK`,
        lastEvent: this._moduleActivity.get('ArcanisAtlas')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('ArcanisAtlas')?.updatedAt || '—',
      },
      {
        module: 'Notification Engine',
        status: `${state.notifications?.unreadCount || 0} UNREAD${state.notifications?.preferences?.dndEnabled ? ' · DND' : ''}`,
        lastEvent: this._moduleActivity.get('NotificationEngine')?.lastEvent || 'ready',
        updatedAt: this._moduleActivity.get('NotificationEngine')?.updatedAt || '—',
      },
      {
        module: 'Storage Layer',
        status: state.storage?.indexedDbReady ? 'INDEXEDDB READY' : state.system.storageMode,
        lastEvent: this._moduleActivity.get('Storage')?.lastEvent || 'initialized',
        updatedAt: this._moduleActivity.get('Storage')?.updatedAt || '—',
      },
    ];

    return baseModules;
  }

  _buildOperationalSummary(state, modSummary) {
    const parts = [];
    parts.push(
      `Core is ${state.system.online ? state.system.statusLabel : 'OFFLINE'} with ${modSummary.active} active modules.`
    );

    if (state.camera.status === CAMERA_STATES.ACTIVE) {
      parts.push(
        `Camera live (${state.camera.facingMode}, ${state.camera.resolution?.width || 0}×${state.camera.resolution?.height || 0}).`
      );
    } else {
      parts.push(`Camera is ${state.camera.displayStatus || SERVICE_STATUS.NOT_CONNECTED}.`);
    }

    const recogCount = state.recognition?.objects?.length || 0;
    if (recogCount > 0) {
      const topCats = (state.recognition.categories || [])
        .slice(0, 3)
        .map((c) => `${c.category} (${c.count})`)
        .join(', ');
      parts.push(`Visual Recognition detected ${recogCount} object(s)${topCats ? `: ${topCats}` : ''}.`);
    } else {
      parts.push(`Visual Recognition status: ${state.recognition?.status || RECOGNITION_STATUSES.IDLE}.`);
    }

    const analysisDone = state.intelligence?.analysis?.completedTasks || 0;
    parts.push(
      analysisDone > 0
        ? `Data Analysis completed ${analysisDone} local task(s).`
        : 'No Data Analysis tasks executed yet.'
    );

    return {
      headline: parts.join(' '),
      activeSources: this._moduleActivity.size,
      eventsProcessed: this._eventsProcessed,
      duplicatesSkipped: this._duplicatesSkipped,
    };
  }

  _scheduleBroadcast(reason, normalizedEvent, immediate) {
    if (this._paused && !immediate) {
      this._pendingDirty = true;
      return;
    }

    const now = Date.now();
    const elapsed = now - this._lastFlushAt;
    if (immediate || this._updateIntervalMs === 0 || elapsed >= this._updateIntervalMs) {
      this._flushNotification(reason, normalizedEvent);
      return;
    }

    this._pendingDirty = true;
    if (this._pendingTimer === null) {
      const waitMs = Math.max(16, this._updateIntervalMs - elapsed);
      this._pendingTimer = setTimeout(() => {
        this._pendingTimer = null;
        if (!this._paused) {
          this._flushNotification(reason, normalizedEvent);
        }
      }, waitMs);
    }
  }

  _flushNotification(reason, normalizedEvent = null) {
    this._pendingDirty = false;
    this._lastFlushAt = Date.now();
    const snapshot = this.getSnapshot();

    for (const listener of Array.from(this._subscribers)) {
      try {
        listener(snapshot);
      } catch (err) {
        console.error('[ARCANIS RealTimeDataEngine] Subscriber error:', err);
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.INTELLIGENCE_DASHBOARD_UPDATED, {
      reason,
      timestamp: snapshot.lastUpdatedAt,
    });
  }

  _loadPreferences() {
    if (!this.storageService) return;
    const saved = this.storageService.getLocal(STORAGE_KEYS.HUD_PREFS, null);
    if (!saved || typeof saved !== 'object') return;
    if (ALLOWED_INTERVALS_MS.includes(Number(saved.updateIntervalMs))) {
      this._updateIntervalMs = Number(saved.updateIntervalMs);
    }
    if (typeof saved.pauseNonEssentialUpdates === 'boolean') {
      this._paused = saved.pauseNonEssentialUpdates;
    }
  }

  _saveHudPatch(patch) {
    if (!this.storageService) return;
    try {
      const existing = this.storageService.getLocal(STORAGE_KEYS.HUD_PREFS, {}) || {};
      this.storageService.setLocal(STORAGE_KEYS.HUD_PREFS, {
        ...DEFAULT_HUD_PREFS,
        ...existing,
        ...patch,
      });
    } catch {
      // Graceful storage fallback
    }
  }
}
