/* ==========================================================================
   AZIMUTE — www/js/modules/safety/remote-device.js
   Seguranca & Rastreio Remoto do Aparelho via MQTT privado:
   - Topico dedicado: azimute/device/<num_policia>/remote (+ /remote_ack)
   - Comandos: locate, alarm/stop_alarm (ignora silencioso no APK), flash/stop_flash, wipe (exige senha)
   - Registro automatico da ultima coordenada conhecida + abertura no Mapa
   ========================================================================== */
(function initAzRemoteSecurity(global) {
  "use strict";

  const LAST_POS_KEY = "az_remote_last_known_pos_v1";
  const REMOTE_CFG_KEY = "az_remote_security_cfg_v1";
  const CMD_LOG_KEY = "az_remote_cmd_log_v1";
  const WEB_APP_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/";

  function getWebAppUrl() {
    try {
      const cap = global.Capacitor;
      const isNative = Boolean(cap && (typeof cap.isNativePlatform === "function" ? cap.isNativePlatform() : cap.isNative));
      const loc = global.location;
      if (!isNative && loc && /^https?:$/i.test(loc.protocol || "")) {
        const host = String(loc.hostname || "").toLowerCase();
        if (host && host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]" && host !== "0.0.0.0") {
          return String(loc.origin || WEB_APP_URL);
        }
      }
    } catch (_) {}
    return WEB_APP_URL;
  }

  let mqttClient = null;
  let activePol = "";
  let posTimer = 0;
  let pendingLocateWaiter = null;
  let alarmCtx = null;
  let alarmOscTimer = 0;
  let flashTimer = 0;
  let flashRemaining = 0;
  let uiBound = false;

  function normPol(raw) {
    if (global.AzAuth && typeof global.AzAuth.normPoliceNumber === "function") {
      return global.AzAuth.normPoliceNumber(raw);
    }
    return String(raw || "").replace(/[^0-9A-Za-z_-]/g, "").trim();
  }

  function getSession() {
    try {
      return (global.AzAuth && typeof global.AzAuth.getCurrentSession === "function")
        ? global.AzAuth.getCurrentSession()
        : null;
    } catch (_) {
      return null;
    }
  }

  function getCommandTopic(policeNumber) {
    const pol = normPol(policeNumber);
    return pol ? ("azimute/device/" + pol + "/remote") : "";
  }

  function getAckTopic(policeNumber) {
    const pol = normPol(policeNumber);
    return pol ? ("azimute/device/" + pol + "/remote_ack") : "";
  }

  function readCfg() {
    const def = { enabled: true, targetPol: "" };
    try {
      const raw = global.localStorage ? global.localStorage.getItem(REMOTE_CFG_KEY) : "";
      if (!raw) return def;
      return Object.assign(def, JSON.parse(raw) || {});
    } catch (_) {
      return def;
    }
  }

  function saveCfg(next) {
    const merged = Object.assign(readCfg(), next || {});
    try {
      if (global.localStorage) global.localStorage.setItem(REMOTE_CFG_KEY, JSON.stringify(merged));
    } catch (_) {}
    return merged;
  }

  function getLastKnownPosition() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(LAST_POS_KEY) : "";
      if (raw) {
        const p = JSON.parse(raw);
        if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
          return {
            lat: Number(p.lat),
            lng: Number(p.lng),
            accuracy: Number(p.accuracy || 0),
            source: String(p.source || "cache"),
            deviceRole: String(p.deviceRole || "colete"),
            updatedAt: Number(p.updatedAt || Date.now())
          };
        }
      }
    } catch (_) {}
    const tacPos = global.AzTac && global.AzTac.tac && global.AzTac.tac.myPos;
    if (tacPos && Number.isFinite(Number(tacPos.lat)) && Number.isFinite(Number(tacPos.lng))) {
      return {
        lat: Number(tacPos.lat),
        lng: Number(tacPos.lng),
        accuracy: Number(tacPos.acc || 0),
        source: "gps-live",
        deviceRole: getSelfDeviceRole(),
        updatedAt: Date.now()
      };
    }
    return null;
  }

  function getSelfDeviceRole() {
    try {
      if (global.AzOperatorAccount && typeof global.AzOperatorAccount.getDeviceRole === "function") {
        return global.AzOperatorAccount.getDeviceRole();
      }
    } catch (_) {}
    const s = getSession();
    return (s && s.deviceRole) || "colete";
  }

  function recordLocalPosition(lat, lng, accuracy, source, deviceRole) {
    const la = Number(lat);
    const ln = Number(lng);
    if (!Number.isFinite(la) || !Number.isFinite(ln) || (la === 0 && ln === 0)) return null;
    const rec = {
      lat: la,
      lng: ln,
      accuracy: Number(accuracy || 0),
      source: String(source || "gps"),
      deviceRole: String(deviceRole || getSelfDeviceRole()),
      updatedAt: Date.now()
    };
    try {
      if (global.localStorage) global.localStorage.setItem(LAST_POS_KEY, JSON.stringify(rec));
    } catch (_) {}
    syncRemoteStatusUi();
    return rec;
  }

  function pushCmdLog(entry) {
    try {
      const list = global.localStorage ? JSON.parse(global.localStorage.getItem(CMD_LOG_KEY) || "[]") : [];
      const arr = Array.isArray(list) ? list : [];
      arr.unshift(Object.assign({ ts: Date.now() }, entry));
      if (arr.length > 15) arr.length = 15;
      if (global.localStorage) global.localStorage.setItem(CMD_LOG_KEY, JSON.stringify(arr));
    } catch (_) {}
    syncRemoteStatusUi();
  }

  function listCmdLog() {
    try {
      const list = global.localStorage ? JSON.parse(global.localStorage.getItem(CMD_LOG_KEY) || "[]") : [];
      return Array.isArray(list) ? list : [];
    } catch (_) {
      return [];
    }
  }

  function getNativePlugin() {
    return global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative
      ? global.Capacitor.Plugins.AzimuteNative
      : null;
  }

  function stopFindAlarm() {
    if (alarmOscTimer) { clearInterval(alarmOscTimer); alarmOscTimer = 0; }
    if (alarmCtx) {
      try { alarmCtx.close(); } catch (_) {}
      alarmCtx = null;
    }
    const nat = getNativePlugin();
    if (nat && typeof nat.stopFindDeviceAlarm === "function") {
      try { nat.stopFindDeviceAlarm().catch(function () {}); } catch (_) {}
    }
    const ban = global.document ? global.document.getElementById("azRemoteAlarmBanner") : null;
    if (ban && ban.parentNode) ban.parentNode.removeChild(ban);
  }

  function startFindAlarm() {
    stopFindAlarm();
    const nat = getNativePlugin();
    if (nat && typeof nat.playFindDeviceAlarm === "function") {
      try { nat.playFindDeviceAlarm({ durationMs: 30000 }).catch(function () {}); } catch (_) {}
    }
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (AC) {
        alarmCtx = new AC();
        if (alarmCtx.state === "suspended") alarmCtx.resume().catch(function () {});
        let hi = true;
        const pulse = function () {
          if (!alarmCtx) return;
          try {
            const osc = alarmCtx.createOscillator();
            const g = alarmCtx.createGain();
            osc.type = "sawtooth";
            osc.frequency.setValueAtTime(hi ? 1420 : 940, alarmCtx.currentTime);
            g.gain.setValueAtTime(0.95, alarmCtx.currentTime);
            g.gain.exponentialRampToValueAtTime(0.02, alarmCtx.currentTime + 0.34);
            osc.connect(g);
            g.connect(alarmCtx.destination);
            osc.start();
            osc.stop(alarmCtx.currentTime + 0.35);
            hi = !hi;
          } catch (_) {}
        };
        pulse();
        alarmOscTimer = setInterval(pulse, 380);
      }
    } catch (_) {}
    if (global.document && global.document.body) {
      const div = global.document.createElement("div");
      div.id = "azRemoteAlarmBanner";
      div.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:100190;background:#7F1D1D;border:2px solid #F59E0B;color:#FFFFFF;padding:12px 16px;border-radius:12px;display:flex;align-items:center;gap:12px;box-shadow:0 12px 32px rgba(0,0,0,0.65);font-size:12px;font-weight:800;";
      div.innerHTML = `<span>ALARME REMOTO DE SEGURANCA ATIVO</span><button type="button" id="azRemoteStopAlarmBtn" style="background:#FFFFFF;color:#7F1D1D;border:none;border-radius:8px;padding:6px 12px;font-weight:900;cursor:pointer;">PARAR ALARME</button>`;
      global.document.body.appendChild(div);
      const stopBtn = div.querySelector("#azRemoteStopAlarmBtn");
      if (stopBtn) stopBtn.addEventListener("click", stopFindAlarm);
    }
    if (typeof global.showToast === "function") global.showToast("Alarme sonoro remoto acionado no aparelho.", 5000);
    return true;
  }

  function stopFlashStrobe() {
    if (flashTimer) { clearInterval(flashTimer); flashTimer = 0; }
    flashRemaining = 0;
    const nat = getNativePlugin();
    if (nat && typeof nat.setTorch === "function") {
      try { nat.setTorch({ on: false }).catch(function () {}); } catch (_) {}
    }
    const ov = global.document ? global.document.getElementById("azRemoteStrobeOverlay") : null;
    if (ov && ov.parentNode) ov.parentNode.removeChild(ov);
  }

  function startFlashStrobe() {
    stopFlashStrobe();
    const nat = getNativePlugin();
    let ov = null;
    if (global.document && global.document.body) {
      ov = global.document.createElement("div");
      ov.id = "azRemoteStrobeOverlay";
      ov.style.cssText = "position:fixed;inset:0;z-index:100180;pointer-events:auto;background:rgba(255,255,255,0.88);display:flex;align-items:center;justify-content:center;";
      ov.innerHTML = `<button type="button" id="azRemoteStopFlashBtn" style="background:#09090B;color:#FFFFFF;border:2px solid #C5A869;border-radius:10px;padding:12px 18px;font-size:13px;font-weight:900;cursor:pointer;">PARAR LANTERNA</button>`;
      global.document.body.appendChild(ov);
      const sb = ov.querySelector("#azRemoteStopFlashBtn");
      if (sb) sb.addEventListener("click", stopFlashStrobe);
    }
    let lit = true;
    flashRemaining = 14;
    const step = function () {
      if (flashRemaining <= 0) {
        stopFlashStrobe();
        return;
      }
      flashRemaining--;
      if (nat && typeof nat.setTorch === "function") {
        try { nat.setTorch({ on: lit }).catch(function () {}); } catch (_) {}
      }
      if (ov) {
        ov.style.background = lit ? "rgba(255,255,255,0.9)" : "rgba(9,9,11,0.35)";
      }
      lit = !lit;
    };
    step();
    flashTimer = setInterval(step, 420);
    if (typeof global.showToast === "function") global.showToast("Lanterna / sinal luminoso remoto acionado.", 4000);
    return true;
  }

  async function performAzimuteLocalWipe() {
    stopFindAlarm();
    stopFlashStrobe();
    try {
      if (global.localStorage) {
        const keys = [];
        for (let i = 0; i < global.localStorage.length; i++) keys.push(global.localStorage.key(i));
        keys.forEach(function (k) {
          if (k) global.localStorage.removeItem(k);
        });
      }
      if (global.sessionStorage) global.sessionStorage.clear();
    } catch (_) {}
    try {
      if (global.caches && typeof global.caches.keys === "function") {
        const names = await global.caches.keys();
        await Promise.all(names.map(function (n) { return global.caches.delete(n); }));
      }
    } catch (_) {}
    try {
      if (global.indexedDB && typeof global.indexedDB.deleteDatabase === "function") {
        ["az_idb", "azimute_offline_db", "sim_logs"].forEach(function (dbName) {
          try { global.indexedDB.deleteDatabase(dbName); } catch (_) {}
        });
      }
    } catch (_) {}
    if (global.AzAuth && typeof global.AzAuth.logout === "function") {
      try { global.AzAuth.logout(); } catch (_) {}
    }
    if (typeof global.showToast === "function") global.showToast("Dados locais do AZIMUTE apagados remotamente.", 6000);
    return true;
  }

  function findUserRecord(targetPol) {
    const pol = normPol(targetPol);
    if (!pol || !global.AzAuth || typeof global.AzAuth.getRegisteredUsers !== "function") return null;
    const raw = global.AzAuth.getRegisteredUsers("ALL");
    if (Array.isArray(raw)) {
      return raw.find(function (u) { return u && normPol(u.policeNumber) === pol; }) || null;
    }
    return (raw && raw[pol]) || null;
  }

  async function verifyWipeAuthHash(targetPol, authHash) {
    if (!authHash || typeof authHash !== "string") return false;
    const rec = findUserRecord(targetPol);
    if (!rec || !rec.passwordHash) return false;
    return rec.passwordHash === authHash;
  }

  function resolveCurrentGpsSnapshot() {
    return new Promise(function (resolve) {
      const fallback = getLastKnownPosition();
      const geo = global.navigator && global.navigator.geolocation;
      if (!geo || typeof geo.getCurrentPosition !== "function") {
        resolve(fallback);
        return;
      }
      let settled = false;
      const done = function (val) {
        if (settled) return;
        settled = true;
        resolve(val || fallback);
      };
      const timer = setTimeout(function () { done(fallback); }, 3500);
      try {
        geo.getCurrentPosition(
          function (pos) {
            clearTimeout(timer);
            const c = pos && pos.coords;
            if (c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude)) {
              done(recordLocalPosition(c.latitude, c.longitude, c.accuracy || 0, "gps-remote", getSelfDeviceRole()));
            } else {
              done(fallback);
            }
          },
          function () { clearTimeout(timer); done(fallback); },
          { enableHighAccuracy: true, timeout: 3000, maximumAge: 15000 }
        );
      } catch (_) {
        clearTimeout(timer);
        done(fallback);
      }
    });
  }

  async function handleIncomingRemotePayload(topic, rawPayload) {
    let pkt = rawPayload;
    if (typeof rawPayload === "string") {
      try { pkt = JSON.parse(rawPayload); } catch (_) { return { ok: false, error: "JSON invalido" }; }
    }
    if (!pkt || typeof pkt !== "object") return { ok: false, error: "Pacote vazio" };

    const sess = getSession();
    const selfPol = normPol((sess && sess.policeNumber) || activePol);
    const ackTopic = getAckTopic(pkt.targetPol || selfPol);

    // Resposta (ACK) vinda de outro aparelho monitorado
    if (String(topic || "").endsWith("/remote_ack") || pkt.isAck) {
      if (pkt.action === "locate" && Number.isFinite(Number(pkt.lat)) && Number.isFinite(Number(pkt.lng))) {
        const rec = recordLocalPosition(pkt.lat, pkt.lng, pkt.accuracy || 0, "remote-mqtt", pkt.deviceRole || "aparelho");
        pushCmdLog({ action: "locate_ack", targetPol: pkt.targetPol, status: "ok", lat: pkt.lat, lng: pkt.lng });
        if (pendingLocateWaiter && (!pendingLocateWaiter.cmdId || pendingLocateWaiter.cmdId === pkt.cmdId)) {
          clearTimeout(pendingLocateWaiter.timer);
          pendingLocateWaiter.resolve({ ok: true, pos: rec });
          pendingLocateWaiter = null;
        }
      } else {
        pushCmdLog({ action: String(pkt.action || "ack") + "_ack", targetPol: pkt.targetPol, status: pkt.status || "ok" });
        if (pkt.action === "locate" && pendingLocateWaiter && (!pendingLocateWaiter.cmdId || pendingLocateWaiter.cmdId === pkt.cmdId)) {
          clearTimeout(pendingLocateWaiter.timer);
          pendingLocateWaiter.resolve({ ok: false, error: "Aparelho respondeu sem sinal GPS (" + (pkt.status || "sem_gps") + ")." });
          pendingLocateWaiter = null;
        }
      }
      return { ok: true, kind: "ack", pkt: pkt };
    }

    const targetPol = normPol(pkt.targetPol);
    if (selfPol && targetPol && targetPol !== selfPol) {
      return { ok: false, ignored: true };
    }

    const action = String(pkt.action || "").trim().toLowerCase();
    const senderDevice = String(pkt.senderDeviceId || "");
    const myDevId = (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function")
      ? global.AzTransport.getPersistentDeviceUid()
      : "";
    if (pkt.ignoreSameDevice !== false && senderDevice && myDevId && senderDevice === myDevId && !pkt.allowLoopback) {
      return { ok: false, ignored: true };
    }

    const publishAck = function (extra) {
      if (mqttClient && ackTopic) {
        try {
          mqttClient.publish(ackTopic, JSON.stringify(Object.assign({
            isAck: true,
            cmdId: pkt.cmdId || "",
            action: action,
            targetPol: targetPol || selfPol,
            deviceRole: getSelfDeviceRole(),
            ts: Date.now()
          }, extra || {})));
        } catch (_) {}
      }
    };

    if (action === "locate") {
      const snap = await resolveCurrentGpsSnapshot();
      pushCmdLog({ action: "locate_rx", targetPol: targetPol || selfPol, status: snap ? "ok" : "sem_gps" });
      if (snap) {
        publishAck({ status: "ok", lat: snap.lat, lng: snap.lng, accuracy: snap.accuracy });
        return { ok: true, action: "locate", pos: snap };
      }
      publishAck({ status: "no_gps" });
      return { ok: true, action: "locate", pos: null };
    }

    if (action === "alarm") {
      startFindAlarm();
      pushCmdLog({ action: "alarm_rx", targetPol: targetPol || selfPol, status: "ativo" });
      publishAck({ status: "active" });
      return { ok: true, action: "alarm" };
    }

    if (action === "stop_alarm") {
      stopFindAlarm();
      pushCmdLog({ action: "stop_alarm_rx", targetPol: targetPol || selfPol, status: "parado" });
      publishAck({ status: "stopped" });
      return { ok: true, action: "stop_alarm" };
    }

    if (action === "flash") {
      startFlashStrobe();
      pushCmdLog({ action: "flash_rx", targetPol: targetPol || selfPol, status: "ativo" });
      publishAck({ status: "strobing" });
      return { ok: true, action: "flash" };
    }

    if (action === "stop_flash") {
      stopFlashStrobe();
      publishAck({ status: "stopped" });
      return { ok: true, action: "stop_flash" };
    }

    if (action === "wipe") {
      const valid = await verifyWipeAuthHash(targetPol || selfPol, pkt.authHash);
      if (!valid) {
        pushCmdLog({ action: "wipe_rejected", targetPol: targetPol || selfPol, status: "senha_invalida" });
        publishAck({ status: "rejected_auth" });
        return { ok: false, error: "Autenticacao invalida para formatacao remota." };
      }
      pushCmdLog({ action: "wipe_ok", targetPol: targetPol || selfPol, status: "apagado" });
      publishAck({ status: "wiped" });
      await performAzimuteLocalWipe();
      return { ok: true, action: "wipe", wiped: true };
    }

    return { ok: false, error: "Comando desconhecido" };
  }

  async function sendRemoteCommand(action, opts) {
    const o = opts || {};
    const sess = getSession();
    const targetPol = normPol(o.policeNumber || readCfg().targetPol || (sess && sess.policeNumber));
    if (!targetPol) return { ok: false, error: "Informe o Numero de Policia do aparelho alvo." };
    const cleanAction = String(action || "").trim().toLowerCase();
    if (!cleanAction) return { ok: false, error: "Acao invalida." };

    let authHash = "";
    if (cleanAction === "wipe") {
      const pwd = String(o.password || "").trim();
      if (!pwd) return { ok: false, error: "Informe a senha para apagar os dados do AZIMUTE." };
      if (!global.AzAuth || typeof global.AzAuth.hashOperatorPassword !== "function") {
        return { ok: false, error: "Modulo de autenticacao indisponivel." };
      }
      authHash = await global.AzAuth.hashOperatorPassword(targetPol, pwd);
      const rec = findUserRecord(targetPol);
      if (rec && rec.passwordHash && rec.passwordHash !== authHash) {
        return { ok: false, error: "Senha nao confere para o cadastro informado." };
      }
    }

    ensureRemoteClientConnected(targetPol);
    const topic = getCommandTopic(targetPol);
    const devUid = (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function")
      ? global.AzTransport.getPersistentDeviceUid()
      : "web";
    const packet = {
      cmdId: "rem_" + Date.now().toString(36),
      action: cleanAction,
      targetPol: targetPol,
      senderPol: normPol(sess && sess.policeNumber),
      senderDeviceId: devUid,
      authHash: authHash,
      ignoreSameDevice: o.allowSelfTest ? false : true,
      allowLoopback: Boolean(o.allowSelfTest),
      ts: Date.now()
    };

    let published = false;
    if (mqttClient && typeof mqttClient.publish === "function" && mqttClient.isConnected()) {
      published = mqttClient.publish(topic, JSON.stringify(packet));
    }
    pushCmdLog({
      action: "tx_" + cleanAction,
      targetPol: targetPol,
      status: published ? "enviado_mqtt" : "falha_sem_mqtt"
    });
    if (o.allowSelfTest) {
      await handleIncomingRemotePayload(topic, packet);
      return { ok: true, topic: topic, published: true, packet: packet };
    }
    if (!published) {
      return { ok: false, published: false, error: "Sem conexão MQTT ativa. Verifique a rede para enviar o comando.", packet: packet };
    }
    return { ok: true, topic: topic, published: true, packet: packet };
  }

  function syncNativeRemoteSecurityConfig(pol) {
    const nat = getNativePlugin();
    if (!nat || typeof nat.setRemoteSecurityConfig !== "function") return;
    const cleanPol = normPol(pol);
    if (!cleanPol) return;
    let passHash = "";
    try {
      const rec = findUserRecord(cleanPol);
      if (rec && rec.passwordHash) passHash = String(rec.passwordHash);
    } catch (_) {}
    try {
      nat.setRemoteSecurityConfig({ policeNumber: cleanPol, passwordHash: passHash }).catch(function () {});
    } catch (_) {}
  }

  function ensureRemoteClientConnected(watchPolOverride) {
    const sess = getSession();
    const pol = normPol((sess && sess.policeNumber) || watchPolOverride || readCfg().targetPol);
    if (sess && sess.policeNumber) syncNativeRemoteSecurityConfig(sess.policeNumber);
    if (!pol || !global.AzTransport || typeof global.AzTransport.createMqttClient !== "function") return false;
    const topics = Array.from(new Set([
      getCommandTopic(pol),
      getAckTopic(pol),
      watchPolOverride ? getAckTopic(watchPolOverride) : ""
    ].filter(Boolean)));
    if (mqttClient && activePol === pol) {
      if (!mqttClient.isConnected()) mqttClient.connect();
      return true;
    }
    if (mqttClient && typeof mqttClient.dispose === "function") {
      mqttClient.dispose();
      mqttClient = null;
    }
    activePol = pol;
    mqttClient = global.AzTransport.createMqttClient({
      clientIdPrefix: "az_rem_" + pol.slice(-6),
      getTopics: function () { return topics; },
      onPublish: function (topic, payloadText) {
        handleIncomingRemotePayload(topic, payloadText).catch(function () {});
      },
      reconnectDelayMs: 7000
    });
    mqttClient.connect();
    return true;
  }

  function openLastKnownOnMap() {
    const pos = getLastKnownPosition();
    if (!pos) {
      if (typeof global.showToast === "function") global.showToast("Nenhuma coordenada registrada para rastreio.");
      return false;
    }
    if (typeof global.showView === "function") global.showView("gps");
    setTimeout(function () {
      const m = global.azGeoMap || global.AzGeoMap || (global.AzMapCore && typeof global.AzMapCore.getMap === "function" ? global.AzMapCore.getMap() : null) || (global.AzTac && global.AzTac.map);
      if (m && typeof m.flyTo === "function") {
        try { m.resize(); } catch (_) {}
        m.flyTo({ center: [pos.lng, pos.lat], zoom: 17.5, essential: true });
        if (typeof global.showToast === "function") {
          global.showToast(`Última posição: ${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)}`);
        }
      } else if (typeof global.showToast === "function") {
        global.showToast("Mapa ainda não inicializado. Tente novamente na aba Mapa.");
      }
    }, 180);
    return true;
  }

  function copyOrShareWebAppLink(mode) {
    const targetUrl = getWebAppUrl();
    if (mode === "share" && global.navigator && typeof global.navigator.share === "function") {
      global.navigator.share({
        title: "AZIMUTE Web & Rastreio",
        text: "Acesse sua conta AZIMUTE pelo navegador para rastreio, grupo e planejamento:",
        url: targetUrl
      }).catch(function () {});
      return true;
    }
    try {
      if (global.navigator && global.navigator.clipboard && typeof global.navigator.clipboard.writeText === "function") {
        global.navigator.clipboard.writeText(targetUrl).catch(function () {});
      }
    } catch (_) {}
    if (typeof global.showToast === "function") global.showToast("Link Web copiado: " + targetUrl);
    return true;
  }

  function syncRemoteStatusUi() {
    const doc = global.document;
    if (!doc) return;
    const webLinkEl = doc.getElementById("azCfgWebAppLink");
    if (webLinkEl) {
      const targetUrl = getWebAppUrl();
      webLinkEl.href = targetUrl;
      webLinkEl.textContent = targetUrl;
    }
    const sess = getSession();
    const pol = normPol((sess && sess.policeNumber) || readCfg().targetPol);
    const topicEl = doc.getElementById("azRemoteTopicBadge");
    if (topicEl) topicEl.textContent = pol ? getCommandTopic(pol) : "Aguardando login";
    const tgtInp = doc.getElementById("azRemoteTargetPolInput");
    if (tgtInp && !tgtInp.value && pol) tgtInp.value = pol;
    const pos = getLastKnownPosition();
    const posEl = doc.getElementById("azRemoteLastCoordText");
    if (posEl) {
      if (pos) {
        const dt = new Date(pos.updatedAt || Date.now()).toLocaleString("pt-BR");
        posEl.textContent = `${pos.lat.toFixed(5)}, ${pos.lng.toFixed(5)} (±${Math.round(pos.accuracy || 0)}m • ${dt})`;
      } else {
        posEl.textContent = "Aguardando sinal GPS / telemetria remota";
      }
    }
    const logEl = doc.getElementById("azRemoteCmdLogList");
    if (logEl) {
      const logs = listCmdLog();
      logEl.innerHTML = logs.slice(0, 5).map(function (it) {
        const hh = new Date(it.ts || Date.now()).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        return `<div style="font-size:10.5px;color:#D4D4D8;">[${hh}] ${String(it.action || "").toUpperCase()} (${it.targetPol || "--"}): <b>${it.status || "ok"}</b></div>`;
      }).join("") || `<div style="font-size:10.5px;color:#71717A;">Nenhum comando remoto disparado recentemente.</div>`;
    }
  }

  function bindUi() {
    if (uiBound || !global.document) return;
    uiBound = true;
    const doc = global.document;

    // Captura passiva das ultimas coordenadas do operador
    if (!posTimer) {
      posTimer = global.setInterval(function () {
        const sess = getSession();
        const sessPol = normPol(sess && sess.policeNumber);
        if (sessPol && sessPol !== activePol) {
          ensureRemoteClientConnected(sessPol);
        }
        const p = global.AzTac && global.AzTac.tac && global.AzTac.tac.myPos;
        if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
          recordLocalPosition(p.lat, p.lng, p.acc || 0, "gps-tac", getSelfDeviceRole());
        }
      }, 20000);
      if (posTimer && typeof posTimer.unref === "function") {
        try { posTimer.unref(); } catch (_) {}
      }
    }

    ensureRemoteClientConnected();
    syncRemoteStatusUi();

    doc.addEventListener("click", function (ev) {
      const t = ev.target && ev.target.closest ? ev.target.closest("button") : ev.target;
      if (!t || !t.id) return;
      const tgtPol = (doc.getElementById("azRemoteTargetPolInput")?.value || "").trim();
      if (t.id === "azRemoteLocateBtn") {
        saveCfg({ targetPol: normPol(tgtPol) });
        if (typeof global.showToast === "function") global.showToast("Consultando aparelho via MQTT...");
        sendRemoteCommand("locate", { policeNumber: tgtPol }).then(function (r) {
          if (!r.ok) {
            if (typeof global.showToast === "function") global.showToast(r.error);
            return;
          }
          if (pendingLocateWaiter) {
            clearTimeout(pendingLocateWaiter.timer);
          }
          new Promise(function (resolve) {
            const timer = setTimeout(function () {
              pendingLocateWaiter = null;
              resolve({ ok: false, error: "Sem resposta do aparelho (offline ou fora de alcance)." });
            }, 10000);
            pendingLocateWaiter = { cmdId: r.packet && r.packet.cmdId, timer: timer, resolve: resolve };
          }).then(function (ackRes) {
            if (typeof global.showToast === "function") {
              global.showToast(ackRes.ok
                ? ("Aparelho localizado: " + ackRes.pos.lat.toFixed(5) + ", " + ackRes.pos.lng.toFixed(5))
                : ackRes.error);
            }
          });
        });
      } else if (t.id === "azRemoteOpenMapBtn") {
        openLastKnownOnMap();
      } else if (t.id === "azRemoteAlarmBtn") {
        saveCfg({ targetPol: normPol(tgtPol) });
        sendRemoteCommand("alarm", { policeNumber: tgtPol, allowSelfTest: Boolean(ev.shiftKey) }).then(function (r) {
          if (!r.ok && typeof global.showToast === "function") global.showToast(r.error);
          else if (typeof global.showToast === "function") global.showToast("Comando de alarme maximo enviado.");
        });
      } else if (t.id === "azRemoteStopAlarmBtnTop") {
        stopFindAlarm();
        sendRemoteCommand("stop_alarm", { policeNumber: tgtPol }).catch(function () {});
      } else if (t.id === "azRemoteFlashBtn") {
        saveCfg({ targetPol: normPol(tgtPol) });
        sendRemoteCommand("flash", { policeNumber: tgtPol, allowSelfTest: Boolean(ev.shiftKey) }).then(function (r) {
          if (!r.ok && typeof global.showToast === "function") global.showToast(r.error);
          else if (typeof global.showToast === "function") global.showToast("Comando piscar lanterna enviado.");
        });
      } else if (t.id === "azRemoteWipeBtn") {
        const pwdInp = doc.getElementById("azRemoteWipePassInput");
        const pwd = pwdInp ? pwdInp.value : "";
        sendRemoteCommand("wipe", { policeNumber: tgtPol, password: pwd }).then(function (r) {
          if (typeof global.showToast === "function") {
            global.showToast(r.ok ? "Ordem remota de formatacao enviada com verificacao de senha." : r.error);
          }
          if (r.ok && pwdInp) pwdInp.value = "";
        });
      } else if (t.id === "azCfgCopyWebLinkBtn") {
        copyOrShareWebAppLink("copy");
      } else if (t.id === "azCfgShareWebLinkBtn") {
        copyOrShareWebAppLink("share");
      }
    });
  }

  global.AzRemoteSecurity = {
    WEB_APP_URL: WEB_APP_URL,
    getWebAppUrl: getWebAppUrl,
    LAST_POS_KEY: LAST_POS_KEY,
    getCommandTopic: getCommandTopic,
    getAckTopic: getAckTopic,
    getLastKnownPosition: getLastKnownPosition,
    recordLocalPosition: recordLocalPosition,
    sendRemoteCommand: sendRemoteCommand,
    handleIncomingRemotePayload: handleIncomingRemotePayload,
    ensureRemoteClientConnected: ensureRemoteClientConnected,
    startFindAlarm: startFindAlarm,
    stopFindAlarm: stopFindAlarm,
    startFlashStrobe: startFlashStrobe,
    stopFlashStrobe: stopFlashStrobe,
    performAzimuteLocalWipe: performAzimuteLocalWipe,
    openLastKnownOnMap: openLastKnownOnMap,
    syncRemoteStatusUi: syncRemoteStatusUi,
    bindUi: bindUi
  };

  if (global.document) {
    if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(typeof window !== "undefined" ? window : globalThis);
