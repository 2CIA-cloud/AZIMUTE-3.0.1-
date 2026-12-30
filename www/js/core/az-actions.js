/**
 * AZIMUTE - Catálogo Central de Ações e Configuração de Gatilhos
 * Separa Comandos (Gatilhos) de Resultados (Ações) com persistência espelhada
 * entre localStorage e Android SharedPreferences (az_shortcuts_config_v1).
 */
(function (global) {
  "use strict";

  const STORAGE_KEY = "az_shortcuts_config_v1";

  const ACTIONS_CATALOG = [
    { id: "quick_pin", label: "Pin Rápido" },
    { id: "mapper_toggle", label: "Mapeador (Iniciar/Encerrar)" },
    { id: "anote", label: "ANOTE (Voz para Texto)" },
    { id: "flashlight", label: "Lanterna (Flash)" },
    { id: "hospital_route", label: "Rota Hospital" },
    { id: "none", label: "Desativado / Nada" },
    { id: "empty", label: "Vazio (Ocultar botão)" }
  ];

  const BUILTIN_PROFILES = {
    padrao: {
      id: "padrao",
      name: "Padrão",
      builtin: true,
      lock_btn_1: "quick_pin",
      lock_btn_2: "anote",
      lock_btn_3: "flashlight",
      lock_btn_4: "empty",
      lock_btn_1_enabled: true,
      lock_btn_2_enabled: true,
      lock_btn_3_enabled: true,
      lock_btn_4_enabled: true,
      lock_protecao: "dois_toques",
      vol_1_pulso: "quick_pin",
      vol_2_pulsos: "mapper_toggle",
      vol_segurar: "anote",
      balancar_3x: "hospital_route"
    },
    becos: {
      id: "becos",
      name: "Becos",
      builtin: true,
      lock_btn_1: "mapper_toggle",
      lock_btn_2: "quick_pin",
      lock_btn_3: "flashlight",
      lock_btn_4: "anote",
      lock_btn_1_enabled: true,
      lock_btn_2_enabled: true,
      lock_btn_3_enabled: true,
      lock_btn_4_enabled: true,
      lock_protecao: "dois_toques",
      vol_1_pulso: "quick_pin",
      vol_2_pulsos: "mapper_toggle",
      vol_segurar: "anote",
      balancar_3x: "hospital_route"
    },
    noturno: {
      id: "noturno",
      name: "Noturno",
      builtin: true,
      lock_btn_1: "flashlight",
      lock_btn_2: "quick_pin",
      lock_btn_3: "anote",
      lock_btn_4: "hospital_route",
      lock_btn_1_enabled: true,
      lock_btn_2_enabled: true,
      lock_btn_3_enabled: true,
      lock_btn_4_enabled: true,
      lock_protecao: "painel_segurar",
      vol_1_pulso: "flashlight",
      vol_2_pulsos: "quick_pin",
      vol_segurar: "anote",
      balancar_3x: "hospital_route"
    }
  };

  const DEFAULT_CONFIG = {
    active_profile: "padrao",
    custom_profiles: {},
    lock_btn_1: "quick_pin",
    lock_btn_2: "anote",
    lock_btn_3: "flashlight",
    lock_btn_4: "empty",
    lock_btn_1_enabled: true,
    lock_btn_2_enabled: true,
    lock_btn_3_enabled: true,
    lock_btn_4_enabled: true,
    lock_protecao: "dois_toques",
    vol_1_pulso: "quick_pin",
    vol_1_pulso_enabled: true,
    vol_2_pulsos: "mapper_toggle",
    vol_2_pulsos_enabled: true,
    vol_segurar: "anote",
    vol_segurar_enabled: true,
    balancar_3x: "hospital_route",
    balancar_3x_enabled: true,
    duplo_pulso_ms: 350,
    segurar_ms: 900,
    anote_silencio_ms: 2500,
    balancar_sensibilidade: "media",
    anti_repique_ms: 600
  };

  function sanitizeActionId(val, fallback) {
    const allowed = ACTIONS_CATALOG.map(function (a) { return a.id; });
    return allowed.indexOf(val) >= 0 ? val : fallback;
  }

  function sanitizeConfig(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const cfg = Object.assign({}, DEFAULT_CONFIG);
    cfg.active_profile = typeof src.active_profile === "string" && src.active_profile ? src.active_profile : "padrao";
    cfg.custom_profiles = src.custom_profiles && typeof src.custom_profiles === "object" ? src.custom_profiles : {};
    cfg.lock_btn_1 = sanitizeActionId(src.lock_btn_1, DEFAULT_CONFIG.lock_btn_1);
    cfg.lock_btn_2 = sanitizeActionId(src.lock_btn_2, DEFAULT_CONFIG.lock_btn_2);
    cfg.lock_btn_3 = sanitizeActionId(src.lock_btn_3, DEFAULT_CONFIG.lock_btn_3);
    cfg.lock_btn_4 = sanitizeActionId(src.lock_btn_4, DEFAULT_CONFIG.lock_btn_4);
    cfg.lock_btn_1_enabled = src.lock_btn_1_enabled !== false;
    cfg.lock_btn_2_enabled = src.lock_btn_2_enabled !== false;
    cfg.lock_btn_3_enabled = src.lock_btn_3_enabled !== false;
    cfg.lock_btn_4_enabled = src.lock_btn_4_enabled !== false;
    cfg.lock_protecao = src.lock_protecao === "painel_segurar" ? "painel_segurar" : "dois_toques";
    cfg.vol_1_pulso = sanitizeActionId(src.vol_1_pulso, DEFAULT_CONFIG.vol_1_pulso);
    cfg.vol_2_pulsos = sanitizeActionId(src.vol_2_pulsos, DEFAULT_CONFIG.vol_2_pulsos);
    cfg.vol_segurar = sanitizeActionId(src.vol_segurar, DEFAULT_CONFIG.vol_segurar);
    cfg.balancar_3x = sanitizeActionId(src.balancar_3x, DEFAULT_CONFIG.balancar_3x);
    cfg.vol_1_pulso_enabled = src.vol_1_pulso_enabled !== false;
    cfg.vol_2_pulsos_enabled = src.vol_2_pulsos_enabled !== false;
    cfg.vol_segurar_enabled = src.vol_segurar_enabled !== false;
    cfg.balancar_3x_enabled = src.balancar_3x_enabled !== false;
    cfg.duplo_pulso_ms = [320, 350, 400].indexOf(Number(src.duplo_pulso_ms)) >= 0 ? Number(src.duplo_pulso_ms) : 350;
    cfg.segurar_ms = [900, 1100, 1300].indexOf(Number(src.segurar_ms)) >= 0 ? Number(src.segurar_ms) : 900;
    cfg.anote_silencio_ms = [0, 2500, 3000].indexOf(Number(src.anote_silencio_ms)) >= 0 ? Number(src.anote_silencio_ms) : 2500;
    cfg.balancar_sensibilidade = ["baixa", "media", "alta"].indexOf(src.balancar_sensibilidade) >= 0 ? src.balancar_sensibilidade : "media";
    cfg.anti_repique_ms = Number.isFinite(Number(src.anti_repique_ms)) ? Math.max(300, Math.min(2000, Number(src.anti_repique_ms))) : 600;
    return cfg;
  }

  function loadConfig() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(STORAGE_KEY);
      if (raw) return sanitizeConfig(JSON.parse(raw));
    } catch (_) {}
    return sanitizeConfig(DEFAULT_CONFIG);
  }

  async function saveConfig(patch) {
    const merged = sanitizeConfig(Object.assign({}, loadConfig(), patch || {}));
    try {
      if (global.localStorage) {
        global.localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
      }
    } catch (_) {}
    try {
      const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (plug && typeof plug.setShortcutsConfig === "function") {
        await plug.setShortcutsConfig({ configJson: JSON.stringify(merged) });
      }
    } catch (_) {}
    if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") {
      try { global.dispatchEvent(new global.CustomEvent("az:shortcuts-config-changed", { detail: merged })); } catch (_) {}
    }
    return merged;
  }

  async function hydrateFromNative() {
    try {
      const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (plug && typeof plug.getShortcutsConfig === "function") {
        const res = await plug.getShortcutsConfig();
        if (res && res.configJson) {
          const parsed = sanitizeConfig(JSON.parse(res.configJson));
          if (global.localStorage) global.localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
          return parsed;
        }
      }
    } catch (_) {}
    return loadConfig();
  }

  function vibrateForAction(actionId) {
    try {
      if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
      if (actionId === "quick_pin") navigator.vibrate([70, 80, 70]);
      else if (actionId === "mapper_toggle") navigator.vibrate([260]);
      else if (actionId === "anote") navigator.vibrate([90]);
      else if (actionId === "flashlight") navigator.vibrate([60]);
      else if (actionId === "hospital_route") navigator.vibrate([120, 70, 120]);
    } catch (_) {}
  }

  async function executeAction(actionId, sourceTrigger) {
    const id = sanitizeActionId(actionId, "none");
    if (id === "none") return { ok: false, skipped: true };
    vibrateForAction(id);

    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (id === "quick_pin") {
      if (plug && typeof plug.triggerCatalogAction === "function") {
        return await plug.triggerCatalogAction({ action: "quick_pin", source: sourceTrigger || "js" });
      }
      if (typeof global.showToast === "function") global.showToast("Pin rápido disponível no APK Android.");
      return { ok: false };
    }
    if (id === "mapper_toggle") {
      if (plug && typeof plug.triggerCatalogAction === "function") {
        return await plug.triggerCatalogAction({ action: "mapper_toggle", source: sourceTrigger || "js" });
      }
      if (global.AzMapeador && typeof global.AzMapeador.startRecording === "function") {
        global.AzMapeador.startRecording();
        return { ok: true };
      }
      return { ok: false };
    }
    if (id === "anote") {
      if (plug && typeof plug.triggerCatalogAction === "function") {
        return await plug.triggerCatalogAction({ action: "anote", source: sourceTrigger || "js" });
      }
      if (global.AzAnoteUi && typeof global.AzAnoteUi.startWebCapture === "function") {
        global.AzAnoteUi.startWebCapture();
        return { ok: true };
      }
      return { ok: false };
    }
    if (id === "flashlight") {
      if (plug && typeof plug.triggerCatalogAction === "function") {
        return await plug.triggerCatalogAction({ action: "flashlight", source: sourceTrigger || "js" });
      }
      if (typeof global.showToast === "function") global.showToast("Lanterna disponível no APK Android.");
      return { ok: false };
    }
    if (id === "hospital_route") {
      if (global.AzShakeAction && typeof global.AzShakeAction.executeHospitalRoute === "function") {
        global.AzShakeAction.executeHospitalRoute();
        return { ok: true };
      }
      if (global.AzShakeAction && typeof global.AzShakeAction.triggerMode === "function") {
        global.AzShakeAction.triggerMode("hospital", sourceTrigger || "catalog");
        return { ok: true };
      }
      return { ok: false };
    }
    return { ok: false };
  }

  function getAllProfiles() {
    const cfg = loadConfig();
    const list = Object.keys(BUILTIN_PROFILES).map(function (k) { return BUILTIN_PROFILES[k]; });
    const custom = cfg.custom_profiles || {};
    Object.keys(custom).forEach(function (k) {
      if (custom[k] && custom[k].name) list.push(custom[k]);
    });
    return list;
  }

  async function applyProfile(profileId) {
    const cfg = loadConfig();
    const preset = BUILTIN_PROFILES[profileId] || (cfg.custom_profiles && cfg.custom_profiles[profileId]);
    if (!preset) return cfg;
    return await saveConfig({
      active_profile: profileId,
      lock_btn_1: preset.lock_btn_1,
      lock_btn_2: preset.lock_btn_2,
      lock_btn_3: preset.lock_btn_3,
      lock_btn_4: preset.lock_btn_4 || "empty",
      lock_btn_1_enabled: preset.lock_btn_1_enabled !== false,
      lock_btn_2_enabled: preset.lock_btn_2_enabled !== false,
      lock_btn_3_enabled: preset.lock_btn_3_enabled !== false,
      lock_btn_4_enabled: preset.lock_btn_4_enabled !== false,
      lock_protecao: preset.lock_protecao || "dois_toques",
      vol_1_pulso: preset.vol_1_pulso,
      vol_2_pulsos: preset.vol_2_pulsos,
      vol_segurar: preset.vol_segurar,
      balancar_3x: preset.balancar_3x
    });
  }

  async function saveCustomProfile(name) {
    const cleanName = String(name || "").trim();
    if (!cleanName) return null;
    const cfg = loadConfig();
    const id = "custom_" + Date.now().toString(36);
    const custom = Object.assign({}, cfg.custom_profiles || {});
    custom[id] = {
      id: id,
      name: cleanName,
      builtin: false,
      lock_btn_1: cfg.lock_btn_1,
      lock_btn_2: cfg.lock_btn_2,
      lock_btn_3: cfg.lock_btn_3,
      lock_btn_4: cfg.lock_btn_4,
      lock_btn_1_enabled: cfg.lock_btn_1_enabled,
      lock_btn_2_enabled: cfg.lock_btn_2_enabled,
      lock_btn_3_enabled: cfg.lock_btn_3_enabled,
      lock_btn_4_enabled: cfg.lock_btn_4_enabled,
      lock_protecao: cfg.lock_protecao,
      vol_1_pulso: cfg.vol_1_pulso,
      vol_2_pulsos: cfg.vol_2_pulsos,
      vol_segurar: cfg.vol_segurar,
      balancar_3x: cfg.balancar_3x
    };
    await saveConfig({ active_profile: id, custom_profiles: custom });
    return custom[id];
  }

  global.AzActionsCatalog = {
    STORAGE_KEY: STORAGE_KEY,
    ACTIONS_CATALOG: ACTIONS_CATALOG,
    BUILTIN_PROFILES: BUILTIN_PROFILES,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    sanitizeConfig: sanitizeConfig,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    hydrateFromNative: hydrateFromNative,
    getAllProfiles: getAllProfiles,
    applyProfile: applyProfile,
    saveCustomProfile: saveCustomProfile,
    vibrateForAction: vibrateForAction,
    executeAction: executeAction
  };
})(typeof window !== "undefined" ? window : globalThis);
