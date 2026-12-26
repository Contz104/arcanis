/**
 * ARCANIS — The Arcane Vision Engine
 * Pure Vanilla QR Code Encoder (ISO/IEC 18004, Byte Mode, ECC-L, V1–V10)
 * & Native BarcodeDetector Scanner Wrapper (Phase 04 — Milestone 02)
 *
 * Zero external libraries or paid SDKs. Generates scannable QR codes onto
 * HTML5 Canvas 2D for temporary ARCANIS pairing payloads (up to 271 bytes)
 * and uses the browser's native BarcodeDetector API when supported.
 */

export const MODULE_META = Object.freeze({
  name: 'QRCodeCodec',
  milestone: 'Phase 04 — Milestone 02',
  implemented: true,
});

// Version 1..12 Level-L specifications: [size, totalDataBytes, ecBytesPerBlock, numBlocks, alignmentCenters]
const QR_VERSIONS_L = [
  null,
  [21, 19, 7, 1, []],
  [25, 34, 10, 1, [6, 18]],
  [29, 55, 15, 1, [6, 22]],
  [33, 80, 20, 1, [6, 26]],
  [37, 108, 26, 1, [6, 30]],
  [41, 136, 18, 2, [6, 34]],
  [45, 156, 20, 2, [6, 22, 38]],
  [49, 194, 24, 2, [6, 24, 42]],
  [53, 232, 30, 2, [6, 26, 46]],
  [57, 274, 18, 4, [6, 28, 50]],
  [61, 324, 20, 4, [6, 30, 54]],
  [65, 370, 24, 4, [6, 32, 58]],
];

// Version info bits for V7..V12 (18 bits each)
const VERSION_INFO_BITS = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
  11: 0x0bbf6,
  12: 0x0c762,
};

// Format info for ECC Level L (01) + Mask 0 (000) -> 111011111000100 (0x77C4)
const FORMAT_BITS_L_M0 = 0x77c4;

// GF(256) exp/log tables with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const rem = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ rem[0];
    for (let j = 0; j < ecCount - 1; j += 1) {
      rem[j] = rem[j + 1] ^ gfMul(gen[j + 1], factor);
    }
    rem[ecCount - 1] = gfMul(gen[ecCount], factor);
  }
  return rem;
}

function toUtf8Bytes(text) {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(String(text));
  }
  const s = unescape(encodeURIComponent(String(text)));
  const arr = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) arr[i] = s.charCodeAt(i);
  return arr;
}

/**
 * Encode UTF-8 string into an ISO/IEC 18004 QR Code boolean matrix (ECC Level L).
 * @param {string} text
 * @returns {{ version: number, size: number, modules: Uint8Array[] }}
 */
export function encodeQrMatrix(text) {
  const bytes = toUtf8Bytes(text);

  // Pick smallest version V1..V12 that fits Byte mode header (4 + (v>=10?16:8) bits) + bytes
  let version = -1;
  for (let v = 1; v <= 12; v += 1) {
    const dataCap = QR_VERSIONS_L[v][1];
    const headerBytes = v >= 10 ? 3 : 2;
    if (bytes.length + headerBytes <= dataCap) {
      version = v;
      break;
    }
  }
  if (version === -1) {
    throw new Error(`QR payload too large (${bytes.length} bytes; max 367 bytes supported).`);
  }

  const [size, totalDataBytes, ecPerBlock, numBlocks, alignCenters] = QR_VERSIONS_L[version];

  // Build bit stream: Mode 0100 (Byte) + Length + Data + Terminator + Pad bytes
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const totalDataBits = totalDataBytes * 8;
  const termLen = Math.min(4, totalDataBits - bits.length);
  for (let i = 0; i < termLen; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = new Uint8Array(totalDataBytes);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) val = (val << 1) | bits[i + j];
    dataBytes[byteIdx++] = val;
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (byteIdx < totalDataBytes) {
    dataBytes[byteIdx++] = padBytes[padIdx % 2];
    padIdx += 1;
  }

  // Split into RS blocks & interleave
  const shortBlockLen = Math.floor(totalDataBytes / numBlocks);
  const longBlockCount = totalDataBytes % numBlocks;
  const shortBlockCount = numBlocks - longBlockCount;
  const blocks = [];
  const eccBlocks = [];
  let offset = 0;
  for (let b = 0; b < numBlocks; b += 1) {
    const len = b < shortBlockCount ? shortBlockLen : shortBlockLen + 1;
    const slice = dataBytes.slice(offset, offset + len);
    offset += len;
    blocks.push(slice);
    eccBlocks.push(rsComputeEcc(slice, ecPerBlock));
  }

  const codewords = [];
  const maxBlockLen = shortBlockLen + (longBlockCount > 0 ? 1 : 0);
  for (let i = 0; i < maxBlockLen; i += 1) {
    for (let b = 0; b < numBlocks; b += 1) {
      if (i < blocks[b].length) codewords.push(blocks[b][i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (let b = 0; b < numBlocks; b += 1) {
      codewords.push(eccBlocks[b][i]);
    }
  }

  // Initialize matrix & reserved-function mask
  const modules = Array.from({ length: size }, () => new Uint8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark ? 1 : 0;
    isFunc[r][c] = 1;
  };

  // Finder patterns + separators
  const drawFinder = (tr, tc) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const dark =
          r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFunc(tr + r, tc + c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  for (const r of alignCenters) {
    for (const c of alignCenters) {
      if (isFunc[r][c]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFunc(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunc[6][i]) setFunc(6, i, i % 2 === 0);
    if (!isFunc[i][6]) setFunc(i, 6, i % 2 === 0);
  }

  // Dark module
  setFunc(size - 8, 8, true);

  // Format info (ECC L, Mask 0)
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, ((FORMAT_BITS_L_M0 >>> (14 - i)) & 1) === 1);
  setFunc(8, 7, ((FORMAT_BITS_L_M0 >>> 8) & 1) === 1);
  setFunc(8, 8, ((FORMAT_BITS_L_M0 >>> 7) & 1) === 1);
  setFunc(7, 8, ((FORMAT_BITS_L_M0 >>> 6) & 1) === 1);
  for (let i = 0; i <= 5; i += 1) setFunc(5 - i, 8, ((FORMAT_BITS_L_M0 >>> (5 - i)) & 1) === 1);

  for (let i = 0; i < 8; i += 1) setFunc(8, size - 1 - i, ((FORMAT_BITS_L_M0 >>> i) & 1) === 1);
  for (let i = 0; i < 7; i += 1) setFunc(size - 7 + i, 8, ((FORMAT_BITS_L_M0 >>> (14 - i)) & 1) === 1);

  // Version info for V7..V10
  if (version >= 7 && VERSION_INFO_BITS[version]) {
    const vBits = VERSION_INFO_BITS[version];
    for (let i = 0; i < 18; i += 1) {
      const dark = ((vBits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(b, a, dark);
      setFunc(a, b, dark);
    }
  }

  // Place data bits in zigzag columns with Mask 0: (r + c) % 2 === 0
  let bitIdx = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (isFunc[r][c]) continue;
        let bit = 0;
        if (bitIdx < totalBits) {
          bit = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
        const mask = (r + c) % 2 === 0 ? 1 : 0;
        modules[r][c] = bit ^ mask;
      }
    }
    upward = !upward;
  }

  return { version, size, modules };
}

/**
 * Render an encoded QR code onto an HTML5 Canvas 2D with high-contrast quiet zone.
 * @param {HTMLCanvasElement | null} canvas
 * @param {string} text
 * @param {{ pixelSize?: number, darkColor?: string, lightColor?: string }} [options]
 */
export function renderQrToCanvas(
  canvas,
  text,
  { pixelSize = 200, darkColor = '#0B0B16', lightColor = '#FFFFFF' } = {}
) {
  const qr = encodeQrMatrix(text);
  if (!canvas || typeof canvas.getContext !== 'function') {
    return { rendered: false, ...qr };
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return { rendered: false, ...qr };

  const quiet = 4;
  const totalModules = qr.size + quiet * 2;
  const cell = Math.max(2, Math.floor(pixelSize / totalModules));
  const dim = totalModules * cell;

  canvas.width = dim;
  canvas.height = dim;

  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, dim, dim);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < qr.size; r += 1) {
    for (let c = 0; c < qr.size; c += 1) {
      if (qr.modules[r][c]) {
        ctx.fillRect((c + quiet) * cell, (r + quiet) * cell, cell, cell);
      }
    }
  }

  return { rendered: true, width: dim, height: dim, ...qr };
}

/**
 * Check if native browser QR scanning (BarcodeDetector API) is available.
 */
export function isQrScannerSupported() {
  return typeof globalThis !== 'undefined' && typeof globalThis.BarcodeDetector === 'function';
}

/**
 * Attempt to detect a QR code from an active HTMLVideoElement using native BarcodeDetector.
 * Gracefully reports unsupported browsers without throwing.
 * @param {HTMLVideoElement | null} videoEl
 */
export async function scanQrFromVideo(videoEl) {
  if (!isQrScannerSupported()) {
    return {
      ok: false,
      supported: false,
      value: null,
      error: 'Camera QR scanning (BarcodeDetector API) is not supported in this browser. Use Pairing Code or Manual Pairing instead.',
    };
  }
  if (!videoEl || videoEl.readyState < 2) {
    return {
      ok: false,
      supported: true,
      value: null,
      error: 'Camera stream is not active yet. Start Camera in the Vision tab first.',
    };
  }

  try {
    const detector = new globalThis.BarcodeDetector({ formats: ['qr_code'] });
    const barcodes = await detector.detect(videoEl);
    if (!Array.isArray(barcodes) || barcodes.length === 0) {
      return { ok: false, supported: true, value: null, error: 'No QR code detected in current camera frame.' };
    }
    return { ok: true, supported: true, value: String(barcodes[0].rawValue || ''), error: null };
  } catch (err) {
    return {
      ok: false,
      supported: true,
      value: null,
      error: err?.message || 'QR detection failed.',
    };
  }
}
