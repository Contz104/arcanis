/**
 * ARCANIS — The Arcane Vision Engine
 * Secure Device Pairing System (Phase 04 — Milestone 02: Remote Communication)
 *
 * Supports all three official pairing workflows:
 *   A. QR Code Pairing (temporary expiring QR payload + optional native camera scan)
 *   B. Pairing Code (temporary expiring code with strict validation)
 *   C. Manual Pairing (validated remote identifier + explicit mutual confirmation)
 *
 * SECURITY:
 * - Temporary short-lived credentials only (default 3 minutes).
 * - Never embeds permanent secrets, passwords, or private API keys in QR codes.
 * - Requires explicit user confirmation on both devices — zero automatic pairing.
 */

import {
  DEFAULT_REMOTE_CONFIG,
  DEVICE_STATES,
  PAIRING_STATUSES,
  REMOTE_TRANSPORT_MODES,
} from '../utils/constants.js';
import { renderQrToCanvas, scanQrFromVideo } from './qr-codec.js';

export const MODULE_META = Object.freeze({
  name: 'DevicePairingManager',
  milestone: 'Phase 04 — Milestone 02',
  implemented: true,
});

const PAIR_PREFIX = 'ARCANIS-PAIR:v1:';
const PAIR_HASH_MARKER = '#pair=';
const DEFAULT_PUBLIC_BASE_URL = 'https://contz104.github.io/arcanis/';
const CODE_RE = /^ARC-[A-Z0-9]{4}-[A-Z0-9]{2}$/;
const FORBIDDEN_FIELDS = new Set(['apiKey', 'secret', 'password', 'privateKey', 'token']);

function resolveAppBaseUrl() {
  if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

function randomToken(len = 6) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const buf = new Uint8Array(len);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < len; i += 1) buf[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i += 1) out += alphabet[buf[i] % alphabet.length];
  return out;
}

function toBase64Url(str) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(str, 'utf8').toString('base64url');
  }
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64url').toString('utf8');
  }
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Parse and validate an ARCANIS QR pairing payload string.
 * Rejects malformed, expired, self-pairing, or secret-bearing payloads.
 * @param {string} rawString
 * @param {{ localDeviceId?: string, nowMs?: number }} [options]
 */
export function parseQrPairingPayload(rawString, { localDeviceId = '', nowMs = Date.now() } = {}) {
  const str = String(rawString || '').trim();
  let encodedPart = null;

  if (str.startsWith(PAIR_PREFIX)) {
    encodedPart = str.slice(PAIR_PREFIX.length);
  } else if (str.includes(PAIR_HASH_MARKER)) {
    encodedPart = str.slice(str.indexOf(PAIR_HASH_MARKER) + PAIR_HASH_MARKER.length).split('&')[0];
  } else if (str.startsWith('pair=')) {
    encodedPart = str.slice(5).split('&')[0];
  }

  if (!encodedPart) {
    return { valid: false, error: 'Unrecognized QR pairing format (expected ARCANIS #pair= URL or ARCANIS-PAIR:v1:).' };
  }

  let data;
  try {
    const json = fromBase64Url(encodedPart);
    data = JSON.parse(json);
  } catch {
    return { valid: false, error: 'Corrupted or unreadable QR pairing payload.' };
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, error: 'Invalid pairing payload object.' };
  }
  for (const key of Object.keys(data)) {
    if (FORBIDDEN_FIELDS.has(key)) {
      return { valid: false, error: `Security violation: forbidden credential field "${key}" in pairing payload.` };
    }
  }

  if (!data.d || !data.c || !data.e || !data.n) {
    return { valid: false, error: 'Incomplete QR pairing credentials.' };
  }
  if (!CODE_RE.test(String(data.c).toUpperCase())) {
    return { valid: false, error: 'Invalid temporary pairing code inside QR payload.' };
  }
  if (localDeviceId && String(data.d).toUpperCase() === localDeviceId.toUpperCase()) {
    return { valid: false, error: 'Cannot pair a device with itself.' };
  }
  if (Number(data.e) < nowMs) {
    return { valid: false, expired: true, error: 'QR pairing code has expired. Generate a fresh code.' };
  }

  return {
    valid: true,
    pairing: {
      deviceId: String(data.d).toUpperCase(),
      displayName: String(data.nm || data.d).replace(/[<>]/g, '').slice(0, 48),
      deviceType: String(data.tp || 'Unknown').slice(0, 24),
      platform: String(data.pl || 'Unknown').slice(0, 32),
      arcanisVersion: String(data.v || 'Unknown').slice(0, 24),
      code: String(data.c).toUpperCase(),
      nonce: String(data.n),
      expiresAt: Number(data.e),
      transportMode: String(data.tr || REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL),
    },
  };
}

export class DevicePairingManager {
  /**
   * @param {{
   *   deviceRegistry: import('./remote-device-registry.js').RemoteDeviceRegistry,
   *   pairingExpiryMs?: number,
   * }} deps
   */
  constructor({ deviceRegistry, pairingExpiryMs = DEFAULT_REMOTE_CONFIG.pairingExpiryMs }) {
    this.deviceRegistry = deviceRegistry;
    this._expiryMs = Math.max(15000, Number(pairingExpiryMs) || DEFAULT_REMOTE_CONFIG.pairingExpiryMs);

    /** @type {object | null} */
    this._activePairing = null;
    /** @type {Map<string, object>} */
    this._pendingConfirmations = new Map();
    /** @type {Set<string>} */
    this._usedNonces = new Set();
  }

  setExpiryMs(ms) {
    const parsed = Number(ms);
    if (Number.isFinite(parsed) && parsed >= 1000) {
      this._expiryMs = parsed;
    }
  }

  /**
   * Generate a temporary pairing code & compact QR payload (no permanent secrets).
   * @param {{ transportMode?: string, ttlMs?: number }} [options]
   */
  createPairingChallenge({ transportMode = REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL, ttlMs } = {}) {
    const local = this.deviceRegistry.getLocalDevice();
    const nowMs = Date.now();
    const duration = Number.isFinite(Number(ttlMs)) ? Number(ttlMs) : this._expiryMs;
    const expiresAt = nowMs + duration;
    const code = `ARC-${randomToken(4)}-${randomToken(2)}`;
    const nonce = randomToken(8);

    // Compact JSON keeps QR payload ~150 bytes (QR Version 6–7, easy for mobile cameras)
    const compactPayload = {
      d: local.deviceId,
      nm: local.displayName.slice(0, 28),
      tp: local.deviceType,
      pl: local.platform,
      v: local.arcanisVersion,
      c: code,
      n: nonce,
      e: expiresAt,
      tr: transportMode,
    };

    // Real clickable HTTPS deep-link so phone camera/QR scanners open ARCANIS directly!
    const encoded = toBase64Url(JSON.stringify(compactPayload));
    const qrString = `${resolveAppBaseUrl()}${PAIR_HASH_MARKER}${encoded}`;

    this._activePairing = {
      pairingId: `PAIR-${nowMs}-${randomToken(4)}`,
      code,
      nonce,
      qrString,
      createdAt: new Date(nowMs).toISOString(),
      expiresAt,
      transportMode,
      localDeviceId: local.deviceId,
      consumed: false,
    };

    return { ...this._activePairing };
  }

  renderActiveQr(canvas) {
    if (!this._activePairing) {
      this.createPairingChallenge();
    }
    return renderQrToCanvas(canvas, this._activePairing.qrString);
  }

  getActivePairing(nowMs = Date.now()) {
    if (!this._activePairing) return null;
    const expired = this._activePairing.expiresAt < nowMs;
    return {
      ...this._activePairing,
      expired,
      remainingMs: Math.max(0, this._activePairing.expiresAt - nowMs),
    };
  }

  clearActivePairing() {
    this._activePairing = null;
  }

  /**
   * Validate a temporary pairing code submitted by a remote device against the active local challenge.
   * @param {string} submittedCode
   * @param {{ deviceId: string, displayName?: string, deviceType?: string, platform?: string, arcanisVersion?: string }} remoteMeta
   * @param {number} [nowMs]
   */
  validateIncomingCode(submittedCode, remoteMeta, nowMs = Date.now()) {
    const code = String(submittedCode || '').trim().toUpperCase();
    if (!CODE_RE.test(code)) {
      return { ok: false, error: 'Invalid pairing code format. Expected ARC-XXXX-XX.' };
    }
    if (!this._activePairing) {
      return { ok: false, error: 'No active local pairing code. Generate a pairing code first.' };
    }
    if (this._activePairing.consumed) {
      return { ok: false, error: 'Pairing code has already been used.' };
    }
    if (this._activePairing.expiresAt < nowMs) {
      return { ok: false, expired: true, error: 'Pairing code has expired.' };
    }
    if (this._activePairing.code !== code) {
      return { ok: false, error: 'Pairing code mismatch. Verify the code on both devices.' };
    }

    return this._queueConfirmation({
      method: 'pairing-code',
      deviceId: remoteMeta?.deviceId || `ARC-${randomToken(6)}`,
      displayName: remoteMeta?.displayName || 'Remote ARCANIS Device',
      deviceType: remoteMeta?.deviceType || 'Unknown',
      platform: remoteMeta?.platform || 'Unknown',
      arcanisVersion: remoteMeta?.arcanisVersion || 'Unknown',
      code,
      nonce: this._activePairing.nonce,
      expiresAt: this._activePairing.expiresAt,
      transportMode: this._activePairing.transportMode,
    });
  }

  /**
   * Process a scanned or pasted QR pairing payload and queue it for mutual user confirmation.
   * @param {string} qrString
   * @param {number} [nowMs]
   */
  submitQrPairing(qrString, nowMs = Date.now()) {
    const local = this.deviceRegistry.getLocalDevice();
    const parsed = parseQrPairingPayload(qrString, { localDeviceId: local.deviceId, nowMs });
    if (!parsed.valid) {
      return { ok: false, expired: Boolean(parsed.expired), error: parsed.error };
    }
    if (this._usedNonces.has(parsed.pairing.nonce)) {
      return { ok: false, error: 'This pairing QR credential has already been used (replay blocked).' };
    }

    return this._queueConfirmation({
      method: 'qr-code',
      ...parsed.pairing,
    });
  }

  /**
   * Scan QR code from an active camera video element and queue for confirmation.
   * @param {HTMLVideoElement | null} videoEl
   */
  async scanCameraQr(videoEl) {
    const scan = await scanQrFromVideo(videoEl);
    if (!scan.ok) {
      return { ok: false, supported: scan.supported, error: scan.error };
    }
    const queued = this.submitQrPairing(scan.value);
    return { ...queued, supported: true };
  }

  /**
   * Initiate Manual Pairing with validated connection details (always requires explicit confirmation).
   * @param {{
   *   deviceId: string,
   *   displayName?: string,
   *   deviceType?: string,
   *   platform?: string,
   *   transportMode?: string,
   *   connectionIdentifier?: string,
   *   pairingCode?: string,
   * }} input
   */
  initiateManualPairing(input) {
    if (!input || typeof input !== 'object') {
      return { ok: false, error: 'Manual pairing requires device details.' };
    }
    const local = this.deviceRegistry.getLocalDevice();
    const deviceId = String(input.deviceId || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9-_]{3,39}$/.test(deviceId)) {
      return { ok: false, error: 'Invalid Remote Device ID (use 4-40 alphanumeric characters, "-" or "_").' };
    }
    if (deviceId === local.deviceId) {
      return { ok: false, error: 'Cannot pair with your own local Device ID.' };
    }

    const code = input.pairingCode ? String(input.pairingCode).trim().toUpperCase() : `ARC-${randomToken(4)}-${randomToken(2)}`;
    if (input.pairingCode && !CODE_RE.test(code)) {
      return { ok: false, error: 'Invalid pairing code format (expected ARC-XXXX-XX).' };
    }

    return this._queueConfirmation({
      method: 'manual',
      deviceId,
      displayName: String(input.displayName || deviceId).replace(/[<>]/g, '').trim().slice(0, 48),
      deviceType: String(input.deviceType || 'Unknown').slice(0, 24),
      platform: String(input.platform || 'Unknown').slice(0, 32),
      arcanisVersion: String(input.arcanisVersion || 'Unknown').slice(0, 24),
      code,
      nonce: randomToken(8),
      expiresAt: Date.now() + this._expiryMs,
      transportMode: input.transportMode || REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL,
      connectionIdentifier: String(input.connectionIdentifier || '').replace(/[<>]/g, '').trim().slice(0, 120),
    });
  }

  /**
   * Explicitly confirm a pending pairing request (mutual user approval step).
   * @param {string} confirmationId
   * @param {number} [nowMs]
   */
  async confirmPairing(confirmationId, nowMs = Date.now()) {
    const req = this._pendingConfirmations.get(confirmationId);
    if (!req) {
      return { ok: false, error: 'Pending pairing request not found.' };
    }
    if (req.expiresAt < nowMs) {
      this._pendingConfirmations.delete(confirmationId);
      return { ok: false, expired: true, error: 'Pairing confirmation expired before approval.' };
    }

    this._pendingConfirmations.delete(confirmationId);
    this._usedNonces.add(req.nonce);
    if (this._activePairing && this._activePairing.nonce === req.nonce) {
      this._activePairing.consumed = true;
    }

    const device = await this.deviceRegistry.registerDevice({
      deviceId: req.deviceId,
      displayName: req.displayName,
      deviceType: req.deviceType,
      platform: req.platform,
      arcanisVersion: req.arcanisVersion,
      connectionStatus: DEVICE_STATES.DISCONNECTED,
      pairingStatus: PAIRING_STATUSES.PAIRED,
      transportMode: req.transportMode,
      connectionIdentifier: req.connectionIdentifier || '',
    });

    return { ok: true, device, method: req.method };
  }

  rejectPairing(confirmationId) {
    return this._pendingConfirmations.delete(confirmationId);
  }

  listPendingConfirmations(nowMs = Date.now()) {
    const list = [];
    for (const [id, req] of this._pendingConfirmations.entries()) {
      if (req.expiresAt < nowMs) {
        this._pendingConfirmations.delete(id);
        continue;
      }
      list.push({ ...req });
    }
    return list;
  }

  _queueConfirmation(data) {
    const confirmationId = `CNF-${Date.now()}-${randomToken(4)}`;
    const record = {
      confirmationId,
      method: data.method,
      deviceId: data.deviceId,
      displayName: data.displayName,
      deviceType: data.deviceType,
      platform: data.platform,
      arcanisVersion: data.arcanisVersion,
      code: data.code,
      nonce: data.nonce,
      expiresAt: data.expiresAt,
      transportMode: data.transportMode || REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL,
      connectionIdentifier: data.connectionIdentifier || '',
      createdAt: new Date().toISOString(),
    };
    this._pendingConfirmations.set(confirmationId, record);
    return { ok: true, confirmation: { ...record } };
  }
}
