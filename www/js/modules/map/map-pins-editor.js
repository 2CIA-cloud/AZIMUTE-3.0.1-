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
    (Array.isArray(tac.pontosFuturos) ? tac.pontosFuturos : Object.values(tac.pontosFuturos || {})).forEach(function (pf) {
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
    const saveBtn = document.getElementById("azConfirmPinSaveBtn");
    const saveLbl = document.getElementById("azConfirmPinSaveLabel");
    const snapshotPinModalState = function () {
      return JSON.stringify({
        name: String((inp && inp.value) || "").trim(),
        obs: String((obsInp && obsInp.value) || "").trim(),
        type: String((typeSel && typeSel.value) || "custom"),
        col: String(tac.editingPinColorHex || "").toUpperCase(),
        icon: String(tac.editingPinIconId || "padrao"),
        ang: Number(tac.editingPinCamAngle || 0),
        photos: Array.isArray(tac.editingPinPhotoUrls) ? tac.editingPinPhotoUrls.slice() : []
      });
    };
    tac._pinInitialSnap = editObj ? snapshotPinModalState() : "";
    const syncSaveBtnState = function () {
      if (!saveBtn) return;
      if (!tac.editingPinObj) {
        if (saveLbl) saveLbl.textContent = "Salvar";
        saveBtn.style.display = "inline-flex";
        saveBtn.disabled = false;
        return;
      }
      if (saveLbl) saveLbl.textContent = "Salvar Alterações";
      const dirty = snapshotPinModalState() !== tac._pinInitialSnap;
      saveBtn.style.display = dirty ? "inline-flex" : "none";
      saveBtn.disabled = !dirty;
    };
    global.azSyncPinSaveBtnState = syncSaveBtnState;
    if (!tac._pinDirtyListenersBound) {
      tac._pinDirtyListenersBound = true;
      [inp, obsInp, typeSel].forEach(function (el) {
        if (!el) return;
        el.addEventListener("input", function () { if (typeof global.azSyncPinSaveBtnState === "function") global.azSyncPinSaveBtnState(); });
        el.addEventListener("change", function () { if (typeof global.azSyncPinSaveBtnState === "function") global.azSyncPinSaveBtnState(); });
      });
      const sliderEl = document.getElementById("azPinCamAngleSlider");
      if (sliderEl) sliderEl.addEventListener("input", function () { if (typeof global.azSyncPinSaveBtnState === "function") global.azSyncPinSaveBtnState(); });
      const modalEl = document.getElementById("azPinEditorModal");
      if (modalEl) {
        modalEl.addEventListener("click", function () {
          setTimeout(function () { if (typeof global.azSyncPinSaveBtnState === "function") global.azSyncPinSaveBtnState(); }, 20);
        });
      }
    }
    syncSaveBtnState();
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
    var scanMapsFn = ctx.scanAndCaptureExistingMaps || global.scanAndCaptureExistingMaps;
    if (typeof scanMapsFn === "function") scanMapsFn();
    if (tac.maps.length === 0 || !window.maplibregl) return;
    var getLumFn = ctx.getRelativeLuminance || function (hex) {
      var c = String(hex || "").replace("#", "");
      if (c.length !== 6) return 0.5;
      var r = parseInt(c.slice(0, 2), 16) / 255, g = parseInt(c.slice(2, 4), 16) / 255, b = parseInt(c.slice(4, 6), 16) / 255;
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const ex = tac.pins.find(function (p) { return p.id === data.id; });
    if (ex) {
      Object.assign(ex, data);
      const smartCol = typeof resolveSmartDisplayColor === "function" ? resolveSmartDisplayColor(ex.colorHex || "#C5A869", "pin") : (ex.colorHex || "#C5A869");
      const smartTxtCol = getLumFn(smartCol) > 0.42 ? "#0D0D0D" : "#FFFFFF";
      (ex.markers || []).forEach(function (i) {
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
      if (!data.isGhost && !fromSync && !skipHistory && typeof pushUndoAction === "function") pushUndoAction({ type: "pin", pinId: data.id });
    }
    if (typeof savePinsToStorage === "function") savePinsToStorage();
    if (typeof updateCameraConesGeoJsonOnly === "function") updateCameraConesGeoJsonOnly(ctx);
    if (typeof refreshLeftControls === "function") refreshLeftControls();
    if (Array.isArray(tac.bloodhoundList)) {
      const bhItem = tac.bloodhoundList.find(function (t) { return t.id === data.id; });
      if (bhItem) {
        bhItem.lat = data.lat;
        bhItem.lng = data.lng;
        if (data.label) bhItem.label = data.label;
      }
    }
    if (tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === data.id) {
      if (typeof ctx.updateBloodhoundVector === "function") ctx.updateBloodhoundVector();
    }
    if (typeof ctx.renderEdgeIndicators === "function") ctx.renderEdgeIndicators();
    if (fromSync) {
      if (typeof ctx.vibratePattern === "function") ctx.vibratePattern([180, 90, 180]);
      if (typeof showToast === "function") showToast(`PONTO: ${data.label}`, 3400, data.type === "gpe");
    } else {
      if (typeof ctx.vibratePattern === "function") ctx.vibratePattern(35);
      if (typeof broadcastPacket === "function") broadcastPacket({ kind: "pin", pin: { id: data.id, type: data.type, label: data.label, rawTitle: data.rawTitle, observacao: data.observacao || "", colorHex: data.colorHex, iconId: data.iconId || "padrao", camAngleDeg: data.camAngleDeg || 0, photoUrl: data.photoUrl || "", lng: data.lng, lat: data.lat } });
      if (typeof showToast === "function") showToast(`Marcado: ${data.label}`);
    }
  }

  function updateRemoteCoordReadout(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getRelativeLuminance = ctx.getRelativeLuminance, buildPinVisualHtml = ctx.buildPinVisualHtml, updateCameraConesGeoJsonOnly = ctx.updateCameraConesGeoJsonOnly, openPinEditorModal = ctx.openPinEditorModal, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderCircleOnMaps = ctx.renderCircleOnMaps, pushUndoAction = ctx.pushUndoAction, refreshLeftControls = ctx.refreshLeftControls, renderEdgeIndicators = ctx.renderEdgeIndicators, upsertTacticalPin = ctx.upsertTacticalPin, updateBloodhoundVector = ctx.updateBloodhoundVector, showToast = ctx.showToast, openMapTextComposer = ctx.openMapTextComposer, renderPins = function () { return ctx.upsertTacticalPin; };
    const el = document.getElementById("azRemoteCoordReadout");
    if (!el) return;
    const tgt = tac.fineTuneTarget;
    if (tgt && (tgt.kind === "flag" || tgt.kind === "text") && tgt.ref) {
      el.textContent = `${tgt.ref.lat.toFixed(6)}, ${tgt.ref.lng.toFixed(6)}`;
    } else if (tgt && tgt.kind === "circle" && tac.circleCenter) {
      el.textContent = `${tac.circleCenter.lat.toFixed(6)}, ${tac.circleCenter.lng.toFixed(6)}`;
    } else if (tac.fineTunePin) {
      el.textContent = `${tac.fineTunePin.lat.toFixed(6)}, ${tac.fineTunePin.lng.toFixed(6)}`;
    }
  }

  function setRemoteFineTunePart(ctx, partNum) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getRelativeLuminance = ctx.getRelativeLuminance, buildPinVisualHtml = ctx.buildPinVisualHtml, updateCameraConesGeoJsonOnly = ctx.updateCameraConesGeoJsonOnly, openPinEditorModal = ctx.openPinEditorModal, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderCircleOnMaps = ctx.renderCircleOnMaps, pushUndoAction = ctx.pushUndoAction, refreshLeftControls = ctx.refreshLeftControls, renderEdgeIndicators = ctx.renderEdgeIndicators, upsertTacticalPin = ctx.upsertTacticalPin, updateBloodhoundVector = ctx.updateBloodhoundVector, showToast = ctx.showToast, openMapTextComposer = ctx.openMapTextComposer, renderPins = function () { return ctx.upsertTacticalPin; };
    const p1 = document.getElementById("azRemotePart1Pane");
    const p2 = document.getElementById("azRemotePart2Pane");
    const t1 = document.getElementById("azRemoteTab1Btn");
    const t2 = document.getElementById("azRemoteTab2Btn");
    const isP2 = String(partNum) === "2";
    if (p1) p1.style.display = isP2 ? "none" : "block";
    if (p2) p2.style.display = isP2 ? "flex" : "none";
    if (t1) t1.classList.toggle("is-active", !isP2);
    if (t2) t2.classList.toggle("is-active", isP2);
    if (isP2) renderRemoteFineTunePart2(ctx);
  }

  function renderRemoteFineTunePart2(ctx) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getRelativeLuminance = ctx.getRelativeLuminance, buildPinVisualHtml = ctx.buildPinVisualHtml, updateCameraConesGeoJsonOnly = ctx.updateCameraConesGeoJsonOnly, openPinEditorModal = ctx.openPinEditorModal, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderCircleOnMaps = ctx.renderCircleOnMaps, pushUndoAction = ctx.pushUndoAction, refreshLeftControls = ctx.refreshLeftControls, renderEdgeIndicators = ctx.renderEdgeIndicators, upsertTacticalPin = ctx.upsertTacticalPin, updateBloodhoundVector = ctx.updateBloodhoundVector, showToast = ctx.showToast, openMapTextComposer = ctx.openMapTextComposer, renderPins = function () { return ctx.upsertTacticalPin; };
    const body = document.getElementById("azRemotePart2Body");
    const tgt = tac.fineTuneTarget;
    if (!body || !tgt) return;

    if (tgt.kind === "pin" && tac.fineTunePin) {
      const p = tac.fineTunePin;
      const curHex = String(p.colorHex || getColorHex(tac.myColorId)).toUpperCase();
      const swatches = [getColorHex(tac.myColorId), "#3B82F6", "#22C55E", "#EF4444", "#C5A869", "#F97316", "#06B6D4", "#F8FAFC"]
        .filter(function (c, i, a) { return a.findIndex(function (x) { return x.toUpperCase() === c.toUpperCase(); }) === i; })
        .map(function (hex) {
          const act = hex.toUpperCase() === curHex ? " is-active" : "";
          return `<button type="button" class="az-text-color-swatch${act}" data-ft-pin-col="${hex}" style="background:${hex};width:20px;height:20px;"></button>`;
        }).join("");
      const camHtml = p.iconId === "camera"
        ? `<div style="display:flex;align-items:center;justify-content:space-between;gap:4px;">
             <span style="color:#9E9A8F;">LENTE (<strong id="azFtCamAngVal" style="color:#38BDF8;">${p.camAngleDeg || 0}°</strong>)</span>
             <div style="display:flex;gap:3px;">
               <button type="button" class="az-remote-mini-btn" data-ft-cam="-15">-15°</button>
               <button type="button" class="az-remote-mini-btn" data-ft-cam="15">+15°</button>
               <button type="button" class="az-remote-mini-btn" data-ft-cam="90">↻90°</button>
             </div>
           </div>`
        : "";
      body.innerHTML = `
        <div style="font-size:12px;color:#9E9A8F;font-weight:800;">COR DO MARCADOR:</div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">${swatches}</div>
        ${camHtml}
        <button type="button" id="azFtOpenPinModalBtn" class="az-atak-tool-btn" style="width:100%;min-height:44px;font-size:12px;">TROCAR ÍCONE / RÓTULO</button>`;

      body.querySelectorAll("[data-ft-pin-col]").forEach(function (sw) {
        sw.addEventListener("click", function () {
          p.colorHex = sw.getAttribute("data-ft-pin-col");
          const disp = resolveSmartDisplayColor(p.colorHex, "pin");
          const txtC = getRelativeLuminance(disp) > 0.42 ? "#0D0D0D" : "#FFFFFF";
          p.markers.forEach(function (it) {
            if (it.el) {
              it.el.style.setProperty("--pin-color", disp);
              it.el.style.setProperty("--pin-text-color", txtC);
              if (p.iconId === "camera") it.el.innerHTML = buildPinVisualHtml(p, disp);
            }
          });
          updateCameraConesGeoJsonOnly(ctx);
          renderRemoteFineTunePart2(ctx);
        });
      });
      body.querySelectorAll("[data-ft-cam]").forEach(function (b) {
        b.addEventListener("click", function () {
          const d = parseInt(b.getAttribute("data-ft-cam"), 10) || 0;
          p.camAngleDeg = (((Number(p.camAngleDeg) || 0) + d) % 360 + 360) % 360;
          const disp = resolveSmartDisplayColor(p.colorHex || "#C5A869", "pin");
          p.markers.forEach(function (it) { if (it.el) it.el.innerHTML = buildPinVisualHtml(p, disp); });
          updateCameraConesGeoJsonOnly(ctx);
          const av = document.getElementById("azFtCamAngVal");
          if (av) av.textContent = `${p.camAngleDeg}°`;
        });
      });
      onClick("azFtOpenPinModalBtn", function () {
        closeRemoteFineTune(ctx, true);
        openPinEditorModal(ctx, p, { lng: p.lng, lat: p.lat }, p.type || "custom");
      });
    } else if ((tgt.kind === "flag" && tgt.ref) || tgt.kind === "circle") {
      const curR = tgt.kind === "flag" ? (tgt.ref.radiusM || 45) : (tac.circleRadius || 150);
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="color:#9E9A8F;font-weight:800;">RAIO DE ALERTA:</span>
          <strong id="azFtRadVal" style="color:#4ADE80;">${curR} m</strong>
        </div>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4px;">
          <button type="button" class="az-remote-mini-btn" data-ft-rad="-25">-25m</button>
          <button type="button" class="az-remote-mini-btn" data-ft-rad="-5">-5m</button>
          <button type="button" class="az-remote-mini-btn" data-ft-rad="5">+5m</button>
          <button type="button" class="az-remote-mini-btn" data-ft-rad="25">+25m</button>
        </div>`;
      body.querySelectorAll("[data-ft-rad]").forEach(function (b) {
        b.addEventListener("click", function () {
          const delta = parseInt(b.getAttribute("data-ft-rad"), 10) || 0;
          if (tgt.kind === "flag" && tgt.ref) {
            tgt.ref.radiusM = Math.max(10, Math.min(1000, (tgt.ref.radiusM || 45) + delta));
            updateFlagRingsGeoJsonOnly();
            const el = document.getElementById("azFtRadVal");
            if (el) el.textContent = `${tgt.ref.radiusM} m`;
          } else {
            tac.circleRadius = Math.max(20, Math.min(3000, (tac.circleRadius || 150) + delta));
            if (tac.circleCenter) renderCircleOnMaps(tac.circleCenter.lng, tac.circleCenter.lat, tac.circleRadius, true, true);
            const el = document.getElementById("azFtRadVal");
            if (el) el.textContent = `${tac.circleRadius} m`;
          }
        });
      });
    } else if (tgt.kind === "text" && tgt.ref) {
      const tx = tgt.ref;
      body.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="color:#9E9A8F;">GIRO (${tx.angleDeg || 0}°)</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="az-remote-mini-btn" data-ft-tang="-15">-15°</button>
            <button type="button" class="az-remote-mini-btn" data-ft-tang="15">+15°</button>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="color:#9E9A8F;">TAMANHO (${tx.sizePx || 14}px)</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="az-remote-mini-btn" data-ft-tsize="-2">-2px</button>
            <button type="button" class="az-remote-mini-btn" data-ft-tsize="2">+2px</button>
          </div>
        </div>`;
      body.querySelectorAll("[data-ft-tang]").forEach(function (b) {
        b.addEventListener("click", function () {
          tx.angleDeg = (((Number(tx.angleDeg) || 0) + parseInt(b.getAttribute("data-ft-tang"), 10)) % 360 + 360) % 360;
          renderMapTextsOnMaps(true);
          renderRemoteFineTunePart2(ctx);
        });
      });
      body.querySelectorAll("[data-ft-tsize]").forEach(function (b) {
        b.addEventListener("click", function () {
          tx.sizePx = Math.max(10, Math.min(36, (Number(tx.sizePx) || 14) + parseInt(b.getAttribute("data-ft-tsize"), 10)));
          renderMapTextsOnMaps(true);
          renderRemoteFineTunePart2(ctx);
        });
      });
    }
  }

  function openRemoteFineTuneTarget(ctx, kind, refObj) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getRelativeLuminance = ctx.getRelativeLuminance, buildPinVisualHtml = ctx.buildPinVisualHtml, updateCameraConesGeoJsonOnly = ctx.updateCameraConesGeoJsonOnly, openPinEditorModal = ctx.openPinEditorModal, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderCircleOnMaps = ctx.renderCircleOnMaps, pushUndoAction = ctx.pushUndoAction, refreshLeftControls = ctx.refreshLeftControls, renderEdgeIndicators = ctx.renderEdgeIndicators, upsertTacticalPin = ctx.upsertTacticalPin, updateBloodhoundVector = ctx.updateBloodhoundVector, showToast = ctx.showToast, openMapTextComposer = ctx.openMapTextComposer, renderPins = function () { return ctx.upsertTacticalPin; };
    if ((kind === "pin" || kind === "flag" || kind === "text") && !refObj) return;
    if (kind === "circle" && !tac.circleCenter) return;

    tac.fineTuneTarget = { kind: kind, ref: refObj || tac.circleCenter };
    if (kind === "pin") {
      tac.fineTunePin = refObj;
      tac.fineTuneStartPos = { lat: refObj.lat, lng: refObj.lng, colorHex: refObj.colorHex, camAngleDeg: refObj.camAngleDeg || 0 };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: ${refObj.label}`;
      refObj.markers.forEach(function (it) {
        if (it.marker && it.marker.setDraggable) it.marker.setDraggable(true);
      });
    } else if (kind === "flag") {
      tac.fineTunePin = null;
      tac.fineTuneStartPos = { lat: refObj.lat, lng: refObj.lng, radiusM: refObj.radiusM || 45 };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: ${refObj.label}`;
      tac.flagMarkers.forEach(function (mk) {
        if (mk && mk._flagId === refObj.id && mk.setDraggable) mk.setDraggable(true);
      });
    } else if (kind === "text") {
      tac.fineTunePin = null;
      tac.fineTuneStartPos = { lat: refObj.lat, lng: refObj.lng, angleDeg: refObj.angleDeg || 0, sizePx: refObj.sizePx || 14 };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: TEXTO`;
      tac.textMarkers.forEach(function (mk) {
        if (mk && mk._textId === refObj.id && mk.setDraggable) mk.setDraggable(true);
      });
    } else if (kind === "circle") {
      tac.fineTunePin = null;
      tac.fineTuneStartPos = { lat: tac.circleCenter.lat, lng: tac.circleCenter.lng, radius: tac.circleRadius };
      document.getElementById("azRemoteTargetLabel").textContent = `AJUSTE: PERÍMETRO (${tac.circleRadius}m)`;
    }

    setRemoteFineTunePart(ctx, 1);
    updateRemoteCoordReadout(ctx);
    document.getElementById("azRemoteFineTunePad").classList.add("is-open");
  }

  function openRemoteFineTune(ctx, pinObj) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getRelativeLuminance = ctx.getRelativeLuminance, buildPinVisualHtml = ctx.buildPinVisualHtml, updateCameraConesGeoJsonOnly = ctx.updateCameraConesGeoJsonOnly, openPinEditorModal = ctx.openPinEditorModal, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderCircleOnMaps = ctx.renderCircleOnMaps, pushUndoAction = ctx.pushUndoAction, refreshLeftControls = ctx.refreshLeftControls, renderEdgeIndicators = ctx.renderEdgeIndicators, upsertTacticalPin = ctx.upsertTacticalPin, updateBloodhoundVector = ctx.updateBloodhoundVector, showToast = ctx.showToast, openMapTextComposer = ctx.openMapTextComposer, renderPins = function () { return ctx.upsertTacticalPin; };
    openRemoteFineTuneTarget(ctx, "pin", pinObj);
  }

  function closeRemoteFineTune(ctx, commit) {
    var tac = ctx.tac, getColorHex = ctx.getColorHex, resolveSmartDisplayColor = ctx.resolveSmartDisplayColor, getRelativeLuminance = ctx.getRelativeLuminance, buildPinVisualHtml = ctx.buildPinVisualHtml, updateCameraConesGeoJsonOnly = ctx.updateCameraConesGeoJsonOnly, openPinEditorModal = ctx.openPinEditorModal, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderCircleOnMaps = ctx.renderCircleOnMaps, pushUndoAction = ctx.pushUndoAction, refreshLeftControls = ctx.refreshLeftControls, renderEdgeIndicators = ctx.renderEdgeIndicators, upsertTacticalPin = ctx.upsertTacticalPin, updateBloodhoundVector = ctx.updateBloodhoundVector, showToast = ctx.showToast, openMapTextComposer = ctx.openMapTextComposer, renderPins = function () { return ctx.upsertTacticalPin; };
    const tgt = tac.fineTuneTarget;
    const p = tac.fineTunePin;

    if (tgt && tgt.kind === "text" && tgt.ref) {
      const tx = tgt.ref;
      if (!commit && tac.fineTuneStartPos) {
        tx.lat = tac.fineTuneStartPos.lat;
        tx.lng = tac.fineTuneStartPos.lng;
      } else if (commit && tac.fineTuneStartPos && (tac.fineTuneStartPos.lat !== tx.lat || tac.fineTuneStartPos.lng !== tx.lng)) {
        pushUndoAction({
          type: "text_edit",
          id: tx.id,
          prev: { lat: tac.fineTuneStartPos.lat, lng: tac.fineTuneStartPos.lng },
          next: { lat: tx.lat, lng: tx.lng }
        });
      }
      document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
      tac.fineTuneTarget = null;
      tac.fineTunePin = null;
      tac.fineTuneStartPos = null;
      renderMapTextsOnMaps(!commit);
      if (commit) showToast("Texto reposicionado.");
      refreshLeftControls();
      return;
    }

    if (tgt && tgt.kind === "flag" && tgt.ref) {
      const f = tgt.ref;
      if (!commit && tac.fineTuneStartPos) {
        f.lat = tac.fineTuneStartPos.lat;
        f.lng = tac.fineTuneStartPos.lng;
      } else if (commit && tac.fineTuneStartPos && (tac.fineTuneStartPos.lat !== f.lat || tac.fineTuneStartPos.lng !== f.lng)) {
        pushUndoAction({
          type: "flag_edit",
          id: f.id,
          prev: { lat: tac.fineTuneStartPos.lat, lng: tac.fineTuneStartPos.lng, radiusM: f.radiusM, photoUrl: f.photoUrl, photoCaption: f.photoCaption },
          next: { lat: f.lat, lng: f.lng, radiusM: f.radiusM, photoUrl: f.photoUrl, photoCaption: f.photoCaption }
        });
      }
      document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
      tac.fineTuneTarget = null;
      tac.fineTunePin = null;
      tac.fineTuneStartPos = null;
      renderFlagsOnMaps(!commit);
      if (commit) showToast(`${f.label} reposicionada.`);
      renderEdgeIndicators();
      return;
    }

    if (tgt && tgt.kind === "circle") {
      if (!commit && tac.fineTuneStartPos) {
        renderCircleOnMaps(tac.fineTuneStartPos.lng, tac.fineTuneStartPos.lat, tac.fineTuneStartPos.radius || tac.circleRadius, true, true);
      } else if (commit && tac.circleCenter && tac.fineTuneStartPos) {
        pushUndoAction({
          type: "circle",
          prev: { center: { lng: tac.fineTuneStartPos.lng, lat: tac.fineTuneStartPos.lat }, radius: tac.fineTuneStartPos.radius || tac.circleRadius },
          next: { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius },
          _ts: Date.now()
        });
        renderCircleOnMaps(tac.circleCenter.lng, tac.circleCenter.lat, tac.circleRadius, false, true);
        showToast("Perímetro reposicionado.");
      }
      document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
      tac.fineTuneTarget = null;
      tac.fineTunePin = null;
      tac.fineTuneStartPos = null;
      renderEdgeIndicators();
      return;
    }

    if (!commit && p && tac.fineTuneStartPos) {
      p.lat = tac.fineTuneStartPos.lat;
      p.lng = tac.fineTuneStartPos.lng;
      if (tac.fineTuneStartPos.colorHex) p.colorHex = tac.fineTuneStartPos.colorHex;
      if (typeof tac.fineTuneStartPos.camAngleDeg === "number") p.camAngleDeg = tac.fineTuneStartPos.camAngleDeg;
      upsertTacticalPin(p, true, true);
    }
    if (p) {
      p.markers.forEach(function (it) { if (it.marker && it.marker.setDraggable) it.marker.setDraggable(false); });
    }
    document.getElementById("azRemoteFineTunePad").classList.remove("is-open");
    tac.fineTuneTarget = null;
    tac.fineTunePin = null;
    tac.fineTuneStartPos = null;
    if (commit && p) {
      upsertTacticalPin(p, false);
    } else if (p && tac.bloodhoundTarget && tac.bloodhoundTarget.type === "pin" && tac.bloodhoundTarget.id === p.id) {
      updateBloodhoundVector();
    }
    renderEdgeIndicators();
  }

  global.AzMapPinsEditor = {
    updateRemoteCoordReadout: updateRemoteCoordReadout,
    setRemoteFineTunePart: setRemoteFineTunePart,
    renderRemoteFineTunePart2: renderRemoteFineTunePart2,
    openRemoteFineTuneTarget: openRemoteFineTuneTarget,
    openRemoteFineTune: openRemoteFineTune,
    closeRemoteFineTune: closeRemoteFineTune,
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
