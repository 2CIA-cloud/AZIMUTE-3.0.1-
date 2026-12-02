/* AZIMUTE — js/modules/perf-ui.js (Modo Performance GPU sem blur + sincronização lazy com Configurações) */
(function () {
  "use strict";
  // ==================== MODO PERFORMANCE (SEM BLUR + GPU DPR/QUALIDADE) ====================
  (function initPerfNoBlurMode() {
    const PERF_KEY = "az_perf_noblur_v1";
    let enabled = true;
    try {
      const saved = localStorage.getItem(PERF_KEY);
      if (saved === "false") enabled = false;
    } catch (_) {}

    function applyPerfClass(on) {
      const flag = Boolean(on);
      if (document.body) {
        document.body.classList.toggle("az-perf-noblur", flag);
        document.body.classList.remove("az-map-interacting");
      }
      document.documentElement.dataset.azPerfNoBlur = flag ? "1" : "0";
    }

    function syncPerfUi() {
      try {
        const saved = localStorage.getItem(PERF_KEY);
        enabled = saved !== "false";
      } catch (_) {}
      applyPerfClass(enabled);
      const chk = document.getElementById("azPerfNoBlurChk");
      if (chk && chk.checked !== enabled) {
        chk.checked = enabled;
      }
      return enabled;
    }

    function setPerfNoBlur(on, syncMapQuality) {
      enabled = Boolean(on);
      try { localStorage.setItem(PERF_KEY, enabled ? "true" : "false"); } catch (_) {}
      applyPerfClass(enabled);
      const chk = document.getElementById("azPerfNoBlurChk");
      if (chk && chk.checked !== enabled) {
        chk.checked = enabled;
      }
      if (syncMapQuality && typeof window.azSetMapQualityMode === "function") {
        try {
          window.azSetMapQualityMode(enabled ? "eco" : "high");
        } catch (_) {}
      }
      if (window.AzRuntime && window.AzRuntime.events) {
        try { window.AzRuntime.events.emit("perf:noblur_changed", { enabled }); } catch (_) {}
      }
      return enabled;
    }

    applyPerfClass(enabled);

    document.addEventListener("change", function (ev) {
      const t = ev && ev.target;
      if (t && t.id === "azPerfNoBlurChk") {
        setPerfNoBlur(Boolean(t.checked), true);
      }
    });

    window.azOnPerfNoBlurToggle = function (checked) {
      return setPerfNoBlur(Boolean(checked), true);
    };
    window.azSyncPerfUi = syncPerfUi;
    syncPerfUi();
  })();
})();
