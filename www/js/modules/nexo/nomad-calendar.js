/* ==========================================================================
   AZIMUTE — www/js/modules/nexo/nomad-calendar.js
   Calendario Anual Dinamico no NOMAD:
   - Escalas: 12x36, 24x48, 24x72, expediente e personalizada
   - Ferias destacadas em todos os meses correspondentes
   - Jogos em Belo Horizonte (Mineirao & Arena MRV) e eventos com risco de cassacao de folga
   - Alarmes de turno em segundo plano com silenciamento automatico em grupo ativo
   ========================================================================== */
(function initAzNomadCalendar(global) {
  "use strict";

  const CFG_KEY = "az_nomad_calendar_cfg_v1";
  const ALARMS_KEY = "az_nomad_calendar_alarms_v1";
  const MONTHS_PT = [
    "Janeiro", "Fevereiro", "Marco", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];
  const WEEKDAYS_SHORT = ["D", "S", "T", "Q", "Q", "S", "S"];

  const BH_MAJOR_MATCHES = [
    // Estádio Mineirão & Arena MRV — Clássicos Mineiros, Copa do Brasil, Libertadores, Brasileirão e Megaeventos BH
    { month: 1, day: 18, title: "Cruzeiro x Atletico-MG (Mineiro)", venue: "Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 2, day: 8, title: "Atletico-MG x Cruzeiro (Classico)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 2, day: 14, title: "Desfiles e Blocos Oficiais de Carnaval BH", venue: "Centro / Pampulha", cassacaoRisk: true, severity: "ALTO" },
    { month: 3, day: 8, title: "Final do Campeonato Mineiro — Jogo 1", venue: "Mineirao", cassacaoRisk: true, severity: "CRITICO" },
    { month: 3, day: 15, title: "Final do Campeonato Mineiro — Jogo 2", venue: "Arena MRV", cassacaoRisk: true, severity: "CRITICO" },
    { month: 4, day: 12, title: "Cruzeiro x Flamengo (Brasileirao)", venue: "Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 4, day: 26, title: "Atletico-MG x Palmeiras (Brasileirao)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 5, day: 10, title: "Cruzeiro x Atletico-MG (Brasileirao)", venue: "Mineirao", cassacaoRisk: true, severity: "CRITICO" },
    { month: 5, day: 24, title: "Atletico-MG x Flamengo (Brasileirao)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 6, day: 14, title: "Oitavas / Libertadores em BH", venue: "Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 6, day: 28, title: "Copa do Brasil / Arraial de BH", venue: "Arena MRV / Mineirao", cassacaoRisk: true, severity: "MEDIO" },
    { month: 7, day: 19, title: "Cruzeiro x Palmeiras (Brasileirao)", venue: "Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 8, day: 9, title: "Atletico-MG x Cruzeiro (Returno)", venue: "Arena MRV", cassacaoRisk: true, severity: "CRITICO" },
    { month: 8, day: 23, title: "Quartas Libertadores / Copa do Brasil", venue: "Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 9, day: 7, title: "Operacao 7 de Setembro & Classico Regional", venue: "Centro / Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 9, day: 20, title: "Atletico-MG x Sao Paulo (Brasileirao)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 10, day: 11, title: "Cruzeiro x Corinthians (Brasileirao)", venue: "Mineirao", cassacaoRisk: true, severity: "ALTO" },
    { month: 10, day: 25, title: "Semifinal Nacional / Mega Show Arena MRV", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 11, day: 15, title: "Final / Decisao Copa em Belo Horizonte", venue: "Mineirao", cassacaoRisk: true, severity: "CRITICO" },
    { month: 11, day: 29, title: "Atletico-MG x Botafogo (Reta Final)", venue: "Arena MRV", cassacaoRisk: true, severity: "ALTO" },
    { month: 12, day: 6, title: "Volta da Pampulha & Rodada Final Mineirao", venue: "Mineirao / Orla", cassacaoRisk: true, severity: "ALTO" },
    { month: 12, day: 31, title: "Virada de Ano BH — Operacao Reveillon", venue: "Pampulha / Praca da Liberdade", cassacaoRisk: true, severity: "ALTO" }
  ];

  let uiBound = false;
  let alarmInterval = 0;
  let selectedDateStr = "";

  function todayYmd() {
    const d = new Date();
    return formatYmd(d.getFullYear(), d.getMonth() + 1, d.getDate());
  }

  function formatYmd(year, month1, day) {
    return String(year) + "-" + String(month1).padStart(2, "0") + "-" + String(day).padStart(2, "0");
  }

  function parseYmdUtcMs(ymd) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || "").trim());
    if (!m) return NaN;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function getDefaultConfig() {
    const now = new Date();
    return {
      year: now.getFullYear(),
      scaleType: "12x36",
      anchorDate: formatYmd(now.getFullYear(), now.getMonth() + 1, 1),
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
      return Object.assign({}, def, parsed, {
        vacations: Array.isArray(parsed.vacations) ? parsed.vacations : [],
        customEvents: Array.isArray(parsed.customEvents) ? parsed.customEvents : []
      });
    } catch (_) {
      return def;
    }
  }

  function saveConfig(cfg) {
    const next = Object.assign(getDefaultConfig(), cfg || {});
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
        out.push(Object.assign({ cassacaoRisk: true, severity: "MEDIO", venue: "BH / RMBH", isCustom: true }, ce));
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
    const scale = String(cfg.scaleType || "12x36").toLowerCase();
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
      vacationLabel: vac ? (vac.label || "Ferias") : "",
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
      label: String(label || "Ferias Regulamentares").trim() || "Ferias Regulamentares"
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
      title: String(title || "Inicio de Turno / Servico").trim() || "Inicio de Turno / Servico",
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
          title: "Turno " + cfg.scaleType.toUpperCase() + (st.hasCassacaoRisk ? " • Atencao Jogo BH" : ""),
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

    // Capacitor LocalNotifications (agenda exata mesmo com o APK fechado em segundo plano)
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
                body: alm.dateStr + " as " + alm.timeStr + (alm.leadMinutes ? " (aviso " + alm.leadMinutes + "min)" : ""),
                schedule: { at: new Date(alm.triggerAtMs), allowWhileIdle: true },
                channelId: "azimute_group_msgs_sound_v2",
                extra: { nomadAlarmId: alm.id }
              };
            })
          }).catch(function () {});
        }
      }
    } catch (_) {}

    // Web Service Worker sync (para PWA / segundo plano fora da aba)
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
                body: alm.title + " (" + alm.dateStr + " " + alm.timeStr + ")",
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
    const statusLabel = st.status === "ferias"
      ? "FERIAS (" + escapeHtml(st.vacationLabel) + ")"
      : (st.status === "trabalho" ? "DIA DE TRABALHO (" + escapeHtml(cfg.scaleType.toUpperCase()) + ")" : "FOLGA PREVISTA");
    const statusColor = st.status === "ferias" ? "#C084FC" : (st.status === "trabalho" ? "#4ADE80" : "#9CA3AF");
    const riskHtml = st.events.length
      ? st.events.map(function (ev) {
        return `<div style="margin-top:4px;padding:6px 8px;border-radius:6px;background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.5);font-size:11px;color:#FCD34D;"><strong>RISCO DE CASSACAO DE FOLGA:</strong> ${escapeHtml(ev.title)} — ${escapeHtml(ev.venue)} (${escapeHtml(ev.severity || "ALTO")})</div>`;
      }).join("")
      : `<div style="font-size:11px;color:#6B7280;margin-top:4px;">Nenhum jogo de grande porte (Mineirao / Arena MRV) ou evento critico cadastrado para este dia.</div>`;

    insp.innerHTML =
      `<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">` +
      `<div><span style="font-size:11px;color:#9CA3AF;font-family:monospace;">${escapeHtml(st.date)}</span> <strong style="font-size:12px;color:${statusColor};margin-left:6px;">${statusLabel}</strong></div>` +
      `<button type="button" id="azCalQuickAlarmBtn" data-az-quick-alarm="${escapeHtml(st.date)}" style="padding:5px 10px;border-radius:6px;border:1px solid #C5A869;background:rgba(197,168,105,0.16);color:#E2CE99;font-size:11px;font-weight:700;cursor:pointer;">+ Agendar Alarme neste Dia</button>` +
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
      const blanks = Array(m.firstWeekday).fill(`<div></div>`).join("");
      const cells = m.days.map(function (d) {
        let bg = "rgba(39,39,42,0.72)";
        let border = "1px solid rgba(63,63,70,0.6)";
        let color = "#A1A1AA";
        if (d.isVacation) {
          bg = "rgba(168,85,247,0.28)";
          border = "1px solid rgba(192,132,252,0.7)";
          color = "#F3E8FF";
        } else if (d.isWork) {
          bg = "rgba(34,197,94,0.22)";
          border = "1px solid rgba(74,222,128,0.55)";
          color = "#DCFCE7";
        }
        if (d.hasCassacaoRisk) {
          border = "1.5px solid #F59E0B";
        }
        if (d.date === selectedDateStr) {
          border = "2px solid #FFFFFF";
        }
        const dot = d.hasCassacaoRisk
          ? `<span style="position:absolute;top:1px;right:2px;width:5px;height:5px;border-radius:99px;background:#F59E0B;"></span>`
          : "";
        return `<button type="button" data-az-cal-date="${d.date}" title="${escapeHtml(d.date + " • " + d.status + (d.hasCassacaoRisk ? " • Risco Cassacao BH" : ""))}" style="position:relative;min-height:24px;border-radius:4px;background:${bg};border:${border};color:${color};font-size:10px;font-weight:700;cursor:pointer;padding:0;">${d.day}${dot}</button>`;
      }).join("");
      const wHdr = WEEKDAYS_SHORT.map(function (w) {
        return `<div style="text-align:center;font-size:9px;color:#71717A;font-weight:700;">${w}</div>`;
      }).join("");
      return `<div style="background:#141416;border:1px solid #27272A;border-radius:8px;padding:8px;">` +
        `<div style="font-size:11px;font-weight:800;color:#C5A869;text-transform:uppercase;letter-spacing:.05em;margin-bottom:4px;">${m.name}</div>` +
        `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;margin-bottom:2px;">${wHdr}</div>` +
        `<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:2px;">${blanks}${cells}</div>` +
        `</div>`;
    }).join("");

    const vacListHtml = (cfg.vacations || []).map(function (v) {
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:4px 8px;border-radius:6px;background:rgba(168,85,247,0.14);border:1px solid rgba(192,132,252,0.4);font-size:11px;color:#E9D5FF;">` +
        `<span><b>${escapeHtml(v.label)}</b>: ${escapeHtml(v.startDate)} ate ${escapeHtml(v.endDate)}</span>` +
        `<button type="button" data-az-vac-del="${escapeHtml(v.id)}" style="background:none;border:none;color:#FCA5A5;font-weight:800;cursor:pointer;">Remover</button></div>`;
    }).join("") || `<div style="font-size:11px;color:#71717A;">Nenhum periodo de ferias registrado.</div>`;

    const alarmsHtml = alarms.slice(0, 8).map(function (a) {
      return `<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;padding:5px 8px;border-radius:6px;background:#18181B;border:1px solid #27272A;font-size:11px;">` +
        `<span style="color:#E4E4E7;"><b>${escapeHtml(a.title)}</b> • ${escapeHtml(a.dateStr)} ${escapeHtml(a.timeStr)}${a.fired ? (a.silencedByGroup ? " (Silenciado no Grupo)" : " (Disparado)") : ""}</span>` +
        `<button type="button" data-az-alm-del="${escapeHtml(a.id)}" style="background:none;border:none;color:#F87171;font-weight:700;cursor:pointer;">Excluir</button></div>`;
    }).join("") || `<div style="font-size:11px;color:#71717A;">Nenhum alarme ativo no momento.</div>`;

    mount.innerHTML =
      `<div style="display:flex;flex-direction:column;gap:10px;color:#F4F4F5;">` +
      `  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:flex-end;background:#18181B;border:1px solid rgba(197,168,105,0.3);border-radius:10px;padding:10px;">` +
      `    <label style="font-size:11px;color:#D4D4D8;">Ano<br><select id="azNomadCalYear" style="margin-top:3px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:5px 8px;">${[2025, 2026, 2027, 2028].map(function (y) { return `<option value="${y}" ${cfg.year === y ? "selected" : ""}>${y}</option>`; }).join("")}</select></label>` +
      `    <label style="font-size:11px;color:#D4D4D8;">Escala<br><select id="azNomadCalScale" style="margin-top:3px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:5px 8px;">` +
      `      <option value="12x36" ${cfg.scaleType === "12x36" ? "selected" : ""}>12x36</option>` +
      `      <option value="24x48" ${cfg.scaleType === "24x48" ? "selected" : ""}>24x48</option>` +
      `      <option value="24x72" ${cfg.scaleType === "24x72" ? "selected" : ""}>24x72</option>` +
      `      <option value="expediente" ${cfg.scaleType === "expediente" ? "selected" : ""}>Expediente (Seg-Sex)</option>` +
      `      <option value="custom" ${cfg.scaleType === "custom" ? "selected" : ""}>Personalizada</option>` +
      `    </select></label>` +
      `    <label style="font-size:11px;color:#D4D4D8;">1o Turno (Data Base)<br><input id="azNomadCalAnchor" type="date" value="${escapeHtml(cfg.anchorDate)}" style="margin-top:3px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 8px;" /></label>` +
      `    <div id="azNomadCalCustomWrap" style="display:${cfg.scaleType === "custom" ? "flex" : "none"};gap:6px;">` +
      `      <label style="font-size:11px;color:#D4D4D8;">Trab<br><input id="azNomadCalCustomWork" type="number" min="1" max="30" value="${Number(cfg.customWorkDays || 1)}" style="width:52px;margin-top:3px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 6px;" /></label>` +
      `      <label style="font-size:11px;color:#D4D4D8;">Folga<br><input id="azNomadCalCustomOff" type="number" min="1" max="30" value="${Number(cfg.customOffDays || 2)}" style="width:52px;margin-top:3px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 6px;" /></label>` +
      `    </div>` +
      `    <label style="font-size:11px;color:#D4D4D8;">Hora Turno<br><input id="azNomadCalShiftHour" type="time" value="${escapeHtml(cfg.shiftStartHour || "07:00")}" style="margin-top:3px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 8px;" /></label>` +
      `  </div>` +
      `  <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;font-size:11px;background:#141416;border:1px solid #27272A;border-radius:8px;padding:8px 10px;">` +
      `    <div style="display:flex;flex-wrap:wrap;gap:10px;">` +
      `      <span style="color:#4ADE80;">Trabalho: <b>${workCount}d</b></span>` +
      `      <span style="color:#A1A1AA;">Folga: <b>${offCount}d</b></span>` +
      `      <span style="color:#C084FC;">Ferias: <b>${vacCount}d</b></span>` +
      `      <span style="color:#FBBF24;">Jogos BH / Eventos (Cassacao): <b>${riskCount}d</b></span>` +
      `    </div>` +
      `    <span id="azNomadCalGroupSilenceBadge" style="font-size:10.5px;font-weight:800;padding:3px 8px;border-radius:99px;${inGroup ? "background:rgba(59,130,246,0.2);color:#93C5FD;border:1px solid rgba(59,130,246,0.5);" : "background:rgba(34,197,94,0.16);color:#86EFAC;border:1px solid rgba(34,197,94,0.4);"}">${inGroup ? "SILENCIADO (Em Grupo Ativo)" : "ALARMES ARMADOS (Segundo Plano)"}</span>` +
      `  </div>` +
      `  <div id="azNomadCalInspector" style="background:#18181B;border:1px solid #3F3F46;border-radius:8px;padding:9px 10px;"></div>` +
      `  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(215px,1fr));gap:8px;">${monthsHtml}</div>` +
      `  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px;">` +
      `    <div style="background:#18181B;border:1px solid #27272A;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:6px;">` +
      `      <div style="font-size:11.5px;font-weight:800;color:#C084FC;text-transform:uppercase;">Ferias Anuais (Cor Roxa no Calendario)</div>` +
      `      <div style="display:flex;gap:6px;flex-wrap:wrap;">` +
      `        <input id="azNomadVacStart" type="date" style="flex:1;min-width:110px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 6px;font-size:11px;" />` +
      `        <input id="azNomadVacEnd" type="date" style="flex:1;min-width:110px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 6px;font-size:11px;" />` +
      `        <input id="azNomadVacLabel" type="text" placeholder="Descricao (ex: 1o Periodo)" style="flex:1;min-width:120px;background:#09090B;border:1px solid #3F3F46;color:#FFF;border-radius:6px;padding:4px 6px;font-size:11px;" />` +
      `        <button type="button" id="azNomadVacAddBtn" style="padding:5px 10px;border-radius:6px;background:rgba(168,85,247,0.28);border:1px solid #C084FC;color:#F3E8FF;font-size:11px;font-weight:800;cursor:pointer;">+ Ferias</button>` +
      `      </div>` +
      `      <div style="display:flex;flex-direction:column;gap:4px;">${vacListHtml}</div>` +
      `    </div>` +
      `    <div style="background:#18181B;border:1px solid #27272A;border-radius:8px;padding:10px;display:flex;flex-direction:column;gap:6px;">` +
      `      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">` +
      `        <span style="font-size:11.5px;font-weight:800;color:#C5A869;text-transform:uppercase;">Alarmes de Turno & Eventos BH</span>` +
      `        <label style="font-size:11px;color:#D4D4D8;display:flex;align-items:center;gap:4px;"><input id="azNomadAutoAlarmToggle" type="checkbox" ${cfg.autoShiftAlarm ? "checked" : ""} /> Auto Turno (-45m)</label>` +
      `      </div>` +
      `      <div style="display:flex;flex-direction:column;gap:4px;">${alarmsHtml}</div>` +
      `    </div>` +
      `  </div>` +
      `</div>`;

    renderDayInspector(mount, selectedDateStr, cfg);

    // Delegation no container estavel #azNomadCalendarMount (criado apenas uma vez)
    if (!mount._azCalDelegated) {
      mount._azCalDelegated = true;
      mount.addEventListener("change", function (ev) {
        const tgt = ev.target;
        if (!tgt) return;
        const cur = loadConfig();
        if (tgt.id === "azNomadCalYear") { cur.year = parseInt(tgt.value, 10) || cur.year; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalScale") { cur.scaleType = tgt.value || "12x36"; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalAnchor") { cur.anchorDate = tgt.value || cur.anchorDate; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalCustomWork") { cur.customWorkDays = parseInt(tgt.value, 10) || 1; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalCustomOff") { cur.customOffDays = parseInt(tgt.value, 10) || 2; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadCalShiftHour") { cur.shiftStartHour = tgt.value || "07:00"; saveConfig(cur); renderCalendarUi(); }
        else if (tgt.id === "azNomadAutoAlarmToggle") { cur.autoShiftAlarm = Boolean(tgt.checked); saveConfig(cur); renderCalendarUi(); }
      });
      mount.addEventListener("click", function (ev) {
        const dayBtn = ev.target && ev.target.closest ? ev.target.closest("[data-az-cal-date]") : null;
        if (dayBtn) {
          selectedDateStr = dayBtn.getAttribute("data-az-cal-date") || selectedDateStr;
          renderCalendarUi();
          return;
        }
        const delVac = ev.target && ev.target.closest ? ev.target.closest("[data-az-vac-del]") : null;
        if (delVac) {
          removeVacation(delVac.getAttribute("data-az-vac-del"));
          return;
        }
        const delAlm = ev.target && ev.target.closest ? ev.target.closest("[data-az-alm-del]") : null;
        if (delAlm) {
          removeAlarm(delAlm.getAttribute("data-az-alm-del"));
          return;
        }
        if (ev.target && ev.target.id === "azNomadVacAddBtn") {
          const s = mount.querySelector("#azNomadVacStart")?.value || "";
          const e = mount.querySelector("#azNomadVacEnd")?.value || "";
          const lbl = mount.querySelector("#azNomadVacLabel")?.value || "";
          if (!addVacation(s, e, lbl) && typeof global.showToast === "function") {
            global.showToast("Informe data inicial e final validas para registrar ferias.");
          }
          return;
        }
        const qBtn = ev.target && ev.target.closest ? ev.target.closest("[data-az-quick-alarm]") : null;
        if (qBtn) {
          const qDate = qBtn.getAttribute("data-az-quick-alarm") || selectedDateStr || todayYmd();
          const cur = loadConfig();
          addAlarm(qDate, cur.shiftStartHour || "07:00", "Turno " + qDate, cur.leadMinutes || 45);
          if (typeof global.showToast === "function") global.showToast("Alarme de turno adicionado para " + qDate + ".");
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
    BH_MAJOR_MATCHES: BH_MAJOR_MATCHES,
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
