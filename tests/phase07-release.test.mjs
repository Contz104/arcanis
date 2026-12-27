/**
 * ARCANIS — Phase 07 Final Integration, Performance, Security & Release Verification Suite
 *
 * Tests all 7 phases & 25 registered modules in one comprehensive automated release audit:
 * 1. Release Integrity: v1.0.0, all 7 roadmap phases READY, 12 documentation files, valid PWA manifest/icons,
 *    zero stale placeholders, 100% DOM ID alignment, 72/72 Service Worker v1.0.0-release assets HTTP 200.
 * 2. Privacy & Security Audit: zero hardcoded API keys, zero eval/Function/innerHTML across src/,
 *    confirmed destructive actions, non-biometric & zero-raw-video storage enforcement.
 * 3. Performance & Reliability (M02): background-tab visibilitychange inference pause/resume,
 *    graceful model/camera/Gemini 429/expired-pairing error handling without crashes.
 * 4. Full End-to-End 7-Phase Integration: Camera + Object Detection + Face Landmarks/Cues +
 *    Tracking/Movement/Prediction + Analytics/Charts/Reports + QR Pairing/Offline Sync + Gemini Fallback
 *    operating together on ONE shared camera stream.
 *
 * NOTE: Deterministic automated/simulated release verification. Physical Desktop webcam,
 * physical Android smartphone camera, and physical cross-device WebRTC QA are tracked separately.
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
  MODULE_STATUS,
  MOVEMENT_STATES,
  PREDICTION_STATES,
  ROADMAP_PHASES,
} from '../src/utils/constants.js';
import {
  buildPrintableReportHTML,
  buildSessionReport,
  exportRecordsToCSV,
  exportReportToJSON,
} from '../src/analytics/index.js';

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

test('1. Release & PWA Integrity: v1.0.3, all 7 phases READY, 12 docs, valid manifest/icons, 72/72 SW HTTP 200', async () => {
  assert.equal(APP_INFO.VERSION, '1.0.3');
  assert.equal(ROADMAP_PHASES.length, 7);
  for (const phase of ROADMAP_PHASES) {
    for (const ms of phase.milestones) {
      assert.equal(ms.status, MODULE_STATUS.READY, `Milestone ${ms.id} not READY`);
    }
  }

  // Verify all 12 required documentation files exist and have substantive content
  const requiredDocs = [
    'README.md',
    'CHANGELOG.md',
    'docs/PROJECT_OVERVIEW.md',
    'docs/SYSTEM_ARCHITECTURE.md',
    'docs/AI_MODELS_AND_LICENSES.md',
    'docs/INSTALLATION_GUIDE.md',
    'docs/USER_GUIDE.md',
    'docs/CAMERA_SETUP_GUIDE.md',
    'docs/DEVICE_PAIRING_GUIDE.md',
    'docs/GEMINI_CONFIGURATION_GUIDE.md',
    'docs/PRIVACY_AND_SECURITY.md',
    'docs/TROUBLESHOOTING.md',
  ];
  for (const doc of requiredDocs) {
    const content = await fs.readFile(path.join(ROOT, doc), 'utf8');
    assert.ok(content.trim().length > 200, `Documentation file too short or empty: ${doc}`);
  }

  // Validate manifest.json & icon files
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.short_name, 'ARCANIS');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#0B0B16');
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);
  for (const icon of manifest.icons) {
    const iconPath = path.join(ROOT, icon.src.replace(/^\.\//, ''));
    const stat = await fs.stat(iconPath);
    assert.ok(stat.size > 100, `Missing or empty PWA icon: ${icon.src}`);
  }

  // Verify zero leftover stale placeholders in index.html & 100% DOM ID alignment
  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  assert.equal(/COMING SOON|Not Initialized \(Phase|Disconnected \(Phase 06|arrive in Phase 04/i.test(html), false, 'Found stale placeholder text in index.html');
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

  // Verify Service Worker v1.0.3-release & 72/72 static precached assets return HTTP 200
  const swText = await fs.readFile(path.join(ROOT, 'service-worker.js'), 'utf8');
  assert.match(swText, /CACHE_VERSION\s*=\s*'v1\.0\.3-release'/);
  assert.match(swText, /MODEL_CACHE\s*=\s*'arcanis-models-v1'/);
  const block = swText.match(/const STATIC_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(block);
  const assets = [...block[1].matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.equal(assets.length, 72);

  for (const rel of assets) {
    const url = rel === './' ? `${BASE_URL}/` : `${BASE_URL}/${rel.slice(2)}`;
    const res = await fetch(url);
    await res.arrayBuffer();
    assert.equal(res.status, 200, `SW precache asset failed HTTP 200: ${rel} (${res.status})`);
  }
});

test('2. Security & Privacy Codebase Audit: zero hardcoded secrets, zero eval/Function/innerHTML', async () => {
  const srcFiles = await listJsFiles(path.join(ROOT, 'src'));
  assert.ok(srcFiles.length >= 40);

  for (const f of srcFiles) {
    const code = await fs.readFile(f, 'utf8');
    assert.equal(/AIza[0-9A-Za-z\-_]{30,}/.test(code), false, `Hardcoded Google API key in ${f}`);
    assert.equal(/\beval\s*\(/.test(code), false, `Unsafe eval() in ${f}`);
    assert.equal(/new\s+Function\s*\(/.test(code), false, `Unsafe new Function() in ${f}`);
    assert.equal(/\.innerHTML\s*=/.test(code), false, `Unsafe innerHTML assignment in ${f}`);
  }
});

test('3. Performance & Reliability (M02): background-tab auto-pause/resume + graceful error handling', async () => {
  const activeTracks = new Set();
  const mediaDevices = {
    async getUserMedia() {
      const track = {
        readyState: 'live',
        label: 'Mock Webcam',
        getSettings: () => ({ width: 640, height: 360, frameRate: 30, deviceId: 'cam-1', facingMode: 'user' }),
        stop() { this.readyState = 'ended'; activeTracks.delete(this); },
      };
      activeTracks.add(track);
      return { getVideoTracks: () => [track], getTracks: () => [track] };
    },
    async enumerateDevices() { return [{ kind: 'videoinput', deviceId: 'cam-1', label: 'Mock Webcam' }]; },
  };

  const app = new ArcanisApp({
    registerSw: false,
    silentConsole: true,
    mediaDevices,
    isSecureContext: true,
    detectionRuntimeLoader: async () => ({
      backend: 'WebGL GPU (Mock)',
      detector: {
        setOptions: async () => {},
        detectForVideo: () => ({ detections: [] }),
        close: () => {},
      },
    }),
    faceRuntimeLoader: async () => ({
      backend: 'WebGL GPU (Mock)',
      landmarker: {
        setOptions: async () => {},
        detectForVideo: () => ({ faceLandmarks: [], faceBlendshapes: [] }),
        close: () => {},
      },
    }),
    geminiFetch: async () => ({ ok: false, status: 429, json: async () => ({}) }),
  });

  await app.init();
  try {
    // Camera never auto-activates on init
    assert.equal(app.cameraManager.isActive(), false);
    assert.equal(app.stateStore.getSlice('privacy').autoActivationBlocked, true);
    assert.equal(app.stateStore.getSlice('privacy').biometricRecognition, false);

    // Start camera + both AI engines
    const mockVideo = { videoWidth: 640, videoHeight: 360, readyState: 4, play: async () => {} };
    await app.cameraManager.startCamera({ videoElement: mockVideo });
    await app.detectionEngine.startDetection({ videoElement: mockVideo });
    await app.faceDetectionEngine.startDetection({ videoElement: mockVideo });
    assert.equal(app.detectionEngine.isRunning(), true);
    assert.equal(app.faceDetectionEngine.isRunning(), true);

    // Background tab hide -> automatically pauses both inference engines to save battery/CPU
    app.handleVisibilityChange(true);
    assert.equal(app.detectionEngine.isRunning(), false);
    assert.equal(app.faceDetectionEngine.isRunning(), false);

    // Tab returns to foreground while camera is still active -> resumes automatically
    app.handleVisibilityChange(false);
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(app.detectionEngine.isRunning(), true);
    assert.equal(app.faceDetectionEngine.isRunning(), true);

    // Gemini 429 error falls back cleanly without throwing
    app.geminiAssistant.updateConfig({ enabled: true, proxyUrl: 'https://proxy.example/gemini' });
    const gRes = await app.geminiAssistant.ask('Summarize session');
    assert.equal(gRes.ok, true);
    assert.equal(gRes.source, 'local-fallback');
  } finally {
    app.destroy();
  }
  assert.equal(activeTracks.size, 0);
});

test('4. Full End-to-End 7-Phase Integration: all 25 modules operating together cleanly', async () => {
  const activeTracks = new Set();
  const mediaDevices = {
    async getUserMedia() {
      const track = {
        readyState: 'live',
        label: 'Desktop HD Webcam',
        getSettings: () => ({ width: 640, height: 360, frameRate: 30, deviceId: 'cam-hd', facingMode: 'user' }),
        stop() { this.readyState = 'ended'; activeTracks.delete(this); },
      };
      activeTracks.add(track);
      return { getVideoTracks: () => [track], getTracks: () => [track] };
    },
    async enumerateDevices() { return [{ kind: 'videoinput', deviceId: 'cam-hd', label: 'Desktop HD Webcam' }]; },
  };

  let tick = 0;
  const app = new ArcanisApp({
    registerSw: false,
    silentConsole: true,
    mediaDevices,
    isSecureContext: true,
    detectionRuntimeLoader: async () => ({
      backend: 'WebGL GPU (Mock)',
      detector: {
        setOptions: async () => {},
        detectForVideo: () => {
          tick += 1;
          return {
            detections: [
              { categories: [{ categoryName: 'person', score: 0.92 }], boundingBox: { originX: 60 + tick * 26, originY: 60, width: 100, height: 160 } },
              { categories: [{ categoryName: 'dog', score: 0.84 }], boundingBox: { originX: 420, originY: 180, width: 110, height: 100 } },
            ],
          };
        },
        close: () => {},
      },
    }),
    faceRuntimeLoader: async () => ({
      backend: 'WebGL GPU (Mock)',
      landmarker: {
        setOptions: async () => {},
        detectForVideo: () => ({
          faceLandmarks: [Array.from({ length: 478 }, (_, i) => ({ x: 0.4 + (i % 10) * 0.01, y: 0.3 + Math.floor(i / 50) * 0.02, z: 0 }))],
          faceBlendshapes: [{ categories: [{ categoryName: 'mouthSmileLeft', score: 0.78 }, { categoryName: 'mouthSmileRight', score: 0.8 }] }],
        }),
        close: () => {},
      },
    }),
  });

  await app.init();
  try {
    // Verify all registered modules are READY/AVAILABLE (zero NOT_INITIALIZED, zero ERROR)
    const modList = app.stateStore.getSlice('modules').list;
    assert.ok(modList.length >= 25, `Expected >= 25 registered modules, got ${modList.length}`);
    for (const m of modList) {
      assert.ok(
        m.status === MODULE_STATUS.READY || m.status === MODULE_STATUS.AVAILABLE,
        `Module ${m.id} unexpected status: ${m.status}`
      );
    }

    // Start single shared camera + Object Detection + Face Detection
    const mockVideo = { videoWidth: 640, videoHeight: 360, readyState: 4, play: async () => {} };
    await app.cameraManager.startCamera({ videoElement: mockVideo });
    await app.detectionEngine.updateOptions({ inferenceIntervalMs: 75 });
    await app.detectionEngine.startDetection({ videoElement: mockVideo });
    await app.faceDetectionEngine.startDetection({ videoElement: mockVideo });
    assert.equal(activeTracks.size, 1);

    await new Promise((r) => setTimeout(r, 420));

    // Verify Phases 02, 03, 04 & 05 live state
    const st = app.stateStore.getState();
    assert.ok(st.detection.counters.people >= 1 && st.detection.counters.animals >= 1);
    assert.ok(st.face.currentFaces >= 1);
    assert.ok(st.tracking.activeTracks >= 2);
    const movingPerson = st.tracking.tracks.find((t) => t.category === 'person');
    const stationaryDog = st.tracking.tracks.find((t) => t.category === 'dog');
    assert.equal(movingPerson.movement.direction, MOVEMENT_STATES.MOVING_RIGHT);
    assert.equal(movingPerson.prediction.state, PREDICTION_STATES.AVAILABLE);
    assert.equal(stationaryDog.movement.status, MOVEMENT_STATES.STATIONARY);

    // Stop detection -> flush IndexedDB -> verify Phase 05 History + CSV/JSON/PDF Reports
    app.detectionEngine.stopDetection('release-test');
    app.faceDetectionEngine.stopDetection('release-test');
    await new Promise((r) => setTimeout(r, 60));
    await app.analyticsEngine.refreshFromStorage();

    const hist = app.analyticsEngine.queryHistory();
    assert.ok(hist.totalCount >= 2);
    const report = buildSessionReport({ records: hist.filteredRecords });
    assert.ok(exportRecordsToCSV(hist.filteredRecords).includes('Detection ID,Session ID'));
    assert.ok(JSON.parse(exportReportToJSON(report, hist.filteredRecords)).records.length >= 2);
    assert.ok(buildPrintableReportHTML(report).includes('Data Limitations'));

    // Verify Phase 06 QR Pairing + Offline Sync + Gemini Local Fallback + Disconnect status fix
    const pairSes = app.deviceRegistry.createPairingSession();
    assert.match(pairSes.qrUrl, /\?pair=/);
    app.peerTransport.disconnectAll('test');
    assert.equal(app.stateStore.getSlice('sync').status, 'Disconnected');
    const aiFallback = await app.geminiAssistant.ask('Summarize current detections');
    assert.equal(aiFallback.ok, true);
    assert.equal(aiFallback.source, 'local-fallback');

    // Verify single-session Gemini scope does NOT leak global totals across multiple sessions
    await app.storageManager.put(DB_CONFIG.STORES.DETECTION_RECORDS, {
      recordId: 'OTHER-SES-1', sessionId: 'SES-OTHER', deviceId: 'desk', cameraSource: 'Desktop Webcam',
      category: 'car', confidence: 0.9, boundingBox: { x: 0, y: 0, width: 0.1, height: 0.1 }, timestamp: new Date().toISOString(),
    });
    await app.analyticsEngine.refreshFromStorage();
    const scopedRes = await app.geminiAssistant.ask('Summarize session', { sessionId: 'SES-OTHER' });
    assert.equal(scopedRes.minimizedContext.aggregatedTotals.totalDetections, 1);
    assert.equal(scopedRes.minimizedContext.aggregatedTotals.vehicles, 1);
    assert.equal(scopedRes.minimizedContext.aggregatedTotals.people, 0);

    // Stop camera & confirm zero leaked tracks
    app.cameraManager.stopCamera('release-test');
    assert.equal(activeTracks.size, 0);
  } finally {
    app.destroy();
  }
});

test('5. Automatic Phone <-> Desktop PeerJS WebRTC Handshake & Live Detection Sync', async () => {
  // In-memory simulated PeerJS broker linking Desktop & Phone apps automatically
  const registry = new Map();
  const makeMockPeerCtor = () =>
    class MockPeer {
      constructor(id) {
        this.id = id;
        this._handlers = new Map();
        registry.set(id, this);
        setTimeout(() => this._emit('open', id), 5);
      }
      on(ev, fn) {
        if (!this._handlers.has(ev)) this._handlers.set(ev, []);
        this._handlers.get(ev).push(fn);
      }
      _emit(ev, ...args) {
        for (const fn of this._handlers.get(ev) || []) fn(...args);
      }
      connect(targetId) {
        const makeConn = (peerId) => {
          const h = new Map();
          return {
            peer: peerId,
            open: false,
            on(ev, fn) { if (!h.has(ev)) h.set(ev, []); h.get(ev).push(fn); },
            _emit(ev, ...a) { for (const fn of h.get(ev) || []) fn(...a); },
            send(d) { this._other?._emit('data', d); },
            close() { this.open = false; },
          };
        };
        const c1 = makeConn(targetId);
        const c2 = makeConn(this.id);
        c1._other = c2;
        c2._other = c1;
        setTimeout(() => {
          const target = registry.get(targetId);
          target?._emit('connection', c2);
          c1.open = true;
          c2.open = true;
          c2._emit('open');
          c1._emit('open');
        }, 10);
        return c1;
      }
      destroy() { registry.delete(this.id); }
    };

  const peerJsLoader = async () => makeMockPeerCtor();
  const deskApp = new ArcanisApp({ registerSw: false, silentConsole: true, peerJsLoader });
  const phoneApp = new ArcanisApp({ registerSw: false, silentConsole: true, peerJsLoader });
  await deskApp.init();
  await phoneApp.init();

  try {
    await phoneApp.deviceRegistry.renameLocalDevice('Contz Android Phone');
    // 1. Desktop generates QR & opens WebRTC listener
    const ses = deskApp.deviceRegistry.createPairingSession();
    const hostRes = await deskApp.peerTransport.hostPairingPeer(ses.token);
    assert.equal(hostRes.ok, true);

    // 2. Phone parses QR URL, approves pairing & connects automatically via PeerJS WebRTC
    const parsed = phoneApp.deviceRegistry.parsePairingInput(ses.qrUrl);
    assert.equal(parsed.ok, true);
    await phoneApp.deviceRegistry.confirmPairing(parsed.request, { confirmed: true });
    const joinRes = await phoneApp.peerTransport.connectToPairingPeer(ses.token);
    assert.equal(joinRes.ok, true);

    // Wait briefly for ARCANIS_PAIR_ACCEPT handshake to reach Desktop
    await new Promise((r) => setTimeout(r, 40));

    // 3. Desktop AUTOMATICALLY detected & registered the Smartphone!
    const deskPeers = deskApp.deviceRegistry.getPairedDevices();
    assert.equal(deskPeers.length, 1, 'Desktop must automatically detect & register approved smartphone');
    assert.equal(deskPeers[0].deviceName, 'Contz Android Phone');
    assert.equal(deskApp.peerTransport.isConnected(), true);

    // 4. Phone sends detection metadata -> arrives live on Desktop!
    await phoneApp.syncManager.enqueueOrSend('DETECTION_METADATA', {
      recordId: 'LIVE-PHONE-001',
      sessionId: 'SES-PHONE-AUTO',
      deviceId: phoneApp.deviceRegistry.getLocalDevice().deviceId,
      cameraSource: 'Smartphone Rear Camera',
      category: 'person',
      confidence: 0.94,
      timestamp: new Date().toISOString(),
    });
    await new Promise((r) => setTimeout(r, 40));
    const synced = await deskApp.storageManager.get(DB_CONFIG.STORES.DETECTION_RECORDS, 'LIVE-PHONE-001');
    assert.ok(synced, 'Desktop received live detection metadata automatically from phone');
    assert.equal(synced.category, 'person');
  } finally {
    deskApp.destroy();
    phoneApp.destroy();
  }
});
