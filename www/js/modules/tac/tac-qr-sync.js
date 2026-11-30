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
        if (!("BarcodeDetector" in global) || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
          if (global.AzTac && global.AzTac.showToast) {
            global.AzTac.showToast("Leitor nativo indisponível neste navegador — use Imagem ou Colar.", 3600);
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
          const detector = new global.BarcodeDetector({ formats: ["qr_code"] });
          scanTimer = setInterval(async function () {
            if (!video || video.readyState < 2) return;
            try {
              const codes = await detector.detect(video);
              if (codes && codes.length && codes[0].rawValue) {
                const res = applyImportedTarget(codes[0].rawValue);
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
        if (!("BarcodeDetector" in global)) {
          if (global.AzTac && global.AzTac.showToast) global.AzTac.showToast("BarcodeDetector ausente — cole o texto AZQR1.", 3200);
          return;
        }
        try {
          const bmp = await createImageBitmap(file);
          const detector = new global.BarcodeDetector({ formats: ["qr_code"] });
          const codes = await detector.detect(bmp);
          if (codes && codes.length && codes[0].rawValue) {
            const res = applyImportedTarget(codes[0].rawValue);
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

  global.AzQrSync = {
    generateQrMatrix: generateQrMatrix,
    renderQrSvg: renderQrSvg,
    encodeTacticalPayload: encodeTacticalPayload,
    parseTacticalPayload: parseTacticalPayload,
    applyImportedTarget: applyImportedTarget,
    openShareModal: openShareCurrentContext,
    stopCamera: stopQrCamera
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindQrDialogUi);
    else bindQrDialogUi();
  }
})(window);
