/**
 * ARCANIS — The Arcane Vision Engine
 * Service Worker (Phase 01 Complete — Milestones 01–06)
 *
 * Strictly caches same-origin static application shell assets using relative
 * URLs (./) for GitHub Pages compatibility. Never caches camera streams,
 * non-GET requests, external origins, or private IndexedDB detection records.
 */

const CACHE_VERSION = 'v1.0.1-release';
const STATIC_CACHE = `arcanis-static-${CACHE_VERSION}`;
const RUNTIME_CACHE = `arcanis-runtime-${CACHE_VERSION}`;
const MODEL_CACHE = 'arcanis-models-v1';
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
  './styles/desktop.css',
  './styles/mobile.css',
  './src/main.js',
  './src/utils/constants.js',
  './src/utils/sanitize.js',
  './src/core/event-bus.js',
  './src/core/state-store.js',
  './src/core/logger.js',
  './src/core/error-handler.js',
  './src/core/config.js',
  './src/core/device-profile.js',
  './src/core/system-capabilities.js',
  './src/core/module-registry.js',
  './src/core/ai-architecture.js',
  './src/core/app.js',
  './src/platform/platform-detector.js',
  './src/platform/pwa-manager.js',
  './src/privacy/privacy-guard.js',
  './src/storage/data-models.js',
  './src/storage/local-storage-manager.js',
  './src/storage/indexeddb-manager.js',
  './src/storage/storage-manager.js',
  './src/storage/index.js',
  './src/camera/camera-manager.js',
  './src/camera/index.js',
  './src/dashboard/modal-dialog.js',
  './src/dashboard/analytics-panel.js',
  './src/dashboard/devices-panel.js',
  './src/dashboard/desktop-dashboard.js',
  './src/mobile/smartphone-ui.js',
  './src/detection/model-provider.js',
  './src/detection/mediapipe-provider.js',
  './src/detection/category-classifier.js',
  './src/detection/object-detection-engine.js',
  './src/detection/detection-overlay.js',
  './src/detection/detection-analytics.js',
  './src/detection/index.js',
  './src/face/face-model-provider.js',
  './src/face/landmark-regions.js',
  './src/face/expression-cue-engine.js',
  './src/face/face-detection-engine.js',
  './src/face/face-overlay.js',
  './src/face/face-analytics.js',
  './src/face/index.js',
  './src/tracking/object-tracker.js',
  './src/tracking/tracking-overlay.js',
  './src/tracking/index.js',
  './src/movement/movement-analyzer.js',
  './src/movement/index.js',
  './src/prediction/trajectory-predictor.js',
  './src/prediction/index.js',
  './src/analytics/analytics-engine.js',
  './src/analytics/chart-renderer.js',
  './src/analytics/report-generator.js',
  './src/analytics/gemini-assistant.js',
  './src/analytics/index.js',
  './src/devices/qr-encoder.js',
  './src/devices/device-registry.js',
  './src/devices/index.js',
  './src/synchronization/sync-manager.js',
  './src/synchronization/index.js',
  './src/communication/peer-transport.js',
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
              // Tolerate single transient fetch failure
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
          .filter((n) => n.startsWith(CACHE_PREFIX) && n !== STATIC_CACHE && n !== RUNTIME_CACHE && n !== MODEL_CACHE)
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

  // Cache MediaPipe model & WASM assets on official MediaPipe CDN/GCS for offline local CV
  const isMediaPipeModelAsset =
    (url.hostname === 'storage.googleapis.com' || url.hostname === 'cdn.jsdelivr.net') &&
    /\.(tflite|task|wasm|mjs)$/i.test(url.pathname) &&
    (url.pathname.includes('mediapipe') || url.pathname.includes('tasks-vision'));
  if (isMediaPipeModelAsset) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MODEL_CACHE);
        const cached = await cache.match(req);
        if (cached) return cached;
        try {
          const net = await fetch(req);
          if (net && net.ok) void cache.put(req, net.clone());
          return net;
        } catch {
          return new Response('', { status: 504 });
        }
      })()
    );
    return;
  }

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
  const isCodeAsset = /\.(html|css|js|json)$/i.test(url.pathname);

  // Network-First for HTML/CSS/JS/JSON so updates apply immediately when online,
  // with full offline cache fallback; Cache-First for immutable icons/media/fonts.
  if (isCodeAsset) {
    event.respondWith(
      (async () => {
        try {
          const net = await fetch(req, { cache: 'no-cache' });
          if (net && net.ok && net.type === 'basic') {
            const cache = await caches.open(STATIC_CACHE);
            void cache.put(req, net.clone());
          }
          return net;
        } catch {
          const cached = await caches.match(req);
          return cached || new Response('', { status: 504 });
        }
      })()
    );
    return;
  }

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
