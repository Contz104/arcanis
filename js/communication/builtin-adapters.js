/**
 * ARCANIS — The Arcane Vision Engine
 * Built-In ARCANIS Module Communication Adapters (Phase 04 — Milestone 01)
 *
 * Registers communication adapters strictly for ARCANIS modules that genuinely
 * exist in the running application, synchronizing each agent's status live from
 * real StateManager slices & EventManager signals.
 *
 * HONESTY RULE: Never registers unimplemented modules as Online (e.g. Mission
 * Assistance Agent is only registered once Phase 05 Mission Assistance exists).
 */

import {
  AGENT_STATES,
  CAMERA_STATES,
  MESSAGE_TYPES,
  RECOGNITION_STATUSES,
  SERVICE_STATUS,
  SYSTEM_EVENTS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'BuiltinAgentAdapters',
  milestone: 'Phase 04 — Milestone 01',
  implemented: true,
});

function computeRealStatuses(state) {
  const cam = state.camera || {};
  const rec = state.recognition || {};
  const trk = state.tracking || {};
  const ov = state.overlay || {};
  const ar = state.ar || {};
  const vis = state.vision || {};
  const intel = state.intelligence || {};

  return {
    'core-system': {
      status:
        state.system?.statusLabel === SERVICE_STATUS.ERROR
          ? AGENT_STATES.ERROR
          : AGENT_STATES.ONLINE,
      note: `Core ${state.system?.statusLabel || 'READY'}`,
    },
    intelligence: {
      status: !intel.initialized
        ? AGENT_STATES.INITIALIZING
        : intel.pipelineStatus === 'PROCESSING'
          ? AGENT_STATES.BUSY
          : AGENT_STATES.ONLINE,
      note: `Local engine: ${intel.localEngineStatus || 'READY'}`,
    },
    vision: {
      status: !vis.initialized
        ? AGENT_STATES.INITIALIZING
        : vis.session?.paused
          ? AGENT_STATES.PAUSED
          : vis.session?.active
            ? AGENT_STATES.BUSY
            : AGENT_STATES.ONLINE,
      note: `Vision session: ${vis.session?.status || 'STANDBY'}`,
    },
    camera: {
      status:
        cam.status === CAMERA_STATES.ACTIVE
          ? AGENT_STATES.ONLINE
          : cam.status === CAMERA_STATES.ERROR || cam.status === CAMERA_STATES.PERMISSION_DENIED
            ? AGENT_STATES.ERROR
            : AGENT_STATES.OFFLINE,
      note: cam.status === CAMERA_STATES.ACTIVE ? `${cam.facingMode} live` : 'Camera standby',
    },
    recognition: {
      status:
        rec.lastError || rec.status === RECOGNITION_STATUSES.ERROR
          ? AGENT_STATES.ERROR
          : rec.status === RECOGNITION_STATUSES.RUNNING || rec.status === RECOGNITION_STATUSES.DETECTING
            ? AGENT_STATES.BUSY
            : rec.status === RECOGNITION_STATUSES.PAUSED
              ? AGENT_STATES.PAUSED
              : rec.modelStatus === SERVICE_STATUS.READY
                ? AGENT_STATES.ONLINE
                : AGENT_STATES.OFFLINE,
      note: `Model: ${rec.modelStatus || 'UNAVAILABLE'}`,
    },
    tracking: {
      status: trk.active ? AGENT_STATES.ONLINE : AGENT_STATES.OFFLINE,
      note: trk.active ? `${trk.counts?.active || 0} active track(s)` : 'Tracking standby',
    },
    overlay: {
      status: ov.lastError
        ? AGENT_STATES.ERROR
        : ov.running
          ? AGENT_STATES.ONLINE
          : AGENT_STATES.OFFLINE,
      note: ov.running ? `Preset: ${ov.settings?.presetId || 'standard'}` : 'Overlay standby',
    },
    'ar-interface': {
      status:
        ar.lastError || !ar.supported
          ? AGENT_STATES.ERROR
          : ar.sessionActive && ar.sessionPaused
            ? AGENT_STATES.PAUSED
            : ar.sessionActive
              ? AGENT_STATES.ONLINE
              : AGENT_STATES.OFFLINE,
      note: `AR ${ar.status || 'STANDBY'}`,
    },
    diagnostics: {
      status: AGENT_STATES.ONLINE,
      note: `Last health: ${vis.diagnostics?.overallHealth || 'NOT_RUN'}`,
    },
  };
}

/**
 * Register built-in ARCANIS module adapters onto AgentCommunicationProtocol
 * and subscribe to live EventManager signals so agent states stay truthful.
 * @param {import('./communication-protocol.js').AgentCommunicationProtocol} protocol
 * @param {object} app - ArcanisApp instance
 * @returns {{ registeredIds: string[], deferredIds: string[], detach: () => void }}
 */
export function registerBuiltinAgents(protocol, app) {
  const state = app.stateManager.getState();
  const initialStatuses = computeRealStatuses(state);
  const registeredIds = [];
  const deferredIds = [];

  const registerIfPresent = (condition, spec, snapshotBuilder) => {
    if (!condition) {
      deferredIds.push(spec.id);
      return;
    }
    const initStatus = initialStatuses[spec.id] || { status: AGENT_STATES.OFFLINE, note: '' };
    protocol.registerAgent(
      {
        ...spec,
        status: initStatus.status,
        statusNote: initStatus.note,
      },
      (msg, { ack }) => {
        // Safe, read-only local message handler (never executes arbitrary code)
        const snapshot = typeof snapshotBuilder === 'function' ? snapshotBuilder(app.stateManager.getState()) : null;
        ack(`${spec.name} processed ${msg.type}`);

        if (msg.type === MESSAGE_TYPES.DATA_REQUEST && msg.senderId && msg.senderId !== spec.id && snapshot) {
          protocol.sendMessage({
            senderId: spec.id,
            receiverId: msg.senderId,
            type: MESSAGE_TYPES.DATA_RESPONSE,
            priority: msg.priority,
            payload: { inReplyTo: msg.id, snapshot },
          });
        }
        return snapshot;
      }
    );
    registeredIds.push(spec.id);
  };

  registerIfPresent(
    Boolean(app.systemManager),
    {
      id: 'core-system',
      name: 'Core System Agent',
      type: 'core',
      description: 'Coordinates application lifecycle, module registry, capabilities, and global readiness.',
      capabilities: ['system-status', 'capabilities', 'lifecycle', 'broadcast'],
      permissions: { canBroadcast: true, canSendCommands: true, canReceive: true },
    },
    (s) => ({ status: s.system.statusLabel, online: s.system.online, version: s.app.version })
  );

  registerIfPresent(
    Boolean(app.localProcessingEngine && app.dataAnalysisEngine),
    {
      id: 'intelligence',
      name: 'Intelligence Agent',
      type: 'intelligence',
      description: 'Manages local data analysis, processing pipelines, tactical fusion, and Free AI providers.',
      capabilities: ['data-analysis', 'tactical-fusion', 'local-processing'],
      permissions: { canBroadcast: true, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      localEngineStatus: s.intelligence.localEngineStatus,
      pipelineStatus: s.intelligence.pipelineStatus,
    })
  );

  registerIfPresent(
    Boolean(app.visionSessionManager),
    {
      id: 'vision',
      name: 'Vision Agent',
      type: 'vision',
      description: 'Coordinates unified Phase 03 Vision sessions, visual feedback, and adaptive performance.',
      capabilities: ['vision-session', 'visual-feedback', 'performance-telemetry'],
      permissions: { canBroadcast: true, canSendCommands: true, canReceive: true },
    },
    (s) => ({
      sessionStatus: s.vision.session.status,
      overallFeedback: s.vision.feedback.overallStatus,
      loadLevel: s.vision.metrics.loadLevel,
    })
  );

  registerIfPresent(
    Boolean(app.cameraManager),
    {
      id: 'camera',
      name: 'Camera Agent',
      type: 'hardware',
      description: 'Manages explicit-consent local WebRTC video streams, lens switching, and resolution telemetry.',
      capabilities: ['camera-stream', 'lens-switch', 'resolution-profile'],
      permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      status: s.camera.status,
      facingMode: s.camera.facingMode,
      resolution: s.camera.resolution,
    })
  );

  registerIfPresent(
    Boolean(app.visualRecognitionManager),
    {
      id: 'recognition',
      name: 'Recognition Agent',
      type: 'vision-ai',
      description: 'Runs local MediaPipe EfficientDet-Lite0 object detection on camera frames and uploaded images.',
      capabilities: ['object-detection', 'classification', 'coco-80'],
      permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      status: s.recognition.status,
      modelStatus: s.recognition.modelStatus,
      objectCount: s.recognition.objects?.length || 0,
    })
  );

  registerIfPresent(
    Boolean(app.objectTrackingEngine),
    {
      id: 'tracking',
      name: 'Tracking Agent',
      type: 'vision',
      description: 'Maintains temporary session-based object tracking IDs, IoU association, and movement trails.',
      capabilities: ['object-tracking', 'iou-association', 'movement-trails'],
      permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      active: s.tracking.active,
      counts: s.tracking.counts,
    })
  );

  registerIfPresent(
    Boolean(app.digitalOverlayManager),
    {
      id: 'overlay',
      name: 'Overlay Agent',
      type: 'rendering',
      description: 'Coordinates Canvas 2D bounding boxes, digital labels, floating panels, and HUD presets.',
      capabilities: ['canvas-overlay', 'hud-presets', 'floating-panels'],
      permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      running: s.overlay.running,
      presetId: s.overlay.settings?.presetId,
      renderedObjectsCount: s.overlay.renderedObjectsCount,
    })
  );

  registerIfPresent(
    Boolean(app.arInterfaceEngine),
    {
      id: 'ar-interface',
      name: 'AR Interface Agent',
      type: 'rendering',
      description: 'Renders 2D camera-space AR markers, floating callouts, spatial lines, grids, and AR modes.',
      capabilities: ['ar-2d-overlay', 'ar-modes', 'ar-session'],
      permissions: { canBroadcast: false, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      status: s.ar.status,
      modeId: s.ar.settings?.modeId,
      renderedObjectsCount: s.ar.renderedObjectsCount,
    })
  );

  registerIfPresent(
    Boolean(app.visualDiagnosticsEngine),
    {
      id: 'diagnostics',
      name: 'Diagnostics Agent',
      type: 'diagnostics',
      description: 'Performs non-invasive Vision & Communication health checks and troubleshooting reports.',
      capabilities: ['vision-diagnostics', 'comm-diagnostics', 'health-check'],
      permissions: { canBroadcast: true, canSendCommands: false, canReceive: true },
    },
    (s) => ({
      visionHealth: s.vision.diagnostics?.overallHealth || 'NOT_RUN',
      commHealth: s.communication.diagnostics?.overallHealth || 'NOT_RUN',
    })
  );

  // Mission Assistance Agent is intentionally NOT registered until Phase 05 exists
  registerIfPresent(
    Boolean(app.missionManager),
    {
      id: 'mission-assistance',
      name: 'Mission Assistance Agent',
      type: 'mission',
      description: 'Manages mission cards, objectives, and tactical situation assessment (Phase 05).',
      capabilities: ['missions', 'objectives'],
      permissions: { canBroadcast: true, canSendCommands: false, canReceive: true },
    },
    () => null
  );

  // Live status synchronization via EventManager
  const syncAll = () => {
    const nextMap = computeRealStatuses(app.stateManager.getState());
    for (const id of registeredIds) {
      if (nextMap[id]) {
        protocol.updateAgentStatus(id, nextMap[id].status, nextMap[id].note);
      }
    }
  };

  const syncEvents = [
    SYSTEM_EVENTS.APP_READY,
    SYSTEM_EVENTS.SYSTEM_STATUS_UPDATED,
    SYSTEM_EVENTS.CAMERA_STARTED,
    SYSTEM_EVENTS.CAMERA_STOPPED,
    SYSTEM_EVENTS.CAMERA_ERROR,
    SYSTEM_EVENTS.RECOGNITION_STARTED,
    SYSTEM_EVENTS.RECOGNITION_COMPLETED,
    SYSTEM_EVENTS.RECOGNITION_PAUSED,
    SYSTEM_EVENTS.RECOGNITION_STOPPED,
    SYSTEM_EVENTS.RECOGNITION_FAILED,
    SYSTEM_EVENTS.TRACKING_STARTED,
    SYSTEM_EVENTS.TRACKING_STOPPED,
    SYSTEM_EVENTS.OVERLAY_STARTED,
    SYSTEM_EVENTS.OVERLAY_STOPPED,
    SYSTEM_EVENTS.AR_SESSION_STARTED,
    SYSTEM_EVENTS.AR_SESSION_PAUSED,
    SYSTEM_EVENTS.AR_SESSION_RESUMED,
    SYSTEM_EVENTS.AR_SESSION_STOPPED,
    SYSTEM_EVENTS.VISION_SESSION_STARTED,
    SYSTEM_EVENTS.VISION_SESSION_PAUSED,
    SYSTEM_EVENTS.VISION_SESSION_RESUMED,
    SYSTEM_EVENTS.VISION_SESSION_STOPPED,
    SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_STARTED,
    SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_COMPLETED,
    SYSTEM_EVENTS.VISION_DIAGNOSTICS_COMPLETED,
  ].filter(Boolean);

  const unsubs = syncEvents.map((ev) => app.eventManager.on(ev, syncAll));

  return {
    registeredIds,
    deferredIds,
    detach: () => {
      for (const unsub of unsubs) {
        if (typeof unsub === 'function') unsub();
      }
    },
  };
}
