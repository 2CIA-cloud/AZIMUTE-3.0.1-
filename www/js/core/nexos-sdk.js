/* AZIMUTE / NEXOS v3.0 — js/core/nexos-sdk.js
 * SDK de integração para ecossistema Nexos, Capacitor Android/iOS, fila offline e barramento DJI M3E.
 * Depende opcionalmente de window.AzRuntime; opera 100% offline com fallback nativo Web.
 */
(function (global) {
  "use strict";

  const SESSION_KEY = "az_nexos_session_v1";
  const OUTBOX_KEY = "az_nexos_outbox_v1";
  const MAX_OUTBOX = 250;

  const rt = global.AzRuntime;
  const store = rt && rt.storage ? rt.storage : {
    getJson: function (k, fb) { try { const r = global.localStorage.getItem(k); return r ? JSON.parse(r) : fb; } catch (_) { return fb; } },
    setJson: function (k, v) { try { global.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } }
  };

  function emit(topic, payload) {
    if (rt && rt.events) rt.events.emit(topic, payload);
  }

  function on(topic, fn) {
    return rt && rt.events ? rt.events.on(topic, fn) : function () {};
  }

  /* -------------------- Sessão Nexos & Fila Offline -------------------- */
  let session = Object.assign({
    missionId: "",
    operatorId: "",
    qra: "",
    unitCode: "",
    endpoint: "",
    token: ""
  }, store.getJson(SESSION_KEY, {}) || {});

  let outbox = Array.isArray(store.getJson(OUTBOX_KEY, [])) ? store.getJson(OUTBOX_KEY, []) : [];
  let wakeLockRef = null;
  let keepAwakeDesired = false;
  let lastDroneTelemetry = null;
  const capturedMediaFrames = [];

  function persistSession() {
    store.setJson(SESSION_KEY, session);
    emit("nexos:session_updated", getSession());
  }

  function persistOutbox() {
    if (outbox.length > MAX_OUTBOX) outbox = outbox.slice(outbox.length - MAX_OUTBOX);
    store.setJson(OUTBOX_KEY, outbox);
    emit("nexos:outbox_updated", { count: outbox.length });
  }

  function getSession() {
    return Object.assign({}, session);
  }

  function configureSession(partial) {
    if (!partial || typeof partial !== "object") return getSession();
    Object.keys(partial).forEach(function (k) {
      if (k in session && partial[k] !== undefined) session[k] = String(partial[k]);
    });
    persistSession();
    return getSession();
  }

  function isCriticalEventKind(kind, payload) {
    const k = String(kind || "").toUpperCase();
    const p = (payload && typeof payload === "object") ? String(payload.eventType || payload.kind || "").toUpperCase() : "";
    return k.indexOf("REAGRUPAR") >= 0 || k.indexOf("SOS") >= 0 || k.indexOf("EMERGENCY") >= 0 || k.indexOf("CONVERG") >= 0 ||
           p.indexOf("REAGRUPAR") >= 0 || p.indexOf("SOS") >= 0 || p.indexOf("CONVERG") >= 0;
  }

  function rehydrateAndDedupeOutbox() {
    const stored = store.getJson(OUTBOX_KEY, []);
    const merged = Array.isArray(stored) ? stored.concat(outbox) : outbox.slice();
    const byId = new Map();
    const latestPosByOp = new Map();
    for (let i = 0; i < merged.length; i++) {
      const it = merged[i];
      if (!it || !it.id) continue;
      const prev = byId.get(it.id);
      byId.set(it.id, prev ? Object.assign({}, prev, it, { _rfSent: Boolean(prev._rfSent || it._rfSent) }) : it);
    }
    const deduped = [];
    byId.forEach(function (it) {
      const k = String(it.kind || "").toLowerCase();
      if (k === "pos" || k === "gps_pos") {
        const opKey = String(it.operatorId || (it.payload && it.payload.uid) || "local");
        const prevPos = latestPosByOp.get(opKey);
        if (!prevPos || (Number(it.ts) || 0) >= (Number(prevPos.ts) || 0)) {
          latestPosByOp.set(opKey, it);
        }
      } else {
        deduped.push(it);
      }
    });
    latestPosByOp.forEach(function (posIt) { deduped.push(posIt); });
    deduped.sort(function (a, b) {
      const ca = a.priority === "critical" ? 0 : 1;
      const cb = b.priority === "critical" ? 0 : 1;
      if (ca !== cb) return ca - cb;
      return (Number(a.ts) || 0) - (Number(b.ts) || 0);
    });
    outbox = deduped.slice(-MAX_OUTBOX);
    return outbox;
  }

  function requestSwBackgroundSync(tag) {
    try {
      if (typeof navigator === "undefined" || !navigator.serviceWorker || typeof navigator.serviceWorker.ready !== "object") return;
      navigator.serviceWorker.ready.then(function (reg) {
        if (reg && reg.sync && typeof reg.sync.register === "function") {
          reg.sync.register(tag || "az-outbox-reconcile").catch(function () {});
        }
      }).catch(function () {});
    } catch (_) {}
  }

  function enqueueEvent(kind, payload) {
    const critical = isCriticalEventKind(kind, payload);
    const item = {
      id: "nx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      kind: String(kind || "telemetry"),
      priority: critical ? "critical" : "normal",
      missionId: session.missionId || "",
      operatorId: session.operatorId || "",
      ts: Date.now(),
      payload: payload || {}
    };
    outbox.push(item);
    persistOutbox();
    emit("nexos:event_enqueued", item);

    const isHidden = typeof document !== "undefined" && Boolean(document.hidden);
    const isOff = (typeof navigator !== "undefined" && navigator.onLine === false) || !session.endpoint;
    if ((critical || isHidden) && isOff && getRadioAprsAdapter()) {
      const rfImmediate = dispatchOutboxViaRadioAprsK1([item]);
      if (rfImmediate.sent > 0) {
        if (!session.endpoint) {
          outbox = outbox.filter(function (it) { return !it._rfSent; });
        }
        persistOutbox();
      }
    } else if (isOff && session.endpoint) {
      requestSwBackgroundSync("az-outbox-reconcile");
    }
    return item;
  }

  async function flushOutbox(customTransport) {
    if (outbox.length === 0) return { flushed: 0, remaining: 0 };
    const sender = typeof customTransport === "function"
      ? customTransport
      : (async function defaultHttpTransport(items) {
          if (!session.endpoint) throw new Error("Nexos endpoint not configured");
          const headers = { "Content-Type": "application/json" };
          if (session.token) headers["Authorization"] = "Bearer " + session.token;
          const res = await fetch(session.endpoint.replace(/\/+$/, "") + "/v1/telemetry/batch", {
            method: "POST",
            headers: headers,
            body: JSON.stringify({ session: getSession(), events: items })
          });
          if (!res.ok) throw new Error("HTTP " + res.status);
          return true;
        });

    const snapshot = outbox.slice();
    try {
      await sender(snapshot);
      outbox = [];
      persistOutbox();
      emit("nexos:outbox_flushed", { flushed: snapshot.length });
      return { flushed: snapshot.length, remaining: 0 };
    } catch (err) {
      if (typeof customTransport !== "function") {
        const rfRes = dispatchOutboxViaRadioAprsK1(snapshot);
        if (rfRes.sent > 0) {
          if (!session.endpoint) {
            outbox = outbox.filter(function (it) { return !it._rfSent; });
            persistOutbox();
          }
          emit("nexos:outbox_flushed_rf", { sent: rfRes.sent, transport: "radio-aprs-k1", remaining: outbox.length });
          return { flushed: session.endpoint ? 0 : rfRes.sent, flushedRf: rfRes.sent, remaining: outbox.length, transport: "radio-aprs-k1" };
        }
      }
      emit("nexos:sync_error", { error: String(err && err.message || err), remaining: outbox.length });
      return { flushed: 0, remaining: outbox.length, error: String(err && err.message || err) };
    }
  }

  function getRadioAprsAdapter() {
    if (global.AzMeshCodec && typeof global.AzMeshCodec.transmitPacket === "function") return global.AzMeshCodec;
    if (rt && rt.nexos && typeof rt.nexos.getAdapter === "function") return rt.nexos.getAdapter("radio-aprs-k1");
    return null;
  }

  function dispatchOutboxViaRadioAprsK1(items) {
    const codec = getRadioAprsAdapter();
    if (!codec || !Array.isArray(items) || items.length === 0) return { sent: 0 };
    let sent = 0;
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (!it || it._rfSent) continue;
      const p = it.payload || {};
      const lat = Number(p.lat != null ? p.lat : p.latitude);
      const lng = Number(p.lng != null ? p.lng : p.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
      const kindUpper = String(p.eventType || p.kind || it.kind || "POS").toUpperCase();
      const evType = kindUpper.indexOf("REAGRUPAR") >= 0 ? "REAGRUPAR" : (kindUpper.indexOf("FUTURO") >= 0 ? "PONTO_FUTURO" : "POS");
      codec.transmitPacket({
        eventType: evType,
        senderId: session.operatorId || p.uid || "LOCAL",
        qra: session.qra || p.qra || "OPR",
        colorId: p.colorId || "gold",
        lat: lat,
        lng: lng,
        speedKmh: p.speedKmh != null ? p.speedKmh : ((Number(p.speed) || 0) * 3.6),
        heading: Number(p.heading) || 0,
        ts: it.ts || Date.now(),
        ttl: typeof p.ttl === "number" ? p.ttl : 2
      }, { delayMs: sent * 260 });
      it._rfSent = true;
      sent++;
    }
    return { sent: sent };
  }

  /* -------------------- Hardware / Capacitor Bridge -------------------- */
  function isCapacitorNative() {
    return Boolean(global.Capacitor && (typeof global.Capacitor.isNativePlatform === "function" ? global.Capacitor.isNativePlatform() : global.Capacitor.isNative));
  }

  function getCapacitorPlugin(name) {
    if (!global.Capacitor || !global.Capacitor.Plugins) return null;
    return global.Capacitor.Plugins[name] || null;
  }

  async function vibrate(pattern) {
    const haptics = getCapacitorPlugin("Haptics");
    if (haptics && typeof haptics.vibrate === "function") {
      try { await haptics.vibrate({ duration: Array.isArray(pattern) ? pattern[0] : (Number(pattern) || 35) }); return true; } catch (_) {}
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try { navigator.vibrate(pattern || 35); return true; } catch (_) {}
    }
    return false;
  }

  async function keepAwake(enable) {
    keepAwakeDesired = Boolean(enable);
    const plugin = getCapacitorPlugin("KeepAwake");
    if (plugin) {
      try {
        if (enable && typeof plugin.keepAwake === "function") { await plugin.keepAwake(); return true; }
        if (!enable && typeof plugin.allowSleep === "function") { await plugin.allowSleep(); return true; }
      } catch (_) {}
    }
    if (typeof navigator !== "undefined" && navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
      try {
        if (enable && !wakeLockRef) {
          wakeLockRef = await navigator.wakeLock.request("screen");
          if (wakeLockRef && typeof wakeLockRef.addEventListener === "function") {
            try {
              wakeLockRef.addEventListener("release", function () { wakeLockRef = null; });
            } catch (_) {}
          }
          return true;
        }
        if (!enable && wakeLockRef) { await wakeLockRef.release(); wakeLockRef = null; return true; }
      } catch (_) {}
    }
    return false;
  }

  function getHybridLinkHealth() {
    const netOnline = typeof navigator === "undefined" ? true : (navigator.onLine !== false);
    const has4gEndpoint = netOnline && Boolean(session.endpoint);
    const radioAdapter = getRadioAprsAdapter();
    const radioReady = Boolean(radioAdapter);
    return {
      online: netOnline,
      has4gEndpoint: has4gEndpoint,
      radioReady: radioReady,
      offGrid: !netOnline,
      mode: has4gEndpoint ? (radioReady ? "hybrid-4g-rf" : "4g") : (radioReady ? "off-grid-rf" : "local-queue"),
      pendingOutbox: outbox.length,
      wakeLockHeld: Boolean(wakeLockRef)
    };
  }

  let _reconcileBusy = false;
  async function reconcileBackgroundState(reason) {
    if (_reconcileBusy) return { ok: true, busy: true, link: getHybridLinkHealth() };
    _reconcileBusy = true;
    try {
      const isHidden = typeof document !== "undefined" && Boolean(document.hidden);
      if (!isHidden && keepAwakeDesired && !wakeLockRef) {
        keepAwake(true).catch(function () {});
      }
      rehydrateAndDedupeOutbox();
      persistOutbox();
      const link = getHybridLinkHealth();
      let flushResult = { flushed: 0, remaining: outbox.length };
      if (outbox.length > 0) {
        if (link.online && session.endpoint) {
          flushResult = await flushOutbox();
        } else if (link.radioReady) {
          const rfRes = dispatchOutboxViaRadioAprsK1(outbox);
          if (!session.endpoint && rfRes.sent > 0) {
            outbox = outbox.filter(function (it) { return !it._rfSent; });
          }
          persistOutbox();
          flushResult = { flushed: session.endpoint ? 0 : rfRes.sent, flushedRf: rfRes.sent, remaining: outbox.length, transport: "radio-aprs-k1" };
        }
      }
      const report = {
        ok: true,
        reason: String(reason || "reconcile"),
        link: getHybridLinkHealth(),
        flushed: flushResult.flushed || 0,
        flushedRf: flushResult.flushedRf || 0,
        remaining: outbox.length,
        ts: Date.now()
      };
      emit("nexos:reconciled", report);
      return report;
    } finally {
      _reconcileBusy = false;
    }
  }

  function pumpBackgroundOutboxCycle(source) {
    if (outbox.length === 0) return;
    const isOff = typeof navigator !== "undefined" && navigator.onLine === false;
    if (isOff || !session.endpoint) {
      if (getRadioAprsAdapter()) {
        const rfRes = dispatchOutboxViaRadioAprsK1(outbox);
        if (!session.endpoint && rfRes.sent > 0) {
          outbox = outbox.filter(function (it) { return !it._rfSent; });
        }
        persistOutbox();
      }
      return;
    }
    persistOutbox();
    flushOutbox().catch(function () {});
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        reconcileBackgroundState("visibility_visible").catch(function () {});
      } else {
        pumpBackgroundOutboxCycle("visibility_hidden");
      }
    });
  }
  if (typeof global.addEventListener === "function") {
    global.addEventListener("online", function () {
      reconcileBackgroundState("network_online").catch(function () {});
    });
  }

  if (typeof global.setInterval === "function") {
    const _outboxDrainTimer = global.setInterval(function () {
      pumpBackgroundOutboxCycle("interval_15s");
    }, 15000);
    if (_outboxDrainTimer && typeof _outboxDrainTimer.unref === "function") {
      _outboxDrainTimer.unref();
    }
  }

  function attachNativeCapacitorGpsPlugin() {
    const geo = getCapacitorPlugin("Geolocation");
    if (!geo || typeof geo.watchPosition !== "function" || !rt || !rt.gps) return false;
    try {
      if (typeof rt.gps.setNativeWatchActive === "function") rt.gps.setNativeWatchActive(true);
      geo.watchPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }, function (pos, err) {
        if (err || !pos || !pos.coords) return;
        rt.gps.pushExternalFix(pos.coords, "capacitor-native");
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  /* -------------------- Lock-Screen QTH & Background GPS -------------------- */
  const LOCK_QTH_KEY = "az_lock_qth_enabled_v1";
  const SIM_LAST_KEY = "az_sim_last_completed_v1";
  let lockQthEnabled = false;
  try { lockQthEnabled = global.localStorage.getItem(LOCK_QTH_KEY) === "1"; } catch (_) {}

  let lastLockQth = {
    street: "Sincronizando endereço...",
    suburb: "Patrulhamento ativo",
    unit: "",
    acc: "",
    confidence: "fallback",
    updatedAt: 0
  };

  function normalizeLockQthPayload(raw) {
    const v = raw && raw.value && typeof raw.value === "object" ? raw.value : (raw || {});
    const unitEl = typeof document !== "undefined" ? document.getElementById("hudLocationCiaBpmBadge") : null;
    const accEl = typeof document !== "undefined" ? document.getElementById("hudGpsAccuracy") : null;
    const domSubEl = typeof document !== "undefined" ? document.getElementById("hudCurrentSuburb") : null;
    const domSubClean = domSubEl && domSubEl.textContent ? domSubEl.textContent.replace(/^Bairro:\s*/i, "").split("•")[0].trim() : "";
    const rawStreet = String(v.fullAddress || v.street || lastLockQth.street || "Sincronizando QTH...").replace(/^QTH:\s*/i, "").trim();
    const rawSuburb = String(v.suburb || domSubClean || v.city || lastLockQth.suburb || "").replace(/^Bairro:\s*/i, "").split("•")[0].trim();
    const rawAccVal = v.acc !== undefined && v.acc !== null && String(v.acc).trim() !== ""
      ? String(v.acc).trim()
      : (accEl && accEl.textContent ? accEl.textContent.replace(/^Precisão:\s*/i, "").trim() : "");
    const accText = /^\d+(?:\.\d+)?$/.test(rawAccVal)
      ? ("GPS ±" + Math.round(Number(rawAccVal)) + "m")
      : rawAccVal;
    return {
      street: rawStreet || "Sincronizando QTH...",
      suburb: rawSuburb,
      unit: String(v.unit || (unitEl ? unitEl.textContent : "") || ""),
      acc: String(accText || ""),
      confidence: String((raw && raw.confidence) || v.numberKind || "fallback"),
      updatedAt: Date.now()
    };
  }

  function syncLockDialogDom(qth) {
    if (typeof document === "undefined") return;
    const suburbEl = document.getElementById("azLockQthSuburbVal");
    const streetEl = document.getElementById("azLockQthStreetVal");
    const metaEl = document.getElementById("azLockQthMetaVal");
    const statusEl = document.getElementById("azLockQthServiceBadge");
    if (suburbEl) {
      const subClean = qth.suburb ? String(qth.suburb).replace(/^Bairro:\s*/i, "").trim() : "";
      suburbEl.textContent = subClean || "Em sincronizacao";
    }
    if (streetEl) streetEl.textContent = String(qth.street || "").replace(/^QTH:\s*/i, "").trim();
    if (metaEl) metaEl.textContent = [qth.unit, qth.acc].filter(Boolean).join(" • ") || "Aguardando coordenadas GPS";
    if (statusEl) {
      statusEl.textContent = lockQthEnabled ? "TELA BLOQUEADA ATIVA" : "MODO VISOR LOCAL";
      statusEl.classList.toggle("is-active", lockQthEnabled);
    }
  }

  async function updateLockScreenQth(raw) {
    lastLockQth = normalizeLockQthPayload(raw);
    syncLockDialogDom(lastLockQth);
    if (!lockQthEnabled) return { ok: true, localOnly: true, payload: lastLockQth };
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.updateLockScreenQth === "function") {
      try {
        await plugin.updateLockScreenQth({
          street: lastLockQth.street,
          suburb: lastLockQth.suburb,
          unit: lastLockQth.unit,
          acc: lastLockQth.acc,
          confidence: lastLockQth.confidence
        });
        return { ok: true, native: true, payload: lastLockQth };
      } catch (_) {}
    }
    return { ok: true, localOnly: true, payload: lastLockQth };
  }

  async function startQthService(raw, opts) {
    lockQthEnabled = true;
    try { global.localStorage.setItem(LOCK_QTH_KEY, "1"); } catch (_) {}
    if (raw) lastLockQth = normalizeLockQthPayload(raw);
    syncLockDialogDom(lastLockQth);
    if (opts && opts.keepScreenOn) {
      await keepAwake(true);
    } else {
      // QTH na Tela Bloqueada precisa permitir que o aparelho bloqueie a tela normalmente
      await keepAwake(false);
    }
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.startQthService === "function") {
      try {
        await plugin.startQthService({
          street: lastLockQth.street,
          suburb: lastLockQth.suburb,
          unit: lastLockQth.unit,
          acc: lastLockQth.acc
        });
        return { ok: true, native: true };
      } catch (_) {}
    }
    return { ok: true, native: false };
  }

  async function stopQthService() {
    lockQthEnabled = false;
    try { global.localStorage.setItem(LOCK_QTH_KEY, "0"); } catch (_) {}
    syncLockDialogDom(lastLockQth);
    await keepAwake(false);
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.stopQthService === "function") {
      try { await plugin.stopQthService(); return { ok: true, native: true }; } catch (_) {}
    }
    return { ok: true, native: false };
  }

  /* -------------------- Tela 100%, Bloqueio Notificacoes & Rota Nativa -------------------- */
  const IMMERSIVE_PREF_KEY = "az_immersive_fullscreen_v1";
  const BLOCK_NOTIFS_PREF_KEY = "az_block_ext_notifs_v1";
  const NAV_APP_MODE_KEY = "az_nav_app_mode_v1";

  function isIosDevice() {
    try {
      const ua = (global.navigator && global.navigator.userAgent) || "";
      return /\b(iPad|iPhone|iPod)\b/i.test(ua) || (ua.includes("Mac") && typeof global.document !== "undefined" && "ontouchend" in global.document);
    } catch (_) {
      return false;
    }
  }

  function isAndroidDevice() {
    try {
      const ua = (global.navigator && global.navigator.userAgent) || "";
      return /Android/i.test(ua);
    } catch (_) {
      return false;
    }
  }

  function getImmersiveFullscreenPref() {
    try { return global.localStorage.getItem(IMMERSIVE_PREF_KEY) !== "0"; } catch (_) { return true; }
  }

  function getBlockExternalNotificationsPref() {
    try { return global.localStorage.getItem(BLOCK_NOTIFS_PREF_KEY) === "1"; } catch (_) { return false; }
  }

  function getPreferredAndroidNavMode() {
    try {
      const v = global.localStorage.getItem(NAV_APP_MODE_KEY);
      return v === "geo" ? "geo" : "gmaps";
    } catch (_) {
      return "gmaps";
    }
  }

  async function setImmersiveFullscreen(enabled) {
    const on = Boolean(enabled);
    try { global.localStorage.setItem(IMMERSIVE_PREF_KEY, on ? "1" : "0"); } catch (_) {}
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.setImmersiveFullscreen === "function") {
      try {
        const r = await plugin.setImmersiveFullscreen({ enabled: on });
        return Object.assign({ ok: true, native: true, enabled: on }, r || {});
      } catch (_) {}
    }
    return { ok: true, native: false, enabled: on };
  }

  async function setExternalNotificationsBlocked(enabled, opts) {
    const on = Boolean(enabled);
    const openSettingsIfNeeded = !(opts && opts.openSettingsIfNeeded === false);
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.setExternalNotificationsBlocked === "function") {
      try {
        const res = await plugin.setExternalNotificationsBlocked({
          enabled: on,
          openSettingsIfNeeded: openSettingsIfNeeded
        });
        if (res && res.ok) {
          try { global.localStorage.setItem(BLOCK_NOTIFS_PREF_KEY, on ? "1" : "0"); } catch (_) {}
        } else if (!on) {
          try { global.localStorage.setItem(BLOCK_NOTIFS_PREF_KEY, "0"); } catch (_) {}
        }
        return Object.assign({ native: true }, res || {});
      } catch (e) {
        return { ok: false, native: true, error: e && e.message };
      }
    }
    try { global.localStorage.setItem(BLOCK_NOTIFS_PREF_KEY, on ? "1" : "0"); } catch (_) {}
    return { ok: true, native: false, active: on, webOnly: true };
  }

  async function getSystemUiStatus() {
    const plugin = getCapacitorPlugin("AzimuteNative");
    const fallback = {
      ok: true,
      native: false,
      immersiveFullscreen: getImmersiveFullscreenPref(),
      blockExternalNotifications: getBlockExternalNotificationsPref(),
      policyGranted: false
    };
    if (plugin && typeof plugin.getStatus === "function") {
      try {
        const res = await plugin.getStatus();
        return Object.assign(fallback, res || {}, { native: true });
      } catch (_) {}
    }
    return fallback;
  }

  function buildExternalNavigationUrl(lat, lon, label, opts) {
    const latN = Number(lat);
    const lonN = Number(lon);
    if (!Number.isFinite(latN) || !Number.isFinite(lonN)) return "https://www.google.com/maps";
    const coords = latN.toFixed(6) + "," + lonN.toFixed(6);
    const safeLabel = encodeURIComponent(String(label || "Hospital de Referencia").trim());
    if (isIosDevice()) {
      return "maps://?daddr=" + coords + "&dirflg=d";
    }
    if (isAndroidDevice() || isCapacitorNative()) {
      const mode = (opts && opts.mode) || getPreferredAndroidNavMode();
      if (mode === "geo") {
        return "geo:" + coords + "?q=" + coords + "(" + safeLabel + ")";
      }
      return "google.navigation:q=" + coords;
    }
    return "https://www.google.com/maps/dir/?api=1&destination=" + coords + "&travelmode=driving";
  }

  async function openExternalNavigation(lat, lon, label, opts) {
    const latN = Number(lat);
    const lonN = Number(lon);
    if (!Number.isFinite(latN) || !Number.isFinite(lonN)) return { ok: false };
    const mode = (opts && opts.mode) || getPreferredAndroidNavMode();
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.openExternalNavigation === "function") {
      try {
        const res = await plugin.openExternalNavigation({
          lat: latN,
          lon: lonN,
          label: String(label || "Hospital de Referencia"),
          mode: mode
        });
        if (res && res.ok) return Object.assign({ native: true }, res);
      } catch (_) {}
    }
    const primaryUrl = buildExternalNavigationUrl(latN, lonN, label, { mode });
    try {
      if (isIosDevice() || primaryUrl.startsWith("geo:") || primaryUrl.startsWith("google.navigation:")) {
        if (typeof global.location !== "undefined") {
          global.location.href = primaryUrl;
          return { ok: true, url: primaryUrl };
        }
      }
      if (typeof global.open === "function") {
        global.open(primaryUrl, "_blank", "noopener,noreferrer");
        return { ok: true, url: primaryUrl };
      }
    } catch (_) {}
    const webUrl = "https://www.google.com/maps/dir/?api=1&destination=" + latN.toFixed(6) + "," + lonN.toFixed(6) + "&travelmode=driving";
    try {
      if (typeof global.open === "function") global.open(webUrl, "_blank", "noopener,noreferrer");
    } catch (_) {}
    return { ok: true, url: webUrl };
  }

  async function callAprsNative(method, args) {
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (!plugin || typeof plugin[method] !== "function") {
      return { ok: false, reason: "aprs_native_unavailable" };
    }
    try {
      return await plugin[method](args || {});
    } catch (err) {
      return { ok: false, reason: String(err && err.message ? err.message : err) };
    }
  }

  function onAprsPacket(callback) {
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (!plugin || typeof plugin.addListener !== "function" || typeof callback !== "function") {
      return function () {};
    }
    const handle = plugin.addListener("aprsPacketReceived", callback);
    return function () {
      try {
        if (handle && typeof handle.remove === "function") handle.remove();
      } catch (_) {}
    };
  }

  global.azBuildExternalNavUrl = buildExternalNavigationUrl;

  async function openNavigation(lat, lng, app, label) {
    const latN = Number(lat);
    const lngN = Number(lng);
    if (!Number.isFinite(latN) || !Number.isFinite(lngN)) return { ok: false };
    const appKey = String(app || "gmaps").toLowerCase().trim();
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.openNavigation === "function") {
      try {
        const res = await plugin.openNavigation({
          lat: latN,
          lng: lngN,
          app: appKey,
          label: String(label || "Destino")
        });
        if (res && res.ok) return Object.assign({ native: true }, res);
      } catch (_) {}
    }
    const coords = latN.toFixed(6) + "," + lngN.toFixed(6);
    const fallbackUrl = appKey === "waze"
      ? "https://waze.com/ul?ll=" + coords + "&navigate=yes"
      : "https://www.google.com/maps/dir/?api=1&destination=" + coords + "&travelmode=driving";
    try {
      if (typeof global.open === "function") {
        global.open(fallbackUrl, "_blank", "noopener,noreferrer");
        return { ok: true, url: fallbackUrl };
      }
    } catch (_) {}
    return { ok: false, url: fallbackUrl };
  }

  async function openStreetView(lat, lng) {
    const latN = Number(lat);
    const lngN = Number(lng);
    if (!Number.isFinite(latN) || !Number.isFinite(lngN)) return { ok: false };
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.openStreetView === "function") {
      try {
        const res = await plugin.openStreetView({ lat: latN, lng: lngN });
        if (res && res.ok) return Object.assign({ native: true }, res);
      } catch (_) {}
    }
    const coords = latN.toFixed(6) + "," + lngN.toFixed(6);
    const fallbackUrl = "https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=" + coords;
    try {
      if (typeof global.open === "function") {
        global.open(fallbackUrl, "_blank", "noopener,noreferrer");
        return { ok: true, url: fallbackUrl };
      }
    } catch (_) {}
    return { ok: false, url: fallbackUrl };
  }

  function buildTargetNavUrl(targetApp, lat, lon, label) {
    const latN = Number(lat);
    const lonN = Number(lon);
    if (!Number.isFinite(latN) || !Number.isFinite(lonN)) return "";
    const coords = latN.toFixed(6) + "," + lonN.toFixed(6);
    const appKey = String(targetApp || "google_maps").toLowerCase().trim();
    if (appKey === "waze") {
      return "https://waze.com/ul?ll=" + coords + "&navigate=yes";
    }
    if (appKey === "apple_maps") {
      return "maps://?daddr=" + coords + "&dirflg=d";
    }
    if (appKey === "google_maps") {
      if (isIosDevice()) {
        // Universal HTTPS abre Google Maps se instalado no iOS ou oferece fallback limpo no Safari sem erro de scheme invalido
        return "https://www.google.com/maps/dir/?api=1&destination=" + coords + "&travelmode=driving";
      }
      return buildExternalNavigationUrl(latN, lonN, label);
    }
    return buildExternalNavigationUrl(latN, lonN, label);
  }

  async function openNavigationTarget(targetApp, dest) {
    const cfg = dest && typeof dest === "object" ? dest : {};
    const latN = Number(cfg.lat);
    const lonN = Number(cfg.lon);
    const label = String(cfg.label || cfg.nome || cfg.destName || "Destino Missao").trim();
    const appKey = String(targetApp || "google_maps").toLowerCase().trim();
    if (!Number.isFinite(latN) || !Number.isFinite(lonN)) return { ok: false, error: "Coordenadas invalidas" };

    if (appKey === "mapa") {
      if (typeof global.showView === "function") try { global.showView("gps"); } catch (_) {}
      if (typeof global.azimuteRouteToMission === "function") {
        await global.azimuteRouteToMission(latN, lonN, label, false);
        return { ok: true, target: "mapa" };
      }
      if (typeof global.azimuteGeoRouteTo === "function") {
        await global.azimuteGeoRouteTo(latN, lonN, label, false);
        return { ok: true, target: "mapa" };
      }
      return { ok: false, error: "Mapa indisponivel" };
    }

    if (appKey === "azimute") {
      if (global.AzDeslocamento && typeof global.AzDeslocamento.planTrip === "function") {
        await global.AzDeslocamento.planTrip({ origin: cfg.origin || "gps", dest: label, destCoords: { lat: latN, lon: lonN } });
        if (typeof global.AzDeslocamento.startActiveTrip === "function") {
          await global.AzDeslocamento.startActiveTrip(0);
        }
      } else if (typeof global.azimuteRouteToMission === "function") {
        await global.azimuteRouteToMission(latN, lonN, label, true);
      }
      return { ok: true, target: "azimute" };
    }

    if (appKey === "google_maps" && isAndroidDevice() && isCapacitorNative()) {
      return openExternalNavigation(latN, lonN, label);
    }

    const navUrl = buildTargetNavUrl(appKey, latN, lonN, label);
    if (!navUrl) return { ok: false };
    try {
      if (navUrl.startsWith("maps://") || navUrl.startsWith("geo:") || navUrl.startsWith("google.navigation:")) {
        if (typeof global.location !== "undefined") global.location.href = navUrl;
      } else if (typeof global.open === "function") {
        global.open(navUrl, "_blank", "noopener,noreferrer");
      }
    } catch (_) {}
    return { ok: true, target: appKey, url: navUrl };
  }

  global.azOpenNavigationTarget = openNavigationTarget;

  async function probeExternalUrl(url) {
    const raw = String(url || "").trim();
    if (!/^https?:\/\//i.test(raw)) return { ok: false, blocked: false };
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.probeExternalUrl === "function") {
      try {
        const res = await plugin.probeExternalUrl({ url: raw });
        if (res) return res;
      } catch (_) {}
    }
    return { ok: false, blocked: false, webOnly: true };
  }

  async function openExternalUrl(url, opts) {
    const raw = String(url || "").trim();
    if (!/^https?:\/\//i.test(raw)) return { ok: false };
    const cfg = opts || {};
    saveSessionResumeSnapshot();
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.openExternalUrl === "function") {
      try {
        const res = await plugin.openExternalUrl({
          url: raw,
          useCustomTab: cfg.useCustomTab !== false
        });
        if (res && res.ok) return res;
      } catch (_) {}
    }
    try {
      const opener = global.__azNativeWindowOpen || global.open;
      if (typeof opener === "function") opener.call(global, raw, "_blank", "noopener,noreferrer");
      return { ok: true, webOnly: true };
    } catch (_) {
      return { ok: false };
    }
  }

  function saveSessionResumeSnapshot() {
    try {
      if (!global.sessionStorage) return;
      const snap = {
        viewId: global.azimuteCurrentViewId || "home",
        ts: Date.now()
      };
      global.sessionStorage.setItem("az_session_resume_v1", JSON.stringify(snap));
    } catch (_) {}
  }

  async function launchNativeApp(opts) {
    const cfg = opts || {};
    const appId = String(cfg.appId || "").trim().toLowerCase();
    const packageName = String(cfg.packageName || (appId === "qapp" ? "br.gov.mg.policiamilitar.qapp2" : "")).trim();
    const fallbackUrl = String(cfg.fallbackUrl || "").trim();
    const copyText = cfg.copyText != null ? String(cfg.copyText).trim() : "";
    saveSessionResumeSnapshot();

    if (copyText && typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      try { await navigator.clipboard.writeText(copyText); } catch (_) {}
    }

    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.launchNativeApp === "function") {
      try {
        const res = await plugin.launchNativeApp({
          appId: appId,
          packageName: packageName,
          fallbackUrl: fallbackUrl,
          copyText: copyText
        });
        if (res && res.ok) return res;
        return res || { ok: false, launched: false, reason: "app_not_installed", appId: appId, packageName: packageName };
      } catch (_) {}
    }

    if (fallbackUrl && /^https?:\/\//i.test(fallbackUrl)) {
      const ext = await openExternalUrl(fallbackUrl, { useCustomTab: true });
      return Object.assign({ launched: Boolean(ext && ext.ok), mode: "web_fallback", appId: appId, packageName: packageName }, ext);
    }

    return {
      ok: false,
      launched: false,
      webOnly: true,
      appId: appId,
      packageName: packageName,
      reason: "native_app_only"
    };
  }

  global.azLaunchNativeAppShortcut = async function (opts) {
    const cfg = opts || {};
    const label = String(cfg.label || cfg.appId || "Aplicativo").trim();
    const res = await launchNativeApp(cfg);
    if (res && res.ok) return res;
    if (typeof global.showToast === "function") {
      if (res && res.webOnly) {
        global.showToast("Abertura direta (" + label + ") disponivel no APK Android instalado.");
      } else {
        global.showToast(label + " (" + (cfg.packageName || cfg.appId || "") + ") nao encontrado neste aparelho.");
      }
    }
    return res;
  };

  /* -------------------- Overlay Nativo sobre DJI Pilot 2 -------------------- */
  let pilotOverlayActive = false;
  let lastOverlayPosSentMs = 0;

  async function startPilotOverlay(opts) {
    const cfg = opts || {};
    const tac = global.AzTac && global.AzTac.tac ? global.AzTac.tac : {};
    const roomCode = String(cfg.roomCode || tac.roomCode || "").trim().toUpperCase();
    if (!roomCode) {
      return { ok: false, error: "Conecte-se a uma sala tática primeiro." };
    }
    const uid = String(cfg.uid || tac.myId || "local_op");
    const gps = (tac.myPos && Number.isFinite(tac.myPos.lat)) ? tac.myPos : (rt && rt.gps && rt.gps.getLastFix ? rt.gps.getLastFix() : null);
    const lat = Number.isFinite(Number(cfg.lat)) ? Number(cfg.lat) : (gps ? Number(gps.lat) : NaN);
    const lng = Number.isFinite(Number(cfg.lng)) ? Number(cfg.lng) : (gps ? Number(gps.lng) : NaN);

    const recentPins = Array.isArray(cfg.pins) ? cfg.pins : (tac.pins || []).filter(function (p) {
      return p && !p.isGhost && Number.isFinite(p.lat) && Number.isFinite(p.lng);
    }).slice(-4).map(function (p) {
      return {
        id: String(p.id || ""),
        label: String(p.rawTitle || p.label || "PIN").slice(0, 16),
        lat: Number(p.lat),
        lng: Number(p.lng),
        sender: ""
      };
    });

    if (typeof global.azSetMapQualityMode === "function") {
      try { global.azSetMapQualityMode("eco"); } catch (_) {}
    }

    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.startPilotOverlay === "function") {
      try {
        const bCfg = (global.AzTac && typeof global.AzTac.getBrokerConfig === "function") ? global.AzTac.getBrokerConfig() : {};
        const secretKey = (global.AzTac && typeof global.AzTac.getRoomSecretKey === "function") ? global.AzTac.getRoomSecretKey() : roomCode;
        const payload = {
          roomCode: roomCode,
          secretKey: secretKey || roomCode,
          uid: uid,
          qra: String(cfg.qra || tac.myQra || "OPERADOR"),
          brokerHost: String(bCfg.tlsHost || "gff110ff.aka.us-east-1.emqxsl.com"),
          brokerPort: Number(bCfg.tlsPort || 8883),
          brokerUser: String(bCfg.username || "azimute_op"),
          brokerPass: String(bCfg.password || "BLACKLIST1"),
          tenantPrefix: String(bCfg.tenantPrefix || "azimute/v3"),
          initialPinsJson: JSON.stringify(recentPins)
        };
        if (Number.isFinite(lat) && Number.isFinite(lng)) {
          payload.lat = lat;
          payload.lng = lng;
        }
        await plugin.startPilotOverlay(payload);
        pilotOverlayActive = true;
        return { ok: true, native: true, roomCode: roomCode, pinsCount: recentPins.length };
      } catch (err) {
        return { ok: false, native: true, error: err && err.message ? err.message : "Permissão de sobreposição negada." };
      }
    }
    pilotOverlayActive = true;
    return { ok: true, native: false, roomCode: roomCode, pinsCount: recentPins.length };
  }

  async function updatePilotOverlayPosition(lat, lng) {
    if (!pilotOverlayActive || !Number.isFinite(lat) || !Number.isFinite(lng)) return false;
    const now = Date.now();
    if (now - lastOverlayPosSentMs < 3500) return false;
    lastOverlayPosSentMs = now;
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.updatePilotOverlayPosition === "function") {
      try { await plugin.updatePilotOverlayPosition({ lat: lat, lng: lng }); return true; } catch (_) {}
    }
    return false;
  }

  async function stopPilotOverlay() {
    pilotOverlayActive = false;
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.stopPilotOverlay === "function") {
      try { await plugin.stopPilotOverlay(); return { ok: true, native: true }; } catch (_) {}
    }
    return { ok: true, native: false };
  }

  let _lastOverlayStateSig = "";
  async function setOverlaySessionState(opts) {
    const cfg = opts || {};
    const active = Boolean(cfg.active && cfg.roomCode);
    const bCfg = (global.AzTac && typeof global.AzTac.getBrokerConfig === "function") ? global.AzTac.getBrokerConfig() : {};
    const secretKey = (global.AzTac && typeof global.AzTac.getRoomSecretKey === "function") ? global.AzTac.getRoomSecretKey() : String(cfg.roomCode || "");
    const sig = active
      ? `${cfg.roomCode}|${cfg.uid || ""}|${cfg.qra || ""}|${cfg.colorId || ""}|${cfg.status || ""}|${cfg.shape || ""}|${cfg.crewRole || ""}|${cfg.subroomId || ""}|${Boolean(cfg.emergency)}|${bCfg.tlsHost || ""}|${bCfg.username || ""}|${bCfg.tenantPrefix || ""}`
      : "off";
    if (sig === _lastOverlayStateSig) return;
    _lastOverlayStateSig = sig;
    const plugin = getCapacitorPlugin("AzimuteNative");
    if (plugin && typeof plugin.setOverlaySessionState === "function") {
      try {
        await plugin.setOverlaySessionState({
          active: active,
          roomCode: String(cfg.roomCode || ""),
          secretKey: secretKey,
          uid: String(cfg.uid || ""),
          qra: String(cfg.qra || ""),
          colorId: String(cfg.colorId || "ouro"),
          status: String(cfg.status || "EM PATRULHA"),
          shape: String(cfg.shape || "triangulo"),
          crewRole: String(cfg.crewRole || ""),
          subroomId: String(cfg.subroomId || "geral"),
          subroomName: String(cfg.subroomName || "GERAL"),
          emergency: Boolean(cfg.emergency),
          brokerHost: String(bCfg.tlsHost || "gff110ff.aka.us-east-1.emqxsl.com"),
          brokerPort: Number(bCfg.tlsPort || 8883),
          brokerUser: String(bCfg.username || "azimute_op"),
          brokerPass: String(bCfg.password || "BLACKLIST1"),
          tenantPrefix: String(bCfg.tenantPrefix || "azimute/v3"),
          lat: Number.isFinite(Number(cfg.lat)) ? Number(cfg.lat) : undefined,
          lng: Number.isFinite(Number(cfg.lng)) ? Number(cfg.lng) : undefined
        });
      } catch (_) {}
    }
  }

  function flushPendingSimLog() {
    if (!rt || !rt.events) return null;
    try {
      const raw = global.localStorage.getItem(SIM_LAST_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.id || parsed._consumed) return null;
      parsed._consumed = true;
      global.localStorage.setItem(SIM_LAST_KEY, JSON.stringify(parsed));
      rt.events.emit("sim:session_completed", parsed);
      return parsed;
    } catch (_) {
      return null;
    }
  }

  /* -------------------- Barramento DJI / RPAS para Nexos e MSDK -------------------- */
  function normalizeDroneTelemetry(raw) {
    if (!raw || typeof raw !== "object") return null;
    const lat = Number(raw.lat ?? raw.latitude ?? raw.GpsLatitude);
    const lng = Number(raw.lng ?? raw.lon ?? raw.longitude ?? raw.GpsLongitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const relAlt = raw.relAlt ?? raw.relativeAltitude ?? raw.RelativeAltitude ?? raw.height;
    const absAlt = raw.absAlt ?? raw.absoluteAltitude ?? raw.AbsoluteAltitude ?? raw.elevation;
    const yaw = raw.gimbalYaw ?? raw.gimbal_yaw ?? raw.GimbalYawDegree ?? raw.yaw ?? raw.attitude_head ?? 0;
    const pitch = raw.gimbalPitch ?? raw.gimbal_pitch ?? raw.GimbalPitchDegree ?? -45;
    const lrfLat = raw.lrfTarget?.lat ?? raw.lrfLat ?? raw.LRFTargetLat ?? raw.lrf?.lat;
    const lrfLng = raw.lrfTarget?.lng ?? raw.lrfTarget?.lon ?? raw.lrfLng ?? raw.LRFTargetLon ?? raw.lrf?.lng ?? raw.lrf?.lon;
    const lrfDistM = raw.lrfTarget?.distanceM ?? raw.lrfTarget?.distance ?? raw.lrfDistM ?? raw.LRFTargetDistance ?? raw.lrf?.distance;
    return {
      model: raw.model || "DJI Mavic 3 Enterprise",
      source: raw.source || "telemetry",
      cameraType: raw.cameraType || (raw.isThermal ? "InfraredCamera" : "VisibleCamera"),
      isThermal: Boolean(raw.isThermal || String(raw.cameraType || "").toLowerCase().includes("infrared")),
      lat: lat,
      lng: lng,
      relAltM: Number.isFinite(Number(relAlt)) ? Number(relAlt) : null,
      absAltM: Number.isFinite(Number(absAlt)) ? Number(absAlt) : null,
      gimbalYawDeg: Number.isFinite(Number(yaw)) ? Number(yaw) : 0,
      gimbalPitchDeg: Number.isFinite(Number(pitch)) ? Number(pitch) : -45,
      flightYawDeg: Number.isFinite(Number(raw.flightYaw ?? raw.FlightYawDegree ?? raw.attitude_head)) ? Number(raw.flightYaw ?? raw.FlightYawDegree ?? raw.attitude_head) : Number(yaw) || 0,
      batteryPct: Number.isFinite(Number(raw.batteryPct ?? raw.battery?.capacity_percent)) ? Number(raw.batteryPct ?? raw.battery?.capacity_percent) : null,
      lrfTarget: (Number.isFinite(Number(lrfLat)) && Number.isFinite(Number(lrfLng))) ? {
        lat: Number(lrfLat),
        lng: Number(lrfLng),
        distanceM: Number.isFinite(Number(lrfDistM)) ? Number(lrfDistM) : null
      } : null,
      ts: Date.now()
    };
  }

  const droneBus = {
    pushTelemetry: function (rawTelemetry) {
      const tel = normalizeDroneTelemetry(rawTelemetry);
      if (!tel) return null;
      lastDroneTelemetry = tel;
      emit("drone:telemetry", tel);
      return tel;
    },
    getLastTelemetry: function () {
      return lastDroneTelemetry ? Object.assign({}, lastDroneTelemetry) : null;
    },
    pushMediaFrame: function (frameObj) {
      if (!frameObj || typeof frameObj !== "object") return null;
      const entry = Object.assign({ id: "m3e_" + Date.now(), ts: Date.now() }, frameObj);
      if (entry.telemetry) {
        const norm = normalizeDroneTelemetry(entry.telemetry);
        if (norm) {
          lastDroneTelemetry = norm;
          entry.telemetry = norm;
        }
      }
      capturedMediaFrames.unshift(entry);
      if (capturedMediaFrames.length > 30) capturedMediaFrames.length = 30;
      enqueueEvent("drone_media", {
        id: entry.id,
        filename: entry.filename || "",
        cameraType: entry.cameraType || "VisibleCamera",
        telemetry: entry.telemetry || null
      });
      emit("drone:frame", entry);
      return entry;
    },
    getMediaFeed: function () {
      return capturedMediaFrames.slice();
    }
  };

  async function speakNativeTts(text, opts) {
    const clean = String(text || "").replace(/!+/g, ".").replace(/\.{2,}/g, ".").trim();
    if (!clean) return { ok: false, native: false };
    const cfg = opts || {};
    const rate = Number(cfg.rate) || 1.02;
    const pitch = Number(cfg.pitch) || 0.84;

    const azNative = getCapacitorPlugin("AzimuteNative");
    if (azNative && typeof azNative.speakTts === "function") {
      try {
        emit("nexos:voice_state", { active: true, engine: "android_native_tts" });
        const res = await azNative.speakTts({ text: clean, rate: rate, pitch: pitch });
        emit("nexos:voice_state", { active: false, engine: "android_native_tts" });
        if (res && res.ok) return { ok: true, native: true };
      } catch (_) {
        emit("nexos:voice_state", { active: false, engine: "android_native_tts" });
      }
    }

    const tts = getCapacitorPlugin("TextToSpeech");
    if (tts && typeof tts.speak === "function") {
      try {
        emit("nexos:voice_state", { active: true, engine: "capacitor_tts" });
        await tts.speak({ text: clean, lang: cfg.lang || "pt-BR", rate: rate, pitch: pitch, category: "playback" });
        emit("nexos:voice_state", { active: false, engine: "capacitor_tts" });
        return { ok: true, native: true };
      } catch (_) {
        emit("nexos:voice_state", { active: false, engine: "capacitor_tts" });
      }
    }
    return { ok: false, native: false };
  }

  async function stopNativeTts() {
    const azNative = getCapacitorPlugin("AzimuteNative");
    if (azNative && typeof azNative.stopTts === "function") {
      try { await azNative.stopTts(); } catch (_) {}
    }
    const tts = getCapacitorPlugin("TextToSpeech");
    if (tts && typeof tts.stop === "function") {
      try { await tts.stop(); } catch (_) {}
    }
    emit("nexos:voice_state", { active: false, engine: "capacitor_tts" });
    return { ok: true };
  }

  const nexosApi = {
    version: "3.0.0",
    session: {
      get: getSession,
      configure: configureSession
    },
    sync: {
      enqueue: enqueueEvent,
      getOutbox: function () { return outbox.slice(); },
      clearOutbox: function () { outbox = []; persistOutbox(); },
      flush: flushOutbox,
      flushRadioFallback: function () { return dispatchOutboxViaRadioAprsK1(outbox); },
      reconcile: reconcileBackgroundState,
      getLinkHealth: getHybridLinkHealth
    },
    radioBridge: {
      transportId: "radio-aprs-k1",
      isAvailable: function () { return Boolean(getRadioAprsAdapter()); },
      sendCompact: function (pkt, opts) {
        const c = getRadioAprsAdapter();
        return c ? c.transmitPacket(pkt, opts) : { ok: false, reason: "adapter_missing" };
      }
    },
    native: {
      isCapacitor: isCapacitorNative,
      getPlugin: getCapacitorPlugin,
      vibrate: vibrate,
      keepAwake: keepAwake,
      speakTts: speakNativeTts,
      stopTts: stopNativeTts,
      attachNativeGps: attachNativeCapacitorGpsPlugin,
      startQthService: startQthService,
      stopQthService: stopQthService,
      updateLockScreenQth: updateLockScreenQth,
      isLockQthEnabled: function () { return lockQthEnabled; },
      getLastLockQth: function () { return Object.assign({}, lastLockQth); },
      flushPendingSimLog: flushPendingSimLog,
      startPilotOverlay: startPilotOverlay,
      updatePilotOverlayPosition: updatePilotOverlayPosition,
      stopPilotOverlay: stopPilotOverlay,
      setOverlaySessionState: setOverlaySessionState,
      isPilotOverlayActive: function () { return pilotOverlayActive; },
      setImmersiveFullscreen: setImmersiveFullscreen,
      getImmersiveFullscreenPref: getImmersiveFullscreenPref,
      setExternalNotificationsBlocked: setExternalNotificationsBlocked,
      getBlockExternalNotificationsPref: getBlockExternalNotificationsPref,
      getSystemUiStatus: getSystemUiStatus,
      buildExternalNavigationUrl: buildExternalNavigationUrl,
      openExternalNavigation: openExternalNavigation,
      openNavigation: openNavigation,
      openStreetView: openStreetView,
      startAprsK1: function () { return callAprsNative("startAprsK1"); },
      stopAprsK1: function () { return callAprsNative("stopAprsK1"); },
      startAprsBgK1: function () { return callAprsNative("startAprsBgK1"); },
      stopAprsBgK1: function () { return callAprsNative("stopAprsBgK1"); },
      sendAprsPacket: function (opts) { return callAprsNative("sendAprsPacket", opts); },
      testAprsTone: function (opts) { return callAprsNative("testAprsTone", opts); },
      getAprsStatus: function () { return callAprsNative("getAprsStatus"); },
      onAprsPacket: onAprsPacket,
      buildTargetNavUrl: buildTargetNavUrl,
      openNavigationTarget: openNavigationTarget,
      probeExternalUrl: probeExternalUrl,
      openExternalUrl: openExternalUrl,
      launchNativeApp: launchNativeApp,
      openQapp: function (opts) { return launchNativeApp(Object.assign({ appId: "qapp", packageName: "br.gov.mg.policiamilitar.qapp2" }, opts || {})); },
      openDeviceCamera: function (opts) { return launchNativeApp(Object.assign({ appId: "camera" }, opts || {})); },
      openDeviceBrowser: function (opts) { return launchNativeApp(Object.assign({ appId: "browser", fallbackUrl: "https://www.google.com" }, opts || {})); }
    },
    drone: droneBus,
    on: on,
    emit: emit
  };

  global.AzNexos = nexosApi;
  global.AzNexosBridge = Object.assign(global.AzNexosBridge || {}, {
    sdkVersion: "3.0.0",
    drone: droneBus,
    session: nexosApi.session,
    sync: nexosApi.sync,
    native: nexosApi.native
  });

  if (rt && typeof rt.events === "object") {
    const qthTopic = (global.AzContracts && global.AzContracts.TOPICS && global.AzContracts.TOPICS.NEXO_QTH_UPDATED) || "nexo:qth_updated";
    const gpsTopic = (global.AzContracts && global.AzContracts.TOPICS && global.AzContracts.TOPICS.GPS_FIX) || "gps:fix";
    rt.events.on(qthTopic, function (datum) {
      updateLockScreenQth(datum);
    });
    rt.events.on(gpsTopic, function (fix) {
      if (pilotOverlayActive && fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)) {
        updatePilotOverlayPosition(fix.lat, fix.lng);
      }
    });
    if (lockQthEnabled && isCapacitorNative()) {
      startQthService(lastLockQth);
    }
    if (isCapacitorNative()) {
      setImmersiveFullscreen(getImmersiveFullscreenPref());
      if (getBlockExternalNotificationsPref()) {
        setExternalNotificationsBlocked(true, { openSettingsIfNeeded: false });
      }
    }
    if (typeof global.addEventListener === "function") {
      global.addEventListener("focus", flushPendingSimLog);
    }
    flushPendingSimLog();
    rt.events.on("mesh:packet_rx", function (rfPkt) {
      if (!rfPkt || rfPkt._bridgedToNexos) return;
      const online4g = (typeof navigator === "undefined" || navigator.onLine !== false) && Boolean(session.endpoint);
      if (online4g) {
        const item = enqueueEvent("mesh_bridge_" + String(rfPkt.eventType || "POS").toLowerCase(), Object.assign({}, rfPkt, { _bridgedToNexos: true }));
        item._rfSent = true;
        flushOutbox().catch(function () {});
      }
    });
    rt.events.on("runtime:background_tick", function () {
      pumpBackgroundOutboxCycle("runtime_bg_tick");
    });
    rt.events.on("runtime:foreground_reconcile", function (ev) {
      reconcileBackgroundState((ev && ev.reason) || "foreground_reconcile").catch(function () {});
    });
    rt.events.emit("nexos:ready", { version: "3.0.0", native: isCapacitorNative() });
  }
})(window);
