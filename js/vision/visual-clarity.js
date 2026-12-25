/**
 * ARCANIS — The Arcane Vision Engine
 * Visual Clarity Module (Phase 03 — Milestone 01)
 *
 * Provides genuine 3×3 sharpening convolution and optional lightweight 3×3
 * box noise reduction. Strictly improves local contrast appearance — does NOT
 * claim to recover missing image details or guarantee better AI recognition.
 */

export const MODULE_META = Object.freeze({
  name: 'VisualClarity',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Apply lightweight 3×3 box noise reduction when explicitly enabled.
 * @param {Uint8ClampedArray} data
 * @param {number} width
 * @param {number} height
 */
export function applyBoxDenoise(data, width, height) {
  if (!data || width < 3 || height < 3) return data;
  const copy = new Uint8ClampedArray(data);
  const stride = width * 4;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * stride + x * 4;
      for (let c = 0; c < 3; c += 1) {
        const sum =
          copy[idx - stride - 4 + c] +
          copy[idx - stride + c] +
          copy[idx - stride + 4 + c] +
          copy[idx - 4 + c] +
          copy[idx + c] * 2 +
          copy[idx + 4 + c] +
          copy[idx + stride - 4 + c] +
          copy[idx + stride + c] +
          copy[idx + stride + 4 + c];
        data[idx + c] = clampByte(sum / 10);
      }
    }
  }
  return data;
}

/**
 * Apply configurable 3×3 unsharp/Laplacian sharpening convolution.
 * @param {Uint8ClampedArray} data
 * @param {number} width
 * @param {number} height
 * @param {number} sharpness 0..100
 */
export function applySharpening(data, width, height, sharpness = 0) {
  const amount = Math.max(0, Math.min(100, Number(sharpness))) / 100;
  if (!data || amount <= 0 || width < 3 || height < 3) return data;

  const copy = new Uint8ClampedArray(data);
  const stride = width * 4;
  // Scale weight cleanly to avoid harsh ringing artifacts at 100%
  const k = amount * 0.85;

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const idx = y * stride + x * 4;
      for (let c = 0; c < 3; c += 1) {
        const center = copy[idx + c];
        const neighbors =
          copy[idx - stride + c] +
          copy[idx + stride + c] +
          copy[idx - 4 + c] +
          copy[idx + 4 + c];
        const sharpened = center + k * (4 * center - neighbors);
        data[idx + c] = clampByte(sharpened);
      }
    }
  }

  return data;
}
