export { StorageManager, MODULE_CONTRACT } from './storage-manager.js';
export { IndexedDBManager, STORE_SCHEMAS, applySchemaUpgrade } from './indexeddb-manager.js';
export { LocalStorageManager } from './local-storage-manager.js';
export {
  createDetectionSession,
  createDetectionRecord,
  createDeviceRecord,
  createTrackingRecord,
} from './data-models.js';
