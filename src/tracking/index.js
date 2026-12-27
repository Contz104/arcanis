import { MODULE_STATUS } from '../utils/constants.js';
export const MODULE_CONTRACT = Object.freeze({
  id: 'tracking-engine',
  name: 'Object Tracking Engine (IoU & Continuity)',
  domain: 'tracking',
  phase: 'Phase 04',
  milestone: 'P04-M01',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: false,
  description: 'Session-local temporary object tracking IDs and movement trails across consecutive frames.',
  dependencies: ['detection-engine'],
});
