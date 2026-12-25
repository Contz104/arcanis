/**
 * ARCANIS — The Arcane Vision Engine
 * Shared Global State Singleton
 *
 * Re-exports a shared StateManager instance so all modules access one
 * consistent centralized state container without duplicated store logic.
 */

import { StateManager } from './core/state-manager.js';

export { StateManager, createInitialState } from './core/state-manager.js';
export const appState = new StateManager();
