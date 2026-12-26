/**
 * ARCANIS — The Arcane Vision Engine
 * Override Control Engine (Phase 06 — Milestone 01)
 *
 * Centralized application-level system control manager:
 * - State machine (Normal Mode / Override Ready / Override Active / Restricted Mode / Recovery Mode / Error State)
 * - Explicit Override activation & deactivation with timestamps & activation history
 * - 6 Operational Profiles (Normal, Intelligence, Vision, Mission, Diagnostic, Custom)
 * - Module Control Center (Enable/Disable with dependency guard, Restart, Diagnostics)
 * - Safe Emergency Controls & Recovery Manager (preserving all persistent user data)
 * - Persistent Override Event Logger (IndexedDB override_logs)
 * - Integrated with Phase 04 AgentCommunicationProtocol ('override-control' agent)
 */

import {
  AGENT_STATES,
  DIAGNOSTIC_HEALTH_STATES,
  MESSAGE_TYPES,
  OPERATIONAL_PROFILES,
  OVERRIDE_EVENT_TYPES,
  OVERRIDE_STATES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import {
  OFFICIAL_PROFILES,
  resolveLiveModules,
  validateCustomProfileInput,
  validateModuleControlRequest,
  validateOverrideConfig,
} from './override-catalog.js';
import {
  executeEmergencyControl,
  executeRecoveryOperation,
  runFullSystemDiagnostics,
} from './override-diagnostics.js';

export const MODULE_META = Object.freeze({
  name: 'OverrideControlEngine',
  milestone: 'Phase 06 — Milestone 01',
  implemented: true,
});

const VALID_OVERRIDE_STATES = new Set(Object.values(OVERRIDE_STATES));
const MAX_LOGS = 200;
const MAX_CUSTOM_PROFILES = 15;

export class OverrideControlEngine {
  /**
   * @param {{
   *   app: object,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('../communication/communication-protocol.js').AgentCommunicationProtocol | null,
   * }} deps
   */
  constructor({ app, stateManager, eventManager, storageService = null, communicationProtocol = null }) {
    this.app = app;
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;

    this._initialized = false;
    this._config = validateOverrideConfig(null);
    this._customProfiles = [];
    this._logs = [];
    this._diagnostics = {
      lastRunAt: null,
      overallHealth: DIAGNOSTIC_HEALTH_STATES.NOT_TESTED,
      summary: { healthy: 0, warning: 0, error: 0, unavailable: 0, notTested: 0, total: 0 },
      checks: [],
    };
    this._lastError = null;
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadPersistedConfig();
    this._loadCustomProfiles();
    await this._loadPersistedLogs();
    this._registerAgent();
    this._syncState();
  }

  // ---- Override Activation & State Machine ----

  setOverrideState(nextState, reason = '') {
    if (!VALID_OVERRIDE_STATES.has(nextState)) {
      const err = `Invalid Override state "${nextState}".`;
      this._lastError = err;
      void this._recordEvent(OVERRIDE_EVENT_TYPES.OPERATION_FAILED, 'override-control', err, 'FAILED');
      this._syncState();
      return { ok: false, error: err };
    }
    const prev = this._config.state;
    this._config.state = nextState;
    this._config.active = nextState === OVERRIDE_STATES.ACTIVE;
    this._saveConfig();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_STATE_CHANGED, {
      previousState: prev,
      currentState: nextState,
      reason,
    });
    return { ok: true, state: nextState };
  }

  async activateOverride({ confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation is required to activate Override Mode.' };
    }
    if (this._config.state === OVERRIDE_STATES.RESTRICTED) {
      const err = 'Cannot activate Override Mode while in Restricted Mode.';
      await this._recordEvent(OVERRIDE_EVENT_TYPES.OPERATION_FAILED, 'override-control', err, 'BLOCKED');
      return { ok: false, error: err };
    }

    const nowIso = new Date().toISOString();
    this._config.state = OVERRIDE_STATES.ACTIVE;
    this._config.active = true;
    this._config.activatedAt = nowIso;
    this._config.activationHistory = [
      { action: 'Activated', profileId: this._config.activeProfileId, timestamp: nowIso },
      ...this._config.activationHistory,
    ].slice(0, 30);

    this._lastError = null;
    this._saveConfig();
    await this._recordEvent(
      OVERRIDE_EVENT_TYPES.ACTIVATED,
      'override-control',
      `Override Mode activated (Profile: ${this._config.activeProfileId}).`,
      'SUCCESS'
    );
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_ACTIVATED, {
      activatedAt: nowIso,
      profileId: this._config.activeProfileId,
    });
    return { ok: true, state: this._config.state, activatedAt: nowIso };
  }

  async deactivateOverride() {
    const nowIso = new Date().toISOString();
    this._config.state = OVERRIDE_STATES.NORMAL;
    this._config.active = false;
    this._config.deactivatedAt = nowIso;
    this._config.activationHistory = [
      { action: 'Deactivated', profileId: OPERATIONAL_PROFILES.NORMAL, timestamp: nowIso },
      ...this._config.activationHistory,
    ].slice(0, 30);

    this._lastError = null;
    this._saveConfig();
    await this._recordEvent(
      OVERRIDE_EVENT_TYPES.DEACTIVATED,
      'override-control',
      'Override Mode deactivated; restored Normal Mode.',
      'SUCCESS'
    );
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_DEACTIVATED, { deactivatedAt: nowIso });
    return { ok: true, state: this._config.state, deactivatedAt: nowIso };
  }

  // ---- Operational & Custom Profiles ----

  getAllProfiles() {
    return [...OFFICIAL_PROFILES, ...this._customProfiles.map((p) => ({ ...p, builtIn: false }))];
  }

  async applyProfile(profileId, { navigate = false, silentLog = false } = {}) {
    const profile = this.getAllProfiles().find((p) => p.id === profileId);
    if (!profile) {
      const err = `Operational profile "${profileId}" does not exist.`;
      await this._recordEvent(OVERRIDE_EVENT_TYPES.OPERATION_FAILED, 'override-control', err, 'FAILED');
      return { ok: false, error: err };
    }

    const prev = this._config.activeProfileId;
    this._config.previousProfileId = prev;
    this._config.activeProfileId = profile.id;

    // Apply profile module defaults (never silently activates camera/mic/location!)
    const nextOverrides = {};
    for (const disabledId of profile.disabledModules || []) {
      nextOverrides[disabledId] = false;
    }
    this._config.moduleOverrides = nextOverrides;

    // Apply safe UI presentation configuration
    if (this.app?.uiManager?.dynamicHud?.updatePreferences) {
      this.app.uiManager.dynamicHud.updatePreferences({
        visible: profile.hudVisible !== false,
        density: profile.hudDensity || 'standard',
      });
    }

    this._saveConfig();
    if (!silentLog) {
      await this._recordEvent(
        OVERRIDE_EVENT_TYPES.PROFILE_CHANGED,
        'override-control',
        `Operational profile switched: ${prev} → ${profile.name}.`,
        'SUCCESS'
      );
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_PROFILE_CHANGED, {
      previousProfileId: prev,
      profile,
    });

    if (navigate && profile.targetMode && this.app?.uiManager?.navigationManager?.navigate) {
      this.app.uiManager.navigationManager.navigate(profile.targetMode);
    }
    return { ok: true, profile };
  }

  async createCustomProfile(spec = {}) {
    const checked = validateCustomProfileInput(spec);
    if (!checked.valid) return { ok: false, error: checked.error };
    if (this._customProfiles.length >= MAX_CUSTOM_PROFILES) {
      return { ok: false, error: `Maximum of ${MAX_CUSTOM_PROFILES} custom profiles reached.` };
    }

    this._counter += 1;
    const profile = {
      id: `custom-${Date.now().toString(36)}-${this._counter}`,
      ...checked.data,
      builtIn: false,
      createdAt: new Date().toISOString(),
    };
    this._customProfiles = [profile, ...this._customProfiles];
    this._saveCustomProfiles();
    await this._recordEvent(
      OVERRIDE_EVENT_TYPES.CONFIG_UPDATED,
      'override-control',
      `Created custom operational profile "${profile.name}".`,
      'SUCCESS'
    );
    this._syncState();
    return { ok: true, profile };
  }

  async deleteCustomProfile(profileId) {
    const before = this._customProfiles.length;
    this._customProfiles = this._customProfiles.filter((p) => p.id !== profileId);
    if (this._customProfiles.length === before) {
      return { ok: false, error: 'Built-in profiles cannot be deleted or profile not found.' };
    }
    if (this._config.activeProfileId === profileId) {
      this._config.activeProfileId = OPERATIONAL_PROFILES.NORMAL;
      this._saveConfig();
    }
    this._saveCustomProfiles();
    this._syncState();
    return { ok: true };
  }

  async restorePreviousProfile() {
    const target = this._config.previousProfileId || OPERATIONAL_PROFILES.NORMAL;
    return this.applyProfile(target);
  }

  // ---- Module Control Center ----

  getManagedModules() {
    return resolveLiveModules(this.app, this.stateManager.getState(), this._config.moduleOverrides);
  }

  async setModuleEnabled(moduleId, enabled, { acknowledgeDependencyWarning = false } = {}) {
    const check = validateModuleControlRequest(moduleId, Boolean(enabled), this._config.moduleOverrides);
    if (!check.valid) {
      await this._recordEvent(OVERRIDE_EVENT_TYPES.OPERATION_FAILED, moduleId, check.error, 'BLOCKED');
      return { ok: false, error: check.error, criticalBlocked: Boolean(check.criticalBlocked) };
    }
    if (check.hasWarning && !acknowledgeDependencyWarning) {
      return {
        ok: false,
        requiresConfirmation: true,
        warning: check.warning,
        dependents: check.dependents,
      };
    }

    this._config.moduleOverrides[moduleId] = Boolean(enabled);
    // Clean up live resources if disabling camera/vision/remote
    if (!enabled && moduleId === 'camera-system' && this.app?.cameraManager?.stop) {
      this.app.cameraManager.stop();
    }
    if (!enabled && moduleId === 'vision-perception' && this.app?.visionSessionManager?.stopSession) {
      this.app.visionSessionManager.stopSession('module-disabled');
    }
    if (!enabled && moduleId === 'remote-communication') {
      await executeEmergencyControl('disconnect-remote', this.app, this);
    }

    this._saveConfig();
    await this._recordEvent(
      enabled ? OVERRIDE_EVENT_TYPES.MODULE_ENABLED : OVERRIDE_EVENT_TYPES.MODULE_DISABLED,
      moduleId,
      `Module "${moduleId}" set to ${enabled ? 'Enabled' : 'Disabled'}.`,
      'SUCCESS'
    );
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_MODULE_CHANGED, { moduleId, enabled: Boolean(enabled) });
    return { ok: true, moduleId, enabled: Boolean(enabled) };
  }

  async restartModule(moduleId) {
    const mod = this.getManagedModules().find((m) => m.id === moduleId);
    if (!mod || !mod.available) {
      return { ok: false, error: `Module "${moduleId}" is unavailable and cannot be restarted.` };
    }
    if (moduleId === 'intelligence-engine' && this.app?.refreshIntelligenceDiagnostics) {
      await this.app.refreshIntelligenceDiagnostics({ silent: true });
    } else if (moduleId === 'notification-engine' && this.app?.notificationEngine?.purgeExpired) {
      this.app.notificationEngine.purgeExpired();
    } else if (moduleId === 'vision-perception' && this.app?.visionSessionManager?.resetSession) {
      this.app.visionSessionManager.resetSession();
    }
    await this._recordEvent(
      OVERRIDE_EVENT_TYPES.RECOVERY_OPERATION,
      moduleId,
      `Restarted / refreshed module "${mod.name}".`,
      'SUCCESS'
    );
    this._syncState();
    return { ok: true, moduleId };
  }

  async runModuleDiagnostic(moduleId) {
    const mod = this.getManagedModules().find((m) => m.id === moduleId);
    if (!mod) return { ok: false, error: `Module "${moduleId}" not found.` };
    const report = {
      moduleId: mod.id,
      name: mod.name,
      available: mod.available,
      state: mod.state,
      health: mod.health,
      dependencies: mod.dependencies,
      checkedAt: new Date().toISOString(),
    };
    await this._recordEvent(
      OVERRIDE_EVENT_TYPES.DIAGNOSTIC_EXECUTED,
      moduleId,
      `Module diagnostic: ${mod.name} → ${mod.health} (${mod.state}).`,
      'SUCCESS'
    );
    this._syncState();
    return { ok: true, report };
  }

  // ---- Diagnostics, Emergency Controls & Recovery ----

  async runSystemDiagnostics() {
    const result = await runFullSystemDiagnostics(this.app);
    this._diagnostics = result;
    await this._recordEvent(
      OVERRIDE_EVENT_TYPES.DIAGNOSTIC_EXECUTED,
      'system-diagnostics',
      `13-point diagnostics: ${result.overallHealth} (${result.summary.healthy} healthy, ${result.summary.warning} warn, ${result.summary.error} err).`,
      'SUCCESS'
    );
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_DIAGNOSTICS_COMPLETED, result);
    return result;
  }

  async runEmergencyControl(actionId, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation is required.' };
    }
    const res = await executeEmergencyControl(actionId, this.app, this);
    await this._recordEvent(
      res.ok ? OVERRIDE_EVENT_TYPES.RECOVERY_OPERATION : OVERRIDE_EVENT_TYPES.OPERATION_FAILED,
      `emergency:${actionId}`,
      res.ok ? res.summary : res.error,
      res.ok ? 'SUCCESS' : 'FAILED'
    );
    this._syncState();
    if (res.ok) this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_EMERGENCY_EXECUTED, res);
    return res;
  }

  async runRecovery(opId, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation is required.' };
    }
    const prevState = this._config.state;
    this._config.state = OVERRIDE_STATES.RECOVERY;
    this._syncState();

    const res = await executeRecoveryOperation(opId, this, this.app);
    this._config.state = prevState === OVERRIDE_STATES.ERROR ? OVERRIDE_STATES.NORMAL : prevState;
    this._config.active = this._config.state === OVERRIDE_STATES.ACTIVE;
    this._saveConfig();

    await this._recordEvent(
      res.ok ? OVERRIDE_EVENT_TYPES.RECOVERY_OPERATION : OVERRIDE_EVENT_TYPES.OPERATION_FAILED,
      `recovery:${opId}`,
      res.ok ? res.summary : res.error,
      res.ok ? 'SUCCESS' : 'FAILED'
    );
    this._syncState();
    if (res.ok) this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_RECOVERY_EXECUTED, res);
    return res;
  }

  // ---- Event Log ----

  getLogs({ eventType = 'all', date = '', search = '' } = {}) {
    const q = String(search || '').trim().toLowerCase();
    const dFilter = String(date || '').trim().slice(0, 10);
    return this._logs.filter((l) => {
      if (eventType !== 'all' && l.eventType !== eventType) return false;
      if (dFilter && String(l.timestamp || '').slice(0, 10) !== dFilter) return false;
      if (q && !`${l.eventType} ${l.relatedModule} ${l.description} ${l.result}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  exportLogsJson() {
    return {
      ok: true,
      fileName: `arcanis-override-logs-${new Date().toISOString().slice(0, 10)}.json`,
      json: JSON.stringify({ exportedAt: new Date().toISOString(), count: this._logs.length, logs: this._logs }, null, 2),
    };
  }

  async clearLogs() {
    this._logs = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.OVERRIDE_LOGS);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
    return true;
  }

  getActiveProcessingTasks() {
    const s = this.stateManager.getState();
    const tasks = [];
    if (s.camera?.status === 'active') tasks.push('Live Camera Preview');
    if (s.recognition?.status === 'RUNNING') tasks.push('MediaPipe Object Recognition');
    if (s.vision?.session?.active) tasks.push('Unified Vision Session');
    if (s.ar?.sessionActive) tasks.push(`AR Interface (${s.ar?.settings?.modeId || 'standard'})`);
    if (s.awareness?.location?.watching) tasks.push('Geolocation Watch');
    if ((s.remote?.stats?.connectedDevices || 0) > 0) tasks.push(`${s.remote.stats.connectedDevices} Remote Session(s)`);
    return tasks;
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal helpers used by Recovery/Emergency ----

  _setOverrideFlagSilent(moduleId, enabled) {
    this._config.moduleOverrides[moduleId] = Boolean(enabled);
  }

  _resetModuleOverrides() {
    this._config.moduleOverrides = {};
    this._saveConfig();
    this._syncState();
  }

  _applySanitizedConfig(sanitized) {
    this._config = sanitized;
    this._saveConfig();
    this._syncState();
  }

  async _recordEvent(eventType, relatedModule, description, result = 'SUCCESS') {
    this._counter += 1;
    const entry = {
      id: `OVR-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
      eventType,
      relatedModule: sanitizeText(relatedModule || 'override-control', 64),
      description: sanitizeText(description || '', 240),
      result: sanitizeText(result, 24),
      timestamp: new Date().toISOString(),
    };
    this._logs = [entry, ...this._logs].slice(0, MAX_LOGS);
    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.OVERRIDE_LOGS, entry);
        await this.storageService.enforceRetention(STORAGE_STORES.OVERRIDE_LOGS, MAX_LOGS);
      } catch {
        // Non-fatal
      }
    }
    this.eventManager.emit(SYSTEM_EVENTS.OVERRIDE_LOG_UPDATED, { entry });
    return entry;
  }

  _loadPersistedConfig() {
    if (!this.storageService) return;
    const raw = this.storageService.getLocal(STORAGE_KEYS.OVERRIDE_CONFIG, null);
    this._config = validateOverrideConfig(raw);
  }

  _saveConfig() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.OVERRIDE_CONFIG, this._config);
    } catch {
      // Non-fatal
    }
  }

  _loadCustomProfiles() {
    if (!this.storageService) return;
    const raw = this.storageService.getLocal(STORAGE_KEYS.OVERRIDE_CUSTOM_PROFILES, []);
    if (Array.isArray(raw)) {
      this._customProfiles = raw
        .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
        .slice(0, MAX_CUSTOM_PROFILES);
    }
  }

  _saveCustomProfiles() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.OVERRIDE_CUSTOM_PROFILES, this._customProfiles);
    } catch {
      // Non-fatal
    }
  }

  async _loadPersistedLogs() {
    if (!this.storageService) return;
    try {
      const saved = await this.storageService.getAllRecords(STORAGE_STORES.OVERRIDE_LOGS);
      if (Array.isArray(saved)) {
        this._logs = saved
          .filter((l) => l && typeof l.id === 'string')
          .sort((a, b) => String(b.timestamp || '').localeCompare(String(a.timestamp || '')))
          .slice(0, MAX_LOGS);
      }
    } catch {
      this._logs = [];
    }
  }

  _registerAgent() {
    if (!this.communicationProtocol) return;
    if (this.communicationProtocol.registry?.getAgent('override-control')) return;

    this.communicationProtocol.registerAgent(
      {
        id: 'override-control',
        name: 'Override Control Agent',
        type: 'core',
        description: 'Manages application-level Override Mode states, operational profiles, diagnostics, and safe recovery.',
        capabilities: ['override-state', 'operational-profiles', 'module-control', 'diagnostics', 'safe-recovery'],
        status: AGENT_STATES.ONLINE,
        statusNote: this._config.state,
        permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
      },
      (msg, { ack }) => {
        // Strictly read-only response — never executes arbitrary external commands!
        const snapshot = {
          state: this._config.state,
          activeProfileId: this._config.activeProfileId,
          overallHealth: this._diagnostics.overallHealth,
        };
        ack('Override Control Agent status returned');
        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== 'override-control') {
          this.communicationProtocol.sendMessage({
            senderId: 'override-control',
            receiverId: msg.senderId,
            type: MESSAGE_TYPES.DATA_RESPONSE,
            priority: msg.priority,
            payload: { inReplyTo: msg.id, snapshot },
          });
        }
        return snapshot;
      }
    );
  }

  _syncState() {
    this.stateManager.updateSlice('override', {
      initialized: this._initialized,
      state: this._config.state,
      active: this._config.active,
      activeProfileId: this._config.activeProfileId,
      previousProfileId: this._config.previousProfileId,
      activatedAt: this._config.activatedAt,
      deactivatedAt: this._config.deactivatedAt,
      activationHistory: this._config.activationHistory.slice(),
      customProfiles: this._customProfiles.map((p) => ({ ...p })),
      modules: this.getManagedModules(),
      moduleOverrides: { ...this._config.moduleOverrides },
      diagnostics: { ...this._diagnostics, checks: this._diagnostics.checks.slice() },
      activeTasks: this.getActiveProcessingTasks(),
      logs: this._logs.slice(),
      lastError: this._lastError,
    });

    if (this.communicationProtocol?.registry?.getAgent('override-control')) {
      this.communicationProtocol.updateAgentStatus(
        'override-control',
        AGENT_STATES.ONLINE,
        `${this._config.state} · ${this._config.activeProfileId}`
      );
    }
  }
}
