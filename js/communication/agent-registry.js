/**
 * ARCANIS — The Arcane Vision Engine
 * Internal Agent Registry (Phase 04 — Milestone 01: Agent Communication)
 *
 * Manages logical software module agents inside ARCANIS.
 * Agents represent real internal software subsystems — never autonomous
 * human-like entities and never fabricated online agents.
 */

import { AGENT_STATES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'AgentRegistry',
  milestone: 'Phase 04 — Milestone 01',
  implemented: true,
});

const VALID_STATES = new Set(Object.values(AGENT_STATES));
const SAFE_ID_RE = /^[a-z0-9][a-z0-9-_]{1,47}$/;

function sanitizeText(val, maxLen = 160) {
  return String(val ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

export class AgentRegistry {
  constructor() {
    /** @type {Map<string, object>} */
    this._agents = new Map();
  }

  /**
   * Register a logical internal ARCANIS agent.
   * @param {{
   *   id: string,
   *   name: string,
   *   type: string,
   *   description?: string,
   *   status?: string,
   *   capabilities?: string[],
   *   permissions?: { canBroadcast?: boolean, canSendCommands?: boolean, canReceive?: boolean },
   * }} spec
   */
  registerAgent(spec) {
    if (!spec || typeof spec !== 'object') {
      throw new Error('Agent registration requires a specification object.');
    }
    const id = String(spec.id || '').trim().toLowerCase();
    if (!SAFE_ID_RE.test(id)) {
      throw new Error(`Invalid Agent ID "${spec.id}". Use lowercase alphanumeric, "-" or "_" (2-48 chars).`);
    }
    if (this._agents.has(id)) {
      throw new Error(`Agent "${id}" is already registered.`);
    }

    const name = sanitizeText(spec.name, 64);
    const type = sanitizeText(spec.type || 'module', 40);
    if (!name) {
      throw new Error(`Agent "${id}" requires a non-empty name.`);
    }

    const status = VALID_STATES.has(spec.status) ? spec.status : AGENT_STATES.OFFLINE;
    const nowIso = new Date().toISOString();
    const capabilities = Array.isArray(spec.capabilities)
      ? Array.from(new Set(spec.capabilities.map((c) => sanitizeText(c, 48)).filter(Boolean)))
      : [];

    const perms = spec.permissions && typeof spec.permissions === 'object' ? spec.permissions : {};
    const record = {
      id,
      name,
      type,
      description: sanitizeText(spec.description || '', 220),
      status,
      statusNote: sanitizeText(spec.statusNote || '', 120),
      registeredAt: nowIso,
      lastActiveAt: status === AGENT_STATES.ONLINE || status === AGENT_STATES.BUSY ? nowIso : null,
      capabilities,
      permissions: {
        canBroadcast: perms.canBroadcast !== false,
        canSendCommands: Boolean(perms.canSendCommands),
        canReceive: perms.canReceive !== false,
      },
    };

    this._agents.set(id, record);
    return { ...record, capabilities: [...record.capabilities], permissions: { ...record.permissions } };
  }

  /**
   * Unregister an agent by ID.
   * @param {string} agentId
   */
  unregisterAgent(agentId) {
    const id = String(agentId || '').trim().toLowerCase();
    const existing = this._agents.get(id);
    if (!existing) return null;
    this._agents.delete(id);
    return existing;
  }

  /**
   * Retrieve a safe snapshot of a registered agent.
   * @param {string} agentId
   */
  getAgent(agentId) {
    const id = String(agentId || '').trim().toLowerCase();
    const rec = this._agents.get(id);
    if (!rec) return null;
    return { ...rec, capabilities: [...rec.capabilities], permissions: { ...rec.permissions } };
  }

  hasAgent(agentId) {
    return this._agents.has(String(agentId || '').trim().toLowerCase());
  }

  /**
   * Update an agent's operational status.
   * @param {string} agentId
   * @param {string} status
   * @param {string} [note]
   */
  setAgentStatus(agentId, status, note = '') {
    const id = String(agentId || '').trim().toLowerCase();
    const rec = this._agents.get(id);
    if (!rec) {
      throw new Error(`Cannot update status: agent "${id}" is not registered.`);
    }
    if (!VALID_STATES.has(status)) {
      throw new Error(`Invalid agent status "${status}".`);
    }

    const previousStatus = rec.status;
    const previousNote = rec.statusNote;
    rec.status = status;
    if (note !== undefined && note !== null) {
      rec.statusNote = sanitizeText(note, 120);
    }
    if (status === AGENT_STATES.ONLINE || status === AGENT_STATES.BUSY) {
      rec.lastActiveAt = new Date().toISOString();
    }

    return {
      changed: previousStatus !== status,
      noteChanged: previousNote !== rec.statusNote,
      previousStatus,
      agent: this.getAgent(id),
    };
  }

  touchActivity(agentId) {
    const rec = this._agents.get(String(agentId || '').trim().toLowerCase());
    if (rec) {
      rec.lastActiveAt = new Date().toISOString();
    }
  }

  /**
   * List registered agents with optional status/type/text filters.
   * @param {{ status?: string, type?: string, query?: string }} [filter]
   */
  listAgents(filter = {}) {
    const statusFilter = filter.status && filter.status !== 'all' ? filter.status : null;
    const typeFilter = filter.type && filter.type !== 'all' ? filter.type.toLowerCase() : null;
    const q = filter.query ? String(filter.query).trim().toLowerCase() : '';

    const out = [];
    for (const rec of this._agents.values()) {
      if (statusFilter && rec.status !== statusFilter) continue;
      if (typeFilter && rec.type.toLowerCase() !== typeFilter) continue;
      if (q) {
        const hay = `${rec.id} ${rec.name} ${rec.type} ${rec.description} ${rec.capabilities.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      out.push({ ...rec, capabilities: [...rec.capabilities], permissions: { ...rec.permissions } });
    }
    return out;
  }

  /**
   * Discover registered agents supporting a specific capability.
   * @param {string} capability
   * @param {{ onlyAvailable?: boolean }} [options]
   */
  discoverByCapability(capability, { onlyAvailable = false } = {}) {
    const cap = String(capability || '').trim().toLowerCase();
    if (!cap) return [];
    return this.listAgents().filter((agent) => {
      const hasCap = agent.capabilities.some((c) => c.toLowerCase() === cap);
      if (!hasCap) return false;
      if (onlyAvailable) {
        return agent.status === AGENT_STATES.ONLINE || agent.status === AGENT_STATES.BUSY;
      }
      return true;
    });
  }

  getStats() {
    let online = 0;
    let offline = 0;
    let busy = 0;
    let paused = 0;
    let error = 0;
    let initializing = 0;

    for (const rec of this._agents.values()) {
      if (rec.status === AGENT_STATES.ONLINE) online += 1;
      else if (rec.status === AGENT_STATES.OFFLINE) offline += 1;
      else if (rec.status === AGENT_STATES.BUSY) busy += 1;
      else if (rec.status === AGENT_STATES.PAUSED) paused += 1;
      else if (rec.status === AGENT_STATES.ERROR) error += 1;
      else if (rec.status === AGENT_STATES.INITIALIZING) initializing += 1;
    }

    return {
      totalAgents: this._agents.size,
      onlineAgents: online,
      offlineAgents: offline,
      busyAgents: busy,
      pausedAgents: paused,
      errorAgents: error,
      initializingAgents: initializing,
    };
  }

  clear() {
    this._agents.clear();
  }
}
