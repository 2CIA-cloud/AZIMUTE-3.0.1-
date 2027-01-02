/* ==========================================================================
   AZIMUTE — www/js/modules/safety/auth-access.js
   Autenticacao SHA-256, Cadastro com Cartao de Saude, Autorizacao via MQTT Retained
   (QoS 1), Redefinicao de Senha via PIN e Painel Admin de Gestao de Efetivo.
   ========================================================================== */
(function (global) {
  "use strict";

  if (global.AzAuth && global.AzAuth.__initialized) return;

  const REGISTRY_KEY = "az_auth_registry_v1";
  const SESSION_KEY = "az_auth_session_v1";
  const MASTER_PIN_HASH_KEY = "az_auth_master_hash_v1";
  const REAUTH_HOURS_KEY = "az_auth_reauth_hours_v1";
  // Hash criptografico do PIN inicial do Comando (personalizavel pelos Administradores)
  const DEFAULT_MASTER_PIN_SHA256 = "977e30cc29bfa7813ec938b5bad54d72e9f11169ccc34095d0524fba92cb1acd";
  const SYS_TOPIC_USERS = "azimute/sys/users/";
  const SYS_TOPIC_AUTH = "azimute/sys/auth/";
  const SYS_TOPIC_STATS = "azimute/sys/stats/";

  const doc = global.document || null;
  let sysMqttClient = null;
  let usageTicker = null;
  let adminFilter = "PENDENTE";
  let listenersBound = false;
  const syncWaiters = new Map();

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normPoliceNumber(val) {
    return String(val || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 24);
  }

  function normBlood(val) {
    const clean = String(val || "").trim().toUpperCase();
    const valid = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
    return valid.includes(clean) ? clean : "Não informado";
  }

  function formatTelHref(phone) {
    const clean = String(phone || "").replace(/[^\d+]/g, "");
    return clean.length >= 3 ? ("tel:" + clean) : "";
  }

  function formatTimeShort(ts) {
    try {
      const d = new Date(ts || Date.now());
      return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    } catch (_) {
      return "--:--";
    }
  }

  function readStorageJson(key, fallback) {
    try {
      const raw = global.localStorage && global.localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeStorageJson(key, val) {
    try {
      if (global.localStorage) global.localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (_) {
      return false;
    }
  }

  function readRegistry() {
    const raw = readStorageJson(REGISTRY_KEY, {});
    if (!raw || typeof raw !== "object") return {};
    return raw;
  }

  function writeRegistry(reg) {
    return writeStorageJson(REGISTRY_KEY, reg || {});
  }

  function readSession() {
    const raw = readStorageJson(SESSION_KEY, null);
    if (!raw || typeof raw !== "object" || !raw.policeNumber) return null;
    return raw;
  }

  function writeSession(sess) {
    if (!sess) {
      try {
        if (global.localStorage) {
          global.localStorage.removeItem(SESSION_KEY);
          global.localStorage.removeItem("azimute_auth");
        }
      } catch (_) {}
      return;
    }
    writeStorageJson(SESSION_KEY, sess);
    try {
      if (global.localStorage && (sess.status === "AUTORIZADO" || sess.role === "ADMIN")) {
        global.localStorage.setItem("azimute_auth", "authenticated");
      }
    } catch (_) {}
  }

  function getDeviceId() {
    if (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function") {
      return global.AzTransport.getPersistentDeviceUid();
    }
    try {
      const k = "az_device_uid_v1";
      const cur = global.localStorage && global.localStorage.getItem(k);
      if (cur) return cur;
      const g = "dev" + Math.floor(100000 + Math.random() * 899999);
      if (global.localStorage) global.localStorage.setItem(k, g);
      return g;
    } catch (_) {
      return "dev_local";
    }
  }

  async function sha256HexAsync(text) {
    const raw = String(text == null ? "" : text);
    const cryptoObj = global.crypto || (typeof window !== "undefined" ? window.crypto : null);
    if (cryptoObj && cryptoObj.subtle && typeof TextEncoder !== "undefined") {
      try {
        const bytes = new TextEncoder().encode(raw);
        const dig = await cryptoObj.subtle.digest("SHA-256", bytes);
        const arr = new Uint8Array(dig);
        let hex = "";
        for (let i = 0; i < arr.length; i++) hex += arr[i].toString(16).padStart(2, "0");
        return hex;
      } catch (_) {}
    }
    if (global.AzCrypto && typeof global.AzCrypto.sha256HexSync === "function") {
      return global.AzCrypto.sha256HexSync(raw);
    }
    throw new Error("Criptografia de sessao indisponivel");
  }

  async function hashOperatorPassword(policeNumber, password) {
    const pol = normPoliceNumber(policeNumber);
    return sha256HexAsync("AZ_OP_PASS_V3::" + pol + "::" + String(password || ""));
  }

  async function hashRecoveryCode(policeNumber, code) {
    const pol = normPoliceNumber(policeNumber);
    const clean = String(code || "").replace(/\s+/g, "").toUpperCase();
    return sha256HexAsync("AZ_REC_V3::" + pol + "::" + clean);
  }

  function getReauthIntervalHours() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(REAUTH_HOURS_KEY);
      const n = parseInt(raw, 10);
      if (Number.isFinite(n) && n >= 1 && n <= 168) return n;
    } catch (_) {}
    return 12;
  }

  function setReauthIntervalHours(hours) {
    const h = Math.max(1, Math.min(168, parseInt(hours, 10) || 12));
    try {
      if (global.localStorage) global.localStorage.setItem(REAUTH_HOURS_KEY, String(h));
    } catch (_) {}
    if (doc) {
      const sel = doc.getElementById("azCfgReauthHoursSelect");
      if (sel) sel.value = String(h);
    }
    return h;
  }

  function isReauthExpired(sess, nowMs) {
    if (!sess || !sess.policeNumber) return false;
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    const verifiedAt = Number(sess.lastPasswordVerifyAt || sess.loggedAt || 0);
    if (!verifiedAt) return true;
    return (now - verifiedAt) > (getReauthIntervalHours() * 3600000);
  }

  function triggerPeriodicReauthLock(sess) {
    clearInterval(usageTicker);
    usageTicker = null;
    if (doc) {
      doc.body.classList.add("az-auth-locked");
      const gate = doc.getElementById("azAuthGate");
      if (gate) {
        gate.classList.remove("hidden");
        gate.setAttribute("aria-hidden", "false");
      }
      switchAuthTab("login");
      const polInp = doc.getElementById("azAuthLoginPol");
      const passInp = doc.getElementById("azAuthLoginPass");
      const banner = doc.getElementById("azAuthReauthBanner");
      if (polInp && sess && sess.policeNumber) polInp.value = sess.policeNumber;
      if (passInp) passInp.value = "";
      if (banner) banner.classList.remove("hidden");
      setAuthFeedback("Confirme sua senha para continuar a sessão (reautenticação periódica).", true);
      if (global.AzNav && typeof global.AzNav.syncBackButtonUi === "function") {
        global.AzNav.syncBackButtonUi();
      }
    }
  }

  async function hashMasterPin(pin) {
    return sha256HexAsync("AZ_CMD_V3::" + String(pin || "").trim());
  }

  function getStoredMasterPinHash() {
    try {
      const custom = global.localStorage && global.localStorage.getItem(MASTER_PIN_HASH_KEY);
      if (custom && /^[0-9a-f]{64}$/i.test(custom)) return custom.toLowerCase();
    } catch (_) {}
    return DEFAULT_MASTER_PIN_SHA256;
  }

  function ensureDefaultRecord(reg, pol) {
    if (!reg[pol]) {
      reg[pol] = {
        policeNumber: pol,
        name: pol === "ADMINISTRADOR" ? "ADMINISTRADOR" : ("OPERADOR " + pol),
        qra: "OP " + pol,
        phone: "",
        iceContact: "",
        passwordHash: "",
        recoveryHash: "",
        bloodType: "Não informado",
        allergies: "Nenhuma",
        medicalConditions: "",
        deviceRole: "colete",
        role: "OPERADOR",
        status: "PENDENTE",
        reviewedBy: "",
        reviewedAt: 0,
        accessCount: 0,
        lastAccessAt: 0,
        totalMinutes: 0,
        online: false,
        deviceId: "",
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
    }
    return reg[pol];
  }

  /* -------------------- MQTT Retained Sync (Users, Auth, Stats) -------------------- */
  function isSysMqttConnected() {
    return Boolean(sysMqttClient && typeof sysMqttClient.isConnected === "function" && sysMqttClient.isConnected());
  }

  function notifySyncWaiters(pol) {
    const cleanPol = normPoliceNumber(pol);
    if (!cleanPol) return;
    const list = syncWaiters.get(cleanPol);
    if (list && list.length) {
      syncWaiters.delete(cleanPol);
      list.forEach(function (fn) {
        try { fn(); } catch (_) {}
      });
    }
  }

  function subscribeOperatorTopics(pol) {
    const cleanPol = normPoliceNumber(pol);
    if (!cleanPol || !isSysMqttConnected()) return;
    try {
      if (typeof sysMqttClient.subscribe === "function") {
        sysMqttClient.subscribe(SYS_TOPIC_USERS + cleanPol, 1);
        sysMqttClient.subscribe(SYS_TOPIC_AUTH + cleanPol, 1);
      }
    } catch (_) {}
  }

  function waitForOperatorSync(pol, timeoutMs) {
    const cleanPol = normPoliceNumber(pol);
    if (!cleanPol) return Promise.resolve(false);
    if (global.navigator && global.navigator.webdriver) return Promise.resolve(false);
    if (global.navigator && global.navigator.onLine === false) return Promise.resolve(false);

    ensureSysMqttConnected();
    const waitMs = Math.max(800, Number(timeoutMs || 3200));

    return new Promise(function (resolve) {
      let settled = false;
      let subTimer = null;
      const done = function (gotMsg) {
        if (settled) return;
        settled = true;
        if (subTimer) clearInterval(subTimer);
        clearTimeout(timer);
        const arr = syncWaiters.get(cleanPol);
        if (arr) {
          const next = arr.filter(function (f) { return f !== onMsg; });
          if (next.length) syncWaiters.set(cleanPol, next);
          else syncWaiters.delete(cleanPol);
        }
        resolve(Boolean(gotMsg));
      };
      const onMsg = function () {
        setTimeout(function () { done(true); }, 220);
      };

      const existing = syncWaiters.get(cleanPol) || [];
      existing.push(onMsg);
      syncWaiters.set(cleanPol, existing);

      if (isSysMqttConnected()) {
        subscribeOperatorTopics(cleanPol);
      } else {
        subTimer = setInterval(function () {
          if (isSysMqttConnected()) {
            subscribeOperatorTopics(cleanPol);
            clearInterval(subTimer);
            subTimer = null;
          }
        }, 250);
      }

      const timer = setTimeout(function () { done(false); }, waitMs);
    });
  }

  function publishRetained(topic, payloadObjOrEmpty) {
    if (!isSysMqttConnected()) return false;
    const payload = payloadObjOrEmpty === "" ? "" : JSON.stringify(payloadObjOrEmpty);
    return sysMqttClient.publish(topic, payload, { retain: true, qos: 1 });
  }

  function publishUserRecordToMqtt(rec) {
    if (!rec || !rec.policeNumber) return false;
    const pol = normPoliceNumber(rec.policeNumber);
    const devRole = String(rec.deviceRole || "").toLowerCase();
    return publishRetained(SYS_TOPIC_USERS + pol, {
      policeNumber: pol,
      name: rec.name || ("OPERADOR " + pol),
      qra: rec.qra || rec.name || pol,
      phone: rec.phone || "",
      iceContact: rec.iceContact || "",
      passwordHash: rec.passwordHash || "",
      recoveryHash: rec.recoveryHash || "",
      bloodType: normBlood(rec.bloodType),
      allergies: rec.allergies || "Nenhuma",
      medicalConditions: rec.medicalConditions || "",
      deviceRole: (devRole === "bolso" || devRole === "pc") ? devRole : "colete",
      role: rec.role || "OPERADOR",
      status: rec.status || "PENDENTE",
      reviewedBy: rec.reviewedBy || "",
      reviewedAt: Number(rec.reviewedAt || 0),
      createdAt: Number(rec.createdAt || Date.now()),
      updatedAt: Number(rec.updatedAt || Date.now())
    });
  }

  function publishAuthStatusToMqtt(pol, status, reviewedBy) {
    const cleanPol = normPoliceNumber(pol);
    if (!cleanPol) return false;
    return publishRetained(SYS_TOPIC_AUTH + cleanPol, {
      policeNumber: cleanPol,
      status: status,
      reviewedBy: reviewedBy || "COMANDO",
      updatedAt: Date.now()
    });
  }

  function publishUsageStatsToMqtt(rec, isOnline) {
    if (!rec || !rec.policeNumber) return false;
    const cleanPol = normPoliceNumber(rec.policeNumber);
    return publishRetained(SYS_TOPIC_STATS + cleanPol, {
      policeNumber: cleanPol,
      accessCount: Number(rec.accessCount || 0),
      lastAccessAt: Number(rec.lastAccessAt || 0),
      totalMinutes: Number(rec.totalMinutes || 0),
      online: Boolean(isOnline),
      deviceId: getDeviceId(),
      updatedAt: Date.now()
    });
  }

  function updatePendingConnectionBanner() {
    if (!doc) return;
    const connBadge = doc.getElementById("azAuthPendingConnBadge");
    if (!connBadge) return;
    const online = isSysMqttConnected();
    connBadge.textContent = online ? "REDE ONLINE" : "MODO OFFLINE";
    connBadge.style.color = online ? "#4ADE80" : "#FBBF24";
    connBadge.style.borderColor = online ? "#22C55E" : "#F59E0B";
  }

  function handleSysMqttMessage(topic, payloadText) {
    if (!topic) return;
    if (!payloadText) {
      if (topic.indexOf(SYS_TOPIC_USERS) === 0) {
        const pol = normPoliceNumber(topic.slice(SYS_TOPIC_USERS.length));
        if (pol) {
          const reg = readRegistry();
          if (reg[pol]) {
            delete reg[pol];
            writeRegistry(reg);
            renderAdminPanel();
            renderAphEfetivoHealthCards();
          }
          notifySyncWaiters(pol);
        }
      }
      return;
    }
    let data = null;
    try { data = JSON.parse(payloadText); } catch (_) { return; }
    if (!data || typeof data !== "object") return;

    const pol = normPoliceNumber(data.policeNumber || topic.split("/").pop());
    if (!pol) return;

    const reg = readRegistry();
    const rec = ensureDefaultRecord(reg, pol);

    if (topic.indexOf(SYS_TOPIC_USERS) === 0) {
      if (Number(data.updatedAt || 0) >= Number(rec.updatedAt || 0) || !rec.passwordHash) {
        rec.name = String(data.name || rec.name || ("OPERADOR " + pol)).trim();
        rec.qra = String(data.qra || rec.name || pol).trim();
        rec.phone = String(data.phone || rec.phone || "").trim();
        rec.iceContact = String(data.iceContact || rec.iceContact || "").trim();
        if (data.passwordHash) rec.passwordHash = String(data.passwordHash);
        if (data.recoveryHash) rec.recoveryHash = String(data.recoveryHash);
        rec.bloodType = normBlood(data.bloodType || rec.bloodType);
        rec.allergies = String(data.allergies || rec.allergies || "Nenhuma").trim();
        rec.medicalConditions = String(data.medicalConditions || rec.medicalConditions || "").trim();
        if (data.deviceRole === "bolso" || data.deviceRole === "pc" || data.deviceRole === "colete") {
          rec.deviceRole = data.deviceRole;
        }
        rec.role = data.role === "ADMIN" ? "ADMIN" : "OPERADOR";
        if (data.status === "AUTORIZADO" && rec.status !== "BLOQUEADO") {
          rec.status = "AUTORIZADO";
        }
        if (data.reviewedBy) rec.reviewedBy = String(data.reviewedBy);
        if (data.reviewedAt) rec.reviewedAt = Number(data.reviewedAt);
        rec.createdAt = Number(data.createdAt || rec.createdAt || Date.now());
        rec.updatedAt = Math.max(Number(rec.updatedAt || 0), Number(data.updatedAt || Date.now()));
        writeRegistry(reg);
      }
    } else if (topic.indexOf(SYS_TOPIC_AUTH) === 0) {
      const nextSt = String(data.status || "").toUpperCase();
      if (nextSt === "EXCLUIDO") {
        delete reg[pol];
        writeRegistry(reg);
        const curSess = readSession();
        if (curSess && curSess.policeNumber === pol && curSess.role !== "ADMIN") {
          forceRevokeCurrentSession("Seu acesso foi removido pelo Comando.");
        }
        renderAdminPanel();
        renderAphEfetivoHealthCards();
        notifySyncWaiters(pol);
        return;
      }
      if (nextSt === "AUTORIZADO" || nextSt === "PENDENTE" || nextSt === "BLOQUEADO") {
        rec.status = nextSt;
        if (data.reviewedBy) rec.reviewedBy = String(data.reviewedBy);
        rec.reviewedAt = Number(data.updatedAt || Date.now());
        rec.updatedAt = Math.max(Number(rec.updatedAt || 0), Number(data.updatedAt || Date.now()));
        writeRegistry(reg);

        const curSess = readSession();
        if (curSess && curSess.policeNumber === pol && curSess.role !== "ADMIN") {
          if (nextSt === "AUTORIZADO") {
            unlockAuthorizedSession(rec, { skipAccessBump: curSess.status === "AUTORIZADO" });
          } else if (nextSt === "BLOQUEADO") {
            forceRevokeCurrentSession("Sua sessao foi encerrada pelo Comando.");
          }
        } else if (nextSt === "AUTORIZADO" && doc) {
          const lPol = doc.getElementById("azAuthLoginPol");
          if (lPol && normPoliceNumber(lPol.value) === pol) {
            setAuthFeedback("Acesso liberado. Informe sua senha para entrar.", false);
          }
        }
      }
    } else if (topic.indexOf(SYS_TOPIC_STATS) === 0) {
      rec.accessCount = Math.max(Number(rec.accessCount || 0), Number(data.accessCount || 0));
      rec.lastAccessAt = Math.max(Number(rec.lastAccessAt || 0), Number(data.lastAccessAt || 0));
      rec.totalMinutes = Math.max(Number(rec.totalMinutes || 0), Number(data.totalMinutes || 0));
      rec.online = Boolean(data.online);
      rec.deviceId = String(data.deviceId || rec.deviceId || "");
      writeRegistry(reg);
    }

    notifySyncWaiters(pol);
    renderAdminPanel();
    renderAphEfetivoHealthCards();
    syncOperatorAccountFromAuth(readSession());
  }

  function ensureSysMqttConnected() {
    if (global.navigator && global.navigator.webdriver) return;
    if (global.navigator && global.navigator.onLine === false) return;
    if (!global.AzTransport || typeof global.AzTransport.createMqttClient !== "function") return;
    if (isSysMqttConnected()) return;

    if (!sysMqttClient) {
      sysMqttClient = global.AzTransport.createMqttClient({
        clientIdPrefix: "az_sys",
        keepAliveSec: 60,
        pingIntervalMs: 28000,
        reconnectDelayMs: 4000,
        canConnect: function () {
          if (global.navigator && global.navigator.webdriver) return false;
          if (global.navigator && global.navigator.onLine === false) return false;
          return true;
        },
        shouldReconnect: function () { return true; },
        getTopics: function () {
          return [
            { topic: "azimute/sys/users/#", qos: 1 },
            { topic: "azimute/sys/auth/#", qos: 1 },
            { topic: "azimute/sys/stats/#", qos: 0 }
          ];
        },
        onConnack: function () {
          updatePendingConnectionBanner();
          const sess = readSession();
          if (sess && sess.policeNumber) {
            const reg = readRegistry();
            const rec = reg[sess.policeNumber];
            if (rec) {
              publishUserRecordToMqtt(rec);
              if (rec.status === "PENDENTE") {
                publishAuthStatusToMqtt(rec.policeNumber, "PENDENTE", "CADASTRO_INICIAL");
              }
              publishUsageStatsToMqtt(rec, sess.status === "AUTORIZADO" || sess.role === "ADMIN");
            }
          }
          if (doc) {
            const lPol = normPoliceNumber(doc.getElementById("azAuthLoginPol")?.value || "");
            const rPol = normPoliceNumber(doc.getElementById("azAuthResetPolInput")?.value || "");
            if (lPol) subscribeOperatorTopics(lPol);
            if (rPol && rPol !== lPol) subscribeOperatorTopics(rPol);
          }
        },
        onPublish: handleSysMqttMessage
      });
    }
    sysMqttClient.connect();
    updatePendingConnectionBanner();
  }

  /* -------------------- Sessao, Telemetria & Integracao Cartao de Saude -------------------- */
  function syncOperatorAccountFromAuth(sess) {
    if (!sess || !sess.policeNumber) return;
    const reg = readRegistry();
    const rec = reg[sess.policeNumber] || sess;
    if (global.AzOperatorAccount && typeof global.AzOperatorAccount.saveProfile === "function") {
      global.AzOperatorAccount.saveProfile({
        indicativo: rec.qra || rec.name || ("OP " + rec.policeNumber),
        phone: rec.phone || "",
        bloodType: normBlood(rec.bloodType),
        allergies: rec.allergies || "Nenhuma",
        medicalConditions: rec.medicalConditions || "",
        emergencyContacts: rec.iceContact ? [rec.iceContact] : []
      });
      const hasExplicitRole = Boolean(global.localStorage && global.localStorage.getItem("az_operator_device_role_v1"));
      if (!hasExplicitRole && rec.deviceRole && typeof global.AzOperatorAccount.setDeviceRole === "function") {
        global.AzOperatorAccount.setDeviceRole(rec.deviceRole);
      }
    }
    if (global.AzTac && global.AzTac.tac) {
      const displayQra = String(rec.qra || rec.name || rec.policeNumber || "OPERADOR").toUpperCase();
      global.AzTac.tac.myQra = displayQra;
      try { if (global.localStorage) global.localStorage.setItem("az_tac_qra", displayQra); } catch (_) {}
    }
    renderAuthHeaderBadge();
    renderAphEfetivoHealthCards();
  }

  function startUsageTracker(pol) {
    clearInterval(usageTicker);
    if (!pol) return;
    usageTicker = setInterval(function () {
      const sess = readSession();
      if (!sess || sess.policeNumber !== pol) return;
      if (sess.status !== "AUTORIZADO" && sess.role !== "ADMIN") return;
      if (isReauthExpired(sess)) {
        triggerPeriodicReauthLock(sess);
        return;
      }
      if (doc && doc.hidden) return;
      const reg = readRegistry();
      const rec = ensureDefaultRecord(reg, pol);
      rec.totalMinutes = Number(rec.totalMinutes || 0) + 1;
      rec.online = true;
      rec.lastAccessAt = rec.lastAccessAt || Date.now();
      writeRegistry(reg);
      publishUsageStatsToMqtt(rec, true);
      renderAdminPanel();
    }, 60000);
  }

  function unlockAuthorizedSession(rec, opts) {
    const options = opts || {};
    const pol = normPoliceNumber(rec.policeNumber);
    const reg = readRegistry();
    const stored = ensureDefaultRecord(reg, pol);
    Object.assign(stored, rec, {
      policeNumber: pol,
      status: rec.role === "ADMIN" ? "AUTORIZADO" : (rec.status || stored.status || "AUTORIZADO"),
      online: true
    });
    if (!options.skipAccessBump) {
      stored.accessCount = Number(stored.accessCount || 0) + 1;
      stored.lastAccessAt = Date.now();
    }
    writeRegistry(reg);

    const sessionObj = {
      policeNumber: pol,
      name: stored.name,
      qra: stored.qra || stored.name,
      role: stored.role || "OPERADOR",
      status: stored.status,
      deviceRole: stored.deviceRole || "colete",
      deviceId: getDeviceId(),
      loggedAt: Date.now(),
      lastPasswordVerifyAt: options.preserveVerifyAt || Date.now()
    };
    writeSession(sessionObj);
    publishUsageStatsToMqtt(stored, true);
    syncOperatorAccountFromAuth(sessionObj);
    startUsageTracker(pol);

    if (doc) {
      doc.body.classList.remove("az-auth-locked");
      const banner = doc.getElementById("azAuthReauthBanner");
      if (banner) banner.classList.add("hidden");
      const gate = doc.getElementById("azAuthGate");
      if (gate) {
        gate.classList.add("hidden");
        gate.setAttribute("aria-hidden", "true");
      }
      if (global.AzNav && typeof global.AzNav.syncBackButtonUi === "function") {
        global.AzNav.syncBackButtonUi();
      }
    }
    renderAdminPanel();
    if (!options.silentNotifyPrompt && global.AzNotificationHub && typeof global.AzNotificationHub.requestPermission === "function") {
      setTimeout(function () {
        global.AzNotificationHub.requestPermission();
      }, 350);
    }
    if (global.AzAudioRouteGuard && typeof global.AzAudioRouteGuard.refresh === "function") {
      global.AzAudioRouteGuard.refresh();
    }
    if (global.AzRuntime && global.AzRuntime.events) {
      global.AzRuntime.events.emit("auth:unlocked", sessionObj);
    }
    return sessionObj;
  }

  function enhancePendingCardControls(pol) {
    if (!doc) return;
    const pendCard = doc.getElementById("azAuthPendingCard");
    if (!pendCard) return;

    let wrap = doc.getElementById("azAuthPendingLiveBox");
    if (!wrap) {
      wrap = doc.createElement("div");
      wrap.id = "azAuthPendingLiveBox";
      wrap.style.cssText = "margin-top:10px;display:flex;flex-direction:column;gap:8px;";
      wrap.innerHTML = [
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:6px 10px;border-radius:8px;background:#0D0D0D;border:1px solid #2A2820;">',
          '<span id="azAuthPendingConnBadge" style="font-size:12px;font-weight:700;padding:2px 7px;border-radius:6px;border:1px solid rgba(255,255,255,0.12);color:#C5A869;">MODO OFFLINE</span>',
          '<span id="azAuthPendingStatusBadge" style="font-size:12px;font-weight:700;color:#C5A869;">STATUS: PENDENTE</span>',
        '</div>',
        '<button type="button" id="azAuthPendingCheckNowBtn" style="min-height:44px;width:100%;border-radius:10px;background:#C5A869;border:1px solid #C5A869;color:#0D0D0D;font-size:12px;font-weight:700;cursor:pointer;">Verificar Acesso</button>',
        '<div id="azAuthPendingLastCheck" style="font-size:12px;color:#A8A8A8;text-align:center;">A verificação pode ser feita a qualquer momento.</div>'
      ].join("");
      const backBtn = doc.getElementById("azAuthPendingBackBtn");
      if (backBtn && backBtn.parentNode === pendCard) {
        pendCard.insertBefore(wrap, backBtn);
      } else {
        pendCard.appendChild(wrap);
      }

      const checkBtn = doc.getElementById("azAuthPendingCheckNowBtn");
      if (checkBtn) {
        checkBtn.addEventListener("click", async function () {
          const activePol = normPoliceNumber(checkBtn.getAttribute("data-pol") || (readSession() && readSession().policeNumber) || "");
          if (!activePol) return;
          checkBtn.disabled = true;
          checkBtn.textContent = "Verificando...";
          const res = await checkAuthorizationNow(activePol);
          checkBtn.disabled = false;
          checkBtn.textContent = "Verificar Acesso";
          const lastEl = doc.getElementById("azAuthPendingLastCheck");
          if (lastEl && !res.unlocked) {
            lastEl.textContent = "Verificado às " + formatTimeShort(Date.now()) + " - " + (res.message || "Acesso ainda pendente.");
            lastEl.style.color = res.status === "BLOQUEADO" ? "#FCA5A5" : "#C5A869";
          }
        });
      }
    }

    const checkBtnEl = doc.getElementById("azAuthPendingCheckNowBtn");
    if (checkBtnEl && pol) checkBtnEl.setAttribute("data-pol", pol);
    updatePendingConnectionBanner();
  }

  function showPendingScreen(rec, messageOverride) {
    if (!doc) return;
    const pol = rec ? normPoliceNumber(rec.policeNumber) : "";
    if (rec && pol) {
      writeSession({
        policeNumber: pol,
        name: rec.name || ("OPERADOR " + pol),
        qra: rec.qra || rec.name || pol,
        role: "OPERADOR",
        status: rec.status || "PENDENTE",
        deviceId: getDeviceId(),
        loggedAt: Date.now()
      });
    }
    doc.body.classList.add("az-auth-locked");
    const gate = doc.getElementById("azAuthGate");
    if (gate) {
      gate.classList.remove("hidden");
      gate.setAttribute("aria-hidden", "false");
    }
    const formsWrap = doc.getElementById("azAuthFormsWrap");
    const pendCard = doc.getElementById("azAuthPendingCard");
    const pendMsg = doc.getElementById("azAuthPendingMsg");
    const pendMeta = doc.getElementById("azAuthPendingMeta");
    if (formsWrap) formsWrap.classList.add("hidden");
    if (pendCard) pendCard.classList.remove("hidden");
    enhancePendingCardControls(pol);

    const stBadge = doc.getElementById("azAuthPendingStatusBadge");
    if (stBadge) {
      const blocked = rec && rec.status === "BLOQUEADO";
      stBadge.textContent = blocked ? "STATUS: BLOQUEADO" : "STATUS: EM ANALISE";
      stBadge.style.color = blocked ? "#FCA5A5" : "#FBBF24";
    }
    if (pendMsg) {
      pendMsg.textContent = messageOverride || (
        (rec && rec.status === "BLOQUEADO")
          ? "Acesso bloqueado pelo Administrador."
          : "Cadastro salvo. Aguardando validação do Administrador."
      );
    }
    if (pendMeta && rec) {
      pendMeta.textContent = (rec.name || "Operador") + " • Nº Polícia " + (rec.policeNumber || pol);
    }
    ensureSysMqttConnected();
    if (pol) subscribeOperatorTopics(pol);
  }

  function forceRevokeCurrentSession(reasonText) {
    clearInterval(usageTicker);
    usageTicker = null;
    const sess = readSession();
    if (sess && sess.policeNumber) {
      const reg = readRegistry();
      if (reg[sess.policeNumber]) {
        reg[sess.policeNumber].online = false;
        writeRegistry(reg);
        publishUsageStatsToMqtt(reg[sess.policeNumber], false);
      }
    }
    writeSession(null);

    try {
      if (global.AzTac && typeof global.AzTac.leaveRoom === "function") {
        global.AzTac.leaveRoom();
      }
    } catch (_) {}
    try {
      if (global.AzCoreSdk && typeof global.AzCoreSdk.setOverlaySessionState === "function") {
        global.AzCoreSdk.setOverlaySessionState({ active: false });
      }
    } catch (_) {}
    try {
      if (global.AzNav && typeof global.AzNav.closeAllModals === "function") {
        global.AzNav.closeAllModals();
      }
    } catch (_) {}

    if (doc) {
      doc.body.classList.add("az-auth-locked");
      const gate = doc.getElementById("azAuthGate");
      if (gate) {
        gate.classList.remove("hidden");
        gate.setAttribute("aria-hidden", "false");
      }
      const formsWrap = doc.getElementById("azAuthFormsWrap");
      const pendCard = doc.getElementById("azAuthPendingCard");
      if (formsWrap) formsWrap.classList.remove("hidden");
      if (pendCard) pendCard.classList.add("hidden");
      setAuthFeedback(reasonText || "Sessao encerrada pelo Comando.", true);
      if (global.AzNav && typeof global.AzNav.syncBackButtonUi === "function") {
        global.AzNav.syncBackButtonUi();
      }
    }
    renderAdminPanel();
  }

  function setAuthFeedback(msg, isError) {
    if (!doc) return;
    const el = doc.getElementById("azAuthFeedbackMsg");
    const banner = doc.getElementById("azAuthReauthBanner");
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    if (banner) banner.classList.add("hidden");
    el.classList.remove("hidden");
    el.textContent = msg;
    el.style.color = isError ? "#FCA5A5" : "#4ADE80";
    el.style.borderColor = isError ? "rgba(239,68,68,0.45)" : "rgba(34,197,94,0.45)";
  }

  /* -------------------- Operacoes Publicas: Cadastro, Login, Admin -------------------- */
  async function checkAuthorizationNow(policeNumber) {
    const pol = normPoliceNumber(policeNumber);
    if (!pol) return { ok: false, unlocked: false, message: "Usuário inválido." };

    const regBefore = readRegistry();
    const recBefore = regBefore[pol];
    if (recBefore && recBefore.status === "AUTORIZADO") {
      unlockAuthorizedSession(recBefore);
      return { ok: true, unlocked: true, status: "AUTORIZADO" };
    }

    await waitForOperatorSync(pol, 3200);
    const regAfter = readRegistry();
    const recAfter = regAfter[pol];
    if (!recAfter) {
      return { ok: false, unlocked: false, status: "NAO_ENCONTRADO", message: "Cadastro não localizado." };
    }
    if (recAfter.status === "AUTORIZADO") {
      unlockAuthorizedSession(recAfter);
      return { ok: true, unlocked: true, status: "AUTORIZADO" };
    }
    if (recAfter.status === "BLOQUEADO") {
      return { ok: false, unlocked: false, status: "BLOQUEADO", message: "Acesso bloqueado pelo Administrador." };
    }
    publishUserRecordToMqtt(recAfter);
    publishAuthStatusToMqtt(pol, "PENDENTE", "CADASTRO_INICIAL");
    return { ok: true, unlocked: false, status: "PENDENTE", message: "Solicitacao na fila. Aguardando liberacao do Administrador." };
  }

  async function submitRegistration(form) {
    const f = form || {};
    const name = String(f.name || "").trim();
    const pol = normPoliceNumber(f.policeNumber);
    const phone = String(f.phone || "").trim();
    const iceContact = String(f.iceContact || "").trim();
    const pass = String(f.password || "");
    const bloodType = normBlood(f.bloodType);
    const allergies = String(f.allergies || "").trim() || "Nenhuma";
    const medicalConditions = String(f.medicalConditions || "").trim() || "Sem restricoes informadas";
    const devRole = String(f.deviceRole || "").toLowerCase();
    const deviceRole = (devRole === "bolso" || devRole === "pc") ? devRole : "colete";
    const recoveryPin = String(f.recoveryPin || "").trim() || phone.replace(/\D/g, "").slice(-4);

    if (!name || name.length < 2) return { ok: false, error: "Informe o Nome de Guerra." };
    if (!pol || pol.length < 3) return { ok: false, error: "Informe um Usuário válido." };
    if (!phone || phone.replace(/\D/g, "").length < 8) return { ok: false, error: "Informe um Telefone válido." };
    if (!pass || pass.length < 4) return { ok: false, error: "Crie uma senha com pelo menos 4 caracteres." };

    setAuthFeedback("Salvando cadastro...", false);

    let reg = readRegistry();
    if (!reg[pol] || reg[pol].status !== "AUTORIZADO") {
      await waitForOperatorSync(pol, 1800);
      reg = readRegistry();
    }

    const existing = reg[pol];
    const passwordHash = await hashOperatorPassword(pol, pass);
    const recoveryHash = recoveryPin ? await hashRecoveryCode(pol, recoveryPin) : "";
    const now = Date.now();
    const rec = Object.assign(ensureDefaultRecord(reg, pol), {
      policeNumber: pol,
      name: name,
      qra: name,
      phone: phone,
      iceContact: iceContact,
      passwordHash: passwordHash,
      recoveryHash: recoveryHash || (existing && existing.recoveryHash) || "",
      bloodType: bloodType,
      allergies: allergies,
      medicalConditions: medicalConditions,
      deviceRole: deviceRole,
      role: existing && existing.role === "ADMIN" ? "ADMIN" : "OPERADOR",
      status: existing && existing.status === "AUTORIZADO" ? "AUTORIZADO" : "PENDENTE",
      createdAt: (existing && existing.createdAt) || now,
      updatedAt: now
    });
    reg[pol] = rec;
    writeRegistry(reg);

    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    publishAuthStatusToMqtt(pol, rec.status, rec.status === "AUTORIZADO" ? (rec.reviewedBy || "COMANDO") : "CADASTRO_INICIAL");
    renderAdminPanel();
    renderAphEfetivoHealthCards();

    if (rec.status === "AUTORIZADO") {
      unlockAuthorizedSession(rec);
      return { ok: true, status: "AUTORIZADO", user: rec };
    }
    showPendingScreen(rec);
    return { ok: true, status: "PENDENTE", user: rec };
  }

  async function loginOperator(policeNumber, password) {
    const pol = normPoliceNumber(policeNumber);
    const pass = String(password || "");
    if (!pol || !pass) return { ok: false, error: "Preencha Usuário e Senha." };

    let reg = readRegistry();
    let rec = reg[pol];

    if (!rec || !rec.passwordHash || rec.status === "PENDENTE") {
      setAuthFeedback("Verificando credenciais...", false);
      await waitForOperatorSync(pol, 3200);
      reg = readRegistry();
      rec = reg[pol];
    }

    if (!rec || !rec.passwordHash) {
      return { ok: false, error: "Usuário não encontrado. Verifique os dados ou faça o cadastro." };
    }

    const candidateHash = await hashOperatorPassword(pol, pass);
    if (candidateHash !== rec.passwordHash) {
      setAuthFeedback("Verificando atualização de senha...", false);
      await waitForOperatorSync(pol, 2200);
      rec = readRegistry()[pol] || rec;
      if (candidateHash !== rec.passwordHash) {
        return { ok: false, error: "Senha incorreta." };
      }
    }

    if (rec.status === "PENDENTE") {
      showPendingScreen(rec);
      return { ok: false, status: "PENDENTE", error: "Cadastro pendente de autorizacao do Administrador." };
    }
    if (rec.status === "BLOQUEADO") {
      showPendingScreen(rec, "Acesso desautorizado pelo Administrador.");
      return { ok: false, status: "BLOQUEADO", error: "Acesso desautorizado pelo Administrador." };
    }

    setAuthFeedback("", false);
    const sess = unlockAuthorizedSession(rec);
    return { ok: true, status: "AUTORIZADO", session: sess, user: rec };
  }

  async function resetPasswordWithPin(opts) {
    const o = opts || {};
    const curSess = readSession();
    const rawPol = o.policeNumber || (curSess && curSess.policeNumber) || "ADMINISTRADOR";
    const pol = normPoliceNumber(rawPol);
    const code = String(o.verifyCode || "").trim();
    const newPass = String(o.newPassword || "");
    const directResetConfirmed = Boolean(o.directResetConfirmed);
    if (!pol || pol.length < 3) return { ok: false, error: "Informe um Usuário válido." };
    if (!newPass || newPass.length < 4) return { ok: false, error: "A nova senha precisa de pelo menos 4 caracteres." };

    let reg = readRegistry();
    let rec = reg[pol];
    if (!rec && global.navigator && global.navigator.onLine !== false) {
      setAuthFeedback("Verificando perfil...", false);
      await waitForOperatorSync(pol, 2000);
      reg = readRegistry();
      rec = reg[pol];
    }

    const masterMatch = code ? ((await hashMasterPin(code)) === getStoredMasterPinHash()) : false;
    const hasSavedRecovery = Boolean(rec && (rec.recoveryHash || String(rec.phone || "").replace(/\D/g, "").length >= 4 || String(rec.iceContact || "").replace(/\D/g, "").length >= 4));

    if (rec && hasSavedRecovery) {
      if (!code && !directResetConfirmed) {
        return { ok: false, error: "Informe o PIN de recuperação ou os 4 últimos dígitos do telefone." };
      }
      const candHash = code ? await hashRecoveryCode(pol, code) : "";
      const phoneLast4 = String(rec.phone || "").replace(/\D/g, "").slice(-4);
      const iceLast4 = String(rec.iceContact || "").replace(/\D/g, "").slice(-4);
      const cleanCodeDigits = code.replace(/\D/g, "");
      const matchCustom = Boolean(rec.recoveryHash && candHash === rec.recoveryHash);
      const matchPhone = Boolean((phoneLast4 && cleanCodeDigits === phoneLast4) || (iceLast4 && cleanCodeDigits === iceLast4));
      if (!matchCustom && !matchPhone && !masterMatch) {
        return { ok: false, error: "PIN de recuperação ou verificação não confere." };
      }
    } else {
      if (!directResetConfirmed && !masterMatch) {
        return { ok: false, error: "Marque a confirmação de redefinição local ou informe o PIN Administrativo." };
      }
      rec = ensureDefaultRecord(reg, pol);
      if (pol === "ADMINISTRADOR") {
        rec.role = "ADMIN";
        rec.status = "AUTORIZADO";
      } else if (!rec.passwordHash || rec.status === "PENDENTE") {
        rec.status = "AUTORIZADO";
      }
    }

    rec.passwordHash = await hashOperatorPassword(pol, newPass);
    rec.updatedAt = Date.now();
    reg[pol] = rec;
    writeRegistry(reg);

    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    if (rec.status === "AUTORIZADO") {
      publishAuthStatusToMqtt(pol, "AUTORIZADO", rec.reviewedBy || "LOCAL");
    }
    return { ok: true, policeNumber: pol, status: rec.status };
  }

  function findOperatorByPoliceNumber(queryStr) {
    const q = String(queryStr || "").trim().toUpperCase();
    const qPol = normPoliceNumber(q);
    if (!q && !qPol) return [];
    const list = getRegisteredUsers("AUTORIZADO");
    return list.filter(function (u) {
      if (!u) return false;
      const up = normPoliceNumber(u.policeNumber);
      const uName = String(u.name || u.qra || "").toUpperCase();
      return (qPol && up.includes(qPol)) || (q && uName.includes(q));
    });
  }

  function requestLogoutConfirm() {
    if (!doc) return false;
    const dlg = doc.getElementById("azLogoutConfirmModal");
    if (!dlg) {
      forceRevokeCurrentSession("Sessao encerrada pelo operador.");
      return true;
    }
    try {
      if (typeof dlg.showModal === "function" && !dlg.open) dlg.showModal();
      else dlg.setAttribute("open", "open");
    } catch (_) {
      dlg.setAttribute("open", "open");
    }
    return true;
  }

  function closeLogoutConfirm() {
    const dlg = doc && doc.getElementById("azLogoutConfirmModal");
    if (!dlg) return false;
    try {
      if (typeof dlg.close === "function" && dlg.open) dlg.close();
      else dlg.removeAttribute("open");
    } catch (_) {
      dlg.removeAttribute("open");
    }
    return true;
  }

  async function loginMasterAdmin(pin, customPol, customName) {
    const candidateHash = await hashMasterPin(pin);
    if (candidateHash !== getStoredMasterPinHash()) {
      return { ok: false, error: "PIN Administrativo invalido." };
    }
    const pol = normPoliceNumber(customPol || "ADMINISTRADOR") || "ADMINISTRADOR";
    const reg = readRegistry();
    const rec = ensureDefaultRecord(reg, pol);
    const isOldDefault = !rec.name || /^OPERADOR\s+(COMANDO01|ADMINISTRADOR)$/i.test(rec.name) || /^COMANDO\s+MASTER$/i.test(rec.name);
    rec.name = String(customName || (isOldDefault ? "ADMINISTRADOR" : rec.name) || "ADMINISTRADOR").trim();
    rec.qra = rec.name;
    rec.role = "ADMIN";
    rec.status = "AUTORIZADO";
    rec.updatedAt = Date.now();
    reg[pol] = rec;
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    publishAuthStatusToMqtt(pol, "AUTORIZADO", "MASTER_PIN");
    const sess = unlockAuthorizedSession(rec);
    return { ok: true, status: "AUTORIZADO", role: "ADMIN", session: sess, user: rec };
  }

  function adminAuthorizeUser(policeNumber) {
    if (!isAdmin()) return false;
    const pol = normPoliceNumber(policeNumber);
    const reg = readRegistry();
    const rec = reg[pol];
    if (!rec) return false;
    const adminId = (readSession() && (readSession().qra || readSession().policeNumber)) || "COMANDO";
    rec.status = "AUTORIZADO";
    rec.reviewedBy = adminId;
    rec.reviewedAt = Date.now();
    rec.updatedAt = Date.now();
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    publishAuthStatusToMqtt(pol, "AUTORIZADO", adminId);
    renderAdminPanel();
    renderAphEfetivoHealthCards();
    return true;
  }

  function adminBlockUser(policeNumber) {
    if (!isAdmin()) return false;
    const pol = normPoliceNumber(policeNumber);
    const reg = readRegistry();
    const rec = reg[pol];
    if (!rec) return false;
    const adminId = (readSession() && (readSession().qra || readSession().policeNumber)) || "COMANDO";
    rec.status = "BLOQUEADO";
    rec.reviewedBy = adminId;
    rec.reviewedAt = Date.now();
    rec.online = false;
    rec.updatedAt = Date.now();
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    publishAuthStatusToMqtt(pol, "BLOQUEADO", adminId);
    publishUsageStatsToMqtt(rec, false);
    const curSess = readSession();
    if (curSess && curSess.policeNumber === pol && curSess.role !== "ADMIN") {
      forceRevokeCurrentSession("Sua sessao foi encerrada pelo Comando.");
    }
    renderAdminPanel();
    renderAphEfetivoHealthCards();
    return true;
  }

  async function adminResetUserPin(policeNumber, newPin) {
    if (!isAdmin()) return false;
    const pol = normPoliceNumber(policeNumber);
    const cleanPin = String(newPin || "").trim();
    if (!pol || cleanPin.length < 4) return false;
    const reg = readRegistry();
    const rec = reg[pol];
    if (!rec) return false;
    rec.recoveryHash = await hashRecoveryCode(pol, cleanPin);
    rec.updatedAt = Date.now();
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    renderAdminPanel();
    return true;
  }

  function adminDeleteUser(policeNumber) {
    if (!isAdmin()) return false;
    const pol = normPoliceNumber(policeNumber);
    const reg = readRegistry();
    if (!reg[pol]) return false;
    delete reg[pol];
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishAuthStatusToMqtt(pol, "EXCLUIDO", (readSession() && readSession().policeNumber) || "COMANDO");
    publishRetained(SYS_TOPIC_USERS + pol, "");
    publishRetained(SYS_TOPIC_STATS + pol, "");
    const curSess = readSession();
    if (curSess && curSess.policeNumber === pol && curSess.role !== "ADMIN") {
      forceRevokeCurrentSession("Seu acesso foi excluido pelo Comando.");
    }
    renderAdminPanel();
    renderAphEfetivoHealthCards();
    return true;
  }

  function isAuthenticated() {
    const sess = readSession();
    if (!sess) return false;
    if (sess.role === "ADMIN") return true;
    const reg = readRegistry();
    const rec = reg[sess.policeNumber];
    return Boolean(rec ? rec.status === "AUTORIZADO" : sess.status === "AUTORIZADO");
  }

  function isAdmin() {
    const sess = readSession();
    return Boolean(sess && sess.role === "ADMIN");
  }

  function getCurrentSession() {
    return readSession();
  }

  function getRegisteredUsers(statusFilter) {
    const reg = readRegistry();
    const arr = Object.values(reg).filter(Boolean);
    const cleanF = String(statusFilter || "ALL").toUpperCase();
    const filtered = (cleanF === "ALL" || cleanF === "TODOS")
      ? arr
      : arr.filter(function (u) { return String(u.status || "PENDENTE").toUpperCase() === cleanF; });
    return filtered.sort(function (a, b) {
      if (a.status === "PENDENTE" && b.status !== "PENDENTE") return -1;
      if (a.status !== "PENDENTE" && b.status === "PENDENTE") return 1;
      return Number(b.updatedAt || 0) - Number(a.updatedAt || 0);
    });
  }

  /* -------------------- Cartao de Saude do Efetivo & Painel Admin UI -------------------- */
  function buildOperatorHealthCardHtml(u) {
    if (!u) return "";
    const telHref = formatTelHref(u.phone);
    const iceHref = formatTelHref(u.iceContact);
    const blood = normBlood(u.bloodType);
    const bloodColor = blood === "Não informado" ? "#9CA3AF" : "#EF4444";
    const rawPol = String(u.policeNumber || "").trim();
    const hasRealPol = Boolean(rawPol && !/^(COMANDO01|ADMINISTRADOR)$/i.test(rawPol) && rawPol !== "--");
    const rawName = String(u.name || u.qra || "").trim();
    const displayName = (rawName && !/^OPERADOR\s+(COMANDO01|ADMINISTRADOR)$/i.test(rawName)) ? rawName : "Integrante";
    return [
      '<div class="az-health-efetivo-card" style="background:#0D0D0D;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;font-family:system-ui,-apple-system,sans-serif;">',
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">',
          '<div style="min-width:0;">',
            '<strong style="font-size:14px;font-weight:700;color:#F5F5F5;display:block;">' + escapeHtml(displayName) + '</strong>',
            (hasRealPol ? ('<span style="font-size:12px;color:#C5A869;">Nº Polícia: ' + escapeHtml(rawPol) + '</span>') : ''),
          '</div>',
          '<span style="font-size:13px;font-weight:700;color:' + bloodColor + ';background:#161618;border-radius:8px;padding:4px 10px;">' + escapeHtml(blood) + '</span>',
        '</div>',
        '<div style="font-size:12px;color:#E5E7EB;border-top:1px solid #1E1E22;padding-top:8px;line-height:1.45;">',
          '<div><strong style="color:#C5A869;">Alergias:</strong> ' + escapeHtml(u.allergies || "Nenhuma") + '</div>',
          '<div><strong style="color:#C5A869;">Condições / Med.:</strong> ' + escapeHtml(u.medicalConditions || "Sem restrições") + '</div>',
        '</div>',
        ((telHref || iceHref) ? (
          '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
            (telHref
              ? '<a href="' + telHref + '" style="min-height:40px;flex:1;min-width:130px;padding:0 12px;border-radius:10px;background:#1C1C1F;color:#C5A869;font-size:12px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;">Ligar: ' + escapeHtml(u.phone) + '</a>'
              : '') +
            (iceHref
              ? '<a href="' + iceHref + '" style="min-height:40px;flex:1;min-width:130px;padding:0 12px;border-radius:10px;background:#1A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:600;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;">ICE: ' + escapeHtml(u.iceContact) + '</a>'
              : '') +
          '</div>'
        ) : ''),
      '</div>'
    ].join("");
  }

  function renderAphEfetivoHealthCards() {
    if (!doc) return;
    const listEl = doc.getElementById("aphEfetivoHealthCardList");
    if (!listEl) return;
    const users = getRegisteredUsers("AUTORIZADO");
    const roster = (global.AzOperatorAccount && typeof global.AzOperatorAccount.readRecurrentRoster === "function")
      ? global.AzOperatorAccount.readRecurrentRoster()
      : [];
    const fixedRoster = roster.filter(function (r) { return r && r.workFrequency === "sempre"; });
    const inRoom = Boolean(global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode);
    const roomMates = (inRoom && global.AzTac.tac.teammates) ? Object.values(global.AzTac.tac.teammates) : [];
    const normMatch = function (v) { return String(v || "").trim().toLowerCase(); };
    const visibleUsers = users.filter(function (u) {
      if (!u) return false;
      const uPol = normMatch(u.policeNumber);
      const uQra = normMatch(u.qra || u.name);
      const inFixed = fixedRoster.some(function (r) {
        const rPol = normMatch(r.policeNumber);
        const rQra = normMatch(r.indicativo);
        return (uPol && rPol && uPol === rPol) || (uQra && rQra && uQra === rQra);
      });
      if (inFixed) return true;
      if (inRoom && roomMates.length) {
        return roomMates.some(function (m) {
          if (!m) return false;
          const mPol = normMatch(m.policeNumber);
          const mQra = normMatch(m.qra || m.name);
          return (uPol && mPol && uPol === mPol) || (uQra && mQra && uQra === mQra);
        });
      }
      return false;
    });
    if (!visibleUsers.length) {
      listEl.innerHTML = '<p style="font-size:12px;color:#9CA3AF;font-style:italic;">Nenhum integrante de guarnição fixa ou sala ativa no momento.</p>';
      return;
    }
    listEl.innerHTML = visibleUsers.map(buildOperatorHealthCardHtml).join("");
  }

  function renderAuthHeaderBadge() {
    if (!doc) return;
    const badge = doc.getElementById("azCfgAuthSessionBadge");
    if (!badge) return;
    const sess = readSession();
    if (!sess) {
      badge.textContent = "DESCONECTADO";
      return;
    }
    badge.textContent = (sess.qra || sess.name || sess.policeNumber) + (sess.role === "ADMIN" ? " • COMANDO" : " • OP");
  }

  function formatLastAccess(ts) {
    if (!ts) return "Nunca";
    try {
      const d = new Date(ts);
      const dd = String(d.getDate()).padStart(2, "0");
      const mm = String(d.getMonth() + 1).padStart(2, "0");
      const hh = String(d.getHours()).padStart(2, "0");
      const mi = String(d.getMinutes()).padStart(2, "0");
      return dd + "/" + mm + " " + hh + ":" + mi;
    } catch (_) {
      return "--";
    }
  }

  function showDarkInputModal(opts) {
    if (!doc) return Promise.resolve(null);
    const cfg = opts || {};
    return new Promise(function (resolve) {
      let overlay = doc.getElementById("azDarkInputModal");
      if (overlay) overlay.remove();
      overlay = doc.createElement("div");
      overlay.id = "azDarkInputModal";
      overlay.setAttribute("role", "dialog");
      overlay.setAttribute("aria-modal", "true");
      overlay.style.cssText = "position:fixed;inset:0;z-index:var(--az-z-modal-high,100095);background:rgba(0,0,0,0.78);display:flex;align-items:center;justify-content:center;padding:16px;";
      overlay.innerHTML = [
        '<div style="width:100%;max-width:360px;background:var(--az-surface,#141414);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));border-radius:var(--az-radius-card,14px);padding:16px;display:flex;flex-direction:column;gap:12px;color:var(--az-text-primary,#F3F3F3);">',
          '<div style="font-size:14px;font-weight:700;color:var(--az-text-primary,#F3F3F3);">' + escapeHtml(cfg.title || "Informar valor") + '</div>',
          (cfg.subtitle ? '<div style="font-size:12px;color:var(--az-text-secondary,#B6B3A8);">' + escapeHtml(cfg.subtitle) + '</div>' : ''),
          '<input id="azDarkInputModalField" type="' + escapeHtml(cfg.inputType || "text") + '" placeholder="' + escapeHtml(cfg.placeholder || "") + '" style="width:100%;min-height:42px;padding:8px 12px;border-radius:var(--az-radius-control,10px);background:var(--az-bg,#0D0D0D);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));color:var(--az-text-primary,#F3F3F3);font-size:13px;outline:none;" />',
          '<div style="display:flex;justify-content:flex-end;gap:8px;">',
            '<button type="button" id="azDarkInputModalCancel" style="min-height:42px;padding:0 14px;border-radius:var(--az-radius-control,10px);background:var(--az-surface-elevated,#1E1E1E);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));color:var(--az-text-secondary,#B6B3A8);font-size:12px;font-weight:600;cursor:pointer;">Cancelar</button>',
            '<button type="button" id="azDarkInputModalConfirm" style="min-height:42px;padding:0 16px;border-radius:var(--az-radius-control,10px);background:var(--az-accent,#C5A869);border:none;color:#0D0D0D;font-size:12px;font-weight:700;cursor:pointer;">' + escapeHtml(cfg.confirmLabel || "Confirmar") + '</button>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(overlay);
      const inp = doc.getElementById("azDarkInputModalField");
      const btnCancel = doc.getElementById("azDarkInputModalCancel");
      const btnOk = doc.getElementById("azDarkInputModalConfirm");
      const close = function (val) {
        if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
        resolve(val);
      };
      if (inp) {
        inp.value = cfg.defaultValue || "";
        inp.addEventListener("focus", function () { inp.style.borderColor = "var(--az-border-focus,#C5A869)"; });
        inp.addEventListener("blur", function () { inp.style.borderColor = "var(--az-border-subtle,rgba(255,255,255,0.09))"; });
        inp.addEventListener("keydown", function (ev) {
          if (ev.key === "Enter") { ev.preventDefault(); close(inp.value); }
          else if (ev.key === "Escape") { ev.preventDefault(); close(null); }
        });
        setTimeout(function () { try { inp.focus(); } catch (_) {} }, 30);
      }
      if (btnCancel) btnCancel.addEventListener("click", function () { close(null); });
      if (btnOk) btnOk.addEventListener("click", function () { close(inp ? inp.value : ""); });
      overlay.addEventListener("click", function (ev) { if (ev.target === overlay) close(null); });
    });
  }
  global.azShowDarkInputModal = showDarkInputModal;

  function renderAdminPanel(overrideFilter) {
    if (!doc) return;
    if (overrideFilter) adminFilter = String(overrideFilter).toUpperCase();
    const sec = doc.getElementById("azAdminManagementSection");
    if (!sec) return;
    const admin = isAdmin();
    sec.classList.toggle("hidden", !admin);
    if (!admin) return;

    const filterBtns = sec.querySelectorAll("[data-admin-filter]");
    filterBtns.forEach(function (b) {
      const f = String(b.getAttribute("data-admin-filter") || "").toUpperCase();
      const act = f === adminFilter;
      b.style.background = act ? "#C5A869" : "#0D0D0D";
      b.style.color = act ? "#010101" : "#E5E7EB";
      b.style.borderColor = act ? "#C5A869" : "#3A362C";
    });

    const listEl = doc.getElementById("azAdminPanelList");
    if (!listEl) return;
    const users = getRegisteredUsers(adminFilter);
    if (!users.length) {
      listEl.innerHTML = '<div style="padding:12px;border:1px dashed #3A362C;border-radius:10px;text-align:center;font-size:12px;color:#9CA3AF;">Nenhum cadastro neste filtro (' + escapeHtml(adminFilter) + ').</div>';
      return;
    }

    listEl.innerHTML = users.map(function (u) {
      const st = String(u.status || "PENDENTE").toUpperCase();
      const stCol = st === "AUTORIZADO" ? "#4ADE80" : (st === "BLOQUEADO" ? "#EF4444" : "#F59E0B");
      const onlineCol = u.online ? "#4ADE80" : "#9CA3AF";
      const mins = Math.max(0, Number(u.totalMinutes || 0));
      const count = Math.max(0, Number(u.accessCount || 0));
      return [
        '<div style="background:#0D0D0D;border:1px solid #2E2B24;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;">',
          '<div style="display:flex;align-items:flex-start;justify-content:space-between;gap:8px;flex-wrap:wrap;">',
            '<div style="min-width:0;">',
              '<strong style="font-size:12.5px;color:#FFFFFF;display:block;">' + escapeHtml(u.name || u.qra) + '</strong>',
              '<span style="font-size:12px;font-family:monospace;color:#C5A869;">N. Pol: ' + escapeHtml(u.policeNumber) + ' • ABO: ' + escapeHtml(normBlood(u.bloodType)) + '</span>',
            '</div>',
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
              '<span style="font-size:12px;font-weight:900;padding:2px 7px;border-radius:6px;border:1px solid ' + onlineCol + ';color:' + onlineCol + ';">' + (u.online ? "ONLINE" : "OFFLINE") + '</span>',
              '<span style="font-size:12px;font-weight:900;padding:2px 7px;border-radius:6px;border:1px solid ' + stCol + ';color:' + stCol + ';">' + escapeHtml(st) + '</span>',
            '</div>',
          '</div>',
          '<div style="font-size:12px;font-family:monospace;color:#D1D5DB;display:flex;flex-wrap:wrap;gap:10px;">',
            '<span>Acessos: <strong style="color:#FFF;">' + count + '</strong></span>',
            '<span>Ultimo: <strong style="color:#FFF;">' + formatLastAccess(u.lastAccessAt) + '</strong></span>',
            '<span>Uso: <strong style="color:#C5A869;">' + mins + ' min</strong></span>',
            (u.reviewedBy ? '<span>Lib.: <strong style="color:#9CA3AF;">' + escapeHtml(u.reviewedBy) + '</strong></span>' : ''),
          '</div>',
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">',
            (st !== "AUTORIZADO"
              ? '<button type="button" data-admin-act="auth" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;flex:1;min-width:92px;border-radius:8px;background:#14311E;border:1px solid #22C55E;color:#4ADE80;font-size:12px;font-weight:900;cursor:pointer;">AUTORIZAR</button>'
              : ''),
            (st !== "BLOQUEADO" && u.role !== "ADMIN"
              ? '<button type="button" data-admin-act="block" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;flex:1;min-width:110px;border-radius:8px;background:#2A1215;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;cursor:pointer;">DESAUTORIZAR</button>'
              : ''),
            (u.role !== "ADMIN"
              ? '<button type="button" data-admin-act="reset_pin" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:800;cursor:pointer;">REDEFINIR PIN</button>'
              : ''),
            (u.role !== "ADMIN"
              ? '<button type="button" data-admin-act="delete" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;padding:0 12px;border-radius:8px;background:#161616;border:1px solid #4B5563;color:#D1D5DB;font-size:12px;font-weight:800;cursor:pointer;">EXCLUIR</button>'
              : ''),
          '</div>',
        '</div>'
      ].join("");
    }).join("");

    listEl.querySelectorAll("[data-admin-act]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const act = btn.getAttribute("data-admin-act");
        const pol = btn.getAttribute("data-pol");
        if (act === "auth") adminAuthorizeUser(pol);
        else if (act === "block") adminBlockUser(pol);
        else if (act === "delete") adminDeleteUser(pol);
        else if (act === "reset_pin") {
          const novoPin = await showDarkInputModal({
            title: "Redefinir PIN de recuperação",
            subtitle: "Informe o novo PIN (4 a 6 dígitos) para " + pol + ":",
            placeholder: "Ex.: 1234",
            confirmLabel: "Salvar PIN"
          });
          if (novoPin && String(novoPin).trim().length >= 4) {
            const ok = await adminResetUserPin(pol, novoPin);
            if (ok) {
              if (typeof global.showToast === "function") {
                global.showToast("PIN redefinido e sincronizado para " + pol + ".");
              } else {
                setAuthFeedback("PIN redefinido para " + pol + ".", false);
              }
            }
          }
        }
      });
    });
  }

  /* -------------------- Bind UI do Auth Gate & Boot -------------------- */
  function switchAuthTab(tab) {
    if (!doc) return;
    const isReg = tab === "register";
    const tabLogin = doc.getElementById("azAuthTabLogin");
    const tabReg = doc.getElementById("azAuthTabRegister");
    const paneLogin = doc.getElementById("azAuthLoginPane");
    const paneReg = doc.getElementById("azAuthRegisterPane");
    if (tabLogin) {
      tabLogin.classList.toggle("is-active", !isReg);
      tabLogin.style.background = !isReg ? "var(--az-surface-elevated)" : "transparent";
      tabLogin.style.color = !isReg ? "var(--az-text-primary)" : "var(--az-text-secondary)";
      tabLogin.style.borderBottom = !isReg ? "2px solid var(--az-accent)" : "2px solid transparent";
    }
    if (tabReg) {
      tabReg.classList.toggle("is-active", isReg);
      tabReg.style.background = isReg ? "var(--az-surface-elevated)" : "transparent";
      tabReg.style.color = isReg ? "var(--az-text-primary)" : "var(--az-text-secondary)";
      tabReg.style.borderBottom = isReg ? "2px solid var(--az-accent)" : "2px solid transparent";
    }
    if (paneLogin) paneLogin.classList.toggle("hidden", isReg);
    if (paneReg) paneReg.classList.toggle("hidden", !isReg);
    const formsWrap = doc.getElementById("azAuthFormsWrap");
    const pendCard = doc.getElementById("azAuthPendingCard");
    if (formsWrap) formsWrap.classList.remove("hidden");
    if (pendCard) pendCard.classList.add("hidden");
    setAuthFeedback("", false);
  }

  function bindAuthGateUi() {
    if (!doc || listenersBound) return;
    listenersBound = true;

    const tabL = doc.getElementById("azAuthTabLogin");
    const tabR = doc.getElementById("azAuthTabRegister");
    if (tabL) tabL.addEventListener("click", function () { switchAuthTab("login"); });
    if (tabR) tabR.addEventListener("click", function () { switchAuthTab("register"); });

    const toggleMaster = doc.getElementById("azAuthToggleMasterBtn");
    const masterBox = doc.getElementById("azAuthMasterPinBox");
    if (toggleMaster && masterBox) {
      toggleMaster.addEventListener("click", function () {
        masterBox.classList.toggle("hidden");
      });
    }

    const loginBtn = doc.getElementById("azAuthLoginBtn");
    if (loginBtn) {
      loginBtn.addEventListener("click", async function () {
        if (loginBtn.disabled) return;
        const pol = doc.getElementById("azAuthLoginPol")?.value || "";
        const pass = doc.getElementById("azAuthLoginPass")?.value || "";
        const origLabel = loginBtn.textContent;
        loginBtn.disabled = true;
        loginBtn.textContent = "SINCRONIZANDO...";
        try {
          const res = await loginOperator(pol, pass);
          if (!res.ok) setAuthFeedback(res.error || "Falha ao entrar.", true);
        } finally {
          loginBtn.disabled = false;
          loginBtn.textContent = origLabel;
        }
      });
    }

    const masterBtn = doc.getElementById("azAuthMasterPinBtn");
    if (masterBtn) {
      masterBtn.addEventListener("click", async function () {
        const pin = doc.getElementById("azAuthMasterPinInput")?.value || "";
        const res = await loginMasterAdmin(pin);
        if (!res.ok) setAuthFeedback(res.error || "PIN de Comando invalido.", true);
      });
    }

    const regBtn = doc.getElementById("azAuthRegBtn");
    if (regBtn) {
      regBtn.addEventListener("click", async function () {
        if (regBtn.disabled) return;
        const origLabel = regBtn.textContent;
        regBtn.disabled = true;
        regBtn.textContent = "ENVIANDO...";
        try {
          const res = await submitRegistration({
            name: doc.getElementById("azAuthRegName")?.value || "",
            policeNumber: doc.getElementById("azAuthRegPol")?.value || "",
            phone: doc.getElementById("azAuthRegPhone")?.value || "",
            iceContact: doc.getElementById("azAuthRegIce")?.value || "",
            password: doc.getElementById("azAuthRegPass")?.value || "",
            bloodType: doc.getElementById("azAuthRegBlood")?.value || "Não informado",
            allergies: doc.getElementById("azAuthRegAllergies")?.value || "",
            medicalConditions: doc.getElementById("azAuthRegMedCond")?.value || "",
            deviceRole: doc.getElementById("azAuthRegDeviceRole")?.value || "colete",
            recoveryPin: doc.getElementById("azAuthRegRecoveryPin")?.value || ""
          });
          if (!res.ok) setAuthFeedback(res.error || "Erro ao enviar cadastro.", true);
        } finally {
          regBtn.disabled = false;
          regBtn.textContent = origLabel;
        }
      });
    }

    const forgotBtn = doc.getElementById("azAuthForgotPassBtn");
    const resetBox = doc.getElementById("azAuthResetPassBox");
    const resetCancel = doc.getElementById("azAuthResetCancelBtn");
    const resetConfirm = doc.getElementById("azAuthResetConfirmBtn");
    if (forgotBtn && resetBox) {
      forgotBtn.addEventListener("click", function () {
        resetBox.classList.toggle("hidden");
        const loginPol = doc.getElementById("azAuthLoginPol")?.value || "";
        const rstPol = doc.getElementById("azAuthResetPolInput");
        if (rstPol && loginPol && !rstPol.value) rstPol.value = loginPol;
      });
    }
    if (resetCancel && resetBox) {
      resetCancel.addEventListener("click", function () {
        resetBox.classList.add("hidden");
      });
    }
    if (resetConfirm) {
      resetConfirm.addEventListener("click", async function () {
        if (resetConfirm.disabled) return;
        const origLabel = resetConfirm.textContent;
        resetConfirm.disabled = true;
        resetConfirm.textContent = "SALVANDO...";
        try {
          const pol = doc.getElementById("azAuthResetPolInput")?.value || "";
          const verifyCode = doc.getElementById("azAuthResetVerifyInput")?.value || "";
          const newPassword = doc.getElementById("azAuthResetNewPassInput")?.value || "";
          const directResetConfirmed = Boolean(doc.getElementById("azAuthResetDirectConfirm")?.checked);
          const res = await resetPasswordWithPin({
            policeNumber: pol,
            verifyCode: verifyCode,
            newPassword: newPassword,
            directResetConfirmed: directResetConfirmed
          });
          if (!res.ok) {
            setAuthFeedback(res.error || "Falha ao redefinir senha.", true);
            return;
          }
          if (resetBox) resetBox.classList.add("hidden");
          const lPol = doc.getElementById("azAuthLoginPol");
          const lPass = doc.getElementById("azAuthLoginPass");
          if (lPol) lPol.value = res.policeNumber;
          if (lPass) lPass.value = "";
          setAuthFeedback("Senha atualizada. Entre com a nova senha.", false);
        } finally {
          resetConfirm.disabled = false;
          resetConfirm.textContent = origLabel;
        }
      });
    }

    const loCancel = doc.getElementById("azLogoutCancelBtn");
    const loCloseX = doc.getElementById("azLogoutCloseXBtn");
    const loConfirm = doc.getElementById("azLogoutConfirmBtn");
    if (loCancel) loCancel.addEventListener("click", closeLogoutConfirm);
    if (loCloseX) loCloseX.addEventListener("click", closeLogoutConfirm);
    if (loConfirm) {
      loConfirm.addEventListener("click", function () {
        closeLogoutConfirm();
        forceRevokeCurrentSession("Sessao encerrada pelo operador.");
      });
    }

    const pendBack = doc.getElementById("azAuthPendingBackBtn");
    if (pendBack) {
      pendBack.addEventListener("click", function () {
        const cur = readSession();
        const savedPol = cur && cur.policeNumber ? cur.policeNumber : "";
        writeSession(null);
        switchAuthTab("login");
        const lPol = doc.getElementById("azAuthLoginPol");
        if (lPol && savedPol) lPol.value = savedPol;
      });
    }

    const curSess = readSession();
    if (curSess) {
      const reg = readRegistry();
      const rec = reg[curSess.policeNumber];
      if (isReauthExpired(curSess)) {
        triggerPeriodicReauthLock(curSess);
      } else if (curSess.role === "ADMIN" || (rec && rec.status === "AUTORIZADO")) {
        unlockAuthorizedSession(rec || curSess, { skipAccessBump: false, silentNotifyPrompt: true, preserveVerifyAt: curSess.lastPasswordVerifyAt || curSess.loggedAt });
      } else if (rec && (rec.status === "PENDENTE" || rec.status === "BLOQUEADO")) {
        showPendingScreen(rec);
      } else {
        doc.body.classList.add("az-auth-locked");
      }
    } else if (doc.getElementById("azAuthGate")) {
      doc.body.classList.add("az-auth-locked");
    }

    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("visibilitychange", function () {
        if (doc.hidden) return;
        ensureSysMqttConnected();
        const s = readSession();
        if (s && isReauthExpired(s)) triggerPeriodicReauthLock(s);
      });
    }

    ensureSysMqttConnected();
    if (typeof global.addEventListener === "function") {
      global.addEventListener("online", ensureSysMqttConnected);
      global.addEventListener("beforeunload", function () {
        const s = readSession();
        if (s && s.policeNumber) {
          const r = readRegistry()[s.policeNumber];
          if (r) publishUsageStatsToMqtt(r, false);
        }
      });
    }
  }

  function isSyntheticE2eRecord(rec) {
    if (!rec || typeof rec !== "object") return false;
    const pol = normPoliceNumber(rec.policeNumber || rec.pol || "");
    const name = String(rec.name || rec.qra || rec.indicativo || "").trim().toLowerCase();
    const phoneDigits = String(rec.phone || "").replace(/\D/g, "");
    const iceDigits = String(rec.iceContact || "").replace(/\D/g, "");
    return (
      pol === "8877665" ||
      name === "cb e2e" ||
      phoneDigits.endsWith("998887777") ||
      iceDigits.endsWith("977776666")
    );
  }

  function purgeSyntheticTestUsers() {
    let purgedCount = 0;
    try {
      const reg = readRegistry();
      let changed = false;
      Object.keys(reg).forEach(function (k) {
        if (k === "8877665" || isSyntheticE2eRecord(reg[k])) {
          delete reg[k];
          changed = true;
          purgedCount++;
        }
      });
      if (changed) writeRegistry(reg);
      const sess = readSession();
      if (sess && isSyntheticE2eRecord(sess)) {
        writeSession(null);
        purgedCount++;
      }
      if (global.localStorage) {
        const matesRaw = global.localStorage.getItem("az_guarnicao_mates_v1");
        if (matesRaw) {
          const mates = JSON.parse(matesRaw);
          if (Array.isArray(mates)) {
            const cleanMates = mates.filter(function (m) { return !isSyntheticE2eRecord(m); });
            if (cleanMates.length !== mates.length) {
              global.localStorage.setItem("az_guarnicao_mates_v1", JSON.stringify(cleanMates));
              purgedCount += (mates.length - cleanMates.length);
            }
          }
        }
      }
    } catch (_) {}
    return purgedCount;
  }

  purgeSyntheticTestUsers();

  if (doc) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", bindAuthGateUi);
    else bindAuthGateUi();
  }

  global.AzAuth = {
    __initialized: true,
    purgeSyntheticTestUsers: purgeSyntheticTestUsers,
    DEFAULT_MASTER_PIN_SHA256: DEFAULT_MASTER_PIN_SHA256,
    normPoliceNumber: normPoliceNumber,
    hashOperatorPassword: hashOperatorPassword,
    hashMasterPin: hashMasterPin,
    submitRegistration: submitRegistration,
    loginOperator: loginOperator,
    loginMasterAdmin: loginMasterAdmin,
    resetPasswordWithPin: resetPasswordWithPin,
    checkAuthorizationNow: checkAuthorizationNow,
    findOperatorByPoliceNumber: findOperatorByPoliceNumber,
    getReauthIntervalHours: getReauthIntervalHours,
    setReauthIntervalHours: setReauthIntervalHours,
    isReauthExpired: isReauthExpired,
    requestLogoutConfirm: requestLogoutConfirm,
    closeLogoutConfirm: closeLogoutConfirm,
    adminAuthorizeUser: adminAuthorizeUser,
    adminBlockUser: adminBlockUser,
    adminResetUserPin: adminResetUserPin,
    adminDeleteUser: adminDeleteUser,
    forceRevokeCurrentSession: forceRevokeCurrentSession,
    logout: function () { forceRevokeCurrentSession("Sessao encerrada pelo operador."); },
    isAuthenticated: isAuthenticated,
    isAdmin: isAdmin,
    getCurrentSession: getCurrentSession,
    getRegisteredUsers: getRegisteredUsers,
    switchAuthTab: switchAuthTab,
    renderAdminPanel: renderAdminPanel,
    renderAphEfetivoHealthCards: renderAphEfetivoHealthCards,
    buildOperatorHealthCardHtml: buildOperatorHealthCardHtml,
    handleSysMqttMessage: handleSysMqttMessage,
    syncUi: function () {
      renderAuthHeaderBadge();
      renderAdminPanel();
      renderAphEfetivoHealthCards();
      const rhSel = doc && doc.getElementById("azCfgReauthHoursSelect");
      if (rhSel) rhSel.value = String(getReauthIntervalHours());
    }
  };
})(typeof window !== "undefined" ? window : globalThis);