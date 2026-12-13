/* AZIMUTE v3.0.2 — www/js/modules/tac/tac-qr-sync.js
 * Gerador QR Code puro JS (ISO/IEC 18004 Versoes 1-10, Nivel M, Zero Dependencias)
 * + Leitor offline (BarcodeDetector camera/imagem + texto AZQR1) para Pins e Alvos LRF.
 */
(function (global) {
  "use strict";

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  (function initGalois() {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGeneratorPoly(deg) {
    let poly = [1];
    for (let i = 0; i < deg; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const res = new Array(ecCount).fill(0);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res.shift();
      res.push(0);
      if (factor !== 0) {
        for (let j = 0; j < ecCount; j++) {
          res[j] ^= gfMul(gen[j + 1], factor);
        }
      }
    }
    return res;
  }

  // Nivel M (Versoes 1..10): [ver, totalDataCw, ecPerBlock, b1Count, b1DataCw, b2Count, b2DataCw, alignCoords]
  const QR_SPEC_M = [
    null,
    [1, 16, 10, 1, 16, 0, 0, []],
    [2, 28, 16, 1, 28, 0, 0, [6, 18]],
    [3, 44, 26, 1, 44, 0, 0, [6, 22]],
    [4, 64, 18, 2, 32, 0, 0, [6, 26]],
    [5, 86, 24, 2, 43, 0, 0, [6, 30]],
    [6, 108, 16, 4, 27, 0, 0, [6, 34]],
    [7, 124, 18, 4, 31, 0, 0, [6, 22, 38]],
    [8, 154, 22, 2, 38, 2, 39, [6, 24, 42]],
    [9, 182, 22, 3, 36, 2, 37, [6, 26, 46]],
    [10, 216, 26, 4, 43, 1, 44, [6, 28, 50]]
  ];

  function selectQrVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const spec = QR_SPEC_M[v];
      const ccBits = v <= 9 ? 8 : 16;
      const totalDataBits = spec[1] * 8;
      const neededBits = 4 + ccBits + byteLen * 8;
      if (neededBits <= totalDataBits) return spec;
    }
    return null;
  }

  function encodeDataBits(bytes, spec) {
    const ver = spec[0];
    const totalDataCw = spec[1];
    const ccBits = ver <= 9 ? 8 : 16;
    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }
    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, ccBits);
    for (let i = 0; i < bytes.length; i++) pushBits(bytes[i], 8);
    const maxBits = totalDataCw * 8;
    const term = Math.min(4, maxBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);
    const pads = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < maxBits) {
      pushBits(pads[padIdx % 2], 8);
      padIdx++;
    }
    const cw = new Array(totalDataCw);
    for (let i = 0; i < totalDataCw; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      cw[i] = b;
    }
    return cw;
  }

  function interleaveBlocks(dataCw, spec) {
    const ecPerBlock = spec[2];
    const b1 = spec[3], k1 = spec[4];
    const b2 = spec[5], k2 = spec[6];
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = dataCw.slice(offset, offset + k1);
      offset += k1;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const blk = dataCw.slice(offset, offset + k2);
      offset += k2;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecPerBlock));
    }
    const out = [];
    const maxLen = Math.max(k1, k2);
    for (let i = 0; i < maxLen; i++) {
      for (let b = 0; b < dataBlocks.length; b++) {
        if (i < dataBlocks[b].length) out.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < ecBlocks.length; b++) {
        out.push(ecBlocks[b][i]);
      }
    }
    return out;
  }

  function encodeFormatBits(mask) {
    const data = mask & 7; // EC M = 00
    let rem = data << 10;
    for (let i = 4; i >= 0; i--) {
      if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function encodeVersionBits(ver) {
    let rem = ver << 12;
    for (let i = 5; i >= 0; i--) {
      if ((rem >> (i + 12)) & 1) rem ^= 0x1f25 << i;
    }
    return (ver << 12) | rem;
  }

  function buildBaseMatrix(spec) {
    const ver = spec[0];
    const size = 17 + 4 * ver;
    const mod = Array.from({ length: size }, function () { return new Int8Array(size); });
    const isFunc = Array.from({ length: size }, function () { return new Uint8Array(size); });

    function setFunc(r, c, val) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      mod[r][c] = val ? 1 : 0;
      isFunc[r][c] = 1;
    }

    function drawFinder(top, left) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = top + dr, c = left + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const dark = (dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6) &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setFunc(r, c, dark);
        }
      }
    }

    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    for (let i = 8; i < size - 8; i++) {
      setFunc(6, i, i % 2 === 0);
      setFunc(i, 6, i % 2 === 0);
    }

    const aligns = spec[7];
    for (let i = 0; i < aligns.length; i++) {
      for (let j = 0; j < aligns.length; j++) {
        const cr = aligns[i], cc = aligns[j];
        if ((cr === 6 && cc === 6) || (cr === 6 && cc === size - 7) || (cr === size - 7 && cc === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
            setFunc(cr + dr, cc + dc, dark);
          }
        }
      }
    }

    // Reserve format areas + dark module
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        setFunc(8, i, false);
        setFunc(i, 8, false);
      }
    }
    for (let i = 0; i < 8; i++) {
      setFunc(8, size - 1 - i, false);
      if (i < 7) setFunc(size - 1 - i, 8, false);
    }
    setFunc(size - 8, 8, true);

    if (ver >= 7) {
      const vBits = encodeVersionBits(ver);
      for (let i = 0; i < 18; i++) {
        const bit = ((vBits >> i) & 1) === 1;
        const a = Math.floor(i / 3);
        const b = size - 11 + (i % 3);
        setFunc(a, b, bit);
        setFunc(b, a, bit);
      }
    }

    return { ver: ver, size: size, mod: mod, isFunc: isFunc };
  }

  function drawDataAndMask(base, allCodewords) {
    const size = base.size;
    const mod = base.mod.map(function (row) { return Int8Array.from(row); });
    const bits = [];
    for (let i = 0; i < allCodewords.length; i++) {
      for (let b = 7; b >= 0; b--) bits.push((allCodewords[i] >> b) & 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!base.isFunc[r][c]) {
            const bit = bitIdx < bits.length ? bits[bitIdx++] : 0;
            mod[r][c] = bit;
          }
        }
      }
      upward = !upward;
    }

    function applyMaskAndFormat(maskId) {
      const m = mod.map(function (row) { return Int8Array.from(row); });
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (base.isFunc[r][c]) continue;
          let inv = false;
          if (maskId === 0) inv = (r + c) % 2 === 0;
          else if (maskId === 1) inv = r % 2 === 0;
          else if (maskId === 2) inv = c % 3 === 0;
          else if (maskId === 3) inv = (r + c) % 3 === 0;
          else if (maskId === 4) inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          else if (maskId === 5) inv = ((r * c) % 2 + (r * c) % 3) === 0;
          else if (maskId === 6) inv = (((r * c) % 2 + (r * c) % 3) % 2) === 0;
          else inv = (((r + c) % 2 + (r * c) % 3) % 2) === 0;
          if (inv) m[r][c] ^= 1;
        }
      }
      const fmt = encodeFormatBits(maskId);
      for (let i = 0; i <= 5; i++) m[8][i] = (fmt >> i) & 1;
      m[8][7] = (fmt >> 6) & 1;
      m[8][8] = (fmt >> 7) & 1;
      m[7][8] = (fmt >> 8) & 1;
      for (let i = 9; i < 15; i++) m[14 - i][8] = (fmt >> i) & 1;
      for (let i = 0; i < 8; i++) m[8][size - 1 - i] = (fmt >> i) & 1;
      for (let i = 8; i < 15; i++) m[size - 15 + i][8] = (fmt >> i) & 1;
      m[size - 8][8] = 1;
      return m;
    }

    function calcPenalty(m) {
      let pen = 0;
      for (let r = 0; r < size; r++) {
        let runColor = m[r][0], runLen = 1;
        for (let c = 1; c < size; c++) {
          if (m[r][c] === runColor) runLen++;
          else { if (runLen >= 5) pen += 3 + (runLen - 5); runColor = m[r][c]; runLen = 1; }
        }
        if (runLen >= 5) pen += 3 + (runLen - 5);
      }
      for (let c = 0; c < size; c++) {
        let runColor = m[0][c], runLen = 1;
        for (let r = 1; r < size; r++) {
          if (m[r][c] === runColor) runLen++;
          else { if (runLen >= 5) pen += 3 + (runLen - 5); runColor = m[r][c]; runLen = 1; }
        }
        if (runLen >= 5) pen += 3 + (runLen - 5);
      }
      for (let r = 0; r < size - 1; r++) {
        for (let c = 0; c < size - 1; c++) {
          const s = m[r][c] + m[r][c + 1] + m[r + 1][c] + m[r + 1][c + 1];
          if (s === 0 || s === 4) pen += 3;
        }
      }
      return pen;
    }

    let bestMatrix = null;
    let bestScore = Infinity;
    for (let mask = 0; mask < 8; mask++) {
      const cand = applyMaskAndFormat(mask);
      const sc = calcPenalty(cand);
      if (sc < bestScore) {
        bestScore = sc;
        bestMatrix = cand;
      }
    }
    return bestMatrix;
  }

  function generateQrMatrix(text) {
    const bytes = Array.from(new TextEncoder().encode(String(text || "")));
    const spec = selectQrVersion(bytes.length);
    if (!spec) {
      throw new Error("Payload excede capacidade QR Tático offline (máx 213 bytes).");
    }
    const dataCw = encodeDataBits(bytes, spec);
    const fullCw = interleaveBlocks(dataCw, spec);
    const base = buildBaseMatrix(spec);
    const modules = drawDataAndMask(base, fullCw);
    return {
      version: spec[0],
      size: base.size,
      modules: modules,
      byteLength: bytes.length
    };
  }

  function renderQrSvg(text, opts) {
    const qr = generateQrMatrix(text);
    const qz = (opts && typeof opts.quietZone === "number") ? opts.quietZone : 4;
    const dim = qr.size + qz * 2;
    const rects = [];
    for (let r = 0; r < qr.size; r++) {
      for (let c = 0; c < qr.size; c++) {
        if (qr.modules[r][c]) {
          rects.push(`<rect x="${c + qz}" y="${r + qz}" width="1" height="1"/>`);
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" shape-rendering="crispEdges" role="img" aria-label="QR Code Tático Offline">` +
      `<rect width="${dim}" height="${dim}" fill="#FFFFFF"/>` +
      `<g fill="#010101">${rects.join("")}</g></svg>`;
  }

  /* -------------------- Decoder QR Puro JS Offline (Fallback iOS / WebView sem BarcodeDetector) -------------------- */
  const ALIGN_POS_TABLE = [
    null,
    [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
    [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]
  ];
  // Tabelas Versoes 1..10 para EC M(0), L(1), H(2), Q(3): [totalDataCw, ecPerBlk, b1, k1, b2, k2]
  const QR_DEC_SPEC = {
    // EC M (format ec bits = 00)
    M: [
      null,
      [16, 10, 1, 16, 0, 0], [28, 16, 1, 28, 0, 0], [44, 26, 1, 44, 0, 0], [64, 18, 2, 32, 0, 0],
      [86, 24, 2, 43, 0, 0], [108, 16, 4, 27, 0, 0], [124, 18, 4, 31, 0, 0], [154, 22, 2, 38, 2, 39],
      [182, 22, 3, 36, 2, 37], [216, 26, 4, 43, 1, 44]
    ],
    // EC L (format ec bits = 01)
    L: [
      null,
      [19, 7, 1, 19, 0, 0], [34, 10, 1, 34, 0, 0], [55, 15, 1, 55, 0, 0], [80, 20, 1, 80, 0, 0],
      [108, 26, 1, 108, 0, 0], [136, 18, 2, 68, 0, 0], [156, 20, 2, 78, 0, 0], [194, 24, 2, 97, 0, 0],
      [232, 30, 2, 116, 0, 0], [274, 18, 2, 68, 2, 69]
    ],
    // EC Q (format ec bits = 11)
    Q: [
      null,
      [13, 13, 1, 13, 0, 0], [22, 22, 1, 22, 0, 0], [36, 18, 2, 18, 0, 0], [52, 26, 2, 26, 0, 0],
      [72, 18, 2, 18, 2, 18], [96, 24, 4, 24, 0, 0], [108, 18, 2, 14, 4, 15], [132, 22, 4, 18, 2, 19],
      [160, 20, 4, 16, 4, 17], [192, 24, 6, 19, 2, 20]
    ],
    // EC H (format ec bits = 10)
    H: [
      null,
      [9, 17, 1, 9, 0, 0], [16, 28, 1, 16, 0, 0], [26, 22, 2, 13, 0, 0], [36, 16, 4, 9, 0, 0],
      [46, 22, 2, 11, 2, 12], [60, 28, 4, 15, 0, 0], [66, 26, 4, 13, 1, 14], [86, 26, 4, 14, 2, 15],
      [100, 24, 4, 12, 4, 13], [122, 28, 6, 15, 2, 16]
    ]
  };
  const EC_CODE_TO_LEVEL = ["M", "L", "H", "Q"];

  function encodeAnyFormatBits(ecIdx, mask) {
    const data = ((ecIdx & 3) << 3) | (mask & 7);
    let rem = data << 10;
    for (let i = 4; i >= 0; i--) {
      if ((rem >> (i + 10)) & 1) rem ^= 0x537 << i;
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  function decodeBestFormat(rawFmt15) {
    let best = null;
    let bestDist = 16;
    for (let ec = 0; ec < 4; ec++) {
      for (let mask = 0; mask < 8; mask++) {
        const expected = encodeAnyFormatBits(ec, mask);
        let diff = rawFmt15 ^ expected;
        let dist = 0;
        while (diff) { dist += diff & 1; diff >>>= 1; }
        if (dist < bestDist) {
          bestDist = dist;
          best = { ecLevel: EC_CODE_TO_LEVEL[ec], mask: mask, dist: dist };
        }
      }
    }
    return best && bestDist <= 3 ? best : null;
  }

  function buildFuncMaskForSize(ver) {
    const aligns = ALIGN_POS_TABLE[ver] || [];
    return buildBaseMatrix([ver, 0, 0, 0, 0, 0, 0, aligns]).isFunc;
  }

  function rsCheckBlock(block, ecCount) {
    const gen = rsGeneratorPoly(ecCount);
    const total = block.length;
    const rem = rsRemainder(block.slice(0, total - ecCount), ecCount);
    for (let i = 0; i < ecCount; i++) {
      if (rem[i] !== block[total - ecCount + i]) return false;
    }
    return true;
  }

  function decodeBytesFromModules(grid, size) {
    const ver = Math.round((size - 17) / 4);
    if (ver < 1 || ver > 10 || (17 + 4 * ver) !== size) return null;

    let fmt1 = 0;
    for (let i = 0; i <= 5; i++) fmt1 |= (grid[8][i] ? 1 : 0) << i;
    fmt1 |= (grid[8][7] ? 1 : 0) << 6;
    fmt1 |= (grid[8][8] ? 1 : 0) << 7;
    fmt1 |= (grid[7][8] ? 1 : 0) << 8;
    for (let i = 9; i < 15; i++) fmt1 |= (grid[14 - i][8] ? 1 : 0) << i;

    let fmt2 = 0;
    for (let i = 0; i < 7; i++) fmt2 |= (grid[size - 1 - i][8] ? 1 : 0) << i;
    for (let i = 7; i < 15; i++) fmt2 |= (grid[8][size - 15 + i] ? 1 : 0) << i;

    const fmt = decodeBestFormat(fmt1) || decodeBestFormat(fmt2);
    if (!fmt) return null;

    const specList = QR_DEC_SPEC[fmt.ecLevel];
    const spec = specList && specList[ver];
    if (!spec) return null;

    const totalDataCw = spec[0], ecPerBlk = spec[1], b1 = spec[2], k1 = spec[3], b2 = spec[4], k2 = spec[5];
    const isFunc = buildFuncMaskForSize(ver);
    const bits = [];
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = right - dx;
          if (!isFunc[r][c]) {
            let v = grid[r][c] ? 1 : 0;
            let inv = false;
            const mId = fmt.mask;
            if (mId === 0) inv = (r + c) % 2 === 0;
            else if (mId === 1) inv = r % 2 === 0;
            else if (mId === 2) inv = c % 3 === 0;
            else if (mId === 3) inv = (r + c) % 3 === 0;
            else if (mId === 4) inv = (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
            else if (mId === 5) inv = ((r * c) % 2 + (r * c) % 3) === 0;
            else if (mId === 6) inv = (((r * c) % 2 + (r * c) % 3) % 2) === 0;
            else inv = (((r + c) % 2 + (r * c) % 3) % 2) === 0;
            if (inv) v ^= 1;
            bits.push(v);
          }
        }
      }
      upward = !upward;
    }

    const totalCw = totalDataCw + (b1 + b2) * ecPerBlk;
    if (bits.length < totalCw * 8) return null;
    const allCw = new Array(totalCw);
    for (let i = 0; i < totalCw; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      allCw[i] = b;
    }

    const dataOut = [];
    const blocks = [];
    for (let b = 0; b < b1; b++) blocks.push({ k: k1, data: [], ec: [] });
    for (let b = 0; b < b2; b++) blocks.push({ k: k2, data: [], ec: [] });

    let p = 0;
    const maxK = Math.max(k1, k2);
    for (let i = 0; i < maxK; i++) {
      for (let b = 0; b < blocks.length; b++) {
        if (i < blocks[b].k) blocks[b].data.push(allCw[p++]);
      }
    }
    for (let i = 0; i < ecPerBlk; i++) {
      for (let b = 0; b < blocks.length; b++) blocks[b].ec.push(allCw[p++]);
    }
    for (let b = 0; b < blocks.length; b++) {
      const fullBlk = blocks[b].data.concat(blocks[b].ec);
      if (!rsCheckBlock(fullBlk, ecPerBlk)) return null;
      for (let j = 0; j < blocks[b].data.length; j++) dataOut.push(blocks[b].data[j]);
    }

    const bitStream = [];
    for (let i = 0; i < dataOut.length; i++) {
      for (let j = 7; j >= 0; j--) bitStream.push((dataOut[i] >> j) & 1);
    }
    let bp = 0;
    function readBits(n) {
      if (bp + n > bitStream.length) return -1;
      let val = 0;
      for (let i = 0; i < n; i++) val = (val << 1) | bitStream[bp++];
      return val;
    }
    const mode = readBits(4);
    if (mode !== 4) return null; // Byte mode (0100)
    const countBits = ver <= 9 ? 8 : 16;
    const byteCount = readBits(countBits);
    if (byteCount <= 0 || bp + byteCount * 8 > bitStream.length) return null;
    const rawBytes = new Uint8Array(byteCount);
    for (let i = 0; i < byteCount; i++) rawBytes[i] = readBits(8);
    return new TextDecoder().decode(rawBytes);
  }

  function decodeQrFromImageData(imgData) {
    if (!imgData || !imgData.data || !imgData.width || !imgData.height) return null;
    const w = imgData.width, h = imgData.height, rgba = imgData.data;
    const luma = new Uint8Array(w * h);
    let minL = 255, maxL = 0;
    for (let i = 0, j = 0; i < luma.length; i++, j += 4) {
      const y = (rgba[j] * 77 + rgba[j + 1] * 150 + rgba[j + 2] * 29) >> 8;
      luma[i] = y;
      if (y < minL) minL = y;
      if (y > maxL) maxL = y;
    }
    if (maxL - minL < 20) return null;
    const thresh = (minL + maxL) >> 1;
    const isDark = function (x, y) {
      const ix = Math.round(x), iy = Math.round(y);
      if (ix < 0 || iy < 0 || ix >= w || iy >= h) return false;
      return luma[iy * w + ix] < thresh;
    };

    // 1. Tenta detectar os 3 padrões localizadores 1:1:3:1:1 (funciona em fotos e imagens)
    const candidates = [];
    function checkRatio(c) {
      const total = c[0] + c[1] + c[2] + c[3] + c[4];
      if (total < 7) return false;
      const u = total / 7;
      const tol = u * 0.55;
      return Math.abs(c[0] - u) < tol && Math.abs(c[1] - u) < tol &&
        Math.abs(c[2] - 3 * u) < 3 * tol && Math.abs(c[3] - u) < tol && Math.abs(c[4] - u) < tol;
    }
    function crossCheckVertical(cx, startY, maxSpan) {
      let y = startY;
      const sc = [0, 0, 0, 0, 0];
      while (y >= 0 && isDark(cx, y)) { sc[2]++; y--; }
      if (y < 0) return -1;
      while (y >= 0 && !isDark(cx, y) && sc[1] <= maxSpan) { sc[1]++; y--; }
      if (y < 0 || sc[1] > maxSpan) return -1;
      while (y >= 0 && isDark(cx, y) && sc[0] <= maxSpan) { sc[0]++; y--; }
      y = startY + 1;
      while (y < h && isDark(cx, y)) { sc[2]++; y++; }
      if (y >= h) return -1;
      while (y < h && !isDark(cx, y) && sc[3] <= maxSpan) { sc[3]++; y++; }
      if (y >= h || sc[3] > maxSpan) return -1;
      while (y < h && isDark(cx, y) && sc[4] <= maxSpan) { sc[4]++; y++; }
      if (!checkRatio(sc)) return -1;
      return (y - sc[4] - sc[3] - sc[2] / 2);
    }

    const rowStep = Math.max(1, Math.floor(h / 180));
    for (let y = 0; y < h; y += rowStep) {
      const sc = [0, 0, 0, 0, 0];
      let state = 0;
      for (let x = 0; x < w; x++) {
        const dark = luma[y * w + x] < thresh;
        if (dark) {
          if (state === 1 || state === 3) state++;
          sc[state]++;
        } else {
          if (state === 4) {
            if (checkRatio(sc)) {
              const tot = sc[0] + sc[1] + sc[2] + sc[3] + sc[4];
              const cx = x - sc[4] - sc[3] - sc[2] / 2;
              const cy = crossCheckVertical(cx, y, tot / 3.5);
              if (cy >= 0) {
                const mod = tot / 7;
                let merged = false;
                for (let k = 0; k < candidates.length; k++) {
                  const pt = candidates[k];
                  if (Math.hypot(pt.x - cx, pt.y - cy) < Math.max(mod * 2.5, 8)) {
                    const n = pt.n + 1;
                    pt.x = (pt.x * pt.n + cx) / n;
                    pt.y = (pt.y * pt.n + cy) / n;
                    pt.mod = (pt.mod * pt.n + mod) / n;
                    pt.n = n;
                    merged = true;
                    break;
                  }
                }
                if (!merged) candidates.push({ x: cx, y: cy, mod: mod, n: 1 });
              }
            }
            sc[0] = sc[2]; sc[1] = sc[3]; sc[2] = sc[4]; sc[3] = 1; sc[4] = 0;
            state = 3;
          } else {
            if (state === 0 || state === 2) state++;
            sc[state]++;
          }
        }
      }
    }

    function tryDecodeFinderTriplet(p0, p1, p2) {
      const pts = [p0, p1, p2];
      const d01 = Math.hypot(p0.x - p1.x, p0.y - p1.y);
      const d12 = Math.hypot(p1.x - p2.x, p1.y - p2.y);
      const d02 = Math.hypot(p0.x - p2.x, p0.y - p2.y);
      let tl, a, b;
      if (d12 >= d01 && d12 >= d02) { tl = pts[0]; a = pts[1]; b = pts[2]; }
      else if (d02 >= d01 && d02 >= d12) { tl = pts[1]; a = pts[0]; b = pts[2]; }
      else { tl = pts[2]; a = pts[0]; b = pts[1]; }
      // Produto vetorial para distinguir TR vs BL em coordenadas de tela (+X direita, +Y baixo)
      const cross = (a.x - tl.x) * (b.y - tl.y) - (a.y - tl.y) * (b.x - tl.x);
      const tr = cross > 0 ? a : b;
      const bl = cross > 0 ? b : a;
      const modAvg = (tl.mod + tr.mod + bl.mod) / 3;
      const dTop = Math.hypot(tr.x - tl.x, tr.y - tl.y);
      const dLeft = Math.hypot(bl.x - tl.x, bl.y - tl.y);
      const spanMod = Math.round(((dTop + dLeft) * 0.5) / modAvg);
      const estSize = spanMod + 7;
      for (let dv = 0; dv <= 2; dv++) {
        for (const sgn of (dv === 0 ? [0] : [-dv, dv])) {
          const candRaw = estSize + sgn;
          const ver = Math.round((candRaw - 17) / 4);
          if (ver < 1 || ver > 10) continue;
          const size = 17 + 4 * ver;
          const span = size - 7;
          const ux = (tr.x - tl.x) / span, uy = (tr.y - tl.y) / span;
          const vx = (bl.x - tl.x) / span, vy = (bl.y - tl.y) / span;
          const ox = tl.x - 3 * ux - 3 * vx;
          const oy = tl.y - 3 * uy - 3 * vy;
          const grid = Array.from({ length: size }, function () { return new Int8Array(size); });
          for (let r = 0; r < size; r++) {
            for (let c = 0; c < size; c++) {
              const px = ox + c * ux + r * vx;
              const py = oy + c * uy + r * vy;
              let votes = 0;
              for (let dr = -1; dr <= 1; dr++) {
                for (let dc = -1; dc <= 1; dc++) {
                  if (isDark(px + dc * 0.22 * modAvg, py + dr * 0.22 * modAvg)) votes++;
                }
              }
              grid[r][c] = votes >= 5 ? 1 : 0;
            }
          }
          const txt = decodeBytesFromModules(grid, size);
          if (txt) return txt;
        }
      }
      return null;
    }

    if (candidates.length >= 3) {
      candidates.sort(function (a, b) { return b.n - a.n; });
      const topC = candidates.slice(0, Math.min(candidates.length, 6));
      for (let i = 0; i < topC.length; i++) {
        for (let j = i + 1; j < topC.length; j++) {
          for (let k = j + 1; k < topC.length; k++) {
            const decoded = tryDecodeFinderTriplet(topC[i], topC[j], topC[k]);
            if (decoded) return decoded;
          }
        }
      }
    }

    // 2. Fallback caixa delimitadora alinhada ao eixo (SVG/PNG nítidos)
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (luma[y * w + x] < thresh) {
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX > minX + 16 && maxY > minY + 16) {
      const bw = maxX - minX + 1, bh = maxY - minY + 1;
      for (let ver = 1; ver <= 10; ver++) {
        const size = 17 + 4 * ver;
        const stepX = bw / size, stepY = bh / size;
        if (stepX < 1 || stepY < 1) continue;
        const grid = Array.from({ length: size }, function () { return new Int8Array(size); });
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            grid[r][c] = isDark(minX + (c + 0.5) * stepX, minY + (r + 0.5) * stepY) ? 1 : 0;
          }
        }
        const decoded = decodeBytesFromModules(grid, size);
        if (decoded) return decoded;
      }
    }
    return null;
  }

  /* -------------------- Codec Compacto de Alvos/Pins AZQR1 -------------------- */
  function encodeTacticalPayload(item) {
    if (!item || typeof item !== "object") return "";
    const kind = String(item.kind || "PIN").toUpperCase();
    const lat = Number(item.lat).toFixed(6);
    const lng = Number(item.lng).toFixed(6);
    const label = String(item.label || item.rawTitle || "ALVO").replace(/\|/g, "/").trim().slice(0, 40);
    const color = String(item.colorHex || "#EF4444").replace(/\|/g, "").slice(0, 12);
    const ptype = String(item.pinType || item.type || "custom").replace(/\|/g, "").slice(0, 16);
    const meta = String(item.note || item.iconId || "").replace(/\|/g, "/").trim().slice(0, 48);
    return `AZQR1|${kind}|${lat}|${lng}|${label}|${color}|${ptype}|${meta}`;
  }

  function parseTacticalPayload(raw) {
    const s = String(raw || "").trim();
    if (!s) return null;
    if (s.startsWith("AZQR1|")) {
      const parts = s.split("|");
      const lat = Number(parts[2]);
      const lng = Number(parts[3]);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return {
        kind: (parts[1] || "PIN").toUpperCase(),
        lat: lat,
        lng: lng,
        label: parts[4] || "ALVO QR",
        colorHex: parts[5] || "#EF4444",
        pinType: parts[6] || "custom",
        meta: parts[7] || ""
      };
    }
    try {
      const obj = JSON.parse(s);
      if (obj && Number.isFinite(Number(obj.lat)) && Number.isFinite(Number(obj.lng))) {
        return {
          kind: String(obj.kind || "PIN").toUpperCase(),
          lat: Number(obj.lat),
          lng: Number(obj.lng),
          label: String(obj.label || obj.name || "ALVO QR"),
          colorHex: String(obj.colorHex || "#EF4444"),
          pinType: String(obj.type || obj.pinType || "custom"),
          meta: String(obj.meta || obj.note || "")
        };
      }
    } catch (_) {}
    return null;
  }

  function applyImportedTarget(rawStr) {
    const sTrim = String(rawStr || "").trim();
    if (sTrim.startsWith("AZINV1|") || sTrim.indexOf("az_invite=") >= 0 || /^TRN-[A-Z0-9]{4,10}$/i.test(sTrim)) {
      const inv = parseShiftInvite(sTrim);
      if (!inv || !inv.ok) return { ok: false, error: (inv && inv.error) || "Convite invalido." };
      if (global.AzRedeMensagens && typeof global.AzRedeMensagens.openInvitePrompt === "function") {
        global.AzRedeMensagens.openInvitePrompt(inv);
        return { ok: true, invite: inv };
      }
      return acceptShiftInvite(inv, {});
    }
    const parsed = parseTacticalPayload(rawStr);
    if (!parsed) return { ok: false, error: "Código QR Tático inválido." };
    const tacApi = global.AzTac;
    const rt = global.AzRuntime;

    if (parsed.kind === "LRF" || parsed.kind === "DRONE_LRF") {
      const targetEvt = {
        lat: parsed.lat,
        lng: parsed.lng,
        altM: 0,
        lrfTarget: { lat: parsed.lat, lng: parsed.lng, label: parsed.label, altM: 0 },
        source: "qr-offline"
      };
      if (rt && rt.events) {
        const topic = (global.AzContracts && global.AzContracts.TOPICS.DRONE_TELEMETRY) || "drone:telemetry";
        rt.events.emit(topic, targetEvt);
      }
    }

    if (tacApi && typeof tacApi.upsertTacticalPin === "function") {
      tacApi.upsertTacticalPin({
        id: "qr_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
        type: parsed.pinType || (parsed.kind === "LRF" ? "gpe" : "custom"),
        label: parsed.label,
        rawTitle: parsed.label,
        colorHex: parsed.colorHex || "#EF4444",
        iconId: parsed.meta && parsed.meta.length < 18 ? parsed.meta : "alvo",
        lat: parsed.lat,
        lng: parsed.lng
      }, false);
      const map = tacApi.getActiveMap && tacApi.getActiveMap();
      if (map && typeof map.flyTo === "function") {
        map.flyTo({ center: [parsed.lng, parsed.lat], zoom: Math.max(map.getZoom(), 16.5), essential: true });
      }
      if (typeof tacApi.showToast === "function") {
        tacApi.showToast("QR importado: " + parsed.label);
      }
    }
    return { ok: true, target: parsed };
  }

  /* -------------------- UI Modal <dialog> Offline QR -------------------- */
  let activeCamStream = null;
  let scanTimer = null;

  function stopQrCamera() {
    if (scanTimer) { clearInterval(scanTimer); scanTimer = null; }
    if (activeCamStream) {
      activeCamStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      activeCamStream = null;
    }
    const wrap = document.getElementById("azQrCamWrap");
    if (wrap) wrap.style.display = "none";
  }

  function showPayloadInDialog(payloadObj) {
    const dlg = document.getElementById("azQrSyncDialog");
    if (!dlg) return;
    const text = typeof payloadObj === "string" ? payloadObj : encodeTacticalPayload(payloadObj);
    const svgWrap = document.getElementById("azQrSvgContainer");
    const codeText = document.getElementById("azQrRawCodeText");
    if (svgWrap && text) {
      try {
        svgWrap.innerHTML = renderQrSvg(text, { quietZone: 4 });
      } catch (err) {
        svgWrap.textContent = err.message;
      }
    }
    if (codeText) codeText.textContent = text || "Sem ponto selecionado";
    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "open");
    }
  }

  function openShareCurrentContext(customObj) {
    let target = customObj;
    if (!target && global.AzTac && global.AzTac.tac) {
      const t = global.AzTac.tac;
      if (t.editingPinId) {
        const p = (t.pins || []).find(function (x) { return x.id === t.editingPinId; });
        if (p) target = { kind: "PIN", lat: p.lat, lng: p.lng, label: p.rawTitle || p.label, colorHex: p.colorHex, pinType: p.type, meta: p.iconId };
      }
      if (!target && t.myPos) {
        target = { kind: "QTH", lat: t.myPos.lat, lng: t.myPos.lng, label: (t.myQra || "OP") + " QTH", colorHex: "#C5A869", pinType: "vtr" };
      }
    }
    if (!target) {
      target = { kind: "PIN", lat: -19.9162, lng: -44.0809, label: "SEDE 18º BPM", colorHex: "#C5A869", pinType: "custom" };
    }
    showPayloadInDialog(target);
  }

  function bindQrDialogUi() {
    const dlg = document.getElementById("azQrSyncDialog");
    if (!dlg || dlg._azQrBound) return;
    dlg._azQrBound = true;

    const closeBtn = document.getElementById("azQrCloseBtn");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        stopQrCamera();
        if (typeof dlg.close === "function") dlg.close();
        else dlg.removeAttribute("open");
      });
    }
    dlg.addEventListener("close", stopQrCamera);

    const copyBtn = document.getElementById("azQrCopyPayloadBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async function () {
        const txt = document.getElementById("azQrRawCodeText")?.textContent || "";
        if (!txt) return;
        try { await navigator.clipboard.writeText(txt); } catch (_) {}
        if (global.AzTac && global.AzTac.showToast) global.AzTac.showToast("Código QR Tático copiado.");
      });
    }

    const importBtn = document.getElementById("azQrImportApplyBtn");
    if (importBtn) {
      importBtn.addEventListener("click", function () {
        const inp = document.getElementById("azQrImportInput");
        const val = inp ? inp.value.trim() : "";
        const res = applyImportedTarget(val);
        if (res.ok) {
          if (inp) inp.value = "";
          if (typeof dlg.close === "function") dlg.close();
        } else if (global.AzTac && global.AzTac.showToast) {
          global.AzTac.showToast(res.error, 3200, true);
        }
      });
    }

    const camBtn = document.getElementById("azQrStartCamBtn");
    if (camBtn) {
      camBtn.addEventListener("click", async function () {
        const video = document.getElementById("azQrScanVideo");
        const wrap = document.getElementById("azQrCamWrap");
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          if (global.AzTac && global.AzTac.showToast) {
            global.AzTac.showToast("Câmera indisponível neste ambiente — use Imagem ou Colar.", 3600);
          }
          return;
        }
        try {
          activeCamStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
          if (video) {
            video.srcObject = activeCamStream;
            await video.play();
          }
          if (wrap) wrap.style.display = "block";
          const hasNativeDet = ("BarcodeDetector" in global);
          const detector = hasNativeDet ? new global.BarcodeDetector({ formats: ["qr_code"] }) : null;
          const offCv = !hasNativeDet ? document.createElement("canvas") : null;
          const offCtx = offCv ? offCv.getContext("2d", { willReadFrequently: true }) : null;
          scanTimer = setInterval(async function () {
            if (!video || video.readyState < 2) return;
            try {
              let rawVal = "";
              if (detector) {
                const codes = await detector.detect(video);
                if (codes && codes.length && codes[0].rawValue) rawVal = codes[0].rawValue;
              } else if (offCv && offCtx && video.videoWidth > 0 && video.videoHeight > 0) {
                const sc = Math.min(1, 560 / Math.max(video.videoWidth, video.videoHeight));
                offCv.width = Math.max(64, Math.round(video.videoWidth * sc));
                offCv.height = Math.max(64, Math.round(video.videoHeight * sc));
                offCtx.drawImage(video, 0, 0, offCv.width, offCv.height);
                const imgData = offCtx.getImageData(0, 0, offCv.width, offCv.height);
                rawVal = decodeQrFromImageData(imgData) || "";
              }
              if (rawVal) {
                const res = applyImportedTarget(rawVal);
                if (res.ok) {
                  stopQrCamera();
                  if (typeof dlg.close === "function") dlg.close();
                }
              }
            } catch (_) {}
          }, 300);
        } catch (err) {
          if (global.AzTac && global.AzTac.showToast) global.AzTac.showToast("Câmera indisponível: " + err.message, 3200, true);
        }
      });
    }

    const imgInput = document.getElementById("azQrImageFileInput");
    if (imgInput) {
      imgInput.addEventListener("change", async function () {
        const file = imgInput.files && imgInput.files[0];
        if (!file) return;
        try {
          let rawVal = "";
          if ("BarcodeDetector" in global) {
            const bmp = await createImageBitmap(file);
            const detector = new global.BarcodeDetector({ formats: ["qr_code"] });
            const codes = await detector.detect(bmp);
            if (codes && codes.length && codes[0].rawValue) rawVal = codes[0].rawValue;
          }
          if (!rawVal) {
            const bmp = await createImageBitmap(file);
            const cv = document.createElement("canvas");
            const sc = Math.min(1, 680 / Math.max(bmp.width || 1, bmp.height || 1));
            cv.width = Math.max(64, Math.round((bmp.width || 256) * sc));
            cv.height = Math.max(64, Math.round((bmp.height || 256) * sc));
            const ctx = cv.getContext("2d", { willReadFrequently: true });
            ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
            rawVal = decodeQrFromImageData(ctx.getImageData(0, 0, cv.width, cv.height)) || "";
          }
          if (rawVal) {
            const res = applyImportedTarget(rawVal);
            if (res.ok && typeof dlg.close === "function") dlg.close();
          } else if (global.AzTac && global.AzTac.showToast) {
            global.AzTac.showToast("Nenhum QR detectado na imagem.", 3000, true);
          }
        } catch (err) {
          if (global.AzTac && global.AzTac.showToast) global.AzTac.showToast("Falha ao ler imagem QR.", 3000, true);
        } finally {
          imgInput.value = "";
        }
      });
    }
  }

  /* -------------------- FASE 5: CONVITES DE TURNO POR QR CODE / CODIGO TEMPORARIO / LINK -------------------- */
  const SHIFT_INVITES_KEY = "az_shift_invites_v1";
  const DEFAULT_SHIFT_HOURS = 12;

  function readShiftInvitesMap() {
    try {
      if (typeof localStorage === "undefined") return {};
      const obj = JSON.parse(localStorage.getItem(SHIFT_INVITES_KEY) || "{}");
      return (obj && typeof obj === "object" && !Array.isArray(obj)) ? obj : {};
    } catch (_) {
      return {};
    }
  }

  function writeShiftInvitesMap(mapObj) {
    try {
      if (typeof localStorage === "undefined") return;
      const now = Date.now();
      const cleaned = {};
      Object.keys(mapObj || {}).forEach(function (k) {
        const it = mapObj[k];
        if (it && (Number(it.expiresAt) || 0) > now - 3600000) cleaned[k] = it;
      });
      localStorage.setItem(SHIFT_INVITES_KEY, JSON.stringify(cleaned));
    } catch (_) {}
  }

  function randomUpperCode(len) {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < (len || 6); i++) {
      out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    return out;
  }

  function buildInviteShareLink(qrPayload) {
    let base = "https://azimute.local/";
    try {
      if (typeof location !== "undefined" && location.origin && location.origin !== "null") {
        base = location.origin + (location.pathname || "/");
      }
    } catch (_) {}
    return base + (base.indexOf("?") >= 0 ? "&" : "?") + "az_invite=" + encodeURIComponent(qrPayload);
  }

  function createShiftInvite(opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const tac = global.azTacState || global.azimuteTacState || {};
    const roomCode = String(o.roomCode || tac.roomCode || ("TRN" + randomUpperCode(4))).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 18) || "TURNO01";
    const tempCode = String(o.tempCode || ("TRN-" + randomUpperCode(6))).trim().toUpperCase();
    const shiftHours = Math.max(1, Math.min(36, Number(o.shiftHours) || DEFAULT_SHIFT_HOURS));
    const now = Date.now();
    const expiresAt = Number(o.expiresAt) > now ? Number(o.expiresAt) : (now + Math.round(shiftHours * 3600000));
    const garrisonColorId = String(o.garrisonColorId || tac.myGarrisonColorId || tac.myColorId || "ouro").trim().toLowerCase().slice(0, 16);
    const pttChannel = String(o.pttChannel || tac.mySubroomId || "geral").trim().toLowerCase().replace(/\|/g, "").slice(0, 20) || "geral";
    const admUid = String(o.admUid || tac.myId || "adm_local").replace(/\|/g, "").slice(0, 32);
    const admQra = String(o.admQra || tac.myQra || "CMT").replace(/\|/g, "").slice(0, 20);
    const requireAdmApproval = o.requireAdmApproval !== false;
    const preViewKey = String(o.viewKey || "").trim().toUpperCase().replace(/\|/g, "").slice(0, 16);

    const qrPayload = [
      "AZINV1",
      roomCode,
      tempCode,
      String(expiresAt),
      garrisonColorId,
      pttChannel,
      admUid,
      requireAdmApproval ? "1" : "0",
      admQra,
      preViewKey
    ].join("|");

    const shareUrl = buildInviteShareLink(qrPayload);
    let qrSvg = "";
    try { qrSvg = renderQrSvg(qrPayload, { moduleSize: 4, margin: 2, dark: "#0D0D0D", light: "#C5A869" }); } catch (_) {}

    const record = {
      kind: "SHIFT_INVITE",
      roomCode: roomCode,
      tempCode: tempCode,
      createdAt: now,
      expiresAt: expiresAt,
      shiftHours: shiftHours,
      garrisonColorId: garrisonColorId,
      pttChannel: pttChannel,
      admUid: admUid,
      admQra: admQra,
      requireAdmApproval: requireAdmApproval,
      viewKey: preViewKey,
      qrPayload: qrPayload,
      shareUrl: shareUrl,
      qrSvg: qrSvg
    };

    const mapObj = readShiftInvitesMap();
    mapObj[tempCode] = record;
    writeShiftInvitesMap(mapObj);

    if (global.AzTeamPanel && typeof global.AzTeamPanel.claimRoomAdm === "function") {
      global.AzTeamPanel.claimRoomAdm(roomCode);
    }
    return record;
  }

  function parseShiftInvite(rawOrUrl) {
    let s = String(rawOrUrl || "").trim();
    if (!s) return null;

    if (s.indexOf("az_invite=") >= 0) {
      const m = s.match(/[?&]az_invite=([^&#]+)/);
      if (m && m[1]) {
        try { s = decodeURIComponent(m[1]); } catch (_) { s = m[1]; }
      }
    }

    if (/^TRN-[A-Z0-9]{4,10}$/i.test(s)) {
      const mapObj = readShiftInvitesMap();
      const hit = mapObj[s.toUpperCase()];
      if (hit && hit.qrPayload) s = hit.qrPayload;
      else {
        return {
          ok: false,
          error: "Codigo temporario nao localizado neste dispositivo — escaneie o QR ou use o link completo."
        };
      }
    }

    if (!s.startsWith("AZINV1|")) return null;
    const parts = s.split("|");
    if (parts.length < 8) return { ok: false, error: "Convite de turno malformado." };
    const roomCode = String(parts[1] || "").trim().toUpperCase();
    const tempCode = String(parts[2] || "").trim().toUpperCase();
    const expiresAt = Number(parts[3] || 0);
    if (!roomCode || !tempCode || !Number.isFinite(expiresAt)) {
      return { ok: false, error: "Dados do convite de turno incompletos." };
    }
    const now = Date.now();
    const expired = now > expiresAt;
    return {
      ok: !expired,
      expired: expired,
      error: expired ? "Convite de turno expirado (validade encerrada)." : "",
      roomCode: roomCode,
      tempCode: tempCode,
      expiresAt: expiresAt,
      remainingMin: expired ? 0 : Math.max(1, Math.round((expiresAt - now) / 60000)),
      garrisonColorId: String(parts[4] || "ouro").trim().toLowerCase(),
      pttChannel: String(parts[5] || "geral").trim().toLowerCase(),
      admUid: String(parts[6] || ""),
      requireAdmApproval: parts[7] !== "0",
      admQra: String(parts[8] || "ADM"),
      viewKey: String(parts[9] || ""),
      qrPayload: s
    };
  }

  async function shareShiftInviteLink(inviteObj) {
    const inv = (inviteObj && inviteObj.qrPayload) ? inviteObj : createShiftInvite(inviteObj || {});
    const text = "Convite Guarnicao AZIMUTE | Sala: " + inv.roomCode + " | Codigo de Turno: " + inv.tempCode + " | Canal PTT: " + inv.pttChannel.toUpperCase() + " | Link: " + inv.shareUrl;
    let shared = false;
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({ title: "Convite Turno " + inv.roomCode, text: text, url: inv.shareUrl });
        shared = true;
      }
    } catch (_) {}
    if (!shared) {
      try {
        if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
          await navigator.clipboard.writeText(text);
          shared = true;
        }
      } catch (_) {}
    }
    if (global.AzTac && typeof global.AzTac.showToast === "function") {
      global.AzTac.showToast("Link e codigo de turno (" + inv.tempCode + ") prontos para envio.");
    }
    return { ok: true, shared: shared, text: text, invite: inv };
  }

  function acceptShiftInvite(rawOrInvite, acceptOpts) {
    const parsed = (rawOrInvite && typeof rawOrInvite === "object" && rawOrInvite.roomCode)
      ? (rawOrInvite.qrPayload ? parseShiftInvite(rawOrInvite.qrPayload) : Object.assign({ ok: Date.now() <= (Number(rawOrInvite.expiresAt) || Infinity) }, rawOrInvite))
      : parseShiftInvite(rawOrInvite);
    if (!parsed || !parsed.ok) {
      return { ok: false, error: (parsed && parsed.error) || "Convite de turno invalido ou expirado." };
    }
    const o = (acceptOpts && typeof acceptOpts === "object") ? acceptOpts : {};
    const tac = global.azTacState || global.azimuteTacState || null;
    const tacApi = global.AzTac || null;
    const qra = String(o.indicativo || o.qra || (tac && tac.myQra) || "INTEGRANTE").trim().toUpperCase().slice(0, 20) || "INTEGRANTE";
    const colorId = String(o.colorId || parsed.garrisonColorId || (tac && tac.myColorId) || "ouro").trim().toLowerCase();
    const garrisonColorId = String(o.garrisonColorId || parsed.garrisonColorId || colorId).trim().toLowerCase();
    const pttChannel = String(o.pttChannel || parsed.pttChannel || "geral").trim().toLowerCase() || "geral";
    const crewRole = String(o.crewRole || (tac && tac.myCrewRole) || "P1").trim().toUpperCase();

    if (tac) {
      tac.myQra = qra;
      tac.myColorId = colorId;
      tac.myGarrisonColorId = garrisonColorId;
      try {
        localStorage.setItem("az_tac_qra", qra);
        localStorage.setItem("az_tac_color", colorId);
        localStorage.setItem("az_tac_garrison_color_v1", garrisonColorId);
      } catch (_) {}
    }

    if (tacApi && typeof tacApi.applyCrewRole === "function") {
      tacApi.applyCrewRole(crewRole);
    } else if (tac) {
      tac.myCrewRole = crewRole;
    }

    if (tacApi && typeof tacApi.verifyAndJoinRoom === "function") {
      tacApi.verifyAndJoinRoom({ qra: qra, room: parsed.roomCode, password: String(o.password || ""), bypassPassFromInvite: true });
    } else if (tac) {
      tac.roomCode = parsed.roomCode;
      tac.roomJoined = true;
    }

    if (global.AzTeamPanel) {
      if (pttChannel && pttChannel !== "geral" && typeof global.AzTeamPanel.addOrRenameSubroom === "function") {
        const subList = (tac && Array.isArray(tac.subrooms)) ? tac.subrooms : [];
        if (!subList.some(function (s) { return s.id === pttChannel; })) {
          global.AzTeamPanel.addOrRenameSubroom(null, pttChannel.toUpperCase(), true);
        } else if (typeof global.AzTeamPanel.setMySubroom === "function") {
          global.AzTeamPanel.setMySubroom(pttChannel);
        }
      } else if (typeof global.AzTeamPanel.setMySubroom === "function") {
        global.AzTeamPanel.setMySubroom("geral");
      }

      if (parsed.requireAdmApproval && typeof global.AzTeamPanel.submitJoinAccessRequest === "function") {
        global.AzTeamPanel.submitJoinAccessRequest({
          roomCode: parsed.roomCode,
          tempCode: parsed.tempCode,
          admUid: parsed.admUid,
          qra: qra,
          crewRole: crewRole,
          colorId: colorId,
          pttChannel: pttChannel,
          viewKey: String(o.viewKey || parsed.viewKey || ""),
          requestedScopes: Array.isArray(o.requestedScopes) ? o.requestedScopes : ["pins", "flags", "stagePlans"]
        });
      }
    }

    if (typeof global.azimuteRepublishNow === "function") {
      try { global.azimuteRepublishNow("invite_accepted"); } catch (_) {}
    }
    if (tacApi && typeof tacApi.renderOnlineMembersList === "function") {
      tacApi.renderOnlineMembersList();
    }
    if (tacApi && typeof tacApi.showToast === "function") {
      tacApi.showToast("Integrado na sala " + parsed.roomCode + " (" + qra + " • " + crewRole + " • PTT " + pttChannel.toUpperCase() + ").");
    }

    return {
      ok: true,
      roomCode: parsed.roomCode,
      tempCode: parsed.tempCode,
      qra: qra,
      crewRole: crewRole,
      colorId: colorId,
      garrisonColorId: garrisonColorId,
      pttChannel: pttChannel,
      awaitingAdmApproval: Boolean(parsed.requireAdmApproval)
    };
  }

  global.AzQrSync = {
    generateQrMatrix: generateQrMatrix,
    renderQrSvg: renderQrSvg,
    decodeImageData: decodeQrFromImageData,
    encodeTacticalPayload: encodeTacticalPayload,
    parseTacticalPayload: parseTacticalPayload,
    applyImportedTarget: applyImportedTarget,
    openShareModal: openShareCurrentContext,
    stopCamera: stopQrCamera,
    createShiftInvite: createShiftInvite,
    parseShiftInvite: parseShiftInvite,
    buildInviteShareLink: buildInviteShareLink,
    shareShiftInviteLink: shareShiftInviteLink,
    acceptShiftInvite: acceptShiftInvite
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindQrDialogUi);
    else bindQrDialogUi();
  }
})(window);
