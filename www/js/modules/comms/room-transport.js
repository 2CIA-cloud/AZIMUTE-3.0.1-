(function (global) {
  "use strict";

  var ROOM_META_KEY = "az_tac_room_meta_v1";
  var ROOM_META_TTL_MS = 12 * 3600 * 1000;
  var packetHandlers = new Map();

  function computeRoomPassHashSync(room, pass) {
    if (global.AzCrypto && typeof global.AzCrypto.hashPassSync === "function") {
      return global.AzCrypto.hashPassSync(room, pass);
    }
    return String(room || "").trim().toUpperCase() + "::" + String(pass || "");
  }

  function roomTopicHash(room, topicPrefix) {
    if (global.AzCrypto && typeof global.AzCrypto.roomTopicHashSync === "function") {
      return global.AzCrypto.roomTopicHashSync(room, topicPrefix);
    }
    return String(room || "").trim().toUpperCase();
  }

  function readRoomMetaRegistry() {
    try { return JSON.parse(localStorage.getItem(ROOM_META_KEY) || "{}") || {}; } catch (_) { return {}; }
  }

  function writeRoomMetaEntry(room, entry) {
    try {
      var reg = readRoomMetaRegistry();
      reg[String(room || "").trim().toUpperCase()] = entry;
      localStorage.setItem(ROOM_META_KEY, JSON.stringify(reg));
    } catch (_) {}
  }

  function clearRoomMetaEntry(room) {
    try {
      var reg = readRoomMetaRegistry();
      delete reg[String(room || "").trim().toUpperCase()];
      localStorage.setItem(ROOM_META_KEY, JSON.stringify(reg));
    } catch (_) {}
  }

  function registerHandler(kind, fn) {
    if (!kind || typeof fn !== "function") return function () {};
    packetHandlers.set(String(kind), fn);
    return function () { packetHandlers.delete(String(kind)); };
  }

  function dispatchRegistered(pkt) {
    if (!pkt || !pkt.kind) return false;
    var fn = packetHandlers.get(String(pkt.kind));
    if (!fn) return false;
    fn(pkt);
    return true;
  }

  function renderOnlineMembersList(ctx) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    const list = document.getElementById("azOnlineRosterList");
    const badge = document.getElementById("azLiveCountBadge");
    const mates = Object.values(tac.teammates).filter(function (m) {
      return m && !(tac.audioBlockedUids && tac.audioBlockedUids.has(m.uid));
    });
    const totalOnline = getRoomOnlineCount();
    if (badge) badge.textContent = `${totalOnline} ONLINE`;
    if (typeof syncSinglePttMode === "function") syncSinglePttMode();
    if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") {
      window.AzTeamPanel.renderSummary();
    }
    if (!list) return;
    if (mates.length === 0) {
      const selfCol = tac.emergencyActive ? "#EF4444" : getColorHex(tac.myColorId);
      const selfSvg = buildOperatorShapeSvg(tac.myShape, selfCol, 14, 0, { emergency: Boolean(tac.emergencyActive) });
      const selfRoleTag = tac.myCrewRole ? ` [${escapeHtmlTac(tac.myCrewRole)}]` : "";
      list.innerHTML = isLocalOnlineInRoom()
        ? `<div class="az-member-row" id="azSelfRosterRow" style="cursor:pointer;border-color:${selfCol};"><span style="display:inline-flex;align-items:center;gap:5px;"><span class="az-self-icon" title="Definir função (CMT, P1, P2, MOT)">${selfSvg}</span><span>${escapeHtmlTac(tac.myQra || "VOCÊ")} (VOCÊ)${selfRoleTag}</span></span><span style="color:${tac.emergencyActive ? "#EF4444" : "#4ADE80"};">${tac.emergencyActive ? "SOS" : (tac.myCrewRole || "FUNÇÃO")}</span></div>`
        : `<div style="font-size:12px;color:#78746A;">Nenhum membro online.</div>`;
      const selfRow = list.querySelector("#azSelfRosterRow");
      if (selfRow) {
        selfRow.addEventListener("click", function () {
          if (typeof window.azOpenMyStatusModal === "function") {
            window.azOpenMyStatusModal();
          } else if (window.AzOperatorAccount && typeof window.AzOperatorAccount.openAccountModal === "function") {
            window.AzOperatorAccount.openAccountModal();
          }
        });
      }
      return;
    }
    const sortedMates = mates.slice().sort(function (a, b) {
      const aScore = a.emergency ? 2 : (a.integrityStatus === "NO_ACK" || a.integrityStatus === "NEED_SUPPORT" ? 1 : 0);
      const bScore = b.emergency ? 2 : (b.integrityStatus === "NO_ACK" || b.integrityStatus === "NEED_SUPPORT" ? 1 : 0);
      return bScore - aScore;
    });
    list.innerHTML = sortedMates.map(function (m) {
      const sig = getSignalVisuals(m);
      const prox = tac.myPos ? formatMateProximity(m) : null;
      const distBadge = prox
        ? (prox.sameWifiQth
          ? `<span style="color:#38BDF8;font-weight:900;">${prox.compactDist}</span>`
          : prox.compactDist)
        : "";
      const bat = typeof m.batteryPct === "number" ? `BAT ${m.batteryPct}%` : "";
      const offTag = sig.offline ? `<strong style="color:#EF4444;">[SEM SINAL] </strong>` : "";
      const noAckTag = (!m.emergency && m.integrityStatus === "NO_ACK") ? `<strong style="color:#EF4444;">[SEM RESPOSTA] </strong>` : "";
      const sosTag = m.emergency ? `<strong style="color:#EF4444;">MODO DE SOCORRO ATIVO • </strong>` : "";
      const mCol = m.emergency ? "#EF4444" : getColorHex(m.colorId);
      const mSvg = buildOperatorShapeSvg(m.shape, mCol, 14, 0, { emergency: Boolean(m.emergency) });
      const subTag = (m.subroomName && m.subroomId !== "geral") ? ` <small style="color:#C5A869;">[${escapeHtmlTac(m.subroomName)}]</small>` : "";
      return `<div class="az-member-row${m.emergency ? " is-emergency-alert" : ""}" data-inspect-uid="${m.uid}" style="cursor:pointer;border-color:${m.emergency || sig.offline || m.integrityStatus === "NO_ACK" ? "#B71C1C" : mCol};"><span style="display:inline-flex;align-items:center;gap:5px;">${mSvg}<span>${sosTag}${noAckTag}${offTag}${escapeHtmlTac(m.qra || "ALIADO")}${subTag}</span></span><span>${distBadge} ${bat}</span></div>`;
    }).join("");
    list.querySelectorAll("[data-inspect-uid]").forEach(function (el) {
      el.addEventListener("click", function () {
        const m = tac.teammates[el.getAttribute("data-inspect-uid")];
        if (m) openMateInspector(m);
      });
    });
  }

  function triggerAutoEnlaceCheckForMate(ctx, mate, reason) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (!mate || !mate.uid || !tac.roomCode) return { dispatched: false, reason: "no_room_or_mate" };
    if (isLocalNetworkOffline() || !tac.ws || tac.ws.readyState !== 1) {
      return { dispatched: false, reason: "local_offline" };
    }
    if (!tac._autoEnlacePending) tac._autoEnlacePending = {};
    const now = Date.now();
    const alreadyPending = Object.values(tac._autoEnlacePending).some(function (p) { return p && p.uid === mate.uid; });
    if (alreadyPending) return { dispatched: false, reason: "already_pending" };
    if (mate._lastAutoEnlaceAt && (now - mate._lastAutoEnlaceAt) < 60000) {
      return { dispatched: false, reason: "cooldown" };
    }
    const pingId = "auto_" + now + "_" + String(mate.uid).slice(0, 6);
    mate._lastAutoEnlaceAt = now;
    mate.autoEnlaceStatusText = "Testando enlace automático...";
    const timer = setTimeout(function () {
      if (!tac._autoEnlacePending || !tac._autoEnlacePending[pingId]) return;
      delete tac._autoEnlacePending[pingId];
      const mCur = tac.teammates[mate.uid];
      if (!mCur) return;
      const wasFailed = Boolean(mCur.enlaceFailed && mCur.offline);
      mCur.enlaceFailed = true;
      mCur.offline = true;
      mCur.autoEnlaceStatusText = "ENLACE SEM RESPOSTA (SEM SINAL / MODO AVIÃO)";
      tac.maps.forEach(function (mp) { renderMateOnMap(mCur, mp); });
      renderOnlineMembersList(ctx);
      if (tac.selectedMateUid === mCur.uid) renderMateInspectorContent();
      if (!wasFailed) {
        showToast(`SEM RESPOSTA NO ENLACE: ${mCur.qra || "ALIADO"} (MODO AVIÃO / SEM REDE)`, 4200);
      }
    }, 4500);
    tac._autoEnlacePending[pingId] = { uid: mate.uid, reason: reason || "auto_60s", sentAt: now, timer: timer };
    const ok = broadcastPacket({
      kind: "enlace_ping",
      pingId: pingId,
      targetUid: mate.uid,
      autoStaticCheck: true
    });
    if (!ok) {
      clearTimeout(timer);
      delete tac._autoEnlacePending[pingId];
      return { dispatched: false, reason: "broadcast_failed" };
    }
    if (tac.selectedMateUid === mate.uid) renderMateInspectorContent();
    return { dispatched: true, pingId: pingId };
  }

  function runAutoStaticEnlaceSweep(ctx) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (!tac.roomCode || isLocalNetworkOffline() || !tac.ws || tac.ws.readyState !== 1) return [];
    const now = Date.now();
    const triggered = [];
    Object.values(tac.teammates).forEach(function (mate) {
      if (!mate || !mate.uid) return;
      const ageSec = Math.max(0, Math.round((now - (mate.ts || now)) / 1000));
      if (ageSec >= 60) {
        const res = triggerAutoEnlaceCheckForMate(ctx, mate, "age_60s");
        if (res && res.dispatched) triggered.push(mate.uid);
      }
    });
    return triggered;
  }

  function pruneStaleTeammates(ctx) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (document.hidden) return;
    const now = Date.now();
    let changed = false;
    Object.keys(tac.teammates).forEach(function (uid) {
      const m = tac.teammates[uid];
      if (!m) { delete tac.teammates[uid]; changed = true; return; }
      const idleMs = now - (m.ts || now);
      if (idleMs > 7200000) {
        if (m.markers) {
          m.markers.forEach(function (item) { try { item.marker.remove(); } catch (_) {} });
        }
        delete tac.teammates[uid];
        changed = true;
      } else if (idleMs >= 90000 && !m.offline) {
        m.offline = true;
        tac.maps.forEach(function (mp) { renderMateOnMap(m, mp); });
        changed = true;
      }
    });
    if (changed) {
      renderOnlineMembersList(ctx);
      if (tac.selectedMateUid && tac.teammates[tac.selectedMateUid]) renderMateInspectorContent();
      if (typeof renderWaOnlineMembers === "function") renderWaOnlineMembers();
    }
  }

  function handleZombieSocketDetected(ctx, statusLabel) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    clearTimeout(tac._enlaceEchoTimeout);
    tac._enlaceEchoTimeout = null;
    tac._pendingHbEchoId = "";
    tac.roomJoined = false;
    const st = document.getElementById("azLiveNetStatus");
    if (st) {
      st.textContent = statusLabel || "LINK TRAVADO / RECONECTANDO";
      st.style.color = "#EF4444";
    }
    if (tac.ws) {
      const dead = tac.ws;
      tac.ws = null;
      try { dead._manualClose = true; dead.close(); } catch (_) {}
    }
    renderOnlineMembersList(ctx);
    if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
    syncSinglePttMode();

    const tries = Math.min((tac._mqttRetryCount || 0) + 1, 5);
    tac._mqttRetryCount = tries;
    const delay = Math.min(8000, tries * 1200);
    clearTimeout(tac._mqttReconnectTimer);
    tac._mqttReconnectTimer = setTimeout(function () {
      if (tac.roomCode && (!tac.ws || tac.ws.readyState !== 1)) connectLiveRoom();
    }, delay);
  }

  function runSilentHeartbeatEcho(ctx) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (!tac.roomCode || !tac.ws || tac.ws.readyState !== 1) return;
    if (tac._enlaceEchoTimeout) return;
    const echoId = "hb_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    tac._pendingHbEchoId = echoId;
    const okSent = broadcastPacket({ kind: "hb_echo", echoId: echoId });
    if (!okSent) {
      handleZombieSocketDetected(ctx, "LINK TRAVADO / RECONECTANDO");
      return;
    }
    const checkAfterMs = function () {
      tac._enlaceEchoTimeout = null;
      if (tac._pendingHbEchoId !== echoId) return;
      if (tac._lastMqttTrafficTs && (Date.now() - tac._lastMqttTrafficTs) < 6000) {
        tac._pendingHbEchoId = "";
        return;
      }
      handleZombieSocketDetected(ctx, "LINK TRAVADO / RECONECTANDO");
    };
    tac._enlaceEchoTimeout = setTimeout(checkAfterMs, 9000);
  }

  async function handleIncomingPacket(ctx, pkt) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (!pkt || pkt.uid === tac.myId) return;
    if (pkt._devId && window.AzCrypto && typeof window.AzCrypto.isDeviceRevoked === "function" && window.AzCrypto.isDeviceRevoked(tac.roomCode, pkt._devId)) {
      return;
    }
    if (window.AzCrypto && typeof window.AzCrypto.verifyEnvelope === "function") {
      if (pkt._sig) {
        const ver = await window.AzCrypto.verifyEnvelope(pkt);
        if (!ver || !ver.valid) return;
      } else {
        const isCriticalKind = pkt.kind === "sos_priority" || pkt.kind === "integrity_ping" || pkt.kind === "integrity_ack" || pkt.kind === "biometrics" || pkt.kind === "emergency_sos";
        let strictSig = false;
        try { strictSig = localStorage.getItem("az_room_strict_sig_v1") === "1"; } catch (_) {}
        if (strictSig && isCriticalKind) return;
      }
    }
    if (pkt._devId && tac.teammates && tac.teammates[pkt.uid]) {
      tac.teammates[pkt.uid].lastDeviceId = pkt._devId;
    }
    if (window.AzRoomTransport && typeof window.AzRoomTransport.dispatchRegistered === "function" && window.AzRoomTransport.dispatchRegistered(pkt)) {
      return;
    }
    if (typeof pkt.kind === "string" && (pkt.kind.startsWith("drone_live_") || pkt.kind.startsWith("drone_rtc_"))) {
      if (window.AzDroneLiveRx && typeof window.AzDroneLiveRx.handlePacket === "function") {
        await window.AzDroneLiveRx.handlePacket(pkt);
      }
      return;
    }
    if (pkt.kind === "sos_priority" && window.AzSosPriority && typeof window.AzSosPriority.handleIncomingPacket === "function") {
      window.AzSosPriority.handleIncomingPacket(ctx, pkt);
      return;
    }
    if ((pkt.kind === "integrity_ping" || pkt.kind === "integrity_ack") && window.AzIntegrityCheck && typeof window.AzIntegrityCheck.handleIncomingPacket === "function") {
      window.AzIntegrityCheck.handleIncomingPacket(ctx, pkt);
      return;
    }
    if (pkt.kind === "biometrics") {
      const target = tac.teammates[pkt.uid];
      const parsedBio = (window.AzBiometrics && typeof window.AzBiometrics.handleIncomingBiometrics === "function")
        ? window.AzBiometrics.handleIncomingBiometrics(pkt)
        : { fc: pkt.fc, spo2: pkt.spo2, temp: pkt.temp, status: pkt.status, severity: pkt.severity || "normal", reason: pkt.reason || "", ts: pkt.ts || Date.now() };
      if (target && parsedBio) {
        target.biometrics = parsedBio;
        if (tac.selectedMateUid === pkt.uid) renderMateInspectorContent();
      }
      return;
    }
    if (pkt.kind === "pos" && typeof pkt.lat === "number") {
      removeGhostForUid(pkt.uid);
      const prev = tac.teammates[pkt.uid];
      const hasPktCompass = pkt.headingSrc === "compass" && Number.isFinite(Number(pkt.heading));
      const hasLegacyHdg = typeof pkt.heading === "number" && Number.isFinite(pkt.heading) && pkt.heading !== 0;
      let heading = prev ? prev.heading : 0;
      let staticSince = prev ? (prev.staticSince || Date.now()) : Date.now();
      let movedNow = false;
      if (prev) {
        const d = calcDistAndBearing(prev.lat, prev.lng, pkt.lat, pkt.lng);
        if (d.dist > 2) { heading = d.bearing; staticSince = Date.now(); movedNow = true; }
      }
      if (hasPktCompass) {
        heading = ((Number(pkt.heading) % 360) + 360) % 360;
      } else if (!movedNow && hasLegacyHdg && (!prev || !Number.isFinite(prev.heading) || prev.heading === 0)) {
        heading = ((Number(pkt.heading) % 360) + 360) % 360;
      }
      const incomingEmergency = typeof pkt.emergency === "boolean" ? pkt.emergency : Boolean(prev && prev.emergency);
      const baseColorId = (pkt.colorId && (pkt.colorId !== "vermelho" || !incomingEmergency))
        ? pkt.colorId
        : ((prev && prev._prevColorId) || (prev && prev.colorId !== "vermelho" && prev.colorId) || "ouro");
      tac.teammates[pkt.uid] = {
        uid: pkt.uid,
        qra: pkt.qra,
        colorId: incomingEmergency ? "vermelho" : baseColorId,
        _prevColorId: incomingEmergency ? baseColorId : undefined,
        shape: normalizeOperatorShape(pkt.shape || (prev && prev.shape) || "triangulo"),
        crewRole: String(pkt.crewRole || (prev && prev.crewRole) || "").trim().slice(0, 20),
        subroomId: pkt.subroomId || (prev && prev.subroomId) || "geral",
        subroomName: pkt.subroomName || (prev && prev.subroomName) || "GERAL",
        joinedAt: typeof pkt.joinedAt === "number" ? pkt.joinedAt : (prev && prev.joinedAt ? prev.joinedAt : Date.now()),
        lat: pkt.lat,
        lng: pkt.lng,
        accuracyM: typeof pkt.accuracyM === "number" ? pkt.accuracyM : (prev ? prev.accuracyM : null),
        coordSource: pkt.coordSource || (prev ? prev.coordSource : ""),
        heading: heading,
        status: incomingEmergency ? "PRIORIDADE SOCORRO" : (pkt.status || (prev && prev.status) || "EM PATRULHA"),
        emergency: incomingEmergency,
        emergencyTs: incomingEmergency ? Date.now() : (prev ? prev.emergencyTs : 0),
        unitBpmCia: pkt.unitBpmCia || pkt.bpmCia || (prev ? prev.unitBpmCia : ""),
        phone: pkt.phone || (pkt.medicalSummary && pkt.medicalSummary.phone) || (prev ? prev.phone : ""),
        deviceRole: pkt.deviceRole || (prev ? prev.deviceRole : ""),
        biometrics: prev ? prev.biometrics : null,
        shareMedicalMode: pkt.shareMedicalMode || (prev ? prev.shareMedicalMode : "guarnicao"),
        medicalSummary: pkt.medicalSummary || (prev ? prev.medicalSummary : null),
        qth: pkt.qth || (prev ? prev.qth : ""),
        sentidoVia: pkt.sentidoVia || (prev ? prev.sentidoVia : ""),
        proxBairro: pkt.proxBairro || (prev ? prev.proxBairro : ""),
        moveHeadingDeg: typeof pkt.moveHeadingDeg === "number" ? pkt.moveHeadingDeg : (prev ? prev.moveHeadingDeg : null),
        moving: typeof pkt.moving === "boolean" ? pkt.moving : Boolean(prev && prev.moving),
        suburb: pkt.suburb || (prev ? prev.suburb : ""),
        staticSince: staticSince,
        batteryPct: typeof pkt.batteryPct === "number" ? pkt.batteryPct : (prev ? prev.batteryPct : null),
        offline: false,
        enlaceFailed: false,
        autoEnlaceStatusText: movedNow ? "" : ((prev && prev.autoEnlaceStatusText && prev.autoEnlaceStatusText.indexOf("SEM RESPOSTA") === -1) ? prev.autoEnlaceStatusText : ""),
        _lastAutoEnlaceAt: movedNow ? 0 : (prev ? (prev._lastAutoEnlaceAt || 0) : 0),
        ts: Date.now(),
        markers: prev ? prev.markers : []
      };
      const mateCol = tac.teammates[pkt.uid].colorId;
      if (mateCol && mateCol !== "vermelho" && tac.myColorId && tac.myColorId !== "vermelho" && mateCol === tac.myColorId) {
        const myJ = Number(tac.roomJoinedAt || 0);
        const mateJ = Number(tac.teammates[pkt.uid].joinedAt || 0);
        const shouldYield = (myJ > mateJ) || (myJ === mateJ && String(tac.myId || "") > String(pkt.uid || ""));
        if (shouldYield) {
          const taken = new Set(Object.values(tac.teammates).map((m) => m && m.colorId).filter(Boolean));
          const paletteOrder = ["azul", "ouro", "verde", "laranja", "ciano", "roxo", "lima", "branco"];
          const freeCid = paletteOrder.find((cid) => !taken.has(cid)) || "ouro";
          if (freeCid !== tac.myColorId) {
            tac.myColorId = freeCid;
            try { localStorage.setItem("az_tac_my_color", freeCid); } catch (_) {}
            const nextHex = typeof getColorHex === "function" ? getColorHex(freeCid) : "#EAB308";
            try { localStorage.setItem("az_geo_arrow_color", nextHex); } catch (_) {}
            if (typeof window.azimuteApplyMyArrowColor === "function") window.azimuteApplyMyArrowColor(nextHex);
            if (typeof window._azRenderAllTeamColorSwatches === "function") window._azRenderAllTeamColorSwatches();
            if (tac.myPos && typeof broadcastPacket === "function") {
              broadcastPacket({ kind: "pos", lat: tac.myPos.lat, lng: tac.myPos.lng, colorId: tac.myColorId, batteryPct: tac.myBatteryPct, status: typeof getEffectiveMyStatus === "function" ? getEffectiveMyStatus() : "EM PATRULHA" });
            }
            if (typeof showToast === "function") showToast("Cor ja em uso na sala — sua cor foi ajustada automaticamente.", 3800);
          }
        }
      }
      if (window.AzOperatorAccount) {
        const opPayload = {
          uid: pkt.uid,
          indicativo: pkt.qra,
          unitBpmCia: tac.teammates[pkt.uid].unitBpmCia,
          phone: tac.teammates[pkt.uid].phone,
          deviceRole: tac.teammates[pkt.uid].deviceRole,
          shareMedicalMode: tac.teammates[pkt.uid].shareMedicalMode,
          authorizedGuarnicao: Boolean(tac.roomCode),
          emergency: tac.teammates[pkt.uid].emergency,
          medicalSummary: tac.teammates[pkt.uid].medicalSummary || {},
          lat: pkt.lat,
          lng: pkt.lng,
          ts: Date.now()
        };
        if (tac.roomCode && typeof window.AzOperatorAccount.recordSharedShiftWithMate === "function") {
          window.AzOperatorAccount.recordSharedShiftWithMate(opPayload);
        } else if (typeof window.AzOperatorAccount.upsertRecurrentOperator === "function") {
          window.AzOperatorAccount.upsertRecurrentOperator(opPayload, { skipSync: true });
        }
      }
      if (window.AzSafety && typeof window.AzSafety.onTeammateTelemetryUpdated === "function") {
        window.AzSafety.onTeammateTelemetryUpdated(tac.teammates[pkt.uid], pkt);
      }
      tac.maps.forEach(function (m) { renderMateOnMap(tac.teammates[pkt.uid], m); });
      if (!tac.matePassivePegadas[pkt.uid]) {
        tac.matePassivePegadas[pkt.uid] = { qra: pkt.qra, colorId: pkt.colorId || "ciano", points: [] };
      } else {
        tac.matePassivePegadas[pkt.uid].qra = pkt.qra;
        tac.matePassivePegadas[pkt.uid].colorId = pkt.colorId || tac.matePassivePegadas[pkt.uid].colorId;
      }
      const addedMirror = appendPointToPegadasBuffer(tac.matePassivePegadas[pkt.uid].points, pkt.lat, pkt.lng, pkt.ts || Date.now());
      if (tac.teammates[pkt.uid].emergency) tac.visiblePegadasUids[pkt.uid] = true;
      if ((addedMirror || tac.teammates[pkt.uid].emergency) && tac.visiblePegadasUids[pkt.uid]) renderPegadasOnMaps();
      renderOnlineMembersList(ctx);
      renderMateInspectorContent();
      updateBloodhoundVector();
      checkGeofenceProximityAlerts();
      if (typeof refreshDroneTargetsSelect === "function" && tac.droneMode) refreshDroneTargetsSelect();
      if (typeof followDroneTargetNow === "function" && tac.droneMode && !tac.droneFreeFlight && tac.droneFollowUid === pkt.uid) followDroneTargetNow(false);
    } else if (pkt.kind === "PEDIR_RASTRO") {
      if (!pkt.targetUid || pkt.targetUid === tac.myId) {
        broadcastPacket({
          kind: "DADOS_RASTRO",
          targetUid: pkt.uid,
          colorId: tac.myColorId,
          points: (tac.myPassivePegadas || []).slice(-160)
        });
      }
    } else if (pkt.kind === "DADOS_RASTRO" && Array.isArray(pkt.points)) {
      if (!pkt.targetUid || pkt.targetUid === tac.myId) {
        const cleanPts = pkt.points.filter(function (p) {
          return Array.isArray(p) && typeof p[0] === "number" && typeof p[1] === "number";
        });
        tac.matePassivePegadas[pkt.uid] = {
          qra: pkt.qra || (tac.teammates[pkt.uid] && tac.teammates[pkt.uid].qra) || "ALIADO",
          colorId: pkt.colorId || (tac.teammates[pkt.uid] && tac.teammates[pkt.uid].colorId) || "ciano",
          points: cleanPts
        };
        if (tac.visiblePegadasUids[pkt.uid]) renderPegadasOnMaps();
        showToast(`Pegadas recebidas: ${cleanPts.length} pontos de ${tac.matePassivePegadas[pkt.uid].qra}`);
      }
    } else if (pkt.kind === "status_update") {
      if (tac.teammates[pkt.uid]) {
        tac.teammates[pkt.uid].status = pkt.status || "EM PATRULHA";
        if (typeof pkt.crewRole === "string") tac.teammates[pkt.uid].crewRole = pkt.crewRole.trim().slice(0, 20);
        tac.maps.forEach(function (m) { renderMateOnMap(tac.teammates[pkt.uid], m); });
        renderMateInspectorContent();
        if (window.AzTeamPanel && typeof window.AzTeamPanel.renderSummary === "function") window.AzTeamPanel.renderSummary();
        if (typeof syncWaGroupHeaderAndMembers === "function") syncWaGroupHeaderAndMembers();
      }
    } else if (pkt.kind === "shape_names_sync") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleShapeNamesSync === "function") {
        window.AzTeamPanel.handleShapeNamesSync(pkt);
      }
    } else if (pkt.kind === "trail_sync" && Array.isArray(pkt.coords)) {
      tac.mateTrails[pkt.uid] = {
        coords: pkt.coords,
        colorHex: pkt.colorHex || getColorHex(pkt.colorId)
      };
      renderTrailsOnMaps(true);
    } else if (pkt.kind === "drone_pos") {
      if (!tac.teammateDrones) tac.teammateDrones = {};
      if (pkt.active && typeof pkt.lng === "number" && typeof pkt.lat === "number") {
        tac.teammateDrones[pkt.uid] = {
          uid: pkt.uid,
          qra: pkt.qra || pkt.uid,
          colorHex: pkt.colorHex || getColorHex(pkt.colorId),
          lng: pkt.lng,
          lat: pkt.lat,
          bearing: Number(pkt.bearing) || 0,
          ts: Date.now()
        };
      } else {
        delete tac.teammateDrones[pkt.uid];
      }
      if (typeof window.renderTeammateDronesOnMaps === "function") window.renderTeammateDronesOnMaps();
    } else if (pkt.kind === "grg_sync") {
      if (typeof pkt.homeCode === "string") {
        tac.grgHomeCode = pkt.homeCode;
        localStorage.setItem("az_tac_grg_home", tac.grgHomeCode);
      }
      renderGrgGridOnMaps(pkt.cfg || null);
    } else if (pkt.kind === "enlace_ping" && pkt.pingId) {
      if (pkt.targetUid && pkt.targetUid !== tac.myId) return;
      const audioReady = Boolean(tac.audioCtx && tac.audioCtx.state === "running") && !tac.audioMuted;
      broadcastPacket({
        kind: "enlace_ack",
        pingId: pkt.pingId,
        targetUid: pkt.uid,
        colorId: tac.myColorId,
        batteryPct: tac.myBatteryPct,
        audioReady: audioReady
      });
    } else if (pkt.kind === "enlace_ack") {
      const autoPending = tac._autoEnlacePending && pkt.pingId ? tac._autoEnlacePending[pkt.pingId] : null;
      const isManualMatch = Boolean(tac.enlaceActivePing && pkt.pingId === tac.enlaceActivePing.pingId);
      if (autoPending) {
        clearTimeout(autoPending.timer);
        delete tac._autoEnlacePending[pkt.pingId];
      }
      const refSentAt = autoPending ? autoPending.sentAt : (isManualMatch ? tac.enlaceActivePing.sentAt : Date.now());
      const latMs = Math.max(1, Date.now() - refSentAt);
      const targetMate = tac.teammates[pkt.uid];
      if (targetMate) {
        targetMate.ts = Date.now();
        targetMate.offline = false;
        targetMate.enlaceFailed = false;
        targetMate.lastEnlaceLatencyMs = latMs;
        targetMate.autoEnlaceStatusText = `ENLACE CONFIRMADO (${latMs}ms)`;
        tac.maps.forEach(function (m) { renderMateOnMap(targetMate, m); });
        renderOnlineMembersList(ctx);
        if (tac.selectedMateUid === pkt.uid) renderMateInspectorContent();
      }
      if (isManualMatch) {
        tac.enlaceActivePing.acks[pkt.uid] = {
          uid: pkt.uid,
          qra: pkt.qra || "ALIADO",
          colorId: pkt.colorId || (targetMate && targetMate.colorId) || "ciano",
          latencyMs: latMs,
          batteryPct: typeof pkt.batteryPct === "number" ? pkt.batteryPct : (targetMate ? targetMate.batteryPct : null),
          audioReady: Boolean(pkt.audioReady)
        };
        if (typeof renderEnlaceResultsList === "function") renderEnlaceResultsList();
      }
    } else if (pkt.kind === "pinned_poll_start" && pkt.poll) {
      clearTimeout(tac._pinnedAutoCloseTimer);
      tac.activePinnedPoll = Object.assign({}, pkt.poll, { votes: pkt.poll.votes || {} });
      if (typeof renderPinnedPollBanner === "function") renderPinnedPollBanner();
      vibratePattern([160, 70, 160]);
      try { playTone(760, 1020, 0.15, 0.12); } catch (_) {}
      showToast(`MSG. FIXADA DE ${pkt.poll.authorQra || pkt.qra}: ${pkt.poll.question}`, 3800, true);
    } else if (pkt.kind === "pinned_poll_vote" && tac.activePinnedPoll && pkt.pollId === tac.activePinnedPoll.pollId) {
      tac.activePinnedPoll.votes[pkt.uid] = {
        uid: pkt.uid,
        qra: pkt.qra || "ALIADO",
        colorId: pkt.colorId || (tac.teammates[pkt.uid] && tac.teammates[pkt.uid].colorId) || "ciano",
        choice: pkt.choice
      };
      if (typeof renderPinnedPollBanner === "function") renderPinnedPollBanner();
      if (typeof checkPinnedPollAutoComplete === "function") checkPinnedPollAutoComplete();
    } else if (pkt.kind === "pinned_poll_close" && tac.activePinnedPoll && pkt.pollId === tac.activePinnedPoll.pollId) {
      if (typeof finalizeAndClosePinnedPoll === "function") finalizeAndClosePinnedPoll("remote_close");
    } else if (pkt.kind === "ptt_chunk" && pkt.audio) {
      enqueueWebmChunk(pkt.audio, pkt.qra, pkt.uid, pkt.subroomId, pkt.scope);
    } else if (pkt.kind === "rtc_offer" && pkt.targetUid === tac.myId && pkt.sdp) {
      if (tac.audioBlockedUids && tac.audioBlockedUids.has(pkt.uid)) return;
      const offerMate = tac.teammates && tac.teammates[pkt.uid];
      if (!isIncomingCommsAllowed(pkt.subroomId || (offerMate && offerMate.subroomId), pkt.scope, offerMate && offerMate.emergency)) return;
      try {
        const pc = getOrCreateRtcPeer(pkt.uid, pkt.qra);
        await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        broadcastPacket({ kind: "rtc_answer", targetUid: pkt.uid, sdp: ans });
      } catch (_) {}
    } else if (pkt.kind === "rtc_answer" && pkt.targetUid === tac.myId && pkt.sdp) {
      try {
        const pc = tac.rtcPeers[pkt.uid];
        if (pc) await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
      } catch (_) {}
    } else if (pkt.kind === "rtc_ice" && pkt.targetUid === tac.myId && pkt.candidate) {
      try {
        const pc = tac.rtcPeers[pkt.uid];
        if (pc) await pc.addIceCandidate(new RTCIceCandidate(pkt.candidate));
      } catch (_) {}
    } else if (pkt.kind === "rtc_tx_state") {
      if (tac.audioBlockedUids && tac.audioBlockedUids.has(pkt.uid)) return;
      const rtcMate = tac.teammates && tac.teammates[pkt.uid];
      if (rtcMate) rtcMate._lastRtcScope = pkt.scope || "all";
      if (!isIncomingCommsAllowed(pkt.subroomId || (rtcMate && rtcMate.subroomId), pkt.scope, rtcMate && rtcMate.emergency)) return;
      tac.rtcRemoteTxUntilMs = pkt.speaking ? (Date.now() + 12000) : 0;
      syncRadioPriorityState();
      setSpeakerBanner(pkt.qra, Boolean(pkt.speaking));
    } else if (pkt.kind === "audio_kick" && pkt.targetUid === tac.myId) {
      if (pkt.kicked) {
        if (tac.isRecordingPtt) stopSelectedPtt();
        if (tac.rtcPeers && tac.rtcPeers[pkt.uid]) {
          try { tac.rtcPeers[pkt.uid].close(); } catch (_) {}
          delete tac.rtcPeers[pkt.uid];
        }
        if (tac.audioBlockedUids) tac.audioBlockedUids.add(pkt.uid);
        if (pkt.roomKick) {
          leaveRoomNow(ctx, true);
          showToast(`${pkt.qra || "OPERADOR"} removeu você da sala.`, 4500, true);
        } else {
          showToast(`${pkt.qra || "OPERADOR"} removeu você do canal de áudio.`, 4000, true);
        }
      } else {
        if (tac.audioBlockedUids) tac.audioBlockedUids.delete(pkt.uid);
        showToast(`${pkt.qra || "OPERADOR"} liberou seu canal de áudio.`);
      }
    } else if (pkt.kind === "run") {
      vibratePattern([180, 90, 180]);
      showToast(`${pkt.qra || "OPERADOR"} iniciou uma corrida (6–11 km/h)`, 3800);
    } else if (pkt.kind === "emergency_sos") {
      vibratePattern([240, 80, 240, 80, 320]);
      const mRec = tac.teammates[pkt.uid] || {
        uid: pkt.uid,
        qra: pkt.qra || "OPERADOR",
        colorId: "vermelho",
        shape: normalizeOperatorShape(pkt.shape || "triangulo"),
        subroomId: pkt.subroomId || "geral",
        subroomName: pkt.subroomName || "GERAL",
        joinedAt: pkt.joinedAt || Date.now(),
        lat: typeof pkt.lat === "number" ? pkt.lat : 0,
        lng: typeof pkt.lng === "number" ? pkt.lng : 0,
        heading: 0,
        markers: []
      };
      if (pkt.shape) mRec.shape = normalizeOperatorShape(pkt.shape);
      if (pkt.subroomId) mRec.subroomId = pkt.subroomId;
      if (pkt.subroomName) mRec.subroomName = pkt.subroomName;
      mRec.emergency = pkt.active !== false;
      if (mRec.emergency) {
        if (!mRec._prevColorId) mRec._prevColorId = mRec.colorId || "ciano";
        mRec.colorId = "vermelho";
        tac.visiblePegadasUids[pkt.uid] = true;
      } else if (mRec._prevColorId) {
        mRec.colorId = mRec._prevColorId;
        delete mRec._prevColorId;
      }
      mRec.status = pkt.active !== false ? "PRIORIDADE SOCORRO" : "EM PATRULHA";
      if (typeof pkt.lat === "number" && typeof pkt.lng === "number") {
        mRec.lat = pkt.lat;
        mRec.lng = pkt.lng;
      }
      if (typeof pkt.batteryPct === "number") mRec.batteryPct = pkt.batteryPct;
      if (pkt.unitBpmCia || pkt.bpmCia) mRec.unitBpmCia = pkt.unitBpmCia || pkt.bpmCia;
      if (pkt.phone) mRec.phone = pkt.phone;
      if (pkt.qth) mRec.qth = pkt.qth;
      if (pkt.sentidoVia) mRec.sentidoVia = pkt.sentidoVia;
      if (pkt.proxBairro) mRec.proxBairro = pkt.proxBairro;
      if (typeof pkt.moveHeadingDeg === "number") mRec.moveHeadingDeg = pkt.moveHeadingDeg;
      if (typeof pkt.moving === "boolean") mRec.moving = pkt.moving;
      if (pkt.suburb) mRec.suburb = pkt.suburb;
      if (pkt.medicalSummary) mRec.medicalSummary = pkt.medicalSummary;
      mRec.offline = false;
      mRec.enlaceFailed = false;
      if (!tac.matePassivePegadas[pkt.uid]) {
        tac.matePassivePegadas[pkt.uid] = { qra: mRec.qra, colorId: "vermelho", points: [] };
      } else if (mRec.emergency) {
        tac.matePassivePegadas[pkt.uid].colorId = "vermelho";
      }
      if (Array.isArray(pkt.trail) && pkt.trail.length > 0) {
        pkt.trail.forEach(function (pt) {
          const lt = Array.isArray(pt) ? Number(pt[0]) : Number(pt && pt.lat);
          const lg = Array.isArray(pt) ? Number(pt[1]) : Number(pt && (pt.lng != null ? pt.lng : pt.lon));
          const tsP = Array.isArray(pt) ? Number(pt[2] || 0) : Number((pt && pt.ts) || 0);
          if (Number.isFinite(lt) && Number.isFinite(lg)) {
            appendPointToPegadasBuffer(tac.matePassivePegadas[pkt.uid].points, lt, lg, tsP || Date.now());
          }
        });
      }
      if (typeof pkt.lat === "number" && typeof pkt.lng === "number") {
        appendPointToPegadasBuffer(tac.matePassivePegadas[pkt.uid].points, pkt.lat, pkt.lng, pkt.ts || Date.now());
      }
      mRec.trail = tac.matePassivePegadas[pkt.uid].points.slice(-40);
      mRec.ts = Date.now();
      tac.teammates[pkt.uid] = mRec;
      tac.maps.forEach(function (m) { renderMateOnMap(mRec, m); });
      if (mRec.emergency && tac.visiblePegadasUids[pkt.uid]) renderPegadasOnMaps();
      renderMateInspectorContent();
      if (window.AzOperatorAccount && typeof window.AzOperatorAccount.upsertRecurrentOperator === "function") {
        window.AzOperatorAccount.upsertRecurrentOperator({
          uid: pkt.uid,
          indicativo: mRec.qra,
          unitBpmCia: mRec.unitBpmCia || "",
          phone: mRec.phone || "",
          shareMedicalMode: "guarnicao",
          authorizedGuarnicao: true,
          emergency: mRec.emergency,
          medicalSummary: mRec.medicalSummary || {},
          lat: mRec.lat,
          lng: mRec.lng,
          ts: Date.now()
        }, { skipSync: true });
      }
      if (window.AzSafety && typeof window.AzSafety.onTeammateTelemetryUpdated === "function") {
        window.AzSafety.onTeammateTelemetryUpdated(mRec, pkt);
      }
      renderOnlineMembersList(ctx);
      if (pkt.active !== false) {
        const batTxt = typeof pkt.batteryPct === "number" ? ` • Bat ${pkt.batteryPct}%` : "";
        showToast(`PRIORIDADE SOCORRO: ${pkt.qra || "EQUIPE"}${pkt.qth ? " (" + pkt.qth + ")" : ""}${batTxt}`, 6500, true);
      }
    } else if (pkt.kind === "k9_sync") {
      handleK9Sync(pkt);
    } else if (pkt.kind === "reagrupar" || pkt.kind === "reagrupar_cancel" || pkt.kind === "reagrupar_ack") {
      handleReagruparPacket(pkt);
    } else if (pkt.kind === "ponto_futuro" || pkt.kind === "ponto_futuro_cancel" || pkt.kind === "ponto_futuro_convergir") {
      handlePontoFuturoPacket(pkt);
    } else if (pkt.kind === "pin" && pkt.pin) {
      upsertTacticalPin(pkt.pin, true);
    } else if (pkt.kind === "wasp_sync" && pkt.item) {
      upsertWaspMarker(pkt.item, true);
      saveWaspsToStorage();
    } else if (pkt.kind === "wasp_sync_all" && Array.isArray(pkt.items)) {
      (tac.waspItems || []).forEach(function (w) { (w.markers || []).forEach(function (it) { try { it.marker.remove(); } catch (_) {} }); });
      tac.waspItems = [];
      pkt.items.forEach(function (it) { upsertWaspMarker(it, true); });
      saveWaspsToStorage();
      syncWaspHudBar();
    } else if (pkt.kind === "geom_sync" && pkt.geom) {
      if (!pkt.targetUid || pkt.targetUid === "ALL" || pkt.targetUid === tac.myId) {
        tac.tacticalGeoms.push(pkt.geom);
        renderTacticalGeomsOnMaps();
        showToast(`GEOMETRIA RECEBIDA: ${pkt.geom.label}`);
      }
    } else if (pkt.kind === "geom_sync_all" && Array.isArray(pkt.geoms)) {
      tac.tacticalGeoms = pkt.geoms;
      renderTacticalGeomsOnMaps();
    } else if (pkt.kind === "flags_sync_all" && Array.isArray(pkt.flags)) {
      tac.flags = pkt.flags;
      renderFlagsOnMaps(true);
    } else if (pkt.kind === "texts_sync_all" && Array.isArray(pkt.texts)) {
      tac.mapTexts = pkt.texts;
      renderMapTextsOnMaps(true);
    } else if (pkt.kind === "traces_sync_all" && Array.isArray(pkt.traces)) {
      tac.terrainTraces = pkt.traces;
      saveTerrainTracesToStorage();
      renderTerrainTracesOnMaps(true, true);
    } else if (pkt.kind === "floorplans_sync_all" && Array.isArray(pkt.floorplans)) {
      tac.floorplans = pkt.floorplans;
      saveFloorplansToStorage();
      renderFloorplansOnMaps(true, true);
    } else if (pkt.kind === "del_pin" && pkt.pinId) {
      deletePinById(pkt.pinId, true);
    } else if (pkt.kind === "circle") {
      renderCircleOnMaps(pkt.lng, pkt.lat, pkt.radius, true);
    } else if (pkt.kind === "clear_circle") {
      clearCircleFromMaps(true);
    } else if (pkt.kind === "ruler") {
      renderLineOnMaps("az-tac-ruler", "az-tac-ruler-line", pkt.coords || [], "#22C55E", true);
    } else if (pkt.kind === "draw_strokes") {
      tac.drawStrokes = Array.isArray(pkt.strokes) ? pkt.strokes : [];
      renderFreehandStrokes(true);
    } else if (pkt.kind === "crumb_route") {
      tac.breadcrumbs = Array.isArray(pkt.crumbs) ? pkt.crumbs : [];
      renderBreadcrumbRoute(true);
    } else if (pkt.kind === "sync_hello") {
      const now = Date.now();
      if (!tac._lastSnapshotSentAt || now - tac._lastSnapshotSentAt > 4000) {
        tac._lastSnapshotSentAt = now;
        const jitter = 150 + Math.floor(Math.random() * 380);
        setTimeout(function () {
          if (!tac.roomJoined) return;
          const nonGhostPins = (tac.pins || []).filter(function (p) { return !p.isGhost; }).slice(-40).map(function (p) {
            return { id: p.id, type: p.type, label: p.label, rawTitle: p.rawTitle, colorHex: p.colorHex, iconId: p.iconId || "padrao", camAngleDeg: p.camAngleDeg || 0, lng: p.lng, lat: p.lat };
          });
          if (!nonGhostPins.length && !(tac.waspItems || []).length && !(tac.tacticalGeoms || []).length && !(tac.flags || []).length && !(tac.breadcrumbs || []).length) return;
          broadcastPacket({
            kind: "sync_snapshot",
            targetUid: pkt.uid,
            pins: nonGhostPins,
            wasps: cloneTacData((tac.waspItems || []).slice(-35)),
            geoms: cloneTacData((tac.tacticalGeoms || []).slice(-20)),
            flags: cloneTacData((tac.flags || []).slice(-25)),
            crumbs: cloneTacData((tac.breadcrumbs || []).slice(-30))
          });
        }, jitter);
      }
    } else if (pkt.kind === "sync_snapshot") {
      if (!pkt.targetUid || pkt.targetUid === tac.myId) {
        let merged = 0;
        if (Array.isArray(pkt.pins)) {
          const seenPins = new Set((tac.pins || []).map(function (p) { return p.id; }));
          pkt.pins.forEach(function (p) {
            if (p && p.id && !seenPins.has(p.id) && typeof p.lat === "number") {
              seenPins.add(p.id);
              upsertTacticalPin(p, true);
              merged++;
            }
          });
        }
        if (Array.isArray(pkt.wasps)) {
          const seenWasps = new Set((tac.waspItems || []).map(function (w) { return w.id; }));
          pkt.wasps.forEach(function (w) {
            if (w && w.id && !seenWasps.has(w.id)) {
              seenWasps.add(w.id);
              upsertWaspMarker(w, true);
              merged++;
            }
          });
          if (pkt.wasps.length) { saveWaspsToStorage(); syncWaspHudBar(); }
        }
        if (Array.isArray(pkt.geoms)) {
          const seenGeoms = new Set((tac.tacticalGeoms || []).map(function (g) { return g.id; }));
          pkt.geoms.forEach(function (g) {
            if (g && g.id && !seenGeoms.has(g.id)) { tac.tacticalGeoms.push(g); merged++; }
          });
          if (pkt.geoms.length) renderTacticalGeomsOnMaps();
        }
        if (Array.isArray(pkt.flags)) {
          const seenFlags = new Set((tac.flags || []).map(function (f) { return f.id; }));
          pkt.flags.forEach(function (f) {
            if (f && f.id && !seenFlags.has(f.id)) { tac.flags.push(f); merged++; }
          });
          if (pkt.flags.length) renderFlagsOnMaps(true);
        }
        if (Array.isArray(pkt.crumbs) && pkt.crumbs.length && (!tac.breadcrumbs || !tac.breadcrumbs.length)) {
          tac.breadcrumbs = pkt.crumbs;
          renderBreadcrumbRoute(true);
          merged++;
        }
        if (merged > 0) {
          showToast("Snapshot P2P aplicado (" + merged + " itens táticos sincronizados)");
        }
        if (window.AzRuntime && window.AzRuntime.events) {
          window.AzRuntime.events.emit("sync:snapshot_applied", { fromUid: pkt.uid, mergedCount: merged, ts: Date.now() });
        }
      }
    } else if (pkt.kind === "state_sync_req") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleStateSyncReq === "function") {
        window.AzTeamPanel.handleStateSyncReq(pkt);
      }
    } else if (pkt.kind === "state_sync_res") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleStateSyncRes === "function") {
        window.AzTeamPanel.handleStateSyncRes(pkt);
      }
    } else if (pkt.kind === "subrooms_sync") {
      if (window.AzTeamPanel && typeof window.AzTeamPanel.handleSubroomsSync === "function") {
        window.AzTeamPanel.handleSubroomsSync(pkt);
      }
    } else if (pkt.kind === "rede_pkt" || pkt.kind === "rede_profile_sync" || pkt.kind === "rede_member_kick") {
      if (pkt.kind === "rede_profile_sync" && pkt.uid && pkt.uid !== tac.myId) {
        const tm = tac.teammates[pkt.uid] || { uid: pkt.uid, markers: [] };
        if (pkt.qra) tm.qra = String(pkt.qra).toUpperCase().slice(0, 20);
        if (pkt.funcRole) { tm.funcRole = String(pkt.funcRole).slice(0, 28); tm.crewRole = tm.funcRole; tm.shape = resolveShapeForFunctionRole(tm.funcRole, tm.shape); }
        if (pkt.viaturaPrefixo != null) tm.viaturaPrefixo = String(pkt.viaturaPrefixo).slice(0, 24);
        if (pkt.emblemaDataUrl != null) tm.emblemaDataUrl = String(pkt.emblemaDataUrl).slice(0, 85000);
        if (pkt.status) tm.status = String(pkt.status).slice(0, 32);
        tac.teammates[pkt.uid] = tm;
        if (Number.isFinite(tm.lat) && Number.isFinite(tm.lng)) tac.maps.forEach(function (mp) { renderMateOnMap(tm, mp); });
        renderOnlineMembersList(ctx);
      }
      if (window.AzRedeMensagens && typeof window.AzRedeMensagens.handlePacket === "function") {
        window.AzRedeMensagens.handlePacket(pkt);
      }
    } else if (pkt.kind === "msg" && pkt.text) {
      const senderMateMsg = tac.teammates && tac.teammates[pkt.uid];
      const isEmMsg = Boolean(pkt.isEmergency || (senderMateMsg && senderMateMsg.emergency) || /\[EMERG[EÊ]NCIA/i.test(String(pkt.text || "")));
      const allowedMsg = isIncomingCommsAllowed(pkt.subroomId || (senderMateMsg && senderMateMsg.subroomId), pkt.scope, isEmMsg);
      if (!pkt._isSyncReplay && allowedMsg) {
        vibratePattern([180, 80, 180]);
        showToast(`[${pkt.qra}]: ${pkt.text}`, 4200);
        speakReceivedTacticalText(`${pkt.qra}: ${pkt.text}`);
      }
    } else if (pkt.kind === "photo_msg" && pkt.dataUrl) {
      const senderMatePh = tac.teammates && tac.teammates[pkt.uid];
      if (isIncomingCommsAllowed(pkt.subroomId || (senderMatePh && senderMatePh.subroomId), pkt.scope, senderMatePh && senderMatePh.emergency)) {
        vibratePattern([180, 80, 180]);
        showToast(`Foto recebida de ${pkt.qra || "ALIADO"}`, 4200);
      }
    } else if (pkt.kind === "leave") {
      const mate = tac.teammates[pkt.uid];
      if (mate) {
        mate.markers.forEach(function (i) { i.marker.remove(); });
        delete tac.teammates[pkt.uid];
        renderOnlineMembersList(ctx);
        if (tac.ghostEnabled && typeof mate.lat === "number") {
          const nowStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
          upsertTacticalPin({ id: "ghost_" + mate.uid, type: "ghost", isGhost: true, lastSeenStr: nowStr, label: `[OFF] ${mate.qra}`, rawTitle: mate.qra, colorHex: "#9CA3AF", lng: mate.lng, lat: mate.lat }, true);
        }
      }
    }
    if (_incomingPacketListeners.size > 0) {
      const fns = Array.from(_incomingPacketListeners);
      for (let i = 0; i < fns.length; i++) {
        try { await fns[i](pkt); } catch (_) {}
      }
    }
  }

  function captureCurrentQthSnapshot(ctx) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    try {
      const stEl = document.getElementById("azHudStreetLine") || document.getElementById("statusBarQthText");
      const txt = String(stEl && stEl.textContent || "").trim();
      if (txt && txt !== "--" && !/localizando|aguardando/i.test(txt)) {
        if (shiftStats.qths[shiftStats.qths.length - 1] !== txt && !shiftStats.qths.includes(txt)) {
          shiftStats.qths.push(txt);
          if (shiftStats.qths.length > 60) shiftStats.qths.shift();
        }
      }
    } catch (_) {}
  }

  function trackShiftGpsFix(ctx, lat, lng, speedKmh, accuracy) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    const acc = typeof accuracy === "number" ? accuracy : 20;
    if (acc > 90) return;
    if (!shiftStats.startedAt) shiftStats.startedAt = Date.now();
    shiftStats.pointsCount++;
    if (shiftStats.lastLat !== null && shiftStats.lastLng !== null) {
      const distM = calcDistAndBearing(shiftStats.lastLat, shiftStats.lastLng, lat, lng).dist;
      const dtSec = Math.max(1, (Date.now() - shiftStats.lastTs) / 1000);
      const instKmh = (distM / dtSec) * 3.6;
      if (distM >= 8 && distM <= 2500 && instKmh <= 220) {
        shiftStats.distanceKm += distM / 1000;
        shiftStats.lastLat = lat;
        shiftStats.lastLng = lng;
        shiftStats.lastTs = Date.now();
      }
    } else {
      shiftStats.lastLat = lat;
      shiftStats.lastLng = lng;
      shiftStats.lastTs = Date.now();
    }
    captureCurrentQthSnapshot(ctx);
  }

  function getShiftHistory(ctx) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    try {
      const raw = JSON.parse(localStorage.getItem(SHIFT_HISTORY_KEY) || "[]");
      return Array.isArray(raw) ? raw : [];
    } catch (_) {
      return [];
    }
  }

  function formatShiftDuration(ctx, sec) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    const s = Math.max(0, Math.round(sec || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const remS = s % 60;
    if (h > 0) return h + "h " + m + "min";
    if (m > 0) return m + "min " + remS + "s";
    return remS + "s";
  }

  function finalizeSessionQuantitativeReport(ctx, opts) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    const o = opts || {};
    captureCurrentQthSnapshot(ctx);
    const endedAt = Date.now();
    const startedAt = Number(o.startedAt || tac.roomJoinedAt || shiftStats.startedAt || endedAt);
    const durationSec = Math.max(1, Math.round((endedAt - startedAt) / 1000));
    const durationHours = durationSec / 3600;
    const totalKm = Number((typeof o.distanceKm === "number" ? o.distanceKm : shiftStats.distanceKm).toFixed(2));
    const avgSpeedKmh = durationHours > 0 ? Number((totalKm / durationHours).toFixed(1)) : 0;
    const report = {
      id: "shift_" + endedAt,
      roomCode: String(o.roomCode || tac.roomCode || "TURNO_LOCAL"),
      startedAt: startedAt,
      endedAt: endedAt,
      durationSec: durationSec,
      durationText: formatShiftDuration(ctx, durationSec),
      totalKm: totalKm,
      avgSpeedKmh: avgSpeedKmh,
      pointsCount: shiftStats.pointsCount,
      pinsCount: Array.isArray(tac.pins) ? tac.pins.length : 0,
      qthCount: shiftStats.qths.length,
      qthsVisited: shiftStats.qths.slice()
    };

    if (o.saveHistory !== false) {
      try {
        const hist = getShiftHistory(ctx);
        hist.unshift(report);
        if (hist.length > 30) hist.length = 30;
        localStorage.setItem(SHIFT_HISTORY_KEY, JSON.stringify(hist));
      } catch (_) {}
      try {
        if (window.AzIdb && typeof window.AzIdb.put === "function") {
          window.AzIdb.put("sim_logs", { id: report.id, kind: "shift_report", data: report }).catch(function () {});
        }
      } catch (_) {}
    }

    if (o.showModal !== false && typeof document !== "undefined") {
      const dlg = document.getElementById("azShiftReportModal");
      const grid = document.getElementById("azShiftReportMetricsGrid");
      const qBox = document.getElementById("azShiftReportQthsBox");
      const copyBtn = document.getElementById("azShiftReportCopyBtn");
      if (dlg && grid && qBox) {
        grid.innerHTML =
          `<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:8px;"><div style="font-size:12px;color:#9CA3AF;">DISTANCIA TOTAL</div><strong style="font-size:15px;color:#C5A869;">${report.totalKm.toFixed(2)} km</strong></div>` +
          `<div style="background:#161616;border:1px solid #3A362C;border-radius:8px;padding:8px;"><div style="font-size:12px;color:#9CA3AF;">DURACAO DO TURNO</div><strong style="font-size:15px;color:#FFFFFF;">${report.durationText}</strong></div>` +
          `<div style="background:#161616;border:1px solid #3A362C;border-radius:8px;padding:8px;"><div style="font-size:12px;color:#9CA3AF;">VELOCIDADE MEDIA</div><strong style="font-size:15px;color:#4ADE80;">${report.avgSpeedKmh.toFixed(1)} km/h</strong></div>` +
          `<div style="background:#161616;border:1px solid #3A362C;border-radius:8px;padding:8px;"><div style="font-size:12px;color:#9CA3AF;">QTHs / PONTOS</div><strong style="font-size:15px;color:#FFFFFF;">${report.qthCount} QTHs • ${report.pointsCount} pts</strong></div>`;
        qBox.innerHTML = `<div style="font-weight:900;color:#C5A869;margin-bottom:4px;">QTHs REGISTRADOS (${report.qthCount})</div>` +
          (report.qthsVisited.length ? report.qthsVisited.map(function (q, idx) {
            return `<div>${idx + 1}. ${escapeHtmlTac(q)}</div>`;
          }).join("") : `<div>Nenhum logradouro diferente registrado durante este turno.</div>`);
        if (copyBtn && !copyBtn._azBound) {
          copyBtn._azBound = true;
          copyBtn.addEventListener("click", function () {
            const latest = getShiftHistory(ctx)[0] || report;
            const summary = `RELATORIO TURNO AZIMUTE (${latest.roomCode})\nDistancia: ${latest.totalKm} km | Duracao: ${latest.durationText} | Vel. Media: ${latest.avgSpeedKmh} km/h\nQTHs (${latest.qthCount}): ${latest.qthsVisited.join(" -> ") || "--"}`;
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(summary).catch(function () {});
            showToast("Relatorio do turno copiado.");
          });
        }
        try {
          if (typeof dlg.showModal === "function" && !dlg.open) dlg.showModal();
          else dlg.setAttribute("open", "open");
        } catch (_) { dlg.setAttribute("open", "open"); }
      }
    }

    if (o.resetAfter !== false) {
      shiftStats.startedAt = Date.now();
      shiftStats.distanceKm = 0;
      shiftStats.lastLat = null;
      shiftStats.lastLng = null;
      shiftStats.pointsCount = 0;
      shiftStats.qths = [];
    }
    return report;
  }

  function leaveRoomNow(ctx, silent) {
    var tac = ctx.tac, shiftStats = ctx.shiftStats, SHIFT_HISTORY_KEY = ctx.SHIFT_HISTORY_KEY, incomingListeners = ctx.incomingListeners, isLocalNetworkOffline = ctx.isLocalNetworkOffline, getSignalVisuals = ctx.getSignalVisuals, resolveMateDisplayName = ctx.resolveMateDisplayName, getColorHex = ctx.getColorHex, escapeHtmlTac = ctx.escapeHtmlTac, formatMateProximity = ctx.formatMateProximity, formatElapsedDurationPt = ctx.formatElapsedDurationPt, openMateInspector = ctx.openMateInspector, renderMateOnMap = ctx.renderMateOnMap, renderMateInspectorContent = ctx.renderMateInspectorContent, broadcastPacket = ctx.broadcastPacket, connectLiveRoom = ctx.connectLiveRoom, calcDistAndBearing = ctx.calcDistAndBearing, upsertTacticalPin = ctx.upsertTacticalPin, deletePinById = ctx.deletePinById, renderCircleOnMaps = ctx.renderCircleOnMaps, clearCircleFromMaps = ctx.clearCircleFromMaps, renderFreehandStrokes = ctx.renderFreehandStrokes, renderBreadcrumbRoute = ctx.renderBreadcrumbRoute, renderTerrainTracesOnMaps = ctx.renderTerrainTracesOnMaps, renderFloorplansOnMaps = ctx.renderFloorplansOnMaps, renderFlagsOnMaps = ctx.renderFlagsOnMaps, renderMapTextsOnMaps = ctx.renderMapTextsOnMaps, renderTacticalGeomsOnMaps = ctx.renderTacticalGeomsOnMaps, upsertWaspMarker = ctx.upsertWaspMarker, removeWaspMarkerById = ctx.removeWaspMarkerById, handleK9Sync = ctx.handleK9Sync, handleReagruparPacket = ctx.handleReagruparPacket, handlePontoFuturoPacket = ctx.handlePontoFuturoPacket, renderPinnedPollBanner = ctx.renderPinnedPollBanner, refreshLeftControls = ctx.refreshLeftControls, updatePinsCounter = ctx.updatePinsCounter, savePinsToStorage = ctx.savePinsToStorage, saveDrawStrokesToStorage = ctx.saveDrawStrokesToStorage, saveTerrainTracesToStorage = ctx.saveTerrainTracesToStorage, saveFlagsToStorage = ctx.saveFlagsToStorage, saveMapTextsToStorage = ctx.saveMapTextsToStorage, saveTacticalGeomsToStorage = ctx.saveTacticalGeomsToStorage, saveFloorplansToStorage = ctx.saveFloorplansToStorage, playTone = ctx.playTone, speakReceivedTacticalText = ctx.speakReceivedTacticalText, enqueueWebmChunk = ctx.enqueueWebmChunk, showToast = ctx.showToast, syncSinglePttMode = ctx.syncSinglePttMode, clearSharedK9Markers = ctx.clearSharedK9Markers, cancelReagrupar = ctx.cancelReagrupar, clearConvergenceLines = ctx.clearConvergenceLines, closePontoFuturoCard = ctx.closePontoFuturoCard, renderEdgeIndicators = ctx.renderEdgeIndicators, updateHud = ctx.updateHud, closeAllRtcPeers = ctx.closeAllRtcPeers, stopSelectedPtt = ctx.stopSelectedPtt, vibrateAlertNative = ctx.vibrateAlertNative, getActiveMap = ctx.getActiveMap, scheduleRoomPersist = ctx.scheduleRoomPersist, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, getMyCallsign = ctx.getMyCallsign, getRoomOnlineCount = ctx.getRoomOnlineCount, buildOperatorShapeSvg = ctx.buildOperatorShapeSvg, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom;
    if (tac.isRecordingPtt) stopSelectedPtt();
    closeAllRtcPeers();
    if (!silent && tac.roomCode) broadcastPacket({ kind: "leave" });
    if (tac.ws) { try { tac.ws._manualClose = true; tac.ws.close(); } catch (_) {} tac.ws = null; }
    Object.keys(tac.teammates || {}).forEach(function (uid) {
      const mate = tac.teammates[uid];
      if (mate && Array.isArray(mate.markers)) {
        mate.markers.forEach(function (it) { try { it.marker.remove(); } catch (_) {} });
      }
      delete tac.teammates[uid];
    });
    const oldRoom = tac.roomCode;
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) setBloodhoundTarget(null);
    tac.roomCode = "";
    tac.roomPassHash = "";
    tac.roomJoined = false;
    tac.roomJoinedAt = 0;
    if (oldRoom) clearRoomMetaEntry(oldRoom);
    try { localStorage.removeItem("az_tac_room"); localStorage.removeItem("az_tac_room_passhash"); } catch (_) {}
    const rmInp = document.getElementById("azRoomCodeInput");
    if (rmInp) rmInp.value = "";
    const stNet = document.getElementById("azLiveNetStatus");
    if (stNet) { stNet.textContent = "DESCONECTADO DA SALA"; stNet.style.color = "#EF4444"; }
    const teamModal = document.getElementById("azTeamCommsModal");
    if (teamModal) teamModal.classList.remove("is-open");
    const waModal = document.getElementById("azWhatsappGroupModal");
    if (waModal) waModal.style.display = "none";
    renderOnlineMembersList(ctx);
    if (window.AzTac && typeof window.AzTac.syncWaGroupHeaderAndMembers === "function") window.AzTac.syncWaGroupHeaderAndMembers();
    syncSinglePttMode();
    return true;
  }

  global.AzRoomTransport = {
    renderOnlineMembersList: renderOnlineMembersList,
    triggerAutoEnlaceCheckForMate: triggerAutoEnlaceCheckForMate,
    runAutoStaticEnlaceSweep: runAutoStaticEnlaceSweep,
    pruneStaleTeammates: pruneStaleTeammates,
    handleZombieSocketDetected: handleZombieSocketDetected,
    runSilentHeartbeatEcho: runSilentHeartbeatEcho,
    handleIncomingPacket: handleIncomingPacket,
    captureCurrentQthSnapshot: captureCurrentQthSnapshot,
    trackShiftGpsFix: trackShiftGpsFix,
    getShiftHistory: getShiftHistory,
    formatShiftDuration: formatShiftDuration,
    finalizeSessionQuantitativeReport: finalizeSessionQuantitativeReport,
    leaveRoomNow: leaveRoomNow,

    ROOM_META_TTL_MS: ROOM_META_TTL_MS,
    computeRoomPassHashSync: computeRoomPassHashSync,
    roomTopicHash: roomTopicHash,
    readRoomMetaRegistry: readRoomMetaRegistry,
    writeRoomMetaEntry: writeRoomMetaEntry,
    clearRoomMetaEntry: clearRoomMetaEntry,
    registerHandler: registerHandler,
    dispatchRegistered: dispatchRegistered
  };
})(window);
