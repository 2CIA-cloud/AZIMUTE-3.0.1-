/* AZIMUTE — Cadastro Unico (Colete + Bolso), Ficha Medica APH/MARCH, Operadores Recorrentes Offline e Sincronizacao Multi-Dispositivo */
(function initAzOperatorAccount(global) {
  "use strict";

  const doc = global.document;
  const ACCOUNT_STORE_KEY = "az_operator_account_v1";
  const ROLE_LOCAL_KEY = "az_operator_device_role_v1";
  const DEVICE_ID_KEY = "az_operator_device_id_v1";
  const ROSTER_STORE_KEY = "az_recurrent_roster_v1";
  const OCR_HISTORY_KEY = "az_photo_num_history_v1";
  const EMERG_CFG_KEY = "az_emergency_cfg_v1";
  const STEALTH_CFG_KEY = "az_stealth_rec_cfg_v1";
  const BC_NAME = "azimute_account_sync_v1";
  const MAX_ROSTER = 80;
  const MAX_OCR_SYNC = 40;

  const ROLE_META = {
    colete: {
      id: "colete",
      label: "Secundário",
      shortLabel: "Secundário",
      desc: "Aparelho secundário: transmissão ao vivo, voz/emergência e envio automático para o aparelho primário."
    },
    bolso: {
      id: "bolso",
      label: "Primário",
      shortLabel: "Primário",
      desc: "Aparelho primário: espelha contatos, palavra-chave, histórico OCR, guarnição e fichas médicas offline."
    },
    pc: {
      id: "pc",
      label: "Base / PC",
      shortLabel: "Base / PC",
      desc: "Computador / base fixa para despacho, rastreio de aparelhos e coordenação."
    }
  };

  let syncChannel = null;
  let syncMqttClient = null;
  let applyingRemoteSync = false;
  let pendingSyncTimer = null;

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c;
    });
  }

  function normFold(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();
  }

  function getOrCreateDeviceId() {
    try {
      const existing = global.localStorage && global.localStorage.getItem(DEVICE_ID_KEY);
      if (existing) return existing;
      const created = "dev_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 8);
      if (global.localStorage) global.localStorage.setItem(DEVICE_ID_KEY, created);
      return created;
    } catch (_) {
      return "dev_local";
    }
  }

  function normalizeRole(role) {
    const r = String(role || "").toLowerCase();
    if (r === "bolso") return "bolso";
    if (r === "pc") return "pc";
    return "colete";
  }

  function getDeviceRole() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(ROLE_LOCAL_KEY);
      if (raw) return normalizeRole(raw);
      const acc = getAccount();
      const devId = getOrCreateDeviceId();
      if (acc && acc.devices && acc.devices[devId] && acc.devices[devId].role) {
        return normalizeRole(acc.devices[devId].role);
      }
    } catch (_) {}
    return "colete";
  }

  function getDeviceRoleInfo() {
    return ROLE_META[getDeviceRole()] || ROLE_META.colete;
  }

  function normalizeContactsList(raw) {
    if (Array.isArray(raw)) {
      return Array.from(new Set(raw.map(function (c) {
        return String(c || "").replace(/[^\d+]/g, "").trim();
      }).filter(function (c) { return c.length >= 3; })));
    }
    if (typeof raw === "string") {
      return Array.from(new Set(raw.split(/[,;\n\r]+/).map(function (c) {
        return String(c || "").replace(/[^\d+]/g, "").trim();
      }).filter(function (c) { return c.length >= 3; })));
    }
    return [];
  }

  function normalizePhoneStr(val) {
    return String(val || "").replace(/[^\d+\s()-]/g, "").trim().slice(0, 28);
  }

  function formatTelHref(val) {
    const clean = String(val || "").replace(/[^\d+]/g, "");
    return clean.length >= 3 ? ("tel:" + clean) : "";
  }

  function normalizeBloodType(val) {
    const clean = String(val || "").trim().toUpperCase().replace(/\s+/g, "");
    const valid = ["O+", "O-", "A+", "A-", "B+", "B-", "AB+", "AB-", "NI"];
    return valid.includes(clean) ? clean : "NI";
  }

  function defaultAccountState() {
    return {
      loggedIn: false,
      accountId: "",
      syncHash: "",
      syncPassLen: 0,
      updatedAt: 0,
      rev: 0,
      profile: {
        indicativo: "",
        unitBpmCia: "",
        phone: "",
        bloodType: "NI",
        allergies: "",
        medicalConditions: "",
        emergencyContacts: [],
        ifakSummary: [],
        medicalVisibility: {
          bloodType: "guarnicao",
          allergies: "guarnicao",
          medicalConditions: "guarnicao",
          emergencyContacts: "guarnicao",
          ifak: "guarnicao"
        },
        shareMedicalMode: "guarnicao",
        stealthKeyword: "PEDRÃO"
      },
      devices: {}
    };
  }

  function sanitizeAccount(raw) {
    const def = defaultAccountState();
    const src = raw && typeof raw === "object" ? raw : {};
    const p = src.profile && typeof src.profile === "object" ? src.profile : {};
    const kw = String(p.stealthKeyword || "PEDRÃO").trim();
    return {
      loggedIn: Boolean(src.loggedIn && src.accountId),
      accountId: String(src.accountId || "").trim().toLowerCase(),
      syncHash: String(src.syncHash || ""),
      syncPassLen: Number(src.syncPassLen || 0),
      updatedAt: Number(src.updatedAt || 0),
      rev: Number(src.rev || 0),
      profile: {
        indicativo: (/^(OPERADOR\s+)?COMANDO01$|^COMANDO\s+MASTER$/i.test(String(p.indicativo || "").trim()) ? "ADMINISTRADOR" : String(p.indicativo || "").trim().toUpperCase().slice(0, 28)),
        unitBpmCia: String(p.unitBpmCia || "").trim().slice(0, 48),
        phone: normalizePhoneStr(p.phone || ""),
        bloodType: normalizeBloodType(p.bloodType),
        allergies: String(p.allergies || "").trim().slice(0, 140),
        medicalConditions: String(p.medicalConditions || "").trim().slice(0, 180),
        emergencyContacts: normalizeContactsList(p.emergencyContacts),
        ifakSummary: Array.isArray(p.ifakSummary) ? p.ifakSummary.slice(0, 12) : [],
        medicalVisibility: Object.assign({
          bloodType: "guarnicao",
          allergies: "guarnicao",
          medicalConditions: "guarnicao",
          emergencyContacts: "guarnicao",
          ifak: "guarnicao"
        }, p.medicalVisibility && typeof p.medicalVisibility === "object" ? p.medicalVisibility : {}),
        shareMedicalMode: p.shareMedicalMode === "emergencia_only" ? "emergencia_only" : "guarnicao",
        stealthKeyword: kw.length >= 3 ? kw : "PEDRÃO"
      },
      devices: src.devices && typeof src.devices === "object" ? src.devices : {}
    };
  }

  function computeSyncSecretHash(accountId, syncPass) {
    const idClean = String(accountId || "").trim().toLowerCase();
    const pwClean = String(syncPass || "").trim();
    if (!idClean || !pwClean) return "";
    if (global.AzCrypto && typeof global.AzCrypto.hashPassSync === "function") {
      return global.AzCrypto.hashPassSync(idClean, pwClean);
    }
    if (global.AzCrypto && typeof global.AzCrypto.sha256HexSync === "function") {
      return global.AzCrypto.sha256HexSync("AZACCT|" + idClean + "|" + pwClean);
    }
    return idClean + "::" + pwClean;
  }

  function readLocalSyncSecretKey() {
    try {
      const pass = global.localStorage && global.localStorage.getItem("az_acct_sync_secret_v1");
      const acc = getAccount();
      if (!acc.accountId || !pass) return acc.syncHash || "az_local_default";
      return acc.accountId + "::" + pass;
    } catch (_) {
      return "az_local_default";
    }
  }

  function getAccount() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(ACCOUNT_STORE_KEY);
      const parsed = raw ? sanitizeAccount(JSON.parse(raw)) : defaultAccountState();
      if (!parsed.profile.indicativo && global.localStorage) {
        const qra = global.localStorage.getItem("az_tac_my_qra");
        if (qra) parsed.profile.indicativo = qra.trim().toUpperCase();
      }
      if (parsed.profile.indicativo && parsed.profile.indicativo.indexOf("-") === -1 && parsed.profile.funcao) {
        parsed.profile.indicativo = parsed.profile.indicativo + " - " + String(parsed.profile.funcao).toUpperCase();
      }
      if (parsed.profile.emergencyContacts.length === 0 && global.localStorage) {
        const emRaw = global.localStorage.getItem(EMERG_CFG_KEY);
        if (emRaw) {
          const emParsed = JSON.parse(emRaw);
          if (emParsed && Array.isArray(emParsed.contacts)) {
            parsed.profile.emergencyContacts = normalizeContactsList(emParsed.contacts);
          }
        }
      }
      return parsed;
    } catch (_) {
      return defaultAccountState();
    }
  }

  function getProfile() {
    return getAccount().profile;
  }

  function mirrorProfileToSubmodules(acct) {
    const p = acct.profile;
    try {
      if (global.localStorage && p.indicativo) {
        global.localStorage.setItem("az_tac_my_qra", p.indicativo);
      }
      if (global.AzTac && global.AzTac.tac && p.indicativo) {
        global.AzTac.tac.myQra = p.indicativo;
      }
      if (doc) {
        ["azMyQraInput", "azWaQraInput", "azCommsQraInput"].forEach(function (id) {
          const el = doc.getElementById(id);
          if (el && p.indicativo && !el.value) el.value = p.indicativo;
        });
      }
      // Sincroniza contatos de emergencia + palavra-chave de gravacao diretamente no AzSafety
      if (global.AzSafety && typeof global.AzSafety.saveEmergencyConfig === "function") {
        global.AzSafety.saveEmergencyConfig({ contacts: p.emergencyContacts }, { skipAccountMirror: true });
      } else if (global.localStorage) {
        let em = {};
        try { em = JSON.parse(global.localStorage.getItem(EMERG_CFG_KEY) || "{}") || {}; } catch (_) {}
        em.contacts = p.emergencyContacts;
        global.localStorage.setItem(EMERG_CFG_KEY, JSON.stringify(em));
      }
      if (global.AzSafety && typeof global.AzSafety.saveRecordingConfig === "function") {
        global.AzSafety.saveRecordingConfig({ customKeyword: p.stealthKeyword }, { skipAccountMirror: true });
      } else if (global.localStorage) {
        let st = {};
        try { st = JSON.parse(global.localStorage.getItem(STEALTH_CFG_KEY) || "{}") || {}; } catch (_) {}
        st.customKeyword = p.stealthKeyword;
        global.localStorage.setItem(STEALTH_CFG_KEY, JSON.stringify(st));
      }
    } catch (_) {}
  }

  async function persistAccountBundle(acct, opts) {
    const clean = sanitizeAccount(acct);
    const o = opts || {};
    try {
      if (global.localStorage) {
        global.localStorage.setItem(ACCOUNT_STORE_KEY, JSON.stringify(clean));
      }
    } catch (_) {}
    mirrorProfileToSubmodules(clean);
    syncAccountUiAll();
    try {
      if (global.AzIdb && typeof global.AzIdb.put === "function") {
        await global.AzIdb.put("sim_logs", { id: ACCOUNT_STORE_KEY, data: clean });
      }
      if (global.AzIdb && typeof global.AzIdb.saveState === "function") {
        await global.AzIdb.saveState(ACCOUNT_STORE_KEY, clean, false);
      }
    } catch (_) {}
    if (!o.skipBroadcast && !applyingRemoteSync && clean.loggedIn) {
      scheduleMultiDeviceSyncPush();
    }
    return clean;
  }

  async function hydrateFromIdbIfNewer() {
    try {
      let idbCandidate = null;
      if (global.AzIdb && typeof global.AzIdb.loadState === "function") {
        idbCandidate = await global.AzIdb.loadState(ACCOUNT_STORE_KEY, ACCOUNT_STORE_KEY);
      }
      if (!idbCandidate && global.AzIdb && typeof global.AzIdb.get === "function") {
        const rec = await global.AzIdb.get("sim_logs", ACCOUNT_STORE_KEY);
        if (rec && rec.data) idbCandidate = rec.data;
      }
      if (idbCandidate) {
        const idbAcc = sanitizeAccount(idbCandidate);
        const lsAcc = getAccount();
        if (idbAcc.updatedAt > lsAcc.updatedAt) {
          await persistAccountBundle(idbAcc, { skipBroadcast: true });
        }
      }
      if (global.AzIdb && typeof global.AzIdb.loadState === "function") {
        const savedRole = await global.AzIdb.loadState(ROLE_LOCAL_KEY, ROLE_LOCAL_KEY);
        if (savedRole && global.localStorage && !global.localStorage.getItem(ROLE_LOCAL_KEY)) {
          global.localStorage.setItem(ROLE_LOCAL_KEY, normalizeRole(savedRole));
        }
      }
      if (global.AzIdb && typeof global.AzIdb.get === "function") {
        const rRec = await global.AzIdb.get("sim_logs", ROSTER_STORE_KEY);
        if (rRec && Array.isArray(rRec.items) && rRec.items.length > 0) {
          mergeRecurrentRosterItems(rRec.items, { skipSync: true });
        }
      }
    } catch (_) {}
    syncAccountUiAll();
  }

  function setDeviceRole(roleId) {
    const role = normalizeRole(roleId);
    try {
      if (global.localStorage) global.localStorage.setItem(ROLE_LOCAL_KEY, role);
      if (global.AzIdb && typeof global.AzIdb.saveState === "function") {
        global.AzIdb.saveState(ROLE_LOCAL_KEY, role, false);
      }
    } catch (_) {}
    const acc = getAccount();
    const devId = getOrCreateDeviceId();
    acc.devices = acc.devices || {};
    acc.devices[devId] = {
      role: role,
      label: ROLE_META[role].shortLabel,
      updatedAt: Date.now()
    };
    acc.updatedAt = Date.now();
    acc.rev = (acc.rev || 0) + 1;
    persistAccountBundle(acc, { skipBroadcast: false });
    return ROLE_META[role];
  }

  async function registerOrLogin(params) {
    const p = params || {};
    const accountId = String(p.accountId || "").trim().toLowerCase();
    const syncPass = String(p.syncPass || "").trim();
    if (!accountId || !syncPass || syncPass.length < 4) {
      return { ok: false, error: "Informe ID da Conta (indicativo/email) e Senha de Sincronizacao (min. 4 caracteres)." };
    }
    const existing = getAccount();
    const hash = computeSyncSecretHash(accountId, syncPass);
    if (existing.loggedIn && existing.accountId === accountId && existing.syncHash && existing.syncHash !== hash && !p.forceReset) {
      return { ok: false, error: "Senha incorreta para esta conta em cache local." };
    }

    try {
      if (global.localStorage) global.localStorage.setItem("az_acct_sync_secret_v1", syncPass);
    } catch (_) {}

    const devId = getOrCreateDeviceId();
    const chosenRole = normalizeRole(p.deviceRole || getDeviceRole());
    try {
      if (global.localStorage) global.localStorage.setItem(ROLE_LOCAL_KEY, chosenRole);
    } catch (_) {}

    const next = Object.assign({}, existing, {
      loggedIn: true,
      accountId: accountId,
      syncHash: hash,
      syncPassLen: syncPass.length,
      updatedAt: Date.now(),
      rev: (existing.rev || 0) + 1,
      profile: Object.assign({}, existing.profile, p.profile || {}),
      devices: Object.assign({}, existing.devices || {})
    });
    next.devices[devId] = {
      role: chosenRole,
      label: ROLE_META[chosenRole].shortLabel,
      updatedAt: Date.now()
    };
    const saved = await persistAccountBundle(next, { skipBroadcast: false });
    ensureAccountSyncTransport();
    await pushAccountSyncSnapshot();
    return { ok: true, account: saved, deviceRole: ROLE_META[chosenRole] };
  }

  async function saveProfile(partialProfile, opts) {
    const cur = getAccount();
    const mergedProfile = Object.assign({}, cur.profile, partialProfile || {});
    if (partialProfile && partialProfile.phone !== undefined) {
      mergedProfile.phone = normalizePhoneStr(partialProfile.phone);
    }
    if (partialProfile && partialProfile.emergencyContacts !== undefined) {
      mergedProfile.emergencyContacts = normalizeContactsList(partialProfile.emergencyContacts);
    }
    cur.profile = mergedProfile;
    cur.updatedAt = Date.now();
    cur.rev = (cur.rev || 0) + 1;
    try {
      if (global.localStorage && mergedProfile.indicativo) {
        const normInd = String(mergedProfile.indicativo).replace(/_/g, " - ").replace(/\s*-\s*/g, " - ").trim().toUpperCase();
        mergedProfile.indicativo = normInd;
        global.localStorage.setItem("az_op_codinome_funcao", normInd);
        global.localStorage.setItem("az_tac_my_qra", normInd);
      }
    } catch (_) {}
    const saved = await persistAccountBundle(cur, opts);
    return saved.profile;
  }

  function getActiveOperatorColor() {
    try {
      const c1 = global.localStorage && global.localStorage.getItem("az_op_active_color");
      if (c1 && /^#[0-9a-f]{6}$/i.test(c1.trim())) return c1.trim().toUpperCase();
      const c2 = global.localStorage && global.localStorage.getItem("az_tac_marker_color_v1");
      if (c2 && /^#[0-9a-f]{6}$/i.test(c2.trim())) return c2.trim().toUpperCase();
    } catch (_) {}
    return "#C5A869";
  }

  function setActiveOperatorColor(hex) {
    if (!hex || !/^#[0-9a-f]{6}$/i.test(String(hex).trim())) return "#C5A869";
    const clean = String(hex).trim().toUpperCase();
    try {
      if (global.localStorage) {
        global.localStorage.setItem("az_op_active_color", clean);
        global.localStorage.setItem("az_tac_marker_color_v1", clean);
      }
    } catch (_) {}
    if (global.AzTac && global.AzTac.tac) global.AzTac.tac.myColor = clean;
    return clean;
  }

  function formatCodinomeFuncao(rawName, rawRole) {
    const clean = String(rawName || "").replace(/_/g, " - ").replace(/\s*-\s*/g, " - ").trim().toUpperCase();
    if (clean.indexOf(" - ") >= 0) return clean;
    const roleClean = String(rawRole || "").replace(/_/g, " ").trim().toUpperCase();
    return roleClean ? ((clean || "01") + " - " + roleClean) : (clean || "01 - MOT");
  }

  const ROOM_AUTO_PALETTE = [
    "#C5A869", "#4ADE80", "#38BDF8", "#F59E0B", "#EF4444", "#A855F7",
    "#2DD4BF", "#FBBF24", "#60A5FA", "#34D399", "#FB923C", "#E2E8F0"
  ];

  function assignAutoRoomColor(uid, roomCode, teammatesObj) {
    const used = new Set();
    if (teammatesObj && typeof teammatesObj === "object") {
      Object.values(teammatesObj).forEach(function (m) {
        if (m && m.uid !== uid && m.colorHex) used.add(String(m.colorHex).toUpperCase());
      });
    }
    const seedStr = String(uid || "") + "|" + String(roomCode || "");
    let h = 0;
    for (let i = 0; i < seedStr.length; i++) h = ((h << 5) - h + seedStr.charCodeAt(i)) | 0;
    const startIdx = Math.abs(h) % ROOM_AUTO_PALETTE.length;
    let chosen = ROOM_AUTO_PALETTE[startIdx];
    for (let k = 0; k < ROOM_AUTO_PALETTE.length; k++) {
      const cand = ROOM_AUTO_PALETTE[(startIdx + k) % ROOM_AUTO_PALETTE.length];
      if (!used.has(cand.toUpperCase())) { chosen = cand; break; }
    }
    return setActiveOperatorColor(chosen);
  }

  global.AzOperatorAccountIdentity = {
    ROOM_AUTO_PALETTE: ROOM_AUTO_PALETTE,
    assignAutoRoomColor: assignAutoRoomColor,
    getActiveOperatorColor: getActiveOperatorColor,
    setActiveOperatorColor: setActiveOperatorColor,
    formatCodinomeFuncao: formatCodinomeFuncao
  };

  async function logoutAccountKeepCache() {
    const cur = getAccount();
    cur.loggedIn = false;
    try {
      if (global.localStorage) global.localStorage.removeItem("az_acct_sync_secret_v1");
    } catch (_) {}
    stopMqttAccountSync();
    return persistAccountBundle(cur, { skipBroadcast: true });
  }

  /* ==================== OPERADORES RECORRENTES / GUARNICAO & REGRA DE PRIVACIDADE ==================== */
  function readRecurrentRoster() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(ROSTER_STORE_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  async function writeRecurrentRoster(list) {
    const clean = Array.isArray(list) ? list.slice(0, MAX_ROSTER) : [];
    try {
      if (global.localStorage) global.localStorage.setItem(ROSTER_STORE_KEY, JSON.stringify(clean));
    } catch (_) {}
    try {
      if (global.AzIdb && typeof global.AzIdb.put === "function") {
        await global.AzIdb.put("sim_logs", { id: ROSTER_STORE_KEY, items: clean });
      }
    } catch (_) {}
    renderRecurrentRosterLists();
    return clean;
  }

  const WORK_FREQ_LABELS = {
    sempre: "Sempre / Mesma Guarnicao",
    frequente: "Frequente (Mesmo Turno)",
    esporadico: "Esporadico",
    apoio: "Apoio Externo"
  };

  function normalizeWorkFreq(raw) {
    const k = String(raw || "").toLowerCase().trim();
    return Object.prototype.hasOwnProperty.call(WORK_FREQ_LABELS, k) ? k : "frequente";
  }

  function normalizeRosterEntry(item) {
    const src = item || {};
    const qra = String(src.indicativo || src.qra || src.name || "OPERADOR").trim().toUpperCase().slice(0, 28);
    const pol = String(src.policeNumber || "").replace(/[^a-zA-Z0-9]/g, "").toUpperCase().slice(0, 24);
    const uid = String(src.uid || (pol ? ("pol_" + pol) : ("op_" + normFold(qra).replace(/[^A-Z0-9]/g, "_")))).slice(0, 48);
    const med = src.medicalSummary && typeof src.medicalSummary === "object" ? src.medicalSummary : {};
    const devR = String(src.deviceRole || "").toLowerCase();
    return {
      uid: uid,
      policeNumber: pol,
      indicativo: qra,
      unitBpmCia: String(src.unitBpmCia || src.bpmCia || "").trim().slice(0, 48),
      platoonUnit: String(src.platoonUnit || src.guarnicao || src.unitBpmCia || "").trim().slice(0, 48),
      workFrequency: normalizeWorkFreq(src.workFrequency),
      servicesTogether: Math.max(0, parseInt(src.servicesTogether, 10) || 0),
      lastShiftMarkAt: Number(src.lastShiftMarkAt || 0),
      phone: normalizePhoneStr(src.phone || med.phone || ""),
      deviceRole: (devR === "bolso" || devR === "pc" || devR === "colete") ? devR : "",
      shareMedicalMode: src.shareMedicalMode === "emergencia_only" ? "emergencia_only" : "guarnicao",
      authorizedGuarnicao: src.authorizedGuarnicao !== false,
      emergency: Boolean(src.emergency),
      bloodType: normalizeBloodType(src.bloodType || med.bloodType || "NI"),
      allergies: String(src.allergies || med.allergies || "").trim().slice(0, 140),
      medicalConditions: String(src.medicalConditions || med.medicalConditions || "").trim().slice(0, 180),
      emergencyContacts: normalizeContactsList(src.emergencyContacts || med.emergencyContacts || []),
      lastLat: Number.isFinite(Number(src.lastLat != null ? src.lastLat : src.lat)) ? Number(src.lastLat != null ? src.lastLat : src.lat) : null,
      lastLng: Number.isFinite(Number(src.lastLng != null ? src.lastLng : src.lng)) ? Number(src.lastLng != null ? src.lastLng : src.lng) : null,
      lastSeenAt: Number(src.lastSeenAt || src.ts || Date.now()),
      updatedAt: Number(src.updatedAt || Date.now())
    };
  }

  function mergeRecurrentRosterItems(items, opts) {
    if (!Array.isArray(items) || items.length === 0) return readRecurrentRoster();
    const map = new Map();
    readRecurrentRoster().forEach(function (it) {
      if (it && (it.policeNumber || it.indicativo)) {
        const key = it.policeNumber ? ("POL::" + it.policeNumber) : normFold(it.indicativo);
        map.set(key, normalizeRosterEntry(it));
      }
    });
    items.forEach(function (raw) {
      const next = normalizeRosterEntry(raw);
      if (!next.indicativo && !next.policeNumber) return;
      const k = next.policeNumber ? ("POL::" + next.policeNumber) : normFold(next.indicativo);
      const prev = map.get(k);
      if (!prev || next.updatedAt >= (prev.updatedAt || 0) || next.emergency) {
        map.set(k, Object.assign({}, prev || {}, next, {
          policeNumber: next.policeNumber || (prev ? prev.policeNumber : ""),
          platoonUnit: next.platoonUnit || (prev ? prev.platoonUnit : ""),
          workFrequency: (raw && raw.workFrequency) ? next.workFrequency : (prev ? prev.workFrequency : next.workFrequency),
          servicesTogether: Math.max(next.servicesTogether || 0, prev ? (prev.servicesTogether || 0) : 0),
          lastShiftMarkAt: Math.max(next.lastShiftMarkAt || 0, prev ? (prev.lastShiftMarkAt || 0) : 0),
          bloodType: next.bloodType !== "NI" ? next.bloodType : (prev ? prev.bloodType : "NI"),
          phone: next.phone || (prev ? prev.phone : ""),
          allergies: next.allergies || (prev ? prev.allergies : ""),
          medicalConditions: next.medicalConditions || (prev ? prev.medicalConditions : ""),
          unitBpmCia: next.unitBpmCia || (prev ? prev.unitBpmCia : ""),
          emergencyContacts: next.emergencyContacts.length > 0 ? next.emergencyContacts : (prev ? prev.emergencyContacts : [])
        }));
      }
    });
    const merged = Array.from(map.values()).sort(function (a, b) {
      if (a.emergency !== b.emergency) return a.emergency ? -1 : 1;
      if ((b.servicesTogether || 0) !== (a.servicesTogether || 0)) return (b.servicesTogether || 0) - (a.servicesTogether || 0);
      return (b.lastSeenAt || 0) - (a.lastSeenAt || 0);
    });
    writeRecurrentRoster(merged);
    if ((!opts || !opts.skipSync) && !applyingRemoteSync && getAccount().loggedIn) {
      scheduleMultiDeviceSyncPush();
    }
    return merged;
  }

  function recordSharedShiftWithMate(rawMate) {
    if (!rawMate) return null;
    const norm = normalizeRosterEntry(rawMate);
    const list = readRecurrentRoster();
    const prev = list.find(function (x) {
      return (norm.policeNumber && x.policeNumber === norm.policeNumber) || normFold(x.indicativo) === normFold(norm.indicativo);
    });
    const now = Date.now();
    const shouldBump = !prev || !prev.lastShiftMarkAt || ((now - prev.lastShiftMarkAt) > 12 * 3600000);
    const nextCount = (prev ? Number(prev.servicesTogether || 0) : 0) + (shouldBump ? 1 : 0);
    return upsertRecurrentOperator(Object.assign({}, prev || {}, norm, {
      servicesTogether: Math.max(1, nextCount),
      lastShiftMarkAt: shouldBump ? now : (prev && prev.lastShiftMarkAt ? prev.lastShiftMarkAt : now),
      lastSeenAt: now,
      updatedAt: now
    }));
  }

  function updateConnectionMetadata(uidOrPol, patch) {
    const target = normFold(uidOrPol);
    const list = readRecurrentRoster();
    let updated = null;
    const next = list.map(function (op) {
      if (op.uid === uidOrPol || normFold(op.policeNumber) === target || normFold(op.indicativo) === target) {
        updated = Object.assign({}, op, {
          workFrequency: patch.workFrequency ? normalizeWorkFreq(patch.workFrequency) : op.workFrequency,
          platoonUnit: patch.platoonUnit !== undefined ? String(patch.platoonUnit || "").trim().slice(0, 48) : op.platoonUnit,
          updatedAt: Date.now()
        });
        return updated;
      }
      return op;
    });
    if (updated) {
      writeRecurrentRoster(next);
      if (!applyingRemoteSync && getAccount().loggedIn) scheduleMultiDeviceSyncPush();
    }
    return updated;
  }

  function connectExistingOperatorProfile(profileOrPol, meta) {
    let profile = (profileOrPol && typeof profileOrPol === "object") ? profileOrPol : null;
    if (!profile && global.AzAuth && typeof global.AzAuth.findOperatorByPoliceNumber === "function") {
      const hits = global.AzAuth.findOperatorByPoliceNumber(String(profileOrPol || ""));
      if (hits && hits.length) profile = hits[0];
    }
    if (!profile) return null;
    const m = meta || {};
    return upsertRecurrentOperator({
      uid: profile.policeNumber ? ("pol_" + profile.policeNumber) : profile.uid,
      policeNumber: profile.policeNumber || "",
      indicativo: profile.qra || profile.name || profile.indicativo || "OPERADOR",
      phone: profile.phone || "",
      bloodType: profile.bloodType || "NI",
      allergies: profile.allergies || "",
      medicalConditions: profile.medicalConditions || "",
      emergencyContacts: profile.iceContact ? [profile.iceContact] : (profile.emergencyContacts || []),
      deviceRole: profile.deviceRole || "",
      workFrequency: normalizeWorkFreq(m.workFrequency || "frequente"),
      platoonUnit: String(m.platoonUnit || profile.unitBpmCia || "").trim(),
      servicesTogether: Math.max(0, parseInt(m.servicesTogether, 10) || 0),
      authorizedGuarnicao: true,
      shareMedicalMode: "guarnicao"
    });
  }

  function upsertRecurrentOperator(rawOp, opts) {
    if (!rawOp) return null;
    const merged = mergeRecurrentRosterItems([rawOp], opts);
    const key = normFold(rawOp.indicativo || rawOp.qra || "");
    return merged.find(function (x) { return normFold(x.indicativo) === key; }) || merged[0] || null;
  }

  function removeRecurrentOperator(uidOrName) {
    const target = normFold(uidOrName);
    const next = readRecurrentRoster().filter(function (x) {
      return x.uid !== uidOrName && normFold(x.indicativo) !== target;
    });
    writeRecurrentRoster(next);
    if (!applyingRemoteSync && getAccount().loggedIn) scheduleMultiDeviceSyncPush();
    return next;
  }

  function canViewMedicalData(opRecord, ctx) {
    if (!opRecord) return { allowed: false, reason: "missing" };
    const c = ctx || {};
    if (c.isSelf) return { allowed: true, reason: "self" };
    if (Boolean(c.isEmergency || opRecord.emergency)) {
      return { allowed: true, reason: "emergency_override" };
    }
    const mode = opRecord.shareMedicalMode || "guarnicao";
    if (mode === "emergencia_only") {
      return { allowed: false, reason: "restricted_until_emergency" };
    }
    if (c.inAuthorizedRoom || opRecord.authorizedGuarnicao === true) {
      return { allowed: true, reason: "authorized_guarnicao" };
    }
    return { allowed: false, reason: "requires_guarnicao_auth" };
  }

  function canViewField(rec, fieldKey, ctx) {
    const c = ctx || {};
    if (c.isSelf || Boolean(c.isEmergency || (rec && rec.emergency))) return true;
    const visMap = (rec && rec.medicalVisibility && typeof rec.medicalVisibility === "object") ? rec.medicalVisibility : {};
    const rule = visMap[fieldKey] || ((rec && rec.shareMedicalMode === "emergencia_only") ? "privado" : "guarnicao");
    if (rule === "publico") return true;
    if (rule === "privado") return false;
    return Boolean(c.inAuthorizedRoom || (rec && rec.authorizedGuarnicao === true));
  }

  function buildMedicalCardHtml(opRecord, ctx) {
    const rec = normalizeRosterEntry(opRecord);
    if (opRecord && opRecord.medicalVisibility && !rec.medicalVisibility) {
      rec.medicalVisibility = opRecord.medicalVisibility;
    }
    if (opRecord && Array.isArray(opRecord.ifakSummary)) {
      rec.ifakSummary = opRecord.ifakSummary;
    }
    const liveMate = (global.AzTac && global.AzTac.tac && global.AzTac.tac.teammates)
      ? (global.AzTac.tac.teammates[rec.uid] || Object.values(global.AzTac.tac.teammates).find(function (m) {
          return m && normFold(m.qra) === normFold(rec.indicativo);
        }))
      : null;
    if (liveMate && liveMate.emergency) rec.emergency = true;
    const access = canViewMedicalData(rec, Object.assign({}, ctx || {}, {
      isEmergency: Boolean(rec.emergency || (ctx && ctx.isEmergency))
    }));

    const borderCol = rec.emergency ? "#EF4444" : "#C5A869";
    const statusBadge = access.reason === "emergency_override"
      ? '<span style="background:#7F1D1D;color:#FFFFFF;border:1px solid #EF4444;padding:2px 6px;border-radius:5px;font-size:12px;font-weight:900;">EMERGENCIA • LIBERADO</span>'
      : (access.allowed
          ? '<span style="background:#0B1F14;color:#4ADE80;border:1px solid #22C55E;padding:2px 6px;border-radius:5px;font-size:12px;font-weight:900;">GUARNICAO AUTORIZADA</span>'
          : '<span style="background:#161616;color:#F59E0B;border:1px solid #C5A869;padding:2px 6px;border-radius:5px;font-size:12px;font-weight:900;">PRIVADO • LIBERA NO SOS</span>');

    let medRows = "";
    const evalCtx = Object.assign({}, ctx || {}, {
      isEmergency: Boolean(rec.emergency || (ctx && ctx.isEmergency))
    });
    const showBlood = canViewField(rec, "bloodType", evalCtx);
    const showAllergies = canViewField(rec, "allergies", evalCtx);
    const showCond = canViewField(rec, "medicalConditions", evalCtx);
    const showContacts = canViewField(rec, "emergencyContacts", evalCtx);
    const showIfak = canViewField(rec, "ifak", evalCtx);
    const anyVisible = access.allowed || showBlood || showAllergies || showCond || showContacts || showIfak;

    if (anyVisible) {
      const phoneHref = formatTelHref(rec.phone);
      const phoneHtml = phoneHref
        ? '<a href="' + escapeHtml(phoneHref) + '" style="color:#C5A869;font-weight:900;text-decoration:underline;">' + escapeHtml(rec.phone) + '</a>'
        : '<span style="color:#9CA3AF;">Nao informado (Ajustes)</span>';
      const contactsHtml = (showContacts && rec.emergencyContacts && rec.emergencyContacts.length > 0)
        ? rec.emergencyContacts.map(function (c) {
            const href = formatTelHref(c);
            return href
              ? '<a href="' + escapeHtml(href) + '" style="color:#C5A869;font-weight:800;text-decoration:underline;">' + escapeHtml(c) + '</a>'
              : escapeHtml(c);
          }).join('<span style="color:#78746A;"> • </span>')
        : '';
      const ifakAvail = (showIfak && Array.isArray(rec.ifakSummary))
        ? rec.ifakSummary.filter(function (x) { return Number(x.qty) > 0; }).map(function (x) { return x.label + " (" + x.qty + ")"; })
        : [];
      medRows = [
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;">',
          '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;">',
            '<div style="font-size:12px;color:#C5A869;font-weight:800;">TIPO SANGUINEO</div>',
            '<div style="font-size:14px;color:#FFFFFF;font-weight:900;">' + (showBlood ? escapeHtml(rec.bloodType || "NI") : '<span style="font-size:12px;color:#9CA3AF;">Privado</span>') + '</div>',
          '</div>',
          '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;">',
            '<div style="font-size:12px;color:#C5A869;font-weight:800;">UNIDADE</div>',
            '<div style="font-size:12px;color:#FFFFFF;font-weight:800;">' + escapeHtml(rec.unitBpmCia || "Nao informada") + '</div>',
          '</div>',
        '</div>',
        '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;margin-top:6px;">',
          '<div style="font-size:12px;color:#C5A869;font-weight:800;">TELEFONE DO INTEGRANTE</div>',
          '<div style="font-size:12px;color:#FFFFFF;font-weight:800;">' + (access.allowed ? phoneHtml : '<span style="color:#9CA3AF;">Privado</span>') + '</div>',
        '</div>',
        '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;margin-top:6px;">',
          '<div style="font-size:12px;color:#C5A869;font-weight:800;">ALERGIAS</div>',
          '<div style="font-size:12px;color:' + (showAllergies && rec.allergies ? "#FCA5A5" : "#D1D5DB") + ';font-weight:800;">' + (showAllergies ? escapeHtml(rec.allergies || "Nenhuma conhecida informada") : "Privado") + '</div>',
        '</div>',
        '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;margin-top:6px;">',
          '<div style="font-size:12px;color:#C5A869;font-weight:800;">CONDICOES / USO CONTINUO</div>',
          '<div style="font-size:12px;color:#F2F0EA;">' + (showCond ? escapeHtml(rec.medicalConditions || "Sem restricoes cadastradas") : "Privado") + '</div>',
        '</div>',
        (showIfak && ifakAvail.length
          ? '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;margin-top:6px;"><div style="font-size:12px;color:#C5A869;font-weight:800;">IFAK DISPONIVEL</div><div style="font-size:12px;color:#D6D3C9;">' + escapeHtml(ifakAvail.join(", ")) + '</div></div>'
          : ''),
        (contactsHtml
          ? '<div style="background:#161616;border:1px solid #2E2B24;border-radius:7px;padding:6px;margin-top:6px;"><div style="font-size:12px;color:#C5A869;font-weight:800;">CONTATOS DE EMERGENCIA</div><div style="font-size:12px;color:#FFFFFF;">' + contactsHtml + '</div></div>'
          : '')
      ].join("");
    } else {
      medRows = '<div style="margin-top:6px;padding:8px;border-radius:7px;background:#161616;border:1px dashed #3A362C;font-size:12px;color:#D6D3C9;">Ficha medica protegida pela regra de privacidade. Visivel apenas para guarnicao autorizada ou liberada automaticamente ao acionar PRIORIDADE / SOCORRO.</div>';
    }

    return [
      '<div class="az-med-card" data-med-uid="' + escapeHtml(rec.uid) + '" style="margin-top:8px;background:#010101;border:1.5px solid ' + borderCol + ';border-radius:10px;padding:8px;font-family:\'JetBrains Mono\',monospace;">',
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">',
          '<span style="font-size:12px;font-weight:900;color:#C5A869;">CARTAO MEDICO / APH (OFFLINE)</span>',
          statusBadge,
        '</div>',
        medRows,
      '</div>'
    ].join("");
  }

  /* ==================== SINCRONIZACAO MULTI-DISPOSITIVO (COLETE <-> BOLSO) ==================== */
  async function collectOcrHistoryCompact() {
    try {
      if (global.AzPhotoNumbers && typeof global.AzPhotoNumbers.loadOcrHistory === "function") {
        const items = await global.AzPhotoNumbers.loadOcrHistory();
        return (Array.isArray(items) ? items : []).slice(0, MAX_OCR_SYNC).map(function (it, idx) {
          return idx < 6 ? it : Object.assign({}, it, { photoThumb: "" });
        });
      }
    } catch (_) {}
    try {
      const raw = global.localStorage && global.localStorage.getItem(OCR_HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.slice(0, MAX_OCR_SYNC) : [];
    } catch (_) {
      return [];
    }
  }

  async function mergeRemoteOcrHistory(remoteItems) {
    if (!Array.isArray(remoteItems) || remoteItems.length === 0) return [];
    const localItems = await collectOcrHistoryCompact();
    const byId = new Map();
    localItems.forEach(function (x) { if (x && x.id) byId.set(x.id, x); });
    let changed = false;
    remoteItems.forEach(function (x) {
      if (x && x.id && !byId.has(x.id)) {
        byId.set(x.id, x);
        changed = true;
      }
    });
    if (!changed) return localItems;
    const merged = Array.from(byId.values()).sort(function (a, b) {
      return Number(b.timestamp || 0) - Number(a.timestamp || 0);
    }).slice(0, 60);
    try {
      if (global.localStorage) {
        const compact = merged.map(function (it, idx) { return idx < 12 ? it : Object.assign({}, it, { photoThumb: "" }); });
        global.localStorage.setItem(OCR_HISTORY_KEY, JSON.stringify(compact));
      }
      if (global.AzIdb && typeof global.AzIdb.put === "function") {
        await global.AzIdb.put("sim_logs", { id: OCR_HISTORY_KEY, items: merged });
      }
      if (global.AzPhotoNumbers && typeof global.AzPhotoNumbers.refreshHistoryUi === "function") {
        global.AzPhotoNumbers.refreshHistoryUi(merged);
      }
    } catch (_) {}
    return merged;
  }

  async function buildSyncBundle() {
    const acc = getAccount();
    const devId = getOrCreateDeviceId();
    const ocr = await collectOcrHistoryCompact();
    const roster = readRecurrentRoster();
    const emCfg = (global.AzSafety && typeof global.AzSafety.getEmergencyConfig === "function")
      ? global.AzSafety.getEmergencyConfig()
      : { contacts: acc.profile.emergencyContacts, autoDialMode: "off", priorityDialNumber: "" };
    const recCfg = (global.AzSafety && typeof global.AzSafety.getRecordingConfig === "function")
      ? global.AzSafety.getRecordingConfig()
      : { customKeyword: acc.profile.stealthKeyword, autoDnd: true };

    return {
      kind: "az_account_sync_v1",
      accountId: acc.accountId,
      senderDeviceId: devId,
      senderRole: getDeviceRole(),
      sentAt: Date.now(),
      account: acc,
      emergencyCfg: emCfg,
      recordingCfg: recCfg,
      ocrHistory: ocr,
      recurrentRoster: roster
    };
  }

  async function applyIncomingSyncBundle(bundle) {
    if (!bundle || bundle.kind !== "az_account_sync_v1") return false;
    const localAcc = getAccount();
    if (localAcc.accountId && bundle.accountId && localAcc.accountId !== bundle.accountId) return false;
    if (bundle.senderDeviceId && bundle.senderDeviceId === getOrCreateDeviceId()) return false;

    applyingRemoteSync = true;
    try {
      const remAcc = sanitizeAccount(bundle.account || {});
      if (remAcc.updatedAt >= localAcc.updatedAt || !localAcc.accountId) {
        const nextDevices = Object.assign({}, localAcc.devices || {}, remAcc.devices || {});
        const myDevId = getOrCreateDeviceId();
        nextDevices[myDevId] = { role: getDeviceRole(), label: getDeviceRoleInfo().shortLabel, updatedAt: Date.now() };
        const mergedAcc = sanitizeAccount(Object.assign({}, remAcc, {
          loggedIn: Boolean(remAcc.loggedIn || localAcc.loggedIn),
          accountId: remAcc.accountId || localAcc.accountId,
          syncHash: remAcc.syncHash || localAcc.syncHash,
          devices: nextDevices
        }));
        await persistAccountBundle(mergedAcc, { skipBroadcast: true });
      }
      if (bundle.emergencyCfg && global.AzSafety && typeof global.AzSafety.saveEmergencyConfig === "function") {
        global.AzSafety.saveEmergencyConfig(bundle.emergencyCfg, { skipAccountMirror: true });
      }
      if (bundle.recordingCfg && global.AzSafety && typeof global.AzSafety.saveRecordingConfig === "function") {
        global.AzSafety.saveRecordingConfig(bundle.recordingCfg, { skipAccountMirror: true });
      }
      if (Array.isArray(bundle.recurrentRoster)) {
        mergeRecurrentRosterItems(bundle.recurrentRoster, { skipSync: true });
      }
      if (Array.isArray(bundle.ocrHistory)) {
        await mergeRemoteOcrHistory(bundle.ocrHistory);
      }
      syncAccountUiAll();
      return true;
    } finally {
      applyingRemoteSync = false;
    }
  }

  async function encodeSyncBundle(bundle) {
    const key = readLocalSyncSecretKey();
    if (global.AzCrypto && typeof global.AzCrypto.encryptJson === "function") {
      return global.AzCrypto.encryptJson(bundle, key);
    }
    return JSON.stringify(bundle);
  }

  async function decodeSyncBundle(rawStr, overrideKey) {
    const key = overrideKey || readLocalSyncSecretKey();
    if (typeof rawStr === "string" && rawStr.indexOf("az1:") === 0 && global.AzCrypto && typeof global.AzCrypto.decryptJson === "function") {
      return global.AzCrypto.decryptJson(rawStr, key);
    }
    try {
      return typeof rawStr === "string" ? JSON.parse(rawStr) : rawStr;
    } catch (_) {
      return null;
    }
  }

  function operatorInviteTopic(rawId) {
    const clean = String(rawId || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!clean) return "";
    const h = (global.AzCrypto && typeof global.AzCrypto.sha256HexSync === "function")
      ? global.AzCrypto.sha256HexSync("az_inv_v1|" + clean).slice(0, 24)
      : clean;
    return "azimute/inv/" + h;
  }

  function getMyInviteTopics() {
    const ids = new Set();
    const acc = getAccount();
    if (acc && acc.policeNumber) ids.add(acc.policeNumber);
    if (acc && acc.indicativo) ids.add(acc.indicativo);
    const authU = (global.AzAuth && typeof global.AzAuth.getCurrentUser === "function") ? global.AzAuth.getCurrentUser() : null;
    if (authU && authU.policeNumber) ids.add(authU.policeNumber);
    if (authU && authU.qra) ids.add(authU.qra);
    if (authU && authU.name) ids.add(authU.name);
    try { const q = localStorage.getItem("az_tac_my_qra"); if (q) ids.add(q); } catch (_) {}
    const topics = [];
    ids.forEach((v) => { const t = operatorInviteTopic(v); if (t && !topics.includes(t)) topics.push(t); });
    return topics;
  }

  const seenInviteKeys = new Set();
  const pendingInvitePublishes = [];

  function handleIncomingRoomInvite(inv) {
    if (!inv || inv.kind !== "az_room_invite_v1" || !inv.roomCode) return;
    const room = String(inv.roomCode).trim().toUpperCase();
    const fromQra = String(inv.fromQra || "OPERADOR").trim().toUpperCase();
    const pass = String(inv.password || "").trim();
    const dedupKey = room + "|" + fromQra + "|" + Math.floor(Number(inv.ts || Date.now()) / 15000);
    if (seenInviteKeys.has(dedupKey)) return;
    seenInviteKeys.add(dedupKey);
    const curRoom = String((global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode) || "").trim().toUpperCase();
    if (curRoom === room) return;
    if (global.AzNotificationHub && typeof global.AzNotificationHub.notifyIncomingRoomEvent === "function") {
      try { global.AzNotificationHub.notifyIncomingRoomEvent({ kind: "invite", qra: fromQra, room: room, text: "Convite de " + fromQra + " para a Sala " + room, modalVisible: false }); } catch (_) {}
    }
    if (typeof global.showToast === "function") global.showToast("Convite recebido de " + fromQra + " para a Sala " + room + "!", 5000);
    if (typeof document === "undefined" || !document.body) return;
    const oldCard = document.getElementById("azIncomingRoomInviteCard");
    if (oldCard) oldCard.remove();
    const card = document.createElement("div");
    card.id = "azIncomingRoomInviteCard";
    card.style.cssText = "position:fixed;top:14px;left:50%;transform:translateX(-50%);z-index:99999;width:min(92vw,410px);background:#121212;border:1.5px solid #C5A869;border-radius:12px;padding:12px 14px;box-shadow:0 12px 32px rgba(0,0,0,0.85);color:#F2F0EA;font-family:inherit;";
    card.innerHTML =
      '<div style="font-size:12px;font-weight:900;letter-spacing:0.6px;color:#C5A869;margin-bottom:4px;">CONVITE DE SALA TATICA</div>' +
      '<div style="font-size:12.5px;font-weight:700;margin-bottom:10px;"><strong>' + escapeHtml(fromQra) + '</strong> convidou voce para a Sala <strong>' + escapeHtml(room) + '</strong>.</div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
        '<button type="button" id="azInvDeclineBtn" style="min-height:38px;padding:0 12px;border-radius:8px;background:#1E1E1E;border:1px solid #3A362C;color:#9CA3AF;font-size:12px;font-weight:800;cursor:pointer;">IGNORAR</button>' +
        '<button type="button" id="azInvAcceptBtn" style="min-height:38px;padding:0 14px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#050505;font-size:12px;font-weight:900;cursor:pointer;">ENTRAR NA SALA</button>' +
      '</div>';
    document.body.appendChild(card);
    card.querySelector("#azInvDeclineBtn")?.addEventListener("click", () => card.remove());
    card.querySelector("#azInvAcceptBtn")?.addEventListener("click", () => {
      card.remove();
      const authU = (global.AzAuth && typeof global.AzAuth.getCurrentUser === "function") ? global.AzAuth.getCurrentUser() : null;
      const myQra = String((global.AzTac && global.AzTac.tac && global.AzTac.tac.myQra) || (authU && (authU.qra || authU.name)) || getAccount().indicativo || "OPERADOR").trim().toUpperCase();
      if (global.AzTac && typeof global.AzTac.verifyAndJoinRoom === "function") {
        global.AzTac.verifyAndJoinRoom({ qra: myQra, room: room, password: pass });
      }
    });
  }

  function publishRoomInvite(targetIdentifier, meta) {
    const m = meta || {};
    const room = String(m.roomCode || (global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode) || "").trim().toUpperCase();
    if (!room) return false;
    const fromQra = String(m.fromQra || (global.AzTac && global.AzTac.tac && global.AzTac.tac.myQra) || getAccount().indicativo || "OPERADOR").trim().toUpperCase();
    const pass = String(m.password || "").trim();
    const rawTarget = String(targetIdentifier || "").trim();
    const topics = new Set();
    const tDirect = operatorInviteTopic(rawTarget);
    if (tDirect) topics.add(tDirect);
    if (rawTarget && global.AzAuth && typeof global.AzAuth.findOperatorByPoliceNumber === "function") {
      (global.AzAuth.findOperatorByPoliceNumber(rawTarget) || []).forEach((u) => {
        if (u && u.policeNumber) topics.add(operatorInviteTopic(u.policeNumber));
        if (u && u.qra) topics.add(operatorInviteTopic(u.qra));
        if (u && u.name) topics.add(operatorInviteTopic(u.name));
      });
    }
    readRecurrentRoster().forEach((op) => {
      if (!op) return;
      if (normFold(op.policeNumber) === normFold(rawTarget) || normFold(op.indicativo) === normFold(rawTarget)) {
        if (op.policeNumber) topics.add(operatorInviteTopic(op.policeNumber));
        if (op.indicativo) topics.add(operatorInviteTopic(op.indicativo));
      }
    });
    const payload = JSON.stringify({ kind: "az_room_invite_v1", roomCode: room, password: pass, fromQra: fromQra, ts: Date.now() });
    topics.forEach((topic) => {
      if (!topic) return;
      if (syncMqttClient && syncMqttClient.isConnected()) syncMqttClient.publish(topic, payload);
      else pendingInvitePublishes.push({ topic: topic, payload: payload });
    });
    connectMqttAccountSync();
    return topics.size > 0;
  }

  function accountSyncTopic(accountId) {
    const h = (global.AzCrypto && typeof global.AzCrypto.sha256HexSync === "function")
      ? global.AzCrypto.sha256HexSync("az_acct_v1|" + String(accountId || "").toLowerCase()).slice(0, 24)
      : String(accountId || "").replace(/[^a-z0-9]/gi, "");
    return "azimute/acct/" + h;
  }

  function stopMqttAccountSync() {
    if (syncMqttClient) {
      syncMqttClient.stop();
    }
  }

  function connectMqttAccountSync() {
    const acc = getAccount();
      const hasAuthUser = Boolean(global.AzAuth && typeof global.AzAuth.getCurrentUser === "function" && global.AzAuth.getCurrentUser());
      if ((!acc.loggedIn || !acc.accountId) && !hasAuthUser && pendingInvitePublishes.length === 0) return;
    if (global.navigator && global.navigator.webdriver) return;
    if (global.navigator && global.navigator.onLine === false) return;
    if (!global.AzTransport || typeof global.AzTransport.createMqttClient !== "function") return;
    if (syncMqttClient && syncMqttClient.isConnected()) return;

    if (!syncMqttClient) {
      syncMqttClient = global.AzTransport.createMqttClient({
        clientIdPrefix: "az_ac",
        clientIdSuffix: function () { return getOrCreateDeviceId().slice(-8); },
        pingIntervalMs: 28000,
        reconnectDelayMs: 6000,
        keepAliveSec: 60,
        canConnect: function () {
          const curAcc = getAccount();
          if (!curAcc.loggedIn || !curAcc.accountId) return false;
          if (global.navigator && global.navigator.webdriver) return false;
          if (global.navigator && global.navigator.onLine === false) return false;
          return true;
        },
        shouldReconnect: function () {
          return Boolean(getAccount().loggedIn);
        },
        getTopics: function () {
            const curAcc = getAccount();
            const list = (curAcc.loggedIn && curAcc.accountId) ? [accountSyncTopic(curAcc.accountId)] : [];
            getMyInviteTopics().forEach((t) => { if (!list.includes(t)) list.push(t); });
            return list;
          },
          onConnack: function () {
            pushAccountSyncSnapshot();
            while (pendingInvitePublishes.length > 0 && syncMqttClient && syncMqttClient.isConnected()) {
              const item = pendingInvitePublishes.shift();
              if (item) syncMqttClient.publish(item.topic, item.payload);
            }
          },
          onPublish: function (_topic, payloadText) {
            try {
              const parsed = JSON.parse(String(payloadText || ""));
              if (parsed && parsed.kind === "az_room_invite_v1") { handleIncomingRoomInvite(parsed); return; }
            } catch (_) {}
            decodeSyncBundle(payloadText).then(function (obj) { if (obj) applyIncomingSyncBundle(obj); }).catch(function () {});
          }
      });
    }
    syncMqttClient.connect();
  }

  function ensureAccountSyncTransport() {
    if (typeof global.BroadcastChannel === "function" && !syncChannel) {
      try {
        syncChannel = new global.BroadcastChannel(BC_NAME);
        syncChannel.onmessage = function (ev) {
          const d = ev && ev.data;
          if (!d || !d.payload) return;
          decodeSyncBundle(d.payload).then(function (obj) {
            if (obj) applyIncomingSyncBundle(obj);
          }).catch(function () {});
        };
      } catch (_) {}
    }
    connectMqttAccountSync();
  }

  async function pushAccountSyncSnapshot() {
    const acc = getAccount();
    if (!acc.loggedIn || !acc.accountId) return { ok: false, reason: "not_logged_in" };
    ensureAccountSyncTransport();
    const bundle = await buildSyncBundle();
    const encoded = await encodeSyncBundle(bundle);
    if (syncChannel) {
      try { syncChannel.postMessage({ accountId: acc.accountId, payload: encoded }); } catch (_) {}
    }
    if (syncMqttClient) {
      syncMqttClient.publish(accountSyncTopic(acc.accountId), encoded);
    }
    return { ok: true, encoded: encoded, bundle: bundle };
  }

  function scheduleMultiDeviceSyncPush() {
    clearTimeout(pendingSyncTimer);
    pendingSyncTimer = setTimeout(function () {
      pushAccountSyncSnapshot().catch(function () {});
    }, 180);
  }

  /* ==================== MODAIS ALTO CONTRASTE (CONTA + GUARNICAO + INSPECAO MEDICA) ==================== */
  function ensureAccountModalDom() {
    if (!doc) return null;
    let modal = doc.getElementById("azAccountProfileModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azAccountProfileModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-high,100095);background:rgba(1,1,1,0.94);align-items:center;justify-content:center;padding:max(10px,var(--az-safe-top,0px)) max(10px,var(--az-safe-right,0px)) max(10px,var(--az-safe-bottom,0px)) max(10px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:560px;max-height:92dvh;background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;color:#FFFFFF;">',
          '<div style="background:#010101;border-bottom:1px solid #C5A869;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;">',
            '<div>',
              '<div style="font-size:12px;font-weight:900;color:#C5A869;letter-spacing:0.6px;">CADASTRO UNICO &amp; FICHA MEDICA APH</div>',
              '<div id="azAcctModalSub" style="font-size:12px;font-weight:900;color:#FFFFFF;">PRIMÁRIO + SECUNDÁRIO (CACHE OFFLINE)</div>',
            '</div>',
            '<button type="button" id="azAcctCloseBtn" style="min-width:44px;min-height:44px;border-radius:9px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div style="padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">',
            '<div style="background:#161616;border:1px solid #2E2B24;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;">',
              '<div style="font-size:12px;font-weight:900;color:#C5A869;">1. LOGIN / CONTA &amp; PAPEL DO APARELHO</div>',
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
                '<input id="azAcctIdInput" type="text" placeholder="Conta / Indicativo / Matricula" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
                '<input id="azAcctPassInput" type="password" placeholder="Senha Sincronizacao" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '</div>',
              '<label style="font-size:12px;font-weight:800;color:#C5A869;">PAPEL DESTE APARELHO NA CONTA</label>',
              '<select id="azAcctRoleSelect" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-size:12px;font-weight:800;">',
                '<option value="bolso">Primário</option>',
                '<option value="colete">Secundário</option>',
                '<option value="pc">Base / PC</option>',
              '</select>',
              '<div style="display:flex;flex-wrap:wrap;gap:6px;">',
                '<button type="button" id="azAcctLoginBtn" style="flex:1;min-height:44px;padding:0 10px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Conectar / Salvar Conta</button>',
                '<button type="button" id="azAcctSyncNowBtn" style="flex:1;min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:900;cursor:pointer;">Sincronizar Agora</button>',
              '</div>',
              '<div id="azAcctSyncStatusTxt" style="font-size:12px;color:#9CA3AF;">Cache offline ativo (IndexedDB + localStorage).</div>',
            '</div>',
            '<div style="background:#161616;border:1px solid #2E2B24;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;">',
              '<div style="font-size:12px;font-weight:900;color:#C5A869;">2. FICHA MÉDICA (APH / M.A.R.C.H)</div>',
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">',
                '<input id="azMedIndicativoInput" type="text" placeholder="Indicativo / Nome de Guerra" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
                '<input id="azMedUnitInput" type="text" placeholder="Unidade (BPM / Cia)" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '</div>',
              '<div style="display:grid;grid-template-columns:140px 1fr;gap:8px;">',
                '<select id="azMedBloodSelect" style="min-height:44px;padding:0 8px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;font-weight:800;">',
                  '<option value="NI">ABO/Rh: NI</option><option value="O+">O+</option><option value="O-">O-</option>',
                  '<option value="A+">A+</option><option value="A-">A-</option><option value="B+">B+</option>',
                  '<option value="B-">B-</option><option value="AB+">AB+</option><option value="AB-">AB-</option>',
                '</select>',
                '<input id="azMedAllergiesInput" type="text" placeholder="Alergias (ex: Dipirona, Penicilina)" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '</div>',
              '<input id="azMedCondInput" type="text" placeholder="Medicamentos de uso contínuo / Condições médicas" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '<input id="azMedPhoneInput" type="tel" placeholder="Telefone do Integrante (ex: +55 31 99999-0000)" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '<input id="azMedContactsInput" type="text" placeholder="Contato de emergencia (ex: +5531..., +5531...)" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '<div id="azMedIfakSummaryBox" style="background:#0D0D0D;border:1px solid #2E2B24;border-radius:8px;padding:8px 10px;font-size:12px;color:#D6D3C9;">IFAK: Aguardando inventario...</div>',
              '<div style="background:#0D0D0D;border:1px solid #2E2B24;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">',
                '<div style="font-size:12px;font-weight:900;color:#C5A869;">VISIBILIDADE POR DADO (REDE / GUARNICAO)</div>',
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;color:#D6D3C9;">',
                  '<label style="display:flex;flex-direction:column;gap:2px;">Tipo Sanguineo<select id="azVisBloodSelect" style="min-height:34px;padding:0 6px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"><option value="publico">Publico (Rede)</option><option value="guarnicao">Somente GU</option><option value="privado">Privado</option></select></label>',
                  '<label style="display:flex;flex-direction:column;gap:2px;">Alergias<select id="azVisAllergiesSelect" style="min-height:34px;padding:0 6px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"><option value="publico">Publico (Rede)</option><option value="guarnicao">Somente GU</option><option value="privado">Privado</option></select></label>',
                  '<label style="display:flex;flex-direction:column;gap:2px;">Condicoes / Med.<select id="azVisCondSelect" style="min-height:34px;padding:0 6px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"><option value="publico">Publico (Rede)</option><option value="guarnicao">Somente GU</option><option value="privado">Privado</option></select></label>',
                  '<label style="display:flex;flex-direction:column;gap:2px;">IFAK<select id="azVisIfakSelect" style="min-height:34px;padding:0 6px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"><option value="publico">Publico (Rede)</option><option value="guarnicao">Somente GU</option><option value="privado">Privado</option></select></label>',
                  '<label style="display:flex;flex-direction:column;gap:2px;grid-column:span 2;">Contatos de Emergencia<select id="azVisContactsSelect" style="min-height:34px;padding:0 6px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"><option value="publico">Publico (Rede)</option><option value="guarnicao">Somente GU</option><option value="privado">Privado</option></select></label>',
                '</div>',
              '</div>',
              '<div id="azBioProfileBox" style="background:#0D0D0D;border:1px solid #2E2B24;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">',
                '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">',
                  '<span style="font-size:12px;font-weight:900;color:#C5A869;">DISPOSITIVO BIOMETRICO (BLE / HEALTH CONNECT)</span>',
                  '<span id="azBioStatusBadge" style="font-size:12px;font-weight:800;color:#9CA3AF;">Desconectado</span>',
                '</div>',
                '<div id="azBioReadoutTxt" style="font-size:12px;color:#D6D3C9;">FC: -- bpm • Bateria: -- • Ultimo pacote: --</div>',
                '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;font-size:12px;color:#D6D3C9;">',
                  '<label style="display:flex;flex-direction:column;gap:2px;">FC Repouso (bpm)<input id="azBioRestHrInput" type="number" min="35" max="130" value="70" style="min-height:34px;padding:0 8px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"></label>',
                  '<label style="display:flex;flex-direction:column;gap:2px;">Limite Alerta FC<input id="azBioLimitHrInput" type="number" min="100" max="220" value="160" style="min-height:34px;padding:0 8px;border-radius:6px;background:#161616;border:1px solid #3A362C;color:#FFF;"></label>',
                '</div>',
                '<div style="display:flex;gap:6px;">',
                  '<button type="button" id="azBioPairBleBtn" style="flex:1;min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:800;cursor:pointer;">Parear Relogio BLE</button>',
                  '<button type="button" id="azBioDisconnectBtn" style="min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#D6D3C9;font-size:12px;font-weight:700;cursor:pointer;">Desconectar</button>',
                '</div>',
              '</div>',
              '<div id="azSecDeviceBox" style="background:#0D0D0D;border:1px solid #2E2B24;border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:4px;">',
                '<div style="font-size:12px;font-weight:900;color:#C5A869;">IDENTIDADE DO APARELHO (ECDSA P-256)</div>',
                '<div id="azSecDeviceIdTxt" style="font-size:12px;color:#D6D3C9;font-family:monospace;">ID: carregando...</div>',
                '<div id="azSecRevokedListTxt" style="font-size:12px;color:#9CA3AF;">Nenhum aparelho revogado na sala.</div>',
                '<button type="button" id="azSecStrictSigToggleBtn" style="margin-top:4px;min-height:34px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #3A362C;color:#D6D3C9;font-size:12px;font-weight:800;cursor:pointer;text-align:left;">Exigir assinatura obrigatória (az_room_strict_sig_v1): OFF</button>',
              '</div>',
              '<select id="azMedPrivacySelect" style="min-height:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
                '<option value="guarnicao">Privacidade: Visivel para Guarnicao Autorizada + Emergencia</option>',
                '<option value="emergencia_only">Privacidade: Liberar APENAS em Emergencia (PRIORIDADE/SOCORRO)</option>',
              '</select>',
              '<div style="display:flex;flex-wrap:wrap;gap:6px;">',
                '<button type="button" id="azMedSaveBtn" style="flex:1;min-height:44px;padding:0 12px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Salvar Ficha &amp; Sincronizar</button>',
                '<button type="button" id="azMedOpenGuarnicaoBtn" style="min-height:44px;padding:0 12px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-size:12px;font-weight:800;cursor:pointer;">Ver Guarnicao</button>',
              '</div>',
            '</div>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);

      doc.getElementById("azAcctCloseBtn").addEventListener("click", closeAccountModal);
      const strictSigBtn = doc.getElementById("azSecStrictSigToggleBtn");
      if (strictSigBtn) {
        strictSigBtn.addEventListener("click", function () {
          const next = !isStrictSignatureEnabled();
          setStrictSignatureEnabled(next);
          if (typeof global.showToast === "function") {
            global.showToast(next ? "Assinatura obrigatória (az_room_strict_sig_v1) ativada na sala." : "Modo compatível de assinatura ativado.");
          }
        });
      }
      doc.getElementById("azAcctRoleSelect").addEventListener("change", function () {
        setDeviceRole(this.value);
      });
      doc.getElementById("azAcctLoginBtn").addEventListener("click", async function () {
        const res = await registerOrLogin({
          accountId: doc.getElementById("azAcctIdInput").value,
          syncPass: doc.getElementById("azAcctPassInput").value,
          deviceRole: doc.getElementById("azAcctRoleSelect").value,
          profile: readProfileFromModalInputs()
        });
        const st = doc.getElementById("azAcctSyncStatusTxt");
        if (st) st.textContent = res.ok ? ("Conta conectada (" + res.deviceRole.label + "). Dados em cache offline e sincronizados.") : res.error;
        if (typeof global.showToast === "function") global.showToast(res.ok ? "Cadastro unico ativo (" + res.deviceRole.shortLabel + ")." : res.error);
      });
      doc.getElementById("azAcctSyncNowBtn").addEventListener("click", async function () {
        const r = await pushAccountSyncSnapshot();
        const st = doc.getElementById("azAcctSyncStatusTxt");
        if (st) st.textContent = r.ok ? "Pacote cifrado (Colete <-> Bolso) sincronizado." : "Conecte a conta com ID e Senha para sincronizar entre aparelhos.";
      });
      doc.getElementById("azMedSaveBtn").addEventListener("click", async function () {
        if (global.AzBiometrics && typeof global.AzBiometrics.saveConfig === "function") {
          const rEl = doc.getElementById("azBioRestHrInput");
          const lEl = doc.getElementById("azBioLimitHrInput");
          global.AzBiometrics.saveConfig({
            restingHr: rEl ? Number(rEl.value) : 70,
            hrAlertLimit: lEl ? Number(lEl.value) : 160
          });
        }
        await saveProfile(readProfileFromModalInputs());
        if (typeof global.showToast === "function") global.showToast("Ficha medica e contatos salvos no cache offline.");
      });
      const bioPairBtn = doc.getElementById("azBioPairBleBtn");
      if (bioPairBtn) {
        bioPairBtn.addEventListener("click", async function () {
          if (!global.AzBiometrics || typeof global.AzBiometrics.connectBle !== "function") return;
          try {
            await global.AzBiometrics.connectBle();
            if (typeof global.showToast === "function") global.showToast("Relogio BLE pareado.");
          } catch (err) {
            if (typeof global.showToast === "function") global.showToast("BLE indisponivel ou cancelado.");
          }
          syncBiometricProfileUi();
        });
      }
      const bioDiscBtn = doc.getElementById("azBioDisconnectBtn");
      if (bioDiscBtn) {
        bioDiscBtn.addEventListener("click", function () {
          if (global.AzBiometrics && typeof global.AzBiometrics.disconnectDevice === "function") {
            global.AzBiometrics.disconnectDevice();
          }
          syncBiometricProfileUi();
        });
      }
      if (global.AzBiometrics && typeof global.AzBiometrics.subscribe === "function") {
        global.AzBiometrics.subscribe(function () { syncBiometricProfileUi(); });
      }
      doc.getElementById("azMedOpenGuarnicaoBtn").addEventListener("click", function () {
        closeAccountModal();
        openGuarnicaoRosterModal();
      });
    }
    return modal;
  }

  function readProfileFromModalInputs() {
    return {
      indicativo: doc.getElementById("azMedIndicativoInput") ? doc.getElementById("azMedIndicativoInput").value : "",
      unitBpmCia: doc.getElementById("azMedUnitInput") ? doc.getElementById("azMedUnitInput").value : "",
      phone: doc.getElementById("azMedPhoneInput") ? normalizePhoneStr(doc.getElementById("azMedPhoneInput").value) : "",
      bloodType: doc.getElementById("azMedBloodSelect") ? doc.getElementById("azMedBloodSelect").value : "NI",
      allergies: doc.getElementById("azMedAllergiesInput") ? doc.getElementById("azMedAllergiesInput").value : "",
      medicalConditions: doc.getElementById("azMedCondInput") ? doc.getElementById("azMedCondInput").value : "",
      emergencyContacts: normalizeContactsList(doc.getElementById("azMedContactsInput") ? doc.getElementById("azMedContactsInput").value : ""),
      medicalVisibility: {
        bloodType: doc.getElementById("azVisBloodSelect") ? doc.getElementById("azVisBloodSelect").value : "guarnicao",
        allergies: doc.getElementById("azVisAllergiesSelect") ? doc.getElementById("azVisAllergiesSelect").value : "guarnicao",
        medicalConditions: doc.getElementById("azVisCondSelect") ? doc.getElementById("azVisCondSelect").value : "guarnicao",
        ifak: doc.getElementById("azVisIfakSelect") ? doc.getElementById("azVisIfakSelect").value : "guarnicao",
        emergencyContacts: doc.getElementById("azVisContactsSelect") ? doc.getElementById("azVisContactsSelect").value : "guarnicao"
      },
      shareMedicalMode: doc.getElementById("azMedPrivacySelect") ? doc.getElementById("azMedPrivacySelect").value : "guarnicao"
    };
  }

  function syncBiometricProfileUi() {
    if (!global.AzBiometrics || typeof global.AzBiometrics.getSnapshot !== "function") return;
    const snap = global.AzBiometrics.getSnapshot();
    const stEl = doc.getElementById("azBioStatusBadge");
    const rdEl = doc.getElementById("azBioReadoutTxt");
    const restEl = doc.getElementById("azBioRestHrInput");
    const limEl = doc.getElementById("azBioLimitHrInput");
    if (stEl) {
      stEl.textContent = snap.status || "Desconectado";
      stEl.style.color = snap.status === "Conectado" ? "#2E7D32" : (snap.status === "Reconectando" ? "#C5A869" : "#9CA3AF");
    }
    if (rdEl) {
      const fcTxt = Number.isFinite(snap.fc) ? Math.round(snap.fc) + " bpm" : "-- bpm";
      const batTxt = Number.isFinite(snap.batteryPct) ? snap.batteryPct + "%" : "--";
      const pktTxt = snap.lastPacketTs ? new Date(snap.lastPacketTs).toLocaleTimeString("pt-BR") : "--";
      rdEl.textContent = "FC: " + fcTxt + " • Bateria: " + batTxt + " • Ultimo pacote: " + pktTxt;
    }
    if (restEl && doc.activeElement !== restEl) restEl.value = String(snap.restingHr || 70);
    if (limEl && doc.activeElement !== limEl) limEl.value = String(snap.hrAlertLimit || 160);
    const devIdEl = doc.getElementById("azSecDeviceIdTxt");
    const revListEl = doc.getElementById("azSecRevokedListTxt");
    if (devIdEl && global.AzCrypto && typeof global.AzCrypto.getCachedDeviceId === "function") {
      const cid = global.AzCrypto.getCachedDeviceId();
      devIdEl.textContent = "ID: " + (cid || "aguardando WebCrypto");
    }
    if (revListEl && global.AzCrypto && typeof global.AzCrypto.listRevokedDevices === "function") {
      const room = (global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode) || "DEFAULT";
      const revs = global.AzCrypto.listRevokedDevices(room);
      revListEl.textContent = revs.length ? ("Revogados (" + room + "): " + revs.join(", ")) : "Nenhum aparelho revogado na sala.";
    }
    const strictBtnEl = doc.getElementById("azSecStrictSigToggleBtn");
    if (strictBtnEl) {
      const strictOn = isStrictSignatureEnabled();
      strictBtnEl.textContent = "Exigir assinatura obrigatória (az_room_strict_sig_v1): " + (strictOn ? "ON" : "OFF");
      strictBtnEl.style.background = strictOn ? "#C5A869" : "#161616";
      strictBtnEl.style.borderColor = strictOn ? "#C5A869" : "#3A362C";
      strictBtnEl.style.color = strictOn ? "#0D0D0D" : "#D6D3C9";
    }
  }

  function syncAccountUiAll() {
    if (!doc) return;
    const acc = getAccount();
    const roleInfo = getDeviceRoleInfo();
    const p = acc.profile;

    const pairs = [
      ["azAcctIdInput", acc.accountId],
      ["azAcctRoleSelect", roleInfo.id],
      ["azMedIndicativoInput", p.indicativo],
      ["azMedUnitInput", p.unitBpmCia],
      ["azMedPhoneInput", p.phone],
      ["azMedBloodSelect", p.bloodType],
      ["azMedAllergiesInput", p.allergies],
      ["azMedCondInput", p.medicalConditions],
      ["azMedContactsInput", p.emergencyContacts.join(", ")],
      ["azMedPrivacySelect", p.shareMedicalMode],
      ["azCfgAcctIdInput", acc.accountId],
      ["azCfgDeviceRoleSelect", roleInfo.id],
      ["azCfgMedIndicativoInput", p.indicativo],
      ["azCfgMedUnitInput", p.unitBpmCia],
      ["azCfgMedPhoneInput", p.phone],
      ["azCfgMedBloodSelect", p.bloodType],
      ["azCfgMedAllergiesInput", p.allergies],
      ["azCfgMedCondInput", p.medicalConditions],
      ["azCfgMedContactsInput", p.emergencyContacts.join(", ")],
      ["azCfgMedPrivacySelect", p.shareMedicalMode],
      ["azVisBloodSelect", (p.medicalVisibility && p.medicalVisibility.bloodType) || "guarnicao"],
      ["azVisAllergiesSelect", (p.medicalVisibility && p.medicalVisibility.allergies) || "guarnicao"],
      ["azVisCondSelect", (p.medicalVisibility && p.medicalVisibility.medicalConditions) || "guarnicao"],
      ["azVisIfakSelect", (p.medicalVisibility && p.medicalVisibility.ifak) || "guarnicao"],
      ["azVisContactsSelect", (p.medicalVisibility && p.medicalVisibility.emergencyContacts) || "guarnicao"]
    ];
    pairs.forEach(function (kv) {
      const el = doc.getElementById(kv[0]);
      if (el && doc.activeElement !== el) el.value = kv[1] || "";
    });

    const sumEl = doc.getElementById("azMedIfakSummaryBox");
    if (sumEl) {
      let items = Array.isArray(p.ifakSummary) ? p.ifakSummary : [];
      if (!items.length && global.AzAphAssist && typeof global.AzAphAssist.getIfakSummary === "function") {
        items = global.AzAphAssist.getIfakSummary();
      }
      const avail = items.filter(function (x) { return Number(x.qty) > 0; }).map(function (x) { return x.label + " (" + x.qty + ")"; });
      sumEl.textContent = avail.length ? ("IFAK disponível: " + avail.join(", ")) : "IFAK disponível: nenhum item registrado.";
    }
    syncBiometricProfileUi();

    const devCount = acc.devices && typeof acc.devices === "object" ? Object.keys(acc.devices).length : 0;
    const dockBadge = doc.getElementById("azDockDeviceRoleBadge");
    if (dockBadge) {
      dockBadge.textContent = roleInfo.shortLabel + (p.bloodType && p.bloodType !== "NI" ? (" • " + p.bloodType) : "") + (devCount > 1 ? (" • " + devCount + " AP.") : "");
    }
    const cfgBadge = doc.getElementById("azCfgAcctStatusBadge");
    if (cfgBadge) {
      cfgBadge.textContent = (acc.loggedIn ? (p.indicativo || acc.accountId) : "Modo local") + " • " + roleInfo.shortLabel + (devCount > 1 ? (" (" + devCount + " ap.)") : "");
    }
    const rawDisplayName = (p.indicativo || acc.accountId || "ADMINISTRADOR");
    const cleanDisplayName = /^(OPERADOR\s+)?COMANDO01$|^COMANDO\s+MASTER$/i.test(String(rawDisplayName).trim()) ? "ADMINISTRADOR" : rawDisplayName;
    const cfgName = doc.getElementById("azCfgProfileName");
    if (cfgName) {
      cfgName.textContent = cleanDisplayName;
    }
    const cfgSub = doc.getElementById("azCfgProfileSub");
    if (cfgSub) {
      cfgSub.textContent = "Indicativo • " + roleInfo.shortLabel;
    }
    const cfgRing = doc.getElementById("azCfgProfileRing");
    const aphRing = doc.getElementById("azAphProfileRing");
    const aphName = doc.getElementById("azAphProfileName");
    const aphSub = doc.getElementById("azAphProfileSub");
    const avUrl = getAvatarDataUrl();
    const hasValidAv = avUrl && /^data:image\/|^https?:\/\//i.test(avUrl);
    const ringHtml = hasValidAv
      ? '<img src="' + avUrl.replace(/"/g, "&quot;") + '" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:9999px;display:block;pointer-events:none;" />'
      : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="pointer-events:none;"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="10" r="3"/><path d="M7 20.662V19a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v1.662"/></svg>';
    if (cfgRing) cfgRing.innerHTML = ringHtml;
    if (aphRing) aphRing.innerHTML = ringHtml;
    if (aphName) aphName.textContent = cleanDisplayName;
    if (aphSub) aphSub.textContent = (p.bloodType && p.bloodType !== "NI" ? ("ABO: " + p.bloodType + " • ") : "") + "Prontuário, alergias e IFAK";
  }

  function getAvatarDataUrl() {
    try {
      if (global.AzRedeMensagens && typeof global.AzRedeMensagens.getProfilePhoto === "function") {
        const p = global.AzRedeMensagens.getProfilePhoto();
        if (p) return p;
      }
      if (global.localStorage) {
        const s = global.localStorage.getItem("az_user_avatar_v1");
        if (s) return s;
        const raw = global.localStorage.getItem("az_rede_operator_profile_v1");
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && parsed.emblemaDataUrl) return String(parsed.emblemaDataUrl);
        }
      }
    } catch (_) {}
    return "";
  }

  function setAvatarDataUrl(dataUrl) {
    const val = String(dataUrl || "");
    try {
      if (global.localStorage) {
        if (val) global.localStorage.setItem("az_user_avatar_v1", val);
        else global.localStorage.removeItem("az_user_avatar_v1");
      }
    } catch (_) {}
    if (global.AzRedeMensagens && typeof global.AzRedeMensagens.setProfilePhoto === "function") {
      try { global.AzRedeMensagens.setProfilePhoto(val); } catch (_) {}
    } else {
      try {
        if (global.localStorage) {
          const raw = global.localStorage.getItem("az_rede_operator_profile_v1");
          const parsed = raw ? JSON.parse(raw) : {};
          parsed.emblemaDataUrl = val;
          global.localStorage.setItem("az_rede_operator_profile_v1", JSON.stringify(parsed));
        }
      } catch (_) {}
    }
    syncAccountUiAll();
  }

  function openAvatarCropModal(file, onSave, onCancel) {
    if (!file || typeof FileReader === "undefined") return;
    const rd = new FileReader();
    rd.onload = function () {
      const raw = String(rd.result || "");
      if (typeof Image === "undefined" || !doc || !doc.body) { onSave(raw); return; }
      const img = new Image();
      img.onload = function () {
        const prev = doc.getElementById("azCfgAvatarCropModal");
        if (prev) prev.remove();

        const modal = doc.createElement("div");
        modal.id = "azCfgAvatarCropModal";
        modal.style.cssText = "position:fixed;inset:0;z-index:100150;background:rgba(0,0,0,0.86);display:flex;align-items:center;justify-content:center;padding:12px;box-sizing:border-box;";
        modal.innerHTML =
          '<div style="width:100%;max-width:min(400px,100%);background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:12px;font-family:system-ui,sans-serif;box-sizing:border-box;overflow:hidden;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;box-sizing:border-box;max-width:100%;">' +
              '<span style="font:700 15px system-ui,sans-serif;color:#F5F5F5;">Enquadrar foto</span>' +
              '<button type="button" id="azCfgAvatarCropResetBtn" style="background:none;border:none;color:#C5A869;font:600 12px system-ui,sans-serif;cursor:pointer;padding:4px 6px;box-sizing:border-box;">Centralizar</button>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;align-items:center;gap:6px;box-sizing:border-box;max-width:100%;">' +
              '<canvas id="azCfgAvatarCropCanvas" width="160" height="160" style="width:168px;height:168px;max-width:100%;border-radius:9999px;border:2px solid #C5A869;background:#0D0D0D;touch-action:none;cursor:grab;display:block;box-sizing:border-box;"></canvas>' +
              '<span style="font:500 12px system-ui,sans-serif;color:#9CA3AF;text-align:center;">Arraste a foto ou ajuste os controles abaixo</span>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:8px;width:100%;max-width:100%;box-sizing:border-box;">' +
              '<label style="display:flex;align-items:center;gap:8px;width:100%;max-width:100%;box-sizing:border-box;font:600 12px system-ui,sans-serif;color:#D1D5DB;">' +
                '<span style="width:46px;flex-shrink:0;">Zoom</span>' +
                '<input type="range" id="azCfgAvatarZoomRange" min="1" max="3" step="0.05" value="1" style="flex:1;min-width:0;max-width:100%;accent-color:#C5A869;box-sizing:border-box;" />' +
              '</label>' +
              '<label style="display:flex;align-items:center;gap:8px;width:100%;max-width:100%;box-sizing:border-box;font:600 12px system-ui,sans-serif;color:#D1D5DB;">' +
                '<span style="width:46px;flex-shrink:0;">Pos. X</span>' +
                '<input type="range" id="azCfgAvatarPosXRange" min="-100" max="100" step="1" value="0" style="flex:1;min-width:0;max-width:100%;accent-color:#C5A869;box-sizing:border-box;" />' +
              '</label>' +
              '<label style="display:flex;align-items:center;gap:8px;width:100%;max-width:100%;box-sizing:border-box;font:600 12px system-ui,sans-serif;color:#D1D5DB;">' +
                '<span style="width:46px;flex-shrink:0;">Pos. Y</span>' +
                '<input type="range" id="azCfgAvatarPosYRange" min="-100" max="100" step="1" value="0" style="flex:1;min-width:0;max-width:100%;accent-color:#C5A869;box-sizing:border-box;" />' +
              '</label>' +
            '</div>' +
            '<div style="display:flex;gap:8px;width:100%;max-width:100%;box-sizing:border-box;">' +
              '<button type="button" id="azCfgAvatarCropCancelBtn" style="flex:1;min-width:0;max-width:100%;padding:11px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1C1C1F;color:#F5F5F5;font:600 13px system-ui,sans-serif;cursor:pointer;box-sizing:border-box;">Cancelar</button>' +
              '<button type="button" id="azCfgAvatarCropSaveBtn" style="flex:1;min-width:0;max-width:100%;padding:11px;border-radius:10px;border:none;background:#C5A869;color:#0D0D0D;font:700 13px system-ui,sans-serif;cursor:pointer;box-sizing:border-box;">Salvar foto</button>' +
            '</div>' +
          '</div>';
        doc.body.appendChild(modal);

        const cv = doc.getElementById("azCfgAvatarCropCanvas");
        const ctx = cv && cv.getContext ? cv.getContext("2d") : null;
        const zoomInp = doc.getElementById("azCfgAvatarZoomRange");
        const xInp = doc.getElementById("azCfgAvatarPosXRange");
        const yInp = doc.getElementById("azCfgAvatarPosYRange");
        const resetBtn = doc.getElementById("azCfgAvatarCropResetBtn");
        const cancelBtn = doc.getElementById("azCfgAvatarCropCancelBtn");
        const saveBtn = doc.getElementById("azCfgAvatarCropSaveBtn");

        const iw = img.width || 160;
        const ih = img.height || 160;
        const baseScale = Math.max(160 / iw, 160 / ih);
        let zoom = 1;
        let panX = 0;
        let panY = 0;

        function getPanLimits() {
          const scale = baseScale * zoom;
          const drawW = iw * scale;
          const drawH = ih * scale;
          return {
            scale: scale,
            drawW: drawW,
            drawH: drawH,
            maxX: Math.max(24, (drawW - 160) / 2),
            maxY: Math.max(24, (drawH - 160) / 2)
          };
        }

        function renderCrop() {
          if (!ctx) return;
          const lim = getPanLimits();
          const dx = (160 - lim.drawW) / 2 + (panX / 100) * lim.maxX;
          const dy = (160 - lim.drawH) / 2 + (panY / 100) * lim.maxY;
          ctx.fillStyle = "#0D0D0D";
          ctx.fillRect(0, 0, 160, 160);
          ctx.drawImage(img, dx, dy, lim.drawW, lim.drawH);
        }

        renderCrop();

        if (zoomInp) zoomInp.oninput = function () { zoom = Number(zoomInp.value) || 1; renderCrop(); };
        if (xInp) xInp.oninput = function () { panX = Number(xInp.value) || 0; renderCrop(); };
        if (yInp) yInp.oninput = function () { panY = Number(yInp.value) || 0; renderCrop(); };

        if (resetBtn) {
          resetBtn.onclick = function () {
            zoom = 1; panX = 0; panY = 0;
            if (zoomInp) zoomInp.value = "1";
            if (xInp) xInp.value = "0";
            if (yInp) yInp.value = "0";
            renderCrop();
          };
        }

        if (cv) {
          let dragging = false;
          let lastX = 0;
          let lastY = 0;
          cv.onpointerdown = function (ev) {
            dragging = true;
            lastX = ev.clientX;
            lastY = ev.clientY;
            cv.style.cursor = "grabbing";
            if (cv.setPointerCapture) { try { cv.setPointerCapture(ev.pointerId); } catch (_) {} }
          };
          cv.onpointermove = function (ev) {
            if (!dragging) return;
            const lim = getPanLimits();
            const dpxX = ev.clientX - lastX;
            const dpxY = ev.clientY - lastY;
            lastX = ev.clientX;
            lastY = ev.clientY;
            panX = Math.max(-100, Math.min(100, panX + (dpxX / lim.maxX) * 100));
            panY = Math.max(-100, Math.min(100, panY + (dpxY / lim.maxY) * 100));
            if (xInp) xInp.value = String(Math.round(panX));
            if (yInp) yInp.value = String(Math.round(panY));
            renderCrop();
          };
          const stopDrag = function () {
            dragging = false;
            cv.style.cursor = "grab";
          };
          cv.onpointerup = stopDrag;
          cv.onpointercancel = stopDrag;
        }

        const closeModal = function () {
          if (modal && modal.parentNode) modal.parentNode.removeChild(modal);
        };
        modal.onclick = function (ev) {
          if (ev && ev.target === modal) {
            closeModal();
            if (typeof onCancel === "function") onCancel();
          }
        };
        if (cancelBtn) {
          cancelBtn.onclick = function () {
            closeModal();
            if (typeof onCancel === "function") onCancel();
          };
        }
        if (saveBtn) {
          saveBtn.onclick = function () {
            let out = raw;
            try {
              if (cv) out = cv.toDataURL("image/jpeg", 0.85);
            } catch (_) {}
            closeModal();
            onSave(out);
          };
        }
      };
      img.onerror = function () { onSave(raw); };
      img.src = raw;
    };
    rd.readAsDataURL(file);
  }

  function openAvatarFullscreen(url) {
    if (!doc || !doc.body || !url) return;
    const prev = doc.getElementById("azCfgAvatarFullscreenModal");
    if (prev) prev.remove();
    const m = doc.createElement("div");
    m.id = "azCfgAvatarFullscreenModal";
    m.style.cssText = "position:fixed;inset:0;z-index:100140;background:rgba(0,0,0,0.92);display:flex;flex-direction:column;align-items:center;justify-content:center;padding:16px;gap:14px;box-sizing:border-box;";
    m.innerHTML =
      '<img src="' + String(url).replace(/"/g, "&quot;") + '" alt="Foto de perfil" style="max-width:min(100%,420px);max-height:72vh;border-radius:16px;border:1px solid #C5A869;object-fit:contain;background:#0D0D0D;box-sizing:border-box;" />' +
      '<button type="button" id="azCfgAvatarFullCloseBtn" style="max-width:100%;padding:10px 22px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#161616;color:#F5F5F5;font:600 13px system-ui,sans-serif;cursor:pointer;box-sizing:border-box;">Fechar</button>';
    doc.body.appendChild(m);
    const close = function () { if (m && m.parentNode) m.parentNode.removeChild(m); };
    m.onclick = function (ev) { if (ev && ev.target === m) close(); };
    const cb = doc.getElementById("azCfgAvatarFullCloseBtn");
    if (cb) cb.onclick = close;
  }

  function openAvatarMenu() {
    if (!doc || !doc.body) return;
    const existing = doc.getElementById("azCfgAvatarSheet");
    if (existing) existing.remove();
    const curAvatar = getAvatarDataUrl();
    const hasPhoto = Boolean(curAvatar);
    const sheet = doc.createElement("div");
    sheet.id = "azCfgAvatarSheet";
    sheet.style.cssText = "position:fixed;inset:0;z-index:100120;background:rgba(0,0,0,0.72);display:flex;align-items:flex-end;justify-content:center;padding:12px;box-sizing:border-box;";
    sheet.innerHTML =
      '<div style="width:100%;max-width:min(440px,100%);background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:8px;font-family:system-ui,sans-serif;box-sizing:border-box;overflow:hidden;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:2px;max-width:100%;box-sizing:border-box;">' +
          '<span style="font:700 15px system-ui,sans-serif;color:#F5F5F5;">Foto de perfil</span>' +
          '<button type="button" id="azCfgAvatarCloseBtn" style="background:none;border:none;color:#9CA3AF;font:600 13px system-ui,sans-serif;cursor:pointer;box-sizing:border-box;">Fechar</button>' +
        '</div>' +
        (hasPhoto ? '<button type="button" id="azCfgAvatarViewBtn" style="width:100%;max-width:100%;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1C1C1F;color:#F5F5F5;font:600 14px system-ui,sans-serif;cursor:pointer;box-sizing:border-box;">Ver foto</button>' : '') +
        '<label for="azCfgAvatarSheetFileInp" style="width:100%;max-width:100%;padding:12px;border-radius:10px;border:none;background:#C5A869;color:#0D0D0D;font:700 14px system-ui,sans-serif;cursor:pointer;text-align:center;display:block;box-sizing:border-box;">' + (hasPhoto ? 'Trocar foto' : 'Adicionar foto') + '</label>' +
        '<input type="file" id="azCfgAvatarSheetFileInp" accept="image/*" style="position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0.01;" />' +
        (hasPhoto ? '<button type="button" id="azCfgAvatarRemoveBtn" style="width:100%;max-width:100%;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1C1C1F;color:#EF4444;font:600 14px system-ui,sans-serif;cursor:pointer;box-sizing:border-box;">Remover foto</button>' : '') +
      '</div>';
    doc.body.appendChild(sheet);
    const closeSheet = function () { if (sheet && sheet.parentNode) sheet.parentNode.removeChild(sheet); };
    sheet.onclick = function (ev) { if (ev && ev.target === sheet) closeSheet(); };
    const closeBtn = doc.getElementById("azCfgAvatarCloseBtn");
    if (closeBtn) closeBtn.onclick = closeSheet;
    const viewBtn = doc.getElementById("azCfgAvatarViewBtn");
    if (viewBtn) {
      viewBtn.onclick = function () {
        closeSheet();
        openAvatarFullscreen(curAvatar);
      };
    }
    const fileInp = doc.getElementById("azCfgAvatarSheetFileInp");
    if (fileInp) {
      fileInp.onchange = function () {
        const f = fileInp.files && fileInp.files[0];
        if (!f) return;
        openAvatarCropModal(f, function (dataUrl) {
          setAvatarDataUrl(dataUrl);
          closeSheet();
        }, function () {
          fileInp.value = "";
        });
      };
    }
    const remBtn = doc.getElementById("azCfgAvatarRemoveBtn");
    if (remBtn) {
      remBtn.onclick = function () {
        setAvatarDataUrl("");
        closeSheet();
      };
    }
  }

  async function queryBrowserPermission(name) {
    try {
      if (global.navigator && global.navigator.permissions && typeof global.navigator.permissions.query === "function") {
        const res = await global.navigator.permissions.query({ name: name });
        return res && res.state === "granted";
      }
    } catch (_) {}
    return null;
  }

  async function runDeviceDiagnostics() {
    const listEl = doc && doc.getElementById("azDeviceDiagList");
    if (!listEl) return;
    listEl.innerHTML = '<div class="py-2 text-gray-400">Verificando permiss\u00F5es e servi\u00E7os...</div>';
    const nativePlug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    let st = null;
    if (nativePlug && typeof nativePlug.getBackgroundReadinessJson === "function") {
      try {
        st = await nativePlug.getBackgroundReadinessJson();
      } catch (_) {}
    }
    if (!st) {
      const geoPerm = await queryBrowserPermission("geolocation");
      const camPerm = await queryBrowserPermission("camera");
      const micPerm = await queryBrowserPermission("microphone");
      const notifOk = (typeof global.Notification !== "undefined") ? (global.Notification.permission === "granted") : false;
      st = {
        hasFineLocation: Boolean(geoPerm),
        hasBackgroundLocation: false,
        hasPostNotifications: notifOk,
        ignoringBattery: true,
        gpsSystemEnabled: Boolean(global.navigator && global.navigator.geolocation),
        hasCamera: Boolean(camPerm),
        hasMicrophone: Boolean(micPerm),
        canScheduleExactAlarms: true,
        serviceRunning: false,
        _webFallback: true
      };
    }
    const rows = [
      { key: "fine_location", label: "Localiza\u00E7\u00E3o precisa", ok: Boolean(st.hasFineLocation), fixable: true },
      { key: "bg_location", label: "Localiza\u00E7\u00E3o em segundo plano (Tempo todo)", ok: Boolean(st.hasBackgroundLocation), fixable: !st._webFallback },
      { key: "notifications", label: "Notifica\u00E7\u00F5es", ok: Boolean(st.hasPostNotifications), fixable: true },
      { key: "battery", label: "Bateria sem restri\u00E7\u00F5es", ok: Boolean(st.ignoringBattery), fixable: !st._webFallback },
      { key: "gps_system", label: "GPS / Localiza\u00E7\u00E3o do sistema", ok: Boolean(st.gpsSystemEnabled), fixable: !st._webFallback },
      { key: "camera", label: "C\u00E2mera (QR Code / Scanner)", ok: Boolean(st.hasCamera), fixable: true },
      { key: "microphone", label: "Microfone (\u00E1udio / voz)", ok: Boolean(st.hasMicrophone), fixable: true },
      { key: "exact_alarm", label: "Alarme exato", ok: Boolean(st.canScheduleExactAlarms), fixable: !st._webFallback },
      { key: "bg_service", label: "Servi\u00E7o em segundo plano", ok: Boolean(st.serviceRunning), okText: "Ativo", failText: "Parado", fixable: false }
    ];
    listEl.innerHTML = rows.map(function (r) {
      const okTxt = r.okText || "Habilitada";
      const failTxt = r.failText || "Desabilitada";
      const statusHtml = r.ok
        ? '<span style="color:#4ADE80;font-weight:600;">' + okTxt + '</span>'
        : '<span style="color:#F59E0B;font-weight:600;">' + failTxt + '</span>';
      const fixBtn = (!r.ok && r.fixable)
        ? '<button type="button" data-az-diag-fix="' + r.key + '" class="px-2.5 py-1 rounded-md bg-[#1C1C1F] border border-[rgba(255,255,255,0.08)] text-[#C5A869] text-[12px] font-semibold cursor-pointer shrink-0">Corrigir</button>'
        : '';
      return '<div class="py-2.5 flex items-center justify-between gap-2">' +
        '<div class="min-w-0">' +
          '<div class="text-xs font-medium text-[#F5F5F5]">' + r.label + '</div>' +
          '<div class="text-[12px] mt-0.5">' + statusHtml + '</div>' +
        '</div>' +
        fixBtn +
      '</div>';
    }).join("");
    listEl.querySelectorAll("[data-az-diag-fix]").forEach(function (btn) {
      btn.onclick = async function () {
        const k = btn.getAttribute("data-az-diag-fix");
        const notifyBlocked = function (msg) {
          if (typeof global.showToast === "function") {
            global.showToast(msg, 4500, true);
          }
        };
        if (nativePlug && typeof nativePlug.openDiagnosticFix === "function") {
          try {
            const res = await nativePlug.openDiagnosticFix({ kind: k });
            if (res && res.ok === false) notifyBlocked("Abra as Configurações do aparelho para liberar esta permissão.");
          } catch (err) {
            notifyBlocked("Não foi possível abrir o ajuste automático. Libere nas Configurações do aparelho.");
          }
        } else {
          if (k === "notifications" && typeof global.Notification !== "undefined" && global.Notification.requestPermission) {
            try {
              const p = await global.Notification.requestPermission();
              if (p === "denied") notifyBlocked("Notificações bloqueadas no navegador. Libere nas configurações do site.");
            } catch (_) {
              notifyBlocked("Não foi possível solicitar permissão de notificações neste navegador.");
            }
          } else if (k === "fine_location" && global.navigator && global.navigator.geolocation) {
            try {
              global.navigator.geolocation.getCurrentPosition(
                function () { runDeviceDiagnostics(); },
                function (geoErr) {
                  if (geoErr && geoErr.code === 1) notifyBlocked("Localização bloqueada no navegador. Libere o GPS nas permissões do site.");
                  else notifyBlocked("Não foi possível obter localização agora. Verifique o GPS do aparelho.");
                },
                { enableHighAccuracy: true, timeout: 6000 }
              );
            } catch (_) {
              notifyBlocked("Localização indisponível neste navegador.");
            }
          } else if ((k === "camera" || k === "microphone") && global.navigator && global.navigator.mediaDevices && global.navigator.mediaDevices.getUserMedia) {
            try {
              const stream = await global.navigator.mediaDevices.getUserMedia(k === "camera" ? { video: true } : { audio: true });
              if (stream && stream.getTracks) stream.getTracks().forEach(function (t) { t.stop(); });
            } catch (_) {
              notifyBlocked((k === "camera" ? "Câmera" : "Microfone") + " bloqueado(a) no navegador. Libere nas permissões do site.");
            }
          } else {
            notifyBlocked("Libere esta permissão nas configurações do navegador ou aparelho.");
          }
        }
        setTimeout(runDeviceDiagnostics, 700);
      };
    });
  }

  function openAccountModal() {
    const m = ensureAccountModalDom();
    if (!m) return null;
    syncAccountUiAll();
    m.style.display = "flex";
    return m;
  }

  function closeAccountModal() {
    const m = doc && doc.getElementById("azAccountProfileModal");
    if (!m || m.style.display === "none") return false;
    m.style.display = "none";
    return true;
  }

  function ensureMedicalInspectModalDom() {
    if (!doc) return null;
    let m = doc.getElementById("azMedicalInspectModal");
    if (!m) {
      m = doc.createElement("div");
      m.id = "azMedicalInspectModal";
      m.setAttribute("role", "dialog");
      m.setAttribute("aria-modal", "true");
      m.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-high,100095);background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:max(12px,var(--az-safe-top,0px)) max(12px,var(--az-safe-right,0px)) max(12px,var(--az-safe-bottom,0px)) max(12px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";
      m.innerHTML = [
        '<div style="width:100%;max-width:460px;background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;padding:14px;color:#FFFFFF;display:flex;flex-direction:column;gap:10px;">',
          '<div style="display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #2E2B24;padding-bottom:8px;">',
            '<div>',
              '<div style="font-size:12px;color:#C5A869;font-weight:900;">FICHA MEDICA / GUARNIÇAO</div>',
              '<div id="azMedInspectTitle" style="font-size:14px;font-weight:900;color:#FFFFFF;">OPERADOR</div>',
            '</div>',
            '<button type="button" id="azMedInspectCloseBtn" style="min-width:44px;min-height:44px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div id="azMedInspectBody"></div>',
        '</div>'
      ].join("");
      doc.body.appendChild(m);
      doc.getElementById("azMedInspectCloseBtn").addEventListener("click", closeMedicalInspectModal);
    }
    return m;
  }

  function openOperatorMedicalModal(opOrUid, ctx) {
    const m = ensureMedicalInspectModalDom();
    if (!m) return null;
    let rec = typeof opOrUid === "string"
      ? readRecurrentRoster().find(function (x) { return x.uid === opOrUid || normFold(x.indicativo) === normFold(opOrUid); })
      : opOrUid;
    if (!rec) return null;
    rec = normalizeRosterEntry(rec);
    const inRoom = Boolean(global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode);
    const titleEl = doc.getElementById("azMedInspectTitle");
    const bodyEl = doc.getElementById("azMedInspectBody");
    if (titleEl) titleEl.textContent = rec.indicativo + (rec.unitBpmCia ? (" • " + rec.unitBpmCia) : "");
    if (bodyEl) bodyEl.innerHTML = buildMedicalCardHtml(rec, Object.assign({ inAuthorizedRoom: inRoom }, ctx || {}));
    m.style.display = "flex";
    return m;
  }

  function closeMedicalInspectModal() {
    const m = doc && doc.getElementById("azMedicalInspectModal");
    if (!m || m.style.display === "none") return false;
    m.style.display = "none";
    return true;
  }

  function ensureGuarnicaoModalDom() {
    if (!doc) return null;
    let modal = doc.getElementById("azGuarnicaoRosterModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azGuarnicaoRosterModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-high,100095);background:rgba(1,1,1,0.94);align-items:center;justify-content:center;padding:max(10px,var(--az-safe-top,0px)) max(10px,var(--az-safe-right,0px)) max(10px,var(--az-safe-bottom,0px)) max(10px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:560px;max-height:92dvh;background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;color:#FFFFFF;">',
          '<div style="background:#010101;border-bottom:1px solid #C5A869;padding:10px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;">',
            '<div>',
              '<div style="font-size:12px;font-weight:900;color:#C5A869;">CONEXOES ENTRE OPERADORES • REDE SOCIAL</div>',
              '<div style="font-size:12.5px;font-weight:900;color:#FFFFFF;">Minha Rede &amp; Guarnicao</div>',
            '</div>',
            '<button type="button" id="azGuarnicaoCloseBtn" style="min-width:44px;min-height:44px;border-radius:9px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div style="padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:10px;">',
            '<div style="background:#161616;border:1px solid #2E2B24;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;">',
              '<div style="font-size:12px;font-weight:900;color:#C5A869;">BUSCAR E CONECTAR PERFIL EXISTENTE (POR N. DE POLICIA)</div>',
              '<div style="font-size:12px;color:#D1D5DB;">Cada militar cria seu proprio perfil no AZIMUTE. Busque aqui perfis existentes para conectar e acompanhar servicos juntos.</div>',
              '<div style="display:flex;gap:6px;">',
                '<input id="azGrSearchInput" type="text" placeholder="N. de Policia ou Nome de Guerra..." style="flex:1;min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #C5A869;color:#FFFFFF;font-size:12px;">',
                '<button type="button" id="azGrSearchBtn" style="min-height:44px;padding:0 12px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Buscar</button>',
              '</div>',
              '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">',
                '<select id="azGrFreqSelect" style="min-height:44px;padding:0 8px;border-radius:8px;background:#0D0D0D;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
                  '<option value="sempre">Frequencia: Sempre / Mesma Guarnicao</option>',
                  '<option value="frequente" selected>Frequencia: Frequente (Turno)</option>',
                  '<option value="esporadico">Frequencia: Esporadico</option>',
                  '<option value="apoio">Frequencia: Apoio Externo</option>',
                '</select>',
                '<input id="azGrPlatoonInput" type="text" placeholder="Pelotao / Guarnicao (ex: 1 Pel, TM-01)" style="min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #3A362C;color:#FFFFFF;font-size:12px;">',
              '</div>',
              '<div id="azGrSearchResults" style="display:flex;flex-direction:column;gap:5px;"></div>',
            '</div>',
            '<div id="azGuarnicaoModalList" style="display:flex;flex-direction:column;gap:8px;"></div>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);
      doc.getElementById("azGuarnicaoCloseBtn").addEventListener("click", closeGuarnicaoModal);
      const runProfileSearch = function () {
        const resBox = doc.getElementById("azGrSearchResults");
        const q = (doc.getElementById("azGrSearchInput")?.value || "").trim();
        if (!resBox) return;
        const matches = (global.AzAuth && typeof global.AzAuth.findOperatorByPoliceNumber === "function")
          ? global.AzAuth.findOperatorByPoliceNumber(q)
          : [];
        if (!matches.length) {
          resBox.innerHTML = '<div style="font-size:12px;color:#9CA3AF;padding:6px;background:#0D0D0D;border-radius:6px;">Nenhum perfil encontrado com "' + escapeHtml(q) + '". Peca ao operador para criar o perfil dele ou entrar na sala.</div>';
          return;
        }
        resBox.innerHTML = matches.slice(0, 6).map(function (u) {
          return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;background:#0D0D0D;border:1px solid #C5A869/60;border-radius:8px;padding:7px 9px;">' +
            '<div style="min-width:0;">' +
              '<div style="font-size:12px;font-weight:900;color:#FFFFFF;">' + escapeHtml(u.qra || u.name || "OPERADOR") + '</div>' +
              '<div style="font-size:12px;color:#C5A869;">N. Policia: ' + escapeHtml(u.policeNumber || "--") + ' • Sangue: ' + escapeHtml(u.bloodType || "NI") + '</div>' +
            '</div>' +
            '<button type="button" data-gr-connect-pol="' + escapeHtml(u.policeNumber) + '" style="min-height:44px;padding:0 10px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">+ CONECTAR</button>' +
          '</div>';
        }).join("");
        resBox.querySelectorAll("[data-gr-connect-pol]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            const pol = btn.getAttribute("data-gr-connect-pol");
            const freq = doc.getElementById("azGrFreqSelect")?.value || "frequente";
            const platoon = doc.getElementById("azGrPlatoonInput")?.value || "";
            connectExistingOperatorProfile(pol, { workFrequency: freq, platoonUnit: platoon });
            renderGuarnicaoModalList();
            if (typeof global.showToast === "function") global.showToast("Operador conectado a sua rede.");
          });
        });
      };
      doc.getElementById("azGrSearchBtn").addEventListener("click", runProfileSearch);
    }
    return modal;
  }

  function renderGuarnicaoModalList() {
    const box = doc && doc.getElementById("azGuarnicaoModalList");
    if (!box) return;
    const list = readRecurrentRoster();
    if (list.length === 0) {
      box.innerHTML = '<div style="padding:12px;border:1px dashed #3A362C;border-radius:10px;font-size:12px;color:#9CA3AF;text-align:center;">Nenhum operador conectado ainda. Busque pelo N. de Policia acima ou entre em uma sala.</div>';
      return;
    }
    const activeRoom = Boolean(global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode);
    const activeMates = (activeRoom && global.AzTac.tac.teammates) ? Object.values(global.AzTac.tac.teammates) : [];
    const isOpInActiveRoom = function (entry) {
      if (!activeRoom || !activeMates.length) return false;
      const opPol = String(entry.policeNumber || "").trim().toLowerCase();
      const opQra = normFold(entry.indicativo || "");
      return activeMates.some(function (m) {
        if (!m) return false;
        const mPol = String(m.policeNumber || "").trim().toLowerCase();
        const mQra = normFold(m.qra || m.name || "");
        return (opPol && mPol && opPol === mPol) || (opQra && mQra && opQra === mQra);
      });
    };
    box.innerHTML = "";
    list.forEach(function (op) {
      const card = doc.createElement("div");
      card.style.cssText = "background:#161616;border:1px solid " + (op.emergency ? "#EF4444" : "#3A362C") + ";border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:6px;";
      const freqLabel = WORK_FREQ_LABELS[op.workFrequency] || "Frequente";
      const srvCount = Number(op.servicesTogether || 0);
      const canShowMedical = op.workFrequency === "sempre" || isOpInActiveRoom(op);
      card.innerHTML =
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">' +
          '<div>' +
            '<div style="font-size:12px;font-weight:900;color:#FFFFFF;">' + escapeHtml(op.indicativo) + (op.policeNumber ? (' • Pol ' + escapeHtml(op.policeNumber)) : '') + '</div>' +
            '<div style="font-size:12px;color:#C5A869;">' + escapeHtml(op.platoonUnit || op.unitBpmCia || "Pelotao nao definido") + ' • Servicos juntos: <strong>' + srvCount + '</strong></div>' +
          '</div>' +
          '<div style="display:flex;gap:5px;">' +
            (canShowMedical ? '<button type="button" class="az-gr-inspect-btn" style="min-height:44px;padding:0 10px;border-radius:8px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;font-size:12px;font-weight:900;cursor:pointer;">Ficha Medica</button>' : '') +
            '<button type="button" class="az-gr-del-btn" style="min-height:44px;padding:0 9px;border-radius:8px;background:#2A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;cursor:pointer;">Remover</button>' +
          '</div>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">' +
          '<select class="az-gr-freq-sel" style="min-height:38px;padding:0 6px;border-radius:7px;background:#0D0D0D;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;">' +
            '<option value="sempre"' + (op.workFrequency === "sempre" ? " selected" : "") + '>Sempre / Mesma Guarnicao</option>' +
            '<option value="frequente"' + (op.workFrequency === "frequente" || !op.workFrequency ? " selected" : "") + '>Frequente (' + escapeHtml(freqLabel) + ')</option>' +
            '<option value="esporadico"' + (op.workFrequency === "esporadico" ? " selected" : "") + '>Esporadico</option>' +
            '<option value="apoio"' + (op.workFrequency === "apoio" ? " selected" : "") + '>Apoio Externo</option>' +
          '</select>' +
          '<input type="text" class="az-gr-platoon-inp" value="' + escapeHtml(op.platoonUnit || "") + '" placeholder="Pelotao / Guarnicao" style="min-height:38px;padding:0 8px;border-radius:7px;background:#0D0D0D;border:1px solid #3A362C;color:#F2F0EA;font-size:12px;">' +
        '</div>' +
        (canShowMedical
          ? buildMedicalCardHtml(op, { inAuthorizedRoom: activeRoom })
          : '<div style="padding:8px;border-radius:8px;background:#0D0D0D;border:1px dashed #3A362C;font-size:12px;color:#9CA3AF;">Prontuário visível apenas para guarnição fixa ou integrante na sala ativa.</div>');
      const inspectBtn = card.querySelector(".az-gr-inspect-btn");
      if (inspectBtn) {
        inspectBtn.addEventListener("click", function () {
          openOperatorMedicalModal(op);
        });
      }
      card.querySelector(".az-gr-del-btn").addEventListener("click", function () {
        removeRecurrentOperator(op.uid || op.indicativo);
        renderGuarnicaoModalList();
      });
      card.querySelector(".az-gr-freq-sel").addEventListener("change", function () {
        updateConnectionMetadata(op.uid || op.indicativo, { workFrequency: this.value });
      });
      card.querySelector(".az-gr-platoon-inp").addEventListener("change", function () {
        updateConnectionMetadata(op.uid || op.indicativo, { platoonUnit: this.value });
      });
      box.appendChild(card);
    });
  }

  function renderRecurrentRosterLists() {
    if (!doc) return;
    const dockBox = doc.getElementById("azGuarnicaoRecurrentList");
    if (dockBox) {
      const list = readRecurrentRoster().slice(0, 8);
      if (list.length === 0) {
        dockBox.innerHTML = '<div style="font-size:12px;color:#78746A;">Nenhum operador recorrente salvo.</div>';
      } else {
        dockBox.innerHTML = list.map(function (op) {
          return '<button type="button" class="az-member-row" data-gr-uid="' + escapeHtml(op.uid) + '" style="width:100%;text-align:left;background:#161616;cursor:pointer;border-color:' + (op.emergency ? "#EF4444" : "#C5A869") + ';"><span>' + escapeHtml(op.indicativo) + '</span><span style="color:#C5A869;">' + escapeHtml(op.bloodType || "NI") + '</span></button>';
        }).join("");
        dockBox.querySelectorAll("[data-gr-uid]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            openOperatorMedicalModal(btn.getAttribute("data-gr-uid"));
          });
        });
      }
    }
    renderGuarnicaoModalList();
  }

  function openGuarnicaoRosterModal() {
    const m = ensureGuarnicaoModalDom();
    if (!m) return null;
    renderGuarnicaoModalList();
    m.style.display = "flex";
    return m;
  }

  function closeGuarnicaoModal() {
    const m = doc && doc.getElementById("azGuarnicaoRosterModal");
    if (!m || m.style.display === "none") return false;
    m.style.display = "none";
    return true;
  }

  function closeAnyModalOnBack() {
    if (closeMedicalInspectModal()) return true;
    if (closeGuarnicaoModal()) return true;
    if (closeAccountModal()) return true;
    return false;
  }

  if (doc) {
    const bootInit = function () {
      hydrateFromIdbIfNewer().then(function () {
        mirrorProfileToSubmodules(getAccount());
        renderRecurrentRosterLists();
        if (getAccount().loggedIn) {
          setTimeout(function () {
            if (getAccount().loggedIn) ensureAccountSyncTransport();
          }, 1800);
        }
      });
    };
    if (doc.readyState === "loading") doc.addEventListener("DOMContentLoaded", bootInit);
    else bootInit();
  }

  function isStrictSignatureEnabled() {
    try { return Boolean(global.localStorage && global.localStorage.getItem("az_room_strict_sig_v1") === "1"); } catch (_) { return false; }
  }
  function setStrictSignatureEnabled(enabled) {
    try {
      if (global.localStorage) global.localStorage.setItem("az_room_strict_sig_v1", enabled ? "1" : "0");
    } catch (_) {}
    syncAccountUiAll();
    return isStrictSignatureEnabled();
  }

  global.AzOperatorAccount = {
    isStrictSignatureEnabled: isStrictSignatureEnabled,
    setStrictSignatureEnabled: setStrictSignatureEnabled,
    ROLE_META: ROLE_META,
    getAccount: getAccount,
    getProfile: getProfile,
    getDeviceRole: getDeviceRole,
    getDeviceRoleInfo: getDeviceRoleInfo,
    setDeviceRole: setDeviceRole,
    registerOrLogin: registerOrLogin,
    saveProfile: saveProfile,
    logoutAccountKeepCache: logoutAccountKeepCache,
    readRecurrentRoster: readRecurrentRoster,
    upsertRecurrentOperator: upsertRecurrentOperator,
    connectExistingOperatorProfile: connectExistingOperatorProfile,
      publishRoomInvite: publishRoomInvite,
      ensureInviteListener: connectMqttAccountSync,
    recordSharedShiftWithMate: recordSharedShiftWithMate,
    updateConnectionMetadata: updateConnectionMetadata,
    removeRecurrentOperator: removeRecurrentOperator,
    canViewMedicalData: canViewMedicalData,
    buildMedicalCardHtml: buildMedicalCardHtml,
    openAccountModal: openAccountModal,
    closeAccountModal: closeAccountModal,
    openGuarnicaoRosterModal: openGuarnicaoRosterModal,
    closeGuarnicaoModal: closeGuarnicaoModal,
    openOperatorMedicalModal: openOperatorMedicalModal,
    closeMedicalInspectModal: closeMedicalInspectModal,
    closeAnyModalOnBack: closeAnyModalOnBack,
    buildSyncBundle: buildSyncBundle,
    applyIncomingSyncBundle: applyIncomingSyncBundle,
    encodeSyncBundle: encodeSyncBundle,
    decodeSyncBundle: decodeSyncBundle,
    pushAccountSyncSnapshot: pushAccountSyncSnapshot,
    onOcrHistoryUpdated: function () {
      if (!applyingRemoteSync && getAccount().loggedIn) scheduleMultiDeviceSyncPush();
    },
    syncAccountUiAll: syncAccountUiAll,
    getAvatarDataUrl: getAvatarDataUrl,
    setAvatarDataUrl: setAvatarDataUrl,
    openAvatarMenu: openAvatarMenu,
    runDeviceDiagnostics: runDeviceDiagnostics,
    renderRecurrentRosterLists: renderRecurrentRosterLists,
    syncIfakSummary: function (items) {
      const acc = getAccount();
      acc.profile.ifakSummary = Array.isArray(items) ? items.slice(0, 12) : [];
      try {
        localStorage.setItem(ACCT_KEY, JSON.stringify(acc));
      } catch (_) {}
      if (global.AzTac && typeof global.AzTac.broadcastPacket === "function") {
        try {
          global.AzTac.broadcastPacket({ kind: "ifak_sync", qra: acc.profile.indicativo || "", items: acc.profile.ifakSummary });
        } catch (_) {}
      }
      syncAccountUiAll();
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
