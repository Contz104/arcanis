/**
 * ARCANIS — MediaPipe Tasks Vision ObjectDetector Provider (Phase 02 — Milestone 01)
 *
 * Free, open-source browser-local inference provider using:
 * - Runtime: MediaPipe Tasks Vision v0.10.14 (WASM + WebGL GPU delegate with CPU fallback)
 * - Model: EfficientDet-Lite0 (float16, COCO 80 categories, Apache 2.0)
 * - Privacy: 100% browser-local execution; camera frames are NEVER uploaded.
 * - Local-First Asset Check: probes ./assets/models/efficientdet_lite0.tflite first,
 *   then loads from official Google MediaPipe storage if online.
 */

import { DETECTION_MODEL_INFO, DETECTION_PROFILES } from '../utils/constants.js';

export class MediaPipeObjectProvider {
  /**
   * @param {{ runtimeLoader?: ((opts: object) => Promise<{ detector: object, backend: string }>) | null }} [options]
   */
  constructor(options = {}) {
    this.id = DETECTION_MODEL_INFO.id;
    this._runtimeLoader = typeof options.runtimeLoader === 'function' ? options.runtimeLoader : null;
    this._detector = null;
    this._backend = 'None';
    this._scoreThreshold = DETECTION_PROFILES.balanced.confidenceThreshold;
    this._maxResults = DETECTION_PROFILES.balanced.maxDetections;
  }

  getModelInfo() {
    return DETECTION_MODEL_INFO;
  }

  checkCompatibility(accel) {
    if (!accel?.wasm && !this._runtimeLoader) {
      return {
        compatible: false,
        reason: 'WebAssembly (WASM) is required to run MediaPipe Tasks Vision locally in the browser.',
      };
    }
    return { compatible: true };
  }

  async load(options = {}) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._applyOptionValues(options);

    if (this._detector) {
      await this.configure(options);
      return { backend: this._backend, loadMs: 0 };
    }

    if (this._runtimeLoader) {
      const loaded = await this._runtimeLoader({
        scoreThreshold: this._scoreThreshold,
        maxResults: this._maxResults,
      });
      if (!loaded || !loaded.detector) {
        throw new Error('Custom vision runtime loader did not return a detector instance.');
      }
      this._detector = loaded.detector;
      this._backend = loaded.backend || 'CPU';
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return { backend: this._backend, loadMs: Math.max(1, Math.round(t1 - t0)) };
    }

    // Check if optional local model file exists first; otherwise require online connection for official model CDN
    const modelPath = await this._resolveModelPath();
    if (!modelPath.isLocal && typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(
        'Cannot download MediaPipe EfficientDet-Lite0 model while offline and no local ./assets/models/efficientdet_lite0.tflite asset was found. Connect to the internet once to initialize.'
      );
    }

    const visionPkg = await import(DETECTION_MODEL_INFO.esmUrl);
    const { FilesetResolver, ObjectDetector } = visionPkg;
    if (!FilesetResolver || !ObjectDetector) {
      throw new Error('MediaPipe Tasks Vision bundle did not export FilesetResolver and ObjectDetector.');
    }

    const fileset = await FilesetResolver.forVisionTasks(DETECTION_MODEL_INFO.wasmUrl);

    // Attempt WebGL GPU delegate first, automatically falling back to CPU for older Android GPUs
    let lastErr = null;
    for (const delegate of ['GPU', 'CPU']) {
      try {
        this._detector = await ObjectDetector.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: modelPath.url,
            delegate,
          },
          runningMode: 'VIDEO',
          maxResults: this._maxResults,
          scoreThreshold: this._scoreThreshold,
        });
        this._backend = delegate === 'GPU' ? 'WebGL GPU' : 'WASM CPU';
        const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        return { backend: this._backend, loadMs: Math.max(1, Math.round(t1 - t0)) };
      } catch (err) {
        lastErr = err;
      }
    }

    throw lastErr || new Error('Unable to initialize MediaPipe ObjectDetector on GPU or CPU.');
  }

  async configure(options = {}) {
    this._applyOptionValues(options);
    if (this._detector && typeof this._detector.setOptions === 'function') {
      await this._detector.setOptions({
        maxResults: this._maxResults,
        scoreThreshold: this._scoreThreshold,
      });
    }
  }

  async detectVideo(videoElement, timestampMs) {
    if (!this._detector || typeof this._detector.detectForVideo !== 'function') {
      throw new Error('Object detection model is not loaded.');
    }
    return this._detector.detectForVideo(videoElement, timestampMs);
  }

  dispose() {
    if (this._detector && typeof this._detector.close === 'function') {
      try {
        this._detector.close();
      } catch {
        // Ignore teardown errors
      }
    }
    this._detector = null;
    this._backend = 'None';
  }

  _applyOptionValues(options = {}) {
    if (Number.isFinite(Number(options.scoreThreshold))) {
      this._scoreThreshold = Math.max(0.1, Math.min(0.95, Number(options.scoreThreshold)));
    }
    if (Number.isFinite(Number(options.maxResults))) {
      this._maxResults = Math.max(1, Math.min(20, Math.round(Number(options.maxResults))));
    }
  }

  async _resolveModelPath() {
    // Only probe optional local ./assets/models/ override when explicitly enabled,
    // avoiding browser HTTP 404 console errors on static GitHub Pages deployments.
    if (typeof window !== 'undefined' && window.ARCANIS_LOCAL_MODELS === true && typeof fetch === 'function') {
      try {
        const res = await fetch(DETECTION_MODEL_INFO.localModelPath, { method: 'HEAD' });
        if (res && res.ok) {
          return { isLocal: true, url: DETECTION_MODEL_INFO.localModelPath };
        }
      } catch {
        // Fall through to official Google MediaPipe CDN
      }
    }
    // Check if already cached offline in arcanis-models-v1 Cache API
    if (typeof caches !== 'undefined' && typeof caches.match === 'function') {
      try {
        const cached = await caches.match(DETECTION_MODEL_INFO.modelUrl);
        if (cached) return { isLocal: true, url: DETECTION_MODEL_INFO.modelUrl };
      } catch {
        // Ignore cache lookup failure
      }
    }
    return { isLocal: false, url: DETECTION_MODEL_INFO.modelUrl };
  }
}
