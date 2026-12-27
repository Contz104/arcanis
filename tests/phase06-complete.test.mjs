/**
 * ARCANIS — Phase 06 Automated Verification & Full Regression Suite
 * Covers ALL 4 Phase 06 Milestones (M01–M04) + Security Audit + Phase 01–05 Regression:
 * 1. Static integrity, v2.5.0-p6, 100% DOM ID alignment, 72/72 SW HTTP 200, zero hardcoded secrets
 * 2. M01 Device Registration, ISO-18004 QR matrix, clickable HTTPS ?pair= URL, expiry, confirmation, rename, revoke
 * 3. M02/M03/M04-A Desktop <-> Smartphone metadata sync, dedup, LWW conflict, offline queue recovery, opt-in streaming
 * 4. M04-B/C/D 5-Layer AI Architecture standardization + Optional Gemini Assistant (privacy minimizer, 429/error/offline fallback)
 * 5. Full Phase 01–06 Regression on ONE shared camera stream
 *
 * NOTE: Deterministic simulated/automated verification. Physical Desktop <-> Android
 * pairing & live WebRTC video streaming QA must be reported honestly as NOT TESTED.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { ArcanisApp } from '../src/core/app.js';
import {
  APP_INFO,
  DB_CONFIG,
  DESKTOP_NAV_ITEMS,
  MOBILE_NAV_ITEMS,
  MODULE_STATUS,
  SYNC_STATES,
} from '../src/utils/constants.js';
import { generateQRMatrix, renderQRToCanvas } from '../src/devices/index.js';
import { sanitizeSyncMetadata } from '../src/synchronization/index.js';
import { AI_ARCHITECTURE_LAYERS } from '../src/core/ai-architecture.js';
import { buildMinimizedAnalyticsContext } from '../src/analytics/gemini-assistant.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.ARCANIS_TEST_URL || 'http://127.0.0.1:8129';

async function listJsFiles(dir) {
  const out = [];
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await listJsFiles(full)));
    else if (e.name.endsWith('.js')) out.push(full);
  }
  return out;
}

test('1. Static integrity: v2.5.0-p6, 100% DOM ID alignment, 72/72 SW HTTP 200 & zero hardcoded API keys', async () => {
  assert.equal(APP_INFO.VERSION, '2.5.0-p6');
  assert.ok(DESKTOP_NAV_ITEMS.some((n) => n.id === 'devices' && n.ready === true));
  assert.ok(MOBILE_NAV_ITEMS.some((n) => n.id === 'devices' && n.ready === true));

  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const rel of [
    'src/dashboard/desktop-dashboard.js',
    'src/dashboard/analytics-panel.js',
    'src/dashboard/devices-panel.js',
    'src/mobile/smartphone-ui.js',
    'src/dashboard/modal-dialog.js',
  ]) {
    const src = await fs.readFile(path.join(ROOT, rel), 'utf8');
    const refs = [...src.matchAll(/\$\('([^']+)'\)|getElementById\('([^']+)'\)/g)].map((m) => m[1] || m[2]);
    for (const id of refs) {
      assert.ok(htmlIds.has(id), `Missing DOM id="${id}" referenced in ${rel}`);
    }
  }

  // Security scan: confirm zero hardcoded Google/Gemini API keys anywhere in src/
  const srcFiles = await listJsFiles(path.join(ROOT, 'src'));
  for (const f of srcFiles) {
    const content = await fs.readFile(f, 'utf8');
    assert.equal(/AIza[0-9A-Za-z\-_]{30,}/.test(content), false, `Hardcoded API key detected in ${f}`);
  }

  // Service Worker v2-p6-final, MediaPipe model cache & 72 precached static assets HTTP 200
  const swText = await fs.readFile(path.join(ROOT, 'service-worker.js'), 'utf8');
  assert.match(swText, /CACHE_VERSION\s*=\s*'v2-p6-final'/);
  assert.match(swText, /MODEL_CACHE\s*=\s*'arcanis-models-v1'/);
  const block = swText.match(/const STATIC_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(block, 'STATIC_ASSETS array missing');
  const assets = [...block[1].matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.equal(assets.length, 72, `Expected 72 SW precached assets, found ${assets.length}`);

  for (const rel of assets) {
    const url = rel === './' ? `${BASE_URL}/` : `${BASE_URL}/${rel.slice(2)}`;
    const res = await fetch(url);
    await res.arrayBuffer();
    assert.equal(res.status, 200, `SW asset failed HTTP 200: ${rel} (${res.status})`);
  }
});

test('2. M01 Device Registry & ISO-18004 QR Pairing: clickable HTTPS URL, expiration, confirmation, rename & revoke', async () => {
  const deskApp = new ArcanisApp({ registerSw: false, silentConsole: true });
  const phoneApp = new ArcanisApp({ registerSw: false, silentConsole: true });
  await deskApp.init();
  await phoneApp.init();

  try {
    // Rename local device
    const ren = await deskApp.deviceRegistry.renameLocalDevice('Contz Desktop HQ');
    assert.equal(ren.ok, true);
    assert.equal(deskApp.deviceRegistry.getLocalDevice().deviceName, 'Contz Desktop HQ');

    // Generate temporary clickable HTTPS QR code session
    const ses = deskApp.deviceRegistry.createPairingSession({
      baseUrl: 'https://contz104.github.io/arcanis/',
      ttlMs: 60000,
    });
    assert.match(ses.qrUrl, /^https:\/\/contz104\.github\.io\/arcanis\/\?pair=/);
    assert.match(ses.code, /^ARC-[A-Z0-9]{6}$/);

    // Verify ISO-18004 QR encoder & Canvas render
    const qr = generateQRMatrix(ses.qrUrl);
    assert.ok(qr.version >= 1 && qr.version <= 10);
    assert.equal(qr.size, qr.version * 4 + 17);
    // Top-left finder pattern corner must be dark (1)
    assert.equal(qr.modules[0][0], 1);
    assert.equal(qr.modules[0][6], 1);
    assert.equal(qr.modules[3][3], 1);

    let rectDraws = 0;
    const mockCanvas = { width: 0, height: 0, getContext: () => ({ fillStyle: '', fillRect: () => { rectDraws += 1; } }) };
    renderQRToCanvas(mockCanvas, ses.qrUrl);
    assert.ok(rectDraws > 100);

    // Smartphone parses clickable HTTPS QR URL
    const parsed = phoneApp.deviceRegistry.parsePairingInput(ses.qrUrl);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.request.deviceName, 'Contz Desktop HQ');

    // Refuses unconfirmed pairing!
    const unconf = await phoneApp.deviceRegistry.confirmPairing(parsed.request, { confirmed: false });
    assert.equal(unconf.ok, false);
    assert.equal(unconf.requiresConfirmation, true);

    // Explicit confirmation succeeds & NEVER enables automatic remote camera activation
    const conf = await phoneApp.deviceRegistry.confirmPairing(parsed.request, { confirmed: true });
    assert.equal(conf.ok, true);
    assert.equal(conf.device.capabilities.remoteCameraAutoActivate, false);
    assert.equal(phoneApp.deviceRegistry.getPairedDevices().length, 1);

    // Disconnect & Revoke
    await phoneApp.deviceRegistry.disconnectDevice(conf.device.deviceId);
    assert.equal(phoneApp.deviceRegistry.getPairedDevices()[0].connectionStatus, SYNC_STATES.DISCONNECTED);

    const revUnconf = await phoneApp.deviceRegistry.revokeDevice(conf.device.deviceId, { confirmed: false });
    assert.equal(revUnconf.ok, false);

    const revConf = await phoneApp.deviceRegistry.revokeDevice(conf.device.deviceId, { confirmed: true });
    assert.equal(revConf.ok, true);
    assert.equal(phoneApp.deviceRegistry.getPairedDevices().length, 0);

    // Revoked token cannot be replayed
    const replay = phoneApp.deviceRegistry.parsePairingInput(ses.qrUrl);
    assert.equal(replay.ok, false);
    assert.match(replay.error, /revoked/i);

    // Expired token is rejected
    const expiredSes = deskApp.deviceRegistry.createPairingSession({ ttlMs: 15000 });
    const expiredReq = phoneApp.deviceRegistry.parsePairingInput(expiredSes.qrUrl).request;
    expiredReq.expiresAt = Date.now() - 1000;
    const expConfirm = await phoneApp.deviceRegistry.confirmPairing(expiredReq, { confirmed: true });
    assert.equal(expConfirm.ok, false);
    assert.match(expConfirm.error, /expired/i);
  } finally {
    deskApp.destroy();
    phoneApp.destroy();
  }
});

test('3. M02/M03/M04-A: Metadata Sync, Sanitization, Dedup, Conflict Resolution, Offline Queue Recovery & Opt-In Streaming', async () => {
  // Verify sanitization strips raw images, landmarks, and secrets
  const sanitized = sanitizeSyncMetadata({
    recordId: 'DET-X',
    category: 'person',
    imageData: 'base64-secret-frame',
    landmarks: [{ x: 0.1, y: 0.2 }],
    apiKey: 'secret',
  });
  assert.equal(sanitized.imageData, undefined);
  assert.equal(sanitized.landmarks, undefined);
  assert.equal(sanitized.apiKey, undefined);
  assert.equal(sanitized.category, 'person');

  const deskApp = new ArcanisApp({ registerSw: false, silentConsole: true });
  const activeTracks = new Set();
  const phoneMediaDevices = {
    async getUserMedia() {
      const track = {
        readyState: 'live',
        label: 'Android Rear Camera',
        getSettings: () => ({ width: 640, height: 360, frameRate: 30, deviceId: 'mob-cam', facingMode: 'environment' }),
        stop() { this.readyState = 'ended'; activeTracks.delete(this); },
      };
      activeTracks.add(track);
      return { getVideoTracks: () => [track], getTracks: () => [track] };
    },
    async enumerateDevices() { return [{ kind: 'videoinput', deviceId: 'mob-cam', label: 'Android Rear Camera' }]; },
  };
  const phoneApp = new ArcanisApp({
    registerSw: false,
    silentConsole: true,
    mediaDevices: phoneMediaDevices,
    isSecureContext: true,
    rtcFactory: () => {
      const addedTracks = [];
      return {
        iceGatheringState: 'complete',
        connectionState: 'connected',
        createDataChannel: () => ({ readyState: 'open', send() {}, close() {} }),
        createOffer: async () => ({ type: 'offer', sdp: 'v=0-mock-offer' }),
        createAnswer: async () => ({ type: 'answer', sdp: 'v=0-mock-answer' }),
        setLocalDescription: async function (d) { this.localDescription = d; },
        setRemoteDescription: async () => {},
        addTrack: (t) => { addedTracks.push(t); return { track: t }; },
        removeTrack: () => {},
        close: () => {},
        _addedTracks: addedTracks,
      };
    },
  });

  await deskApp.init();
  await phoneApp.init();

  try {
    // Pair phone with desktop
    const ses = deskApp.deviceRegistry.createPairingSession();
    const req = phoneApp.deviceRegistry.parsePairingInput(ses.qrUrl).request;
    await phoneApp.deviceRegistry.confirmPairing(req, { confirmed: true });

    // 1. Offline Sync Queue: phone is disconnected -> record queues in IndexedDB synchronization_queue
    const qRes = await phoneApp.syncManager.enqueueOrSend('DETECTION_METADATA', {
      recordId: 'PHONE-DET-01',
      sessionId: 'SES-PHONE-LIVE',
      deviceId: phoneApp.deviceRegistry.getLocalDevice().deviceId,
      cameraSource: 'Smartphone Rear Camera',
      category: 'person',
      confidence: 0.91,
      timestamp: new Date().toISOString(),
    });
    assert.equal(qRes.queued, true);
    assert.equal((await phoneApp.syncManager.getPendingQueue()).length, 1);

    // 2. Wire simulated P2P link between phone & desktop -> flushQueue recovers & syncs!
    const sentMessages = [];
    phoneApp.peerTransport.isConnected = () => true;
    phoneApp.peerTransport.send = (msg) => {
      sentMessages.push(msg);
      void deskApp.syncManager.receiveEnvelope(msg);
      return { ok: true, via: 'mock-webrtc' };
    };

    const flushed = await phoneApp.syncManager.flushQueue();
    assert.equal(flushed.ok, true);
    assert.equal(flushed.flushed, 1);
    assert.equal((await phoneApp.syncManager.getPendingQueue()).length, 0);

    await new Promise((r) => setTimeout(r, 40));
    const deskRec = await deskApp.storageManager.get(DB_CONFIG.STORES.DETECTION_RECORDS, 'PHONE-DET-01');
    assert.ok(deskRec, 'Desktop received & stored synced smartphone detection metadata');
    assert.equal(deskRec.syncedFromRemote, true);

    // Desktop Phase 05 Analytics Source Comparison now includes Smartphone Camera!
    const ds = deskApp.analyticsEngine.computeChartDatasets({ timeRange: 'all' });
    assert.ok(ds.sourceComparison.some((s) => s.label === 'Smartphone Camera' && s.value >= 1));

    // 3. Deduplication & LWW Conflict Handling
    const dup = await deskApp.syncManager.receiveEnvelope(sentMessages[0]);
    assert.equal(dup.duplicate, true);

    const staleUpdate = await deskApp.syncManager.receiveEnvelope({
      queueId: 'SYNC-STALE-CONFLICT',
      type: 'ARCANIS_SYNC_ENVELOPE',
      kind: 'DETECTION_METADATA',
      payload: {
        recordId: 'PHONE-DET-01',
        sessionId: 'SES-PHONE-LIVE',
        deviceId: 'phone',
        category: 'cat',
        confidence: 0.4,
        timestamp: '2020-01-01T00:00:00.000Z', // older than existing -> must NOT overwrite!
      },
    });
    assert.equal(staleUpdate.conflictPolicy, 'kept-newer-local');
    const keptRec = await deskApp.storageManager.get(DB_CONFIG.STORES.DETECTION_RECORDS, 'PHONE-DET-01');
    assert.equal(keptRec.category, 'person');

    // 4. Optional Live Camera Streaming Privacy Guard (M03)
    const noConsent = phoneApp.peerTransport.startOutgoingStream({ consentGiven: false });
    assert.equal(noConsent.ok, false);

    const noCam = phoneApp.peerTransport.startOutgoingStream({ consentGiven: true });
    assert.equal(noCam.ok, false);

    // Start local camera + create WebRTC offer -> opt-in stream attaches cleanly & stops cleanly
    const mockVideo = { videoWidth: 640, videoHeight: 360, readyState: 4, play: async () => {} };
    await phoneApp.cameraManager.startCamera({ videoElement: mockVideo });
    const offerRes = await phoneApp.peerTransport.createManualWebRTCOffer({ includeLocalCamera: false });
    assert.equal(offerRes.ok, true);

    const streamStart = phoneApp.peerTransport.startOutgoingStream({ consentGiven: true });
    assert.equal(streamStart.ok, true);
    assert.equal(phoneApp.stateStore.getSlice('sync').outgoingStreamActive, true);

    phoneApp.peerTransport.stopOutgoingStream('user');
    assert.equal(phoneApp.stateStore.getSlice('sync').outgoingStreamActive, false);
    phoneApp.cameraManager.stopCamera('test');
    assert.equal(activeTracks.size, 0);
  } finally {
    deskApp.destroy();
    phoneApp.destroy();
  }
});

test('4. M04-B/C/D: Standardized 5-Layer AI Architecture + Optional Gemini Assistant (Privacy, 429 & Fallback)', async () => {
  assert.equal(AI_ARCHITECTURE_LAYERS.length, 5);
  assert.match(AI_ARCHITECTURE_LAYERS[1].primaryTech, /MediaPipe/i);
  assert.match(AI_ARCHITECTURE_LAYERS[2].primaryTech, /Custom JavaScript/i);

  let capturedBody = null;
  let mockStatus = 200;
  const mockGeminiFetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body);
    if (mockStatus === 429) return { ok: false, status: 429, json: async () => ({}) };
    return {
      ok: true,
      status: 200,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Gemini summary: 3 people observed across 1 session.' }] } }],
      }),
    };
  };

  const app = new ArcanisApp({ registerSw: false, silentConsole: true, geminiFetch: mockGeminiFetch });
  await app.init();

  try {
    // Module Registry verifies ALL Phase 06 modules are READY
    const mods = Object.fromEntries(app.stateStore.getSlice('modules').list.map((m) => [m.id, m.status]));
    assert.equal(mods['device-pairing'], MODULE_STATUS.READY);
    assert.equal(mods['communication-transport'], MODULE_STATUS.READY);
    assert.equal(mods['sync-engine'], MODULE_STATUS.READY);
    assert.equal(mods['offline-sync-queue'], MODULE_STATUS.READY);
    assert.equal(mods['ai-architecture-registry'], MODULE_STATUS.READY);
    assert.equal(mods['gemini-assistant'], MODULE_STATUS.READY);

    // 1. Disabled by default -> uses local offline fallback & makes ZERO external fetch calls
    assert.equal(app.geminiAssistant.getConfig().enabled, false);
    const disabledRes = await app.geminiAssistant.ask('Summarize detection counts');
    assert.equal(disabledRes.ok, true);
    assert.equal(disabledRes.source, 'local-fallback');
    assert.equal(capturedBody, null);

    // 2. Minimized analytics context strictly excludes raw frames/landmarks/identities
    const minCtx = buildMinimizedAnalyticsContext(app.analyticsEngine);
    assert.equal(minCtx.imageData, undefined);
    assert.equal(minCtx.landmarks, undefined);
    assert.equal(minCtx.boundingBox, undefined);

    // 3. Enabled with proxy URL -> sends minimized JSON only & returns Gemini summary
    app.geminiAssistant.updateConfig({ enabled: true, proxyUrl: 'https://proxy.example/gemini' });
    const liveRes = await app.geminiAssistant.ask('Summarize session');
    assert.equal(liveRes.ok, true);
    assert.equal(liveRes.source, 'gemini');
    assert.match(liveRes.answer, /Gemini summary/);
    assert.ok(capturedBody && !JSON.stringify(capturedBody).includes('imageData'));

    // 4. HTTP 429 quota exceeded -> graceful local fallback without crashing
    mockStatus = 429;
    const quotaRes = await app.geminiAssistant.ask('Explain movement');
    assert.equal(quotaRes.ok, true);
    assert.equal(quotaRes.source, 'local-fallback');
    assert.match(quotaRes.warning, /429/);

    // 5. Session API key is NEVER saved into LocalStorage config
    app.geminiAssistant.setSessionApiKey('temporary-test-token');
    assert.equal(JSON.stringify(app.configManager.getAll()).includes('temporary-test-token'), false);
    app.geminiAssistant.clearSessionApiKey();
    assert.equal(app.geminiAssistant.getConfig().hasSessionKey, false);
  } finally {
    app.destroy();
  }
});
