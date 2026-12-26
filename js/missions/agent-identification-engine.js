/**
 * ARCANIS — The Arcane Vision Engine
 * Non-Biometric Agent Identification & Registry (Phase 05 — Milestone 04)
 *
 * Manages registered user profiles, authorized devices, logical software agents,
 * and custom agents strictly WITHOUT facial recognition or biometrics.
 *
 * Reuses Phase 04 AgentCommunicationProtocol (AgentRegistry) and
 * RemoteCommunicationManager (RemoteDeviceRegistry) directly without duplicating
 * software agents or remote devices into user_profiles.
 *
 * Honesty Rule: Only displays Online/Offline when actual connectivity state is
 * available; otherwise displays Unknown (or user-set Away/Inactive/Disabled).
 */

import {
  AGENT_PROFILE_STATUSES,
  AGENT_PROFILE_TYPES,
  DEVICE_STATES,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';
import { normalizeTags } from './mission-schema.js';

export const MODULE_META = Object.freeze({
  name: 'AgentIdentificationEngine',
  milestone: 'Phase 05 — Milestone 04',
  implemented: true,
});

const VALID_TYPES = new Set(Object.values(AGENT_PROFILE_TYPES));
const VALID_MANUAL_STATUSES = new Set([
  AGENT_PROFILE_STATUSES.UNKNOWN,
  AGENT_PROFILE_STATUSES.AWAY,
  AGENT_PROFILE_STATUSES.INACTIVE,
  AGENT_PROFILE_STATUSES.DISABLED,
]);
const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;
const MAX_PROFILES = 100;
const MAX_ACTIVITY = 80;

export class AgentIdentificationEngine {
  /**
   * @param {{
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('../communication/communication-protocol.js').AgentCommunicationProtocol | null,
   *   remoteManager?: import('../communication/remote-comm-manager.js').RemoteCommunicationManager | null,
   *   onChange?: () => void,
   * }} deps
   */
  constructor({
    eventManager,
    storageService = null,
    communicationProtocol = null,
    remoteManager = null,
    onChange = null,
  }) {
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;
    this.remoteManager = remoteManager;
    this.onChange = onChange;

    this._profiles = [];
    this._activityHistory = [];
    this._selectedAgentId = null;
    this._counter = 0;
    this._unsubs = [];
  }

  async init() {
    await this._loadPersistedProfiles();
    this._attachListeners();
    this._notifyChange();
  }

  /**
   * Register a non-biometric agent profile (Primary User or Custom Agent) stored in user_profiles.
   */
  async registerProfile(spec = {}) {
    if (!spec || typeof spec !== 'object') return { ok: false, error: 'Invalid profile payload.' };
    if (SCRIPT_GUARD.test(`${spec.name || ''} ${spec.description || ''} ${spec.role || ''}`)) {
      return { ok: false, error: 'Executable script content is rejected in agent profiles.' };
    }

    const name = sanitizeText(spec.name || '', 80);
    if (!name) return { ok: false, error: 'Agent Name is required.' };

    const rawType = String(spec.type || AGENT_PROFILE_TYPES.CUSTOM_AGENT);
    const type = VALID_TYPES.has(rawType) ? rawType : AGENT_PROFILE_TYPES.CUSTOM_AGENT;
    if (type === AGENT_PROFILE_TYPES.SOFTWARE_AGENT) {
      return {
        ok: false,
        error: 'Software Agents are automatically synced from Phase 04 AgentRegistry (no duplicates allowed).',
      };
    }

    // Strict honesty: custom/user profiles without a live connected device cannot falsely claim Online
    const requestedStatus = String(spec.status || AGENT_PROFILE_STATUSES.UNKNOWN);
    const status = VALID_MANUAL_STATUSES.has(requestedStatus)
      ? requestedStatus
      : AGENT_PROFILE_STATUSES.UNKNOWN;

    const nowIso = new Date().toISOString();
    const id = this._generateUniqueId('AGT');

    const profile = {
      id,
      name,
      type,
      description: sanitizeText(spec.description || '', 300),
      role: sanitizeText(spec.role || 'General Operator', 60),
      status,
      enabled: status !== AGENT_PROFILE_STATUSES.DISABLED,
      registeredAt: nowIso,
      lastActiveAt: nowIso,
      associatedDeviceId: spec.associatedDeviceId ? sanitizeText(spec.associatedDeviceId, 64) : null,
      capabilities: normalizeTags(spec.capabilities),
      tags: normalizeTags(spec.tags),
      source: 'user_profiles',
      metadata: { nonBiometric: true },
    };

    this._profiles = [profile, ...this._profiles].slice(0, MAX_PROFILES);
    this._selectedAgentId = profile.id;
    await this._putProfile(profile);
    this._recordActivity(profile.id, profile.name, `Registered ${profile.type} profile (${profile.role}).`);

    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.AGENT_PROFILE_REGISTERED, { profile });
    return { ok: true, profile };
  }

  async editProfile(agentId, patch = {}) {
    const rec = this._profiles.find((p) => p.id === agentId);
    if (!rec) {
      return { ok: false, error: 'Only user-created profiles can be edited directly here (built-in software agents are managed by Core).' };
    }
    if (SCRIPT_GUARD.test(`${patch.name || ''} ${patch.description || ''} ${patch.role || ''}`)) {
      return { ok: false, error: 'Executable script content is rejected.' };
    }

    if (typeof patch.name === 'string') {
      const clean = sanitizeText(patch.name, 80);
      if (!clean) return { ok: false, error: 'Agent Name cannot be empty.' };
      rec.name = clean;
    }
    if (typeof patch.description === 'string') rec.description = sanitizeText(patch.description, 300);
    if (typeof patch.role === 'string') rec.role = sanitizeText(patch.role, 60);
    if (patch.associatedDeviceId !== undefined) {
      rec.associatedDeviceId = patch.associatedDeviceId ? sanitizeText(patch.associatedDeviceId, 64) : null;
    }
    if (patch.capabilities !== undefined) rec.capabilities = normalizeTags(patch.capabilities);
    if (patch.tags !== undefined) rec.tags = normalizeTags(patch.tags);
    if (patch.status !== undefined) {
      const nextSt = VALID_MANUAL_STATUSES.has(patch.status) ? patch.status : AGENT_PROFILE_STATUSES.UNKNOWN;
      rec.status = nextSt;
      rec.enabled = nextSt !== AGENT_PROFILE_STATUSES.DISABLED;
    }

    rec.lastActiveAt = new Date().toISOString();
    await this._putProfile(rec);
    this._recordActivity(rec.id, rec.name, `Updated profile (${rec.role} · ${rec.status}).`);

    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.AGENT_PROFILE_UPDATED, { profile: rec });
    return { ok: true, profile: rec };
  }

  async setProfileEnabled(agentId, enabled) {
    const rec = this._profiles.find((p) => p.id === agentId);
    if (!rec) return { ok: false, error: 'User profile not found.' };
    rec.enabled = Boolean(enabled);
    rec.status = rec.enabled ? AGENT_PROFILE_STATUSES.UNKNOWN : AGENT_PROFILE_STATUSES.DISABLED;
    rec.lastActiveAt = new Date().toISOString();
    await this._putProfile(rec);
    this._recordActivity(rec.id, rec.name, rec.enabled ? 'Profile enabled.' : 'Profile disabled.');
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.AGENT_PROFILE_UPDATED, { profile: rec });
    return { ok: true, profile: rec };
  }

  async removeProfile(agentId) {
    const existing = this._profiles.find((p) => p.id === agentId);
    if (!existing) return { ok: false, error: 'User profile not found (built-in agents cannot be removed here).' };

    this._profiles = this._profiles.filter((p) => p.id !== agentId);
    if (this._selectedAgentId === agentId) this._selectedAgentId = null;
    if (this.storageService) {
      try {
        await this.storageService.deleteRecord(STORAGE_STORES.USER_PROFILES, agentId);
      } catch {
        // Non-fatal
      }
    }
    this._recordActivity(existing.id, existing.name, 'Removed profile from local registry.');
    this._notifyChange();
    this.eventManager.emit(SYSTEM_EVENTS.AGENT_PROFILE_REMOVED, { agentId, name: existing.name });
    return { ok: true };
  }

  selectAgent(agentId) {
    this._selectedAgentId = agentId || null;
    this._notifyChange();
  }

  /**
   * Build the unified, deduplicated list combining:
   * 1. User-created profiles (user_profiles) with honest connectivity derivation if linked to a remote device
   * 2. Phase 04 Software Agents (AgentRegistry)
   * 3. Phase 04 Registered Remote Devices (RemoteDeviceRegistry)
   */
  getUnifiedAgents({ type = 'all', status = 'all', search = '' } = {}) {
    const out = [];
    const seenIds = new Set();

    const remoteDevices = this.remoteManager?.deviceRegistry?.listDevices?.() || [];
    const deviceById = new Map(remoteDevices.map((d) => [d.deviceId, d]));

    // 1. User-created profiles
    for (const p of this._profiles) {
      let effectiveStatus = p.status;
      if (p.enabled && p.associatedDeviceId && deviceById.has(p.associatedDeviceId)) {
        const dev = deviceById.get(p.associatedDeviceId);
        effectiveStatus = dev.connectionStatus === DEVICE_STATES.CONNECTED
          ? AGENT_PROFILE_STATUSES.ONLINE
          : AGENT_PROFILE_STATUSES.OFFLINE;
      }
      seenIds.add(p.id);
      out.push({
        ...p,
        status: effectiveStatus,
        editable: true,
        commConnected: effectiveStatus === AGENT_PROFILE_STATUSES.ONLINE,
      });
    }

    // 2. Phase 04 Registered Remote Devices
    for (const d of remoteDevices) {
      const id = `dev:${d.deviceId}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      const isConn = d.connectionStatus === DEVICE_STATES.CONNECTED;
      out.push({
        id,
        name: d.displayName || d.deviceId,
        type: AGENT_PROFILE_TYPES.REGISTERED_DEVICE,
        description: `${d.platform || 'Device'} · Pairing: ${d.pairingStatus}`,
        role: 'Authorized Remote Device',
        status: isConn ? AGENT_PROFILE_STATUSES.ONLINE : AGENT_PROFILE_STATUSES.OFFLINE,
        enabled: d.pairingStatus !== 'Revoked',
        registeredAt: d.pairedAt || d.createdAt || null,
        lastActiveAt: d.lastActiveAt || d.lastConnectedAt || null,
        associatedDeviceId: d.deviceId,
        capabilities: ['remote-messaging', ...(d.permissions?.canShareInfo ? ['info-sharing'] : [])],
        tags: [d.deviceType || 'device'],
        source: 'remote_devices',
        editable: false,
        commConnected: isConn,
      });
    }

    // 3. Phase 04 Logical Software Agents
    const swAgents = this.communicationProtocol?.registry?.listAgents?.() || [];
    for (const a of swAgents) {
      if (seenIds.has(a.id)) continue;
      seenIds.add(a.id);
      const mappedStatus =
        a.status === 'Online' || a.status === 'Busy'
          ? AGENT_PROFILE_STATUSES.ONLINE
          : a.status === 'Offline'
            ? AGENT_PROFILE_STATUSES.OFFLINE
            : a.status === 'Paused'
              ? AGENT_PROFILE_STATUSES.AWAY
              : AGENT_PROFILE_STATUSES.UNKNOWN;
      out.push({
        id: a.id,
        name: a.name,
        type: AGENT_PROFILE_TYPES.SOFTWARE_AGENT,
        description: a.description,
        role: `Internal Module (${a.type})`,
        status: mappedStatus,
        enabled: true,
        registeredAt: a.registeredAt,
        lastActiveAt: a.lastActiveAt,
        associatedDeviceId: null,
        capabilities: [...(a.capabilities || [])],
        tags: [a.type || 'module'],
        source: 'agent_registry',
        editable: false,
        commConnected: mappedStatus === AGENT_PROFILE_STATUSES.ONLINE,
      });
    }

    const q = String(search || '').trim().toLowerCase();
    return out.filter((item) => {
      if (type !== 'all' && item.type !== type) return false;
      if (status !== 'all' && item.status !== status) return false;
      if (q) {
        const hay = `${item.id} ${item.name} ${item.type} ${item.role} ${item.description} ${(item.capabilities || []).join(' ')} ${(item.tags || []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  getCounts() {
    const all = this.getUnifiedAgents();
    const remoteDevices = this.remoteManager?.deviceRegistry?.listDevices?.() || [];
    return {
      total: all.length,
      connectedDevices: remoteDevices.filter((d) => d.connectionStatus === DEVICE_STATES.CONNECTED).length,
      available: all.filter((a) => a.status === AGENT_PROFILE_STATUSES.ONLINE).length,
      offline: all.filter((a) => a.status === AGENT_PROFILE_STATUSES.OFFLINE).length,
      unknown: all.filter((a) => a.status === AGENT_PROFILE_STATUSES.UNKNOWN || a.status === AGENT_PROFILE_STATUSES.AWAY || a.status === AGENT_PROFILE_STATUSES.INACTIVE).length,
    };
  }

  getSnapshot() {
    return {
      profiles: this._profiles.map((p) => ({ ...p })),
      unified: this.getUnifiedAgents(),
      selectedAgentId: this._selectedAgentId,
      activityHistory: this._activityHistory.slice(),
      counts: this.getCounts(),
    };
  }

  destroy() {
    for (const unsub of this._unsubs) unsub();
    this._unsubs = [];
  }

  _generateUniqueId(prefix) {
    const used = new Set(this._profiles.map((p) => p.id));
    let id = '';
    do {
      this._counter += 1;
      const rand = Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0');
      id = `${prefix}-${Date.now().toString(36).toUpperCase()}-${this._counter}${rand}`;
    } while (used.has(id));
    return id;
  }

  _recordActivity(agentId, agentName, summary) {
    this._counter += 1;
    this._activityHistory = [
      {
        id: `AGA-${Date.now().toString(36).toUpperCase()}-${this._counter}`,
        agentId,
        agentName,
        summary: sanitizeText(summary, 200),
        timestamp: new Date().toISOString(),
      },
      ...this._activityHistory,
    ].slice(0, MAX_ACTIVITY);
  }

  _attachListeners() {
    const on = (evt, fn) => this._unsubs.push(this.eventManager.on(evt, fn));
    on(SYSTEM_EVENTS.COMM_AGENT_STATUS_CHANGED, ({ agentId, status }) => {
      if (agentId) this._recordActivity(agentId, agentId, `Software agent status → ${status}.`);
      this._notifyChange();
    });
    on(SYSTEM_EVENTS.REMOTE_CONNECTED, ({ deviceId }) => {
      if (deviceId) this._recordActivity(`dev:${deviceId}`, deviceId, 'Remote device connected.');
      this._notifyChange();
    });
    on(SYSTEM_EVENTS.REMOTE_DISCONNECTED, ({ deviceId }) => {
      if (deviceId) this._recordActivity(`dev:${deviceId}`, deviceId, 'Remote device disconnected.');
      this._notifyChange();
    });
  }

  async _putProfile(rec) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.USER_PROFILES, rec);
    } catch {
      // Non-fatal
    }
  }

  async _loadPersistedProfiles() {
    if (!this.storageService) return;
    try {
      const all = await this.storageService.getAllRecords(STORAGE_STORES.USER_PROFILES);
      if (Array.isArray(all)) {
        this._profiles = all
          .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string')
          .sort((a, b) => String(b.lastActiveAt || b.registeredAt || '').localeCompare(String(a.lastActiveAt || a.registeredAt || '')))
          .slice(0, MAX_PROFILES);
      }
    } catch {
      this._profiles = [];
    }
  }

  _notifyChange() {
    if (typeof this.onChange === 'function') this.onChange();
  }
}
