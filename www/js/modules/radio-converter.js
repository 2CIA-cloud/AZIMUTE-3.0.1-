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
})();
