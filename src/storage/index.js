import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'storage-engine',
  name: 'Local Storage & Detection Data Architecture',
  domain: 'storage',
  phase: 'Phase 01',
  milestone: 'P01-M05',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'IndexedDB detection records, session history, device metadata, and LocalStorage lightweight preferences.',
  dependencies: ['core-app'],
});
