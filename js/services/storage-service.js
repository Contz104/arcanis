/**
 * ARCANIS — The Arcane Vision Engine
 * Unified Storage Service (Phase 01 — Milestone 05)
 *
 * Coordinates LocalStorageAdapter (lightweight preferences) and IndexedDBAdapter
 * (versioned structured records), enforces strict backup export/import validation,
 * protects against storing disallowed secrets, and emits storage lifecycle events.
 */

import { APP_CONFIG, STORAGE_KEYS, STORAGE_STORES, SYSTEM_EVENTS } from '../utils/constants.js';
import { LocalStorageAdapter } from './local-storage-adapter.js';
import { IndexedDBAdapter, VALID_STORE_NAMES } from './indexeddb-adapter.js';

export const MODULE_META = Object.freeze({
  name: 'StorageService',
  milestone: 'Phase 01 — Milestone 05',
  implemented: true,
});

const EXPORTABLE_STORES = Object.freeze([
  STORAGE_STORES.APP_ACTIVITY,
  STORAGE_STORES.VISION_SESSIONS,
  STORAGE_STORES.INTELLIGENCE_HISTORY,
  STORAGE_STORES.RECOGNITION_HISTORY,
  STORAGE_STORES.INFORMATION_TIMELINE,
  STORAGE_STORES.ENVIRONMENT_OBSERVATIONS,
  STORAGE_STORES.INTELLIGENCE_REPORTS,
  STORAGE_STORES.TRACKING_HISTORY,
  STORAGE_STORES.SELECTION_HISTORY,
  STORAGE_STORES.COMMUNICATION_LOGS,
  STORAGE_STORES.REMOTE_DEVICES,
  STORAGE_STORES.REMOTE_QUEUE,
  STORAGE_STORES.SHARED_PACKAGES,
  STORAGE_STORES.SHARING_HISTORY,
  STORAGE_STORES.NOTIFICATIONS,
  STORAGE_STORES.MISSION_RECORDS,
  STORAGE_STORES.MISSION_TIMELINE,
  STORAGE_STORES.OBJECTIVES,
  STORAGE_STORES.OBJECTIVE_TIMELINE,
  STORAGE_STORES.TACTICAL_INFO,
  STORAGE_STORES.MISSION_RESOURCES,
  STORAGE_STORES.MISSION_DECISIONS,
  STORAGE_STORES.INFO_RELATIONSHIPS,
  STORAGE_STORES.LOCATION_RECORDS,
  STORAGE_STORES.SITUATION_ASSESSMENTS,
  STORAGE_STORES.MISSION_STATUS_HISTORY,
  STORAGE_STORES.OVERRIDE_LOGS,
  STORAGE_STORES.ATLAS_MARKERS,
  STORAGE_STORES.ATLAS_COLLECTIONS,
  STORAGE_STORES.USER_PROFILES,
]);

const FORBIDDEN_SECRET_KEYS = new Set([
  'apiKey',
  'api_key',
  'secret',
  'secretKey',
  'password',
  'token',
  'accessToken',
  'privateKey',
]);

/**
 * Recursively check whether an untrusted object contains disallowed secret fields.
 * @param {unknown} node
 * @returns {string | null}
 */
function findForbiddenSecretKey(node) {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const hit = findForbiddenSecretKey(item);
      if (hit) return hit;
    }
    return null;
  }

  for (const [k, v] of Object.entries(node)) {
    if (FORBIDDEN_SECRET_KEYS.has(k)) {
      return k;
    }
    const nested = findForbiddenSecretKey(v);
    if (nested) return nested;
  }
  return null;
}

export class StorageService {
  /**
   * @param {{
   *   eventManager?: import('../core/event-manager.js').EventManager | null,
   *   stateManager?: import('../core/state-manager.js').StateManager | null,
   *   localAdapter?: LocalStorageAdapter,
   *   idbAdapter?: IndexedDBAdapter,
   * }} [deps]
   */
  constructor(deps = {}) {
    this.eventManager = deps.eventManager || null;
    this.stateManager = deps.stateManager || null;
    this.localAdapter = deps.localAdapter || new LocalStorageAdapter();
    this.idbAdapter = deps.idbAdapter || new IndexedDBAdapter();
    this._lastOperation = 'Not initialized';
    this._lastOperationOk = true;
  }

  /**
   * Initialize both storage adapters, record genuine app metadata, and emit storage:initialized.
   */
  async init() {
    const localOk = this.localAdapter.init();
    const idbResult = await this.idbAdapter.init();

    // Record genuine database metadata entry (no fake user records)
    try {
      await this.idbAdapter.put(STORAGE_STORES.APP_METADATA, {
        id: 'arcanis_db_meta',
        appVersion: APP_CONFIG.VERSION,
        dbVersion: idbResult.version,
        lastInitializedAt: new Date().toISOString(),
      });
    } catch {
      // Non-fatal in restricted storage environments
    }

    this._lastOperation = 'Storage initialized';
    this._lastOperationOk = true;

    const diagnostics = await this.getDiagnostics();

    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.STORAGE_INITIALIZED, diagnostics);
    }

    return {
      localStorageAvailable: localOk,
      indexedDbAvailable: idbResult.available,
      indexedDbReady: idbResult.ready,
      databaseVersion: idbResult.version,
      diagnostics,
    };
  }

  // ---- LocalStorage API ----

  setLocal(key, value) {
    const forbidden = findForbiddenSecretKey(value);
    if (forbidden) {
      this._recordFailure('setLocal', `Refused to store disallowed secret field "${forbidden}".`);
      throw new Error(`[ARCANIS StorageService] Security Violation: Cannot store "${forbidden}" in browser storage.`);
    }

    const ok = this.localAdapter.set(key, value);
    this._recordSuccess(`Saved local preference (${key})`);
    return ok;
  }

  getLocal(key, fallbackValue = null) {
    return this.localAdapter.get(key, fallbackValue);
  }

  getLocalWithMeta(key, fallbackValue = null) {
    return this.localAdapter.getWithMeta(key, fallbackValue);
  }

  updateLocal(key, patch) {
    const forbidden = findForbiddenSecretKey(patch);
    if (forbidden) {
      this._recordFailure('updateLocal', `Refused to store disallowed secret field "${forbidden}".`);
      throw new Error(`[ARCANIS StorageService] Security Violation: Cannot store "${forbidden}" in browser storage.`);
    }

    const updated = this.localAdapter.update(key, patch);
    this._recordSuccess(`Updated local preference (${key})`);
    return updated;
  }

  removeLocal(key) {
    this.localAdapter.remove(key);
    this._recordSuccess(`Removed local preference (${key})`);
  }

  // ---- IndexedDB Structured Storage API ----

  async putRecord(storeName, record) {
    const forbidden = findForbiddenSecretKey(record);
    if (forbidden) {
      this._recordFailure('putRecord', `Refused to persist secret field "${forbidden}".`);
      throw new Error(`[ARCANIS StorageService] Security Violation: Cannot store "${forbidden}" in IndexedDB.`);
    }

    try {
      const saved = await this.idbAdapter.put(storeName, record);
      this._recordSuccess(`Saved record in ${storeName}`);
      await this.syncDiagnosticsToState();
      return saved;
    } catch (error) {
      this._recordFailure('putRecord', error);
      throw error;
    }
  }

  async getRecord(storeName, id) {
    return this.idbAdapter.get(storeName, id);
  }

  async getAllRecords(storeName) {
    return this.idbAdapter.getAll(storeName);
  }

  async deleteRecord(storeName, id) {
    try {
      const deleted = await this.idbAdapter.delete(storeName, id);
      this._recordSuccess(`Deleted record from ${storeName}`);
      await this.syncDiagnosticsToState();
      return deleted;
    } catch (error) {
      this._recordFailure('deleteRecord', error);
      throw error;
    }
  }

  /**
   * Enforce a retention cap on a timestamped store by pruning oldest records.
   * @param {string} storeName
   * @param {number} maxRecords
   */
  async enforceRetention(storeName, maxRecords) {
    if (!Number.isFinite(maxRecords) || maxRecords < 1) return;
    const all = await this.idbAdapter.getAll(storeName);
    if (all.length <= maxRecords) return;

    all.sort((a, b) => String(a.timestamp || a.updatedAt || '').localeCompare(String(b.timestamp || b.updatedAt || '')));
    const excess = all.length - maxRecords;
    for (let i = 0; i < excess; i += 1) {
      if (all[i]?.id) {
        await this.idbAdapter.delete(storeName, all[i].id);
      }
    }
    await this.syncDiagnosticsToState();
  }

  /**
   * Clear a single selected data store safely.
   * @param {string} storeName
   */
  async clearStore(storeName) {
    try {
      await this.idbAdapter.clearStore(storeName);
      this._recordSuccess(`Cleared ${storeName}`);
      await this.syncDiagnosticsToState();
      if (this.eventManager) {
        this.eventManager.emit(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, {
          scope: 'store',
          stores: [storeName],
        });
      }
      return true;
    } catch (error) {
      this._recordFailure('clearStore', error);
      throw error;
    }
  }

  /**
   * Clear all ARCANIS LocalStorage keys and all ARCANIS IndexedDB stores.
   * Never touches unrelated browser storage.
   */
  async fullReset() {
    try {
      const clearedLocalKeys = this.localAdapter.clearOwnedKeys();
      await this.idbAdapter.clearAllStores();

      // Recreate genuine database metadata marker
      await this.idbAdapter.put(STORAGE_STORES.APP_METADATA, {
        id: 'arcanis_db_meta',
        appVersion: APP_CONFIG.VERSION,
        dbVersion: this.idbAdapter.dbVersion,
        lastInitializedAt: new Date().toISOString(),
      });

      this._recordSuccess(`Full ARCANIS data reset (${clearedLocalKeys} local keys & all stores cleared)`);
      await this.syncDiagnosticsToState();

      if (this.eventManager) {
        this.eventManager.emit(SYSTEM_EVENTS.STORAGE_DATA_CLEARED, {
          scope: 'full',
          stores: [...VALID_STORE_NAMES],
          clearedLocalKeys,
        });
      }
      return true;
    } catch (error) {
      this._recordFailure('fullReset', error);
      throw error;
    }
  }

  // ---- Backup Export & Untrusted Import Validation ----

  /**
   * Export supported ARCANIS settings and non-sensitive local records as a versioned JSON backup object.
   * @param {object} currentSettings
   */
  async exportBackup(currentSettings) {
    try {
      /** @type {Record<string, any[]>} */
      const stores = {};
      let totalRecords = 0;

      for (const storeName of EXPORTABLE_STORES) {
        const records = await this.idbAdapter.getAll(storeName);
        stores[storeName] = records;
        totalRecords += records.length;
      }

      const payload = {
        format: STORAGE_KEYS.BACKUP_FORMAT,
        schemaVersion: STORAGE_KEYS.BACKUP_SCHEMA_VERSION,
        appVersion: APP_CONFIG.VERSION,
        exportedAt: new Date().toISOString(),
        settings: currentSettings || null,
        stores,
      };

      this._recordSuccess(`Exported backup (${totalRecords} records)`);
      await this.syncDiagnosticsToState();

      if (this.eventManager) {
        this.eventManager.emit(SYSTEM_EVENTS.STORAGE_DATA_EXPORTED, {
          totalRecords,
          exportedAt: payload.exportedAt,
        });
      }

      return payload;
    } catch (error) {
      this._recordFailure('exportBackup', error);
      throw error;
    }
  }

  /**
   * Validate and import an untrusted JSON string or parsed ARCANIS backup object.
   * Rejects invalid JSON, wrong formats, unsupported versions, disallowed secrets,
   * unknown stores, and malformed records before mutating storage.
   * @param {string | object} rawInput
   * @param {(rawSettings: unknown) => object} validateSettingsFn
   */
  async importBackup(rawInput, validateSettingsFn) {
    let parsed;
    if (typeof rawInput === 'string') {
      try {
        parsed = JSON.parse(rawInput);
      } catch {
        const msg = 'Import failed: File is not valid JSON.';
        this._recordFailure('importBackup', msg);
        return { ok: false, error: msg };
      }
    } else if (rawInput && typeof rawInput === 'object' && !Array.isArray(rawInput)) {
      parsed = rawInput;
    } else {
      const msg = 'Import failed: Backup payload must be a valid JSON object.';
      this._recordFailure('importBackup', msg);
      return { ok: false, error: msg };
    }

    if (parsed.format !== STORAGE_KEYS.BACKUP_FORMAT) {
      const msg = `Import rejected: Unsupported backup format (expected "${STORAGE_KEYS.BACKUP_FORMAT}").`;
      this._recordFailure('importBackup', msg);
      return { ok: false, error: msg };
    }

    if (parsed.schemaVersion !== STORAGE_KEYS.BACKUP_SCHEMA_VERSION) {
      const msg = `Import rejected: Unsupported backup schemaVersion "${parsed.schemaVersion}".`;
      this._recordFailure('importBackup', msg);
      return { ok: false, error: msg };
    }

    const secretHit = findForbiddenSecretKey(parsed);
    if (secretHit) {
      const msg = `Import rejected: Disallowed sensitive key "${secretHit}" detected in backup.`;
      this._recordFailure('importBackup', msg);
      return { ok: false, error: msg };
    }

    // Validate stores payload strictly before writing anything
    const validatedStores = {};
    if (parsed.stores !== undefined) {
      if (!parsed.stores || typeof parsed.stores !== 'object' || Array.isArray(parsed.stores)) {
        const msg = 'Import rejected: "stores" must be an object mapping store names to record arrays.';
        this._recordFailure('importBackup', msg);
        return { ok: false, error: msg };
      }

      for (const [storeName, records] of Object.entries(parsed.stores)) {
        if (!EXPORTABLE_STORES.includes(storeName)) {
          const msg = `Import rejected: Store "${storeName}" is not an allowed ARCANIS backup store.`;
          this._recordFailure('importBackup', msg);
          return { ok: false, error: msg };
        }
        if (!Array.isArray(records)) {
          const msg = `Import rejected: Records for "${storeName}" must be an array.`;
          this._recordFailure('importBackup', msg);
          return { ok: false, error: msg };
        }
        for (const rec of records) {
          if (!rec || typeof rec !== 'object' || Array.isArray(rec) || typeof rec.id !== 'string' || !rec.id.trim()) {
            const msg = `Import rejected: Malformed record in "${storeName}" (missing valid string id).`;
            this._recordFailure('importBackup', msg);
            return { ok: false, error: msg };
          }
        }
        validatedStores[storeName] = records;
      }
    }

    // Validate settings via SettingsManager validator if provided
    let validatedSettings = null;
    if (parsed.settings !== undefined && parsed.settings !== null) {
      if (typeof parsed.settings !== 'object' || Array.isArray(parsed.settings)) {
        const msg = 'Import rejected: "settings" field must be an object.';
        this._recordFailure('importBackup', msg);
        return { ok: false, error: msg };
      }
      validatedSettings = typeof validateSettingsFn === 'function'
        ? validateSettingsFn(parsed.settings)
        : parsed.settings;
    }

    // All validation passed — apply records cleanly
    let importedCount = 0;
    try {
      for (const [storeName, records] of Object.entries(validatedStores)) {
        await this.idbAdapter.clearStore(storeName);
        for (const rec of records) {
          await this.idbAdapter.put(storeName, rec);
          importedCount += 1;
        }
      }

      if (validatedSettings) {
        this.localAdapter.set(STORAGE_KEYS.SETTINGS, validatedSettings);
      }

      this._recordSuccess(`Imported backup (${importedCount} records${validatedSettings ? ' + settings' : ''})`);
      await this.syncDiagnosticsToState();

      if (this.eventManager) {
        this.eventManager.emit(SYSTEM_EVENTS.STORAGE_DATA_IMPORTED, {
          importedCount,
          settingsImported: Boolean(validatedSettings),
        });
      }

      return { ok: true, importedCount, settings: validatedSettings };
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      this._recordFailure('importBackup', msg);
      return { ok: false, error: msg };
    }
  }

  /**
   * Collect live storage diagnostics (counts, availability, DB version, quota estimate).
   */
  async getDiagnostics() {
    const counts = await this.idbAdapter.getStoreCounts();
    const quotaEstimate = await this.idbAdapter.estimateQuota();

    const diag = {
      initialized: true,
      localStorageAvailable: this.localAdapter.isAvailable(),
      indexedDbAvailable: this.idbAdapter.isAvailable(),
      indexedDbReady: this.idbAdapter.isReady(),
      databaseVersion: this.idbAdapter.dbVersion,
      counts,
      quotaEstimate,
      lastOperation: this._lastOperation,
      lastOperationOk: this._lastOperationOk,
    };

    if (this.stateManager) {
      this.stateManager.updateSlice('storage', diag);
    }

    return diag;
  }

  async syncDiagnosticsToState() {
    return this.getDiagnostics();
  }

  _recordSuccess(operation) {
    this._lastOperation = operation;
    this._lastOperationOk = true;
    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.STORAGE_OPERATION_COMPLETED, { operation });
    }
  }

  _recordFailure(operation, error) {
    const message = error instanceof Error ? error.message : String(error);
    this._lastOperation = `${operation} failed: ${message}`;
    this._lastOperationOk = false;
    if (this.eventManager) {
      this.eventManager.emit(SYSTEM_EVENTS.STORAGE_OPERATION_FAILED, { operation, message });
    }
  }
}
