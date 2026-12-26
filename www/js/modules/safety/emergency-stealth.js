/* AZIMUTE — Protocolo de Emergência (PRIORIDADE/SOCORRO), Gravação Discreta (PEDRÃO/FILMA/GRAVA), Visor QTH Ampliado e Acompanhamento Web */
(function initAzSafetyModule(global) {
  "use strict";

  const doc = global.document;
  const EMERG_CFG_KEY = "az_emergency_cfg_v1";
  const STEALTH_CFG_KEY = "az_stealth_rec_cfg_v1";
  const WATCH_CFG_KEY = "az_watch_safety_cfg_v1";
  const STEALTH_REC_STORE_ID = "az_stealth_recordings_v1";
  const DEFAULT_WEB_BASE_URL = "https://2cia-cloud.github.io/AZIMUTE-3.0.1-/";
  const FIXED_RECORDING_WORDS = ["FILMA", "FILMAR", "GRAVA", "GRAVAR"];

  let emergencyActive = false;
  let emergencyTimer = null;
  let emergencySession = null;
  let stealthRecordingActive = false;
  let stealthStartedByEmergency = false;
  let stealthStream = null;
  let stealthRecorder = null;
  let stealthChunks = [];
  let stealthRecordMeta = null;
  let companionState = null;
  let watchCountdownTimer = null;
  let watchAlertState = null;

  function normFold(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .toUpperCase();
  }

  function escapeHtml(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] || c;
    });
  }

  function formatNowParts() {
    const d = new Date();
    const p2 = function (n) { return String(n).padStart(2, "0"); };
    return {
      ts: d.getTime(),
      dateStr: p2(d.getDate()) + "/" + p2(d.getMonth() + 1) + "/" + d.getFullYear(),
      timeStr: p2(d.getHours()) + ":" + p2(d.getMinutes()) + ":" + p2(d.getSeconds())
    };
  }

  function normalizeContactsValue(raw) {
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

  function getEmergencyConfig() {
    const defaults = {
      contacts: [],
      autoDialMode: "off",
      priorityDialNumber: "",
      baseUrl: DEFAULT_WEB_BASE_URL
    };
    try {
      const raw = global.localStorage && global.localStorage.getItem(EMERG_CFG_KEY);
      const p = raw ? JSON.parse(raw) : {};
      let list = normalizeContactsValue(p && p.contacts);
      if (list.length === 0 && global.AzOperatorAccount && typeof global.AzOperatorAccount.getProfile === "function") {
        list = normalizeContactsValue(global.AzOperatorAccount.getProfile().emergencyContacts);
      }
      const dm = p && p.autoDialMode;
      const dialMode = (dm === "190" || dm === "priority" || dm === "priority_contact") ? dm : "off";
      return {
        contacts: list,
        autoDialMode: dialMode,
        priorityDialNumber: String((p && p.priorityDialNumber) || "").replace(/[^\d+*#]/g, ""),
        baseUrl: String((p && p.baseUrl) || DEFAULT_WEB_BASE_URL).trim() || DEFAULT_WEB_BASE_URL
      };
    } catch (_) {
      return defaults;
    }
  }

  function saveEmergencyConfig(nextCfg, opts) {
    const cur = getEmergencyConfig();
    const src = nextCfg || {};
    let contacts = cur.contacts;
    if (typeof src.contactsText === "string") {
      contacts = normalizeContactsValue(src.contactsText);
    } else if (typeof src.contacts === "string" || Array.isArray(src.contacts)) {
      contacts = normalizeContactsValue(src.contacts);
    }
    const dialMode = (src.autoDialMode === "190" || src.autoDialMode === "priority" || src.autoDialMode === "priority_contact" || src.autoDialMode === "off")
      ? src.autoDialMode : cur.autoDialMode;
    const saved = {
      contacts: contacts,
      autoDialMode: dialMode,
      priorityDialNumber: src.priorityDialNumber !== undefined ? String(src.priorityDialNumber || "").replace(/[^\d+*#]/g, "") : cur.priorityDialNumber,
      baseUrl: String(src.baseUrl || cur.baseUrl || DEFAULT_WEB_BASE_URL).trim() || DEFAULT_WEB_BASE_URL
    };
    try {
      if (global.localStorage) global.localStorage.setItem(EMERG_CFG_KEY, JSON.stringify(saved));
    } catch (_) {}
    if ((!opts || !opts.skipAccountMirror) && global.AzOperatorAccount && typeof global.AzOperatorAccount.saveProfile === "function") {
      global.AzOperatorAccount.saveProfile({ emergencyContacts: contacts }, { skipBroadcast: false });
    }
    syncSafetyConfigInputs();
    return saved;
  }

  function getRecordingConfig() {
    const defaults = {
      customKeyword: "PEDRÃO",
      autoDnd: true
    };
    try {
      const raw = global.localStorage && global.localStorage.getItem(STEALTH_CFG_KEY);
      if (!raw) return defaults;
      const p = JSON.parse(raw);
      const kw = String((p && p.customKeyword) || "").trim();
      return {
        customKeyword: kw.length >= 3 ? kw : "PEDRÃO",
        autoDnd: p && typeof p.autoDnd === "boolean" ? p.autoDnd : true
      };
    } catch (_) {
      return defaults;
    }
  }

  function saveRecordingConfig(nextCfg, opts) {
    const cur = getRecordingConfig();
    const src = nextCfg || {};
    let kw = src.customKeyword !== undefined ? String(src.customKeyword || "").trim() : cur.customKeyword;
    if (kw.length < 3) kw = "PEDRÃO";
    const saved = {
      customKeyword: kw,
      autoDnd: src.autoDnd !== undefined ? Boolean(src.autoDnd) : cur.autoDnd
    };
    try {
      if (global.localStorage) global.localStorage.setItem(STEALTH_CFG_KEY, JSON.stringify(saved));
    } catch (_) {}
    if ((!opts || !opts.skipAccountMirror) && global.AzOperatorAccount && typeof global.AzOperatorAccount.saveProfile === "function") {
      global.AzOperatorAccount.saveProfile({ stealthKeyword: kw }, { skipBroadcast: false });
    }
    syncSafetyConfigInputs();
    return saved;
  }

  function getWatchMonitorConfig() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(WATCH_CFG_KEY);
      const p = raw ? JSON.parse(raw) : {};
      return {
        enabled: p.enabled !== false,
        countdownSec: Math.max(0, Math.min(30, parseInt(p.countdownSec, 10) || 8))
      };
    } catch (_) {
      return { enabled: true, countdownSec: 8 };
    }
  }

  function saveWatchMonitorConfig(nextCfg) {
    const cur = getWatchMonitorConfig();
    const src = nextCfg || {};
    const saved = {
      enabled: src.enabled !== undefined ? Boolean(src.enabled) : cur.enabled,
      countdownSec: src.countdownSec !== undefined ? Math.max(0, Math.min(30, parseInt(src.countdownSec, 10) || 0)) : cur.countdownSec
    };
    try {
      if (global.localStorage) global.localStorage.setItem(WATCH_CFG_KEY, JSON.stringify(saved));
    } catch (_) {}
    syncSafetyConfigInputs();
    return saved;
  }

  function escapeRegex(s) {
    return String(s || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function detectSafetyVoiceCommand(rawTranscript) {
    const folded = normFold(rawTranscript);
    if (!folded) return null;

    // 1. Gatilhos inalteráveis de emergência: PRIORIDADE / SOCORRO
    const mEmerg = folded.match(/\b(PRIORIDADE|SOCORRO)\b/);
    if (mEmerg) {
      return { kind: "emergency", keyword: mEmerg[1], transcript: String(rawTranscript || "").trim() };
    }

    // 2. Gatilhos de gravação discreta: palavra customizada (padrão PEDRÃO/PEDRAO) + fixos inalteráveis FILMA / GRAVA
    const cfg = getRecordingConfig();
    const customFold = normFold(cfg.customKeyword || "PEDRÃO");
    const words = [customFold, "PEDRAO"].concat(FIXED_RECORDING_WORDS).filter(Boolean);
    const uniqueWords = Array.from(new Set(words)).map(escapeRegex);
    const recRe = new RegExp("\\b(" + uniqueWords.join("|") + ")\\b");
    const mRec = folded.match(recRe);
    if (mRec) {
      return { kind: "stealth_rec", keyword: mRec[1], transcript: String(rawTranscript || "").trim() };
    }
    return null;
  }

  let lastVoiceSafetyTriggerAt = 0;

  function handleVoiceTranscriptIfSafety(rawTranscript, opts) {
    const hit = detectSafetyVoiceCommand(rawTranscript);
    if (!hit) return null;
    const now = Date.now();
    if (now - lastVoiceSafetyTriggerAt < 2600) {
      return { handled: true, debounced: true, kind: hit.kind, keyword: hit.keyword };
    }
    lastVoiceSafetyTriggerAt = now;
    const src = (opts && opts.source) || "voice";
    if (hit.kind === "emergency") {
      triggerEmergency({ source: src, keyword: hit.keyword }).catch(function () {});
      return { handled: true, kind: "emergency", keyword: hit.keyword };
    }
    if (hit.kind === "stealth_rec") {
      handleVoiceRecordingTrigger({ keyword: hit.keyword, source: src }).catch(function () {});
      return { handled: true, kind: "stealth_rec", keyword: hit.keyword };
    }
    return null;
  }

  function runHapticPattern(patternArr) {
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nat && typeof nat.vibratePulse === "function") {
      try {
        nat.vibratePulse({ pattern: patternArr });
        return;
      } catch (_) {}
    }
    try {
      if (global.navigator && typeof global.navigator.vibrate === "function") {
        global.navigator.vibrate(patternArr);
      }
    } catch (_) {}
  }

  function extractTrailLatLng(pt) {
    if (!pt) return null;
    if (Array.isArray(pt) && pt.length >= 2) {
      const a = Number(pt[0]);
      const b = Number(pt[1]);
      if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
      return { lat: a, lng: b, ts: Number(pt[2] || 0) || Date.now() };
    }
    if (typeof pt === "object") {
      const lt = Number(pt.lat);
      const lg = Number(pt.lng != null ? pt.lng : pt.lon);
      if (!Number.isFinite(lt) || !Number.isFinite(lg)) return null;
      return { lat: lt, lng: lg, ts: Number(pt.ts || 0) || Date.now() };
    }
    return null;
  }

  function normalizeTrailArray(pts) {
    if (!Array.isArray(pts)) return [];
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const norm = extractTrailLatLng(pts[i]);
      if (norm) out.push([Number(norm.lat.toFixed(6)), Number(norm.lng.toFixed(6)), norm.ts]);
    }
    return out.slice(-40);
  }

  function parseCompactTrailParam(rawTr) {
    if (!rawTr || typeof rawTr !== "string") return [];
    const out = [];
    rawTr.split(";").forEach(function (pair) {
      const parts = pair.split(",");
      if (parts.length < 2) return;
      const lt = Number(parts[0]);
      const lg = Number(parts[1]);
      if (Number.isFinite(lt) && Number.isFinite(lg) && Math.abs(lt) <= 90 && Math.abs(lg) <= 180) {
        out.push([Number(lt.toFixed(6)), Number(lg.toFixed(6)), Date.now()]);
      }
    });
    return out.slice(-20);
  }

  function gatherCurrentTelemetrySnapshot() {
    const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : {};
    const fix = global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.getLastFix === "function"
      ? global.AzRuntime.gps.getLastFix() : null;

    let lat = null, lng = null;
    if (tac.myPos && Number.isFinite(Number(tac.myPos.lat)) && Number.isFinite(Number(tac.myPos.lng))) {
      lat = Number(tac.myPos.lat);
      lng = Number(tac.myPos.lng);
    } else if (fix && Number.isFinite(Number(fix.lat)) && Number.isFinite(Number(fix.lng))) {
      lat = Number(fix.lat);
      lng = Number(fix.lng);
    } else if (Number.isFinite(Number(global.azimuteLastGeoLat)) && Number.isFinite(Number(global.azimuteLastGeoLon))) {
      lat = Number(global.azimuteLastGeoLat);
      lng = Number(global.azimuteLastGeoLon);
    }

    const streetEl = doc && doc.getElementById("hudCurrentStreet");
    const suburbEl = doc && doc.getElementById("hudCurrentSuburb");
    const bpmEl = doc && doc.getElementById("hudLocationCiaBpmBadge");
    const qthBarEl = doc && doc.getElementById("statusBarQth");
    const gridQth = doc && doc.getElementById("gridCenterQth");
    const gridSub = doc && doc.getElementById("gridCenterSuburb");
    const gridRede = doc && doc.getElementById("gridTelemetryRede");

    let qth = streetEl ? streetEl.textContent.trim() : "";
    if (!qth || /Sincronizando|Aguardando/i.test(qth)) {
      if (tac.resolvedAddress) qth = tac.resolvedAddress;
      else if (gridQth && !/Aguardando/i.test(gridQth.textContent)) qth = gridQth.textContent.trim();
      else if (qthBarEl && qthBarEl.textContent.trim() !== "--") qth = qthBarEl.textContent.trim();
      else qth = "Localizacao em sincronizacao";
    }

    let suburb = suburbEl ? suburbEl.textContent.trim() : "";
    if ((!suburb || /^Bairro/i.test(suburb)) && gridSub && gridSub.textContent.trim()) {
      suburb = gridSub.textContent.trim();
    }

    let bpmCia = bpmEl ? bpmEl.textContent.trim() : "";
    if ((!bpmCia || /Aguardando/i.test(bpmCia)) && gridRede && !/Aguardando/i.test(gridRede.textContent)) {
      bpmCia = gridRede.textContent.trim();
    }

    const batPct = typeof tac.myBatteryPct === "number" ? tac.myBatteryPct : null;
    const rawTrail = Array.isArray(tac.myPassivePegadas) && tac.myPassivePegadas.length > 0
      ? tac.myPassivePegadas
      : (Array.isArray(tac.myTrailCoords) ? tac.myTrailCoords.map(function (c) { return [c[1], c[0], Date.now()]; }) : []);
    const trail = normalizeTrailArray(rawTrail);

    // Calcula sentido de deslocamento filtrado e proximidade de bairro via AzContracts
    const rtCourse = (global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.getCourseState === "function")
      ? global.AzRuntime.gps.getCourseState()
      : null;
    let headingDeg = (rtCourse && rtCourse.moving && Number.isFinite(Number(rtCourse.bearingDeg))) ? Number(rtCourse.bearingDeg) : null;
    let isCourseMoving = Boolean(rtCourse && rtCourse.moving);
    if (headingDeg === null && fix && fix.moved !== false && !fix.stationaryLocked && !fix.suppressCourse && Number.isFinite(Number(fix.heading)) && Number(fix.heading) >= 0) {
      headingDeg = Math.round(Number(fix.heading)) % 360;
      isCourseMoving = !Number.isFinite(Number(fix.speed)) || Number(fix.speed) >= 1.15;
    } else if (headingDeg === null && trail.length >= 2 && global.AzTac && typeof global.AzTac.calcDistAndBearing === "function") {
      const pPrev = extractTrailLatLng(trail[trail.length - 2]);
      const pCur = extractTrailLatLng(trail[trail.length - 1]);
      if (pPrev && pCur) {
        const db = global.AzTac.calcDistAndBearing(pPrev.lat, pPrev.lng, pCur.lat, pCur.lng);
        if (db && db.dist >= 6 && Number.isFinite(db.bearing)) {
          headingDeg = Math.round(db.bearing) % 360;
          isCourseMoving = true;
        }
      }
    }
    const mvRef = (global.AzContracts && typeof global.AzContracts.evaluateMovementReference === "function")
      ? global.AzContracts.evaluateMovementReference({ moving: isCourseMoving && headingDeg !== null, bearingDeg: headingDeg, lat: lat, lng: lng }, { street: qth, suburb: suburb })
      : null;
    const cardinalDirs = ["Norte", "Nordeste", "Leste", "Sudeste", "Sul", "Sudoeste", "Oeste", "Noroeste"];
    const sentidoVia = (mvRef && mvRef.sentidoVia)
      ? mvRef.sentidoVia
      : (headingDeg !== null
          ? ("Sentido " + cardinalDirs[Math.round(((headingDeg % 360) / 45)) % 8] + " (" + String(headingDeg).padStart(3, "0") + " deg)")
          : "Sentido da via em apuracao");
    const proxBairro = (mvRef && mvRef.proxBairro) ? mvRef.proxBairro : "";
    const courseSummary = (mvRef && mvRef.courseSummary) ? mvRef.courseSummary : "";

    const acctProf = (global.AzOperatorAccount && typeof global.AzOperatorAccount.getProfile === "function")
      ? global.AzOperatorAccount.getProfile()
      : null;
    const indicativo = (acctProf && acctProf.indicativo) || tac.myQra || "INTEGRANTE";
    const unitBpmCia = (acctProf && acctProf.unitBpmCia) || bpmCia || "--";

    // Caracteristicas do local e movimentacao (para envio no SOS e acompanhamento Web)
    const featList = [];
    const spdMps = fix && Number.isFinite(Number(fix.speed)) ? Number(fix.speed) : 0;
    featList.push(spdMps >= 1.8 ? ("Desloc. " + Math.round(spdMps * 3.6) + " km/h") : "Ponto estatico");
    if (lat !== null && lng !== null && global.AzTac && typeof global.AzTac.calcDistAndBearing === "function") {
      try {
        const traces = Array.isArray(tac.terrainTraces) ? tac.terrainTraces : [];
        const nearKinds = [];
        for (let i = 0; i < traces.length; i++) {
          const tr = traces[i];
          const c0 = tr && Array.isArray(tr.coords) && tr.coords[0];
          if (c0 && c0.length >= 2) {
            const d = global.AzTac.calcDistAndBearing(lat, lng, Number(c0[1]), Number(c0[0])).dist;
            if (d <= 220 && tr.kind) nearKinds.push(String(tr.kind).toUpperCase());
          }
        }
        if (nearKinds.length > 0) featList.push("Terreno: " + Array.from(new Set(nearKinds)).slice(0, 3).join("/"));
      } catch (_) {}
      try {
        const nearU = findNearbyLocalReferences(lat, lng);
        if (nearU) featList.push(nearU);
      } catch (_) {}
    }
    const localFeatures = featList.join(" • ");

    const trustedVal = global.azLatestTrustedQth && global.azLatestTrustedQth.value ? global.azLatestTrustedQth.value : null;
    const corner = (trustedVal && trustedVal.corner) || "";
    let closestHospitalDisplay = "--";
    if (lat !== null && lng !== null && typeof global.evaluateAzimuteHospitalRanking === "function") {
      try {
        const hr = global.evaluateAzimuteHospitalRanking(lat, lng);
        const hp = hr && (hr.closest || hr.indicated);
        if (hp && hp.nome) {
          closestHospitalDisplay = hp.nome + " • ~" + hp.roadKmStr + " km (~" + hp.mins + " min)";
        }
      } catch (_) {}
    }

    return {
      uid: tac.myId || "az_user",
      qra: indicativo,
      lat: lat !== null ? Number(lat.toFixed(6)) : null,
      lng: lng !== null ? Number(lng.toFixed(6)) : null,
      qth: qth,
      corner: corner,
      sentidoVia: sentidoVia,
      proxBairro: proxBairro,
      courseSummary: courseSummary,
      headingDeg: headingDeg,
      suburb: suburb || "--",
      bpmCia: unitBpmCia,
      closestHospitalDisplay: closestHospitalDisplay,
      localFeatures: localFeatures,
      bloodType: (acctProf && acctProf.bloodType) || "NI",
      allergies: (acctProf && acctProf.allergies) || "",
      medicalConditions: (acctProf && acctProf.medicalConditions) || "",
      emergencyContacts: (acctProf && Array.isArray(acctProf.emergencyContacts)) ? acctProf.emergencyContacts.slice() : [],
      batteryPct: batPct,
      trail: trail
    };
  }

  async function refreshBatteryNow() {
    const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : null;
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nat && typeof nat.getSafetyCapabilities === "function") {
      try {
        const cap = await nat.getSafetyCapabilities();
        if (cap && typeof cap.batteryPct === "number" && cap.batteryPct >= 0 && tac) {
          tac.myBatteryPct = cap.batteryPct;
          return cap.batteryPct;
        }
      } catch (_) {}
    }
    try {
      if (global.navigator && typeof global.navigator.getBattery === "function") {
        const b = await global.navigator.getBattery();
        const pct = Math.round((b.level || 0) * 100);
        if (tac) tac.myBatteryPct = pct;
        return pct;
      }
    } catch (_) {}
    return tac && typeof tac.myBatteryPct === "number" ? tac.myBatteryPct : null;
  }

  function randomCode(len) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    for (let i = 0; i < len; i++) {
      out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  function computeTempViewerToken(room, pass, token, expTs) {
    const raw = "AZ_EMERG_VIEW|" + String(room || "") + "|" + String(pass || "") + "|" + String(token || "") + "|" + String(expTs || 0);
    if (global.AzCrypto && typeof global.AzCrypto.sha256HexSync === "function") {
      return global.AzCrypto.sha256HexSync(raw).slice(0, 12);
    }
    let h = 2166136261;
    for (let i = 0; i < raw.length; i++) {
      h ^= raw.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  }

  function buildEmergencyWebUrl(params) {
    const p = params || {};
    const cfg = getEmergencyConfig();
    const base = String(cfg.baseUrl || DEFAULT_WEB_BASE_URL).replace(/#.*$/, "");
    const sep = base.indexOf("?") >= 0 ? "&" : "?";
    const qs = new URLSearchParams();
    const expTs = Number(p.exp || (Date.now() + 4 * 3600 * 1000));
    const vt = p.vt || computeTempViewerToken(p.room, p.pass, p.token, expTs);
    qs.set("emerg", "1");
    if (p.room) qs.set("room", String(p.room));
    if (p.login || p.qra) qs.set("login", String(p.login || p.qra).slice(0, 48));
    if (p.pass) qs.set("pass", String(p.pass));
    if (p.token) qs.set("token", String(p.token));
    if (vt) qs.set("vt", String(vt));
    qs.set("exp", String(expTs));
    if (p.qra) qs.set("target", String(p.qra));
    if (p.uid) qs.set("uid", String(p.uid));
    if (p.lat !== null && p.lat !== undefined) qs.set("lat", String(p.lat));
    if (p.lng !== null && p.lng !== undefined) qs.set("lng", String(p.lng));
    if (typeof p.batteryPct === "number") qs.set("bat", String(p.batteryPct));
    if (p.qth) qs.set("qth", String(p.qth).slice(0, 120));
    if (p.sentidoVia) qs.set("dir", String(p.sentidoVia).slice(0, 75));
    if (p.proxBairro) qs.set("prox", String(p.proxBairro).slice(0, 48));
    if (p.suburb) qs.set("suburb", String(p.suburb).slice(0, 80));
    if (p.bpmCia) qs.set("bpm", String(p.bpmCia).slice(0, 60));
    if (p.localFeatures) qs.set("feat", String(p.localFeatures).slice(0, 100));
    if (p.bloodType && p.bloodType !== "NI") qs.set("bt", String(p.bloodType).slice(0, 8));
    if (p.allergies) qs.set("alg", String(p.allergies).slice(0, 80));
    if (p.medicalConditions) qs.set("med", String(p.medicalConditions).slice(0, 90));
    if (Array.isArray(p.trail) && p.trail.length > 0) {
      const trNorm = normalizeTrailArray(p.trail).slice(-8);
      if (trNorm.length > 0) {
        qs.set("tr", trNorm.map(function (pt) { return pt[0].toFixed(5) + "," + pt[1].toFixed(5); }).join(";"));
      }
    }
    return base + sep + qs.toString();
  }

  function buildEmergencySmsText(info) {
    const coordStr = (info.lat !== null && info.lng !== null) ? (info.lat + "," + info.lng) : "GPS_PENDENTE";
    const locParts = [info.qth || "Endereco em apuracao"];
    if (info.sentidoVia) locParts.push(info.sentidoVia);
    if (info.proxBairro && String(info.sentidoVia || "").indexOf(info.proxBairro) < 0) locParts.push("Prox. " + info.proxBairro);
    if (info.localFeatures) locParts.push(info.localFeatures);
    if (info.suburb && info.suburb !== "--") locParts.push(info.suburb);
    if (info.bpmCia && info.bpmCia !== "--") locParts.push(info.bpmCia);
    const btStr = info.bloodType && info.bloodType !== "NI" ? ("Sangue " + info.bloodType) : "Sangue NI";
    const algStr = info.allergies ? (" | Alergias: " + info.allergies) : " | Alergias: Nenhuma";
    const condStr = info.medicalConditions ? (" | Cond: " + info.medicalConditions) : "";
    const loginStr = (info.login || info.qra) ? (" | Login: " + (info.login || info.qra)) : "";
    return (
      "SOCORRO URGENTE (" + (info.qra || "AZIMUTE") + (info.bpmCia && info.bpmCia !== "--" ? " - " + info.bpmCia : "") + "). " +
      "Local: " + locParts.join(" - ") + ". " +
      "GPS: " + coordStr + ". " +
      "Saude: " + btStr + algStr + condStr + ". " +
      "AZIMUTE Web: " + info.webUrl + loginStr + " | Sala: " + info.room + " | Acesso: " + info.pass + (info.token ? (" | Token: " + info.token) : "")
    );
  }

  async function dispatchEmergencySms(contacts, smsText) {
    if (!Array.isArray(contacts) || contacts.length === 0) {
      return { ok: false, method: "no_contacts", sentCount: 0 };
    }
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nat && typeof nat.sendEmergencySms === "function") {
      try {
        return await nat.sendEmergencySms({ contacts: contacts, message: smsText });
      } catch (_) {}
    }
    // Em navegador Web/PWA apenas registra payload e URI smsto para envio assistido sem bloquear popup
    return {
      ok: true,
      method: "web_prepared",
      sentCount: contacts.length,
      smsUri: "smsto:" + contacts.join(";") + "?body=" + encodeURIComponent(smsText)
    };
  }

  async function triggerAutoDialIfConfigured(cfg) {
    if (!cfg || cfg.autoDialMode === "off") return null;
    const dialNum = cfg.autoDialMode === "190"
      ? "190"
      : (cfg.priorityDialNumber || (cfg.contacts && cfg.contacts[0]) || "");
    if (!dialNum) return null;
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nat && typeof nat.dialEmergencyNumber === "function") {
      try {
        return await nat.dialEmergencyNumber({ number: dialNum });
      } catch (_) {}
    }
    return { ok: true, method: "tel_uri", number: dialNum, href: "tel:" + dialNum };
  }

  function loadStoredStealthRecords() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(STEALTH_REC_STORE_ID);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  async function loadAllStealthRecords() {
    try {
      if (global.AzIdb && typeof global.AzIdb.get === "function") {
        const rec = await global.AzIdb.get("sim_logs", STEALTH_REC_STORE_ID);
        if (rec && Array.isArray(rec.items) && rec.items.length > 0) return rec.items;
      }
    } catch (_) {}
    return loadStoredStealthRecords();
  }

  async function persistStealthRecord(entry) {
    const list = await loadAllStealthRecords();
    const next = [entry].concat(list.filter(function (x) { return x && x.id !== entry.id; })).slice(0, 25);
    try {
      if (global.AzIdb && typeof global.AzIdb.put === "function") {
        await global.AzIdb.put("sim_logs", { id: STEALTH_REC_STORE_ID, items: next });
      }
    } catch (_) {}
    try {
      if (global.localStorage) {
        const lite = next.map(function (it, idx) {
          return idx < 4 ? it : Object.assign({}, it, { mediaDataUrl: "" });
        });
        global.localStorage.setItem(STEALTH_REC_STORE_ID, JSON.stringify(lite));
      }
    } catch (_) {}
    syncStealthUiBadges();
    return next;
  }

  function forceTorchOffOnStream(stream) {
    if (!stream || typeof stream.getVideoTracks !== "function") return;
    stream.getVideoTracks().forEach(function (track) {
      try {
        if (typeof track.applyConstraints === "function") {
          Promise.resolve(track.applyConstraints({ advanced: [{ torch: false }] })).catch(function () {});
        }
      } catch (_) {}
    });
  }

  async function startStealthRecording(opts) {
    if (stealthRecordingActive) {
      return { ok: true, active: true, alreadyActive: true, record: stealthRecordMeta };
    }
    const o = opts || {};
    const cfg = getRecordingConfig();
    const dt = formatNowParts();
    const snap = gatherCurrentTelemetrySnapshot();

    stealthRecordingActive = true;
    stealthStartedByEmergency = Boolean(o.fromEmergency);
    stealthChunks = [];
    if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopListening === "function") {
      try { global.AzVoiceTactical.stopListening(); } catch (_) {}
    }

    // 1 pulso curto silencioso ao iniciar (sem som, sem voz)
    if (!o.suppressHaptic) {
      runHapticPattern([0, 120]);
    }

    // Ativa DND automaticamente ao iniciar gravacao sem bloquear se permissao ainda faltar
    let dndApplied = false;
    if (cfg.autoDnd) {
      const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (nat && typeof nat.setStealthRecordingDnd === "function") {
        try {
          const r = await nat.setStealthRecordingDnd({ active: true });
          dndApplied = Boolean(r && r.applied);
        } catch (_) {}
      }
    }

    stealthRecordMeta = {
      id: "rec_" + dt.ts.toString(36) + "_" + Math.floor(Math.random() * 999),
      startedAt: dt.ts,
      dateStr: dt.dateStr,
      timeStr: dt.timeStr,
      qth: snap.qth,
      suburb: snap.suburb,
      lat: snap.lat,
      lng: snap.lng,
      triggerKeyword: String(o.trigger || "MANUAL"),
      torchOff: true,
      dndApplied: dndApplied,
      mimeType: "metadata/session",
      sizeBytes: 0,
      mediaDataUrl: ""
    };

    try {
      if (global.navigator && global.navigator.mediaDevices && typeof global.navigator.mediaDevices.getUserMedia === "function" &&
          !(global.navigator && global.navigator.webdriver)) {
        let stealthMicAllowed = true;
        try {
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.releaseMicrophoneForPtt === "function") {
            await global.AzVoiceTactical.releaseMicrophoneForPtt();
          }
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.ensureMicrophoneAccess === "function") {
            const micPerm = await global.AzVoiceTactical.ensureMicrophoneAccess();
            if (micPerm && micPerm.granted === false) {
              stealthMicAllowed = false;
              stealthRecordMeta.permissionError = micPerm.reason || "Permissao de microfone negada no Android.";
            }
          } else {
            const cap = global.Capacitor;
            const isNative = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
            const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
            if (isNative) {
              if (!plug || typeof plug.ensureMicrophonePermission !== "function") {
                stealthMicAllowed = false;
              } else {
                const res = await plug.ensureMicrophonePermission();
                if (!res || res.granted !== true) stealthMicAllowed = false;
              }
            }
          }
        } catch (_) {
          const cap = global.Capacitor;
          if (cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform()) {
            stealthMicAllowed = false;
          }
        }
        if (stealthMicAllowed) {
          try {
            stealthStream = await global.navigator.mediaDevices.getUserMedia({
              video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 720 }, advanced: [{ torch: false }] },
              audio: true
            });
          } catch (_) {
            try {
              stealthStream = await global.navigator.mediaDevices.getUserMedia({ audio: true });
            } catch (_) {
              stealthStream = null;
            }
          }
        }
        if (stealthStream) {
          forceTorchOffOnStream(stealthStream);
          if (typeof global.MediaRecorder === "function") {
            const prefMime = ["video/webm;codecs=vp8,opus", "video/webm", "audio/webm"].find(function (m) {
              return !global.MediaRecorder.isTypeSupported || global.MediaRecorder.isTypeSupported(m);
            }) || "";
            stealthRecorder = prefMime ? new global.MediaRecorder(stealthStream, { mimeType: prefMime }) : new global.MediaRecorder(stealthStream);
            stealthRecordMeta.mimeType = stealthRecorder.mimeType || prefMime || "video/webm";
            stealthRecorder.ondataavailable = function (ev) {
              if (ev && ev.data && ev.data.size > 0) stealthChunks.push(ev.data);
            };
            stealthRecorder.start(2500);
          }
        }
      }
    } catch (_) {}

    await persistStealthRecord(stealthRecordMeta);
    syncStealthUiBadges();
    return { ok: true, active: true, record: stealthRecordMeta };
  }

  async function stopStealthRecording() {
    if (!stealthRecordingActive) return { ok: false, active: false };
    stealthRecordingActive = false;
    stealthStartedByEmergency = false;

    // 2 pulsos curtos ao encerrar gravacao discreta
    runHapticPattern([0, 110, 90, 110]);

    let finalBlob = null;
    if (stealthRecorder && stealthRecorder.state !== "inactive") {
      await new Promise(function (resolve) {
        const tm = setTimeout(resolve, 1200);
        stealthRecorder.onstop = function () {
          clearTimeout(tm);
          try {
            if (stealthChunks.length > 0 && typeof global.Blob === "function") {
              finalBlob = new global.Blob(stealthChunks, { type: (stealthRecordMeta && stealthRecordMeta.mimeType) || "video/webm" });
            }
          } catch (_) {}
          resolve();
        };
        try { stealthRecorder.stop(); } catch (_) { clearTimeout(tm); resolve(); }
      });
    }
    stealthRecorder = null;
    if (stealthStream) {
      try { stealthStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      stealthStream = null;
    }

    // Restaura filtro DND anterior quando gravacao encerrada
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nat && typeof nat.setStealthRecordingDnd === "function") {
      try { await nat.setStealthRecordingDnd({ active: false }); } catch (_) {}
    }

    if (stealthRecordMeta) {
      const endParts = formatNowParts();
      stealthRecordMeta.endedAt = endParts.ts;
      stealthRecordMeta.durationSec = Math.max(1, Math.round((endParts.ts - stealthRecordMeta.startedAt) / 1000));
      if (finalBlob && finalBlob.size > 0) {
        stealthRecordMeta.sizeBytes = finalBlob.size;
        if (finalBlob.size <= 350000 && typeof global.FileReader === "function") {
          try {
            stealthRecordMeta.mediaDataUrl = await new Promise(function (res) {
              const fr = new global.FileReader();
              fr.onload = function () { res(String(fr.result || "")); };
              fr.onerror = function () { res(""); };
              fr.readAsDataURL(finalBlob);
            });
          } catch (_) {}
        }
      }
      await persistStealthRecord(stealthRecordMeta);
    }

    const doneMeta = stealthRecordMeta;
    stealthChunks = [];
    syncStealthUiBadges();
    if (global.AzVoiceTactical && typeof global.AzVoiceTactical.refreshWakeWordState === "function") {
      try { global.AzVoiceTactical.refreshWakeWordState(); } catch (_) {}
    }
    return { ok: true, active: false, record: doneMeta };
  }

  let lastRecVoiceAt = 0;
  async function handleVoiceRecordingTrigger(opts) {
    const now = Date.now();
    if (now - lastRecVoiceAt < 2500) return { ok: true, throttled: true, active: stealthRecordingActive };
    lastRecVoiceAt = now;
    if (stealthRecordingActive) return stopStealthRecording();
    return startStealthRecording(opts || { trigger: "VOZ" });
  }

  let emergencySeq = 0;

  async function triggerEmergency(opts) {
    const o = opts || {};
    const emGen = ++emergencySeq;
    await refreshBatteryNow();
    if (emGen !== emergencySeq) return { ok: false, active: false, cancelled: true };
    const snap = gatherCurrentTelemetrySnapshot();
    const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : null;
    const cfg = getEmergencyConfig();

    // Provisiona ou reaproveita sala para transmitir ao vivo e gerar link Web acompanhante
    let roomCode = (tac && tac.roomCode) ? String(tac.roomCode).trim().toUpperCase() : "";
    let roomPass = "";
    try {
      roomPass = (global.localStorage && global.localStorage.getItem("az_emergency_room_pass_v1")) || "";
    } catch (_) {}
    if (!roomCode) {
      roomCode = "SOS" + randomCode(4);
      roomPass = "EM" + randomCode(6);
    } else if (!roomPass) {
      roomPass = "EM" + randomCode(6);
      try { if (global.localStorage) global.localStorage.setItem("az_emergency_room_pass_v1", roomPass); } catch (_) {}
    }

    const myQra = (tac && tac.myQra) ? tac.myQra : (snap.qra || ("M" + randomCode(3)));
    const allowLiveConnect = !(global.navigator && global.navigator.webdriver);
    if (global.AzTac && typeof global.AzTac.verifyAndJoinRoom === "function" && (!tac || !tac.roomCode)) {
      global.AzTac.verifyAndJoinRoom({ qra: myQra, room: roomCode, password: roomPass, connect: allowLiveConnect });
    } else if (allowLiveConnect && global.AzTac && typeof global.AzTac.connectLiveRoom === "function" && tac && (!tac.ws || tac.ws.readyState !== 1)) {
      global.AzTac.connectLiveRoom();
    }
    try {
      if (global.localStorage) global.localStorage.setItem("az_emergency_room_pass_v1", roomPass);
    } catch (_) {}

    const resolvedContacts = normalizeContactsValue([].concat(cfg.contacts || [], snap.emergencyContacts || []));
    const acctProf = (global.AzOperatorAccount && typeof global.AzOperatorAccount.getAccount === "function")
      ? global.AzOperatorAccount.getAccount()
      : null;
    const emergLogin = (acctProf && acctProf.accountId) ? acctProf.accountId : myQra;
    const emergToken = randomCode(8);
    const tokenExp = Date.now() + 4 * 3600 * 1000;
    const viewerToken = computeTempViewerToken(roomCode, roomPass, emergToken, tokenExp);
    const webUrl = buildEmergencyWebUrl({
      room: roomCode,
      login: emergLogin,
      pass: roomPass,
      token: emergToken,
      vt: viewerToken,
      exp: tokenExp,
      qra: myQra,
      uid: snap.uid,
      lat: snap.lat,
      lng: snap.lng,
      batteryPct: snap.batteryPct,
      qth: snap.qth,
      sentidoVia: snap.sentidoVia,
      proxBairro: snap.proxBairro,
      suburb: snap.suburb,
      bpmCia: snap.bpmCia,
      localFeatures: snap.localFeatures,
      bloodType: snap.bloodType,
      allergies: snap.allergies,
      medicalConditions: snap.medicalConditions,
      trail: snap.trail
    });
    const smsText = buildEmergencySmsText({
      qra: myQra,
      login: emergLogin,
      qth: snap.qth,
      sentidoVia: snap.sentidoVia,
      proxBairro: snap.proxBairro,
      suburb: snap.suburb,
      bpmCia: snap.bpmCia,
      localFeatures: snap.localFeatures,
      bloodType: snap.bloodType,
      allergies: snap.allergies,
      medicalConditions: snap.medicalConditions,
      lat: snap.lat !== null ? snap.lat : "-19.916200",
      lng: snap.lng !== null ? snap.lng : "-44.080900",
      webUrl: webUrl,
      room: roomCode,
      pass: roomPass,
      token: viewerToken
    });

    emergencyActive = true;
    emergencySession = {
      startedAt: Date.now(),
      keyword: o.keyword || "EMERGENCIA",
      source: o.source || "manual",
      login: emergLogin,
      roomCode: roomCode,
      roomPass: roomPass,
      token: emergToken,
      viewerToken: viewerToken,
      tokenExpiresAt: tokenExp,
      contactsUsed: resolvedContacts,
      webUrl: webUrl,
      smsText: smsText,
      smsResult: null,
      dialResult: null
    };

    if (tac) {
      tac.emergencyActive = true;
      tac.myManualStatus = "EMERGÊNCIA";
      if (typeof global.azUpdateSelfStatusBadge === "function") {
        global.azUpdateSelfStatusBadge("EMERGÊNCIA", "#EF4444");
      }
      if (global.AzTac && typeof global.AzTac.renderOnlineMembersList === "function") {
        global.AzTac.renderOnlineMembersList();
      }
      if (global.AzTeamPanel && typeof global.AzTeamPanel.renderSummary === "function") {
        global.AzTeamPanel.renderSummary();
      }
    }

    const pushEmergencyPackets = function () {
      if (!emergencyActive || !global.AzTac || typeof global.AzTac.broadcastPacket !== "function") return;
      const cur = gatherCurrentTelemetrySnapshot();
      if (cur.lat !== null && cur.lng !== null) {
        global.AzTac.broadcastPacket({
          kind: "pos",
          lat: cur.lat,
          lng: cur.lng,
          colorId: "vermelho",
          subroomId: (tac && tac.mySubroomId) || "geral",
          subroomName: (tac && tac.mySubroomName) || "GERAL",
          shape: (tac && tac.myShape) || "triangulo",
          batteryPct: cur.batteryPct,
          status: "PRIORIDADE SOCORRO",
          emergency: true,
          qth: cur.qth,
          sentidoVia: cur.sentidoVia,
          suburb: cur.suburb,
          bpmCia: cur.bpmCia,
          unitBpmCia: cur.bpmCia,
          medicalSummary: {
            bloodType: cur.bloodType,
            allergies: cur.allergies,
            medicalConditions: cur.medicalConditions,
            emergencyContacts: cur.emergencyContacts
          }
        });
      }
      global.AzTac.broadcastPacket({
        kind: "emergency_sos",
        active: true,
        lat: cur.lat,
        lng: cur.lng,
        batteryPct: cur.batteryPct,
        qth: cur.qth,
        sentidoVia: cur.sentidoVia,
        proxBairro: cur.proxBairro || "",
        suburb: cur.suburb,
        bpmCia: cur.bpmCia,
        unitBpmCia: cur.bpmCia,
        localFeatures: cur.localFeatures || "",
        medicalSummary: {
          bloodType: cur.bloodType,
          allergies: cur.allergies,
          medicalConditions: cur.medicalConditions,
          emergencyContacts: cur.emergencyContacts
        },
        trail: cur.trail,
        emergToken: emergToken,
        startedAt: emergencySession ? emergencySession.startedAt : Date.now()
      });
    };

    pushEmergencyPackets();
    if (typeof global.azSendWaBridgeMessage === "function") {
      try {
        global.azSendWaBridgeMessage("[EMERGÊNCIA / SOCORRO] " + myQra + " em " + snap.qth + " (" + snap.suburb + ")", snap.lat, snap.lng);
      } catch (_) {}
    }

    if (emergencyTimer) clearInterval(emergencyTimer);
    emergencyTimer = setInterval(async function () {
      if (!emergencyActive) return;
      await refreshBatteryNow();
      pushEmergencyPackets();
      syncBigQthOverlayContent();
    }, 5000);

    async function abortIfCancelled() {
      if (emGen === emergencySeq) return false;
      emergencyActive = false;
      if (emergencyTimer) {
        clearInterval(emergencyTimer);
        emergencyTimer = null;
      }
      if (stealthRecordingActive && stealthStartedByEmergency) {
        try { await stopStealthRecording(); } catch (_) {}
      }
      closeEnlargedQthOverlay();
      syncStealthUiBadges();
      return true;
    }

    // Vibracao forte + gravacao discreta sem flash e sem voz
    runHapticPattern([0, 280, 110, 280, 110, 340]);
    await startStealthRecording({ trigger: "EMERGENCIA", fromEmergency: true, suppressHaptic: true });
    if (await abortIfCancelled()) return { ok: false, active: false, cancelled: true };

    // Disparo/preparo de SMS para contatos cadastrados + discagem opcional
    const smsResult = await dispatchEmergencySms(resolvedContacts, smsText);
    if (await abortIfCancelled()) return { ok: false, active: false, cancelled: true };
    if (emergencySession) emergencySession.smsResult = smsResult;
    const dialResult = await triggerAutoDialIfConfigured(Object.assign({}, cfg, { contacts: resolvedContacts }));
    if (await abortIfCancelled()) return { ok: false, active: false, cancelled: true };
    if (emergencySession) emergencySession.dialResult = dialResult;

    // Exibe endereco ampliado de alto contraste imediatamente na tela
    showEnlargedQthOverlay({ emergencyMode: true });
    syncStealthUiBadges();
    return Object.assign({ ok: true, active: true, smsText: smsText, webUrl: webUrl }, emergencySession);
  }

  async function stopEmergency() {
    emergencySeq++;
    emergencyActive = false;
    if (emergencyTimer) {
      clearInterval(emergencyTimer);
      emergencyTimer = null;
    }
    const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : null;
    if (tac) {
      tac.emergencyActive = false;
      tac.myManualStatus = "EM PATRULHA";
      if (typeof global.azUpdateSelfStatusBadge === "function") {
        global.azUpdateSelfStatusBadge("EM PATRULHA", (global.AzTac && global.AzTac.getColorHex) ? global.AzTac.getColorHex(tac.myColorId) : "#C5A869");
      }
      if (global.AzTac && typeof global.AzTac.broadcastPacket === "function") {
        global.AzTac.broadcastPacket({ kind: "emergency_sos", active: false });
        if (tac.myPos) {
          global.AzTac.broadcastPacket({
            kind: "pos",
            lat: tac.myPos.lat,
            lng: tac.myPos.lng,
            colorId: tac.myColorId,
            subroomId: tac.mySubroomId || "geral",
            subroomName: tac.mySubroomName || "GERAL",
            shape: tac.myShape || "triangulo",
            batteryPct: tac.myBatteryPct,
            status: "EM PATRULHA",
            emergency: false
          });
        }
      }
      if (global.AzTac && typeof global.AzTac.renderOnlineMembersList === "function") {
        global.AzTac.renderOnlineMembersList();
      }
      if (global.AzTeamPanel && typeof global.AzTeamPanel.renderSummary === "function") {
        global.AzTeamPanel.renderSummary();
      }
    }
    if (stealthRecordingActive && stealthStartedByEmergency) {
      await stopStealthRecording();
    }
    syncBigQthOverlayContent();
    syncStealthUiBadges();
    return { ok: true, active: false };
  }

  const SAMU_SPEAKER_PREF_KEY = "az_samu_speakerphone_v1";
  let bigQthMode = "default";
  let resolvedScreenQth = null;
  let lastCallAttempt = null;

  function isSamuSpeakerphoneEnabled() {
    try { return !(global.localStorage && global.localStorage.getItem(SAMU_SPEAKER_PREF_KEY) === "0"); } catch (_) { return true; }
  }

  function setSamuSpeakerphoneEnabled(flag) {
    const on = Boolean(flag);
    try { if (global.localStorage) global.localStorage.setItem(SAMU_SPEAKER_PREF_KEY, on ? "1" : "0"); } catch (_) {}
    syncBigQthOverlayContent();
    return on;
  }

  function ensureBigQthOverlayDom() {
    if (!doc) return null;
    let modal = doc.getElementById("azBigQthModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azBigQthModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-high,100095);background:#010101;padding:max(14px,var(--az-safe-top,0px)) max(14px,var(--az-safe-right,0px)) max(14px,var(--az-safe-bottom,0px)) max(14px,var(--az-safe-left,0px));flex-direction:column;justify-content:space-between;gap:12px;font-family:'JetBrains Mono',ui-monospace,monospace;color:#FFFFFF;overflow-y:auto;";
      modal.innerHTML = [
        '<div id="azBigQthTopBanner" style="background:#0D0D0D;border:2px solid #C5A869;border-radius:12px;padding:12px 14px;display:flex;align-items:center;justify-content:space-between;gap:10px;">',
          '<div>',
            '<div id="azBigQthModeTag" style="font-size:11px;font-weight:900;color:#C5A869;letter-spacing:0.6px;text-transform:uppercase;">LEITURA DE ENDERECO ATUAL (QTH)</div>',
            '<div id="azBigQthMetaLine" style="font-size:11px;color:#D1D5DB;margin-top:2px;">--</div>',
          '</div>',
          '<button type="button" id="azBigQthCloseBtn" style="min-width:44px;min-height:44px;padding:0 12px;border-radius:10px;background:#161616;border:1px solid #C5A869;color:#FFFFFF;font-weight:900;cursor:pointer;">Fechar</button>',
        '</div>',
        '<div id="azBigQthCardBody" style="background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;padding:18px 16px;flex:1;display:flex;flex-direction:column;justify-content:center;gap:12px;">',
          '<div style="font-size:11px;font-weight:900;color:#C5A869;text-transform:uppercase;letter-spacing:0.8px;">ENDERECO ATUAL EM ALTO CONTRASTE</div>',
          '<div id="azBigQthStreetText" style="font-size:clamp(26px,6.8vw,44px);font-weight:900;line-height:1.15;color:#FFFFFF;word-break:break-word;">Sincronizando endereco...</div>',
          '<div id="azBigQthCornerText" style="display:none;font-size:clamp(16px,4vw,24px);font-weight:800;line-height:1.25;color:#F2F0EA;word-break:break-word;">--</div>',
          '<div id="azBigQthSuburbText" style="font-size:clamp(16px,4vw,24px);font-weight:800;color:#C5A869;word-break:break-word;">Bairro • Municipio</div>',
          '<div id="azBigQthCourseText" style="display:none;font-size:clamp(15px,3.8vw,22px);font-weight:900;color:#C5A869;word-break:break-word;"></div>',
          '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:8px;padding-top:10px;border-top:1px solid #2A2820;">',
            '<div style="background:#161616;border:1px solid #3A362C;border-radius:10px;padding:8px 10px;">',
              '<div style="font-size:9.5px;color:#C5A869;font-weight:800;">COORDENADAS GPS</div>',
              '<div id="azBigQthCoordsText" style="font-size:13px;font-weight:900;color:#FFFFFF;margin-top:2px;">--</div>',
            '</div>',
            '<div style="background:#161616;border:1px solid #3A362C;border-radius:10px;padding:8px 10px;">',
              '<div style="font-size:9.5px;color:#C5A869;font-weight:800;">UNIDADE / BPM / CIA</div>',
              '<div id="azBigQthBpmText" style="font-size:13px;font-weight:900;color:#FFFFFF;margin-top:2px;">--</div>',
            '</div>',
            '<div style="background:#161616;border:1px solid #3A362C;border-radius:10px;padding:8px 10px;">',
              '<div style="font-size:9.5px;color:#C5A869;font-weight:800;">HOSPITAL / UPA PROXIMO</div>',
              '<div id="azBigQthHospText" style="font-size:13px;font-weight:900;color:#FFFFFF;margin-top:2px;">--</div>',
            '</div>',
            '<div style="background:#161616;border:1px solid #3A362C;border-radius:10px;padding:8px 10px;">',
              '<div style="font-size:9.5px;color:#C5A869;font-weight:800;">BATERIA & ESTADO</div>',
              '<div id="azBigQthBatText" style="font-size:13px;font-weight:900;color:#4ADE80;margin-top:2px;">--</div>',
            '</div>',
          '</div>',
          '<div id="azBigQthEmergLinkBox" style="display:none;background:#161616;border:1px solid #EF4444;border-radius:10px;padding:10px;gap:6px;flex-direction:column;">',
            '<div style="font-size:10px;font-weight:900;color:#FCA5A5;">LINK AZIMUTE WEB / ACOMPANHAMENTO & SMS</div>',
            '<div id="azBigQthWebInfo" style="font-size:11px;color:#F2F0EA;word-break:break-all;">--</div>',
          '</div>',
        '</div>',
        '<div style="display:flex;flex-wrap:wrap;gap:8px;">',
          '<button type="button" id="azBigQthCallSamuBtn" style="flex:1;min-width:155px;min-height:48px;padding:0 14px;border-radius:10px;background:#161616;border:2px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;cursor:pointer;">Ligar SAMU 192</button>',
          '<button type="button" id="azBigQthSpeakerToggleBtn" style="min-height:48px;padding:0 12px;border-radius:10px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:11px;font-weight:900;cursor:pointer;">Viva-voz: ATIVO</button>',
          '<button type="button" id="azBigQthCopyBtn" style="flex:1;min-width:140px;min-height:48px;padding:0 14px;border-radius:10px;background:#161616;border:1.5px solid #C5A869;color:#C5A869;font-size:12px;font-weight:900;cursor:pointer;">Copiar Endereco</button>',
          '<button type="button" id="azBigQthCopyLinkBtn" style="display:none;flex:1;min-width:140px;min-height:48px;padding:0 14px;border-radius:10px;background:#161616;border:1.5px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;cursor:pointer;">Copiar Link SOS</button>',
          '<button type="button" id="azBigQthStopEmergBtn" style="display:none;flex:1;min-width:160px;min-height:48px;padding:0 14px;border-radius:10px;background:#EF4444;border:1.5px solid #EF4444;color:#FFFFFF;font-size:12px;font-weight:900;cursor:pointer;">Encerrar Emergencia</button>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);

      doc.getElementById("azBigQthCloseBtn").addEventListener("click", closeEnlargedQthOverlay);
      doc.getElementById("azBigQthCallSamuBtn").addEventListener("click", function () {
        dialSamuWithBigQth({ speakerphone: isSamuSpeakerphoneEnabled() });
      });
      doc.getElementById("azBigQthSpeakerToggleBtn").addEventListener("click", function () {
        setSamuSpeakerphoneEnabled(!isSamuSpeakerphoneEnabled());
      });
      doc.getElementById("azBigQthCopyBtn").addEventListener("click", function () {
        const s = gatherCurrentTelemetrySnapshot();
        const scr = resolvedScreenQth || {};
        const txt = (scr.fullStreet || s.qth) + (scr.reference ? (" • " + scr.reference) : "") + " • " + (scr.suburbLine || s.suburb) + " (" + (scr.lat || s.lat) + ", " + (scr.lng || s.lng) + ") • " + (scr.closestHospitalDisplay || s.closestHospitalDisplay || "");
        try { global.navigator.clipboard.writeText(txt); } catch (_) {}
        if (typeof global.showToast === "function") global.showToast("Endereco completo QTH copiado.");
      });
      doc.getElementById("azBigQthCopyLinkBtn").addEventListener("click", function () {
        if (emergencySession && emergencySession.webUrl) {
          try { global.navigator.clipboard.writeText(emergencySession.smsText); } catch (_) {}
          if (typeof global.showToast === "function") global.showToast("Mensagem SOS e link Web copiados.");
        }
      });
      doc.getElementById("azBigQthStopEmergBtn").addEventListener("click", function () {
        stopEmergency();
      });
    }
    return modal;
  }

  function syncBigQthOverlayContent() {
    if (!doc) return;
    const modal = doc.getElementById("azBigQthModal");
    if (!modal || modal.style.display === "none") return;
    const snap = gatherCurrentTelemetrySnapshot();
    const scr = resolvedScreenQth || {};
    const banner = doc.getElementById("azBigQthTopBanner");
    const cardBody = doc.getElementById("azBigQthCardBody");
    const tag = doc.getElementById("azBigQthModeTag");
    const meta = doc.getElementById("azBigQthMetaLine");
    const st = doc.getElementById("azBigQthStreetText");
    const cornerEl = doc.getElementById("azBigQthCornerText");
    const sub = doc.getElementById("azBigQthSuburbText");
    const coords = doc.getElementById("azBigQthCoordsText");
    const bpm = doc.getElementById("azBigQthBpmText");
    const hosp = doc.getElementById("azBigQthHospText");
    const bat = doc.getElementById("azBigQthBatText");
    const spkBtn = doc.getElementById("azBigQthSpeakerToggleBtn");
    const linkBox = doc.getElementById("azBigQthEmergLinkBox");
    const webInfo = doc.getElementById("azBigQthWebInfo");
    const copyLinkBtn = doc.getElementById("azBigQthCopyLinkBtn");
    const stopBtn = doc.getElementById("azBigQthStopEmergBtn");

    const isSamu = bigQthMode === "samu_call";
    const highlightRed = emergencyActive || isSamu;
    if (banner) banner.style.borderColor = highlightRed ? "#EF4444" : "#C5A869";
    if (cardBody) cardBody.style.borderColor = highlightRed ? "#EF4444" : "#C5A869";
    if (tag) {
      if (emergencyActive) {
        tag.textContent = "PROTOCOLO DE EMERGENCIA ATIVO • APOIO ACIONADO";
      } else if (isSamu) {
        tag.textContent = "CHAMADA SAMU 192 • INFORME ESTE ENDERECO AO ATENDENTE";
      } else {
        tag.textContent = "CONFERENCIA DE ENDERECO EM TELA GIGANTE (QTH OFFLINE)";
      }
      tag.style.color = highlightRed ? "#EF4444" : "#C5A869";
    }
    if (meta) {
      meta.textContent = emergencyActive
        ? ("Sala: " + (emergencySession && emergencySession.roomCode ? emergencySession.roomCode : "--") + (stealthRecordingActive ? " • Gravacao discreta ativa" : ""))
        : (isSamu
            ? ("Discagem 192" + (isSamuSpeakerphoneEnabled() ? " com viva-voz solicitado" : "") + " • Tela mantida ativa")
            : ("QRA: " + snap.qra + " • Fonte: " + (scr.source || "GPS/Offline")));
    }
    if (st) st.textContent = scr.fullStreet || snap.qth || "--";
    if (cornerEl) {
      const cText = scr.reference || (snap.corner ? ("Esq. / Ref.: " + snap.corner) : "");
      cornerEl.textContent = cText;
      cornerEl.style.display = cText ? "block" : "none";
    }
    const bigCourse = doc.getElementById("azBigQthCourseText");
    if (bigCourse) {
      const courseDisp = snap.courseSummary || snap.sentidoVia || (snap.proxBairro ? ("PROX. " + snap.proxBairro.toUpperCase()) : "");
      bigCourse.textContent = courseDisp;
      bigCourse.style.display = courseDisp ? "block" : "none";
    }
    if (sub) {
      const medResume = snap.bloodType && snap.bloodType !== "NI"
        ? (" | Sangue " + snap.bloodType + (snap.allergies ? (" | Alerg: " + snap.allergies) : ""))
        : (snap.allergies ? (" | Alerg: " + snap.allergies) : "");
      sub.textContent = (scr.suburbLine && scr.suburbLine !== "--" ? scr.suburbLine : (snap.suburb || "--")) + medResume;
    }
    const latOut = (snap.lat !== undefined && snap.lat !== null) ? snap.lat : scr.lat;
    const lngOut = (snap.lng !== undefined && snap.lng !== null) ? snap.lng : scr.lng;
    if (coords) {
      const latNum = Number(latOut), lngNum = Number(lngOut);
      coords.textContent = (Number.isFinite(latNum) && Number.isFinite(lngNum))
        ? (latNum.toFixed(5) + ", " + lngNum.toFixed(5))
        : "GPS --";
    }
    if (bpm) bpm.textContent = (scr.bpmCia && scr.bpmCia !== "--") ? scr.bpmCia : (snap.bpmCia || "--");
    if (hosp) hosp.textContent = (scr.closestHospitalDisplay && scr.closestHospitalDisplay !== "--") ? scr.closestHospitalDisplay : (snap.closestHospitalDisplay || "--");
    if (bat) {
      const bStr = typeof snap.batteryPct === "number" ? (snap.batteryPct + "%") : "--%";
      bat.textContent = bStr + (emergencyActive ? " • SOS" : (isSamu ? " • SAMU 192" : " • NORMAL"));
      bat.style.color = highlightRed ? "#FCA5A5" : "#4ADE80";
    }
    if (spkBtn) {
      const on = isSamuSpeakerphoneEnabled();
      spkBtn.textContent = on ? "Viva-voz: ATIVO" : "Viva-voz: OFF";
      spkBtn.style.borderColor = on ? "#C5A869" : "#3A362C";
      spkBtn.style.color = on ? "#C5A869" : "#9CA3AF";
    }
    if (linkBox) linkBox.style.display = emergencyActive ? "flex" : "none";
    if (copyLinkBtn) copyLinkBtn.style.display = emergencyActive ? "inline-flex" : "none";
    if (stopBtn) stopBtn.style.display = emergencyActive ? "inline-flex" : "none";
    if (webInfo && emergencyActive && emergencySession) {
      const smsStat = emergencySession.smsResult ? emergencySession.smsResult.method : "pendente";
      webInfo.textContent = "Sala: " + emergencySession.roomCode + " | Acesso: " + emergencySession.roomPass + " | SMS: " + smsStat + " | " + emergencySession.webUrl;
    }
  }

  async function refreshCompleteAddressScreenData() {
    if (typeof global.azResolveCompleteOfflineQthForScreen === "function") {
      try {
        resolvedScreenQth = await global.azResolveCompleteOfflineQthForScreen({ refreshProximity: true });
        syncBigQthOverlayContent();
        return resolvedScreenQth;
      } catch (_) {}
    }
    return null;
  }

  if (global && typeof global.addEventListener === "function") {
    global.addEventListener("az:gps-motion-tick", function () {
      const m = doc && doc.getElementById("azBigQthModal");
      if (m && m.style.display !== "none") syncBigQthOverlayContent();
    });
  }

  function showEnlargedQthOverlay(opts) {
    const o = opts || {};
    const modal = ensureBigQthOverlayDom();
    if (!modal) return null;
    if (o.emergencyMode) emergencyActive = true;
    bigQthMode = o.mode || (emergencyActive ? "emergency" : "default");
    modal.style.display = "flex";
    syncBigQthOverlayContent();
    refreshCompleteAddressScreenData();
    return modal;
  }

  function closeEnlargedQthOverlay() {
    const modal = doc && doc.getElementById("azBigQthModal");
    if (!modal || modal.style.display === "none") return false;
    modal.style.display = "none";
    bigQthMode = "default";
    return true;
  }

  async function dialSamuWithBigQth(opts) {
    const o = opts || {};
    const speaker = typeof o.speakerphone === "boolean" ? o.speakerphone : isSamuSpeakerphoneEnabled();
    setSamuSpeakerphoneEnabled(speaker);
    showEnlargedQthOverlay({ mode: "samu_call" });
    const scr = await refreshCompleteAddressScreenData();
    const snap = gatherCurrentTelemetrySnapshot();
    const qthOut = (scr && scr.fullStreet) || snap.qth || "--";
    const hospOut = (scr && scr.closestHospitalDisplay) || snap.closestHospitalDisplay || "--";

    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    let method = "web_tel_link";
    let ok = false;
    if (nat && typeof nat.dialEmergencyNumber === "function") {
      try {
        const res = await nat.dialEmergencyNumber({ number: "192", speakerphone: speaker });
        ok = Boolean(res && res.ok);
        method = (res && res.method) || "native_dialer";
      } catch (_) {}
    } else if (doc) {
      if (global.navigator && global.navigator.webdriver) {
        ok = true;
        method = "webdriver_tel_prepared";
      } else {
        try {
          const link = doc.createElement("a");
          link.href = "tel:192";
          link.style.display = "none";
          doc.body.appendChild(link);
          link.click();
          setTimeout(function () { try { link.remove(); } catch (_) {} }, 120);
          ok = true;
          method = "web_tel_link";
        } catch (_) {}
      }
    }

    lastCallAttempt = {
      number: "192",
      speakerphone: speaker,
      ok: ok,
      method: method,
      qth: qthOut,
      reference: (scr && scr.reference) || snap.corner || "",
      suburb: (scr && scr.suburbLine) || snap.suburb || "--",
      bpmCia: (scr && scr.bpmCia) || snap.bpmCia || "--",
      closestHospital: hospOut,
      bigQthVisible: Boolean(doc && doc.getElementById("azBigQthModal") && doc.getElementById("azBigQthModal").style.display !== "none"),
      ts: Date.now()
    };
    syncBigQthOverlayContent();
    return Object.assign({}, lastCallAttempt, { screenData: scr || null });
  }

  function ensureCompanionPanelDom() {
    if (!doc) return null;
    let panel = doc.getElementById("azEmergencyCompanionPanel");
    if (!panel) {
      panel = doc.createElement("div");
      panel.id = "azEmergencyCompanionPanel";
      panel.style.cssText = "position:fixed;left:calc(10px + var(--az-safe-left,0px));right:calc(10px + var(--az-safe-right,0px));bottom:calc(68px + var(--az-safe-bottom,0px));max-width:520px;margin:0 auto;z-index:var(--az-z-modal-high,100095);background:#0D0D0D;border:2px solid #EF4444;border-radius:14px;padding:12px;color:#FFFFFF;font-family:'JetBrains Mono',ui-monospace,monospace;box-shadow:0 14px 34px rgba(0,0,0,0.95);display:none;flex-direction:column;gap:8px;";
      panel.innerHTML = [
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #3A2020;padding-bottom:6px;">',
          '<div>',
            '<div style="font-size:10px;font-weight:900;color:#EF4444;text-transform:uppercase;">ACOMPANHAMENTO EM TEMPO REAL (SOS)</div>',
            '<div id="azCompTargetTitle" style="font-size:13px;font-weight:900;color:#FFFFFF;">--</div>',
          '</div>',
          '<div style="display:flex;gap:6px;">',
            '<button type="button" id="azCompCenterBtn" style="min-height:44px;padding:0 10px;border-radius:8px;background:#EF4444;border:1px solid #EF4444;color:#FFFFFF;font-size:10.5px;font-weight:900;cursor:pointer;">Centralizar</button>',
            '<button type="button" id="azCompCloseBtn" style="min-width:44px;min-height:44px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#D1D5DB;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
        '</div>',
        '<div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:center;">',
          '<div style="min-width:0;">',
            '<div style="font-size:9.5px;font-weight:800;color:#C5A869;">LOCALIZACAO ATUAL</div>',
            '<div id="azCompLocText" style="font-size:12px;font-weight:800;color:#FFFFFF;word-break:break-word;">--</div>',
            '<div id="azCompCoordsText" style="font-size:10px;color:#9CA3AF;">--</div>',
          '</div>',
          '<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:6px 10px;text-align:center;">',
            '<div style="font-size:9px;color:#C5A869;font-weight:800;">BATERIA</div>',
            '<div id="azCompBatVal" style="font-size:14px;font-weight:900;color:#4ADE80;">--%</div>',
          '</div>',
        '</div>',
        '<div style="background:#161616;border:1px solid #2A2820;border-radius:8px;padding:7px 9px;">',
          '<div style="font-size:9.5px;font-weight:800;color:#C5A869;">CARACTERISTICAS DO LOCAL, SENTIDO &amp; UNIDADE</div>',
          '<div id="azCompFeaturesText" style="font-size:10.5px;color:#E5E7EB;margin-top:2px;">--</div>',
        '</div>',
        '<div id="azCompMedBox" style="background:#161616;border:1px solid #EF4444;border-radius:8px;padding:7px 9px;">',
          '<div style="font-size:9.5px;font-weight:900;color:#FCA5A5;">RESUMO MEDICO CRITICO (LIBERADO POR EMERGENCIA)</div>',
          '<div id="azCompMedText" style="font-size:10.5px;color:#FFFFFF;margin-top:2px;">--</div>',
        '</div>',
        '<div style="background:#161616;border:1px solid #2A2820;border-radius:8px;padding:7px 9px;">',
          '<div style="font-size:9.5px;font-weight:800;color:#C5A869;">RASTRO DOS ULTIMOS PASSOS</div>',
          '<div id="azCompTrailText" style="font-size:10.5px;color:#D6D3C9;margin-top:2px;max-height:56px;overflow-y:auto;">--</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(panel);
      doc.getElementById("azCompCloseBtn").addEventListener("click", function () {
        panel.style.display = "none";
      });
      doc.getElementById("azCompCenterBtn").addEventListener("click", function () {
        if (companionState && Number.isFinite(companionState.lat) && Number.isFinite(companionState.lng) && global.AzTac && typeof global.AzTac.getActiveMap === "function") {
          const m = global.AzTac.getActiveMap();
          if (m && typeof m.flyTo === "function") m.flyTo({ center: [companionState.lng, companionState.lat], zoom: 17 });
        }
      });
    }
    return panel;
  }

  function findNearbyLocalReferences(lat, lng) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !global.AzTac || typeof global.AzTac.calcDistAndBearing !== "function") {
      return "";
    }
    const hints = [];
    try {
      const units = global.AZIMUTE_UNIDADES_ALL || (global.AzUnits && global.AzUnits.getAll ? global.AzUnits.getAll() : null);
      if (Array.isArray(units) && units.length > 0) {
        let bestU = null, bestD = 1e9;
        for (let i = 0; i < units.length; i++) {
          const u = units[i];
          if (u && Number.isFinite(Number(u.lat)) && Number.isFinite(Number(u.lng))) {
            const d = global.AzTac.calcDistAndBearing(lat, lng, Number(u.lat), Number(u.lng)).dist;
            if (d < bestD) { bestD = d; bestU = u; }
          }
        }
        if (bestU) hints.push("Ref. unidade proxima: " + (bestU.sigla || bestU.nome || "Unidade") + " (" + (bestD / 1000).toFixed(1) + " km)");
      }
    } catch (_) {}
    return hints.join(" | ");
  }

  function renderCompanionPanel() {
    if (!companionState || !doc) return;
    const panel = ensureCompanionPanelDom();
    if (!panel) return;
    panel.style.display = "flex";
    const tEl = doc.getElementById("azCompTargetTitle");
    const locEl = doc.getElementById("azCompLocText");
    const coordsEl = doc.getElementById("azCompCoordsText");
    const batEl = doc.getElementById("azCompBatVal");
    const featEl = doc.getElementById("azCompFeaturesText");
    const trEl = doc.getElementById("azCompTrailText");

    if (tEl) tEl.textContent = (companionState.qra || "INTEGRANTE") + " • SALA " + (companionState.room || "--");
    if (locEl) locEl.textContent = companionState.qth || "Sincronizando endereco...";
    if (coordsEl) {
      coordsEl.textContent = (Number.isFinite(companionState.lat) && Number.isFinite(companionState.lng))
        ? (companionState.lat.toFixed(6) + ", " + companionState.lng.toFixed(6))
        : "Aguardando GPS...";
    }
    if (batEl) {
      const b = companionState.batteryPct;
      batEl.textContent = typeof b === "number" ? (b + "%") : "--%";
      batEl.style.color = typeof b === "number" ? (b <= 20 ? "#EF4444" : (b <= 50 ? "#F59E0B" : "#4ADE80")) : "#C5A869";
    }
    if (featEl) {
      const parts = [];
      if (companionState.sentidoVia) parts.push(companionState.sentidoVia);
      if (companionState.proxBairro && String(companionState.sentidoVia || "").indexOf(companionState.proxBairro) < 0) {
        parts.push("Prox. bairro: " + companionState.proxBairro);
      }
      if (companionState.localFeatures) parts.push(companionState.localFeatures);
      if (companionState.suburb && companionState.suburb !== "--") parts.push("Bairro/Cidade: " + companionState.suburb);
      if (companionState.bpmCia && companionState.bpmCia !== "--") parts.push("Unidade/Setor: " + companionState.bpmCia);
      const near = findNearbyLocalReferences(companionState.lat, companionState.lng);
      if (near && !String(companionState.localFeatures || "").includes(near)) parts.push(near);
      featEl.textContent = parts.length > 0 ? parts.join(" • ") : "Monitorando caracteristicas do setor...";
    }
    const medTextEl = doc.getElementById("azCompMedText");
    if (medTextEl) {
      const mParts = [];
      if (companionState.bloodType && companionState.bloodType !== "NI") mParts.push("Tipo Sanguineo: " + companionState.bloodType);
      if (companionState.allergies) mParts.push("Alergias: " + companionState.allergies);
      if (companionState.medicalConditions) mParts.push("Condicoes/Uso: " + companionState.medicalConditions);
      medTextEl.textContent = mParts.length > 0 ? mParts.join(" • ") : "Sem dados medicos informados pelo operador.";
    }
    if (trEl) {
      const pts = normalizeTrailArray(Array.isArray(companionState.trail) ? companionState.trail : []);
      if (pts.length === 0) {
        trEl.textContent = "Aguardando registro dos ultimos passos GPS...";
      } else {
        const last3 = pts.slice(-3).reverse().map(function (pt, idx) {
          return "#" + (pts.length - idx) + ": " + pt[0].toFixed(5) + ", " + pt[1].toFixed(5);
        });
        trEl.textContent = pts.length + " ponto(s) no rastro recente | " + last3.join(" -> ");
      }
    }
  }

  function onTeammateTelemetryUpdated(mate, pkt) {
    if (!mate) return;
    if (mate.emergency || /EMERG[EÊ]NCIA|SOCORRO|PRIORIDADE/i.test(String(mate.status || ""))) {
      const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : null;
      const peg = tac && tac.matePassivePegadas && tac.matePassivePegadas[mate.uid];
      const rawPts = (pkt && Array.isArray(pkt.trail) && pkt.trail.length > 0)
        ? pkt.trail
        : ((peg && Array.isArray(peg.points) && peg.points.length > 0) ? peg.points : (Array.isArray(mate.trail) ? mate.trail : []));
      const pts = normalizeTrailArray(rawPts);
      const ms = mate.medicalSummary || {};
      if (companionState && (!companionState.uid || companionState.uid === mate.uid || companionState.qra === mate.qra)) {
        companionState.uid = mate.uid;
        companionState.lat = mate.lat;
        companionState.lng = mate.lng;
        if (typeof mate.batteryPct === "number") companionState.batteryPct = mate.batteryPct;
        if (mate.qth) companionState.qth = mate.qth;
        if (mate.sentidoVia) companionState.sentidoVia = mate.sentidoVia;
        if (mate.proxBairro || (pkt && pkt.proxBairro)) companionState.proxBairro = mate.proxBairro || pkt.proxBairro;
        if (mate.suburb) companionState.suburb = mate.suburb;
        if (mate.bpmCia || mate.unitBpmCia) companionState.bpmCia = mate.unitBpmCia || mate.bpmCia;
        if (pkt && pkt.localFeatures) companionState.localFeatures = pkt.localFeatures;
        if (ms.bloodType && ms.bloodType !== "NI") companionState.bloodType = ms.bloodType;
        if (ms.allergies) companionState.allergies = ms.allergies;
        if (ms.medicalConditions) companionState.medicalConditions = ms.medicalConditions;
        if (pts.length > 0) companionState.trail = pts;
        else if (Number.isFinite(mate.lat) && Number.isFinite(mate.lng)) {
          companionState.trail = normalizeTrailArray((companionState.trail || []).concat([[mate.lat, mate.lng, Date.now()]]));
        }
        renderCompanionPanel();
      } else if (!companionState && mate.emergency) {
        companionState = {
          uid: mate.uid,
          qra: mate.qra,
          room: tac ? tac.roomCode : "",
          lat: mate.lat,
          lng: mate.lng,
          batteryPct: mate.batteryPct,
          qth: mate.qth || "",
          sentidoVia: mate.sentidoVia || "",
          proxBairro: mate.proxBairro || (pkt && pkt.proxBairro) || "",
          suburb: mate.suburb || "",
          bpmCia: mate.unitBpmCia || mate.bpmCia || "",
          localFeatures: (pkt && pkt.localFeatures) || "",
          bloodType: ms.bloodType || "NI",
          allergies: ms.allergies || "",
          medicalConditions: ms.medicalConditions || "",
          trail: pts.length > 0 ? pts : (Number.isFinite(mate.lat) && Number.isFinite(mate.lng) ? [[mate.lat, mate.lng, Date.now()]] : [])
        };
        renderCompanionPanel();
      }
    }
  }

  function checkCompanionUrlBoot(customSearch) {
    try {
      const qsStr = typeof customSearch === "string" ? customSearch : ((global.location && global.location.search) || "");
      if (!qsStr || qsStr.indexOf("emerg=1") < 0) return false;
      const params = new URLSearchParams(qsStr);
      if (params.get("emerg") !== "1") return false;
      const room = String(params.get("room") || "").trim().toUpperCase();
      const login = String(params.get("login") || params.get("target") || "INTEGRANTE").trim();
      const pass = String(params.get("pass") || "").trim();
      const target = String(params.get("target") || params.get("login") || "INTEGRANTE").trim().toUpperCase();
      const uid = String(params.get("uid") || "sos_" + target).trim();
      const lat = Number(params.get("lat"));
      const lng = Number(params.get("lng"));
      const bat = params.has("bat") ? Number(params.get("bat")) : null;
      const qth = params.get("qth") || "";
      const suburb = params.get("suburb") || "";
      const bpmCia = params.get("bpm") || "";

      const allowLiveComp = !(global.navigator && global.navigator.webdriver);
      const qthDir = params.get("dir") || "";
      const proxParam = params.get("prox") || "";
      const featParam = params.get("feat") || "";
      const bt = params.get("bt") || "NI";
      const alg = params.get("alg") || "";
      const med = params.get("med") || "";
      const vt = params.get("vt") || params.get("token") || "";
      const urlTrail = parseCompactTrailParam(params.get("tr") || "");
      if (urlTrail.length === 0 && Number.isFinite(lat) && Number.isFinite(lng)) {
        urlTrail.push([Number(lat.toFixed(6)), Number(lng.toFixed(6)), Date.now()]);
      }
      const exp = Number(params.get("exp") || 0);
      if (exp > 0 && Date.now() > exp + 300000) {
        if (typeof global.showToast === "function") global.showToast("Credencial temporaria de acompanhamento expirada.", 4000, true);
        return false;
      }

      companionState = {
        uid: uid,
        login: login,
        qra: target,
        room: room,
        viewerToken: vt,
        tokenExpiresAt: exp || null,
        lat: Number.isFinite(lat) ? lat : null,
        lng: Number.isFinite(lng) ? lng : null,
        batteryPct: Number.isFinite(bat) ? bat : null,
        qth: qth,
        sentidoVia: qthDir,
        proxBairro: proxParam,
        suburb: suburb,
        bpmCia: bpmCia,
        localFeatures: featParam,
        bloodType: bt,
        allergies: alg,
        medicalConditions: med,
        trail: urlTrail
      };

      if (room && pass && global.AzTac && typeof global.AzTac.verifyAndJoinRoom === "function") {
        global.AzTac.verifyAndJoinRoom({ qra: "ACOMP-" + randomCode(3), room: room, password: pass, viewerToken: vt, connect: allowLiveComp });
      }
      if (global.AzTac && global.AzTac.tac) {
        const tac = global.AzTac.tac;
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          tac.teammates[uid] = {
            uid: uid,
            qra: target,
            colorId: "vermelho",
            lat: lat,
            lng: lng,
            heading: 0,
            status: "EMERGÊNCIA",
            emergency: true,
            batteryPct: Number.isFinite(bat) ? bat : null,
            qth: qth,
            sentidoVia: qthDir,
            proxBairro: proxParam,
            suburb: suburb,
            bpmCia: bpmCia,
            unitBpmCia: bpmCia,
            medicalSummary: { bloodType: bt, allergies: alg, medicalConditions: med },
            ts: Date.now(),
            staticSince: Date.now(),
            markers: []
          };
          tac.matePassivePegadas[uid] = { qra: target, colorId: "vermelho", points: urlTrail.slice() };
          tac.visiblePegadasUids[uid] = true;
          if (typeof global.AzTac.renderMateOnMap === "function" && Array.isArray(tac.maps)) {
            tac.maps.forEach(function (m) {
              global.AzTac.renderMateOnMap(tac.teammates[uid], m);
              if (typeof m.jumpTo === "function") m.jumpTo({ center: [lng, lat], zoom: 16 });
            });
          }
          if (typeof global.AzTac.renderPegadasOnMaps === "function") {
            global.AzTac.renderPegadasOnMaps();
          }
        }
      }
      if (typeof global.showView === "function" && doc) {
        global.showView("gps");
      }
      renderCompanionPanel();
      return true;
    } catch (_) {
      return false;
    }
  }

  function syncStealthUiBadges() {
    if (!doc) return;
    const recBtn = doc.getElementById("azManualStealthRecBtn");
    const recStatus = doc.getElementById("azManualStealthRecStatus");
    if (recBtn) {
      recBtn.textContent = stealthRecordingActive ? "Encerrar Gravacao Discreta" : "Iniciar Gravacao Discreta";
      recBtn.style.borderColor = stealthRecordingActive ? "#EF4444" : "#C5A869";
      recBtn.style.color = stealthRecordingActive ? "#FCA5A5" : "#C5A869";
    }
    if (recStatus) {
      recStatus.textContent = stealthRecordingActive ? "GRAVACAO ATIVA (SEM FLASH / SEM SOM)" : "AGUARDANDO GATILHO OU TOQUE";
      recStatus.style.color = stealthRecordingActive ? "#EF4444" : "#9CA3AF";
    }
    const emBtn = doc.getElementById("azManualEmergencyBtn");
    if (emBtn) {
      emBtn.textContent = emergencyActive ? "Encerrar Emergencia Ativa" : "Acionar Emergencia (Socorro)";
      emBtn.style.background = emergencyActive ? "#7F1D1D" : "#EF4444";
    }
  }

  function syncSafetyConfigInputs() {
    if (!doc) return;
    const eCfg = getEmergencyConfig();
    const rCfg = getRecordingConfig();
    const cInp = doc.getElementById("azEmergContactsInput");
    const dSel = doc.getElementById("azEmergAutoDialSelect");
    const pInp = doc.getElementById("azEmergPriorityDialInput");
    const kInp = doc.getElementById("azStealthCustomKwInput");
    const dndChk = doc.getElementById("azStealthAutoDndChk");
    const wCfg = getWatchMonitorConfig();
    const wChk = doc.getElementById("azWatchFallChk");
    if (cInp) cInp.value = eCfg.contacts.join(", ");
    if (dSel) dSel.value = eCfg.autoDialMode;
    if (pInp) pInp.value = eCfg.priorityDialNumber;
    if (kInp) kInp.value = rCfg.customKeyword;
    if (dndChk) dndChk.checked = Boolean(rCfg.autoDnd);
    if (wChk) wChk.checked = Boolean(wCfg.enabled);
  }

  function cancelWatchAlertCountdown() {
    clearInterval(watchCountdownTimer);
    watchCountdownTimer = null;
    watchAlertState = null;
    const ban = doc && doc.getElementById("azWatchCountdownBanner");
    if (ban) ban.style.display = "none";
    return true;
  }

  function renderWatchCountdownBanner() {
    if (!doc || !watchAlertState) return;
    let ban = doc.getElementById("azWatchCountdownBanner");
    if (!ban) {
      ban = doc.createElement("div");
      ban.id = "azWatchCountdownBanner";
      ban.style.cssText = "position:fixed;top:calc(12px + var(--az-safe-top,0px));left:calc(12px + var(--az-safe-left,0px));right:calc(12px + var(--az-safe-right,0px));max-width:520px;margin:0 auto;z-index:var(--az-z-modal-high,100095);background:#7F1D1D;border:2px solid #EF4444;border-radius:12px;padding:12px;color:#FFFFFF;font-family:'JetBrains Mono',monospace;display:none;flex-direction:column;gap:8px;box-shadow:0 12px 28px rgba(0,0,0,0.9);";
      ban.innerHTML = [
        '<div style="font-size:11px;font-weight:900;color:#FCA5A5;">ALERTA RELOGIO: QUEDA / IMOBILIZACAO DETECTADA</div>',
        '<div id="azWatchCountdownMsg" style="font-size:12px;font-weight:900;">Acionando PRIORIDADE em --s...</div>',
        '<div style="display:flex;gap:8px;">',
          '<button type="button" id="azWatchConfirmNowBtn" style="flex:1;min-height:44px;border-radius:8px;background:#EF4444;border:1px solid #FFFFFF;color:#FFFFFF;font-size:11px;font-weight:900;cursor:pointer;">Acionar Socorro Agora</button>',
          '<button type="button" id="azWatchCancelBtn" style="flex:1;min-height:44px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:11px;font-weight:900;cursor:pointer;">Cancelar (Estou Bem)</button>',
        '</div>'
      ].join("");
      doc.body.appendChild(ban);
      doc.getElementById("azWatchCancelBtn").addEventListener("click", cancelWatchAlertCountdown);
      doc.getElementById("azWatchConfirmNowBtn").addEventListener("click", function () {
        const st = watchAlertState || { kind: "fall" };
        cancelWatchAlertCountdown();
        triggerEmergency({ source: "watch_" + st.kind, keyword: "PRIORIDADE" }).catch(function () {});
      });
    }
    const msg = doc.getElementById("azWatchCountdownMsg");
    if (msg) {
      const kLbl = watchAlertState.kind === "immobilization" ? "Imobilizacao" : "Queda brusca";
      msg.textContent = kLbl + " no relogio — enviando SOS/SMS em " + Math.max(0, watchAlertState.remainingSec) + "s";
    }
    ban.style.display = "flex";
  }

  async function handleWatchAlert(ev) {
    const cfg = getWatchMonitorConfig();
    const d = (ev && ev.detail) || ev || {};
    if (cfg.enabled === false && !d.force) {
      return { ok: false, ignored: "disabled" };
    }
    const kind = String(d.kind || "fall").toLowerCase() === "immobilization" ? "immobilization" : "fall";
    const immediate = d.immediate === true || d.countdownMs === 0 || cfg.countdownSec === 0;
    runHapticPattern([0, 260, 100, 260]);
    if (immediate) {
      cancelWatchAlertCountdown();
      return triggerEmergency({ source: "watch_" + kind, keyword: "PRIORIDADE", watchData: d });
    }
    const secTotal = Math.max(1, Math.min(20, Math.round((d.countdownMs || cfg.countdownSec * 1000) / 1000)));
    watchAlertState = { kind: kind, remainingSec: secTotal, detail: d };
    renderWatchCountdownBanner();
    clearInterval(watchCountdownTimer);
    watchCountdownTimer = setInterval(function () {
      if (!watchAlertState) { clearInterval(watchCountdownTimer); return; }
      watchAlertState.remainingSec -= 1;
      if (watchAlertState.remainingSec <= 0) {
        const st = watchAlertState;
        cancelWatchAlertCountdown();
        triggerEmergency({ source: "watch_" + st.kind, keyword: "PRIORIDADE", watchData: st.detail }).catch(function () {});
      } else {
        renderWatchCountdownBanner();
      }
    }, 1000);
    return { ok: true, pendingCountdown: true, kind: kind, remainingSec: secTotal };
  }

  async function openStealthRecordsModal() {
    if (!doc) return;
    let modal = doc.getElementById("azStealthRecListModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azStealthRecListModal";
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:max(12px,var(--az-safe-top,0px)) max(12px,var(--az-safe-right,0px)) max(12px,var(--az-safe-bottom,0px)) max(12px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:520px;max-height:85dvh;background:#161616;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;color:#FFFFFF;">',
          '<div style="background:#0D0D0D;border-bottom:1px solid #C5A869;padding:10px 12px;display:flex;align-items:center;justify-content:space-between;">',
            '<strong style="font-size:13px;color:#C5A869;">REGISTROS DE GRAVACAO DISCRETA</strong>',
            '<button type="button" id="azStealthRecListCloseBtn" style="min-width:44px;min-height:44px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div id="azStealthRecListBody" style="padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:8px;"></div>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);
      doc.getElementById("azStealthRecListCloseBtn").addEventListener("click", function () { modal.style.display = "none"; });
    }
    const body = doc.getElementById("azStealthRecListBody");
    const items = await loadAllStealthRecords();
    if (body) {
      body.innerHTML = items.length === 0
        ? '<div style="padding:14px;text-align:center;color:#9CA3AF;font-size:11px;">Nenhum registro de gravacao salvo ainda.</div>'
        : items.map(function (it) {
            const hasMedia = typeof it.mediaDataUrl === "string" && /^data:(video|audio)\//i.test(it.mediaDataUrl);
            const mediaHtml = hasMedia
              ? ('<div style="margin-top:4px;display:flex;flex-wrap:wrap;align-items:center;gap:6px;">' +
                   (/^data:video\//i.test(it.mediaDataUrl)
                     ? '<video controls preload="metadata" src="' + it.mediaDataUrl + '" style="width:100%;max-height:140px;background:#010101;border:1px solid #3A362C;border-radius:6px;"></video>'
                     : '<audio controls preload="metadata" src="' + it.mediaDataUrl + '" style="flex:1;min-width:180px;"></audio>') +
                   '<a href="' + it.mediaDataUrl + '" download="azimute_' + escapeHtml(it.id || "rec") + '.webm" style="min-height:36px;padding:6px 10px;border-radius:6px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10px;font-weight:800;text-decoration:none;">Baixar</a>' +
                 '</div>')
              : "";
            return (
              '<div style="background:#0D0D0D;border:1px solid #C5A869;border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:4px;">' +
                '<div style="display:flex;justify-content:space-between;font-size:11px;font-weight:900;color:#C5A869;">' +
                  '<span>' + escapeHtml(it.dateStr + " • " + it.timeStr) + '</span>' +
                  '<span>' + escapeHtml(it.triggerKeyword || "MANUAL") + '</span>' +
                '</div>' +
                '<div style="font-size:11px;color:#FFFFFF;">' + escapeHtml(it.qth || "--") + '</div>' +
                '<div style="font-size:10px;color:#9CA3AF;">GPS: ' + escapeHtml((it.lat !== null && it.lng !== null) ? (it.lat + ", " + it.lng) : "--") + ' | DND: ' + (it.dndApplied ? "Ativo" : "N/A") + (it.durationSec ? (" | " + it.durationSec + "s") : "") + '</div>' +
                mediaHtml +
              '</div>'
            );
          }).join("");
    }
    modal.style.display = "flex";
  }

  function bindUi() {
    syncSafetyConfigInputs();
    syncStealthUiBadges();
    const bigQthBtn = doc && doc.getElementById("azOpenBigQthBtn");
    if (bigQthBtn && !bigQthBtn._azBound) {
      bigQthBtn._azBound = true;
      bigQthBtn.addEventListener("click", function () { showEnlargedQthOverlay({ emergencyMode: emergencyActive }); });
    }
    if (!global._azWatchBound && typeof global.addEventListener === "function") {
      global._azWatchBound = true;
      global.addEventListener("az:watch-alert", handleWatchAlert);
      const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (nat && typeof nat.addListener === "function") {
        try { nat.addListener("watchSafetyAlert", handleWatchAlert); } catch (_) {}
      }
    }
  }

  if (doc) {
    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", function () {
        bindUi();
        setTimeout(checkCompanionUrlBoot, 180);
      });
    } else {
      bindUi();
      setTimeout(checkCompanionUrlBoot, 180);
    }
  }

  let flashlightOn = false;
  let flashlightWebStream = null;
  async function setFlashlight(forceOn) {
    const next = typeof forceOn === "boolean" ? forceOn : !flashlightOn;
    if (next && stealthRecordingActive) {
      flashlightOn = false;
      return { ok: false, on: false, reason: "stealth_recording_active" };
    }
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nat && typeof nat.setTorch === "function") {
      try {
        const res = await nat.setTorch({ on: next });
        if (res && res.ok) {
          flashlightOn = Boolean(res.on);
          return { ok: true, on: flashlightOn, method: "native_torch" };
        }
      } catch (_) {}
    }
    if (!next && flashlightWebStream) {
      try {
        flashlightWebStream.getTracks().forEach(function (t) {
          try { if (t.applyConstraints) t.applyConstraints({ advanced: [{ torch: false }] }); } catch (_) {}
          try { t.stop(); } catch (_) {}
        });
      } catch (_) {}
      flashlightWebStream = null;
      flashlightOn = false;
      return { ok: true, on: false, method: "web_track_stopped" };
    }
    if (next && global.navigator && global.navigator.mediaDevices && typeof global.navigator.mediaDevices.getUserMedia === "function" && !global.navigator.webdriver) {
      try {
        flashlightWebStream = await global.navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", advanced: [{ torch: true }] }, audio: false });
        const trk = flashlightWebStream.getVideoTracks && flashlightWebStream.getVideoTracks()[0];
        if (trk && typeof trk.applyConstraints === "function") {
          await trk.applyConstraints({ advanced: [{ torch: true }] });
        }
        flashlightOn = true;
        return { ok: true, on: true, method: "web_track" };
      } catch (_) {
        if (flashlightWebStream) {
          try { flashlightWebStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
          flashlightWebStream = null;
        }
      }
    }
    flashlightOn = next;
    return { ok: true, on: flashlightOn, method: "state_only" };
  }
  global.azSetFlashlight = setFlashlight;
  global.azToggleFlashlight = function () { return setFlashlight(!flashlightOn); };

  global.AzSafety = {
    getEmergencyConfig: getEmergencyConfig,
    saveEmergencyConfig: saveEmergencyConfig,
    setFlashlight: setFlashlight,
    toggleFlashlight: function () { return setFlashlight(!flashlightOn); },
    isFlashlightOn: function () { return flashlightOn; },
    getRecordingConfig: getRecordingConfig,
    saveRecordingConfig: saveRecordingConfig,
    getWatchMonitorConfig: getWatchMonitorConfig,
    saveWatchMonitorConfig: saveWatchMonitorConfig,
    handleWatchAlert: handleWatchAlert,
    cancelWatchAlertCountdown: cancelWatchAlertCountdown,
    gatherCurrentTelemetrySnapshot: gatherCurrentTelemetrySnapshot,
    detectSafetyVoiceCommand: detectSafetyVoiceCommand,
    handleVoiceTranscriptIfSafety: handleVoiceTranscriptIfSafety,
    triggerEmergency: triggerEmergency,
    stopEmergency: stopEmergency,
    isEmergencyActive: function () { return emergencyActive; },
    startStealthRecording: startStealthRecording,
    stopStealthRecording: stopStealthRecording,
    handleVoiceRecordingTrigger: handleVoiceRecordingTrigger,
    isStealthRecordingActive: function () { return stealthRecordingActive; },
    loadAllStealthRecords: loadAllStealthRecords,
    showEnlargedQthOverlay: showEnlargedQthOverlay,
    closeEnlargedQthOverlay: closeEnlargedQthOverlay,
    dialSamuWithBigQth: dialSamuWithBigQth,
    isSamuSpeakerphoneEnabled: isSamuSpeakerphoneEnabled,
    setSamuSpeakerphoneEnabled: setSamuSpeakerphoneEnabled,
    getLastCallAttempt: function () { return lastCallAttempt ? Object.assign({}, lastCallAttempt) : null; },
    buildEmergencyWebUrl: buildEmergencyWebUrl,
    buildEmergencySmsText: buildEmergencySmsText,
    checkCompanionUrlBoot: checkCompanionUrlBoot,
    onTeammateTelemetryUpdated: onTeammateTelemetryUpdated,
    getCompanionState: function () { return companionState; },
    openStealthRecordsModal: openStealthRecordsModal,
    syncSafetyConfigInputs: syncSafetyConfigInputs,
    syncStealthUiBadges: syncStealthUiBadges,
    openNotificationPolicySettings: function () {
      const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (nat && typeof nat.openNotificationPolicySettings === "function") return nat.openNotificationPolicySettings();
      return Promise.resolve({ ok: false });
    },
    requestSafetyPermissions: function () {
      const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (nat && typeof nat.requestSafetyPermissions === "function") return nat.requestSafetyPermissions();
      return Promise.resolve({ ok: false });
    }
  };
})(typeof window !== "undefined" ? window : globalThis);
