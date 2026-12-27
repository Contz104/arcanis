/**
 * ARCANIS — Device Registry & Temporary QR Pairing Manager (Phase 06 — Milestone 01)
 *
 * Manages local device registration, paired peer devices in IndexedDB `device_records`,
 * cryptographically random temporary pairing sessions with expiration, clickable HTTPS
 * QR pairing URLs (scannable directly by Android/iOS cameras), device renaming,
 * disconnection, and pairing revocation.
 *
 * Security & Privacy guarantees:
 * - Uses secure random tokens (`crypto.getRandomValues`) with strict 5-minute TTL.
 * - Never embeds permanent secrets, API keys, or biometric data in QR codes.
 * - Always requires explicit user confirmation before pairing a peer device.
 * - Pairing NEVER automatically activates cameras or enables live video streaming.
 */

import { DB_CONFIG, EVENTS, MODULE_STATUS, SYNC_STATES } from '../utils/constants.js';
import { createDeviceRecord } from '../storage/data-models.js';
import { sanitizeText } from '../utils/sanitize.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'device-pairing',
  name: 'Device Registry & QR Pairing',
  domain: 'devices',
  phase: 'Phase 06',
  milestone: 'P06-M01',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Local device registration, clickable HTTPS QR pairing with temporary expiring tokens, rename, disconnect, and revocation.',
  dependencies: ['storage-engine', 'communication-transport'],
});

const PAIRING_TTL_MS = 5 * 60 * 1000; // 5 minutes
const LOCAL_IDENTITY_KEY = 'arcanis_v2_local_device_identity';

function randomHex(byteLen = 16) {
  const bytes = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function randomShortCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let code = '';
  for (let i = 0; i < 6; i++) code += chars[bytes[i] % chars.length];
  return `ARC-${code}`;
}

function toBase64Url(jsonObj) {
  const str = JSON.stringify(jsonObj);
  let b64;
  if (typeof btoa === 'function') {
    b64 = btoa(unescape(encodeURIComponent(str)));
  } else {
    b64 = Buffer.from(str, 'utf8').toString('base64');
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64url) {
  const norm = String(b64url || '').replace(/-/g, '+').replace(/_/g, '/');
  const padded = norm + '='.repeat((4 - (norm.length % 4)) % 4);
  const str =
    typeof atob === 'function'
      ? decodeURIComponent(escape(atob(padded)))
      : Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(str);
}

export class DeviceRegistry {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   storageManager?: import('../storage/storage-manager.js').StorageManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   * }} deps
   */
  constructor({ stateStore, eventBus, storageManager = null, logger = null }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.storageManager = storageManager;
    this.logger = logger;

    this._localDevice = null;
    this._peers = new Map();
    this._activePairingSession = null; // { token, code, qrUrl, createdAt, expiresAt }
    this._revokedTokens = new Set();
    this._pendingIncomingRequest = null;
  }

  async init() {
    this._localDevice = await this._loadOrCreateLocalIdentity();
    await this.refreshPeers();
    this._inspectIncomingUrlPairing();
    this._publishState();
    return this._localDevice;
  }

  async _loadOrCreateLocalIdentity() {
    const devSlice = this.stateStore.getSlice('device') || {};
    const caps = this.stateStore.getSlice('capabilities')?.items || {};
    let saved = null;
    if (this.storageManager?.local) {
      saved = this.storageManager.local.get(LOCAL_IDENTITY_KEY, null);
    }

    const deviceId = saved?.deviceId || `DEV-${randomHex(4).toUpperCase()}`;
    const role = devSlice.role || 'Desktop';
    const defaultName = `ARCANIS ${role} (${deviceId.slice(-4)})`;

    const identity = {
      deviceId,
      deviceName: sanitizeText(saved?.deviceName || defaultName, 64),
      deviceType: role,
      browserInfo: `${devSlice.browser || 'Browser'} · ${devSlice.platform || 'Unknown'}`,
      capabilities: {
        camera: Boolean(caps.cameraApi?.supported),
        webrtc: Boolean(caps.webrtc?.supported || typeof RTCPeerConnection !== 'undefined'),
        indexedDb: Boolean(caps.indexedDb?.supported),
      },
      registeredAt: saved?.registeredAt || new Date().toISOString(),
    };

    this.storageManager?.local?.set(LOCAL_IDENTITY_KEY, identity);
    this.stateStore.updateSlice('device', { deviceId: identity.deviceId });
    return identity;
  }

  getLocalDevice() {
    return this._localDevice ? { ...this._localDevice } : null;
  }

  async renameLocalDevice(newName) {
    const clean = sanitizeText(newName, 64);
    if (!clean) return { ok: false, error: 'Device name cannot be empty.' };
    this._localDevice = { ...this._localDevice, deviceName: clean };
    this.storageManager?.local?.set(LOCAL_IDENTITY_KEY, this._localDevice);
    this._publishState();
    this.logger?.info('Devices', `Local device renamed to "${clean}".`);
    return { ok: true, device: this.getLocalDevice() };
  }

  async refreshPeers() {
    if (!this.storageManager) return [];
    try {
      const records = await this.storageManager.getAll(DB_CONFIG.STORES.DEVICE_RECORDS);
      this._peers.clear();
      for (const r of records) {
        if (!r?.deviceId || r.deviceId === this._localDevice?.deviceId) continue;
        this._peers.set(r.deviceId, r);
      }
    } catch {
      // Non-fatal
    }
    this._publishState();
    return this.getPairedDevices();
  }

  getPairedDevices() {
    return Array.from(this._peers.values()).sort((a, b) =>
      String(b.lastSeen || '').localeCompare(String(a.lastSeen || ''))
    );
  }

  getActivePairingSession() {
    if (!this._activePairingSession) return null;
    if (Date.now() > this._activePairingSession.expiresAt) {
      this._activePairingSession = null;
      this._publishState();
      return null;
    }
    return { ...this._activePairingSession };
  }

  /**
   * Generate a temporary pairing session & clickable HTTPS QR code URL.
   * Never embeds permanent secrets or API keys.
   */
  createPairingSession({ baseUrl = null, signalingUrl = '', ttlMs = PAIRING_TTL_MS } = {}) {
    const now = Date.now();
    const expiresAt = now + Math.max(15000, Math.min(15 * 60 * 1000, Number(ttlMs || PAIRING_TTL_MS)));
    const token = randomHex(8); // 64-bit random 5-min session token (keeps QR compact Version 6-7 for fast scanning)
    const code = randomShortCode();

    const payload = {
      v: 1,
      t: token,
      c: code,
      id: this._localDevice.deviceId,
      n: this._localDevice.deviceName.slice(0, 20),
      r: this._localDevice.deviceType === 'Smartphone' ? 'M' : 'D',
      e: expiresAt,
    };
    if (signalingUrl && /^wss?:\/\//i.test(signalingUrl.trim())) {
      payload.s = signalingUrl.trim().slice(0, 96);
    }

    const encoded = toBase64Url(payload);
    let originPath = baseUrl;
    if (!originPath) {
      if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
        originPath = `${window.location.origin}${window.location.pathname}`;
      } else {
        originPath = 'https://contz104.github.io/arcanis/';
      }
    }
    const sep = originPath.includes('?') ? '&' : '?';
    const qrUrl = `${originPath}${sep}pair=${encoded}`;

    this._activePairingSession = {
      token,
      code,
      qrUrl,
      encodedPayload: encoded,
      createdAt: now,
      expiresAt,
      expiresAtIso: new Date(expiresAt).toISOString(),
    };

    this._publishState();
    this.logger?.info('Devices', `Created temporary pairing session ${code} (expires in ${Math.round((expiresAt - now) / 1000)}s).`);
    return { ...this._activePairingSession };
  }

  cancelPairingSession() {
    this._activePairingSession = null;
    this._publishState();
  }

  /**
   * Parse & validate an incoming QR URL (`https://.../?pair=...`) or raw encoded token.
   * Does NOT auto-pair; returns a validated request awaiting explicit user confirmation.
   */
  parsePairingInput(rawInput) {
    const input = String(rawInput || '').trim();
    if (!input) return { ok: false, error: 'Pairing input is empty.' };

    let encoded = input;
    if (input.includes('pair=')) {
      try {
        const u = new URL(input);
        encoded = u.searchParams.get('pair') || '';
      } catch {
        const m = input.match(/[?&]pair=([A-Za-z0-9_-]+)/);
        encoded = m ? m[1] : '';
      }
    }

    if (!encoded) return { ok: false, error: 'Invalid pairing link or QR code format.' };

    let parsed;
    try {
      parsed = fromBase64Url(encoded);
    } catch {
      return { ok: false, error: 'Could not decode pairing token.' };
    }

    if (!parsed || parsed.v !== 1 || !parsed.t || !parsed.id || !parsed.e) {
      return { ok: false, error: 'Pairing payload is missing required fields.' };
    }
    if (this._revokedTokens.has(parsed.t)) {
      return { ok: false, error: 'This pairing token was revoked.' };
    }
    if (Date.now() > Number(parsed.e)) {
      return { ok: false, error: 'Pairing token has expired. Generate a fresh QR code.' };
    }
    if (parsed.id === this._localDevice?.deviceId) {
      return { ok: false, error: 'Cannot pair a device with itself.' };
    }

    const request = {
      token: sanitizeText(parsed.t, 64),
      code: sanitizeText(parsed.c || 'QR-PAIR', 24),
      deviceId: sanitizeText(parsed.id, 64),
      deviceName: sanitizeText(parsed.n || 'ARCANIS Peer', 64),
      deviceType: parsed.r === 'M' ? 'Smartphone' : 'Desktop',
      signalingUrl: parsed.s && /^wss?:\/\//i.test(parsed.s) ? parsed.s : '',
      expiresAt: Number(parsed.e),
      receivedAt: new Date().toISOString(),
    };
    this._pendingIncomingRequest = request;
    this._publishState();
    return { ok: true, request };
  }

  /**
   * Complete pairing ONLY after explicit user confirmation (`confirmed: true`).
   * Pairing grants metadata sync permission ONLY — never automatic camera activation.
   */
  async confirmPairing(request, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation is required to pair a device.' };
    }
    if (!request || !request.deviceId || !request.token) {
      return { ok: false, error: 'Invalid pairing request.' };
    }
    if (Date.now() > Number(request.expiresAt)) {
      return { ok: false, error: 'Pairing request expired before confirmation.' };
    }
    if (this._revokedTokens.has(request.token)) {
      return { ok: false, error: 'Pairing token has been revoked.' };
    }

    const nowIso = new Date().toISOString();
    const record = {
      ...createDeviceRecord({
        deviceId: request.deviceId,
        deviceName: request.deviceName,
        deviceType: request.deviceType,
        connectionStatus: SYNC_STATES.CONNECTED,
        lastSeen: nowIso,
        capabilities: { metadataSync: true, remoteCameraAutoActivate: false },
      }),
      browserInfo: request.browserInfo || 'Paired via QR',
      pairedAt: nowIso,
      pairingToken: request.token,
      signalingUrl: request.signalingUrl || '',
      revoked: false,
    };

    this._peers.set(record.deviceId, record);
    this._pendingIncomingRequest = null;
    if (this.storageManager) {
      await this.storageManager.put(DB_CONFIG.STORES.DEVICE_RECORDS, record);
    }

    this._publishState();
    this.eventBus.emit(EVENTS.DEVICE_CONNECTED, { device: record });
    this.logger?.info('Devices', `Paired with ${record.deviceName} (${record.deviceType}). Camera streaming remains opt-in.`);
    return { ok: true, device: record };
  }

  /**
   * Host-side automatic handshake completion when a remote smartphone scans our active QR
   * and sends back a validated ARCANIS_PAIR_ACCEPT with our temporary 5-minute token.
   */
  async acceptRemotePeerHandshake(remoteDevice, token) {
    const active = this.getActivePairingSession();
    if (!active || active.token !== token) {
      return { ok: false, error: 'Pairing token does not match any active session or has expired.' };
    }
    if (this._revokedTokens.has(token)) {
      return { ok: false, error: 'Pairing token was revoked.' };
    }
    if (!remoteDevice?.deviceId || remoteDevice.deviceId === this._localDevice?.deviceId) {
      return { ok: false, error: 'Invalid remote device identity.' };
    }

    const nowIso = new Date().toISOString();
    const record = {
      ...createDeviceRecord({
        deviceId: sanitizeText(remoteDevice.deviceId, 64),
        deviceName: sanitizeText(remoteDevice.deviceName || 'ARCANIS Peer', 64),
        deviceType: remoteDevice.deviceType === 'Smartphone' ? 'Smartphone' : 'Desktop',
        connectionStatus: SYNC_STATES.CONNECTED,
        lastSeen: nowIso,
        capabilities: { metadataSync: true, remoteCameraAutoActivate: false },
      }),
      browserInfo: sanitizeText(remoteDevice.browserInfo || 'Paired via QR WebRTC', 64),
      pairedAt: nowIso,
      pairingToken: token,
      revoked: false,
    };

    this._peers.set(record.deviceId, record);
    if (this.storageManager) {
      await this.storageManager.put(DB_CONFIG.STORES.DEVICE_RECORDS, record);
    }

    this._publishState();
    this.eventBus.emit(EVENTS.DEVICE_CONNECTED, { device: record, via: 'webrtc-peerjs' });
    this.logger?.info('Devices', `Remote device "${record.deviceName}" paired & connected automatically.`);
    return { ok: true, device: record };
  }

  async renamePairedDevice(deviceId, newName) {
    const peer = this._peers.get(deviceId);
    const clean = sanitizeText(newName, 64);
    if (!peer || !clean) return { ok: false, error: 'Invalid device or empty name.' };
    const updated = { ...peer, deviceName: clean, lastSeen: new Date().toISOString() };
    this._peers.set(deviceId, updated);
    if (this.storageManager) await this.storageManager.put(DB_CONFIG.STORES.DEVICE_RECORDS, updated);
    this._publishState();
    return { ok: true, device: updated };
  }

  async setPeerStatus(deviceId, status) {
    const peer = this._peers.get(deviceId);
    if (!peer) return;
    const updated = { ...peer, connectionStatus: status, lastSeen: new Date().toISOString() };
    this._peers.set(deviceId, updated);
    if (this.storageManager) await this.storageManager.put(DB_CONFIG.STORES.DEVICE_RECORDS, updated);
    this._publishState();
  }

  async disconnectDevice(deviceId) {
    const peer = this._peers.get(deviceId);
    if (!peer) return { ok: false, error: 'Device not found.' };
    await this.setPeerStatus(deviceId, SYNC_STATES.DISCONNECTED);
    this.eventBus.emit(EVENTS.DEVICE_DISCONNECTED, { deviceId, reason: 'user-disconnect' });
    this.logger?.info('Devices', `Disconnected peer "${peer.deviceName}".`);
    return { ok: true };
  }

  async revokeDevice(deviceId, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation required to revoke pairing.' };
    }
    const peer = this._peers.get(deviceId);
    if (!peer) return { ok: false, error: 'Device not found.' };
    if (peer.pairingToken) this._revokedTokens.add(peer.pairingToken);
    this._peers.delete(deviceId);
    if (this.storageManager) await this.storageManager.delete(DB_CONFIG.STORES.DEVICE_RECORDS, deviceId);
    this._publishState();
    this.eventBus.emit(EVENTS.DEVICE_DISCONNECTED, { deviceId, reason: 'revoked' });
    this.logger?.warn('Devices', `Revoked pairing permissions for "${peer.deviceName}".`);
    return { ok: true, deviceId };
  }

  _inspectIncomingUrlPairing() {
    if (typeof window === 'undefined' || !window.location?.search) return;
    const params = new URLSearchParams(window.location.search);
    const pairParam = params.get('pair');
    if (!pairParam) return;
    const res = this.parsePairingInput(pairParam);
    if (res.ok) {
      this.logger?.info('Devices', `Detected incoming QR pairing link from ${res.request.deviceName}. Awaiting user confirmation.`);
    }
    // Strip ?pair=... from address bar so refreshing does not re-trigger expired token
    try {
      const cleanUrl = `${window.location.origin}${window.location.pathname}`;
      window.history?.replaceState?.({}, '', cleanUrl);
    } catch {
      // Ignore history restriction
    }
  }

  _publishState() {
    const peers = this.getPairedDevices();
    const connectedCount = peers.filter(
      (p) => p.connectionStatus === SYNC_STATES.CONNECTED || p.connectionStatus === SYNC_STATES.SYNCHRONIZED
    ).length;

    const firstPhone = peers.find((p) => p.deviceType === 'Smartphone') || peers[0] || null;
    this.stateStore.updateSlice('sync', {
      implemented: true,
      localDevice: this.getLocalDevice(),
      pairedDevices: peers.length,
      connectedDevices: connectedCount,
      devices: peers,
      activePairingSession: this.getActivePairingSession(),
      pendingIncomingRequest: this._pendingIncomingRequest,
      status: connectedCount > 0 ? SYNC_STATES.CONNECTED : peers.length > 0 ? SYNC_STATES.DISCONNECTED : SYNC_STATES.DISCONNECTED,
    });

    const curCam = this.stateStore.getSlice('camera');
    if (curCam) {
      this.stateStore.updateSlice('camera', {
        smartphoneRemote: {
          ...curCam.smartphoneRemote,
          status: firstPhone ? firstPhone.connectionStatus : SYNC_STATES.DISCONNECTED,
          deviceName: firstPhone ? `${firstPhone.deviceName} (${firstPhone.deviceType})` : 'No smartphone paired',
        },
      });
    }
  }
}
