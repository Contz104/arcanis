/**
 * ARCANIS — The Arcane Vision Engine
 * Override System Diagnostics, Safe Emergency Controls & Recovery Executor
 * (Phase 06 — Milestone 01)
 *
 * Strictly operates inside ARCANIS application boundaries:
 * - Never bypasses browser, Android, or OS security/permissions.
 * - Never claims to inspect OS/hardware telemetry inaccessible to web apps.
 * - Normal emergency & recovery controls preserve ALL persistent user data.
 */

import {
  CAMERA_STATES,
  DIAGNOSTIC_HEALTH_STATES,
  OPERATIONAL_PROFILES,
  SERVICE_STATUS,
  STORAGE_KEYS,
} from '../utils/constants.js';
import { validateSettings } from '../ui/settings.js';
import { validateOverrideConfig } from './override-catalog.js';

export const MODULE_META = Object.freeze({
  name: 'OverrideDiagnostics',
  milestone: 'Phase 06 — Milestone 01',
  implemented: true,
});

/**
 * Execute all 13 real application-level system diagnostic checks.
 * Never fabricates passing results for unavailable APIs or untested hardware.
 * @param {object} app - ArcanisApp instance (or partial context)
 */
export async function runFullSystemDiagnostics(app) {
  const state = app?.stateManager?.getState?.() || {};
  const nowIso = new Date().toISOString();
  const checks = [];

  const push = (id, label, status, detail) => {
    checks.push({ id, label, status, detail, checkedAt: nowIso });
  };

  // 1. Application Status
  const sysLabel = state.system?.statusLabel || SERVICE_STATUS.INITIALIZING;
  push(
    'app-status',
    'Application Status',
    sysLabel === SERVICE_STATUS.READY
      ? DIAGNOSTIC_HEALTH_STATES.HEALTHY
      : sysLabel === SERVICE_STATUS.ERROR
        ? DIAGNOSTIC_HEALTH_STATES.ERROR
        : DIAGNOSTIC_HEALTH_STATES.WARNING,
    `Core status: ${sysLabel} (v${state.app?.version || 'dev'})`
  );

  // 2. Module Availability
  const modSum = app?.systemManager?.getModuleSummary?.() || { active: 0, staged: 0, total: 0 };
  push(
    'module-availability',
    'Module Availability',
    modSum.active > 0 ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.ERROR,
    `${modSum.active} active modules · ${modSum.staged} staged placeholders`
  );

  // 3. Module Errors
  const errs = [
    state.system?.lastError,
    state.camera?.error,
    state.recognition?.error,
    state.communication?.lastError,
    state.remote?.lastError,
    state.sharing?.lastError,
    state.missions?.lastError,
    state.objectives?.lastError,
  ].filter(Boolean);
  push(
    'module-errors',
    'Module Errors',
    errs.length === 0 ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.WARNING,
    errs.length === 0 ? 'Zero active runtime module errors reported.' : `${errs.length} module error(s) present.`
  );

  // 4. Camera Permission Status
  const camPerm = state.permissions?.camera || 'unknown';
  push(
    'camera-permission',
    'Camera Permission Status',
    camPerm === 'granted'
      ? DIAGNOSTIC_HEALTH_STATES.HEALTHY
      : camPerm === 'denied'
        ? DIAGNOSTIC_HEALTH_STATES.WARNING
        : camPerm === 'unsupported'
          ? DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE
          : DIAGNOSTIC_HEALTH_STATES.NOT_TESTED,
    `Camera permission: ${camPerm} · Stream: ${state.camera?.status || 'standby'}`
  );

  // 5. Location Permission Status
  const locPerm = state.awareness?.location?.permission || state.permissions?.geolocation || 'unknown';
  push(
    'location-permission',
    'Location Permission Status',
    locPerm === 'granted'
      ? DIAGNOSTIC_HEALTH_STATES.HEALTHY
      : locPerm === 'denied'
        ? DIAGNOSTIC_HEALTH_STATES.WARNING
        : locPerm === 'unsupported'
          ? DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE
          : DIAGNOSTIC_HEALTH_STATES.NOT_TESTED,
    `Location permission: ${locPerm} · Watching: ${Boolean(state.awareness?.location?.watching)}`
  );

  // 6. IndexedDB Status
  const idbReady = Boolean(state.storage?.indexedDbReady);
  push(
    'indexeddb-status',
    'IndexedDB Status',
    idbReady ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.WARNING,
    idbReady
      ? `IndexedDB ready (v${state.storage?.databaseVersion || '?'})`
      : 'Running in safe memory fallback (IndexedDB unavailable in this environment).'
  );

  // 7. LocalStorage Status
  const lsAvail = Boolean(state.storage?.localStorageAvailable);
  push(
    'localstorage-status',
    'LocalStorage Status',
    lsAvail ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.WARNING,
    lsAvail ? 'LocalStorage read/write operational.' : 'LocalStorage unavailable — using memory fallback.'
  );

  // 8. Service Worker Status
  const swSup = Boolean(state.serviceWorker?.supported);
  const swSt = state.serviceWorker?.status || 'unavailable';
  push(
    'service-worker-status',
    'Service Worker Status',
    !swSup
      ? DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE
      : swSt === 'active' || swSt === 'registered'
        ? DIAGNOSTIC_HEALTH_STATES.HEALTHY
        : DIAGNOSTIC_HEALTH_STATES.WARNING,
    swSup ? `Service Worker status: ${swSt}` : 'Service Worker API not available in this context.'
  );

  // 9. Network Connectivity
  const online = Boolean(state.system?.online);
  push(
    'network-connectivity',
    'Network Connectivity',
    online ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.WARNING,
    online ? 'Browser reports online connectivity.' : 'Browser reports offline — local-first mode active.'
  );

  // 10. Remote Communication Status
  const remStats = state.remote?.stats || {};
  push(
    'remote-comm-status',
    'Remote Communication Status',
    state.remote?.initialized ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE,
    `${remStats.connectedDevices || 0}/${remStats.registeredDevices || 0} paired devices connected`
  );

  // 11. Vision Processing Status
  const visActive = Boolean(state.vision?.session?.active || state.camera?.status === CAMERA_STATES.ACTIVE);
  push(
    'vision-status',
    'Vision Processing Status',
    state.vision?.initialized ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE,
    visActive ? `Vision active (${state.vision?.session?.status || 'LIVE'})` : 'Vision subsystems initialized (Standby).'
  );

  // 12. Notification Status
  const notifInit = Boolean(state.notifications?.initialized);
  const notifPerm = state.notifications?.browserSupport?.permission || 'unsupported';
  push(
    'notification-status',
    'Notification Status',
    notifInit ? DIAGNOSTIC_HEALTH_STATES.HEALTHY : DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE,
    `In-app engine active (${state.notifications?.unreadCount || 0} unread) · Browser API: ${notifPerm}`
  );

  // 13. Storage Availability
  const quota = state.storage?.quotaEstimate;
  let storageStatus = DIAGNOSTIC_HEALTH_STATES.HEALTHY;
  let storageDetail = 'Quota API unavailable in this environment.';
  if (quota && typeof quota.usage === 'number' && typeof quota.quota === 'number' && quota.quota > 0) {
    const pct = Math.round((quota.usage / quota.quota) * 100);
    storageStatus = pct >= 90 ? DIAGNOSTIC_HEALTH_STATES.WARNING : DIAGNOSTIC_HEALTH_STATES.HEALTHY;
    storageDetail = `Estimated browser quota used: ${pct}%`;
  } else if (!lsAvail && !idbReady) {
    storageStatus = DIAGNOSTIC_HEALTH_STATES.WARNING;
    storageDetail = 'Persistent browser storage unavailable; operating in memory fallback.';
  }
  push('storage-availability', 'Storage Availability', storageStatus, storageDetail);

  const summary = {
    healthy: checks.filter((c) => c.status === DIAGNOSTIC_HEALTH_STATES.HEALTHY).length,
    warning: checks.filter((c) => c.status === DIAGNOSTIC_HEALTH_STATES.WARNING).length,
    error: checks.filter((c) => c.status === DIAGNOSTIC_HEALTH_STATES.ERROR).length,
    unavailable: checks.filter((c) => c.status === DIAGNOSTIC_HEALTH_STATES.UNAVAILABLE).length,
    notTested: checks.filter((c) => c.status === DIAGNOSTIC_HEALTH_STATES.NOT_TESTED).length,
    total: checks.length,
  };

  const overallHealth =
    summary.error > 0
      ? DIAGNOSTIC_HEALTH_STATES.ERROR
      : summary.warning > 0
        ? DIAGNOSTIC_HEALTH_STATES.WARNING
        : DIAGNOSTIC_HEALTH_STATES.HEALTHY;

  return { lastRunAt: nowIso, overallHealth, summary, checks };
}

/**
 * Execute one of the 8 safe, application-level Emergency Controls.
 * Strictly releases active application resources without deleting persistent user data.
 */
export async function executeEmergencyControl(actionId, app, overrideEngine) {
  const executed = [];

  switch (actionId) {
    case 'stop-vision': {
      if (app?.arInterfaceEngine?.stop) { app.arInterfaceEngine.stop(); executed.push('ARInterface'); }
      if (app?.objectTrackingEngine?.stop) { app.objectTrackingEngine.stop('override-stop'); executed.push('ObjectTracking'); }
      if (app?.visualRecognitionManager?.stopLiveRecognition) { app.visualRecognitionManager.stopLiveRecognition('override-stop'); executed.push('VisualRecognition'); }
      if (app?.visualPerceptionManager?.stopLive) { app.visualPerceptionManager.stopLive('override-stop'); executed.push('VisualPerception'); }
      if (app?.environmentalScanner?.stop) { app.environmentalScanner.stop('override-stop'); executed.push('EnvironmentalScanner'); }
      if (app?.visionSessionManager?.stopSession) { app.visionSessionManager.stopSession('override-stop'); executed.push('VisionSession'); }
      if (app?.cameraManager?.stop) { app.cameraManager.stop(); executed.push('CameraStream'); }
      return {
        ok: true,
        actionId,
        summary: executed.length > 0
          ? `Stopped active vision processing & released camera stream (${executed.join(', ')}).`
          : 'No active vision subsystems required teardown.',
      };
    }

    case 'stop-location': {
      if (!app?.missionAwarenessManager?.locationEngine) {
        return { ok: false, actionId, error: 'Location Engine is unavailable.' };
      }
      app.missionAwarenessManager.locationEngine.stopLocationUpdates();
      return { ok: true, actionId, summary: 'Stopped any active geolocation watch updates cleanly.' };
    }

    case 'stop-background': {
      if (app?.realtimeDataEngine?.setPaused) {
        app.realtimeDataEngine.setPaused(true);
        executed.push('RealTimeDataEngine paused');
      }
      if (app?.environmentalScanner?.stop) {
        app.environmentalScanner.stop('override-stop');
        executed.push('EnvironmentalScanner stopped');
      }
      if (app?.visualRecognitionManager?.stopLiveRecognition) {
        app.visualRecognitionManager.stopLiveRecognition('override-stop');
        executed.push('LiveRecognition stopped');
      }
      return {
        ok: true,
        actionId,
        summary: executed.length > 0 ? `Stopped background loops: ${executed.join(', ')}.` : 'No background loops running.',
      };
    }

    case 'disconnect-remote': {
      if (!app?.remoteCommManager) {
        return { ok: false, actionId, error: 'Remote Communication Manager is unavailable.' };
      }
      const devices = app.remoteCommManager.deviceRegistry?.listDevices?.() || [];
      let disconnected = 0;
      for (const d of devices) {
        if (d.connectionStatus === 'Connected' || d.connectionStatus === 'Connecting') {
          app.remoteCommManager.disconnectDevice(d.deviceId);
          disconnected += 1;
        }
      }
      return {
        ok: true,
        actionId,
        summary: `Disconnected ${disconnected} active remote session(s). Paired device records preserved.`,
      };
    }

    case 'pause-optional': {
      if (!overrideEngine) return { ok: false, actionId, error: 'Override Engine unavailable.' };
      const optionalIds = ['visual-recognition', 'vision-perception', 'remote-communication', 'information-sharing'];
      for (const id of optionalIds) {
        overrideEngine._setOverrideFlagSilent(id, false);
      }
      overrideEngine._saveConfig();
      overrideEngine._syncState();
      return {
        ok: true,
        actionId,
        summary: `Paused ${optionalIds.length} optional modules (Vision, Remote, Sharing). Core & Missions remain active.`,
      };
    }

    case 'disable-animations': {
      if (app?.uiManager?.settingsManager?.updateAppearance) {
        app.uiManager.settingsManager.updateAppearance({ hudAnimations: false, reducedMotion: true });
      } else if (app?.stateManager) {
        const s = app.stateManager.getSlice('settings');
        app.stateManager.updateSlice('settings', {
          ...s,
          reducedMotion: true,
          appearance: { ...s.appearance, hudAnimations: false, reducedMotion: true },
        });
      }
      if (app?.notificationEngine?.updatePreferences) {
        app.notificationEngine.updatePreferences({ animationsEnabled: false, reducedMotion: true });
      }
      return { ok: true, actionId, summary: 'Disabled optional HUD & notification animations (Reduced Motion enabled).' };
    }

    case 'restore-interface': {
      if (app?.widgetManager?.restoreDefaultLayout) app.widgetManager.restoreDefaultLayout();
      if (app?.uiManager?.dynamicHud?.updatePreferences) {
        app.uiManager.dynamicHud.updatePreferences({ visible: true, density: 'standard' });
      }
      if (overrideEngine) await overrideEngine.applyProfile(OPERATIONAL_PROFILES.NORMAL, { silentLog: true });
      return { ok: true, actionId, summary: 'Restored default HUD density, widget layout, and Normal Profile.' };
    }

    case 'reset-session': {
      if (app?.objectSelectionEngine?.clearSelection) app.objectSelectionEngine.clearSelection();
      if (app?.infoSharingManager?.discardPendingImport) app.infoSharingManager.discardPendingImport();
      if (app?.realtimeDataEngine?.setPaused) app.realtimeDataEngine.setPaused(false);
      return {
        ok: true,
        actionId,
        summary: 'Cleared temporary session state (active selections & pending previews). All persistent IndexedDB user data preserved.',
      };
    }

    default:
      return { ok: false, actionId, error: `Unsupported emergency control "${actionId}".` };
  }
}

/**
 * Execute one of the 7 safe Recovery & Restoration operations (never deletes persistent user records).
 */
export async function executeRecoveryOperation(opId, overrideEngine, app) {
  switch (opId) {
    case 'restore-default-profile': {
      await overrideEngine.applyProfile(OPERATIONAL_PROFILES.NORMAL, { silentLog: true });
      return { ok: true, opId, summary: 'Restored Normal Operational Profile without altering user records.' };
    }
    case 'restore-default-dashboard': {
      if (app?.widgetManager?.restoreDefaultLayout) app.widgetManager.restoreDefaultLayout();
      if (app?.tacticalInfoEngine?.restoreDefaultPanels) app.tacticalInfoEngine.restoreDefaultPanels();
      if (app?.uiManager?.dynamicHud?.updatePreferences) {
        app.uiManager.dynamicHud.updatePreferences({ visible: true, density: 'standard' });
      }
      return { ok: true, opId, summary: 'Restored default Intelligence widgets, Tactical Panels, and Dynamic HUD.' };
    }
    case 'restore-module-config': {
      overrideEngine._resetModuleOverrides();
      return { ok: true, opId, summary: 'Restored all controllable modules to default Enabled state.' };
    }
    case 'restart-supported-modules': {
      const restarted = [];
      if (app?.realtimeDataEngine?.setPaused) { app.realtimeDataEngine.setPaused(false); restarted.push('RealTimeDataEngine'); }
      if (app?.refreshIntelligenceDiagnostics) { await app.refreshIntelligenceDiagnostics({ silent: true }); restarted.push('IntelligenceDiagnostics'); }
      if (app?.notificationEngine?.purgeExpired) { app.notificationEngine.purgeExpired(); restarted.push('NotificationEngine'); }
      return { ok: true, opId, summary: `Refreshed/restarted supported runtime modules (${restarted.join(', ') || 'Core'}).` };
    }
    case 'clear-temp-session': {
      return executeEmergencyControl('reset-session', app, overrideEngine);
    }
    case 'recover-invalid-config': {
      const raw = app?.storageService?.getLocal(STORAGE_KEYS.OVERRIDE_CONFIG, null);
      const sanitized = validateOverrideConfig(raw);
      overrideEngine._applySanitizedConfig(sanitized);
      return { ok: true, opId, summary: 'Validated and sanitized Override configuration safely.' };
    }
    case 'validate-stored-settings': {
      const rawSettings = app?.storageService?.getLocal(STORAGE_KEYS.SETTINGS, null);
      const validated = validateSettings(rawSettings);
      if (app?.storageService) app.storageService.setLocal(STORAGE_KEYS.SETTINGS, validated);
      return { ok: true, opId, summary: 'Validated stored ARCANIS settings against v1 schema; user data untouched.' };
    }
    default:
      return { ok: false, opId, error: `Unknown recovery operation "${opId}".` };
  }
}
