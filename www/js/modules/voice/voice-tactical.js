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
  const CLONE_CFG_KEY = "az_nexo_voice_clone_v1";
  const AUTO_REPLY_NEXO_KEY = "az_nexo_voice_auto_reply_v1";
  const WAKE_WORD_KEY = "az_nexo_wake_word_v1";
  const CLONE_SAMPLE_IDB_KEY = "az_voice_clone_sample_v1";
  const DEFAULT_VOICE_CLOUD_ENDPOINT = "https://2cia-azimute-nexo-voice.hf.space/tts";
  const LOCAL_VOICE_CLONE_ENDPOINT = "http://127.0.0.1:7860/tts";
  const LOCAL_VOICE_HEALTH_ENDPOINT = "http://127.0.0.1:7860/health";
  const endpointBackoffMap = Object.create(null);
  const streamUnsupportedMap = Object.create(null);
  const endpointHealthCache = Object.create(null);
  let localHealthCache = { checkedAt: 0, healthy: false };

  function isDesktopBrowser() {
    const ua = (global.navigator && global.navigator.userAgent) || "";
    return !/Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  }

  function resolveHealthUrl(ep) {
    const clean = String(ep || "").trim();
    if (!clean) return "";
    if (/\/health\/?$/i.test(clean)) return clean;
    if (/\/tts\/stream\/?$/i.test(clean)) return clean.replace(/\/tts\/stream\/?$/i, "/health");
    if (/\/tts\/?$/i.test(clean)) return clean.replace(/\/tts\/?$/i, "/health");
    return clean.replace(/\/+$/, "") + "/health";
  }

  async function probeEndpointHealth(ep, timeoutMs) {
    const cleanEp = String(ep || "").trim();
    if (!cleanEp || typeof global.fetch !== "function") return false;
    const now = Date.now();
    const cached = endpointHealthCache[cleanEp];
    if (cached && now - cached.checkedAt < 75000) {
      return cached.ok;
    }
    const isLocalLoop = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(cleanEp);
    if (!isLocalLoop && global.navigator && global.navigator.onLine === false) {
      return false;
    }
    const healthUrl = resolveHealthUrl(cleanEp);
    if (!healthUrl) return false;
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const waitMs = Number(timeoutMs) || (isLocalLoop ? 450 : 2200);
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, waitMs) : null;
    try {
      const res = await global.fetch(healthUrl, {
        method: "GET",
        signal: ctrl ? ctrl.signal : undefined
      });
      let ok = false;
      if (res && res.ok) {
        if (typeof res.json === "function") {
          const j = await res.json().catch(function () { return null; });
          ok = !!(j && j.ok === true && (!j.engine || /MOSS|NEXO|TTS/i.test(String(j.engine))));
        } else {
          ok = true;
        }
      }
      endpointHealthCache[cleanEp] = { checkedAt: Date.now(), ok: ok };
      if (cleanEp === LOCAL_VOICE_CLONE_ENDPOINT) {
        localHealthCache = { checkedAt: endpointHealthCache[cleanEp].checkedAt, healthy: ok };
      }
      return ok;
    } catch (_) {
      endpointHealthCache[cleanEp] = { checkedAt: Date.now(), ok: false };
      if (cleanEp === LOCAL_VOICE_CLONE_ENDPOINT) {
        localHealthCache = { checkedAt: endpointHealthCache[cleanEp].checkedAt, healthy: false };
      }
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function probeLocalVoiceHealth() {
    const now = Date.now();
    if (localHealthCache.checkedAt && now - localHealthCache.checkedAt < 90000) {
      return localHealthCache.healthy;
    }
    if (typeof global.fetch !== "function" || !isDesktopBrowser()) {
      localHealthCache = { checkedAt: now, healthy: false };
      return false;
    }
    return probeEndpointHealth(LOCAL_VOICE_CLONE_ENDPOINT, 500);
  }

  function warmUpVoiceEndpoint(force) {
    try {
      const cfg = loadCloneConfig();
      if (!cfg || !cfg.enabled) return Promise.resolve(false);
      const hasCustom = Boolean(cfg.endpointUrl && cfg.endpointUrl !== DEFAULT_VOICE_CLOUD_ENDPOINT);
      if (!isDesktopBrowser() && !cfg.useRemoteCloneServer && !hasCustom) {
        return Promise.resolve(false);
      }
      if (force) {
        if (cfg.endpointUrl) delete endpointHealthCache[cfg.endpointUrl];
        localHealthCache = { checkedAt: 0, healthy: false };
      }
      const jobs = [];
      if (isDesktopBrowser() && (cfg.useRemoteCloneServer || hasCustom || /^(localhost|127\.0\.0\.1)$/i.test((global.location && global.location.hostname) || ""))) {
        jobs.push(probeLocalVoiceHealth().catch(function () { return false; }));
      }
      if ((cfg.useRemoteCloneServer || hasCustom) && cfg.endpointUrl && (!global.navigator || global.navigator.onLine !== false)) {
        jobs.push(probeEndpointHealth(cfg.endpointUrl, 2200).catch(function () { return false; }));
      }
      return jobs.length ? Promise.all(jobs).then(function (arr) { return arr.some(Boolean); }) : Promise.resolve(false);
    } catch (_) {
      return Promise.resolve(false);
    }
  }

  async function computeDynamicSpeechBlockLimit() {
    const aiProvider = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
      ? global.AzNexoAi.getActiveVoiceProvider()
      : "none";
    if (aiProvider === "gemini_tts") {
      return { firstLimit: 48, restLimit: 320 };
    }
    if (aiProvider === "openai_tts" || aiProvider === "elevenlabs") {
      return { firstLimit: 54, restLimit: 300 };
    }
    return { firstLimit: 52, restLimit: 280 };
  }

  function loadCloneConfig() {
    const def = {
      enabled: true,
      useRemoteCloneServer: false,
      endpointUrl: DEFAULT_VOICE_CLOUD_ENDPOINT,
      token: "",
      sampleName: "AUDIO JARVIS 21 FALAS.mp3",
      pitch: 0.84,
      rate: 1.02,
      autoReplyNexo: true
    };
    try {
      const raw = global.localStorage && global.localStorage.getItem(CLONE_CFG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const merged = Object.assign(def, parsed || {});
        if (parsed && typeof parsed.endpoint === "string" && parsed.endpoint.trim()) {
          merged.endpointUrl = parsed.endpoint.trim();
        }
        if (!merged.endpointUrl) {
          merged.endpointUrl = DEFAULT_VOICE_CLOUD_ENDPOINT;
        }
        return merged;
      }
    } catch (_) {}
    return def;
  }

  let lockedSessionVoice = null;
  let pinnedNativeVoiceUri = "";

  function isExplicitRemoteCloneConfigured(cfg) {
    if (!cfg || !cfg.enabled) return false;
    const host = (global.location && global.location.hostname) || "";
    const isDesktopLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(host) && isDesktopBrowser();
    const hasCustomEndpoint = Boolean(cfg.endpointUrl && cfg.endpointUrl !== DEFAULT_VOICE_CLOUD_ENDPOINT);
    const hasWarmLocal = Boolean(localHealthCache && localHealthCache.healthy);
    return Boolean(cfg.useRemoteCloneServer === true || hasCustomEndpoint || isDesktopLocalHost || hasWarmLocal);
  }

  function resolveSessionVoiceEngine(cfg) {
    const aiCfg = (global.AzNexoAi && typeof global.AzNexoAi.loadConfig === "function") ? global.AzNexoAi.loadConfig() : {};
    const aiVoiceEng = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
      ? global.AzNexoAi.getActiveVoiceProvider()
      : "local";
    const host = (global.location && global.location.hostname) || "";
    const isDesktopLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(host) && isDesktopBrowser();
    const hasWarmLocal = Boolean(localHealthCache && localHealthCache.healthy);
    const explicitClone = isExplicitRemoteCloneConfigured(cfg);
    const sig = [
      aiVoiceEng,
      aiCfg.elevenVoiceId || "",
      aiCfg.openaiTtsVoice || "",
      cfg && cfg.enabled ? "1" : "0",
      cfg && cfg.useRemoteCloneServer ? "1" : "0",
      hasWarmLocal ? "1" : "0",
      (cfg && cfg.endpointUrl) || "",
      host,
      isDesktopBrowser() ? "d" : "m"
    ].join("|");
    if (lockedSessionVoice && lockedSessionVoice.signature === sig) {
      return lockedSessionVoice.engine;
    }
    let chosen = "native_fixed";
    if (cfg && cfg.enabled && aiVoiceEng === "elevenlabs") chosen = "elevenlabs";
    else if (cfg && cfg.enabled && (isDesktopLocalHost || hasWarmLocal)) chosen = "clone_endpoint";
    else if (cfg && cfg.enabled && aiVoiceEng === "openai_tts") chosen = "openai_tts";
    else if (cfg && cfg.enabled && aiVoiceEng === "gemini_tts") chosen = "gemini_tts";
    else if (explicitClone) chosen = "clone_endpoint";
    lockedSessionVoice = { signature: sig, engine: chosen };
    return chosen;
  }

  function selectPinnedNativePtVoice() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
    if (!ttsVoices.length) {
      try { ttsVoices = window.speechSynthesis.getVoices() || []; } catch (_) { ttsVoices = []; }
    }
    if (!ttsVoices.length) return null;
    let savedUri = "";
    try { savedUri = localStorage.getItem(TTS_STORAGE_KEY) || ""; } catch (_) {}
    if (savedUri) {
      const explicit = ttsVoices.find(function (v) { return v.voiceURI === savedUri; });
      if (explicit) {
        pinnedNativeVoiceUri = explicit.voiceURI;
        return explicit;
      }
    }
    if (pinnedNativeVoiceUri) {
      const cached = ttsVoices.find(function (v) { return v.voiceURI === pinnedNativeVoiceUri; });
      if (cached) return cached;
    }
    const maleHintRe = /antonio|daniel|felipe|ricardo|fabio|donato|julio|valerio|ptd|jfb|male|masculin/i;
    const femaleHintRe = /luciana|maria|fernanda|francisca|thalita|afs|fem/i;
    const pick = ttsVoices.find(function (v) { return /pt/i.test(v.lang) && maleHintRe.test(v.name) && !/online|natural/i.test(v.name); })
      || ttsVoices.find(function (v) { return /pt/i.test(v.lang) && maleHintRe.test(v.name); })
      || ttsVoices.find(function (v) { return /pt-br/i.test(v.lang) && !femaleHintRe.test(v.name); })
      || ttsVoices.find(function (v) { return /pt-br/i.test(v.lang); })
      || ttsVoices.find(function (v) { return /pt/i.test(v.lang); })
      || null;
    if (pick && pick.voiceURI) pinnedNativeVoiceUri = pick.voiceURI;
    return pick;
  }

  function saveCloneConfig(next) {
    const patch = Object.assign({}, next || {});
    if (typeof patch.endpoint === "string") {
      patch.endpointUrl = patch.endpoint.trim();
      delete patch.endpoint;
    }
    const merged = Object.assign(loadCloneConfig(), patch);
    if (!merged.endpointUrl) merged.endpointUrl = DEFAULT_VOICE_CLOUD_ENDPOINT;
    Object.keys(endpointBackoffMap).forEach(function (k) { delete endpointBackoffMap[k]; });
    Object.keys(endpointHealthCache).forEach(function (k) { delete endpointHealthCache[k]; });
    lockedSessionVoice = null;
    localHealthCache = { checkedAt: 0, healthy: false };
    try {
      if (global.localStorage) {
        global.localStorage.setItem(CLONE_CFG_KEY, JSON.stringify(merged));
        global.localStorage.setItem(AUTO_REPLY_NEXO_KEY, merged.autoReplyNexo ? "1" : "0");
      }
    } catch (_) {}
    syncVoiceCloneUi();
    return merged;
  }

  function simpleTextHash(str) {
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) + h) ^ str.charCodeAt(i);
    }
    return (h >>> 0).toString(36);
  }

  function splitIntoSentences(text) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const parts = clean.match(/[^.!?\n]+[.!?]?/g) || [clean];
    return parts.map(function (s) { return s.trim(); }).filter(Boolean);
  }

  async function saveVoiceSampleFile(fileOrDataUrl, fileName) {
    const dataUrl = String(fileOrDataUrl || "");
    const cleanName = String(fileName || "voz_referencia_21s.mp3").trim();
    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try {
        await global.AzIdb.put("packages", {
          id: CLONE_SAMPLE_IDB_KEY,
          type: "voice_sample",
          name: cleanName,
          dataUrl: dataUrl,
          savedAt: Date.now()
        });
      } catch (_) {}
    }
    if (jarvisController) {
      jarvisController._spriteBuffer = null;
      jarvisController._spriteMissing = false;
    }
    const cfgAfter = saveCloneConfig({ sampleName: cleanName, enabled: true });
    if (global.AzNexoAi && typeof global.AzNexoAi.cloneVoiceInElevenLabs === "function") {
      const aiCfg = global.AzNexoAi.loadConfig ? global.AzNexoAi.loadConfig() : null;
      if (aiCfg && aiCfg.elevenKey) {
        try {
          const cloneRes = await global.AzNexoAi.cloneVoiceInElevenLabs(dataUrl, cleanName);
          syncVoiceCloneUi();
          if (cloneRes && cloneRes.ok) {
            cfgAfter.cloudCloned = true;
            cfgAfter.elevenVoiceId = cloneRes.voiceId;
          }
        } catch (_) {}
      }
    }
    return cfgAfter;
  }

  async function getSavedVoiceSample() {
    if (!global.AzIdb || typeof global.AzIdb.get !== "function") return null;
    try {
      return await global.AzIdb.get("packages", CLONE_SAMPLE_IDB_KEY);
    } catch (_) {
      return null;
    }
  }

  async function clearVoiceProfile() {
    saveCloneConfig({ enabled: false, sampleName: "", token: "", autoReplyNexo: false });
    if (jarvisController) {
      jarvisController._spriteBuffer = null;
      jarvisController._spriteMissing = false;
    }
    if (global.AzIdb && typeof global.AzIdb.getAll === "function" && typeof global.AzIdb.put === "function") {
      try {
        await global.AzIdb.put("packages", { id: CLONE_SAMPLE_IDB_KEY, type: "voice_sample", cleared: true, dataUrl: "" });
      } catch (_) {}
    }
    syncVoiceCloneUi();
    return { ok: true };
  }

  function isDeviceOnline() {
    return typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;
  }

  function cacheAudioBlobToIdb(cacheId, blob) {
    if (!blob || blob.size > 1200000 || typeof global.FileReader !== "function" || !global.AzIdb || typeof global.AzIdb.put !== "function") {
      return;
    }
    try {
      const fr = new global.FileReader();
      fr.onload = function () {
        if (typeof fr.result === "string") {
          global.AzIdb.put("packages", { id: cacheId, type: "tts_cache", dataUrl: fr.result, savedAt: Date.now() }).catch(function () {});
        }
      };
      fr.readAsDataURL(blob);
    } catch (_) {}
  }

  async function postVoiceCloneEndpoint(ep, sentence, cfg, sampleRec) {
    if (!ep || typeof global.fetch !== "function" || Date.now() < (endpointBackoffMap[ep] || 0)) {
      return null;
    }
    const isDefaultCloud = ep === DEFAULT_VOICE_CLOUD_ENDPOINT;
    const isLocalLoop = /^https?:\/\/(localhost|127\.0\.0\.1)/i.test(ep);
    const reqTimeoutMs = isDefaultCloud ? 6000 : (isLocalLoop ? 18000 : 8500);
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, reqTimeoutMs) : null;
    try {
      const headers = { "Content-Type": "application/json" };
      if (cfg.token) headers["Authorization"] = "Bearer " + cfg.token;
      const customSampleUrl = (sampleRec && sampleRec.dataUrl && !sampleRec.cleared && !/jarvis|21\s*falas/i.test(String(sampleRec.name || "")))
        ? sampleRec.dataUrl
        : undefined;
      const resp = await global.fetch(ep, {
        method: "POST",
        headers: headers,
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          text: sentence,
          language: "pt",
          speed: Number(cfg.rate) || 1.0,
          sampleName: cfg.sampleName || "AUDIO JARVIS 21 FALAS.mp3",
          sampleDataUrl: customSampleUrl
        })
      });
      if (!resp || !resp.ok) {
        endpointBackoffMap[ep] = Date.now() + 45000;
        return null;
      }
      const blob = await resp.blob();
      if (!blob || blob.size < 256) return null;
      delete endpointBackoffMap[ep];
      return { url: URL.createObjectURL(blob), blob: blob, engine: "clone_endpoint" };
    } catch (_) {
      endpointBackoffMap[ep] = Date.now() + 45000;
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function tryStreamLocalCloneSpeech(ep, fullText, cfg, sampleRec, canKeepSpeaking, activeUrls) {
    const streamEp = ep.replace(/\/tts\/?$/, "/tts/stream");
    if (!ep || streamEp === ep || streamUnsupportedMap[ep] || typeof global.fetch !== "function" || Date.now() < (endpointBackoffMap[ep] || 0)) {
      return false;
    }
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 25000) : null;
    try {
      const headers = { "Content-Type": "application/json" };
      if (cfg.token) headers["Authorization"] = "Bearer " + cfg.token;
      const customSampleUrl = (sampleRec && sampleRec.dataUrl && !sampleRec.cleared && !/jarvis|21\s*falas/i.test(String(sampleRec.name || "")))
        ? sampleRec.dataUrl
        : undefined;
      const resp = await global.fetch(streamEp, {
        method: "POST",
        headers: headers,
        signal: ctrl ? ctrl.signal : undefined,
        body: JSON.stringify({
          text: fullText,
          language: "pt",
          speed: Number(cfg.rate) || 1.0,
          sampleName: cfg.sampleName || "AUDIO JARVIS 21 FALAS.mp3",
          sampleDataUrl: customSampleUrl
        })
      });
      if (!resp || !resp.ok || !resp.body || typeof resp.body.getReader !== "function") {
        if (resp && (resp.status === 404 || resp.status === 405)) {
          streamUnsupportedMap[ep] = true;
        }
        return false;
      }

      const reader = resp.body.getReader();
      const dec = new TextDecoder("utf-8");
      let textBuf = "";
      let playChain = Promise.resolve();
      let playedCount = 0;
      let revealedSoFar = "";

      const enqueueB64Wav = function (wavB64, chunkTxt, isLastChunk) {
        if (!wavB64 || !canKeepSpeaking()) return;
        const bin = typeof global.atob === "function" ? global.atob(wavB64) : "";
        if (!bin) return;
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "audio/wav" });
        const url = URL.createObjectURL(blob);
        activeUrls.push(url);
        const preloadedAud = preloadAudioElement(url);
        playChain = playChain.then(function () {
          if (!canKeepSpeaking()) return false;
          playedCount += 1;
          if (chunkTxt) {
            revealedSoFar = revealedSoFar ? (revealedSoFar + " " + chunkTxt) : chunkTxt;
          }
          return playAudioUrl(url, preloadedAud, function () {
            if (canKeepSpeaking && canKeepSpeaking.onChunkPlay) {
              canKeepSpeaking.onChunkPlay(isLastChunk ? fullText : (revealedSoFar || fullText), playedCount - 1);
            }
          });
        });
      };

      while (true) {
        if (!canKeepSpeaking()) {
          try { await reader.cancel(); } catch (_) {}
          break;
        }
        const rd = await reader.read();
        if (rd.done) break;
        textBuf += dec.decode(rd.value, { stream: true });
        let nlIdx;
        while ((nlIdx = textBuf.indexOf("\n")) !== -1) {
          const rawLine = textBuf.slice(0, nlIdx).trim();
          textBuf = textBuf.slice(nlIdx + 1);
          if (!rawLine) continue;
          try {
            const parsed = JSON.parse(rawLine);
            if (parsed && parsed.wav_b64) {
              enqueueB64Wav(parsed.wav_b64, parsed.text || "", parsed.total && parsed.idx + 1 >= parsed.total);
            }
          } catch (_) {}
        }
      }
      if (textBuf.trim()) {
        try {
          const lastParsed = JSON.parse(textBuf.trim());
          if (lastParsed && lastParsed.wav_b64) enqueueB64Wav(lastParsed.wav_b64, lastParsed.text || "", true);
        } catch (_) {}
      }
      await playChain;
      return playedCount > 0;
    } catch (_) {
      return false;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function fetchNeuralBlockWithEngine(blockText, cfg, forcedEngine) {
    const host = (global.location && global.location.hostname) || "";
    const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(host) && isDesktopBrowser();
    const aiCfg = (global.AzNexoAi && typeof global.AzNexoAi.loadConfig === "function") ? global.AzNexoAi.loadConfig() : {};
    const hasElevenCloned = Boolean(aiCfg.elevenKey && aiCfg.elevenVoiceId);
    const aiVoiceEng = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
      ? global.AzNexoAi.getActiveVoiceProvider()
      : "local";
    const resolvedEngHint = forcedEngine || ((aiVoiceEng === "elevenlabs" || aiVoiceEng === "openai_tts") ? aiVoiceEng : ((isLocalHost ? "clone|" : "") + aiVoiceEng));
    const cacheId = "az_tts_cache_" + simpleTextHash(resolvedEngHint + "|" + (cfg.sampleName || "default") + "|" + blockText);
    if (global.AzIdb && typeof global.AzIdb.get === "function") {
      try {
        const hit = await global.AzIdb.get("packages", cacheId);
        if (hit && hit.dataUrl && hit.dataUrl.startsWith("data:audio")) {
          return { url: hit.dataUrl, engine: resolvedEngHint || "cache" };
        }
      } catch (_) {}
    }

    if (!isDeviceOnline() && !isLocalHost) return null;

    const writeCache = function (resObj) {
      if (!resObj || !resObj.blob) return;
      cacheAudioBlobToIdb(cacheId, resObj.blob);
      const exactKey = "az_tts_cache_" + simpleTextHash((resObj.engine || resolvedEngHint) + "|" + (cfg.sampleName || "default") + "|" + blockText);
      if (exactKey !== cacheId) cacheAudioBlobToIdb(exactKey, resObj.blob);
    };

    const tryNeuralAi = async function () {
      if (!isDeviceOnline() || !global.AzNexoAi || typeof global.AzNexoAi.synthesizeNeuralSentenceBlobUrl !== "function") {
        return null;
      }
      try {
        const neural = await global.AzNexoAi.synthesizeNeuralSentenceBlobUrl(blockText, cfg);
        if (neural && neural.url) {
          const out = { url: neural.url, blob: neural.blob, engine: neural.engine || "neural_ai" };
          writeCache(out);
          return out;
        }
      } catch (_) {}
      return null;
    };

    const tryCloneEndpoints = async function () {
      if (!isExplicitRemoteCloneConfigured(cfg)) return null;
      const sampleRec = await getSavedVoiceSample();
      const endpoints = [];
      const hasHealthyLocal = (isLocalHost && cfg.endpointUrl === DEFAULT_VOICE_CLOUD_ENDPOINT) ||
        (!isLocalHost && cfg.endpointUrl === DEFAULT_VOICE_CLOUD_ENDPOINT && await probeLocalVoiceHealth());
      if (hasHealthyLocal) {
        endpoints.push(LOCAL_VOICE_CLONE_ENDPOINT);
      }
      if (cfg.endpointUrl && (cfg.useRemoteCloneServer === true || cfg.endpointUrl !== DEFAULT_VOICE_CLOUD_ENDPOINT) && (isDeviceOnline() || /^http:\/\/(localhost|127\.0\.0\.1)/i.test(cfg.endpointUrl))) {
        endpoints.push(cfg.endpointUrl);
      }
      for (let ei = 0; ei < endpoints.length; ei++) {
        const epRes = await postVoiceCloneEndpoint(endpoints[ei], blockText, cfg, sampleRec);
        if (epRes && epRes.url) {
          writeCache(epRes);
          return epRes;
        }
      }
      return null;
    };

    if (forcedEngine === "clone_endpoint") return tryCloneEndpoints();
    if (forcedEngine === "elevenlabs" || forcedEngine === "openai_tts" || forcedEngine === "gemini_tts" || forcedEngine === "neural_ai") {
      return tryNeuralAi();
    }

    const hasLocalPriority = isLocalHost || Boolean(localHealthCache && localHealthCache.healthy);
    const prefersNeuralFirst = hasElevenCloned || (!hasLocalPriority && (aiVoiceEng === "openai_tts" || aiVoiceEng === "gemini_tts") && cfg.endpointUrl === DEFAULT_VOICE_CLOUD_ENDPOINT);
    if (prefersNeuralFirst) {
      const elRes = await tryNeuralAi();
      if (elRes) return elRes;
    }

    const epRes = await tryCloneEndpoints();
    if (epRes) return epRes;

    if (!prefersNeuralFirst) {
      const fbRes = await tryNeuralAi();
      if (fbRes) return fbRes;
    }
    return null;
  }

  async function fetchClonedSentenceBlobUrl(sentence, cfg) {
    const res = await fetchNeuralBlockWithEngine(sentence, cfg, null);
    return res ? res.url : null;
  }

  function preloadAudioElement(url) {
    if (!url || typeof Audio !== "function") return null;
    try {
      const aud = new Audio(url);
      aud.preload = "auto";
      if (typeof aud.load === "function") {
        try { aud.load(); } catch (_) {}
      }
      return aud;
    } catch (_) {
      return null;
    }
  }

  function playAudioUrl(url, preloadedAud, onPlayStart) {
    return new Promise(function (resolve) {
      try {
        const aud = preloadedAud || new Audio(url);
        if (!aud.src) aud.src = url;
        jarvisController._activeAudio = aud;
        aud.onended = function () {
          if (url && url.startsWith("blob:")) try { URL.revokeObjectURL(url); } catch (_) {}
          resolve(true);
        };
        aud.onerror = function () { resolve(false); };
        if (typeof onPlayStart === "function") {
          try { onPlayStart(); } catch (_) {}
        }
        const p = aud.play();
        if (p && typeof p.catch === "function") p.catch(function () { resolve(false); });
      } catch (_) {
        resolve(false);
      }
    });
  }

  function speakLocalFallbackPromise(text, cfg, onProgress, displayFullText) {
    return new Promise(function (resolve) {
      const fullShow = String(displayFullText || text || "");
      const emitProg = function (phase, revealed) {
        if (typeof onProgress === "function") {
          try {
            onProgress({
              phase: phase,
              revealedText: revealed,
              fullText: fullShow,
              blockIdx: 0,
              blockCount: 1
            });
          } catch (_) {}
        }
      };

      const capSdk = global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.speakTts === "function"
        ? global.AzNexos.native
        : null;
      const isCapNativePlatform = Boolean(global.Capacitor && typeof global.Capacitor.isNativePlatform === "function" && global.Capacitor.isNativePlatform());
      const hasNativeAndroidTts = Boolean(global.Capacitor && global.Capacitor.Plugins && (
        global.Capacitor.Plugins.TextToSpeech ||
        (isCapNativePlatform && global.Capacitor.Plugins.AzimuteNative && typeof global.Capacitor.Plugins.AzimuteNative.speakTts === "function")
      ));
      if (hasNativeAndroidTts && capSdk) {
        emitProg("start", fullShow);
        const maxWait = setTimeout(function () { emitProg("done", fullShow); resolve(); }, Math.max(14000, text.length * 140));
        Promise.resolve(capSdk.speakTts(text, { rate: Number(cfg && cfg.rate) || 1.02, pitch: Number(cfg && cfg.pitch) || 0.84 }))
          .then(function (natRes) {
            clearTimeout(maxWait);
            if (natRes && natRes.ok) {
              emitProg("done", fullShow);
              resolve();
              return;
            }
            if (typeof window !== "undefined" && "speechSynthesis" in window) {
              try {
                const uFb = new SpeechSynthesisUtterance(text);
                uFb.lang = "pt-BR";
                uFb.rate = Number(cfg && cfg.rate) || 1.02;
                uFb.pitch = Number(cfg && cfg.pitch) || 0.84;
                uFb.onend = function () { emitProg("done", fullShow); resolve(); };
                uFb.onerror = function () { emitProg("done", fullShow); resolve(); };
                window.speechSynthesis.speak(uFb);
                return;
              } catch (_) {}
            }
            emitProg("done", fullShow);
            resolve();
          }, function () { clearTimeout(maxWait); emitProg("done", fullShow); resolve(); });
        return;
      }

      const capPromise = speakNativeCapacitorTts(text, cfg);
      if (capPromise) {
        emitProg("start", fullShow);
        const maxWait = setTimeout(function () { emitProg("done", fullShow); resolve(); }, Math.max(14000, text.length * 140));
        Promise.resolve(capPromise).then(function () { clearTimeout(maxWait); emitProg("done", fullShow); resolve(); }, function () { clearTimeout(maxWait); emitProg("done", fullShow); resolve(); });
        return;
      }
      if (typeof window === "undefined" || !("speechSynthesis" in window)) {
        emitProg("done", fullShow);
        resolve();
        return;
      }
      let settled = false;
      let progTimer = null;
      let stallGuard = null;
      const finish = function () {
        if (settled) return;
        settled = true;
        if (progTimer) { clearInterval(progTimer); progTimer = null; }
        if (stallGuard) { clearTimeout(stallGuard); stallGuard = null; }
        emitProg("done", fullShow);
        resolve();
      };
      try {
        const u = new SpeechSynthesisUtterance(text);
        const v = selectPinnedNativePtVoice();
        if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = "pt-BR"; }
        const cfgRate = Number(loadCloneConfig().rate) || 1.02;
        const speechRate = Number(cfg && cfg.rate) || cfgRate;
        u.rate = speechRate;
        u.pitch = Number(cfg && cfg.pitch) || 0.84;
        let sawBoundary = false;
        let startedAt = 0;
        u.onstart = function () {
          startedAt = Date.now();
          const firstEnd = fullShow.search(/[.!?\s]{2,}|\s+\S+/);
          emitProg("start", firstEnd > 0 ? fullShow.slice(0, Math.min(fullShow.length, 32)) : fullShow);
          if (!progTimer && fullShow.length > 32) {
            progTimer = setInterval(function () {
              if (settled || sawBoundary) return;
              const elapsedSec = (Date.now() - startedAt) / 1000;
              const estChars = Math.min(fullShow.length, Math.max(24, Math.round(elapsedSec * 14 * speechRate)));
              const spaceBoundary = fullShow.indexOf(" ", estChars);
              const cut = spaceBoundary > 0 ? spaceBoundary : estChars;
              emitProg("boundary", fullShow.slice(0, cut));
              if (cut >= fullShow.length) { clearInterval(progTimer); progTimer = null; }
            }, 120);
          }
        };
        u.onboundary = function (ev) {
          if (!ev || typeof ev.charIndex !== "number") return;
          sawBoundary = true;
          const idx = Math.max(0, Math.min(text.length, ev.charIndex + (ev.charLength || 1)));
          const ratio = text.length > 0 ? (idx / text.length) : 1;
          const cutFull = Math.min(fullShow.length, Math.max(12, Math.round(ratio * fullShow.length)));
          emitProg("boundary", fullShow.slice(0, cutFull));
        };
        u.onend = finish;
        u.onerror = finish;
        stallGuard = setTimeout(finish, Math.max(12000, text.length * 145));
        try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (_) {}
        window.speechSynthesis.speak(u);
      } catch (_) {
        finish();
      }
    });
  }

  function matchOfflineSpriteKey(rawText, explicitKey) {
    if (explicitKey && JARVIS_SPRITE_CLIPS[explicitKey]) return explicitKey;
    const t = String(rawText || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    if (!t) return null;
    if (/drone no ar/.test(t) && /reconhecimento/.test(t)) return "recon_start";
    if (/^drone no ar/.test(t)) return "drone-no-ar";
    if (/iniciando reconhecimento/.test(t)) return "iniciando-reconhecimento-perimetro";
    if (/perimetro divergente/.test(t)) return "recon_divergent";
    if (/analise territorial concluida/.test(t)) return "recon_done";
    if (/limite do domo/.test(t)) return "domo_limit";
    if (/condicoes meteorologicas favoraveis/.test(t)) return "condicoes-meteorologicas-favoraveis";
    if (/alerta meteorologico|rajadas de vento/.test(t)) return "alerta-meteorologico-rajadas-vento";
    if (/ponto alfa/.test(t)) return "ponto_alfa";
    if (/ponto bravo/.test(t)) return "ponto_bravo";
    if (/ponto charlie/.test(t)) return "ponto_charlie";
    if (/ponto delta/.test(t)) return "ponto_delta";
    if (/ponto eco/.test(t)) return "ponto_eco";
    return null;
  }

  function playOfflineSpriteClipPromise(clipKey) {
    return new Promise(function (resolve) {
      const spriteRange = clipKey && JARVIS_SPRITE_CLIPS[clipKey];
      if (!spriteRange || jarvisController._spriteMissing) { resolve(false); return; }
      jarvisController._loadSpriteBuffer().then(function (buf) {
        if (!buf || !jarvisController._spriteCtx || isMutedNow() || jarvisController.isRadioPriorityActive() || !jarvisController._isSpeaking) {
          resolve(false);
          return;
        }
        try {
          if (jarvisController._spriteCtx.state === "suspended") jarvisController._spriteCtx.resume();
          const src = jarvisController._spriteCtx.createBufferSource();
          src.buffer = buf;
          const gain = jarvisController._spriteCtx.createGain();
          gain.gain.value = 0.92;
          src.connect(gain);
          gain.connect(jarvisController._spriteCtx.destination);
          jarvisController._activeSource = src;
          const offset = Math.max(0, spriteRange[0]);
          const dur = Math.max(0.2, Math.min(buf.duration - offset, spriteRange[1] - offset));
          src.onended = function () { resolve(true); };
          src.start(0, offset, dur);
        } catch (_) {
          resolve(false);
        }
      }).catch(function () { resolve(false); });
    });
  }

  function sliceFirstClause(text, firstMax) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    const maxLen = Math.max(40, firstMax || 90);
    if (clean.length <= maxLen) return [clean, ""];
    const slice = clean.slice(0, maxLen + 1);
    let breakAt = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "), slice.lastIndexOf("; "), slice.lastIndexOf(", "));
    if (breakAt < 28) breakAt = slice.lastIndexOf(" ");
    if (breakAt < 20) breakAt = maxLen;
    return [clean.slice(0, breakAt + 1).trim(), clean.slice(breakAt + 1).trim()];
  }

  function buildSpeechBlocks(text, limits) {
    const clean = String(text || "").replace(/\s+/g, " ").trim();
    if (!clean) return [];
    const firstLimit = typeof limits === "object" && limits ? (limits.firstLimit || 95) : (Number(limits) || 95);
    const restLimit = typeof limits === "object" && limits ? (limits.restLimit || 200) : (Number(limits) || 200);
    if (clean.length <= firstLimit) return [clean];

    const firstPair = sliceFirstClause(clean, firstLimit);
    const blocks = [];
    if (firstPair[0]) blocks.push(firstPair[0]);
    const restText = firstPair[1];
    if (!restText) return blocks;

    const sents = splitIntoSentences(restText);
    let cur = "";
    for (let i = 0; i < sents.length; i++) {
      const s = sents[i];
      if (s.length > restLimit) {
        if (cur) { blocks.push(cur); cur = ""; }
        let rem = s;
        while (rem.length > restLimit) {
          const p = sliceFirstClause(rem, restLimit);
          if (p[0]) blocks.push(p[0]);
          rem = p[1];
        }
        if (rem) cur = rem;
        continue;
      }
      const cand = cur ? (cur + " " + s) : s;
      if (cand.length > restLimit && cur) {
        blocks.push(cur);
        cur = s;
      } else {
        cur = cand;
      }
    }
    if (cur) blocks.push(cur);
    return blocks;
  }

  let activeSpeechSeq = 0;

  function dedupeSpokenSentences(text) {
    const raw = String(text || "").trim();
    if (!raw) return "";
    const parts = raw.match(/[^.!?\n]+[.!?]?/g) || [raw];
    const kept = [];
    const seen = Object.create(null);
    for (let i = 0; i < parts.length; i++) {
      const p = String(parts[i] || "").replace(/\s+/g, " ").trim();
      if (!p) continue;
      const fp = p.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
      if (fp && seen[fp]) continue;
      if (fp) seen[fp] = true;
      kept.push(p);
    }
    return kept.join(" ").replace(/\s{2,}/g, " ").trim();
  }

  function normalizeDryTacticalCadence(rawText) {
    let s = String(rawText || "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, " ")
      .replace(/[*_`~#>]/g, " ")
      .replace(/\b(?:operador|senhor)\b/gi, "")
      .replace(/^(?:\s*(?:com certeza|claro|perfeito|maravilha|excelente|otimo|ótimo|combinado|sem problemas)[,!.:;\s]+)+/i, "")
      .replace(/!+/g, ".")
      .replace(/\.{2,}/g, ".")
      .replace(/\s*:\s*/g, ". ")
      .replace(/\s+([,.;?])/g, "$1")
      .replace(/\.\s*\./g, ".")
      .replace(/\s{2,}/g, " ")
      .trim();
    return dedupeSpokenSentences(s);
  }

  async function speakDynamic(rawText, opts) {
    const options = opts || {};
    const onProgress = typeof options.onProgress === "function" ? options.onProgress : null;
    const bypassMute = Boolean(options.bypassMute);
    if (!rawText || (!bypassMute && isMutedNow()) || jarvisController.isRadioPriorityActive()) {
      if (onProgress && rawText) {
        try { onProgress({ phase: "done", revealedText: String(rawText), fullText: String(rawText), blockIdx: 0, blockCount: 1 }); } catch (_) {}
      }
      return false;
    }
    const cfg = loadCloneConfig();
    const displayText = dedupeSpokenSentences(String(rawText || "").trim());
    const spokenInput = normalizeDryTacticalCadence(displayText);
    const text = jarvisController.toNatoPhonetic(spokenInput);

    jarvisController.stop(true);
    const mySeq = ++activeSpeechSeq;
    pauseRecognitionForTts();
    jarvisController._pauseSecondarySounds();
    jarvisController._isSpeaking = true;

    const blockLimits = await computeDynamicSpeechBlockLimit();
    if (mySeq !== activeSpeechSeq || (!bypassMute && isMutedNow()) || jarvisController.isRadioPriorityActive() || !jarvisController._isSpeaking) {
      if (onProgress) try { onProgress({ phase: "done", revealedText: displayText, fullText: displayText, blockIdx: 0, blockCount: 1 }); } catch (_) {}
      return false;
    }
    const blocks = buildSpeechBlocks(text, blockLimits);
    const displayBlocks = buildSpeechBlocks(displayText, blockLimits);
    if (!blocks.length) {
      if (mySeq === activeSpeechSeq) {
        jarvisController._isSpeaking = false;
        resumeRecognitionAfterTts();
      }
      if (onProgress) try { onProgress({ phase: "done", revealedText: displayText, fullText: displayText, blockIdx: 0, blockCount: 1 }); } catch (_) {}
      return false;
    }

    const emitProgress = function (phase, revealed, bIdx) {
      if (!onProgress) return;
      try {
        onProgress({
          phase: phase,
          revealedText: revealed,
          fullText: displayText,
          blockIdx: bIdx || 0,
          blockCount: blocks.length
        });
      } catch (_) {}
    };

    const activeUrls = [];
    const canKeepSpeaking = function () {
      return mySeq === activeSpeechSeq && (bypassMute || !isMutedNow()) && !jarvisController.isRadioPriorityActive() && jarvisController._isSpeaking;
    };
    canKeepSpeaking.onChunkPlay = function (txtSoFar, idx) {
      emitProgress("block", txtSoFar, idx);
    };

    try {
      // Sprite MP3 estatico so pode tocar quando explicitamente solicitado (ex: alertas de drone via clipKey), nunca sequestrando voz conversacional
      const matchedClip = options.clipKey ? matchOfflineSpriteKey(rawText, options.clipKey) : null;
      if (matchedClip) {
        emitProgress("start", displayText, 0);
        const playedLocalClip = await playOfflineSpriteClipPromise(matchedClip);
        if (playedLocalClip) {
          emitProgress("done", displayText, 0);
          return true;
        }
      }
      if (!canKeepSpeaking()) return false;

      const hostNow = (global.location && global.location.hostname) || "";
      const isLocalHostNow = /^(localhost|127\.0\.0\.1)$/i.test(hostNow);
      const activeAiVoicePre = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
        ? global.AzNexoAi.getActiveVoiceProvider()
        : "local";
      if (cfg.enabled && !isLocalHostNow && isDesktopBrowser() && cfg.endpointUrl === DEFAULT_VOICE_CLOUD_ENDPOINT &&
        activeAiVoicePre !== "elevenlabs") {
        await probeLocalVoiceHealth();
        if (!canKeepSpeaking()) return false;
      }

      const sessionEngine = resolveSessionVoiceEngine(cfg);
      if (cfg.enabled && sessionEngine !== "native_fixed") {
        warmUpVoiceEndpoint(false);
        const host = (global.location && global.location.hostname) || "";
        const isLocalHost = /^(localhost|127\.0\.0\.1)$/i.test(host) && isDesktopBrowser();
        const aiVoiceEng = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
          ? global.AzNexoAi.getActiveVoiceProvider()
          : "local";
        const prefersLocalCloneStream = sessionEngine === "clone_endpoint" && blocks.length > 1 && ((isLocalHost && cfg.endpointUrl === DEFAULT_VOICE_CLOUD_ENDPOINT) ||
          (!isLocalHost && cfg.endpointUrl === DEFAULT_VOICE_CLOUD_ENDPOINT && await probeLocalVoiceHealth()))
          && aiVoiceEng !== "elevenlabs";
        const warmedCloudHealth = cfg.endpointUrl && endpointHealthCache[cfg.endpointUrl];
        const prefersWarmCloudStream = sessionEngine === "clone_endpoint" && !prefersLocalCloneStream && blocks.length > 1 &&
          warmedCloudHealth && warmedCloudHealth.ok === true &&
          aiVoiceEng !== "elevenlabs" && aiVoiceEng !== "gemini_tts" && aiVoiceEng !== "openai_tts";

        if (prefersLocalCloneStream || prefersWarmCloudStream) {
          emitProgress("pending", "", 0);
          const sampleRec = await getSavedVoiceSample();
          const streamTarget = prefersLocalCloneStream ? LOCAL_VOICE_CLONE_ENDPOINT : cfg.endpointUrl;
          const streamedOk = await tryStreamLocalCloneSpeech(streamTarget, text, cfg, sampleRec, canKeepSpeaking, activeUrls);
          if (streamedOk) {
            emitProgress("done", displayText, blocks.length - 1);
            return true;
          }
        }
        if (!canKeepSpeaking()) return false;

        emitProgress("pending", "", 0);
        const firstRes = await fetchNeuralBlockWithEngine(blocks[0], cfg, null);
        if (!canKeepSpeaking()) {
          if (firstRes && firstRes.url && firstRes.url.startsWith("blob:")) try { URL.revokeObjectURL(firstRes.url); } catch (_) {}
          return false;
        }
        if (firstRes && firstRes.url) {
          activeUrls.push(firstRes.url);
          const lockedEngine = firstRes.engine || "clone_endpoint";
          const firstAud = preloadAudioElement(firstRes.url);
          const revealUpTo = function (idx) {
            const slice = displayBlocks.slice(0, Math.min(displayBlocks.length, idx + 1)).join(" ");
            emitProgress("block", slice || displayText, idx);
          };

          if (blocks.length > 1) {
            // Fila ordenada de lookahead sem stampede + recuperacao limpa em falhas transientes por bloco
            const concurrency = lockedEngine === "clone_endpoint" ? 1 : 2;
            const slotPromises = new Array(blocks.length - 1);
            const slotResolvers = new Array(blocks.length - 1);
            for (let i = 0; i < slotPromises.length; i++) {
              slotPromises[i] = new Promise(function (resolve) { slotResolvers[i] = resolve; });
            }
            let nextBlockIdx = 1;
            const fetchBlockWithRetry = async function (blkTxt) {
              let nxt = await fetchNeuralBlockWithEngine(blkTxt, cfg, lockedEngine);
              if (!nxt && canKeepSpeaking()) {
                await new Promise(function (r) { setTimeout(r, 60); });
                if (canKeepSpeaking()) {
                  nxt = await fetchNeuralBlockWithEngine(blkTxt, cfg, lockedEngine);
                }
              }
              if (!nxt && lockedEngine === "clone_endpoint" && canKeepSpeaking()) {
                nxt = await fetchNeuralBlockWithEngine(blkTxt, cfg, null);
              }
              return nxt;
            };
            const worker = async function () {
              while (nextBlockIdx < blocks.length) {
                if (!canKeepSpeaking()) {
                  while (nextBlockIdx < blocks.length) {
                    const skipSlot = nextBlockIdx - 1;
                    nextBlockIdx += 1;
                    slotResolvers[skipSlot](null);
                  }
                  break;
                }
                const myIdx = nextBlockIdx;
                nextBlockIdx += 1;
                const slot = myIdx - 1;
                let nxt = null;
                try {
                  nxt = await fetchBlockWithRetry(blocks[myIdx]);
                  if (nxt && nxt.url) {
                    activeUrls.push(nxt.url);
                    nxt.aud = preloadAudioElement(nxt.url);
                  }
                } catch (_) {
                  nxt = null;
                }
                slotResolvers[slot](nxt || null);
              }
            };
            const workerCount = Math.min(concurrency, slotPromises.length);
            for (let w = 0; w < workerCount; w++) {
              worker().catch(function () {});
            }

            await playAudioUrl(firstRes.url, firstAud, function () { revealUpTo(0); });
            for (let i = 1; i < blocks.length; i++) {
              if (!canKeepSpeaking()) break;
              const nxt = await slotPromises[i - 1];
              if (!canKeepSpeaking()) break;
              if (nxt && nxt.url) {
                await playAudioUrl(nxt.url, nxt.aud || null, function () { revealUpTo(i); });
              }
              // Regra estrita: nunca misturar timbre neural ja iniciado com voz robotica do sistema no meio da resposta
            }
            emitProgress("done", displayText, blocks.length - 1);
            return true;
          }

          await playAudioUrl(firstRes.url, firstAud, function () { emitProgress("block", displayText, 0); });
          emitProgress("done", displayText, 0);
          return true;
        }
        if (canKeepSpeaking()) {
          await speakLocalFallbackPromise(text, cfg, onProgress, displayText);
        }
      } else {
        await speakLocalFallbackPromise(text, cfg, onProgress, displayText);
      }
    } finally {
      emitProgress("done", displayText, Math.max(0, blocks.length - 1));
      activeUrls.forEach(function (u) {
        if (typeof u === "string" && u.startsWith("blob:")) try { URL.revokeObjectURL(u); } catch (_) {}
      });
      if (mySeq === activeSpeechSeq) {
        jarvisController._isSpeaking = false;
        jarvisController._activeAudio = null;
        jarvisController._resumeSecondarySoundsIfAllowed();
        resumeRecognitionAfterTts();
      }
    }
    return true;
  }

  async function ensureMicrophoneAccess() {
    const cap = global.Capacitor;
    const isNative = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
    if (!isNative) {
      return { granted: true, justRequested: false, permanentlyDenied: false, reason: "" };
    }
    if (!plug || typeof plug.ensureMicrophonePermission !== "function") {
      return {
        granted: false,
        justRequested: false,
        permanentlyDenied: false,
        reason: "Ponte nativa de microfone indisponivel no APK."
      };
    }
    try {
      const res = await plug.ensureMicrophonePermission();
      if (!res || res.granted !== true) {
        const permanentlyDenied = Boolean(res && res.permanentlyDenied);
        return {
          granted: false,
          justRequested: false,
          permanentlyDenied: permanentlyDenied,
          reason: (res && res.error) || (
            permanentlyDenied
              ? "Microfone bloqueado no Android. Libere em Configuracoes do App."
              : "Autorize o acesso ao microfone nas configuracoes do Android."
          )
        };
      }
      return {
        granted: true,
        justRequested: Boolean(res.alreadyGranted === false),
        permanentlyDenied: false,
        reason: ""
      };
    } catch (err) {
      return {
        granted: false,
        justRequested: false,
        permanentlyDenied: false,
        reason: (err && err.message) ? String(err.message) : "Falha ao validar permissao nativa de microfone."
      };
    }
  }

  const AUTO_RESTART_DELAY_MS = 300;
  let activeRecognizer = null;
  let activeNativeSpeechCleanup = null;
  let voiceState = "idle"; // 'idle' | 'starting' | 'listening' | 'processing' | 'speaking'
  let voiceHudStatus = "OFFLINE PRONTO";
  let lastPermissionError = "";
  let armedRestartTimer = null;
  let pausedRecognitionByTts = false;
  let followUpWindowUntilMs = 0;
  let processingWatchdogTimer = null;

  function syncVoiceHudStatusDom() {
    if (typeof global.document === "undefined") return;
    const chip = global.document.getElementById("azNexoVoiceStatusChip");
    if (chip) {
      chip.textContent = voiceHudStatus;
      chip.setAttribute("data-voice-state", voiceState);
    }
    const hudChip = global.document.getElementById("azNexoHudVoiceState");
    if (hudChip) {
      hudChip.textContent = voiceHudStatus;
      hudChip.setAttribute("data-voice-state", voiceState);
    }
  }

  function defaultLabelForVoiceState(st) {
    if (st === "starting" || st === "listening") return "ESCUTA ATIVA";
    if (st === "processing") return "PROCESSANDO";
    if (st === "speaking") return "FALANDO";
    return lastPermissionError || "OFFLINE PRONTO";
  }

  function syncStopVoiceButtons(speakingNow) {
    if (typeof document === "undefined") return;
    const isSpk = Boolean(speakingNow);
    const viewBtn = document.getElementById("azNexoStopVoiceBtn");
    if (viewBtn) viewBtn.classList.toggle("hidden", !isSpk);

    const hudBtnGroup = document.getElementById("azNexoHudBtnGroup");
    const existingHudStop = document.getElementById("azNexoHudStopVoiceBtn");
    if (isSpk && hudBtnGroup && !existingHudStop) {
      const sb = document.createElement("button");
      sb.type = "button";
      sb.id = "azNexoHudStopVoiceBtn";
      sb.style.cssText = "min-height:44px;min-width:44px;padding:0 10px;border-radius:8px;background:#2A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;";
      sb.textContent = "SILENCIAR";
      sb.addEventListener("click", function () {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopSpeech === "function") {
          global.AzVoiceTactical.stopSpeech();
        } else if (global.speechSynthesis) {
          try { global.speechSynthesis.cancel(); } catch (_) {}
        }
      });
      const speakSibling = hudBtnGroup.firstElementChild;
      if (speakSibling && speakSibling.nextSibling) {
        hudBtnGroup.insertBefore(sb, speakSibling.nextSibling);
      } else {
        hudBtnGroup.appendChild(sb);
      }
    } else if (!isSpk && existingHudStop && existingHudStop.parentNode) {
      existingHudStop.parentNode.removeChild(existingHudStop);
    }
  }

  function setVoiceState(nextState, customLabel) {
    const allowed = nextState === "starting" || nextState === "listening" || nextState === "processing" || nextState === "speaking" ? nextState : "idle";
    voiceState = allowed;
    voiceHudStatus = String(customLabel || defaultLabelForVoiceState(allowed));
    syncVoiceHudStatusDom();
    syncStopVoiceButtons(allowed === "speaking");
    if (rt && rt.events && typeof rt.events.emit === "function") {
      try { rt.events.emit("voice:state", { state: voiceState, label: voiceHudStatus }); } catch (_) {}
    }
    return { state: voiceState, label: voiceHudStatus };
  }

  function clearArmedRestart() {
    if (armedRestartTimer) {
      clearTimeout(armedRestartTimer);
      armedRestartTimer = null;
    }
  }

  function abortWebRecognizerSafely(recRef) {
    if (!recRef) return;
    try { recRef.onstart = null; } catch (_) {}
    try { recRef.onresult = null; } catch (_) {}
    try { recRef.onerror = null; } catch (_) {}
    try { recRef.onend = null; } catch (_) {}
    try { recRef.abort(); } catch (_) {
      try { recRef.stop(); } catch (_) {}
    }
  }

  let pendingNativeStopPromise = null;

  function stopNativeSpeechSafe(destroyNow) {
    try {
      const cap = global.Capacitor;
      const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plug && typeof plug.stopNativeSpeech === "function") {
        const req = Promise.resolve(plug.stopNativeSpeech({ destroy: Boolean(destroyNow) })).catch(function () {
          return { ok: false };
        });
        pendingNativeStopPromise = req.finally(function () {
          if (pendingNativeStopPromise === req) pendingNativeStopPromise = null;
        });
        return pendingNativeStopPromise;
      }
    } catch (_) {}
    return Promise.resolve({ ok: true });
  }

  function cleanupNativeSpeechBridge() {
    if (typeof activeNativeSpeechCleanup === "function") {
      try { activeNativeSpeechCleanup(); } catch (_) {}
      activeNativeSpeechCleanup = null;
    }
  }

  function stopAllRecognitionNow(clearRestartFlag) {
    if (clearRestartFlag) clearArmedRestart();
    if (activeRecognizer) {
      abortWebRecognizerSafely(activeRecognizer);
      activeRecognizer = null;
    }
    cleanupNativeSpeechBridge();
    if (typeof stopWakeWordWatcher === "function") {
      try { stopWakeWordWatcher(); } catch (_) {}
    }
  }

  async function releaseMicrophoneForPtt() {
    clearArmedRestart();
    const hadNativeOrHold = Boolean(
      activeNativeSpeechCleanup || wakeNativeCleanup || pendingNativeStopPromise || holdMediaRecorder || holdMediaStream
    );
    stopAllRecognitionNow(true);
    try {
      if (holdMediaRecorder && holdMediaRecorder.state !== "inactive") {
        try { holdMediaRecorder.stop(); } catch (_) {}
      }
      if (holdMediaStream && typeof holdMediaStream.getTracks === "function") {
        holdMediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      }
    } catch (_) {}
    holdMediaRecorder = null;
    holdMediaStream = null;
    holdCaptureStarting = false;
    if (pendingNativeStopPromise) {
      try { await pendingNativeStopPromise; } catch (_) {}
    } else if (hadNativeOrHold) {
      try { await stopNativeSpeechSafe(true); } catch (_) {}
    }
    return true;
  }

  function scheduleArmedRestart(delayMs) {
    clearArmedRestart();
    if (!isWakeWordEnabled() || (global.navigator && global.navigator.webdriver)) return;
    if (isMutedNow() || jarvisController._isSpeaking || isVoiceCaptureBlocked().blocked || lastPermissionError) return;
    const ms = Number.isFinite(Number(delayMs)) ? Math.max(200, Number(delayMs)) : AUTO_RESTART_DELAY_MS;
    armedRestartTimer = setTimeout(function () {
      armedRestartTimer = null;
      if (voiceState === "idle" && isWakeWordEnabled() && !jarvisController._isSpeaking && !isVoiceCaptureBlocked().blocked && !lastPermissionError) {
        syncWakeWordWatcher();
      }
    }, ms);
  }

  function clearProcessingWatchdog() {
    if (processingWatchdogTimer) {
      clearTimeout(processingWatchdogTimer);
      processingWatchdogTimer = null;
    }
  }

  function armProcessingWatchdog(timeoutMs) {
    clearProcessingWatchdog();
    const wait = Number.isFinite(Number(timeoutMs)) ? Math.max(2500, Number(timeoutMs)) : 12000;
    processingWatchdogTimer = setTimeout(function () {
      processingWatchdogTimer = null;
      if (voiceState === "processing" && !jarvisController._isSpeaking) {
        completeVoiceTurn({ openFollowUp: false });
      }
    }, wait);
  }

  function completeVoiceTurn(opts) {
    const o = opts || {};
    clearProcessingWatchdog();
    if (o.openFollowUp !== false) {
      followUpWindowUntilMs = Date.now() + (Number(o.followUpWindowMs) || 9000);
    }
    if (jarvisController._isSpeaking || voiceState === "speaking") return;
    const guard = isVoiceCaptureBlocked();
    if (voiceState === "processing") {
      setVoiceState("idle", guard.blocked ? guard.reason : (lastPermissionError || "OFFLINE PRONTO"));
    }
    if (isWakeWordEnabled() && !guard.blocked && !isMutedNow()) {
      scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
    }
  }

  function pauseRecognitionForTts() {
    clearArmedRestart();
    clearProcessingWatchdog();
    const hadMic = Boolean(activeRecognizer || wakeRecognizer || activeNativeSpeechCleanup || wakeNativeCleanup || voiceState === "starting" || voiceState === "listening");
    pausedRecognitionByTts = hadMic || isWakeWordEnabled();
    stopAllRecognitionNow(true);
    setVoiceState("speaking");
  }

  function resumeRecognitionAfterTts() {
    clearProcessingWatchdog();
    if (jarvisController._isSpeaking) return;
    const guard = isVoiceCaptureBlocked();
    setVoiceState("idle", guard.blocked ? guard.reason : (lastPermissionError || "OFFLINE PRONTO"));
    if ((pausedRecognitionByTts || isWakeWordEnabled()) && !guard.blocked && !isMutedNow()) {
      pausedRecognitionByTts = false;
      followUpWindowUntilMs = Date.now() + 9000;
      scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
    } else {
      pausedRecognitionByTts = false;
    }
  }

  function getNativeSpeechPlugin() {
    const cap = global.Capacitor;
    const isNativeCap = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
    if (isNativeCap && plug && typeof plug.startNativeSpeech === "function") {
      return plug;
    }
    return null;
  }

  function shouldPreferNativeSpeech() {
    return Boolean(getNativeSpeechPlugin());
  }

  function getSpeechEngineMode() {
    if (getNativeSpeechPlugin()) return "native_android_offline";
    if (global.SpeechRecognition || global.webkitSpeechRecognition) return "web_speech_api";
    return "unavailable";
  }

  function isVoiceCaptureBlocked() {
    if (jarvisController && jarvisController.isRadioPriorityActive && jarvisController.isRadioPriorityActive()) {
      return { blocked: true, reason: "PTT DO RADIO ATIVO" };
    }
    if (global.AzSafety && typeof global.AzSafety.isStealthRecordingActive === "function" && global.AzSafety.isStealthRecordingActive()) {
      return { blocked: true, reason: "GRAVACAO DISCRETA ATIVA" };
    }
    return { blocked: false, reason: "" };
  }

  function startWebSpeechSingle(callbacks) {
    const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
    if (!SR) {
      setVoiceState("idle");
      if (typeof callbacks.onError === "function") callbacks.onError("Reconhecimento de fala nao suportado neste navegador.");
      return false;
    }
    if (voiceState === "speaking" || jarvisController._isSpeaking) {
      return false;
    }
    try {
      clearArmedRestart();
      if (activeRecognizer) {
        abortWebRecognizerSafely(activeRecognizer);
        activeRecognizer = null;
      }
      if (wakeRecognizer) {
        abortWebRecognizerSafely(wakeRecognizer);
        wakeRecognizer = null;
      }
      const rec = new SR();
      activeRecognizer = rec;
      rec.lang = "pt-BR";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      let gotResult = false;
      let gotError = false;
      lastPermissionError = "";
      setVoiceState("starting");

      rec.onstart = function () {
        if (activeRecognizer === rec) setVoiceState("listening");
      };
      rec.onresult = function (ev) {
        try {
          gotResult = true;
          setVoiceState("processing");
          const transcript = ev && ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
          const sHandled = transcript && global.AzSafety && typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function"
            ? global.AzSafety.handleVoiceTranscriptIfSafety(transcript, { source: "voice" })
            : null;
          if (sHandled && sHandled.handled) {
            if (!jarvisController._isSpeaking) setVoiceState("idle");
            return;
          }
          if (typeof callbacks.onResult === "function") callbacks.onResult(transcript);
          if (!jarvisController._isSpeaking && voiceState === "processing") setVoiceState("idle");
        } catch (_) {
          if (!jarvisController._isSpeaking) setVoiceState("idle");
        }
      };
      rec.onerror = function (ev) {
        try {
          gotError = true;
          const errCode = String((ev && ev.error) || "desconhecido");
          if (activeRecognizer === rec) activeRecognizer = null;
          if (errCode === "not-allowed" || errCode === "service-not-allowed") {
            lastPermissionError = "ERRO PERMISSAO MICROFONE";
            setVoiceState("idle", lastPermissionError);
          } else {
            if (!jarvisController._isSpeaking) setVoiceState("idle");
          }
          if (typeof callbacks.onError === "function") callbacks.onError(lastPermissionError || ("Erro no microfone: " + errCode));
        } catch (_) {}
      };
      rec.onend = function () {
        try {
          if (activeRecognizer === rec) activeRecognizer = null;
          if (!jarvisController._isSpeaking && voiceState !== "speaking" && voiceState !== "processing") {
            setVoiceState("idle");
          }
          if (!gotResult && !gotError) {
            if (typeof callbacks.onNoMatch === "function") callbacks.onNoMatch();
            else if (typeof callbacks.onError === "function") callbacks.onError("Nenhuma fala detectada.");
          }
        } catch (_) {
        } finally {
          scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
        }
      };
      rec.start();
      if (voiceState === "starting" && activeRecognizer === rec) {
        // Fallback caso WebView nao dispare onstart sincrono
        setTimeout(function () {
          if (activeRecognizer === rec && voiceState === "starting") setVoiceState("listening");
        }, 60);
      }
      return true;
    } catch (e) {
      activeRecognizer = null;
      const isInvalid = Boolean(e && (e.name === "InvalidStateError" || /already\s*started/i.test(String(e.message || ""))));
      setVoiceState("idle");
      if (isInvalid) {
        scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
      }
      if (typeof callbacks.onError === "function") callbacks.onError(isInvalid ? "Microfone reiniciando..." : "Nao foi possivel iniciar microfone.");
      return false;
    }
  }

  function startListening(cbs) {
    const callbacks = cbs || {};
    const guard = isVoiceCaptureBlocked();
    if (guard.blocked) {
      setVoiceState("idle", guard.reason);
      if (typeof callbacks.onError === "function") callbacks.onError(guard.reason);
      return false;
    }
    if (jarvisController._isSpeaking || voiceState === "speaking") {
      if (jarvisController && typeof jarvisController.stop === "function") jarvisController.stop(true);
    }
    if (voiceState === "starting") {
      return false;
    }
    clearArmedRestart();
    stopAllRecognitionNow(true);
    const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
    const nativePlug = getNativeSpeechPlugin();

    if (nativePlug) {
      setVoiceState("starting");
      ensureMicrophoneAccess().then(function (perm) {
        if (!perm.granted) {
          lastPermissionError = "ERRO PERMISSAO MICROFONE";
          setVoiceState("idle", lastPermissionError);
          if (typeof callbacks.onError === "function") callbacks.onError(perm.reason || lastPermissionError);
          return;
        }
        lastPermissionError = "";
        cleanupNativeSpeechBridge();
        if (jarvisController && typeof jarvisController.stop === "function") jarvisController.stop(true);
        let settled = false;
        let latestTxt = "";
        const listeners = [];
        const finishNative = function (fn) {
          if (settled) return;
          settled = true;
          cleanupNativeSpeechBridge();
          if (!jarvisController._isSpeaking) setVoiceState("idle");
          try { if (typeof fn === "function") fn(); } finally {
            scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
          }
        };
        const dispatchFinal = function () {
          setVoiceState("processing");
          const sHandled = latestTxt && global.AzSafety && typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function"
            ? global.AzSafety.handleVoiceTranscriptIfSafety(latestTxt, { source: "voice" })
            : null;
          if (sHandled && sHandled.handled) {
            if (!jarvisController._isSpeaking) setVoiceState("idle");
            return;
          }
          if (latestTxt && typeof callbacks.onResult === "function") callbacks.onResult(latestTxt);
          else if (typeof callbacks.onError === "function") callbacks.onError("Nenhuma fala detectada.");
          if (!jarvisController._isSpeaking && voiceState === "processing") setVoiceState("idle");
        };
        if (typeof nativePlug.addListener === "function") {
          listeners.push(nativePlug.addListener("nativeSpeechResult", function (ev) {
            const t = ev && ev.transcript ? String(ev.transcript).trim() : "";
            if (t) latestTxt = t;
            if (ev && ev.isFinal) {
              finishNative(dispatchFinal);
            }
          }));
          listeners.push(nativePlug.addListener("nativeSpeechState", function (ev) {
            if (ev && ev.state === "ready" && !settled) {
              setVoiceState("listening");
              return;
            }
            if (!settled && ev && (ev.state === "error" || ev.state === "ended")) {
              if (!latestTxt && ev.state === "error" && SR) {
                settled = true;
                cleanupNativeSpeechBridge();
                startWebSpeechSingle(callbacks);
                return;
              }
              finishNative(dispatchFinal);
            }
          }));
        }
        activeNativeSpeechCleanup = function () {
          listeners.forEach(function (l) { try { if (l && typeof l.remove === "function") l.remove(); } catch (_) {} });
          stopNativeSpeechSafe(true);
        };
        nativePlug.startNativeSpeech({ partialResults: true, preferOffline: true }).then(function (res) {
          if (res && res.ok) {
            if (!settled) setVoiceState("listening");
            return;
          }
          if (!settled && SR) {
            settled = true;
            cleanupNativeSpeechBridge();
            startWebSpeechSingle(callbacks);
            return;
          }
          finishNative(function () {
            if (typeof callbacks.onError === "function") callbacks.onError("Reconhecimento de voz nativo indisponivel neste aparelho.");
          });
        }).catch(function () {
          if (!settled && SR) {
            settled = true;
            cleanupNativeSpeechBridge();
            startWebSpeechSingle(callbacks);
            return;
          }
          finishNative(function () {
            if (typeof callbacks.onError === "function") callbacks.onError("Microfone indisponivel no momento.");
          });
        });
      }).catch(function () {
        if (SR) startWebSpeechSingle(callbacks);
        else {
          setVoiceState("idle", "ERRO MICROFONE");
          if (typeof callbacks.onError === "function") callbacks.onError("Microfone indisponivel.");
        }
      });
      return true;
    }

    return startWebSpeechSingle(callbacks);
  }

  let holdMediaRecorder = null;
  let holdMediaStream = null;
  let holdChunks = [];
  let holdTranscript = "";
  let holdCaptureStarting = false;
  let nativeHoldSpeechRemove = null;

  async function startAudioHoldCapture(cbs) {
    const callbacks = cbs || {};
    const guard = isVoiceCaptureBlocked();
    if (guard.blocked) {
      if (typeof callbacks.onError === "function") callbacks.onError(guard.reason);
      return false;
    }
    if (holdCaptureStarting || voiceState === "starting") return false;
    holdCaptureStarting = true;
    holdTranscript = "";
    holdChunks = [];
    clearArmedRestart();
    setVoiceState("starting");

    try {
      stopAllRecognitionNow(true);
      if (typeof nativeHoldSpeechRemove === "function") {
        try { nativeHoldSpeechRemove(); } catch (_) {}
        nativeHoldSpeechRemove = null;
      }

      const perm = await ensureMicrophoneAccess();
      if (!perm.granted) {
        lastPermissionError = "ERRO PERMISSAO MICROFONE";
        setVoiceState("idle", lastPermissionError);
        if (typeof callbacks.onError === "function") callbacks.onError(perm.reason || "Permita acesso ao microfone.");
        return false;
      }
      lastPermissionError = "";
      if (perm.justRequested) {
        setVoiceState("idle");
        if (typeof callbacks.onError === "function") callbacks.onError("Microfone autorizado. Segure o botao novamente para falar.");
        return false;
      }

      const cap = global.Capacitor;
      const isNativeCap = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
      const isNativeAndroid = Boolean(
        isNativeCap ||
        (global.navigator && /Android/i.test(global.navigator.userAgent || ""))
      );
      const nativePlug = getNativeSpeechPlugin();

      let sttStarted = false;
      try {
        const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
        if (nativePlug) {
          const listeners = [];
          if (typeof nativePlug.addListener === "function") {
            listeners.push(nativePlug.addListener("nativeSpeechResult", function (ev) {
              if (ev && ev.transcript) {
                holdTranscript = String(ev.transcript).trim();
                if (typeof callbacks.onInterim === "function" && holdTranscript) callbacks.onInterim(holdTranscript);
              }
            }));
          }
          nativeHoldSpeechRemove = function () {
            listeners.forEach(function (l) { try { if (l && typeof l.remove === "function") l.remove(); } catch (_) {} });
          };
          const natStart = await nativePlug.startNativeSpeech({ partialResults: true, preferOffline: true });
          sttStarted = Boolean(natStart && natStart.ok);
          if (!sttStarted && typeof nativeHoldSpeechRemove === "function") {
            try { nativeHoldSpeechRemove(); } catch (_) {}
            nativeHoldSpeechRemove = null;
          }
        }
        if (!sttStarted && SR) {
          if (activeRecognizer) { abortWebRecognizerSafely(activeRecognizer); activeRecognizer = null; }
          const rec = new SR();
          activeRecognizer = rec;
          rec.lang = "pt-BR";
          rec.interimResults = true;
          rec.continuous = true;
          rec.onstart = function () {
            if (activeRecognizer === rec) setVoiceState("listening");
          };
          rec.onresult = function (ev) {
            try {
              let txt = "";
              for (let i = 0; i < ev.results.length; i++) {
                txt += (ev.results[i][0] ? ev.results[i][0].transcript + " " : "");
              }
              holdTranscript = txt.trim();
              if (typeof callbacks.onInterim === "function" && holdTranscript) callbacks.onInterim(holdTranscript);
            } catch (_) {}
          };
          rec.onerror = function (ev) {
            try {
              if (activeRecognizer === rec) activeRecognizer = null;
              const ec = String((ev && ev.error) || "");
              if (ec === "not-allowed" || ec === "service-not-allowed") {
                lastPermissionError = "ERRO PERMISSAO MICROFONE";
                setVoiceState("idle", lastPermissionError);
              }
            } catch (_) {}
          };
          rec.onend = function () {
            if (activeRecognizer === rec) activeRecognizer = null;
          };
          rec.start();
          sttStarted = true;
        }
      } catch (_) {
        activeRecognizer = null;
      }

      // No Android / WebView nativo, evita disputa simultanea de hardware entre SpeechRecognition e getUserMedia
      let recorderStarted = false;
      if (!isNativeAndroid || !sttStarted) {
        try {
          if (global.navigator && global.navigator.mediaDevices && typeof global.navigator.mediaDevices.getUserMedia === "function" && typeof global.MediaRecorder === "function") {
            holdMediaStream = await global.navigator.mediaDevices.getUserMedia({ audio: true });
            const mime = (global.MediaRecorder.isTypeSupported && global.MediaRecorder.isTypeSupported("audio/webm")) ? "audio/webm" : "";
            holdMediaRecorder = mime ? new global.MediaRecorder(holdMediaStream, { mimeType: mime }) : new global.MediaRecorder(holdMediaStream);
            holdMediaRecorder.ondataavailable = function (ev) {
              if (ev && ev.data && ev.data.size > 0) holdChunks.push(ev.data);
            };
            holdMediaRecorder.onerror = function () {
              holdMediaRecorder = null;
            };
            holdMediaRecorder.start();
            recorderStarted = true;
          }
        } catch (_) {
          try {
            if (holdMediaStream && typeof holdMediaStream.getTracks === "function") {
              holdMediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
            }
          } catch (_) {}
          holdMediaStream = null;
          holdMediaRecorder = null;
        }
      }

      if (!recorderStarted && !sttStarted) {
        setVoiceState("idle", "ERRO PERMISSAO MICROFONE");
        if (typeof callbacks.onError === "function") callbacks.onError("Permita acesso ao microfone para falar com o NEXO.");
        return false;
      }
      setVoiceState("listening");
      return true;
    } catch (_) {
      setVoiceState("idle");
      if (typeof callbacks.onError === "function") callbacks.onError("Microfone indisponivel no momento.");
      return false;
    } finally {
      holdCaptureStarting = false;
    }
  }

  function stopAudioHoldCapture() {
    setVoiceState("processing");
    return new Promise(function (resolve) {
      try {
        if (activeRecognizer) {
          try { activeRecognizer.stop(); } catch (_) { abortWebRecognizerSafely(activeRecognizer); }
          activeRecognizer = null;
        }
        const capStop = global.Capacitor;
        const nativePlugStop = capStop && capStop.Plugins && capStop.Plugins.AzimuteNative;
        if (nativePlugStop && typeof nativePlugStop.stopNativeSpeech === "function") {
          try { nativePlugStop.stopNativeSpeech(); } catch (_) {}
        }
      } catch (_) {}
      let resolved = false;
      const finalize = function (blob, mime) {
        if (resolved) return;
        resolved = true;
        if (typeof nativeHoldSpeechRemove === "function") {
          try { nativeHoldSpeechRemove(); } catch (_) {}
          nativeHoldSpeechRemove = null;
        }
        if (holdMediaStream && typeof holdMediaStream.getTracks === "function") {
          try { holdMediaStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} }); } catch (_) {}
        }
        holdMediaStream = null;
        holdMediaRecorder = null;
        if (!jarvisController._isSpeaking) setVoiceState("idle");
        resolve({ audioBlob: blob || null, audioMime: mime || "audio/webm", transcript: holdTranscript.trim() });
        scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
      };

      try {
        if (holdMediaRecorder && holdMediaRecorder.state !== "inactive") {
          const mime = holdMediaRecorder.mimeType || "audio/webm";
          const watchdog = setTimeout(function () { finalize(null, mime); }, 900);
          holdMediaRecorder.onstop = function () {
            clearTimeout(watchdog);
            setTimeout(function () {
              const blob = holdChunks.length ? new Blob(holdChunks, { type: mime }) : null;
              finalize(blob, mime);
            }, 120);
          };
          try { holdMediaRecorder.stop(); } catch (_) { clearTimeout(watchdog); finalize(null, mime); }
        } else {
          setTimeout(function () { finalize(null, "audio/webm"); }, 150);
        }
      } catch (_) {
        finalize(null, "audio/webm");
      }
    });
  }

  function syncVoiceCloneUi() {
    if (typeof document === "undefined") return;
    const cfg = loadCloneConfig();
    const chkEn = document.getElementById("azVoiceCloneEnabledChk");
    const chkAuto = document.getElementById("azVoiceAutoNexoChk");
    const stEl = document.getElementById("azVoiceCloneStatusTxt");
    if (chkEn) chkEn.checked = Boolean(cfg.enabled);
    if (chkAuto) chkAuto.checked = Boolean(cfg.autoReplyNexo);
    if (stEl) {
      const vMode = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
        ? global.AzNexoAi.getActiveVoiceProvider()
        : "local";
      const aiCfg = (global.AzNexoAi && typeof global.AzNexoAi.loadConfig === "function") ? global.AzNexoAi.loadConfig() : {};
      if (cfg.enabled && vMode === "elevenlabs") {
        stEl.textContent = "Voz Clonada Real ativa (ElevenLabs • " + (aiCfg.elevenVoiceName || cfg.sampleName || "Perfil") + ").";
      } else if (aiCfg.elevenKey && !aiCfg.elevenVoiceId && aiCfg.elevenError) {
        stEl.textContent = aiCfg.elevenError + (vMode === "openai_tts" ? " Fallback ativo: Voz Neural ChatGPT." : " Usando Voz Fixa NEXO / fallback local.");
      } else if (aiCfg.elevenKey && !aiCfg.elevenVoiceId && !cfg.sampleName) {
        stEl.textContent = "Chave ElevenLabs salva. Anexe seu arquivo MP3/WAV (~21s) abaixo e clique Salvar e Testar.";
      } else if (cfg.enabled && vMode === "openai_tts") {
        stEl.textContent = "Voz Fixa NEXO + Fallback Neural ChatGPT ativa (" + (aiCfg.openaiTtsVoice || "onyx") + ").";
      } else if (cfg.sampleName && /jarvis|21\s*falas/i.test(cfg.sampleName)) {
        stEl.textContent = "Voz Fixa NEXO ativa (" + cfg.sampleName + "): 21 alertas offline + clonagem neural / Gemini TTS.";
      } else if (cfg.sampleName) {
        stEl.textContent = "Voz personalizada salva (" + cfg.sampleName + ").";
      } else if (vMode === "gemini_tts") {
        stEl.textContent = "Voz Neural Gemini ativa + alertas taticos offline prontos.";
      } else {
        stEl.textContent = "Voz do aparelho ativa. Anexe seu audio ou conecte sua IA acima.";
      }
    }
  }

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

  function speakNativeCapacitorTts(text, cfg) {
    const capTts = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.TextToSpeech;
    if (!capTts || typeof capTts.speak !== "function") return null;
    try {
      const rate = Number(cfg && cfg.rate) || 1.02;
      const pitch = Number(cfg && cfg.pitch) || 0.84;
      return capTts.speak({ text: normalizeDryTacticalCadence(text), lang: "pt-BR", rate: rate, pitch: pitch }).catch(function () {});
    } catch (_) {
      return null;
    }
  }

  function loadTtsVoices(forcePopulate) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    try { ttsVoices = window.speechSynthesis.getVoices() || []; } catch (_) { ttsVoices = []; }
    const sel = document.getElementById("azTtsVoiceSelect");
    if (!sel || !ttsVoices.length) return;
    let saved = "";
    try { saved = localStorage.getItem(TTS_STORAGE_KEY) || ""; } catch (_) {}
    const configPane = document.getElementById("azNomadPane_config");
    const isVisible = Boolean(forcePopulate) || (configPane && !configPane.classList.contains("hidden"));
    const sorted = ttsVoices.slice().sort(function (a, b) {
      const aPt = /pt/i.test(a.lang) ? 0 : 1;
      const bPt = /pt/i.test(b.lang) ? 0 : 1;
      return aPt - bPt || a.name.localeCompare(b.name);
    });
    if (!isVisible) {
      const defVoice = sorted.find(function (v) { return v.voiceURI === saved; }) || sorted[0];
      if (defVoice) {
        sel.innerHTML = `<option value="${defVoice.voiceURI}" selected>${defVoice.name}</option>`;
      }
      return;
    }
    const curated = sorted.filter(function (v, idx) {
      return /pt/i.test(v.lang) || v.voiceURI === saved || idx < 24;
    });
    sel.innerHTML = curated.map(function (v) {
      return `<option value="${v.voiceURI}" ${v.voiceURI === saved ? "selected" : ""}>${v.name}</option>`;
    }).join("");
  }

  function speakReceivedTacticalText(text) {
    if (!text || isMutedNow() || jarvisController.isRadioPriorityActive()) return;
    const clean = normalizeDryTacticalCadence(text);
    if (!clean) return;
    const mySeq = ++activeSpeechSeq;
    jarvisController.stop(true);
    jarvisController._pauseSecondarySounds();
    jarvisController._isSpeaking = true;
    const done = function () {
      if (mySeq === activeSpeechSeq) {
        jarvisController._isSpeaking = false;
        jarvisController._resumeSecondarySoundsIfAllowed();
      }
    };
    const cfgRate = Number(loadCloneConfig().rate) || 1.02;
    const capP = speakNativeCapacitorTts(clean, { rate: cfgRate, pitch: 0.84 });
    if (capP) {
      const guard = setTimeout(done, Math.max(8000, clean.length * 120));
      Promise.resolve(capP).then(function () { clearTimeout(guard); done(); }, function () { clearTimeout(guard); done(); });
      return;
    }
    if (!("speechSynthesis" in window)) { done(); return; }
    try {
      const u = new SpeechSynthesisUtterance(clean);
      const v = selectPinnedNativePtVoice();
      if (v) { u.voice = v; u.lang = v.lang; } else { u.lang = "pt-BR"; }
      u.rate = cfgRate;
      u.pitch = 0.84;
      u.onend = done;
      u.onerror = done;
      try { if (window.speechSynthesis.paused) window.speechSynthesis.resume(); } catch (_) {}
      window.speechSynthesis.speak(u);
    } catch (_) {
      done();
    }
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
          // 1) Tenta reproduzir instantaneamente o arquivo local AUDIO JARVIS 21 FALAS.mp3 na pasta do app
          try {
            const resp = await fetch(encodeURI(JARVIS_SPRITE_URL));
            if (resp && resp.ok) {
              const arrBuf = await resp.arrayBuffer();
              self._spriteBuffer = await self._spriteCtx.decodeAudioData(arrBuf);
              return self._spriteBuffer;
            }
          } catch (_) {}

          // 2) Fallback offline: se o usuario anexou AUDIO JARVIS 21 FALAS.mp3 no IndexedDB, decodifica direto
          const savedSample = await getSavedVoiceSample();
          if (savedSample && savedSample.dataUrl && !savedSample.cleared && /jarvis|21\s*falas/i.test(String(savedSample.name || ""))) {
            const commaIdx = savedSample.dataUrl.indexOf(",");
            if (commaIdx !== -1 && typeof global.atob === "function") {
              const bin = global.atob(savedSample.dataUrl.slice(commaIdx + 1));
              const bytes = new Uint8Array(bin.length);
              for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
              self._spriteBuffer = await self._spriteCtx.decodeAudioData(bytes.buffer);
              return self._spriteBuffer;
            }
          }

          self._spriteMissing = true;
          return null;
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
      activeSpeechSeq++;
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
        const capTts = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.TextToSpeech;
        if (capTts && typeof capTts.stop === "function") {
          try { capTts.stop().catch(function () {}); } catch (_) {}
        }
        if (global.speechSynthesis) {
          try { global.speechSynthesis.cancel(); } catch (_) {}
        }
      } catch (_) {}
      this._isSpeaking = false;
      syncStopVoiceButtons(false);
      if (voiceState === "speaking") setVoiceState("idle");
      if (!keepSecondaryPaused) this._resumeSecondarySoundsIfAllowed();
    },

    setRadioActive: function (active) {
      this._radioActive = Boolean(active);
      if (this._radioActive) {
        this._pauseSecondarySounds();
        this.stop(true);
        stopAllRecognitionNow(true);
        setVoiceState("idle", "PTT DO RADIO ATIVO");
      } else {
        this._resumeSecondarySoundsIfAllowed();
        setVoiceState("idle");
        scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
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
        pauseRecognitionForTts();
        this._pauseSecondarySounds();
        this._isSpeaking = true;
        syncStopVoiceButtons(true);

        const finishSpeech = function () {
          if (self._spriteStopTimer) { clearTimeout(self._spriteStopTimer); self._spriteStopTimer = null; }
          self._isSpeaking = false;
          self._activeAudio = null;
          self._activeSource = null;
          syncStopVoiceButtons(false);
          self._resumeSecondarySoundsIfAllowed();
          resumeRecognitionAfterTts();
        };

        const fallbackSynth = function () {
          if (noSynth || !text || self.isRadioPriorityActive()) { finishSpeech(); return; }
          const capP = speakNativeCapacitorTts(text);
          if (capP) {
            const capTimer = setTimeout(finishSpeech, Math.max(12000, text.length * 140));
            Promise.resolve(capP).then(function () { clearTimeout(capTimer); finishSpeech(); }, function () { clearTimeout(capTimer); finishSpeech(); });
            return;
          }
          try {
            if (!("speechSynthesis" in window)) { finishSpeech(); return; }
            const u = new SpeechSynthesisUtterance(text);
            const ptVoice = selectPinnedNativePtVoice();
            if (ptVoice) { u.voice = ptVoice; u.lang = ptVoice.lang; } else { u.lang = "pt-BR"; }
            u.rate = 1.02;
            u.pitch = 0.84;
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
    if (typeof document === "undefined") return;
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
    syncVoiceHudStatusDom();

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
      sel.addEventListener("pointerdown", function () { loadTtsVoices(true); });
      sel.addEventListener("focus", function () { loadTtsVoices(true); });
      sel.addEventListener("change", function () {
        try { localStorage.setItem(TTS_STORAGE_KEY, this.value || ""); } catch (_) {}
        speakReceivedTacticalText("Voz configurada.");
      });
    }

    const rateSel = document.getElementById("azNomadVoiceRateSelect");
    if (rateSel && !rateSel._azRateBound) {
      rateSel._azRateBound = true;
      const curCfg = loadCloneConfig();
      const curRate = String(Number(curCfg && curCfg.rate) || 1.02);
      if (Array.from(rateSel.options).some(function (o) { return o.value === curRate; })) {
        rateSel.value = curRate;
      }
      rateSel.addEventListener("change", function () {
        const nextRate = Math.max(0.75, Math.min(1.6, parseFloat(this.value) || 1.02));
        saveCloneConfig({ rate: nextRate });
        speakReceivedTacticalText("Velocidade de voz ajustada.");
      });
    }

    ["azTestTtsVoiceBtn", "azDockTestTtsBtn"].forEach(function (bid) {
      const testBtn = document.getElementById(bid);
      if (testBtn && !testBtn._azVoiceBound) {
        testBtn._azVoiceBound = true;
        testBtn.addEventListener("click", function () {
          const curRate = Number(loadCloneConfig().rate) || 1.02;
          speakDynamic("NOMAD Voz calibrada. Pronto para instrucoes em rota.", { bypassMute: true, rate: curRate });
        });
      }
    });
    if (typeof setTimeout === "function") {
      setTimeout(function () { warmUpVoiceEndpoint(false); }, 850);
    }

    const chkWake = document.getElementById("azChkNexoWakeWord");
    if (chkWake && !chkWake._azBound) {
      chkWake._azBound = true;
      chkWake.checked = isWakeWordEnabled();
      chkWake.addEventListener("change", function () {
        setWakeWordEnabled(chkWake.checked);
      });
    }
    syncWakeWordWatcher();

    const chkEn = document.getElementById("azVoiceCloneEnabledChk");
    const chkAuto = document.getElementById("azVoiceAutoNexoChk");
    const fileInp = document.getElementById("azVoiceCloneFileInput");
    const clearBtn = document.getElementById("azVoiceCloneClearBtn");
    if (chkEn && !chkEn._azBound) {
      chkEn._azBound = true;
      chkEn.addEventListener("change", function () {
        saveCloneConfig({ enabled: chkEn.checked });
      });
    }
    if (chkAuto && !chkAuto._azBound) {
      chkAuto._azBound = true;
      chkAuto.addEventListener("change", function () {
        saveCloneConfig({ autoReplyNexo: chkAuto.checked });
      });
    }
    if (fileInp && !fileInp._azBound) {
      fileInp._azBound = true;
      fileInp.addEventListener("change", function () {
        const f = fileInp.files && fileInp.files[0];
        if (!f || typeof FileReader === "undefined") return;
        const fr = new FileReader();
        fr.onload = function () {
          if (typeof fr.result === "string") {
            const stElUp = document.getElementById("azVoiceCloneStatusTxt");
            if (stElUp) stElUp.textContent = "Salvando e processando voz (" + f.name + ")...";
            saveVoiceSampleFile(fr.result, f.name).then(function (resCfg) {
              if (typeof global.showToast === "function") {
                const aiNow = (global.AzNexoAi && typeof global.AzNexoAi.loadConfig === "function") ? global.AzNexoAi.loadConfig() : {};
                if (aiNow.elevenError) global.showToast(aiNow.elevenError);
                else if (resCfg && resCfg.cloudCloned) global.showToast("Voz clonada na ElevenLabs: " + f.name);
                else global.showToast("Voz personalizada ativada: " + f.name);
              }
            });
          }
        };
        fr.readAsDataURL(f);
      });
    }
    if (clearBtn && !clearBtn._azBound) {
      clearBtn._azBound = true;
      clearBtn.addEventListener("click", function () {
        if (fileInp) fileInp.value = "";
        clearVoiceProfile().then(function () {
          if (typeof global.showToast === "function") global.showToast("Voz personalizada removida.");
        });
      });
    }
    syncVoiceCloneUi();
  }

  let wakeRecognizer = null;
  let lastWakeTriggerAt = 0;

  function isWakeWordEnabled() {
    try { return global.localStorage && global.localStorage.getItem(WAKE_WORD_KEY) === "1"; } catch (_) { return false; }
  }

  let wakeNativeCleanup = null;
  let wakeSyncPending = false;
  function stopWakeWordWatcher() {
    clearArmedRestart();
    if (wakeRecognizer) {
      abortWebRecognizerSafely(wakeRecognizer);
      wakeRecognizer = null;
    }
    if (typeof wakeNativeCleanup === "function") {
      try { wakeNativeCleanup(); } catch (_) {}
      wakeNativeCleanup = null;
    }
    if (!jarvisController._isSpeaking && voiceState !== "processing") {
      const g = isVoiceCaptureBlocked();
      setVoiceState("idle", g.blocked ? g.reason : (lastPermissionError || "OFFLINE PRONTO"));
    }
  }

  function normalizeDirectSpeech(raw) {
    let s = String(raw || "").toLowerCase().trim();
    try { s = s.normalize("NFD").replace(/[\u0300-\u036f]/g, ""); } catch (_) {}
    return s.replace(/[.,!?;:]+$/g, "").replace(/\s+/g, " ").trim();
  }

  function isDirectAlexaCommand(rawTranscript) {
    const q = normalizeDirectSpeech(rawTranscript);
    if (!q || q.length < 3 || q.length > 72) return false;
    return /^(?:abrir\s+(?:a\s+|o\s+|as?\s+|os?\s+)?|ir\s+para\s+(?:a\s+|o\s+|as?\s+|os?\s+)?|entrar\s+(?:no|na|em)\s+|mostrar\s+(?:a\s+|o\s+|as?\s+|os?\s+)?)?(?:(?:aba\s+)?(?:aph|saude|hospitais))$/.test(q) ||
      /^(?:abrir|ir\s+para|mostrar)\s+(?:a\s+|o\s+|as?\s+|os?\s+)?(?:(?:aba\s+)?(?:mapa|gps|inicio|home|ferramentas|funcoes|atalhos|unidades|batalhoes|nexo|scanner|drones|rpas|estadios|arenas|ajustes|configuracoes|camera(?:\s*(?:no|do)?\s*aph)?|1a\s*rpm|2a\s*rpm|3a\s*rpm|especializadas|(?:1|5|18|34|41|49)\s*(?:o\s*)?bpm))$/.test(q) ||
      /^(?:(?:iniciar|aplicar|ligar|comecar|ativar|tempo|status|encerrar|finalizar|pausar|parar|zerar|resetar)\s+(?:o\s+)?)?torniquete(?:\s+(?:aplicado|iniciado|encerrado|(?:no\s+|na\s+)?(?:braco|perna|msd|mse|mid|mie)\s*(?:direit[oa]|esquerd[oa])?))?$/.test(q) ||
      /^(?:torniquete\s+(?:aplicado|iniciado|encerrado))$/.test(q) ||
      /^(?:m\.?a\.?r\.?c\.?h\.?|march|guiar\s*m\.?a\.?r\.?c\.?h\.?|guiar\s*march|proximo\s*(?:passo|march)|(?:etapa|letra|passo)\s+[march])$/.test(q) ||
      /^(?:(?:ligar?|acender?|ativar?|desligar?|apagar?|alternar)\s+(?:a\s+|o\s+)?)?(?:lanterna|flash)$/.test(q) ||
      /^(?:(?:ligar?|ativar?|mostrar|desligar?|ocultar|limpar|fechar|parar)\s+(?:as?\s+|o\s+)?)?(?:pegadas|rastro(?:\s+gps)?)$/.test(q) ||
      /^(?:(?:iniciar|ligar?|ativar?|parar|pausar)\s+(?:o\s+)?)?metronomo(?:\s+(?:de\s+)?rcp)?$/.test(q) ||
      /^(?:rolar\s*(?:para\s*)?(?:baixo|abaixo|cima|acima)|rola\s*(?:pra\s*|para\s*)?(?:baixo|cima)|descer(?:\s+(?:a\s+)?(?:tela|pagina))?|subir(?:\s+(?:a\s+)?(?:tela|pagina))?|(?:ir\s+(?:para\s+o\s+)?)?topo(?:\s+da\s+pagina)?|voltar|retornar)$/.test(q) ||
      /^(?:confirmar\s*(?:o\s*)?endereco|endereco\s*(?:em\s*tela\s*)?gigante|conferir\s*(?:o\s*)?qth|ligar\s*(?:para\s*o\s*|pro\s*)?samu|chamar\s*(?:o\s*)?samu|samu\s*192|qual\s*(?:o\s*)?(?:meu\s*)?qth)$/.test(q) ||
      /^(?:aumentar|ampliar|expandir|diminuir|reduzir|compactar|fechar)\s*(?:o\s*)?(?:visor|tela)|^(?:visor\s*(?:compacto|medio|amplo|maior|menor|tela\s*cheia)|tela\s*cheia|abrir\s*qapp)$/.test(q) ||
      /^(?:pedrao|filma|filmar|grava|gravar|prioridade|socorro|encerrar\s+(?:a\s+)?(?:emergencia|socorro|prioridade|gravacao))$/.test(q) ||
      /^consultar\s+imei\s+\d{14,17}$/.test(q);
  }

  function matchWakeWordCommand(rawTranscript, opts) {
    const tr = String(rawTranscript || "").trim();
    if (!tr) return null;
    const m = tr.match(/(?:^|\b)(?:ok\s+|ei\s+|oi\s+)?(ne[\s-]?xo|nexo|neso|necho|nexu|nexos|az[\s-]?mu|azimute)\b[,:\s]*(.*)$/i);
    if (m) {
      return {
        wakeWord: m[1] || "NEXO",
        command: String(m[2] || "").trim(),
        direct: false
      };
    }
    if (isDirectAlexaCommand(tr)) {
      return {
        wakeWord: "DIRETO",
        command: tr,
        direct: true
      };
    }
    if (opts && opts.allowFollowUp && Date.now() < followUpWindowUntilMs && tr.length >= 2) {
      return {
        wakeWord: "FOLLOWUP",
        command: tr,
        direct: true,
        followUp: true
      };
    }
    return null;
  }

  async function syncWakeWordWatcher() {
    if (typeof global.document === "undefined") return;
    const chk = global.document.getElementById("azChkNexoWakeWord");
    if (chk) chk.checked = isWakeWordEnabled();
    if (!isWakeWordEnabled() || (global.navigator && global.navigator.webdriver)) {
      stopWakeWordWatcher();
      return;
    }
    const blk = isVoiceCaptureBlocked();
    if (isMutedNow() || blk.blocked || jarvisController._isSpeaking || voiceState === "speaking") {
      stopWakeWordWatcher();
      return;
    }
    if (wakeRecognizer || wakeNativeCleanup || activeRecognizer || holdMediaRecorder || wakeSyncPending || voiceState === "starting" || voiceState === "listening") return;
    wakeSyncPending = true;
    clearArmedRestart();
    setVoiceState("starting");
    try {
      const perm = await ensureMicrophoneAccess();
      if (!perm.granted) {
        lastPermissionError = "ERRO PERMISSAO MICROFONE";
        setVoiceState("idle", lastPermissionError);
        return;
      }
      lastPermissionError = "";
      if (!isWakeWordEnabled() || jarvisController._isSpeaking || isVoiceCaptureBlocked().blocked) {
        setVoiceState("idle");
        return;
      }

      const SR = global.SpeechRecognition || global.webkitSpeechRecognition;
      const nativePlug = getNativeSpeechPlugin();

      const startWebWake = function () {
        if (!SR || wakeRecognizer || activeRecognizer || isVoiceCaptureBlocked().blocked || jarvisController._isSpeaking) {
          setVoiceState("idle");
          return;
        }
        try {
          const rec = new SR();
          wakeRecognizer = rec;
          rec.lang = "pt-BR";
          rec.continuous = true;
          rec.interimResults = true;
          rec.onstart = function () {
            if (wakeRecognizer === rec) setVoiceState("listening");
          };
          rec.onresult = function (ev) {
            if (!ev || !ev.results) return;
            for (let i = ev.resultIndex || 0; i < ev.results.length; i++) {
              const res = ev.results[i];
              const tr = res && res[0] ? String(res[0].transcript || "").trim() : "";
              const sHandled = tr && global.AzSafety && typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function"
                ? global.AzSafety.handleVoiceTranscriptIfSafety(tr, { source: "voice" })
                : null;
              if (sHandled && sHandled.handled) {
                if (sHandled.kind === "emergency") stopWakeWordWatcher();
                break;
              }
              const hit = matchWakeWordCommand(tr, { allowFollowUp: Boolean(res.isFinal) });
              if (!hit || jarvisController._isSpeaking) continue;
              if (!res.isFinal && (!hit.command || hit.followUp)) continue;
              const now = Date.now();
              if (now - lastWakeTriggerAt < 2200) continue;
              lastWakeTriggerAt = now;
              stopWakeWordWatcher();
              setVoiceState("processing");
              armProcessingWatchdog();
              if (typeof global.dispatchEvent === "function") {
                global.dispatchEvent(new global.CustomEvent("az:nexo-wake-word", {
                  detail: { wakeWord: hit.wakeWord, command: hit.command, direct: Boolean(hit.direct) }
                }));
              }
              break;
            }
          };
          rec.onerror = function (ev) {
            const errCode = ev && ev.error ? String(ev.error) : "";
            if (wakeRecognizer === rec) wakeRecognizer = null;
            if (errCode === "not-allowed" || errCode === "service-not-allowed") {
              lastPermissionError = "ERRO PERMISSAO MICROFONE";
              setVoiceState("idle", lastPermissionError);
              return;
            }
            if (!jarvisController._isSpeaking) setVoiceState("idle");
          };
          rec.onend = function () {
            if (wakeRecognizer === rec) wakeRecognizer = null;
            if (!jarvisController._isSpeaking && voiceState !== "processing" && voiceState !== "speaking") {
              setVoiceState("idle");
            }
            scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
          };
          rec.start();
          setTimeout(function () {
            if (wakeRecognizer === rec && voiceState === "starting") setVoiceState("listening");
          }, 60);
        } catch (e) {
          wakeRecognizer = null;
          setVoiceState("idle");
          scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
        }
      };

      // Prioriza motor nativo Android offline (SpeechRecognizer / Capacitor) com fallback limpo para Web Speech API
      if (nativePlug) {
        let cleaned = false;
        let receivedSpeech = false;
        const listeners = [];
        const clearNativeWake = function () {
          if (cleaned) return;
          cleaned = true;
          listeners.forEach(function (l) { try { if (l && typeof l.remove === "function") l.remove(); } catch (_) {} });
          if (wakeNativeCleanup === clearNativeWake) wakeNativeCleanup = null;
          stopNativeSpeechSafe(true);
        };
        wakeNativeCleanup = clearNativeWake;
        if (typeof nativePlug.addListener === "function") {
          listeners.push(nativePlug.addListener("nativeSpeechResult", function (ev) {
            const tr = ev && ev.transcript ? String(ev.transcript).trim() : "";
            if (tr) receivedSpeech = true;
            const sHandled = tr && global.AzSafety && typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function"
              ? global.AzSafety.handleVoiceTranscriptIfSafety(tr, { source: "voice" })
              : null;
            if (sHandled && sHandled.handled) {
              if (sHandled.kind === "emergency") clearNativeWake();
              return;
            }
            const hit = matchWakeWordCommand(tr, { allowFollowUp: Boolean(ev.isFinal) });
            if (hit && !jarvisController._isSpeaking && (ev.isFinal || (hit.command && !hit.followUp))) {
              const now = Date.now();
              if (now - lastWakeTriggerAt < 2200) return;
              lastWakeTriggerAt = now;
              clearNativeWake();
              setVoiceState("processing");
              armProcessingWatchdog();
              if (typeof global.dispatchEvent === "function") {
                global.dispatchEvent(new global.CustomEvent("az:nexo-wake-word", {
                  detail: { wakeWord: hit.wakeWord, command: hit.command, direct: Boolean(hit.direct) }
                }));
              }
            }
          }));
          listeners.push(nativePlug.addListener("nativeSpeechState", function (ev) {
            if (!ev) return;
            if (ev.state === "ready" && !cleaned) {
              setVoiceState("listening");
              return;
            }
            if (ev.state === "end_of_speech") {
              return;
            }
            if (ev.state === "ended" || ev.state === "error") {
              const errCode = Number(ev.code || 0);
              clearNativeWake();
              if (ev.state === "error" && errCode === 9) {
                lastPermissionError = "ERRO PERMISSAO MICROFONE";
                setVoiceState("idle", lastPermissionError);
                return;
              }
              if (!jarvisController._isSpeaking && voiceState !== "processing") setVoiceState("idle");
              // Android SpeechRecognizer codes: 6=SPEECH_TIMEOUT, 7=NO_MATCH, 8=RECOGNIZER_BUSY
              // Sao silencios normais ou reconexao rapida da escuta continua nativa — rearmar nativo em vez de cair para WebSpeech
              if (ev.state === "error" && (errCode === 6 || errCode === 7 || errCode === 8)) {
                scheduleArmedRestart(errCode === 8 ? 450 : AUTO_RESTART_DELAY_MS);
                return;
              }
              if (ev.state === "error" && !receivedSpeech && errCode !== 0 && SR && isWakeWordEnabled() && !isVoiceCaptureBlocked().blocked) {
                startWebWake();
                return;
              }
              scheduleArmedRestart(AUTO_RESTART_DELAY_MS);
            }
          }));
        }
        const natRes = await nativePlug.startNativeSpeech({ partialResults: true, preferOffline: true });
        if (natRes && natRes.ok) {
          if (!cleaned) setVoiceState("listening");
          return;
        }
        clearNativeWake();
        setVoiceState("idle");
        if (SR) startWebWake();
        return;
      }

      if (SR) startWebWake();
      else setVoiceState("idle");
    } finally {
      wakeSyncPending = false;
    }
  }

  function setWakeWordEnabled(flag) {
    const on = Boolean(flag);
    try {
      if (global.localStorage) global.localStorage.setItem(WAKE_WORD_KEY, on ? "1" : "0");
    } catch (_) {}
    if (on && !(global.navigator && global.navigator.webdriver)) {
      ensureMicrophoneAccess().then(function (perm) {
        if (!perm.granted && typeof global.showToast === "function") {
          global.showToast(perm.reason || "Autorize o microfone para despertar por voz.");
        }
        syncWakeWordWatcher();
      }).catch(function () { syncWakeWordWatcher(); });
    } else {
      syncWakeWordWatcher();
    }
    return on;
  }

  function resetEndpointBackoffs() {
    Object.keys(endpointBackoffMap).forEach(function (k) { delete endpointBackoffMap[k]; });
    Object.keys(endpointHealthCache).forEach(function (k) { delete endpointHealthCache[k]; });
    lockedSessionVoice = null;
    pinnedNativeVoiceUri = "";
    localHealthCache = { checkedAt: 0, healthy: false };
  }

  global._azSyncStealthUi = syncStealthUi;
  global.AzVoiceJarvis = jarvisController;
  global.azSpeakTacticalText = speakReceivedTacticalText;
  global.AzVoiceTactical = {
    version: "3.2.0",
    speak: jarvisController.speak.bind(jarvisController),
    speakTts: speakReceivedTacticalText,
    speakDynamic: speakDynamic,
    warmUpVoiceEndpoint: warmUpVoiceEndpoint,
    normalizeDryTacticalCadence: normalizeDryTacticalCadence,
    dedupeSpokenSentences: dedupeSpokenSentences,
    resolveSessionVoiceEngine: function () { return resolveSessionVoiceEngine(loadCloneConfig()); },
    getPinnedNativeVoiceUri: function () { const v = selectPinnedNativePtVoice(); return v ? v.voiceURI : pinnedNativeVoiceUri; },
    computeDynamicSpeechBlockLimit: computeDynamicSpeechBlockLimit,
    buildSpeechBlocks: buildSpeechBlocks,
    getSpeechEngineMode: getSpeechEngineMode,
    getVoiceState: function () { return voiceState; },
    getVoiceHudStatus: function () { return voiceHudStatus; },
    setVoiceState: setVoiceState,
    getAutoRestartDelayMs: function () { return AUTO_RESTART_DELAY_MS; },
    pauseRecognitionForTts: pauseRecognitionForTts,
    resumeRecognitionAfterTts: resumeRecognitionAfterTts,
    completeVoiceTurn: completeVoiceTurn,
    matchWakeWordCommand: matchWakeWordCommand,
    isDirectAlexaCommand: isDirectAlexaCommand,
    isVoiceCaptureBlocked: isVoiceCaptureBlocked,
    ensureMicrophoneAccess: ensureMicrophoneAccess,
    releaseMicrophoneForPtt: releaseMicrophoneForPtt,
    refreshWakeWordState: syncWakeWordWatcher,
    stopListening: function () {
      stopAllRecognitionNow(true);
      if (!jarvisController._isSpeaking) setVoiceState("idle");
    },
    startListening: startListening,
    startAudioHoldCapture: startAudioHoldCapture,
    stopAudioHoldCapture: stopAudioHoldCapture,
    syncVoiceCloneUi: syncVoiceCloneUi,
    bindUi: bindUi,
    getCloneConfig: loadCloneConfig,
    setCloneConfig: saveCloneConfig,
    saveVoiceSampleFile: saveVoiceSampleFile,
    getSavedVoiceSample: getSavedVoiceSample,
    clearVoiceProfile: clearVoiceProfile,
    stop: jarvisController.stop.bind(jarvisController),
    stopSpeech: jarvisController.stop.bind(jarvisController),
    setRadioActive: jarvisController.setRadioActive.bind(jarvisController),
    syncRadioMuteState: jarvisController.setRadioActive.bind(jarvisController),
    isWakeWordEnabled: isWakeWordEnabled,
    setWakeWordEnabled: setWakeWordEnabled,
    resetEndpointBackoffs: resetEndpointBackoffs,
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
