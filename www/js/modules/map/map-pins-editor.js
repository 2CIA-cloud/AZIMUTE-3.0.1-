(function (global) {
  "use strict";

  function renderMapTextsOnMaps(ctx, fromSync) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    if (!fromSync) saveMapTextsToStorage();
    clearMapTextMarkers();
    if (!window.maplibregl) return;
    const isDarkBg = isCurrentViewerDarkBg();
    const defaultBgChip = isDarkBg ? "rgba(13, 13, 13, 0.72)" : "rgba(255, 255, 255, 0.84)";

    tac.maps.forEach(function (map) {
      if (!canDrawOnMap(map)) return;
      (tac.mapTexts || []).forEach(function (t) {
        const dispCol = resolveSmartDisplayColor(t.color || getColorHex(tac.myColorId), "text");
        const hasCustomBg = Boolean(t.bgColor && t.bgColor !== "transparent");
        const bgCss = hasCustomBg ? t.bgColor : defaultBgChip;
        const textShadowCss = hasCustomBg
          ? (getRelativeLuminance(t.bgColor) > 0.45 ? "0 1px 1px rgba(255,255,255,0.65)" : "0 1px 2px rgba(0,0,0,0.85)")
          : (isDarkBg ? "0 1px 3px #000000, 0 0 4px #000000" : "0 1px 2px #FFFFFF, 0 0 3px #FFFFFF");
        const angle = typeof t.angleDeg === "number" ? t.angleDeg : 0;

        const el = document.createElement("div");
        el.className = "az-map-text-pin";
        const inner = document.createElement("div");
        inner.className = "az-map-text-inner";
        inner.style.color = dispCol;
        inner.style.fontSize = (t.sizePx || 14) + "px";
        inner.style.background = bgCss;
        inner.style.border = "1px solid " + dispCol;
        inner.style.textShadow = textShadowCss;
        inner.style.transform = `rotate(${angle}deg)`;
        inner.textContent = t.text || "TEXTO";
        inner.title = "Toque para editar texto, girar, aumentar, fundo ou mover";
        el.appendChild(inner);

        el.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (tac.eraserActive) {
            const removedTxt = cloneTacData(t);
            tac.mapTexts = tac.mapTexts.filter(function (x) { return x.id !== t.id; });
            pushUndoAction({ type: "del_texts", texts: [removedTxt] });
            renderMapTextsOnMaps(ctx, false);
            refreshLeftControls();
            return;
          }
          openMapTextComposer({ lat: t.lat, lng: t.lng }, ev.clientX, ev.clientY, t);
        });

        const isFt = tac.fineTuneTarget && tac.fineTuneTarget.kind === "text" && tac.fineTuneTarget.ref === t;
        const mk = new window.maplibregl.Marker({ element: el, anchor: "center", draggable: Boolean(isFt) })
          .setLngLat([t.lng, t.lat])
          .addTo(map);
        mk.on("drag", function () {
          const ll = mk.getLngLat();
          if (!ll) return;
          t.lat = ll.lat;
          t.lng = ll.lng;
          tac.textMarkers.forEach(function (m2) {
            if (m2._textId === t.id && m2 !== mk) m2.setLngLat([t.lng, t.lat]);
          });
          updateRemoteCoordReadout();
        });
        mk.on("dragend", function () {
          t.updatedAt = Date.now();
          saveMapTextsToStorage();
          updateRemoteCoordReadout();
        });
        mk._textId = t.id;
        tac.textMarkers.push(mk);
      });
    });
    if (!fromSync && tac.roomCode) broadcastPacket({ kind: "texts_sync_all", texts: tac.mapTexts });
  }

  function buildCameraFovFeature(ctx, lng, lat, angleDeg, colorHex, spreadDeg, rangeM) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    const ang = Number.isFinite(Number(angleDeg)) ? Number(angleDeg) : 0;
    const spread = Number.isFinite(Number(spreadDeg)) ? Number(spreadDeg) : 54;
    const dist = Number.isFinite(Number(rangeM)) ? Number(rangeM) : 120;
    const half = spread / 2;
    const steps = 18;
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const ring = [[lng, lat]];
    for (let i = 0; i <= steps; i++) {
      const bearing = ang - half + (spread * i) / steps;
      const rad = (bearing * Math.PI) / 180;
      const dLat = (Math.cos(rad) * dist) / 111320;
      const dLng = (Math.sin(rad) * dist) / (111320 * cosLat);
      ring.push([lng + dLng, lat + dLat]);
    }
    ring.push([lng, lat]);
    return {
      type: "Feature",
      properties: { color: colorHex || "#22C55E" },
      geometry: { type: "Polygon", coordinates: [ring] }
    };
  }

  function updateCameraConesGeoJsonOnly(ctx) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    const features = [];
    const pinModal = document.getElementById("azPinEditorModal");
    const isEditingCamInModal = Boolean(pinModal && pinModal.classList.contains("is-open") && tac.editingPinIconId === "camera");
    let handledEditingId = false;

    (tac.pins || []).forEach(function (p) {
      if (!p || p.isGhost || typeof p.lng !== "number" || typeof p.lat !== "number") return;
      const isTargetEdit = isEditingCamInModal && tac.editingPinObj && tac.editingPinObj.id === p.id;
      if (p.iconId !== "camera" && p.iconId !== "olheiro" && !isTargetEdit) return;
      const ang = isTargetEdit ? (tac.editingPinCamAngle || 0) : (p.camAngleDeg || p.coneDeg || 0);
      const rawCol = isTargetEdit ? (tac.editingPinColorHex || p.colorHex || "#C5A869") : (p.colorHex || "#C5A869");
      const dispCol = resolveSmartDisplayColor(rawCol, "pin");
      if (isTargetEdit) handledEditingId = true;
      const spread = p.iconId === "olheiro" ? (Number(p.coneSpreadDeg) || 60) : 54;
      const range = p.iconId === "olheiro" ? (Number(p.coneRangeM) || 120) : 120;
      features.push(buildCameraFovFeature(ctx, p.lng, p.lat, ang, dispCol, spread, range));
    });

    if (isEditingCamInModal && !handledEditingId && tac.pendingPinCoords && typeof tac.pendingPinCoords.lng === "number" && typeof tac.pendingPinCoords.lat === "number") {
      const prevCol = resolveSmartDisplayColor(tac.editingPinColorHex || getColorHex(tac.myColorId), "pin");
      features.push(buildCameraFovFeature(ctx, tac.pendingPinCoords.lng, tac.pendingPinCoords.lat, tac.editingPinCamAngle || 0, prevCol, 54, 120));
    }

    const fc = { type: "FeatureCollection", features: features };
    (tac.maps || []).forEach(function (m) {
      if (!canDrawOnMap(m)) return;
      try {
        if (m.getSource("az-tac-cam-cones-src")) {
          m.getSource("az-tac-cam-cones-src").setData(fc);
        } else {
          m.addSource("az-tac-cam-cones-src", { type: "geojson", data: fc });
          m.addLayer({
            id: "az-tac-cam-cones-fill",
            type: "fill",
            source: "az-tac-cam-cones-src",
            paint: { "fill-color": ["coalesce", ["get", "color"], "#22C55E"], "fill-opacity": 0.34 }
          });
          m.addLayer({
            id: "az-tac-cam-cones-line",
            type: "line",
            source: "az-tac-cam-cones-src",
            paint: { "line-color": ["coalesce", ["get", "color"], "#22C55E"], "line-width": 1.6, "line-opacity": 0.8 }
          });
        }
      } catch (_) {}
    });
  }

  function updatePinsCounter(ctx) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    const badge = document.getElementById("azTopPinsCount");
    if (!badge) return;
    const seen = new Set();
    const addId = function (id, lat, lng) {
      if (id) {
        seen.add(String(id));
      } else if (Number.isFinite(Number(lat)) && Number.isFinite(Number(lng))) {
        seen.add(`${Number(lat).toFixed(5)}_${Number(lng).toFixed(5)}`);
      }
    };
    (tac.pins || []).forEach(function (p) {
      if (p && !p.isGhost) addId(p.id, p.lat, p.lng);
    });
    (tac.pontosFuturos || []).forEach(function (pf) {
      if (pf) addId(pf.id, pf.lat, pf.lng);
    });
    if (window.AzPinsManager && typeof window.AzPinsManager.getAllPins === "function") {
      try {
        window.AzPinsManager.getAllPins().forEach(function (ap) {
          if (ap) addId(ap.id, ap.lat, ap.lng);
        });
      } catch (_) {}
    }
    try {
      const savedTac = JSON.parse(localStorage.getItem("az_tac_saved_pins_v1") || "[]");
      if (Array.isArray(savedTac)) {
        savedTac.forEach(function (sp) { if (sp) addId(sp.id, sp.lat, sp.lng); });
      }
    } catch (_) {}
    try {
      const savedGeo = JSON.parse(localStorage.getItem("az_geo_pins_v1") || "[]");
      if (Array.isArray(savedGeo)) {
        savedGeo.forEach(function (gp) { if (gp) addId(gp.id, gp.lat, gp.lng); });
      }
    } catch (_) {}
    badge.textContent = String(seen.size);
  }

  function openPinEditorModal(ctx, editObj, coords, defaultType) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    tac.editingPinObj = editObj || null;
    tac.pendingPinCoords = coords || (editObj ? { lng: editObj.lng, lat: editObj.lat } : null);
    tac.pendingPinType = (editObj && editObj.type) || defaultType || "custom";
    tac.editingPinColorHex = (editObj && editObj.colorHex) || getColorHex(tac.myColorId);
    tac.editingPinIconId = (editObj && editObj.iconId) || (tac.pendingPinType === "vtr" ? "carro" : (tac.pendingPinType === "casa" ? "casa" : "padrao"));
    tac.editingPinCamAngle = (editObj && typeof editObj.camAngleDeg === "number") ? editObj.camAngleDeg : 0;
    tac.editingPinPhotoUrls = getPinPhotos(editObj);
    tac._pinPhotoSwapMode = false;

    const hdr = document.getElementById("azPinModalHeader");
    const subId = document.getElementById("azPinModalSubId");
    const inp = document.getElementById("azPinCustomNameInput");
    const obsInp = document.getElementById("azPinObsInput");
    const typeSel = document.getElementById("azPinTypeSelect");
    const delBtn = document.getElementById("azDeletePinEditorBtn");
    const colRow = document.getElementById("azPinColorRow");

    if (hdr) hdr.textContent = editObj ? "EDITAR MARCADOR" : (tac.pendingPinType === "vtr" ? "MARCAR VIATURA" : "NOVO MARCADOR");
    if (subId) subId.textContent = editObj ? ("Marcador ID: #" + String(editObj.id || "").slice(-4)) : "Novo marcador";
    if (inp) inp.value = editObj ? String(editObj.rawTitle || editObj.label || "").replace(/^\[FOTO\]\s*/i, "") : "";
    if (obsInp) obsInp.value = editObj ? String(editObj.observacao || "") : "";
    if (typeSel) typeSel.value = ["custom", "casa", "gpe", "vtr", "photo_pin"].includes(tac.pendingPinType) ? tac.pendingPinType : "custom";
    if (delBtn) delBtn.style.display = editObj ? "inline-flex" : "none";
    syncPinEditorPhotoUi();

    if (colRow) {
      const opts = [getColorHex(tac.myColorId), "#EF4444", "#C5A869", "#3B82F6", "#22C55E", "#F97316", "#06B6D4", "#F8FAFC"]
        .filter(function (c, i, a) { return a.findIndex(function (x) { return x.toUpperCase() === c.toUpperCase(); }) === i; });
      const curHex = (tac.editingPinColorHex || getColorHex(tac.myColorId)).toUpperCase();
      colRow.innerHTML = opts.map(function (hex) {
        const act = hex.toUpperCase() === curHex ? " is-active" : "";
        return `<button type="button" class="az-text-color-swatch${act}" data-pin-col="${hex}" style="background:${hex};width:24px;height:24px;" title="${hex}"></button>`;
      }).join("");
      colRow.querySelectorAll("[data-pin-col]").forEach(function (sw) {
        sw.addEventListener("click", function (ev) {
          ev.stopPropagation();
          tac.editingPinColorHex = sw.getAttribute("data-pin-col");
          colRow.querySelectorAll(".az-text-color-swatch").forEach(function (s2) {
            s2.classList.toggle("is-active", s2 === sw);
          });
          renderPinIconPickerGrid();
        });
      });
    }
    renderPinIconPickerGrid();
    document.getElementById("azPinEditorModal").classList.add("is-open");
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly(ctx);
  }

  function deletePinById(ctx, pinId, skipHistory) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    const idx = tac.pins.findIndex(function (p) { return p.id === pinId; });
    if (idx === -1) return;
    const removedPin = tac.pins[idx];
    if (removedPin && !removedPin.isGhost) markTacItemDeleted(removedPin.id);
    tac.pins[idx].markers.forEach(function (i) { i.marker.remove(); });
    tac.pins.splice(idx, 1);
    if (!skipHistory && removedPin && !removedPin.isGhost) {
      pushUndoAction({
        type: "del_pin",
        pin: {
          id: removedPin.id,
          type: removedPin.type,
          label: removedPin.label,
          rawTitle: removedPin.rawTitle,
          colorHex: removedPin.colorHex,
          iconId: removedPin.iconId || "padrao",
          camAngleDeg: removedPin.camAngleDeg || 0,
          photoUrl: removedPin.photoUrl || "",
          lng: removedPin.lng,
          lat: removedPin.lat
        }
      });
    }
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.some(function (t) { return t.id === pinId; })) {
      removeBloodhoundTargetById(pinId);
    }
    const activeDest = typeof window.azimuteGetActiveRouteDest === "function" ? window.azimuteGetActiveRouteDest() : null;
    const tacDest = tac.activeRouteTarget;
    const matchGeo = activeDest && removedPin && Math.abs(activeDest.lat - removedPin.lat) < 0.0004 && Math.abs(activeDest.lng - removedPin.lng) < 0.0004;
    const matchTac = tacDest && removedPin && Math.abs(tacDest.lat - removedPin.lat) < 0.0004 && Math.abs(tacDest.lng - removedPin.lng) < 0.0004;
    if (matchGeo || matchTac) {
      clearRouteFromMaps();
    }
    savePinsToStorage();
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly(ctx);
    broadcastPacket({ kind: "del_pin", pinId: pinId });
    refreshLeftControls();
    renderEdgeIndicators();
    if (!skipHistory) showToast("Marcador removido.");
  }

  function openPinDetailCard(ctx, pinObj) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    if (!pinObj) return;
    tac.activePin = pinObj;
    const iconEl = document.getElementById("azPhotoViewerIcon");
    const titleEl = document.getElementById("azPhotoViewerTitle");
    const coordsEl = document.getElementById("azPhotoViewerCoords");
    const locEl = document.getElementById("azPhotoViewerLocationInfo");
    const detailsBtn = document.getElementById("azPhotoViewerDetailsBtn");
    const detailsBox = document.getElementById("azPhotoViewerDetailsBox");
    const imgEl = document.getElementById("azPhotoViewerImg");
    const galEl = document.getElementById("azPhotoViewerGallery");
    const obsWrap = document.getElementById("azPhotoViewerObsWrap");
    const capEl = document.getElementById("azPhotoViewerCaption");

    if (detailsBox) {
      detailsBox.style.display = "none";
      detailsBox.innerHTML = "";
    }
    if (detailsBtn) {
      detailsBtn.classList.remove("is-primary");
      detailsBtn.onclick = function () {
        if (!detailsBox) return;
        const open = detailsBox.style.display === "none";
        if (open) {
          renderPinDetailsBox(pinObj);
          detailsBox.style.display = "block";
          detailsBtn.classList.add("is-primary");
        } else {
          detailsBox.style.display = "none";
          detailsBtn.classList.remove("is-primary");
        }
      };
    }

    const smartCol = resolveSmartDisplayColor(pinObj.colorHex || "#C5A869", "pin");
    if (iconEl) iconEl.innerHTML = buildPinCircleIconHtml(pinObj.iconId || "padrao", smartCol, 30);
    if (titleEl) titleEl.textContent = String(pinObj.rawTitle || pinObj.label || "MARCADOR").replace(/^\[FOTO\]\s*/i, "");
    const latNum = Number(pinObj.lat);
    const lngNum = Number(pinObj.lng);
    if (coordsEl) {
      coordsEl.textContent = (Number.isFinite(latNum) && Number.isFinite(lngNum))
        ? `${latNum.toFixed(6)}, ${lngNum.toFixed(6)}`
        : "--";
    }
    if (locEl && Number.isFinite(latNum) && Number.isFinite(lngNum)) {
      const cachedAddr = String(pinObj._resolvedAddress || pinObj.endereco || "").trim();
      const cachedUnit = String(pinObj._resolvedUnit || resolvePinUnitLabel(cachedAddr, "", latNum, lngNum) || "").trim();
      const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
      renderPinLocationInfo(locEl, cachedAddr, cachedUnit, !cachedAddr && isOnline);
      if (!cachedAddr && isOnline) {
        const targetId = pinObj.id;
        fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latNum.toFixed(6)}&lon=${lngNum.toFixed(6)}&zoom=18&addressdetails=1&accept-language=pt-BR`)
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (data) {
            if (!data || !data.address) {
              if (tac.activePin && tac.activePin.id === targetId) {
                renderPinLocationInfo(locEl, "", cachedUnit, false);
              }
              return;
            }
            const a = data.address;
            const road = a.road || a.pedestrian || a.footway || a.path || "";
            const suburb = a.suburb || a.neighbourhood || a.quarter || "";
            const city = a.city || a.town || a.municipality || "";
            const pop = a.hamlet || a.village || a.residential || "";
            const fullAddr = [road, suburb].filter(Boolean).join(" - ") || [suburb, city].filter(Boolean).join(" - ") || "";
            const unitLabel = resolvePinUnitLabel(`${suburb} ${fullAddr} ${data.display_name || ""}`, city, latNum, lngNum) || cachedUnit;
            pinObj._resolvedAddress = fullAddr;
            pinObj._resolvedSuburb = suburb;
            pinObj._resolvedCity = city;
            pinObj._resolvedPopular = pop;
            pinObj._resolvedUnit = unitLabel;
            if (fullAddr && !pinObj.endereco) pinObj.endereco = fullAddr;
            if (tac.activePin && tac.activePin.id === targetId) {
              renderPinLocationInfo(locEl, fullAddr + (pop ? ` (${pop})` : ""), unitLabel, false);
              if (detailsBox && detailsBox.style.display !== "none") {
                renderPinDetailsBox(pinObj);
              }
            }
          })
          .catch(function () {
            if (tac.activePin && tac.activePin.id === targetId) {
              renderPinLocationInfo(locEl, cachedAddr, cachedUnit, false);
            }
          });
      }
    } else if (locEl) {
      renderPinLocationInfo(locEl, "", "", false);
    }
    const photos = getPinPhotos(pinObj);
    if (imgEl) {
      if (photos.length > 0) {
        imgEl.src = photos[0];
        imgEl.style.display = "block";
      } else {
        imgEl.removeAttribute("src");
        imgEl.style.display = "none";
      }
    }
    if (galEl) {
      if (photos.length > 1) {
        galEl.style.display = "flex";
        galEl.innerHTML = photos.map(function (src, idx) {
          return `<button type="button" data-card-photo-idx="${idx}" style="width:54px;height:36px;padding:0;border-radius:6px;overflow:hidden;border:1.5px solid ${idx === 0 ? "#C5A869" : "#262629"};background:#0D0D0D;flex-shrink:0;cursor:pointer;"><img src="${src}" alt="Foto ${idx + 1}" style="width:100%;height:100%;object-fit:cover;display:block;"></button>`;
        }).join("");
        galEl.querySelectorAll("[data-card-photo-idx]").forEach(function (btn) {
          btn.onclick = function () {
            const idx = parseInt(btn.getAttribute("data-card-photo-idx"), 10);
            if (imgEl && photos[idx]) imgEl.src = photos[idx];
            galEl.querySelectorAll("[data-card-photo-idx]").forEach(function (b2, j) {
              b2.style.borderColor = j === idx ? "#C5A869" : "#262629";
            });
          };
        });
      } else {
        galEl.innerHTML = "";
        galEl.style.display = "none";
      }
    }
    const obs = String(pinObj.observacao || "").trim();
    if (obsWrap && capEl) {
      if (obs) {
        capEl.textContent = obs;
        obsWrap.style.display = "flex";
      } else {
        capEl.textContent = "";
        obsWrap.style.display = "none";
      }
    }
    const modal = document.getElementById("azPhotoViewerModal");
    if (modal) modal.classList.add("is-open");
  }

  function attachPinToMap(ctx, pinObj, mapInst) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    if (!mapInst || !window.maplibregl) return;
    const el = document.createElement("div");
    el.className = "az-tac-pin" + (pinObj.type === "gpe" ? " is-gpe" : pinObj.type === "photo_pin" ? " is-photo-pin" : "") + (pinObj.isGhost ? " is-ghost" : "");
    const initSmartPin = resolveSmartDisplayColor(pinObj.colorHex || "#C5A869", "pin");
    el.style.setProperty("--pin-color", initSmartPin);
    el.style.setProperty("--pin-text-color", getRelativeLuminance(initSmartPin) > 0.42 ? "#0D0D0D" : "#FFFFFF");
    el.innerHTML = buildPinVisualHtml(pinObj, initSmartPin);
    const marker = new window.maplibregl.Marker({ element: el, anchor: "bottom" }).setLngLat([pinObj.lng, pinObj.lat]).addTo(mapInst);
    pinObj.markers.push({ marker: marker, el: el });
    updatePinsCounter(ctx);

    function syncDraggedPin(isEnd) {
      const ll = marker.getLngLat();
      if (!ll) return;
      pinObj.lat = ll.lat;
      pinObj.lng = ll.lng;
      pinObj.markers.forEach(function (it) {
        if (it.marker && it.marker !== marker) it.marker.setLngLat([pinObj.lng, pinObj.lat]);
      });
      if (tac.fineTunePin === pinObj) updateRemoteCoordReadout();
      if (tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === pinObj.id) {
        updateBloodhoundVector();
      }
      if (isEnd) renderEdgeIndicators();
    }
    marker.on("drag", function () { syncDraggedPin(false); });
    marker.on("dragend", function () { syncDraggedPin(true); });

    el.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (tac.eraserActive && !pinObj.isGhost) {
        deletePinById(ctx, pinObj.id);
        return;
      }
      if (pinObj.isGhost) {
        showToast(`Última posição: ${pinObj.lat.toFixed(5)}, ${pinObj.lng.toFixed(5)} • ${pinObj.lastSeenStr || ""}`, 4500);
        return;
      }
      if (window.AzPinsWebMode && window.AzPinsWebMode.active && typeof window.AzPinsWebMode.togglePin === "function") {
        window.AzPinsWebMode.togglePin(pinObj);
        return;
      }
      openPinDetailCard(ctx, pinObj);
    });
  }

  function upsertTacticalPin(ctx, data, fromSync, skipHistory) {
    var tac = ctx.tac, clearMapTextMarkers = ctx.clearMapTextMarkers, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, openMapTextComposer = ctx.openMapTextComposer, pushUndoAction = ctx.pushUndoAction, saveMapTextsToStorage = ctx.saveMapTextsToStorage, broadcastPacket = ctx.broadcastPacket, refreshLeftControls = ctx.refreshLeftControls, canDrawOnMap = ctx.canDrawOnMap, scheduleStyleRehydrate = ctx.scheduleStyleRehydrate, getColorHex = ctx.getColorHex, closeDock = ctx.closeDock, disarmAllTacticalTools = ctx.disarmAllTacticalTools, getActiveMap = ctx.getActiveMap, renderPinIconPickerGrid = ctx.renderPinIconPickerGrid, syncPinEditorPhotoUi = ctx.syncPinEditorPhotoUi, getPinPhotos = ctx.getPinPhotos, buildPinCircleIconHtml = ctx.buildPinCircleIconHtml, buildPinVisualHtml = ctx.buildPinVisualHtml, getPinIconDef = ctx.getPinIconDef, escapeHtmlTac = ctx.escapeHtmlTac, calcDistAndBearing = ctx.calcDistAndBearing, formatEtaMinText = ctx.formatEtaMinText, openRemoteFineTune = ctx.openRemoteFineTune, savePinsToStorage = ctx.savePinsToStorage, markTacItemDeleted = ctx.markTacItemDeleted, scheduleRoomPersist = ctx.scheduleRoomPersist, cloneTacData = ctx.cloneTacData, showToast = ctx.showToast;
    scanAndCaptureExistingMaps();
    if (tac.maps.length === 0 || !window.maplibregl) return;
    const ex = tac.pins.find(function (p) { return p.id === data.id; });
    if (ex) {
      Object.assign(ex, data);
      const smartCol = resolveSmartDisplayColor(ex.colorHex || "#C5A869", "pin");
      const smartTxtCol = getRelativeLuminance(smartCol) > 0.42 ? "#0D0D0D" : "#FFFFFF";
      ex.markers.forEach(function (i) {
        i.marker.setLngLat([data.lng, data.lat]);
        if (i.el) {
          i.el.className = "az-tac-pin" + (ex.type === "gpe" ? " is-gpe" : ex.type === "photo_pin" ? " is-photo-pin" : "") + (ex.isGhost ? " is-ghost" : "");
          i.el.style.setProperty("--pin-color", smartCol);
          i.el.style.setProperty("--pin-text-color", smartTxtCol);
          i.el.innerHTML = buildPinVisualHtml(ex, smartCol);
        }
      });
    } else {
      const obj = Object.assign({}, data, { markers: [] });
      tac.maps.forEach(function (m) { attachPinToMap(ctx, obj, m); });
      tac.pins.push(obj);
      if (!data.isGhost && !fromSync && !skipHistory) pushUndoAction({ type: "pin", pinId: data.id });
    }
    savePinsToStorage();
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly(ctx);
    refreshLeftControls();
    if (Array.isArray(tac.bloodhoundList)) {
      const bhItem = tac.bloodhoundList.find(function (t) { return t.id === data.id; });
      if (bhItem) {
        bhItem.lat = data.lat;
        bhItem.lng = data.lng;
        if (data.label) bhItem.label = data.label;
      }
    }
    if (tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === data.id) {
      updateBloodhoundVector();
    }
    renderEdgeIndicators();
    if (fromSync) {
      vibratePattern([180, 90, 180]);
      showToast(`PONTO: ${data.label}`, 3400, data.type === "gpe");
    } else {
      vibratePattern(35);
      broadcastPacket({ kind: "pin", pin: { id: data.id, type: data.type, label: data.label, rawTitle: data.rawTitle, colorHex: data.colorHex, iconId: data.iconId || "padrao", camAngleDeg: data.camAngleDeg || 0, photoUrl: data.photoUrl || "", lng: data.lng, lat: data.lat } });
      showToast(`Marcado: ${data.label}`);
    }
  }

  global.AzMapPinsEditor = {
    renderMapTextsOnMaps: renderMapTextsOnMaps,
    buildCameraFovFeature: buildCameraFovFeature,
    updateCameraConesGeoJsonOnly: updateCameraConesGeoJsonOnly,
    updatePinsCounter: updatePinsCounter,
    openPinEditorModal: openPinEditorModal,
    deletePinById: deletePinById,
    openPinDetailCard: openPinDetailCard,
    attachPinToMap: attachPinToMap,
    upsertTacticalPin: upsertTacticalPin
  };
})(window);
