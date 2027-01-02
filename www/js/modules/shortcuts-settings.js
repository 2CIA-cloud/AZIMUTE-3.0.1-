/**
 * AZIMUTE - Ajustes -> Atalhos e Sensores + Lista de Notas ANOTE
 */
(function (global) {
  "use strict";

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderActionOptions(selected) {
    const catalog = (global.AzActionsCatalog && global.AzActionsCatalog.ACTIONS_CATALOG) || [];
    return catalog.map(function (a) {
      return '<option value="' + escapeHtml(a.id) + '"' + (a.id === selected ? " selected" : "") + '>' + escapeHtml(a.label) + '</option>';
    }).join("");
  }

  function renderTriggerRow(cfg, key, enabledKey, title) {
    const enabled = cfg[enabledKey] !== false;
    const val = cfg[key] || "none";
    return [
      '<div class="bg-[#161616] border border-[rgba(255,255,255,0.08)] rounded-xl p-3 space-y-2">',
      '  <div class="flex items-center justify-between gap-2">',
      '    <span class="text-xs font-bold text-[#F2F2F2]">' + escapeHtml(title) + '</span>',
      '    <input type="checkbox" data-trig-en="' + escapeHtml(enabledKey) + '"' + (enabled ? " checked" : "") + ' class="w-4 h-4 accent-[#C5A869] cursor-pointer" />',
      '  </div>',
      '  <select data-trig-act="' + escapeHtml(key) + '" class="w-full min-h-[40px] px-3 py-2 bg-[#0D0D0D] text-[#F2F2F2] text-xs font-semibold rounded-lg border border-[rgba(255,255,255,0.08)] cursor-pointer">',
      renderActionOptions(val),
      '  </select>',
      '</div>'
    ].join("");
  }

  function renderAnoteNotesList() {
    const box = document.getElementById("azAnoteNotesListBox");
    if (!box || !global.AzAnoteParser) return;
    const notes = global.AzAnoteParser.loadNotes();
    if (!notes.length) {
      box.innerHTML = '<div class="text-xs text-[#8A8A8A] py-2">Nenhuma nota ANOTE gravada ainda.</div>';
      return;
    }
    box.innerHTML = notes.map(function (n) {
      const dt = new Date(n.ts || Date.now()).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
      const gpsTxt = (Number.isFinite(n.lat) && Number.isFinite(n.lng))
        ? (n.lat.toFixed(5) + ", " + n.lng.toFixed(5) + (n.precisao ? " (±" + n.precisao + " m)" : ""))
        : "GPS indisponível";
      return [
        '<div class="bg-[#161616] border border-[rgba(255,255,255,0.08)] rounded-xl p-3 space-y-1.5">',
        '  <div class="flex items-center justify-between gap-2">',
        '    <span class="text-sm font-bold text-[#C5A869]">' + escapeHtml(n.extracted) + '</span>',
        '    <button type="button" data-anote-copy="' + escapeHtml(n.id) + '" class="px-2.5 py-1 rounded-lg bg-[#1F1F1F] text-[#F2F2F2] text-xs font-semibold cursor-pointer">Copiar</button>',
        '  </div>',
        n.warning ? ('  <div class="text-xs font-semibold text-[#C95B5B]">' + escapeHtml(n.warning) + '</div>') : '',
        n.original ? ('  <div class="text-xs text-[#A8A8A8]">Original: ' + escapeHtml(n.original) + '</div>') : '',
        '  <div class="text-xs text-[#8A8A8A]">' + escapeHtml(dt + " • " + gpsTxt) + '</div>',
        '  <div class="flex items-center gap-2 pt-1">',
        n.audioPath ? ('    <button type="button" data-anote-play="' + escapeHtml(n.id) + '" class="px-3 py-1.5 rounded-lg bg-[#1F1F1F] text-[#C5A869] text-xs font-semibold cursor-pointer">Ouvir áudio bruto</button>') : '',
        '    <button type="button" data-anote-del="' + escapeHtml(n.id) + '" class="px-2.5 py-1.5 rounded-lg bg-[#1F1F1F] text-[#C95B5B] text-xs font-semibold cursor-pointer">Apagar</button>',
        '  </div>',
        '</div>'
      ].join("");
    }).join("");

    box.querySelectorAll("button[data-anote-copy]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-anote-copy");
        const found = notes.find(function (x) { return x.id === id; });
        if (!found) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(found.extracted || "").catch(function () {});
        }
        if (typeof global.showToast === "function") global.showToast("Copiado: " + found.extracted);
      });
    });

    box.querySelectorAll("button[data-anote-play]").forEach(function (btn) {
      btn.addEventListener("click", async function () {
        const id = btn.getAttribute("data-anote-play");
        const found = notes.find(function (x) { return x.id === id; });
        if (!found || !found.audioPath) return;
        const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
        if (!plug || typeof plug.readAnoteAudioBase64 !== "function") return;
        try {
          const res = await plug.readAnoteAudioBase64({ path: found.audioPath });
          if (res && res.base64) {
            const audio = new Audio("data:" + (res.mime || "audio/wav") + ";base64," + res.base64);
            audio.play().catch(function () {});
          }
        } catch (_) {
          if (typeof global.showToast === "function") global.showToast("Não foi possível reproduzir o áudio.");
        }
      });
    });

    box.querySelectorAll("button[data-anote-del]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const id = btn.getAttribute("data-anote-del");
        const next = global.AzAnoteParser.loadNotes().filter(function (x) { return x.id !== id; });
        global.AzAnoteParser.saveNotes(next);
        renderAnoteNotesList();
      });
    });
  }

  async function renderShortcutsSettings() {
    const root = document.getElementById("azShortcutsSensorsHost");
    if (!root || !global.AzActionsCatalog) return;

    const cfg = await global.AzActionsCatalog.hydrateFromNative();
    let perms = { accessibilityEnabled: false, micGranted: false, notifGranted: false, bgLocGranted: false };
    let sensors = { gyroscope: false, magnetometer: false, proximity: false, light: false, barometer: false };

    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (plug) {
      try {
        if (typeof plug.getShortcutsConfig === "function") {
          const r = await plug.getShortcutsConfig();
          if (r) {
            perms.accessibilityEnabled = Boolean(r.accessibilityEnabled);
            perms.micGranted = Boolean(r.micGranted);
            perms.notifGranted = Boolean(r.notifGranted);
            perms.bgLocGranted = Boolean(r.bgLocGranted);
          }
        }
        if (typeof plug.getDeviceSensorsSupport === "function") {
          const s = await plug.getDeviceSensorsSupport();
          if (s) sensors = s;
        }
      } catch (_) {}
    }

    function permBadge(ok, label, btnId, btnText) {
      const statusTxt = ok ? "Ativo" : "Pendente";
      const statusCls = ok ? "text-[#C5A869]" : "text-[#C95B5B]";
      return [
        '<div class="flex items-center justify-between gap-2 bg-[#161616] border border-[rgba(255,255,255,0.08)] rounded-xl px-3 py-2.5">',
        '  <div>',
        '    <div class="text-xs font-bold text-[#F2F2F2]">' + escapeHtml(label) + '</div>',
        '    <div class="text-xs font-semibold ' + statusCls + '">' + statusTxt + '</div>',
        '  </div>',
        '  <button type="button" id="' + escapeHtml(btnId) + '" class="min-h-[36px] px-3 py-1.5 rounded-lg bg-[#1F1F1F] text-[#C5A869] text-xs font-bold cursor-pointer">' + escapeHtml(btnText) + '</button>',
        '</div>'
      ].join("");
    }

    function accSection(id, title, subtitle, innerHtml) {
      return [
        '<div class="bg-transparent">',
        '  <button type="button" data-az-sc-acc="' + escapeHtml(id) + '" class="w-full min-h-[44px] px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[#19191D] transition-colors">',
        '    <div class="min-w-0">',
        '      <div class="text-xs font-bold text-[#C5A869]">' + escapeHtml(title) + '</div>',
        '      <div class="text-xs text-[#A8A8A8] truncate">' + escapeHtml(subtitle) + '</div>',
        '    </div>',
        '    <span data-az-sc-arr="' + escapeHtml(id) + '" class="text-xs font-semibold text-[#A8A8A8] shrink-0">Abrir</span>',
        '  </button>',
        '  <div id="' + escapeHtml(id) + '" class="hidden px-3 pb-3 pt-2 border-t border-[var(--az-divider,rgba(255,255,255,0.06))] space-y-2.5 bg-[#0D0D0D]/40">',
        innerHtml,
        '  </div>',
        '</div>'
      ].join("");
    }

    const activePermsCount = [perms.accessibilityEnabled, perms.micGranted, perms.notifGranted, perms.bgLocGranted].filter(Boolean).length;
    const permsHtml = [
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">',
      permBadge(perms.accessibilityEnabled, "Serviço de Acessibilidade", "azPermAccBtn", "Configurar"),
      permBadge(perms.micGranted, "Microfone (ANOTE)", "azPermMicBtn", "Configurar"),
      permBadge(perms.notifGranted, "Notificações", "azPermNotifBtn", "Configurar"),
      permBadge(perms.bgLocGranted, "Localização em 2º Plano", "azPermLocBtn", "Configurar"),
      '</div>',
      '<div class="text-xs text-[#A8A8A8] bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] rounded-lg p-2">Desative o atalho padrão de acessibilidade nas teclas de volume do Android para evitar conflito com Volume + e −.</div>'
    ].join("");

    const triggersHtml = [
      '<div class="bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] rounded-xl p-2.5 space-y-2">',
      '  <div class="flex items-center justify-between gap-2">',
      '    <span class="text-xs font-bold text-[#F2F2F2]">Perfil Ativo</span>',
      '    <button type="button" id="azNewProfileBtn" class="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#1F1F1F] text-[#C5A869] text-xs font-bold cursor-pointer">+ Novo Perfil</button>',
      '  </div>',
      '  <select id="azProfileSelect" class="w-full min-h-[38px] px-2.5 py-1.5 bg-[#161616] text-[#F2F2F2] text-xs font-semibold rounded-lg border border-[rgba(255,255,255,0.08)] cursor-pointer">',
      global.AzActionsCatalog.getAllProfiles().map(function (pr) {
        return '<option value="' + escapeHtml(pr.id) + '"' + (pr.id === cfg.active_profile ? ' selected' : '') + '>' + escapeHtml(pr.name) + '</option>';
      }).join(""),
      '  </select>',
      '</div>',
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">',
      renderTriggerRow(cfg, "lock_btn_1", "lock_btn_1_enabled", "Botão 1 (Tela de Bloqueio)"),
      renderTriggerRow(cfg, "lock_btn_2", "lock_btn_2_enabled", "Botão 2 (Tela de Bloqueio)"),
      renderTriggerRow(cfg, "lock_btn_3", "lock_btn_3_enabled", "Botão 3 (Tela de Bloqueio)"),
      renderTriggerRow(cfg, "lock_btn_4", "lock_btn_4_enabled", "Botão 4 (Tela de Bloqueio)"),
      renderTriggerRow(cfg, "vol_1_pulso", "vol_1_pulso_enabled", "Volume + e − · 1 pulso curto"),
      renderTriggerRow(cfg, "vol_2_pulsos", "vol_2_pulsos_enabled", "Volume + e − · 2 pulsos curtos"),
      renderTriggerRow(cfg, "vol_segurar", "vol_segurar_enabled", "Volume + e − · Segurar"),
      renderTriggerRow(cfg, "balancar_3x", "balancar_3x_enabled", "Balançar 3x (Acelerômetro)"),
      '</div>'
    ].join("");

    const fineTuneHtml = [
      '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">',
      '  <div>',
      '    <label class="text-xs font-semibold text-[#A8A8A8] block mb-1">Proteção do card na tela de bloqueio</label>',
      '    <select id="azCfgLockProt" class="w-full min-h-[38px] px-2.5 bg-[#0D0D0D] text-[#F2F2F2] text-xs rounded-lg border border-[rgba(255,255,255,0.08)]">',
      '      <option value="dois_toques"' + (cfg.lock_protecao === "dois_toques" ? " selected" : "") + '>Confirmação em 2 toques (Padrão)</option>',
      '      <option value="painel_segurar"' + (cfg.lock_protecao === "painel_segurar" ? " selected" : "") + '>Painel rápido segurar (sobre bloqueio)</option>',
      '    </select>',
      '  </div>',
      '  <div>',
      '    <label class="text-xs font-semibold text-[#A8A8A8] block mb-1">Janela do 2º pulso</label>',
      '    <select id="azCfgDoubleMs" class="w-full min-h-[38px] px-2.5 bg-[#0D0D0D] text-[#F2F2F2] text-xs rounded-lg border border-[rgba(255,255,255,0.08)]">',
      '      <option value="320"' + (cfg.duplo_pulso_ms === 320 ? " selected" : "") + '>320 ms</option>',
      '      <option value="350"' + (cfg.duplo_pulso_ms === 350 ? " selected" : "") + '>350 ms (Padrão)</option>',
      '      <option value="400"' + (cfg.duplo_pulso_ms === 400 ? " selected" : "") + '>400 ms</option>',
      '    </select>',
      '  </div>',
      '  <div>',
      '    <label class="text-xs font-semibold text-[#A8A8A8] block mb-1">Tempo para acionar segurar</label>',
      '    <select id="azCfgHoldMs" class="w-full min-h-[38px] px-2.5 bg-[#0D0D0D] text-[#F2F2F2] text-xs rounded-lg border border-[rgba(255,255,255,0.08)]">',
      '      <option value="900"' + (cfg.segurar_ms === 900 ? " selected" : "") + '>900 ms (Padrão)</option>',
      '      <option value="1100"' + (cfg.segurar_ms === 1100 ? " selected" : "") + '>1,1 s</option>',
      '      <option value="1300"' + (cfg.segurar_ms === 1300 ? " selected" : "") + '>1,3 s</option>',
      '    </select>',
      '  </div>',
      '  <div>',
      '    <label class="text-xs font-semibold text-[#A8A8A8] block mb-1">Encerrar ANOTE por silêncio</label>',
      '    <select id="azCfgAnoteSil" class="w-full min-h-[38px] px-2.5 bg-[#0D0D0D] text-[#F2F2F2] text-xs rounded-lg border border-[rgba(255,255,255,0.08)]">',
      '      <option value="2500"' + (cfg.anote_silencio_ms === 2500 ? " selected" : "") + '>2,5 s (Padrão)</option>',
      '      <option value="3000"' + (cfg.anote_silencio_ms === 3000 ? " selected" : "") + '>3,0 s</option>',
      '      <option value="0"' + (cfg.anote_silencio_ms === 0 ? " selected" : "") + '>Desligado</option>',
      '    </select>',
      '  </div>',
      '  <div>',
      '    <label class="text-xs font-semibold text-[#A8A8A8] block mb-1">Sensibilidade Balançar 3x</label>',
      '    <select id="azCfgShakeSens" class="w-full min-h-[38px] px-2.5 bg-[#0D0D0D] text-[#F2F2F2] text-xs rounded-lg border border-[rgba(255,255,255,0.08)]">',
      '      <option value="baixa"' + (cfg.balancar_sensibilidade === "baixa" ? " selected" : "") + '>Baixa</option>',
      '      <option value="media"' + (cfg.balancar_sensibilidade === "media" ? " selected" : "") + '>Média (Padrão)</option>',
      '      <option value="alta"' + (cfg.balancar_sensibilidade === "alta" ? " selected" : "") + '>Alta</option>',
      '    </select>',
      '  </div>',
      '</div>',
      '<div class="space-y-1.5">',
      '  <div class="text-xs font-semibold text-[#A8A8A8]">Testar vibração</div>',
      '  <div class="flex flex-wrap gap-1.5">',
      '    <button type="button" data-vib-test="quick_pin" class="px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] text-xs text-[#F2F2F2] cursor-pointer">Pin Rápido</button>',
      '    <button type="button" data-vib-test="mapper_toggle" class="px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] text-xs text-[#F2F2F2] cursor-pointer">Mapeador</button>',
      '    <button type="button" data-vib-test="anote" class="px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] text-xs text-[#F2F2F2] cursor-pointer">ANOTE</button>',
      '    <button type="button" data-vib-test="flashlight" class="px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] text-xs text-[#F2F2F2] cursor-pointer">Lanterna</button>',
      '    <button type="button" data-vib-test="hospital_route" class="px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] text-xs text-[#F2F2F2] cursor-pointer">Rota Hospital</button>',
      '  </div>',
      '</div>'
    ].join("");

    const sensorsHtml = [
      '<div class="grid grid-cols-2 sm:grid-cols-3 gap-2">',
      [
        ["Giroscópio", sensors.gyroscope],
        ["Magnetômetro", sensors.magnetometer],
        ["Proximidade", sensors.proximity],
        ["Luz Ambiente", sensors.light],
        ["Barômetro", sensors.barometer]
      ].map(function (it) {
        return '<div class="bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] rounded-lg px-2.5 py-2 flex items-center justify-between text-xs"><span class="text-[#F2F2F2]">' + it[0] + '</span><span class="' + (it[1] ? 'text-[#C5A869]' : 'text-[#8A8A8A]') + '">' + (it[1] ? 'Ativo' : 'Indisponível') + '</span></div>';
      }).join(""),
      '</div>'
    ].join("");

    const anoteHtml = [
      '<div class="flex items-center justify-between">',
      '  <span class="text-xs text-[#A8A8A8]">Registros locais de voz/texto</span>',
      '  <button type="button" id="azAnoteRefreshBtn" class="px-2.5 py-1 rounded-lg bg-[#0D0D0D] border border-[rgba(255,255,255,0.08)] text-xs text-[#C5A869] cursor-pointer">Atualizar</button>',
      '</div>',
      '<div id="azAnoteNotesListBox" class="space-y-2"></div>'
    ].join("");

    root.innerHTML = [
      '<div class="bg-[#111111] rounded-[var(--az-radius-control,10px)] divide-y divide-[var(--az-divider,rgba(255,255,255,0.06))] overflow-hidden">',
      accSection("azPermAccBody", "Permissões e Sistema", activePermsCount + "/4 ativas", permsHtml),
      accSection("azProfilesAccBody", "Perfis e Gatilhos", "Tela de bloqueio, Volume +/− e Balançar 3x", triggersHtml),
      accSection("azFineTuneBody", "Ajustes Finos e Vibração", "Tempos de pulso, proteção e teste háptico", fineTuneHtml),
      accSection("azSensorsAccBody", "Sensores do Aparelho", "Giroscópio, magnetômetro, proximidade, luz e barômetro", sensorsHtml),
      accSection("azAnoteAccBody", "Notas ANOTE", "Registros salvos offline", anoteHtml),
      '</div>'
    ].join("");

    root.querySelectorAll("button[data-az-sc-acc]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const targetId = btn.getAttribute("data-az-sc-acc");
        const body = document.getElementById(targetId);
        const arr = root.querySelector('[data-az-sc-arr="' + targetId + '"]');
        if (!body) return;
        const hidden = body.classList.toggle("hidden");
        if (arr) arr.textContent = hidden ? "Abrir" : "Fechar";
      });
    });

    // Bindings
    const bindNav = function (id, fn) {
      const el = document.getElementById(id);
      if (el) el.addEventListener("click", fn);
    };
    bindNav("azPermAccBtn", function () {
      if (plug && typeof plug.openAccessibilitySettings === "function") plug.openAccessibilitySettings();
    });
    bindNav("azPermMicBtn", function () {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (s) {
          s.getTracks().forEach(function (t) { t.stop(); });
          renderShortcutsSettings();
        }).catch(function () {});
      }
    });
    bindNav("azPermNotifBtn", function () {
      if (global.AzNotificationHub && typeof global.AzNotificationHub.requestPermission === "function") {
        global.AzNotificationHub.requestPermission();
      }
    });
    bindNav("azPermLocBtn", function () {
      if (plug && typeof plug.openBatteryOptimizationSettings === "function") plug.openBatteryOptimizationSettings();
    });

    const profSel = document.getElementById("azProfileSelect");
    if (profSel) {
      profSel.addEventListener("change", async function () {
        await global.AzActionsCatalog.applyProfile(profSel.value);
        renderShortcutsSettings();
      });
    }
    const newProfBtn = document.getElementById("azNewProfileBtn");
    if (newProfBtn) {
      newProfBtn.addEventListener("click", async function () {
        let name = "";
        if (typeof global.azShowDarkInputModal === "function") {
          name = await global.azShowDarkInputModal({
            title: "Novo Perfil de Atalhos",
            subtitle: "Defina um nome para salvar esta configuração:",
            placeholder: "Ex.: Noturno, Becos",
            confirmLabel: "Criar Perfil"
          });
        } else if (typeof document !== "undefined") {
          name = await new Promise(function (resolve) {
            const ov = document.createElement("div");
            ov.style.cssText = "position:fixed;inset:0;z-index:100095;background:rgba(0,0,0,0.78);display:flex;align-items:center;justify-content:center;padding:16px;";
            ov.innerHTML = '<div style="width:100%;max-width:340px;background:var(--az-surface,#141414);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));border-radius:var(--az-radius-card,14px);padding:16px;display:flex;flex-direction:column;gap:10px;">' +
              '<div style="font-size:14px;font-weight:700;color:var(--az-text-primary,#F3F3F3);">Novo Perfil de Atalhos</div>' +
              '<input id="azFallbackProfInp" type="text" placeholder="Nome do novo perfil" style="width:100%;min-height:42px;padding:8px 12px;border-radius:var(--az-radius-control,10px);background:var(--az-bg,#0D0D0D);border:1px solid var(--az-border-subtle,rgba(255,255,255,0.09));color:var(--az-text-primary,#F3F3F3);font-size:13px;" />' +
              '<div style="display:flex;justify-content:flex-end;gap:8px;">' +
                '<button type="button" id="azFallbackProfCancel" style="min-height:42px;padding:0 12px;border-radius:10px;background:var(--az-surface-elevated,#1E1E1E);color:var(--az-text-secondary,#B6B3A8);font-size:12px;font-weight:600;border:none;">Cancelar</button>' +
                '<button type="button" id="azFallbackProfOk" style="min-height:42px;padding:0 14px;border-radius:10px;background:var(--az-accent,#C5A869);color:#0D0D0D;font-size:12px;font-weight:700;border:none;">Criar</button>' +
              '</div></div>';
            document.body.appendChild(ov);
            const inp = document.getElementById("azFallbackProfInp");
            const done = function (v) { if (ov.parentNode) ov.parentNode.removeChild(ov); resolve(v); };
            document.getElementById("azFallbackProfCancel").onclick = function () { done(null); };
            document.getElementById("azFallbackProfOk").onclick = function () { done(inp ? inp.value : ""); };
            if (inp) inp.focus();
          });
        }
        if (!name || !String(name).trim()) return;
        await global.AzActionsCatalog.saveCustomProfile(String(name).trim());
        renderShortcutsSettings();
      });
    }

    root.querySelectorAll("select[data-trig-act]").forEach(function (sel) {
      sel.addEventListener("change", function () {
        const patch = {};
        patch[sel.getAttribute("data-trig-act")] = sel.value;
        global.AzActionsCatalog.saveConfig(patch);
      });
    });
    root.querySelectorAll("input[data-trig-en]").forEach(function (chk) {
      chk.addEventListener("change", function () {
        const patch = {};
        patch[chk.getAttribute("data-trig-en")] = chk.checked;
        global.AzActionsCatalog.saveConfig(patch);
      });
    });

    const ftBtn = document.getElementById("azFineTuneToggleBtn");
    const ftBody = document.getElementById("azFineTuneBody");
    const ftArr = document.getElementById("azFineTuneArrow");
    if (ftBtn && ftBody) {
      ftBtn.addEventListener("click", function () {
        const hidden = ftBody.classList.toggle("hidden");
        if (ftArr) ftArr.textContent = hidden ? "Abrir" : "Fechar";
      });
    }

    const bindSel = function (id, key, isNum) {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("change", function () {
        const patch = {};
        patch[key] = isNum ? Number(el.value) : el.value;
        global.AzActionsCatalog.saveConfig(patch);
      });
    };
    bindSel("azCfgLockProt", "lock_protecao", false);
    bindSel("azCfgDoubleMs", "duplo_pulso_ms", true);
    bindSel("azCfgHoldMs", "segurar_ms", true);
    bindSel("azCfgAnoteSil", "anote_silencio_ms", true);
    bindSel("azCfgShakeSens", "balancar_sensibilidade", false);

    root.querySelectorAll("button[data-vib-test]").forEach(function (b) {
      b.addEventListener("click", function () {
        global.AzActionsCatalog.vibrateForAction(b.getAttribute("data-vib-test"));
      });
    });

    const refBtn = document.getElementById("azAnoteRefreshBtn");
    if (refBtn) refBtn.addEventListener("click", renderAnoteNotesList);
    renderAnoteNotesList();
  }

  global.AzShortcutsSettings = {
    render: renderShortcutsSettings,
    renderAnoteNotesList: renderAnoteNotesList
  };
})(typeof window !== "undefined" ? window : globalThis);
