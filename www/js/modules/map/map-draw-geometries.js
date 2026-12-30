(function (global) {
  "use strict";

  var _k9PubTimer = null;
  var _k9PubAt = 0;
  var _k9PubSig = "";
  var _k9WasEmpty = true;
  var _k9SharedMarkers = [];

  function renderCircleOnMaps(ctx, lng, lat, rMeters, fromSync, skipHistory) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    if (!fromSync && !skipHistory) {
      const prevCircle = tac.circleCenter ? { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius } : null;
      const nextCircle = { center: { lng: lng, lat: lat }, radius: rMeters };
      const topUndo = tac.undoHistory[tac.undoHistory.length - 1];
      if (topUndo && topUndo.type === "circle" && Date.now() - (topUndo._ts || 0) < 1200) {
        topUndo.next = nextCircle;
        topUndo._ts = Date.now();
      } else {
        pushUndoAction({ type: "circle", prev: prevCircle, next: nextCircle, _ts: Date.now() });
      }
    }
    tac.circleCenter = { lng: lng, lat: lat };
    tac.circleRadius = rMeters;
    tac.circleUpdatedAt = Date.now();
    saveLocalTacJson("az_tac_circle_v1", { center: tac.circleCenter, radius: rMeters, updatedAt: tac.circleUpdatedAt });
    const gj = buildCircleGeoJson(lng, lat, rMeters);
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-circle")) m.getSource("az-tac-circle").setData(gj);
        else {
          m.addSource("az-tac-circle", { type: "geojson", data: gj });
          m.addLayer({ id: "az-tac-circle-fill", type: "fill", source: "az-tac-circle", paint: { "fill-color": "#EF4444", "fill-opacity": 0.16 } });
          m.addLayer({ id: "az-tac-circle-line", type: "line", source: "az-tac-circle", paint: { "line-color": "#EF4444", "line-width": 2.5 } });
        }
      } catch (_) {
        scheduleStyleRehydrate(m);
      }
    });
    refreshLeftControls();
    if (typeof checkGeofenceProximityAlerts === "function") checkGeofenceProximityAlerts();
    if (!fromSync) broadcastPacket({ kind: "circle", lng: lng, lat: lat, radius: rMeters });
  }

  function renderFreehandStrokes(ctx, fromSync, skipBroadcast) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    const fallbackColor = getColorHex(tac.myColorId);
    const validStrokes = [];
    (tac.drawStrokes || []).forEach(function (s, idx) {
      const c = Array.isArray(s) ? s : (s && Array.isArray(s.coords) ? s.coords : null);
      if (!c || c.length === 0) return;
      if (Array.isArray(s)) {
        const obj = { id: "stk_legacy_" + idx + "_" + c.length, coords: s, color: fallbackColor, width: 4, strokeWidth: 4 };
        tac.drawStrokes[idx] = obj;
        validStrokes.push(obj);
      } else {
        if (!s.id) s.id = "stk_" + Date.now() + "_" + idx;
        const w = Math.max(2, Math.min(16, Number(s.width || s.strokeWidth) || 4));
        s.width = w;
        s.strokeWidth = w;
        validStrokes.push(s);
      }
    });
    const features = validStrokes.map(function (s) {
      const rawCol = s.color || fallbackColor;
      const dispCol = resolveSmartDisplayColor(rawCol, "stroke");
      const rawCoords = Array.isArray(s.coords) ? s.coords : [];
      const lineCoords = rawCoords.length === 1
        ? [rawCoords[0], [rawCoords[0][0] + 1e-6, rawCoords[0][1]]]
        : rawCoords;
      return {
        type: "Feature",
        geometry: { type: "LineString", coordinates: lineCoords },
        properties: { id: s.id, color: dispCol, width: s.width || 4 }
      };
    });
    const gj = { type: "FeatureCollection", features: features };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-draw")) {
          m.getSource("az-tac-draw").setData(gj);
          if (m.getLayer("az-tac-draw-halo")) {
            try { m.setPaintProperty("az-tac-draw-halo", "line-width", ["+", ["coalesce", ["get", "width"], 4], 4.5]); } catch (_) {}
          }
          if (m.getLayer("az-tac-draw-line")) {
            try { m.setPaintProperty("az-tac-draw-line", "line-width", ["coalesce", ["get", "width"], 4]); } catch (_) {}
          }
        } else if (features.length > 0) {
          m.addSource("az-tac-draw", { type: "geojson", data: gj });
          m.addLayer({
            id: "az-tac-draw-halo",
            type: "line",
            source: "az-tac-draw",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": "#010101",
              "line-width": ["+", ["coalesce", ["get", "width"], 4], 4.5],
              "line-opacity": 0.92
            }
          });
          m.addLayer({
            id: "az-tac-draw-line",
            type: "line",
            source: "az-tac-draw",
            layout: { "line-cap": "round", "line-join": "round" },
            paint: {
              "line-color": ["coalesce", ["get", "color"], "#F59E0B"],
              "line-width": ["coalesce", ["get", "width"], 4]
            }
          });
        }
      } catch (_) {
        if (typeof m.once === "function") {
          m.once("idle", function () { renderFreehandStrokes(ctx, true, true); });
        }
      }
    });
    if (!fromSync && !skipBroadcast) {
      saveDrawStrokesToStorage();
      scheduleRoomPersist();
    }
    if (!fromSync && !skipBroadcast) broadcastPacket({ kind: "draw_strokes", strokes: validStrokes });
    if (!skipBroadcast) refreshLeftControls();
  }

  function syncPenDockUi(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    const panel = document.getElementById("azPenDockPanel");
    const bar = document.getElementById("azPenActiveChipBar");
    const btn = document.getElementById("azPenQuickToggleBtn");
    const rd = document.getElementById("azPenWidthReadout");
    const barRd = document.getElementById("azPenBarReadout");
    const barTitle = document.getElementById("azPenBarTitle");
    const rng = document.getElementById("azPenWidthRange");
    const barRng = document.getElementById("azPenBarRange");
    const prev = document.getElementById("azPenWidthPreview");
    const barPrev = document.getElementById("azPenBarPreview");
    const w = Math.max(2, Math.min(16, Number(tac.penWidth) || 4));
    const col = tac.activeDrawColor || (tac.toolMode === "trace_barricada" ? "#EF4444" : getColorHex(tac.myColorId));
    const barOpen = isAnyDrawBarToolArmed();
    if (panel) panel.classList.toggle("is-pen-on", Boolean(tac.drawActive));
    if (bar) bar.classList.toggle("is-open", barOpen);
    if (barTitle) barTitle.textContent = getActiveDrawToolLabel();
    if (btn) {
      btn.textContent = tac.drawActive ? "PARAR" : "ATIVAR";
      btn.classList.toggle("is-active", Boolean(tac.drawActive));
    }
    if (rd) rd.textContent = `${w}px`;
    if (barRd) barRd.textContent = `${w}px`;
    if (rng) rng.value = String(w);
    if (barRng) barRng.value = String(w);
    if (prev) { prev.style.height = `${w}px`; prev.style.background = col; }
    if (barPrev) { barPrev.style.height = `${w}px`; barPrev.style.background = col; }
    document.querySelectorAll("[data-pen-preset]").forEach(function (b) {
      b.classList.toggle("is-active", parseInt(b.getAttribute("data-pen-preset"), 10) === w);
    });
    const drawSwWrap = document.getElementById("azDrawColorSwatches");
    if (drawSwWrap) {
      if (barOpen && !drawSwWrap.children.length) {
        drawSwWrap.innerHTML = ["#FFFFFF", "#C5A869", "#F59E0B", "#06B6D4", "#22C55E", "#F97316", "#EF4444"].map(function (hex) {
          return `<button type="button" class="az-draw-col-dot" data-draw-col="${hex}" style="background:${hex};" title="${hex}"></button>`;
        }).join("");
      } else if (!barOpen && drawSwWrap.children.length) {
        drawSwWrap.innerHTML = "";
      }
    }
    const colUp = String(col || "").toUpperCase();
    document.querySelectorAll("#azDrawColorSwatches [data-draw-col]").forEach(function (b) {
      b.classList.toggle("is-active", String(b.getAttribute("data-draw-col") || "").toUpperCase() === colUp);
    });
  }

  function renderBreadcrumbRoute(ctx, fromSync) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    clearCrumbMarkers();
    const lineCoords = tac.breadcrumbs.map(function (c) { return [c.lng, c.lat]; });
    renderLineOnMaps("az-tac-crumbs", "az-tac-crumbs-line", lineCoords, "#38BDF8", false, null, null, 3.8);

    if (window.maplibregl) {
      tac.maps.forEach(function (m) {
        tac.breadcrumbs.forEach(function (pt, idx) {
          const el = document.createElement("div");
          el.className = "az-crumb-pin" + (tac.activeCrumbIndex === idx ? " is-active" : "");
          el.textContent = `M${idx + 1}`;
          el.title = `Toque para iniciar rota pela migalha M${idx + 1}`;
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (tac.eraserActive) {
              const removedCrumb = cloneTacData(tac.breadcrumbs[idx]);
              tac.breadcrumbs.splice(idx, 1);
              pushUndoAction({ type: "del_crumbs", crumbs: [{ idx: idx, crumb: removedCrumb }] });
              renderBreadcrumbRoute(ctx, false);
              return;
            }
            followBreadcrumbsFromIndex(idx);
          });
          const mk = new window.maplibregl.Marker({ element: el, anchor: "center" }).setLngLat([pt.lng, pt.lat]).addTo(m);
          tac.crumbMarkers.push(mk);
        });
      });
    }

    if (!fromSync) saveLocalTacJson("az_tac_crumbs_v1", tac.breadcrumbs || []);
    if (!fromSync) broadcastPacket({ kind: "crumb_route", crumbs: tac.breadcrumbs });
    refreshLeftControls();
  }

  function renderTacticalGeomsOnMaps(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    saveTacticalGeomsToStorage();
    updateTacticalGeomsGeoJsonOnly();
    clearGeomHandles();
    if (!window.maplibregl || !tac.tacticalGeoms.length) return;

    tac.maps.forEach(function (map) {
      tac.tacticalGeoms.forEach(function (g) {
        const cosLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
        const dLat = (g.heightM / (g.shape === "circle" ? 1 : 2)) / 111320;
        const dLng = (g.widthM / (g.shape === "circle" ? 1 : 2)) / (111320 * cosLat);
        const rLat = (g.widthM || 150) / 111320;
        const rLng = rLat / cosLat;

        const handleSpecs = [];
        if (g.shape === "rect") {
          handleSpecs.push({ role: "nw", lng: g.lng - dLng, lat: g.lat + dLat });
          handleSpecs.push({ role: "ne", lng: g.lng + dLng, lat: g.lat + dLat });
          handleSpecs.push({ role: "se", lng: g.lng + dLng, lat: g.lat - dLat });
          handleSpecs.push({ role: "sw", lng: g.lng - dLng, lat: g.lat - dLat });
        } else if (g.shape === "ellipse") {
          handleSpecs.push({ role: "n", lng: g.lng, lat: g.lat + dLat });
          handleSpecs.push({ role: "s", lng: g.lng, lat: g.lat - dLat });
          handleSpecs.push({ role: "e", lng: g.lng + dLng, lat: g.lat });
          handleSpecs.push({ role: "w", lng: g.lng - dLng, lat: g.lat });
        } else {
          handleSpecs.push({ role: "r_e", lng: g.lng + rLng, lat: g.lat });
          handleSpecs.push({ role: "r_n", lng: g.lng, lat: g.lat + rLat });
        }

        const extMarkers = [];
        const placeExt = function (spec) {
          const el = document.createElement("div");
          el.className = "az-geom-handle";
          el.title = "Arraste o ponto branco para ajustar forma";
          const mk = new window.maplibregl.Marker({ element: el, anchor: "center", draggable: true })
            .setLngLat([spec.lng, spec.lat])
            .addTo(map);
          let snapBefore = null;
          mk.on("dragstart", function () {
            snapBefore = { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM };
          });
          mk.on("drag", function () {
            const ll = mk.getLngLat();
            if (!ll) return;
            const cLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
            if (g.shape === "circle") {
              const nr = Math.max(20, Math.round(calcDistAndBearing(g.lat, g.lng, ll.lat, ll.lng).dist));
              g.widthM = nr;
              g.heightM = nr;
            } else {
              if (spec.role.includes("n") || spec.role.includes("s")) {
                g.heightM = Math.max(20, Math.round(Math.abs(ll.lat - g.lat) * 111320 * 2));
              }
              if (spec.role.includes("e") || spec.role.includes("w")) {
                g.widthM = Math.max(20, Math.round(Math.abs(ll.lng - g.lng) * 111320 * cLat * 2));
              }
            }
            updateTacticalGeomsGeoJsonOnly();
          });
          mk.on("dragend", function () {
            g.updatedAt = Date.now();
            if (snapBefore) {
              pushUndoAction({ type: "geom_edit", id: g.id, prev: snapBefore, next: { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM } });
            }
            renderTacticalGeomsOnMaps(ctx);
            if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
          });
          tac.geomHandles.push(mk);
          extMarkers.push({ mk: mk, spec: spec });
        };
        handleSpecs.forEach(placeExt);

        // Centro arrastável para MOVER a geometria inteira
        const mEl = document.createElement("div");
        mEl.className = "az-geom-move-grip";
        mEl.title = "Arraste para mover geometria";
        mEl.innerHTML = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>';
        const moveMk = new window.maplibregl.Marker({ element: mEl, anchor: "center", draggable: true })
          .setLngLat([g.lng, g.lat])
          .addTo(map);
        let moveBefore = null;
        moveMk.on("dragstart", function () {
          moveBefore = { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM };
        });
        moveMk.on("drag", function () {
          const ll = moveMk.getLngLat();
          if (!ll) return;
          const dLa = ll.lat - g.lat;
          const dLn = ll.lng - g.lng;
          g.lat = ll.lat;
          g.lng = ll.lng;
          extMarkers.forEach(function (em) {
            const p = em.mk.getLngLat();
            em.mk.setLngLat([p.lng + dLn, p.lat + dLa]);
          });
          updateTacticalGeomsGeoJsonOnly();
        });
        moveMk.on("dragend", function () {
          if (moveBefore) {
            pushUndoAction({ type: "geom_edit", id: g.id, prev: moveBefore, next: { lat: g.lat, lng: g.lng, widthM: g.widthM, heightM: g.heightM } });
          }
          renderTacticalGeomsOnMaps(ctx);
          if (tac.roomCode) broadcastPacket({ kind: "geom_sync_all", geoms: tac.tacticalGeoms });
        });
        tac.geomHandles.push(moveMk);
      });
    });
    if (typeof checkGeofenceProximityAlerts === "function") checkGeofenceProximityAlerts();
  }

  function publishK9Share(ctx, force) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    if (!tac.roomCode) return;
    const list = Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList : [];
    if (!list.length && _k9WasEmpty && !force) return;
    const now = Date.now();
    const targets = list.map(function (t) {
      const useGround = !tac.k9VectorMode && Array.isArray(t._groundCoords) && t._groundCoords.length >= 2 && !t._groundFallback;
      return {
        id: String(t.id || ""),
        type: t.type || "point",
        label: String(t.label || "ALVO K9").slice(0, 40),
        lat: Math.round(t.lat * 1e6) / 1e6,
        lng: Math.round(t.lng * 1e6) / 1e6,
        ground: useGround,
        distM: Number.isFinite(t._groundDistM) ? Math.round(t._groundDistM) : null,
        coords: useGround ? decimateCoords(t._groundCoords, 70) : null
      };
    });
    const o = tac.myPos ? [Math.round(tac.myPos.lng * 1e6) / 1e6, Math.round(tac.myPos.lat * 1e6) / 1e6] : null;
    const sig = JSON.stringify(targets.map(function (t) { return [t.id, t.lat, t.lng, t.coords ? t.coords.length : 0, t.distM]; })) + (o ? o.map(function (v) { return v.toFixed(4); }).join() : "");
    if (!force && sig === _k9PubSig && now - _k9PubAt < 20000) return;
    if (!force && now - _k9PubAt < 3000) {
      clearTimeout(_k9PubTimer);
      _k9PubTimer = setTimeout(function () { publishK9Share(ctx, false); }, 3200 - (now - _k9PubAt));
      return;
    }
    _k9PubAt = now;
    _k9PubSig = sig;
    _k9WasEmpty = list.length === 0;
    broadcastPacket({
      kind: "k9_sync", colorId: tac.myColorId, creatorColor: (typeof window.getActiveOperatorColorHex === "function" ? window.getActiveOperatorColorHex() : getColorHex(tac.myColorId)) || "#C5A869", creatorName: (typeof getMyCallsign === "function" ? getMyCallsign() : (tac.myName || "OPERADOR")),
      origin: o,
      mode: tac.k9VectorMode ? "vetor" : "terrestre",
      targets: targets
    });
  }

  function clearSharedK9Markers(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    _k9SharedMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _k9SharedMarkers = [];
  }

  function renderSharedK9(ctx) { const _sharedColFallback = "#C5A869";
    const feats = [];
    clearSharedK9Markers(ctx);
    let firstSharedPill = null;
    Object.keys(tac.sharedK9).forEach(function (uid) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
      const s = tac.sharedK9[uid];
      if (!s || !Array.isArray(s.targets)) return;
      const col = s.creatorColor || getColorHex(s.colorId) || _sharedColFallback;
      s.targets.forEach(function (t) {
        if (!firstSharedPill) {
          firstSharedPill = { creatorName: s.creatorName || s.qra || "EQUIPE", targetName: t.label || "ALVO", distText: t.distM ? formatDistance(t.distM) : "--", col: col };
        }
        const line = (Array.isArray(t.coords) && t.coords.length >= 2)
          ? t.coords
          : (s.origin ? [s.origin, [t.lng, t.lat]] : null);
        if (line) feats.push({ type: "Feature", geometry: { type: "LineString", coordinates: line }, properties: { color: col, ground: Boolean(t.ground) } });
        tac.maps.forEach(function (m) {
          try {
            const el = document.createElement("div");
            el.style.cssText = "display:flex;flex-direction:column;align-items:center;pointer-events:none;";
            el.innerHTML = '<div style="width:22px;height:22px;border-radius:50%;border:2.5px solid ' + col + ';background:rgba(13,13,13,0.85);box-shadow:0 0 0 3px rgba(13,13,13,0.85);display:flex;align-items:center;justify-content:center;"><div style="width:6px;height:6px;border-radius:50%;background:' + col + ';"></div></div>' +
              '<div style="margin-top:2px;padding:1px 5px;border-radius:5px;background:rgba(13,13,13,0.88);color:' + col + ';font:900 12px system-ui;white-space:nowrap;">K9 ' + escapeHtmlTac(s.creatorName || s.qra || "") + " \u2192 " + escapeHtmlTac(t.label || "") + (t.distM ? " \u2022 " + formatDistance(t.distM) : "") + "</div>";
            _k9SharedMarkers.push(new window.maplibregl.Marker({ element: el, anchor: "top" }).setLngLat([t.lng, t.lat]).addTo(m));
          } catch (_) {}
        });
      });
    });
    if ((!Array.isArray(tac.bloodhoundList) || tac.bloodhoundList.length === 0) && typeof renderK9DiscreetPill === "function") {
      if (firstSharedPill) renderK9DiscreetPill(firstSharedPill.creatorName, firstSharedPill.targetName, firstSharedPill.distText, firstSharedPill.col, false);
      else renderK9DiscreetPill(null);
    }
    const gj = { type: "FeatureCollection", features: feats };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-k9-shared")) m.getSource("az-tac-k9-shared").setData(gj);
        else {
          m.addSource("az-tac-k9-shared", { type: "geojson", data: gj });
          m.addLayer({ id: "az-tac-k9-shared-halo", type: "line", source: "az-tac-k9-shared", paint: { "line-color": "#0D0D0D", "line-width": 6.5, "line-opacity": 0.85 }, layout: { "line-cap": "round", "line-join": "round" } });
          m.addLayer({ id: "az-tac-k9-shared-line", type: "line", source: "az-tac-k9-shared", paint: { "line-color": ["coalesce", ["get", "color"], "#F97316"], "line-width": 3.6, "line-dasharray": [2, 1.4] }, layout: { "line-cap": "round", "line-join": "round" } });
        }
      } catch (_) { scheduleStyleRehydrate(m); }
    });
  }

  function handleK9Sync(ctx, pkt) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, saveLocalTacJson = ctx.saveLocalTacJson, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, updateTacticalGeomsGeoJsonOnly = ctx.updateTacticalGeomsGeoJsonOnly, clearGeomHandles = ctx.clearGeomHandles, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, pushUndoAction = ctx.pushUndoAction, buildCircleGeoJson = ctx.buildCircleGeoJson, checkGeofenceProximityAlerts = ctx.checkGeofenceProximityAlerts, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, isAnyDrawBarToolArmed = ctx.isAnyDrawBarToolArmed, getActiveDrawToolLabel = ctx.getActiveDrawToolLabel, clearCrumbMarkers = ctx.clearCrumbMarkers, renderLineOnMaps = ctx.renderLineOnMaps, cloneTacData = ctx.cloneTacData, followBreadcrumbsFromIndex = ctx.followBreadcrumbsFromIndex, calcDistAndBearing = ctx.calcDistAndBearing, decimateCoords = ctx.decimateCoords, getMyCallsign = ctx.getMyCallsign, formatDistance = ctx.formatDistance, escapeHtmlTac = ctx.escapeHtmlTac, renderK9DiscreetPill = ctx.renderK9DiscreetPill, showToast = ctx.showToast;
    if (!pkt || !pkt.uid || pkt.uid === tac.myId) return;
    const targets = Array.isArray(pkt.targets) ? pkt.targets.filter(function (t) {
      return t && Number.isFinite(t.lat) && Number.isFinite(t.lng);
    }) : [];
    if (!targets.length) delete tac.sharedK9[pkt.uid];
    else {
      const mate = tac.teammates[pkt.uid];
      tac.sharedK9[pkt.uid] = {
        qra: pkt.creatorName || pkt.qra || (mate && mate.qra) || "OPERADOR",
        creatorName: pkt.creatorName || pkt.qra || (mate && mate.qra) || "OPERADOR",
        creatorColor: pkt.creatorColor || getColorHex(pkt.colorId || (mate && mate.colorId)) || "#C5A869",
        colorId: pkt.colorId || (mate && mate.colorId) || "dourado",
        origin: Array.isArray(pkt.origin) && pkt.origin.length === 2 ? pkt.origin : null,
        targets: targets,
        ts: Date.now()
      };
      if (!tac._sharedK9Announced) tac._sharedK9Announced = {};
      if (!tac._sharedK9Announced[pkt.uid]) {
        tac._sharedK9Announced[pkt.uid] = true;
        showToast("K9 de " + (pkt.qra || "OPERADOR") + " compartilhado no mapa.", 2600);
      }
    }
    if (!targets.length && tac._sharedK9Announced) delete tac._sharedK9Announced[pkt.uid];
    renderSharedK9(ctx);
  }

  global.AzMapDrawGeometries = {
    renderCircleOnMaps: renderCircleOnMaps,
    renderFreehandStrokes: renderFreehandStrokes,
    syncPenDockUi: syncPenDockUi,
    renderBreadcrumbRoute: renderBreadcrumbRoute,
    renderTacticalGeomsOnMaps: renderTacticalGeomsOnMaps,
    publishK9Share: publishK9Share,
    clearSharedK9Markers: clearSharedK9Markers,
    renderSharedK9: renderSharedK9,
    handleK9Sync: handleK9Sync
  };
})(window);
