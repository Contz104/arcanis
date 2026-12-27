import { MODULE_STATUS } from '../utils/constants.js';
export const MODULE_CONTRACT = Object.freeze({
  id: 'movement-analysis',
  name: 'Movement Analysis Engine',
  domain: 'movement',
  phase: 'Phase 04',
  milestone: 'P04-M02',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: false,
  description: 'Image-space movement direction, approximate pixel speed, and direction-change detection.',
  dependencies: ['tracking-engine'],
});
