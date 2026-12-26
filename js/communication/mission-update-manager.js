/**
 * ARCANIS — The Arcane Vision Engine
 * Mission Update Manager Adapter (Phase 04 M04 -> Unified with Phase 05 M01)
 *
 * Delegates cleanly to MissionInformationEngine so Phase 04 Communication Hub
 * and Phase 05 Mission Assistance share one authoritative IndexedDB mission store
 * and zero duplicate listeners or conflicting records.
 */

import { MissionInformationEngine } from '../missions/mission-info-engine.js';

export const MODULE_META = Object.freeze({
  name: 'MissionUpdateManager',
  milestone: 'Phase 04 M04 / Phase 05 M01',
  implemented: true,
});

export class MissionUpdateManager extends MissionInformationEngine {}
