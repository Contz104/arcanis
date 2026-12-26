/**
 * ARCANIS — The Arcane Vision Engine
 * Core Constants, Pipeline Definitions & 7-Phase / 30-Milestone Roadmap
 * Phase 01 — Milestone 01: Project Foundation & Architecture
 */

export const APP_INFO = Object.freeze({
  NAME: 'ARCANIS',
  FULL_NAME: 'ARCANIS — The Arcane Vision Engine',
  TAGLINE: 'See Beyond the Visible.',
  DEVELOPER: 'Starless Studio',
  CREATOR: 'Contz',
  CATEGORY: 'AI Computer Vision & Detection Analytics Platform',
  VERSION: '2.0.0-alpha.1',
  PHASE: 'Phase 01 — Foundation & Interface',
  MILESTONE: 'M01 — Project Foundation & Architecture',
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

export const PERFORMANCE_PROFILES = Object.freeze({
  PERFORMANCE: Object.freeze({
    id: 'performance',
    label: 'Performance',
    description: 'Lower resolution and reduced inference frequency for battery-friendly mobile operation.',
    targetFps: 12,
    maxResolution: { width: 640, height: 360 },
  }),
  BALANCED: Object.freeze({
    id: 'balanced',
    label: 'Balanced',
    description: 'Default balance between detection accuracy, frame rate, and device load.',
    targetFps: 20,
    maxResolution: { width: 960, height: 540 },
  }),
  QUALITY: Object.freeze({
    id: 'quality',
    label: 'Quality',
    description: 'Higher camera resolution and detection cadence for capable desktop systems.',
    targetFps: 30,
    maxResolution: { width: 1280, height: 720 },
  }),
});

export const MODULE_STATUS = Object.freeze({
  IMPLEMENTED: 'IMPLEMENTED',
  PARTIAL: 'PARTIALLY_IMPLEMENTED',
  NOT_IMPLEMENTED: 'NOT_IMPLEMENTED',
  BLOCKED: 'BLOCKED',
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
  DIRECTION_CHANGING: 'Direction Changing',
  INSUFFICIENT_DATA: 'Insufficient Data',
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

export const EVENTS = Object.freeze({
  APP_BOOTING: 'app:booting',
  APP_READY: 'app:ready',
  APP_ERROR: 'app:error',
  STATE_CHANGED: 'state:changed',
  DEVICE_DETECTED: 'device:detected',
  CAPABILITIES_DETECTED: 'capabilities:detected',
  PRIVACY_CHECKED: 'privacy:checked',
  MODULE_REGISTERED: 'module:registered',
  NETWORK_CHANGED: 'network:changed',
  SW_STATUS_CHANGED: 'sw:status-changed',
});

export const DESKTOP_SECTIONS = Object.freeze([
  'System Overview',
  'Live Camera Monitoring',
  'Detection Analytics',
  'People Detection',
  'Object Detection',
  'Facial Feature Detection',
  'Movement Analysis',
  'Prediction Analytics',
  'Device Synchronization',
  'Detection History',
  'Settings',
]);

export const SMARTPHONE_SCREENS = Object.freeze([
  'Home',
  'Camera',
  'Detection',
  'Analytics',
  'Device Pairing',
  'Settings',
]);

export const PRIVACY_RULES = Object.freeze([
  'Camera permission is requested strictly after explicit user interaction.',
  'No biometric identity recognition and no cross-camera person matching.',
  'Facial outputs describe observable visual cues only — never emotional, psychological, or medical diagnosis.',
  'Short-term trajectory estimates are image-space approximations — never destination or intent claims.',
  'No secret video/audio recording and no automatic camera footage upload.',
  'Free-first architecture: zero paid AI APIs, zero hardcoded keys, zero hidden billing.',
]);

export const TECHNICAL_LIMITATIONS = Object.freeze([
  Object.freeze({
    id: 'gh-pages-static',
    title: 'Static Hosting (GitHub Pages)',
    detail:
      'GitHub Pages serves HTTPS static assets only and does not provide a WebSocket signaling server. Phase 06 will add a modular signaling adapter plus a local dev signaling script while keeping local detection 100% server-independent.',
  }),
  Object.freeze({
    id: 'on-device-inference',
    title: 'Device-Dependent Vision Performance',
    detail:
      'Real-time object and facial landmark FPS depends on browser WebAssembly/WebGL support and CPU/GPU capability. Unsupported or failing models will be reported honestly rather than simulated.',
  }),
  Object.freeze({
    id: 'image-space-motion',
    title: 'Image-Space Movement Only',
    detail:
      'Without depth sensors or spatial calibration, movement speed and trajectory predictions operate in 2D image coordinates and are not physical real-world speed measurements.',
  }),
]);

export const ROADMAP_PHASES = Object.freeze([
  Object.freeze({
    phase: 'Phase 01',
    name: 'Foundation & Interface',
    milestones: Object.freeze([
      { id: 'P01-M01', name: 'Project Foundation & Architecture', status: MODULE_STATUS.IMPLEMENTED },
      { id: 'P01-M02', name: 'Core Interface & Desktop Dashboard', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P01-M03', name: 'Smartphone Interface & PWA', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P01-M04', name: 'Camera Management System', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P01-M05', name: 'Local Storage & Detection Data Architecture', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P01-M06', name: 'Foundation Integration & Testing', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 02',
    name: 'Core Detection Engine',
    milestones: Object.freeze([
      { id: 'P02-M01', name: 'AI Model Integration', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P02-M02', name: 'Object Detection Engine', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P02-M03', name: 'Person & Animal Detection', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P02-M04', name: 'Detection Overlay & Visual Feedback', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P02-M05', name: 'Detection Analytics & Integration', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 03',
    name: 'Facial Feature Detection',
    milestones: Object.freeze([
      { id: 'P03-M01', name: 'Face Detection Engine', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P03-M02', name: 'Facial Landmark Detection', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P03-M03', name: 'Observable Expression Cue Detection', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P03-M04', name: 'Facial Detection Analytics & Integration', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 04',
    name: 'Tracking & Movement Analysis',
    milestones: Object.freeze([
      { id: 'P04-M01', name: 'Object Tracking Engine', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P04-M02', name: 'Movement Analysis Engine', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P04-M03', name: 'Short-Term Trajectory Prediction', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P04-M04', name: 'Tracking & Prediction Visualization', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 05',
    name: 'Intelligence Dashboard & Analytics',
    milestones: Object.freeze([
      { id: 'P05-M01', name: 'Unified Detection Dashboard', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P05-M02', name: 'Real-Time Charts & Analytics', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P05-M03', name: 'Detection History & Reporting', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P05-M04', name: 'Advanced Dashboard Integration', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 06',
    name: 'Device Pairing & Synchronization',
    milestones: Object.freeze([
      { id: 'P06-M01', name: 'Device Registry & QR Pairing', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P06-M02', name: 'Real-Time Detection Data Synchronization', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P06-M03', name: 'Live Camera Streaming & Dual Camera Monitoring', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P06-M04', name: 'Offline Synchronization & Device Integration', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
  Object.freeze({
    phase: 'Phase 07',
    name: 'Final Integration & Release',
    milestones: Object.freeze([
      { id: 'P07-M01', name: 'Full System Integration', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P07-M02', name: 'Performance, Privacy & Reliability Optimization', status: MODULE_STATUS.NOT_IMPLEMENTED },
      { id: 'P07-M03', name: 'Final Testing, Documentation & Deployment', status: MODULE_STATUS.NOT_IMPLEMENTED },
    ]),
  }),
]);
