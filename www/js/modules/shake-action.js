/* ==========================================================================
   AZIMUTE v3.0.1 — www/js/modules/shake-action.js
   Gesto fisico "Sacudir 3x" (Chop-Chop estilo lanterna) configuravel em Ajustes.
   Acao padrao: traca rota imediata ao Hospital de Referencia mais proximo.
   Custo Zero: utiliza acelerometro local (DeviceMotionEvent) + base offline.
   ========================================================================== */
(function (global) {
  "use strict";

  const CFG_KEY = "az_shake_action_v1";
  const HOSP_PREF_KEY = "az_hosp_pref_v1";
  const NAV_APP_MODE_KEY = "az_nav_app_mode_v1";
  const VALID_MODES = ["hospital", "unit", "qth_announce", "emergency_pin", "emergency_protocol", "off"];

  const MIN_PEAK_GAP_MS = 140;
  const MAX_TRIPLE_WINDOW_MS = 1500;
  const COOLDOWN_MS = 4000;

  let peakTimestamps = [];
  let lastMag = null;
  let lastPeakMs = 0;
  let lastTriggerMs = 0;
  let continuousJitterSamples = 0;
  let listenerBound = false;

  function loadConfig() {
    try {
      const raw = global.localStorage.getItem(CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          const mode = VALID_MODES.indexOf(parsed.mode) !== -1 ? parsed.mode : "hospital";
          const enabled = parsed.enabled !== false && mode !== "off";
          const sensitivity = parsed.sensitivity === "normal" ? "normal" : "firm";
          return { enabled: enabled, mode: mode, sensitivity: sensitivity };
        }
      }
    } catch (_) {}
    return { enabled: true, mode: "hospital", sensitivity: "firm" };
  }

  let config = loadConfig();

  function getPeakThreshold() {
    return config.sensitivity === "normal" ? 13.5 : 17.2;
  }

  function syncNativeBackgroundShakeConfig() {
    try {
      const cap = global.Capacitor;
      const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plug && typeof plug.setBackgroundShakeConfig === "function") {
        plug.setBackgroundShakeConfig({
          enabled: Boolean(config.enabled && config.mode !== "off"),
          mode: config.mode,
          sensitivity: config.sensitivity
        });
      }
    } catch (_) {}
  }

  function saveConfig(nextCfg) {
    const mode = VALID_MODES.indexOf(nextCfg && nextCfg.mode) !== -1 ? nextCfg.mode : config.mode;
    const enabled = nextCfg && typeof nextCfg.enabled === "boolean"
      ? (nextCfg.enabled && mode !== "off")
      : (mode !== "off");
    const sensitivity = nextCfg && (nextCfg.sensitivity === "normal" || nextCfg.sensitivity === "firm")
      ? nextCfg.sensitivity
      : config.sensitivity;
    config = { enabled: enabled, mode: mode, sensitivity: sensitivity };
    try {
      global.localStorage.setItem(CFG_KEY, JSON.stringify(config));
    } catch (_) {}
    syncUi();
    ensureMotionListener();
    syncNativeBackgroundShakeConfig();
    return Object.assign({}, config);
  }

  function getCoords() {
    const rtGps = global.AzRuntime && global.AzRuntime.gps ? global.AzRuntime.gps.getLastFix() : null;
    if (rtGps && Number.isFinite(rtGps.lat) && Number.isFinite(rtGps.lng)) {
      return { lat: rtGps.lat, lon: rtGps.lng };
    }
    const tacPos = global.AzTac && global.AzTac.tac ? global.AzTac.tac.myPos : null;
    if (tacPos && Number.isFinite(tacPos.lat) && Number.isFinite(tacPos.lng)) {
      return { lat: tacPos.lat, lon: tacPos.lng };
    }
    if (typeof global.azimuteLastGeoLat === "number" && typeof global.azimuteLastGeoLon === "number") {
      return { lat: global.azimuteLastGeoLat, lon: global.azimuteLastGeoLon };
    }
    if (global.azimuteCurrentGps && Number.isFinite(global.azimuteCurrentGps.lat)) {
      return { lat: global.azimuteCurrentGps.lat, lon: global.azimuteCurrentGps.lng };
    }
    return { lat: -19.9191, lon: -43.9386 };
  }

  function notifyOperator(msg, isAlert) {
    if (typeof global.showToast === "function") {
      global.showToast(msg, isAlert ? 4500 : 3200);
    }
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try { navigator.vibrate([70, 50, 120]); } catch (_) {}
    }
    if (global.AzShakeAction) {
    global.AzShakeAction.executeHospitalRoute = executeHospitalRoute;
  }

  if (typeof document !== "undefined") {
      const stEl = document.getElementById("azShakeStatusBadge");
      if (stEl) {
        stEl.textContent = msg;
        stEl.style.color = isAlert ? "#F87171" : "#4ADE80";
      }
    }
  }

  async function resolveNearestHospital(lat, lon) {
    if (typeof global.evaluateAzimuteHospitalRanking === "function") {
      try {
        const res = global.evaluateAzimuteHospitalRanking(lat, lon);
        if (res && res.indicated) return res.indicated;
      } catch (_) {}
    }
    if (global.AzIdb && typeof global.AzIdb.get === "function") {
      try {
        const shard = await global.AzIdb.get("shards", "rmbh-unidades-v1");
        const hospitals = shard && shard.data && Array.isArray(shard.data.hospitals) ? shard.data.hospitals : [];
        if (hospitals.length) {
          let best = hospitals[0];
          let bestD = Infinity;
          hospitals.forEach(function (h) {
            const d = Math.hypot((h.lat - lat) * 111.32, (h.lon - lon) * 104.6);
            if (d < bestD) { bestD = d; best = h; }
          });
          return best;
        }
      } catch (_) {}
    }
    return { nome: "HPS Joao XXIII", lat: -19.9277, lon: -43.9317 };
  }

  async function resolveNearestUnit(lat, lon) {
    if (global.AzIdb && typeof global.AzIdb.get === "function") {
      try {
        const shard = await global.AzIdb.get("shards", "rmbh-unidades-v1");
        const list = shard && shard.data && Array.isArray(shard.data.units || shard.data.unidades)
          ? (shard.data.units || shard.data.unidades)
          : [];
        if (list.length) {
          let best = list[0];
          let bestD = Infinity;
          list.forEach(function (u) {
            if (!Number.isFinite(u.lat) || !Number.isFinite(u.lon)) return;
            const d = Math.hypot((u.lat - lat) * 111.32, (u.lon - lon) * 104.6);
            if (d < bestD) { bestD = d; best = u; }
          });
          return best;
        }
      } catch (_) {}
    }
    const nameEl = typeof document !== "undefined" ? document.getElementById("hudLocationCiaBpmBadge") : null;
    return { nome: (nameEl && nameEl.textContent) || "Quartel PMMG / 1 BPM", lat: -19.9219, lon: -43.9265 };
  }

  function routeToCoords(lat, lon, label) {
    if (typeof global.showView === "function") {
      try { global.showView("gps"); } catch (_) {}
    }
    if (global.AzTac && typeof global.AzTac.generateRouteToTarget === "function") {
      global.AzTac.generateRouteToTarget(lat, lon, label);
    } else if (typeof global.azimuteGeoRouteTo === "function") {
      global.azimuteGeoRouteTo(lat, lon, label, false);
    }
    if (typeof global.azimuteStartActiveNavigation === "function") {
      try { global.azimuteStartActiveNavigation(); } catch (_) {}
    }
  }

  async function executeHospitalRoute(sourceTag) {
    const coords = getCoords();
    if (typeof global.azOpenHospitalQuickRoute === "function") {
      const ext = global.azOpenHospitalQuickRoute(sourceTag || "shake");
      if (ext && ext.ok) {
        return { ok: true, executed: true, mode: "hospital", target: ext.target, eta: ext.etaText, source: sourceTag || "motion" };
      }
    }
    const hosp = await resolveNearestHospital(coords.lat, coords.lon);
    const nome = hosp && hosp.nome ? hosp.nome : "HPS Joao XXIII";
    routeToCoords(hosp.lat, hosp.lon, nome);
    if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openExternalNavigation === "function") {
      try { global.AzNexos.native.openExternalNavigation(hosp.lat, hosp.lon, nome); } catch (_) {}
    }
    notifyOperator("Gesto 3x: Rota ao hospital " + nome);
    return { ok: true, executed: true, mode: "hospital", target: nome, source: sourceTag || "motion" };
  }

  async function executeConfiguredAction(sourceTag) {
    if (global.AzActionsCatalog && typeof global.AzActionsCatalog.loadConfig === "function") {
      const catCfg = global.AzActionsCatalog.loadConfig();
      if (catCfg && catCfg.balancar_3x_enabled === false) {
        return { ok: false, executed: false, reason: "disabled_by_catalog" };
      }
      if (catCfg && catCfg.balancar_3x && catCfg.balancar_3x !== "hospital_route") {
        if (catCfg.balancar_3x === "none") return { ok: false, executed: false, reason: "none" };
        const res = await global.AzActionsCatalog.executeAction(catCfg.balancar_3x, sourceTag || "balancar_3x");
        return { ok: Boolean(res && res.ok !== false), executed: true, mode: catCfg.balancar_3x, source: sourceTag || "balancar_3x" };
      }
    }
    if (!config.enabled || config.mode === "off") {
      return { ok: false, executed: false, reason: "disabled" };
    }
    const coords = getCoords();
    if (config.mode === "hospital") {
      return await executeHospitalRoute(sourceTag);
    }
    if (config.mode === "unit") {
      const unit = await resolveNearestUnit(coords.lat, coords.lon);
      const nome = unit && (unit.nome || unit.name) ? (unit.nome || unit.name) : "Unidade PMMG";
      routeToCoords(unit.lat, unit.lon, nome);
      notifyOperator("Gesto 3x: Rota para " + nome);
      return { ok: true, executed: true, mode: "unit", target: nome, source: sourceTag || "motion" };
    }
    if (config.mode === "qth_announce") {
      const stEl = document.getElementById("hudCurrentStreet");
      const subEl = document.getElementById("hudCurrentSuburb");
      const qth = [stEl ? stEl.textContent : "", subEl ? subEl.textContent : ""].filter(Boolean).join(" - ") || "QTH em sincronizacao";
      if (typeof navigator !== "undefined" && navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(qth).catch(function () {});
      }
      if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
        global.AzVoiceTactical.speakDynamic("QTH atual: " + qth);
      } else if (global.AzVoiceJarvis && typeof global.AzVoiceJarvis.speak === "function") {
        global.AzVoiceJarvis.speak("QTH atual: " + qth);
      } else if (typeof global.speechSynthesis !== "undefined" && typeof global.SpeechSynthesisUtterance === "function") {
        try {
          const u = new global.SpeechSynthesisUtterance("QTH atual: " + qth);
          u.lang = "pt-BR";
          global.speechSynthesis.speak(u);
        } catch (_) {}
      }
      notifyOperator("Gesto 3x QTH: " + qth);
      return { ok: true, executed: true, mode: "qth_announce", qth: qth, source: sourceTag || "motion" };
    }
    if (config.mode === "emergency_pin") {
      if (global.AzTac && typeof global.AzTac.upsertTacticalPin === "function") {
        global.AzTac.upsertTacticalPin({
          id: "pin_shake_" + Date.now().toString(36),
          lat: coords.lat,
          lng: coords.lon,
          label: "APOIO URGENTE (3X)",
          type: "perigo",
          color: "#EF4444"
        }, true);
      }
      if (typeof global.showView === "function") {
        try { global.showView("gps"); } catch (_) {}
      }
      notifyOperator("Gesto 3x: Pin de apoio urgente marcado no QTH", true);
      return { ok: true, executed: true, mode: "emergency_pin", coords: coords, source: sourceTag || "motion" };
    }
    if (config.mode === "emergency_protocol") {
      if (global.AzSafety && typeof global.AzSafety.triggerEmergency === "function") {
        global.AzSafety.triggerEmergency({ source: "shake", keyword: "PRIORIDADE" }).catch(() => {});
      }
      return { ok: true, executed: true, mode: "emergency_protocol", coords: coords, source: sourceTag || "motion" };
    }
    return { ok: false, executed: false, reason: "unknown_mode" };
  }

  function processAccelerationSample(ax, ay, az, nowMs, usesLinearAccel) {
    if (!config.enabled || config.mode === "off") return false;
    const x = Number(ax) || 0;
    const y = Number(ay) || 0;
    const z = Number(az) || 0;
    const ts = Number.isFinite(nowMs) ? nowMs : Date.now();
    if (ts - lastTriggerMs < COOLDOWN_MS) return false;

    const mag = Math.hypot(x, y, z);
    const prev = lastMag === null ? mag : lastMag;
    lastMag = mag;

    const deltaFromGravity = usesLinearAccel ? mag : Math.abs(mag - 9.81);
    const jerkDelta = Math.abs(mag - prev);
    const effectiveImpulse = Math.max(deltaFromGravity, jerkDelta);
    const threshold = getPeakThreshold();

    // Filtro anti-caminhada, corrida e trepidacao de viatura:
    // Passos repetitivos (3.2..threshold m/s2) acumulam jitter e elevam o limiar exigido para o golpe intencional.
    if (effectiveImpulse >= 3.2 && effectiveImpulse < threshold) {
      continuousJitterSamples = Math.min(24, continuousJitterSamples + 1);
      return false;
    }
    if (effectiveImpulse < 3.2) {
      continuousJitterSamples = Math.max(0, continuousJitterSamples - 1);
      return false;
    }

    const adaptiveThreshold = continuousJitterSamples >= 4
      ? (threshold + (config.sensitivity === "firm" ? 5.5 : 3.5))
      : threshold;
    if (effectiveImpulse < adaptiveThreshold) return false;
    if (ts - lastPeakMs < MIN_PEAK_GAP_MS) return false;

    continuousJitterSamples = 0;
    lastPeakMs = ts;
    peakTimestamps.push(ts);
    peakTimestamps = peakTimestamps.filter(function (t) {
      return ts - t <= MAX_TRIPLE_WINDOW_MS;
    });

    if (peakTimestamps.length >= 3) {
      peakTimestamps = [];
      lastTriggerMs = ts;
      try {
        const cap = global.Capacitor;
        const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
        if (plug && typeof plug.bringAppToFront === "function") {
          plug.bringAppToFront();
        }
      } catch (_) {}
      executeConfiguredAction("devicemotion");
      return true;
    }
    return false;
  }

  function onDeviceMotion(ev) {
    if (!ev) return;
    const lin = ev.acceleration;
    const withG = ev.accelerationIncludingGravity;
    if (lin && (lin.x !== null || lin.y !== null || lin.z !== null)) {
      processAccelerationSample(lin.x, lin.y, lin.z, Date.now(), true);
    } else if (withG) {
      processAccelerationSample(withG.x, withG.y, withG.z, Date.now(), false);
    }
  }

  function ensureMotionListener() {
    if (typeof global.addEventListener !== "function") return;
    if (config.enabled && !listenerBound) {
      global.addEventListener("devicemotion", onDeviceMotion, true);
      listenerBound = true;
    } else if (!config.enabled && listenerBound) {
      global.removeEventListener("devicemotion", onDeviceMotion, true);
      listenerBound = false;
    }
  }

  async function requestMotionPermission() {
    if (typeof global.DeviceMotionEvent !== "undefined" && typeof global.DeviceMotionEvent.requestPermission === "function") {
      try {
        const res = await global.DeviceMotionEvent.requestPermission();
        if (res === "granted") ensureMotionListener();
        return res;
      } catch (_) {
        return "denied";
      }
    }
    ensureMotionListener();
    return "granted";
  }

  function syncUi() {
    if (typeof document === "undefined") return;
    const chk = document.getElementById("azShakeEnabledToggle");
    const sel = document.getElementById("azShakeModeSelect");
    const sensSel = document.getElementById("azShakeSensitivitySelect");
    const hospSel = document.getElementById("azHospPrefSelect");
    const navSel = document.getElementById("azNavAppPrefSelect");
    const badge = document.getElementById("azShakeStatusBadge");
    if (chk) chk.checked = Boolean(config.enabled);
    if (sel) sel.value = config.enabled ? config.mode : "off";
    if (sensSel) sensSel.value = config.sensitivity || "firm";
    try {
      if (hospSel && global.localStorage) hospSel.value = global.localStorage.getItem(HOSP_PREF_KEY) || "auto";
      if (navSel && global.localStorage) navSel.value = global.localStorage.getItem(NAV_APP_MODE_KEY) || "gmaps";
    } catch (_) {}
    if (badge) {
      badge.textContent = config.enabled ? ("ATIVO (" + config.mode.toUpperCase() + ")") : "DESATIVADO";
      badge.style.color = config.enabled ? "#4ADE80" : "#9CA3AF";
    }
    syncVolumeShortcutUi();
  }

  function syncVolumeShortcutUi() {
    if (typeof document === "undefined") return;
    const volSel = document.getElementById("azVolShortcutModeSelect");
    const accBadge = document.getElementById("azVolShortcutAccBadge");
    if (!volSel && !accBadge) return;
    let localMode = "default";
    try {
      const saved = global.localStorage && global.localStorage.getItem("az_key_shortcut_v1");
      if (saved === "torch" || saved === "disabled" || saved === "default") localMode = saved;
    } catch (_) {}
    if (volSel) volSel.value = localMode;
    const nativePlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (nativePlugin && typeof nativePlugin.getShortcutConfig === "function") {
      nativePlugin.getShortcutConfig().then(function (res) {
        if (!res) return;
        const m = (res.mode === "torch" || res.mode === "disabled") ? res.mode : "default";
        if (volSel) volSel.value = m;
        try { if (global.localStorage) global.localStorage.setItem("az_key_shortcut_v1", m); } catch (_) {}
        if (accBadge) {
          const on = Boolean(res.accessibilityEnabled);
          accBadge.textContent = on ? "Acessibilidade: Ativa" : "Acessibilidade: Inativa";
          accBadge.style.color = on ? "#C5A869" : "#A8A8A8";
        }
      }).catch(function () {});
    } else if (accBadge) {
      accBadge.textContent = "Acessibilidade: Somente APK";
      accBadge.style.color = "#8A8A8A";
    }
  }

  function bindSettingsUi() {
    if (typeof document === "undefined") return;
    const chk = document.getElementById("azShakeEnabledToggle");
    const sel = document.getElementById("azShakeModeSelect");
    const sensSel = document.getElementById("azShakeSensitivitySelect");
    const hospSel = document.getElementById("azHospPrefSelect");
    const navSel = document.getElementById("azNavAppPrefSelect");
    const testBtn = document.getElementById("azShakeTestBtn");
    if (chk && !chk._azBound) {
      chk._azBound = true;
      chk.addEventListener("change", function () {
        requestMotionPermission();
        const nextMode = chk.checked ? (sel && sel.value !== "off" ? sel.value : "hospital") : config.mode;
        saveConfig({ enabled: chk.checked, mode: nextMode });
      });
    }
    if (sel && !sel._azBound) {
      sel._azBound = true;
      sel.addEventListener("change", function () {
        requestMotionPermission();
        const val = sel.value || "hospital";
        saveConfig({ enabled: val !== "off", mode: val });
      });
    }
    if (sensSel && !sensSel._azBound) {
      sensSel._azBound = true;
      sensSel.addEventListener("change", function () {
        saveConfig({ sensitivity: sensSel.value === "normal" ? "normal" : "firm" });
      });
    }
    if (hospSel && !hospSel._azBound) {
      hospSel._azBound = true;
      hospSel.addEventListener("change", function () {
        try { global.localStorage.setItem(HOSP_PREF_KEY, hospSel.value || "auto"); } catch (_) {}
        if (typeof global.azRefreshProximityFromLastFix === "function") {
          try { global.azRefreshProximityFromLastFix(); } catch (_) {}
        }
      });
    }
    const volSel = document.getElementById("azVolShortcutModeSelect");
    const accBtn = document.getElementById("azVolShortcutOpenAccBtn");
    if (volSel && !volSel._azBound) {
      volSel._azBound = true;
      volSel.addEventListener("change", function () {
        const mode = (volSel.value === "torch" || volSel.value === "disabled") ? volSel.value : "default";
        try { if (global.localStorage) global.localStorage.setItem("az_key_shortcut_v1", mode); } catch (_) {}
        const nativePlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
        if (nativePlugin && typeof nativePlugin.setShortcutConfig === "function") {
          nativePlugin.setShortcutConfig({ mode: mode }).then(function () {
            syncVolumeShortcutUi();
          }).catch(function () {});
        }
      });
    }
    if (accBtn && !accBtn._azBound) {
      accBtn._azBound = true;
      accBtn.addEventListener("click", function () {
        const nativePlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
        if (nativePlugin && typeof nativePlugin.openAccessibilitySettings === "function") {
          nativePlugin.openAccessibilitySettings().catch(function () {});
        } else if (typeof global.showToast === "function") {
          global.showToast("Serviço de Acessibilidade disponível no APK Android.");
        }
      });
    }
    if (navSel && !navSel._azBound) {
      navSel._azBound = true;
      navSel.addEventListener("change", function () {
        try { global.localStorage.setItem(NAV_APP_MODE_KEY, navSel.value === "geo" ? "geo" : "gmaps"); } catch (_) {}
      });
    }
    if (testBtn && !testBtn._azBound) {
      testBtn._azBound = true;
      testBtn.addEventListener("click", function () {
        executeConfiguredAction("manual_test");
      });
    }
    syncUi();
  }

  global.azTestShakeTripleAction = function () {
    return executeConfiguredAction("manual_test");
  };
  global.azRequestShakePermission = requestMotionPermission;

  global.AzShakeAction = {
    getConfig: function () { return Object.assign({}, config); },
    setConfig: saveConfig,
    processAccelerationSample: processAccelerationSample,
    triggerNow: executeConfiguredAction,
    requestPermission: requestMotionPermission,
    syncUi: syncUi,
    bindUi: bindSettingsUi,
    resetDetector: function () {
      peakTimestamps = [];
      lastMag = null;
      lastPeakMs = 0;
      lastTriggerMs = 0;
      continuousJitterSamples = 0;
    }
  };

  if (typeof global.addEventListener === "function") {
    global.addEventListener("az:native-shake-3x", function () {
      global.__azPendingNativeShake3x = false;
      const now = Date.now();
      if (!config.enabled || config.mode === "off") return;
      if (now - lastTriggerMs < COOLDOWN_MS) return;
      lastTriggerMs = now;
      peakTimestamps = [];
      executeConfiguredAction("android_background_service");
    });
  }

  function consumePendingNativeShake() {
    if (global.__azPendingNativeShake3x && config.enabled && config.mode !== "off") {
      global.__azPendingNativeShake3x = false;
      const now = Date.now();
      if (now - lastTriggerMs >= COOLDOWN_MS) {
        lastTriggerMs = now;
        peakTimestamps = [];
        executeConfiguredAction("android_background_service_cold");
      }
    }
  }

  if (global.AzShakeAction) {
    global.AzShakeAction.executeHospitalRoute = executeHospitalRoute;
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", function () {
        bindSettingsUi();
        ensureMotionListener();
        syncNativeBackgroundShakeConfig();
        consumePendingNativeShake();
      });
    } else {
      bindSettingsUi();
      ensureMotionListener();
      syncNativeBackgroundShakeConfig();
      consumePendingNativeShake();
    }
  }
})(window);
