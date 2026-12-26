/**
 * ARCANIS — The Arcane Vision Engine
 * Service Worker (Phase 01 — Milestone 01: Clean Detection-First Foundation)
 *
 * Uses strict relative scope URLs (./) for GitHub Pages subdirectory hosting.
 * Never caches external origins, non-GET requests, or camera streams.
 */

const CACHE_VERSION = 'v2-m01';
const STATIC_CACHE = `arcanis-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `arcanis-runtime-${CACHE_VERSION}`;
const CACHE_PREFIX = 'arcanis-';

const STATIC_ASSETS = [
  './',
  './index.html',
  './offline.html',
  './manifest.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png',
  './styles/theme.css',
  './styles/base.css',
  './styles/foundation.css',
  './src/main.js',
  './src/utils/constants.js',
  './src/utils/sanitize.js',
  './src/core/event-bus.js',
  './src/core/state-store.js',
  './src/core/device-profile.js',
  './src/core/system-capabilities.js',
  './src/core/module-registry.js',
  './src/core/app.js',
  './src/privacy/privacy-guard.js',
  './src/dashboard/foundation-shell.js',
  './src/camera/index.js',
  './src/storage/index.js',
  './src/detection/index.js',
  './src/face/index.js',
  './src/tracking/index.js',
  './src/movement/index.js',
  './src/prediction/index.js',
  './src/analytics/index.js',
  './src/devices/index.js',
  './src/synchronization/index.js',
  './src/communication/index.js',
];

const CACHEABLE_EXT = /\.(html|css|js|json|png|svg|webp|woff2?)$/i;

function scoped(rel) {
  return new URL(rel, self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const urls = STATIC_ASSETS.map(scoped);
      for (let i = 0; i < urls.length; i += 6) {
        const batch = urls.slice(i, i + 6);
        await Promise.all(
          batch.map(async (url) => {
            try {
              const res = await fetch(new Request(url, { cache: 'reload' }));
              if (res && res.ok && res.type === 'basic') await cache.put(url, res);
            } catch {
              // Tolerate single transient fetch error during install
            }
          })
        );
      }
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((n) => n.startsWith(CACHE_PREFIX) && n !== STATIC_CACHE && n !== RUNTIME_CACHE)
          .map((oldName) => caches.delete(oldName))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const net = await fetch(req);
          if (net && net.ok && net.type === 'basic') {
            const cache = await caches.open(RUNTIME_CACHE);
            void cache.put(req, net.clone());
          }
          return net;
        } catch {
          return (
            (await caches.match(scoped('./index.html'))) ||
            (await caches.match(scoped('./offline.html'))) ||
            new Response('ARCANIS Offline', { status: 503 })
          );
        }
      })()
    );
    return;
  }

  if (!CACHEABLE_EXT.test(url.pathname)) return;
  event.respondWith(
    (async () => {
      const cached = await caches.match(req);
      if (cached) return cached;
      try {
        const net = await fetch(req);
        if (net && net.ok && net.type === 'basic') {
          const cache = await caches.open(RUNTIME_CACHE);
          void cache.put(req, net.clone());
        }
        return net;
      } catch {
        return new Response('', { status: 504 });
      }
    })()
  );
});
