/**
 * ARCANIS — Pluggable Peer Transport & Optional Live Camera Streaming Engine
 * Phase 06 — Milestones 02 & 03
 *
 * Replaceable transport & signaling architecture (zero mandatory paid servers):
 * 1. WebRTC DataChannel (`arcanis-sync`) + optional MediaStream (`addTrack`/`ontrack`)
 *    via either:
 *      (a) Replaceable WebSocket signaling adapter (`wss://...` user-configured), OR
 *      (b) Serverless Manual/QR SDP Offer-Answer handshake (works on GitHub Pages!).
 * 2. Local Same-Browser `BroadcastChannel` (`arcanis_v2_local_sync`) for zero-server
 *    instant cross-tab testing (Desktop tab <-> Smartphone-mode tab).
 *
 * Strict Privacy & Streaming Guarantees (Milestone 03):
 * - Live streaming is 100% opt-in and requires explicit user consent on sender.
 * - Never activates a remote camera without permission.
 * - Never records streams automatically.
 * - Visible streaming state & immediate Stop Streaming control.
 */

import { EVENTS, MODULE_STATUS, SYNC_STATES } from '../utils/constants.js';
import { validateSafePayload } from '../utils/sanitize.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'communication-transport',
  name: 'Peer Transport & Optional WebRTC Streaming',
  domain: 'communication',
  phase: 'Phase 06',
  milestone: 'P06-M03',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Pluggable WebRTC DataChannel, optional WebSocket/manual SDP signaling, BroadcastChannel fallback, and opt-in live camera streaming.',
  dependencies: ['device-pairing', 'camera-manager'],
});

const DEFAULT_ICE_SERVERS = Object.freeze([
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
]);

export class PeerTransportManager {
  /**
   * @param {{
   *   deviceRegistry: import('../devices/device-registry.js').DeviceRegistry,
   *   cameraManager: import('../camera/camera-manager.js').CameraManager,
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   logger?: import('../core/logger.js').Logger | null,
   *   rtcFactory?: ((config: object) => RTCPeerConnection) | null,
   *   wsFactory?: ((url: string) => WebSocket) | null,
   * }} deps
   */
  constructor({
    deviceRegistry,
    cameraManager,
    stateStore,
    eventBus,
    logger = null,
    rtcFactory = null,
    wsFactory = null,
    peerJsLoader = null,
  }) {
    this.deviceRegistry = deviceRegistry;
    this.cameraManager = cameraManager;
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.logger = logger;
    this._rtcFactory = rtcFactory;
    this._wsFactory = wsFactory;
    this._peerJsLoader = typeof peerJsLoader === 'function' ? peerJsLoader : null;

    /** @type {RTCPeerConnection | null} */
    this._pc = null;
    /** @type {RTCDataChannel | null} */
    this._dc = null;
    /** @type {WebSocket | null} */
    this._ws = null;
    /** @type {BroadcastChannel | null} */
    this._bc = null;
    /** @type {object | null} */
    this._peer = null;
    /** @type {object | null} */
    this._peerConn = null;
    /** @type {object | null} */
    this._mediaCall = null;
    this._remotePeerId = null;

    this._mode = 'disconnected'; // 'disconnected' | 'broadcast-local' | 'webrtc-peerjs' | 'webrtc-manual' | 'webrtc-ws'
    this._signalingUrl = '';
    this._outgoingStreamActive = false;
    this._outgoingSenders = [];
    /** @type {MediaStream | null} */
    this._remoteStream = null;
    /** @type {HTMLVideoElement | null} */
    this._remoteVideoEl = null;
    /** @type {HTMLCanvasElement | null} */
    this._remoteCanvasEl = null;
    this._remoteCanvasActive = false;
    this._frameStreamTimer = null;
    this._frameCanvas = null;
    this._heartbeatTimer = null;
    this._quality = { state: 'Idle', rttMs: null, bitrateKbps: null, lastCheckedAt: null };
    this._statsTimer = null;
    /** @type {Set<(msg: object) => void>} */
    this._messageHandlers = new Set();
    this._unsubs = [];
  }

  init() {
    // Enable lightweight same-browser BroadcastChannel for instant local cross-tab sync
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this._bc = new BroadcastChannel('arcanis_v2_local_sync');
        this._bc.onmessage = (ev) => this._handleIncomingRaw(ev?.data, 'broadcast-local');
      } catch {
        this._bc = null;
      }
    }

    // Stop outgoing stream immediately if local camera stops
    this._unsubs.push(
      this.eventBus.on(EVENTS.CAMERA_STOPPED, () => {
        if (this._outgoingStreamActive) this.stopOutgoingStream('camera-stopped');
      }),
      this.eventBus.on(EVENTS.DEVICE_DISCONNECTED, (payload) => {
        if (payload?.reason === 'revoked') {
          this.disconnectAll('peer-revoked');
        }
      })
    );

    this._publishTransportState();
  }

  onMessage(handler) {
    this._messageHandlers.add(handler);
    return () => this._messageHandlers.delete(handler);
  }

  attachRemoteVideoElement(videoEl, canvasEl = null) {
    this._remoteVideoEl = videoEl || null;
    if (canvasEl !== undefined && canvasEl !== null) this._remoteCanvasEl = canvasEl;
    if (this._remoteVideoEl && this._remoteStream) {
      this._remoteVideoEl.srcObject = this._remoteStream;
      if (typeof this._remoteVideoEl.play === 'function') {
        void this._remoteVideoEl.play().catch(() => {});
      }
    }
  }

  isConnected() {
    const peerOpen = Boolean(this._peerConn && this._peerConn.open);
    const dcOpen = this._dc && this._dc.readyState === 'open';
    const wsOpen = this._ws && this._ws.readyState === 1;
    const bcReady = this._mode === 'broadcast-local' && Boolean(this._bc);
    return Boolean(peerOpen || dcOpen || wsOpen || bcReady);
  }

  getTransportStatus() {
    return {
      mode: this._mode,
      connected: this.isConnected(),
      signalingUrl: this._signalingUrl,
      outgoingStreamActive: this._outgoingStreamActive,
      incomingStreamActive: Boolean(this._remoteStream || this._remoteCanvasActive),
      quality: { ...this._quality },
    };
  }

  /**
   * Load free open-source PeerJS (MIT) runtime on demand for automatic P2P WebRTC signaling.
   */
  async _loadPeerConstructor() {
    if (this._peerJsLoader) return this._peerJsLoader();
    const mod = await import('https://esm.sh/peerjs@1.5.4');
    return mod.Peer || mod.default?.Peer || mod.default;
  }

  /**
   * Desktop/Host side: Automatically listen on a temporary PeerJS WebRTC ID (`arcanis-p-<token>`)
   * whenever a QR pairing session is created so a scanning phone connects automatically!
   */
  async hostPairingPeer(token) {
    if (!token) return { ok: false, error: 'Missing pairing token.' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, error: 'Offline — automatic WebRTC signaling unavailable.' };
    }

    this._closePeerJs();
    this._mode = 'webrtc-peerjs';
    this._quality = { state: 'Listening for QR Scan…', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
    this._publishTransportState();

    try {
      const PeerCtor = await this._loadPeerConstructor();
      const hostPeerId = `arcanis-p-${token}`;
      const peer = new PeerCtor(hostPeerId, {
        config: { iceServers: DEFAULT_ICE_SERVERS },
      });
      this._peer = peer;

      return await new Promise((resolve) => {
        let settled = false;
        const finish = (res) => {
          if (settled) return;
          settled = true;
          resolve(res);
        };
        const timer = setTimeout(() => {
          finish({ ok: false, error: 'Signaling server timeout — use Manual WebRTC SDP or Local Tab Sync.' });
        }, 9000);

        peer.on('open', (id) => {
          clearTimeout(timer);
          this._quality = { state: 'Waiting for Peer Scan (WebRTC Ready)', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
          this._publishTransportState();
          this.logger?.info('Transport', `WebRTC pairing listener ready (${id}).`);
          finish({ ok: true, peerId: id });
        });

        peer.on('connection', (conn) => {
          this._bindPeerJsConnection(conn, { expectedToken: token });
        });

        peer.on('call', (call) => {
          // Receive opt-in live camera stream from connected peer (never activates local camera)
          this._mediaCall = call;
          call.answer();
          call.on('stream', (remoteStream) => {
            this._remoteStream = remoteStream;
            if (this._remoteVideoEl) {
              this._remoteVideoEl.srcObject = remoteStream;
              if (typeof this._remoteVideoEl.play === 'function') {
                void this._remoteVideoEl.play().catch(() => {});
              }
            }
            this._publishTransportState();
            this.logger?.info('Streaming', 'Receiving live opt-in camera stream from paired smartphone.');
          });
          call.on('close', () => {
            this._remoteStream = null;
            if (this._remoteVideoEl) this._remoteVideoEl.srcObject = null;
            this._publishTransportState();
          });
        });

        peer.on('error', (err) => {
          clearTimeout(timer);
          this._quality = { state: `Signaling Error (${err?.type || 'network'})`, rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
          this._publishTransportState();
          finish({ ok: false, error: err?.message || 'PeerJS signaling error.' });
        });
      });
    } catch (err) {
      this._quality = { state: 'Signaling Unavailable', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
      this._publishTransportState();
      return { ok: false, error: err?.message || 'Could not load PeerJS signaling runtime.' };
    }
  }

  /**
   * Smartphone/Joiner side: Automatically connect via WebRTC DataChannel to the hosting Desktop
   * as soon as the user taps "Approve Pairing" on a scanned QR link!
   */
  async connectToPairingPeer(token) {
    if (!token) return { ok: false, error: 'Missing pairing token.' };
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return { ok: false, error: 'Browser is offline — metadata will stay queued until online.' };
    }

    this._closePeerJs();
    this._mode = 'webrtc-peerjs';
    const targetPeerId = `arcanis-p-${token}`;
    this._remotePeerId = targetPeerId;
    this._quality = { state: 'Connecting to Host via WebRTC…', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
    this._publishTransportState();

    try {
      const PeerCtor = await this._loadPeerConstructor();
      const localId = this.deviceRegistry.getLocalDevice()?.deviceId || 'peer';
      const clientPeerId = `arcanis-c-${localId.toLowerCase().replace(/[^a-z0-9]/g, '')}-${Math.random().toString(36).slice(2, 6)}`;
      const peer = new PeerCtor(clientPeerId, {
        config: { iceServers: DEFAULT_ICE_SERVERS },
      });
      this._peer = peer;

      return await new Promise((resolve) => {
        let settled = false;
        const finish = (res) => {
          if (settled) return;
          settled = true;
          resolve(res);
        };
        const timer = setTimeout(() => {
          finish({ ok: false, error: 'Could not reach host device — make sure Desktop still has QR pairing open.' });
        }, 12000);

        peer.on('open', () => {
          const conn = peer.connect(targetPeerId, { reliable: true });
          this._bindPeerJsConnection(conn, {
            onOpenCallback: () => {
              clearTimeout(timer);
              // Immediately announce approved pairing to Desktop so Desktop detects this phone!
              const handshake = {
                type: 'ARCANIS_PAIR_ACCEPT',
                token,
                device: this.deviceRegistry.getLocalDevice(),
                sentAt: new Date().toISOString(),
              };
              conn.send(JSON.stringify(handshake));
              this.logger?.info('Transport', 'Connected to host via WebRTC DataChannel; sent pairing acceptance.');
              finish({ ok: true, connected: true, targetPeerId });
            },
          });
        });

        peer.on('call', (call) => {
          this._mediaCall = call;
          call.answer();
          call.on('stream', (remoteStream) => {
            this._remoteStream = remoteStream;
            if (this._remoteVideoEl) {
              this._remoteVideoEl.srcObject = remoteStream;
              if (typeof this._remoteVideoEl.play === 'function') void this._remoteVideoEl.play().catch(() => {});
            }
            this._publishTransportState();
          });
        });

        peer.on('error', (err) => {
          clearTimeout(timer);
          this._quality = { state: `Connection Failed (${err?.type || 'network'})`, rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
          this._publishTransportState();
          finish({ ok: false, error: err?.message || 'WebRTC peer connection failed.' });
        });
      });
    } catch (err) {
      this._quality = { state: 'Signaling Unavailable', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
      this._publishTransportState();
      return { ok: false, error: err?.message || 'Could not initialize PeerJS WebRTC connection.' };
    }
  }

  _bindPeerJsConnection(conn, { expectedToken = null, onOpenCallback = null } = {}) {
    if (!conn) return;
    this._peerConn = conn;
    this._remotePeerId = conn.peer || this._remotePeerId;

    conn.on('open', () => {
      this._quality = { state: 'Connected (WebRTC P2P)', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
      this._startHeartbeat(conn);
      this._publishTransportState();
      if (typeof onOpenCallback === 'function') onOpenCallback();
    });

    conn.on('data', (raw) => {
      try {
        const msg = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (msg?.type === 'ARCANIS_PING') {
          if (conn.open) conn.send(JSON.stringify({ type: 'ARCANIS_PONG', t: msg.t }));
          return;
        }
        if (msg?.type === 'ARCANIS_PONG' && Number.isFinite(Number(msg.t))) {
          const rttMs = Math.max(1, Math.round(Date.now() - Number(msg.t)));
          this._quality = { state: 'Connected (WebRTC P2P)', rttMs, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
          this._publishTransportState();
          return;
        }
        if (msg?.type === 'ARCANIS_STREAM_FRAME' && typeof msg.dataUrl === 'string' && msg.dataUrl.startsWith('data:image/jpeg;base64,')) {
          this._renderIncomingFrameDataUrl(msg.dataUrl);
          return;
        }
        if (msg?.type === 'ARCANIS_PAIR_ACCEPT' && expectedToken) {
          void (async () => {
            const res = await this.deviceRegistry.acceptRemotePeerHandshake(msg.device, msg.token);
            if (res.ok) {
              this._remotePeerId = conn.peer || this._remotePeerId;
              conn.send(
                JSON.stringify({
                  type: 'ARCANIS_PAIR_CONFIRMED',
                  device: this.deviceRegistry.getLocalDevice(),
                  confirmedAt: new Date().toISOString(),
                })
              );
              this._publishTransportState();
            }
          })();
          return;
        }
        if (msg?.type === 'ARCANIS_PAIR_CONFIRMED') {
          if (msg.device?.deviceId) {
            void this.deviceRegistry.setPeerStatus(msg.device.deviceId, SYNC_STATES.CONNECTED);
          }
          this.eventBus.emit(EVENTS.DEVICE_CONNECTED, { device: msg.device, via: 'webrtc-peerjs' });
          this._publishTransportState();
          return;
        }
        this._handleIncomingRaw(msg, 'webrtc-peerjs');
      } catch {
        // Ignore malformed packet
      }
    });

    conn.on('close', () => {
      this._stopHeartbeat();
      this._peerConn = null;
      this._remoteStream = null;
      this._remoteCanvasActive = false;
      if (this._remoteVideoEl) this._remoteVideoEl.srcObject = null;
      this._quality = { state: 'Disconnected', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
      this._publishTransportState();
    });

    conn.on('error', () => {
      this._quality = { state: 'Connection Interrupted', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
      this._publishTransportState();
    });
  }

  _startHeartbeat(conn) {
    this._stopHeartbeat();
    this._heartbeatTimer = setInterval(() => {
      if (conn && conn.open) {
        try {
          conn.send(JSON.stringify({ type: 'ARCANIS_PING', t: Date.now() }));
        } catch {}
      }
    }, 8000);
    if (typeof this._heartbeatTimer.unref === 'function') this._heartbeatTimer.unref();
  }

  _stopHeartbeat() {
    if (this._heartbeatTimer) {
      clearInterval(this._heartbeatTimer);
      this._heartbeatTimer = null;
    }
  }

  _startDataChannelFrameRelay() {
    this._stopDataChannelFrameRelay();
    if (typeof document === 'undefined') return;
    if (!this._frameCanvas) this._frameCanvas = document.createElement('canvas');

    this._frameStreamTimer = setInterval(() => {
      if (!this._outgoingStreamActive || !this._peerConn?.open) return;
      const video = this.cameraManager?._videoEl;
      if (!video || !video.videoWidth || !video.videoHeight) return;

      // Match the exact aspect ratio & object-fit: cover crop shown on the sender's screen
      // so detection boxes, trails & trajectories align 1:1 with the streamed phone preview!
      const overlay = document.getElementById('mob-cam-overlay') || document.getElementById('desk-cam-overlay');
      const stageAspect =
        overlay && overlay.width > 0 && overlay.height > 0
          ? overlay.width / overlay.height
          : video.videoWidth / video.videoHeight;

      const isPortrait = stageAspect < 1;
      const targetW = isPortrait ? 320 : 480;
      const targetH = Math.max(180, Math.round(targetW / stageAspect));
      if (this._frameCanvas.width !== targetW || this._frameCanvas.height !== targetH) {
        this._frameCanvas.width = targetW;
        this._frameCanvas.height = targetH;
      }
      const ctx = this._frameCanvas.getContext('2d');
      if (!ctx) return;

      // Compute exact object-fit: cover source crop from raw video matching sender stage
      const videoAspect = video.videoWidth / video.videoHeight;
      let sx = 0;
      let sy = 0;
      let sw = video.videoWidth;
      let sh = video.videoHeight;
      if (videoAspect > stageAspect) {
        sw = video.videoHeight * stageAspect;
        sx = (video.videoWidth - sw) / 2;
      } else {
        sh = video.videoWidth / stageAspect;
        sy = (video.videoHeight - sh) / 2;
      }

      const mirrored = video.classList?.contains('is-mirrored');
      ctx.save();
      if (mirrored) {
        ctx.translate(targetW, 0);
        ctx.scale(-1, 1);
      }
      ctx.drawImage(video, sx, sy, sw, sh, 0, 0, targetW, targetH);
      ctx.restore();

      if (overlay && overlay.width > 0 && overlay.height > 0) {
        try {
          ctx.drawImage(overlay, 0, 0, targetW, targetH);
        } catch {}
      }

      try {
        const dataUrl = this._frameCanvas.toDataURL('image/jpeg', 0.58);
        const buffered = this._peerConn.dataChannel?.bufferedAmount || 0;
        if (buffered < 256 * 1024) {
          this._peerConn.send(JSON.stringify({ type: 'ARCANIS_STREAM_FRAME', dataUrl, w: targetW, h: targetH, ts: Date.now() }));
        }
      } catch {}
    }, 160); // ~6 FPS crisp low-bandwidth live stream over encrypted P2P DataChannel
    if (typeof this._frameStreamTimer.unref === 'function') this._frameStreamTimer.unref();
  }

  _stopDataChannelFrameRelay() {
    if (this._frameStreamTimer) {
      clearInterval(this._frameStreamTimer);
      this._frameStreamTimer = null;
    }
  }

  _renderIncomingFrameDataUrl(dataUrl) {
    if (!this._remoteCanvasActive) {
      this._remoteCanvasActive = true;
      this._publishTransportState();
    }
    if (!this._remoteCanvasEl || typeof Image === 'undefined') return;
    const img = new Image();
    img.onload = () => {
      const c = this._remoteCanvasEl;
      if (!c) return;
      if (c.width !== img.width || c.height !== img.height) {
        c.width = img.width;
        c.height = img.height;
      }
      // Dynamically match Desktop phone stage container to exact incoming phone aspect ratio (portrait or landscape)
      const stage = c.parentElement;
      if (stage && img.width > 0 && img.height > 0) {
        const portrait = img.height > img.width;
        stage.classList.toggle('cam-stage--portrait', portrait);
        stage.style.aspectRatio = `${img.width} / ${img.height}`;
      }
      const ctx = c.getContext('2d');
      if (ctx) ctx.drawImage(img, 0, 0, c.width, c.height);
    };
    img.src = dataUrl;
  }

  _closePeerJs() {
    this._stopHeartbeat();
    this._stopDataChannelFrameRelay();
    if (this._mediaCall) {
      try { this._mediaCall.close(); } catch {}
      this._mediaCall = null;
    }
    if (this._peerConn) {
      try { this._peerConn.close(); } catch {}
      this._peerConn = null;
    }
    if (this._peer) {
      try { this._peer.destroy(); } catch {}
      this._peer = null;
    }
    this._remotePeerId = null;
  }

  /**
   * Connect via replaceable external WebSocket signaling server (optional, user-configured).
   */
  connectWebSocketSignaling(wsUrl, pairingToken = '') {
    const cleanUrl = String(wsUrl || '').trim();
    if (!/^wss?:\/\//i.test(cleanUrl)) {
      return { ok: false, error: 'Signaling URL must start with ws:// or wss://.' };
    }
    this.disconnectAll('reconnect');
    this._signalingUrl = cleanUrl;
    this._mode = 'webrtc-ws';

    try {
      const factory = this._wsFactory || ((u) => new WebSocket(u));
      this._ws = factory(cleanUrl);
      this._ws.onopen = () => {
        this._quality = { ...this._quality, state: 'Signaling Connected', lastCheckedAt: new Date().toISOString() };
        const local = this.deviceRegistry.getLocalDevice();
        this._ws.send(JSON.stringify({ type: 'HELLO', device: local, token: pairingToken }));
        this._publishTransportState();
        this.logger?.info('Transport', `WebSocket signaling connected (${cleanUrl}).`);
      };
      this._ws.onmessage = (ev) => {
        try {
          const data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
          void this._handleSignalingOrPayload(data);
        } catch {
          // Ignore malformed frame
        }
      };
      this._ws.onerror = () => {
        this._quality = { ...this._quality, state: 'Signaling Error' };
        this._publishTransportState();
      };
      this._ws.onclose = () => {
        this._quality = { ...this._quality, state: 'Connection Lost' };
        this._publishTransportState();
      };
      this._publishTransportState();
      return { ok: true, mode: this._mode };
    } catch (err) {
      this._mode = 'disconnected';
      this._publishTransportState();
      return { ok: false, error: err?.message || 'WebSocket connection failed.' };
    }
  }

  /**
   * Enable zero-server same-browser tab synchronization (`BroadcastChannel`).
   */
  enableLocalChannel() {
    if (!this._bc) {
      return { ok: false, error: 'BroadcastChannel is not supported in this environment.' };
    }
    this._mode = 'broadcast-local';
    this._quality = { state: 'Local Channel Ready', rttMs: 1, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
    this._publishTransportState();
    this.logger?.info('Transport', 'Local cross-tab BroadcastChannel transport enabled.');
    return { ok: true, mode: this._mode };
  }

  /**
   * Serverless WebRTC Step 1 (Offerer): Create SDP Offer for copy/paste or QR exchange.
   */
  async createManualWebRTCOffer({ includeLocalCamera = false } = {}) {
    if (!this._hasWebRTC()) {
      return { ok: false, error: 'WebRTC (RTCPeerConnection) is not supported in this browser.' };
    }
    this._closePeerConnection();
    this._mode = 'webrtc-manual';
    this._pc = this._createPeerConnection();

    this._dc = this._pc.createDataChannel('arcanis-sync', { ordered: true });
    this._bindDataChannel(this._dc);

    if (includeLocalCamera && this.cameraManager.isActive() && this.cameraManager._stream) {
      this._attachLocalTracksToPC(this.cameraManager._stream);
    }

    const offer = await this._pc.createOffer();
    await this._pc.setLocalDescription(offer);
    await this._waitForIceGathering(this._pc, 1200);

    const payload = JSON.stringify({
      type: 'ARCANIS_SDP_OFFER',
      device: this.deviceRegistry.getLocalDevice(),
      sdp: this._pc.localDescription,
    });
    this._publishTransportState();
    return { ok: true, offerJson: payload };
  }

  /**
   * Serverless WebRTC Step 2 (Answerer): Accept SDP Offer JSON and produce SDP Answer JSON.
   */
  async acceptManualOfferAndCreateAnswer(offerJson, { includeLocalCamera = false } = {}) {
    if (!this._hasWebRTC()) {
      return { ok: false, error: 'WebRTC (RTCPeerConnection) is not supported in this browser.' };
    }
    let parsed;
    try {
      parsed = typeof offerJson === 'string' ? JSON.parse(offerJson) : offerJson;
    } catch {
      return { ok: false, error: 'Invalid SDP Offer JSON.' };
    }
    if (!parsed?.sdp) return { ok: false, error: 'Missing SDP Offer payload.' };

    this._closePeerConnection();
    this._mode = 'webrtc-manual';
    this._pc = this._createPeerConnection();
    this._pc.ondatachannel = (ev) => {
      this._dc = ev.channel;
      this._bindDataChannel(this._dc);
    };

    if (includeLocalCamera && this.cameraManager.isActive() && this.cameraManager._stream) {
      this._attachLocalTracksToPC(this.cameraManager._stream);
    }

    await this._pc.setRemoteDescription(parsed.sdp);
    const answer = await this._pc.createAnswer();
    await this._pc.setLocalDescription(answer);
    await this._waitForIceGathering(this._pc, 1200);

    const payload = JSON.stringify({
      type: 'ARCANIS_SDP_ANSWER',
      device: this.deviceRegistry.getLocalDevice(),
      sdp: this._pc.localDescription,
    });
    this._publishTransportState();
    return { ok: true, answerJson: payload };
  }

  /**
   * Serverless WebRTC Step 3 (Offerer): Apply remote SDP Answer JSON to complete P2P link.
   */
  async applyManualWebRTCAnswer(answerJson) {
    if (!this._pc) return { ok: false, error: 'Create a WebRTC Offer first before applying an Answer.' };
    let parsed;
    try {
      parsed = typeof answerJson === 'string' ? JSON.parse(answerJson) : answerJson;
    } catch {
      return { ok: false, error: 'Invalid SDP Answer JSON.' };
    }
    if (!parsed?.sdp) return { ok: false, error: 'Missing SDP Answer payload.' };
    await this._pc.setRemoteDescription(parsed.sdp);
    this._publishTransportState();
    return { ok: true };
  }

  /**
   * Optional Opt-In Live Camera Streaming (Milestone 03):
   * Requires explicit user consent (`consentGiven: true`) and an already-active local camera.
   */
  startOutgoingStream({ consentGiven = false } = {}) {
    if (!consentGiven) {
      return { ok: false, error: 'Explicit sender consent is required to start live camera streaming.' };
    }
    if (!this.cameraManager.isActive() || !this.cameraManager._stream) {
      return { ok: false, error: 'Start your local camera first before streaming to a paired device.' };
    }

    // PeerJS WebRTC live stream path: attempt native MediaStream + guaranteed DataChannel frame relay
    if (this._mode === 'webrtc-peerjs' && this._peer && this._remotePeerId && this._peerConn?.open) {
      try {
        this._mediaCall = this._peer.call(this._remotePeerId, this.cameraManager._stream);
      } catch {
        this._mediaCall = null;
      }
      this._outgoingStreamActive = true;
      this._startDataChannelFrameRelay();
      this.logger?.info('Streaming', 'Opt-in live camera stream started over WebRTC P2P (no recording).');
      this._publishTransportState();
      return { ok: true, streaming: true };
    }

    if (!this._pc) {
      return { ok: false, error: 'Establish a WebRTC peer connection first to stream live video.' };
    }

    this._attachLocalTracksToPC(this.cameraManager._stream);
    this.logger?.info('Streaming', 'Opt-in live camera stream attached to active peer connection (no recording).');
    this._publishTransportState();
    return { ok: true, streaming: true };
  }

  stopOutgoingStream(reason = 'user') {
    this._stopDataChannelFrameRelay();
    if (this._mediaCall) {
      try { this._mediaCall.close(); } catch {}
      this._mediaCall = null;
    }
    if (this._pc) {
      for (const sender of this._outgoingSenders) {
        try {
          this._pc.removeTrack?.(sender);
        } catch {
          // Ignore already-removed track
        }
      }
    }
    this._outgoingSenders = [];
    this._outgoingStreamActive = false;
    this.send({ type: 'STREAM_STOPPED', reason, deviceId: this.deviceRegistry.getLocalDevice()?.deviceId });
    this._publishTransportState();
    this.logger?.info('Streaming', `Stopped outgoing live camera stream (${reason}).`);
    return { ok: true };
  }

  /**
   * Send a validated metadata message over the active transport.
   */
  send(message) {
    const safe = validateSafePayload(message);
    if (!safe.valid) return { ok: false, error: safe.error };

    const envelope = {
      ...message,
      senderDeviceId: this.deviceRegistry.getLocalDevice()?.deviceId || 'local-device',
      sentAt: new Date().toISOString(),
    };
    const serialized = JSON.stringify(envelope);

    if (this._peerConn && this._peerConn.open) {
      this._peerConn.send(serialized);
      return { ok: true, via: 'webrtc-peerjs' };
    }
    if (this._dc && this._dc.readyState === 'open') {
      this._dc.send(serialized);
      return { ok: true, via: 'webrtc-datachannel' };
    }
    if (this._ws && this._ws.readyState === 1) {
      this._ws.send(serialized);
      return { ok: true, via: 'websocket' };
    }
    if (this._mode === 'broadcast-local' && this._bc) {
      this._bc.postMessage(envelope);
      return { ok: true, via: 'broadcast-local' };
    }
    return { ok: false, queuedOnly: true, error: 'No active peer transport connected.' };
  }

  disconnectAll(reason = 'user') {
    this.stopOutgoingStream(reason);
    this._closePeerJs();
    this._closePeerConnection();
    if (this._ws) {
      try { this._ws.close(); } catch {}
      this._ws = null;
    }
    this._remoteStream = null;
    if (this._remoteVideoEl) this._remoteVideoEl.srcObject = null;
    this._mode = 'disconnected';
    this._quality = { state: 'Disconnected', rttMs: null, bitrateKbps: null, lastCheckedAt: new Date().toISOString() };
    this.stateStore.updateSlice('sync', { status: SYNC_STATES.DISCONNECTED });
    this._publishTransportState();
  }

  _hasWebRTC() {
    return Boolean(this._rtcFactory || typeof RTCPeerConnection !== 'undefined');
  }

  _createPeerConnection() {
    const pc = this._rtcFactory
      ? this._rtcFactory({ iceServers: DEFAULT_ICE_SERVERS })
      : new RTCPeerConnection({ iceServers: DEFAULT_ICE_SERVERS });

    pc.ontrack = (ev) => {
      const stream = ev.streams?.[0] || (typeof MediaStream !== 'undefined' ? new MediaStream([ev.track]) : null);
      this._remoteStream = stream;
      if (this._remoteVideoEl && stream) {
        this._remoteVideoEl.srcObject = stream;
        if (typeof this._remoteVideoEl.play === 'function') {
          void this._remoteVideoEl.play().catch(() => {});
        }
      }
      this._publishTransportState();
      this.logger?.info('Streaming', 'Receiving optional live camera stream from paired peer.');
    };

    pc.onconnectionstatechange = () => {
      const st = pc.connectionState || 'unknown';
      this._quality = { ...this._quality, state: st, lastCheckedAt: new Date().toISOString() };
      if (st === 'disconnected' || st === 'failed' || st === 'closed') {
        this._remoteStream = null;
        if (this._remoteVideoEl) this._remoteVideoEl.srcObject = null;
      }
      this._publishTransportState();
    };

    this._startStatsPolling();
    return pc;
  }

  _attachLocalTracksToPC(stream) {
    if (!this._pc || !stream || typeof stream.getVideoTracks !== 'function') return;
    for (const track of stream.getVideoTracks()) {
      const sender = this._pc.addTrack?.(track, stream);
      if (sender) this._outgoingSenders.push(sender);
    }
    this._outgoingStreamActive = true;
  }

  _bindDataChannel(dc) {
    if (!dc) return;
    dc.onopen = () => {
      this._quality = { ...this._quality, state: 'Connected (P2P DataChannel)', lastCheckedAt: new Date().toISOString() };
      this._publishTransportState();
      this.eventBus.emit(EVENTS.DEVICE_CONNECTED, { via: 'webrtc-datachannel' });
    };
    dc.onmessage = (ev) => {
      try {
        const parsed = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
        this._handleIncomingRaw(parsed, 'webrtc-datachannel');
      } catch {
        // Ignore malformed message
      }
    };
    dc.onclose = () => {
      this._quality = { ...this._quality, state: 'Disconnected', lastCheckedAt: new Date().toISOString() };
      this._publishTransportState();
    };
  }

  async _handleSignalingOrPayload(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'ARCANIS_SDP_OFFER' && this._ws && this._ws.readyState === 1) {
      const ans = await this.acceptManualOfferAndCreateAnswer(msg);
      if (ans.ok) this._ws.send(ans.answerJson);
      return;
    }
    if (msg.type === 'ARCANIS_SDP_ANSWER' && this._pc) {
      await this.applyManualWebRTCAnswer(msg);
      return;
    }
    this._handleIncomingRaw(msg, 'websocket');
  }

  _handleIncomingRaw(msg, via) {
    if (!msg || typeof msg !== 'object') return;
    const localId = this.deviceRegistry.getLocalDevice()?.deviceId;
    if (msg.senderDeviceId && msg.senderDeviceId === localId) return; // ignore echo
    const safe = validateSafePayload(msg);
    if (!safe.valid) return;

    if (msg.type === 'STREAM_STOPPED') {
      this._remoteStream = null;
      this._remoteCanvasActive = false;
      if (this._remoteVideoEl) this._remoteVideoEl.srcObject = null;
      if (this._remoteCanvasEl) {
        const ctx = this._remoteCanvasEl.getContext?.('2d');
        if (ctx) ctx.clearRect(0, 0, this._remoteCanvasEl.width, this._remoteCanvasEl.height);
        const stg = this._remoteCanvasEl.parentElement;
        if (stg) {
          stg.classList.remove('cam-stage--portrait');
          stg.style.aspectRatio = '';
        }
      }
      this._publishTransportState();
      return;
    }

    for (const fn of this._messageHandlers) {
      try { fn({ ...msg, _via: via }); } catch {}
    }
  }

  _waitForIceGathering(pc, timeoutMs = 1200) {
    return new Promise((resolve) => {
      if (!pc || pc.iceGatheringState === 'complete') return resolve();
      const timer = setTimeout(resolve, timeoutMs);
      const onChange = () => {
        if (pc.iceGatheringState === 'complete') {
          clearTimeout(timer);
          pc.removeEventListener?.('icegatheringstatechange', onChange);
          resolve();
        }
      };
      pc.addEventListener?.('icegatheringstatechange', onChange);
    });
  }

  _startStatsPolling() {
    if (this._statsTimer) clearInterval(this._statsTimer);
    this._statsTimer = setInterval(async () => {
      if (!this._pc || typeof this._pc.getStats !== 'function') return;
      try {
        const stats = await this._pc.getStats();
        let rttMs = null;
        stats.forEach((report) => {
          if (report.type === 'candidate-pair' && report.state === 'succeeded' && Number.isFinite(report.currentRoundTripTime)) {
            rttMs = Math.round(report.currentRoundTripTime * 1000);
          }
        });
        if (rttMs !== null) {
          this._quality = { ...this._quality, rttMs, lastCheckedAt: new Date().toISOString() };
          this._publishTransportState();
        }
      } catch {
        // Ignore transient stats read error
      }
    }, 3000);
    if (typeof this._statsTimer.unref === 'function') this._statsTimer.unref();
  }

  _closePeerConnection() {
    if (this._statsTimer) {
      clearInterval(this._statsTimer);
      this._statsTimer = null;
    }
    if (this._dc) {
      try { this._dc.close(); } catch {}
      this._dc = null;
    }
    if (this._pc) {
      try { this._pc.close(); } catch {}
      this._pc = null;
    }
    this._outgoingSenders = [];
    this._outgoingStreamActive = false;
  }

  _publishTransportState() {
    const syncSlice = this.stateStore.getSlice('sync') || {};
    const connected = this.isConnected();
    const nextStatus = connected
      ? SYNC_STATES.CONNECTED
      : syncSlice.status === SYNC_STATES.PAIRING
        ? SYNC_STATES.PAIRING
        : SYNC_STATES.DISCONNECTED;

    const incomingActive = Boolean(this._remoteStream || this._remoteCanvasActive);
    this.stateStore.updateSlice('sync', {
      transportMode: this._mode,
      transportConnected: connected,
      signalingUrl: this._signalingUrl,
      outgoingStreamActive: this._outgoingStreamActive,
      incomingStreamActive: incomingActive,
      incomingViaCanvas: Boolean(!this._remoteStream && this._remoteCanvasActive),
      connectionQuality: { ...this._quality },
      status: nextStatus,
    });

    const cam = this.stateStore.getSlice('camera');
    if (cam) {
      this.stateStore.updateSlice('camera', {
        smartphoneRemote: {
          ...cam.smartphoneRemote,
          streamActive: incomingActive,
          status: incomingActive
            ? 'Streaming Live'
            : connected
              ? SYNC_STATES.CONNECTED
              : SYNC_STATES.DISCONNECTED,
        },
      });
    }
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
    this.disconnectAll('destroy');
    if (this._bc) {
      try { this._bc.close(); } catch {}
      this._bc = null;
    }
  }
}
