/* ==========================================================================
   AZIMUTE — www/js/core/notification-audio-hub.js
   AudioRouteGuard (Som apenas com fone de ouvido detectado + badge FONE ATIVO / SEM FONE)
   e NotificationHub (Heads-Up externo Web + Capacitor Android sobre outros apps).
   ========================================================================== */
(function (global) {
  "use strict";

  if (global.AzNotificationHub && global.AzAudioRouteGuard) return;

  const HEADPHONE_RE = /\b(headphone|headphones|headset|earphone|earphones|earbud|earbuds|airpod|airpods|buds|fone|bluetooth|a2dp|hands-?free|hfp|usb\s*audio|usb-?c|dac|ctia|trrs|aprs|k1|wired)\b/i;
  const SPEAKER_ONLY_RE = /^(speaker|alto-?falante|phone\s*speaker|earpiece|default|communications)$/i;

  let routeState = {
    hasHeadphones: false,
    kind: "speaker",
    label: "Alto-falante do aparelho",
    source: "init",
    updatedAt: 0
  };
  let routeListenersBound = false;
  let mockRouteOverride = null;
  const routeSubscribers = new Set();
  let p2VoicePttActive = false;
  const activeMonitorGates = new Set();

  function classifyMediaDevices(list) {
    const arr = Array.isArray(list) ? list : [];
    for (let i = 0; i < arr.length; i++) {
      const d = arr[i];
      if (!d || (d.kind !== "audiooutput" && d.kind !== "audioinput")) continue;
      const lbl = String(d.label || "").trim();
      if (!lbl || SPEAKER_ONLY_RE.test(lbl)) continue;
      if (HEADPHONE_RE.test(lbl)) {
        return {
          hasHeadphones: true,
          kind: /bluetooth|airpod|buds|a2dp|hfp/i.test(lbl) ? "bluetooth" : "wired",
          label: lbl.slice(0, 42),
          source: "mediaDevices"
        };
      }
    }
    return {
      hasHeadphones: false,
      kind: "speaker",
      label: "Alto-falante do aparelho",
      source: "mediaDevices"
    };
  }

  function applyRouteState(next) {
    const clean = {
      hasHeadphones: Boolean(next && next.hasHeadphones),
      kind: String((next && next.kind) || (next && next.hasHeadphones ? "wired" : "speaker")),
      label: String((next && next.label) || (next && next.hasHeadphones ? "Fone conectado" : "Alto-falante do aparelho")),
      source: String((next && next.source) || "probe"),
      updatedAt: Date.now()
    };
    const changed = clean.hasHeadphones !== routeState.hasHeadphones || clean.kind !== routeState.kind;
    routeState = clean;
    syncRouteUiBadges();
    if (changed || clean.source === "mock") {
      routeSubscribers.forEach(function (fn) {
        try { fn(routeState); } catch (_) {}
      });
      if (global.AzRuntime && global.AzRuntime.events) {
        global.AzRuntime.events.emit("audio:route-changed", routeState);
      }
    }
    return routeState;
  }

  async function refreshAudioRoute() {
    if (mockRouteOverride !== null) {
      return applyRouteState(mockRouteOverride);
    }
    const capPlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (capPlugin && typeof capPlugin.getAudioRouteStatus === "function") {
      try {
        const res = await capPlugin.getAudioRouteStatus();
        if (res && typeof res.hasHeadphones === "boolean") {
          return applyRouteState({
            hasHeadphones: res.hasHeadphones,
            kind: res.kind || (res.hasHeadphones ? "wired" : "speaker"),
            label: res.label || (res.hasHeadphones ? "Fone detectado" : "Sem fone"),
            source: "android-audio-manager"
          });
        }
      } catch (_) {}
    }

    if (global.navigator && global.navigator.mediaDevices && typeof global.navigator.mediaDevices.enumerateDevices === "function") {
      try {
        const devs = await global.navigator.mediaDevices.enumerateDevices();
        return applyRouteState(classifyMediaDevices(devs));
      } catch (_) {}
    }
    return applyRouteState({ hasHeadphones: false, kind: "speaker", label: "Sem fone", source: "fallback" });
  }

  function bindAudioRouteListeners() {
    if (routeListenersBound) return;
    routeListenersBound = true;
    try {
      const md = global.navigator && global.navigator.mediaDevices;
      if (md && typeof md.addEventListener === "function") {
        md.addEventListener("devicechange", function () {
          refreshAudioRoute();
        });
      }
    } catch (_) {}
    if (typeof global.addEventListener === "function") {
      global.addEventListener("az:audio-route-changed", function (ev) {
        const detail = ev && ev.detail;
        if (detail && typeof detail.hasHeadphones === "boolean") {
          applyRouteState({
            hasHeadphones: detail.hasHeadphones,
            kind: detail.kind || (detail.hasHeadphones ? "wired" : "speaker"),
            label: detail.label || (detail.hasHeadphones ? "Fone conectado" : "Sem fone"),
            source: "native-event"
          });
        } else {
          refreshAudioRoute();
        }
      });
    }
    refreshAudioRoute();
  }

  let incursaoModeActive = false;

  function syncRouteUiBadges() {
  if (typeof document === "undefined") return;
  const active = Boolean(routeState.hasHeadphones);
  const svg = active ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>' : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  const tip = active ? "Fone ativo" : (incursaoModeActive ? "Incursão sem fone: PTT cortado. Confira/ajuste seu volume do HT" : "Sem fone: PTT e áudio liberados no viva-voz normal.");
  ["azHeadphoneRouteBadge", "azWaHeadphoneRouteBadge", "azCfgHeadphoneStatusBadge"].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = svg; el.title = tip;
    el.classList.toggle("is-headphones-on", active);
    el.classList.toggle("is-headphones-off", !active);
  });
}

  const AudioRouteGuard = {
    hasHeadphones: function () { return Boolean(routeState.hasHeadphones); },
    isIncursaoMode: function () { return Boolean(incursaoModeActive); },
    setIncursaoMode: function (active) {
      incursaoModeActive = Boolean(active);
      syncRouteUiBadges();
      return incursaoModeActive;
    },
    canUsePttAudio: function () { return incursaoModeActive ? Boolean(routeState.hasHeadphones) : true; },
    canPlayGroupAudio: function (userInitiated) { return Boolean(userInitiated) || Boolean(routeState.hasHeadphones); },
    getRouteInfo: function () { return Object.assign({}, routeState); },
    classifyMediaDevices: classifyMediaDevices,
    refresh: refreshAudioRoute,
    bind: bindAudioRouteListeners,
    syncUiBadges: syncRouteUiBadges,
    onChange: function (fn) {
      if (typeof fn !== "function") return function () {};
      routeSubscribers.add(fn);
      return function () { routeSubscribers.delete(fn); };
    },
    setMockState: function (nextState) {
      mockRouteOverride = nextState ? Object.assign({}, nextState, { source: "mock" }) : null;
      if (mockRouteOverride) return applyRouteState(mockRouteOverride);
      return refreshAudioRoute();
    },
    isPttVoiceActive: function () { return Boolean(p2VoicePttActive); },
    setPttVoiceActive: function (active) {
      p2VoicePttActive = Boolean(active);
      if (global.AzMeshCodec && typeof global.AzMeshCodec.setPttVoiceBusy === "function") {
        global.AzMeshCodec.setPttVoiceBusy(p2VoicePttActive);
      }
      activeMonitorGates.forEach(function (g) {
        try { g.setVoiceActive(p2VoicePttActive); } catch (_) {}
      });
      return p2VoicePttActive;
    },
    createP2MonitorFilter: function (audioCtx, sourceNode, destNode) {
      if (!audioCtx || !sourceNode) return null;
      const notchMark = audioCtx.createBiquadFilter();
      notchMark.type = "peaking";
      notchMark.frequency.value = 1700;
      notchMark.Q.value = 1.1;
      notchMark.gain.value = 0;
      const gateGain = audioCtx.createGain();
      gateGain.gain.value = 1.0;
      sourceNode.connect(notchMark);
      notchMark.connect(gateGain);
      if (destNode) gateGain.connect(destNode);
      const ctrl = {
        input: notchMark,
        output: gateGain,
        setDigitalBurstMute: function (muted) {
          const now = audioCtx.currentTime || 0;
          const suppress = Boolean(muted) && !p2VoicePttActive;
          notchMark.gain.setTargetAtTime(suppress ? -28 : 0, now, 0.004);
          gateGain.gain.setTargetAtTime(suppress ? 0.006 : 1.0, now, 0.004);
        },
        setVoiceActive: function (voiceOn) {
          const now = audioCtx.currentTime || 0;
          if (voiceOn) {
            notchMark.gain.setTargetAtTime(0, now, 0.003);
            gateGain.gain.setTargetAtTime(1.0, now, 0.003);
          }
        },
        dispose: function () {
          activeMonitorGates.delete(ctrl);
          try { notchMark.disconnect(); gateGain.disconnect(); } catch (_) {}
        }
      };
      activeMonitorGates.add(ctrl);
      return ctrl;
    }
  };

  /* -------------------- NotificationHub (WhatsApp Heads-Up + Sigilo sem fone) -------------------- */
  let permState = "default";
  let lastChimeAt = 0;

  function getWebPermission() {
    if (typeof global.Notification === "function" && global.Notification.permission) {
      permState = global.Notification.permission;
    }
    return permState;
  }

  function syncNotificationUiStatus() {
    if (typeof document === "undefined") return;
    const p = getWebPermission();
    const el = document.getElementById("azCfgNotifPermStatus");
    if (!el) return;
    if (p === "granted") {
      el.textContent = "CONCEDIDA";
      el.style.color = "#4ADE80";
    } else if (p === "denied") {
      el.textContent = "NEGADA (ATIVE NAS CONFIGURACOES DO APARELHO)";
      el.style.color = "#EF4444";
    } else {
      el.textContent = "PENDENTE";
      el.style.color = "#F59E0B";
    }
  }

  async function requestNotificationPermission() {
    const capPlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (capPlugin && typeof capPlugin.requestPostNotificationsPermission === "function") {
      try {
        const res = await capPlugin.requestPostNotificationsPermission();
        if (res && res.granted) permState = "granted";
      } catch (_) {}
    }
    try {
      const localNotifs = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
      if (localNotifs && typeof localNotifs.requestPermissions === "function") {
        const resL = await localNotifs.requestPermissions();
        if (resL && resL.display === "granted") permState = "granted";
      }
    } catch (_) {}
    try {
      const isAutomatedHeadless = Boolean(global.navigator && (global.navigator.webdriver || /Headless/i.test(String(global.navigator.userAgent || ""))));
      if (typeof global.Notification === "function" && global.Notification.permission === "default" && !isAutomatedHeadless) {
        permState = await global.Notification.requestPermission();
      } else if (typeof global.Notification === "function") {
        permState = global.Notification.permission;
      }
    } catch (_) {}
    syncNotificationUiStatus();
    return permState;
  }

  const CRITICAL_ALERTS_KEY = "az_pending_critical_alerts_v1";
  const CRITICAL_ALERT_TTL_MS = 45 * 60 * 1000;
  let sharedAudioCtx = null;
  let keepAliveOsc = null;
  let keepAliveGain = null;
  let keepAudioBusDesired = false;

  function readPendingCriticalAlerts() {
    try {
      if (typeof localStorage === "undefined") return [];
      const arr = JSON.parse(localStorage.getItem(CRITICAL_ALERTS_KEY) || "[]");
      if (!Array.isArray(arr)) return [];
      const now = Date.now();
      return arr.filter(function (a) { return a && (now - (Number(a.ts) || 0) <= CRITICAL_ALERT_TTL_MS); });
    } catch (_) {
      return [];
    }
  }

  function writePendingCriticalAlerts(list) {
    try {
      if (typeof localStorage === "undefined") return;
      localStorage.setItem(CRITICAL_ALERTS_KEY, JSON.stringify((list || []).slice(-20)));
    } catch (_) {}
  }

  function recordPendingCriticalAlert(entry) {
    if (!entry) return;
    const list = readPendingCriticalAlerts();
    const dedupId = String(entry.id || (entry.alertKind + "_" + entry.qra + "_" + Math.floor((entry.ts || Date.now()) / 10000)));
    const filtered = list.filter(function (a) { return String(a.id) !== dedupId; });
    filtered.push(Object.assign({}, entry, { id: dedupId, ts: Number(entry.ts) || Date.now() }));
    writePendingCriticalAlerts(filtered);
  }

  function ackPendingCriticalAlerts(alertKind) {
    const list = readPendingCriticalAlerts();
    if (!alertKind) {
      writePendingCriticalAlerts([]);
      return 0;
    }
    const target = String(alertKind).toUpperCase();
    const rem = list.filter(function (a) { return String(a.alertKind || "").toUpperCase() !== target; });
    writePendingCriticalAlerts(rem);
    return rem.length;
  }

  function keepAudioBusAlive(enable) {
    let radioAudioOn = false;
    try { if (typeof localStorage !== "undefined") radioAudioOn = localStorage.getItem("az_radio_audio") === "true"; } catch (_) {}
    if (enable && !radioAudioOn) enable = false;
    keepAudioBusDesired = Boolean(enable);
    const AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return false;
    try {
      if (!enable) {
        if (keepAliveOsc) { try { keepAliveOsc.stop(); keepAliveOsc.disconnect(); } catch (_) {} keepAliveOsc = null; }
        if (keepAliveGain) { try { keepAliveGain.disconnect(); } catch (_) {} keepAliveGain = null; }
        return true;
      }
      if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
        sharedAudioCtx = new AC();
      }
      if (sharedAudioCtx.state === "suspended") {
        sharedAudioCtx.resume().catch(function () {});
      }
      if (!keepAliveOsc && typeof sharedAudioCtx.createOscillator === "function") {
        keepAliveOsc = sharedAudioCtx.createOscillator();
        keepAliveGain = sharedAudioCtx.createGain();
        keepAliveOsc.type = "sine";
        keepAliveOsc.frequency.setValueAtTime(24, sharedAudioCtx.currentTime || 0);
        keepAliveGain.gain.setValueAtTime(0.00001, sharedAudioCtx.currentTime || 0);
        keepAliveOsc.connect(keepAliveGain);
        keepAliveGain.connect(sharedAudioCtx.destination);
        keepAliveOsc.start();
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function playGroupChimeWithHeadphoneGuard(urgentDoublePulse) {
    try { if (typeof localStorage !== "undefined" && localStorage.getItem("az_radio_beep") === null) localStorage.setItem("az_radio_beep", "false"); } catch (_) {}
    const now = Date.now();
    if (!urgentDoublePulse && (now - lastChimeAt < 1200)) return false;
    lastChimeAt = now;
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      const useShared = Boolean(sharedAudioCtx && sharedAudioCtx.state !== "closed");
      const ctx = useShared ? sharedAudioCtx : new AC();
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = urgentDoublePulse ? "triangle" : "sine";
      const t0 = ctx.currentTime || 0;
      osc.frequency.setValueAtTime(urgentDoublePulse ? 960 : 880, t0);
      osc.frequency.exponentialRampToValueAtTime(urgentDoublePulse ? 1320 : 1180, t0 + 0.09);
      if (urgentDoublePulse) {
        osc.frequency.setValueAtTime(960, t0 + 0.14);
        osc.frequency.exponentialRampToValueAtTime(1420, t0 + 0.24);
      }
      const dur = urgentDoublePulse ? 0.28 : 0.16;
      gain.gain.setValueAtTime(urgentDoublePulse ? 0.14 : 0.08, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.01);
      if (!useShared) {
        const closeTimer = setTimeout(function () { try { ctx.close(); } catch (_) {} }, 380);
        if (closeTimer && typeof closeTimer.unref === "function") closeTimer.unref();
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function openGroupChatTarget() {
    try { global.focus(); } catch (_) {}
    if (typeof global.azOpenWhatsappGroupModal === "function") {
      global.azOpenWhatsappGroupModal();
    } else if (global.AzTac && typeof global.AzTac.openWaGroupModal === "function") {
      global.AzTac.openWaGroupModal();
    } else if (typeof global.showView === "function") {
      global.showView("gps");
    }
  }

  function notifyIncomingRoomEvent(ev) {
    if (!ev) return false;
    const kind = String(ev.kind || "chat");
    const room = String(ev.room || ev.roomCode || "SALA").trim() || "SALA";
    const qra = String(ev.qra || "OPERADOR").trim() || "OPERADOR";
    let bodyText = String(ev.text || "").trim();
    if (kind === "ptt" && !bodyText) {
      bodyText = "Transmissao de Voz PTT";
    } else if (kind === "alert" && ev.alertKind && bodyText.indexOf(ev.alertKind) === -1) {
      bodyText = "[" + ev.alertKind + "] " + (bodyText || "Solicitacao imediata da equipe");
    } else if (!bodyText) {
      bodyText = "Nova atividade no grupo";
    }

    const tacRef = global.azTacState || global.azimuteTacState || null;
    const stealthOn = Boolean(ev.stealthMode || (tacRef && tacRef.stealthSilent));
    const silentSend = Boolean(ev.silentSend);
    const silent = stealthOn || silentSend || !Boolean(routeState.hasHeadphones);
    const isHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
    const modalOpen = Boolean(typeof ev.modalVisible === "boolean" ? ev.modalVisible : false);
    const isUrgentAlert = !stealthOn && !silentSend && (kind === "alert" || Boolean(ev.forceAudio));
    const transportTag = ev.transport ? (" [" + String(ev.transport).toUpperCase() + "]") : "";

    if (!stealthOn && !silentSend && ((!silent && !isHidden) || (isUrgentAlert && (!silent || ev.forceAudio)))) {
      playGroupChimeWithHeadphoneGuard(isUrgentAlert);
    }
    if (isUrgentAlert && !stealthOn && !silentSend) {
      const vibPattern = String(ev.alertKind || "").toUpperCase() === "REAGRUPAR"
        ? [500, 200, 500, 200, 800]
        : [260, 110, 260];
      if (typeof global.navigator !== "undefined" && typeof global.navigator.vibrate === "function") {
        try { global.navigator.vibrate(vibPattern); } catch (_) {}
      }
      if (isHidden) {
        recordPendingCriticalAlert({
          id: ev.id || "",
          alertKind: String(ev.alertKind || "ALERTA").toUpperCase(),
          qra: qra,
          room: room,
          text: bodyText,
          lat: ev.lat,
          lng: ev.lng,
          ts: Number(ev.ts || Date.now())
        });
        try {
          if (global.navigator && global.navigator.serviceWorker && global.navigator.serviceWorker.controller) {
            global.navigator.serviceWorker.controller.postMessage({
              type: "AZ_BG_CRITICAL_ALERT",
              id: ev.id || "",
              alertKind: String(ev.alertKind || "ALERTA").toUpperCase(),
              qra: qra,
              roomCode: room,
              text: bodyText,
              lat: ev.lat,
              lng: ev.lng,
              silent: Boolean(silent && !ev.forceAudio),
              ts: Number(ev.ts || Date.now())
            });
          }
        } catch (_) {}
      }
    }

    // 1. Nativo Android Capacitor (Heads-up banner sobre qualquer app com canal com som ou silencioso)
    const capPlugin = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (capPlugin && typeof capPlugin.showGroupMessageNotification === "function") {
      try {
        capPlugin.showGroupMessageNotification({
          qra: qra,
          room: room,
          text: bodyText,
          ts: Number(ev.ts || Date.now()),
          unreadCount: Number(ev.unreadCount || 1),
          silent: silent,
          imageDataUrl: (ev.imageDataUrl && ev.imageDataUrl.length <= 90000) ? ev.imageDataUrl : "",
          historyJson: ev.historyJson || JSON.stringify([{ qra: qra, text: bodyText, ts: ev.ts || Date.now() }])
        }).catch(function () {});
      } catch (_) {}
    }

    // 2. Suporte Capacitor LocalNotifications (agrupadas por sala/remetente, resposta rapida e Marcar como Lida)
    const localNotifs = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
    if (localNotifs && typeof localNotifs.schedule === "function") {
      try {
        ensureLocalNotifActionsRegistered(localNotifs);
        const groupKey = "az_rede_" + room;
        const notifId = 4400 + (Math.abs(hashNotifKey(room + ":" + (ev.senderUid || qra))) % 500);
        localNotifs.schedule({
          notifications: [{
            id: notifId,
            title: qra + " • " + room + transportTag,
            body: bodyText,
            group: groupKey,
            actionTypeId: "AZ_REDE_MSG_ACTIONS",
            channelId: silent ? "azimute_group_msgs_silent_v2" : "azimute_group_msgs_sound_v2",
            extra: {
              roomCode: room,
              msgId: ev.msgId || "",
              senderUid: ev.senderUid || "",
              senderQra: qra,
              transport: ev.transport || "4G",
              openGroupChat: true
            }
          }]
        }).catch(function () {});
      } catch (_) {}
    }

    // 3. Web Notification API / ServiceWorkerRegistration.showNotification
    if ((isHidden || !modalOpen) && typeof global.Notification === "function" && global.Notification.permission === "granted") {
      const title = qra + " • " + room;
      const nOpts = {
        body: bodyText,
        tag: isUrgentAlert ? ("az-crit-" + String(ev.alertKind || room)) : ("az-rede-" + room + "-" + String(ev.senderUid || qra)),
        renotify: !stealthOn && !silentSend,
        requireInteraction: Boolean(isUrgentAlert),
        silent: Boolean(stealthOn || silentSend || (silent && !ev.forceAudio)),
        vibrate: (!stealthOn && !silentSend && isUrgentAlert) ? [500, 200, 500, 200, 800] : undefined,
        actions: [
          { action: "reply_quick", title: "Responder" },
          { action: "mark_read", title: "Marcar como Lida" }
        ],
        icon: "./icon-192x192.png",
        badge: "./favicon-32x32.png",
        data: { openGroupChat: !isUrgentAlert, roomCode: room, kind: kind, alertKind: ev.alertKind || "", msgId: ev.msgId || "", senderUid: ev.senderUid || "", senderQra: qra }
      };
      if (global.navigator && global.navigator.serviceWorker && typeof global.navigator.serviceWorker.getRegistration === "function") {
        global.navigator.serviceWorker.getRegistration().then(function (reg) {
          if (reg && typeof reg.showNotification === "function") {
            return reg.showNotification(title, nOpts);
          }
          const n = new global.Notification(title, nOpts);
          n.onclick = openGroupChatTarget;
        }).catch(function () {
          try {
            const n = new global.Notification(title, nOpts);
            n.onclick = openGroupChatTarget;
          } catch (_) {}
        });
      } else {
        try {
          const n = new global.Notification(title, nOpts);
          n.onclick = openGroupChatTarget;
        } catch (_) {}
      }
      return true;
    }
    return false;
  }

  function reconcilePendingAlerts(reason) {
    if (keepAudioBusDesired && sharedAudioCtx && sharedAudioCtx.state === "suspended") {
      sharedAudioCtx.resume().catch(function () {});
    }
    const tac = global.azTacState || global.azimuteTacState || null;
    if (tac && tac.reagrupar && (!tac.reagrupar.active || tac.reagrupar.ackedByMe)) {
      ackPendingCriticalAlerts("REAGRUPAR");
    }
    const pending = readPendingCriticalAlerts();
    writePendingCriticalAlerts(pending);
    if (pending.length > 0) {
      try {
        if (typeof global.dispatchEvent === "function" && typeof global.CustomEvent === "function") {
          global.dispatchEvent(new global.CustomEvent("az:critical-alerts-reconciled", {
            detail: { reason: reason || "focus", count: pending.length, alerts: pending }
          }));
        }
      } catch (_) {}
    }
    return { count: pending.length, alerts: pending };
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        reconcilePendingAlerts("visibility_visible");
      } else if (keepAudioBusDesired) {
        keepAudioBusAlive(true);
      }
    });
  }

  // Listener de clique vindo do Service Worker notificationclick
  if (global.navigator && global.navigator.serviceWorker && typeof global.navigator.serviceWorker.addEventListener === "function") {
    try {
      global.navigator.serviceWorker.addEventListener("message", function (ev) {
        if (!ev || !ev.data) return;
        if (ev.data.type === "AZ_OPEN_GROUP_CHAT") {
          openGroupChatTarget();
        } else if (ev.data.type === "AZ_OPEN_CRITICAL_ALERT") {
          try { global.focus(); } catch (_) {}
          if (typeof global.showView === "function") global.showView("gps");
          reconcilePendingAlerts("sw_notification_click");
        }
      });
    } catch (_) {}
  }

  let _localNotifActionsReady = false;
  function hashNotifKey(s) {
    let h = 0;
    const str = String(s || "");
    for (let i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    return h;
  }

  function dispatchNotificationMarkRead(meta) {
    if (!meta) return false;
    if (global.AzRedeMensagens && typeof global.AzRedeMensagens.markMessageReadFromNotification === "function") {
      global.AzRedeMensagens.markMessageReadFromNotification(meta.msgId, meta.senderUid, meta.roomCode);
    } else if (global.AzGroupComms && typeof global.AzGroupComms.markSpecificMessageRead === "function") {
      global.AzGroupComms.markSpecificMessageRead(meta.msgId, meta.senderUid);
    }
    return true;
  }

  function dispatchNotificationQuickReply(meta, replyText) {
    const txt = String(replyText || "").trim();
    if (!txt) return false;
    dispatchNotificationMarkRead(meta);
    if (global.AzRedeMensagens && typeof global.AzRedeMensagens.sendQuickReplyFromNotification === "function") {
      return global.AzRedeMensagens.sendQuickReplyFromNotification(txt, meta);
    }
    if (global.AzGroupComms && typeof global.AzGroupComms.sendText === "function") {
      global.AzGroupComms.sendText(txt);
      return true;
    }
    return false;
  }

  function ensureLocalNotifActionsRegistered(plugin) {
    if (_localNotifActionsReady || !plugin) return;
    _localNotifActionsReady = true;
    try {
      if (typeof plugin.registerActionTypes === "function") {
        plugin.registerActionTypes({
          types: [{
            id: "AZ_REDE_MSG_ACTIONS",
            actions: [
              { id: "reply_quick", title: "Responder", input: true, inputButtonTitle: "Enviar", inputPlaceholder: "Resposta rapida..." },
              { id: "mark_read", title: "Marcar como Lida", foreground: false }
            ]
          }]
        }).catch(function () {});
      }
      if (typeof plugin.addListener === "function") {
        plugin.addListener("localNotificationActionPerformed", function (evt) {
          if (!evt) return;
          const actId = evt.actionId || "";
          const extra = (evt.notification && evt.notification.extra) || {};
          if (actId === "mark_read") {
            dispatchNotificationMarkRead(extra);
          } else if (actId === "reply_quick") {
            if (evt.inputValue) dispatchNotificationQuickReply(extra, evt.inputValue);
            else openGroupChatTarget();
          } else {
            openGroupChatTarget();
          }
        });
      }
    } catch (_) {}
  }

  if (global.navigator && global.navigator.serviceWorker && typeof global.navigator.serviceWorker.addEventListener === "function") {
    try {
      global.navigator.serviceWorker.addEventListener("message", function (ev) {
        if (!ev || !ev.data) return;
        if (ev.data.type === "AZ_MARK_MSG_READ") {
          dispatchNotificationMarkRead(ev.data);
        } else if (ev.data.type === "AZ_QUICK_REPLY_PROMPT") {
          openGroupChatTarget();
          if (global.AzRedeMensagens && typeof global.AzRedeMensagens.focusQuickReply === "function") {
            global.AzRedeMensagens.focusQuickReply(ev.data);
          }
        }
      });
    } catch (_) {}
  }

  global.AzAudioRouteGuard = AudioRouteGuard;
  global.AzNotificationHub = {
    requestPermission: requestNotificationPermission,
    getPermissionStatus: getWebPermission,
    syncUiStatus: syncNotificationUiStatus,
    keepAudioBusAlive: keepAudioBusAlive,
    getPendingCriticalAlerts: readPendingCriticalAlerts,
    ackPendingCriticalAlerts: ackPendingCriticalAlerts,
    reconcilePendingAlerts: reconcilePendingAlerts,
    playGroupChimeIfHeadphones: playGroupChimeWithHeadphoneGuard,
    playUrgentAlert: function (ev) {
      return notifyIncomingRoomEvent(Object.assign({ kind: "alert", forceAudio: true }, ev || {}));
    },
    markReadFromNotification: dispatchNotificationMarkRead,
    quickReplyFromNotification: dispatchNotificationQuickReply,
    notifyIncomingRoomEvent: notifyIncomingRoomEvent
  };
})(typeof window !== "undefined" ? window : globalThis);
