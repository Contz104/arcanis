/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Constants, Events, Module States, Navigation & Data Store Keys
 * Phase 01 — Foundation & Interface (Complete M01–M06)
 */

export const APP_INFO = Object.freeze({
  NAME: 'ARCANIS',
  FULL_NAME: 'ARCANIS — The Arcane Vision Engine',
  TAGLINE: 'See Beyond the Visible.',
  DEVELOPER: 'Starless Studio',
  CREATOR: 'Contz',
  CATEGORY: 'AI Computer Vision & Detection Analytics Platform',
  VERSION: '1.0.4',
  PHASE: 'Release v1.0.4 — Live Phone-to-Desktop Video + Overlay Streaming & Keepalive',
  MILESTONE: 'v1.0.4 Full System Release (Phases 01–07 Complete)',
});

export const CORE_PIPELINE = Object.freeze([
  'CAMERA',
  'DETECTION',
  'TRACKING',
  'ANALYSIS',
  'DASHBOARD',
  'SYNCHRONIZATION',
]);

export const DUAL_CAMERA_MODES = Object.freeze({
  DESKTOP_ONLY: 'desktop-only',
  SMARTPHONE_ONLY: 'smartphone-only',
  DUAL_CAMERA: 'dual-camera',
});

/** Exact 6 official Module Registry states (Section 3.2) */
export const MODULE_STATUS = Object.freeze({
  AVAILABLE: 'Available',
  NOT_INITIALIZED: 'Not Initialized',
  INITIALIZING: 'Initializing',
  READY: 'Ready',
  UNAVAILABLE: 'Unavailable',
  ERROR: 'Error',
});

/** Resolution profiles for Milestone 04 Camera System (Section 6.3) */
export const RESOLUTION_PROFILES = Object.freeze({
  low: Object.freeze({
    id: 'low',
    label: 'Low (640×360)',
    shortLabel: 'Low',
    width: 640,
    height: 360,
    targetFps: 15,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: 'Balanced (960×540)',
    shortLabel: 'Balanced',
    width: 960,
    height: 540,
    targetFps: 24,
  }),
  high: Object.freeze({
    id: 'high',
    label: 'High (1280×720)',
    shortLabel: 'High',
    width: 1280,
    height: 720,
    targetFps: 30,
  }),
});

export const PERFORMANCE_PROFILES = Object.freeze({
  PERFORMANCE: Object.freeze({
    id: 'performance',
    label: 'Performance',
    description: 'Lower resolution and battery-friendly cadence for mobile devices.',
    targetFps: 15,
    maxResolution: { width: 640, height: 360 },
  }),
  BALANCED: Object.freeze({
    id: 'balanced',
    label: 'Balanced',
    description: 'Default balance between resolution, frame rate, and device load.',
    targetFps: 24,
    maxResolution: { width: 960, height: 540 },
  }),
  QUALITY: Object.freeze({
    id: 'quality',
    label: 'Quality',
    description: 'Higher camera resolution and cadence for capable desktop browsers.',
    targetFps: 30,
    maxResolution: { width: 1280, height: 720 },
  }),
});

/** Exact Camera Permission & Runtime States (Section 6.2) */
export const CAMERA_STATES = Object.freeze({
  IDLE: 'Idle',
  INITIALIZING: 'Initializing',
  PERMISSION_GRANTED: 'Permission Granted',
  ACTIVE: 'Active',
  PERMISSION_DENIED: 'Permission Denied',
  CAMERA_UNAVAILABLE: 'Camera Unavailable',
  CAMERA_BUSY: 'Camera Busy',
  UNSUPPORTED_BROWSER: 'Unsupported Browser',
  SECURE_CONTEXT_REQUIRED: 'Secure Context Required',
  CAMERA_ERROR: 'Camera Error',
});

export const TRACKING_STATES = Object.freeze({
  NEW: 'New',
  ACTIVE: 'Active',
  MISSING: 'Temporarily Missing',
  REACQUIRED: 'Reacquired',
  EXPIRED: 'Expired',
});

export const MOVEMENT_STATES = Object.freeze({
  STATIONARY: 'Stationary',
  MOVING: 'Moving',
  MOVING_LEFT: 'Moving Left',
  MOVING_RIGHT: 'Moving Right',
  MOVING_UP: 'Moving Up',
  MOVING_DOWN: 'Moving Down',
  DIRECTION_CHANGING: 'Changing Direction',
  INSUFFICIENT_DATA: 'Insufficient Data',
});

export const PREDICTION_STATES = Object.freeze({
  AVAILABLE: 'Prediction Available',
  INSUFFICIENT_DATA: 'Insufficient Tracking Data',
  UNCERTAIN: 'Uncertain Prediction',
  TRACKING_LOST: 'Tracking Lost',
  DISABLED: 'Prediction Disabled',
});

export const SYNC_STATES = Object.freeze({
  DISCONNECTED: 'Disconnected',
  PAIRING: 'Pairing',
  CONNECTED: 'Connected',
  SYNCHRONIZING: 'Synchronizing',
  SYNCHRONIZED: 'Synchronized',
  CONNECTION_LOST: 'Connection Lost',
  ERROR: 'Error',
});

/** Official Event Architecture (Section 3.3 + Phase 02 events) */
export const EVENTS = Object.freeze({
  // Required Section 3.3 & Phase 02 events
  CAMERA_READY: 'CAMERA_READY',
  CAMERA_STOPPED: 'CAMERA_STOPPED',
  CAMERA_CHANGED: 'CAMERA_CHANGED',
  MODEL_LOADED: 'MODEL_LOADED',
  MODEL_ERROR: 'MODEL_ERROR',
  DETECTION_STARTED: 'DETECTION_STARTED',
  DETECTION_UPDATED: 'DETECTION_UPDATED',
  DETECTION_STOPPED: 'DETECTION_STOPPED',
  DETECTION_ANALYTICS_UPDATED: 'DETECTION_ANALYTICS_UPDATED',
  FACE_MODEL_LOADED: 'FACE_MODEL_LOADED',
  FACE_MODEL_ERROR: 'FACE_MODEL_ERROR',
  FACE_DETECTION_STARTED: 'FACE_DETECTION_STARTED',
  FACE_DETECTION_UPDATED: 'FACE_DETECTION_UPDATED',
  FACE_DETECTION_STOPPED: 'FACE_DETECTION_STOPPED',
  FACE_ANALYTICS_UPDATED: 'FACE_ANALYTICS_UPDATED',
  TRACKING_UPDATED: 'TRACKING_UPDATED',
  ANALYTICS_UPDATED: 'ANALYTICS_UPDATED',
  DEVICE_CONNECTED: 'DEVICE_CONNECTED',
  DEVICE_DISCONNECTED: 'DEVICE_DISCONNECTED',
  SYNC_STARTED: 'SYNC_STARTED',
  SYNC_COMPLETED: 'SYNC_COMPLETED',
  SYSTEM_ERROR: 'SYSTEM_ERROR',

  // Foundation lifecycle & UI events
  APP_BOOTING: 'APP_BOOTING',
  APP_READY: 'APP_READY',
  STATE_CHANGED: 'STATE_CHANGED',
  CONFIG_UPDATED: 'CONFIG_UPDATED',
  DEVICE_DETECTED: 'DEVICE_DETECTED',
  CAPABILITIES_DETECTED: 'CAPABILITIES_DETECTED',
  PRIVACY_CHECKED: 'PRIVACY_CHECKED',
  MODULE_REGISTERED: 'MODULE_REGISTERED',
  MODULE_STATUS_CHANGED: 'MODULE_STATUS_CHANGED',
  STORAGE_READY: 'STORAGE_READY',
  STORAGE_UPDATED: 'STORAGE_UPDATED',
  LOG_RECORDED: 'LOG_RECORDED',
  NOTIFICATION_ADDED: 'NOTIFICATION_ADDED',
  NETWORK_CHANGED: 'NETWORK_CHANGED',
  PWA_STATUS_CHANGED: 'PWA_STATUS_CHANGED',
  NAV_CHANGED: 'NAV_CHANGED',
});

/** Desktop Sidebar Navigation (Section 4.2 — 7 items) */
export const DESKTOP_NAV_ITEMS = Object.freeze([
  { id: 'overview', label: 'Overview', icon: '◈', phase: 'Phase 01', ready: true },
  { id: 'cameras', label: 'Live Cameras', icon: '◎', phase: 'Phase 01', ready: true },
  { id: 'detection', label: 'Detection', icon: '✦', phase: 'Phase 02', ready: true },
  { id: 'face', label: 'Facial Features', icon: '◌', phase: 'Phase 03', ready: true },
  { id: 'tracking', label: 'Tracking & Motion', icon: '↝', phase: 'Phase 04', ready: true },
  { id: 'analytics', label: 'Analytics', icon: '▤', phase: 'Phase 05', ready: true },
  { id: 'history', label: 'History', icon: '◷', phase: 'Phase 05', ready: true },
  { id: 'reports', label: 'Reports', icon: '⎙', phase: 'Phase 05', ready: true },
  { id: 'devices', label: 'Devices & Sync', icon: '◇', phase: 'Phase 06', ready: true },
  { id: 'settings', label: 'Settings', icon: '⚙', phase: 'Phase 01', ready: true },
]);

/** Smartphone Bottom Bar Navigation (Section 5.1 — 5 items) */
export const MOBILE_NAV_ITEMS = Object.freeze([
  { id: 'home', label: 'Home', icon: '◈', ready: true },
  { id: 'camera', label: 'Camera', icon: '◎', ready: true },
  { id: 'detection', label: 'Detection', icon: '✦', ready: true },
  { id: 'devices', label: 'Devices', icon: '◇', ready: true },
  { id: 'settings', label: 'Settings', icon: '⚙', ready: true },
]);

/** IndexedDB Configuration & 7 Required Stores (Section 7.1) */
export const DB_CONFIG = Object.freeze({
  NAME: 'arcanis_v2_db',
  VERSION: 2,
  STORES: Object.freeze({
    APPLICATION_SETTINGS: 'application_settings',
    DETECTION_SESSIONS: 'detection_sessions',
    DETECTION_RECORDS: 'detection_records',
    TRACKING_RECORDS: 'tracking_records',
    DEVICE_RECORDS: 'device_records',
    SYNCHRONIZATION_QUEUE: 'synchronization_queue',
    ANALYTICS_SUMMARIES: 'analytics_summaries',
    FACE_SESSIONS: 'face_sessions',
    FACE_DETECTION_RECORDS: 'face_detection_records',
  }),
});

export const LOCAL_STORAGE_KEYS = Object.freeze({
  PREFIX: 'arcanis_v2:',
  CONFIG: 'config_v1',
});

export const DEFAULT_CONFIG = Object.freeze({
  theme: 'arcane-dark', // 'arcane-dark' | 'high-contrast'
  dashboardLayout: 'standard', // 'standard' | 'compact'
  uiMode: 'auto', // 'auto' | 'desktop' | 'smartphone'
  selectedCameraId: '',
  preferredFacingMode: 'environment', // 'user' | 'environment'
  resolutionProfile: 'balanced', // 'low' | 'balanced' | 'high'
  mirrorFrontCamera: true,
  overlayPreferences: Object.freeze({
    style: 'arcane-hud',
    showLabels: true,
    showBoxes: true,
    showConfidence: true,
    showMarkers: true,
    showTrails: true,
    intensity: 0.85,
  }),
  detectionPreferences: Object.freeze({
    profileId: 'balanced',
    confidenceThreshold: 0.35,
    maxDetections: 8,
    inferenceIntervalMs: 250,
    categoryFilter: 'all',
  }),
  facePreferences: Object.freeze({
    confidenceThreshold: 0.5,
    maxFaces: 4,
    inferenceIntervalMs: 180,
    showFaceBoxes: true,
    showLandmarks: true,
    showConnectors: true,
    showFaceOutline: true,
    showEyeMouthRegions: true,
    showCueLabels: true,
    pointSize: 1.6,
    cues: Object.freeze({
      smile: true,
      mouthState: true,
      eyeState: true,
      eyebrowRaised: true,
      facialMovement: true,
    }),
  }),
  trackingPreferences: Object.freeze({
    enabled: true,
    movementEnabled: true,
    predictionEnabled: true,
    showTrails: true,
    showPredictions: true,
    showDirectionArrows: true,
    showTrackBoxes: true,
    predictionHorizonSec: 1.2,
    stationaryThresholdNorm: 0.012,
    lostGraceMs: 1200,
    expireTimeoutMs: 3500,
    maxHistoryLength: 28,
    iouThreshold: 0.18,
    maxProximity: 0.18,
  }),
  analyticsPreferences: Object.freeze({
    timeRange: 'all',
    autoRefreshCharts: true,
  }),
  geminiPreferences: Object.freeze({
    enabled: false,
    proxyUrl: '',
    model: 'gemini-2.5-flash',
  }),
  notificationsEnabled: true,
});

export const FACE_MODEL_INFO = Object.freeze({
  id: 'mediapipe-face-landmarker',
  name: 'MediaPipe Face Landmarker (float16)',
  version: '1.0',
  format: 'MediaPipe Task Bundle (.task)',
  landmarksCount: 478,
  maxSupportedFaces: 4,
  runtime: 'MediaPipe Tasks Vision v0.10.14 (WASM / WebGL GPU + CPU Fallback)',
  license: 'Apache 2.0 (Free Open-Source)',
  source: 'Google MediaPipe Official Model Storage',
  localModelPath: './assets/models/face_landmarker.task',
  esmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  wasmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  modelUrl: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
});

/** Exact 7 AI Model Lifecycle States (Phase 02 — Milestone 01) */
export const MODEL_STATES = Object.freeze({
  NOT_LOADED: 'NOT_LOADED',
  LOADING: 'LOADING',
  READY: 'READY',
  RUNNING: 'RUNNING',
  ERROR: 'ERROR',
  UNAVAILABLE: 'UNAVAILABLE',
  DISPOSED: 'DISPOSED',
});

export const DETECTION_MODEL_INFO = Object.freeze({
  id: 'mediapipe-efficientdet-lite0',
  name: 'EfficientDet-Lite0 (float16)',
  version: '1.0',
  format: 'TFLite (.tflite)',
  inputDimensions: '320×320 RGB',
  runtime: 'MediaPipe Tasks Vision v0.10.14 (WASM / WebGL GPU + CPU Fallback)',
  license: 'Apache 2.0 (Free Open-Source)',
  source: 'Google MediaPipe Official Model Storage',
  categorySet: 'COCO (80 common object categories)',
  localModelPath: './assets/models/efficientdet_lite0.tflite',
  esmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  wasmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  modelUrl: 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite',
});

export const DETECTION_PROFILES = Object.freeze({
  performance: Object.freeze({
    id: 'performance',
    label: 'Performance',
    description: 'Lower frequency (450ms), max 5 detections, threshold 45% (Android battery-friendly).',
    intervalMs: 450,
    maxDetections: 5,
    confidenceThreshold: 0.45,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: 'Balanced',
    description: 'Balanced cadence (250ms), max 8 detections, threshold 35%.',
    intervalMs: 250,
    maxDetections: 8,
    confidenceThreshold: 0.35,
  }),
  quality: Object.freeze({
    id: 'quality',
    label: 'Quality',
    description: 'Faster cadence (120ms), max 12 detections, threshold 28% (Desktop GPU).',
    intervalMs: 120,
    maxDetections: 12,
    confidenceThreshold: 0.28,
  }),
});

export const OVERLAY_STYLES = Object.freeze({
  standard: Object.freeze({ id: 'standard', label: 'Standard' }),
  minimal: Object.freeze({ id: 'minimal', label: 'Minimal' }),
  intelligence: Object.freeze({ id: 'intelligence', label: 'Intelligence' }),
  'arcane-hud': Object.freeze({ id: 'arcane-hud', label: 'Arcane HUD' }),
  'cyber-hud': Object.freeze({ id: 'cyber-hud', label: 'Cyber HUD' }),
});

export const DETECTION_CATEGORY_GROUPS = Object.freeze([
  { id: 'all', label: 'All Categories' },
  { id: 'people', label: 'People' },
  { id: 'animals', label: 'Animals' },
  { id: 'vehicles', label: 'Vehicles' },
  { id: 'furniture', label: 'Furniture' },
  { id: 'electronics', label: 'Electronics' },
  { id: 'everyday', label: 'Everyday Objects' },
]);

export const PRIVACY_RULES = Object.freeze([
  'Camera permission is requested strictly after explicit user button activation.',
  'Visible hardware-active indicator and immediate stop button whenever a camera is running.',
  'No automatic video recording and no automatic camera footage upload.',
  'No remote camera activation on another device without explicit user consent.',
  'No biometric identity recognition, no cross-camera person matching, no emotion/medical diagnosis.',
  'Free-first local architecture: zero paid AI APIs, zero hardcoded keys, zero hidden billing.',
]);

export const TECHNICAL_LIMITATIONS = Object.freeze([
  Object.freeze({
    id: 'first-load-models',
    title: 'First-Load MediaPipe Model Download',
    detail:
      'EfficientDet-Lite0 and FaceLandmarker WASM/model bundles download once on first activation (unless bundled under ./assets/models/) and are cached in arcanis-models-v1 for subsequent offline browser-local inference.',
  }),
  Object.freeze({
    id: 'gh-pages-static',
    title: 'Static Hosting (GitHub Pages) & Signaling',
    detail:
      'GitHub Pages serves static HTTPS assets with no built-in WebSocket server. Cross-device WebRTC works serverless via manual SDP Offer/Answer or through a user-supplied WebSocket signaling URL; same-browser tabs sync via BroadcastChannel.',
  }),
  Object.freeze({
    id: 'image-space-scope',
    title: 'Non-Biometric & Uncalibrated Image-Space Scope',
    detail:
      'Tracking IDs (TRK-XXXX) and Face IDs (FACE-XXXX) are strictly session-local non-biometric references. Movement rates are uncalibrated image-space px/s, trajectory projections are short-term visual estimates only, and facial cues reflect observable shapes—never emotions.',
  }),
  Object.freeze({
    id: 'optional-gemini-quotas',
    title: 'Optional Gemini AI Assistant & External Quotas',
    detail:
      'Gemini integration is optional, disabled by default, requires a user proxy or session-only key, and is subject to Google API quotas. ARCANIS falls back gracefully to local rule-based summaries offline or on HTTP 429.',
  }),
  Object.freeze({
    id: 'camera-constraints',
    title: 'Hardware-Dependent Camera & AI Performance',
    detail:
      'Supported resolutions, front/rear lens switching, and WebGL/WASM inference frame rates vary across desktop webcams and Android hardware; lower-end devices should use the Performance profile.',
  }),
]);

export const ROADMAP_PHASES = Object.freeze([
  Object.freeze({
    phase: 'Phase 01',
    name: 'Foundation & Interface',
    milestones: Object.freeze([
      { id: 'P01-M01', name: 'Project Foundation & Architecture', status: MODULE_STATUS.READY },
      { id: 'P01-M02', name: 'Core Interface & Desktop Dashboard', status: MODULE_STATUS.READY },
      { id: 'P01-M03', name: 'Smartphone Interface & PWA', status: MODULE_STATUS.READY },
      { id: 'P01-M04', name: 'Camera Management System', status: MODULE_STATUS.READY },
      { id: 'P01-M05', name: 'Local Storage & Detection Data Architecture', status: MODULE_STATUS.READY },
      { id: 'P01-M06', name: 'Foundation Integration & Testing', status: MODULE_STATUS.READY },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 02',
    name: 'Core Detection Engine',
    milestones: Object.freeze([
      { id: 'P02-M01', name: 'AI Model Integration', status: MODULE_STATUS.READY },
      { id: 'P02-M02', name: 'Object Detection Engine', status: MODULE_STATUS.READY },
      { id: 'P02-M03', name: 'Person & Animal Detection', status: MODULE_STATUS.READY },
      { id: 'P02-M04', name: 'Detection Overlay & Visual Feedback', status: MODULE_STATUS.READY },
      { id: 'P02-M05', name: 'Detection Analytics & Integration', status: MODULE_STATUS.READY },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 03',
    name: 'Facial Feature Detection',
    milestones: Object.freeze([
      { id: 'P03-M01', name: 'Face Detection Engine', status: MODULE_STATUS.READY },
      { id: 'P03-M02', name: 'Facial Landmark Detection', status: MODULE_STATUS.READY },
      { id: 'P03-M03', name: 'Observable Expression Cue Detection', status: MODULE_STATUS.READY },
      { id: 'P03-M04', name: 'Facial Detection Analytics & Integration', status: MODULE_STATUS.READY },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 04',
    name: 'Tracking & Movement Analysis',
    milestones: Object.freeze([
      { id: 'P04-M01', name: 'Object Tracking Engine', status: MODULE_STATUS.READY },
      { id: 'P04-M02', name: 'Movement Analysis Engine', status: MODULE_STATUS.READY },
      { id: 'P04-M03', name: 'Short-Term Trajectory Prediction', status: MODULE_STATUS.READY },
      { id: 'P04-M04', name: 'Tracking & Prediction Visualization', status: MODULE_STATUS.READY },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 05',
    name: 'Intelligence Dashboard & Analytics',
    milestones: Object.freeze([
      { id: 'P05-M01', name: 'Unified Detection Dashboard', status: MODULE_STATUS.READY },
      { id: 'P05-M02', name: 'Real-Time Charts & Analytics', status: MODULE_STATUS.READY },
      { id: 'P05-M03', name: 'Detection History & Reporting', status: MODULE_STATUS.READY },
      { id: 'P05-M04', name: 'Advanced Dashboard Integration', status: MODULE_STATUS.READY },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 06',
    name: 'Device Pairing & Synchronization',
    milestones: Object.freeze([
      { id: 'P06-M01', name: 'Device Registry & QR Pairing', status: MODULE_STATUS.READY },
      { id: 'P06-M02', name: 'Real-Time Detection Data Synchronization', status: MODULE_STATUS.READY },
      { id: 'P06-M03', name: 'Live Camera Streaming & Dual Camera Monitoring', status: MODULE_STATUS.READY },
      { id: 'P06-M04', name: 'Offline Synchronization & AI Architecture Integration', status: MODULE_STATUS.READY },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 07',
    name: 'Final Integration & Release',
    milestones: Object.freeze([
      { id: 'P07-M01', name: 'Full System Integration', status: MODULE_STATUS.READY },
      { id: 'P07-M02', name: 'Performance, Privacy & Reliability Optimization', status: MODULE_STATUS.READY },
      { id: 'P07-M03', name: 'Final Testing, Documentation & Deployment', status: MODULE_STATUS.READY },
    ]),
  }),
]);
