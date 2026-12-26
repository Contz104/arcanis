/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Settings & Storage Controls Manager (Phase 01 — Milestone 05)
 *
 * Manages five functional settings categories (General, Appearance, Camera,
 * Intelligence, Privacy), strict schema validation/corruption recovery,
 * Storage & Data controls (Export, Import, Clear Selected, Reset, Full Reset),
 * and the About ARCANIS readout.
 */

import {
  APP_CONFIG,
  APP_MODES,
  CAMERA_FACING_MODES,
  CAMERA_RESOLUTION_PROFILES,
  CAMERA_STATES,
  DEFAULT_SETTINGS,
  PERFORMANCE_PROFILES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { getPerformanceProfile } from '../utils/performance.js';

export const MODULE_META = Object.freeze({
  name: 'SettingsManager',
  milestone: 'Phase 01 — Milestone 05',
  implemented: true,
});

const ALLOWED = Object.freeze({
  languages: ['en', 'ms'],
  defaultPages: [
    APP_MODES.DASHBOARD,
    APP_MODES.INTELLIGENCE,
    APP_MODES.VISION,
    APP_MODES.COMMUNICATION,
    APP_MODES.MISSIONS,
    APP_MODES.OVERRIDE,
    APP_MODES.ATLAS,
    APP_MODES.SETTINGS,
  ],
  startupBehaviors: ['default-page', 'resume-last'],
  densities: ['comfortable', 'compact'],
  darkThemes: ['arcane-dark', 'obsidian-contrast'],
  goldIntensities: ['subtle', 'standard', 'vivid'],
  facings: [CAMERA_FACING_MODES.USER, CAMERA_FACING_MODES.ENVIRONMENT],
  resolutions: Object.values(CAMERA_RESOLUTION_PROFILES).map((p) => p.id),
  processingModes: ['local-only', 'local-first'],
  providerIds: ['local-engine', 'mediapipe-local', 'gemini-free-tier'],
  retentionLimits: [25, 50, 100],
  performanceProfiles: Object.values(PERFORMANCE_PROFILES).map((p) => p.id),
});

function pickAllowed(value, list, fallback) {
  return list.includes(value) ? value : fallback;
}

function pickBoolean(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

/**
 * Validate and sanitize any raw/untrusted/legacy settings object into a safe
 * v1 ARCANIS settings structure without overwriting valid fields.
 * @param {unknown} raw
 */
export function validateSettings(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const g = src.general && typeof src.general === 'object' ? src.general : {};
  const a = src.appearance && typeof src.appearance === 'object' ? src.appearance : {};
  const c = src.camera && typeof src.camera === 'object' ? src.camera : {};
  const i = src.intelligence && typeof src.intelligence === 'object' ? src.intelligence : {};
  const p = src.privacy && typeof src.privacy === 'object' ? src.privacy : {};

  // Backward compatibility with Milestone 02 flat settings ({ profileId, reducedMotion })
  const rawProfile = src.performanceProfileId || src.profileId;
  const rawReducedMotion =
    typeof a.reducedMotion === 'boolean' ? a.reducedMotion : src.reducedMotion;

  return {
    schemaVersion: STORAGE_KEYS.SETTINGS_SCHEMA_VERSION,
    general: {
      language: pickAllowed(g.language, ALLOWED.languages, DEFAULT_SETTINGS.general.language),
      defaultPage: pickAllowed(g.defaultPage, ALLOWED.defaultPages, DEFAULT_SETTINGS.general.defaultPage),
      startupBehavior: pickAllowed(g.startupBehavior, ALLOWED.startupBehaviors, DEFAULT_SETTINGS.general.startupBehavior),
      density: pickAllowed(g.density, ALLOWED.densities, DEFAULT_SETTINGS.general.density),
    },
    appearance: {
      darkTheme: pickAllowed(a.darkTheme, ALLOWED.darkThemes, DEFAULT_SETTINGS.appearance.darkTheme),
      goldIntensity: pickAllowed(a.goldIntensity, ALLOWED.goldIntensities, DEFAULT_SETTINGS.appearance.goldIntensity),
      purpleAccent: pickBoolean(a.purpleAccent, DEFAULT_SETTINGS.appearance.purpleAccent),
      cyanAccent: pickBoolean(a.cyanAccent, DEFAULT_SETTINGS.appearance.cyanAccent),
      hudAnimations: pickBoolean(a.hudAnimations, DEFAULT_SETTINGS.appearance.hudAnimations),
      reducedMotion: pickBoolean(rawReducedMotion, DEFAULT_SETTINGS.appearance.reducedMotion),
    },
    camera: {
      preferredFacing: pickAllowed(c.preferredFacing, ALLOWED.facings, DEFAULT_SETTINGS.camera.preferredFacing),
      preferredResolution: pickAllowed(c.preferredResolution, ALLOWED.resolutions, DEFAULT_SETTINGS.camera.preferredResolution),
      mirrorFrontPreview: pickBoolean(c.mirrorFrontPreview, DEFAULT_SETTINGS.camera.mirrorFrontPreview),
      showCameraHud: pickBoolean(c.showCameraHud, DEFAULT_SETTINGS.camera.showCameraHud),
    },
    intelligence: {
      processingMode: pickAllowed(i.processingMode, ALLOWED.processingModes, DEFAULT_SETTINGS.intelligence.processingMode),
      preferredProviderId: pickAllowed(i.preferredProviderId, ALLOWED.providerIds, DEFAULT_SETTINGS.intelligence.preferredProviderId),
      localProcessingEnabled: pickBoolean(i.localProcessingEnabled, DEFAULT_SETTINGS.intelligence.localProcessingEnabled),
      externalConsent: pickBoolean(i.externalConsent, DEFAULT_SETTINGS.intelligence.externalConsent),
    },
    privacy: {
      recordActivityHistory: pickBoolean(p.recordActivityHistory, DEFAULT_SETTINGS.privacy.recordActivityHistory),
      retentionLimit: pickAllowed(Number(p.retentionLimit), ALLOWED.retentionLimits, DEFAULT_SETTINGS.privacy.retentionLimit),
      diagnosticLogging: pickBoolean(p.diagnosticLogging, DEFAULT_SETTINGS.privacy.diagnosticLogging),
    },
    performanceProfileId: pickAllowed(rawProfile, ALLOWED.performanceProfiles, DEFAULT_SETTINGS.performanceProfileId),
  };
}

function formatBytesEstimate(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes < 0) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export class SettingsManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService: import('../services/storage-service.js').StorageService,
   *   providerManager?: import('../services/ai-provider-service.js').AIProviderManager | null,
   *   onRefreshDiagnostics?: () => Promise<void>,
   *   onOpenDiagnostics?: () => void,
   *   onConfirmAction?: (config: { title: string, message: string, confirmLabel: string, onConfirm: () => Promise<void> | void }) => void,
   *   onFullResetComplete?: () => void,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    storageService,
    providerManager = null,
    onRefreshDiagnostics = null,
    onOpenDiagnostics = null,
    onConfirmAction = null,
    onFullResetComplete = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.providerManager = providerManager;
    this.onRefreshDiagnostics = onRefreshDiagnostics;
    this.onOpenDiagnostics = onOpenDiagnostics;
    this.onConfirmAction = onConfirmAction;
    this.onFullResetComplete = onFullResetComplete;

    this.elements = {};
  }

  /**
   * Load and validate persisted settings from StorageService.
   * Recovers cleanly with safe defaults if stored JSON is corrupted.
   * Never activates the camera automatically.
   */
  loadPersistedSettings() {
    const { value, corrupted, found } = this.storageService.getLocalWithMeta(STORAGE_KEYS.SETTINGS, null);
    const validated = validateSettings(value);

    this._applySettingsToState(validated);

    // If corrupted, rewrite safe defaults cleanly; never overwrite valid settings unnecessarily
    if (corrupted) {
      this.storageService.setLocal(STORAGE_KEYS.SETTINGS, validated);
      this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
        message: 'Recovered corrupted local settings using safe defaults.',
        variant: 'warn',
      });
    } else if (!found) {
      this.storageService.setLocal(STORAGE_KEYS.SETTINGS, validated);
    }

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_INITIALIZED, {
      recoveredFromCorruption: corrupted,
      schemaVersion: validated.schemaVersion,
    });

    return validated;
  }

  /**
   * Determine startup navigation page based on General settings.
   */
  getStartupPage() {
    const general = this.stateManager.getSlice('settings').general;
    if (general.startupBehavior === 'resume-last') {
      const lastPage = this.storageService.getLocal(STORAGE_KEYS.LAST_PAGE, null);
      if (ALLOWED.defaultPages.includes(lastPage)) {
        return lastPage;
      }
    }
    return general.defaultPage || APP_MODES.DASHBOARD;
  }

  /**
   * Record the last visited valid page for optional resume-last startup behavior.
   * @param {string} modeId
   */
  recordLastVisitedPage(modeId) {
    if (ALLOWED.defaultPages.includes(modeId)) {
      this.storageService.setLocal(STORAGE_KEYS.LAST_PAGE, modeId);
    }
  }

  /**
   * Return a clean serializable settings snapshot matching schemaVersion 1.
   */
  getSerializableSettings() {
    const s = this.stateManager.getSlice('settings');
    const perf = this.stateManager.getSlice('performance');
    return validateSettings({
      schemaVersion: s.schemaVersion,
      general: s.general,
      appearance: s.appearance,
      camera: s.camera,
      intelligence: s.intelligence,
      privacy: s.privacy,
      performanceProfileId: perf.profileId,
    });
  }

  /**
   * Update one setting inside a category, persist immediately, apply side effects, and emit settings:updated.
   * @param {'general' | 'appearance' | 'camera' | 'intelligence' | 'privacy'} category
   * @param {string} key
   * @param {unknown} value
   * @param {string} summary
   */
  async updateSetting(category, key, value, summary) {
    const current = this.getSerializableSettings();
    const candidate = {
      ...current,
      [category]: {
        ...current[category],
        [key]: value,
      },
    };

    const validated = validateSettings(candidate);
    this._applySettingsToState(validated);
    this.storageService.setLocal(STORAGE_KEYS.SETTINGS, validated);

    // Apply live side-effects where appropriate (never auto-activating camera!)
    if (category === 'intelligence' && key === 'localProcessingEnabled' && this.providerManager) {
      await this.providerManager.setProviderEnabled('local-engine', validated.intelligence.localProcessingEnabled);
      if (typeof this.onRefreshDiagnostics === 'function') {
        await this.onRefreshDiagnostics();
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_UPDATED, {
      category,
      key,
      value: validated[category][key],
      summary: summary || `${category}.${key} updated`,
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: summary || `Updated ${category} preference.`,
      variant: 'cyan',
    });
  }

  setPerformanceProfile(profileId) {
    const profile = getPerformanceProfile(profileId);
    this.stateManager.updateSlice('performance', { profileId: profile.id });
    this.storageService.setLocal(STORAGE_KEYS.SETTINGS, this.getSerializableSettings());

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_UPDATED, {
      category: 'general',
      key: 'performanceProfile',
      value: profile.id,
      summary: `Performance profile set to ${profile.label}`,
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: `Performance profile updated: ${profile.label}`,
      variant: 'cyan',
    });
  }

  /**
   * Backward-compatible helper from Milestone 02.
   * @param {boolean} enabled
   */
  setReducedMotion(enabled) {
    void this.updateSetting(
      'appearance',
      'reducedMotion',
      Boolean(enabled),
      `Reduced motion ${enabled ? 'enabled' : 'disabled'}`
    );
  }

  /**
   * Restore all settings back to validated ARCANIS defaults.
   */
  async resetToDefaults() {
    const defaults = validateSettings(DEFAULT_SETTINGS);
    this._applySettingsToState(defaults);
    this.storageService.setLocal(STORAGE_KEYS.SETTINGS, defaults);

    if (this.providerManager) {
      await this.providerManager.setProviderEnabled('local-engine', true);
      if (typeof this.onRefreshDiagnostics === 'function') {
        await this.onRefreshDiagnostics();
      }
    }

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_RESET, {
      schemaVersion: defaults.schemaVersion,
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: 'Application settings restored to ARCANIS defaults.',
      variant: 'warn',
    });
  }

  /**
   * Bind all 7 Settings page sections to live DOM controls.
   */
  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // General
      langSelect: document.getElementById('setting-language'),
      defaultPageSelect: document.getElementById('setting-default-page'),
      startupSelect: document.getElementById('setting-startup'),
      densitySelect: document.getElementById('setting-density'),
      profileButtons: Array.from(document.querySelectorAll('.profile-option[data-profile-id]')),
      profileDesc: document.getElementById('settings-profile-desc'),

      // Appearance
      themeSelect: document.getElementById('setting-dark-theme'),
      goldSelect: document.getElementById('setting-gold-intensity'),
      purpleToggle: document.getElementById('btn-toggle-purple'),
      cyanToggle: document.getElementById('btn-toggle-cyan'),
      hudAnimToggle: document.getElementById('btn-toggle-hud-anim'),
      motionToggle: document.getElementById('btn-toggle-motion'),

      // Camera
      camFacingSelect: document.getElementById('setting-cam-facing'),
      camResSelect: document.getElementById('setting-cam-resolution'),
      camMirrorToggle: document.getElementById('btn-toggle-cam-mirror'),
      camHudToggle: document.getElementById('btn-toggle-cam-hud'),

      // Intelligence
      intelModeSelect: document.getElementById('setting-intel-mode'),
      intelProviderSelect: document.getElementById('setting-intel-provider'),
      intelLocalToggle: document.getElementById('btn-toggle-intel-local'),
      intelExternalToggle: document.getElementById('btn-toggle-intel-external'),

      // Privacy
      privActivityToggle: document.getElementById('btn-toggle-priv-activity'),
      privRetentionSelect: document.getElementById('setting-priv-retention'),
      privDiagToggle: document.getElementById('btn-toggle-priv-diag'),

      // Storage & Data Diagnostics
      storageLocalStatus: document.getElementById('storage-local-status'),
      storageIdbStatus: document.getElementById('storage-idb-status'),
      storageDbVersion: document.getElementById('storage-db-version'),
      storageActivityCount: document.getElementById('storage-count-activity'),
      storageVisionCount: document.getElementById('storage-count-vision'),
      storageIntelCount: document.getElementById('storage-count-intel'),
      storageQuota: document.getElementById('storage-quota-estimate'),
      storageLastOp: document.getElementById('storage-last-op'),

      exportBtn: document.getElementById('btn-storage-export'),
      importBtn: document.getElementById('btn-storage-import'),
      importInput: document.getElementById('input-storage-import'),
      clearStoreSelect: document.getElementById('select-clear-store'),
      clearStoreBtn: document.getElementById('btn-storage-clear-store'),
      resetSettingsBtn: document.getElementById('btn-settings-reset'),
      fullResetBtn: document.getElementById('btn-storage-full-reset'),
      diagBtn: document.getElementById('btn-settings-diagnostics'),

      // About ARCANIS
      aboutVersion: document.getElementById('about-app-version'),
      aboutPlatform: document.getElementById('about-platform-info'),
      aboutSystemStatus: document.getElementById('about-system-status'),
    };

    this._bindGeneral();
    this._bindAppearance();
    this._bindCamera();
    this._bindIntelligence();
    this._bindPrivacy();
    this._bindStorageActions();

    this.render(this.stateManager.getState());
  }

  /**
   * Synchronize all 7 Settings sections and root appearance attributes with state.
   * @param {object} state
   */
  render(state) {
    const s = state.settings;
    const perf = getPerformanceProfile(state.performance.profileId);

    // Apply live DOM theme/accessibility/camera HUD attributes
    if (typeof document !== 'undefined') {
      document.documentElement.lang = s.general.language || 'en';
      const root = document.getElementById('arcanis-app');
      if (root) {
        root.dataset.density = s.general.density;
        root.dataset.theme = s.appearance.darkTheme;
        root.dataset.goldIntensity = s.appearance.goldIntensity;
        root.dataset.purpleAccent = String(Boolean(s.appearance.purpleAccent));
        root.dataset.cyanAccent = String(Boolean(s.appearance.cyanAccent));
        root.dataset.hudAnimations = String(Boolean(s.appearance.hudAnimations));
        root.dataset.reducedMotion = String(Boolean(s.appearance.reducedMotion));
      }

      const camFrame = document.getElementById('camera-hud-frame');
      if (camFrame) {
        camFrame.dataset.hudVisible = String(Boolean(s.camera.showCameraHud));
      }
    }

    if (!this.elements.langSelect) return;

    // General
    this.elements.langSelect.value = s.general.language;
    if (this.elements.defaultPageSelect) this.elements.defaultPageSelect.value = s.general.defaultPage;
    if (this.elements.startupSelect) this.elements.startupSelect.value = s.general.startupBehavior;
    if (this.elements.densitySelect) this.elements.densitySelect.value = s.general.density;

    for (const btn of this.elements.profileButtons) {
      const selected = btn.dataset.profileId === perf.id;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }
    if (this.elements.profileDesc) {
      this.elements.profileDesc.textContent = perf.description;
    }

    // Appearance
    if (this.elements.themeSelect) this.elements.themeSelect.value = s.appearance.darkTheme;
    if (this.elements.goldSelect) this.elements.goldSelect.value = s.appearance.goldIntensity;
    this._renderToggle(this.elements.purpleToggle, s.appearance.purpleAccent);
    this._renderToggle(this.elements.cyanToggle, s.appearance.cyanAccent);
    this._renderToggle(this.elements.hudAnimToggle, s.appearance.hudAnimations);
    this._renderToggle(this.elements.motionToggle, s.appearance.reducedMotion);

    // Camera
    if (this.elements.camFacingSelect) this.elements.camFacingSelect.value = s.camera.preferredFacing;
    if (this.elements.camResSelect) this.elements.camResSelect.value = s.camera.preferredResolution;
    this._renderToggle(this.elements.camMirrorToggle, s.camera.mirrorFrontPreview);
    this._renderToggle(this.elements.camHudToggle, s.camera.showCameraHud);

    // Intelligence
    if (this.elements.intelModeSelect) this.elements.intelModeSelect.value = s.intelligence.processingMode;
    if (this.elements.intelProviderSelect) this.elements.intelProviderSelect.value = s.intelligence.preferredProviderId;
    this._renderToggle(this.elements.intelLocalToggle, s.intelligence.localProcessingEnabled);
    this._renderToggle(this.elements.intelExternalToggle, s.intelligence.externalConsent);

    // Privacy
    this._renderToggle(this.elements.privActivityToggle, s.privacy.recordActivityHistory);
    if (this.elements.privRetentionSelect) {
      this.elements.privRetentionSelect.value = String(s.privacy.retentionLimit);
    }
    this._renderToggle(this.elements.privDiagToggle, s.privacy.diagnosticLogging);

    // Storage & Data diagnostics
    const st = state.storage;
    if (st) {
      this._setDiag(
        this.elements.storageLocalStatus,
        st.localStorageAvailable ? 'AVAILABLE' : 'MEMORY FALLBACK',
        st.localStorageAvailable ? 'ready' : 'warn'
      );
      this._setDiag(
        this.elements.storageIdbStatus,
        st.indexedDbReady ? 'AVAILABLE' : st.indexedDbAvailable ? 'FALLBACK' : 'UNAVAILABLE',
        st.indexedDbReady ? 'ready' : 'warn'
      );
      this._setDiag(this.elements.storageDbVersion, `v${st.databaseVersion}`, 'cyan');
      this._setDiag(this.elements.storageActivityCount, String(st.counts?.app_activity ?? 0), 'cyan');
      this._setDiag(this.elements.storageVisionCount, String(st.counts?.vision_sessions ?? 0), 'muted');
      this._setDiag(this.elements.storageIntelCount, String(st.counts?.intelligence_history ?? 0), 'cyan');

      if (this.elements.storageQuota) {
        if (st.quotaEstimate && st.quotaEstimate.usageBytes !== null) {
          const used = formatBytesEstimate(st.quotaEstimate.usageBytes);
          const quota = formatBytesEstimate(st.quotaEstimate.quotaBytes);
          this._setDiag(this.elements.storageQuota, `~${used} / ~${quota} (Est.)`, 'warn');
        } else {
          this._setDiag(this.elements.storageQuota, 'Estimate unavailable', 'muted');
        }
      }

      if (this.elements.storageLastOp) {
        this.elements.storageLastOp.textContent = st.lastOperation || '—';
      }
    }

    // About ARCANIS
    if (this.elements.aboutVersion) {
      this.elements.aboutVersion.textContent = `v${APP_CONFIG.VERSION} (${APP_CONFIG.MILESTONE})`;
    }
    if (this.elements.aboutPlatform) {
      const mobileHint = typeof window !== 'undefined' && window.innerWidth < 768 ? 'Mobile Viewport' : 'Desktop Viewport';
      const swHint = state.serviceWorker.supported ? `PWA Worker: ${state.serviceWorker.status}` : 'Standard Browser';
      this.elements.aboutPlatform.textContent = `${mobileHint} · ${swHint}`;
    }
    if (this.elements.aboutSystemStatus) {
      const label = state.system.online ? state.system.statusLabel : 'OFFLINE';
      this._setDiag(this.elements.aboutSystemStatus, label, label === 'READY' ? 'ready' : 'warn');
    }
  }

  _applySettingsToState(validated) {
    this.stateManager.updateSlice('settings', {
      schemaVersion: validated.schemaVersion,
      general: { ...validated.general },
      appearance: { ...validated.appearance },
      camera: { ...validated.camera },
      intelligence: { ...validated.intelligence },
      privacy: { ...validated.privacy },
      reducedMotion: validated.appearance.reducedMotion,
      compactHud: validated.general.density === 'compact',
    });

    this.stateManager.updateSlice('performance', {
      profileId: validated.performanceProfileId,
    });

    // Apply Camera preferences safely WITHOUT ever starting the camera
    const camState = this.stateManager.getSlice('camera');
    if (camState.status !== CAMERA_STATES.ACTIVE && camState.status !== CAMERA_STATES.REQUESTING) {
      this.stateManager.updateSlice('camera', {
        facingMode: validated.camera.preferredFacing,
        resolutionProfileId: validated.camera.preferredResolution,
        isMirrored:
          validated.camera.preferredFacing === CAMERA_FACING_MODES.USER &&
          validated.camera.mirrorFrontPreview,
      });
    } else if (camState.facingMode === CAMERA_FACING_MODES.USER) {
      this.stateManager.updateSlice('camera', {
        isMirrored: validated.camera.mirrorFrontPreview,
      });
    }
  }

  _bindGeneral() {
    this.elements.langSelect?.addEventListener('change', (e) => {
      void this.updateSetting('general', 'language', e.target.value, `Language set to ${e.target.value.toUpperCase()}`);
    });
    this.elements.defaultPageSelect?.addEventListener('change', (e) => {
      void this.updateSetting('general', 'defaultPage', e.target.value, `Default page set to ${e.target.value}`);
    });
    this.elements.startupSelect?.addEventListener('change', (e) => {
      void this.updateSetting('general', 'startupBehavior', e.target.value, `Startup mode set to ${e.target.value}`);
    });
    this.elements.densitySelect?.addEventListener('change', (e) => {
      void this.updateSetting('general', 'density', e.target.value, `Interface density set to ${e.target.value}`);
    });
    for (const btn of this.elements.profileButtons) {
      btn.addEventListener('click', () => {
        if (btn.dataset.profileId) this.setPerformanceProfile(btn.dataset.profileId);
      });
    }
  }

  _bindAppearance() {
    this.elements.themeSelect?.addEventListener('change', (e) => {
      void this.updateSetting('appearance', 'darkTheme', e.target.value, `Theme set to ${e.target.value}`);
    });
    this.elements.goldSelect?.addEventListener('change', (e) => {
      void this.updateSetting('appearance', 'goldIntensity', e.target.value, `Gold accent intensity: ${e.target.value}`);
    });
    this.elements.purpleToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').appearance.purpleAccent;
      void this.updateSetting('appearance', 'purpleAccent', next, `Mystic Purple accent ${next ? 'enabled' : 'disabled'}`);
    });
    this.elements.cyanToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').appearance.cyanAccent;
      void this.updateSetting('appearance', 'cyanAccent', next, `Electric Cyan accent ${next ? 'enabled' : 'disabled'}`);
    });
    this.elements.hudAnimToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').appearance.hudAnimations;
      void this.updateSetting('appearance', 'hudAnimations', next, `HUD animations ${next ? 'enabled' : 'disabled'}`);
    });
    this.elements.motionToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').appearance.reducedMotion;
      void this.updateSetting('appearance', 'reducedMotion', next, `Reduced motion ${next ? 'enabled' : 'disabled'}`);
    });
  }

  _bindCamera() {
    this.elements.camFacingSelect?.addEventListener('change', (e) => {
      void this.updateSetting('camera', 'preferredFacing', e.target.value, `Preferred camera set to ${e.target.value}`);
    });
    this.elements.camResSelect?.addEventListener('change', (e) => {
      void this.updateSetting('camera', 'preferredResolution', e.target.value, `Preferred camera resolution: ${e.target.value}`);
    });
    this.elements.camMirrorToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').camera.mirrorFrontPreview;
      void this.updateSetting('camera', 'mirrorFrontPreview', next, `Front camera mirror ${next ? 'enabled' : 'disabled'}`);
    });
    this.elements.camHudToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').camera.showCameraHud;
      void this.updateSetting('camera', 'showCameraHud', next, `Camera HUD overlay ${next ? 'visible' : 'hidden'}`);
    });
  }

  _bindIntelligence() {
    this.elements.intelModeSelect?.addEventListener('change', (e) => {
      void this.updateSetting('intelligence', 'processingMode', e.target.value, `Processing mode set to ${e.target.value}`);
    });
    this.elements.intelProviderSelect?.addEventListener('change', (e) => {
      void this.updateSetting('intelligence', 'preferredProviderId', e.target.value, `Preferred provider set to ${e.target.value}`);
    });
    this.elements.intelLocalToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').intelligence.localProcessingEnabled;
      void this.updateSetting('intelligence', 'localProcessingEnabled', next, `Local processing ${next ? 'enabled' : 'disabled'}`);
    });
    this.elements.intelExternalToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').intelligence.externalConsent;
      void this.updateSetting(
        'intelligence',
        'externalConsent',
        next,
        `External free AI consent ${next ? 'granted' : 'revoked (local-only)'}`
      );
    });
  }

  _bindPrivacy() {
    this.elements.privActivityToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').privacy.recordActivityHistory;
      void this.updateSetting('privacy', 'recordActivityHistory', next, `Activity history recording ${next ? 'enabled' : 'disabled'}`);
    });
    this.elements.privRetentionSelect?.addEventListener('change', (e) => {
      void this.updateSetting('privacy', 'retentionLimit', Number(e.target.value), `Local retention cap set to ${e.target.value} records`);
    });
    this.elements.privDiagToggle?.addEventListener('click', () => {
      const next = !this.stateManager.getSlice('settings').privacy.diagnosticLogging;
      void this.updateSetting('privacy', 'diagnosticLogging', next, `Diagnostic task history ${next ? 'enabled' : 'disabled'}`);
    });
  }

  _bindStorageActions() {
    this.elements.diagBtn?.addEventListener('click', () => {
      if (typeof this.onOpenDiagnostics === 'function') this.onOpenDiagnostics();
    });

    this.elements.exportBtn?.addEventListener('click', async () => {
      try {
        const backup = await this.storageService.exportBackup(this.getSerializableSettings());
        const json = JSON.stringify(backup, null, 2);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `arcanis-backup-${new Date().toISOString().slice(0, 10)}.json`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);

        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: 'ARCANIS JSON backup exported locally.',
          variant: 'cyan',
        });
      } catch (error) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `Export failed: ${error instanceof Error ? error.message : String(error)}`,
          variant: 'error',
        });
      }
    });

    this.elements.importBtn?.addEventListener('click', () => {
      this.elements.importInput?.click();
    });

    this.elements.importInput?.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const result = await this.storageService.importBackup(text, validateSettings);
        if (!result.ok) {
          this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
            message: result.error,
            variant: 'error',
          });
          return;
        }

        if (result.settings) {
          this._applySettingsToState(result.settings);
        }

        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `Backup imported safely (${result.importedCount} records restored).`,
          variant: 'cyan',
        });
      } catch (error) {
        this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
          message: `Unable to read backup file: ${error instanceof Error ? error.message : String(error)}`,
          variant: 'error',
        });
      }
    });

    this.elements.clearStoreBtn?.addEventListener('click', () => {
      const storeName = this.elements.clearStoreSelect?.value || STORAGE_STORES.APP_ACTIVITY;
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: `Clear "${storeName}" Data?`,
          message: `This will permanently delete all locally stored records in "${storeName}". Other ARCANIS data and unrelated browser storage will not be affected.`,
          confirmLabel: 'Clear Selected',
          onConfirm: async () => {
            await this.storageService.clearStore(storeName);
            if (storeName === STORAGE_STORES.APP_ACTIVITY) {
              this.stateManager.updateSlice('activity', { entries: [] });
            }
            this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
              message: `Cleared local store: ${storeName}.`,
              variant: 'warn',
            });
          },
        });
      }
    });

    this.elements.resetSettingsBtn?.addEventListener('click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Reset Application Settings?',
          message: 'All General, Appearance, Camera, Intelligence, and Privacy preferences will be restored to default ARCANIS values.',
          confirmLabel: 'Reset Settings',
          onConfirm: () => this.resetToDefaults(),
        });
      }
    });

    this.elements.fullResetBtn?.addEventListener('click', () => {
      if (typeof this.onConfirmAction === 'function') {
        this.onConfirmAction({
          title: 'Full ARCANIS Data Reset?',
          message: 'This will permanently delete ALL ARCANIS settings, local activity history, and IndexedDB records on this browser. Unrelated site data will remain untouched.',
          confirmLabel: 'Delete All ARCANIS Data',
          onConfirm: async () => {
            await this.storageService.fullReset();
            await this.resetToDefaults();
            if (typeof this.onFullResetComplete === 'function') {
              this.onFullResetComplete();
            }
            this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
              message: 'Full ARCANIS local data reset completed.',
              variant: 'warn',
            });
          },
        });
      }
    });
  }

  _renderToggle(btn, active) {
    if (!btn) return;
    const isOn = Boolean(active);
    btn.textContent = isOn ? 'Enabled' : 'Disabled';
    btn.setAttribute('aria-pressed', String(isOn));
    btn.classList.toggle('hud-btn--primary', isOn);
    btn.classList.toggle('hud-btn--secondary', !isOn);
  }

  _setDiag(el, text, variant) {
    if (!el) return;
    el.textContent = text;
    el.className = `overview-metric__value overview-metric__value--${variant}`;
  }
}
