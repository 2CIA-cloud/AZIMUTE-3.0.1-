/* AZIMUTE v3.1.0 — www/js/modules/app-updater.js
 * Verificador e instalador interno de atualizacoes do APK e cache web via version.json + sw.js.
 */
(function (global) {
  "use strict";

  const LOCAL_CACHE_NAME = "azimute-app-shell-v7.99-73";
  const LOCAL_VERSION = {
    versionName: "3.1.0",
    versionCode: 3,
    releaseDate: "2026-12-30",
    apkUrl: "https://github.com/2CIA-cloud/AZIMUTE-3.0.1-/releases/latest/download/app-release.apk"
  };

  const REMOTE_VERSION_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/data/version.json";
  const REMOTE_SW_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/sw.js";
  const LAST_CHECK_LS_KEY = "az_app_updater_last_check_v1";
  const FETCH_TIMEOUT_MS = 8000;

  let checking = false;
  let downloading = false;
  let installedInfo = {
    versionName: LOCAL_VERSION.versionName,
    versionCode: LOCAL_VERSION.versionCode,
    canInstallPackages: true
  };
  let lastUpdateInfo = null;
  let progressListenerBound = false;

  function getNativePlugin() {
    return global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative
      ? global.Capacitor.Plugins.AzimuteNative
      : null;
  }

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

  function formatMb(bytes) {
    const b = Number(bytes);
    if (!Number.isFinite(b) || b <= 0) return "--";
    return (b / (1024 * 1024)).toFixed(1) + " MB";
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

  function parseCacheVerNum(cacheName) {
    const m = String(cacheName || "").match(/v(\d+)(?:\.(\d+))?(?:-(\d+))?/i);
    if (!m) return 0;
    return Number(m[1]) * 1000000 + Number(m[2] || 0) * 1000 + Number(m[3] || 0);
  }

  async function hydrateInstalledVersion() {
    const plug = getNativePlugin();
    if (plug && typeof plug.getInstalledAppVersion === "function") {
      try {
        const res = await plug.getInstalledAppVersion();
        if (res && Number.isFinite(Number(res.versionCode))) {
          installedInfo = {
            versionName: String(res.versionName || LOCAL_VERSION.versionName),
            versionCode: Number(res.versionCode),
            canInstallPackages: res.canInstallPackages !== false
          };
        }
      } catch (_) {}
    }
    return installedInfo;
  }

  function bindProgressListener() {
    if (progressListenerBound) return;
    const plug = getNativePlugin();
    if (!plug || typeof plug.addListener !== "function") return;
    progressListenerBound = true;
    try {
      plug.addListener("apkDownloadProgress", function (ev) {
        if (!ev) return;
        if (ev.status === "downloading") {
          downloading = true;
          renderDownloadProgress(ev.bytesDownloaded || 0, ev.totalBytes || 0, ev.percent || 0);
        } else if (ev.status === "cancelled" || ev.status === "error" || ev.status === "needs_permission" || ev.status === "downloaded") {
          downloading = false;
        }
      });
    } catch (_) {}
  }

  function renderDownloadProgress(downloaded, total, percent) {
    const statusBox = document.getElementById("azUpdaterStatusBox");
    if (!statusBox) return;
    const pct = Math.max(0, Math.min(100, Number(percent) || 0));
    const sizeText = total > 0
      ? (formatMb(downloaded) + " / " + formatMb(total))
      : (formatMb(downloaded) + " baixados");
    statusBox.classList.remove("hidden");
    statusBox.innerHTML = [
      '<div style="font-size:13px;color:#C5A869;font-weight:700;">Baixando atualização (' + pct + '%)</div>',
      '<div style="font-size:12px;color:#A8A8A8;margin-top:4px;">' + escapeHtml(sizeText) + '</div>',
      '<div style="width:100%;height:8px;background:#161616;border-radius:6px;overflow:hidden;margin-top:8px;border:1px solid rgba(255,255,255,0.08);">',
      '  <div style="width:' + pct + '%;height:100%;background:#C5A869;transition:width 0.15s linear;"></div>',
      '</div>',
      '<div style="margin-top:10px;display:flex;gap:8px;">',
      '  <button type="button" id="azUpdaterCancelBtn" style="min-height:40px;padding:8px 14px;border-radius:10px;background:#161616;color:#C95B5B;border:1px solid rgba(255,255,255,0.08);font-weight:700;font-size:12px;cursor:pointer;">Cancelar</button>',
      '</div>'
    ].join("");
    const cancelBtn = document.getElementById("azUpdaterCancelBtn");
    if (cancelBtn) {
      cancelBtn.addEventListener("click", function () {
        const plug = getNativePlugin();
        if (plug && typeof plug.cancelApkDownload === "function") {
          plug.cancelApkDownload().catch(function () {});
        }
      });
    }
  }

  function renderStatus(state) {
    const installedEl = document.getElementById("azUpdaterInstalledText");
    const lastCheckEl = document.getElementById("azUpdaterLastCheckText");
    const statusBox = document.getElementById("azUpdaterStatusBox");
    const btnEl = document.getElementById("azCfgCheckUpdateBtn");

    if (installedEl) {
      installedEl.textContent = installedInfo.versionName + " • build " + installedInfo.versionCode;
    }
    if (lastCheckEl) {
      lastCheckEl.textContent = formatLastCheck(getLastCheckTs());
    }
    if (btnEl) {
      btnEl.disabled = Boolean(checking || downloading);
      btnEl.textContent = checking ? "Verificando..." : "Verificar atualização";
    }
    if (!statusBox || !state) return;

    if (state.kind === "up_to_date") {
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = '<div style="font-size:13px;color:#4ADE80;font-weight:600;">Você já está na versão mais recente ('
        + escapeHtml(installedInfo.versionName) + " • build " + installedInfo.versionCode + ").</div>";
    } else if (state.kind === "available") {
      lastUpdateInfo = state;
      const dlUrl = state.apkUrl || LOCAL_VERSION.apkUrl;
      const notesHtml = state.notes
        ? '<div style="font-size:12px;color:#D1D5DB;margin-top:4px;line-height:1.45;">' + escapeHtml(state.notes) + "</div>"
        : "";
      const buildLabel = state.remoteCache
        ? (escapeHtml(state.versionName) + " (" + escapeHtml(state.remoteCache.replace("azimute-app-shell-", "")) + ")")
        : (escapeHtml(state.versionName) + " (build " + escapeHtml(state.versionCode) + ")");
      const hasNativeDl = Boolean(getNativePlugin() && typeof getNativePlugin().downloadAndInstallApk === "function");
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = [
        '<div style="font-size:13px;color:#C5A869;font-weight:700;">Nova versão disponível: ' + buildLabel + "</div>",
        notesHtml,
        '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;">',
        hasNativeDl
          ? ('  <button type="button" id="azUpdaterNativeDlBtn" style="min-height:42px;padding:10px 16px;border-radius:10px;background:#C5A869;color:#0D0D0D;font-weight:700;font-size:13px;cursor:pointer;">Baixar e Instalar</button>')
          : ('  <a href="' + escapeHtml(dlUrl) + '" target="_blank" rel="noopener noreferrer" id="azUpdaterDownloadBtn" '
            + 'style="display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:10px 16px;border-radius:10px;'
            + 'background:#C5A869;color:#0D0D0D;font-weight:700;font-size:13px;text-decoration:none;cursor:pointer;">Baixar e Instalar</a>'),
        '  <button type="button" id="azUpdaterReloadBtn" onclick="window.location.reload(true)" '
          + 'style="min-height:42px;padding:10px 14px;border-radius:10px;background:#161616;color:#F5F5F5;border:1px solid rgba(255,255,255,0.08);font-weight:600;font-size:13px;cursor:pointer;">Atualizar tela</button>',
        "</div>"
      ].join("");

      const natBtn = document.getElementById("azUpdaterNativeDlBtn");
      if (natBtn) {
        natBtn.addEventListener("click", function () {
          startNativeApkDownload(dlUrl, state.versionCode);
        });
      }
    } else if (state.kind === "needs_permission") {
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = [
        '<div style="font-size:13px;color:#C5A869;font-weight:700;">APK baixado (' + escapeHtml(formatMb(state.bytesDownloaded)) + ')</div>',
        '<div style="font-size:12px;color:#A8A8A8;margin-top:4px;">Autorize o AZIMUTE a instalar aplicativos desconhecidos e toque em Instalar agora.</div>',
        '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;">',
        '  <button type="button" id="azUpdaterOpenPermBtn" style="min-height:40px;padding:8px 14px;border-radius:10px;background:#C5A869;color:#0D0D0D;font-weight:700;font-size:12px;cursor:pointer;">Autorizar instalação</button>',
        '  <button type="button" id="azUpdaterInstallNowBtn" style="min-height:40px;padding:8px 14px;border-radius:10px;background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);font-weight:700;font-size:12px;cursor:pointer;">Instalar agora</button>',
        '</div>'
      ].join("");
      const permBtn = document.getElementById("azUpdaterOpenPermBtn");
      const instBtn = document.getElementById("azUpdaterInstallNowBtn");
      if (permBtn) {
        permBtn.addEventListener("click", function () {
          const plug = getNativePlugin();
          if (plug && typeof plug.openInstallUnknownAppsSettings === "function") {
            plug.openInstallUnknownAppsSettings().catch(function () {});
          }
        });
      }
      if (instBtn) {
        instBtn.addEventListener("click", async function () {
          const plug = getNativePlugin();
          if (!plug || typeof plug.installDownloadedApk !== "function") return;
          const r = await plug.installDownloadedApk();
          if (r && r.needsPermission) {
            renderStatus({ kind: "needs_permission", bytesDownloaded: state.bytesDownloaded });
          }
        });
      }
    } else if (state.kind === "dl_error") {
      const dlUrl = (lastUpdateInfo && lastUpdateInfo.apkUrl) || LOCAL_VERSION.apkUrl;
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = [
        '<div style="font-size:13px;color:#C95B5B;font-weight:700;">Falha ao baixar atualização: ' + escapeHtml(state.reason || "conexão instável") + '</div>',
        '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;">',
        '  <button type="button" id="azUpdaterRetryDlBtn" style="min-height:40px;padding:8px 14px;border-radius:10px;background:#C5A869;color:#0D0D0D;font-weight:700;font-size:12px;cursor:pointer;">Tentar novamente</button>',
        '  <a href="' + escapeHtml(dlUrl) + '" target="_blank" rel="noopener noreferrer" style="display:inline-flex;align-items:center;min-height:40px;padding:8px 14px;border-radius:10px;background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);font-weight:600;font-size:12px;text-decoration:none;">Abrir no navegador</a>',
        '</div>'
      ].join("");
      const retryBtn = document.getElementById("azUpdaterRetryDlBtn");
      if (retryBtn) {
        retryBtn.addEventListener("click", function () {
          startNativeApkDownload(dlUrl, lastUpdateInfo ? lastUpdateInfo.versionCode : 0);
        });
      }
    } else if (state.kind === "error") {
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = '<div style="font-size:13px;color:#9CA3AF;">Sem conexão para verificar agora.</div>';
    }
  }

  async function startNativeApkDownload(url, expectedVersionCode) {
    const plug = getNativePlugin();
    if (!plug || typeof plug.downloadAndInstallApk !== "function") return;
    bindProgressListener();
    downloading = true;
    renderDownloadProgress(0, 0, 0);
    try {
      const res = await plug.downloadAndInstallApk({
        url: url,
        expectedVersionCode: Number(expectedVersionCode) || 0
      });
      downloading = false;
      if (res && res.reason === "already_installed") {
        await hydrateInstalledVersion();
        renderStatus({ kind: "up_to_date" });
        return;
      }
      if (res && res.cancelled) {
        if (lastUpdateInfo) renderStatus(lastUpdateInfo);
        else renderStatus({ kind: "up_to_date" });
        return;
      }
      if (res && res.needsPermission) {
        renderStatus({ kind: "needs_permission", bytesDownloaded: res.bytesDownloaded || 0 });
        return;
      }
      if (!res || !res.ok) {
        renderStatus({ kind: "dl_error", reason: (res && res.reason) || "erro desconhecido" });
      }
    } catch (err) {
      downloading = false;
      renderStatus({ kind: "dl_error", reason: (err && err.message) || "falha de rede" });
    }
  }

  async function fetchWithTimeout(url, signal) {
    return fetch(url, { cache: "no-store", signal: signal });
  }

  async function checkForUpdate() {
    if (checking || downloading) return { ok: false, reason: "busy" };
    checking = true;
    await hydrateInstalledVersion();
    renderStatus();

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(function () {
      try { controller.abort(); } catch (_) {}
    }, FETCH_TIMEOUT_MS) : null;

    try {
      const bust = "?t=" + Date.now();
      const [verResp, swResp] = await Promise.all([
        fetchWithTimeout(REMOTE_VERSION_URL + bust, controller ? controller.signal : undefined),
        fetchWithTimeout(REMOTE_SW_URL + bust, controller ? controller.signal : undefined).catch(function () { return null; })
      ]);

      let data = null;
      if (verResp && verResp.ok) {
        data = await verResp.json();
      }
      let remoteCache = "";
      if (swResp && swResp.ok) {
        const swTxt = await swResp.text();
        const m = swTxt.match(/CACHE_NAME\s*=\s*['"]([^'"]+)['"]/);
        if (m && m[1]) remoteCache = m[1].trim();
      }

      if (!data && !remoteCache) {
        throw new Error("no_remote_metadata");
      }

      saveLastCheckTs(Date.now());
      const remoteCode = data && Number.isFinite(Number(data.versionCode)) ? Number(data.versionCode) : installedInfo.versionCode;
      const remoteName = String((data && data.versionName) || installedInfo.versionName);
      const isNewerCode = remoteCode > installedInfo.versionCode;
      const isNewerSw = Boolean(remoteCache && remoteCache !== LOCAL_CACHE_NAME && parseCacheVerNum(remoteCache) > parseCacheVerNum(LOCAL_CACHE_NAME));

      checking = false;
      if (isNewerCode || isNewerSw) {
        const updateInfo = {
          kind: "available",
          versionName: remoteName,
          versionCode: remoteCode,
          remoteCache: isNewerSw ? remoteCache : "",
          releaseDate: String((data && data.releaseDate) || ""),
          apkUrl: String((data && data.apkUrl) || LOCAL_VERSION.apkUrl),
          notes: String((data && data.notes) || "Nova compilação disponível no repositório.")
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

  async function bindSettingsUi() {
    await hydrateInstalledVersion();
    bindProgressListener();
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
    LOCAL_CACHE_NAME: LOCAL_CACHE_NAME,
    LOCAL_VERSION: Object.assign({}, LOCAL_VERSION),
    REMOTE_VERSION_URL: REMOTE_VERSION_URL,
    REMOTE_SW_URL: REMOTE_SW_URL,
    parseCacheVerNum: parseCacheVerNum,
    checkForUpdate: checkForUpdate,
    startNativeApkDownload: startNativeApkDownload,
    bindSettingsUi: bindSettingsUi
  };
})(typeof window !== "undefined" ? window : globalThis);
