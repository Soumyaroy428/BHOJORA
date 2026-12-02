/**
 * Zero-dependency ISO/IEC 18004 QR Code matrix & SVG generator (Byte mode, ECC Level M, V1–V10).
 * Generates scannable vector QR matrices inline without third-party network image calls.
 */

interface VersionSpec {
  version: number;
  size: number;
  eccPerBlock: number;
  g1Blocks: number;
  g1Data: number;
  g2Blocks: number;
  g2Data: number;
  alignments: readonly number[];
}

// ISO/IEC 18004 Table 9 specs for Error Correction Level M (15% recovery), Versions 1–10.
const VERSION_SPECS: readonly VersionSpec[] = [
  {
    version: 1,
    size: 21,
    eccPerBlock: 10,
    g1Blocks: 1,
    g1Data: 16,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [],
  },
  {
    version: 2,
    size: 25,
    eccPerBlock: 16,
    g1Blocks: 1,
    g1Data: 28,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 18],
  },
  {
    version: 3,
    size: 29,
    eccPerBlock: 26,
    g1Blocks: 1,
    g1Data: 44,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 22],
  },
  {
    version: 4,
    size: 33,
    eccPerBlock: 18,
    g1Blocks: 2,
    g1Data: 32,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 26],
  },
  {
    version: 5,
    size: 37,
    eccPerBlock: 24,
    g1Blocks: 2,
    g1Data: 43,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 30],
  },
  {
    version: 6,
    size: 41,
    eccPerBlock: 16,
    g1Blocks: 4,
    g1Data: 27,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 34],
  },
  {
    version: 7,
    size: 45,
    eccPerBlock: 18,
    g1Blocks: 4,
    g1Data: 31,
    g2Blocks: 0,
    g2Data: 0,
    alignments: [6, 22, 38],
  },
  {
    version: 8,
    size: 49,
    eccPerBlock: 22,
    g1Blocks: 2,
    g1Data: 38,
    g2Blocks: 2,
    g2Data: 39,
    alignments: [6, 24, 42],
  },
  {
    version: 9,
    size: 53,
    eccPerBlock: 22,
    g1Blocks: 3,
    g1Data: 36,
    g2Blocks: 2,
    g2Data: 37,
    alignments: [6, 26, 46],
  },
  {
    version: 10,
    size: 57,
    eccPerBlock: 26,
    g1Blocks: 4,
    g1Data: 43,
    g2Blocks: 1,
    g2Data: 44,
    alignments: [6, 28, 50],
  },
];

const FALLBACK_SPEC: VersionSpec = {
  version: 10,
  size: 57,
  eccPerBlock: 26,
  g1Blocks: 4,
  g1Data: 43,
  g2Blocks: 1,
  g2Data: 44,
  alignments: [6, 28, 50],
};

// GF(256) lookup tables with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1).
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) {
      x ^= 0x11d;
    }
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255] ?? 0;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[(GF_LOG[a] ?? 0) + (GF_LOG[b] ?? 0)] ?? 0;
}

function buildRsGeneratorPoly(degree: number): Uint8Array {
  let poly: Uint8Array = new Uint8Array([1]);
  for (let i = 0; i < degree; i += 1) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i] ?? 0;
    for (let j = 0; j < poly.length; j += 1) {
      const coeff = poly[j] ?? 0;
      next[j] = (next[j] ?? 0) ^ coeff;
      next[j + 1] = (next[j + 1] ?? 0) ^ gfMul(coeff, root);
    }
    poly = next;
  }
  return poly;
}

function computeRsEcc(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = buildRsGeneratorPoly(eccLen);
  const res = new Uint8Array(eccLen);
  for (let i = 0; i < data.length; i += 1) {
    const factor = (data[i] ?? 0) ^ (res[0] ?? 0);
    res.copyWithin(0, 1);
    res[eccLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < eccLen; j += 1) {
        res[j] = (res[j] ?? 0) ^ gfMul(gen[j + 1] ?? 0, factor);
      }
    }
  }
  return res;
}

function selectVersion(byteLength: number): VersionSpec {
  for (const spec of VERSION_SPECS) {
    const totalData = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
    const headerBits = spec.version >= 10 ? 20 : 12;
    const maxBytes = Math.floor((totalData * 8 - headerBits) / 8);
    if (byteLength <= maxBytes) {
      return spec;
    }
  }
  return FALLBACK_SPEC;
}

function encodeDataCodewords(bytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const totalData = spec.g1Blocks * spec.g1Data + spec.g2Blocks * spec.g2Data;
  const headerBits = spec.version >= 10 ? 20 : 12;
  const maxBytes = Math.floor((totalData * 8 - headerBits) / 8);
  const payload = bytes.slice(0, maxBytes);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, spec.version >= 10 ? 16 : 8);
  for (const byte of payload) {
    pushBits(byte, 8);
  }

  const totalBits = totalData * 8;
  const terminatorLen = Math.min(4, totalBits - bits.length);
  pushBits(0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const out = new Uint8Array(totalData);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let b = 0; b < 8; b += 1) {
      val = (val << 1) | (bits[i + b] ?? 0);
    }
    out[byteIdx] = val;
    byteIdx += 1;
  }

  const pads = [0xec, 0x11] as const;
  let padIdx = 0;
  while (byteIdx < totalData) {
    out[byteIdx] = pads[padIdx % 2] ?? 0xec;
    byteIdx += 1;
    padIdx += 1;
  }
  return out;
}

function interleaveBlocks(dataBytes: Uint8Array, spec: VersionSpec): Uint8Array {
  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;

  for (let i = 0; i < spec.g1Blocks; i += 1) {
    const blk = dataBytes.slice(offset, offset + spec.g1Data);
    dataBlocks.push(blk);
    eccBlocks.push(computeRsEcc(blk, spec.eccPerBlock));
    offset += spec.g1Data;
  }
  for (let i = 0; i < spec.g2Blocks; i += 1) {
    const blk = dataBytes.slice(offset, offset + spec.g2Data);
    dataBlocks.push(blk);
    eccBlocks.push(computeRsEcc(blk, spec.eccPerBlock));
    offset += spec.g2Data;
  }

  const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
  const result: number[] = [];
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      const val = blk[i];
      if (val !== undefined) result.push(val);
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i += 1) {
    for (const blk of eccBlocks) {
      result.push(blk[i] ?? 0);
    }
  }
  return new Uint8Array(result);
}

function drawFunctionPatterns(
  size: number,
  spec: VersionSpec,
): {
  modules: Uint8Array;
  isFunction: Uint8Array;
} {
  const modules = new Uint8Array(size * size);
  const isFunction = new Uint8Array(size * size);

  const setFn = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    const idx = r * size + c;
    modules[idx] = dark ? 1 : 0;
    isFunction[idx] = 1;
  };

  const drawFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const onOuterRing = r === 0 || r === 6 || c === 0 || c === 6;
        const inInnerBox = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        setFn(top + r, left + c, inOuter && (onOuterRing || inInnerBox));
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    const dark = i % 2 === 0;
    setFn(6, i, dark);
    setFn(i, 6, dark);
  }

  // Alignment patterns
  const centers = spec.alignments;
  for (const rCenter of centers) {
    for (const cCenter of centers) {
      const overlapsFinder =
        (rCenter <= 8 && cCenter <= 8) ||
        (rCenter <= 8 && cCenter >= size - 9) ||
        (rCenter >= size - 9 && cCenter <= 8);
      if (overlapsFinder) continue;

      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setFn(rCenter + dr, cCenter + dc, dark);
        }
      }
    }
  }

  // Reserve format info cells & dark module at (size - 8, 8)
  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFn(8, i, false);
      setFn(i, 8, false);
    }
  }
  for (let i = 1; i <= 8; i += 1) {
    setFn(size - i, 8, i === 8);
    setFn(8, size - i, false);
  }

  // Version Info blocks for Version >= 7
  if (spec.version >= 7) {
    let rem = spec.version;
    for (let i = 0; i < 12; i += 1) {
      rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    }
    const versionBits = (spec.version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = ((versionBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFn(a, b, bit);
      setFn(b, a, bit);
    }
  }

  return { modules, isFunction };
}

function drawFormatBits(modules: Uint8Array, size: number, maskIdx: number): void {
  const data = (0b00 << 3) | maskIdx; // ECC Level M = 00
  let rem = data;
  for (let i = 0; i < 10; i += 1) {
    rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
  }
  const bits = ((data << 10) | rem) ^ 0x5412;

  const setMod = (r: number, c: number, bitIndex: number) => {
    modules[r * size + c] = (bits >>> bitIndex) & 1;
  };

  for (let i = 0; i <= 5; i += 1) setMod(8, i, 14 - i);
  setMod(8, 7, 8);
  setMod(8, 8, 7);
  setMod(7, 8, 6);
  for (let i = 0; i <= 5; i += 1) setMod(5 - i, 8, 5 - i);

  for (let i = 0; i <= 6; i += 1) setMod(size - 1 - i, 8, 14 - i);
  for (let i = 0; i <= 7; i += 1) setMod(8, size - 8 + i, 7 - i);
}

function applyMaskCondition(maskIdx: number, r: number, c: number): boolean {
  switch (maskIdx) {
    case 0:
      return (r + c) % 2 === 0;
    case 1:
      return r % 2 === 0;
    case 2:
      return c % 3 === 0;
    case 3:
      return (r + c) % 3 === 0;
    case 4:
      return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5:
      return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6:
      return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default:
      return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function evaluatePenalty(modules: Uint8Array, size: number): number {
  let penalty = 0;
  for (let r = 0; r < size; r += 1) {
    let runColor = modules[r * size] ?? 0;
    let runLen = 1;
    let colRunColor = modules[r] ?? 0;
    let colRunLen = 1;
    for (let i = 1; i < size; i += 1) {
      const rowVal = modules[r * size + i] ?? 0;
      if (rowVal === runColor) {
        runLen += 1;
        if (runLen === 5) penalty += 3;
        else if (runLen > 5) penalty += 1;
      } else {
        runColor = rowVal;
        runLen = 1;
      }

      const colVal = modules[i * size + r] ?? 0;
      if (colVal === colRunColor) {
        colRunLen += 1;
        if (colRunLen === 5) penalty += 3;
        else if (colRunLen > 5) penalty += 1;
      } else {
        colRunColor = colVal;
        colRunLen = 1;
      }
    }
  }

  for (let r = 0; r < size - 1; r += 1) {
    for (let c = 0; c < size - 1; c += 1) {
      const v = modules[r * size + c] ?? 0;
      if (
        v === (modules[r * size + c + 1] ?? 0) &&
        v === (modules[(r + 1) * size + c] ?? 0) &&
        v === (modules[(r + 1) * size + c + 1] ?? 0)
      ) {
        penalty += 3;
      }
    }
  }

  let darkCount = 0;
  for (let i = 0; i < modules.length; i += 1) {
    darkCount += modules[i] ?? 0;
  }
  const percentDiff = Math.abs((darkCount * 100) / modules.length - 50);
  penalty += Math.floor(percentDiff / 5) * 10;
  return penalty;
}

export interface QrMatrix {
  version: number;
  size: number;
  modules: boolean[][];
  svgPath: string;
  viewBox: string;
}

/**
 * Encodes an input string (such as a verification URL) into a scannable QR code matrix & compact SVG path.
 */
export function generateQrCode(text: string): QrMatrix {
  const bytes = new TextEncoder().encode(text.trim() || 'https://bhojora.app');
  const spec = selectVersion(bytes.length);
  const dataCodewords = encodeDataCodewords(bytes, spec);
  const allCodewords = interleaveBlocks(dataCodewords, spec);

  const { size } = spec;
  const { modules: baseModules, isFunction } = drawFunctionPatterns(size, spec);

  // Place codeword bits in standard right-to-left zig-zag columns skipping vertical timing column 6
  let bitIdx = 0;
  const totalBits = allCodewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        const upward = ((right + 1) & 2) === 0;
        const r = upward ? size - 1 - vert : vert;
        if (!(isFunction[r * size + c] ?? 0) && bitIdx < totalBits) {
          const byteVal = allCodewords[bitIdx >>> 3] ?? 0;
          baseModules[r * size + c] = (byteVal >>> (7 - (bitIdx & 7))) & 1;
          bitIdx += 1;
        }
      }
    }
  }

  let bestPenalty = Number.POSITIVE_INFINITY;
  let bestModules = baseModules;

  for (let maskIdx = 0; maskIdx < 8; maskIdx += 1) {
    const candidate = baseModules.slice();
    for (let r = 0; r < size; r += 1) {
      for (let c = 0; c < size; c += 1) {
        const idx = r * size + c;
        if (!(isFunction[idx] ?? 0) && applyMaskCondition(maskIdx, r, c)) {
          candidate[idx] = (candidate[idx] ?? 0) ^ 1;
        }
      }
    }
    drawFormatBits(candidate, size, maskIdx);
    const penalty = evaluatePenalty(candidate, size);
    if (penalty < bestPenalty) {
      bestPenalty = penalty;
      bestModules = candidate;
    }
  }

  const quiet = 4;
  const viewSize = size + quiet * 2;
  const matrix: boolean[][] = [];
  const pathParts: string[] = [];

  for (let r = 0; r < size; r += 1) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c += 1) {
      const dark = (bestModules[r * size + c] ?? 0) === 1;
      row.push(dark);
      if (dark) {
        pathParts.push(`M${c + quiet},${r + quiet}h1v1h-1z`);
      }
    }
    matrix.push(row);
  }

  return {
    version: spec.version,
    size,
    modules: matrix,
    svgPath: pathParts.join(''),
    viewBox: `0 0 ${viewSize} ${viewSize}`,
  };
}
