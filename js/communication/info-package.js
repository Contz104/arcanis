/**
 * ARCANIS — The Arcane Vision Engine
 * Standardized Information Package & File Validation System (Phase 04 — Milestone 03)
 *
 * Defines the versioned ARCANIS Information Package schema, strict validation,
 * safe file-format/size guards, and honest extraction of genuine in-app records.
 *
 * SECURITY & HONESTY:
 * - Never fabricates missing app records (e.g. Mission Assistance or empty Vision results).
 * - Rejects forbidden secret keys, prototype-pollution keys, executable file types,
 *   and script injection payloads.
 * - Never includes raw camera footage, biometric data, or permanent credentials.
 */

import {
  DEFAULT_SHARING_CONFIG,
  PACKAGE_STATUSES,
  PACKAGE_TYPES,
  SUPPORTED_SHARE_FILE_FORMATS,
} from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'InformationPackageSystem',
  milestone: 'Phase 04 — Milestone 03',
  implemented: true,
});

export const PACKAGE_FORMAT = 'ARCANIS_INFO_PACKAGE';
export const PACKAGE_SCHEMA_VERSION = 1;

const VALID_TYPES = new Set(Object.values(PACKAGE_TYPES));
const VALID_EXTS = new Set(SUPPORTED_SHARE_FILE_FORMATS);
const FORBIDDEN_KEYS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'apiKey',
  'api_key',
  'secret',
  'secretKey',
  'password',
  'privateKey',
  'accessToken',
]);
const UNSAFE_SCRIPT_RE = /<\s*script\b|javascript\s*:/i;

function sanitizeText(val, maxLen = 120) {
  return String(val ?? '').replace(/[<>]/g, '').trim().slice(0, maxLen);
}

function utf8ByteLength(str) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).length;
  }
  return str.length * 2;
}

/**
 * Deterministic lightweight FNV-1a 32-bit hex checksum for integrity & sync conflict detection.
 * @param {unknown} value
 */
export function computePackageChecksum(value) {
  const str = typeof value === 'string' ? value : JSON.stringify(value ?? null);
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function inspectContentTree(node, seen = new Set(), depth = 0) {
  if (depth > 10) return { valid: false, error: 'Package content nesting depth exceeds maximum limit (10).' };
  if (node === null || node === undefined) return { valid: true };
  const t = typeof node;
  if (t === 'string') {
    if (UNSAFE_SCRIPT_RE.test(node)) {
      return { valid: false, error: 'Rejected unsafe executable script pattern inside package content.' };
    }
    return { valid: true };
  }
  if (t === 'number') {
    if (!Number.isFinite(node)) return { valid: false, error: 'Package content contains NaN/Infinity.' };
    return { valid: true };
  }
  if (t === 'boolean') return { valid: true };
  if (t === 'function' || t === 'symbol' || t === 'bigint') {
    return { valid: false, error: `Disallowed value type "${t}" in package.` };
  }
  if (seen.has(node)) return { valid: false, error: 'Circular reference detected in package content.' };
  seen.add(node);

  if (Array.isArray(node)) {
    for (const item of node) {
      const c = inspectContentTree(item, seen, depth + 1);
      if (!c.valid) return c;
    }
    return { valid: true };
  }

  for (const key of Object.keys(node)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return { valid: false, error: `Security violation: forbidden field "${key}" in package.` };
    }
    const c = inspectContentTree(node[key], seen, depth + 1);
    if (!c.valid) return c;
  }
  return { valid: true };
}

/**
 * Create a standardized, checksummed ARCANIS Information Package.
 * @param {{
 *   packageId?: string,
 *   packageName: string,
 *   packageType: string,
 *   senderId: string,
 *   content: unknown,
 *   contentMetadata?: object,
 *   sharingPermissions?: object,
 *   isSensitive?: boolean,
 *   status?: string,
 * }} spec
 */
export function createInformationPackage(spec) {
  if (!spec || typeof spec !== 'object') {
    throw new Error('Package creation requires a specification object.');
  }
  const type = String(spec.packageType || '').trim().toLowerCase();
  if (!VALID_TYPES.has(type)) {
    throw new Error(`Unsupported package type "${spec.packageType}".`);
  }
  const name = sanitizeText(spec.packageName, 80);
  if (!name) {
    throw new Error('Package name is required.');
  }

  const contentCheck = inspectContentTree(spec.content);
  if (!contentCheck.valid) {
    throw new Error(contentCheck.error);
  }

  const nowIso = new Date().toISOString();
  const id = spec.packageId
    ? sanitizeText(spec.packageId, 64)
    : `PKG-${Date.now()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const safeContent = JSON.parse(JSON.stringify(spec.content ?? null));
  const serialized = JSON.stringify(safeContent);
  const dataSize = utf8ByteLength(serialized);
  const checksum = computePackageChecksum(serialized);

  const perms = spec.sharingPermissions && typeof spec.sharingPermissions === 'object'
    ? spec.sharingPermissions
    : {};

  return {
    id,
    format: PACKAGE_FORMAT,
    schemaVersion: PACKAGE_SCHEMA_VERSION,
    packageId: id,
    packageName: name,
    packageType: type,
    senderId: sanitizeText(spec.senderId || 'local-device', 48),
    createdAt: spec.createdAt || nowIso,
    updatedAt: nowIso,
    dataSize,
    checksum,
    isSensitive: Boolean(spec.isSensitive),
    contentMetadata: {
      source: sanitizeText(spec.contentMetadata?.source || 'ARCANIS', 48),
      summary: sanitizeText(spec.contentMetadata?.summary || name, 160),
      mimeType: sanitizeText(spec.contentMetadata?.mimeType || 'application/json', 64),
      fileName: spec.contentMetadata?.fileName ? sanitizeText(spec.contentMetadata.fileName, 96) : null,
      fileExt: spec.contentMetadata?.fileExt ? sanitizeText(spec.contentMetadata.fileExt, 12).toLowerCase() : null,
    },
    sharingPermissions: {
      mode: perms.mode === 'persistent' ? 'persistent' : 'temporary',
      allowForwarding: Boolean(perms.allowForwarding),
      requireImportConfirm: perms.requireImportConfirm !== false,
    },
    status: spec.status || PACKAGE_STATUSES.READY,
    content: safeContent,
  };
}

/**
 * Strictly validate an imported or received Information Package.
 * @param {unknown} raw
 * @param {{ maxBytes?: number }} [options]
 */
export function validateInformationPackage(raw, { maxBytes = DEFAULT_SHARING_CONFIG.maxFileSizeBytes } = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { valid: false, error: 'Invalid package: expected a JSON object.' };
  }
  if (raw.format !== PACKAGE_FORMAT) {
    return { valid: false, error: `Invalid package format (expected ${PACKAGE_FORMAT}).` };
  }
  if (Number(raw.schemaVersion) !== PACKAGE_SCHEMA_VERSION) {
    return {
      valid: false,
      error: `Unsupported package schema version "${raw.schemaVersion}" (supported: v${PACKAGE_SCHEMA_VERSION}).`,
    };
  }
  const type = String(raw.packageType || '').trim().toLowerCase();
  if (!VALID_TYPES.has(type)) {
    return { valid: false, error: `Unsupported package type "${raw.packageType}".` };
  }
  if (!raw.packageId || !raw.packageName || !raw.senderId || !raw.createdAt) {
    return { valid: false, error: 'Missing required package metadata fields (packageId, packageName, senderId, createdAt).' };
  }

  const treeCheck = inspectContentTree(raw);
  if (!treeCheck.valid) {
    return treeCheck;
  }

  let serialized;
  try {
    serialized = JSON.stringify(raw.content ?? null);
  } catch {
    return { valid: false, error: 'Package content cannot be serialized cleanly.' };
  }

  const byteSize = utf8ByteLength(serialized);
  if (byteSize > maxBytes) {
    return { valid: false, error: `Package size (${byteSize} bytes) exceeds allowed limit (${maxBytes} bytes).` };
  }

  const computed = computePackageChecksum(serialized);
  if (raw.checksum && raw.checksum !== computed) {
    return { valid: false, error: 'Package integrity check failed (checksum mismatch).' };
  }

  return {
    valid: true,
    byteSize,
    checksum: computed,
    package: createInformationPackage({
      packageId: raw.packageId,
      packageName: raw.packageName,
      packageType: type,
      senderId: raw.senderId,
      createdAt: raw.createdAt,
      content: raw.content,
      contentMetadata: raw.contentMetadata,
      sharingPermissions: raw.sharingPermissions,
      isSensitive: raw.isSensitive,
      status: PACKAGE_STATUSES.PENDING_IMPORT,
    }),
  };
}

/**
 * Validate a user-selected file for basic File Sharing (JSON, TXT, CSV, PDF, PNG, JPG).
 * Rejects executables, scripts, HTML, and oversized files.
 * @param {{ name: string, size: number, type?: string }} fileMeta
 * @param {number} [maxBytes]
 */
export function validateShareFile(fileMeta, maxBytes = DEFAULT_SHARING_CONFIG.maxFileSizeBytes) {
  if (!fileMeta || typeof fileMeta !== 'object' || !fileMeta.name) {
    return { valid: false, error: 'No file selected.' };
  }
  const name = sanitizeText(fileMeta.name, 96);
  const dotIdx = name.lastIndexOf('.');
  const ext = dotIdx > 0 ? name.slice(dotIdx + 1).toLowerCase() : '';
  if (!VALID_EXTS.has(ext)) {
    return {
      valid: false,
      error: `Unsupported file format ".${ext || 'unknown'}". Allowed: ${SUPPORTED_SHARE_FILE_FORMATS.join(', ').toUpperCase()}.`,
    };
  }
  const size = Number(fileMeta.size);
  if (!Number.isFinite(size) || size < 0) {
    return { valid: false, error: 'Invalid file size.' };
  }
  if (size > maxBytes) {
    const mb = (maxBytes / (1024 * 1024)).toFixed(1);
    return { valid: false, error: `File "${name}" exceeds the ${mb} MB sharing limit.` };
  }
  return { valid: true, name, ext, size, mimeType: sanitizeText(fileMeta.type || '', 64) };
}

/**
 * Extract genuine existing in-app data for sharing — NEVER fabricates missing records.
 * @param {object} state
 * @param {string} packageType
 */
export function buildSourceDataFromApp(state, packageType) {
  const s = state || {};
  switch (packageType) {
    case PACKAGE_TYPES.SYSTEM_STATUS:
      return {
        ok: true,
        name: `ARCANIS System Status (${s.app?.version || 'dev'})`,
        summary: `System ${s.system?.statusLabel || 'UNKNOWN'} · Online: ${Boolean(s.system?.online)}`,
        source: 'SystemManager',
        content: {
          appVersion: s.app?.version,
          phase: s.app?.phase,
          status: s.system?.statusLabel,
          online: s.system?.online,
          storageMode: s.system?.storageMode,
          indexedDbReady: s.system?.indexedDbReady,
          visionEngineStatus: s.system?.visionEngineStatus,
          capturedAt: new Date().toISOString(),
        },
      };

    case PACKAGE_TYPES.REPORT: {
      const latestReport = s.tactical?.reports?.[0];
      if (!latestReport) {
        return {
          ok: false,
          error: 'No Tactical Intelligence Report exists yet. Generate a report in the Intelligence tab first.',
        };
      }
      return {
        ok: true,
        name: latestReport.title || `Intelligence Report ${latestReport.id}`,
        summary: `Priority: ${latestReport.overallPriority} · Created ${latestReport.createdAt}`,
        source: 'IntelligenceReportGenerator',
        content: {
          reportId: latestReport.id,
          title: latestReport.title,
          overallPriority: latestReport.overallPriority,
          summary: latestReport.summary,
          createdAt: latestReport.createdAt,
        },
      };
    }

    case PACKAGE_TYPES.INTELLIGENCE_RECORD: {
      const latest = s.intelligence?.analysis?.lastResult;
      if (!latest) {
        return {
          ok: false,
          error: 'No Data Analysis result exists yet. Run an analysis in the Intelligence tab first.',
        };
      }
      return {
        ok: true,
        name: `Analysis: ${latest.analysisType}`,
        summary: `Status: ${latest.status} · Method: ${latest.processingMethod}`,
        source: 'DataAnalysisEngine',
        content: {
          resultId: latest.resultId,
          analysisType: latest.analysisType,
          status: latest.status,
          processingMethod: latest.processingMethod,
          summary: latest.data?.summary || null,
          metrics: latest.data?.metrics || null,
          timestamp: latest.timestamp,
        },
      };
    }

    case PACKAGE_TYPES.RECOGNITION_RESULT: {
      const rec = s.recognition;
      if (!rec || !rec.lastResult || !Array.isArray(rec.objects) || rec.objects.length === 0) {
        return {
          ok: false,
          error: 'No Visual Recognition detection result exists yet. Detect objects in the Vision tab first.',
        };
      }
      return {
        ok: true,
        name: `Recognition Snapshot (${rec.objects.length} objects)`,
        summary: `Model: ${rec.modelName || 'EfficientDet-Lite0'} · ${rec.objects.length} object(s)`,
        source: 'VisualRecognitionManager',
        content: {
          inputType: rec.activeInputType,
          timestamp: rec.lastTimestamp,
          objects: rec.objects.map((o) => ({
            id: o.id,
            category: o.category,
            confidencePct: o.confidencePct,
          })),
        },
      };
    }

    case PACKAGE_TYPES.VISION_SUMMARY: {
      const vis = s.vision;
      if (!vis?.initialized) {
        return { ok: false, error: 'Vision Hub is not initialized yet.' };
      }
      return {
        ok: true,
        name: `Vision Session Summary (${vis.session?.status || 'STANDBY'})`,
        summary: `Feedback: ${vis.feedback?.overallStatus} · Load: ${vis.metrics?.loadLevel}`,
        source: 'VisionSessionManager',
        content: {
          sessionStatus: vis.session?.status,
          durationMs: vis.session?.durationMs,
          activeModules: vis.session?.activeModules,
          overallFeedback: vis.feedback?.overallStatus,
          loadLevel: vis.metrics?.loadLevel,
          arMode: s.ar?.settings?.modeId,
        },
      };
    }

    case PACKAGE_TYPES.DIAGNOSTIC_REPORT: {
      const vDiag = s.vision?.diagnostics;
      const cDiag = s.communication?.diagnostics;
      const rDiag = s.remote?.diagnostics;
      if (!vDiag?.lastRunAt && !cDiag?.lastRunAt && !rDiag?.lastRunAt) {
        return {
          ok: false,
          error: 'No diagnostics have been run yet. Run Vision, Communication, or Network Diagnostics first.',
        };
      }
      return {
        ok: true,
        name: 'ARCANIS Diagnostic Summary',
        summary: `Vision: ${vDiag?.overallHealth || 'NOT_RUN'} · Comm: ${cDiag?.overallHealth || 'NOT_RUN'} · Net: ${rDiag?.overallHealth || 'NOT_RUN'}`,
        source: 'Diagnostics',
        content: {
          vision: vDiag?.lastRunAt ? { overallHealth: vDiag.overallHealth, summary: vDiag.summary, lastRunAt: vDiag.lastRunAt } : null,
          communication: cDiag?.lastRunAt ? { overallHealth: cDiag.overallHealth, summary: cDiag.summary, lastRunAt: cDiag.lastRunAt } : null,
          remoteNetwork: rDiag?.lastRunAt ? { overallHealth: rDiag.overallHealth, summary: rDiag.summary, lastRunAt: rDiag.lastRunAt } : null,
        },
      };
    }

    case PACKAGE_TYPES.MISSION_INFO: {
      const missions = s.missions?.records;
      if (!Array.isArray(missions) || missions.length === 0) {
        return {
          ok: false,
          error: 'No missions exist yet. Create a mission in the Mission Updates panel first.',
        };
      }
      const target =
        missions.find((m) => m.id === s.missions?.selectedMissionId) || missions[0];
      return {
        ok: true,
        name: `Mission: ${target.name}`,
        summary: `Category: ${target.category || 'Personal'} · Status: ${target.status} · Priority: ${target.priority} · Progress: ${target.progress?.progressPct ?? 0}%`,
        source: 'MissionInformationEngine',
        content: {
          missionId: target.id,
          name: target.name,
          description: target.description,
          category: target.category || 'Personal',
          status: target.status,
          priority: target.priority,
          startDate: target.startDate || null,
          dueDate: target.dueDate || null,
          location: target.location || '',
          tags: Array.isArray(target.tags) ? target.tags : [],
          progress: target.progress,
          objectives: (target.objectives || []).map((o) => ({
            id: o.id,
            title: o.title,
            status: o.status,
          })),
          updatedAt: target.updatedAt,
        },
      };
    }

    default:
      return { ok: false, error: `Provide text, note, or file content for package type "${packageType}".` };
  }
}
