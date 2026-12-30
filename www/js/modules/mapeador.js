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

  function bearingDeg(lat1, lon1, lat2, lon2) {
    const toRad = function (v) { return (v * Math.PI) / 180; };
    const toDeg = function (v) { return (v * 180) / Math.PI; };
    const dLon = toRad(lon2 - lon1);
    const y = Math.sin(dLon) * Math.cos(toRad(lat2));
    const x = Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) - Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLon);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function angleDiffDeg(a, b) {
    let d = Math.abs(a - b) % 360;
    if (d > 180) d = 360 - d;
    return d;
  }

  function projectPointToSegmentM(pLon, pLat, aLon, aLat, bLon, bLat) {
    const cosLat = Math.cos((pLat * Math.PI) / 180);
    const mPerDegLat = 111320;
    const mPerDegLon = 111320 * Math.max(0.2, cosLat);
    const ax = aLon * mPerDegLon, ay = aLat * mPerDegLat;
    const bx = bLon * mPerDegLon, by = bLat * mPerDegLat;
    const px = pLon * mPerDegLon, py = pLat * mPerDegLat;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = 0;
    if (len2 > 1e-6) {
      t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    }
    const projX = ax + t * dx;
    const projY = ay + t * dy;
    const distM = Math.hypot(px - projX, py - projY);
    return {
      lon: Number((projX / mPerDegLon).toFixed(6)),
      lat: Number((projY / mPerDegLat).toFixed(6)),
      distM: distM
    };
  }

  function applyAntiEmbolado(coords, outLon, outLat, acc) {
    if (!Array.isArray(coords) || coords.length < 4) return { lon: outLon, lat: outLat, snapped: false };
    const prev = coords[coords.length - 1];
    const curBrg = bearingDeg(prev[1], prev[0], outLat, outLon);
    const snapMaxM = Math.max(4, Math.min(8, 4 + (Number(acc) || 10) * 0.15));
    let best = null;
    for (let i = 0; i < coords.length - 3; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const proj = projectPointToSegmentM(outLon, outLat, a[0], a[1], b[0], b[1]);
      if (proj.distM <= snapMaxM) {
        const segBrg = bearingDeg(a[1], a[0], b[1], b[0]);
        const diff = angleDiffDeg(curBrg, segBrg);
        if (diff >= 145 && (!best || proj.distM < best.distM)) {
          best = proj;
        }
      }
    }
    if (best) return { lon: best.lon, lat: best.lat, snapped: true };
    return { lon: outLon, lat: outLat, snapped: false };
  }

  function douglasPeucker(coords, toleranceM) {
    if (!Array.isArray(coords) || coords.length <= 2) return Array.isArray(coords) ? coords.slice() : [];
    const tol = Number.isFinite(toleranceM) ? toleranceM : 2.2;
    let maxDist = 0;
    let maxIdx = 0;
    const first = coords[0];
    const last = coords[coords.length - 1];
    for (let i = 1; i < coords.length - 1; i++) {
      const p = projectPointToSegmentM(coords[i][0], coords[i][1], first[0], first[1], last[0], last[1]);
      if (p.distM > maxDist) {
        maxDist = p.distM;
        maxIdx = i;
      }
    }
    if (maxDist > tol) {
      const left = douglasPeucker(coords.slice(0, maxIdx + 1), tol);
      const right = douglasPeucker(coords.slice(maxIdx), tol);
      return left.slice(0, -1).concat(right);
    }
    return [first, last];
  }

  function normalizeSegments(rawSegs, fallbackCoords, fallbackTipo) {
    if (Array.isArray(rawSegs) && rawSegs.length) {
      const out = rawSegs.map(function (s, idx) {
        const pts = Array.isArray(s && s.pontos)
          ? s.pontos.filter(function (c) {
            return Array.isArray(c) && c.length >= 2 && Number.isFinite(Number(c[0])) && Number.isFinite(Number(c[1]));
          }).map(function (c) { return [Number(c[0]), Number(c[1])]; })
          : [];
        if (pts.length < 2) return null;
        const tipo = (s.tipo === "escada" || s.tipo === "corredor_interno") ? s.tipo : "beco";
        const incl = (s.inclinacao === "subida" || s.inclinacao === "descida" || s.inclinacao === "nivel")
          ? s.inclinacao
          : (s.inclinacao === "plano" ? "nivel" : "nivel");
        const larg = Number.isFinite(Number(s.larguraM)) ? Math.max(0.5, Math.min(8, Number(s.larguraM))) : 1.5;
        return {
          id: String(s.id || ("seg_" + (idx + 1))),
          tipo: tipo,
          larguraM: Number(larg.toFixed(1)),
          inclinacao: incl,
          inclinacaoPct: Number.isFinite(Number(s.inclinacaoPct)) ? Number(Number(s.inclinacaoPct).toFixed(1)) : null,
          inclinacaoManual: Boolean(s.inclinacaoManual),
          pontos: pts
        };
      }).filter(Boolean);
      if (out.length) return out;
    }
    return [{
      id: "seg_1",
      tipo: (fallbackTipo === "escada" || fallbackTipo === "corredor_interno") ? fallbackTipo : "beco",
      larguraM: 1.5,
      inclinacao: "plano",
      pontos: fallbackCoords.slice()
    }];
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
    const segmentos = normalizeSegments(p.segmentos, coords, p.kind);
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
        kind: String(p.kind || segmentos[0].tipo || "beco"),
        status: p.status === "compartilhado" ? "compartilhado" : (p.status === "revisado" ? "revisado" : "rascunho"),
        temSaida: p.temSaida !== false,
        conferenciaPendente: Boolean(p.conferenciaPendente),
        segmentos: segmentos,
        source: "mapeador"
      }
    };
  }

  function buildFeatureCollection(list) {
    const src = Array.isArray(list) ? list : savedTracks;
    const expanded = [];
    src.forEach(function (feat) {
      if (!feat || !feat.properties) return;
      const p = feat.properties;
      const segs = Array.isArray(p.segmentos) && p.segmentos.length
        ? p.segmentos
        : normalizeSegments(null, feat.geometry.coordinates, p.kind);
      segs.forEach(function (seg, idx) {
        if (!seg || !Array.isArray(seg.pontos) || seg.pontos.length < 2) return;
        const isLast = idx === segs.length - 1;
        let color = "#C5A869";
        if (p.status === "rascunho") color = "#D97706";
        if (isLast && p.temSaida === false) color = "#C95B5B";
        const slopeTag = seg.inclinacao === "subida" ? " ↑" : (seg.inclinacao === "descida" ? " ↓" : "");
        const exitTag = (isLast && p.temSaida === false) ? " • Sem saída" : "";
        expanded.push({
          type: "Feature",
          geometry: { type: "LineString", coordinates: seg.pontos },
          properties: {
            id: p.id + "__" + seg.id,
            trackId: p.id,
            segmentId: seg.id,
            name: p.name + " [" + seg.tipo + " " + seg.larguraM + "m" + slopeTag + exitTag + "]",
            kind: seg.tipo,
            inclinacao: seg.inclinacao,
            larguraM: seg.larguraM,
            width: Math.max(3, Math.min(14, Math.round((Number(seg.larguraM) || 1.5) * 2.6))),
            color: color,
            source: "mapeador"
          }
        });
      });
    });
    return {
      type: "FeatureCollection",
      features: expanded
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

  const SLOPE_WINDOW_HALF_M = 6.0; // janela movel de ~12 m
  const SLOPE_DEADBAND_PCT = 3.5;  // zona morta de ~3% a 4% -> nivel

  async function calibrateSegmentSlopes(segList) {
    if (!Array.isArray(segList) || !segList.length) return segList;
    const sampler = global.AzDemSampler && typeof global.AzDemSampler.samplePoints === "function"
      ? global.AzDemSampler.samplePoints
      : null;

    for (let sIdx = 0; sIdx < segList.length; sIdx++) {
      const seg = segList[sIdx];
      const pts = seg && Array.isArray(seg.pontos) ? seg.pontos : [];
      if (pts.length < 2) continue;

      const cum = [0];
      for (let i = 1; i < pts.length; i++) {
        cum.push(cum[i - 1] + haversineM(pts[i - 1][1], pts[i - 1][0], pts[i][1], pts[i][0]));
      }
      const totalM = cum[cum.length - 1];
      if (totalM < 2) continue;

      let elevs = null;
      if (sampler) {
        try {
          elevs = await sampler(pts.map(function (c) { return { lat: c[1], lng: c[0] }; }));
        } catch (_) { elevs = null; }
      }
      if (!elevs) {
        const hasAlt = pts.some(function (c) { return c.length >= 3 && Number.isFinite(Number(c[2])); });
        if (hasAlt) elevs = pts.map(function (c) { return c.length >= 3 && Number.isFinite(Number(c[2])) ? Number(c[2]) : null; });
      }
      if (!elevs) continue;

      const smoothed = elevs.map(function (_, idx) {
        let sum = 0, cnt = 0;
        for (let j = 0; j < pts.length; j++) {
          if (typeof elevs[j] === "number" && Math.abs(cum[j] - cum[idx]) <= SLOPE_WINDOW_HALF_M) {
            sum += elevs[j];
            cnt++;
          }
        }
        return cnt > 0 ? (sum / cnt) : elevs[idx];
      });

      const firstE = smoothed.find(function (v) { return typeof v === "number"; });
      let lastE = null;
      for (let k = smoothed.length - 1; k >= 0; k--) {
        if (typeof smoothed[k] === "number") { lastE = smoothed[k]; break; }
      }
      if (typeof firstE !== "number" || typeof lastE !== "number") continue;

      const pct = ((lastE - firstE) / Math.max(4, totalM)) * 100;
      seg.inclinacaoPct = Number(pct.toFixed(1));
      if (!seg.inclinacaoManual) {
        if (Math.abs(pct) <= SLOPE_DEADBAND_PCT) seg.inclinacao = "nivel";
        else if (pct > SLOPE_DEADBAND_PCT) seg.inclinacao = "subida";
        else seg.inclinacao = "descida";
      }
    }
    return segList;
  }

  function syncSlopeArrowsOnMaps() {
    const maps = global.AzTac && Array.isArray(global.AzTac.maps) ? global.AzTac.maps : [];
    if (!maps.length) return;
    const pts = [];
    savedTracks.forEach(function (feat) {
      const segs = feat && feat.properties && Array.isArray(feat.properties.segmentos) ? feat.properties.segmentos : [];
      segs.forEach(function (seg) {
        if (!seg || !Array.isArray(seg.pontos) || seg.pontos.length < 2) return;
        if (seg.inclinacao !== "subida" && seg.inclinacao !== "descida") return;
        const midIdx = Math.floor(seg.pontos.length / 2);
        const a = seg.pontos[Math.max(0, midIdx - 1)];
        const b = seg.pontos[Math.min(seg.pontos.length - 1, midIdx)];
        const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const rawBrg = bearingDeg(a[1], a[0], b[1], b[0]);
        const arrowBrg = seg.inclinacao === "descida" ? ((rawBrg + 180) % 360) : rawBrg;
        pts.push({
          type: "Feature",
          geometry: { type: "Point", coordinates: mid },
          properties: { sym: "▲", bearing: arrowBrg, inclinacao: seg.inclinacao }
        });
      });
    });
    const fcArrows = { type: "FeatureCollection", features: pts };
    maps.forEach(function (map) {
      if (!map || typeof map.getSource !== "function") return;
      try {
        const src = map.getSource("az-mapeador-arrows-src");
        if (src) {
          src.setData(fcArrows);
        } else if (typeof map.addSource === "function" && typeof map.addLayer === "function") {
          map.addSource("az-mapeador-arrows-src", { type: "geojson", data: fcArrows });
          map.addLayer({
            id: "az-mapeador-arrows-layer",
            type: "symbol",
            source: "az-mapeador-arrows-src",
            layout: {
              "text-field": ["get", "sym"],
              "text-size": 13,
              "text-rotate": ["get", "bearing"],
              "text-rotation-alignment": "map",
              "text-allow-overlap": true,
              "text-ignore-placement": true
            },
            paint: {
              "text-color": "#C5A869",
              "text-halo-color": "#0D0D0D",
              "text-halo-width": 1.6
            }
          });
        }
      } catch (_) {}
    });
  }

  function syncToMap() {
    const fc = buildFeatureCollection(savedTracks);
    if (global.AzTerrainGeoJson && typeof global.AzTerrainGeoJson.syncMapeadorTracks === "function") {
      global.AzTerrainGeoJson.syncMapeadorTracks(fc);
    } else if (global.AzTerrainGeoJson && typeof global.AzTerrainGeoJson.importGeoJson === "function") {
      global.AzTerrainGeoJson.importGeoJson(fc);
    }
    syncSlopeArrowsOnMaps();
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
      const minDriftM = Math.max(2.5, Math.min(8, acc * 0.7));
      if (stepM < minDriftM) {
        updateRecordingStatsUi();
        return;
      }
      const snapped = applyAntiEmbolado(rec.coords, outLon, outLat, acc);
      outLon = snapped.lon;
      outLat = snapped.lat;
      rec.distanceM += haversineM(prev[1], prev[0], outLat, outLon);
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

    const simplifiedCoords = douglasPeucker(rec.coords.slice(), 2.2);
    const segs = [
      {
        id: "seg_1",
        tipo: "beco",
        larguraM: 1.5,
        inclinacao: "nivel",
        inclinacaoPct: null,
        inclinacaoManual: false,
        pontos: simplifiedCoords
      }
    ];
    await calibrateSegmentSlopes(segs);
    const feature = {
      type: "Feature",
      geometry: {
        type: "LineString",
        coordinates: simplifiedCoords
      },
      properties: {
        id: "map_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
        name: finalName,
        createdAt: new Date().toISOString(),
        distanceM: Math.round(rec.distanceM),
        pointCount: simplifiedCoords.length,
        durationSec: getElapsedSec(),
        kind: "beco",
        status: "rascunho",
        temSaida: true,
        segmentos: segs,
        source: "mapeador"
      }
    };

    stopRecordingInternal();
    savedTracks.unshift(feature);
    await saveTracks();
    renderSheetUi();
    showToast("Rascunho salvo localmente para revisão: " + finalName);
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
      '  <span style="font-size:12px;color:#9CA3AF;">' + (rec.lastAccuracy ? ("GPS ±" + rec.lastAccuracy + " m") : "Aguardando GPS") + '</span>',
      '</div>',
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center;background:#0D0D0D;border-radius:10px;padding:10px 8px;">',
      '  <div><div style="font-size:12px;color:#9CA3AF;">Tempo</div><div id="azMapStatTime" style="font-size:15px;font-weight:700;color:#F5F5F5;font-variant-numeric:tabular-nums;">' + formatDuration(getElapsedSec()) + '</div></div>',
      '  <div><div style="font-size:12px;color:#9CA3AF;">Distância</div><div id="azMapStatDist" style="font-size:15px;font-weight:700;color:#C5A869;font-variant-numeric:tabular-nums;">' + Math.round(rec.distanceM) + ' m</div></div>',
      '  <div><div style="font-size:12px;color:#9CA3AF;">Pontos</div><div id="azMapStatPts" style="font-size:15px;font-weight:700;color:#F5F5F5;font-variant-numeric:tabular-nums;">' + rec.coords.length + '</div></div>',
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

  let editingTrackId = "";
  let editingSegId = "";

  async function importNativeDrafts(drafts) {
    if (!Array.isArray(drafts) || !drafts.length) return 0;
    if (!tracksLoaded) await loadTracks();
    let count = 0;
    drafts.forEach(function (d) {
      if (!d || !Array.isArray(d.pontos) || d.pontos.length < 2) return;
      const pid = String(d.id || ("map_draft_" + Date.now().toString(36)));
      if (savedTracks.some(function (t) { return t && t.properties && t.properties.id === pid; })) return;
      const pts = douglasPeucker(
        d.pontos.filter(function (c) { return Array.isArray(c) && c.length >= 2; }).map(function (c) { return [Number(c[0]), Number(c[1])]; }),
        2.2
      );
      if (pts.length < 2) return;
      const created = d.createdAt ? new Date(Number(d.createdAt)).toISOString() : new Date().toISOString();
      savedTracks.unshift({
        type: "Feature",
        geometry: { type: "LineString", coordinates: pts },
        properties: {
          id: pid,
          name: "Rascunho " + formatDateShort(created),
          createdAt: created,
          distanceM: Number.isFinite(Number(d.distM)) ? Math.round(Number(d.distM)) : calcLineDistanceM(pts),
          pointCount: pts.length,
          durationSec: 0,
          kind: "beco",
          status: "rascunho",
          temSaida: true,
          segmentos: [{ id: "seg_1", tipo: "beco", larguraM: 1.5, inclinacao: "plano", pontos: pts }],
          source: "mapeador"
        }
      });
      count++;
    });
    if (count > 0) {
      await saveTracks();
      renderSheetUi();
      showToast(count + " rascunho(s) do Mapeador importado(s).");
    }
    return count;
  }

  function renderSegmentEditorHtml(feat) {
    const p = feat.properties;
    const segs = Array.isArray(p.segmentos) ? p.segmentos : [];
    const activeSeg = segs.find(function (s) { return s.id === editingSegId; }) || segs[0] || null;
    if (activeSeg) editingSegId = activeSeg.id;
    const segBtns = segs.map(function (s, idx) {
      const sel = activeSeg && s.id === activeSeg.id;
      const st = sel ? "border:1px solid #C5A869;color:#C5A869;background:#1F1F1F;" : "border:1px solid rgba(255,255,255,0.08);color:#A8A8A8;background:#161616;";
      return '<button type="button" data-seg-sel="' + escapeHtml(s.id) + '" style="padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;' + st + '">Seg ' + (idx + 1) + ' (' + escapeHtml(s.tipo) + ')</button>';
    }).join("");
    const tipoSel = activeSeg ? activeSeg.tipo : "beco";
    const inclSel = activeSeg ? (activeSeg.inclinacao === "plano" ? "nivel" : activeSeg.inclinacao) : "nivel";
    const pctTxt = activeSeg && typeof activeSeg.inclinacaoPct === "number"
      ? (" (" + (activeSeg.inclinacaoPct > 0 ? "+" : "") + activeSeg.inclinacaoPct.toFixed(1) + "%" + (activeSeg.inclinacaoManual ? " • manual" : "") + ")")
      : "";
    const largVal = activeSeg ? Number(activeSeg.larguraM || 1.5).toFixed(1) : "1.5";
    const canCut = activeSeg && Array.isArray(activeSeg.pontos) && activeSeg.pontos.length >= 3;
    return [
      '<div style="margin-top:10px;padding:10px;border-radius:10px;background:#0D0D0D;border:1px solid #C5A869;display:flex;flex-direction:column;gap:8px;">',
      '  <div style="display:flex;justify-content:space-between;align-items:center;">',
      '    <span style="font-size:12px;font-weight:800;color:#C5A869;text-transform:uppercase;">Editor de Segmentos</span>',
      '    <button type="button" data-seg-act="close" class="az-map-btn-sm">Fechar</button>',
      '  </div>',
      '  <div style="display:flex;flex-wrap:wrap;gap:6px;">' + segBtns + '</div>',
      activeSeg ? [
        '  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">',
        '    <span style="font-size:12px;color:#A8A8A8;">Tipo:</span>',
        ['beco', 'escada', 'corredor_interno'].map(function (tp) {
          const act = tipoSel === tp;
          const lbl = tp === "corredor_interno" ? "Corredor interno" : (tp === "escada" ? "Escada" : "Beco");
          return '<button type="button" data-seg-tipo="' + tp + '" style="padding:5px 9px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;' + (act ? 'background:#C5A869;color:#0D0D0D;border:1px solid #C5A869;' : 'background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);') + '">' + lbl + '</button>';
        }).join(""),
        '  </div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">',
        '    <span style="font-size:12px;color:#A8A8A8;">Largura:</span>',
        '    <button type="button" data-seg-act="wminus" class="az-map-btn-sm">- 0,5 m</button>',
        '    <span style="font-size:13px;font-weight:800;color:#F2F2F2;">' + largVal + ' m</span>',
        '    <button type="button" data-seg-act="wplus" class="az-map-btn-sm">+ 0,5 m</button>',
        '  </div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">',
        '    <span style="font-size:12px;color:#A8A8A8;">Inclinação' + escapeHtml(pctTxt) + ':</span>',
        ['nivel', 'subida', 'descida'].map(function (inc) {
          const act = inclSel === inc;
          const lbl = inc === "subida" ? "Subida ▲" : (inc === "descida" ? "Declive ▼" : "Nível");
          return '<button type="button" data-seg-inc="' + inc + '" style="padding:5px 9px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;' + (act ? 'background:#C5A869;color:#0D0D0D;border:1px solid #C5A869;' : 'background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);') + '">' + lbl + '</button>';
        }).join(""),
        '    <button type="button" data-seg-act="recal_dem" class="az-map-btn-sm" style="color:#C5A869;">Calibrar DEM</button>',
        '  </div>',
        '  <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">',
        canCut ? '<button type="button" data-seg-act="split" class="az-map-btn-sm" style="color:#C5A869;">Cortar aqui</button>' : '',
        '    <button type="button" data-seg-act="toggle_exit" class="az-map-btn-sm" style="color:' + (p.temSaida === false ? '#C95B5B' : '#4ADE80') + ';">' + (p.temSaida === false ? 'Sem saída' : 'Com saída') + '</button>',
        p.status === "rascunho" ? '<button type="button" data-seg-act="finalize" class="az-map-btn-sm" style="color:#C5A869;">Finalizar rascunho</button>' : '',
        '  </div>'
      ].join("") : '',
      '</div>'
    ].join("");
  }

  async function saveAndShareContribution(trackId) {
    const feat = savedTracks.find(function (f) { return f.properties && f.properties.id === trackId; });
    if (!feat || !feat.properties) return null;
    const p = feat.properties;
    const segs = Array.isArray(p.segmentos) ? p.segmentos : [];
    const tipos = Array.from(new Set(segs.map(function (s) { return s.tipo || "beco"; }))).join(", ");
    const saidaTxt = p.temSaida === false ? "Sem saída" : "Com saída";

    let autor = "Operador";
    try {
      const qra = global.localStorage && (global.localStorage.getItem("az_qra") || global.localStorage.getItem("az_my_qra"));
      if (qra) autor = String(qra).trim();
    } catch (_) {}

    p.status = "compartilhado";
    p.versao = (Number(p.versao) || 0) + 1;
    p.autor = autor;
    p.sharedAt = new Date().toISOString();
    await saveTracks();
    renderTrackList();

    const segFc = buildFeatureCollection([feat]);
    const packObj = {
      schema: "azmap-v1",
      id: "contrib_" + p.id,
      title: p.name || "Contribuição de Trilha",
      author: autor,
      autor: autor,
      timestamp: Date.now(),
      versao: p.versao,
      version: String(p.versao) + ".0",
      temSaida: p.temSaida !== false,
      segmentos: segs,
      note: segs.length + " trecho(s) (" + tipos + ") • " + saidaTxt,
      features: segFc
    };

    if (global.AzMapPacks && typeof global.AzMapPacks.sharePack === "function") {
      try {
        await global.AzMapPacks.sharePack(packObj);
        showToast("Contribuição salva e compartilhada (" + segs.length + " trecho(s) • " + saidaTxt + ").");
        return packObj;
      } catch (_) {}
    }

    const jsonText = JSON.stringify(packObj, null, 2);
    const fileName = (p.id || "contribuicao") + ".azmap.json";
    try {
      const blob = new Blob([jsonText], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 1500);
    } catch (_) {}
    showToast("Contribuição salva em .azmap.json (" + segs.length + " trecho(s) • " + saidaTxt + ").");
    return packObj;
  }

  async function applyMergedTracksFromConflictResolver(nextTracks) {
    if (!Array.isArray(nextTracks)) return;
    savedTracks = nextTracks.map(function (f, idx) { return normalizeFeature(f, idx); }).filter(Boolean);
    await saveTracks();
    renderTrackList();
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
      const segCount = Array.isArray(p.segmentos) ? p.segmentos.length : 1;
      const statusTag = p.status === "rascunho" ? "Rascunho" : (p.temSaida === false ? "Sem saída" : "Finalizado");
      const meta = [dt, (p.distanceM || 0) + " m", pts + " pts", segCount + " seg(s)", statusTag].filter(Boolean).join(" • ");
      const isEditing = editingTrackId === p.id;
      return [
        '<div class="az-map-row" data-track-id="' + escapeHtml(p.id) + '" style="flex-direction:column;align-items:stretch;">',
        '  <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">',
        '    <div>',
        '      <div style="font-size:14px;font-weight:600;color:#F5F5F5;">' + escapeHtml(p.name) + '</div>',
        '      <div style="font-size:12px;color:#9CA3AF;margin-top:2px;">' + escapeHtml(meta) + '</div>',
        '    </div>',
        '    <div style="display:flex;flex-wrap:wrap;gap:6px;">',
        '      <button type="button" class="az-map-btn-sm" data-map-act="view" data-track-id="' + escapeHtml(p.id) + '" style="color:#C5A869;">Ver no mapa</button>',
        '      <button type="button" class="az-map-btn-sm" data-map-act="editseg" data-track-id="' + escapeHtml(p.id) + '">Editar</button>',
        '      <button type="button" class="az-map-btn-sm" data-map-act="share_contrib" data-track-id="' + escapeHtml(p.id) + '" style="color:#C5A869;border-color:#C5A869;">Salvar e compartilhar</button>',
        '      <button type="button" class="az-map-btn-danger" data-map-act="delete" data-track-id="' + escapeHtml(p.id) + '">Apagar</button>',
        '    </div>',
        '  </div>',
        isEditing ? renderSegmentEditorHtml(feat) : '',
        '</div>'
      ].join("");
    }).join("");

    listEl.querySelectorAll("button[data-map-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const act = btn.getAttribute("data-map-act");
        const tid = btn.getAttribute("data-track-id");
        if (act === "view") viewTrackOnMap(tid);
        else if (act === "editseg") {
          editingTrackId = editingTrackId === tid ? "" : tid;
          editingSegId = "";
          renderTrackList();
        }
        else if (act === "share_contrib") saveAndShareContribution(tid);
        else if (act === "share") shareOrExportTrack(tid);
        else if (act === "delete") deleteTrack(tid);
      });
    });

    if (editingTrackId) {
      const feat = savedTracks.find(function (f) { return f.properties.id === editingTrackId; });
      if (feat && feat.properties && Array.isArray(feat.properties.segmentos)) {
        const segs = feat.properties.segmentos;
        const activeSeg = segs.find(function (s) { return s.id === editingSegId; }) || segs[0];
        listEl.querySelectorAll("button[data-seg-sel]").forEach(function (b) {
          b.addEventListener("click", function () {
            editingSegId = b.getAttribute("data-seg-sel") || "";
            renderTrackList();
          });
        });
        listEl.querySelectorAll("button[data-seg-tipo]").forEach(function (b) {
          b.addEventListener("click", async function () {
            if (!activeSeg) return;
            activeSeg.tipo = b.getAttribute("data-seg-tipo") || "beco";
            await saveTracks();
            renderTrackList();
          });
        });
        listEl.querySelectorAll("button[data-seg-inc]").forEach(function (b) {
          b.addEventListener("click", async function () {
            if (!activeSeg) return;
            activeSeg.inclinacao = b.getAttribute("data-seg-inc") || "nivel";
            activeSeg.inclinacaoManual = true;
            await saveTracks();
            renderTrackList();
          });
        });
        listEl.querySelectorAll("button[data-seg-act]").forEach(function (b) {
          b.addEventListener("click", async function () {
            const act = b.getAttribute("data-seg-act");
            if (act === "close") {
              editingTrackId = "";
              editingSegId = "";
              renderTrackList();
              return;
            }
            if (act === "wminus" && activeSeg) {
              activeSeg.larguraM = Number(Math.max(0.5, (Number(activeSeg.larguraM) || 1.5) - 0.5).toFixed(1));
            } else if (act === "wplus" && activeSeg) {
              activeSeg.larguraM = Number(Math.min(8.0, (Number(activeSeg.larguraM) || 1.5) + 0.5).toFixed(1));
            } else if (act === "toggle_exit") {
              feat.properties.temSaida = feat.properties.temSaida === false;
            } else if (act === "finalize") {
              feat.properties.status = "finalizado";
            } else if (act === "recal_dem" && activeSeg) {
              activeSeg.inclinacaoManual = false;
              await calibrateSegmentSlopes([activeSeg]);
            } else if (act === "split" && activeSeg && activeSeg.pontos.length >= 3) {
              const mid = Math.floor(activeSeg.pontos.length / 2);
              const leftPts = activeSeg.pontos.slice(0, mid + 1);
              const rightPts = activeSeg.pontos.slice(mid);
              const idx = segs.indexOf(activeSeg);
              activeSeg.pontos = leftPts;
              const newSeg = {
                id: "seg_" + Date.now().toString(36).slice(-4),
                tipo: activeSeg.tipo,
                larguraM: activeSeg.larguraM,
                inclinacao: activeSeg.inclinacao,
                pontos: rightPts
              };
              segs.splice(idx + 1, 0, newSeg);
              editingSegId = newSeg.id;
            }
            await saveTracks();
            renderTrackList();
          });
        });
      }
    }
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
    getRawTracks: function () { return savedTracks.slice(); },
    applyConflictMergeResult: applyMergedTracksFromConflictResolver,
    saveAndShareContribution: saveAndShareContribution,
    importGeoJsonText: importGeoJsonText,
    importNativeDrafts: importNativeDrafts,
    calibrateSegmentSlopes: calibrateSegmentSlopes,
    startRecording: startRecording,
    togglePause: togglePause,
    discardRecording: discardRecording
  };
})(typeof window !== "undefined" ? window : globalThis);
