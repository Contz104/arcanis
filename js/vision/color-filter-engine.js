/**
 * ARCANIS — The Arcane Vision Engine
 * Color Filter Processing Engine (Phase 03 — Milestone 01)
 *
 * Implements standard and ARCANIS stylistic pixel-level color filters with
 * adjustable intensity (0..100%). All filters are strictly visual effects —
 * NEVER genuine thermal imaging, medical diagnostics, or night vision.
 */

export const MODULE_META = Object.freeze({
  name: 'ColorFilterEngine',
  milestone: 'Phase 03 — Milestone 01',
  implemented: true,
});

function clampByte(v) {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Apply the selected color filter in place onto an RGBA Uint8ClampedArray.
 * @param {Uint8ClampedArray} data
 * @param {{
 *   filterId?: string,
 *   filterIntensity?: number,
 *   customTint?: { r?: number, g?: number, b?: number },
 * }} options
 */
export function applyColorFilter(data, options = {}) {
  if (!data || !data.length) return data;

  const filterId = options.filterId || 'none';
  const intensity = Math.max(0, Math.min(100, Number(options.filterIntensity ?? 100))) / 100;
  if (filterId === 'none' || intensity <= 0) return data;

  const customR = Math.max(-100, Math.min(100, Number(options.customTint?.r ?? 0))) * 1.2;
  const customG = Math.max(-100, Math.min(100, Number(options.customTint?.g ?? 0))) * 1.2;
  const customB = Math.max(-100, Math.min(100, Number(options.customTint?.b ?? 0))) * 1.2;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;

    let tr = r;
    let tg = g;
    let tb = b;

    switch (filterId) {
      case 'grayscale':
        tr = luma;
        tg = luma;
        tb = luma;
        break;

      case 'inverted':
        tr = 255 - r;
        tg = 255 - g;
        tb = 255 - b;
        break;

      case 'high-contrast':
        tr = (r - 128) * 1.65 + 128;
        tg = (g - 128) * 1.65 + 128;
        tb = (b - 128) * 1.65 + 128;
        break;

      case 'warm-tone':
        tr = r * 1.16 + 14;
        tg = g * 1.04 + 4;
        tb = b * 0.84;
        break;

      case 'cool-tone':
        tr = r * 0.84;
        tg = g * 1.03 + 4;
        tb = b * 1.18 + 14;
        break;

      case 'monochrome': {
        // High-definition deep navy-silver monochrome
        const norm = luma / 255;
        tr = 11 + norm * 226;
        tg = 14 + norm * 224;
        tb = 24 + norm * 218;
        break;
      }

      case 'custom':
        tr = r + customR;
        tg = g + customG;
        tb = b + customB;
        break;

      // ARCANIS Stylistic Visual Effects (strictly aesthetic, not thermal/night-vision)
      case 'arcane-vision': {
        // Deep Almost-Black shadows -> Mystic Purple midtones -> Arcane Gold highlights
        const t = luma / 255;
        if (t < 0.5) {
          const k = t * 2;
          tr = 11 + k * (139 - 11);
          tg = 11 + k * (92 - 11);
          tb = 22 + k * (246 - 22);
        } else {
          const k = (t - 0.5) * 2;
          tr = 139 + k * (212 - 139);
          tg = 92 + k * (175 - 92);
          tb = 246 + k * (55 - 246);
        }
        break;
      }

      case 'mystic-purple': {
        const t = luma / 255;
        tr = 18 + t * 155;
        tg = 12 + t * 102;
        tb = 38 + t * 217;
        break;
      }

      case 'cyber-cyan': {
        const t = luma / 255;
        tr = 8 + t * 24;
        tg = 18 + t * 212;
        tb = 34 + t * 221;
        break;
      }

      case 'golden-spectrum': {
        const t = luma / 255;
        tr = 16 + t * 224;
        tg = 14 + t * 176;
        tb = 12 + t * 62;
        break;
      }

      case 'spectral-contrast': {
        // High-separation cyan/purple/gold visual spectrum remap (NOT thermal imaging)
        const boosted = Math.max(0, Math.min(255, (luma - 128) * 1.35 + 128)) / 255;
        if (boosted < 0.35) {
          const k = boosted / 0.35;
          tr = 11 + k * 70;
          tg = 11 + k * 35;
          tb = 28 + k * 170;
        } else if (boosted < 0.72) {
          const k = (boosted - 0.35) / 0.37;
          tr = 81 * (1 - k);
          tg = 46 + k * 183;
          tb = 198 + k * 57;
        } else {
          const k = (boosted - 0.72) / 0.28;
          tr = k * 212;
          tg = 229 - k * 54;
          tb = 255 - k * 200;
        }
        break;
      }

      default:
        return data;
    }

    data[i] = clampByte(r + (tr - r) * intensity);
    data[i + 1] = clampByte(g + (tg - g) * intensity);
    data[i + 2] = clampByte(b + (tb - b) * intensity);
  }

  return data;
}
