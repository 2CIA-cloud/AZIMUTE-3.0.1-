/* ==========================================================================
   AZIMUTE — www/js/modules/nexo/nomad-calendar.js
   Calendário Anual Dinâmico no NOMAD:
   - Escala padrão: Escala Dobradinha (ciclo 14 dias ancorado em 08/12/2026)
   - Demais escalas: 12x36, 24x48, 24x72, expediente e personalizada
   - Férias destacadas em todos os meses correspondentes
   - Jogos em Belo Horizonte (Mineirão & Arena MRV) com Risco de Cassação de Folga
   - Alarmes de turno em segundo plano com silenciamento automático em grupo ativo
   ========================================================================== */
(function initAzNomadCalendar(global) {
  "use strict";

  const CFG_KEY = "az_nomad_calendar_cfg_v1";
  const ALARMS_KEY = "az_nomad_calendar_alarms_v1";
  const DOBRADINHA_ANCHOR_DATE = "2026-12-08"; // Terça-feira, Dia 0 do ciclo de 14 dias
  // Semana 1: Ter(T), Qua(F), Qui(T), Sex(T), Sáb(F), Dom(F), Seg(T)
  // Semana 2: Ter(F), Qua(T), Qui(F), Sex(F), Sáb(T), Dom(T), Seg(F)
  const DOBRADINHA_CYCLE = [
    true, false, true, true, false, false, true,
    false, true, false, false, true, true, false
  ];

  const MONTHS_PT = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];
  const WEEKDAYS_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];

  const SCALE_LABELS = {
    dobradinha: "Escala Dobradinha",
    "12x36": "12x36",
    "24x48": "24x48",
    "24x72": "24x72",
    expediente: "Expediente (Seg–Sex)",
    custom: "Personalizada"
  };

  const BH_MAJOR_MATCHES = [
    { month: 1, day: 18, title: "Cruzeiro x Atlético-MG (Mineiro)", venue: "Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 2, day: 8, title: "Atlético-MG x Cruzeiro (Clássico)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 2, day: 14, title: "Desfiles e Blocos Oficiais de Carnaval BH", venue: "Centro / Pampulha", cassacaoRisk: true, severity: "ALTO" },
    { month: 3, day: 8, title: "Final do Campeonato Mineiro — Jogo 1", venue: "Mineirão", cassacaoRisk: true, severity: "CRÍTICO" },
    { month: 3, day: 15, title: "Final do Campeonato Mineiro — Jogo 2", venue: "Arena MRV", cassacaoRisk: true, severity: "CRÍTICO" },
    { month: 4, day: 12, title: "Cruzeiro x Flamengo (Brasileirão)", venue: "Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 4, day: 26, title: "Atlético-MG x Palmeiras (Brasileirão)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 5, day: 10, title: "Cruzeiro x Atlético-MG (Brasileirão)", venue: "Mineirão", cassacaoRisk: true, severity: "CRÍTICO" },
    { month: 5, day: 24, title: "Atlético-MG x Flamengo (Brasileirão)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 6, day: 14, title: "Oitavas / Libertadores em BH", venue: "Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 6, day: 28, title: "Copa do Brasil / Arraial de BH", venue: "Arena MRV / Mineirão", cassacaoRisk: true, severity: "MÉDIO" },
    { month: 7, day: 19, title: "Cruzeiro x Palmeiras (Brasileirão)", venue: "Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 8, day: 9, title: "Atlético-MG x Cruzeiro (Returno)", venue: "Arena MRV", cassacaoRisk: true, severity: "CRÍTICO" },
    { month: 8, day: 23, title: "Quartas Libertadores / Copa do Brasil", venue: "Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 9, day: 7, title: "Operação 7 de Setembro & Clássico Regional", venue: "Centro / Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 9, day: 20, title: "Atlético-MG x São Paulo (Brasileirão)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 10, day: 11, title: "Cruzeiro x Corinthians (Brasileirão)", venue: "Mineirão", cassacaoRisk: true, severity: "ALTO" },
    { month: 10, day: 25, title: "Semifinal Nacional / Mega Show Arena MRV", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 11, day: 15, title: "Final / Decisão Copa em Belo Horizonte", venue: "Mineirão", cassacaoRisk: true, severity: "CRÍTICO" },
    { month: 11, day: 29, title: "Atlético-MG x Botafogo (Reta Final)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 12, day: 6, title: "Volta da Pampulha & Rodada Final Mineirão", venue: "Mineirão / Orla", cassacaoRisk: true, severity: "ALTO" },
    { month: 12, day: 31, title: "Virada de Ano BH — Operação Réveillon", venue: "Pampulha / Praça da Liberdade", cassacaoRisk: true, severity: "ALTO" }
  ];

  let uiBound = false;
  let alarmInterval = 0;
  let selectedDateStr = "";
  let vacPanelOpen = false;
  let alarmsPanelOpen = false;

  function todayYmd() {
    const d = new Date();
    return formatYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function formatYmd(year, month1, day) {
    return String(year) + "-" + String(month1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function formatBrDate(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
    if (!m) return String(ymd || "");
    return m[3] + "/" + m[2] + "/" + m[1];
  }

  function parseYmdUtcMs(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function getScaleLabel(scaleType) {
    const key = String(scaleType || "dobradinha").toLowerCase();
    return SCALE_LABELS[key] || String(scaleType || "Escala Dobradinha").toUpperCase();
  }

  function getDefaultConfig() {
    const now = new Date();
    return {
      year: now.getFullYear(),
      scaleType: "dobradinha",
      scaleUserSelected: false,
      anchorDate: DOBRADINHA_ANCHOR_DATE,
      customWorkDays: 1,
      customOffDays: 2,
      shiftStartHour: "07:00",
      autoShiftAlarm: true,
      leadMinutes: 45,
      vacations: [],
      customEvents: []
    };
  }

  function loadConfig() {
    const def = getDefaultConfig();
    try {
      const raw = global.localStorage ? global.localStorage.getItem(CFG_KEY) : "";
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return def;
      const merged = Object.assign({}, def, parsed, {
        vacations: Array.isArray(parsed.vacations) ? parsed.vacations : [],
        customEvents: Array.isArray(parsed.customEvents) ? parsed.customEvents : []
      });
      if (!merged.scaleUserSelected && (!parsed.scaleType || parsed.scaleType === "12x36")) {
        merged.scaleType = "dobradinha";
        merged.anchorDate = DOBRADINHA_ANCHOR_DATE;
      }
      return merged;
    } catch (_) {
      return def;
    }
  }

  function saveConfig(cfg) {
    const incoming = cfg && typeof cfg === "object" ? cfg : {};
    const next = Object.assign(getDefaultConfig(), incoming);
    if (incoming.scaleType) next.scaleUserSelected = true;
    try {
      if (global.localStorage) global.localStorage.setItem(CFG_KEY, JSON.stringify(next));
    } catch (_) {}
    syncAutoShiftAlarms(next);
    return next;
  }

  function listAlarms() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(ALARMS_KEY) : "";
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveAlarmsList(arr) {
    try {
      if (global.localStorage) global.localStorage.setItem(ALARMS_KEY, JSON.stringify(arr || []));
    } catch (_) {}
    syncAlarmsToBackground(arr || []);
  }

  function isOperatorInActiveGroup() {
    try {
      if (global.AzTac && typeof global.AzTac.isLocalOnlineInRoom === "function" && global.AzTac.isLocalOnlineInRoom()) {
        return true;
      }
      const tac = global.AzTac && global.AzTac.tac;
      if (tac && tac.roomCode && tac.ws) {
        if (typeof tac.ws.isConnected === "function" && tac.ws.isConnected()) return true;
        if (tac.ws.readyState === 1) return true;
      }
    } catch (_) {}
    return false;
  }

  function getBhEventsForDate(ymd, cfgOverride) {
    const cfg = cfgOverride || loadConfig();
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ""));
    if (!m) return [];
    const mon = Number(m[2]);
    const day = Number(m[3]);
    const out = [];
    BH_MAJOR_MATCHES.forEach(function (ev) {
      if (ev.month === mon && ev.day === day) {
        out.push(Object.assign({ date: ymd, isFixedBh: true }, ev));
      }
    });
    (cfg.customEvents || []).forEach(function (ce) {
      if (ce && ce.date === ymd) {
        out.push(Object.assign({ cassacaoRisk: true, severity: "MÉDIO", venue: "BH / RMBH", isCustom: true }, ce));
      }
    });
    return out;
  }

  function isDateInVacation(ymd, vacations) {
    const targetMs = parseYmdUtcMs(ymd);
    if (!Number.isFinite(targetMs) || !Array.isArray(vacations)) return null;
    for (let i = 0; i < vacations.length; i++) {
      const v = vacations[i];
      if (!v || !v.startDate || !v.endDate) continue;
      const sMs = parseYmdUtcMs(v.startDate);
      const eMs = parseYmdUtcMs(v.endDate);
      if (Number.isFinite(sMs) && Number.isFinite(eMs) && targetMs >= Math.min(sMs, eMs) && targetMs <= Math.max(sMs, eMs)) {
        return v;
      }
    }
    return null;
  }

  function computeRawScaleWork(ymd, cfg) {
    const targetMs = parseYmdUtcMs(ymd);
    if (!Number.isFinite(targetMs)) return false;
    const scale = String(cfg.scaleType || "dobradinha").toLowerCase();
    if (scale === "dobradinha") {
      const anchorStr = cfg.anchorDate || DOBRADINHA_ANCHOR_DATE;
      const anchorMs = parseYmdUtcMs(anchorStr);
      const baseMs = Number.isFinite(anchorMs) ? anchorMs : parseYmdUtcMs(DOBRADINHA_ANCHOR_DATE);
      const diffDays = Math.round((targetMs - baseMs) / 86400000);
      const pos14 = ((diffDays % 14) + 14) % 14;
      return Boolean(DOBRADINHA_CYCLE[pos14]);
    }
    if (scale === "expediente") {
      const dow = new Date(targetMs).getUTCDay();
      return dow >= 1 && dow <= 5;
    }
    const anchorMs = parseYmdUtcMs(cfg.anchorDate || todayYmd());
    const diffDays = Number.isFinite(anchorMs) ? Math.round((targetMs - anchorMs) / 86400000) : 0;
    let workDays = 1;
    let cycleLen = 2;
    if (scale === "12x36") { workDays = 1; cycleLen = 2; }
    else if (scale === "24x48") { workDays = 1; cycleLen = 3; }
    else if (scale === "24x72") { workDays = 1; cycleLen = 4; }
    else if (scale === "custom") {
      workDays = Math.max(1, Math.min(30, parseInt(cfg.customWorkDays, 10) || 1));
      const offDays = Math.max(1, Math.min(30, parseInt(cfg.customOffDays, 10) || 1));
      cycleLen = workDays + offDays;
    }
    const pos = ((diffDays % cycleLen) + cycleLen) % cycleLen;
    return pos < workDays;
  }

  function getDayScheduleStatus(ymd, cfgOverride) {
    const cfg = cfgOverride || loadConfig();
    const vac = isDateInVacation(ymd, cfg.vacations);
    const events = getBhEventsForDate(ymd, cfg);
    const hasCassacaoRisk = events.some(function (ev) { return Boolean(ev.cassacaoRisk); });
    const rawWork = computeRawScaleWork(ymd, cfg);
    const status = vac ? "ferias" : (rawWork ? "trabalho" : "folga");
    return {
      date: ymd,
      status: status,
      isWork: !vac && rawWork,
      isOff: !vac && !rawWork,
      isVacation: Boolean(vac),
      vacationLabel: vac ? (vac.label || "Férias") : "",
      events: events,
      hasCassacaoRisk: hasCassacaoRisk
    };
  }

  function getYearGridData(yearOverride, cfgOverride) {
    const cfg = cfgOverride || loadConfig();
    const year = parseInt(yearOverride || cfg.year, 10) || new Date().getFullYear();
    const months = [];
    for (let m = 0; m < 12; m++) {
      const daysInMonth = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
      const firstWeekday = new Date(Date.UTC(year, m, 1)).getUTCDay();
      const days = [];
      for (let d = 1; d <= daysInMonth; d++) {
        const ymd = formatYmd(year, m + 1, d);
        const st = getDayScheduleStatus(ymd, cfg);
        days.push(Object.assign({ day: d }, st));
      }
      months.push({
        monthIndex: m,
        name: MONTHS_PT[m],
        firstWeekday: firstWeekday,
        days: days
      });
    }
    return { year: year, months: months };
  }

  function addVacation(startDate, endDate, label) {
    const s = String(startDate || "").trim();
    const e = String(endDate || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return null;
    const cfg = loadConfig();
    const rec = {
      id: "vac_" + Date.now().toString(36),
      startDate: s <= e ? s : e,
      endDate: s <= e ? e : s,
      label: String(label || "Férias Regulamentares").trim() || "Férias Regulamentares"
    };
    cfg.vacations.push(rec);
    saveConfig(cfg);
    renderCalendarUi();
    return rec;
  }

  function removeVacation(vacId) {
    const cfg = loadConfig();
    cfg.vacations = (cfg.vacations || []).filter(function (v) { return v.id !== vacId; });
    saveConfig(cfg);
    renderCalendarUi();
  }

  function addCustomEvent(dateYmd, title, venue) {
    const d = String(dateYmd || "").trim();
    const t = String(title || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !t) return null;
    const cfg = loadConfig();
    const rec = {
      id: "bh_ev_" + Date.now().toString(36),
      date: d,
      title: t,
      venue: String(venue || "Belo Horizonte").trim() || "Belo Horizonte",
      cassacaoRisk: true,
      severity: "ALTO"
    };
    cfg.customEvents.push(rec);
    saveConfig(cfg);
    renderCalendarUi();
    return rec;
  }

  function removeCustomEvent(evId) {
    const cfg = loadConfig();
    cfg.customEvents = (cfg.customEvents || []).filter(function (e) { return e.id !== evId; });
    saveConfig(cfg);
    renderCalendarUi();
  }

  function computeTriggerAtMs(dateStr, timeStr, leadMinutes) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
    const tm = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || "07:00"));
    if (!m || !tm) return NaN;
    const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(tm[1]), Number(tm[2]), 0, 0);
    return dt.getTime() - (Math.max(0, Number(leadMinutes || 0)) * 60000);
  }

  function addAlarm(dateStr, timeStr, title, leadMinutes) {
    const d = String(dateStr || todayYmd()).trim();
    const t = String(timeStr || "07:00").trim();
    const lead = Math.max(0, parseInt(leadMinutes, 10) || 0);
    const trigMs = computeTriggerAtMs(d, t, lead);
    if (!Number.isFinite(trigMs)) return null;
    const arr = listAlarms();
    const rec = {
      id: "cal_alm_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5),
      title: String(title || "Início de Turno / Serviço").trim() || "Início de Turno / Serviço",
      dateStr: d,
      timeStr: t,
      leadMinutes: lead,
      triggerAtMs: trigMs,
      enabled: true,
      fired: false,
      autoGenerated: false
    };
    arr.unshift(rec);
    saveAlarmsList(arr.slice(0, 40));
    renderCalendarUi();
    return rec;
  }

  function removeAlarm(id) {
    const arr = listAlarms().filter(function (a) { return a.id !== id; });
    saveAlarmsList(arr);
    renderCalendarUi();
  }

  function syncAutoShiftAlarms(cfgOverride) {
    const cfg = cfgOverride || loadConfig();
    const manual = listAlarms().filter(function (a) { return a && !a.autoGenerated; });
    if (!cfg.autoShiftAlarm) {
      saveAlarmsList(manual);
      return manual;
    }
    const now = Date.now();
    const baseDay = new Date();
    const nextShifts = [];
    for (let offset = 0; offset < 14 && nextShifts.length < 4; offset++) {
      const dt = new Date(baseDay.getFullYear(), baseDay.getMonth(), baseDay.getDate() + offset);
      const ymd = formatYmd(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
      const st = getDayScheduleStatus(ymd, cfg);
      if (!st.isWork) continue;
      const trigMs = computeTriggerAtMs(ymd, cfg.shiftStartHour || "07:00", cfg.leadMinutes || 45);
      if (Number.isFinite(trigMs) && trigMs > now - 60000) {
        nextShifts.push({
          id: "auto_shift_" + ymd,
          title: "Turno " + getScaleLabel(cfg.scaleType) + (st.hasCassacaoRisk ? " • Atenção Jogo BH" : ""),
          dateStr: ymd,
          timeStr: cfg.shiftStartHour || "07:00",
          leadMinutes: Number(cfg.leadMinutes || 45),
          triggerAtMs: trigMs,
          enabled: true,
          fired: false,
          autoGenerated: true
        });
      }
    }
    const merged = manual.concat(nextShifts);
    saveAlarmsList(merged);
    return merged;
  }

  function syncAlarmsToBackground(alarms) {
    const inActiveGroup = isOperatorInActiveGroup();
    const upcoming = (Array.isArray(alarms) ? alarms : []).filter(function (a) {
      return a && a.enabled && !a.fired && Number(a.triggerAtMs) > Date.now();
    }).slice(0, 8);

    try {
      const localNotifs = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
      if (localNotifs && typeof localNotifs.schedule === "function") {
        if (typeof localNotifs.getPending === "function" && typeof localNotifs.cancel === "function") {
          localNotifs.getPending().then(function (pend) {
            const ids = (pend && pend.notifications ? pend.notifications : [])
              .filter(function (n) { return n.id >= 7100 && n.id <= 7120; })
              .map(function (n) { return { id: n.id }; });
            if (ids.length) return localNotifs.cancel({ notifications: ids });
          }).catch(function () {});
        }
        if (!inActiveGroup && upcoming.length) {
          localNotifs.schedule({
            notifications: upcoming.map(function (alm, idx) {
              return {
                id: 7100 + idx,
                title: "AZIMUTE NOMAD • " + alm.title,
                body: formatBrDate(alm.dateStr) + " às " + alm.timeStr + (alm.leadMinutes ? " (aviso " + alm.leadMinutes + "min)" : ""),
                schedule: { at: new Date(alm.triggerAtMs), allowWhileIdle: true },
                channelId: "azimute_group_msgs_sound_v2",
                extra: { nomadAlarmId: alm.id }
              };
            })
          }).catch(function () {});
        }
      }
    } catch (_) {}

    try {
      if (global.navigator && global.navigator.serviceWorker && global.navigator.serviceWorker.controller) {
        global.navigator.serviceWorker.controller.postMessage({
          type: "AZ_SYNC_NOMAD_ALARMS",
          silencedByActiveGroup: inActiveGroup,
          alarms: upcoming.map(function (a) {
            return { id: a.id, title: a.title, triggerAtMs: a.triggerAtMs, dateStr: a.dateStr, timeStr: a.timeStr };
          })
        });
      }
    } catch (_) {}
  }

  function playNomadAlarmChime() {
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      [740, 987, 1318].forEach(function (freq, idx) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const t0 = ctx.currentTime + idx * 0.16;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.09, t0);
        gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + 0.16);
      });
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, 900);
      return true;
    } catch (_) {
      return false;
    }
  }

  function evaluateAlarms(nowMsOverride) {
    const now = typeof nowMsOverride === "number" ? nowMsOverride : Date.now();
    const list = listAlarms();
    let changed = false;
    const results = [];
    const inActiveGroup = isOperatorInActiveGroup();

    list.forEach(function (alm) {
      if (!alm || !alm.enabled || alm.fired) return;
      if (Number(alm.triggerAtMs || 0) <= now) {
        alm.fired = true;
        alm.firedAt = new Date(now).toISOString();
        alm.silencedByGroup = inActiveGroup;
        changed = true;
        if (!inActiveGroup) {
          playNomadAlarmChime();
          if (typeof global.showToast === "function") {
            global.showToast("ALARME DE ESCALA NOMAD: " + alm.title + " (" + alm.timeStr + ")", 6000);
          }
          if (global.Notification && global.Notification.permission === "granted") {
            try {
              new global.Notification("AZIMUTE NOMAD • Alarme de Turno", {
                body: alm.title + " (" + formatBrDate(alm.dateStr) + " " + alm.timeStr + ")",
                tag: "az-nomad-alarm-" + alm.id
              });
            } catch (_) {}
          }
        }
        results.push({ alarm: alm, sounded: !inActiveGroup, silencedReason: inActiveGroup ? "active_group" : "" });
      }
    });
    if (changed) {
      saveAlarmsList(list);
      renderCalendarUi();
    }
    return results;
  }

  function startBackgroundAlarmWatcher() {
    if (alarmInterval) return;
    alarmInterval = global.setInterval(function () { evaluateAlarms(); }, 15000);
    if (alarmInterval && typeof alarmInterval.unref === "function") {
      try { alarmInterval.unref(); } catch (_) {}
    }
  }

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderDayInspector(mount, ymd, cfg) {
    const insp = mount.querySelector("#azNomadCalInspector");
    if (!insp) return;
    const st = getDayScheduleStatus(ymd || todayYmd(), cfg);
    const scaleLbl = getScaleLabel(cfg.scaleType);
    const statusLabel = st.status === "ferias"
      ? "FÉRIAS (" + escapeHtml(st.vacationLabel) + ")"
      : (st.status === "trabalho" ? "DIA DE TRABALHO (" + escapeHtml(scaleLbl) + ")" : "FOLGA PREVISTA (" + escapeHtml(scaleLbl) + ")");
    const statusColor = st.status === "ferias" ? "#C084FC" : (st.status === "trabalho" ? "#4ADE80" : "#A1A1AA");
    const riskHtml = st.events.length
      ? st.events.map(function (ev) {
        return `<div style="padding:7px 9px;border-radius:6px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.55);font-size:11.5px;color:#FCD34D;"><strong>Risco de Cassação de Folga:</strong> ${escapeHtml(ev.title)} — ${escapeHtml(ev.venue)} (${escapeHtml(ev.severity || "ALTO")})</div>`;
      }).join("")
      : `<div style="font-size:11px;color:#9CA3AF;">Nenhum jogo de grande porte (Mineirão / Arena MRV) ou evento crítico cadastrado para esta data.</div>`;

    insp.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
      `  <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;">` +
      `    <span style="font-size:11.5px;color:#D4D4D8;font-family:monospace;font-weight:700;">${escapeHtml(formatBrDate(st.date))}</span>` +
      `    <strong style="font-size:12px;color:${statusColor};">${statusLabel}</strong>` +
      `  </div>` +
      `  <button type="button" id="azCalQuickAlarmBtn" data-az-quick-alarm="${escapeHtml(st.date)}" style="min-height:38px;padding:6px 10px;border-radius:6px;border:1px solid #C5A869;background:rgba(197,168,105,0.16);color:#E2CE99;font-size:11px;font-weight:800;cursor:pointer;">+ Agendar Alarme neste Dia</button>` +
      `</div>` + riskHtml;
  }

  function renderCalendarUi() {
    const mount = global.document ? global.document.getElementById("azNomadCalendarMount") : null;
    if (!mount) return;
    const cfg = loadConfig();
    if (!selectedDateStr) selectedDateStr = todayYmd();
    const grid = getYearGridData(cfg.year, cfg);
    const inGroup = isOperatorInActiveGroup();
    const alarms = listAlarms();

    let workCount = 0;
    let offCount = 0;
    let vacCount = 0;
    let riskCount = 0;
    grid.months.forEach(function (m) {
      m.days.forEach(function (d) {
        if (d.isVacation) vacCount++;
        else if (d.isWork) workCount++;
        else offCount++;
        if (d.hasCassacaoRisk) riskCount++;
      });
    });

    const monthsHtml = grid.months.map(function (m) {
      const blanks = Array(m.firstWeekday).fill(`<div aria-hidden="true"></div>`).join("");
      const cells = m.days.map(function (d) {
        let bg = "#1F1F23";
        let border = "1px solid #303036";
        let color = "#A1A1AA";
        let dotColor = "#52525B";
        if (d.isVacation) {
          bg = "rgba(168,85,247,0.24)";
          border = "1px solid rgba(192,132,252,0.75)";
          color = "#F3E8FF";
          dotColor = "#C084FC";
        } else if (d.isWork) {
          bg = "rgba(34,197,94,0.20)";
          border = "1px solid rgba(74,222,128,0.6)";
          color = "#DCFCE7";
          dotColor = "#4ADE80";
        }
        if (d.hasCassacaoRisk) {
          border = "1.5px solid #F59E0B";
        }
        if (d.date === selectedDateStr) {
          border = "2px solid #FFFFFF";
        }
        const riskDot = d.hasCassacaoRisk
          ? `<span class="az-nomad-cal-dot" style="background:#F59E0B;"></span>`
          : "";
        return `<button type="button" class="az-nomad-cal-day-cell" data-az-cal-date="${d.date}" title="${escapeHtml(formatBrDate(d.date) + " • " + d.status + (d.hasCassacaoRisk ? " • Risco de Cassação de Folga" : ""))}" style="background:${bg};border:${border};color:${color};"><span>${d.day}</span><span class="az-nomad-cal-day-indicators"><span class="az-nomad-cal-dot" style="background:${dotColor};"></span>${riskDot}</span></button>`;
      }).join("");
      const wHdr = WEEKDAYS_SHORT.map(function (w) {
        return `<div style="text-align:center;font-size:10px;color:#9CA3AF;font-weight:800;padding:2px 0;">${w}</div>`;
      }).join("");
      return `<div class="az-nomad-cal-month-card">` +
        `<div style="font-size:12px;font-weight:800;color:#C5A869;text-transform:uppercase;letter-spacing:.05em;margin-bottom:6px;">${m.name}</div>` +
        `<div class="az-nomad-cal-weekdays">${wHdr}</div>` +
        `<div class="az-nomad-cal-days">${blanks}${cells}</div>` +
        `</div>`;
    }).join("");

    const vacListHtml = (cfg.vacations || []).map(function (v) {
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:6px;background:rgba(168,85,247,0.14);border:1px solid rgba(192,132,252,0.4);font-size:11px;color:#E9D5FF;">` +
        `<span><b>${escapeHtml(v.label)}</b>: ${escapeHtml(formatBrDate(v.startDate))} até ${escapeHtml(formatBrDate(v.endDate))}</span>` +
        `<button type="button" data-az-vac-del="${escapeHtml(v.id)}" style="background:none;border:none;color:#FCA5A5;font-weight:800;cursor:pointer;">Remover</button></div>`;
    }).join("") || `<div style="font-size:11px;color:#9CA3AF;">Nenhum período de férias registrado.</div>`;

    const alarmsHtml = alarms.slice(0, 8).map(function (a) {
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:6px 8px;border-radius:6px;background:#141416;border:1px solid #27272A;font-size:11px;">` +
        `<span style="color:#E4E4E7;"><b>${escapeHtml(a.title)}</b> • ${escapeHtml(formatBrDate(a.dateStr))} ${escapeHtml(a.timeStr)}${a.fired ? (a.silencedByGroup ? " (Silenciado no Grupo)" : " (Disparado)") : ""}</span>` +
        `<button type="button" data-az-alm-del="${escapeHtml(a.id)}" style="background:none;border:none;color:#F87171;font-weight:700;cursor:pointer;">Excluir</button></div>`;
    }).join("") || `<div style="font-size:11px;color:#9CA3AF;">Nenhum alarme ativo no momento.</div>`;

    mount.innerHTML =
      `<div class="az-nomad-cal-root">` +
      `  <div class="az-nomad-cal-toolbar">` +
      `    <label class="az-nomad-cal-field"><span>Ano</span><select id="azNomadCalYear" class="az-nomad-cal-input">${[2025, 2026, 2027, 2028].map(function (y) { return `<option value="${y}" ${cfg.year === y ? "selected" : ""}>${y}</option>`; }).join("")}</select></label>` +
      `    <label class="az-nomad-cal-field"><span>Escala</span><select id="azNomadCalScale" class="az-nomad-cal-input">` +
      `      <option value="dobradinha" ${cfg.scaleType === "dobradinha" ? "selected" : ""}>Escala Dobradinha</option>` +
      `      <option value="12x36" ${cfg.scaleType === "12x36" ? "selected" : ""}>12x36</option>` +
      `      <option value="24x48" ${cfg.scaleType === "24x48" ? "selected" : ""}>24x48</option>` +
      `      <option value="24x72" ${cfg.scaleType === "24x72" ? "selected" : ""}>24x72</option>` +
      `      <option value="expediente" ${cfg.scaleType === "expediente" ? "selected" : ""}>Expediente (Seg–Sex)</option>` +
      `      <option value="custom" ${cfg.scaleType === "custom" ? "selected" : ""}>Personalizada</option>` +
      `    </select></label>` +
      `    <label class="az-nomad-cal-field"><span>1º Turno (Data Base)</span><input id="azNomadCalAnchor" type="date" value="${escapeHtml(cfg.anchorDate)}" class="az-nomad-cal-input" /></label>` +
      `    <div id="azNomadCalCustomWrap" style="display:${cfg.scaleType === "custom" ? "flex" : "none"};gap:6px;flex:1 1 130px;">` +
      `      <label class="az-nomad-cal-field"><span>Trab</span><input id="azNomadCalCustomWork" type="number" min="1" max="30" value="${Number(cfg.customWorkDays || 1)}" class="az-nomad-cal-input" /></label>` +
      `      <label class="az-nomad-cal-field"><span>Folga</span><input id="azNomadCalCustomOff" type="number" min="1" max="30" value="${Number(cfg.customOffDays || 2)}" class="az-nomad-cal-input" /></label>` +
      `    </div>` +
      `    <label class="az-nomad-cal-field"><span>Hora Turno</span><input id="azNomadCalShiftHour" type="time" value="${escapeHtml(cfg.shiftStartHour || "07:00")}" class="az-nomad-cal-input" /></label>` +
      `  </div>` +
      `  <div class="az-nomad-cal-legend">` +
      `    <div class="az-nomad-cal-legend-items">` +
      `      <span style="color:#4ADE80;">Trabalho: <b>${workCount}d</b></span>` +
      `      <span style="color:#A1A1AA;">Folga: <b>${offCount}d</b></span>` +
      `      <span style="color:#C084FC;">Férias: <b>${vacCount}d</b></span>` +
      `      <span style="color:#FBBF24;">Jogos BH (Risco de Cassação): <b>${riskCount}d</b></span>` +
      `    </div>` +
      `    <span id="azNomadCalGroupSilenceBadge" style="font-size:10.5px;font-weight:800;padding:4px 9px;border-radius:999px;${inGroup ? "background:rgba(59,130,246,0.2);color:#93C5FD;border:1px solid rgba(59,130,246,0.5);" : "background:rgba(34,197,94,0.16);color:#86EFAC;border:1px solid rgba(34,197,94,0.4);"}">${inGroup ? "SILENCIADO (Em Grupo Ativo)" : "ALARMES ARMADOS (Segundo Plano)"}</span>` +
      `  </div>` +
      `  <div id="azNomadCalInspector" class="az-nomad-cal-inspector"></div>` +
      `  <div class="az-nomad-cal-months-grid">${monthsHtml}</div>` +
      `  <div class="az-nomad-cal-panels">` +
      `    <div style="background:#18181B;border:1px solid #27272A;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;min-width:0;">` +
      `      <button type="button" id="azNomadVacToggleBtn" style="min-height:40px;width:100%;display:flex;align-items:center;justify-content:space-between;background:transparent;border:none;color:#C084FC;font-size:11.5px;font-weight:800;text-transform:uppercase;cursor:pointer;padding:0;">` +
      `        <span>Férias Anuais (${(cfg.vacations || []).length})</span>` +
      `        <span style="font-size:10px;color:#E9D5FF;">${vacPanelOpen ? "Fechar" : "Abrir"}</span>` +
      `      </button>` +
      `      <div id="azNomadVacBody" class="${vacPanelOpen ? "" : "hidden"}" style="display:${vacPanelOpen ? "flex" : "none"};flex-direction:column;gap:8px;">` +
      `        <div style="display:flex;gap:6px;flex-wrap:wrap;">` +
      `          <input id="azNomadVacStart" type="date" class="az-nomad-cal-input" style="flex:1 1 115px;" />` +
      `          <input id="azNomadVacEnd" type="date" class="az-nomad-cal-input" style="flex:1 1 115px;" />` +
      `          <input id="azNomadVacLabel" type="text" placeholder="Descrição (ex.: 1º Período)" class="az-nomad-cal-input" style="flex:1 1 140px;" />` +
      `          <button type="button" id="azNomadVacAddBtn" style="min-height:40px;padding:6px 12px;border-radius:6px;background:rgba(168,85,247,0.28);border:1px solid #C084FC;color:#F3E8FF;font-size:11px;font-weight:800;cursor:pointer;">+ Férias</button>` +
      `        </div>` +
      `        <div style="display:flex;flex-direction:column;gap:4px;">${vacListHtml}</div>` +
      `      </div>` +
      `    </div>` +
      `    <div style="background:#18181B;border:1px solid #27272A;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;min-width:0;">` +
      `      <button type="button" id="azNomadAlarmsToggleBtn" style="min-height:40px;width:100%;display:flex;align-items:center;justify-content:space-between;background:transparent;border:none;color:#C5A869;font-size:11.5px;font-weight:800;text-transform:uppercase;cursor:pointer;padding:0;">` +
      `        <span>Alarmes de Turno &amp; Eventos BH (${alarms.length})</span>` +
      `        <span style="font-size:10px;color:#E2CE99;">${alarmsPanelOpen ? "Fechar" : "Abrir"}</span>` +
      `      </button>` +
      `      <div id="azNomadAlarmsBody" class="${alarmsPanelOpen ? "" : "hidden"}" style="display:${alarmsPanelOpen ? "flex" : "none"};flex-direction:column;gap:8px;">` +
      `        <label style="font-size:11px;color:#D4D4D8;display:flex;align-items:center;gap:6px;"><input id="azNomadAutoAlarmToggle" type="checkbox" ${cfg.autoShiftAlarm ? "checked" : ""} /> Alarme Automático de Turno (45 min antes)</label>` +
      `        <div style="display:flex;flex-direction:column;gap:4px;">${alarmsHtml}</div>` +
      `      </div>` +
      `    </div>` +
      `  </div>` +
      `</div>`;

    renderDayInspector(mount, selectedDateStr, cfg);

    if (!mount._azCalDelegated) {
      mount._azCalDelegated = true;
      mount.addEventListener("change", function (ev) {
        const tgt = ev.target;
        if (!tgt) return;
        const cur = loadConfig();
        if (tgt.id === "azNomadCalYear") { cur.year = parseInt(tgt.value, 10) || cur.year; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalScale") {
          cur.scaleType = tgt.value || "dobradinha";
          cur.scaleUserSelected = true;
          if (cur.scaleType === "dobradinha") cur.anchorDate = DOBRADINHA_ANCHOR_DATE;
          saveConfig(cur);
          renderCalendarUi();
        }
        else if (tgt.id === "azNomadCalAnchor") { cur.anchorDate = tgt.value || cur.anchorDate; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalCustomWork") { cur.customWorkDays = parseInt(tgt.value, 10) || 1; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalCustomOff") { cur.customOffDays = parseInt(tgt.value, 10) || 2; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalShiftHour") { cur.shiftStartHour = tgt.value || "07:00"; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadAutoAlarmToggle") { cur.autoShiftAlarm = Boolean(tgt.checked); saveConfig(cur); renderCalendarUi(); }
      });
      mount.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("button") : ev.target;
        if (!btn) return;
        if (btn.id === "azNomadVacToggleBtn") {
          vacPanelOpen = !vacPanelOpen;
          renderCalendarUi();
          return;
        }
        if (btn.id === "azNomadAlarmsToggleBtn") {
          alarmsPanelOpen = !alarmsPanelOpen;
          renderCalendarUi();
          return;
        }
        const dayDate = btn.getAttribute && btn.getAttribute("data-az-cal-date");
        if (dayDate) {
          selectedDateStr = dayDate;
          renderCalendarUi();
          return;
        }
        const delVac = btn.getAttribute && btn.getAttribute("data-az-vac-del");
        if (delVac) {
          removeVacation(delVac);
          return;
        }
        const delAlm = btn.getAttribute && btn.getAttribute("data-az-alm-del");
        if (delAlm) {
          removeAlarm(delAlm);
          return;
        }
        if (btn.id === "azNomadVacAddBtn") {
          const s = mount.querySelector("#azNomadVacStart")?.value || "";
          const e = mount.querySelector("#azNomadVacEnd")?.value || "";
          const lbl = mount.querySelector("#azNomadVacLabel")?.value || "";
          if (!addVacation(s, e, lbl) && typeof global.showToast === "function") {
            global.showToast("Informe data inicial e final válidas para registrar férias.");
          }
          return;
        }
        const qDate = btn.getAttribute && btn.getAttribute("data-az-quick-alarm");
        if (qDate) {
          const cur = loadConfig();
          addAlarm(qDate, cur.shiftStartHour || "07:00", "Turno " + formatBrDate(qDate), cur.leadMinutes || 45);
          if (typeof global.showToast === "function") global.showToast("Alarme de turno adicionado para " + formatBrDate(qDate) + ".");
        }
      });
    }
  }

  function bindUi() {
    if (uiBound) return;
    uiBound = true;
    const cfg = loadConfig();
    syncAutoShiftAlarms(cfg);
    startBackgroundAlarmWatcher();
    const mount = global.document ? global.document.getElementById("azNomadCalendarMount") : null;
    if (mount && !mount.closest(".hidden")) {
      renderCalendarUi();
    }
  }

  global.AzNomadCalendar = {
    DOBRADINHA_ANCHOR_DATE: DOBRADINHA_ANCHOR_DATE,
    DOBRADINHA_CYCLE: DOBRADINHA_CYCLE,
    BH_MAJOR_MATCHES: BH_MAJOR_MATCHES,
    getScaleLabel: getScaleLabel,
    loadConfig: loadConfig,
    saveConfig: saveConfig,
    getDayScheduleStatus: getDayScheduleStatus,
    getYearGridData: getYearGridData,
    getBhEventsForDate: getBhEventsForDate,
    addVacation: addVacation,
    removeVacation: removeVacation,
    addCustomEvent: addCustomEvent,
    removeCustomEvent: removeCustomEvent,
    addAlarm: addAlarm,
    removeAlarm: removeAlarm,
    listAlarms: listAlarms,
    isOperatorInActiveGroup: isOperatorInActiveGroup,
    evaluateAlarms: evaluateAlarms,
    renderCalendarUi: renderCalendarUi,
    renderInto: function (targetId) {
      if (targetId && targetId !== "azNomadCalendarMount") return false;
      vacPanelOpen = false;
      alarmsPanelOpen = false;
      renderCalendarUi();
      return true;
    },
    bindUi: bindUi
  };

  if (global.document) {
    if (global.document.readyState === "loading") {
      global.document.addEventListener("DOMContentLoaded", bindUi);
    } else {
      bindUi();
    }
  }
})(typeof window !== "undefined" ? window : globalThis);
