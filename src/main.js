/**
 * ARCANIS — The Arcane Vision Engine
 * Application Entrypoint (Phase 01 — Milestone 01)
 */

import { ArcanisApp } from './core/app.js';

const app = new ArcanisApp();

if (typeof window !== 'undefined') {
  window.__ARCANIS__ = app;
}

const boot = () => {
  void app.init();
};

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
}
