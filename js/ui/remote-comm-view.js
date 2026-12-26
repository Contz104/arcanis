/**
 * ARCANIS — The Arcane Vision Engine
 * Remote Communication Dashboard UI Controller (Phase 04 — Milestone 02)
 *
 * Binds the Remote Communication Hub inside `data-view="communication"`:
 * - Local Device Identity bar (editable display name, Device ID, Platform)
 * - 8-card Remote KPI Dashboard (Registered, Connected, Disconnected, Active,
 *   Incoming, Outgoing, Queued, Errors)
 * - QR Code Pairing (Canvas 2D QR + native Camera BarcodeDetector scan)
 * - Temporary Pairing Code + Manual Pairing + Mutual Confirmation Box
 * - WebRTC Manual SDP Offer/Answer P2P Exchange & Optional Free WSS Signaling
 * - Paired Devices Registry with Connect/Disconnect/Retry/Details/Permissions/Revoke/Remove
 * - Remote Message Composer, Incoming/Outgoing/Errors/Offline Queue review
 * - Remote Network Diagnostics panel
 */

import {
  DEVICE_STATES,
  MESSAGE_PRIORITIES,
  MESSAGE_TYPES,
  PAIRING_STATUSES,
  REMOTE_TRANSPORT_MODES,
} from '../utils/constants.js';
import { isQrScannerSupported } from '../communication/qr-codec.js';

export const MODULE_META = Object.freeze({
  name: 'RemoteCommunicationView',
  milestone: 'Phase 04 — Milestone 02',
  implemented: true,
});

function fmtTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleTimeString();
  } catch {
    return String(iso);
  }
}

function deviceSeverity(status) {
  if (status === DEVICE_STATES.CONNECTED) return 'ready';
  if (status === DEVICE_STATES.CONNECTING || status === DEVICE_STATES.RECONNECTING || status === DEVICE_STATES.PAIRING) return 'warn';
  if (status === DEVICE_STATES.CONNECTION_FAILED) return 'error';
  return 'muted';
}

export class RemoteCommunicationView {
  /**
   * @param {{
   *   remoteManager: import('../communication/remote-comm-manager.js').RemoteCommunicationManager,
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   onConfirmAction?: (cfg: object) => void,
   * }} deps
   */
  constructor({ remoteManager, stateManager, onConfirmAction = null }) {
    this.manager = remoteManager;
    this.stateManager = stateManager;
    this.onConfirmAction = onConfirmAction;

    this.elements = {};
    this._cleanups = [];
    this._feedback = '';
    this._lastDevicesSig = '';
    this._lastPendingSig = '';
    this._lastQueueSig = '';
    this._lastMsgSig = '';
    this._lastDiagSig = '';
    this._lastQrCode = '';
  }

  init() {
    if (typeof document === 'undefined') return;

    this.elements = {
      // Local Identity & Status
      localDeviceId: document.getElementById('rem-local-device-id'),
      localPlatform: document.getElementById('rem-local-platform'),
      localNameInput: document.getElementById('rem-local-name-input'),
      saveNameBtn: document.getElementById('btn-rem-save-name'),
      signalingBadge: document.getElementById('rem-signaling-badge'),
      qualityReadout: document.getElementById('rem-quality-readout'),
      lastCommReadout: document.getElementById('rem-last-comm'),

      // 8 KPI Cards
      statRegistered: document.getElementById('rem-stat-registered'),
      statConnected: document.getElementById('rem-stat-connected'),
      statDisconnected: document.getElementById('rem-stat-disconnected'),
      statActive: document.getElementById('rem-stat-active'),
      statIncoming: document.getElementById('rem-stat-incoming'),
      statOutgoing: document.getElementById('rem-stat-outgoing'),
      statQueued: document.getElementById('rem-stat-queued'),
      statErrors: document.getElementById('rem-stat-errors'),

      // Pairing Controls (QR, Code, Manual)
      generatePairingBtn: document.getElementById('btn-rem-generate-pairing'),
      scanQrBtn: document.getElementById('btn-rem-scan-qr'),
      qrCanvas: document.getElementById('rem-qr-canvas'),
      pairingCodeDisplay: document.getElementById('rem-pairing-code'),
      pairingExpiryDisplay: document.getElementById('rem-pairing-expiry'),
      qrPayloadText: document.getElementById('rem-qr-payload-text'),
      submitQrInput: document.getElementById('rem-submit-qr-input'),
      submitQrBtn: document.getElementById('btn-rem-submit-qr'),

      manualDevId: document.getElementById('rem-manual-dev-id'),
      manualDevName: document.getElementById('rem-manual-dev-name'),
      manualTransport: document.getElementById('rem-manual-transport'),
      manualCode: document.getElementById('rem-manual-code'),
      manualPairBtn: document.getElementById('btn-rem-manual-pair'),

      pendingBox: document.getElementById('rem-pending-confirmations-box'),
      pendingList: document.getElementById('rem-pending-list'),
      feedbackEl: document.getElementById('rem-status-feedback'),

      // Registered Devices & Details + Permissions
      devicesList: document.getElementById('rem-devices-list'),
      devicesEmpty: document.getElementById('rem-devices-empty'),
      detailsPanel: document.getElementById('rem-device-details'),
      detailsEmpty: document.getElementById('rem-device-details-empty'),
      detailName: document.getElementById('rem-detail-name'),
      detailId: document.getElementById('rem-detail-id'),
      detailStatus: document.getElementById('rem-detail-status'),
      detailPairing: document.getElementById('rem-detail-pairing'),
      detailPlatform: document.getElementById('rem-detail-platform'),
      detailVersion: document.getElementById('rem-detail-version'),
      detailLastConn: document.getElementById('rem-detail-last-conn'),
      permSend: document.getElementById('rem-perm-send'),
      permReceive: document.getElementById('rem-perm-receive'),
      permShare: document.getElementById('rem-perm-share'),
      permNotif: document.getElementById('rem-perm-notif'),
      permSync: document.getElementById('rem-perm-sync'),

      // WebRTC Manual SDP Handshake & Optional Signaling Server
      webrtcTargetSelect: document.getElementById('rem-webrtc-target'),
      createOfferBtn: document.getElementById('btn-rem-create-offer'),
      acceptOfferBtn: document.getElementById('btn-rem-accept-offer'),
      acceptAnswerBtn: document.getElementById('btn-rem-accept-answer'),
      sdpTextarea: document.getElementById('rem-sdp-packet'),

      signalingUrlInput: document.getElementById('rem-signaling-url'),
      reconnectRetriesInput: document.getElementById('rem-reconnect-retries'),
      connectSignalingBtn: document.getElementById('btn-rem-connect-signaling'),
      disconnectSignalingBtn: document.getElementById('btn-rem-disconnect-signaling'),

      // Remote Message Composer & Feeds
      msgTargetSelect: document.getElementById('rem-msg-target'),
      msgTypeSelect: document.getElementById('rem-msg-type'),
      msgPrioritySelect: document.getElementById('rem-msg-priority'),
      msgPayloadInput: document.getElementById('rem-msg-payload'),
      sendRemoteBtn: document.getElementById('btn-rem-send-msg'),

      incomingList: document.getElementById('rem-incoming-list'),
      incomingEmpty: document.getElementById('rem-incoming-empty'),
      outgoingList: document.getElementById('rem-outgoing-list'),
      outgoingEmpty: document.getElementById('rem-outgoing-empty'),
      queueList: document.getElementById('rem-queue-list'),
      queueEmpty: document.getElementById('rem-queue-empty'),
      clearQueueBtn: document.getElementById('btn-rem-clear-queue'),
      errorsList: document.getElementById('rem-errors-list'),
      errorsEmpty: document.getElementById('rem-errors-empty'),

      // Network Diagnostics
      runDiagBtn: document.getElementById('btn-rem-run-diagnostics'),
      diagBadge: document.getElementById('rem-diag-badge'),
      diagSummary: document.getElementById('rem-diag-summary'),
      diagTimestamp: document.getElementById('rem-diag-timestamp'),
      diagList: document.getElementById('rem-diag-list'),
      diagEmpty: document.getElementById('rem-diag-empty'),
    };

    if (this.elements.scanQrBtn && !isQrScannerSupported()) {
      this.elements.scanQrBtn.title = 'BarcodeDetector API is not supported on this browser; paste QR string or use Pairing Code.';
    }

    this._bindEvents();
    this.render(this.stateManager.getState());
  }

  _listen(el, ev, fn) {
    if (!el) return;
    el.addEventListener(ev, fn);
    this._cleanups.push(() => el.removeEventListener(ev, fn));
  }

  _setFeedback(msg) {
    this._feedback = msg;
    if (this.elements.feedbackEl) this.elements.feedbackEl.textContent = msg;
  }

  _bindEvents() {
    const e = this.elements;

    this._listen(e.saveNameBtn, 'click', () => {
      const name = e.localNameInput?.value || '';
      const updated = this.manager.setLocalDisplayName(name);
      this._setFeedback(`Local device name updated to "${updated.displayName}".`);
    });

    this._listen(e.generatePairingBtn, 'click', () => {
      const transport = e.manualTransport?.value || REMOTE_TRANSPORT_MODES.WEBRTC_MANUAL;
      const challenge = this.manager.createPairingChallenge({ transportMode: transport });
      if (e.qrCanvas) {
        this.manager.pairingManager.renderActiveQr(e.qrCanvas);
      }
      this._lastQrCode = challenge.code;
      this._setFeedback(`Generated temporary pairing code ${challenge.code} (expires in 3 minutes).`);
    });

    this._listen(e.scanQrBtn, 'click', async () => {
      const videoEl = document.getElementById('camera-video');
      const res = await this.manager.scanCameraQr(videoEl);
      this._setFeedback(
        res.ok
          ? `QR scanned for ${res.confirmation.displayName} (${res.confirmation.deviceId}). Confirm pairing below.`
          : res.error
      );
    });

    this._listen(e.submitQrBtn, 'click', () => {
      const val = (e.submitQrInput?.value || '').trim();
      if (!val) {
        this._setFeedback('Paste an ARCANIS-PAIR:v1:... QR string or enter a Pairing Code below.');
        return;
      }
      const res = this.manager.submitQrPairing(val);
      this._setFeedback(
        res.ok
          ? `Validated QR payload for ${res.confirmation.displayName}. Mutual confirmation required below.`
          : res.error
      );
      if (res.ok && e.submitQrInput) e.submitQrInput.value = '';
    });

    this._listen(e.manualPairBtn, 'click', () => {
      const res = this.manager.initiateManualPairing({
        deviceId: e.manualDevId?.value,
        displayName: e.manualDevName?.value,
        transportMode: e.manualTransport?.value,
        pairingCode: e.manualCode?.value,
      });
      this._setFeedback(
        res.ok
          ? `Manual pairing staged for ${res.confirmation.displayName} (${res.confirmation.deviceId}). Confirm below to trust.`
          : res.error
      );
      if (res.ok) {
        if (e.manualDevId) e.manualDevId.value = '';
        if (e.manualDevName) e.manualDevName.value = '';
        if (e.manualCode) e.manualCode.value = '';
      }
    });

    // Per-device permission toggles
    const bindPerm = (el, key) => {
      this._listen(el, 'change', (ev) => {
        const id = this.stateManager.getSlice('remote')?.selectedDeviceId;
        if (!id) return;
        void this.manager.updateDevicePermissions(id, { [key]: Boolean(ev.target.checked) });
        this._setFeedback(`Updated permission "${key}" for ${id}.`);
      });
    };
    bindPerm(e.permSend, 'canSendMessages');
    bindPerm(e.permReceive, 'canReceiveMessages');
    bindPerm(e.permShare, 'canShareInfo');
    bindPerm(e.permNotif, 'canReceiveNotifications');
    bindPerm(e.permSync, 'canRequestSync');

    // WebRTC Manual SDP Handshake
    this._listen(e.createOfferBtn, 'click', async () => {
      const id = e.webrtcTargetSelect?.value;
      const res = await this.manager.createWebRtcOffer(id);
      if (res.ok && e.sdpTextarea) {
        e.sdpTextarea.value = res.offerPacket;
        this._setFeedback('WebRTC Offer generated. Copy & paste this packet into the remote ARCANIS device and click Accept Offer.');
      } else {
        this._setFeedback(res.error || 'Could not create WebRTC offer.');
      }
    });

    this._listen(e.acceptOfferBtn, 'click', async () => {
      const id = e.webrtcTargetSelect?.value;
      const packet = e.sdpTextarea?.value || '';
      const res = await this.manager.acceptWebRtcOffer(id, packet);
      if (res.ok && e.sdpTextarea) {
        e.sdpTextarea.value = res.answerPacket;
        this._setFeedback('WebRTC Answer generated. Paste this Answer back into the initiating device and click Accept Answer.');
      } else {
        this._setFeedback(res.error || 'Could not accept WebRTC offer.');
      }
    });

    this._listen(e.acceptAnswerBtn, 'click', async () => {
      const id = e.webrtcTargetSelect?.value;
      const packet = e.sdpTextarea?.value || '';
      const res = await this.manager.acceptWebRtcAnswer(id, packet);
      this._setFeedback(res.ok ? 'WebRTC Answer applied — establishing encrypted P2P DataChannel…' : res.error);
    });

    // Optional Free WSS Signaling Server
    this._listen(e.connectSignalingBtn, 'click', () => {
      const url = (e.signalingUrlInput?.value || '').trim();
      const retries = Number(e.reconnectRetriesInput?.value || 3);
      this.manager.updateConfig({ signalingUrl: url, signalingEnabled: Boolean(url), maxReconnectAttempts: retries });
      const res = this.manager.connectionEngine.connectSignaling(url);
      this._setFeedback(res.ok ? `Connecting to signaling server ${url}…` : res.error);
    });

    this._listen(e.disconnectSignalingBtn, 'click', () => {
      this.manager.connectionEngine.disconnectSignaling();
      this._setFeedback('Disconnected from signaling server.');
    });

    // Remote Message Composer
    this._listen(e.sendRemoteBtn, 'click', async () => {
      const targetId = e.msgTargetSelect?.value;
      const messageType = e.msgTypeSelect?.value || MESSAGE_TYPES.INFORMATION;
      const priority = e.msgPrioritySelect?.value || MESSAGE_PRIORITIES.NORMAL;
      const raw = (e.msgPayloadInput?.value || '').trim();

      let payload = { text: raw || 'Remote ARCANIS status ping' };
      if (raw.startsWith('{') || raw.startsWith('[')) {
        try {
          payload = JSON.parse(raw);
        } catch {
          this._setFeedback('Invalid JSON payload in remote message composer.');
          return;
        }
      }

      const res = await this.manager.sendRemoteMessage({
        receiverDeviceId: targetId,
        messageType,
        priority,
        payload,
      });

      if (res.ok) {
        this._setFeedback(
          res.queued
            ? `Device offline — message ${res.envelope.messageId} queued locally for ${targetId}.`
            : `Remote message ${res.envelope.messageId} sent (${res.status}) to ${targetId}.`
        );
      } else {
        this._setFeedback(`Remote message blocked/failed: ${res.error}`);
      }
    });

    this._listen(e.clearQueueBtn, 'click', () => {
      void this.manager.clearQueue();
      this._setFeedback('Cleared offline remote message queue.');
    });

    this._listen(e.runDiagBtn, 'click', () => {
      const d = this.manager.runDiagnostics();
      this._setFeedback(`Network diagnostics complete: ${d.summary.pass}/${d.summary.total} pass (${d.overallHealth}).`);
    });
  }

  render(state) {
    if (!state || !state.remote) return;
    const rem = state.remote;
    const stats = rem.stats || {};
    const e = this.elements;

    if (rem.localDevice) {
      if (e.localDeviceId) e.localDeviceId.textContent = rem.localDevice.deviceId;
      if (e.localPlatform) {
        e.localPlatform.textContent = `${rem.localDevice.deviceType} · ${rem.localDevice.platform} (${rem.localDevice.browserInfo})`;
      }
      if (e.localNameInput && typeof document !== 'undefined' && document.activeElement !== e.localNameInput) {
        e.localNameInput.value = rem.localDevice.displayName;
      }
    }

    if (e.signalingBadge) {
      const s = rem.signalingStatus || 'Not Configured';
      e.signalingBadge.textContent = `SIGNALING: ${s.toUpperCase()}`;
      e.signalingBadge.className = `hud-status hud-status--${s === 'Connected' ? 'ready' : s === 'Connection Error' ? 'error' : 'muted'}`;
    }

    if (e.qualityReadout) {
      e.qualityReadout.textContent =
        rem.lastMeasuredRttMs !== null ? `${rem.lastMeasuredRttMs} ms RTT` : 'Unavailable (No active heartbeat)';
    }
    if (e.lastCommReadout) e.lastCommReadout.textContent = fmtTime(rem.lastCommunicationAt);

    if (e.statRegistered) e.statRegistered.textContent = String(stats.registeredDevices ?? 0);
    if (e.statConnected) e.statConnected.textContent = String(stats.connectedDevices ?? 0);
    if (e.statDisconnected) e.statDisconnected.textContent = String(stats.disconnectedDevices ?? 0);
    if (e.statActive) e.statActive.textContent = String(stats.activeConnections ?? 0);
    if (e.statIncoming) e.statIncoming.textContent = String(stats.incomingMessages ?? 0);
    if (e.statOutgoing) e.statOutgoing.textContent = String(stats.outgoingMessages ?? 0);
    if (e.statQueued) e.statQueued.textContent = String(stats.queuedMessages ?? 0);
    if (e.statErrors) e.statErrors.textContent = String(stats.connectionErrors ?? 0);

    if (e.feedbackEl && this._feedback) e.feedbackEl.textContent = this._feedback;

    // Active Pairing Code / QR
    const activePair = rem.activePairing;
    if (activePair) {
      if (e.pairingCodeDisplay) e.pairingCodeDisplay.textContent = activePair.code;
      if (e.pairingExpiryDisplay) {
        const secs = Math.ceil((activePair.remainingMs || 0) / 1000);
        e.pairingExpiryDisplay.textContent = activePair.expired ? 'EXPIRED' : `Valid (${secs}s left)`;
      }
      if (e.qrPayloadText) e.qrPayloadText.value = activePair.qrString;
      if (e.qrCanvas && this._lastQrCode !== activePair.code) {
        this.manager.pairingManager.renderActiveQr(e.qrCanvas);
        this._lastQrCode = activePair.code;
      }
    }

    this._renderPendingConfirmations(rem.pendingConfirmations || []);
    this._syncDeviceSelectors(rem.devices || []);
    this._renderDevices(rem.devices || [], rem.selectedDeviceId);
    this._renderDeviceDetails(rem.devices || [], rem.selectedDeviceId);
    this._renderMessagesAndQueue(rem);
    this._renderDiagnostics(rem.diagnostics);
  }

  _renderPendingConfirmations(pending) {
    const box = this.elements.pendingBox;
    const list = this.elements.pendingList;
    if (!box || !list) return;

    const sig = pending.map((p) => p.confirmationId).join('|');
    if (sig === this._lastPendingSig) return;
    this._lastPendingSig = sig;

    if (pending.length === 0) {
      box.hidden = true;
      list.replaceChildren();
      return;
    }

    box.hidden = false;
    list.replaceChildren();
    for (const item of pending) {
      const li = document.createElement('li');
      li.className = 'da-history-item';

      const title = document.createElement('strong');
      title.textContent = `Confirm Pairing: ${item.displayName} (${item.deviceId})`;

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.style.margin = '4px 0 8px';
      meta.textContent = `Method: ${item.method} · Code: ${item.code} · Transport: ${item.transportMode}`;

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'hud-btn hud-btn--primary hud-btn--sm';
      confirmBtn.textContent = 'Confirm & Trust Device';
      confirmBtn.addEventListener('click', async () => {
        const res = await this.manager.confirmPairing(item.confirmationId);
        this._setFeedback(
          res.ok ? `Paired with ${res.device.displayName} (${res.device.deviceId}).` : res.error
        );
      });

      const rejectBtn = document.createElement('button');
      rejectBtn.type = 'button';
      rejectBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      rejectBtn.textContent = 'Reject';
      rejectBtn.addEventListener('click', () => {
        this.manager.rejectPairing(item.confirmationId);
        this._setFeedback(`Rejected pairing request from ${item.deviceId}.`);
      });

      actions.append(confirmBtn, rejectBtn);
      li.append(title, meta, actions);
      list.appendChild(li);
    }
  }

  _syncDeviceSelectors(devices) {
    const paired = devices.filter((d) => d.pairingStatus === PAIRING_STATUSES.PAIRED);
    const sig = paired.map((d) => `${d.deviceId}:${d.connectionStatus}`).join('|');

    for (const sel of [this.elements.webrtcTargetSelect, this.elements.msgTargetSelect]) {
      if (!sel || sel.dataset.sig === sig) continue;
      sel.dataset.sig = sig;
      const prev = sel.value;
      sel.replaceChildren();
      if (paired.length === 0) {
        const opt = document.createElement('option');
        opt.value = '';
        opt.textContent = 'No paired devices yet';
        sel.appendChild(opt);
      } else {
        for (const d of paired) {
          const opt = document.createElement('option');
          opt.value = d.deviceId;
          opt.textContent = `${d.displayName} (${d.deviceId} · ${d.connectionStatus})`;
          sel.appendChild(opt);
        }
        if (paired.some((d) => d.deviceId === prev)) sel.value = prev;
      }
    }
  }

  _renderDevices(devices, selectedId) {
    const list = this.elements.devicesList;
    const empty = this.elements.devicesEmpty;
    if (!list || !empty) return;

    const sig = `${selectedId || ''}|${devices.map((d) => `${d.deviceId}:${d.connectionStatus}:${d.pairingStatus}`).join('|')}`;
    if (sig === this._lastDevicesSig) return;
    this._lastDevicesSig = sig;

    if (devices.length === 0) {
      list.hidden = true;
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    list.hidden = false;
    list.replaceChildren();

    for (const d of devices) {
      const li = document.createElement('li');
      li.className = 'da-history-item';
      if (d.deviceId === selectedId) li.style.borderColor = 'var(--color-gold)';

      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = `${d.displayName} (${d.deviceId})`;
      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${deviceSeverity(d.connectionStatus)}`;
      badge.textContent = d.connectionStatus;
      head.append(title, badge);

      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.style.margin = '4px 0 8px';
      meta.textContent = `Pairing: ${d.pairingStatus} · ${d.deviceType} (${d.platform}) · Transport: ${d.transportMode}`;

      const actions = document.createElement('div');
      actions.className = 'da-history-item__actions';

      const isConn = d.connectionStatus === DEVICE_STATES.CONNECTED;
      const connBtn = document.createElement('button');
      connBtn.type = 'button';
      connBtn.className = 'hud-btn hud-btn--secondary hud-btn--sm';
      connBtn.textContent = isConn ? 'Disconnect' : d.connectionStatus === DEVICE_STATES.CONNECTION_FAILED ? 'Retry' : 'Connect';
      connBtn.disabled = d.pairingStatus !== PAIRING_STATUSES.PAIRED;
      connBtn.addEventListener('click', () => {
        if (isConn) {
          this.manager.disconnectDevice(d.deviceId);
          this._setFeedback(`Disconnected ${d.displayName}.`);
        } else {
          const r = this.manager.connectDevice(d.deviceId);
          this._setFeedback(r.ok ? `Connecting to ${d.displayName}…` : r.error);
        }
      });

      const detailsBtn = document.createElement('button');
      detailsBtn.type = 'button';
      detailsBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      detailsBtn.textContent = 'Details & Perms';
      detailsBtn.addEventListener('click', () => this.manager.selectDevice(d.deviceId));

      const revokeBtn = document.createElement('button');
      revokeBtn.type = 'button';
      revokeBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
      revokeBtn.textContent = 'Revoke';
      revokeBtn.disabled = d.pairingStatus === PAIRING_STATUSES.REVOKED;
      revokeBtn.addEventListener('click', () => {
        void this.manager.revokeDevice(d.deviceId);
        this._setFeedback(`Revoked trust for ${d.displayName}.`);
      });

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'hud-btn camera-btn--danger hud-btn--sm';
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => {
        void this.manager.removeDevice(d.deviceId);
        this._setFeedback(`Removed device ${d.displayName}.`);
      });

      actions.append(connBtn, detailsBtn, revokeBtn, removeBtn);
      li.append(head, meta, actions);
      list.appendChild(li);
    }
  }

  _renderDeviceDetails(devices, selectedId) {
    const e = this.elements;
    if (!e.detailsPanel || !e.detailsEmpty) return;

    const dev = devices.find((d) => d.deviceId === selectedId) || null;
    if (!dev) {
      e.detailsPanel.hidden = true;
      e.detailsEmpty.hidden = false;
      return;
    }

    e.detailsEmpty.hidden = true;
    e.detailsPanel.hidden = false;

    if (e.detailName) e.detailName.textContent = dev.displayName;
    if (e.detailId) e.detailId.textContent = dev.deviceId;
    if (e.detailStatus) {
      e.detailStatus.textContent = dev.connectionStatus;
      e.detailStatus.className = `hud-status hud-status--${deviceSeverity(dev.connectionStatus)}`;
    }
    if (e.detailPairing) e.detailPairing.textContent = dev.pairingStatus;
    if (e.detailPlatform) e.detailPlatform.textContent = `${dev.deviceType} · ${dev.platform} (${dev.browserInfo})`;
    if (e.detailVersion) e.detailVersion.textContent = dev.arcanisVersion;
    if (e.detailLastConn) e.detailLastConn.textContent = fmtTime(dev.lastConnectedAt);

    const p = dev.permissions || {};
    if (e.permSend) e.permSend.checked = Boolean(p.canSendMessages);
    if (e.permReceive) e.permReceive.checked = Boolean(p.canReceiveMessages);
    if (e.permShare) e.permShare.checked = Boolean(p.canShareInfo);
    if (e.permNotif) e.permNotif.checked = Boolean(p.canReceiveNotifications);
    if (e.permSync) e.permSync.checked = Boolean(p.canRequestSync);
  }

  _renderMessagesAndQueue(rem) {
    const e = this.elements;
    const msgSig = `${rem.incomingMessages.length}|${rem.outgoingMessages.length}|${rem.errors.length}|${rem.outgoingMessages[0]?.deliveryStatus || ''}`;
    if (msgSig !== this._lastMsgSig) {
      this._lastMsgSig = msgSig;

      this._renderSimpleList(e.incomingList, e.incomingEmpty, rem.incomingMessages, (m) => ({
        title: `${m.senderDeviceId} → Local · ${m.messageType}`,
        badge: m.deliveryStatus,
        sev: 'ready',
        meta: `${m.messageId} · ${fmtTime(m.timestamp)} · Payload: ${JSON.stringify(m.payload).slice(0, 80)}`,
      }));

      this._renderSimpleList(e.outgoingList, e.outgoingEmpty, rem.outgoingMessages, (m) => ({
        title: `Local → ${m.receiverDeviceId} · ${m.messageType}`,
        badge: m.deliveryStatus,
        sev: m.deliveryStatus === 'ACKNOWLEDGED' ? 'ready' : m.deliveryStatus === 'QUEUED' ? 'warn' : 'cyan',
        meta: `${m.messageId} · Priority: ${m.priority} · ${fmtTime(m.timestamp)}`,
      }));

      this._renderSimpleList(e.errorsList, e.errorsEmpty, rem.errors, (err) => ({
        title: `[${err.source}] Connection / Security Notice`,
        badge: 'ERROR',
        sev: 'error',
        meta: `${err.message} · ${fmtTime(err.timestamp)}`,
      }));
    }

    const qSig = rem.queue.map((q) => q.id).join('|');
    if (qSig !== this._lastQueueSig && e.queueList && e.queueEmpty) {
      this._lastQueueSig = qSig;
      if (rem.queue.length === 0) {
        e.queueList.hidden = true;
        e.queueEmpty.hidden = false;
      } else {
        e.queueEmpty.hidden = true;
        e.queueList.hidden = false;
        e.queueList.replaceChildren();
        for (const item of rem.queue) {
          const li = document.createElement('li');
          li.className = 'da-history-item';
          const head = document.createElement('div');
          head.className = 'da-history-item__meta';
          const title = document.createElement('strong');
          title.textContent = `Queued → ${item.receiverDeviceId} (${item.messageType})`;
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'hud-btn hud-btn--ghost hud-btn--sm';
          delBtn.textContent = 'Remove';
          delBtn.addEventListener('click', () => void this.manager.removeQueuedMessage(item.id));
          head.append(title, delBtn);
          const meta = document.createElement('p');
          meta.className = 'camera-privacy-note';
          meta.style.margin = '4px 0 0';
          meta.textContent = `${item.messageId} · Queued at ${fmtTime(item.timestamp)}`;
          li.append(head, meta);
          e.queueList.appendChild(li);
        }
      }
    }
  }

  _renderSimpleList(listEl, emptyEl, items, mapFn) {
    if (!listEl || !emptyEl) return;
    if (!items || items.length === 0) {
      listEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }
    emptyEl.hidden = true;
    listEl.hidden = false;
    listEl.replaceChildren();
    for (const item of items.slice(0, 15)) {
      const d = mapFn(item);
      const li = document.createElement('li');
      li.className = 'da-history-item';
      const head = document.createElement('div');
      head.className = 'da-history-item__meta';
      const title = document.createElement('strong');
      title.textContent = d.title;
      const badge = document.createElement('span');
      badge.className = `hud-status hud-status--${d.sev}`;
      badge.textContent = d.badge;
      head.append(title, badge);
      const meta = document.createElement('p');
      meta.className = 'camera-privacy-note';
      meta.style.margin = '4px 0 0';
      meta.textContent = d.meta;
      li.append(head, meta);
      listEl.appendChild(li);
    }
  }

  _renderDiagnostics(diag) {
    const e = this.elements;
    if (!diag) return;
    const sig = `${diag.lastRunAt || ''}:${diag.checks?.length || 0}`;
    if (sig === this._lastDiagSig) return;
    this._lastDiagSig = sig;

    if (e.diagBadge) {
      const v = diag.overallHealth === 'HEALTHY' ? 'ready' : diag.overallHealth === 'DEGRADED' ? 'warn' : diag.overallHealth === 'ISSUES_FOUND' ? 'error' : 'muted';
      e.diagBadge.textContent = diag.overallHealth || 'NOT RUN';
      e.diagBadge.className = `hud-status hud-status--${v}`;
    }
    if (e.diagSummary) {
      const s = diag.summary || { pass: 0, warn: 0, fail: 0, total: 0 };
      e.diagSummary.textContent = s.total > 0 ? `${s.pass} Pass · ${s.warn} Warn · ${s.fail} Fail` : 'Not run yet';
    }
    if (e.diagTimestamp) e.diagTimestamp.textContent = fmtTime(diag.lastRunAt);

    this._renderSimpleList(e.diagList, e.diagEmpty, diag.checks || [], (c) => ({
      title: c.name,
      badge: c.status,
      sev: c.status === 'PASS' ? 'ready' : c.status === 'WARN' ? 'warn' : 'error',
      meta: c.detail,
    }));
  }

  destroy() {
    for (const fn of this._cleanups) {
      try {
        fn();
      } catch {
        // Ignore
      }
    }
    this._cleanups = [];
  }
}
