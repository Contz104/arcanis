/**
 * ARCANIS — The Arcane Vision Engine
 * Capability Detection Service (Phase 01 — Milestone 04)
 *
 * Performs lightweight, non-invasive technical capability detection required
 * by ARCANIS without browser/hardware fingerprinting.
 * Reports exact states: SUPPORTED | LIMITED | UNSUPPORTED | UNKNOWN.
 */

import { CAPABILITY_STATES } from '../utils/constants.js';

export const MODULE_META = Object.freeze({
  name: 'CapabilityService',
  milestone: 'Phase 01 — Milestone 04',
  implemented: true,
});

export class CapabilityService {
  /**
   * Run all technical capability checks and return a structured report.
   * Note: Browser API support does not guarantee high real-time performance.
   */
  detectAll() {
    const capabilities = {
      webAssembly: this._checkWebAssembly(),
      webGL: this._checkWebGL(),
      webGPU: this._checkWebGPU(),
      cameraApi: this._checkCameraApi(),
      mediaDevices: this._checkMediaDevices(),
      canvas: this._checkCanvas(),
      workers: this._checkWorkers(),
      indexedDb: this._checkIndexedDb(),
      online: this._checkOnlineStatus(),
    };

    const states = Object.values(capabilities).map((c) => c.state);
    const supported = states.filter((s) => s === CAPABILITY_STATES.SUPPORTED).length;
    const limited = states.filter((s) => s === CAPABILITY_STATES.LIMITED).length;
    const unsupported = states.filter((s) => s === CAPABILITY_STATES.UNSUPPORTED).length;

    const summary = `${supported} Supported · ${limited} Limited · ${unsupported} Unsupported (support does not guarantee performance)`;

    return {
      capabilities,
      counts: { supported, limited, unsupported, total: states.length },
      summary,
      detectedAt: new Date().toISOString(),
    };
  }

  _checkWebAssembly() {
    const ok = typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function';
    return {
      id: 'webAssembly',
      label: 'WebAssembly',
      state: ok ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.UNSUPPORTED,
      detail: ok ? 'WASM runtime API available' : 'WebAssembly unavailable',
    };
  }

  _checkWebGL() {
    if (typeof document === 'undefined') {
      return {
        id: 'webGL',
        label: 'WebGL',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'DOM unavailable in current environment',
      };
    }

    try {
      const canvas = document.createElement('canvas');
      const gl2 = canvas.getContext('webgl2');
      if (gl2) {
        return {
          id: 'webGL',
          label: 'WebGL',
          state: CAPABILITY_STATES.SUPPORTED,
          detail: 'WebGL2 context available',
        };
      }
      const gl1 = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (gl1) {
        return {
          id: 'webGL',
          label: 'WebGL',
          state: CAPABILITY_STATES.LIMITED,
          detail: 'WebGL1 only (WebGL2 unavailable)',
        };
      }
      return {
        id: 'webGL',
        label: 'WebGL',
        state: CAPABILITY_STATES.UNSUPPORTED,
        detail: 'WebGL context unavailable',
      };
    } catch {
      return {
        id: 'webGL',
        label: 'WebGL',
        state: CAPABILITY_STATES.UNSUPPORTED,
        detail: 'WebGL initialization blocked',
      };
    }
  }

  _checkWebGPU() {
    if (typeof navigator === 'undefined') {
      return {
        id: 'webGPU',
        label: 'WebGPU',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'Navigator unavailable',
      };
    }

    const ok = 'gpu' in navigator && Boolean(navigator.gpu);
    return {
      id: 'webGPU',
      label: 'WebGPU',
      state: ok ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.UNSUPPORTED,
      detail: ok ? 'navigator.gpu exposed' : 'WebGPU not exposed by browser',
    };
  }

  _checkMediaDevices() {
    if (typeof navigator === 'undefined') {
      return {
        id: 'mediaDevices',
        label: 'MediaDevices',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'Navigator unavailable',
      };
    }

    const ok = Boolean(navigator.mediaDevices);
    return {
      id: 'mediaDevices',
      label: 'MediaDevices',
      state: ok ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.UNSUPPORTED,
      detail: ok ? 'navigator.mediaDevices available' : 'MediaDevices unavailable',
    };
  }

  _checkCameraApi() {
    if (typeof navigator === 'undefined') {
      return {
        id: 'cameraApi',
        label: 'Camera API',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'Navigator unavailable',
      };
    }

    const hasApi = Boolean(navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function');
    const secure = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;

    if (hasApi && secure) {
      return {
        id: 'cameraApi',
        label: 'Camera API',
        state: CAPABILITY_STATES.SUPPORTED,
        detail: 'getUserMedia available on secure origin',
      };
    }

    if (hasApi && !secure) {
      return {
        id: 'cameraApi',
        label: 'Camera API',
        state: CAPABILITY_STATES.LIMITED,
        detail: 'API present but requires HTTPS / localhost',
      };
    }

    return {
      id: 'cameraApi',
      label: 'Camera API',
      state: CAPABILITY_STATES.UNSUPPORTED,
      detail: 'getUserMedia unavailable',
    };
  }

  _checkCanvas() {
    if (typeof document === 'undefined') {
      return {
        id: 'canvas',
        label: 'Canvas 2D',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'DOM unavailable in current environment',
      };
    }

    try {
      const canvas = document.createElement('canvas');
      const ok = Boolean(canvas && typeof canvas.getContext === 'function' && canvas.getContext('2d'));
      return {
        id: 'canvas',
        label: 'Canvas 2D',
        state: ok ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.UNSUPPORTED,
        detail: ok ? 'HTML5 Canvas 2D available' : 'Canvas 2D unavailable',
      };
    } catch {
      return {
        id: 'canvas',
        label: 'Canvas 2D',
        state: CAPABILITY_STATES.UNSUPPORTED,
        detail: 'Canvas 2D check failed',
      };
    }
  }

  _checkWorkers() {
    const ok = typeof Worker === 'function';
    return {
      id: 'workers',
      label: 'Web Workers',
      state: ok ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.UNSUPPORTED,
      detail: ok ? 'Background Worker API available' : 'Web Workers unavailable',
    };
  }

  _checkIndexedDb() {
    if (typeof window === 'undefined') {
      return {
        id: 'indexedDb',
        label: 'IndexedDB',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'Window unavailable',
      };
    }

    const ok = 'indexedDB' in window && Boolean(window.indexedDB);
    return {
      id: 'indexedDb',
      label: 'IndexedDB',
      state: ok ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.UNSUPPORTED,
      detail: ok ? 'IndexedDB storage API available' : 'IndexedDB unavailable',
    };
  }

  _checkOnlineStatus() {
    if (typeof navigator === 'undefined' || typeof navigator.onLine !== 'boolean') {
      return {
        id: 'online',
        label: 'Online Status',
        state: CAPABILITY_STATES.UNKNOWN,
        detail: 'Connectivity state unknown',
      };
    }

    return {
      id: 'online',
      label: 'Online Status',
      state: navigator.onLine ? CAPABILITY_STATES.SUPPORTED : CAPABILITY_STATES.LIMITED,
      detail: navigator.onLine ? 'Browser reports online' : 'Browser reports offline (local mode only)',
    };
  }
}
