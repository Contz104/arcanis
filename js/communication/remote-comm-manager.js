/**
 * ARCANIS — The Arcane Vision Engine
 * Remote Communication Manager (Phase 04 — Milestone 02)
 *
 * Orchestrates RemoteDeviceRegistry, DevicePairingManager, RemoteConnectionEngine,
 * IndexedDB offline queue (`remote_queue`), per-device permission enforcement,
 * duplicate/replay protection, Network Diagnostics, and full integration with
 * Milestone 01's AgentCommunicationProtocol & NotificationCenter.
 *
 * STRICT SECURITY & PRIVACY:
 * - Never executes incoming messages as code.
 * - Never allows remote devices to activate camera, microphone, or location.
 * - Rejects unpaired, revoked, oversized, or duplicate remote messages.
 * - Never fabricates latency, bandwidth, or connection quality values.
 */

import {
  AGENT_STATES,
  DEFAULT_REMOTE_CONFIG,
  DEVICE_STATES,
  MESSAGE_PRIORITIES,
  MESSAGE_STATUSES,
  MESSAGE_TYPES,
  PAIRING_STATUSES,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { validateMessage } from './message-engine.js';
import { RemoteDeviceRegistry } from './remote-device-registry.js';
import { DevicePairingManager } from './device-pairing.js';
import { RemoteConnectionEngine } from './remote-connection-engine.js';

export const MODULE_META = Object.freeze({
  name: 'RemoteCommunicationManager',
  milestone: 'Phase 04 — Milestone 02',
  implemented: true,
});

const BLOCKED_REMOTE_ACTIONS = new Set([
  'start-camera',
  'activate-camera',
  'camera',
  'microphone',
  'audio-capture',
  'geolocation',
  'location',
  'eval',
  'exec',
  'shell',
  'script',
]);

function containsBlockedHardwareAction(payload) {
  if (!payload || typeof payload !== 'object') return false;
  const action = String(payload.action || payload.command || '').trim().toLowerCase();
  if (action && BLOCKED_REMOTE_ACTIONS.has(action)) return true;
  if (payload.activateCamera || payload.activateMicrophone || payload.requestLocation) return true;
  return false;
}

export class RemoteCommunicationManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('./communication-protocol.js').AgentCommunicationProtocol | null,
   *   notificationCenter?: object | null,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    storageService = null,
    communicationProtocol = null,
    notificationCenter = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;
    this.notificationCenter = notificationCenter;

    this.deviceRegistry = new RemoteDeviceRegistry({ storageService });
    this.pairingManager = new DevicePairingManager({
      deviceRegistry: this.deviceRegistry,
      pairingExpiryMs: DEFAULT_REMOTE_CONFIG.pairingExpiryMs,
    });
    this.connectionEngine = new RemoteConnectionEngine({
      localDeviceProvider: () => this.deviceRegistry.getLocalDevice(),
      config: DEFAULT_REMOTE_CONFIG,
      onFrame: (deviceId, frame) => {
        void this._handleIncomingFrame(deviceId, frame);
      },
      onStateChange: (deviceId, state, error) => {
        void this._handleDeviceStateChange(deviceId, state, error);
      },
      onRttMeasured: (deviceId, rttMs) => {
        this._lastMeasuredRttMs = rttMs;
        this._lastCommunicationAt = new Date().toISOString();
        this._syncState();
      },
      onSignalingChange: (status, error) => {
        if (error) this._recordError('Signaling', error);
        this._syncState();
      },
    });

    this._initialized = false;
    this._config = { ...DEFAULT_REMOTE_CONFIG };
    this._selectedDeviceId = null;
    this._queue = [];
    this._incomingMessages = [];
    this._outgoingMessages = [];
    this._errors = [];
    /** @type {Map<string, number>} */
    this._seenRemoteIds = new Map();
    this._lastCommunicationAt = null;
    this._lastMeasuredRttMs = null;
    this._diagnostics = {
      lastRunAt: null,
      overallHealth: 'NOT_RUN',
      summary: { pass: 0, warn: 0, fail: 0, total: 0 },
      checks: [],
    };
    this._msgSeq = 0;
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadConfig();
    await this.deviceRegistry.init();
    await this._loadPersistedQueue();
    this.connectionEngine.init();

    // Integrate into Milestone 01 Agent Communication Protocol as a real bridge agent
    if (this.communicationProtocol && !this.communicationProtocol.registry.hasAgent('remote-bridge')) {
      this.communicationProtocol.registerAgent(
        {
          id: 'remote-bridge',
          name: 'Remote Bridge Agent',
          type: 'remote',
          description: 'Bridges validated messages between local ARCANIS agents and paired remote devices.',
          status: AGENT_STATES.ONLINE,
          statusNote: 'Remote bridge ready',
          capabilities: ['remote-messaging', 'device-pairing', 'offline-queue'],
          permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
        },
        (msg, { ack }) => {
          ack('Remote Bridge Agent received internal message');
          return {
            connectedDevices: this.deviceRegistry.getStats().connectedDevices,
            queuedMessages: this._queue.length,
          };
        }
      );
    }

    this._syncState();
  }

  // ---- Local Identity & Device Management ----

  setLocalDisplayName(name) {
    const updated = this.deviceRegistry.setLocalDisplayName(name);
    this._syncState();
    return updated;
  }

  selectDevice(deviceId) {
    const clean = deviceId ? String(deviceId).toUpperCase() : null;
    this._selectedDeviceId = clean && this.deviceRegistry.getDevice(clean) ? clean : null;
    this._syncState();
  }

  async updateDevicePermissions(deviceId, patch) {
    const updated = await this.deviceRegistry.setPermissions(deviceId, patch);
    if (updated) {
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_DEVICE_UPDATED, {
        deviceId: updated.deviceId,
        permissions: updated.permissions,
      });
    }
    return updated;
  }

  async revokeDevice(deviceId) {
    this.connectionEngine.disconnect(deviceId, 'Pairing revoked by user');
    const updated = await this.deviceRegistry.revokeDevice(deviceId);
    // Drop queued messages for revoked device
    await this._removeQueuedForDevice(deviceId);
    this._syncState();
    if (updated) {
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_PAIRING_REVOKED, {
        deviceId: updated.deviceId,
      });
    }
    return updated;
  }

  async removeDevice(deviceId) {
    this.connectionEngine.disconnect(deviceId, 'Device removed');
    await this._removeQueuedForDevice(deviceId);
    const removed = await this.deviceRegistry.removeDevice(deviceId);
    if (this._selectedDeviceId === String(deviceId).toUpperCase()) {
      this._selectedDeviceId = null;
    }
    this._syncState();
    if (removed) {
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_DEVICE_REMOVED, {
        deviceId: String(deviceId).toUpperCase(),
      });
    }
    return removed;
  }

  // ---- Pairing Workflows (QR, Pairing Code, Manual) ----

  createPairingChallenge(options = {}) {
    const challenge = this.pairingManager.createPairingChallenge(options);
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.REMOTE_PAIRING_CREATED, {
      pairingId: challenge.pairingId,
      code: challenge.code,
      expiresAt: challenge.expiresAt,
    });
    return challenge;
  }

  submitQrPairing(qrString, nowMs) {
    const res = this.pairingManager.submitQrPairing(qrString, nowMs);
    this._syncState();
    return res;
  }

  async scanCameraQr(videoEl) {
    const res = await this.pairingManager.scanCameraQr(videoEl);
    this._syncState();
    return res;
  }

  submitPairingCode(code, remoteMeta, nowMs) {
    const res = this.pairingManager.validateIncomingCode(code, remoteMeta, nowMs);
    this._syncState();
    return res;
  }

  initiateManualPairing(input) {
    const res = this.pairingManager.initiateManualPairing(input);
    this._syncState();
    return res;
  }

  async confirmPairing(confirmationId, nowMs) {
    const res = await this.pairingManager.confirmPairing(confirmationId, nowMs);
    this._syncState();
    if (res.ok && res.device) {
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_PAIRING_CONFIRMED, {
        deviceId: res.device.deviceId,
        displayName: res.device.displayName,
        method: res.method,
      });
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_DEVICE_REGISTERED, {
        deviceId: res.device.deviceId,
      });
    }
    return res;
  }

  rejectPairing(confirmationId) {
    const ok = this.pairingManager.rejectPairing(confirmationId);
    this._syncState();
    return ok;
  }

  // ---- Connection Controls ----

  connectDevice(deviceId) {
    const device = this.deviceRegistry.getDevice(deviceId);
    if (!device) return { ok: false, error: 'Device is not registered.' };
    if (device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      return { ok: false, error: `Device "${device.displayName}" must be Paired before connecting (status: ${device.pairingStatus}).` };
    }
    const res = this.connectionEngine.connectDevice(device.deviceId, device.transportMode);
    if (!res.ok) {
      this._recordError(device.deviceId, res.error);
    }
    this._syncState();
    return res;
  }

  disconnectDevice(deviceId) {
    const ok = this.connectionEngine.disconnect(deviceId, 'Disconnected by user');
    this._syncState();
    return ok;
  }

  async createWebRtcOffer(deviceId) {
    const device = this.deviceRegistry.getDevice(deviceId);
    if (!device || device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      return { ok: false, error: 'Select a Paired device before creating a WebRTC Offer.' };
    }
    const res = await this.connectionEngine.createWebRtcOffer(device.deviceId);
    this._syncState();
    return res;
  }

  async acceptWebRtcOffer(deviceId, offerPacketStr) {
    const device = this.deviceRegistry.getDevice(deviceId);
    if (!device || device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      return { ok: false, error: 'Device must be Paired before accepting a WebRTC Offer.' };
    }
    const res = await this.connectionEngine.acceptWebRtcOffer(device.deviceId, offerPacketStr);
    this._syncState();
    return res;
  }

  async acceptWebRtcAnswer(deviceId, answerPacketStr) {
    const res = await this.connectionEngine.acceptWebRtcAnswer(deviceId, answerPacketStr);
    this._syncState();
    return res;
  }

  // ---- Remote Message Transmission & Offline Queue ----

  /**
   * Send a validated remote message envelope to a paired device.
   * Queues eligible messages locally when offline/disconnected (never queues
   * sensitive unapproved sharing payloads silently).
   */
  async sendRemoteMessage({
    receiverDeviceId,
    senderAgentId = 'core-system',
    messageType = MESSAGE_TYPES.INFORMATION,
    payload = null,
    priority = MESSAGE_PRIORITIES.NORMAL,
    messageId = null,
    allowQueueIfOffline = true,
  }) {
    const targetId = String(receiverDeviceId || '').trim().toUpperCase();
    const device = this.deviceRegistry.getDevice(targetId);
    if (!device) {
      const err = `Target device "${targetId}" is not registered.`;
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: err };
    }
    if (device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      const err = `Device "${device.displayName}" is not paired (${device.pairingStatus}).`;
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: err };
    }

    // Permission checks
    if (!device.permissions.canReceiveMessages) {
      const err = `Outgoing messages disabled in permissions for "${device.displayName}".`;
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: err };
    }
    if (messageType === MESSAGE_TYPES.NOTIFICATION && !device.permissions.canReceiveNotifications) {
      const err = `Notifications disabled in permissions for "${device.displayName}".`;
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: err };
    }
    if (messageType === MESSAGE_TYPES.DATA_RESPONSE && !device.permissions.canShareInfo) {
      const err = `Information sharing requires explicit permission for "${device.displayName}".`;
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: err };
    }
    if (containsBlockedHardwareAction(payload)) {
      const err = 'Blocked: remote hardware activation or code execution is strictly prohibited.';
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: err };
    }

    // Reuse Milestone 01 strict message & byte-size validator
    const validation = validateMessage(
      {
        senderId: senderAgentId,
        receiverId: targetId.toLowerCase(),
        type: messageType,
        priority,
        payload,
      },
      { maxPayloadBytes: this._config.maxMessageBytes }
    );
    if (!validation.valid) {
      this._recordError(targetId, validation.error);
      return { ok: false, status: MESSAGE_STATUSES.REJECTED, error: validation.error };
    }

    const nowMs = Date.now();
    this._msgSeq += 1;
    const local = this.deviceRegistry.getLocalDevice();
    const id = messageId || `RMSG-${nowMs}-${this._msgSeq}`;

    const envelope = {
      id,
      messageId: id,
      senderDeviceId: local.deviceId,
      receiverDeviceId: targetId,
      senderAgentId: String(senderAgentId || 'core-system'),
      messageType: validation.normalized.type,
      payload: validation.safePayload,
      priority: validation.normalized.priority,
      timestamp: new Date(nowMs).toISOString(),
      expiresAt: nowMs + (Number(this._config.queueExpiryMs) || DEFAULT_REMOTE_CONFIG.queueExpiryMs),
      deliveryStatus: MESSAGE_STATUSES.PENDING,
    };

    // If connected, transmit directly
    if (this.connectionEngine.isConnected(targetId)) {
      const tx = this.connectionEngine.sendFrame(targetId, { kind: 'REMOTE_MSG', envelope });
      if (tx.ok) {
        envelope.deliveryStatus = MESSAGE_STATUSES.DELIVERED;
        this._lastCommunicationAt = envelope.timestamp;
        this._recordOutgoing(envelope);
        await this.deviceRegistry.touchActivity(targetId);
        this._syncState();
        this.eventManager.emit(SYSTEM_EVENTS.REMOTE_MESSAGE_SENT, {
          messageId: envelope.messageId,
          receiverDeviceId: targetId,
          messageType: envelope.messageType,
        });
        return { ok: true, status: MESSAGE_STATUSES.DELIVERED, envelope };
      }
      this._recordError(targetId, tx.error);
    }

    // Offline / disconnected handling: queue only non-sensitive eligible messages
    if (allowQueueIfOffline && !device.permissions.canShareInfo && messageType === MESSAGE_TYPES.DATA_RESPONSE) {
      const err = 'Sensitive sharing payload will not be silently queued while offline.';
      this._recordError(targetId, err);
      return { ok: false, status: MESSAGE_STATUSES.FAILED, error: err };
    }

    if (allowQueueIfOffline) {
      envelope.deliveryStatus = 'QUEUED';
      await this._enqueueMessage(envelope);
      this._recordOutgoing(envelope);
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_MESSAGE_QUEUED, {
        messageId: envelope.messageId,
        receiverDeviceId: targetId,
      });
      return { ok: true, queued: true, status: 'QUEUED', envelope };
    }

    envelope.deliveryStatus = MESSAGE_STATUSES.FAILED;
    this._recordOutgoing(envelope);
    this._syncState();
    return { ok: false, status: MESSAGE_STATUSES.FAILED, error: `Device "${device.displayName}" is offline.`, envelope };
  }

  async flushQueueForDevice(deviceId, nowMs = Date.now()) {
    const id = String(deviceId || '').toUpperCase();
    const device = this.deviceRegistry.getDevice(id);
    if (!device || device.pairingStatus !== PAIRING_STATUSES.PAIRED || !this.connectionEngine.isConnected(id)) {
      return { sent: 0, expired: 0 };
    }

    let sent = 0;
    let expired = 0;
    const remaining = [];

    for (const item of this._queue) {
      if (item.receiverDeviceId !== id) {
        remaining.push(item);
        continue;
      }
      if (Number(item.expiresAt) < nowMs) {
        expired += 1;
        await this._deleteQueuedRecord(item.id);
        continue;
      }
      if (item.messageType === MESSAGE_TYPES.DATA_RESPONSE && !device.permissions.canShareInfo) {
        remaining.push(item);
        continue;
      }

      const tx = this.connectionEngine.sendFrame(id, { kind: 'REMOTE_MSG', envelope: item });
      if (tx.ok) {
        item.deliveryStatus = MESSAGE_STATUSES.DELIVERED;
        sent += 1;
        this._lastCommunicationAt = new Date(nowMs).toISOString();
        await this._deleteQueuedRecord(item.id);
        this.eventManager.emit(SYSTEM_EVENTS.REMOTE_MESSAGE_SENT, {
          messageId: item.messageId,
          receiverDeviceId: id,
          fromQueue: true,
        });
      } else {
        remaining.push(item);
      }
    }

    this._queue = remaining;
    this._syncState();
    return { sent, expired };
  }

  async removeQueuedMessage(messageId) {
    this._queue = this._queue.filter((m) => m.id !== messageId);
    await this._deleteQueuedRecord(messageId);
    this._syncState();
  }

  async clearQueue() {
    this._queue = [];
    if (this.storageService) {
      try {
        await this.storageService.clearStore(STORAGE_STORES.REMOTE_QUEUE);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
  }

  // ---- Config & Network Diagnostics ----

  updateConfig(patch = {}) {
    this._config = {
      ...this._config,
      ...patch,
      reconnectIntervalMs: Math.max(500, Math.min(30000, Number(patch.reconnectIntervalMs ?? this._config.reconnectIntervalMs) || 3000)),
      maxReconnectAttempts: Math.max(0, Math.min(10, Math.round(Number(patch.maxReconnectAttempts ?? this._config.maxReconnectAttempts) || 3))),
      pairingExpiryMs: Math.max(30000, Math.min(600000, Number(patch.pairingExpiryMs ?? this._config.pairingExpiryMs) || 180000)),
    };
    this.connectionEngine.updateConfig(this._config);
    this.pairingManager.setExpiryMs(this._config.pairingExpiryMs);

    if (this.storageService) {
      try {
        this.storageService.setLocal(STORAGE_KEYS.REMOTE_CONFIG, this._config);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
    return { ...this._config };
  }

  runDiagnostics() {
    const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
    const netConn = typeof navigator !== 'undefined' ? navigator.connection || navigator.mozConnection || navigator.webkitConnection : null;
    const connectionType = netConn && netConn.effectiveType ? String(netConn.effectiveType).toUpperCase() : 'Unavailable';
    const webrtcSupported = this.connectionEngine.isWebRtcSupported();
    const dcStatus = this.connectionEngine.getDataChannelSummary();
    const signalingStatus = this.connectionEngine.getSignalingStatus();
    const activeCount = this.connectionEngine.getActiveConnectionCount();
    const regCount = this.deviceRegistry.listDevices().length;

    const checks = [
      {
        id: 'rem-network',
        name: 'Network Availability',
        status: online ? 'PASS' : 'WARN',
        detail: online ? `Online · Connection Type: ${connectionType}` : 'Device is currently offline (queued messaging active).',
      },
      {
        id: 'rem-webrtc',
        name: 'WebRTC & DataChannel Support',
        status: webrtcSupported ? 'PASS' : 'WARN',
        detail: webrtcSupported
          ? `RTCPeerConnection supported · DataChannel: ${dcStatus}`
          : 'RTCPeerConnection unsupported in this browser environment.',
      },
      {
        id: 'rem-signaling',
        name: 'Signaling Server Status',
        status: signalingStatus === 'Connected' ? 'PASS' : signalingStatus === 'Connection Error' ? 'FAIL' : 'WARN',
        detail: `${signalingStatus} (GitHub Pages is static hosting; manual WebRTC SDP exchange works without a server).`,
      },
      {
        id: 'rem-connections',
        name: 'Device Connection State',
        status: activeCount > 0 ? 'PASS' : 'WARN',
        detail: `${activeCount} active connection(s) out of ${regCount} registered device(s) · Reconnect attempts: ${this.connectionEngine.getReconnectAttemptsTotal()}.`,
      },
      {
        id: 'rem-quality',
        name: 'Measured Connection Quality',
        status: this._lastMeasuredRttMs !== null ? 'PASS' : 'WARN',
        detail:
          this._lastMeasuredRttMs !== null
            ? `Last measured heartbeat RTT: ${this._lastMeasuredRttMs}ms · Last comm: ${this._lastCommunicationAt}`
            : 'RTT / bandwidth unavailable until an active peer connection exchanges heartbeat frames.',
      },
    ];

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
    this.eventManager.emit(SYSTEM_EVENTS.REMOTE_DIAGNOSTICS_COMPLETED, {
      overallHealth,
      summary: this._diagnostics.summary,
    });
    return this._diagnostics;
  }

  destroy() {
    this.connectionEngine.destroy();
    this._initialized = false;
  }

  // ---- Incoming Frame Handling & Security Enforcement ----

  async _handleIncomingFrame(fromDeviceId, frame) {
    if (!frame || typeof frame !== 'object') return;
    const senderId = String(fromDeviceId || '').toUpperCase();

    if (frame.kind === 'REMOTE_ACK' && frame.messageId) {
      const out = this._outgoingMessages.find((m) => m.messageId === frame.messageId);
      if (out) {
        out.deliveryStatus = MESSAGE_STATUSES.ACKNOWLEDGED;
      }
      this._lastCommunicationAt = new Date().toISOString();
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_MESSAGE_ACK, {
        messageId: frame.messageId,
        fromDeviceId: senderId,
      });
      return;
    }

    if (frame.kind !== 'REMOTE_MSG' || !frame.envelope) return;
    const env = frame.envelope;

    // 1. Authenticate paired device
    const device = this.deviceRegistry.getDevice(senderId);
    if (!device || device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      this._recordError(senderId, 'Rejected remote message from unpaired or revoked device.');
      return;
    }

    // 2. Permission check
    if (!device.permissions.canSendMessages) {
      this._recordError(senderId, `Blocked incoming message: "${device.displayName}" lacks canSendMessages permission.`);
      return;
    }
    if (env.messageType === MESSAGE_TYPES.DATA_REQUEST && !device.permissions.canRequestSync) {
      this._recordError(senderId, `Blocked sync/data request: "${device.displayName}" lacks canRequestSync permission.`);
      return;
    }

    // 3. Hardware activation & code-execution guard
    if (containsBlockedHardwareAction(env.payload)) {
      this._recordError(senderId, 'Security block: remote device attempted restricted hardware/code action.');
      return;
    }

    // 4. Schema & byte-size validation
    const validation = validateMessage(
      {
        senderId: env.senderAgentId || 'remote-bridge',
        receiverId: 'remote-bridge',
        type: env.messageType,
        priority: env.priority || MESSAGE_PRIORITIES.NORMAL,
        payload: env.payload,
      },
      { maxPayloadBytes: this._config.maxMessageBytes }
    );
    if (!validation.valid) {
      this._recordError(senderId, `Rejected malformed remote message: ${validation.error}`);
      return;
    }

    // 5. Duplicate / Replay prevention
    const msgId = String(env.messageId || '');
    if (!msgId || this._seenRemoteIds.has(msgId)) {
      this._recordError(senderId, `Duplicate/replay remote message "${msgId}" ignored.`);
      return;
    }
    this._seenRemoteIds.set(msgId, Date.now());

    const safeRecord = {
      messageId: msgId,
      senderDeviceId: senderId,
      receiverDeviceId: this.deviceRegistry.getLocalDevice().deviceId,
      senderAgentId: String(env.senderAgentId || 'remote-bridge'),
      messageType: validation.normalized.type,
      payload: validation.safePayload,
      priority: validation.normalized.priority,
      timestamp: env.timestamp || new Date().toISOString(),
      deliveryStatus: MESSAGE_STATUSES.ACKNOWLEDGED,
    };

    this._incomingMessages.unshift(safeRecord);
    if (this._incomingMessages.length > 50) this._incomingMessages.length = 50;
    this._lastCommunicationAt = new Date().toISOString();
    await this.deviceRegistry.touchActivity(senderId);

    // Send acknowledgement back to sender device
    this.connectionEngine.sendFrame(senderId, {
      kind: 'REMOTE_ACK',
      messageId: msgId,
      timestamp: this._lastCommunicationAt,
    });

    // Forward sanitized metadata to internal Milestone 01 Agent Communication bus
    if (this.communicationProtocol && this.communicationProtocol.registry.hasAgent('remote-bridge')) {
      this.communicationProtocol.sendMessage({
        senderId: 'remote-bridge',
        receiverId: 'core-system',
        type: MESSAGE_TYPES.NOTIFICATION,
        priority: safeRecord.priority,
        payload: {
          remoteMessageId: msgId,
          fromDevice: device.displayName,
          messageType: safeRecord.messageType,
        },
      });
    }

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.REMOTE_MESSAGE_RECEIVED, safeRecord);
  }

  async _handleDeviceStateChange(deviceId, nextState, error = null) {
    const updated = await this.deviceRegistry.setConnectionStatus(deviceId, nextState, error);
    if (error) {
      this._recordError(deviceId, error);
    }

    if (nextState === DEVICE_STATES.CONNECTED) {
      this._lastCommunicationAt = new Date().toISOString();
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_CONNECTED, { deviceId });
      await this.flushQueueForDevice(deviceId);
    } else if (nextState === DEVICE_STATES.RECONNECTING) {
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_RECONNECTING, { deviceId, error });
    } else if (nextState === DEVICE_STATES.DISCONNECTED || nextState === DEVICE_STATES.CONNECTION_FAILED) {
      this.eventManager.emit(SYSTEM_EVENTS.REMOTE_DISCONNECTED, { deviceId, state: nextState, error });
    }

    if (updated) {
      this._syncState();
    }
  }

  // ---- Persistence & State Sync ----

  async _enqueueMessage(envelope) {
    this._queue.push(envelope);
    if (this._queue.length > 100) this._queue.shift();
    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.REMOTE_QUEUE, envelope);
      } catch {
        // Non-fatal
      }
    }
  }

  async _deleteQueuedRecord(id) {
    if (!this.storageService) return;
    try {
      await this.storageService.deleteRecord(STORAGE_STORES.REMOTE_QUEUE, id);
    } catch {
      // Non-fatal
    }
  }

  async _removeQueuedForDevice(deviceId) {
    const id = String(deviceId || '').toUpperCase();
    const toDelete = this._queue.filter((m) => m.receiverDeviceId === id);
    this._queue = this._queue.filter((m) => m.receiverDeviceId !== id);
    for (const item of toDelete) {
      await this._deleteQueuedRecord(item.id);
    }
  }

  async _loadPersistedQueue() {
    if (!this.storageService) return;
    try {
      const nowMs = Date.now();
      const rows = await this.storageService.getAllRecords(STORAGE_STORES.REMOTE_QUEUE);
      if (!Array.isArray(rows)) return;
      for (const item of rows) {
        if (Number(item.expiresAt) < nowMs) {
          await this._deleteQueuedRecord(item.id);
        } else {
          this._queue.push(item);
        }
      }
    } catch {
      // Non-fatal
    }
  }

  _recordOutgoing(envelope) {
    this._outgoingMessages.unshift(envelope);
    if (this._outgoingMessages.length > 50) this._outgoingMessages.length = 50;
  }

  _recordError(source, message) {
    const entry = {
      id: `RERR-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      source: String(source || 'Remote'),
      message: String(message || 'Unknown error').slice(0, 180),
      timestamp: new Date().toISOString(),
    };
    this._errors.unshift(entry);
    if (this._errors.length > 30) this._errors.length = 30;
    this.eventManager.emit(SYSTEM_EVENTS.REMOTE_ERROR, entry);
  }

  _loadConfig() {
    if (!this.storageService) return;
    try {
      const saved = this.storageService.getLocal(STORAGE_KEYS.REMOTE_CONFIG, null);
      if (saved && typeof saved === 'object') {
        this._config = { ...DEFAULT_REMOTE_CONFIG, ...saved };
        this.connectionEngine.updateConfig(this._config);
        this.pairingManager.setExpiryMs(this._config.pairingExpiryMs);
      }
    } catch {
      // Safe fallback
    }
  }

  _syncState() {
    const regStats = this.deviceRegistry.getStats();
    this.stateManager.updateSlice('remote', {
      initialized: this._initialized,
      localDevice: this.deviceRegistry.getLocalDevice(),
      devices: this.deviceRegistry.listDevices(),
      stats: {
        registeredDevices: regStats.registeredDevices,
        connectedDevices: regStats.connectedDevices,
        disconnectedDevices: regStats.disconnectedDevices,
        activeConnections: this.connectionEngine.getActiveConnectionCount(),
        incomingMessages: this._incomingMessages.length,
        outgoingMessages: this._outgoingMessages.length,
        queuedMessages: this._queue.length,
        connectionErrors: this._errors.length,
      },
      activePairing: this.pairingManager.getActivePairing(),
      pendingConfirmations: this.pairingManager.listPendingConfirmations(),
      queue: [...this._queue],
      incomingMessages: [...this._incomingMessages],
      outgoingMessages: [...this._outgoingMessages],
      errors: [...this._errors],
      selectedDeviceId: this._selectedDeviceId,
      signalingStatus: this.connectionEngine.getSignalingStatus(),
      lastCommunicationAt: this._lastCommunicationAt,
      lastMeasuredRttMs: this._lastMeasuredRttMs,
      reconnectAttemptsTotal: this.connectionEngine.getReconnectAttemptsTotal(),
      diagnostics: this._diagnostics,
      config: { ...this._config },
      lastError: this._errors[0]?.message || null,
    });
  }
}
