/**
 * ARCANIS — Privacy & Responsible Detection Guard
 * Phase 01 — Milestone 01
 *
 * Enforces Section 13 privacy guarantees:
 * - Passively inspects camera permission status without ever triggering a prompt.
 * - Guarantees zero automatic camera activation on app load.
 * - Exposes machine-readable privacy invariants checked by automated tests.
 */

import { EVENTS, MODULE_STATUS, PRIVACY_RULES } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'privacy-guard',
  name: 'Privacy & Permission Guard',
  domain: 'privacy',
  phase: 'Phase 01',
  milestone: 'P01-M01',
  status: MODULE_STATUS.READY,
  implemented: true,
  description: 'Passively inspects browser permissions and enforces non-biometric, explicit-consent privacy invariants.',
  dependencies: ['core-app'],
});

export class PrivacyGuard {
  /**
   * @param {{ stateStore: import('../core/state-store.js').StateStore, eventBus: import('../core/event-bus.js').EventBus }} deps
   */
  constructor({ stateStore, eventBus }) {
    this.stateStore = stateStore;
    this.eventBus = eventBus;
  }

  /**
   * Passively check camera permission state using Permissions API if available.
   * NEVER calls navigator.mediaDevices.getUserMedia().
   */
  async inspectCameraPermission(env = {}) {
    const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
    let permission = 'unknown';

    if (!nav?.mediaDevices || typeof nav.mediaDevices.getUserMedia !== 'function') {
      permission = 'unsupported';
    } else if (nav.permissions && typeof nav.permissions.query === 'function') {
      try {
        const res = await nav.permissions.query({ name: 'camera' });
        permission = String(res?.state || 'prompt');
      } catch {
        permission = 'prompt';
      }
    } else {
      permission = 'prompt';
    }

    const snapshot = {
      cameraPermission: permission,
      cameraActive: false,
      autoActivationBlocked: true,
      biometricRecognition: false,
      localProcessingDefault: true,
      checkedAt: new Date().toISOString(),
    };

    this.stateStore.updateSlice('privacy', snapshot);
    this.eventBus.emit(EVENTS.PRIVACY_CHECKED, snapshot);
    return snapshot;
  }

  getRules() {
    return PRIVACY_RULES;
  }
}
