import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'camera-manager',
  name: 'Camera Management System',
  domain: 'camera',
  phase: 'Phase 01',
  milestone: 'P01-M04',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'Explicit-consent Desktop webcam & Android Front/Rear WebRTC camera capture with instant stop teardown.',
  dependencies: ['core-app', 'privacy-guard'],
});
