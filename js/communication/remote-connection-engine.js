/**
 * ARCANIS — The Arcane Vision Engine
 * Modular Remote Connection Engine (Phase 04 — Milestone 02)
 *
 * Supports browser-native, zero-paid-service transports compatible with
 * static GitHub Pages PWA hosting:
 *   1. WebRTC RTCDataChannel (DTLS-encrypted P2P with Manual SDP Offer/Answer
 *      exchange or optional user-configured free WSS Signaling Server)
 *   2. Optional Free WSS Signaling Adapter (disabled by default; no hardcoded URL)
 *   3. Same-Origin Multi-Session Adapter (BroadcastChannel for real two-tab
 *      browser communication on the same origin)
 *
 * Includes Heartbeat/Keepalive (genuine RTT measurement only), Bounded
 * Reconnection (zero infinite loops), Connection Timeouts, Graceful Shutdown,
 * and Network offline/online interruption handling.
 */

import {
  DEFAULT_REMOTE_CONFIG,
  DEVICE_STATES,
  REMOTE_TRANSPORT_MODES,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'RemoteConnectionEngine',
  milestone: 'Phase 04 — Milestone 02',
  implemented: true,
});

const FREE_STUN_SERVERS = Object.freeze([
  { urls: 'stun:stun.l.google.com:19302' },
]);

const CHANNEL_NAME = 'arcanis_remote_session_v1';

/**
 * Validate an optional user-supplied WebSocket signaling URL.
 * Requires wss:// on HTTPS pages (ws:// permitted only for localhost dev).
 * @param {string} url
 */
export function validateSignalingUrl(url) {
  const raw = String(url || '').trim();
  if (!raw) return { valid: false, error: 'Signaling URL is empty.' };
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { valid: false, error: 'Invalid WebSocket URL format.' };
  }
  const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  if (parsed.protocol === 'wss:') {
    return { valid: true, url: parsed.href };
  }
  if (parsed.protocol === 'ws:' && isLocal) {
    return { valid: true, url: parsed.href };
  }
  return {
    valid: false,
    error: 'Secure WebSocket (wss://) is required for remote signaling (ws:// allowed only on localhost).',
  };
}

export class RemoteConnectionEngine {
  /**
   * @param {{
   *   localDeviceProvider: () => object,
   *   config?: object,
   *   onFrame?: (deviceId: string, frame: object) => void,
   *   onStateChange?: (deviceId: string, state: string, error?: string | null) => void,
   *   onRttMeasured?: (deviceId: string, rttMs: number) => void,
   *   onSignalingChange?: (status: string, error?: string | null) => void,
   * }} deps
   */
  constructor({
    localDeviceProvider,
    config = DEFAULT_REMOTE_CONFIG,
    onFrame = null,
    onStateChange = null,
    onRttMeasured = null,
    onSignalingChange = null,
  }) {
    this._getLocalDevice = localDeviceProvider;
    this._config = { ...DEFAULT_REMOTE_CONFIG, ...config };
    this._onFrame = onFrame;
    this._onStateChange = onStateChange;
    this._onRttMeasured = onRttMeasured;
    this._onSignalingChange = onSignalingChange;

    /** @type {Map<string, object>} */
    this._connections = new Map();
    /** @type {BroadcastChannel | null} */
    this._bc = null;
    /** @type {WebSocket | null} */
    this._signalingSocket = null;
    this._signalingStatus = 'Not Configured';
    this._reconnectAttemptsTotal = 0;

    this._boundOffline = () => this._handleNetworkOffline();
    this._boundOnline = () => this._handleNetworkOnline();
    this._initialized = false;
  }

  init() {
    if (this._initialized) return;
    this._initialized = true;

    if (typeof window !== 'undefined') {
      window.addEventListener('offline', this._boundOffline);
      window.addEventListener('online', this._boundOnline);
    }

    // Initialize Same-Origin BroadcastChannel listener if browser supports it
    if (typeof BroadcastChannel === 'function') {
      try {
        this._bc = new BroadcastChannel(CHANNEL_NAME);
        this._bc.onmessage = (ev) => this._handleBroadcastFrame(ev.data);
      } catch {
        this._bc = null;
      }
    }
  }

  updateConfig(patch = {}) {
    this._config = { ...this._config, ...patch };
  }

  getConfig() {
    return { ...this._config };
  }

  isWebRtcSupported() {
    return typeof globalThis !== 'undefined' && typeof globalThis.RTCPeerConnection === 'function';
  }

  isBroadcastChannelSupported() {
    return typeof BroadcastChannel === 'function';
  }

  getSignalingStatus() {
    return this._signalingStatus;
  }

  getReconnectAttemptsTotal() {
    return this._reconnectAttemptsTotal;
  }

  getActiveConnectionCount() {
    let count = 0;
    for (const c of this._connections.values()) {
      if (c.state === DEVICE_STATES.CONNECTED) count += 1;
    }
    return count;
  }

  getDataChannelSummary() {
    let open = 0;
    let total = 0;
    for (const c of this._connections.values()) {
      if (c.dc) {
        total += 1;
        if (c.dc.readyState === 'open') open += 1;
      }
    }
    if (!this.isWebRtcSupported()) return 'Unsupported';
    if (total === 0) return 'Idle (No Active DataChannel)';
    return `${open}/${total} Open`;
  }

  isConnected(deviceId) {
    const conn = this._connections.get(String(deviceId || '').toUpperCase());
    return Boolean(conn && conn.state === DEVICE_STATES.CONNECTED);
  }

  // ---- 1. WebRTC Manual SDP Offer / Answer P2P Handshake ----

  async createWebRtcOffer(deviceId) {
    if (!this.isWebRtcSupported()) {
      return { ok: false, error: 'WebRTC (RTCPeerConnection) is not supported in this browser.' };
    }
    const id = String(deviceId || '').toUpperCase();
    this.disconnect(id, 'Starting new WebRTC offer');

    try {
      const pc = new globalThis.RTCPeerConnection({ iceServers: [...FREE_STUN_SERVERS] });
      const dc = pc.createDataChannel('arcanis-remote', { ordered: true });
      const entry = this._createConnectionEntry(id, REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL, { pc, dc });
      this._wirePeerConnection(entry);
      this._wireDataChannel(entry, dc);
      this._setEntryState(entry, DEVICE_STATES.CONNECTING);

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await this._waitForIceGathering(pc, 3500);

      const packet = JSON.stringify({
        kind: 'arcanis-sdp-offer',
        from: this._getLocalDevice().deviceId,
        to: id,
        sdp: pc.localDescription,
      });
      return { ok: true, offerPacket: packet };
    } catch (err) {
      this._setDeviceState(id, DEVICE_STATES.CONNECTION_FAILED, err?.message || 'WebRTC offer failed');
      return { ok: false, error: err?.message || 'Failed to create WebRTC offer.' };
    }
  }

  async acceptWebRtcOffer(deviceId, offerPacketStr) {
    if (!this.isWebRtcSupported()) {
      return { ok: false, error: 'WebRTC (RTCPeerConnection) is not supported in this browser.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(String(offerPacketStr || ''));
    } catch {
      return { ok: false, error: 'Invalid WebRTC Offer JSON.' };
    }
    if (!parsed || parsed.kind !== 'arcanis-sdp-offer' || !parsed.sdp) {
      return { ok: false, error: 'Malformed ARCANIS WebRTC Offer packet.' };
    }

    const id = String(deviceId || parsed.from || '').toUpperCase();
    this.disconnect(id, 'Accepting WebRTC offer');

    try {
      const pc = new globalThis.RTCPeerConnection({ iceServers: [...FREE_STUN_SERVERS] });
      const entry = this._createConnectionEntry(id, REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL, { pc, dc: null });
      this._wirePeerConnection(entry);
      this._setEntryState(entry, DEVICE_STATES.CONNECTING);

      pc.ondatachannel = (ev) => {
        entry.dc = ev.channel;
        this._wireDataChannel(entry, ev.channel);
      };

      await pc.setRemoteDescription(parsed.sdp);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await this._waitForIceGathering(pc, 3500);

      const answerPacket = JSON.stringify({
        kind: 'arcanis-sdp-answer',
        from: this._getLocalDevice().deviceId,
        to: id,
        sdp: pc.localDescription,
      });
      return { ok: true, answerPacket };
    } catch (err) {
      this._setDeviceState(id, DEVICE_STATES.CONNECTION_FAILED, err?.message || 'WebRTC answer failed');
      return { ok: false, error: err?.message || 'Failed to accept WebRTC offer.' };
    }
  }

  async acceptWebRtcAnswer(deviceId, answerPacketStr) {
    const id = String(deviceId || '').toUpperCase();
    const entry = this._connections.get(id);
    if (!entry || !entry.pc) {
      return { ok: false, error: 'No pending WebRTC offer for this device. Create an Offer first.' };
    }
    let parsed;
    try {
      parsed = JSON.parse(String(answerPacketStr || ''));
    } catch {
      return { ok: false, error: 'Invalid WebRTC Answer JSON.' };
    }
    if (!parsed || parsed.kind !== 'arcanis-sdp-answer' || !parsed.sdp) {
      return { ok: false, error: 'Malformed ARCANIS WebRTC Answer packet.' };
    }
    try {
      await entry.pc.setRemoteDescription(parsed.sdp);
      this._armConnectionTimeout(entry);
      return { ok: true };
    } catch (err) {
      this._setEntryState(entry, DEVICE_STATES.CONNECTION_FAILED, err?.message || 'Failed to apply WebRTC answer');
      return { ok: false, error: err?.message || 'Failed to apply WebRTC answer.' };
    }
  }

  // ---- 2. Optional Free WSS Signaling Adapter ----

  connectSignaling(url = this._config.signalingUrl) {
    const check = validateSignalingUrl(url);
    if (!check.valid) {
      this._signalingStatus = 'Not Configured';
      this._onSignalingChange?.(this._signalingStatus, check.error);
      return { ok: false, error: check.error };
    }
    if (typeof WebSocket !== 'function') {
      this._signalingStatus = 'Unsupported';
      return { ok: false, error: 'WebSocket API is unavailable in this browser.' };
    }

    this.disconnectSignaling();
    this._signalingStatus = 'Connecting';
    this._onSignalingChange?.(this._signalingStatus, null);

    try {
      const ws = new WebSocket(check.url);
      this._signalingSocket = ws;

      ws.onopen = () => {
        this._signalingStatus = 'Connected';
        this._onSignalingChange?.(this._signalingStatus, null);
        ws.send(
          JSON.stringify({
            kind: 'register',
            deviceId: this._getLocalDevice().deviceId,
          })
        );
      };

      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data || ''));
          if (data && data.from && data.kind === 'relay-frame' && data.frame) {
            this._onFrame?.(String(data.from).toUpperCase(), data.frame);
          }
        } catch {
          // Ignore invalid signaling frames
        }
      };

      ws.onerror = () => {
        this._signalingStatus = 'Connection Error';
        this._onSignalingChange?.(this._signalingStatus, 'Signaling server error or unreachable.');
      };

      ws.onclose = () => {
        if (this._signalingSocket === ws) {
          this._signalingSocket = null;
          this._signalingStatus = 'Disconnected';
          this._onSignalingChange?.(this._signalingStatus, null);
        }
      };

      return { ok: true };
    } catch (err) {
      this._signalingStatus = 'Connection Error';
      return { ok: false, error: err?.message || 'Unable to connect to signaling server.' };
    }
  }

  disconnectSignaling() {
    if (this._signalingSocket) {
      try {
        this._signalingSocket.close();
      } catch {
        // Ignore close errors
      }
      this._signalingSocket = null;
    }
    this._signalingStatus = this._config.signalingUrl ? 'Disconnected' : 'Not Configured';
    this._onSignalingChange?.(this._signalingStatus, null);
  }

  // ---- 3. Same-Origin Multi-Session Adapter (BroadcastChannel) & Direct Connect ----

  connectDevice(deviceId, transportMode = REMOTE_TRANSPORT_MODES.LOCAL_SESSION) {
    const id = String(deviceId || '').toUpperCase();
    if (transportMode === REMOTE_TRANSPORT_MODES.LOCAL_SESSION) {
      if (!this._bc) {
        return {
          ok: false,
          error: 'BroadcastChannel is not supported in this browser. Use WebRTC Manual Offer/Answer instead.',
        };
      }
      const entry = this._createConnectionEntry(id, REMOTE_TRANSPORT_MODES.LOCAL_SESSION);
      this._setEntryState(entry, DEVICE_STATES.CONNECTING);
      this._armConnectionTimeout(entry);
      this._postBroadcast(id, { kind: 'HELLO', from: this._getLocalDevice().deviceId, ts: Date.now() });
      return { ok: true };
    }

    if (transportMode === REMOTE_TRANSPORT_MODES.WSS_SIGNALING) {
      if (!this._signalingSocket || this._signalingSocket.readyState !== 1) {
        return {
          ok: false,
          error: 'Free WSS Signaling Server is not connected. Configure a valid wss:// signaling server first, or use WebRTC Manual Offer/Answer.',
        };
      }
      const entry = this._createConnectionEntry(id, REMOTE_TRANSPORT_MODES.WSS_SIGNALING);
      this._setEntryState(entry, DEVICE_STATES.CONNECTED);
      this._startHeartbeat(entry);
      return { ok: true };
    }

    return {
      ok: false,
      error: 'Use Create WebRTC Offer / Accept Offer to establish a peer-to-peer WebRTC DataChannel.',
    };
  }

  /**
   * Inject a custom bidirectional transport adapter (used for automated multi-device tests
   * or future transport plugins without modifying core connection logic).
   */
  attachCustomTransport(deviceId, { send, close = () => {} }) {
    const id = String(deviceId || '').toUpperCase();
    const entry = this._createConnectionEntry(id, REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL, {
      customSend: send,
      customClose: close,
    });
    this._setEntryState(entry, DEVICE_STATES.CONNECTED);
    this._startHeartbeat(entry);
    return entry;
  }

  /**
   * Deliver an incoming frame from an external/custom transport into the engine.
   */
  receiveExternalFrame(deviceId, frame) {
    const id = String(deviceId || '').toUpperCase();
    this._handleControlOrDataFrame(id, frame);
  }

  /**
   * Send a validated JSON frame over the active connection for `deviceId`.
   */
  sendFrame(deviceId, frame) {
    const id = String(deviceId || '').toUpperCase();
    const entry = this._connections.get(id);
    if (!entry || entry.state !== DEVICE_STATES.CONNECTED) {
      return { ok: false, error: `Device "${id}" is not connected.` };
    }

    try {
      const payloadStr = JSON.stringify(frame);
      if (entry.customSend) {
        entry.customSend(frame);
        return { ok: true };
      }
      if (entry.dc && entry.dc.readyState === 'open') {
        entry.dc.send(payloadStr);
        return { ok: true };
      }
      if (entry.transportMode === REMOTE_TRANSPORT_MODES.LOCAL_SESSION && this._bc) {
        this._postBroadcast(id, frame);
        return { ok: true };
      }
      if (
        entry.transportMode === REMOTE_TRANSPORT_MODES.WSS_SIGNALING &&
        this._signalingSocket &&
        this._signalingSocket.readyState === 1
      ) {
        this._signalingSocket.send(
          JSON.stringify({
            kind: 'relay-frame',
            from: this._getLocalDevice().deviceId,
            to: id,
            frame,
          })
        );
        return { ok: true };
      }
      return { ok: false, error: 'Active transport channel is closed.' };
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to transmit remote frame.' };
    }
  }

  /**
   * Simulate or handle a connection drop, triggering bounded automatic reconnection.
   */
  handleConnectionDrop(deviceId, reason = 'Connection interrupted') {
    const id = String(deviceId || '').toUpperCase();
    const entry = this._connections.get(id);
    if (!entry) return;

    this._clearTimers(entry);
    const maxAttempts = Math.max(0, Number(this._config.maxReconnectAttempts) ?? 3);

    if (entry.reconnectAttempts >= maxAttempts) {
      this._setEntryState(entry, DEVICE_STATES.CONNECTION_FAILED, `${reason} (max retries reached)`);
      return;
    }

    entry.reconnectAttempts += 1;
    this._reconnectAttemptsTotal += 1;
    this._setEntryState(
      entry,
      DEVICE_STATES.RECONNECTING,
      `${reason} — retry ${entry.reconnectAttempts}/${maxAttempts}`
    );

    const delay = Math.max(200, Number(this._config.reconnectIntervalMs) || 3000);
    entry.reconnectTimer = setTimeout(() => {
      entry.reconnectTimer = null;
      if (!this._connections.has(id)) return;
      if (entry.transportMode === REMOTE_TRANSPORT_MODES.LOCAL_SESSION && this._bc) {
        this._postBroadcast(id, { kind: 'HELLO', from: this._getLocalDevice().deviceId, ts: Date.now() });
        this._armConnectionTimeout(entry);
      } else if (entry.customSend) {
        this._setEntryState(entry, DEVICE_STATES.CONNECTED, null);
        this._startHeartbeat(entry);
      } else {
        this.handleConnectionDrop(id, 'Peer unreachable during reconnect');
      }
    }, delay);
  }

  disconnect(deviceId, reason = 'Disconnected by user', { sendBye = true } = {}) {
    const id = String(deviceId || '').toUpperCase();
    const entry = this._connections.get(id);
    if (!entry) return false;

    const wasConnected = entry.state === DEVICE_STATES.CONNECTED;
    this._clearTimers(entry);
    // Remove entry first to prevent any re-entrant BYE loop
    this._connections.delete(id);

    try {
      if (sendBye && wasConnected) {
        const byeFrame = { kind: 'BYE', from: this._getLocalDevice().deviceId, reason };
        if (entry.customSend) {
          entry.customSend(byeFrame);
        } else if (entry.dc && entry.dc.readyState === 'open') {
          entry.dc.send(JSON.stringify(byeFrame));
        } else if (entry.transportMode === REMOTE_TRANSPORT_MODES.LOCAL_SESSION && this._bc) {
          this._postBroadcast(id, byeFrame);
        }
      }
      if (entry.customClose) entry.customClose();
      if (entry.dc) entry.dc.close();
      if (entry.pc) entry.pc.close();
    } catch {
      // Ignore cleanup errors
    }

    this._setDeviceState(id, DEVICE_STATES.DISCONNECTED, null);
    return true;
  }

  destroy() {
    for (const id of Array.from(this._connections.keys())) {
      this.disconnect(id, 'Engine destroyed');
    }
    this.disconnectSignaling();
    if (this._bc) {
      try {
        this._bc.close();
      } catch {
        // Ignore
      }
      this._bc = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('offline', this._boundOffline);
      window.removeEventListener('online', this._boundOnline);
    }
    this._initialized = false;
  }

  // ---- Internal Helpers ----

  _createConnectionEntry(deviceId, transportMode, extra = {}) {
    const prev = this._connections.get(deviceId);
    if (prev) this._clearTimers(prev);
    const entry = {
      deviceId,
      transportMode,
      state: DEVICE_STATES.DISCONNECTED,
      pc: extra.pc || null,
      dc: extra.dc || null,
      customSend: extra.customSend || null,
      customClose: extra.customClose || null,
      reconnectAttempts: 0,
      heartbeatTimer: null,
      timeoutTimer: null,
      reconnectTimer: null,
    };
    this._connections.set(deviceId, entry);
    return entry;
  }

  _wirePeerConnection(entry) {
    entry.pc.onconnectionstatechange = () => {
      const st = entry.pc?.connectionState;
      if (st === 'failed' || st === 'disconnected') {
        this.handleConnectionDrop(entry.deviceId, `WebRTC ${st}`);
      } else if (st === 'closed') {
        this._setEntryState(entry, DEVICE_STATES.DISCONNECTED, null);
      }
    };
  }

  _wireDataChannel(entry, dc) {
    dc.onopen = () => {
      entry.reconnectAttempts = 0;
      this._clearTimeout(entry);
      this._setEntryState(entry, DEVICE_STATES.CONNECTED, null);
      this._startHeartbeat(entry);
    };
    dc.onmessage = (ev) => {
      try {
        const frame = JSON.parse(String(ev.data || ''));
        this._handleControlOrDataFrame(entry.deviceId, frame);
      } catch {
        // Ignore malformed frames
      }
    };
    dc.onerror = () => {
      this.handleConnectionDrop(entry.deviceId, 'DataChannel error');
    };
    dc.onclose = () => {
      if (this._connections.has(entry.deviceId) && entry.state === DEVICE_STATES.CONNECTED) {
        this.handleConnectionDrop(entry.deviceId, 'DataChannel closed');
      }
    };
  }

  _handleBroadcastFrame(packet) {
    if (!packet || typeof packet !== 'object') return;
    const localId = this._getLocalDevice().deviceId;
    if (packet.to !== localId || !packet.from || packet.from === localId) return;

    const fromId = String(packet.from).toUpperCase();
    const frame = packet.frame;
    if (!frame || typeof frame !== 'object') return;

    if (frame.kind === 'HELLO') {
      const entry =
        this._connections.get(fromId) ||
        this._createConnectionEntry(fromId, REMOTE_TRANSPORT_MODES.LOCAL_SESSION);
      entry.reconnectAttempts = 0;
      this._clearTimeout(entry);
      this._setEntryState(entry, DEVICE_STATES.CONNECTED, null);
      this._startHeartbeat(entry);
      this._postBroadcast(fromId, { kind: 'HELLO_ACK', from: localId, ts: Date.now() });
      return;
    }

    if (frame.kind === 'HELLO_ACK') {
      const entry = this._connections.get(fromId);
      if (entry) {
        entry.reconnectAttempts = 0;
        this._clearTimeout(entry);
        this._setEntryState(entry, DEVICE_STATES.CONNECTED, null);
        this._startHeartbeat(entry);
      }
      return;
    }

    this._handleControlOrDataFrame(fromId, frame);
  }

  _handleControlOrDataFrame(fromId, frame) {
    if (!frame || typeof frame !== 'object') return;
    if (frame.kind === 'PING' && typeof frame.ts === 'number') {
      this.sendFrame(fromId, { kind: 'PONG', ts: frame.ts });
      return;
    }
    if (frame.kind === 'PONG' && typeof frame.ts === 'number') {
      const rtt = Math.max(0, Date.now() - frame.ts);
      this._onRttMeasured?.(fromId, rtt);
      return;
    }
    if (frame.kind === 'BYE') {
      this.disconnect(fromId, 'Remote peer closed connection', { sendBye: false });
      return;
    }
    this._onFrame?.(fromId, frame);
  }

  _postBroadcast(toDeviceId, frame) {
    if (!this._bc) return;
    this._bc.postMessage({
      from: this._getLocalDevice().deviceId,
      to: String(toDeviceId).toUpperCase(),
      frame,
    });
  }

  _startHeartbeat(entry) {
    if (entry.heartbeatTimer) clearInterval(entry.heartbeatTimer);
    const interval = Math.max(2000, Number(this._config.heartbeatIntervalMs) || 15000);
    entry.heartbeatTimer = setInterval(() => {
      if (entry.state !== DEVICE_STATES.CONNECTED) return;
      this.sendFrame(entry.deviceId, { kind: 'PING', ts: Date.now() });
    }, interval);
  }

  _armConnectionTimeout(entry) {
    this._clearTimeout(entry);
    const timeoutMs = Math.max(1000, Number(this._config.connectionTimeoutMs) || 10000);
    entry.timeoutTimer = setTimeout(() => {
      if (entry.state === DEVICE_STATES.CONNECTING || entry.state === DEVICE_STATES.RECONNECTING) {
        this.handleConnectionDrop(entry.deviceId, 'Connection timed out');
      }
    }, timeoutMs);
  }

  _clearTimeout(entry) {
    if (entry.timeoutTimer) {
      clearTimeout(entry.timeoutTimer);
      entry.timeoutTimer = null;
    }
  }

  _clearTimers(entry) {
    this._clearTimeout(entry);
    if (entry.heartbeatTimer) {
      clearInterval(entry.heartbeatTimer);
      entry.heartbeatTimer = null;
    }
    if (entry.reconnectTimer) {
      clearTimeout(entry.reconnectTimer);
      entry.reconnectTimer = null;
    }
  }

  _waitForIceGathering(pc, maxWaitMs = 3500) {
    if (pc.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      }, maxWaitMs);
      const onState = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          pc.removeEventListener('icegatheringstatechange', onState);
          resolve();
        }
      };
      pc.addEventListener('icegatheringstatechange', onState);
    });
  }

  _handleNetworkOffline() {
    for (const entry of this._connections.values()) {
      if (
        entry.transportMode !== REMOTE_TRANSPORT_MODES.LOCAL_SESSION &&
        entry.state === DEVICE_STATES.CONNECTED
      ) {
        this._clearTimers(entry);
        this._setEntryState(entry, DEVICE_STATES.DISCONNECTED, 'Network offline');
      }
    }
  }

  _handleNetworkOnline() {
    for (const entry of this._connections.values()) {
      if (
        entry.transportMode !== REMOTE_TRANSPORT_MODES.LOCAL_SESSION &&
        entry.state === DEVICE_STATES.DISCONNECTED &&
        entry.reconnectAttempts < (this._config.maxReconnectAttempts || 3)
      ) {
        this.handleConnectionDrop(entry.deviceId, 'Network restored');
      }
    }
  }

  _setEntryState(entry, state, error = null) {
    entry.state = state;
    this._setDeviceState(entry.deviceId, state, error);
  }

  _setDeviceState(deviceId, state, error = null) {
    this._onStateChange?.(deviceId, state, error);
  }
}
