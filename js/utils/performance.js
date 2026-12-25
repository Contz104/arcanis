/**
 * ARCANIS — The Arcane Vision Engine
 * Performance Profile & Live Telemetry Utilities (Phase 03 — Milestone 06)
 *
 * Provides adaptive performance profile lookup, capped DPR calculation,
 * genuine rolling FPS measurement, optional Chromium memory readout, and
 * overloaded-device adaptation logic. Never fabricates unsupported metrics.
 */

import { PERFORMANCE_PROFILES } from './constants.js';

/**
 * Retrieve a performance profile configuration object by profile ID.
 * Falls back safely to Balanced Mode.
 * @param {string} profileId
 */
export function getPerformanceProfile(profileId) {
  const profiles = Object.values(PERFORMANCE_PROFILES);
  return profiles.find((profile) => profile.id === profileId) || PERFORMANCE_PROFILES.BALANCED;
}

/**
 * Compute capped device pixel ratio for HTML5 Canvas 2D according to active profile.
 * @param {string} profileId
 * @returns {number}
 */
export function getCappedDevicePixelRatio(profileId) {
  const profile = getPerformanceProfile(profileId);
  const rawDpr = typeof window !== 'undefined' && window.devicePixelRatio ? window.devicePixelRatio : 1;
  return Math.min(rawDpr, profile.maxDpr);
}

/**
 * Genuine sliding-window FPS meter.
 * Returns null when insufficient live frames have been recorded (never fabricates FPS).
 */
export class RollingFpsMeter {
  constructor(windowMs = 2000) {
    this._windowMs = Math.max(500, Number(windowMs) || 2000);
    this._timestamps = [];
  }

  recordFrame(nowMs = Date.now()) {
    const t = Number(nowMs);
    if (!Number.isFinite(t)) return;
    this._timestamps.push(t);
    this._prune(t);
  }

  getFps(nowMs = Date.now()) {
    this._prune(nowMs);
    if (this._timestamps.length < 2) return null;
    const spanMs = this._timestamps[this._timestamps.length - 1] - this._timestamps[0];
    if (spanMs <= 0) return null;
    const fps = ((this._timestamps.length - 1) / spanMs) * 1000;
    return Number(Math.min(120, Math.max(0, fps)).toFixed(1));
  }

  reset() {
    this._timestamps = [];
  }

  _prune(nowMs) {
    const cutoff = nowMs - this._windowMs;
    while (this._timestamps.length > 0 && this._timestamps[0] < cutoff) {
      this._timestamps.shift();
    }
    if (this._timestamps.length > 240) {
      this._timestamps.splice(0, this._timestamps.length - 240);
    }
  }
}

/**
 * Safely read browser JS heap memory metrics if supported (Chromium-family only).
 * Clearly reports Unavailable on browsers that do not expose performance.memory.
 */
export function readMemoryTelemetry() {
  if (
    typeof performance !== 'undefined' &&
    performance &&
    performance.memory &&
    Number.isFinite(performance.memory.usedJSHeapSize) &&
    Number.isFinite(performance.memory.jsHeapSizeLimit)
  ) {
    const usedMb = Number((performance.memory.usedJSHeapSize / (1024 * 1024)).toFixed(1));
    const totalMb = Number((performance.memory.totalJSHeapSize / (1024 * 1024)).toFixed(1));
    const limitMb = Number((performance.memory.jsHeapSizeLimit / (1024 * 1024)).toFixed(1));
    return {
      supported: true,
      usedMb,
      totalMb,
      limitMb,
      label: `${usedMb} MB / ${totalMb} MB`,
    };
  }

  return {
    supported: false,
    usedMb: null,
    totalMb: null,
    limitMb: null,
    label: 'Unavailable (Browser API unsupported)',
  };
}

/**
 * Evaluate current processing/rendering load and recommend adaptive profile adjustment.
 * @param {{
 *   renderMs?: number | null,
 *   processingMs?: number | null,
 *   objectCount?: number,
 *   currentProfileId?: string,
 *   adaptiveEnabled?: boolean,
 * }} metrics
 */
export function evaluateDeviceLoad({
  renderMs = 0,
  processingMs = 0,
  objectCount = 0,
  currentProfileId = 'balanced',
  adaptiveEnabled = true,
} = {}) {
  const rMs = Number(renderMs) || 0;
  const pMs = Number(processingMs) || 0;
  const count = Number(objectCount) || 0;

  let loadLevel = 'NORMAL';
  let recommendedProfileId = currentProfileId;
  let shouldStepDown = false;
  let reason = 'Pipeline operating within target frame budget.';

  if (rMs > 45 || pMs > 280 || (count >= 10 && rMs > 28)) {
    loadLevel = 'OVERLOADED';
    if (adaptiveEnabled && currentProfileId !== 'performance') {
      recommendedProfileId = 'performance';
      shouldStepDown = true;
      reason = `High latency detected (render ${rMs.toFixed(1)}ms, processing ${pMs.toFixed(1)}ms); stepping down to Performance profile.`;
    } else {
      reason = `High device load detected (render ${rMs.toFixed(1)}ms, processing ${pMs.toFixed(1)}ms).`;
    }
  } else if (rMs > 22 || pMs > 140 || count >= 8) {
    loadLevel = 'ELEVATED';
    if (adaptiveEnabled && currentProfileId === 'quality') {
      recommendedProfileId = 'balanced';
      shouldStepDown = true;
      reason = `Elevated pipeline load (render ${rMs.toFixed(1)}ms); stepping down to Balanced profile.`;
    } else {
      reason = `Elevated load (${count} active object(s), render ${rMs.toFixed(1)}ms).`;
    }
  }

  return {
    loadLevel,
    recommendedProfileId,
    shouldStepDown,
    reason,
  };
}
