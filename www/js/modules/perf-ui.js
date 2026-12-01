/* AZIMUTE — js/modules/perf-ui.js (Modo Performance GPU sem blur e suspensão de transições no arraste) */
(function () {
  "use strict";
  // ==================== MODO PERFORMANCE (SEM BLUR) + SUSPENSÃO DE TRANSIÇÃO NO ARRASTE ====================
  (function initPerfNoBlurMode() {
    const PERF_KEY = "az_perf_noblur_v1";
    let enabled = true;
    try {
      const saved = localStorage.getItem(PERF_KEY);
      if (saved === "false") enabled = false;
    } catch (_) {}

    function applyPerfClass(on) {
      document.body.classList.toggle("az-perf-noblur", Boolean(on));
    }
    applyPerfClass(enabled);

    const chk = document.getElementById("azPerfNoBlurChk");
    if (chk) {
      chk.checked = enabled;
      chk.addEventListener("change", function () {
        enabled = Boolean(this.checked);
        try { localStorage.setItem(PERF_KEY, enabled ? "true" : "false"); } catch (_) {}
        applyPerfClass(enabled);
      });
    }

    function wireMapDragPerf(map) {
      if (!map || map._azPerfBound || typeof map.on !== "function") return;
      map._azPerfBound = true;
      const onStart = function () { document.body.classList.add("az-map-interacting"); };
      const onEnd = function () { document.body.classList.remove("az-map-interacting"); };
      map.on("dragstart", onStart);
      map.on("rotatestart", onStart);
      map.on("movestart", onStart);
      map.on("dragend", onEnd);
      map.on("rotateend", onEnd);
      map.on("moveend", onEnd);
    }
    ((window.AzTac && window.AzTac.tac && window.AzTac.tac.maps) || []).forEach(wireMapDragPerf);
    setInterval(function () {
      if (typeof document !== "undefined" && document.hidden) return;
      ((window.AzTac && window.AzTac.tac && window.AzTac.tac.maps) || []).forEach(wireMapDragPerf);
    }, 6000);
  })();
})();
