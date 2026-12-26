/**
 * ARCANIS — The Arcane Vision Engine
 * Agent Communication Protocol Coordinator (Phase 04 — Milestone 01)
 *
 * Unifies AgentRegistry, InternalMessageEngine, CommunicationLogManager,
 * EventManager, StateManager, and StorageService into ARCANIS's local-first
 * communication backbone. Operates 100% locally without internet access.
 */

import {
  AGENT_STATES,
  DEFAULT_COMM_CONFIG,
  MESSAGE_PRIORITIES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  STORAGE_KEYS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { AgentRegistry } from './agent-registry.js';
import { InternalMessageEngine, validateMessage } from './message-engine.js';
import { CommunicationLogManager } from './communication-log.js';

export const MODULE_META = Object.freeze({
  name: 'AgentCommunicationProtocol',
  milestone: 'Phase 04 — Milestone 01',
  implemented: true,
});

export class AgentCommunicationProtocol {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;

    this.registry = new AgentRegistry();
    this.logManager = new CommunicationLogManager({ storageService });
    this.messageEngine = new InternalMessageEngine({
      registry: this.registry,
      config: DEFAULT_COMM_CONFIG,
      onMessageLifecycle: (kind, message, meta) => this._handleMessageLifecycle(kind, message, meta),
    });

    this._initialized = false;
    this._selectedAgentId = null;
    this._diagnostics = {
      lastRunAt: null,
      overallHealth: 'NOT_RUN',
      summary: { pass: 0, warn: 0, fail: 0, total: 0 },
      checks: [],
    };
    this._lastError = null;
    this._unsubs = [];
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadConfig();
    await this.logManager.loadLogs();
    this._syncState();
  }

  // ---- Agent Lifecycle ----

  registerAgent(spec, handler = null) {
    const agent = this.registry.registerAgent(spec);
    if (typeof handler === 'function') {
      this.messageEngine.setHandler(agent.id, handler);
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.COMM_AGENT_REGISTERED, {
      agentId: agent.id,
      name: agent.name,
      status: agent.status,
    });
    return agent;
  }

  unregisterAgent(agentId) {
    const removed = this.registry.unregisterAgent(agentId);
    if (!removed) return false;
    this.messageEngine.removeHandler(removed.id);
    if (this._selectedAgentId === removed.id) {
      this._selectedAgentId = null;
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.COMM_AGENT_REMOVED, {
      agentId: removed.id,
      name: removed.name,
    });
    return true;
  }

  updateAgentStatus(agentId, status, note = '') {
    if (!this.registry.hasAgent(agentId)) return null;
    const result = this.registry.setAgentStatus(agentId, status, note);
    if (result.changed || result.noteChanged) {
      this._syncState();
    }
    if (result.changed) {
      this.eventManager.emit(SYSTEM_EVENTS.COMM_AGENT_STATUS_CHANGED, {
        agentId: result.agent.id,
        previousStatus: result.previousStatus,
        status: result.agent.status,
        note: result.agent.statusNote,
      });
    }
    return result.agent;
  }

  discoverAgents(filter = {}) {
    if (filter.capability) {
      return this.registry.discoverByCapability(filter.capability, {
        onlyAvailable: Boolean(filter.onlyAvailable),
      });
    }
    return this.registry.listAgents(filter);
  }

  selectAgent(agentId) {
    this._selectedAgentId = agentId && this.registry.hasAgent(agentId) ? String(agentId).toLowerCase() : null;
    this._syncState();
  }

  // ---- Messaging API ----

  sendMessage(spec) {
    const outcome = this.messageEngine.send(spec);
    this._syncState();
    return outcome;
  }

  broadcastMessage({ senderId, type = MESSAGE_TYPES.INFORMATION, payload = null, priority = MESSAGE_PRIORITIES.NORMAL, ttlMs } = {}) {
    return this.sendMessage({
      senderId,
      receiverId: '*',
      type,
      payload,
      priority,
      ttlMs,
    });
  }

  // ---- Configuration & Logs ----

  updateConfig(patch = {}) {
    const current = this.messageEngine.getConfig();
    const next = {
      ...current,
      ...patch,
      logRetention: this.logManager.setRetentionLimit(patch.logRetention ?? current.logRetention),
    };
    this.messageEngine.updateConfig(next);
    if (this.storageService) {
      try {
        this.storageService.setLocal(STORAGE_KEYS.COMM_CONFIG, next);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
    return next;
  }

  async clearLogs() {
    await this.logManager.clearLogs();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.COMM_LOG_CLEARED, {
      timestamp: new Date().toISOString(),
    });
    return true;
  }

  // ---- Communication Diagnostics ----

  runDiagnostics() {
    const checks = [];
    const stats = this.registry.getStats();

    // 1. Agent Registry Check
    checks.push({
      id: 'comm-registry',
      name: 'Agent Registry',
      status: stats.totalAgents > 0 ? 'PASS' : 'WARN',
      detail: `${stats.totalAgents} registered agent(s) (${stats.onlineAgents} online, ${stats.offlineAgents} offline).`,
    });

    // 2. Message Schema & Size Validation Guard
    const badCheck = validateMessage({ senderId: 'core-system', receiverId: 'diagnostics', type: 'INVALID_TYPE', payload: () => {} });
    checks.push({
      id: 'comm-validation',
      name: 'Message Validation & Security Guard',
      status: !badCheck.valid ? 'PASS' : 'FAIL',
      detail: !badCheck.valid
        ? 'Invalid message types and non-data payloads are strictly rejected.'
        : 'Message validator failed to reject unsafe payload.',
    });

    // 3. Local Event Bus Connectivity
    let busOk = false;
    const unsub = this.eventManager.on('comm:diag-probe', () => {
      busOk = true;
    });
    this.eventManager.emit('comm:diag-probe', { ok: true });
    unsub();
    checks.push({
      id: 'comm-event-bus',
      name: 'Event Bus Integration',
      status: busOk ? 'PASS' : 'FAIL',
      detail: busOk ? 'EventManager synchronous round-trip verified.' : 'EventManager probe failed.',
    });

    // 4. Local Log Storage (IndexedDB / Fallback)
    const idbReady = Boolean(this.stateManager.getSlice('storage')?.indexedDbReady);
    checks.push({
      id: 'comm-log-storage',
      name: 'Communication Log Storage',
      status: idbReady ? 'PASS' : 'WARN',
      detail: idbReady
        ? `IndexedDB communication_logs store ready (retention: ${this.logManager.getRetentionLimit()}).`
        : 'IndexedDB unavailable; operating with in-memory log fallback.',
    });

    // 5. Local-Only Offline Capability
    checks.push({
      id: 'comm-offline-local',
      name: 'Offline Local Routing',
      status: this.messageEngine.isActive() ? 'PASS' : 'FAIL',
      detail: this.messageEngine.isActive()
        ? 'Internal agent communication operates 100% locally with zero internet dependency.'
        : 'Internal message engine is currently shut down.',
    });

    // 6. Live Direct Ping & Acknowledgement Round-Trip
    let pingStatus = 'WARN';
    let pingDetail = 'Online diagnostics agent unavailable for live ping.';
    if (this.registry.hasAgent('core-system') && this.registry.hasAgent('diagnostics')) {
      const res = this.sendMessage({
        senderId: 'core-system',
        receiverId: 'diagnostics',
        type: MESSAGE_TYPES.DIAGNOSTIC_REPORT,
        priority: MESSAGE_PRIORITIES.LOW,
        payload: { probe: 'comm-diagnostics', ts: Date.now() },
        expectAck: true,
        timeoutMs: 1000,
      });
      if (res.ok && res.message.status === MESSAGE_STATUSES.ACKNOWLEDGED) {
        pingStatus = 'PASS';
        pingDetail = `Direct ping core-system → diagnostics acknowledged (${res.message.id}).`;
      } else {
        pingStatus = 'FAIL';
        pingDetail = res.message?.error || 'Direct ping did not receive acknowledgement.';
      }
    }
    checks.push({
      id: 'comm-roundtrip',
      name: 'Direct Messaging & Ack Round-Trip',
      status: pingStatus,
      detail: pingDetail,
    });

    const pass = checks.filter((c) => c.status === 'PASS').length;
    const warn = checks.filter((c) => c.status === 'WARN').length;
    const fail = checks.filter((c) => c.status === 'FAIL').length;
    const overallHealth = fail > 0 ? 'ISSUES_FOUND' : warn > 0 ? 'DEGRADED' : 'HEALTHY';

    this._diagnostics = {
      lastRunAt: new Date().toISOString(),
      overallHealth,
      summary: { pass, warn, fail, total: checks.length },
      checks,
    };

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.COMM_DIAGNOSTICS_COMPLETED, {
      overallHealth,
      summary: this._diagnostics.summary,
    });
    return this._diagnostics;
  }

  // ---- Safe Shutdown & Teardown ----

  shutdown(reason = 'Communication shutdown') {
    this.messageEngine.shutdown();
    for (const agent of this.registry.listAgents()) {
      if (agent.status !== AGENT_STATES.OFFLINE) {
        this.registry.setAgentStatus(agent.id, AGENT_STATES.OFFLINE, reason);
      }
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.COMM_SHUTDOWN, { reason });
  }

  destroy() {
    this.shutdown('Protocol destroyed');
    for (const unsub of this._unsubs) {
      if (typeof unsub === 'function') unsub();
    }
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal Helpers ----

  _handleMessageLifecycle(kind, message, meta) {
    void this.logManager.recordMessage(message).then(() => {
      this._syncState();
    });

    if (kind === 'sent') {
      this.eventManager.emit(SYSTEM_EVENTS.COMM_MESSAGE_SENT, {
        messageId: message.id,
        senderId: message.senderId,
        receiverId: message.receiverId,
        type: message.type,
        priority: message.priority,
      });
    } else if (kind === 'delivered') {
      this.eventManager.emit(SYSTEM_EVENTS.COMM_MESSAGE_DELIVERED, {
        messageId: message.id,
        senderId: message.senderId,
        receiverId: message.receiverId,
        ...meta,
      });
    } else if (kind === 'acknowledged') {
      this.eventManager.emit(SYSTEM_EVENTS.COMM_MESSAGE_ACKNOWLEDGED, {
        messageId: message.id,
        receiverId: meta?.receiverId,
      });
    } else if (kind === 'failed') {
      this._lastError = message.error || 'Message delivery failed.';
      this.eventManager.emit(SYSTEM_EVENTS.COMM_MESSAGE_FAILED, {
        messageId: message.id,
        senderId: message.senderId,
        receiverId: message.receiverId,
        status: message.status,
        error: message.error,
      });
    }
  }

  _loadConfig() {
    if (!this.storageService) return;
    try {
      const saved = this.storageService.getLocal(STORAGE_KEYS.COMM_CONFIG, null);
      if (saved && typeof saved === 'object') {
        const merged = { ...DEFAULT_COMM_CONFIG, ...saved };
        this.messageEngine.updateConfig(merged);
        this.logManager.setRetentionLimit(merged.logRetention);
      }
    } catch {
      // Safe fallback
    }
  }

  _syncState() {
    const regStats = this.registry.getStats();
    const msgStats = this.messageEngine.getStats();

    this.stateManager.updateSlice('communication', {
      initialized: this._initialized,
      active: this.messageEngine.isActive(),
      agents: this.registry.listAgents(),
      stats: {
        totalAgents: regStats.totalAgents,
        onlineAgents: regStats.onlineAgents,
        offlineAgents: regStats.offlineAgents,
        busyAgents: regStats.busyAgents,
        errorAgents: regStats.errorAgents,
        activeMessages: msgStats.activeMessages,
        deliveredMessages: msgStats.deliveredMessages,
        acknowledgedMessages: msgStats.acknowledgedMessages,
        failedMessages: msgStats.failedMessages,
      },
      recentMessages: this.messageEngine.getRecentMessages(30),
      logs: this.logManager.getLogs(),
      selectedAgentId: this._selectedAgentId,
      diagnostics: this._diagnostics,
      config: this.messageEngine.getConfig(),
      lastError: this._lastError,
    });
  }
}
