/* ==========================================================================
   AZIMUTE v3.0.1 — www/js/modules/voice/voice-tactical.js
   Central Unificada de Voz Tática (ISAC / J.A.R.V.I.S. + TTS Recepção PTT)
   Ouvinte desacoplado do AzRuntime com fila de prioridade, cooldown e silêncio em movimento.
   ========================================================================== */
(function (global) {
  "use strict";

  const rt = global.AzRuntime;
  const contracts = global.AzContracts;
  const TTS_STORAGE_KEY = "az_tac_tts_voice_uri";
  const STEALTH_KEY = "az_stealth_silent_v1";
  const AUTO_QTH_KEY = "az_voice_auto_qth_v1";

  const JARVIS_NATO = {
    A: "Alfa", B: "Bravo", C: "Charlie", D: "Delta", E: "Eco", F: "Foxtrot", G: "Golf", H: "Hotel",
    I: "India", J: "Juliet", K: "Kilo", L: "Lima", M: "Mike", N: "November", O: "Oscar", P: "Papa",
    Q: "Quebec", R: "Romeo", S: "Sierra", T: "Tango", U: "Uniform", V: "Victor", W: "Whiskey",
    X: "X-Ray", Y: "Yankee", Z: "Zulu"
  };

  const JARVIS_SPRITE_URL = "AUDIO JARVIS/AUDIO JARVIS 21 FALAS.mp3";
  const JARVIS_SPRITE_CLIPS = {
    "drone-no-ar": [0.0, 0.92],
    "iniciando-reconhecimento-perimetro": [0.95, 3.08],
    "recon_start": [0.0, 3.08],
    "recon_divergent": [3.45, 9.15],
    "recon_done": [9.15, 13.05],
    "recon_bg_done": [13.05, 16.25],
    "domo_limit": [16.25, 19.05],
    "domo_on": [19.05, 22.05],
    "domo_out": [22.05, 25.15],
    "domo_in": [25.15, 27.35],
    "ponto_alfa": [27.35, 29.35],
    "ponto_bravo": [29.35, 31.35],
    "ponto_charlie": [31.35, 33.35],
    "ponto_delta": [33.35, 35.15],
    "ponto_eco": [35.15, 36.75],
    "nova_msg": [36.75, 38.65],
    "condicoes-meteorologicas-favoraveis": [38.65, 42.45],
    "alerta-meteorologico-rajadas-vento": [42.45, 51.55],
    "rota_aprox": [51.55, 55.55],
    "exposicao_visual": [55.55, 59.5]
  };

  let ttsVoices = [];
  const cooldownMap = Object.create(null);
  const secondaryHooks = { pause: null, resume: null, humActive: null };
  let stealthSilent = false;
  try { stealthSilent = localStorage.getItem(STEALTH_KEY) === "true"; } catch (_) {}

  function getTacRef() {
    return (global.AzTac && global.AzTac.tac) || global.azTacState || {};
  }

  function isMutedNow() {
    const tac = getTacRef();
    return Boolean(stealthSilent || tac.stealthSilent || tac.audioMuted);
  }

  function canSpeakWithCooldown(category, cooldownMs) {
    if (!category) return true;
    const now = Date.now();
    const wait = Number(cooldownMs) || 12000;
    if (cooldownMap[category] && (now - cooldownMap[category]) < wait) return false;
    cooldownMap[category] = now;
    return true;
  }

  function speakNativeCapacitorTts(text) {
    const capTts = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.TextToSpeech;
    if (!capTts || typeof capTts.speak !== "function") return false;
    try {
      capTts.speak({ text: text, lang: "pt-BR", rate: 1.0, pitch: 0.95 }).catch(function () {});
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadTtsVoices() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try { ttsVoices = window.speechSynthesis.getVoices() || []; } catch (_) { ttsVoices = []; }
    const sel = document.getElementById("azTtsVoiceSelect");
    if (!sel || !ttsVoices.length) return;
    let saved = "";
    try { saved = localStorage.getItem(TTS_STORAGE_KEY) || ""; } catch (_) {}
    const sorted = ttsVoices.slice().sort(function (a, b) {
      const aPt = /pt/i.test(a.lang) ? 0 : 1;
      const bPt = /pt/i.test(b.lang) ? 0 : 1;
      return aPt - bPt || a.name.localeCompare(b.name);
    });
    sel.innerHTML = sorted.map(function (v) {
      return `<option value="${v.voiceURI}" ${v.voiceURI === saved ? "selected" : ""}>${v.name}</option>`;
    }).join("");
  }

  function speakReceivedTacticalText(text) {
    if (!text || isMutedNow()) return;
    const clean = String(text).trim();
    if (!clean) return;
    if (speakNativeCapacitorTts(clean)) return;
    if (!("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(clean);
      let uri = "";
      try { uri = localStorage.getItem(TTS_STORAGE_KEY) || ""; } catch (_) {}
      const v = ttsVoices.find(function (item) { return item.voiceURI === uri; });
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = "pt-BR"; }
      u.rate = 1.1;
      try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (_) {}
      window.speechSynthesis.speak(u);
    } catch (_) {}
  }

  const jarvisController = {
    enabled: (function () { try { return localStorage.getItem("az_jarvis_voice_v1") !== "false"; } catch (_) { return true; } })(),
    _activeAudio: null,
    _activeSource: null,
    _spriteCtx: null,
    _spriteBuffer: null,
    _spriteLoading: null,
    _spriteStopTimer: null,
    _spriteMissing: false,
    _isSpeaking: false,
    _radioActive: false,
    _savedSecondaryState: null,

    isRadioPriorityActive: function () {
      const tac = getTacRef();
      return Boolean(this._radioActive || tac.isRecordingPtt);
    },

    _pauseSecondarySounds: function () {
      try {
        const humWasActive = typeof secondaryHooks.humActive === "function" ? Boolean(secondaryHooks.humActive()) : false;
        if (!this._savedSecondaryState) this._savedSecondaryState = { humWasActive: humWasActive };
        else if (humWasActive) this._savedSecondaryState.humWasActive = true;
        if (typeof secondaryHooks.pause === "function") secondaryHooks.pause();
      } catch (_) {}
    },

    _resumeSecondarySoundsIfAllowed: function () {
      try {
        if (this._isSpeaking || this.isRadioPriorityActive() || isMutedNow()) return;
        const tac = getTacRef();
        if (this._savedSecondaryState && this._savedSecondaryState.humWasActive) {
          this._savedSecondaryState = null;
          if (tac.droneMode && typeof secondaryHooks.resume === "function") secondaryHooks.resume();
        }
      } catch (_) {}
    },

    _loadSpriteBuffer: function () {
      const self = this;
      if (self._spriteBuffer) return Promise.resolve(self._spriteBuffer);
      if (self._spriteLoading) return self._spriteLoading;
      self._spriteLoading = (async function () {
        try {
          const AudioCtx = global.AudioContext || global.webkitAudioContext;
          if (!AudioCtx) return null;
          if (!self._spriteCtx) self._spriteCtx = new AudioCtx();
          if (self._spriteCtx.state === "suspended") {
            try { await self._spriteCtx.resume(); } catch (_) {}
          }
          const resp = await fetch(encodeURI(JARVIS_SPRITE_URL));
          if (!resp.ok) { self._spriteMissing = true; return null; }
          const arrBuf = await resp.arrayBuffer();
          self._spriteBuffer = await self._spriteCtx.decodeAudioData(arrBuf);
          return self._spriteBuffer;
        } catch (_) {
          self._spriteMissing = true;
          return null;
        } finally {
          self._spriteLoading = null;
        }
      })();
      return self._spriteLoading;
    },

    stop: function (keepSecondaryPaused) {
      try {
        if (this._spriteStopTimer) { clearTimeout(this._spriteStopTimer); this._spriteStopTimer = null; }
        if (this._activeSource) {
          try { this._activeSource.onended = null; this._activeSource.stop(); } catch (_) {}
          this._activeSource = null;
        }
        if (this._activeAudio) {
          this._activeAudio.onended = null;
          this._activeAudio.onerror = null;
          this._activeAudio.pause();
          this._activeAudio.currentTime = 0;
          this._activeAudio = null;
        }
        if (global.speechSynthesis) {
          try { global.speechSynthesis.cancel(); } catch (_) {}
        }
      } catch (_) {}
      this._isSpeaking = false;
      if (!keepSecondaryPaused) this._resumeSecondarySoundsIfAllowed();
    },

    setRadioActive: function (active) {
      this._radioActive = Boolean(active);
      if (this._radioActive) {
        this._pauseSecondarySounds();
        this.stop(true);
      } else {
        this._resumeSecondarySoundsIfAllowed();
      }
    },

    setEnabled: function (on) {
      this.enabled = Boolean(on);
      try { localStorage.setItem("az_jarvis_voice_v1", this.enabled ? "true" : "false"); } catch (_) {}
      if (!this.enabled) this.stop(false);
    },

    toNatoPhonetic: function (text) {
      return String(text || "").replace(/\b(Ponto|B|A)\s*([A-Z])\b/gi, function (_, pfx, ch) {
        return pfx + " " + (JARVIS_NATO[ch.toUpperCase()] || ch);
      }).replace(/\b([A-Z])(\d+)\b/g, function (_, ch, num) {
        return (JARVIS_NATO[ch.toUpperCase()] || ch) + " " + num;
      });
    },

    speak: function (rawText, clipKey, opts) {
      try {
        if (isMutedNow() || !this.enabled || this.isRadioPriorityActive()) return false;
        const self = this;
        const text = this.toNatoPhonetic(rawText);
        const noSynth = Boolean(opts && opts.noSynthFallback);
        const cat = opts && opts.category;
        if (cat && !canSpeakWithCooldown(cat, opts.cooldownMs)) return false;

        this.stop(true);
        this._pauseSecondarySounds();
        this._isSpeaking = true;

        const finishSpeech = function () {
          if (self._spriteStopTimer) { clearTimeout(self._spriteStopTimer); self._spriteStopTimer = null; }
          self._isSpeaking = false;
          self._activeAudio = null;
          self._activeSource = null;
          self._resumeSecondarySoundsIfAllowed();
        };

        const fallbackSynth = function () {
          if (noSynth || !text || self.isRadioPriorityActive()) { finishSpeech(); return; }
          if (speakNativeCapacitorTts(text)) { setTimeout(finishSpeech, 1200); return; }
          try {
            if (!("speechSynthesis" in window)) { finishSpeech(); return; }
            const u = new SpeechSynthesisUtterance(text);
            u.lang = "pt-BR";
            u.rate = 0.98;
            u.pitch = 0.85;
            const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
            const ptVoice = voices.find(function (v) { return /pt/i.test(v.lang) && /daniel|felipe|google/i.test(v.name); })
              || voices.find(function (v) { return /pt/i.test(v.lang); });
            if (ptVoice) u.voice = ptVoice;
            u.onend = finishSpeech;
            u.onerror = finishSpeech;
            try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (_) {}
            window.speechSynthesis.speak(u);
          } catch (_) { finishSpeech(); }
        };

        const spriteRange = clipKey && JARVIS_SPRITE_CLIPS[clipKey];
        if (spriteRange && !self._spriteMissing) {
          self._loadSpriteBuffer().then(function (buf) {
            if (self.isRadioPriorityActive() || !self._isSpeaking) return;
            if (buf && self._spriteCtx) {
              try {
                if (self._spriteCtx.state === "suspended") self._spriteCtx.resume();
                const src = self._spriteCtx.createBufferSource();
                src.buffer = buf;
                const gain = self._spriteCtx.createGain();
                gain.gain.value = 0.92;
                src.connect(gain);
                gain.connect(self._spriteCtx.destination);
                self._activeSource = src;
                const offset = Math.max(0, spriteRange[0]);
                const dur = Math.max(0.2, Math.min(buf.duration - offset, spriteRange[1] - offset));
                src.onended = finishSpeech;
                src.start(0, offset, dur);
                return;
              } catch (_) {}
            }
            fallbackSynth();
          }).catch(fallbackSynth);
          return true;
        }

        if (clipKey && !self._spriteMissing) {
          try {
            const aud = new Audio("audio/jarvis/" + clipKey + ".mp3");
            aud.volume = 0.88;
            this._activeAudio = aud;
            aud.onended = finishSpeech;
            aud.onerror = fallbackSynth;
            const p = aud.play();
            if (p && typeof p.catch === "function") p.catch(fallbackSynth);
            return true;
          } catch (_) {}
        }
        fallbackSynth();
        return true;
      } catch (_) {
        this._isSpeaking = false;
        return false;
      }
    }
  };

  function syncStealthUi() {
    const tac = getTacRef();
    tac.stealthSilent = stealthSilent;
    const btn = document.getElementById("azHudStealthBtn");
    const waves = document.getElementById("azStealthSoundWaves");
    const muteX = document.getElementById("azStealthMuteX");
    if (waves) waves.style.display = stealthSilent ? "none" : "inline";
    if (muteX) muteX.style.display = stealthSilent ? "inline" : "none";
    if (btn) {
      btn.classList.toggle("is-active", stealthSilent);
      btn.title = stealthSilent ? "Áudio MUDO (Toque para reativar)" : "Áudio ATIVO (Toque para mutar)";
    }
  }

  let lastAnnouncedSuburb = "";
  let lastAnnouncedLrfKey = "";

  if (rt && rt.events) {
    const qthTopic = contracts ? contracts.TOPICS.NEXO_QTH_UPDATED : "nexo:qth_updated";
    const droneTopic = contracts ? contracts.TOPICS.DRONE_TELEMETRY : "drone:telemetry";

    rt.events.on(qthTopic, function (datum) {
      try {
        if (localStorage.getItem(AUTO_QTH_KEY) !== "1") return;
      } catch (_) { return; }
      const v = datum && (datum.value || datum);
      const sub = v && v.suburb ? String(v.suburb).trim() : "";
      if (!sub || sub === lastAnnouncedSuburb) return;
      lastAnnouncedSuburb = sub;
      jarvisController.speak("Área atual: " + sub, null, { category: "qth_area", cooldownMs: 25000 });
    });

    rt.events.on(droneTopic, function (tel) {
      if (!tel || !tel.lrfTarget) return;
      const key = tel.lrfTarget.lat.toFixed(4) + "," + tel.lrfTarget.lng.toFixed(4);
      if (key === lastAnnouncedLrfKey) return;
      lastAnnouncedLrfKey = key;
      const distTxt = tel.lrfTarget.distanceM ? `, distância ${Math.round(tel.lrfTarget.distanceM)} metros` : "";
      jarvisController.speak(`Alvo laser plotado${distTxt}.`, null, { category: "drone_lrf", cooldownMs: 12000 });
    });
  }

  function bindUi() {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      loadTtsVoices();
      window.speechSynthesis.onvoiceschanged = loadTtsVoices;
    }
    syncStealthUi();

    const stealthBtn = document.getElementById("azHudStealthBtn");
    if (stealthBtn && !stealthBtn._azVoiceBound) {
      stealthBtn._azVoiceBound = true;
      stealthBtn.addEventListener("click", function () {
        stealthSilent = !stealthSilent;
        try { localStorage.setItem(STEALTH_KEY, stealthSilent ? "true" : "false"); } catch (_) {}
        const tac = getTacRef();
        tac.stealthSilent = stealthSilent;
        tac.audioMuted = stealthSilent;
        if (stealthSilent) {
          jarvisController.stop(true);
          if (typeof secondaryHooks.pause === "function") secondaryHooks.pause();
          if (typeof global.azShowToast === "function") global.azShowToast("Modo Furtivo ATIVO — Silêncio Total.");
        } else {
          if (tac.droneMode && typeof secondaryHooks.resume === "function") secondaryHooks.resume();
          if (typeof global.azShowToast === "function") global.azShowToast("Áudio reativado.");
        }
        syncStealthUi();
      });
    }

    const sel = document.getElementById("azTtsVoiceSelect");
    if (sel && !sel._azVoiceBound) {
      sel._azVoiceBound = true;
      sel.addEventListener("change", function () {
        try { localStorage.setItem(TTS_STORAGE_KEY, this.value || ""); } catch (_) {}
        speakReceivedTacticalText("Voz configurada.");
      });
    }

    const testBtn = document.getElementById("azTestTtsVoiceBtn");
    if (testBtn && !testBtn._azVoiceBound) {
      testBtn._azVoiceBound = true;
      testBtn.addEventListener("click", function () {
        speakReceivedTacticalText("Atenção, apoio solicitado. No visual.");
      });
    }
  }

  global.AzVoiceJarvis = jarvisController;
  global.azSpeakTacticalText = speakReceivedTacticalText;
  global.AzVoiceTactical = {
    version: "3.0.1",
    speak: jarvisController.speak.bind(jarvisController),
    speakTts: speakReceivedTacticalText,
    stop: jarvisController.stop.bind(jarvisController),
    setRadioActive: jarvisController.setRadioActive.bind(jarvisController),
    isMuted: isMutedNow,
    setStealth: function (flag) {
      stealthSilent = Boolean(flag);
      try { localStorage.setItem(STEALTH_KEY, stealthSilent ? "true" : "false"); } catch (_) {}
      syncStealthUi();
    },
    registerSecondaryHooks: function (hooks) {
      if (!hooks || typeof hooks !== "object") return;
      if (typeof hooks.pause === "function") secondaryHooks.pause = hooks.pause;
      if (typeof hooks.resume === "function") secondaryHooks.resume = hooks.resume;
      if (typeof hooks.humActive === "function") secondaryHooks.humActive = hooks.humActive;
    }
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(window);
