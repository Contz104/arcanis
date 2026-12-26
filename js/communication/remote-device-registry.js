/**
 * ARCANIS — The Arcane Vision Engine
 * Remote Device Registry (Phase 04 — Milestone 02: Remote Communication)
 *
 * Manages local device identity and paired/registered remote ARCANIS devices
 * persisted in IndexedDB (`remote_devices`). Collects only minimal operational
 * fields and enforces per-device communication permissions & revocation.
 */

import {
  APP_CONFIG,
  DEFAULT_DEVICE_PERMISSIONS,
  DEVICE_STATES,
  PAIRING_STATUSES,
  REMOTE_TRANSPORT_MODES,
  STORAGE_KEYS,
  STORAGE_STORES,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'RemoteDeviceRegistry',
  milestone: 'Phase 04 — Milestone 02',
  implemented: true,
});

const VALID_STATES = new Set(Object.values(DEVICE_STATES));
const VALID_PAIRING = new Set(Object.values(PAIRING_STATUSES));
const VALID_TRANSPORTS = new Set(Object.values(REMOTE_TRANSPORT_MODES));
const SAFE_DEV_ID_RE = /^[A-Z0-9][A-Z0-9-_]{3,39}$/i;

function sanitize(val, maxLen = 64) {
  return String(val ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function generateShortId(prefix = 'DEV') {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 6; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  for (let i = 0; i < 6; i += 1) {
    out += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${out}`;
}

function detectMinimalLocalProfile() {
  if (typeof navigator === 'undefined') {
    return {
      deviceType: 'Desktop',
      platform: 'Node / Headless',
      browserInfo: 'Unavailable',
    };
  }
  const ua = String(navigator.userAgent || '');
  const isAndroid = /Android/i.test(ua);
  const isMobile = isAndroid || /iPhone|iPad|Mobile/i.test(ua);
  const platform = isAndroid
    ? 'Android'
    : /Windows/i.test(ua)
      ? 'Windows'
      : /Mac OS/i.test(ua)
        ? 'macOS'
        : /Linux/i.test(ua)
          ? 'Linux'
          : 'Unknown';
  const browserInfo = /Edg\//i.test(ua)
    ? 'Edge'
    : /Chrome\//i.test(ua)
      ? 'Chrome'
      : /Firefox\//i.test(ua)
        ? 'Firefox'
        : /Safari\//i.test(ua)
          ? 'Safari'
          : 'Browser';

  return {
    deviceType: isMobile ? 'Smartphone' : 'Desktop',
    platform,
    browserInfo,
  };
}

export function validatePermissions(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    canSendMessages:
      typeof src.canSendMessages === 'boolean'
        ? src.canSendMessages
        : DEFAULT_DEVICE_PERMISSIONS.canSendMessages,
    canReceiveMessages:
      typeof src.canReceiveMessages === 'boolean'
        ? src.canReceiveMessages
        : DEFAULT_DEVICE_PERMISSIONS.canReceiveMessages,
    canShareInfo:
      typeof src.canShareInfo === 'boolean'
        ? src.canShareInfo
        : DEFAULT_DEVICE_PERMISSIONS.canShareInfo,
    canReceiveNotifications:
      typeof src.canReceiveNotifications === 'boolean'
        ? src.canReceiveNotifications
        : DEFAULT_DEVICE_PERMISSIONS.canReceiveNotifications,
    canRequestSync:
      typeof src.canRequestSync === 'boolean'
        ? src.canRequestSync
        : DEFAULT_DEVICE_PERMISSIONS.canRequestSync,
  };
}

export class RemoteDeviceRegistry {
  /**
   * @param {{ storageService?: import('../services/storage-service.js').StorageService | null }} [deps]
   */
  constructor({ storageService = null } = {}) {
    this.storageService = storageService;
    this._localDevice = null;
    /** @type {Map<string, object>} */
    this._devices = new Map();
  }

  async init() {
    this._initLocalIdentity();
    await this.loadPersistedDevices();
  }

  getLocalDevice() {
    if (!this._localDevice) this._initLocalIdentity();
    return { ...this._localDevice };
  }

  setLocalDisplayName(name) {
    const clean = sanitize(name, 40);
    if (!clean) return this.getLocalDevice();
    this._localDevice.displayName = clean;
    this._saveLocalIdentity();
    return this.getLocalDevice();
  }

  async registerDevice(spec) {
    if (!spec || typeof spec !== 'object') {
      throw new Error('Device registration requires a valid device specification.');
    }
    const id = sanitize(spec.deviceId || spec.id, 40).toUpperCase();
    if (!SAFE_DEV_ID_RE.test(id)) {
      throw new Error(`Invalid Device ID "${spec.deviceId || spec.id}".`);
    }
    if (this._localDevice && id === this._localDevice.deviceId) {
      throw new Error('Cannot register this local device as a remote peer.');
    }

    const existing = this._devices.get(id);
    const nowIso = new Date().toISOString();
    const record = {
      id,
      deviceId: id,
      displayName: sanitize(spec.displayName || existing?.displayName || id, 48),
      deviceType: sanitize(spec.deviceType || existing?.deviceType || 'Unknown', 24),
      platform: sanitize(spec.platform || existing?.platform || 'Unknown', 32),
      browserInfo: sanitize(spec.browserInfo || existing?.browserInfo || 'Unavailable', 32),
      arcanisVersion: sanitize(spec.arcanisVersion || existing?.arcanisVersion || 'Unknown', 24),
      connectionStatus: VALID_STATES.has(spec.connectionStatus)
        ? spec.connectionStatus
        : existing?.connectionStatus || DEVICE_STATES.DISCONNECTED,
      pairingStatus: VALID_PAIRING.has(spec.pairingStatus)
        ? spec.pairingStatus
        : existing?.pairingStatus || PAIRING_STATUSES.UNPAIRED,
      transportMode: VALID_TRANSPORTS.has(spec.transportMode)
        ? spec.transportMode
        : existing?.transportMode || REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL,
      connectionIdentifier: sanitize(spec.connectionIdentifier ?? existing?.connectionIdentifier ?? '', 120),
      permissions: validatePermissions(spec.permissions || existing?.permissions),
      registeredAt: existing?.registeredAt || nowIso,
      lastConnectedAt: spec.lastConnectedAt ?? existing?.lastConnectedAt ?? null,
      lastActiveAt: spec.lastActiveAt ?? existing?.lastActiveAt ?? nowIso,
      lastError: spec.lastError ?? existing?.lastError ?? null,
    };

    this._devices.set(id, record);
    await this._persistDevice(record);
    return this._clone(record);
  }

  async setConnectionStatus(deviceId, status, error = null) {
    const id = sanitize(deviceId, 40).toUpperCase();
    const rec = this._devices.get(id);
    if (!rec) return null;
    if (!VALID_STATES.has(status)) {
      throw new Error(`Invalid device connection state "${status}".`);
    }
    const nowIso = new Date().toISOString();
    rec.connectionStatus = status;
    rec.lastError = error ? sanitize(error, 160) : null;
    if (status === DEVICE_STATES.CONNECTED) {
      rec.lastConnectedAt = nowIso;
      rec.lastActiveAt = nowIso;
    }
    await this._persistDevice(rec);
    return this._clone(rec);
  }

  async setPairingStatus(deviceId, pairingStatus) {
    const id = sanitize(deviceId, 40).toUpperCase();
    const rec = this._devices.get(id);
    if (!rec) return null;
    if (!VALID_PAIRING.has(pairingStatus)) {
      throw new Error(`Invalid pairing status "${pairingStatus}".`);
    }
    rec.pairingStatus = pairingStatus;
    if (pairingStatus === PAIRING_STATUSES.REVOKED) {
      rec.connectionStatus = DEVICE_STATES.DISCONNECTED;
    }
    await this._persistDevice(rec);
    return this._clone(rec);
  }

  async setPermissions(deviceId, patch) {
    const id = sanitize(deviceId, 40).toUpperCase();
    const rec = this._devices.get(id);
    if (!rec) return null;
    rec.permissions = validatePermissions({ ...rec.permissions, ...(patch || {}) });
    await this._persistDevice(rec);
    return this._clone(rec);
  }

  async touchActivity(deviceId) {
    const id = sanitize(deviceId, 40).toUpperCase();
    const rec = this._devices.get(id);
    if (!rec) return;
    rec.lastActiveAt = new Date().toISOString();
    await this._persistDevice(rec);
  }

  async revokeDevice(deviceId) {
    return this.setPairingStatus(deviceId, PAIRING_STATUSES.REVOKED);
  }

  async removeDevice(deviceId) {
    const id = sanitize(deviceId, 40).toUpperCase();
    const existing = this._devices.get(id);
    if (!existing) return false;
    this._devices.delete(id);
    if (this.storageService) {
      try {
        await this.storageService.deleteRecord(STORAGE_STORES.REMOTE_DEVICES, id);
      } catch {
        // Non-fatal
      }
    }
    return true;
  }

  getDevice(deviceId) {
    const rec = this._devices.get(sanitize(deviceId, 40).toUpperCase());
    return rec ? this._clone(rec) : null;
  }

  listDevices() {
    return Array.from(this._devices.values()).map((r) => this._clone(r));
  }

  getStats() {
    let connected = 0;
    let disconnected = 0;
    for (const d of this._devices.values()) {
      if (d.connectionStatus === DEVICE_STATES.CONNECTED) connected += 1;
      else disconnected += 1;
    }
    return {
      registeredDevices: this._devices.size,
      connectedDevices: connected,
      disconnectedDevices: disconnected,
    };
  }

  async loadPersistedDevices() {
    if (!this.storageService) return;
    try {
      const records = await this.storageService.getAllRecords(STORAGE_STORES.REMOTE_DEVICES);
      if (Array.isArray(records)) {
        for (const rec of records) {
          if (!rec || !rec.deviceId) continue;
          // On app restart, previous live sockets/DataChannels are no longer connected
          this._devices.set(rec.deviceId, {
            ...rec,
            connectionStatus: DEVICE_STATES.DISCONNECTED,
            permissions: validatePermissions(rec.permissions),
          });
        }
      }
    } catch {
      // Non-fatal
    }
  }

  _initLocalIdentity() {
    const profile = detectMinimalLocalProfile();
    let stored = null;
    if (this.storageService) {
      try {
        stored = this.storageService.getLocal(STORAGE_KEYS.DEVICE_IDENTITY, null);
      } catch {
        stored = null;
      }
    }
    const deviceId =
      stored && typeof stored.deviceId === 'string' && SAFE_DEV_ID_RE.test(stored.deviceId)
        ? stored.deviceId.toUpperCase()
        : generateShortId('ARC');

    this._localDevice = {
      deviceId,
      displayName: sanitize(stored?.displayName || `ARCANIS ${profile.deviceType}`, 40),
      deviceType: profile.deviceType,
      platform: profile.platform,
      browserInfo: profile.browserInfo,
      arcanisVersion: APP_CONFIG.VERSION,
    };
    this._saveLocalIdentity();
  }

  _saveLocalIdentity() {
    if (!this.storageService || !this._localDevice) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.DEVICE_IDENTITY, {
        deviceId: this._localDevice.deviceId,
        displayName: this._localDevice.displayName,
      });
    } catch {
      // Non-fatal
    }
  }

  async _persistDevice(record) {
    if (!this.storageService) return;
    try {
      await this.storageService.putRecord(STORAGE_STORES.REMOTE_DEVICES, this._clone(record));
    } catch {
      // Non-fatal
    }
  }

  _clone(rec) {
    return {
      ...rec,
      permissions: { ...rec.permissions },
    };
  }
}
