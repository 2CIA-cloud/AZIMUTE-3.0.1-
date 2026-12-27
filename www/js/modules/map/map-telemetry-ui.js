(function (global) {
  "use strict";

  var _hudDomCache = { lastVis: null, lastUnitText: null, lastStreetText: null };
  var _lastBhEmptyCleared = false;

  function readLocalBattery(ctx) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    if (!navigator.getBattery) return;
    navigator.getBattery().then(function (b) {
      tac.myBatteryPct = Math.round((b.level || 0) * 100);
    }).catch(function () {});
  }

  function isMapTabVisible(ctx) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    const viewGps = document.getElementById("view-gps");
    if (document.body.classList.contains("az-map-expanded") && (!viewGps || !viewGps.classList.contains("hidden"))) {
      return true;
    }
    const geo = document.getElementById("azGeoMap");
    if (!geo) return false;
    let cur = geo;
    while (cur && cur !== document.body) {
      const cs = window.getComputedStyle(cur);
      if (cs.display === "none" || cs.visibility === "hidden") return false;
      cur = cur.parentElement;
    }
    return true;
  }

  function syncSinglePttMode(ctx) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    const group = document.getElementById("azFloatingPttGroup");
    const stage = document.getElementById("azGeoStage");
    const dockPtt = document.getElementById("azPttHoldBtn");
    const waModal = document.getElementById("azWhatsappGroupModal");
    const waPtt = document.getElementById("azWaPttBtn");
    const endBtn = document.getElementById("azEndSessionBtn");
    const waOpen = Boolean(waModal && waModal.style.display === "flex");
    const dockOpen = Boolean(tac.dockOpen);
    const mapVis = isMapTabVisible(ctx);
    const inRoom = isLocalOnlineInRoom();

    if (endBtn) endBtn.style.display = inRoom ? "inline-flex" : "none";
    ["azCommsLeaveBtn", "azCommsMuteBtn", "azCommsEnlaceBtn", "azCommsOpenGroupBtn", "azCommsPinnedPollBtn"].forEach(function (cid) {
      const el = document.getElementById(cid);
      if (el) el.style.display = inRoom ? "" : "none";
    });
    if (window.AzNexos && window.AzNexos.native && typeof window.AzNexos.native.setOverlaySessionState === "function") {
      window.AzNexos.native.setOverlaySessionState({
        active: inRoom,
        roomCode: inRoom ? tac.roomCode : "",
        uid: tac.myId,
        qra: tac.myQra || "OPERADOR",
        colorId: tac.emergencyActive ? "vermelho" : (tac.myColorId || "ouro"),
        status: tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus(),
        shape: normalizeOperatorShape(tac.myShape),
        crewRole: tac.myCrewRole || "",
        subroomId: tac.mySubroomId || "geral",
        subroomName: tac.mySubroomName || "GERAL",
        emergency: Boolean(tac.emergencyActive),
        lat: tac.myPos ? tac.myPos.lat : undefined,
        lng: tac.myPos ? tac.myPos.lng : undefined
      });
    }

    if (!inRoom) {
      if (group) {
        if (stage && group.parentElement !== stage) stage.appendChild(group);
        group.classList.remove("is-visible", "is-global-float");
        group.style.left = "";
        group.style.top = "";
      }
      if (dockPtt) dockPtt.style.display = "none";
      if (waPtt) waPtt.style.display = "none";
      return;
    }

    if (waOpen) {
      if (group) group.classList.remove("is-visible", "is-global-float");
      if (dockPtt) dockPtt.style.display = "none";
      if (waPtt) waPtt.style.display = "";
      return;
    }
    if (dockOpen) {
      if (group) group.classList.remove("is-visible", "is-global-float");
      if (dockPtt) dockPtt.style.display = "block";
      if (waPtt) waPtt.style.display = "none";
      return;
    }

    if (dockPtt) dockPtt.style.display = "none";
    if (waPtt) waPtt.style.display = "none";
    if (!group) return;

    if (mapVis) {
      if (stage && group.parentElement !== stage) stage.appendChild(group);
      group.classList.remove("is-global-float");
      group.style.left = "";
      group.style.top = "";
      group.style.right = "";
      group.style.bottom = "";
      group.classList.add("is-visible");
    } else {
      if (group.parentElement !== document.body) document.body.appendChild(group);
      group.classList.add("is-global-float");
      group.classList.add("is-visible");
      const safe = computeSafeFloatingPttPos(group);
      group.style.left = safe.left + "px";
      group.style.top = safe.top + "px";
      group.style.right = "auto";
      group.style.bottom = "auto";
    }
  }

  function updateHud(ctx) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    const vis = isMapTabVisible(ctx);
    const visChanged = _hudDomCache.lastVis !== vis;
    _hudDomCache.lastVis = vis;
    document.body.classList.toggle("az-map-fullscreen", vis);
    const topShell = _hudDomCache.topShell || (_hudDomCache.topShell = document.getElementById("azTopHudShell"));
    const topSlot = _hudDomCache.topSlot || (_hudDomCache.topSlot = document.getElementById("azTopHudSlot"));
    if (topShell) {
      if (document.body.classList.contains("az-map-expanded")) {
        if (topShell.parentElement !== document.body) document.body.appendChild(topShell);
      } else if (topSlot && topShell.parentElement !== topSlot) {
        topSlot.appendChild(topShell);
      }
      topShell.classList.toggle("is-visible", vis);
    }
    const lockBtn = _hudDomCache.lockBtn || (_hudDomCache.lockBtn = document.getElementById("azLockMapDrawBtn"));
    if (lockBtn) lockBtn.classList.toggle("is-visible", vis);
    syncSinglePttMode(ctx);
    renderEdgeIndicators();

    // Contém #azGeoCenterFab estritamente dentro do mapa (#azGeoStage)
    const centerFab = _hudDomCache.centerFab || (_hudDomCache.centerFab = document.getElementById("azGeoCenterFab"));
    if (centerFab) {
      const stage = _hudDomCache.stage || (_hudDomCache.stage = document.getElementById("azGeoStage"));
      if (stage && centerFab.parentElement !== stage) stage.appendChild(centerFab);
      centerFab.style.setProperty("display", vis ? "inline-flex" : "none", "important");
    }
    if (!vis) closeDock();

    const redeEl = _hudDomCache.redeText || (_hudDomCache.redeText = document.getElementById("statusBarRedeText"));
    const unitEl = _hudDomCache.unitLine || (_hudDomCache.unitLine = document.getElementById("azHudUnitNetLine"));
    const streetEl = _hudDomCache.streetLine || (_hudDomCache.streetLine = document.getElementById("azHudStreetLine"));
    const redeBtnText = (redeEl?.textContent || "").trim() || "Aguardando GPS";
    const nextUnit = tac.roomCode ? `${redeBtnText} • ${tac.roomCode}` : redeBtnText;
    if (unitEl && _hudDomCache.lastUnitText !== nextUnit) {
      _hudDomCache.lastUnitText = nextUnit;
      unitEl.textContent = nextUnit;
    }
    const qthStreet = (typeof azimuteLastStreet === "string" && azimuteLastStreet && !/Sincronizando/i.test(azimuteLastStreet))
      ? ((window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === "function")
          ? window.AzContracts.formatUnifiedQthDisplay({
              street: azimuteLastStreet,
              baseVerifiedNoNumber: Boolean(window.azLatestTrustedQth && window.azLatestTrustedQth.value && window.azLatestTrustedQth.value.baseVerifiedNoNumber),
              suburb: typeof azimuteCurrentSuburb === "string" ? azimuteCurrentSuburb : "",
              city: typeof azimuteCurrentCity === "string" ? azimuteCurrentCity : ""
            })
          : (azimuteLastStreet + (typeof azimuteCurrentSuburb === "string" && azimuteCurrentSuburb ? " • " + azimuteCurrentSuburb : "")))
      : (tac.resolvedAddress || "");
    if (streetEl && qthStreet && _hudDomCache.lastStreetText !== qthStreet) {
      _hudDomCache.lastStreetText = qthStreet;
      streetEl.textContent = qthStreet;
    }
    if (typeof window.azRefreshMovementReferenceUi === "function") {
      window.azRefreshMovementReferenceUi();
    }
    if (vis && visChanged) {
      if (typeof window.azSyncExpandedViewportVars === "function") window.azSyncExpandedViewportVars();
      if (window.azGeoMap && typeof window.azGeoMap.resize === "function") {
        window.azGeoMap.resize();
      }
      tac.maps.forEach(function (m) {
        Object.values(tac.teammates).forEach(function (mate) { renderMateOnMap(mate, m); });
      });
    }
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length > 0) {
      updateBloodhoundVector();
    } else if (!_lastBhEmptyCleared) {
      updateBloodhoundVector();
    }
  }

  async function resolveAddr(ctx, lat, lng) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    const hdg = (window.azimuteCurrentGps && typeof window.azimuteCurrentGps.heading === "number") ? window.azimuteCurrentGps.heading : null;
    const vecHit = (typeof window.azResolveInstantLocalStreet === "function")
      ? window.azResolveInstantLocalStreet(lat, lng, hdg)
      : null;
    if (vecHit && vecHit.street && vecHit.distM <= 24) {
      const vecFull = (window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === "function")
        ? window.AzContracts.formatUnifiedQthDisplay({
            street: vecHit.street,
            number: vecHit.houseNumber || "",
            suburb: typeof azimuteCurrentSuburb === "string" ? azimuteCurrentSuburb : "",
            city: typeof azimuteCurrentCity === "string" ? azimuteCurrentCity : ""
          })
        : (vecHit.street + (vecHit.houseNumber ? ", " + vecHit.houseNumber : ""));
      tac.resolvedAddress = vecFull;
      updateHud(ctx);
    }
    const k = `${lat.toFixed(5)},${lng.toFixed(5)}`;
    if (k === tac.lastGeocodeKey && tac.resolvedAddress) return;
    tac.lastGeocodeKey = k;
    if (!tac.resolvedAddress) tac.resolvedAddress = `LAT ${lat.toFixed(5)}, LNG ${lng.toFixed(5)}`;
    try {
      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 2500) : null;
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=pt-BR`, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      const d = await res.json();
      if (d && d.address && d.address.road) {
        let revRoad = String(d.address.road).trim();
        const revSub = d.address.suburb || d.address.neighbourhood || (typeof azimuteCurrentSuburb === "string" ? azimuteCurrentSuburb : "");
        const revCity = d.address.city || d.address.town || (typeof azimuteCurrentCity === "string" ? azimuteCurrentCity : "");
        let num = (window.AzContracts && typeof window.AzContracts.extractHouseNumberFromReverseData === "function")
          ? window.AzContracts.extractHouseNumberFromReverseData(d, revRoad)
          : (d.address.house_number ? String(d.address.house_number).trim() : "");
        if (!num && vecHit && vecHit.houseNumber) num = String(vecHit.houseNumber).trim();
        if (!num && window.AzIdb && typeof window.AzIdb.lookupOfflineQth === "function") {
          const off = await window.AzIdb.lookupOfflineQth(lat, lng, { preferredRoad: revRoad, maxDistM: 180 }).catch(function () { return null; });
          if (off && off.number) num = String(off.number).trim();
        }
        const trustedVal = window.azLatestTrustedQth && window.azLatestTrustedQth.value ? window.azLatestTrustedQth.value : null;
        if (!num && trustedVal && trustedVal.number && window.AzContracts && typeof window.AzContracts.isSameNormalizedRoad === "function" && window.AzContracts.isSameNormalizedRoad(trustedVal.street, revRoad)) {
          num = String(trustedVal.number).trim();
        }
        if (window.AzContracts && typeof window.AzContracts.applyScopedStreetDictionary === "function") {
          const dictApplied = window.AzContracts.applyScopedStreetDictionary({
            roadName: revRoad,
            title: revRoad,
            subtitle: [revSub, revCity].filter(Boolean).join(" "),
            lat: lat,
            lng: lng,
            houseNumber: num
          });
          if (dictApplied && dictApplied.roadName) revRoad = dictApplied.roadName;
        }
        tac.resolvedAddress = (window.AzContracts && typeof window.AzContracts.formatUnifiedQthDisplay === "function")
          ? window.AzContracts.formatUnifiedQthDisplay({
              street: revRoad,
              number: num,
              suburb: revSub,
              city: revCity
            })
          : (revRoad + (num ? ", " + num : "") + (d.address.suburb ? ` • ${d.address.suburb}` : ""));
        updateHud(ctx);
      }
    } catch (_) {}
  }

  function syncGeoScrollUi(ctx) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    const isMap = isMapTabVisible(ctx) && !document.body.classList.contains("az-map-expanded");
    const scrolled = isMap && (window.scrollY || window.pageYOffset || 0) > 60;
    azGeoScrolledDown = scrolled;
    document.body.classList.toggle("az-gps-scrolled-down", scrolled);
    const svg = document.getElementById("azMapScrollDownSvg");
    const sBtn = document.getElementById("azMapScrollDownBtn");
    if (svg) {
      svg.innerHTML = scrolled ? '<polyline points="18 15 12 9 6 15"/>' : '<polyline points="6 9 12 15 18 9"/>';
    }
    if (sBtn) {
      sBtn.title = scrolled ? "Voltar ao Mapa" : "Rolar para Tela Bloqueada e painéis abaixo do mapa";
      sBtn.setAttribute("aria-label", sBtn.title);
    }
  }

  function syncExpandMapButtonUi(ctx, btn, expanded) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    if (!btn) return;
    btn.classList.toggle("is-active", expanded);
    btn.setAttribute("aria-pressed", expanded ? "true" : "false");
    btn.title = expanded ? "Recolher Mapa (Mostrar Rodapé)" : "Expandir Mapa (Tela Cheia)";
    btn.innerHTML = expanded
      ? '<svg viewBox="0 0 24 24"><polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/></svg>'
      : '<svg viewBox="0 0 24 24"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>';
  }

  async function togglePilotOverlayHud(ctx) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    const nat = window.AzNexos && window.AzNexos.native;
    if (!nat || typeof nat.startPilotOverlay !== "function") return;
    if (nat.isPilotOverlayActive && nat.isPilotOverlayActive()) {
      await nat.stopPilotOverlay();
      showToast("HUD Overlay sobre Pilot 2 encerrado.");
      return;
    }
    const res = await nat.startPilotOverlay();
    if (!res || !res.ok) {
      showToast((res && res.error) || "Não foi possível abrir o HUD Overlay.", 3600, true);
      return;
    }
    if (res.native) {
      showToast("HUD Overlay ATIVO sobre outros apps (Sala " + res.roomCode + " • Modo Eco GPU).");
    } else {
      showToast("Overlay sobre outros apps é exclusivo do APK Android. Modo Eco GPU ativado.");
    }
  }

  function vibrateAlertNative(ctx, pattern) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    vibratePattern(pattern);
    try {
      const cap = window.Capacitor;
      const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plug && typeof plug.vibrateAlert === "function") {
        Promise.resolve(plug.vibrateAlert({ pattern: Array.isArray(pattern) ? pattern : [pattern] })).catch(function () {});
      }
    } catch (_) {}
  }

  function republishMyPositionNow(ctx, reason) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    try {
      if (window.AzRuntime && window.AzRuntime.gps && typeof window.AzRuntime.gps.requestImmediateFix === "function") {
        window.AzRuntime.gps.requestImmediateFix();
      }
    } catch (_) {}
    if (!tac.roomCode) return false;
    const wsReady = Boolean(tac.ws && tac.ws.readyState === 1);
    if (!wsReady && typeof connectLiveRoom === "function") {
      try { connectLiveRoom(); } catch (_) {}
    }
    if (!tac.myPos) return false;
    const mRef = typeof window.azRefreshMovementReferenceUi === "function"
      ? window.azRefreshMovementReferenceUi()
      : (window.azLatestMovementRef || null);
    const st = tac.emergencyActive ? "PRIORIDADE SOCORRO" : getEffectiveMyStatus();
    const ok = broadcastPacket(buildMyPosTelemetryPacket(tac.myPos.lat, tac.myPos.lng, st, mRef));
    if (tac.reagrupar && tac.reagrupar.active) reagruparOnResume();
    if (typeof pontoFuturoOnResume === "function") pontoFuturoOnResume();
    if (Array.isArray(tac.bloodhoundList) && tac.bloodhoundList.length) publishK9Share(true);
    return ok;
  }

  function decimateCoords(ctx, coords, maxPts) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
    if (!Array.isArray(coords) || coords.length <= maxPts) {
      return (coords || []).map(function (c) { return [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]; });
    }
    const out = [];
    const step = (coords.length - 1) / (maxPts - 1);
    for (let i = 0; i < maxPts; i++) {
      const c = coords[Math.round(i * step)];
      out.push([Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5]);
    }
    return out;
  }

function renderK9DiscreetPill(ctx, creatorName, targetName, distText, colorHex, canStop) {
    var tac = ctx.tac, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, getEffectiveMyStatus = ctx.getEffectiveMyStatus, normalizeOperatorShape = ctx.normalizeOperatorShape, computeSafeFloatingPttPos = ctx.computeSafeFloatingPttPos, renderEdgeIndicators = ctx.renderEdgeIndicators, closeDock = ctx.closeDock, renderMateOnMap = ctx.renderMateOnMap, updateBloodhoundVector = ctx.updateBloodhoundVector, broadcastPacket = ctx.broadcastPacket, showToast = ctx.showToast, clearBloodhoundTargets = ctx.clearBloodhoundTargets;
  let pill = document.getElementById("azK9DiscreetPill");
  if (!creatorName && !targetName) {
    if (pill) pill.remove();
    return;
  }
  const col = colorHex || "#C5A869";
  if (!pill) {
    pill = document.createElement("div");
    pill.id = "azK9DiscreetPill";
    pill.style.cssText = "position:fixed;top:64px;left:50%;transform:translateX(-50%);z-index:9600;background:#0D0D0D;border:1px solid " + col + ";border-radius:999px;padding:6px 12px;display:flex;align-items:center;gap:8px;font-size:11px;font-weight:700;color:#F3F4F6;box-shadow:0 4px 14px rgba(0,0,0,0.65);max-width:92vw;white-space:nowrap;";
    document.body.appendChild(pill);
  } else {
    pill.style.borderColor = col;
  }
  const stopBtn = canStop
    ? '<button type="button" id="azK9PillStopBtn" style="background:' + col + ';color:#0D0D0D;border:none;border-radius:999px;padding:3px 9px;font-size:10px;font-weight:800;cursor:pointer;">Encerrar</button>'
    : '';
  pill.innerHTML = '<span style="width:8px;height:8px;border-radius:50%;background:' + col + ';display:inline-block;"></span>' +
    '<span>K9 &bull; ' + String(creatorName || "EQUIPE").replace(/</g, "&lt;") + ' &rarr; ' + String(targetName || "ALVO").replace(/</g, "&lt;") + ' &bull; ' + String(distText || "--") + '</span>' +
    stopBtn;
  const btn = document.getElementById("azK9PillStopBtn");
  if (btn) {
    btn.onclick = function () {
      if (typeof clearAllK9Targets === "function") {
        clearAllK9Targets();
      } else {
        if (Array.isArray(tac.k9Targets)) tac.k9Targets.length = 0;
        if (Array.isArray(tac.bloodhoundTargets)) tac.bloodhoundTargets.length = 0;
        if (typeof publishK9Share === "function") publishK9Share();
        if (typeof updateBloodhoundVector === "function") updateBloodhoundVector(); if (typeof checkReagruparProximity === "function") checkReagruparProximity();
      }
      renderK9DiscreetPill(null);
    };
  }
}

  global.AzMapTelemetryUi = {
    readLocalBattery: readLocalBattery,
    isMapTabVisible: isMapTabVisible,
    syncSinglePttMode: syncSinglePttMode,
    updateHud: updateHud,
    resolveAddr: resolveAddr,
    syncGeoScrollUi: syncGeoScrollUi,
    syncExpandMapButtonUi: syncExpandMapButtonUi,
    togglePilotOverlayHud: togglePilotOverlayHud,
    vibrateAlertNative: vibrateAlertNative,
    republishMyPositionNow: republishMyPositionNow,
    decimateCoords: decimateCoords,
    renderK9DiscreetPill: renderK9DiscreetPill
  };
})(window);
