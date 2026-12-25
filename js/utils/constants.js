/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Application Constants & Configuration
 */

export const APP_CONFIG = Object.freeze({
  NAME: 'ARCANIS',
  FULL_NAME: 'ARCANIS — The Arcane Vision Engine',
  TAGLINE: 'See Beyond the Visible.',
  DEVELOPER: 'Starless Studio',
  VERSION: '0.1.0-dev',
  PHASE: 'Phase 01 — Core System',
  MILESTONE: 'Milestone 01 — Project Foundation & Architecture',
});

export const SYSTEM_EVENTS = Object.freeze({
  APP_BOOTING: 'app:booting',
  APP_READY: 'app:ready',
  STATE_CHANGED: 'state:changed',
  MODE_CHANGED: 'mode:changed',
  CAPABILITIES_CHECKED: 'system:capabilities-checked',
  SYSTEM_STATUS_UPDATED: 'system:status-updated',
  SYSTEM_ERROR: 'system:error',
  AI_PROVIDER_CHANGED: 'ai:provider-changed',
});

export const AI_POLICY = Object.freeze({
  FREE_ONLY: true,
  PAID_API_ALLOWED: false,
  AUTO_BILLING_ALLOWED: false,
  FRONTEND_SECRETS_ALLOWED: false,
  LOCAL_FALLBACK_REQUIRED: true,
});

export const PATHS = Object.freeze({
  SERVICE_WORKER: './service-worker.js',
  MANIFEST: './manifest.json',
  MODEL_FACE_LANDMARKER: './models/face_landmarker.task',
  WASM_ROOT: './wasm',
});

export const INIT_STATES = Object.freeze({
  UNINITIALIZED: 'uninitialized',
  INITIALIZING: 'initializing',
  READY: 'ready',
  ERROR: 'error',
});

export const CAMERA_STATES = Object.freeze({
  STANDBY: 'standby',
  REQUESTING: 'requesting',
  ACTIVE: 'active',
  STOPPED: 'stopped',
  DENIED: 'denied',
  ERROR: 'error',
});

export const AI_STATES = Object.freeze({
  UNLOADED: 'unloaded',
  LOADING: 'loading',
  READY: 'ready',
  CACHED: 'cached',
  ERROR: 'error',
});

export const APP_MODES = Object.freeze({
  CAMERA: 'camera',
  FACE_SCAN: 'face-scan',
  IRIS_TRACKING: 'iris-tracking',
  EYE_CHALLENGE: 'eye-challenge',
  VISION_STATISTICS: 'vision-statistics',
  AR_FILTER: 'ar-filter',
  SETTINGS: 'settings',
});

export const MODE_METADATA = Object.freeze({
  [APP_MODES.CAMERA]: {
    label: 'Camera Mode',
    milestone: 'Phase 01 — Milestone 02+',
    summary: 'Explicit user-activated live WebRTC camera preview, front/back lens switching, face detection, and live HUD.',
  },
  [APP_MODES.FACE_SCAN]: {
    label: 'Face Scan Mode',
    milestone: 'Phase 02 — Creative Feature 01',
    summary: 'Futuristic face-anchored vertical & horizontal scanning lines, landmark lattice, multi-face telemetry, and scan completion state.',
  },
  [APP_MODES.IRIS_TRACKING]: {
    label: 'Iris Tracking Mode',
    milestone: 'Phase 02 — Core Vision',
    summary: 'Real-time left/right eye contour and iris reticle visualization with blink and approximate gaze telemetry.',
  },
  [APP_MODES.EYE_CHALLENGE]: {
    label: 'Eye Tracking Challenge',
    milestone: 'Phase 02 — Creative Feature 02',
    summary: 'Interactive gaze-driven trial featuring calibration, Novice/Adept/Master difficulties, accuracy tracking, and touch fallback.',
  },
  [APP_MODES.VISION_STATISTICS]: {
    label: 'Vision Statistics',
    milestone: 'Phase 02 — Creative Feature 03',
    summary: 'Local-only analytics dashboard for face counts, blink events, FPS, session summaries, and optional IndexedDB history.',
  },
  [APP_MODES.AR_FILTER]: {
    label: 'AR Filter Mode',
    milestone: 'Phase 02 — Creative Feature 04',
    summary: 'Landmark-anchored Canvas 2D filters: Arcane Vision, Cyber Scanner, Mystic Aura, Holographic Mask, Iris Glow, and Spectral Vision.',
  },
  [APP_MODES.SETTINGS]: {
    label: 'Settings',
    milestone: 'Phase 02 / Phase 03',
    summary: 'Configure Performance Profiles, camera preferences, gaze sensitivity, local storage management, and PWA controls.',
  },
});

export const PERFORMANCE_PROFILES = Object.freeze({
  PERFORMANCE: Object.freeze({
    id: 'performance',
    label: 'Performance',
    targetResolution: { width: 640, height: 480 },
    targetAiFps: 15,
    targetCanvasFps: 30,
    maxFaces: 2,
    maxDpr: 1.0,
    maxParticles: 20,
  }),
  BALANCED: Object.freeze({
    id: 'balanced',
    label: 'Balanced',
    targetResolution: { width: 1280, height: 720 },
    targetAiFps: 20,
    targetCanvasFps: 30,
    maxFaces: 3,
    maxDpr: 1.5,
    maxParticles: 50,
  }),
  QUALITY: Object.freeze({
    id: 'quality',
    label: 'Quality',
    targetResolution: { width: 1280, height: 720 },
    targetAiFps: 25,
    targetCanvasFps: 30,
    maxFaces: 4,
    maxDpr: 2.0,
    maxParticles: 100,
  }),
});

export const SCAN_STATES = Object.freeze({
  INITIALIZING: 'INITIALIZING SCANNER',
  SEARCHING: 'SEARCHING FOR TARGET',
  FACE_DETECTED: 'FACE DETECTED',
  ANALYZING: 'ANALYZING LANDMARKS',
  COMPLETE: 'SCAN COMPLETE',
});

export const CHALLENGE_DIFFICULTIES = Object.freeze({
  NOVICE: 'novice',
  ADEPT: 'adept',
  MASTER: 'master',
});

export const AR_FILTER_PRESETS = Object.freeze([
  'arcane-vision',
  'cyber-scanner',
  'mystic-aura',
  'holographic-mask',
  'iris-glow',
  'spectral-vision',
  'none',
]);

export const STORAGE_KEYS = Object.freeze({
  SETTINGS: 'settings_v1',
  CALIBRATION: 'gaze_calibration_v1',
  INDEXED_DB_NAME: 'arcanis_local_db',
  INDEXED_DB_VERSION: 1,
});

export const STORAGE_STORES = Object.freeze({
  SESSIONS: 'sessions',
  SCAN_HISTORY: 'scanHistory',
  MISSIONS: 'missions',
  ATLAS_LOCATIONS: 'atlasLocations',
  LOGS: 'logs',
});
