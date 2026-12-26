/**
 * ARCANIS — The Arcane Vision Engine
 * Centralized Notification Center Adapter (Phase 02 M03 -> Unified in Phase 04 M04)
 *
 * Delegates cleanly to Phase 04's unified NotificationEngine so there is only
 * one authoritative notification store, zero duplicate event listeners, and
 * 100% backward compatibility with Phase 02 Intelligence Dashboard callers.
 */

import { NotificationEngine } from '../communication/notification-engine.js';

export const MODULE_META = Object.freeze({
  name: 'NotificationCenter',
  milestone: 'Phase 02 M03 / Phase 04 M04',
  implemented: true,
});

export class NotificationCenter extends NotificationEngine {}
