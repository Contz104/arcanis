/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Information Sharing Manager (Phase 04 — Milestone 03)
 *
 * Integrates with Milestone 01 (AgentCommunicationProtocol) and Milestone 02
 * (RemoteCommunicationManager) to provide:
 *   - Standardized Information Packages (from genuine in-app sources, notes, or files)
 *   - Device-to-Device Sharing with Transfer Progress, Cancel, Retry & Ack verification
 *   - Clickable HTTPS Deep-Link QR Code Sharing (#share=...) with expiry & size/sensitivity guards
 *   - Schema-Validated JSON Export & Import with mandatory Preview & User Confirmation
 *   - Copy & Native Web Share API with graceful fallback
 *   - Safe File Sharing (JSON, TXT, CSV, PDF, PNG, JPG; max 5 MB; zero execution/auto-upload)
 *   - Information Synchronization Engine with Conflict Detection & Resolution
 *   - Granular Sharing Permissions & IndexedDB Metadata-Only Sharing History
 */

import {
  AGENT_STATES,
  DEFAULT_SHARING_CONFIG,
  DEFAULT_SHARING_PERMISSIONS,
  MESSAGE_PRIORITIES,
  MESSAGE_TYPES,
  PACKAGE_STATUSES,
  PACKAGE_TYPES,
  PAIRING_STATUSES,
  SHARING_METHODS,
  STORAGE_KEYS,
  STORAGE_STORES,
  SYSTEM_EVENTS,
} from '../utils/constants.js';
import { renderQrToCanvas, scanQrFromVideo } from './qr-codec.js';
import {
  buildSourceDataFromApp,
  createInformationPackage,
  validateInformationPackage,
  validateShareFile,
} from './info-package.js';
import { SharingHistoryManager } from './sharing-history.js';
import { InformationSyncEngine } from './info-sync-engine.js';

export const MODULE_META = Object.freeze({
  name: 'InformationSharingManager',
  milestone: 'Phase 04 — Milestone 03',
  implemented: true,
});

const SHARE_PREFIX = 'ARCANIS-SHARE:v1:';
const SHARE_HASH_MARKER = '#share=';
const DEFAULT_PUBLIC_BASE_URL = 'https://contz104.github.io/arcanis/';

function resolveAppBaseUrl() {
  if (typeof window !== 'undefined' && window.location && /^https?:$/i.test(window.location.protocol)) {
    return `${window.location.origin}${window.location.pathname}`;
  }
  return DEFAULT_PUBLIC_BASE_URL;
}

function toBase64Url(str) {
  if (typeof Buffer !== 'undefined') return Buffer.from(str, 'utf8').toString('base64url');
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromBase64Url(b64) {
  if (typeof Buffer !== 'undefined') return Buffer.from(b64, 'base64url').toString('utf8');
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

/**
 * Parse and validate an ARCANIS QR Share payload (supports clickable #share= HTTPS URLs
 * and legacy ARCANIS-SHARE:v1: strings).
 * @param {string} rawString
 * @param {{ nowMs?: number }} [options]
 */
export function parseQrSharePayload(rawString, { nowMs = Date.now() } = {}) {
  const str = String(rawString || '').trim();
  let encoded = null;
  if (str.startsWith(SHARE_PREFIX)) {
    encoded = str.slice(SHARE_PREFIX.length);
  } else if (str.includes(SHARE_HASH_MARKER)) {
    encoded = str.slice(str.indexOf(SHARE_HASH_MARKER) + SHARE_HASH_MARKER.length).split('&')[0];
  } else if (str.startsWith('share=')) {
    encoded = str.slice(6).split('&')[0];
  }

  if (!encoded) {
    return { valid: false, error: 'Unrecognized QR Share format (expected ARCANIS #share= URL).' };
  }

  let data;
  try {
    data = JSON.parse(fromBase64Url(encoded));
  } catch {
    return { valid: false, error: 'Corrupted or unreadable QR share payload.' };
  }

  if (!data || typeof data !== 'object' || !data.id || !data.nm || !data.tp || !data.e) {
    return { valid: false, error: 'Incomplete QR share metadata.' };
  }
  if (Number(data.e) < nowMs) {
    return { valid: false, expired: true, error: 'QR share link has expired.' };
  }

  try {
    const pkg = createInformationPackage({
      packageId: data.id,
      packageName: data.nm,
      packageType: data.tp,
      senderId: data.s || 'qr-sender',
      content: data.c ?? '',
      contentMetadata: { source: 'QR Code Share', summary: data.nm },
      status: PACKAGE_STATUSES.PENDING_IMPORT,
    });
    return { valid: true, package: pkg, expiresAt: Number(data.e) };
  } catch (err) {
    return { valid: false, error: err?.message || 'Invalid QR share package content.' };
  }
}

export class InformationSharingManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   *   communicationProtocol?: import('./communication-protocol.js').AgentCommunicationProtocol | null,
   *   remoteManager?: import('./remote-comm-manager.js').RemoteCommunicationManager | null,
   * }} deps
   */
  constructor({
    stateManager,
    eventManager,
    storageService = null,
    communicationProtocol = null,
    remoteManager = null,
  }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.communicationProtocol = communicationProtocol;
    this.remoteManager = remoteManager;

    this.historyManager = new SharingHistoryManager({ storageService });
    this._permissions = {
      ...DEFAULT_SHARING_PERMISSIONS,
      allowedTypes: [...DEFAULT_SHARING_PERMISSIONS.allowedTypes],
    };
    this._config = { ...DEFAULT_SHARING_CONFIG };
    /** @type {Map<string, object>} */
    this._packages = new Map();
    /** @type {Map<string, object>} */
    this._transfers = new Map();
    this._pendingImport = null;
    this._activeQrShare = null;
    this._sentCount = 0;
    this._receivedCount = 0;
    this._failedCount = 0;
    this._lastError = null;
    this._unsubs = [];

    this.syncEngine = new InformationSyncEngine({
      remoteManager,
      eventManager,
      getLocalPackages: () => this.listPackages(),
      upsertLocalPackage: (pkg) => this._upsertPackage(pkg),
      getPermissions: () => this.getPermissions(),
      onStateChange: () => this._syncState(),
    });

    this._initialized = false;
  }

  async init() {
    if (this._initialized) return;
    this._initialized = true;

    this._loadConfig();
    await this._loadPersistedPackages();
    await this.historyManager.load();
    this._attachListeners();

    if (this.communicationProtocol && !this.communicationProtocol.registry.hasAgent('info-sharing')) {
      this.communicationProtocol.registerAgent(
        {
          id: 'info-sharing',
          name: 'Information Sharing Agent',
          type: 'sharing',
          description: 'Manages validated Information Packages, QR/JSON/File sharing, and device sync.',
          status: AGENT_STATES.ONLINE,
          statusNote: 'Sharing engine ready',
          capabilities: ['info-packages', 'file-sharing', 'qr-sharing', 'data-sync'],
          permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
        },
        (msg, { ack }) => {
          ack('Information Sharing Agent acknowledged');
          return { packageCount: this._packages.size, syncStatus: this.syncEngine.getState().status };
        }
      );
    }

    this._syncState();
  }

  // ---- Package Creation & Management ----

  async createFromAppSource(packageType, { customName = '', isSensitive = false } = {}) {
    const extracted = buildSourceDataFromApp(this.stateManager.getState(), packageType);
    if (!extracted.ok) {
      this._lastError = extracted.error;
      this._syncState();
      return { ok: false, error: extracted.error };
    }

    const senderId = this.remoteManager?.deviceRegistry?.getLocalDevice?.().deviceId || 'local-device';
    const pkg = createInformationPackage({
      packageName: customName || extracted.name,
      packageType,
      senderId,
      content: extracted.content,
      contentMetadata: { source: extracted.source, summary: extracted.summary },
      sharingPermissions: { mode: this._permissions.persistenceMode },
      isSensitive,
    });

    await this._upsertPackage(pkg);
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_CREATED, {
      packageId: pkg.packageId,
      packageType: pkg.packageType,
    });
    return { ok: true, package: pkg };
  }

  async createTextOrNotePackage({ packageName, packageType = PACKAGE_TYPES.NOTE, text, isSensitive = false }) {
    const cleanText = String(text ?? '').trim();
    if (!cleanText) {
      return { ok: false, error: 'Enter text or note content before creating a package.' };
    }
    const senderId = this.remoteManager?.deviceRegistry?.getLocalDevice?.().deviceId || 'local-device';
    try {
      const pkg = createInformationPackage({
        packageName: packageName || `ARCANIS ${packageType === PACKAGE_TYPES.TEXT ? 'Text' : 'Note'}`,
        packageType,
        senderId,
        content: { text: cleanText },
        contentMetadata: { source: 'User Note', summary: cleanText.slice(0, 120), mimeType: 'text/plain' },
        sharingPermissions: { mode: this._permissions.persistenceMode },
        isSensitive,
      });
      await this._upsertPackage(pkg);
      this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_CREATED, {
        packageId: pkg.packageId,
        packageType: pkg.packageType,
      });
      return { ok: true, package: pkg };
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to create text/note package.' };
    }
  }

  async createFilePackage({ name, size, mimeType = '', textPreview = null, dataUrl = null, isSensitive = false }) {
    const fileCheck = validateShareFile({ name, size, type: mimeType }, this._config.maxFileSizeBytes);
    if (!fileCheck.valid) {
      this._lastError = fileCheck.error;
      this._syncState();
      return { ok: false, error: fileCheck.error };
    }

    const senderId = this.remoteManager?.deviceRegistry?.getLocalDevice?.().deviceId || 'local-device';
    try {
      const pkg = createInformationPackage({
        packageName: fileCheck.name,
        packageType: PACKAGE_TYPES.USER_FILE,
        senderId,
        content: {
          fileName: fileCheck.name,
          fileExt: fileCheck.ext,
          fileSize: fileCheck.size,
          mimeType: fileCheck.mimeType || `application/${fileCheck.ext}`,
          textPreview: textPreview ? String(textPreview).slice(0, 6000) : null,
          dataUrl: dataUrl ? String(dataUrl) : null,
        },
        contentMetadata: {
          source: 'User File',
          summary: `${fileCheck.name} (${fileCheck.ext.toUpperCase()} · ${fileCheck.size} bytes)`,
          mimeType: fileCheck.mimeType || 'application/octet-stream',
          fileName: fileCheck.name,
          fileExt: fileCheck.ext,
        },
        sharingPermissions: { mode: this._permissions.persistenceMode },
        isSensitive,
      });

      await this._upsertPackage(pkg);
      await this.historyManager.record({
        packageId: pkg.packageId,
        packageName: pkg.packageName,
        senderId,
        receiverId: 'local-vault',
        sharingMethod: SHARING_METHODS.FILE_TRANSFER,
        transferStatus: PACKAGE_STATUSES.READY,
        dataSize: fileCheck.size,
      });
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_CREATED, {
        packageId: pkg.packageId,
        packageType: PACKAGE_TYPES.USER_FILE,
      });
      return { ok: true, package: pkg };
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to package selected file.' };
    }
  }

  getPackage(packageId) {
    const p = this._packages.get(packageId);
    return p ? { ...p } : null;
  }

  listPackages() {
    return Array.from(this._packages.values())
      .map((p) => ({ ...p }))
      .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
  }

  async deletePackage(packageId) {
    if (!this._packages.has(packageId)) return false;
    this._packages.delete(packageId);
    if (this.storageService) {
      try {
        await this.storageService.deleteRecord(STORAGE_STORES.SHARED_PACKAGES, packageId);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_DELETED, { packageId });
    return true;
  }

  // ---- Method A: Device-to-Device Sharing (with Progress, Cancel, Interrupt, Retry) ----

  async sendPackageToDevice(packageId, targetDeviceId, { confirmedSensitive = false } = {}) {
    if (!this._permissions.allowDeviceSharing) {
      return { ok: false, error: 'Device-to-device sharing is disabled in Sharing Permissions.' };
    }

    const pkg = this.getPackage(packageId);
    if (!pkg) return { ok: false, error: `Package "${packageId}" not found.` };
    if (!this._permissions.allowedTypes.includes(pkg.packageType)) {
      return { ok: false, error: `Package type "${pkg.packageType}" is disabled in Sharing Permissions.` };
    }
    if (pkg.isSensitive && this._permissions.requireSensitiveConfirm && !confirmedSensitive) {
      return {
        ok: false,
        requiresConfirmation: true,
        error: 'Explicit confirmation required before sharing sensitive package.',
      };
    }
    if (pkg.dataSize > this._config.maxRemotePackageBytes) {
      return {
        ok: false,
        error: `Package (${pkg.dataSize} bytes) exceeds remote channel limit (${this._config.maxRemotePackageBytes} bytes). Use JSON/File Export instead.`,
      };
    }

    const devId = String(targetDeviceId || '').trim().toUpperCase();
    const device = this.remoteManager?.deviceRegistry?.getDevice(devId);
    if (!device || device.pairingStatus !== PAIRING_STATUSES.PAIRED) {
      return { ok: false, error: 'Target device must be Paired before sharing packages.' };
    }
    if (!device.permissions.canShareInfo) {
      return {
        ok: false,
        error: `Device "${device.displayName}" does not have "Can Share Selected Info" enabled.`,
      };
    }

    const transferId = `XFER-${Date.now()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const transfer = {
      transferId,
      packageId: pkg.packageId,
      packageName: pkg.packageName,
      targetDeviceId: devId,
      status: PACKAGE_STATUSES.SENDING,
      progressPct: 15,
      startedAt: new Date().toISOString(),
      error: null,
      cancelled: false,
    };
    this._transfers.set(transferId, transfer);
    this._emitProgress(transfer);

    // Check cancellation before transmit
    if (transfer.cancelled) {
      return { ok: false, status: PACKAGE_STATUSES.CANCELLED, transferId };
    }

    transfer.progressPct = 55;
    this._emitProgress(transfer);

    const tx = await this.remoteManager.sendRemoteMessage({
      receiverDeviceId: devId,
      senderAgentId: 'info-sharing',
      messageType: MESSAGE_TYPES.DATA_RESPONSE,
      priority: MESSAGE_PRIORITIES.NORMAL,
      payload: {
        kind: 'ARCANIS_SHARE_PACKAGE',
        transferId,
        package: pkg,
      },
      allowQueueIfOffline: false,
    });

    if (transfer.cancelled) {
      return { ok: false, status: PACKAGE_STATUSES.CANCELLED, transferId };
    }

    if (!tx.ok) {
      transfer.status = PACKAGE_STATUSES.FAILED;
      transfer.progressPct = 0;
      transfer.error = tx.error || 'Device unreachable or transfer interrupted.';
      this._failedCount += 1;
      await this.historyManager.record({
        packageId: pkg.packageId,
        packageName: pkg.packageName,
        senderId: pkg.senderId,
        receiverId: devId,
        sharingMethod: SHARING_METHODS.DEVICE_TO_DEVICE,
        transferStatus: PACKAGE_STATUSES.FAILED,
        dataSize: pkg.dataSize,
        error: transfer.error,
      });
      this._syncState();
      this.eventManager.emit(SYSTEM_EVENTS.SHARE_TRANSFER_FAILED, { transferId, error: transfer.error });
      return { ok: false, transferId, error: transfer.error };
    }

    // Wait for verified acknowledgement if connected (never mark Completed before confirmed delivery)
    transfer.messageId = tx.envelope?.messageId || null;
    const isAcked = tx.envelope?.deliveryStatus === 'ACKNOWLEDGED';
    transfer.progressPct = isAcked ? 100 : 85;
    transfer.status = isAcked ? PACKAGE_STATUSES.SENT : PACKAGE_STATUSES.SENDING;
    if (isAcked) {
      this._sentCount += 1;
      pkg.status = PACKAGE_STATUSES.SENT;
      await this._upsertPackage(pkg);
      await this.historyManager.record({
        packageId: pkg.packageId,
        packageName: pkg.packageName,
        senderId: pkg.senderId,
        receiverId: devId,
        sharingMethod: SHARING_METHODS.DEVICE_TO_DEVICE,
        transferStatus: PACKAGE_STATUSES.SENT,
        dataSize: pkg.dataSize,
      });
      this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_SENT, {
        transferId,
        packageId: pkg.packageId,
        targetDeviceId: devId,
      });
    }
    this._emitProgress(transfer);
    return { ok: true, transferId, status: transfer.status, progressPct: transfer.progressPct };
  }

  cancelTransfer(transferId) {
    const t = this._transfers.get(transferId);
    if (!t || t.status === PACKAGE_STATUSES.SENT) return false;
    t.cancelled = true;
    t.status = PACKAGE_STATUSES.CANCELLED;
    t.progressPct = 0;
    t.error = 'Transfer cancelled by user.';
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_TRANSFER_CANCELLED, { transferId });
    return true;
  }

  interruptTransfer(transferId, reason = 'Connection interrupted during transfer') {
    const t = this._transfers.get(transferId);
    if (!t || t.status === PACKAGE_STATUSES.SENT) return false;
    t.status = PACKAGE_STATUSES.FAILED;
    t.error = reason;
    this._failedCount += 1;
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_TRANSFER_FAILED, { transferId, error: reason });
    return true;
  }

  async retryTransfer(transferId) {
    const t = this._transfers.get(transferId);
    if (!t) return { ok: false, error: 'Transfer record not found.' };
    this._transfers.delete(transferId);
    return this.sendPackageToDevice(t.packageId, t.targetDeviceId, { confirmedSensitive: true });
  }

  // ---- Method B: Clickable HTTPS Deep-Link QR Code Sharing ----

  generateQrForPackage(packageId, canvas = null) {
    if (!this._permissions.allowQrSharing) {
      return { ok: false, error: 'QR Code sharing is disabled in Sharing Permissions.' };
    }
    const pkg = this.getPackage(packageId);
    if (!pkg) return { ok: false, error: 'Package not found.' };
    if (pkg.isSensitive) {
      return { ok: false, error: 'Security Policy: Sensitive packages cannot be embedded in QR codes.' };
    }

    const expiresAt = Date.now() + this._config.qrExpiryMs;
    const compact = {
      id: pkg.packageId,
      nm: pkg.packageName.slice(0, 32),
      tp: pkg.packageType,
      s: pkg.senderId,
      e: expiresAt,
      c: pkg.content,
    };

    const urlStr = `${resolveAppBaseUrl()}${SHARE_HASH_MARKER}${toBase64Url(JSON.stringify(compact))}`;
    if (urlStr.length > 365) {
      return {
        ok: false,
        error: `Package is too large for QR Code (${urlStr.length} chars; max 365). Use JSON Export or Device-to-Device sharing instead.`,
      };
    }

    let rendered = null;
    try {
      rendered = renderQrToCanvas(canvas, urlStr);
    } catch (err) {
      return { ok: false, error: err?.message || 'Unable to encode QR code.' };
    }

    this._activeQrShare = {
      packageId: pkg.packageId,
      packageName: pkg.packageName,
      qrUrl: urlStr,
      expiresAt,
      version: rendered.version,
      size: rendered.size,
    };

    void this.historyManager.record({
      packageId: pkg.packageId,
      packageName: pkg.packageName,
      senderId: pkg.senderId,
      receiverId: 'qr-link',
      sharingMethod: SHARING_METHODS.QR_CODE,
      transferStatus: 'GENERATED',
      dataSize: urlStr.length,
    });

    this._syncState();
    return { ok: true, qrShare: { ...this._activeQrShare }, rendered };
  }

  stageQrImport(rawString, nowMs = Date.now()) {
    if (!this._permissions.allowImports) {
      return { ok: false, error: 'Package imports are disabled in Sharing Permissions.' };
    }
    const parsed = parseQrSharePayload(rawString, { nowMs });
    if (!parsed.valid) {
      return { ok: false, expired: Boolean(parsed.expired), error: parsed.error };
    }
    return this._stageImportCandidate(parsed.package, SHARING_METHODS.QR_CODE);
  }

  async scanQrImport(videoEl) {
    const scan = await scanQrFromVideo(videoEl);
    if (!scan.ok) return { ok: false, supported: scan.supported, error: scan.error };
    const staged = this.stageQrImport(scan.value);
    return { ...staged, supported: true };
  }

  // ---- Method C: JSON Export & Import (with Preview & Confirmation) ----

  exportPackageJson(packageId) {
    const pkg = this.getPackage(packageId);
    if (!pkg) return { ok: false, error: 'Package not found.' };
    const json = JSON.stringify(pkg, null, 2);
    void this.historyManager.record({
      packageId: pkg.packageId,
      packageName: pkg.packageName,
      senderId: pkg.senderId,
      receiverId: 'local-export',
      sharingMethod: SHARING_METHODS.EXPORT_IMPORT,
      transferStatus: 'EXPORTED',
      dataSize: json.length,
    });
    this._syncState();
    return {
      ok: true,
      fileName: `${pkg.packageId.toLowerCase()}.arcanis.json`,
      json,
    };
  }

  stageJsonImport(jsonText) {
    if (!this._permissions.allowImports) {
      return { ok: false, error: 'Package imports are disabled in Sharing Permissions.' };
    }
    let parsed;
    try {
      parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
    } catch {
      return { ok: false, error: 'Invalid JSON syntax in imported package.' };
    }
    const check = validateInformationPackage(parsed, { maxBytes: this._config.maxFileSizeBytes });
    if (!check.valid) {
      return { ok: false, error: check.error };
    }
    return this._stageImportCandidate(check.package, SHARING_METHODS.EXPORT_IMPORT);
  }

  async confirmPendingImport() {
    if (!this._pendingImport) {
      return { ok: false, error: 'No pending package awaiting import confirmation.' };
    }
    const { package: pkg, method } = this._pendingImport;
    if (this._isDuplicatePackage(pkg)) {
      this._pendingImport = null;
      this._syncState();
      return { ok: false, duplicate: true, error: `Duplicate package "${pkg.packageId}" already exists locally.` };
    }

    const imported = { ...pkg, status: PACKAGE_STATUSES.IMPORTED };
    await this._upsertPackage(imported);
    this._receivedCount += 1;
    this._pendingImport = null;

    await this.historyManager.record({
      packageId: imported.packageId,
      packageName: imported.packageName,
      senderId: imported.senderId,
      receiverId: 'local-device',
      sharingMethod: method,
      transferStatus: PACKAGE_STATUSES.IMPORTED,
      dataSize: imported.dataSize,
    });

    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_IMPORTED, {
      packageId: imported.packageId,
      packageType: imported.packageType,
      method,
    });
    return { ok: true, package: imported };
  }

  rejectPendingImport() {
    if (!this._pendingImport) return false;
    this._pendingImport = null;
    this._syncState();
    return true;
  }

  // ---- Method D: Copy & Native Web Share ----

  async copyOrNativeShare(packageId, { preferNative = false } = {}) {
    const pkg = this.getPackage(packageId);
    if (!pkg) return { ok: false, error: 'Package not found.' };
    const text = `[ARCANIS · ${pkg.packageName}]\nType: ${pkg.packageType}\nSummary: ${pkg.contentMetadata?.summary || ''}\n${JSON.stringify(pkg.content, null, 2)}`;

    if (preferNative && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: pkg.packageName, text });
        await this.historyManager.record({
          packageId: pkg.packageId,
          packageName: pkg.packageName,
          senderId: pkg.senderId,
          receiverId: 'native-share',
          sharingMethod: SHARING_METHODS.COPY_SHARE,
          transferStatus: 'SHARED',
          dataSize: text.length,
        });
        this._syncState();
        return { ok: true, method: 'native-share' };
      } catch (err) {
        if (err?.name === 'AbortError') return { ok: false, error: 'Native share cancelled.' };
      }
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        await this.historyManager.record({
          packageId: pkg.packageId,
          packageName: pkg.packageName,
          senderId: pkg.senderId,
          receiverId: 'clipboard',
          sharingMethod: SHARING_METHODS.COPY_SHARE,
          transferStatus: 'COPIED',
          dataSize: text.length,
        });
        this._syncState();
        return { ok: true, method: 'clipboard' };
      } catch {
        // Fall through to text fallback
      }
    }

    return { ok: true, method: 'text-fallback', text };
  }

  // ---- Permissions & History ----

  getPermissions() {
    return { ...this._permissions, allowedTypes: [...this._permissions.allowedTypes] };
  }

  updatePermissions(patch = {}) {
    this._permissions = {
      ...this._permissions,
      ...patch,
      allowedTypes: Array.isArray(patch.allowedTypes)
        ? [...patch.allowedTypes]
        : [...this._permissions.allowedTypes],
    };
    this._persistConfig();
    this._syncState();
    return this.getPermissions();
  }

  updateHistoryRetention(limit) {
    const next = this.historyManager.setRetentionLimit(limit);
    this._config.historyRetention = next;
    this._persistConfig();
    this._syncState();
    return next;
  }

  async clearHistory() {
    await this.historyManager.clear();
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_HISTORY_CLEARED, { timestamp: new Date().toISOString() });
    return true;
  }

  destroy() {
    for (const unsub of this._unsubs) {
      if (typeof unsub === 'function') unsub();
    }
    this._unsubs = [];
    this._initialized = false;
  }

  // ---- Internal Handlers ----

  _stageImportCandidate(pkg, method) {
    if (this._isDuplicatePackage(pkg)) {
      return {
        ok: false,
        duplicate: true,
        error: `Duplicate package "${pkg.packageId}" (${pkg.packageName}) already imported.`,
      };
    }
    this._pendingImport = {
      package: pkg,
      method,
      stagedAt: new Date().toISOString(),
    };
    this._syncState();
    return { ok: true, preview: { ...this._pendingImport } };
  }

  _isDuplicatePackage(pkg) {
    const existing = this._packages.get(pkg.packageId);
    if (existing && existing.checksum === pkg.checksum) return true;
    for (const item of this._packages.values()) {
      if (item.packageId === pkg.packageId && item.checksum === pkg.checksum) return true;
    }
    return false;
  }

  _attachListeners() {
    // Handle incoming remote sharing packages & sync packets from Milestone 02
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.REMOTE_MESSAGE_RECEIVED, (msg) => {
        const p = msg?.payload;
        if (!p || typeof p !== 'object') return;

        if (p.kind === 'ARCANIS_SHARE_PACKAGE' && p.package) {
          const check = validateInformationPackage(p.package, { maxBytes: this._config.maxFileSizeBytes });
          if (!check.valid) {
            this._lastError = check.error;
            this._syncState();
            return;
          }
          const staged = this._stageImportCandidate(check.package, SHARING_METHODS.DEVICE_TO_DEVICE);
          if (staged.ok) {
            this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_RECEIVED, {
              packageId: check.package.packageId,
              fromDeviceId: msg.senderDeviceId,
            });
          }
        } else if (p.kind === 'ARCANIS_SYNC_ITEM' && p.package) {
          void this.syncEngine.handleIncomingSyncPackage(msg.senderDeviceId, p.package);
        }
      })
    );

    // Mark outgoing device-to-device transfer 100% SENT only upon real REMOTE_ACK
    this._unsubs.push(
      this.eventManager.on(SYSTEM_EVENTS.REMOTE_MESSAGE_ACK, ({ messageId }) => {
        if (!messageId) return;
        for (const t of this._transfers.values()) {
          if (t.messageId === messageId && t.status === PACKAGE_STATUSES.SENDING) {
            t.status = PACKAGE_STATUSES.SENT;
            t.progressPct = 100;
            this._sentCount += 1;
            const pkg = this._packages.get(t.packageId);
            if (pkg) {
              pkg.status = PACKAGE_STATUSES.SENT;
              void this._upsertPackage(pkg);
            }
            void this.historyManager.record({
              packageId: t.packageId,
              packageName: t.packageName,
              senderId: 'local-device',
              receiverId: t.targetDeviceId,
              sharingMethod: SHARING_METHODS.DEVICE_TO_DEVICE,
              transferStatus: PACKAGE_STATUSES.SENT,
              dataSize: pkg?.dataSize || 0,
            });
            this._emitProgress(t);
            this.eventManager.emit(SYSTEM_EVENTS.SHARE_PACKAGE_SENT, {
              transferId: t.transferId,
              packageId: t.packageId,
              targetDeviceId: t.targetDeviceId,
            });
          }
        }
      })
    );
  }

  _emitProgress(transfer) {
    this._syncState();
    this.eventManager.emit(SYSTEM_EVENTS.SHARE_TRANSFER_PROGRESS, {
      transferId: transfer.transferId,
      packageId: transfer.packageId,
      status: transfer.status,
      progressPct: transfer.progressPct,
    });
  }

  async _upsertPackage(pkg) {
    this._packages.set(pkg.packageId, pkg);
    if (this.storageService) {
      try {
        await this.storageService.putRecord(STORAGE_STORES.SHARED_PACKAGES, pkg);
      } catch {
        // Non-fatal
      }
    }
    this._syncState();
  }

  async _loadPersistedPackages() {
    if (!this.storageService) return;
    try {
      const rows = await this.storageService.getAllRecords(STORAGE_STORES.SHARED_PACKAGES);
      if (Array.isArray(rows)) {
        for (const r of rows) {
          if (r && r.packageId) this._packages.set(r.packageId, r);
        }
      }
    } catch {
      // Safe fallback
    }
  }

  _loadConfig() {
    if (!this.storageService) return;
    try {
      const saved = this.storageService.getLocal(STORAGE_KEYS.SHARING_CONFIG, null);
      if (saved && typeof saved === 'object') {
        if (saved.permissions) {
          this._permissions = {
            ...DEFAULT_SHARING_PERMISSIONS,
            ...saved.permissions,
            allowedTypes: Array.isArray(saved.permissions.allowedTypes)
              ? [...saved.permissions.allowedTypes]
              : [...DEFAULT_SHARING_PERMISSIONS.allowedTypes],
          };
        }
        if (saved.config) {
          this._config = { ...DEFAULT_SHARING_CONFIG, ...saved.config };
          this.historyManager.setRetentionLimit(this._config.historyRetention);
        }
      }
    } catch {
      // Safe fallback
    }
  }

  _persistConfig() {
    if (!this.storageService) return;
    try {
      this.storageService.setLocal(STORAGE_KEYS.SHARING_CONFIG, {
        permissions: this._permissions,
        config: this._config,
      });
    } catch {
      // Non-fatal
    }
  }

  _syncState() {
    const transfers = Array.from(this._transfers.values());
    const pendingTransfers = transfers.filter((t) => t.status === PACKAGE_STATUSES.SENDING).length;
    const syncState = this.syncEngine.getState();

    this.stateManager.updateSlice('sharing', {
      initialized: this._initialized,
      packages: this.listPackages(),
      pendingImport: this._pendingImport ? { ...this._pendingImport } : null,
      activeTransfers: transfers,
      history: this.historyManager.getAll(),
      stats: {
        availablePackages: this._packages.size,
        sentPackages: this._sentCount,
        receivedPackages: this._receivedCount,
        pendingTransfers,
        failedTransfers: this._failedCount,
        activeSyncs: syncState.activeCount,
      },
      activeQrShare: this._activeQrShare ? { ...this._activeQrShare } : null,
      sync: syncState,
      permissions: this.getPermissions(),
      config: { ...this._config },
      lastError: this._lastError,
    });
  }
}
