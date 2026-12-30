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
  let _idleLoadTimes = [];
  let _lastOnlineCacheBytes = 0;
  let _currentFocusAreaKey = "";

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
            paint: { "fill-color": "#161616", "fill-outline-color": "rgba(255,255,255,0.08)", "fill-opacity": 0.85 }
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
        badge.style.cssText = "position:absolute;left:50%;top:10px;transform:translateX(-50%);z-index:100042;background:#0D0D0D;color:#C5A869;border:1px solid rgba(197,168,105,0.65);border-radius:8px;padding:3px 9px;font:800 12px monospace;letter-spacing:0.6px;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,0.65);";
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
      guideBadge.style.borderColor = info.available ? "rgba(63,185,80,0.45)" : "rgba(255,255,255,0.08)";
    }
    if (guideDetails) {
      guideDetails.textContent = "Tamanho: " + info.sizeLabel + " • Data: " + info.versionLabel;
    }
    const focusBtn = document.getElementById("azGuidePmtilesFocusBtn");
    const delBtn = document.getElementById("azGuidePmtilesDeleteBtn");
    if (focusBtn) {
      focusBtn.disabled = !info.available;
      focusBtn.classList.toggle("hidden", !info.available);
    }
    if (delBtn) {
      delBtn.disabled = !info.available;
      delBtn.classList.toggle("hidden", !info.available);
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

  function openExternalGeoApp(lat, lng, label) {
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (plug && typeof plug.openExternalGeoUri === "function") {
      plug.openExternalGeoUri({ lat: Number(lat), lng: Number(lng), label: String(label || "Destino") })
        .then(function (res) {
          if (res && res.opened === false && typeof global.showToast === "function") {
            global.showToast("Nenhum app offline de navegacao (Organic Maps / OsmAnd) encontrado.", 3500);
          }
        }).catch(function () {});
      return;
    }
    try {
      const geoUrl = "geo:" + Number(lat).toFixed(6) + "," + Number(lng).toFixed(6) + "?q=" + Number(lat).toFixed(6) + "," + Number(lng).toFixed(6);
      global.location.href = geoUrl;
    } catch (_) {}
  }

  function showOfflineGeoShortcutPill(lat, lng, label) {
    if (typeof document === "undefined") return;
    let pill = document.getElementById("azOfflineGeoShortcutPill");
    if (!pill) {
      pill = document.createElement("div");
      pill.id = "azOfflineGeoShortcutPill";
      pill.style.cssText = "position:fixed;bottom:78px;left:50%;transform:translateX(-50%);z-index:100048;display:flex;align-items:center;gap:8px;background:#0D0D0D;border:1px solid #C5A869;border-radius:999px;padding:5px 12px;color:#C5A869;font-size:12px;font-weight:700;";
      document.body.appendChild(pill);
    }
    pill.innerHTML = "";
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "Abrir em app offline";
    btn.style.cssText = "background:transparent;border:0;color:#C5A869;font-weight:700;font-size:12px;cursor:pointer;padding:2px 4px;";
    btn.addEventListener("click", function () { openExternalGeoApp(lat, lng, label); });
    const cls = document.createElement("button");
    cls.type = "button";
    cls.textContent = "X";
    cls.style.cssText = "background:transparent;border:0;color:#9CA3AF;font-weight:800;font-size:12px;cursor:pointer;padding:2px 4px;";
    cls.addEventListener("click", function () { if (pill && pill.parentNode) pill.parentNode.removeChild(pill); });
    pill.appendChild(btn);
    pill.appendChild(cls);
  }

  function openOfflineVectorRoute(destLat, destLng, destName) {
    const latNum = Number(destLat);
    const lngNum = Number(destLng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return false;
    if (typeof global.showView === "function") {
      try { global.showView("gps"); } catch (_) {}
    }
    const label = destName || "Destino";
    showOfflineGeoShortcutPill(latNum, lngNum, label);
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
      const via = (global.AzTransport && typeof global.AzTransport.selectActiveTransport === "function")
        ? global.AzTransport.selectActiveTransport() : "MQTT";
      const viaLabel = via === "APRS_K1" ? "APRS K1" : (via === "BLE_MESH" ? "BLE Mesh" : (via === "LOCAL_QUEUE" ? "Fila local pendente" : "MQTT"));
      modalQueue.textContent = health.pendingPts + " pts • Via: " + viaLabel;
    }
    const guideVia = document.getElementById("azGuideNetStatusText");
    if (guideVia && global.AzTransport && typeof global.AzTransport.selectActiveTransport === "function") {
      const via = global.AzTransport.selectActiveTransport();
      const viaLabel = via === "APRS_K1" ? "APRS K1" : (via === "BLE_MESH" ? "BLE Mesh" : (via === "LOCAL_QUEUE" ? "Fila local" : "MQTT"));
      guideVia.textContent = health.state + " • " + viaLabel;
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
          '<div class="flex items-center justify-between border-b border-[rgba(255,255,255,0.08)] pb-2">' +
            '<span class="text-xs font-extrabold uppercase tracking-wider text-[#C5A869]">Estado de Conectividade</span>' +
            '<button type="button" id="azNetModalCloseBtn" class="px-2.5 py-1 rounded-lg bg-[#161616] text-gray-300 border border-[rgba(255,255,255,0.08)] text-xs font-bold cursor-pointer">Fechar</button>' +
          '</div>' +
          '<div class="space-y-2 text-xs font-mono">' +
            '<div class="flex justify-between bg-[#161616] p-2.5 rounded-lg border border-[rgba(255,255,255,0.08)]"><span class="text-gray-400">Status atual</span><strong id="azNetModalStateTxt">--</strong></div>' +
            '<div class="flex justify-between bg-[#161616] p-2.5 rounded-lg border border-[rgba(255,255,255,0.08)]"><span class="text-gray-400">Fila GPS pendente</span><strong id="azNetModalQueueTxt" class="text-[#C5A869]">0 pts</strong></div>' +
            '<div class="flex justify-between bg-[#161616] p-2.5 rounded-lg border border-[rgba(255,255,255,0.08)]"><span class="text-gray-400">Base regional</span><strong id="azNetModalPackTxt" class="text-white">--</strong></div>' +
          '</div>' +
          '<div class="flex items-center justify-between gap-2 pt-1">' +
            '<span class="text-xs text-gray-300 font-semibold">Modo do mapa:</span>' +
            '<select id="azNetModalModeSel" class="min-h-[38px] px-2.5 py-1 bg-[#161616] text-white text-xs font-bold rounded-lg border border-[#C5A869]/50 cursor-pointer">' +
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
      const seenZxy = new Set();
      const buckets = new Map();
      keys.forEach(function (req) {
        const u = req.url || "";
        let z = null, x = null, y = null;
        let m = u.match(/\/(\d{1,2})\/(\d+)\/(\d+)(?:@\dx)?(?:\.[a-z]+)?(?:\?|$)/i);
        if (m) {
          if (/arcgisonline\.com|MapServer\/tile/i.test(u)) {
            z = Number(m[1]); y = Number(m[2]); x = Number(m[3]);
          } else {
            z = Number(m[1]); x = Number(m[2]); y = Number(m[3]);
          }
        } else {
          const mx = u.match(/[?&]x=(\d+)/i);
          const my = u.match(/[?&]y=(\d+)/i);
          const mz = u.match(/[?&]z=(\d+)/i);
          if (mx && my && mz) { z = Number(mz[1]); x = Number(mx[1]); y = Number(my[1]); }
        }
        if (z == null || x == null || y == null || z < 8 || z > 20) return;
        const zxyKey = z + "/" + x + "/" + y;
        if (seenZxy.has(zxyKey)) return;
        seenZxy.add(zxyKey);
        const w = tileToLon(x, z), e = tileToLon(x + 1, z);
        const n = tileToLat(y, z), s = tileToLat(y + 1, z);
        const cLat = (n + s) / 2, cLng = (w + e) / 2;
        if (!Number.isFinite(cLat) || !Number.isFinite(cLng) || cLat < -24 || cLat > -13 || cLng < -52 || cLng > -38) return;
        const gk = cLat.toFixed(1) + "," + cLng.toFixed(1);
        const cur = buckets.get(gk) || { count: 0, bbox: [w, s, e, n], cLat: cLat, cLng: cLng };
        cur.count++;
        cur.bbox[0] = Math.min(cur.bbox[0], w);
        cur.bbox[1] = Math.min(cur.bbox[1], s);
        cur.bbox[2] = Math.max(cur.bbox[2], e);
        cur.bbox[3] = Math.max(cur.bbox[3], n);
        buckets.set(gk, cur);
      });
      const totalTiles = seenZxy.size;
      const approxMb = ((totalTiles * 22) / 1024).toFixed(1);
      _lastOnlineCacheBytes = totalTiles * 22 * 1024;
      if (sumEl) sumEl.textContent = totalTiles + " tiles unicos • ~" + approxMb + " MB";
      const units = await loadUnitsForCacheLabel();
      const mergedByLabel = new Map();
      Array.from(buckets.values()).forEach(function (b) {
        let label = "Região " + b.cLat.toFixed(2) + ", " + b.cLng.toFixed(2);
        let bestD = Infinity;
        units.forEach(function (u) {
          if (!Number.isFinite(Number(u.lat)) || !Number.isFinite(Number(u.lon))) return;
          const d = calcHaversineKm(b.cLat, b.cLng, Number(u.lat), Number(u.lon));
          if (d < bestD && d < 12) {
            bestD = d;
            const mainName = String(u.nome || u.bairro || u.cidade || label).trim();
            const extra = (u.bairro && u.nome && u.bairro !== u.nome) ? (" — " + u.bairro) : "";
            label = mainName + extra;
          }
        });
        const existing = mergedByLabel.get(label);
        if (existing) {
          existing.count += b.count;
          existing.bbox[0] = Math.min(existing.bbox[0], b.bbox[0]);
          existing.bbox[1] = Math.min(existing.bbox[1], b.bbox[1]);
          existing.bbox[2] = Math.max(existing.bbox[2], b.bbox[2]);
          existing.bbox[3] = Math.max(existing.bbox[3], b.bbox[3]);
        } else {
          mergedByLabel.set(label, {
            count: b.count,
            bbox: b.bbox.slice(),
            cLat: b.cLat,
            cLng: b.cLng,
            label: label
          });
        }
      });
      _cachedAreasList = Array.from(mergedByLabel.values()).sort(function (a, b) { return b.count - a.count; });

      if (listEl) {
        if (!_cachedAreasList.length) {
          listEl.innerHTML = '<div>Nenhuma área em cache encontrada.</div>';
        } else {
          listEl.innerHTML = _cachedAreasList.slice(0, 12).map(function (a) {
            return '<div class="flex items-center justify-between gap-2 bg-[#161616] px-2.5 py-1.5 rounded-lg border border-[rgba(255,255,255,0.08)]">' +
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

  function recordIdleLoadMs(ms) {
    const val = Number(ms);
    if (!Number.isFinite(val) || val < 0 || val > 60000) return;
    _idleLoadTimes.push(Math.round(val));
    if (_idleLoadTimes.length > 5) _idleLoadTimes.shift();
    renderHealthPanel();
  }

  function getAvgRenderMs() {
    if (!_idleLoadTimes.length) return null;
    const sum = _idleLoadTimes.reduce(function (acc, n) { return acc + n; }, 0);
    return Math.round(sum / _idleLoadTimes.length);
  }

  function fmtBytes(bytes) {
    const b = Number(bytes || 0);
    if (!Number.isFinite(b) || b <= 0) return "0 MB";
    if (b < 1024 * 1024) return (b / 1024).toFixed(0) + " KB";
    if (b < 1024 * 1024 * 1024) return (b / (1024 * 1024)).toFixed(1) + " MB";
    return (b / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  }

  async function readDeviceStatsSafe() {
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (plug && typeof plug.getDevicePerformanceStats === "function") {
      try {
        const res = await plug.getDevicePerformanceStats();
        if (res && Number(res.totalMem) > 0) return res;
      } catch (_) {}
    }
    let storageEst = { quota: 0, usage: 0 };
    try {
      if (global.navigator && global.navigator.storage && typeof global.navigator.storage.estimate === "function") {
        storageEst = await global.navigator.storage.estimate();
      }
    } catch (_) {}
    const approxRamGb = Number(global.navigator && global.navigator.deviceMemory) || 4;
    const totalMem = approxRamGb * 1024 * 1024 * 1024;
    const availBytes = Math.max(0, Number(storageEst.quota || 0) - Number(storageEst.usage || 0));
    return {
      totalMem: totalMem,
      availMem: Math.round(totalMem * 0.45),
      lowMemory: approxRamGb <= 2,
      totalBytes: Number(storageEst.quota || 0),
      availableBytes: availBytes,
      cores: Number(global.navigator && global.navigator.hardwareConcurrency) || 4,
      isWifiConnected: Boolean(global.navigator && global.navigator.onLine),
      fallbackWeb: true
    };
  }

  async function getOfflineTotalBreakdown() {
    let pmtilesBytes = 0;
    let pmtilesFiles = [];
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (plug && typeof plug.listOfflineMapPacks === "function") {
      try {
        const res = await plug.listOfflineMapPacks();
        const arr = JSON.parse((res && res.packsJson) || "[]");
        if (Array.isArray(arr)) {
          pmtilesFiles = arr;
          arr.forEach(function (it) { pmtilesBytes += Number(it.sizeBytes || 0); });
        }
      } catch (_) {}
    }
    if (!pmtilesBytes) {
      const pack = await getPackSummary();
      if (pack && pack.exists) pmtilesBytes = Number(pack.sizeBytes || 0);
    }
    const azmapBytes = (global.AzMapPacks && typeof global.AzMapPacks.getTotalSizeBytes === "function")
      ? global.AzMapPacks.getTotalSizeBytes() : 0;
    const onlineBytes = _lastOnlineCacheBytes || 0;
    return {
      pmtilesBytes: pmtilesBytes,
      pmtilesFiles: pmtilesFiles,
      azmapBytes: azmapBytes,
      onlineBytes: onlineBytes,
      totalBytes: pmtilesBytes + azmapBytes + onlineBytes
    };
  }

  async function renderHealthPanel() {
    const box = document.getElementById("azGuideHealthPanel");
    if (!box) return;
    const stats = await readDeviceStatsSafe();
    const weights = await getOfflineTotalBreakdown();
    const totalGb = Number(stats.totalMem || 0) / (1024 * 1024 * 1024);
    const availMemMb = Math.round(Number(stats.availMem || 0) / (1024 * 1024));
    const totalMemMb = Math.round(Number(stats.totalMem || 0) / (1024 * 1024));
    let profile = "Completo";
    let tip = "Aparelho com folga para base regional, satélite em cache e vários pacotes .azmap.";
    if (stats.lowMemory || totalGb <= 3.1) {
      profile = "Leve";
      tip = "RAM reduzida: mantenha 1 ou 2 pacotes .azmap ativos por vez.";
    } else if (totalGb <= 5.5) {
      profile = "Intermediário";
      tip = "Perfil equilibrado para base regional e pacotes .azmap ativos.";
    }
    const avgMs = getAvgRenderMs();
    const renderTxt = avgMs != null ? (avgMs + " ms (média 5 cargas)") : "Aguardando carga do mapa";
    const diskTxt = stats.totalBytes > 0
      ? (fmtBytes(stats.availableBytes) + " livres de " + fmtBytes(stats.totalBytes))
      : "Estimativa indisponível";

    box.innerHTML =
      '<div class="flex items-center justify-between gap-2 mb-1.5">' +
        '<span class="text-[12px] font-bold text-[#C5A869]">Saúde e Desempenho</span>' +
        '<span class="text-[12px] font-semibold text-gray-300">Perfil ' + profile + '</span>' +
      '</div>' +
      '<div class="grid grid-cols-2 gap-1.5 text-[12px] text-gray-300">' +
        '<div>RAM livre: <strong class="text-white">' + availMemMb + '</strong> / ' + totalMemMb + ' MB</div>' +
        '<div>Disco livre: <strong class="text-white">' + diskTxt + '</strong></div>' +
        '<div>Renderização: <strong class="text-white">' + renderTxt + '</strong></div>' +
        '<div>Peso offline: <strong class="text-[#C5A869]">' + fmtBytes(weights.totalBytes) + '</strong></div>' +
      '</div>' +
      '<div class="text-[12px] text-gray-400 mt-1">' +
        'Base .pmtiles: ' + fmtBytes(weights.pmtilesBytes) + ' • Pacotes .azmap: ' + (weights.azmapBytes > 0 ? fmtBytes(weights.azmapBytes) : '0 KB (nenhum)') + ' • Cache online: ' + fmtBytes(weights.onlineBytes) +
      '</div>' +
      '<div class="text-[12px] text-[#C5A869]/90 mt-1 mb-2">' + tip + '</div>' +
      '<div class="flex flex-wrap gap-1.5">' +
        '<button type="button" id="azHealthRefreshBtn" class="px-2.5 py-1 rounded bg-[#161616] border border-[#C5A869]/50 text-[#C5A869] text-[12px] font-bold cursor-pointer">Atualizar</button>' +
        '<button type="button" id="azHealthTestGpsBtn" class="px-2.5 py-1 rounded bg-[#161616] border border-[rgba(255,255,255,0.08)] text-gray-200 text-[12px] font-bold cursor-pointer">Testar GPS</button>' +
        '<button type="button" id="azHealthTestNetBtn" class="px-2.5 py-1 rounded bg-[#161616] border border-[rgba(255,255,255,0.08)] text-gray-200 text-[12px] font-bold cursor-pointer">Testar Rede</button>' +
        '<button type="button" id="azHealthCheckOffBtn" class="px-2.5 py-1 rounded bg-[#161616] border border-[rgba(255,255,255,0.08)] text-gray-200 text-[12px] font-bold cursor-pointer">Validar Offline</button>' +
        '<button type="button" id="azHealthClearCacheBtn" class="px-2.5 py-1 rounded bg-[#1C0C0C] border border-red-500/45 text-red-300 text-[12px] font-bold cursor-pointer">Limpar Cache</button>' +
      '</div>' +
      '<div id="azHealthDiagResult" class="text-[12px] font-mono text-gray-300 mt-1.5"></div>';

    const setDiag = function (msg, color) {
      const el = document.getElementById("azHealthDiagResult");
      if (!el) return;
      el.textContent = msg;
      el.style.color = color || "#D1D5DB";
    };

    const refBtn = document.getElementById("azHealthRefreshBtn");
    if (refBtn) {
      refBtn.addEventListener("click", async function () {
        const t0 = performance.now();
        await renderHealthPanel();
        await renderSmartCleanup();
        setDiag("OK • Leitura atualizada em " + Math.round(performance.now() - t0) + " ms.", "#3FB950");
      });
    }

    const gpsBtn = document.getElementById("azHealthTestGpsBtn");
    if (gpsBtn) {
      gpsBtn.addEventListener("click", async function () {
        const t0 = performance.now();
        setDiag("Testando GPS...", "#C5A869");
        if (global.navigator && global.navigator.geolocation && typeof global.navigator.geolocation.getCurrentPosition === "function") {
          global.navigator.geolocation.getCurrentPosition(
            function (pos) {
              const dt = Math.round(performance.now() - t0);
              setDiag("OK (" + dt + " ms) • " + pos.coords.latitude.toFixed(5) + ", " + pos.coords.longitude.toFixed(5) + " (±" + Math.round(pos.coords.accuracy) + "m)", "#3FB950");
            },
            async function () {
              const bg = (global.AzTransport && typeof global.AzTransport.readLastBgFix === "function")
                ? await global.AzTransport.readLastBgFix() : null;
              if (bg && bg.hasFix) {
                setDiag("Cache nativo • " + Number(bg.lat).toFixed(5) + ", " + Number(bg.lng).toFixed(5), "#C5A869");
              } else {
                setDiag("Sem sinal GPS ou permissão negada.", "#FCA5A5");
              }
            },
            { enableHighAccuracy: true, timeout: 4500, maximumAge: 10000 }
          );
        } else {
          setDiag("Geolocalização indisponível neste ambiente.", "#FCA5A5");
        }
      });
    }

    const netBtn = document.getElementById("azHealthTestNetBtn");
    if (netBtn) {
      netBtn.addEventListener("click", async function () {
        const t0 = performance.now();
        const health = await refreshNetStatusUi();
        const via = (global.AzTransport && typeof global.AzTransport.selectActiveTransport === "function")
          ? global.AzTransport.selectActiveTransport() : "MQTT";
        const dt = Math.round(performance.now() - t0);
        setDiag(health.state + " (" + dt + " ms) • Via: " + via + " • Fila: " + health.pendingPts + " pts", health.color);
      });
    }

    const offBtn = document.getElementById("azHealthCheckOffBtn");
    if (offBtn) {
      offBtn.addEventListener("click", async function () {
        const t0 = performance.now();
        let cacheOk = false;
        try {
          if (typeof caches !== "undefined") {
            const keys = await caches.keys();
            cacheOk = keys.some(function (k) { return k.indexOf("azimute-app-shell") === 0; });
          }
        } catch (_) {}
        let idbOk = false;
        try {
          if (global.AzIdb && typeof global.AzIdb.open === "function") {
            await global.AzIdb.open();
            idbOk = true;
          }
        } catch (_) {}
        const pack = await getPackSummary();
        const dt = Math.round(performance.now() - t0);
        setDiag("SW: " + (cacheOk ? "OK" : "Ausente") + " • IDB: " + (idbOk ? "OK" : "Erro") + " • Base: " + (pack.available ? pack.sizeLabel : "Ausente") + " (" + dt + " ms)", (cacheOk && idbOk) ? "#3FB950" : "#C5A869");
      });
    }

    const clrBtn = document.getElementById("azHealthClearCacheBtn");
    if (clrBtn) {
      clrBtn.addEventListener("click", async function () {
        await clearOnlineTileCache();
        await renderHealthPanel();
        setDiag("OK • Cache de tiles online limpo.", "#3FB950");
      });
    }
  }

  async function renderSmartCleanup() {
    const box = document.getElementById("azGuideCleanupBox");
    if (!box) return;
    const stats = await readDeviceStatsSafe();
    const weights = await getOfflineTotalBreakdown();
    const freePct = stats.totalBytes > 0 ? (stats.availableBytes / stats.totalBytes) : 1;
    const lowDisk = (stats.totalBytes > 0 && (freePct < 0.15 || stats.availableBytes < 1.5 * 1024 * 1024 * 1024));
    const heavyOffline = weights.totalBytes > 500 * 1024 * 1024;
    const stalePacks = (global.AzMapPacks && typeof global.AzMapPacks.getPacksForCleanup === "function")
      ? global.AzMapPacks.getPacksForCleanup(30) : [];

    if (!lowDisk && !heavyOffline && !stalePacks.length) {
      box.innerHTML = '<div class="text-[12px] text-gray-400">Armazenamento offline saudavel. Nenhuma limpeza sugerida no momento.</div>';
      return;
    }

    const reason = lowDisk
      ? "Espaco interno baixo (" + fmtBytes(stats.availableBytes) + " livres)."
      : (heavyOffline ? "Peso offline acima de 500 MB (" + fmtBytes(weights.totalBytes) + ")." : "Pacotes .azmap sem uso ha mais de 30 dias.");

    let listHtml = "";
    stalePacks.slice(0, 6).forEach(function (p) {
      listHtml +=
        '<div class="flex items-center justify-between gap-2 py-1 border-b border-[rgba(255,255,255,0.08)] text-[12px]">' +
          '<span class="truncate text-gray-200">' + (p.title || p.id) + ' (' + fmtBytes(p.sizeBytes) + ')</span>' +
          '<button type="button" data-clean-pack="' + p.id + '" class="px-2 py-0.5 rounded border border-red-500/40 text-red-300 text-[12px]">Remover</button>' +
        '</div>';
    });

    box.innerHTML =
      '<div class="text-[12px] font-bold text-[#C5A869] mb-1">Limpeza sugerida</div>' +
      '<div class="text-[12px] text-gray-300 mb-1.5">' + reason + '</div>' +
      (listHtml || '<div class="text-[12px] text-gray-400">Pacotes ativos estao protegidos. Voce pode limpar o cache de tiles online acima se desejar liberar espaco.</div>');

    box.querySelectorAll("button[data-clean-pack]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const pid = btn.getAttribute("data-clean-pack");
        if (!pid || !global.AzMapPacks) return;
        if (typeof global.confirm === "function" && !global.confirm("Remover o pacote vetorial antigo?")) return;
        await global.AzMapPacks.deletePack(pid);
        renderHealthPanel();
        renderSmartCleanup();
      });
    });
  }

  async function initTerritorialFocusControls() {
    const tabsWrap = document.getElementById("azFocusCatTabs");
    const searchInp = document.getElementById("azFocusSearchInp");
    const listWrap = document.getElementById("azFocusQuickList");
    if (!tabsWrap || !listWrap) return;

    const units = await loadUnitsForCacheLabel();
    const extraUnits = (typeof global.AZIMUTE_UNIDADES_POLICIAIS !== "undefined" && Array.isArray(global.AZIMUTE_UNIDADES_POLICIAIS))
      ? global.AZIMUTE_UNIDADES_POLICIAIS : [];
    const allRaw = units.concat(extraUnits);

    const byCat = { bpm: [], cia: [], locais: [] };
    const seen = new Set();

    allRaw.forEach(function (u) {
      if (!u || !u.nome) return;
      const lat = Number(u.lat), lon = Number(u.lon !== undefined ? u.lon : u.lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
      const name = String(u.nome).trim();
      const key = name.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);

      const isLocal = u.tipo === "estadio" || /mineir[aã]o|mineirinho|hall principal|port[aã]o 0?3|esplanada|arena mrv|independ[eê]ncia/i.test(name);
      const isCia = !isLocal && /\bcia\b/i.test(name) && !/\bbpm\b.*sede/i.test(name);
      const item = { name: name, lat: lat, lon: lon };
      if (isLocal) byCat.locais.push(item);
      else if (isCia) byCat.cia.push(item);
      else byCat.bpm.push(item);
    });

    byCat.bpm.sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR", { numeric: true }); });
    byCat.cia.sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR", { numeric: true }); });
    byCat.locais.sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR", { numeric: true }); });

    let activeCat = "bpm";

    function renderQuickList() {
      const q = String((searchInp && searchInp.value) || "").trim().toLowerCase();
      const pool = q
        ? byCat.bpm.concat(byCat.cia, byCat.locais).filter(function (it) { return it.name.toLowerCase().indexOf(q) >= 0; })
        : (byCat[activeCat] || []);

      if (!pool.length) {
        listWrap.innerHTML = '<div class="text-[12px] text-gray-400">Nenhum local encontrado.</div>';
        return;
      }

      listWrap.innerHTML = "";
      pool.slice(0, 30).forEach(function (it) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "px-2.5 py-1 rounded-lg bg-[#161616] border border-[rgba(255,255,255,0.08)] hover:border-[#C5A869] text-[12px] text-gray-200 cursor-pointer text-left";
        btn.textContent = it.name;
        btn.addEventListener("click", function () {
          const pad = 0.014;
          _currentFocusAreaKey = it.name;
          showGeoBoxesOnMap([{ bbox: [it.lon - pad, it.lat - pad, it.lon + pad, it.lat + pad], label: it.name }]);
        });
        listWrap.appendChild(btn);
      });
    }

    tabsWrap.querySelectorAll("button[data-fcat]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeCat = btn.getAttribute("data-fcat") || "bpm";
        tabsWrap.querySelectorAll("button[data-fcat]").forEach(function (b) {
          const on = b.getAttribute("data-fcat") === activeCat;
          b.style.borderColor = on ? "#C5A869" : "rgba(255,255,255,0.08)";
          b.style.color = on ? "#C5A869" : "#D1D5DB";
        });
        renderQuickList();
      });
    });

    if (searchInp) searchInp.addEventListener("input", renderQuickList);
    renderQuickList();
  }

  const CATALOG_URL_KEY = "az_regional_catalog_url_v1";
  let _catalogCandidate = null;
  let _catalogStatusMsg = "";

  function getCatalogUrl() {
    try { return String(localStorage.getItem(CATALOG_URL_KEY) || "").trim(); } catch (_) { return ""; }
  }

  function setCatalogUrl(url) {
    try { localStorage.setItem(CATALOG_URL_KEY, String(url || "").trim()); } catch (_) {}
  }

  async function checkRegionalCatalogUpdate(manualTrigger) {
    const url = getCatalogUrl();
    if (!url) {
      _catalogCandidate = null;
      _catalogStatusMsg = manualTrigger ? "Informe a URL do catalog.json para checar atualizacoes." : "";
      renderCatalogUpdateBox();
      return null;
    }
    const stats = await readDeviceStatsSafe();
    if (!stats.isWifiConnected && !manualTrigger) {
      return null;
    }
    try {
      const resp = await fetch(url, { cache: "no-store" });
      if (!resp.ok) throw new Error("HTTP " + resp.status);
      const data = await resp.json();
      const entries = Array.isArray(data && data.packs) ? data.packs : (Array.isArray(data) ? data : [data]);
      const entry = entries.find(function (e) {
        return e && e.url && (e.id === "az-bh-rmbh" || e.layerType === "base-vector" || entries.length === 1);
      });
      if (!entry) {
        _catalogCandidate = null;
        _catalogStatusMsg = "Nenhum pacote regional encontrado no catalogo.";
        renderCatalogUpdateBox();
        return null;
      }
      const weights = await getOfflineTotalBreakdown();
      const localPack = (weights.pmtilesFiles || []).find(function (f) {
        return f.id === entry.id || f.fileName === "bh-rmbh.pmtiles";
      });
      const sameVer = localPack && String(localPack.version || "") === String(entry.version || "");
      const sameSha = localPack && entry.sha256 && String(localPack.sha256 || "").toLowerCase() === String(entry.sha256 || "").toLowerCase();
      if (localPack && sameVer && (!entry.sha256 || sameSha)) {
        _catalogCandidate = null;
        _catalogStatusMsg = "Base regional atualizada (v" + (entry.version || "1.0") + ").";
      } else {
        _catalogCandidate = entry;
        _catalogStatusMsg = "Atualizacao disponivel: v" + (entry.version || "1.0") + " (" + fmtBytes(entry.sizeBytes) + ").";
      }
      renderCatalogUpdateBox();
      return _catalogCandidate;
    } catch (err) {
      _catalogCandidate = null;
      _catalogStatusMsg = "Falha ao consultar catalogo: " + (err && err.message ? err.message : "offline");
      renderCatalogUpdateBox();
      return null;
    }
  }

  async function downloadRegionalCatalogEntry(entry) {
    if (!entry || !entry.url) return false;
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (!plug || typeof plug.downloadRegionalPackWifiOnly !== "function") {
      _catalogStatusMsg = "Download em stream nativo disponivel apenas no app Android.";
      renderCatalogUpdateBox();
      return false;
    }
    const stats = await readDeviceStatsSafe();
    let allowMobile = false;
    if (!stats.isWifiConnected) {
      const sizeMb = (Number(entry.sizeBytes || 0) / (1024 * 1024)).toFixed(1);
      if (typeof global.confirm !== "function" ||
          !global.confirm("Sem Wi-Fi. Baixar pacote regional de " + sizeMb + " MB usando dados moveis?")) {
        _catalogStatusMsg = "Download adiado ate conectar ao Wi-Fi.";
        renderCatalogUpdateBox();
        return false;
      }
      allowMobile = true;
    }
    _catalogStatusMsg = "Baixando em stream (.part) com validacao SHA-256...";
    renderCatalogUpdateBox();
    try {
      const res = await plug.downloadRegionalPackWifiOnly({
        url: entry.url,
        fileName: "bh-rmbh.pmtiles",
        expectedSha256: entry.sha256 || "",
        sizeBytes: Number(entry.sizeBytes || 0),
        version: String(entry.version || "1.0"),
        packId: String(entry.id || "az-bh-rmbh"),
        allowMobile: allowMobile
      });
      if (res && res.updated) {
        _catalogCandidate = null;
        _catalogStatusMsg = "Base regional atualizada para v" + (res.version || entry.version || "1.0") + ".";
        await syncSettingsUi();
        await renderHealthPanel();
        renderCatalogUpdateBox();
        return true;
      }
    } catch (err) {
      _catalogStatusMsg = "Erro no download: " + (err && err.message ? err.message : "falha");
      renderCatalogUpdateBox();
    }
    return false;
  }

  let _offlineInfoTimer = null;

  function toggleOfflineHelpInfo(forceState) {
    const box = document.getElementById("azOfflineInfoBox");
    if (!box) return;
    if (_offlineInfoTimer) {
      clearTimeout(_offlineInfoTimer);
      _offlineInfoTimer = null;
    }
    const willShow = typeof forceState === "boolean" ? forceState : box.classList.contains("hidden");
    box.classList.toggle("hidden", !willShow);
    if (willShow) {
      _offlineInfoTimer = setTimeout(function () {
        const el = document.getElementById("azOfflineInfoBox");
        if (el) el.classList.add("hidden");
        _offlineInfoTimer = null;
      }, 15000);
    }
  }

  function renderCatalogUpdateBox() {
    const box = document.getElementById("azGuideCatalogUpdateBox");
    if (!box) return;
    const packsCount = (global.AzMapPacks && typeof global.AzMapPacks.listPacks === "function")
      ? global.AzMapPacks.listPacks().length
      : 0;
    box.innerHTML =
      '<div class="flex flex-wrap items-center justify-between gap-2">' +
        '<div class="min-w-0">' +
          '<div class="text-[12px] font-bold text-[#C5A869]">My Maps e Croquis (.kml / .kmz / .azmap)</div>' +
          '<div id="azGuideCroquisStatus" class="text-[12px] text-[#A8A8A8]">' + packsCount + ' pacote(s) carregado(s)</div>' +
        '</div>' +
        '<div class="flex flex-wrap gap-2">' +
          '<label class="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#161616] border border-[#C5A869]/50 text-[#C5A869] text-[12px] font-bold inline-flex items-center cursor-pointer">+ Importar KML/KMZ<input id="azGuideCroquiInp" type="file" accept=".kml,.kmz,.azmap,.json" class="hidden" /></label>' +
          '<button type="button" id="azGuideCroquisManageBtn" class="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#161616] border border-[rgba(255,255,255,0.08)] text-[#F2F2F2] text-[12px] font-bold cursor-pointer">Gerenciar</button>' +
        '</div>' +
      '</div>';

    const croquiInp = document.getElementById("azGuideCroquiInp");
    if (croquiInp) {
      croquiInp.addEventListener("change", async function () {
        const f = croquiInp.files && croquiInp.files[0];
        if (!f || !global.AzMapPacks || typeof global.AzMapPacks.importSingleFile !== "function") return;
        const st = document.getElementById("azGuideCroquisStatus");
        try {
          if (st) st.textContent = "Importando " + f.name + "...";
          await global.AzMapPacks.importSingleFile(f);
          renderCatalogUpdateBox();
        } catch (err) {
          if (st) st.textContent = "Erro: " + (err && err.message ? err.message : "arquivo inválido");
        }
        croquiInp.value = "";
      });
    }
    const manageBtn = document.getElementById("azGuideCroquisManageBtn");
    if (manageBtn) {
      manageBtn.addEventListener("click", function () {
        if (global.AzMapPacks && typeof global.AzMapPacks.openPopover === "function") {
          if (typeof global.showView === "function") global.showView("gps");
          setTimeout(function () { global.AzMapPacks.openPopover(); }, 80);
        }
      });
    }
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
    toggleOfflineHelpInfo: toggleOfflineHelpInfo,
    showRegionalBboxOnMap: showRegionalBboxOnMap,
    removeNativePmtilesPack: removeNativePmtilesPack,
    refreshOnlineTileCacheAreas: refreshOnlineTileCacheAreas,
    showCachedAreasOnMap: showCachedAreasOnMap,
    clearOnlineTileCache: clearOnlineTileCache,
    initFuncoesWebAccessBox: initFuncoesWebAccessBox,
    copyPublicAccessUrl: copyPublicAccessUrl,
    recordIdleLoadMs: recordIdleLoadMs,
    getAvgRenderMs: getAvgRenderMs,
    renderHealthPanel: renderHealthPanel,
    renderSmartCleanup: renderSmartCleanup,
    initTerritorialFocusControls: initTerritorialFocusControls,
    checkRegionalCatalogUpdate: checkRegionalCatalogUpdate,
    downloadRegionalCatalogEntry: downloadRegionalCatalogEntry,
    renderCatalogUpdateBox: renderCatalogUpdateBox
  };

  if (typeof global.setInterval === "function") {
    global.setInterval(function () {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      refreshNetStatusUi();
    }, 8000);
  }

  if (typeof global.addEventListener === "function") {
    global.addEventListener("az:packs_updated", function () {
      renderHealthPanel();
      renderSmartCleanup();
    });
  }

  const _aprsRxFeatures = [];

  function applyAprsRxLayerToMap(m) {
    if (!m || typeof m.getSource !== "function" || !_aprsRxFeatures.length) return false;
    const fc = { type: "FeatureCollection", features: _aprsRxFeatures };
    try {
      const srcId = "az-aprs-rx-src";
      if (m.getSource(srcId)) {
        m.getSource(srcId).setData(fc);
      } else {
        m.addSource(srcId, { type: "geojson", data: fc });
        m.addLayer({
          id: "az-aprs-rx-pt",
          type: "circle",
          source: srcId,
          paint: { "circle-radius": 7, "circle-color": "#C5A869", "circle-stroke-width": 2, "circle-stroke-color": "#0D0D0D" }
        });
        m.addLayer({
          id: "az-aprs-rx-lbl",
          type: "symbol",
          source: srcId,
          layout: {
            "text-field": ["get", "title"],
            "text-font": ["Noto Sans Regular"],
            "text-size": 11,
            "text-offset": [0, 1.3],
            "text-anchor": "top"
          },
          paint: { "text-color": "#C5A869", "text-halo-color": "#0D0D0D", "text-halo-width": 1.5 }
        });
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function plotAprsPacketOnMap(pkt) {
    if (!pkt || !Number.isFinite(Number(pkt.lat)) || !Number.isFinite(Number(pkt.lng))) return false;
    const tsMs = Number(pkt.timestampMs || Date.now());
    const timeLabel = new Date(tsMs).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    const title = String(pkt.qra || pkt.src || "APRS") + " • APRS K1 • " + timeLabel;
    const feat = {
      type: "Feature",
      properties: { title: title, src: String(pkt.src || "APRS K1"), ts: tsMs },
      geometry: { type: "Point", coordinates: [Number(pkt.lng), Number(pkt.lat)] }
    };
    const idx = _aprsRxFeatures.findIndex(function (f) { return f.properties.src === feat.properties.src; });
    if (idx >= 0) _aprsRxFeatures[idx] = feat;
    else _aprsRxFeatures.push(feat);

    const m = global.azGeoMap || global.AzGeoMap;
    if (!m || typeof m.getSource !== "function") return true;
    if (m.isStyleLoaded && m.isStyleLoaded()) applyAprsRxLayerToMap(m);
    else m.once("style.load", function () { applyAprsRxLayerToMap(m); });
    return true;
  }

  if (typeof global.addEventListener === "function") {
    global.addEventListener("az:map_core_ready", function (ev) {
      const m = ev && ev.detail && ev.detail.map;
      if (!m) return;
      if (m.isStyleLoaded && m.isStyleLoaded()) applyAprsRxLayerToMap(m);
      m.on("style.load", function () { applyAprsRxLayerToMap(m); });
    });
  }

  if (typeof document !== "undefined") {
    const bootOfflineUi = function () {
      bindOfflineRouteInterception();
      syncOfflineBadge();
      syncSettingsUi();
      refreshOnlineTileCacheAreas();
      renderHealthPanel();
      renderSmartCleanup();
      initTerritorialFocusControls();
      renderCatalogUpdateBox();
      if (getCatalogUrl()) checkRegionalCatalogUpdate(false);
      if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.on === "function") {
        global.AzRuntime.events.on("aprs:packet", plotAprsPacketOnMap);
        global.AzRuntime.events.on("transport:route-updated", function () { refreshNetStatusUi(); });
      }
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bootOfflineUi);
    } else {
      bootOfflineUi();
    }
  }
})(window);
