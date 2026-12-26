/**
 * ARCANIS — The Arcane Vision Engine
 * Genuine System Activity History Manager (Milestone 02)
 *
 * Listens to real EventManager signals and renders chronological Activity Log
 * items or the reusable Empty State component. Never fabricates fake events.
 */

import { STORAGE_STORES, SYSTEM_EVENTS } from '../utils/constants.js';

const MAX_ENTRIES = 24;

export class ActivityManager {
  /**
   * @param {{
   *   stateManager: import('../core/state-manager.js').StateManager,
   *   eventManager: import('../core/event-manager.js').EventManager,
   *   storageService?: import('../services/storage-service.js').StorageService | null,
   * }} deps
   */
  constructor({ stateManager, eventManager, storageService = null }) {
    this.stateManager = stateManager;
    this.eventManager = eventManager;
    this.storageService = storageService;
    this.listEl = null;
    this.emptyEl = null;
    this.clearBtn = null;
    this._counter = 0;
  }

  /**
   * Subscribe early to EventManager so boot-time events are genuinely captured.
   */
  attachListeners() {
    this.eventManager.on(SYSTEM_EVENTS.APP_BOOTING, ({ version }) => {
      this.record('System', `Application initialized (v${version}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAPABILITIES_CHECKED, (caps) => {
      const count = Object.values(caps || {}).filter(Boolean).length;
      this.record('Core', `Browser capabilities checked (${count} supported APIs detected).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.UI_LOADED, () => {
      this.record('HUD', 'Interface and HUD components loaded.', 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.APP_READY, ({ readiness }) => {
      this.record('Core', `Core system status: ${String(readiness).toUpperCase()}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.MODE_CHANGED, ({ label }) => {
      this.record('Nav', `Switched view to ${label}.`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.MODULE_UNAVAILABLE, ({ label, status }) => {
      this.record('Module', `${label} module is currently ${status}.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.SETTINGS_UPDATED, ({ summary }) => {
      this.record('Settings', `Settings updated: ${summary}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.NETWORK_CHANGED, ({ online }) => {
      this.record('Network', online ? 'Connection restored (ONLINE).' : 'Network offline detected (OFFLINE).', online ? 'info' : 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.SYSTEM_ERROR, ({ context, message }) => {
      this.record('Error', `${context}: ${message}`, 'error');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAMERA_REQUEST, ({ facingMode, resolutionProfile }) => {
      this.record('Camera', `Requesting ${facingMode} camera (${resolutionProfile} profile).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAMERA_STARTED, ({ facingMode, width, height }) => {
      this.record('Camera', `Camera stream live (${facingMode}, ${width}×${height}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAMERA_STOPPED, ({ reason }) => {
      const note = reason === 'backgrounded' ? 'released while backgrounded' : 'stopped cleanly';
      this.record('Camera', `Camera stream ${note}.`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAMERA_SWITCHED, ({ facingMode, active }) => {
      this.record('Camera', `Camera lens switched to ${facingMode}${active ? ' (live)' : ' (standby)'}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAMERA_RESOLUTION_CHANGED, ({ profileId, target, actual }) => {
      const detail = actual && actual.width ? `actual ${actual.width}×${actual.height}` : `target ${target}`;
      this.record('Camera', `Resolution profile set to ${profileId} (${detail}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.CAMERA_ERROR, ({ code, message }) => {
      this.record('Camera', `Camera error (${code}): ${message}`, 'error');
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_INITIALIZED, ({ counts }) => {
      this.record(
        'Intel',
        `Intelligence infrastructure ready (${counts.available}/${counts.registered} providers available).`,
        'info'
      );
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_FALLBACK_ACTIVATED, ({ preferredProviderId, selectedProcessor }) => {
      this.record(
        'Fallback',
        `Fallback activated: ${preferredProviderId} unavailable → routed to ${selectedProcessor}.`,
        'warn'
      );
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_COMPLETED, ({ taskType, selectedProcessor, durationMs }) => {
      this.record('Pipeline', `Completed ${taskType} via ${selectedProcessor} (${durationMs}ms).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_PROCESSING_FAILED, ({ taskType, status }) => {
      this.record('Pipeline', `Task ${taskType} ended with status ${status}.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_DIAGNOSTICS_UPDATED, () => {
      this.record('Intel', 'Intelligence diagnostics refreshed.', 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.SETTINGS_RESET, () => {
      this.record('Settings', 'Application settings reset to defaults.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.STORAGE_DATA_EXPORTED, ({ totalRecords }) => {
      this.record('Storage', `Exported JSON backup (${totalRecords} records).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.STORAGE_DATA_IMPORTED, ({ importedCount }) => {
      this.record('Storage', `Imported JSON backup (${importedCount} records).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, ({ scope, stores }) => {
      const label = scope === 'full' ? 'full ARCANIS reset' : stores.join(', ');
      this.record('Storage', `Cleared local data (${label}).`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.PWA_INSTALL_AVAILABLE, () => {
      this.record('PWA', 'Native PWA installation is available on this device.', 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.PWA_INSTALLED, () => {
      this.record('PWA', 'ARCANIS installed as a Progressive Web App.', 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.PWA_UPDATE_AVAILABLE, () => {
      this.record('PWA', 'New ARCANIS Service Worker update ready to apply.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.ANALYSIS_COMPLETED, ({ analysisType, processingMethod, durationMs }) => {
      this.record('Analysis', `Completed ${analysisType} (${processingMethod}, ${durationMs}ms).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ANALYSIS_FAILED, ({ analysisType, status }) => {
      this.record('Analysis', `Analysis ${analysisType} ended with status ${status}.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.ANALYSIS_HISTORY_CLEARED, () => {
      this.record('Analysis', 'Cleared local analysis history.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_STARTED, ({ inputType }) => {
      this.record('Vision', `Visual recognition started (${inputType}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_COMPLETED, ({ inputType, objectCount, processingDurationMs }) => {
      this.record('Vision', `Recognition completed (${inputType}): ${objectCount} object(s) in ${processingDurationMs}ms.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_PAUSED, () => {
      this.record('Vision', 'Live visual recognition paused.', 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_STOPPED, ({ reason }) => {
      this.record('Vision', `Live visual recognition stopped (${reason}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_FAILED, ({ inputType, error }) => {
      this.record('Vision', `Recognition error (${inputType}): ${error}`, 'error');
    });

    this.eventManager.on(SYSTEM_EVENTS.RECOGNITION_HISTORY_CLEARED, () => {
      this.record('Vision', 'Cleared local recognition history.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.ENVIRONMENT_SCANNER_STARTED, ({ scanIntervalMs }) => {
      this.record('Environment', `Environmental scanner active (${scanIntervalMs}ms interval).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ENVIRONMENT_SCANNER_STOPPED, ({ reason }) => {
      this.record('Environment', `Environmental scanner stopped (${reason}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.ENVIRONMENT_ANALYSIS_COMPLETED, ({ observationId, objectCount }) => {
      this.record('Environment', `Observation ${observationId} analyzed (${objectCount} object(s)).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ENVIRONMENT_ANOMALY_DETECTED, ({ title, simulated }) => {
      this.record('Anomaly', `${simulated ? '[SIM] ' : ''}${title}`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.ENVIRONMENT_HISTORY_CLEARED, () => {
      this.record('Environment', 'Cleared local environmental observation history.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.FUSION_COMPLETED, ({ recordCount, activeSourcesCount }) => {
      this.record('Tactical', `Fused ${recordCount} record(s) across ${activeSourcesCount} active source(s).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_REPORT_CREATED, ({ reportId, overallPriority }) => {
      this.record('Report', `Created report ${reportId} (${overallPriority}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.INTELLIGENCE_REPORT_EXPORTED, ({ reportId, format }) => {
      this.record('Report', `Exported ${reportId} as ${String(format).toUpperCase()}.`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.PERCEPTION_STARTED, ({ performanceMode, presetId }) => {
      this.record('Perception', `Enhanced visual perception live (${presetId}, ${performanceMode}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.PERCEPTION_STOPPED, ({ reason }) => {
      this.record('Perception', `Enhanced visual perception stopped (${reason}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.PERCEPTION_FILTER_CHANGED, ({ filterId }) => {
      this.record('Perception', `Visual filter changed to ${filterId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.PERCEPTION_PROCESSING_FAILED, ({ mode, error }) => {
      this.record('Perception', `Perception error (${mode}): ${error}`, 'error');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERLAY_PRESET_CHANGED, ({ presetId }) => {
      this.record('Overlay', `Digital overlay preset switched to ${presetId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERLAY_RENDERING_FAILED, ({ error }) => {
      this.record('Overlay', `Overlay rendering error: ${error}`, 'error');
    });

    this.eventManager.on(SYSTEM_EVENTS.TRACKING_STARTED, ({ sessionId }) => {
      this.record('Tracking', `Visual tracking session started (${sessionId}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.TRACKING_STOPPED, ({ reason }) => {
      this.record('Tracking', `Visual tracking session stopped (${reason}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.TRACKING_HISTORY_CLEARED, () => {
      this.record('Tracking', 'Cleared local tracking session history.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.SELECTION_CHANGED, ({ selectedIds }) => {
      const count = Array.isArray(selectedIds) ? selectedIds.length : 0;
      this.record('Selection', count > 0 ? `Selected ${count} visual target(s) (${selectedIds.join(', ')}).` : 'Selection updated.', 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.SELECTION_EXPIRED, ({ trackingId }) => {
      this.record('Selection', `Selected target ${trackingId || ''} expired cleanly.`.trim(), 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.SELECTION_HISTORY_CLEARED, () => {
      this.record('Selection', 'Cleared local selection history.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.AR_SESSION_STARTED, ({ modeId }) => {
      this.record('AR', `AR Interface session started (${modeId || 'standard'} mode).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.AR_SESSION_STOPPED, ({ reason }) => {
      this.record('AR', `AR Interface session stopped (${reason || 'user'}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.AR_MODE_CHANGED, ({ label, modeId }) => {
      this.record('AR', `AR mode switched to ${label || modeId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.VISION_SESSION_STARTED, ({ sessionId }) => {
      this.record('Vision', `Unified Vision session started (${sessionId || 'active'}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.VISION_SESSION_STOPPED, ({ reason }) => {
      this.record('Vision', `Unified Vision session stopped (${reason || 'user'}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.VISION_SESSION_RESET, () => {
      this.record('Vision', 'Visual session reset cleanly.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.VISION_DIAGNOSTICS_COMPLETED, ({ overallHealth, summary }) => {
      const detail = summary ? `${summary.pass}/${summary.total} pass` : '';
      this.record('Diagnostics', `Vision diagnostics completed (${overallHealth}${detail ? ` · ${detail}` : ''}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.VISION_PERFORMANCE_ADAPTED, ({ profileId, reason }) => {
      this.record('Perf', `Adaptive performance set to ${profileId} (${reason || 'tuned'}).`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.COMM_MESSAGE_FAILED, ({ senderId, receiverId, status }) => {
      this.record('Comms', `Agent message ${senderId} → ${receiverId} ended (${status}).`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.COMM_DIAGNOSTICS_COMPLETED, ({ overallHealth, summary }) => {
      const detail = summary ? `${summary.pass}/${summary.total} pass` : '';
      this.record('Comms', `Communication diagnostics completed (${overallHealth}${detail ? ` · ${detail}` : ''}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.COMM_LOG_CLEARED, () => {
      this.record('Comms', 'Cleared local agent communication logs.', 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.REMOTE_PAIRING_CONFIRMED, ({ displayName, deviceId }) => {
      this.record('Remote', `Paired with remote device ${displayName || deviceId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.REMOTE_PAIRING_REVOKED, ({ deviceId }) => {
      this.record('Remote', `Revoked remote pairing for ${deviceId}.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.REMOTE_CONNECTED, ({ deviceId }) => {
      this.record('Remote', `Remote device connected (${deviceId}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.REMOTE_DISCONNECTED, ({ deviceId }) => {
      this.record('Remote', `Remote device disconnected (${deviceId}).`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.REMOTE_DIAGNOSTICS_COMPLETED, ({ overallHealth }) => {
      this.record('Remote', `Remote network diagnostics completed (${overallHealth}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.SHARE_PACKAGE_SENT, ({ packageId, targetDeviceId }) => {
      this.record('Share', `Sent package ${packageId} to ${targetDeviceId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.SHARE_PACKAGE_IMPORTED, ({ packageId, method }) => {
      this.record('Share', `Imported package ${packageId} via ${method}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.SYNC_COMPLETED, ({ targetDeviceId, syncedCount }) => {
      this.record('Sync', `Synced ${syncedCount} package(s) with ${targetDeviceId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.SYNC_CONFLICT_DETECTED, ({ packageId }) => {
      this.record('Sync', `Sync conflict detected on ${packageId} — awaiting resolution.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_CREATED, ({ mission }) => {
      if (mission) this.record('Mission', `Created mission "${mission.name}" (${mission.status}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_OBJECTIVE_UPDATED, ({ mission, objective, currentStatus }) => {
      if (mission && objective) {
        this.record('Mission', `Objective "${objective.title}" → ${currentStatus} (${mission.progress?.progressPct ?? 0}%).`, 'info');
      }
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_COMPLETED, ({ mission }) => {
      if (mission) this.record('Mission', `Completed mission "${mission.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_CANCELLED, ({ mission }) => {
      if (mission) this.record('Mission', `Cancelled mission "${mission.name}".`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_DUPLICATED, ({ mission }) => {
      if (mission) this.record('Mission', `Duplicated mission as "${mission.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_DELETED, ({ missionName }) => {
      if (missionName) this.record('Mission', `Deleted mission "${missionName}".`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.OBJECTIVE_CREATED, ({ objective }) => {
      if (objective) this.record('Objective', `Created objective "${objective.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.OBJECTIVE_COMPLETED, ({ objective }) => {
      if (objective) this.record('Objective', `Completed objective "${objective.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.OBJECTIVE_BLOCKED, ({ objective }) => {
      if (objective) this.record('Objective', `Objective "${objective.name}" is blocked by prerequisites.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.OBJECTIVE_OVERDUE, ({ objective }) => {
      if (objective) this.record('Objective', `Objective "${objective.name}" is overdue.`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.TACTICAL_INFO_VERIFIED, ({ record }) => {
      if (record) this.record('TacticalInfo', `Verified info record "${record.title}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.DECISION_STATUS_CHANGED, ({ decision, currentStatus }) => {
      if (decision) this.record('Decision', `Decision "${decision.title}" → ${currentStatus}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.MISSION_REPORT_GENERATED, ({ report }) => {
      if (report) this.record('Report', `Generated Mission Intelligence Report ${report.reportId}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ASSESSMENT_GENERATED, ({ assessment }) => {
      if (assessment) this.record('Awareness', `Generated Situation Assessment ${assessment.id} (${assessment.currentStatus}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.AGENT_PROFILE_REGISTERED, ({ profile }) => {
      if (profile) this.record('Agent', `Registered non-biometric agent profile "${profile.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_ACTIVATED, ({ profileId }) => {
      this.record('Override', `Override Mode activated (Profile: ${profileId || 'normal'}).`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_DEACTIVATED, () => {
      this.record('Override', 'Override Mode deactivated; restored Normal Mode.', 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_PROFILE_CHANGED, ({ profile }) => {
      if (profile) this.record('Override', `Operational profile switched to "${profile.name}".`, 'purple');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_EMERGENCY_EXECUTED, ({ actionId }) => {
      this.record('Override', `Safe emergency control executed (${actionId || 'action'}).`, 'warn');
    });

    this.eventManager.on(SYSTEM_EVENTS.OVERRIDE_RECOVERY_EXECUTED, ({ opId }) => {
      this.record('Override', `Recovery operation completed (${opId || 'recovery'}).`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ATLAS_LAYER_CHANGED, ({ layer }) => {
      if (layer) this.record('Atlas', `Switched map layer to ${layer.name}.`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ATLAS_MARKER_CREATED, ({ marker }) => {
      if (marker) this.record('Atlas', `Created custom marker "${marker.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ATLAS_COLLECTION_CREATED, ({ collection }) => {
      if (collection) this.record('Atlas', `Created location collection "${collection.name}".`, 'info');
    });

    this.eventManager.on(SYSTEM_EVENTS.ATLAS_DATA_IMPORTED, ({ importedLocations, importedMarkers }) => {
      this.record('Atlas', `Imported Atlas dataset (${importedLocations} loc, ${importedMarkers} markers).`, 'purple');
    });
  }

  /**
   * Bind DOM targets once the interface is mounted.
   */
  mount() {
    if (typeof document === 'undefined') return;
    this.listEl = document.getElementById('activity-log-list');
    this.emptyEl = document.getElementById('activity-empty-state');
    this.clearBtn = document.getElementById('btn-clear-activity');

    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => {
        this.clear();
      });
    }

    this.render(this.stateManager.getState());
  }

  /**
   * Append a genuine timestamped activity entry into centralized state.
   * @param {string} category
   * @param {string} message
   * @param {'info' | 'warn' | 'purple' | 'error'} [level='info']
   */
  record(category, message, level = 'info') {
    const privacy = this.stateManager.getSlice('settings')?.privacy;
    if (privacy && privacy.recordActivityHistory === false) {
      return;
    }

    this._counter += 1;
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    const timestamp = now.toISOString();
    const entry = {
      id: `act-${Date.now()}-${this._counter}`,
      category,
      message,
      level,
      time,
      timestamp,
    };

    const current = this.stateManager.getSlice('activity').entries || [];
    const next = [entry, ...current].slice(0, MAX_ENTRIES);
    this.stateManager.updateSlice('activity', { entries: next });
    this.eventManager.emit(SYSTEM_EVENTS.ACTIVITY_RECORDED, entry);

    if (this.storageService && this.stateManager.getSlice('storage')?.initialized) {
      const limit = privacy?.retentionLimit || 50;
      void this.storageService
        .putRecord(STORAGE_STORES.APP_ACTIVITY, entry)
        .then(() => this.storageService.enforceRetention(STORAGE_STORES.APP_ACTIVITY, limit))
        .catch(() => {});
    }
  }

  /**
   * Clear visible activity history and reveal the Empty State component.
   */
  clear() {
    this.stateManager.updateSlice('activity', { entries: [] });
  }

  /**
   * Render current activity entries into the Activity Panel.
   * @param {object} state
   */
  render(state) {
    if (!this.listEl || !this.emptyEl) return;

    const entries = state.activity?.entries || [];
    this.listEl.replaceChildren();

    if (entries.length === 0) {
      this.listEl.hidden = true;
      this.emptyEl.hidden = false;
      return;
    }

    this.emptyEl.hidden = true;
    this.listEl.hidden = false;

    for (const entry of entries) {
      const li = document.createElement('li');
      li.className = `hud-activity-item hud-activity-item--${entry.level}`;

      const tag = document.createElement('span');
      tag.className = 'hud-activity-item__tag';
      tag.textContent = entry.category;

      const msg = document.createElement('span');
      msg.className = 'hud-activity-item__msg';
      msg.textContent = entry.message;

      const time = document.createElement('time');
      time.className = 'hud-activity-item__time';
      time.textContent = entry.time;

      li.append(tag, msg, time);
      this.listEl.appendChild(li);
    }
  }
}
