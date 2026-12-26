/**
 * ARCANIS — Read-Only Browser & Vision Capability Inspector
 * Phase 01 — Milestone 01
 *
 * Probes Web APIs required for Computer Vision, Tracking, Storage, PWA, and
 * Device Synchronization without ever prompting for hardware permissions.
 */

function probeCanvas2D(doc) {
  try {
    if (!doc || typeof doc.createElement !== 'function') return false;
    const c = doc.createElement('canvas');
    return Boolean(c && typeof c.getContext === 'function' && c.getContext('2d'));
  } catch {
    return false;
  }
}

function probeWebGL(doc) {
  try {
    if (!doc || typeof doc.createElement !== 'function') return false;
    const c = doc.createElement('canvas');
    return Boolean(c && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch {
    return false;
  }
}

function probeLocalStorage(win) {
  try {
    if (!win || !win.localStorage) return false;
    const k = '__arcanis_cap_probe__';
    win.localStorage.setItem(k, '1');
    win.localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

export function detectSystemCapabilities(env = {}) {
  const win = env.window ?? (typeof window !== 'undefined' ? window : null);
  const nav = env.navigator ?? (typeof navigator !== 'undefined' ? navigator : null);
  const doc = env.document ?? (typeof document !== 'undefined' ? document : null);

  const items = {
    secureContext: {
      label: 'HTTPS / Secure Context',
      supported: Boolean(win?.isSecureContext),
      requiredFor: 'WebRTC Camera & Service Worker',
    },
    cameraApi: {
      label: 'Camera API (getUserMedia)',
      supported: Boolean(nav?.mediaDevices && typeof nav.mediaDevices.getUserMedia === 'function'),
      requiredFor: 'Desktop & Smartphone Camera Feeds',
    },
    canvas2d: {
      label: 'HTML5 Canvas 2D',
      supported: probeCanvas2D(doc),
      requiredFor: 'Detection Overlays & Charts',
    },
    webgl: {
      label: 'WebGL / GPU Context',
      supported: probeWebGL(doc),
      requiredFor: 'Accelerated Vision Model Inference',
    },
    webAssembly: {
      label: 'WebAssembly (WASM)',
      supported: typeof WebAssembly === 'object',
      requiredFor: 'MediaPipe / ONNX Local Models',
    },
    webrtc: {
      label: 'WebRTC & DataChannel',
      supported: Boolean(win && typeof win.RTCPeerConnection === 'function'),
      requiredFor: 'Device Sync & Optional Live Stream',
    },
    webSocket: {
      label: 'WebSocket Client API',
      supported: Boolean((win && typeof win.WebSocket === 'function') || typeof WebSocket === 'function'),
      requiredFor: 'Signaling Adapter (Phase 06)',
    },
    indexedDb: {
      label: 'IndexedDB Local Database',
      supported: Boolean(win && 'indexedDB' in win),
      requiredFor: 'Detection Records & Session History',
    },
    localStorage: {
      label: 'LocalStorage Preferences',
      supported: probeLocalStorage(win),
      requiredFor: 'Lightweight UI & Profile Preferences',
    },
    serviceWorker: {
      label: 'Service Worker (PWA)',
      supported: Boolean(nav && 'serviceWorker' in nav),
      requiredFor: 'Offline Shell & PWA Installability',
    },
    permissionsApi: {
      label: 'Permissions API',
      supported: Boolean(nav?.permissions && typeof nav.permissions.query === 'function'),
      requiredFor: 'Passive Camera Permission Inspection',
    },
  };

  const keys = Object.keys(items);
  const supportedCount = keys.filter((k) => items[k].supported).length;

  return {
    checked: true,
    checkedAt: new Date().toISOString(),
    supportedCount,
    totalCount: keys.length,
    items,
  };
}
