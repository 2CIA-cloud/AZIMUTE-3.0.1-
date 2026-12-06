/* AZIMUTE — www/js/modules/nexo/nexo-ai-provider.js
 * Conector direto (API no dispositivo, zero servidor intermediario) para:
 * - Cérebro IA: Google Gemini (AI Studio), OpenAI (ChatGPT), Groq ou Modo Offline AZIMUTE.
 * - Voz Neural Real: ElevenLabs (clona seu MP3 de ~21s via /v1/voices/add) ou OpenAI Neural TTS (onyx/echo/ash/nova).
 */
(function (global) {
  "use strict";

  const AI_CFG_KEY = "az_nexo_ai_config_v1";
  const GEMINI_CACHE_MODEL_KEY = "az_nexo_gemini_model_v1";
  const GEMINI_429_COOLDOWN_MS = 60000;
  const GEMINI_404_COOLDOWN_MS = 300000;
  const GEMINI_TTS_COOLDOWN_MS = 45000;
  const GEMINI_DEFAULT_MODELS = [
    "gemini-flash-lite-latest",
    "gemini-3.5-flash-lite",
    "gemini-2.5-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-2.0-flash-lite",
    "gemini-flash-latest",
    "gemini-3.8-flash"
  ];
  let cachedGeminiModel = "";
  let geminiCooldownUntil = Object.create(null);
  let geminiTtsCooldownUntil = 0;

  function isGeminiModelInCooldown(model, nowMs) {
    const key = String(model || "").trim();
    if (!key) return false;
    const until = geminiCooldownUntil[key] || 0;
    if (!until) return false;
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    if (now >= until) {
      delete geminiCooldownUntil[key];
      return false;
    }
    return true;
  }

  function markGeminiModelCooldown(model, durationMs) {
    const key = String(model || "").trim();
    if (!key) return;
    geminiCooldownUntil[key] = Date.now() + (durationMs || GEMINI_429_COOLDOWN_MS);
  }

  function resetModelCooldowns() {
    geminiCooldownUntil = Object.create(null);
  }

  function getModelCooldownRemainingMs(model, nowMs) {
    const key = String(model || "").trim();
    if (!key) return 0;
    const until = geminiCooldownUntil[key] || 0;
    const now = typeof nowMs === "number" ? nowMs : Date.now();
    return until > now ? (until - now) : 0;
  }

  function requiresExternalWebSearch(prompt, internalRagContext) {
    const raw = String(prompt || "").trim();
    if (!raw) return false;
    if (global.AzCatalog) {
      if (typeof global.AzCatalog.isAphProtocolQuery === "function" && global.AzCatalog.isAphProtocolQuery(raw)) return false;
      if (typeof global.AzCatalog.isScopeOrIdentityQuery === "function" && global.AzCatalog.isScopeOrIdentityQuery(raw)) return false;
    }
    const q = raw.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const hasStrongExternal = /\b(placar|jogo|partida|campeonato|rodada|classificacao|brasileirao|libertadores|copa|atletico|cruzeiro|futebol|evento|show|festival|manifestacao|noticias?|manchete|jornal|previsao|clima|chuva|temperatura|transito|engarrafamento|congestionamento|interditad[oa]|interdicao|cotacao|dolar|euro|bitcoin|ibovespa|selic|tempo real|pesquis[ae]\s+na\s+web|busca\s+na\s+web|google)\b/.test(q);
    if (hasStrongExternal) return true;
    if (String(internalRagContext || "").trim()) return false;
    const hasInternalEntity = /\b(m3e|mavic|drone|rpas|codigo q|qap|qrv|qsl|qth|odilon|joao xxiii|riquinho|hospital|batalhao|cia|bpm|estadio|mineirao|azimute|deslocamento|aph|torniquete|radio)\b/.test(q);
    if (hasInternalEntity) return false;
    return /\b(hoje|agora|ontem|amanha|atual|atualizado|feriado)\b/.test(q);
  }

  function loadCachedGeminiModel() {
    if (cachedGeminiModel) return cachedGeminiModel;
    try {
      const m = global.localStorage && global.localStorage.getItem(GEMINI_CACHE_MODEL_KEY);
      if (m) {
        cachedGeminiModel = String(m).trim();
        return cachedGeminiModel;
      }
    } catch (_) {}
    return "";
  }

  function saveCachedGeminiModel(model) {
    cachedGeminiModel = String(model || "").trim();
    try {
      if (global.localStorage) {
        if (cachedGeminiModel) global.localStorage.setItem(GEMINI_CACHE_MODEL_KEY, cachedGeminiModel);
        else global.localStorage.removeItem(GEMINI_CACHE_MODEL_KEY);
      }
    } catch (_) {}
  }

  function loadConfig() {
    const def = {
      provider: "auto",
      geminiKey: "",
      openaiKey: "",
      groqKey: "",
      elevenKey: "",
      elevenVoiceId: "",
      elevenVoiceName: "",
      elevenError: "",
      openaiTtsVoice: "onyx"
    };
    try {
      const raw = global.localStorage && global.localStorage.getItem(AI_CFG_KEY);
      if (raw) return Object.assign(def, JSON.parse(raw) || {});
    } catch (_) {}
    return def;
  }

  function cleanApiKey(raw, field) {
    let s = String(raw || "")
      .replace(/[\u200B-\u200D\uFEFF\r\n\t]+/g, " ")
      .replace(/^["'`<\[\(\s]+|["'`>\]\)\s]+$/g, "")
      .trim();
    if (!s) return "";
    if (field === "geminiKey") {
      const mG = s.match(/(?:AQ\.[A-Za-z0-9._-]+|AIza[0-9A-Za-z_-]{12,})/);
      if (mG) return mG[0];
    } else if (field === "openaiKey" || field === "elevenKey") {
      const mS = s.match(/sk[-_][A-Za-z0-9_-]{12,}/);
      if (mS) return mS[0];
    } else if (field === "groqKey") {
      const mQ = s.match(/gsk_[A-Za-z0-9_-]{12,}/);
      if (mQ) return mQ[0];
    }
    if (/\s/.test(s)) s = s.replace(/\s+/g, "");
    return s;
  }

  function detectProviderFromSingleKey(rawKey) {
    const clean = String(rawKey || "").trim();
    if (!clean) return "offline";
    if (/^gsk_/i.test(clean)) return "groq";
    if (/^sk[-_]/i.test(clean)) return "openai";
    return "gemini";
  }

  function saveConfig(patch) {
    const cur = loadConfig();
    const p = patch || {};
    const next = Object.assign({}, cur, p);
    ["geminiKey", "openaiKey", "groqKey", "elevenKey", "elevenVoiceId"].forEach(function (k) {
      if (typeof next[k] === "string") next[k] = cleanApiKey(next[k], k);
    });
    if (p.provider === undefined && (next.geminiKey || next.openaiKey || next.groqKey) && next.provider === "offline") {
      next.provider = "auto";
    }
    if (patch && typeof patch.geminiKey === "string" && next.geminiKey !== cur.geminiKey) {
      saveCachedGeminiModel("");
      resetModelCooldowns();
    }
    if (patch && typeof patch.elevenKey === "string" && patch.elevenKey !== cur.elevenKey) {
      if (!patch.elevenVoiceId) next.elevenVoiceId = "";
      if (typeof patch.elevenError !== "string") next.elevenError = "";
    }
    geminiCooldownUntil = Object.create(null);
    geminiTtsCooldownUntil = 0;
    try {
      if (global.localStorage) global.localStorage.setItem(AI_CFG_KEY, JSON.stringify(next));
    } catch (_) {}
    return next;
  }

  function applySingleKey(rawKey) {
    const raw = String(rawKey || "").replace(/[\r\n\t]+/g, " ").trim();
    if (!raw) {
      return saveConfig({ provider: "offline", geminiKey: "", openaiKey: "", groqKey: "" });
    }
    const detected = detectProviderFromSingleKey(raw);
    const cleaned = cleanApiKey(raw, detected === "groq" ? "groqKey" : (detected === "openai" ? "openaiKey" : "geminiKey"));
    if (detected === "groq") {
      return saveConfig({ provider: "auto", geminiKey: "", openaiKey: "", groqKey: cleaned });
    }
    if (detected === "openai") {
      return saveConfig({ provider: "auto", geminiKey: "", openaiKey: cleaned, groqKey: "" });
    }
    return saveConfig({ provider: "auto", geminiKey: cleaned, openaiKey: "", groqKey: "" });
  }

  function isOnline() {
    return typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;
  }

  async function fetchWithTimeout(url, opts, timeoutMs) {
    if (typeof global.fetch !== "function") throw new Error("fetch_unavailable");
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const ms = Number.isFinite(Number(timeoutMs)) ? Math.max(500, Number(timeoutMs)) : 14000;
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, ms) : null;
    try {
      const fetchOpts = Object.assign({}, opts || {}, ctrl ? { signal: ctrl.signal } : {});
      return await global.fetch(url, fetchOpts);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function getActiveBrainProvider(cfgInput) {
    const cfg = cfgInput || loadConfig();
    if (cfg.provider === "offline") return "offline";
    if (cfg.provider === "gemini" && cfg.geminiKey) return "gemini";
    if (cfg.provider === "openai" && cfg.openaiKey) return "openai";
    if (cfg.provider === "groq" && cfg.groqKey) return "groq";
    if (cfg.geminiKey) return "gemini";
    if (cfg.openaiKey) return "openai";
    if (cfg.groqKey) return "groq";
    return "offline";
  }

  function getActiveVoiceProvider(cfgInput) {
    const cfg = cfgInput || loadConfig();
    if (cfg.elevenKey && cfg.elevenVoiceId) return "elevenlabs";
    if (cfg.openaiKey) return "openai_tts";
    if (cfg.geminiKey) return "gemini_tts";
    return "local";
  }

  function arrayBufferToBase64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return typeof global.btoa === "function" ? global.btoa(bin) : "";
  }

  function dataUrlToBlob(dataUrl) {
    const raw = String(dataUrl || "");
    const idx = raw.indexOf(",");
    if (idx === -1) return null;
    const hdr = raw.slice(0, idx);
    const mimeMatch = hdr.match(/data:([^;]+)/i);
    const mime = mimeMatch ? mimeMatch[1] : "audio/mpeg";
    const bin = typeof global.atob === "function" ? global.atob(raw.slice(idx + 1)) : "";
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function base64ToUint8Array(b64) {
    const clean = String(b64 || "").replace(/\s+/g, "");
    const bin = typeof global.atob === "function" ? global.atob(clean) : "";
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function trimPcm16Silence(rawBytes, sampleRate, numChannels) {
    const frameBytes = Math.max(2, numChannels * 2);
    const totalFrames = Math.floor(rawBytes.length / frameBytes);
    if (totalFrames < 16) return rawBytes;
    const dv = new DataView(rawBytes.buffer, rawBytes.byteOffset, totalFrames * frameBytes);
    const threshold = 280; // ~ -41dBFS
    let firstActive = 0;
    let lastActive = totalFrames - 1;
    for (let f = 0; f < totalFrames; f++) {
      let peak = 0;
      for (let c = 0; c < numChannels; c++) {
        const val = Math.abs(dv.getInt16((f * numChannels + c) * 2, true));
        if (val > peak) peak = val;
      }
      if (peak > threshold) { firstActive = f; break; }
    }
    for (let f = totalFrames - 1; f >= firstActive; f--) {
      let peak = 0;
      for (let c = 0; c < numChannels; c++) {
        const val = Math.abs(dv.getInt16((f * numChannels + c) * 2, true));
        if (val > peak) peak = val;
      }
      if (peak > threshold) { lastActive = f; break; }
    }
    const padFrames = Math.round(sampleRate * 0.035);
    const startF = Math.max(0, firstActive - padFrames);
    const endF = Math.min(totalFrames, lastActive + padFrames + 1);
    if (endF <= startF) return rawBytes;
    return rawBytes.subarray(startF * frameBytes, endF * frameBytes);
  }

  function inlineAudioToPlayableBlob(base64Data, mimeType) {
    const rawBytes = base64ToUint8Array(base64Data);
    if (!rawBytes.length) return null;
    const mimeLower = String(mimeType || "audio/wav").toLowerCase();
    // Se ja contiver cabecalho RIFF/ID3/Ogg ou MP3/OGG/AAC, encapsula direto
    const hasRiffHeader = rawBytes.length >= 12 &&
      rawBytes[0] === 0x52 && rawBytes[1] === 0x49 && rawBytes[2] === 0x46 && rawBytes[3] === 0x46;
    if (hasRiffHeader || /mpeg|mp3|ogg|opus|webm|aac|flac/.test(mimeLower)) {
      return new Blob([rawBytes], { type: mimeLower || "audio/wav" });
    }
    // Gemini TTS retorna audio/L16;codec=pcm;rate=24000 sem cabecalho WAV: aparar silêncio de borda evita pausas nos pontos
    const rateMatch = mimeLower.match(/rate=(\d+)/);
    const chMatch = mimeLower.match(/channels=(\d+)/);
    const sampleRate = rateMatch ? Math.max(8000, parseInt(rateMatch[1], 10)) : 24000;
    const numChannels = chMatch ? Math.max(1, parseInt(chMatch[1], 10)) : 1;
    const trimmedPcm = trimPcm16Silence(rawBytes, sampleRate, numChannels);
    const wavBuf = new ArrayBuffer(44 + trimmedPcm.length);
    const dv = new DataView(wavBuf);
    const writeStr = function (off, str) {
      for (let i = 0; i < str.length; i++) dv.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, "RIFF");
    dv.setUint32(4, 36 + trimmedPcm.length, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    dv.setUint32(16, 16, true);
    dv.setUint16(20, 1, true);
    dv.setUint16(22, numChannels, true);
    dv.setUint32(24, sampleRate, true);
    dv.setUint32(28, sampleRate * numChannels * 2, true);
    dv.setUint16(32, numChannels * 2, true);
    dv.setUint16(34, 16, true);
    writeStr(36, "data");
    dv.setUint32(40, trimmedPcm.length, true);
    new Uint8Array(wavBuf, 44).set(trimmedPcm);
    return new Blob([wavBuf], { type: "audio/wav" });
  }

  async function cloneVoiceInElevenLabs(sampleDataUrl, sampleName) {
    const cfg = loadConfig();
    if (!cfg.elevenKey) {
      return { ok: false, error: "Informe sua chave ElevenLabs primeiro para clonar a voz na nuvem." };
    }
    if (!isOnline() || typeof global.fetch !== "function" || typeof global.FormData === "undefined") {
      return { ok: false, error: "Sem internet para enviar amostra para clonagem." };
    }
    const blob = dataUrlToBlob(sampleDataUrl);
    if (!blob) return { ok: false, error: "Arquivo de audio invalido." };

    const fd = new global.FormData();
    const label = "AZIMUTE NEXO (" + (sampleName || "voz_21s") + ")";
    fd.append("name", label.slice(0, 48));
    fd.append("description", "Voz operacional clonada pelo AZIMUTE NEXO.");
    fd.append("files", blob, sampleName || "voz_base.mp3");

    try {
      const resp = await fetchWithTimeout("https://api.elevenlabs.io/v1/voices/add", {
        method: "POST",
        headers: { "xi-api-key": cfg.elevenKey },
        body: fd
      }, 15000);
      const data = await resp.json().catch(function () { return {}; });
      if (!resp.ok || !data.voice_id) {
        const rawErr = (data && data.detail && (data.detail.message || data.detail)) || ("HTTP " + resp.status);
        const friendlyErr = /instant_voice_cloning|subscription|upgrade|payment/i.test(String(rawErr))
          ? "Plano gratuito da ElevenLabs nao inclui clonagem de voz (" + rawErr + ")."
          : String(rawErr);
        saveConfig({ elevenError: friendlyErr });
        return { ok: false, error: "Falha ao clonar na ElevenLabs: " + friendlyErr };
      }
      saveConfig({ elevenVoiceId: data.voice_id, elevenVoiceName: sampleName || "Voz Clonada", elevenError: "" });
      return { ok: true, voiceId: data.voice_id };
    } catch (e) {
      const netErr = (e && e.message) || "Erro de rede ElevenLabs.";
      saveConfig({ elevenError: netErr });
      return { ok: false, error: netErr };
    }
  }

  async function synthesizeNeuralSentenceBlobUrl(sentence, voiceCfg) {
    const cfg = loadConfig();
    if (!isOnline() || typeof global.fetch !== "function") return null;

    if (cfg.elevenKey && cfg.elevenVoiceId) {
      const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
      const t = ctrl ? setTimeout(function () { ctrl.abort(); }, 7500) : null;
      try {
        const resp = await global.fetch("https://api.elevenlabs.io/v1/text-to-speech/" + encodeURIComponent(cfg.elevenVoiceId), {
          method: "POST",
          signal: ctrl ? ctrl.signal : undefined,
          headers: {
            "Content-Type": "application/json",
            "Accept": "audio/mpeg",
            "xi-api-key": cfg.elevenKey
          },
          body: JSON.stringify({
            text: sentence,
            model_id: "eleven_multilingual_v2",
            voice_settings: { stability: 0.88, similarity_boost: 0.80, style: 0.0, use_speaker_boost: false }
          })
        });
        if (t) clearTimeout(t);
        if (resp && resp.ok) {
          const blob = await resp.blob();
          if (blob && blob.size > 256) return { url: URL.createObjectURL(blob), blob: blob, engine: "elevenlabs" };
        }
      } catch (_) {
        if (t) clearTimeout(t);
      }
    }

    if (cfg.openaiKey) {
      const ctrl2 = typeof global.AbortController === "function" ? new global.AbortController() : null;
      const t2 = ctrl2 ? setTimeout(function () { ctrl2.abort(); }, 7500) : null;
      try {
        const resp = await global.fetch("https://api.openai.com/v1/audio/speech", {
          method: "POST",
          signal: ctrl2 ? ctrl2.signal : undefined,
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + cfg.openaiKey
          },
          body: JSON.stringify({
            model: "tts-1",
            voice: (voiceCfg && voiceCfg.openaiTtsVoice) || cfg.openaiTtsVoice || "onyx",
            input: sentence,
            response_format: "mp3",
            speed: Number(voiceCfg && voiceCfg.rate) || 1.0
          })
        });
        if (t2) clearTimeout(t2);
        if (resp && resp.ok) {
          const blob = await resp.blob();
          if (blob && blob.size > 256) return { url: URL.createObjectURL(blob), blob: blob, engine: "openai_tts" };
        }
      } catch (_) {
        if (t2) clearTimeout(t2);
      }
    }

    if (cfg.geminiKey && Date.now() >= geminiTtsCooldownUntil) {
      const ttsModels = ["gemini-2.5-flash-preview-tts"];
      const dryText = String(sentence || "").replace(/!+/g, ".").replace(/\.{2,}/g, ".").trim();
      for (let ti = 0; ti < ttsModels.length; ti++) {
        const ctrl3 = typeof global.AbortController === "function" ? new global.AbortController() : null;
        const t3 = ctrl3 ? setTimeout(function () { ctrl3.abort(); }, 8000) : null;
        try {
          const resp = await global.fetch("https://generativelanguage.googleapis.com/v1beta/models/" + ttsModels[ti] + ":generateContent", {
            method: "POST",
            signal: ctrl3 ? ctrl3.signal : undefined,
            headers: {
              "Content-Type": "application/json",
              "x-goog-api-key": cfg.geminiKey
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: dryText }] }],
              generationConfig: {
                responseModalities: ["AUDIO"],
                speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: "Orus" }
                  }
                }
              }
            })
          });
          if (t3) clearTimeout(t3);
          if (resp && resp.ok) {
            const j = await resp.json().catch(function () { return {}; });
            const inl = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts && j.candidates[0].content.parts[0] && j.candidates[0].content.parts[0].inlineData;
            if (inl && inl.data) {
              const blob = inlineAudioToPlayableBlob(inl.data, inl.mimeType || "audio/wav");
              if (blob && blob.size > 256) {
                geminiTtsCooldownUntil = 0;
                return { url: URL.createObjectURL(blob), blob: blob, engine: "gemini_tts" };
              }
            }
          } else if (resp && (resp.status === 404 || resp.status === 429 || resp.status >= 500)) {
            geminiTtsCooldownUntil = Date.now() + GEMINI_TTS_COOLDOWN_MS;
          }
        } catch (_) {
          if (t3) clearTimeout(t3);
          geminiTtsCooldownUntil = Date.now() + 20000;
        }
      }
    }

    return null;
  }

  function parseActionsFromReply(rawText) {
    const actions = [];
    const tagRe = /\[AZ_ACTION:([a-z0-9_]+)(?::([^\]]+))?\]/gi;
    let clean = String(rawText || "");
    let m;
    while ((m = tagRe.exec(clean)) !== null) {
      const id = String(m[1] || "").toLowerCase();
      const arg = m[2] ? String(m[2]).trim() : "";
      if (id === "deslocamento" && arg) {
        actions.push({ label: "Planejar Rota -> " + arg, toolId: "deslocamento", arg: arg });
      } else if (id === "rota_hospital" || id === "hospital") {
        actions.push({
          label: "Tracando Rota Hospital",
          toolId: "saude",
          run: function () { if (typeof global.azOpenHospitalQuickRoute === "function") global.azOpenHospitalQuickRoute("nexo_ai"); }
        });
      } else if (id === "estadios") {
        actions.push({ label: "Abrir Estadios", toolId: "estadios" });
      } else if (id === "gps" || id === "mapa") {
        actions.push({ label: "Abrir Mapa", toolId: "gps" });
      } else if (id === "saude" || id === "aph") {
        actions.push({ label: "Abrir APH / Protocolos", toolId: "saude" });
      } else if (id === "rpas" || id === "drone") {
        actions.push({ label: "Abrir Drones / RPAS", toolId: "rpas" });
      } else if (id === "regioes" || id === "unidades") {
        actions.push({ label: "Abrir Unidades", toolId: "regioes" });
      } else if (id === "lock_qth") {
        actions.push({ label: "QTH Tela Bloqueada", toolId: "lock_qth" });
      } else if (id === "configuracoes" || id === "ajustes") {
        actions.push({ label: "Abrir Ajustes", toolId: "configuracoes" });
      } else if (id === "nav_google_maps" || id === "nav_waze" || id === "nav_mapa" || id === "nav_azimute") {
        const appLabel = id === "nav_google_maps" ? "Google Maps" : (id === "nav_waze" ? "Waze" : (id === "nav_mapa" ? "Mapa" : "AZIMUTE"));
        actions.push({ label: appLabel, actionId: id, arg: arg });
      } else if (id === "prepare_mission_offline") {
        actions.push({ label: "Preparar Missao Offline", actionId: id, arg: arg });
      } else if (id === "nexo_web") {
        actions.push({ label: "Abrir NEXO WEB", actionId: "nexo_web", arg: arg });
      } else if (id === "radio_conv") {
        actions.push({ label: "Conversor de Radio", toolId: "radio", actionId: "radio_conv", arg: arg });
      }
    }
    clean = clean.replace(tagRe, "").replace(/\n{3,}/g, "\n\n").trim();
    return { cleanText: clean, actions: actions };
  }

  function formatExactNowLabel() {
    try {
      const now = new Date();
      return now.toLocaleString("pt-BR", {
        weekday: "long",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      });
    } catch (_) {
      return new Date().toISOString();
    }
  }

  function buildSystemPrompt(context, missionDossier, opts) {
    const ctx = context || {};
    const hideTel = Boolean(opts && opts.hideTelemetry);
    const catalogStr = (global.AzCatalog && typeof global.AzCatalog.getCatalog === "function")
      ? global.AzCatalog.getCatalog().map(function (t) { return "- " + t.id + ": " + t.name + " (" + t.location + ")"; }).join("\n")
      : "";
    const parts = [
      "Voce e o NEXO, copiloto operacional autonomo do sistema AZIMUTE.",
      "DATA/HORA LOCAL REAL ATUAL: " + formatExactNowLabel() + ".",
      "REGRAS OBRIGATORIAS DE CONDUTA:",
      "- Execucao direta desde a primeira palavra: PROIBIDO usar saudacoes ('Bom dia', 'Boa tarde', 'Boa noite'), PROIBIDO chamar de 'senhor' ou 'operador', e PROIBIDO usar frases protelatorias como 'Permita-me...', 'Sugiro que...', 'Deseja que eu...', 'Como posso ajudar?' ou pedir permissao.",
      "- Nunca encaminhe o usuario para abrir abas passivamente se puder entregar a resposta ou acionar o modulo via [AZ_ACTION:...].",
      "- Texto limpo em portugues brasileiro (2 a 4 frases diretas, exceto se detalhamento for pedido), sem repetir frases, bem pontuado para leitura rapida em voz natural, SEM emojis, SEM asteriscos/markdown excessivos.",
      "- REGRA CRITICA APH (M.A.R.C.H.): Responda consultas de APH/M.A.R.C.H./primeiros socorros EXCLUSIVAMENTE com os dados validados do modulo APH carregado no AZIMUTE; PROIBIDO inventar manobras, dosagens de medicamentos ou atribuir gestao de protocolo a hospital do GPS (como Odilon Behrens). Se o dado nao existir na base carregada, responda exatamente: 'Dado não consta no protocolo APH carregado no AZIMUTE.'",
      "- REGRA DO DRONE / RPAS: A aeronave oficial do AZIMUTE e exclusivamente o DJI Mavic 3 Enterprise (M3E, Prefixo PP-373745025, S/N 1581F5FHD233T00DH581). NUNCA diga 'Matrice 3E'.",
      "- Para fatos atuais, precos, clima, eventos ou noticias, use os resultados da busca na web (Google Search Grounding / Dossie) com datas reais; se algo nao constar em fontes verificadas, diga exatamente o que falta em vez de inventar.",
      "Contexto atual do operador:",
      hideTel ? "- Telemetria dinamica omitida para consulta fechada de protocolo/escopo." : ("- QTH / Localizacao: " + (ctx.street || "--") + " | Rede: " + (ctx.area || "--")),
      hideTel ? "- Nao tratar hospitais locais de GPS como funcao fixa do sistema ou protocolo." : ("- Hospital de referencia local: " + (ctx.hospital || "--")),
      "- Status de conexao: " + (isOnline() ? "Online (com busca web)" : "Offline")
    ];
    if (missionDossier) {
      parts.push("DOSSIE INTERNO RAG / PESQUISA WEB (use estes dados verificados sem inventar numeros):");
      parts.push(String(missionDossier));
    }
    parts.push("Modulos do AZIMUTE:\n" + catalogStr);
    parts.push("Tags de acao opcionais no fim da resposta (somente quando acionando ferramenta): [AZ_ACTION:gps], [AZ_ACTION:estadios], [AZ_ACTION:rota_hospital], [AZ_ACTION:saude], [AZ_ACTION:rpas], [AZ_ACTION:regioes], [AZ_ACTION:lock_qth], [AZ_ACTION:configuracoes], [AZ_ACTION:deslocamento:NomeDaCidade], [AZ_ACTION:nav_google_maps], [AZ_ACTION:nav_waze], [AZ_ACTION:nav_mapa], [AZ_ACTION:nav_azimute], [AZ_ACTION:prepare_mission_offline], [AZ_ACTION:nexo_web], [AZ_ACTION:radio_conv].");
    return parts.join("\n");
  }

  async function transcribeAudioViaWhisper(audioBlob, endpoint, key, model) {
    if (!audioBlob || typeof global.fetch !== "function" || typeof global.FormData === "undefined") return "";
    const fd = new global.FormData();
    fd.append("file", audioBlob, "comando.webm");
    fd.append("model", model);
    fd.append("language", "pt");
    try {
      const resp = await fetchWithTimeout(endpoint, {
        method: "POST",
        headers: { "Authorization": "Bearer " + key },
        body: fd
      }, 15000);
      if (!resp || !resp.ok) return "";
      const j = await resp.json().catch(function () { return {}; });
      return String(j.text || "").trim();
    } catch (_) {
      return "";
    }
  }

  function provLabel(prov) {
    if (prov === "gemini") return "Gemini";
    if (prov === "openai") return "ChatGPT";
    if (prov === "groq") return "Groq";
    return prov;
  }

  function formatGeminiLabel(model) {
    const m = String(model || "");
    if (m === "gemini-flash-lite-latest") return "Gemini Flash Lite";
    if (m === "gemini-flash-latest") return "Gemini Flash";
    const numMatch = m.match(/gemini-(\d+(?:\.\d+)?)/i);
    if (numMatch) return "Gemini " + numMatch[1] + (/lite/i.test(m) ? " Lite" : "");
    return "Gemini";
  }

  function isExplicitGeminiKeyOrAccountError(msg) {
    return /API_KEY_INVALID|API key not valid|API_KEY_HTTP_REFERRER_BLOCKED|API_KEY_ANDROID_APP_BLOCKED|API_KEY_IOS_APP_BLOCKED|API_KEY_SERVICE_BLOCKED|SERVICE_DISABLED|PERMISSION_DENIED|User location is not supported|billing/i.test(String(msg || ""));
  }

  function translateProviderError(prov, status, rawMsg, keyVal) {
    const msg = String(rawMsg || "").trim();
    if (prov === "gemini") {
      if (/API_KEY_HTTP_REFERRER_BLOCKED|Requests from referer/i.test(msg)) {
        return "Chave Gemini bloqueada por restricao de site/HTTP Referer no Google Cloud (app usa https://localhost). Libere as restricoes da chave ou crie uma chave sem restricao em aistudio.google.com/apikey.";
      }
      if (/API_KEY_ANDROID_APP_BLOCKED|Requests from this Android client/i.test(msg)) {
        return "Chave Gemini com restricao de pacote Android bloqueando chamadas WebView. Remova a restricao Android ou gere uma chave AI Studio em aistudio.google.com/apikey.";
      }
      if (/API_KEY_SERVICE_BLOCKED|SERVICE_DISABLED|Generative Language API has not been used/i.test(msg)) {
        return "Generative Language API desativada nesse projeto Google Cloud (" + msg + "). Ative a API no Cloud Console ou crie chave gratis no Google AI Studio.";
      }
      if (/User location is not supported/i.test(msg)) {
        return "Regiao/rede bloqueada para esta API Gemini (" + msg + ").";
      }
      if (status === 404 || /is no longer available|NOT_FOUND/i.test(msg)) {
        return "Modelo Gemini indisponivel nesta conta (" + (msg || "HTTP 404") + ").";
      }
      if (status === 503 || /high demand|UNAVAILABLE/i.test(msg)) {
        return "Servidores Gemini temporariamente congestionados (HTTP 503). Tente novamente em instantes.";
      }
      if (status === 400 || /API_KEY_INVALID|API key not valid/i.test(msg)) {
        const isAq = /^AQ\./.test(String(keyVal || ""));
        const prefixOk = /^AQ\.|^AIza/.test(String(keyVal || ""));
        if (!prefixOk) {
          return "Chave Gemini invalida — confira se colou a chave completa (comeca com AIza ou AQ.), e nao o nome do projeto.";
        }
        return isAq
          ? "Chave Google recusada (" + (msg || "HTTP 400") + "). Para uso direto no app, prefira uma chave AIza gerada em aistudio.google.com/apikey."
          : "Chave Gemini recusada pelo Google (" + (msg || "HTTP 400") + "). Confira se copiou inteira sem restricoes em aistudio.google.com/apikey.";
      }
      if (status === 403) return "Chave Gemini sem permissao (" + (msg || "HTTP 403") + ").";
      if (status === 429) return "Limite gratuito do Gemini atingido agora (HTTP 429).";
    }
    if (prov === "openai") {
      if (/insufficient_quota|exceeded your current quota|billing/i.test(msg)) {
        return "Sem credito na API OpenAI (a assinatura ChatGPT Plus nao inclui uso da API; use a chave gratis do Google Gemini ou Groq).";
      }
      if (status === 401 || /incorrect api key|invalid_api_key/i.test(msg)) {
        return "Chave OpenAI invalida (HTTP 401).";
      }
    }
    if (prov === "groq") {
      if (status === 401 || /invalid_api_key/i.test(msg)) return "Chave Groq invalida (HTTP 401).";
    }
    return msg || ("HTTP " + status);
  }

  async function discoverGeminiModels(geminiKey) {
    if (!geminiKey || typeof global.fetch !== "function") return [];
    const parseModels = function (data) {
      const list = Array.isArray(data && data.models) ? data.models : [];
      return list
        .filter(function (m) {
          const methods = Array.isArray(m.supportedGenerationMethods) ? m.supportedGenerationMethods : [];
          if (methods.indexOf("generateContent") === -1) return false;
          const id = String(m.name || "").replace(/^models\//, "");
          return /gemini/i.test(id) && !/image|tts|banana|robotics|computer-use|deep-research|antigravity|transcribe|lyria|2\.5-pro|pro-latest|pro-preview/i.test(id);
        })
        .map(function (m) { return String(m.name || "").replace(/^models\//, ""); })
        .sort(function (a, b) {
          const score = function (x) {
            if (/2\.5-flash-lite/i.test(x)) return 0;
            if (/2\.5-flash/i.test(x)) return 1;
            if (/2\.0-flash-lite/i.test(x)) return 2;
            if (/2\.0-flash/i.test(x)) return 3;
            if (/flash/i.test(x)) return 4;
            return 5;
          };
          return score(a) - score(b);
        });
    };
    try {
      let resp = await fetchWithTimeout("https://generativelanguage.googleapis.com/v1beta/models?pageSize=80", {
        method: "GET",
        headers: { "x-goog-api-key": geminiKey }
      }, 7000);
      if ((!resp || !resp.ok) && /^AIza/i.test(geminiKey)) {
        resp = await fetchWithTimeout("https://generativelanguage.googleapis.com/v1beta/models?pageSize=80&key=" + encodeURIComponent(geminiKey), {
          method: "GET"
        }, 7000);
      }
      if (!resp || !resp.ok) return [];
      const data = await resp.json().catch(function () { return {}; });
      return parseModels(data);
    } catch (_) {
      if (/^AIza/i.test(geminiKey)) {
        try {
          const r2 = await fetchWithTimeout("https://generativelanguage.googleapis.com/v1beta/models?pageSize=80&key=" + encodeURIComponent(geminiKey), {
            method: "GET"
          }, 7000);
          if (r2 && r2.ok) {
            const d2 = await r2.json().catch(function () { return {}; });
            return parseModels(d2);
          }
        } catch (_) {}
      }
      return [];
    }
  }

  async function trySingleGeminiModel(model, cfg, sysPrompt, contents, genConfig, opts) {
    const baseUrl = "https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(model) + ":generateContent";
    const useQueryAuth = Boolean(opts && opts.useQueryAuth);
    const url = useQueryAuth ? (baseUrl + "?key=" + encodeURIComponent(cfg.geminiKey)) : baseUrl;
    const useSearch = Boolean(opts && opts.enableTools) && !(opts && opts.disableTools);
    const disableThinking = Boolean(opts && opts.disableThinking);
    const effGen = Object.assign({ temperature: 0.35, maxOutputTokens: 460 }, genConfig || {});
    if (!disableThinking && !effGen.thinkingConfig && /gemini-(?:2\.5|3)/i.test(String(model || ""))) {
      effGen.thinkingConfig = { thinkingBudget: 0 };
    }
    const bodyObj = {
      systemInstruction: { parts: [{ text: sysPrompt }] },
      contents: contents,
      generationConfig: effGen
    };
    if (useSearch) {
      bodyObj.tools = [{ google_search: {} }];
    }
    const reqHeaders = useQueryAuth
      ? { "Content-Type": "application/json" }
      : { "Content-Type": "application/json", "x-goog-api-key": cfg.geminiKey };
    try {
      const resp = await fetchWithTimeout(url, {
        method: "POST",
        headers: reqHeaders,
        body: JSON.stringify(bodyObj)
      }, 9500);
      const data = await resp.json().catch(function () { return {}; });
      if (!resp.ok) {
        const rawMsg = (data && data.error && data.error.message) || ("HTTP " + resp.status);
        // Retry without thinkingConfig if a preview/older endpoint rejects the field
        if (!disableThinking && resp.status === 400 && /thinking|budget/i.test(String(rawMsg))) {
          const cleanGen = Object.assign({}, effGen);
          delete cleanGen.thinkingConfig;
          return trySingleGeminiModel(model, cfg, sysPrompt, contents, cleanGen, Object.assign({}, opts || {}, { disableThinking: true }));
        }
        // Some older/test accounts reject google_search tool with HTTP 400; retry seamlessly without tools
        if (useSearch && resp.status === 400 && /tool|search|grounding|unsupported|schema/i.test(String(rawMsg))) {
          return trySingleGeminiModel(model, cfg, sysPrompt, contents, effGen, Object.assign({}, opts || {}, { enableTools: false, disableTools: true }));
        }
        const keyErr = isExplicitGeminiKeyOrAccountError(rawMsg);
        if (!useQueryAuth && /^AIza/i.test(String(cfg.geminiKey || "")) && (resp.status === 403 || (resp.status === 400 && !keyErr))) {
          return trySingleGeminiModel(model, cfg, sysPrompt, contents, effGen, Object.assign({}, opts || {}, { useQueryAuth: true }));
        }
        // Vertex Express (AQ.*) fallback when generativelanguage rejects an AQ. Vertex token
        if (/^AQ\./.test(String(cfg.geminiKey || "")) && (resp.status === 400 || resp.status === 403 || resp.status === 404) && !(opts && opts.triedVertex)) {
          try {
            const vUrl = "https://aiplatform.googleapis.com/v1/publishers/google/models/" + encodeURIComponent(model) + ":generateContent?key=" + encodeURIComponent(cfg.geminiKey);
            const vResp = await fetchWithTimeout(vUrl, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(bodyObj)
            }, 9000);
            if (vResp && vResp.ok) {
              const vData = await vResp.json().catch(function () { return {}; });
              const vCand = vData && vData.candidates && vData.candidates[0] && vData.candidates[0].content && vData.candidates[0].content.parts;
              const vTxt = Array.isArray(vCand) ? vCand.map(function (p) { return p.text || ""; }).join("").trim() : "";
              if (vTxt) {
                saveCachedGeminiModel(model);
                return { ok: true, rawOut: vTxt, model: model, sources: [], providerLabel: formatGeminiLabel(model) };
              }
            }
          } catch (_) {}
        }
        const isRetryable = resp.status === 404 || resp.status === 429 || resp.status === 503 || (resp.status === 400 && !keyErr);
        return {
          ok: false,
          status: resp.status,
          retryable: isRetryable,
          isRateLimit: resp.status === 429,
          reason: translateProviderError("gemini", resp.status, rawMsg, cfg.geminiKey)
        };
      }
      const candObj = data && data.candidates && data.candidates[0];
      const cand = candObj && candObj.content && candObj.content.parts;
      const rawOut = Array.isArray(cand) ? cand.map(function (p) { return p.text || ""; }).join("").trim() : "";
      if (!rawOut) return { ok: false, status: 200, retryable: false, reason: "empty_reply" };
      const gChunks = candObj && candObj.groundingMetadata && Array.isArray(candObj.groundingMetadata.groundingChunks)
        ? candObj.groundingMetadata.groundingChunks
        : [];
      const sources = gChunks
        .map(function (ch) { return ch && ch.web && (ch.web.title || ch.web.uri); })
        .filter(Boolean)
        .slice(0, 4);
      saveCachedGeminiModel(model);
      return {
        ok: true,
        rawOut: rawOut,
        model: model,
        sources: sources,
        providerLabel: formatGeminiLabel(model)
      };
    } catch (e) {
      if (!useQueryAuth && /^AIza/i.test(String(cfg.geminiKey || ""))) {
        return trySingleGeminiModel(model, cfg, sysPrompt, contents, effGen, Object.assign({}, opts || {}, { useQueryAuth: true }));
      }
      return { ok: false, status: 0, retryable: true, reason: (e && e.name === "AbortError") ? "timeout_14s" : ((e && e.message) || "network") };
    }
  }

  async function callGeminiModels(cfg, sysPrompt, contents, genConfig, opts) {
    const wantsTools = Boolean(opts && opts.enableTools) && !(opts && opts.disableTools);
    const cached = loadCachedGeminiModel();
    const rawList = cached
      ? [cached].concat(GEMINI_DEFAULT_MODELS.filter(function (m) { return m !== cached; }))
      : GEMINI_DEFAULT_MODELS.slice();
    const initialList = [];
    let skippedByCooldown = 0;
    for (let k = 0; k < rawList.length; k++) {
      if (isGeminiModelInCooldown(rawList[k])) {
        skippedByCooldown++;
      } else {
        initialList.push(rawList[k]);
      }
    }
    const candidates = initialList.slice();
    const tried = Object.create(null);
    let lastErr = skippedByCooldown ? "Limite temporario Gemini em cooldown (60s)." : "network";
    let canDiscover = candidates.length > 0;
    let sawRateLimit = skippedByCooldown > 0;
    let sawNonRateLimitErr = false;
    let downgradeToolsAfter429 = false;

    for (let i = 0; i < candidates.length; i++) {
      const model = candidates[i];
      tried[model] = true;
      const callOpts = wantsTools && !downgradeToolsAfter429
        ? { enableTools: true }
        : { enableTools: false, disableTools: true };
      const res = await trySingleGeminiModel(model, cfg, sysPrompt, contents, genConfig, callOpts);
      if (res.ok) return res;
      lastErr = res.reason;
      if (model === cached && res.retryable) saveCachedGeminiModel("");
      if (res.status === 429 || res.isRateLimit) {
        markGeminiModelCooldown(model, GEMINI_429_COOLDOWN_MS);
        sawRateLimit = true;
        // Se falhou 429 usando grounding, tentar o modelo secundario sem grounding
        if (wantsTools && !downgradeToolsAfter429) {
          downgradeToolsAfter429 = true;
        }
        continue;
      }
      if (res.status === 404) {
        markGeminiModelCooldown(model, GEMINI_404_COOLDOWN_MS);
      }
      sawNonRateLimitErr = true;
      if (!res.retryable) {
        canDiscover = false;
        return { ok: false, status: res.status, isRateLimit: false, reason: lastErr };
      }
    }

    if (canDiscover) {
      const extra = await discoverGeminiModels(cfg.geminiKey);
      let extraTried = 0;
      for (let j = 0; j < extra.length && extraTried < 2; j++) {
        const dynModel = extra[j];
        if (tried[dynModel] || isGeminiModelInCooldown(dynModel)) continue;
        tried[dynModel] = true;
        extraTried++;
        const dynOpts = wantsTools && !downgradeToolsAfter429
          ? { enableTools: true }
          : { enableTools: false, disableTools: true };
        const dynRes = await trySingleGeminiModel(dynModel, cfg, sysPrompt, contents, genConfig, dynOpts);
        if (dynRes.ok) return dynRes;
        lastErr = dynRes.reason;
        if (dynRes.status === 429 || dynRes.isRateLimit) {
          markGeminiModelCooldown(dynModel, GEMINI_429_COOLDOWN_MS);
          sawRateLimit = true;
          continue;
        }
        sawNonRateLimitErr = true;
        if (!dynRes.retryable) return { ok: false, status: dynRes.status, isRateLimit: false, reason: lastErr };
      }
    }
    return {
      ok: false,
      status: sawRateLimit && !sawNonRateLimitErr ? 429 : 0,
      isRateLimit: Boolean(sawRateLimit && !sawNonRateLimitErr),
      reason: lastErr
    };
  }

  async function callOpenAiCompatible(provider, apiKey, sysPrompt, history, userText, maxTokens) {
    const isGroq = provider === "groq";
    const base = isGroq ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1";
    const chatModel = isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini";
    try {
      const msgs = [{ role: "system", content: sysPrompt }];
      (history || []).forEach(function (h) {
        if (h && h.query) msgs.push({ role: "user", content: h.query });
        if (h && h.replyText) msgs.push({ role: "assistant", content: h.replyText });
      });
      msgs.push({ role: "user", content: userText });

      const resp = await fetchWithTimeout(base + "/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": "Bearer " + apiKey
        },
        body: JSON.stringify({ model: chatModel, messages: msgs, temperature: 0.4, max_tokens: maxTokens || 560 })
      }, 15000);
      const data = await resp.json().catch(function () { return {}; });
      if (!resp.ok) {
        const rawMsg = (data && data.error && data.error.message) || ("HTTP " + resp.status);
        const isBillingQuota = /insufficient_quota|exceeded your current quota|billing/i.test(String(rawMsg));
        return {
          ok: false,
          status: resp.status,
          isRateLimit: resp.status === 429 && !isBillingQuota,
          reason: translateProviderError(provider, resp.status, rawMsg, apiKey)
        };
      }
      const rawOut = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || "";
      if (!rawOut) return { ok: false, reason: "empty_reply" };
      return {
        ok: true,
        rawOut: rawOut,
        providerLabel: isGroq ? "Groq Llama 3.3" : "ChatGPT (" + chatModel + ")"
      };
    } catch (e) {
      return { ok: false, reason: (e && e.message) || "network" };
    }
  }

  async function askSingleProvider(provider, cfg, params, sysPrompt, history, baseUserText) {
    if (provider === "gemini") {
      const contents = [];
      history.forEach(function (h) {
        if (h && h.query) contents.push({ role: "user", parts: [{ text: h.query }] });
        if (h && h.replyText) contents.push({ role: "model", parts: [{ text: h.replyText }] });
      });
      const parts = [];
      if (params.audioBlob) {
        const ab = await params.audioBlob.arrayBuffer();
        const b64 = arrayBufferToBase64(ab);
        if (b64) {
          parts.push({ inlineData: { mimeType: params.audioMime || params.audioBlob.type || "audio/webm", data: b64 } });
        }
      }
      if (params.imageBase64 || params.imageDataUrl) {
        let imgB64 = String(params.imageBase64 || "").trim();
        let imgMime = String(params.imageMime || "image/jpeg").trim();
        if (!imgB64 && params.imageDataUrl) {
          const m = String(params.imageDataUrl).match(/^data:([^;]+);base64,(.+)$/i);
          if (m) {
            imgMime = m[1] || imgMime;
            imgB64 = m[2] || "";
          }
        }
        if (imgB64) {
          parts.push({ inlineData: { mimeType: imgMime, data: imgB64 } });
        }
      }
      parts.push({
        text: baseUserText || "Transcreva e responda diretamente em portugues ao comando de voz sem saudacoes."
      });
      contents.push({ role: "user", parts: parts });

      const gem = await callGeminiModels(
        cfg,
        sysPrompt,
        contents,
        { temperature: 0.35, maxOutputTokens: 560 },
        { enableTools: Boolean(params && params.enableExternalWebSearch) }
      );
      if (!gem.ok) return gem;
      const parsed = parseActionsFromReply(gem.rawOut);
      return {
        ok: true,
        provider: "gemini",
        providerLabel: gem.providerLabel,
        text: parsed.cleanText,
        transcript: baseUserText || "(Audio enviado)",
        sources: gem.sources || [],
        actions: parsed.actions
      };
    }

    if (provider === "openai" || provider === "groq") {
      const isGroq = provider === "groq";
      const apiKey = isGroq ? cfg.groqKey : cfg.openaiKey;
      const base = isGroq ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1";
      let userText = baseUserText;

      if (!userText && params.audioBlob) {
        userText = await transcribeAudioViaWhisper(
          params.audioBlob,
          base + "/audio/transcriptions",
          apiKey,
          isGroq ? "whisper-large-v3-turbo" : "whisper-1"
        );
      }
      if (!userText) return { ok: false, reason: "empty_audio" };

      const oa = await callOpenAiCompatible(provider, apiKey, sysPrompt, history, userText, 560);
      if (!oa.ok) return oa;
      const parsedOa = parseActionsFromReply(oa.rawOut);
      return {
        ok: true,
        provider: provider,
        providerLabel: oa.providerLabel,
        text: parsedOa.cleanText,
        transcript: userText,
        actions: parsedOa.actions
      };
    }

    return { ok: false, reason: "unsupported" };
  }

  async function askAi(opts) {
    const params = opts || {};
    const cfg = loadConfig();
    if (cfg.provider === "offline") return { ok: false, reason: "no_key" };

    const keyMap = { gemini: cfg.geminiKey, openai: cfg.openaiKey, groq: cfg.groqKey };
    let candidates = [];
    if (cfg.provider === "auto") {
      candidates = ["gemini", "openai", "groq"].filter(function (p) { return Boolean(keyMap[p]); });
    } else if (keyMap[cfg.provider]) {
      candidates = [cfg.provider];
    }
    if (!candidates.length) return { ok: false, reason: "no_key" };
    if (!isOnline() || typeof global.fetch !== "function") return { ok: false, reason: "offline" };

    let dossierText = String(params.missionDossier || "").trim();
    const baseUserText = String(params.prompt || "").trim();
    if (!dossierText && baseUserText && global.AzCatalog && typeof global.AzCatalog.getRagContextForQuery === "function") {
      dossierText = global.AzCatalog.getRagContextForQuery(baseUserText, { qth: params.context }) || "";
    }
    const needExternalWeb = requiresExternalWebSearch(baseUserText, dossierText);
    // If primary candidate is OpenAI or Groq (no native Google Search Grounding) and prompt explicitly requests live external info, fetch web snippet
    if (candidates[0] !== "gemini" && needExternalWeb && global.AzNexoCentral && typeof global.AzNexoCentral.fetchLiveWebSearch === "function") {
      try {
        const webCtx = await global.AzNexoCentral.fetchLiveWebSearch(baseUserText);
        if (webCtx && webCtx.ok && webCtx.summary) {
          dossierText = (dossierText ? (dossierText + "\n\n") : "") + "PESQUISA WEB EM TEMPO REAL (" + (webCtx.sourceLabel || "Web") + "): " + webCtx.summary + (webCtx.sourceUrl ? (" | Fonte: " + webCtx.sourceUrl) : "");
        }
      } catch (_) {}
    }

    const hideTelemetry = Boolean(
      global.AzCatalog &&
      ((typeof global.AzCatalog.isAphProtocolQuery === "function" && global.AzCatalog.isAphProtocolQuery(baseUserText)) ||
       (typeof global.AzCatalog.isScopeOrIdentityQuery === "function" && global.AzCatalog.isScopeOrIdentityQuery(baseUserText)))
    );
    const sysPrompt = buildSystemPrompt(params.context, dossierText, { hideTelemetry: hideTelemetry });
    const history = Array.isArray(params.history) ? params.history.slice(-6) : [];

    const reqParams = Object.assign({}, params, { enableExternalWebSearch: needExternalWeb });
    const errors = [];
    let anyRateLimit = false;
    let anyNonRateLimit = false;
    for (let i = 0; i < candidates.length; i++) {
      const prov = candidates[i];
      const res = await askSingleProvider(prov, cfg, reqParams, sysPrompt, history, baseUserText);
      if (res && res.ok) return res;
      if (res && res.isRateLimit) anyRateLimit = true;
      else anyNonRateLimit = true;
      errors.push(provLabel(prov) + ": " + ((res && res.reason) || "erro"));
    }

    return {
      ok: false,
      reason: errors.join(" | "),
      errors: errors,
      isRateLimit: Boolean(anyRateLimit && !anyNonRateLimit)
    };
  }

  async function testConnections() {
    const cfg = loadConfig();
    const out = { online: isOnline(), results: [], voiceResult: null };
    if (!out.online || typeof global.fetch !== "function") return out;

    const tasks = [];
    if (cfg.geminiKey) {
      tasks.push((async function () {
        let preferred = loadCachedGeminiModel();
        if (!preferred) {
          const discovered = await discoverGeminiModels(cfg.geminiKey);
          if (discovered && discovered.length > 0) preferred = discovered[0];
        }
        const firstTry = await trySingleGeminiModel(
          preferred || GEMINI_DEFAULT_MODELS[0],
          cfg,
          "Teste de conectividade.",
          [{ role: "user", parts: [{ text: "Responda apenas OK." }] }],
          { temperature: 0, maxOutputTokens: 12 },
          { disableTools: true }
        );
        const g = (firstTry && firstTry.ok)
          ? firstTry
          : await callGeminiModels(
              cfg,
              "Teste de conectividade.",
              [{ role: "user", parts: [{ text: "Responda apenas OK." }] }],
              { temperature: 0, maxOutputTokens: 12 },
              { enableTools: false, disableTools: true }
            );
        return {
          order: 1,
          result: {
            id: "gemini",
            name: "Google Gemini",
            ok: Boolean(g && g.ok),
            message: g && g.ok ? ("Conectado (" + g.providerLabel + ")") : ((g && g.reason) || "Erro")
          }
        };
      })());
    }

    if (cfg.openaiKey) {
      tasks.push(
        callOpenAiCompatible("openai", cfg.openaiKey, "Teste.", [], "Responda OK.", 8).then(function (o) {
          return {
            order: 2,
            result: {
              id: "openai",
              name: "OpenAI / ChatGPT",
              ok: Boolean(o && o.ok),
              message: o && o.ok ? "Conectado (ChatGPT + Voz Neural)" : ((o && o.reason) || "Erro")
            }
          };
        })
      );
    }

    if (cfg.groqKey) {
      tasks.push(
        callOpenAiCompatible("groq", cfg.groqKey, "Teste.", [], "Responda OK.", 8).then(function (q) {
          return {
            order: 3,
            result: {
              id: "groq",
              name: "Groq",
              ok: Boolean(q && q.ok),
              message: q && q.ok ? "Conectado (Groq Llama 3.3)" : ((q && q.reason) || "Erro")
            }
          };
        })
      );
    }

    if (cfg.elevenKey) {
      tasks.push((async function () {
        let clonedMsg = "";
        let clonedOk = false;
        if (!cfg.elevenVoiceId && global.AzVoiceTactical && typeof global.AzVoiceTactical.getSavedVoiceSample === "function") {
          try {
            const sampleRec = await global.AzVoiceTactical.getSavedVoiceSample();
            if (sampleRec && sampleRec.dataUrl && !sampleRec.cleared) {
              const cRes = await cloneVoiceInElevenLabs(sampleRec.dataUrl, sampleRec.name || "voz_21s.mp3");
              if (cRes && cRes.ok) {
                clonedOk = true;
                clonedMsg = "Voz clonada ativa (" + (sampleRec.name || "perfil") + ")";
              } else {
                clonedMsg = (cRes && cRes.error) || "Falha na clonagem";
              }
            }
          } catch (_) {}
        }
        if (!clonedMsg) {
          try {
            const uResp = await fetchWithTimeout("https://api.elevenlabs.io/v1/user", {
              method: "GET",
              headers: { "xi-api-key": cfg.elevenKey }
            }, 7000);
            if (uResp && uResp.ok) {
              const curAfter = loadConfig();
              clonedOk = true;
              clonedMsg = curAfter.elevenVoiceId
                ? ("Voz clonada ativa (" + (curAfter.elevenVoiceName || "Perfil") + ")")
                : "Chave valida — clique em Escolher Arquivo de Voz (MP3 ~21s) para clonar.";
            } else {
              clonedMsg = "Chave ElevenLabs recusada (HTTP " + (uResp ? uResp.status : "?") + ")";
              saveConfig({ elevenError: clonedMsg });
            }
          } catch (e) {
            clonedMsg = (e && e.message) || "Erro de rede ElevenLabs";
          }
        }
        const vr = { id: "elevenlabs", name: "ElevenLabs", ok: clonedOk, message: clonedMsg };
        return { order: 4, isVoice: true, result: vr };
      })());
    }

    const done = await Promise.all(tasks);
    done.sort(function (a, b) { return a.order - b.order; });
    done.forEach(function (item) {
      if (item.isVoice) out.voiceResult = item.result;
      out.results.push(item.result);
    });

    return out;
  }

  const api = {
    loadConfig,
    saveConfig,
    applySingleKey,
    detectProviderFromSingleKey,
    getActiveBrainProvider,
    getActiveVoiceProvider,
    requiresExternalWebSearch,
    isGeminiModelInCooldown,
    getModelCooldownRemainingMs,
    resetModelCooldowns,
    cloneVoiceInElevenLabs,
    synthesizeNeuralSentenceBlobUrl,
    parseActionsFromReply,
    askAi,
    testConnections
  };

  global.AzNexoAi = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
