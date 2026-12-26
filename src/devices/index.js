import { MODULE_STATUS } from '../utils/constants.js';

export const MODULE_CONTRACT = Object.freeze({
  id: 'device-pairing',
  name: 'Device Registry & QR Pairing',
  domain: 'devices',
  phase: 'Phase 06',
  milestone: 'P06-M01',
  status: MODULE_STATUS.NOT_IMPLEMENTED,
  description: 'Desktop ↔ Smartphone temporary token QR pairing, device registry, and revocation.',
  dependencies: ['storage-engine', 'communication-transport'],
});
