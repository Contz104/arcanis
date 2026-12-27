/**
 * ARCANIS — Central Configuration Manager (Phase 01 — Milestone 01 & 05)
 *
 * Manages validated user preferences persisted in LocalStorage via
 * LocalStorageManager (theme, camera selection, resolution profile,
 * dashboard layout, overlay preferences, and UI mode).
 */

import {
  DEFAULT_CONFIG,
  DETECTION_CATEGORY_GROUPS,
  DETECTION_PROFILES,
  EVENTS,
  LOCAL_STORAGE_KEYS,
  OVERLAY_STYLES,
  RESOLUTION_PROFILES,
} from '../utils/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

const VALID_THEMES = new Set(['arcane-dark', 'high-contrast']);
const VALID_LAYOUTS = new Set(['standard', 'compact']);
const VALID_UI_MODES = new Set(['auto', 'desktop', 'smartphone']);
const VALID_FACING = new Set(['user', 'environment']);
const VALID_PROFILES = new Set(Object.keys(RESOLUTION_PROFILES));
const VALID_OVERLAY_STYLES = new Set(Object.keys(OVERLAY_STYLES));
const VALID_DET_PROFILES = new Set(Object.keys(DETECTION_PROFILES));
const VALID_CAT_FILTERS = new Set(DETECTION_CATEGORY_GROUPS.map((g) => g.id));
const VALID_TIME_RANGES = new Set(['all', '5m', '15m', '30m', '1h', 'session', 'custom']);

export function validateConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const ov = src.overlayPreferences && typeof src.overlayPreferences === 'object' ? src.overlayPreferences : {};
  const dp = src.detectionPreferences && typeof src.detectionPreferences === 'object' ? src.detectionPreferences : {};
  const fp = src.facePreferences && typeof src.facePreferences === 'object' ? src.facePreferences : {};
  const fpCues = fp.cues && typeof fp.cues === 'object' ? fp.cues : {};
  const tp = src.trackingPreferences && typeof src.trackingPreferences === 'object' ? src.trackingPreferences : {};
  const ap = src.analyticsPreferences && typeof src.analyticsPreferences === 'object' ? src.analyticsPreferences : {};
  const gp = src.geminiPreferences && typeof src.geminiPreferences === 'object' ? src.geminiPreferences : {};
  const intensity = Number(ov.intensity);
  const conf = Number(dp.confidenceThreshold);
  const maxDet = Number(dp.maxDetections);
  const interval = Number(dp.inferenceIntervalMs);
  const faceConf = Number(fp.confidenceThreshold);
  const maxFaces = Number(fp.maxFaces);
  const faceInterval = Number(fp.inferenceIntervalMs);
  const pointSize = Number(fp.pointSize);
  const predHorizon = Number(tp.predictionHorizonSec);
  const statThresh = Number(tp.stationaryThresholdNorm);
  const lostGrace = Number(tp.lostGraceMs);
  const expTimeout = Number(tp.expireTimeoutMs);
  const maxHist = Number(tp.maxHistoryLength);
  const iouThresh = Number(tp.iouThreshold);
  const maxProx = Number(tp.maxProximity);

  return {
    theme: VALID_THEMES.has(src.theme) ? src.theme : DEFAULT_CONFIG.theme,
    dashboardLayout: VALID_LAYOUTS.has(src.dashboardLayout) ? src.dashboardLayout : DEFAULT_CONFIG.dashboardLayout,
    uiMode: VALID_UI_MODES.has(src.uiMode) ? src.uiMode : DEFAULT_CONFIG.uiMode,
    selectedCameraId: typeof src.selectedCameraId === 'string' ? sanitizeText(src.selectedCameraId, 128) : '',
    preferredFacingMode: VALID_FACING.has(src.preferredFacingMode)
      ? src.preferredFacingMode
      : DEFAULT_CONFIG.preferredFacingMode,
    resolutionProfile: VALID_PROFILES.has(src.resolutionProfile)
      ? src.resolutionProfile
      : DEFAULT_CONFIG.resolutionProfile,
    mirrorFrontCamera: src.mirrorFrontCamera !== false,
    overlayPreferences: {
      style: VALID_OVERLAY_STYLES.has(ov.style) ? ov.style : DEFAULT_CONFIG.overlayPreferences.style,
      showLabels: ov.showLabels !== false,
      showBoxes: ov.showBoxes !== false,
      showConfidence: ov.showConfidence !== false,
      showMarkers: ov.showMarkers !== false,
      showTrails: ov.showTrails !== false,
      intensity: Number.isFinite(intensity) ? Math.max(0.2, Math.min(1, Number(intensity.toFixed(2)))) : 0.85,
    },
    detectionPreferences: {
      profileId: VALID_DET_PROFILES.has(dp.profileId) ? dp.profileId : DEFAULT_CONFIG.detectionPreferences.profileId,
      confidenceThreshold: Number.isFinite(conf) ? Math.max(0.15, Math.min(0.95, Number(conf.toFixed(2)))) : 0.35,
      maxDetections: Number.isFinite(maxDet) ? Math.max(1, Math.min(20, Math.round(maxDet))) : 8,
      inferenceIntervalMs: Number.isFinite(interval) ? Math.max(80, Math.min(2000, Math.round(interval))) : 250,
      categoryFilter: VALID_CAT_FILTERS.has(dp.categoryFilter) ? dp.categoryFilter : 'all',
    },
    facePreferences: {
      confidenceThreshold: Number.isFinite(faceConf) ? Math.max(0.2, Math.min(0.95, Number(faceConf.toFixed(2)))) : 0.5,
      maxFaces: Number.isFinite(maxFaces) ? Math.max(1, Math.min(4, Math.round(maxFaces))) : 4,
      inferenceIntervalMs: Number.isFinite(faceInterval) ? Math.max(80, Math.min(1500, Math.round(faceInterval))) : 180,
      showFaceBoxes: fp.showFaceBoxes !== false,
      showLandmarks: fp.showLandmarks !== false,
      showConnectors: fp.showConnectors !== false,
      showFaceOutline: fp.showFaceOutline !== false,
      showEyeMouthRegions: fp.showEyeMouthRegions !== false,
      showCueLabels: fp.showCueLabels !== false,
      pointSize: Number.isFinite(pointSize) ? Math.max(1, Math.min(4, Number(pointSize.toFixed(1)))) : 1.6,
      cues: {
        smile: fpCues.smile !== false,
        mouthState: fpCues.mouthState !== false,
        eyeState: fpCues.eyeState !== false,
        eyebrowRaised: fpCues.eyebrowRaised !== false,
        facialMovement: fpCues.facialMovement !== false,
      },
    },
    trackingPreferences: {
      enabled: tp.enabled !== false,
      movementEnabled: tp.movementEnabled !== false,
      predictionEnabled: tp.predictionEnabled !== false,
      showTrails: tp.showTrails !== false,
      showPredictions: tp.showPredictions !== false,
      showDirectionArrows: tp.showDirectionArrows !== false,
      showTrackBoxes: tp.showTrackBoxes !== false,
      predictionHorizonSec: Number.isFinite(predHorizon) ? Math.max(0.5, Math.min(3.0, Number(predHorizon.toFixed(1)))) : 1.2,
      stationaryThresholdNorm: Number.isFinite(statThresh) ? Math.max(0.004, Math.min(0.08, Number(statThresh.toFixed(3)))) : 0.012,
      lostGraceMs: Number.isFinite(lostGrace) ? Math.max(300, Math.min(5000, Math.round(lostGrace))) : 1200,
      expireTimeoutMs: Number.isFinite(expTimeout) ? Math.max(1000, Math.min(15000, Math.round(expTimeout))) : 3500,
      maxHistoryLength: Number.isFinite(maxHist) ? Math.max(6, Math.min(60, Math.round(maxHist))) : 28,
      iouThreshold: Number.isFinite(iouThresh) ? Math.max(0.05, Math.min(0.8, Number(iouThresh.toFixed(2)))) : 0.18,
      maxProximity: Number.isFinite(maxProx) ? Math.max(0.05, Math.min(0.5, Number(maxProx.toFixed(2)))) : 0.18,
    },
    analyticsPreferences: {
      timeRange: VALID_TIME_RANGES.has(ap.timeRange) ? ap.timeRange : 'all',
      autoRefreshCharts: ap.autoRefreshCharts !== false,
    },
    // Strictly NEVER store API keys in LocalStorage; only boolean toggle, optional proxy URL, and model name
    geminiPreferences: {
      enabled: Boolean(gp.enabled),
      proxyUrl: typeof gp.proxyUrl === 'string' && /^https?:\/\//i.test(gp.proxyUrl.trim()) ? sanitizeText(gp.proxyUrl.trim(), 200) : '',
      model: typeof gp.model === 'string' && gp.model.trim() ? sanitizeText(gp.model.trim(), 64) : 'gemini-2.5-flash',
    },
    notificationsEnabled: src.notificationsEnabled !== false,
  };
}

export class ConfigManager {
  /**
   * @param {{
   *   localStorageManager?: import('../storage/local-storage-manager.js').LocalStorageManager | null,
   *   stateStore?: import('./state-store.js').StateStore | null,
   *   eventBus?: import('./event-bus.js').EventBus | null,
   * }} [deps]
   */
  constructor({ localStorageManager = null, stateStore = null, eventBus = null } = {}) {
    this.localStorageManager = localStorageManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this._config = validateConfig(DEFAULT_CONFIG);
  }

  init() {
    if (this.localStorageManager) {
      const saved = this.localStorageManager.get(LOCAL_STORAGE_KEYS.CONFIG, null);
      if (saved) {
        this._config = validateConfig(saved);
      }
    }
    this._sync();
    return this.getAll();
  }

  getAll() {
    return {
      ...this._config,
      overlayPreferences: { ...this._config.overlayPreferences },
      detectionPreferences: { ...this._config.detectionPreferences },
      facePreferences: {
        ...this._config.facePreferences,
        cues: { ...this._config.facePreferences.cues },
      },
      trackingPreferences: { ...this._config.trackingPreferences },
      analyticsPreferences: { ...this._config.analyticsPreferences },
      geminiPreferences: { ...this._config.geminiPreferences },
    };
  }

  get(key) {
    return this._config[key];
  }

  update(patch = {}) {
    const merged = {
      ...this._config,
      ...patch,
      overlayPreferences: {
        ...this._config.overlayPreferences,
        ...(patch.overlayPreferences || {}),
      },
      detectionPreferences: {
        ...this._config.detectionPreferences,
        ...(patch.detectionPreferences || {}),
      },
      facePreferences: {
        ...this._config.facePreferences,
        ...(patch.facePreferences || {}),
        cues: {
          ...this._config.facePreferences.cues,
          ...(patch.facePreferences?.cues || {}),
        },
      },
      trackingPreferences: {
        ...this._config.trackingPreferences,
        ...(patch.trackingPreferences || {}),
      },
      analyticsPreferences: {
        ...this._config.analyticsPreferences,
        ...(patch.analyticsPreferences || {}),
      },
      geminiPreferences: {
        ...this._config.geminiPreferences,
        ...(patch.geminiPreferences || {}),
      },
    };
    this._config = validateConfig(merged);
    this._persist();
    this._sync();
    this.eventBus?.emit(EVENTS.CONFIG_UPDATED, this.getAll());
    return this.getAll();
  }

  reset() {
    this._config = validateConfig(DEFAULT_CONFIG);
    this._persist();
    this._sync();
    this.eventBus?.emit(EVENTS.CONFIG_UPDATED, this.getAll());
    return this.getAll();
  }

  _persist() {
    this.localStorageManager?.set(LOCAL_STORAGE_KEYS.CONFIG, this._config);
  }

  _sync() {
    this.stateStore?.updateSlice('config', this.getAll());
  }
}
