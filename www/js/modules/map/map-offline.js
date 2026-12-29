/* ==========================================================================
   AZIMUTE — www/js/modules/map/map-offline.js
   Gerenciamento de mapa offline (PMTiles local, estilo escuro #0D0D0D/#C5A869,
   alternancia automatica, selo BASE LOCAL, status em Ajustes e rota vetorial).
   ========================================================================== */
(function (global) {
  "use strict";

  const MODE_KEY = "az_map_offline_mode_v1"; // "auto" | "force_offline"
  const PACK_META_KEY = "az_offline_pack_meta_v1";
  const OFFLINE_STYLE_URL = "./data/map/style-offline.json";

  let _isOfflineActive = false;
  let _onlineStyleFailed = false;
  let _styleProbedOk = false;

  function getOfflineMode() {
    try {
      const val = localStorage.getItem(MODE_KEY);
      return val === "force_offline" ? "force_offline" : "auto";
    } catch (_) {
      return "auto";
    }
  }

  function setOfflineMode(mode) {
    const clean = mode === "force_offline" ? "force_offline" : "auto";
    try { localStorage.setItem(MODE_KEY, clean); } catch (_) {}
    if (clean === "auto" && (!global.navigator || global.navigator.onLine !== false)) {
      _onlineStyleFailed = false;
    }
    syncOfflineBadge();
    syncSettingsUi();
    if (typeof global.azApplyOfflineMapMode === "function") {
      try { global.azApplyOfflineMapMode(clean); } catch (_) {}
    }
    return clean;
  }

  function isOfflineActive() {
    if (getOfflineMode() === "force_offline") return true;
    if (global.navigator && global.navigator.onLine === false) return true;
    return _isOfflineActive || _onlineStyleFailed;
  }

  function markOnlineStyleFailure(reason) {
    _onlineStyleFailed = true;
    _isOfflineActive = true;
    syncOfflineBadge();
    syncSettingsUi();
    if (reason && global.AzRuntime && global.AzRuntime.events) {
      try { global.AzRuntime.events.emit("map:offline_fallback", { reason: String(reason) }); } catch (_) {}
    }
  }

  function markOfflineState(active) {
    _isOfflineActive = Boolean(active);
    if (!active) _onlineStyleFailed = false;
    syncOfflineBadge();
    syncSettingsUi();
  }

  function buildOfflineBaseStyle() {
    const sources = {};
    const layers = [
      { id: "az-offline-bg", type: "background", paint: { "background-color": "#0D0D0D" } }
    ];
    try {
      const loadedIds = (global.AzPmtiles && typeof global.AzPmtiles.listLoaded === "function")
        ? global.AzPmtiles.listLoaded()
        : [];
      if (loadedIds.length) {
        const preferredId = loadedIds.includes("az-bh-rmbh") ? "az-bh-rmbh" : loadedIds[0];
        sources["az-pmtiles-base"] = {
          type: "vector",
          url: "pmtiles://" + preferredId
        };
        layers.push(
          {
            id: "az-pmtiles-base-water",
            type: "fill",
            source: "az-pmtiles-base",
            "source-layer": "water",
            paint: { "fill-color": "#131820", "fill-opacity": 0.9 }
          },
          {
            id: "az-pmtiles-base-building",
            type: "fill",
            source: "az-pmtiles-base",
            "source-layer": "building",
            minzoom: 13,
            paint: { "fill-color": "#18181B", "fill-outline-color": "#262629", "fill-opacity": 0.85 }
          },
          {
            id: "az-pmtiles-base-roads",
            type: "line",
            source: "az-pmtiles-base",
            "source-layer": "transportation",
            paint: {
              "line-color": "#2E2B22",
              "line-width": ["interpolate", ["linear"], ["zoom"], 10, 0.7, 15, 2.6]
            }
          },
          {
            id: "az-pmtiles-base-road-labels",
            type: "symbol",
            source: "az-pmtiles-base",
            "source-layer": "transportation_name",
            minzoom: 13,
            layout: {
              "symbol-placement": "line",
              "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
              "text-font": ["Noto Sans Regular"],
              "text-size": 11
            },
            paint: {
              "text-color": "#C5A869",
              "text-halo-color": "#0D0D0D",
              "text-halo-width": 1.2
            }
          },
          {
            id: "az-pmtiles-base-place-labels",
            type: "symbol",
            source: "az-pmtiles-base",
            "source-layer": "place",
            minzoom: 10,
            layout: {
              "text-field": ["coalesce", ["get", "name:pt"], ["get", "name"]],
              "text-font": ["Noto Sans Regular"],
              "text-size": 12
            },
            paint: {
              "text-color": "#E5D3A3",
              "text-halo-color": "#0D0D0D",
              "text-halo-width": 1.5
            }
          }
        );
      }
    } catch (_) {}
    const baseHref = (global.location && global.location.href) ? global.location.href : "https://localhost/";
    return {
      version: 8,
      name: "AZIMUTE Offline Escuro",
      glyphs: new URL("./data/map/glyphs/{fontstack}/{range}.pbf", baseHref).href,
      sprite: new URL("./data/map/sprites/sprite", baseHref).href,
      sources: sources,
      layers: layers
    };
  }

  async function probeOnlineStyle(styleUrl, timeoutMs) {
    if (getOfflineMode() === "force_offline") return false;
    if (global.navigator && global.navigator.onLine === false) return false;
    if (!styleUrl || typeof fetch !== "function") return false;
    const ms = Math.max(800, Number(timeoutMs) || 2000);
    const ctrl = typeof AbortController === "function" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
    try {
      const res = await fetch(styleUrl, ctrl ? { signal: ctrl.signal, cache: "no-store" } : undefined);
      if (timer) clearTimeout(timer);
      if (!res || !res.ok) return false;
      _styleProbedOk = true;
      return true;
    } catch (_) {
      if (timer) clearTimeout(timer);
      return false;
    }
  }

  function syncOfflineBadge() {
    try {
      const active = isOfflineActive();
      const stage = document.getElementById("azGeoStage");
      let badge = document.getElementById("azMapOfflineBadge");
      if (!active) {
        if (badge) badge.style.display = "none";
        return;
      }
      if (!badge && stage) {
        badge = document.createElement("div");
        badge.id = "azMapOfflineBadge";
        badge.textContent = "BASE LOCAL";
        badge.style.cssText = "position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:100042;background:#0D0D0D;color:#C5A869;border:1px solid rgba(197,168,105,0.65);border-radius:8px;padding:3px 9px;font:800 10px monospace;letter-spacing:0.6px;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,0.65);";
        stage.appendChild(badge);
      }
      if (badge) badge.style.display = "inline-block";
    } catch (_) {}
  }

  function formatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (n <= 0) return "--";
    if (n < 1024 * 1024) return (n / 1024).toFixed(0) + " KB";
    return (n / (1024 * 1024)).toFixed(1) + " MB";
  }

  async function getPackSummary() {
    let loaded = [];
    try {
      if (global.AzPmtiles && typeof global.AzPmtiles.listArchivesMeta === "function") {
        loaded = global.AzPmtiles.listArchivesMeta();
      } else if (global.AzPmtiles && typeof global.AzPmtiles.listLoaded === "function") {
        loaded = global.AzPmtiles.listLoaded().map((id) => ({ id: id, name: id, size: 0 }));
      }
    } catch (_) {}
    let nativePack = null;
    try {
      const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (plug && typeof plug.getOfflineMapPackStatus === "function") {
        nativePack = await plug.getOfflineMapPackStatus();
      }
    } catch (_) {}
    let savedMeta = null;
    try {
      savedMeta = JSON.parse(localStorage.getItem(PACK_META_KEY) || "null");
    } catch (_) {}

    const hasNative = Boolean(nativePack && nativePack.exists && nativePack.sizeBytes > 0);
    const hasIdb = loaded.length > 0;
    const totalBytes = hasNative ? nativePack.sizeBytes : loaded.reduce((acc, it) => acc + (Number(it.size) || 0), 0);
    const versionDate = (nativePack && nativePack.modifiedAt)
      ? new Date(nativePack.modifiedAt).toLocaleDateString("pt-BR")
      : (savedMeta && savedMeta.updatedAt ? new Date(savedMeta.updatedAt).toLocaleDateString("pt-BR") : "--");
    return {
      available: hasNative || hasIdb,
      label: hasNative ? "BH/RMBH (Nativo)" : (hasIdb ? ("BH/RMBH (" + loaded.length + " pct)") : "Não instalado"),
      sizeLabel: formatBytes(totalBytes),
      versionLabel: versionDate,
      mode: getOfflineMode()
    };
  }

  async function syncSettingsUi() {
    const statusEl = document.getElementById("azOfflinePackStatusText");
    const modeSel = document.getElementById("azOfflineMapModeSelect");
    if (modeSel && modeSel.value !== getOfflineMode()) {
      modeSel.value = getOfflineMode();
    }
    if (!statusEl) return;
    const info = await getPackSummary();
    statusEl.textContent = info.available
      ? ("BH/RMBH: " + info.label + " • " + info.sizeLabel + " • " + info.versionLabel)
      : "BH/RMBH: Não instalado (estilo vetorial local ativo)";
  }

  function calcHaversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function calcBearingDeg(lat1, lng1, lat2, lng2) {
    const f1 = lat1 * Math.PI / 180;
    const f2 = lat2 * Math.PI / 180;
    const dl = (lng2 - lng1) * Math.PI / 180;
    const y = Math.sin(dl) * Math.cos(f2);
    const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
  }

  function openOfflineVectorRoute(destLat, destLng, destName) {
    const latNum = Number(destLat);
    const lngNum = Number(destLng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return false;
    if (typeof global.showView === "function") {
      try { global.showView("gps"); } catch (_) {}
    }
    const label = destName || "Destino";
    const dispatchRoute = function () {
      if (global.azGeoMap && typeof global.azimuteGeoRouteTo === "function") {
        try { global.azGeoMap.resize(); } catch (_) {}
        global.azimuteGeoRouteTo(latNum, lngNum, label, false);
        return true;
      }
      return false;
    };
    if (dispatchRoute()) return true;
    let tries = 0;
    const retry = function () {
      tries++;
      if (dispatchRoute() || tries >= 25) return;
      setTimeout(retry, 120);
    };
    setTimeout(retry, 80);
    return true;
  }

  function parseCoordsFromRouteUrl(href) {
    if (!href) return null;
    try {
      const u = new URL(href, global.location ? global.location.href : "https://localhost");
      const q = u.searchParams.get("destination") || u.searchParams.get("query") || "";
      const m = q.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
      if (m) return { lat: Number(m[1]), lng: Number(m[2]) };
    } catch (_) {}
    return null;
  }

  function bindOfflineRouteInterception() {
    if (typeof document === "undefined" || document._azOfflineRouteBound) return;
    document._azOfflineRouteBound = true;
    document.addEventListener("click", function (ev) {
      if (!isOfflineActive()) return;
      const btn = ev.target && ev.target.closest ? ev.target.closest("a.az-route-btn") : null;
      if (!btn) return;
      const coords = parseCoordsFromRouteUrl(btn.getAttribute("href") || btn.href);
      if (!coords) return;
      ev.preventDefault();
      ev.stopPropagation();
      const card = btn.closest("[id^='homeSupport']");
      const titleEl = card ? card.querySelector("strong") : null;
      const destName = titleEl ? titleEl.textContent.trim() : "Destino";
      openOfflineVectorRoute(coords.lat, coords.lng, destName);
    }, true);
  }

  if (typeof global.addEventListener === "function") {
    global.addEventListener("offline", function () {
      markOfflineState(true);
    });
    global.addEventListener("online", function () {
      if (getOfflineMode() === "auto") {
        _onlineStyleFailed = false;
        markOfflineState(false);
      }
    });
  }

  global.AzMapOffline = {
    MODE_KEY: MODE_KEY,
    OFFLINE_STYLE_URL: OFFLINE_STYLE_URL,
    getOfflineMode: getOfflineMode,
    setOfflineMode: setOfflineMode,
    isOfflineActive: isOfflineActive,
    markOnlineStyleFailure: markOnlineStyleFailure,
    markOfflineState: markOfflineState,
    buildOfflineBaseStyle: buildOfflineBaseStyle,
    probeOnlineStyle: probeOnlineStyle,
    syncOfflineBadge: syncOfflineBadge,
    getPackSummary: getPackSummary,
    syncSettingsUi: syncSettingsUi,
    calcHaversineKm: calcHaversineKm,
    calcBearingDeg: calcBearingDeg,
    openOfflineVectorRoute: openOfflineVectorRoute
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        bindOfflineRouteInterception();
        syncOfflineBadge();
        syncSettingsUi();
      });
    } else {
      bindOfflineRouteInterception();
      syncOfflineBadge();
      syncSettingsUi();
    }
  }
})(window);
