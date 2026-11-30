/* AZIMUTE — www/js/modules/nexo/nexo-ai-provider.js
 * Conector direto (API no dispositivo, zero servidor intermediario) para:
 * - Cérebro IA: Google Gemini (AI Studio), OpenAI (ChatGPT), Groq ou Modo Offline AZIMUTE.
 * - Voz Neural Real: ElevenLabs (clona seu MP3 de ~21s via /v1/voices/add) ou OpenAI Neural TTS (onyx/echo/ash/nova).
 */
(function (global) {
  "use strict";

  const AI_CFG_KEY = "az_nexo_ai_config_v1";

  function loadConfig() {
    const def = {
      provider: "auto",
      geminiKey: "",
      openaiKey: "",
      groqKey: "",
      elevenKey: "",
      elevenVoiceId: "",
      elevenVoiceName: "",
      openaiTtsVoice: "onyx"
    };
    try {
      const raw = global.localStorage && global.localStorage.getItem(AI_CFG_KEY);
      if (raw) return Object.assign(def, JSON.parse(raw) || {});
    } catch (_) {}
    return def;
  }

  function saveConfig(patch) {
    const cur = loadConfig();
    const next = Object.assign({}, cur, patch || {});
    ["geminiKey", "openaiKey", "groqKey", "elevenKey", "elevenVoiceId"].forEach(function (k) {
      if (typeof next[k] === "string") next[k] = next[k].trim();
    });
    try {
      if (global.localStorage) global.localStorage.setItem(AI_CFG_KEY, JSON.stringify(next));
    } catch (_) {}
    return next;
  }

  function isOnline() {
    return typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;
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
      const resp = await global.fetch("https://api.elevenlabs.io/v1/voices/add", {
        method: "POST",
        headers: { "xi-api-key": cfg.elevenKey },
        body: fd
      });
      const data = await resp.json().catch(function () { return {}; });
      if (!resp.ok || !data.voice_id) {
        const errMsg = (data && data.detail && (data.detail.message || data.detail)) || ("HTTP " + resp.status);
        return { ok: false, error: "Falha ao clonar na ElevenLabs: " + errMsg };
      }
      saveConfig({ elevenVoiceId: data.voice_id, elevenVoiceName: sampleName || "Voz Clonada" });
      return { ok: true, voiceId: data.voice_id };
    } catch (e) {
      return { ok: false, error: (e && e.message) || "Erro de rede ElevenLabs." };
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
            voice_settings: { stability: 0.52, similarity_boost: 0.78 }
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
      }
    }
    clean = clean.replace(tagRe, "").replace(/\n{3,}/g, "\n\n").trim();
    return { cleanText: clean, actions: actions };
  }

  function buildSystemPrompt(context) {
    const ctx = context || {};
    const catalogStr = (global.AzCatalog && typeof global.AzCatalog.getCatalog === "function")
      ? global.AzCatalog.getCatalog().map(function (t) { return "- " + t.id + ": " + t.name + " (" + t.location + ")"; }).join("\n")
      : "";
    return [
      "Voce e o NEXO, assistente operacional inteligente integrado dentro do aplicativo AZIMUTE.",
      "Responda de forma fluida, natural, direta e clara em portugues brasileiro (estilo Siri/ChatGPT/Gemini, sem jargao excessivo nem textoes).",
      "Contexto atual do operador:",
      "- QTH atual: " + (ctx.street || "--") + " | Rede: " + (ctx.area || "--"),
      "- Hospital indicado: " + (ctx.hospital || "--"),
      "- Status de conexao: " + (isOnline() ? "Online" : "Offline"),
      "Modulos disponiveis no AZIMUTE:",
      catalogStr,
      "Se o usuario pedir para abrir alguma tela ou acao do app, inclua no final da resposta a tag correspondente entre: [AZ_ACTION:gps], [AZ_ACTION:estadios], [AZ_ACTION:rota_hospital], [AZ_ACTION:saude], [AZ_ACTION:rpas], [AZ_ACTION:regioes], [AZ_ACTION:lock_qth], [AZ_ACTION:configuracoes] ou [AZ_ACTION:deslocamento:NomeDaCidade]."
    ].join("\n");
  }

  async function transcribeAudioViaWhisper(audioBlob, endpoint, key, model) {
    if (!audioBlob || typeof global.fetch !== "function" || typeof global.FormData === "undefined") return "";
    const fd = new global.FormData();
    fd.append("file", audioBlob, "comando.webm");
    fd.append("model", model);
    fd.append("language", "pt");
    try {
      const resp = await global.fetch(endpoint, {
        method: "POST",
        headers: { "Authorization": "Bearer " + key },
        body: fd
      });
      if (!resp || !resp.ok) return "";
      const j = await resp.json().catch(function () { return {}; });
      return String(j.text || "").trim();
    } catch (_) {
      return "";
    }
  }

  async function askAi(opts) {
    const params = opts || {};
    const cfg = loadConfig();
    const provider = getActiveBrainProvider(cfg);
    if (provider === "offline") return { ok: false, reason: "no_key" };
    if (!isOnline() || typeof global.fetch !== "function") return { ok: false, reason: "offline" };

    const sysPrompt = buildSystemPrompt(params.context);
    const history = Array.isArray(params.history) ? params.history.slice(-6) : [];
    let userText = String(params.prompt || "").trim();

    if (provider === "gemini") {
      try {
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
        parts.push({
          text: userText || "Ouça o audio do operador e responda diretamente em portugues ao pedido dele."
        });
        contents.push({ role: "user", parts: parts });

        const url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" + encodeURIComponent(cfg.geminiKey);
        const resp = await global.fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: sysPrompt }] },
            contents: contents,
            generationConfig: { temperature: 0.4, maxOutputTokens: 480 }
          })
        });
        const data = await resp.json().catch(function () { return {}; });
        if (!resp.ok) {
          return { ok: false, reason: (data && data.error && data.error.message) || ("HTTP " + resp.status) };
        }
        const cand = data && data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts;
        const rawOut = Array.isArray(cand) ? cand.map(function (p) { return p.text || ""; }).join("").trim() : "";
        if (!rawOut) return { ok: false, reason: "empty_reply" };
        const parsed = parseActionsFromReply(rawOut);
        return {
          ok: true,
          provider: "gemini",
          providerLabel: "Gemini 2.5",
          text: parsed.cleanText,
          transcript: userText || "(Audio enviado)",
          actions: parsed.actions
        };
      } catch (e) {
        return { ok: false, reason: (e && e.message) || "network" };
      }
    }

    if (provider === "openai" || provider === "groq") {
      const isGroq = provider === "groq";
      const apiKey = isGroq ? cfg.groqKey : cfg.openaiKey;
      const base = isGroq ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1";
      const chatModel = isGroq ? "llama-3.3-70b-versatile" : "gpt-4o-mini";

      if (!userText && params.audioBlob) {
        userText = await transcribeAudioViaWhisper(
          params.audioBlob,
          base + "/audio/transcriptions",
          apiKey,
          isGroq ? "whisper-large-v3-turbo" : "whisper-1"
        );
      }
      if (!userText) {
        return { ok: false, reason: "empty_audio" };
      }
      try {
        const msgs = [{ role: "system", content: sysPrompt }];
        history.forEach(function (h) {
          if (h && h.query) msgs.push({ role: "user", content: h.query });
          if (h && h.replyText) msgs.push({ role: "assistant", content: h.replyText });
        });
        msgs.push({ role: "user", content: userText });

        const resp = await global.fetch(base + "/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": "Bearer " + apiKey
          },
          body: JSON.stringify({ model: chatModel, messages: msgs, temperature: 0.4, max_tokens: 480 })
        });
        const data = await resp.json().catch(function () { return {}; });
        if (!resp.ok) {
          return { ok: false, reason: (data && data.error && data.error.message) || ("HTTP " + resp.status) };
        }
        const rawOut = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content || "";
        const parsed = parseActionsFromReply(rawOut);
        return {
          ok: true,
          provider: provider,
          providerLabel: isGroq ? "Groq Llama 3.3" : "ChatGPT (" + chatModel + ")",
          text: parsed.cleanText,
          transcript: userText,
          actions: parsed.actions
        };
      } catch (e) {
        return { ok: false, reason: (e && e.message) || "network" };
      }
    }

    return { ok: false, reason: "unsupported" };
  }

  const api = {
    loadConfig,
    saveConfig,
    getActiveBrainProvider,
    getActiveVoiceProvider,
    cloneVoiceInElevenLabs,
    synthesizeNeuralSentenceBlobUrl,
    parseActionsFromReply,
    askAi
  };

  global.AzNexoAi = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
