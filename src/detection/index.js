import { MODULE_STATUS } from '../utils/constants.js';
export const MODULE_CONTRACT = Object.freeze({
  id: 'detection-engine',
  name: 'Object, Person & Animal Detection Engine',
  domain: 'detection',
  phase: 'Phase 02',
  milestone: 'P02-M01',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: false,
  description: 'Modular free-first AI vision adapter (MediaPipe / TF.js / ONNX Web) for real-time bounding boxes, labels & confidence scores.',
  dependencies: ['camera-manager', 'storage-engine'],
});
