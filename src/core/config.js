/**
 * ARCANIS — Central Configuration Manager (Phase 01 — Milestone 01 & 05)
 *
 * Manages validated user preferences persisted in LocalStorage via
 * LocalStorageManager (theme, camera selection, resolution profile,
 * dashboard layout, overlay preferences, and UI mode).
 */

import {
  DEFAULT_CONFIG,
  EVENTS,
  LOCAL_STORAGE_KEYS,
  RESOLUTION_PROFILES,
} from '../utils/constants.js';
import { sanitizeText } from '../utils/sanitize.js';

const VALID_THEMES = new Set(['arcane-dark', 'high-contrast']);
const VALID_LAYOUTS = new Set(['standard', 'compact']);
const VALID_UI_MODES = new Set(['auto', 'desktop', 'smartphone']);
const VALID_FACING = new Set(['user', 'environment']);
const VALID_PROFILES = new Set(Object.keys(RESOLUTION_PROFILES));

export function validateConfig(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const ov = src.overlayPreferences && typeof src.overlayPreferences === 'object' ? src.overlayPreferences : {};
  const intensity = Number(ov.intensity);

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
      showLabels: ov.showLabels !== false,
      showBoxes: ov.showBoxes !== false,
      showConfidence: ov.showConfidence !== false,
      showTrails: ov.showTrails !== false,
      intensity: Number.isFinite(intensity) ? Math.max(0.2, Math.min(1, Number(intensity.toFixed(2)))) : 0.85,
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
