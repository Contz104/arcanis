/**
 * ARCANIS — The Arcane Vision Engine
 * Service Worker (Phase 01 — Milestone 06: PWA Foundation & Offline Support)
 *
 * Caching Strategy:
 * - Static Application Shell (arcanis-static-v1): Precached on install using
 *   relative scope URLs so both root and GitHub Pages subdirectory hosting
 *   (e.g. /arcanis/) work identically.
 * - Navigation Requests: Network-First with cache fallback (./index.html -> ./offline.html).
 * - Same-Origin Static Assets: Cache-First with safe network fill (HTTP 200 basic responses only).
 * - External Requests, Non-GET, Camera Streams & AI APIs: Strictly bypassed (never cached).
 * - Updates: Waits cleanly until the user approves "Update Application" via SKIP_WAITING,
 *   never interrupting active camera streams unexpectedly and never touching LocalStorage/IndexedDB.
 */

const CACHE_VERSION = 'v23';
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
  './css/theme.css',
  './css/main.css',
  './css/camera.css',
  './css/hud.css',
  './css/components.css',
  './css/modes.css',
  './css/responsive.css',
  './js/main.js',
  './js/app.js',
  './js/state.js',
  './js/core/app.js',
  './js/core/event-manager.js',
  './js/core/state-manager.js',
  './js/core/system-manager.js',
  './js/services/storage-service.js',
  './js/services/local-storage-adapter.js',
  './js/services/indexeddb-adapter.js',
  './js/services/permission-service.js',
  './js/services/ai-provider-service.js',
  './js/services/capability-service.js',
  './js/services/network-service.js',
  './js/services/pwa-service.js',
  './js/camera/camera-manager.js',
  './js/camera/camera-controls.js',
  './js/intelligence/local-processing-engine.js',
  './js/intelligence/processing-pipeline.js',
  './js/intelligence/statistical-analyzer.js',
  './js/intelligence/pattern-analyzer.js',
  './js/intelligence/information-processor.js',
  './js/intelligence/data-analysis-engine.js',
  './js/intelligence/object-classifier.js',
  './js/intelligence/object-detector.js',
  './js/intelligence/visual-recognition-manager.js',
  './js/intelligence/realtime-data-engine.js',
  './js/intelligence/widget-manager.js',
  './js/intelligence/notification-center.js',
  './js/intelligence/information-timeline.js',
  './js/intelligence/scene-analysis-engine.js',
  './js/intelligence/object-awareness.js',
  './js/intelligence/change-detection-engine.js',
  './js/intelligence/anomaly-detection-engine.js',
  './js/intelligence/environmental-scanner.js',
  './js/intelligence/data-correlation-engine.js',
  './js/intelligence/priority-engine.js',
  './js/intelligence/decision-support.js',
  './js/intelligence/report-generator.js',
  './js/intelligence/intelligence-fusion-engine.js',
  './js/intelligence/tactical-analysis-engine.js',
  './js/vision/image-enhancer.js',
  './js/vision/color-filter-engine.js',
  './js/vision/edge-detector.js',
  './js/vision/visual-clarity.js',
  './js/vision/visual-processing-engine.js',
  './js/vision/visual-perception-manager.js',
  './js/vision/digital-overlay-manager.js',
  './js/vision/tracking-id-manager.js',
  './js/vision/detection-association.js',
  './js/vision/tracking-history.js',
  './js/vision/object-tracking-engine.js',
  './js/vision/category-filter.js',
  './js/vision/object-selection-engine.js',
  './js/vision/ar-interface-engine.js',
  './js/vision/visual-feedback-engine.js',
  './js/vision/visual-diagnostics.js',
  './js/vision/vision-session-manager.js',
  './js/communication/agent-registry.js',
  './js/communication/message-engine.js',
  './js/communication/communication-log.js',
  './js/communication/communication-protocol.js',
  './js/communication/builtin-adapters.js',
  './js/communication/qr-codec.js',
  './js/communication/remote-device-registry.js',
  './js/communication/device-pairing.js',
  './js/communication/remote-connection-engine.js',
  './js/communication/remote-comm-manager.js',
  './js/communication/info-package.js',
  './js/communication/sharing-history.js',
  './js/communication/info-sync-engine.js',
  './js/communication/info-sharing-manager.js',
  './js/communication/browser-notification-adapter.js',
  './js/communication/notification-engine.js',
  './js/communication/mission-update-manager.js',
  './js/missions/mission-schema.js',
  './js/missions/mission-info-engine.js',
  './js/missions/objective-schema.js',
  './js/missions/objective-engine.js',
  './js/missions/tactical-info-schema.js',
  './js/missions/tactical-info-engine.js',
  './js/missions/location-engine.js',
  './js/missions/agent-identification-engine.js',
  './js/missions/situation-assessment-engine.js',
  './js/missions/mission-awareness-manager.js',
  './js/override/override-catalog.js',
  './js/override/override-diagnostics.js',
  './js/override/override-engine.js',
  './js/atlas/atlas-schema.js',
  './js/atlas/atlas-map-renderer.js',
  './js/atlas/atlas-geocoder.js',
  './js/atlas/atlas-engine.js',
  './js/ai/face-landmarker.js',
  './js/ai/face-processor.js',
  './js/ai/iris-tracker.js',
  './js/ai/blink-detector.js',
  './js/ai/gaze-estimator.js',
  './js/rendering/canvas-renderer.js',
  './js/rendering/face-overlay.js',
  './js/rendering/iris-overlay.js',
  './js/rendering/hud-renderer.js',
  './js/rendering/scan-renderer.js',
  './js/rendering/filter-renderer.js',
  './js/rendering/detection-overlay.js',
  './js/rendering/overlay-coordinates.js',
  './js/rendering/info-label-renderer.js',
  './js/rendering/overlay-engine.js',
  './js/rendering/movement-visualizer.js',
  './js/rendering/ar-elements-renderer.js',
  './js/features/face-scan.js',
  './js/features/eye-challenge.js',
  './js/features/vision-statistics.js',
  './js/features/ar-filter-manager.js',
  './js/ui/ui-manager.js',
  './js/ui/status-manager.js',
  './js/ui/navigation-manager.js',
  './js/ui/dashboard-view.js',
  './js/ui/intelligence-view.js',
  './js/ui/data-analysis-view.js',
  './js/ui/recognition-view.js',
  './js/ui/info-panel.js',
  './js/ui/dynamic-hud.js',
  './js/ui/intelligence-dashboard-view.js',
  './js/ui/environment-map.js',
  './js/ui/environment-view.js',
  './js/ui/tactical-view.js',
  './js/ui/image-comparison.js',
  './js/ui/perception-view.js',
  './js/ui/visual-indicators.js',
  './js/ui/floating-panels.js',
  './js/ui/overlay-view.js',
  './js/ui/tracking-view.js',
  './js/ui/selection-view.js',
  './js/ui/ar-view.js',
  './js/ui/vision-dashboard-view.js',
  './js/ui/communication-view.js',
  './js/ui/remote-comm-view.js',
  './js/ui/info-sharing-view.js',
  './js/ui/notification-mission-view.js',
  './js/ui/missions-view.js',
  './js/ui/objectives-view.js',
  './js/ui/tactical-info-view.js',
  './js/ui/mission-awareness-view.js',
  './js/ui/override-view.js',
  './js/ui/atlas-view.js',
  './js/ui/visualizations.js',
  './js/ui/activity-manager.js',
  './js/ui/modal-manager.js',
  './js/ui/settings.js',
  './js/ui/statistics-ui.js',
  './js/utils/constants.js',
  './js/utils/helpers.js',
  './js/utils/performance.js',
];

const CACHEABLE_EXTENSIONS = /\.(html|css|js|json|png|svg|webp|woff2?)$/i;

function resolveScopedUrl(relPath) {
  return new URL(relPath, self.registration.scope).href;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const scopedUrls = STATIC_ASSETS.map((asset) => resolveScopedUrl(asset));
      const batchSize = 6;

      // Precache in bounded batches to avoid saturating mobile or local sockets
      for (let i = 0; i < scopedUrls.length; i += batchSize) {
        const batch = scopedUrls.slice(i, i + batchSize);
        await Promise.all(
          batch.map(async (url) => {
            try {
              const response = await fetch(new Request(url, { cache: 'reload' }));
              if (response && response.ok && response.type === 'basic') {
                await cache.put(url, response);
              }
            } catch {
              // Do not abort entire install on a single transient fetch error
            }
          })
        );
      }
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => name.startsWith(CACHE_PREFIX) && name !== STATIC_CACHE && name !== RUNTIME_CACHE)
          .map((oldName) => caches.delete(oldName))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const data = event.data;
  if (!data || typeof data !== 'object') return;

  if (data.type === 'SKIP_WAITING') {
    void self.skipWaiting();
  }
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const payload = event.notification?.data || {};
  const targetUrl = resolveScopedUrl('./index.html');

  event.waitUntil(
    (async () => {
      const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientsList) {
        if ('focus' in client) {
          await client.focus();
          client.postMessage({
            type: 'ARCANIS_NOTIFICATION_CLICK',
            notificationId: payload.notificationId || null,
            category: payload.category || null,
          });
          return;
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(targetUrl);
      }
    })()
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;

  // Never cache non-GET requests or non-http(s) protocols (e.g. blob:, data:, chrome-extension:)
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Privacy & Security Rule: Strictly bypass all external origins (never cache external AI/APIs)
  if (url.origin !== self.location.origin) return;

  // Navigation requests: Network-First with cached app shell -> offline.html fallback
  if (request.mode === 'navigate') {
    event.respondWith(handleNavigationRequest(request));
    return;
  }

  // Only cache recognized static same-origin asset types
  if (!CACHEABLE_EXTENSIONS.test(url.pathname)) return;

  event.respondWith(handleStaticAssetRequest(request));
});

async function handleNavigationRequest(request) {
  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
      const cache = await caches.open(RUNTIME_CACHE);
      void cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    const indexUrl = resolveScopedUrl('./index.html');
    const cachedIndex = await caches.match(indexUrl);
    if (cachedIndex) return cachedIndex;

    const offlineUrl = resolveScopedUrl('./offline.html');
    const cachedOffline = await caches.match(offlineUrl);
    if (cachedOffline) return cachedOffline;

    return new Response('ARCANIS Offline — Cached shell unavailable.', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }
}

async function handleStaticAssetRequest(request) {
  const cached = await caches.match(request);
  if (cached) {
    return cached;
  }

  try {
    const networkResponse = await fetch(request);
    if (networkResponse && networkResponse.ok && networkResponse.type === 'basic') {
      const cache = await caches.open(RUNTIME_CACHE);
      void cache.put(request, networkResponse.clone());
    }
    return networkResponse;
  } catch {
    return new Response('', { status: 504, statusText: 'Offline' });
  }
}
