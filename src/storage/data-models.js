/**
 * ARCANIS — Detection & Synchronization Data Models (Phase 01 — Milestone 05)
 *
 * Documented, validated schemas for future Phase 02–06 data persistence.
 * Never fabricates records on its own; strictly validates structure and
 * prevents unsafe script injection or forbidden secret keys.
 */

import { SYNC_STATES, TRACKING_STATES } from '../utils/constants.js';
import { sanitizeText, validateSafePayload } from '../utils/sanitize.js';

function requireSafe(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Record must be a plain object.' };
  }
  return validateSafePayload(raw);
}

/**
 * Detection Session Model (Section 7.4)
 */
export function createDetectionSession(raw = {}) {
  const safe = requireSafe(raw);
  if (!safe.valid) throw new Error(safe.error);

  const nowIso = new Date().toISOString();
  const sessionId = sanitizeText(raw.sessionId || `SES-${Date.now().toString(36).toUpperCase()}`, 64);
  if (!sessionId) throw new Error('sessionId is required.');

  return {
    sessionId,
    deviceId: sanitizeText(raw.deviceId || 'local-device', 64),
    cameraSource: sanitizeText(raw.cameraSource || 'desktop-webcam', 64),
    startTime: typeof raw.startTime === 'string' ? raw.startTime : nowIso,
    endTime: typeof raw.endTime === 'string' ? raw.endTime : null,
    status: sanitizeText(raw.status || 'active', 32),
    summary: raw.summary && typeof raw.summary === 'object' ? { ...raw.summary } : {},
  };
}

/**
 * Detection Record Model (Section 7.4)
 */
export function createDetectionRecord(raw = {}) {
  const safe = requireSafe(raw);
  if (!safe.valid) throw new Error(safe.error);

  const recordId = sanitizeText(raw.recordId || `DET-${Date.now().toString(36).toUpperCase()}`, 64);
  const sessionId = sanitizeText(raw.sessionId || '', 64);
  const category = sanitizeText(raw.category || '', 48);
  if (!sessionId) throw new Error('DetectionRecord requires sessionId.');
  if (!category) throw new Error('DetectionRecord requires category.');

  const box = raw.boundingBox && typeof raw.boundingBox === 'object' ? raw.boundingBox : {};
  const confidence = Number(raw.confidence);

  return {
    recordId,
    sessionId,
    deviceId: sanitizeText(raw.deviceId || 'local-device', 64),
    category,
    trackingId: raw.trackingId ? sanitizeText(raw.trackingId, 64) : null,
    confidence: Number.isFinite(confidence) ? Math.max(0, Math.min(1, Number(confidence.toFixed(4)))) : null,
    boundingBox: {
      x: Number.isFinite(Number(box.x)) ? Number(box.x) : 0,
      y: Number.isFinite(Number(box.y)) ? Number(box.y) : 0,
      width: Number.isFinite(Number(box.width)) ? Math.max(0, Number(box.width)) : 0,
      height: Number.isFinite(Number(box.height)) ? Math.max(0, Number(box.height)) : 0,
    },
    timestamp: typeof raw.timestamp === 'string' ? raw.timestamp : new Date().toISOString(),
  };
}

/**
 * Device Record Model (Section 7.4)
 */
export function createDeviceRecord(raw = {}) {
  const safe = requireSafe(raw);
  if (!safe.valid) throw new Error(safe.error);

  const deviceId = sanitizeText(raw.deviceId || `DEV-${Date.now().toString(36).toUpperCase()}`, 64);
  const deviceName = sanitizeText(raw.deviceName || 'Unnamed ARCANIS Device', 80);
  if (!deviceId) throw new Error('DeviceRecord requires deviceId.');

  return {
    deviceId,
    deviceName,
    deviceType: sanitizeText(raw.deviceType || 'Desktop', 32),
    connectionStatus: sanitizeText(raw.connectionStatus || SYNC_STATES.DISCONNECTED, 32),
    lastSeen: typeof raw.lastSeen === 'string' ? raw.lastSeen : new Date().toISOString(),
    capabilities: raw.capabilities && typeof raw.capabilities === 'object' ? { ...raw.capabilities } : {},
  };
}

/**
 * Tracking Record Model (Section 7.4)
 */
export function createTrackingRecord(raw = {}) {
  const safe = requireSafe(raw);
  if (!safe.valid) throw new Error(safe.error);

  const trackingId = sanitizeText(raw.trackingId || `TRK-${Date.now().toString(36).toUpperCase()}`, 64);
  const sessionId = sanitizeText(raw.sessionId || '', 64);
  const category = sanitizeText(raw.category || '', 48);
  if (!sessionId) throw new Error('TrackingRecord requires sessionId.');
  if (!category) throw new Error('TrackingRecord requires category.');

  const nowIso = new Date().toISOString();
  const positions = Array.isArray(raw.positions)
    ? raw.positions
        .filter((p) => p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
        .map((p) => ({
          x: Number(p.x),
          y: Number(p.y),
          timestamp: typeof p.timestamp === 'string' ? p.timestamp : nowIso,
        }))
    : [];

  return {
    trackingId,
    sessionId,
    category,
    positions,
    firstSeen: typeof raw.firstSeen === 'string' ? raw.firstSeen : nowIso,
    lastSeen: typeof raw.lastSeen === 'string' ? raw.lastSeen : nowIso,
    status: sanitizeText(raw.status || TRACKING_STATES.NEW, 32),
  };
}
