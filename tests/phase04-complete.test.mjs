/**
 * ARCANIS — Phase 04 Automated Verification & Full Regression Suite
 * Covers ALL 4 Phase 04 Milestones (M01–M04) + Camera Standby [hidden] Fix
 * + Phase 01, Phase 02 & Phase 03 Operational Integrity.
 *
 * NOTE: These are deterministic simulated/synthetic unit & integration tests.
 * Physical desktop webcam & physical Android camera QA must be reported separately.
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
  EVENTS,
  MODULE_STATUS,
  MOVEMENT_STATES,
  PREDICTION_STATES,
  TRACKING_STATES,
} from '../src/utils/constants.js';
import {
  ObjectTrackingEngine,
  TrackingOverlayRenderer,
  computeIoU,
} from '../src/tracking/index.js';
import { MovementAnalysisEngine } from '../src/movement/index.js';
import { TrajectoryPredictionEngine } from '../src/prediction/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.ARCANIS_TEST_URL || 'http://127.0.0.1:8128';

function createMockCanvasCtx() {
  const ops = [];
  return {
    ops,
    canvas: { width: 640, height: 360 },
    save() { ops.push('save'); },
    restore() { ops.push('restore'); },
    clearRect() { ops.push('clearRect'); },
    setLineDash(d) { ops.push(`dash:${d.join(',')}`); },
    beginPath() { ops.push('beginPath'); },
    moveTo(x, y) { ops.push(`moveTo:${Math.round(x)},${Math.round(y)}`); },
    lineTo(x, y) { ops.push(`lineTo:${Math.round(x)},${Math.round(y)}`); },
    closePath() { ops.push('closePath'); },
    stroke() { ops.push('stroke'); },
    fill() { ops.push('fill'); },
    arc(x, y, r) { ops.push(`arc:${Math.round(x)},${Math.round(y)},${Math.round(r)}`); },
    strokeRect() { ops.push('strokeRect'); },
    fillRect() { ops.push('fillRect'); },
    measureText(t) { return { width: String(t).length * 7 }; },
    fillText(t) { ops.push(`text:${t}`); },
  };
}

function createFakeCameraEnv() {
  const activeTracks = new Set();
  const makeTrack = () => {
    const t = {
      readyState: 'live',
      label: 'Mock Webcam',
      getSettings: () => ({ width: 640, height: 360, frameRate: 30, deviceId: 'cam-1', facingMode: 'user' }),
      stop() {
        this.readyState = 'ended';
        activeTracks.delete(this);
      },
    };
    activeTracks.add(t);
    return t;
  };
  const mediaDevices = {
    async getUserMedia() {
      const track = makeTrack();
      return {
        getVideoTracks: () => [track],
        getTracks: () => [track],
      };
    },
    async enumerateDevices() {
      return [{ kind: 'videoinput', deviceId: 'cam-1', label: 'Mock Webcam' }];
    },
  };
  return { mediaDevices, activeTracks };
}

test('1. Static integrity: v2.3.0-p4, [hidden] CSS fix, DOM IDs, and 100% SW precache HTTP 200', async () => {
  assert.equal(APP_INFO.VERSION, '2.3.0-p4');
  assert.ok(DESKTOP_NAV_ITEMS.some((n) => n.id === 'tracking' && n.ready === true));

  // Verify the Camera Standby bug fix: global [hidden] { display: none !important; }
  const baseCss = await fs.readFile(path.join(ROOT, 'styles/base.css'), 'utf8');
  assert.match(baseCss, /\[hidden\]\s*\{\s*display:\s*none\s*!important;/);

  // Verify every Desktop & Mobile DOM ID referenced in controllers exists in index.html
  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const rel of ['src/dashboard/desktop-dashboard.js', 'src/mobile/smartphone-ui.js', 'src/dashboard/modal-dialog.js']) {
    const src = await fs.readFile(path.join(ROOT, rel), 'utf8');
    const refs = [...src.matchAll(/\$\('([^']+)'\)|getElementById\('([^']+)'\)/g)].map((m) => m[1] || m[2]);
    for (const id of refs) {
      assert.ok(htmlIds.has(id), `Missing DOM id="${id}" referenced in ${rel}`);
    }
  }

  // Verify Service Worker cache version & every precached asset returns HTTP 200
  const swText = await fs.readFile(path.join(ROOT, 'service-worker.js'), 'utf8');
  assert.match(swText, /CACHE_VERSION\s*=\s*'v2-p4-final'/);
  const assetMatches = [...swText.matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.ok(assetMatches.length >= 60, `Expected >= 60 SW assets, found ${assetMatches.length}`);

  for (const rel of assetMatches) {
    const url = rel === './' ? `${BASE_URL}/` : `${BASE_URL}/${rel.slice(2)}`;
    const res = await fetch(url);
    await res.arrayBuffer();
    assert.equal(res.status, 200, `SW precache asset failed HTTP 200: ${rel} (${res.status})`);
  }
});

test('2. M01 & M02: Single & Multi-Object Tracking, ID Continuity, Loss, Expiration, Stationary & Direction Changes', () => {
  const movementAnalyzer = new MovementAnalysisEngine();
  const trajectoryPredictor = new TrajectoryPredictionEngine();
  const events = [];
  const state = { device: { deviceId: 'dev-test' }, tracking: {} };
  const fakeStore = {
    getSlice: (k) => state[k],
    updateSlice: (k, p) => { state[k] = { ...state[k], ...p }; },
  };
  const fakeBus = {
    on: () => () => {},
    emit: (name, payload) => events.push({ name, payload }),
  };

  const tracker = new ObjectTrackingEngine({
    movementAnalyzer,
    trajectoryPredictor,
    stateStore: fakeStore,
    eventBus: fakeBus,
  });

  // Verify IoU helper
  assert.equal(computeIoU({ x: 0, y: 0, width: 0.2, height: 0.2 }, { x: 0, y: 0, width: 0.2, height: 0.2 }), 1);
  assert.equal(computeIoU({ x: 0, y: 0, width: 0.1, height: 0.1 }, { x: 0.5, y: 0.5, width: 0.1, height: 0.1 }), 0);

  const dims = { width: 640, height: 360 };
  const t0 = 10000;

  // Frame 1: Two simultaneous objects — a moving person (left->right) + a stationary dog
  let res = tracker.processFrame({
    sessionId: 'SES-TEST-1',
    cameraSource: 'Desktop Webcam',
    frameDimensions: dims,
    timestampMs: t0,
    detections: [
      { detectionId: 'PER-1', category: 'person', displayLabel: 'Person', group: 'people', confidence: 0.9, boundingBox: { x: 0.10, y: 0.20, width: 0.14, height: 0.30 } },
      { detectionId: 'ANI-1', category: 'dog', displayLabel: 'Dog', group: 'animals', confidence: 0.85, boundingBox: { x: 0.65, y: 0.50, width: 0.15, height: 0.20 } },
    ],
  });
  assert.equal(res.tracks.length, 2);
  const personId = res.tracks.find((t) => t.category === 'person').trackingId;
  const dogId = res.tracks.find((t) => t.category === 'dog').trackingId;
  assert.notEqual(personId, dogId);
  // Frame 1 must report Insufficient Tracking Data for prediction (never fabricate!)
  assert.equal(res.tracks[0].prediction.state, PREDICTION_STATES.INSUFFICIENT_DATA);
  assert.equal(res.tracks[0].prediction.points.length, 0);

  // Frames 2–4: Person moves steadily right; Dog has tiny 0.002 jitter (must remain Stationary!)
  for (let i = 1; i <= 3; i++) {
    res = tracker.processFrame({
      sessionId: 'SES-TEST-1',
      cameraSource: 'Desktop Webcam',
      frameDimensions: dims,
      timestampMs: t0 + i * 250,
      detections: [
        { detectionId: `PER-${i + 1}`, category: 'person', displayLabel: 'Person', group: 'people', confidence: 0.91, boundingBox: { x: 0.10 + i * 0.06, y: 0.20, width: 0.14, height: 0.30 } },
        { detectionId: `ANI-${i + 1}`, category: 'dog', displayLabel: 'Dog', group: 'animals', confidence: 0.84, boundingBox: { x: 0.65 + (i % 2) * 0.002, y: 0.50, width: 0.15, height: 0.20 } },
      ],
    });
  }

  const personTrk = res.tracks.find((t) => t.trackingId === personId);
  const dogTrk = res.tracks.find((t) => t.trackingId === dogId);
  assert.ok(personTrk, 'Person maintained same Tracking ID across frames');
  assert.ok(dogTrk, 'Dog maintained same Tracking ID across frames');
  assert.equal(personTrk.status, TRACKING_STATES.ACTIVE);
  assert.equal(personTrk.movement.direction, MOVEMENT_STATES.MOVING_RIGHT);
  assert.ok(personTrk.movement.speedPxPerSec > 50, 'Expected positive image-space px/s rate');
  assert.equal(personTrk.movement.speedUnit, 'px/s (image-space)');
  assert.equal(dogTrk.movement.status, MOVEMENT_STATES.STATIONARY);
  assert.equal(dogTrk.movement.direction, MOVEMENT_STATES.STATIONARY);

  // Steady rightward motion -> Prediction Available & points move further right!
  assert.equal(personTrk.prediction.state, PREDICTION_STATES.AVAILABLE);
  assert.equal(personTrk.prediction.points.length, 4);
  assert.ok(personTrk.prediction.points[3].x > personTrk.currentPosition.x);
  assert.match(personTrk.prediction.scopeNote, /image-space/i);

  // Frame 5: Sudden direction reversal (Person turns sharply downward!)
  res = tracker.processFrame({
    sessionId: 'SES-TEST-1',
    cameraSource: 'Desktop Webcam',
    frameDimensions: dims,
    timestampMs: t0 + 1000,
    detections: [
      { detectionId: 'PER-5', category: 'person', displayLabel: 'Person', group: 'people', confidence: 0.9, boundingBox: { x: 0.28, y: 0.30, width: 0.14, height: 0.30 } },
      { detectionId: 'ANI-5', category: 'dog', displayLabel: 'Dog', group: 'animals', confidence: 0.85, boundingBox: { x: 0.65, y: 0.50, width: 0.15, height: 0.20 } },
    ],
  });
  const turnedPerson = res.tracks.find((t) => t.trackingId === personId);
  assert.equal(turnedPerson.movement.directionChanged, true);
  assert.equal(turnedPerson.movement.direction, MOVEMENT_STATES.DIRECTION_CHANGING);
  assert.equal(turnedPerson.prediction.state, PREDICTION_STATES.UNCERTAIN);

  // Frames 6–7: Temporary detection loss for Dog -> MISSING -> Reacquired
  tracker.processFrame({
    sessionId: 'SES-TEST-1',
    cameraSource: 'Desktop Webcam',
    frameDimensions: dims,
    timestampMs: t0 + 1500,
    detections: [{ detectionId: 'PER-6', category: 'person', displayLabel: 'Person', group: 'people', confidence: 0.9, boundingBox: { x: 0.28, y: 0.35, width: 0.14, height: 0.30 } }],
  });
  res = tracker.processFrame({
    sessionId: 'SES-TEST-1',
    cameraSource: 'Desktop Webcam',
    frameDimensions: dims,
    timestampMs: t0 + 2300, // 1300ms missing (> lostGraceMs 1200ms, < expireTimeoutMs 3500ms)
    detections: [{ detectionId: 'PER-7', category: 'person', displayLabel: 'Person', group: 'people', confidence: 0.9, boundingBox: { x: 0.28, y: 0.40, width: 0.14, height: 0.30 } }],
  });
  const missingDog = res.tracks.find((t) => t.trackingId === dogId);
  assert.equal(missingDog.status, TRACKING_STATES.MISSING);
  assert.equal(missingDog.prediction.state, PREDICTION_STATES.TRACKING_LOST);
  assert.equal(res.summary.lostCount, 1);

  // Frame 8: Dog stays absent past expireTimeoutMs (3500ms) -> Expired and pruned!
  res = tracker.processFrame({
    sessionId: 'SES-TEST-1',
    cameraSource: 'Desktop Webcam',
    frameDimensions: dims,
    timestampMs: t0 + 4800,
    detections: [{ detectionId: 'PER-8', category: 'person', displayLabel: 'Person', group: 'people', confidence: 0.9, boundingBox: { x: 0.28, y: 0.42, width: 0.14, height: 0.30 } }],
  });
  assert.equal(res.tracks.find((t) => t.trackingId === dogId), undefined, 'Expired track pruned from active tracks');
  assert.equal(res.summary.expiredCount, 1);
});

test('3. M04 Overlay Renderer: draws solid trails, dashed predictions, uncertainty halos, direction arrows & mirroring', () => {
  const ctx = createMockCanvasCtx();
  const renderer = new TrackingOverlayRenderer();
  const sampleTrack = {
    trackingId: 'TRK-0001',
    displayLabel: 'Person',
    status: TRACKING_STATES.ACTIVE,
    currentBox: { x: 0.3, y: 0.2, width: 0.2, height: 0.4 },
    currentPosition: { x: 0.4, y: 0.4 },
    history: [
      { x: 0.2, y: 0.4, timestampMs: 1000 },
      { x: 0.3, y: 0.4, timestampMs: 1250 },
      { x: 0.4, y: 0.4, timestampMs: 1500 },
    ],
    movement: {
      status: MOVEMENT_STATES.MOVING,
      direction: MOVEMENT_STATES.MOVING_RIGHT,
      velocityNorm: { vx: 0.4, vy: 0 },
    },
    prediction: {
      state: PREDICTION_STATES.AVAILABLE,
      available: true,
      confidence: 0.82,
      points: [
        { x: 0.46, y: 0.4, offsetSeconds: 0.4, uncertaintyRadiusNorm: 0.02 },
        { x: 0.52, y: 0.4, offsetSeconds: 0.8, uncertaintyRadiusNorm: 0.03 },
      ],
    },
  };

  const ok = renderer.drawOnContext(ctx, [sampleTrack], {
    videoWidth: 640,
    videoHeight: 360,
    canvasWidth: 640,
    canvasHeight: 360,
    mirrored: true,
    showTrails: true,
    showPredictions: true,
    showDirectionArrows: true,
  });

  assert.equal(ok, true);
  assert.ok(!ctx.ops.includes('clearRect'), 'TrackingOverlayRenderer must NOT clear Phase 02/03 overlays');
  assert.ok(ctx.ops.includes('dash:6,4'), 'Predicted trajectory must use dashed line treatment');
  assert.ok(ctx.ops.some((op) => op.startsWith('text:TRK-0001 · Moving Right · Pred 82%')));
});

test('4. Full End-to-End Integration: Phases 01 + 02 + 03 + 04 simultaneously on ONE camera stream + IndexedDB persistence', async () => {
  const { mediaDevices, activeTracks } = createFakeCameraEnv();
  const mockVideo = { videoWidth: 640, videoHeight: 360, readyState: 4, play: async () => {} };

  let detFrame = 0;
  const mockDetLoader = async () => ({
    backend: 'WebGL GPU (Mock)',
    detector: {
      detectForVideo() {
        detFrame += 1;
        return {
          detections: [
            {
              categories: [{ categoryName: 'person', score: 0.88 }],
              boundingBox: { originX: 64 + detFrame * 28, originY: 72, width: 96, height: 144 },
            },
          ],
        };
      },
      setOptions: async () => {},
      close: () => {},
    },
  });

  const mockFaceLoader = async () => ({
    backend: 'WebGL GPU (Mock)',
    landmarker: {
      detectForVideo() {
        const landmarks = Array.from({ length: 478 }, (_, i) => ({
          x: 0.4 + (i % 10) * 0.01,
          y: 0.3 + Math.floor(i / 50) * 0.02,
          z: 0,
        }));
        return {
          faceLandmarks: [landmarks],
          faceBlendshapes: [{ categories: [{ categoryName: 'mouthSmileLeft', score: 0.7 }, { categoryName: 'mouthSmileRight', score: 0.72 }] }],
        };
      },
      setOptions: async () => {},
      close: () => {},
    },
  });

  const app = new ArcanisApp({
    registerSw: false,
    silentConsole: true,
    mediaDevices,
    isSecureContext: true,
    detectionRuntimeLoader: mockDetLoader,
    faceRuntimeLoader: mockFaceLoader,
  });

  await app.init();

  try {
  // Verify Phase 01–04 modules are READY and Phase 05–06 remain Not Initialized
  const mods = Object.fromEntries(app.stateStore.getSlice('modules').list.map((m) => [m.id, m.status]));
  assert.equal(mods['tracking-engine'], MODULE_STATUS.READY);
  assert.equal(mods['movement-analysis'], MODULE_STATUS.READY);
  assert.equal(mods['trajectory-prediction'], MODULE_STATUS.READY);
  assert.equal(mods['tracking-overlay'], MODULE_STATUS.READY);
  assert.equal(mods['analytics-engine'], MODULE_STATUS.NOT_INITIALIZED);
  assert.equal(mods['device-pairing'], MODULE_STATUS.NOT_INITIALIZED);

  // Start ONE shared camera stream
  const camStart = await app.cameraManager.startCamera({ videoElement: mockVideo });
  assert.equal(camStart.ok, true);
  assert.equal(activeTracks.size, 1);

  // Start Phase 02 Object Detection & Phase 03 Face Detection simultaneously
  await app.detectionEngine.updateOptions({ inferenceIntervalMs: 80 });
  const detStart = await app.detectionEngine.startDetection({ videoElement: mockVideo });
  const faceStart = await app.faceDetectionEngine.startDetection({ videoElement: mockVideo });
  assert.equal(detStart.ok, true);
  assert.equal(faceStart.ok, true);
  assert.equal(activeTracks.size, 1, 'Must reuse ONE shared camera stream across Phases 02, 03 & 04');

  // Allow >= 4 inference cycles so tracking, movement & short-term prediction populate
  await new Promise((r) => setTimeout(r, 450));

  const st = app.stateStore.getState();
  assert.ok(st.detection.running, 'Phase 02 detection running');
  assert.ok(st.face.running, 'Phase 03 face detection running');
  assert.ok(st.tracking.activeTracks >= 1, 'Phase 04 tracking active from live detections');
  assert.ok(st.tracking.tracks[0].trackingId.startsWith('TRK-'));
  assert.equal(st.tracking.tracks[0].movement.direction, MOVEMENT_STATES.MOVING_RIGHT);
  assert.equal(st.tracking.tracks[0].prediction.state, PREDICTION_STATES.AVAILABLE);

  // Toggle Prediction Disabled & verify honest state
  app.trackingEngine.updatePreferences({ predictionEnabled: false });
  assert.equal(app.stateStore.getSlice('tracking').tracks[0].prediction.state, PREDICTION_STATES.DISABLED);
  app.trackingEngine.updatePreferences({ predictionEnabled: true });

  // Stop detection -> flushes non-biometric metadata to IndexedDB `tracking_records`
  app.detectionEngine.stopDetection('test');
  await new Promise((r) => setTimeout(r, 40));

  const savedTracks = await app.storageManager.getAll(DB_CONFIG.STORES.TRACKING_RECORDS);
  assert.ok(savedTracks.length >= 1, 'Tracking metadata persisted to IndexedDB tracking_records');
  assert.equal(savedTracks[0].imageData, undefined, 'Never store raw video/images');
  assert.equal(savedTracks[0].landmarks, undefined, 'Never store raw biometric vectors');

  // Stop camera -> cleans up camera track & resets active session
  app.cameraManager.stopCamera('test');
  assert.equal(activeTracks.size, 0);
  assert.equal(app.stateStore.getSlice('tracking').activeTracks, 0);
  } finally {
    app.destroy();
  }
});
