(function (global) {
  "use strict";

  var CFG_KEY = "az_integrity_cfg_v1";
  var LAST_OK_KEY = "az_integrity_last_ok_v1";
  var CHECK_TIMEOUT_MS = 75000;

  var state = {
    pendingOutbound: {}, // pingId -> { targetUid, sentAt, timer, status }
    activePrompt: null,  // { pingId, fromUid, fromQra, reason, ts }
    lastCleanCheckTs: 0,
    lastSelfOkTs: 0,
    autoTimer: null
  };

  function readConfig() {
    try {
      var raw = localStorage.getItem(CFG_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      var mins = Number(parsed.intervalMin);
      return {
        intervalMin: (mins === 15 || mins === 30 || mins === 60) ? mins : 30,
        autoEnabled: parsed.autoEnabled === true
      };
    } catch (_) {
      return { intervalMin: 30, autoEnabled: false };
    }
  }

  function saveConfig(patch) {
    var next = Object.assign({}, readConfig(), patch || {});
    try { localStorage.setItem(CFG_KEY, JSON.stringify(next)); } catch (_) {}
    restartAutoTimer();
    return next;
  }

  function getMyQthText() {
    try {
      var st = document.getElementById("hudCurrentStreet");
      var sub = document.getElementById("hudCurrentSuburb");
      var txt = [st ? st.textContent.trim() : "", sub ? sub.textContent.trim() : ""].filter(Boolean).join(" - ");
      if (txt && !/Sincronizando|Aguardando/i.test(txt)) return txt.slice(0, 48);
      var tac = (global.AzTac && global.AzTac.tac) || {};
      if (tac.myPos && Number.isFinite(tac.myPos.lat)) {
        return Number(tac.myPos.lat).toFixed(4) + "," + Number(tac.myPos.lng).toFixed(4);
      }
    } catch (_) {}
    return "QTH-NI";
  }

  function formatAgo(ts) {
    if (!ts) return "Sem registro";
    var sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
    if (sec < 60) return sec + "s";
    var min = Math.floor(sec / 60);
    if (min < 60) return min + "m";
    return Math.floor(min / 60) + "h" + (min % 60) + "m";
  }

  function evaluateMateLayers(mate) {
    var now = Date.now();
    var ageSec = Math.max(0, Math.round((now - (mate.ts || now)) / 1000));
    var hasGps = Number.isFinite(Number(mate.lat)) && Number.isFinite(Number(mate.lng));
    var bat = typeof mate.batteryPct === "number" ? mate.batteryPct : null;
    var transport = mate._viaRadioAprsK1 ? "APRS/Rádio" : (ageSec >= 90 ? "Offline" : "4G/MQTT");

    // Camada 1: Saúde do Link (Técnico)
    var linkLevel = "green";
    var linkLabel = "Link OK";
    if (ageSec >= 90 || !hasGps || mate.enlaceFailed) {
      linkLevel = "red";
      linkLabel = ageSec >= 90 ? "Sem sinal (" + ageSec + "s)" : "Falha no link";
    } else if (ageSec >= 35 || (bat !== null && bat <= 15)) {
      linkLevel = "amber";
      linkLabel = (bat !== null && bat <= 15) ? ("Bateria " + bat + "%") : ("Latência (" + ageSec + "s)");
    }
    var linkDetail = transport + " • " + (hasGps ? "GPS OK" : "Sem GPS") + (bat !== null ? (" • Bat " + bat + "%") : "") + " • " + ageSec + "s";

    // Camada 2: Saúde do Integrante (Humano)
    var bio = mate.biometrics && typeof mate.biometrics === "object" ? mate.biometrics : null;
    var bioSummary = bio
      ? ("FC " + (Number.isFinite(bio.fc) ? Math.round(bio.fc) : "--") + " • SpO2 " + (Number.isFinite(bio.spo2) ? Math.round(bio.spo2) + "%" : "--") + " • " + (Number.isFinite(bio.temp) ? bio.temp.toFixed(1) + "°C" : "--"))
      : "Sem relógio";

    var intLevel = "green";
    var intLabel = "Confirmado";
    if (mate.emergency || mate.integrityStatus === "NO_ACK" || mate.integrityStatus === "NEED_SUPPORT" || (bio && bio.severity === "critico")) {
      intLevel = "red";
      intLabel = mate.emergency
        ? "SOCORRO ATIVO"
        : (mate.integrityStatus === "NEED_SUPPORT" ? "PEDIU APOIO" : (mate.integrityStatus === "NO_ACK" ? "SEM RESPOSTA — VERIFICAR" : "Sinal crítico"));
    } else if (mate.integrityStatus === "PENDING" || (bio && bio.severity === "atencao")) {
      intLevel = "amber";
      intLabel = mate.integrityStatus === "PENDING" ? "Sinal OK / Aguardando resposta" : "Atenção biométrica";
    } else if (mate.lastIntegrityOkTs) {
      intLabel = "OK há " + formatAgo(mate.lastIntegrityOkTs);
    } else {
      intLabel = "Aguardando ciclo";
    }

    return {
      link: { level: linkLevel, label: linkLabel, detail: linkDetail },
      integrity: { level: intLevel, label: intLabel, detail: bioSummary }
    };
  }

  function levelColor(level) {
    if (level === "red") return "#B71C1C";
    if (level === "amber") return "#C5A869";
    return "#2E7D32";
  }

  function notifyLockscreen(title, body) {
    try {
      if (navigator.vibrate) navigator.vibrate([220, 100, 220]);
    } catch (_) {}
    try {
      if ("Notification" in window && Notification.permission === "granted") {
        if (navigator.serviceWorker && navigator.serviceWorker.ready) {
          navigator.serviceWorker.ready.then(function (reg) {
            if (reg && typeof reg.showNotification === "function") {
              reg.showNotification(title, { body: body, tag: "az-integrity-check", renotify: true, requireInteraction: true, vibrate: [220, 100, 220] });
            }
          }).catch(function () {});
        } else {
          new Notification(title, { body: body, tag: "az-integrity-check" });
        }
      }
    } catch (_) {}
  }

  function ensurePromptModal() {
    var modal = document.getElementById("azIntegrityPromptModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "azIntegrityPromptModal";
    modal.style.cssText = "position:fixed;inset:0;z-index:var(--az-z-modal-high,100095);background:rgba(0,0,0,0.85);display:none;align-items:flex-end;justify-content:center;padding:14px 14px calc(max(var(--az-bnav-h,68px),68px) + var(--az-safe-bottom,0px) + 18px) 14px;";
    modal.innerHTML =
      '<div style="width:100%;max-width:420px;max-height:82dvh;overflow-y:auto;background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;padding:16px;color:#F5F5F5;font-family:system-ui,sans-serif;box-shadow:0 16px 40px rgba(0,0,0,0.75);">' +
        '<div style="font-size:12px;font-weight:900;color:#C5A869;letter-spacing:0.6px;">CHECAGEM DE INTEGRIDADE</div>' +
        '<div id="azIntegrityPromptTitle" style="font-size:15px;font-weight:800;color:#FFFFFF;margin-top:4px;">Checagem de integridade — Confirmar status?</div>' +
        '<div id="azIntegrityPromptSub" style="font-size:12px;color:#D1D5DB;margin-top:4px;"></div>' +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">' +
          '<button type="button" id="azIntegrityBtnOk" style="width:100%;min-height:48px;border-radius:10px;border:1px solid #2E7D32;background:#142817;color:#4ADE80;font-size:13px;font-weight:900;cursor:pointer;">OK — ESTOU BEM</button>' +
          '<button type="button" id="azIntegrityBtnHelp" style="width:100%;min-height:48px;border-radius:10px;border:1px solid #B71C1C;background:#2A1111;color:#FCA5A5;font-size:13px;font-weight:900;cursor:pointer;">PRECISO DE APOIO</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    document.getElementById("azIntegrityBtnOk").onclick = function () { respondPrompt("ok"); };
    document.getElementById("azIntegrityBtnHelp").onclick = function () { respondPrompt("need_support"); };
    return modal;
  }

  function showIntegrityPrompt(reason, pingMeta) {
    state.activePrompt = pingMeta || { pingId: "auto_" + Date.now(), reason: reason || "Ciclo periódico" };
    var modal = ensurePromptModal();
    var sub = document.getElementById("azIntegrityPromptSub");
    if (sub) sub.textContent = reason ? ("Motivo: " + reason) : "Confirme sua condição atual com um toque.";
    modal.style.display = "flex";
    notifyLockscreen("Checagem de integridade", "Checagem de integridade — Confirmar status?");
  }

  function respondPrompt(status) {
    var modal = document.getElementById("azIntegrityPromptModal");
    if (modal) modal.style.display = "none";
    var meta = state.activePrompt || {};
    state.activePrompt = null;
    var now = Date.now();
    if (status === "ok") {
      state.lastSelfOkTs = now;
      try { localStorage.setItem(LAST_OK_KEY, String(now)); } catch (_) {}
    }
    var bio = (global.AzBiometrics && typeof global.AzBiometrics.getSnapshot === "function") ? global.AzBiometrics.getSnapshot() : {};
    var tac = (global.AzTac && global.AzTac.tac) || {};
    if (global.AzTac && typeof global.AzTac.broadcastPacket === "function" && tac.roomCode) {
      global.AzTac.broadcastPacket({
        kind: "integrity_ack",
        pingId: meta.pingId || ("self_" + now),
        targetUid: meta.fromUid || null,
        status: status, // ok | need_support
        fc: bio.fc || null,
        spo2: bio.spo2 || null,
        temp: bio.temp || null,
        qth: getMyQthText(),
        ts: now
      });
    }
    if (status === "need_support" && global.AzSosPriority && typeof global.AzSosPriority.activate === "function") {
      global.AzSosPriority.activate("CHECAGEM_APOIO");
    }
  }

  function sendNoAckAprs(mate) {
    if (!global.AzMeshCodec || typeof global.AzMeshCodec.transmitPacket !== "function") return;
    var bio = mate && mate.biometrics ? mate.biometrics : {};
    var fcTxt = Number.isFinite(bio.fc) ? Math.round(bio.fc) : "--";
    var qthTxt = (mate && mate.lat && mate.lng) ? (Number(mate.lat).toFixed(4) + "," + Number(mate.lng).toFixed(4)) : "NI";
    var comment = "CHK:NO_ACK,QTH-" + qthTxt + ",FC" + fcTxt;
    try {
      global.AzMeshCodec.transmitPacket({
        eventType: "SOS",
        senderId: (mate && mate.uid) || "OPR",
        qra: (mate && mate.qra) || "OPR",
        lat: Number(mate && mate.lat) || 0,
        lng: Number(mate && mate.lng) || 0,
        aprsComment: comment,
        ts: Date.now(),
        ttl: 2
      });
    } catch (_) {}
  }

  function requestCheck(targetUid) {
    var tac = (global.AzTac && global.AzTac.tac) || {};
    if (!tac.roomCode || !global.AzTac || typeof global.AzTac.broadcastPacket !== "function") {
      if (typeof global.showToast === "function") global.showToast("Entre em uma sala para solicitar checagem.");
      return null;
    }
    var pingId = "ichk_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6);
    var targets = targetUid ? [tac.teammates[targetUid]].filter(Boolean) : Object.values(tac.teammates || {});
    if (!targets.length) {
      if (typeof global.showToast === "function") global.showToast("Nenhum integrante online na sala.");
      return null;
    }
    targets.forEach(function (m) {
      m.integrityStatus = "PENDING";
      m.integrityCheckSentAt = Date.now();
    });
    if (global.AzTac.renderOnlineMembersList) global.AzTac.renderOnlineMembersList();
    if (global.AzTac.renderMateInspectorContent) global.AzTac.renderMateInspectorContent();

    global.AzTac.broadcastPacket({
      kind: "integrity_ping",
      pingId: pingId,
      targetUid: targetUid || null,
      fromQra: tac.myQra || "INTEGRANTE",
      ts: Date.now()
    });

    var timer = setTimeout(function () {
      var entry = state.pendingOutbound[pingId];
      if (!entry) return;
      delete state.pendingOutbound[pingId];
      var anyNoAck = false;
      entry.uids.forEach(function (uid) {
        var m = tac.teammates && tac.teammates[uid];
        if (!m) return;
        if (m.integrityStatus === "PENDING") {
          m.integrityStatus = "NO_ACK";
          anyNoAck = true;
          if (navigator.onLine === false) sendNoAckAprs(m);
        }
      });
      if (anyNoAck) {
        notifyLockscreen("SEM RESPOSTA — VERIFICAR", "Integrante não respondeu à checagem de integridade.");
        if (global.AzTac.renderOnlineMembersList) global.AzTac.renderOnlineMembersList();
        if (global.AzTac.renderMateInspectorContent) global.AzTac.renderMateInspectorContent();
      }
    }, CHECK_TIMEOUT_MS);

    state.pendingOutbound[pingId] = {
      uids: targets.map(function (m) { return m.uid; }),
      sentAt: Date.now(),
      timer: timer
    };
    if (typeof global.showToast === "function") global.showToast("Checagem enviada. Aguardando resposta...");
    return pingId;
  }

  function handleIncomingPacket(pkt) {
    if (!pkt || !pkt.kind) return false;
    var tac = (global.AzTac && global.AzTac.tac) || {};
    if (pkt.kind === "integrity_ping") {
      if (pkt.targetUid && pkt.targetUid !== tac.myId) return true;
      showIntegrityPrompt("Solicitado por " + (pkt.fromQra || "Sala"), {
        pingId: pkt.pingId,
        fromUid: pkt.uid,
        fromQra: pkt.fromQra
      });
      return true;
    }
    if (pkt.kind === "integrity_ack") {
      var mate = tac.teammates && tac.teammates[pkt.uid];
      if (mate) {
        mate.ts = Date.now();
        mate.offline = false;
        mate.integrityStatus = pkt.status === "need_support" ? "NEED_SUPPORT" : "OK";
        if (pkt.status === "ok") mate.lastIntegrityOkTs = Date.now();
        if (Number.isFinite(Number(pkt.fc)) || Number.isFinite(Number(pkt.spo2))) {
          mate.biometrics = Object.assign({}, mate.biometrics || {}, {
            fc: Number.isFinite(Number(pkt.fc)) ? Number(pkt.fc) : (mate.biometrics && mate.biometrics.fc),
            spo2: Number.isFinite(Number(pkt.spo2)) ? Number(pkt.spo2) : (mate.biometrics && mate.biometrics.spo2),
            temp: Number.isFinite(Number(pkt.temp)) ? Number(pkt.temp) : (mate.biometrics && mate.biometrics.temp),
            ts: Date.now()
          });
        }
        if (pkt.status === "need_support") {
          notifyLockscreen("PEDIDO DE APOIO", (mate.qra || "Integrante") + " respondeu PRECISO DE APOIO em " + (pkt.qth || "QTH"));
        }
        if (global.AzTac.renderOnlineMembersList) global.AzTac.renderOnlineMembersList();
        if (global.AzTac.renderMateInspectorContent) global.AzTac.renderMateInspectorContent();
      }
      return true;
    }
    return false;
  }

  function runAutoCycle() {
    var cfg = readConfig();
    if (!cfg.autoEnabled) return;
    var bio = (global.AzBiometrics && typeof global.AzBiometrics.getSnapshot === "function") ? global.AzBiometrics.getSnapshot() : {};
    var anomaly = (bio.severity === "atencao" || bio.severity === "critico");
    var elapsedSinceOk = Date.now() - (state.lastSelfOkTs || state.lastCleanCheckTs || 0);
    var cycleMs = cfg.intervalMin * 60000;

    // Checagem silenciosa primeiro: se nao ha anomalia e ainda dentro da janela, registra checagem limpa
    if (!anomaly && elapsedSinceOk < cycleMs) {
      state.lastCleanCheckTs = Date.now();
      return;
    }
    if (!state.activePrompt) {
      showIntegrityPrompt(anomaly ? (bio.reason || "Anomalia biométrica detectada") : ("Ciclo automático (" + cfg.intervalMin + " min)"), null);
    }
  }

  function restartAutoTimer() {
    if (state.autoTimer) clearInterval(state.autoTimer);
    state.autoTimer = setInterval(runAutoCycle, 60000);
  }

  function init() {
    try {
      state.lastSelfOkTs = Number(localStorage.getItem(LAST_OK_KEY)) || Date.now();
    } catch (_) {
      state.lastSelfOkTs = Date.now();
    }
    state.lastCleanCheckTs = Date.now();
    restartAutoTimer();
  }

  global.AzIntegrityCheck = {
    init: init,
    getConfig: readConfig,
    saveConfig: saveConfig,
    evaluateMateLayers: evaluateMateLayers,
    levelColor: levelColor,
    requestCheck: requestCheck,
    showIntegrityPrompt: showIntegrityPrompt,
    handleIncomingPacket: handleIncomingPacket
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})(window);
