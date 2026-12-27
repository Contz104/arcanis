import { MODULE_STATUS } from '../utils/constants.js';
export const MODULE_CONTRACT = Object.freeze({
  id: 'communication-transport',
  name: 'WebRTC & WebSocket Signaling Adapter',
  domain: 'communication',
  phase: 'Phase 06',
  milestone: 'P06-M01',
  status: MODULE_STATUS.NOT_INITIALIZED,
  implemented: false,
  description: 'Modular WebRTC DataChannel transport with pluggable WebSocket signaling adapter.',
  dependencies: ['core-app'],
});
