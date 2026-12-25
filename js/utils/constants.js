/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Application Constants & Configuration
 */

export const APP_CONFIG = Object.freeze({
  NAME: 'ARCANIS',
  FULL_NAME: 'ARCANIS — The Arcane Vision Engine',
  SUBTITLE: 'THE ARCANE VISION ENGINE',
  TAGLINE: 'See Beyond the Visible.',
  DEVELOPER: 'Starless Studio',
  VERSION: '0.3.0-dev',
  PHASE: 'Phase 01 — Core System',
  MILESTONE: 'Milestone 03 — Camera System Implementation',
});

export const PATHS = Object.freeze({
  SERVICE_WORKER: './service-worker.js',
  MANIFEST: './manifest.json',
  MODEL_FACE_LANDMARKER: './models/face_landmarker.task',
  WASM_ROOT: './wasm',
});

export const SYSTEM_EVENTS = Object.freeze({
  APP_BOOTING: 'app:booting',
  APP_READY: 'app:ready',
  UI_LOADED: 'ui:loaded',
  STATE_CHANGED: 'state:changed',
  MODE_CHANGED: 'mode:changed',
  CAPABILITIES_CHECKED: 'system:capabilities-checked',
  SYSTEM_STATUS_UPDATED: 'system:status-updated',
  SYSTEM_ERROR: 'system:error',
  AI_PROVIDER_CHANGED: 'ai:provider-changed',
  MODULE_UNAVAILABLE: 'module:unavailable',
  SETTINGS_UPDATED: 'settings:updated',
  ACTIVITY_RECORDED: 'activity:recorded',
  NETWORK_CHANGED: 'network:changed',
  TOAST_SHOW: 'ui:toast',
  CAMERA_REQUEST: 'camera:request',
  CAMERA_STARTED: 'camera:started',
  CAMERA_STOPPED: 'camera:stopped',
  CAMERA_SWITCHED: 'camera:switched',
  CAMERA_RESOLUTION_CHANGED: 'camera:resolution-changed',
  CAMERA_ERROR: 'camera:error',
});

export const AI_POLICY = Object.freeze({
  FREE_ONLY: true,
  PAID_API_ALLOWED: false,
  AUTO_BILLING_ALLOWED: false,
  FRONTEND_SECRETS_ALLOWED: false,
  LOCAL_FALLBACK_REQUIRED: true,
});

export const INIT_STATES = Object.freeze({
  UNINITIALIZED: 'uninitialized',
  INITIALIZING: 'initializing',
  READY: 'ready',
  ERROR: 'error',
});

export const SERVICE_STATUS = Object.freeze({
  READY: 'READY',
  LIVE: 'LIVE',
  INITIALIZING: 'INITIALIZING',
  STOPPED: 'STOPPED',
  DENIED: 'DENIED',
  OFFLINE: 'OFFLINE',
  NOT_CONNECTED: 'NOT CONNECTED',
  UNAVAILABLE: 'UNAVAILABLE',
  COMING_SOON: 'COMING SOON',
  NOT_AVAILABLE: 'NOT AVAILABLE',
  DEGRADED: 'DEGRADED',
  ERROR: 'ERROR',
});

export const CAMERA_FACING_MODES = Object.freeze({
  USER: 'user',
  ENVIRONMENT: 'environment',
});

export const CAMERA_RESOLUTION_PROFILES = Object.freeze({
  STANDARD: Object.freeze({
    id: 'standard',
    label: 'Standard',
    width: 640,
    height: 480,
    targetText: '640 × 480',
  }),
  HIGH: Object.freeze({
    id: 'high',
    label: 'High',
    width: 1280,
    height: 720,
    targetText: '1280 × 720',
  }),
  MAXIMUM: Object.freeze({
    id: 'maximum',
    label: 'Maximum',
    width: 1920,
    height: 1080,
    targetText: '1920 × 1080',
  }),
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

/**
 * Primary Platform Navigation Views (Milestone 02)
 */
export const APP_MODES = Object.freeze({
  DASHBOARD: 'dashboard',
  INTELLIGENCE: 'intelligence',
  VISION: 'vision',
  COMMUNICATION: 'communication',
  MISSIONS: 'missions',
  ATLAS: 'atlas',
  SETTINGS: 'settings',
  // Preserved sub-mode identifiers for Stage 03 Vision Engine
  CAMERA: 'camera',
  FACE_SCAN: 'face-scan',
  IRIS_TRACKING: 'iris-tracking',
  EYE_CHALLENGE: 'eye-challenge',
  VISION_STATISTICS: 'vision-statistics',
  AR_FILTER: 'ar-filter',
});

export const NAV_ITEMS = Object.freeze([
  Object.freeze({
    id: APP_MODES.DASHBOARD,
    label: 'Dashboard',
    shortLabel: 'Home',
    icon: '◈',
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: true,
    stage: 'Phase 01 — Core System',
    description: 'Central ARCANIS command HUD, system overview, module status cards, and live event activity.',
  }),
  Object.freeze({
    id: APP_MODES.INTELLIGENCE,
    label: 'Intelligence',
    shortLabel: 'Intel',
    icon: '✦',
    status: SERVICE_STATUS.COMING_SOON,
    available: false,
    mobilePrimary: true,
    stage: 'Stage 02 — Intelligence & Information',
    description: 'Local data analysis, visual recognition, real-time optical heuristics, environmental scanning, and tactical summaries.',
    plannedFeatures: [
      'Local Data Analysis & Information Processing',
      'Visual Recognition (MediaPipe Open-Source Models)',
      'Real-Time Optical Analysis & Environmental Scanning',
      'Rule-Based Anomaly Simulation & Tactical Analysis',
    ],
  }),
  Object.freeze({
    id: APP_MODES.VISION,
    label: 'Vision',
    shortLabel: 'Vision',
    icon: '◎',
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: true,
    stage: 'Phase 01 — Milestone 03 (Camera System)',
    description: 'Explicit-consent live WebRTC camera system, Front/Back switching, resolution profiles, and Arcane Camera HUD. MediaPipe AI tracking arrives in subsequent milestones.',
    plannedFeatures: [
      'Explicit Camera Engine & Front/Back Lens Switching (Implemented)',
      'Resolution Profiles & Real Track Telemetry (Implemented)',
      'Shared MediaPipe Face & Iris Landmarker Pipeline (Upcoming)',
      'Face Scan Mode, Eye Challenge, Vision Statistics & AR Filters (Stage 03)',
    ],
  }),
  Object.freeze({
    id: APP_MODES.COMMUNICATION,
    label: 'Communication',
    shortLabel: 'Comms',
    icon: '◇',
    status: SERVICE_STATUS.NOT_AVAILABLE,
    available: false,
    mobilePrimary: false,
    stage: 'Stage 04 — Communication',
    description: 'Local agent communication console, centralized notification hub, mission updates, and privacy-sanitized information sharing.',
    plannedFeatures: [
      'Local Module & Simulated Agent Communication Console',
      'Centralized System & Mission Notification Inbox',
      'Privacy-Sanitized Information Sharing & Export',
      'Modular Free/Secure Remote Communication Interface',
    ],
  }),
  Object.freeze({
    id: APP_MODES.MISSIONS,
    label: 'Missions',
    shortLabel: 'Missions',
    icon: '⌖',
    status: SERVICE_STATUS.NOT_AVAILABLE,
    available: false,
    mobilePrimary: true,
    stage: 'Stage 05 — Mission Assistance',
    description: 'Personal productivity & simulation mission cards, objective tracking, non-biometric agent profiles, and situation assessment.',
    plannedFeatures: [
      'Mission Cards & Six Official Status States',
      'Objective Creation, Progress Bars & Completion Tracking',
      'Explicit-Consent Geolocation & Situation Assessment',
      'User-Created Non-Biometric Agent Profiles',
    ],
  }),
  Object.freeze({
    id: APP_MODES.ATLAS,
    label: 'Atlas',
    shortLabel: 'Atlas',
    icon: '⊕',
    status: SERVICE_STATUS.NOT_AVAILABLE,
    available: false,
    mobilePrimary: false,
    stage: 'Stage 06 — Advanced Systems (ARCANIS Atlas)',
    description: 'Spatial mapping with authorized location markers, saved locations, environmental panels, and offline tactical coordinate grid fallback.',
    plannedFeatures: [
      'Free Open-Source Map Interface (Explicit Location Consent)',
      'Saved Locations & Mission Marker Management',
      'Offline Canvas Tactical Coordinate Grid Fallback',
      'Environmental Context Panels',
    ],
  }),
  Object.freeze({
    id: APP_MODES.SETTINGS,
    label: 'Settings',
    shortLabel: 'Settings',
    icon: '⚙',
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: false,
    stage: 'Phase 01 — Core System',
    description: 'Configure performance profiles, HUD motion preferences, inspect system diagnostics, and manage local browser storage.',
  }),
]);

export const DASHBOARD_DOMAIN_CARDS = Object.freeze([
  Object.freeze({
    id: APP_MODES.INTELLIGENCE,
    title: 'Intelligence',
    icon: '✦',
    accent: 'cyan',
    status: SERVICE_STATUS.COMING_SOON,
    description: 'Local data analysis, optical environmental scanning, and rule-based tactical synthesis.',
    actionLabel: 'Open Intelligence',
  }),
  Object.freeze({
    id: APP_MODES.VISION,
    title: 'Vision',
    icon: '◎',
    accent: 'gold',
    status: SERVICE_STATUS.READY,
    description: 'Live local Camera System & HUD active. Face/Iris AI, Face Scan, Eye Challenge, and AR Filters staged next.',
    actionLabel: 'Open Camera HUD',
  }),
  Object.freeze({
    id: APP_MODES.COMMUNICATION,
    title: 'Communication',
    icon: '◇',
    accent: 'purple',
    status: SERVICE_STATUS.NOT_AVAILABLE,
    description: 'Local agent messaging, mission updates, and privacy-sanitized information sharing.',
    actionLabel: 'Open Comms',
  }),
  Object.freeze({
    id: APP_MODES.MISSIONS,
    title: 'Mission Assistance',
    icon: '⌖',
    accent: 'gold',
    status: SERVICE_STATUS.NOT_AVAILABLE,
    description: 'Personal mission cards, objective tracking, non-biometric profiles, and assessments.',
    actionLabel: 'Open Missions',
  }),
]);

export const MODE_METADATA = Object.freeze(
  Object.fromEntries(NAV_ITEMS.map((item) => [item.id, item]))
);

export const PERFORMANCE_PROFILES = Object.freeze({
  PERFORMANCE: Object.freeze({
    id: 'performance',
    label: 'Performance',
    description: '480p · 15 FPS AI cap · Low effects (best for low-RAM Android devices)',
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
    description: '720p · 20 FPS AI cap · Balanced HUD & visual polish (default)',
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
    description: '720p+ · 25 FPS AI cap · Full visual fidelity (flagship & desktop)',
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
