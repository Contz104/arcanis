/**
 * ARCANIS — The Arcane Vision Engine
 * Application Bootstrap Entry Point (Phase 01 — Milestone 01)
 *
 * Initializes centralized state, validates module architecture wiring,
 * binds foundational UI navigation, and safely registers the PWA Service Worker.
 * Camera activation, MediaPipe loading, and future feature pipelines are
 * intentionally NOT executed in Milestone 01.
 */

import { APP_CONFIG, INIT_STATES, PATHS } from './utils/constants.js';
import { isSecureOrigin } from './utils/helpers.js';
import { getCappedDevicePixelRatio } from './utils/performance.js';
import { appState } from './state.js';

import { UIManager } from './ui/ui-manager.js';
import { StatusManager } from './ui/status-manager.js';
import { MODULE_META as settingsMeta } from './ui/settings.js';
import { MODULE_META as statisticsUiMeta } from './ui/statistics-ui.js';

import { MODULE_META as cameraManagerMeta } from './camera/camera-manager.js';
import { MODULE_META as cameraControlsMeta } from './camera/camera-controls.js';

import { MODULE_META as faceLandmarkerMeta } from './ai/face-landmarker.js';
import { MODULE_META as faceProcessorMeta } from './ai/face-processor.js';
import { MODULE_META as irisTrackerMeta } from './ai/iris-tracker.js';
import { MODULE_META as blinkDetectorMeta } from './ai/blink-detector.js';
import { MODULE_META as gazeEstimatorMeta } from './ai/gaze-estimator.js';

import { MODULE_META as canvasRendererMeta } from './rendering/canvas-renderer.js';
import { MODULE_META as faceOverlayMeta } from './rendering/face-overlay.js';
import { MODULE_META as irisOverlayMeta } from './rendering/iris-overlay.js';
import { MODULE_META as hudRendererMeta } from './rendering/hud-renderer.js';
import { MODULE_META as scanRendererMeta } from './rendering/scan-renderer.js';
import { MODULE_META as filterRendererMeta } from './rendering/filter-renderer.js';

import { MODULE_META as faceScanMeta } from './features/face-scan.js';
import { MODULE_META as eyeChallengeMeta } from './features/eye-challenge.js';
import { MODULE_META as visionStatisticsMeta } from './features/vision-statistics.js';
import { MODULE_META as arFilterMeta } from './features/ar-filter-manager.js';

const STAGED_MODULES = Object.freeze([
  cameraManagerMeta,
  cameraControlsMeta,
  faceLandmarkerMeta,
  faceProcessorMeta,
  irisTrackerMeta,
  blinkDetectorMeta,
  gazeEstimatorMeta,
  canvasRendererMeta,
  faceOverlayMeta,
  irisOverlayMeta,
  hudRendererMeta,
  scanRendererMeta,
  filterRendererMeta,
  faceScanMeta,
  eyeChallengeMeta,
  visionStatisticsMeta,
  arFilterMeta,
  settingsMeta,
  statisticsUiMeta,
]);

async function registerServiceWorkerSafely() {
  if (!('serviceWorker' in navigator)) {
    appState.updateSlice('serviceWorker', { supported: false, status: 'Unsupported' });
    return;
  }

  if (!isSecureOrigin()) {
    appState.updateSlice('serviceWorker', { supported: true, status: 'Requires HTTPS' });
    return;
  }

  try {
    const registration = await navigator.serviceWorker.register(PATHS.SERVICE_WORKER, {
      scope: './',
    });
    const statusLabel = registration.active ? 'Active' : 'Registered';
    appState.updateSlice('serviceWorker', { supported: true, status: statusLabel });
  } catch (error) {
    console.error('[ARCANIS] Service Worker registration failed:', error);
    appState.updateSlice('serviceWorker', { supported: true, status: 'Reg. Failed' });
  }
}

async function bootstrapArcanis() {
  appState.updateSlice('app', { initStatus: INIT_STATES.INITIALIZING });

  const statusManager = new StatusManager();
  const uiManager = new UIManager({ appState });

  appState.subscribe((nextState) => {
    statusManager.render(nextState);
    uiManager.render(nextState);
  });

  uiManager.init();

  // Verify performance utility wiring without starting live render loops
  const cappedDpr = getCappedDevicePixelRatio(appState.getState().performance.profileId);

  await registerServiceWorkerSafely();

  appState.updateSlice('app', { initStatus: INIT_STATES.READY });
  statusManager.render(appState.getState());

  console.info(
    `[${APP_CONFIG.NAME}] ${APP_CONFIG.FULL_NAME} v${APP_CONFIG.VERSION} initialized (${STAGED_MODULES.length} staged modules verified, DPR cap=${cappedDpr}).`
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    void bootstrapArcanis();
  });
} else {
  void bootstrapArcanis();
}
