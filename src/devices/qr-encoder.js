/**
 * ARCANIS — Pure JavaScript ISO-18004 QR Code Matrix Encoder (Phase 06 — Milestone 01)
 *
 * Generates real, scannable QR Codes (Byte mode, ECC Level L, Versions 1–10)
 * 100% locally in browser/Node with zero external dependencies or paid APIs.
 * Supports full HTTPS pairing URLs up to 271 UTF-8 bytes.
 */

// GF(256) tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let v = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = v;
    GF_LOG[v] = i;
    v <<= 1;
    if (v & 0x100) v ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], GF_EXP[i]);
    }
    poly = next;
  }
  return poly;
}

function rsComputeRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ res[0];
    for (let j = 0; j < ecCount - 1; j++) res[j] = res[j + 1];
    res[ecCount - 1] = 0;
    for (let j = 0; j < ecCount; j++) {
      res[j] ^= gfMul(gen[j + 1], factor);
    }
  }
  return res;
}

// ISO-18004 ECC Level L specs for Versions 1–10:
// [version, totalCodewords, ecPerBlock, blocksG1, dataPerBlockG1, blocksG2, dataPerBlockG2, alignCoords]
const VERSION_SPECS = [
  null,
  [1, 26, 7, 1, 19, 0, 0, []],
  [2, 44, 10, 1, 34, 0, 0, [6, 18]],
  [3, 70, 15, 1, 55, 0, 0, [6, 22]],
  [4, 100, 20, 1, 80, 0, 0, [6, 26]],
  [5, 134, 26, 1, 108, 0, 0, [6, 30]],
  [6, 172, 18, 2, 68, 0, 0, [6, 34]],
  [7, 196, 20, 2, 78, 0, 0, [6, 22, 38]],
  [8, 242, 24, 2, 97, 0, 0, [6, 24, 42]],
  [9, 292, 30, 2, 116, 0, 0, [6, 26, 46]],
  [10, 346, 18, 2, 68, 2, 69, [6, 28, 50]],
];

// Precomputed 15-bit format strings for ECC Level L (01) and Mask 0..7 (with BCH + 0x5412 XOR)
const FORMAT_BITS_L = [
  0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976,
];

// 18-bit version info strings for Versions 7–10
const VERSION_BITS = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
};

function encodeUtf8Bytes(str) {
  if (typeof TextEncoder !== 'undefined') {
    return Array.from(new TextEncoder().encode(String(str)));
  }
  return Array.from(Buffer.from(String(str), 'utf8'));
}

function selectVersion(byteLen) {
  for (let v = 1; v < VERSION_SPECS.length; v++) {
    const [, , , b1, d1, b2, d2] = VERSION_SPECS[v];
    const capacityBytes = b1 * d1 + b2 * d2;
    const headerBits = 4 + (v < 10 ? 8 : 16);
    if (headerBits + byteLen * 8 <= capacityBytes * 8) return v;
  }
  throw new Error(`QR payload too large (${byteLen} bytes; max 271 bytes).`);
}

function buildCodewords(bytes, version) {
  const [, , ecPerBlock, b1, d1, b2, d2] = VERSION_SPECS[version];
  const totalData = b1 * d1 + b2 * d2;

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };

  // Mode indicator 0100 (Byte)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  // Terminator (up to 4 zeros)
  const capBits = totalData * 8;
  const term = Math.min(4, capBits - bits.length);
  for (let i = 0; i < term; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
    dataBytes.push(byte);
  }
  const padCycle = [0xec, 0x11];
  let pi = 0;
  while (dataBytes.length < totalData) {
    dataBytes.push(padCycle[pi % 2]);
    pi += 1;
  }

  // Split into RS blocks & interleave
  const blocks = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const slice = dataBytes.slice(offset, offset + d1);
    offset += d1;
    blocks.push({ data: slice, ec: rsComputeRemainder(slice, ecPerBlock) });
  }
  for (let i = 0; i < b2; i++) {
    const slice = dataBytes.slice(offset, offset + d2);
    offset += d2;
    blocks.push({ data: slice, ec: rsComputeRemainder(slice, ecPerBlock) });
  }

  const out = [];
  const maxD = Math.max(d1, d2);
  for (let i = 0; i < maxD; i++) {
    for (const blk of blocks) {
      if (i < blk.data.length) out.push(blk.data[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const blk of blocks) out.push(blk.ec[i]);
  }
  return out;
}

/**
 * Generate an ISO-18004 QR Code matrix (`size × size` boolean/0-1 grid).
 * @param {string} text
 * @returns {{ version: number, size: number, modules: number[][] }}
 */
export function generateQRMatrix(text) {
  const bytes = encodeUtf8Bytes(text);
  const version = selectVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const modules = Array.from({ length: size }, () => new Array(size).fill(0));
  const isFunction = Array.from({ length: size }, () => new Array(size).fill(false));

  const setFn = (r, c, dark) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    modules[r][c] = dark ? 1 : 0;
    isFunction[r][c] = true;
  };

  // Finder patterns + separators
  const drawFinder = (row, col) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const rr = row + r;
        const cc = col + c;
        if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark =
          inOuter &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFn(rr, cc, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFn(6, i, i % 2 === 0);
    setFn(i, 6, i % 2 === 0);
  }

  // Alignment patterns (skip ONLY the 3 corners overlapping Finder patterns;
  // edge alignment centers on row 6 / col 6 intentionally overlap timing patterns!)
  const align = VERSION_SPECS[version][7];
  for (const r of align) {
    for (const c of align) {
      const overlapsFinder =
        (r <= 8 && c <= 8) ||
        (r <= 8 && c >= size - 9) ||
        (r >= size - 9 && c <= 8);
      if (overlapsFinder) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(r + dr, c + dc, dark);
        }
      }
    }
  }

  // Dark module & reserve format info strips
  setFn(size - 8, 8, true);
  for (let i = 0; i < 9; i++) {
    if (!isFunction[8][i]) setFn(8, i, false);
    if (!isFunction[i][8]) setFn(i, 8, false);
  }
  for (let i = 0; i < 8; i++) {
    if (!isFunction[8][size - 1 - i]) setFn(8, size - 1 - i, false);
    if (!isFunction[size - 1 - i][8]) setFn(size - 1 - i, 8, false);
  }

  // Version info (Versions 7–10)
  if (version >= 7) {
    const vBits = VERSION_BITS[version];
    for (let i = 0; i < 18; i++) {
      const bit = Boolean((vBits >> i) & 1);
      const r = Math.floor(i / 3);
      const c = size - 11 + (i % 3);
      setFn(r, c, bit);
      setFn(c, r, bit);
    }
  }

  // Place data bits in standard 2-column upward/downward zigzag
  const bitStream = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) bitStream.push((cw >> b) & 1);
  }

  const maskIndex = 0; // Mask 0: (r + c) % 2 === 0
  let bi = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let dx = 0; dx < 2; dx++) {
        const c = right - dx;
        if (isFunction[r][c]) continue;
        const rawBit = bi < bitStream.length ? bitStream[bi++] : 0;
        const maskBit = (r + c) % 2 === 0 ? 1 : 0;
        modules[r][c] = rawBit ^ maskBit;
      }
    }
    upward = !upward;
  }

  // Write 15-bit format string (ECC L, Mask 0)
  const fmt = FORMAT_BITS_L[maskIndex];
  for (let i = 0; i < 15; i++) {
    const bit = (fmt >> i) & 1;
    // Around top-left finder
    if (i < 6) modules[i][8] = bit;
    else if (i < 8) modules[i + 1][8] = bit;
    else modules[size - 15 + i][8] = bit;

    // Split top-right & bottom-left
    if (i < 8) modules[8][size - 1 - i] = bit;
    else if (i < 9) modules[8][15 - i] = bit;
    else modules[8][14 - i] = bit;
  }

  return { version, size, modules };
}

/**
 * Render a high-contrast scannable QR Code onto a Canvas 2D element (with 4-module quiet zone).
 */
export function renderQRToCanvas(canvas, text, { pixelSize = 240, darkColor = '#000000', lightColor = '#FFFFFF' } = {}) {
  const qr = generateQRMatrix(text);
  if (!canvas || typeof canvas.getContext !== 'function') return qr;

  const quiet = 4;
  const totalMods = qr.size + quiet * 2;
  const scale = Math.max(4, Math.floor(pixelSize / totalMods));
  const dim = totalMods * scale;
  canvas.width = dim;
  canvas.height = dim;
  if (canvas.style) {
    canvas.style.imageRendering = 'pixelated';
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return qr;

  ctx.fillStyle = lightColor;
  ctx.fillRect(0, 0, dim, dim);

  ctx.fillStyle = darkColor;
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
  return qr;
}
