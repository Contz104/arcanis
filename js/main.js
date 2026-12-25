/**
 * ARCANIS — The Arcane Vision Engine
 * Application Entry Point (Phase 01 — Milestone 01)
 *
 * Instantiates and boots the Core Application Manager without leaking globals.
 */

import { ArcanisApp } from './core/app.js';
import { EventManager } from './core/event-manager.js';
import { appState } from './state.js';

function startArcanis() {
  const eventManager = new EventManager();
  const app = new ArcanisApp({
    stateManager: appState,
    eventManager,
  });

  void app.init();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', startArcanis, { once: true });
} else {
  startArcanis();
}
