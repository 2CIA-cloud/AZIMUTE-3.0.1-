/* AZIMUTE / NEXOS — js/core/az-runtime.js
 * Barramento unificado de Telemetria (GPS + Bússola), Event Bus e Ponte Nexos/Capacitor.
 * Garante um único watchPosition e um único listener de orientação para toda a aplicação.
 */
(function (global) {
  "use strict";

  if (global.AzRuntime && global.AzRuntime.__initialized) return;

  const listeners = new Map();

  function on(topic, handler) {
    if (!topic || typeof handler !== "function") return function () {};
    let set = listeners.get(topic);
    if (!set) {
      set = new Set();
      listeners.set(topic, set);
    }
    set.add(handler);
    return function unsubscribe() {
      off(topic, handler);
    };
  }

  function once(topic, handler) {
    if (typeof handler !== "function") return function () {};
    const unsub = on(topic, function wrapper(payload) {
      unsub();
      handler(payload);
    });
    return unsub;
  }

  function off(topic, handler) {
    const set = listeners.get(topic);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) listeners.delete(topic);
  }

  function emit(topic, payload) {
    const set = listeners.get(topic);
    if (!set || set.size === 0) return;
    Array.from(set).forEach(function (fn) {
      try {
        fn(payload);
      } catch (err) {
        if (typeof console !== "undefined" && console.warn) {
          console.warn("[AzRuntime] listener error on", topic, err);
        }
      }
    });
  }

  const storage = {
    getStr(key, fallback) {
      try {
        const v = global.localStorage.getItem(key);
        return v === null ? fallback : v;
      } catch (_) {
        return fallback;
      }
    },
    setStr(key, value) {
      try {
        global.localStorage.setItem(key, String(value));
        return true;
      } catch (_) {
        return false;
      }
    },
    getJson(key, fallback) {
      try {
        const raw = global.localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (_) {
        return fallback;
      }
    },
    setJson(key, value) {
      try {
        global.localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (_) {
        return false;
      }
    },
    remove(key) {
      try {
        global.localStorage.removeItem(key);
      } catch (_) {}
    }
  };

  /* -------------------- Serviço Único de Geolocalização -------------------- */
  let gpsWatchId = null;
  let gpsRetryTimer = null;
  let lastFix = null;
  let gpsRunning = false;
  let gpsFixSeq = 0;
  let nativeWatchActive = false;
  let lastNativeFixAtMs = 0;
  let runtimeKalmanFilter = null;
  let runtimeCourseTracker = null;
  let gpsProfile = "balanced";
  try {
    const savedGpsProf = global.localStorage && global.localStorage.getItem("az_gps_profile_v1");
    if (savedGpsProf === "high" || savedGpsProf === "balanced" || savedGpsProf === "eco") {
      gpsProfile = savedGpsProf;
    }
  } catch (_) {}

  function getGpsWatchOptions() {
    if (gpsProfile === "high") {
      return { enableHighAccuracy: true, maximumAge: 0, timeout: 8000 };
    }
    if (gpsProfile === "eco") {
      return { enableHighAccuracy: false, maximumAge: 8000, timeout: 15000 };
    }
    return { enableHighAccuracy: true, maximumAge: 1000, timeout: 10000 };
  }

  function setGpsProfile(nextProfile) {
    const clean = (nextProfile === "high" || nextProfile === "eco") ? nextProfile : "balanced";
    const changed = clean !== gpsProfile;
    gpsProfile = clean;
    try {
      if (global.localStorage) global.localStorage.setItem("az_gps_profile_v1", clean);
    } catch (_) {}
    if (changed && gpsRunning && !nativeWatchActive) {
      startGps(true);
    }
    emit("gps:profile_changed", { profile: clean, options: getGpsWatchOptions() });
    return clean;
  }

  function getRuntimeKalman() {
    if (runtimeKalmanFilter) return runtimeKalmanFilter;
    if (global.AzGpsFilter && typeof global.AzGpsFilter.createStationaryKalmanFilter === "function") {
      runtimeKalmanFilter = global.AzGpsFilter.createStationaryKalmanFilter({
        minMoveM: 2.5,
        minSpeedKmh: 0.9,
        highAccGateM: 28.0,
        walkNoiseCapM: 4.5,
        walkNoiseRatio: 0.25,
        noisyHighAccRatio: 0.30
      });
    }
    return runtimeKalmanFilter;
  }

  function getCourseTracker() {
    if (runtimeCourseTracker) return runtimeCourseTracker;
    if (global.AzContracts && typeof global.AzContracts.createCourseTracker === "function") {
      runtimeCourseTracker = global.AzContracts.createCourseTracker({
        minSpeedMps: 1.15,
        minStepDistM: 6.0
      });
    }
    return runtimeCourseTracker;
  }

  function normalizeFix(coords, sourceTag) {
    if (!coords) return null;
    const lat = typeof coords.latitude === "number" ? coords.latitude : coords.lat;
    const lng = typeof coords.longitude === "number" ? coords.longitude : coords.lng;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    const accuracy = typeof coords.accuracy === "number" && !Number.isNaN(coords.accuracy) ? coords.accuracy : null;
    const altitude = typeof coords.altitude === "number" && !Number.isNaN(coords.altitude) ? coords.altitude : null;
    const speed = typeof coords.speed === "number" && !Number.isNaN(coords.speed) ? coords.speed : null;
    const heading = typeof coords.heading === "number" && !Number.isNaN(coords.heading) ? coords.heading : null;
    return {
      seq: ++gpsFixSeq,
      rawLat: lat,
      rawLng: lng,
      latitude: lat,
      longitude: lng,
      lat: lat,
      lng: lng,
      accuracy: accuracy,
      altitude: altitude,
      speed: speed,
      heading: heading,
      source: sourceTag || "browser",
      filtered: false,
      moved: true,
      stationaryLocked: false,
      suppressCourse: false,
      rejectedSpike: false,
      ts: (typeof coords.timestamp === "number" && Number.isFinite(coords.timestamp) && coords.timestamp > 0) ? coords.timestamp : Date.now()
    };
  }

  function handleFix(coords, sourceTag) {
    const src = sourceTag || "browser";
    if (src === "capacitor-native") {
      nativeWatchActive = true;
      lastNativeFixAtMs = Date.now();
      if (gpsWatchId !== null && typeof navigator !== "undefined" && navigator.geolocation) {
        try { navigator.geolocation.clearWatch(gpsWatchId); } catch (_) {}
        gpsWatchId = null;
      }
    } else if (src === "watchPosition" && nativeWatchActive && (Date.now() - lastNativeFixAtMs < 15000)) {
      return lastFix;
    }

    const fix = normalizeFix(coords, src);
    if (!fix) return null;

    const kf = getRuntimeKalman();
    if (kf) {
      const filt = kf.processFix({
        lat: fix.rawLat,
        lon: fix.rawLng,
        accuracy: fix.accuracy,
        speed: fix.speed,
        heading: fix.heading,
        altitude: fix.altitude,
        ts: fix.ts,
        force: Boolean((coords && coords.force) || (lastFix && lastFix.accuracy > 22 && fix.accuracy < lastFix.accuracy * 0.75))
      });
      if (filt) {
        fix.filtered = true;
        fix.latitude = filt.lat;
        fix.longitude = filt.lon;
        fix.lat = filt.lat;
        fix.lng = filt.lon;
        fix.moved = Boolean(filt.moved);
        fix.stationaryLocked = Boolean(filt.stationaryLocked);
        fix.suppressCourse = Boolean(filt.suppressCourse);
        fix.rejectedSpike = Boolean(filt.rejectedSpike);
        if (filt.rejectedSpike && lastFix) {
          return lastFix;
        }
      }
    }

    const ct = getCourseTracker();
    if (ct && typeof ct.update === "function") {
      const cState = ct.update(fix);
      if (cState) {
        fix.courseMoving = Boolean(cState.moving);
        fix.courseBearingDeg = cState.bearingDeg;
        fix.courseCardinal = cState.cardinal;
        fix.courseSpeedKmh = cState.speedKmh;
      }
    }

    lastFix = fix;
    global.azimuteCurrentGps = {
      seq: fix.seq,
      lat: fix.lat,
      lng: fix.lng,
      rawLat: fix.rawLat,
      rawLng: fix.rawLng,
      filtered: fix.filtered,
      moved: fix.moved,
      stationaryLocked: fix.stationaryLocked,
      suppressCourse: fix.suppressCourse,
      rejectedSpike: fix.rejectedSpike,
      accuracy: fix.accuracy,
      altitude: fix.altitude,
      speed: fix.speed,
      heading: fix.heading,
      courseMoving: Boolean(fix.courseMoving),
      courseBearingDeg: fix.courseBearingDeg != null ? fix.courseBearingDeg : null,
      courseCardinal: fix.courseCardinal || "",
      courseSpeedKmh: fix.courseSpeedKmh || 0,
      source: fix.source,
      ts: fix.ts
    };
    emit("gps:fix", fix);
    return fix;
  }

  function setNativeWatchActive(active) {
    nativeWatchActive = Boolean(active);
    if (nativeWatchActive && gpsWatchId !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(gpsWatchId); } catch (_) {}
      gpsWatchId = null;
    }
  }

  let gpsBgFallbackTimer = null;

  function stopBgGpsFallback() {
    if (gpsBgFallbackTimer) {
      global.clearInterval(gpsBgFallbackTimer);
      gpsBgFallbackTimer = null;
    }
  }

  const bgState = {
    hidden: false,
    hiddenSinceMs: 0,
    lastHeartbeatAtMs: 0,
    lastReconcileAtMs: 0,
    resumeCount: 0
  };

  function postBgHeartbeatToServiceWorker(reason) {
    try {
      if (typeof navigator === "undefined" || !navigator.serviceWorker || !navigator.serviceWorker.controller) return false;
      const tac = global.azTacState || global.azimuteTacState || {};
      navigator.serviceWorker.controller.postMessage({
        type: "AZ_BG_TELEMETRY_HEARTBEAT",
        reason: reason || "bg_tick",
        roomCode: String(tac.roomCode || ""),
        qra: String(tac.myQra || ""),
        reagruparActive: Boolean(tac.reagrupar && tac.reagrupar.active),
        lastFix: lastFix ? { lat: lastFix.lat, lng: lastFix.lng, speed: lastFix.speed, accuracy: lastFix.accuracy, ts: lastFix.ts } : null,
        ts: Date.now()
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  function startBgGpsFallback() {
    if (gpsBgFallbackTimer || !gpsRunning) return;
    const hasGeo = typeof navigator !== "undefined" && navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === "function";
    gpsBgFallbackTimer = global.setInterval(function () {
      const isHidden = (typeof document !== "undefined" && Boolean(document.hidden)) || bgState.hidden;
      if (!gpsRunning && !isHidden) return;
      const now = Date.now();
      bgState.lastHeartbeatAtMs = now;
      if (gpsRunning && hasGeo && isHidden) {
        const fixAgeMs = lastFix && lastFix.ts ? (now - lastFix.ts) : Infinity;
        if (fixAgeMs > 20000 && !nativeWatchActive) {
          try { startGps(true); } catch (_) {}
        }
        try {
          navigator.geolocation.getCurrentPosition(
            function (pos) {
              if (pos && pos.coords) handleFix(pos.coords, "bg_getCurrentPosition");
            },
            function () {},
            { enableHighAccuracy: true, maximumAge: 3000, timeout: 8000 }
          );
        } catch (_) {}
      }
      if (isHidden) {
        postBgHeartbeatToServiceWorker("bg_interval");
        emit("runtime:background_tick", { ts: now, lastFixTs: lastFix ? lastFix.ts : 0 });
      }
    }, 4000);
    if (gpsBgFallbackTimer && typeof gpsBgFallbackTimer.unref === "function") gpsBgFallbackTimer.unref();
  }

  function scheduleGpsRetry() {
    if (gpsRetryTimer || !gpsRunning) return;
    gpsRetryTimer = global.setTimeout(function () {
      gpsRetryTimer = null;
      if (gpsRunning) startGps(true);
    }, 5000);
    if (gpsRetryTimer && typeof gpsRetryTimer.unref === "function") gpsRetryTimer.unref();
  }

  function startGps(forceRestart) {
    gpsRunning = true;
    if (nativeWatchActive && (Date.now() - lastNativeFixAtMs < 15000)) {
      return true;
    }
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      emit("gps:unavailable", { reason: "Geolocation API unsupported" });
      return false;
    }
    if (gpsWatchId !== null && !forceRestart) return true;
    if (gpsWatchId !== null) {
      try { navigator.geolocation.clearWatch(gpsWatchId); } catch (_) {}
      gpsWatchId = null;
    }
    try {
      gpsWatchId = navigator.geolocation.watchPosition(
        function (pos) {
          handleFix(pos.coords, "watchPosition");
        },
        function (err) {
          emit("gps:error", err || { message: "Geolocation watch error" });
          scheduleGpsRetry();
        },
        getGpsWatchOptions()
      );
      if (typeof document !== "undefined" && document.hidden) {
        startBgGpsFallback();
      }
      return true;
    } catch (err) {
      emit("gps:error", err);
      scheduleGpsRetry();
      return false;
    }
  }

  function stopGps() {
    gpsRunning = false;
    stopBgGpsFallback();
    if (gpsRetryTimer) {
      global.clearTimeout(gpsRetryTimer);
      gpsRetryTimer = null;
    }
    if (gpsWatchId !== null && typeof navigator !== "undefined" && navigator.geolocation) {
      try { navigator.geolocation.clearWatch(gpsWatchId); } catch (_) {}
      gpsWatchId = null;
    }
  }

  function requestImmediateFix(onDone, onErr) {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      if (typeof onErr === "function") onErr(new Error("Geolocation unavailable"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      function (pos) {
        const fix = handleFix(pos.coords, "immediate");
        if (typeof onDone === "function" && fix) onDone(fix);
      },
      function (err) {
        emit("gps:error", err);
        if (typeof onErr === "function") onErr(err);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 8000 }
    );
  }

  /* -------------------- Serviço Único de Bússola / Orientação -------------------- */
  let compassAttached = false;
  let hasAbsoluteCompass = false;
  let lastCompassTickMs = 0;
  let lastCompassData = null;
  let nativeCompassRemove = null;
  let lastNativeCompassMs = 0;

  function normalizeDeg(deg) {
    return ((Number(deg) || 0) % 360 + 360) % 360;
  }

  function getScreenAngle() {
    if (global.screen && global.screen.orientation && typeof global.screen.orientation.angle === "number") {
      return normalizeDeg(global.screen.orientation.angle);
    }
    if (typeof global.orientation === "number") return normalizeDeg(global.orientation);
    return 0;
  }

  function computeTiltCompensatedHeading(e, screenAngle) {
    if (!e || typeof e.alpha !== "number" || Number.isNaN(e.alpha)) return null;
    const sAngle = normalizeDeg(screenAngle !== undefined ? screenAngle : getScreenAngle());
    if (typeof e.beta !== "number" || Number.isNaN(e.beta) || typeof e.gamma !== "number" || Number.isNaN(e.gamma)) {
      return normalizeDeg(360 - e.alpha + sAngle);
    }
    const rad = Math.PI / 180;
    const a = e.alpha * rad;
    const b = e.beta * rad;
    const g = e.gamma * rad;
    const s = sAngle * rad;
    const cA = Math.cos(a), sA = Math.sin(a);
    const cB = Math.cos(b), sB = Math.sin(b);
    const cG = Math.cos(g), sG = Math.sin(g);

    // Vetor topo lógico da tela no referencial físico do dispositivo
    const vx = Math.sin(s), vy = Math.cos(s);
    const t1x = vx * cG;
    const t1y = vx * sB * sG + vy * cB;
    const tUp = -vx * cB * sG + vy * sB;
    const tE = cA * t1x - sA * t1y;
    const tN = sA * t1x + cA * t1y;

    // Vetor traseira da tela (-z_d) em coordenadas ENU
    const b1x = -sG;
    const b1y = sB * cG;
    const bUp = -cB * cG;
    const bE = cA * b1x - sA * b1y;
    const bN = sA * b1x + cA * b1y;

    const tLen = Math.hypot(tE, tN);
    const bLen = Math.hypot(bE, bN);
    const sign = tUp >= 0 ? 1 : -1;
    const w = (bUp > 0 && tUp > 0)
      ? 1
      : Math.max(0, Math.min(1, (Math.abs(tUp) - 0.55) / 0.30));

    let fE = 0, fN = 0;
    if (w < 1 && tLen > 1e-4) {
      fE += (1 - w) * (tE / tLen);
      fN += (1 - w) * (tN / tLen);
    }
    if (w > 0 && bLen > 1e-4) {
      fE += w * sign * (bE / bLen);
      fN += w * sign * (bN / bLen);
    }
    if (Math.hypot(fE, fN) >= 1e-5) {
      return normalizeDeg((Math.atan2(fE, fN) * 180) / Math.PI);
    }
    if (bLen > 1e-4) return normalizeDeg((Math.atan2(sign * bE, sign * bN) * 180) / Math.PI);
    if (tLen > 1e-4) return normalizeDeg((Math.atan2(tE, tN) * 180) / Math.PI);
    return normalizeDeg(360 - e.alpha + sAngle);
  }

  function emitCompassSample(screenHeading, screenAngle, isAbsolute, sourceTag) {
    const cleanHeading = normalizeDeg(screenHeading);
    const cleanScreen = normalizeDeg(screenAngle);
    lastCompassData = {
      headingDeg: cleanHeading,
      compensatedDeg: cleanHeading,
      rawDeg: normalizeDeg(cleanHeading - cleanScreen),
      screenAngle: cleanScreen,
      isAbsolute: Boolean(isAbsolute),
      source: sourceTag || "web_deviceorientation",
      ts: Date.now()
    };
    emit("compass:heading", lastCompassData);
  }

  function onOrientationEvent(e, fromAbsoluteEvent) {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (Date.now() - lastNativeCompassMs < 2000) return;
    if (now - lastCompassTickMs < 40) return;
    if (!e) return;

    const screenAngle = getScreenAngle();
    let screenHeading = null;
    let isAbs = false;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      if (typeof e.webkitCompassAccuracy === "number" && e.webkitCompassAccuracy > 45) return;
      hasAbsoluteCompass = true;
      isAbs = true;
      screenHeading = normalizeDeg(e.webkitCompassHeading + screenAngle);
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      isAbs = Boolean(fromAbsoluteEvent || e.absolute === true);
      if (!isAbs) {
        return;
      }
      if (isAbs) {
        hasAbsoluteCompass = true;
      }
      screenHeading = computeTiltCompensatedHeading(e, screenAngle);
    } else {
      return;
    }

    if (screenHeading === null) return;
    lastCompassTickMs = now;
    emitCompassSample(screenHeading, screenAngle, isAbs, isAbs ? "web_absolute" : "web_relative");
  }

  let compassAbsHandler = null;
  let compassRelHandler = null;

  function startNativeAndroidCompass() {
    try {
      const cap = global.Capacitor;
      const isNative = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
      const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (!isNative || !plug || typeof plug.startCompassWatch !== "function") return false;
      if (nativeCompassRemove) return true;
      if (typeof plug.addListener === "function") {
        const handle = plug.addListener("nativeCompassHeading", function (ev) {
          if (!ev || typeof ev.headingDeg !== "number" || Number.isNaN(ev.headingDeg)) return;
          lastNativeCompassMs = Date.now();
          hasAbsoluteCompass = true;
          lastCompassTickMs = typeof performance !== "undefined" ? performance.now() : Date.now();
          const scAngle = typeof ev.screenAngle === "number" ? ev.screenAngle : getScreenAngle();
          emitCompassSample(ev.headingDeg, scAngle, true, "native_rotation_vector");
        });
        nativeCompassRemove = function () {
          try {
            if (handle && typeof handle.remove === "function") handle.remove();
          } catch (_) {}
          try {
            if (typeof plug.stopCompassWatch === "function") plug.stopCompassWatch();
          } catch (_) {}
        };
      }
      Promise.resolve(plug.startCompassWatch()).catch(function () {});
      return true;
    } catch (_) {
      return false;
    }
  }

  function startCompass() {
    if (compassAttached) return true;
    const hasNative = startNativeAndroidCompass();
    const hasWeb = typeof global.DeviceOrientationEvent !== "undefined";
    if (!hasNative && !hasWeb) return false;
    compassAttached = true;
    if (hasWeb) {
      compassAbsHandler = function (e) { onOrientationEvent(e, true); };
      compassRelHandler = function (e) { onOrientationEvent(e, false); };
      if ("ondeviceorientationabsolute" in global) {
        global.addEventListener("deviceorientationabsolute", compassAbsHandler, true);
      }
      global.addEventListener("deviceorientation", compassRelHandler, true);
    }
    return true;
  }

  function stopCompass() {
    if (!compassAttached) return false;
    compassAttached = false;
    if (typeof nativeCompassRemove === "function") {
      try { nativeCompassRemove(); } catch (_) {}
      nativeCompassRemove = null;
    }
    if (compassAbsHandler && "ondeviceorientationabsolute" in global) {
      try { global.removeEventListener("deviceorientationabsolute", compassAbsHandler, true); } catch (_) {}
    }
    if (compassRelHandler) {
      try { global.removeEventListener("deviceorientation", compassRelHandler, true); } catch (_) {}
    }
    compassAbsHandler = null;
    compassRelHandler = null;
    return true;
  }

  async function requestCompassPermission() {
    if (typeof global.DeviceOrientationEvent === "undefined") {
      if (startCompass()) {
        emit("compass:permission", { state: "granted", native: true });
        return "granted";
      }
      emit("compass:unavailable", { reason: "DeviceOrientationEvent unsupported" });
      return "unavailable";
    }
    if (typeof global.DeviceOrientationEvent.requestPermission === "function") {
      try {
        const state = await global.DeviceOrientationEvent.requestPermission();
        if (state === "granted") startCompass();
        emit("compass:permission", { state: state });
        return state;
      } catch (err) {
        emit("compass:permission", { state: "error", error: String(err && err.message || err) });
        return "error";
      }
    }
    startCompass();
    return "granted";
  }

  function enterBackgroundLifecycle(reason) {
    bgState.hidden = true;
    if (!bgState.hiddenSinceMs) bgState.hiddenSinceMs = Date.now();
    if (gpsRunning) {
      if (gpsWatchId === null && !nativeWatchActive) startGps(false);
      startBgGpsFallback();
    }
    postBgHeartbeatToServiceWorker(reason || "hidden");
    emit("runtime:background_enter", { reason: reason || "hidden", ts: Date.now() });
  }

  function reconcileForegroundLifecycle(reason) {
    const now = Date.now();
    const hiddenDur = bgState.hiddenSinceMs ? Math.max(0, now - bgState.hiddenSinceMs) : 0;
    bgState.hidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
    if (!bgState.hidden) {
      bgState.hiddenSinceMs = 0;
      stopBgGpsFallback();
    }
    if (now - bgState.lastReconcileAtMs < 220 && reason !== "manual" && reason !== "online") return false;
    bgState.lastReconcileAtMs = now;
    bgState.resumeCount += 1;
    if (gpsRunning) {
      if (gpsWatchId === null && !nativeWatchActive) startGps(false);
      requestImmediateFix();
    }
    const online = typeof navigator === "undefined" ? true : (navigator.onLine !== false);
    emit("runtime:foreground_reconcile", {
      reason: reason || "resume",
      hiddenDurationMs: hiddenDur,
      online: online,
      offGrid: !online,
      ts: now
    });
    try {
      if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") {
        global.dispatchEvent(new global.CustomEvent("az:app-resume", { detail: { reason: reason || "resume", hiddenDurationMs: hiddenDur, online: online } }));
      }
    } catch (_) {}
    return true;
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) enterBackgroundLifecycle("visibility_hidden");
      else reconcileForegroundLifecycle("visibility_visible");
    });
    document.addEventListener("freeze", function () { enterBackgroundLifecycle("page_freeze"); });
    document.addEventListener("resume", function () { reconcileForegroundLifecycle("page_resume"); });
  }
  if (typeof global.addEventListener === "function") {
    global.addEventListener("pagehide", function () { enterBackgroundLifecycle("pagehide"); });
    global.addEventListener("pageshow", function () { reconcileForegroundLifecycle("pageshow"); });
    global.addEventListener("focus", function () {
      if (typeof document === "undefined" || !document.hidden) reconcileForegroundLifecycle("window_focus");
    });
    global.addEventListener("online", function () {
      reconcileForegroundLifecycle("online");
    });
    global.addEventListener("offline", function () {
      emit("runtime:network_offline", { offGrid: true, ts: Date.now() });
    });
  }
  if (typeof navigator !== "undefined" && navigator.serviceWorker && typeof navigator.serviceWorker.addEventListener === "function") {
    try {
      navigator.serviceWorker.addEventListener("message", function (ev) {
        const d = ev && ev.data;
        if (!d || !d.type) return;
        if (d.type === "AZ_SW_RECONCILE_OUTBOX" || d.type === "AZ_SW_WAKE_PULSE") {
          reconcileForegroundLifecycle(d.type === "AZ_SW_WAKE_PULSE" ? "sw_wake_pulse" : "sw_sync");
        }
      });
    } catch (_) {}
  }

  /* -------------------- Ponte Nexos / Capacitor -------------------- */
  const externalAdapters = new Map();

  function getSnapshot() {
    const tac = global.azTacState || global.azimuteTacState || {};
    const m = global.azGeoMap;
    const mapCenter = m && typeof m.getCenter === "function" ? m.getCenter() : null;
    return {
      version: "1.0.0",
      ts: Date.now(),
      gps: lastFix ? Object.assign({}, lastFix) : null,
      compass: lastCompassData ? Object.assign({}, lastCompassData) : null,
      camera: m && mapCenter ? {
        lng: mapCenter.lng,
        lat: mapCenter.lat,
        zoom: typeof m.getZoom === "function" ? m.getZoom() : null,
        bearing: typeof m.getBearing === "function" ? m.getBearing() : null,
        pitch: typeof m.getPitch === "function" ? m.getPitch() : null,
        focusTarget: tac.cameraFocusTarget || "operator"
      } : null,
      tactical: {
        roomCode: tac.roomCode || "",
        myId: tac.myId || "",
        myQra: tac.myQra || "",
        satMode: Boolean(tac.satMode),
        bloodhoundTargets: Array.isArray(tac.bloodhoundList) ? tac.bloodhoundList.length : 0,
        teammatesCount: tac.teammates ? Object.keys(tac.teammates).length : 0
      }
    };
  }

  const runtime = {
    __initialized: true,
    version: "1.0.0",
    events: { on: on, once: once, off: off, emit: emit },
    storage: storage,
    gps: {
      start: startGps,
      stop: stopGps,
      setGpsProfile: setGpsProfile,
      getGpsProfile: function () { return gpsProfile; },
      getGpsWatchOptions: getGpsWatchOptions,
      requestImmediateFix: requestImmediateFix,
      pushExternalFix: function (coords, src) { return handleFix(coords, src || "external"); },
      setNativeWatchActive: setNativeWatchActive,
      resetFilter: function () {
        if (runtimeKalmanFilter && typeof runtimeKalmanFilter.reset === "function") runtimeKalmanFilter.reset();
        if (runtimeCourseTracker && typeof runtimeCourseTracker.reset === "function") runtimeCourseTracker.reset();
      },
      getCourseState: function () {
        const ct = getCourseTracker();
        return ct && typeof ct.getState === "function" ? ct.getState() : null;
      },
      getLastFix: function () { return lastFix ? Object.assign({}, lastFix) : null; },
      subscribe: function (fn) {
        if (lastFix) {
          try { fn(lastFix); } catch (_) {}
        }
        return on("gps:fix", fn);
      }
    },
    compass: {
      start: startCompass,
      stop: stopCompass,
      isEnabled: function () { return compassAttached; },
      requestPermission: requestCompassPermission,
      computeHeading: computeTiltCompensatedHeading,
      getScreenAngle: getScreenAngle,
      getLastHeading: function () { return lastCompassData ? Object.assign({}, lastCompassData) : null; },
      subscribe: function (fn) {
        if (lastCompassData) {
          try { fn(lastCompassData); } catch (_) {}
        }
        return on("compass:heading", fn);
      }
    },
    background: {
      getState: function () {
        return Object.assign({}, bgState, {
          hidden: typeof document !== "undefined" ? Boolean(document.hidden) : bgState.hidden,
          online: typeof navigator === "undefined" ? true : (navigator.onLine !== false)
        });
      },
      enterBackground: enterBackgroundLifecycle,
      reconcile: reconcileForegroundLifecycle,
      sendSwHeartbeat: postBgHeartbeatToServiceWorker
    },
    nexos: {
      getSnapshot: getSnapshot,
      registerAdapter: function (name, api) {
        if (!name) return false;
        externalAdapters.set(name, api);
        emit("nexos:adapter_registered", { name: name });
        return true;
      },
      getAdapter: function (name) {
        return externalAdapters.get(name) || null;
      },
      dispatchCommand: function (command, payload) {
        emit("nexos:command", { command: command, payload: payload });
      },
      onCommand: function (fn) {
        return on("nexos:command", fn);
      }
    }
  };

  global.AzRuntime = runtime;
  global.AzNexosBridge = runtime.nexos;
})(window);
