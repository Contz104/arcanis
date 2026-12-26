/**
 * ARCANIS — Device Role & Runtime Profile Detector
 * Phase 01 — Milestone 01
 *
 * Identifies whether ARCANIS is running on a Desktop or Android/Mobile browser
 * and selects an honest recommended performance profile without claiming hardware
 * telemetry unavailable to standard Web APIs.
 */

import { DUAL_CAMERA_MODES, PERFORMANCE_PROFILES } from '../utils/constants.js';

export function detectDeviceProfile(env = {}) {
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
  const win = env.window ?? (typeof window !== 'undefined' ? window : null);

  const ua = String(nav?.userAgent || '');
  const width = Number(win?.innerWidth || 0);
  const height = Number(win?.innerHeight || 0);
  const touchSupported = Boolean(
    (nav && Number(nav.maxTouchPoints) > 0) || (win && 'ontouchstart' in win)
  );
  const cores = Number.isFinite(Number(nav?.hardwareConcurrency)) ? Number(nav.hardwareConcurrency) : null;

  const isAndroid = /Android/i.test(ua);
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|Mobile/i.test(ua);
  const isSmartphone = isAndroid || (isMobileUa && (width === 0 || width <= 900));

  let platform = 'Unknown';
  if (isAndroid) platform = 'Android';
  else if (/Windows/i.test(ua)) platform = 'Windows';
  else if (/Mac OS X|Macintosh/i.test(ua)) platform = 'macOS';
  else if (/Linux/i.test(ua)) platform = 'Linux';
  else if (/iPhone|iPad|iPod/i.test(ua)) platform = 'iOS';

  let browser = 'Unknown';
  if (/Edg\//i.test(ua)) browser = 'Microsoft Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Google Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';
  else if (!ua) browser = 'Non-Browser Runtime (Node)';

  let recommendedProfileId = PERFORMANCE_PROFILES.BALANCED.id;
  if (isSmartphone && cores !== null && cores <= 4) {
    recommendedProfileId = PERFORMANCE_PROFILES.PERFORMANCE.id;
  } else if (!isSmartphone && cores !== null && cores >= 8) {
    recommendedProfileId = PERFORMANCE_PROFILES.QUALITY.id;
  }

  return {
    role: isSmartphone ? 'Smartphone' : 'Desktop',
    platform,
    browser,
    touchSupported,
    hardwareConcurrency: cores,
    viewport: { width, height },
    recommendedProfileId,
    cameraMode: isSmartphone ? DUAL_CAMERA_MODES.SMARTPHONE_ONLY : DUAL_CAMERA_MODES.DESKTOP_ONLY,
  };
}
