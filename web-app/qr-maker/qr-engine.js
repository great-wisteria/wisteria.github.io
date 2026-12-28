/**
 * ISO/IEC 18004 QR Code Engine (Versions 1 - 40, Error Correction Level H)
 * Zero external dependencies — runs 100% client-side on GitHub Pages.
 */
(function (global) {
  'use strict';

  const EC_CODEWORDS_PER_BLOCK_H = [
    -1,
    17, 28, 22, 16, 22, 28, 26, 26, 24, 28,
    24, 28, 22, 24, 24, 30, 28, 28, 26, 28,
    30, 24, 30, 30, 30, 30, 30, 30, 30, 30,
    30, 30, 30, 30, 30, 30, 30, 30, 30, 30
  ];

  const NUM_ERROR_CORRECTION_BLOCKS_H = [
    -1,
    1, 1, 2, 4, 4, 4, 5, 6, 8, 8,
    11, 11, 16, 16, 18, 16, 19, 21, 25, 25,
    25, 34, 30, 32, 35, 37, 40, 42, 45, 48,
    51, 54, 57, 60, 63, 66, 70, 74, 77, 81
  ];

  // GF(256) tables with primitive polynomial 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    return (a === 0 || b === 0) ? 0 : EXP[LOG[a] + LOG[b]];
  }

  const GEN_CACHE = new Map();
  function rsGeneratorPoly(degree) {
    if (GEN_CACHE.has(degree)) return GEN_CACHE.get(degree);
    let poly = new Uint8Array([1]);
    for (let i = 0; i < degree; i++) {
      const next = new Uint8Array(poly.length + 1);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], EXP[i]);
      }
      poly = next;
    }
    GEN_CACHE.set(degree, poly);
    return poly;
  }

  function rsEncode(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const msg = new Uint8Array(data.length + ecCount);
    msg.set(data, 0);
    for (let i = 0; i < data.length; i++) {
      const coef = msg[i];
      if (coef !== 0) {
        for (let j = 0; j < gen.length; j++) {
          msg[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return msg.slice(data.length);
  }

  function getAlignmentPositions(ver) {
    if (ver === 1) return [];
    const numAlign = Math.floor(ver / 7) + 2;
    const step = (ver === 32)
      ? 26
      : Math.floor((ver * 4 + numAlign * 2 + 1) / (numAlign * 2 - 2)) * 2;
    const res = [6];
    for (let pos = ver * 4 + 10; res.length < numAlign; pos -= step) {
      res.splice(1, 0, pos);
    }
    return res;
  }

  function getNumRawDataModules(ver) {
    let result = (16 * ver + 128) * ver + 64;
    if (ver >= 2) {
      const numAlign = Math.floor(ver / 7) + 2;
      result -= (25 * numAlign - 10) * numAlign - 55;
      if (ver >= 7) result -= 36;
    }
    return result;
  }

  function getByteCapacityH(ver) {
    const totalCw = Math.floor(getNumRawDataModules(ver) / 8);
    const dataCw = totalCw - EC_CODEWORDS_PER_BLOCK_H[ver] * NUM_ERROR_CORRECTION_BLOCKS_H[ver];
    const headerBits = 4 + (ver <= 9 ? 8 : 16);
    return Math.floor((dataCw * 8 - headerBits) / 8);
  }

  function findMinVersionH(utf8ByteLength) {
    for (let v = 1; v <= 40; v++) {
      if (getByteCapacityH(v) >= utf8ByteLength) return v;
    }
    return -1;
  }

  const MASK_FNS = [
    (r, c) => ((r + c) % 2) === 0,
    (r, c) => (r % 2) === 0,
    (r, c) => (c % 3) === 0,
    (r, c) => ((r + c) % 3) === 0,
    (r, c) => ((Math.floor(r / 2) + Math.floor(c / 3)) % 2) === 0,
    (r, c) => ((r * c) % 2 + (r * c) % 3) === 0,
    (r, c) => (((r * c) % 2 + (r * c) % 3) % 2) === 0,
    (r, c) => ((((r + c) % 2) + ((r * c) % 3)) % 2) === 0
  ];

  function writeFormatBits(mat, N, maskId) {
    // Level H format bits = 0b10
    const fmtData = (0b10 << 3) | maskId;
    let rem = fmtData << 10;
    for (let i = 14; i >= 10; i--) {
      if ((rem >> i) & 1) rem ^= (0x537 << (i - 10));
    }
    const fmtBits = ((fmtData << 10) | rem) ^ 0x5412;
    const getBit = (idx) => (fmtBits >> idx) & 1;

    const tlCols = [0, 1, 2, 3, 4, 5, 7, 8];
    for (let i = 0; i < 8; i++) mat[8][tlCols[i]] = getBit(14 - i);
    const tlRows = [7, 5, 4, 3, 2, 1, 0];
    for (let i = 0; i < 7; i++) mat[tlRows[i]][8] = getBit(6 - i);

    for (let i = 0; i < 7; i++) mat[N - 1 - i][8] = getBit(14 - i);
    for (let i = 0; i < 8; i++) mat[8][N - 8 + i] = getBit(7 - i);
  }

  function computePenaltyScore(mat, N) {
    let penalty = 0;
    // Rule 1: 5+ consecutive modules in row/col
    for (let r = 0; r < N; r++) {
      let runColor = mat[r][0], runLen = 1;
      for (let c = 1; c < N; c++) {
        if (mat[r][c] === runColor) {
          runLen++;
          if (runLen === 5) penalty += 3;
          else if (runLen > 5) penalty += 1;
        } else {
          runColor = mat[r][c];
          runLen = 1;
        }
      }
    }
    for (let c = 0; c < N; c++) {
      let runColor = mat[0][c], runLen = 1;
      for (let r = 1; r < N; r++) {
        if (mat[r][c] === runColor) {
          runLen++;
          if (runLen === 5) penalty += 3;
          else if (runLen > 5) penalty += 1;
        } else {
          runColor = mat[r][c];
          runLen = 1;
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < N - 1; r++) {
      for (let c = 0; c < N - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) {
          penalty += 3;
        }
      }
    }
    // Rule 4: dark ratio balance
    let dark = 0;
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) if (mat[r][c]) dark++;
    }
    const total = N * N;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    if (k > 0) penalty += k * 10;
    return penalty;
  }

  /**
   * Encode text into QR matrix at Error Correction Level H.
   * @param {string} text UTF-8 content
   * @param {number} requestedVersion 0 for auto, or 1..40 (clamped up to min required version)
   */
  function encode(text, requestedVersion) {
    const content = text && text.length > 0 ? text : ' ';
    const bytes = new TextEncoder().encode(content);
    const minVer = findMinVersionH(bytes.length);
    if (minVer < 0) {
      throw new Error(`データ量が最大サイズ(V40-H: 最大1273バイト)を超えています（現在 ${bytes.length} バイト）`);
    }
    const ver = Math.max(minVer, Math.min(40, requestedVersion || minVer));
    const N = ver * 4 + 17;

    const rawModules = getNumRawDataModules(ver);
    const totalCodewords = Math.floor(rawModules / 8);
    const numBlocks = NUM_ERROR_CORRECTION_BLOCKS_H[ver];
    const ecLen = EC_CODEWORDS_PER_BLOCK_H[ver];
    const totalDataCodewords = totalCodewords - ecLen * numBlocks;

    // Build data bit stream
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ver <= 9 ? 8 : 16);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);

    const maxDataBits = totalDataCodewords * 8;
    for (let i = 0; i < 4 && bits.length < maxDataBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const dataCw = new Uint8Array(totalDataCodewords);
    let cwPtr = 0;
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      dataCw[cwPtr++] = v;
    }
    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (cwPtr < totalDataCodewords) {
      dataCw[cwPtr++] = pads[padIdx++ & 1];
    }

    // Split into short & long RS blocks and compute EC
    const numShortBlocks = numBlocks - (totalCodewords % numBlocks);
    const shortDataLen = Math.floor(totalCodewords / numBlocks) - ecLen;

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < numBlocks; b++) {
      const dLen = shortDataLen + (b < numShortBlocks ? 0 : 1);
      const slice = dataCw.slice(offset, offset + dLen);
      offset += dLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsEncode(slice, ecLen));
    }

    // Interleave codewords & record exact (blockId, cwIndexInBlock) for every codeword
    const interleaved = [];
    const cwOwners = [];
    const maxDataLen = shortDataLen + (numShortBlocks < numBlocks ? 1 : 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < numBlocks; b++) {
        if (i < dataBlocks[b].length) {
          interleaved.push(dataBlocks[b][i]);
          cwOwners.push([b, i]);
        }
      }
    }
    for (let i = 0; i < ecLen; i++) {
      for (let b = 0; b < numBlocks; b++) {
        interleaved.push(ecBlocks[b][i]);
        cwOwners.push([b, dataBlocks[b].length + i]);
      }
    }

    const streamBits = new Uint8Array(rawModules);
    let sbPtr = 0;
    for (let i = 0; i < interleaved.length; i++) {
      const v = interleaved[i];
      for (let k = 7; k >= 0; k--) streamBits[sbPtr++] = (v >> k) & 1;
    }

    // Function patterns:
    // fnType: 0 = data/EC, 1 = finder+separator, 2 = alignment, 3 = timing/format/version/dark
    const baseMat = Array.from({ length: N }, () => new Uint8Array(N));
    const fnType = Array.from({ length: N }, () => new Uint8Array(N));

    const placeFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || r >= N || c < 0 || c >= N) continue;
          fnType[r][c] = 1;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
          const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
          baseMat[r][c] = (inOuter && (onBorder || inCenter)) ? 1 : 0;
        }
      }
    };
    placeFinder(0, 0);
    placeFinder(0, N - 7);
    placeFinder(N - 7, 0);

    const align = getAlignmentPositions(ver);
    for (let i = 0; i < align.length; i++) {
      for (let j = 0; j < align.length; j++) {
        if ((i === 0 && j === 0) ||
            (i === 0 && j === align.length - 1) ||
            (i === align.length - 1 && j === 0)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const r = align[i] + dr, c = align[j] + dc;
            fnType[r][c] = 2;
            const d = Math.max(Math.abs(dr), Math.abs(dc));
            baseMat[r][c] = (d === 2 || d === 0) ? 1 : 0;
          }
        }
      }
    }

    for (let i = 8; i < N - 8; i++) {
      if (!fnType[6][i]) { fnType[6][i] = 3; baseMat[6][i] = (i % 2 === 0) ? 1 : 0; }
      if (!fnType[i][6]) { fnType[i][6] = 3; baseMat[i][6] = (i % 2 === 0) ? 1 : 0; }
    }

    // Dark module & reserve format info
    fnType[4 * ver + 9][8] = 3;
    baseMat[4 * ver + 9][8] = 1;
    for (let i = 0; i < 9; i++) {
      if (!fnType[8][i]) fnType[8][i] = 3;
      if (!fnType[i][8]) fnType[i][8] = 3;
    }
    for (let i = 0; i < 8; i++) {
      fnType[8][N - 1 - i] = 3;
      if (i < 7) fnType[N - 1 - i][8] = 3;
    }

    // Version info (V7..V40)
    if (ver >= 7) {
      let rem = ver;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const verBits = (ver << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (verBits >>> i) & 1;
        const a = N - 11 + (i % 3);
        const b = Math.floor(i / 3);
        fnType[a][b] = 3; baseMat[a][b] = bit;
        fnType[b][a] = 3; baseMat[b][a] = bit;
      }
    }

    // Zig-zag data placement + module ownership map
    const ownerGrid = Array.from({ length: N }, () => new Array(N).fill(null));
    let bitIdx = 0;
    let upward = true;
    for (let rightCol = N - 1; rightCol >= 1; rightCol -= 2) {
      if (rightCol === 6) rightCol = 5;
      for (let step = 0; step < N; step++) {
        const r = upward ? (N - 1 - step) : step;
        for (let dc = 0; dc < 2; dc++) {
          const c = rightCol - dc;
          if (fnType[r][c] === 0) {
            const cwIdx = Math.floor(bitIdx / 8);
            if (cwIdx < cwOwners.length) ownerGrid[r][c] = cwOwners[cwIdx];
            baseMat[r][c] = streamBits[bitIdx++] || 0;
          }
        }
      }
      upward = !upward;
    }

    // Evaluate masks (for large versions > 20, test 4 masks for snappy UI; <= 20 test all 8)
    const masksToTest = ver <= 20 ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 2, 4, 6];
    let bestMask = 0;
    let bestPenalty = Infinity;
    let bestMat = null;

    for (const m of masksToTest) {
      const candidate = baseMat.map((row) => new Uint8Array(row));
      const fn = MASK_FNS[m];
      for (let r = 0; r < N; r++) {
        for (let c = 0; c < N; c++) {
          if (fnType[r][c] === 0 && fn(r, c)) candidate[r][c] ^= 1;
        }
      }
      writeFormatBits(candidate, N, m);
      const score = computePenaltyScore(candidate, N);
      if (score < bestPenalty) {
        bestPenalty = score;
        bestMask = m;
        bestMat = candidate;
      }
    }

    return {
      version: ver,
      minVersion: minVer,
      size: N,
      byteLength: bytes.length,
      byteCapacity: getByteCapacityH(ver),
      numBlocks,
      ecCodewordsPerBlock: ecLen,
      maxErrorsPerBlock: Math.floor(ecLen / 2),
      mask: bestMask,
      modules: bestMat,
      fnType,
      ownerGrid
    };
  }

  /**
   * Evaluate exact Reed-Solomon safety when overwriting a central M x M module square.
   */
  function evaluateCutout(qr, cutoutM) {
    if (!cutoutM || cutoutM <= 0) {
      return {
        cutoutM: 0,
        start: Math.floor(qr.size / 2),
        end: Math.floor(qr.size / 2) - 1,
        maxTouchedInAnyBlock: 0,
        maxAllowedPerBlock: qr.maxErrorsPerBlock,
        remainingMarginRatio: 1,
        touchesFinderOrFormat: false,
        touchesAlignment: false,
        status: 'safe'
      };
    }

    const M = Math.min(qr.size, cutoutM);
    const start = Math.floor((qr.size - M) / 2);
    const end = start + M - 1;

    const touchedPerBlock = Array.from({ length: qr.numBlocks }, () => new Set());
    let touchesFinderOrFormat = false;
    let touchesAlignment = false;

    for (let r = start; r <= end; r++) {
      for (let c = start; c <= end; c++) {
        const ft = qr.fnType[r][c];
        if (ft === 1 || ft === 3) touchesFinderOrFormat = true;
        if (ft === 2) touchesAlignment = true;
        const own = qr.ownerGrid[r][c];
        if (own) touchedPerBlock[own[0]].add(own[1]);
      }
    }

    let maxTouched = 0;
    for (let b = 0; b < qr.numBlocks; b++) {
      if (touchedPerBlock[b].size > maxTouched) maxTouched = touchedPerBlock[b].size;
    }

    const limit = qr.maxErrorsPerBlock;
    const remaining = (limit - maxTouched) / limit;

    let status = 'safe';
    if (touchesFinderOrFormat || maxTouched > limit) {
      status = 'danger';
    } else if (maxTouched >= limit - Math.max(1, Math.floor(limit * 0.15))) {
      status = 'warn';
    }

    return {
      cutoutM: M,
      start,
      end,
      maxTouchedInAnyBlock: maxTouched,
      maxAllowedPerBlock: limit,
      remainingMarginRatio: Math.max(0, remaining),
      touchesFinderOrFormat,
      touchesAlignment,
      status
    };
  }

  /**
   * Compute recommended odd M and max odd M for a given QR object.
   */
  function getCutoutBounds(qr) {
    let recommendedOdd = 3;
    let maxSafeOdd = 3;
    for (let m = 1; m <= qr.size - 14; m += 2) {
      const ev = evaluateCutout(qr, m);
      if (ev.touchesFinderOrFormat) break;
      if (ev.maxTouchedInAnyBlock <= ev.maxAllowedPerBlock) {
        maxSafeOdd = m;
      }
      // Recommended leaves ~25%+ RS error margin for real-world camera noise/angle
      if (ev.maxTouchedInAnyBlock <= Math.floor(ev.maxAllowedPerBlock * 0.78)) {
        recommendedOdd = m;
      }
    }
    return { recommendedOdd, maxSafeOdd };
  }

  /**
   * Check perceptual brightness & contrast between background and dot colors.
   */
  function checkColorContrast(bgHex, dotHex, transparentBg) {
    const parseHex = (hex) => {
      const clean = (hex || '#000000').replace('#', '');
      const n = parseInt(clean.length === 3
        ? clean.split('').map((ch) => ch + ch).join('')
        : clean, 16) || 0;
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    };
    const relLum = ([r, g, b]) => {
      const f = (v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };

    const bgLum = transparentBg ? 1.0 : relLum(parseHex(bgHex));
    const dotLum = relLum(parseHex(dotHex));
    const inverted = dotLum >= bgLum;
    const ratio = (Math.max(bgLum, dotLum) + 0.05) / (Math.min(bgLum, dotLum) + 0.05);

    let status = 'safe';
    let message = `コントラスト比 ${ratio.toFixed(1)}:1（良好）`;
    if (inverted) {
      status = 'danger';
      message = '背景よりドットの方が明るいため（白黒反転）、読み取れない機種があります';
    } else if (ratio < 3.0) {
      status = 'danger';
      message = `コントラスト不足（${ratio.toFixed(1)}:1）— 背景を明るく・ドットを暗くしてください`;
    } else if (ratio < 4.5) {
      status = 'warn';
      message = `コントラストやや低め（${ratio.toFixed(1)}:1）— 暗い場所では読みづらい場合があります`;
    }
    return { ratio, inverted, status, message };
  }

  global.QREngine = {
    encode,
    evaluateCutout,
    getCutoutBounds,
    getByteCapacityH,
    findMinVersionH,
    checkColorContrast
  };
})(window);
