/**
 * ARCANIS — MediaPipe FaceLandmarker Provider (Phase 03 — Milestones 01 & 02)
 *
 * Uses free, open-source MediaPipe Tasks Vision v0.10.14 (`FaceLandmarker` +
 * `face_landmarker.task`, float16, Apache 2.0) running 100% locally in the browser
 * with automatic WebGL GPU -> WASM CPU delegate fallback.
 *
 * Detects up to 4 faces simultaneously with 478 facial landmarks and blendshapes.
 * Strictly non-biometric: never extracts or stores facial recognition embeddings.
 */

import { FACE_MODEL_INFO } from '../utils/constants.js';

export class MediaPipeFaceProvider {
  /**
   * @param {{ runtimeLoader?: ((opts: object) => Promise<{ landmarker: object, backend: string }>) | null }} [options]
   */
  constructor(options = {}) {
    this.id = FACE_MODEL_INFO.id;
    this._runtimeLoader = typeof options.runtimeLoader === 'function' ? options.runtimeLoader : null;
    this._landmarker = null;
    this._backend = 'None';
    this._numFaces = 4;
    this._minFaceDetectionConfidence = 0.5;
  }

  getModelInfo() {
    return FACE_MODEL_INFO;
  }

  isLoaded() {
    return Boolean(this._landmarker);
  }

  getBackend() {
    return this._backend;
  }

  async load(options = {}) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this._applyOptions(options);

    if (this._landmarker) {
      await this.configure(options);
      return { backend: this._backend, loadMs: 0 };
    }

    if (this._runtimeLoader) {
      const res = await this._runtimeLoader({
        numFaces: this._numFaces,
        minFaceDetectionConfidence: this._minFaceDetectionConfidence,
      });
      if (!res || !res.landmarker) {
        throw new Error('Custom face runtime loader did not return a landmarker instance.');
      }
      this._landmarker = res.landmarker;
      this._backend = res.backend || 'CPU';
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      return { backend: this._backend, loadMs: Math.max(1, Math.round(t1 - t0)) };
    }

    if (typeof WebAssembly !== 'object') {
      throw new Error('WebAssembly (WASM) is required for browser-local MediaPipe FaceLandmarker.');
    }

    const modelPath = await this._resolveModelPath();
    if (!modelPath.isLocal && typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error(
        'Cannot download MediaPipe face_landmarker.task while offline and no local ./assets/models/face_landmarker.task file was found.'
      );
    }

    const visionPkg = await import(FACE_MODEL_INFO.esmUrl);
    const { FilesetResolver, FaceLandmarker } = visionPkg;
    if (!FilesetResolver || !FaceLandmarker) {
      throw new Error('MediaPipe Tasks Vision bundle did not export FaceLandmarker.');
    }

    const fileset = await FilesetResolver.forVisionTasks(FACE_MODEL_INFO.wasmUrl);

    let lastErr = null;
    for (const delegate of ['GPU', 'CPU']) {
      try {
        this._landmarker = await FaceLandmarker.createFromOptions(fileset, {
          baseOptions: {
            modelAssetPath: modelPath.url,
            delegate,
          },
          runningMode: 'VIDEO',
          numFaces: this._numFaces,
          minFaceDetectionConfidence: this._minFaceDetectionConfidence,
          minFacePresenceConfidence: this._minFaceDetectionConfidence,
          minTrackingConfidence: 0.45,
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: false,
        });
        this._backend = delegate === 'GPU' ? 'WebGL GPU' : 'WASM CPU';
        const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        return { backend: this._backend, loadMs: Math.max(1, Math.round(t1 - t0)) };
      } catch (err) {
        lastErr = err;
      }
    }

    throw lastErr || new Error('Failed to initialize MediaPipe FaceLandmarker on GPU or CPU.');
  }

  async configure(options = {}) {
    this._applyOptions(options);
    if (this._landmarker && typeof this._landmarker.setOptions === 'function') {
      await this._landmarker.setOptions({
        numFaces: this._numFaces,
        minFaceDetectionConfidence: this._minFaceDetectionConfidence,
        minFacePresenceConfidence: this._minFaceDetectionConfidence,
      });
    }
  }

  async detectVideo(videoElement, timestampMs) {
    if (!this._landmarker || typeof this._landmarker.detectForVideo !== 'function') {
      throw new Error('Face landmarker model is not loaded.');
    }
    return this._landmarker.detectForVideo(videoElement, timestampMs);
  }

  dispose() {
    if (this._landmarker && typeof this._landmarker.close === 'function') {
      try {
        this._landmarker.close();
      } catch {
        // Ignore teardown errors
      }
    }
    this._landmarker = null;
    this._backend = 'None';
  }

  _applyOptions(options = {}) {
    if (Number.isFinite(Number(options.numFaces))) {
      this._numFaces = Math.max(1, Math.min(4, Math.round(Number(options.numFaces))));
    }
    if (Number.isFinite(Number(options.minFaceDetectionConfidence))) {
      this._minFaceDetectionConfidence = Math.max(0.2, Math.min(0.95, Number(options.minFaceDetectionConfidence)));
    }
  }

  async _resolveModelPath() {
    // Only probe optional local ./assets/models/ override when explicitly enabled,
    // avoiding browser HTTP 404 console errors on static GitHub Pages deployments.
    if (typeof window !== 'undefined' && window.ARCANIS_LOCAL_MODELS === true && typeof fetch === 'function') {
      try {
        const res = await fetch(FACE_MODEL_INFO.localModelPath, { method: 'HEAD' });
        if (res && res.ok) return { isLocal: true, url: FACE_MODEL_INFO.localModelPath };
      } catch {
        // Fall back to official Google MediaPipe storage
      }
    }
    if (typeof caches !== 'undefined' && typeof caches.match === 'function') {
      try {
        const cached = await caches.match(FACE_MODEL_INFO.modelUrl);
        if (cached) return { isLocal: true, url: FACE_MODEL_INFO.modelUrl };
      } catch {
        // Ignore cache lookup failure
      }
    }
    return { isLocal: false, url: FACE_MODEL_INFO.modelUrl };
  }
}
