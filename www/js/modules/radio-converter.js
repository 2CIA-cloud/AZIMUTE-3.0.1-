/* AZIMUTE — js/modules/radio-converter.js (Conversor de Rádio Motorola <-> Baofeng UV-5R offline) */
(function () {
  "use strict";
  function onClick(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener("click", fn);
  }
  // Conversor de Rádio Motorola <-> Baofeng UV-5R (100% Offline)
  (function initRadioConverter() {
    const CHANNELS = {
      1: "462.5625", 2: "462.5875", 3: "462.6125", 4: "462.6375", 5: "462.6625",
      6: "462.6875", 7: "462.7125", 8: "467.5625", 9: "467.5875", 10: "467.6125",
      11: "467.6375", 12: "467.6625", 13: "467.6875", 14: "467.7125", 15: "462.5500",
      16: "462.5750", 17: "462.6000", 18: "462.6250", 19: "462.6500", 20: "462.6750",
      21: "462.7000", 22: "462.7250", 23: "467.5500", 24: "467.5750", 25: "467.6000",
      26: "467.6250"
    };
    const CTCSS = [
      "OFF", "67.0", "71.9", "74.4", "77.0", "79.7", "82.5", "85.4", "88.5", "91.5",
      "94.8", "97.4", "100.0", "103.5", "107.2", "110.9", "114.8", "118.8", "123.0", "127.3",
      "131.8", "136.5", "141.3", "146.2", "151.4", "156.7", "162.2", "167.9", "173.8", "179.9",
      "186.2", "192.8", "203.5", "210.7", "218.1", "225.7", "233.6", "241.8", "250.3"
    ];
    const DCS = [
      "D023N", "D025N", "D026N", "D031N", "D032N", "D043N", "D047N", "D051N", "D054N", "D065N",
      "D071N", "D072N", "D073N", "D074N", "D114N", "D115N", "D116N", "D125N", "D131N", "D132N",
      "D134N", "D143N", "D152N", "D155N", "D156N", "D162N", "D165N", "D172N", "D174N", "D205N",
      "D223N", "D226N", "D243N", "D244N", "D245N", "D251N", "D261N", "D263N", "D265N", "D271N",
      "D306N", "D311N", "D315N", "D331N", "D343N", "D346N", "D351N", "D364N", "D365N", "D371N",
      "D411N", "D412N", "D413N", "D423N", "D431N", "D432N", "D445N", "D464N", "D465N", "D466N",
      "D503N", "D506N", "D516N", "D532N", "D546N", "D565N", "D606N", "D612N", "D624N", "D627N",
      "D631N", "D632N", "D654N", "D662N", "D664N", "D703N", "D712N", "D723N", "D731N", "D732N",
      "D734N", "D743N", "D754N"
    ];

    function describeCode(code) {
      const c = Math.max(0, Math.min(121, parseInt(code, 10) || 0));
      if (c === 0) return { type: "OFF", val: "OFF", detail: "SEM SUBTOM — OFF (Menus 10–13: OFF)" };
      if (c <= 38) {
        const hz = CTCSS[c] || "67.0";
        return { type: "CTCSS", val: hz + " Hz", detail: `CTCSS ${hz} Hz — Menus 11 R-CTCS e 13 T-CTCS` };
      }
      const dcs = DCS[c - 39] || "D023N";
      return { type: "DCS", val: dcs, detail: `DCS ${dcs} — Menus 10 R-DCS e 12 T-DCS` };
    }

    window.AzRadioLookup = {
      CHANNELS: CHANNELS,
      CTCSS: CTCSS,
      DCS: DCS,
      describeCode: describeCode,
      convert: function (ch, code) {
        const cNum = Math.max(1, Math.min(26, parseInt(ch, 10) || 1));
        const freq = CHANNELS[cNum] || "462.5625";
        const sub = describeCode(code || 0);
        return { channel: cNum, freqMhz: freq, code: parseInt(code, 10) || 0, subtone: sub };
      }
    };

    if (typeof document === "undefined") return;
    const chSel = document.getElementById("azRadioChanSelect");
    const cdSel = document.getElementById("azRadioCodeSelect");
    const fqSel = document.getElementById("azRadioFreqSelect");
    const sbSel = document.getElementById("azRadioSubtoneSelect");
    const quickInp = document.getElementById("azRadioMotoQuickInput");
    const fqCustom = document.getElementById("azRadioFreqCustomInput");
    const outPrimLbl = document.getElementById("azRadioOutPrimaryLabel");
    const outPrimVal = document.getElementById("azRadioOutPrimaryVal");
    const outSubLbl = document.getElementById("azRadioOutSubLabel");
    const outSubVal = document.getElementById("azRadioOutSubVal");

    if (!chSel || !cdSel || !fqSel || !sbSel) return;

    let optionsHydrated = false;
    function ensureRadioOptionsHydrated() {
      if (optionsHydrated) return;
      optionsHydrated = true;
      let chHtml = "";
      for (let i = 1; i <= 26; i++) {
        const ext = i >= 23 ? " (BR)" : "";
        chHtml += `<option value="${i}">Canal ${i}${ext} • ${CHANNELS[i]}</option>`;
      }
      chSel.innerHTML = chHtml;
      chSel.value = "1";

      let cdHtml = `<option value="0">0 • SEM SUBTOM (OFF)</option>`;
      for (let i = 1; i <= 38; i++) cdHtml += `<option value="${i}">${i} • CTCSS ${CTCSS[i]} Hz</option>`;
      for (let i = 39; i <= 121; i++) cdHtml += `<option value="${i}">${i} • DCS ${DCS[i - 39]}</option>`;
      cdSel.innerHTML = cdHtml;
      cdSel.value = "0";

      let fqHtml = "";
      for (let i = 1; i <= 26; i++) fqHtml += `<option value="${CHANNELS[i]}">${CHANNELS[i]} MHz (Ch ${i})</option>`;
      fqSel.innerHTML = fqHtml;
      sbSel.innerHTML = cdHtml;
    }

    let radioMode = "M2B";

    function renderM2B(ch, code) {
      const c = Math.max(1, Math.min(26, parseInt(ch, 10) || 1));
      const d = Math.max(0, Math.min(121, parseInt(code, 10) || 0));
      const freq = CHANNELS[c] || "462.5625";
      const sub = describeCode(d);
      outPrimLbl.textContent = `FREQUÊNCIA NO BAOFENG (MOTOROLA ${c}.${d})`;
      outPrimVal.textContent = `${freq} MHz`;
      outPrimVal.style.color = "#4ADE80";
      outSubLbl.textContent = "TIPO E VALOR DO SUBTOM";
      outSubVal.textContent = sub.detail;
    }

    function renderB2M() {
      const rawCustom = (fqCustom.value || "").trim().replace(",", ".");
      const freqNum = parseFloat(rawCustom || fqSel.value);
      const code = Math.max(0, Math.min(121, parseInt(sbSel.value, 10) || 0));
      const sub = describeCode(code);

      let matchedCh = null;
      if (!isNaN(freqNum)) {
        for (let i = 1; i <= 26; i++) {
          if (Math.abs(parseFloat(CHANNELS[i]) - freqNum) <= 0.0025) {
            matchedCh = i;
            break;
          }
        }
      }

      if (matchedCh) {
        outPrimLbl.textContent = "CÓDIGO NO MOTOROLA / INTELBRAS";
        outPrimVal.textContent = `CANAL ${matchedCh}.${code}`;
        outPrimVal.style.color = "#C5A869";
        outSubLbl.textContent = `REFERÊNCIA (${CHANNELS[matchedCh]} MHz)`;
        outSubVal.textContent = `Canal ${matchedCh} • Código ${code} (${sub.type === "OFF" ? "Sem Subtom" : sub.type + " " + sub.val})`;
      } else {
        outPrimLbl.textContent = "CÓDIGO NO MOTOROLA / INTELBRAS";
        outPrimVal.textContent = "FORA DA TABELA FRS";
        outPrimVal.style.color = "#FCA5A5";
        outSubLbl.textContent = "VERIFICAÇÃO";
        outSubVal.textContent = "Use uma frequência UHF padrão FRS/GMRS dos canais 1 a 26.";
      }
    }

    function syncQuickFromSelects() {
      const c = parseInt(chSel.value, 10) || 1;
      const d = parseInt(cdSel.value, 10) || 0;
      if (quickInp) quickInp.value = d === 0 ? `${c}` : `${c}.${d}`;
      if (radioMode === "M2B") renderM2B(c, d);
    }

    if (quickInp) {
      quickInp.addEventListener("input", function () {
        const cleaned = (this.value || "").trim().replace(/[-_\s]+/g, ".");
        const parts = cleaned.split(".");
        const ch = parseInt(parts[0], 10);
        const code = parts.length > 1 && parts[1] !== "" ? parseInt(parts[1], 10) : 0;
        if (!isNaN(ch) && ch >= 1 && ch <= 26) {
          chSel.value = String(ch);
          const safeCode = (!isNaN(code) && code >= 0 && code <= 121) ? code : 0;
          cdSel.value = String(safeCode);
          if (radioMode === "M2B") renderM2B(ch, safeCode);
        }
      });
    }
    chSel.addEventListener("change", syncQuickFromSelects);
    cdSel.addEventListener("change", syncQuickFromSelects);
    fqSel.addEventListener("change", function () { if (fqCustom) fqCustom.value = ""; if (radioMode === "B2M") renderB2M(); });
    if (fqCustom) fqCustom.addEventListener("input", function () { if (radioMode === "B2M") renderB2M(); });
    sbSel.addEventListener("change", function () { if (radioMode === "B2M") renderB2M(); });

    function setRadioMode(nextMode) {
      radioMode = nextMode;
      const bM2B = document.getElementById("azRadioModeM2B");
      const bB2M = document.getElementById("azRadioModeB2M");
      const boxM = document.getElementById("azRadioM2BBox");
      const boxB = document.getElementById("azRadioB2MBox");
      if (bM2B) bM2B.classList.toggle("is-active", nextMode === "M2B");
      if (bB2M) bB2M.classList.toggle("is-active", nextMode === "B2M");
      if (boxM) boxM.style.display = nextMode === "M2B" ? "flex" : "none";
      if (boxB) boxB.style.display = nextMode === "B2M" ? "flex" : "none";
      if (nextMode === "M2B") syncQuickFromSelects();
      else renderB2M();
    }

    onClick("azRadioModeM2B", function () { setRadioMode("M2B"); });
    onClick("azRadioModeB2M", function () { setRadioMode("B2M"); });
    onClick("azCloseRadioConvBtn", function () {
      document.getElementById("azRadioConvModal").classList.remove("is-open");
    });
    window.azOpenRadioConvModal = function () {
      ensureRadioOptionsHydrated();
      setRadioMode(radioMode);
      document.getElementById("azRadioConvModal").classList.add("is-open");
    };
    renderM2B(1, 0);
  })();

  // Barramento Compacto Baofeng UV-17 Pro GPS + Cabo APRS-K1 (Canal B ~0.2s AFSK + Salto Mesh TTL=2)
  (function initAzMeshCodec() {
    const SYNC_0 = 0xA5;
    const SYNC_1 = 0x5A;
    const FRAME_BYTES = 24;
    const BAUD = 1200;
    const MARK_HZ = 1200;
    const SPACE_HZ = 2200;
    const DEFAULT_TTL = 2;
    const RELAY_JITTER_MIN_MS = 150;
    const RELAY_JITTER_MAX_MS = 450;
    const SEEN_MAX = 512;
    const SEEN_TTL_MS = 600000;

    const EVENT_TO_CODE = { POS: 0, REAGRUPAR: 1, PONTO_FUTURO: 2 };
    const CODE_TO_EVENT = ["POS", "REAGRUPAR", "PONTO_FUTURO"];
    const COLOR_TABLE = ["gold", "cyan", "green", "amber", "red", "blue", "violet", "white", "orange", "lime", "teal", "silver"];

    const seenMap = new Map();
    const packetListeners = new Set();
    const txQueue = [];
    let txTimer = null;
    let localSeq = 0;
    let pttVoiceBusy = false;
    let channelRxBusyUntil = 0;
    let mySenderHash = 0;
    const stats = { txFrames: 0, rxFrames: 0, relaysScheduled: 0, relaysSent: 0, duplicatesDropped: 0, crcErrors: 0 };

    function hash16(str) {
      const s = String(str || "OP");
      let h = 0x811C;
      for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i) & 0xFF;
        h = Math.imul(h, 0x0101) & 0xFFFF;
      }
      return h === 0 ? 1 : h;
    }

    function crc16Ccitt(buf, start, end) {
      let crc = 0xFFFF;
      for (let i = start; i < end; i++) {
        crc ^= (buf[i] & 0xFF) << 8;
        for (let b = 0; b < 8; b++) {
          crc = (crc & 0x8000) ? (((crc << 1) ^ 0x1021) & 0xFFFF) : ((crc << 1) & 0xFFFF);
        }
      }
      return crc & 0xFFFF;
    }

    function colorToIdx(colorId) {
      const clean = String(colorId || "gold").toLowerCase();
      const idx = COLOR_TABLE.indexOf(clean);
      return idx >= 0 ? idx : 0;
    }

    function idxToColor(idx) {
      return COLOR_TABLE[idx % COLOR_TABLE.length] || "gold";
    }

    function pruneSeen(now) {
      if (seenMap.size <= SEEN_MAX) return;
      seenMap.forEach(function (entry, key) {
        if (now - entry.seenAt > SEEN_TTL_MS || seenMap.size > SEEN_MAX) {
          seenMap.delete(key);
        }
      });
    }

    function encodeFrame(pkt) {
      const p = pkt || {};
      const evName = String(p.eventType || p.kind || "POS").toUpperCase();
      const evCode = (evName in EVENT_TO_CODE) ? EVENT_TO_CODE[evName] : (evName === "PIN" ? 2 : 0);
      const ttl = Math.max(0, Math.min(3, typeof p.ttl === "number" ? (p.ttl | 0) : DEFAULT_TTL));
      const cIdx = colorToIdx(p.colorId);
      const sHash = typeof p.senderHash === "number" && p.senderHash > 0 ? (p.senderHash & 0xFFFF) : hash16(p.senderId || p.uid || "LOCAL");
      const qraClean = String(p.qra || p.qraTag || p.senderId || "OPR").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3).padEnd(3, "_");

      const latE6 = Math.round(Math.max(-90, Math.min(90, Number(p.lat) || 0)) * 1e6) | 0;
      const lngE6 = Math.round(Math.max(-180, Math.min(180, Number(p.lng) || 0)) * 1e6) | 0;
      const spdKmh = Math.max(0, Math.min(255, Math.round(Number(p.speedKmh != null ? p.speedKmh : ((Number(p.speed) || 0) * 3.6)))));
      const hdgNorm = (((Number(p.heading) || 0) % 360) + 360) % 360;
      const hdgBin = Math.max(0, Math.min(255, Math.round((hdgNorm * 256) / 360) & 0xFF));

      const tsMs = typeof p.ts === "number" && p.ts > 0 ? p.ts : Date.now();
      const tsSec16 = Math.floor(tsMs / 1000) & 0xFFFF;
      const seq8 = typeof p.seq === "number" ? (p.seq & 0xFF) : ((++localSeq) & 0xFF);

      const out = new Uint8Array(FRAME_BYTES);
      out[0] = SYNC_0;
      out[1] = SYNC_1;
      out[2] = ((1 & 0x03) << 6) | ((evCode & 0x03) << 4) | ((ttl & 0x03) << 2);
      out[3] = cIdx & 0xFF;
      out[4] = (sHash >>> 8) & 0xFF;
      out[5] = sHash & 0xFF;
      out[6] = qraClean.charCodeAt(0) & 0xFF;
      out[7] = qraClean.charCodeAt(1) & 0xFF;
      out[8] = qraClean.charCodeAt(2) & 0xFF;

      out[9] = (latE6 >>> 24) & 0xFF;
      out[10] = (latE6 >>> 16) & 0xFF;
      out[11] = (latE6 >>> 8) & 0xFF;
      out[12] = latE6 & 0xFF;

      out[13] = (lngE6 >>> 24) & 0xFF;
      out[14] = (lngE6 >>> 16) & 0xFF;
      out[15] = (lngE6 >>> 8) & 0xFF;
      out[16] = lngE6 & 0xFF;

      out[17] = spdKmh;
      out[18] = hdgBin;
      out[19] = (tsSec16 >>> 8) & 0xFF;
      out[20] = tsSec16 & 0xFF;
      out[21] = seq8;

      const crc = crc16Ccitt(out, 2, 22);
      out[22] = (crc >>> 8) & 0xFF;
      out[23] = crc & 0xFF;
      return out;
    }

    function decodeFrame(bytes) {
      if (!bytes || bytes.length < FRAME_BYTES) return null;
      let offset = -1;
      for (let i = 0; i <= bytes.length - FRAME_BYTES; i++) {
        if (bytes[i] === SYNC_0 && bytes[i + 1] === SYNC_1) {
          const expected = ((bytes[i + 22] & 0xFF) << 8) | (bytes[i + 23] & 0xFF);
          const actual = crc16Ccitt(bytes, i + 2, i + 22);
          if (expected === actual) {
            offset = i;
            break;
          }
        }
      }
      if (offset < 0) {
        stats.crcErrors++;
        return null;
      }
      const b = offset === 0 ? bytes : bytes.subarray(offset, offset + FRAME_BYTES);
      const hdr = b[2];
      const evCode = (hdr >>> 4) & 0x03;
      const ttl = (hdr >>> 2) & 0x03;
      const colorId = idxToColor(b[3]);
      const senderHash = ((b[4] << 8) | b[5]) & 0xFFFF;
      const qraTag = String.fromCharCode(b[6], b[7], b[8]).replace(/_+$/g, "") || "OPR";

      const latE6 = (b[9] << 24) | (b[10] << 16) | (b[11] << 8) | b[12];
      const lngE6 = (b[13] << 24) | (b[14] << 16) | (b[15] << 8) | b[16];
      const speedKmh = b[17] & 0xFF;
      const heading = Math.round(((b[18] & 0xFF) * 360) / 256) % 360;
      const tsSec16 = ((b[19] << 8) | b[20]) & 0xFFFF;
      const seq = b[21] & 0xFF;

      const nowSec = Math.floor(Date.now() / 1000);
      const baseEpoch = (nowSec & ~0xFFFF) | tsSec16;
      let recSec = baseEpoch;
      if (recSec - nowSec > 32768) recSec -= 65536;
      else if (nowSec - recSec > 32768) recSec += 65536;

      const dedupKey = senderHash.toString(16) + ":" + tsSec16.toString(16) + ":" + seq.toString(16);
      return {
        valid: true,
        eventType: CODE_TO_EVENT[evCode] || "POS",
        ttl: ttl,
        colorId: colorId,
        senderHash: senderHash,
        senderId: "rf_" + senderHash.toString(16),
        qra: qraTag,
        lat: latE6 / 1e6,
        lng: lngE6 / 1e6,
        speedKmh: speedKmh,
        heading: heading,
        ts: recSec * 1000,
        tsSec16: tsSec16,
        seq: seq,
        dedupKey: dedupKey,
        transport: "radio-aprs-k1"
      };
    }

    // Modulacao AFSK fase-continua (~0.20s a 1200 bps, Mark=1200Hz / Space=2200Hz)
    function modulateAfsk(frameBytes, sampleRate) {
      const sr = (typeof sampleRate === "number" && sampleRate >= 8000) ? sampleRate : 16000;
      const raw = frameBytes instanceof Uint8Array ? frameBytes : encodeFrame(frameBytes);
      const preBits = 24; // 20ms lead-in mark tone p/ estabilizar VOX/squelch APRS-K1
      const totalBits = preBits + raw.length * 8 + 8;
      const spb = sr / BAUD;
      const totalSamples = Math.ceil(totalBits * spb);
      const pcm = new Float32Array(totalSamples);
      let phase = 0;
      const twoPi = Math.PI * 2;
      const rampSamples = Math.min(64, Math.floor(totalSamples * 0.05));

      for (let i = 0; i < totalSamples; i++) {
        const bitIdx = Math.floor(i / spb);
        let bit = 1;
        if (bitIdx >= preBits && bitIdx < preBits + raw.length * 8) {
          const dataBit = bitIdx - preBits;
          const bytePos = dataBit >>> 3;
          const bitPos = 7 - (dataBit & 7);
          bit = (raw[bytePos] >>> bitPos) & 1;
        }
        const freq = bit ? MARK_HZ : SPACE_HZ;
        phase += (twoPi * freq) / sr;
        if (phase > twoPi) phase -= twoPi;
        let env = 0.72;
        if (i < rampSamples) env *= 0.5 * (1 - Math.cos((Math.PI * i) / rampSamples));
        else if (i > totalSamples - rampSamples) env *= 0.5 * (1 - Math.cos((Math.PI * (totalSamples - i)) / rampSamples));
        pcm[i] = Math.sin(phase) * env;
      }
      return pcm;
    }

    function toFloat32Pcm(input) {
      if (!input) return null;
      if (input instanceof Float32Array) return input;
      if (input instanceof Int16Array) {
        const f = new Float32Array(input.length);
        for (let i = 0; i < input.length; i++) f[i] = input[i] / 32768;
        return f;
      }
      if (input instanceof Uint8Array && input.byteLength >= 4) {
        const i16 = new Int16Array(input.buffer, input.byteOffset, Math.floor(input.byteLength / 2));
        const f = new Float32Array(i16.length);
        for (let i = 0; i < i16.length; i++) f[i] = i16[i] / 32768;
        return f;
      }
      return null;
    }

    function demodulateAfsk(pcmInput, sampleRate) {
      const samples = toFloat32Pcm(pcmInput);
      const sr = (typeof sampleRate === "number" && sampleRate >= 8000) ? sampleRate : 16000;
      if (!samples || samples.length < Math.floor((FRAME_BYTES * 8 * sr) / BAUD)) return null;

      const spb = sr / BAUD;
      const win = Math.max(8, Math.round(spb));
      const n = samples.length;
      const softBits = new Float32Array(n);
      const twoPi = Math.PI * 2;

      for (let i = 0; i <= n - win; i++) {
        let mI = 0, mQ = 0, sI = 0, sQ = 0;
        for (let k = 0; k < win; k++) {
          const v = samples[i + k];
          const aM = (twoPi * MARK_HZ * k) / sr;
          const aS = (twoPi * SPACE_HZ * k) / sr;
          mI += v * Math.cos(aM);
          mQ += v * Math.sin(aM);
          sI += v * Math.cos(aS);
          sQ += v * Math.sin(aS);
        }
        softBits[i] = (mI * mI + mQ * mQ) - (sI * sI + sQ * sQ);
      }

      const step = Math.max(1, Math.floor(spb / 4));
      const frameBits = FRAME_BYTES * 8;
      const candidate = new Uint8Array(FRAME_BYTES);

      for (let phaseOff = 0; phaseOff < Math.ceil(spb); phaseOff += step) {
        const maxBits = Math.floor((n - win - phaseOff) / spb);
        if (maxBits < frameBits) continue;
        for (let startBit = 0; startBit <= maxBits - frameBits; startBit++) {
          // Checagem rapida dos 16 bits de sincronismo 0xA55A = 10100101 01011010
          let syncWord = 0;
          for (let b = 0; b < 16; b++) {
            const idx = Math.round(phaseOff + (startBit + b) * spb);
            syncWord = (syncWord << 1) | (softBits[idx] >= 0 ? 1 : 0);
          }
          if (syncWord !== 0xA55A) continue;

          candidate[0] = SYNC_0;
          candidate[1] = SYNC_1;
          for (let byteIdx = 2; byteIdx < FRAME_BYTES; byteIdx++) {
            let val = 0;
            const baseB = startBit + byteIdx * 8;
            for (let bit = 0; bit < 8; bit++) {
              const idx = Math.round(phaseOff + (baseB + bit) * spb);
              val = (val << 1) | (softBits[idx] >= 0 ? 1 : 0);
            }
            candidate[byteIdx] = val;
          }
          const decoded = decodeFrame(candidate);
          if (decoded) return decoded;
        }
      }
      return null;
    }

    function detectBurstEnergy(pcmInput, sampleRate) {
      const samples = toFloat32Pcm(pcmInput);
      const sr = (typeof sampleRate === "number" && sampleRate >= 8000) ? sampleRate : 16000;
      if (!samples || samples.length < 64) return { isDigitalBurst: false, rms: 0 };
      let sumSq = 0;
      let peak = 0;
      let zc = 0;
      for (let i = 0; i < samples.length; i++) {
        const v = samples[i];
        const av = Math.abs(v);
        sumSq += v * v;
        if (av > peak) peak = av;
        if (i > 0 && ((samples[i - 1] >= 0 && v < 0) || (samples[i - 1] < 0 && v >= 0))) zc++;
      }
      const rms = Math.sqrt(sumSq / samples.length);
      if (rms < 0.015) return { isDigitalBurst: false, rms: rms };
      const crest = peak / (rms || 1e-6);
      const estHz = (zc * sr) / (2 * samples.length);
      const inAfskBand = estHz >= 950 && estHz <= 2550;
      return {
        isDigitalBurst: Boolean(inAfskBand && crest < 2.35),
        rms: rms,
        estHz: estHz,
        crest: crest
      };
    }

    function playAfskBurstToAudioOutput(frameBytes) {
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        const ctx = new AC();
        if (ctx.state === "suspended") ctx.resume().catch(function () {});
        const sr = ctx.sampleRate || 16000;
        const pcm = modulateAfsk(frameBytes, sr);
        const buf = ctx.createBuffer(1, pcm.length, sr);
        buf.getChannelData(0).set(pcm);
        const src = ctx.createBufferSource();
        const gain = ctx.createGain();
        gain.gain.value = 0.82;
        src.buffer = buf;
        src.connect(gain);
        gain.connect(ctx.destination);
        src.start();
        setTimeout(function () { try { ctx.close(); } catch (_) {} }, Math.ceil((pcm.length / sr) * 1000) + 160);
        return true;
      } catch (_) {
        return false;
      }
    }

    function drainTxQueue() {
      if (txTimer) { clearTimeout(txTimer); txTimer = null; }
      if (txQueue.length === 0) return;
      const now = Date.now();
      if (pttVoiceBusy || now < channelRxBusyUntil) {
        txTimer = setTimeout(drainTxQueue, 220);
        return;
      }
      const next = txQueue.shift();
      if (!next) return;
      stats.txFrames++;
      if (next.isRelay) stats.relaysSent++;
      playAfskBurstToAudioOutput(next.bytes);
      if (window.AzRuntime && window.AzRuntime.events) {
        window.AzRuntime.events.emit("mesh:packet_tx", { packet: next.meta, isRelay: Boolean(next.isRelay), durationMs: 200 });
      }
      if (txQueue.length > 0) {
        txTimer = setTimeout(drainTxQueue, 280);
      }
    }

    function scheduleTxBytes(bytes, meta, delayMs, isRelay) {
      const wait = Math.max(0, Number(delayMs) || 0);
      setTimeout(function () {
        txQueue.push({ bytes: bytes, meta: meta || null, isRelay: Boolean(isRelay) });
        drainTxQueue();
      }, wait);
    }

    function transmitPacket(pkt, opts) {
      const options = opts || {};
      const base = Object.assign({}, pkt || {});
      if (typeof base.ttl !== "number") base.ttl = DEFAULT_TTL;
      if (!base.senderHash) {
        const sid = base.senderId || base.uid || (window.AzTac && window.AzTac.tac && window.AzTac.tac.myId) || "LOCAL";
        base.senderHash = hash16(sid);
        mySenderHash = base.senderHash;
      }
      const bytes = encodeFrame(base);
      const decoded = decodeFrame(bytes);
      if (decoded) {
        pruneSeen(Date.now());
        seenMap.set(decoded.dedupKey, { seenAt: Date.now(), relayed: true, own: true });
      }
      if (!options.encodeOnly) {
        scheduleTxBytes(bytes, decoded || base, options.delayMs || 0, false);
      }
      return { ok: true, bytes: bytes, packet: decoded, durationMs: 200 };
    }

    function ingestRxFrame(bytesOrPacket, opts) {
      const options = opts || {};
      const now = Date.now();
      channelRxBusyUntil = now + 240;
      const pkt = (bytesOrPacket && bytesOrPacket.valid && bytesOrPacket.dedupKey)
        ? bytesOrPacket
        : decodeFrame(bytesOrPacket);
      if (!pkt) return { ok: false, reason: "invalid_crc_or_sync" };

      stats.rxFrames++;
      pruneSeen(now);
      if (seenMap.has(pkt.dedupKey)) {
        stats.duplicatesDropped++;
        return { ok: true, duplicate: true, packet: pkt };
      }

      const isSelf = mySenderHash > 0 && pkt.senderHash === mySenderHash;
      const entry = { seenAt: now, relayed: isSelf, own: isSelf };
      seenMap.set(pkt.dedupKey, entry);

      packetListeners.forEach(function (fn) {
        try { fn(pkt); } catch (_) {}
      });
      if (window.AzRuntime && window.AzRuntime.events) {
        window.AzRuntime.events.emit("mesh:packet_rx", pkt);
      }

      // Salto Mesh TTL: se ttl > 0 e ainda nao retransmitido, reenvia com ttl - 1 apos jitter 150-450ms
      let relayScheduled = false;
      let jitterMs = 0;
      if (!isSelf && !options.disableRelay && pkt.ttl > 0 && !entry.relayed) {
        entry.relayed = true;
        const relayPkt = Object.assign({}, pkt, {
          ttl: pkt.ttl - 1,
          ts: pkt.ts,
          seq: pkt.seq,
          senderHash: pkt.senderHash
        });
        const relayBytes = encodeFrame(relayPkt);
        jitterMs = RELAY_JITTER_MIN_MS + Math.floor(Math.random() * (RELAY_JITTER_MAX_MS - RELAY_JITTER_MIN_MS + 1));
        stats.relaysScheduled++;
        relayScheduled = true;
        scheduleTxBytes(relayBytes, relayPkt, jitterMs, true);
      }

      return { ok: true, duplicate: false, relayed: relayScheduled, jitterMs: jitterMs, packet: pkt };
    }

    function ingestPcmBurst(pcmInput, sampleRate) {
      const pkt = demodulateAfsk(pcmInput, sampleRate || 16000);
      if (!pkt) return { ok: false, reason: "no_afsk_frame" };
      return ingestRxFrame(pkt);
    }

    function setPttVoiceBusy(active) {
      pttVoiceBusy = Boolean(active);
      if (!pttVoiceBusy && txQueue.length > 0) {
        drainTxQueue();
      }
    }

    function queuePostPttPositionBurst(posPayload) {
      if (!posPayload || !Number.isFinite(Number(posPayload.lat)) || !Number.isFinite(Number(posPayload.lng))) return false;
      return transmitPacket(Object.assign({ eventType: "POS", ttl: DEFAULT_TTL }, posPayload), { delayMs: 180 });
    }

    const codecApi = {
      DEFAULT_TTL: DEFAULT_TTL,
      FRAME_BYTES: FRAME_BYTES,
      EVENT_TYPES: Object.assign({}, EVENT_TO_CODE),
      hash16: hash16,
      encodeFrame: encodeFrame,
      decodeFrame: decodeFrame,
      modulateAfsk: modulateAfsk,
      demodulateAfsk: demodulateAfsk,
      detectBurstEnergy: detectBurstEnergy,
      transmitPacket: transmitPacket,
      ingestRxFrame: ingestRxFrame,
      ingestPcmBurst: ingestPcmBurst,
      setPttVoiceBusy: setPttVoiceBusy,
      queuePostPttPositionBurst: queuePostPttPositionBurst,
      onPacket: function (fn) {
        if (typeof fn !== "function") return function () {};
        packetListeners.add(fn);
        return function () { packetListeners.delete(fn); };
      },
      setLocalIdentity: function (senderId) {
        mySenderHash = hash16(senderId);
        return mySenderHash;
      },
      clearSeenCache: function () { seenMap.clear(); },
      getStats: function () { return Object.assign({}, stats, { queueDepth: txQueue.length, pttVoiceBusy: pttVoiceBusy }); }
    };

    window.AzMeshCodec = codecApi;
    if (window.AzRuntime && window.AzRuntime.nexos && typeof window.AzRuntime.nexos.registerAdapter === "function") {
      window.AzRuntime.nexos.registerAdapter("radio-aprs-k1", codecApi);
    }
  })();
})();
