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
  VERSION: '0.27.0-dev',
  PHASE: 'Phase 06 — Advanced System Features',
  MILESTONE: 'Milestone 02 — ARCANIS Atlas',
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
  SETTINGS_INITIALIZED: 'settings:initialized',
  SETTINGS_UPDATED: 'settings:updated',
  SETTINGS_RESET: 'settings:reset',
  STORAGE_INITIALIZED: 'storage:initialized',
  STORAGE_OPERATION_COMPLETED: 'storage:operation-completed',
  STORAGE_OPERATION_FAILED: 'storage:operation-failed',
  STORAGE_DATA_IMPORTED: 'storage:data-imported',
  STORAGE_DATA_EXPORTED: 'storage:data-exported',
  STORAGE_DATA_CLEARED: 'storage:data-cleared',
  ACTIVITY_RECORDED: 'activity:recorded',
  NETWORK_CHANGED: 'network:changed',
  NETWORK_ONLINE: 'network:online',
  NETWORK_OFFLINE: 'network:offline',
  NETWORK_STATUS_CHANGED: 'network:status-changed',
  PWA_INSTALL_AVAILABLE: 'pwa:install-available',
  PWA_INSTALLED: 'pwa:installed',
  PWA_UPDATE_AVAILABLE: 'pwa:update-available',
  PWA_CACHE_UPDATED: 'pwa:cache-updated',
  ANALYSIS_STARTED: 'analysis:started',
  ANALYSIS_COMPLETED: 'analysis:completed',
  ANALYSIS_FAILED: 'analysis:failed',
  ANALYSIS_CANCELLED: 'analysis:cancelled',
  ANALYSIS_RESULT_SAVED: 'analysis:result-saved',
  ANALYSIS_HISTORY_CLEARED: 'analysis:history-cleared',
  RECOGNITION_STARTED: 'recognition:started',
  RECOGNITION_COMPLETED: 'recognition:completed',
  RECOGNITION_FAILED: 'recognition:failed',
  RECOGNITION_PAUSED: 'recognition:paused',
  RECOGNITION_STOPPED: 'recognition:stopped',
  RECOGNITION_OBJECT_DETECTED: 'recognition:object-detected',
  RECOGNITION_HISTORY_SAVED: 'recognition:history-saved',
  RECOGNITION_HISTORY_CLEARED: 'recognition:history-cleared',
  TOAST_SHOW: 'ui:toast',
  CAMERA_REQUEST: 'camera:request',
  CAMERA_STARTED: 'camera:started',
  CAMERA_STOPPED: 'camera:stopped',
  CAMERA_SWITCHED: 'camera:switched',
  CAMERA_RESOLUTION_CHANGED: 'camera:resolution-changed',
  CAMERA_ERROR: 'camera:error',
  INTELLIGENCE_INITIALIZED: 'intelligence:initialized',
  INTELLIGENCE_PROVIDER_REGISTERED: 'intelligence:provider-registered',
  INTELLIGENCE_PROVIDER_AVAILABLE: 'intelligence:provider-available',
  INTELLIGENCE_PROVIDER_UNAVAILABLE: 'intelligence:provider-unavailable',
  INTELLIGENCE_PROCESSING_STARTED: 'intelligence:processing-started',
  INTELLIGENCE_PROCESSING_COMPLETED: 'intelligence:processing-completed',
  INTELLIGENCE_PROCESSING_FAILED: 'intelligence:processing-failed',
  INTELLIGENCE_FALLBACK_ACTIVATED: 'intelligence:fallback-activated',
  INTELLIGENCE_DIAGNOSTICS_UPDATED: 'intelligence:diagnostics-updated',
  INTELLIGENCE_DATA_UPDATED: 'intelligence:data-updated',
  INTELLIGENCE_PANEL_UPDATED: 'intelligence:panel-updated',
  INTELLIGENCE_WIDGET_ADDED: 'intelligence:widget-added',
  INTELLIGENCE_WIDGET_REMOVED: 'intelligence:widget-removed',
  INTELLIGENCE_NOTIFICATION_CREATED: 'intelligence:notification-created',
  INTELLIGENCE_NOTIFICATION_READ: 'intelligence:notification-read',
  INTELLIGENCE_TIMELINE_UPDATED: 'intelligence:timeline-updated',
  INTELLIGENCE_DASHBOARD_UPDATED: 'intelligence:dashboard-updated',
  ENVIRONMENT_SCANNER_STARTED: 'environment:scanner-started',
  ENVIRONMENT_SCANNER_STOPPED: 'environment:scanner-stopped',
  ENVIRONMENT_OBSERVATION_CREATED: 'environment:observation-created',
  ENVIRONMENT_ANALYSIS_COMPLETED: 'environment:analysis-completed',
  ENVIRONMENT_OBJECT_UPDATED: 'environment:object-updated',
  ENVIRONMENT_CHANGE_DETECTED: 'environment:change-detected',
  ENVIRONMENT_ANOMALY_DETECTED: 'environment:anomaly-detected',
  ENVIRONMENT_ALERT_DISMISSED: 'environment:alert-dismissed',
  ENVIRONMENT_HISTORY_CLEARED: 'environment:history-cleared',
  FUSION_STARTED: 'fusion:started',
  FUSION_COMPLETED: 'fusion:completed',
  FUSION_FAILED: 'fusion:failed',
  INTELLIGENCE_CORRELATED: 'intelligence:correlated',
  INTELLIGENCE_PRIORITY_ASSIGNED: 'intelligence:priority-assigned',
  INTELLIGENCE_SUMMARY_GENERATED: 'intelligence:summary-generated',
  INTELLIGENCE_REPORT_CREATED: 'intelligence:report-created',
  INTELLIGENCE_REPORT_EXPORTED: 'intelligence:report-exported',
  PERCEPTION_STARTED: 'perception:started',
  PERCEPTION_STOPPED: 'perception:stopped',
  PERCEPTION_PROCESSING_UPDATED: 'perception:processing-updated',
  PERCEPTION_FILTER_CHANGED: 'perception:filter-changed',
  PERCEPTION_PROFILE_CHANGED: 'perception:profile-changed',
  PERCEPTION_IMAGE_LOADED: 'perception:image-loaded',
  PERCEPTION_PROCESSING_FAILED: 'perception:processing-failed',
  PERCEPTION_SETTINGS_RESET: 'perception:settings-reset',
  OVERLAY_INITIALIZED: 'overlay:initialized',
  OVERLAY_STARTED: 'overlay:started',
  OVERLAY_STOPPED: 'overlay:stopped',
  OVERLAY_UPDATED: 'overlay:updated',
  OVERLAY_VISIBILITY_CHANGED: 'overlay:visibility-changed',
  OVERLAY_PRESET_CHANGED: 'overlay:preset-changed',
  OVERLAY_SETTINGS_UPDATED: 'overlay:settings-updated',
  OVERLAY_RENDERING_FAILED: 'overlay:rendering-failed',
  TRACKING_STARTED: 'tracking:started',
  TRACKING_STOPPED: 'tracking:stopped',
  TRACKING_RECORD_CREATED: 'tracking:record-created',
  TRACKING_RECORD_UPDATED: 'tracking:record-updated',
  TRACKING_RECORD_MISSING: 'tracking:record-missing',
  TRACKING_RECORD_REACQUIRED: 'tracking:record-reacquired',
  TRACKING_RECORD_EXPIRED: 'tracking:record-expired',
  TRACKING_HISTORY_SAVED: 'tracking:history-saved',
  TRACKING_HISTORY_CLEARED: 'tracking:history-cleared',
  SELECTION_CHANGED: 'selection:changed',
  SELECTION_CLEARED: 'selection:cleared',
  SELECTION_EXPIRED: 'selection:expired',
  SELECTION_DISAMBIGUATION: 'selection:disambiguation',
  SELECTION_FILTER_CHANGED: 'selection:filter-changed',
  SELECTION_HISTORY_SAVED: 'selection:history-saved',
  SELECTION_HISTORY_CLEARED: 'selection:history-cleared',
  AR_SESSION_STARTED: 'ar:session-started',
  AR_SESSION_PAUSED: 'ar:session-paused',
  AR_SESSION_RESUMED: 'ar:session-resumed',
  AR_SESSION_STOPPED: 'ar:session-stopped',
  AR_MODE_CHANGED: 'ar:mode-changed',
  AR_SETTINGS_UPDATED: 'ar:settings-updated',
  VISION_FEEDBACK_UPDATED: 'vision:feedback-updated',
  VISION_FEEDBACK_SETTINGS_UPDATED: 'vision:feedback-settings-updated',
  VISION_DIAGNOSTICS_COMPLETED: 'diagnostics:completed',
  VISION_SESSION_STARTED: 'vision:session-started',
  VISION_SESSION_PAUSED: 'vision:session-paused',
  VISION_SESSION_RESUMED: 'vision:session-resumed',
  VISION_SESSION_STOPPED: 'vision:session-stopped',
  VISION_SESSION_RESET: 'vision:session-reset',
  VISION_PERFORMANCE_ADAPTED: 'vision:performance-adapted',
  COMM_AGENT_REGISTERED: 'comm:agent-registered',
  COMM_AGENT_REMOVED: 'comm:agent-removed',
  COMM_AGENT_STATUS_CHANGED: 'comm:agent-status-changed',
  COMM_MESSAGE_SENT: 'comm:message-sent',
  COMM_MESSAGE_DELIVERED: 'comm:message-delivered',
  COMM_MESSAGE_ACKNOWLEDGED: 'comm:message-acknowledged',
  COMM_MESSAGE_FAILED: 'comm:message-failed',
  COMM_LOG_CLEARED: 'comm:log-cleared',
  COMM_DIAGNOSTICS_COMPLETED: 'comm:diagnostics-completed',
  COMM_SHUTDOWN: 'comm:shutdown',
  REMOTE_DEVICE_REGISTERED: 'remote:device-registered',
  REMOTE_DEVICE_UPDATED: 'remote:device-updated',
  REMOTE_DEVICE_REMOVED: 'remote:device-removed',
  REMOTE_PAIRING_CREATED: 'remote:pairing-created',
  REMOTE_PAIRING_CONFIRMED: 'remote:pairing-confirmed',
  REMOTE_PAIRING_REVOKED: 'remote:pairing-revoked',
  REMOTE_CONNECTED: 'remote:connected',
  REMOTE_DISCONNECTED: 'remote:disconnected',
  REMOTE_RECONNECTING: 'remote:reconnecting',
  REMOTE_MESSAGE_SENT: 'remote:message-sent',
  REMOTE_MESSAGE_RECEIVED: 'remote:message-received',
  REMOTE_MESSAGE_ACK: 'remote:message-ack',
  REMOTE_MESSAGE_QUEUED: 'remote:message-queued',
  REMOTE_ERROR: 'remote:error',
  REMOTE_DIAGNOSTICS_COMPLETED: 'remote:diagnostics-completed',
  SHARE_PACKAGE_CREATED: 'share:package-created',
  SHARE_PACKAGE_SENT: 'share:package-sent',
  SHARE_PACKAGE_RECEIVED: 'share:package-received',
  SHARE_PACKAGE_IMPORTED: 'share:package-imported',
  SHARE_PACKAGE_DELETED: 'share:package-deleted',
  SHARE_TRANSFER_PROGRESS: 'share:transfer-progress',
  SHARE_TRANSFER_CANCELLED: 'share:transfer-cancelled',
  SHARE_TRANSFER_FAILED: 'share:transfer-failed',
  SHARE_HISTORY_CLEARED: 'share:history-cleared',
  SYNC_STARTED: 'sync:started',
  SYNC_COMPLETED: 'sync:completed',
  SYNC_FAILED: 'sync:failed',
  SYNC_CONFLICT_DETECTED: 'sync:conflict-detected',
  SYNC_CONFLICT_RESOLVED: 'sync:conflict-resolved',
  NOTIFICATION_CREATED: 'notification:created',
  NOTIFICATION_UPDATED: 'notification:updated',
  NOTIFICATION_READ: 'notification:read',
  NOTIFICATION_DISMISSED: 'notification:dismissed',
  NOTIFICATION_DELETED: 'notification:deleted',
  NOTIFICATION_CLEARED: 'notification:cleared',
  NOTIFICATION_PREFS_UPDATED: 'notification:prefs-updated',
  BROWSER_NOTIFICATION_PERMISSION_CHANGED: 'notification:browser-permission-changed',
  MISSION_CREATED: 'mission:created',
  MISSION_UPDATED: 'mission:updated',
  MISSION_STATUS_CHANGED: 'mission:status-changed',
  MISSION_OBJECTIVE_ADDED: 'mission:objective-added',
  MISSION_OBJECTIVE_UPDATED: 'mission:objective-updated',
  MISSION_PROGRESS_CHANGED: 'mission:progress-changed',
  MISSION_COMPLETED: 'mission:completed',
  MISSION_CANCELLED: 'mission:cancelled',
  MISSION_DUPLICATED: 'mission:duplicated',
  MISSION_DELETED: 'mission:deleted',
  MISSION_CATEGORIES_UPDATED: 'mission:categories-updated',
  MISSION_TIMELINE_UPDATED: 'mission:timeline-updated',
  OBJECTIVE_CREATED: 'objective:created',
  OBJECTIVE_UPDATED: 'objective:updated',
  OBJECTIVE_STATUS_CHANGED: 'objective:status-changed',
  OBJECTIVE_PROGRESS_UPDATED: 'objective:progress-updated',
  OBJECTIVE_COMPLETED: 'objective:completed',
  OBJECTIVE_CANCELLED: 'objective:cancelled',
  OBJECTIVE_DELETED: 'objective:deleted',
  OBJECTIVE_BLOCKED: 'objective:blocked',
  OBJECTIVE_OVERDUE: 'objective:overdue',
  OBJECTIVE_UPCOMING_DEADLINE: 'objective:upcoming-deadline',
  OBJECTIVE_SUBOBJECTIVE_UPDATED: 'objective:subobjective-updated',
  OBJECTIVE_CHECKLIST_UPDATED: 'objective:checklist-updated',
  OBJECTIVE_DEPENDENCY_UPDATED: 'objective:dependency-updated',
  OBJECTIVE_TIMELINE_UPDATED: 'objective:timeline-updated',
  TACTICAL_INFO_CREATED: 'tactical-info:created',
  TACTICAL_INFO_UPDATED: 'tactical-info:updated',
  TACTICAL_INFO_VERIFIED: 'tactical-info:verified',
  TACTICAL_INFO_DELETED: 'tactical-info:deleted',
  TACTICAL_PANELS_UPDATED: 'tactical-info:panels-updated',
  RESOURCE_CREATED: 'resource:created',
  RESOURCE_UPDATED: 'resource:updated',
  RESOURCE_DELETED: 'resource:deleted',
  DECISION_CREATED: 'decision:created',
  DECISION_UPDATED: 'decision:updated',
  DECISION_STATUS_CHANGED: 'decision:status-changed',
  DECISION_DELETED: 'decision:deleted',
  RELATIONSHIP_CREATED: 'relationship:created',
  RELATIONSHIP_DELETED: 'relationship:deleted',
  MISSION_REPORT_GENERATED: 'mission-report:generated',
  MISSION_HEALTH_UPDATED: 'awareness:mission-health-updated',
  LOCATION_UPDATED: 'awareness:location-updated',
  LOCATION_SAVED: 'awareness:location-saved',
  LOCATION_DELETED: 'awareness:location-deleted',
  LOCATION_CLEARED: 'awareness:location-cleared',
  LOCATION_ERROR: 'awareness:location-error',
  LOCATION_PERMISSION_CHANGED: 'awareness:location-permission-changed',
  AGENT_PROFILE_REGISTERED: 'awareness:agent-profile-registered',
  AGENT_PROFILE_UPDATED: 'awareness:agent-profile-updated',
  AGENT_PROFILE_REMOVED: 'awareness:agent-profile-removed',
  ASSESSMENT_GENERATED: 'awareness:assessment-generated',
  ASSESSMENT_DELETED: 'awareness:assessment-deleted',
  OVERRIDE_STATE_CHANGED: 'override:state-changed',
  OVERRIDE_ACTIVATED: 'override:activated',
  OVERRIDE_DEACTIVATED: 'override:deactivated',
  OVERRIDE_PROFILE_CHANGED: 'override:profile-changed',
  OVERRIDE_MODULE_CHANGED: 'override:module-changed',
  OVERRIDE_DIAGNOSTICS_COMPLETED: 'override:diagnostics-completed',
  OVERRIDE_EMERGENCY_EXECUTED: 'override:emergency-executed',
  OVERRIDE_RECOVERY_EXECUTED: 'override:recovery-executed',
  OVERRIDE_LOG_UPDATED: 'override:log-updated',
  ATLAS_INITIALIZED: 'atlas:initialized',
  ATLAS_VIEWPORT_CHANGED: 'atlas:viewport-changed',
  ATLAS_LAYER_CHANGED: 'atlas:layer-changed',
  ATLAS_MARKER_CREATED: 'atlas:marker-created',
  ATLAS_MARKER_UPDATED: 'atlas:marker-updated',
  ATLAS_MARKER_DELETED: 'atlas:marker-deleted',
  ATLAS_COLLECTION_CREATED: 'atlas:collection-created',
  ATLAS_COLLECTION_UPDATED: 'atlas:collection-updated',
  ATLAS_COLLECTION_DELETED: 'atlas:collection-deleted',
  ATLAS_SEARCH_COMPLETED: 'atlas:search-completed',
  ATLAS_DATA_IMPORTED: 'atlas:data-imported',
  ATLAS_ERROR: 'atlas:error',
});

export const NOTIFICATION_PRIORITIES = Object.freeze({
  LOW: 'LOW',
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  CRITICAL: 'CRITICAL',
});

export const MISSION_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  ACTIVE: 'Active',
  PAUSED: 'Paused',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});

export const MISSION_PRIORITIES = Object.freeze({
  LOW: 'Low',
  NORMAL: 'Normal',
  HIGH: 'High',
  CRITICAL: 'Critical',
});

export const DEFAULT_MISSION_CATEGORIES = Object.freeze([
  'Personal',
  'Academic',
  'Research',
  'Exploration',
  'Development',
  'Investigation',
  'Simulation',
  'Custom',
]);

export const MISSION_STATUS_TRANSITIONS = Object.freeze({
  Draft: Object.freeze(['Active', 'Paused', 'Cancelled']),
  Active: Object.freeze(['Draft', 'Paused', 'Completed', 'Cancelled']),
  Paused: Object.freeze(['Draft', 'Active', 'Cancelled']),
  Completed: Object.freeze(['Active']),
  Cancelled: Object.freeze(['Draft', 'Active']),
});

export const MISSION_SORT_OPTIONS = Object.freeze({
  RECENTLY_UPDATED: 'updated-desc',
  CREATED_DESC: 'created-desc',
  DUE_DATE_ASC: 'due-asc',
  PRIORITY_DESC: 'priority-desc',
});

export const OBJECTIVE_STATUSES = Object.freeze({
  PENDING: 'Pending',
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  ON_HOLD: 'On Hold',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
  BLOCKED: 'Blocked',
});

export const OBJECTIVE_TRACKING_STATUSES = Object.freeze({
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  ON_HOLD: 'On Hold',
  COMPLETED: 'Completed',
  CANCELLED: 'Cancelled',
});

export const OBJECTIVE_STATUS_TRANSITIONS = Object.freeze({
  'Not Started': Object.freeze(['In Progress', 'On Hold', 'Completed', 'Cancelled']),
  'In Progress': Object.freeze(['Not Started', 'On Hold', 'Completed', 'Cancelled']),
  'On Hold': Object.freeze(['Not Started', 'In Progress', 'Cancelled']),
  Completed: Object.freeze(['In Progress']),
  Cancelled: Object.freeze(['Not Started', 'In Progress']),
});

export const PROGRESS_CALC_MODES = Object.freeze({
  MANUAL: 'manual',
  AUTOMATIC: 'automatic',
  HYBRID: 'hybrid',
});

export const DEFAULT_OBJECTIVE_CATEGORIES = Object.freeze([
  'General',
  'Milestone',
  'Research',
  'Development',
  'Analysis',
  'Planning',
  'Review',
  'Simulation',
]);

export const OBJECTIVE_TIMELINE_CATEGORIES = Object.freeze({
  CREATED: 'Objective Created',
  STATUS_CHANGED: 'Status Changed',
  PROGRESS_UPDATED: 'Progress Updated',
  CHECKLIST_UPDATED: 'Checklist Updated',
  SUBOBJECTIVE_UPDATED: 'Sub-Objective Updated',
  DEADLINE_CHANGED: 'Deadline Changed',
  DEPENDENCY_UPDATED: 'Dependency Updated',
  COMPLETED: 'Objective Completed',
});

export const DEFAULT_TACTICAL_INFO_CATEGORIES = Object.freeze([
  'General Information',
  'Mission Information',
  'Research Data',
  'Environmental Information',
  'Location Information',
  'Resource Information',
  'Agent Information',
  'Objective Information',
  'System Information',
  'Diagnostic Information',
  'Custom',
]);

export const TACTICAL_INFO_STATUSES = Object.freeze({
  NEW: 'New',
  UNREVIEWED: 'Unreviewed',
  REVIEWED: 'Reviewed',
  VERIFIED: 'Verified',
  UNVERIFIED: 'Unverified',
  ARCHIVED: 'Archived',
});

export const TACTICAL_PANEL_TYPES = Object.freeze({
  MISSION_OVERVIEW: 'mission-overview',
  OBJECTIVE_OVERVIEW: 'objective-overview',
  RESOURCE_OVERVIEW: 'resource-overview',
  LOCATION_OVERVIEW: 'location-overview',
  AGENT_OVERVIEW: 'agent-overview',
  INFO_SUMMARY: 'info-summary',
  SYSTEM_DIAGNOSTICS: 'system-diagnostics',
  CUSTOM_PANEL: 'custom-panel',
});

export const DEFAULT_RESOURCE_CATEGORIES = Object.freeze([
  'Time Allocation',
  'Available Budget',
  'Equipment Inventory',
  'Digital Files',
  'Research Materials',
  'Software Tools',
  'Team Availability',
  'Custom',
]);

export const RESOURCE_STATUSES = Object.freeze({
  AVAILABLE: 'Available',
  IN_USE: 'In Use',
  LIMITED: 'Limited',
  UNAVAILABLE: 'Unavailable',
  ARCHIVED: 'Archived',
});

export const DECISION_STATUSES = Object.freeze({
  PENDING: 'Pending',
  UNDER_REVIEW: 'Under Review',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
  DEFERRED: 'Deferred',
});

export const RELATIONSHIP_ENTITY_TYPES = Object.freeze({
  MISSION: 'mission',
  OBJECTIVE: 'objective',
  INFO: 'info',
  RESOURCE: 'resource',
  DECISION: 'decision',
  AGENT: 'agent',
});

export const RELATIONSHIP_TYPES = Object.freeze({
  RELATED_TO: 'Related To',
  DEPENDS_ON: 'Depends On',
  SUPPORTS: 'Supports',
  REFERENCES: 'References',
  ASSOCIATED_WITH: 'Associated With',
});

export const MISSION_HEALTH_STATES = Object.freeze({
  ON_TRACK: 'On Track',
  NEEDS_ATTENTION: 'Needs Attention',
  DELAYED: 'Delayed',
  COMPLETED: 'Completed',
  INSUFFICIENT_DATA: 'Insufficient Data',
});

export const AGENT_PROFILE_TYPES = Object.freeze({
  PRIMARY_USER: 'Primary User',
  REGISTERED_DEVICE: 'Registered Device',
  SOFTWARE_AGENT: 'Software Agent',
  CUSTOM_AGENT: 'Custom Agent',
});

export const AGENT_PROFILE_STATUSES = Object.freeze({
  ONLINE: 'Online',
  OFFLINE: 'Offline',
  AWAY: 'Away',
  INACTIVE: 'Inactive',
  DISABLED: 'Disabled',
  UNKNOWN: 'Unknown',
});

export const LOCATION_PERMISSION_STATES = Object.freeze({
  PROMPT: 'prompt',
  GRANTED: 'granted',
  DENIED: 'denied',
  UNSUPPORTED: 'unsupported',
  UNKNOWN: 'unknown',
});

export const OVERRIDE_STATES = Object.freeze({
  NORMAL: 'Normal Mode',
  READY: 'Override Ready',
  ACTIVE: 'Override Active',
  RESTRICTED: 'Restricted Mode',
  RECOVERY: 'Recovery Mode',
  ERROR: 'Error State',
});

export const OPERATIONAL_PROFILES = Object.freeze({
  NORMAL: 'normal',
  INTELLIGENCE: 'intelligence',
  VISION: 'vision',
  MISSION: 'mission',
  DIAGNOSTIC: 'diagnostic',
  CUSTOM: 'custom',
});

export const OVERRIDE_MODULE_STATES = Object.freeze({
  ENABLED: 'Enabled',
  DISABLED: 'Disabled',
  INITIALIZING: 'Initializing',
  RUNNING: 'Running',
  WARNING: 'Warning',
  ERROR: 'Error',
  UNAVAILABLE: 'Unavailable',
});

export const DIAGNOSTIC_HEALTH_STATES = Object.freeze({
  HEALTHY: 'Healthy',
  WARNING: 'Warning',
  ERROR: 'Error',
  UNAVAILABLE: 'Unavailable',
  NOT_TESTED: 'Not Tested',
});

export const OVERRIDE_EVENT_TYPES = Object.freeze({
  ACTIVATED: 'Override Activated',
  DEACTIVATED: 'Override Deactivated',
  PROFILE_CHANGED: 'Profile Changed',
  MODULE_ENABLED: 'Module Enabled',
  MODULE_DISABLED: 'Module Disabled',
  DIAGNOSTIC_EXECUTED: 'Diagnostic Executed',
  RECOVERY_OPERATION: 'Recovery Operation',
  CONFIG_UPDATED: 'Configuration Updated',
  OPERATION_FAILED: 'Operation Failed',
});

export const MISSION_ACTIVITY_CATEGORIES = Object.freeze({
  MISSION_CREATED: 'Mission Created',
  MISSION_UPDATED: 'Mission Updated',
  OBJECTIVE_UPDATED: 'Objective Updated',
  STATUS_CHANGED: 'Status Changed',
  PROGRESS_CHANGED: 'Progress Changed',
  MISSION_COMPLETED: 'Mission Completed',
  MISSION_CANCELLED: 'Mission Cancelled',
  NOTIFICATION_LINKED: 'Related Notification',
});

export const PACKAGE_TYPES = Object.freeze({
  TEXT: 'text',
  NOTE: 'note',
  REPORT: 'report',
  INTELLIGENCE_RECORD: 'intelligence-record',
  RECOGNITION_RESULT: 'recognition-result',
  VISION_SUMMARY: 'vision-summary',
  MISSION_INFO: 'mission-info',
  LOCATION_INFO: 'location-info',
  SYSTEM_STATUS: 'system-status',
  DIAGNOSTIC_REPORT: 'diagnostic-report',
  USER_FILE: 'user-file',
});

export const PACKAGE_STATUSES = Object.freeze({
  DRAFT: 'Draft',
  READY: 'Ready',
  SENDING: 'Sending',
  SENT: 'Sent',
  RECEIVED: 'Received',
  PENDING_IMPORT: 'Pending Import',
  IMPORTED: 'Imported',
  FAILED: 'Failed',
  CANCELLED: 'Cancelled',
  REJECTED: 'Rejected',
});

export const SHARING_METHODS = Object.freeze({
  DEVICE_TO_DEVICE: 'device-to-device',
  QR_CODE: 'qr-code',
  EXPORT_IMPORT: 'export-import',
  COPY_SHARE: 'copy-share',
  FILE_TRANSFER: 'file-transfer',
});

export const SYNC_STATES = Object.freeze({
  IDLE: 'Idle',
  PREPARING: 'Preparing',
  SYNCING: 'Syncing',
  COMPLETED: 'Completed',
  FAILED: 'Failed',
  CONFLICT_DETECTED: 'Conflict Detected',
});

export const SUPPORTED_SHARE_FILE_FORMATS = Object.freeze([
  'json',
  'txt',
  'csv',
  'pdf',
  'png',
  'jpg',
  'jpeg',
]);

export const DEFAULT_SHARING_PERMISSIONS = Object.freeze({
  allowDeviceSharing: true,
  allowQrSharing: true,
  allowImports: true,
  allowSync: false,
  persistenceMode: 'temporary', // 'temporary' | 'persistent'
  requireSensitiveConfirm: true,
  allowedTypes: Object.freeze([
    'text',
    'note',
    'report',
    'intelligence-record',
    'recognition-result',
    'vision-summary',
    'mission-info',
    'location-info',
    'system-status',
    'diagnostic-report',
    'user-file',
  ]),
});

export const DEFAULT_SHARING_CONFIG = Object.freeze({
  schemaVersion: 1,
  maxFileSizeBytes: 5 * 1024 * 1024, // 5 MB local file limit
  maxRemotePackageBytes: 14000,      // Fits inside 16 KB remote envelope
  qrExpiryMs: 300000,                // 5 min QR token expiry
  historyRetention: 100,
});

export const DEVICE_STATES = Object.freeze({
  DISCONNECTED: 'Disconnected',
  DISCOVERING: 'Discovering',
  PAIRING: 'Pairing',
  CONNECTING: 'Connecting',
  CONNECTED: 'Connected',
  RECONNECTING: 'Reconnecting',
  CONNECTION_FAILED: 'Connection Failed',
});

export const PAIRING_STATUSES = Object.freeze({
  UNPAIRED: 'Unpaired',
  PENDING_CONFIRMATION: 'Pending Confirmation',
  PAIRED: 'Paired',
  REVOKED: 'Revoked',
  EXPIRED: 'Expired',
});

export const REMOTE_TRANSPORT_MODES = Object.freeze({
  WEBRTC_MANUAL: 'webrtc-manual',
  WSS_SIGNALING: 'wss-signaling',
  LOCAL_SESSION: 'local-session',
});

export const DEFAULT_DEVICE_PERMISSIONS = Object.freeze({
  canSendMessages: true,
  canReceiveMessages: true,
  canShareInfo: false,
  canReceiveNotifications: true,
  canRequestSync: false,
});

export const DEFAULT_REMOTE_CONFIG = Object.freeze({
  reconnectIntervalMs: 3000,
  maxReconnectAttempts: 3,
  heartbeatIntervalMs: 15000,
  connectionTimeoutMs: 10000,
  pairingExpiryMs: 180000,
  queueExpiryMs: 300000,
  maxMessageBytes: 16384,
  signalingUrl: '',
  signalingEnabled: false,
});

export const AGENT_STATES = Object.freeze({
  OFFLINE: 'Offline',
  INITIALIZING: 'Initializing',
  ONLINE: 'Online',
  BUSY: 'Busy',
  PAUSED: 'Paused',
  ERROR: 'Error',
});

export const MESSAGE_TYPES = Object.freeze({
  INFORMATION: 'INFORMATION',
  STATUS_UPDATE: 'STATUS_UPDATE',
  SYSTEM_EVENT: 'SYSTEM_EVENT',
  DATA_REQUEST: 'DATA_REQUEST',
  DATA_RESPONSE: 'DATA_RESPONSE',
  COMMAND: 'COMMAND',
  NOTIFICATION: 'NOTIFICATION',
  ERROR_REPORT: 'ERROR_REPORT',
  DIAGNOSTIC_REPORT: 'DIAGNOSTIC_REPORT',
});

export const MESSAGE_PRIORITIES = Object.freeze({
  CRITICAL: 'CRITICAL',
  HIGH: 'HIGH',
  NORMAL: 'NORMAL',
  LOW: 'LOW',
});

export const MESSAGE_STATUSES = Object.freeze({
  PENDING: 'PENDING',
  DELIVERED: 'DELIVERED',
  ACKNOWLEDGED: 'ACKNOWLEDGED',
  FAILED: 'FAILED',
  EXPIRED: 'EXPIRED',
  REJECTED: 'REJECTED',
  TIMED_OUT: 'TIMED_OUT',
});

export const DEFAULT_COMM_CONFIG = Object.freeze({
  maxPayloadBytes: 16384,      // 16 KB safe local limit
  defaultTtlMs: 30000,         // 30s message expiration
  defaultTimeoutMs: 4000,      // 4s ack timeout
  logRetention: 100,           // 20 .. 500 metadata records
  duplicateWindowMs: 60000,    // 60s duplicate ID guard
});

export const DEFAULT_FEEDBACK_SETTINGS = Object.freeze({
  visible: true,
  animationIntensity: 0.7,     // 0.1 .. 1.0
  animationSpeed: 1.0,         // 0.25 .. 2.0
  glowIntensity: 0.6,          // 0.0 .. 1.0
  hudOpacity: 0.92,            // 0.2 .. 1.0
  reducedMotion: false,
  reducedProcessingMode: false,
  adaptivePerformance: true,
  enableScanPulse: true,
  enableRecognitionPulse: true,
  enableTrackingLinks: true,
  enablePanelTransitions: true,
});

export const DEFAULT_AR_SETTINGS = Object.freeze({
  modeId: 'standard',
  showMarkers: true,
  showLabels: true,
  showFloatingPanels: true,
  showGrid: false,
  gridStyle: 'square',     // 'square' | 'perspective' | 'dots'
  gridOpacity: 0.24,       // 0.05 .. 0.80
  gridSize: 44,            // 24 .. 96 px
  showConnectionLines: true,
  showEffects: true,
  showParticles: false,
  showScanAnimation: false,
  effectIntensity: 0.7,    // 0.1 .. 1.0
  animationSpeed: 1.0,     // 0.25 .. 2.0
  glowIntensity: 0.6,      // 0 .. 1.0
  hudOpacity: 0.9,         // 0.2 .. 1.0
  accentColor: '#D4AF37',
  secondaryColor: '#00E5FF',
  reducedMotion: false,
  customAnnotation: '',
});

export const AR_INTERFACE_MODES = Object.freeze({
  standard: Object.freeze({
    id: 'standard',
    label: 'Standard AR',
    settings: Object.freeze({
      ...DEFAULT_AR_SETTINGS,
      modeId: 'standard',
      showMarkers: true,
      showLabels: true,
      showFloatingPanels: true,
      showGrid: false,
      showConnectionLines: true,
      showParticles: false,
      showScanAnimation: false,
      accentColor: '#D4AF37',
      secondaryColor: '#00E5FF',
    }),
  }),
  intelligence: Object.freeze({
    id: 'intelligence',
    label: 'Intelligence AR',
    settings: Object.freeze({
      ...DEFAULT_AR_SETTINGS,
      modeId: 'intelligence',
      showMarkers: true,
      showLabels: true,
      showFloatingPanels: true,
      showGrid: true,
      gridStyle: 'dots',
      gridOpacity: 0.22,
      showConnectionLines: true,
      showParticles: false,
      showScanAnimation: true,
      accentColor: '#00E5FF',
      secondaryColor: '#D4AF37',
    }),
  }),
  arcane: Object.freeze({
    id: 'arcane',
    label: 'Arcane AR',
    settings: Object.freeze({
      ...DEFAULT_AR_SETTINGS,
      modeId: 'arcane',
      showMarkers: true,
      showLabels: true,
      showFloatingPanels: true,
      showGrid: true,
      gridStyle: 'perspective',
      gridOpacity: 0.2,
      showConnectionLines: true,
      showParticles: true,
      showScanAnimation: true,
      glowIntensity: 0.85,
      accentColor: '#8B5CF6',
      secondaryColor: '#D4AF37',
    }),
  }),
  cyber: Object.freeze({
    id: 'cyber',
    label: 'Cyber AR',
    settings: Object.freeze({
      ...DEFAULT_AR_SETTINGS,
      modeId: 'cyber',
      showMarkers: true,
      showLabels: true,
      showFloatingPanels: true,
      showGrid: true,
      gridStyle: 'square',
      gridOpacity: 0.28,
      gridSize: 38,
      showConnectionLines: true,
      showParticles: true,
      showScanAnimation: true,
      glowIntensity: 0.75,
      accentColor: '#00E5FF',
      secondaryColor: '#8B5CF6',
    }),
  }),
  minimal: Object.freeze({
    id: 'minimal',
    label: 'Minimal AR',
    settings: Object.freeze({
      ...DEFAULT_AR_SETTINGS,
      modeId: 'minimal',
      showMarkers: true,
      showLabels: true,
      showFloatingPanels: false,
      showGrid: false,
      showConnectionLines: false,
      showEffects: false,
      showParticles: false,
      showScanAnimation: false,
      glowIntensity: 0,
      hudOpacity: 0.75,
      accentColor: '#D4AF37',
      secondaryColor: '#E6E6F0',
    }),
  }),
  custom: Object.freeze({
    id: 'custom',
    label: 'Custom AR',
    settings: Object.freeze({
      ...DEFAULT_AR_SETTINGS,
      modeId: 'custom',
    }),
  }),
});

export const SELECTION_STATES = Object.freeze({
  UNSELECTED: 'Unselected',
  SELECTED: 'Selected',
  MULTI_SELECTED: 'Multiple Selected',
  MISSING: 'Temporarily Missing',
  EXPIRED: 'Selection Expired',
});

export const SELECTION_CATEGORY_GROUPS = Object.freeze([
  Object.freeze({ id: 'all', label: 'Show All' }),
  Object.freeze({ id: 'person', label: 'Person', classes: ['person'] }),
  Object.freeze({
    id: 'vehicle',
    label: 'Vehicle',
    classes: ['bicycle', 'car', 'motorcycle', 'airplane', 'bus', 'train', 'truck', 'boat'],
  }),
  Object.freeze({
    id: 'animal',
    label: 'Animal',
    classes: ['bird', 'cat', 'dog', 'horse', 'sheep', 'cow', 'elephant', 'bear', 'zebra', 'giraffe'],
  }),
  Object.freeze({
    id: 'electronic',
    label: 'Electronic Device',
    classes: ['tv', 'laptop', 'mouse', 'remote', 'keyboard', 'cell phone', 'microwave', 'oven', 'toaster', 'refrigerator', 'hair drier'],
  }),
  Object.freeze({
    id: 'furniture',
    label: 'Furniture',
    classes: ['chair', 'couch', 'potted plant', 'bed', 'dining table', 'toilet', 'bench', 'sink'],
  }),
  Object.freeze({
    id: 'everyday',
    label: 'Everyday Objects',
    classes: ['backpack', 'umbrella', 'handbag', 'tie', 'suitcase', 'bottle', 'wine glass', 'cup', 'fork', 'knife', 'spoon', 'bowl', 'book', 'clock', 'vase', 'scissors', 'toothbrush'],
  }),
  Object.freeze({ id: 'other', label: 'Other Detected Objects', classes: [] }),
]);

export const TRACKING_STATUSES = Object.freeze({
  NEW: 'New',
  ACTIVE: 'Active',
  MISSING: 'Temporarily Missing',
  REACQUIRED: 'Reacquired',
  EXPIRED: 'Expired',
});

export const DEFAULT_TRACKING_CONFIG = Object.freeze({
  enabled: true,
  maxActiveRecords: 8,         // 1 .. 16
  associationThreshold: 0.25,  // 0.10 .. 0.80 combined IoU/proximity score
  missedFrameTolerance: 4,     // 1 .. 15 frames before expiring
  historyRetention: 50,        // 10 .. 200 records
  showTrails: true,
  trailDurationMs: 3000,       // 1000 .. 8000 ms
  showTrackingLabels: true,
  showTrackingStatus: true,
});

export const FLOATING_PANEL_TYPES = Object.freeze([
  Object.freeze({ id: 'object-info', label: 'Object Information', source: 'VisualRecognitionManager' }),
  Object.freeze({ id: 'recognition-info', label: 'Recognition Information', source: 'ObjectDetectionEngine' }),
  Object.freeze({ id: 'environmental-summary', label: 'Environmental Summary', source: 'EnvironmentalScanner' }),
  Object.freeze({ id: 'system-status', label: 'System Status', source: 'SystemManager' }),
  Object.freeze({ id: 'processing-info', label: 'Processing Information', source: 'VisualPerceptionManager' }),
  Object.freeze({ id: 'intelligence-summary', label: 'Intelligence Summary', source: 'TacticalAnalysisEngine' }),
]);

export const DEFAULT_OVERLAY_SETTINGS = Object.freeze({
  presetId: 'standard',
  visible: true,
  showBoxes: true,
  showLabels: true,
  showObjectId: true,
  showConfidence: true,
  showStatus: false,
  showTimestamp: false,
  showPanels: true,
  showHudOverlay: true,
  showBottomBar: true,
  showCornerIndicators: true,
  showScanIndicator: false,
  showIndicators: true,
  opacity: 0.92,       // 0.2 .. 1.0
  borderThickness: 2,  // 1 .. 5
  textSize: 12,        // 10 .. 18
  color: '#D4AF37',    // Arcane Gold default
  secondaryColor: '#00E5FF',
  labelBgOpacity: 0.86,
  style: 'brackets',   // 'brackets' | 'solid' | 'cyber' | 'minimal'
  density: 'standard', // 'compact' | 'standard' | 'detailed'
  panelPosition: 'bottom-left', // 'top-left' | 'bottom-left' | 'bottom-right'
  panelExpanded: false,
  enabledPanels: Object.freeze(['object-info', 'system-status']),
});

export const OVERLAY_PRESETS = Object.freeze({
  standard: Object.freeze({
    id: 'standard',
    label: 'Standard View',
    settings: Object.freeze({ ...DEFAULT_OVERLAY_SETTINGS, presetId: 'standard' }),
  }),
  minimal: Object.freeze({
    id: 'minimal',
    label: 'Minimal View',
    settings: Object.freeze({
      ...DEFAULT_OVERLAY_SETTINGS,
      presetId: 'minimal',
      showObjectId: false,
      showConfidence: false,
      showPanels: false,
      showBottomBar: false,
      showCornerIndicators: false,
      showScanIndicator: false,
      style: 'minimal',
      borderThickness: 1,
      opacity: 0.75,
      density: 'compact',
      enabledPanels: Object.freeze([]),
    }),
  }),
  intelligence: Object.freeze({
    id: 'intelligence',
    label: 'Intelligence View',
    settings: Object.freeze({
      ...DEFAULT_OVERLAY_SETTINGS,
      presetId: 'intelligence',
      showStatus: true,
      showTimestamp: true,
      showPanels: true,
      panelExpanded: true,
      density: 'detailed',
      color: '#00E5FF',
      secondaryColor: '#D4AF37',
      enabledPanels: Object.freeze(['intelligence-summary', 'system-status', 'recognition-info']),
    }),
  }),
  'object-recognition': Object.freeze({
    id: 'object-recognition',
    label: 'Object Recognition View',
    settings: Object.freeze({
      ...DEFAULT_OVERLAY_SETTINGS,
      presetId: 'object-recognition',
      showBoxes: true,
      showLabels: true,
      showObjectId: true,
      showConfidence: true,
      showStatus: true,
      borderThickness: 3,
      style: 'solid',
      color: '#00E5FF',
      enabledPanels: Object.freeze(['object-info', 'recognition-info']),
    }),
  }),
  environmental: Object.freeze({
    id: 'environmental',
    label: 'Environmental View',
    settings: Object.freeze({
      ...DEFAULT_OVERLAY_SETTINGS,
      presetId: 'environmental',
      showScanIndicator: true,
      showPanels: true,
      panelExpanded: true,
      color: '#8B5CF6',
      secondaryColor: '#00E5FF',
      style: 'brackets',
      density: 'detailed',
      enabledPanels: Object.freeze(['environmental-summary', 'object-info']),
    }),
  }),
  'arcane-hud': Object.freeze({
    id: 'arcane-hud',
    label: 'Arcane HUD',
    settings: Object.freeze({
      ...DEFAULT_OVERLAY_SETTINGS,
      presetId: 'arcane-hud',
      color: '#D4AF37',
      secondaryColor: '#8B5CF6',
      style: 'brackets',
      showCornerIndicators: true,
      showScanIndicator: true,
      showBottomBar: true,
      borderThickness: 2,
      enabledPanels: Object.freeze(['object-info', 'processing-info', 'system-status']),
    }),
  }),
  'cyber-hud': Object.freeze({
    id: 'cyber-hud',
    label: 'Cyber HUD',
    settings: Object.freeze({
      ...DEFAULT_OVERLAY_SETTINGS,
      presetId: 'cyber-hud',
      color: '#00E5FF',
      secondaryColor: '#8B5CF6',
      style: 'cyber',
      showCornerIndicators: true,
      showScanIndicator: true,
      showBottomBar: true,
      showTimestamp: true,
      borderThickness: 2,
      enabledPanels: Object.freeze(['recognition-info', 'processing-info']),
    }),
  }),
  custom: Object.freeze({
    id: 'custom',
    label: 'Custom View',
    settings: Object.freeze({ ...DEFAULT_OVERLAY_SETTINGS, presetId: 'custom' }),
  }),
});

export const PERCEPTION_FILTERS = Object.freeze([
  Object.freeze({ id: 'none', label: 'Original (No Filter)', group: 'Standard' }),
  Object.freeze({ id: 'grayscale', label: 'Grayscale', group: 'Standard' }),
  Object.freeze({ id: 'inverted', label: 'Inverted Colors', group: 'Standard' }),
  Object.freeze({ id: 'high-contrast', label: 'High Contrast', group: 'Standard' }),
  Object.freeze({ id: 'warm-tone', label: 'Warm Tone', group: 'Standard' }),
  Object.freeze({ id: 'cool-tone', label: 'Cool Tone', group: 'Standard' }),
  Object.freeze({ id: 'monochrome', label: 'Monochrome', group: 'Standard' }),
  Object.freeze({ id: 'custom', label: 'Custom Color Adjustment', group: 'Standard' }),
  Object.freeze({ id: 'arcane-vision', label: 'Arcane Vision (Visual Effect)', group: 'ARCANIS' }),
  Object.freeze({ id: 'mystic-purple', label: 'Mystic Purple (Visual Effect)', group: 'ARCANIS' }),
  Object.freeze({ id: 'cyber-cyan', label: 'Cyber Cyan (Visual Effect)', group: 'ARCANIS' }),
  Object.freeze({ id: 'golden-spectrum', label: 'Golden Spectrum (Visual Effect)', group: 'ARCANIS' }),
  Object.freeze({ id: 'spectral-contrast', label: 'Spectral Contrast (Visual Effect)', group: 'ARCANIS' }),
]);

export const DEFAULT_PERCEPTION_SETTINGS = Object.freeze({
  presetId: 'natural',
  brightness: 0,      // -100 .. 100
  contrast: 0,        // -100 .. 100
  saturation: 0,      // -100 .. 100
  gamma: 1.0,         // 0.5 .. 2.2
  exposure: 0,        // -1.5 .. 1.5
  temperature: 0,     // -100 .. 100
  sharpness: 0,       // 0 .. 100
  noiseReduction: false,
  filterId: 'none',
  filterIntensity: 100, // 0 .. 100
  customTint: Object.freeze({ r: 0, g: 0, b: 0 }), // -100 .. 100
  edgeDetectionEnabled: false,
  edgeIntensity: 60,  // 0 .. 100
});

export const PERCEPTION_PRESETS = Object.freeze({
  natural: Object.freeze({
    id: 'natural',
    label: 'Natural View',
    settings: Object.freeze({ ...DEFAULT_PERCEPTION_SETTINGS, presetId: 'natural' }),
  }),
  enhanced: Object.freeze({
    id: 'enhanced',
    label: 'Enhanced View',
    settings: Object.freeze({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'enhanced',
      brightness: 6,
      contrast: 18,
      saturation: 16,
      sharpness: 30,
    }),
  }),
  'high-contrast': Object.freeze({
    id: 'high-contrast',
    label: 'High Contrast',
    settings: Object.freeze({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'high-contrast',
      contrast: 45,
      filterId: 'high-contrast',
      filterIntensity: 85,
      sharpness: 25,
    }),
  }),
  edge: Object.freeze({
    id: 'edge',
    label: 'Edge View',
    settings: Object.freeze({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'edge',
      edgeDetectionEnabled: true,
      edgeIntensity: 75,
      contrast: 15,
    }),
  }),
  grayscale: Object.freeze({
    id: 'grayscale',
    label: 'Grayscale View',
    settings: Object.freeze({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'grayscale',
      filterId: 'grayscale',
      filterIntensity: 100,
      contrast: 12,
    }),
  }),
  cyber: Object.freeze({
    id: 'cyber',
    label: 'Cyber View',
    settings: Object.freeze({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'cyber',
      filterId: 'cyber-cyan',
      filterIntensity: 85,
      contrast: 22,
      sharpness: 30,
      edgeDetectionEnabled: true,
      edgeIntensity: 35,
    }),
  }),
  arcane: Object.freeze({
    id: 'arcane',
    label: 'Arcane View',
    settings: Object.freeze({
      ...DEFAULT_PERCEPTION_SETTINGS,
      presetId: 'arcane',
      filterId: 'arcane-vision',
      filterIntensity: 90,
      contrast: 20,
      gamma: 1.05,
      sharpness: 20,
    }),
  }),
  custom: Object.freeze({
    id: 'custom',
    label: 'Custom Profile',
    settings: Object.freeze({ ...DEFAULT_PERCEPTION_SETTINGS, presetId: 'custom' }),
  }),
});

export const PERCEPTION_PERFORMANCE_PROFILES = Object.freeze({
  performance: Object.freeze({
    id: 'performance',
    label: 'Performance Mode',
    maxDimension: 360,
    intervalMs: 110,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: 'Balanced Mode',
    maxDimension: 540,
    intervalMs: 66,
  }),
  quality: Object.freeze({
    id: 'quality',
    label: 'Quality Mode',
    maxDimension: 720,
    intervalMs: 40,
  }),
});

export const PRIORITY_LEVELS = Object.freeze({
  CRITICAL: 'Critical System Information',
  HIGH: 'High Priority',
  NORMAL: 'Normal Priority',
  LOW: 'Low Priority',
  INFORMATIONAL: 'Informational',
});

export const DEFAULT_TACTICAL_CONFIG = Object.freeze({
  enabledSources: Object.freeze({
    dataAnalysis: true,
    visualRecognition: true,
    realtimeEngine: true,
    environmentalAwareness: true,
    anomalySystem: true,
    notificationCenter: true,
    systemStatus: true,
  }),
  correlationWindowMs: 15_000,
  priorityRules: Object.freeze({
    elevateErrors: true,
    elevateRepeatedAnomalies: true,
    penalizeStaleMinutes: 15,
    flagMissingSources: true,
    userImportanceBoost: 'none', // 'none' | 'vision' | 'analysis' | 'environment'
  }),
  decisionRules: Object.freeze({
    warnOnLowConfidence: true,
    warnOnMissingSources: true,
    warnOnConflicts: true,
    suggestReviewOnFailures: true,
  }),
  reportPreferences: Object.freeze({
    includeSimulated: true,
    includeTimelineSample: true,
    maxStoredReports: 25,
  }),
});

export const ENVIRONMENT_STATUSES = Object.freeze({
  SCANNER_OFFLINE: 'Scanner Offline',
  SCANNER_INITIALIZING: 'Scanner Initializing',
  OBSERVATION_ACTIVE: 'Observation Active',
  ANALYSIS_PROCESSING: 'Analysis Processing',
  ANALYSIS_COMPLETED: 'Analysis Completed',
  INPUT_UNAVAILABLE: 'Input Unavailable',
  MODEL_UNAVAILABLE: 'Model Unavailable',
  ANOMALY_DETECTED: 'Anomaly Detected',
  SIMULATION_ACTIVE: 'Simulation Active',
});

export const DEFAULT_ANOMALY_RULES = Object.freeze({
  cameraUnavailable: true,
  modelFailure: true,
  unexpectedSystemState: true,
  suddenCountDelta: true,
  suddenCountThreshold: 3,
  repeatedFailures: true,
  repeatedFailureThreshold: 2,
  highProcessingLatency: true,
  latencyThresholdMs: 1500,
});

export const SIMULATED_ANOMALY_SCENARIOS = Object.freeze([
  Object.freeze({
    id: 'sim-camera-loss',
    label: 'Simulated Camera Feed Loss',
    severity: 'warning',
    ruleId: 'cameraUnavailable',
    explanation: 'Simulated scenario: tests alert workflow when local camera stream unexpectedly drops.',
  }),
  Object.freeze({
    id: 'sim-model-fault',
    label: 'Simulated Vision Model Fault',
    severity: 'error',
    ruleId: 'modelFailure',
    explanation: 'Simulated scenario: tests fallback notice when on-device MediaPipe inference reports an error.',
  }),
  Object.freeze({
    id: 'sim-count-delta',
    label: 'Simulated Sudden Object Count Delta',
    severity: 'warning',
    ruleId: 'suddenCountDelta',
    explanation: 'Simulated scenario: tests rule-based count delta alert (+4 objects between consecutive observations).',
  }),
  Object.freeze({
    id: 'sim-latency-spike',
    label: 'Simulated Processing Latency Spike',
    severity: 'warning',
    ruleId: 'highProcessingLatency',
    explanation: 'Simulated scenario: tests performance anomaly notification when local inference exceeds latency threshold.',
  }),
]);

export const NOTIFICATION_CATEGORIES = Object.freeze({
  SYSTEM: 'System',
  AGENT: 'Agent',
  REMOTE: 'Remote Communication',
  SHARING: 'Information Sharing',
  VISION: 'Vision & Perception',
  MISSION: 'Mission',
  // Legacy Phase 02 sub-categories preserved for backward compatibility
  INTELLIGENCE: 'Intelligence',
  RECOGNITION: 'Recognition',
  ANALYSIS: 'Analysis',
  PERFORMANCE: 'Performance',
  STORAGE: 'Storage',
  WARNING: 'Warning',
  ERROR: 'Error',
});

export const NOTIFICATION_SEVERITIES = Object.freeze({
  INFO: 'info',
  SUCCESS: 'success',
  WARNING: 'warning',
  ERROR: 'error',
});

export const WIDGET_CATALOG = Object.freeze([
  Object.freeze({
    id: 'system-status',
    title: 'System Status',
    category: 'System',
    source: 'SystemManager & NetworkStatusManager',
    type: 'status',
    description: 'Core readiness, connectivity, active modules, and PWA cache status.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'camera-status',
    title: 'Camera Status',
    category: 'Vision',
    source: 'CameraManager',
    type: 'status',
    description: 'Active camera lens, actual resolution, aspect ratio, and track status.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'visual-recognition',
    title: 'Visual Recognition',
    category: 'Recognition',
    source: 'VisualRecognitionManager',
    type: 'recognition',
    description: 'Live or uploaded object detection results, model readiness, and categories.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'data-analysis',
    title: 'Data Analysis',
    category: 'Analysis',
    source: 'DataAnalysisEngine',
    type: 'number',
    description: 'Recent local analysis task counts, completion status, and latest summary.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'processing-performance',
    title: 'Processing Performance',
    category: 'Performance',
    source: 'ProcessingPipeline & VisualRecognitionManager',
    type: 'chart',
    description: 'Measured local processing latencies, inference profile, and fallback counts.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'recent-notifications',
    title: 'Recent Notifications',
    category: 'Notifications',
    source: 'NotificationCenter',
    type: 'list',
    description: 'Latest categorized system, recognition, analysis, and storage notifications.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'module-activity',
    title: 'Module Activity',
    category: 'System',
    source: 'RealTimeDataEngine',
    type: 'table',
    description: 'Live readiness and last event timestamp across active ARCANIS modules.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
  Object.freeze({
    id: 'information-summary',
    title: 'Information Summary',
    category: 'Intelligence',
    source: 'RealTimeDataEngine',
    type: 'text',
    description: 'Aggregated real-time operational summary derived solely from active modules.',
    defaultEnabled: true,
    defaultVisible: true,
  }),
]);

export const DEFAULT_HUD_PREFS = Object.freeze({
  visible: true,
  density: 'standard', // 'compact' | 'standard' | 'detailed'
  pauseNonEssentialUpdates: false,
  updateIntervalMs: 250,
  elements: Object.freeze({
    systemStatus: true,
    cameraStatus: true,
    recognitionOverlay: true,
    processingStatus: true,
    notificationsIndicator: true,
  }),
});

export const DEFAULT_NOTIFICATION_PREFS = Object.freeze({
  enabled: true,
  maxStored: 100,
  minPriority: 'LOW',           // 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL'
  dndEnabled: false,
  soundEnabled: false,
  animationsEnabled: true,
  reducedMotion: false,
  toastVisible: true,
  toastDurationMs: 3600,        // 1500 .. 10000
  toastPosition: 'bottom-right', // 'top-right' | 'top-center' | 'bottom-right' | 'bottom-center'
  browserNotificationsEnabled: false,
  defaultExpiryHours: 72,       // 0 = never expire, otherwise hours
  dedupeWindowMs: 4000,         // Duplicate suppression window
  enabledCategories: Object.freeze({
    System: true,
    Agent: true,
    'Remote Communication': true,
    'Information Sharing': true,
    'Vision & Perception': true,
    Mission: true,
    Intelligence: true,
    Recognition: true,
    Analysis: true,
    Performance: true,
    Storage: true,
    Warning: true,
    Error: true,
  }),
});

export const DEFAULT_TIMELINE_PREFS = Object.freeze({
  enabled: true,
  maxEntries: 100,
});

export const AI_POLICY = Object.freeze({
  FREE_ONLY: true,
  PAID_API_ALLOWED: false,
  AUTO_BILLING_ALLOWED: false,
  FRONTEND_SECRETS_ALLOWED: false,
  LOCAL_FALLBACK_REQUIRED: true,
});

export const PROVIDER_STATUSES = Object.freeze({
  AVAILABLE: 'AVAILABLE',
  CONNECTED: 'CONNECTED',
  INITIALIZING: 'INITIALIZING',
  UNAVAILABLE: 'UNAVAILABLE',
  ERROR: 'ERROR',
  DISABLED: 'DISABLED',
  NOT_CONFIGURED: 'NOT_CONFIGURED',
});

export const PIPELINE_STATUSES = Object.freeze({
  QUEUED: 'QUEUED',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  CANCELLED: 'CANCELLED',
  UNSUPPORTED: 'UNSUPPORTED',
});

export const CAPABILITY_STATES = Object.freeze({
  SUPPORTED: 'SUPPORTED',
  UNSUPPORTED: 'UNSUPPORTED',
  LIMITED: 'LIMITED',
  UNKNOWN: 'UNKNOWN',
});

export const ANALYSIS_TYPES = Object.freeze({
  STATISTICAL: 'statistical-analysis',
  TRANSFORMATION: 'data-transformation',
  PATTERN: 'pattern-analysis',
  EXTRACTION: 'information-extraction',
});

export const PROCESSING_METHODS = Object.freeze({
  RULE_BASED: 'Rule-Based Local',
  LOCAL_AI: 'Local AI',
  EXTERNAL_AI: 'External AI',
  SIMULATED: 'Simulated',
});

export const RECOGNITION_STATUSES = Object.freeze({
  IDLE: 'IDLE',
  LOADING_MODEL: 'LOADING MODEL',
  MODEL_READY: 'MODEL READY',
  RUNNING: 'RUNNING',
  PAUSED: 'PAUSED',
  STOPPED: 'STOPPED',
  ERROR: 'ERROR',
});

export const RECOGNITION_MODEL_INFO = Object.freeze({
  id: 'mediapipe-efficientdet-lite0',
  name: 'EfficientDet-Lite0 (float16)',
  version: '1.0',
  library: 'MediaPipe Tasks Vision v0.10.14',
  license: 'Apache 2.0 (Free Open-Source)',
  categorySet: 'COCO (80 common object categories)',
  esmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/vision_bundle.mjs',
  wasmUrl: 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm',
  modelUrl: 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/float16/1/efficientdet_lite0.tflite',
});

export const RECOGNITION_PROFILES = Object.freeze({
  performance: Object.freeze({
    id: 'performance',
    label: 'Performance Mode',
    intervalMs: 700,
    maxResults: 4,
    scoreThreshold: 0.45,
  }),
  balanced: Object.freeze({
    id: 'balanced',
    label: 'Balanced Mode',
    intervalMs: 350,
    maxResults: 6,
    scoreThreshold: 0.35,
  }),
  quality: Object.freeze({
    id: 'quality',
    label: 'Quality Mode',
    intervalMs: 180,
    maxResults: 10,
    scoreThreshold: 0.28,
  }),
});

export const PWA_STATUSES = Object.freeze({
  APP_INSTALLED: 'INSTALLED',
  APP_BROWSER: 'RUNNING IN BROWSER',
  APP_INSTALL_AVAILABLE: 'INSTALL AVAILABLE',
  APP_UPDATE_AVAILABLE: 'UPDATE AVAILABLE',

  NET_ONLINE: 'ONLINE',
  NET_OFFLINE: 'OFFLINE',
  NET_UNKNOWN: 'CONNECTION UNKNOWN',

  CACHE_READY: 'CACHE READY',
  CACHE_INITIALIZING: 'CACHE INITIALIZING',
  CACHE_ERROR: 'CACHE ERROR',

  SW_PWA_READY: 'PWA READY',
  SW_ACTIVE: 'SERVICE WORKER ACTIVE',
  SW_UNAVAILABLE: 'SERVICE WORKER UNAVAILABLE',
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
  OVERRIDE: 'override',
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
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: true,
    stage: 'Phase 01 — Milestone 04 (Core Intelligence Infrastructure)',
    description: 'Provider-independent Free AI manager, Local Processing Engine, Processing Pipeline with controlled fallback, and live Browser Capability Diagnostics.',
    plannedFeatures: [
      'AI Provider Manager & Strict Free AI Policy (Implemented)',
      'Local Processing Engine & Pipeline with Controlled Fallback (Implemented)',
      'Real-Time Browser Capability Detection & Diagnostics (Implemented)',
      'Stage 02 Visual Recognition & Tactical Analysis (Upcoming)',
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
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: true,
    stage: 'Phase 04 COMPLETE — Communication & Notifications',
    description: 'Complete Phase 04 Communication Hub: Local Agent Bus, Remote Device Pairing, Information Sharing & Sync, Mission Update Manager, and System Notification Center.',
    plannedFeatures: [
      'Internal Agent Registry & Direct/Broadcast Messaging (M01 — Implemented)',
      'Remote Device Pairing (HTTPS QR / Code / Manual) & Transport Engine (M02 — Implemented)',
      'Information Packages, File Sharing & Data Sync with Conflict Safety (M03 — Implemented)',
      'Mission Update Manager, Activity Timeline & System Notification Center (M04 — Implemented)',
    ],
  }),
  Object.freeze({
    id: APP_MODES.MISSIONS,
    label: 'Missions',
    shortLabel: 'Missions',
    icon: '⌖',
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: false,
    stage: 'Phase 05 COMPLETE — Mission Assistance (Milestones 01–04)',
    description: 'Complete Phase 05 personal productivity & simulation suite: Mission Manager, Objective Tracking, Tactical Info & Decisions, Mission Awareness, Explicit Location, Non-Biometric Agents & Situation Assessment.',
    plannedFeatures: [
      'Mission Information Engine, Categories, Priorities & Status Guard (M01 — Implemented)',
      'Objective Tracking, Sub-Objectives, Checklists, Dependencies & Deadlines (M02 — Implemented)',
      'Tactical Info, Resources, Decision Support, Relationships & Reports (M03 — Implemented)',
      'Mission Awareness, Location, Non-Biometric Agents & Situation Assessment (M04 — Implemented)',
    ],
  }),
  Object.freeze({
    id: APP_MODES.OVERRIDE,
    label: 'Override',
    shortLabel: 'Override',
    icon: '⏣',
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: false,
    stage: 'Phase 06 — Milestone 01 (Override Mode)',
    description: 'Advanced application-level system control: operational profiles, module control center, safe emergency resource stop, 13-point diagnostics, recovery, and event logs.',
    plannedFeatures: [
      'Override Control Engine & 6 Operational Profiles (M01 — Implemented)',
      'Module Control Center with Dependency Guards (M01 — Implemented)',
      'Safe Emergency Controls, 13-Point Diagnostics & Recovery Manager (M01 — Implemented)',
    ],
  }),
  Object.freeze({
    id: APP_MODES.ATLAS,
    label: 'Atlas',
    shortLabel: 'Atlas',
    icon: '⊕',
    status: SERVICE_STATUS.READY,
    available: true,
    mobilePrimary: false,
    stage: 'Phase 06 — Milestone 02 (ARCANIS Atlas)',
    description: 'Experimental geographical intelligence system: interactive multi-layer map, saved locations, custom markers, collections, mission mapping, debounced search, and offline coordinate grid fallback.',
    plannedFeatures: [
      'Interactive Pan/Zoom Map (OSM Standard, OpenTopoMap Terrain, Esri Imagery & Offline Grid) (M02 — Implemented)',
      'Saved Locations, Custom Markers & Collections with IndexedDB v18 Persistence (M02 — Implemented)',
      'Mission Location Integration, Geographical Search & Explicit Location History (M02 — Implemented)',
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
    status: SERVICE_STATUS.READY,
    description: 'Free AI Provider Manager, Local Processing Engine, Processing Pipeline, and Capability Diagnostics active.',
    actionLabel: 'Open Intelligence',
  }),
  Object.freeze({
    id: APP_MODES.VISION,
    title: 'Vision',
    icon: '◎',
    accent: 'gold',
    status: SERVICE_STATUS.READY,
    description: 'Unified Vision & Perception Hub: Camera, Enhanced Perception, Digital Overlays, Tracking, Target Selection, AR Interface & Diagnostics.',
    actionLabel: 'Open Vision Hub',
  }),
  Object.freeze({
    id: APP_MODES.COMMUNICATION,
    title: 'Communication',
    icon: '◇',
    accent: 'purple',
    status: SERVICE_STATUS.READY,
    description: 'Phase 04 Communication Hub: Agent Bus, Remote Device Pairing, Information Sharing & Sync, Mission Updates, and System Notifications.',
    actionLabel: 'Open Comms Hub',
  }),
  Object.freeze({
    id: APP_MODES.MISSIONS,
    title: 'Mission Assistance',
    icon: '⌖',
    accent: 'gold',
    status: SERVICE_STATUS.READY,
    description: 'Phase 05 Mission Assistance COMPLETE: Missions, Objectives, Tactical Info, Resources, Decisions, Location, Agents & Situation Assessment.',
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
  LAST_PAGE: 'last_page_v1',
  CALIBRATION: 'gaze_calibration_v1',
  DASHBOARD_LAYOUT: 'intel_dashboard_layout_v1',
  HUD_PREFS: 'dynamic_hud_prefs_v1',
  PANEL_PREFS: 'info_panel_prefs_v1',
  NOTIFICATION_PREFS: 'notification_prefs_v1',
  TIMELINE_PREFS: 'timeline_prefs_v1',
  ANOMALY_RULES: 'environment_anomaly_rules_v1',
  TACTICAL_CONFIG: 'tactical_config_v1',
  PERCEPTION_SETTINGS: 'perception_settings_v1',
  PERCEPTION_CUSTOM_PRESET: 'perception_custom_preset_v1',
  OVERLAY_SETTINGS: 'digital_overlay_settings_v1',
  OVERLAY_CUSTOM_PRESET: 'digital_overlay_custom_preset_v1',
  TRACKING_CONFIG: 'visual_tracking_config_v1',
  AR_SETTINGS: 'ar_interface_settings_v1',
  AR_CUSTOM_MODE: 'ar_custom_mode_v1',
  VISION_FEEDBACK_SETTINGS: 'vision_feedback_settings_v1',
  COMM_CONFIG: 'comm_config_v1',
  REMOTE_CONFIG: 'remote_comm_config_v1',
  DEVICE_IDENTITY: 'arcanis_device_identity_v1',
  SHARING_CONFIG: 'info_sharing_config_v1',
  MISSION_CUSTOM_CATEGORIES: 'mission_custom_categories_v1',
  MISSION_VIEW_PREFS: 'mission_view_prefs_v1',
  OBJECTIVE_VIEW_PREFS: 'objective_view_prefs_v1',
  TACTICAL_INFO_CUSTOM_CATEGORIES: 'tactical_info_custom_categories_v1',
  TACTICAL_PANELS_CONFIG: 'tactical_panels_config_v1',
  LOCATION_PREFS: 'location_prefs_v1',
  OVERRIDE_CONFIG: 'override_config_v1',
  OVERRIDE_CUSTOM_PROFILES: 'override_custom_profiles_v1',
  ATLAS_PREFS: 'atlas_prefs_v1',
  INDEXED_DB_NAME: 'arcanis_local_db',
  INDEXED_DB_VERSION: 18,
  BACKUP_FORMAT: 'ARCANIS_BACKUP',
  BACKUP_SCHEMA_VERSION: 1,
  SETTINGS_SCHEMA_VERSION: 1,
});

export const STORAGE_STORES = Object.freeze({
  APP_ACTIVITY: 'app_activity',
  VISION_SESSIONS: 'vision_sessions',
  INTELLIGENCE_HISTORY: 'intelligence_history',
  RECOGNITION_HISTORY: 'recognition_history',
  INFORMATION_TIMELINE: 'information_timeline',
  ENVIRONMENT_OBSERVATIONS: 'environment_observations',
  INTELLIGENCE_REPORTS: 'intelligence_reports',
  TRACKING_HISTORY: 'tracking_history',
  SELECTION_HISTORY: 'selection_history',
  COMMUNICATION_LOGS: 'communication_logs',
  REMOTE_DEVICES: 'remote_devices',
  REMOTE_QUEUE: 'remote_queue',
  SHARED_PACKAGES: 'shared_packages',
  SHARING_HISTORY: 'sharing_history',
  NOTIFICATIONS: 'notifications',
  MISSION_RECORDS: 'mission_records',
  MISSION_TIMELINE: 'mission_timeline',
  OBJECTIVES: 'objectives',
  OBJECTIVE_TIMELINE: 'objective_timeline',
  TACTICAL_INFO: 'tactical_info',
  MISSION_RESOURCES: 'mission_resources',
  MISSION_DECISIONS: 'mission_decisions',
  INFO_RELATIONSHIPS: 'info_relationships',
  LOCATION_RECORDS: 'location_records',
  SITUATION_ASSESSMENTS: 'situation_assessments',
  MISSION_STATUS_HISTORY: 'mission_status_history',
  OVERRIDE_LOGS: 'override_logs',
  ATLAS_MARKERS: 'atlas_markers',
  ATLAS_COLLECTIONS: 'atlas_collections',
  USER_PROFILES: 'user_profiles',
  APP_METADATA: 'app_metadata',
});

export const DEFAULT_SETTINGS = Object.freeze({
  schemaVersion: 1,
  general: Object.freeze({
    language: 'en',
    defaultPage: 'dashboard',
    startupBehavior: 'default-page',
    density: 'comfortable',
  }),
  appearance: Object.freeze({
    darkTheme: 'arcane-dark',
    goldIntensity: 'standard',
    purpleAccent: true,
    cyanAccent: true,
    hudAnimations: true,
    reducedMotion: false,
  }),
  camera: Object.freeze({
    preferredFacing: 'user',
    preferredResolution: 'high',
    mirrorFrontPreview: true,
    showCameraHud: true,
  }),
  intelligence: Object.freeze({
    processingMode: 'local-only',
    preferredProviderId: 'local-engine',
    localProcessingEnabled: true,
    externalConsent: false,
  }),
  privacy: Object.freeze({
    recordActivityHistory: true,
    retentionLimit: 50,
    diagnosticLogging: true,
  }),
  performanceProfileId: 'balanced',
});
