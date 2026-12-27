import { MODULE_STATUS } from '../utils/constants.js';
export const MODULE_CONTRACT = Object.freeze({
  id: 'analytics-engine',
  name: 'Real-Time Detection Analytics & Charts',
  domain: 'analytics',
  phase: 'Phase 05',
  milestone: 'P05-M01',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: false,
  description: 'Actual-data detection charts, session history reports, and JSON/CSV/PDF exports.',
  dependencies: ['storage-engine', 'detection-engine', 'tracking-engine'],
});
