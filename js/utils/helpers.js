/**
 * ARCANIS — The Arcane Vision Engine
 * Shared Pure Utility Helpers
 */

/**
 * Clamp a numeric value within [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

/**
 * Linear interpolation between start and end by factor t in [0, 1].
 * @param {number} start
 * @param {number} end
 * @param {number} t
 * @returns {number}
 */
export function lerp(start, end, t) {
  return start + (end - start) * clamp(t, 0, 1);
}

/**
 * Format duration in milliseconds as HH:MM:SS.
 * @param {number} durationMs
 * @returns {string}
 */
export function formatDuration(durationMs) {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const hours = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const seconds = String(totalSeconds % 60).padStart(2, '0');
  return `${hours}:${minutes}:${seconds}`;
}

/**
 * Determine whether the current origin supports secure PWA / camera APIs.
 * @returns {boolean}
 */
export function isSecureOrigin() {
  return Boolean(window.isSecureContext);
}
