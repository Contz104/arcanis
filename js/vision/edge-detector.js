/**
 * ARCANIS — The Arcane Vision Engine
 * Sobel Edge Detection Module (Phase 03 — Milestone 01)
 *
 * Performs genuine 3×3 Sobel horizontal & vertical gradient magnitude edge
 * detection on grayscale luminance and blends crisp cyan/gold edge contours
 * according to configurable intensity (0..100%).
 *
 * LIMITATION: Edge detection highlights intensity gradients only; it does NOT
 * automatically identify, classify, or understand objects.
 */

export const MODULE_META = Object.freeze({
  name: 'EdgeDetector',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Apply 3×3 Sobel edge detection to an RGBA pixel buffer.
 * @param {Uint8ClampedArray} data
 * @param {number} width
 * @param {number} height
 * @param {{ enabled?: boolean, intensity?: number }} options
 */
export function applySobelEdgeDetection(data, width, height, options = {}) {
  if (!options.enabled || !data || width < 3 || height < 3) {
    return data;
  }

  const intensity = Math.max(0, Math.min(100, Number(options.intensity ?? 60))) / 100;
  if (intensity <= 0) return data;

  const pixelCount = width * height;
  const gray = new Float32Array(pixelCount);
  for (let p = 0, idx = 0; p < pixelCount; p += 1, idx += 4) {
    gray[p] = 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
  }

  // Edge gain scales with intensity; high intensity renders pure HUD edge view, lower intensity blends smoothly
  const gain = 0.65 + intensity * 1.45;
  const bgFade = Math.max(0.12, 1 - intensity * 0.82);

  for (let y = 1; y < height - 1; y += 1) {
    const rowAbove = (y - 1) * width;
    const rowMid = y * width;
    const rowBelow = (y + 1) * width;

    for (let x = 1; x < width - 1; x += 1) {
      const tl = gray[rowAbove + x - 1];
      const tc = gray[rowAbove + x];
      const tr = gray[rowAbove + x + 1];
      const ml = gray[rowMid + x - 1];
      const mr = gray[rowMid + x + 1];
      const bl = gray[rowBelow + x - 1];
      const bc = gray[rowBelow + x];
      const br = gray[rowBelow + x + 1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.min(255, Math.sqrt(gx * gx + gy * gy) * gain);

      const idx = (rowMid + x) * 4;
      const baseR = data[idx] * bgFade;
      const baseG = data[idx + 1] * bgFade;
      const baseB = data[idx + 2] * bgFade;

      // Highlight strong edges in Arcane Gold and standard edges in Electric Cyan
      const edgeR = mag > 160 ? mag * 0.83 : mag * 0.08;
      const edgeG = mag > 160 ? mag * 0.72 : mag * 0.9;
      const edgeB = mag > 160 ? mag * 0.25 : mag;

      data[idx] = clampByte(baseR + edgeR * intensity);
      data[idx + 1] = clampByte(baseG + edgeG * intensity);
      data[idx + 2] = clampByte(baseB + edgeB * intensity);
    }
  }

  return data;
}
