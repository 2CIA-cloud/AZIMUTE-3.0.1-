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

  function enqueueEvent(kind, payload) {
    const item = {
      id: "nx_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7),
      kind: String(kind || "telemetry"),
      missionId: session.missionId || "",
      operatorId: session.operatorId || "",
      ts: Date.now(),
      payload: payload || {}
    };
    outbox.push(item);
    persistOutbox();
    emit("nexos:event_enqueued", item);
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
      emit("nexos:sync_error", { error: String(err && err.message || err), remaining: outbox.length });
      return { flushed: 0, remaining: outbox.length, error: String(err && err.message || err) };
    }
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
    const plugin = getCapacitorPlugin("KeepAwake");
    if (plugin) {
      try {
        if (enable && typeof plugin.keepAwake === "function") { await plugin.keepAwake(); return true; }
        if (!enable && typeof plugin.allowSleep === "function") { await plugin.allowSleep(); return true; }
      } catch (_) {}
    }
    if (typeof navigator !== "undefined" && navigator.wakeLock && typeof navigator.wakeLock.request === "function") {
      try {
        if (enable && !wakeLockRef) { wakeLockRef = await navigator.wakeLock.request("screen"); return true; }
        if (!enable && wakeLockRef) { await wakeLockRef.release(); wakeLockRef = null; return true; }
      } catch (_) {}
    }
    return false;
  }

  function attachNativeCapacitorGpsPlugin() {
    const geo = getCapacitorPlugin("Geolocation");
    if (!geo || typeof geo.watchPosition !== "function" || !rt || !rt.gps) return false;
    try {
      geo.watchPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 1000 }, function (pos, err) {
        if (err || !pos || !pos.coords) return;
        rt.gps.pushExternalFix(pos.coords, "capacitor-native");
      });
      return true;
    } catch (_) {
      return false;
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
      flush: flushOutbox
    },
    native: {
      isCapacitor: isCapacitorNative,
      getPlugin: getCapacitorPlugin,
      vibrate: vibrate,
      keepAwake: keepAwake,
      attachNativeGps: attachNativeCapacitorGpsPlugin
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
    rt.events.emit("nexos:ready", { version: "3.0.0", native: isCapacitorNative() });
  }
})(window);
