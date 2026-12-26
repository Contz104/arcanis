import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'sync-engine',
  name: 'Real-Time & Offline Detection Synchronization',
  domain: 'synchronization',
  phase: 'Phase 06',
  milestone: 'P06-M02',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'JSON metadata sync, offline queue, conflict detection, and optional user-consented WebRTC video stream.',
  dependencies: ['device-pairing', 'storage-engine'],
});
