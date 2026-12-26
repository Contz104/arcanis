import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'face-detection',
  name: 'Facial Feature & Observable Cue Engine',
  domain: 'face',
  phase: 'Phase 03',
  milestone: 'P03-M01',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'Non-biometric face bounding boxes, facial landmarks, and observable expression cues (never identity or emotion diagnosis).',
  dependencies: ['camera-manager', 'detection-engine'],
});
