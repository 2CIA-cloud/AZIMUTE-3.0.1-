/* AZIMUTE v3.0.1 — www/js/modules/mapeador.js
 * Mapeador offline de caminhos e becos por movimento GPS (Kalman + IndexedDB + GeoJSON).
 */
(function (global) {
  "use strict";

  const IDB_STORE = "packages";
  const IDB_RECORD_ID = "az_mapeador_tracks_v1";
  const LS_FALLBACK_KEY = "az_mapeador_tracks_fb_v1";
  const LIVE_SRC_ID = "az-mapeador-live-src";
  const LIVE_LAYER_ID = "az-mapeador-live-line";

  let savedTracks = [];
  let tracksLoaded = false;
  let sheetEl = null;
  let styleInjected = false;
  let awaitingSaveName = false;

  const rec = {
    active: false,
    paused: false,
    startedAtMs: 0,
    pausedTotalMs: 0,
    pauseStartedMs: 0,
    timerId: null,
    coords: [],
    distanceM: 0,
    kalman: null,
    watchId: null,
    runtimeUnsub: null,
    lastAccuracy: null
  };

  function showToast(msg) {
    if (global.AzTac && typeof global.AzTac.showToast === "function") {
      global.AzTac.showToast(msg);
      return;
    }
    if (typeof global.showToast === "function") {
      global.showToast(msg);
    }
  }

  function haversineM(lat1, lon1, lat2, lon2) {
    if (global.AzGpsFilter && typeof global.AzGpsFilter.haversineMeters === "function") {
      return global.AzGpsFilter.haversineMeters(lat1, lon1, lat2, lon2);
    }
    const toRad = function (v) { return (v * Math.PI) / 180; };
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371000 * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function calcLineDistanceM(coords) {
    if (!Array.isArray(coords) || coords.length < 2) return 0;
    let total = 0;
    for (let i = 1; i < coords.length; i++) {
      total += haversineM(coords[i - 1][1], coords[i - 1][0], coords[i][1], coords[i][0]);
    }
    return Math.round(total);
  }

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    const pad = function (n) { return n < 10 ? "0" + n : String(n); };
    return h > 0 ? (pad(h) + ":" + pad(m) + ":" + pad(r)) : (pad(m) + ":" + pad(r));
  }

  function formatDateShort(iso) {
    try {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return "";
      const pad = function (n) { return n < 10 ? "0" + n : String(n); };
      return pad(d.getDate()) + "/" + pad(d.getMonth() + 1) + " " + pad(d.getHours()) + ":" + pad(d.getMinutes());
    } catch (_) {
      return "";
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeFeature(f, idxFallback) {
    if (!f || f.type !== "Feature" || !f.geometry || f.geometry.type !== "LineString") return null;
    const coords = Array.isArray(f.geometry.coordinates)
      ? f.geometry.coordinates.filter(function (c) {
        return Array.isArray(c) && c.length >= 2 && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1]));
      }).map(function (c) {
        return [Number(c[0]), Number(c[1])];
      })
      : [];
    if (coords.length < 2) return null;
    const p = f.properties && typeof f.properties === "object" ? f.properties : {};
    const id = String(p.id || ("map_" + Date.now().toString(36) + "_" + (idxFallback || 0)));
    const dist = Number.isFinite(Number(p.distanceM)) ? Math.round(Number(p.distanceM)) : calcLineDistanceM(coords);
    return {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: coords
      },
      properties: {
        id: id,
        name: String(p.name || p.label || "Caminho sem nome"),
        createdAt: String(p.createdAt || new Date().toISOString()),
        distanceM: dist,
        pointCount: Number.isFinite(Number(p.pointCount)) ? Number(p.pointCount) : coords.length,
        durationSec: Number.isFinite(Number(p.durationSec)) ? Number(p.durationSec) : 0,
        kind: String(p.kind || "beco"),
        source: "mapeador"
      }
    };
  }

  function buildFeatureCollection(list) {
    return {
      type: "FeatureCollection",
      features: (Array.isArray(list) ? list : savedTracks).slice()
    };
  }

  async function loadTracks() {
    let loaded = null;
    if (global.AzIdb && typeof global.AzIdb.get === "function") {
      try {
        const recIdb = await global.AzIdb.get(IDB_STORE, IDB_RECORD_ID);
        if (recIdb && Array.isArray(recIdb.features)) {
          loaded = recIdb.features;
        }
      } catch (_) {}
    }
    if (!loaded) {
      try {
        const raw = global.localStorage && global.localStorage.getItem(LS_FALLBACK_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.features)) loaded = parsed.features;
        }
      } catch (_) {}
    }
    savedTracks = (Array.isArray(loaded) ? loaded : [])
      .map(function (f, idx) { return normalizeFeature(f, idx); })
      .filter(Boolean);
    tracksLoaded = true;
    syncToMap();
    renderTrackList();
    return savedTracks;
  }

  async function saveTracks() {
    const fc = buildFeatureCollection(savedTracks);
    const payload = {
      id: IDB_RECORD_ID,
      type: "FeatureCollection",
      features: fc.features,
      updatedAt: Date.now()
    };
    let ok = false;
    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try {
        ok = await global.AzIdb.put(IDB_STORE, payload);
      } catch (_) {
        ok = false;
      }
    }
    if (!ok) {
      try {
        if (global.localStorage) {
          global.localStorage.setItem(LS_FALLBACK_KEY, JSON.stringify(fc));
        }
      } catch (_) {}
    }
    syncToMap();
  }

  function syncToMap() {
    const fc = buildFeatureCollection(savedTracks);
    if (global.AzTerrainGeoJson && typeof global.AzTerrainGeoJson.syncMapeadorTracks === "function") {
      global.AzTerrainGeoJson.syncMapeadorTracks(fc);
    } else if (global.AzTerrainGeoJson && typeof global.AzTerrainGeoJson.importGeoJson === "function") {
      global.AzTerrainGeoJson.importGeoJson(fc);
    }
  }

  function updateLivePreviewOnMap() {
    const maps = global.AzTac && global.AzTac.tac && Array.isArray(global.AzTac.tac.maps)
      ? global.AzTac.tac.maps
      : [];
    if (!maps.length) return;
    const liveData = {
      type: "FeatureCollection",
      features: rec.active && rec.coords.length >= 2 ? [{
        type: "Feature",
        geometry: { type: "LineString", coordinates: rec.coords },
        properties: {}
      }] : []
    };
    maps.forEach(function (map) {
      if (!map || typeof map.getSource !== "function") return;
      try {
        if (map.getSource(LIVE_SRC_ID)) {
          map.getSource(LIVE_SRC_ID).setData(liveData);
        } else if (liveData.features.length > 0 && typeof map.addSource === "function") {
          map.addSource(LIVE_SRC_ID, { type: "geojson", data: liveData });
          map.addLayer({
            id: LIVE_LAYER_ID,
            type: "line",
            source: LIVE_SRC_ID,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#C5A869", "line-width": 5, "line-dasharray": [1.5, 1] }
          });
        }
      } catch (_) {}
    });
  }

  function getElapsedSec() {
    if (!rec.active || !rec.startedAtMs) return 0;
    const now = rec.paused && rec.pauseStartedMs ? rec.pauseStartedMs : Date.now();
    return Math.max(0, Math.floor((now - rec.startedAtMs - rec.pausedTotalMs) / 1000));
  }

  function onGpsFix(fix) {
    if (!rec.active || rec.paused || !fix) return;
    const lat = Number.isFinite(Number(fix.rawLat)) ? Number(fix.rawLat) : Number(fix.lat);
    const lon = Number.isFinite(Number(fix.rawLng)) ? Number(fix.rawLng) : Number(fix.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;

    const acc = Number.isFinite(Number(fix.accuracy)) ? Number(fix.accuracy) : 18;
    const speed = Number.isFinite(Number(fix.speed)) ? Number(fix.speed) : null;
    const ts = Number.isFinite(Number(fix.ts)) ? Number(fix.ts) : Date.now();
    rec.lastAccuracy = Math.round(acc);

    let outLat = lat;
    let outLon = lon;
    if (rec.kalman) {
      const filt = rec.kalman.processFix({
        lat: lat,
        lon: lon,
        accuracy: acc,
        speed: speed,
        ts: ts,
        force: rec.coords.length === 0
      });
      if (!filt || filt.rejectedSpike) {
        updateRecordingStatsUi();
        return;
      }
      if (!filt.moved && rec.coords.length > 0) {
        updateRecordingStatsUi();
        return;
      }
      outLat = filt.lat;
      outLon = filt.lon;
    }

    if (rec.coords.length > 0) {
      const prev = rec.coords[rec.coords.length - 1];
      const stepM = haversineM(prev[1], prev[0], outLat, outLon);
      if (stepM < 2.5) {
        updateRecordingStatsUi();
        return;
      }
      rec.distanceM += stepM;
    }

    rec.coords.push([Number(outLon.toFixed(6)), Number(outLat.toFixed(6))]);
    updateRecordingStatsUi();
    updateLivePreviewOnMap();
  }

  function startGpsListeners() {
    stopGpsListeners();
    if (global.AzRuntime && typeof global.AzRuntime.on === "function") {
      rec.runtimeUnsub = global.AzRuntime.on("gps:fix", onGpsFix);
      if (typeof global.AzRuntime.startGps === "function") {
        try { global.AzRuntime.startGps(); } catch (_) {}
      }
      return;
    }
    if (typeof navigator !== "undefined" && navigator.geolocation && typeof navigator.geolocation.watchPosition === "function") {
      rec.watchId = navigator.geolocation.watchPosition(
        function (pos) {
          if (!pos || !pos.coords) return;
          onGpsFix({
            lat: pos.coords.latitude,
            lng: pos.coords.longitude,
            accuracy: pos.coords.accuracy,
            speed: pos.coords.speed,
            ts: pos.timestamp || Date.now()
          });
        },
        function () {},
        { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 }
      );
    }
  }

  function stopGpsListeners() {
    if (typeof rec.runtimeUnsub === "function") {
      try { rec.runtimeUnsub(); } catch (_) {}
      rec.runtimeUnsub = null;
    }
    if (rec.watchId !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(rec.watchId); } catch (_) {}
      rec.watchId = null;
    }
  }

  function startRecording() {
    if (rec.active) return;
    awaitingSaveName = false;
    rec.active = true;
    rec.paused = false;
    rec.startedAtMs = Date.now();
    rec.pausedTotalMs = 0;
    rec.pauseStartedMs = 0;
    rec.coords = [];
    rec.distanceM = 0;
    rec.lastAccuracy = null;
    rec.kalman = (global.AzGpsFilter && typeof global.AzGpsFilter.createStationaryKalmanFilter === "function")
      ? global.AzGpsFilter.createStationaryKalmanFilter({
        minMoveM: 3.0,
        minSpeedKmh: 0.8,
        highAccGateM: 25.0,
        alleyAccRejectM: 35.0
      })
      : null;

    startGpsListeners();

    if (global.azimuteCurrentGps && Number.isFinite(Number(global.azimuteCurrentGps.lat)) && Number.isFinite(Number(global.azimuteCurrentGps.lng))) {
      onGpsFix(global.azimuteCurrentGps);
    }

    if (rec.timerId) clearInterval(rec.timerId);
    rec.timerId = setInterval(updateRecordingStatsUi, 1000);
    renderSheetUi();
  }

  function togglePause() {
    if (!rec.active) return;
    if (!rec.paused) {
      rec.paused = true;
      rec.pauseStartedMs = Date.now();
    } else {
      rec.paused = false;
      if (rec.pauseStartedMs) {
        rec.pausedTotalMs += (Date.now() - rec.pauseStartedMs);
        rec.pauseStartedMs = 0;
      }
    }
    renderSheetUi();
  }

  function requestFinishAndSave() {
    if (!rec.active) return;
    if (rec.coords.length < 2) {
      showToast("Caminhe mais um pouco para capturar ao menos 2 pontos.");
      return;
    }
    if (!rec.paused) togglePause();
    awaitingSaveName = true;
    renderSheetUi();
    const inp = document.getElementById("azMapeadorNameInput");
    if (inp) setTimeout(function () { try { inp.focus(); } catch (_) {} }, 60);
  }

  async function confirmSaveTrack() {
    if (!rec.active || rec.coords.length < 2) return;
    const inp = document.getElementById("azMapeadorNameInput");
    const rawName = inp ? inp.value.trim() : "";
    const defaultName = "Caminho " + formatDateShort(new Date().toISOString());
    const finalName = rawName || defaultName;

    const feature = {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: rec.coords.slice()
      },
      properties: {
        id: "map_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
        name: finalName,
        createdAt: new Date().toISOString(),
        distanceM: Math.round(rec.distanceM),
        pointCount: rec.coords.length,
        durationSec: getElapsedSec(),
        kind: "beco",
        source: "mapeador"
      }
    };

    stopRecordingInternal();
    savedTracks.unshift(feature);
    await saveTracks();
    renderSheetUi();
    showToast("Trilha salva: " + finalName);
  }

  function stopRecordingInternal() {
    rec.active = false;
    rec.paused = false;
    awaitingSaveName = false;
    if (rec.timerId) {
      clearInterval(rec.timerId);
      rec.timerId = null;
    }
    stopGpsListeners();
    rec.coords = [];
    rec.distanceM = 0;
    rec.kalman = null;
    updateLivePreviewOnMap();
  }

  function discardRecording() {
    stopRecordingInternal();
    renderSheetUi();
    showToast("Gravação descartada.");
  }

  function viewTrackOnMap(trackId) {
    const feat = savedTracks.find(function (f) { return f.properties.id === trackId; });
    if (!feat || !feat.geometry || !Array.isArray(feat.geometry.coordinates) || !feat.geometry.coordinates.length) return;
    const coords = feat.geometry.coordinates;
    let minLng = coords[0][0], maxLng = coords[0][0];
    let minLat = coords[0][1], maxLat = coords[0][1];
    coords.forEach(function (c) {
      if (c[0] < minLng) minLng = c[0];
      if (c[0] > maxLng) maxLng = c[0];
      if (c[1] < minLat) minLat = c[1];
      if (c[1] > maxLat) maxLat = c[1];
    });

    close();
    if (typeof global.showView === "function") {
      try { global.showView("gps"); } catch (_) {}
    }

    setTimeout(function () {
      const map = global.AzTac && typeof global.AzTac.getActiveMap === "function" ? global.AzTac.getActiveMap() : null;
      if (!map) return;
      try {
        if (Math.abs(maxLng - minLng) < 0.0001 && Math.abs(maxLat - minLat) < 0.0001) {
          map.flyTo({ center: [minLng, minLat], zoom: 17, duration: 500 });
        } else {
          map.fitBounds([[minLng, minLat], [maxLng, maxLat]], { padding: 64, maxZoom: 18, duration: 600 });
        }
      } catch (_) {}
    }, 120);
  }

  async function shareOrExportTrack(trackId) {
    const feat = savedTracks.find(function (f) { return f.properties.id === trackId; });
    if (!feat) return;
    const fc = { type: "FeatureCollection", features: [feat] };
    const jsonText = JSON.stringify(fc, null, 2);
    const slug = String(feat.properties.name || "caminho")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "caminho";
    const fileName = slug + ".geojson";

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        const file = new File([jsonText], fileName, { type: "application/geo+json" });
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share({ title: feat.properties.name, files: [file] });
          return;
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    try {
      const blob = new Blob([jsonText], { type: "application/geo+json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 1500);
      showToast("Arquivo " + fileName + " exportado.");
    } catch (_) {
      showToast("Não foi possível exportar a trilha.");
    }
  }

  async function deleteTrack(trackId) {
    const idx = savedTracks.findIndex(function (f) { return f.properties.id === trackId; });
    if (idx === -1) return;
    savedTracks.splice(idx, 1);
    await saveTracks();
    renderTrackList();
    showToast("Trilha removida.");
  }

  async function importGeoJsonText(text) {
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      showToast("Arquivo GeoJSON inválido.");
      return 0;
    }

    let rawFeatures = [];
    if (parsed && parsed.type === "FeatureCollection" && Array.isArray(parsed.features)) {
      rawFeatures = parsed.features;
    } else if (parsed && parsed.type === "Feature") {
      rawFeatures = [parsed];
    }

    const existingIds = new Set(savedTracks.map(function (f) { return f.properties.id; }));
    let added = 0;
    rawFeatures.forEach(function (rf, idx) {
      const norm = normalizeFeature(rf, idx);
      if (!norm) return;
      if (existingIds.has(norm.properties.id)) {
        norm.properties.id = norm.properties.id + "_" + Date.now().toString(36);
      }
      existingIds.add(norm.properties.id);
      savedTracks.unshift(norm);
      added++;
    });

    if (added > 0) {
      await saveTracks();
      renderTrackList();
      showToast(added === 1 ? "1 trilha importada." : (added + " trilhas importadas."));
    } else {
      showToast("Nenhuma trilha LineString válida encontrada.");
    }
    return added;
  }

  function injectStyles() {
    if (styleInjected) return;
    styleInjected = true;
    const css = document.createElement("style");
    css.id = "azMapeadorStyles";
    css.textContent = [
      "#azMapeadorBackdrop{position:fixed;inset:0;z-index:100180;background:rgba(0,0,0,0.74);display:none;align-items:flex-end;justify-content:center;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;}",
      "#azMapeadorBackdrop.is-open{display:flex;}",
      "#azMapeadorSheet{width:100%;max-width:520px;max-height:86vh;background:#0D0D0D;color:#F5F5F5;border-radius:18px 18px 0 0;padding:16px 16px calc(20px + env(safe-area-inset-bottom,0px));display:flex;flex-direction:column;gap:14px;overflow:hidden;box-shadow:0 -10px 36px rgba(0,0,0,0.85);}",
      "@media(min-width:640px){#azMapeadorBackdrop{align-items:center;padding:16px;}#azMapeadorSheet{border-radius:16px;max-height:82vh;}}",
      ".az-map-scroll{overflow-y:auto;scrollbar-width:none;-ms-overflow-style:none;}",
      ".az-map-scroll::-webkit-scrollbar{display:none;}",
      ".az-map-card{background:#141416;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:12px;}",
      ".az-map-btn-primary{background:#C5A869;color:#0D0D0D;font-weight:700;font-size:13px;border:none;border-radius:10px;padding:10px 14px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;}",
      ".az-map-btn-secondary{background:#1C1C1F;color:#F5F5F5;font-weight:600;font-size:13px;border:none;border-radius:10px;padding:10px 14px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;}",
      ".az-map-btn-danger{background:#2A1416;color:#F87171;font-weight:600;font-size:12px;border:none;border-radius:8px;padding:7px 10px;cursor:pointer;}",
      ".az-map-btn-sm{background:#1C1C1F;color:#E5E5E5;font-weight:600;font-size:12px;border:none;border-radius:8px;padding:7px 10px;cursor:pointer;}",
      ".az-map-row{padding:12px 0;border-bottom:1px solid #1E1E22;display:flex;flex-direction:column;gap:8px;}",
      ".az-map-row:last-child{border-bottom:none;padding-bottom:2px;}"
    ].join("");
    document.head.appendChild(css);
  }

  function ensureSheetDom() {
    if (sheetEl) return sheetEl;
    injectStyles();
    const wrap = document.createElement("div");
    wrap.id = "azMapeadorBackdrop";
    wrap.innerHTML = [
      '<div id="azMapeadorSheet" role="dialog" aria-modal="true" aria-label="Mapeador">',
      '  <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">',
      '    <div>',
      '      <div style="font-size:17px;font-weight:700;color:#F5F5F5;">Mapeador</div>',
      '      <div style="font-size:12px;color:#9CA3AF;">Grave caminhos e becos por GPS offline</div>',
      '    </div>',
      '    <button type="button" id="azMapeadorCloseBtn" class="az-map-btn-secondary" style="width:36px;height:36px;padding:0;border-radius:999px;" aria-label="Fechar">✕</button>',
      '  </div>',
      '  <div class="az-map-card" id="azMapeadorRecorderCard"></div>',
      '  <div class="az-map-card" style="flex:1;min-height:0;">',
      '    <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">',
      '      <span style="font-size:13px;font-weight:700;color:#C5A869;">Trilhas salvas</span>',
      '      <button type="button" id="azMapeadorImportBtn" class="az-map-btn-sm">Importar .geojson</button>',
      '      <input type="file" id="azMapeadorFileInput" accept=".geojson,.json,application/geo+json,application/json" style="display:none;" />',
      '    </div>',
      '    <div id="azMapeadorList" class="az-map-scroll" style="flex:1;min-height:60px;max-height:38vh;"></div>',
      '  </div>',
      '</div>'
    ].join("");
    document.body.appendChild(wrap);
    sheetEl = wrap;

    wrap.addEventListener("click", function (ev) {
      if (ev.target === wrap) close();
    });
    document.getElementById("azMapeadorCloseBtn").addEventListener("click", close);

    const fileInput = document.getElementById("azMapeadorFileInput");
    document.getElementById("azMapeadorImportBtn").addEventListener("click", function () {
      fileInput.value = "";
      fileInput.click();
    });
    fileInput.addEventListener("change", function () {
      const file = fileInput.files && fileInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function () {
        importGeoJsonText(String(reader.result || ""));
      };
      reader.readAsText(file);
    });

    return sheetEl;
  }

  function updateRecordingStatsUi() {
    const tEl = document.getElementById("azMapStatTime");
    const dEl = document.getElementById("azMapStatDist");
    const pEl = document.getElementById("azMapStatPts");
    if (tEl) tEl.textContent = formatDuration(getElapsedSec());
    if (dEl) dEl.textContent = Math.round(rec.distanceM) + " m";
    if (pEl) pEl.textContent = String(rec.coords.length);
  }

  function renderRecorderCard() {
    const card = document.getElementById("azMapeadorRecorderCard");
    if (!card) return;

    if (!rec.active) {
      card.innerHTML = [
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:12px;">',
        '  <div style="font-size:13px;color:#D1D5DB;line-height:1.4;">Caminhe pelo trajeto para registrar o caminho com filtro de precisão GPS.</div>',
        '</div>',
        '<button type="button" id="azMapeadorStartBtn" class="az-map-btn-primary" style="width:100%;">Iniciar gravação</button>'
      ].join("");
      document.getElementById("azMapeadorStartBtn").addEventListener("click", startRecording);
      return;
    }

    const statusText = rec.paused ? "Pausada" : "Gravando";
    const statusCol = rec.paused ? "#F59E0B" : "#C5A869";
    const pauseLabel = rec.paused ? "Retomar" : "Pausar";

    let saveBoxHtml = "";
    if (awaitingSaveName) {
      saveBoxHtml = [
        '<div style="display:flex;flex-direction:column;gap:8px;padding-top:6px;border-top:1px solid #1E1E22;">',
        '  <label for="azMapeadorNameInput" style="font-size:12px;color:#9CA3AF;">Nome do caminho (opcional)</label>',
        '  <input type="text" id="azMapeadorNameInput" maxlength="60" placeholder="Ex.: Beco da Caixa d\'Água" style="width:100%;box-sizing:border-box;background:#0D0D0D;color:#F5F5F5;border:1px solid #2A2A2E;border-radius:10px;padding:10px 12px;font-size:13px;outline:none;" />',
        '  <div style="display:flex;gap:8px;">',
        '    <button type="button" id="azMapeadorConfirmSaveBtn" class="az-map-btn-primary" style="flex:1;">Salvar trilha</button>',
        '    <button type="button" id="azMapeadorCancelSaveBtn" class="az-map-btn-secondary">Voltar</button>',
        '  </div>',
        '</div>'
      ].join("");
    }

    card.innerHTML = [
      '<div style="display:flex;align-items:center;justify-content:space-between;">',
      '  <span style="font-size:12px;font-weight:700;color:' + statusCol + ';">' + statusText + '</span>',
      '  <span style="font-size:11px;color:#9CA3AF;">' + (rec.lastAccuracy ? ("GPS ±" + rec.lastAccuracy + " m") : "Aguardando GPS") + '</span>',
      '</div>',
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;background:#0D0D0D;border-radius:10px;padding:10px 8px;">',
      '  <div><div style="font-size:11px;color:#9CA3AF;">Tempo</div><div id="azMapStatTime" style="font-size:15px;font-weight:700;color:#F5F5F5;font-variant-numeric:tabular-nums;">' + formatDuration(getElapsedSec()) + '</div></div>',
      '  <div><div style="font-size:11px;color:#9CA3AF;">Distância</div><div id="azMapStatDist" style="font-size:15px;font-weight:700;color:#C5A869;font-variant-numeric:tabular-nums;">' + Math.round(rec.distanceM) + ' m</div></div>',
      '  <div><div style="font-size:11px;color:#9CA3AF;">Pontos</div><div id="azMapStatPts" style="font-size:15px;font-weight:700;color:#F5F5F5;font-variant-numeric:tabular-nums;">' + rec.coords.length + '</div></div>',
      '</div>',
      '<div style="display:flex;gap:8px;">',
      '  <button type="button" id="azMapeadorPauseBtn" class="az-map-btn-secondary" style="flex:1;">' + pauseLabel + '</button>',
      '  <button type="button" id="azMapeadorFinishBtn" class="az-map-btn-primary" style="flex:1;">Finalizar e salvar</button>',
      '  <button type="button" id="azMapeadorDiscardBtn" class="az-map-btn-danger">Descartar</button>',
      '</div>',
      saveBoxHtml
    ].join("");

    document.getElementById("azMapeadorPauseBtn").addEventListener("click", togglePause);
    document.getElementById("azMapeadorFinishBtn").addEventListener("click", requestFinishAndSave);
    document.getElementById("azMapeadorDiscardBtn").addEventListener("click", discardRecording);
    if (awaitingSaveName) {
      document.getElementById("azMapeadorConfirmSaveBtn").addEventListener("click", confirmSaveTrack);
      document.getElementById("azMapeadorCancelSaveBtn").addEventListener("click", function () {
        awaitingSaveName = false;
        renderSheetUi();
      });
    }
  }

  function renderTrackList() {
    const listEl = document.getElementById("azMapeadorList");
    if (!listEl) return;
    if (!savedTracks.length) {
      listEl.innerHTML = '<div style="font-size:13px;color:#8E8E93;padding:14px 2px;">Nenhuma trilha salva ainda.</div>';
      return;
    }

    listEl.innerHTML = savedTracks.map(function (feat) {
      const p = feat.properties;
      const dt = formatDateShort(p.createdAt);
      const pts = p.pointCount || feat.geometry.coordinates.length;
      const meta = [dt, (p.distanceM || 0) + " m", pts + " pts"].filter(Boolean).join(" • ");
      return [
        '<div class="az-map-row" data-track-id="' + escapeHtml(p.id) + '">',
        '  <div>',
        '    <div style="font-size:14px;font-weight:600;color:#F5F5F5;">' + escapeHtml(p.name) + '</div>',
        '    <div style="font-size:12px;color:#9CA3AF;margin-top:2px;">' + escapeHtml(meta) + '</div>',
        '  </div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:6px;">',
        '    <button type="button" class="az-map-btn-sm" data-map-act="view" data-track-id="' + escapeHtml(p.id) + '" style="color:#C5A869;">Ver no mapa</button>',
        '    <button type="button" class="az-map-btn-sm" data-map-act="share" data-track-id="' + escapeHtml(p.id) + '">Compartilhar</button>',
        '    <button type="button" class="az-map-btn-danger" data-map-act="delete" data-track-id="' + escapeHtml(p.id) + '">Apagar</button>',
        '  </div>',
        '</div>'
      ].join("");
    }).join("");

    listEl.querySelectorAll("button[data-map-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const act = btn.getAttribute("data-map-act");
        const tid = btn.getAttribute("data-track-id");
        if (act === "view") viewTrackOnMap(tid);
        else if (act === "share") shareOrExportTrack(tid);
        else if (act === "delete") deleteTrack(tid);
      });
    });
  }

  function renderSheetUi() {
    if (!sheetEl) return;
    renderRecorderCard();
    renderTrackList();
  }

  async function open() {
    ensureSheetDom();
    if (!tracksLoaded) await loadTracks();
    renderSheetUi();
    sheetEl.classList.add("is-open");
  }

  function close() {
    if (sheetEl) sheetEl.classList.remove("is-open");
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () { loadTracks(); });
    } else {
      loadTracks();
    }
  }

  global.AzMapeador = {
    open: open,
    close: close,
    loadTracks: loadTracks,
    syncToMap: syncToMap,
    getTracksGeoJson: function () { return buildFeatureCollection(savedTracks); },
    importGeoJsonText: importGeoJsonText,
    startRecording: startRecording,
    togglePause: togglePause,
    discardRecording: discardRecording
  };
})(typeof window !== "undefined" ? window : globalThis);
