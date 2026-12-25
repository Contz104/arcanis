/**
 * ARCANIS — The Arcane Vision Engine
 * Image Enhancement Engine (Phase 03 — Milestone 01)
 *
 * Pure pixel-level RGBA ImageData transformations:
 * - Brightness (-100 .. +100)
 * - Contrast (-100 .. +100)
 * - Saturation (-100 .. +100)
 * - Gamma (0.50 .. 2.20 via precomputed 256-entry LUT)
 * - Exposure-like display gain (-1.5 .. +1.5 stops)
 * - Color Temperature (-100 cool .. +100 warm)
 */

export const MODULE_META = Object.freeze({
  name: 'ImageEnhancer',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function clampNum(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Apply pixel-level image enhancements in place on an RGBA Uint8ClampedArray.
 * Skips computation cleanly when all controls are at neutral default values.
 * @param {Uint8ClampedArray} data
 * @param {{
 *   brightness?: number,
 *   contrast?: number,
 *   saturation?: number,
 *   gamma?: number,
 *   exposure?: number,
 *   temperature?: number,
 * }} params
 */
export function applyImageEnhancements(data, params = {}) {
  if (!data || !data.length) return data;

  const brightness = clampNum(params.brightness, -100, 100, 0);
  const contrast = clampNum(params.contrast, -100, 100, 0);
  const saturation = clampNum(params.saturation, -100, 100, 0);
  const gamma = clampNum(params.gamma, 0.5, 2.2, 1.0);
  const exposure = clampNum(params.exposure, -1.5, 1.5, 0);
  const temperature = clampNum(params.temperature, -100, 100, 0);

  const isNeutral =
    brightness === 0 &&
    contrast === 0 &&
    saturation === 0 &&
    Math.abs(gamma - 1.0) < 0.005 &&
    exposure === 0 &&
    temperature === 0;

  if (isNeutral) return data;

  // Contrast factor formula (smooth bounded range)
  const cVal = contrast * 2.55;
  const contrastFactor = (259 * (cVal + 255)) / (255 * (259 - cVal));
  const brightOffset = brightness * 1.4;
  const exposureGain = exposure === 0 ? 1 : Math.pow(2, exposure * 0.75);
  const satFactor = 1 + saturation / 100;
  const tempShift = temperature * 0.45; // warm adds R, reduces B

  // Precompute Gamma LUT for fast per-pixel lookup on mobile devices
  const useGamma = Math.abs(gamma - 1.0) >= 0.005;
  let gammaLut = null;
  if (useGamma) {
    gammaLut = new Uint8ClampedArray(256);
    const invGamma = 1 / gamma;
    for (let i = 0; i < 256; i += 1) {
      gammaLut[i] = clampByte(Math.pow(i / 255, invGamma) * 255);
    }
  }

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // 1. Exposure-like display scaling
    if (exposureGain !== 1) {
      r *= exposureGain;
      g *= exposureGain;
      b *= exposureGain;
    }

    // 2. Brightness + Contrast
    if (brightness !== 0 || contrast !== 0) {
      r = contrastFactor * (r - 128) + 128 + brightOffset;
      g = contrastFactor * (g - 128) + 128 + brightOffset;
      b = contrastFactor * (b - 128) + 128 + brightOffset;
    }

    // 3. Color Temperature (warm/cool channel balance)
    if (tempShift !== 0) {
      r += tempShift;
      b -= tempShift;
    }

    // 4. Saturation (BT.709 luminance preservation)
    if (saturation !== 0) {
      const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = luma + (r - luma) * satFactor;
      g = luma + (g - luma) * satFactor;
      b = luma + (b - luma) * satFactor;
    }

    // 5. Clamp & Gamma LUT
    let cr = clampByte(r);
    let cg = clampByte(g);
    let cb = clampByte(b);

    if (gammaLut) {
      cr = gammaLut[cr];
      cg = gammaLut[cg];
      cb = gammaLut[cb];
    }

    data[i] = cr;
    data[i + 1] = cg;
    data[i + 2] = cb;
  }

  return data;
}
