/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Internal Message Engine (Phase 04 — Milestone 01)
 *
 * Handles structured local messaging between registered ARCANIS agents:
 * - Direct & Broadcast routing
 * - Strict schema, permission, prototype-safety & byte-size validation
 * - Priority ranking (CRITICAL > HIGH > NORMAL > LOW)
 * - Duplicate message ID rejection
 * - Expiration (TTL) & Acknowledgement Timeout enforcement
 * - Offline / Paused / Error receiver handling
 * - Handler error isolation & safe shutdown
 *
 * SECURITY: Messages are strictly JSON-safe data envelopes. Never evaluates
 * strings as code, never allows function/symbol payloads, and never bypasses
 * browser security restrictions.
 */

import {
  AGENT_STATES,
  DEFAULT_COMM_CONFIG,
  MESSAGE_PRIORITIES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'InternalMessageEngine',
  milestone: 'Phase 04 — Milestone 01',
  implemented: true,
});

const VALID_TYPES = new Set(Object.values(MESSAGE_TYPES));
const VALID_PRIORITIES = new Set(Object.values(MESSAGE_PRIORITIES));
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export const PRIORITY_WEIGHTS = Object.freeze({
  [MESSAGE_PRIORITIES.CRITICAL]: 4,
  [MESSAGE_PRIORITIES.HIGH]: 3,
  [MESSAGE_PRIORITIES.NORMAL]: 2,
  [MESSAGE_PRIORITIES.LOW]: 1,
});

/**
 * Recursively verify a payload contains only JSON-safe primitives/objects/arrays
 * and no functions, symbols, circular references, or prototype-pollution keys.
 */
function inspectSafePayload(node, seen = new Set(), depth = 0) {
  if (depth > 8) {
    return { valid: false, error: 'Payload nesting depth exceeds maximum allowed depth (8).' };
  }
  if (node === null || node === undefined) return { valid: true };
  const t = typeof node;
  if (t === 'string' || t === 'number' || t === 'boolean') {
    if (t === 'number' && !Number.isFinite(node)) {
      return { valid: false, error: 'Payload contains non-finite number (NaN/Infinity).' };
    }
    return { valid: true };
  }
  if (t === 'function' || t === 'symbol' || t === 'bigint') {
    return { valid: false, error: `Disallowed payload value type "${t}". Only plain data is permitted.` };
  }
  if (seen.has(node)) {
    return { valid: false, error: 'Payload contains a circular object reference.' };
  }
  seen.add(node);

  if (Array.isArray(node)) {
    for (const item of node) {
      const check = inspectSafePayload(item, seen, depth + 1);
      if (!check.valid) return check;
    }
    return { valid: true };
  }

  for (const key of Object.keys(node)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return { valid: false, error: `Disallowed payload property "${key}".` };
    }
    const check = inspectSafePayload(node[key], seen, depth + 1);
    if (!check.valid) return check;
  }

  return { valid: true };
}

/**
 * Validate a structured agent message envelope and enforce byte size limits.
 * @param {object} raw
 * @param {{ maxPayloadBytes?: number }} [config]
 */
export function validateMessage(raw, config = DEFAULT_COMM_CONFIG) {
  if (!raw || typeof raw !== 'object') {
    return { valid: false, error: 'Message must be a structured object.' };
  }
  const senderId = String(raw.senderId || '').trim().toLowerCase();
  const receiverId = String(raw.receiverId || '').trim().toLowerCase();
  const type = String(raw.type || '').trim().toUpperCase();
  const priority = String(raw.priority || MESSAGE_PRIORITIES.NORMAL).trim().toUpperCase();

  if (!senderId) return { valid: false, error: 'Message requires senderId.' };
  if (!receiverId) return { valid: false, error: 'Message requires receiverId (or "*" for broadcast).' };
  if (!VALID_TYPES.has(type)) {
    return { valid: false, error: `Unsupported message type "${raw.type}".` };
  }
  if (!VALID_PRIORITIES.has(priority)) {
    return { valid: false, error: `Unsupported message priority "${raw.priority}".` };
  }

  const payloadCheck = inspectSafePayload(raw.payload);
  if (!payloadCheck.valid) {
    return payloadCheck;
  }

  let serializedPayload = 'null';
  try {
    serializedPayload = JSON.stringify(raw.payload ?? null);
  } catch {
    return { valid: false, error: 'Payload cannot be serialized safely to JSON.' };
  }

  const maxBytes = Number(config?.maxPayloadBytes) || DEFAULT_COMM_CONFIG.maxPayloadBytes;
  const byteSize = typeof TextEncoder !== 'undefined'
    ? new TextEncoder().encode(serializedPayload).length
    : serializedPayload.length * 2;

  if (byteSize > maxBytes) {
    return {
      valid: false,
      error: `Payload size (${byteSize} bytes) exceeds limit (${maxBytes} bytes).`,
    };
  }

  return {
    valid: true,
    byteSize,
    safePayload: JSON.parse(serializedPayload),
    normalized: {
      senderId,
      receiverId,
      type,
      priority,
    },
  };
}

export class InternalMessageEngine {
  /**
   * @param {{
   *   registry: import('./agent-registry.js').AgentRegistry,
   *   config?: object,
   *   onMessageLifecycle?: (eventType: string, message: object, meta?: object) => void,
   * }} deps
   */
  constructor({ registry, config = DEFAULT_COMM_CONFIG, onMessageLifecycle = null }) {
    this.registry = registry;
    this._config = { ...DEFAULT_COMM_CONFIG, ...config };
    this._onLifecycle = typeof onMessageLifecycle === 'function' ? onMessageLifecycle : null;

    /** @type {Map<string, (msg: object, helpers: { ack: (detail?: string) => boolean }) => unknown>} */
    this._handlers = new Map();
    /** @type {Map<string, number>} */
    this._seenMessageIds = new Map();
    /** @type {Map<string, { message: object, timerId: any, resolveAck: (val: object) => void }>} */
    this._pendingAcks = new Map();
    /** @type {Array<object>} */
    this._recentMessages = [];

    this._counter = 0;
    this._active = true;
    this._stats = {
      activeMessages: 0,
      deliveredMessages: 0,
      acknowledgedMessages: 0,
      failedMessages: 0,
    };
  }

  updateConfig(patch = {}) {
    this._config = { ...this._config, ...patch };
  }

  getConfig() {
    return { ...this._config };
  }

  isActive() {
    return this._active;
  }

  /**
   * Attach a local message handler for a registered agent.
   * @param {string} agentId
   * @param {(msg: object, ctx: { ack: (detail?: string) => boolean }) => unknown} handler
   */
  setHandler(agentId, handler) {
    const id = String(agentId || '').trim().toLowerCase();
    if (typeof handler === 'function') {
      this._handlers.set(id, handler);
    } else {
      this._handlers.delete(id);
    }
  }

  removeHandler(agentId) {
    this._handlers.delete(String(agentId || '').trim().toLowerCase());
  }

  /**
   * Send a direct or broadcast message through validation, duplicate guard,
   * permission checks, expiration check, and error-isolated routing.
   * @param {{
   *   id?: string,
   *   senderId: string,
   *   receiverId: string,
   *   type: string,
   *   payload?: unknown,
   *   priority?: string,
   *   ttlMs?: number,
   *   expiresAt?: number,
   *   expectAck?: boolean,
   *   timeoutMs?: number,
   * }} spec
   */
  send(spec) {
    if (!this._active) {
      return this._rejectEnvelope(spec, 'Communication engine is shut down.', MESSAGE_STATUSES.FAILED);
    }

    const validation = validateMessage(spec, this._config);
    if (!validation.valid) {
      return this._rejectEnvelope(spec, validation.error, MESSAGE_STATUSES.REJECTED);
    }

    const nowMs = Date.now();
    this._pruneSeenIds(nowMs);

    this._counter += 1;
    const messageId = spec.id ? String(spec.id).trim() : `MSG-${nowMs}-${this._counter}`;

    // Duplicate message ID guard
    if (this._seenMessageIds.has(messageId)) {
      return this._rejectEnvelope(
        { ...spec, id: messageId },
        `Duplicate message ID "${messageId}" blocked.`,
        MESSAGE_STATUSES.REJECTED
      );
    }
    this._seenMessageIds.set(messageId, nowMs);

    const { senderId, receiverId, type, priority } = validation.normalized;
    const sender = this.registry.getAgent(senderId);
    if (!sender) {
      return this._rejectEnvelope(
        { ...spec, id: messageId },
        `Sender agent "${senderId}" is not registered.`,
        MESSAGE_STATUSES.REJECTED
      );
    }

    // Permission checks
    if (type === MESSAGE_TYPES.COMMAND && !sender.permissions.canSendCommands) {
      return this._rejectEnvelope(
        { ...spec, id: messageId },
        `Sender "${senderId}" lacks permission to send COMMAND messages.`,
        MESSAGE_STATUSES.REJECTED
      );
    }
    if (receiverId === '*' && !sender.permissions.canBroadcast) {
      return this._rejectEnvelope(
        { ...spec, id: messageId },
        `Sender "${senderId}" lacks permission to broadcast messages.`,
        MESSAGE_STATUSES.REJECTED
      );
    }

    const ttlMs = Number.isFinite(Number(spec.ttlMs))
      ? Number(spec.ttlMs)
      : this._config.defaultTtlMs;
    const expiresAt = Number.isFinite(Number(spec.expiresAt))
      ? Number(spec.expiresAt)
      : nowMs + ttlMs;

    const envelope = {
      id: messageId,
      senderId,
      receiverId,
      type,
      payload: validation.safePayload,
      priority,
      priorityWeight: PRIORITY_WEIGHTS[priority] || 2,
      byteSize: validation.byteSize,
      timestamp: new Date(nowMs).toISOString(),
      expiresAt,
      status: MESSAGE_STATUSES.PENDING,
      acknowledgedBy: [],
      error: null,
    };

    // Expiration check before routing
    if (expiresAt < nowMs) {
      envelope.status = MESSAGE_STATUSES.EXPIRED;
      envelope.error = 'Message expired before delivery.';
      this._stats.failedMessages += 1;
      this._recordRecent(envelope);
      this._emit('failed', envelope);
      return { ok: false, message: envelope, deliveries: [] };
    }

    this.registry.touchActivity(senderId);
    this._emit('sent', envelope);

    if (receiverId === '*') {
      return this._deliverBroadcast(envelope, spec);
    }
    return this._deliverDirect(envelope, spec);
  }

  /**
   * Explicitly acknowledge a delivered message.
   * @param {string} messageId
   * @param {string} receiverId
   * @param {string} [detail]
   */
  acknowledge(messageId, receiverId, detail = 'Acknowledged') {
    const pending = this._pendingAcks.get(messageId);
    const msg = pending?.message || this._recentMessages.find((m) => m.id === messageId);
    if (!msg) return false;
    if (msg.status === MESSAGE_STATUSES.TIMED_OUT || msg.status === MESSAGE_STATUSES.EXPIRED) {
      return false;
    }

    if (!msg.acknowledgedBy.includes(receiverId)) {
      msg.acknowledgedBy.push(receiverId);
    }
    msg.status = MESSAGE_STATUSES.ACKNOWLEDGED;
    msg.ackDetail = String(detail || 'Acknowledged').slice(0, 120);

    if (pending) {
      if (pending.timerId) clearTimeout(pending.timerId);
      this._pendingAcks.delete(messageId);
      this._stats.activeMessages = this._pendingAcks.size;
      if (typeof pending.resolveAck === 'function') {
        pending.resolveAck({ ok: true, status: MESSAGE_STATUSES.ACKNOWLEDGED, message: msg });
      }
    }

    this._stats.acknowledgedMessages += 1;
    this._emit('acknowledged', msg, { receiverId, detail: msg.ackDetail });
    return true;
  }

  /**
   * Sort an array of messages by priority descending, then timestamp ascending.
   * @param {Array<object>} messages
   */
  sortByPriority(messages) {
    return [...messages].sort((a, b) => {
      const wDiff = (PRIORITY_WEIGHTS[b.priority] || 0) - (PRIORITY_WEIGHTS[a.priority] || 0);
      if (wDiff !== 0) return wDiff;
      return String(a.timestamp || '').localeCompare(String(b.timestamp || ''));
    });
  }

  getRecentMessages(limit = 30) {
    return this._recentMessages.slice(0, limit);
  }

  getStats() {
    return {
      ...this._stats,
      activeMessages: this._pendingAcks.size,
    };
  }

  /**
   * Safely shut down pending timers and halt new message routing.
   */
  shutdown() {
    this._active = false;
    for (const [id, entry] of this._pendingAcks.entries()) {
      if (entry.timerId) clearTimeout(entry.timerId);
      entry.message.status = MESSAGE_STATUSES.FAILED;
      entry.message.error = 'Communication engine shut down before acknowledgement.';
      if (typeof entry.resolveAck === 'function') {
        entry.resolveAck({ ok: false, status: MESSAGE_STATUSES.FAILED, message: entry.message });
      }
      this._pendingAcks.delete(id);
    }
    this._stats.activeMessages = 0;
  }

  restart() {
    this._active = true;
  }

  // ---- Internal Routing ----

  _deliverDirect(envelope, spec) {
    const target = this.registry.getAgent(envelope.receiverId);
    if (!target) {
      envelope.status = MESSAGE_STATUSES.FAILED;
      envelope.error = `Receiver agent "${envelope.receiverId}" is not registered.`;
      this._stats.failedMessages += 1;
      this._recordRecent(envelope);
      this._emit('failed', envelope);
      return { ok: false, message: envelope, deliveries: [] };
    }

    if (!target.permissions.canReceive) {
      envelope.status = MESSAGE_STATUSES.REJECTED;
      envelope.error = `Receiver "${target.id}" does not permit incoming messages.`;
      this._stats.failedMessages += 1;
      this._recordRecent(envelope);
      this._emit('failed', envelope);
      return { ok: false, message: envelope, deliveries: [] };
    }

    if (
      target.status === AGENT_STATES.OFFLINE ||
      target.status === AGENT_STATES.PAUSED ||
      target.status === AGENT_STATES.ERROR
    ) {
      envelope.status = MESSAGE_STATUSES.FAILED;
      envelope.error = `Receiver "${target.name}" is currently ${target.status}.`;
      this._stats.failedMessages += 1;
      this._recordRecent(envelope);
      this._emit('failed', envelope);
      return { ok: false, message: envelope, deliveries: [] };
    }

    const expectAck = Boolean(spec.expectAck);
    const timeoutMs = Math.max(
      20,
      Number(spec.timeoutMs) || this._config.defaultTimeoutMs
    );

    let ackPromise = null;
    if (expectAck) {
      let resolveAck;
      ackPromise = new Promise((resolve) => {
        resolveAck = resolve;
      });
      const timerId = setTimeout(() => {
        const pending = this._pendingAcks.get(envelope.id);
        if (!pending) return;
        this._pendingAcks.delete(envelope.id);
        this._stats.activeMessages = this._pendingAcks.size;
        envelope.status = MESSAGE_STATUSES.TIMED_OUT;
        envelope.error = `No acknowledgement from "${target.id}" within ${timeoutMs}ms.`;
        this._stats.failedMessages += 1;
        this._emit('failed', envelope);
        resolveAck({ ok: false, status: MESSAGE_STATUSES.TIMED_OUT, message: envelope });
      }, timeoutMs);

      this._pendingAcks.set(envelope.id, { message: envelope, timerId, resolveAck });
      this._stats.activeMessages = this._pendingAcks.size;
    }

    envelope.status = MESSAGE_STATUSES.DELIVERED;
    this._stats.deliveredMessages += 1;
    this._recordRecent(envelope);
    this.registry.touchActivity(target.id);
    this._emit('delivered', envelope, { receiverId: target.id });

    // Invoke isolated agent handler
    const handler = this._handlers.get(target.id);
    let handlerResponse = null;
    if (handler) {
      try {
        handlerResponse = handler(envelope, {
          ack: (detail) => this.acknowledge(envelope.id, target.id, detail),
        });
      } catch (err) {
        envelope.status = MESSAGE_STATUSES.FAILED;
        envelope.error = `Handler error in "${target.id}": ${err?.message || String(err)}`;
        this._stats.failedMessages += 1;
        if (this._pendingAcks.has(envelope.id)) {
          const p = this._pendingAcks.get(envelope.id);
          if (p.timerId) clearTimeout(p.timerId);
          this._pendingAcks.delete(envelope.id);
          this._stats.activeMessages = this._pendingAcks.size;
          p.resolveAck?.({ ok: false, status: MESSAGE_STATUSES.FAILED, message: envelope });
        }
        this._emit('failed', envelope);
        return { ok: false, message: envelope, deliveries: [{ agentId: target.id, ok: false, error: envelope.error }], ackPromise };
      }
    }

    return {
      ok: true,
      message: envelope,
      deliveries: [{ agentId: target.id, ok: true, response: handlerResponse }],
      ackPromise,
    };
  }

  _deliverBroadcast(envelope) {
    const candidates = this.registry
      .listAgents()
      .filter(
        (a) =>
          a.id !== envelope.senderId &&
          a.permissions.canReceive &&
          (a.status === AGENT_STATES.ONLINE || a.status === AGENT_STATES.BUSY)
      );

    if (candidates.length === 0) {
      envelope.status = MESSAGE_STATUSES.FAILED;
      envelope.error = 'Broadcast had 0 online eligible recipient agents.';
      this._stats.failedMessages += 1;
      this._recordRecent(envelope);
      this._emit('failed', envelope);
      return { ok: false, message: envelope, deliveries: [] };
    }

    const deliveries = [];
    for (const target of candidates) {
      this.registry.touchActivity(target.id);
      const handler = this._handlers.get(target.id);
      if (handler) {
        try {
          const response = handler(envelope, {
            ack: (detail) => this.acknowledge(envelope.id, target.id, detail),
          });
          deliveries.push({ agentId: target.id, ok: true, response });
        } catch (err) {
          // Isolate handler error so remaining broadcast recipients still receive the message
          deliveries.push({
            agentId: target.id,
            ok: false,
            error: err?.message || String(err),
          });
        }
      } else {
        deliveries.push({ agentId: target.id, ok: true, response: null });
      }
    }

    const succeeded = deliveries.filter((d) => d.ok).length;
    if (envelope.status === MESSAGE_STATUSES.PENDING) {
      envelope.status = succeeded > 0 ? MESSAGE_STATUSES.DELIVERED : MESSAGE_STATUSES.FAILED;
    }
    if (succeeded > 0) {
      this._stats.deliveredMessages += 1;
      this._recordRecent(envelope);
      this._emit('delivered', envelope, { recipientCount: succeeded });
    } else {
      envelope.error = 'All broadcast recipient handlers failed.';
      this._stats.failedMessages += 1;
      this._recordRecent(envelope);
      this._emit('failed', envelope);
    }

    return { ok: succeeded > 0, message: envelope, deliveries };
  }

  _rejectEnvelope(spec, reason, status) {
    const nowIso = new Date().toISOString();
    const failed = {
      id: spec?.id ? String(spec.id) : `MSG-REJ-${Date.now()}-${++this._counter}`,
      senderId: String(spec?.senderId || 'unknown'),
      receiverId: String(spec?.receiverId || 'unknown'),
      type: String(spec?.type || 'UNKNOWN'),
      payload: null,
      priority: String(spec?.priority || MESSAGE_PRIORITIES.NORMAL),
      timestamp: nowIso,
      status,
      acknowledgedBy: [],
      error: reason,
    };
    this._stats.failedMessages += 1;
    this._recordRecent(failed);
    this._emit('failed', failed);
    return { ok: false, message: failed, deliveries: [] };
  }

  _recordRecent(envelope) {
    this._recentMessages.unshift(envelope);
    if (this._recentMessages.length > 60) {
      this._recentMessages.length = 60;
    }
  }

  _pruneSeenIds(nowMs) {
    const cutoff = nowMs - (this._config.duplicateWindowMs || DEFAULT_COMM_CONFIG.duplicateWindowMs);
    for (const [id, seenAt] of this._seenMessageIds.entries()) {
      if (seenAt < cutoff) {
        this._seenMessageIds.delete(id);
      }
    }
  }

  _emit(kind, message, meta = {}) {
    if (this._onLifecycle) {
      try {
        this._onLifecycle(kind, message, meta);
      } catch {
        // Isolate observer errors
      }
    }
  }
}
