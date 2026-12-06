/* AZIMUTE — js/modules/perf-ui.js (Perfis Modulares "Colete Modular", Modo Performance GPU e Diagnostico Real) */
(function (global) {
  "use strict";

  const PERF_KEY = "az_perf_noblur_v1";
  const COLETE_PROFILE_KEY = "az_colete_modular_profile_v1";
  const COLETE_MODULES_KEY = "az_colete_modular_state_v1";
  const RAM_SCOPE_KEY = "az_ram_scope_v1";

  const COLETE_PROFILES = {
    evento_estadio: {
      id: "evento_estadio",
      label: "Evento / Estadio",
      hint: "GPS rapido no entorno, radio MQTT ativo, voz continua e pre-carga desligadas contra falso disparo em multidao.",
      gpsFreq: "high",
      ramScope: "balanced",
      satPrecache: false,
      nexoWakeWord: false,
      mqttRadio: true,
      sensors: true
    },
    recobrimento_patrulha: {
      id: "recobrimento_patrulha",
      label: "Recobrimento / Patrulha",
      hint: "Equilibrio operacional: GPS continuo 1.5s, pre-carga regional de mapa, radio MQTT e sensores ativos.",
      gpsFreq: "balanced",
      ramScope: "balanced",
      satPrecache: true,
      nexoWakeWord: false,
      mqttRadio: true,
      sensors: true
    },
    economia_tatica: {
      id: "economia_tatica",
      label: "Economia Tatica",
      hint: "Autonomia maxima: GPS economico (8s), RAM enxuta sem blur, pre-carga, voz continua, MQTT e sensores desligados.",
      gpsFreq: "eco",
      ramScope: "compact",
      satPrecache: false,
      nexoWakeWord: false,
      mqttRadio: false,
      sensors: false
    },
    full: {
      id: "full",
      label: "Full (Missao Total)",
      hint: "Todos os modulos no maximo: GPS 1s, RAM completa, pre-carga de satelite/tiles, voz continua NEXO, MQTT e sensores.",
      gpsFreq: "high",
      ramScope: "full",
      satPrecache: true,
      nexoWakeWord: true,
      mqttRadio: true,
      sensors: true
    }
  };

  // ==================== MODO PERFORMANCE (SEM BLUR + GPU DPR/QUALIDADE) ====================
  let perfNoBlurEnabled = true;
  try {
    const savedPerf = global.localStorage && global.localStorage.getItem(PERF_KEY);
    if (savedPerf === "false") perfNoBlurEnabled = false;
  } catch (_) {}

  function applyPerfClass(on) {
    const flag = Boolean(on);
    if (document.body) {
      document.body.classList.toggle("az-perf-noblur", flag);
      document.body.classList.remove("az-map-interacting");
    }
    document.documentElement.dataset.azPerfNoBlur = flag ? "1" : "0";
  }

  function syncPerfUi() {
    try {
      const saved = global.localStorage && global.localStorage.getItem(PERF_KEY);
      perfNoBlurEnabled = saved !== "false";
    } catch (_) {}
    applyPerfClass(perfNoBlurEnabled);
    const chk = document.getElementById("azPerfNoBlurChk");
    if (chk && chk.checked !== perfNoBlurEnabled) chk.checked = perfNoBlurEnabled;
    return perfNoBlurEnabled;
  }

  function setPerfNoBlur(on, syncMapQuality) {
    perfNoBlurEnabled = Boolean(on);
    try {
      if (global.localStorage) global.localStorage.setItem(PERF_KEY, perfNoBlurEnabled ? "true" : "false");
    } catch (_) {}
    applyPerfClass(perfNoBlurEnabled);
    const chk = document.getElementById("azPerfNoBlurChk");
    if (chk && chk.checked !== perfNoBlurEnabled) chk.checked = perfNoBlurEnabled;
    if (syncMapQuality && typeof global.azSetMapQualityMode === "function") {
      try { global.azSetMapQualityMode(perfNoBlurEnabled ? "eco" : "high"); } catch (_) {}
    }
    if (global.AzRuntime && global.AzRuntime.events) {
      try { global.AzRuntime.events.emit("perf:noblur_changed", { enabled: perfNoBlurEnabled }); } catch (_) {}
    }
    return perfNoBlurEnabled;
  }

  applyPerfClass(perfNoBlurEnabled);

  document.addEventListener("change", function (ev) {
    const t = ev && ev.target;
    if (t && t.id === "azPerfNoBlurChk") {
      setPerfNoBlur(Boolean(t.checked), true);
    }
  });

  global.azOnPerfNoBlurToggle = function (checked) {
    return setPerfNoBlur(Boolean(checked), true);
  };
  global.azSyncPerfUi = syncPerfUi;

  // ==================== RAM / CACHE VOLATIL & COLETE MODULAR ====================
  function trimVolatileRamData(scope) {
    const mode = (scope === "compact" || scope === "full") ? scope : "balanced";
    let clearedItems = 0;
    try {
      if (global.localStorage) global.localStorage.setItem(RAM_SCOPE_KEY, mode);
    } catch (_) {}
    if (mode === "compact") {
      if (Array.isArray(global.__azVoiceEvents) && global.__azVoiceEvents.length > 8) {
        clearedItems += global.__azVoiceEvents.length - 8;
        global.__azVoiceEvents.splice(0, global.__azVoiceEvents.length - 8);
      }
      if (global.AzVoiceTactical && typeof global.AzVoiceTactical.resetEndpointBackoffs === "function") {
        try { global.AzVoiceTactical.resetEndpointBackoffs(); clearedItems += 1; } catch (_) {}
      }
      if (global.AzNexoAi && typeof global.AzNexoAi.resetModelCooldowns === "function") {
        try { global.AzNexoAi.resetModelCooldowns(); clearedItems += 1; } catch (_) {}
      }
      if (global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.resetFilter === "function") {
        // Mantem estado salvo, apenas poda filtros auxiliares se necessario em modo compacto
      }
      setPerfNoBlur(true, true);
    } else if (mode === "full") {
      if (typeof global.azSetMapQualityMode === "function") {
        try { global.azSetMapQualityMode("high"); } catch (_) {}
      }
    } else {
      if (typeof global.azSetMapQualityMode === "function") {
        try { global.azSetMapQualityMode(perfNoBlurEnabled ? "eco" : "auto"); } catch (_) {}
      }
    }
    if (typeof global.azRefreshDataCleanupStats === "function") {
      try { global.azRefreshDataCleanupStats(); } catch (_) {}
    }
    return { scope: mode, clearedItems: clearedItems };
  }
  global.azTrimRamData = trimVolatileRamData;

  function loadColeteState() {
    let profileId = "recobrimento_patrulha";
    try {
      const savedP = global.localStorage && global.localStorage.getItem(COLETE_PROFILE_KEY);
      if (savedP && (COLETE_PROFILES[savedP] || savedP === "custom")) profileId = savedP;
    } catch (_) {}
    const base = COLETE_PROFILES[profileId] || COLETE_PROFILES.recobrimento_patrulha;
    const defState = {
      profileId: profileId,
      gpsFreq: base.gpsFreq,
      ramScope: base.ramScope,
      satPrecache: Boolean(base.satPrecache),
      nexoWakeWord: Boolean(base.nexoWakeWord),
      mqttRadio: Boolean(base.mqttRadio),
      sensors: Boolean(base.sensors)
    };
    try {
      const raw = global.localStorage && global.localStorage.getItem(COLETE_MODULES_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          return {
            profileId: parsed.profileId || defState.profileId,
            gpsFreq: (parsed.gpsFreq === "high" || parsed.gpsFreq === "eco" || parsed.gpsFreq === "balanced") ? parsed.gpsFreq : defState.gpsFreq,
            ramScope: (parsed.ramScope === "full" || parsed.ramScope === "compact" || parsed.ramScope === "balanced") ? parsed.ramScope : defState.ramScope,
            satPrecache: typeof parsed.satPrecache === "boolean" ? parsed.satPrecache : defState.satPrecache,
            nexoWakeWord: typeof parsed.nexoWakeWord === "boolean" ? parsed.nexoWakeWord : defState.nexoWakeWord,
            mqttRadio: typeof parsed.mqttRadio === "boolean" ? parsed.mqttRadio : defState.mqttRadio,
            sensors: typeof parsed.sensors === "boolean" ? parsed.sensors : defState.sensors
          };
        }
      }
    } catch (_) {}
    return defState;
  }

  let currentColeteState = loadColeteState();

  function detectMatchingProfileId(st) {
    const keys = Object.keys(COLETE_PROFILES);
    for (let i = 0; i < keys.length; i++) {
      const p = COLETE_PROFILES[keys[i]];
      if (
        p.gpsFreq === st.gpsFreq &&
        p.ramScope === st.ramScope &&
        Boolean(p.satPrecache) === Boolean(st.satPrecache) &&
        Boolean(p.nexoWakeWord) === Boolean(st.nexoWakeWord) &&
        Boolean(p.mqttRadio) === Boolean(st.mqttRadio) &&
        Boolean(p.sensors) === Boolean(st.sensors)
      ) {
        return p.id;
      }
    }
    return "custom";
  }

  function applyRealSubsystemChanges(state, opts) {
    const o = opts || {};
    // 1) Frequencia GPS real no AzRuntime
    if (global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.setGpsProfile === "function") {
      try { global.AzRuntime.gps.setGpsProfile(state.gpsFreq); } catch (_) {}
    }
    // 2) Recorte de dados em RAM + GPU perf
    trimVolatileRamData(state.ramScope);

    // 3) Pre-carga de satelite / tiles em 2o plano
    if (typeof global.azSetMapPrecacheDataPolicy === "function") {
      try {
        if (!state.satPrecache) {
          global.azSetMapPrecacheDataPolicy("off");
          if (typeof global.azCancelSectorDownload === "function") global.azCancelSectorDownload();
        } else {
          const curPol = typeof global.azGetMapPrecacheDataPolicy === "function" ? global.azGetMapPrecacheDataPolicy() : "wifi_and_mobile";
          global.azSetMapPrecacheDataPolicy(curPol === "off" ? (state.profileId === "evento_estadio" ? "wifi_only" : "wifi_and_mobile") : curPol);
        }
      } catch (_) {}
    }

    // 4) Voz continua do NEXO (aplica se mudanca solicitada ou se desligando)
    if (global.AzVoiceTactical && typeof global.AzVoiceTactical.setWakeWordEnabled === "function") {
      const curWake = typeof global.AzVoiceTactical.isWakeWordEnabled === "function" ? global.AzVoiceTactical.isWakeWordEnabled() : false;
      if (o.syncWakeWord !== false || curWake !== Boolean(state.nexoWakeWord)) {
        if (!state.nexoWakeWord || o.explicitAction) {
          try { global.AzVoiceTactical.setWakeWordEnabled(Boolean(state.nexoWakeWord)); } catch (_) {}
        }
      }
    }

    // 5) Rede / Radio MQTT real
    if (global.AzTac && typeof global.AzTac.setMqttRadioEnabled === "function") {
      try { global.AzTac.setMqttRadioEnabled(Boolean(state.mqttRadio)); } catch (_) {}
    }

    // 6) Sensores reais (Agitar 3x + Bussola / Orientacao)
    if (global.AzShakeAction && typeof global.AzShakeAction.setConfig === "function") {
      try { global.AzShakeAction.setConfig({ enabled: Boolean(state.sensors) }); } catch (_) {}
    }
    if (typeof global.azSetCompassEnabled === "function") {
      try { global.azSetCompassEnabled(Boolean(state.sensors)); } catch (_) {}
    }
  }

  function persistColeteState(st) {
    currentColeteState = Object.assign({}, st);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(COLETE_PROFILE_KEY, currentColeteState.profileId);
        global.localStorage.setItem(COLETE_MODULES_KEY, JSON.stringify(currentColeteState));
      }
    } catch (_) {}
  }

  function countActiveModules(st) {
    let n = 0;
    if (st.gpsFreq !== "eco") n++;
    if (st.ramScope !== "compact") n++;
    if (st.satPrecache) n++;
    if (st.nexoWakeWord) n++;
    if (st.mqttRadio) n++;
    if (st.sensors) n++;
    return n;
  }

  function computeEstimatedBatteryLoad(st) {
    let score = 0;
    score += st.gpsFreq === "high" ? 3 : (st.gpsFreq === "balanced" ? 2 : 1);
    score += st.ramScope === "full" ? 2 : (st.ramScope === "balanced" ? 1 : 0);
    if (st.satPrecache) score += 2;
    if (st.nexoWakeWord) score += 2;
    if (st.mqttRadio) score += 2;
    if (st.sensors) score += 1;
    if (score <= 3) return "Baixo";
    if (score <= 7) return "Moderado";
    return "Alto";
  }

  function syncColeteUi() {
    if (typeof document === "undefined") return;
    const st = currentColeteState;
    const activeBadge = document.getElementById("azColeteActiveProfileBadge");
    const hintEl = document.getElementById("azColeteProfileHintTxt");
    const profMeta = COLETE_PROFILES[st.profileId];
    if (activeBadge) {
      activeBadge.textContent = profMeta ? profMeta.label.toUpperCase() : "CUSTOMIZADO";
    }
    if (hintEl) {
      hintEl.textContent = profMeta
        ? profMeta.hint
        : "Ajuste manual por modulo ativo. Cada chave controla diretamente o processo correspondente no aparelho.";
    }
    Object.keys(COLETE_PROFILES).forEach(function (pid) {
      const btn = document.getElementById("btnColeteProf-" + pid);
      if (!btn) return;
      const isAct = st.profileId === pid;
      btn.setAttribute("aria-pressed", isAct ? "true" : "false");
      btn.className = isAct
        ? "min-h-[44px] px-2.5 py-2 rounded-xl bg-[#0D0D0D] text-[#C5A869] border-2 border-[#C5A869] text-[11px] font-mono font-extrabold uppercase cursor-pointer transition-all"
        : "min-h-[44px] px-2.5 py-2 rounded-xl bg-[#161616] text-gray-300 border border-pmmg-border hover:border-[#C5A869]/60 text-[11px] font-mono font-bold uppercase cursor-pointer transition-all";
    });
    const gpsSel = document.getElementById("azModGpsFreqSelect");
    const ramSel = document.getElementById("azModRamScopeSelect");
    const satChk = document.getElementById("azModSatPrecacheChk");
    const voiceChk = document.getElementById("azModNexoVoiceChk");
    const mqttChk = document.getElementById("azModMqttRadioChk");
    const sensChk = document.getElementById("azModSensorsChk");
    if (gpsSel) gpsSel.value = st.gpsFreq;
    if (ramSel) ramSel.value = st.ramScope;
    if (satChk) satChk.checked = Boolean(st.satPrecache);
    if (voiceChk) voiceChk.checked = Boolean(st.nexoWakeWord);
    if (mqttChk) mqttChk.checked = Boolean(st.mqttRadio);
    if (sensChk) sensChk.checked = Boolean(st.sensors);
  }

  async function refreshPerformanceDiagnostics() {
    if (typeof document === "undefined") return;
    const batEl = document.getElementById("azDiagBatteryVal");
    const ramEl = document.getElementById("azDiagRamVal");
    const gpsEl = document.getElementById("azDiagGpsFreqVal");
    const modEl = document.getElementById("azDiagModulesVal");
    const loadTxt = computeEstimatedBatteryLoad(currentColeteState);

    if (batEl) {
      let batStr = "--% • Carga " + loadTxt;
      try {
        if (global.navigator && typeof global.navigator.getBattery === "function") {
          const b = await global.navigator.getBattery();
          if (b && typeof b.level === "number") {
            const pct = Math.round(b.level * 100);
            batStr = pct + "%" + (b.charging ? " (Carg.)" : "") + " • Consumo " + loadTxt;
          }
        }
      } catch (_) {}
      batEl.textContent = batStr;
    }

    if (ramEl) {
      const scopeMap = { full: "Completa", balanced: "Balanceada", compact: "Enxuta" };
      const scopeLbl = scopeMap[currentColeteState.ramScope] || "Balanceada";
      let heapTxt = "";
      try {
        if (global.performance && global.performance.memory && Number.isFinite(global.performance.memory.usedJSHeapSize)) {
          const mb = Math.round(global.performance.memory.usedJSHeapSize / (1024 * 1024));
          heapTxt = mb + " MB JS • ";
        }
      } catch (_) {}
      ramEl.textContent = heapTxt + scopeLbl + " • " + document.querySelectorAll("*").length + " nos";
    }

    if (gpsEl) {
      const gpsMap = { high: "Alta (1s)", balanced: "Balanc. (1.5s)", eco: "Eco (8s)" };
      const lastFix = global.AzRuntime && global.AzRuntime.gps ? global.AzRuntime.gps.getLastFix() : null;
      const accTxt = lastFix && Number.isFinite(lastFix.accuracy) ? (" (" + Math.round(lastFix.accuracy) + "m)") : "";
      gpsEl.textContent = (gpsMap[currentColeteState.gpsFreq] || "Balanc.") + accTxt;
    }

    if (modEl) {
      const actCount = countActiveModules(currentColeteState);
      const mqttLabel = currentColeteState.mqttRadio ? "MQTT ON" : "MQTT OFF";
      modEl.textContent = actCount + "/6 ativos • " + mqttLabel;
    }

    if (typeof global.azRefreshMapCacheStats === "function") {
      try { global.azRefreshMapCacheStats(); } catch (_) {}
    }
    if (typeof global.azRefreshDataCleanupStats === "function") {
      try { global.azRefreshDataCleanupStats(); } catch (_) {}
    }
  }

  function applyColeteProfile(profileId, notify) {
    const prof = COLETE_PROFILES[profileId] || COLETE_PROFILES.recobrimento_patrulha;
    const nextState = {
      profileId: prof.id,
      gpsFreq: prof.gpsFreq,
      ramScope: prof.ramScope,
      satPrecache: Boolean(prof.satPrecache),
      nexoWakeWord: Boolean(prof.nexoWakeWord),
      mqttRadio: Boolean(prof.mqttRadio),
      sensors: Boolean(prof.sensors)
    };
    persistColeteState(nextState);
    applyRealSubsystemChanges(nextState, { explicitAction: true, syncWakeWord: true });
    syncColeteUi();
    refreshPerformanceDiagnostics();
    if (notify && typeof global.showToast === "function") {
      global.showToast("Colete Modular: " + prof.label + " aplicado.");
    }
    return Object.assign({}, nextState);
  }

  function setModularFeature(featureKey, value) {
    const next = Object.assign({}, currentColeteState);
    if (featureKey === "gpsFreq") {
      next.gpsFreq = (value === "high" || value === "eco") ? value : "balanced";
    } else if (featureKey === "ramScope") {
      next.ramScope = (value === "full" || value === "compact") ? value : "balanced";
    } else if (featureKey === "satPrecache") {
      next.satPrecache = Boolean(value);
    } else if (featureKey === "nexoWakeWord") {
      next.nexoWakeWord = Boolean(value);
    } else if (featureKey === "mqttRadio") {
      next.mqttRadio = Boolean(value);
    } else if (featureKey === "sensors") {
      next.sensors = Boolean(value);
    } else {
      return Object.assign({}, currentColeteState);
    }
    next.profileId = detectMatchingProfileId(next);
    persistColeteState(next);
    applyRealSubsystemChanges(next, { explicitAction: true, syncWakeWord: featureKey === "nexoWakeWord" });
    syncColeteUi();
    refreshPerformanceDiagnostics();
    return Object.assign({}, next);
  }

  global.azApplyColeteProfile = applyColeteProfile;
  global.azSetModularFeature = setModularFeature;
  global.azRefreshPerformanceDiagnostics = refreshPerformanceDiagnostics;
  global.AzColeteModular = {
    PROFILES: COLETE_PROFILES,
    getState: function () { return Object.assign({}, currentColeteState); },
    applyProfile: applyColeteProfile,
    setFeature: setModularFeature,
    syncUi: syncColeteUi,
    refreshDiagnostics: refreshPerformanceDiagnostics,
    trimRamData: trimVolatileRamData
  };

  if (typeof document !== "undefined") {
    const bootColete = function () {
      syncPerfUi();
      applyRealSubsystemChanges(currentColeteState, { explicitAction: false, syncWakeWord: false });
      syncColeteUi();
      refreshPerformanceDiagnostics();
    };
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", bootColete);
    } else {
      bootColete();
    }
  } else {
    syncPerfUi();
  }
})(typeof window !== "undefined" ? window : globalThis);
