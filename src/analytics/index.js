import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'analytics-engine',
  name: 'Real-Time Detection Analytics & Reporting',
  domain: 'analytics',
  phase: 'Phase 05',
  milestone: 'P05-M01',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'Actual-data detection charts, session history, and JSON/CSV/PDF report exports.',
  dependencies: ['storage-engine', 'detection-engine', 'tracking-engine'],
});
