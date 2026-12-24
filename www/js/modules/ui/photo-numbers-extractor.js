/* AZIMUTE — Scanner Offline (Documentos CNH, RG, CPF, Nome, Mãe, Pai, IMEI, Placa e Chassi VIN) */
(function initAzPhotoNumbersExtractor(global) {
  "use strict";

  const doc = global.document;
  const TEMPLATE_W = 16;
  const TEMPLATE_H = 24;
  const HISTORY_ID = "az_photo_ocr_history_v1";
  const MAX_HISTORY_ITEMS = 40;

  let cachedTemplates = null;
  let activeObjectUrl = null;
  let liveStream = null;
  let liveLoopTimer = null;
  let lastExtractedState = null;
  let pristineDocCanvas = null;
  let scannerSharpPct = 55;
  let scannerHighContrast = false;
  let tesseractWorkerPromise = null;

  const MINI_5X7 = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
    "A": ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
    "B": ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
    "C": ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
    "D": ["11100", "10010", "10001", "10001", "10001", "10010", "11100"],
    "E": ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
    "F": ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
    "G": ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
    "H": ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
    "I": ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
    "J": ["00111", "00010", "00010", "00010", "10010", "10010", "01100"],
    "K": ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
    "L": ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
    "M": ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
    "N": ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
    "O": ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
    "P": ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
    "Q": ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
    "R": ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
    "S": ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
    "T": ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
    "U": ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
    "V": ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
    "W": ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
    "X": ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
    "Y": ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
    "Z": ["11111", "00001", "00010", "00100", "01000", "10000", "11111"]
  };

  function computeGlyphFeatures(bin) {
    const w = TEMPLATE_W;
    const h = TEMPLATE_H;
    let total = 0;
    const zones = new Float32Array(12);
    for (let y = 0; y < h; y++) {
      const zy = Math.min(3, Math.floor((y * 4) / h));
      for (let x = 0; x < w; x++) {
        if (!bin[y * w + x]) continue;
        total++;
        const zx = Math.min(2, Math.floor((x * 3) / w));
        zones[zy * 3 + zx] += 1;
      }
    }
    const zoneArea = (w / 3) * (h / 4);
    for (let i = 0; i < 12; i++) zones[i] = zones[i] / zoneArea;

    const pw = w + 2;
    const ph = h + 2;
    const vis = new Uint8Array(pw * ph);
    const q = new Int16Array(pw * ph);
    const flood = function (sx, sy) {
      let head = 0, tail = 0;
      q[tail++] = sy * pw + sx;
      vis[sy * pw + sx] = 1;
      let sumY = 0, cnt = 0;
      while (head < tail) {
        const pos = q[head++];
        const cy = Math.floor(pos / pw);
        const cx = pos - cy * pw;
        if (cx > 0 && cx < pw - 1 && cy > 0 && cy < ph - 1) {
          sumY += (cy - 1);
          cnt++;
        }
        const nbrs = [pos - 1, pos + 1, pos - pw, pos + pw];
        for (let k = 0; k < 4; k++) {
          const np = nbrs[k];
          if (np < 0 || np >= pw * ph || vis[np]) continue;
          const nx = np % pw;
          const ny = Math.floor(np / pw);
          if (Math.abs(nx - cx) + Math.abs(ny - cy) !== 1) continue;
          const fg = nx > 0 && nx < pw - 1 && ny > 0 && ny < ph - 1 && bin[(ny - 1) * w + (nx - 1)] === 1;
          if (!fg) {
            vis[np] = 1;
            q[tail++] = np;
          }
        }
      }
      return { cnt: cnt, avgY: cnt > 0 ? sumY / cnt / h : 0.5 };
    };

    flood(0, 0);
    const holes = [];
    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const p = y * pw + x;
        if (!vis[p] && bin[(y - 1) * w + (x - 1)] === 0) {
          const info = flood(x, y);
          if (info.cnt >= 4) holes.push(info);
        }
      }
    }

    return {
      bin: bin,
      zones: zones,
      totalRatio: total / (w * h),
      holeCount: holes.length,
      holeAvgY: holes.length === 1 ? holes[0].avgY : (holes.length > 1 ? 0.5 : -1)
    };
  }

  function resizeBinaryBox(src, sw, sh) {
    const out = new Uint8Array(TEMPLATE_W * TEMPLATE_H);
    for (let y = 0; y < TEMPLATE_H; y++) {
      const sy0 = Math.floor((y * sh) / TEMPLATE_H);
      const sy1 = Math.max(sy0 + 1, Math.floor(((y + 1) * sh) / TEMPLATE_H));
      for (let x = 0; x < TEMPLATE_W; x++) {
        const sx0 = Math.floor((x * sw) / TEMPLATE_W);
        const sx1 = Math.max(sx0 + 1, Math.floor(((x + 1) * sw) / TEMPLATE_W));
        let hits = 0, area = 0;
        for (let yy = sy0; yy < sy1 && yy < sh; yy++) {
          for (let xx = sx0; xx < sx1 && xx < sw; xx++) {
            area++;
            if (src[yy * sw + xx]) hits++;
          }
        }
        out[y * TEMPLATE_W + x] = hits * 2 >= area ? 1 : 0;
      }
    }
    return out;
  }

  function buildTemplates() {
    if (cachedTemplates) return cachedTemplates;
    const list = [];
    const digits = "0123456789";
    const alpha = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const sampleSet = digits + alpha;

    if (doc && typeof doc.createElement === "function") {
      const cv = doc.createElement("canvas");
      cv.width = 48;
      cv.height = 48;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        const fonts = [
          "700 30px monospace",
          "700 30px sans-serif",
          "500 30px sans-serif",
          "700 30px 'JetBrains Mono', monospace",
          "600 28px Roboto, Arial, sans-serif"
        ];
        for (let f = 0; f < fonts.length; f++) {
          for (let cIdx = 0; cIdx < sampleSet.length; cIdx++) {
            const ch = sampleSet[cIdx];
            ctx.fillStyle = "#000000";
            ctx.fillRect(0, 0, 48, 48);
            ctx.fillStyle = "#FFFFFF";
            ctx.font = fonts[f];
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(ch, 24, 25);
            const id = ctx.getImageData(0, 0, 48, 48).data;
            let minX = 48, minY = 48, maxX = -1, maxY = -1;
            for (let y = 0; y < 48; y++) {
              for (let x = 0; x < 48; x++) {
                if (id[(y * 48 + x) * 4] > 110) {
                  if (x < minX) minX = x;
                  if (x > maxX) maxX = x;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                }
              }
            }
            if (maxX > minX && maxY > minY) {
              const bw = maxX - minX + 1;
              const bh = maxY - minY + 1;
              const crop = new Uint8Array(bw * bh);
              for (let y = 0; y < bh; y++) {
                for (let x = 0; x < bw; x++) {
                  crop[y * bw + x] = id[((minY + y) * 48 + (minX + x)) * 4] > 110 ? 1 : 0;
                }
              }
              list.push({
                label: ch,
                isDigit: cIdx < 10,
                aspect: bw / bh,
                feat: computeGlyphFeatures(resizeBinaryBox(crop, bw, bh))
              });
            }
          }
        }
        // Inclui minusculas basicas nos 3 primeiros estilos para nao confundir nomes mistos (Carlos, Maria) com digitos
        const lowerSet = "abcdefghijklmnopqrstuvwxyz";
        for (let f = 0; f < Math.min(3, fonts.length); f++) {
          for (let cIdx = 0; cIdx < lowerSet.length; cIdx++) {
            const lc = lowerSet[cIdx];
            ctx.fillStyle = "#000000";
            ctx.fillRect(0, 0, 48, 48);
            ctx.fillStyle = "#FFFFFF";
            ctx.font = fonts[f];
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(lc, 24, 25);
            const id = ctx.getImageData(0, 0, 48, 48).data;
            let minX = 48, minY = 48, maxX = -1, maxY = -1;
            for (let y = 0; y < 48; y++) {
              for (let x = 0; x < 48; x++) {
                if (id[(y * 48 + x) * 4] > 110) {
                  if (x < minX) minX = x;
                  if (x > maxX) maxX = x;
                  if (y < minY) minY = y;
                  if (y > maxY) maxY = y;
                }
              }
            }
            if (maxX > minX && maxY > minY) {
              const bw = maxX - minX + 1;
              const bh = maxY - minY + 1;
              const crop = new Uint8Array(bw * bh);
              for (let y = 0; y < bh; y++) {
                for (let x = 0; x < bw; x++) {
                  crop[y * bw + x] = id[((minY + y) * 48 + (minX + x)) * 4] > 110 ? 1 : 0;
                }
              }
              list.push({
                label: lc.toUpperCase(),
                isDigit: false,
                aspect: bw / bh,
                feat: computeGlyphFeatures(resizeBinaryBox(crop, bw, bh))
              });
            }
          }
        }
      }
    }

    for (let cIdx = 0; cIdx < sampleSet.length; cIdx++) {
      const ch = sampleSet[cIdx];
      const rows = MINI_5X7[ch];
      if (!rows) continue;
      const crop = new Uint8Array(5 * 7);
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 5; x++) {
          crop[y * 5 + x] = rows[y][x] === "1" ? 1 : 0;
        }
      }
      list.push({
        label: ch,
        isDigit: cIdx < 10,
        aspect: 5 / 7,
        feat: computeGlyphFeatures(resizeBinaryBox(crop, 5, 7))
      });
    }

    cachedTemplates = list;
    return list;
  }

  function scoreGlyphAgainstTemplate(gFeat, gAspect, tpl) {
    const tFeat = tpl.feat;
    let inter = 0, union = 0;
    const gb = gFeat.bin;
    const tb = tFeat.bin;
    for (let i = 0; i < gb.length; i++) {
      if (gb[i] || tb[i]) {
        union++;
        if (gb[i] && tb[i]) inter++;
      }
    }
    const iou = union > 0 ? inter / union : 0;
    let zoneErr = 0;
    for (let i = 0; i < 12; i++) zoneErr += Math.abs(gFeat.zones[i] - tFeat.zones[i]);
    const zoneSim = Math.max(0, 1 - zoneErr / 6);
    const aspectDiff = Math.abs(gAspect - tpl.aspect);
    const aspectPenalty = aspectDiff > 0.35 ? Math.min(0.35, (aspectDiff - 0.35) * 0.45) : 0;

    let topoBonus = 0;
    if (gFeat.holeCount === tFeat.holeCount) {
      topoBonus += 0.14;
      if (gFeat.holeCount === 1 && tFeat.holeCount === 1) {
        const dy = Math.abs(gFeat.holeAvgY - tFeat.holeAvgY);
        if (dy < 0.12) topoBonus += 0.10;
        else if (dy > 0.24) topoBonus -= 0.16;
      }
    } else if (Math.abs(gFeat.holeCount - tFeat.holeCount) >= 1) {
      topoBonus -= 0.14;
    }
    return iou * 0.58 + zoneSim * 0.32 + topoBonus - aspectPenalty;
  }

  function classifyGlyph(crop, bw, bh) {
    const aspect = bw / Math.max(1, bh);
    if (aspect < 0.07 || aspect > 1.35) {
      return { label: "?", isDigit: false, rawIsDigit: false, score: 0, alt: "" };
    }
    const norm = resizeBinaryBox(crop, bw, bh);
    const feat = computeGlyphFeatures(norm);
    if (feat.totalRatio < 0.12 || feat.totalRatio > 0.90) {
      return { label: "?", isDigit: false, rawIsDigit: false, score: 0, alt: "" };
    }
    const templates = buildTemplates();
    let bestDigit = { label: "?", score: -1 };
    let bestAlpha = { label: "?", score: -1 };
    let bestOverall = { label: "?", isDigit: false, score: -1 };

    for (let i = 0; i < templates.length; i++) {
      const t = templates[i];
      const sc = scoreGlyphAgainstTemplate(feat, aspect, t);
      if (t.isDigit && sc > bestDigit.score) bestDigit = { label: t.label, isDigit: true, score: sc };
      if (!t.isDigit && sc > bestAlpha.score) bestAlpha = { label: t.label, isDigit: false, score: sc };
      if (sc > bestOverall.score) bestOverall = { label: t.label, isDigit: t.isDigit, score: sc };
    }

    if (bestOverall.isDigit) {
      const closeAlpha = bestAlpha.score >= 0.45 && (bestOverall.score - bestAlpha.score) <= 0.10 ? bestAlpha.label : "";
      return {
        label: bestOverall.label,
        isDigit: true,
        rawIsDigit: true,
        rawAlpha: bestAlpha.label,
        alt: closeAlpha,
        score: bestOverall.score
      };
    }
    const lookalikeLetters = "OILSBZDQG";
    const maxGap = lookalikeLetters.indexOf(bestOverall.label) >= 0 ? 0.16 : 0.09;
    if (bestDigit.score >= 0.40 && (bestOverall.score - bestDigit.score) <= maxGap) {
      return {
        label: bestDigit.label,
        isDigit: true,
        rawIsDigit: false,
        rawLabel: bestOverall.label,
        rawAlpha: bestOverall.label,
        alt: bestOverall.label,
        score: bestDigit.score
      };
    }
    return {
      label: bestOverall.label,
      isDigit: false,
      rawIsDigit: false,
      rawAlpha: bestOverall.label,
      alt: bestDigit.score >= 0.45 ? bestDigit.label : "",
      score: bestOverall.score
    };
  }

  function splitWideBoxByValleys(bin, w, b, depth) {
    if (depth >= 3 || b.bw < Math.max(12, b.bh * 0.92)) return null;
    const colSum = new Int32Array(b.bw);
    for (let x = 0; x < b.bw; x++) {
      let cnt = 0;
      for (let y = 0; y < b.bh; y++) {
        if (bin[(b.minY + y) * w + (b.minX + x)]) cnt++;
      }
      colSum[x] = cnt;
    }
    const startX = Math.max(3, Math.floor(b.bw * 0.18));
    const endX = Math.min(b.bw - 4, Math.ceil(b.bw * 0.82));
    if (endX <= startX) return null;
    let bestSplit = -1;
    let minVal = b.bh + 1;
    const mid = b.bw * 0.5;
    for (let x = startX; x <= endX; x++) {
      if (colSum[x] < minVal || (colSum[x] === minVal && Math.abs(x - mid) < Math.abs(bestSplit - mid))) {
        minVal = colSum[x];
        bestSplit = x;
      }
    }
    const maxValley = Math.max(2, Math.floor(b.bh * 0.34));
    if (bestSplit < 3 || minVal > maxValley) return null;

    const makeSubBox = function (x0, x1) {
      const cw = x1 - x0;
      return { minX: b.minX + x0, minY: b.minY, maxX: b.minX + x1 - 1, maxY: b.maxY, bw: cw, bh: b.bh, area: Math.max(6, Math.round(b.area * (cw / Math.max(1, b.bw)))) };
    };
    const leftBox = makeSubBox(0, bestSplit);
    const rightBox = makeSubBox(bestSplit, b.bw);
    if (leftBox.bw < 3 || rightBox.bw < 3) return null;

    const evalPart = function (sub) {
      if (sub.bw > sub.bh * 1.05 && depth + 1 < 3) {
        const subSplit = splitWideBoxByValleys(bin, w, sub, depth + 1);
        if (subSplit) return subSplit;
      }
      const crop = new Uint8Array(sub.bw * sub.bh);
      for (let y = 0; y < sub.bh; y++) {
        for (let x = 0; x < sub.bw; x++) {
          crop[y * sub.bw + x] = bin[(sub.minY + y) * w + (sub.minX + x)];
        }
      }
      return [{ box: sub, cls: classifyGlyph(crop, sub.bw, sub.bh) }];
    };

    const leftItems = evalPart(leftBox);
    const rightItems = evalPart(rightBox);
    const allItems = leftItems.concat(rightItems);
    const validCount = allItems.filter(function (it) { return it.cls && it.cls.score >= 0.37 && it.cls.label !== "?"; }).length;
    if (validCount >= allItems.length * 0.6) return allItems;
    return null;
  }

  function trySplitMergedDigits(bin, w, b) {
    return splitWideBoxByValleys(bin, w, b, 0);
  }

  /* ==================== A) QUALIDADE DE IMAGEM, ASSINATURA VISUAL & CERTEZA % ==================== */
  function analyzeVisualTargetSignatures(imgData) {
    const empty = {
      isGreenPaperTint: false,
      hasMercosulBlueBand: false,
      hasGrayMetallicPlateTone: false,
      isScreenLcd: false,
      isVehicleAspect: false,
      greenRatio: 0,
      blueHeaderRatio: 0,
      grayPlateRatio: 0
    };
    if (!imgData || !imgData.data || !imgData.width || !imgData.height) return empty;
    const w = imgData.width;
    const h = imgData.height;
    const data = imgData.data;
    const stepX = Math.max(1, Math.floor(w / 120));
    const stepY = Math.max(1, Math.floor(h / 120));
    const topBandY = Math.floor(h * 0.36);

    let samples = 0;
    let topSamples = 0;
    let greenHits = 0;
    let blueTopHits = 0;
    let grayPlateHits = 0;
    let brightWhiteHits = 0;

    for (let y = Math.floor(h * 0.04); y < Math.ceil(h * 0.96); y += stepY) {
      const inTopBand = y <= topBandY;
      for (let x = Math.floor(w * 0.04); x < Math.ceil(w * 0.96); x += stepX) {
        const i = (y * w + x) * 4;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
        const lum = (77 * r + 150 * g + 29 * b) >> 8;
        samples++;
        if (inTopBand) topSamples++;

        if ((g - r) >= 7 && (g - b) >= 6 && lum >= 70 && lum <= 228) {
          greenHits++;
        }
        if (inTopBand && (b - r) >= 26 && (b - g) >= 8 && b >= 85 && r <= 125) {
          blueTopHits++;
        }
        if ((mx - mn) <= 18 && lum >= 78 && lum <= 188) {
          grayPlateHits++;
        }
        if ((mx - mn) <= 20 && lum >= 195) {
          brightWhiteHits++;
        }
      }
    }

    const greenRatio = greenHits / Math.max(1, samples);
    const blueHeaderRatio = blueTopHits / Math.max(1, topSamples);
    const grayPlateRatio = grayPlateHits / Math.max(1, samples);
    const whiteRatio = brightWhiteHits / Math.max(1, samples);
    const isVehicleAspect = (w / Math.max(1, h)) >= 1.75;

    return {
      isGreenPaperTint: greenRatio >= 0.14,
      hasMercosulBlueBand: blueHeaderRatio >= 0.045 && (whiteRatio >= 0.12 || isVehicleAspect),
      hasGrayMetallicPlateTone: grayPlateRatio >= 0.42 && greenRatio < 0.08 && isVehicleAspect,
      isScreenLcd: false,
      isVehicleAspect: isVehicleAspect,
      greenRatio: Number(greenRatio.toFixed(3)),
      blueHeaderRatio: Number(blueHeaderRatio.toFixed(3)),
      grayPlateRatio: Number(grayPlateRatio.toFixed(3))
    };
  }

  function analyzeImageQuality(gray, w, h, avgCharConf, visualSig) {
    if (!gray || w < 16 || h < 16) {
      return {
        certaintyPct: 0,
        hints: ["Ilumine melhor", "Foque"],
        metrics: { meanLum: 0, contrastSpread: 0, sharpness: 0, glareRatio: 0, clutterRatio: 0 }
      };
    }

    const stepX = Math.max(1, Math.floor(w / 140));
    const stepY = Math.max(1, Math.floor(h / 140));
    const hist = new Int32Array(256);
    let samples = 0;
    let sumLum = 0;
    let lapSum = 0;
    let lapSamples = 0;
    let glareHits = 0;
    let clutterHits = 0;

    const x0 = Math.max(2, Math.floor(w * 0.06));
    const x1 = Math.min(w - 3, Math.ceil(w * 0.94));
    const y0 = Math.max(2, Math.floor(h * 0.06));
    const y1 = Math.min(h - 3, Math.ceil(h * 0.94));

    for (let y = y0; y <= y1; y += stepY) {
      const row = y * w;
      for (let x = x0; x <= x1; x += stepX) {
        const v = gray[row + x];
        hist[v]++;
        sumLum += v;
        samples++;

        // Laplaciano discreto para medir nitidez real de bordas e micro-ruido
        const lap = Math.abs(4 * v - gray[row + x - 1] - gray[row + x + 1] - gray[(y - 1) * w + x] - gray[(y + 1) * w + x]);
        lapSum += lap;
        lapSamples++;

        // Reflexo especular localizado (plastico/vidro): pico saturado com baixo gradiente interno
        if (v >= 242 && lap <= 18) {
          glareHits++;
        }
        // Ruido/sujeira granulada isolada sobre chapa ou documento
        const nAvg = (gray[row + x - 2] + gray[row + x + 2] + gray[(y - 2) * w + x] + gray[(y + 2) * w + x]) * 0.25;
        if (Math.abs(v - nAvg) > 22 && Math.abs(v - nAvg) < 55 && lap > 45) {
          clutterHits++;
        }
      }
    }

    const meanLum = sumLum / Math.max(1, samples);
    let p10 = 0, p90 = 255, acc = 0;
    const t10 = samples * 0.10;
    const t90 = samples * 0.90;
    for (let b = 0; b < 256; b++) {
      acc += hist[b];
      if (acc >= t10 && p10 === 0) p10 = b;
      if (acc >= t90) { p90 = b; break; }
    }
    const contrastSpread = Math.max(0, p90 - p10);
    const sharpness = lapSum / Math.max(1, lapSamples);
    const glareRatio = glareHits / Math.max(1, samples);
    const clutterRatio = clutterHits / Math.max(1, samples);

    const vSig = visualSig || {};
    const isSyntheticCrisp = contrastSpread >= 180 && glareRatio < 0.85 && sharpness >= 4.0;
    const looksLikeDigitalScreen = Boolean(
      vSig.isScreenLcd ||
      (!vSig.isGreenPaperTint && !vSig.hasMercosulBlueBand && !vSig.hasGrayMetallicPlateTone &&
       glareRatio >= 0.45 && contrastSpread >= 175 && sharpness >= 7.5 && clutterRatio < 0.04)
    );
    const isPlateLikeTarget = Boolean(vSig.hasMercosulBlueBand || vSig.hasGrayMetallicPlateTone || vSig.isPlateTarget);

    const hints = [];
    // Subexposicao, sombra forte ou falta de contraste
    if ((meanLum < 56 && contrastSpread < 135) || contrastSpread < 52) {
      hints.push("Ilumine melhor");
    }
    // Falta de foco / desfoque de movimento
    if (sharpness < 7.5 && !isSyntheticCrisp) {
      hints.push("Foque");
    }
    // Reflexo especular sobre plastico de documento fisico (RG/CNH plastificada); em placa/tela LCD orienta iluminacao/angulo
    const hasGlareSpot = glareRatio >= 0.045 && glareRatio < 0.65 && meanLum < 215 && contrastSpread < 245;
    if (hasGlareSpot) {
      if (isPlateLikeTarget || looksLikeDigitalScreen) {
        hints.push("Ilumine melhor");
      } else {
        hints.push("Remova o documento do plástico");
      }
    }
    // Poeira, barro, manchas ou sujeira sobre documento ou chapa veicular
    if (clutterRatio >= 0.06) {
      hints.push("Limpe a superfície");
    }

    const lumScore = meanLum < 38 ? 0.45 : (meanLum > 235 && contrastSpread < 80 ? 0.55 : 1.0);
    const contrastScore = Math.min(1, contrastSpread / 145);
    const sharpScore = isSyntheticCrisp ? 1.0 : Math.min(1, sharpness / 13.5);
    const glarePenalty = hasGlareSpot ? Math.min(0.28, glareRatio * 1.4) : 0;
    const clutterPenalty = clutterRatio >= 0.06 ? Math.min(0.26, clutterRatio * 1.35) : 0;

    const visualBase = Math.max(0, Math.min(1,
      lumScore * 0.25 + contrastScore * 0.35 + sharpScore * 0.40 - glarePenalty - clutterPenalty
    ));

    let pct;
    if (typeof avgCharConf === "number" && avgCharConf > 0) {
      const charScore = Math.min(1, Math.max(0, (avgCharConf - 0.25) / 0.52));
      pct = Math.round((visualBase * 0.45 + charScore * 0.55) * 100);
    } else {
      pct = Math.round(visualBase * 100);
    }
    pct = Math.max(0, Math.min(100, pct));

    if (pct < 90 && hints.length === 0) {
      if (contrastSpread < 100 || meanLum < 85) hints.push("Ilumine melhor");
      else hints.push("Foque");
    }

    return {
      certaintyPct: pct,
      hints: Array.from(new Set(hints)),
      looksLikeDigitalScreen: looksLikeDigitalScreen,
      metrics: {
        meanLum: Math.round(meanLum),
        contrastSpread: Math.round(contrastSpread),
        sharpness: Number(sharpness.toFixed(1)),
        glareRatio: Number(glareRatio.toFixed(3)),
        clutterRatio: Number(clutterRatio.toFixed(3))
      }
    };
  }

  function runPolarityScan(gray, w, h, integral, radius, lightInk, contrastMargin) {
    const bin = new Uint8Array(w * h);
    const margin = Math.max(12, Math.min(48, Number(contrastMargin) || 14));
    for (let y = 0; y < h; y++) {
      const y0 = Math.max(0, y - radius);
      const y1 = Math.min(h - 1, y + radius);
      const rowOff = y * w;
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - radius);
        const x1 = Math.min(w - 1, x + radius);
        const count = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum =
          integral[(y1 + 1) * (w + 1) + (x1 + 1)] -
          integral[y0 * (w + 1) + (x1 + 1)] -
          integral[(y1 + 1) * (w + 1) + x0] +
          integral[y0 * (w + 1) + x0];
        const localMean = sum / count;
        const px = gray[rowOff + x];
        bin[rowOff + x] = lightInk ? (px > localMean + margin ? 1 : 0) : (px < localMean - margin ? 1 : 0);
      }
    }

    const visited = new Uint8Array(w * h);
    const q = new Int32Array(Math.min(w * h, 65536));
    const boxes = [];
    const maxBoxH = Math.round(h * 0.48);
    const maxBoxW = Math.round(w * 0.35);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const start = y * w + x;
        if (!bin[start] || visited[start]) continue;
        let head = 0, tail = 0;
        q[tail++] = start;
        visited[start] = 1;
        let minX = x, maxX = x, minY = y, maxY = y, area = 0;
        while (head < tail) {
          const p = q[head++];
          const py = Math.floor(p / w);
          const px = p - py * w;
          area++;
          if (px < minX) minX = px;
          if (px > maxX) maxX = px;
          if (py < minY) minY = py;
          if (py > maxY) maxY = py;
          for (let dy = -1; dy <= 1; dy++) {
            const ny = py + dy;
            if (ny < 0 || ny >= h) continue;
            for (let dx = -1; dx <= 1; dx++) {
              if (dx === 0 && dy === 0) continue;
              const nx = px + dx;
              if (nx < 0 || nx >= w) continue;
              const np = ny * w + nx;
              if (bin[np] && !visited[np]) {
                visited[np] = 1;
                if (tail < q.length) q[tail++] = np;
              }
            }
          }
        }
        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        if (bh >= 6 && bw >= 2 && bh <= maxBoxH && bw <= maxBoxW && area >= 7) {
          const fill = area / (bw * bh);
          if (fill >= 0.08 && fill <= 0.94 && (bw / bh) <= 4.5 && (bh / bw) <= 7.0) {
            boxes.push({ minX: minX, minY: minY, maxX: maxX, maxY: maxY, bw: bw, bh: bh, area: area });
          }
        }
      }
    }

    if (boxes.length === 0) return { foundNumbers: [], textLines: [], allGlyphConfs: [] };

    boxes.sort(function (a, b) { return (a.minY + a.maxY) - (b.minY + b.maxY); });
    const lines = [];
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      const cy = (b.minY + b.maxY) * 0.5;
      let targetLine = null;
      for (let j = lines.length - 1; j >= 0; j--) {
        const ln = lines[j];
        if (Math.abs(cy - ln.avgCy) <= Math.max(8, 0.58 * ln.avgH) &&
            Math.max(b.bh, ln.avgH) / Math.max(1, Math.min(b.bh, ln.avgH)) <= 2.15) {
          targetLine = ln;
          break;
        }
      }
      if (!targetLine) {
        lines.push({ avgCy: cy, avgH: b.bh, items: [b] });
      } else {
        targetLine.items.push(b);
        const n = targetLine.items.length;
        targetLine.avgCy = (targetLine.avgCy * (n - 1) + cy) / n;
        targetLine.avgH = (targetLine.avgH * (n - 1) + b.bh) / n;
      }
    }

    const foundNumbers = [];
    const textLines = [];
    const allGlyphConfs = [];

    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      if (ln.items.length < 3) continue;
      ln.items.sort(function (a, b) { return a.minX - b.minX; });

      const classified = [];
      for (let k = 0; k < ln.items.length; k++) {
        const b = ln.items[k];
        const splitPair = trySplitMergedDigits(bin, w, b);
        if (splitPair) {
          for (let spI = 0; spI < splitPair.length; spI++) classified.push(splitPair[spI]);
          continue;
        }
        const crop = new Uint8Array(b.bw * b.bh);
        for (let yy = 0; yy < b.bh; yy++) {
          for (let xx = 0; xx < b.bw; xx++) {
            crop[yy * b.bw + xx] = bin[(b.minY + yy) * w + (b.minX + xx)];
          }
        }
        const cls = classifyGlyph(crop, b.bw, b.bh);
        classified.push({ box: b, cls: cls });
      }

      // 1) Monta segmentos textuais espaciais (separando colunas esquerda/direita em RG e CNH)
      let segText = "";
      let segConfSum = 0;
      let segCount = 0;
      let segChars = [];
      let segBounds = null;
      const colGapThreshold = Math.max(ln.avgH * 2.35, 22);

      const flushTextSeg = function () {
        const cleanSeg = segText.trim();
        if (cleanSeg && segBounds && segCount >= 2) {
          textLines.push({
            text: cleanSeg,
            avgConf: Number((segConfSum / Math.max(1, segCount)).toFixed(3)),
            chars: segChars,
            left: segBounds.minX,
            top: segBounds.minY,
            right: segBounds.maxX + 1,
            bottom: segBounds.maxY + 1,
            width: Math.max(4, segBounds.maxX - segBounds.minX + 1),
            height: Math.max(4, segBounds.maxY - segBounds.minY + 1),
            cy: (segBounds.minY + segBounds.maxY) * 0.5
          });
        }
        segText = "";
        segConfSum = 0;
        segCount = 0;
        segChars = [];
        segBounds = null;
      };

      for (let k = 0; k < classified.length; k++) {
        const it = classified[k];
        if (k > 0) {
          const gap = it.box.minX - (classified[k - 1].box.maxX + 1);
          if (gap > colGapThreshold) {
            flushTextSeg();
          } else if (gap > ln.avgH * 0.42 && segText) {
            segText += " ";
          }
        }
        const ch = it.cls.label || "?";
        segText += ch;
        segConfSum += it.cls.score || 0;
        segCount++;
        allGlyphConfs.push(it.cls.score || 0);
        segChars.push({ ch: ch, score: it.cls.score || 0, alt: it.cls.alt || "", rawAlpha: it.cls.rawAlpha || "" });
        if (!segBounds) {
          segBounds = { minX: it.box.minX, minY: it.box.minY, maxX: it.box.maxX, maxY: it.box.maxY };
        } else {
          if (it.box.minX < segBounds.minX) segBounds.minX = it.box.minX;
          if (it.box.minY < segBounds.minY) segBounds.minY = it.box.minY;
          if (it.box.maxX > segBounds.maxX) segBounds.maxX = it.box.maxX;
          if (it.box.maxY > segBounds.maxY) segBounds.maxY = it.box.maxY;
        }
      }
      flushTextSeg();

      // 2) Sequencias numericas contiguas puras
      let curDigits = "";
      let curRaw = "";
      let curScoreSum = 0;
      let curBounds = null;

      const flushSeq = function () {
        if (curDigits.length >= 4 && curBounds) {
          const avgScore = curScoreSum / curDigits.length;
          if (avgScore >= 0.42) {
            foundNumbers.push({
              digits: curDigits,
              formatted: curRaw || curDigits,
              confidence: Number(avgScore.toFixed(3)),
              rect: curBounds
            });
          }
        }
        curDigits = "";
        curRaw = "";
        curScoreSum = 0;
        curBounds = null;
      };

      for (let k = 0; k < classified.length; k++) {
        const item = classified[k];
        const b = item.box;
        const prevItem = k > 0 ? classified[k - 1] : null;
        const nextItem = k + 1 < classified.length ? classified[k + 1] : null;
        const prevGap = prevItem ? (b.minX - (prevItem.box.maxX + 1)) : 9999;
        const nextGap = nextItem ? (nextItem.box.minX - (b.maxX + 1)) : 9999;
        const gluedToPrevLetter = Boolean(prevItem && !prevItem.cls.rawIsDigit && prevGap <= ln.avgH * 0.46);
        const gluedToNextLetter = Boolean(nextItem && !nextItem.cls.rawIsDigit && nextGap <= ln.avgH * 0.46);
        const effIsDigit = item.cls.isDigit && (item.cls.rawIsDigit || (!gluedToPrevLetter && !gluedToNextLetter));
        if (effIsDigit && item.cls.score >= 0.36) {
          if (!curBounds) {
            curDigits = item.cls.label;
            curRaw = item.cls.label;
            curScoreSum = item.cls.score;
            curBounds = { x: b.minX, y: b.minY, w: b.bw, h: b.bh };
          } else {
            const gap = b.minX - (curBounds.x + curBounds.w);
            if (gap <= ln.avgH * 1.15) {
              curDigits += item.cls.label;
              curRaw += (gap > ln.avgH * 0.48 ? " " : "") + item.cls.label;
              curScoreSum += item.cls.score;
              const nMaxX = Math.max(curBounds.x + curBounds.w, b.maxX + 1);
              const nMaxY = Math.max(curBounds.y + curBounds.h, b.maxY + 1);
              curBounds.x = Math.min(curBounds.x, b.minX);
              curBounds.y = Math.min(curBounds.y, b.minY);
              curBounds.w = nMaxX - curBounds.x;
              curBounds.h = nMaxY - curBounds.y;
            } else {
              flushSeq();
              curDigits = item.cls.label;
              curRaw = item.cls.label;
              curScoreSum = item.cls.score;
              curBounds = { x: b.minX, y: b.minY, w: b.bw, h: b.bh };
            }
          }
        } else {
          const isSmallPunctGap = curBounds && b.bh <= ln.avgH * 0.45 && b.bw <= ln.avgH * 0.65;
          if (!isSmallPunctGap) flushSeq();
        }
      }
      flushSeq();
    }

    return { foundNumbers: foundNumbers, textLines: textLines, allGlyphConfs: allGlyphConfs };
  }

  /* ==================== B) VALIDADORES & PARSER ESTRUTURADO OPERACIONAL ==================== */
  function isValidLuhnImei(digits) {
    const s = String(digits || "").replace(/\D/g, "");
    if (s.length !== 15) return false;
    let sum = 0;
    for (let i = 0; i < 15; i++) {
      let d = Number(s[i]);
      if (i % 2 === 1) {
        d *= 2;
        if (d > 9) d -= 9;
      }
      sum += d;
    }
    return sum % 10 === 0;
  }

  function isValidCpf(digits) {
    const s = String(digits || "").replace(/\D/g, "");
    if (s.length !== 11 || /^(\d)\1{10}$/.test(s)) return false;
    for (let t = 9; t < 11; t++) {
      let sum = 0;
      for (let i = 0; i < t; i++) sum += Number(s[i]) * (t + 1 - i);
      const rem = (sum * 10) % 11;
      if ((rem === 10 ? 0 : rem) !== Number(s[t])) return false;
    }
    return true;
  }

  // Portaria DENATRAN nº 185/2006 (Módulo 11 + ajuste dsc = 2 para CNH 11 dígitos)
  function isValidCnh(digits) {
    const s = String(digits || "").replace(/\D/g, "");
    if (s.length !== 11 || /^(\d)\1{10}$/.test(s)) return false;
    let sum1 = 0;
    for (let i = 0; i < 9; i++) sum1 += Number(s[i]) * (9 - i);
    let dv1 = sum1 % 11;
    let dsc = 0;
    if (dv1 >= 10) {
      dv1 = 0;
      dsc = 2;
    }
    if (dv1 !== Number(s[9])) return false;

    let sum2 = 0;
    for (let i = 0; i < 9; i++) sum2 += Number(s[i]) * (i + 1);
    const x = sum2 % 11;
    let dv2 = x >= 10 ? 0 : x - dsc;
    if (dv2 < 0) dv2 += 11;
    if (dv2 > 9) dv2 = 0;
    return dv2 === Number(s[10]);
  }

  const VIN_TRANS = {
    A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8,
    J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9,
    S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9
  };
  const VIN_WEIGHTS = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];

  function computeVinCheckDigit(vin17) {
    if (!vin17 || vin17.length !== 17) return null;
    let sum = 0;
    for (let i = 0; i < 17; i++) {
      if (i === 8) continue;
      const ch = vin17[i];
      const val = /\d/.test(ch) ? Number(ch) : VIN_TRANS[ch];
      if (!Number.isFinite(val)) return null;
      sum += val * VIN_WEIGHTS[i];
    }
    const rem = sum % 11;
    return rem === 10 ? "X" : String(rem);
  }

  function isValidVinCheckDigit(vin17) {
    const expected = computeVinCheckDigit(vin17);
    return expected !== null && vin17[8] === expected;
  }

  const VIN_AMBIGUITIES = {
    "0": ["0"], "O": ["0"], "Q": ["0"], "D": ["D", "0"],
    "1": ["1"], "I": ["1"], "L": ["L", "1"],
    "8": ["8", "B"], "B": ["B", "8"],
    "5": ["5", "S"], "S": ["S", "5"],
    "2": ["2", "Z"], "Z": ["Z", "2"],
    "6": ["6", "G"], "G": ["G", "6"]
  };

  function reconstructVinCandidates(rawToken) {
    const cleaned = String(rawToken || "").toUpperCase().replace(/[^A-Z0-9?*]/g, "");
    if (cleaned.length < 16 || cleaned.length > 18) return null;
    const vinSrc = cleaned.length > 17 ? cleaned.slice(0, 17) : cleaned.padEnd(17, "?");
    if (/[A-Z]{10,}/.test(vinSrc) && !/\d/.test(vinSrc)) return null;
    if (/^(?:REGIS|EXPED|NASCI|FILIA|CNASC|DOCUM|VALID|CARTE|SERPR|DETRA|SENAT|DENAT|LEIN7|PORTA|PORTO|IDENT|BRASI|NATUR|MUNIC)/.test(vinSrc)) return null;
    const hasDigitsAndLetters = /\d/.test(vinSrc) && /[A-HJ-NPR-Z]/.test(vinSrc.replace(/[IOQ]/g, ""));
    if (!hasDigitsAndLetters) return null;
    const digitCount = (vinSrc.match(/\d/g) || []).length;
    if (digitCount < 2 && !/[?*]/.test(vinSrc)) return null;
    if (!/[\d?*]/.test(vinSrc.slice(11))) return null;

    const positions = [];
    const baseChars = [];
    const ambIndices = [];
    for (let i = 0; i < 17; i++) {
      let c = vinSrc[i];
      let uncertain = false;
      let alts = [];
      if (c === "O" || c === "Q") {
        alts = ["0"];
        c = "0";
        uncertain = true;
      } else if (c === "I") {
        alts = ["1"];
        c = "1";
        uncertain = true;
      } else if (c === "?" || c === "*") {
        c = "0";
        alts = i >= 11 ? ["0", "1", "8", "5", "2"] : ["0", "1", "A", "B", "S", "8"];
        uncertain = true;
      } else if (VIN_AMBIGUITIES[c] && VIN_AMBIGUITIES[c].length > 1) {
        alts = VIN_AMBIGUITIES[c].slice();
        // Padrao VIN: ultimos 6 caracteres sao tipicamente numericos (seq producao); pos 10-17 favorecem digitos para I/O/S/B se ambiguo
        if (i >= 11 && /\d/.test(alts[alts.length - 1])) {
          c = alts[alts.length - 1];
        }
        uncertain = true;
      } else {
        alts = [c];
      }
      if (uncertain && alts.length > 1) ambIndices.push(i);
      baseChars.push(c);
      positions.push({ index: i, char: c, original: vinSrc[i], uncertain: uncertain, alternatives: alts });
    }

    const baseVin = baseChars.join("");
    const suggestions = [];
    const seen = new Set();
    const addCandidate = function (candVin, note) {
      if (candVin.length !== 17 || /[IOQ?*]/.test(candVin) || seen.has(candVin)) return;
      seen.add(candVin);
      suggestions.push({
        vin: candVin,
        checkDigitValid: isValidVinCheckDigit(candVin),
        note: note || ""
      });
    };

    addCandidate(baseVin, "Principal");

    // Explora combinacoes provaveis ate 3 posicoes ambiguas buscando digito verificador ISO 3779 valido (pos 9)
    const varyIndices = ambIndices.slice(0, 4);
    const dfs = function (depth, curArr) {
      if (suggestions.length >= 16) return;
      if (depth >= varyIndices.length) {
        addCandidate(curArr.join(""), "Sugestao VIN");
        return;
      }
      const idx = varyIndices[depth];
      const alts = positions[idx].alternatives;
      for (let a = 0; a < alts.length; a++) {
        curArr[idx] = alts[a];
        dfs(depth + 1, curArr);
      }
    };
    dfs(0, baseChars.slice());

    // Se digito 9 estiver incerto, ajusta pelo esperado do ISO 3779
    const expectedPos9 = computeVinCheckDigit(baseVin);
    if (expectedPos9 && (positions[8].uncertain || baseVin[8] !== expectedPos9)) {
      const patched = baseChars.slice();
      patched[8] = expectedPos9;
      addCandidate(patched.join(""), "Check-digit ISO corrigido");
    }

    const enforceIsoCheckDigit = /^[1-5]/.test(baseVin) || /[?*]/.test(vinSrc);
    suggestions.sort(function (a, b) {
      if (enforceIsoCheckDigit && a.checkDigitValid !== b.checkDigitValid) {
        return a.checkDigitValid ? -1 : 1;
      }
      if (!enforceIsoCheckDigit) {
        if ((a.note === "Principal") !== (b.note === "Principal")) {
          return a.note === "Principal" ? -1 : 1;
        }
        if (a.checkDigitValid !== b.checkDigitValid) return a.checkDigitValid ? -1 : 1;
      }
      return 0;
    });

    const best = suggestions[0] || { vin: baseVin, checkDigitValid: isValidVinCheckDigit(baseVin), note: "Principal" };
    return {
      vin: best.vin,
      original: vinSrc,
      checkDigitValid: best.checkDigitValid,
      uncertainCount: positions.filter(function (p) { return p.uncertain; }).length,
      positions: positions,
      suggestions: suggestions.slice(0, 4)
    };
  }

  function normalizePlateCandidate(token, opts) {
    const raw = String(token || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (raw.length !== 7) return null;
    if (/^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(raw)) {
      return { plate: raw, format: "MERCOSUL", uncertain: false };
    }
    if (/^[A-Z]{3}[0-9]{4}$/.test(raw)) {
      return { plate: raw.slice(0, 3) + "-" + raw.slice(3), rawDigits: raw, format: "ANTIGA", uncertain: false };
    }
    // Exige >= 2 digitos genuinos no token para impedir que palavras/nomes comuns de 7 letras virem placa
    const rawDigitCount = (raw.match(/\d/g) || []).length;
    const hasPlateCue = Boolean(opts && opts.explicitPlateCue);
    if (rawDigitCount < 2 && !(hasPlateCue && rawDigitCount >= 1)) return null;
    const prefixDigitCount = (raw.slice(0, 3).match(/\d/g) || []).length;
    if (prefixDigitCount > 1) return null;

    const toAlpha = function (c) {
      return ({ "0": "O", "1": "I", "5": "S", "8": "B", "2": "Z", "4": "A", "6": "G" })[c] || c;
    };
    const toDigit = function (c) {
      return ({ "O": "0", "Q": "0", "D": "0", "I": "1", "L": "1", "S": "5", "B": "8", "Z": "2", "G": "6", "A": "4" })[c] || c;
    };
    // Tenta Mercosul LLLNLNN (ex.: BR42E19 -> BRA2E19), exigindo maioria de digitos reais nos slots numericos
    const mArr = [
      toAlpha(raw[0]), toAlpha(raw[1]), toAlpha(raw[2]),
      toDigit(raw[3]), toAlpha(raw[4]), toDigit(raw[5]), toDigit(raw[6])
    ];
    const mStr = mArr.join("");
    if (/^[A-Z]{3}[0-9][A-Z][0-9]{2}$/.test(mStr)) {
      const mSlotDigits = (/\d/.test(raw[3]) ? 1 : 0) + (/\d/.test(raw[5]) ? 1 : 0) + (/\d/.test(raw[6]) ? 1 : 0);
      let mDiffs = 0;
      for (let i = 0; i < 7; i++) {
        if (mStr[i] !== raw[i]) mDiffs++;
      }
      if ((mSlotDigits >= 2 && mDiffs <= 2) || (hasPlateCue && mSlotDigits >= 1 && mDiffs <= 3)) {
        return { plate: mStr, format: "MERCOSUL", uncertain: mStr !== raw };
      }
    }
    // Tenta antiga LLLNNNN (sem pista explicita, exige >= 3 dos 4 digitos finais genuinos)
    const tailDigitCount = (raw.slice(3).match(/\d/g) || []).length;
    if (tailDigitCount >= 3 || (hasPlateCue && tailDigitCount >= 2)) {
      const aArr = [
        toAlpha(raw[0]), toAlpha(raw[1]), toAlpha(raw[2]),
        toDigit(raw[3]), toDigit(raw[4]), toDigit(raw[5]), toDigit(raw[6])
      ];
      const aStr = aArr.join("");
      if (/^[A-Z]{3}[0-9]{4}$/.test(aStr)) {
        let aDiffs = 0;
        for (let i = 0; i < 7; i++) {
          if (aStr[i] !== raw[i]) aDiffs++;
        }
        if ((tailDigitCount >= 3 && aDiffs <= 2) || (hasPlateCue && tailDigitCount >= 2 && aDiffs <= 3)) {
          return { plate: aStr.slice(0, 3) + "-" + aStr.slice(3), rawDigits: aStr, format: "ANTIGA", uncertain: aStr !== raw };
        }
      }
    }
    return null;
  }

  function normFold(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  function looksLikeBrCell(digits) {
    return /^[1-9]{2}9\d{8}$/.test(String(digits || ""));
  }

  function stripAfterFoldLabel(origText, foldLabelRe) {
    const src = String(origText || "");
    const rawFold = src.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
    const m = rawFold.match(foldLabelRe);
    if (!m) return "";
    const endIdx = (m.index || 0) + m[0].length;
    return src.slice(endIdx).trim();
  }

  const DOC_NAME_BLACKLIST_RE = /(?:^|\b)(CNH|CARTEIRA(?:\s+NACIONAL)?|HABILIT[A-Z]*|REGISTRO\s+GERAL|IDENTIDAD[A-Z]*|RG|CPF|CIN|CRLV|CRV|DOCUMENTO[S]?|REPUBLICA|FEDERATIV[A-Z]*|BRASIL|MINISTERIO|INFRAESTRUTURA|TRANSPORTES|DETRAN|SENATRAN|DENATRAN|SECRETARI[A-Z]*|SEGURANCA|VALID[A-Z]*|EMISS[A-Z]*|FILIAC[A-Z]*|ASSINAT[A-Z]*|CATEG[A-Z]*|MOTORISTA|PERMISS[A-Z]*|N[O0]ME|MOME|DOC\.?\s*IDENT[A-Z]*|REGISTR[A-Z]*|NASC[A-Z]*|EXPED[A-Z]*|ORIGEM|NATURALID[A-Z]*|OBSERV[A-Z]*|TERRITORI[A-Z]*|DIRETOR|INSTITUT[A-Z]*|PROIBIDO|ELEITOR[A-Z]*|JUSTICA|MATRICUL[A-Z]*|NAME|SURNAME|FILIATION|CERTIDAO|GOVERNO|ESTADUAL)(?:\b|$)/;

  function cleanPersonNameValue(rawVal) {
    let s = String(rawVal || "")
      .replace(/\s*\/\s*(?:NAME|FIRST\s+NAME|SURNAME|FILIATION|MOTHER|FATHER|NOMBRE).*$/i, "")
      .replace(/^[\d:.\-\s|/]+|[\d:.\-\s|/]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!s || s.length < 3 || /\d/.test(s)) return "";
    const uf = normFold(s);
    if (/^(?:\d+\s*(?:E|AND)?\s*\d*\s+)?(?:(?:N[O0]ME|MOME)(?:\s+COMPLETO|\s+SOCIAL|\s+E\s+SOBRENOME)?|FILIACAO|MAE|PAI|GENITORA?)$/.test(uf)) {
      return "";
    }
    if (DOC_NAME_BLACKLIST_RE.test(uf)) {
      return "";
    }
    return /[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,}/i.test(s) ? s : "";
  }

  function cleanFullPersonNameValue(rawVal) {
    const s = cleanPersonNameValue(rawVal);
    if (!s) return "";
    if (!/^[A-ZÁÉÍÓÚÂÊÔÃÕÇÀÈÌÒÙÄËÏÖÜŸ\s]+$/i.test(s)) return "";
    const words = s.split(/\s+/).filter(Boolean);
    if (words.length < 2) return "";
    const longWords = words.filter(function (w) { return w.length >= 2; });
    if (longWords.length < 2) return "";
    return s;
  }

  function classifyDocumentStructure(rawTextOrLines, visualSig) {
    const rawLineList = Array.isArray(rawTextOrLines)
      ? rawTextOrLines
      : String(rawTextOrLines || "").split(/\r?\n/);
    const fullFold = rawLineList.map(function (it) {
      const t = typeof it === "string" ? it : (it && it.text ? it.text : "");
      return normFold(t);
    }).filter(Boolean).join("\n");
    const vSig = visualSig || {};

    const hasCnhCue = /\b(?:CARTEIRA\s+NACIONAL\s+DE\s+HABILITACAO|CNH|SENATRAN|DENATRAN|PERMISSAO|CAT\.?\s*HAB|N[°º.]?\s*REGISTRO|1[ªa.]?\s*HABILITACAO)\b/.test(fullFold);
    const hasCinCue = /\b(?:CARTEIRA\s+DE\s+IDENTIDADE\s+NACIONAL|REGISTRO\s+CIVIL\s+NACIONAL|\bCIN\b)\b/.test(fullFold);
    const hasRgExplicit = /\b(?:REGISTRO\s+GERAL|CARTEIRA\s+DE\s+IDENTIDADE|VALIDA\s+EM\s+TODO|DOC\.?\s*ORIGEM|NATURALIDADE|DATA\s+DE\s+EXPEDICAO|SSP|PCMG|IGP|IFP|SDS|INSTITUTO\s+DE\s+IDENTIFICACAO)\b/.test(fullFold) ||
      (/\bRG\b/.test(fullFold) && !hasCinCue);
    const hasTituloCue = /\b(?:TITULO\s+(?:DE\s+)?ELEITOR|TITULO\s+ELEITORAL|JUSTICA\s+ELEITORAL|INSCRICAO\s+ELEITORAL)\b/.test(fullFold);
    const hasOabCue = /\b(?:ORDEM\s+DOS\s+ADVOGADOS|\bOAB\b)\b/.test(fullFold);
    const hasFuncionalCue = /\b(?:CARTEIRA\s+FUNCIONAL|IDENTIDADE\s+FUNCIONAL|POLICIA\s+(?:MILITAR|CIVIL|FEDERAL|RODOVIARIA|PENAL)|CORPO\s+DE\s+BOMBEIROS|GUARDA\s+(?:CIVIL|MUNICIPAL))\b/.test(fullFold);
    const hasCertidaoCue = /\b(?:CERTIDAO\s+DE\s+(?:NASCIMENTO|CASAMENTO|OBITO)|REGISTRO\s+CIVIL\s+DAS\s+PESSOAS|OFICIAL\s+DO\s+REGISTRO)\b/.test(fullFold);
    const hasCpfDocCue = /\b(?:CADASTRO\s+DE\s+PESSOAS\s+FISICAS|RECEITA\s+FEDERAL|COMPROVANTE\s+DE\s+SITUACAO\s+CADASTRAL)\b/.test(fullFold);

    const hasImeiCue = /\bIMEI(?:\s*[12])?\b/.test(fullFold);
    const hasPlateCue = /\b(?:PLACA|CRLV|RENAVAM|VEICULO)\b/.test(fullFold);
    const hasVinCue = /\b(?:CHASSI|VIN|RENAVAM)\b/.test(fullFold);
    const hasCivilFieldsCue = /\b(?:FILIACAO|NOME\s+DA\s+MAE|NOME\s+DO\s+PAI|\bNOME\b|\bCPF\b|\bNASCIMENTO\b)\b/.test(fullFold);
    const isGreenRgVisual = Boolean(vSig.isGreenPaperTint && (hasCivilFieldsCue || hasRgExplicit) && !hasCnhCue && !hasCinCue);

    const isCivilIdentity = Boolean(
      hasCnhCue || hasCinCue || hasRgExplicit || isGreenRgVisual ||
      hasTituloCue || hasOabCue || hasFuncionalCue || hasCertidaoCue || hasCpfDocCue ||
      (/\b(?:FILIACAO|NOME\s+DA\s+MAE|NOME\s+DO\s+PAI)\b/.test(fullFold) && !hasPlateCue && !hasVinCue)
    );

    let docType = "GENERICO";
    let docLabel = "Documento / Codigo";
    if (hasCnhCue) {
      const isDigCnh = Boolean(vSig.isScreenLcd || /\b(?:CNH\s+DIGITAL|SERPRO|CARTEIRA\s+DIGITAL|QR\s*CODE\s*SERPRO)\b/.test(fullFold));
      docType = isDigCnh ? "CNH_DIGITAL" : "CNH";
      docLabel = isDigCnh ? "CNH Digital" : "CNH";
    } else if (hasCinCue) {
      docType = "CIN";
      docLabel = "CIN (Identidade Nacional)";
    } else if (hasRgExplicit || isGreenRgVisual) {
      docType = "RG";
      docLabel = "RG";
    } else if (hasTituloCue) {
      docType = "TITULO_ELEITOR";
      docLabel = "Título de Eleitor";
    } else if (hasOabCue) {
      docType = "OAB";
      docLabel = "Carteira OAB";
    } else if (hasFuncionalCue) {
      docType = "FUNCIONAL";
      docLabel = "Carteira Funcional";
    } else if (hasCertidaoCue) {
      docType = "CERTIDAO";
      docLabel = "Certidão";
    } else if (hasCpfDocCue || (/\bCPF\b/.test(fullFold) && !hasPlateCue && !hasVinCue && !hasImeiCue)) {
      docType = "CPF";
      docLabel = "CPF";
    } else if (hasPlateCue || vSig.hasMercosulBlueBand || vSig.hasGrayMetallicPlateTone) {
      docType = vSig.hasMercosulBlueBand ? "PLACA_MERCOSUL" : (vSig.hasGrayMetallicPlateTone ? "PLACA_CINZA" : "PLACA");
      docLabel = vSig.hasMercosulBlueBand ? "Placa Mercosul" : (vSig.hasGrayMetallicPlateTone ? "Placa Cinza" : "Placa Veicular");
    } else if (hasVinCue) {
      docType = "CHASSI";
      docLabel = "Chassi (VIN 17c)";
    } else if (hasImeiCue) {
      docType = "IMEI";
      docLabel = "IMEI";
    }

    return {
      docType: docType,
      docLabel: docLabel,
      isCivilIdentity: isCivilIdentity,
      isRg: docType === "RG",
      isCin: docType === "CIN",
      isCnh: docType === "CNH" || docType === "CNH_DIGITAL",
      isPlateTarget: docType.indexOf("PLACA") === 0 || Boolean(vSig.hasMercosulBlueBand || vSig.hasGrayMetallicPlateTone),
      hasImeiCue: hasImeiCue,
      hasPlateCue: hasPlateCue,
      hasVinCue: hasVinCue,
      visualSig: vSig
    };
  }

  function finalizeIdentifiedDocType(docCls, cards) {
    if (!cards || cards.length === 0) return docCls;
    const types = new Set(cards.map(function (c) { return c.type; }));
    const plateCard = cards.find(function (c) { return c.type === "placa"; });

    if (docCls.docType === "GENERICO" || docCls.docType === "PLACA") {
      if (types.has("cnh_reg") || types.has("cnh_cat")) {
        return Object.assign({}, docCls, { docType: "CNH", docLabel: "CNH", isCivilIdentity: true });
      }
      if (types.has("rg") && !types.has("cnh_reg")) {
        return Object.assign({}, docCls, { docType: "RG", docLabel: "RG", isCivilIdentity: true });
      }
      if (types.has("placa") && !types.has("nome") && !types.has("rg") && !types.has("cpf")) {
        const isMerc = plateCard && /MERCOSUL/i.test(plateCard.label || plateCard.badge || "");
        return Object.assign({}, docCls, {
          docType: isMerc ? "PLACA_MERCOSUL" : "PLACA_CINZA",
          docLabel: isMerc ? "Placa Mercosul" : "Placa Cinza",
          isPlateTarget: true
        });
      }
      if (types.has("chassi") && !types.has("rg") && !types.has("cpf")) {
        return Object.assign({}, docCls, { docType: "CHASSI", docLabel: "Chassi (VIN 17c)" });
      }
      if (types.has("imei") && !types.has("rg") && !types.has("cpf")) {
        return Object.assign({}, docCls, { docType: "IMEI", docLabel: "IMEI" });
      }
      if (types.has("cpf") && cards.length <= 2) {
        return Object.assign({}, docCls, { docType: "CPF", docLabel: "CPF", isCivilIdentity: true });
      }
    } else if (docCls.docType === "PLACA" && plateCard) {
      const isMerc = /MERCOSUL/i.test(plateCard.label || plateCard.badge || "");
      return Object.assign({}, docCls, {
        docType: isMerc ? "PLACA_MERCOSUL" : "PLACA_CINZA",
        docLabel: isMerc ? "Placa Mercosul" : "Placa Cinza"
      });
    }
    return docCls;
  }

  function parseOperationalDocument(rawTextOrLines, rawNumbers, barcodeValues, visualSig) {
    const rawLineList = Array.isArray(rawTextOrLines)
      ? rawTextOrLines
      : String(rawTextOrLines || "").split(/\r?\n/);

    const lineObjs = [];
    rawLineList.forEach(function (item, idx) {
      const txt = String(typeof item === "string" ? item : (item && item.text ? item.text : "")).trim();
      if (!txt) return;
      const hasBox = Boolean(item && typeof item === "object" && Number.isFinite(item.left) && Number.isFinite(item.top));
      lineObjs.push({
        idx: lineObjs.length,
        origIdx: idx,
        text: txt,
        fold: normFold(txt),
        left: hasBox ? Number(item.left) : 0,
        top: hasBox ? Number(item.top) : (idx * 24),
        width: hasBox ? Math.max(20, Number(item.width || 120)) : 320,
        height: hasBox ? Math.max(12, Number(item.height || 18)) : 18,
        right: hasBox ? Number(item.right != null ? item.right : (Number(item.left) + Number(item.width || 120))) : 320,
        bottom: hasBox ? Number(item.bottom != null ? item.bottom : (Number(item.top) + Number(item.height || 18))) : (idx * 24 + 18),
        hasBox: hasBox
      });
    });

    const linesArr = lineObjs.map(function (o) { return o.text.toUpperCase(); });
    const fullFold = lineObjs.map(function (o) { return o.fold; }).join("\n");
    const docClsInitial = classifyDocumentStructure(lineObjs, visualSig);
    const cards = [];
    const seenKeys = new Set();
    const claimedDigits = new Set();

    const claimDigits = function (valStr) {
      const d = String(valStr || "").replace(/\D/g, "");
      if (d.length >= 5) claimedDigits.add(d);
    };

    const pushCard = function (type, label, value, badge, okFlag, extraMeta) {
      const cleanVal = String(value || "").trim();
      if (!cleanVal) return;
      const key = type + "::" + normFold(cleanVal);
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      cards.push({
        type: type,
        label: label,
        value: cleanVal,
        badge: badge || "",
        valid: typeof okFlag === "boolean" ? okFlag : null,
        meta: extraMeta || null
      });
    };

    const hasCnhContext = docClsInitial.isCnh || /\b(?:CNH|HABILITACAO|SENATRAN|DENATRAN|PERMISSAO|CAT\.?\s*HAB|N[°º.]?\s*REGISTRO)\b/.test(fullFold);
    const hasRgDocCue = docClsInitial.isRg || /\b(?:REGISTRO\s+GERAL|CARTEIRA\s+DE\s+IDENTIDADE|NATURALIDADE|DOC\.?\s*ORIGEM|DATA\s+DE\s+EXPEDICAO|SSP|PCMG|IGP|IFP)\b/.test(fullFold);
    const hasDocContext = docClsInitial.isCivilIdentity || hasCnhContext || hasRgDocCue || /\b(?:CPF|RG|IDENTIDADE|FILIA[CÇG]AO|MAE|PAI|NASCIMENTO)\b/.test(fullFold);

    const repairNumericNoise = function (str) {
      return String(str || "")
        .replace(/[OQ]/gi, "0")
        .replace(/[IL|]/gi, "1")
        .replace(/[S]/gi, "5")
        .replace(/[B]/gi, "8")
        .replace(/[Z]/gi, "2")
        .replace(/[G]/gi, "6");
    };

    const findSameRowRightLines = function (anchorObj, maxCount) {
      if (!anchorObj || !anchorObj.hasBox) return [];
      const aCy = anchorObj.top + anchorObj.height * 0.5;
      const tolY = Math.max(12, anchorObj.height * 0.95);
      const maxX = anchorObj.right + Math.max(220, anchorObj.width * 2.5);
      return lineObjs.filter(function (c) {
        if (c.idx === anchorObj.idx) return false;
        const cCy = c.top + c.height * 0.5;
        return Math.abs(cCy - aCy) <= tolY && c.left > anchorObj.left + 8 && c.left <= maxX;
      }).sort(function (a, b) { return a.left - b.left; }).slice(0, maxCount || 2);
    };

    const findBelowOrNextLines = function (anchorObj, maxLines) {
      const out = [];
      if (!anchorObj) return out;
      if (anchorObj.hasBox) {
        const lh = Math.max(12, anchorObj.height);
        const candidates = lineObjs.filter(function (c) {
          if (c.idx === anchorObj.idx) return false;
          const dy = c.top - anchorObj.top;
          if (dy > 2 && dy <= lh * 4.2) {
            const horizOverlap = Math.min(anchorObj.right + lh * 3.5, c.right) - Math.max(anchorObj.left - lh * 1.5, c.left);
            const leftNear = Math.abs(c.left - anchorObj.left) <= Math.max(anchorObj.width * 1.15, lh * 5.5);
            return horizOverlap > 0 || leftNear;
          }
          return false;
        }).sort(function (a, b) { return a.top - b.top; });
        for (let k = 0; k < Math.min(maxLines || 2, candidates.length); k++) {
          out.push(candidates[k]);
        }
        if (out.length > 0) return out;
      }
      for (let step = 1; step <= (maxLines || 2); step++) {
        if (anchorObj.idx + step < lineObjs.length) out.push(lineObjs[anchorObj.idx + step]);
      }
      return out;
    };

    const findInlineOrNext = function (labelRegexFold, extractor) {
      for (let i = 0; i < lineObjs.length; i++) {
        const o = lineObjs[i];
        const m = o.fold.match(labelRegexFold);
        if (!m) continue;
        const afterFold = (m[1] || o.fold.slice((m.index || 0) + m[0].length)).trim();
        const sameTry = extractor(afterFold, o.text, o);
        if (sameTry) return { value: sameTry, anchor: o, nextObjs: findBelowOrNextLines(o, 2) };
        const rightSibs = findSameRowRightLines(o, 2);
        for (let r = 0; r < rightSibs.length; r++) {
          const rTry = extractor(rightSibs[r].fold, rightSibs[r].text, rightSibs[r]);
          if (rTry) return { value: rTry, anchor: o, matchedObj: rightSibs[r], nextObjs: findBelowOrNextLines(rightSibs[r], 1) };
        }
        const below = findBelowOrNextLines(o, 2);
        for (let b = 0; b < below.length; b++) {
          const bTry = extractor(below[b].fold, below[b].text, below[b]);
          if (bTry) return { value: bTry, anchor: o, matchedObj: below[b], nextObjs: findBelowOrNextLines(below[b], 1) };
        }
        if (i + 1 < lineObjs.length) {
          const seqTry = extractor(lineObjs[i + 1].fold, lineObjs[i + 1].text, lineObjs[i + 1]);
          if (seqTry) return { value: seqTry, anchor: o, matchedObj: lineObjs[i + 1], nextObjs: lineObjs[i + 2] ? [lineObjs[i + 2]] : [] };
        }
      }
      return null;
    };

    // ==================== 1. IMEI (apenas aparelho / rotulo IMEI explicito — nunca inventa em doc civil) ====================
    const numCandidates = new Set(Array.isArray(rawNumbers) ? rawNumbers.map(function (x) { return String(x.digits || ""); }) : []);
    const imeiLabelHits = new Set();
    lineObjs.forEach(function (o, idx) {
      const hasImeiCueLine = /\bIMEI(?:\s*[12])?\b/.test(o.fold) || (idx > 0 && /\bIMEI(?:\s*[12])?\b/.test(lineObjs[idx - 1].fold));
      const grouped = o.fold.match(/\b\d{2,15}(?:[\s./-]+\d{1,6}){0,5}\b/g) || [];
      grouped.forEach(function (tok) {
        let dg = tok.replace(/\D/g, "");
        if (dg.length === 17 && /\/\d{2}$/.test(tok.trim())) dg = dg.slice(0, 15);
        if (dg.length === 15) {
          numCandidates.add(dg);
          if (hasImeiCueLine) imeiLabelHits.add(dg);
        } else if (dg.length === 14 && hasImeiCueLine) {
          numCandidates.add(dg);
          imeiLabelHits.add(dg);
        }
      });
    });
    (fullFold.replace(/[^A-Z0-9]/g, " ").match(/\d{14,16}/g) || []).forEach(function (d) { numCandidates.add(d); });
    (Array.isArray(barcodeValues) ? barcodeValues : []).forEach(function (b) {
      const m = String(b || "").match(/\d{4,17}/g) || [];
      m.forEach(function (n) { numCandidates.add(n); });
    });

    const allowImeiExtraction = !docClsInitial.isCivilIdentity || docClsInitial.hasImeiCue || imeiLabelHits.size > 0;
    let imeiIdx = 0;
    if (allowImeiExtraction) {
      numCandidates.forEach(function (d) {
        if (d.length === 15) {
          const luhnOk = isValidLuhnImei(d);
          if (luhnOk || imeiLabelHits.has(d)) {
            imeiIdx++;
            const slotLabel = imeiLabelHits.size > 1 ? ("IMEI " + imeiIdx) : "IMEI (15 digitos)";
            pushCard("imei", slotLabel, d, luhnOk ? "IMEI VALIDO (LUHN OK)" : "LUHN DIVERGENTE", luhnOk);
            claimDigits(d);
          }
        }
      });
    }

    // ==================== 2. CHASSI VIN (17c) & PLACA VEICULAR (proibido inventar em RG/CNH sem rotulo) ====================
    const allowVinExtraction = !docClsInitial.isCivilIdentity || docClsInitial.hasVinCue;
    const vinTokens = new Set();
    if (allowVinExtraction) {
      lineObjs.forEach(function (o) {
        const ln = o.text.toUpperCase();
        if (docClsInitial.isCivilIdentity && !/\b(?:CHASSI|VIN|RENAVAM)\b/.test(o.fold)) return;
        const cleaned = ln.replace(/[^A-Z0-9?*\s-]/g, " ").trim();
        cleaned.split(/\s+/).forEach(function (tk) {
          const compact = tk.replace(/[^A-Z0-9?*]/g, "");
          if (compact.length >= 16 && compact.length <= 18 && /[A-Z]/.test(compact) && /\d/.test(compact)) {
            vinTokens.add(compact);
          }
        });
        const joined = cleaned.replace(/[^A-Z0-9?*]/g, "");
        if (joined.length >= 17 && joined.length <= 24) {
          const mVin = joined.match(/[A-Z0-9?*]{17}/);
          if (mVin && /[A-Z]/.test(mVin[0]) && /\d/.test(mVin[0])) vinTokens.add(mVin[0]);
        }
      });
      vinTokens.forEach(function (vtk) {
        const rec = reconstructVinCandidates(vtk);
        if (rec) {
          pushCard(
            "chassi",
            "Chassi (VIN 17c)",
            rec.vin,
            rec.checkDigitValid
              ? (rec.uncertainCount > 0 ? "VIN RECONSTRUIDO (ISO OK)" : "VIN VALIDO (ISO 3779)")
              : ("RECONSTRUCAO (" + rec.uncertainCount + " ambig.)"),
            rec.checkDigitValid,
            rec
          );
          claimDigits(rec.vin);
        }
      });
    }

    const allowPlateExtraction = !docClsInitial.isCivilIdentity || docClsInitial.hasPlateCue;
    if (allowPlateExtraction) {
      lineObjs.forEach(function (o) {
        const lineHasPlateCue = /\b(?:PLACA|MERCOSUL|VEICULO|CARRO|MOTO)\b/.test(o.fold);
        if (docClsInitial.isCivilIdentity && !lineHasPlateCue) return;
        const parts = o.text.toUpperCase().replace(/[^A-Z0-9-]/g, " ").trim().split(/\s+/);
        for (let i = 0; i < parts.length; i++) {
          const p = parts[i].replace(/-/g, "");
          if (p.length === 7 && !vinTokens.has(p)) {
            const pl = normalizePlateCandidate(p, { explicitPlateCue: lineHasPlateCue || docClsInitial.isPlateTarget });
            if (pl) {
              const pLbl = pl.format === "MERCOSUL" ? "Placa Mercosul" : "Placa Cinza (Antiga)";
              pushCard("placa", pLbl, pl.plate, pl.uncertain ? "NORMALIZADA" : pl.format, true);
            }
          }
        }
      });
    }

    // ==================== 3. CPF vs CNH vs RG (CNH = 11 digitos; RG = 7 a 10 digitos/X) ====================
    const cnhFound = findInlineOrNext(/\b(?:(?:\d+\s+)?N[°º.]?\s*REGISTRO|REGISTRO(?:\s+CNH)?|CNH)\b(?![\s\w]*GERAL)/, function (foldTxt, _rawTxt, targetObj) {
      const m = repairNumericNoise(foldTxt).match(/\b(\d{11})\b/);
      if (m) return m[1];
      if (!hasRgDocCue && !(targetObj && /\bGERAL\b/.test(targetObj.fold))) {
        const mAlt = repairNumericNoise(foldTxt).match(/\b(\d{9,11})\b/);
        return mAlt ? mAlt[1] : "";
      }
      return "";
    });
    if (cnhFound && cnhFound.value) {
      const nextFollowsGeral = cnhFound.anchor && lineObjs[cnhFound.anchor.idx + 1] && /\bGERAL\b/.test(lineObjs[cnhFound.anchor.idx + 1].fold);
      if (!nextFollowsGeral) {
        const cnhD = cnhFound.value;
        const cnhMathOk = cnhD.length === 11 ? isValidCnh(cnhD) : null;
        pushCard("cnh_reg", "CNH (Registro)", cnhD, cnhMathOk ? "CNH VALIDA (MOD-11)" : "CNH REGISTRO", cnhMathOk === false ? null : true);
        claimDigits(cnhD);
      }
    }

    const dottedCpfs = fullFold.match(/\b\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]\d{2}\b/g) || [];
    dottedCpfs.forEach(function (rawC) {
      const d = rawC.replace(/\D/g, "");
      if (d.length === 11 && isValidCpf(d) && !claimedDigits.has(d)) {
        const fmt = d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9);
        pushCard("cpf", "CPF", fmt, "CPF VALIDO", true, { digits: d });
        claimDigits(d);
      }
    });
    const cpfLabeled = findInlineOrNext(/\bC\.?P\.?F\.?\b(?:\s*\/\s*CNPJ)?/, function (foldTxt) {
      const cleaned = repairNumericNoise(foldTxt);
      const m = cleaned.match(/\b(\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}|\d{11})\b/);
      return m ? m[1].replace(/\D/g, "") : "";
    });
    if (cpfLabeled && cpfLabeled.value && cpfLabeled.value.length === 11 && !claimedDigits.has(cpfLabeled.value)) {
      const d = cpfLabeled.value;
      const ok = isValidCpf(d);
      const fmt = d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9);
      pushCard("cpf", "CPF", fmt, ok ? "CPF VALIDO" : "CPF (CONFIRA DIGITOS)", ok, { digits: d });
      claimDigits(d);
    }
    numCandidates.forEach(function (d) {
      if (d.length !== 11 || claimedDigits.has(d)) return;
      const cpfOk = isValidCpf(d);
      const cnhOk = isValidCnh(d);
      const isCell = looksLikeBrCell(d);
      if (cpfOk && !isCell) {
        const fmt = d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9);
        pushCard("cpf", "CPF", fmt, "CPF VALIDO", true, { digits: d });
        claimDigits(d);
      } else if (cnhOk && !cpfOk && (hasCnhContext || (!isCell && !docClsInitial.isRg))) {
        pushCard("cnh_reg", "CNH (Registro)", d, "CNH VALIDA (MOD-11)", true);
        claimDigits(d);
      }
    });

    // ==================== 4. RG / CIN / OUTROS DOCUMENTOS IDENTIFICADOS ====================
    const extractRgParts = function (rawTextSeg, hasExplicitLabel) {
      const cleaned = normFold(rawTextSeg)
        .replace(/^(?:(?:\d+[A-Z]?\s+)?DOC\.?\s*IDENTIDADE|IDENTIDADE|CARTEIRA\s+DE\s+IDENTIDADE|REGISTRO\s+GERAL|ORGAO\s*EMISSOR|ORG\.?\s*EMISSOR|EMISSOR|UF|RG)\b[\s:/-]*/g, "")
        .replace(/^[\s:/-]+/, "")
        .trim();
      if (!cleaned || /^\d{3}\.\d{3}\.\d{3}-\d{2}/.test(cleaned)) return null;
      const ufPre = cleaned.match(/^((?:MG|SP|RJ|RS|BA|PR|SC|PE|CE|GO|PA|MA|PB|RN|ES|PI|AL|MT|MS|SE|TO|RO|AC|AP|RR|DF)[-\s]*)(.*)$/);
      const prefixUf = ufPre ? (ufPre[1].replace(/[-\s]+$/, "") + (/\d/.test(ufPre[2] || "") ? "-" : "")) : "";
      const bodyStr = (ufPre ? ufPre[2] : cleaned).replace(/[OQILSBZ0-9]{5,}/g, function (tok) {
        return /\d/.test(tok) ? repairNumericNoise(tok) : tok;
      });
      const targetStr = prefixUf ? (prefixUf.replace(/-$/, "") + "-" + bodyStr) : bodyStr;
      const mgMatch = targetStr.match(/\b(M[G][-\s]?\d{1,2}[.\s]?\d{3}[.\s]?\d{3}(?:[-\s]?[0-9X])?)\b/);
      if (mgMatch) {
        const num = mgMatch[1].replace(/\s+/g, "").toUpperCase();
        const tail = targetStr.slice((mgMatch.index || 0) + mgMatch[1].length).trim();
        const org = tail.match(/^((?:SSP|PCMG|PC|IFP|SDS|SESP|DETRAN|IGP|IIRGD|DGPC|DIC|[A-Z]{2})(?:\s+[A-Z]{2})?)\b/);
        return { value: num, issuer: org ? org[1] : "" };
      }
      const stdMatch = targetStr.match(/^((?:[A-Z]{1,3}[-\s]?)?\d{1,3}(?:[.\s-]?\d{3}){1,3}(?:[-\s]?[0-9X])?|\d{6,10}[0-9X]?)\b(?:\s+([A-Z]{2,6}(?:\s+[A-Z]{2})?))?/);
      if (stdMatch && stdMatch[1]) {
        const val = stdMatch[1].replace(/\s+/g, "");
        const dOnly = val.replace(/\D/g, "");
        if (dOnly.length >= 5 && dOnly.length <= 10 && !claimedDigits.has(dOnly)) {
          if (hasExplicitLabel || /[.\-]/.test(val)) {
            return { value: val, issuer: (stdMatch[2] || "").trim() };
          }
        }
      }
      return null;
    };

    const rgLabeled = findInlineOrNext(/\b(?:RG|DOC\.?\s*IDENTIDADE|IDENTIDADE|REGISTRO\s+GERAL|GERAL)\b/, function (foldTxt, rawTxt) {
      if (/^\s*(?:\/\s*ORG|EMISSOR|UF\s*$)/.test(foldTxt)) return "";
      const p = extractRgParts(foldTxt, true) || extractRgParts(rawTxt, true);
      return p ? (p.value + (p.issuer ? "||" + p.issuer : "")) : "";
    });
    if (rgLabeled && rgLabeled.value) {
      const parts = rgLabeled.value.split("||");
      pushCard("rg", "RG", parts[0], parts[1] ? ("RG • " + parts[1]) : "DOCUMENTO", true);
      claimDigits(parts[0]);
    } else if (!docClsInitial.isCin) {
      for (let i = 0; i < lineObjs.length; i++) {
        const p = extractRgParts(lineObjs[i].fold, false);
        if (p && (hasDocContext || /^MG|[.-]/.test(p.value))) {
          pushCard("rg", "RG", p.value, p.issuer ? ("RG • " + p.issuer) : "DOCUMENTO RG", true);
          claimDigits(p.value);
          break;
        }
      }
    }

    // Documentos especificos extras (Titulo Eleitor, OAB, Carteira Funcional, Certidao)
    if (docClsInitial.docType === "TITULO_ELEITOR") {
      const titFound = findInlineOrNext(/\b(?:INSCRICAO|TITULO(?:\s+DE\s+ELEITOR)?|NUMERO)\b/, function (foldTxt) {
        const m = repairNumericNoise(foldTxt).match(/\b(\d{4}[\s.-]?\d{4}[\s.-]?\d{4}|\d{12})\b/);
        return m ? m[1].replace(/\D/g, "") : "";
      }) || (function () {
        const m = fullFold.match(/\b(\d{4}\s*\d{4}\s*\d{4})\b/);
        return m ? { value: m[1].replace(/\D/g, "") } : null;
      })();
      if (titFound && titFound.value && titFound.value.length === 12) {
        pushCard("titulo_eleitor", "Título de Eleitor", titFound.value, "TITULO ELEITORAL", true);
        claimDigits(titFound.value);
      }
    } else if (docClsInitial.docType === "OAB") {
      const oabM = fullFold.match(/\bOAB(?:[-\s/]*([A-Z]{2}))?\s*[:\-]?\s*(\d{3,7}(?:[.\-]\d{3})?)\b/);
      if (oabM) {
        const oabVal = (oabM[1] ? (oabM[1] + " ") : "") + oabM[2].replace(/\s+/g, "");
        pushCard("oab", "Inscrição OAB", oabVal, "OAB", true);
        claimDigits(oabM[2]);
      }
    } else if (docClsInitial.docType === "FUNCIONAL") {
      const funcFound = findInlineOrNext(/\b(?:MATRICULA|MASP|RGPM|FUNCIONAL|RE|SIAPE)\b/, function (foldTxt) {
        const m = foldTxt.match(/\b([A-Z0-9.\-]{5,14})\b/);
        return (m && /\d/.test(m[1])) ? m[1] : "";
      });
      if (funcFound && funcFound.value) {
        pushCard("funcional", "Matrícula Funcional", funcFound.value, "FUNCIONAL", true);
        claimDigits(funcFound.value);
      }
    } else if (docClsInitial.docType === "CERTIDAO") {
      const matM = fullFold.replace(/\s+/g, "").match(/\d{30,32}/);
      if (matM) {
        pushCard("certidao", "Matrícula Certidão", matM[0], "REGISTRO CIVIL", true);
        claimDigits(matM[0]);
      }
    }

    // ==================== 5. NOME, NOME DA MAE E NOME DO PAI (COPIAVEIS SEPARADAMENTE) ====================
    let nomeFound = "";
    for (let i = 0; i < lineObjs.length; i++) {
      const o = lineObjs[i];
      if (!/\b(?:N[O0]ME|MOME)\b/.test(o.fold) || /\b(?:N[O0]ME|MOME)\s+D[OA]\s+(?:MAE|PAI)\b/.test(o.fold)) continue;
      const inlineTail = stripAfterFoldLabel(o.text, /^.*?\b(?:N[O0]ME|MOME)(?:\s+COMPLETO|\s+SOCIAL|\s+E\s+SOBRENOME)?(?:\s*\/\s*NAME(?:\s+AND\s+SURNAME)?)?\s*[:\-]?\s*/);
      let cand = cleanFullPersonNameValue(inlineTail);
      let curAnchor = o;
      if (!cand) {
        const below = findBelowOrNextLines(o, 3);
        for (let b = 0; b < below.length; b++) {
          cand = cleanFullPersonNameValue(below[b].text);
          if (cand) { curAnchor = below[b]; break; }
        }
        if (!cand) {
          for (let step = 1; step <= 3 && (i + step) < lineObjs.length; step++) {
            cand = cleanFullPersonNameValue(lineObjs[i + step].text);
            if (cand) { curAnchor = lineObjs[i + step]; break; }
          }
        }
      }
      if (cand) {
        const contList = findBelowOrNextLines(curAnchor, 1);
        const gapToCont = contList[0] ? (contList[0].top - curAnchor.bottom) : 999;
        if (contList[0] && gapToCont <= Math.max(10, curAnchor.height * 0.85) && contList[0].text === contList[0].text.toUpperCase()) {
          const cont = cleanPersonNameValue(contList[0].text);
          if (cont && cont.split(/\s+/).length <= 3 && !/\b(MAE|PAI|FILIAC|CPF|NASC)\b/.test(normFold(cont))) {
            cand = cand + " " + cont;
          }
        }
        nomeFound = cand;
        break;
      }
    }

    const grabParentExplicit = function (reLabel, siblingStopRe) {
      for (let i = 0; i < lineObjs.length; i++) {
        const o = lineObjs[i];
        if (!reLabel.test(o.fold)) continue;
        let tail = stripAfterFoldLabel(o.text, new RegExp("^.*?" + reLabel.source + "(?:\\s*\\/\\s*(?:MOTHER|FATHER))?\\s*[:\\-]?\\s*"));
        if (siblingStopRe) tail = tail.replace(siblingStopRe, "");
        const inlineCand = cleanPersonNameValue(tail);
        if (inlineCand) return inlineCand;
        const below = findBelowOrNextLines(o, 2);
        for (let b = 0; b < below.length; b++) {
          let bTxt = below[b].text;
          if (siblingStopRe) bTxt = bTxt.replace(siblingStopRe, "");
          const bCand = cleanPersonNameValue(bTxt);
          if (bCand) return bCand;
        }
      }
      return "";
    };
    let maeFound = grabParentExplicit(/\b(?:NOME\s+DA\s+MAE|FILIACAO\s+MATERNA|GENITORA|MAE)\b/, /\s*(?:[|/•]+\s*)?\b(?:NOME\s+DO\s+PAI|FILIACAO\s+PATERNA|GENITOR|PAI)\b.*$/i);
    let paiFound = grabParentExplicit(/\b(?:NOME\s+DO\s+PAI|FILIACAO\s+PATERNA|GENITOR|PAI)\b/, /\s*(?:[|/•]+\s*)?\b(?:NOME\s+DA\s+MAE|FILIACAO\s+MATERNA|GENITORA|MAE)\b.*$/i);
    const parentCollected = [];

    if (!maeFound && !paiFound) {
      for (let i = 0; i < lineObjs.length; i++) {
        const o = lineObjs[i];
        if (!/\bFILIACAO\b/.test(o.fold)) continue;
        const inlineTail = stripAfterFoldLabel(o.text, /^.*?\bFILIACAO(?:\s*\/\s*FILIATION.*?)?\s*[:\-]?\s*/);
        const firstCand = cleanPersonNameValue(inlineTail);
        if (firstCand) parentCollected.push(firstCand);

        const below = findBelowOrNextLines(o, 3);
        for (let b = 0; b < below.length; b++) {
          const bObj = below[b];
          if (/\b(?:DOC|IDENT|RG|CPF|CAT|VAL|NASC|REGISTRO|DATA|OBS|LOCAL|NATURAL)\b/.test(bObj.fold)) break;
          const bCand = cleanPersonNameValue(bObj.text);
          if (bCand && parentCollected.indexOf(bCand) < 0) parentCollected.push(bCand);
        }
        if (parentCollected.length < 2) {
          for (let j = i + 1; j <= Math.min(i + 2, lineObjs.length - 1); j++) {
            if (/\b(?:DOC|IDENT|RG|CPF|CAT|VAL|NASC|REGISTRO|DATA|OBS|LOCAL|NATURAL)\b/.test(lineObjs[j].fold)) break;
            const sCand = cleanPersonNameValue(lineObjs[j].text);
            if (sCand && parentCollected.indexOf(sCand) < 0) parentCollected.push(sCand);
          }
        }
        break;
      }
    }

    // Fallback: quando o OCR nao ler o rotulo "NOME", busca linha valida na metade superior acima da filiacao
    if (!nomeFound && (docClsInitial.isRg || docClsInitial.isCin || docClsInitial.isCnh || docClsInitial.isCivilIdentity)) {
      const filIdx = lineObjs.findIndex(function (x) { return /\bFILIACAO\b/.test(x.fold); });
      const searchLimit = filIdx > 0 ? filIdx : Math.ceil(lineObjs.length * 0.7);
      for (let i = 0; i < searchLimit; i++) {
        const o = lineObjs[i];
        if (DOC_NAME_BLACKLIST_RE.test(o.fold)) continue;
        const c = cleanFullPersonNameValue(o.text);
        if (c && c.split(/\s+/).length >= 2 && c.split(/\s+/).length <= 6 && c !== maeFound && c !== paiFound && parentCollected.indexOf(c) < 0) {
          nomeFound = c;
          break;
        }
      }
    }

    if (nomeFound) {
      pushCard("nome", "Nome", nomeFound, "TITULAR", null);
    }
    if (maeFound) pushCard("nome_mae", "Nome da Mãe", maeFound, "MAE / FILIACAO", null);
    if (paiFound) pushCard("nome_pai", "Nome do Pai", paiFound, "PAI / FILIACAO", null);
    if (!maeFound && !paiFound) {
      if (parentCollected.length >= 2) {
        pushCard("nome_pai", "Nome do Pai", parentCollected[0], "FILIACAO 1", null);
        pushCard("nome_mae", "Nome da Mãe", parentCollected[1], "FILIACAO 2", null);
      } else if (parentCollected.length === 1) {
        // Quando ha apenas um nome na filiacao no RG tradicional, registra sem presumir pai
        pushCard("filiacao", "Filiação", parentCollected[0], "FILIACAO", null);
      }
    }

    // ==================== 6. CATEGORIA CNH, VALIDADE, NASCIMENTO & EXPEDICAO (DISTINTAS) ====================
    const catFound = findInlineOrNext(/\bCAT(?:EGORIA)?(?:\s*HAB)?\b/, function (foldTxt) {
      const m = foldTxt.match(/\b([ABCE]{1,2}|ACC)\b/);
      return m ? m[1] : "";
    });
    if (catFound && catFound.value) {
      pushCard("cnh_cat", "Categoria CNH", catFound.value, "CNH", true);
    }

    const valFound = findInlineOrNext(/\bVALIDADE\b/, function (foldTxt) {
      const m = foldTxt.match(/\b(\d{2}[\/.-]\d{2}[\/.-]\d{2,4})\b/);
      return m ? m[1] : "";
    });
    if (valFound && valFound.value) {
      pushCard("cnh_val", "Validade CNH", valFound.value, "CNH", null);
      claimDigits(valFound.value);
    }

    const nascFound = findInlineOrNext(/\b(?:DATA\s+(?:DE\s+)?NASCIMENTO|NASCIMENTO|NASC\.?)\b/, function (foldTxt, _rawTxt, targetObj) {
      if (targetObj && /\b(?:EXPEDICAO|EMISSAO|VALIDADE)\b/.test(targetObj.fold) && !/\bNASC/.test(targetObj.fold)) return "";
      const m = foldTxt.match(/\b(\d{2}[\/.-]\d{2}[\/.-]\d{2,4})\b/);
      return m ? m[1] : "";
    });
    if (nascFound && nascFound.value) {
      pushCard("nasc", "Data de Nascimento", nascFound.value, "NASCIMENTO", null);
      claimDigits(nascFound.value);
    }

    const expFound = findInlineOrNext(/\b(?:DATA\s+(?:DE\s+)?(?:EXPEDICAO|EMISSAO)|EXPEDICAO|EMISSAO)\b/, function (foldTxt, _rawTxt, targetObj) {
      if (targetObj && /\bNASCIMENTO\b/.test(targetObj.fold) && !/\b(?:EXPED|EMISS)/.test(targetObj.fold)) return "";
      const m = foldTxt.match(/\b(\d{2}[\/.-]\d{2}[\/.-]\d{2,4})\b/);
      return m ? m[1] : "";
    });
    if (expFound && expFound.value && (!nascFound || expFound.value !== nascFound.value)) {
      pushCard("expedicao", "Data de Expedição", expFound.value, "EXPEDICAO", null);
      claimDigits(expFound.value);
    }

    // ==================== 7. IDENTIFICADORES EXTRA VALIDOS (SEM CAIXAS SOLTAS CEP/TEL/NUMERO) ====================
    numCandidates.forEach(function (d) {
      if (d.length < 4 || claimedDigits.has(d)) return;
      if (cards.some(function (c) { return c.value.replace(/\D/g, "") === d; })) return;
      if (d.length === 15 && allowImeiExtraction && isValidLuhnImei(d)) {
        pushCard("imei", "IMEI (15 digitos)", d, "IMEI VALIDO (LUHN OK)", true);
        claimDigits(d);
        return;
      }
      if (d.length === 11 && isValidCpf(d) && !looksLikeBrCell(d)) {
        const fmt = d.slice(0, 3) + "." + d.slice(3, 6) + "." + d.slice(6, 9) + "-" + d.slice(9);
        pushCard("cpf", "CPF", fmt, "CPF VALIDO", true, { digits: d });
        claimDigits(d);
        return;
      }
      if (d.length === 11 && isValidCnh(d) && !looksLikeBrCell(d) && (hasCnhContext || !docClsInitial.isRg)) {
        pushCard("cnh_reg", "CNH (Registro)", d, "CNH VALIDA (MOD-11)", true);
        claimDigits(d);
        return;
      }
      // Telefone apenas com rotulo explicito fora de documento de identidade
      if (!docClsInitial.isCivilIdentity && (d.length === 10 || d.length === 11)) {
        const hasPhoneCue = lineObjs.some(function (o) {
          return /\b(?:TEL|TELEFONE|FONE|CEL|CELULAR|CONTATO)\b/.test(o.fold) && o.fold.replace(/\D/g, "").includes(d);
        });
        if (hasPhoneCue) {
          pushCard("telefone", "Telefone", d, "CONTATO", null);
          claimDigits(d);
        }
      }
    });

    const orderRank = {
      nome: 1, nome_mae: 2, nome_pai: 3, filiacao: 4,
      cpf: 5, rg: 6, cnh_reg: 7, cnh_cat: 8, cnh_val: 9, nasc: 10, expedicao: 11,
      titulo_eleitor: 12, oab: 13, funcional: 14, certidao: 15,
      placa: 16, imei: 17, chassi: 18, telefone: 19
    };
    cards.sort(function (a, b) {
      return (orderRank[a.type] || 20) - (orderRank[b.type] || 20);
    });

    const finalCls = finalizeIdentifiedDocType(docClsInitial, cards);
    try {
      Object.defineProperty(cards, "docClassification", { value: finalCls, enumerable: false, configurable: true });
    } catch (_) {}

    return cards;
  }

  function classifyNumberTag(digits) {
    const len = digits.length;
    if (len === 15) return isValidLuhnImei(digits) ? "IMEI (15d • LUHN OK)" : "IMEI (15d)";
    if (len === 14) return "CNPJ / REG (14d)";
    if (len === 11 && isValidCpf(digits) && !looksLikeBrCell(digits)) return "CPF VALIDO (11d)";
    if (len === 11 && isValidCnh(digits) && !looksLikeBrCell(digits)) return "CNH (11d • MOD-11)";
    if (len >= 8 && len <= 10) return "DOC / REG (" + len + "d)";
    return "CODIGO (" + len + "d)";
  }

  function extractNumbersFromImageData(imgData) {
    if (!imgData || !imgData.data || !imgData.width || !imgData.height) return [];
    const analysis = analyzeImageFull(imgData);
    return analysis.numbers;
  }

  function scorePolaritySignal(res) {
    if (!res || !Array.isArray(res.textLines)) return 0;
    let total = 0;
    for (let i = 0; i < res.textLines.length; i++) {
      const ln = res.textLines[i];
      const alnum = (ln.text || "").replace(/[^A-Z0-9]/g, "").length;
      if (alnum < 2) continue;
      const conf = Number(ln.avgConf || 0);
      total += alnum * Math.max(0.05, conf - 0.34);
    }
    if (Array.isArray(res.foundNumbers)) {
      total += res.foundNumbers.length * 4.5;
    }
    return total;
  }

  function buildGrayscaleBuffer(imgData) {
    const w = imgData.width;
    const h = imgData.height;
    const data = imgData.data;
    const gray = new Uint8Array(w * h);
    const inkGray = new Uint8Array(w * h);
    let gMin = 255, gMax = 0;
    let tintHits = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const r = data[i], g = data[i + 1], b = data[i + 2];
      const lv = (77 * r + 150 * g + 29 * b) >> 8;
      gray[p] = lv;
      const mn = r < g ? (r < b ? r : b) : (g < b ? g : b);
      const mx = r > g ? (r > b ? r : b) : (g > b ? g : b);
      if (mx - mn > 18) tintHits++;
      // Atenua fundo colorido/esverdeado (guiloche RG/CNH) preservando tinta escura impressa
      inkGray[p] = Math.min(255, Math.round(mn * 0.45 + ((r + b) * 0.5) * 0.30 + lv * 0.25));
      if (lv < gMin) gMin = lv;
      if (lv > gMax) gMax = lv;
    }
    return { gray: gray, inkGray: inkGray, hasTint: tintHits > (w * h * 0.12), gMin: gMin, gMax: gMax };
  }

  function applyUnsharpMaskGray(src, w, h, amount) {
    if (!src || w < 12 || h < 12 || !(amount > 0)) return src;
    const out = new Uint8Array(w * h);
    const k = Math.min(1.9, Math.max(0.1, amount));
    for (let x = 0; x < w; x++) {
      out[x] = src[x];
      out[(h - 1) * w + x] = src[(h - 1) * w + x];
    }
    for (let y = 1; y < h - 1; y++) {
      const r = y * w;
      out[r] = src[r];
      out[r + w - 1] = src[r + w - 1];
      for (let x = 1; x < w - 1; x++) {
        const c = src[r + x];
        const blur = (src[r + x - 1] + src[r + x + 1] + src[r - w + x] + src[r + w + x]) * 0.25;
        const val = c + k * (c - blur);
        out[r + x] = val < 0 ? 0 : (val > 255 ? 255 : Math.round(val));
      }
    }
    return out;
  }

  function runDualPolarityAnalysis(grayBuf, w, h, gMin, gMax) {
    let scanGray = grayBuf;
    const rawSpan = gMax - gMin;
    if (rawSpan > 16 && rawSpan < 185) {
      scanGray = new Uint8Array(w * h);
      const scaleF = 255 / rawSpan;
      for (let p = 0; p < grayBuf.length; p++) {
        scanGray[p] = Math.min(255, Math.max(0, Math.round((grayBuf[p] - gMin) * scaleF)));
      }
    }
    if (rawSpan >= 35) {
      scanGray = applyUnsharpMaskGray(scanGray, w, h, 0.55);
    }

    const integral = new Int32Array((w + 1) * (h + 1));
    for (let y = 1; y <= h; y++) {
      let rowSum = 0;
      const gOff = (y - 1) * w;
      const curRow = y * (w + 1);
      const prevRow = (y - 1) * (w + 1);
      for (let x = 1; x <= w; x++) {
        rowSum += scanGray[gOff + (x - 1)];
        integral[curRow + x] = integral[prevRow + x] + rowSum;
      }
    }

    const contrastRange = rawSpan >= 35 ? 255 : Math.max(40, rawSpan);
    const adaptiveMargin = Math.max(13, Math.min(42, Math.round(contrastRange * 0.15)));
    const radius = Math.max(12, Math.min(34, Math.round(Math.min(w, h) * 0.055)));

    const darkRes = runPolarityScan(scanGray, w, h, integral, radius, false, adaptiveMargin);
    const lightRes = runPolarityScan(scanGray, w, h, integral, radius, true, adaptiveMargin);
    const lightScore = scorePolaritySignal(lightRes);
    const darkScore = scorePolaritySignal(darkRes);
    const useLight = lightScore > darkScore * 1.05;
    return {
      darkRes: darkRes,
      lightRes: lightRes,
      bestLines: useLight ? lightRes.textLines : darkRes.textLines,
      confs: useLight ? lightRes.allGlyphConfs : darkRes.allGlyphConfs,
      score: Math.max(lightScore, darkScore)
    };
  }

  function extractNumbersFromStringList(linesList) {
    const out = [];
    const seen = new Set();
    const lines = Array.isArray(linesList) ? linesList : [];
    for (let i = 0; i < lines.length; i++) {
      const item = lines[i];
      const txt = String(typeof item === "string" ? item : (item && item.text ? item.text : ""));
      const hasImeiCue = /\bIMEI(?:\s*[12])?\b/i.test(txt) || (i > 0 && /\bIMEI(?:\s*[12])?\b/i.test(String(typeof lines[i - 1] === "string" ? lines[i - 1] : (lines[i - 1] && lines[i - 1].text || ""))));
      const matches = txt.match(/\b\d{2,15}(?:[.\s/-]+\d{1,6}){0,5}\b/g) || [];
      for (let m = 0; m < matches.length; m++) {
        let d = matches[m].replace(/\D/g, "");
        if (d.length === 17 && /\/\d{2}$/.test(matches[m])) d = d.slice(0, 15);
        if (d.length < 4 || d.length > 16 || seen.has(d)) continue;
        // Nao junta datas dd/mm/aaaa em numero continuo a menos que tenha 10+ digitos de protocolo
        if (/^\d{2}[\/.-]\d{2}[\/.-]\d{2,4}$/.test(matches[m].trim())) continue;
        seen.add(d);
        const rect = (item && typeof item === "object" && Number.isFinite(item.left))
          ? { x: item.left, y: item.top, w: item.width, h: item.height }
          : null;
        out.push({
          digits: d,
          formatted: matches[m].trim(),
          tag: classifyNumberTag(d) + (hasImeiCue && d.length === 15 ? "" : ""),
          confidence: Number(item && item.confidence) || 0.92,
          rect: rect
        });
      }
    }
    return out;
  }

  function buildResultPackageFromPass(passRes, visualSig) {
    const dedup = new Map();
    const combined = passRes.darkRes.foundNumbers.concat(passRes.lightRes.foundNumbers);
    for (let i = 0; i < combined.length; i++) {
      const item = combined[i];
      const existing = dedup.get(item.digits);
      if (!existing || item.confidence > existing.confidence) {
        dedup.set(item.digits, {
          digits: item.digits,
          formatted: item.formatted,
          tag: classifyNumberTag(item.digits),
          confidence: item.confidence,
          rect: item.rect
        });
      }
    }
    const numbers = Array.from(dedup.values()).sort(function (a, b) {
      if (b.digits.length !== a.digits.length) return b.digits.length - a.digits.length;
      return b.confidence - a.confidence;
    });
    const bestLines = passRes.bestLines;
    const rawText = bestLines.map(function (l) { return l.text; }).join("\n");
    const cards = parseOperationalDocument(bestLines, numbers, [], visualSig);
    return {
      numbers: numbers,
      cards: cards,
      textLines: bestLines,
      rawText: rawText,
      confs: passRes.confs,
      score: passRes.score + (cards.length * 10)
    };
  }

  function analyzeImageFull(imgData) {
    if (!imgData || !imgData.data || !imgData.width || !imgData.height) {
      return { numbers: [], cards: [], textLines: [], rawText: "", certaintyPct: 0, hints: ["Ilumine melhor", "Foque"], quality: null, docClassification: null };
    }
    const w = imgData.width;
    const h = imgData.height;
    const visualSig = analyzeVisualTargetSignatures(imgData);
    const gs = buildGrayscaleBuffer(imgData);
    const gray = gs.gray;

    let bestPass = runDualPolarityAnalysis(gray, w, h, gs.gMin, gs.gMax);
    let bestPkg = buildResultPackageFromPass(bestPass, visualSig);

    // Em RG verde / CNH com fundo colorido, testa tambem buffer com supressao de cor (inkGray) e escolhe o mais rico
    if (gs.hasTint || visualSig.isGreenPaperTint) {
      let iMin = 255, iMax = 0;
      for (let i = 0; i < gs.inkGray.length; i++) {
        if (gs.inkGray[i] < iMin) iMin = gs.inkGray[i];
        if (gs.inkGray[i] > iMax) iMax = gs.inkGray[i];
      }
      const inkPass = runDualPolarityAnalysis(gs.inkGray, w, h, iMin, iMax);
      const inkPkg = buildResultPackageFromPass(inkPass, visualSig);
      if (inkPkg.cards.length > bestPkg.cards.length ||
          (inkPkg.cards.length === bestPkg.cards.length && inkPkg.score > bestPkg.score * 1.04)) {
        bestPass = inkPass;
        bestPkg = inkPkg;
      }
    }

    const avgCharConf = bestPkg.confs.length > 0
      ? bestPkg.confs.reduce(function (s, v) { return s + v; }, 0) / bestPkg.confs.length
      : 0;
    const docCls = bestPkg.cards.docClassification || classifyDocumentStructure(bestPkg.textLines, visualSig);
    const qualitySig = Object.assign({}, visualSig, { isPlateTarget: docCls.isPlateTarget });
    const quality = analyzeImageQuality(gray, w, h, avgCharConf, qualitySig);
    if (quality.looksLikeDigitalScreen && docCls.docType === "CNH") {
      docCls.docType = "CNH_DIGITAL";
      docCls.docLabel = "CNH Digital";
    }

    return {
      numbers: bestPkg.numbers,
      cards: bestPkg.cards,
      textLines: bestPkg.textLines,
      rawText: bestPkg.rawText,
      certaintyPct: quality.certaintyPct,
      hints: quality.hints,
      quality: quality,
      visualSig: qualitySig,
      docClassification: docCls,
      engine: "js_fallback"
    };
  }

  function getScaledImageDataForJsOcr(canvas, maxEdge) {
    const cw = canvas.width;
    const ch = canvas.height;
    const limit = maxEdge || 820;
    if (Math.max(cw, ch) <= limit || !doc || typeof doc.createElement !== "function") {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return { imgData: ctx.getImageData(0, 0, cw, ch), scale: 1 };
    }
    const sc = limit / Math.max(cw, ch);
    const sw = Math.max(32, Math.round(cw * sc));
    const sh = Math.max(32, Math.round(ch * sc));
    const tmp = doc.createElement("canvas");
    tmp.width = sw;
    tmp.height = sh;
    const tCtx = tmp.getContext("2d", { willReadFrequently: true });
    if (!tCtx) {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      return { imgData: ctx.getImageData(0, 0, cw, ch), scale: 1 };
    }
    tCtx.drawImage(canvas, 0, 0, sw, sh);
    return { imgData: tCtx.getImageData(0, 0, sw, sh), scale: sc };
  }

  async function tryNativeMlKitOcr(canvas) {
    const native = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (!native || typeof native.recognizeDocumentText !== "function" || typeof canvas.toDataURL !== "function") {
      return null;
    }
    try {
      const b64 = canvas.toDataURL("image/jpeg", 0.90);
      const res = await native.recognizeDocumentText({ imageBase64: b64, tryRotations: true });
      if (!res || !res.ok) return null;
      const lines = Array.isArray(res.lines) ? res.lines : [];
      const barcodes = Array.isArray(res.barcodes) ? res.barcodes : [];
      if (lines.length === 0 && barcodes.length === 0 && !String(res.text || "").trim()) return null;
      return {
        engine: res.engine || "mlkit_offline",
        text: String(res.text || lines.map(function (l) { return l.text || ""; }).join("\n")).trim(),
        lines: lines,
        barcodes: barcodes,
        avgConfidence: Number(res.avgConfidence || 0.88),
        imgW: Number(res.imgW || canvas.width),
        imgH: Number(res.imgH || canvas.height)
      };
    } catch (_) {
      return null;
    }
  }

  async function tryWebTextDetector(canvas) {
    if (typeof global.TextDetector !== "function") return null;
    try {
      const det = new global.TextDetector();
      const hits = await det.detect(canvas);
      if (!Array.isArray(hits) || hits.length === 0) return null;
      const lines = [];
      hits.forEach(function (h) {
        const raw = String(h && h.rawValue || "").trim();
        if (!raw) return;
        const bb = h.boundingBox || {};
        lines.push({
          text: raw,
          left: Math.round(bb.x || bb.left || 0),
          top: Math.round(bb.y || bb.top || 0),
          width: Math.round(bb.width || 100),
          height: Math.round(bb.height || 20),
          right: Math.round((bb.x || 0) + (bb.width || 100)),
          bottom: Math.round((bb.y || 0) + (bb.height || 20)),
          confidence: 0.90
        });
      });
      if (lines.length === 0) return null;
      return { engine: "web_text_detector", lines: lines, text: lines.map(function (l) { return l.text; }).join("\n"), avgConfidence: 0.90 };
    } catch (_) {
      return null;
    }
  }

  function autoCropDocumentRoiCanvas(cv) {
    if (!cv || !doc || typeof doc.createElement !== "function" || cv.width < 160 || cv.height < 120) return false;
    try {
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      if (!ctx) return false;
      const w = cv.width, h = cv.height;
      const img = ctx.getImageData(0, 0, w, h).data;
      const rowMean = new Float32Array(h);
      const colMean = new Float32Array(w);
      let stepX = Math.max(1, Math.floor(w / 120));
      let stepY = Math.max(1, Math.floor(h / 120));
      let sxCount = 0;
      for (let x = 0; x < w; x += stepX) sxCount++;
      for (let y = 0; y < h; y++) {
        let s = 0;
        const off = y * w;
        for (let x = 0; x < w; x += stepX) {
          const i = (off + x) * 4;
          s += (77 * img[i] + 150 * img[i + 1] + 29 * img[i + 2]) >> 8;
        }
        rowMean[y] = s / Math.max(1, sxCount);
      }
      let syCount = 0;
      for (let y = 0; y < h; y += stepY) syCount++;
      for (let x = 0; x < w; x++) {
        let s = 0;
        for (let y = 0; y < h; y += stepY) {
          const i = (y * w + x) * 4;
          s += (77 * img[i] + 150 * img[i + 1] + 29 * img[i + 2]) >> 8;
        }
        colMean[x] = s / Math.max(1, syCount);
      }

      let x0 = 0, x1 = w - 1, y0 = 0, y1 = h - 1;
      while (x0 < w * 0.4 && colMean[x0] < 36) x0++;
      while (x1 > w * 0.6 && colMean[x1] < 36) x1--;
      while (y0 < h * 0.4 && rowMean[y0] < 36) y0++;
      while (y1 > h * 0.6 && rowMean[y1] < 36) y1--;

      const cw = x1 - x0 + 1;
      const ch = y1 - y0 + 1;
      const marginTrimmed = x0 > w * 0.08 || x1 < w * 0.92 || y0 > h * 0.08 || y1 < h * 0.92;
      if (!marginTrimmed || cw < 90 || ch < 60 || (cw * ch) >= w * h * 0.85 || (cw * ch) < w * h * 0.06) return false;

      const padX = Math.round(cw * 0.03);
      const padY = Math.round(ch * 0.03);
      const sx = Math.max(0, x0 - padX);
      const sy = Math.max(0, y0 - padY);
      const ex = Math.min(w, x1 + 1 + padX);
      const ey = Math.min(h, y1 + 1 + padY);
      const sw = ex - sx;
      const sh = ey - sy;

      // Redimensiona documento recortado para leitura nitida (alvo 1280px na maior aresta)
      const targetMax = 1280;
      const outScale = Math.min(2.6, Math.max(1, targetMax / Math.max(sw, sh)));
      const dw = Math.round(sw * outScale);
      const dh = Math.round(sh * outScale);

      const tmp = doc.createElement("canvas");
      tmp.width = dw;
      tmp.height = dh;
      const tCtx = tmp.getContext("2d", { willReadFrequently: true });
      if (!tCtx) return false;
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = "high";
      tCtx.drawImage(cv, sx, sy, sw, sh, 0, 0, dw, dh);

      cv.width = dw;
      cv.height = dh;
      ctx.drawImage(tmp, 0, 0);
      return true;
    } catch (_) {
      return false;
    }
  }

  function applyImageEnhancementOnCanvas(srcCanvas, dstCanvas, sharpPct, highContrast) {
    if (!srcCanvas || !dstCanvas) return false;
    try {
      const w = srcCanvas.width, h = srcCanvas.height;
      if (w < 16 || h < 16) return false;
      dstCanvas.width = w;
      dstCanvas.height = h;
      const sCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
      const dCtx = dstCanvas.getContext("2d", { willReadFrequently: true });
      if (!sCtx || !dCtx) return false;
      const srcImg = sCtx.getImageData(0, 0, w, h);
      const src = srcImg.data;
      const outImg = dCtx.createImageData(w, h);
      const out = outImg.data;

      // Mede amplitude rapida antes de realcar para nao distorcer cenas escuras uniformes
      let mn = 255, mx = 0;
      for (let i = 0; i < src.length; i += 32) {
        const l = (77 * src[i] + 150 * src[i + 1] + 29 * src[i + 2]) >> 8;
        if (l < mn) mn = l;
        if (l > mx) mx = l;
      }
      if (mx - mn < 32 && !highContrast) {
        out.set(src);
        dCtx.putImageData(outImg, 0, 0);
        return true;
      }

      const k = Math.max(0, Math.min(2.2, (Number(sharpPct || 0) / 50) * 0.75));
      const stride = w * 4;
      const contrastStretch = highContrast ? (255 / Math.max(40, mx - mn)) : 1.0;

      for (let y = 0; y < h; y++) {
        const up = Math.max(0, y - 1);
        const dn = Math.min(h - 1, y + 1);
        for (let x = 0; x < w; x++) {
          const lf = Math.max(0, x - 1);
          const rt = Math.min(w - 1, x + 1);
          const idx = y * stride + x * 4;
          const idxU = up * stride + x * 4;
          const idxD = dn * stride + x * 4;
          const idxL = y * stride + lf * 4;
          const idxR = y * stride + rt * 4;
          for (let c = 0; c < 3; c++) {
            const center = src[idx + c];
            const blur = (src[idxU + c] + src[idxD + c] + src[idxL + c] + src[idxR + c]) * 0.25;
            let val = center + k * (center - blur);
            if (highContrast) {
              val = (val - mn) * contrastStretch;
            }
            out[idx + c] = val < 0 ? 0 : (val > 255 ? 255 : Math.round(val));
          }
          if (highContrast) {
            const r = out[idx], g = out[idx + 1], b = out[idx + 2];
            const minCh = r < g ? (r < b ? r : b) : (g < b ? g : b);
            const ink = Math.round(minCh * 0.50 + ((r + b) * 0.5) * 0.30 + ((77 * r + 150 * g + 29 * b) >> 8) * 0.20);
            out[idx] = out[idx + 1] = out[idx + 2] = ink < 0 ? 0 : (ink > 255 ? 255 : ink);
          }
          out[idx + 3] = src[idx + 3];
        }
      }
      dCtx.putImageData(outImg, 0, 0);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function tryWebTesseractOcr(canvas) {
    try {
      if (!global || !doc || (global.navigator && global.navigator.webdriver) || (global.navigator && global.navigator.onLine === false)) return null;
      const host = (global.location && global.location.hostname) || "";
      if (/^(127\.0\.0\.1|localhost)$/i.test(host)) return null;
      const loadTess = function () {
        if (global.Tesseract && typeof global.Tesseract.createWorker === "function") return Promise.resolve(global.Tesseract);
        if (tesseractWorkerPromise) return tesseractWorkerPromise;
        tesseractWorkerPromise = new Promise(function (resolve) {
          const s = doc.createElement("script");
          s.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js";
          s.async = true;
          s.onload = function () { resolve(global.Tesseract || null); };
          s.onerror = function () { tesseractWorkerPromise = null; resolve(null); };
          doc.head.appendChild(s);
        });
        return tesseractWorkerPromise;
      };
      const Tess = await loadTess();
      if (!Tess || typeof Tess.createWorker !== "function") return null;

      // Gera copia ampliada e limpa para leitura de texto impresso em desktop/web
      const maxE = Math.max(canvas.width, canvas.height);
      const scaleUp = maxE < 1400 ? Math.min(2.2, 1450 / Math.max(1, maxE)) : 1;
      const tmp = doc.createElement("canvas");
      tmp.width = Math.round(canvas.width * scaleUp);
      tmp.height = Math.round(canvas.height * scaleUp);
      const tCtx = tmp.getContext("2d", { willReadFrequently: true });
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = "high";
      tCtx.drawImage(canvas, 0, 0, tmp.width, tmp.height);

      const worker = await Tess.createWorker("por");
      try {
        const ret = await worker.recognize(tmp);
        const data = ret && ret.data;
        if (!data) return null;
        const lines = [];
        if (Array.isArray(data.lines) && data.lines.length > 0) {
          data.lines.forEach(function (ln) {
            const t = String(ln && ln.text || "").trim();
            if (!t) return;
            const bb = ln.bbox || {};
            lines.push({
              text: t,
              left: Math.round(bb.x0 || 0),
              top: Math.round(bb.y0 || 0),
              right: Math.round(bb.x1 || 100),
              bottom: Math.round(bb.y1 || 20),
              width: Math.max(10, Math.round((bb.x1 || 100) - (bb.x0 || 0))),
              height: Math.max(10, Math.round((bb.y1 || 20) - (bb.y0 || 0))),
              confidence: Math.max(0, Math.min(1, Number(ln.confidence || 80) / 100))
            });
          });
        }
        return {
          engine: "tesseract_web",
          lines: lines,
          text: String(data.text || "").trim(),
          avgConfidence: Math.max(0, Math.min(1, Number(data.confidence || 75) / 100))
        };
      } finally {
        try { await worker.terminate(); } catch (_) {}
      }
    } catch (_) {
      return null;
    }
  }

  async function extractFullFromCanvas(canvas) {
    if (!canvas) return { numbers: [], cards: [], textLines: [], rawText: "", certaintyPct: 0, hints: [], docClassification: null };
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { numbers: [], cards: [], textLines: [], rawText: "", certaintyPct: 0, hints: [], docClassification: null };

    const sigScaled = getScaledImageDataForJsOcr(canvas, 320);
    const visualSig = analyzeVisualTargetSignatures(sigScaled.imgData);

    // 1) Motor neural nativo offline Android (Google ML Kit v2): instantaneo e alta precisao em CNH, RG, IMEI e placas
    const mlRes = await tryNativeMlKitOcr(canvas);
    if (mlRes) {
      const qGray = buildGrayscaleBuffer(sigScaled.imgData).gray;
      const numbers = extractNumbersFromStringList(mlRes.lines);
      (mlRes.barcodes || []).forEach(function (bc) {
        (String(bc || "").match(/\d{4,17}/g) || []).forEach(function (num) {
          if (!numbers.some(function (x) { return x.digits === num; })) {
            numbers.unshift({ digits: num, formatted: num, tag: classifyNumberTag(num) + " • BARCODE", confidence: 0.99, rect: null });
          }
        });
      });
      const cards = parseOperationalDocument(mlRes.lines.length > 0 ? mlRes.lines : mlRes.text, numbers, mlRes.barcodes, visualSig);
      const docCls = cards.docClassification || classifyDocumentStructure(mlRes.lines.length > 0 ? mlRes.lines : mlRes.text, visualSig);
      const qualitySig = Object.assign({}, visualSig, { isPlateTarget: docCls.isPlateTarget });
      const quality = analyzeImageQuality(qGray, sigScaled.imgData.width, sigScaled.imgData.height, mlRes.avgConfidence, qualitySig);
      if (quality.looksLikeDigitalScreen && docCls.docType === "CNH") {
        docCls.docType = "CNH_DIGITAL";
        docCls.docLabel = "CNH Digital";
      }
      return {
        numbers: numbers,
        cards: cards,
        textLines: mlRes.lines,
        rawText: mlRes.text,
        certaintyPct: quality.certaintyPct,
        hints: quality.hints,
        quality: quality,
        visualSig: qualitySig,
        docClassification: docCls,
        engine: mlRes.engine
      };
    }

    // 2) Fallback Web/PWA/Browser: Web BarcodeDetector + TextDetector + motor JS otimizado
    const barcodeStrings = [];
    if (typeof global.BarcodeDetector === "function") {
      try {
        const det = new global.BarcodeDetector();
        const codes = await det.detect(canvas);
        if (Array.isArray(codes)) {
          codes.forEach(function (cd) {
            const raw = String(cd && cd.rawValue || "").trim();
            if (raw) barcodeStrings.push(raw);
          });
        }
      } catch (_) {}
    }

    const webTd = await tryWebTextDetector(canvas);
    if (webTd && webTd.lines.length > 0) {
      const qGray = buildGrayscaleBuffer(sigScaled.imgData).gray;
      const numbers = extractNumbersFromStringList(webTd.lines);
      barcodeStrings.forEach(function (raw) {
        (raw.match(/\d{4,}/g) || []).forEach(function (num) {
          if (!numbers.some(function (x) { return x.digits === num; })) {
            numbers.unshift({ digits: num, formatted: num, tag: classifyNumberTag(num) + " • BARCODE", confidence: 0.99, rect: null });
          }
        });
      });
      const tdCards = parseOperationalDocument(webTd.lines, numbers, barcodeStrings, visualSig);
      const tdCls = tdCards.docClassification || classifyDocumentStructure(webTd.lines, visualSig);
      const tdQualitySig = Object.assign({}, visualSig, { isPlateTarget: tdCls.isPlateTarget });
      const quality = analyzeImageQuality(qGray, sigScaled.imgData.width, sigScaled.imgData.height, webTd.avgConfidence, tdQualitySig);
      return {
        numbers: numbers,
        cards: tdCards,
        textLines: webTd.lines,
        rawText: webTd.text,
        certaintyPct: quality.certaintyPct,
        hints: quality.hints,
        quality: quality,
        visualSig: tdQualitySig,
        docClassification: tdCls,
        engine: webTd.engine
      };
    }

    const scaled = getScaledImageDataForJsOcr(canvas, 1180);
    let analysis = analyzeImageFull(scaled.imgData);
    if (scaled.scale !== 1 && Array.isArray(analysis.numbers)) {
      const inv = 1 / scaled.scale;
      analysis.numbers.forEach(function (n) {
        if (n.rect) {
          n.rect = {
            x: Math.round(n.rect.x * inv),
            y: Math.round(n.rect.y * inv),
            w: Math.round(n.rect.w * inv),
            h: Math.round(n.rect.h * inv)
          };
        }
      });
    }

    // 3) Quando em navegador Web online (sem ML Kit nativo), reforca leitura de nomes e RG/CNH com Tesseract WASM sob demanda
    const hasCoreCivilField = analysis.cards.some(function (c) { return c.type === "nome" || c.type === "cpf" || c.type === "rg" || c.type === "cnh_reg" || c.type === "placa"; });
    if ((!hasCoreCivilField || analysis.cards.length < 4 || analysis.textLines.length < 3) &&
        !(global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative && global.Capacitor.Plugins.AzimuteNative.recognizeDocumentText)) {
      const webNeural = await tryWebTesseractOcr(canvas);
      if (webNeural && (webNeural.lines.length > 0 || webNeural.text)) {
        const mergedLines = webNeural.lines.length > 0 ? webNeural.lines : String(webNeural.text || "").split(/\r?\n/);
        const neuralNums = extractNumbersFromStringList(mergedLines);
        neuralNums.forEach(function (nn) {
          if (!analysis.numbers.some(function (x) { return x.digits === nn.digits; })) {
            analysis.numbers.push(nn);
          }
        });
        const neuralCards = parseOperationalDocument(mergedLines, analysis.numbers, barcodeStrings, visualSig);
        if (neuralCards.length >= analysis.cards.length) {
          const qGray = buildGrayscaleBuffer(sigScaled.imgData).gray;
          const nCls = neuralCards.docClassification || classifyDocumentStructure(mergedLines, visualSig);
          const nQualSig = Object.assign({}, visualSig, { isPlateTarget: nCls.isPlateTarget });
          const nQuality = analyzeImageQuality(qGray, sigScaled.imgData.width, sigScaled.imgData.height, webNeural.avgConfidence, nQualSig);
          analysis = {
            numbers: analysis.numbers,
            cards: neuralCards,
            textLines: mergedLines,
            rawText: webNeural.text || mergedLines.map(function (l) { return typeof l === "string" ? l : (l.text || ""); }).join("\n"),
            certaintyPct: nQuality.certaintyPct,
            hints: nQuality.hints,
            quality: nQuality,
            visualSig: nQualSig,
            docClassification: nCls,
            engine: webNeural.engine
          };
        }
      }
    }

    if (barcodeStrings.length > 0) {
      barcodeStrings.forEach(function (raw) {
        (raw.match(/\d{4,}/g) || []).forEach(function (num) {
          if (!analysis.numbers.some(function (x) { return x.digits === num; })) {
            analysis.numbers.unshift({
              digits: num,
              formatted: num,
              tag: classifyNumberTag(num) + " • BARCODE",
              confidence: 0.99,
              rect: null
            });
          }
        });
      });
      analysis.cards = parseOperationalDocument(analysis.textLines, analysis.numbers, barcodeStrings, visualSig);
      analysis.docClassification = analysis.cards.docClassification || analysis.docClassification;
    }
    return analysis;
  }

  async function extractNumbersFromCanvas(canvas) {
    const full = await extractFullFromCanvas(canvas);
    return full.numbers;
  }

  /* ==================== C) CONTEXTO GEOGRÁFICO & HISTÓRICO OFFLINE ==================== */
  function captureGeoContextSnapshot() {
    const now = new Date();
    const pad2 = function (n) { return String(n).padStart(2, "0"); };
    const dateStr = pad2(now.getDate()) + "/" + pad2(now.getMonth() + 1) + "/" + now.getFullYear();
    const timeStr = pad2(now.getHours()) + ":" + pad2(now.getMinutes()) + ":" + pad2(now.getSeconds());

    const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : {};
    const fix = global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.getLastFix === "function"
      ? global.AzRuntime.gps.getLastFix() : null;
    const lat = Number.isFinite(Number(tac.myPos && tac.myPos.lat)) ? Number(tac.myPos.lat)
      : (fix && Number.isFinite(Number(fix.lat)) ? Number(fix.lat) : (Number.isFinite(Number(global.azimuteLastGeoLat)) ? Number(global.azimuteLastGeoLat) : null));
    const lng = Number.isFinite(Number(tac.myPos && tac.myPos.lng)) ? Number(tac.myPos.lng)
      : (fix && Number.isFinite(Number(fix.lng)) ? Number(fix.lng) : (Number.isFinite(Number(global.azimuteLastGeoLon)) ? Number(global.azimuteLastGeoLon) : null));

    const streetEl = doc && doc.getElementById("hudCurrentStreet");
    const suburbEl = doc && doc.getElementById("hudCurrentSuburb");
    const qthBarEl = doc && doc.getElementById("statusBarQth");
    const hudLineEl = doc && doc.getElementById("azHudStreetLine");
    const rawStreet = streetEl ? streetEl.textContent.trim() : "";
    const rawSuburb = suburbEl ? suburbEl.textContent.trim() : "";
    let qthText = "";
    if (rawStreet && !/Sincronizando|Aguardando/i.test(rawStreet)) {
      qthText = rawStreet + (rawSuburb && !/^Bairro/i.test(rawSuburb) ? " • " + rawSuburb : "");
    } else if (hudLineEl && hudLineEl.textContent && !/Localizando/i.test(hudLineEl.textContent)) {
      qthText = hudLineEl.textContent.trim();
    } else if (qthBarEl && qthBarEl.textContent && qthBarEl.textContent.trim() !== "--") {
      qthText = qthBarEl.textContent.trim();
    } else {
      qthText = "Localizacao em sincronizacao";
    }

    return {
      timestamp: now.getTime(),
      dateStr: dateStr,
      timeStr: timeStr,
      qth: qthText,
      lat: lat !== null ? Number(lat.toFixed(6)) : null,
      lng: lng !== null ? Number(lng.toFixed(6)) : null,
      coordsText: (lat !== null && lng !== null) ? (lat.toFixed(6) + ", " + lng.toFixed(6)) : "GPS --"
    };
  }

  let historyQueue = Promise.resolve();

  function enqueueHistoryOp(fn) {
    const next = historyQueue.then(fn, fn);
    historyQueue = next.catch(function () { return null; });
    return next;
  }

  async function loadOcrHistoryRaw() {
    try {
      if (global.AzIdb && typeof global.AzIdb.get === "function") {
        const rec = await global.AzIdb.get("sim_logs", HISTORY_ID);
        if (rec && Array.isArray(rec.items) && rec.items.length > 0) {
          return rec.items;
        }
      }
    } catch (_) {}
    try {
      const raw = global.localStorage && global.localStorage.getItem(HISTORY_ID);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  async function loadOcrHistory() {
    try { await historyQueue; } catch (_) {}
    return loadOcrHistoryRaw();
  }

  async function persistOcrHistory(list) {
    const cleanList = Array.isArray(list) ? list.slice(0, MAX_HISTORY_ITEMS) : [];
    try {
      if (global.localStorage) {
        // Armazena fallback compacto primeiro para leitura imediata e offline sem exceder cota
        const compactForLs = cleanList.map(function (it, idx) {
          return idx < 12 ? it : Object.assign({}, it, { photoThumb: "" });
        });
        global.localStorage.setItem(HISTORY_ID, JSON.stringify(compactForLs));
      }
    } catch (_) {}
    try {
      if (global.AzIdb && typeof global.AzIdb.put === "function") {
        await global.AzIdb.put("sim_logs", { id: HISTORY_ID, items: cleanList });
      }
    } catch (_) {}
    if (global.AzOperatorAccount && typeof global.AzOperatorAccount.onOcrHistoryUpdated === "function") {
      try { global.AzOperatorAccount.onOcrHistoryUpdated(cleanList); } catch (_) {}
    }
    return cleanList;
  }

  function saveCurrentRecord(customData) {
    return enqueueHistoryOp(async function () {
      const cur = customData || lastExtractedState;
      if (!cur) return null;
      const obsInput = doc && doc.getElementById("azPhotoNumObsInput");
      const obsText = obsInput ? obsInput.value.trim() : (cur.observations || "");
      const geo = cur.geo || captureGeoContextSnapshot();

      const cv = doc && doc.getElementById("azPhotoNumCanvas");
      let thumbUrl = cur.photoThumb || "";
      if (!thumbUrl && cv && cv.width > 0 && cv.height > 0 && typeof cv.toDataURL === "function") {
        try {
          thumbUrl = cv.toDataURL("image/jpeg", 0.55);
          if (thumbUrl.length > 65000) thumbUrl = cv.toDataURL("image/jpeg", 0.35);
        } catch (_) {}
      }

      const record = {
        id: "ocr_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 999),
        timestamp: geo.timestamp,
        dateStr: geo.dateStr,
        timeStr: geo.timeStr,
        qth: geo.qth,
        lat: geo.lat,
        lng: geo.lng,
        coordsText: geo.coordsText,
        docType: (cur.docClassification && cur.docClassification.docType) || "",
        docLabel: (cur.docClassification && cur.docClassification.docLabel) || "",
        certaintyPct: Number(cur.certaintyPct || 0),
        hints: Array.isArray(cur.hints) ? cur.hints.slice() : [],
        cards: Array.isArray(cur.cards) ? cur.cards.slice() : [],
        numbers: Array.isArray(cur.numbers) ? cur.numbers.slice() : [],
        rawText: String(cur.rawText || ""),
        observations: obsText,
        photoThumb: thumbUrl
      };

      const hist = await loadOcrHistoryRaw();
      hist.unshift(record);
      await persistOcrHistory(hist);
      updateHistoryCountBadge(hist.length);
      return record;
    });
  }

  function deleteHistoryRecord(recordId) {
    return enqueueHistoryOp(async function () {
      const hist = await loadOcrHistoryRaw();
      const filtered = hist.filter(function (x) { return x.id !== recordId; });
      await persistOcrHistory(filtered);
      updateHistoryCountBadge(filtered.length);
      return filtered;
    });
  }

  async function copyNumberToClipboard(text, btnEl) {
    const val = String(text || "").trim();
    if (!val) return false;
    let copied = false;
    try {
      if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
        await global.navigator.clipboard.writeText(val);
        copied = true;
      }
    } catch (_) {}
    if (!copied && doc) {
      try {
        const ta = doc.createElement("textarea");
        ta.value = val;
        ta.setAttribute("readonly", "readonly");
        ta.style.cssText = "position:fixed;left:-9999px;top:0;";
        doc.body.appendChild(ta);
        ta.select();
        copied = doc.execCommand("copy");
        doc.body.removeChild(ta);
      } catch (_) {}
    }
    if (btnEl) {
      const prev = btnEl.textContent;
      btnEl.textContent = "COPIADO";
      btnEl.style.background = "#4ADE80";
      btnEl.style.color = "#010101";
      btnEl.style.borderColor = "#4ADE80";
      setTimeout(function () {
        btnEl.textContent = prev || "COPIAR";
        btnEl.style.background = "#C5A869";
        btnEl.style.color = "#010101";
        btnEl.style.borderColor = "#C5A869";
      }, 1400);
    }
    if (typeof global.showToast === "function") {
      global.showToast("Copiado: " + val);
    } else if (global.AzTac && typeof global.AzTac.showToast === "function") {
      global.AzTac.showToast("Copiado: " + val);
    }
    return copied;
  }

  const IMEI_OFFICIAL_PORTAL_URL = "https://www.consultaaparelhoimpedido.com.br/public-web/home?cid=174624";
  const IMEI_INST_URL_KEY = "az_inst_imei_url_v1";

  function getInstitutionalImeiUrl() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(IMEI_INST_URL_KEY) : "";
      const val = String(raw || "").trim();
      return /^https?:\/\//i.test(val) ? val : "";
    } catch (_) {
      return "";
    }
  }

  function setInstitutionalImeiUrl(rawUrl) {
    const clean = String(rawUrl || "").trim();
    const safe = /^https?:\/\//i.test(clean) ? clean : "";
    try {
      if (global.localStorage) {
        if (safe) global.localStorage.setItem(IMEI_INST_URL_KEY, safe);
        else global.localStorage.removeItem(IMEI_INST_URL_KEY);
      }
    } catch (_) {}
    return safe;
  }

  async function lookupImeiWithLuhnAndCopy(rawImei, btnEl, opts) {
    const o = opts || {};
    const digits = String(rawImei || "").replace(/\D/g, "");
    const validLen = digits.length === 15;
    const validLuhn = validLen && isValidLuhnImei(digits);
    if (!validLuhn) {
      const errMsg = "IMEI invalido no digito verificador Luhn (" + digits.length + " digitos). Confira os 15 digitos antes de consultar.";
      if (typeof global.showToast === "function") global.showToast(errMsg, 4200);
      return {
        ok: false,
        validLuhn: false,
        imei: digits,
        copied: false,
        message: errMsg
      };
    }

    const copied = await copyNumberToClipboard(digits, btnEl);
    const instUrl = o.useInstitutional ? getInstitutionalImeiUrl() : "";
    const targetUrl = instUrl || IMEI_OFFICIAL_PORTAL_URL;
    if (o.openPortal !== false) {
      if (typeof global.azOpenExternalUrl === "function") {
        try { global.azOpenExternalUrl(targetUrl); } catch (_) {}
      } else if (typeof global.open === "function") {
        try { global.open(targetUrl, "_blank", "noopener,noreferrer"); } catch (_) {}
      }
    }
    const captchaNote = instUrl
      ? "IMEI validado (Luhn) e copiado. Portal institucional aberto para consulta direta."
      : "IMEI validado (Luhn) e copiado. O portal Anatel exige CAPTCHA humano anti-robo (sem bypass automatico): cole e conclua a verificacao.";
    if (typeof global.showToast === "function") {
      global.showToast(captchaNote, 4800);
    }
    return {
      ok: true,
      validLuhn: true,
      imei: digits,
      copied: copied,
      url: targetUrl,
      institutional: Boolean(instUrl),
      message: captchaNote
    };
  }

  function syncQuickImeiUi(rawVal) {
    if (!doc) return { digits: "", validLuhn: false };
    const inp = doc.getElementById("azQuickImeiInput");
    const badge = doc.getElementById("azQuickImeiLuhnBadge");
    const instInp = doc.getElementById("azInstImeiUrlInput");
    if (instInp && !instInp._azImeiBound) {
      instInp._azImeiBound = true;
      instInp.value = getInstitutionalImeiUrl();
      instInp.addEventListener("change", function () {
        setInstitutionalImeiUrl(instInp.value);
      });
    }
    const src = rawVal !== undefined ? rawVal : (inp ? inp.value : "");
    const digits = String(src || "").replace(/\D/g, "");
    const validLuhn = digits.length === 15 && isValidLuhnImei(digits);
    if (badge) {
      if (!digits.length) {
        badge.textContent = "AGUARDANDO 15 DIGITOS";
        badge.style.color = "#9A968B";
        badge.style.borderColor = "#3A362C";
      } else if (digits.length < 15) {
        badge.textContent = digits.length + "/15 DIGITOS";
        badge.style.color = "#FBBF24";
        badge.style.borderColor = "#C5A869";
      } else if (validLuhn) {
        badge.textContent = "LUHN OK • PRONTO";
        badge.style.color = "#4ADE80";
        badge.style.borderColor = "#4ADE80";
      } else {
        badge.textContent = "LUHN INVALIDO";
        badge.style.color = "#FCA5A5";
        badge.style.borderColor = "#EF4444";
      }
    }
    return { digits: digits, validLuhn: validLuhn };
  }

  /* ==================== FLUXO C (DISPARO CONTEXTUAL) & FACIAL 1:1 ==================== */
  const FLUXO_C_TARGETS = {
    reds: {
      label: "REDS",
      toolId: "reds",
      title: "REDS",
      url: "https://api-sso.sids.mg.gov.br/authenticationendpoint/login.do?client_id=kT8uHiArnyXY4UrLHxYwEcaJsIUa&commonAuthCallerPath=%2Foauth2%2Fauthorize&forceAuth=false&passiveAuth=false&redirect_uri=https%3A%2F%2Fweb.sids.mg.gov.br%2Freds%2Findex.do&response_type=code&scope=openid&tenantDomain=carbon.super&sessionDataKey=0d7a6245-ae7c-4816-a15e-68d8167dfe8d&relyingParty=kT8uHiArnyXY4UrLHxYwEcaJsIUa&type=oidc&sp=REDS&isSaaSApp=false&authenticators=BasicAuthenticator%3ALOCAL"
    },
    bnmp: {
      label: "BNMP",
      toolId: "bnmp",
      title: "BNMP (CNJ)",
      url: "https://portalbnmp.cnj.jus.br/#/captcha/%2Fpesquisa-peca"
    },
    senatran: {
      label: "SENATRAN",
      toolId: "senatran",
      title: "SENATRAN",
      url: "https://portalservicos.senatran.serpro.gov.br/"
    },
    qapp: {
      label: "QAPP",
      packageName: "br.gov.mg.policiamilitar.qapp2"
    }
  };

  function getFluxoCActionsForCard(card) {
    const t = String((card && card.type) || "").toLowerCase();
    const digitsOnly = String((card && ((card.meta && card.meta.digits) || card.value)) || "").replace(/\D/g, "");
    if (t === "imei" || digitsOnly.length === 15) {
      return ["imei", "reds", "qapp"];
    }
    if (t === "placa" || t === "chassi") {
      return ["senatran", "qapp", "reds"];
    }
    if (t === "cnh" || t === "cnh_reg") {
      return ["senatran", "bnmp", "qapp", "reds"];
    }
    if (t === "cpf" || t === "rg" || t === "nome" || t === "nome_mae" || t === "nome_pai" || t === "mae" || t === "pai") {
      return ["bnmp", "qapp", "reds", "senatran"];
    }
    return ["reds", "bnmp", "senatran", "qapp"];
  }

  async function dispatchFluxoCTarget(kind, valueText, btnEl) {
    const cleanVal = String(valueText || "").trim();
    if (kind === "imei") {
      return lookupImeiWithLuhnAndCopy(cleanVal, btnEl);
    }
    await copyNumberToClipboard(cleanVal, btnEl);
    const spec = FLUXO_C_TARGETS[kind];
    if (!spec) return { ok: false };
    if (kind === "qapp") {
      if (typeof global.azLaunchNativeAppShortcut === "function") {
        return global.azLaunchNativeAppShortcut({
          appId: "qapp",
          packageName: spec.packageName,
          copyText: cleanVal,
          label: "QAPP PMMG"
        });
      }
      return { ok: false, reason: "no_launcher" };
    }
    if (global.AzExternalViewer && typeof global.AzExternalViewer.openUrl === "function") {
      global.AzExternalViewer.openUrl(spec.url, { title: spec.title, toolId: spec.toolId });
    } else if (typeof global.azOpenExternalUrl === "function") {
      global.azOpenExternalUrl(spec.url);
    } else if (typeof global.open === "function") {
      try { global.open(spec.url, "_blank", "noopener,noreferrer"); } catch (_) {}
    }
    return { ok: true, target: kind, copied: cleanVal };
  }

  function createDefaultFaceCrop() {
    return { x: 0.2, y: 0.12, w: 0.6, h: 0.72 };
  }

  const faceSlots = {
    ref: { sourceCanvas: null, crop: createDefaultFaceCrop(), objectUrl: null, label: "Referencia (Procurado)" },
    probe: { sourceCanvas: null, crop: createDefaultFaceCrop(), objectUrl: null, label: "Abordado (Na Hora)" }
  };

  function normalizeCropBox(crop) {
    const c = crop || createDefaultFaceCrop();
    const w = Math.max(0.15, Math.min(1, Number(c.w) || 0.6));
    const h = Math.max(0.15, Math.min(1, Number(c.h) || 0.72));
    const x = Math.max(0, Math.min(1 - w, Number(c.x) || 0));
    const y = Math.max(0, Math.min(1 - h, Number(c.y) || 0));
    return { x: x, y: y, w: w, h: h };
  }

  function renderFaceSlotCanvas(slotKey) {
    if (!doc) return;
    const slot = faceSlots[slotKey];
    const canvasId = slotKey === "ref" ? "azFaceRefCanvas" : "azFaceProbeCanvas";
    const cv = doc.getElementById(canvasId);
    if (!cv) return;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    if (!slot || !slot.sourceCanvas) {
      cv.width = 240;
      cv.height = 180;
      ctx.fillStyle = "#010101";
      ctx.fillRect(0, 0, cv.width, cv.height);
      ctx.strokeStyle = "#3A362C";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(8, 8, cv.width - 16, cv.height - 16);
      ctx.fillStyle = "#9A968B";
      ctx.font = "bold 11px monospace";
      ctx.textAlign = "center";
      ctx.fillText("Sem foto carregada", cv.width / 2, cv.height / 2);
      return;
    }

    const src = slot.sourceCanvas;
    cv.width = src.width;
    cv.height = src.height;
    ctx.drawImage(src, 0, 0, cv.width, cv.height);

    const crop = normalizeCropBox(slot.crop);
    const rx = Math.round(crop.x * cv.width);
    const ry = Math.round(crop.y * cv.height);
    const rw = Math.max(12, Math.round(crop.w * cv.width));
    const rh = Math.max(12, Math.round(crop.h * cv.height));

    // Mascara sutil fora do recorte selecionado para facilitar enquadramento visual do rosto
    ctx.save();
    ctx.fillStyle = "rgba(1,1,1,0.45)";
    ctx.fillRect(0, 0, cv.width, ry);
    ctx.fillRect(0, ry + rh, cv.width, Math.max(0, cv.height - (ry + rh)));
    ctx.fillRect(0, ry, rx, rh);
    ctx.fillRect(rx + rw, ry, Math.max(0, cv.width - (rx + rw)), rh);

    ctx.strokeStyle = "#C5A869";
    ctx.lineWidth = Math.max(2, Math.round(Math.min(cv.width, cv.height) * 0.012));
    ctx.strokeRect(rx, ry, rw, rh);

    // Alcas nos 4 cantos do retangulo facial
    const corner = Math.max(8, Math.round(Math.min(rw, rh) * 0.14));
    ctx.fillStyle = "#C5A869";
    ctx.fillRect(rx - 2, ry - 2, corner, 3);
    ctx.fillRect(rx - 2, ry - 2, 3, corner);
    ctx.fillRect(rx + rw - corner + 2, ry - 2, corner, 3);
    ctx.fillRect(rx + rw - 1, ry - 2, 3, corner);
    ctx.fillRect(rx - 2, ry + rh - 1, corner, 3);
    ctx.fillRect(rx - 2, ry + rh - corner + 2, 3, corner);
    ctx.fillRect(rx + rw - corner + 2, ry + rh - 1, corner, 3);
    ctx.fillRect(rx + rw - 1, ry + rh - corner + 2, 3, corner);
    ctx.restore();
  }

  async function autoDetectFaceCrop(slotKey) {
    const slot = faceSlots[slotKey];
    if (!slot || !slot.sourceCanvas) return createDefaultFaceCrop();
    const src = slot.sourceCanvas;
    let detected = null;

    if (typeof global.FaceDetector === "function") {
      try {
        const fd = new global.FaceDetector({ fastMode: true, maxDetectedFaces: 2 });
        const faces = await fd.detect(src);
        if (faces && faces.length > 0 && faces[0].boundingBox) {
          const b = faces[0].boundingBox;
          const padW = b.width * 0.14;
          const padH = b.height * 0.16;
          detected = normalizeCropBox({
            x: (b.x - padW) / Math.max(1, src.width),
            y: (b.y - padH) / Math.max(1, src.height),
            w: (b.width + padW * 2) / Math.max(1, src.width),
            h: (b.height + padH * 2) / Math.max(1, src.height)
          });
        }
      } catch (_) {}
    }

    if (!detected) {
      // Saliencia local de retrato/pele em YCbCr aproximado para centralizar rosto automaticamente
      const sctx = src.getContext("2d", { willReadFrequently: true });
      const data = sctx ? sctx.getImageData(0, 0, src.width, src.height).data : null;
      if (data) {
        let minX = src.width, minY = src.height, maxX = 0, maxY = 0, hits = 0;
        const stepX = Math.max(2, Math.floor(src.width / 80));
        const stepY = Math.max(2, Math.floor(src.height / 80));
        for (let y = Math.floor(src.height * 0.05); y < Math.floor(src.height * 0.85); y += stepY) {
          for (let x = Math.floor(src.width * 0.08); x < Math.floor(src.width * 0.92); x += stepX) {
            const idx = (y * src.width + x) * 4;
            const r = data[idx], g = data[idx + 1], b = data[idx + 2];
            const isSkin = r > 75 && g > 40 && b > 20 && (r - g) > 10 && r > b && Math.max(r, g, b) - Math.min(r, g, b) > 15;
            if (isSkin) {
              hits++;
              if (x < minX) minX = x;
              if (y < minY) minY = y;
              if (x > maxX) maxX = x;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (hits >= 14 && (maxX - minX) >= src.width * 0.14 && (maxY - minY) >= src.height * 0.14) {
          detected = normalizeCropBox({
            x: minX / src.width,
            y: minY / src.height,
            w: (maxX - minX) / src.width,
            h: (maxY - minY) / src.height
          });
        }
      }
    }

    slot.crop = detected || createDefaultFaceCrop();
    renderFaceSlotCanvas(slotKey);
    return slot.crop;
  }

  function setFaceSlotCanvas(slotKey, canvasOrImg) {
    if (!doc || !faceSlots[slotKey] || !canvasOrImg) return null;
    const nw = canvasOrImg.naturalWidth || canvasOrImg.videoWidth || canvasOrImg.width || 240;
    const nh = canvasOrImg.naturalHeight || canvasOrImg.videoHeight || canvasOrImg.height || 240;
    const scale = Math.min(1, 640 / Math.max(1, nw, nh));
    const cw = Math.max(48, Math.round(nw * scale));
    const ch = Math.max(48, Math.round(nh * scale));
    const off = doc.createElement("canvas");
    off.width = cw;
    off.height = ch;
    const ctx = off.getContext("2d", { willReadFrequently: true });
    if (ctx) ctx.drawImage(canvasOrImg, 0, 0, cw, ch);
    faceSlots[slotKey].sourceCanvas = off;
    faceSlots[slotKey].crop = createDefaultFaceCrop();
    renderFaceSlotCanvas(slotKey);
    return off;
  }

  async function loadFaceImageFromFile(slotKey, file) {
    if (!file || !doc || !faceSlots[slotKey]) return false;
    const prevUrl = faceSlots[slotKey].objectUrl;
    if (prevUrl) {
      try { URL.revokeObjectURL(prevUrl); } catch (_) {}
    }
    const url = URL.createObjectURL(file);
    faceSlots[slotKey].objectUrl = url;
    return new Promise(function (resolve) {
      const img = new Image();
      img.onload = async function () {
        setFaceSlotCanvas(slotKey, img);
        await autoDetectFaceCrop(slotKey);
        resolve(true);
      };
      img.onerror = function () { resolve(false); };
      img.src = url;
    });
  }

  function extractFacePatchFeatures(sourceCanvas, cropBox) {
    if (!doc || !sourceCanvas) return null;
    const crop = normalizeCropBox(cropBox);
    const sz = 32;
    const sx = Math.max(0, Math.round(crop.x * sourceCanvas.width));
    const sy = Math.max(0, Math.round(crop.y * sourceCanvas.height));
    const sw = Math.max(8, Math.round(crop.w * sourceCanvas.width));
    const sh = Math.max(8, Math.round(crop.h * sourceCanvas.height));

    const patchCv = doc.createElement("canvas");
    patchCv.width = sz;
    patchCv.height = sz;
    const pctx = patchCv.getContext("2d", { willReadFrequently: true });
    if (!pctx) return null;
    pctx.imageSmoothingEnabled = true;
    pctx.imageSmoothingQuality = "high";
    pctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, sz, sz);
    const data = pctx.getImageData(0, 0, sz, sz).data;

    const N = sz * sz;
    const gray = new Float32Array(N);
    let mean = 0;
    const hist = new Float32Array(16);
    for (let i = 0; i < N; i++) {
      const idx = i * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      gray[i] = lum;
      mean += lum;
      hist[Math.min(15, Math.floor(lum / 16))] += 1;
    }
    mean /= N;

    let varSum = 0;
    const znorm = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const d = gray[i] - mean;
      znorm[i] = d;
      varSum += d * d;
    }
    const std = Math.sqrt(varSum / N) || 1;
    for (let i = 0; i < N; i++) znorm[i] /= std;
    for (let b = 0; b < 16; b++) hist[b] /= N;

    const grad = new Float32Array(N);
    for (let y = 1; y < sz - 1; y++) {
      for (let x = 1; x < sz - 1; x++) {
        const p = y * sz + x;
        const gx = znorm[p + 1] - znorm[p - 1];
        const gy = znorm[p + sz] - znorm[p - sz];
        grad[p] = Math.sqrt(gx * gx + gy * gy);
      }
    }
    return { znorm: znorm, grad: grad, hist: hist, size: sz };
  }

  function compareFaceCanvases(canvasA, cropA, canvasB, cropB) {
    const fA = extractFacePatchFeatures(canvasA, cropA);
    const fB = extractFacePatchFeatures(canvasB, cropB);
    if (!fA || !fB) {
      return { ok: false, similarityPct: 0, band: "INDISPONIVEL", message: "Carregue as duas fotos para comparar." };
    }
    const N = fA.znorm.length;
    let dotZ = 0, normZ1 = 0, normZ2 = 0;
    let dotG = 0, normG1 = 0, normG2 = 0;
    for (let i = 0; i < N; i++) {
      const a = fA.znorm[i], b = fB.znorm[i];
      dotZ += a * b;
      normZ1 += a * a;
      normZ2 += b * b;

      const ga = fA.grad[i], gb = fB.grad[i];
      dotG += ga * gb;
      normG1 += ga * ga;
      normG2 += gb * gb;
    }
    const zncc = dotZ / (Math.sqrt(normZ1 * normZ2) || 1); // [-1, 1]
    const gradCos = dotG / (Math.sqrt(normG1 * normG2) || 1); // [0, 1]
    let histInter = 0;
    for (let h = 0; h < 16; h++) {
      histInter += Math.min(fA.hist[h], fB.hist[h]);
    }

    const znccNorm = Math.max(0, Math.min(1, (zncc + 0.15) / 1.15));
    const combined = (znccNorm * 0.55) + (Math.max(0, Math.min(1, gradCos)) * 0.30) + (Math.max(0, Math.min(1, histInter)) * 0.15);
    const pct = Math.max(0, Math.min(100, Math.round(combined * 100)));
    const band = pct >= 78 ? "ALTA SIMILARIDADE VISUAL" : (pct >= 55 ? "SIMILARIDADE MODERADA" : "BAIXA SIMILARIDADE");
    return {
      ok: true,
      similarityPct: pct,
      band: band,
      requiresHumanCheck: true,
      alertText: "APOIO VISUAL: CONFERENCIA HUMANA OBRIGATORIA (" + pct + "%). Nao substitui identificacao civil ou pericia.",
      metrics: {
        zncc: Number(zncc.toFixed(3)),
        edgeSimilarity: Number(gradCos.toFixed(3)),
        toneOverlap: Number(histInter.toFixed(3))
      }
    };
  }

  function compareFacesNow(opts) {
    const o = opts || {};
    const res = compareFaceCanvases(
      faceSlots.ref.sourceCanvas,
      faceSlots.ref.crop,
      faceSlots.probe.sourceCanvas,
      faceSlots.probe.crop
    );
    if (!doc) return res;
    const scoreBadge = doc.getElementById("azFaceScoreBadge");
    const scoreBar = doc.getElementById("azFaceScoreBar");
    const summaryEl = doc.getElementById("azFaceResultSummary");
    const alertEl = doc.getElementById("azFaceHumanAlert");
    const boxEl = doc.getElementById("azFaceResultBox");
    if (boxEl) boxEl.style.display = "flex";

    if (!res.ok) {
      if (scoreBadge) {
        scoreBadge.textContent = "--% SIMILARIDADE";
        scoreBadge.style.color = "#FCA5A5";
        scoreBadge.style.borderColor = "#EF4444";
      }
      if (scoreBar) scoreBar.style.width = "0%";
      if (summaryEl) summaryEl.textContent = res.message;
      if (typeof global.showToast === "function") global.showToast(res.message);
      return res;
    }

    const color = res.similarityPct >= 78 ? "#4ADE80" : (res.similarityPct >= 55 ? "#C5A869" : "#EF4444");
    if (scoreBadge) {
      scoreBadge.textContent = res.similarityPct + "% SIMILARIDADE";
      scoreBadge.style.color = color;
      scoreBadge.style.borderColor = color;
    }
    if (scoreBar) {
      scoreBar.style.width = res.similarityPct + "%";
      scoreBar.style.background = color;
    }
    if (summaryEl) {
      summaryEl.textContent = res.band + " • Confira tracos faciais, orelhas, cicatrizes e documento civil.";
      summaryEl.style.color = color;
    }
    if (alertEl) {
      alertEl.textContent = res.alertText;
      alertEl.style.display = "block";
    }

    if (o.speak !== false && global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
      try {
        global.AzVoiceTactical.speakDynamic(
          "Comparacao facial concluida: similaridade visual estimada de " + res.similarityPct + " por cento. Conferencia humana obrigatoria."
        );
      } catch (_) {}
    }
    return res;
  }

  function bindFaceCanvasPointerCrop(canvasEl, slotKey) {
    if (!canvasEl || canvasEl._azFaceCropBound) return;
    canvasEl._azFaceCropBound = true;
    let dragging = false;
    let startPt = null;

    function normPt(ev) {
      const rect = canvasEl.getBoundingClientRect();
      const cx = (ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX) - rect.left;
      const cy = (ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY) - rect.top;
      return {
        x: Math.max(0, Math.min(1, cx / Math.max(1, rect.width))),
        y: Math.max(0, Math.min(1, cy / Math.max(1, rect.height)))
      };
    }

    canvasEl.addEventListener("pointerdown", function (ev) {
      if (!faceSlots[slotKey] || !faceSlots[slotKey].sourceCanvas) return;
      dragging = true;
      startPt = normPt(ev);
      try { canvasEl.setPointerCapture(ev.pointerId); } catch (_) {}
    });

    canvasEl.addEventListener("pointermove", function (ev) {
      if (!dragging || !startPt) return;
      const cur = normPt(ev);
      const x = Math.min(startPt.x, cur.x);
      const y = Math.min(startPt.y, cur.y);
      const w = Math.abs(cur.x - startPt.x);
      const h = Math.abs(cur.y - startPt.y);
      if (w >= 0.08 && h >= 0.08) {
        faceSlots[slotKey].crop = normalizeCropBox({ x: x, y: y, w: w, h: h });
        renderFaceSlotCanvas(slotKey);
      }
    });

    function finishDrag() {
      dragging = false;
      startPt = null;
    }
    canvasEl.addEventListener("pointerup", finishDrag);
    canvasEl.addEventListener("pointercancel", finishDrag);
  }

  function getLastExtraction() {
    if (!lastExtractedState) return null;
    let thumbUrl = "";
    const cv = doc ? doc.getElementById("azPhotoNumCanvas") : null;
    if (cv && cv.width > 0 && cv.height > 0) {
      try {
        thumbUrl = cv.toDataURL("image/jpeg", 0.55);
      } catch (_) {}
    }
    return {
      docType: (lastExtractedState.docClassification && lastExtractedState.docClassification.docType) || "",
      docLabel: (lastExtractedState.docClassification && lastExtractedState.docClassification.docLabel) || "",
      certaintyPct: Number(lastExtractedState.certaintyPct || 0),
      cards: Array.isArray(lastExtractedState.cards) ? lastExtractedState.cards.slice() : [],
      rawText: String(lastExtractedState.rawText || ""),
      geo: lastExtractedState.geo || captureGeoContextSnapshot(),
      photoThumb: thumbUrl
    };
  }

  /* ==================== UI DO MODAL & CÂMERA AO VIVO ==================== */
  function updateCertaintyUi(certPct, hints, targetPrefix) {
    if (!doc) return;
    const badge = doc.getElementById(targetPrefix + "CertBadge");
    const bar = doc.getElementById(targetPrefix + "HintsBox");
    const pct = Math.max(0, Math.min(100, Math.round(Number(certPct) || 0)));
    if (badge) {
      badge.textContent = "CERTEZA " + pct + "%";
      if (pct >= 90) {
        badge.style.color = "#4ADE80";
        badge.style.borderColor = "#4ADE80";
      } else if (pct >= 70) {
        badge.style.color = "#C5A869";
        badge.style.borderColor = "#C5A869";
      } else {
        badge.style.color = "#FCA5A5";
        badge.style.borderColor = "#EF4444";
      }
    }
    if (bar) {
      bar.innerHTML = "";
      if (pct < 90 && Array.isArray(hints) && hints.length > 0) {
        bar.style.display = "flex";
        hints.forEach(function (h) {
          const pill = doc.createElement("span");
          pill.style.cssText = "font-size:10px;font-weight:800;padding:3px 8px;border-radius:6px;background:#1A1010;border:1px solid #C5A869;color:#F2F0EA;";
          pill.textContent = h;
          bar.appendChild(pill);
        });
      } else {
        bar.style.display = "none";
      }
    }
  }

  const COMPARE_CONFUSION_PAIRS = {
    "0": ["O", "Q", "D"],
    "O": ["0", "Q", "D"],
    "Q": ["0", "O"],
    "1": ["I", "L", "7"],
    "I": ["1", "L"],
    "L": ["1", "I"],
    "5": ["S"],
    "S": ["5"],
    "8": ["B"],
    "B": ["8"],
    "2": ["Z"],
    "Z": ["2"],
    "6": ["G"],
    "G": ["6"]
  };

  function normalizeCompareCode(raw) {
    return String(raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  }

  function compareIdentifiers(capturedRaw, systemRefRaw) {
    const cap = normalizeCompareCode(capturedRaw);
    const ref = normalizeCompareCode(systemRefRaw);
    if (!ref) {
      return {
        ready: false,
        exactMatch: false,
        lengthMismatch: false,
        captured: cap,
        ref: "",
        diffs: [],
        mismatchCount: 0,
        confusionAlerts: [],
        label: ""
      };
    }
    const maxLen = Math.max(cap.length, ref.length);
    const diffs = [];
    const confusionAlerts = [];
    let mismatchCount = 0;
    for (let i = 0; i < maxLen; i++) {
      const cCh = i < cap.length ? cap.charAt(i) : "";
      const rCh = i < ref.length ? ref.charAt(i) : "";
      const isMatch = Boolean(cCh && rCh && cCh === rCh);
      let isConfusion = false;
      if (!isMatch) {
        mismatchCount++;
        const pairs = COMPARE_CONFUSION_PAIRS[cCh];
        if (pairs && pairs.indexOf(rCh) !== -1) {
          isConfusion = true;
          confusionAlerts.push({
            pos: i + 1,
            capturedChar: cCh,
            refChar: rCh,
            pair: cCh + "/" + rCh
          });
        }
      }
      diffs.push({
        pos: i + 1,
        capturedChar: cCh || "∅",
        refChar: rCh || "∅",
        match: isMatch,
        confusion: isConfusion
      });
    }
    const exactMatch = Boolean(cap && ref && cap === ref);
    return {
      ready: true,
      exactMatch: exactMatch,
      lengthMismatch: cap.length !== ref.length,
      captured: cap,
      ref: ref,
      diffs: diffs,
      mismatchCount: mismatchCount,
      confusionAlerts: confusionAlerts,
      label: !cap
        ? "AGUARDANDO LEITURA"
        : (exactMatch ? "BATE 100%" : "DIVERGÊNCIA DETECTADA")
    };
  }

  function pickPrimaryCompareCandidate(analysis) {
    if (!analysis) return "";
    const cards = Array.isArray(analysis.cards) ? analysis.cards : [];
    const priority = ["chassi", "vin", "placa", "motor", "imei", "cnh_reg", "cpf", "rg"];
    for (let p = 0; p < priority.length; p++) {
      const k = priority[p];
      const found = cards.find(function (c) {
        return String(c.type || c.id || "").toLowerCase().indexOf(k) !== -1;
      });
      if (found && (found.value || (found.meta && found.meta.digits))) {
        return String((found.meta && found.meta.digits) || found.value);
      }
    }
    if (cards.length > 0 && cards[0].value) return String(cards[0].value);
    if (Array.isArray(analysis.numbers) && analysis.numbers.length > 0) return String(analysis.numbers[0]);
    return String(analysis.rawText || "").trim();
  }

  function updateScannerCompareUi() {
    if (!doc) return;
    const inp = doc.getElementById("azScannerCompareInput");
    const capEl = doc.getElementById("azScannerCompareCaptured");
    const resEl = doc.getElementById("azScannerCompareResult");
    if (!inp || !resEl) return;

    const capturedRaw = pickPrimaryCompareCandidate(lastExtractedState);
    const capNorm = normalizeCompareCode(capturedRaw);
    if (capEl) {
      capEl.textContent = capNorm ? ("LIDO: " + capNorm) : "LIDO: (nenhuma leitura ativa)";
    }

    const refRaw = inp.value || "";
    const cmp = compareIdentifiers(capNorm, refRaw);
    if (!cmp.ready) {
      resEl.style.display = "none";
      resEl.innerHTML = "";
      return;
    }

    resEl.style.display = "flex";
    const statusBg = cmp.exactMatch ? "rgba(34,197,94,0.16)" : "rgba(239,68,68,0.16)";
    const statusBorder = cmp.exactMatch ? "#22C55E" : "#EF4444";
    const statusColor = cmp.exactMatch ? "#4ADE80" : "#FCA5A5";

    const charHtml = cmp.diffs.map(function (d) {
      const bg = d.match ? "#0F291A" : "#2D1214";
      const bd = d.match ? "#22C55E" : (d.confusion ? "#F59E0B" : "#EF4444");
      const fg = d.match ? "#4ADE80" : (d.confusion ? "#FCD34D" : "#FCA5A5");
      return '<div title="Pos ' + d.pos + ': Lido ' + escapeHtml(d.capturedChar) + ' vs Sist ' + escapeHtml(d.refChar) + '" style="display:flex;flex-direction:column;align-items:center;min-width:20px;padding:3px 4px;border-radius:6px;background:' + bg + ';border:1px solid ' + bd + ';font-family:monospace;font-size:11px;font-weight:900;color:' + fg + ';">' +
        '<span>' + escapeHtml(d.capturedChar) + '</span>' +
        '<span style="font-size:9px;opacity:0.85;border-top:1px solid rgba(255,255,255,0.12);margin-top:1px;padding-top:1px;">' + escapeHtml(d.refChar) + '</span>' +
      '</div>';
    }).join("");

    const confHtml = cmp.confusionAlerts.length > 0
      ? '<div style="font-size:10px;font-weight:800;color:#FCD34D;background:rgba(245,158,11,0.12);border:1px solid #F59E0B;border-radius:7px;padding:4px 8px;">ALERTA CONFUSÃO ÓPTICA (0/O, 1/I/L, 5/S, 8/B): ' +
        cmp.confusionAlerts.map(function (a) { return 'Pos ' + a.pos + ' (' + escapeHtml(a.pair) + ')'; }).join(', ') +
        '</div>'
      : '';

    const lenWarn = cmp.lengthMismatch
      ? '<div style="font-size:10px;color:#FCA5A5;">Comprimento distinto: Lido (' + cmp.captured.length + ') x Sistema (' + cmp.ref.length + ').</div>'
      : '';

    resEl.innerHTML = [
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border-radius:8px;background:' + statusBg + ';border:1.5px solid ' + statusBorder + ';">',
        '<strong style="font-size:11.5px;color:' + statusColor + ';letter-spacing:0.04em;">' + escapeHtml(cmp.label) + '</strong>',
        '<span style="font-size:10px;font-weight:800;color:' + statusColor + ';">' + (cmp.exactMatch ? 'SEM DIVERGÊNCIAS' : (cmp.mismatchCount + ' DIVERGÊNCIA(S)')) + '</span>',
      '</div>',
      lenWarn,
      confHtml,
      '<div style="display:flex;flex-wrap:wrap;gap:4px;">' + charHtml + '</div>'
    ].join("");
  }

  function renderStructuredCards(analysis) {
    if (!doc) return;
    const listEl = doc.getElementById("azPhotoNumList");
    const statusEl = doc.getElementById("azPhotoNumStatus");
    const copyAllBtn = doc.getElementById("azPhotoNumCopyAllBtn");
    const sendQualifBtn = doc.getElementById("azPhotoNumSendQualifBtn");
    const rawEdit = doc.getElementById("azPhotoNumRawTextEdit");
    const rawWrap = doc.getElementById("azPhotoNumRawWrap");
    const docBar = doc.getElementById("azScannerDocTypeBar");
    const docValEl = doc.getElementById("azScannerDocTypeVal");
    if (!listEl) return;

    const cards = (analysis && Array.isArray(analysis.cards)) ? analysis.cards : [];
    const numbers = (analysis && Array.isArray(analysis.numbers)) ? analysis.numbers : [];
    const docCls = (analysis && (analysis.docClassification || cards.docClassification)) || null;

    updateCertaintyUi(analysis ? analysis.certaintyPct : 0, analysis ? analysis.hints : [], "azPhotoNum");

    if (docBar && docValEl) {
      if (analysis && docCls && docCls.docLabel && (cards.length > 0 || docCls.docType !== "GENERICO")) {
        docBar.style.display = "flex";
        docValEl.textContent = docCls.docLabel.toUpperCase();
      } else {
        docBar.style.display = "none";
        docValEl.textContent = "--";
      }
    }

    if (rawEdit && analysis && typeof analysis.rawText === "string" && rawEdit !== doc.activeElement) {
      rawEdit.value = analysis.rawText;
    }
    if (rawWrap) rawWrap.style.display = analysis ? "block" : "none";

    if (cards.length === 0) {
      if (statusEl) {
        statusEl.textContent = numbers.length > 0
          ? "Nenhum documento ou identificador valido confirmado. Ajuste enquadramento ou texto lido."
          : "Nenhum codigo ou campo valido identificado. Ajuste iluminacao/foco ou confira abaixo.";
        statusEl.style.color = "#FCA5A5";
      }
      if (copyAllBtn) copyAllBtn.style.display = "none";
      if (sendQualifBtn) sendQualifBtn.style.display = "none";
      listEl.innerHTML = '<div style="padding:12px;border:1px dashed #332E24;border-radius:10px;text-align:center;font-size:11px;color:#9A968B;">Aguardando captura legivel (RG, CIN, CNH, Placa, Chassi VIN ou IMEI).</div>';
      updateScannerCompareUi();
      return;
    }

    if (statusEl) {
      const prefix = (docCls && docCls.docLabel && docCls.docType !== "GENERICO") ? (docCls.docLabel + " • ") : "";
      statusEl.textContent = prefix + cards.length + " campo(s) valido(s) para copiar.";
      statusEl.style.color = "#4ADE80";
    }
    if (copyAllBtn) copyAllBtn.style.display = cards.length > 1 ? "inline-flex" : "none";
    if (sendQualifBtn) sendQualifBtn.style.display = "inline-flex";

    listEl.innerHTML = "";
    cards.forEach(function (card) {
      const row = doc.createElement("div");
      row.className = "az-photo-num-item";
      row.style.cssText = "background:#0D0D0D;border:1px solid #C5A869;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;";

      const topRow = doc.createElement("div");
      topRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;";

      const left = doc.createElement("div");
      left.style.cssText = "min-width:0;flex:1;";

      const headMeta = doc.createElement("div");
      headMeta.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap;";

      const tagEl = doc.createElement("span");
      tagEl.style.cssText = "font-size:9.5px;font-weight:800;color:#C5A869;text-transform:uppercase;letter-spacing:0.4px;";
      tagEl.textContent = card.label || "CAMPO";
      headMeta.appendChild(tagEl);

      if (card.badge) {
        const bEl = doc.createElement("span");
        bEl.style.cssText = "font-size:9px;font-weight:800;padding:1px 6px;border-radius:5px;border:1px solid " +
          (card.valid === true ? "#4ADE80;color:#4ADE80;background:#0B1910;" : (card.valid === false ? "#EF4444;color:#FCA5A5;background:#1A1010;" : "#3A362C;color:#E0E0E0;background:#161616;"));
        bEl.textContent = card.badge;
        headMeta.appendChild(bEl);
      }

      const valEl = doc.createElement("div");
      valEl.style.cssText = "font-size:14.5px;font-weight:900;color:#FFFFFF;font-variant-numeric:tabular-nums;word-break:break-all;margin-top:3px;user-select:text;";
      if (card.type === "chassi" && card.meta && Array.isArray(card.meta.positions)) {
        // Destaca caracteres parciais/ambiguos no VIN (0/O, 1/I, 8/B, 5/S)
        card.meta.positions.forEach(function (pos) {
          const sp = doc.createElement("span");
          sp.textContent = pos.char;
          if (pos.uncertain) {
            sp.style.cssText = "color:#FBBF24;background:#29200A;border-bottom:2px solid #C5A869;padding:0 1px;margin:0 0.5px;";
            sp.title = "Caractere ambiguo: " + pos.alternatives.join("/");
          }
          valEl.appendChild(sp);
        });
      } else {
        valEl.textContent = card.value;
      }

      left.appendChild(headMeta);
      left.appendChild(valEl);

      const copyBtn = doc.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "az-photo-num-copy-btn";
      copyBtn.style.cssText = "min-height:44px;min-width:86px;padding:0 12px;border-radius:9px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:11px;font-weight:900;cursor:pointer;flex-shrink:0;";
      copyBtn.textContent = "COPIAR";
      copyBtn.setAttribute("data-copy-val", card.meta && card.meta.digits ? card.meta.digits : card.value);
      copyBtn.addEventListener("click", function () {
        copyNumberToClipboard(card.meta && card.meta.digits ? card.meta.digits : card.value, copyBtn);
      });

      topRow.appendChild(left);
      if (card.type === "imei") {
        const actionsWrap = doc.createElement("div");
        actionsWrap.style.cssText = "display:flex;gap:6px;flex-shrink:0;flex-wrap:wrap;justify-content:flex-end;";
        actionsWrap.appendChild(copyBtn);

        const portalBtn = doc.createElement("button");
        portalBtn.type = "button";
        portalBtn.className = "az-photo-imei-portal-btn";
        portalBtn.style.cssText = "min-height:44px;padding:0 10px;border-radius:9px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:800;cursor:pointer;flex-shrink:0;";
        portalBtn.textContent = "COPIAR + PORTAL";
        portalBtn.addEventListener("click", function () {
          const val = card.meta && card.meta.digits ? card.meta.digits : card.value;
          lookupImeiWithLuhnAndCopy(val, portalBtn);
        });
        actionsWrap.appendChild(portalBtn);
        topRow.appendChild(actionsWrap);
      } else {
        topRow.appendChild(copyBtn);
      }
      row.appendChild(topRow);

      // Subpainel de sugestoes de reconstrucao para VIN
      if (card.type === "chassi" && card.meta && Array.isArray(card.meta.suggestions) && card.meta.suggestions.length > 1) {
        const sugRow = doc.createElement("div");
        sugRow.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;border-top:1px solid #26231C;padding-top:6px;align-items:center;";
        const lbl = doc.createElement("span");
        lbl.style.cssText = "font-size:9px;color:#B0ACA1;";
        lbl.textContent = "Sugestoes VIN:";
        sugRow.appendChild(lbl);
        card.meta.suggestions.slice(1).forEach(function (sug) {
          const sBtn = doc.createElement("button");
          sBtn.type = "button";
          sBtn.style.cssText = "min-height:34px;padding:2px 8px;border-radius:6px;background:#161616;border:1px solid " + (sug.checkDigitValid ? "#4ADE80" : "#3A362C") + ";color:#F2F0EA;font-size:10px;font-weight:800;cursor:pointer;";
          sBtn.textContent = sug.vin + (sug.checkDigitValid ? " [ISO OK]" : "");
          sBtn.addEventListener("click", function () {
            copyNumberToClipboard(sug.vin, sBtn);
          });
          sugRow.appendChild(sBtn);
        });
        row.appendChild(sugRow);
      }

      // Fluxo C: Disparo contextual direto (copiar + abrir sistema / app nativo)
      const fluxTargets = getFluxoCActionsForCard(card);
      if (fluxTargets.length > 0) {
        const fluxBar = doc.createElement("div");
        fluxBar.className = "az-scanner-fluxo-c-bar";
        fluxBar.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;border-top:1px solid #26231C;padding-top:6px;align-items:center;";
        const fLbl = doc.createElement("span");
        fLbl.style.cssText = "font-size:9px;font-weight:800;color:#9A968B;text-transform:uppercase;margin-right:2px;";
        fLbl.textContent = "Copiar + Abrir:";
        fluxBar.appendChild(fLbl);

        fluxTargets.forEach(function (kind) {
          const fBtn = doc.createElement("button");
          fBtn.type = "button";
          fBtn.className = "az-fluxo-c-btn";
          fBtn.setAttribute("data-fluxo-target", kind);
          fBtn.style.cssText = "min-height:36px;padding:0 9px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;text-transform:uppercase;";
          fBtn.textContent = kind === "imei" ? "IMEI (Luhn)" : (FLUXO_C_TARGETS[kind] ? FLUXO_C_TARGETS[kind].label : kind.toUpperCase());
          fBtn.addEventListener("click", function () {
            const copyVal = card.meta && card.meta.digits ? card.meta.digits : card.value;
            dispatchFluxoCTarget(kind, copyVal, fBtn);
          });
          fluxBar.appendChild(fBtn);
        });
        row.appendChild(fluxBar);
      }

      listEl.appendChild(row);
    });
    updateScannerCompareUi();
  }

  function renderHistoryList(items) {
    if (!doc) return;
    const box = doc.getElementById("azPhotoNumHistoryList");
    if (!box) return;
    box.innerHTML = "";
    if (!items || items.length === 0) {
      box.innerHTML = '<div style="padding:14px;border:1px dashed #332E24;border-radius:10px;text-align:center;font-size:11px;color:#9A968B;">Nenhum registro salvo no histórico ainda.</div>';
      return;
    }

    items.forEach(function (rec) {
      const card = doc.createElement("div");
      card.style.cssText = "background:#0D0D0D;border:1px solid #C5A869;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;";

      const top = doc.createElement("div");
      top.style.cssText = "display:flex;gap:10px;align-items:flex-start;";

      if (rec.photoThumb) {
        const img = doc.createElement("img");
        img.src = rec.photoThumb;
        img.alt = "Miniatura captura";
        img.style.cssText = "width:64px;height:64px;object-fit:cover;border-radius:8px;border:1px solid #3A362C;flex-shrink:0;";
        top.appendChild(img);
      }

      const meta = doc.createElement("div");
      meta.style.cssText = "min-width:0;flex:1;display:flex;flex-direction:column;gap:3px;";
      meta.innerHTML = [
        '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">',
          '<strong style="font-size:11px;color:#C5A869;">' + (rec.docLabel ? (escapeHtml(rec.docLabel.toUpperCase()) + " • ") : "") + (rec.dateStr || "--") + " • " + (rec.timeStr || "--") + "</strong>",
          '<span style="font-size:10px;font-weight:800;color:' + ((rec.certaintyPct || 0) >= 90 ? "#4ADE80" : "#C5A869") + ';">CERTEZA ' + (rec.certaintyPct || 0) + '%</span>',
        '</div>',
        '<div style="font-size:10.5px;color:#F2F0EA;word-break:break-word;">' + escapeHtml(rec.qth || "--") + "</div>",
        '<div style="font-size:9.5px;color:#9A968B;">GPS: ' + escapeHtml(rec.coordsText || "--") + "</div>"
      ].join("");
      top.appendChild(meta);
      card.appendChild(top);

      if (rec.observations) {
        const obs = doc.createElement("div");
        obs.style.cssText = "background:#161616;border:1px solid #2A2820;border-radius:7px;padding:6px 8px;font-size:10.5px;color:#D6D3C9;";
        obs.textContent = "Obs: " + rec.observations;
        card.appendChild(obs);
      }

      const valsWrap = doc.createElement("div");
      valsWrap.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;";
      const itemsToCopy = (rec.cards && rec.cards.length ? rec.cards : (rec.numbers || []).map(function (n) { return { label: n.tag, value: n.digits }; }));
      itemsToCopy.forEach(function (c) {
        const b = doc.createElement("button");
        b.type = "button";
        b.style.cssText = "min-height:38px;padding:4px 9px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#F2F0EA;font-size:10px;font-weight:800;cursor:pointer;";
        b.textContent = (c.label || "COD") + ": " + c.value + " [COPIAR]";
        b.addEventListener("click", function () { copyNumberToClipboard(c.value, b); });
        valsWrap.appendChild(b);
      });
      if (itemsToCopy.length > 0) card.appendChild(valsWrap);

      const foot = doc.createElement("div");
      foot.style.cssText = "display:flex;justify-content:flex-end;";
      const delBtn = doc.createElement("button");
      delBtn.type = "button";
      delBtn.style.cssText = "min-height:38px;padding:0 10px;border-radius:7px;background:#1A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:10px;font-weight:800;cursor:pointer;";
      delBtn.textContent = "Excluir";
      delBtn.addEventListener("click", async function () {
        const nextList = await deleteHistoryRecord(rec.id);
        renderHistoryList(nextList);
      });
      foot.appendChild(delBtn);
      card.appendChild(foot);

      box.appendChild(card);
    });
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c;
    });
  }

  function updateHistoryCountBadge(count) {
    const btn = doc && doc.getElementById("azPhotoNumTabHist");
    if (btn) btn.textContent = "Histórico (" + Number(count || 0) + ")";
  }

  async function startLiveCamera() {
    if (!doc) return false;
    const wrap = doc.getElementById("azPhotoNumLiveWrap");
    const video = doc.getElementById("azPhotoNumLiveVideo");
    const statusEl = doc.getElementById("azPhotoNumStatus");
    if (!global.navigator || !global.navigator.mediaDevices || !global.navigator.mediaDevices.getUserMedia) {
      if (statusEl) {
        statusEl.textContent = "Câmera ao vivo indisponível neste navegador — use Tirar Foto ou Selecionar Foto.";
        statusEl.style.color = "#C5A869";
      }
      return false;
    }
    try {
      stopLiveCamera();
      liveStream = await global.navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
      if (video) {
        video.srcObject = liveStream;
        await video.play();
      }
      if (wrap) wrap.style.display = "block";
      const probeCv = doc.createElement("canvas");
      const probeCtx = probeCv.getContext("2d", { willReadFrequently: true });
      liveLoopTimer = setInterval(function () {
        if (!video || video.readyState < 2 || !probeCtx) return;
        const vw = Math.min(360, video.videoWidth || 360);
        const vh = Math.max(80, Math.round((video.videoHeight || 240) * (vw / Math.max(1, video.videoWidth || 360))));
        probeCv.width = vw;
        probeCv.height = vh;
        probeCtx.drawImage(video, 0, 0, vw, vh);
        const imgData = probeCtx.getImageData(0, 0, vw, vh);
        const gray = new Uint8Array(vw * vh);
        for (let i = 0, p = 0; i < imgData.data.length; i += 4, p++) {
          gray[p] = (77 * imgData.data[i] + 150 * imgData.data[i + 1] + 29 * imgData.data[i + 2]) >> 8;
        }
        const q = analyzeImageQuality(gray, vw, vh, null);
        updateCertaintyUi(q.certaintyPct, q.hints, "azPhotoNumLive");
      }, 450);
      return true;
    } catch (_) {
      stopLiveCamera();
      if (statusEl) {
        statusEl.textContent = "Permissão de câmera recusada ou indisponível — use Tirar/Selecionar Foto.";
        statusEl.style.color = "#C5A869";
      }
      return false;
    }
  }

  function stopLiveCamera() {
    if (liveLoopTimer) {
      clearInterval(liveLoopTimer);
      liveLoopTimer = null;
    }
    if (liveStream) {
      try {
        liveStream.getTracks().forEach(function (t) { t.stop(); });
      } catch (_) {}
      liveStream = null;
    }
    const wrap = doc && doc.getElementById("azPhotoNumLiveWrap");
    if (wrap) wrap.style.display = "none";
  }

  function snapshotPristineCanvas(cv) {
    if (!cv || !doc || typeof doc.createElement !== "function" || cv.width < 16 || cv.height < 16) return;
    if (!pristineDocCanvas) pristineDocCanvas = doc.createElement("canvas");
    pristineDocCanvas.width = cv.width;
    pristineDocCanvas.height = cv.height;
    const pCtx = pristineDocCanvas.getContext("2d", { willReadFrequently: true });
    if (pCtx) pCtx.drawImage(cv, 0, 0);
  }

  async function reprocessWithEnhancement(sharpPct, highContrast) {
    const cv = doc && doc.getElementById("azPhotoNumCanvas");
    if (!cv || !pristineDocCanvas) return [];
    scannerSharpPct = Math.max(0, Math.min(100, Number(sharpPct || 0)));
    scannerHighContrast = Boolean(highContrast);
    const valLbl = doc.getElementById("azScannerSharpVal");
    const rng = doc.getElementById("azScannerSharpRange");
    const hcBtn = doc.getElementById("azScannerContrastBtn");
    if (valLbl) valLbl.textContent = Math.round(scannerSharpPct) + "%";
    if (rng && Number(rng.value) !== Math.round(scannerSharpPct)) rng.value = String(Math.round(scannerSharpPct));
    if (hcBtn) {
      hcBtn.style.background = scannerHighContrast ? "#C5A869" : "#161616";
      hcBtn.style.color = scannerHighContrast ? "#010101" : "#C5A869";
    }
    applyImageEnhancementOnCanvas(pristineDocCanvas, cv, scannerSharpPct, scannerHighContrast);
    return runCanvasAnalysisPipeline(cv);
  }

  async function captureFromLiveCamera() {
    if (!doc) return [];
    const video = doc.getElementById("azPhotoNumLiveVideo");
    const cv = doc.getElementById("azPhotoNumCanvas");
    const cvWrap = doc.getElementById("azPhotoNumPreviewWrap");
    if (!video || video.readyState < 2 || !cv) return [];
    const nw = video.videoWidth || 960;
    const nh = video.videoHeight || 720;
    const sc = Math.min(1, 1440 / Math.max(nw, nh));
    cv.width = Math.max(64, Math.round(nw * sc));
    cv.height = Math.max(64, Math.round(nh * sc));
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, cv.width, cv.height);
    autoCropDocumentRoiCanvas(cv);
    snapshotPristineCanvas(cv);
    applyImageEnhancementOnCanvas(pristineDocCanvas, cv, scannerSharpPct, scannerHighContrast);
    if (cvWrap) cvWrap.style.display = "block";
    stopLiveCamera();
    return runCanvasAnalysisPipeline(cv);
  }

  async function runCanvasAnalysisPipeline(cv) {
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    const full = await extractFullFromCanvas(cv);
    if (full.numbers.length > 0 && ctx) {
      ctx.strokeStyle = "#C5A869";
      ctx.lineWidth = Math.max(2, Math.round(Math.min(cv.width, cv.height) * 0.005));
      full.numbers.forEach(function (r) {
        if (r.rect) {
          ctx.strokeRect(Math.max(0, r.rect.x - 3), Math.max(0, r.rect.y - 3), r.rect.w + 6, r.rect.h + 6);
        }
      });
    }
    full.geo = captureGeoContextSnapshot();
    lastExtractedState = full;
    renderStructuredCards(full);
    return full.numbers;
  }

  async function processFile(file) {
    if (!file || !doc) return [];
    const modal = ensureModalDom();
    const statusEl = doc.getElementById("azPhotoNumStatus");
    const cv = doc.getElementById("azPhotoNumCanvas");
    const cvWrap = doc.getElementById("azPhotoNumPreviewWrap");
    stopLiveCamera();
    switchTab("scan");
    if (statusEl) {
      statusEl.textContent = "Digitalizando documento (recorte automático, nitidez e leitura)...";
      statusEl.style.color = "#C5A869";
    }
    if (modal.style.display === "none") openModal();
    await new Promise(function (res) { setTimeout(res, 16); });

    if (activeObjectUrl) {
      try { URL.revokeObjectURL(activeObjectUrl); } catch (_) {}
      activeObjectUrl = null;
    }

    const img = new Image();
    const url = URL.createObjectURL(file);
    activeObjectUrl = url;

    return new Promise(function (resolve) {
      img.onload = async function () {
        try {
          const nw = img.naturalWidth || img.width || 400;
          const nh = img.naturalHeight || img.height || 300;
          let scale = 1;
          const maxDim = Math.max(nw, nh);
          if (maxDim > 1480) scale = 1480 / maxDim;
          else if (maxDim < 280) scale = Math.min(2.5, 420 / Math.max(1, maxDim));

          const dw = Math.max(32, Math.round(nw * scale));
          const dh = Math.max(32, Math.round(nh * scale));
          cv.width = dw;
          cv.height = dh;
          const ctx = cv.getContext("2d", { willReadFrequently: true });
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(img, 0, 0, dw, dh);
          autoCropDocumentRoiCanvas(cv);
          snapshotPristineCanvas(cv);
          applyImageEnhancementOnCanvas(pristineDocCanvas, cv, scannerSharpPct, scannerHighContrast);
          if (cvWrap) cvWrap.style.display = "block";

          const resNums = await runCanvasAnalysisPipeline(cv);
          resolve(resNums);
        } catch (_) {
          if (statusEl) {
            statusEl.textContent = "Falha ao processar imagem.";
            statusEl.style.color = "#FCA5A5";
          }
          resolve([]);
        }
      };
      img.onerror = function () {
        if (statusEl) {
          statusEl.textContent = "Formato de imagem invalido.";
          statusEl.style.color = "#FCA5A5";
        }
        resolve([]);
      };
      img.src = url;
    });
  }

  function switchTab(tabName) {
    if (!doc) return;
    const scanPane = doc.getElementById("azPhotoNumScanPane");
    const histPane = doc.getElementById("azPhotoNumHistPane");
    const facePane = doc.getElementById("azPhotoNumFacePane");
    const btnScan = doc.getElementById("azPhotoNumTabScan");
    const btnHist = doc.getElementById("azPhotoNumTabHist");
    const btnFace = doc.getElementById("azPhotoNumTabFace");
    const mode = tabName === "hist" ? "hist" : (tabName === "face" ? "face" : "scan");
    if (scanPane) scanPane.style.display = mode === "scan" ? "flex" : "none";
    if (histPane) histPane.style.display = mode === "hist" ? "flex" : "none";
    if (facePane) facePane.style.display = mode === "face" ? "flex" : "none";
    [
      { btn: btnScan, active: mode === "scan" },
      { btn: btnHist, active: mode === "hist" },
      { btn: btnFace, active: mode === "face" }
    ].forEach(function (item) {
      if (!item.btn) return;
      item.btn.style.background = item.active ? "#C5A869" : "#0D0D0D";
      item.btn.style.color = item.active ? "#010101" : "#F2F0EA";
    });
    if (mode === "hist") {
      loadOcrHistory().then(renderHistoryList);
    } else if (mode === "face") {
      renderFaceSlotCanvas("ref");
      renderFaceSlotCanvas("probe");
    }
  }

  function ensureModalDom() {
    let modal = doc.getElementById("azPhotoNumbersModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azPhotoNumbersModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "azPhotoNumModalTitle");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:max(10px,var(--az-safe-top,0px)) max(10px,var(--az-safe-right,0px)) max(10px,var(--az-safe-bottom,0px)) max(10px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:580px;max-height:92dvh;background:#161616;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 46px rgba(0,0,0,0.95);color:#F2F0EA;">',
          '<div style="background:#0D0D0D;border-bottom:1px solid #C5A869;padding:8px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;">',
            '<div style="min-width:0;">',
              '<div style="font-size:10px;font-weight:800;color:#C5A869;text-transform:uppercase;">Digitalização Offline • Documentos & Códigos</div>',
              '<h3 id="azPhotoNumModalTitle" style="margin:2px 0 0;font-size:15px;font-weight:900;color:#FFFFFF;">Scanner</h3>',
            '</div>',
            '<div style="display:flex;gap:6px;align-items:center;">',
              '<button type="button" id="azScannerDocGuideBtn" style="min-height:44px;padding:0 9px;border-radius:9px;background:#161616;border:1px solid #3A362C;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;">Guia Doc.</button>',
              '<button type="button" id="azPhotoNumCloseBtn" aria-label="Fechar" style="min-width:44px;min-height:44px;border-radius:9px;background:#161616;border:1px solid #3A362C;color:#E5E7EB;font-weight:900;cursor:pointer;">✕</button>',
            '</div>',
          '</div>',
          '<div id="azScannerDocGuideBox" style="display:none;background:#0D0D0D;border-bottom:1px solid #2A2820;padding:8px 12px;font-size:10.5px;color:#D6D3C9;line-height:1.45;">',
            '<strong style="color:#C5A869;">Guia Rapido de Identificacao:</strong><br>',
            '• <strong>RG (verde papel)</strong>: Titular em destaque no topo, filiacao abaixo e datas separadas (Nascimento x Expedicao). Se plastificado der reflexo, retire do plastico.<br>',
            '• <strong>CIN / CNH / CNH Digital</strong>: CPF, Registro CNH (11 digitos), Categoria e Validade. Na tela do celular evite reflexo direto no vidro.<br>',
            '• <strong>Placas</strong>: Cinza antiga (LLL-NNNN com tarja superior) e Mercosul (LLLNLNN com faixa azul no topo).<br>',
            '• <strong>IMEI &amp; Chassi</strong>: IMEI 15 digitos (Luhn); Chassi VIN 17 caracteres sem I/O/Q.',
          '</div>',
          '<div style="background:#0D0D0D;border-bottom:1px solid #2A2820;padding:6px 12px;display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;flex-shrink:0;">',
            '<button type="button" id="azPhotoNumTabScan" style="min-height:44px;border-radius:9px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:11px;font-weight:900;cursor:pointer;">Leitura Atual</button>',
            '<button type="button" id="azPhotoNumTabHist" style="min-height:44px;border-radius:9px;background:#0D0D0D;border:1px solid #3A362C;color:#F2F0EA;font-size:11px;font-weight:800;cursor:pointer;">Histórico (0)</button>',
            '<button type="button" id="azPhotoNumTabFace" style="min-height:44px;border-radius:9px;background:#0D0D0D;border:1px solid #3A362C;color:#C5A869;font-size:11px;font-weight:900;cursor:pointer;">Facial 1:1</button>',
          '</div>',
          '<div id="azPhotoNumScanPane" style="padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;flex:1;">',
            '<input type="file" id="azPhotoNumCameraInput" accept="image/*" capture="environment" style="display:none;">',
            '<input type="file" id="azPhotoNumGalleryInput" accept="image/*" style="display:none;">',
            '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">',
              '<button type="button" id="azPhotoNumLiveCamBtn" style="min-height:44px;padding:0 6px;border-radius:10px;background:#0D0D0D;border:1.5px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:900;cursor:pointer;">Câmera ao Vivo</button>',
              '<button type="button" id="azPhotoNumCameraBtn" style="min-height:44px;padding:0 6px;border-radius:10px;background:#0D0D0D;border:1.5px solid #3A362C;color:#F2F0EA;font-size:10.5px;font-weight:900;cursor:pointer;">Tirar Foto</button>',
              '<button type="button" id="azPhotoNumGalleryBtn" style="min-height:44px;padding:0 6px;border-radius:10px;background:#0D0D0D;border:1.5px solid #3A362C;color:#F2F0EA;font-size:10.5px;font-weight:900;cursor:pointer;">Selecionar Foto</button>',
            '</div>',
            '<div id="azPhotoNumLiveWrap" style="display:none;background:#010101;border:1.5px solid #C5A869;border-radius:10px;padding:8px;flex-direction:column;gap:8px;">',
              '<video id="azPhotoNumLiveVideo" playsinline autoplay muted style="width:100%;max-height:200px;object-fit:cover;border-radius:8px;background:#000;"></video>',
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:6px;">',
                '<span id="azPhotoNumLiveCertBadge" style="font-size:11px;font-weight:900;padding:4px 8px;border-radius:6px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;">CERTEZA --%</span>',
                '<div style="display:flex;gap:6px;">',
                  '<button type="button" id="azPhotoNumLiveStopBtn" style="min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #3A362C;color:#D1D5DB;font-size:10.5px;font-weight:800;cursor:pointer;">Parar</button>',
                  '<button type="button" id="azPhotoNumLiveCaptureBtn" style="min-height:44px;padding:0 12px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:11px;font-weight:900;cursor:pointer;">Capturar</button>',
                '</div>',
              '</div>',
              '<div id="azPhotoNumLiveHintsBox" style="display:none;flex-wrap:wrap;gap:5px;margin-top:6px;"></div>',
            '</div>',
            '<div id="azPhotoNumPreviewWrap" style="display:none;background:#010101;border:1px solid #2A2820;border-radius:10px;padding:6px;text-align:center;">',
              '<canvas id="azPhotoNumCanvas" style="max-width:100%;max-height:200px;object-fit:contain;border-radius:6px;margin:0 auto;"></canvas>',
              '<div id="azScannerEnhanceBar" style="margin-top:8px;background:#0D0D0D;border:1px solid #2A2820;border-radius:8px;padding:6px 8px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">',
                '<label for="azScannerSharpRange" style="font-size:10px;font-weight:800;color:#C5A869;">NITIDEZ <span id="azScannerSharpVal">55%</span></label>',
                '<input type="range" id="azScannerSharpRange" min="0" max="100" step="5" value="55" style="flex:1;min-width:90px;accent-color:#C5A869;cursor:pointer;">',
                '<button type="button" id="azScannerSharpPlusBtn" style="min-height:44px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10px;font-weight:900;cursor:pointer;">Nitidez +</button>',
                '<button type="button" id="azScannerContrastBtn" style="min-height:44px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;">Contraste</button>',
              '</div>',
            '</div>',
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">',
              '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
                '<span id="azPhotoNumCertBadge" style="font-size:11px;font-weight:900;padding:4px 9px;border-radius:7px;background:#0D0D0D;border:1px solid #3A362C;color:#C5A869;">CERTEZA --%</span>',
                '<span id="azPhotoNumStatus" style="font-size:10.5px;color:#B0ACA1;font-weight:700;">Tire ou selecione uma foto (CNH, RG, Placa, Chassi VIN, IMEI).</span>',
              '</div>',
              '<div style="display:flex;gap:6px;flex-wrap:wrap;">',
                '<button type="button" id="azPhotoNumCopyAllBtn" style="display:none;min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:800;cursor:pointer;align-items:center;">Copiar Todos</button>',
                '<button type="button" id="azPhotoNumSendQualifBtn" style="display:none;min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-size:10.5px;font-weight:900;cursor:pointer;align-items:center;">Qualificar</button>',
                '<button type="button" id="azPhotoNumClearBtn" style="min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #3A362C;color:#D1D5DB;font-size:10.5px;font-weight:800;cursor:pointer;">Limpar</button>',
              '</div>',
            '</div>',
            '<div id="azPhotoNumHintsBox" style="display:none;flex-wrap:wrap;gap:6px;"></div>',
            '<div id="azScannerDocTypeBar" style="display:none;background:#0D0D0D;border:1px solid #C5A869;border-radius:9px;padding:7px 10px;align-items:center;justify-content:space-between;gap:8px;">',
              '<span style="font-size:10px;font-weight:800;color:#B0ACA1;text-transform:uppercase;">Identificado</span>',
              '<strong id="azScannerDocTypeVal" style="font-size:12px;font-weight:900;color:#C5A869;letter-spacing:0.4px;">--</strong>',
            '</div>',
            '<div id="azPhotoNumList" style="display:flex;flex-direction:column;gap:8px;">',
              '<div style="padding:12px;border:1px dashed #332E24;border-radius:10px;text-align:center;font-size:11px;color:#9A968B;">Aguardando captura legivel (RG, CIN, CNH, Placa, Chassi VIN ou IMEI).</div>',
            '</div>',
            '<div id="azScannerCompareBox" style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">',
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">',
                '<label for="azScannerCompareInput" style="font-size:10px;font-weight:900;color:#C5A869;letter-spacing:0.04em;text-transform:uppercase;">CONFRONTAR COM SISTEMA (REDS / HÉLIOS / SENATRAN)</label>',
                '<span id="azScannerCompareCaptured" style="font-size:9.5px;color:#B0ACA1;font-family:monospace;">LIDO: --</span>',
              '</div>',
              '<div style="display:flex;gap:6px;align-items:center;">',
                '<input type="text" id="azScannerCompareInput" autocomplete="off" spellcheck="false" placeholder="Digite ou cole placa, chassi VIN, IMEI ou RG do sistema..." style="flex:1;min-width:0;min-height:40px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-family:monospace;font-size:12px;text-transform:uppercase;">',
                '<button type="button" id="azScannerCompareClearBtn" style="min-height:40px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#B0ACA1;font-size:10px;font-weight:800;cursor:pointer;">Limpar</button>',
              '</div>',
              '<div id="azScannerCompareResult" style="display:none;flex-direction:column;gap:6px;"></div>',
            '</div>',
            '<div id="azPhotoNumRawWrap" style="display:none;background:#0D0D0D;border:1px solid #2A2820;border-radius:10px;padding:6px 8px;">',
              '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">',
                '<button type="button" id="azPhotoNumRawToggleBtn" style="min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#B0ACA1;font-size:10px;font-weight:800;cursor:pointer;">Ver texto lido (opcional)</button>',
                '<button type="button" id="azPhotoNumReparseBtn" style="min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;">Reanalisar</button>',
              '</div>',
              '<div id="azPhotoNumRawBody" style="display:none;margin-top:6px;">',
                '<textarea id="azPhotoNumRawTextEdit" rows="2" style="width:100%;background:#161616;opacity:1;color:#F2F0EA;border:1px solid #3A362C;border-radius:8px;padding:6px 8px;font-size:11px;font-family:\'JetBrains Mono\',monospace;"></textarea>',
              '</div>',
            '</div>',
            '<div style="background:#0D0D0D;border:1px solid #2A2820;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">',
              '<label for="azPhotoNumObsInput" style="font-size:10px;font-weight:800;color:#C5A869;text-transform:uppercase;">Observacoes</label>',
              '<textarea id="azPhotoNumObsInput" rows="2" placeholder="Anotacoes da abordagem / conferência (chassi, placa, proprietario...)" style="width:100%;background:#161616;opacity:1;color:#FFFFFF;border:1px solid #C5A869;border-radius:8px;padding:7px 9px;font-size:11.5px;font-family:\'JetBrains Mono\',monospace;"></textarea>',
              '<button type="button" id="azPhotoNumSaveBtn" style="min-height:44px;width:100%;border-radius:10px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Salvar</button>',
            '</div>',
          '</div>',
          '<div id="azPhotoNumHistPane" style="display:none;padding:12px;overflow-y:auto;flex-direction:column;gap:8px;flex:1;">',
            '<div id="azPhotoNumHistoryList" style="display:flex;flex-direction:column;gap:8px;"></div>',
          '</div>',
          '<div id="azPhotoNumFacePane" style="display:none;padding:12px;overflow-y:auto;flex-direction:column;gap:10px;flex:1;">',
            '<div id="azFaceHumanBanner" style="background:#1A1308;border:1px solid #C5A869;border-radius:10px;padding:8px 10px;font-size:10.5px;color:#F2F0EA;line-height:1.4;">',
              '<strong style="color:#C5A869;">CONFERENCIA HUMANA OBRIGATORIA:</strong> Comparacao facial 1:1 sob demanda (foto referencia x abordado). Use o dedo para arrastar o recorte do rosto ou clique em Auto Enquadrar.',
            '</div>',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
              '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">',
                '<span style="font-size:10px;font-weight:900;color:#C5A869;text-transform:uppercase;">Referencia (Procurado)</span>',
                '<input type="file" id="azFaceRefCamInput" accept="image/*" capture="environment" style="display:none;">',
                '<input type="file" id="azFaceRefGalInput" accept="image/*" style="display:none;">',
                '<canvas id="azFaceRefCanvas" width="240" height="180" style="width:100%;height:150px;object-fit:contain;background:#010101;border:1px solid #2A2820;border-radius:8px;touch-action:none;cursor:crosshair;"></canvas>',
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">',
                  '<button type="button" id="azFaceRefCamBtn" style="min-height:38px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;">Camera</button>',
                  '<button type="button" id="azFaceRefGalBtn" style="min-height:38px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:10px;font-weight:800;cursor:pointer;">Galeria</button>',
                '</div>',
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">',
                  '<button type="button" id="azFaceRefAutoCropBtn" style="min-height:34px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#C5A869;font-size:9.5px;font-weight:800;cursor:pointer;">Auto Enquadrar</button>',
                  '<button type="button" id="azFaceRefResetCropBtn" style="min-height:34px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#B0ACA1;font-size:9.5px;font-weight:700;cursor:pointer;">Resetar Crop</button>',
                '</div>',
              '</div>',
              '<div style="background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:8px;display:flex;flex-direction:column;gap:6px;">',
                '<span style="font-size:10px;font-weight:900;color:#C5A869;text-transform:uppercase;">Abordado (Na Hora)</span>',
                '<input type="file" id="azFaceProbeCamInput" accept="image/*" capture="user" style="display:none;">',
                '<input type="file" id="azFaceProbeGalInput" accept="image/*" style="display:none;">',
                '<canvas id="azFaceProbeCanvas" width="240" height="180" style="width:100%;height:150px;object-fit:contain;background:#010101;border:1px solid #2A2820;border-radius:8px;touch-action:none;cursor:crosshair;"></canvas>',
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">',
                  '<button type="button" id="azFaceProbeCamBtn" style="min-height:38px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;">Camera</button>',
                  '<button type="button" id="azFaceProbeGalBtn" style="min-height:38px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#F2F0EA;font-size:10px;font-weight:800;cursor:pointer;">Galeria</button>',
                '</div>',
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">',
                  '<button type="button" id="azFaceProbeAutoCropBtn" style="min-height:34px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#C5A869;font-size:9.5px;font-weight:800;cursor:pointer;">Auto Enquadrar</button>',
                  '<button type="button" id="azFaceProbeResetCropBtn" style="min-height:34px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#B0ACA1;font-size:9.5px;font-weight:700;cursor:pointer;">Resetar Crop</button>',
                '</div>',
              '</div>',
            '</div>',
            '<div style="display:flex;gap:6px;flex-wrap:wrap;">',
              '<button type="button" id="azFaceCompareBtn" style="flex:1;min-height:44px;padding:0 12px;border-radius:9px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:11.5px;font-weight:900;cursor:pointer;">Comparar Rostos 1:1</button>',
              '<button type="button" id="azFaceSendQualifBtn" style="min-height:44px;padding:0 10px;border-radius:9px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-size:10.5px;font-weight:800;cursor:pointer;">Qualificar</button>',
              '<button type="button" id="azFaceClearBtn" style="min-height:44px;padding:0 10px;border-radius:9px;background:#0D0D0D;border:1px solid #3A362C;color:#D1D5DB;font-size:10.5px;font-weight:800;cursor:pointer;">Limpar</button>',
            '</div>',
            '<div id="azFaceResultBox" style="display:none;background:#0D0D0D;border:1.5px solid #C5A869;border-radius:10px;padding:10px;flex-direction:column;gap:8px;">',
              '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">',
                '<strong style="font-size:11px;color:#F2F0EA;text-transform:uppercase;">Resultado 1:1</strong>',
                '<span id="azFaceScoreBadge" style="font-size:12px;font-weight:900;padding:4px 9px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;">--% SIMILARIDADE</span>',
              '</div>',
              '<div style="width:100%;height:8px;background:#161616;border-radius:999px;overflow:hidden;border:1px solid #2A2820;">',
                '<div id="azFaceScoreBar" style="width:0%;height:100%;background:#C5A869;transition:width 0.25s ease;"></div>',
              '</div>',
              '<div id="azFaceResultSummary" style="font-size:11px;color:#F2F0EA;font-weight:700;">Aguardando comparacao.</div>',
              '<div id="azFaceHumanAlert" style="display:none;background:#1A1010;border:1px solid #EF4444;border-radius:8px;padding:7px 9px;font-size:10.5px;font-weight:800;color:#FCA5A5;">Conferencia humana obrigatoria.</div>',
            '</div>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);

      doc.getElementById("azPhotoNumCloseBtn").addEventListener("click", closeModal);
      doc.getElementById("azScannerDocGuideBtn").addEventListener("click", function () {
        const gBox = doc.getElementById("azScannerDocGuideBox");
        if (gBox) gBox.style.display = gBox.style.display === "block" ? "none" : "block";
      });
      doc.getElementById("azScannerSharpRange").addEventListener("change", function () {
        reprocessWithEnhancement(Number(this.value), scannerHighContrast);
      });
      doc.getElementById("azScannerSharpPlusBtn").addEventListener("click", function () {
        reprocessWithEnhancement(Math.min(100, (scannerSharpPct || 55) + 25), scannerHighContrast);
      });
      doc.getElementById("azScannerContrastBtn").addEventListener("click", function () {
        reprocessWithEnhancement(scannerSharpPct, !scannerHighContrast);
      });
      modal.addEventListener("click", function (ev) { if (ev.target === modal) closeModal(); });
      doc.getElementById("azPhotoNumTabScan").addEventListener("click", function () { switchTab("scan"); });
      doc.getElementById("azPhotoNumTabHist").addEventListener("click", function () { switchTab("hist"); });
      doc.getElementById("azPhotoNumTabFace").addEventListener("click", function () { switchTab("face"); });

      // Eventos Comparacao Facial 1:1
      bindFaceCanvasPointerCrop(doc.getElementById("azFaceRefCanvas"), "ref");
      bindFaceCanvasPointerCrop(doc.getElementById("azFaceProbeCanvas"), "probe");
      [
        { slot: "ref", camBtn: "azFaceRefCamBtn", galBtn: "azFaceRefGalBtn", camInp: "azFaceRefCamInput", galInp: "azFaceRefGalInput", autoBtn: "azFaceRefAutoCropBtn", resetBtn: "azFaceRefResetCropBtn" },
        { slot: "probe", camBtn: "azFaceProbeCamBtn", galBtn: "azFaceProbeGalBtn", camInp: "azFaceProbeCamInput", galInp: "azFaceProbeGalInput", autoBtn: "azFaceProbeAutoCropBtn", resetBtn: "azFaceProbeResetCropBtn" }
      ].forEach(function (cfg) {
        const cIn = doc.getElementById(cfg.camInp);
        const gIn = doc.getElementById(cfg.galInp);
        doc.getElementById(cfg.camBtn).addEventListener("click", function () { cIn.click(); });
        doc.getElementById(cfg.galBtn).addEventListener("click", function () { gIn.click(); });
        cIn.addEventListener("change", function () { if (this.files && this.files[0]) loadFaceImageFromFile(cfg.slot, this.files[0]); this.value = ""; });
        gIn.addEventListener("change", function () { if (this.files && this.files[0]) loadFaceImageFromFile(cfg.slot, this.files[0]); this.value = ""; });
        doc.getElementById(cfg.autoBtn).addEventListener("click", function () { autoDetectFaceCrop(cfg.slot); });
        doc.getElementById(cfg.resetBtn).addEventListener("click", function () {
          faceSlots[cfg.slot].crop = createDefaultFaceCrop();
          renderFaceSlotCanvas(cfg.slot);
        });
      });
      doc.getElementById("azFaceCompareBtn").addEventListener("click", function () { compareFacesNow({ speak: true }); });
      doc.getElementById("azFaceSendQualifBtn").addEventListener("click", function () {
        if (global.AzQualificacao && typeof global.AzQualificacao.openWithScannerData === "function") {
          const ext = getLastExtraction() || { cards: [], geo: captureGeoContextSnapshot() };
          try {
            const refCv = faceSlots.ref.sourceCanvas;
            const probeCv = faceSlots.probe.sourceCanvas;
            if (probeCv) ext.faceProbeThumb = probeCv.toDataURL("image/jpeg", 0.55);
            if (refCv) ext.faceRefThumb = refCv.toDataURL("image/jpeg", 0.55);
          } catch (_) {}
          closeModal();
          global.AzQualificacao.openWithScannerData(ext);
        } else if (typeof global.showToast === "function") {
          global.showToast("Modulo Qualificacao indisponivel.");
        }
      });
      doc.getElementById("azFaceClearBtn").addEventListener("click", function () {
        faceSlots.ref.sourceCanvas = null;
        faceSlots.ref.crop = createDefaultFaceCrop();
        faceSlots.probe.sourceCanvas = null;
        faceSlots.probe.crop = createDefaultFaceCrop();
        renderFaceSlotCanvas("ref");
        renderFaceSlotCanvas("probe");
        const boxEl = doc.getElementById("azFaceResultBox");
        if (boxEl) boxEl.style.display = "none";
      });

      const camInp = doc.getElementById("azPhotoNumCameraInput");
      const galInp = doc.getElementById("azPhotoNumGalleryInput");
      doc.getElementById("azPhotoNumLiveCamBtn").addEventListener("click", startLiveCamera);
      doc.getElementById("azPhotoNumLiveStopBtn").addEventListener("click", stopLiveCamera);
      doc.getElementById("azPhotoNumLiveCaptureBtn").addEventListener("click", captureFromLiveCamera);
      doc.getElementById("azPhotoNumCameraBtn").addEventListener("click", function () { camInp.click(); });
      doc.getElementById("azPhotoNumGalleryBtn").addEventListener("click", function () { galInp.click(); });
      camInp.addEventListener("change", function () { if (this.files && this.files[0]) processFile(this.files[0]); this.value = ""; });
      galInp.addEventListener("change", function () { if (this.files && this.files[0]) processFile(this.files[0]); this.value = ""; });

      doc.getElementById("azPhotoNumRawToggleBtn").addEventListener("click", function () {
        const rb = doc.getElementById("azPhotoNumRawBody");
        if (!rb) return;
        const show = rb.style.display === "none";
        rb.style.display = show ? "block" : "none";
        this.textContent = show ? "Ocultar texto lido" : "Ver texto lido (opcional)";
      });

      doc.getElementById("azPhotoNumReparseBtn").addEventListener("click", function () {
        const txt = doc.getElementById("azPhotoNumRawTextEdit").value || "";
        const base = lastExtractedState || { certaintyPct: 92, hints: [], numbers: [], rawText: txt };
        base.rawText = txt;
        base.cards = parseOperationalDocument(txt, base.numbers, [], base.visualSig || null);
        base.docClassification = base.cards.docClassification || classifyDocumentStructure(txt, base.visualSig || null);
        lastExtractedState = base;
        renderStructuredCards(base);
      });

      const cmpInp = doc.getElementById("azScannerCompareInput");
      if (cmpInp) {
        cmpInp.addEventListener("input", updateScannerCompareUi);
      }
      const cmpClr = doc.getElementById("azScannerCompareClearBtn");
      if (cmpClr) {
        cmpClr.addEventListener("click", function () {
          if (cmpInp) cmpInp.value = "";
          updateScannerCompareUi();
        });
      }

      doc.getElementById("azPhotoNumCopyAllBtn").addEventListener("click", function () {
        const list = lastExtractedState && lastExtractedState.cards ? lastExtractedState.cards : [];
        if (!list.length) return;
        const txt = list.map(function (c) { return (c.label || "") + ": " + c.value; }).join("\n");
        copyNumberToClipboard(txt, this);
      });

      doc.getElementById("azPhotoNumSendQualifBtn").addEventListener("click", function () {
        const ext = getLastExtraction();
        if (!ext) {
          if (typeof global.showToast === "function") global.showToast("Nenhuma leitura atual para enviar.");
          return;
        }
        if (global.AzQualificacao && typeof global.AzQualificacao.openWithScannerData === "function") {
          closeModal();
          global.AzQualificacao.openWithScannerData(ext);
        } else if (typeof global.showToast === "function") {
          global.showToast("Modulo Qualificacao indisponivel.");
        }
      });

      doc.getElementById("azPhotoNumSaveBtn").addEventListener("click", async function () {
        const rawTxt = doc.getElementById("azPhotoNumRawTextEdit").value || "";
        const obsTxt = doc.getElementById("azPhotoNumObsInput").value || "";
        if (!lastExtractedState && !rawTxt.trim() && !obsTxt.trim()) {
          if (typeof global.showToast === "function") global.showToast("Capture uma foto ou preencha uma observacao antes de salvar.");
          return;
        }
        const payload = lastExtractedState || {
          certaintyPct: 100,
          hints: [],
          cards: parseOperationalDocument(rawTxt, [], []),
          numbers: [],
          rawText: rawTxt
        };
        const saved = await saveCurrentRecord(payload);
        if (saved && typeof global.showToast === "function") {
          global.showToast("Registro salvo com QTH e horario.");
        }
      });

      doc.getElementById("azPhotoNumClearBtn").addEventListener("click", clearResults);
      loadOcrHistory().then(function (arr) { updateHistoryCountBadge(arr.length); });
    }
    return modal;
  }

  function clearResults() {
    lastExtractedState = null;
    pristineDocCanvas = null;
    scannerSharpPct = 55;
    scannerHighContrast = false;
    stopLiveCamera();
    if (!doc) return;
    const cvWrap = doc.getElementById("azPhotoNumPreviewWrap");
    const cv = doc.getElementById("azPhotoNumCanvas");
    const obs = doc.getElementById("azPhotoNumObsInput");
    const rawEdit = doc.getElementById("azPhotoNumRawTextEdit");
    const rawWrap = doc.getElementById("azPhotoNumRawWrap");
    const rawBody = doc.getElementById("azPhotoNumRawBody");
    const rawToggleBtn = doc.getElementById("azPhotoNumRawToggleBtn");
    const docBar = doc.getElementById("azScannerDocTypeBar");
    if (cvWrap) cvWrap.style.display = "none";
    if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height);
    if (obs) obs.value = "";
    if (rawEdit) rawEdit.value = "";
    if (rawWrap) rawWrap.style.display = "none";
    if (rawBody) rawBody.style.display = "none";
    if (rawToggleBtn) rawToggleBtn.textContent = "Ver texto lido (opcional)";
    if (docBar) docBar.style.display = "none";
    const sVal = doc.getElementById("azScannerSharpVal");
    const sRng = doc.getElementById("azScannerSharpRange");
    const hcBtn = doc.getElementById("azScannerContrastBtn");
    if (sVal) sVal.textContent = "55%";
    if (sRng) sRng.value = "55";
    if (hcBtn) { hcBtn.style.background = "#161616"; hcBtn.style.color = "#C5A869"; }
    if (activeObjectUrl) {
      try { URL.revokeObjectURL(activeObjectUrl); } catch (_) {}
      activeObjectUrl = null;
    }
    updateCertaintyUi(0, [], "azPhotoNum");
    const certBadge = doc.getElementById("azPhotoNumCertBadge");
    if (certBadge) {
      certBadge.textContent = "CERTEZA --%";
      certBadge.style.color = "#C5A869";
      certBadge.style.borderColor = "#3A362C";
    }
    renderStructuredCards(null);
    const statusEl = doc.getElementById("azPhotoNumStatus");
    if (statusEl) {
      statusEl.textContent = "Tire ou selecione uma foto (CNH, RG, Placa, Chassi VIN, IMEI).";
      statusEl.style.color = "#B0ACA1";
    }
  }

  function openModal() {
    if (!doc) return null;
    const modal = ensureModalDom();
    modal.style.display = "flex";
    modal.classList.add("is-open");
    loadOcrHistory().then(function (arr) { updateHistoryCountBadge(arr.length); });
    return modal;
  }

  function closeModal() {
    stopLiveCamera();
    if (!doc) return false;
    const modal = doc.getElementById("azPhotoNumbersModal");
    if (!modal || modal.style.display === "none") return false;
    modal.style.display = "none";
    modal.classList.remove("is-open");
    return true;
  }

  const api = {
    openModal: openModal,
    closeModal: closeModal,
    switchTab: switchTab,
    startLiveCamera: startLiveCamera,
    stopLiveCamera: stopLiveCamera,
    captureFromLiveCamera: captureFromLiveCamera,
    processFile: processFile,
    clearResults: clearResults,
    reprocessWithEnhancement: reprocessWithEnhancement,
    autoCropDocumentRoiCanvas: autoCropDocumentRoiCanvas,
    applyImageEnhancementOnCanvas: applyImageEnhancementOnCanvas,
    extractNumbersFromImageData: extractNumbersFromImageData,
    extractNumbersFromCanvas: extractNumbersFromCanvas,
    extractFullFromCanvas: extractFullFromCanvas,
    analyzeImageFull: analyzeImageFull,
    analyzeImageQuality: analyzeImageQuality,
    analyzeVisualTargetSignatures: analyzeVisualTargetSignatures,
    classifyDocumentStructure: classifyDocumentStructure,
    parseOperationalDocument: parseOperationalDocument,
    reconstructVinCandidates: reconstructVinCandidates,
    normalizePlateCandidate: normalizePlateCandidate,
    isValidLuhnImei: isValidLuhnImei,
    isValidCpf: isValidCpf,
    isValidCnh: isValidCnh,
    saveCurrentRecord: saveCurrentRecord,
    loadOcrHistory: loadOcrHistory,
    refreshHistoryUi: renderHistoryList,
    deleteHistoryRecord: deleteHistoryRecord,
    copyNumberToClipboard: copyNumberToClipboard,
    lookupImeiWithLuhnAndCopy: lookupImeiWithLuhnAndCopy,
    dispatchFluxoCTarget: dispatchFluxoCTarget,
    getFluxoCActionsForCard: getFluxoCActionsForCard,
    getLastExtraction: getLastExtraction,
    setFaceSlotCanvas: setFaceSlotCanvas,
    loadFaceImageFromFile: loadFaceImageFromFile,
    autoDetectFaceCrop: autoDetectFaceCrop,
    compareFaceCanvases: compareFaceCanvases,
    compareFacesNow: compareFacesNow,
    compareIdentifiers: compareIdentifiers,
    syncQuickImeiUi: syncQuickImeiUi,
    getInstitutionalImeiUrl: getInstitutionalImeiUrl,
    setInstitutionalImeiUrl: setInstitutionalImeiUrl,
    IMEI_OFFICIAL_PORTAL_URL: IMEI_OFFICIAL_PORTAL_URL
  };

  if (global) {
    global.AzPhotoNumbers = api;
    global.azOpenPhotoNumbersModal = openModal;
  }
})(typeof window !== "undefined" ? window : globalThis);
