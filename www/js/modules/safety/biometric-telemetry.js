(function () {
  "use strict";

  var CFG_KEY = "az_biometric_cfg_v1";
  var LAST_READ_KEY = "az_biometric_last_v1";

  var state = {
    status: "Desconectado", // Conectado | Reconectando | Desconectado
    source: "none",         // ble | health_connect | none
    deviceName: "",
    batteryPct: null,
    lastPacketTs: 0,
    fc: null,
    spo2: null,
    temp: null,
    severity: "normal",     // normal | atencao | critico
    reason: "",
    patientMode: false,
    fallCountdownTimer: null,
    fallCountdownSec: 0,
    lastBroadcastTs: 0,
    lastSeveritySent: "normal",
    lastImpactTs: 0,
    bleDevice: null,
    bleCharHr: null,
    reconnectTimer: null,
    hcPollTimer: null,
    txTimer: null
  };

  var listeners = new Set();

  function readConfig() {
    try {
      var raw = localStorage.getItem(CFG_KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return {
        restingHr: Number.isFinite(Number(parsed.restingHr)) ? Number(parsed.restingHr) : 70,
        hrAlertLimit: Number.isFinite(Number(parsed.hrAlertLimit)) ? Number(parsed.hrAlertLimit) : 160,
        autoSensorsEnabled: parsed.autoSensorsEnabled !== false
      };
    } catch (_) {
      return { restingHr: 70, hrAlertLimit: 160, autoSensorsEnabled: true };
    }
  }

  function saveConfig(patch) {
    var cur = readConfig();
    var next = Object.assign({}, cur, patch || {});
    next.restingHr = Math.max(35, Math.min(130, Number(next.restingHr) || 70));
    next.hrAlertLimit = Math.max(100, Math.min(220, Number(next.hrAlertLimit) || 160));
    try {
      localStorage.setItem(CFG_KEY, JSON.stringify(next));
    } catch (_) {}
    if (window.AzIdb && typeof window.AzIdb.saveState === "function") {
      window.AzIdb.saveState(CFG_KEY, next, false);
    }
    evaluateBiometrics(false);
    notifyListeners();
    return next;
  }

  function notifyListeners() {
    var snap = getSnapshot();
    listeners.forEach(function (fn) {
      try { fn(snap); } catch (_) {}
    });
  }

  function getSnapshot() {
    var cfg = readConfig();
    return {
      status: state.status,
      source: state.source,
      deviceName: state.deviceName,
      batteryPct: state.batteryPct,
      lastPacketTs: state.lastPacketTs,
      fc: state.fc,
      spo2: state.spo2,
      temp: state.temp,
      severity: state.severity,
      reason: state.reason,
      patientMode: state.patientMode,
      restingHr: cfg.restingHr,
      hrAlertLimit: cfg.hrAlertLimit
    };
  }

  function hasActiveTourniquet() {
    try {
      var raw = localStorage.getItem("az_aph_tourniquets_v2");
      if (!raw) return false;
      var arr = JSON.parse(raw);
      return Array.isArray(arr) && arr.some(function (t) { return t && t.running !== false; });
    } catch (_) {
      return false;
    }
  }

  function getTacState() {
    return (window.AzTactical && (window.AzTactical.tac || window.AzTactical.state)) || {};
  }

  function getCurrentSpeedMs() {
    try {
      var ts = getTacState();
      if (ts && ts.myPos) {
        var sp = Number(ts.myPos.speed);
        if (Number.isFinite(sp) && sp >= 0) return sp;
      }
    } catch (_) {}
    return 0;
  }

  function isUserRunning() {
    try {
      if (window.AzFieldSensors && typeof window.AzFieldSensors.getState === "function") {
        var fs = window.AzFieldSensors.getState();
        if (fs && fs.runningDetected) return true;
      }
    } catch (_) {}
    return getCurrentSpeedMs() >= 2.2;
  }

  function getCurrentQthText() {
    try {
      var locEl = document.getElementById("hudLocationRoad") || document.getElementById("hudUnitArea");
      var txt = locEl ? String(locEl.textContent || "").trim() : "";
      if (txt && txt !== "--") return txt.slice(0, 42);
      var ts = getTacState();
      if (ts && ts.myPos) {
        var p = ts.myPos;
        if (Number.isFinite(p.lat) && Number.isFinite(p.lng)) {
          return p.lat.toFixed(4) + "," + p.lng.toFixed(4);
        }
      }
    } catch (_) {}
    return "QTH-NI";
  }

  function classifyVitals(fc, spo2, temp, cfg, opts) {
    var o = opts || {};
    var resting = (cfg && Number.isFinite(cfg.restingHr)) ? cfg.restingHr : 70;
    var limit = (cfg && Number.isFinite(cfg.hrAlertLimit)) ? cfg.hrAlertLimit : 160;
    var running = Boolean(o.running);
    var activeTq = Boolean(o.activeTq);
    var suddenDropAfterImpact = Boolean(o.suddenDropAfterImpact);

    if (suddenDropAfterImpact) {
      return { severity: "critico", reason: "Perda de sinal apos impacto" };
    }
    if (Number.isFinite(spo2) && spo2 > 0 && spo2 < 90) {
      return { severity: "critico", reason: "SpO2 abaixo de 90%" };
    }
    if (Number.isFinite(fc) && fc >= Math.max(limit + 20, 180) && !running) {
      return { severity: "critico", reason: "FC extrema em repouso" };
    }
    if (Number.isFinite(fc) && fc >= resting + 35 && Number.isFinite(temp) && temp > 0 && temp < 35.5 && activeTq) {
      return { severity: "critico", reason: "Padrao de choque com torniquete ativo" };
    }
    if (Number.isFinite(spo2) && spo2 >= 90 && spo2 <= 94) {
      return { severity: "atencao", reason: "SpO2 entre 90% e 94%" };
    }
    if (Number.isFinite(fc) && fc > limit && !running) {
      return { severity: "atencao", reason: "Taquicardia em repouso" };
    }
    if (Number.isFinite(temp) && temp > 0 && (temp < 35.5 || temp >= 38.5)) {
      return { severity: "atencao", reason: "Temperatura fora da faixa" };
    }
    return { severity: "normal", reason: "Sinais na faixa esperada" };
  }

  function playAlertToneAndVibrate(critical) {
    try {
      if (navigator.vibrate) {
        navigator.vibrate(critical ? [250, 100, 250, 100, 400] : [180, 90, 180]);
      }
    } catch (_) {}
    try {
      var Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) {
        var ctx = new Ctx();
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.value = critical ? 880 : 660;
        gain.gain.value = 0.14;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        setTimeout(function () {
          try { osc.stop(); ctx.close(); } catch (_) {}
        }, critical ? 420 : 220);
      }
    } catch (_) {}
  }

  function showLockscreenNotification(title, body) {
    try {
      if (!("Notification" in window) || Notification.permission !== "granted") return;
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then(function (reg) {
          if (reg && typeof reg.showNotification === "function") {
            reg.showNotification(title, {
              body: body,
              tag: "azimute-biometrics-alert",
              renotify: true,
              requireInteraction: true,
              vibrate: [250, 100, 250]
            });
          }
        }).catch(function () {});
      } else {
        new Notification(title, { body: body, tag: "azimute-biometrics-alert" });
      }
    } catch (_) {}
  }

  function buildAprsAlertString() {
    var fcStr = Number.isFinite(state.fc) ? Math.round(state.fc) : "--";
    var spStr = Number.isFinite(state.spo2) ? Math.round(state.spo2) : "--";
    var tStr = Number.isFinite(state.temp) ? state.temp.toFixed(1) : "--";
    var qth = getCurrentQthText().replace(/\s+/g, "_");
    return "ALR:FC" + fcStr + ",SP" + spStr + ",T" + tStr + ",QTH-" + qth;
  }

  function sendViaAprsFallback(reasonLabel) {
    var aprsComment = buildAprsAlertString();
    var ts = getTacState();
    var pos = (ts && ts.myPos) || {};
    var lat = Number(pos.lat);
    var lng = Number(pos.lng);
    try {
      if (window.AzMeshCodec && typeof window.AzMeshCodec.transmitPacket === "function" && Number.isFinite(lat) && Number.isFinite(lng)) {
        window.AzMeshCodec.transmitPacket({
          eventType: "SOS",
          senderId: (ts && ts.myId) || "OPR",
          qra: (ts && ts.myQra) || "OPR",
          lat: lat,
          lng: lng,
          aprsComment: aprsComment,
          ts: Date.now(),
          ttl: 2
        });
      }
    } catch (_) {}
    try {
      if (window.AzNexos && typeof window.AzNexos.sendAprsComment === "function") {
        window.AzNexos.sendAprsComment(aprsComment, { reason: reasonLabel || state.reason });
      }
    } catch (_) {}
    return aprsComment;
  }

  function broadcastBiometrics(forceNow, isFallAlert) {
    if (state.patientMode) return false;
    var now = Date.now();
    if (!forceNow && now - state.lastBroadcastTs < 18000) return false;

    var tacState = getTacState();
    var hasInternet = navigator.onLine !== false;
    var hasRoom = Boolean(tacState.roomCode) && window.AzTactical && typeof window.AzTactical.broadcastPacket === "function";
    var isCriticalOrAlert = state.severity === "critico" || state.severity === "atencao" || Boolean(isFallAlert);

    if (hasInternet && hasRoom) {
      state.lastBroadcastTs = now;
      state.lastSeveritySent = state.severity;
      try {
        window.AzTactical.broadcastPacket({
          kind: "biometrics",
          id: tacState.myId || "OPR",
          uid: tacState.myId || "OPR",
          qra: tacState.myQra || "INTEGRANTE",
          fc: state.fc,
          spo2: state.spo2,
          temp: state.temp,
          status: state.status,
          severity: state.severity,
          reason: state.reason,
          fallAlert: Boolean(isFallAlert),
          batteryPct: state.batteryPct,
          qth: getCurrentQthText(),
          ts: now
        });
        return true;
      } catch (_) {}
    } else if (!hasInternet && isCriticalOrAlert) {
      // Offline: nao poluir canal de voz com leitura normal; enviar apenas alerta critico/queda via APRS
      if (state.severity === "critico" || isFallAlert || forceNow) {
        state.lastBroadcastTs = now;
        sendViaAprsFallback(state.reason);
        return true;
      }
    }
    return false;
  }

  function syncReadingsToPatientAph() {
    if (!state.patientMode) return;
    var hrEl = document.getElementById("aphTriageHr");
    var spEl = document.getElementById("aphTriageSpo2");
    if (hrEl && Number.isFinite(state.fc)) {
      hrEl.value = String(Math.round(state.fc));
    }
    if (spEl && Number.isFinite(state.spo2)) {
      spEl.value = String(Math.round(state.spo2));
    }
    if (window.AzAphAssist && typeof window.AzAphAssist.evaluateTriage === "function") {
      try { window.AzAphAssist.evaluateTriage(); } catch (_) {}
    }
  }

  function evaluateBiometrics(allowAlertBroadcast) {
    var cfg = readConfig();
    var suddenLoss = state.lastImpactTs > 0 && (Date.now() - state.lastImpactTs < 30000) && state.status !== "Conectado";
    var res = classifyVitals(state.fc, state.spo2, state.temp, cfg, {
      running: isUserRunning(),
      activeTq: hasActiveTourniquet(),
      suddenDropAfterImpact: suddenLoss
    });
    var prevSeverity = state.severity;
    state.severity = res.severity;
    state.reason = res.reason;

    if (state.patientMode) {
      syncReadingsToPatientAph();
      return;
    }

    if (allowAlertBroadcast && (res.severity !== prevSeverity || res.severity === "critico")) {
      if (res.severity === "critico") {
        playAlertToneAndVibrate(true);
        showLockscreenNotification("ALERTA BIOMETRICO CRITICO", res.reason + " (" + getCurrentQthText() + ")");
      } else if (res.severity === "atencao" && prevSeverity === "normal") {
        playAlertToneAndVibrate(false);
      }
      broadcastBiometrics(true, false);
    }
  }

  function updateReadings(patch) {
    if (!patch || typeof patch !== "object") return;
    if (patch.fc !== undefined) state.fc = Number.isFinite(Number(patch.fc)) ? Number(patch.fc) : null;
    if (patch.spo2 !== undefined) state.spo2 = Number.isFinite(Number(patch.spo2)) ? Number(patch.spo2) : null;
    if (patch.temp !== undefined) state.temp = Number.isFinite(Number(patch.temp)) ? Number(patch.temp) : null;
    if (patch.batteryPct !== undefined) state.batteryPct = Number.isFinite(Number(patch.batteryPct)) ? Number(patch.batteryPct) : state.batteryPct;
    state.lastPacketTs = Date.now();
    try {
      localStorage.setItem(LAST_READ_KEY, JSON.stringify({
        fc: state.fc, spo2: state.spo2, temp: state.temp, batteryPct: state.batteryPct, ts: state.lastPacketTs
      }));
    } catch (_) {}
    evaluateBiometrics(true);
    notifyListeners();
  }

  function ensureFallModal() {
    var modal = document.getElementById("azBioFallCancelModal");
    if (modal) return modal;
    modal = document.createElement("div");
    modal.id = "azBioFallCancelModal";
    modal.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,0.82);display:none;align-items:center;justify-content:center;padding:16px;";
    modal.innerHTML =
      '<div style="width:100%;max-width:340px;background:#0D0D0D;border:2px solid #B71C1C;border-radius:14px;padding:16px;color:#F5F5F5;font-family:system-ui,sans-serif;">' +
        '<div style="font-size:13px;font-weight:800;color:#EF4444;letter-spacing:0.6px;">IMPACTO / QUEDA DETECTADA</div>' +
        '<div style="font-size:12px;color:#D1D5DB;margin-top:6px;">Alerta automatico para a sala sera enviado em <strong id="azBioFallSecs" style="color:#C5A869;">15</strong>s se nao houver resposta.</div>' +
        '<button type="button" id="azBioFallCancelBtn" style="margin-top:14px;width:100%;padding:11px;border-radius:9px;border:1px solid #C5A869;background:#1A1A1A;color:#C5A869;font-weight:800;font-size:12px;cursor:pointer;">ESTOU BEM — CANCELAR ALERTA</button>' +
      '</div>';
    document.body.appendChild(modal);
    var cancelBtn = document.getElementById("azBioFallCancelBtn");
    if (cancelBtn) {
      cancelBtn.onclick = function () { cancelFallAlert(); };
    }
    return modal;
  }

  function cancelFallAlert() {
    if (state.fallCountdownTimer) {
      clearInterval(state.fallCountdownTimer);
      state.fallCountdownTimer = null;
    }
    state.fallCountdownSec = 0;
    var modal = document.getElementById("azBioFallCancelModal");
    if (modal) modal.style.display = "none";
  }

  function triggerFallDetection() {
    if (state.patientMode || state.fallCountdownTimer) return;
    state.lastImpactTs = Date.now();
    state.fallCountdownSec = 15;
    var modal = ensureFallModal();
    var secEl = document.getElementById("azBioFallSecs");
    if (secEl) secEl.textContent = String(state.fallCountdownSec);
    modal.style.display = "flex";
    playAlertToneAndVibrate(true);

    state.fallCountdownTimer = setInterval(function () {
      state.fallCountdownSec -= 1;
      if (secEl) secEl.textContent = String(Math.max(0, state.fallCountdownSec));
      if (state.fallCountdownSec <= 0) {
        cancelFallAlert();
        state.severity = "critico";
        state.reason = "Queda severa sem resposta (15s)";
        playAlertToneAndVibrate(true);
        showLockscreenNotification("QUEDA SEM RESPOSTA", "Alerta enviado para a sala em " + getCurrentQthText());
        broadcastBiometrics(true, true);
        notifyListeners();
      }
    }, 1000);
  }

  function parseBleHeartRate(dataView) {
    if (!dataView || dataView.byteLength < 2) return null;
    var flags = dataView.getUint8(0);
    var is16Bit = (flags & 0x01) !== 0;
    return is16Bit && dataView.byteLength >= 3 ? dataView.getUint16(1, true) : dataView.getUint8(1);
  }

  async function connectBle() {
    var nativePlug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
    if (nativePlug && typeof nativePlug.connectBiometricBle === "function") {
      state.source = "native_ble";
      state.status = "Reconectando";
      notifyListeners();
      var res = await nativePlug.connectBiometricBle();
      if (res && res.status) state.status = res.status;
      notifyListeners();
      return getSnapshot();
    }
    if (!navigator.bluetooth || typeof navigator.bluetooth.requestDevice !== "function") {
      throw new Error("Bluetooth Web indisponivel neste navegador");
    }
    state.status = "Reconectando";
    notifyListeners();
    try {
      var device = await navigator.bluetooth.requestDevice({
        filters: [{ services: [0x180D] }],
        optionalServices: [0x180F, 0x1809]
      });
      state.bleDevice = device;
      state.deviceName = device.name || "Relogio BLE";
      device.addEventListener("gattserverdisconnected", function () {
        if (state.source === "ble") {
          state.status = "Reconectando";
          notifyListeners();
          clearTimeout(state.reconnectTimer);
          state.reconnectTimer = setTimeout(function () {
            if (state.bleDevice && state.bleDevice.gatt) {
              state.bleDevice.gatt.connect().then(attachGattServices).catch(function () {
                state.status = "Desconectado";
                evaluateBiometrics(true);
                notifyListeners();
              });
            }
          }, 4000);
        }
      });
      var server = await device.gatt.connect();
      await attachGattServices(server);
      return getSnapshot();
    } catch (err) {
      state.status = "Desconectado";
      notifyListeners();
      throw err;
    }
  }

  async function attachGattServices(server) {
    var hrService = await server.getPrimaryService(0x180D);
    var hrChar = await hrService.getCharacteristic(0x2A37);
    state.bleCharHr = hrChar;
    hrChar.addEventListener("characteristicvaluechanged", function (ev) {
      var bpm = parseBleHeartRate(ev.target.value);
      if (Number.isFinite(bpm) && bpm > 0) {
        updateReadings({ fc: bpm });
      }
    });
    await hrChar.startNotifications();
    state.source = "ble";
    state.status = "Conectado";

    try {
      var batService = await server.getPrimaryService(0x180F);
      var batChar = await batService.getCharacteristic(0x2A19);
      var batVal = await batChar.readValue();
      if (batVal && batVal.byteLength >= 1) {
        state.batteryPct = batVal.getUint8(0);
      }
    } catch (_) {}

    notifyListeners();
  }

  async function pollHealthConnectBridge() {
    try {
      var hc = (window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.HealthConnect)
        || (window.AzNexos && window.AzNexos.healthConnect);
      if (!hc || typeof hc.readLatestVitals !== "function") return false;
      var data = await hc.readLatestVitals();
      if (!data) return false;
      state.source = "health_connect";
      state.status = "Conectado";
      state.deviceName = data.deviceName || "Health Connect";
      updateReadings({
        fc: data.fc,
        spo2: data.spo2,
        temp: data.temp,
        batteryPct: data.batteryPct
      });
      if (data.fallDetected) triggerFallDetection();
      return true;
    } catch (_) {
      return false;
    }
  }

  function disconnectDevice() {
    clearTimeout(state.reconnectTimer);
    var nativePlug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
    if (state.source === "native_ble" && nativePlug && typeof nativePlug.disconnectBiometricBle === "function") {
      try { nativePlug.disconnectBiometricBle(); } catch (_) {}
    }
    try {
      if (state.bleDevice && state.bleDevice.gatt && state.bleDevice.gatt.connected) {
        state.bleDevice.gatt.disconnect();
      }
    } catch (_) {}
    state.bleDevice = null;
    state.bleCharHr = null;
    state.source = "none";
    state.status = "Desconectado";
    notifyListeners();
  }

  function setPatientMode(enabled) {
    state.patientMode = Boolean(enabled);
    if (state.patientMode) {
      cancelFallAlert();
      syncReadingsToPatientAph();
    }
    notifyListeners();
    return state.patientMode;
  }

  function handleIncomingBiometrics(pkt) {
    if (!pkt || !pkt.uid) return null;
    var cfg = readConfig();
    var res = classifyVitals(Number(pkt.fc), Number(pkt.spo2), Number(pkt.temp), cfg, {});
    var sev = pkt.severity || res.severity;
    if (sev === "critico" || pkt.fallAlert) {
      playAlertToneAndVibrate(true);
      showLockscreenNotification(
        "ALERTA DA SALA: " + String(pkt.qra || "INTEGRANTE"),
        (pkt.reason || res.reason || "Sinais vitais criticos") + (pkt.qth ? " — " + pkt.qth : "")
      );
    }
    return {
      fc: Number.isFinite(Number(pkt.fc)) ? Number(pkt.fc) : null,
      spo2: Number.isFinite(Number(pkt.spo2)) ? Number(pkt.spo2) : null,
      temp: Number.isFinite(Number(pkt.temp)) ? Number(pkt.temp) : null,
      status: pkt.status || "Conectado",
      severity: sev,
      reason: pkt.reason || res.reason || "",
      batteryPct: pkt.batteryPct,
      ts: pkt.ts || Date.now()
    };
  }

  function init() {
    try {
      var saved = localStorage.getItem(LAST_READ_KEY);
      if (saved) {
        var parsed = JSON.parse(saved);
        if (parsed && typeof parsed === "object") {
          state.fc = Number.isFinite(Number(parsed.fc)) ? Number(parsed.fc) : null;
          state.spo2 = Number.isFinite(Number(parsed.spo2)) ? Number(parsed.spo2) : null;
          state.temp = Number.isFinite(Number(parsed.temp)) ? Number(parsed.temp) : null;
          state.batteryPct = Number.isFinite(Number(parsed.batteryPct)) ? Number(parsed.batteryPct) : null;
          state.lastPacketTs = Number(parsed.ts) || 0;
        }
      }
    } catch (_) {}

    if (!state.txTimer) {
      state.txTimer = setInterval(function () {
        if (state.status === "Conectado" && !state.patientMode) {
          broadcastBiometrics(false, false);
        }
      }, 20000);
    }
    if (!state.hcPollTimer) {
      state.hcPollTimer = setInterval(function () {
        if (state.source === "health_connect" || state.source === "none") {
          pollHealthConnectBridge();
        }
      }, 15000);
    }
    var nativePlug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
    if (nativePlug && typeof nativePlug.addListener === "function" && !window._azNativeBioListenerBound) {
      window._azNativeBioListenerBound = true;
      nativePlug.addListener("azBiometricReading", function (data) {
        if (!data) return;
        state.source = "native_ble";
        if (data.status) state.status = data.status;
        if (data.deviceName) state.deviceName = data.deviceName;
        if (Number.isFinite(Number(data.fc)) || Number.isFinite(Number(data.batteryPct))) {
          updateReadings({ fc: data.fc, batteryPct: data.batteryPct });
        } else {
          notifyListeners();
        }
      });
    }
    if (window.DeviceMotionEvent && !window._azBioMotionAttached) {
      window._azBioMotionAttached = true;
      window.addEventListener("devicemotion", function (ev) {
        var acc = ev.accelerationIncludingGravity || ev.acceleration;
        if (!acc) return;
        var mag = Math.sqrt((acc.x || 0) * (acc.x || 0) + (acc.y || 0) * (acc.y || 0) + (acc.z || 0) * (acc.z || 0));
        if (mag > 28 && state.status === "Conectado" && !state.patientMode) {
          triggerFallDetection();
        }
      });
    }
  }

  window.AzBiometrics = {
    init: init,
    getSnapshot: getSnapshot,
    getConfig: readConfig,
    saveConfig: saveConfig,
    connectBle: connectBle,
    disconnectDevice: disconnectDevice,
    pollHealthConnectBridge: pollHealthConnectBridge,
    updateReadings: updateReadings,
    setPatientMode: setPatientMode,
    triggerFallDetection: triggerFallDetection,
    cancelFallAlert: cancelFallAlert,
    sendViaAprsFallback: sendViaAprsFallback,
    handleIncomingBiometrics: handleIncomingBiometrics,
    subscribe: function (fn) {
      if (typeof fn !== "function") return function () {};
      listeners.add(fn);
      return function () { listeners.delete(fn); };
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
