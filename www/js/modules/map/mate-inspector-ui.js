(function (global) {
  "use strict";

  function formatTelHref(phone) {
    var clean = String(phone || "").replace(/[^\d+]/g, "");
    return clean.length >= 3 ? ("tel:" + clean) : "";
  }

  function getSignalVisuals(mate, isLocalOffline) {
    var m = mate || {};
    var ageSec = Math.max(0, Math.round((Date.now() - (m.ts || Date.now())) / 1000));
    if (isLocalOffline) {
      return { color: "#EF4444", opacity: "0.15", speed: "0s", offline: true, localOffline: true, ageSec: ageSec, label: "SEM SINAL (SEU APARELHO SEM REDE / MODO AVIÃO)" };
    }
    if (m.offline || m.enlaceFailed || ageSec >= 90) {
      return {
        color: "#EF4444",
        opacity: "0.15",
        speed: "0s",
        offline: true,
        localOffline: false,
        ageSec: ageSec,
        label: m.enlaceFailed ? "SEM SINAL (OFFLINE • SEM RESPOSTA NO ENLACE)" : "SEM SINAL (OFFLINE • SEM REDE / MODO AVIÃO)"
      };
    }
    if (ageSec < 15) return { color: "#4ADE80", opacity: "0.95", speed: "1.1s", offline: false, localOffline: false, ageSec: ageSec, label: "FORTE (3 ONDAS)" };
    if (ageSec < 45) return { color: "#C5A869", opacity: "0.65", speed: "1.7s", offline: false, localOffline: false, ageSec: ageSec, label: "MÉDIO (2 ONDAS)" };
    return { color: "#F59E0B", opacity: "0.38", speed: "2.4s", offline: false, localOffline: false, ageSec: ageSec, label: "FRACO (1 ONDA)" };
  }

  function levelColor(lv) {
    return lv === "red" ? "#B71C1C" : (lv === "amber" ? "#C5A869" : "#2E7D32");
  }

  function buildDualLayerHtml(mate, escFn) {
    if (!global.AzIntegrityCheck || typeof global.AzIntegrityCheck.evaluateMateLayers !== "function") return "";
    var layersInfo = global.AzIntegrityCheck.evaluateMateLayers(mate);
    if (!layersInfo) return "";
    return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0;">' +
      '<div style="padding:6px 8px;background:#141414;border:1px solid ' + levelColor(layersInfo.link.level) + ';border-radius:7px;">' +
        '<div style="font-size:9px;font-weight:900;color:#C5A869;">ENLACE</div>' +
        '<div style="font-size:10.5px;font-weight:800;color:' + levelColor(layersInfo.link.level) + ';">' + escFn(layersInfo.link.label) + '</div>' +
        '<div style="font-size:9px;color:#9CA3AF;">' + escFn(layersInfo.link.detail) + '</div>' +
      '</div>' +
      '<div style="padding:6px 8px;background:#141414;border:1px solid ' + levelColor(layersInfo.integrity.level) + ';border-radius:7px;">' +
        '<div style="font-size:9px;font-weight:900;color:#C5A869;">INTEGRIDADE</div>' +
        '<div style="font-size:10.5px;font-weight:800;color:' + levelColor(layersInfo.integrity.level) + ';">' + escFn(layersInfo.integrity.label) + '</div>' +
        '<div style="font-size:9px;color:#9CA3AF;">' + escFn(layersInfo.integrity.detail) + '</div>' +
      '</div>' +
    '</div>';
  }

  function buildBioHtml(mate, escFn) {
    var bio = mate && mate.biometrics && typeof mate.biometrics === "object" ? mate.biometrics : null;
    var bioBorderCol = bio && bio.severity === "critico" ? "#B71C1C" : (bio && bio.severity === "atencao" ? "#C5A869" : "#2E7D32");
    var bioFcTxt = bio && Number.isFinite(bio.fc) ? (Math.round(bio.fc) + " bpm") : "--";
    var bioSpTxt = bio && Number.isFinite(bio.spo2) ? (Math.round(bio.spo2) + "%") : "--";
    var bioTmpTxt = bio && Number.isFinite(bio.temp) ? (bio.temp.toFixed(1) + "°C") : "--";
    var bioStTxt = bio && bio.status ? escFn(bio.status) : "Sem sensor";
    return '<div style="margin:6px 0;padding:6px 8px;background:#141414;border:1px solid ' + (bio ? bioBorderCol : "#262629") + ';border-radius:7px;font-size:10.5px;">' +
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;"><strong style="color:#C5A869;">SINAIS VITAIS</strong><span style="color:' + (bio ? bioBorderCol : "#9CA3AF") + ';font-weight:800;">' + bioStTxt + '</span></div>' +
      '<div style="color:#F5F5F5;">FC: <strong>' + bioFcTxt + '</strong> • SpO2: <strong>' + bioSpTxt + '</strong> • Temp: <strong>' + bioTmpTxt + '</strong></div>' +
      (bio && bio.reason && bio.severity !== "normal" ? ('<div style="color:' + bioBorderCol + ';font-size:10px;margin-top:2px;">' + escFn(bio.reason) + '</div>') : "") +
      '</div>';
  }

  function buildSosDetailHtml(mate, escFn) {
    if (!mate || !mate.emergency) return "";
    return '<div style="margin:6px 0;padding:8px;background:#2A0B0B;border:1.5px solid #D32F2F;border-radius:7px;font-size:10.5px;">' +
      '<div style="font-weight:900;color:#EF4444;">MODO DE SOCORRO ATIVO' + (mate.sosOrigin ? (" (" + escFn(mate.sosOrigin) + ")") : "") + '</div>' +
      (mate.sosBundle && mate.sosBundle.qth ? ('<div style="color:#F5F5F5;margin-top:2px;">QTH: ' + escFn(mate.sosBundle.qth) + '</div>') : "") +
      '<button type="button" id="azMateSosRouteBtn" style="margin-top:6px;width:100%;padding:6px;border-radius:6px;border:1px solid #C5A869;background:#0D0D0D;color:#C5A869;font-size:10.5px;font-weight:900;cursor:pointer;">ROTA ATE INTEGRANTE</button>' +
      '</div>';
  }

  function isRoomAdmin(tac) {
    if (tac && (tac.isRoomAdmin || (tac.roomCreatorUid && tac.roomCreatorUid === tac.myId))) return true;
    var crew = tac ? String(tac.myCrewRole || "").toUpperCase() : "";
    if (crew.indexOf("ADMIN") >= 0 || crew.indexOf("COMANDANTE") >= 0) return true;
    try {
      if (global.AzAuth && typeof global.AzAuth.getSession === "function") {
        var sess = global.AzAuth.getSession();
        if (sess && sess.role === "ADMIN") return true;
      }
      var rawSess = global.localStorage ? global.localStorage.getItem("az_auth_session_v1") : null;
      if (rawSess) {
        var parsed = JSON.parse(rawSess);
        if (parsed && parsed.role === "ADMIN") return true;
      }
    } catch (_) {}
    return false;
  }

  function buildRevokeDeviceBtnHtml(mate, roomCode, isAdmin, escFn) {
    if (!isAdmin || !mate || !mate.lastDeviceId) return "";
    var isDevRevoked = Boolean(global.AzCrypto && typeof global.AzCrypto.isDeviceRevoked === "function" && global.AzCrypto.isDeviceRevoked(roomCode, mate.lastDeviceId));
    return '<div style="margin-top:6px;"><button type="button" id="azMateRevokeDeviceBtn" style="width:100%;padding:6px 10px;border-radius:7px;border:1px solid ' + (isDevRevoked ? "#C5A869" : "#B71C1C") + ';background:#141414;color:' + (isDevRevoked ? "#C5A869" : "#FCA5A5") + ';font:800 10px system-ui,sans-serif;cursor:pointer;">' + (isDevRevoked ? "Liberar Aparelho (" + escFn(mate.lastDeviceId) + ")" : "Revogar Aparelho (" + escFn(mate.lastDeviceId) + ")") + '</button></div>';
  }

  global.AzMateInspectorUi = {
    formatTelHref: formatTelHref,
    getSignalVisuals: getSignalVisuals,
    buildDualLayerHtml: buildDualLayerHtml,
    buildBioHtml: buildBioHtml,
    buildSosDetailHtml: buildSosDetailHtml,
    isRoomAdmin: isRoomAdmin,
    buildRevokeDeviceBtnHtml: buildRevokeDeviceBtnHtml
  };
})(window);
