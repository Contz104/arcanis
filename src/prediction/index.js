import { MODULE_STATUS } from '../utils/constants.js';
export const MODULE_CONTRACT = Object.freeze({
  id: 'trajectory-prediction',
  name: 'Short-Term Trajectory Prediction',
  domain: 'prediction',
  phase: 'Phase 04',
  milestone: 'P04-M03',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: false,
  description: 'Short-term image-coordinate path estimation with explicit "Prediction Unavailable" fallback.',
  dependencies: ['movement-analysis'],
});
