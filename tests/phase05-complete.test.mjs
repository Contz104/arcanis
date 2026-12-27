/**
 * ARCANIS — Phase 05 Automated Verification & Full Regression Suite
 * Covers ALL 4 Phase 05 Milestones (M01–M04) + Phase 01–04 Operational Integrity:
 * - Static integrity, v2.4.0-p5, DOM ID alignment, 65/65 SW precache HTTP 200
 * - Unified Dashboard counter accuracy, category aggregation, camera source comparison
 * - All 7 custom Canvas 2D charts (real datasets + honest empty states)
 * - Time range, session, device, camera, category filtering & search/sort/pagination
 * - Session summaries, CSV / JSON / Printable HTML-PDF report exports
 * - Large dataset performance (1,500 records) & confirmed deletion guards
 * - Full Phase 01–04 simultaneous operation without active camera & with mock camera
 *
 * NOTE: Deterministic simulated/automated verification. Physical Desktop & Android
 * browser/webcam QA must be reported honestly as NOT TESTED.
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
  MODULE_STATUS,
  MOVEMENT_STATES,
  PREDICTION_STATES,
} from '../src/utils/constants.js';
import {
  buildPrintableReportHTML,
  buildSessionReport,
  exportRecordsToCSV,
  exportReportToJSON,
  renderBarChart,
  renderLineChart,
} from '../src/analytics/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BASE_URL = process.env.ARCANIS_TEST_URL || 'http://127.0.0.1:8129';

function createMockCanvas() {
  const ops = [];
  const ctx = {
    ops,
    clearRect() { ops.push('clearRect'); },
    fillRect() { ops.push('fillRect'); },
    strokeRect() { ops.push('strokeRect'); },
    save() {},
    restore() {},
    setLineDash() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    stroke() { ops.push('stroke'); },
    fill() { ops.push('fill'); },
    arc() { ops.push('arc'); },
    measureText(t) { return { width: String(t).length * 7 }; },
    fillText(t) { ops.push(`text:${t}`); },
  };
  return {
    width: 480,
    height: 210,
    getContext: () => ctx,
    toDataURL: () => 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    ops,
  };
}

test('1. Static integrity: v2.4.0-p5, Desktop Analytics/Reports nav, 100% DOM ID alignment & 65/65 SW HTTP 200', async () => {
  assert.equal(APP_INFO.VERSION, '2.4.0-p5');
  assert.ok(DESKTOP_NAV_ITEMS.some((n) => n.id === 'analytics' && n.ready === true));
  assert.ok(DESKTOP_NAV_ITEMS.some((n) => n.id === 'reports' && n.ready === true));

  const html = await fs.readFile(path.join(ROOT, 'index.html'), 'utf8');
  const htmlIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const rel of [
    'src/dashboard/desktop-dashboard.js',
    'src/dashboard/analytics-panel.js',
    'src/mobile/smartphone-ui.js',
    'src/dashboard/modal-dialog.js',
  ]) {
    const src = await fs.readFile(path.join(ROOT, rel), 'utf8');
    const refs = [...src.matchAll(/\$\('([^']+)'\)|getElementById\('([^']+)'\)/g)].map((m) => m[1] || m[2]);
    for (const id of refs) {
      assert.ok(htmlIds.has(id), `Missing DOM id="${id}" referenced in ${rel}`);
    }
  }

  const swText = await fs.readFile(path.join(ROOT, 'service-worker.js'), 'utf8');
  assert.match(swText, /CACHE_VERSION\s*=\s*'v2-p5-final'/);
  const block = swText.match(/const STATIC_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(block, 'STATIC_ASSETS array not found');
  const assets = [...block[1].matchAll(/'(\.\/[^']*)'/g)].map((m) => m[1]);
  assert.equal(assets.length, 65, `Expected 65 SW precached assets, found ${assets.length}`);

  for (const rel of assets) {
    const url = rel === './' ? `${BASE_URL}/` : `${BASE_URL}/${rel.slice(2)}`;
    const res = await fetch(url);
    await res.arrayBuffer();
    assert.equal(res.status, 200, `SW precache asset failed HTTP 200: ${rel} (${res.status})`);
  }
});

test('2. M02 Canvas Charts: honest empty state when zero data + real data line & bar chart rendering', () => {
  const emptyCanvas = createMockCanvas();
  const emptyLine = renderLineChart(emptyCanvas, [{ name: 'Detections', points: [] }]);
  assert.equal(emptyLine.empty, true);
  assert.ok(emptyCanvas.ops.includes('text:No detection data available.'));

  const emptyBarCanvas = createMockCanvas();
  const emptyBar = renderBarChart(emptyBarCanvas, []);
  assert.equal(emptyBar.empty, true);
  assert.ok(emptyBarCanvas.ops.includes('text:No detection data available.'));

  const lineCanvas = createMockCanvas();
  const lineRes = renderLineChart(lineCanvas, [
    { name: 'Moving', color: '#00E5FF', points: [{ label: '10:00:00', value: 2 }, { label: '10:00:15', value: 4 }] },
    { name: 'Stationary', color: '#D4AF37', points: [{ label: '10:00:00', value: 1 }, { label: '10:00:15', value: 1 }] },
  ]);
  assert.equal(lineRes.empty, false);
  assert.equal(lineRes.pointsCount, 4);

  const barCanvas = createMockCanvas();
  const barRes = renderBarChart(barCanvas, [{ label: 'person', value: 12 }, { label: 'dog', value: 4 }], { horizontal: true });
  assert.equal(barRes.empty, false);
  assert.equal(barRes.barsCount, 2);
});

test('3. M01–M04 Analytics Engine: real IndexedDB retrieval, filtering, pagination, 7 charts, CSV/JSON/PDF exports, deletion guards & 1,500-record performance', async () => {
  const app = new ArcanisApp({ registerSw: false, silentConsole: true });
  await app.init();

  try {
    // Usable with ZERO camera active & empty DB -> zero fabricated records
    const emptyOverview = app.analyticsEngine.computeOverview();
    assert.equal(emptyOverview.totalDetections, 0);
    assert.equal(emptyOverview.totalFaces, 0);
    assert.equal(app.analyticsEngine.queryHistory().totalCount, 0);

    // Module Registry confirms Phase 05 READY and Phase 06 NOT_INITIALIZED
    const mods = Object.fromEntries(app.stateStore.getSlice('modules').list.map((m) => [m.id, m.status]));
    assert.equal(mods['analytics-engine'], MODULE_STATUS.READY);
    assert.equal(mods['analytics-charts'], MODULE_STATUS.READY);
    assert.equal(mods['detection-history'], MODULE_STATUS.READY);
    assert.equal(mods['analytics-reports'], MODULE_STATUS.READY);
    assert.equal(mods['device-pairing'], MODULE_STATUS.NOT_INITIALIZED);

    // Seed real-schema IndexedDB sessions & records (Desktop + Smartphone + Face + Tracking)
    const now = Date.now();
    const tRecent = new Date(now - 2 * 60 * 1000).toISOString(); // 2m ago (inside 5m)
    const tOlder = new Date(now - 40 * 60 * 1000).toISOString(); // 40m ago (outside 15m, inside 1h)

    await app.storageManager.put(DB_CONFIG.STORES.DETECTION_SESSIONS, {
      sessionId: 'SES-DESK-01',
      deviceId: 'desk-1',
      cameraSource: 'Desktop Webcam',
      startTime: new Date(now - 3 * 60 * 1000).toISOString(),
      endTime: tRecent,
      status: 'completed',
      summary: { totalObservations: 5, peopleObservations: 3, animalObservations: 1, categoryDistribution: { person: 3, dog: 1, car: 1 } },
    });
    await app.storageManager.put(DB_CONFIG.STORES.DETECTION_SESSIONS, {
      sessionId: 'SES-PHONE-01',
      deviceId: 'phone-1',
      cameraSource: 'Smartphone Rear Camera',
      startTime: new Date(now - 45 * 60 * 1000).toISOString(),
      endTime: tOlder,
      status: 'completed',
      summary: { totalObservations: 2, peopleObservations: 2, animalObservations: 0, categoryDistribution: { person: 2 } },
    });
    await app.storageManager.put(DB_CONFIG.STORES.DETECTION_RECORDS, {
      recordId: 'DET-1', sessionId: 'SES-DESK-01', deviceId: 'desk-1', cameraSource: 'Desktop Webcam',
      category: 'person', confidence: 0.92, boundingBox: { x: 0.1, y: 0.1, width: 0.2, height: 0.4 }, timestamp: tRecent,
    });
    await app.storageManager.put(DB_CONFIG.STORES.DETECTION_RECORDS, {
      recordId: 'DET-2', sessionId: 'SES-DESK-01', deviceId: 'desk-1', cameraSource: 'Desktop Webcam',
      category: 'dog', confidence: 0.78, boundingBox: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 }, timestamp: tRecent,
    });
    await app.storageManager.put(DB_CONFIG.STORES.DETECTION_RECORDS, {
      recordId: 'DET-3', sessionId: 'SES-PHONE-01', deviceId: 'phone-1', cameraSource: 'Smartphone Rear Camera',
      category: 'person', confidence: 0.62, boundingBox: { x: 0.2, y: 0.2, width: 0.2, height: 0.3 }, timestamp: tOlder,
    });
    await app.storageManager.put(DB_CONFIG.STORES.FACE_SESSIONS, {
      sessionId: 'SES-DESK-01', deviceId: 'desk-1', cameraSource: 'Desktop Webcam',
      startTime: new Date(now - 3 * 60 * 1000).toISOString(), endTime: tRecent, status: 'completed',
      summary: { totalFaceObservations: 2, maxSimultaneousFaces: 1, averageConfidence: 0.88, cueCounts: { 'Smile-like Expression Detected': 2 } },
    });
    await app.storageManager.put(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, {
      recordId: 'FACE-REC-1', sessionId: 'SES-DESK-01', deviceId: 'desk-1', cameraSource: 'Desktop Webcam',
      timestamp: tRecent, faceCount: 1, confidence: 0.88, status: 'Detected', cues: ['Smile-like Expression Detected', 'Eyes Open'],
    });
    await app.storageManager.put(DB_CONFIG.STORES.TRACKING_RECORDS, {
      trackingId: 'SES-DESK-01-TRK-0001', shortTrackingId: 'TRK-0001', sessionId: 'SES-DESK-01',
      deviceId: 'desk-1', cameraSource: 'Desktop Webcam', category: 'person',
      firstSeen: tRecent, lastSeen: tRecent, status: 'Active',
      movementDirection: MOVEMENT_STATES.MOVING_RIGHT, speedPxPerSec: 84, predictionState: PREDICTION_STATES.AVAILABLE,
      positions: [{ x: 0.2, y: 0.3, timestamp: tRecent }],
    });

    await app.analyticsEngine.refreshFromStorage();

    // Verify Overview Accuracy (M01)
    const ov = app.analyticsEngine.computeOverview();
    assert.equal(ov.totalPeople, 5);
    assert.equal(ov.totalAnimals, 1);
    assert.equal(ov.totalVehicles, 1);
    assert.equal(ov.totalFaces, 2);
    assert.equal(ov.totalDetections, 9);

    // Verify ALL 7 Chart Datasets (M02)
    const dsAll = app.analyticsEngine.computeChartDatasets({ timeRange: 'all' });
    assert.equal(dsAll.recordCount, 4);
    assert.ok(dsAll.detectionTimeline.length >= 2);
    assert.ok(dsAll.categoryDistribution.some((c) => c.label === 'person' && c.value === 2));
    assert.ok(dsAll.sourceComparison.some((s) => s.label === 'Desktop Camera' && s.value === 3));
    assert.ok(dsAll.sourceComparison.some((s) => s.label === 'Smartphone Camera' && s.value === 1));
    assert.ok(dsAll.confidenceOverview.length === 5);
    assert.ok(dsAll.movementActivity.length >= 1);
    assert.ok(dsAll.facialCueActivity.some((c) => c.label === 'Smile-like Expression Detected'));
    assert.ok(dsAll.trackingTimeline.length >= 1);

    // Time range filtering (5m excludes the 40m-old phone record)
    const ds5m = app.analyticsEngine.computeChartDatasets({ timeRange: '5m' });
    assert.equal(ds5m.recordCount, 3);

    // Search, sort & pagination (M03)
    const searchDog = app.analyticsEngine.queryHistory({ search: 'dog' });
    assert.equal(searchDog.totalCount, 1);
    assert.equal(searchDog.items[0].category, 'dog');

    const sortedOldest = app.analyticsEngine.queryHistory({ sort: 'oldest' });
    assert.equal(sortedOldest.items[0].detectionId, 'DET-3');

    // Session summaries
    const summaries = app.analyticsEngine.getSessionSummaries();
    assert.equal(summaries.length, 2);
    const deskSummary = summaries.find((s) => s.sessionId === 'SES-DESK-01');
    assert.equal(deskSummary.trackingSummary.totalTracks, 1);

    // Reports & CSV / JSON / Printable HTML-PDF Exports
    const { filteredRecords } = app.analyticsEngine.queryHistory({ sessionId: 'SES-DESK-01' });
    const report = buildSessionReport({
      title: 'Desktop Test Session Report',
      sessionSummary: deskSummary,
      records: filteredRecords,
      filters: { sessionId: 'SES-DESK-01' },
      chartImages: { Timeline: createMockCanvas().toDataURL() },
    });
    assert.equal(report.detectionStatistics.totalRecordsInReport, 3);
    assert.equal(report.detectionStatistics.uniqueTrackedIds, 1);

    const csv = exportRecordsToCSV(filteredRecords);
    assert.match(csv, /^Detection ID,Session ID,Timestamp,Device ID,Camera Source,Category,Confidence,Tracking ID,Movement Status,Facial Cues/);
    assert.match(csv, /DET-1,SES-DESK-01/);
    assert.match(csv, /TRK-0001/);

    const json = JSON.parse(exportReportToJSON(report, filteredRecords));
    assert.equal(json.records.length, 3);
    assert.equal(json.report.selectedSession.sessionId, 'SES-DESK-01');

    const pdfHtml = buildPrintableReportHTML(report);
    assert.match(pdfHtml, /Desktop Test Session Report/);
    assert.match(pdfHtml, /data:image\/png;base64,/);

    // Deletion guards refuse unconfirmed calls & honor confirmed calls
    const unconfirmedDel = await app.analyticsEngine.deleteSession('SES-PHONE-01', { confirmed: false });
    assert.equal(unconfirmedDel.ok, false);
    assert.equal(unconfirmedDel.requiresConfirmation, true);

    const confirmedDel = await app.analyticsEngine.deleteSession('SES-PHONE-01', { confirmed: true });
    assert.equal(confirmedDel.ok, true);
    assert.equal(app.analyticsEngine.getSessionSummaries().length, 1);

    const unconfirmedClear = await app.analyticsEngine.clearAllHistory({ confirmed: false });
    assert.equal(unconfirmedClear.ok, false);

    // Large dataset performance test (1,500 synthetic records queried, filtered & paginated)
    const bulk = Array.from({ length: 1500 }, (_, i) => ({
      detectionId: `BULK-${i}`,
      sessionId: `SES-${i % 10}`,
      timestamp: new Date(now - i * 1000).toISOString(),
      timestampMs: now - i * 1000,
      deviceId: i % 2 === 0 ? 'desk-1' : 'phone-1',
      cameraSource: i % 2 === 0 ? 'Desktop Webcam' : 'Smartphone Rear Camera',
      category: i % 3 === 0 ? 'person' : i % 3 === 1 ? 'dog' : 'car',
      group: i % 3 === 0 ? 'people' : i % 3 === 1 ? 'animals' : 'vehicles',
      confidence: 0.5 + (i % 50) / 100,
      trackingId: `TRK-${String(i % 20).padStart(4, '0')}`,
      movementStatus: MOVEMENT_STATES.MOVING_RIGHT,
      facialCues: [],
    }));
    const tPerf0 = performance.now();
    const filteredBulk = app.analyticsEngine.filterRecords(bulk, { search: 'person', minConfidence: 0.7 });
    const perfMs = performance.now() - tPerf0;
    assert.ok(filteredBulk.length > 0);
    assert.ok(perfMs < 200, `Expected 1,500-record filter < 200ms, took ${perfMs.toFixed(1)}ms`);

    // Clear all history confirmed
    const cleared = await app.analyticsEngine.clearAllHistory({ confirmed: true });
    assert.equal(cleared.ok, true);
    assert.equal(app.analyticsEngine.queryHistory().totalCount, 0);
  } finally {
    app.destroy();
  }
});

test('4. Regression: Phases 01 + 02 + 03 + 04 + 05 running simultaneously on ONE shared camera stream', async () => {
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

  let step = 0;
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
          step += 1;
          return {
            detections: [{ categories: [{ categoryName: 'person', score: 0.9 }], boundingBox: { originX: 60 + step * 24, originY: 60, width: 100, height: 150 } }],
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
          faceLandmarks: [Array.from({ length: 478 }, (_, i) => ({ x: 0.4 + (i % 8) * 0.01, y: 0.3 + Math.floor(i / 60) * 0.02, z: 0 }))],
          faceBlendshapes: [{ categories: [{ categoryName: 'mouthSmileLeft', score: 0.78 }, { categoryName: 'mouthSmileRight', score: 0.8 }] }],
        }),
        close: () => {},
      },
    }),
  });

  await app.init();
  try {
    const mockVideo = { videoWidth: 640, videoHeight: 360, readyState: 4, play: async () => {} };
    assert.equal((await app.cameraManager.startCamera({ videoElement: mockVideo })).ok, true);
    await app.detectionEngine.updateOptions({ inferenceIntervalMs: 80 });
    assert.equal((await app.detectionEngine.startDetection({ videoElement: mockVideo })).ok, true);
    assert.equal((await app.faceDetectionEngine.startDetection({ videoElement: mockVideo })).ok, true);
    assert.equal(activeTracks.size, 1, 'ONE shared camera track across Phases 01–05');

    await new Promise((r) => setTimeout(r, 420));

    const ov = app.analyticsEngine.computeOverview();
    assert.ok(ov.totalPeople >= 1, 'Unified analytics receives live Phase 02 people detections');
    assert.ok(ov.totalFaces >= 1, 'Unified analytics receives live Phase 03 face detections');
    assert.ok(ov.activeTracked >= 1, 'Unified analytics receives live Phase 04 tracked objects');

    const ds = app.analyticsEngine.computeChartDatasets({ timeRange: '5m' });
    assert.ok(ds.recordCount >= 2);
    assert.ok(ds.detectionTimeline.length >= 1);
    assert.ok(ds.trackingTimeline.length >= 1);

    app.cameraManager.stopCamera('test');
    assert.equal(activeTracks.size, 0);
  } finally {
    app.destroy();
  }
});
