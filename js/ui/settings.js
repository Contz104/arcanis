/**
 * ARCANIS — The Arcane Vision Engine
 * Settings Manager (Milestone 02 — LocalStorage Persisted HUD & Profile Preferences)
 */

import { PERFORMANCE_PROFILES, STORAGE_KEYS, SYSTEM_EVENTS } from '../utils/constants.js';
import { getPerformanceProfile } from '../utils/performance.js';

export const MODULE_META = Object.freeze({
  name: 'SettingsManager',
  milestone: 'Phase 01 — Milestone 02',
  implemented: true,
});

export class SettingsManager {
  /**
   * @param {{ stateManager: import('../core/state-manager.js').StateManager, eventManager: import('../core/event-manager.js').EventManager, storageService: import('../services/storage-service.js').StorageService, onRequestReset?: () => void, onOpenDiagnostics?: () => void }} deps
   */
  constructor({ stateManager, eventManager, storageService, onRequestReset, onOpenDiagnostics }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.onRequestReset = onRequestReset;
    this.onOpenDiagnostics = onOpenDiagnostics;

    this.profileButtons = [];
    this.profileDescEl = null;
    this.reducedMotionBtn = null;
    this.diagBtn = null;
    this.resetBtn = null;
  }

  /**
   * Restore persisted preferences from StorageService before mounting UI.
   */
  loadPersistedSettings() {
    const saved = this.storageService.getLocal(STORAGE_KEYS.SETTINGS, null);
    if (!saved || typeof saved !== 'object') return;

    if (saved.profileId) {
      const validProfile = getPerformanceProfile(saved.profileId);
      this.stateManager.updateSlice('performance', { profileId: validProfile.id });
    }

    if (typeof saved.reducedMotion === 'boolean') {
      this.stateManager.updateSlice('settings', { reducedMotion: saved.reducedMotion });
    }
  }

  init() {
    if (typeof document === 'undefined') return;

    this.profileButtons = Array.from(document.querySelectorAll('.profile-option[data-profile-id]'));
    this.profileDescEl = document.getElementById('settings-profile-desc');
    this.reducedMotionBtn = document.getElementById('btn-toggle-motion');
    this.diagBtn = document.getElementById('btn-settings-diagnostics');
    this.resetBtn = document.getElementById('btn-settings-reset');

    for (const btn of this.profileButtons) {
      btn.addEventListener('click', () => {
        const nextProfile = btn.dataset.profileId;
        if (nextProfile) {
          this.setPerformanceProfile(nextProfile);
        }
      });
    }

    if (this.reducedMotionBtn) {
      this.reducedMotionBtn.addEventListener('click', () => {
        const current = Boolean(this.stateManager.getSlice('settings').reducedMotion);
        this.setReducedMotion(!current);
      });
    }

    if (this.diagBtn && typeof this.onOpenDiagnostics === 'function') {
      this.diagBtn.addEventListener('click', () => this.onOpenDiagnostics());
    }

    if (this.resetBtn && typeof this.onRequestReset === 'function') {
      this.resetBtn.addEventListener('click', () => this.onRequestReset());
    }

    this.render(this.stateManager.getState());
  }

  setPerformanceProfile(profileId) {
    const profile = getPerformanceProfile(profileId);
    this.stateManager.updateSlice('performance', { profileId: profile.id });
    this._persist();

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_UPDATED, {
      key: 'performanceProfile',
      value: profile.id,
      summary: `Performance profile set to ${profile.label}`,
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: `Performance profile updated: ${profile.label}`,
      variant: 'cyan',
    });
  }

  setReducedMotion(enabled) {
    this.stateManager.updateSlice('settings', { reducedMotion: Boolean(enabled) });
    this._persist();

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_UPDATED, {
      key: 'reducedMotion',
      value: Boolean(enabled),
      summary: `Reduced HUD motion ${enabled ? 'enabled' : 'disabled'}`,
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: `Reduced HUD motion ${enabled ? 'enabled' : 'disabled'}.`,
      variant: 'cyan',
    });
  }

  resetToDefaults() {
    this.storageService.removeLocal(STORAGE_KEYS.SETTINGS);
    this.stateManager.updateSlice('performance', { profileId: PERFORMANCE_PROFILES.BALANCED.id });
    this.stateManager.updateSlice('settings', { reducedMotion: false, compactHud: false });

    this.eventManager.emit(SYSTEM_EVENTS.SETTINGS_UPDATED, {
      key: 'reset',
      summary: 'Local preferences restored to defaults',
    });
    this.eventManager.emit(SYSTEM_EVENTS.TOAST_SHOW, {
      message: 'Local settings reset to Balanced defaults.',
      variant: 'warn',
    });
  }

  render(state) {
    const profile = getPerformanceProfile(state.performance.profileId);

    for (const btn of this.profileButtons) {
      const selected = btn.dataset.profileId === profile.id;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-pressed', String(selected));
    }

    if (this.profileDescEl) {
      this.profileDescEl.textContent = profile.description;
    }

    if (this.reducedMotionBtn) {
      const reduced = Boolean(state.settings.reducedMotion);
      this.reducedMotionBtn.textContent = reduced ? 'Enabled' : 'Disabled';
      this.reducedMotionBtn.setAttribute('aria-pressed', String(reduced));
      this.reducedMotionBtn.classList.toggle('hud-btn--primary', reduced);
      this.reducedMotionBtn.classList.toggle('hud-btn--secondary', !reduced);
    }
  }

  _persist() {
    const state = this.stateManager.getState();
    this.storageService.setLocal(STORAGE_KEYS.SETTINGS, {
      profileId: state.performance.profileId,
      reducedMotion: state.settings.reducedMotion,
    });
  }
}
