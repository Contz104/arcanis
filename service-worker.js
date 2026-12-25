/**
 * ARCANIS — The Arcane Vision Engine
 * Service Worker Foundation (Phase 01 — Milestone 01)
 *
 * Establishes safe PWA Service Worker registration and lifecycle hooks.
 * Aggressive offline caching of the application shell, MediaPipe WASM runtime,
 * and AI models is intentionally deferred to Phase 03 — PWA & Optimization.
 */

const SW_VERSION = 'arcanis-sw-0.1.0-dev';

self.addEventListener('install', (event) => {
  // Activate immediately during development foundation milestones
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  // Take control of open clients without modifying caches yet
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', () => {
  // Pass-through network behavior in Phase 01; offline caching added in Phase 03
});
