/* AZIMUTE — www/js/modules/app-updater.js
 * Verificador e instalador interno de atualizacoes do APK e cache web via version.json + changelog.json + sw.js.
 */
(function (global) {
  "use strict";

  const LOCAL_VERSION_URL = "./data/version.json";
  const LOCAL_CHANGELOG_URL = "./data/changelog.json";
  const LOCAL_CACHE_NAME = "azimute-app-shell-v7.99-78";
  const LOCAL_VERSION = {
    versionName: "v3.2.0",
    versionCode: 4,
    releaseDate: "2026-12-30",
    apkUrl: "https://github.com/2CIA-cloud/AZIMUTE-3.0.1-/releases/latest/download/app-release.apk"
  };

  const REMOTE_VERSION_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/data/version.json";
  const REMOTE_CHANGELOG_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/data/changelog.json";
  const REMOTE_SW_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/sw.js";
  const LAST_CHECK_LS_KEY = "az_app_updater_last_check_v1";
  const LAST_SEEN_CHANGELOG_KEY = "az_last_seen_changelog_ver_v1";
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

  function parseSemverParts(v) {
    const clean = String(v || "").trim().replace(/^v/i, "");
    const m = clean.match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?/);
    if (!m) return [0, 0, 0];
    return [Number(m[1] || 0), Number(m[2] || 0), Number(m[3] || 0)];
  }

  function compareSemver(a, b) {
    const pa = parseSemverParts(a);
    const pb = parseSemverParts(b);
    for (let i = 0; i < 3; i++) {
      if (pa[i] !== pb[i]) return pa[i] > pb[i] ? 1 : -1;
    }
    return 0;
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

  async function loadLocalManifest() {
    try {
      const r = await fetch(LOCAL_VERSION_URL, { cache: "no-store" });
      if (r && r.ok) {
        const j = await r.json();
        if (j && j.versionName) {
          LOCAL_VERSION.versionName = String(j.versionName);
          if (Number.isFinite(Number(j.versionCode))) LOCAL_VERSION.versionCode = Number(j.versionCode);
          if (j.apkUrl) LOCAL_VERSION.apkUrl = String(j.apkUrl);
        }
      }
    } catch (_) {}
    return LOCAL_VERSION;
  }

  async function loadChangelogEntries(preferRemote) {
    const urls = preferRemote ? [REMOTE_CHANGELOG_URL + "?t=" + Date.now(), LOCAL_CHANGELOG_URL] : [LOCAL_CHANGELOG_URL];
    for (let i = 0; i < urls.length; i++) {
      try {
        const r = await fetch(urls[i], { cache: "no-store" });
        if (r && r.ok) {
          const j = await r.json();
          if (j && Array.isArray(j.versoes)) return j.versoes;
        }
      } catch (_) {}
    }
    return [];
  }

  async function hydrateInstalledVersion() {
    await loadLocalManifest();
    installedInfo.versionName = LOCAL_VERSION.versionName;
    installedInfo.versionCode = LOCAL_VERSION.versionCode;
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

  function renderChangelogBulletsHtml(novidades, correcoes) {
    const nov = Array.isArray(novidades) ? novidades : [];
    const cor = Array.isArray(correcoes) ? correcoes : [];
    let html = "";
    if (nov.length) {
      html += '<div style="margin-top:8px;"><div style="font-size:12px;font-weight:800;color:#C5A869;">Novidades</div><ul style="margin:4px 0 0 16px;padding:0;font-size:12px;color:#F2F2F2;line-height:1.45;">'
        + nov.map(function (x) { return '<li>' + escapeHtml(x) + '</li>'; }).join("") + '</ul></div>';
    }
    if (cor.length) {
      html += '<div style="margin-top:8px;"><div style="font-size:12px;font-weight:800;color:#C5A869;">Correções</div><ul style="margin:4px 0 0 16px;padding:0;font-size:12px;color:#A8A8A8;line-height:1.45;">'
        + cor.map(function (x) { return '<li>' + escapeHtml(x) + '</li>'; }).join("") + '</ul></div>';
    }
    return html;
  }

  async function openChangelogModal() {
    if (typeof document === "undefined") return;
    const entries = await loadChangelogEntries(false);
    const old = document.getElementById("azChangelogHistoryModal");
    if (old && old.parentNode) old.parentNode.removeChild(old);

    const wrap = document.createElement("div");
    wrap.id = "azChangelogHistoryModal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:99997;background:rgba(0,0,0,0.82);display:flex;align-items:center;justify-content:center;padding:12px;";
    const listHtml = entries.length
      ? entries.map(function (v) {
        return '<div style="background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px;">'
          + '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:800;color:#C5A869;">'
          + '<span>' + escapeHtml(v.versionName) + ' (build ' + escapeHtml(v.versionCode) + ')</span>'
          + '<span style="color:#8A8A8A;font-size:12px;">' + escapeHtml(v.data || "") + '</span>'
          + '</div>'
          + renderChangelogBulletsHtml(v.novidades, v.correcoes)
          + '</div>';
      }).join("")
      : '<div style="font-size:12px;color:#A8A8A8;">Nenhum histórico encontrado.</div>';

    wrap.innerHTML = [
      '<div style="width:100%;max-width:540px;max-height:85vh;background:#0D0D0D;border:1px solid #C5A869;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;overflow:hidden;">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;">',
      '    <span style="font-size:14px;font-weight:800;color:#C5A869;">Histórico de Atualizações</span>',
      '    <button type="button" id="azChangelogCloseBtn" style="padding:6px 10px;border-radius:8px;background:#161616;color:#A8A8A8;font-size:12px;cursor:pointer;">Fechar</button>',
      '  </div>',
      '  <div style="overflow-y:auto;display:flex;flex-direction:column;gap:8px;">' + listHtml + '</div>',
      '</div>'
    ].join("");
    document.body.appendChild(wrap);
    wrap.querySelector("#azChangelogCloseBtn").addEventListener("click", function () {
      if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
    });
  }

  async function maybeShowPostUpdateNotice() {
    if (typeof document === "undefined") return;
    try {
      await hydrateInstalledVersion();
      const curTag = installedInfo.versionName + "#" + installedInfo.versionCode;
      const lastSeen = global.localStorage && global.localStorage.getItem(LAST_SEEN_CHANGELOG_KEY);
      if (lastSeen === curTag) return;
      if (global.localStorage) global.localStorage.setItem(LAST_SEEN_CHANGELOG_KEY, curTag);
      if (!lastSeen) return; // primeira instalacao limpa: registra sem popup intrusivo

      const entries = await loadChangelogEntries(false);
      const curEntry = entries.find(function (e) { return e && e.versionName === installedInfo.versionName; }) || entries[0];
      if (!curEntry) return;

      const banner = document.createElement("div");
      banner.id = "azPostUpdateBanner";
      banner.style.cssText = "position:fixed;bottom:76px;left:12px;right:12px;z-index:99990;background:#161616;border:1px solid #C5A869;border-radius:12px;padding:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;";
      const summary = (curEntry.novidades && curEntry.novidades[0]) || "Melhorias e correções aplicadas.";
      banner.innerHTML =
        '<div style="min-width:0;flex:1;">'
        + '<div style="font-size:12px;font-weight:800;color:#C5A869;">Atualizado para ' + escapeHtml(installedInfo.versionName) + '</div>'
        + '<div style="font-size:12px;color:#F2F2F2;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escapeHtml(summary) + '</div>'
        + '</div>'
        + '<button type="button" id="azPostUpdHistBtn" style="min-height:36px;padding:6px 10px;border-radius:8px;background:#C5A869;color:#0D0D0D;font-size:12px;font-weight:800;cursor:pointer;">Ver histórico</button>'
        + '<button type="button" id="azPostUpdCloseBtn" style="min-height:36px;padding:6px 8px;border-radius:8px;background:#0D0D0D;color:#A8A8A8;font-size:12px;cursor:pointer;">X</button>';
      document.body.appendChild(banner);
      banner.querySelector("#azPostUpdHistBtn").addEventListener("click", function () {
        if (banner.parentNode) banner.parentNode.removeChild(banner);
        openChangelogModal();
      });
      banner.querySelector("#azPostUpdCloseBtn").addEventListener("click", function () {
        if (banner.parentNode) banner.parentNode.removeChild(banner);
      });
    } catch (_) {}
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
      statusBox.innerHTML = [
        '<div style="font-size:13px;color:#4ADE80;font-weight:600;">Você já está na versão mais recente ('
          + escapeHtml(installedInfo.versionName) + " • build " + installedInfo.versionCode + ").</div>",
        '<button type="button" id="azUpdaterHistoryBtn" style="margin-top:8px;min-height:36px;padding:6px 12px;border-radius:8px;background:#161616;color:#C5A869;border:1px solid rgba(255,255,255,0.08);font-size:12px;font-weight:700;cursor:pointer;">Ver histórico</button>'
      ].join("");
      const hb = document.getElementById("azUpdaterHistoryBtn");
      if (hb) hb.addEventListener("click", openChangelogModal);
    } else if (state.kind === "available") {
      lastUpdateInfo = state;
      const dlUrl = state.apkUrl || LOCAL_VERSION.apkUrl;
      const verTransition = escapeHtml(installedInfo.versionName) + " (build " + escapeHtml(installedInfo.versionCode) + ") → "
        + escapeHtml(state.versionName) + " (build " + escapeHtml(state.versionCode) + ")";
      const changelogHtml = renderChangelogBulletsHtml(state.novidades, state.correcoes)
        || (state.notes ? '<div style="font-size:12px;color:#D1D5DB;margin-top:4px;line-height:1.45;">' + escapeHtml(state.notes) + "</div>" : "");
      const hasNativeDl = Boolean(getNativePlugin() && typeof getNativePlugin().downloadAndInstallApk === "function");
      statusBox.classList.remove("hidden");
      statusBox.innerHTML = [
        '<div style="font-size:13px;color:#C5A869;font-weight:700;">Atualização disponível: ' + verTransition + "</div>",
        changelogHtml,
        '<div style="margin-top:10px;display:flex;flex-wrap:wrap;gap:8px;">',
        hasNativeDl
          ? ('  <button type="button" id="azUpdaterNativeDlBtn" style="min-height:42px;padding:10px 16px;border-radius:10px;background:#C5A869;color:#0D0D0D;font-weight:700;font-size:13px;cursor:pointer;">Baixar e Instalar</button>')
          : ('  <a href="' + escapeHtml(dlUrl) + '" target="_blank" rel="noopener noreferrer" id="azUpdaterDownloadBtn" '
            + 'style="display:inline-flex;align-items:center;justify-content:center;min-height:42px;padding:10px 16px;border-radius:10px;'
            + 'background:#C5A869;color:#0D0D0D;font-weight:700;font-size:13px;text-decoration:none;cursor:pointer;">Baixar e Instalar</a>'),
        '  <button type="button" id="azUpdaterHistoryBtn2" style="min-height:42px;padding:10px 14px;border-radius:10px;background:#161616;color:#C5A869;border:1px solid rgba(255,255,255,0.08);font-weight:600;font-size:12px;cursor:pointer;">Ver histórico</button>',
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
      const hb2 = document.getElementById("azUpdaterHistoryBtn2");
      if (hb2) hb2.addEventListener("click", openChangelogModal);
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
      const [verResp, swResp, chgList] = await Promise.all([
        fetchWithTimeout(REMOTE_VERSION_URL + bust, controller ? controller.signal : undefined),
        fetchWithTimeout(REMOTE_SW_URL + bust, controller ? controller.signal : undefined).catch(function () { return null; }),
        loadChangelogEntries(true).catch(function () { return []; })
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
      const isNewerSemver = compareSemver(remoteName, installedInfo.versionName) > 0;
      const isNewerSw = Boolean(remoteCache && remoteCache !== LOCAL_CACHE_NAME && parseCacheVerNum(remoteCache) > parseCacheVerNum(LOCAL_CACHE_NAME));

      const matchedEntry = (Array.isArray(chgList) ? chgList : []).find(function (e) {
        return e && (e.versionName === remoteName || Number(e.versionCode) === remoteCode);
      });

      checking = false;
      if (isNewerCode || isNewerSemver || isNewerSw) {
        const updateInfo = {
          kind: "available",
          versionName: remoteName,
          versionCode: remoteCode,
          remoteCache: isNewerSw ? remoteCache : "",
          releaseDate: String((data && data.releaseDate) || ""),
          apkUrl: String((data && data.apkUrl) || LOCAL_VERSION.apkUrl),
          notes: String((data && data.notes) || "Nova compilação disponível."),
          novidades: (data && Array.isArray(data.novidades) && data.novidades) || (matchedEntry && matchedEntry.novidades) || [],
          correcoes: (data && Array.isArray(data.correcoes) && data.correcoes) || (matchedEntry && matchedEntry.correcoes) || []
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

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { setTimeout(maybeShowPostUpdateNotice, 1400); });
    } else {
      setTimeout(maybeShowPostUpdateNotice, 1400);
    }
  }

  global.AzAppUpdater = {
    LOCAL_CACHE_NAME: LOCAL_CACHE_NAME,
    LOCAL_VERSION: Object.assign({}, LOCAL_VERSION),
    REMOTE_VERSION_URL: REMOTE_VERSION_URL,
    REMOTE_SW_URL: REMOTE_SW_URL,
    compareSemver: compareSemver,
    parseCacheVerNum: parseCacheVerNum,
    openChangelogModal: openChangelogModal,
    checkForUpdate: checkForUpdate,
    startNativeApkDownload: startNativeApkDownload,
    bindSettingsUi: bindSettingsUi
  };
})(typeof window !== "undefined" ? window : globalThis);
