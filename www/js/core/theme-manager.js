/* ==========================================================================
   AZIMUTE — www/js/core/theme-manager.js
   Gerenciador leve de temas (A1, A2, B2, B4, C2) e alternancia por horario
   ========================================================================== */
(function (global) {
  "use strict";

  var STORAGE_KEY = "azimute_theme_v1";
  var NIGHT_THEMES = { a1: true, a2: true, b2: true, b4: true };
  var THEMES = [
    {
      id: "a1",
      code: "A1",
      name: "Carbono & Latão Discreto",
      kind: "Noturno",
      themeColor: "#0D0D0D",
      swatches: ["#0D0D0D", "#141414", "#C5A869"]
    },
    {
      id: "a2",
      code: "A2",
      name: "Ardósia Aviônica Neutra",
      kind: "Noturno",
      themeColor: "#0A0D10",
      swatches: ["#0A0D10", "#12171D", "#D4A74A"]
    },
    {
      id: "b2",
      code: "B2",
      name: "Ardósia Aviônica + Âmbar",
      kind: "Noturno",
      themeColor: "#0A0D10",
      swatches: ["#0A0D10", "#1A2129", "#D4A74A"]
    },
    {
      id: "b4",
      code: "B4",
      name: "Sálvia-Oliva Fosca",
      kind: "Noturno",
      themeColor: "#060708",
      swatches: ["#060708", "#0E1113", "#8FA882"]
    },
    {
      id: "c2",
      code: "C2",
      name: "Papel Cartográfico Mineral & Oliva",
      kind: "Diurno / Sol Forte",
      themeColor: "#E6E2D6",
      swatches: ["#E6E2D6", "#F2EFE6", "#4A5D3F"]
    }
  ];

  var THEME_MAP = {};
  THEMES.forEach(function (t) { THEME_MAP[t.id] = t; });

  function normalizeThemeId(rawId) {
    var id = String(rawId || "").trim().toLowerCase();
    if (id === "day") id = "c2";
    return THEME_MAP[id] ? id : "a1";
  }

  function defaultState() {
    return {
      theme: "a1",
      nightTheme: "a1",
      autoMode: "off",
      dayStart: "06:00",
      dayEnd: "17:45"
    };
  }

  function loadState() {
    var base = defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return base;
      var trimmed = raw.trim();
      if (trimmed.charAt(0) === "{") {
        var parsed = JSON.parse(trimmed);
        if (parsed && typeof parsed === "object") {
          base.theme = normalizeThemeId(parsed.theme || parsed.id || parsed.active);
          var nt = normalizeThemeId(parsed.nightTheme);
          base.nightTheme = NIGHT_THEMES[nt] ? nt : "a1";
          base.autoMode = parsed.autoMode === "schedule" ? "schedule" : "off";
          if (typeof parsed.dayStart === "string" && /^\d{2}:\d{2}$/.test(parsed.dayStart)) {
            base.dayStart = parsed.dayStart;
          }
          if (typeof parsed.dayEnd === "string" && /^\d{2}:\d{2}$/.test(parsed.dayEnd)) {
            base.dayEnd = parsed.dayEnd;
          }
        }
      } else {
        var single = normalizeThemeId(trimmed);
        base.theme = single;
        if (NIGHT_THEMES[single]) base.nightTheme = single;
      }
    } catch (_) {}
    return base;
  }

  var state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function parseMinutes(hhmm, fallbackMin) {
    var m = /^(\d{2}):(\d{2})$/.exec(String(hhmm || ""));
    if (!m) return fallbackMin;
    return parseInt(m[1], 10) * 60 + parseInt(m[2], 10);
  }

  function resolveScheduledTheme(nowDate) {
    var d = nowDate || new Date();
    var mins = d.getHours() * 60 + d.getMinutes();
    var startMin = parseMinutes(state.dayStart, 6 * 60);
    var endMin = parseMinutes(state.dayEnd, 17 * 60 + 45);
    var isDay = mins >= startMin && mins < endMin;
    return isDay ? "c2" : (NIGHT_THEMES[state.nightTheme] ? state.nightTheme : "a1");
  }

  function getActiveThemeId() {
    return state.autoMode === "schedule" ? resolveScheduledTheme() : normalizeThemeId(state.theme);
  }

  function apply(themeId) {
    var id = normalizeThemeId(themeId);
    var metaInfo = THEME_MAP[id] || THEME_MAP.a1;
    var root = document.documentElement;
    if (root) root.setAttribute("data-theme", id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", metaInfo.themeColor);
    try {
      global.dispatchEvent(new CustomEvent("az:theme-change", {
        detail: {
          theme: id,
          nightTheme: state.nightTheme,
          autoMode: state.autoMode
        }
      }));
    } catch (_) {}
    return id;
  }

  function setTheme(themeId) {
    var id = normalizeThemeId(themeId);
    state.theme = id;
    if (NIGHT_THEMES[id]) state.nightTheme = id;
    state.autoMode = "off";
    saveState();
    apply(id);
    renderControls();
    return id;
  }

  function setAutoMode(mode) {
    state.autoMode = mode === "schedule" ? "schedule" : "off";
    saveState();
    var target = getActiveThemeId();
    apply(target);
    renderControls();
    return state.autoMode;
  }

  function syncNow() {
    if (state.autoMode !== "schedule") return getActiveThemeId();
    var target = resolveScheduledTheme();
    var current = document.documentElement ? document.documentElement.getAttribute("data-theme") : "";
    if (current !== target) {
      apply(target);
      renderControls();
    }
    return target;
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function updateSubtitle() {
    var sub = document.getElementById("azCfgThemeSub");
    if (!sub) return;
    var activeId = getActiveThemeId();
    var info = THEME_MAP[activeId] || THEME_MAP.a1;
    sub.textContent = info.code + " • " + info.name + (state.autoMode === "schedule" ? " (Automático)" : "");
  }

  function renderControls() {
    updateSubtitle();
    var host = document.getElementById("azThemeOptionsHost");
    if (!host) return;

    var activeId = getActiveThemeId();
    var isAuto = state.autoMode === "schedule";
    var nightInfo = THEME_MAP[state.nightTheme] || THEME_MAP.a1;

    var rowsHtml = THEMES.map(function (t) {
      var isSelected = activeId === t.id;
      var isNightPref = isAuto && state.nightTheme === t.id;
      var dots = t.swatches.map(function (hex) {
        return '<span style="display:inline-block;width:12px;height:12px;border-radius:50%;background:' + hex + ';border:1px solid var(--az-border-subtle,rgba(255,255,255,0.14));flex-shrink:0;"></span>';
      }).join("");
      var badgeTxt = isSelected ? "Ativo" : (isNightPref ? "Noite" : "");
      return [
        '<button type="button" data-az-theme-pick="' + esc(t.id) + '" class="az-row w-full px-3 py-2.5 justify-between gap-3 text-left cursor-pointer bg-transparent hover:bg-[var(--az-surface-elevated)] transition-colors">',
        '  <div class="flex items-center gap-3 min-w-0">',
        '    <span class="inline-flex items-center gap-1 shrink-0">' + dots + '</span>',
        '    <div class="min-w-0">',
        '      <div class="text-xs font-semibold text-[var(--az-text-primary)] truncate">' + esc(t.code + " — " + t.name) + '</div>',
        '      <div class="text-xs text-[var(--az-text-muted)] truncate">' + esc(t.kind) + '</div>',
        '    </div>',
        '  </div>',
        (badgeTxt
          ? '  <span class="az-badge bg-[var(--az-accent-soft)] text-[var(--az-accent)]">' + esc(badgeTxt) + '</span>'
          : '  <span class="text-xs text-[var(--az-text-muted)] shrink-0">Selecionar</span>'),
        '</button>'
      ].join("");
    }).join("");

    host.innerHTML = [
      '<div class="az-card overflow-hidden">',
      rowsHtml,
      '</div>',
      '<div class="az-card-elev p-3 mt-2.5 flex items-center justify-between gap-3">',
      '  <div class="min-w-0">',
      '    <div class="text-xs font-semibold text-[var(--az-text-primary)]">Alternância automática (Claro/Escuro)</div>',
      '    <div class="text-xs text-[var(--az-text-muted)] mt-0.5">' + esc(state.dayStart + "–" + state.dayEnd + " → Diurno C2 | Noite → " + nightInfo.code) + '</div>',
      '  </div>',
      '  <button type="button" id="azThemeAutoToggleBtn" class="' + (isAuto ? "az-btn-primary" : "az-btn-ghost") + ' shrink-0">' + (isAuto ? "Desativar" : "Ativar") + '</button>',
      '</div>'
    ].join("");

    host.querySelectorAll("[data-az-theme-pick]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setTheme(btn.getAttribute("data-az-theme-pick"));
      });
    });

    var autoBtn = document.getElementById("azThemeAutoToggleBtn");
    if (autoBtn) {
      autoBtn.addEventListener("click", function () {
        setAutoMode(state.autoMode === "schedule" ? "off" : "schedule");
      });
    }
  }

  function init() {
    apply(getActiveThemeId());
    renderControls();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }

  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) syncNow();
  });

  global.setInterval(syncNow, 60000);

  global.AzTheme = {
    THEMES: THEMES,
    getState: function () { return Object.assign({}, state); },
    getActiveTheme: getActiveThemeId,
    apply: apply,
    setTheme: setTheme,
    setAutoMode: setAutoMode,
    syncNow: syncNow,
    renderControls: renderControls
  };
})(window);
