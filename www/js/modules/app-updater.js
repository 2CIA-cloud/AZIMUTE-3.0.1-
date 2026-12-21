/* AZIMUTE v3.1.0 — www/js/modules/app-updater.js
 * Verificador interno de atualizações do APK via version.json + GitHub Releases.
 */
(function (global) {
  "use strict";

  const LOCAL_VERSION = {
    versionName: "3.1.0",
    versionCode: 3,
    releaseDate: "2026-12-21",
    apkUrl: "https://github.com/2CIA-cloud/AZIMUTE-3.0.1-/releases/latest/download/app-release.apk"
  };

  const REMOTE_VERSION_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/data/version.json";
  const LAST_CHECK_LS_KEY = "az_app_updater_last_check_v1";
  const FETCH_TIMEOUT_MS = 6000;

  let checking = false;

  function formatLastCheck(ts) {
    if (!ts || !Number.isFinite(Number(ts))) return "Ainda não verificado";
    try {
      const d = new Date(Number(ts));
      if (Number.isNaN(d.getTime())) return "Ainda não verificado";
      const pad = function (n) { return n < 10 ? "0" + n : String(n); };
      return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + "/" + d.getFullYear()
        + " às " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    } catch (_) {
      return "Ainda não verificado";
    }
  }

  function getLastCheckTs() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(LAST_CHECK_LS_KEY);
      return raw ? Number(raw) : 0;
    } catch (_) {
      return 0;
    }
  }

  function saveLastCheckTs(ts) {
    try {
      if (global.localStorage) {
        global.localStorage.setItem(LAST_CHECK_LS_KEY, String(ts));
      }
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderStatus(state) {
    const installedEl = document.getElementById("azUpdaterInstalledText");
    const lastCheckEl = document.getElementById("azUpdaterLastCheckText");
    const statusBox = document.getElementById("azUpdaterStatusBox");
    const btnEl = document.getElementById("azCfgCheckUpdateBtn");

    if (installedEl) {
      installedEl.textContent = LOCAL_VERSION.versionName + " • build " + LOCAL_VERSION.versionCode;
    }
    if (lastCheckEl) {
      lastCheckEl.textContent = formatLastCheck(getLastCheckTs());
    }
    if (btnEl) {
      btnEl.disabled = Boolean(checking);
      btnEl.textContent = checking ? "Verificando..." : "Verificar atualização";
    }
    if (!statusBox || !state) return;

    if (state.kind === "up_to_date") {
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = '<div style="font-size:13px;color:#4ADE80;font-weight:600;">Você já está na versão mais recente ('
        + escapeHtml(LOCAL_VERSION.versionName) + " • build " + LOCAL_VERSION.versionCode + ").</div>";
    } else if (state.kind === "available") {
      const dlUrl = state.apkUrl || LOCAL_VERSION.apkUrl;
      const notesHtml = state.notes
        ? '<div style="font-size:12px;color:#D1D5DB;margin-top:4px;line-height:1.45;">' + escapeHtml(state.notes) + "</div>"
        : "";
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = [
        '<div style="font-size:13px;color:#C5A869;font-weight:700;">Nova versão disponível: '
          + escapeHtml(state.versionName) + " (build " + escapeHtml(state.versionCode) + ")</div>",
        notesHtml,
        '<div style="margin-top:10px;">',
        '  <a href="' + escapeHtml(dlUrl) + '" target="_blank" rel="noopener noreferrer" id="azUpdaterDownloadBtn" '
          + 'style="display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:10px 16px;border-radius:10px;'
          + 'background:#C5A869;color:#0D0D0D;font-weight:700;font-size:13px;text-decoration:none;cursor:pointer;">Baixar e Instalar</a>',
        "</div>"
      ].join("");
    } else if (state.kind === "error") {
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = '<div style="font-size:13px;color:#9CA3AF;">Sem conexão para verificar agora.</div>';
    }
  }

  async function checkForUpdate() {
    if (checking) return { ok: false, reason: "busy" };
    checking = true;
    renderStatus();

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(function () {
      try { controller.abort(); } catch (_) {}
    }, FETCH_TIMEOUT_MS) : null;

    try {
      const url = REMOTE_VERSION_URL + "?t=" + Date.now();
      const resp = await fetch(url, {
        cache: "no-store",
        signal: controller ? controller.signal : undefined
      });
      if (!resp || !resp.ok) {
        throw new Error("http_" + (resp ? resp.status : "0"));
      }
      const data = await resp.json();
      if (!data || !Number.isFinite(Number(data.versionCode))) {
        throw new Error("invalid_version_json");
      }

      const now = Date.now();
      saveLastCheckTs(now);
      const remoteCode = Number(data.versionCode);
      const remoteName = String(data.versionName || LOCAL_VERSION.versionName);

      checking = false;
      if (remoteCode > LOCAL_VERSION.versionCode) {
        const updateInfo = {
          kind: "available",
          versionName: remoteName,
          versionCode: remoteCode,
          releaseDate: String(data.releaseDate || ""),
          apkUrl: String(data.apkUrl || LOCAL_VERSION.apkUrl),
          notes: String(data.notes || "")
        };
        renderStatus(updateInfo);
        return { ok: true, updateAvailable: true, remote: updateInfo };
      }

      renderStatus({ kind: "up_to_date" });
      return { ok: true, updateAvailable: false };
    } catch (_) {
      checking = false;
      renderStatus({ kind: "error" });
      return { ok: false, reason: "offline_or_error" };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function bindSettingsUi() {
    renderStatus();
    const btn = document.getElementById("azCfgCheckUpdateBtn");
    if (btn && !btn.dataset.azUpdaterBound) {
      btn.dataset.azUpdaterBound = "1";
      btn.addEventListener("click", function () {
        checkForUpdate();
      });
    }
  }

  global.AzAppUpdater = {
    LOCAL_VERSION: Object.assign({}, LOCAL_VERSION),
    REMOTE_VERSION_URL: REMOTE_VERSION_URL,
    checkForUpdate: checkForUpdate,
    bindSettingsUi: bindSettingsUi
  };
})(typeof window !== "undefined" ? window : globalThis);
