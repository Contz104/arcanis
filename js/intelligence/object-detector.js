/**
 * ARCANIS — The Arcane Vision Engine
 * Object Detection Engine (Phase 02 — Milestone 02)
 *
 * Uses free, open-source MediaPipe Tasks Vision (ObjectDetector + EfficientDet-Lite0
 * COCO 80-category model) running locally in the browser with automatic GPU -> CPU
 * delegate fallback. Strictly zero paid APIs and zero biometric identification.
 */

import {
  PROCESSING_METHODS,
  PROVIDER_STATUSES,
  RECOGNITION_MODEL_INFO,
  RECOGNITION_PROFILES,
  SERVICE_STATUS,
} from '../utils/constants.js';
import { ObjectClassifier } from './object-classifier.js';

export const MODULE_META = Object.freeze({
  name: 'ObjectDetectionEngine',
  milestone: 'Phase 02 — Milestone 02',
  implemented: true,
});

export function getRecognitionProfile(profileId) {
  return RECOGNITION_PROFILES[profileId] || RECOGNITION_PROFILES.balanced;
}

export class ObjectDetectionEngine {
  /**
   * @param {{
   *   providerManager?: import('../services/ai-provider-service.js').AIProviderManager | null,
   *   localProcessingEngine?: import('./local-processing-engine.js').LocalProcessingEngine | null,
   *   detectorLoader?: ((options: object) => Promise<object>) | null,
   * }} [deps]
   */
  constructor({ providerManager = null, localProcessingEngine = null, detectorLoader = null } = {}) {
    this.providerManager = providerManager;
    this.localProcessingEngine = localProcessingEngine;
    this._customLoader = detectorLoader;

    this.classifier = new ObjectClassifier();
    this._detector = null;
    this._runningMode = 'IMAGE';
    this._profile = RECOGNITION_PROFILES.balanced;
    this._delegateUsed = null;
    this._loadingPromise = null;
    this._modelStatus = SERVICE_STATUS.UNAVAILABLE;
    this._lastError = null;
    this._recognitionCounter = 0;
  }

  isModelReady() {
    return Boolean(this._detector && this._modelStatus === SERVICE_STATUS.READY);
  }

  getModelStatus() {
    return {
      status: this._modelStatus,
      delegate: this._delegateUsed,
      runningMode: this._runningMode,
      profile: this._profile,
      modelInfo: RECOGNITION_MODEL_INFO,
      error: this._lastError,
    };
  }

  /**
   * Lazily initialize the single shared MediaPipe ObjectDetector instance.
   * Safe against concurrent calls and handles load failures cleanly.
   * @param {{ runningMode?: 'IMAGE' | 'VIDEO', profileId?: string }} [options]
   */
  async initModel({ runningMode = 'IMAGE', profileId = null } = {}) {
    if (profileId) {
      this._profile = getRecognitionProfile(profileId);
    }

    if (this._detector) {
      await this.configure({ runningMode, profileId: this._profile.id });
      return { ok: true, status: this.getModelStatus() };
    }

    if (this._loadingPromise) {
      return this._loadingPromise;
    }

    this._modelStatus = SERVICE_STATUS.INITIALIZING;
    this._lastError = null;

    this._loadingPromise = (async () => {
      try {
        if (typeof this._customLoader === 'function') {
          const loaded = await this._customLoader({
            runningMode,
            maxResults: this._profile.maxResults,
            scoreThreshold: this._profile.scoreThreshold,
          });
          this._detector = loaded.detector;
          this._delegateUsed = loaded.delegate || 'CUSTOM';
          this._runningMode = runningMode;
        } else {
          await this._loadMediaPipeDetector(runningMode);
        }

        this._modelStatus = SERVICE_STATUS.READY;
        this._syncProviderAvailability(true, null);

        if (this.localProcessingEngine) {
          this.localProcessingEngine.registerVisionTask('object-detection', async (frame) =>
            this.detectImage(frame, { inputType: 'pipeline-frame' })
          );
        }

        return { ok: true, status: this.getModelStatus() };
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'Unable to load MediaPipe Object Detection model.';
        this._modelStatus = SERVICE_STATUS.ERROR;
        this._lastError = message;
        this._detector = null;
        this._syncProviderAvailability(false, message);
        return { ok: false, error: message, status: this.getModelStatus() };
      } finally {
        this._loadingPromise = null;
      }
    })();

    return this._loadingPromise;
  }

  /**
   * Update active profile or running mode ('IMAGE' vs 'VIDEO') on the single instance.
   * @param {{ runningMode?: 'IMAGE' | 'VIDEO', profileId?: string }} options
   */
  async configure({ runningMode = null, profileId = null } = {}) {
    const nextProfile = profileId ? getRecognitionProfile(profileId) : this._profile;
    const nextMode = runningMode || this._runningMode;

    const changed =
      nextProfile.id !== this._profile.id || nextMode !== this._runningMode;

    this._profile = nextProfile;

    if (!this._detector || !changed) {
      this._runningMode = nextMode;
      return;
    }

    if (typeof this._detector.setOptions === 'function') {
      await this._detector.setOptions({
        runningMode: nextMode,
        maxResults: this._profile.maxResults,
        scoreThreshold: this._profile.scoreThreshold,
      });
    }
    this._runningMode = nextMode;
  }

  /**
   * Run object detection on a static image (HTMLImageElement, HTMLCanvasElement, ImageBitmap).
   * @param {HTMLImageElement | HTMLCanvasElement | ImageBitmap} imageSource
   * @param {{ inputType?: string, profileId?: string }} [options]
   */
  async detectImage(imageSource, options = {}) {
    const dims = this._extractDimensions(imageSource);
    if (!dims) {
      throw new Error('Invalid or unsupported image input (dimensions could not be read).');
    }

    if (!this.isModelReady()) {
      const initRes = await this.initModel({ runningMode: 'IMAGE', profileId: options.profileId });
      if (!initRes.ok) {
        throw new Error(initRes.error || 'Object detection model failed to load.');
      }
    } else {
      await this.configure({ runningMode: 'IMAGE', profileId: options.profileId });
    }

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rawResult = await this._detector.detect(imageSource);
    const durationMs = this._elapsed(start);

    return this._buildMetadataResult({
      rawDetections: rawResult?.detections || [],
      imageDimensions: dims,
      inputType: options.inputType || 'image-upload',
      durationMs,
    });
  }

  /**
   * Run object detection on a live HTMLVideoElement frame.
   * @param {HTMLVideoElement} videoElement
   * @param {{ timestampMs?: number, profileId?: string }} [options]
   */
  async detectVideoFrame(videoElement, options = {}) {
    const dims = this._extractDimensions(videoElement);
    if (!dims) {
      throw new Error('Live camera frame is not ready (video dimensions are 0×0).');
    }

    if (!this.isModelReady()) {
      const initRes = await this.initModel({ runningMode: 'VIDEO', profileId: options.profileId });
      if (!initRes.ok) {
        throw new Error(initRes.error || 'Object detection model failed to load.');
      }
    } else {
      await this.configure({ runningMode: 'VIDEO', profileId: options.profileId });
    }

    const nowMs =
      typeof options.timestampMs === 'number'
        ? options.timestampMs
        : typeof performance !== 'undefined'
          ? Math.round(performance.now())
          : Date.now();

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const rawResult = await this._detector.detectForVideo(videoElement, nowMs);
    const durationMs = this._elapsed(start);

    return this._buildMetadataResult({
      rawDetections: rawResult?.detections || [],
      imageDimensions: dims,
      inputType: 'live-camera',
      durationMs,
    });
  }

  /**
   * Release detector resources cleanly if requested.
   */
  dispose() {
    if (this._detector && typeof this._detector.close === 'function') {
      try {
        this._detector.close();
      } catch {
        // Ignore close errors
      }
    }
    this._detector = null;
    this._modelStatus = SERVICE_STATUS.UNAVAILABLE;
    this._delegateUsed = null;
  }

  async _loadMediaPipeDetector(runningMode) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Cannot download MediaPipe object detection model while offline. Connect once to initialize.');
    }

    const visionPkg = await import(RECOGNITION_MODEL_INFO.esmUrl);
    const { FilesetResolver, ObjectDetector } = visionPkg;
    if (!FilesetResolver || !ObjectDetector) {
      throw new Error('MediaPipe Tasks Vision module did not expose ObjectDetector.');
    }

    const filesetResolver = await FilesetResolver.forVisionTasks(RECOGNITION_MODEL_INFO.wasmUrl);

    // Attempt GPU delegate first, then fall back cleanly to CPU delegate for weaker Android GPUs
    for (const delegate of ['GPU', 'CPU']) {
      try {
        this._detector = await ObjectDetector.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: RECOGNITION_MODEL_INFO.modelUrl,
            delegate,
          },
          runningMode,
          maxResults: this._profile.maxResults,
          scoreThreshold: this._profile.scoreThreshold,
        });
        this._delegateUsed = delegate;
        this._runningMode = runningMode;
        return;
      } catch (err) {
        if (delegate === 'CPU') {
          throw err;
        }
      }
    }
  }

  _buildMetadataResult({ rawDetections, imageDimensions, inputType, durationMs }) {
    const timestamp = new Date().toISOString();
    const recognitionId = `rec-${Date.now()}-${++this._recognitionCounter}`;
    const objects = this.classifier.classifyDetections(rawDetections, imageDimensions, {
      maxObjects: this._profile.maxResults,
      timestamp,
    });
    const categories = this.classifier.summarizeCategories(objects);

    return Object.freeze({
      recognitionId,
      timestamp,
      inputType,
      imageDimensions,
      processingDurationMs: durationMs,
      profileId: this._profile.id,
      model: {
        name: RECOGNITION_MODEL_INFO.name,
        version: RECOGNITION_MODEL_INFO.version,
        library: RECOGNITION_MODEL_INFO.library,
        categorySet: RECOGNITION_MODEL_INFO.categorySet,
        delegate: this._delegateUsed || 'LOCAL',
        processingMethod: PROCESSING_METHODS.LOCAL_AI,
      },
      objectCount: objects.length,
      categories,
      objects,
      summary:
        objects.length > 0
          ? `Detected ${objects.length} object(s) across ${categories.length} category(ies) in ${durationMs}ms.`
          : `No supported COCO object categories detected in frame (${durationMs}ms).`,
    });
  }

  _extractDimensions(source) {
    if (!source || typeof source !== 'object') return null;
    const width = Number(source.videoWidth || source.naturalWidth || source.width || 0);
    const height = Number(source.videoHeight || source.naturalHeight || source.height || 0);
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      return null;
    }
    return { width, height };
  }

  _syncProviderAvailability(ready, errorMessage) {
    if (!this.providerManager) return;
    const provider = this.providerManager.getProvider('mediapipe-local');
    if (!provider) return;
    provider.status = ready ? PROVIDER_STATUSES.AVAILABLE : PROVIDER_STATUSES.ERROR;
    provider.initialized = ready;
    provider.error = errorMessage;
    provider.execute = ready ? (task) => this.detectImage(task.input) : null;
  }

  _elapsed(start) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return Number(Math.max(0, now - start).toFixed(1));
  }
}
