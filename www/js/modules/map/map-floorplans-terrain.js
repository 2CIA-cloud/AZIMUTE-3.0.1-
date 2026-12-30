(function (global) {
  "use strict";

  function renderTerrainTracesOnMaps(ctx, skipPersist, fromSync) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    updateTerrainTracesGeoJsonOnly();
    clearTraceVertexHandles();
    if (!skipPersist) saveTerrainTracesToStorage();
    if (!fromSync && !skipPersist && tac.roomCode) {
      broadcastPacket({ kind: "traces_sync_all", traces: tac.terrainTraces });
    }
    if (!window.maplibregl || !tac.activeTraceId) return;

    const trace = (tac.terrainTraces || []).find(function (t) { return t.id === tac.activeTraceId; });
    if (!trace || !Array.isArray(trace.coords)) return;

    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      trace.coords.forEach(function (coord, idx) {
        const el = document.createElement("div");
        el.className = "az-geom-handle";
        el.title = `Vértice ${idx + 1} (arraste p/ mover • toque 2x p/ remover)`;
        const mk = new window.maplibregl.Marker({ element: el, anchor: "center", draggable: true })
          .setLngLat(coord)
          .addTo(map);
        let prevCoordsSnap = null;
        mk.on("dragstart", function () {
          prevCoordsSnap = cloneTacData(trace.coords);
        });
        mk.on("drag", function () {
          const ll = mk.getLngLat();
          if (!ll) return;
          trace.coords[idx] = [ll.lng, ll.lat];
          updateTerrainTracesGeoJsonOnly();
        });
        mk.on("dragend", function () {
          if (prevCoordsSnap) {
            pushUndoAction({ type: "trace_edit", id: trace.id, prev: { coords: prevCoordsSnap }, next: { coords: cloneTacData(trace.coords) } });
          }
          renderTerrainTracesOnMaps(false);
          showToast(`${trace.label}: ${trace.distanceM}m`);
        });
        el.addEventListener("dblclick", function (ev) {
          ev.stopPropagation();
          if (trace.coords.length > 2) {
            const beforeC = cloneTacData(trace.coords);
            trace.coords.splice(idx, 1);
            pushUndoAction({ type: "trace_edit", id: trace.id, prev: { coords: beforeC }, next: { coords: cloneTacData(trace.coords) } });
            renderTerrainTracesOnMaps(false);
            showToast(`Vértice removido • ${trace.distanceM}m`);
          }
        });
        tac.traceVertexHandles.push(mk);

        // Ponto médio para inserir curva suave entre vértices
        if (idx < trace.coords.length - 1) {
          const nxt = trace.coords[idx + 1];
          const mid = [(coord[0] + nxt[0]) / 2, (coord[1] + nxt[1]) / 2];
          const mEl = document.createElement("div");
          mEl.className = "az-trace-mid-handle";
          mEl.title = "Toque para inserir ponto de curva";
          const mMk = new window.maplibregl.Marker({ element: mEl, anchor: "center" }).setLngLat(mid).addTo(map);
          mEl.addEventListener("click", function (ev) {
            ev.stopPropagation();
            const beforeC = cloneTacData(trace.coords);
            trace.coords.splice(idx + 1, 0, mid);
            pushUndoAction({ type: "trace_edit", id: trace.id, prev: { coords: beforeC }, next: { coords: cloneTacData(trace.coords) } });
            renderTerrainTracesOnMaps(false);
            showToast(`Curva adicionada (${trace.coords.length} pts • ${trace.distanceM}m)`);
          });
          tac.traceVertexHandles.push(mMk);
        }
      });
    });
  }

  function updateFloorplanSourceFast(ctx, fp) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    if (!fp) return;
    const coords = computeFloorplanCorners(fp);
    const sId = "az-fp-src-" + fp.id;
    const lId = "az-fp-lyr-" + fp.id;
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      const src = map.getSource(sId);
      if (src && typeof src.setCoordinates === "function") {
        try { src.setCoordinates(coords); } catch (_) {}
      }
      if (map.getLayer(lId)) {
        const op = fp.visible === false ? 0 : Math.max(0.1, Math.min(1, Number(fp.opacity) || 0.65));
        try { map.setPaintProperty(lId, "raster-opacity", op); } catch (_) {}
      }
      const boxSrc = map.getSource("az-fp-box-src");
      if (boxSrc) {
        const ring = coords.concat([coords[0]]);
        boxSrc.setData({ type: "FeatureCollection", features: [{ type: "Feature", geometry: { type: "LineString", coordinates: ring } }] });
      }
      if (typeof map.triggerRepaint === "function") map.triggerRepaint();
    });
    if (tac._activeFpHandles && tac._activeFpHandles.fpId === fp.id) {
      try {
        if (tac._activeFpHandles.moveMk && !tac._activeFpHandles.draggingMove) {
          tac._activeFpHandles.moveMk.setLngLat([fp.centerLng, fp.centerLat]);
        }
        if (tac._activeFpHandles.scaleMk && !tac._activeFpHandles.draggingScale) {
          tac._activeFpHandles.scaleMk.setLngLat(coords[2]);
        }
        if (tac._activeFpHandles.rotMk && !tac._activeFpHandles.draggingRot && typeof tac._activeFpHandles.computeRot === "function") {
          tac._activeFpHandles.rotMk.setLngLat(tac._activeFpHandles.computeRot(fp));
        }
      } catch (_) {}
    }
  }

  function syncFloorplanAdjustBar(ctx) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    const bar = document.getElementById("azPlantaAdjustBar");
    if (!bar) return;
    const fp = (tac.floorplans || []).find(function (x) { return x.id === tac.activeFloorplanId; });
    if (!fp || (!tac.editingFloorplanId && fp.locked)) {
      if (!tac.editingFloorplanId) {
        bar.classList.remove("is-open");
        return;
      }
    }
    const targetFp = (tac.floorplans || []).find(function (x) {
      return x.id === (tac.editingFloorplanId || tac.activeFloorplanId);
    });
    if (!targetFp) {
      bar.classList.remove("is-open");
      return;
    }
    const titleEl = document.getElementById("azFpBarTitle");
    const opRange = document.getElementById("azFpOpacityRange");
    const opVal = document.getElementById("azFpOpacityVal");
    const angRange = document.getElementById("azFpAngleRange");
    const angVal = document.getElementById("azFpAngleVal");
    const lockBtn = document.getElementById("azFpLockToggleBtn");
    const pct = Math.round((typeof targetFp.opacity === "number" ? targetFp.opacity : 0.65) * 100);
    const deg = Math.round(((Number(targetFp.angleDeg) || 0) % 360 + 360) % 360);
    if (titleEl) titleEl.textContent = `${targetFp.label || "PLANTA"} ${targetFp.locked ? "• TRAVADA" : "• AJUSTE"}`;
    if (opRange) opRange.value = String(pct);
    if (opVal) opVal.textContent = `${pct}%`;
    if (angRange) angRange.value = String(deg);
    if (angVal) angVal.textContent = `${deg}°`;
    if (lockBtn) {
      lockBtn.textContent = targetFp.locked ? "DESTRAVAR PLANTA" : "TRAVAR PLANTA";
      lockBtn.classList.toggle("is-active", !targetFp.locked);
    }
    const activeTint = targetFp.tintColor || "orig";
    document.querySelectorAll("[data-fp-tint]").forEach(function (btn) {
      btn.classList.toggle("is-active", btn.getAttribute("data-fp-tint") === activeTint);
    });
  }

  function renderFloorplansListModal(ctx) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    const wrap = document.getElementById("azPlantaListWrap");
    if (!wrap) return;
    const list = tac.floorplans || [];
    if (!list.length) {
      wrap.innerHTML = '<div style="padding:14px;text-align:center;font-size:12px;color:#9E9A8F;background:#0D0D0D;border:1px dashed #2A2A24;border-radius:8px;">Nenhuma planta ou croqui ancorado no mapa.<br>Use os botões abaixo para subir foto ou desenhar.</div>';
      return;
    }
    wrap.innerHTML = list.map(function (fp) {
      const sel = fp.id === tac.activeFloorplanId ? " is-selected" : "";
      const pct = Math.round((typeof fp.opacity === "number" ? fp.opacity : 0.65) * 100);
      const stTxt = fp.locked ? "TRAVADA" : "EDITÁVEL";
      const stCol = fp.locked ? "#4ADE80" : "#F59E0B";
      const visTxt = fp.visible === false ? "MOSTRAR" : "OCULTAR";
      return `
        <div class="az-planta-list-item${sel}" data-fp-row="${fp.id}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <span style="font-size:12px;font-weight:900;color:#C5A869;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${(fp.label || "PLANTA").replace(/</g, "&lt;")}</span>
            <span style="font-size:12px;font-weight:900;color:${stCol};">${stTxt} • ${pct}%</span>
          </div>
          <div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px;">
            <button type="button" class="az-atak-tool-btn" data-fp-act="focus" data-fp-id="${fp.id}" style="min-height:44px;font-size:12px;">FOCAR</button>
            <button type="button" class="az-atak-tool-btn is-active" data-fp-act="adjust" data-fp-id="${fp.id}" style="min-height:44px;font-size:12px;">AJUSTAR</button>
            <button type="button" class="az-atak-tool-btn" data-fp-act="toggle_vis" data-fp-id="${fp.id}" style="min-height:44px;font-size:12px;">${visTxt}</button>
            <button type="button" class="az-atak-tool-btn is-danger" data-fp-act="delete" data-fp-id="${fp.id}" style="min-height:44px;font-size:12px;">EXCLUIR</button>
          </div>
        </div>`;
    }).join("");

    wrap.querySelectorAll("[data-fp-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const fpId = btn.getAttribute("data-fp-id");
        const act = btn.getAttribute("data-fp-act");
        const fp = (tac.floorplans || []).find(function (x) { return x.id === fpId; });
        if (!fp) return;
        if (act === "focus") {
          tac.activeFloorplanId = fp.id;
          const m = getActiveMap();
          if (m) m.flyTo({ center: [fp.centerLng, fp.centerLat], zoom: Math.max(m.getZoom(), 18.2), duration: 480 });
          document.getElementById("azPlantaModal").classList.remove("is-open");
          document.getElementById("azPlantaAdjustBar").classList.add("is-open");
          syncFloorplanAdjustBar(ctx);
        } else if (act === "adjust") {
          const prevSnap = cloneTacData(fp);
          fp.visible = true;
          fp.locked = false;
          tac.activeFloorplanId = fp.id;
          tac.editingFloorplanId = fp.id;
          pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prevSnap, next: cloneTacData(fp) });
          renderFloorplansOnMaps(ctx, false);
          document.getElementById("azPlantaModal").classList.remove("is-open");
          document.getElementById("azPlantaAdjustBar").classList.add("is-open");
          syncFloorplanAdjustBar(ctx);
          const m = getActiveMap();
          if (m) m.flyTo({ center: [fp.centerLng, fp.centerLat], zoom: Math.max(m.getZoom(), 18.2), duration: 420 });
          showToast("Arraste as alças (centro, escala, rotação) para alinhar sobre o telhado.");
        } else if (act === "toggle_vis") {
          const prevSnap = cloneTacData(fp);
          fp.visible = fp.visible === false;
          pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prevSnap, next: cloneTacData(fp) });
          renderFloorplansOnMaps(ctx, false);
          renderFloorplansListModal(ctx);
        } else if (act === "delete") {
          const removed = cloneTacData(fp);
          tac.floorplans = (tac.floorplans || []).filter(function (x) { return x.id !== fp.id; });
          if (tac.activeFloorplanId === fp.id) tac.activeFloorplanId = null;
          if (tac.editingFloorplanId === fp.id) tac.editingFloorplanId = null;
          pushUndoAction({ type: "del_fps", fps: [removed] });
          renderFloorplansOnMaps(ctx, false);
          renderFloorplansListModal(ctx);
          syncFloorplanAdjustBar(ctx);
          showToast("Planta removida (use DESFAZER para recuperar).");
        }
      });
    });
  }

  function renderFloorplansOnMaps(ctx, skipPersist, fromSync) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    if (!skipPersist) saveFloorplansToStorage();
    if (!fromSync && !skipPersist && tac.roomCode) {
      broadcastPacket({ kind: "floorplans_sync_all", floorplans: tac.floorplans || [] });
    }
    clearFloorplanHandles();

    const activeIds = new Set((tac.floorplans || []).map(function (fp) { return fp.id; }));
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      if (Array.isArray(map._azFpIds)) {
        map._azFpIds.forEach(function (oldId) {
          if (!activeIds.has(oldId)) {
            if (map.getLayer("az-fp-lyr-" + oldId)) try { map.removeLayer("az-fp-lyr-" + oldId); } catch (_) {}
            if (map.getSource("az-fp-src-" + oldId)) try { map.removeSource("az-fp-src-" + oldId); } catch (_) {}
          }
        });
      }
      map._azFpIds = (tac.floorplans || []).map(function (fp) { return fp.id; });

      const beforeId = getFloorplanBeforeLayerId(map);
      (tac.floorplans || []).forEach(function (fp) {
        const sId = "az-fp-src-" + fp.id;
        const lId = "az-fp-lyr-" + fp.id;
        const coords = computeFloorplanCorners(fp);
        const op = fp.visible === false ? 0 : Math.max(0.1, Math.min(1, Number(fp.opacity) || 0.65));
        const existingSrc = map.getSource(sId);
        if (existingSrc) {
          try {
            if (existingSrc._azFpUrl !== fp.dataUrl && typeof existingSrc.updateImage === "function") {
              existingSrc.updateImage({ url: fp.dataUrl, coordinates: coords });
              existingSrc._azFpUrl = fp.dataUrl;
            } else if (typeof existingSrc.setCoordinates === "function") {
              existingSrc.setCoordinates(coords);
            }
          } catch (_) {}
        } else {
          try {
            map.addSource(sId, { type: "image", url: fp.dataUrl, coordinates: coords });
            const newSrc = map.getSource(sId);
            if (newSrc) newSrc._azFpUrl = fp.dataUrl;
          } catch (_) {}
        }
        if (!map.getLayer(lId) && map.getSource(sId)) {
          try {
            map.addLayer({
              id: lId,
              type: "raster",
              source: sId,
              paint: { "raster-opacity": op, "raster-fade-duration": 0 }
            }, beforeId);
          } catch (_) {}
        } else if (map.getLayer(lId)) {
          try { map.setPaintProperty(lId, "raster-opacity", op); } catch (_) {}
        }
      });

      const editFp = (tac.floorplans || []).find(function (fp) {
        return fp.id === tac.editingFloorplanId && !fp.locked && fp.visible !== false;
      });
      const boxGeo = editFp
        ? {
            type: "FeatureCollection",
            features: [{
              type: "Feature",
              geometry: { type: "LineString", coordinates: computeFloorplanCorners(editFp).concat([computeFloorplanCorners(editFp)[0]]) }
            }]
          }
        : { type: "FeatureCollection", features: [] };

      if (map.getSource("az-fp-box-src")) {
        map.getSource("az-fp-box-src").setData(boxGeo);
      } else {
        map.addSource("az-fp-box-src", { type: "geojson", data: boxGeo });
        map.addLayer({
          id: "az-fp-box-line",
          type: "line",
          source: "az-fp-box-src",
          paint: { "line-color": "#C5A869", "line-width": 2, "line-dasharray": [2, 1.5], "line-opacity": 0.9 }
        }, beforeId);
      }
    });

    const editFp = (tac.floorplans || []).find(function (fp) {
      return fp.id === tac.editingFloorplanId && !fp.locked && fp.visible !== false;
    });
    if (editFp && window.maplibregl && tac.maps[0]) {
      const m0 = tac.maps[0];
      const corners = computeFloorplanCorners(editFp);
      // 1. Centro (Mover)
      const moveEl = document.createElement("div");
      moveEl.className = "az-fp-handle";
      moveEl.title = "Arrastar para posicionar planta sobre o imóvel";
      moveEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="5 9 2 12 5 15"/><polyline points="9 5 12 2 15 5"/><polyline points="15 19 12 22 9 19"/><polyline points="19 9 22 12 19 15"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="12" y1="2" x2="12" y2="22"/></svg>';
      let movePrev = null;
      const moveMk = new window.maplibregl.Marker({ element: moveEl, draggable: true })
        .setLngLat([editFp.centerLng, editFp.centerLat])
        .addTo(m0);
      moveMk.on("dragstart", function () {
        movePrev = cloneTacData(editFp);
        if (tac._activeFpHandles) tac._activeFpHandles.draggingMove = true;
      });
      moveMk.on("drag", function () {
        const ll = moveMk.getLngLat();
        editFp.centerLng = ll.lng;
        editFp.centerLat = ll.lat;
        updateFloorplanSourceFast(ctx, editFp);
      });
      moveMk.on("dragend", function () {
        if (tac._activeFpHandles) tac._activeFpHandles.draggingMove = false;
        if (movePrev) pushUndoAction({ type: "fp_edit", fpId: editFp.id, prev: movePrev, next: cloneTacData(editFp) });
        renderFloorplansOnMaps(ctx, false);
        refreshLeftControls();
      });

      // 2. Canto SE (Escalar mantendo proporção)
      const scaleEl = document.createElement("div");
      scaleEl.className = "az-fp-handle is-scale";
      scaleEl.title = "Arrastar para redimensionar planta";
      scaleEl.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
      let scalePrev = null;
      const scaleMk = new window.maplibregl.Marker({ element: scaleEl, draggable: true })
        .setLngLat(corners[2])
        .addTo(m0);
      scaleMk.on("dragstart", function () {
        scalePrev = cloneTacData(editFp);
        if (tac._activeFpHandles) tac._activeFpHandles.draggingScale = true;
      });
      scaleMk.on("drag", function () {
        const ll = scaleMk.getLngLat();
        const mPerLat = 111320;
        const mPerLng = Math.max(1000, 111320 * Math.cos((editFp.centerLat * Math.PI) / 180));
        const dx = (ll.lng - editFp.centerLng) * mPerLng;
        const dy = (ll.lat - editFp.centerLat) * mPerLat;
        const dist = Math.max(4, Math.hypot(dx, dy));
        const asp = Math.max(0.25, Math.min(4, Number(editFp.aspect) || (editFp.halfW_m / Math.max(1, editFp.halfH_m))));
        const newHalfH = Math.max(3, Math.min(900, dist / Math.hypot(asp, 1)));
        editFp.halfH_m = Number(newHalfH.toFixed(2));
        editFp.halfW_m = Number((newHalfH * asp).toFixed(2));
        updateFloorplanSourceFast(ctx, editFp);
      });
      scaleMk.on("dragend", function () {
        if (tac._activeFpHandles) tac._activeFpHandles.draggingScale = false;
        if (scalePrev) pushUndoAction({ type: "fp_edit", fpId: editFp.id, prev: scalePrev, next: cloneTacData(editFp) });
        renderFloorplansOnMaps(ctx, false);
        refreshLeftControls();
      });

      // 3. Alça Superior (Rotação 0-360° direta por Pointer Capture para funcionar suave no Android)
      function computeRotHandleLngLat(fpObj) {
        const rad = ((Number(fpObj.angleDeg) || 0) * Math.PI) / 180;
        const mPerLat = 111320;
        const mPerLng = Math.max(1000, 111320 * Math.cos((fpObj.centerLat * Math.PI) / 180));
        const topDist = (fpObj.halfH_m || 16) * 1.25;
        const rx = topDist * Math.sin(rad);
        const ry = topDist * Math.cos(rad);
        return [fpObj.centerLng + rx / mPerLng, fpObj.centerLat + ry / mPerLat];
      }
      const rotEl = document.createElement("div");
      rotEl.className = "az-fp-handle is-rotate";
      rotEl.title = "Arrastar para rotacionar 0°–360°";
      rotEl.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="M21 12a9 9 0 1 1-2.64-6.36"/><polyline points="21 3 21 9 15 9"/></svg>';
      const rotMk = new window.maplibregl.Marker({ element: rotEl, draggable: false })
        .setLngLat(computeRotHandleLngLat(editFp))
        .addTo(m0);
      tac._activeFpHandles = { fpId: editFp.id, moveMk: moveMk, scaleMk: scaleMk, rotMk: rotMk, computeRot: computeRotHandleLngLat, draggingMove: false, draggingScale: false, draggingRot: false };
      let rotPrev = null;
      let isRotating = false;
      rotEl.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        isRotating = true;
        tac._activeFpHandles.draggingRot = true;
        rotPrev = cloneTacData(editFp);
        if (m0.dragPan) m0.dragPan.disable();
        try { rotEl.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      rotEl.addEventListener("pointermove", function (ev) {
        if (!isRotating) return;
        ev.preventDefault();
        ev.stopPropagation();
        const r = m0.getContainer().getBoundingClientRect();
        const ll = m0.unproject([ev.clientX - r.left, ev.clientY - r.top]);
        if (!ll) return;
        const mPerLat = 111320;
        const mPerLng = Math.max(1000, 111320 * Math.cos((editFp.centerLat * Math.PI) / 180));
        const dx = (ll.lng - editFp.centerLng) * mPerLng;
        const dy = (ll.lat - editFp.centerLat) * mPerLat;
        let deg = Math.round((Math.atan2(dx, dy) * 180) / Math.PI);
        deg = ((deg % 360) + 360) % 360;
        editFp.angleDeg = deg;
        rotMk.setLngLat(computeRotHandleLngLat(editFp));
        scaleMk.setLngLat(computeFloorplanCorners(editFp)[2]);
        updateFloorplanSourceFast(ctx, editFp);
        syncFloorplanAdjustBar(ctx);
      });
      function finishRotDrag(ev) {
        if (!isRotating) return;
        if (ev) ev.stopPropagation();
        isRotating = false;
        if (tac._activeFpHandles) tac._activeFpHandles.draggingRot = false;
        if (m0.dragPan && !tac.drawActive && !tac.eraserActive && !tac.mapLocked) m0.dragPan.enable();
        if (rotPrev) pushUndoAction({ type: "fp_edit", fpId: editFp.id, prev: rotPrev, next: cloneTacData(editFp) });
        rotPrev = null;
        renderFloorplansOnMaps(ctx, false);
        refreshLeftControls();
      }
      rotEl.addEventListener("pointerup", finishRotDrag);
      rotEl.addEventListener("pointercancel", finishRotDrag);

      tac.floorplanHandles.push(moveMk, scaleMk, rotMk);
    } else if (window.maplibregl && tac.maps[0]) {
      (tac.floorplans || []).forEach(function (fp) {
        if (!fp.locked || fp.visible === false) return;
        const corners = computeFloorplanCorners(fp);
        const chip = document.createElement("div");
        chip.className = "az-fp-lock-chip";
        chip.textContent = `${fp.label || "PLANTA"}`;
        const mk = new window.maplibregl.Marker({ element: chip, anchor: "bottom" })
          .setLngLat(corners[0])
          .addTo(tac.maps[0]);
        tac.floorplanHandles.push(mk);
      });
    }
    syncFloorplanAdjustBar(ctx);
    renderFloorplansListModal(ctx);
  }

  function renderFlagsOnMaps(ctx, fromSync) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    if (!fromSync) saveFlagsToStorage();
    clearFlagMarkers();
    updateFlagRingsGeoJsonOnly();
    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      if (window.maplibregl) {
        (tac.flags || []).forEach(function (f) {
          const dispCol = resolveSmartDisplayColor(f.color || "#C5A869", "flag");
          const el = document.createElement("div");
          el.className = "az-flag-pin";
          el.style.setProperty("--flag-color", dispCol);
          el.innerHTML =
            `<div class="az-flag-badge">${f.label} (${f.radiusM || 45}m)</div>` +
            `<svg width="20" height="20" viewBox="0 0 24 24" fill="${dispCol}" stroke="#0D0D0D" stroke-width="2"><path d="M5 21V4"/><path d="M5 4h11l-1.5 4L16 12H5"/></svg>`;
          const isBeingFineTuned = tac.fineTuneTarget && tac.fineTuneTarget.kind === "flag" && tac.fineTuneTarget.ref && tac.fineTuneTarget.ref.id === f.id;
          const mk = new window.maplibregl.Marker({ element: el, anchor: "bottom", draggable: Boolean(isBeingFineTuned) }).setLngLat([f.lng, f.lat]).addTo(map);
          mk.on("drag", function () {
            const ll = mk.getLngLat();
            if (!ll) return;
            f.lat = ll.lat;
            f.lng = ll.lng;
            tac.flagMarkers.forEach(function (m2) {
              if (m2._flagId === f.id && m2 !== mk) m2.setLngLat([f.lng, f.lat]);
            });
            updateFlagRingsGeoJsonOnly();
            updateRemoteCoordReadout();
          });
          mk.on("dragend", function () {
            f.updatedAt = Date.now();
            if (!fromSync) saveFlagsToStorage();
            if (tac.fineTuneTarget && tac.fineTuneTarget.kind === "flag" && tac.fineTuneTarget.ref === f) {
              updateRemoteCoordReadout();
            }
            checkGeofenceProximityAlerts();
          });
          mk._flagId = f.id;
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (tac.eraserActive) {
              const removedFlag = cloneTacData(f);
              tac.flags = tac.flags.filter(function (x) { return x.id !== f.id; });
              pushUndoAction({ type: "del_flags", flags: [removedFlag] });
              renderFlagsOnMaps(false);
              refreshLeftControls();
              return;
            }
            openFlagActionModal(f);
          });
          tac.flagMarkers.push(mk);
        });
      }
    });
    checkGeofenceProximityAlerts();
    if (!fromSync && tac.roomCode) broadcastPacket({ kind: "flags_sync_all", flags: tac.flags });
  }

  function isPointInsideGeomZone(ctx, lat, lng, g) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    const cosLat = Math.max(0.2, Math.cos((g.lat * Math.PI) / 180));
    const dLatM = (lat - g.lat) * 111320;
    const dLngM = (lng - g.lng) * 111320 * cosLat;
    if (g.shape === "circle") {
      const r = Math.max(10, g.widthM || 150);
      return Math.hypot(dLatM, dLngM) <= r;
    }
    const halfH = Math.max(10, (g.heightM || 150) / 2);
    const halfW = Math.max(10, (g.widthM || 250) / 2);
    if (g.shape === "rect") {
      return Math.abs(dLatM) <= halfH && Math.abs(dLngM) <= halfW;
    }
    const norm = Math.pow(dLngM / halfW, 2) + Math.pow(dLatM / halfH, 2);
    return norm <= 1.0;
  }

  function checkGeofenceProximityAlerts(ctx) {
    var tac = ctx.tac, TERRAIN_TRACE_META = ctx.TERRAIN_TRACE_META, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, openTraceDetailModal = ctx.openTraceDetailModal, scheduleRoomPersist = ctx.scheduleRoomPersist, broadcastPacket = ctx.broadcastPacket, saveFloorplansToStorage = ctx.saveFloorplansToStorage, computeFloorplanCorners = ctx.computeFloorplanCorners, clearFloorplanHandles = ctx.clearFloorplanHandles, getFloorplanBeforeLayerId = ctx.getFloorplanBeforeLayerId, hexToRgb = ctx.hexToRgb, escapeHtmlTac = ctx.escapeHtmlTac, pushUndoAction = ctx.pushUndoAction, clearFlagMarkers = ctx.clearFlagMarkers, updateFlagRingsGeoJsonOnly = ctx.updateFlagRingsGeoJsonOnly, saveFlagsToStorage = ctx.saveFlagsToStorage, openFlagActionModal = ctx.openFlagActionModal, getColorHex = ctx.getColorHex, showToast = ctx.showToast, playTone = ctx.playTone, calcDistAndBearing = ctx.calcDistAndBearing, getActiveMap = ctx.getActiveMap, updateTerrainTracesGeoJsonOnly = ctx.updateTerrainTracesGeoJsonOnly, clearTraceVertexHandles = ctx.clearTraceVertexHandles;
    const zones = [];
    (tac.flags || []).forEach(function (f) {
      zones.push({ zKey: "flag_" + f.id, kind: "BANDEIRA", name: f.label || "BANDEIRA", shape: "circle", lat: f.lat, lng: f.lng, radius: f.radiusM || 45 });
    });
    if (tac.circleCenter && typeof tac.circleCenter.lat === "number") {
      zones.push({ zKey: "circle_main", kind: "PERÍMETRO", name: "PERÍMETRO", shape: "circle", lat: tac.circleCenter.lat, lng: tac.circleCenter.lng, radius: tac.circleRadius || 150 });
    }
    (tac.tacticalGeoms || []).forEach(function (g) {
      zones.push({ zKey: "geom_" + g.id, kind: "GEOMETRIA", name: g.label || "SETOR", shape: g.shape || "rect", lat: g.lat, lng: g.lng, widthM: g.widthM || 250, heightM: g.heightM || 150, geomRef: g });
    });

    const operators = [];
    if (tac.myPos && typeof tac.myPos.lat === "number") {
      operators.push({ uid: tac.myId, name: tac.myQra || "VOCÊ", lat: tac.myPos.lat, lng: tac.myPos.lng });
    }
    Object.values(tac.teammates || {}).forEach(function (m) {
      if (typeof m.lat === "number" && typeof m.lng === "number") {
        operators.push({ uid: m.uid, name: m.qra || "ALIADO", lat: m.lat, lng: m.lng });
      }
    });

    zones.forEach(function (z) {
      operators.forEach(function (op) {
        const k = z.zKey + "::" + op.uid;
        let inside = false;
        let distInfo = "";
        if (z.geomRef) {
          inside = isPointInsideGeomZone(ctx, op.lat, op.lng, z.geomRef);
        } else {
          const d = calcDistAndBearing(op.lat, op.lng, z.lat, z.lng).dist;
          inside = d <= z.radius;
          distInfo = ` (${Math.round(d)}m)`;
        }
        const wasInside = tac.geofenceInsideMap[k] === true;
        if (inside && !wasInside) {
          tac.geofenceInsideMap[k] = true;
          const supAudio = tac._suppressGeofenceSoundUntil && Date.now() < tac._suppressGeofenceSoundUntil;
          if (!tac.stealthSilent && !supAudio) {
            vibratePattern([280, 100, 280, 100, 320]);
            try { playTone(880, 1360, 0.24, 0.18); } catch (_) {}
            if (window.AzVoiceJarvis) window.AzVoiceJarvis.speak(`${op.name} entrou no perímetro.`, "domo_in");
          }
          showToast(`CHEGOU EM ${z.kind}: ${op.name} → ${z.name}${distInfo}`, 4200, true);
        } else if (!inside && wasInside) {
          let outsideConfirm = true;
          if (!z.geomRef) {
            const dOut = calcDistAndBearing(op.lat, op.lng, z.lat, z.lng).dist;
            outsideConfirm = dOut > (z.radius + 8);
          }
          if (outsideConfirm) {
            tac.geofenceInsideMap[k] = false;
            if (!tac.stealthSilent) {
              vibratePattern([180, 80, 180, 80, 260]);
              try { playTone(1040, 520, 0.26, 0.18); } catch (_) {}
              if (window.AzVoiceJarvis) window.AzVoiceJarvis.speak(`${op.name} saiu do perímetro.`, "domo_out");
            }
            showToast(`SAIU DE ${z.kind}: ${op.name} deixou ${z.name}`, 4200, true);
          }
        }
      });
    });
  }

  function exportGrgTacticalPng(ctx) {
    var tac = ctx.tac, getActiveMap = ctx.getActiveMap, getGrgContrastColors = ctx.getGrgContrastColors, showToast = ctx.showToast, calcDistAndBearing = ctx.calcDistAndBearing, savePegadasToStorage = ctx.savePegadasToStorage, clearPegadasTimeMarkers = ctx.clearPegadasTimeMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getColorHex = ctx.getColorHex, formatPegadaAgeLabel = ctx.formatPegadaAgeLabel, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate;
    if (!tac.grgConfig) { showToast("Gere uma grade GRG antes de exportar."); return; }
    const n = tac.grgConfig.dim;
    const size = 760, pad = 60, cell = (size - pad * 2) / n;
    const cv = document.createElement("canvas");
    cv.width = size; cv.height = size + 64;
    const c2d = cv.getContext("2d");
    c2d.fillStyle = "#0D0D0D";
    c2d.fillRect(0, 0, cv.width, cv.height);
    c2d.fillStyle = "#C5A869";
    c2d.font = "bold 18px monospace";
    c2d.fillText(`AZIMUTE GRG ${n}x${n} (${tac.grgConfig.cellMeters}m/quad)`, 24, 34);
    c2d.fillStyle = "#9E9A8F";
    c2d.font = "12px monospace";
    c2d.fillText(`CENTRO: ${tac.grgConfig.centerLat.toFixed(5)}, ${tac.grgConfig.centerLng.toFixed(5)} | N ↑`, 24, 54);
    c2d.strokeStyle = "#C5A869";
    c2d.lineWidth = 2;
    for (let i = 0; i <= n; i++) {
      c2d.beginPath(); c2d.moveTo(pad, pad + 40 + i * cell); c2d.lineTo(size - pad, pad + 40 + i * cell); c2d.stroke();
      c2d.beginPath(); c2d.moveTo(pad + i * cell, pad + 40); c2d.lineTo(pad + i * cell, size - pad + 40); c2d.stroke();
    }
    c2d.fillStyle = "#FFFFFF";
    c2d.font = "bold 16px monospace";
    c2d.textAlign = "center"; c2d.textBaseline = "middle";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        c2d.fillText(String.fromCharCode(65 + r) + (c + 1), pad + (c + 0.5) * cell, pad + 40 + (r + 0.5) * cell);
      }
    }
    const a = document.createElement("a");
    a.href = cv.toDataURL("image/png");
    a.download = `AZIMUTE_GRG_${n}x${n}.png`;
    a.click();
    showToast("Grade GRG exportada em imagem PNG.");
  }

  function appendPointToPegadasBuffer(ctx, arr, lat, lng, ts) {
    var tac = ctx.tac, getActiveMap = ctx.getActiveMap, getGrgContrastColors = ctx.getGrgContrastColors, showToast = ctx.showToast, calcDistAndBearing = ctx.calcDistAndBearing, savePegadasToStorage = ctx.savePegadasToStorage, clearPegadasTimeMarkers = ctx.clearPegadasTimeMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getColorHex = ctx.getColorHex, formatPegadaAgeLabel = ctx.formatPegadaAgeLabel, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate;
    if (!Array.isArray(arr) || typeof lat !== "number" || typeof lng !== "number") return false;
    const tStamp = ts || Date.now();
    if (arr.length > 0) {
      const last = arr[arr.length - 1];
      const d = calcDistAndBearing(last[0], last[1], lat, lng).dist;
      if (d < 15) return false;
    }
    arr.push([Number(lat.toFixed(6)), Number(lng.toFixed(6)), tStamp]);
    // Mantém buffer circular dos últimos 2.000 metros (2 km)
    while (arr.length > 2) {
      let totalM = 0;
      for (let i = 1; i < arr.length; i++) {
        totalM += calcDistAndBearing(arr[i - 1][0], arr[i - 1][1], arr[i][0], arr[i][1]).dist;
      }
      if (totalM <= 2000) break;
      arr.shift();
    }
    return true;
  }

  function renderPegadasOnMaps(ctx) {
    var tac = ctx.tac, getActiveMap = ctx.getActiveMap, getGrgContrastColors = ctx.getGrgContrastColors, showToast = ctx.showToast, calcDistAndBearing = ctx.calcDistAndBearing, savePegadasToStorage = ctx.savePegadasToStorage, clearPegadasTimeMarkers = ctx.clearPegadasTimeMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getColorHex = ctx.getColorHex, formatPegadaAgeLabel = ctx.formatPegadaAgeLabel, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate;
    clearPegadasTimeMarkers();
    const features = [];
    const markerSamples = [];

    Object.keys(tac.visiblePegadasUids || {}).forEach(function (uid) {
      if (!tac.visiblePegadasUids[uid]) return;
      let pts = [];
      let colorId = tac.myColorId;
      let labelOwner = tac.myQra || "VOCÊ";

      if (uid === tac.myId) {
        pts = tac.myPassivePegadas || [];
      } else {
        const mate = tac.teammates[uid];
        const mirror = tac.matePassivePegadas[uid];
        pts = (mirror && Array.isArray(mirror.points)) ? mirror.points : [];
        colorId = (mate && mate.colorId) || (mirror && mirror.colorId) || "ciano";
        labelOwner = (mate && mate.qra) || (mirror && mirror.qra) || "ALIADO";
      }

      if (pts.length >= 2) {
        const col = resolveSmartDisplayColor(getColorHex(colorId), "line");
        features.push({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: pts.map(function (p) { return [p[1], p[0]]; })
          },
          properties: { color: col, uid: uid }
        });

        const idxs = [0];
        if (pts.length >= 5) idxs.push(Math.floor(pts.length / 2));
        idxs.push(pts.length - 1);
        idxs.forEach(function (pi, idxPos) {
          const p = pts[pi];
          const isLast = pi === pts.length - 1;
          markerSamples.push({
            lat: p[0],
            lng: p[1],
            col: col,
            text: (idxPos === 0 ? `${labelOwner} • ` : "") + formatPegadaAgeLabel(p[2], isLast)
          });
        });
      }
    });

    const gj = { type: "FeatureCollection", features: features };
    tac.maps.forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      if (m.getSource("az-pegadas-src")) m.getSource("az-pegadas-src").setData(gj);
      else if (features.length > 0) {
        m.addSource("az-pegadas-src", { type: "geojson", data: gj });
        m.addLayer({
          id: "az-pegadas-line",
          type: "line",
          source: "az-pegadas-src",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": ["coalesce", ["get", "color"], "#C5A869"],
            "line-width": 3.4,
            "line-dasharray": [2, 1.5],
            "line-opacity": 0.92
          }
        });
      }
      if (window.maplibregl) {
        markerSamples.forEach(function (ms) {
          const el = document.createElement("div");
          el.className = "az-pegada-time-pin";
          el.style.setProperty("--peg-col", ms.col);
          el.textContent = ms.text;
          const mk = new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([ms.lng, ms.lat]).addTo(m);
          tac.pegadasTimeMarkers.push(mk);
        });
      }
    });
  }

  global.AzMapFloorplansTerrain = {
    exportGrgTacticalPng: exportGrgTacticalPng,
    appendPointToPegadasBuffer: appendPointToPegadasBuffer,
    renderPegadasOnMaps: renderPegadasOnMaps,
    renderTerrainTracesOnMaps: renderTerrainTracesOnMaps,
    updateFloorplanSourceFast: updateFloorplanSourceFast,
    syncFloorplanAdjustBar: syncFloorplanAdjustBar,
    renderFloorplansListModal: renderFloorplansListModal,
    renderFloorplansOnMaps: renderFloorplansOnMaps,
    renderFlagsOnMaps: renderFlagsOnMaps,
    isPointInsideGeomZone: isPointInsideGeomZone,
    checkGeofenceProximityAlerts: checkGeofenceProximityAlerts
  };
})(window);
