(function (global) {
  "use strict";
  let _lastEdgeSig = "";

  var REAGRUPAR_VIBRATE_MS = 30000;
  var REAGRUPAR_TTL_MS = 45 * 60 * 1000;
  var REAGRUPAR_PATTERN = [500, 200, 500, 200, 800];
  var _reagWaveTimer = null, _reagVibTimer = null, _reagRepubTimer = null, _reagMarkers = [];
  var PONTO_FUTURO_TTL_MS = 2 * 60 * 60 * 1000;
  var _pfMarkers = [];
  var _pfTickTimer = null;
  var _pfConvergenceKeys = [];

  function sanitizePfKey(uid) {
    return String(uid || "op").replace(/[^A-Za-z0-9_-]/g, "_");
  }

  function resolveMemberColorHex(uid, explicitHex, colorId, colorResolver) {
    if (explicitHex && /^#[0-9a-fA-F]{3,8}$/.test(String(explicitHex).trim())) return String(explicitHex).trim();
    if (typeof colorResolver === "function") { var c = colorResolver(colorId); if (c) return c; }
    return "#C5A869";
  }

  function getConvergenceLinkState(pf, isOnline) {
    if (!pf) return { label: "INATIVO", color: "#9CA3AF" };
    if (pf.converging) return { label: "CONVERGINDO", color: "#4ADE80" };
    if (!isOnline) return { label: "OFFLINE / RADIO", color: "#C5A869" };
    return { label: "ATIVO", color: "#C5A869" };
  }

  function setBloodhoundTarget(ctx, targetObj) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!targetObj) {
      tac.bloodhoundTarget = null;
      tac.bloodhoundList = [];
      clearBloodhoundMarker();
      if (typeof renderK9DiscreetPill === "function") renderK9DiscreetPill(null);
    } else {
      const obj = Object.assign({}, targetObj);
      if (obj.type === "mate" && tac.teammates[obj.id]) {
        const mate = tac.teammates[obj.id];
        obj.lat = mate.lat;
        obj.lng = mate.lng;
        obj.label = mate.qra || obj.label;
        obj.color = getColorHex(mate.colorId);
      } else if (obj.type === "pin") {
        const pinRef = tac.pins.find(function (p) { return p.id === obj.id; });
        if (pinRef && !obj.color) obj.color = pinRef.colorHex || "#F97316";
      }
      if (!obj.color) obj.color = "#F97316";
      const idx = tac.bloodhoundList.findIndex(function (t) { return t.id === obj.id; });
      if (idx === -1) tac.bloodhoundList.push(obj);
      else tac.bloodhoundList[idx] = obj;
      tac.bloodhoundTarget = tac.bloodhoundList[tac.bloodhoundList.length - 1];
      renderBloodhoundTargetMarker();
    }
    updateBloodhoundVector();
    refreshMatePinsK9State(ctx);
    renderOnlineMembersList();
  }

  function removeBloodhoundTargetById(ctx, targetId) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!Array.isArray(tac.bloodhoundList)) tac.bloodhoundList = [];
    tac.bloodhoundList = tac.bloodhoundList.filter(function (t) { return t.id !== targetId; });
    tac.bloodhoundTarget = tac.bloodhoundList.length ? tac.bloodhoundList[tac.bloodhoundList.length - 1] : null;
    renderBloodhoundTargetMarker();
    updateBloodhoundVector();
    refreshMatePinsK9State(ctx);
    renderOnlineMembersList();
  }

  function isUidTrackedByBloodhound(ctx, uid) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!uid) return false;
    return Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.some(function (t) { return t && t.id === uid; });
  }

  function refreshMatePinsK9State(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    Object.values(tac.teammates || {}).forEach(function (mate) {
      if (!mate || !Array.isArray(mate.markers)) return;
      const activeK9 = isUidTrackedByBloodhound(ctx, mate.uid);
      mate.markers.forEach(function (item) {
        if (!item || !item.el) return;
        item.el.classList.toggle("is-k9-target", activeK9);
        const k9Btn = item.el.querySelector(".az-pin-k9-chip");
        if (k9Btn) {
          k9Btn.classList.toggle("is-active", activeK9);
          k9Btn.textContent = activeK9 ? "K9 ON" : "K9";
        }
      });
    });
    renderMateInspectorContent();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") {
      window.AzTeamPanel.renderSummary();
    }
  }

  function toggleBloodhoundForMate(ctx, mate) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!mate || !mate.uid) return;
    if (isUidTrackedByBloodhound(ctx, mate.uid)) {
      removeBloodhoundTargetById(ctx, mate.uid);
      showToast("K9 encerrado para " + (mate.qra || "ALIADO") + ".");
      return false;
    }
    setBloodhoundTarget(ctx, {
      type: "mate",
      id: mate.uid,
      label: mate.qra || "ALIADO",
      lat: mate.lat,
      lng: mate.lng,
      color: mate.emergency ? "#EF4444" : getColorHex(mate.colorId)
    });
    showToast("CÃO DE BUSCA rastreando aliado: " + (mate.qra || "ALIADO"));
    return true;
  }

  function renderEdgeIndicators(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const layer = document.getElementById("azEdgeIndicatorsLayer");
    if (!layer) return;
    if (!layer._azEdgeDelegated) {
      layer._azEdgeDelegated = true;
      layer.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("[data-edge-lat]") : null;
        if (!btn) return;
        const m = getActiveMap();
        if (!m || typeof m.flyTo !== "function") return;
        const lat = parseFloat(btn.getAttribute("data-edge-lat"));
        const lng = parseFloat(btn.getAttribute("data-edge-lng"));
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          m.flyTo({ center: [lng, lat], zoom: Math.max(m.getZoom(), 16), essential: true });
        }
      });
    }
    const vis = isMapTabVisible() && !document.body.classList.contains("az-map-clean-eye");
    layer.classList.toggle("is-visible", vis);
    if (!vis) {
      if (_lastEdgeSig !== "") { _lastEdgeSig = ""; layer.innerHTML = ""; }
      return;
    }
    const mateVals = Object.values(tac.teammates || {});
    const houndVals = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
    if (!mateVals.length && !houndVals.length) {
      if (_lastEdgeSig !== "" || layer.childElementCount > 0) {
        _lastEdgeSig = "";
        layer.innerHTML = "";
      }
      return;
    }
    const map = getActiveMap();
    if (!map || typeof map.project !== "function") {
      if (_lastEdgeSig !== "") { _lastEdgeSig = ""; layer.innerHTML = ""; }
      return;
    }

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const padX = 38, padTop = 64, padBottom = 92;
    const cx = vw / 2, cy = vh / 2;
    const items = [];

    mateVals.forEach(function (m) {
      if (typeof m.lat === "number" && typeof m.lng === "number") {
        items.push({ id: m.uid, label: m.qra || "ALIADO", lat: m.lat, lng: m.lng, color: getColorHex(m.colorId) });
      }
    });
    houndVals.forEach(function (bt) {
      if (bt && bt.type !== "mate" && typeof bt.lat === "number" && typeof bt.lng === "number") {
        items.push({ id: bt.id, label: bt.label || "ALVO", lat: bt.lat, lng: bt.lng, color: bt.color || "#F97316" });
      }
    });

    const pills = [];
    const sigParts = [];
    items.forEach(function (it) {
      const pt = map.project([it.lng, it.lat]);
      if (pt.x >= 16 && pt.x <= vw - 16 && pt.y >= 54 && pt.y <= vh - 78) return;
      const dx = pt.x - cx, dy = pt.y - cy;
      const angle = Math.atan2(dy, dx);
      const halfW = (vw / 2) - padX;
      const halfHTop = cy - padTop;
      const halfHBot = (vh - padBottom) - cy;
      const cos = Math.cos(angle), sin = Math.sin(angle);
      const tx = cos !== 0 ? Math.abs(halfW / cos) : 1e9;
      const ty = sin > 0 ? Math.abs(halfHBot / sin) : (sin < 0 ? Math.abs(halfHTop / sin) : 1e9);
      const t = Math.min(tx, ty);
      const ex = Math.max(padX, Math.min(vw - padX, cx + cos * t));
      const ey = Math.max(padTop, Math.min(vh - padBottom, cy + sin * t));
      const deg = Math.round((angle * 180) / Math.PI) + 90;
      const refLat = tac.myPos ? tac.myPos.lat : map.getCenter().lat;
      const refLng = tac.myPos ? tac.myPos.lng : map.getCenter().lng;
      const distStr = formatDistance(calcDistAndBearing(refLat, refLng, it.lat, it.lng).dist);
      const px = ex.toFixed(0), py = ey.toFixed(0);
      sigParts.push(`${it.id}:${px},${py},${deg},${distStr}`);
      pills.push(`<button type="button" class="az-edge-arrow-pill" data-edge-lat="${it.lat}" data-edge-lng="${it.lng}" style="left:${px}px;top:${py}px;border-color:${it.color};"><span style="display:inline-block;transform:rotate(${deg}deg);color:${it.color};">▲</span><span>${it.label} ${distStr}</span></button>`);
    });

    const nextSig = sigParts.join("|");
    if (nextSig === _lastEdgeSig) return;
    _lastEdgeSig = nextSig;
    layer.innerHTML = pills.join("");
  }

function checkReagruparProximity(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
  const r = tac.reagrupar;
  if (!r || !r.active || !Number.isFinite(r.lat) || !Number.isFinite(r.lng)) return;
  const now = Date.now();
  const createdMs = r.ts || r.createdAt || 0;
  if (createdMs && (now - createdMs) < 4000) return;
  const myId = typeof getMyId === "function" ? getMyId() : (tac.myId || "");
  const ownerId = r.ownerUid || r.ownerId || "";
  let gathered = false;
  if (tac.myPos && Number.isFinite(tac.myPos.lat) && Number.isFinite(tac.myPos.lng)) {
    const isCreator = ownerId && myId && ownerId === myId;
    if (!isCreator) {
      const d = calcDistAndBearing(r.lat, r.lng, tac.myPos.lat, tac.myPos.lng);
      if (d && Number.isFinite(d.dist) && d.dist < 2) gathered = true;
    }
  }
  if (!gathered && tac.teammates && typeof tac.teammates === "object") {
    const peers = Object.values(tac.teammates);
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i];
      if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) continue;
      const pId = p.uid || p.id || "";
      if (ownerId && pId === ownerId) continue;
      const d = calcDistAndBearing(r.lat, r.lng, p.lat, p.lng);
      if (d && Number.isFinite(d.dist) && d.dist < 2) {
        gathered = true;
        break;
      }
    }
  }
  if (gathered) {
    if (typeof cancelReagrupar === "function") cancelReagrupar(ctx, true);
    if (typeof showToast === "function") showToast("Reagrupar conclu\u00EDdo", 2800);
  }
}

  function stopReagruparVibration(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (_reagVibTimer) { clearInterval(_reagVibTimer); _reagVibTimer = null; }
    try { if (navigator.vibrate) navigator.vibrate(0); } catch (_) {}
  }

  function clearReagruparVisuals(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (_reagWaveTimer) { clearInterval(_reagWaveTimer); _reagWaveTimer = null; }
    _reagMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _reagMarkers = [];
    const empty = { type: "FeatureCollection", features: [] };
    tac.maps.forEach(function (m) {
      try { if (m.getSource && m.getSource("az-reagrupar-wave")) m.getSource("az-reagrupar-wave").setData(empty); } catch (_) {}
    });
  }

  function buildReagruparWaveData(ctx, r, nowMs) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const feats = [];
    const period = 3200;
    const rCol = r.colorHex || "#C5A869";
    for (let i = 0; i < 3; i++) {
      const p = (((nowMs % period) / period) + i / 3) % 1;
      const invP = 1 - p;
      const g = buildCircleGeoJson(r.lng, r.lat, Math.max(8, REAGRUPAR_RADIUS_M * invP));
      g.properties = { op: Math.max(0.02, 0.28 * p), lop: Math.max(0.12, 0.9 * p), col: rCol };
      feats.push(g);
    }
    const edge = buildCircleGeoJson(r.lng, r.lat, REAGRUPAR_RADIUS_M);
    edge.properties = { op: 0, lop: 0.95, edge: 1, col: rCol };
    feats.push(edge);
    return { type: "FeatureCollection", features: feats };
  }

  function drawReagruparWaveFrame(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const r = tac.reagrupar;
    if (!r || !r.active) return;
    const rCol = r.colorHex || "#C5A869";
    const gj = buildReagruparWaveData(ctx, r, Date.now());
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-reagrupar-wave")) {
          m.getSource("az-reagrupar-wave").setData(gj);
          try {
            m.setPaintProperty("az-reagrupar-wave-fill", "fill-color", rCol);
            m.setPaintProperty("az-reagrupar-wave-line", "line-color", rCol);
          } catch (_) {}
        } else {
          m.addSource("az-reagrupar-wave", { type: "geojson", data: gj });
          m.addLayer({ id: "az-reagrupar-wave-fill", type: "fill", source: "az-reagrupar-wave", paint: { "fill-color": rCol, "fill-opacity": ["coalesce", ["get", "op"], 0.09] } });
          m.addLayer({ id: "az-reagrupar-wave-line", type: "line", source: "az-reagrupar-wave", paint: { "line-color": rCol, "line-width": ["case", ["==", ["get", "edge"], 1], 2.4, 1.5], "line-opacity": ["coalesce", ["get", "lop"], 0.55] } });
        }
      } catch (_) { scheduleStyleRehydrate(m); }
    });
  }

  function renderReagruparMarkers(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const rCol = (tac.reagrupar && tac.reagrupar.colorHex) ? tac.reagrupar.colorHex : "#C5A869";
    _reagMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _reagMarkers = [];
    const r = tac.reagrupar;
    if (!r || !r.active) return;
    tac.maps.forEach(function (m) {
      try {
        const el = document.createElement("div");
        el.className = "az-reagrupar-pin";
        el.style.cssText = "display:flex;flex-direction:column;align-items:center;cursor:pointer;z-index:22;";
        el.innerHTML =
          '<div style="padding:3px 8px;border-radius:6px;background:#0D0D0D;border:1.5px solid ' + rCol + ';color:' + rCol + ';font:900 10px system-ui,sans-serif;letter-spacing:.5px;box-shadow:0 3px 12px rgba(0,0,0,0.85);white-space:nowrap;">REAGRUPAR \u2022 ' + escapeHtmlTac(r.qra || "EQUIPE") + '</div>' +
          '<div style="width:2px;height:8px;background:' + rCol + ';"></div>' +
          '<svg width="30" height="30" viewBox="0 0 28 28" style="display:block;overflow:visible;">' +
            '<circle cx="14" cy="14" r="12" fill="#0D0D0D" fill-opacity="0.55" stroke="' + rCol + '" stroke-width="1.6" stroke-dasharray="6 4" style="transform-origin:14px 14px;animation:azReagruparSpin 3.2s linear infinite;"/>' +
            '<circle cx="14" cy="14" r="7.5" fill="none" stroke="' + rCol + '" stroke-width="1.5"/>' +
            '<circle cx="14" cy="14" r="3.2" fill="' + rCol + '" stroke="#0D0D0D" stroke-width="1.4"/>' +
          '</svg>';
        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (r.ownerUid === tac.myId) {
            cancelReagrupar(ctx, true);
            showToast("REAGRUPAR encerrado.", 2400);
          } else {
            generateRouteToTarget(r.lat, r.lng, "REAGRUPAR");
          }
        });
        _reagMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([r.lng, r.lat]).addTo(m));
      } catch (_) {}
    });
  }

  function startReagruparVibrationIfNeeded(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const r = tac.reagrupar;
    stopReagruparVibration(ctx);
    if (!r || !r.active || r.ownerUid === tac.myId || r.ackedByMe) return;
    vibrateAlertNative(REAGRUPAR_PATTERN);
    _reagVibTimer = setInterval(function () {
      const cur = tac.reagrupar;
      if (!cur || !cur.active || cur.ackedByMe || Date.now() - cur.ts > REAGRUPAR_TTL_MS) { stopReagruparVibration(ctx); return; }
      vibrateAlertNative(REAGRUPAR_PATTERN);
    }, REAGRUPAR_VIBRATE_MS);
  }

  function applyReagrupar(ctx, data, isOwner) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const prev = tac.reagrupar;
    const sameId = prev && prev.id === data.id;
    tac.reagrupar = {
      id: data.id, lat: data.lat, lng: data.lng, ts: data.ts || Date.now(),
      ownerUid: data.ownerUid, qra: data.qra || "OPERADOR",
      colorHex: data.colorHex || "#C5A869", active: true,
      ackedByMe: sameId ? Boolean(prev.ackedByMe) : Boolean(isOwner)
    };
    renderReagruparMarkers(ctx);
    if (_reagWaveTimer) clearInterval(_reagWaveTimer);
    drawReagruparWaveFrame(ctx);
    _reagWaveTimer = setInterval(drawReagruparWaveFrame, 100);
    if (!sameId) {
      if (!isOwner) {
        showToast("REAGRUPAR: " + tac.reagrupar.qra + " — gere a rota até o ponto de reagrupamento.", 7000, true);
        startReagruparVibrationIfNeeded(ctx);
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          try { navigator.vibrate(REAGRUPAR_PATTERN); } catch (_) {}
        }
        if (window.AzNotificationHub && typeof window.AzNotificationHub.playUrgentAlert === "function") {
          window.AzNotificationHub.playUrgentAlert({
            alertKind: "REAGRUPAR",
            qra: tac.reagrupar.qra,
            text: "REAGRUPAR acionado — gere a rota até o ponto."
          });
        } else if (window.AzNotificationHub && typeof window.AzNotificationHub.playGroupChimeIfHeadphones === "function") {
          window.AzNotificationHub.playGroupChimeIfHeadphones();
        }
      }
    } else if (!isOwner && !tac.reagrupar.ackedByMe && !_reagVibTimer) {
      startReagruparVibrationIfNeeded(ctx);
    }
  }

  function launchReagrupar(ctx, lat, lng) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) { showToast("Sem posição para lançar REAGRUPAR."); return false; }
    const activeCol = (typeof window.getActiveOperatorColorHex === "function" ? window.getActiveOperatorColorHex() : getColorHex(tac.myColorId)) || "#C5A869";
    const data = {
      id: "reagr_" + tac.myId + "_" + Date.now(),
      lat: lat, lng: lng, ts: Date.now(), ownerUid: tac.myId, qra: tac.myQra || "OPERADOR", colorHex: activeCol
    };
    applyReagrupar(ctx, data, true);
    broadcastPacket({ kind: "reagrupar", id: data.id, lat: lat, lng: lng, radiusM: REAGRUPAR_RADIUS_M, active: true, ownerUid: tac.myId, colorHex: activeCol });
    clearInterval(_reagRepubTimer);
    _reagRepubTimer = setInterval(function () {
      const r = tac.reagrupar;
      if (!r || !r.active || r.ownerUid !== tac.myId || Date.now() - r.ts > REAGRUPAR_TTL_MS) { clearInterval(_reagRepubTimer); return; }
      broadcastPacket({ kind: "reagrupar", id: r.id, lat: r.lat, lng: r.lng, radiusM: REAGRUPAR_RADIUS_M, active: true, ownerUid: r.ownerUid, ts: r.ts, colorHex: r.colorHex || activeCol });
    }, 45000);
    showToast("REAGRUPAR lançado — raio 800 m. Equipe notificada.", 4200, true);
    return true;
  }

  function cancelReagrupar(ctx, fromLocal) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const r = tac.reagrupar;
    stopReagruparVibration(ctx);
    clearReagruparVisuals(ctx);
    clearInterval(_reagRepubTimer);
    tac.reagrupar = null;
    if (fromLocal && r) broadcastPacket({ kind: "reagrupar_cancel", id: r.id });
  }

  function ackReagrupar(ctx, reason) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const r = tac.reagrupar;
    if (!r || !r.active || r.ackedByMe) return;
    r.ackedByMe = true;
    stopReagruparVibration(ctx);
    broadcastPacket({ kind: "reagrupar_ack", id: r.id, reason: reason || "route" });
    showToast("REAGRUPAR: rota gerada — alerta de vibração encerrado.", 3200);
  }

  function reagruparOnResume(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const r = tac.reagrupar;
    if (!r || !r.active) return;
    if (Date.now() - r.ts > REAGRUPAR_TTL_MS) { cancelReagrupar(ctx, false); return; }
    renderReagruparMarkers(ctx);
    if (!_reagWaveTimer) _reagWaveTimer = setInterval(drawReagruparWaveFrame, 100);
    if (r.ownerUid !== tac.myId && !r.ackedByMe && !_reagVibTimer) startReagruparVibrationIfNeeded(ctx);
  }

  function handleReagruparPacket(ctx, pkt) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (pkt.kind === "reagrupar" && pkt.active !== false && Number.isFinite(pkt.lat) && Number.isFinite(pkt.lng)) {
      if (Date.now() - (pkt.ts || Date.now()) > REAGRUPAR_TTL_MS) return;
      applyReagrupar(ctx, { id: pkt.id, lat: pkt.lat, lng: pkt.lng, ts: pkt.ts, ownerUid: pkt.ownerUid || pkt.uid, qra: pkt.qra, colorHex: pkt.colorHex || (tac.teammates && tac.teammates[pkt.ownerUid || pkt.uid] ? getColorHex(tac.teammates[pkt.ownerUid || pkt.uid].colorId) : "#C5A869") }, false);
    } else if (pkt.kind === "reagrupar_cancel") {
      if (tac.reagrupar && (!pkt.id || tac.reagrupar.id === pkt.id)) {
        cancelReagrupar(ctx, false);
        showToast("REAGRUPAR cancelado por " + (pkt.qra || "OPERADOR") + ".", 3200);
      }
    } else if (pkt.kind === "reagrupar_ack") {
      if (tac.reagrupar && tac.reagrupar.ownerUid === tac.myId && tac.reagrupar.id === pkt.id) {
        showToast((pkt.qra || "OPERADOR") + " a caminho do ponto de REAGRUPAR.", 2800);
      }
    }
  }

  function getLiveOperatorSnapshot(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const snap = (typeof window.azimuteGetLiveMotionSnapshot === "function") ? window.azimuteGetLiveMotionSnapshot() : null;
    const rtFix = (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.getLastFix === "function") ? window.AzRuntime.gps.getLastFix() : null;
    const lat = (snap && Number.isFinite(snap.lat)) ? snap.lat
      : (tac.myPos && Number.isFinite(tac.myPos.lat)) ? tac.myPos.lat
      : (rtFix && Number.isFinite(rtFix.lat)) ? rtFix.lat
      : (typeof window.azimuteLastGeoLat === "number" ? window.azimuteLastGeoLat : null);
    const lng = (snap && Number.isFinite(snap.lng)) ? snap.lng
      : (tac.myPos && Number.isFinite(tac.myPos.lng)) ? tac.myPos.lng
      : (rtFix && Number.isFinite(rtFix.lng)) ? rtFix.lng
      : (typeof window.azimuteLastGeoLon === "number" ? window.azimuteLastGeoLon : null);
    const speedMps = (snap && Number.isFinite(snap.speedMps)) ? snap.speedMps
      : (rtFix && Number.isFinite(rtFix.speed) && rtFix.speed >= 0) ? rtFix.speed : 0;
    const travelMode = (snap && snap.travelMode) || (typeof window.azimuteGetTravelMode === "function" ? window.azimuteGetTravelMode() : null);
    return {
      lat: lat,
      lng: lng,
      speedMps: speedMps,
      stalledSinceMs: (snap && snap.stalledSinceMs) ? snap.stalledSinceMs : 0,
      travelMode: (travelMode === "carro" || travelMode === "moto") ? "embarcado" : (travelMode === "pe" ? "pe" : null)
    };
  }

  function resolveOriginForPontoFuturo(ctx, pf) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const live = getLiveOperatorSnapshot(ctx);
    if (!pf || pf.ownerUid === tac.myId) {
      if (Number.isFinite(live.lat) && Number.isFinite(live.lng)) {
        return { lat: live.lat, lng: live.lng, speedMps: live.speedMps, stalledSinceMs: live.stalledSinceMs, isSelf: true };
      }
    }
    const mate = (pf && pf.ownerUid && tac.teammates) ? tac.teammates[pf.ownerUid] : null;
    if (mate && Number.isFinite(mate.lat) && Number.isFinite(mate.lng)) {
      const mateSpd = Number.isFinite(Number(mate.speedMps)) ? Number(mate.speedMps)
        : (Number.isFinite(Number(mate.speedKmh)) ? Number(mate.speedKmh) / 3.6 : 0);
      return { lat: mate.lat, lng: mate.lng, speedMps: mateSpd, stalledSinceMs: 0, isSelf: false };
    }
    if (Number.isFinite(live.lat) && Number.isFinite(live.lng)) {
      return { lat: live.lat, lng: live.lng, speedMps: live.speedMps, stalledSinceMs: live.stalledSinceMs, isSelf: true };
    }
    return null;
  }

  function getPontoFuturoLinkState(ctx, pf) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const netOffline = isLocalNetworkOffline();
    const wsUp = !netOffline && Boolean(tac.ws && tac.ws.readyState === 1);
    const bcUp = Boolean(tac.bc);
    const hasMeshCodec = Boolean(window.AzMeshCodec);
    const radioBridge = window.AzRadioConverter || window.AzRadioBridge || null;
    const radioActive = Boolean(
      (pf && pf.viaMesh) ||
      (radioBridge && (radioBridge.isActive || radioBridge.connected || (typeof radioBridge.getState === "function" && radioBridge.getState() && radioBridge.getState().active))) ||
      (hasMeshCodec && (window.AzMeshCodec.active || window.AzMeshCodec.rxCount > 0 || window.AzMeshCodec.txCount > 0))
    );
    const mate = (pf && pf.ownerUid && pf.ownerUid !== tac.myId && tac.teammates) ? tac.teammates[pf.ownerUid] : null;
    const mateFailed = Boolean(mate && (mate.enlaceFailed || mate.offline));

    const lteLabel = wsUp ? "4G ATIVO" : (!netOffline && tac.roomCode ? "4G RECONECTANDO" : (bcUp ? "REDE LOCAL" : "4G OFFLINE"));
    const lteColor = wsUp ? "#4ADE80" : (!netOffline && (tac.roomCode || bcUp) ? "#C5A869" : "#EF4444");
    const radioLabel = (pf && pf.viaMesh)
      ? "RADIO AFSK RX (TTL=2)"
      : (radioActive ? "RADIO AFSK K1 ATIVO" : (hasMeshCodec ? "RADIO AFSK PRONTO" : "RADIO EM ESPERA"));
    const radioColor = (radioActive || (pf && pf.viaMesh)) ? "#4ADE80" : (hasMeshCodec ? "#C5A869" : "#9CA3AF");
    const summary = mateFailed
      ? "INTEGRANTE SEM RESPOSTA 60S"
      : (wsUp && hasMeshCodec ? "HIBRIDO 4G + AFSK PRONTO" : (wsUp ? "ENLACE 4G ESTAVEL" : (hasMeshCodec ? "MODO OFF-GRID AFSK" : "MODO LOCAL")));

    return {
      wsUp: wsUp,
      radioReady: hasMeshCodec || radioActive,
      lteLabel: lteLabel,
      lteColor: lteColor,
      radioLabel: radioLabel,
      radioColor: radioColor,
      mateFailed: mateFailed,
      summary: summary
    };
  }

  function dispatchPontoFuturoRadioMesh(ctx, pf, actionKind) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    try {
      const codec = window.AzMeshCodec;
      if (!codec) return false;
      const frame = {
        type: "PONTO_FUTURO",
        kind: actionKind || "PONTO_FUTURO",
        uid: pf.ownerUid || tac.myId,
        qra: pf.qra || tac.myQra || "OP",
        lat: pf.lat,
        lng: pf.lng,
        colorId: pf.colorId || tac.myColorId || "ouro",
        converge: actionKind === "ponto_futuro_convergir",
        ttl: 2,
        ts: pf.ts || Date.now()
      };
      if (typeof codec.transmitPontoFuturo === "function") { codec.transmitPontoFuturo(frame); return true; }
      if (typeof codec.sendPacket === "function") { codec.sendPacket(frame); return true; }
      if (typeof codec.transmitPacket === "function") { codec.transmitPacket(frame); return true; }
      if (typeof codec.encodeFrame === "function" && typeof codec.emitAudioBurst === "function") {
        const pcm = codec.encodeFrame(frame);
        if (pcm) { codec.emitAudioBurst(pcm); return true; }
      }
    } catch (_) {}
    return false;
  }

  function computeMetricsForPf(ctx, pf) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const orig = resolveOriginForPontoFuturo(ctx, pf);
    const directDistM = orig ? calcDistAndBearing(orig.lat, orig.lng, pf.lat, pf.lng).dist : (Number(pf.routeDistanceM) || 0);
    const bearingDeg = orig ? Math.round(calcDistAndBearing(orig.lat, orig.lng, pf.lat, pf.lng).bearing) : 0;
    const distM = (Number.isFinite(pf.routeDistanceM) && pf.routeDistanceM > 0 && orig && pf._lastRouteOrig
      && calcDistAndBearing(orig.lat, orig.lng, pf._lastRouteOrig.lat, pf._lastRouteOrig.lng).dist < 40)
      ? Math.max(directDistM, pf.routeDistanceM)
      : Math.round(directDistM);
    const spdMps = orig ? orig.speedMps : 0;
    const stalledSinceMs = orig ? orig.stalledSinceMs : 0;
    if (window.AzDeslocamento && typeof window.AzDeslocamento.computePontoFuturoMetrics === "function") {
      const m = window.AzDeslocamento.computePontoFuturoMetrics({
        distanceM: distM,
        gpsSpeedMps: spdMps,
        mode: pf.mode || "pe",
        stalledSinceMs: stalledSinceMs,
        nowMs: Date.now()
      });
      m.bearingDeg = bearingDeg;
      return m;
    }
    const stdMps = (pf.mode === "embarcado") ? 11.11 : 1.39;
    const eff = spdMps >= 0.42 ? spdMps : stdMps;
    const etaSec = distM <= 5 ? 0 : Math.max(1, Math.round(distM / eff));
    const etaMin = Math.max(1, Math.round(etaSec / 60));
    return {
      distanceM: Math.round(distM),
      bearingDeg: bearingDeg,
      mode: pf.mode || "pe",
      realSpeedMps: spdMps,
      realSpeedKmh: Math.round(spdMps * 36) / 10,
      hasMovingSpeed: spdMps >= 0.42,
      etaDynamicSec: etaSec,
      etaDynamicLabel: distM <= 5 ? "NO DESTINO" : (etaMin + " min"),
      etaFootLabel: Math.max(1, Math.round(distM / 1.39 / 60)) + " min",
      etaVehicleLabel: Math.max(1, Math.round(distM / 11.11 / 60)) + " min",
      stopAlert: false,
      stalledSec: 0,
      paceComparisonText: "Ritmo padrao calculado"
    };
  }

  async function traceAndRenderPontoFuturoRoute(ctx, pf, forceRetrace) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!pf || !pf.active) return;
    const orig = resolveOriginForPontoFuturo(ctx, pf);
    const sKey = sanitizePfKey(pf.ownerUid);
    if (!orig) {
      renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, [], pf.colorHex, true);
      return;
    }
    if (!forceRetrace && Array.isArray(pf.routeCoords) && pf.routeCoords.length >= 2 && pf._lastRouteOrig) {
      const moved = calcDistAndBearing(orig.lat, orig.lng, pf._lastRouteOrig.lat, pf._lastRouteOrig.lng).dist;
      if (moved < 25 && pf._lastRouteMode === pf.mode) {
        renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, pf.routeCoords, pf.colorHex, true, "PF " + (pf.qra || ""), null, 3.5);
        return;
      }
    }
    pf._lastRouteOrig = { lat: orig.lat, lng: orig.lng };
    pf._lastRouteMode = pf.mode;
    if (window.AzDeslocamento && typeof window.AzDeslocamento.tracePontoFuturoRoute === "function") {
      try {
        const rt = await window.AzDeslocamento.tracePontoFuturoRoute(orig.lat, orig.lng, pf.lat, pf.lng, pf.mode);
        if (rt && rt.ok && Array.isArray(rt.coordsLngLat) && rt.coordsLngLat.length >= 2) {
          pf.routeCoords = rt.coordsLngLat;
          pf.routeDistanceM = rt.distanceM;
          pf.routeSource = rt.source || "osrm";
          renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, pf.routeCoords, pf.colorHex, true, "PF " + (pf.qra || ""), null, 3.5);
          if (tac.activePontoFuturoUid === pf.ownerUid) refreshPontoFuturoCardMetrics(ctx);
          renderPontoFuturoMarkers(ctx);
          return;
        }
      } catch (_) {}
    }
    pf.routeCoords = [[orig.lng, orig.lat], [pf.lng, pf.lat]];
    pf.routeDistanceM = Math.round(calcDistAndBearing(orig.lat, orig.lng, pf.lat, pf.lng).dist);
    pf.routeSource = "direta";
    renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, pf.routeCoords, pf.colorHex, true, "PF " + (pf.qra || ""), null, 3.5);
  }

  function clearConvergenceLines(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    _pfConvergenceKeys.forEach(function (k) {
      renderLineOnMaps("az-pf-conv-" + k, "az-pf-conv-ln-" + k, [], "#C5A869", true);
    });
    _pfConvergenceKeys = [];
  }

  async function drawTeamConvergenceCorridors(ctx, pf) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!pf || !pf.active) return 0;
    clearConvergenceLines(ctx);
    const participants = [];
    const live = getLiveOperatorSnapshot(ctx);
    if (Number.isFinite(live.lat) && Number.isFinite(live.lng)) {
      participants.push({
        uid: tac.myId,
        qra: tac.myQra || "EU",
        lat: live.lat,
        lng: live.lng,
        colorHex: resolveMemberColorHex(tac.myId, null, tac.myColorId)
      });
    }
    if (tac.teammates && typeof tac.teammates === "object") {
      Object.keys(tac.teammates).forEach(function (uid) {
        const m = tac.teammates[uid];
        if (!m || uid === tac.myId || !Number.isFinite(m.lat) || !Number.isFinite(m.lng)) return;
        participants.push({
          uid: uid,
          qra: m.qra || "INTEGRANTE",
          lat: m.lat,
          lng: m.lng,
          colorHex: resolveMemberColorHex(uid, m.colorHex, m.colorId)
        });
      });
    }
    for (let i = 0; i < participants.length; i++) {
      const p = participants[i];
      const cKey = sanitizePfKey(p.uid);
      _pfConvergenceKeys.push(cKey);
      let coords = [[p.lng, p.lat], [pf.lng, pf.lat]];
      if (window.AzDeslocamento && typeof window.AzDeslocamento.tracePontoFuturoRoute === "function") {
        try {
          const rt = await window.AzDeslocamento.tracePontoFuturoRoute(p.lat, p.lng, pf.lat, pf.lng, pf.mode || "pe");
          if (rt && rt.ok && Array.isArray(rt.coordsLngLat) && rt.coordsLngLat.length >= 2) coords = rt.coordsLngLat;
        } catch (_) {}
      }
      renderLineOnMaps("az-pf-conv-" + cKey, "az-pf-conv-ln-" + cKey, coords, p.colorHex, true, "CONV " + p.qra, null, 2.8);
    }
    return participants.length;
  }

  function renderPontoFuturoMarkers(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    _pfMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _pfMarkers = [];
    const entries = Object.values(tac.pontosFuturos || {}).filter(function (p) {
      return p && p.active && Number.isFinite(p.lat) && Number.isFinite(p.lng) && (Date.now() - (p.ts || 0) <= PONTO_FUTURO_TTL_MS);
    });
    if (!entries.length || !window.maplibregl) return;
    tac.maps.forEach(function (m) {
      entries.forEach(function (pf) {
        try {
          const col = pf.colorHex || "#C5A869";
          const met = computeMetricsForPf(ctx, pf);
          const distTxt = formatDistance(met.distanceM);
          const el = document.createElement("div");
          el.className = "az-ponto-futuro-pin";
          el.setAttribute("data-pf-uid", pf.ownerUid || "");
          el.style.cssText = "display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;";
          el.innerHTML =
            '<div style="display:flex;align-items:center;gap:5px;padding:3px 8px;border-radius:6px;background:#0D0D0D;border:1.8px solid ' + col + ';color:#F5F5F5;font:800 10px system-ui,sans-serif;letter-spacing:.5px;box-shadow:0 3px 12px rgba(0,0,0,0.75);">' +
              '<svg width="11" height="11" viewBox="0 0 16 16" fill="none" style="flex-shrink:0;"><polygon points="8,1 15,8 8,15 1,8" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.3"/><circle cx="8" cy="8" r="2" fill="#0D0D0D"/></svg>' +
              '<span style="color:' + col + ';">DESTINO</span>' +
              '<span style="color:#C5A869;font-family:monospace;font-size:9.5px;">' + escapeHtmlTac(distTxt) + ' • ' + escapeHtmlTac(met.etaDynamicLabel) + '</span>' +
            '</div>' +
            '<div style="width:2.5px;height:12px;background:' + col + ';box-shadow:0 0 4px #0D0D0D;"></div>' +
            '<svg width="16" height="16" viewBox="0 0 16 16" style="margin-top:-2px;"><polygon points="8,1 15,8 8,15 1,8" fill="' + col + '" stroke="#0D0D0D" stroke-width="2"/></svg>' +
            '<div style="margin-top:1px;padding:1px 5px;border-radius:4px;background:rgba(13,13,13,0.88);border:1px solid #262626;font:800 9px system-ui,sans-serif;color:' + col + ';letter-spacing:.4px;">' +
              escapeHtmlTac(pf.qra || "INTEGRANTE") +
            '</div>';
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            openPontoFuturoCard(ctx, pf.ownerUid);
          });
          _pfMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([pf.lng, pf.lat]).addTo(m));
        } catch (_) {}
      });
    });
  }

  function ensurePontoFuturoCardDom(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (typeof document === "undefined") return null;
    let card = document.getElementById("azPontoFuturoCard");
    if (card) return card;
    card = document.createElement("aside");
    card.id = "azPontoFuturoCard";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Cartao Destino");
    card.style.cssText = [
      "position:fixed",
      "right:12px",
      "bottom:calc(78px + env(safe-area-inset-bottom, 0px))",
      "width:min(356px, calc(100vw - 24px))",
      "max-height:calc(100vh - 120px)",
      "overflow-y:auto",
      "z-index:99980",
      "background:#0D0D0D",
      "border:1.5px solid #C5A869",
      "border-radius:12px",
      "padding:11px 12px",
      "color:#F5F5F5",
      "font-family:system-ui,-apple-system,sans-serif",
      "box-shadow:0 12px 34px rgba(0,0,0,0.82)",
      "display:none"
    ].join(";");
    document.body.appendChild(card);
    return card;
  }

  function closePontoFuturoCard(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    tac.activePontoFuturoUid = null;
    if (typeof document !== "undefined") {
      const card = document.getElementById("azPontoFuturoCard");
      if (card) card.style.display = "none";
    }
  }

  async function loadStreetViewIntoCard(ctx, pf, bearingDeg) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (typeof document === "undefined" || !pf) return;
    const imgEl = document.getElementById("azPfStreetViewImg");
    const badgeEl = document.getElementById("azPfStreetViewBadge");
    const roadEl = document.getElementById("azPfStreetViewRoad");
    if (!imgEl) return;

    const roadCtx = (typeof window.azimuteInspectSectorRoadContext === "function")
      ? window.azimuteInspectSectorRoadContext(pf.lat, pf.lng)
      : { roadName: "", isAlley: false };
    pf.roadName = roadCtx.roadName || pf.roadName || "";
    pf.isAlley = Boolean(roadCtx.isAlley);

    if (window.AzDeslocamento && typeof window.AzDeslocamento.resolveStreetViewPreview === "function") {
      const sv = await window.AzDeslocamento.resolveStreetViewPreview(pf.lat, pf.lng, {
        roadName: pf.roadName,
        isAlley: pf.isAlley,
        bearingDeg: bearingDeg || 0,
        colorHex: pf.colorHex
      });
      if (tac.activePontoFuturoUid !== pf.ownerUid) return;
      if (sv && sv.imageUrl) {
        imgEl.onerror = function () {
          if (window.AzDeslocamento && typeof window.AzDeslocamento.buildSectorSchematicSvgDataUrl === "function") {
            imgEl.onerror = null;
            imgEl.src = window.AzDeslocamento.buildSectorSchematicSvgDataUrl(pf.lat, pf.lng, {
              isAlley: true,
              roadName: pf.roadName || "Fallback Viela / Cache Local",
              bearingDeg: bearingDeg || 0,
              colorHex: pf.colorHex
            });
            if (badgeEl) badgeEl.textContent = "FALLBACK VIELA • ESQUEMA LOCAL";
          }
        };
        imgEl.src = sv.imageUrl;
      }
      if (badgeEl) {
        badgeEl.textContent = sv.label || (sv.isAlleyFallback ? "FALLBACK VIELA" : "STREET VIEW");
        badgeEl.style.borderColor = sv.isAlleyFallback ? "#C5A869" : "#4ADE80";
        badgeEl.style.color = sv.isAlleyFallback ? "#C5A869" : "#4ADE80";
      }
      if (roadEl) {
        roadEl.textContent = (sv.roadName || pf.roadName || (pf.lat.toFixed(5) + ", " + pf.lng.toFixed(5)));
      }
    }
  }

  function refreshPontoFuturoCardMetrics(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (typeof document === "undefined" || !tac.activePontoFuturoUid) return;
    const pf = tac.pontosFuturos && tac.pontosFuturos[tac.activePontoFuturoUid];
    const card = document.getElementById("azPontoFuturoCard");
    if (!pf || !pf.active || !card || card.style.display === "none") return;

    const met = computeMetricsForPf(ctx, pf);
    const link = getPontoFuturoLinkState(ctx, pf);
    const setTxt = function (id, val) { const el = document.getElementById(id); if (el) el.textContent = val; };

    setTxt("azPfDistVal", formatDistance(met.distanceM) + " • AZ " + String(met.bearingDeg || 0).padStart(3, "0") + "°");
    setTxt("azPfEtaVal", met.etaDynamicLabel);
    setTxt("azPfSpeedCompare", met.paceComparisonText);
    setTxt("azPfStdCompare", "Padrao A pe (5 km/h): " + met.etaFootLabel + "  |  Embarcado (40 km/h): " + met.etaVehicleLabel);
    setTxt("azPfRouteSrc", "ROTA: " + String(pf.routeSource || "AUTO").toUpperCase());

    const stopBanner = document.getElementById("azPfStopAlert");
    if (stopBanner) {
      stopBanner.style.display = met.stopAlert ? "flex" : "none";
      if (met.stopAlert) {
        stopBanner.textContent = "ALERTA DE PARADA: SEM DESLOCAMENTO HA " + met.stalledSec + "S";
      }
    }

    const lteEl = document.getElementById("azPfLink4g");
    if (lteEl) { lteEl.textContent = link.lteLabel; lteEl.style.color = link.lteColor; }
    const radEl = document.getElementById("azPfLinkRadio");
    if (radEl) { radEl.textContent = link.radioLabel; radEl.style.color = link.radioColor; }
    const sumEl = document.getElementById("azPfLinkSummary");
    if (sumEl) { sumEl.textContent = link.summary; sumEl.style.color = link.mateFailed ? "#EF4444" : "#C5A869"; }
  }

  function openPontoFuturoCard(ctx, ownerUid) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const pf = tac.pontosFuturos && tac.pontosFuturos[ownerUid];
    if (!pf || !pf.active) return;
    tac.activePontoFuturoUid = ownerUid;
    const card = ensurePontoFuturoCardDom(ctx);
    if (!card) return;

    const col = pf.colorHex || "#C5A869";
    const met = computeMetricsForPf(ctx, pf);
    const isMine = pf.ownerUid === tac.myId;
    const distLabel = formatDistance(met.distanceM);

    card.style.borderColor = col;
    card.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:6px;border-bottom:1px solid #262626;">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
          '<svg width="16" height="16" viewBox="0 0 20 20" style="flex-shrink:0;"><polygon points="10,1 19,10 10,19 1,10" fill="' + col + '" stroke="#C5A869" stroke-width="1.4"/><circle cx="10" cy="10" r="2.6" fill="#0D0D0D"/></svg>' +
          '<div style="min-width:0;">' +
            '<div style="font-size:11.5px;font-weight:900;letter-spacing:.5px;color:' + col + ';white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">DESTINO • ' + escapeHtmlTac(pf.roadName || pf.qra || "MARCADO") + '</div>' +
            '<div style="font-size:10px;font-family:monospace;color:#8E8E93;">Autor: ' + escapeHtmlTac(pf.qra || "Integrante") + ' • ' + escapeHtmlTac(distLabel) + '</div>' +
          '</div>' +
        '</div>' +
        '<button type="button" id="azPfCloseBtn" aria-label="Fechar" style="width:26px;height:26px;border-radius:7px;border:1px solid #2A2A2A;background:#161616;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-weight:900;">×</button>' +
      '</div>' +
      '<div style="display:flex;gap:6px;margin-top:8px;">' +
        '<button type="button" id="azPfMyRouteBtn" style="flex:1;padding:8px 10px;border-radius:8px;border:none;background:#C5A869;color:#0D0D0D;font:800 11px system-ui,sans-serif;cursor:pointer;">Tra\u00E7ar rota at\u00E9 aqui</button>' +
        (isMine ? '<button type="button" id="azPfRemoveBtn" style="padding:8px 10px;border-radius:8px;border:1px solid #EF4444;background:#161616;color:#EF4444;font:800 10.5px system-ui,sans-serif;cursor:pointer;">Remover</button>' : '') +
      '</div>';

    card.style.display = "block";

    const closeBtn = document.getElementById("azPfCloseBtn");
    if (closeBtn) closeBtn.onclick = closePontoFuturoCard;

    const myRouteBtn = document.getElementById("azPfMyRouteBtn");
    if (myRouteBtn) {
      myRouteBtn.onclick = function () {
        closePontoFuturoCard(ctx);
        generateRouteToTarget(pf.lat, pf.lng, pf.roadName || ("DESTINO • " + (pf.qra || "EQUIPE")));
      };
    }

    const remBtn = document.getElementById("azPfRemoveBtn");
    if (remBtn) {
      remBtn.onclick = function () { cancelPontoFuturo(ctx, pf.ownerUid, true); };
    }
  }

  function ensurePontoFuturoTickLoop(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (_pfTickTimer) return;
    _pfTickTimer = setInterval(function () {
      const list = Object.values(tac.pontosFuturos || {});
      const anyActive = list.some(function (p) { return p && p.active; });
      if (!anyActive) {
        clearInterval(_pfTickTimer);
        _pfTickTimer = null;
        return;
      }
      if (typeof document !== "undefined" && document.hidden) return;
      refreshPontoFuturoCardMetrics(ctx);
      renderPontoFuturoMarkers(ctx);
    }, 2500);
    if (_pfTickTimer && typeof _pfTickTimer.unref === "function") _pfTickTimer.unref();
  }

  function applyPontoFuturo(ctx, data, isLocalLaunch) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!data || !Number.isFinite(data.lat) || !Number.isFinite(data.lng)) return null;
    const ownerUid = data.ownerUid || tac.myId;
    const prev = tac.pontosFuturos[ownerUid];
    const live = getLiveOperatorSnapshot(ctx);
    const defaultMode = data.mode || live.travelMode || (live.speedMps >= 3.2 ? "embarcado" : "pe");
    const colorHex = resolveMemberColorHex(ownerUid, data.colorHex, data.colorId);

    const pf = {
      id: data.id || ("pf_" + ownerUid + "_" + Date.now()),
      ownerUid: ownerUid,
      safeKey: sanitizePfKey(ownerUid),
      qra: data.qra || (ownerUid === tac.myId ? (tac.myQra || "EU") : "INTEGRANTE"),
      lat: Number(data.lat),
      lng: Number(data.lng),
      colorId: data.colorId || (ownerUid === tac.myId ? tac.myColorId : null) || "ouro",
      colorHex: colorHex,
      mode: (defaultMode === "carro" || defaultMode === "embarcado") ? "embarcado" : "pe",
      viaMesh: Boolean(data.viaMesh),
      ts: data.ts || Date.now(),
      active: true,
      routeCoords: (prev && prev.id === data.id && prev.routeCoords) ? prev.routeCoords : [],
      routeDistanceM: (prev && prev.id === data.id && prev.routeDistanceM) ? prev.routeDistanceM : 0,
      routeSource: (prev && prev.id === data.id && prev.routeSource) ? prev.routeSource : "calculando"
    };

    tac.pontosFuturos[ownerUid] = pf;
    renderPontoFuturoMarkers(ctx);
    traceAndRenderPontoFuturoRoute(ctx, pf, true);
    ensurePontoFuturoTickLoop(ctx);

    if (isLocalLaunch || data.openCard) {
      openPontoFuturoCard(ctx, ownerUid);
    } else if (tac.activePontoFuturoUid === ownerUid) {
      openPontoFuturoCard(ctx, ownerUid);
    }
    return pf;
  }

  function launchPontoFuturo(ctx, lat, lng, opts) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      showToast("Coordenada indisponivel para marcar Ponto Futuro.");
      return null;
    }
    const o = (opts && typeof opts === "object") ? opts : {};
    const pf = applyPontoFuturo(ctx, {
      id: "pf_" + tac.myId + "_" + Date.now(),
      ownerUid: tac.myId,
      qra: tac.myQra || "EU",
      lat: lat,
      lng: lng,
      colorId: tac.myColorId,
      colorHex: getColorHex(tac.myColorId),
      mode: o.mode || null,
      ts: Date.now()
    }, o.openCard !== false);

    if (pf) {
      broadcastPacket({
        kind: "ponto_futuro",
        id: pf.id,
        ownerUid: pf.ownerUid,
        qra: pf.qra,
        lat: pf.lat,
        lng: pf.lng,
        colorId: pf.colorId,
        colorHex: pf.colorHex,
        mode: pf.mode,
        active: true,
        urgentQueue: true,
        ts: pf.ts
      });
      dispatchPontoFuturoRadioMesh(ctx, pf, "PONTO_FUTURO");
      showToast("Destino compartilhado com a sala.", 2600);
    }
    return pf;
  }

  function cancelPontoFuturo(ctx, ownerUid, broadcastCancel) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const uid = ownerUid || tac.myId;
    const pf = tac.pontosFuturos && tac.pontosFuturos[uid];
    const sKey = sanitizePfKey(uid);
    renderLineOnMaps("az-pf-rt-" + sKey, "az-pf-rt-ln-" + sKey, [], "#C5A869", true);
    clearConvergenceLines(ctx);
    if (pf) {
      pf.active = false;
      delete tac.pontosFuturos[uid];
    }
    if (tac.activePontoFuturoUid === uid) closePontoFuturoCard(ctx);
    renderPontoFuturoMarkers(ctx);
    if (broadcastCancel && pf) {
      broadcastPacket({ kind: "ponto_futuro_cancel", id: pf.id, ownerUid: uid });
    }
  }

  async function triggerPontoFuturoConvergence(ctx, ownerUid) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    const uid = ownerUid || tac.activePontoFuturoUid || tac.myId;
    const pf = tac.pontosFuturos && tac.pontosFuturos[uid];
    if (!pf || !pf.active) return false;

    const totalCorridors = await drawTeamConvergenceCorridors(ctx, pf);
    const pktSent = broadcastPacket({
      kind: "ponto_futuro_convergir",
      id: pf.id,
      ownerUid: pf.ownerUid,
      qra: pf.qra,
      lat: pf.lat,
      lng: pf.lng,
      colorId: pf.colorId,
      colorHex: pf.colorHex,
      mode: pf.mode,
      urgentQueue: true,
      ts: Date.now()
    });
    const meshSent = dispatchPontoFuturoRadioMesh(ctx, pf, "ponto_futuro_convergir");
    generateRouteToTarget(pf.lat, pf.lng, "CONVERGENCIA • " + (pf.qra || "PONTO FUTURO"));
    const chanNote = (pktSent && meshSent) ? "4G + Radio AFSK" : (pktSent ? "4G" : (meshSent ? "Radio AFSK" : "mapa local"));
    showToast("Convergencia acionada (" + totalCorridors + " vetor(es) • " + chanNote + ").", 3800);
    return true;
  }

  function handlePontoFuturoPacket(ctx, pkt) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!pkt || typeof pkt !== "object") return;
    const ownerUid = pkt.ownerUid || pkt.uid;
    if (!ownerUid) return;
    if (pkt.kind === "ponto_futuro_cancel") {
      cancelPontoFuturo(ctx, ownerUid, false);
      showToast("Destino removido por " + (pkt.qra || "integrante") + ".", 2400);
      return;
    }
    if (!Number.isFinite(Number(pkt.lat)) || !Number.isFinite(Number(pkt.lng))) return;
    if (Date.now() - (pkt.ts || Date.now()) > PONTO_FUTURO_TTL_MS) return;

    const pf = applyPontoFuturo(ctx, {
      id: pkt.id,
      ownerUid: ownerUid,
      qra: pkt.qra,
      lat: Number(pkt.lat),
      lng: Number(pkt.lng),
      colorId: pkt.colorId,
      colorHex: pkt.colorHex,
      mode: pkt.mode,
      viaMesh: Boolean(pkt.viaMesh),
      ts: pkt.ts || Date.now(),
      openCard: false
    }, false);

    if (pkt.kind === "ponto_futuro_convergir" && pf && ownerUid !== tac.myId) {
      drawTeamConvergenceCorridors(ctx, pf);
      showToast("CONVERGENCIA SOLICITADA POR " + (pf.qra || "EQUIPE") + " — selecione o modo para iniciar rota.", 5200, true);
      if (window.AzNotificationHub && typeof window.AzNotificationHub.playGroupChimeIfHeadphones === "function") {
        window.AzNotificationHub.playGroupChimeIfHeadphones();
      }
      generateRouteToTarget(pf.lat, pf.lng, "CONVERGENCIA • " + (pf.qra || "EQUIPE"));
    } else if (pf && ownerUid !== tac.myId) {
      showToast("Destino recebido de " + (pf.qra || "integrante") + ".", 2600);
    }
  }

  function pontoFuturoOnResume(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    Object.keys(tac.pontosFuturos || {}).forEach(function (uid) {
      const pf = tac.pontosFuturos[uid];
      if (!pf || !pf.active || Date.now() - (pf.ts || 0) > PONTO_FUTURO_TTL_MS) {
        cancelPontoFuturo(ctx, uid, false);
      } else {
        traceAndRenderPontoFuturoRoute(ctx, pf, false);
      }
    });
    renderPontoFuturoMarkers(ctx);
    refreshPontoFuturoCardMetrics(ctx);
  }

  function ingestMeshPontoFuturoFrame(ctx, frame) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, getActiveMap = ctx.getActiveMap, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, updateBloodhoundVector = ctx.updateBloodhoundVector, publishK9Share = ctx.publishK9Share, renderK9DiscreetPill = ctx.renderK9DiscreetPill, calcDistAndBearing = ctx.calcDistAndBearing, escapeHtmlTac = ctx.escapeHtmlTac, isMapTabVisible = ctx.isMapTabVisible, getMyCallsign = ctx.getMyCallsign, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, vibrateAlertNative = ctx.vibrateAlertNative, playTone = ctx.playTone, getEffectiveMyStatus = ctx.getEffectiveMyStatus, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, renderLineOnMaps = ctx.renderLineOnMaps, decimateCoords = ctx.decimateCoords, formatDistance = ctx.formatDistance, formatEtaMinText = ctx.formatEtaMinText, resolveMemberColorHex = ctx.resolveMemberColorHex;
    if (!frame || typeof frame !== "object") return;
    const fType = String(frame.type || frame.kind || "").toUpperCase();
    if (fType !== "PONTO_FUTURO" && fType !== "PONTO_FUTURO_CONVERGIR") return;
    handlePontoFuturoPacket(ctx, {
      kind: (frame.converge || fType === "PONTO_FUTURO_CONVERGIR") ? "ponto_futuro_convergir" : "ponto_futuro",
      id: frame.id || ("pf_mesh_" + (frame.uid || "rx") + "_" + (frame.seq || Date.now())),
      ownerUid: frame.uid || frame.ownerUid || "mesh_peer",
      qra: frame.qra || "RADIO",
      lat: Number(frame.lat),
      lng: Number(frame.lng),
      colorId: frame.colorId,
      viaMesh: true,
      ts: frame.ts || Date.now()
    });
  }

  global.AzConvergenceAlerts = {
    sanitizePfKey: sanitizePfKey,
    resolveMemberColorHex: resolveMemberColorHex,
    getConvergenceLinkState: getConvergenceLinkState,
    setBloodhoundTarget: setBloodhoundTarget,
    removeBloodhoundTargetById: removeBloodhoundTargetById,
    isUidTrackedByBloodhound: isUidTrackedByBloodhound,
    refreshMatePinsK9State: refreshMatePinsK9State,
    toggleBloodhoundForMate: toggleBloodhoundForMate,
    renderEdgeIndicators: renderEdgeIndicators,
    checkReagruparProximity: checkReagruparProximity,
    stopReagruparVibration: stopReagruparVibration,
    clearReagruparVisuals: clearReagruparVisuals,
    buildReagruparWaveData: buildReagruparWaveData,
    drawReagruparWaveFrame: drawReagruparWaveFrame,
    renderReagruparMarkers: renderReagruparMarkers,
    startReagruparVibrationIfNeeded: startReagruparVibrationIfNeeded,
    applyReagrupar: applyReagrupar,
    launchReagrupar: launchReagrupar,
    cancelReagrupar: cancelReagrupar,
    ackReagrupar: ackReagrupar,
    reagruparOnResume: reagruparOnResume,
    handleReagruparPacket: handleReagruparPacket,
    getLiveOperatorSnapshot: getLiveOperatorSnapshot,
    resolveOriginForPontoFuturo: resolveOriginForPontoFuturo,
    getPontoFuturoLinkState: getPontoFuturoLinkState,
    dispatchPontoFuturoRadioMesh: dispatchPontoFuturoRadioMesh,
    computeMetricsForPf: computeMetricsForPf,
    traceAndRenderPontoFuturoRoute: traceAndRenderPontoFuturoRoute,
    clearConvergenceLines: clearConvergenceLines,
    drawTeamConvergenceCorridors: drawTeamConvergenceCorridors,
    renderPontoFuturoMarkers: renderPontoFuturoMarkers,
    ensurePontoFuturoCardDom: ensurePontoFuturoCardDom,
    closePontoFuturoCard: closePontoFuturoCard,
    loadStreetViewIntoCard: loadStreetViewIntoCard,
    refreshPontoFuturoCardMetrics: refreshPontoFuturoCardMetrics,
    openPontoFuturoCard: openPontoFuturoCard,
    ensurePontoFuturoTickLoop: ensurePontoFuturoTickLoop,
    applyPontoFuturo: applyPontoFuturo,
    launchPontoFuturo: launchPontoFuturo,
    cancelPontoFuturo: cancelPontoFuturo,
    triggerPontoFuturoConvergence: triggerPontoFuturoConvergence,
    handlePontoFuturoPacket: handlePontoFuturoPacket,
    pontoFuturoOnResume: pontoFuturoOnResume,
    ingestMeshPontoFuturoFrame: ingestMeshPontoFuturoFrame
  };
})(window);
