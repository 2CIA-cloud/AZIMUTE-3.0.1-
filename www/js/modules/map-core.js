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
if (window.__azimuteGeoInitialized) {
  if (window.azGeoMap && typeof window.azGeoMap.resize === "function") {
    window.azGeoMap.resize();
  }
  return;
}
  if (typeof maplibregl === "undefined") {
  let maplibreScript = document.getElementById("az-maplibre-loader");
  if (!maplibreScript) {
    maplibreScript = document.createElement("script");
    maplibreScript.id = "az-maplibre-loader";
    maplibreScript.src = "https://unpkg.com/maplibre-gl@4.7.1/dist/maplibre-gl.js";
    maplibreScript.onload = () => initAzimuteGeo();
    document.head.appendChild(maplibreScript);
  }
    return;
  }
  if (mapEl.dataset.azReady === "1") return;
  mapEl.dataset.azReady = "1";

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
    extra: { label: "Ponto", color: "#F2F0EA" }
  };

  let mapTheme = localStorage.getItem("az_geo_map_theme") || "light";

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
  const incursionBtn = document.getElementById("azGeoIncursionBtn");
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

  const incTelemetryEl = document.getElementById("azIncTelemetry");
  const incAltLabelEl = document.getElementById("azIncAltLabel");
  const incReliefCanvas = document.getElementById("azIncReliefCanvas");
  const incPinsListEl = document.getElementById("azIncPinsList");
  const incPinCountEl = document.getElementById("azIncPinCount");
  const incQuickPinBtn = document.getElementById("azIncQuickPinBtn");

  const terrainModal = document.getElementById("azTerrainModal");
  const terrainHeaderInfo = document.getElementById("azTerrainHeaderInfo");
  const terrainCenterAlt = document.getElementById("azTerrainCenterAlt");
  const canvas3d = document.getElementById("azTerrain3dCanvas");
  const canvasSide = document.getElementById("azTerrainSideCanvas");

  const radarHud = document.getElementById("azRadarHud");
  const radarExpandBtn = document.getElementById("azRadarExpandBtn");
  const radarNextStepEl = document.getElementById("azRadarNextStep");
  const radarCurrentViaEl = document.getElementById("azRadarCurrentVia");

  function getTacState() {
    return window.azTacState || (window.azTacState = {});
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

  function getTargetPixelRatio(mode) {
    if (mode === "high") return Math.min(window.devicePixelRatio || 1.75, 2.0);
    if (mode === "eco") return 1.0;
    return 1.25;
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

  const map = new maplibregl.Map({
    container: "azGeoMap",
    style: STYLE_URLS[mapTheme] || STYLE_URLS.dark,
    center: [-43.9386, -19.9191],
    zoom: 13,
    bearing: 0,
    pitch: 0,
    maxPitch: 65,
    antialias: false,
    fadeDuration: 0,
    refreshExpiredTiles: false,
    collectResourceTiming: false,
    cancelPendingTileRequestsWhileZooming: false,
    maxTileCacheSize: isMobileGpu ? 300 : 450,
    maxTileCacheZoomLevels: 6,
    pixelRatio: getTargetPixelRatio(mapQualityMode),
    dragRotate: true,
    touchZoomRotate: true,
    touchPitch: true,
    pitchWithRotate: true,
    attributionControl: false
  });
  window.azGeoMap = map;
  window.__azimuteGeoInitialized = true;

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
  map.on("error", (ev) => {
    if (_fallbackStyleApplied || isStyleReady(map)) return;
    if (ev && ev.error && /style|fetch|network|failed/i.test(String(ev.error.message || ev.error))) {
      _fallbackStyleApplied = true;
      try {
        map.setStyle({
          version: 8,
          sources: {},
          layers: [{ id: "az-offline-bg", type: "background", paint: { "background-color": "#16181D" } }]
        });
      } catch (_) {}
    }
  });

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
      const target3dPitch = isAdaptiveEcoActive(satOn) ? 48 : 56;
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
  map.on("movestart", () => {
    const satOn = Boolean(getTacState().satMode);
    if (isAdaptiveEcoActive(satOn) && map.getPitch() >= 20 && map.getLayer("az-3d-buildings")) {
      try { map.setLayoutProperty("az-3d-buildings", "visibility", "none"); } catch (_) {}
    }
  });
  map.on("moveend", () => {
    const satOn = Boolean(getTacState().satMode);
    if (map.getPitch() >= 20 && map.getLayer("az-3d-buildings")) {
      try { map.setLayoutProperty("az-3d-buildings", "visibility", "visible"); } catch (_) {}
    }
  });

  function safeMapResize() {
    if (!mapEl || mapEl.clientWidth <= 0 || mapEl.clientHeight <= 0) return;
    try { map.resize(); } catch (_) {}
  }

  function instantResizeMap() {
    requestAnimationFrame(safeMapResize);
  }

  if (typeof ResizeObserver !== "undefined") {
    const ro = new ResizeObserver(() => {
      safeMapResize();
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
        fadeDuration: 0,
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
  let stableHeading = 0;
  let hasAbsoluteCompass = false;
  let userTouchPauseUntil = 0;
  let lastMapBearingApplied = 0;

  let calOffsetPortrait = parseInt(localStorage.getItem("az_cal_offset_portrait") || "0", 10) || 0;
  let calOffsetLandscape = parseInt(localStorage.getItem("az_cal_offset_landscape") || "0", 10) || 0;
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
  let pinMarkers = [];
  let followGps = true;
  let preferHeadingUp = localStorage.getItem("az_geo_heading_up") !== "0";
  let headingUpMode = preferHeadingUp;
  let hasCompassReading = false;
  let pendingCenterRotateUntil = 0;
  let compassPriorityUntil = 0;
  let centerZoomFloorUntil = 0;
  let centerZoomFloorVal = 16.8;
  let firstGpsFix = true;
  let localPoints = [];

  let datasetPoints = {
    unidades: [],
    hospitais: [],
    bscs: [],
    deplans: []
  };
  let activeLayers = {
    unidades: localStorage.getItem("az_layer_unidades") !== "0",
    hospitais: localStorage.getItem("az_layer_hospitais") !== "0",
    bscs: localStorage.getItem("az_layer_bscs") !== "0",
    deplans: localStorage.getItem("az_layer_deplans") !== "0",
    relevo: localStorage.getItem("az_layer_relevo") === "1",
    housenumber: localStorage.getItem("az_layer_housenumber") !== "0"
  };

  const gpsKalmanFilter = (window.AzGpsFilter && typeof window.AzGpsFilter.createStationaryKalmanFilter === "function")
    ? window.AzGpsFilter.createStationaryKalmanFilter({ minMoveM: 5.0, minSpeedKmh: 1.2, highAccGateM: 20.0 })
    : null;

  let currentTravelMode = null;
  let currentDestination = null;
  let activeRouteDest = null;
  let activeRouteSteps = [];
  let activeRouteCoords = [];
  let isNavigationStarted = false;
  let lastRerouteTimestamp = 0;

  let arrowColor = localStorage.getItem("az_geo_arrow_color") || "#C5A869";
  let showElevation = localStorage.getItem("az_geo_elev_enabled") !== "0";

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

  let elevationGrid5x5 = null;
  let espectroAnimRunning = false;
  let espectroAnimPhase = 0;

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

  window.azimuteToggleIncursionMode = function (forceOpen) {
    const expanded = typeof forceOpen === "boolean" ? forceOpen : !document.body.classList.contains("az-map-expanded");
    document.body.classList.toggle("az-map-expanded", expanded);
    safeMapResize();
    recomputeQuadranteSectors(true);
    startEspectro3dLoop();
  };

  if (incursionBtn) {
    incursionBtn.addEventListener("click", () => {
      try { requestCompassPermissionIfNeeded(); } catch (_) {}
      window.azimuteToggleIncursionMode(true);
    });
  }

  [
    { id: "azIncEdgeFront", key: "front", label: "Frente" },
    { id: "azIncEdgeRear", key: "rear", label: "Retaguarda" },
    { id: "azIncEdgeLeft", key: "left", label: "Esquerda" },
    { id: "azIncEdgeRight", key: "right", label: "Direita" }
  ].forEach(({ id, key, label }) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener("click", () => {
      const st = cachedSectors[key];
      if (!st) return;
      userTouchPauseUntil = Date.now() + 3500;
      map.easeTo({ center: [st.lng, st.lat], zoom: 17.5, duration: 320 });
      new maplibregl.Popup({ offset: 12 })
        .setLngLat([st.lng, st.lat])
        .setHTML(buildPopupHtml(`${label}: ${st.name}`, `${Math.round(st.distKm * 1000)} m de distância`, st.lat, st.lng, null, null))
        .addTo(map);
    });
  });

  if (incQuickPinBtn) {
    incQuickPinBtn.addEventListener("click", () => {
      if (!lastPos) return;
      const idx = savedPins.length + 1;
      savedPins.push({
        id: "pin_" + Date.now(),
        title: `Ponto ${idx} (${cachedCurrentStreet.slice(0, 18)})`,
        note: "Marcado no Modo Incursão",
        color: "#C5A869",
        lat: lastPos[0],
        lng: lastPos[1]
      });
      persistPins();
      renderSavedPins();
      renderIncursionPinsList();
      if (navigator.vibrate) navigator.vibrate(35);
    });
  }

  function renderIncursionPinsList() {
    if (!incPinsListEl) return;
    if (incPinCountEl) incPinCountEl.textContent = String(savedPins.length);

    if (!savedPins.length) {
      incPinsListEl.innerHTML = `<div style="font-size:11px; color:#9E9A8F; text-align:center; padding:12px 4px;">Nenhum alfinete marcado</div>`;
      return;
    }

    const enriched = savedPins.map((p) => {
      const distM = lastPos ? Math.round(calcDistanceKm(lastPos[0], lastPos[1], p.lat, p.lng) * 1000) : null;
      return { ...p, distM };
    });

    enriched.sort((a, b) => (a.distM ?? 999999) - (b.distM ?? 999999));

    incPinsListEl.innerHTML = "";
    enriched.forEach((p) => {
      const row = document.createElement("div");
      row.className = "az-inc-pin-row";
      const distStr = p.distM === null ? "---" : p.distM < 1000 ? `${p.distM} m` : `${(p.distM / 1000).toFixed(1)} km`;
      row.innerHTML = `
        <span class="az-inc-pin-name"><span style="color:${p.color || "#C5A869"};">●</span> ${p.title}</span>
        <span class="az-inc-pin-dist">${distStr}</span>
      `;
      row.addEventListener("click", () => {
        userTouchPauseUntil = Date.now() + 4000;
        map.easeTo({ center: [p.lng, p.lat], zoom: 17.5, duration: 320 });
      });
      incPinsListEl.appendChild(row);
    });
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

  function getActiveCalibrationOffset() {
    return isLandscapeMode() ? calOffsetLandscape : calOffsetPortrait;
  }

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
      calRawDegEl.textContent = `${String(Math.round(rawCompassHeading)).padStart(3, "0")}°`;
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
      lockBadge.innerHTML = isHeadingManuallyLocked ? "<span>RUMO TRAVADO</span>" : "<span>RUMO LIVRE</span>";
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
      const baseSensor = normalizeAngle(rawCompassHeading + getNativeScreenAngle());
      const diffToCurrentMap = Math.round(shortestAngleDiff(baseSensor, getMapBearing()));
      setActiveCalibrationOffset(diffToCurrentMap);
      notifyCalibratorSaved();
    });
  }

  function pushSmoothedCompass(newDeg) {
    compassSamples.push(newDeg);
    if (compassSamples.length > 10) compassSamples.shift();
    let sinSum = 0;
    let cosSum = 0;
    compassSamples.forEach((d) => {
      const r = (d * Math.PI) / 180;
      sinSum += Math.sin(r);
      cosSum += Math.cos(r);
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

  function applyMapHeadingUp(headingDeg, forceInstant) {
    if (!forceInstant && (Date.now() < userTouchPauseUntil || Date.now() < handlingFreezeUntil || isHeadingManuallyLocked)) {
      return;
    }
    const clean = normalizeAngle(headingDeg);
    const diffFromLast = Math.abs(shortestAngleDiff(lastMapBearingApplied, clean));
    if (!forceInstant && diffFromLast < 14) return;

    lastMapBearingApplied = clean;
    const camTgt = getTacState().cameraFocusTarget;
    const shouldKeepOpCenter = (followGps || camTgt === "operator") && camTgt !== "drone" && lastPos && Date.now() >= userTouchPauseUntil;
    if (forceInstant) {
      map.stop();
      map.setBearing(clean, { azInternalRotate: true });
    } else {
      const easeRot = {
        bearing: clean,
        duration: 420,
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
    const recentlyMoved = Date.now() - lastMoveTimestamp < 2500 && computedGpsCourse !== null;
    const recentSpeed = Date.now() - lastGpsSpeedTimestamp < 4500;
    const hasSpeed =
      recentSpeed &&
      lastSpeed >= 1.2 &&
      (computedGpsCourse !== null || (typeof lastGpsHeading === "number" && !Number.isNaN(lastGpsHeading)));
    return recentlyMoved || hasSpeed;
  }

  function getTargetHeading(preferCompassOnFoot) {
    const compassVal = normalizeAngle(rawCompassHeading + getNativeScreenAngle() + getActiveCalibrationOffset());
    if ((preferCompassOnFoot || Date.now() < compassPriorityUntil) && hasCompassReading && lastSpeed < 2.8) {
      return compassVal;
    }
    if (isMovingCourseActive()) {
      if (typeof lastGpsHeading === "number" && !Number.isNaN(lastGpsHeading) && lastSpeed >= 1.4) {
        return normalizeAngle(lastGpsHeading);
      }
      if (computedGpsCourse !== null) {
        return normalizeAngle(computedGpsCourse);
      }
    }
    return compassVal;
  }

  function refreshStabilizedHeading(forceSnap) {
    if (!forceSnap && (isHeadingManuallyLocked || Date.now() < handlingFreezeUntil)) {
      updateCalibratorReadout();
      return;
    }

    const moving = isMovingCourseActive();
    const target = getTargetHeading();
    const diff = shortestAngleDiff(stableHeading, target);
    const deadzone = moving ? 3 : 4;

    if (forceSnap || Math.abs(diff) >= deadzone) {
      const factor = forceSnap ? 1 : moving ? 0.55 : 0.4;
      stableHeading = normalizeAngle(stableHeading + diff * factor);
      if (headingUpMode) {
        applyMapHeadingUp(stableHeading, !!forceSnap);
      }
      updateDirectionalIcons(!!forceSnap);
    }
    updateCalibratorReadout();
  }

  function handleScreenOrientationChange() {
    compassSamples = [];
    handlingFreezeUntil = Date.now() + 1800;
    updateCalibratorReadout();
    instantResizeMap();
    setTimeout(() => {
      instantResizeMap();
      if (Date.now() >= handlingFreezeUntil) {
        refreshStabilizedHeading(true);
      }
    }, 1850);
  }
  window.addEventListener("orientationchange", handleScreenOrientationChange);
  if (window.screen && window.screen.orientation && typeof window.screen.orientation.addEventListener === "function") {
    window.screen.orientation.addEventListener("change", handleScreenOrientationChange);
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

  function createFluidGpsMarker(lng, lat) {
    gpsArrowEl = document.createElement("div");
    gpsArrowEl.className = "az-smooth-marker";
    gpsArrowEl.style.cursor = "pointer";
    gpsArrowEl.style.pointerEvents = "auto";
    gpsArrowEl.title = "Toque para mudar seu status";
    gpsArrowEl.innerHTML = `
      <div class="az-smooth-pulse"></div>
      <div class="az-smooth-pulse is-r2"></div>
      <svg class="az-smooth-svg" width="30" height="30" viewBox="0 0 32 32">
        <polygon points="16,2 27,28 16,22 5,28" fill="${arrowColor}" stroke="#0D0D0D" stroke-width="2" stroke-linejoin="round"/>
      </svg>
      <div class="az-self-status-badge" id="azSelfStatusMapBadge" style="display:none;"></div>
    `;
    gpsPulseEl = gpsArrowEl.querySelector(".az-smooth-pulse");
    gpsPulseEl2 = gpsArrowEl.querySelector(".az-smooth-pulse.is-r2");
    gpsArrowSvg = gpsArrowEl.querySelector(".az-smooth-svg");
    gpsArrowPoly = gpsArrowEl.querySelector("polygon");
    applyPulseVisualColor(arrowColor);

    gpsArrowEl.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (typeof window.azOpenMyStatusModal === "function") window.azOpenMyStatusModal();
    });

    gpsMarker = new maplibregl.Marker({ element: gpsArrowEl, anchor: "center" })
      .setLngLat([lng, lat])
      .addTo(map);
  }

  window.azUpdateSelfStatusBadge = function (label, colHex) {
    const b = document.getElementById("azSelfStatusMapBadge");
    if (!b) return;
    if (!label || label === "EM PATRULHA") {
      b.style.display = "none";
      b.textContent = "";
      return;
    }
    b.textContent = label;
    b.style.borderColor = colHex || "#C5A869";
    b.style.display = "inline-block";
  };

  window.azimuteApplyMyArrowColor = function (hex) {
    if (!hex) return;
    arrowColor = hex;
    try { localStorage.setItem("az_geo_arrow_color", hex); } catch (_) {}
    if (gpsArrowPoly) gpsArrowPoly.setAttribute("fill", hex);
    if (radarArrowSvg) radarArrowSvg.setAttribute("fill", hex);
    applyPulseVisualColor(hex);
  };
  (function syncInitialGroupColor() {
    const tacMap = { azul: "#3B82F6", verde: "#22C55E", laranja: "#F97316", ciano: "#06B6D4", roxo: "#C084FC", amarelo: "#EAB308", safira: "#6366F1", branco: "#F8FAFC" };
    const explicitArrow = localStorage.getItem("az_geo_arrow_color");
    const cid = localStorage.getItem("az_tac_my_color") || (!explicitArrow ? "azul" : null);
    if (!explicitArrow && cid && tacMap[cid]) {
      window.azimuteApplyMyArrowColor(tacMap[cid]);
    } else if (cid && localStorage.getItem("az_tac_my_color") && tacMap[cid]) {
      window.azimuteApplyMyArrowColor(tacMap[cid]);
    }
  })();

  let _lastRenderedMarkerLat = null;
  let _lastRenderedMarkerLng = null;
  function startFluidMarkerLoop() {
    if (animLoopRunning) return;
    animLoopRunning = true;

    function tick(now) {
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
        const targetVisual = normalizeAngle(stableHeading - getMapBearing());
        const diff = shortestAngleDiff(animVisualAngle, targetVisual);
        if (Math.abs(diff) > 0.5) {
          animVisualAngle = normalizeAngle(animVisualAngle + diff * 0.22);
          gpsArrowSvg.style.transform = `rotate(${animVisualAngle.toFixed(1)}deg)`;
          needsAnotherFrame = true;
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
          ? Math.min(1250, Math.max(380, Math.round(lastFixIntervalMs * 1.06)))
          : (distKm > 0.03 ? 650 : 480);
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
    if (gpsArrowSvg) startFluidMarkerLoop();

    if (gpsArrowPoly) {
      gpsArrowPoly.setAttribute("fill", arrowColor);
    }
    applyPulseVisualColor(arrowColor);
    if (radarArrowSvg) {
      radarArrowSvg.setAttribute("fill", arrowColor);
    }
    if (radarMap && radarMap.isStyleLoaded()) {
      radarMap.setBearing(deg);
    }

    if (incTelemetryEl) {
      const gpsTxt = typeof lastAccuracy === "number" ? `GPS ±${Math.round(lastAccuracy)}m` : "GPS ATIVO";
      incTelemetryEl.textContent = `${String(Math.round(refDeg)).padStart(3, "0")}° • ${gpsTxt}`;
    }

    if (terrainHeaderInfo) {
      const srcTag = isMovingCourseActive() ? "GPS RUMO" : hasAbsoluteCompass ? "BÚSSOLA" : "MAPA";
      terrainHeaderInfo.textContent = `ESPECTRO • ALTIMETRIA ${String(Math.round(refDeg)).padStart(3, "0")}° (${srcTag})`;
    }

    recomputeQuadranteSectors(!!forceQuad);
  }

  function ensureSatelliteAnd3dLayers(targetMap, isSat) {
    if (!isStyleReady(targetMap)) return;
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
              "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
            ],
            tileSize: 256,
            maxzoom: mapQualityMode === "eco" ? 17 : 18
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
        targetMap.addLayer({
          id: lineId,
          type: "line",
          source: srcId,
          layout: { "line-join": "round", "line-cap": "round" },
          paint: {
            "line-color": "#C5A869",
            "line-width": lineWidth,
            "line-opacity": 1
          }
        });
      }
      try {
        if (outlineId && targetMap.getLayer(outlineId)) targetMap.moveLayer(outlineId);
        if (targetMap.getLayer(lineId)) targetMap.moveLayer(lineId);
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
        if (!m.getSource("az-dem-src")) {
          m.addSource("az-dem-src", {
            type: "raster-dem",
            tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
            encoding: "terrarium",
            tileSize: 256,
            maxzoom: 15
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
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 11, 5.5, 16, 8.5],
            "circle-color": ["get", "color"],
            "circle-stroke-color": "#0D0D0D",
            "circle-stroke-width": 2
          }
        });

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

    if (ensureRouteLayers(map, "az-route-src", "az-route-outline", "az-route-line", 9)) {
      map.getSource("az-route-src").setData(geojson);
    } else {
      map.once("idle", updateRouteSources);
    }

    if (radarMap) {
      if (ensureRouteLayers(radarMap, "az-radar-route-src", null, "az-radar-route-line", 6)) {
        radarMap.getSource("az-radar-route-src").setData(geojson);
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
      if (t && t.satMode && typeof applySatelliteLayer === "function") applySatelliteLayer(map, true);
      if (t && Array.isArray(t.bloodhoundList) && t.bloodhoundList.length > 0 && typeof window.azimuteRefreshK9Routes === "function") {
        window.azimuteRefreshK9Routes();
      }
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
    if (typeof showToast === "function") {
      showToast(next === "dark" ? "Modo Escuro do Mapa ATIVADO" : "Modo Claro do Mapa ATIVADO", 2000);
    }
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
    const buckets = { unidades: [], hospitais: [], bscs: [], deplans: [] };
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
    ["unidades", "hospitais", "bscs", "deplans"].forEach((cat) => {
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
    ["unidades", "hospitais", "bscs", "deplans"].forEach((cat) => {
      if (buckets[cat] && buckets[cat].length) {
        datasetPoints[cat] = dedupeLayerPoints([...datasetPoints[cat], ...buckets[cat]]);
      }
    });
  }

  async function loadRepositoryGeoDatasets() {
    const sources = [
      { file: "dados.json", cat: "unidades" },
      { file: "unidades_1bpm.json", cat: "unidades" },
      { file: "batalhao_22.json", cat: "unidades" },
      { file: "hospitais.json", cat: "hospitais" },
      { file: "hospitais_1bpm.json", cat: "hospitais" },
      { file: "saude.json", cat: "hospitais" },
      { file: "bsc.json", cat: "bscs" },
      { file: "bsc_1bpm.json", cat: "bscs" },
      { file: "deplan.json", cat: "deplans" },
      { file: "deplan_1bpm.json", cat: "deplans" },
      { file: "apoio.json", cat: "deplans" }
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
    if (state === "searching") {
      badge.className = "az-quad-inline-hint az-quad-searching";
      badge.innerHTML = `<span class="az-quad-pulse-dot"></span><span>${text || "Buscando..."}</span>`;
    } else if (state === "error") {
      badge.className = "az-quad-inline-hint az-quad-searching";
      badge.innerHTML = `<span class="az-quad-pulse-dot" style="background:#F87171;"></span><span>${text || "Reconectando..."}</span>`;
    } else {
      badge.className = "az-quad-inline-hint";
      badge.textContent = text || "PRONTO";
    }
  }

  function ensureQuadranteCardMounted() {
    if (document.getElementById("azQuadInlineCard")) return;

    const card = document.createElement("div");
    card.id = "azQuadInlineCard";
    card.className = "az-quad-inline-card";
    card.title = "Toque para abrir ESPECTRO (malha altimetrica 3D das vias)";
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

    card.addEventListener("click", (e) => {
      if (e.target && e.target.closest("#azOrbeRecenterBtn")) return;
      window.azimuteToggleTerrainModal(true);
    });

    const hudStreetEl = document.getElementById("hudCurrentStreet");
    if (hudStreetEl) {
      const innerCard = hudStreetEl.closest(".rounded-xl");
      if (innerCard) {
        const btnGrid = innerCard.querySelector(".grid");
        if (btnGrid) {
          innerCard.insertBefore(card, btnGrid);
        } else {
          innerCard.appendChild(card);
        }
        bindOrbeRecenterButton();
        drawOrbeVectorAndRing();
        return;
      }
    }

    const geoModule = document.getElementById("az-geo-module");
    if (geoModule && geoModule.parentElement) {
      geoModule.parentElement.insertBefore(card, geoModule);
    }
    bindOrbeRecenterButton();
    drawOrbeVectorAndRing();
  }

  let orbePingWaveRadius = 0;
  let orbePingAnimId = null;

  function triggerOrbeSonarAnimation() {
    orbePingWaveRadius = 8;
    if (orbePingAnimId) cancelAnimationFrame(orbePingAnimId);
    function step() {
      orbePingWaveRadius += 3.2;
      drawOrbeVectorAndRing();
      if (orbePingWaveRadius < 110) {
        orbePingAnimId = requestAnimationFrame(step);
      } else {
        orbePingWaveRadius = 0;
        drawOrbeVectorAndRing();
      }
    }
    orbePingAnimId = requestAnimationFrame(step);
  }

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
        rawCompassHeading = normalizeAngle(rtCompass.rawDeg);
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
          const targetBearing = (hasCompassReading || isMovingCourseActive())
            ? getTargetHeading(true)
            : stableHeading;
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
    if (followBtn) {
      followBtn.textContent = followGps ? "Ativado" : "Desativado";
      followBtn.classList.toggle("active", followGps);
      followBtn.classList.toggle("subtle", !followGps);
    }
  }

  function setHeadingUpState(enabled, resetNorth) {
    headingUpMode = !!enabled;
    if (headingUpBtn) {
      const uiOn = preferHeadingUp;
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
          <button type="button" onclick="window.azimuteSetTravelMode && window.azimuteSetTravelMode('pe')">A PÉ</button>
          <button type="button" onclick="window.azimuteSetTravelMode && window.azimuteSetTravelMode('carro')">CARRO</button>
          <button type="button" class="primary-route" onclick="window.azimuteGeoRouteTo(${lat}, ${lng}, '${safeTitle}', false)">GERAR ROTA</button>
          ${!pinId ? `<button type="button" class="danger" onclick="window.azimuteClearDestinationAndRoute()">Remover Chegada</button>` : ""}
          ${saveBtnHtml}
          <a href="${gmaps}" target="_blank" rel="noopener">Maps</a>
          <a href="${waze}" target="_blank" rel="noopener">Waze</a>
          ${delBtnHtml}
        </div>
      </div>
    `;
  }

  window.azimuteGeoShowDest = showDestinationOnMap;
  function showDestinationOnMap(title, subtitle, lat, lng) {
    firstGpsFix = false;
    isNavigationStarted = false;
    setFollowState(false);
    setHeadingUpState(false);
    clearCityHighlight();
    hideSearchResults();

    currentDestination = { title, subtitle, lat, lng };
    activeRouteDest = null;
    activeRouteSteps = [];
    activeRouteCoords = [];
    isNavigationStarted = false;
    updateRouteSources();
    if (routeBox) routeBox.classList.add("is-open");
    if (startNavBtn) {
      startNavBtn.disabled = true;
      startNavBtn.style.display = "none";
    }
    if (routeNowBtn) routeNowBtn.disabled = !currentTravelMode;
    if (statusEl) {
      statusEl.textContent = currentTravelMode
        ? "Modal " + (currentTravelMode === "pe" ? "A PE" : currentTravelMode === "moto" ? "MOTO" : "CARRO") + " ativo. Toque em GERAR ROTA."
        : "Selecione A PE ou CARRO e toque em GERAR ROTA.";
    }

    if (destMarker) destMarker.remove();
    const popup = new maplibregl.Popup({ offset: 25 }).setHTML(
      buildPopupHtml(title, subtitle, lat, lng, null, null)
    );
    destMarker = new maplibregl.Marker({ color: "#C5A869" })
      .setLngLat([lng, lat])
      .setPopup(popup)
      .addTo(map);

    map.resize();

    if (lastPos) {
      const km = calcDistanceKm(lastPos[0], lastPos[1], lat, lng).toFixed(1);
      const bounds = new maplibregl.LngLatBounds();
      bounds.extend([lastPos[1], lastPos[0]]);
      bounds.extend([lng, lat]);
      map.fitBounds(bounds, { padding: 50, maxZoom: 16 });
      targetEl.innerHTML = `Destino: <strong>${title} (${km} km)</strong>`;
      statusEl.textContent = "Toque em Traçar Rota ou Iniciar";
    } else {
      map.flyTo({ center: [lng, lat], zoom: 16 });
      targetEl.innerHTML = `Destino: <strong>${title}</strong>`;
      statusEl.textContent = "Destino localizado";
    }

    destMarker.togglePopup();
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
  map.on("touchstart", () => { pauseAutoFollow(6000); document.body.classList.add("az-map-interacting"); });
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
  map.on("touchend", () => { pauseAutoFollow(4000); document.body.classList.remove("az-map-interacting"); });
  map.on("touchcancel", () => { document.body.classList.remove("az-map-interacting"); });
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
    document.body.classList.remove("az-map-interacting");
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
      setFollowState(true);
      tState.droneFollowCamera = false;
    } else if (next === "drone") {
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

  if (cfgToggleBtn && cfgBox) {
    cfgToggleBtn.addEventListener("click", () => {
      const open = cfgBox.classList.toggle("is-open");
      cfgToggleBtn.classList.toggle("active", open);
      cfgToggleBtn.classList.toggle("subtle", !open);
      if (open) updateCalibratorReadout();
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
        window.azimuteSetTravelMode(btn.getAttribute("data-mode"));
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
    setHeadingUpState(true);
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
    if (tbtMetaEl) tbtMetaEl.textContent = `${routePct}% • ${remMin} min • ${remDistStr}`;
    if (radarNextStepEl) radarNextStepEl.textContent = nextLabel;
    if (radarCurrentViaEl) radarCurrentViaEl.textContent = syncedVia;
  }

  window.azimuteUpdateRadarHudVisibility = function () {
    if (!radarHud) return;
    const drawerOpen = document.getElementById("azGeoDrawerBody")?.classList.contains("is-open");
    const incOpen = false;
    const shouldShow = (isNavigationStarted || !!activeRouteDest) && !drawerOpen && !incOpen;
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
      activeRouteDest = null;
      activeRouteSteps = [];
      activeRouteCoords = [];
      isNavigationStarted = false;
      updateRouteSources();
      map.easeTo({
        pitch: 0,
        bearing: 0,
        zoom: 16,
        padding: { top: 0, bottom: 0, left: 0, right: 0 },
        duration: 300
      });
      if (recenterNavBtn) recenterNavBtn.style.display = "none";
    const brCard = document.getElementById("azRouteBriefingCard");
    if (brCard) brCard.style.display = "none";
      if (tbtBar) tbtBar.classList.remove("is-active");
      if (typeof window._azClearTacRouteOnly === "function") window._azClearTacRouteOnly();
      if (startNavBtn) {
        startNavBtn.disabled = true;
        startNavBtn.style.display = "none";
      }
      window.azimuteUpdateRadarHudVisibility();
      statusEl.textContent = "Rota encerrada";
      drawOrbeVectorAndRing();
    });
  }

  async function fetchOsrmRoute(origLat, origLng, destLat, destLng, isWalking) {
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
        const timer = setTimeout(() => ctrl.abort(), 8000);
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

  window.azimuteRouteToMission = async function (destLat, destLng, destName, autoStartNav) {
    if (!currentTravelMode && typeof window.azimuteSetTravelMode === "function") {
      window.azimuteSetTravelMode("carro");
    }
    if (typeof window.showView === "function") {
      try { window.showView("gps"); } catch (_) {}
    }
    return window.azimuteGeoRouteTo(destLat, destLng, destName, Boolean(autoStartNav));
  };

  window.azimuteGeoRouteTo = async function (destLat, destLng, destName, autoStartNav) {
    if (!currentTravelMode) {
      currentDestination = { title: destName || "Destino", subtitle: "", lat: destLat, lng: destLng };
      if (targetEl) targetEl.innerHTML = `Destino: <strong>${currentDestination.title}</strong>`;
      if (routeBox) routeBox.classList.add("is-open");
      if (routeNowBtn) routeNowBtn.disabled = true;
      if (startNavBtn) {
        startNavBtn.disabled = true;
        startNavBtn.style.display = "none";
      }
      if (statusEl) statusEl.textContent = "Selecione A PE ou CARRO antes de GERAR ROTA";
      return;
    }
    if (!lastPos) {
      syncFromMainAzimuteGps(false);
    }
    if (!lastPos) {
      statusEl.textContent = "Aguardando sua posicao GPS para tracar rota...";
      return;
    }

    activeRouteDest = { lat: destLat, lng: destLng, name: destName };
    if (routeBox) routeBox.classList.add("is-open");
    if (startNavBtn) {
      startNavBtn.disabled = true;
      startNavBtn.style.display = "none";
    }
    statusEl.textContent = "Calculando rota (" + currentTravelMode + ")...";

    const [origLat, origLng] = lastPos;
    const isWalking = currentTravelMode === "pe";
    const route = await fetchOsrmRoute(origLat, origLng, destLat, destLng, isWalking);

    if (!route || !route.geometry || !Array.isArray(route.geometry.coordinates)) {
      activeRouteDest = null;
      activeRouteCoords = [];
      activeRouteSteps = [];
      updateRouteSources();
      if (startNavBtn) {
        startNavBtn.disabled = true;
        startNavBtn.style.display = "none";
      }
      statusEl.textContent = "Nao foi possivel calcular a rota (verifique conexao)";
      return;
    }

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
    const modeLabel = currentTravelMode === "pe" ? "A pe" : currentTravelMode === "moto" ? "Moto" : "Carro";

    targetEl.innerHTML = `Destino: <strong>${destName} [${modeLabel}: ${km} km / ${min} min]</strong>`;
    if (typeof window.azimuteBuildRouteBriefing === "function") {
      window.azimuteBuildRouteBriefing(destLat, destLng, destName, km, min);
    }

    if (startNavBtn) {
      startNavBtn.disabled = false;
      startNavBtn.style.display = "inline-flex";
      startNavBtn.innerHTML = `<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><polygon points="5,3 20,12 5,21"/></svg><span>INICIAR ROTA</span>`;
    }

    if (autoStartNav) {
      window.azimuteStartActiveNavigation();
    } else {
      isNavigationStarted = false;
      setFollowState(false);
      setHeadingUpState(false);
      const bounds = new maplibregl.LngLatBounds();
      activeRouteCoords.forEach(([lat, lng]) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, { padding: 48, pitch: 0, maxZoom: 16 });
      if (recenterNavBtn) recenterNavBtn.style.display = "none";
    const brCard = document.getElementById("azRouteBriefingCard");
    if (brCard) brCard.style.display = "none";
    if (tbtBar) tbtBar.classList.add("is-active");
      updateTurnByTurnProgress();
      window.azimuteUpdateRadarHudVisibility();
      statusEl.textContent = `Rota pronta (${km} km • ~${min} min). Toque em INICIAR ROTA.`;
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
        localStorage.setItem("az_geo_arrow_color", arrowColor);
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
      setHeadingUpState(preferHeadingUp, !preferHeadingUp ? false : undefined);
      if (headingUpMode) refreshStabilizedHeading(true);
    });
  }

  if (followBtn) {
    followBtn.addEventListener("click", () => {
      setFollowState(!followGps);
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
            new maplibregl.Popup({ offset: 14 })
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
        .map((pin) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: [pin.lng, pin.lat] },
          properties: {
            id: pin.id || "",
            title: pin.title || "Alfinete",
            note: pin.note || "",
            color: pin.color || "#C5A869",
            lat: pin.lat,
            lng: pin.lng
          }
        }));
      const src = map.getSource("az-saved-pins-src");
      if (src) src.setData({ type: "FeatureCollection", features });
    }

    renderIncursionPinsList();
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

  map.on("click", (e) => {
    if (!pinDropMode) return;
    pinDropMode = false;
    if (addPinBtn) {
      addPinBtn.classList.remove("active");
      addPinBtn.classList.add("subtle");
    }
    window.azimuteOpenPinForm(e.lngLat.lat, e.lngLat.lng, "");
  });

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
    if (typeof window.azClearGeoSearchGeometry === "function") {
      window.azClearGeoSearchGeometry();
    }
    if (destMarker) {
      destMarker.remove();
      destMarker = null;
    }
    hideSearchResults();
    if (searchInput) searchInput.value = "";
    currentDestination = null;
    activeRouteDest = null;
    activeRouteSteps = [];
    activeRouteCoords = [];
    isNavigationStarted = false;
    updateRouteSources();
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
    if (routeBox) routeBox.classList.remove("is-open");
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
      try {
        const q = `[out:json][timeout:6];way(around:${gsRadiusM},${gsCenter.lat},${gsCenter.lng})["highway"]["name"];out tags;`;
        const res = await fetch("https://overpass-api.de/api/interpreter", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
          body: "data=" + encodeURIComponent(q)
        });
        if (res.ok) {
          const data = await res.json();
          (data.elements || []).forEach(function (el) {
            if (el.tags && el.tags.name) streets.add(el.tags.name);
          });
        }
      } catch (_) {}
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
    if (map && map.getSource && map.getSource("az-search-geom-src")) {
      map.getSource("az-search-geom-src").setData({ type: "FeatureCollection", features: [] });
    }
  };

  window.azShowGeoSearchGeometry = async function (opt) {
    if (!opt) return;
    window.azClearGeoSearchGeometry();
    let g = opt.geojson || null;
    if (!g || g.type === "Point") {
      try {
        _geoSearchGeomAbort = new AbortController();
        const qStr = [opt.title, opt.subtitle, "Minas Gerais, Brasil"].filter(Boolean).join(", ");
        const url = `https://nominatim.openstreetmap.org/search?format=json&polygon_geojson=1&limit=5&countrycodes=br&q=${encodeURIComponent(qStr)}`;
        const res = await fetch(url, { signal: _geoSearchGeomAbort.signal });
        if (res.ok) {
          const arr = await res.json();
          const hit = Array.isArray(arr) ? arr.find((it) => it && it.geojson && it.geojson.type !== "Point") : null;
          if (hit) g = hit.geojson;
        }
        if ((!g || g.type === "Point") && Number.isFinite(opt.lat) && Number.isFinite(opt.lng) && opt.title) {
          const safeRoad = String(opt.title).split(",")[0].replace(/"/g, "").trim();
          if (safeRoad.length >= 3) {
            const ovQ = `[out:json][timeout:6];way(around:900,${opt.lat},${opt.lng})["name"~"${safeRoad}",i];out geom;`;
            const ovRes = await fetch("https://overpass-api.de/api/interpreter", {
              method: "POST",
              headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
              body: "data=" + encodeURIComponent(ovQ),
              signal: _geoSearchGeomAbort.signal
            });
            if (ovRes.ok) {
              const ovJson = await ovRes.json();
              const lines = (ovJson && Array.isArray(ovJson.elements) ? ovJson.elements : [])
                .filter((el) => Array.isArray(el.geometry) && el.geometry.length >= 2)
                .map((el) => el.geometry.map((pt) => [pt.lon, pt.lat]));
              if (lines.length === 1) g = { type: "LineString", coordinates: lines[0] };
              else if (lines.length > 1) g = { type: "MultiLineString", coordinates: lines };
            }
          }
        }
      } catch (_) {}
    }
    if (!g || g.type === "Point" || !map) return;
    const drawGeom = function () {
      if (!ensureGeoSearchHighlightLayers(map)) {
        map.once("idle", drawGeom);
        return;
      }
      map.getSource("az-search-geom-src").setData({
        type: "FeatureCollection",
        features: [{ type: "Feature", geometry: g, properties: { title: opt.title || "" } }]
      });
      try {
        const b = new maplibregl.LngLatBounds();
        const walkCoords = function (c) {
          if (Array.isArray(c) && typeof c[0] === "number" && typeof c[1] === "number") b.extend(c);
          else if (Array.isArray(c)) c.forEach(walkCoords);
        };
        walkCoords(g.coordinates);
        if (!b.isEmpty()) map.fitBounds(b, { padding: 52, maxZoom: 17.2, duration: 450 });
      } catch (_) {}
    };
    drawGeom();
  };

  function formatPhotonItem(feat, fallbackQuery) {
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
    const road = addr.road || addr.pedestrian || addr.footway || addr.path || item.name || fallbackQuery;
    const number = addr.house_number ? `, ${addr.house_number}` : "";
    const title = `${road}${number}`;

    const bairro = addr.suburb || addr.neighbourhood || addr.quarter || addr.residential || "";
    const cidade = addr.city || addr.town || addr.municipality || "";
    const parts = [bairro, cidade].filter(Boolean);
    const subtitle = parts.length ? parts.join(" — ") : (item.display_name || "");

    return {
      title,
      subtitle,
      lat: parseFloat(item.lat),
      lng: parseFloat(item.lon),
      geojson: item.geojson || null,
      osmCategory: item.category || item.class || "",
      osmType: item.type || ""
    };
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
        if (typeof window.azShowGeoSearchGeometry === "function") {
          window.azShowGeoSearchGeometry(opt);
        }
      });
      searchResultsEl.appendChild(btn);
    });

    searchResultsEl.classList.add("is-open");
    statusEl.textContent = `Ordenado por proximidade (${options.length} encontrados)`;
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

      options.sort((a, b) => (a.sortKey ?? 9999) - (b.sortKey ?? 9999));
      if (searchResultsEl && searchResultsEl.classList.contains("is-open")) {
        renderSearchOptions(options);
      }
    } catch (e) {}
  }

  async function runSearch() {
    const q = (searchInput.value || "").trim();
    if (!q) return;

    statusEl.textContent = "Buscando opcoes proximas...";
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
            subtitle: `[${tag}] ${p.subtitle || ""}`.trim(),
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
          subtitle: p.subtitle || "Ponto AZIMUTE",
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

    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${refLat.toFixed(4)}&lon=${refLng.toFixed(4)}&limit=8`;
    const fullQuery = qNorm.includes("minas gerais") || qNorm.includes(" mg") ? q : `${q}, Minas Gerais, Brasil`;
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&polygon_geojson=1&limit=8&countrycodes=br&viewbox=-44.55,-19.45,-43.45,-20.30&q=${encodeURIComponent(fullQuery)}`;

    const settled = await Promise.allSettled([
      fetchWithTimeout(photonUrl),
      fetchWithTimeout(nomUrl, { headers: { "Accept-Language": "pt-BR" } })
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

    if (!rawOptions.length && !qNorm.includes("belo horizonte") && !qNorm.includes("mg")) {
      try {
        const fbData = await fetchWithTimeout(`https://photon.komoot.io/api/?q=${encodeURIComponent(q + " Belo Horizonte MG")}&lat=${refLat.toFixed(4)}&lon=${refLng.toFixed(4)}&limit=6`);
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

    const options = dedupeGeoSearchOptions(rawOptions);
    if (!options.length) {
      statusEl.textContent = "Endereco nao encontrado";
      return;
    }

    options.forEach((opt) => {
      const lineKm = calcDistanceKm(refLat, refLng, opt.lat, opt.lng);
      opt.sortKey = lineKm;
      if (lastPos) {
        opt.estKm = lineKm * 1.25;
        opt.estMin = (opt.estKm / 30) * 60;
      }
    });
    options.sort((a, b) => a.sortKey - b.sortKey);

    if (options.length === 1) {
      showDestinationOnMap(options[0].title, options[0].subtitle, options[0].lat, options[0].lng);
      if (typeof window.azShowGeoSearchGeometry === "function") {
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

  let compassListening = false;
  let lastOrientationTickMs = 0;
  function handleOrientationEvent(e, isAbsolute) {
    const nowMs = performance.now();
    if (nowMs - lastOrientationTickMs < 55) return;

    let incomingHeading = null;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      hasAbsoluteCompass = true;
      incomingHeading = normalizeAngle(e.webkitCompassHeading);
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      if (!isAbsolute && e.absolute !== true && hasAbsoluteCompass) {
        return;
      }
      if (isAbsolute || e.absolute === true) {
        hasAbsoluteCompass = true;
      }
      incomingHeading = normalizeAngle(360 - e.alpha);
    } else {
      return;
    }

    lastOrientationTickMs = nowMs;
    hasCompassReading = true;
    const prevRaw = rawCompassHeading;
    rawCompassHeading = pushSmoothedCompass(incomingHeading);
    if (pendingCenterRotateUntil > Date.now()) {
      pendingCenterRotateUntil = 0;
      headingUpMode = true;
      stableHeading = getTargetHeading();
      applyMapHeadingUp(stableHeading, false);
      updateDirectionalIcons(true);
    } else if (Math.abs(shortestAngleDiff(prevRaw, rawCompassHeading)) >= 3) {
      refreshStabilizedHeading(false);
    }
  }

  let compassUnsub = null;
  function startCompassListeners() {
    if (compassListening) return;
    compassListening = true;
    if (window.AzRuntime && window.AzRuntime.compass) {
      compassUnsub = window.AzRuntime.compass.subscribe((data) => {
        if (!data || typeof data.rawDeg !== "number") return;
        hasAbsoluteCompass = Boolean(data.isAbsolute);
        lastOrientationTickMs = performance.now();
        hasCompassReading = true;
        const prevRaw = rawCompassHeading;
        rawCompassHeading = pushSmoothedCompass(data.rawDeg);
        if (pendingCenterRotateUntil > Date.now()) {
          pendingCenterRotateUntil = 0;
          headingUpMode = true;
          stableHeading = getTargetHeading();
          applyMapHeadingUp(stableHeading, false);
          updateDirectionalIcons(true);
        } else if (Math.abs(shortestAngleDiff(prevRaw, rawCompassHeading)) >= 3) {
          refreshStabilizedHeading(false);
        }
      });
      window.AzRuntime.compass.start();
      return;
    }
    window.addEventListener("deviceorientationabsolute", (e) => handleOrientationEvent(e, true), true);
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

  function extractStreetsFromMapLibre(lat, lng) {
    if (!map || !map.isStyleLoaded()) return { list: [], segments: [] };
    try {
      const features = map.queryRenderedFeatures();
      const byName = new Map();
      const segments = [];

      for (let i = 0; i < features.length; i++) {
        const f = features[i];
        const srcLayer = (f.sourceLayer || "").toLowerCase();
        if (!srcLayer.includes("transport")) continue;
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

  async function enrichStreetsAndGridElevation(centerLat, centerLng, streetsList) {
    const sample = streetsList.slice(0, 8);
    const cosLat = Math.cos((centerLat * Math.PI) / 180);
    const stepDegLat = 0.065 / 111.32;
    const stepDegLng = 0.065 / (111.32 * cosLat);

    const gridCoords = [];
    for (let r = -2; r <= 2; r++) {
      for (let c = -2; c <= 2; c++) {
        gridCoords.push({
          lat: centerLat - r * stepDegLat,
          lng: centerLng + c * stepDegLng
        });
      }
    }

    const allPts = [
      { lat: centerLat, lng: centerLng },
      ...sample.map((s) => ({ lat: s.lat, lng: s.lng })),
      ...gridCoords
    ];

    const lats = allPts.map((p) => p.lat.toFixed(5)).join(",");
    const lngs = allPts.map((p) => p.lng.toFixed(5)).join(",");

    let elevations = null;

    try {
      const locs = allPts.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const res = await fetch(`https://api.opentopodata.org/v1/srtm30m?locations=${locs}`, { signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) {
        const d = await res.json();
        if (d && Array.isArray(d.results) && d.results.length === allPts.length) {
          elevations = d.results.map((item) => item.elevation);
        }
      }
    } catch (e) {}

    if (!elevations) {
      try {
        const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lats}&longitude=${lngs}`);
        const data = await res.json();
        if (Array.isArray(data.elevation) && data.elevation.length === allPts.length) {
          elevations = data.elevation;
        }
      } catch (e) {}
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

    const gridStart = 1 + sample.length;
    const matrix = [];
    for (let r = 0; r < 5; r++) {
      const row = [];
      for (let c = 0; c < 5; c++) {
        const val = elevations[gridStart + r * 5 + c];
        row.push(typeof val === "number" && !Number.isNaN(val) ? val - centerElev : 0);
      }
      matrix.push(row);
    }
    elevationGrid5x5 = matrix;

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
    setQuadFetchIndicator("idle", "ESPECTRO");
    recomputeQuadranteSectors(true);
    if (sourceTag !== "vector" || !lastNetworkStreetsPos) {
      enrichStreetsAndGridElevation(lat, lng, cachedNearbyStreets);
    }
  }

  window.azResolveInstantLocalStreet = function (lat, lon, headingDeg) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return null;
    const mapData = extractStreetsFromMapLibre(Number(lat), Number(lon));
    const segments = (mapData && Array.isArray(mapData.segments) && mapData.segments.length)
      ? mapData.segments
      : cachedVectorSegments;
    if (!segments || !segments.length) return null;
    if (window.AzContracts && typeof window.AzContracts.resolveStreetFromSegments === "function") {
      return window.AzContracts.resolveStreetFromSegments(Number(lat), Number(lon), headingDeg, segments);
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

  function syncIncursionEdgesUi(sectors) {
    const pairs = [
      { st: sectors.front, txtId: "azIncTxtFront", dotId: "azIncDotFront" },
      { st: sectors.rear, txtId: "azIncTxtRear", dotId: "azIncDotRear" },
      { st: sectors.left, txtId: "azIncTxtLeft", dotId: "azIncDotLeft" },
      { st: sectors.right, txtId: "azIncTxtRight", dotId: "azIncDotRight" }
    ];

    pairs.forEach(({ st, txtId, dotId }) => {
      const txtEl = document.getElementById(txtId);
      const dotEl = document.getElementById(dotId);
      if (!st) {
        if (txtEl) txtEl.textContent = "Sem via próxima";
        if (dotEl) dotEl.className = "az-inc-dot";
        return;
      }
      const m = Math.max(5, Math.round(st.distKm * 1000));
      let elevTag = "";
      if (typeof st.deltaElev === "number") {
        const dRound = Math.round(st.deltaElev);
        if (dRound >= 2) elevTag = ` ▲+${dRound}m`;
        else if (dRound <= -2) elevTag = ` ▼${dRound}m`;
      }
      if (txtEl) txtEl.textContent = `${st.name} • ${m}m${elevTag}`;
      if (dotEl) {
        dotEl.className = "az-inc-dot" + (st.deltaElev >= 2 ? " up" : st.deltaElev <= -2 ? " down" : "");
      }
    });
  }

  function drawOrbeVectorAndRing() {
    const canvas = document.getElementById("azQuadRingCanvas");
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
    syncIncursionEdgesUi(sectors);
  }

  function renderAnimatedEspectroMesh(targetCanvas, cotaLabelEl, phase) {
    const prep = prepareHiDpiCanvas(targetCanvas);
    if (!prep) return;
    const { ctx, w, h } = prep;
    ctx.clearRect(0, 0, w, h);

    const cotaBase = typeof lastAltitude === "number" ? Math.round(lastAltitude) : null;
    if (cotaLabelEl) {
      cotaLabelEl.textContent = cotaBase !== null ? `Cota: ${cotaBase} m` : "Cota: ---";
    }

    const cx = w / 2;
    const cy = h * 0.56;
    const refDeg = getQuadranteReferenceHeading();
    const yawRad = ((refDeg + Math.sin(phase) * 14) * Math.PI) / 180;
    const tilt = 0.52;
    const scaleX = Math.min(w * 0.16, 44);
    const scaleY = scaleX * tilt;
    const elevScale = Math.min(h * 0.018, 3.2);

    const grid = elevationGrid5x5 || [
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0],
      [0, 0, 0, 0, 0]
    ];

    function projectNode(r, c) {
      const gx = c - 2;
      const gy = r - 2;
      const z = grid[r][c];
      const rx = gx * Math.cos(yawRad) - gy * Math.sin(yawRad);
      const ry = gx * Math.sin(yawRad) + gy * Math.cos(yawRad);
      return {
        x: cx + rx * scaleX,
        y: cy + ry * scaleY - z * elevScale,
        z
      };
    }

    const proj = [];
    for (let r = 0; r < 5; r++) {
      const row = [];
      for (let c = 0; c < 5; c++) {
        row.push(projectNode(r, c));
      }
      proj.push(row);
    }

    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 5; c++) {
        const p = proj[r][c];
        const avgZ = p.z;
        const strokeCol =
          avgZ >= 1.8 ? "rgba(74, 222, 128, 0.78)" : avgZ <= -1.8 ? "rgba(248, 113, 113, 0.78)" : "rgba(197, 168, 105, 0.52)";

        if (c < 4) {
          const pRight = proj[r][c + 1];
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = r === 2 ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(pRight.x, pRight.y);
          ctx.stroke();
        }
        if (r < 4) {
          const pDown = proj[r + 1][c];
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = c === 2 ? 1.8 : 1.1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(pDown.x, pDown.y);
          ctx.stroke();
        }
      }
    }

    const scanNorm = (Math.sin(phase * 1.4) + 1) / 2;
    const scanY = h * 0.22 + scanNorm * (h * 0.62);
    const grad = ctx.createLinearGradient(0, scanY - 12, 0, scanY + 12);
    grad.addColorStop(0, "rgba(197, 168, 105, 0)");
    grad.addColorStop(0.5, "rgba(197, 168, 105, 0.22)");
    grad.addColorStop(1, "rgba(197, 168, 105, 0)");
    ctx.fillStyle = grad;
    ctx.fillRect(8, scanY - 12, w - 16, 24);

    const centerPt = proj[2][2];
    ctx.fillStyle = arrowColor;
    ctx.beginPath();
    ctx.arc(centerPt.x, centerPt.y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#0D0D0D";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    const callouts = [
      { st: cachedSectors.front, dx: 0, dy: -h * 0.34 },
      { st: cachedSectors.rear, dx: 0, dy: h * 0.32 },
      { st: cachedSectors.left, dx: -w * 0.31, dy: -4 },
      { st: cachedSectors.right, dx: w * 0.31, dy: 4 }
    ];

    callouts.forEach(({ st, dx, dy }) => {
      if (!st) return;
      const dVal = typeof st.deltaElev === "number" ? Math.round(st.deltaElev) : 0;
      const col = dVal >= 2 ? "#4ADE80" : dVal <= -2 ? "#F87171" : "#C5A869";
      const tx = cx + dx;
      const ty = cy + dy;

      ctx.textAlign = "center";
      ctx.font = "bold 9.5px sans-serif";
      ctx.fillStyle = "#F2F0EA";
      ctx.fillText(st.name.slice(0, 18), tx, ty);

      ctx.font = "bold 9px monospace";
      ctx.fillStyle = col;
      const sign = dVal > 0 ? "+" : "";
      ctx.fillText(`${Math.round(st.distKm * 1000)}m (${sign}${dVal}m)`, tx, ty + 11);
    });
  }

  function drawTerrainSideProfile() {
    const prep = prepareHiDpiCanvas(canvasSide);
    if (!prep) return;
    const { ctx: sctx, w: sw, h: sh } = prep;
    sctx.clearRect(0, 0, sw, sh);

    const baseLineY = sh * 0.56;
    sctx.strokeStyle = "#28271F";
    sctx.setLineDash([3, 3]);
    sctx.beginPath();
    sctx.moveTo(16, baseLineY);
    sctx.lineTo(sw - 16, baseLineY);
    sctx.stroke();
    sctx.setLineDash([]);

    const rearSt = cachedSectors.rear;
    const frontSt = cachedSectors.front;
    const rearDelta = rearSt && typeof rearSt.deltaElev === "number" ? rearSt.deltaElev : 0;
    const frontDelta = frontSt && typeof frontSt.deltaElev === "number" ? frontSt.deltaElev : 0;

    const rearY = Math.max(24, Math.min(sh - 26, baseLineY - rearDelta * 1.6));
    const frontY = Math.max(24, Math.min(sh - 26, baseLineY - frontDelta * 1.6));

    const pLeft = { x: 54, y: rearY };
    const pMid = { x: sw / 2, y: baseLineY };
    const pRight = { x: sw - 54, y: frontY };

    sctx.fillStyle = "rgba(197, 168, 105, 0.14)";
    sctx.beginPath();
    sctx.moveTo(pLeft.x, sh - 12);
    sctx.lineTo(pLeft.x, pLeft.y);
    sctx.lineTo(pMid.x, pMid.y);
    sctx.lineTo(pRight.x, pRight.y);
    sctx.lineTo(pRight.x, sh - 12);
    sctx.closePath();
    sctx.fill();

    sctx.strokeStyle = "#C5A869";
    sctx.lineWidth = 2.5;
    sctx.beginPath();
    sctx.moveTo(pLeft.x, pLeft.y);
    sctx.lineTo(pMid.x, pMid.y);
    sctx.lineTo(pRight.x, pRight.y);
    sctx.stroke();

    [
      { pt: pLeft, st: rearSt, tag: "RETAGUARDA" },
      { pt: pMid, st: { name: cachedCurrentStreet || "Via atual", deltaElev: 0 }, tag: "VOCÊ" },
      { pt: pRight, st: frontSt, tag: "FRENTE" }
    ].forEach((item) => {
      sctx.fillStyle = item.tag === "VOCÊ" ? arrowColor : "#C5A869";
      sctx.beginPath();
      sctx.arc(item.pt.x, item.pt.y, 4.5, 0, Math.PI * 2);
      sctx.fill();

      sctx.fillStyle = "#9E9A8F";
      sctx.font = "bold 9px sans-serif";
      sctx.textAlign = "center";
      sctx.fillText(item.tag, item.pt.x, 14);

      if (item.st) {
        sctx.fillStyle = "#F2F0EA";
        sctx.font = "bold 10px sans-serif";
        sctx.fillText(item.st.name.slice(0, 20), item.pt.x, sh - 18);
        if (item.tag !== "VOCÊ" && typeof item.st.deltaElev === "number") {
          const d = Math.round(item.st.deltaElev);
          sctx.fillStyle = d >= 2 ? "#4ADE80" : d <= -2 ? "#F87171" : "#9E9A8F";
          sctx.fillText(`${d >= 0 ? "+" : ""}${d}m`, item.pt.x, sh - 6);
        }
      }
    });
  }

  function startEspectro3dLoop() {
    if (espectroAnimRunning) return;
    espectroAnimRunning = true;

    function frame() {
      const modalOpen = terrainModal && terrainModal.classList.contains("is-open");
      const incOpen = false;

      if (!modalOpen && !incOpen) {
        espectroAnimRunning = false;
        return;
      }

      if (!document.hidden) {
        espectroAnimPhase += 0.035;
        if (modalOpen) {
          renderAnimatedEspectroMesh(canvas3d, terrainCenterAlt, espectroAnimPhase);
        }
        if (incOpen) {
          renderAnimatedEspectroMesh(incReliefCanvas, incAltLabelEl, espectroAnimPhase);
        }
      }

      requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
  }

  window.azimuteToggleTerrainModal = function (forceState) {
    if (!terrainModal) return;
    try { requestCompassPermissionIfNeeded(); } catch (_) {}
    const willOpen = typeof forceState === "boolean" ? forceState : !terrainModal.classList.contains("is-open");
    terrainModal.classList.toggle("is-open", willOpen);
    if (willOpen) {
      updateDirectionalIcons(true);
      if (lastPos) {
        fetchNearbyStreets(lastPos[0], lastPos[1], false);
      }
      drawTerrainSideProfile();
      startEspectro3dLoop();
    }
  };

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

    if (gpsKalmanFilter) {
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
    if (typeof heading === "number" && !Number.isNaN(heading) && !suppressCourse) {
      lastGpsHeading = heading;
    }

    if (!suppressCourse && (!accuracy || accuracy <= 65)) {
      if (!prevTrackPos) {
        prevTrackPos = [latitude, longitude];
      } else {
        const movedKm = calcDistanceKm(prevTrackPos[0], prevTrackPos[1], latitude, longitude);
        if (movedKm >= 0.008) {
          computedGpsCourse = calcBearingDeg(prevTrackPos[0], prevTrackPos[1], latitude, longitude);
          prevTrackPos = [latitude, longitude];
          lastMoveTimestamp = Date.now();
        }
      }
    }

    const isCruiseMotion = !suppressCourse && ((typeof lastSpeed === "number" && lastSpeed >= 1.2) || isMovingCourseActive());
    setFluidMarkerTarget(latitude, longitude, isCruiseMotion);

    if (radarMap && (isNavigationStarted || activeRouteDest)) {
      radarMap.easeTo({ center: [longitude, latitude], duration: animPosDuration, easing: (t) => t });
    }

    const modeTag = isMovingCourseActive() ? "Rumo GPS" : "Bússola";
    const srcLabel = fromMainEngine ? "GPS AZIMUTE" : `GPS ±${Math.round(accuracy || 0)}m`;
    if (statusEl) {
      statusEl.textContent = `${srcLabel} • ${modeTag}`;
    }

    refreshStabilizedHeading(false);
    updateTurnByTurnProgress();
    checkOffRouteAndRecalculate();
    if (typeof window.azimuteOnOperatorMoved === "function") {
      window.azimuteOnOperatorMoved(latitude, longitude, lastSpeed);
    }

    if (fromMainEngine || !accuracy || accuracy <= 150) {
      fetchNearbyStreets(latitude, longitude, false);
    } else {
      recomputeQuadranteSectors(false);
    }

    const camTarget = getTacState().cameraFocusTarget;
    if (firstGpsFix) {
      firstGpsFix = false;
      safeMapResize();
      map.jumpTo({ center: [longitude, latitude], zoom: 17 });
      if (headingUpMode) applyMapHeadingUp(stableHeading, true);
    } else if ((followGps || camTarget === "operator") && camTarget !== "drone" && Date.now() >= userTouchPauseUntil) {
      const camDur = animUseLinearEasing ? Math.min(1200, animPosDuration) : 480;
      const camEase = animUseLinearEasing ? ((t) => t) : ((t) => 1 - Math.pow(1 - t, 2));
      if (isNavigationStarted) {
        const navPadTop = Math.round(((map.getContainer && map.getContainer().clientHeight) || 380) * 0.42);
        const navBearing = getActiveRouteBearing(latitude, longitude);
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
        if (headingUpMode && (hasCompassReading || isMovingCourseActive())) {
          easeOpts.bearing = stableHeading;
        }
        map.easeTo(easeOpts, { azInternalRotate: true });
      }
    }
  }

  window.azimuteOnMainGpsFix = (coords) => handleIncomingGpsCoords(coords, false);
  window._azGetGpsMarkerLngLat = () => (gpsMarker && typeof gpsMarker.getLngLat === "function" ? gpsMarker.getLngLat() : null);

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
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }
    );
  }
  startMainGeoWatch();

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
  const locObserver = new MutationObserver(() => {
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
  const hudLocTarget = document.getElementById("azimuteLiveGpsHud") || document.body;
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
