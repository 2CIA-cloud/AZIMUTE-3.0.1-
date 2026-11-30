/* AZIMUTE v3.0.1 — www/js/ui/mission-modes.js
 * Controla Modos de Missão (Patrulha / Tático / AERO) + Barra QTH com selo de confiança.
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "az_mission_mode_v1";
  const VALID_MODES = ["patrol", "tactical", "aero"];
  const rt = global.AzRuntime;
  const contracts = global.AzContracts;

  let currentMode = "tactical";
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && VALID_MODES.includes(saved)) currentMode = saved;
  } catch (_) {}

  function applyMissionMode(mode, silent) {
    const next = VALID_MODES.includes(mode) ? mode : "tactical";
    currentMode = next;

    if (typeof document !== "undefined" && document.body) {
      VALID_MODES.forEach(function (m) {
        document.body.classList.remove("az-mission-" + m);
      });
      document.body.classList.add("az-mission-" + next);
    }

    document.querySelectorAll("#azMissionModeBar [data-mission-mode]").forEach(function (btn) {
      const isMatch = btn.getAttribute("data-mission-mode") === next;
      btn.classList.toggle("is-active", isMatch);
      btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
    });

    const aeroBtn = document.getElementById("azMissionAeroShortcutBtn");
    if (aeroBtn) {
      aeroBtn.style.display = next === "aero" ? "inline-flex" : "none";
    }

    try { localStorage.setItem(STORAGE_KEY, next); } catch (_) {}

    if (!silent && rt && rt.events) {
      const topic = contracts ? contracts.TOPICS.UI_MISSION_MODE : "ui:mission_mode";
      rt.events.emit(topic, { mode: next, ts: Date.now() });
    }
    return next;
  }

  function updateQthBadges(datum) {
    if (!datum || typeof datum !== "object") return;
    const val = datum.value && typeof datum.value === "object" ? datum.value : datum;
    const text = val.fullAddress || val.street || "Sincronizando QTH...";
    const conf = datum.confidence || val.numberKind || "fallback";

    const lineEl = document.getElementById("hudMapQthLine");
    if (lineEl) lineEl.textContent = text;

    const confLabel = conf === "exact"
      ? "NUMERAL EXATO"
      : (conf === "estimated" ? "NUMERAL EST." : "VIA / BAIRRO");

    ["hudQthConfidenceBadge", "hudMapQthConfBadge"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = confLabel;
      el.classList.remove("is-exact", "is-estimated", "is-fallback");
      el.classList.add("is-" + (conf === "exact" || conf === "estimated" ? conf : "fallback"));
      el.title = "Fonte: " + (datum.source || "local") + (datum.updatedAt ? " • " + new Date(datum.updatedAt).toLocaleTimeString("pt-BR") : "");
    });
  }

  function bindUi() {
    document.querySelectorAll("#azMissionModeBar [data-mission-mode]").forEach(function (btn) {
      if (btn._azModeBound) return;
      btn._azModeBound = true;
      btn.addEventListener("click", function () {
        applyMissionMode(btn.getAttribute("data-mission-mode"), false);
      });
    });

    const aeroBtn = document.getElementById("azMissionAeroShortcutBtn");
    if (aeroBtn && !aeroBtn._azBound) {
      aeroBtn._azBound = true;
      aeroBtn.addEventListener("click", function () {
        if (typeof global.azOpenDjiM3ePanel === "function") global.azOpenDjiM3ePanel();
      });
    }

    const lockOpenBtn = document.getElementById("azOpenLockQthDialogBtn");
    const lockDlg = document.getElementById("azLockQthDialog");
    const lockCloseBtn = document.getElementById("azLockQthCloseBtn");
    const lockToggleBtn = document.getElementById("azLockQthToggleServiceBtn");
    if (lockOpenBtn && lockDlg && !lockOpenBtn._azBound) {
      lockOpenBtn._azBound = true;
      lockOpenBtn.addEventListener("click", function () {
        if (global.AzNexos && global.AzNexos.native) {
          global.AzNexos.native.updateLockScreenQth(global.AzNexos.native.getLastLockQth());
        }
        if (typeof lockDlg.showModal === "function") {
          if (!lockDlg.open) lockDlg.showModal();
        } else {
          lockDlg.setAttribute("open", "open");
        }
      });
    }
    if (lockCloseBtn && lockDlg && !lockCloseBtn._azBound) {
      lockCloseBtn._azBound = true;
      lockCloseBtn.addEventListener("click", function () {
        if (typeof lockDlg.close === "function") lockDlg.close();
        else lockDlg.removeAttribute("open");
      });
    }
    if (lockToggleBtn && !lockToggleBtn._azBound) {
      lockToggleBtn._azBound = true;
      lockToggleBtn.addEventListener("click", async function () {
        const nat = global.AzNexos && global.AzNexos.native;
        if (!nat) return;
        const nextEnable = !nat.isLockQthEnabled();
        if (nextEnable) await nat.startQthService();
        else await nat.stopQthService();
        lockToggleBtn.textContent = nat.isLockQthEnabled() ? "DESATIVAR TELA BLOQUEADA" : "ATIVAR NA TELA BLOQUEADA";
      });
    }

    const pinQrBtn = document.getElementById("azSharePinQrBtn");
    if (pinQrBtn && !pinQrBtn._azBound) {
      pinQrBtn._azBound = true;
      pinQrBtn.addEventListener("click", function () {
        if (global.AzQrSync && typeof global.AzQrSync.openShareModal === "function") {
          global.AzQrSync.openShareModal();
        }
      });
    }

    global.azOpenSimulator = function () {
      window.location.href = "./sim/simulador.html";
    };

    applyMissionMode(currentMode, true);
  }

  if (rt && rt.events) {
    const qthTopic = contracts ? contracts.TOPICS.NEXO_QTH_UPDATED : "nexo:qth_updated";
    rt.events.on(qthTopic, updateQthBadges);
  }

  global.azSetMissionMode = applyMissionMode;
  global.azGetMissionMode = function () { return currentMode; };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(window);
