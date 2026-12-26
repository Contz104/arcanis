import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'movement-analysis',
  name: 'Movement Analysis Engine',
  domain: 'movement',
  phase: 'Phase 04',
  milestone: 'P04-M02',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'Image-space movement direction, approximate pixel velocity, and direction-change tracking.',
  dependencies: ['tracking-engine'],
});
