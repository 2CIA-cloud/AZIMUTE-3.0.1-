(function (global) {
  "use strict";

  var DISCREET_KEY = "az_sos_discreet_v1";

  var state = {
    active: false,
    origin: "MANUAL",
    activatedAt: 0,
    bundle: null,
    alarmLoopTimer: null,
    preSosTimer: null,
    preSosSec: 0,
    ackPendingUids: {}, // uid -> pkt
    audioCtx: null
  };

  function isDiscreetMode() {
    try { return localStorage.getItem(DISCREET_KEY) === "1"; } catch (_) { return false; }
  }

  function setDiscreetMode(v) {
    try { localStorage.setItem(DISCREET_KEY, v ? "1" : "0"); } catch (_) {}
  }

  function getQthDetails() {
    var tac = (global.AzTac && global.AzTac.tac) || {};
    var st = document.getElementById("hudCurrentStreet");
    var sub = document.getElementById("hudCurrentSuburb");
    var street = st ? st.textContent.trim() : "";
    var suburb = sub ? sub.textContent.trim() : "";
    var pos = tac.myPos || {};
    return {
      lat: Number.isFinite(Number(pos.lat)) ? Number(pos.lat) : null,
      lng: Number.isFinite(Number(pos.lng)) ? Number(pos.lng) : null,
      speedMps: Number.isFinite(Number(pos.speed)) ? Number(pos.speed) : 0,
      heading: Number.isFinite(Number(tac.myHeading)) ? Number(tac.myHeading) : (Number(pos.heading) || 0),
      qth: [street, suburb].filter(Boolean).join(" - ") || (Number.isFinite(Number(pos.lat)) ? (Number(pos.lat).toFixed(5) + ", " + Number(pos.lng).toFixed(5)) : "QTH-NI")
    };
  }

  function getActiveTourniquetsSummary() {
    try {
      var raw = localStorage.getItem("az_aph_tourniquets_v2");
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (t) { return t && t.running !== false; }).map(function (t) {
        var mins = t.startTs ? Math.floor((Date.now() - Number(t.startTs)) / 60000) : 0;
        return (t.patient || "Vítima") + " (" + (t.region || "--") + ", " + mins + "m)";
      });
    } catch (_) {
      return [];
    }
  }

  function collectSosBundle(origin) {
    var tac = (global.AzTac && global.AzTac.tac) || {};
    var qthInfo = getQthDetails();
    var bio = (global.AzBiometrics && typeof global.AzBiometrics.getSnapshot === "function")
      ? global.AzBiometrics.getSnapshot()
      : {};
    var tqs = getActiveTourniquetsSummary();
    return {
      origin: String(origin || "MANUAL"),
      ts: Date.now(),
      lat: qthInfo.lat,
      lng: qthInfo.lng,
      qth: qthInfo.qth,
      heading: qthInfo.heading,
      speedMps: qthInfo.speedMps,
      batteryPct: typeof tac.myBatteryPct === "number" ? tac.myBatteryPct : null,
      linkState: navigator.onLine !== false ? "4G/MQTT" : "OFFLINE/APRS",
      fc: Number.isFinite(Number(bio.fc)) ? Math.round(Number(bio.fc)) : null,
      spo2: Number.isFinite(Number(bio.spo2)) ? Math.round(Number(bio.spo2)) : null,
      temp: Number.isFinite(Number(bio.temp)) ? Number(bio.temp) : null,
      tourniquets: tqs
    };
  }

  function sendSosAprsFallback(bundle) {
    if (!global.AzMeshCodec || typeof global.AzMeshCodec.transmitPacket !== "function") return;
    var fcStr = bundle.fc !== null ? bundle.fc : "--";
    var spStr = bundle.spo2 !== null ? bundle.spo2 : "--";
    var qthClean = String(bundle.qth || "NI").replace(/\s+/g, "_").slice(0, 32);
    var comment = "SOS:" + bundle.origin + ",QTH-" + qthClean + ",FC" + fcStr + ",SP" + spStr;
    try {
      global.AzMeshCodec.transmitPacket({
        eventType: "SOS",
        senderId: (global.AzTac && global.AzTac.tac && global.AzTac.tac.myId) || "OPR",
        qra: (global.AzTac && global.AzTac.tac && global.AzTac.tac.myQra) || "OPR",
        lat: bundle.lat || 0,
        lng: bundle.lng || 0,
        aprsComment: comment,
        ts: Date.now(),
        ttl: 3
      });
    } catch (_) {}
  }

  function cancelPreSos() {
    if (state.preSosTimer) {
      clearInterval(state.preSosTimer);
      state.preSosTimer = null;
    }
    state.preSosSec = 0;
    var modal = document.getElementById("azPreSosCancelModal");
    if (modal) modal.style.display = "none";
  }

  function schedulePreSos(origin, delaySec) {
    if (state.active || state.preSosTimer) return false;
    var secs = Math.max(3, Math.min(10, Number(delaySec) || 5));
    state.preSosSec = secs;
    var modal = document.getElementById("azPreSosCancelModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "azPreSosCancelModal";
      modal.style.cssText = "position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,0.85);display:none;align-items:center;justify-content:center;padding:16px;";
      modal.innerHTML =
        '<div style="width:100%;max-width:340px;background:#0D0D0D;border:2px solid #D32F2F;border-radius:14px;padding:16px;color:#F5F5F5;font-family:system-ui,sans-serif;">' +
          '<div style="font-size:12px;font-weight:900;color:#EF4444;">CONFIRMACAO DE SOCORRO AUTOMATICO</div>' +
          '<div id="azPreSosSub" style="font-size:12px;color:#D1D5DB;margin-top:6px;">Enviando alerta em <strong id="azPreSosSecs" style="color:#C5A869;">5</strong>s...</div>' +
          '<div style="display:flex;gap:8px;margin-top:12px;">' +
            '<button type="button" id="azPreSosCancelBtn" style="flex:1;min-height:42px;border-radius:9px;border:1px solid #C5A869;background:#161616;color:#C5A869;font-weight:900;font-size:11px;cursor:pointer;">CANCELAR (FALSO ALARME)</button>' +
            '<button type="button" id="azPreSosNowBtn" style="min-height:42px;padding:0 12px;border-radius:9px;border:1px solid #D32F2F;background:#B71C1C;color:#FFF;font-weight:900;font-size:11px;cursor:pointer;">ENVIAR AGORA</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);
      document.getElementById("azPreSosCancelBtn").onclick = function () { cancelPreSos(); };
      document.getElementById("azPreSosNowBtn").onclick = function () {
        var org = modal.dataset.origin || "AUTO";
        cancelPreSos();
        activate(org);
      };
    }
    modal.dataset.origin = String(origin || "AUTO");
    var secEl = document.getElementById("azPreSosSecs");
    if (secEl) secEl.textContent = String(secs);
    modal.style.display = "flex";
    if (!isDiscreetMode() && navigator.vibrate) {
      try { navigator.vibrate([200, 120, 200]); } catch (_) {}
    }
    state.preSosTimer = setInterval(function () {
      state.preSosSec -= 1;
      if (secEl) secEl.textContent = String(Math.max(0, state.preSosSec));
      if (state.preSosSec <= 0) {
        var org = modal.dataset.origin || "AUTO";
        cancelPreSos();
        activate(org);
      }
    }, 1000);
    return true;
  }

  function activate(origin) {
    var tac = (global.AzTac && global.AzTac.tac) || {};
    state.active = true;
    state.origin = String(origin || "MANUAL");
    state.activatedAt = Date.now();
    state.bundle = collectSosBundle(state.origin);
    tac.emergencyActive = true;

    if (typeof global.azUpdateSelfStatusBadge === "function") {
      global.azUpdateSelfStatusBadge("PRIORIDADE SOS", "#EF4444");
    }

    if (global.AzTac && typeof global.AzTac.broadcastPacket === "function" && tac.roomCode) {
      global.AzTac.broadcastPacket({
        kind: "sos_priority",
        active: true,
        origin: state.origin,
        bundle: state.bundle,
        qra: tac.myQra || "INTEGRANTE",
        ts: state.activatedAt
      });
    }
    if (navigator.onLine === false) {
      sendSosAprsFallback(state.bundle);
    }

    if (!isDiscreetMode() && navigator.vibrate) {
      try { navigator.vibrate([250, 100, 250]); } catch (_) {}
    }
    renderSelfActiveBanner();
    return state.bundle;
  }

  function deactivate() {
    var tac = (global.AzTac && global.AzTac.tac) || {};
    state.active = false;
    state.bundle = null;
    tac.emergencyActive = false;

    if (typeof global.azUpdateSelfStatusBadge === "function") {
      global.azUpdateSelfStatusBadge("EM PATRULHA", "#C5A869");
    }
    if (global.AzTac && typeof global.AzTac.broadcastPacket === "function" && tac.roomCode) {
      global.AzTac.broadcastPacket({
        kind: "sos_priority",
        active: false,
        ts: Date.now()
      });
    }
    var banner = document.getElementById("azSosSelfBanner");
    if (banner) banner.style.display = "none";
    if (typeof global.showToast === "function") global.showToast("Modo de Socorro encerrado.");
  }

  function renderSelfActiveBanner() {
    var el = document.getElementById("azSosSelfBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "azSosSelfBanner";
      el.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:99997;width:calc(100% - 24px);max-width:420px;background:#1A0B0B;border:2px solid #D32F2F;border-radius:12px;padding:10px 12px;color:#F5F5F5;font-family:system-ui,sans-serif;display:none;box-shadow:0 12px 32px rgba(0,0,0,0.8);";
      el.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<div><div style="font-size:11px;font-weight:900;color:#EF4444;">MODO DE SOCORRO ATIVO</div>' +
          '<div id="azSosSelfSub" style="font-size:10px;color:#D1D5DB;">Transmitindo pacote completo para a sala</div></div>' +
          '<button type="button" id="azSosDeactivateHoldBtn" style="min-height:38px;padding:0 12px;border-radius:8px;border:1px solid #C5A869;background:#0D0D0D;color:#C5A869;font-size:10.5px;font-weight:900;cursor:pointer;user-select:none;">Segure 2s Encerrar</button>' +
        '</div>';
      document.body.appendChild(el);
      var holdBtn = document.getElementById("azSosDeactivateHoldBtn");
      var holdTmr = null;
      var startHold = function () {
        holdBtn.textContent = "Segurando...";
        holdTmr = setTimeout(function () {
          holdBtn.textContent = "Segure 2s Encerrar";
          deactivate();
        }, 2000);
      };
      var cancelHold = function () {
        clearTimeout(holdTmr);
        holdBtn.textContent = "Segure 2s Encerrar";
      };
      holdBtn.addEventListener("pointerdown", startHold);
      holdBtn.addEventListener("pointerup", cancelHold);
      holdBtn.addEventListener("pointerleave", cancelHold);
      holdBtn.addEventListener("pointercancel", cancelHold);
    }
    var sub = document.getElementById("azSosSelfSub");
    if (sub && state.bundle) {
      sub.textContent = "Origem: " + state.origin + " • " + state.bundle.qth;
    }
    el.style.display = state.active ? "block" : "none";
  }

  function playCivilDefensePulse() {
    try {
      if (navigator.vibrate) navigator.vibrate([800, 200, 800, 200, 1200]);
    } catch (_) {}
    try {
      var Ctx = global.AudioContext || global.webkitAudioContext;
      if (Ctx) {
        var ctx = state.audioCtx || new Ctx();
        state.audioCtx = ctx;
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(780, ctx.currentTime);
        osc.frequency.setValueAtTime(980, ctx.currentTime + 0.18);
        gain.gain.value = 0.16;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        setTimeout(function () { try { osc.stop(); } catch (_) {} }, 380);
      }
    } catch (_) {}
  }

  function fireMaxPriorityNotification(qra, bundle) {
    var body = (qra || "Integrante") + " em MODO DE SOCORRO (" + (bundle.origin || "SOS") + ") • " + (bundle.qth || "QTH");
    try {
      var nativePlug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (nativePlug && typeof nativePlug.showSosPriorityAlert === "function") {
        nativePlug.showSosPriorityAlert({ title: "MODO DE SOCORRO ATIVO", body: body });
      }
    } catch (_) {}
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then(function (reg) {
            if (reg && typeof reg.showNotification === "function") {
              reg.showNotification("MODO DE SOCORRO ATIVO", {
                body: body,
                tag: "az-sos-priority",
                renotify: true,
                requireInteraction: true,
                vibrate: [800, 200, 800, 200, 1200]
              });
            }
          }).catch(function () {});
        } else {
          new Notification("MODO DE SOCORRO ATIVO", { body: body, tag: "az-sos-priority" });
        }
      }
    } catch (_) {}
  }

  function stopCivilDefenseLoop() {
    if (state.alarmLoopTimer) {
      clearInterval(state.alarmLoopTimer);
      state.alarmLoopTimer = null;
    }
    try {
      var nativePlug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (nativePlug && typeof nativePlug.cancelSosPriorityAlert === "function") {
        nativePlug.cancelSosPriorityAlert();
      }
    } catch (_) {}
    var rec = document.getElementById("azSosReceiverBanner");
    if (rec) rec.style.display = "none";
  }

  function showReceiverSosBanner(qra, uid, bundle) {
    var el = document.getElementById("azSosReceiverBanner");
    if (!el) {
      el = document.createElement("div");
      el.id = "azSosReceiverBanner";
      el.style.cssText = "position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:99999;width:calc(100% - 20px);max-width:440px;background:#1A0909;border:2px solid #D32F2F;border-radius:14px;padding:12px 14px;color:#FFFFFF;font-family:system-ui,sans-serif;display:none;box-shadow:0 14px 40px rgba(0,0,0,0.85);";
      el.innerHTML =
        '<div id="azSosRecTitle" style="font-size:12px;font-weight:900;color:#EF4444;letter-spacing:0.5px;">MODO DE SOCORRO ATIVO</div>' +
        '<div id="azSosRecBody" style="font-size:11px;color:#F5F5F5;margin-top:4px;line-height:1.4;"></div>' +
        '<div style="display:flex;gap:8px;margin-top:10px;">' +
          '<button type="button" id="azSosRecRouteBtn" style="flex:1;min-height:40px;border-radius:8px;border:1px solid #C5A869;background:#0D0D0D;color:#C5A869;font-size:11px;font-weight:900;cursor:pointer;">ROTA ATÉ INTEGRANTE</button>' +
          '<button type="button" id="azSosRecAckBtn" style="flex:1;min-height:40px;border-radius:8px;border:1px solid #D32F2F;background:#B71C1C;color:#FFFFFF;font-size:11px;font-weight:900;cursor:pointer;">CIENTE — SILENCIAR</button>' +
        '</div>';
      document.body.appendChild(el);
      document.getElementById("azSosRecAckBtn").onclick = function () {
        state.ackPendingUids = {};
        stopCivilDefenseLoop();
      };
    }
    var titleEl = document.getElementById("azSosRecTitle");
    var bodyEl = document.getElementById("azSosRecBody");
    var routeBtn = document.getElementById("azSosRecRouteBtn");
    if (titleEl) titleEl.textContent = "MODO DE SOCORRO ATIVO — " + (qra || "INTEGRANTE");
    if (bodyEl) {
      var vitTxt = (bundle.fc !== null || bundle.spo2 !== null)
        ? ("FC " + (bundle.fc !== null ? bundle.fc : "--") + " • SpO2 " + (bundle.spo2 !== null ? bundle.spo2 + "%" : "--"))
        : "Sem relógio";
      bodyEl.textContent = "Origem: " + (bundle.origin || "SOS") + " • QTH: " + (bundle.qth || "--") + " • Bat: " + (bundle.batteryPct !== null ? bundle.batteryPct + "%" : "--") + " • " + vitTxt;
    }
    if (routeBtn) {
      routeBtn.onclick = function () {
        var tac = (global.AzTac && global.AzTac.tac) || {};
        var mate = tac.teammates && tac.teammates[uid];
        if (mate && global.AzTac && typeof global.AzTac.openMateInspector === "function") {
          global.AzTac.openMateInspector(mate);
        }
        if (bundle && Number.isFinite(Number(bundle.lat)) && Number.isFinite(Number(bundle.lng)) && typeof global.startAzimuteRouteTo === "function") {
          global.startAzimuteRouteTo(Number(bundle.lat), Number(bundle.lng), qra || "SOS");
        }
      };
    }
    el.style.display = "block";

    if (!state.alarmLoopTimer) {
      playCivilDefensePulse();
      state.alarmLoopTimer = setInterval(playCivilDefensePulse, 3600);
    }
  }

  function handleIncomingPacket(pkt) {
    if (!pkt || pkt.kind !== "sos_priority") return false;
    var tac = (global.AzTac && global.AzTac.tac) || {};
    var mate = tac.teammates && tac.teammates[pkt.uid];
    if (pkt.active) {
      var bundle = pkt.bundle || { origin: pkt.origin || "SOS", qth: "QTH-NI", ts: pkt.ts || Date.now() };
      if (mate) {
        mate.emergency = true;
        mate.sosBundle = bundle;
        mate.sosOrigin = bundle.origin || "SOS";
        mate.sosTs = bundle.ts || Date.now();
        mate.status = "MODO DE SOCORRO ATIVO";
        if (tac.maps && global.AzTac.renderMateOnMap) {
          tac.maps.forEach(function (mp) { global.AzTac.renderMateOnMap(mate, mp); });
        }
      }
      state.ackPendingUids[pkt.uid] = bundle;
      showReceiverSosBanner(pkt.qra || (mate && mate.qra), pkt.uid, bundle);
      fireMaxPriorityNotification(pkt.qra || (mate && mate.qra), bundle);
    } else {
      if (mate) {
        mate.emergency = false;
        mate.sosBundle = null;
        mate.status = "EM PATRULHA";
        if (tac.maps && global.AzTac.renderMateOnMap) {
          tac.maps.forEach(function (mp) { global.AzTac.renderMateOnMap(mate, mp); });
        }
      }
      delete state.ackPendingUids[pkt.uid];
      if (Object.keys(state.ackPendingUids).length === 0) stopCivilDefenseLoop();
    }
    if (global.AzTac && typeof global.AzTac.renderOnlineMembersList === "function") {
      global.AzTac.renderOnlineMembersList();
    }
    if (tac.selectedMateUid === pkt.uid && global.AzTac && typeof global.AzTac.renderMateInspectorContent === "function") {
      global.AzTac.renderMateInspectorContent();
    }
    return true;
  }

  function bindHoldButton(btnEl, onActivate) {
    if (!btnEl || btnEl._azSosBound) return;
    btnEl._azSosBound = true;
    var tmr = null;
    var start = function () {
      btnEl.dataset.prevText = btnEl.textContent;
      btnEl.textContent = "Segurando (2s)...";
      tmr = setTimeout(function () {
        btnEl.textContent = btnEl.dataset.prevText || "SOCORRO";
        if (typeof onActivate === "function") onActivate();
        else activate("MANUAL");
      }, 2200);
    };
    var cancel = function () {
      clearTimeout(tmr);
      if (btnEl.dataset.prevText) btnEl.textContent = btnEl.dataset.prevText;
    };
    btnEl.addEventListener("pointerdown", start);
    btnEl.addEventListener("pointerup", cancel);
    btnEl.addEventListener("pointerleave", cancel);
    btnEl.addEventListener("pointercancel", cancel);
  }

  global.AzSosPriority = {
    activate: activate,
    schedulePreSos: schedulePreSos,
    cancelPreSos: cancelPreSos,
    deactivate: deactivate,
    isActive: function () { return state.active; },
    isDiscreetMode: isDiscreetMode,
    setDiscreetMode: setDiscreetMode,
    collectSosBundle: collectSosBundle,
    handleIncomingPacket: handleIncomingPacket,
    bindHoldButton: bindHoldButton
  };
})(window);
