/**
 * ARCANIS — Desktop Devices, QR Pairing, Sync, Streaming & Optional Gemini UI Controller
 * Phase 06 — Milestones 01, 02, 03 & 04
 *
 * Powers:
 * - Local Device Registration & Rename
 * - Real ISO-18004 Clickable HTTPS QR Code Generator + Expiration Display
 * - Incoming QR Link / Pairing Token Validator + Explicit Confirmation Modal
 * - Paired Devices List (Rename, Disconnect, Revoke)
 * - Pluggable Transport (Local Cross-Tab, Optional WebSocket Signaling, Serverless Manual WebRTC SDP)
 * - Optional Opt-In Live Camera Streaming + Dual Camera Receiver
 * - IndexedDB Offline Synchronization Queue & Remote Detection Feed
 * - Optional Gemini AI Dashboard Assistant (Proxy or Session-Only Key, Offline Fallback)
 */

import { renderQRToCanvas } from '../devices/index.js';
import { AI_ARCHITECTURE_LAYERS } from '../core/ai-architecture.js';
import { SUGGESTED_QUESTIONS } from '../analytics/gemini-assistant.js';

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? String(iso) : d.toTimeString().slice(0, 8);
}

export class DevicesPanelController {
  /**
   * @param {{
   *   deviceRegistry: import('../devices/device-registry.js').DeviceRegistry | null,
   *   peerTransport: import('../communication/peer-transport.js').PeerTransportManager | null,
   *   syncManager: import('../synchronization/sync-manager.js').SynchronizationManager | null,
   *   geminiAssistant: import('../analytics/gemini-assistant.js').GeminiAssistantService | null,
   *   modal: import('./modal-dialog.js').ModalDialog,
   * }} deps
   */
  constructor({
    deviceRegistry = null,
    peerTransport = null,
    syncManager = null,
    geminiAssistant = null,
    modal,
  }) {
    this.deviceRegistry = deviceRegistry;
    this.peerTransport = peerTransport;
    this.syncManager = syncManager;
    this.geminiAssistant = geminiAssistant;
    this.modal = modal;

    this.el = {};
    this._mounted = false;
    this._promptedIncomingToken = null;
    this._lastQrUrl = '';
  }

  init() {
    if (typeof document === 'undefined' || this._mounted) return;
    this._mounted = true;

    const $ = (id) => document.getElementById(id);
    this.el = {
      // Dual-Camera Streaming Elements on Live Cameras View
      phoneVideo: $('desk-phone-video'),
      phoneCanvas: $('desk-phone-canvas'),
      phoneEmpty: $('desk-phone-empty'),
      phoneStreamBadge: $('desk-phone-stream-badge'),
      phoneQuality: $('desk-phone-quality'),
      phoneLastDet: $('desk-phone-last-det'),
      camBtnStreamStart: $('desk-cam-btn-stream-start'),
      camBtnStreamStop: $('desk-cam-btn-stream-stop'),
      camStreamBadge: $('desk-cam-stream-badge'),

      // M01 Local Device & QR Pairing
      localId: $('desk-dev-local-id'),
      localNameInput: $('desk-dev-local-name'),
      btnRenameLocal: $('desk-dev-btn-rename'),
      qrCanvas: $('desk-pair-qr-canvas'),
      qrPlaceholder: $('desk-pair-qr-placeholder'),
      qrCodeText: $('desk-pair-code-text'),
      qrUrlLink: $('desk-pair-url-link'),
      qrExpiry: $('desk-pair-expiry'),
      btnGenQr: $('desk-pair-btn-generate'),
      btnCopyQr: $('desk-pair-btn-copy'),
      btnCancelQr: $('desk-pair-btn-cancel'),
      pairInput: $('desk-pair-input'),
      btnSubmitPair: $('desk-pair-btn-submit'),
      pairFeedback: $('desk-pair-feedback'),
      peersList: $('desk-peers-list'),
      peersEmpty: $('desk-peers-empty'),

      // M02 & M03 Transport, Signaling & Optional Streaming
      transportStatus: $('desk-sync-transport-status'),
      transportQuality: $('desk-sync-quality'),
      syncFeedback: $('desk-sync-feedback'),
      wsUrlInput: $('desk-sync-ws-url'),
      btnConnectWs: $('desk-sync-btn-ws'),
      btnEnableLocal: $('desk-sync-btn-local'),
      btnDisconnectTransport: $('desk-sync-btn-disconnect'),
      sdpOfferOut: $('desk-rtc-offer-out'),
      sdpAnswerIn: $('desk-rtc-answer-in'),
      btnCreateOffer: $('desk-rtc-btn-offer'),
      btnAcceptOffer: $('desk-rtc-btn-accept'),
      btnApplyAnswer: $('desk-rtc-btn-apply'),
      rtcStreamOptIn: $('desk-rtc-include-cam'),
      btnStreamStart: $('desk-sync-btn-stream-start'),
      btnStreamStop: $('desk-sync-btn-stream-stop'),

      // M04-A Offline Sync Queue & Remote Feed
      syncStatusPill: $('desk-sync-status-pill'),
      syncPendingCount: $('desk-sync-pending-count'),
      syncSyncedCount: $('desk-sync-synced-count'),
      syncConflictsCount: $('desk-sync-conflicts-count'),
      btnSyncNow: $('desk-sync-btn-now'),
      btnClearQueue: $('desk-sync-btn-clear-queue'),
      remoteFeedList: $('desk-sync-remote-feed'),
      remoteFeedEmpty: $('desk-sync-remote-empty'),

      // M04-B/C 5-Layer AI Architecture Summary
      aiArchList: $('desk-ai-arch-list'),

      // M04-D Optional Gemini Assistant (in Reports View)
      aiForm: $('desk-ai-config-form'),
      aiEnabled: $('desk-ai-enabled'),
      aiProxyInput: $('desk-ai-proxy-url'),
      aiKeyInput: $('desk-ai-session-key'),
      aiBtnSaveCfg: $('desk-ai-btn-save-cfg'),
      aiBtnClearKey: $('desk-ai-btn-clear-key'),
      aiStatusBadge: $('desk-ai-status-badge'),
      aiQuestionInput: $('desk-ai-question-input'),
      aiBtnAsk: $('desk-ai-btn-ask'),
      aiBtnClearChat: $('desk-ai-btn-clear-chat'),
      aiSuggestedWrap: $('desk-ai-suggested-wrap'),
      aiChatList: $('desk-ai-chat-list'),
      aiChatEmpty: $('desk-ai-chat-empty'),
    };

    if (this.el.phoneVideo || this.el.phoneCanvas) {
      this.peerTransport?.attachRemoteVideoElement(this.el.phoneVideo, this.el.phoneCanvas);
    }

    this._renderStaticArchitecture();
    this._renderSuggestedQuestions();
    this._bindEvents();
  }

  _renderStaticArchitecture() {
    if (!this.el.aiArchList) return;
    this.el.aiArchList.replaceChildren();
    for (const layer of AI_ARCHITECTURE_LAYERS) {
      const card = document.createElement('div');
      card.className = 'info-card';
      const title = document.createElement('strong');
      title.textContent = `Layer ${layer.layer}: ${layer.name}`;
      const tech = document.createElement('p');
      tech.className = 'muted';
      tech.textContent = `${layer.primaryTech} — ${layer.scope}`;
      card.append(title, tech);
      this.el.aiArchList.appendChild(card);
    }
  }

  _renderSuggestedQuestions() {
    if (!this.el.aiSuggestedWrap) return;
    this.el.aiSuggestedWrap.replaceChildren();
    for (const q of SUGGESTED_QUESTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.style.fontSize = '0.78rem';
      btn.textContent = q;
      btn.addEventListener('click', () => {
        if (this.el.aiQuestionInput) this.el.aiQuestionInput.value = q;
        void this._askGemini(q);
      });
      this.el.aiSuggestedWrap.appendChild(btn);
    }
  }

  _bindEvents() {
    this.el.btnRenameLocal?.addEventListener('click', async () => {
      const name = this.el.localNameInput?.value || '';
      await this.deviceRegistry?.renameLocalDevice(name);
    });

    this.el.btnGenQr?.addEventListener('click', async () => {
      const wsUrl = this.el.wsUrlInput?.value?.trim() || '';
      const ses = this.deviceRegistry?.createPairingSession({ signalingUrl: wsUrl });
      if (ses && this.el.qrCanvas) {
        renderQRToCanvas(this.el.qrCanvas, ses.qrUrl, { pixelSize: 240 });
        this._lastQrUrl = ses.qrUrl;
        this._setPairFeedback('QR ready! Opening automatic WebRTC listener for smartphone…', false);
        const hostRes = await this.peerTransport?.hostPairingPeer(ses.token);
        if (hostRes?.ok) {
          this._setPairFeedback('QR ready & WebRTC listener active! Scan with your phone camera and approve pairing.', false);
        } else {
          this._setPairFeedback(`QR ready (offline/manual fallback: ${hostRes?.error || 'signaling unavailable'}).`, false);
        }
      }
    });

    this.el.btnCopyQr?.addEventListener('click', async () => {
      const url = this.deviceRegistry?.getActivePairingSession()?.qrUrl;
      if (!url) return;
      try {
        await navigator.clipboard?.writeText(url);
        this._setPairFeedback('Pairing link copied to clipboard.', false);
      } catch {
        this._setPairFeedback('Could not copy automatically — select the link above.', true);
      }
    });

    this.el.btnCancelQr?.addEventListener('click', () => {
      this.deviceRegistry?.cancelPairingSession();
      this._lastQrUrl = '';
      this._setPairFeedback('Pairing session cancelled.', false);
    });

    this.el.btnSubmitPair?.addEventListener('click', () => {
      const raw = this.el.pairInput?.value || '';
      const res = this.deviceRegistry?.parsePairingInput(raw);
      if (!res?.ok) {
        this._setPairFeedback(res?.error || 'Invalid pairing input.', true);
        return;
      }
      this._setPairFeedback('', false);
      this._promptConfirmPairing(res.request);
    });

    // Transport Controls (messages go cleanly into Card 2 syncFeedback box!)
    this.el.btnEnableLocal?.addEventListener('click', () => {
      const res = this.peerTransport?.enableLocalChannel();
      this._setSyncFeedback(res?.ok ? 'Local same-browser BroadcastChannel enabled.' : res?.error || '', !res?.ok);
    });

    this.el.btnConnectWs?.addEventListener('click', () => {
      const url = this.el.wsUrlInput?.value?.trim() || '';
      const token = this.deviceRegistry?.getActivePairingSession()?.token || '';
      const res = this.peerTransport?.connectWebSocketSignaling(url, token);
      this._setSyncFeedback(res?.ok ? 'Connecting to WebSocket signaling adapter…' : res?.error || '', !res?.ok);
    });

    this.el.btnDisconnectTransport?.addEventListener('click', () => {
      this.peerTransport?.disconnectAll('user');
      this._setSyncFeedback('Peer transport disconnected.', false);
    });

    // Serverless Manual WebRTC SDP Handshake
    this.el.btnCreateOffer?.addEventListener('click', async () => {
      const includeLocalCamera = Boolean(this.el.rtcStreamOptIn?.checked);
      const res = await this.peerTransport?.createManualWebRTCOffer({ includeLocalCamera });
      if (!res?.ok) {
        this._setSyncFeedback(res?.error || 'Failed to create WebRTC offer.', true);
      } else if (this.el.sdpOfferOut) {
        this.el.sdpOfferOut.value = res.offerJson;
        this._setSyncFeedback('SDP Offer created. Paste it on the second device to generate an Answer.', false);
      }
    });

    this.el.btnAcceptOffer?.addEventListener('click', async () => {
      const offerText = this.el.sdpAnswerIn?.value?.trim() || '';
      const includeLocalCamera = Boolean(this.el.rtcStreamOptIn?.checked);
      const res = await this.peerTransport?.acceptManualOfferAndCreateAnswer(offerText, { includeLocalCamera });
      if (!res?.ok) {
        this._setSyncFeedback(res?.error || 'Failed to accept WebRTC offer.', true);
      } else if (this.el.sdpOfferOut) {
        this.el.sdpOfferOut.value = res.answerJson;
        this._setSyncFeedback('SDP Answer generated. Paste it back on the Offerer device and press Apply Answer.', false);
      }
    });

    this.el.btnApplyAnswer?.addEventListener('click', async () => {
      const answerText = this.el.sdpAnswerIn?.value?.trim() || '';
      const res = await this.peerTransport?.applyManualWebRTCAnswer(answerText);
      this._setSyncFeedback(res?.ok ? 'Remote SDP Answer applied — establishing P2P connection…' : res?.error || '', !res?.ok);
    });

    // Explicit Opt-In Live Camera Streaming Controls
    const onStartStream = () => {
      this.modal.open({
        title: 'Start Optional Live Camera Stream',
        message: 'Stream your active local camera feed to the connected paired device? Streaming is never recorded automatically and can be stopped immediately.',
        confirmLabel: 'Start Streaming',
        onConfirm: () => {
          const res = this.peerTransport?.startOutgoingStream({ consentGiven: true });
          if (!res?.ok) this._setSyncFeedback(res?.error || 'Cannot start live stream.', true);
        },
      });
    };
    const onStopStream = () => this.peerTransport?.stopOutgoingStream('user');

    this.el.btnStreamStart?.addEventListener('click', onStartStream);
    this.el.btnStreamStop?.addEventListener('click', onStopStream);
    this.el.camBtnStreamStart?.addEventListener('click', onStartStream);
    this.el.camBtnStreamStop?.addEventListener('click', onStopStream);

    // Offline Sync Queue Controls
    this.el.btnSyncNow?.addEventListener('click', async () => {
      const res = await this.syncManager?.flushQueue();
      this._setSyncFeedback(res?.ok ? `Synchronized ${res.flushed} record(s).` : res?.error || 'Sync waiting for peer connection.', !res?.ok);
    });

    this.el.btnClearQueue?.addEventListener('click', () => {
      this.modal.open({
        title: 'Clear Pending Sync Queue',
        message: 'Delete all pending unsynchronized metadata envelopes from IndexedDB synchronization_queue? Local detection history remains intact.',
        confirmLabel: 'Clear Queue',
        danger: true,
        onConfirm: () => this.syncManager?.clearQueue({ confirmed: true }),
      });
    });

    // Optional Gemini AI Assistant Controls
    this.el.aiForm?.addEventListener('submit', (e) => e.preventDefault());
    this.el.aiBtnSaveCfg?.addEventListener('click', () => {
      this.geminiAssistant?.updateConfig({
        enabled: Boolean(this.el.aiEnabled?.checked),
        proxyUrl: this.el.aiProxyInput?.value || '',
      });
      const keyVal = this.el.aiKeyInput?.value?.trim() || '';
      if (keyVal) {
        this.geminiAssistant?.setSessionApiKey(keyVal);
        if (this.el.aiKeyInput) this.el.aiKeyInput.value = '';
      }
      this._renderGeminiStatus();
    });

    this.el.aiBtnClearKey?.addEventListener('click', () => {
      this.geminiAssistant?.clearSessionApiKey();
      this._renderGeminiStatus();
    });

    this.el.aiBtnAsk?.addEventListener('click', () => {
      const q = this.el.aiQuestionInput?.value || '';
      void this._askGemini(q);
    });

    this.el.aiBtnClearChat?.addEventListener('click', () => {
      this.geminiAssistant?.clearConversation();
      this._renderGeminiChat();
    });
  }

  _setPairFeedback(msg, isError = false) {
    if (!this.el.pairFeedback) return;
    this.el.pairFeedback.hidden = !msg;
    this.el.pairFeedback.className = isError ? 'cam-error-box' : 'cam-info-box';
    this.el.pairFeedback.textContent = msg || '';
  }

  _setSyncFeedback(msg, isError = false) {
    if (!this.el.syncFeedback) return;
    this.el.syncFeedback.hidden = !msg;
    this.el.syncFeedback.className = isError ? 'cam-error-box' : 'cam-info-box';
    this.el.syncFeedback.textContent = msg || '';
  }

  _promptConfirmPairing(request) {
    this.modal.open({
      title: 'Confirm Temporary Device Pairing',
      message: `Pair with "${request.deviceName}" (${request.deviceType}, Code ${request.code})? Pairing enables real-time metadata sync via WebRTC P2P and NEVER activates your camera automatically.`,
      confirmLabel: 'Approve Pairing',
      onConfirm: async () => {
        const res = await this.deviceRegistry?.confirmPairing(request, { confirmed: true });
        if (res?.ok && this.el.pairInput) this.el.pairInput.value = '';
        if (!res?.ok) {
          this._setPairFeedback(res?.error || 'Pairing failed.', true);
          return;
        }
        this._setPairFeedback(`Approved! Connecting to ${res.device.deviceName} via WebRTC P2P…`, false);
        const connRes = await this.peerTransport?.connectToPairingPeer(request.token);
        if (connRes?.ok) {
          this._setPairFeedback(`Paired & connected live to ${res.device.deviceName}!`, false);
        } else {
          this._setPairFeedback(`Paired locally. Could not reach host live (${connRes?.error || 'host QR closed'}).`, true);
        }
      },
    });
  }

  async _askGemini(question) {
    if (!this.geminiAssistant) return;
    if (this.el.aiBtnAsk) this.el.aiBtnAsk.disabled = true;
    if (this.el.aiStatusBadge) this.el.aiStatusBadge.textContent = 'Analyzing…';
    try {
      const selSession = document.getElementById('desk-rep-session-select')?.value || 'all';
      await this.geminiAssistant.ask(question, { sessionId: selSession });
      this._renderGeminiChat();
    } finally {
      if (this.el.aiBtnAsk) this.el.aiBtnAsk.disabled = false;
      this._renderGeminiStatus();
    }
  }

  _renderGeminiStatus() {
    if (!this.geminiAssistant) return;
    const cfg = this.geminiAssistant.getConfig();
    if (this.el.aiEnabled) this.el.aiEnabled.checked = cfg.enabled;
    if (this.el.aiProxyInput && !this.el.aiProxyInput.value && cfg.proxyUrl) {
      this.el.aiProxyInput.value = cfg.proxyUrl;
    }
    if (this.el.aiStatusBadge) {
      this.el.aiStatusBadge.textContent = !cfg.enabled
        ? 'Disabled (Offline Fallback)'
        : cfg.proxyUrl
          ? 'Enabled (Proxy Ready)'
          : cfg.hasSessionKey
            ? 'Enabled (Session Key)'
            : 'Enabled (No Proxy/Key — Fallback)';
    }
  }

  _renderGeminiChat() {
    if (!this.el.aiChatList || !this.el.aiChatEmpty || !this.geminiAssistant) return;
    const conv = this.geminiAssistant.getConversation();
    this.el.aiChatList.replaceChildren();
    this.el.aiChatEmpty.hidden = conv.length > 0;
    this.el.aiChatList.hidden = conv.length === 0;
    for (const turn of conv) {
      const li = document.createElement('li');
      li.className = 'activity-row';
      const badge = turn.sentExternally ? '[External Gemini API — Aggregated Stats Only]' : '[Local Fallback]';
      const warn = turn.warning ? ` (${turn.warning})` : '';
      li.textContent = `Q: ${turn.question} — ${badge}${warn} → ${turn.answer}`;
      this.el.aiChatList.appendChild(li);
    }
  }

  render(state) {
    if (!this._mounted || !state) return;
    const sync = state.sync || {};
    const local = sync.localDevice;

    // Auto-prompt once if an incoming ?pair=... URL was detected on load
    if (sync.pendingIncomingRequest && sync.pendingIncomingRequest.token !== this._promptedIncomingToken) {
      this._promptedIncomingToken = sync.pendingIncomingRequest.token;
      this._promptConfirmPairing(sync.pendingIncomingRequest);
    }

    if (local) {
      if (this.el.localId) this.el.localId.textContent = `${local.deviceId} (${local.deviceType})`;
      if (this.el.localNameInput && document.activeElement !== this.el.localNameInput) {
        this.el.localNameInput.value = local.deviceName || '';
      }
    }

    // Active QR pairing session
    const ses = sync.activePairingSession;
    const hasQr = Boolean(ses);
    if (this.el.qrCanvas) this.el.qrCanvas.hidden = !hasQr;
    if (this.el.qrPlaceholder) this.el.qrPlaceholder.hidden = hasQr;
    if (this.el.btnCopyQr) this.el.btnCopyQr.disabled = !hasQr;
    if (ses && this.el.qrCanvas && ses.qrUrl !== this._lastQrUrl) {
      renderQRToCanvas(this.el.qrCanvas, ses.qrUrl, { pixelSize: 220 });
      this._lastQrUrl = ses.qrUrl;
    }
    if (this.el.qrCodeText) this.el.qrCodeText.textContent = ses ? ses.code : 'Not Generated';
    if (this.el.qrUrlLink) {
      this.el.qrUrlLink.hidden = !hasQr;
      this.el.qrUrlLink.href = ses ? ses.qrUrl : '#';
      this.el.qrUrlLink.textContent = ses ? ses.qrUrl : '';
    }
    if (this.el.qrExpiry) this.el.qrExpiry.textContent = ses ? `Expires ${fmtTime(ses.expiresAtIso)}` : 'Press "Generate QR Code" to create a 5-minute temporary link.';

    // Dual-camera remote stream visibility (supports both native WebRTC video & DataChannel canvas stream)
    const receivingStream = Boolean(sync.incomingStreamActive);
    const viaCanvas = Boolean(sync.incomingViaCanvas);
    const sendingStream = Boolean(sync.outgoingStreamActive);
    if (this.el.phoneVideo) {
      this.el.phoneVideo.hidden = !receivingStream || viaCanvas;
      this.el.phoneVideo.style.display = receivingStream && !viaCanvas ? '' : 'none';
    }
    if (this.el.phoneCanvas) {
      this.el.phoneCanvas.hidden = !receivingStream || !viaCanvas;
      this.el.phoneCanvas.style.display = receivingStream && viaCanvas ? 'block' : 'none';
    }
    if (this.el.phoneEmpty) {
      this.el.phoneEmpty.hidden = receivingStream;
      this.el.phoneEmpty.style.display = receivingStream ? 'none' : '';
    }
    if (this.el.phoneStreamBadge) {
      this.el.phoneStreamBadge.hidden = !receivingStream;
      this.el.phoneStreamBadge.style.display = receivingStream ? '' : 'none';
    }
    if (this.el.camStreamBadge) {
      this.el.camStreamBadge.hidden = !sendingStream;
      this.el.camStreamBadge.style.display = sendingStream ? '' : 'none';
    }
    if (this.el.phoneQuality) {
      const q = sync.connectionQuality || {};
      this.el.phoneQuality.textContent = q.rttMs !== null && q.rttMs !== undefined ? `${q.state} (${q.rttMs}ms RTT)` : q.state || 'Idle';
    }
    if (this.el.phoneLastDet) {
      const latest = (sync.remoteActivity || [])[0];
      this.el.phoneLastDet.textContent = latest ? `${latest.summary} (${fmtTime(latest.receivedAt)})` : 'None yet';
    }

    const canStream = Boolean(state.camera?.active && sync.transportConnected && sync.transportMode?.startsWith('webrtc') && !sendingStream);
    if (this.el.camBtnStreamStart) this.el.camBtnStreamStart.disabled = !canStream;
    if (this.el.camBtnStreamStop) this.el.camBtnStreamStop.disabled = !sendingStream;
    if (this.el.btnStreamStart) this.el.btnStreamStart.disabled = !canStream;
    if (this.el.btnStreamStop) this.el.btnStreamStop.disabled = !sendingStream;

    // Transport & Offline Sync counters
    if (this.el.transportStatus) {
      this.el.transportStatus.textContent = `${sync.transportMode || 'disconnected'} (${sync.transportConnected ? 'Connected' : 'Standby'})`;
    }
    if (this.el.transportQuality) {
      const q = sync.connectionQuality || {};
      this.el.transportQuality.textContent = q.rttMs != null ? `${q.state} · ${q.rttMs}ms RTT` : q.state || 'Idle';
    }
    if (this.el.syncStatusPill) this.el.syncStatusPill.textContent = sync.status || 'Disconnected';
    if (this.el.syncPendingCount) this.el.syncPendingCount.textContent = String(sync.pendingQueueCount ?? 0);
    if (this.el.syncSyncedCount) this.el.syncSyncedCount.textContent = String(sync.syncedCount ?? 0);
    if (this.el.syncConflictsCount) this.el.syncConflictsCount.textContent = String(sync.conflictsResolved ?? 0);

    // Paired Devices List
    if (this.el.peersList && this.el.peersEmpty) {
      const peers = sync.devices || [];
      this.el.peersList.replaceChildren();
      this.el.peersEmpty.hidden = peers.length > 0;
      this.el.peersList.hidden = peers.length === 0;
      for (const peer of peers) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        const row = document.createElement('div');
        row.className = 'row-between';

        const info = document.createElement('span');
        info.textContent = `${peer.deviceName} (${peer.deviceType}) · ${peer.connectionStatus} · Last: ${fmtTime(peer.lastSeen)}`;

        const actions = document.createElement('div');
        actions.className = 'controls-row';

        const btnDisc = document.createElement('button');
        btnDisc.type = 'button';
        btnDisc.className = 'btn';
        btnDisc.textContent = 'Disconnect';
        btnDisc.addEventListener('click', () => void this.deviceRegistry?.disconnectDevice(peer.deviceId));

        const btnRev = document.createElement('button');
        btnRev.type = 'button';
        btnRev.className = 'btn btn--danger';
        btnRev.textContent = 'Revoke';
        btnRev.addEventListener('click', () => {
          this.modal.open({
            title: `Revoke Pairing for "${peer.deviceName}"`,
            message: 'Permanently revoke pairing permissions and disconnect this device? It will require a new QR pairing session to reconnect.',
            confirmLabel: 'Revoke Device',
            danger: true,
            onConfirm: () => this.deviceRegistry?.revokeDevice(peer.deviceId, { confirmed: true }),
          });
        });

        actions.append(btnDisc, btnRev);
        row.append(info, actions);
        li.appendChild(row);
        this.el.peersList.appendChild(li);
      }
    }

    // Remote Detection Activity Feed
    if (this.el.remoteFeedList && this.el.remoteFeedEmpty) {
      const feed = sync.remoteActivity || [];
      this.el.remoteFeedList.replaceChildren();
      this.el.remoteFeedEmpty.hidden = feed.length > 0;
      this.el.remoteFeedList.hidden = feed.length === 0;
      for (const item of feed.slice(0, 15)) {
        const li = document.createElement('li');
        li.className = 'activity-row';
        li.textContent = `[${fmtTime(item.receivedAt)}] ${item.cameraSource} (${item.deviceId}) · ${item.summary}`;
        this.el.remoteFeedList.appendChild(li);
      }
    }

    this._renderGeminiStatus();
  }

  destroy() {
    this._mounted = false;
  }
}
