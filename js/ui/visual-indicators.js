/**
 * ARCANIS — The Arcane Vision Engine
 * Reusable Visual Indicator System (Phase 03 — Milestone 02)
 *
 * Computes and renders genuine severity-coded visual indicators derived
 * strictly from actual live ARCANIS module states. Never fabricates alerts.
 */

import {
  CAMERA_STATES,
  ENVIRONMENT_STATUSES,
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'VisualIndicatorSystem',
  milestone: 'Phase 03 — Milestone 02',
  implemented: true,
});

/**
 * Evaluate live ARCANIS state into an array of genuine visual indicators.
 * @param {object} state
 * @returns {Array<{ id: string, label: string, severity: 'ready' | 'cyan' | 'warn' | 'error' | 'muted' | 'purple' }>}
 */
export function computeVisualIndicators(state) {
  if (!state || typeof state !== 'object') return [];
  const indicators = [];

  // 1. Camera Online / Offline
  if (state.camera?.status === CAMERA_STATES.ACTIVE) {
    indicators.push({ id: 'camera-live', label: 'Camera Live', severity: 'ready' });
  } else {
    indicators.push({ id: 'camera-offline', label: 'Camera Offline', severity: 'muted' });
  }

  // 2. Scanner Active
  if (state.environment?.scannerRunning && !state.environment?.scannerPaused) {
    indicators.push({ id: 'scanner-active', label: 'Scanner Active', severity: 'cyan' });
  }

  // 3. Processing
  if (
    state.perception?.liveActive && !state.perception?.livePaused ||
    state.recognition?.status === RECOGNITION_STATUSES.RUNNING ||
    state.intelligence?.pipelineStatus === 'PROCESSING'
  ) {
    indicators.push({ id: 'processing', label: 'Processing', severity: 'purple' });
  }

  // 4. Model Unavailable
  if (
    state.recognition?.modelStatus === SERVICE_STATUS.ERROR ||
    state.environment?.status === ENVIRONMENT_STATUSES.MODEL_UNAVAILABLE
  ) {
    indicators.push({ id: 'model-unavailable', label: 'Model Unavailable', severity: 'error' });
  } else if (state.recognition?.lastResult) {
    indicators.push({ id: 'recognition-completed', label: 'Recognition Completed', severity: 'ready' });
  }

  // 5. Object Detected
  const objCount = Array.isArray(state.recognition?.objects) ? state.recognition.objects.length : 0;
  if (objCount > 0) {
    indicators.push({ id: 'object-detected', label: `Object Detected (${objCount})`, severity: 'cyan' });
  }

  // 6. Tracking, Selection & AR Indicators (Phase 03 M03–M06 Integration)
  if (state.tracking?.active) {
    const activeTrk = state.tracking.counts?.active || 0;
    indicators.push({ id: 'tracking-active', label: `Tracking (${activeTrk})`, severity: 'cyan' });
  }
  const selCount = Array.isArray(state.selection?.selectedIds) ? state.selection.selectedIds.length : 0;
  if (selCount > 0) {
    indicators.push({
      id: 'target-selected',
      label: selCount > 1 ? `${selCount} Selected` : 'Target Selected',
      severity: 'purple',
    });
  }
  if (state.ar?.sessionActive) {
    indicators.push({
      id: 'ar-session',
      label: state.ar.sessionPaused ? 'AR Paused' : 'AR Active',
      severity: state.ar.sessionPaused ? 'warn' : 'ready',
    });
  }

  // 7. Information Updated
  if (state.realtime?.eventsProcessed > 0) {
    indicators.push({ id: 'info-updated', label: 'Information Updated', severity: 'ready' });
  }

  // 7. System Warning (genuine offline, error, or active anomaly only)
  const activeAnomalies = (state.environment?.anomalies || []).filter((a) => !a.dismissed && !a.simulated);
  if (!state.system?.online || state.system?.statusLabel === SERVICE_STATUS.ERROR || activeAnomalies.length > 0) {
    indicators.push({ id: 'system-warning', label: 'System Warning', severity: 'warn' });
  }

  return indicators;
}

export class VisualIndicatorSystem {
  /**
   * @param {{ containerEl?: HTMLElement | null }} [deps]
   */
  constructor({ containerEl = null } = {}) {
    this.containerEl = containerEl;
  }

  attachContainer(el) {
    this.containerEl = el;
  }

  /**
   * Render indicators safely into the container element when visible.
   * @param {object} state
   * @param {{ visible?: boolean }} [options]
   */
  render(state, { visible = true } = {}) {
    const indicators = computeVisualIndicators(state);
    if (!this.containerEl) return indicators;

    this.containerEl.hidden = !visible;
    if (!visible) return indicators;

    this.containerEl.replaceChildren();
    for (const ind of indicators) {
      const pill = document.createElement('span');
      pill.className = `hud-status hud-status--${ind.severity}`;
      const dot = document.createElement('span');
      dot.className = 'hud-status__dot';
      dot.setAttribute('aria-hidden', 'true');
      const text = document.createElement('span');
      text.textContent = ind.label;
      pill.append(dot, text);
      this.containerEl.appendChild(pill);
    }

    return indicators;
  }
}
