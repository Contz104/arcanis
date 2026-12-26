/**
 * ARCANIS — Phase 01 Milestone 01 Automated Verification Suite
 * Covers functional tests, error isolation, privacy zero-prompt invariant,
 * sanitization security, device profile heuristics, capability checks,
 * Service Worker asset integrity (HTTP 200), and DOM ID alignment.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const PORT = Number(process.env.ARCANIS_TEST_PORT || 8125);
const BASE_URL = `http://127.0.0.1:${PORT}/`;

const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

const constants = await imp('src/utils/constants.js');
const { sanitizeText, containsUnsafeScript, validateSafePayload } = await imp('src/utils/sanitize.js');
const { EventBus } = await imp('src/core/event-bus.js');
const { StateStore } = await imp('src/core/state-store.js');
const { detectDeviceProfile } = await imp('src/core/device-profile.js');
const { detectSystemCapabilities } = await imp('src/core/system-capabilities.js');
const { ArcanisApp } = await imp('src/core/app.js');

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    console.log(`  PASS  ${name}`);
    passed += 1;
  } catch (err) {
    console.error(`  FAIL  ${name}\n        ${err?.stack || err}`);
    failed += 1;
  }
}

console.log('\n=== ARCANIS Phase 01 · Milestone 01 Verification ===\n');

await test('01. Official project identity, 7 phases / 30 milestones & core pipeline constants', () => {
  assert.equal(constants.APP_INFO.NAME, 'ARCANIS');
  assert.equal(constants.APP_INFO.DEVELOPER, 'Starless Studio');
  assert.equal(constants.APP_INFO.VERSION, '2.0.0-alpha.1');
  assert.deepEqual(constants.CORE_PIPELINE, [
    'CAMERA',
    'DETECTION',
    'TRACKING',
    'ANALYSIS',
    'DASHBOARD',
    'SYNCHRONIZATION',
  ]);
  assert.equal(constants.ROADMAP_PHASES.length, 7);
  const totalMilestones = constants.ROADMAP_PHASES.reduce((sum, p) => sum + p.milestones.length, 0);
  assert.equal(totalMilestones, 30);
});

await test('02. EventBus pub/sub, once, unsubscribe & isolated listener error handling', () => {
  const bus = new EventBus();
  const seen = [];
  const unsub = bus.on('ping', (v) => seen.push(v));
  bus.on('ping', () => { throw new Error('Intentional faulty listener'); });
  bus.once('ping', (v) => seen.push(`once:${v}`));

  bus.emit('ping', 1);
  bus.emit('ping', 2);
  unsub();
  bus.emit('ping', 3);

  assert.deepEqual(seen, [1, 'once:1', 2]);
});

await test('03. StateStore immutability, subscriber notification & unknown-slice rejection', () => {
  const bus = new EventBus();
  const store = new StateStore(bus);
  const events = [];
  store.subscribe((_, slice) => events.push(slice));

  store.updateSlice('app', { status: 'READY' });
  assert.equal(store.getSlice('app').status, 'READY');
  assert.deepEqual(events, ['app']);
  assert.throws(() => store.updateSlice('nonexistent', {}), /Unknown state slice/);
});

await test('04. Sanitization & security guard rejects scripts, secrets & prototype pollution', () => {
  assert.equal(sanitizeText('<b>Hello</b>\u0007'), 'bHello/b');
  assert.equal(containsUnsafeScript('<script>alert(1)</script>'), true);
  assert.equal(containsUnsafeScript('javascript:void(0)'), true);
  assert.equal(validateSafePayload({ ok: true, label: 'person', confidence: 0.91 }).valid, true);
  assert.equal(validateSafePayload({ apiKey: 'leaked' }).valid, false);
  assert.equal(validateSafePayload({ note: '<script>evil()</script>' }).valid, false);
  assert.equal(validateSafePayload(JSON.parse('{"__proto__":{"polluted":true}}')).valid, false);
});

await test('05. DeviceProfile distinguishes Desktop (Windows Chrome) vs Android Smartphone accurately', () => {
  const winDesktop = detectDeviceProfile({
    navigator: {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      hardwareConcurrency: 12,
      maxTouchPoints: 0,
    },
    window: { innerWidth: 1920, innerHeight: 1080 },
  });
  assert.equal(winDesktop.role, 'Desktop');
  assert.equal(winDesktop.platform, 'Windows');
  assert.equal(winDesktop.browser, 'Google Chrome');
  assert.equal(winDesktop.recommendedProfileId, 'quality');

  const androidPhone = detectDeviceProfile({
    navigator: {
      userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
      hardwareConcurrency: 4,
      maxTouchPoints: 5,
    },
    window: { innerWidth: 412, innerHeight: 915 },
  });
  assert.equal(androidPhone.role, 'Smartphone');
  assert.equal(androidPhone.platform, 'Android');
  assert.equal(androidPhone.touchSupported, true);
  assert.equal(androidPhone.recommendedProfileId, 'performance');
});

await test('06. PrivacyGuard never calls getUserMedia() during passive permission inspection', async () => {
  let getUserMediaCalled = false;
  const app = new ArcanisApp({ registerSw: false });
  await app.init();

  const res = await app.privacyGuard.inspectCameraPermission({
    navigator: {
      mediaDevices: {
        getUserMedia: () => {
          getUserMediaCalled = true;
          throw new Error('getUserMedia must NEVER be called automatically!');
        },
      },
      permissions: {
        query: async () => ({ state: 'prompt' }),
      },
    },
  });

  assert.equal(getUserMediaCalled, false);
  assert.equal(res.cameraPermission, 'prompt');
  assert.equal(res.cameraActive, false);
  assert.equal(res.biometricRecognition, false);
  assert.equal(res.autoActivationBlocked, true);
});

await test('07. ArcanisApp bootstrap registers 14 module contracts with honest status counts', async () => {
  const app = new ArcanisApp({ registerSw: false });
  await app.init();

  const state = app.stateStore.getState();
  assert.equal(state.app.status, 'READY');
  assert.equal(state.modules.summary.total, 14);
  assert.equal(state.modules.summary.implemented, 3); // core-app, privacy-guard, foundation-shell
  assert.equal(state.modules.summary.notImplemented, 11);
  assert.equal(state.camera.implemented, false);
  assert.equal(state.detection.implemented, false);

  const caps = detectSystemCapabilities();
  assert.equal(caps.totalCount, 11);
});

await test('08. FoundationShell DOM IDs match index.html 100%', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const shellJs = fs.readFileSync(path.join(ROOT, 'src/dashboard/foundation-shell.js'), 'utf8');
  const ids = new Set([...shellJs.matchAll(/\$\('([^']+)'\)/g)].map((m) => m[1]));
  assert.ok(ids.size >= 15, `Expected >=15 DOM IDs, got ${ids.size}`);
  for (const id of ids) {
    assert.ok(html.includes(`id="${id}"`), `Missing id="${id}" in index.html`);
  }
});

await test('09. Manifest & Service Worker v2-m01 static assets (32 files) all return HTTP 200', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  assert.equal(manifest.short_name, 'ARCANIS');
  assert.equal(manifest.theme_color, '#0B0B16');

  const swSrc = fs.readFileSync(path.join(ROOT, 'service-worker.js'), 'utf8');
  assert.match(swSrc, /CACHE_VERSION\s*=\s*'v2-m01'/);
  const match = swSrc.match(/const STATIC_ASSETS = \[([\s\S]*?)\];/);
  assert.ok(match, 'STATIC_ASSETS array not found');
  const assets = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.equal(assets.length, 32, `Expected 32 SW assets, got ${assets.length}`);

  for (const rel of assets) {
    const res = await fetch(new URL(rel, BASE_URL).href);
    await res.arrayBuffer();
    assert.equal(res.status, 200, `Asset failed HTTP 200: ${rel} (${res.status})`);
  }
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
process.exit(failed > 0 ? 1 : 0);
