/* ==========================================================================
   AZIMUTE — www/js/modules/safety/auth-access.js
   Autenticacao SHA-256, Cadastro com Cartao de Saude, Autorizacao via MQTT Retained
   e Painel Admin de Gestao de Efetivo & Metricas de Uso.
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
      setAuthFeedback("Confirme sua senha para continuar o turno (reautenticacao periodica).", true);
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
        name: "OPERADOR " + pol,
        qra: "OP " + pol,
        phone: "",
        iceContact: "",
        passwordHash: "",
        bloodType: "Não informado",
        allergies: "Nenhuma",
        medicalConditions: "",
        role: "OPERADOR",
        status: "PENDENTE",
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
  function publishRetained(topic, payloadObjOrEmpty) {
    if (!sysMqttClient || !sysMqttClient.isConnected()) return false;
    const payload = payloadObjOrEmpty === "" ? "" : JSON.stringify(payloadObjOrEmpty);
    return sysMqttClient.publish(topic, payload, { retain: true });
  }

  function publishUserRecordToMqtt(rec) {
    if (!rec || !rec.policeNumber) return;
    const pol = normPoliceNumber(rec.policeNumber);
    publishRetained(SYS_TOPIC_USERS + pol, {
      policeNumber: pol,
      name: rec.name || ("OPERADOR " + pol),
      qra: rec.qra || rec.name || pol,
      phone: rec.phone || "",
      iceContact: rec.iceContact || "",
      passwordHash: rec.passwordHash || "",
      bloodType: normBlood(rec.bloodType),
      allergies: rec.allergies || "Nenhuma",
      medicalConditions: rec.medicalConditions || "",
      role: rec.role || "OPERADOR",
      createdAt: Number(rec.createdAt || Date.now()),
      updatedAt: Number(rec.updatedAt || Date.now())
    });
  }

  function publishAuthStatusToMqtt(pol, status, reviewedBy) {
    const cleanPol = normPoliceNumber(pol);
    if (!cleanPol) return;
    publishRetained(SYS_TOPIC_AUTH + cleanPol, {
      policeNumber: cleanPol,
      status: status,
      reviewedBy: reviewedBy || "COMANDO",
      updatedAt: Date.now()
    });
  }

  function publishUsageStatsToMqtt(rec, isOnline) {
    if (!rec || !rec.policeNumber) return;
    const cleanPol = normPoliceNumber(rec.policeNumber);
    publishRetained(SYS_TOPIC_STATS + cleanPol, {
      policeNumber: cleanPol,
      accessCount: Number(rec.accessCount || 0),
      lastAccessAt: Number(rec.lastAccessAt || 0),
      totalMinutes: Number(rec.totalMinutes || 0),
      online: Boolean(isOnline),
      deviceId: getDeviceId(),
      updatedAt: Date.now()
    });
  }

  function handleSysMqttMessage(topic, payloadText) {
    if (!topic) return;
    if (!payloadText) {
      // Payload vazio em topic retained indica exclusao de registro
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
      if (Number(data.updatedAt || 0) >= Number(rec.updatedAt || 0) || !rec.name) {
        rec.name = String(data.name || rec.name || ("OPERADOR " + pol)).trim();
        rec.qra = String(data.qra || rec.name || pol).trim();
        rec.phone = String(data.phone || rec.phone || "").trim();
        rec.iceContact = String(data.iceContact || rec.iceContact || "").trim();
        if (data.passwordHash) rec.passwordHash = String(data.passwordHash);
        rec.bloodType = normBlood(data.bloodType || rec.bloodType);
        rec.allergies = String(data.allergies || rec.allergies || "Nenhuma").trim();
        rec.medicalConditions = String(data.medicalConditions || rec.medicalConditions || "").trim();
        rec.role = data.role === "ADMIN" ? "ADMIN" : "OPERADOR";
        rec.createdAt = Number(data.createdAt || rec.createdAt || Date.now());
        rec.updatedAt = Number(data.updatedAt || Date.now());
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
        return;
      }
      if (nextSt === "AUTORIZADO" || nextSt === "PENDENTE" || nextSt === "BLOQUEADO") {
        rec.status = nextSt;
        rec.updatedAt = Math.max(Number(rec.updatedAt || 0), Number(data.updatedAt || Date.now()));
        writeRegistry(reg);
        const curSess = readSession();
        if (curSess && curSess.policeNumber === pol && curSess.role !== "ADMIN") {
          if (nextSt === "AUTORIZADO") {
            unlockAuthorizedSession(rec, { skipAccessBump: curSess.status === "AUTORIZADO" });
          } else if (nextSt === "BLOQUEADO") {
            forceRevokeCurrentSession("Sua sessao foi encerrada pelo Comando.");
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

    renderAdminPanel();
    renderAphEfetivoHealthCards();
    syncOperatorAccountFromAuth(readSession());
  }

  function ensureSysMqttConnected() {
    if (global.navigator && global.navigator.webdriver) return;
    if (global.navigator && global.navigator.onLine === false) return;
    if (!global.AzTransport || typeof global.AzTransport.createMqttClient !== "function") return;
    if (sysMqttClient && sysMqttClient.isConnected()) return;

    if (!sysMqttClient) {
      sysMqttClient = global.AzTransport.createMqttClient({
        clientIdPrefix: "az_sys",
        keepAliveSec: 60,
        pingIntervalMs: 28000,
        reconnectDelayMs: 5000,
        canConnect: function () {
          if (global.navigator && global.navigator.webdriver) return false;
          if (global.navigator && global.navigator.onLine === false) return false;
          return true;
        },
        shouldReconnect: function () { return true; },
        getTopics: function () {
          return [
            { topic: "azimute/sys/users/#", qos: 0 },
            { topic: "azimute/sys/auth/#", qos: 0 },
            { topic: "azimute/sys/stats/#", qos: 0 }
          ];
        },
        onConnack: function () {
          const sess = readSession();
          if (sess && sess.policeNumber) {
            const reg = readRegistry();
            const rec = reg[sess.policeNumber];
            if (rec) {
              publishUserRecordToMqtt(rec);
              publishUsageStatsToMqtt(rec, sess.status === "AUTORIZADO" || sess.role === "ADMIN");
            }
          }
        },
        onPublish: handleSysMqttMessage
      });
    }
    sysMqttClient.connect();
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
      if (rec.deviceRole && typeof global.AzOperatorAccount.setDeviceRole === "function") {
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
    if (pendMsg) {
      pendMsg.textContent = messageOverride || (
        (rec && rec.status === "BLOQUEADO")
          ? "Acesso desautorizado pelo Comando."
          : "Cadastro enviado. Aguardando autorização do Comando."
      );
    }
    if (pendMeta && rec) {
      pendMeta.textContent = (rec.name || "Operador") + " • Nº Polícia " + (rec.policeNumber || pol);
    }
    ensureSysMqttConnected();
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
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.classList.remove("hidden");
    el.textContent = msg;
    el.style.color = isError ? "#FCA5A5" : "#4ADE80";
    el.style.borderColor = isError ? "#EF4444" : "#22C55E";
  }

  /* -------------------- Operacoes Publicas: Cadastro, Login, Admin -------------------- */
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
    if (!pol || pol.length < 3) return { ok: false, error: "Informe um Numero de Policia valido." };
    if (!phone || phone.replace(/\D/g, "").length < 8) return { ok: false, error: "Informe um Telefone valido." };
    if (!pass || pass.length < 4) return { ok: false, error: "Crie uma senha com pelo menos 4 caracteres." };

    const reg = readRegistry();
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
    publishAuthStatusToMqtt(pol, rec.status, "CADASTRO_INICIAL");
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
    if (!pol || !pass) return { ok: false, error: "Preencha Numero de Policia e Senha." };

    const reg = readRegistry();
    const rec = reg[pol];
    if (!rec || !rec.passwordHash) {
      return { ok: false, error: "Operador nao encontrado neste aparelho. Solicite cadastro ou aguarde sincronizacao." };
    }
    const candidateHash = await hashOperatorPassword(pol, pass);
    if (candidateHash !== rec.passwordHash) {
      return { ok: false, error: "Senha incorreta." };
    }
    if (rec.status === "PENDENTE") {
      showPendingScreen(rec);
      return { ok: false, status: "PENDENTE", error: "Cadastro pendente de autorizacao do Comando." };
    }
    if (rec.status === "BLOQUEADO") {
      showPendingScreen(rec, "Acesso desautorizado pelo Comando.");
      return { ok: false, status: "BLOQUEADO", error: "Acesso desautorizado pelo Comando." };
    }
    const sess = unlockAuthorizedSession(rec);
    return { ok: true, status: "AUTORIZADO", session: sess, user: rec };
  }

  async function resetPasswordWithPin(opts) {
    const o = opts || {};
    const pol = normPoliceNumber(o.policeNumber);
    const code = String(o.verifyCode || "").trim();
    const newPass = String(o.newPassword || "");
    if (!pol || pol.length < 3) return { ok: false, error: "Informe um Numero de Policia valido." };
    if (!code) return { ok: false, error: "Informe o PIN de recuperacao ou 4 ultimos digitos do telefone." };
    if (!newPass || newPass.length < 4) return { ok: false, error: "A nova senha precisa de pelo menos 4 caracteres." };

    const reg = readRegistry();
    const rec = reg[pol];
    if (!rec) return { ok: false, error: "Perfil nao encontrado neste aparelho." };

    const candHash = await hashRecoveryCode(pol, code);
    const phoneLast4 = String(rec.phone || "").replace(/\D/g, "").slice(-4);
    const iceLast4 = String(rec.iceContact || "").replace(/\D/g, "").slice(-4);
    const cleanCodeDigits = code.replace(/\D/g, "");
    const matchCustom = Boolean(rec.recoveryHash && candHash === rec.recoveryHash);
    const matchPhone = Boolean((phoneLast4 && cleanCodeDigits === phoneLast4) || (iceLast4 && cleanCodeDigits === iceLast4));
    if (!matchCustom && !matchPhone) {
      return { ok: false, error: "PIN ou verificacao de telefone nao confere." };
    }
    rec.passwordHash = await hashOperatorPassword(pol, newPass);
    rec.updatedAt = Date.now();
    reg[pol] = rec;
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishUserRecordToMqtt(rec);
    return { ok: true, policeNumber: pol };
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
    const pol = normPoliceNumber(customPol || "COMANDO01") || "COMANDO01";
    const reg = readRegistry();
    const rec = ensureDefaultRecord(reg, pol);
    rec.name = String(customName || rec.name || "COMANDO MASTER").trim();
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
    rec.status = "AUTORIZADO";
    rec.updatedAt = Date.now();
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishAuthStatusToMqtt(pol, "AUTORIZADO", (readSession() && readSession().policeNumber) || "COMANDO");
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
    rec.status = "BLOQUEADO";
    rec.online = false;
    rec.updatedAt = Date.now();
    writeRegistry(reg);
    ensureSysMqttConnected();
    publishAuthStatusToMqtt(pol, "BLOQUEADO", (readSession() && readSession().policeNumber) || "COMANDO");
    publishUsageStatsToMqtt(rec, false);
    const curSess = readSession();
    if (curSess && curSess.policeNumber === pol && curSess.role !== "ADMIN") {
      forceRevokeCurrentSession("Sua sessao foi encerrada pelo Comando.");
    }
    renderAdminPanel();
    renderAphEfetivoHealthCards();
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
    return [
      '<div class="az-health-efetivo-card" style="background:#0D0D0D;border:1.5px solid #C5A869;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;">',
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">',
          '<div style="min-width:0;">',
            '<strong style="font-size:13px;font-weight:900;color:#FFFFFF;display:block;">' + escapeHtml(u.name || u.qra || "OPERADOR") + '</strong>',
            '<span style="font-size:10px;font-family:monospace;color:#C5A869;">N. Policia: ' + escapeHtml(u.policeNumber || "--") + '</span>',
          '</div>',
          '<span style="font-size:13px;font-weight:900;color:' + bloodColor + ';background:#161616;border:1.5px solid ' + bloodColor + ';border-radius:8px;padding:3px 9px;font-family:monospace;">' + escapeHtml(blood) + '</span>',
        '</div>',
        '<div style="font-size:11px;font-family:monospace;color:#F3F4F6;background:#161616;border:1px solid #2A2820;border-radius:8px;padding:6px 8px;line-height:1.45;">',
          '<div><strong style="color:#FBBF24;">Alergias:</strong> ' + escapeHtml(u.allergies || "Nenhuma") + '</div>',
          '<div><strong style="color:#C5A869;">Condicoes / Med.:</strong> ' + escapeHtml(u.medicalConditions || "Sem restricoes") + '</div>',
        '</div>',
        '<div style="display:flex;gap:6px;flex-wrap:wrap;">',
          (telHref
            ? '<a href="' + telHref + '" style="min-height:44px;flex:1;min-width:140px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #22C55E;color:#4ADE80;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;">Ligar: ' + escapeHtml(u.phone) + '</a>'
            : '<span style="font-size:10px;color:#9CA3AF;">Telefone: ' + escapeHtml(u.phone || "--") + '</span>'),
          (iceHref
            ? '<a href="' + iceHref + '" style="min-height:44px;flex:1;min-width:140px;padding:0 10px;border-radius:8px;background:#1A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;text-decoration:none;">ICE: ' + escapeHtml(u.iceContact) + '</a>'
            : ''),
        '</div>',
      '</div>'
    ].join("");
  }

  function renderAphEfetivoHealthCards() {
    if (!doc) return;
    const listEl = doc.getElementById("aphEfetivoHealthCardList");
    if (!listEl) return;
    const users = getRegisteredUsers("AUTORIZADO");
    if (!users.length) {
      listEl.innerHTML = '<p style="font-size:11px;color:#9CA3AF;font-style:italic;">Nenhum operador autorizado cadastrado ainda.</p>';
      return;
    }
    listEl.innerHTML = users.map(buildOperatorHealthCardHtml).join("");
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
      listEl.innerHTML = '<div style="padding:12px;border:1px dashed #3A362C;border-radius:10px;text-align:center;font-size:11px;color:#9CA3AF;">Nenhum cadastro neste filtro (' + escapeHtml(adminFilter) + ').</div>';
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
              '<span style="font-size:10px;font-family:monospace;color:#C5A869;">N. Pol: ' + escapeHtml(u.policeNumber) + ' • ABO: ' + escapeHtml(normBlood(u.bloodType)) + '</span>',
            '</div>',
            '<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">',
              '<span style="font-size:9.5px;font-weight:900;padding:2px 7px;border-radius:6px;border:1px solid ' + onlineCol + ';color:' + onlineCol + ';">' + (u.online ? "ONLINE" : "OFFLINE") + '</span>',
              '<span style="font-size:9.5px;font-weight:900;padding:2px 7px;border-radius:6px;border:1px solid ' + stCol + ';color:' + stCol + ';">' + escapeHtml(st) + '</span>',
            '</div>',
          '</div>',
          '<div style="font-size:10px;font-family:monospace;color:#D1D5DB;display:flex;flex-wrap:wrap;gap:10px;">',
            '<span>Acessos: <strong style="color:#FFF;">' + count + '</strong></span>',
            '<span>Ultimo: <strong style="color:#FFF;">' + formatLastAccess(u.lastAccessAt) + '</strong></span>',
            '<span>Uso: <strong style="color:#C5A869;">' + mins + ' min</strong></span>',
          '</div>',
          '<div style="display:flex;flex-wrap:wrap;gap:6px;">',
            (st !== "AUTORIZADO"
              ? '<button type="button" data-admin-act="auth" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;flex:1;min-width:92px;border-radius:8px;background:#14311E;border:1px solid #22C55E;color:#4ADE80;font-size:10.5px;font-weight:900;cursor:pointer;">AUTORIZAR</button>'
              : ''),
            (st !== "BLOQUEADO" && u.role !== "ADMIN"
              ? '<button type="button" data-admin-act="block" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;flex:1;min-width:110px;border-radius:8px;background:#2A1215;border:1px solid #EF4444;color:#FCA5A5;font-size:10.5px;font-weight:900;cursor:pointer;">DESAUTORIZAR</button>'
              : ''),
            (u.role !== "ADMIN"
              ? '<button type="button" data-admin-act="delete" data-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;padding:0 12px;border-radius:8px;background:#161616;border:1px solid #4B5563;color:#D1D5DB;font-size:10.5px;font-weight:800;cursor:pointer;">EXCLUIR</button>'
              : ''),
          '</div>',
        '</div>'
      ].join("");
    }).join("");

    listEl.querySelectorAll("[data-admin-act]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const act = btn.getAttribute("data-admin-act");
        const pol = btn.getAttribute("data-pol");
        if (act === "auth") adminAuthorizeUser(pol);
        else if (act === "block") adminBlockUser(pol);
        else if (act === "delete") adminDeleteUser(pol);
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
      tabLogin.style.background = !isReg ? "#C5A869" : "#161616";
      tabLogin.style.color = !isReg ? "#010101" : "#E5E7EB";
    }
    if (tabReg) {
      tabReg.classList.toggle("is-active", isReg);
      tabReg.style.background = isReg ? "#C5A869" : "#161616";
      tabReg.style.color = isReg ? "#010101" : "#E5E7EB";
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
        const pol = doc.getElementById("azAuthLoginPol")?.value || "";
        const pass = doc.getElementById("azAuthLoginPass")?.value || "";
        const res = await loginOperator(pol, pass);
        if (!res.ok) setAuthFeedback(res.error || "Falha ao entrar.", true);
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
        const pol = doc.getElementById("azAuthResetPolInput")?.value || "";
        const verifyCode = doc.getElementById("azAuthResetVerifyInput")?.value || "";
        const newPassword = doc.getElementById("azAuthResetNewPassInput")?.value || "";
        const res = await resetPasswordWithPin({ policeNumber: pol, verifyCode: verifyCode, newPassword: newPassword });
        if (!res.ok) {
          setAuthFeedback(res.error || "Falha ao redefinir senha.", true);
          return;
        }
        if (resetBox) resetBox.classList.add("hidden");
        const lPol = doc.getElementById("azAuthLoginPol");
        const lPass = doc.getElementById("azAuthLoginPass");
        if (lPol) lPol.value = res.policeNumber;
        if (lPass) lPass.value = "";
        setAuthFeedback("Senha redefinida com sucesso. Entre com a nova senha.", false);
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
        writeSession(null);
        switchAuthTab("login");
      });
    }

    // Restaura sessao existente no boot respeitando reautenticacao periodica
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
        const s = readSession();
        if (s && isReauthExpired(s)) triggerPeriodicReauthLock(s);
      });
    }

    ensureSysMqttConnected();
    if (typeof global.addEventListener === "function") {
      global.addEventListener("beforeunload", function () {
        const s = readSession();
        if (s && s.policeNumber) {
          const r = readRegistry()[s.policeNumber];
          if (r) publishUsageStatsToMqtt(r, false);
        }
      });
    }
  }

  if (doc) {
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", bindAuthGateUi);
    else bindAuthGateUi();
  }

  global.AzAuth = {
    __initialized: true,
    DEFAULT_MASTER_PIN_SHA256: DEFAULT_MASTER_PIN_SHA256,
    normPoliceNumber: normPoliceNumber,
    hashOperatorPassword: hashOperatorPassword,
    hashMasterPin: hashMasterPin,
    submitRegistration: submitRegistration,
    loginOperator: loginOperator,
    loginMasterAdmin: loginMasterAdmin,
    resetPasswordWithPin: resetPasswordWithPin,
    findOperatorByPoliceNumber: findOperatorByPoliceNumber,
    getReauthIntervalHours: getReauthIntervalHours,
    setReauthIntervalHours: setReauthIntervalHours,
    isReauthExpired: isReauthExpired,
    requestLogoutConfirm: requestLogoutConfirm,
    closeLogoutConfirm: closeLogoutConfirm,
    adminAuthorizeUser: adminAuthorizeUser,
    adminBlockUser: adminBlockUser,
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
