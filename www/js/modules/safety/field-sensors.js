/* AZIMUTE — www/js/modules/safety/field-sensors.js
 * Módulo de sensores de campo: palavras-chave de voz, detector local de
 * assinatura acústica de disparo e detector de corrida (acelerômetro + GPS).
 *
 * ARQUITETURA E RESTRIÇÕES DE SEGUNDO PLANO (PWA vs. ANDROID CAPACITOR):
 * - Em PWA puro (navegador mobile/desktop), o navegador suspende
 *   timers JS, Web Audio (AudioContext) e Web Speech API (SpeechRecognition)
 *   quando a tela é bloqueada ou o app vai para segundo plano.
 * - No Android empacotado via Capacitor, a continuidade com tela bloqueada
 *   depende de Serviço em Primeiro Plano (Foreground Service:
 *   AzimuteBgMqttService / AzimuteQthService) com WAKE_LOCK e canal de
 *   notificação de alta prioridade para manter o enlace MQTT e o GPS ativos.
 * - Privacidade: nenhum áudio bruto é gravado ou transmitido; a análise de
 *   impulso acústico e de palavras-chave ocorre localmente apenas quando
 *   explicitamente ativada pelo usuário nos controles abaixo.
 */
(function (global) {
  "use strict";

  const KW_KEY = "az_field_voice_keywords_v1";
  const DEFAULT_KEYWORDS = "socorro, ajuda, emergencia, disparo";
  const RUN_SPEED_THRESHOLD_MPS = 2.8; // ~10.0 km/h
  const RUN_COOLDOWN_MS = 45000;
  const GUNSHOT_COOLDOWN_MS = 15000;

  const state = {
    voiceActive: false,
    gunshotActive: false,
    runActive: false,
    recognition: null,
    audioCtx: null,
    audioStream: null,
    audioRaf: 0,
    lastGunshotAt: 0,
    lastRunAt: 0,
    lastMotionSpikeAt: 0,
    motionHandler: null,
    runCheckInterval: 0,
    pendingAlert: null
  };

  function getKeywordsList() {
    let raw = DEFAULT_KEYWORDS;
    try {
      raw = localStorage.getItem(KW_KEY) || DEFAULT_KEYWORDS;
    } catch (_) {}
    return raw
      .split(",")
      .map((s) => s.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
      .filter((s) => s.length >= 3);
  }

  function saveKeywords(val) {
    const clean = String(val || "").trim() || DEFAULT_KEYWORDS;
    try {
      localStorage.setItem(KW_KEY, clean);
    } catch (_) {}
  }

  function getOperatorLabel() {
    try {
      if (global.AzOperatorAccount && typeof global.AzOperatorAccount.getProfile === "function") {
        const p = global.AzOperatorAccount.getProfile();
        if (p && p.indicativo) return p.indicativo;
      }
    } catch (_) {}
    const tac = (global.AzTac && global.AzTac.tac) || {};
    return tac.myQra || "Integrante";
  }

  function getCurrentQthText() {
    const st = document.getElementById("hudCurrentStreet");
    const sub = document.getElementById("hudCurrentSuburb");
    const sTxt = st ? st.textContent.trim() : "";
    const bTxt = sub ? sub.textContent.trim() : "";
    if (sTxt && !/Sincronizando|Aguardando/i.test(sTxt)) {
      return [sTxt, bTxt].filter(Boolean).join(" - ");
    }
    const tac = (global.AzTac && global.AzTac.tac) || {};
    if (tac.myPos && Number.isFinite(tac.myPos.lat)) {
      return `${Number(tac.myPos.lat).toFixed(5)}, ${Number(tac.myPos.lng).toFixed(5)}`;
    }
    return "Localização em sincronização";
  }

  function getHeadingCardinal() {
    const tac = (global.AzTac && global.AzTac.tac) || {};
    const hdg = Number(tac.myHeading || (tac.myPos && tac.myPos.heading));
    if (!Number.isFinite(hdg)) return "N/D";
    const dirs = ["Norte", "Nordeste", "Leste", "Sudeste", "Sul", "Sudoeste", "Oeste", "Noroeste"];
    return dirs[Math.round((((hdg % 360) + 360) % 360) / 45) % 8];
  }

  function sendLockscreenAlert(title, body, tag) {
    try {
      if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            if (reg && typeof reg.showNotification === "function" && typeof Notification !== "undefined" && Notification.permission === "granted") {
              reg.showNotification(title, {
                body,
                tag: tag || "az-field-alert",
                renotify: true,
                requireInteraction: true,
                vibrate: [220, 100, 220, 100, 300]
              });
            }
          })
          .catch(() => {});
      } else if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification(title, { body, tag: tag || "az-field-alert", requireInteraction: true });
      }
    } catch (_) {}
  }

  function broadcastFieldAlert(alertType, message) {
    if (global.AzTac && typeof global.AzTac.broadcastPacket === "function") {
      try {
        global.AzTac.broadcastPacket({
          kind: "field_alert",
          alertType,
          qra: getOperatorLabel(),
          qth: getCurrentQthText(),
          message,
          ts: Date.now()
        });
      } catch (_) {}
    }
    if (typeof global.showToast === "function") {
      global.showToast(message, 4500, true);
    }
  }

  function showPendingAlertBox(alertType, message) {
    state.pendingAlert = { alertType, message };
    const box = document.getElementById("aphFieldSensorAlertBox");
    const txt = document.getElementById("aphFieldSensorAlertText");
    if (txt) txt.textContent = message;
    if (box) box.classList.remove("hidden");
  }

  function confirmPendingAlert() {
    if (!state.pendingAlert) return;
    broadcastFieldAlert(state.pendingAlert.alertType, state.pendingAlert.message);
    sendLockscreenAlert("Alerta de Campo Confirmado", state.pendingAlert.message, "az-field-confirmed");
    state.pendingAlert = null;
    const box = document.getElementById("aphFieldSensorAlertBox");
    if (box) box.classList.add("hidden");
  }

  function updateSensorUi() {
    const vLbl = document.getElementById("lblFieldVoiceState");
    const gLbl = document.getElementById("lblFieldGunshotState");
    const rLbl = document.getElementById("lblFieldRunState");
    const pill = document.getElementById("aphFieldSensorStatusPill");
    if (vLbl) {
      vLbl.textContent = state.voiceActive ? "ON" : "OFF";
      vLbl.className = "text-[10px] font-mono font-bold " + (state.voiceActive ? "text-[#4ADE80]" : "text-gray-400");
    }
    if (gLbl) {
      gLbl.textContent = state.gunshotActive ? "ON" : "OFF";
      gLbl.className = "text-[10px] font-mono font-bold " + (state.gunshotActive ? "text-[#4ADE80]" : "text-gray-400");
    }
    if (rLbl) {
      rLbl.textContent = state.runActive ? "ON" : "OFF";
      rLbl.className = "text-[10px] font-mono font-bold " + (state.runActive ? "text-[#4ADE80]" : "text-gray-400");
    }
    const activeCount = (state.voiceActive ? 1 : 0) + (state.gunshotActive ? 1 : 0) + (state.runActive ? 1 : 0);
    if (pill) {
      pill.textContent = activeCount > 0 ? `${activeCount} sensor(es) ativo(s)` : "Inativo";
      pill.className = "text-[10.5px] font-mono " + (activeCount > 0 ? "text-[#C5A869] font-bold" : "text-gray-400");
    }
  }

  /* ==================== 1. PALAVRAS-CHAVE DE VOZ ==================== */
  function toggleVoice() {
    if (state.voiceActive) {
      state.voiceActive = false;
      if (state.recognition) {
        try { state.recognition.stop(); } catch (_) {}
        state.recognition = null;
      }
      updateSensorUi();
      return;
    }
    const SpeechRec = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SpeechRec) {
      if (typeof global.showToast === "function") global.showToast("Reconhecimento de voz indisponível neste navegador.");
      return;
    }
    const rec = new SpeechRec();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      const kws = getKeywordsList();
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        const transcript = String(ev.results[i][0].transcript || "")
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        const hit = kws.find((k) => transcript.includes(k));
        if (hit) {
          const isFinalRes = Boolean(ev.results[i] && ev.results[i].isFinal);
          const msg = `${getOperatorLabel()} acionou palavra-chave "${hit}" em ${getCurrentQthText()}.`;
          showPendingAlertBox("voice_keyword", msg);
          broadcastFieldAlert("voice_keyword", msg);
          sendLockscreenAlert("Alerta por Voz", msg, "az-voice-alert");
          if (hit === "socorro" && isFinalRes && global.AzSosPriority && typeof global.AzSosPriority.schedulePreSos === "function") {
            global.AzSosPriority.schedulePreSos("VOZ_SOCORRO", 5);
          }
          break;
        }
      }
    };
    rec.onend = () => {
      if (state.voiceActive) {
        try { rec.start(); } catch (_) {}
      }
    };
    rec.onerror = () => {};
    try {
      rec.start();
      state.recognition = rec;
      state.voiceActive = true;
    } catch (_) {
      state.voiceActive = false;
    }
    updateSensorUi();
  }

  /* ==================== 2. DETECTOR DE DISPAROS (ÁUDIO LOCAL) ==================== */
  async function toggleGunshot() {
    if (state.gunshotActive) {
      state.gunshotActive = false;
      if (state.audioRaf) cancelAnimationFrame(state.audioRaf);
      state.audioRaf = 0;
      if (state.audioStream) {
        try { state.audioStream.getTracks().forEach((t) => t.stop()); } catch (_) {}
        state.audioStream = null;
      }
      if (state.audioCtx) {
        try { state.audioCtx.close(); } catch (_) {}
        state.audioCtx = null;
      }
      updateSensorUi();
      return;
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
      if (typeof global.showToast === "function") global.showToast("Microfone indisponível neste dispositivo.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      const AudioCtx = global.AudioContext || global.webkitAudioContext;
      const ctx = new AudioCtx();
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 1024;
      src.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);

      state.audioStream = stream;
      state.audioCtx = ctx;
      state.gunshotActive = true;

      const tick = () => {
        if (!state.gunshotActive) return;
        analyser.getFloatTimeDomainData(buf);
        let peak = 0;
        let sumSq = 0;
        for (let i = 0; i < buf.length; i++) {
          const abs = Math.abs(buf[i]);
          if (abs > peak) peak = abs;
          sumSq += buf[i] * buf[i];
        }
        const rms = Math.sqrt(sumSq / buf.length) || 0.0001;
        const crest = peak / rms;
        const now = Date.now();
        // Assinatura de impulso abrupto de alta energia (pico >= 0.88 e fator de crista >= 6.2)
        if (peak >= 0.88 && crest >= 6.2 && now - state.lastGunshotAt > GUNSHOT_COOLDOWN_MS) {
          const prevSpikeAt = state.lastMotionSpikeAt || 0;
          state.lastMotionSpikeAt = now;
          // Exige confirmacao dupla (2 impulsos em <= 2.5s) para reduzir falso positivo de porta/palma
          if (now - prevSpikeAt <= 2500) {
            state.lastGunshotAt = now;
            const msg = `Possível disparo detectado próximo a ${getOperatorLabel()} em ${getCurrentQthText()}.`;
            showPendingAlertBox("gunshot", msg);
            sendLockscreenAlert("Alerta Acústico", msg, "az-gunshot-alert");
            if (global.AzSosPriority && typeof global.AzSosPriority.schedulePreSos === "function") {
              global.AzSosPriority.schedulePreSos("DISPARO", 5);
            }
          }
        }
        state.audioRaf = requestAnimationFrame(tick);
      };
      state.audioRaf = requestAnimationFrame(tick);
    } catch (_) {
      state.gunshotActive = false;
      if (typeof global.showToast === "function") global.showToast("Permissão de microfone necessária para detector de disparos.");
    }
    updateSensorUi();
  }

  /* ==================== 3. DETECTOR DE CORRIDA (ACELERÔMETRO + GPS) ==================== */
  function triggerRunAlert() {
    const now = Date.now();
    if (now - state.lastRunAt < RUN_COOLDOWN_MS) return;
    state.lastRunAt = now;
    const msg = `${getOperatorLabel()} iniciou deslocamento em corrida em ${getCurrentQthText()}, sentido ${getHeadingCardinal()}.`;
    sendLockscreenAlert("Deslocamento em Corrida", msg, "az-run-alert");
    broadcastFieldAlert("run_sprint", msg);
  }

  function toggleRun() {
    if (state.runActive) {
      state.runActive = false;
      if (state.motionHandler) {
        global.removeEventListener("devicemotion", state.motionHandler);
        state.motionHandler = null;
      }
      if (state.runCheckInterval) {
        clearInterval(state.runCheckInterval);
        state.runCheckInterval = 0;
      }
      updateSensorUi();
      return;
    }

    state.runActive = true;
    state.motionHandler = (ev) => {
      if (!state.runActive) return;
      const acc = ev.accelerationIncludingGravity || ev.acceleration;
      if (!acc) return;
      const mag = Math.sqrt((acc.x || 0) ** 2 + (acc.y || 0) ** 2 + (acc.z || 0) ** 2);
      // Pico de passada acima da gravidade (~18 m/s^2)
      if (mag > 18.5) {
        state.lastMotionSpikeAt = Date.now();
      }
    };
    global.addEventListener("devicemotion", state.motionHandler, { passive: true });

    state.runCheckInterval = setInterval(() => {
      if (!state.runActive) return;
      const tac = (global.AzTac && global.AzTac.tac) || {};
      const speedMps = Number(tac.myPos && tac.myPos.speed);
      const recentMotion = Date.now() - state.lastMotionSpikeAt < 4000;
      if (Number.isFinite(speedMps) && speedMps >= RUN_SPEED_THRESHOLD_MPS && recentMotion) {
        triggerRunAlert();
      }
    }, 2000);

    updateSensorUi();
  }

  function initFieldSensors() {
    const inp = document.getElementById("aphFieldVoiceKeywordsInput");
    if (inp) {
      try {
        inp.value = localStorage.getItem(KW_KEY) || DEFAULT_KEYWORDS;
      } catch (_) {
        inp.value = DEFAULT_KEYWORDS;
      }
    }
    updateSensorUi();
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initFieldSensors);
    } else {
      initFieldSensors();
    }
  }

  global.AzFieldSensors = {
    init: initFieldSensors,
    toggleVoice,
    toggleGunshot,
    toggleRun,
    saveKeywords,
    confirmPendingAlert,
    getState: () => ({
      voiceActive: state.voiceActive,
      gunshotActive: state.gunshotActive,
      runActive: state.runActive
    })
  };
})(typeof window !== "undefined" ? window : globalThis);
