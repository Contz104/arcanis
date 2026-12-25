/**
 * ARCANIS — The Arcane Vision Engine
 * Performance Profile Utilities (Foundation)
 *
 * Runtime FPS rolling telemetry and adaptive throttling hooks will be activated
 * alongside live camera/AI loops in subsequent milestones and Phase 03.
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
