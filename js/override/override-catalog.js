/**
 * ARCANIS — The Arcane Vision Engine
 * Override Module Catalog, Operational Profiles & Validation (Phase 06 — Milestone 01)
 *
 * Inspects actual registered ARCANIS subsystems grouped by Phase (01–06),
 * validates dependency rules before disabling modules, defines the 6 official
 * Operational Profiles (never silently activating camera/mic/location), and
 * safely validates/sanitizes persisted Override configurations.
 */

import {
  APP_CONFIG,
  APP_MODES,
  CAMERA_STATES,
  DIAGNOSTIC_HEALTH_STATES,
  OPERATIONAL_PROFILES,
  OVERRIDE_MODULE_STATES,
  OVERRIDE_STATES,
  SERVICE_STATUS,
} from '../utils/constants.js';
import { sanitizeText } from '../intelligence/realtime-data-engine.js';

export const MODULE_META = Object.freeze({
  name: 'OverrideCatalog',
  milestone: 'Phase 06 — Milestone 01',
  implemented: true,
});

const SCRIPT_GUARD = /<script\b|javascript:|on\w+\s*=/i;

export const OFFICIAL_PROFILES = Object.freeze([
  Object.freeze({
    id: OPERATIONAL_PROFILES.NORMAL,
    name: 'Normal Profile',
    description: 'Standard ARCANIS operation with default interface configuration and normal module availability.',
    targetMode: APP_MODES.DASHBOARD,
    hudDensity: 'standard',
    hudVisible: true,
    disabledModules: Object.freeze([]),
    builtIn: true,
  }),
  Object.freeze({
    id: OPERATIONAL_PROFILES.INTELLIGENCE,
    name: 'Intelligence Profile',
    description: 'Prioritizes Intelligence & Information panels, real-time data summaries, and local analysis tools.',
    targetMode: APP_MODES.INTELLIGENCE,
    hudDensity: 'detailed',
    hudVisible: true,
    disabledModules: Object.freeze([]),
    builtIn: true,
  }),
  Object.freeze({
    id: OPERATIONAL_PROFILES.VISION,
    name: 'Vision Profile',
    description: 'Prioritizes Vision & Perception controls and visual processing status (camera remains explicit-start only).',
    targetMode: APP_MODES.VISION,
    hudDensity: 'compact',
    hudVisible: true,
    disabledModules: Object.freeze([]),
    builtIn: true,
  }),
  Object.freeze({
    id: OPERATIONAL_PROFILES.MISSION,
    name: 'Mission Profile',
    description: 'Prioritizes Mission Assistance dashboard, objective tracking, tactical info, and mission awareness.',
    targetMode: APP_MODES.MISSIONS,
    hudDensity: 'standard',
    hudVisible: true,
    disabledModules: Object.freeze([]),
    builtIn: true,
  }),
  Object.freeze({
    id: OPERATIONAL_PROFILES.DIAGNOSTIC,
    name: 'Diagnostic Profile',
    description: 'Focuses on System Diagnostics, module health inspection, performance telemetry, and safe recovery tools.',
    targetMode: APP_MODES.OVERRIDE,
    hudDensity: 'detailed',
    hudVisible: true,
    disabledModules: Object.freeze([]),
    builtIn: true,
  }),
]);

/**
 * Authoritative subsystem catalog mapped directly to real ARCANIS managers.
 * No fictional modules or fake runtime states.
 */
export const CONTROLLABLE_MODULES = Object.freeze([
  Object.freeze({
    id: 'core-system',
    name: 'Core System & Event Bus',
    phase: 'Phase 01 — Core System',
    critical: true,
    dependencies: Object.freeze([]),
    description: 'Central StateManager, EventManager, SystemManager, and application lifecycle coordinator.',
  }),
  Object.freeze({
    id: 'storage-layer',
    name: 'Storage & Settings Layer',
    phase: 'Phase 01 — Core System',
    critical: true,
    dependencies: Object.freeze(['core-system']),
    description: 'LocalStorage preferences and IndexedDB versioned structured persistence.',
  }),
  Object.freeze({
    id: 'camera-system',
    name: 'Camera System',
    phase: 'Phase 01 — Core System',
    critical: false,
    dependencies: Object.freeze(['core-system']),
    description: 'Explicit-consent WebRTC local camera preview, lens switching, and resolution telemetry.',
  }),
  Object.freeze({
    id: 'intelligence-engine',
    name: 'Intelligence & Analysis Engine',
    phase: 'Phase 02 — Intelligence & Information',
    critical: false,
    dependencies: Object.freeze(['core-system', 'storage-layer']),
    description: 'Free AI Provider Manager, Local Processing Engine, Data Analysis, Tactical Fusion & Real-Time Data Engine.',
  }),
  Object.freeze({
    id: 'visual-recognition',
    name: 'Visual Recognition & Environment',
    phase: 'Phase 02 — Intelligence & Information',
    critical: false,
    dependencies: Object.freeze(['core-system', 'intelligence-engine']),
    description: 'On-device MediaPipe EfficientDet-Lite0 object detection and Environmental Scanner.',
  }),
  Object.freeze({
    id: 'vision-perception',
    name: 'Vision & Perception Suite',
    phase: 'Phase 03 — Vision & Perception',
    critical: false,
    dependencies: Object.freeze(['core-system', 'camera-system']),
    description: 'Enhanced Visual Perception, Digital Overlays, Tracking, Target Selection, and AR Interface.',
  }),
  Object.freeze({
    id: 'agent-communication',
    name: 'Agent Communication Backbone',
    phase: 'Phase 04 — Communication',
    critical: true,
    dependencies: Object.freeze(['core-system', 'storage-layer']),
    description: 'Internal Agent Registry, Message Engine, Protocol Routing, and IndexedDB communication logs.',
  }),
  Object.freeze({
    id: 'remote-communication',
    name: 'Remote Communication & Pairing',
    phase: 'Phase 04 — Communication',
    critical: false,
    dependencies: Object.freeze(['agent-communication']),
    description: 'Remote Device Registry, HTTPS QR/Code/Manual Pairing, WebRTC/WSS transport, and offline queue.',
  }),
  Object.freeze({
    id: 'information-sharing',
    name: 'Information Sharing & Sync',
    phase: 'Phase 04 — Communication',
    critical: false,
    dependencies: Object.freeze(['agent-communication', 'remote-communication']),
    description: 'Standardized Information Packages, QR/JSON/File sharing, and Conflict-Safe Data Sync.',
  }),
  Object.freeze({
    id: 'notification-engine',
    name: 'System Notification Engine',
    phase: 'Phase 04 — Communication',
    critical: false,
    dependencies: Object.freeze(['core-system', 'storage-layer']),
    description: 'Centralized categorized notifications, priorities, DND, persistence, and browser integration.',
  }),
  Object.freeze({
    id: 'mission-management',
    name: 'Mission & Objective Management',
    phase: 'Phase 05 — Mission Assistance',
    critical: false,
    dependencies: Object.freeze(['core-system', 'storage-layer']),
    description: 'Mission Information Engine, Objective Tracking, Sub-objectives, Checklists, and Dependencies.',
  }),
  Object.freeze({
    id: 'tactical-info',
    name: 'Tactical Info & Decision Support',
    phase: 'Phase 05 — Mission Assistance',
    critical: false,
    dependencies: Object.freeze(['mission-management']),
    description: 'Information Records, Configurable Panels, Resource Overview, Weighted Decisions & Mission Reports.',
  }),
  Object.freeze({
    id: 'mission-awareness',
    name: 'Mission Awareness & Location',
    phase: 'Phase 05 — Mission Assistance',
    critical: false,
    dependencies: Object.freeze(['mission-management', 'tactical-info']),
    description: 'Mission Health Monitor, Explicit Location System, Non-Biometric Agent Registry & Situation Assessments.',
  }),
  Object.freeze({
    id: 'override-control',
    name: 'Override Control Engine',
    phase: 'Phase 06 — Advanced System Features',
    critical: true,
    dependencies: Object.freeze(['core-system']),
    description: 'Application-level system control, operational profiles, diagnostics, and safe recovery.',
  }),
  Object.freeze({
    id: 'arcanis-atlas',
    name: 'ARCANIS Atlas Mapping System',
    phase: 'Phase 06 — Advanced System Features',
    critical: false,
    dependencies: Object.freeze(['core-system', 'storage-layer', 'mission-awareness']),
    description: 'Experimental geographical intelligence system: interactive map, saved locations, custom markers, collections, and mission mapping.',
  }),
]);

/**
 * Inspect actual runtime state & health of every controllable module from live app/state.
 * Never fabricates states for missing modules.
 */
export function resolveLiveModules(app, state, moduleOverrides = {}) {
  const nowIso = new Date().toISOString();
  const s = state || {};

  return CONTROLLABLE_MODULES.map((def) => {
    const manuallyDisabled = moduleOverrides[def.id] === false;
    let available = true;
    let runtimeState = OVERRIDE_MODULE_STATES.ENABLED;
    let health = DIAGNOSTIC_HEALTH_STATES.HEALTHY;
    let lastUpdated = nowIso;

    if (manuallyDisabled && !def.critical) {
      runtimeState = OVERRIDE_MODULE_STATES.DISABLED;
      health = DIAGNOSTIC_HEALTH_STATES.WARNING;
    } else {
      switch (def.id) {
        case 'core-system':
          available = Boolean(app?.systemManager);
          runtimeState = s.system?.statusLabel === SERVICE_STATUS.READY ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.INITIALIZING;
          health = s.system?.statusLabel === SERVICE_STATUS.ERROR ? DIAGNOSTIC_HEALTH_STATES.ERROR : DIAGNOSTIC_HEALTH_STATES.HEALTHY;
          break;
        case 'storage-layer':
          available = Boolean(app?.storageService);
          runtimeState = s.storage?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.INITIALIZING;
          health = s.storage?.lastOperationOk === false ? DIAGNOSTIC_HEALTH_STATES.WARNING : DIAGNOSTIC_HEALTH_STATES.HEALTHY;
          break;
        case 'camera-system':
          available = Boolean(app?.cameraManager);
          runtimeState =
            s.camera?.status === CAMERA_STATES.ACTIVE
              ? OVERRIDE_MODULE_STATES.RUNNING
              : s.camera?.status === CAMERA_STATES.ERROR || s.camera?.status === CAMERA_STATES.DENIED
                ? OVERRIDE_MODULE_STATES.ERROR
                : OVERRIDE_MODULE_STATES.ENABLED;
          health = runtimeState === OVERRIDE_MODULE_STATES.ERROR ? DIAGNOSTIC_HEALTH_STATES.WARNING : DIAGNOSTIC_HEALTH_STATES.HEALTHY;
          break;
        case 'intelligence-engine':
          available = Boolean(app?.dataAnalysisEngine);
          runtimeState = s.intelligence?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.INITIALIZING;
          break;
        case 'visual-recognition':
          available = Boolean(app?.visualRecognitionManager);
          runtimeState =
            s.recognition?.status === 'RUNNING'
              ? OVERRIDE_MODULE_STATES.RUNNING
              : s.recognition?.error
                ? OVERRIDE_MODULE_STATES.ERROR
                : OVERRIDE_MODULE_STATES.ENABLED;
          health = s.recognition?.error ? DIAGNOSTIC_HEALTH_STATES.WARNING : DIAGNOSTIC_HEALTH_STATES.HEALTHY;
          break;
        case 'vision-perception':
          available = Boolean(app?.visionSessionManager);
          runtimeState = s.vision?.session?.active ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.ENABLED;
          break;
        case 'agent-communication':
          available = Boolean(app?.communicationProtocol);
          runtimeState = s.communication?.active ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.WARNING;
          break;
        case 'remote-communication':
          available = Boolean(app?.remoteCommManager);
          runtimeState = (s.remote?.stats?.connectedDevices || 0) > 0 ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.ENABLED;
          break;
        case 'information-sharing':
          available = Boolean(app?.infoSharingManager);
          runtimeState = s.sharing?.initialized ? OVERRIDE_MODULE_STATES.ENABLED : OVERRIDE_MODULE_STATES.UNAVAILABLE;
          break;
        case 'notification-engine':
          available = Boolean(app?.notificationEngine);
          runtimeState = s.notifications?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.UNAVAILABLE;
          break;
        case 'mission-management':
          available = Boolean(app?.missionInfoEngine && app?.objectiveTrackingEngine);
          runtimeState = s.missions?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.UNAVAILABLE;
          break;
        case 'tactical-info':
          available = Boolean(app?.tacticalInfoEngine);
          runtimeState = s.tacticalInfo?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.UNAVAILABLE;
          break;
        case 'mission-awareness':
          available = Boolean(app?.missionAwarenessManager);
          runtimeState = s.awareness?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.UNAVAILABLE;
          break;
        case 'override-control':
          available = true;
          runtimeState = s.override?.active ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.ENABLED;
          break;
        case 'arcanis-atlas':
          available = Boolean(app?.atlasEngine);
          runtimeState = s.atlas?.initialized ? OVERRIDE_MODULE_STATES.RUNNING : OVERRIDE_MODULE_STATES.UNAVAILABLE;
          health = s.atlas?.lastError ? DIAGNOSTIC_HEALTH_STATES.WARNING : DIAGNOSTIC_HEALTH_STATES.HEALTHY;
          break;
        default:
          available = false;
          runtimeState = OVERRIDE_MODULE_STATES.UNAVAILABLE;
          health = DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE;
      }
    }

    if (!available) {
      runtimeState = OVERRIDE_MODULE_STATES.UNAVAILABLE;
      health = DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE;
    }

    return {
      id: def.id,
      name: def.name,
      phase: def.phase,
      critical: def.critical,
      available,
      state: runtimeState,
      enabled: !manuallyDisabled && available,
      version: APP_CONFIG.VERSION,
      lastUpdated,
      health,
      dependencies: [...def.dependencies],
      description: def.description,
    };
  });
}

/**
 * Validate enabling or disabling a module against critical & dependent module rules.
 */
export function validateModuleControlRequest(moduleId, enable, currentOverrides = {}) {
  const def = CONTROLLABLE_MODULES.find((m) => m.id === moduleId);
  if (!def) {
    return { valid: false, error: `Unknown or unavailable module "${moduleId}".` };
  }

  if (!enable) {
    if (def.critical) {
      return {
        valid: false,
        criticalBlocked: true,
        error: `Critical module "${def.name}" cannot be disabled because ARCANIS core stability depends on it.`,
      };
    }
    // Check active dependents
    const activeDependents = CONTROLLABLE_MODULES.filter(
      (m) => m.dependencies.includes(moduleId) && currentOverrides[m.id] !== false
    );
    if (activeDependents.length > 0) {
      return {
        valid: true,
        hasWarning: true,
        dependents: activeDependents.map((d) => d.name),
        warning: `Disabling "${def.name}" may limit dependent module(s): ${activeDependents.map((d) => d.name).join(', ')}.`,
      };
    }
  } else {
    // Check if any required dependency is currently disabled
    const disabledDeps = def.dependencies
      .filter((depId) => currentOverrides[depId] === false)
      .map((depId) => CONTROLLABLE_MODULES.find((m) => m.id === depId)?.name || depId);
    if (disabledDeps.length > 0) {
      return {
        valid: false,
        error: `Cannot enable "${def.name}" while required dependency is disabled: ${disabledDeps.join(', ')}.`,
      };
    }
  }

  return { valid: true, hasWarning: false };
}

/**
 * Safely validate & sanitize persisted Override configuration (recovers from corruption).
 */
export function validateOverrideConfig(raw) {
  const validStates = new Set(Object.values(OVERRIDE_STATES));
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};

  const state = validStates.has(src.state) ? src.state : OVERRIDE_STATES.NORMAL;
  const activeProfileId = sanitizeText(src.activeProfileId || OPERATIONAL_PROFILES.NORMAL, 48) || OPERATIONAL_PROFILES.NORMAL;
  const previousProfileId = sanitizeText(src.previousProfileId || OPERATIONAL_PROFILES.NORMAL, 48) || OPERATIONAL_PROFILES.NORMAL;

  const moduleOverrides = {};
  if (src.moduleOverrides && typeof src.moduleOverrides === 'object') {
    const validIds = new Set(CONTROLLABLE_MODULES.filter((m) => !m.critical).map((m) => m.id));
    for (const [k, v] of Object.entries(src.moduleOverrides)) {
      if (validIds.has(k) && typeof v === 'boolean') {
        moduleOverrides[k] = v;
      }
    }
  }

  const activationHistory = Array.isArray(src.activationHistory)
    ? src.activationHistory.filter((h) => h && typeof h.action === 'string' && typeof h.timestamp === 'string').slice(0, 30)
    : [];

  return {
    state,
    active: state === OVERRIDE_STATES.ACTIVE,
    activeProfileId,
    previousProfileId,
    activatedAt: typeof src.activatedAt === 'string' ? src.activatedAt : null,
    deactivatedAt: typeof src.deactivatedAt === 'string' ? src.deactivatedAt : null,
    moduleOverrides,
    activationHistory,
  };
}

/**
 * Validate a user-created Custom Operational Profile.
 */
export function validateCustomProfileInput(raw) {
  if (!raw || typeof raw !== 'object') return { valid: false, error: 'Invalid profile payload.' };
  if (SCRIPT_GUARD.test(`${raw.name || ''} ${raw.description || ''}`)) {
    return { valid: false, error: 'Executable script content is not allowed in profile fields.' };
  }
  const name = sanitizeText(raw.name || '', 60);
  if (!name) return { valid: false, error: 'Custom Profile Name is required.' };

  const allowedModes = new Set([
    APP_MODES.DASHBOARD,
    APP_MODES.INTELLIGENCE,
    APP_MODES.VISION,
    APP_MODES.COMMUNICATION,
    APP_MODES.MISSIONS,
    APP_MODES.OVERRIDE,
    APP_MODES.ATLAS,
  ]);
  const targetMode = allowedModes.has(raw.targetMode) ? raw.targetMode : APP_MODES.DASHBOARD;
  const hudDensity = ['compact', 'standard', 'detailed'].includes(raw.hudDensity) ? raw.hudDensity : 'standard';
  const hudVisible = raw.hudVisible !== false;

  const nonCriticalIds = new Set(CONTROLLABLE_MODULES.filter((m) => !m.critical).map((m) => m.id));
  const disabledModules = Array.isArray(raw.disabledModules)
    ? [...new Set(raw.disabledModules.filter((id) => nonCriticalIds.has(id)))]
    : [];

  return {
    valid: true,
    data: {
      name,
      description: sanitizeText(raw.description || 'User-configured operational profile.', 200),
      targetMode,
      hudDensity,
      hudVisible,
      disabledModules,
    },
  };
}
