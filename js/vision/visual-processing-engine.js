/**
 * ARCANIS — The Arcane Vision Engine
 * Modular Visual Processing Engine (Phase 03 — Milestone 01)
 *
 * UI-independent Canvas 2D & pixel-buffer image processing pipeline uniting:
 * - Optional Noise Reduction & Sharpening (VisualClarity)
 * - Brightness, Contrast, Saturation, Gamma, Exposure, Temperature (ImageEnhancer)
 * - Standard & ARCANIS Color Filters (ColorFilterEngine)
 * - 3×3 Sobel Edge Detection (EdgeDetector)
 *
 * Preserves the original source input untouched and exposes a clean interface
 * for other ARCANIS modules to consume processed frames when needed.
 */

import {
  DEFAULT_PERCEPTION_SETTINGS,
  PERCEPTION_FILTERS,
  PERCEPTION_PERFORMANCE_PROFILES,
  PERCEPTION_PRESETS,
} from '../utils/constants.js';
import { applyImageEnhancements } from './image-enhancer.js';
import { applyColorFilter } from './color-filter-engine.js';
import { applySobelEdgeDetection } from './edge-detector.js';
import { applyBoxDenoise, applySharpening } from './visual-clarity.js';

export const MODULE_META = Object.freeze({
  name: 'VisualProcessingEngine',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

const VALID_FILTER_IDS = new Set(PERCEPTION_FILTERS.map((f) => f.id));
const VALID_PRESET_IDS = new Set(Object.keys(PERCEPTION_PRESETS));

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Strictly validate and clamp visual processing settings so extreme or
 * corrupted values can never break image buffers or the interface.
 * @param {unknown} raw
 */
export function validatePerceptionSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const tint = src.customTint && typeof src.customTint === 'object' ? src.customTint : {};

  return {
    presetId: VALID_PRESET_IDS.has(src.presetId) ? src.presetId : DEFAULT_PERCEPTION_SETTINGS.presetId,
    brightness: Math.round(clampNum(src.brightness, -100, 100, DEFAULT_PERCEPTION_SETTINGS.brightness)),
    contrast: Math.round(clampNum(src.contrast, -100, 100, DEFAULT_PERCEPTION_SETTINGS.contrast)),
    saturation: Math.round(clampNum(src.saturation, -100, 100, DEFAULT_PERCEPTION_SETTINGS.saturation)),
    gamma: Number(clampNum(src.gamma, 0.5, 2.2, DEFAULT_PERCEPTION_SETTINGS.gamma).toFixed(2)),
    exposure: Number(clampNum(src.exposure, -1.5, 1.5, DEFAULT_PERCEPTION_SETTINGS.exposure).toFixed(2)),
    temperature: Math.round(clampNum(src.temperature, -100, 100, DEFAULT_PERCEPTION_SETTINGS.temperature)),
    sharpness: Math.round(clampNum(src.sharpness, 0, 100, DEFAULT_PERCEPTION_SETTINGS.sharpness)),
    noiseReduction: typeof src.noiseReduction === 'boolean' ? src.noiseReduction : false,
    filterId: VALID_FILTER_IDS.has(src.filterId) ? src.filterId : 'none',
    filterIntensity: Math.round(clampNum(src.filterIntensity, 0, 100, DEFAULT_PERCEPTION_SETTINGS.filterIntensity)),
    customTint: {
      r: Math.round(clampNum(tint.r, -100, 100, 0)),
      g: Math.round(clampNum(tint.g, -100, 100, 0)),
      b: Math.round(clampNum(tint.b, -100, 100, 0)),
    },
    edgeDetectionEnabled: typeof src.edgeDetectionEnabled === 'boolean' ? src.edgeDetectionEnabled : false,
    edgeIntensity: Math.round(clampNum(src.edgeIntensity, 0, 100, DEFAULT_PERCEPTION_SETTINGS.edgeIntensity)),
  };
}

export function getPerceptionPerformanceProfile(modeId) {
  return PERCEPTION_PERFORMANCE_PROFILES[modeId] || PERCEPTION_PERFORMANCE_PROFILES.balanced;
}

export class VisualProcessingEngine {
  constructor() {
    this._scratchCanvas = null;
    this._scratchCtx = null;
    this._lastProcessedMeta = null;
  }

  /**
   * Process a raw ImageData-like object (`{ data, width, height }`) without mutating the caller's original buffer.
   * Returns `{ data, width, height, durationMs }`.
   * @param {{ data: Uint8ClampedArray, width: number, height: number }} sourceImageData
   * @param {object} rawSettings
   */
  processImageData(sourceImageData, rawSettings = {}) {
    if (
      !sourceImageData ||
      !sourceImageData.data ||
      !(sourceImageData.width > 0) ||
      !(sourceImageData.height > 0)
    ) {
      throw new Error('VisualProcessingEngine received invalid ImageData input.');
    }

    const start = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const settings = validatePerceptionSettings(rawSettings);
    const width = Math.floor(sourceImageData.width);
    const height = Math.floor(sourceImageData.height);

    // Clone source buffer so the original input is ALWAYS preserved untouched
    const output = new Uint8ClampedArray(sourceImageData.data);

    // Stage 1: Optional lightweight noise reduction
    if (settings.noiseReduction) {
      applyBoxDenoise(output, width, height);
    }

    // Stage 2: Brightness, Contrast, Saturation, Gamma, Exposure, Temperature
    applyImageEnhancements(output, settings);

    // Stage 3: Configurable Sharpening
    if (settings.sharpness > 0) {
      applySharpening(output, width, height, settings.sharpness);
    }

    // Stage 4: Standard & ARCANIS Color Filters
    applyColorFilter(output, {
      filterId: settings.filterId,
      filterIntensity: settings.filterIntensity,
      customTint: settings.customTint,
    });

    // Stage 5: Optional Sobel Edge Detection
    if (settings.edgeDetectionEnabled) {
      applySobelEdgeDetection(output, width, height, {
        enabled: true,
        intensity: settings.edgeIntensity,
      });
    }

    const end = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const durationMs = Number(Math.max(0, end - start).toFixed(1));

    this._lastProcessedMeta = {
      width,
      height,
      durationMs,
      filterId: settings.filterId,
      presetId: settings.presetId,
      edgeDetectionEnabled: settings.edgeDetectionEnabled,
      timestamp: new Date().toISOString(),
    };

    return {
      data: output,
      width,
      height,
      durationMs,
      settings,
    };
  }

  /**
   * Process an HTMLVideoElement or HTMLImageElement onto a target Canvas 2D with
   * automatic mobile-friendly resolution capping and optional front-camera mirroring.
   * @param {HTMLVideoElement | HTMLImageElement | HTMLCanvasElement} source
   * @param {HTMLCanvasElement} targetCanvas
   * @param {object} rawSettings
   * @param {{ maxDimension?: number, mirrored?: boolean }} [options]
   */
  processSourceToCanvas(source, targetCanvas, rawSettings = {}, options = {}) {
    if (!source || !targetCanvas) {
      throw new Error('Both source media and target canvas are required.');
    }

    const srcW = Number(source.videoWidth || source.naturalWidth || source.width || 0);
    const srcH = Number(source.videoHeight || source.naturalHeight || source.height || 0);
    if (!srcW || !srcH) {
      throw new Error('Source media has zero dimensions and cannot be processed yet.');
    }

    const maxDim = Math.max(120, Number(options.maxDimension || 720));
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const outW = Math.max(4, Math.round(srcW * scale));
    const outH = Math.max(4, Math.round(srcH * scale));

    // Reuse scratch canvas to avoid allocating a new canvas on every animation frame
    const scratch = this._ensureScratchCanvas(outW, outH);
    const sCtx = this._scratchCtx;

    sCtx.save();
    sCtx.clearRect(0, 0, outW, outH);
    if (options.mirrored) {
      sCtx.translate(outW, 0);
      sCtx.scale(-1, 1);
    }
    sCtx.drawImage(source, 0, 0, outW, outH);
    sCtx.restore();

    const frameData = sCtx.getImageData(0, 0, outW, outH);
    const processed = this.processImageData(frameData, rawSettings);

    if (targetCanvas.width !== outW || targetCanvas.height !== outH) {
      targetCanvas.width = outW;
      targetCanvas.height = outH;
    }
    const tCtx = targetCanvas.getContext('2d', { willReadFrequently: false });
    if (!tCtx) {
      throw new Error('Unable to obtain 2D context on target canvas.');
    }

    let outImageData;
    if (typeof ImageData !== 'undefined') {
      outImageData = new ImageData(processed.data, outW, outH);
    } else {
      frameData.data.set(processed.data);
      outImageData = frameData;
    }

    tCtx.putImageData(outImageData, 0, 0);
    return {
      width: outW,
      height: outH,
      durationMs: processed.durationMs,
      canvas: targetCanvas,
    };
  }

  /**
   * Expose the last processed frame canvas & metadata cleanly to other ARCANIS modules.
   */
  getLastProcessedFrame() {
    return {
      canvas: this._scratchCanvas,
      metadata: this._lastProcessedMeta ? { ...this._lastProcessedMeta } : null,
    };
  }

  dispose() {
    this._scratchCanvas = null;
    this._scratchCtx = null;
    this._lastProcessedMeta = null;
  }

  _ensureScratchCanvas(width, height) {
    if (!this._scratchCanvas) {
      if (typeof OffscreenCanvas !== 'undefined') {
        this._scratchCanvas = new OffscreenCanvas(width, height);
      } else if (typeof document !== 'undefined') {
        this._scratchCanvas = document.createElement('canvas');
      } else {
        throw new Error('No Canvas implementation available in this environment.');
      }
      this._scratchCtx = this._scratchCanvas.getContext('2d', { willReadFrequently: true });
    }

    if (this._scratchCanvas.width !== width || this._scratchCanvas.height !== height) {
      this._scratchCanvas.width = width;
      this._scratchCanvas.height = height;
    }
    return this._scratchCanvas;
  }
}
