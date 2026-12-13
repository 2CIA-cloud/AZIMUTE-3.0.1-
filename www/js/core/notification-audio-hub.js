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

  function syncRouteUiBadges() {
  if (typeof document === "undefined") return;
  const active = Boolean(routeState.hasHeadphones);
  const svg = active ? '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>' : '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/></svg>';
  const tip = active ? "Fone ativo" : "Sem fone: PTT e áudio liberados no alto-falante.";
  ["azHeadphoneRouteBadge", "azWaHeadphoneRouteBadge", "azCfgHeadphoneStatusBadge"].forEach(id => {
    const el = document.getElementById(id); if (!el) return;
    el.innerHTML = svg; el.title = tip;
    el.classList.toggle("is-headphones-on", active);
    el.classList.toggle("is-headphones-off", !active);
  });
}

  const AudioRouteGuard = {
    hasHeadphones: function () { return Boolean(routeState.hasHeadphones); },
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

  function playGroupChimeWithHeadphoneGuard() {
    
    const now = Date.now();
    if (now - lastChimeAt < 1200) return false;
    lastChimeAt = now;
    try {
      const AC = global.AudioContext || global.webkitAudioContext;
      if (!AC) return false;
      const ctx = new AC();
      if (ctx.state === "suspended") ctx.resume().catch(function () {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1180, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.17);
      setTimeout(function () { try { ctx.close(); } catch (_) {} }, 300);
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

    const silent = !Boolean(routeState.hasHeadphones);
    const isHidden = typeof document !== "undefined" ? Boolean(document.hidden) : false;
    const modalOpen = Boolean(typeof ev.modalVisible === "boolean" ? ev.modalVisible : false);
    const isUrgentAlert = kind === "alert" || Boolean(ev.forceAudio);

    if ((!silent && !isHidden) || (isUrgentAlert && (!silent || ev.forceAudio))) {
      playGroupChimeWithHeadphoneGuard();
    }
    if (isUrgentAlert && typeof global.navigator !== "undefined" && typeof global.navigator.vibrate === "function") {
      try { global.navigator.vibrate([260, 110, 260]); } catch (_) {}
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

    // 2. Suporte Capacitor LocalNotifications se instalado no runtime nativo
    const localNotifs = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.LocalNotifications;
    if (!capPlugin && localNotifs && typeof localNotifs.schedule === "function") {
      try {
        localNotifs.schedule({
          notifications: [{
            id: 4409,
            title: qra + " • " + room,
            body: bodyText,
            channelId: silent ? "azimute_group_msgs_silent_v2" : "azimute_group_msgs_sound_v2",
            extra: { roomCode: room, openGroupChat: true }
          }]
        }).catch(function () {});
      } catch (_) {}
    }

    // 3. Web Notification API / ServiceWorkerRegistration.showNotification
    if ((isHidden || !modalOpen) && typeof global.Notification === "function" && global.Notification.permission === "granted") {
      const title = qra + " • " + room;
      const nOpts = {
        body: bodyText,
        tag: "az-room-" + room,
        renotify: true,
        requireInteraction: false,
        silent: silent,
        icon: "./icon-192x192.png",
        badge: "./favicon-32x32.png",
        data: { openGroupChat: true, roomCode: room, kind: kind }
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

  // Listener de clique vindo do Service Worker notificationclick
  if (global.navigator && global.navigator.serviceWorker && typeof global.navigator.serviceWorker.addEventListener === "function") {
    try {
      global.navigator.serviceWorker.addEventListener("message", function (ev) {
        if (ev && ev.data && ev.data.type === "AZ_OPEN_GROUP_CHAT") {
          openGroupChatTarget();
        }
      });
    } catch (_) {}
  }

  global.AzAudioRouteGuard = AudioRouteGuard;
  global.AzNotificationHub = {
    requestPermission: requestNotificationPermission,
    getPermissionStatus: getWebPermission,
    syncUiStatus: syncNotificationUiStatus,
    playGroupChimeIfHeadphones: playGroupChimeWithHeadphoneGuard,
    playUrgentAlert: function (ev) {
      return notifyIncomingRoomEvent(Object.assign({ kind: "alert", forceAudio: true }, ev || {}));
    },
    notifyIncomingRoomEvent: notifyIncomingRoomEvent
  };
})(typeof window !== "undefined" ? window : globalThis);
