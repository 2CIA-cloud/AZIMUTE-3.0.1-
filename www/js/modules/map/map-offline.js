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
  const PUBLIC_WEB_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/";
  const BH_RMBH_BBOX = [-44.35, -20.15, -43.75, -19.65];

  let _isOfflineActive = false;
  let _onlineStyleFailed = false;
  let _styleProbedOk = false;
  let _cachedAreasList = [];
  let _unitsShardsCache = null;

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
    const guideModeSel = document.getElementById("azGuideOfflineModeSelect");
    const guideBadge = document.getElementById("azGuidePmtilesBadge");
    const guideDetails = document.getElementById("azGuidePmtilesDetails");
    const curMode = getOfflineMode();
    if (modeSel && modeSel.value !== curMode) modeSel.value = curMode;
    if (guideModeSel && guideModeSel.value !== curMode) guideModeSel.value = curMode;

    const info = await getPackSummary();
    if (statusEl) {
      statusEl.textContent = info.available
        ? ("BH/RMBH: " + info.label + " • " + info.sizeLabel + " • " + info.versionLabel)
        : "BH/RMBH: Não instalado (estilo vetorial local ativo)";
    }
    if (guideBadge) {
      guideBadge.textContent = info.available ? "Pronto" : "Não instalado";
      guideBadge.style.color = info.available ? "#3FB950" : "#9CA3AF";
      guideBadge.style.borderColor = info.available ? "rgba(63,185,80,0.45)" : "#262629";
    }
    if (guideDetails) {
      guideDetails.textContent = "Tamanho: " + info.sizeLabel + " • Data: " + info.versionLabel;
    }
    refreshNetStatusUi();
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
      const dLat = Number(btn.dataset && btn.dataset.lat);
      const dLng = Number(btn.dataset && btn.dataset.lng);
      const coords = (Number.isFinite(dLat) && Number.isFinite(dLng))
        ? { lat: dLat, lng: dLng }
        : parseCoordsFromRouteUrl(btn.getAttribute("href") || btn.href);
      ev.preventDefault();
      ev.stopPropagation();
      if (!coords) {
        if (typeof global.showToast === "function") {
          global.showToast("Endereço sem coordenada direta: use a busca no mapa.", 3500);
        }
        return;
      }
      const card = btn.closest("[id^='homeSupport']");
      const titleEl = card ? card.querySelector("strong") : null;
      const destName = (btn.dataset && btn.dataset.name) || (titleEl ? titleEl.textContent.trim() : "Destino");
      openOfflineVectorRoute(coords.lat, coords.lng, destName);
    }, true);
  }

  async function computeConnectionHealth() {
    const forcedOffline = getOfflineMode() === "force_offline";
    const browserOffline = Boolean(global.navigator && global.navigator.onLine === false);
    let natTel = { available: false, isOffline: false, pendingQueueCount: 0 };
    if (global.AzTransport && typeof global.AzTransport.getNativeBackgroundTelemetry === "function") {
      try { natTel = await global.AzTransport.getNativeBackgroundTelemetry(); } catch (_) {}
    }
    const roomConnected = Boolean(global.AzTransport && typeof global.AzTransport.isRoomChannelConnected === "function" && global.AzTransport.isRoomChannelConnected());
    const pendingPts = Number(natTel.pendingQueueCount) || 0;

    if (forcedOffline || browserOffline || (natTel.available && natTel.isOffline && !roomConnected && _onlineStyleFailed)) {
      return { state: "OFFLINE", color: "#C85A3F", textColor: "#FCA5A5", pendingPts: pendingPts, forcedOffline: forcedOffline };
    }
    if (_onlineStyleFailed || pendingPts > 0 || (natTel.available && natTel.isOffline)) {
      return { state: "INSTÁVEL", color: "#C5A869", textColor: "#C5A869", pendingPts: pendingPts, forcedOffline: forcedOffline };
    }
    return { state: "ONLINE", color: "#3FB950", textColor: "#E5E7EB", pendingPts: pendingPts, forcedOffline: forcedOffline };
  }

  async function refreshNetStatusUi() {
    const health = await computeConnectionHealth();
    const pairs = [
      ["azHeaderNetStatusDot", "azHeaderNetStatusText"],
      ["azGuideNetStatusDot", "azGuideNetStatusText"]
    ];
    pairs.forEach(function (pair) {
      const dot = document.getElementById(pair[0]);
      const txt = document.getElementById(pair[1]);
      if (dot) dot.style.background = health.color;
      if (txt) {
        txt.textContent = health.state;
        txt.style.color = health.textColor;
      }
    });
    const modalState = document.getElementById("azNetModalStateTxt");
    const modalQueue = document.getElementById("azNetModalQueueTxt");
    if (modalState) {
      modalState.textContent = health.state;
      modalState.style.color = health.textColor;
    }
    if (modalQueue) {
      modalQueue.textContent = health.pendingPts + " pts";
    }
    return health;
  }

  function closeNetStatusModal() {
    const m = document.getElementById("azNetStatusModal");
    if (m) m.classList.add("hidden");
  }

  async function openNetStatusModal() {
    let modal = document.getElementById("azNetStatusModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "azNetStatusModal";
      modal.className = "fixed inset-0 z-[100080] hidden bg-black/80 flex items-center justify-center p-4";
      modal.onclick = function (ev) { if (ev.target === modal) closeNetStatusModal(); };
      modal.innerHTML =
        '<div class="w-full max-w-sm bg-[#0D0D0D] border border-[#C5A869] rounded-2xl p-4 space-y-3 font-sans shadow-2xl">' +
          '<div class="flex items-center justify-between border-b border-[#262629] pb-2">' +
            '<span class="text-xs font-extrabold uppercase tracking-wider text-[#C5A869]">Estado de Conectividade</span>' +
            '<button type="button" id="azNetModalCloseBtn" class="px-2.5 py-1 rounded-lg bg-[#141416] text-gray-300 border border-[#262629] text-xs font-bold cursor-pointer">Fechar</button>' +
          '</div>' +
          '<div class="space-y-2 text-xs font-mono">' +
            '<div class="flex justify-between bg-[#141416] p-2.5 rounded-lg border border-[#262629]"><span class="text-gray-400">Status atual</span><strong id="azNetModalStateTxt">--</strong></div>' +
            '<div class="flex justify-between bg-[#141416] p-2.5 rounded-lg border border-[#262629]"><span class="text-gray-400">Fila GPS pendente</span><strong id="azNetModalQueueTxt" class="text-[#C5A869]">0 pts</strong></div>' +
            '<div class="flex justify-between bg-[#141416] p-2.5 rounded-lg border border-[#262629]"><span class="text-gray-400">Base regional</span><strong id="azNetModalPackTxt" class="text-white">--</strong></div>' +
          '</div>' +
          '<div class="flex items-center justify-between gap-2 pt-1">' +
            '<span class="text-xs text-gray-300 font-semibold">Modo do mapa:</span>' +
            '<select id="azNetModalModeSel" class="min-h-[38px] px-2.5 py-1 bg-[#141416] text-white text-xs font-bold rounded-lg border border-[#C5A869]/50 cursor-pointer">' +
              '<option value="auto">Auto (Online/Offline)</option>' +
              '<option value="force_offline">Forçar offline</option>' +
            '</select>' +
          '</div>' +
          '<button type="button" id="azNetModalOpenOfflineBtn" class="w-full min-h-[42px] rounded-xl bg-[#C5A869] text-[#0D0D0D] font-bold text-xs cursor-pointer">Abrir Mapas Offline (AZ)</button>' +
        '</div>';
      document.body.appendChild(modal);
      document.getElementById("azNetModalCloseBtn").onclick = closeNetStatusModal;
      document.getElementById("azNetModalModeSel").onchange = function () {
        setOfflineMode(this.value);
        refreshNetStatusUi();
      };
      document.getElementById("azNetModalOpenOfflineBtn").onclick = function () {
        closeNetStatusModal();
        if (typeof global.showView === "function") global.showView("config");
        const guide = document.getElementById("offlineMapsGuideContent");
        if (guide && guide.classList.contains("hidden") && typeof global.toggleOfflineMapsGuideBox === "function") {
          global.toggleOfflineMapsGuideBox();
        }
      };
    }
    const sel = document.getElementById("azNetModalModeSel");
    if (sel) sel.value = getOfflineMode();
    const info = await getPackSummary();
    const packTxt = document.getElementById("azNetModalPackTxt");
    if (packTxt) packTxt.textContent = info.available ? (info.label + " • " + info.sizeLabel) : "Não instalado";
    await refreshNetStatusUi();
    modal.classList.remove("hidden");
  }

  function showGeoBoxesOnMap(boxesList) {
    const m = global.azGeoMap;
    if (!m || !Array.isArray(boxesList) || !boxesList.length) return false;
    if (typeof global.showView === "function") {
      try { global.showView("gps"); } catch (_) {}
    }
    const features = boxesList.map(function (b) {
      const [w, s, e, n] = b.bbox;
      return {
        type: "Feature",
        properties: { label: b.label || "Área offline" },
        geometry: {
          type: "Polygon",
          coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]]
        }
      };
    });
    const fc = { type: "FeatureCollection", features: features };
    const applyDraw = function () {
      try {
        const srcId = "az-offline-areas-src";
        const fillId = "az-offline-areas-fill";
        const lineId = "az-offline-areas-line";
        if (m.getSource(srcId)) {
          m.getSource(srcId).setData(fc);
        } else {
          m.addSource(srcId, { type: "geojson", data: fc });
          m.addLayer({ id: fillId, type: "fill", source: srcId, paint: { "fill-color": "#C5A869", "fill-opacity": 0.08 } });
          m.addLayer({ id: lineId, type: "line", source: srcId, paint: { "line-color": "#C5A869", "line-width": 2, "line-dasharray": [3, 2] } });
        }
        let minW = 180, minS = 90, maxE = -180, maxN = -90;
        boxesList.forEach(function (b) {
          minW = Math.min(minW, b.bbox[0]);
          minS = Math.min(minS, b.bbox[1]);
          maxE = Math.max(maxE, b.bbox[2]);
          maxN = Math.max(maxN, b.bbox[3]);
        });
        m.resize();
        m.fitBounds([[minW, minS], [maxE, maxN]], { padding: 36, duration: 500 });
      } catch (_) {}
    };
    if (m.isStyleLoaded && m.isStyleLoaded()) applyDraw();
    else m.once("style.load", applyDraw);
    return true;
  }

  function showRegionalBboxOnMap() {
    return showGeoBoxesOnMap([{ bbox: BH_RMBH_BBOX, label: "BH / RMBH (.pmtiles)" }]);
  }

  async function removeNativePmtilesPack() {
    if (typeof global.confirm === "function" && !global.confirm("Remover o pacote regional bh-rmbh.pmtiles do armazenamento local?")) {
      return false;
    }
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (plug && typeof plug.deleteOfflineMapPack === "function") {
      try { await plug.deleteOfflineMapPack(); } catch (_) {}
    }
    if (global.AzPmtiles && typeof global.AzPmtiles.removeArchive === "function") {
      try { await global.AzPmtiles.removeArchive("az-bh-rmbh"); } catch (_) {}
    }
    await syncSettingsUi();
    if (typeof global.showToast === "function") global.showToast("Pacote regional removido.", 3000);
    return true;
  }

  function tileToLon(x, z) { return (x / Math.pow(2, z)) * 360 - 180; }
  function tileToLat(y, z) {
    const n = Math.PI - (2 * Math.PI * y) / Math.pow(2, z);
    return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  }

  async function loadUnitsForCacheLabel() {
    if (_unitsShardsCache) return _unitsShardsCache;
    try {
      const resp = await fetch("./data/shards/unidades-rmbh.json", { cache: "force-cache" });
      if (resp && resp.ok) {
        const j = await resp.json();
        _unitsShardsCache = Array.isArray(j && j.units) ? j.units : [];
        return _unitsShardsCache;
      }
    } catch (_) {}
    return [];
  }

  async function refreshOnlineTileCacheAreas() {
    const listEl = document.getElementById("azGuideTileAreasList");
    const sumEl = document.getElementById("azGuideTileCacheSummary");
    if (typeof caches === "undefined") return [];
    try {
      const cache = await caches.open("azimute-map-tiles-v1");
      const keys = await cache.keys();
      const totalTiles = keys.length;
      const approxMb = ((totalTiles * 22) / 1024).toFixed(1);
      if (sumEl) sumEl.textContent = totalTiles + " tiles • ~" + approxMb + " MB";
      const buckets = new Map();
      keys.forEach(function (req) {
        const u = req.url || "";
        let z = null, x = null, y = null;
        let m = u.match(/\/(\d{1,2})\/(\d+)\/(\d+)(?:\.[a-z]+)?(?:\?|$)/i);
        if (m) {
          z = Number(m[1]); x = Number(m[2]); y = Number(m[3]);
        } else {
          const mx = u.match(/[?&]x=(\d+)/i);
          const my = u.match(/[?&]y=(\d+)/i);
          const mz = u.match(/[?&]z=(\d+)/i);
          if (mx && my && mz) { z = Number(mz[1]); x = Number(mx[1]); y = Number(my[1]); }
        }
        if (z == null || x == null || y == null || z < 1 || z > 20) return;
        const w = tileToLon(x, z), e = tileToLon(x + 1, z);
        const n = tileToLat(y, z), s = tileToLat(y + 1, z);
        const cLat = (n + s) / 2, cLng = (w + e) / 2;
        const gk = cLat.toFixed(1) + "," + cLng.toFixed(1);
        const cur = buckets.get(gk) || { count: 0, bbox: [w, s, e, n], cLat: cLat, cLng: cLng };
        cur.count++;
        cur.bbox[0] = Math.min(cur.bbox[0], w);
        cur.bbox[1] = Math.min(cur.bbox[1], s);
        cur.bbox[2] = Math.max(cur.bbox[2], e);
        cur.bbox[3] = Math.max(cur.bbox[3], n);
        buckets.set(gk, cur);
      });
      const units = await loadUnitsForCacheLabel();
      _cachedAreasList = Array.from(buckets.values()).map(function (b) {
        let label = "Região " + b.cLat.toFixed(2) + ", " + b.cLng.toFixed(2);
        let bestD = Infinity;
        units.forEach(function (u) {
          if (!Number.isFinite(Number(u.lat)) || !Number.isFinite(Number(u.lon))) return;
          const d = calcHaversineKm(b.cLat, b.cLng, Number(u.lat), Number(u.lon));
          if (d < bestD && d < 12) {
            bestD = d;
            label = (u.bairro || u.cidade || u.nome || label) + " (" + (u.nome || "Setor") + ")";
          }
        });
        b.label = label;
        return b;
      }).sort(function (a, b) { return b.count - a.count; });

      if (listEl) {
        if (!_cachedAreasList.length) {
          listEl.innerHTML = '<div>Nenhuma área em cache encontrada.</div>';
        } else {
          listEl.innerHTML = _cachedAreasList.slice(0, 12).map(function (a) {
            return '<div class="flex items-center justify-between gap-2 bg-[#141416] px-2.5 py-1.5 rounded-lg border border-[#262629]">' +
              '<span class="truncate text-gray-200">' + a.label + '</span>' +
              '<span class="text-[#C5A869] shrink-0">' + a.count + ' tiles</span>' +
            '</div>';
          }).join("");
        }
      }
      return _cachedAreasList;
    } catch (_) {
      return [];
    }
  }

  async function showCachedAreasOnMap() {
    const areas = _cachedAreasList.length ? _cachedAreasList : await refreshOnlineTileCacheAreas();
    if (!areas.length) {
      if (typeof global.showToast === "function") global.showToast("Nenhuma área em cache para exibir.", 3000);
      return false;
    }
    return showGeoBoxesOnMap(areas);
  }

  async function clearOnlineTileCache() {
    if (typeof caches !== "undefined") {
      try { await caches.delete("azimute-map-tiles-v1"); } catch (_) {}
    }
    _cachedAreasList = [];
    await refreshOnlineTileCacheAreas();
    if (typeof global.showToast === "function") global.showToast("Cache de áreas online limpo.", 3000);
  }

  function resolvePublicWebUrl() {
    try {
      const loc = global.location;
      const isCapacitorHost = !loc || !loc.hostname || loc.hostname === "localhost" || loc.hostname === "127.0.0.1" || loc.protocol === "capacitor:" || loc.protocol === "file:";
      if (isCapacitorHost) return PUBLIC_WEB_URL;
      return loc.origin + loc.pathname;
    } catch (_) {
      return PUBLIC_WEB_URL;
    }
  }

  function initFuncoesWebAccessBox() {
    const url = resolvePublicWebUrl();
    const inp = document.getElementById("azFuncoesPublicUrlInput");
    const openBtn = document.getElementById("azFuncoesOpenPublicUrlBtn");
    const qrBox = document.getElementById("azFuncoesPublicQrBox");
    if (inp) inp.value = url;
    if (openBtn) openBtn.href = url;
    if (qrBox && global.AzQrSync && typeof global.AzQrSync.renderQrSvg === "function") {
      try {
        qrBox.innerHTML = global.AzQrSync.renderQrSvg(url, { moduleSize: 4, margin: 2, dark: "#0D0D0D", light: "#C5A869" });
      } catch (_) {}
    }
  }

  function copyPublicAccessUrl(btn) {
    const url = resolvePublicWebUrl();
    const finish = function () {
      if (btn) {
        const old = btn.textContent;
        btn.textContent = "Copiado";
        setTimeout(function () { btn.textContent = old || "Copiar link"; }, 2000);
      }
      if (typeof global.showToast === "function") global.showToast("Link copiado.", 2500);
    };
    if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === "function") {
      global.navigator.clipboard.writeText(url).then(finish).catch(finish);
    } else {
      finish();
    }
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
    openOfflineVectorRoute: openOfflineVectorRoute,
    computeConnectionHealth: computeConnectionHealth,
    refreshNetStatusUi: refreshNetStatusUi,
    openNetStatusModal: openNetStatusModal,
    closeNetStatusModal: closeNetStatusModal,
    showRegionalBboxOnMap: showRegionalBboxOnMap,
    removeNativePmtilesPack: removeNativePmtilesPack,
    refreshOnlineTileCacheAreas: refreshOnlineTileCacheAreas,
    showCachedAreasOnMap: showCachedAreasOnMap,
    clearOnlineTileCache: clearOnlineTileCache,
    initFuncoesWebAccessBox: initFuncoesWebAccessBox,
    copyPublicAccessUrl: copyPublicAccessUrl
  };

  if (typeof global.setInterval === "function") {
    global.setInterval(function () { refreshNetStatusUi(); }, 8000);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        bindOfflineRouteInterception();
        syncOfflineBadge();
        syncSettingsUi();
        refreshOnlineTileCacheAreas();
      });
    } else {
      bindOfflineRouteInterception();
      syncOfflineBadge();
      syncSettingsUi();
      refreshOnlineTileCacheAreas();
    }
  }
})(window);
