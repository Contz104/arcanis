/**
 * ARCANIS — Unified Platform & Layout Detector (Phase 01 — Milestone 01–03)
 *
 * Bridges device role detection, capability detection, and responsive layout
 * selection (Desktop vs dedicated Smartphone interface).
 */

import { detectDeviceProfile } from '../core/device-profile.js';
import { detectSystemCapabilities } from '../core/system-capabilities.js';
import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'platform-detector',
  name: 'Platform & Capability Detector',
  domain: 'platform',
  phase: 'Phase 01',
  milestone: 'P01-M01',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Detects Desktop vs Android Smartphone runtime, browser APIs, and selects dedicated Desktop or Mobile interface.',
  dependencies: ['core-app'],
});

/**
 * Determine active layout mode ('desktop' | 'smartphone') respecting
 * user preference ('auto' | 'desktop' | 'smartphone') and viewport width.
 */
export function resolveActiveLayout(deviceProfile, uiMode = 'auto') {
  if (uiMode === 'desktop') return 'desktop';
  if (uiMode === 'smartphone') return 'smartphone';
  const width = Number(deviceProfile?.viewport?.width || 0);
  if (deviceProfile?.role === 'Smartphone') return 'smartphone';
  if (width > 0 && width <= 768) return 'smartphone';
  return 'desktop';
}

export { detectDeviceProfile, detectSystemCapabilities };
