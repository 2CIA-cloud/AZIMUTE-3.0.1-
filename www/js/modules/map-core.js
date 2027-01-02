/* AZIMUTE — js/modules/map-core.js (Mapa base MapLibre, gestos, GPS/Bussola, camadas, ORBE e roteamento) */

/* AZIMUTE — js/modules/map-layers.js (MapLibre, camadas, transicao leve sem blur, controles e interacoes do mapa) */

    window.azimuteToggleGeoDrawer = function () {
      const body = document.getElementById("azGeoDrawerBody");
      const btn = document.getElementById("azGeoDrawerToggle");
      const arrow = document.getElementById("azGeoDrawerArrow");
      if (!body) return;
      const open = body.classList.toggle("is-open");
      if (btn) btn.setAttribute("aria-expanded", open ? "true" : "false");
      if (arrow) arrow.textContent = open ? "FECHAR -" : "ABRIR +";
      if (open && !document.body.classList.contains("az-map-expanded") && typeof window.azEnsureReducedLightMap === "function") {
        try { window.azEnsureReducedLightMap(); } catch (_) {}
      }
      if (window.azimuteUpdateRadarHudVisibility) {
        window.azimuteUpdateRadarHudVisibility();
      }
      if (window.AzTac && typeof window.AzTac.updateHud === "function") {
        try { window.AzTac.updateHud(); } catch (_) {}
      }
      if (open && window.azimuteGeoInvalidate) {
        window.azimuteGeoInvalidate();
        setTimeout(() => { if (window.azimuteGeoInvalidate) window.azimuteGeoInvalidate(); }, 90);
      }
    };

function initAzimuteGeo() {
  const mapEl = document.getElementById("azGeoMap");
  if (!mapEl) return;
  try { ensureQuadranteCardMounted(); } catch (_) {}
  if (window.__azimuteGeoInitialized) {
    if (window.azGeoMap && typeof window.azGeoMap.resize === "function" && mapEl.clientWidth > 0 && mapEl.clientHeight > 0) {
      window.azGeoMap.resize();
    }
    return;
  }
  if (typeof maplibregl === "undefined") {
    let maplibreScript = document.getElementById("az-maplibre-loader");
    if (!maplibreScript) {
      maplibreScript = document.createElement("script");
      maplibreScript.id = "az-maplibre-loader";
      maplibreScript.src = "./vendor/maplibre-gl.js";
      maplibreScript.onload = () => initAzimuteGeo();
      maplibreScript.onerror = () => {
        try { maplibreScript.remove(); } catch (_) {}
        const statusEl = document.getElementById("azGeoStreet");
        if (statusEl) statusEl.textContent = "Motor do mapa indisponivel (verifique cache offline).";
      };
      document.head.appendChild(maplibreScript);
    } else if (!maplibreScript.dataset.azRebound) {
      maplibreScript.dataset.azRebound = "1";
      maplibreScript.addEventListener("load", () => initAzimuteGeo());
    }
    return;
  }
  if (mapEl.dataset.azReady === "1") return;

  const STYLE_URLS = {
    dark: "https://tiles.openfreemap.org/styles/dark",
    light: "https://tiles.openfreemap.org/styles/liberty",
    satellite: "https://tiles.openfreemap.org/styles/dark",
    mono: "https://tiles.openfreemap.org/styles/dark"
  };

  const OVERPASS_MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter"
  ];

  const LAYER_META = {
    unidades: { label: "Unidade", color: "#C5A869" },
    hospitais: { label: "Hospital", color: "#EF4444" },
    bscs: { label: "BSC", color: "#38BDF8" },
    deplans: { label: "Deplan", color: "#4ADE80" },
    estadios: { label: "Estadio / Arena", color: "#F59E0B" },
    extra: { label: "Ponto", color: "#F2F0EA" }
  };

  function safeGetLs(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : v;
    } catch (_) {
      return fallback;
    }
  }

  let mapTheme = safeGetLs("az_geo_map_theme", "light") || "light";

  const searchInput = document.getElementById("azGeoSearchInput");
  const searchBtn = document.getElementById("azGeoSearchBtn");
  const searchResultsEl = document.getElementById("azGeoSearchResults");
  const centerFab = document.getElementById("azGeoCenterFab");
  const northBadge = document.getElementById("azGeoNorthBadge");
  const tiltBadge = document.getElementById("azGeoTiltBadge");
  const lockBadge = document.getElementById("azGeoLockBadge");
  const zoomInBtn = document.getElementById("azGeoZoomInBtn");
  const zoomOutBtn = document.getElementById("azGeoZoomOutBtn");
  const stageEl = document.getElementById("azGeoStage");
  const followBtn = document.getElementById("azGeoFollowBtn");
  const headingUpBtn = document.getElementById("azGeoHeadingUpBtn");
  const elevToggleBtn = document.getElementById("azGeoElevToggleBtn");
  const clearBtn = document.getElementById("azGeoClearBtn");
  const addPinBtn = document.getElementById("azGeoAddPinBtn");
  const layersToggleBtn = document.getElementById("azGeoLayersToggleBtn");
  const layersBox = document.getElementById("azGeoLayersBox");
  const layerChipsWrap = document.getElementById("azGeoLayerChips");
  const munToggleBtn = document.getElementById("azGeoMunToggleBtn");
  const cfgToggleBtn = document.getElementById("azGeoCfgToggleBtn");
  const munBox = document.getElementById("azGeoMunBox");
  const cfgBox = document.getElementById("azGeoCfgBox");
  const routeBox = document.getElementById("azGeoRouteBox");
  const tbtBar = document.getElementById("azGeoTbtBar");
  const tbtNextEl = document.getElementById("azGeoTbtNext");
  const tbtCurrentEl = document.getElementById("azGeoTbtCurrent");
  const stopRouteBtn = document.getElementById("azGeoStopRouteBtn");

  const pinForm = document.getElementById("azGeoPinForm");
  const pinCoordsLabel = document.getElementById("azGeoPinCoordsLabel");
  const pinTitleInput = document.getElementById("azGeoPinTitle");
  const pinNoteInput = document.getElementById("azGeoPinNote");
  const pinColorSelect = document.getElementById("azGeoPinColor");
  const savePinBtn = document.getElementById("azGeoSavePinBtn");
  const cancelPinBtn = document.getElementById("azGeoCancelPinBtn");
  const exportPinsBtn = document.getElementById("azGeoExportPinsBtn");
  const importPinsBtn = document.getElementById("azGeoImportPinsBtn");
  const importPinsInput = document.getElementById("azGeoImportPinsInput");
  const routeNowBtn = document.getElementById("azGeoRouteNowBtn");
  const startNavBtn = document.getElementById("azGeoStartNavBtn");
  const statusEl = document.getElementById("azGeoStatus");
  const targetEl = document.getElementById("azGeoTarget");
  const citiesWrap = document.getElementById("azGeoCities");
  const citiesLeft = document.getElementById("azGeoCitiesLeft");
  const citiesRight = document.getElementById("azGeoCitiesRight");
  const modesWrap = document.getElementById("azGeoModes");
  const themesWrap = document.getElementById("azGeoMapThemes");
  const colorsWrap = document.getElementById("azGeoArrowColors");

  const calScreenBadge = document.getElementById("azCalScreenBadge");
  const calRawDegEl = document.getElementById("azCalRawDeg");
  const calOffsetDegEl = document.getElementById("azCalOffsetDeg");
  const calFinalDegEl = document.getElementById("azCalFinalDeg");
  const calButtonsWrap = document.getElementById("azCalButtons");
  const calAlignFrontBtn = document.getElementById("azCalAlignFrontBtn");
  const calLockToggleBtn = document.getElementById("azCalLockToggleBtn");

  const radarHud = document.getElementById("azRadarHud");
  const radarExpandBtn = document.getElementById("azRadarExpandBtn");
  const radarNextStepEl = document.getElementById("azRadarNextStep");
  const radarCurrentViaEl = document.getElementById("azRadarCurrentVia");

  function getTacState() {
    return (window.AzTac && window.AzTac.tac) || window.azTacState || (window.azTacState = {});
  }

  function isStyleReady(m) {
    if (!m || typeof m.getStyle !== "function") return false;
    try {
      const st = m.getStyle();
      return Boolean(st && Array.isArray(st.layers) && st.layers.length > 0);
    } catch (_) {
      return false;
    }
  }

  const isMobileGpu = Boolean(window.Capacitor || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ""));
  let mapQualityMode = "auto";
  try {
    const qSaved = localStorage.getItem("az_map_quality_mode");
    if (qSaved === "auto" || qSaved === "high" || qSaved === "eco") mapQualityMode = qSaved;
  } catch (_) {}

  function isAdaptiveEcoActive(satOn) {
    return mapQualityMode === "eco" || (mapQualityMode === "auto" && isMobileGpu && Boolean(satOn));
  }

  function syncAdaptive3dLayer(tMap, satOn) {
    const mTarget = tMap || map;
    if (!mTarget || typeof mTarget.getLayer !== "function") return;
    const eco = isAdaptiveEcoActive(satOn);
    try {
      if (mTarget.getLayer("az-3d-buildings")) {
        mTarget.setLayerZoomRange("az-3d-buildings", eco ? 16.5 : 15.5, 24);
        mTarget.setPaintProperty("az-3d-buildings", "fill-extrusion-opacity", eco ? 0.25 : (satOn ? 0.35 : 0.72));
      }
      if (mTarget.getLayer("az-hillshade-layer")) {
        const showHill = activeLayers.relevo && !(Boolean(satOn) && eco);
        mTarget.setLayoutProperty("az-hillshade-layer", "visibility", showHill ? "visible" : "none");
      }
    } catch (_) {}
  }

  const isNativeApk = Boolean(
    window.Capacitor &&
    typeof window.Capacitor.isNativePlatform === "function" &&
    window.Capacitor.isNativePlatform()
  );

  function getTargetPixelRatio(mode) {
    if (mode === "high") return Math.min(window.devicePixelRatio || 1.75, 2.0);
    if (mode === "eco") return 1.0;
    return isNativeApk ? Math.min(window.devicePixelRatio || 1.5, 1.5) : 1.25;
  }

  window.azGetMapQualityMode = function () { return mapQualityMode; };
  window.azSetMapQualityMode = function (mode) {
    mapQualityMode = (mode === "high" || mode === "eco") ? mode : "auto";
    try { localStorage.setItem("az_map_quality_mode", mapQualityMode); } catch (_) {}
    document.querySelectorAll("#azMapQualityChips [data-quality]").forEach((btn) => {
      btn.classList.toggle("is-on", btn.getAttribute("data-quality") === mapQualityMode);
    });
    const targetPixelRatio = getTargetPixelRatio(mapQualityMode);
    if (map && typeof map.setPixelRatio === "function") {
      try { map.setPixelRatio(targetPixelRatio); } catch (_) {}
    }
    const satOn = Boolean(getTacState().satMode);
    syncAdaptive3dLayer(map, satOn);
    if (window.AzRuntime && window.AzRuntime.events) {
      window.AzRuntime.events.emit("map:quality_changed", {
        mode: mapQualityMode,
        eco: isAdaptiveEcoActive(satOn),
        pixelRatio: targetPixelRatio
      });
    }
    return mapQualityMode;
  };
  function getPreferredStyleTextFont(targetMap) {
    try {
      const st = targetMap && typeof targetMap.getStyle === "function" ? targetMap.getStyle() : null;
      const layers = (st && Array.isArray(st.layers)) ? st.layers : [];
      for (let i = 0; i < layers.length; i++) {
        const tf = layers[i] && layers[i].layout && layers[i].layout["text-font"];
        if (Array.isArray(tf) && tf.length) return tf.slice();
      }
    } catch (_) {}
    return ["Noto Sans Regular"];
  }
  window.azGetPreferredMapFont = getPreferredStyleTextFont;

  if (typeof maplibregl !== "undefined" && maplibregl.Map && maplibregl.Map.prototype && !maplibregl.Map.prototype._azTextFontGuard) {
    maplibregl.Map.prototype._azTextFontGuard = true;
    const origAddLayer = maplibregl.Map.prototype.addLayer;
    maplibregl.Map.prototype.addLayer = function (layer, beforeId) {
      try {
        if (layer && layer.type === "symbol" && layer.layout && layer.layout["text-field"] !== undefined && !layer.layout["text-font"]) {
          const cloned = Object.assign({}, layer, {
            layout: Object.assign({}, layer.layout, { "text-font": getPreferredStyleTextFont(this) })
          });
          return origAddLayer.call(this, cloned, beforeId);
        }
      } catch (_) {}
      return origAddLayer.call(this, layer, beforeId);
    };
  }

  if (typeof maplibregl !== "undefined" && typeof maplibregl.setWorkerCount === "function") {
    try {
      const hc = Number(navigator.hardwareConcurrency || 4);
      maplibregl.setWorkerCount(isMobileGpu ? Math.min(2, Math.max(1, Math.floor(hc / 2))) : 2);
    } catch (_) {}
  }

  function buildDarkOfflineFallbackStyle() {
    if (window.AzMapOffline && typeof window.AzMapOffline.buildOfflineBaseStyle === "function") {
      return window.AzMapOffline.buildOfflineBaseStyle();
    }
    return {
      version: 8,
      sources: {},
      layers: [
        { id: "az-offline-bg", type: "background", paint: { "background-color": "#0D0D0D" } }
      ]
    };
  }

  const initialMapStyle = (navigator.onLine === false)
    ? buildDarkOfflineFallbackStyle()
    : ((window.AzMapOffline && typeof window.AzMapOffline.isOfflineActive === "function" && window.AzMapOffline.isOfflineActive())
      ? buildDarkOfflineFallbackStyle()
      : (STYLE_URLS[mapTheme] || STYLE_URLS.dark));
  const useOfflineAtBoot = initialMapStyle !== (STYLE_URLS[mapTheme] || STYLE_URLS.dark);
  mapEl.style.backgroundColor = "#0D0D0D";

  let savedCam = null;
  try {
    const rawCam = safeGetLs("az_geo_map_camera_v1", "");
    if (rawCam) {
      const parsedCam = JSON.parse(rawCam);
      if (parsedCam && Array.isArray(parsedCam.center) && parsedCam.center.length === 2 &&
          Number.isFinite(Number(parsedCam.center[0])) && Number.isFinite(Number(parsedCam.center[1]))) {
        savedCam = {
          center: [Number(parsedCam.center[0]), Number(parsedCam.center[1])],
          zoom: Number.isFinite(Number(parsedCam.zoom)) ? Number(parsedCam.zoom) : 13,
          bearing: Number.isFinite(Number(parsedCam.bearing)) ? Number(parsedCam.bearing) : 0,
          pitch: Number.isFinite(Number(parsedCam.pitch)) ? Number(parsedCam.pitch) : 0
        };
      }
    }
  } catch (_) {}

  function showMapDiagBadge(msg) {
    try {
      const stage = document.getElementById("azGeoStage");
      if (!stage) return;
      let b = document.getElementById("azMapDiagBadge");
      if (!msg) {
        if (b) b.remove();
        return;
      }
      if (!b) {
        b = document.createElement("div");
        b.id = "azMapDiagBadge";
        b.style.cssText = "position:absolute;left:50%;bottom:82px;transform:translateX(-50%);z-index:100045;background:rgba(13,13,13,0.9);border:1px solid #C5A869;color:#C5A869;padding:4px 10px;border-radius:8px;font:600 11px monospace;pointer-events:none;max-width:90%;text-align:center;";
        stage.appendChild(b);
      }
      b.textContent = msg;
    } catch (_) {}
  }

  let map;
  try {
    map = new maplibregl.Map({
      container: "azGeoMap",
      style: initialMapStyle,
      center: savedCam ? savedCam.center : [-43.9386, -19.9191],
      zoom: savedCam ? savedCam.zoom : 13,
      bearing: savedCam ? savedCam.bearing : 0,
      pitch: savedCam ? savedCam.pitch : 0,
      maxPitch: 58,
      antialias: false,
      fadeDuration: 180,
      refreshExpiredTiles: false,
      collectResourceTiming: false,
      renderWorldCopies: false,
      cancelPendingTileRequestsWhileZooming: false,
      maxTileCacheSize: isNativeApk ? 960 : (isMobileGpu ? 960 : 1280),
      maxTileCacheZoomLevels: 9,
      preserveDrawingBuffer: false,
      trackResize: true,
      pixelRatio: getTargetPixelRatio(mapQualityMode),
      dragRotate: true,
      touchZoomRotate: true,
      touchPitch: true,
      pitchWithRotate: true,
      attributionControl: false
    });
  } catch (mapInitErr) {
    showMapDiagBadge("Falha WebGL/Mapa: " + (mapInitErr && mapInitErr.message ? mapInitErr.message : "erro"));
    try { ensureQuadranteCardMounted(); } catch (_) {}
    return;
  }
  window.azGeoMap = map;
  window.__azimuteGeoInitialized = true;
  mapEl.dataset.azReady = "1";
  try { ensureQuadranteCardMounted(); } catch (_) {}

  try {
    let _azStyleLoadStartMs = performance.now();
    map.on("styledata", () => {
      _azStyleLoadStartMs = performance.now();
    });
    map.on("style.load", () => {
      if (window.AzMapPacks && typeof window.AzMapPacks.syncEnabledPacksToMap === "function") {
        window.AzMapPacks.syncEnabledPacksToMap(map);
      }
    });
    if (typeof ensureLocalDemArchive === "function") {
      ensureLocalDemArchive().catch(() => {});
    }
    map.on("idle", () => {
      if (_azStyleLoadStartMs > 0) {
        const elapsed = performance.now() - _azStyleLoadStartMs;
        _azStyleLoadStartMs = 0;
        if (window.AzMapOffline && typeof window.AzMapOffline.recordIdleLoadMs === "function") {
          window.AzMapOffline.recordIdleLoadMs(elapsed);
        }
      }
    });
    window.dispatchEvent(new CustomEvent("az:map_core_ready", { detail: { map: map } }));
  } catch (_) {}

  window.azApplyOfflineMapMode = function (mode) {
    try {
      if (!map) return;
      const shouldBeOffline = mode === "force_offline" || (window.AzMapOffline && window.AzMapOffline.isOfflineActive());
      if (shouldBeOffline) {
        map.setStyle(buildDarkOfflineFallbackStyle());
      } else {
        const targetStyle = STYLE_URLS[mapTheme] || STYLE_URLS.dark;
        map.setStyle(targetStyle);
      }
      if (window.AzMapOffline) window.AzMapOffline.syncOfflineBadge();
    } catch (_) {}
  };

  if (window.AzMapOffline) {
    window.AzMapOffline.syncOfflineBadge();
    if (!useOfflineAtBoot) {
      window.AzMapOffline.probeOnlineStyle(STYLE_URLS[mapTheme] || STYLE_URLS.dark, 2000).then((ok) => {
        if (!ok && map && window.AzMapOffline) {
          window.AzMapOffline.markOnlineStyleFailure("style_timeout_2s");
          try { map.setStyle(buildDarkOfflineFallbackStyle()); } catch (_) {}
        }
      });
    }
    map.on("error", (ev) => {
      try {
        const errMsg = ev && ev.error && ev.error.message ? String(ev.error.message) : "";
        if (/glyph|sprite|\.pbf/i.test(errMsg)) return;
        if (navigator.onLine === true && ((ev && ev.sourceId === "az-sat-src") || /mt[0-3]\.google\.com/i.test(errMsg))) return;
        if (!window.AzMapOffline.isOfflineActive() && /failed to fetch|network|abort|style|tile/i.test(errMsg)) {
          window.AzMapOffline.markOnlineStyleFailure(errMsg || "map_error");
          map.setStyle(buildDarkOfflineFallbackStyle());
        }
      } catch (_) {}
    });
  }

  let _azSaveCamTimer = null;
  const persistMapCameraState = () => {
    clearTimeout(_azSaveCamTimer);
    _azSaveCamTimer = setTimeout(() => {
      try {
        const c = map.getCenter();
        if (c && Number.isFinite(c.lng) && Number.isFinite(c.lat)) {
          localStorage.setItem("az_geo_map_camera_v1", JSON.stringify({
            center: [Number(c.lng.toFixed(6)), Number(c.lat.toFixed(6))],
            zoom: Number(map.getZoom().toFixed(2)),
            bearing: Number(map.getBearing().toFixed(1)),
            pitch: Number(map.getPitch().toFixed(1))
          }));
        }
      } catch (_) {}
    }, 250);
  };
  map.on("moveend", persistMapCameraState);
  map.on("zoomend", persistMapCameraState);

  try {
    if (map.dragRotate) map.dragRotate.enable();
    if (map.touchZoomRotate) {
      map.touchZoomRotate.enable();
      if (typeof map.touchZoomRotate.enableRotation === "function") map.touchZoomRotate.enableRotation();
    }
    if (map.touchPitch) map.touchPitch.enable();
    if (map.scrollZoom) map.scrollZoom.enable();
    if (map.dragPan) map.dragPan.enable();
  } catch (_) {}

  try {
    const canvas = map.getCanvas && map.getCanvas();
    if (canvas) {
      canvas.addEventListener("webglcontextlost", (ev) => {
        ev.preventDefault();
      }, false);
      canvas.addEventListener("webglcontextrestored", () => {
        try {
          map._azLastSetupStyle = null;
          map.resize();
          if (isStyleReady(map)) setupCustomMapLayers();
          map.triggerRepaint();
        } catch (_) {}
      }, false);
    }
  } catch (_) {}

  let _fallbackStyleApplied = false;
  function applyDarkOfflineFallbackStyle() {
    if (_fallbackStyleApplied || isStyleReady(map)) return;
    _fallbackStyleApplied = true;
    try {
      map.setStyle(buildDarkOfflineFallbackStyle());
    } catch (_) {}
  }
  setTimeout(() => {
    if (!isStyleReady(map)) applyDarkOfflineFallbackStyle();
  }, navigator.onLine === false ? 800 : 4200);
  map.on("load", () => { showMapDiagBadge(""); });
  map.on("error", (ev) => {
    if (_fallbackStyleApplied || isStyleReady(map)) return;
    if (ev && ev.error && /style|fetch|network|failed/i.test(String(ev.error.message || ev.error))) {
      showMapDiagBadge("Estilo remoto indisponivel; carregando fallback...");
      applyDarkOfflineFallbackStyle();
    }
  });

  function getActiveMap() {
    return map;
  }

  function ensure3dBuildingsLayer(tMap, satOn) {
    const target = tMap || map;
    if (!isStyleReady(target)) return;
    if (typeof window._azEnsure3dBuildings === "function") {
      window._azEnsure3dBuildings(target, satOn);
      return;
    }
    try {
      const st = target.getStyle();
      const bldLayer = st.layers.find((l) => (l["source-layer"] || "").toLowerCase().includes("building") && l.source);
      if (bldLayer && !target.getLayer("az-3d-buildings")) {
        const firstSymbol = st.layers.find((l) => l.type === "symbol");
        target.addLayer({
          id: "az-3d-buildings",
          source: bldLayer.source,
          "source-layer": bldLayer["source-layer"],
          type: "fill-extrusion",
          minzoom: 15.5,
          paint: {
            "fill-extrusion-color": satOn ? "#8C734B" : "#1F242D",
            "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 10],
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": satOn ? 0.34 : 0.65
          }
        }, firstSymbol ? firstSymbol.id : undefined);
      }
    } catch (_) {}
  }

  function syncTiltBadgeUi() {
    if (!tiltBadge) return;
    const is3d = map.getPitch() >= 20;
    tiltBadge.textContent = is3d ? "3D" : "2D";
    tiltBadge.classList.toggle("is-3d", is3d);
  }

  if (tiltBadge) {
    tiltBadge.addEventListener("click", (e) => {
      e.stopPropagation();
      const satOn = Boolean(getTacState().satMode);
      const target3dPitch = isAdaptiveEcoActive(satOn) ? 46 : 52;
      const nextPitch = map.getPitch() >= 20 ? 0 : target3dPitch;
      userTouchPauseUntil = Date.now() + 1200;
      if (nextPitch >= 20) {
        try { ensure3dBuildingsLayer(map, satOn); } catch (_) {}
        try { if (map.getLayer("az-3d-buildings")) map.setLayoutProperty("az-3d-buildings", "visibility", "visible"); } catch (_) {}
        syncAdaptive3dLayer(map, satOn);
      } else {
        try { if (map.getLayer("az-3d-buildings")) map.setLayoutProperty("az-3d-buildings", "visibility", "none"); } catch (_) {}
      }
      map.easeTo({ pitch: nextPitch, duration: 350, essential: true });
    });
  }
  map.on("pitch", syncTiltBadgeUi);
  map.on("pitchend", syncTiltBadgeUi);

  // Pré-carregamento direcional de tiles à frente da câmera / deslocamento (reduz tela branca ao avançar)
  const _azPrefetchedTiles = new Set();
  let _azLastPrefetchMs = 0;
  let _azPrefetchTimer = 0;
  function getActiveVectorTileTemplates() {
    const out = [];
    try {
      const caches = map.style && map.style.sourceCaches;
      if (caches) {
        Object.keys(caches).forEach((k) => {
          const sc = caches[k];
          const src = sc && (sc._source || sc.getSource?.());
          if (src && Array.isArray(src.tiles) && src.tiles.length && !/pmtiles/i.test(String(src.tiles[0]))) {
            out.push(String(src.tiles[0]));
          }
        });
      }
    } catch (_) {}
    return out;
  }
  function latLngToSlippy(lat, lng, z) {
    const n = Math.pow(2, z);
    const x = Math.floor(((lng + 180) / 360) * n);
    const latRad = (lat * Math.PI) / 180;
    const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n);
    return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)), z };
  }
  function prefetchForwardTiles() {
    if (document.hidden || (navigator && navigator.onLine === false)) return;
    if (!isNativeApk && /^http:\/\/127\.0\.0\.1:/i.test(window.location.href || "")) return;
    if (typeof azimuteCurrentViewId === "string" && azimuteCurrentViewId !== "gps") return;
    if (!isStyleReady(map)) return;
    const now = Date.now();
    if (now - _azLastPrefetchMs < 2500) return;
    const tpls = getActiveVectorTileTemplates();
    if (!tpls.length) return;
    _azLastPrefetchMs = now;
    const c = map.getCenter();
    const z = Math.min(15, Math.max(12, Math.floor(map.getZoom())));
    const brgDeg = Number.isFinite(map.getBearing()) ? map.getBearing() : stableHeading;
    const brgRad = ((brgDeg || 0) * Math.PI) / 180;
    const stepMeters = (map.getPitch() >= 20 || lastSpeed >= 4) ? 580 : 360;
    const cosLat = Math.max(0.25, Math.cos((c.lat * Math.PI) / 180));
    const projTile = function (distM, angleRad, zoomLvl) {
      const dLat = (Math.cos(angleRad) * distM) / 111320;
      const dLng = (Math.sin(angleRad) * distM) / (111320 * cosLat);
      return latLngToSlippy(c.lat + dLat, c.lng + dLng, zoomLvl);
    };
    const ahead = projTile(stepMeters, brgRad, z);
    const farAhead = projTile(stepMeters * 1.8, brgRad, z);
    const flankL = projTile(stepMeters * 1.15, brgRad - 0.45, z);
    const flankR = projTile(stepMeters * 1.15, brgRad + 0.45, z);
    const parentTile = { x: Math.floor(ahead.x / 2), y: Math.floor(ahead.y / 2), z: Math.max(10, z - 1) };
    const candidates = [ahead, farAhead, flankL, flankR, parentTile];
    let queued = 0;
    for (let i = 0; i < candidates.length && queued < 5; i++) {
      const tk = candidates[i];
      const key = `${tk.z}/${tk.x}/${tk.y}`;
      if (_azPrefetchedTiles.has(key)) continue;
      if (_azPrefetchedTiles.size > 560) _azPrefetchedTiles.clear();
      _azPrefetchedTiles.add(key);
      const url = tpls[0].replace("{z}", tk.z).replace("{x}", tk.x).replace("{y}", tk.y);
      if (!/^https?:\/\//i.test(url) || /127\.0\.0\.1|localhost/i.test(url)) continue;
      queued++;
      try { fetch(url, { mode: "cors" }).catch(() => {}); } catch (_) {}
    }
  }
  function scheduleForwardTilePrefetch() {
    if (_azPrefetchTimer) return;
    const exec = function () {
      _azPrefetchTimer = null;
      if (typeof requestIdleCallback === "function") {
        try { requestIdleCallback(prefetchForwardTiles, { timeout: 350 }); return; } catch (_) {}
      }
      prefetchForwardTiles();
    };
    _azPrefetchTimer = setTimeout(exec, 550);
  }
    map.on("moveend", scheduleForwardTilePrefetch);
  map.on("idle", scheduleForwardTilePrefetch);

  function safeMapResize() {
    if (!mapEl || mapEl.clientWidth <= 0 || mapEl.clientHeight <= 0) return;
    if (typeof azimuteCurrentViewId === "string" && azimuteCurrentViewId !== "gps") return;
    try { map.resize(); } catch (_) {}
  }

  let _resizeRafId = 0;
  function instantResizeMap() {
    if (_resizeRafId) return;
    _resizeRafId = requestAnimationFrame(() => {
      _resizeRafId = 0;
      safeMapResize();
    });
  }

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      instantResizeMap();
    });
    if (stageEl) ro.observe(stageEl);
    ro.observe(mapEl);
  }
  document.addEventListener("fullscreenchange", instantResizeMap);
  document.addEventListener("webkitfullscreenchange", instantResizeMap);
  window.addEventListener("resize", instantResizeMap);

  if (zoomInBtn) {
    zoomInBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      userTouchPauseUntil = Date.now() + 1200;
      map.zoomIn({ duration: 250 });
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      userTouchPauseUntil = Date.now() + 1200;
      map.zoomOut({ duration: 250 });
    });
  }

  let radarMap = null;
  let radarGpsMarker = null;
  let radarArrowSvg = null;
  function ensureRadarMap() {
    if (radarMap) return radarMap;
    const radarEl = document.getElementById("azRadarMiniMap");
    if (!radarEl || radarEl.clientWidth <= 0) return null;
    try {
      radarMap = new maplibregl.Map({
        container: "azRadarMiniMap",
        style: STYLE_URLS[mapTheme] || STYLE_URLS.dark,
        center: lastPos ? [lastPos[1], lastPos[0]] : [-43.9386, -19.9191],
        zoom: 16,
        bearing: 0,
        fadeDuration: 180,
        maxTileCacheSize: 40,
        maxTileCacheZoomLevels: 3,
        pixelRatio: 1,
        interactive: false,
        attributionControl: false
      });
      radarMap.on("style.load", () => {
        enhanceMapReadability(radarMap, mapTheme);
        ensureRouteLayers(radarMap, "az-radar-route-src", null, "az-radar-route-line", 4.5);
        if (activeRouteCoords.length) updateRouteSources();
      });
    } catch (_) {}
    return radarMap;
  }

  let lastPos = null;
  let prevTrackPos = null;
  let lastMainGpsKey = "";
  let lastMainGpsTs = 0;
  let lastAltitude = null;
  let lastAccuracy = null;
  let lastSpeed = 0;
  let lastGpsSpeedTimestamp = 0;
  let lastGpsHeading = null;
  let computedGpsCourse = null;
  let lastMoveTimestamp = 0;

  let compassSamples = [];
  let rawCompassHeading = 0;
  let _azHasCompassFix = false;
  let stableHeading = 0;
  let hasAbsoluteCompass = false;
  let userTouchPauseUntil = 0;
  let lastMapBearingApplied = 0;

  let calOffsetPortrait = parseInt(safeGetLs("az_cal_offset_portrait", "0") || "0", 10) || 0;
  let calOffsetLandscape = parseInt(safeGetLs("az_cal_offset_landscape", "0") || "0", 10) || 0;
  let isHeadingManuallyLocked = false;
  let handlingFreezeUntil = 0;
  let calToastTimer = null;

  let lastQuadHeading = null;
  let lastQuadUpdateTime = 0;
  let lastQuadStreetSource = "";
  let lastNetworkStreetsPos = null;
  let lastNetworkStreetsAtMs = 0;

  let animCurrentPos = null;
  let animStartPos = null;
  let animTargetPos = null;
  let animPosStartTime = 0;
  let animPosDuration = 700;
  let animUseLinearEasing = false;
  let lastFixIntervalMs = 900;
  let lastProcessedFixSeq = 0;
  let lastProcessedFixCoords = null;
  let lastProcessedFixAtMs = 0;
  let animVisualAngle = 0;
  let animLoopRunning = false;

  let gpsMarker = null;
  let gpsArrowEl = null;
  let gpsArrowSvg = null;
  let gpsArrowPoly = null;
  let gpsPulseEl = null;
  let gpsPulseEl2 = null;
  let destMarker = null;
  function createDestinoPinMarker(latNum, lngNum, title) {
    if (destMarker) { try { destMarker.remove(); } catch (_) {} destMarker = null; }
    const pinCol = getActiveOperatorColorHex() || "#C5A869";
    const tacRef = window.AzTac && window.AzTac.tac ? window.AzTac.tac : null;
    if (tacRef) {
      tacRef.pontosFuturos = tacRef.pontosFuturos || {};
      tacRef.pontosFuturos["local_destino"] = {
        id: "local_destino",
        active: true,
        lat: latNum,
        lng: lngNum,
        roadName: title || "DESTINO",
        colorHex: pinCol
      };
    }
    const allCount = (window.AzPinsManager && typeof window.AzPinsManager.getAllPins === "function")
      ? window.AzPinsManager.getAllPins().length
      : 1;
    const nextNum = "#" + String(Math.max(1, allCount)).padStart(2, "0");
    const destEl = document.createElement("div");
    destEl.removeAttribute("title");
    destEl.style.cssText = "position:relative;z-index:22;display:flex;flex-direction:column;align-items:center;pointer-events:auto;cursor:pointer;";
    destEl.innerHTML =
      '<div style="padding:2px 7px;border-radius:6px;background:#0D0D0D;border:1.5px solid #C5A869;color:#C5A869;font:900 10px monospace;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.85);">' + nextNum + ' \u2022 DESTINO</div>' +
      '<div style="width:28px;height:28px;margin-top:2px;border-radius:50%;background:#0D0D0D;border:1.5px solid #C5A869;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.85);">' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="' + pinCol + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 2v4"/><path d="M12 18v4"/><path d="M2 12h4"/><path d="M18 12h4"/></svg>' +
      '</div>';
    destMarker = new maplibregl.Marker({ element: destEl, anchor: "bottom" }).setLngLat([lngNum, latNum]).addTo(map);
    if (window.AzPinsManager && typeof window.AzPinsManager.renderOnMap === "function") {
      try { window.AzPinsManager.renderOnMap(); } catch (_) {}
    }
  }
  let pinMarkers = [];
  let followGps = safeGetLs("az_geo_follow_gps", "1") !== "0";
  let preferHeadingUp = safeGetLs("az_geo_heading_up", "1") !== "0";
  let headingUpMode = preferHeadingUp;
  let hasCompassReading = false;
  let pendingCenterRotateUntil = 0;
  let compassPriorityUntil = 0;
  let centerZoomFloorUntil = 0;
  let centerZoomFloorVal = 16.8;
  let firstGpsFix = !savedCam;
  let localPoints = [];

  let datasetPoints = {
    unidades: [],
    hospitais: [],
    bscs: [],
    deplans: [],
    estadios: []
  };
  let activeLayers = {
    unidades: safeGetLs("az_layer_unidades", "1") !== "0",
    hospitais: safeGetLs("az_layer_hospitais", "1") !== "0",
    bscs: safeGetLs("az_layer_bscs", "1") !== "0",
    deplans: safeGetLs("az_layer_deplans", "1") !== "0",
    estadios: safeGetLs("az_layer_estadios", "1") !== "0",
    relevo: safeGetLs("az_layer_relevo", "0") === "1",
    housenumber: safeGetLs("az_layer_housenumber", "1") !== "0"
  };

  const gpsKalmanFilter = (window.AzGpsFilter && typeof window.AzGpsFilter.createStationaryKalmanFilter === "function")
    ? window.AzGpsFilter.createStationaryKalmanFilter({ minMoveM: 5.0, minSpeedKmh: 1.2, highAccGateM: 20.0 })
    : null;

  let currentTravelMode = null;
  let routeFollowResolver = null;
  let pendingModeRoute = null;
  let routeFollowTimer = null;
  let routeFollowBusy = false;
  let currentDestination = null;
  let activeRouteDest = null;
  let activeRouteSteps = [];
  let activeRouteCoords = [];
  let isNavigationStarted = false;
  let lastRerouteTimestamp = 0;

  let arrowColor = safeGetLs("az_geo_arrow_color", "#C5A869") || "#C5A869";
  let showElevation = safeGetLs("az_geo_elev_enabled", "1") !== "0";

  let savedPins = [];
  try {
    savedPins = JSON.parse(localStorage.getItem("az_geo_pins_v1") || "[]");
    if (!Array.isArray(savedPins)) savedPins = [];
  } catch (e) {
    savedPins = [];
  }

  let pinDropMode = false;
  let pendingPinCoords = null;

  let lastStreetsFetchPos = null;
  let fetchingStreets = false;
  let retryStreetsTimer = null;
  let cachedCurrentStreet = "Via atual";
  let cachedNearbyStreets = [];
  let cachedVectorSegments = [];
  let cachedSectors = { front: null, right: null, rear: null, left: null };
  let cached8Sectors = [null, null, null, null, null, null, null, null];

  function prepareHiDpiCanvas(canvas) {
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const cssW = Math.max(10, Math.round(rect.width || canvas.clientWidth || 340));
    const cssH = Math.max(10, Math.round(rect.height || canvas.clientHeight || 220));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w: cssW, h: cssH };
  }

  function normalizeAngle(deg) {
    return ((deg % 360) + 360) % 360;
  }

  function shortestAngleDiff(fromDeg, toDeg) {
    let diff = (toDeg - fromDeg) % 360;
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    return diff;
  }

  function getNativeScreenAngle() {
    if (window.screen && window.screen.orientation && typeof window.screen.orientation.angle === "number") {
      return normalizeAngle(window.screen.orientation.angle);
    }
    if (typeof window.orientation === "number") {
      return normalizeAngle(window.orientation);
    }
    return 0;
  }

  function isLandscapeMode() {
    const ang = getNativeScreenAngle();
    if (ang === 90 || ang === 270) return true;
    return window.innerWidth > window.innerHeight;
  }

  try {
    if (!localStorage.getItem("az_cal_v773_clean")) {
      calOffsetPortrait = 0;
      calOffsetLandscape = 0;
      localStorage.setItem("az_cal_offset_portrait", "0");
      localStorage.setItem("az_cal_offset_landscape", "0");
      localStorage.setItem("az_cal_v773_clean", "1");
    }
  } catch (_) {}

  function getActiveCalibrationOffset() {
    return isLandscapeMode() ? calOffsetLandscape : calOffsetPortrait;
  }

  // Correcao permanente de +180 graus no calculo padrao do sensor invertido (calibragem 0 = norte real)
  let nativeHeadingCompDeg = 180;
  function setCompassSourceComp() {
    nativeHeadingCompDeg = 180;
  }
  function getCompensatedSensorHeading() {
    return normalizeAngle((rawCompassHeading + nativeHeadingCompDeg) % 360);
  }
  function getFinalHeading() {
    return normalizeAngle(getCompensatedSensorHeading() + getActiveCalibrationOffset());
  }
  window.AzimuteGetFinalHeading = getFinalHeading;
  window.AzimuteHasCompassFix = function () { return _azHasCompassFix && Number.isFinite(rawCompassHeading); };

  function setActiveCalibrationOffset(val) {
    let clean = ((val + 180) % 360 + 360) % 360 - 180;
    if (isLandscapeMode()) {
      calOffsetLandscape = clean;
      localStorage.setItem("az_cal_offset_landscape", String(clean));
    } else {
      calOffsetPortrait = clean;
      localStorage.setItem("az_cal_offset_portrait", String(clean));
    }
    updateCalibratorReadout();
    refreshStabilizedHeading(true);
  }

  function notifyCalibratorSaved(customLabel) {
    const off = getActiveCalibrationOffset();
    const offTxt = `${off >= 0 ? "+" : ""}${off}°`;
    if (calAlignFrontBtn) {
      calAlignFrontBtn.classList.remove("subtle");
      calAlignFrontBtn.classList.add("green");
      calAlignFrontBtn.textContent = customLabel || `✓ Salvo (${offTxt})`;
      clearTimeout(calToastTimer);
      calToastTimer = setTimeout(() => {
        calAlignFrontBtn.classList.remove("green");
        calAlignFrontBtn.classList.add("subtle");
        calAlignFrontBtn.textContent = "Gravar Frente Atual";
      }, 1800);
    }
    if (navigator.vibrate) navigator.vibrate(35);
    if (statusEl) statusEl.textContent = `Calibração salva (${offTxt})`;
  }

  function updateCalibratorReadout() {
    const landscape = isLandscapeMode();
    const off = getActiveCalibrationOffset();
    if (calScreenBadge) {
      calScreenBadge.textContent = landscape ? "Modo: Horizontal (GRID)" : "Modo: Vertical (Em pé)";
    }
    if (calRawDegEl) {
      calRawDegEl.textContent = `${String(Math.round(getCompensatedSensorHeading())).padStart(3, "0")}°`;
    }
    if (calOffsetDegEl) {
      calOffsetDegEl.textContent = `${off >= 0 ? "+" : ""}${off}°`;
    }
    if (calFinalDegEl) {
      calFinalDegEl.textContent = `${String(Math.round(stableHeading)).padStart(3, "0")}°`;
    }
  }

  function setHeadingLockState(locked) {
    isHeadingManuallyLocked = !!locked;
    if (lockBadge) {
      lockBadge.classList.toggle("is-locked", isHeadingManuallyLocked);
      let span = lockBadge.querySelector("span");
      if (!span) {
        span = document.createElement("span");
        lockBadge.textContent = "";
        lockBadge.appendChild(span);
      }
      span.textContent = isHeadingManuallyLocked ? "RUMO TRAVADO" : "RUMO LIVRE";
    }
    if (calLockToggleBtn) {
      calLockToggleBtn.textContent = isHeadingManuallyLocked ? "Destravar Rumo" : "Travar Rumo ao Digitar";
      calLockToggleBtn.classList.toggle("active", isHeadingManuallyLocked);
      calLockToggleBtn.classList.toggle("subtle", !isHeadingManuallyLocked);
    }
  }

  if (lockBadge) {
    lockBadge.addEventListener("click", (e) => {
      e.stopPropagation();
      setHeadingLockState(!isHeadingManuallyLocked);
    });
  }
  if (calLockToggleBtn) {
    calLockToggleBtn.addEventListener("click", () => {
      setHeadingLockState(!isHeadingManuallyLocked);
    });
  }

  if (searchInput) {
    searchInput.addEventListener("focus", () => {
      handlingFreezeUntil = Date.now() + 8000;
    });
  }

  if (calButtonsWrap) {
    calButtonsWrap.querySelectorAll("button").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (btn.hasAttribute("data-cal-reset")) {
          setActiveCalibrationOffset(0);
          notifyCalibratorSaved("✓ Zerado (0°)");
          return;
        }
        const delta = parseInt(btn.getAttribute("data-cal-delta") || "0", 10);
        setActiveCalibrationOffset(getActiveCalibrationOffset() + delta);
        notifyCalibratorSaved();
      });
    });
  }

  if (calAlignFrontBtn) {
    calAlignFrontBtn.classList.add("subtle");
    calAlignFrontBtn.addEventListener("click", () => {
      const baseSensor = getCompensatedSensorHeading();
      const diffToCurrentMap = Math.round(shortestAngleDiff(baseSensor, getMapBearing()));
      setActiveCalibrationOffset(diffToCurrentMap);
      notifyCalibratorSaved();
    });
  }

  function pushSmoothedCompass(newDeg) {
    compassSamples.push(newDeg);
    if (compassSamples.length > 8) compassSamples.shift();
    let sinSum = 0;
    let cosSum = 0;
    let w = 1;
    compassSamples.forEach((d) => {
      const r = (d * Math.PI) / 180;
      sinSum += Math.sin(r) * w;
      cosSum += Math.cos(r) * w;
      w *= 1.25;
    });
    return normalizeAngle((Math.atan2(sinSum, cosSum) * 180) / Math.PI);
  }

  function getMapBearing() {
    return normalizeAngle(map.getBearing());
  }

  function getQuadranteReferenceHeading() {
    const drawerOpen = document.getElementById("azGeoDrawerBody")?.classList.contains("is-open");
    const incOpen = false;
    if ((drawerOpen || incOpen) && map) {
      return getMapBearing();
    }
    return stableHeading;
  }

  let _lastCamEaseUntilMs = 0;
  let _lastCamEaseBearing = 0;
  function applyMapHeadingUp(headingDeg, forceInstant) {
    const tacSt = getTacState();
    if (!forceInstant && (tacSt.droneMode || tacSt._orbitActive || tacSt._searchCameraLock || Date.now() < userTouchPauseUntil || Date.now() < handlingFreezeUntil || isHeadingManuallyLocked)) {
      return;
    }
    const clean = normalizeAngle(headingDeg);
    const diffFromLast = Math.abs(shortestAngleDiff(lastMapBearingApplied, clean));
    const minBearingStep = isMovingCourseActive() ? 9 : 14;
    if (!forceInstant && diffFromLast < minBearingStep) return;
    if (!forceInstant && Date.now() < _lastCamEaseUntilMs && Math.abs(shortestAngleDiff(_lastCamEaseBearing, clean)) < 12) {
      return;
    }

    lastMapBearingApplied = clean;
    const camTgt = tacSt.cameraFocusTarget;
    const shouldKeepOpCenter = (followGps || camTgt === "operator") && camTgt !== "drone" && !tacSt._searchCameraLock && !tacSt.droneMode && !tacSt._orbitActive && lastPos && Date.now() >= userTouchPauseUntil;
    if (forceInstant) {
      _lastCamEaseUntilMs = 0;
      _lastCamEaseBearing = clean;
      map.stop();
      map.setBearing(clean, { azInternalRotate: true });
    } else {
      const durMs = isMovingCourseActive() ? 320 : 420;
      _lastCamEaseUntilMs = Date.now() + Math.min(durMs, 340);
      _lastCamEaseBearing = clean;
      const easeRot = {
        bearing: clean,
        duration: durMs,
        essential: true,
        easing: (t) => 1 - Math.pow(1 - t, 3)
      };
      if (shouldKeepOpCenter) {
        easeRot.center = [lastPos[1], lastPos[0]];
      }
      map.easeTo(easeRot, { azInternalRotate: true });
    }
    if (northBadge) {
      northBadge.style.transform = `rotate(${-clean}deg)`;
    }
  }

  function isMovingCourseActive() {
    const moveWindowMs = lastSpeed >= 0.85 ? 8000 : 2500;
    const recentlyMoved = Date.now() - lastMoveTimestamp < moveWindowMs && computedGpsCourse !== null;
    const recentSpeed = Date.now() - lastGpsSpeedTimestamp < 6000;
    const hasSpeed =
      recentSpeed &&
      lastSpeed >= 1.15 &&
      (computedGpsCourse !== null || (typeof lastGpsHeading === "number" && !Number.isNaN(lastGpsHeading) && lastSpeed >= 3.2));
    return recentlyMoved || hasSpeed;
  }

  function getTargetHeading(preferCompassOnFoot) {
    const baseSensor = normalizeAngle(rawCompassHeading);
    const compassVal = normalizeAngle(rawCompassHeading + getActiveCalibrationOffset());
    const finalCompassVal = getFinalHeading();
    const compassReliable = hasCompassReading && hasAbsoluteCompass;
    if ((preferCompassOnFoot || Date.now() < compassPriorityUntil) && compassReliable && lastSpeed < 2.2) {
      return finalCompassVal;
    }
    if (isMovingCourseActive()) {
      if (computedGpsCourse !== null) {
        if (typeof lastGpsHeading === "number" && !Number.isNaN(lastGpsHeading) && lastSpeed >= 3.2) {
          const dChip = Math.abs(shortestAngleDiff(computedGpsCourse, lastGpsHeading));
          if (dChip <= 65) {
            return normalizeAngle(computedGpsCourse + shortestAngleDiff(computedGpsCourse, lastGpsHeading) * 0.3);
          }
        }
        return normalizeAngle(computedGpsCourse);
      }
      if (typeof lastGpsHeading === "number" && !Number.isNaN(lastGpsHeading) && lastSpeed >= 3.2) {
        return normalizeAngle(lastGpsHeading);
      }
    }
    // Parado: so gira com bussola absoluta real; sem norte magnetico real, mantem rumo estavel sem girar/inverter
    if (compassReliable) {
      return finalCompassVal;
    }
    return stableHeading;
  }

  let lastHeadingRenderMs = 0;
  function refreshStabilizedHeading(forceSnap) {
    if (!forceSnap && (document.hidden || (typeof azimuteCurrentViewId === "string" && azimuteCurrentViewId !== "gps"))) {
      return;
    }
    if (!forceSnap && map && typeof map.isMoving === "function" && map.isMoving() && !headingUpMode) {
      return;
    }
    if (!forceSnap && (isHeadingManuallyLocked || Date.now() < handlingFreezeUntil)) {
      updateCalibratorReadout();
      return;
    }
    const nowHeadingMs = performance.now ? performance.now() : Date.now();
    if (!forceSnap && isMobileGpu && (nowHeadingMs - lastHeadingRenderMs) < 65) {
      return;
    }

    const moving = isMovingCourseActive();
    const target = getTargetHeading();
    const diff = shortestAngleDiff(stableHeading, target);
    const deadzone = moving ? 3 : 6;

    if (forceSnap || Math.abs(diff) >= deadzone) {
      lastHeadingRenderMs = nowHeadingMs;
      const factor = forceSnap ? 1 : moving ? 0.48 : 0.28;
      stableHeading = normalizeAngle(stableHeading + diff * factor);
      if (headingUpMode) {
        applyMapHeadingUp(stableHeading, !!forceSnap);
      }
      updateDirectionalIcons(!!forceSnap);
    }
    updateCalibratorReadout();
  }

  let _screenOriDebounce = null;
  function handleScreenOrientationChange() {
    if (_screenOriDebounce) return;
    _screenOriDebounce = setTimeout(() => {
      _screenOriDebounce = null;
      compassSamples = [];
      handlingFreezeUntil = Date.now() + 280;
      updateCalibratorReadout();
      instantResizeMap();
      setTimeout(() => {
        instantResizeMap();
        refreshStabilizedHeading(true);
      }, 300);
    }, 90);
  }
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.addEventListener === "function") {
    window.screen.orientation.addEventListener("change", handleScreenOrientationChange);
  } else {
    window.addEventListener("orientationchange", handleScreenOrientationChange);
  }

  function buildArrowSvg(color, deg, size) {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 32 32" style="transform: rotate(${deg}deg); display:block; filter: drop-shadow(0 1px 4px rgba(0,0,0,0.95));">
        <polygon points="16,2 27,28 16,22 5,28" fill="${color}" stroke="#0D0D0D" stroke-width="2" stroke-linejoin="round"/>
      </svg>
    `;
  }

  function buildPinSvg(color) {
    return `
      <svg width="26" height="32" viewBox="0 0 26 32" style="display:block; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.85));">
        <path d="M13 1C6.9 1 2 5.9 2 12c0 8.2 11 19 11 19s11-10.8 11-19c0-6.1-4.9-11-11-11z" fill="${color}" stroke="#0D0D0D" stroke-width="2"/>
        <circle cx="13" cy="12" r="4" fill="#0D0D0D"/>
      </svg>
    `;
  }

  function applyPulseVisualColor(hex) {
    const col = hex || arrowColor || "#3B82F6";
    const bgCol = col.startsWith("#") && col.length === 7 ? col + "44" : "rgba(59, 130, 246, 0.28)";
    [gpsPulseEl, gpsPulseEl2].forEach((el) => {
      if (!el) return;
      el.style.borderColor = col;
      el.style.background = bgCol;
    });
  }

  function triggerSmoothMarkerPulse() {
    if (!gpsArrowEl) return;
    gpsArrowEl.classList.remove("is-ping-burst");
    void gpsArrowEl.offsetWidth;
    gpsArrowEl.classList.add("is-ping-burst");
    setTimeout(() => {
      if (gpsArrowEl) gpsArrowEl.classList.remove("is-ping-burst");
    }, 1500);
  }
  window._azTriggerMarkerPulse = triggerSmoothMarkerPulse;

  let myArrowShape = safeGetLs("az_tac_my_shape", "triangulo") || "triangulo";
  const SELF_SHAPE_CYCLE = ["triangulo", "circulo", "quadrado", "hexagono", "losango"];
  function normalizeSelfShapeId(shapeId) {
    const s = String(shapeId || "").trim().toLowerCase();
    if (s === "triangulo" || s === "circulo" || s === "quadrado" || s === "hexagono" || s === "losango" || s === "quadrado_cruz") return s;
    return "triangulo";
  }
  function buildSelfMarkerShapeInner(shapeId, col) {
    const sh = normalizeSelfShapeId(shapeId);
    const tip = `<polygon data-az-shape-fill="1" points="16,1 21,8 11,8" fill="${col}" stroke="#0D0D0D" stroke-width="1.6" stroke-linejoin="round"/>`;
    if (sh === "quadrado") {
      return `${tip}<rect data-az-shape-fill="1" x="7" y="9" width="18" height="18" rx="2.5" fill="${col}" stroke="#0D0D0D" stroke-width="2"/>`;
    }
    if (sh === "circulo") {
      return `${tip}<circle data-az-shape-fill="1" cx="16" cy="18.5" r="9" fill="${col}" stroke="#0D0D0D" stroke-width="2"/>`;
    }
    if (sh === "hexagono") {
      return `${tip}<polygon data-az-shape-fill="1" points="16,8 25.6,13.3 25.6,23.7 16,29 6.4,23.7 6.4,13.3" fill="${col}" stroke="#0D0D0D" stroke-width="2" stroke-linejoin="round"/>`;
    }
    if (sh === "losango") {
      return `${tip}<polygon data-az-shape-fill="1" points="16,7.6 26.4,18.5 16,29.4 5.6,18.5" fill="${col}" stroke="#0D0D0D" stroke-width="2" stroke-linejoin="round"/>`;
    }
    if (sh === "quadrado_cruz") {
      return `${tip}<rect data-az-shape-fill="1" x="7" y="9" width="18" height="18" rx="2.2" fill="${col}" stroke="#0D0D0D" stroke-width="2"/><line x1="16" y1="11.5" x2="16" y2="24.5" stroke="#0D0D0D" stroke-width="2"/><line x1="9.5" y1="18" x2="22.5" y2="18" stroke="#0D0D0D" stroke-width="2"/>`;
    }
    return `<polygon data-az-shape-fill="1" points="16,2 27,28 16,22 5,28" fill="${col}" stroke="#0D0D0D" stroke-width="2" stroke-linejoin="round"/>`;
  }

  function applySelfMarkerFill(col) {
    if (gpsArrowSvg) {
      gpsArrowSvg.querySelectorAll("[data-az-shape-fill]").forEach(function (el) {
        el.setAttribute("fill", col);
      });
    }
    if (gpsArrowPoly) gpsArrowPoly.setAttribute("fill", col);
    if (radarArrowSvg) radarArrowSvg.setAttribute("fill", col);
  }

  function createFluidGpsMarker(lng, lat) {
    gpsArrowEl = document.createElement("div");
    gpsArrowEl.className = "az-smooth-marker";
    gpsArrowEl.style.cursor = "pointer";
    gpsArrowEl.style.pointerEvents = "auto";
    gpsArrowEl.style.touchAction = "none";
    gpsArrowEl.title = "Toque para mudar seu status";
    const tacRef = window.AzTac && window.AzTac.tac ? window.AzTac.tac : null;
    const initShape = (tacRef && tacRef.myShape) || myArrowShape || "triangulo";
    const initCol = (tacRef && tacRef.emergencyActive) ? "#EF4444" : arrowColor;
    const initConeDeg = normalizeAngle((Number.isFinite(stableHeading) ? stableHeading : 0) - getMapBearing());
    animVisualAngle = initConeDeg;
    gpsArrowEl.style.zIndex = "15";
    gpsArrowEl.innerHTML = `
      <div class="az-smooth-pulse"></div>
      <div class="az-smooth-pulse is-r2"></div>
      <svg class="az-smooth-svg" width="32" height="32" viewBox="0 0 32 32" style="position:relative;z-index:2;transform:rotate(${initConeDeg.toFixed(1)}deg);">
        ${buildSelfMarkerShapeInner(initShape, initCol)}
      </svg>
      <div class="az-self-status-badge" id="azSelfStatusMapBadge" style="display:none;z-index:3;"></div>
    `;
    gpsPulseEl = gpsArrowEl.querySelector(".az-smooth-pulse");
    gpsPulseEl2 = gpsArrowEl.querySelector(".az-smooth-pulse.is-r2");
    gpsArrowSvg = gpsArrowEl.querySelector(".az-smooth-svg");
    gpsArrowPoly = gpsArrowEl.querySelector("polygon");
    applyPulseVisualColor(initCol);

    gpsArrowEl.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (typeof window.azOpenMyStatusModal === "function") window.azOpenMyStatusModal();
    });

    gpsMarker = new maplibregl.Marker({ element: gpsArrowEl, anchor: "center" })
      .setLngLat([lng, lat])
      .addTo(map);
  }

  window.azimuteApplyMyArrowShape = function (shapeId) {
    const sh = normalizeSelfShapeId(shapeId);
    myArrowShape = sh;
    try { localStorage.setItem("az_tac_my_shape", sh); } catch (_) {}
    const tacRef = window.AzTac && window.AzTac.tac ? window.AzTac.tac : null;
    if (tacRef) tacRef.myShape = sh;
    if (gpsArrowSvg) {
      const tacEm = Boolean(tacRef && tacRef.emergencyActive);
      const col = tacEm ? "#EF4444" : arrowColor;
      gpsArrowSvg.innerHTML = buildSelfMarkerShapeInner(sh, col);
      gpsArrowSvg.setAttribute("data-shape", sh);
      gpsArrowPoly = gpsArrowSvg.querySelector("polygon");
    }
  };
  window.azCycleMyArrowShape = function () {
    const cur = normalizeSelfShapeId(myArrowShape);
    const idx = SELF_SHAPE_CYCLE.indexOf(cur);
    const next = SELF_SHAPE_CYCLE[(idx + 1) % SELF_SHAPE_CYCLE.length];
    window.azimuteApplyMyArrowShape(next);
    return next;
  };

  window.azUpdateSelfStatusBadge = function (label, colHex) {
    const b = document.getElementById("azSelfStatusMapBadge");
    const tacEm = Boolean(window.AzTac && window.AzTac.tac && window.AzTac.tac.emergencyActive);
    const isEmergency = tacEm || /EMERG[EÊ]NCIA|PRIORIDADE|SOCORRO/i.test(String(label || "")) || String(colHex || "").toUpperCase() === "#EF4444";
    if (gpsArrowEl) {
      gpsArrowEl.classList.toggle("is-emergency-alert", isEmergency);
    }
    const visualCol = isEmergency ? "#EF4444" : (arrowColor || colHex || "#3B82F6");
    applySelfMarkerFill(visualCol);
    applyPulseVisualColor(visualCol);
    if (!b) return;
    if (!label || (label === "EM PATRULHA" && !isEmergency)) {
      b.style.display = "none";
      b.textContent = "";
      return;
    }
    b.textContent = isEmergency ? "PRIORIDADE SOS" : label;
    b.style.borderColor = isEmergency ? "#EF4444" : (colHex || "#C5A869");
    b.style.display = "inline-block";
  };

  window.azimuteApplyMyArrowColor = function (hex) {
    if (!hex) return;
    arrowColor = hex;
    try { localStorage.setItem("az_geo_arrow_color", hex); } catch (_) {}
    const tacEm = Boolean(window.AzTac && window.AzTac.tac && window.AzTac.tac.emergencyActive);
    const visualCol = tacEm ? "#EF4444" : hex;
    applySelfMarkerFill(visualCol);
    applyPulseVisualColor(visualCol);
  };
  (function syncInitialGroupColor() {
    const tacMap = { ouro: "#C5A869", verde: "#22C55E", ciano: "#06B6D4", laranja: "#F97316", vermelho: "#EF4444", branco: "#F8FAFC", azul: "#3B82F6", amarelo: "#EAB308" };
    const explicitArrow = safeGetLs("az_geo_arrow_color", "");
    const myColor = safeGetLs("az_tac_my_color", "");
    const normalizedId = tacMap[myColor] ? myColor : (myColor ? "ouro" : null);
    const cid = normalizedId || (!explicitArrow ? "ouro" : null);
    if (!explicitArrow && cid && tacMap[cid]) {
      window.azimuteApplyMyArrowColor(tacMap[cid]);
    } else if (cid && myColor && tacMap[cid]) {
      window.azimuteApplyMyArrowColor(tacMap[cid]);
    }
  })();

  function isRadarHudVisible() {
    return Boolean(radarHud && radarHud.offsetParent !== null && !document.hidden);
  }

  let _lastRenderedMarkerLat = null;
  let _lastRenderedMarkerLng = null;
  function startFluidMarkerLoop() {
    if (document.hidden || (typeof azimuteCurrentViewId === "string" && azimuteCurrentViewId !== "gps")) return;
    if (animLoopRunning) return;
    animLoopRunning = true;

    function tick(now) {
      if (document.hidden || (typeof azimuteCurrentViewId === "string" && azimuteCurrentViewId !== "gps")) {
        animLoopRunning = false;
        return;
      }
      let needsAnotherFrame = false;
      if (gpsMarker && animCurrentPos && animTargetPos) {
        const elapsed = now - animPosStartTime;
        const t = Math.min(1, Math.max(0, elapsed / animPosDuration));
        const eased = animUseLinearEasing ? t : (1 - Math.pow(1 - t, 3));
        if (t < 1) needsAnotherFrame = true;

        const curLat = animStartPos[0] + (animTargetPos[0] - animStartPos[0]) * eased;
        const curLng = animStartPos[1] + (animTargetPos[1] - animStartPos[1]) * eased;
        animCurrentPos = [curLat, curLng];

        if (
          _lastRenderedMarkerLat === null ||
          Math.abs(_lastRenderedMarkerLat - curLat) > 1e-8 ||
          Math.abs(_lastRenderedMarkerLng - curLng) > 1e-8
        ) {
          _lastRenderedMarkerLat = curLat;
          _lastRenderedMarkerLng = curLng;
          gpsMarker.setLngLat([curLng, curLat]);
          if (radarGpsMarker) {
            radarGpsMarker.setLngLat([curLng, curLat]);
          }
        }
      }

      if (gpsArrowSvg) {
        const fallbackDeg = Number.isFinite(stableHeading) ? stableHeading : 0;
        const targetVisual = normalizeAngle(fallbackDeg - getMapBearing());
        const diff = shortestAngleDiff(animVisualAngle, targetVisual);
        const coneEl = gpsArrowEl ? (gpsArrowEl._azConeEl && gpsArrowEl._azConeEl.isConnected ? gpsArrowEl._azConeEl : (gpsArrowEl._azConeEl = gpsArrowEl.querySelector(".az-user-fov-cone"))) : null;
        if (Math.abs(diff) > 0.5) {
          animVisualAngle = normalizeAngle(animVisualAngle + diff * 0.22);
          const rotCss = `rotate(${animVisualAngle.toFixed(1)}deg)`;
          if (gpsArrowSvg._azLastRot !== rotCss) {
            gpsArrowSvg._azLastRot = rotCss;
            gpsArrowSvg.style.transform = rotCss;
          }
          if (coneEl && coneEl._azLastRot !== rotCss) {
            coneEl._azLastRot = rotCss;
            coneEl.style.transform = rotCss;
          }
          needsAnotherFrame = true;
        } else if (coneEl) {
          const settledRot = `rotate(${animVisualAngle.toFixed(1)}deg)`;
          if (coneEl.style.display !== "block") coneEl.style.display = "block";
          if (coneEl.style.opacity !== "0.46") coneEl.style.opacity = "0.46";
          if (coneEl._azLastRot !== settledRot) {
            coneEl._azLastRot = settledRot;
            coneEl.style.transform = settledRot;
          }
        }
      }

      if (needsAnotherFrame) {
        requestAnimationFrame(tick);
      } else {
        animLoopRunning = false;
      }
    }

    requestAnimationFrame(tick);
  }
  map.on("rotate", () => { if (gpsArrowSvg) startFluidMarkerLoop(); });

  function setFluidMarkerTarget(lat, lng, isMovingMotion) {
    const now = performance.now();
    if (!animCurrentPos) {
      animCurrentPos = [lat, lng];
      animStartPos = [lat, lng];
      animTargetPos = [lat, lng];
      animPosStartTime = now;
      animUseLinearEasing = false;
    } else {
      const distKm = calcDistanceKm(animCurrentPos[0], animCurrentPos[1], lat, lng);
      if (distKm > 0.25) {
        animCurrentPos = [lat, lng];
        animStartPos = [lat, lng];
        animTargetPos = [lat, lng];
        animPosStartTime = now;
        animUseLinearEasing = false;
      } else {
        animStartPos = [animCurrentPos[0], animCurrentPos[1]];
        animTargetPos = [lat, lng];
        animPosStartTime = now;
        const movingCruise = Boolean(isMovingMotion) && distKm <= 0.08;
        animUseLinearEasing = movingCruise;
        animPosDuration = movingCruise
          ? Math.min(760, Math.max(220, Math.round(lastFixIntervalMs * 0.88)))
          : (distKm > 0.03 ? 460 : 320);
      }
    }

    if (!gpsMarker) {
      createFluidGpsMarker(lng, lat);
    }
    if (radarMap && !radarGpsMarker) {
      const rEl = document.createElement("div");
      rEl.style.width = "24px";
      rEl.style.height = "24px";
      rEl.innerHTML = buildArrowSvg(arrowColor, 0, 24);
      radarArrowSvg = rEl.querySelector("polygon");
      radarGpsMarker = new maplibregl.Marker({ element: rEl, anchor: "center" })
        .setLngLat([lng, lat])
        .addTo(radarMap);
    }

    startFluidMarkerLoop();
  }

  function updateDirectionalIcons(forceQuad) {
    const deg = stableHeading;
    const refDeg = getQuadranteReferenceHeading();
    if (gpsArrowSvg) {
      const coneEl = gpsArrowEl ? gpsArrowEl.querySelector(".az-user-fov-cone") : null;
      if (coneEl) {
        coneEl.style.display = "block";
        coneEl.style.opacity = "0.46";
        coneEl.style.transform = `rotate(${normalizeAngle((Number.isFinite(deg) ? deg : 0) - getMapBearing()).toFixed(1)}deg)`;
      }
      startFluidMarkerLoop();
    }

    const tacEm = Boolean(window.AzTac && window.AzTac.tac && window.AzTac.tac.emergencyActive);
    const visualCol = tacEm ? "#EF4444" : arrowColor;
    applySelfMarkerFill(visualCol);
    applyPulseVisualColor(visualCol);
    if (radarMap && isRadarHudVisible() && radarMap.isStyleLoaded()) {
      radarMap.setBearing(deg);
    }

    recomputeQuadranteSectors(!!forceQuad);
  }

  function ensureSatelliteAnd3dLayers(targetMap, isSat) {
    if (!isStyleReady(targetMap)) return;
    if (window.AzTac && typeof window.AzTac.applySatelliteLayer === "function") {
      try {
        window.AzTac.applySatelliteLayer(targetMap, Boolean(isSat));
      } catch (_) {}
      return;
    }
    const style = targetMap.getStyle();
    if (!style || !Array.isArray(style.layers)) return;

    const firstSymbol = style.layers.find((l) => l.type === "symbol");
    const firstLine = style.layers.find((l) => l.type === "line");
    const beforeId = (firstLine || firstSymbol) ? (firstLine || firstSymbol).id : undefined;

    if (isSat) {
      try {
        if (!targetMap.getSource("az-sat-src")) {
          targetMap.addSource("az-sat-src", {
            type: "raster",
            tiles: [
              "https://mt1.google.com/vt/lyrs=s&x={x}&y={y}&z={z}"
            ],
            tileSize: 256,
            maxzoom: mapQualityMode === "eco" ? 17 : 19
          });
        }
        if (!targetMap.getLayer("az-sat-layer")) {
          targetMap.addLayer(
            {
              id: "az-sat-layer",
              type: "raster",
              source: "az-sat-src",
              paint: {
                "raster-opacity": 1,
                "raster-contrast": 0.24,
                "raster-saturation": 0.10,
                "raster-brightness-min": 0.03,
                "raster-brightness-max": 0.85,
                "raster-fade-duration": 0
              }
            },
            beforeId
          );
        } else {
          targetMap.setLayoutProperty("az-sat-layer", "visibility", "visible");
        }
      } catch (e) {}
    } else {
      try {
        if (targetMap.getLayer("az-sat-layer")) {
          targetMap.setLayoutProperty("az-sat-layer", "visibility", "none");
        }
        style.layers.forEach((l) => {
          if (l.id !== "az-sat-layer" && l.id !== "az-3d-buildings" && l.id !== "az-hillshade-layer" && (l.type === "fill" || l.type === "background")) {
            try { targetMap.setLayoutProperty(l.id, "visibility", "visible"); } catch (_) {}
          }
        });
      } catch (_) {}
    }

    // Extrusao 3D DESATIVADA no boot (2D plano padrao para 60fps no Android; ativa apenas ao clicar em 3D)
    window._azEnsure3dBuildings = function (tMap, satOn) {
      if (!isStyleReady(tMap)) return;
      try {
        const st = tMap.getStyle();
        if (!st || !Array.isArray(st.layers)) return;
        const bldLayer = st.layers.find(
          (l) => (l["source-layer"] || "").toLowerCase().includes("building") && l.source
        );
        if (bldLayer && !tMap.getLayer("az-3d-buildings")) {
          const fs = st.layers.find((l) => l.type === "symbol");
          tMap.addLayer(
            {
              id: "az-3d-buildings",
              source: bldLayer.source,
              "source-layer": bldLayer["source-layer"],
              type: "fill-extrusion",
              minzoom: 15.5,
              paint: {
                "fill-extrusion-color": satOn ? "#8C734B" : "#1F242D",
                "fill-extrusion-height": ["coalesce", ["get", "render_height"], ["get", "height"], 10],
                "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
                "fill-extrusion-opacity": satOn ? 0.34 : 0.65
              }
            },
            fs ? fs.id : undefined
          );
        }
      } catch (_) {}
    };
    if (typeof targetMap.getPitch === "function" && targetMap.getPitch() >= 20) {
      window._azEnsure3dBuildings(targetMap, isSat);
    } else if (targetMap.getLayer && targetMap.getLayer("az-3d-buildings")) {
      try { targetMap.setLayoutProperty("az-3d-buildings", "visibility", "none"); } catch (_) {}
    }
    syncAdaptive3dLayer(targetMap, isSat);
  }

  function enhanceMapReadability(targetMap, themeMode) {
    const style = targetMap.getStyle();
    if (!style || !Array.isArray(style.layers)) return;
    const isDark = themeMode === "dark";
    const isSat = themeMode === "satellite";

    if (isSat) {
      ensureSatelliteAnd3dLayers(targetMap, true);
    }

    style.layers.forEach((layer) => {
      const id = (layer.id || "").toLowerCase();
      const srcLayer = (layer["source-layer"] || "").toLowerCase();

      if (isDark) {
        if (layer.type === "background") {
          try { targetMap.setPaintProperty(layer.id, "background-color", "#0D0D0D"); } catch (e) {}
        } else if (layer.type === "fill") {
          if (srcLayer.includes("water") || id.includes("water") || id.includes("river") || id.includes("lake")) {
            try { targetMap.setPaintProperty(layer.id, "fill-color", "#0F2942"); } catch (e) {}
          } else if (
            srcLayer.includes("park") ||
            srcLayer.includes("landcover") ||
            id.includes("park") ||
            id.includes("wood") ||
            id.includes("forest") ||
            id.includes("grass") ||
            id.includes("green")
          ) {
            try {
              targetMap.setPaintProperty(layer.id, "fill-color", "#142E1D");
              targetMap.setPaintProperty(layer.id, "fill-opacity", 0.85);
            } catch (e) {}
          } else if (srcLayer.includes("building") || id.includes("building")) {
            try { targetMap.setPaintProperty(layer.id, "fill-color", "#161616"); } catch (e) {}
          }
        } else if (layer.type === "line") {
          if (srcLayer.includes("water") || id.includes("water") || id.includes("river") || id.includes("stream")) {
            try { targetMap.setPaintProperty(layer.id, "line-color", "#1D4ED8"); } catch (e) {}
          } else if (
            srcLayer.includes("transportation") ||
            id.includes("road") ||
            id.includes("street") ||
            id.includes("highway")
          ) {
            try {
              if (id.includes("casing")) {
                targetMap.setPaintProperty(layer.id, "line-color", "#080808");
              } else if (id.includes("motorway") || id.includes("trunk") || id.includes("primary")) {
                targetMap.setPaintProperty(layer.id, "line-color", "#C5A869");
              } else if (id.includes("secondary") || id.includes("tertiary")) {
                targetMap.setPaintProperty(layer.id, "line-color", "#9CA3AF");
              } else {
                targetMap.setPaintProperty(layer.id, "line-color", "#6B7280");
              }
            } catch (e) {}
          }
        }
      } else if (isSat && layer.type === "line") {
        if (srcLayer.includes("transportation") || id.includes("road") || id.includes("street") || id.includes("highway")) {
          try {
            if (id.includes("casing")) {
              targetMap.setPaintProperty(layer.id, "line-color", "#080808");
              targetMap.setPaintProperty(layer.id, "line-opacity", 0.55);
            } else if (id.includes("motorway") || id.includes("trunk") || id.includes("primary")) {
              targetMap.setPaintProperty(layer.id, "line-color", "#FBBF24");
              targetMap.setPaintProperty(layer.id, "line-opacity", 0.62);
              targetMap.setPaintProperty(layer.id, "line-width", ["interpolate", ["linear"], ["zoom"], 11, 2.0, 15, 3.4, 18, 5.0]);
            } else {
              targetMap.setPaintProperty(layer.id, "line-color", "#F8FAFC");
              targetMap.setPaintProperty(layer.id, "line-opacity", 0.36);
            }
          } catch (e) {}
        }
      } else if (isSat && layer.type === "fill" && (srcLayer.includes("building") || id.includes("building"))) {
        try {
          targetMap.setPaintProperty(layer.id, "fill-color", "#1E293B");
          targetMap.setPaintProperty(layer.id, "fill-opacity", 0.05);
        } catch (e) {}
      } else if (isSat && layer.type === "fill-extrusion" && id !== "az-3d-buildings") {
        try { targetMap.setLayoutProperty(layer.id, "visibility", "none"); } catch (e) {}
      } else if (!isSat && !isDark && layer.type === "fill-extrusion" && id !== "az-3d-buildings") {
        try { targetMap.setLayoutProperty(layer.id, "visibility", "visible"); } catch (e) {}
      } else if (isSat && layer.type === "fill" && (srcLayer.includes("park") || srcLayer.includes("land") || id.includes("park") || id.includes("land"))) {
        try {
          targetMap.setPaintProperty(layer.id, "fill-opacity", 0.06);
        } catch (e) {}
      } else if (!isSat && !isDark && layer.type === "fill" && (srcLayer.includes("building") || id.includes("building"))) {
        try {
          targetMap.setPaintProperty(layer.id, "fill-color", "#64748B");
          targetMap.setPaintProperty(layer.id, "fill-outline-color", "#475569");
          targetMap.setPaintProperty(layer.id, "fill-opacity", 0.68);
        } catch (e) {}
      } else if (!isSat && layer.type === "line") {
        if (srcLayer.includes("transportation") || id.includes("road") || id.includes("street") || id.includes("highway")) {
          try {
            if (id.includes("casing")) targetMap.setPaintProperty(layer.id, "line-color", "#64748B");
            else if (id.includes("motorway") || id.includes("trunk") || id.includes("primary")) targetMap.setPaintProperty(layer.id, "line-color", "#F59E0B");
            else targetMap.setPaintProperty(layer.id, "line-color", "#FFFFFF");
          } catch (e) {}
        }
      }

      if (layer.type === "raster" && id !== "az-sat-layer" && isSat) {
        try { targetMap.setLayoutProperty(layer.id, "visibility", "none"); } catch (e) {}
      }

      if (layer.type === "symbol") {
        // Contem excesso de pontos de onibus no WebGL, mantendo 100% dos comercios como referencia
        if (id.includes("transit") || id.includes("bus") || srcLayer.includes("transit")) {
          try { targetMap.setLayerZoomRange(layer.id, 17.5, 24); } catch (_) {}
        } else if ((srcLayer === "poi" || id.startsWith("poi")) && !id.includes("hospital")) {
          try {
            if (!layer._azBusPoiFiltered) {
              layer._azBusPoiFiltered = true;
              const curFilter = targetMap.getFilter(layer.id);
              const noBus = ["all", ["!=", ["get", "class"], "bus"], ["!=", ["get", "subclass"], "bus_stop"], ["!=", ["get", "subclass"], "bus_station"]];
              targetMap.setFilter(layer.id, curFilter ? ["all", curFilter, noBus] : noBus);
            }
          } catch (_) {}
        }

        if ((id.includes("housenumber") || srcLayer === "housenumber") && id !== "az-housenumber-layer") {
          try {
            targetMap.setLayerZoomRange(layer.id, 15.8, 24);
            targetMap.setLayoutProperty(layer.id, "visibility", activeLayers.housenumber ? "visible" : "none");
          } catch (_) {}
        }

        const hasTextField = Boolean(layer.layout && layer.layout["text-field"] !== undefined);
        const isRoadText =
          hasTextField &&
          (srcLayer.includes("transportation_name") ||
            id.includes("highway") ||
            id.includes("road") ||
            id.includes("street") ||
            id.includes("transport"));

        const isMajor =
          id.includes("motorway") ||
          id.includes("trunk") ||
          id.includes("primary") ||
          id.includes("major");

        try {
          if (!(id.includes("housenumber") || srcLayer === "housenumber") || activeLayers.housenumber) {
            targetMap.setLayoutProperty(layer.id, "visibility", "visible");
          }
          if (hasTextField) {
            if (isSat) {
              targetMap.setPaintProperty(layer.id, "text-color", isMajor ? "#FDE047" : "#FFFFFF");
              targetMap.setPaintProperty(layer.id, "text-halo-color", "#000000");
              targetMap.setPaintProperty(layer.id, "text-halo-width", 2.8);
              targetMap.setPaintProperty(layer.id, "text-halo-blur", 0);
              targetMap.setPaintProperty(layer.id, "text-opacity", 1);
            } else if (isDark) {
              targetMap.setPaintProperty(layer.id, "text-color", isMajor ? "#C5A869" : "#F3F4F6");
              targetMap.setPaintProperty(layer.id, "text-halo-color", "#0D0D0D");
              targetMap.setPaintProperty(layer.id, "text-halo-width", 2.2);
              targetMap.setPaintProperty(layer.id, "text-halo-blur", 0);
              targetMap.setPaintProperty(layer.id, "text-opacity", 1);
            } else {
              targetMap.setPaintProperty(layer.id, "text-color", "#0D0D0D");
              targetMap.setPaintProperty(layer.id, "text-halo-color", "#FFFFFF");
              targetMap.setPaintProperty(layer.id, "text-halo-width", 2.2);
              targetMap.setPaintProperty(layer.id, "text-halo-blur", 0);
              targetMap.setPaintProperty(layer.id, "text-opacity", 1);
            }

            if (isRoadText) {
              targetMap.setLayoutProperty(layer.id, "symbol-spacing", 320);
              targetMap.setLayoutProperty(layer.id, "text-allow-overlap", false);
              targetMap.setLayoutProperty(layer.id, "text-ignore-placement", false);
              targetMap.setLayoutProperty(layer.id, "text-padding", 4);
              targetMap.setLayoutProperty(layer.id, "symbol-z-order", "source");
              targetMap.setLayoutProperty(layer.id, "text-size", [
                "interpolate",
                ["linear"],
                ["zoom"],
                11, 12.5,
                14, 14.5,
                17, 17.5
              ]);
            }
          }
        } catch (e) {}
      }
    });

    if (!isSat) {
      ensureSatelliteAnd3dLayers(targetMap, false);
    }
  }

  function ensureRouteLayers(targetMap, srcId, outlineId, lineId, lineWidth) {
    if (!isStyleReady(targetMap)) return false;
    try {
      if (!targetMap.getSource(srcId)) {
        targetMap.addSource(srcId, {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] }
        });
      }
      if (outlineId && !targetMap.getLayer(outlineId)) {
        targetMap.addLayer({
          id: outlineId,
          type: "line",
          source: srcId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#010101",
            "line-width": lineWidth + 6,
            "line-opacity": 0.96
          }
        });
      }
      if (!targetMap.getLayer(lineId)) {
        const routeCol = (window.AzOperatorAccountIdentity && typeof window.AzOperatorAccountIdentity.getActiveOperatorColor === "function" ? window.AzOperatorAccountIdentity.getActiveOperatorColor() : getActiveOperatorColorHex()) || "#C5A869";
        targetMap.addLayer({
          id: lineId,
          type: "line",
          source: srcId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": routeCol,
            "line-width": Math.max(5, Number(lineWidth) || 5),
            "line-opacity": 1
          }
        });
      }
      try {
        const routeCol = (window.AzOperatorAccountIdentity && typeof window.AzOperatorAccountIdentity.getActiveOperatorColor === "function" ? window.AzOperatorAccountIdentity.getActiveOperatorColor() : getActiveOperatorColorHex()) || "#C5A869";
        if (outlineId && targetMap.getLayer(outlineId)) targetMap.moveLayer(outlineId);
        if (targetMap.getLayer(lineId)) { try { targetMap.setPaintProperty(lineId, "line-color", routeCol); } catch (_) {} targetMap.moveLayer(lineId); }
      } catch (_) {}
      return true;
    } catch (e) {
      return false;
    }
  }

  function applyOptionalMapLayers(targetMap) {
    const m = targetMap || map;
    if (!isStyleReady(m)) {
      if (m && typeof m.once === "function") m.once("style.load", () => applyOptionalMapLayers(m));
      return;
    }
    try {
      const style = m.getStyle && m.getStyle();
      const layers = (style && style.layers) || [];
      const firstSymbol = layers.find((l) => l.type === "symbol");
      const beforeId = firstSymbol ? firstSymbol.id : undefined;

      if (activeLayers.relevo && !(Boolean(getTacState().satMode) && isAdaptiveEcoActive(true))) {
        const useLocalDem = Boolean(
          (navigator.onLine === false || (window.AzMapOffline && window.AzMapOffline.isOfflineActive())) &&
          window.AzPmtiles && typeof window.AzPmtiles.hasArchive === "function" && window.AzPmtiles.hasArchive("az-bh-rmbh-dem")
        );
        const demTiles = useLocalDem
          ? ["pmtiles://az-bh-rmbh-dem/{z}/{x}/{y}.png"]
          : ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"];
        if (!m.getSource("az-dem-src")) {
          m.addSource("az-dem-src", {
            type: "raster-dem",
            tiles: demTiles,
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: useLocalDem ? 12 : 15
          });
        }
        if (!m.getLayer("az-hillshade-layer")) {
          m.addLayer({
            id: "az-hillshade-layer",
            type: "hillshade",
            source: "az-dem-src",
            layout: { visibility: "visible" },
            paint: {
              "hillshade-exaggeration": 0.45,
              "hillshade-shadow-color": "#0D0D0D",
              "hillshade-highlight-color": "#FFFFFF"
            }
          }, beforeId);
        } else {
          m.setLayoutProperty("az-hillshade-layer", "visibility", "visible");
        }
      } else if (m.getLayer("az-hillshade-layer")) {
        m.setLayoutProperty("az-hillshade-layer", "visibility", "none");
      }

      if (activeLayers.housenumber) {
        const sources = (style && style.sources) || {};
        const vecSrcId = sources.openmaptiles
          ? "openmaptiles"
          : Object.keys(sources).find((k) => sources[k] && sources[k].type === "vector");
        if (vecSrcId) {
          if (!m.getLayer("az-housenumber-layer")) {
            m.addLayer({
              id: "az-housenumber-layer",
              type: "symbol",
              source: vecSrcId,
              "source-layer": "housenumber",
              minzoom: 15.8,
              layout: {
                "text-field": ["to-string", ["coalesce", ["get", "housenumber"], ""]],
                "text-font": getPreferredStyleTextFont(m),
                "text-size": ["interpolate", ["linear"], ["zoom"], 15.8, 10, 17.4, 11.8, 19.5, 13.5],
                "text-allow-overlap": false,
                "text-optional": true,
                "text-padding": 1,
                "symbol-sort-key": 10,
                "visibility": "visible"
              },
              paint: {
                "text-color": mapTheme === "light" ? "#0F172A" : "#FDE047",
                "text-halo-color": mapTheme === "light" ? "#FFFFFF" : "#010101",
                "text-halo-width": 2.2
              }
            });
          } else {
            m.setLayerZoomRange("az-housenumber-layer", 15.8, 24);
            m.setLayoutProperty("az-housenumber-layer", "visibility", "visible");
          }
        }
      } else if (m.getLayer("az-housenumber-layer")) {
        m.setLayoutProperty("az-housenumber-layer", "visibility", "none");
      }
    } catch (_) {}
  }

  function ensureLocalLayers() {
    if (!isStyleReady(map)) return false;
    try {
      if (!map.getSource("az-local-src")) {
        map.addSource("az-local-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
          cluster: true,
          clusterMaxZoom: 13,
          clusterRadius: 42
        });
      }
      if (!map.getLayer("az-local-clusters")) {
        map.addLayer({
          id: "az-local-clusters",
          type: "circle",
          source: "az-local-src",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#C5A869",
            "circle-radius": ["step", ["get", "point_count"], 15, 25, 19, 100, 24],
            "circle-stroke-color": "#0D0D0D",
            "circle-stroke-width": 2
          }
        });
        map.addLayer({
          id: "az-local-cluster-count",
          type: "symbol",
          source: "az-local-src",
          filter: ["has", "point_count"],
          layout: {
            "text-field": "{point_count_abbreviated}",
            "text-size": 11.5,
            "text-allow-overlap": true
          },
          paint: {
            "text-color": "#0D0D0D"
          }
        });
        if (!map._azLocalClusterEventsBound) {
          map._azLocalClusterEventsBound = true;
          map.on("mouseenter", "az-local-clusters", () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", "az-local-clusters", () => { map.getCanvas().style.cursor = ""; });
          map.on("click", "az-local-clusters", (e) => {
            const features = map.queryRenderedFeatures(e.point, { layers: ["az-local-clusters"] });
            if (!features.length) return;
            const clusterId = features[0].properties.cluster_id;
            const src = map.getSource("az-local-src");
            if (src && typeof src.getClusterExpansionZoom === "function") {
              src.getClusterExpansionZoom(clusterId, (err, zoom) => {
                if (!err) map.easeTo({ center: features[0].geometry.coordinates, zoom });
              });
            }
          });
        }
      }
      if (!map.getLayer("az-local-circles")) {
        map.addLayer({
          id: "az-local-circles",
          type: "circle",
          source: "az-local-src",
          filter: ["all", ["!", ["has", "point_count"]], ["!=", ["get", "category"], "hospitais"]],
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 7, 16, 10],
            "circle-color": ["get", "color"],
            "circle-stroke-color": "#0D0D0D",
            "circle-stroke-width": 2
          }
        });

        if (!map.getLayer("az-local-unit-glyph")) {
          try {
            map.addLayer({
              id: "az-local-unit-glyph",
              type: "symbol",
              source: "az-local-src",
              minzoom: 11.5,
              filter: ["all", ["!", ["has", "point_count"]], ["!=", ["get", "category"], "hospitais"]],
              layout: {
                "text-field": [
                  "match", ["get", "category"],
                  "unidades", "U",
                  "bscs", "B",
                  "deplans", "D",
                  "estadios", "E",
                  "P"
                ],
                "text-size": ["interpolate", ["linear"], ["zoom"], 11.5, 8.5, 16, 11],
                "text-anchor": "center",
                "text-allow-overlap": true,
                "text-ignore-placement": true
              },
              paint: { "text-color": "#0D0D0D" }
            });
          } catch (_) {}
        }

        if (!map.getLayer("az-local-hosp-circles")) {
          map.addLayer({
            id: "az-local-hosp-circles",
            type: "circle",
            source: "az-local-src",
            filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "category"], "hospitais"]],
            paint: {
              "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 8.5, 16, 11.5],
              "circle-color": "#EF4444",
              "circle-stroke-color": "#FFFFFF",
              "circle-stroke-width": 2
            }
          });
        }

        if (!map.getLayer("az-local-hosp-h")) {
          try {
            map.addLayer({
              id: "az-local-hosp-h",
              type: "symbol",
              source: "az-local-src",
              filter: ["all", ["!", ["has", "point_count"]], ["==", ["get", "category"], "hospitais"]],
              layout: {
                "text-field": "H",
                "text-size": ["interpolate", ["linear"], ["zoom"], 11, 9.5, 16, 13],
                "text-anchor": "center",
                "text-allow-overlap": true,
                "text-ignore-placement": true
              },
              paint: {
                "text-color": "#FFFFFF"
              }
            });
          } catch (_) {}
        }

        map.addLayer({
          id: "az-local-labels",
          type: "symbol",
          source: "az-local-src",
          filter: ["!", ["has", "point_count"]],
          minzoom: 13.5,
          layout: {
            "text-field": ["get", "shortName"],
            "text-size": 11,
            "text-offset": [0, 1.45],
            "text-anchor": "top",
            "text-max-width": 12
          },
          paint: {
            "text-color": mapTheme === "light" ? "#0D0D0D" : "#F2F0EA",
            "text-halo-color": mapTheme === "light" ? "#FFFFFF" : "#0D0D0D",
            "text-halo-width": 2.2
          }
        });

        if (!map._azLocalPointEventsBound) {
          map._azLocalPointEventsBound = true;
          ["az-local-circles", "az-local-hosp-circles"].forEach((layerId) => {
            map.on("mouseenter", layerId, () => {
              map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", layerId, () => {
              map.getCanvas().style.cursor = "";
            });
            map.on("click", layerId, (e) => {
              if (!e.features || !e.features.length) return;
              const f = e.features[0];
              const [lng, lat] = f.geometry.coordinates;
              const props = f.properties || {};
              new maplibregl.Popup({ offset: 14 })
                .setLngLat([lng, lat])
                .setHTML(buildPopupHtml(props.name || "Ponto", props.subtitle || "", lat, lng, null, props.category || "extra"))
                .addTo(map);
            });
          });
        }
      }
      return true;
    } catch (e) {
      return false;
    }
  }

  function updateRouteSources() {
    const geojson = {
      type: "FeatureCollection",
      features: activeRouteCoords.length >= 2
        ? [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: activeRouteCoords.map(([lat, lng]) => [lng, lat])
              }
            }
          ]
        : []
    };

    if (ensureRouteLayers(map, "az-route-src", "az-route-outline", "az-route-line", 5)) {
      const rSrc = map.getSource("az-route-src");
      if (rSrc && typeof rSrc.setData === "function") rSrc.setData(geojson);
    } else {
      map.once("idle", updateRouteSources);
    }

    if (radarMap) {
      if (ensureRouteLayers(radarMap, "az-radar-route-src", null, "az-radar-route-line", 5)) {
        const rrSrc = radarMap.getSource("az-radar-route-src");
        if (rrSrc && typeof rrSrc.setData === "function") rrSrc.setData(geojson);
      } else {
        radarMap.once("idle", updateRouteSources);
      }
    }
  }

  function setupCustomMapLayers() {
    if (!isStyleReady(map)) return;
    enhanceMapReadability(map, mapTheme);
    applyOptionalMapLayers(map);
    ensureLocalLayers();
    ensureRouteLayers(map, "az-route-src", "az-route-outline", "az-route-line", 9);
    if (activeRouteCoords.length) updateRouteSources();
    refreshAllMapMarkersLayer();
    if (typeof renderSavedPins === "function") renderSavedPins();
    try {
      const t = getTacState();
      if (t && t.satMode) {
        if (window.AzTac && typeof window.AzTac.applySatelliteLayer === "function") {
          window.AzTac.applySatelliteLayer(map, true);
        } else {
          ensureSatelliteAnd3dLayers(map, true);
        }
      }
      if (t && Array.isArray(t.bloodhoundList) && t.bloodhoundList.length > 0 && typeof window.azimuteRefreshK9Routes === "function") {
        window.azimuteRefreshK9Routes();
      }
      if (window.AzRuntime && window.AzRuntime.events) {
        window.AzRuntime.events.emit("map:style_load", { map: map, theme: mapTheme });
      }
      window.dispatchEvent(new CustomEvent("az:map-style-load", { detail: { map: map, theme: mapTheme } }));
    } catch (_) {}
  }

  window._azSetupCustomMapLayers = setupCustomMapLayers;
  window._azEnhanceMapReadability = function (targetMap) {
    try { enhanceMapReadability(targetMap || map, mapTheme); } catch (_) {}
  };

  map.on("style.load", setupCustomMapLayers);
  map.on("idle", () => {
    if (lastPos && (lastQuadStreetSource === "" || lastQuadStreetSource === "photon")) {
      const fromTiles = extractStreetsFromMapLibre(lastPos[0], lastPos[1]);
      if (fromTiles.list.length >= 2) {
        applyStreetsListToQuadrante(lastPos[0], lastPos[1], fromTiles, "vector");
      }
    }
  });
  if (isStyleReady(map)) setupCustomMapLayers();

  function syncThemeButtons() {
    if (!themesWrap) return;
    themesWrap.querySelectorAll("button[data-theme]").forEach((b) => {
      const match = b.getAttribute("data-theme") === mapTheme;
      b.classList.toggle("active", match);
      b.classList.toggle("subtle", !match);
    });
  }
  syncThemeButtons();

  window.azApplyMapTheme = function (nextTheme) {
    if (!nextTheme || nextTheme === mapTheme) return;
    mapTheme = nextTheme;
    localStorage.setItem("az_geo_map_theme", mapTheme);
    if (typeof syncThemeButtons === "function") syncThemeButtons();
    if (typeof window.azFlashMapLayerTransition === "function") window.azFlashMapLayerTransition();
    const onThemeStyleReady = () => {
      try {
        setupCustomMapLayers();
        const tState = getTacState();
        if (mapTheme === "mono" && typeof window.azToggleMonoTechMap === "function") {
          tState.monoTechMode = false;
          window.azToggleMonoTechMap();
        } else {
          tState.monoTechMode = false;
        }
        if (typeof window.azimuteRefreshGrgTheme === "function") window.azimuteRefreshGrgTheme();
      } catch (_) {}
    };
    map.setStyle(STYLE_URLS[mapTheme] || STYLE_URLS.dark, { diff: false });
    map.once("style.load", onThemeStyleReady);
    map.once("idle", () => {
      if (!map.getSource("az-local-src") || !map.getSource("az-saved-pins-src")) {
        onThemeStyleReady();
      }
    });
    if (radarMap) {
      radarMap.setStyle(STYLE_URLS[mapTheme] || STYLE_URLS.dark, { diff: false });
    }
  };
  window.azToggleMapLightDark = function () {
    const next = (mapTheme === "dark") ? "light" : "dark";
    window.azApplyMapTheme(next);
  };
  window.azEnsureReducedLightMap = function () {
    safeMapResize();
  };

  if (themesWrap) {
    themesWrap.querySelectorAll("button[data-theme]").forEach((btn) => {
      btn.addEventListener("click", () => {
        window.azApplyMapTheme(btn.getAttribute("data-theme") || "dark");
      });
    });
  }

  function classifyRecordCategory(rawObj, fallbackCat) {
    const props = rawObj.properties || rawObj;
    const blob = [
      props.categoria,
      props.tipo,
      props.type,
      props.grupo,
      props.nome,
      props.name,
      props.unidade,
      props.titulo
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (
      blob.includes("hospital") ||
      blob.includes("hosp.") ||
      /\bhosp\b/.test(blob) ||
      blob.includes("upa") ||
      blob.includes("pronto socorro") ||
      blob.includes("pronto-socorro") ||
      blob.includes("policlinica") ||
      blob.includes("policlínica") ||
      blob.includes("maternidade") ||
      blob.includes("saude") ||
      blob.includes("saúde") ||
      blob.includes("hps")
    ) {
      return "hospitais";
    }
    if (blob.includes("bsc") || blob.includes("base comunit") || blob.includes("base de segur")) {
      return "bscs";
    }
    if (
      blob.includes("deplan") ||
      blob.includes("delegacia") ||
      blob.includes("ceflan") ||
      blob.includes("policia civil") ||
      blob.includes("polícia civil")
    ) {
      return "deplans";
    }
    if (
      blob.includes("estadio") ||
      blob.includes("mineirao") ||
      blob.includes("mineirão") ||
      blob.includes("mineirinho") ||
      blob.includes("arena mrv") ||
      blob.includes("independencia") ||
      blob.includes("independência") ||
      blob.includes("esplanada")
    ) {
      return "estadios";
    }
    if (
      blob.includes("bpm") ||
      blob.includes("cia") ||
      blob.includes("batalhao") ||
      blob.includes("batalhão") ||
      blob.includes("pelotao") ||
      blob.includes("pelotão") ||
      blob.includes("rpm") ||
      blob.includes("rotam") ||
      blob.includes("bope") ||
      blob.includes("gepar")
    ) {
      return "unidades";
    }
    return fallbackCat || "unidades";
  }

  function extractClassifiedRecords(raw, defaultCat) {
    const buckets = { unidades: [], hospitais: [], bscs: [], deplans: [], estadios: [] };
    const seen = new Set();

    function walk(node, hintCat) {
      if (!node || typeof node !== "object" || seen.has(node)) return;
      seen.add(node);

      if (Array.isArray(node)) {
        node.forEach((item) => walk(item, hintCat));
        return;
      }

      const lat = parseFloat(
        node.lat ?? node.latitude ?? node.y ?? node.coordenadas?.lat ?? node.coordenadas?.latitude ?? node.geometry?.coordinates?.[1]
      );
      const lng = parseFloat(
        node.lng ?? node.lon ?? node.longitude ?? node.x ?? node.coordenadas?.lng ?? node.coordenadas?.lon ?? node.coordenadas?.longitude ?? node.geometry?.coordinates?.[0]
      );

      if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) > 1 && Math.abs(lng) > 1) {
        const props = node.properties || node;
        const name = String(
          props.nome || props.name || props.unidade || props.titulo || props.hospital || props.bsc || props.deplan || props.cia || ""
        ).trim();
        const addr = String(props.endereco || props.address || props.logradouro || props.bairro || props.municipio || "").trim();
        const phone = String(props.telefone || props.tel || props.fone || props.contato || "").trim();
        const sub = [addr, phone].filter(Boolean).join(" • ");

        if (name) {
          const cat = classifyRecordCategory(node, hintCat);
          if (buckets[cat]) {
            buckets[cat].push({ name, subtitle: sub, lat, lng });
          }
        }
      }

      Object.entries(node).forEach(([k, v]) => {
        const kl = k.toLowerCase();
        let nextHint = hintCat;
        if (kl.includes("hosp") || kl.includes("upa") || kl.includes("saude")) nextHint = "hospitais";
        else if (kl.includes("bsc")) nextHint = "bscs";
        else if (kl.includes("deplan") || kl.includes("deleg")) nextHint = "deplans";
        else if (kl.includes("unid") || kl.includes("bpm")) nextHint = "unidades";
        walk(v, nextHint);
      });
    }

    walk(raw, defaultCat);
    return buckets;
  }

  function dedupeLayerPoints(arr) {
    const mapUnique = new Map();
    arr.forEach((p) => {
      const key = `${p.name.toLowerCase()}_${p.lat.toFixed(4)}_${p.lng.toFixed(4)}`;
      if (!mapUnique.has(key)) mapUnique.set(key, p);
    });
    return Array.from(mapUnique.values());
  }

  function updateLayerCountersUi() {
    const cUni = document.getElementById("azCntUnidades");
    const cHosp = document.getElementById("azCntHospitais");
    const cBsc = document.getElementById("azCntBscs");
    const cDep = document.getElementById("azCntDeplans");
    if (cUni) cUni.textContent = String(datasetPoints.unidades.length);
    if (cHosp) cHosp.textContent = String(datasetPoints.hospitais.length);
    if (cBsc) cBsc.textContent = String(datasetPoints.bscs.length);
    if (cDep) cDep.textContent = String(datasetPoints.deplans.length);
  }

  function refreshAllMapMarkersLayer() {
    if (!ensureLocalLayers()) {
      map.once("idle", refreshAllMapMarkersLayer);
      return;
    }

    const merged = [];
    ["unidades", "hospitais", "bscs", "deplans", "estadios"].forEach((cat) => {
      if (!activeLayers[cat]) return;
      const meta = LAYER_META[cat];
      datasetPoints[cat].forEach((p) => {
        merged.push({
          ...p,
          category: cat,
          color: meta.color
        });
      });
    });

    localPoints.forEach((p) => {
      if (typeof p.lat === "number" && typeof p.lng === "number") {
        const cat = classifyRecordCategory(p, p.category || "extra");
        const meta = LAYER_META[cat] || LAYER_META.extra;
        merged.push({
          name: p.name || "Ponto",
          subtitle: p.subtitle || "",
          lat: p.lat,
          lng: p.lng,
          category: cat,
          color: p.color || meta.color
        });
      }
    });

    const features = merged.map((p) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [p.lng, p.lat] },
      properties: {
        name: p.name,
        shortName: p.name.length > 26 ? p.name.slice(0, 24) + "…" : p.name,
        subtitle: p.subtitle || "",
        category: p.category,
        color: p.color
      }
    }));

    map.getSource("az-local-src").setData({ type: "FeatureCollection", features });
    ["az-local-circles", "az-local-hosp-circles", "az-local-hosp-h", "az-local-labels"].forEach((lid) => {
      try {
        if (map.getLayer(lid)) {
          map.setLayoutProperty(lid, "visibility", "visible");
          map.moveLayer(lid);
        }
      } catch (_) {}
    });
  }

  function mergeBucketsIntoDatasets(buckets) {
    ["unidades", "hospitais", "bscs", "deplans", "estadios"].forEach((cat) => {
      if (buckets[cat] && buckets[cat].length) {
        datasetPoints[cat] = dedupeLayerPoints([...datasetPoints[cat], ...buckets[cat]]);
      }
    });
  }

  async function loadRepositoryGeoDatasets() {
    const sources = [
      { file: "./data/shards/unidades-rmbh.json", cat: "unidades" }
    ];

    await Promise.all(
      sources.map(async ({ file, cat }) => {
        try {
          const res = await fetch(file);
          if (!res.ok) return;
          const json = await res.json();
          const buckets = extractClassifiedRecords(json, cat);
          mergeBucketsIntoDatasets(buckets);
        } catch (e) {}
      })
    );

    try {
      if (typeof AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS !== "undefined" && Array.isArray(AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS)) {
        mergeBucketsIntoDatasets(extractClassifiedRecords(AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS, "hospitais"));
      }
      if (typeof AZIMUTE_HOSPITAIS_RMBH !== "undefined" && Array.isArray(AZIMUTE_HOSPITAIS_RMBH)) {
        mergeBucketsIntoDatasets(extractClassifiedRecords(AZIMUTE_HOSPITAIS_RMBH, "hospitais"));
      }
      if (typeof AZIMUTE_UNIDADES_POLICIAIS !== "undefined" && Array.isArray(AZIMUTE_UNIDADES_POLICIAIS)) {
        mergeBucketsIntoDatasets(extractClassifiedRecords(AZIMUTE_UNIDADES_POLICIAIS, "unidades"));
      }
      if (typeof AZIMUTE_DB !== "undefined" && AZIMUTE_DB) {
        mergeBucketsIntoDatasets(extractClassifiedRecords(AZIMUTE_DB, "unidades"));
      }
      if (typeof UNIDADES_1RPM !== "undefined" && UNIDADES_1RPM && Object.keys(UNIDADES_1RPM).length) {
        mergeBucketsIntoDatasets(extractClassifiedRecords(UNIDADES_1RPM, "unidades"));
      }
      if (typeof AZIMUTE_PRIME_POSTOS !== "undefined" && Array.isArray(AZIMUTE_PRIME_POSTOS)) {
        const primePts = [];
        AZIMUTE_PRIME_POSTOS.forEach((p) => {
          const resolved = (typeof window.azResolvePrimePostoCoords === "function")
            ? window.azResolvePrimePostoCoords(p)
            : (Number.isFinite(Number(p && p.lat)) && Number.isFinite(Number(p && p.lng)) ? { lat: Number(p.lat), lng: Number(p.lng) } : null);
          if (resolved && Number.isFinite(resolved.lat) && Number.isFinite(resolved.lng)) {
            primePts.push({
              name: p.nomeFantasia || p.razaoSocial || "Posto PRIME",
              subtitle: [p.bairro, p.cidade].filter(Boolean).join(" • "),
              lat: resolved.lat,
              lng: resolved.lng
            });
          }
        });
        if (primePts.length) mergeBucketsIntoDatasets({ unidades: primePts });
      }
      Object.keys(window).forEach((k) => {
        if (!/hospital|unidade|bpm|bsc|deplan|saude|dados|apoio/i.test(k)) return;
        const val = window[k];
        if (val && typeof val === "object" && (Array.isArray(val) || Object.keys(val).length)) {
          const buckets = extractClassifiedRecords(val, "unidades");
          mergeBucketsIntoDatasets(buckets);
        }
      });
    } catch (e) {}

    updateLayerCountersUi();
    refreshAllMapMarkersLayer();
  }
  window.azimuteGetGeoDatasets = () => datasetPoints;
  window.azimuteRefreshGeoDatasets = loadRepositoryGeoDatasets;
  window.azShareMapPoint = function (lat, lng, title) {
    const txt = `${title || "Local"} — ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
    if (navigator.share) {
      navigator.share({ title: title || "AZIMUTE", text: txt }).catch(() => {});
      return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).catch(() => {});
    } catch (_) {}
    if (typeof window.showToast === "function") window.showToast("Coordenada copiada: " + txt, 3000);
  };
  window.azToggleAllBaseMarkers = function () {
    const cats = ["unidades", "hospitais", "bscs", "deplans", "estadios"];
    const nextOn = !cats.some((c) => Boolean(activeLayers[c]));
    cats.forEach((c) => {
      activeLayers[c] = nextOn;
      try { localStorage.setItem(`az_layer_${c}`, nextOn ? "1" : "0"); } catch (_) {}
    });
    if (layerChipsWrap) {
      layerChipsWrap.querySelectorAll("button[data-layer]").forEach((chip) => {
        const cat = chip.getAttribute("data-layer");
        if (cats.includes(cat)) chip.classList.toggle("is-on", nextOn);
      });
    }
    const btn = document.getElementById("azGeoBasesToggleBtn");
    if (btn) btn.style.borderColor = nextOn ? "#C5A869" : "#262629";
    refreshAllMapMarkersLayer();
    return nextOn;
  };
  window.azFocusStadiumOnInteractiveMap = function (stadiumId) {
    const presets = {
      mineirao: { lat: -19.8658, lng: -43.9711, zoom: 16.2, label: "Estadio Mineirao / Pampulha" },
      arena_mrv: { lat: -19.9301, lng: -44.0176, zoom: 16.0, label: "Arena MRV / Camargos" },
      independencia: { lat: -19.9085, lng: -43.9178, zoom: 16.2, label: "Arena Independencia / Horto" }
    };
    const key = String(stadiumId || "mineirao").toLowerCase().replace(/[^a-z_]/g, "");
    const target = presets[key] || presets.mineirao;
    if (typeof window.showView === "function") {
      try { window.showView("gps"); } catch (_) {}
    }
    firstGpsFix = false;
    isNavigationStarted = false;
    setFollowState(false);
    setHeadingUpState(false);
    hideSearchResults();
    clearCityHighlight();
    activeLayers.estadios = true;
    activeLayers.unidades = true;
    activeLayers.hospitais = true;
    refreshAllMapMarkersLayer();
    map.resize();
    map.flyTo({ center: [target.lng, target.lat], zoom: target.zoom, pitch: 28 });
    scheduleForwardTilePrefetch();
    if (statusEl) statusEl.textContent = "Visualizando " + target.label;
    return target;
  };
  loadRepositoryGeoDatasets();

  const plusFiltersBtn = document.getElementById("azGeoPlusFiltersBtn");
  if (plusFiltersBtn && layersBox) {
    plusFiltersBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      const open = layersBox.classList.toggle("is-open");
      plusFiltersBtn.classList.toggle("is-active", open);
    });
  }
  if (layersToggleBtn && layersBox) {
    layersToggleBtn.addEventListener("click", () => {
      const open = layersBox.classList.toggle("is-open");
      layersToggleBtn.classList.toggle("active", open);
      layersToggleBtn.classList.toggle("subtle", !open);
    });
  }

  if (layerChipsWrap) {
    layerChipsWrap.querySelectorAll("button[data-layer]").forEach((chip) => {
      const cat = chip.getAttribute("data-layer");
      chip.classList.toggle("is-on", !!activeLayers[cat]);
      chip.addEventListener("click", () => {
        activeLayers[cat] = !activeLayers[cat];
        localStorage.setItem(`az_layer_${cat}`, activeLayers[cat] ? "1" : "0");
        chip.classList.toggle("is-on", activeLayers[cat]);
        if (cat === "relevo" || cat === "housenumber") {
          applyOptionalMapLayers(map);
        } else {
          refreshAllMapMarkersLayer();
        }
      });
    });
  }

  function setQuadFetchIndicator(state, text) {
    const badge = document.getElementById("azQuadFetchBadge");
    if (!badge) return;
    let dot = badge.querySelector(".az-quad-pulse-dot");
    let txt = badge.querySelector(".az-quad-status-text");
    if (!dot || !txt) {
      badge.textContent = "";
      dot = document.createElement("span");
      dot.className = "az-quad-pulse-dot";
      txt = document.createElement("span");
      txt.className = "az-quad-status-text";
      badge.appendChild(dot);
      badge.appendChild(txt);
    }
    if (state === "searching") {
      badge.className = "az-quad-inline-hint az-quad-searching";
      dot.style.display = "";
      dot.style.background = "";
      txt.textContent = text || "Buscando...";
    } else if (state === "error") {
      badge.className = "az-quad-inline-hint az-quad-searching";
      dot.style.display = "";
      dot.style.background = "#F87171";
      txt.textContent = text || "Reconectando...";
    } else {
      badge.className = "az-quad-inline-hint";
      dot.style.display = "none";
      txt.textContent = text || "PRONTO";
    }
  }

  function ensureQuadranteCardMounted() {
    if (document.getElementById("azQuadInlineCard")) return;

    const card = document.createElement("div");
    card.id = "azQuadInlineCard";
    card.className = "az-quad-inline-card";
    card.title = "ORBE 360° • Altimetria e vias adjacentes";
    card.innerHTML = `
      <div class="az-quad-inline-head">
        <span class="az-quad-inline-title">ORBE • 360° (130M)</span>
        <div style="display:flex; align-items:center; gap:6px;">
          <button type="button" id="azOrbeRecenterBtn" class="az-orbe-sonar-btn" title="Emitir pulso e recentralizar ORBE">
            <span class="az-orbe-sonar-dot"></span>
            <span>PULSO</span>
          </button>
          <span class="az-quad-inline-hint az-quad-searching" id="azQuadFetchBadge">
            <span class="az-quad-pulse-dot"></span><span>Buscando...</span>
          </span>
        </div>
      </div>
      <div id="azQuadCornerBanner" class="az-quad-corner-banner"></div>
      <div class="az-quad-ring-wrap">
        <canvas id="azQuadRingCanvas"></canvas>
        <div class="az-quad-ring-legend">
          <span><i style="background:#4ADE80;"></i> Aclive</span>
          <span><i style="background:#C5A869;"></i> Nível</span>
          <span><i style="background:#F87171;"></i> Declive</span>
        </div>
      </div>
    `;

    const orbeSlot = document.getElementById("azOrbeHudSlot");
    if (orbeSlot) {
      orbeSlot.appendChild(card);
    } else {
      const hudStreetEl = document.getElementById("hudCurrentStreet");
      if (hudStreetEl) {
        const innerCard = hudStreetEl.closest(".rounded-xl");
        if (innerCard) {
          const btnGrid = innerCard.querySelector(".grid");
          if (btnGrid) innerCard.insertBefore(card, btnGrid);
          else innerCard.appendChild(card);
        }
      } else {
        const geoModule = document.getElementById("az-geo-module");
        if (geoModule && geoModule.parentElement) geoModule.parentElement.insertBefore(card, geoModule);
      }
    }

    const orbeBtn = document.getElementById("azHudOrbeBtn");
    const orbeModal = document.getElementById("azOrbeHudModal");
    const orbeCloseBtn = document.getElementById("azOrbeModalCloseBtn");
    window.azOpenOrbeModal = function (forceState) {
      if (!orbeModal) return false;
      const next = typeof forceState === "boolean" ? forceState : !orbeModal.classList.contains("is-open");
      orbeModal.classList.toggle("is-open", next);
      if (orbeBtn) orbeBtn.classList.toggle("is-active", next);
      if (next) {
        const k9Pop = document.getElementById("azK9Popover");
        if (k9Pop) k9Pop.classList.remove("is-open");
        if (layersBox) layersBox.classList.remove("is-open");
        try { requestCompassPermissionIfNeeded(); } catch (_) {}
        if (lastPos) try { fetchNearbyStreets(lastPos[0], lastPos[1], true); } catch (_) {}
        drawOrbeVectorAndRing();
      }
      return next;
    };
    if (orbeBtn && !orbeBtn._azBound) {
      orbeBtn._azBound = true;
      orbeBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        window.azOpenOrbeModal();
      });
    }
    if (orbeCloseBtn && !orbeCloseBtn._azBound) {
      orbeCloseBtn._azBound = true;
      orbeCloseBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        window.azOpenOrbeModal(false);
      });
    }

    bindOrbeRecenterButton();
    drawOrbeVectorAndRing();
  }

  let orbePingWaveRadius = 0;
  let orbePingAnimId = null;

  function triggerOrbeSonarAnimation() {
    if (document.hidden) return;
    orbePingWaveRadius = 8;
    if (orbePingAnimId) { cancelAnimationFrame(orbePingAnimId); orbePingAnimId = null; }
    function step() {
      if (document.hidden) {
        orbePingWaveRadius = 0;
        orbePingAnimId = null;
        return;
      }
      const remaining = Math.max(0.15, (110 - orbePingWaveRadius) / 110);
      orbePingWaveRadius += 1.4 + remaining * 2.2;
      try { drawOrbeVectorAndRing(); } catch (_) { orbePingWaveRadius = 0; orbePingAnimId = null; return; }
      if (orbePingWaveRadius < 110) {
        orbePingAnimId = requestAnimationFrame(step);
      } else {
        orbePingWaveRadius = 0;
        orbePingAnimId = null;
        drawOrbeVectorAndRing();
      }
    }
    orbePingAnimId = requestAnimationFrame(step);
  }

  window.AzimuteOrbePulse = triggerOrbeSonarAnimation;

  function runExactOrbeRecenter(moveCameraToCursor) {
    const recBtn = document.getElementById("azOrbeRecenterBtn");
    if (recBtn) {
      recBtn.classList.add("is-pinging");
      setTimeout(() => recBtn.classList.remove("is-pinging"), 1400);
    }
    triggerOrbeSonarAnimation();
    triggerSmoothMarkerPulse();
    try { requestCompassPermissionIfNeeded(); } catch (_) {}

    if (moveCameraToCursor) {
      window.azimuteSetCameraFocus("operator");
      clearCityHighlight();
      setFollowState(true);
      preferHeadingUp = true;
      try { localStorage.setItem("az_geo_heading_up", "1"); } catch (_) {}
      headingUpMode = true;
      compassPriorityUntil = Date.now() + 3000;
      const rtCompass = window.AzRuntime && window.AzRuntime.compass && typeof window.AzRuntime.compass.getLastHeading === "function"
        ? window.AzRuntime.compass.getLastHeading()
        : null;
      if (rtCompass && typeof rtCompass.rawDeg === "number" && Number.isFinite(rtCompass.rawDeg)) {
        setCompassSourceComp(rtCompass.source);
        rawCompassHeading = normalizeAngle(rtCompass.rawDeg);
      if (Number.isFinite(rawCompassHeading)) _azHasCompassFix = true;
        hasAbsoluteCompass = Boolean(rtCompass.isAbsolute);
        hasCompassReading = true;
      }
      if (headingUpBtn) {
        headingUpBtn.textContent = "Ativado";
        headingUpBtn.classList.add("active");
        headingUpBtn.classList.remove("subtle");
      }
      if (centerFab) {
        centerFab.classList.add("is-heading-up");
      }
    }

    compassSamples = [];
    handlingFreezeUntil = 0;
    userTouchPauseUntil = 0;
    setHeadingLockState(false);
    refreshStabilizedHeading(true);
    syncFromMainAzimuteGps(true);

    if (moveCameraToCursor) {
      const tState = getTacState();
      const markerLngLat = gpsMarker && typeof gpsMarker.getLngLat === "function" ? gpsMarker.getLngLat() : null;
      const syncedMain = readMainAzimuteGpsCoords();
      const myPos = tState.myPos || window.azimuteCurrentGps || null;
      const cursorLngLat = lastPos
        ? [lastPos[1], lastPos[0]]
        : (syncedMain
          ? [syncedMain.longitude, syncedMain.latitude]
          : (markerLngLat
            ? [markerLngLat.lng, markerLngLat.lat]
            : (myPos && Number.isFinite(myPos.lat) && Number.isFinite(myPos.lng)
              ? [myPos.lng, myPos.lat]
              : (typeof azimuteLastGeoLat === "number" && typeof azimuteLastGeoLon === "number"
                ? [azimuteLastGeoLon, azimuteLastGeoLat]
                : null))));
      if (cursorLngLat) {
        lastPos = [cursorLngLat[1], cursorLngLat[0]];
        setFluidMarkerTarget(cursorLngLat[1], cursorLngLat[0]);
        centerZoomFloorVal = Math.max(map.getZoom(), 16.8);
        centerZoomFloorUntil = Date.now() + 900;
        pendingCenterRotateUntil = 0;
        map.stop();
        safeMapResize();
        if (isNavigationStarted) {
          const navPadTop = Math.round(((map.getContainer && map.getContainer().clientHeight) || 380) * 0.42);
          const navBearing = getActiveRouteBearing(cursorLngLat[1], cursorLngLat[0]);
          stableHeading = navBearing;
          lastMapBearingApplied = navBearing;
          if (northBadge) northBadge.style.transform = `rotate(${-navBearing}deg)`;
          updateDirectionalIcons(true);
          map.easeTo({
            center: cursorLngLat,
            zoom: 17.5,
            bearing: navBearing,
            pitch: 60,
            padding: { top: navPadTop, bottom: 20, left: 0, right: 0 },
            duration: 480,
            essential: true
          }, { azInternalRotate: true });
        } else {
          const curCenter = map.getCenter ? map.getCenter() : null;
          const alreadyNearCursor = curCenter
            && calcDistanceKm(curCenter.lat, curCenter.lng, cursorLngLat[1], cursorLngLat[0]) < 0.035
            && map.getZoom && map.getZoom() >= 16.2;
          let targetBearing;
          if (hasCompassReading || isMovingCourseActive()) {
            targetBearing = getTargetHeading(true);
          } else if (alreadyNearCursor) {
            targetBearing = (Math.round(((getMapBearing() + 360) % 360) / 90) * 90 + 90) % 360;
          } else {
            targetBearing = stableHeading;
          }
          if (typeof targetBearing === "number" && Number.isFinite(targetBearing)) {
            stableHeading = targetBearing;
            lastMapBearingApplied = targetBearing;
            if (northBadge) northBadge.style.transform = `rotate(${-targetBearing}deg)`;
          }
          updateDirectionalIcons(true);
          map.easeTo({
            center: cursorLngLat,
            zoom: centerZoomFloorVal,
            bearing: Number.isFinite(stableHeading) ? stableHeading : map.getBearing(),
            duration: 480,
            essential: true
          }, { azInternalRotate: true });
        }
        if (statusEl) statusEl.textContent = "Centralizado na sua posicao";
      } else if (statusEl) {
        statusEl.textContent = "Buscando sinal GPS...";
      }
    }

    if (window.AzRuntime && window.AzRuntime.gps) {
      window.AzRuntime.gps.requestImmediateFix(
        (fix) => {
          handleIncomingGpsCoords(fix, false, { force: true });
          if (lastPos) fetchNearbyStreets(lastPos[0], lastPos[1], true);
        },
        (err) => {
          if (lastPos) fetchNearbyStreets(lastPos[0], lastPos[1], true);
          else if (moveCameraToCursor && statusEl && err && err.message) {
            statusEl.textContent = "Permita o GPS (" + err.message + ")";
          }
        }
      );
    } else if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          handleIncomingGpsCoords(pos.coords, false, { force: true });
          if (lastPos) fetchNearbyStreets(lastPos[0], lastPos[1], true);
        },
        (err) => {
          if (moveCameraToCursor && statusEl) {
            statusEl.textContent = "Permita o GPS (" + ((err && err.message) || "bloqueado") + ")";
          }
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 1500 }
      );
    } else if (lastPos) {
      fetchNearbyStreets(lastPos[0], lastPos[1], true);
    }
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
  }

  function bindOrbeRecenterButton() {
    const recBtn = document.getElementById("azOrbeRecenterBtn");
    if (!recBtn || recBtn.dataset.bound === "1") return;
    recBtn.dataset.bound = "1";
    recBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      runExactOrbeRecenter(false);
    });
  }
  ensureQuadranteCardMounted();

  function readSyncedStreetFromLocationCard() {
    const hudStreetEl = document.getElementById("hudCurrentStreet");
    if (!hudStreetEl) return null;
    const txt = (hudStreetEl.textContent || "").trim();
    if (!txt || txt.length < 3) return null;
    const up = txt.toUpperCase();
    if (up.includes("SINCRONIZANDO") || up.includes("AGUARDANDO") || up.includes("BUSCANDO")) {
      return null;
    }
    return txt;
  }

  function readMainAzimuteGpsCoords() {
    if (window.azimuteCurrentGps && typeof window.azimuteCurrentGps.lat === "number" && typeof window.azimuteCurrentGps.lng === "number") {
      return {
        seq: window.azimuteCurrentGps.seq,
        latitude: window.azimuteCurrentGps.lat,
        longitude: window.azimuteCurrentGps.lng,
        accuracy: window.azimuteCurrentGps.accuracy || 15,
        altitude: window.azimuteCurrentGps.altitude,
        speed: window.azimuteCurrentGps.speed,
        heading: window.azimuteCurrentGps.heading,
        ts: window.azimuteCurrentGps.ts
      };
    }

    const sources = [
      document.getElementById("detailExactCoords")?.textContent,
      document.getElementById("gridCenterCoords")?.textContent,
      document.getElementById("btnOpenCurrentInMaps")?.getAttribute("href")
    ];

    for (const raw of sources) {
      if (!raw) continue;
      const m = raw.match(/(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)/);
      if (!m) continue;
      const lat = parseFloat(m[1]);
      const lng = parseFloat(m[2]);
      if (Number.isNaN(lat) || Number.isNaN(lng)) continue;
      if (Math.abs(lat - -19.9162) < 0.00005 && Math.abs(lng - -44.0809) < 0.00005) {
        continue;
      }
      return { latitude: lat, longitude: lng, accuracy: 18 };
    }
    return null;
  }

  function syncFromMainAzimuteGps(forceQuadrante) {
    const mainCoords = readMainAzimuteGpsCoords();
    if (!mainCoords) return;

    const key = `${mainCoords.latitude.toFixed(6)},${mainCoords.longitude.toFixed(6)}`;
    if (!forceQuadrante && mainCoords.ts && mainCoords.ts === lastMainGpsTs && key === lastMainGpsKey) {
      return;
    }
    if (key !== lastMainGpsKey || forceQuadrante) {
      lastMainGpsKey = key;
      if (mainCoords.ts) lastMainGpsTs = mainCoords.ts;
      handleIncomingGpsCoords(mainCoords, true, { force: !!forceQuadrante });
      if (forceQuadrante || !cachedNearbyStreets.length) {
        fetchNearbyStreets(mainCoords.latitude, mainCoords.longitude, true);
      }
    }
  }

  function setFollowState(enabled) {
    followGps = !!enabled;
    if (followGps) {
      getTacState()._searchCameraLock = false;
    }
    if (followBtn) {
      followBtn.textContent = followGps ? "Ativado" : "Desativado";
      followBtn.classList.toggle("active", followGps);
      followBtn.classList.toggle("subtle", !followGps);
    }
  }

  function setHeadingUpState(enabled, resetNorth) {
    headingUpMode = !!enabled;
    if (headingUpBtn) {
      const uiOn = headingUpMode;
      headingUpBtn.textContent = uiOn ? "Ativado" : "Desativado";
      headingUpBtn.classList.toggle("active", uiOn);
      headingUpBtn.classList.toggle("subtle", !uiOn);
    }
    if (centerFab) {
      centerFab.classList.toggle("is-heading-up", headingUpMode);
    }
    if (headingUpMode && (hasCompassReading || isNavigationStarted || isMovingCourseActive())) {
      applyMapHeadingUp(stableHeading, true);
    } else if (!headingUpMode && resetNorth === true) {
      applyMapHeadingUp(0, true);
    }
    updateDirectionalIcons(true);
  }
  window.azPauseGpsFollow = function () {
    setFollowState(false);
    try {
      const tacSt = getTacState();
      if (tacSt) tacSt._searchCameraLock = true;
    } catch (_) {}
  };
  setFollowState(followGps);
  setHeadingUpState(headingUpMode, false);

  function clearCityHighlight() {
    if (!citiesWrap) return;
    citiesWrap.querySelectorAll("button[data-lat]").forEach((b) => {
      b.classList.remove("active");
      b.classList.add("subtle");
    });
  }

  function hideSearchResults() {
    if (!searchResultsEl) return;
    searchResultsEl.classList.remove("is-open");
    searchResultsEl.innerHTML = "";
  }

  function calcDistanceKm(lat1, lng1, lat2, lng2) {
    if (window.AzContracts && typeof window.AzContracts.haversineMeters === "function") {
      return window.AzContracts.haversineMeters(lat1, lng1, lat2, lng2) / 1000;
    }
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function pointToSegmentClosest(pLat, pLng, aLat, aLng, bLat, bLng) {
    if (window.AzContracts && typeof window.AzContracts.pointToSegmentClosest === "function") {
      return window.AzContracts.pointToSegmentClosest(pLat, pLng, aLat, aLng, bLat, bLng);
    }
    const cosLat = Math.cos((pLat * Math.PI) / 180);
    const ax = (aLng - pLng) * cosLat;
    const ay = aLat - pLat;
    const bx = (bLng - pLng) * cosLat;
    const by = bLat - pLat;

    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }
    const cLat = aLat + t * (bLat - aLat);
    const cLng = aLng + t * (bLng - aLng);
    const distKm = calcDistanceKm(pLat, pLng, cLat, cLng);
    return { distKm, lat: cLat, lng: cLng };
  }

  function calcBearingDeg(lat1, lng1, lat2, lng2) {
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const dLambda = ((lng2 - lng1) * Math.PI) / 180;
    const y = Math.sin(dLambda) * Math.cos(phi2);
    const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(dLambda);
    return normalizeAngle((Math.atan2(y, x) * 180) / Math.PI);
  }

  function buildPopupHtml(title, subtitle, lat, lng, pinId, category) {
    const gmaps = `https://www.google.com/maps?q=${lat},${lng}`;
    const waze = `https://waze.com/ul?ll=${lat},${lng}&navigate=yes`;
    const safeTitle = (title || "Destino").replace(/'/g, "");
    const meta = category && LAYER_META[category] ? LAYER_META[category] : null;
    const badgeHtml = meta
      ? `<span class="az-geo-popup-badge" style="color:${meta.color};">${meta.label}</span><br/>`
      : "";
    const saveBtnHtml = !pinId
      ? `<button type="button" style="grid-column: span 2;" onclick="window.azimuteOpenPinForm(${lat}, ${lng}, '${safeTitle}')">Salvar Alfinete</button>`
      : "";
    const delBtnHtml = pinId
      ? `<button type="button" class="danger" onclick="window.azimuteDeletePin('${pinId}')">Excluir Alfinete</button>`
      : "";
    return `
      <div class="az-geo-popup-card">
        ${badgeHtml}
        <strong>${title}</strong>
        ${subtitle ? `<div style="font-size:11px; color:#9E9A8F; margin-top:2px;">${subtitle}</div>` : ""}
        <div class="az-geo-popup-actions">
          <button type="button" class="primary-route" onclick="window.azimuteRequestRoute && window.azimuteRequestRoute(${lat}, ${lng}, '${safeTitle}', { autoStart: true })">Traçar Rota</button>
          <button type="button" onclick="window.azShareMapPoint && window.azShareMapPoint(${lat}, ${lng}, '${safeTitle}')">Compartilhar</button>
          ${!pinId ? `<button type="button" class="danger" onclick="window.azimuteClearDestinationAndRoute()">Remover</button>` : ""}
          ${saveBtnHtml}
          ${delBtnHtml}
        </div>
      </div>
    `;
  }

  window.azimuteGeoShowDest = showDestinationOnMap;
  window.azimuteShowSearchDestination = showDestinationOnMap;
  function showDestinationOnMap(title, subtitle, lat, lng) {
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;

    firstGpsFix = false;
    isNavigationStarted = false;
    setFollowState(false);
    setHeadingUpState(false);
    if (typeof window.azimuteSetCameraFocus === "function") {
      window.azimuteSetCameraFocus("none");
    }
    const tState = getTacState();
    tState._searchCameraLock = true;
    userTouchPauseUntil = Math.max(userTouchPauseUntil, Date.now() + 86400000);

    clearCityHighlight();
    azClearGeoSearchGeometry();
    hideSearchResults();

    currentDestination = { title, subtitle, lat: latNum, lng: lngNum };
    activeRouteDest = null;
    activeRouteSteps = [];
    activeRouteCoords = [];
    isNavigationStarted = false;
    updateRouteSources();
    const emptyGeo = { type: "FeatureCollection", features: [] };
    const clearMaps = [map, radarMap].concat((window.AzTac && window.AzTac.tac && Array.isArray(window.AzTac.tac.maps)) ? window.AzTac.tac.maps : []);
    const routeSrcIds = ["az-route-src", "az-radar-route-src", "az-tac-route-src", "az-tac-shared-routes-src", "az-shared-route-src"];
    clearMaps.forEach(function (m) {
      if (!m || typeof m.getSource !== "function") return;
      routeSrcIds.forEach(function (sid) {
        try { const s = m.getSource(sid); if (s && typeof s.setData === "function") s.setData(emptyGeo); } catch (_) {}
      });
    });
    if (routeBox) {
      routeBox.classList.remove("is-open");
      routeBox.style.display = "none";
      routeBox.innerHTML = "";
    }
    if (startNavBtn) {
      startNavBtn.disabled = true;
      startNavBtn.style.display = "none";
    }
    if (routeNowBtn) routeNowBtn.disabled = !currentTravelMode;

    createDestinoPinMarker(latNum, lngNum, title || "DESTINO");

    map.resize();
    map.stop();

    const displayLabel = title || (latNum.toFixed(5) + ", " + lngNum.toFixed(5));
    const displaySub = subtitle ? (displayLabel + " — " + subtitle) : displayLabel;
    window.azimuteRequestRoute(latNum, lngNum, displaySub, { autoStart: false, mode: currentTravelMode || "carro" });

    if (lastPos) {
      const km = calcDistanceKm(lastPos[0], lastPos[1], latNum, lngNum).toFixed(1);
      if (targetEl) {
        let s = targetEl.querySelector("strong");
        if (!s) {
          targetEl.textContent = "Destino: ";
          s = document.createElement("strong");
          targetEl.appendChild(s);
        }
        s.textContent = `${title} (${km} km)`;
      }
      if (statusEl) statusEl.textContent = "Rota pronta";
    } else {
      if (targetEl) {
        let s = targetEl.querySelector("strong");
        if (!s) {
          targetEl.textContent = "Destino: ";
          s = document.createElement("strong");
          targetEl.appendChild(s);
        }
        s.textContent = String(title || "");
      }
      if (statusEl) statusEl.textContent = "Destino localizado";
    }
    drawOrbeVectorAndRing();
  }

  if (northBadge) {
    northBadge.addEventListener("click", (e) => {
      e.stopPropagation();
      isNavigationStarted = false;
      setHeadingUpState(false, true);
      map.easeTo({ bearing: 0, pitch: 0, duration: 250, essential: true }, { azInternalRotate: true });
      statusEl.textContent = "Mapa alinhado ao Norte";
    });
  }

  const pauseAutoFollow = (ms) => {
    userTouchPauseUntil = Math.max(userTouchPauseUntil, Date.now() + (ms || 6000));
  };
  map.on("touchstart", () => {
    pauseAutoFollow(6000);
    try {
      if (!isNavigationStarted && Date.now() < _lastCamEaseUntilMs && typeof map.stop === "function") {
        _lastCamEaseUntilMs = 0;
        map.stop();
      }
    } catch (_) {}
  });
  map.on("mousedown", () => pauseAutoFollow(6000));
  map.on("wheel", () => pauseAutoFollow(6000));
  map.on("zoomstart", (ev) => { if (ev && ev.originalEvent) pauseAutoFollow(6000); });
  map.on("rotatestart", (ev) => {
    if (ev && ev.originalEvent) {
      pauseAutoFollow(6000);
      setHeadingUpState(false, false);
    }
  });
  map.on("pitchstart", (ev) => { if (ev && ev.originalEvent) pauseAutoFollow(6000); });
  map.on("touchend", () => pauseAutoFollow(4000));
  map.on("zoomend", (ev) => { if (ev && ev.originalEvent) pauseAutoFollow(4000); });
  map.on("pitchend", (ev) => { if (ev && ev.originalEvent) pauseAutoFollow(4000); });
  map.on("dragend", (ev) => { if (ev && ev.originalEvent) pauseAutoFollow(4000); });
  let _azRotateRaf = 0;
  map.on("rotate", () => {
    if (_azRotateRaf) return;
    _azRotateRaf = requestAnimationFrame(() => {
      _azRotateRaf = 0;
      const b = getMapBearing();
      if (northBadge) {
        northBadge.style.transition = "none";
        northBadge.style.transform = `rotate(${-b}deg)`;
      }
    });
  });

  map.on("rotateend", (ev) => {
    if (ev && ev.originalEvent) pauseAutoFollow(4000);
    recomputeQuadranteSectors(false);
  });

  if (centerFab) {
    centerFab.addEventListener("touchstart", (e) => { e.stopPropagation(); }, { passive: true });
    centerFab.addEventListener("pointerdown", (e) => { e.stopPropagation(); });
    centerFab.addEventListener("click", (e) => {
      e.stopPropagation();
      centerFab.classList.add("is-pulse");
      setTimeout(() => centerFab.classList.remove("is-pulse"), 180);
      triggerCenterOnMyPosition();
    });
  }

  window.azimuteSetCameraFocus = function (target) {
    const next = (target === "operator" || target === "drone") ? target : "none";
    const tState = getTacState();
    tState.cameraFocusTarget = next;
    if (next === "operator") {
      tState._searchCameraLock = false;
      userTouchPauseUntil = 0;
      setFollowState(true);
      tState.droneFollowCamera = false;
    } else if (next === "drone") {
      tState._searchCameraLock = false;
      setFollowState(false);
      tState.droneFollowCamera = true;
    } else {
      setFollowState(false);
      tState.droneFollowCamera = false;
    }
    const opFab = document.getElementById("azGeoCenterFab");
    const drFab = document.getElementById("azDroneCenterFab");
    if (opFab) opFab.classList.toggle("is-active", next === "operator");
    if (drFab) drFab.classList.toggle("is-active", next === "drone");
  };

  window.azSyncDroneCenterFabVisibility = function (isActive) {
    const drFab = typeof document !== "undefined" ? document.getElementById("azDroneCenterFab") : null;
    if (!drFab) return;
    drFab.classList.toggle("is-drone-active", Boolean(isActive));
    drFab.style.display = isActive ? "inline-flex" : "none";
  };

  window.azToggleMapRedeSplit = function (enable) {
    if (typeof document === "undefined") return;
    const on = Boolean(enable);
    if (!document.getElementById("azSplitMapRedeStyle") && document.head) {
      document.head.insertAdjacentHTML("beforeend",
        '<style id="azSplitMapRedeStyle">' +
          'body.az-split-map-rede #view-gps, body.az-split-map-rede #azGeoStage { position:fixed !important; top:0 !important; left:0 !important; right:0 !important; height:50dvh !important; min-height:50dvh !important; bottom:auto !important; z-index:90 !important; }' +
          'body.az-split-map-rede #view-rede { display:flex !important; position:fixed !important; top:calc(50dvh + 32px) !important; left:0 !important; right:0 !important; bottom:0 !important; height:calc(50dvh - 32px) !important; z-index:95 !important; background:#0D0D0D !important; }' +
          'body.az-split-map-rede #mobileBottomNav { display:none !important; }' +
        '</style>'
      );
    }
    let divBar = document.getElementById("azRedeSplitDivider");
    if (on) {
      document.body.classList.add("az-split-map-rede");
      if (!divBar) {
        divBar = document.createElement("div");
        divBar.id = "azRedeSplitDivider";
        divBar.style.cssText = "position:fixed;top:50dvh;left:0;right:0;height:32px;background:#0D0D0D;border-top:1.5px solid #C5A869;border-bottom:1.5px solid #C5A869;z-index:98;display:flex;align-items:center;justify-content:space-between;padding:0 12px;box-sizing:border-box;";
        divBar.innerHTML =
          '<span style="font:900 10.5px monospace;color:#C5A869;letter-spacing:.5px;">MAPA / REDE</span>' +
          '<button type="button" id="azCloseSplitRedeBtn" style="padding:3px 10px;border-radius:6px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:800 10px system-ui,sans-serif;cursor:pointer;">Fechar Divis\u00E3o</button>';
        document.body.appendChild(divBar);
        const closeSp = document.getElementById("azCloseSplitRedeBtn");
        if (closeSp) closeSp.onclick = function () { window.azToggleMapRedeSplit(false); };
      }
      if (window.AzRedeMensagens && typeof window.AzRedeMensagens.render === "function") {
        try { window.AzRedeMensagens.render(); } catch (_) {}
      }
    } else {
      document.body.classList.remove("az-split-map-rede");
      if (divBar) divBar.remove();
    }
    try { if (map && typeof map.resize === "function") setTimeout(function () { map.resize(); }, 80); } catch (_) {}
  };

  (function bindTopRedeSplitShortcut() {
    if (typeof document === "undefined") return;
    const btn = document.getElementById("azTopRedeShortcutBtn");
    if (!btn || btn._azBound) return;
    btn._azBound = true;
    let holdTimer = null, didHold = false;
    const startHold = function () {
      didHold = false;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(function () {
        didHold = true;
        window.azToggleMapRedeSplit(true);
      }, 450);
    };
    const endHold = function () { clearTimeout(holdTimer); };
    btn.addEventListener("pointerdown", startHold);
    btn.addEventListener("pointerup", endHold);
    btn.addEventListener("pointerleave", endHold);
    btn.addEventListener("pointercancel", endHold);
    btn.addEventListener("click", function (ev) {
      if (didHold) { ev.preventDefault(); ev.stopPropagation(); didHold = false; return; }
      if (window.AzRedeMensagens && typeof window.AzRedeMensagens.open === "function") {
        window.AzRedeMensagens.open("conversas");
      } else if (typeof window.showView === "function") {
        window.showView("rede");
      }
    });
  })();

  function getActiveRouteBearing(curLat, curLng) {
    if (!Array.isArray(activeRouteCoords) || activeRouteCoords.length < 2) return stableHeading;
    let bestIdx = 0;
    let bestD = Infinity;
    for (let i = 0; i < activeRouteCoords.length; i++) {
      const d = calcDistanceKm(curLat, curLng, activeRouteCoords[i][0], activeRouteCoords[i][1]);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    let lookIdx = Math.min(bestIdx + 1, activeRouteCoords.length - 1);
    while (lookIdx < activeRouteCoords.length - 1 && calcDistanceKm(curLat, curLng, activeRouteCoords[lookIdx][0], activeRouteCoords[lookIdx][1]) < 0.025) {
      lookIdx++;
    }
    const tgt = activeRouteCoords[lookIdx];
    const y = Math.sin(((tgt[1] - curLng) * Math.PI) / 180) * Math.cos((tgt[0] * Math.PI) / 180);
    const x = Math.cos((curLat * Math.PI) / 180) * Math.sin((tgt[0] * Math.PI) / 180) -
              Math.sin((curLat * Math.PI) / 180) * Math.cos((tgt[0] * Math.PI) / 180) * Math.cos(((tgt[1] - curLng) * Math.PI) / 180);
    const brng = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
    return Number.isFinite(brng) ? brng : stableHeading;
  }

  function triggerCenterOnMyPosition() {
    runExactOrbeRecenter(true);
  }

  if (munToggleBtn && munBox) {
    munToggleBtn.addEventListener("click", () => {
      const open = munBox.classList.toggle("is-open");
      munToggleBtn.classList.toggle("active", open);
      munToggleBtn.classList.toggle("subtle", !open);
    });
  }

  const cfgOrigParent = cfgBox ? cfgBox.parentElement : null;
  const cfgOrigNext = cfgBox ? cfgBox.nextSibling : null;
  const calHudBtn = document.getElementById("azGeoCalHudBtn");
  const quickCalBtn = document.getElementById("azMapQuickCalibrateBtn");
  const cfgCloseBtn = document.getElementById("azGeoCfgCloseBtn");

  function setCalibratorPanelOpen(open, floatingOverMap) {
    if (!cfgBox) return;
    if (open) {
      if (floatingOverMap) {
        const host = document.getElementById("view-gps") || document.body;
        if (host && cfgBox.parentElement !== host) host.appendChild(cfgBox);
        cfgBox.classList.add("az-cal-floating");
      } else if (cfgOrigParent && cfgBox.parentElement !== cfgOrigParent) {
        cfgOrigParent.insertBefore(cfgBox, cfgOrigNext);
        cfgBox.classList.remove("az-cal-floating");
      }
      cfgBox.classList.add("is-open");
      updateCalibratorReadout();
    } else {
      cfgBox.classList.remove("is-open", "az-cal-floating");
      if (cfgOrigParent && cfgBox.parentElement !== cfgOrigParent) {
        cfgOrigParent.insertBefore(cfgBox, cfgOrigNext);
      }
    }
    if (cfgToggleBtn) {
      cfgToggleBtn.classList.toggle("active", open);
      cfgToggleBtn.classList.toggle("subtle", !open);
    }
    if (calHudBtn) {
      calHudBtn.classList.toggle("is-active", open);
    }
  }

  if (cfgToggleBtn && cfgBox) {
    cfgToggleBtn.addEventListener("click", () => {
      const open = !cfgBox.classList.contains("is-open");
      setCalibratorPanelOpen(open, false);
    });
  }
  if (calHudBtn && cfgBox) {
    calHudBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const open = !cfgBox.classList.contains("is-open");
      setCalibratorPanelOpen(open, open);
    });
  }
  if (quickCalBtn && cfgBox) {
    quickCalBtn.addEventListener("click", () => {
      setCalibratorPanelOpen(true, false);
      try { cfgBox.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {}
    });
  }
  if (cfgCloseBtn && cfgBox) {
    cfgCloseBtn.addEventListener("click", () => {
      setCalibratorPanelOpen(false, false);
    });
  }

  window.azimuteSetTravelMode = function (mode) {
    if (!mode) return;
    currentTravelMode = mode;
    if (modesWrap) {
      modesWrap.querySelectorAll("button[data-mode]").forEach((b) => {
        const match = b.getAttribute("data-mode") === mode;
        b.classList.toggle("active", match);
        b.classList.toggle("subtle", !match);
      });
    }
    const k9Modes = document.getElementById("azK9Modes");
    if (k9Modes) {
      const tState = getTacState();
      k9Modes.querySelectorAll("button[data-k9-mode]").forEach((b) => {
        const km = b.getAttribute("data-k9-mode");
        const match = (tState.k9VectorMode && km === "vetor") || (!tState.k9VectorMode && (km === mode || (mode === "moto" && km === "carro")));
        b.style.borderColor = match ? "#C5A869" : "";
        b.style.color = match ? "#C5A869" : "";
        b.style.background = match ? "#161616" : "";
      });
    }
    if (routeNowBtn) routeNowBtn.disabled = false;

    if (typeof window.azimuteRefreshK9Routes === "function") {
      window.azimuteRefreshK9Routes();
    }

    if (isNavigationStarted && activeRouteDest) {
      window.azimuteGeoRouteTo(activeRouteDest.lat, activeRouteDest.lng, activeRouteDest.name, true);
    } else if (activeRouteDest) {
      activeRouteDest = null;
      activeRouteSteps = [];
      activeRouteCoords = [];
      updateRouteSources();
      if (startNavBtn) {
        startNavBtn.disabled = true;
        startNavBtn.style.display = "none";
      }
      if (statusEl) statusEl.textContent = "Modal alterado. Toque em GERAR ROTA.";
    } else if (currentDestination && statusEl) {
      statusEl.textContent = "Modal " + (mode === "pe" ? "A PE" : mode === "moto" ? "MOTO" : "CARRO") + " selecionado. Toque em GERAR ROTA.";
    }
  };

  if (modesWrap) {
    modesWrap.querySelectorAll("button[data-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const m = btn.getAttribute("data-mode");
        if (pendingModeRoute && (m === "carro" || m === "pe")) {
          window.azimutePickRouteMode(m);
          return;
        }
        window.azimuteSetTravelMode(m);
      });
    });
  }

  const k9ModesWrap = document.getElementById("azK9Modes");
  if (k9ModesWrap) {
    k9ModesWrap.querySelectorAll("button[data-k9-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mVal = btn.getAttribute("data-k9-mode");
        const tState = getTacState();
        if (mVal === "vetor") {
          tState.k9VectorMode = true;
          if (!currentTravelMode) currentTravelMode = "pe";
          window.azimuteSetTravelMode(currentTravelMode);
        } else {
          tState.k9VectorMode = false;
          window.azimuteSetTravelMode(mVal);
        }
      });
    });
  }

  if (routeNowBtn) {
    routeNowBtn.addEventListener("click", () => {
      if (currentDestination) {
        window.azimuteGeoRouteTo(currentDestination.lat, currentDestination.lng, currentDestination.title, false);
      }
    });
  }

  window.azimuteGetTravelMode = () => currentTravelMode;

  window.azimuteStartActiveNavigation = function () {
    if (!activeRouteDest || !Array.isArray(activeRouteCoords) || activeRouteCoords.length < 2) {
      if (statusEl) statusEl.textContent = "Gere a rota primeiro antes de iniciar";
      return;
    }

    if (!lastPos) syncFromMainAzimuteGps(false);
    isNavigationStarted = true;
    userTouchPauseUntil = 0;
    handlingFreezeUntil = 0;
    setHeadingLockState(false);
    try { requestCompassPermissionIfNeeded(); } catch (_) {}
    setFollowState(true);
    setHeadingUpState(preferHeadingUp);
    refreshStabilizedHeading(true);
    updateRouteSources();

    if (destMarker && destMarker.getPopup()?.isOpen()) {
      destMarker.togglePopup();
    }

    window.azimuteSetCameraFocus("operator");
    const camLatLng = lastPos || activeRouteCoords[0];
    if (camLatLng) {
      const navPadTop = Math.round(((map.getContainer && map.getContainer().clientHeight) || 380) * 0.42);
      const navBearing = getActiveRouteBearing(camLatLng[0], camLatLng[1]);
      const reducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      map.stop();
      map.easeTo({
        center: [camLatLng[1], camLatLng[0]],
        zoom: 17.5,
        pitch: 60,
        bearing: navBearing,
        padding: { top: navPadTop, bottom: 20, left: 0, right: 0 },
        duration: reducedMotion ? 0 : 500,
        essential: true
      });
    }

    if (recenterNavBtn) recenterNavBtn.style.display = "none";
    const brCard = document.getElementById("azRouteBriefingCard");
    if (brCard) brCard.style.display = "none";
    if (tbtBar) tbtBar.classList.add("is-active");
    if (startNavBtn) {
      startNavBtn.disabled = true;
      startNavBtn.innerHTML = `<span>EM NAVEGACAO</span>`;
    }
    updateTurnByTurnProgress();
    window.azimuteUpdateRadarHudVisibility();
    statusEl.textContent = "Navegação ativa em tempo real";
  };

  if (startNavBtn) {
    startNavBtn.style.touchAction = "manipulation";
    startNavBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      window.azimuteStartActiveNavigation();
    });
  }

  function formatManeuverPt(step) {
    const m = step.maneuver || {};
    const type = m.type || "";
    const mod = m.modifier || "";
    const road = step.name ? ` na ${step.name}` : "";

    if (type === "arrive") return "Chegada ao destino";
    if (type === "depart") return `Siga${road || " em frente"}`;
    if (mod.includes("left")) return `Vire à esquerda${road}`;
    if (mod.includes("right")) return `Vire à direita${road}`;
    if (mod.includes("uturn")) return `Faça o retorno${road}`;
    return `Siga em frente${road}`;
  }

  function checkOffRouteAndRecalculate() {
    if (!isNavigationStarted || !activeRouteDest || !lastPos || activeRouteCoords.length < 2) return;
    if (Date.now() - lastRerouteTimestamp < 12000) return;

    let minDistKm = Infinity;
    for (let i = 0; i < activeRouteCoords.length - 1; i++) {
      const seg = pointToSegmentClosest(
        lastPos[0],
        lastPos[1],
        activeRouteCoords[i][0],
        activeRouteCoords[i][1],
        activeRouteCoords[i + 1][0],
        activeRouteCoords[i + 1][1]
      );
      if (seg.distKm < minDistKm) minDistKm = seg.distKm;
    }

    if (minDistKm > 0.045) {
      lastRerouteTimestamp = Date.now();
      statusEl.textContent = "Recalculando rota...";
      window.azimuteGeoRouteTo(activeRouteDest.lat, activeRouteDest.lng, activeRouteDest.name, true);
    }
  }

  function updateTurnByTurnProgress() {
    if (!activeRouteDest || !lastPos || !activeRouteSteps.length) return;

    const distToDestKm = calcDistanceKm(lastPos[0], lastPos[1], activeRouteDest.lat, activeRouteDest.lng);
    if (distToDestKm <= 0.03) {
      if (tbtNextEl) tbtNextEl.textContent = "Você chegou ao destino!";
      if (radarNextStepEl) radarNextStepEl.textContent = "Chegada ao destino";
      statusEl.textContent = "Destino alcançado";
      return;
    }

    let bestIdx = 0;
    let bestDist = Infinity;
    activeRouteSteps.forEach((st, idx) => {
      const loc = st.maneuver && st.maneuver.location;
      if (!loc) return;
      const d = calcDistanceKm(lastPos[0], lastPos[1], loc[1], loc[0]);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = idx;
      }
    });

    const nextStep = activeRouteSteps[Math.min(bestIdx + 1, activeRouteSteps.length - 1)];
    const nLoc = nextStep && nextStep.maneuver && nextStep.maneuver.location;
    let distMeters = 0;
    if (nLoc) {
      distMeters = Math.round(calcDistanceKm(lastPos[0], lastPos[1], nLoc[1], nLoc[0]) * 1000);
    }

    const actionText = formatManeuverPt(nextStep);
    const nextLabel = distMeters > 0 ? `Em ${distMeters} m • ${actionText}` : actionText;
    const syncedVia = readSyncedStreetFromLocationCard() || cachedCurrentStreet || "Via atual";

    let routePct = 0;
    if (Array.isArray(activeRouteCoords) && activeRouteCoords.length >= 2) {
      let totalLen = 0;
      const segLens = [];
      for (let i = 1; i < activeRouteCoords.length; i++) {
        const dSeg = calcDistanceKm(activeRouteCoords[i - 1][0], activeRouteCoords[i - 1][1], activeRouteCoords[i][0], activeRouteCoords[i][1]);
        segLens.push(dSeg);
        totalLen += dSeg;
      }
      let bestSeg = 0, bestProjD = Infinity, cumToSeg = 0, bestCum = 0;
      for (let i = 0; i < segLens.length; i++) {
        const a = activeRouteCoords[i], b = activeRouteCoords[i + 1];
        const dx = b[1] - a[1], dy = b[0] - a[0];
        const len2 = dx * dx + dy * dy;
        const tProj = len2 > 0 ? Math.max(0, Math.min(1, ((lastPos[1] - a[1]) * dx + (lastPos[0] - a[0]) * dy) / len2)) : 0;
        const pLat = a[0] + dy * tProj, pLng = a[1] + dx * tProj;
        const dp = calcDistanceKm(lastPos[0], lastPos[1], pLat, pLng);
        if (dp < bestProjD) {
          bestProjD = dp;
          bestSeg = i;
          bestCum = cumToSeg + segLens[i] * tProj;
        }
        cumToSeg += segLens[i];
      }
      if (totalLen > 0.01) routePct = Math.min(99, Math.max(0, Math.round((bestCum / totalLen) * 100)));
    }
    const tbtMetaEl = document.getElementById("azGeoTbtMeta");
    const remMin = Math.max(1, Math.round((distToDestKm / (currentTravelMode === "pe" ? 4.8 : currentTravelMode === "moto" ? 42 : 34)) * 60));
    const remDistStr = distToDestKm < 1 ? `${Math.round(distToDestKm * 1000)} m` : `${distToDestKm.toFixed(1).replace(".", ",")} km`;
    if (tbtNextEl) tbtNextEl.textContent = nextLabel;
    if (tbtCurrentEl) tbtCurrentEl.textContent = `Via atual: ${syncedVia}`;
    if (tbtMetaEl) tbtMetaEl.textContent = `${routePct}% • ${formatDurationMin(remMin)} • ${remDistStr}`;
    if (radarNextStepEl) radarNextStepEl.textContent = nextLabel;
    if (radarCurrentViaEl) radarCurrentViaEl.textContent = syncedVia;
  }

  window.azimuteUpdateRadarHudVisibility = function () {
    if (!radarHud) return;
    const drawerOpen = document.getElementById("azGeoDrawerBody")?.classList.contains("is-open");
    const shouldShow = (isNavigationStarted || !!activeRouteDest) && !drawerOpen;
    radarHud.classList.toggle("is-visible", shouldShow);
    if (shouldShow) {
      const rm = ensureRadarMap();
      if (rm) {
        setTimeout(() => {
          try { rm.resize(); } catch (_) {}
          if (lastPos) try { rm.setCenter([lastPos[1], lastPos[0]]); } catch (_) {}
        }, 80);
      }
    }
  };

  if (radarExpandBtn) {
    radarExpandBtn.addEventListener("click", () => {
      const body = document.getElementById("azGeoDrawerBody");
      if (body && !body.classList.contains("is-open")) {
        window.azimuteToggleGeoDrawer();
      }
      document.getElementById("az-geo-module")?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  }

  if (stopRouteBtn) {
    stopRouteBtn.addEventListener("click", () => {
      if (typeof window.azimuteClearDestinationAndRoute === "function") {
        window.azimuteClearDestinationAndRoute();
      }
      statusEl.textContent = "Rota encerrada";
    });
  }

  async function fetchOsrmRoute(origLat, origLng, destLat, destLng, isWalking) {
    if (window.AzMapOffline && typeof window.AzMapOffline.isOfflineActive === "function" && window.AzMapOffline.isOfflineActive()) {
      return null;
    }
    const endpoints = isWalking
      ? [
          `https://routing.openstreetmap.de/routed-foot/route/v1/foot/${origLng},${origLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`,
          `https://router.project-osrm.org/route/v1/foot/${origLng},${origLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`
        ]
      : [
          `https://router.project-osrm.org/route/v1/driving/${origLng},${origLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`,
          `https://routing.openstreetmap.de/routed-car/route/v1/driving/${origLng},${origLat};${destLng},${destLat}?overview=full&geometries=geojson&steps=true`
        ];

    for (const url of endpoints) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2000);
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        if (data && Array.isArray(data.routes) && data.routes.length) {
          return data.routes[0];
        }
      } catch (e) {}
    }
    return null;
  }

  // ===== MOTOR DE ROTA ESTILO GOOGLE MAPS: preview imediato + Carro / A pe + INICIAR =====
  function hideRouteModeChooser() {
    const el = document.getElementById("azRouteModeChooser");
    if (el) el.remove();
  }

  function formatDurationMin(totalMin) {
    const m = Math.max(1, Math.round(Number(totalMin) || 0));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}min` : `${h}h`;
  }

  function renderMapsRouteSheet(stage, info) {
    let el = document.getElementById("azRouteModeChooser");
    if (!el) {
      el = document.createElement("div");
      el.id = "azRouteModeChooser";
      el.style.cssText = "position:fixed;left:50%;bottom:calc(74px + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:var(--az-z-map-popover,100058);width:min(420px,94vw);height:auto;padding:11px 12px;border-radius:14px;background:#0D0D0D;border:1.5px solid #C5A869;box-shadow:0 10px 30px rgba(0,0,0,0.88);color:#F5F5F5;font-family:system-ui,sans-serif;box-sizing:border-box;display:block;";
      document.body.appendChild(el);
    } else {
      el.style.zIndex = "var(--az-z-map-popover, 100058)";
    }
    const esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
    const lt = Number((info && info.lat) || (activeRouteDest && activeRouteDest.lat) || (pendingModeRoute && pendingModeRoute.lat) || 0);
    const ln = Number((info && info.lng) || (activeRouteDest && activeRouteDest.lng) || (pendingModeRoute && pendingModeRoute.lng) || 0);
    const destTitle = (info && info.name) || (activeRouteDest && activeRouteDest.name) || (pendingModeRoute && pendingModeRoute.name) || (Number.isFinite(lt) ? (lt.toFixed(5) + ", " + ln.toFixed(5)) : "Destino");
    const selMode = (info && info.mode) || currentTravelMode || (pendingModeRoute && pendingModeRoute.mode) || "carro";

    if (stage === "error") {
      el.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<span style="font-size:11.5px;font-weight:800;color:#EF4444;">' + esc((info && info.summary) || "Sem sinal GPS para traçar rota") + '</span>' +
          '<button type="button" data-rm="clear" style="padding:6px 10px;border-radius:7px;border:1px solid #C5A869;background:#161616;color:#C5A869;font-size:10px;font-weight:800;cursor:pointer;">Fechar</button>' +
        '</div>';
    } else {
      const kmTxt = (info && info.km) ? (String(info.km) + " km") : "--";
      const minTxt = (info && info.min) ? ("~" + formatDurationMin(info.min)) : "--";
      const azDeg = (lastPos && Number.isFinite(lt) && Number.isFinite(ln)) ? Math.round(calcBearingDeg(lastPos[0], lastPos[1], lt, ln)) : 0;
      const statusBadge = stage === "calculating"
        ? "CALCULANDO ROTA..."
        : (esc(kmTxt) + " • " + esc(minTxt) + " • " + String(azDeg).padStart(3, "0") + "\u00B0");
      el.innerHTML =
        '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;margin-bottom:9px;">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font:900 10.5px monospace;color:#C5A869;letter-spacing:.4px;">' + statusBadge + '</div>' +
            '<div style="font:700 12.5px system-ui,sans-serif;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(destTitle) + '</div>' +
          '</div>' +
          '<button type="button" data-rm="clear" aria-label="Fechar rota" style="width:28px;height:28px;border-radius:8px;border:1px solid #EF4444;background:#161616;color:#EF4444;font:900 15px/1 sans-serif;cursor:pointer;flex-shrink:0;">×</button>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;">' +
          '<div style="display:inline-flex;background:#161616;border:1px solid #2A2A2A;border-radius:8px;padding:2px;flex-shrink:0;">' +
            '<button type="button" data-rm-mode="carro" style="padding:6px 10px;border-radius:6px;border:none;background:' + (selMode === "carro" ? '#C5A869' : 'transparent') + ';color:' + (selMode === "carro" ? '#0D0D0D' : '#8E8E93') + ';font:800 11px system-ui,sans-serif;cursor:pointer;">Carro</button>' +
            '<button type="button" data-rm-mode="pe" style="padding:6px 10px;border-radius:6px;border:none;background:' + (selMode === "pe" ? '#C5A869' : 'transparent') + ';color:' + (selMode === "pe" ? '#0D0D0D' : '#8E8E93') + ';font:800 11px system-ui,sans-serif;cursor:pointer;">A p\u00E9</button>' +
          '</div>' +
          '<button type="button" data-rm="start-nav" style="flex:1;padding:8px 12px;border-radius:8px;border:none;background:#22C55E;color:#052E16;font:900 11.5px system-ui,sans-serif;cursor:pointer;white-space:nowrap;">INICIAR ROTA</button>' +
          '<button type="button" data-rm="sv360" style="padding:8px 9px;border-radius:8px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:800 10.5px system-ui,sans-serif;cursor:pointer;">360\u00B0</button>' +
        '</div>';
    }

    el.querySelectorAll("button[data-rm-mode]").forEach(function (mb) {
      mb.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        const nextMode = mb.getAttribute("data-rm-mode") || "carro";
        if (Number.isFinite(lt) && Number.isFinite(ln)) {
          window.azimuteSetTravelMode(nextMode);
          window.azimuteGeoRouteTo(lt, ln, destTitle, false);
        }
      });
    });
    el.querySelectorAll("button[data-rm]").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.preventDefault(); ev.stopPropagation();
        const act = b.getAttribute("data-rm");
        if (act === "start-nav") {
          hideRouteModeChooser();
          window.azimuteStartActiveNavigation();
        } else if (act === "sv360") {
          hideRouteModeChooser();
          if (Number.isFinite(lt) && Number.isFinite(ln) && typeof window.azOpenStreetView360 === "function") {
            window.azOpenStreetView360(lt, ln);
          }
        } else {
          hideRouteModeChooser();
          if (typeof window.azimuteClearDestinationAndRoute === "function") {
            window.azimuteClearDestinationAndRoute();
          }
        }
      });
    });
  }
  const renderRouteModeChooser = renderMapsRouteSheet;

  window.azimuteRequestRoute = function (destLat, destLng, destName, opts) {
    const o = opts && typeof opts === "object" ? opts : {};
    routeFollowResolver = typeof o.follow === "function" ? o.follow : null;
    const modeToUse = (o.mode === "pe" || o.mode === "carro") ? o.mode : (currentTravelMode || "carro");
    window.azimuteSetTravelMode(modeToUse);
    currentDestination = { title: destName || "Destino", subtitle: "", lat: destLat, lng: destLng };
    isNavigationStarted = false;
    createDestinoPinMarker(destLat, destLng, destName || "DESTINO");
    return window.azimuteGeoRouteTo(destLat, destLng, destName || "Destino", Boolean(o.autoStart));
  };

  window.azimutePickRouteMode = async function (mode) {
    if (mode !== "carro" && mode !== "pe") return;
    window.azimuteSetTravelMode(mode);
    const tgt = activeRouteDest || currentDestination || pendingModeRoute;
    if (!tgt || !Number.isFinite(tgt.lat) || !Number.isFinite(tgt.lng)) return;
    await window.azimuteGeoRouteTo(tgt.lat, tgt.lng, tgt.name || tgt.title || "Destino", false);
  };

  // Destino dinamico (militar em movimento): recalcula quando o alvo se afasta > 35 m do destino da rota
  function startRouteFollowLoop() {
    if (routeFollowTimer) { clearInterval(routeFollowTimer); routeFollowTimer = null; }
    if (!routeFollowResolver) return;
    routeFollowTimer = setInterval(function () {
      if (!routeFollowResolver || !activeRouteDest) { clearInterval(routeFollowTimer); routeFollowTimer = null; return; }
      let cur = null;
      try { cur = routeFollowResolver(); } catch (_) {}
      if (!cur || !Number.isFinite(cur.lat) || !Number.isFinite(cur.lng)) return;
      const movedKm = calcDistanceKm(activeRouteDest.lat, activeRouteDest.lng, cur.lat, cur.lng);
      if (movedKm * 1000 >= 35 && !routeFollowBusy) {
        routeFollowBusy = true;
        Promise.resolve(window.azimuteGeoRouteTo(cur.lat, cur.lng, cur.name || activeRouteDest.name, isNavigationStarted))
          .catch(function () {})
          .then(function () { routeFollowBusy = false; });
      }
    }, 10000);
  }

  window.azimuteRouteToMission = async function (destLat, destLng, destName, autoStartNav) {
    if (!currentTravelMode) {
      if (typeof window.showView === "function") {
        try { window.showView("gps"); } catch (_) {}
      }
      return window.azimuteRequestRoute(destLat, destLng, destName, { autoStart: Boolean(autoStartNav) });
    }
    if (typeof window.showView === "function") {
      try { window.showView("gps"); } catch (_) {}
    }
    return window.azimuteGeoRouteTo(destLat, destLng, destName, Boolean(autoStartNav));
  };

  window.azimuteBuildRouteBriefing = function (destLat, destLng, destName, kmVal, minVal) {
    if (!routeBox) return;
    const azDeg = lastPos ? Math.round(calcBearingDeg(lastPos[0], lastPos[1], destLat, destLng)) : 0;
    const esc = function (s) {
      return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
        return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
      });
    };
    const distTxt = kmVal ? (String(kmVal) + " km") : "--";
    const etaTxt = minVal ? (String(minVal) + " min") : "--";
    routeBox.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:6px;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font:900 10px monospace;color:#C5A869;letter-spacing:.5px;">DESTINO</div>' +
          '<div style="font:800 12.5px system-ui,sans-serif;color:#F2EFE9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + esc(destName || "Destino") + '</div>' +
        '</div>' +
        '<button type="button" id="azGeoBoxClearRouteBtn" style="padding:6px 10px;border-radius:7px;border:1px solid #EF4444;background:#161616;color:#EF4444;font:900 10px system-ui,sans-serif;cursor:pointer;flex-shrink:0;">ENCERRAR ROTA</button>' +
      '</div>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px;background:#161616;border:1px solid #262626;border-radius:8px;padding:6px 8px;">' +
        '<div><div style="font:700 9px monospace;color:#C5A869;">DISTANCIA</div><div style="font:900 11.5px monospace;color:#F2EFE9;">' + esc(distTxt) + '</div></div>' +
        '<div><div style="font:700 9px monospace;color:#C5A869;">TEMPO EST.</div><div style="font:900 11.5px monospace;color:#F2EFE9;">' + esc(etaTxt) + '</div></div>' +
        '<div><div style="font:700 9px monospace;color:#C5A869;">AZIMUTE</div><div style="font:900 11.5px monospace;color:#F2EFE9;">' + String(azDeg).padStart(3, "0") + '\u00B0</div></div>' +
      '</div>';
    routeBox.style.display = "block";
    routeBox.classList.add("is-open");
    const clrBoxBtn = document.getElementById("azGeoBoxClearRouteBtn");
    if (clrBoxBtn) {
      clrBoxBtn.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        if (typeof window.azimuteClearDestinationAndRoute === "function") {
          window.azimuteClearDestinationAndRoute();
        }
      };
    }
  };

  window.azimuteGeoRouteTo = async function (destLat, destLng, destName, autoStartNav) {
    const isOfflineRoute = Boolean(window.AzMapOffline && typeof window.AzMapOffline.isOfflineActive === "function" && window.AzMapOffline.isOfflineActive());
    const effectiveTravelMode = currentTravelMode || (isOfflineRoute ? "carro" : null);
    if (!effectiveTravelMode) {
      window.azimuteRequestRoute(destLat, destLng, destName, { autoStart: Boolean(autoStartNav), follow: routeFollowResolver });
      return;
    }
    if (!lastPos) {
      syncFromMainAzimuteGps(false);
    }
    if (!lastPos) {
      if (statusEl) statusEl.textContent = "Aguardando sua posicao GPS para tracar rota...";
      renderMapsRouteSheet("error", { lat: destLat, lng: destLng, name: destName, summary: "Aguardando sua posição GPS para traçar rota..." });
      return;
    }

    activeRouteDest = { lat: destLat, lng: destLng, name: destName };
    const [origLat, origLng] = lastPos;
    const isWalking = effectiveTravelMode === "pe";

    // Traçado direto imediato para renderização instantânea no MapLibre
    activeRouteCoords = [[origLat, origLng], [destLat, destLng]];
    activeRouteSteps = [];
    updateRouteSources();
    drawOrbeVectorAndRing();

    const directKmNum = calcDistanceKm(origLat, origLng, destLat, destLng);
    const directKm = directKmNum.toFixed(1);
    const avgKmh = isWalking ? 4.8 : (currentTravelMode === "moto" ? 42 : 34);
    const directMin = Math.max(1, Math.round((directKmNum / avgKmh) * 60));
    let finalKm = directKm;
    let finalMin = directMin;
    window.azimuteBuildRouteBriefing(destLat, destLng, destName, directKm, directMin);
    if (!autoStartNav) {
      renderMapsRouteSheet("calculating", { lat: destLat, lng: destLng, name: destName, km: directKm, min: directMin, mode: currentTravelMode });
    }

    if (startNavBtn) {
      startNavBtn.disabled = true;
      startNavBtn.style.display = "none";
    }
    statusEl.textContent = "Calculando rota (" + currentTravelMode + ")...";

    const route = await fetchOsrmRoute(origLat, origLng, destLat, destLng, isWalking);

    if (route && route.geometry && Array.isArray(route.geometry.coordinates) && route.geometry.coordinates.length >= 2) {
      activeRouteCoords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      activeRouteSteps = (route.legs && route.legs[0] && route.legs[0].steps) || [];
      updateRouteSources();
      drawOrbeVectorAndRing();

      if (destMarker && destMarker.getPopup()?.isOpen()) {
        destMarker.togglePopup();
      }

      const km = (route.distance / 1000).toFixed(1);
      let durationSec = route.duration;
      if (currentTravelMode === "moto") {
        durationSec = durationSec * 0.75;
      }
      const min = Math.max(1, Math.round(durationSec / 60));
      finalKm = km;
      finalMin = min;
      const modeLabel = currentTravelMode === "pe" ? "A pe" : currentTravelMode === "moto" ? "Moto" : "Carro";
      let s1 = targetEl.querySelector("strong");
      if (!s1) {
        targetEl.textContent = "Destino: ";
        s1 = document.createElement("strong");
        targetEl.appendChild(s1);
      }
      s1.textContent = `${destName} [${modeLabel}: ${km} km / ${formatDurationMin(min)}]`;
      window.azimuteBuildRouteBriefing(destLat, destLng, destName, km, min);
    } else {
      const modeLabel = currentTravelMode === "pe" ? "A pe" : currentTravelMode === "moto" ? "Moto" : "Carro";
      let s2 = targetEl.querySelector("strong");
      if (!s2) {
        targetEl.textContent = "Destino: ";
        s2 = document.createElement("strong");
        targetEl.appendChild(s2);
      }
      s2.textContent = `${destName} [${modeLabel}: ${directKm} km / ~${formatDurationMin(directMin)}]`;
    }
    window._azLastRouteKm = finalKm;
    window._azLastRouteMin = finalMin;

    if (startNavBtn) {
      // INICIAR ROTA so aparece depois da escolha explicita do modo + rota calculada
      startNavBtn.disabled = false;
      startNavBtn.style.display = "none";
      startNavBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 20,12 5,21"/></svg><span>INICIAR ROTA</span>`;
    }
    if (typeof window.azSyncOperatorColorOnMap === "function") {
      window.azSyncOperatorColorOnMap();
    }
    try {
      window.dispatchEvent(new CustomEvent("az:route-generated", {
        detail: {
          lat: destLat,
          lng: destLng,
          name: destName,
          mode: currentTravelMode,
          coords: activeRouteCoords.map(function (c) { return [c[1], c[0]]; }),
          colorHex: getActiveOperatorColorHex()
        }
      }));
    } catch (_) {}

    if (autoStartNav) {
      hideRouteModeChooser();
      window.azimuteStartActiveNavigation();
    } else {
      isNavigationStarted = false;
      setFollowState(false);
      setHeadingUpState(false);
      const bounds = new maplibregl.LngLatBounds();
      activeRouteCoords.forEach(([lat, lng]) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, { padding: { top: 80, bottom: 190, left: 48, right: 48 }, pitch: 0, maxZoom: 16 });
      if (recenterNavBtn) recenterNavBtn.style.display = "none";
      const brCard = document.getElementById("azRouteBriefingCard");
      if (brCard) brCard.style.display = "none";
      if (tbtBar) tbtBar.classList.add("is-active");
      updateTurnByTurnProgress();
      window.azimuteUpdateRadarHudVisibility();
      if (statusEl) statusEl.textContent = `Rota pronta (${finalKm} km • ~${formatDurationMin(finalMin)}). Toque em INICIAR ROTA.`;
      renderMapsRouteSheet("ready", {
        lat: destLat,
        lng: destLng,
        name: destName,
        km: finalKm,
        min: finalMin,
        mode: currentTravelMode
      });
      startRouteFollowLoop();
    }
  };

  function syncColorSwatches() {
    if (!colorsWrap) return;
    colorsWrap.querySelectorAll("button[data-color]").forEach((b) => {
      b.classList.toggle("is-selected", b.getAttribute("data-color") === arrowColor);
    });
  }
  syncColorSwatches();

  if (colorsWrap) {
    colorsWrap.querySelectorAll("button[data-color]").forEach((btn) => {
      btn.addEventListener("click", () => {
        arrowColor = btn.getAttribute("data-color") || "#C5A869";
        localStorage.setItem("az_geo_arrow_color", arrowColor); if (typeof window.azSyncOperatorColorOnMap === "function") window.azSyncOperatorColorOnMap();
        syncColorSwatches();
        updateDirectionalIcons(true);
      });
    });
  }

  if (headingUpBtn) {
    headingUpBtn.addEventListener("click", () => {
      userTouchPauseUntil = 0;
      preferHeadingUp = !preferHeadingUp;
      try { localStorage.setItem("az_geo_heading_up", preferHeadingUp ? "1" : "0"); } catch (_) {}
      setHeadingUpState(preferHeadingUp, !preferHeadingUp ? true : undefined);
      if (headingUpMode) refreshStabilizedHeading(true);
    });
  }

  if (followBtn) {
    followBtn.addEventListener("click", () => {
      const nextFollow = !followGps;
      if (nextFollow) {
        userTouchPauseUntil = 0;
        if (typeof window.azimuteSetCameraFocus === "function") window.azimuteSetCameraFocus("operator");
      } else {
        setFollowState(false);
      }
      if (followGps && lastPos) {
        clearCityHighlight();
        map.resize();
        map.flyTo({ center: [lastPos[1], lastPos[0]], zoom: 17 });
      }
    });
  }

  function syncElevButton() {
    if (!elevToggleBtn) return;
    elevToggleBtn.textContent = showElevation ? "Ativado" : "Desativado";
    elevToggleBtn.classList.toggle("active", showElevation);
    elevToggleBtn.classList.toggle("subtle", !showElevation);
  }
  syncElevButton();

  if (elevToggleBtn) {
    elevToggleBtn.addEventListener("click", () => {
      showElevation = !showElevation;
      localStorage.setItem("az_geo_elev_enabled", showElevation ? "1" : "0");
      syncElevButton();
      recomputeQuadranteSectors(true);
    });
  }

  function persistPins() {
    localStorage.setItem("az_geo_pins_v1", JSON.stringify(savedPins));
  }

  function ensureSavedPinsLayers() {
    if (!isStyleReady(map)) return false;
    try {
      if (!map.getSource("az-saved-pins-src")) {
        map.addSource("az-saved-pins-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] },
          cluster: true,
          clusterMaxZoom: 14,
          clusterRadius: 45
        });
      }
      if (!map.getLayer("az-saved-pins-clusters")) {
        map.addLayer({
          id: "az-saved-pins-clusters",
          type: "circle",
          source: "az-saved-pins-src",
          filter: ["has", "point_count"],
          paint: {
            "circle-color": "#C5A869",
            "circle-radius": ["step", ["get", "point_count"], 14, 15, 18, 50, 22],
            "circle-stroke-color": "#010101",
            "circle-stroke-width": 2.2
          }
        });
        map.addLayer({
          id: "az-saved-pins-cluster-count",
          type: "symbol",
          source: "az-saved-pins-src",
          filter: ["has", "point_count"],
          layout: {
            "text-field": "{point_count_abbreviated}",
            "text-size": 11.5,
            "text-allow-overlap": true
          },
          paint: {
            "text-color": "#010101"
          }
        });
        map.addLayer({
          id: "az-saved-pins-unclustered",
          type: "circle",
          source: "az-saved-pins-src",
          filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 6, 16, 9],
            "circle-color": ["coalesce", ["get", "color"], "#C5A869"],
            "circle-stroke-color": "#010101",
            "circle-stroke-width": 2.2
          }
        });
        map.addLayer({
          id: "az-saved-pins-labels",
          type: "symbol",
          source: "az-saved-pins-src",
          filter: ["!", ["has", "point_count"]],
          minzoom: 13,
          layout: {
            "text-field": ["get", "title"],
            "text-size": 11,
            "text-offset": [0, 1.35],
            "text-anchor": "top",
            "text-max-width": 12
          },
          paint: {
            "text-color": "#F2F0EA",
            "text-halo-color": "#010101",
            "text-halo-width": 2
          }
        });

        if (!map._azSavedPinsEventsBound) {
          map._azSavedPinsEventsBound = true;
          map.on("mouseenter", "az-saved-pins-clusters", () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", "az-saved-pins-clusters", () => { map.getCanvas().style.cursor = ""; });
          map.on("click", "az-saved-pins-clusters", (e) => {
            const feats = map.queryRenderedFeatures(e.point, { layers: ["az-saved-pins-clusters"] });
            if (!feats.length) return;
            const clusterId = feats[0].properties.cluster_id;
            const src = map.getSource("az-saved-pins-src");
            if (src && typeof src.getClusterExpansionZoom === "function") {
              src.getClusterExpansionZoom(clusterId, (err, zoom) => {
                if (!err) map.easeTo({ center: feats[0].geometry.coordinates, zoom });
              });
            }
          });

          map.on("mouseenter", "az-saved-pins-unclustered", () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", "az-saved-pins-unclustered", () => { map.getCanvas().style.cursor = ""; });
          map.on("click", "az-saved-pins-unclustered", (e) => {
            if (!e.features || !e.features.length) return;
            const f = e.features[0];
            const [lng, lat] = f.geometry.coordinates;
            const pr = f.properties || {};
            clearActiveCoordPopup();
            _azActiveCoordPopup = new maplibregl.Popup({ offset: 14 })
              .setLngLat([lng, lat])
              .setHTML(buildPopupHtml(pr.title || "Alfinete", pr.note || "", lat, lng, pr.id, null))
              .addTo(map);
          });
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function renderSavedPins() {
    pinMarkers.forEach((m) => m.remove());
    pinMarkers = [];

    if (!ensureSavedPinsLayers()) {
      map.once("idle", renderSavedPins);
    } else {
      const features = savedPins
        .filter((pin) => typeof pin.lat === "number" && typeof pin.lng === "number")
        .map((pin, idx) => {
          const seqNum = "#" + String(idx + 1).padStart(2, "0");
          const baseTitle = pin.title || "Alfinete";
          const numberedTitle = /^#\d+\s*[•\-]/.test(baseTitle) ? baseTitle : (seqNum + " • " + baseTitle);
          return {
            type: "Feature",
            geometry: { type: "Point", coordinates: [pin.lng, pin.lat] },
            properties: {
              id: pin.id || "",
              title: numberedTitle,
              note: pin.note || "",
              color: pin.color || "#C5A869",
              lat: pin.lat,
              lng: pin.lng
            }
          };
        });
      const src = map.getSource("az-saved-pins-src");
      if (src) src.setData({ type: "FeatureCollection", features });
    }

    drawOrbeVectorAndRing();
  }
  renderSavedPins();

  if (exportPinsBtn) {
    exportPinsBtn.addEventListener("click", () => {
      const payload = {
        app: "AZIMUTE",
        exportedAt: new Date().toISOString(),
        pins: savedPins
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `azimute_pacote_${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      if (statusEl) statusEl.textContent = `Pacote exportado (${savedPins.length} alfinetes)`;
    });
  }

  if (importPinsBtn && importPinsInput) {
    importPinsBtn.addEventListener("click", () => {
      importPinsInput.click();
    });
    importPinsInput.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result || "{}"));
          const incoming = Array.isArray(parsed) ? parsed : Array.isArray(parsed.pins) ? parsed.pins : [];
          let added = 0;
          incoming.forEach((item) => {
            if (typeof item.lat === "number" && typeof item.lng === "number") {
              savedPins.push({
                id: "pin_" + Date.now() + "_" + added,
                title: String(item.title || "Ponto Importado"),
                note: String(item.note || ""),
                color: String(item.color || "#C5A869"),
                lat: item.lat,
                lng: item.lng
              });
              added++;
            }
          });
          persistPins();
          renderSavedPins();
          if (statusEl) statusEl.textContent = `${added} alfinetes importados ao mapa`;
        } catch (err) {
          if (statusEl) statusEl.textContent = "Arquivo JSON inválido";
        }
        importPinsInput.value = "";
      };
      reader.readAsText(file);
    });
  }

  window.azimuteOpenPinForm = function (lat, lng, defaultTitle) {
    pendingPinCoords = { lat, lng };
    if (pinCoordsLabel) {
      pinCoordsLabel.textContent = `Novo Alfinete (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
    }
    if (pinTitleInput) pinTitleInput.value = defaultTitle || "";
    if (pinNoteInput) pinNoteInput.value = "";
    if (pinForm) pinForm.classList.add("is-open");
  };

  window.azimuteDeletePin = function (pinId) {
    const removed = savedPins.find((p) => p.id === pinId);
    savedPins = savedPins.filter((p) => p.id !== pinId);
    persistPins();
    renderSavedPins();
    if (removed && ((activeRouteDest && Math.abs(activeRouteDest.lat - removed.lat) < 0.0003 && Math.abs(activeRouteDest.lng - removed.lng) < 0.0003) || (currentDestination && Math.abs(currentDestination.lat - removed.lat) < 0.0003 && Math.abs(currentDestination.lng - removed.lng) < 0.0003))) {
      window.azimuteClearDestinationAndRoute();
    }
    statusEl.textContent = "Alfinete removido";
  };

  if (addPinBtn) {
    addPinBtn.addEventListener("click", () => {
      pinDropMode = !pinDropMode;
      addPinBtn.classList.toggle("active", pinDropMode);
      addPinBtn.classList.toggle("subtle", !pinDropMode);
      statusEl.textContent = pinDropMode
        ? "Toque no ponto do mapa para fixar o alfinete"
        : "Modo alfinete cancelado";
    });
  }

  function getActiveOperatorColorHex() {
    try {
      const tacRef = window.AzTac && window.AzTac.tac ? window.AzTac.tac : null;
      const c = (typeof localStorage !== "undefined" && localStorage.getItem("az_geo_arrow_color")) ||
        (tacRef && tacRef.myColor) ||
        arrowColor ||
        "#C5A869";
      return /^#[0-9A-Fa-f]{6}$/.test(String(c).trim()) ? String(c).trim() : "#C5A869";
    } catch (_) { return "#C5A869"; }
  }

  function hexToRgba35(hex) {
    const h = String(hex || "#C5A869").replace("#", "");
    const r = parseInt(h.slice(0, 2), 16) || 197;
    const g = parseInt(h.slice(2, 4), 16) || 168;
    const b = parseInt(h.slice(4, 6), 16) || 105;
    return "rgba(" + r + ", " + g + ", " + b + ", 0.35)";
  }

  window.azSyncOperatorColorOnMap = function () {
    const opCol = getActiveOperatorColorHex();
    const opRgba = hexToRgba35(opCol);
    [map, radarMap].forEach(function (m) {
      if (!m || !m.getLayer) return;
      ["az-route-line", "az-radar-route-line"].forEach(function (lid) {
        try { if (m.getLayer(lid)) m.setPaintProperty(lid, "line-color", opCol); } catch (_) {}
      });
    });
    const circleEl = typeof document !== "undefined" ? document.getElementById("azSv360Circle") : null;
    if (circleEl) circleEl.style.border = "2px solid " + opCol;
    const binocEl = typeof document !== "undefined" ? document.getElementById("azSv360BinocSvg") : null;
    if (binocEl) binocEl.setAttribute("stroke", opCol);
    const conePath = typeof document !== "undefined" ? document.getElementById("azSv360ConePath") : null;
    if (conePath) {
      conePath.setAttribute("fill", opRgba);
      conePath.setAttribute("stroke", opCol);
    }
  };

  let _azActiveCoordPopup = null;
  let _azSv360Marker = null;
  let _azSv360Heading = 0;
  let _azSv360Lat = null;
  let _azSv360Lng = null;

  function clearActiveCoordPopup() {
    if (_azActiveCoordPopup) {
      try { _azActiveCoordPopup.remove(); } catch (_) {}
      _azActiveCoordPopup = null;
    }
    if (typeof document !== "undefined") {
      document.querySelectorAll(".maplibregl-popup").forEach(function (el) {
        try { el.remove(); } catch (_) {}
      });
    }
  }

  function buildSv360Url(lt, ln, headingDeg) {
    let savedKey = null;
    try { if (typeof localStorage !== "undefined") savedKey = localStorage.getItem("az_gmaps_embed_key"); } catch (_) {}
    const keyVal = savedKey === null ? "AIzaSyA9PAreQMgztmOVp0NL2V41mj-r82MgOvo" : String(savedKey).trim();
    const h = Math.round(((headingDeg % 360) + 360) % 360);
    return keyVal
      ? ("https://www.google.com/maps/embed/v1/streetview?key=" + encodeURIComponent(keyVal) + "&location=" + lt + "," + ln + "&heading=" + h + "&pitch=0&fov=90")
      : ("https://maps.google.com/maps?q=" + lt + "," + ln + "&layer=c&cbll=" + lt + "," + ln + "&cbp=12," + h + ",,0,0&output=svembed");
  }

  let _azSv360Panorama = null;
  let _azGmapsJsPromise = null;
  let _azGmapsAuthFailed = false;

  function getSv360ApiKey() {
    let savedKey = null;
    try { if (typeof localStorage !== "undefined") savedKey = localStorage.getItem("az_gmaps_embed_key"); } catch (_) {}
    return savedKey === null ? "AIzaSyA9PAreQMgztmOVp0NL2V41mj-r82MgOvo" : String(savedKey).trim();
  }

  function headingToCardinal(deg) {
    const dirs = ["N", "NE", "L", "SE", "S", "SO", "O", "NO"];
    const idx = Math.round((((deg % 360) + 360) % 360) / 45) % 8;
    return dirs[idx];
  }

  let _azSv360RotateBound = false;
  function sync360ConeTransform() {
    const mapBrg = (map && typeof map.getBearing === "function" && Number.isFinite(map.getBearing())) ? map.getBearing() : 0;
    const relDeg = ((_azSv360Heading - mapBrg) % 360 + 360) % 360;
    const cone = typeof document !== "undefined" ? document.getElementById("azSv360ConeSvg") : null;
    if (cone) {
      cone.style.transformOrigin = "60px 60px";
      cone.style.transform = "rotate(" + relDeg.toFixed(1) + "deg)";
    }
    const binoc = typeof document !== "undefined" ? document.getElementById("azSv360BinocSvg") : null;
    if (binoc) binoc.style.transform = "rotate(" + relDeg.toFixed(1) + "deg)";
  }

  function syncSv360VisualOnly() {
    const h = Math.round(((_azSv360Heading % 360) + 360) % 360);
    sync360ConeTransform();
    const hdgTxt = typeof document !== "undefined" ? document.getElementById("azSv360HeadingText") : null;
    if (hdgTxt) hdgTxt.textContent = String(h).padStart(3, "0") + "\u00B0 " + headingToCardinal(h);
  }

  function ensureSv360Preconnect() {
    if (typeof document === "undefined" || document.getElementById("azSv360Preconnect")) return;
    ["https://maps.googleapis.com", "https://www.google.com"].forEach(function (href, idx) {
      const l = document.createElement("link");
      if (idx === 0) l.id = "azSv360Preconnect";
      l.rel = "preconnect";
      l.href = href;
      l.crossOrigin = "anonymous";
      document.head.appendChild(l);
    });
  }

  function renderSv360IframeFallback(bodyEl, lt, ln, headingDeg) {
    if (!bodyEl) return;
    _azSv360Panorama = null;
    const iframeUrl = buildSv360Url(lt, ln, headingDeg);
    let ifr = document.getElementById("azSv360Iframe");
    let loader = document.getElementById("azSv360LoadingBar");
    if (!ifr) {
      bodyEl.innerHTML =
        '<div id="azSv360LoadingBar" style="position:absolute;inset:0;z-index:3;background:#0D0D0D;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;text-align:center;">' +
          '<div style="font:700 12px system-ui,sans-serif;color:#C5A869;">Carregando vista 360...</div>' +
          '<button type="button" id="azSv360ExtBtn" style="padding:6px 12px;border-radius:6px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:700 11px system-ui,sans-serif;cursor:pointer;">Abrir Externo</button>' +
        '</div>' +
        '<iframe id="azSv360Iframe" src="' + iframeUrl + '" allowfullscreen style="width:100%;height:calc(100% - 38px);min-height:220px;flex:1;border:0;border-radius:8px;background:#0D0D0D;display:block;"></iframe>';
      ifr = document.getElementById("azSv360Iframe");
      loader = document.getElementById("azSv360LoadingBar");
    } else {
      if (loader) loader.style.display = "flex";
      ifr.src = iframeUrl;
    }
    const extBtn = document.getElementById("azSv360ExtBtn");
    if (extBtn) {
      extBtn.onclick = function () {
        if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.openStreetView === "function") {
          window.AzNexos.native.openStreetView(lt, ln);
        } else {
          window.open("https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + lt + "," + ln, "_blank", "noopener,noreferrer");
        }
      };
    }
    if (ifr) {
      let done = false;
      const timer = setTimeout(function () {
        if (done) return;
        const ld = document.getElementById("azSv360LoadingBar");
        if (ld) {
          const msg = ld.querySelector("div");
          if (msg) msg.textContent = "Carregamento lento. Use Abrir Externo para ver no Street View.";
        }
      }, 7000);
      ifr.onload = function () {
        done = true;
        clearTimeout(timer);
        const ld = document.getElementById("azSv360LoadingBar");
        if (ld) ld.style.display = "none";
      };
    }
  }

  function loadGoogleMapsJsApi(keyVal) {
    if (_azGmapsAuthFailed || !keyVal) return Promise.reject(new Error("no_key_or_auth_failed"));
    if (typeof window !== "undefined" && window.google && window.google.maps && window.google.maps.StreetViewPanorama) {
      return Promise.resolve(window.google.maps);
    }
    if (_azGmapsJsPromise) return _azGmapsJsPromise;
    _azGmapsJsPromise = new Promise(function (resolve, reject) {
      if (typeof document === "undefined") { reject(new Error("no_doc")); return; }
      const prevFail = window.gm_authFailure;
      window.gm_authFailure = function () {
        _azGmapsAuthFailed = true;
        if (typeof prevFail === "function") { try { prevFail(); } catch (_) {} }
        const bodyEl = document.getElementById("azSv360Body");
        if (bodyEl && Number.isFinite(_azSv360Lat) && Number.isFinite(_azSv360Lng)) {
          renderSv360IframeFallback(bodyEl, _azSv360Lat, _azSv360Lng, _azSv360Heading);
        }
      };
      const s = document.createElement("script");
      s.async = true;
      s.defer = true;
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(keyVal);
      s.onload = function () {
        if (!_azGmapsAuthFailed && window.google && window.google.maps && window.google.maps.StreetViewPanorama) {
          resolve(window.google.maps);
        } else {
          reject(new Error("gmaps_unavailable"));
        }
      };
      s.onerror = function () { reject(new Error("gmaps_load_error")); };
      document.head.appendChild(s);
    });
    return _azGmapsJsPromise;
  }

  function syncSv360PanoramaOrIframe() {
    if (_azSv360Panorama && typeof _azSv360Panorama.setPov === "function") {
      try { _azSv360Panorama.setPov({ heading: _azSv360Heading, pitch: 0 }); } catch (_) {}
      return;
    }
    const ifr = typeof document !== "undefined" ? document.getElementById("azSv360Iframe") : null;
    if (ifr && Number.isFinite(_azSv360Lat) && Number.isFinite(_azSv360Lng)) {
      ifr.src = buildSv360Url(_azSv360Lat, _azSv360Lng, _azSv360Heading);
    }
  }

  window.azOpenStreetView360 = function (lat, lng) {
    if (typeof document === "undefined") return;
    const lt = Number(lat), ln = Number(lng);
    if (!Number.isFinite(lt) || !Number.isFinite(ln)) return;
    _azSv360Lat = lt;
    _azSv360Lng = ln;

    clearActiveCoordPopup();

    const opCol = getActiveOperatorColorHex();
    const opRgba = hexToRgba35(opCol);
    if (!_azSv360Marker && typeof maplibregl !== "undefined" && map) {
      const mkEl = document.createElement("div");
      mkEl.style.cssText = "position:relative;width:120px;height:120px;overflow:visible;pointer-events:none;z-index:60;";
      mkEl.innerHTML =
        '<svg id="azSv360ConeSvg" width="120" height="120" viewBox="0 0 120 120" style="position:absolute; inset:0; overflow:visible; pointer-events:none; transform: rotate(' + _azSv360Heading + 'deg); transform-origin: 60px 60px; transition: transform 0.08s linear;">' +
          '<path id="azSv360ConePath" d="M 60 60 L 32 10 A 56 56 0 0 1 88 10 Z" fill="' + opRgba + '" stroke="' + opCol + '" stroke-width="1.3" style="pointer-events:auto;cursor:grab;"/>' +
          '<circle cx="60" cy="12" r="9" fill="transparent" style="pointer-events:auto;cursor:grab;"/>' +
        '</svg>' +
        '<div id="azSv360Circle" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;width:32px;height:32px;border-radius:50%;background:#0D0D0D;border:2px solid ' + opCol + ';box-shadow:0 2px 8px rgba(0,0,0,0.9);display:flex;align-items:center;justify-content:center;box-sizing:border-box;pointer-events:none;">' +
          '<svg id="azSv360BinocSvg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' + opCol + '" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="transform: rotate(' + _azSv360Heading + 'deg); transition: transform 0.08s linear;">' +
            '<path d="M10 10h4"/><path d="M19 7V4a1 1 0 0 0-1-1h-2a1 1 0 0 0-1 1v3"/><path d="M9 7V4a1 1 0 0 0-1-1H6a1 1 0 0 0-1 1v3"/>' +
            '<circle cx="7" cy="15" r="4"/><circle cx="17" cy="15" r="4"/><path d="M3 15l2-8h4l1 3"/><path d="M21 15l-2-8h-4l-1 3"/>' +
          '</svg>' +
        '</div>';
      _azSv360Marker = new maplibregl.Marker({ element: mkEl, anchor: "center" }).setLngLat([ln, lt]).addTo(map);
      try {
        const rootMk = _azSv360Marker.getElement();
        if (rootMk) { rootMk.style.zIndex = "60"; rootMk.style.overflow = "visible"; }
      } catch (_) {}
      const coneSvg = mkEl.querySelector("#azSv360ConeSvg");
      if (coneSvg) {
        coneSvg.addEventListener("pointerdown", function (ev) {
          if (ev.stopPropagation) ev.stopPropagation();
          if (ev.preventDefault) ev.preventDefault();
          try { if (map && map.dragPan) map.dragPan.disable(); } catch (_) {}
          const onMove = function (mv) {
            const rect = mkEl.getBoundingClientRect();
            const cx = rect.left + rect.width / 2;
            const cy = rect.top + rect.height / 2;
            const deg = Math.round(Math.atan2(mv.clientX - cx, -(mv.clientY - cy)) * 180 / Math.PI);
            _azSv360Heading = ((deg % 360) + 360) % 360;
            syncSv360VisualOnly();
          };
          const onUp = function () {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
            window.removeEventListener("pointercancel", onUp);
            try { if (map && map.dragPan) map.dragPan.enable(); } catch (_) {}
            syncSv360PanoramaOrIframe();
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
          window.addEventListener("pointercancel", onUp);
        });
      }
    } else if (_azSv360Marker) {
      _azSv360Marker.setLngLat([ln, lt]);
      if (typeof window.azSyncOperatorColorOnMap === "function") window.azSyncOperatorColorOnMap();
    }

    let panel = document.getElementById("azStreetView360Modal");
    if (!panel) {
      panel = document.createElement("aside");
      panel.id = "azStreetView360Modal";
      panel.setAttribute("role", "dialog");
      panel.setAttribute("aria-label", "Visao da Rua 360");
    }
    if (panel.parentElement !== document.body) {
      document.body.appendChild(panel);
    }
    panel.classList.add("is-open");
    if (document.body) document.body.classList.add("az-sv360-open");
    panel.style.cssText = "position:fixed;left:0;right:0;bottom:64px;height:280px;min-height:280px;display:flex !important;flex-direction:column;background:#0D0D0D;border-top:1px solid #C5A869;padding:8px 10px;color:#F5F5F5;z-index:9990;box-shadow:0 -8px 28px rgba(0,0,0,0.88);box-sizing:border-box;";

    const isOnline = (typeof navigator === "undefined" || navigator.onLine !== false);
    const coordsStr = lt.toFixed(5) + ", " + ln.toFixed(5);
    const existingBody = document.getElementById("azSv360Body");

    if (panel.style.display === "flex" && existingBody && _azSv360Panorama && typeof _azSv360Panorama.setPosition === "function" && isOnline) {
      const cTxt = document.getElementById("azSv360CoordsText");
      if (cTxt) cTxt.textContent = coordsStr;
      try { _azSv360Panorama.setPosition({ lat: lt, lng: ln }); } catch (_) {}
      return;
    }

    _azSv360Panorama = null;
    panel.innerHTML =
      '<div style="flex-shrink:0;display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px solid #262626;">' +
        '<div style="min-width:0;">' +
          '<div style="font:900 11.5px system-ui,sans-serif;color:#C5A869;">Vis\u00E3o da Rua 360\u00B0</div>' +
          '<div id="azSv360CoordsText" style="font:700 10px monospace;color:#8E8E93;">' + coordsStr + '</div>' +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">' +
          '<button type="button" id="azSv360RotLeftBtn" title="Girar -45 graus" style="padding:4px 7px;border-radius:6px;border:1px solid #2A2A2A;background:#161616;color:#C5A869;font:800 10px system-ui,sans-serif;cursor:pointer;">\u25C4</button>' +
          '<span id="azSv360HeadingText" style="font:800 10px monospace;color:' + opCol + ';min-width:46px;text-align:center;">' + String(_azSv360Heading).padStart(3, "0") + '\u00B0 ' + headingToCardinal(_azSv360Heading) + '</span>' +
          '<button type="button" id="azSv360RotRightBtn" title="Girar +45 graus" style="padding:4px 7px;border-radius:6px;border:1px solid #2A2A2A;background:#161616;color:#C5A869;font:800 10px system-ui,sans-serif;cursor:pointer;">\u25BA</button>' +
          '<button type="button" id="azSv360CloseBtn" style="padding:5px 10px;border-radius:7px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:800 10px system-ui,sans-serif;cursor:pointer;">Fechar</button>' +
        '</div>' +
      '</div>' +
      '<div id="azSv360Body" style="margin-top:6px;width:100%;height:calc(100% - 38px);min-height:220px;flex:1;display:flex;flex-direction:column;position:relative;border-radius:8px;overflow:hidden;background:#161616;"></div>';
    syncSv360VisualOnly();

    const bodyEl = document.getElementById("azSv360Body");
    if (!isOnline) {
      if (bodyEl) bodyEl.innerHTML = '<div style="padding:18px 12px;height:100%;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:1px solid #2A2A2A;border-radius:8px;text-align:center;color:#C5A869;font:700 11.5px system-ui,sans-serif;">Sem conex\u00E3o com a internet. Mapa offline mantido ativo.</div>';
    } else if (bodyEl) {
      ensureSv360Preconnect();
      bodyEl.innerHTML =
        '<div id="azSv360InitLoader" style="position:absolute;inset:0;z-index:2;background:#0D0D0D;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:12px;text-align:center;">' +
          '<div style="font:700 12px system-ui,sans-serif;color:#C5A869;">Carregando vista 360...</div>' +
          '<button type="button" id="azSv360QuickExtBtn" style="padding:6px 12px;border-radius:6px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:700 11px system-ui,sans-serif;cursor:pointer;">Abrir Externo</button>' +
        '</div>';
      const quickExt = document.getElementById("azSv360QuickExtBtn");
      if (quickExt) {
        quickExt.onclick = function () {
          if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.openStreetView === "function") {
            window.AzNexos.native.openStreetView(_azSv360Lat, _azSv360Lng);
          } else {
            window.open("https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + _azSv360Lat + "," + _azSv360Lng, "_blank", "noopener,noreferrer");
          }
        };
      }
      let svResolved = false;
      const svTimeout = setTimeout(function () {
        if (svResolved) return;
        svResolved = true;
        if (document.getElementById("azSv360Body") && panel.style.display === "flex") {
          renderSv360IframeFallback(bodyEl, _azSv360Lat, _azSv360Lng, _azSv360Heading);
        }
      }, 7000);
      const keyVal = getSv360ApiKey();
      loadGoogleMapsJsApi(keyVal).then(function (gm) {
        if (svResolved) return;
        svResolved = true;
        clearTimeout(svTimeout);
        if (!document.getElementById("azSv360Body") || panel.style.display !== "flex" || _azGmapsAuthFailed) return;
        _azSv360Panorama = new gm.StreetViewPanorama(bodyEl, {
          position: { lat: _azSv360Lat, lng: _azSv360Lng },
          pov: { heading: _azSv360Heading, pitch: 0 },
          addressControl: false,
          linksControl: true,
          panControl: true,
          zoomControl: true,
          enableCloseButton: false
        });
        _azSv360Panorama.addListener("pov_changed", function () {
          if (!_azSv360Panorama) return;
          const pov = _azSv360Panorama.getPov();
          if (pov && Number.isFinite(pov.heading)) {
            _azSv360Heading = Math.round(((pov.heading % 360) + 360) % 360);
            syncSv360VisualOnly();
          }
        });
        _azSv360Panorama.addListener("position_changed", function () {
          if (!_azSv360Panorama) return;
          const pos = _azSv360Panorama.getPosition();
          if (pos && typeof pos.lat === "function" && typeof pos.lng === "function") {
            const nLat = pos.lat(), nLng = pos.lng();
            if (Number.isFinite(nLat) && Number.isFinite(nLng)) {
              _azSv360Lat = nLat;
              _azSv360Lng = nLng;
              if (_azSv360Marker) _azSv360Marker.setLngLat([nLng, nLat]);
              const cTxt = document.getElementById("azSv360CoordsText");
              if (cTxt) cTxt.textContent = nLat.toFixed(5) + ", " + nLng.toFixed(5);
            }
          }
        });
      }).catch(function () {
        svResolved = true;
        clearTimeout(svTimeout);
        if (document.getElementById("azSv360Body") && panel.style.display === "flex") {
          renderSv360IframeFallback(bodyEl, _azSv360Lat, _azSv360Lng, _azSv360Heading);
        }
      });
    }

    if (map && typeof map.on === "function" && !_azSv360RotateBound) {
      _azSv360RotateBound = true;
      map.on("rotate", sync360ConeTransform);
    }
    const leftBtn = document.getElementById("azSv360RotLeftBtn");
    const rightBtn = document.getElementById("azSv360RotRightBtn");
    if (leftBtn) leftBtn.onclick = function () { _azSv360Heading = (_azSv360Heading + 315) % 360; syncSv360VisualOnly(); syncSv360PanoramaOrIframe(); };
    if (rightBtn) rightBtn.onclick = function () { _azSv360Heading = (_azSv360Heading + 45) % 360; syncSv360VisualOnly(); syncSv360PanoramaOrIframe(); };
    const closeBtn = document.getElementById("azSv360CloseBtn");
    if (closeBtn) {
      closeBtn.onclick = function () {
        _azSv360Panorama = null;
        if (map && typeof map.off === "function" && _azSv360RotateBound) {
          _azSv360RotateBound = false;
          map.off("rotate", sync360ConeTransform);
        }
        panel.classList.remove("is-open");
        if (document.body) document.body.classList.remove("az-sv360-open");
        panel.style.setProperty("display", "none", "important");
        panel.innerHTML = "";
        try { panel.remove(); } catch (_) {}
        clearActiveCoordPopup();
        if (_azSv360Marker) {
          try { _azSv360Marker.remove(); } catch (_) {}
          _azSv360Marker = null;
        }
      };
    }
  };

  map.on("click", (e) => {
    if (window._azSuppressNextMapClick) {
      window._azSuppressNextMapClick = false;
      return;
    }
    if (pinDropMode) {
      pinDropMode = false;
      if (addPinBtn) {
        addPinBtn.classList.remove("active");
        addPinBtn.classList.add("subtle");
      }
      window.azimuteOpenPinForm(e.lngLat.lat, e.lngLat.lng, "");
      return;
    }
    const tacRef = window.AzTac && window.AzTac.tac ? window.AzTac.tac : null;
    if (tacRef && tacRef.drawMode && tacRef.drawMode !== "none") return;
    const feats = map.queryRenderedFeatures ? map.queryRenderedFeatures(e.point, { layers: ["az-saved-pins-unclustered", "az-saved-pins-clusters"] }) : [];
    if (!window._azPendingDestino && !window._azDestinoPickMode) {
      const rw = document.getElementById("azRadialWheel");
      if (rw) rw.classList.remove("is-open");
      const hd = document.getElementById("azAtakRightDock");
      if (hd) hd.classList.remove("is-open");
      const k9p = document.getElementById("azK9Popover");
      if (k9p) k9p.classList.remove("is-open");
      return;
    }
    if (feats && feats.length && !window._azDestinoPickMode && !window._azPendingDestino) return;
    window._azPendingDestino = false;
    window._azDestinoPickMode = false;
    const lt = e.lngLat.lat, ln = e.lngLat.lng;
    clearActiveCoordPopup();
    window.azimuteRequestRoute(lt, ln, lt.toFixed(5) + ", " + ln.toFixed(5), { autoStart: false });
  });

  (function bindMapControlsDrawer() {
    const btn = document.getElementById("azMapControlsDrawerBtn");
    const col = document.getElementById("azGeoLeftOverlayCol");
    if (!btn || !col || btn._azDrawerBound) return;
    btn._azDrawerBound = true;
    const syncItems = function (isOpen) {
      col.classList.toggle("az-controls-collapsed", !isOpen);
      btn.textContent = isOpen ? "▲" : "▼";
      Array.prototype.forEach.call(col.children, function (ch) {
        if (ch === btn) return;
        ch.style.display = isOpen ? "flex" : "none";
      });
    };
    syncItems(false);
    btn.addEventListener("click", function (ev) {
      if (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof ev.stopImmediatePropagation === "function") ev.stopImmediatePropagation();
      }
      const willOpen = col.classList.contains("az-controls-collapsed");
      syncItems(willOpen);
    }, true);
  })();

  (function bindMapHoldAndContextMenu() {
    const canvasWrap = map.getCanvasContainer ? map.getCanvasContainer() : map.getCanvas();
    if (!canvasWrap || canvasWrap._azHoldBound) return;
    canvasWrap._azHoldBound = true;
    let holdTimer = null;
    let startX = 0;
    let startY = 0;
    let holdFired = false;

    const clearHold = function () {
      if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    };

    const openHoldRadialOnly = function (clientX, clientY, lat, lng, isDragHold) {
      const sv = document.getElementById("azStreetView360Modal");
      if (sv) { sv.classList.remove("is-open"); sv.style.display = "none"; }
      if (typeof window.azOpenRadialAtScreen === "function") {
        window.azOpenRadialAtScreen(clientX, clientY, lat, lng, { startDrag: Boolean(isDragHold) });
      }
    };

    canvasWrap.addEventListener("pointerdown", function (ev) {
      if (ev.pointerType === "mouse" && ev.button !== 0) return;
      clearHold();
      holdFired = false;
      startX = ev.clientX;
      startY = ev.clientY;
      holdTimer = setTimeout(function () {
        holdTimer = null;
        holdFired = true;
        window._azSuppressNextMapClick = true;
        const rect = map.getContainer().getBoundingClientRect();
        const pt = [startX - rect.left, startY - rect.top];
        const ll = map.unproject(pt);
        if (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lng)) {
          openHoldRadialOnly(startX, startY, ll.lat, ll.lng, true);
        }
      }, 1500);
    }, { passive: true });

    window.addEventListener("pointermove", function (ev) {
      if (holdTimer && !holdFired) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 10) {
          clearHold();
        }
      }
      if (holdFired && window.AzRadialGesture) {
        window.AzRadialGesture.updatePointer(ev.clientX, ev.clientY);
      }
    }, { passive: true });

    const finishHold = function () {
      clearHold();
      if (holdFired) {
        holdFired = false;
        if (window.AzRadialGesture) window.AzRadialGesture.endPointer();
        setTimeout(function () { window._azSuppressNextMapClick = false; }, 120);
      }
    };
    window.addEventListener("pointerup", finishHold, { passive: true });
    window.addEventListener("pointercancel", finishHold, { passive: true });

    map.on("contextmenu", function (e) {
      if (e && e.preventDefault) e.preventDefault();
      if (e && e.originalEvent && e.originalEvent.preventDefault) e.originalEvent.preventDefault();
      clearHold();
      const oe = (e && e.originalEvent) || {};
      const cx = Number(oe.clientX) || (window.innerWidth / 2);
      const cy = Number(oe.clientY) || (window.innerHeight / 2);
      if (e && e.lngLat) {
        openHoldRadialOnly(cx, cy, e.lngLat.lat, e.lngLat.lng, false);
      }
    });
  })();

  if (savePinBtn) {
    savePinBtn.addEventListener("click", () => {
      if (!pendingPinCoords) return;
      const title = (pinTitleInput?.value || "").trim() || "Alfinete";
      const note = (pinNoteInput?.value || "").trim();
      const color = pinColorSelect?.value || "#C5A869";

      savedPins.push({
        id: "pin_" + Date.now(),
        title,
        note,
        color,
        lat: pendingPinCoords.lat,
        lng: pendingPinCoords.lng
      });
      persistPins();
      renderSavedPins();
      pendingPinCoords = null;
      if (pinForm) pinForm.classList.remove("is-open");
      statusEl.textContent = "Alfinete salvo: " + title;
    });
  }

  if (cancelPinBtn) {
    cancelPinBtn.addEventListener("click", () => {
      pendingPinCoords = null;
      if (pinForm) pinForm.classList.remove("is-open");
    });
  }

  if (citiesLeft && citiesWrap) {
    citiesLeft.addEventListener("click", () => {
      citiesWrap.scrollBy({ left: -160, behavior: "smooth" });
    });
  }
  if (citiesRight && citiesWrap) {
    citiesRight.addEventListener("click", () => {
      citiesWrap.scrollBy({ left: 160, behavior: "smooth" });
    });
  }

  if (citiesWrap) {
    citiesWrap.querySelectorAll("button[data-lat]").forEach((btn) => {
      btn.addEventListener("click", () => {
        firstGpsFix = false;
        isNavigationStarted = false;
        setFollowState(false);
        setHeadingUpState(false);
        hideSearchResults();
        clearCityHighlight();
        btn.classList.add("active");
        btn.classList.remove("subtle");

        const lat = parseFloat(btn.getAttribute("data-lat"));
        const lng = parseFloat(btn.getAttribute("data-lng"));
        const zoom = parseInt(btn.getAttribute("data-zoom"), 10) || 13;

        map.resize();
        map.flyTo({ center: [lng, lat], zoom, pitch: 0 });
        statusEl.textContent = "Visualizando " + btn.textContent.trim();
      });
    });
  }

  const recenterNavBtn = document.getElementById("azGeoRecenterNavBtn");
  if (recenterNavBtn) {
    recenterNavBtn.addEventListener("click", (ev) => {
      ev.stopPropagation();
      recenterNavBtn.style.display = "none";
      triggerCenterOnMyPosition();
    });
  }

  map.on("dragstart", (ev) => {
    if (!ev || !ev.originalEvent) return;
    window.azimuteSetCameraFocus("none");
    if (isNavigationStarted && recenterNavBtn) {
      recenterNavBtn.style.display = "inline-flex";
    }
  });

  window.azimuteGetActiveRouteDest = () => activeRouteDest || currentDestination;

  window.azimuteClearDestinationAndRoute = function (fromTacClear) {
    routeFollowResolver = null;
    pendingModeRoute = null;
    hideRouteModeChooser();
    if (typeof window.azClearGeoSearchGeometry === "function") {
      window.azClearGeoSearchGeometry();
    }
    if (destMarker) {
      destMarker.remove();
      destMarker = null;
    }
    const tacClr = window.AzTac && window.AzTac.tac ? window.AzTac.tac : null;
    if (tacClr && tacClr.pontosFuturos && tacClr.pontosFuturos["local_destino"]) {
      delete tacClr.pontosFuturos["local_destino"];
      if (window.AzPinsManager && typeof window.AzPinsManager.renderOnMap === "function") {
        try { window.AzPinsManager.renderOnMap(); } catch (_) {}
      }
    }
    hideSearchResults();
    if (searchInput) searchInput.value = "";
    currentDestination = null;
    activeRouteDest = null;
    activeRouteSteps = [];
    activeRouteCoords = [];
    isNavigationStarted = false;
    updateRouteSources();
    const emptyGeo = { type: "FeatureCollection", features: [] };
    const clearMaps = [map, radarMap].concat((window.AzTac && window.AzTac.tac && Array.isArray(window.AzTac.tac.maps)) ? window.AzTac.tac.maps : []);
    const routeSrcIds = ["az-route-src", "az-radar-route-src", "az-tac-route-src", "az-tac-shared-routes-src", "az-shared-route-src"];
    clearMaps.forEach(function (m) {
      if (!m || typeof m.getSource !== "function") return;
      routeSrcIds.forEach(function (sid) {
        try { const s = m.getSource(sid); if (s && typeof s.setData === "function") s.setData(emptyGeo); } catch (_) {}
      });
    });
    if (map) {
      map.easeTo({
        pitch: 0,
        bearing: 0,
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 250
      });
    }
    if (recenterNavBtn) recenterNavBtn.style.display = "none";
    const brCard = document.getElementById("azRouteBriefingCard");
    if (brCard) brCard.style.display = "none";
    if (routeBox) {
      routeBox.classList.remove("is-open");
      routeBox.style.display = "none";
      routeBox.innerHTML = "";
    }
    if (startNavBtn) {
      startNavBtn.disabled = true;
      startNavBtn.style.display = "none";
    }
    if (tbtBar) tbtBar.classList.remove("is-active");
    window.azimuteUpdateRadarHudVisibility();
    if (targetEl) targetEl.innerHTML = "Destino: <strong>Nenhum</strong>";
    if (statusEl) statusEl.textContent = lastPos ? "GPS ativo" : "Aguardando GPS...";
    drawOrbeVectorAndRing();
    if (!fromTacClear && typeof window._azClearTacRouteOnly === "function") {
      window._azClearTacRouteOnly();
    }
    try { window.dispatchEvent(new CustomEvent("az:route-cleared")); } catch (_) {}
  };

  if (clearBtn) clearBtn.addEventListener("click", () => {
    window.azimuteClearDestinationAndRoute();
  });


  /* =====================================================================
     BLOCO 1: IMPORTADOR/EXPORTADOR KML & GEOJSON + CAO DE BUSCA INDEPENDENTE
     ===================================================================== */
  (function initCustomGisAndGroundSearch() {
    let customGisFc = { type: "FeatureCollection", features: [] };

    function ensureCustomGisLayers(m) {
      if (!m || !m.isStyleLoaded || !m.isStyleLoaded()) return false;
      try {
        if (!m.getSource("az-custom-gis-src")) {
          m.addSource("az-custom-gis-src", { type: "geojson", data: customGisFc });
        }
        if (!m.getLayer("az-custom-gis-fill")) {
          m.addLayer({
            id: "az-custom-gis-fill", type: "fill", source: "az-custom-gis-src",
            filter: ["any", ["==", ["geometry-type"], "Polygon"], ["==", ["geometry-type"], "MultiPolygon"]],
            paint: { "fill-color": "#C5A869", "fill-opacity": 0.1 }
          });
        }
        if (!m.getLayer("az-custom-gis-line")) {
          m.addLayer({
            id: "az-custom-gis-line", type: "line", source: "az-custom-gis-src",
            paint: { "line-color": "#C5A869", "line-width": 3 }
          });
        }
        if (!m.getLayer("az-custom-gis-pts")) {
          m.addLayer({
            id: "az-custom-gis-pts", type: "circle", source: "az-custom-gis-src",
            filter: ["==", ["geometry-type"], "Point"],
            paint: { "circle-radius": 6, "circle-color": "#C5A869", "circle-stroke-color": "#010101", "circle-stroke-width": 2 }
          });
        }
        return true;
      } catch (_) { return false; }
    }

    function parseKmlToGeoJson(xmlText) {
      const doc = new DOMParser().parseFromString(xmlText, "text/xml");
      const placemarks = Array.from(doc.getElementsByTagName("Placemark"));
      const feats = [];
      const parseCoords = function (str) {
        return String(str || "").trim().split(/\s+/).map(function (tok) {
          const p = tok.split(",");
          const lng = parseFloat(p[0]), lat = parseFloat(p[1]);
          return (Number.isFinite(lng) && Number.isFinite(lat)) ? [lng, lat] : null;
        }).filter(Boolean);
      };
      placemarks.forEach(function (pm) {
        const nameEl = pm.getElementsByTagName("name")[0];
        const name = nameEl ? nameEl.textContent.trim() : "KML";
        const pt = pm.getElementsByTagName("Point")[0];
        const ln = pm.getElementsByTagName("LineString")[0];
        const pg = pm.getElementsByTagName("Polygon")[0];
        if (pt) {
          const cs = parseCoords((pt.getElementsByTagName("coordinates")[0] || {}).textContent);
          if (cs[0]) feats.push({ type: "Feature", geometry: { type: "Point", coordinates: cs[0] }, properties: { name: name } });
        } else if (ln) {
          const cs = parseCoords((ln.getElementsByTagName("coordinates")[0] || {}).textContent);
          if (cs.length >= 2) feats.push({ type: "Feature", geometry: { type: "LineString", coordinates: cs }, properties: { name: name } });
        } else if (pg) {
          const cs = parseCoords((pg.getElementsByTagName("coordinates")[0] || {}).textContent);
          if (cs.length >= 3) feats.push({ type: "Feature", geometry: { type: "Polygon", coordinates: [cs] }, properties: { name: name } });
        }
      });
      return { type: "FeatureCollection", features: feats };
    }

    function renderCustomGisOnMap() {
      const m = getActiveMap();
      if (!m) return;
      if (!ensureCustomGisLayers(m)) { m.once("idle", renderCustomGisOnMap); return; }
      m.getSource("az-custom-gis-src").setData(customGisFc);
      if (customGisFc.features.length && typeof maplibregl !== "undefined") {
        const b = new maplibregl.LngLatBounds();
        const walk = function (c) {
          if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") b.extend(c);
          else if (Array.isArray(c)) c.forEach(walk);
        };
        customGisFc.features.forEach(function (f) { if (f.geometry) walk(f.geometry.coordinates); });
        if (!b.isEmpty()) m.fitBounds(b, { padding: 48, maxZoom: 16.5, duration: 400 });
      }
    }

    function buildMapExportCollection() {
      const feats = customGisFc.features.slice();
      (getTacState().pins || []).forEach(function (p) {
        if (Number.isFinite(p.lng) && Number.isFinite(p.lat)) {
          feats.push({ type: "Feature", geometry: { type: "Point", coordinates: [p.lng, p.lat] }, properties: { name: p.label || "Alfinete", type: p.type || "pin" } });
        }
      });
      if (Array.isArray(activeRouteCoords) && activeRouteCoords.length >= 2) {
        feats.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: activeRouteCoords.map(function (c) { return [c[1], c[0]]; }) },
          properties: { name: (activeRouteDest && activeRouteDest.name) || "Rota Ativa" }
        });
      }
      return { type: "FeatureCollection", features: feats };
    }

    function downloadGisBlob(filename, text, mime) {
      const blob = new Blob([text], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click();
      setTimeout(function () { try { document.body.removeChild(a); URL.revokeObjectURL(url); } catch (_) {} }, 600);
    }

    const impBtn = document.getElementById("azGisImportBtn");
    const impInp = document.getElementById("azGisImportInput");
    if (impBtn && impInp) {
      impBtn.addEventListener("click", function () { impInp.click(); });
      impInp.addEventListener("change", function () {
        const file = impInp.files && impInp.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = function () {
          try {
            const raw = String(reader.result || "");
            if (file.name.toLowerCase().endsWith(".kml") || raw.trim().startsWith("<")) {
              customGisFc = parseKmlToGeoJson(raw);
            } else {
              const parsed = JSON.parse(raw);
              customGisFc = parsed.type === "FeatureCollection" ? parsed : { type: "FeatureCollection", features: [parsed] };
            }
            renderCustomGisOnMap();
            showToast(`GIS carregado: ${customGisFc.features.length} elemento(s).`);
          } catch (_) {
            showToast("Arquivo KML/GeoJSON invalido.");
          }
          impInp.value = "";
        };
        reader.readAsText(file);
      });
    }
    const clrGisBtn = document.getElementById("azGisClearBtn");
    if (clrGisBtn) {
      clrGisBtn.addEventListener("click", function () {
        customGisFc = { type: "FeatureCollection", features: [] };
        renderCustomGisOnMap();
        showToast("Camada GIS limpa.");
      });
    }
    const expGjBtn = document.getElementById("azGisExportGeoJsonBtn");
    if (expGjBtn) {
      expGjBtn.addEventListener("click", function () {
        const fc = buildMapExportCollection();
        downloadGisBlob("AZIMUTE_GIS.geojson", JSON.stringify(fc, null, 2), "application/geo+json;charset=utf-8");
        showToast("GeoJSON exportado.");
      });
    }
    const expKmlBtn = document.getElementById("azGisExportKmlBtn");
    if (expKmlBtn) {
      expKmlBtn.addEventListener("click", function () {
        const fc = buildMapExportCollection();
        const esc = function (s) { return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); };
        const pms = fc.features.map(function (f) {
          const nm = esc((f.properties && f.properties.name) || "Item");
          if (!f.geometry) return "";
          if (f.geometry.type === "Point") return `<Placemark><name>${nm}</name><Point><coordinates>${f.geometry.coordinates[0]},${f.geometry.coordinates[1]},0</coordinates></Point></Placemark>`;
          if (f.geometry.type === "LineString") return `<Placemark><name>${nm}</name><LineString><coordinates>${f.geometry.coordinates.map(function(c){return c[0]+","+c[1]+",0";}).join(" ")}</coordinates></LineString></Placemark>`;
          return "";
        }).join("\n");
        downloadGisBlob("AZIMUTE_GIS.kml", `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>AZIMUTE</name>\n${pms}\n</Document></kml>`, "application/vnd.google-earth.kml+xml;charset=utf-8");
        showToast("KML exportado.");
      });
    }

    // Independent Ground Search (Cao de Busca)
    let gsCenter = null;
    let gsRadiusM = 400;
    let gsPickArmed = false;

    function buildCircleCoords(cLng, cLat, radM) {
      const pts = [];
      const earth = 6371000;
      const latR = (cLat * Math.PI) / 180;
      for (let i = 0; i <= 48; i++) {
        const ang = (i / 48) * Math.PI * 2;
        const dLat = (radM * Math.cos(ang)) / earth;
        const dLng = (radM * Math.sin(ang)) / (earth * Math.cos(latR));
        pts.push([cLng + (dLng * 180) / Math.PI, cLat + (dLat * 180) / Math.PI]);
      }
      return pts;
    }

    function renderGroundSearchCircle() {
      const m = getActiveMap();
      if (!m || !m.isStyleLoaded || !m.isStyleLoaded()) return;
      if (!m.getSource("az-ground-search-src")) {
        m.addSource("az-ground-search-src", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        m.addLayer({ id: "az-ground-search-fill", type: "fill", source: "az-ground-search-src", paint: { "fill-color": "#C5A869", "fill-opacity": 0.08 } });
        m.addLayer({ id: "az-ground-search-line", type: "line", source: "az-ground-search-src", paint: { "line-color": "#C5A869", "line-width": 2.8, "line-dasharray": [3, 2] } });
      }
      const fc = gsCenter
        ? { type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "Polygon", coordinates: [buildCircleCoords(gsCenter.lng, gsCenter.lat, gsRadiusM)] }, properties: {} }] }
        : { type: "FeatureCollection", features: [] };
      m.getSource("az-ground-search-src").setData(fc);
      const lbl = document.getElementById("azGsRadiusLbl");
      if (lbl) {
        const area = (Math.PI * Math.pow(gsRadiusM / 1000, 2)).toFixed(2);
        lbl.textContent = `${gsRadiusM}m (${area} km²)`;
      }
    }

    async function scanGroundSector() {
      if (!gsCenter) return;
      renderGroundSearchCircle();
      const sumEl = document.getElementById("azGsResultsSummary");
      if (sumEl) sumEl.textContent = "Varrendo vias e acessos no setor terrestre...";
      const streets = new Set();
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 6500) : null;
      try {
        const q = `[out:json][timeout:6];way(around:${gsRadiusM},${gsCenter.lat},${gsCenter.lng})["highway"]["name"];out tags;`;
        const res = await fetch("https://overpass-api.de/api/interpreter", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: "data=" + encodeURIComponent(q),
          signal: ctrl ? ctrl.signal : undefined
        });
        if (res.ok) {
          const data = await res.json();
          (data.elements || []).forEach(function (el) {
            if (el.tags && el.tags.name) streets.add(el.tags.name);
          });
        }
      } catch (_) {} finally {
        if (timer) clearTimeout(timer);
      }
      const list = Array.from(streets).slice(0, 12);
      if (sumEl) {
        sumEl.innerHTML = list.length
          ? `<strong>${streets.size} via(s)</strong> no setor: ${list.join(", ")}`
          : "Leitura local concluida (sem rede para Overpass ou nenhuma via nomeada).";
      }
    }

    const gsBtn = document.getElementById("azGroundSearchBtn");
    const gsPanel = document.getElementById("azGroundSearchPanel");
    if (gsBtn && gsPanel) {
      gsBtn.addEventListener("click", function () {
        const open = gsPanel.style.display === "none" || !gsPanel.style.display;
        gsPanel.style.display = open ? "block" : "none";
        gsBtn.classList.toggle("active", open);
        if (open && !gsCenter) {
          const m = getActiveMap();
          if (m && typeof m.getCenter === "function") {
            const c = m.getCenter();
            gsCenter = { lat: c.lat, lng: c.lng };
            scanGroundSector();
          }
        }
      });
    }
    const gsPick = document.getElementById("azGsPickMapBtn");
    if (gsPick) {
      gsPick.addEventListener("click", function () {
        gsPickArmed = true;
        showToast("Toque no mapa para posicionar o setor do Cao de Busca.");
        const m = getActiveMap();
        if (m && !m._azGsClickBound) {
          m._azGsClickBound = true;
          m.on("click", function (ev) {
            if (!gsPickArmed) return;
            gsPickArmed = false;
            gsCenter = { lat: ev.lngLat.lat, lng: ev.lngLat.lng };
            scanGroundSector();
          });
        }
      });
    }
    const gsMinus = document.getElementById("azGsMinusBtn");
    const gsPlus = document.getElementById("azGsPlusBtn");
    const gsClear = document.getElementById("azGsClearBtn");
    const gsDrop = document.getElementById("azGsDropPinBtn");
    if (gsMinus) gsMinus.addEventListener("click", function () { gsRadiusM = Math.max(150, gsRadiusM - 100); scanGroundSector(); });
    if (gsPlus) gsPlus.addEventListener("click", function () { gsRadiusM = Math.min(3000, gsRadiusM + 100); scanGroundSector(); });
    if (gsClear) gsClear.addEventListener("click", function () {
      gsCenter = null; gsPickArmed = false;
      renderGroundSearchCircle();
      const sumEl = document.getElementById("azGsResultsSummary");
      if (sumEl) sumEl.textContent = "Setor limpo.";
    });
    if (gsDrop) gsDrop.addEventListener("click", function () {
      if (!gsCenter) return;
      if (typeof window.addTacticalPin === "function") {
        window.addTacticalPin(gsCenter.lat, gsCenter.lng, "Setor Busca", "pin");
      } else if (typeof showDestinationOnMap === "function") {
        showDestinationOnMap("Setor Cao de Busca", `${gsRadiusM}m`, gsCenter.lat, gsCenter.lng);
      }
      showToast("Alfinete marcado no centro do setor.");
    });
  })();
  function normalizeSearchText(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  let _geoSearchGeomAbort = null;
  function ensureGeoSearchHighlightLayers(targetMap) {
    if (!targetMap || !targetMap.isStyleLoaded()) return false;
    try {
      if (!targetMap.getSource("az-search-geom-src")) {
        targetMap.addSource("az-search-geom-src", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] }
        });
      }
      if (!targetMap.getLayer("az-search-poly-fill")) {
        targetMap.addLayer({
          id: "az-search-poly-fill",
          type: "fill",
          source: "az-search-geom-src",
          filter: ["any", ["==", ["geometry-type"], "Polygon"], ["==", ["geometry-type"], "MultiPolygon"]],
          paint: { "fill-color": "#C5A869", "fill-opacity": 0.08 }
        });
      }
      if (!targetMap.getLayer("az-search-poly-outline")) {
        targetMap.addLayer({
          id: "az-search-poly-outline",
          type: "line",
          source: "az-search-geom-src",
          filter: ["any", ["==", ["geometry-type"], "Polygon"], ["==", ["geometry-type"], "MultiPolygon"]],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#C5A869", "line-width": 3.2, "line-dasharray": [3, 2.2], "line-opacity": 0.98 }
        });
      }
      if (!targetMap.getLayer("az-search-line-casing")) {
        targetMap.addLayer({
          id: "az-search-line-casing",
          type: "line",
          source: "az-search-geom-src",
          filter: ["any", ["==", ["geometry-type"], "LineString"], ["==", ["geometry-type"], "MultiLineString"]],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#010101", "line-width": 11, "line-opacity": 0.95 }
        });
      }
      if (!targetMap.getLayer("az-search-line-core")) {
        targetMap.addLayer({
          id: "az-search-line-core",
          type: "line",
          source: "az-search-geom-src",
          filter: ["any", ["==", ["geometry-type"], "LineString"], ["==", ["geometry-type"], "MultiLineString"]],
          layout: { "line-join": "round", "line-cap": "round" },
          paint: { "line-color": "#C5A869", "line-width": 7.5, "line-opacity": 1 }
        });
      }
      ["az-search-poly-fill", "az-search-poly-outline", "az-search-line-casing", "az-search-line-core"].forEach((lid) => {
        try { if (targetMap.getLayer(lid)) targetMap.moveLayer(lid); } catch (_) {}
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  window.azClearGeoSearchGeometry = function () {
    if (_geoSearchGeomAbort) { try { _geoSearchGeomAbort.abort(); } catch (_) {} _geoSearchGeomAbort = null; }
    if (map && map.getSource) {
      ["az-search-geom-src", "az-geo-search-line-src", "az-geo-search-poly-src"].forEach(function (sid) {
        try {
          if (map.getSource(sid)) map.getSource(sid).setData({ type: "FeatureCollection", features: [] });
        } catch (_) {}
      });
    }
  };

  window.azShowGeoSearchGeometry = async function (opt) {
    if (!opt) return;
    window.azClearGeoSearchGeometry();
    const g = opt.geojson || null;
    if (!g || !/Polygon/i.test(g.type || "") || !map) return;
    const drawGeom = function () {
      if (!ensureGeoSearchHighlightLayers(map)) {
        map.once("idle", drawGeom);
        return;
      }
      map.getSource("az-search-geom-src").setData({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: g, properties: { title: opt.title || "" } }]
      });
    };
    drawGeom();
  };

  function formatPhotonItem(feat, fallbackQuery) {
    if (window.AzContracts && typeof window.AzContracts.formatPhotonSearchFeature === "function") {
      return window.AzContracts.formatPhotonSearchFeature(feat, fallbackQuery);
    }
    const props = (feat && feat.properties) || {};
    const coords = (feat && feat.geometry && Array.isArray(feat.geometry.coordinates)) ? feat.geometry.coordinates : [];
    const lng = parseFloat(coords[0]);
    const lat = parseFloat(coords[1]);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;
    const road = props.street || props.name || fallbackQuery;
    const number = props.housenumber ? `, ${props.housenumber}` : "";
    const title = `${road}${number}`;
    const bairro = props.district || props.suburb || props.locality || "";
    const cidade = props.city || props.county || "";
    const uf = props.state && String(props.state).toLowerCase().includes("minas gerais") ? "MG" : (props.state || "");
    const parts = [bairro, cidade, uf].filter(Boolean);
    return {
      title,
      subtitle: parts.join(" — "),
      roadName: road,
      poiName: props.name && props.street && props.name !== props.street ? props.name : "",
      lat,
      lng
    };
  }

  function isLikelyRmbhOrMg(props) {
    if (!props) return true;
    const cc = String(props.countrycode || "").toUpperCase();
    if (cc && cc !== "BR") return false;
    const st = normalizeSearchText(props.state || "");
    if (st && !st.includes("minas gerais") && st !== "mg") return false;
    return true;
  }

  function dedupeGeoSearchOptions(list) {
    const seen = new Set();
    const out = [];
    list.forEach((opt) => {
      if (!opt || typeof opt.lat !== "number" || typeof opt.lng !== "number" || Number.isNaN(opt.lat) || Number.isNaN(opt.lng)) return;
      const key = `${normalizeSearchText(opt.title)}|${opt.lat.toFixed(3)}|${opt.lng.toFixed(3)}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push(opt);
    });
    return out;
  }

  function formatNominatimItem(item, fallbackQuery) {
    const addr = item.address || {};
    const rawRoad = addr.road || addr.pedestrian || addr.footway || addr.path || "";
    const rawName = String(item.name || "").trim();
    const category = String(item.category || item.class || "").toLowerCase();
    const osmType = String(item.type || "").toLowerCase();
    const number = addr.house_number ? `, ${addr.house_number}` : "";

    const isPoi = Boolean(
      rawRoad && rawName &&
      normalizeSearchText(rawRoad) !== normalizeSearchText(rawName) &&
      (/^(?:shop|amenity|healthcare|tourism|leisure|office|craft|building)$/.test(category) ||
        !/^(?:rua|r\.?|avenida|av\.?|beco|viela|travessa|tv\.?|alameda|al\.?|praca|pc\.?)\s+/i.test(normalizeSearchText(rawName)))
    );

    const bairro = addr.suburb || addr.neighbourhood || addr.quarter || addr.residential || "";
    const cidade = addr.city || addr.town || addr.municipality || "";
    const subParts = isPoi ? [rawRoad, bairro, cidade].filter(Boolean) : [bairro, cidade].filter(Boolean);
    const title = isPoi ? `${rawName}${number}` : `${(rawRoad || rawName || fallbackQuery)}${number}`;
    const subtitle = subParts.length ? subParts.join(" — ") : (item.display_name || "");

    const formatted = {
      title,
      subtitle,
      roadName: rawRoad || rawName || fallbackQuery,
      poiName: isPoi ? rawName : "",
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      geojson: item.geojson || null,
      osmCategory: category,
      osmType: osmType
    };
    if (window.AzContracts && typeof window.AzContracts.applyScopedStreetDictionary === "function") {
      return window.AzContracts.applyScopedStreetDictionary(formatted);
    }
    return formatted;
  }

  function formatDistEtaLabel(km, min, isEstimate) {
    const kmStr = km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1).replace(".", ",")} km`;
    const minStr = `${Math.max(1, Math.round(min))} min`;
    return `${isEstimate ? "~" : ""}${kmStr} • ${minStr}`;
  }

  function renderSearchOptions(options) {
    if (!searchResultsEl) return;
    searchResultsEl.innerHTML = "";

    options.forEach((opt, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "az-geo-result-item";
      btn.dataset.optIdx = String(idx);

      let distBadgeHtml = "";
      if (typeof opt.roadKm === "number" && typeof opt.roadMin === "number") {
        distBadgeHtml = `<span class="az-geo-result-dist">${formatDistEtaLabel(opt.roadKm, opt.roadMin, false)}</span>`;
      } else if (typeof opt.estKm === "number") {
        distBadgeHtml = `<span class="az-geo-result-dist">${formatDistEtaLabel(opt.estKm, opt.estMin, true)}</span>`;
      }

      const isAreaHit = Boolean(
        opt.osmCategory === "boundary" ||
        opt.osmCategory === "place" ||
        /suburb|neighbourhood|quarter|city|town|administrative/i.test(opt.osmType || "") ||
        (opt.geojson && /Polygon/i.test(opt.geojson.type || ""))
      );

      btn.innerHTML = `
        <div class="az-geo-result-info">
          <span class="az-geo-result-title">${opt.title}</span>
          ${opt.subtitle ? `<span class="az-geo-result-sub">${opt.subtitle}</span>` : ""}
        </div>
        ${isAreaHit ? `<span class="az-geo-result-recon-tag" style="font-size:9px;font-weight:900;color:#0D0D0D;background:#C5A869;padding:2px 6px;border-radius:6px;margin-right:4px;white-space:nowrap;">VOAR RECON</span>` : ""}
        ${distBadgeHtml}
      `;
      const reconTag = btn.querySelector(".az-geo-result-recon-tag");
      if (reconTag) {
        reconTag.addEventListener("click", (ev) => {
          ev.stopPropagation();
          showDestinationOnMap(opt.title, opt.subtitle, opt.lat, opt.lng);
          if (typeof window.azShowGeoSearchGeometry === "function") window.azShowGeoSearchGeometry(opt);
          const rb = document.getElementById("azGeoSearchReconBtn");
          if (rb) rb.click();
        });
      }
      btn.addEventListener("click", () => {
        showDestinationOnMap(opt.title, opt.subtitle, opt.lat, opt.lng);
        if (isAreaHit && typeof window.azShowGeoSearchGeometry === "function") {
          window.azShowGeoSearchGeometry(opt);
        }
      });
      searchResultsEl.appendChild(btn);
    });

    searchResultsEl.classList.add("is-open");
    statusEl.textContent = `Ordenado por relevância e proximidade (${options.length} encontrados)`;
  }

  async function enrichSearchOptionsWithRoadMatrix(options) {
    if (!lastPos || !options.length) return;
    const coords = [`${lastPos[1]},${lastPos[0]}`, ...options.map((o) => `${o.lng},${o.lat}`)].join(";");
    const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=distance,duration`;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return;
      const data = await res.json();
      const dists = data && data.distances && data.distances[0];
      const durs = data && data.durations && data.durations[0];
      if (!Array.isArray(dists) || !Array.isArray(durs)) return;

      options.forEach((opt, i) => {
        const dMeters = dists[i + 1];
        const dSecs = durs[i + 1];
        if (typeof dMeters === "number" && typeof dSecs === "number") {
          opt.roadKm = dMeters / 1000;
          opt.roadMin = dSecs / 60;
          opt.sortKey = opt.roadKm;
        }
      });

      options.sort((a, b) => {
        const relDiff = (b.relevanceScore || 0) - (a.relevanceScore || 0);
        if (relDiff !== 0) return relDiff;
        return (a.sortKey ?? 9999) - (b.sortKey ?? 9999);
      });
      if (searchResultsEl && searchResultsEl.classList.contains("is-open")) {
        renderSearchOptions(options);
      }
    } catch (e) {}
  }

  async function runSearch() {
    const q = (searchInput.value || "").trim();
    if (!q) return;

    statusEl.textContent = "Buscando opcoes relevantes...";
    hideSearchResults();
    const qNorm = normalizeSearchText(q);
    const rawOptions = [];

    ["unidades", "hospitais", "bscs", "deplans"].forEach((cat) => {
      const tag = LAYER_META[cat].label;
      datasetPoints[cat].forEach((p) => {
        if (
          normalizeSearchText(p.name).includes(qNorm) ||
          normalizeSearchText(p.subtitle).includes(qNorm)
        ) {
          rawOptions.push({
            title: p.name,
            roadName: p.name,
            subtitle: `[${tag}] ${p.subtitle || ""}`.trim(),
            isLocalDataset: true,
            lat: p.lat,
            lng: p.lng
          });
        }
      });
    });

    localPoints.forEach((p) => {
      if (
        normalizeSearchText(p.name).includes(qNorm) ||
        normalizeSearchText(p.subtitle).includes(qNorm)
      ) {
        rawOptions.push({
          title: p.name || q,
          roadName: p.name || q,
          subtitle: p.subtitle || "Ponto AZIMUTE",
          isLocalDataset: true,
          lat: p.lat,
          lng: p.lng
        });
      }
    });

    const refLat = lastPos ? lastPos[0] : -19.9191;
    const refLng = lastPos ? lastPos[1] : -43.9386;

    const fetchWithTimeout = async (url, opts) => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5500);
      try {
        const res = await fetch(url, Object.assign({}, opts || {}, { signal: ctrl.signal }));
        if (!res.ok) throw new Error("HTTP " + res.status);
        return await res.json();
      } finally {
        clearTimeout(timer);
      }
    };

    const querySpec = (window.AzContracts && typeof window.AzContracts.buildScopedAddressQueries === "function")
      ? window.AzContracts.buildScopedAddressQueries(q)
      : { primary: q, scopedAliasQueries: [] };

    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${refLat.toFixed(4)}&lon=${refLng.toFixed(4)}&limit=10`;
    const fullQuery = qNorm.includes("minas gerais") || qNorm.includes(" mg") ? q : `${q}, Minas Gerais, Brasil`;
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&polygon_geojson=1&limit=10&countrycodes=br&viewbox=-44.55,-19.45,-43.45,-20.30&q=${encodeURIComponent(fullQuery)}`;

    const aliasRequests = querySpec.scopedAliasQueries.map((aq) => ({
      kind: "nom",
      promise: fetchWithTimeout(`https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=br&viewbox=-44.55,-19.45,-43.45,-20.30&q=${encodeURIComponent(aq)}`, { headers: { "Accept-Language": "pt-BR" } })
    }));

    const settled = await Promise.allSettled([
      fetchWithTimeout(photonUrl),
      fetchWithTimeout(nomUrl, { headers: { "Accept-Language": "pt-BR" } }),
      ...aliasRequests.map((r) => r.promise)
    ]);

    let networkOk = false;
    if (settled[0].status === "fulfilled" && settled[0].value && Array.isArray(settled[0].value.features)) {
      networkOk = true;
      settled[0].value.features.forEach((feat) => {
        if (!isLikelyRmbhOrMg(feat.properties)) return;
        const fmt = formatPhotonItem(feat, q);
        if (fmt) rawOptions.push(fmt);
      });
    }
    if (settled[1].status === "fulfilled" && Array.isArray(settled[1].value)) {
      networkOk = true;
      settled[1].value.forEach((item) => {
        rawOptions.push(formatNominatimItem(item, q));
      });
    }
    for (let ai = 2; ai < settled.length; ai++) {
      const aRes = settled[ai];
      if (aRes && aRes.status === "fulfilled" && Array.isArray(aRes.value)) {
        networkOk = true;
        aRes.value.forEach((item) => {
          rawOptions.push(formatNominatimItem(item, q));
        });
      }
    }

    if (!rawOptions.length && !qNorm.includes("belo horizonte") && !qNorm.includes("mg")) {
      try {
        const fbData = await fetchWithTimeout(`https://photon.komoot.io/api/?q=${encodeURIComponent(q + " Belo Horizonte MG")}&lat=${refLat.toFixed(4)}&lon=${refLng.toFixed(4)}&limit=8`);
        networkOk = true;
        if (fbData && Array.isArray(fbData.features)) {
          fbData.features.forEach((feat) => {
            if (!isLikelyRmbhOrMg(feat.properties)) return;
            const fmt = formatPhotonItem(feat, q);
            if (fmt) rawOptions.push(fmt);
          });
        }
      } catch (_) {}
    }

    if (!rawOptions.length && !networkOk) {
      statusEl.textContent = "Erro na busca (verifique conexao)";
      return;
    }

    const options = (window.AzContracts && typeof window.AzContracts.rankAndFilterAddressResults === "function")
      ? window.AzContracts.rankAndFilterAddressResults(rawOptions, q, { refLat, refLng })
      : dedupeGeoSearchOptions(rawOptions);

    if (!options.length) {
      statusEl.textContent = "Endereco nao encontrado";
      return;
    }

    options.forEach((opt) => {
      const lineKm = typeof opt.lineKm === "number" ? opt.lineKm : calcDistanceKm(refLat, refLng, opt.lat, opt.lng);
      opt.sortKey = lineKm;
      if (lastPos) {
        opt.estKm = lineKm * 1.25;
        opt.estMin = (opt.estKm / 30) * 60;
      }
    });

    if (options.length === 1) {
      showDestinationOnMap(options[0].title, options[0].subtitle, options[0].lat, options[0].lng);
      const isAreaSingle = Boolean(options[0].geojson && /Polygon/i.test(options[0].geojson.type || ""));
      if (isAreaSingle && typeof window.azShowGeoSearchGeometry === "function") {
        window.azShowGeoSearchGeometry(options[0]);
      }
    } else {
      renderSearchOptions(options);
      enrichSearchOptionsWithRoadMatrix(options);
    }
  }

  searchBtn.addEventListener("click", runSearch);
  searchInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      runSearch();
    }
  });

  function computeMapTiltCompensatedHeading(e) {
    if (!e || typeof e.alpha !== "number" || Number.isNaN(e.alpha)) return null;
    if (window.AzRuntime && window.AzRuntime.compass && typeof window.AzRuntime.compass.computeHeading === "function") {
      return window.AzRuntime.compass.computeHeading(e, getNativeScreenAngle());
    }
    return normalizeAngle(360 - e.alpha + getNativeScreenAngle());
  }

  let compassListening = false;
  let lastOrientationTickMs = 0;

  function applyIncomingCompassReading(screenHeading) {
    hasAbsoluteCompass = true;
    lastOrientationTickMs = performance.now();
    hasCompassReading = true;
    const prevRaw = rawCompassHeading;
    rawCompassHeading = pushSmoothedCompass(screenHeading);
    if (Number.isFinite(rawCompassHeading)) _azHasCompassFix = true;
    if (pendingCenterRotateUntil > Date.now()) {
      pendingCenterRotateUntil = 0;
      headingUpMode = true;
      stableHeading = getTargetHeading();
      applyMapHeadingUp(stableHeading, false);
      updateDirectionalIcons(true);
    } else if (Math.abs(shortestAngleDiff(prevRaw, rawCompassHeading)) >= (isMovingCourseActive() ? 3 : 5)) {
      refreshStabilizedHeading(false);
    }
  }

  function handleOrientationEvent(e, isAbsolute) {
    const nowMs = performance.now();
    if (nowMs - lastOrientationTickMs < 55) return;

    let incomingHeading = null;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      if (typeof e.webkitCompassAccuracy === "number" && e.webkitCompassAccuracy > 45) return;
      incomingHeading = normalizeAngle(e.webkitCompassHeading + getNativeScreenAngle());
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      const isAbsEvent = Boolean(isAbsolute || e.absolute === true);
      if (!isAbsEvent) {
        return;
      }
      incomingHeading = computeMapTiltCompensatedHeading(e);
    } else {
      return;
    }

    if (incomingHeading === null || Number.isNaN(incomingHeading)) return;
    applyIncomingCompassReading(incomingHeading);
  }

  let compassUnsub = null;
  function startCompassListeners() {
    if (compassListening) return;
    compassListening = true;
    if (window.AzRuntime && window.AzRuntime.compass) {
      compassUnsub = window.AzRuntime.compass.subscribe((data) => {
        if (!data || data.isAbsolute !== true) return;
        setCompassSourceComp(data.source);
        const headingVal = typeof data.headingDeg === "number"
          ? data.headingDeg
          : (typeof data.compensatedDeg === "number"
            ? data.compensatedDeg
            : (typeof data.rawDeg === "number" ? normalizeAngle(data.rawDeg + getNativeScreenAngle()) : NaN));
        if (typeof headingVal !== "number" || Number.isNaN(headingVal)) return;
        applyIncomingCompassReading(headingVal);
      });
      window.AzRuntime.compass.start();
      return;
    }
    if ("ondeviceorientationabsolute" in window) {
      window.addEventListener("deviceorientationabsolute", (e) => handleOrientationEvent(e, true), true);
    }
    window.addEventListener("deviceorientation", (e) => handleOrientationEvent(e, false), true);
  }

  function requestCompassPermissionIfNeeded() {
    if (window.AzRuntime && window.AzRuntime.compass) {
      return window.AzRuntime.compass.requestPermission().then((st) => {
        if (st === "granted") startCompassListeners();
      });
    }
    if (
      typeof DeviceOrientationEvent !== "undefined" &&
      typeof DeviceOrientationEvent.requestPermission === "function"
    ) {
      DeviceOrientationEvent.requestPermission()
        .then((state) => {
          if (state === "granted") startCompassListeners();
        })
        .catch(() => {});
    } else {
      startCompassListeners();
    }
  }
  startCompassListeners();

  let _cachedTransportStyle = null;
  let _cachedTransportLayerIds = [];
  let _cachedHousenumberLayerIds = [];
  function getTransportLayerIdsForStyle() {
    try {
      const st = map && typeof map.getStyle === "function" ? map.getStyle() : null;
      if (!st || !Array.isArray(st.layers)) return [];
      if (_cachedTransportStyle === st && _cachedTransportLayerIds.length) return _cachedTransportLayerIds;
      _cachedTransportStyle = st;
      _cachedTransportLayerIds = st.layers
        .filter((l) => l && l.id && String(l["source-layer"] || "").toLowerCase().includes("transport"))
        .map((l) => l.id);
      _cachedHousenumberLayerIds = st.layers
        .filter((l) => l && l.id && (l.id === "az-housenumber-layer" || String(l["source-layer"] || "").toLowerCase().includes("housenumber")))
        .map((l) => l.id);
      return _cachedTransportLayerIds;
    } catch (_) {
      return [];
    }
  }

  function resolveHouseNumberFromMapLibre(lat, lon, roadName) {
    if (!map || !map.isStyleLoaded()) return null;
    try {
      getTransportLayerIdsForStyle();
      if (!_cachedHousenumberLayerIds.length) return null;
      const pt = map.project([lon, lat]);
      const bbox = [[pt.x - 95, pt.y - 95], [pt.x + 95, pt.y + 95]];
      const features = map.queryRenderedFeatures(bbox, { layers: _cachedHousenumberLayerIds });
      if (!features || !features.length) return null;
      const hasRoadFilter = Boolean(roadName && window.AzContracts && typeof window.AzContracts.isSameNormalizedRoad === "function");
      let bestSameRoad = null;
      let best = null;
      const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const props = f && f.properties;
        const rawNum = props && (props.housenumber || props.numero || props.num);
        const num = rawNum !== undefined && rawNum !== null ? String(rawNum).trim() : "";
        if (!num || /^(?:s\/?n|0|undefined|null)$/i.test(num)) continue;
        let fLng = null, fLat = null;
        if (f.geometry && f.geometry.type === "Point" && Array.isArray(f.geometry.coordinates)) {
          fLng = Number(f.geometry.coordinates[0]);
          fLat = Number(f.geometry.coordinates[1]);
        } else if (f.geometry && Array.isArray(f.geometry.coordinates) && Array.isArray(f.geometry.coordinates[0]) && Array.isArray(f.geometry.coordinates[0][0])) {
          fLng = Number(f.geometry.coordinates[0][0][0]);
          fLat = Number(f.geometry.coordinates[0][0][1]);
        }
        if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;
        const dLat = (fLat - lat) * 111320;
        const dLng = (fLng - lon) * 111320 * cosLat;
        const distM = Math.hypot(dLat, dLng);
        const featRoad = props && (props.street || props["addr:street"] || "");
        const item = { number: num, distM: Math.round(distM), kind: distM <= 26 ? "exact" : "estimated", source: "maplibre-housenumber" };
        if (hasRoadFilter && featRoad && distM <= 140 && window.AzContracts.isSameNormalizedRoad(featRoad, roadName)) {
          if (!bestSameRoad || distM < bestSameRoad.distM) bestSameRoad = item;
        }
        if (distM <= 115 && (!best || distM < best.distM)) {
          best = item;
        }
      }
      return bestSameRoad || best;
    } catch (_) {
      return null;
    }
  }

  function extractStreetsFromMapLibre(lat, lng) {
    if (!map || !map.isStyleLoaded()) return { list: [], segments: [] };
    try {
      const layerIds = getTransportLayerIdsForStyle();
      if (!layerIds.length) return { list: [], segments: [] };
      const pt = map.project([lng, lat]);
      const bbox = [[pt.x - 95, pt.y - 95], [pt.x + 95, pt.y + 95]];
      const features = map.queryRenderedFeatures(bbox, { layers: layerIds });
      const byName = new Map();
      const segments = [];

      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const name = f.properties && (f.properties.name || f.properties["name:pt"]);
        if (!name || typeof name !== "string" || name.length < 3) continue;

        let coords = [];
        if (f.geometry && f.geometry.type === "LineString") {
          coords = f.geometry.coordinates;
        } else if (f.geometry && f.geometry.type === "MultiLineString") {
          coords = f.geometry.coordinates.flat();
        } else {
          continue;
        }
        if (coords.length < 2) continue;

        let bestDist = Infinity;
        let bestPt = { lat: coords[0][1], lng: coords[0][0] };
        const clipped = [];

        for (let j = 0; j < coords.length - 1; j++) {
          const aLat = coords[j][1];
          const aLng = coords[j][0];
          const bLat = coords[j + 1][1];
          const bLng = coords[j + 1][0];
          const seg = pointToSegmentClosest(lat, lng, aLat, aLng, bLat, bLng);
          if (seg.distKm <= 0.145) {
            clipped.push([
              [aLat, aLng],
              [bLat, bLng]
            ]);
          }
          if (seg.distKm < bestDist) {
            bestDist = seg.distKm;
            bestPt = { lat: seg.lat, lng: seg.lng };
          }
        }

        if (clipped.length) {
          segments.push({ name, lines: clipped });
        }

        if (bestDist > 0.13) continue;
        const prev = byName.get(name);
        if (!prev || bestDist < prev.distKm) {
          byName.set(name, { name, distKm: bestDist, lat: bestPt.lat, lng: bestPt.lng, elevation: null, deltaElev: null });
        }
      }
      return {
        list: Array.from(byName.values()).sort((a, b) => a.distKm - b.distKm),
        segments
      };
    } catch (e) {
      return { list: [], segments: [] };
    }
  }

  async function queryOverpassGet(lat, lng) {
    const query = `[out:json][timeout:6];way(around:130,${lat.toFixed(6)},${lng.toFixed(6)})["highway"]["name"];out geom;`;
    const encoded = encodeURIComponent(query);

    for (const mirror of OVERPASS_MIRRORS) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 5500);
        const res = await fetch(`${mirror}?data=${encoded}`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (!res.ok) continue;
        const data = await res.json();
        const elements = Array.isArray(data.elements) ? data.elements : [];
        if (!elements.length) continue;

        const byName = new Map();
        const segments = [];

        elements.forEach((el) => {
          const name = el.tags && el.tags.name;
          const geom = el.geometry;
          if (!name || !Array.isArray(geom) || geom.length < 2) return;

          let bestDist = Infinity;
          let bestPt = { lat: geom[0].lat, lng: geom[0].lon };
          const clipped = [];

          for (let i = 0; i < geom.length - 1; i++) {
            const aLat = geom[i].lat;
            const aLng = geom[i].lon;
            const bLat = geom[i + 1].lat;
            const bLng = geom[i + 1].lon;
            const seg = pointToSegmentClosest(lat, lng, aLat, aLng, bLat, bLng);
            if (seg.distKm <= 0.145) {
              clipped.push([
                [aLat, aLng],
                [bLat, bLng]
              ]);
            }
            if (seg.distKm < bestDist) {
              bestDist = seg.distKm;
              bestPt = { lat: seg.lat, lng: seg.lng };
            }
          }

          if (clipped.length) {
            segments.push({ name, lines: clipped });
          }

          if (bestDist > 0.13) return;
          const prev = byName.get(name);
          if (!prev || bestDist < prev.distKm) {
            byName.set(name, { name, distKm: bestDist, lat: bestPt.lat, lng: bestPt.lng, elevation: null, deltaElev: null });
          }
        });
        return {
          list: Array.from(byName.values()).sort((a, b) => a.distKm - b.distKm),
          segments
        };
      } catch (e) {}
    }
    return { list: [], segments: [] };
  }

  async function queryPhotonNearbyStreets(lat, lng) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 4500);
      const url = `https://photon.komoot.io/reverse?lat=${lat.toFixed(6)}&lon=${lng.toFixed(6)}&limit=15&radius=0.13`;
      const res = await fetch(url, { signal: ctrl.signal });
      clearTimeout(timer);
      if (!res.ok) return [];
      const data = await res.json();
      const feats = Array.isArray(data.features) ? data.features : [];
      const byName = new Map();

      feats.forEach((f) => {
        const props = f.properties || {};
        const name = (props.street || props.name || "").trim();
        const coords = f.geometry && f.geometry.coordinates;
        if (!name || !Array.isArray(coords) || coords.length < 2) return;
        const pLat = coords[1];
        const pLng = coords[0];
        const distKm = calcDistanceKm(lat, lng, pLat, pLng);
        if (distKm > 0.13) return;

        const prev = byName.get(name);
        if (!prev || distKm < prev.distKm) {
          byName.set(name, { name, distKm, lat: pLat, lng: pLng, elevation: null, deltaElev: null });
        }
      });
      return Array.from(byName.values()).sort((a, b) => a.distKm - b.distKm);
    } catch (e) {
      return [];
    }
  }

  let _localDemArchiveReady = null;
  async function ensureLocalDemArchive() {
    if (!window.AzPmtiles) return null;
    if (typeof window.AzPmtiles.hasArchive === "function" && window.AzPmtiles.hasArchive("az-bh-rmbh-dem")) {
      return window.AzPmtiles;
    }
    if (_localDemArchiveReady === false) return null;
    try {
      if (typeof window.AzPmtiles.openNativeFilesDirArchive === "function") {
        await window.AzPmtiles.openNativeFilesDirArchive("bh-rmbh-dem.pmtiles", "az-bh-rmbh-dem");
        _localDemArchiveReady = true;
        return window.AzPmtiles;
      }
    } catch (_) {
      _localDemArchiveReady = false;
    }
    return null;
  }

  async function sampleLocalDemElevations(allPts) {
    const pmt = await ensureLocalDemArchive();
    if (!pmt || typeof pmt.fetchTile !== "function" || typeof createImageBitmap !== "function") return null;
    const z = 12;
    const n = Math.pow(2, z);
    const tileCache = new Map();
    const out = new Array(allPts.length).fill(null);

    for (let i = 0; i < allPts.length; i++) {
      const lat = Number(allPts[i].lat);
      const lng = Number(allPts[i].lng);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const xFloat = ((lng + 180) / 360) * n;
      const latRad = (lat * Math.PI) / 180;
      const yFloat = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
      const tx = Math.max(0, Math.min(n - 1, Math.floor(xFloat)));
      const ty = Math.max(0, Math.min(n - 1, Math.floor(yFloat)));
      const px = Math.max(0, Math.min(255, Math.floor((xFloat - tx) * 256)));
      const py = Math.max(0, Math.min(255, Math.floor((yFloat - ty) * 256)));
      const key = `${z}/${tx}/${ty}`;

      try {
        let imgData = tileCache.get(key);
        if (imgData === undefined) {
          const bytes = await pmt.fetchTile("az-bh-rmbh-dem", z, tx, ty);
          if (!bytes || !bytes.byteLength) {
            tileCache.set(key, null);
            continue;
          }
          const bmp = await createImageBitmap(new Blob([bytes], { type: "image/png" }));
          const canvas = (typeof OffscreenCanvas === "function")
            ? new OffscreenCanvas(256, 256)
            : Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
          const ctx = canvas.getContext("2d");
          ctx.drawImage(bmp, 0, 0, 256, 256);
          if (typeof bmp.close === "function") bmp.close();
          imgData = ctx.getImageData(0, 0, 256, 256).data;
          tileCache.set(key, imgData);
        }
        if (!imgData) continue;
        const idx = (py * 256 + px) * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];
        out[i] = Math.round(((r * 256 + g + b / 256) - 32768) * 10) / 10;
      } catch (_) {}
    }
    return out.some((v) => typeof v === "number") ? out : null;
  }

  window.AzDemSampler = {
    samplePoints: sampleLocalDemElevations
  };

  async function enrichStreetsAndGridElevation(centerLat, centerLng, streetsList) {
    const sample = streetsList.slice(0, 8);
    const allPts = [
      { lat: centerLat, lng: centerLng },
      ...sample.map((s) => ({ lat: s.lat, lng: s.lng }))
    ];

    const lats = allPts.map((p) => p.lat.toFixed(5)).join(",");
    const lngs = allPts.map((p) => p.lng.toFixed(5)).join(",");

    let elevations = null;
    const isOff = navigator.onLine === false || (window.AzMapOffline && window.AzMapOffline.isOfflineActive());

    if (isOff) {
      elevations = await sampleLocalDemElevations(allPts);
    }

    if (!elevations && !isOff) {
      try {
        const locs = allPts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 2000);
        const res = await fetch(`https://api.opentopodata.org/v1/srtm30m?locations=${locs}`, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          const d = await res.json();
          if (d && Array.isArray(d.results) && d.results.length === allPts.length) {
            elevations = d.results.map((item) => item.elevation);
          }
        }
      } catch (e) {}
    }

    if (!elevations && !isOff) {
      try {
        const ctrl2 = new AbortController();
        const timer2 = setTimeout(() => ctrl2.abort(), 2000);
        const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`, { signal: ctrl2.signal });
        clearTimeout(timer2);
        const data = await res.json();
        if (Array.isArray(data.elevation) && data.elevation.length === allPts.length) {
          elevations = data.elevation;
        }
      } catch (e) {}
    }

    if (!elevations) {
      elevations = await sampleLocalDemElevations(allPts);
    }

    if (!elevations || !elevations.length) return;

    const centerElev = elevations[0];
    if (typeof centerElev === "number" && !Number.isNaN(centerElev)) {
      lastAltitude = centerElev;
    }

    sample.forEach((st, idx) => {
      const elVal = elevations[idx + 1];
      if (typeof elVal === "number" && !Number.isNaN(elVal)) {
        st.elevation = elVal;
        st.deltaElev = Math.round((elVal - centerElev) * 10) / 10;
      }
    });

    recomputeQuadranteSectors(true);
  }

  function applyStreetsListToQuadrante(lat, lng, payload, sourceTag) {
    const list = Array.isArray(payload) ? payload : payload.list || [];
    const segments = Array.isArray(payload) ? [] : payload.segments || [];
    if (!list.length) return;

    lastStreetsFetchPos = [lat, lng];
    lastQuadStreetSource = sourceTag || "overpass";
    if (segments.length) {
      cachedVectorSegments = segments;
    }

    const syncedLocStreet = readSyncedStreetFromLocationCard();
    const topVecDistM = (list[0] && typeof list[0].distKm === "number") ? list[0].distKm * 1000 : 999;
    const syncedMatch = syncedLocStreet
      ? list.find((st) => st.name.toLowerCase() === syncedLocStreet.split(",")[0].trim().toLowerCase())
      : null;
    const useSynced = Boolean(syncedLocStreet) && (
      sourceTag !== "vector" ||
      (syncedMatch && (syncedMatch.distKm * 1000) <= topVecDistM + 8)
    );
    if (useSynced) {
      cachedCurrentStreet = syncedLocStreet;
      const normSynced = syncedLocStreet.toLowerCase();
      cachedNearbyStreets = list.filter((st) => st.name.toLowerCase() !== normSynced);
    } else {
      cachedCurrentStreet = list[0].name;
      cachedNearbyStreets = list.slice(1);
    }
    setQuadFetchIndicator("idle", "ORBE ATIVO");
    recomputeQuadranteSectors(true);
    if (sourceTag !== "vector" || !lastNetworkStreetsPos) {
      enrichStreetsAndGridElevation(lat, lng, cachedNearbyStreets);
    }
  }

  window.azResolveLocalHouseNumber = resolveHouseNumberFromMapLibre;

  window.azResolveInstantLocalStreet = function (lat, lon, headingDeg) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return null;
    const latN = Number(lat);
    const lonN = Number(lon);
    const mapData = extractStreetsFromMapLibre(latN, lonN);
    const segments = (mapData && Array.isArray(mapData.segments) && mapData.segments.length)
      ? mapData.segments
      : cachedVectorSegments;
    if (!segments || !segments.length) return null;
    if (window.AzContracts && typeof window.AzContracts.resolveStreetFromSegments === "function") {
      const hit = window.AzContracts.resolveStreetFromSegments(latN, lonN, headingDeg, segments);
      if (hit) {
        const hn = resolveHouseNumberFromMapLibre(latN, lonN, hit.street);
        if (hn && hn.number) {
          hit.houseNumber = hn.number;
          hit.numberKind = hn.kind;
          hit.numberSource = hn.source;
        }
      }
      return hit;
    }
    return null;
  };

  async function fetchNearbyStreets(lat, lng, force) {
    const movedLocalKm = lastStreetsFetchPos ? calcDistanceKm(lastStreetsFetchPos[0], lastStreetsFetchPos[1], lat, lng) : 999;
    if (force || movedLocalKm >= 0.005 || !cachedVectorSegments.length) {
      const mapData = extractStreetsFromMapLibre(lat, lng);
      if (mapData.list.length >= 2) {
        applyStreetsListToQuadrante(lat, lng, mapData, "vector");
      }
    }

    if (fetchingStreets) return;
    const movedNetKm = lastNetworkStreetsPos ? calcDistanceKm(lastNetworkStreetsPos[0], lastNetworkStreetsPos[1], lat, lng) : 999;
    if (!force && lastNetworkStreetsPos && cachedNearbyStreets.length > 0) {
      if (movedNetKm < 0.025 && (Date.now() - lastNetworkStreetsAtMs) < 8000) return;
    }

    fetchingStreets = true;
    lastNetworkStreetsPos = [lat, lng];
    lastNetworkStreetsAtMs = Date.now();
    if (retryStreetsTimer) {
      clearTimeout(retryStreetsTimer);
      retryStreetsTimer = null;
    }
    setQuadFetchIndicator("searching", "Buscando...");

    try {
      const overpassData = await queryOverpassGet(lat, lng);
      if (overpassData.list.length >= 2) {
        applyStreetsListToQuadrante(lat, lng, overpassData, "overpass");
      } else if (!cachedNearbyStreets.length) {
        const photonList = await queryPhotonNearbyStreets(lat, lng);
        if (photonList.length >= 2) {
          applyStreetsListToQuadrante(lat, lng, { list: photonList, segments: [] }, "photon");
        } else {
          setQuadFetchIndicator("error", "Tentando novamente...");
          retryStreetsTimer = setTimeout(() => {
            if (lastPos) fetchNearbyStreets(lastPos[0], lastPos[1], true);
          }, 6000);
        }
      }
    } catch (err) {
      if (!cachedNearbyStreets.length) {
        setQuadFetchIndicator("error", "Reconectando...");
        retryStreetsTimer = setTimeout(() => {
          if (lastPos) fetchNearbyStreets(lastPos[0], lastPos[1], true);
        }, 6000);
      }
    } finally {
      fetchingStreets = false;
    }
  }

  function drawOrbeVectorAndRing() {
    const canvas = document.getElementById("azQuadRingCanvas");
    if (!canvas || canvas.offsetParent === null) return;
    const prep = prepareHiDpiCanvas(canvas);
    if (!prep) return;
    const { ctx, w, h } = prep;
    ctx.clearRect(0, 0, w, h);

    const cx = w / 2;
    const cy = h / 2;
    const outerR = Math.min(w * 0.25, h * 0.34, 78);
    const refHeading = getQuadranteReferenceHeading();
    const refRad = (refHeading * Math.PI) / 180;

    ctx.strokeStyle = "#1E1D17";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * 0.5, 0, Math.PI * 2);
    ctx.stroke();

    if (lastPos && cachedVectorSegments.length) {
      const cosLat = Math.cos((lastPos[0] * Math.PI) / 180);
      const scalePxPerKm = outerR / 0.13;

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, outerR - 3, 0, Math.PI * 2);
      ctx.clip();

      cachedVectorSegments.forEach((segGroup) => {
        const isCurrent = segGroup.name.toLowerCase() === (cachedCurrentStreet || "").toLowerCase();
        ctx.strokeStyle = isCurrent ? "rgba(197, 168, 105, 0.72)" : "rgba(158, 154, 143, 0.38)";
        ctx.lineWidth = isCurrent ? 3.2 : 2;
        ctx.lineCap = "round";

        segGroup.lines.forEach(([ptA, ptB]) => {
          const dxA = (ptA[1] - lastPos[1]) * 111.32 * cosLat;
          const dyA = (ptA[0] - lastPos[0]) * 111.32;
          const dxB = (ptB[1] - lastPos[1]) * 111.32 * cosLat;
          const dyB = (ptB[0] - lastPos[0]) * 111.32;

          const rxA = dxA * Math.cos(refRad) - dyA * Math.sin(refRad);
          const ryA = dxA * Math.sin(refRad) + dyA * Math.cos(refRad);
          const rxB = dxB * Math.cos(refRad) - dyB * Math.sin(refRad);
          const ryB = dxB * Math.sin(refRad) + dyB * Math.cos(refRad);

          ctx.beginPath();
          ctx.moveTo(cx + rxA * scalePxPerKm, cy - ryA * scalePxPerKm);
          ctx.lineTo(cx + rxB * scalePxPerKm, cy - ryB * scalePxPerKm);
          ctx.stroke();
        });
      });

      ctx.restore();
    }

    if (orbePingWaveRadius > 0) {
      const alpha = Math.max(0, 1 - orbePingWaveRadius / 110);
      ctx.strokeStyle = `rgba(74, 222, 128, ${alpha.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.min(outerR + 8, orbePingWaveRadius), 0, Math.PI * 2);
      ctx.stroke();
    }

    const sectorTags = ["FRENTE", "F-DIR", "DIREITA", "R-DIR", "RETAG.", "R-ESQ", "ESQUERDA", "F-ESQ"];

    for (let i = 0; i < 8; i++) {
      const st = cached8Sectors[i];
      const centerDeg = i * 45;
      const startRad = ((centerDeg - 20.5 - 90) * Math.PI) / 180;
      const endRad = ((centerDeg + 20.5 - 90) * Math.PI) / 180;

      let arcColor = "#24231C";
      let arcWidth = 4.5;
      if (st) {
        arcWidth = 7.5;
        if (showElevation && typeof st.deltaElev === "number") {
          if (st.deltaElev >= 2) arcColor = "#4ADE80";
          else if (st.deltaElev <= -2) arcColor = "#F87171";
          else arcColor = "#C5A869";
        } else {
          arcColor = "#C5A869";
        }
      }

      ctx.beginPath();
      ctx.arc(cx, cy, outerR, startRad, endRad);
      ctx.strokeStyle = arcColor;
      ctx.lineWidth = arcWidth;
      ctx.lineCap = "round";
      ctx.stroke();

      const radMid = ((centerDeg - 90) * Math.PI) / 180;
      if (st) {
        const labelR = outerR + 14;
        const lx = cx + Math.cos(radMid) * labelR;
        const ly = cy + Math.sin(radMid) * labelR;

        let align = "center";
        if (i === 1 || i === 2 || i === 3) align = "left";
        else if (i === 5 || i === 6 || i === 7) align = "right";

        ctx.textAlign = align;
        ctx.textBaseline = i === 0 ? "bottom" : i === 4 ? "top" : "middle";

        const meters = Math.max(5, Math.round(st.distKm * 1000));
        let elevTxt = "";
        if (showElevation && typeof st.deltaElev === "number" && Math.abs(Math.round(st.deltaElev)) >= 2) {
          const dR = Math.round(st.deltaElev);
          elevTxt = dR > 0 ? ` ▲+${dR}m` : ` ▼${dR}m`;
        }

        const shortVia = st.name.length > 17 ? st.name.slice(0, 16) + "…" : st.name;
        const yOffset = i === 0 ? -12 : i === 4 ? 12 : -5;

        ctx.font = "bold 10px sans-serif";
        ctx.fillStyle = "#F2F0EA";
        ctx.fillText(shortVia, lx, ly + yOffset);

        ctx.font = "bold 8.5px monospace";
        ctx.fillStyle = arcColor;
        ctx.fillText(`${sectorTags[i]} • ${meters}m${elevTxt}`, lx, ly + yOffset + 11);
      } else {
        const dotX = cx + Math.cos(radMid) * (outerR + 8);
        const dotY = cy + Math.sin(radMid) * (outerR + 8);
        ctx.fillStyle = "#3A382E";
        ctx.beginPath();
        ctx.arc(dotX, dotY, 1.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const activeTarget = activeRouteDest || currentDestination;
    if (lastPos && activeTarget) {
      const targetBearing = calcBearingDeg(lastPos[0], lastPos[1], activeTarget.lat, activeTarget.lng);
      const relTargetRad = ((normalizeAngle(targetBearing - refHeading) - 90) * Math.PI) / 180;
      const bx = cx + Math.cos(relTargetRad) * (outerR - 6);
      const by = cy + Math.sin(relTargetRad) * (outerR - 6);

      ctx.strokeStyle = "#38BDF8";
      ctx.lineWidth = 1.8;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = "#38BDF8";
      ctx.beginPath();
      ctx.arc(bx, by, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(cx, cy - 7);
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, 9);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fillStyle = arrowColor;
    ctx.fill();
    ctx.strokeStyle = "#0D0D0D";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    const viaAtual = cachedCurrentStreet || "Via atual";
    const viaShort = viaAtual.length > 18 ? viaAtual.slice(0, 17) + "…" : viaAtual;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "bold 9.5px sans-serif";
    ctx.fillStyle = "#C5A869";
    ctx.fillText(viaShort, cx, cy + 16);
  }

  function updateCornerBannerDetection() {
    const banner = document.getElementById("azQuadCornerBanner");
    if (!banner) return;

    const frontCandidates = [cached8Sectors[7], cached8Sectors[0], cached8Sectors[1]].filter(Boolean);
    const uniqueByName = [];
    const seen = new Set();
    frontCandidates.forEach((st) => {
      const k = st.name.toLowerCase();
      if (!seen.has(k) && st.distKm <= 0.085) {
        seen.add(k);
        uniqueByName.push(st);
      }
    });

    if (uniqueByName.length >= 2) {
      uniqueByName.sort((a, b) => a.distKm - b.distKm);
      const v1 = uniqueByName[0].name;
      const v2 = uniqueByName[1].name;
      const distM = Math.max(5, Math.round(uniqueByName[0].distKm * 1000));
      banner.textContent = `ESQUINA À FRENTE (${distM}m): ${v1} × ${v2}`;
      banner.classList.add("is-visible");
    } else {
      banner.classList.remove("is-visible");
    }
  }

  function recomputeQuadranteSectors(forceUpdate) {
    ensureQuadranteCardMounted();
    const syncedLocStreet = readSyncedStreetFromLocationCard();
    if (syncedLocStreet) cachedCurrentStreet = syncedLocStreet;

    if (!lastPos || !cachedNearbyStreets.length) {
      drawOrbeVectorAndRing();
      return;
    }

    if (!forceUpdate && (isHeadingManuallyLocked || Date.now() < handlingFreezeUntil)) {
      return;
    }

    const refHeading = getQuadranteReferenceHeading();
    const now = Date.now();

    if (!forceUpdate && lastQuadHeading !== null) {
      const angDiff = Math.abs(shortestAngleDiff(lastQuadHeading, refHeading));
      if (angDiff < 18 || now - lastQuadUpdateTime < 1300) {
        return;
      }
    }

    lastQuadHeading = refHeading;
    lastQuadUpdateTime = now;

    const octants = [null, null, null, null, null, null, null, null];
    cachedNearbyStreets.forEach((st) => {
      const absBearing = calcBearingDeg(lastPos[0], lastPos[1], st.lat, st.lng);
      const rel = normalizeAngle(absBearing - refHeading);
      const idx = Math.floor(normalizeAngle(rel + 22.5) / 45) % 8;
      if (!octants[idx] || st.distKm < octants[idx].distKm) {
        octants[idx] = st;
      }
    });
    cached8Sectors = octants;

    const sectors = { front: null, right: null, rear: null, left: null };
    cachedNearbyStreets.forEach((st) => {
      const absBearing = calcBearingDeg(lastPos[0], lastPos[1], st.lat, st.lng);
      const rel = normalizeAngle(absBearing - refHeading);

      let key = "front";
      if (rel >= 45 && rel < 135) key = "right";
      else if (rel >= 135 && rel < 225) key = "rear";
      else if (rel >= 225 && rel < 315) key = "left";

      if (!sectors[key] || st.distKm < sectors[key].distKm) {
        sectors[key] = st;
      }
    });
    cachedSectors = sectors;

    updateCornerBannerDetection();
    drawOrbeVectorAndRing();
  }

  let lastGoodFixAtMs = 0;
  function handleIncomingGpsCoords(coords, fromMainEngine, opts) {
    if (!coords || typeof coords.latitude !== "number" || typeof coords.longitude !== "number") return;
    const rawAcc = coords.accuracy;
    const rawSpeed = coords.speed;
    const rawAlt = coords.altitude;
    const rawHeading = coords.heading;
    const forceFix = Boolean((opts && opts.force) || firstGpsFix);
    const fixSeq = typeof coords.seq === "number" ? coords.seq : null;
    const nowMs = Date.now();

    if (!forceFix) {
      if (fixSeq !== null && fixSeq === lastProcessedFixSeq) return;
      if (isMobileGpu && lastProcessedFixAtMs > 0 && (nowMs - lastProcessedFixAtMs) < 350) {
        return;
      }
      if (
        fixSeq === null &&
        lastProcessedFixCoords &&
        nowMs - lastProcessedFixAtMs < 220 &&
        Math.abs(lastProcessedFixCoords[0] - coords.latitude) < 1e-7 &&
        Math.abs(lastProcessedFixCoords[1] - coords.longitude) < 1e-7
      ) {
        return;
      }
    }
    // Becos/vielas (multipath): descarta leitura com accuracy > 35 m quando ha historico recente valido (<= 35 m, ultimos 20 s)
    if (typeof rawAcc === "number" && !Number.isNaN(rawAcc)) {
      if (!forceFix && rawAcc > 35 && lastGoodFixAtMs > 0 && (nowMs - lastGoodFixAtMs) < 20000) return;
      if (rawAcc <= 35) lastGoodFixAtMs = nowMs;
    }
    if (fixSeq !== null) lastProcessedFixSeq = fixSeq;
    lastProcessedFixCoords = [coords.latitude, coords.longitude];
    if (lastProcessedFixAtMs > 0) {
      const fixGap = nowMs - lastProcessedFixAtMs;
      if (fixGap >= 250 && fixGap <= 2000) {
        lastFixIntervalMs = Math.round(lastFixIntervalMs * 0.6 + fixGap * 0.4);
      }
    }
    lastProcessedFixAtMs = nowMs;

    let latitude = coords.latitude;
    let longitude = coords.longitude;
    let gpsMoved = true;
    let suppressCourse = false;

    if (coords.filtered && typeof coords.moved === "boolean") {
      if (coords.rejectedSpike && !forceFix) return;
      gpsMoved = forceFix ? true : Boolean(coords.moved);
      suppressCourse = Boolean(coords.suppressCourse);
    } else if (gpsKalmanFilter) {
      const filt = gpsKalmanFilter.processFix({
        lat: coords.latitude,
        lon: coords.longitude,
        accuracy: rawAcc,
        speed: rawSpeed,
        heading: rawHeading,
        altitude: rawAlt,
        ts: coords.ts || nowMs,
        force: forceFix
      });
      if (filt) {
        if (filt.rejectedSpike) return;
        latitude = filt.lat;
        longitude = filt.lon;
        gpsMoved = filt.moved;
        suppressCourse = filt.suppressCourse;
      }
    }

    const accuracy = rawAcc;
    const altitude = rawAlt;
    const speed = rawSpeed;
    const heading = rawHeading;

    if (typeof accuracy === "number" && !Number.isNaN(accuracy)) {
      lastAccuracy = accuracy;
    }
    if (typeof altitude === "number" && !Number.isNaN(altitude)) {
      lastAltitude = altitude;
    }
    if (!gpsMoved) {
      // Operador estacionado no deadband anti-drift: trava posição/rumo GPS, mantendo bússola livre no mesmo centro.
      lastSpeed = 0;
      const modeTag = "Bússola (Parado)";
      const srcLabel = fromMainEngine ? "GPS AZIMUTE" : `GPS ±${Math.round(accuracy || 0)}m`;
      if (statusEl) {
        statusEl.textContent = `${srcLabel} • ${modeTag}`;
      }
      refreshStabilizedHeading(false);
      return;
    }

    lastPos = [latitude, longitude];
    if (typeof speed === "number" && !Number.isNaN(speed)) {
      lastSpeed = suppressCourse ? 0 : speed;
      if (!suppressCourse) lastGpsSpeedTimestamp = Date.now();
    }
    if (typeof heading === "number" && !Number.isNaN(heading) && !suppressCourse && typeof lastSpeed === "number" && lastSpeed >= 3.2) {
      lastGpsHeading = heading;
    } else if (suppressCourse || (typeof lastSpeed === "number" && lastSpeed < 1.2)) {
      lastGpsHeading = null;
    }

    if (!suppressCourse && (!accuracy || accuracy <= 65)) {
      if (coords.courseMoving && typeof coords.courseBearingDeg === "number" && !Number.isNaN(coords.courseBearingDeg)) {
        computedGpsCourse = normalizeAngle(coords.courseBearingDeg);
        prevTrackPos = [latitude, longitude];
        lastMoveTimestamp = Date.now();
      } else if (!prevTrackPos) {
        prevTrackPos = [latitude, longitude];
      } else {
        const movedKm = calcDistanceKm(prevTrackPos[0], prevTrackPos[1], latitude, longitude);
        if (movedKm >= 0.01) {
          const candidateBrg = calcBearingDeg(prevTrackPos[0], prevTrackPos[1], latitude, longitude);
          const flipDiff = computedGpsCourse !== null ? Math.abs(shortestAngleDiff(computedGpsCourse, candidateBrg)) : 0;
          const isSuspiciousBacktrack = computedGpsCourse !== null && flipDiff >= 125 && movedKm < 0.018 && lastSpeed < 3.2;
          if (!isSuspiciousBacktrack) {
            computedGpsCourse = computedGpsCourse !== null
              ? normalizeAngle(computedGpsCourse + shortestAngleDiff(computedGpsCourse, candidateBrg) * (flipDiff >= 35 ? 0.65 : 0.38))
              : candidateBrg;
            lastMoveTimestamp = Date.now();
          }
          prevTrackPos = [latitude, longitude];
        }
      }
    }

    const isCruiseMotion = !suppressCourse && ((typeof lastSpeed === "number" && lastSpeed >= 1.15) || isMovingCourseActive());
    setFluidMarkerTarget(latitude, longitude, isCruiseMotion);

    if (radarMap && isRadarHudVisible() && (isNavigationStarted || activeRouteDest)) {
      radarMap.easeTo({ center: [longitude, latitude], duration: animPosDuration, easing: (t) => t });
    }

    const modeTag = isMovingCourseActive() ? "Rumo GPS" : (hasAbsoluteCompass ? "Bússola" : "Estável");
    const srcLabel = fromMainEngine ? "GPS AZIMUTE" : `GPS ±${Math.round(accuracy || 0)}m`;
    if (statusEl) {
      statusEl.textContent = `${srcLabel} • ${modeTag}`;
    }

    refreshStabilizedHeading(false);

    const tStateGps = getTacState();
    const camTarget = tStateGps.cameraFocusTarget;
    const allowGpsCameraMove = !tStateGps.droneMode && !tStateGps._orbitActive && !tStateGps._searchCameraLock;
    if (firstGpsFix && allowGpsCameraMove) {
      firstGpsFix = false;
      safeMapResize();
      map.jumpTo({ center: [longitude, latitude], zoom: 17 });
      if (headingUpMode) applyMapHeadingUp(stableHeading, true);
    } else if (allowGpsCameraMove && (followGps || camTarget === "operator") && camTarget !== "drone" && !(getTacState()._searchCameraLock) && Date.now() >= userTouchPauseUntil) {
      const curC = map.getCenter ? map.getCenter() : null;
      const curB = map.getBearing ? map.getBearing() : 0;
      const camDistKm = curC ? calcDistanceKm(curC.lat, curC.lng, latitude, longitude) : 1;
      const camBearDiff = headingUpMode ? Math.abs(shortestAngleDiff(curB, stableHeading)) : 0;
      const easeBusy = Date.now() < _lastCamEaseUntilMs && camDistKm < 0.012 && camBearDiff < 12;
      if ((!isNavigationStarted && camDistKm < 0.004 && camBearDiff < 5 && Date.now() >= centerZoomFloorUntil) || easeBusy) {
        // Sem necessidade de reiniciar animacao de camera para micro-variacao
      } else {
        const camDur = animUseLinearEasing ? Math.min(720, animPosDuration) : 360;
        const camEase = animUseLinearEasing ? ((t) => t) : ((t) => 1 - Math.pow(1 - t, 2));
        if (isNavigationStarted) {
          const navPadTop = Math.round(((map.getContainer && map.getContainer().clientHeight) || 380) * 0.42);
          const navBearing = getActiveRouteBearing(latitude, longitude);
          _lastCamEaseUntilMs = Date.now() + Math.min(camDur, 320);
          _lastCamEaseBearing = navBearing;
          map.easeTo({
            center: [longitude, latitude],
            zoom: 17.5,
            bearing: navBearing,
            pitch: 60,
            padding: { top: navPadTop, bottom: 20, left: 0, right: 0 },
            duration: camDur,
            essential: true,
            easing: camEase
          });
        } else {
          const easeOpts = {
            center: [longitude, latitude],
            duration: camDur,
            essential: true,
            easing: camEase
          };
          if (Date.now() < centerZoomFloorUntil) {
            easeOpts.zoom = Math.max(map.getZoom(), centerZoomFloorVal);
          }
          if (headingUpMode && (hasAbsoluteCompass || isMovingCourseActive())) {
            easeOpts.bearing = stableHeading;
            _lastCamEaseBearing = stableHeading;
          }
          _lastCamEaseUntilMs = Date.now() + Math.min(camDur, 320);
          map.easeTo(easeOpts, { azInternalRotate: true });
        }
      }
    }

    // Desacopla tarefas pesadas (geocodificacao reversa, camadas vetoriais, rota, QTH) do frame do marcador
    scheduleHeavyGpsSideEffects(latitude, longitude, lastSpeed, accuracy, fromMainEngine);
  }

  let heavyGpsPendingPayload = null;
  let heavyGpsTimer = null;
  function scheduleHeavyGpsSideEffects(lat, lng, spd, acc, fromMain) {
    heavyGpsPendingPayload = { lat, lng, spd, acc, fromMain };
    if (heavyGpsTimer) return;
    const flush = () => {
      heavyGpsTimer = null;
      const p = heavyGpsPendingPayload;
      heavyGpsPendingPayload = null;
      if (!p) return;
      try { updateTurnByTurnProgress(); } catch (_) {}
      try { checkOffRouteAndRecalculate(); } catch (_) {}
      if (typeof window.azimuteOnOperatorMoved === "function") {
        try { window.azimuteOnOperatorMoved(p.lat, p.lng, p.spd); } catch (_) {}
      }
      try {
        window.dispatchEvent(new CustomEvent("az:gps-motion-tick", { detail: { lat: p.lat, lng: p.lng, speedMps: typeof p.spd === "number" ? p.spd : 0, accuracyM: p.acc, ts: Date.now() } }));
      } catch (_) {}
      if (p.fromMain || !p.acc || p.acc <= 150) {
        try { fetchNearbyStreets(p.lat, p.lng, false); } catch (_) {}
      } else {
        try { recomputeQuadranteSectors(false); } catch (_) {}
      }
    };
    if (typeof window.requestIdleCallback === "function") {
      heavyGpsTimer = window.requestIdleCallback(flush, { timeout: 220 });
    } else {
      heavyGpsTimer = setTimeout(flush, 16);
    }
  }

  window.azimuteOnMainGpsFix = (coords) => handleIncomingGpsCoords(coords, false);
  window._azGetGpsMarkerLngLat = () => (gpsMarker && typeof gpsMarker.getLngLat === "function" ? gpsMarker.getLngLat() : null);

  let _pfStalledSinceMs = 0;
  window.azimuteGetLiveMotionSnapshot = function () {
    const now = Date.now();
    const spdAge = lastGpsSpeedTimestamp > 0 ? (now - lastGpsSpeedTimestamp) : Infinity;
    const spdMps = (typeof lastSpeed === "number" && Number.isFinite(lastSpeed) && lastSpeed >= 0 && spdAge < 25000) ? lastSpeed : 0;
    if (spdMps >= 0.42) {
      _pfStalledSinceMs = 0;
    } else if (!_pfStalledSinceMs) {
      _pfStalledSinceMs = lastMoveTimestamp > 0 ? lastMoveTimestamp : now;
    }
    return {
      lat: Array.isArray(lastPos) ? lastPos[0] : (typeof window.azimuteLastGeoLat === "number" ? window.azimuteLastGeoLat : null),
      lng: Array.isArray(lastPos) ? lastPos[1] : (typeof window.azimuteLastGeoLon === "number" ? window.azimuteLastGeoLon : null),
      speedMps: spdMps,
      speedKmh: Math.round(spdMps * 36) / 10,
      accuracyM: typeof lastAccuracy === "number" ? lastAccuracy : null,
      headingDeg: typeof getFinalHeading === "function" ? getFinalHeading() : 0,
      travelMode: currentTravelMode || null,
      speedTs: lastGpsSpeedTimestamp || 0,
      moveTs: lastMoveTimestamp || 0,
      stalledSinceMs: _pfStalledSinceMs
    };
  };

  window.azimuteFetchRouteDirect = function (origLat, origLng, destLat, destLng, isWalking) {
    return fetchOsrmRoute(origLat, origLng, destLat, destLng, Boolean(isWalking));
  };

  window.azimuteInspectSectorRoadContext = function (lat, lng) {
    let roadName = "";
    let roadClass = "";
    let isAlley = false;
    try {
      if (map && typeof map.isStyleLoaded === "function" && map.isStyleLoaded()) {
        const layerIds = getTransportLayerIdsForStyle();
        if (layerIds.length) {
          const pt = map.project([lng, lat]);
          const bbox = [[pt.x - 52, pt.y - 52], [pt.x + 52, pt.y + 52]];
          const feats = map.queryRenderedFeatures(bbox, { layers: layerIds }) || [];
          for (let i = 0; i < feats.length; i++) {
            const pr = (feats[i] && feats[i].properties) || {};
            const cls = String(pr.subclass || pr.service || pr.highway || pr.class || "").toLowerCase();
            const nm = String(pr.name || pr["name:pt"] || "").trim();
            if (!roadClass && cls) roadClass = cls;
            if (!roadName && nm) roadName = nm;
            if (/^(alley|footway|path|steps|pedestrian|track|corridor|bridleway)$/.test(cls)) {
              isAlley = true;
            }
          }
        }
        if (!roadName) {
          const near = extractStreetsFromMapLibre(lat, lng);
          if (near && Array.isArray(near.list) && near.list[0]) {
            roadName = String(near.list[0].name || near.list[0] || "").trim();
          }
        }
      }
    } catch (_) {}
    if (!roadName && cachedNearbyStreets && cachedNearbyStreets.length) {
      const firstNear = cachedNearbyStreets[0];
      roadName = String((firstNear && firstNear.name) || firstNear || "").trim();
    }
    if (/\b(beco|viela|escada|escadaria|travessa|passagem|servidao|servidão|trilha)\b/i.test(roadName)) {
      isAlley = true;
    }
    return {
      roadName: roadName,
      roadClass: roadClass,
      isAlley: isAlley,
      hasVehicularAccess: !isAlley
    };
  };

  syncFromMainAzimuteGps(true);
  setInterval(() => {
    if (document.hidden) return;
    const gTs = (window.azimuteCurrentGps && window.azimuteCurrentGps.ts) || 0;
    if (!gTs || Date.now() - gTs > 4500) syncFromMainAzimuteGps(false);
  }, 4000);

  let mainGeoWatchId = null;
  let mainGeoRetryTimer = null;
  let mainGeoUnsub = null;
  function startMainGeoWatch() {
    if (window.AzRuntime && window.AzRuntime.gps) {
      if (!mainGeoUnsub) {
        mainGeoUnsub = window.AzRuntime.gps.subscribe((fix) => {
          handleIncomingGpsCoords(fix, false);
        });
        window.AzRuntime.events.on("gps:error", () => syncFromMainAzimuteGps(false));
      }
      window.AzRuntime.gps.start(false);
      return;
    }
    if (!("geolocation" in navigator)) return;
    if (mainGeoWatchId !== null) {
      try { navigator.geolocation.clearWatch(mainGeoWatchId); } catch (_) {}
      mainGeoWatchId = null;
    }
    mainGeoWatchId = navigator.geolocation.watchPosition(
      (pos) => {
        handleIncomingGpsCoords(pos.coords, false);
      },
      () => {
        syncFromMainAzimuteGps(false);
        if (!mainGeoRetryTimer) {
          mainGeoRetryTimer = setTimeout(() => {
            mainGeoRetryTimer = null;
            startMainGeoWatch();
          }, 5000);
        }
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
    );
  }
  startMainGeoWatch();

  // ===== Segundo plano / resume: GPS nativo (AzimuteLocationService) + leitura imediata e republicacao ao desbloquear =====
  function azResumeForceGps(reason) {
    try { startMainGeoWatch(); } catch (_) {}
    try {
      if (window.AzRuntime && window.AzRuntime.gps) {
        window.AzRuntime.gps.start(false);
        window.AzRuntime.gps.requestImmediateFix();
      }
    } catch (_) {}
    try { syncFromMainAzimuteGps(true); } catch (_) {}
    try { window.dispatchEvent(new CustomEvent("az:app-resume", { detail: { reason: reason || "resume" } })); } catch (_) {}
  }
  window.azimuteForceGpsRefresh = azResumeForceGps;
  let azLastResumeAt = 0;
  function azOnMaybeResume(reason) {
    const n = Date.now();
    if (n - azLastResumeAt < 1200) return;
    azLastResumeAt = n;
    azResumeForceGps(reason);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) azOnMaybeResume("visibilitychange"); });
  document.addEventListener("resume", () => azOnMaybeResume("resume"), false);
  window.addEventListener("pageshow", () => azOnMaybeResume("pageshow"));
  window.addEventListener("focus", () => azOnMaybeResume("focus"));

  (function bindNativeBackgroundLocation() {
    const cap = window.Capacitor;
    const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
    if (!plug || typeof plug.startBackgroundLocation !== "function") return;
    try {
      plug.addListener("backgroundLocation", function (fix) {
        if (!fix || !Number.isFinite(fix.latitude) || !Number.isFinite(fix.longitude)) return;
        if (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.pushExternalFix === "function") {
          window.AzRuntime.gps.pushExternalFix({
            latitude: fix.latitude,
            longitude: fix.longitude,
            accuracy: fix.accuracy,
            speed: fix.speed,
            heading: fix.heading,
            altitude: fix.altitude,
            timestamp: fix.timestamp
          }, "native-bg");
        }
      });
    } catch (_) {}
    function startBg() {
      try { return Promise.resolve(plug.startBackgroundLocation({ intervalMs: 4000 })).catch(function () {}); } catch (_) { return Promise.resolve(); }
    }
    window.azimuteStartBackgroundLocation = startBg;
    window.azimuteStopBackgroundLocation = function () {
      try { return Promise.resolve(plug.stopBackgroundLocation()).catch(function () {}); } catch (_) { return Promise.resolve(); }
    };
    startBg();
  })();

  window.azimuteGeoInvalidate = function () {
    requestAnimationFrame(() => {
      safeMapResize();
      updateCalibratorReadout();
      recomputeQuadranteSectors(true);
    });
  };

  window.azimuteGeoSetPoints = function (pointsArray) {
    localPoints = Array.isArray(pointsArray) ? pointsArray : [];
    refreshAllMapMarkersLayer();
  };

  let locObsTimer = null;
  const locObserver = new MutationObserver((mutations) => {
    const hasRelevantMutation = mutations.some((m) => {
      const el = m.target && m.target.nodeType === 1 ? m.target : m.target && m.target.parentElement;
      if (!el) return true;
      if (el.closest && (el.closest("#hudHomeLiveDateTime") || el.closest("#hudLastSavedTimestamp"))) return false;
      return true;
    });
    if (!hasRelevantMutation) return;
    if (locObsTimer) return;
    locObsTimer = setTimeout(() => {
      locObsTimer = null;
      ensureQuadranteCardMounted();
      syncFromMainAzimuteGps(false);
      const synced = readSyncedStreetFromLocationCard();
      if (synced && synced !== cachedCurrentStreet) {
        cachedCurrentStreet = synced;
        recomputeQuadranteSectors(true);
      }
    }, 650);
  });
  const hudLocTarget = document.getElementById("hudCurrentStreet") || document.getElementById("azimuteLiveGpsHud") || document.body;
  locObserver.observe(hudLocTarget, { childList: true, subtree: true, characterData: true });

  if (document.getElementById("azGeoDrawerBody")?.classList.contains("is-open")) {
    map.resize();
  }
  if (window.AzRuntime && window.AzRuntime.events) {
    window.AzRuntime.events.emit("map:core_ready", { map: map });
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    if (typeof azimuteCurrentViewId !== "undefined" && azimuteCurrentViewId === "gps") {
      initAzimuteGeo();
    }
  });
} else if (typeof azimuteCurrentViewId !== "undefined" && azimuteCurrentViewId === "gps") {
  initAzimuteGeo();
}


