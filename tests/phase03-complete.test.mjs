/**
 * ARCANIS — Phase 03 Complete (Milestones 01–04) + Phases 01–02 Regression Suite
 *
 * Tests:
 * - Version v2.2.0-p3, IndexedDB v2 (9 stores), SW v2-p3-final (57 assets HTTP 200), 100% DOM ID alignment
 * - M01: Face model loading, error handling, disposal, single & multi-face detection,
 *        refuses stopped camera, zero duplicate camera streams, non-biometric FACE-XXXX refs
 * - M02: 478 landmark region extraction (Eyes, Eyebrows, Nose, Mouth, Face Outline),
 *        projection math (`object-fit: cover` + front-camera horizontal mirroring), Canvas 2D overlay draw
 * - M03: Observable expression cues (blendshape + landmark geometry fallback), individual cue toggles,
 *        partial-face reliability downgrade, zero banned emotional/psychological labels
 * - M04: FaceAnalyticsEngine stats, IndexedDB v2 persistence (verifying ZERO raw landmarks or images stored!),
 *        filtering by session/device/cameraSource, confirmed clearHistory
 * - Simultaneous Phase 02 Object Detection + Phase 03 Face Detection regression on one shared camera stream
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const PORT = Number(process.env.ARCANIS_TEST_PORT || 8128);
const BASE_URL = `http://127.0.0.1:${PORT}/`;

const memLS = new Map();
globalThis.localStorage = {
  getItem: (k) => (memLS.has(String(k)) ? memLS.get(String(k)) : null),
  setItem: (k, v) => { memLS.set(String(k), String(v)); },
  removeItem: (k) => { memLS.delete(String(k)); },
  clear: () => { memLS.clear(); },
  key: (i) => Array.from(memLS.keys())[i] ?? null,
  get length() { return memLS.size; },
};

const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

const constants = await imp('src/utils/constants.js');
const { ArcanisApp } = await imp('src/core/app.js');
const { STORE_SCHEMAS } = await imp('src/storage/index.js');
const {
  computeBoundingBoxFromLandmarks,
  extractFacialRegions,
  analyzeObservableCues,
  projectNormalizedPoint,
  FaceOverlayRenderer,
} = await imp('src/face/index.js');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
    failed += 1;
  }
}

/** Synthesize a deterministic 478-point facial landmark array centered at (cx, cy) */
function makeSynthetic478Landmarks({ cx = 0.5, cy = 0.5, scale = 0.18, mouthOpen = false, eyesClosed = false } = {}) {
  const pts = Array.from({ length: 478 }, (_, i) => {
    const angle = (i / 478) * Math.PI * 2;
    return {
      x: cx + Math.cos(angle) * scale * 0.85,
      y: cy + Math.sin(angle) * scale,
      z: 0,
    };
  });
  // Nose tip (1)
  pts[1] = { x: cx, y: cy, z: 0 };
  // Left eye corners (33, 133) & vertical lids (160, 158, 153, 144)
  const eyeGap = eyesClosed ? 0.002 : 0.015;
  pts[33] = { x: cx - 0.07, y: cy - 0.05, z: 0 };
  pts[133] = { x: cx - 0.02, y: cy - 0.05, z: 0 };
  pts[160] = { x: cx - 0.055, y: cy - 0.05 - eyeGap, z: 0 };
  pts[158] = { x: cx - 0.035, y: cy - 0.05 - eyeGap, z: 0 };
  pts[153] = { x: cx - 0.035, y: cy - 0.05 + eyeGap, z: 0 };
  pts[144] = { x: cx - 0.055, y: cy - 0.05 + eyeGap, z: 0 };
  // Right eye
  pts[362] = { x: cx + 0.02, y: cy - 0.05, z: 0 };
  pts[263] = { x: cx + 0.07, y: cy - 0.05, z: 0 };
  pts[385] = { x: cx + 0.035, y: cy - 0.05 - eyeGap, z: 0 };
  pts[387] = { x: cx + 0.055, y: cy - 0.05 - eyeGap, z: 0 };
  pts[373] = { x: cx + 0.055, y: cy - 0.05 + eyeGap, z: 0 };
  pts[380] = { x: cx + 0.035, y: cy - 0.05 + eyeGap, z: 0 };
  // Mouth inner (13, 14, 78, 308) & outer corners (61, 291)
  const mGap = mouthOpen ? 0.045 : 0.003;
  pts[78] = { x: cx - 0.04, y: cy + 0.07, z: 0 };
  pts[308] = { x: cx + 0.04, y: cy + 0.07, z: 0 };
  pts[61] = { x: cx - 0.05, y: cy + 0.07, z: 0 };
  pts[291] = { x: cx + 0.05, y: cy + 0.07, z: 0 };
  pts[13] = { x: cx, y: cy + 0.07 - mGap, z: 0 };
  pts[14] = { x: cx, y: cy + 0.07 + mGap, z: 0 };
  return pts;
}

function createMockMediaDevices() {
  const activeTracks = new Set();
  return {
    activeTracks,
    async enumerateDevices() {
      return [{ kind: 'videoinput', deviceId: 'cam-front', label: 'Front HD Camera' }];
    },
    async getUserMedia() {
      const track = {
        id: 'trk-front',
        label: 'Front HD Camera',
        readyState: 'live',
        getSettings: () => ({ deviceId: 'cam-front', width: 1280, height: 720, facingMode: 'user' }),
        addEventListener: () => {},
        stop() {
          this.readyState = 'ended';
          activeTracks.delete(this);
        },
      };
      activeTracks.add(track);
      return { getVideoTracks: () => [track], getTracks: () => [track] };
    },
  };
}

console.log('\n=== ARCANIS Phase 03 Complete (M01–M04) + Regression Verification ===\n');

await test('01. Version v2.2.0-p3, IndexedDB v2 (9 stores), Desktop Face nav & SW v2-p3-final (57 assets HTTP 200)', async () => {
  assert.equal(constants.APP_INFO.VERSION, '2.2.0-p3');
  assert.equal(constants.DB_CONFIG.VERSION, 2);
  assert.equal(STORE_SCHEMAS.length, 9);
  assert.ok(constants.DESKTOP_NAV_ITEMS.some((i) => i.id === 'face' && i.ready === true));

  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  for (const rel of ['src/dashboard/desktop-dashboard.js', 'src/mobile/smartphone-ui.js', 'src/dashboard/modal-dialog.js']) {
    const src = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    const ids = new Set([
      ...[...src.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]),
      ...[...src.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]),
    ]);
    for (const id of ids) {
      assert.ok(html.includes(`id="${id}"`), `Missing id="${id}" (${rel}) in index.html`);
    }
  }

  const swSrc = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
  assert.match(swSrc, /CACHE_VERSION\s*=\s*'v2-p3-final'/);
  const match = swSrc.match(/const STATIC_ASSETS = \[([\s\S]*?)\];/);
  const assets = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(assets.length, 57, `Expected 57 SW assets, got ${assets.length}`);

  for (const rel of assets) {
    const res = await fetch(new URL(rel, BASE_URL).href);
    await res.arrayBuffer();
    assert.equal(res.status, 200, `SW asset failed HTTP 200: ${rel} (${res.status})`);
  }
});

await test('02. [M02] 478 Landmark region extraction, projection math (mirroring) & Canvas 2D FaceOverlayRenderer', () => {
  const lms = makeSynthetic478Landmarks({ cx: 0.5, cy: 0.5 });
  const box = computeBoundingBoxFromLandmarks(lms);
  assert.ok(box && box.width > 0.25 && box.height > 0.3);

  const regions = extractFacialRegions(lms);
  assert.equal(regions.landmarkCount, 478);
  assert.ok(regions.faceOutline.length > 20);
  assert.equal(regions.leftEye.length, 6);
  assert.equal(regions.rightEye.length, 6);
  assert.ok(regions.boxes.leftEye && regions.boxes.mouth);

  const pNorm = projectNormalizedPoint({ x: 0.25, y: 0.5 }, { videoWidth: 1280, videoHeight: 720, canvasWidth: 640, canvasHeight: 360, mirrored: false });
  const pMir = projectNormalizedPoint({ x: 0.25, y: 0.5 }, { videoWidth: 1280, videoHeight: 720, canvasWidth: 640, canvasHeight: 360, mirrored: true });
  assert.equal(Math.round(pNorm.x), 160);
  assert.equal(Math.round(pMir.x), 480);

  let strokes = 0;
  const mockCtx = {
    canvas: { width: 640, height: 360 },
    save: () => {},
    restore: () => {},
    fillRect: () => {},
    strokeRect: () => { strokes += 1; },
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    stroke: () => { strokes += 1; },
    measureText: (t) => ({ width: t.length * 6 }),
    fillText: () => {},
  };
  const overlay = new FaceOverlayRenderer();
  const ok = overlay.drawOnContext(
    mockCtx,
    [{ detectionId: 'FACE-0001', confidence: 0.91, boundingBox: box, landmarks: lms, regions, cues: [{ label: 'Mouth Open' }] }],
    { videoWidth: 1280, videoHeight: 720, canvasWidth: 640, canvasHeight: 360, mirrored: true }
  );
  assert.equal(ok, true);
  assert.ok(strokes >= 5);
});

await test('03. [M03] Observable expression cues (blendshapes + geometric fallback, toggles, zero banned emotion words)', () => {
  const lms = makeSynthetic478Landmarks({ cx: 0.5, cy: 0.5, mouthOpen: true, eyesClosed: true });
  const box = computeBoundingBoxFromLandmarks(lms);

  // Blendshape path
  const bsRes = analyzeObservableCues({
    landmarks: lms,
    blendshapes: [
      { categoryName: 'mouthSmileLeft', score: 0.78 },
      { categoryName: 'mouthSmileRight', score: 0.82 },
      { categoryName: 'jawOpen', score: 0.65 },
      { categoryName: 'eyeBlinkLeft', score: 0.72 },
      { categoryName: 'eyeBlinkRight', score: 0.74 },
      { categoryName: 'browInnerUp', score: 0.68 },
    ],
    faceBox: box,
    previousCenter: { x: 0.45, y: 0.5 },
  });
  const labels = bsRes.cues.map((c) => c.label);
  assert.ok(labels.includes('Smile-like Expression Detected'));
  assert.ok(labels.includes('Mouth Open'));
  assert.ok(labels.includes('Eyes Closed'));
  assert.ok(labels.includes('Eyebrow Raised'));
  assert.ok(labels.includes('Facial Movement Detected'));

  // Strictly forbid definitive emotional diagnosis terms
  const banned = /\b(happy|sad|angry|depressed|lying|anxious)\b/i;
  for (const lbl of labels) assert.equal(banned.test(lbl), false, `Forbidden emotion word in "${lbl}"`);

  // Geometric fallback (no blendshapes) + individual cue disabling
  const geoRes = analyzeObservableCues({
    landmarks: lms,
    blendshapes: null,
    faceBox: box,
    enabledCues: { smile: false, mouthState: true, eyeState: true, eyebrowRaised: false, facialMovement: false },
  });
  assert.ok(geoRes.cues.some((c) => c.label === 'Mouth Open'));
  assert.ok(geoRes.cues.some((c) => c.label === 'Eyes Closed'));
  assert.equal(geoRes.cues.some((c) => c.id === 'smile'), false);

  // Partial edge face honestly downgrades reliability
  const edgeRes = analyzeObservableCues({
    landmarks: lms,
    blendshapes: [{ categoryName: 'jawOpen', score: 0.7 }],
    faceBox: { x: 0.0, y: 0.1, width: 0.2, height: 0.3 },
  });
  assert.equal(edgeRes.partialFace, true);
  assert.equal(edgeRes.cues[0].reliability, 'Uncertain / Low Confidence');
});

await test('04. [M01/M04] Multi-face detection, load error handling, IndexedDB v2 privacy-safe persistence, filtering & clear', async () => {
  // Model error case
  const appErr = new ArcanisApp({
    registerSw: false,
    silentConsole: true,
    faceRuntimeLoader: async () => { throw new Error('Simulated face model failure'); },
  });
  await appErr.init();
  const failRes = await appErr.faceDetectionEngine.loadModel();
  assert.equal(failRes.ok, false);
  assert.equal(appErr.stateStore.getSlice('face').modelStatus, constants.MODEL_STATES.ERROR);
  appErr.destroy();

  // Simultaneous Phase 02 Object Detection + Phase 03 Multi-Face Detection on ONE camera stream
  const face1 = makeSynthetic478Landmarks({ cx: 0.32, cy: 0.5, mouthOpen: true });
  const face2 = makeSynthetic478Landmarks({ cx: 0.72, cy: 0.5, eyesClosed: true });
  const mockMd = createMockMediaDevices();
  let faceClosed = false;

  const app = new ArcanisApp({
    registerSw: false,
    silentConsole: true,
    mediaDevices: mockMd,
    isSecureContext: true,
    detectionRuntimeLoader: async () => ({
      backend: 'WebGL GPU (Mock)',
      detector: {
        setOptions: async () => {},
        detectForVideo: async () => ({
          detections: [{ categories: [{ categoryName: 'person', score: 0.93 }], boundingBox: { originX: 100, originY: 100, width: 300, height: 500 } }],
        }),
        close: () => {},
      },
    }),
    faceRuntimeLoader: async () => ({
      backend: 'WebGL GPU (Mock)',
      landmarker: {
        setOptions: async () => {},
        detectForVideo: async () => ({
          faceLandmarks: [face1, face2],
          faceBlendshapes: [
            { categories: [{ categoryName: 'mouthSmileLeft', score: 0.8 }, { categoryName: 'mouthSmileRight', score: 0.8 }, { categoryName: 'jawOpen', score: 0.6 }] },
            { categories: [{ categoryName: 'eyeBlinkLeft', score: 0.75 }, { categoryName: 'eyeBlinkRight', score: 0.75 }] },
          ],
        }),
        close: () => { faceClosed = true; },
      },
    }),
  });
  await app.init();

  // Face detection refuses stopped camera
  assert.equal((await app.faceDetectionEngine.startDetection()).ok, false);

  // Start camera once
  const mockVideo = { videoWidth: 1280, videoHeight: 720, play: async () => {}, srcObject: null };
  await app.cameraManager.startCamera({ videoElement: mockVideo });

  // Run BOTH Phase 02 Object Detection AND Phase 03 Face Detection simultaneously
  assert.equal((await app.detectionEngine.startDetection({ videoElement: mockVideo })).ok, true);
  assert.equal((await app.faceDetectionEngine.startDetection({ videoElement: mockVideo })).ok, true);
  assert.equal(mockMd.activeTracks.size, 1, 'Simultaneous Object + Face detection must share ONE camera stream!');

  const objFrame = await app.detectionEngine.processFrame(mockVideo, 2000);
  const faceFrame = await app.faceDetectionEngine.processFrame(mockVideo, 2000);
  assert.equal(objFrame.counters.people, 1);
  assert.equal(faceFrame.faces.length, 2);
  assert.equal(app.stateStore.getSlice('face').currentFaces, 2);

  // Stop camera -> both engines stop automatically and flush summaries to IndexedDB
  app.cameraManager.stopCamera('user');
  assert.equal(app.detectionEngine.isRunning(), false);
  assert.equal(app.faceDetectionEngine.isRunning(), false);

  await new Promise((r) => setTimeout(r, 30));

  const faceSessions = await app.storageManager.getAll(constants.DB_CONFIG.STORES.FACE_SESSIONS);
  const faceRecords = await app.storageManager.getAll(constants.DB_CONFIG.STORES.FACE_DETECTION_RECORDS);
  assert.equal(faceSessions.length, 1);
  assert.equal(faceSessions[0].summary.maxSimultaneousFaces, 2);
  assert.equal(faceRecords.length, 1);

  // PRIVACY ASSERTION: stored record must NEVER contain raw 478 landmarks or facial images!
  assert.equal(faceRecords[0].landmarks, undefined);
  assert.equal(faceRecords[0].imageData, undefined);

  // Filter by session, device & camera source
  const filtered = app.faceAnalytics.filterSavedRecords({
    sessionId: faceSessions[0].sessionId,
    deviceId: faceSessions[0].deviceId,
    cameraSource: 'Front HD Camera',
  });
  assert.equal(filtered.length, 1);
  assert.equal(app.faceAnalytics.filterSavedRecords({ cameraSource: 'Other Camera' }).length, 0);

  // Confirmed clear facial history
  assert.equal((await app.faceAnalytics.clearHistory({ confirmed: false })).requiresConfirmation, true);
  assert.equal((await app.faceAnalytics.clearHistory({ confirmed: true })).ok, true);
  assert.equal((await app.storageManager.getAll(constants.DB_CONFIG.STORES.FACE_SESSIONS)).length, 0);

  // Phase 04–06 remain strictly NOT_INITIALIZED
  assert.equal(app.moduleRegistry.get('tracking-engine').status, constants.MODULE_STATUS.NOT_INITIALIZED);
  assert.equal(app.moduleRegistry.get('device-pairing').status, constants.MODULE_STATUS.NOT_INITIALIZED);

  app.destroy();
  assert.equal(faceClosed, true);
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
