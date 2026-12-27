/**
 * ARCANIS — Unified Intelligence & Analytics Engine (Phase 05 — Milestones 01, 02, 03 & 04)
 *
 * Consolidates real operational data from Phases 01–04:
 * - Object, Person & Animal Detection (Phase 02)
 * - Face Detection, Landmarks & Observable Expression Cues (Phase 03)
 * - Object Tracking, Movement Analysis & Short-Term Prediction (Phase 04)
 * - IndexedDB Persistent History & Session Summaries
 *
 * Strict integrity guarantees:
 * - Zero fabricated or random analytics values.
 * - Clearly returns empty datasets when no real detections exist.
 * - Keeps calculations completely decoupled from camera/DOM rendering.
 */

import {
  DB_CONFIG,
  DEFAULT_CONFIG,
  EVENTS,
  MODULE_STATUS,
  MOVEMENT_STATES,
  PREDICTION_STATES,
} from '../utils/constants.js';
import { resolveCategoryGroup as classifyCategoryGroup } from '../detection/category-classifier.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'analytics-engine',
  name: 'Unified Intelligence & Analytics Engine',
  domain: 'analytics',
  phase: 'Phase 05',
  milestone: 'P05-M01',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Consolidates live & historical detection, facial cue, and tracking data into real-time overview counters and datasets.',
  dependencies: ['storage-engine', 'detection-engine', 'face-detection', 'tracking-engine'],
});

export const CHARTS_CONTRACT = Object.freeze({
  id: 'analytics-charts',
  name: 'Real-Time Analytics Charts Engine',
  domain: 'analytics',
  phase: 'Phase 05',
  milestone: 'P05-M02',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Responsive Canvas 2D timelines, distributions, confidence histograms, movement, facial cue, and tracking charts.',
  dependencies: ['analytics-engine'],
});

export const HISTORY_CONTRACT = Object.freeze({
  id: 'detection-history',
  name: 'Detection History & Session Explorer',
  domain: 'analytics',
  phase: 'Phase 05',
  milestone: 'P05-M03',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Searchable, filterable, sortable, paginated IndexedDB detection history and session summaries.',
  dependencies: ['analytics-engine', 'storage-engine'],
});

export const REPORTS_CONTRACT = Object.freeze({
  id: 'analytics-reports',
  name: 'Analytical Reporting & Export Engine',
  domain: 'analytics',
  phase: 'Phase 05',
  milestone: 'P05-M04',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Session analytical report builder with CSV, JSON, and browser Print-to-PDF export.',
  dependencies: ['analytics-engine', 'detection-history'],
});

const TIME_RANGE_MS = Object.freeze({
  '5m': 5 * 60 * 1000,
  '15m': 15 * 60 * 1000,
  '30m': 30 * 60 * 1000,
  '1h': 60 * 60 * 1000,
});

const MAX_LIVE_SERIES = 180;

function formatShortTime(tsMs) {
  const d = new Date(tsMs);
  return Number.isNaN(d.getTime()) ? '—' : d.toTimeString().slice(0, 8);
}

function classifySourceBucket(cameraSource = '', deviceId = '') {
  const s = `${cameraSource} ${deviceId}`.toLowerCase();
  if (s.includes('phone') || s.includes('mobile') || s.includes('android') || s.includes('rear') || s.includes('front')) {
    return 'Smartphone Camera';
  }
  if (s.includes('desktop') || s.includes('webcam') || s.includes('local') || s.includes('camera')) {
    return 'Desktop Camera';
  }
  return cameraSource ? String(cameraSource) : 'Desktop Camera';
}

export class AnalyticsEngine {
  /**
   * @param {{
   *   stateStore: import('../core/state-store.js').StateStore,
   *   eventBus: import('../core/event-bus.js').EventBus,
   *   storageManager?: import('../storage/storage-manager.js').StorageManager | null,
   *   configManager?: import('../core/config.js').ConfigManager | null,
   *   logger?: import('../core/logger.js').Logger | null,
   * }} deps
   */
  constructor({ stateStore, eventBus, storageManager = null, configManager = null, logger = null }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
    this.storageManager = storageManager;
    this.configManager = configManager;
    this.logger = logger;

    // IndexedDB cached snapshots (refreshed cleanly on init & storage changes)
    this._dbDetectionSessions = [];
    this._dbDetectionRecords = [];
    this._dbFaceSessions = [];
    this._dbFaceRecords = [];
    this._dbTrackingRecords = [];

    // Live in-memory time-series buffers (bounded to prevent memory growth)
    this._liveDetectionSamples = []; // { ts, count, sessionId, deviceId, cameraSource }
    this._liveMovementSamples = [];  // { ts, moving, stationary, sessionId, cameraSource }
    this._liveTrackingSamples = [];  // { ts, active, lost, predictions, sessionId, cameraSource }
    this._liveRecordsBuffer = [];    // Latest live normalized records before IndexedDB batch flush

    this._lastStateSyncAt = 0;
    this._unsubs = [];
  }

  async init() {
    this._unsubs.push(
      this.eventBus.on(EVENTS.DETECTION_UPDATED, (p) => this._onDetectionUpdated(p)),
      this.eventBus.on(EVENTS.FACE_DETECTION_UPDATED, (p) => this._onFaceUpdated(p)),
      this.eventBus.on(EVENTS.TRACKING_UPDATED, (p) => this._onTrackingUpdated(p)),
      this.eventBus.on(EVENTS.STORAGE_UPDATED, () => {
        void this.refreshFromStorage();
      })
    );

    await this.refreshFromStorage();
  }

  async refreshFromStorage() {
    if (!this.storageManager) {
      this._publishSnapshot();
      return;
    }

    try {
      const [detSes, detRecs, faceSes, faceRecs, trkRecs] = await Promise.all([
        this.storageManager.getAll(DB_CONFIG.STORES.DETECTION_SESSIONS),
        this.storageManager.getAll(DB_CONFIG.STORES.DETECTION_RECORDS),
        this.storageManager.getAll(DB_CONFIG.STORES.FACE_SESSIONS),
        this.storageManager.getAll(DB_CONFIG.STORES.FACE_DETECTION_RECORDS),
        this.storageManager.getAll(DB_CONFIG.STORES.TRACKING_RECORDS),
      ]);

      this._dbDetectionSessions = Array.isArray(detSes) ? detSes : [];
      this._dbDetectionRecords = Array.isArray(detRecs) ? detRecs : [];
      this._dbFaceSessions = Array.isArray(faceSes) ? faceSes : [];
      this._dbFaceRecords = Array.isArray(faceRecs) ? faceRecs : [];
      this._dbTrackingRecords = Array.isArray(trkRecs) ? trkRecs : [];
    } catch (err) {
      this.logger?.warn('Analytics', `Storage refresh warning: ${err?.message || err}`);
    }

    this._publishSnapshot({ force: true });
  }

  _onDetectionUpdated(payload) {
    if (!payload) return;
    const ts = payload.timestamp ? Date.parse(payload.timestamp) || Date.now() : Date.now();
    const detections = Array.isArray(payload.detections) ? payload.detections : [];

    this._liveDetectionSamples.push({
      ts,
      count: detections.length,
      sessionId: payload.sessionId || null,
      deviceId: payload.deviceId || 'local-device',
      cameraSource: payload.cameraSource || 'Desktop Camera',
    });
    if (this._liveDetectionSamples.length > MAX_LIVE_SERIES) {
      this._liveDetectionSamples.splice(0, this._liveDetectionSamples.length - MAX_LIVE_SERIES);
    }

    // Keep lightweight live normalized records for instant analytics before batch flush
    for (const d of detections.slice(0, 6)) {
      this._liveRecordsBuffer.push({
        detectionId: `${payload.sessionId || 'LIVE'}-${d.detectionId}`,
        sessionId: payload.sessionId || 'LIVE',
        timestamp: d.timestamp || payload.timestamp || new Date(ts).toISOString(),
        timestampMs: ts,
        deviceId: payload.deviceId || 'local-device',
        cameraSource: payload.cameraSource || 'Desktop Camera',
        category: d.category || 'object',
        group: d.group || classifyCategoryGroup(d.category),
        confidence: Number(d.confidence ?? 0),
        trackingId: null,
        movementStatus: null,
        facialCues: [],
        sourceType: 'object',
      });
    }
    if (this._liveRecordsBuffer.length > 300) {
      this._liveRecordsBuffer.splice(0, this._liveRecordsBuffer.length - 300);
    }

    this._publishSnapshot();
  }

  _onFaceUpdated(payload) {
    if (!payload) return;
    const ts = payload.timestamp ? Date.parse(payload.timestamp) || Date.now() : Date.now();
    const faces = Array.isArray(payload.publicFaces) ? payload.publicFaces : [];
    if (faces.length > 0) {
      const f0 = faces[0];
      this._liveRecordsBuffer.push({
        detectionId: `${payload.sessionId || 'FACE'}-${f0.detectionId}`,
        sessionId: payload.sessionId || 'FACE',
        timestamp: payload.timestamp || new Date(ts).toISOString(),
        timestampMs: ts,
        deviceId: payload.deviceId || 'local-device',
        cameraSource: payload.cameraSource || 'Desktop Camera',
        category: 'face',
        group: 'faces',
        confidence: Number(f0.confidence ?? 0),
        trackingId: null,
        movementStatus: null,
        facialCues: (f0.cues || []).map((c) => c.label),
        sourceType: 'face',
      });
      if (this._liveRecordsBuffer.length > 300) {
        this._liveRecordsBuffer.splice(0, this._liveRecordsBuffer.length - 300);
      }
    }
    this._publishSnapshot();
  }

  _onTrackingUpdated(payload) {
    if (!payload) return;
    const ts = Number.isFinite(Number(payload.timestampMs)) ? Number(payload.timestampMs) : Date.now();
    const sum = payload.summary || {};

    this._liveMovementSamples.push({
      ts,
      moving: Number(sum.movingCount || 0),
      stationary: Number(sum.stationaryCount || 0),
      sessionId: payload.sessionId || null,
      cameraSource: payload.cameraSource || 'Desktop Camera',
    });
    if (this._liveMovementSamples.length > MAX_LIVE_SERIES) {
      this._liveMovementSamples.splice(0, this._liveMovementSamples.length - MAX_LIVE_SERIES);
    }

    this._liveTrackingSamples.push({
      ts,
      active: Number(sum.activeCount || 0),
      lost: Number(sum.lostCount || 0),
      predictions: Number(sum.predictionsAvailable || 0),
      sessionId: payload.sessionId || null,
      cameraSource: payload.cameraSource || 'Desktop Camera',
    });
    if (this._liveTrackingSamples.length > MAX_LIVE_SERIES) {
      this._liveTrackingSamples.splice(0, this._liveTrackingSamples.length - MAX_LIVE_SERIES);
    }

    // Backfill trackingId & movementStatus onto latest live buffer records in same session
    const tracks = Array.isArray(payload.tracks) ? payload.tracks : [];
    if (tracks.length > 0 && this._liveRecordsBuffer.length > 0) {
      const byDetId = new Map(tracks.map((t) => [t.detectionId, t]));
      for (let i = Math.max(0, this._liveRecordsBuffer.length - 12); i < this._liveRecordsBuffer.length; i++) {
        const rec = this._liveRecordsBuffer[i];
        const shortDetId = String(rec.detectionId).split('-').slice(-2).join('-');
        const trk = byDetId.get(shortDetId) || byDetId.get(rec.detectionId);
        if (trk) {
          rec.trackingId = trk.trackingId;
          rec.movementStatus = trk.movement?.direction || trk.movement?.status || null;
        }
      }
    }

    this._publishSnapshot();
  }

  /**
   * Build unified, deduplicated normalized history records from IndexedDB + active live buffer.
   */
  getUnifiedRecords() {
    const byId = new Map();

    // Map sessionId -> cameraSource from stored sessions for records missing cameraSource
    const sessionCamMap = new Map();
    for (const s of this._dbDetectionSessions) {
      if (s?.sessionId) sessionCamMap.set(s.sessionId, s.cameraSource || 'Desktop Camera');
    }
    for (const s of this._dbFaceSessions) {
      if (s?.sessionId) sessionCamMap.set(s.sessionId, s.cameraSource || 'Desktop Camera');
    }

    // Index tracking records by session+category for optional tracking metadata enrichment
    const trackBySessionCat = new Map();
    for (const tr of this._dbTrackingRecords) {
      const key = `${tr.sessionId}::${tr.category}`;
      if (!trackBySessionCat.has(key)) trackBySessionCat.set(key, tr);
    }

    for (const r of this._dbDetectionRecords) {
      const tsMs = Date.parse(r.timestamp || '') || 0;
      const tr = trackBySessionCat.get(`${r.sessionId}::${r.category}`);
      byId.set(r.recordId, {
        detectionId: r.recordId,
        sessionId: r.sessionId || 'Unknown',
        timestamp: r.timestamp || '',
        timestampMs: tsMs,
        deviceId: r.deviceId || 'local-device',
        cameraSource: r.cameraSource || sessionCamMap.get(r.sessionId) || 'Desktop Camera',
        category: r.category || 'object',
        group: classifyCategoryGroup(r.category),
        confidence: Number.isFinite(Number(r.confidence)) ? Number(r.confidence) : null,
        trackingId: r.trackingId || tr?.shortTrackingId || null,
        movementStatus: tr?.movementDirection || null,
        facialCues: [],
        sourceType: 'object',
      });
    }

    for (const f of this._dbFaceRecords) {
      const tsMs = Date.parse(f.timestamp || '') || 0;
      byId.set(f.recordId, {
        detectionId: f.recordId,
        sessionId: f.sessionId || 'Unknown',
        timestamp: f.timestamp || '',
        timestampMs: tsMs,
        deviceId: f.deviceId || 'local-device',
        cameraSource: f.cameraSource || sessionCamMap.get(f.sessionId) || 'Desktop Camera',
        category: 'face',
        group: 'faces',
        confidence: Number.isFinite(Number(f.confidence)) ? Number(f.confidence) : null,
        trackingId: null,
        movementStatus: null,
        facialCues: Array.isArray(f.cues) ? f.cues.slice() : [],
        sourceType: 'face',
      });
    }

    for (const live of this._liveRecordsBuffer) {
      if (!byId.has(live.detectionId)) {
        byId.set(live.detectionId, { ...live });
      }
    }

    return Array.from(byId.values());
  }

  /**
   * Filter unified records by time range, session, device, camera source, category, confidence, and search.
   */
  filterRecords(records, filters = {}) {
    const now = Date.now();
    const tr = filters.timeRange || 'all';
    const activeDetSes = this.stateStore.getSlice('detection')?.sessionId;
    const activeFaceSes = this.stateStore.getSlice('face')?.sessionId;

    let minTs = 0;
    let maxTs = Infinity;
    if (TIME_RANGE_MS[tr]) {
      minTs = now - TIME_RANGE_MS[tr];
    } else if (tr === 'custom') {
      if (filters.customFrom) {
        const parsed = Date.parse(filters.customFrom);
        if (Number.isFinite(parsed)) minTs = parsed;
      }
      if (filters.customTo) {
        const parsed = Date.parse(filters.customTo);
        if (Number.isFinite(parsed)) maxTs = parsed + 24 * 60 * 60 * 1000 - 1;
      }
    }

    const search = String(filters.search || '').trim().toLowerCase();
    const dateFilter = String(filters.date || '').trim(); // YYYY-MM-DD
    const minConf = Number.isFinite(Number(filters.minConfidence)) ? Number(filters.minConfidence) : 0;
    const maxConf = Number.isFinite(Number(filters.maxConfidence)) ? Number(filters.maxConfidence) : 1;

    return records.filter((r) => {
      if (tr === 'session') {
        const matchesActive = (activeDetSes && r.sessionId === activeDetSes) || (activeFaceSes && r.sessionId === activeFaceSes);
        if (!matchesActive && (activeDetSes || activeFaceSes)) return false;
      }
      if (minTs > 0 && r.timestampMs < minTs) return false;
      if (maxTs < Infinity && r.timestampMs > maxTs) return false;
      if (filters.sessionId && filters.sessionId !== 'all' && r.sessionId !== filters.sessionId) return false;
      if (filters.deviceId && filters.deviceId !== 'all' && r.deviceId !== filters.deviceId) return false;
      if (filters.cameraSource && filters.cameraSource !== 'all' && r.cameraSource !== filters.cameraSource) return false;
      if (filters.category && filters.category !== 'all' && r.category !== filters.category && r.group !== filters.category) return false;
      if (dateFilter && !String(r.timestamp || '').startsWith(dateFilter)) return false;
      if (r.confidence !== null) {
        if (r.confidence < minConf || r.confidence > maxConf) return false;
      }
      if (search) {
        const hay = `${r.detectionId} ${r.category} ${r.group} ${r.sessionId} ${r.cameraSource} ${r.trackingId || ''} ${r.movementStatus || ''} ${(r.facialCues || []).join(' ')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });
  }

  /**
   * Paginated, sorted Detection History query (Milestone 03).
   */
  queryHistory(options = {}) {
    const all = this.getUnifiedRecords();
    const filtered = this.filterRecords(all, options);
    const sortDir = options.sort === 'oldest' ? 'oldest' : 'newest';
    filtered.sort((a, b) => (sortDir === 'oldest' ? a.timestampMs - b.timestampMs : b.timestampMs - a.timestampMs));

    const pageSize = Math.max(5, Math.min(100, Number(options.pageSize || 20)));
    const totalCount = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const page = Math.max(1, Math.min(totalPages, Number(options.page || 1)));
    const start = (page - 1) * pageSize;

    return {
      items: filtered.slice(start, start + pageSize),
      filteredRecords: filtered,
      totalCount,
      page,
      pageSize,
      totalPages,
    };
  }

  /**
   * Unified Overview Counters combining live engine state + persisted session data (Milestone 01).
   */
  computeOverview() {
    const st = this.stateStore.getState();
    const det = st.detection || {};
    const face = st.face || {};
    const trk = st.tracking || {};
    const cam = st.camera || {};
    const sync = st.sync || {};

    // Aggregate historical session totals + avoid double-counting active live session
    let histTotalDet = 0;
    let histPeople = 0;
    let histAnimals = 0;
    let histVehicles = 0;
    let histGeneral = 0;
    for (const s of this._dbDetectionSessions) {
      if (det.running && s.sessionId === det.sessionId) continue;
      const sum = s.summary || {};
      histTotalDet += Number(sum.totalObservations || 0);
      histPeople += Number(sum.peopleObservations || 0);
      histAnimals += Number(sum.animalObservations || 0);
      const dist = sum.categoryDistribution || {};
      for (const [cat, cnt] of Object.entries(dist)) {
        const grp = classifyCategoryGroup(cat);
        if (grp === 'vehicles') histVehicles += Number(cnt || 0);
        else if (grp !== 'people' && grp !== 'animals') histGeneral += Number(cnt || 0);
      }
    }

    // Live session observations
    const liveDist = det.analytics?.categoryDistribution || {};
    let liveVehicles = 0;
    let liveGeneral = 0;
    for (const [cat, cnt] of Object.entries(liveDist)) {
      const grp = classifyCategoryGroup(cat);
      if (grp === 'vehicles') liveVehicles += Number(cnt || 0);
      else if (grp !== 'people' && grp !== 'animals') liveGeneral += Number(cnt || 0);
    }

    const totalPeople = histPeople + Number(det.analytics?.peopleObservations || 0);
    const totalAnimals = histAnimals + Number(det.analytics?.animalObservations || 0);
    const totalVehicles = histVehicles + liveVehicles;
    const totalGeneralObjects = histGeneral + liveGeneral;

    let histFaces = 0;
    const combinedCueCounts = {};
    for (const fs of this._dbFaceSessions) {
      if (face.running && fs.sessionId === face.sessionId) continue;
      histFaces += Number(fs.summary?.totalFaceObservations || 0);
      for (const [k, v] of Object.entries(fs.summary?.cueCounts || {})) {
        combinedCueCounts[k] = (combinedCueCounts[k] || 0) + Number(v || 0);
      }
    }
    for (const [k, v] of Object.entries(face.analytics?.cueCounts || {})) {
      combinedCueCounts[k] = (combinedCueCounts[k] || 0) + Number(v || 0);
    }

    const totalFaces = histFaces + Number(face.analytics?.totalFaceObservations || 0);
    const totalObjectDetections = histTotalDet + Number(det.analytics?.totalObservations || 0);
    const totalDetections = totalObjectDetections + totalFaces;
    const activeDetections = Number(det.counters?.totalActive || 0) + Number(face.currentFaces || 0);
    const activeCameraSessions = (cam.active ? 1 : 0) + (cam.smartphoneRemote?.streamActive ? 1 : 0);

    return {
      totalDetections,
      activeDetections,
      totalPeople,
      totalAnimals,
      totalVehicles,
      totalObjects: totalGeneralObjects + totalVehicles,
      totalFaces,
      activeTracked: Number(trk.summary?.activeCount || 0),
      movingObjects: Number(trk.summary?.movingCount || 0),
      stationaryObjects: Number(trk.summary?.stationaryCount || 0),
      lostTracks: Number(trk.summary?.lostCount || 0),
      predictionsAvailable: Number(trk.summary?.predictionsAvailable || 0),
      activeCameraSessions,
      connectedDevices: Number(sync.pairedDevices || 0),
      categories: {
        people: totalPeople,
        animals: totalAnimals,
        vehicles: totalVehicles,
        general: totalGeneralObjects,
        faces: totalFaces,
      },
      facialCueCounts: combinedCueCounts,
      movementDirections: { ...(trk.summary?.directionCounts || {}) },
    };
  }

  /**
   * Compute ALL 7 Real-Time & Historical Chart Datasets from actual data (Milestone 02).
   */
  computeChartDatasets(filters = {}) {
    const allRecords = this.getUnifiedRecords();
    const records = this.filterRecords(allRecords, filters);

    // 1. Detection Activity Timeline (merge live buckets or bucket filtered records)
    const timelineBuckets = new Map();
    for (const r of records) {
      if (!r.timestampMs) continue;
      // Group into clean 15-second or 1-minute buckets depending on span
      const bucketMs = Math.floor(r.timestampMs / 15000) * 15000;
      timelineBuckets.set(bucketMs, (timelineBuckets.get(bucketMs) || 0) + 1);
    }
    const detectionTimeline = Array.from(timelineBuckets.entries())
      .sort((a, b) => a[0] - b[0])
      .slice(-24)
      .map(([ts, count]) => ({ label: formatShortTime(ts), value: count, ts }));

    // 2. Object Category Distribution
    const catMap = {};
    for (const r of records) {
      const lbl = r.category || 'object';
      catMap[lbl] = (catMap[lbl] || 0) + 1;
    }
    const categoryDistribution = Object.entries(catMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([label, value]) => ({ label, value }));

    // 3. Detection Source Comparison (Desktop vs Smartphone Camera)
    const srcMap = {};
    for (const r of records) {
      const bucket = classifySourceBucket(r.cameraSource, r.deviceId);
      srcMap[bucket] = (srcMap[bucket] || 0) + 1;
    }
    const sourceComparison = Object.entries(srcMap).map(([label, value]) => ({ label, value }));

    // 4. Detection Confidence Overview (5 real confidence buckets)
    const confBuckets = [
      { label: '< 50%', min: 0, max: 0.5, value: 0 },
      { label: '50–64%', min: 0.5, max: 0.65, value: 0 },
      { label: '65–79%', min: 0.65, max: 0.8, value: 0 },
      { label: '80–89%', min: 0.8, max: 0.9, value: 0 },
      { label: '90–100%', min: 0.9, max: 1.01, value: 0 },
    ];
    let confTotal = 0;
    for (const r of records) {
      if (r.confidence === null) continue;
      confTotal += 1;
      for (const b of confBuckets) {
        if (r.confidence >= b.min && r.confidence < b.max) {
          b.value += 1;
          break;
        }
      }
    }
    const confidenceOverview = confTotal > 0 ? confBuckets.map(({ label, value }) => ({ label, value })) : [];

    // 5. Movement Activity Chart (Moving vs Stationary over time)
    let moveSamples = this._liveMovementSamples.filter((s) => {
      if (filters.sessionId && filters.sessionId !== 'all' && s.sessionId !== filters.sessionId) return false;
      if (filters.cameraSource && filters.cameraSource !== 'all' && s.cameraSource !== filters.cameraSource) return false;
      return true;
    });
    // Fall back to historical tracking_records movement distribution when no live samples exist
    if (moveSamples.length === 0 && this._dbTrackingRecords.length > 0) {
      const filtTracks = this._dbTrackingRecords.filter((t) => {
        if (filters.sessionId && filters.sessionId !== 'all' && t.sessionId !== filters.sessionId) return false;
        if (filters.cameraSource && filters.cameraSource !== 'all' && t.cameraSource !== filters.cameraSource) return false;
        return true;
      });
      const byBucket = new Map();
      for (const t of filtTracks) {
        const ts = Date.parse(t.lastSeen || t.firstSeen || '') || 0;
        if (!ts) continue;
        const b = Math.floor(ts / 15000) * 15000;
        const cur = byBucket.get(b) || { ts: b, moving: 0, stationary: 0 };
        if (t.movementDirection === MOVEMENT_STATES.STATIONARY) cur.stationary += 1;
        else if (t.movementDirection && t.movementDirection !== MOVEMENT_STATES.INSUFFICIENT_DATA) cur.moving += 1;
        byBucket.set(b, cur);
      }
      moveSamples = Array.from(byBucket.values()).sort((a, b) => a.ts - b.ts);
    }
    const movementActivity = moveSamples.slice(-24).map((s) => ({
      label: formatShortTime(s.ts),
      moving: s.moving,
      stationary: s.stationary,
      ts: s.ts,
    }));

    // 6. Facial Cue Activity (observable cues only)
    const cueMap = {};
    for (const r of records) {
      if (!Array.isArray(r.facialCues)) continue;
      for (const cue of r.facialCues) {
        cueMap[cue] = (cueMap[cue] || 0) + 1;
      }
    }
    const facialCueActivity = Object.entries(cueMap)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([label, value]) => ({ label, value }));

    // 7. Tracking Activity Timeline
    let trkSamples = this._liveTrackingSamples.filter((s) => {
      if (filters.sessionId && filters.sessionId !== 'all' && s.sessionId !== filters.sessionId) return false;
      if (filters.cameraSource && filters.cameraSource !== 'all' && s.cameraSource !== filters.cameraSource) return false;
      return true;
    });
    if (trkSamples.length === 0 && this._dbTrackingRecords.length > 0) {
      const filtTracks = this._dbTrackingRecords.filter((t) => {
        if (filters.sessionId && filters.sessionId !== 'all' && t.sessionId !== filters.sessionId) return false;
        if (filters.cameraSource && filters.cameraSource !== 'all' && t.cameraSource !== filters.cameraSource) return false;
        return true;
      });
      const byBucket = new Map();
      for (const t of filtTracks) {
        const ts = Date.parse(t.lastSeen || t.firstSeen || '') || 0;
        if (!ts) continue;
        const b = Math.floor(ts / 15000) * 15000;
        const cur = byBucket.get(b) || { ts: b, active: 0, predictions: 0 };
        cur.active += 1;
        if (t.predictionState === PREDICTION_STATES.AVAILABLE) cur.predictions += 1;
        byBucket.set(b, cur);
      }
      trkSamples = Array.from(byBucket.values()).sort((a, b) => a.ts - b.ts);
    }
    const trackingTimeline = trkSamples.slice(-24).map((s) => ({
      label: formatShortTime(s.ts),
      active: s.active,
      predictions: s.predictions,
      ts: s.ts,
    }));

    return {
      recordCount: records.length,
      detectionTimeline,
      categoryDistribution,
      sourceComparison,
      confidenceOverview,
      movementActivity,
      facialCueActivity,
      trackingTimeline,
    };
  }

  /**
   * Session History combining object, face, and tracking summaries (Milestone 03).
   */
  getSessionSummaries() {
    const map = new Map();

    const ensure = (sid, base = {}) => {
      if (!map.has(sid)) {
        map.set(sid, {
          sessionId: sid,
          deviceId: base.deviceId || 'local-device',
          cameraSource: base.cameraSource || 'Desktop Camera',
          startTime: base.startTime || null,
          endTime: base.endTime || null,
          status: base.status || 'completed',
          durationSec: 0,
          totalDetections: 0,
          categoryDistribution: {},
          trackingSummary: { totalTracks: 0, movingTracks: 0, stationaryTracks: 0 },
          movementSummary: {},
          facialCueSummary: {},
        });
      }
      return map.get(sid);
    };

    for (const s of this._dbDetectionSessions) {
      const entry = ensure(s.sessionId, s);
      entry.totalDetections += Number(s.summary?.totalObservations || 0);
      for (const [k, v] of Object.entries(s.summary?.categoryDistribution || {})) {
        entry.categoryDistribution[k] = (entry.categoryDistribution[k] || 0) + Number(v || 0);
      }
      if (s.startTime && (!entry.startTime || s.startTime < entry.startTime)) entry.startTime = s.startTime;
      if (s.endTime && (!entry.endTime || s.endTime > entry.endTime)) entry.endTime = s.endTime;
    }

    for (const fs of this._dbFaceSessions) {
      const entry = ensure(fs.sessionId, fs);
      const faceObs = Number(fs.summary?.totalFaceObservations || 0);
      entry.totalDetections += faceObs;
      if (faceObs > 0) {
        entry.categoryDistribution.face = (entry.categoryDistribution.face || 0) + faceObs;
      }
      for (const [k, v] of Object.entries(fs.summary?.cueCounts || {})) {
        entry.facialCueSummary[k] = (entry.facialCueSummary[k] || 0) + Number(v || 0);
      }
      if (fs.startTime && (!entry.startTime || fs.startTime < entry.startTime)) entry.startTime = fs.startTime;
      if (fs.endTime && (!entry.endTime || fs.endTime > entry.endTime)) entry.endTime = fs.endTime;
    }

    for (const tr of this._dbTrackingRecords) {
      const entry = ensure(tr.sessionId, {
        deviceId: tr.deviceId,
        cameraSource: tr.cameraSource,
        startTime: tr.firstSeen,
        endTime: tr.lastSeen,
      });
      entry.trackingSummary.totalTracks += 1;
      const dir = tr.movementDirection || MOVEMENT_STATES.INSUFFICIENT_DATA;
      entry.movementSummary[dir] = (entry.movementSummary[dir] || 0) + 1;
      if (dir === MOVEMENT_STATES.STATIONARY) entry.trackingSummary.stationaryTracks += 1;
      else if (dir !== MOVEMENT_STATES.INSUFFICIENT_DATA) entry.trackingSummary.movingTracks += 1;
    }

    const sessions = Array.from(map.values()).map((s) => {
      const t0 = s.startTime ? Date.parse(s.startTime) : NaN;
      const t1 = s.endTime ? Date.parse(s.endTime) : Date.now();
      s.durationSec = Number.isFinite(t0) && Number.isFinite(t1) ? Math.max(0, Math.round((t1 - t0) / 1000)) : 0;
      return s;
    });

    sessions.sort((a, b) => String(b.startTime || '').localeCompare(String(a.startTime || '')));
    return sessions;
  }

  getFilterOptions() {
    const records = this.getUnifiedRecords();
    const sessions = this.getSessionSummaries();
    const sessionIds = [...new Set([...sessions.map((s) => s.sessionId), ...records.map((r) => r.sessionId)].filter(Boolean))];
    const deviceIds = [...new Set(records.map((r) => r.deviceId).filter(Boolean))];
    const cameraSources = [...new Set(records.map((r) => r.cameraSource).filter(Boolean))];
    const categories = [...new Set(records.map((r) => r.category).filter(Boolean))].sort();
    return { sessionIds, deviceIds, cameraSources, categories };
  }

  async deleteSession(sessionId, { confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation required before deleting a session.' };
    }
    if (!sessionId || !this.storageManager) return { ok: false, error: 'Invalid sessionId or storage unavailable.' };

    await this.storageManager.delete(DB_CONFIG.STORES.DETECTION_SESSIONS, sessionId);
    await this.storageManager.delete(DB_CONFIG.STORES.FACE_SESSIONS, sessionId);

    for (const r of this._dbDetectionRecords) {
      if (r.sessionId === sessionId) await this.storageManager.delete(DB_CONFIG.STORES.DETECTION_RECORDS, r.recordId);
    }
    for (const f of this._dbFaceRecords) {
      if (f.sessionId === sessionId) await this.storageManager.delete(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, f.recordId);
    }
    for (const t of this._dbTrackingRecords) {
      if (t.sessionId === sessionId) await this.storageManager.delete(DB_CONFIG.STORES.TRACKING_RECORDS, t.trackingId);
    }

    this._liveRecordsBuffer = this._liveRecordsBuffer.filter((r) => r.sessionId !== sessionId);
    await this.refreshFromStorage();
    this.logger?.warn('Analytics', `Deleted session "${sessionId}" and its associated records.`);
    return { ok: true, sessionId };
  }

  async clearAllHistory({ confirmed = false } = {}) {
    if (!confirmed) {
      return { ok: false, requiresConfirmation: true, error: 'Explicit user confirmation required before clearing all detection history.' };
    }
    if (this.storageManager) {
      await this.storageManager.clearStore(DB_CONFIG.STORES.DETECTION_SESSIONS, { confirmed: true });
      await this.storageManager.clearStore(DB_CONFIG.STORES.DETECTION_RECORDS, { confirmed: true });
      await this.storageManager.clearStore(DB_CONFIG.STORES.FACE_SESSIONS, { confirmed: true });
      await this.storageManager.clearStore(DB_CONFIG.STORES.FACE_DETECTION_RECORDS, { confirmed: true });
      await this.storageManager.clearStore(DB_CONFIG.STORES.TRACKING_RECORDS, { confirmed: true });
      await this.storageManager.clearStore(DB_CONFIG.STORES.ANALYTICS_SUMMARIES, { confirmed: true });
    }
    this._liveDetectionSamples = [];
    this._liveMovementSamples = [];
    this._liveTrackingSamples = [];
    this._liveRecordsBuffer = [];
    await this.refreshFromStorage();
    this.logger?.warn('Analytics', 'Cleared all stored detection, facial, and tracking history.');
    return { ok: true };
  }

  _publishSnapshot({ force = false } = {}) {
    const now = Date.now();
    if (!force && now - this._lastStateSyncAt < 350) return;
    this._lastStateSyncAt = now;

    const overview = this.computeOverview();
    const sessions = this.getSessionSummaries();
    const filterOptions = this.getFilterOptions();
    const prefs = {
      ...DEFAULT_CONFIG.analyticsPreferences,
      ...(this.configManager?.get('analyticsPreferences') || {}),
    };

    this.stateStore.updateSlice('analytics', {
      implemented: true,
      lastUpdatedAt: new Date(now).toISOString(),
      timeRange: prefs.timeRange || 'all',
      overview,
      sessions: sessions.slice(0, 50),
      filterOptions,
    });

    this.eventBus.emit(EVENTS.ANALYTICS_UPDATED, {
      overview,
      sessionCount: sessions.length,
      timestamp: new Date(now).toISOString(),
    });
  }

  destroy() {
    for (const u of this._unsubs) u();
    this._unsubs = [];
  }
}
