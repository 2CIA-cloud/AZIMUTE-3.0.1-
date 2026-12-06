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
    return { enableHighAccuracy: true, maximumAge: 1500, timeout: 10000 };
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
        minMoveM: 5.0,
        minSpeedKmh: 1.2,
        highAccGateM: 20.0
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
        force: Boolean(coords && coords.force)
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

  function scheduleGpsRetry() {
    if (gpsRetryTimer || !gpsRunning) return;
    gpsRetryTimer = global.setTimeout(function () {
      gpsRetryTimer = null;
      if (gpsRunning) startGps(true);
    }, 5000);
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
      return true;
    } catch (err) {
      emit("gps:error", err);
      scheduleGpsRetry();
      return false;
    }
  }

  function stopGps() {
    gpsRunning = false;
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
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 1500 }
    );
  }

  /* -------------------- Serviço Único de Bússola / Orientação -------------------- */
  let compassAttached = false;
  let hasAbsoluteCompass = false;
  let lastCompassTickMs = 0;
  let lastCompassData = null;

  function normalizeDeg(deg) {
    return ((Number(deg) || 0) % 360 + 360) % 360;
  }

  function getScreenAngle() {
    if (global.screen && global.screen.orientation && typeof global.screen.orientation.angle === "number") {
      return global.screen.orientation.angle;
    }
    if (typeof global.orientation === "number") return global.orientation;
    return 0;
  }

  function computeTiltCompensatedHeading(e, screenAngle) {
    if (!e || typeof e.alpha !== "number" || Number.isNaN(e.alpha)) return null;
    if (typeof e.beta !== "number" || Number.isNaN(e.beta) || typeof e.gamma !== "number" || Number.isNaN(e.gamma)) {
      return normalizeDeg(360 - e.alpha);
    }
    const rad = Math.PI / 180;
    const a = e.alpha * rad;
    const b = e.beta * rad;
    const g = e.gamma * rad;
    const cA = Math.cos(a), sA = Math.sin(a);
    const cB = Math.cos(b), sB = Math.sin(b);
    const cG = Math.cos(g), sG = Math.sin(g);
    const flatness = Math.abs(cB * cG);

    if (flatness < 0.70 && (sB > -0.25 || Math.abs(sG) > 0.45)) {
      const east = -cA * sG - sA * sB * cG;
      const north = -sA * sG + cA * sB * cG;
      if (Math.hypot(east, north) >= 1e-4) {
        const az = (Math.atan2(east, north) * 180) / Math.PI;
        return normalizeDeg(az - (Number(screenAngle) || 0));
      }
    } else {
      const east = -sA * cB;
      const north = cA * cB;
      if (Math.hypot(east, north) >= 1e-4) {
        return normalizeDeg((Math.atan2(east, north) * 180) / Math.PI);
      }
    }
    return normalizeDeg(360 - e.alpha);
  }

  function onOrientationEvent(e, fromAbsoluteEvent) {
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    if (now - lastCompassTickMs < 40) return;
    if (!e) return;

    const screenAngle = getScreenAngle();
    let rawHeading = null;
    if (typeof e.webkitCompassHeading === "number" && !Number.isNaN(e.webkitCompassHeading)) {
      if (typeof e.webkitCompassAccuracy === "number" && e.webkitCompassAccuracy > 45) return;
      hasAbsoluteCompass = true;
      rawHeading = normalizeDeg(e.webkitCompassHeading);
    } else if (typeof e.alpha === "number" && !Number.isNaN(e.alpha)) {
      if (!fromAbsoluteEvent && e.absolute !== true && hasAbsoluteCompass) {
        return;
      }
      if (fromAbsoluteEvent || e.absolute === true) {
        hasAbsoluteCompass = true;
      }
      rawHeading = computeTiltCompensatedHeading(e, screenAngle);
    } else {
      return;
    }

    lastCompassTickMs = now;
    lastCompassData = {
      rawDeg: rawHeading,
      screenAngle: screenAngle,
      compensatedDeg: normalizeDeg(rawHeading + screenAngle),
      isAbsolute: Boolean(fromAbsoluteEvent || e.absolute === true || typeof e.webkitCompassHeading === "number"),
      ts: Date.now()
    };
    emit("compass:heading", lastCompassData);
  }

  let compassAbsHandler = null;
  let compassRelHandler = null;

  function startCompass() {
    if (compassAttached || typeof global.DeviceOrientationEvent === "undefined") {
      return compassAttached;
    }
    compassAttached = true;
    compassAbsHandler = function (e) { onOrientationEvent(e, true); };
    compassRelHandler = function (e) { onOrientationEvent(e, false); };
    if ("ondeviceorientationabsolute" in global) {
      global.addEventListener("deviceorientationabsolute", compassAbsHandler, true);
    }
    global.addEventListener("deviceorientation", compassRelHandler, true);
    return true;
  }

  function stopCompass() {
    if (!compassAttached) return false;
    compassAttached = false;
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

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden && gpsRunning) {
        requestImmediateFix();
      }
    });
  }
  if (typeof global.addEventListener === "function") {
    global.addEventListener("online", function () {
      if (gpsRunning) requestImmediateFix();
    });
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
      getScreenAngle: getScreenAngle,
      getLastHeading: function () { return lastCompassData ? Object.assign({}, lastCompassData) : null; },
      subscribe: function (fn) {
        if (lastCompassData) {
          try { fn(lastCompassData); } catch (_) {}
        }
        return on("compass:heading", fn);
      }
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
