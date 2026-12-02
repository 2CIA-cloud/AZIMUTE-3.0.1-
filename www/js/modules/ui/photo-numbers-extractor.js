/* AZIMUTE — Extrator Offline de Números Copiáveis por Foto (IMEI, CPF, Serial, Telefone, Placa/Chassi) */
(function initAzPhotoNumbersExtractor(global) {
  "use strict";

  const doc = global.document;
  const TEMPLATE_W = 16;
  const TEMPLATE_H = 24;
  let cachedTemplates = null;
  let activeObjectUrl = null;
  let lastExtractedItems = [];

  // Fallback compact bitmap 5x7 para ambientes headless/Node sem canvas DOM
  const MINI_5X7_DIGITS = {
    "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
    "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
    "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
    "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
    "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
    "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
    "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
    "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
    "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
    "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"]
  };

  function computeGlyphFeatures(bin) {
    const w = TEMPLATE_W;
    const h = TEMPLATE_H;
    let total = 0;
    let topHalf = 0;
    let botHalf = 0;
    let topRow = 0;
    let midRow = 0;
    let botRow = 0;
    let leftCol = 0;
    let rightCol = 0;
    const zones = new Float32Array(12); // 3x4 grid

    for (let y = 0; y < h; y++) {
      const zy = Math.min(3, Math.floor((y * 4) / h));
      for (let x = 0; x < w; x++) {
        const v = bin[y * w + x];
        if (!v) continue;
        total++;
        if (y < h / 2) topHalf++;
        else botHalf++;
        if (y < 4) topRow++;
        if (y >= 9 && y <= 14) midRow++;
        if (y >= h - 4) botRow++;
        if (x < 4) leftCol++;
        if (x >= w - 4) rightCol++;
        const zx = Math.min(2, Math.floor((x * 3) / w));
        zones[zy * 3 + zx] += 1;
      }
    }

    const zoneArea = (w / 3) * (h / 4);
    for (let i = 0; i < 12; i++) zones[i] = zones[i] / zoneArea;

    // Contagem exata de buracos internos fechados via BFS no grid 18x26 com borda branca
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
          const isForeground = nx > 0 && nx < pw - 1 && ny > 0 && ny < ph - 1 && bin[(ny - 1) * w + (nx - 1)] === 1;
          if (!isForeground) {
            vis[np] = 1;
            q[tail++] = np;
          }
        }
      }
      return { cnt: cnt, avgY: cnt > 0 ? sumY / cnt / h : 0.5 };
    };

    flood(0, 0); // Preenche fundo externo conectado às bordas

    const holes = [];
    for (let y = 1; y < ph - 1; y++) {
      for (let x = 1; x < pw - 1; x++) {
        const p = y * pw + x;
        if (!vis[p] && bin[(y - 1) * w + (x - 1)] === 0) {
          const hInfo = flood(x, y);
          if (hInfo.cnt >= 4) holes.push(hInfo);
        }
      }
    }

    return {
      bin: bin,
      zones: zones,
      totalRatio: total / (w * h),
      topRatio: topHalf / Math.max(1, total),
      botRatio: botHalf / Math.max(1, total),
      topRowNorm: topRow / (w * 4),
      midRowNorm: midRow / (w * 6),
      botRowNorm: botRow / (w * 4),
      leftColNorm: leftCol / (4 * h),
      rightColNorm: rightCol / (4 * h),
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
    const distractors = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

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
        const sampleSet = digits + distractors;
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
              const norm = resizeBinaryBox(crop, bw, bh);
              list.push({
                label: ch,
                isDigit: cIdx < 10,
                aspect: bw / bh,
                feat: computeGlyphFeatures(norm)
              });
            }
          }
        }
      }
    }

    // Adiciona templates canonicos 5x7 sempre para robustez extra (especialmente em ambientes Node / pixel art)
    for (let d = 0; d < 10; d++) {
      const ch = String(d);
      const rows = MINI_5X7_DIGITS[ch];
      const crop = new Uint8Array(5 * 7);
      for (let y = 0; y < 7; y++) {
        for (let x = 0; x < 5; x++) {
          crop[y * 5 + x] = rows[y][x] === "1" ? 1 : 0;
        }
      }
      list.push({
        label: ch,
        isDigit: true,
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
    for (let i = 0; i < 12; i++) {
      zoneErr += Math.abs(gFeat.zones[i] - tFeat.zones[i]);
    }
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
      return { label: "?", isDigit: false, score: 0 };
    }
    const norm = resizeBinaryBox(crop, bw, bh);
    const feat = computeGlyphFeatures(norm);
    if (feat.totalRatio < 0.12 || feat.totalRatio > 0.90) {
      return { label: "?", isDigit: false, score: 0 };
    }
    const templates = buildTemplates();
    let bestDigit = { label: "?", score: -1 };
    let bestOverall = { label: "?", isDigit: false, score: -1 };

    for (let i = 0; i < templates.length; i++) {
      const t = templates[i];
      const sc = scoreGlyphAgainstTemplate(feat, aspect, t);
      if (t.isDigit && sc > bestDigit.score) {
        bestDigit = { label: t.label, isDigit: true, score: sc };
      }
      if (sc > bestOverall.score) {
        bestOverall = { label: t.label, isDigit: t.isDigit, score: sc };
      }
    }

    // Preserva rawIsDigit para evitar que ultima letra de palavra ('IMEI', 'NO', 'ID') vire digito via desempate
    if (bestOverall.isDigit) {
      return { label: bestOverall.label, isDigit: true, rawIsDigit: true, score: bestOverall.score };
    }
    const lookalikeLetters = "OILSBZDQG";
    const maxGap = lookalikeLetters.indexOf(bestOverall.label) >= 0 ? 0.16 : 0.09;
    if (bestDigit.score >= 0.40 && (bestOverall.score - bestDigit.score) <= maxGap) {
      return { label: bestDigit.label, isDigit: true, rawIsDigit: false, rawLabel: bestOverall.label, score: bestDigit.score };
    }
    return { label: bestOverall.label, isDigit: false, rawIsDigit: false, score: bestOverall.score };
  }

  function trySplitMergedDigits(bin, w, b) {
    if (b.bw < b.bh * 0.88 || b.bw < 14) return null;
    const colSum = new Int32Array(b.bw);
    for (let x = 0; x < b.bw; x++) {
      let cnt = 0;
      for (let y = 0; y < b.bh; y++) {
        if (bin[(b.minY + y) * w + (b.minX + x)]) cnt++;
      }
      colSum[x] = cnt;
    }
    const startX = Math.max(3, Math.floor(b.bw * 0.25));
    const endX = Math.min(b.bw - 4, Math.ceil(b.bw * 0.75));
    let bestSplit = -1;
    let minVal = b.bh + 1;
    const mid = b.bw * 0.5;
    for (let x = startX; x <= endX; x++) {
      if (colSum[x] < minVal || (colSum[x] === minVal && Math.abs(x - mid) < Math.abs(bestSplit - mid))) {
        minVal = colSum[x];
        bestSplit = x;
      }
    }
    if (bestSplit < 3 || minVal > Math.max(2, Math.floor(b.bh * 0.28))) return null;

    const extractCrop = function (x0, x1) {
      const cw = x1 - x0;
      if (cw < 3) return null;
      const crop = new Uint8Array(cw * b.bh);
      for (let y = 0; y < b.bh; y++) {
        for (let x = 0; x < cw; x++) {
          crop[y * cw + x] = bin[(b.minY + y) * w + (b.minX + x0 + x)];
        }
      }
      return {
        box: { minX: b.minX + x0, minY: b.minY, maxX: b.minX + x1 - 1, maxY: b.maxY, bw: cw, bh: b.bh, area: b.area * 0.5 },
        cls: classifyGlyph(crop, cw, b.bh)
      };
    };

    const leftPart = extractCrop(0, bestSplit);
    const rightPart = extractCrop(bestSplit, b.bw);
    if (leftPart && rightPart && leftPart.cls.isDigit && rightPart.cls.isDigit && leftPart.cls.score >= 0.38 && rightPart.cls.score >= 0.38) {
      return [leftPart, rightPart];
    }
    return null;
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
        if (bh >= 8 && bw >= 3 && bh <= maxBoxH && bw <= maxBoxW && area >= 10) {
          const fill = area / (bw * bh);
          if (fill >= 0.08 && fill <= 0.94 && (bw / bh) <= 2.4 && (bh / bw) <= 7.0) {
            boxes.push({ minX: minX, minY: minY, maxX: maxX, maxY: maxY, bw: bw, bh: bh, area: area });
          }
        }
      }
    }

    if (boxes.length === 0) return [];

    // Agrupa por linhas de texto horizontais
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
    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      if (ln.items.length < 3) continue;
      ln.items.sort(function (a, b) { return a.minX - b.minX; });

      // Classifica cada componente da linha (com divisao de digitos unidos por kerning forte)
      const classified = [];
      for (let k = 0; k < ln.items.length; k++) {
        const b = ln.items[k];
        const splitPair = trySplitMergedDigits(bin, w, b);
        if (splitPair) {
          classified.push(splitPair[0], splitPair[1]);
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

      // Agrupa sequencias numericas contiguas (unindo espacos curtos tipicos de CPF/IMEI/Telefone sem unir palavras)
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
          // Pontuacao ou letra solta: se for traco/ponto pequeno entre blocos numericos, nao quebra CPF/IMEI/Telefone
          const isSmallPunctGap = curBounds && b.bh <= ln.avgH * 0.45 && b.bw <= ln.avgH * 0.65;
          if (!isSmallPunctGap) {
            flushSeq();
          }
        }
      }
      flushSeq();
    }

    return foundNumbers;
  }

  function classifyNumberTag(digits) {
    const len = digits.length;
    if (len === 15) return "IMEI (15d)";
    if (len === 14) return "CNPJ / REG (14d)";
    if (len === 11) return "CPF / CELULAR (11d)";
    if (len === 10) return "TEL / DOC (10d)";
    if (len === 8) return "CEP / TEL (8d)";
    return "NÚMERO (" + len + "d)";
  }

  function extractNumbersFromImageData(imgData) {
    if (!imgData || !imgData.data || !imgData.width || !imgData.height) return [];
    const w = imgData.width;
    const h = imgData.height;
    const data = imgData.data;

    const gray = new Uint8Array(w * h);
    let gMin = 255, gMax = 0;
    for (let i = 0, p = 0; i < data.length; i += 4, p++) {
      const lv = (77 * data[i] + 150 * data[i + 1] + 29 * data[i + 2]) >> 8;
      gray[p] = lv;
      if (lv < gMin) gMin = lv;
      if (lv > gMax) gMax = lv;
    }

    // Integral image (Uint32 / Float64 para evitar overflow)
    const integral = new Int32Array((w + 1) * (h + 1));
    for (let y = 1; y <= h; y++) {
      let rowSum = 0;
      const gOff = (y - 1) * w;
      const curRow = y * (w + 1);
      const prevRow = (y - 1) * (w + 1);
      for (let x = 1; x <= w; x++) {
        rowSum += gray[gOff + (x - 1)];
        integral[curRow + x] = integral[prevRow + x] + rowSum;
      }
    }

    const contrastRange = Math.max(40, gMax - gMin);
    const adaptiveMargin = Math.max(14, Math.min(44, Math.round(contrastRange * 0.16)));
    const radius = Math.max(12, Math.min(34, Math.round(Math.min(w, h) * 0.055)));
    const darkInkRes = runPolarityScan(gray, w, h, integral, radius, false, adaptiveMargin);
    const lightInkRes = runPolarityScan(gray, w, h, integral, radius, true, adaptiveMargin);

    // Mescla e escolhe os melhores achados mantendo ordem de leitura
    const combined = darkInkRes.concat(lightInkRes);
    const dedup = new Map();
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

    return Array.from(dedup.values()).sort(function (a, b) {
      if (b.digits.length !== a.digits.length) return b.digits.length - a.digits.length;
      return b.confidence - a.confidence;
    });
  }

  async function extractNumbersFromCanvas(canvas) {
    if (!canvas) return [];
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return [];
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const list = extractNumbersFromImageData(imgData);

    // Se houver QR Code / Codigo de Barras numerico na mesma imagem via BarcodeDetector
    if (typeof global.BarcodeDetector === "function") {
      try {
        const det = new global.BarcodeDetector();
        const codes = await det.detect(canvas);
        if (Array.isArray(codes)) {
          codes.forEach(function (cd) {
            const raw = String(cd && cd.rawValue || "");
            const matches = raw.match(/\d{4,}/g) || [];
            matches.forEach(function (num) {
              if (!list.some(function (x) { return x.digits === num; })) {
                list.unshift({
                  digits: num,
                  formatted: num,
                  tag: classifyNumberTag(num) + " • BARCODE",
                  confidence: 0.99,
                  rect: null
                });
              }
            });
          });
        }
      } catch (_) {}
    }

    return list;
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
      global.showToast("Número copiado: " + val);
    } else if (global.AzTac && typeof global.AzTac.showToast === "function") {
      global.AzTac.showToast("Número copiado: " + val);
    }
    return copied;
  }

  function renderResultsList(items) {
    lastExtractedItems = Array.isArray(items) ? items : [];
    const listEl = doc && doc.getElementById("azPhotoNumList");
    const statusEl = doc && doc.getElementById("azPhotoNumStatus");
    const copyAllBtn = doc && doc.getElementById("azPhotoNumCopyAllBtn");
    if (!listEl) return;

    if (lastExtractedItems.length === 0) {
      if (statusEl) {
        statusEl.textContent = "Nenhum número nítido identificado nesta imagem. Tente aproximar com boa iluminação.";
        statusEl.style.color = "#FCA5A5";
      }
      if (copyAllBtn) copyAllBtn.style.display = "none";
      listEl.innerHTML = '<div style="padding:12px;border:1px dashed #332E24;border-radius:10px;text-align:center;font-size:11px;color:#9A968B;">Aguardando foto ou imagem legível (IMEI, CPF, Serial, Placa/Chassi, Telefone).</div>';
      return;
    }

    if (statusEl) {
      statusEl.textContent = lastExtractedItems.length + " sequência(s) numérica(s) extraída(s) offline.";
      statusEl.style.color = "#4ADE80";
    }
    if (copyAllBtn) {
      copyAllBtn.style.display = lastExtractedItems.length > 1 ? "inline-flex" : "none";
    }

    listEl.innerHTML = "";
    lastExtractedItems.forEach(function (item) {
      const row = doc.createElement("div");
      row.className = "az-photo-num-item";
      row.style.cssText = "background:#0D0D0D;border:1px solid #C5A869;border-radius:10px;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;";

      const left = doc.createElement("div");
      left.style.cssText = "min-width:0;flex:1;";

      const tagEl = doc.createElement("div");
      tagEl.style.cssText = "font-size:9.5px;font-weight:800;color:#C5A869;text-transform:uppercase;letter-spacing:0.4px;";
      tagEl.textContent = item.tag || "NÚMERO";

      const numEl = doc.createElement("div");
      numEl.style.cssText = "font-size:15px;font-weight:900;color:#FFFFFF;font-variant-numeric:tabular-nums;word-break:break-all;margin-top:2px;user-select:text;";
      numEl.textContent = item.digits;

      left.appendChild(tagEl);
      left.appendChild(numEl);

      const copyBtn = doc.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "az-photo-num-copy-btn";
      copyBtn.style.cssText = "min-height:44px;min-width:86px;padding:0 12px;border-radius:9px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:11px;font-weight:900;cursor:pointer;flex-shrink:0;";
      copyBtn.textContent = "COPIAR";
      copyBtn.setAttribute("data-copy-val", item.digits);
      copyBtn.addEventListener("click", function () {
        copyNumberToClipboard(item.digits, copyBtn);
      });

      row.appendChild(left);
      row.appendChild(copyBtn);
      listEl.appendChild(row);
    });
  }

  async function processFile(file) {
    if (!file || !doc) return [];
    const modal = ensureModalDom();
    const statusEl = doc.getElementById("azPhotoNumStatus");
    const cv = doc.getElementById("azPhotoNumCanvas");
    const cvWrap = doc.getElementById("azPhotoNumPreviewWrap");
    if (statusEl) {
      statusEl.textContent = "Analisando foto offline...";
      statusEl.style.color = "#C5A869";
    }
    if (modal.style.display === "none") openModal();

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
          if (maxDim > 1280) scale = 1280 / maxDim;
          else if (maxDim < 280) scale = Math.min(2.5, 420 / Math.max(1, maxDim));

          const dw = Math.max(32, Math.round(nw * scale));
          const dh = Math.max(32, Math.round(nh * scale));
          cv.width = dw;
          cv.height = dh;
          const ctx = cv.getContext("2d", { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, dw, dh);
          if (cvWrap) cvWrap.style.display = "block";

          const results = await extractNumbersFromCanvas(cv);
          // Destaca regioes numericas encontradas sobre o preview
          if (results.length > 0) {
            ctx.strokeStyle = "#C5A869";
            ctx.lineWidth = Math.max(2, Math.round(Math.min(dw, dh) * 0.005));
            results.forEach(function (r) {
              if (r.rect) {
                ctx.strokeRect(
                  Math.max(0, r.rect.x - 3),
                  Math.max(0, r.rect.y - 3),
                  r.rect.w + 6,
                  r.rect.h + 6
                );
              }
            });
          }
          renderResultsList(results);
          resolve(results);
        } catch (err) {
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

  function ensureModalDom() {
    let modal = doc.getElementById("azPhotoNumbersModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azPhotoNumbersModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "azPhotoNumModalTitle");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:100082;background:rgba(1,1,1,0.94);align-items:center;justify-content:center;padding:12px;font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:540px;max-height:90dvh;background:#161616;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 46px rgba(0,0,0,0.95);color:#F2F0EA;">',
          '<div style="background:#0D0D0D;border-bottom:1px solid #C5A869;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;">',
            '<div>',
              '<div style="font-size:10px;font-weight:800;color:#C5A869;text-transform:uppercase;">Leitura Offline por Foto</div>',
              '<h3 id="azPhotoNumModalTitle" style="margin:2px 0 0;font-size:14px;font-weight:900;color:#FFFFFF;">Foto -> Números Copiáveis</h3>',
            '</div>',
            '<button type="button" id="azPhotoNumCloseBtn" aria-label="Fechar" style="min-width:44px;min-height:44px;border-radius:9px;background:#161616;border:1px solid #3A362C;color:#E5E7EB;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div style="padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;flex:1;">',
            '<input type="file" id="azPhotoNumCameraInput" accept="image/*" capture="environment" style="display:none;">',
            '<input type="file" id="azPhotoNumGalleryInput" accept="image/*" style="display:none;">',
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
              '<button type="button" id="azPhotoNumCameraBtn" style="min-height:46px;padding:0 10px;border-radius:10px;background:#0D0D0D;border:1.5px solid #C5A869;color:#C5A869;font-size:11.5px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;">',
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
                '<span>Tirar Foto</span>',
              '</button>',
              '<button type="button" id="azPhotoNumGalleryBtn" style="min-height:46px;padding:0 10px;border-radius:10px;background:#0D0D0D;border:1.5px solid #3A362C;color:#F2F0EA;font-size:11.5px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;gap:6px;cursor:pointer;">',
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>',
                '<span>Selecionar Foto</span>',
              '</button>',
            '</div>',
            '<div id="azPhotoNumPreviewWrap" style="display:none;background:#010101;border:1px solid #2A2820;border-radius:10px;padding:6px;text-align:center;">',
              '<canvas id="azPhotoNumCanvas" style="max-width:100%;max-height:190px;object-fit:contain;border-radius:6px;margin:0 auto;"></canvas>',
            '</div>',
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">',
              '<span id="azPhotoNumStatus" style="font-size:10.5px;color:#B0ACA1;font-weight:700;">Tire ou selecione uma foto contendo números (IMEI, CPF, Serial, Placa).</span>',
              '<div style="display:flex;gap:6px;">',
                '<button type="button" id="azPhotoNumCopyAllBtn" style="display:none;min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:800;cursor:pointer;align-items:center;">Copiar Todos</button>',
                '<button type="button" id="azPhotoNumClearBtn" style="min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #3A362C;color:#D1D5DB;font-size:10.5px;font-weight:800;cursor:pointer;">Limpar</button>',
              '</div>',
            '</div>',
            '<div id="azPhotoNumList" style="display:flex;flex-direction:column;gap:8px;">',
              '<div style="padding:12px;border:1px dashed #332E24;border-radius:10px;text-align:center;font-size:11px;color:#9A968B;">Aguardando foto ou imagem legível (IMEI, CPF, Serial, Placa/Chassi, Telefone).</div>',
            '</div>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);

      doc.getElementById("azPhotoNumCloseBtn").addEventListener("click", closeModal);
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal) closeModal();
      });

      const camInp = doc.getElementById("azPhotoNumCameraInput");
      const galInp = doc.getElementById("azPhotoNumGalleryInput");
      doc.getElementById("azPhotoNumCameraBtn").addEventListener("click", function () { camInp.click(); });
      doc.getElementById("azPhotoNumGalleryBtn").addEventListener("click", function () { galInp.click(); });
      camInp.addEventListener("change", function () {
        if (this.files && this.files[0]) processFile(this.files[0]);
        this.value = "";
      });
      galInp.addEventListener("change", function () {
        if (this.files && this.files[0]) processFile(this.files[0]);
        this.value = "";
      });
      doc.getElementById("azPhotoNumCopyAllBtn").addEventListener("click", function () {
        if (!lastExtractedItems.length) return;
        const txt = lastExtractedItems.map(function (it) { return it.digits; }).join("\n");
        copyNumberToClipboard(txt, this);
      });
      doc.getElementById("azPhotoNumClearBtn").addEventListener("click", clearResults);
    }
    return modal;
  }

  function clearResults() {
    lastExtractedItems = [];
    if (!doc) return;
    const cvWrap = doc.getElementById("azPhotoNumPreviewWrap");
    const cv = doc.getElementById("azPhotoNumCanvas");
    if (cvWrap) cvWrap.style.display = "none";
    if (cv) cv.getContext("2d").clearRect(0, 0, cv.width, cv.height);
    if (activeObjectUrl) {
      try { URL.revokeObjectURL(activeObjectUrl); } catch (_) {}
      activeObjectUrl = null;
    }
    renderResultsList([]);
    const statusEl = doc.getElementById("azPhotoNumStatus");
    if (statusEl) {
      statusEl.textContent = "Tire ou selecione uma foto contendo números (IMEI, CPF, Serial, Placa).";
      statusEl.style.color = "#B0ACA1";
    }
  }

  function openModal() {
    if (!doc) return;
    const modal = ensureModalDom();
    modal.style.display = "flex";
    modal.classList.add("is-open");
    return modal;
  }

  function closeModal() {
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
    processFile: processFile,
    clearResults: clearResults,
    extractNumbersFromImageData: extractNumbersFromImageData,
    extractNumbersFromCanvas: extractNumbersFromCanvas,
    copyNumberToClipboard: copyNumberToClipboard
  };

  if (global) {
    global.AzPhotoNumbers = api;
    global.azOpenPhotoNumbersModal = openModal;
  }
})(typeof window !== "undefined" ? window : globalThis);
