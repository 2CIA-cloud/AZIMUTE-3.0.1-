/* AZIMUTE — www/js/modules/nexo/nexo-orchestrator.js
 * NEXO Unificado e Fluido:
 * - Botao compacto (#azNexoOrbBtn): comando headless rapido / HUD contextual sem romper a tela atual (so abre #view-nexo sob pedido).
 * - Integracao direta de APIs da IA do usuario (Gemini / ChatGPT / Groq / ElevenLabs) + RAG interno + busca web + fallback local offline.
 * - Interface conversacional limpa com insercao otimista (0ms) em #view-nexo e HUD flutuante.
 */
(function (global) {
  "use strict";

  const COPILOT_PREF_KEY = "az_nexo_copilot_float_v1";
  const FREEDOM_KEY = "az_nomad_freedom_level_v1";
  const FREEDOM_LABELS = {
    viagens: "Somente em Viagens",
    turno: "Durante o Turno",
    sob_demanda: "Sob Demanda / Silencioso",
    proativo: "Proativo"
  };
  const HIST_CHAT_KEY = "az_nexo_chat_log_v1";
  const SAVED_NOTES_KEY = "az_nexo_saved_notes_v1";
  const MAX_LOG = 20;
  let lastNonNexoView = "home";
  const pendingEntries = [];
  let latestHudEntry = null;
  let transientLocalFallbackMode = false;
  let transientFallbackReason = "";

  function getGreetingBand(hourOverride) {
    const h = (typeof hourOverride === "number" && Number.isFinite(hourOverride))
      ? hourOverride
      : new Date().getHours();
    if (h >= 5 && h < 12) return "bom_dia";
    if (h >= 12 && h < 18) return "boa_tarde";
    return "boa_noite";
  }

  function getTimeOfDayGreeting() {
    return "";
  }

  function parseMissionActionPayload(arg) {
    if (arg && typeof arg === "object") return arg;
    if (typeof arg === "string" && arg.trim().charAt(0) === "{") {
      try { return JSON.parse(arg); } catch (_) {}
    }
    if (global.AzNexo && typeof global.AzNexo.loadMissionMemory === "function") {
      const mem = global.AzNexo.loadMissionMemory();
      if (mem) return mem;
    }
    if (typeof arg === "string" && arg.trim()) {
      if (global.AzDeslocamento && typeof global.AzDeslocamento.findCityProfile === "function") {
        const prof = global.AzDeslocamento.findCityProfile(arg);
        if (prof) return { destName: prof.nome, label: prof.nome, lat: prof.lat, lon: prof.lon };
      }
      return { destName: arg.trim(), label: arg.trim() };
    }
    return null;
  }

  function mergeActions(primaryList, extraList) {
    const merged = [];
    const seen = Object.create(null);
    const pushItem = function (act) {
      if (!act || !act.label) return;
      const key = (act.actionId || act.toolId || act.label).toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      merged.push(act);
    };
    if (Array.isArray(primaryList)) primaryList.forEach(pushItem);
    if (Array.isArray(extraList)) extraList.forEach(pushItem);
    return merged;
  }

  function norm(txt) {
    return String(txt || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[!?.,;:]+/g, " ")
      .replace(/\s+/g, " ")
      .toLowerCase()
      .trim();
  }

  function stripWakePrefixNorm(qNorm) {
    return String(qNorm || "")
      .replace(/^(?:(?:ok|ei|oi|alo)\s+)?(?:nomad|nexo|visao|azimute|azmu|copiloto)\s+(?=.+)/i, "")
      .trim();
  }

  function isShortAckOrGreeting(rawText) {
    if (global.AzNexo && typeof global.AzNexo.isShortAckOrGreeting === "function") {
      return global.AzNexo.isShortAckOrGreeting(rawText);
    }
    const clean = norm(rawText).replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) return false;
    if (clean.split(" ").length > 5) return false;
    const remainder = (" " + clean + " ")
      .replace(/\b(bom dia|boa tarde|boa noite|tudo bem|como vai|e ai)\b/g, " ")
      .replace(/\b(oi|ola|nexo|azimute|copiloto|qap|qrv|qsl|ok|oka|alo|salve|teste|testando|positivo|entendido|copiado|beleza|valeu|obrigado|obrigada|pronto)\b/g, " ")
      .trim();
    return remainder.length === 0;
  }

  function dedupeReplyText(rawText) {
    const raw = String(rawText || "").trim();
    if (!raw) return "";
    const paragraphs = raw.split(/\n{2,}/);
    const seen = Object.create(null);
    const outParagraphs = [];
    for (let pIdx = 0; pIdx < paragraphs.length; pIdx++) {
      const para = String(paragraphs[pIdx] || "").trim();
      if (!para) continue;
      const sentences = para.match(/[^.!?\n]+[.!?]?/g) || [para];
      const keptSentences = [];
      for (let sIdx = 0; sIdx < sentences.length; sIdx++) {
        const sent = String(sentences[sIdx] || "").replace(/\s+/g, " ").trim();
        if (!sent) continue;
        const fp = norm(sent).replace(/[^a-z0-9]+/g, " ").trim();
        if (fp && seen[fp]) continue;
        if (fp) seen[fp] = true;
        keptSentences.push(sent);
      }
      if (keptSentences.length) outParagraphs.push(keptSentences.join(" "));
    }
    return outParagraphs.join("\n\n").trim() || raw;
  }

  function buildScopeCapabilitiesEntry(rawPrompt) {
    const q = String(rawPrompt || "").trim() || "(Escopo)";
    const scopeInfo = (global.AzNexo && typeof global.AzNexo.buildLocalScopeCapabilities === "function")
      ? global.AzNexo.buildLocalScopeCapabilities()
      : {
          title: "Escopo NOMAD / AZIMUTE",
          summary: (global.AzCatalog && typeof global.AzCatalog.getSystemCapabilitiesSummary === "function")
            ? global.AzCatalog.getSystemCapabilitiesSummary()
            : "NOMAD opera offline e online nos modulos reais do AZIMUTE: Mapa Tatico WebGL e QTH, Planejador de Deslocamento e Rotas, Calendario Dinamico de Escalas e Jogos, Unidades e Estadios, Protocolos APH M.A.R.C.H., Drones RPAS DJI Mavic 3 Enterprise, Conversor de Radio/Sala PTT cifrada e Ajustes de Voz e API."
        };
    const reply = dedupeReplyText(scopeInfo.summary);
    return {
      id: "nx_" + Date.now().toString(36),
      ts: Date.now(),
      query: q,
      intent: "system_scope",
      title: scopeInfo.title || "Escopo NOMAD / AZIMUTE",
      providerLabel: "NOMAD Local",
      replyText: reply,
      confirmed: ["Resposta local em 0ms sobre capacidades reais do AZIMUTE (sem telemetria GPS)."],
      inferred: [],
      pending: [],
      actions: [
        { label: "Abrir Mapa", toolId: "gps" },
        { label: "Abrir APH / Protocolos", toolId: "saude" }
      ]
    };
  }

  function buildStrictAphEntry(rawPrompt) {
    const q = String(rawPrompt || "").trim() || "(APH)";
    const strict = (global.AzCatalog && typeof global.AzCatalog.getStrictAphResponse === "function")
      ? global.AzCatalog.getStrictAphResponse(q)
      : { matched: false, strictFallback: true, text: "Dado não consta no protocolo APH carregado no AZIMUTE." };
    const cleanReply = dedupeReplyText(strict.text);
    const actions = [{ label: "Abrir APH / Protocolos", toolId: "saude" }];
    if (strict && strict.matched) {
      actions.push({ label: "Iniciar Torniquete", actionId: "aph_tourniquet_start" });
      actions.push({ label: "Metronomo RCP", actionId: "aph_rcp_toggle" });
      actions.push({ label: "Abrir Camera APH", actionId: "aph_camera" });
    }
    return {
      id: "nx_" + Date.now().toString(36),
      ts: Date.now(),
      query: q,
      intent: "aph_protocol",
      title: strict.matched ? (strict.title || "APH Tatico Offline (M.A.R.C.H.)") : "APH Restrito a Base Local",
      providerLabel: "APH Offline",
      replyText: cleanReply,
      confirmed: [cleanReply],
      inferred: [],
      pending: [],
      actions: actions
    };
  }

  function buildShortAckEntry(rawPrompt) {
    const q = String(rawPrompt || "").trim() || "(Comando)";
    return {
      id: "nx_" + Date.now().toString(36),
      ts: Date.now(),
      query: q,
      intent: "ack_local",
      title: "QAP",
      providerLabel: "NEXO Local",
      replyText: "QAP. Pronto. Informe a demanda.",
      confirmed: ["Escuta operacional local (0ms)."],
      inferred: [],
      pending: [],
      actions: []
    };
  }

  function escapeHtml(txt) {
    return String(txt || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function readLivePosition() {
    const contracts = global.AzContracts;
    const isFresh = function (tsVal) {
      if (!tsVal) return true;
      if (contracts && typeof contracts.isDatumValid === "function") {
        return contracts.isDatumValid({ updatedAt: tsVal, validUntil: tsVal + 180000 });
      }
      return (Date.now() - tsVal) <= 180000;
    };
    const rtFix = global.AzRuntime && global.AzRuntime.gps ? global.AzRuntime.gps.getLastFix() : null;
    if (rtFix && Number.isFinite(Number(rtFix.lat)) && Number.isFinite(Number(rtFix.lng))) {
      return { lat: Number(rtFix.lat), lon: Number(rtFix.lng), hasLive: true, stale: !isFresh(rtFix.ts) };
    }
    const cur = global.azimuteCurrentGps;
    if (cur && Number.isFinite(Number(cur.lat)) && Number.isFinite(Number(cur.lng))) {
      return { lat: Number(cur.lat), lon: Number(cur.lng), hasLive: true, stale: !isFresh(cur.ts) };
    }
    if (typeof global.azimuteLastGeoLat === "number" && typeof global.azimuteLastGeoLon === "number") {
      return { lat: global.azimuteLastGeoLat, lon: global.azimuteLastGeoLon, hasLive: false, stale: true };
    }
    return { lat: -19.9191, lon: -43.9386, hasLive: false, stale: true };
  }

  function readLiveQthSummary(pos) {
    const doc = global.document;
    const trustedDisplay = global.azLatestTrustedQth && global.azLatestTrustedQth.value && (global.azLatestTrustedQth.value.displayText || global.azLatestTrustedQth.value.fullAddress);
    const stDom = (doc && doc.getElementById("statusBarQth") && doc.getElementById("statusBarQth").textContent) || "";
    const st = (stDom && stDom.trim() && stDom.trim() !== "--" && !/Sincronizando/i.test(stDom))
      ? stDom
      : (trustedDisplay || (typeof global.azimuteLastStreet === "string" && global.azimuteLastStreet) || "--");
    const rede = (doc && doc.getElementById("statusBarRedeText") && doc.getElementById("statusBarRedeText").textContent) || "--";
    const hosp = (doc && doc.getElementById("homeClosestHospitalCardName") && doc.getElementById("homeClosestHospitalCardName").textContent) || "--";
    const courseElTxt = (doc && doc.getElementById("azHudCourseLine") && doc.getElementById("azHudCourseLine").textContent) || "";
    let mvRef = global.azLatestMovementRef || null;
    if (!mvRef && global.AzContracts && typeof global.AzContracts.evaluateMovementReference === "function") {
      const rtCourse = (global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.getCourseState === "function")
        ? global.AzRuntime.gps.getCourseState()
        : null;
      const cs = rtCourse || (pos && typeof pos.lat === "number" ? { moving: false, bearingDeg: null, lat: pos.lat, lng: pos.lon } : null);
      if (cs) {
        mvRef = global.AzContracts.evaluateMovementReference(cs, {
          street: st !== "--" ? st.split(" • ")[0] : "",
          suburb: typeof global.azimuteCurrentSuburb === "string" ? global.azimuteCurrentSuburb : ""
        });
      }
    }
    return {
      street: st.trim(),
      area: rede.trim(),
      hospital: hosp.trim(),
      moving: Boolean(mvRef && mvRef.moving),
      bearingDeg: mvRef && typeof mvRef.bearingDeg === "number" ? mvRef.bearingDeg : null,
      sentidoVia: (mvRef && mvRef.sentidoVia) || "",
      proxBairro: (mvRef && mvRef.proxBairro) || "",
      courseSummary: courseElTxt.trim() || (mvRef && mvRef.courseSummary) || ""
    };
  }

  function extractDestinationCity(rawQuery) {
    const m = String(rawQuery || "").match(/(?:para|pra|ir\s+a|ate|até|destino|sobre|cidade)\s+([A-Za-zÀ-ÿ0-9\s,.-]{3,42})/i);
    if (m && m[1]) return m[1].replace(/[?!.]+$/, "").trim();
    return "";
  }

  function loadConversationLog() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(HIST_CHAT_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(function (item) { return item && item.intent !== "ai_error"; }) : [];
    } catch (_) {
      return [];
    }
  }

  function saveConversationEntry(entry) {
    const list = loadConversationLog();
    const serializable = Object.assign({}, entry);
    delete serializable._streamingText;
    if (Array.isArray(serializable.actions)) {
      serializable.actions = serializable.actions.map(function (a) {
        if (!a) return { label: "", actionId: "", toolId: "", arg: "" };
        return {
          label: a.label,
          actionId: a.actionId || "",
          toolId: a.toolId || "",
          arg: a.arg || ""
        };
      });
    }
    list.push(serializable);
    const trimmed = list.slice(-MAX_LOG);
    try {
      if (global.localStorage) global.localStorage.setItem(HIST_CHAT_KEY, JSON.stringify(trimmed));
    } catch (_) {}
    return trimmed;
  }

  function clearConversationLog() {
    try {
      if (global.localStorage) global.localStorage.removeItem(HIST_CHAT_KEY);
    } catch (_) {}
    renderConversationUi();
  }

  async function computeSystemHealthAlerts() {
    const alerts = [];
    const online = typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;
    if (!online) alerts.push({ level: "warn", text: "Modo offline ativo." });
    if (global.AzNexos && global.AzNexos.sync && typeof global.AzNexos.sync.getOutbox === "function") {
      const ob = global.AzNexos.sync.getOutbox();
      if (ob && ob.length > 0) alerts.push({ level: "warn", text: ob.length + " evento(s) aguardando sincronizacao." });
    }
    if (!alerts.length) alerts.push({ level: "ok", text: "Sistema sincronizado." });
    return alerts;
  }

  function buildMissionResultEntry(prompt, dossier, providerLabel, extraActions) {
    return {
      id: "nx_" + Date.now().toString(36),
      ts: Date.now(),
      query: prompt,
      intent: "deslocamento",
      title: "Missao -> " + (dossier.navPayload && dossier.navPayload.destName ? dossier.navPayload.destName : "Destino"),
      providerLabel: providerLabel || "NEXO Copiloto",
      replyText: dossier.replyText,
      confirmed: dossier.confirmed || [],
      inferred: [],
      pending: [],
      actions: mergeActions(dossier.actions, extraActions)
    };
  }

  async function detectFollowUpNavCommand(rawPrompt) {
    const q = norm(rawPrompt);
    // Explicit command to open full NEXO screen
    if (/\b(?:abr[ea]|ir\s+para|mostrar|exibir)\s+(?:a\s+)?(?:tela|aba|chat|central)\s*(?:do\s+)?nexo\b|^\s*abrir\s+nexo\s*$/.test(q)) {
      if (typeof global.showView === "function") global.showView("nexo");
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: rawPrompt,
        intent: "catalog_help",
        title: "Central NEXO",
        providerLabel: "NEXO",
        replyText: "Central NEXO aberta.",
        confirmed: ["Aba NEXO em exibicao."],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    if (!q || !global.AzNexo || typeof global.AzNexo.loadMissionMemory !== "function") return null;
    const mem = global.AzNexo.loadMissionMemory();
    if (!mem || !mem.destName || !Number.isFinite(Number(mem.lat)) || !Number.isFinite(Number(mem.lon))) return null;

    // Never intercept a new trip declaration as a follow-up for the old trip
    if (/viaj|viagem|missao\s+(?:para|em)|recobrimento|operacao\s+em|ficar\s+\d+\s+dias/.test(q)) return null;

    let target = "";
    let label = "";
    if (/\bwaze\b/.test(q)) {
      target = "waze";
      label = "Waze";
    } else if (/\bgoogle\s*maps\b|\bno\s+maps\b|\bpelo\s+maps\b|\bvia\s+maps\b|\babr[ea]\s+(?:o\s+)?maps\b/.test(q)) {
      target = "google_maps";
      label = "Google Maps";
    } else if (/\bapple\s*maps\b|\bmapas\s+do\s+iphone\b/.test(q)) {
      target = "apple_maps";
      label = "Apple Maps";
    } else if (/\b(?:no|pelo|via|abr[ea]\s+(?:no|o)?)\s*mapa\s*(?:interno|do\s+azimute|tatico)?\b|\bmapa\s+interno\b/.test(q)) {
      target = "mapa";
      label = "Mapa";
    } else if (/\b(?:no|pelo|via|usar|usando|iniciar|abr[ea]\s+(?:no|o)?)\s*(?:o\s+)?azimute\b|\babr[ea]\s+deslocamento\b/.test(q)) {
      target = "azimute";
      label = "AZIMUTE";
    } else if (/\b(?:prepara|baix[ae]|gera|salva|monta)\b.*\b(?:offline|cache|base|pacote)\b|\bmissoes?\s+offline\b/.test(q)) {
      target = "offline";
    }
    if (!target) return null;

    const memArg = JSON.stringify(mem);
    const baseActions = [
      { label: "Google Maps", actionId: "nav_google_maps", arg: memArg },
      { label: "Waze", actionId: "nav_waze", arg: memArg },
      { label: "Mapa", actionId: "nav_mapa", arg: memArg },
      { label: "AZIMUTE", actionId: "nav_azimute", arg: memArg },
      { label: "Preparar Missao Offline", actionId: "prepare_mission_offline", arg: memArg }
    ];

    if (target === "offline") {
      let prepOk = false;
      if (typeof global.AzNexo.prepareMissionOffline === "function") {
        const pr = await global.AzNexo.prepareMissionOffline(mem);
        prepOk = Boolean(pr && pr.ok);
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: rawPrompt,
        intent: "deslocamento",
        title: "Pacote Offline -> " + mem.destName,
        providerLabel: "NEXO Missao",
        replyText: prepOk
          ? ("Pacote offline de " + mem.destName + " gravado para " + (mem.durationDays || 1) + " dia(s). Unidade (" + (mem.unit || "regional") + ") e hospital de referencia disponiveis offline.")
          : ("Falha ao gravar pacote offline completo de " + mem.destName + "; parametros da missao seguem ativos."),
        confirmed: ["Pacote offline " + (prepOk ? "gravado" : "pendente") + ": " + mem.destName + " (" + (mem.durationDays || 1) + " dia(s))"],
        inferred: [],
        pending: [],
        actions: baseActions
      };
    }

    let openedRes = null;
    if (typeof global.azOpenNavigationTarget === "function") {
      openedRes = await global.azOpenNavigationTarget(target, mem);
    } else if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openNavigationTarget === "function") {
      openedRes = await global.AzNexos.native.openNavigationTarget(target, mem);
    }
    return {
      id: "nx_" + Date.now().toString(36),
      ts: Date.now(),
      query: rawPrompt,
      intent: "deslocamento",
      title: "Rota " + label + " -> " + mem.destName,
      providerLabel: "NEXO Rota Direta",
      replyText: "Rota para " + mem.destName + " acionada no " + label + ".",
      confirmed: ["Rota acionada (" + label + "): " + mem.destName + (openedRes && openedRes.target ? " [" + openedRes.target + "]" : "")],
      inferred: [],
      pending: [],
      actions: baseActions
    };
  }

  function loadSavedNotes() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(SAVED_NOTES_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveTacticalNoteRecord(payload) {
    const p = payload && typeof payload === "object" ? payload : {};
    const list = loadSavedNotes();
    const text = String(p.text || "").trim();
    if (!text) return null;
    const item = {
      id: "azn_" + Date.now().toString(36),
      title: String(p.title || "Nota Tatica").slice(0, 64),
      text: text.slice(0, 1200),
      qth: String(p.qth || ""),
      lat: Number.isFinite(Number(p.lat)) ? Number(p.lat) : null,
      lon: Number.isFinite(Number(p.lon)) ? Number(p.lon) : null,
      savedAt: Date.now()
    };
    list.unshift(item);
    const trimmed = list.slice(0, 30);
    try {
      if (global.localStorage) global.localStorage.setItem(SAVED_NOTES_KEY, JSON.stringify(trimmed));
    } catch (_) {}
    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      global.AzIdb.put("packages", Object.assign({ type: "nexo_note" }, item)).catch(function () {});
    }
    return item;
  }

  const OFFLINE_Q_CODES = Object.freeze({
    qap: "QAP: Na escuta / atento no canal.",
    qrv: "QRV: Pronto e a disposicao para operar.",
    qsl: "QSL: Entendido / mensagem recebida e confirmada.",
    qth: "QTH: Localizacao / endereco exato da guarnicao.",
    qtc: "QTC: Mensagem / ocorrencia a transmitir.",
    qti: "QTI: Em deslocamento / destino a caminho.",
    qtr: "QTR: Hora exata.",
    qso: "QSO: Contato / comunicacao direta entre estacoes.",
    qrx: "QRX: Aguardar / silencio temporario no canal.",
    qru: "QRU: Sem alteracao / sem novidades no setor.",
    qra: "QRA: Indicativo / nome do operador ou prefixo da viatura.",
    qsa: "QSA: Qualidade/intensidade do sinal recebido (1 a 5)."
  });

  function queryLocalUnitsAndStreetsOffline(rawPrompt) {
    const db = global.AZIMUTE_DB && Array.isArray(global.AZIMUTE_DB.all) ? global.AZIMUTE_DB.all : [];
    const qClean = norm(rawPrompt).replace(/[^a-z0-9\s]/g, " ");
    const stop = new Set(["qual", "quais", "onde", "fica", "como", "sobre", "para", "pelo", "pela", "esta", "meu", "minha", "seu", "sua", "dos", "das", "nos", "nas", "com", "sem", "por", "que", "telefone", "endereco", "bairro", "bairros", "rua", "avenida", "vias", "cia", "companhia", "batalhao", "unidade", "atalho", "aqui"]);
    const tokens = qClean.split(/\s+/).filter(function (t) { return t.length >= 2 && !stop.has(t); });
    if (!tokens.length || !db.length) return null;

    let best = null;
    const scoreText = function (hay) {
      const h = norm(hay);
      if (!h) return 0;
      let sc = 0;
      for (let i = 0; i < tokens.length; i++) {
        if (h.includes(tokens[i])) sc += (tokens[i].length >= 4 ? 3 : 2);
      }
      if (tokens.length >= 2 && h.includes(tokens.join(" "))) sc += 4;
      return sc;
    };

    db.forEach(function (u) {
      const unitHeader = [u.nome, u.cidade, u.regiao, u.endereco_sede, u.rede_radio, u.divisas].filter(Boolean).join(" ");
      const uScore = scoreText(unitHeader);
      if (uScore > 0 && (!best || uScore > best.score)) {
        best = {
          score: uScore,
          unit: u.nome,
          title: u.nome + " (" + (u.cidade || "RMBH") + ")",
          reply: u.nome + " (" + (u.regiao || u.cidade || "PMMG") + "): Sede em " + (u.endereco_sede || "RMBH") + (u.telefone_sou ? (" | Contato: " + u.telefone_sou) : "") + (u.rede_radio ? (" | " + u.rede_radio) : "") + ".",
          confirmed: [
            "Sede: " + (u.endereco_sede || "--"),
            u.telefone_sou ? ("Telefone SOU: " + u.telefone_sou) : ("Cidade: " + (u.cidade || "--"))
          ],
          toolId: /18.*bpm/i.test(String(u.nome || "")) ? "18bpm" : "regioes"
        };
      }

      (u.companhias || []).forEach(function (c) {
        const cBlob = [c.nome, c.setor, c.endereco, (c.bairros || []).join(" "), (c.vias || []).join(" ")].join(" ");
        const cScore = scoreText(cBlob) + (uScore > 0 ? 1 : 0);
        if (cScore > 1 && (!best || cScore > best.score)) {
          const bList = (c.bairros || []).slice(0, 5).join(", ");
          const vList = (c.vias || []).slice(0, 4).join(", ");
          best = {
            score: cScore,
            unit: u.nome,
            title: c.nome + " • " + u.nome,
            reply: c.nome + " (" + u.nome + (c.setor ? " - " + c.setor : "") + "): Sede em " + (c.endereco || u.endereco_sede || "--") + (c.telefone ? (" | Tel: " + c.telefone) : "") + (bList ? (" | Bairros: " + bList) : "") + (vList ? (" | Vias: " + vList) : "") + ".",
            confirmed: [
              "Unidade/Setor: " + c.nome + " / " + u.nome,
              "Endereco: " + (c.endereco || u.endereco_sede || "--") + (c.telefone ? (" | Tel: " + c.telefone) : ""),
              bList ? ("Bairros: " + bList) : ""
            ].filter(Boolean),
            toolId: /18.*bpm/i.test(String(u.nome || "")) ? "18bpm" : "regioes"
          };
        }
      });

      (u.apoio_abastecimento || []).forEach(function (a) {
        const aScore = scoreText((a.nome || "") + " " + (a.endereco || ""));
        if (aScore > 1 && (!best || aScore > best.score)) {
          best = {
            score: aScore,
            unit: u.nome,
            title: a.nome + " • " + u.nome,
            reply: a.nome + " (" + u.nome + "): " + (a.endereco || "--") + ".",
            confirmed: ["Apoio/Abastecimento: " + a.nome + " - " + (a.endereco || "--")],
            toolId: "regioes"
          };
        }
      });

      (u.saude_delegacias || []).forEach(function (o) {
        const oScore = scoreText((o.tipo || "") + " " + (o.nome || "") + " " + (o.endereco || ""));
        if (oScore > 1 && (!best || oScore > best.score)) {
          best = {
            score: oScore,
            unit: u.nome,
            title: o.nome + " (" + (o.tipo || "Orgao") + ")",
            reply: o.nome + " (" + (o.tipo || "Orgao") + "): " + (o.endereco || "--") + (o.telefone ? (" | Tel: " + o.telefone) : "") + ".",
            confirmed: [o.nome + " - " + (o.endereco || "--") + (o.telefone ? (" (" + o.telefone + ")") : "")],
            toolId: "regioes"
          };
        }
      });
    });

    return best && best.score >= 2 ? best : null;
  }

  function getActiveScrollContainer() {
    const doc = global.document;
    if (!doc) return null;
    const isVisibleEl = function (el) {
      if (!el || (el.classList && el.classList.contains("hidden"))) return false;
      if (el.style && el.style.display === "none") return false;
      if (typeof global.getComputedStyle === "function") {
        const cs = global.getComputedStyle(el);
        if (cs.display === "none" || cs.visibility === "hidden") return false;
      }
      return true;
    };
    const isScrollable = function (el) {
      if (!isVisibleEl(el)) return false;
      return (el.scrollHeight || 0) > (el.clientHeight || 0) + 8;
    };

    const modalCard = doc.querySelector("#offlineAphProtocolModal > div");
    const camMod = doc.getElementById("aphCameraModal");
    const bigQthMod = doc.getElementById("azBigQthModal");
    const curViewId = typeof global.azimuteCurrentViewId === "string" ? global.azimuteCurrentViewId : "home";
    const activeViewEl = doc.getElementById("view-" + curViewId);
    const candidates = [
      camMod,
      bigQthMod,
      modalCard,
      doc.getElementById("offlineAphProtocolModal"),
      doc.getElementById("azPhotoNumbersModalBody"),
      doc.getElementById("azSafetyAcctModal"),
      doc.getElementById("azGuarnicaoModal"),
      doc.getElementById("aphCaseEntriesList"),
      doc.getElementById("nexoCentralChatFeed"),
      activeViewEl,
      doc.getElementById("mainContainer"),
      doc.scrollingElement || doc.documentElement
    ];
    for (let i = 0; i < candidates.length; i++) {
      if (isScrollable(candidates[i])) return candidates[i];
    }
    return doc.scrollingElement || doc.documentElement || null;
  }

  function performVoiceScroll(direction) {
    const dir = String(direction || "down").toLowerCase();
    const doc = global.document;
    const el = getActiveScrollContainer();
    let beforeTop = 0;
    let afterTop = 0;
    const step = el && el.clientHeight ? Math.max(220, Math.round(el.clientHeight * 0.65)) : 360;
    if (el) {
      beforeTop = Number(el.scrollTop || 0);
      if (dir === "top") {
        el.scrollTop = 0;
      } else if (dir === "up") {
        el.scrollTop = Math.max(0, beforeTop - step);
      } else {
        const maxTop = Math.max(0, (el.scrollHeight || 0) - (el.clientHeight || 0));
        el.scrollTop = Math.min(maxTop || (beforeTop + step), beforeTop + step);
      }
      afterTop = Number(el.scrollTop || 0);
    }
    if (typeof global.scrollBy === "function" && (!el || el === (doc && (doc.scrollingElement || doc.documentElement)) || afterTop === beforeTop)) {
      if (dir === "top" && typeof global.scrollTo === "function") {
        global.scrollTo(0, 0);
      } else {
        try { global.scrollBy(0, dir === "up" ? -step : step); } catch (_) {}
      }
    }
    return { ok: true, dir: dir, containerId: (el && el.id) || "document", beforeTop: beforeTop, afterTop: afterTop };
  }

  function getCanonicalMarchSteps() {
    if (global.AzContracts && Array.isArray(global.AzContracts.MARCH_PROTOCOL_STEPS)) {
      return global.AzContracts.MARCH_PROTOCOL_STEPS;
    }
    if (global.AzAphAssist && Array.isArray(global.AzAphAssist.MARCH_STEPS)) {
      return global.AzAphAssist.MARCH_STEPS;
    }
    return [];
  }
  let nexoMarchStepIdx = 0;

  async function tryHandleOfflineVoiceControl(rawPrompt, pos, liveQth) {
    const prompt = String(rawPrompt || "").trim();
    const q = stripWakePrefixNorm(norm(prompt));
    if (!q) return null;

    // 0) Comandos taticos de seguranca (PRIORIDADE/SOCORRO, PEDRAO/FILMA/GRAVA), Lanterna e Pegadas 100% offline
    if (/\b(?:encerrar|parar|cancelar)\s+(?:a\s+)?(?:emergencia|socorro|prioridade)\b/.test(q)) {
      if (global.AzSafety && typeof global.AzSafety.stopEmergency === "function") {
        await global.AzSafety.stopEmergency();
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "safety_emergency",
        title: "Emergencia Encerrada",
        providerLabel: "MODO OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Protocolo de emergencia encerrado.",
        confirmed: ["Estado de emergencia encerrado."],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    if (/\b(?:encerrar|parar|pausar|interromper)\s+(?:a\s+)?gravacao\b/.test(q)) {
      if (global.AzSafety && typeof global.AzSafety.stopStealthRecording === "function") {
        await global.AzSafety.stopStealthRecording();
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "safety_recording",
        title: "Gravacao Discreta Encerrada",
        providerLabel: "MODO OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Gravacao encerrada e arquivada offline.",
        confirmed: ["Gravacao encerrada localmente."],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    if (global.AzSafety && typeof global.AzSafety.detectSafetyVoiceCommand === "function") {
      const sHit = global.AzSafety.detectSafetyVoiceCommand(prompt);
      if (sHit && sHit.kind === "emergency") {
        if (typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function") {
          global.AzSafety.handleVoiceTranscriptIfSafety(prompt, { source: "nexo_offline" });
        }
        return {
          id: "nx_" + Date.now().toString(36),
          ts: Date.now(),
          query: prompt,
          intent: "safety_emergency",
          title: "Prioridade / Socorro Acionado",
          providerLabel: "MODO OFFLINE",
          suppressHeadlessHud: true,
          replyText: "Prioridade acionada com envio de QTH e tela ampliada.",
          confirmed: ["Protocolo de emergencia ativado offline (" + sHit.keyword + ")."],
          inferred: [],
          pending: [],
          actions: []
        };
      }
      if (sHit && sHit.kind === "stealth_rec") {
        if (typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function") {
          global.AzSafety.handleVoiceTranscriptIfSafety(prompt, { source: "nexo_offline" });
        }
        return {
          id: "nx_" + Date.now().toString(36),
          ts: Date.now(),
          query: prompt,
          intent: "safety_recording",
          title: "Gravacao Discreta Ativada",
          providerLabel: "MODO OFFLINE",
          suppressHeadlessHud: true,
          replyText: "Gravacao discreta sem flash iniciada offline.",
          confirmed: ["Gravacao acionada por palavra-chave (" + sHit.keyword + ")."],
          inferred: [],
          pending: [],
          actions: []
        };
      }
    }

    if (/\b(?:lanterna|flash)\b/.test(q) && !/\b(?:camera|scanner|aph)\b/.test(q)) {
      const wantOff = /\b(desligar|apagar|desativar|fechar|off)\b/.test(q);
      const wantOn = /\b(ligar|acender|ativar|abrir|on)\b/.test(q);
      let flashRes = { ok: true, on: wantOn || !wantOff };
      if (typeof global.azSetFlashlight === "function") {
        flashRes = await global.azSetFlashlight(wantOff ? false : (wantOn ? true : undefined));
      } else if (global.AzSafety && typeof global.AzSafety.setFlashlight === "function") {
        flashRes = await global.AzSafety.setFlashlight(wantOff ? false : (wantOn ? true : undefined));
      }
      const txtFlash = flashRes && flashRes.reason === "stealth_recording_active"
        ? "Lanterna bloqueada durante gravacao discreta."
        : (flashRes && flashRes.on ? "Lanterna ligada." : "Lanterna desligada.");
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_flashlight",
        title: "Lanterna",
        providerLabel: "MODO OFFLINE",
        suppressHeadlessHud: true,
        replyText: txtFlash,
        confirmed: [txtFlash],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    if (/\b(pegadas|rastro)\b/.test(q)) {
      const hidePeg = /\b(desligar|ocultar|esconder|limpar|fechar|parar)\b/.test(q);
      const tacRef = global.AzTac && global.AzTac.tac ? global.AzTac.tac : null;
      let pegReply = "Pegadas alternadas no mapa.";
      if (hidePeg && global.AzTac && typeof global.AzTac.clearAllVisiblePegadas === "function") {
        global.AzTac.clearAllVisiblePegadas();
        pegReply = "Pegadas ocultadas do mapa.";
      } else if (global.AzTac && typeof global.AzTac.togglePegadasForUid === "function" && tacRef) {
        const myUid = tacRef.myId || "me";
        const isVis = Boolean(tacRef.visiblePegadasUids && tacRef.visiblePegadasUids[myUid]);
        if (/\b(ligar|mostrar|ativar|exibir)\b/.test(q) && isVis) {
          if (typeof global.AzTac.renderPegadasOnMaps === "function") global.AzTac.renderPegadasOnMaps();
          pegReply = "Pegadas ja visiveis no mapa.";
        } else {
          global.AzTac.togglePegadasForUid(myUid, tacRef.myQra || "OPERADOR", tacRef.myColorId || "ouro");
          const nowVis = Boolean(tacRef.visiblePegadasUids && tacRef.visiblePegadasUids[myUid]);
          pegReply = nowVis ? "Pegadas exibidas no mapa." : "Pegadas ocultadas do mapa.";
        }
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_pegadas",
        title: "Pegadas / Rastro",
        providerLabel: "MODO OFFLINE",
        suppressHeadlessHud: true,
        replyText: pegReply,
        confirmed: [pegReply],
        inferred: [],
        pending: [],
        actions: [{ label: "Abrir Mapa", toolId: "gps" }]
      };
    }

    // 1) Ligacao ao SAMU (192) mantendo endereco gigante visivel na tela
    if (/\b(ligar\s*(?:para\s*o\s*|pro\s*)?samu|chamar\s*(?:o\s*)?samu|discar\s*(?:para\s*o\s*)?(?:samu|192)|ligar\s*(?:para\s*)?192|samu\s*192)\b/.test(q)) {
      let callInfo = null;
      if (global.AzSafety && typeof global.AzSafety.dialSamuWithBigQth === "function") {
        callInfo = await global.AzSafety.dialSamuWithBigQth({ speakerphone: true });
      }
      const streetOut = (callInfo && callInfo.qth) || liveQth.street;
      const hospOut = (callInfo && callInfo.closestHospital) || liveQth.hospital;
      const refOut = (callInfo && callInfo.reference) ? (" (" + callInfo.reference + ")") : "";
      const reply = "Acionando SAMU 192" + (callInfo && callInfo.speakerphone ? " com viva-voz" : "") + ". Endereco gigante mantido na tela: " + streetOut + refOut + " | Unidade/Bairro: " + ((callInfo && callInfo.suburb) || liveQth.area) + " | Hospital mais proximo: " + hospOut + ".";
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "samu_call",
        title: "SAMU 192 • Endereco Gigante",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: reply,
        confirmed: [
          "Discagem 192 acionada com endereco completo visivel",
          "QTH: " + streetOut + refOut,
          "Hospital/UPA: " + hospOut
        ],
        inferred: [],
        pending: [],
        actions: [
          { label: "Abrir APH / M.A.R.C.H.", toolId: "saude" },
          { label: "Abrir Camera APH", actionId: "aph_camera" }
        ]
      };
    }

    // 2) Conferencia de Endereco em Tela Gigante (GPS + base offline local)
    if (/\b(conferir\s*(?:o\s*)?endereco|endereco\s*(?:em\s*tela\s*)?gigante|tela\s*gigante|conferir\s*(?:o\s*)?qth|ler\s*endereco\s*gigante)\b/.test(q)) {
      let scr = null;
      if (typeof global.azResolveCompleteOfflineQthForScreen === "function") {
        try { scr = await global.azResolveCompleteOfflineQthForScreen({ refreshProximity: true }); } catch (_) {}
      }
      if (global.AzSafety && typeof global.AzSafety.showEnlargedQthOverlay === "function") {
        global.AzSafety.showEnlargedQthOverlay({ mode: "address_check" });
      }
      const streetOut = (scr && scr.fullStreet) || liveQth.street;
      const refOut = (scr && scr.reference) || "";
      const subOut = (scr && scr.suburbLine) || "--";
      const bpmOut = (scr && scr.bpmCia) || liveQth.area;
      const hospOut = (scr && scr.closestHospitalDisplay) || liveQth.hospital;
      const reply = "Endereco em tela gigante: " + streetOut + (refOut ? (" • " + refOut) : "") + " • " + subOut + " | Area: " + bpmOut + " | Hospital mais proximo: " + hospOut + ".";
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "address_check",
        title: "Conferencia de Endereco Gigante",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: reply,
        confirmed: [
          "Logradouro: " + streetOut + (refOut ? (" (" + refOut + ")") : ""),
          "Bairro / Cidade: " + subOut,
          "BPM / Cia: " + bpmOut,
          "Hospital mais proximo: " + hospOut
        ],
        inferred: [],
        pending: [],
        actions: [
          { label: "Ligar SAMU 192", actionId: "samu_call" },
          { label: "Abrir Mapa", toolId: "gps" }
        ]
      };
    }

    // 3) Camera integrada ao APH
    if (/\b(abrir\s*(?:a\s*)?camera|camera\s*(?:no|do|de)?\s*aph|fotografar\s*(?:no\s*)?aph|inspecionar\s*com\s*camera)\b/.test(q)) {
      if (typeof global.azOpenAphCamera === "function") {
        await global.azOpenAphCamera();
      } else {
        if (typeof global.showView === "function") global.showView("saude");
        if (typeof global.azimuteLoadAphModule === "function") await global.azimuteLoadAphModule();
        if (global.AzAphAssist && typeof global.AzAphAssist.openCamera === "function") await global.AzAphAssist.openCamera();
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "aph_camera",
        title: "Camera APH Offline",
        providerLabel: "CONTROLADOR APH",
        suppressHeadlessHud: true,
        replyText: "Camera APH aberta offline sem conflito de microfone. Aponte para o angulo necessario, toque em Capturar e Anexar ou dite uma nota por voz para a ficha.",
        confirmed: ["Camera integrada aberta dentro do modulo APH com registro automatico de QTH e hora."],
        inferred: [],
        pending: [],
        actions: [
          { label: "Capturar Foto na Ficha", actionId: "aph_camera_capture" },
          { label: "Guia M.A.R.C.H.", toolId: "saude" }
        ]
      };
    }

    // 4) Cronometro de Torniquete e Metronomo RCP no APH (suporta comandos diretos e naturais)
    const isTourniquetQuestion = /\b(como|qual|quais|porque|por\s+que|quando|onde|o\s+que|explique?|protocolo|cm|centimetro)\b/.test(q);
    const isTourniquetCmd = /\btorniquete\b/.test(q) && !isTourniquetQuestion && (
      /^\s*(?:torniquete|aplicar\s+torniquete)(?:\s+(?:no|na)?\s*(?:braco|perna|msd|mse|mid|mie|direit[oa]|esquerd[oa])+)?\s*$/.test(q) ||
      /\b(iniciar|aplicar|aplicado|ligar|comecar|ativar|cronometro|pausar|parar|encerrar|finalizar|zerar|resetar|tempo|status)\b/.test(q)
    );
    if (isTourniquetCmd) {
      if (typeof global.azimuteLoadAphModule === "function") {
        try { await global.azimuteLoadAphModule(); } catch (_) {}
      }
      let detectedRegion = null;
      if (/\bbraco\b.*\besquerd/.test(q) || /\bmse\b/.test(q)) detectedRegion = "MSE";
      else if (/\bbraco\b.*\bdireit/.test(q) || /\bmsd\b/.test(q)) detectedRegion = "MSD";
      else if (/\bperna\b.*\besquerd/.test(q) || /\bmie\b/.test(q)) detectedRegion = "MIE";
      else if (/\bperna\b.*\bdireit/.test(q) || /\bmid\b/.test(q)) detectedRegion = "MID";

      let trqTxt = "Cronometro de torniquete acionado no modulo APH.";
      if (global.AzAphAssist) {
        if (/\b(tempo|status)\b/.test(q) && typeof global.AzAphAssist.getTourniquetState === "function") {
          const stNow = global.AzAphAssist.getTourniquetState();
          trqTxt = stNow.running
            ? ("Torniquete ativo em " + (stNow.region || "MSD") + " ha " + (stNow.formatted || "00:00") + ".")
            : ("Torniquete parado (" + (stNow.formatted || "00:00") + "). Diga Torniquete Aplicado para iniciar.");
        } else if (/\b(zerar|resetar)\b/.test(q) && typeof global.AzAphAssist.resetTourniquetTimer === "function") {
          global.AzAphAssist.resetTourniquetTimer();
          trqTxt = "Cronometro de torniquete zerado.";
        } else if (/\b(pausar|parar|encerrar|finalizar)\b/.test(q) && typeof global.AzAphAssist.stopTourniquetTimer === "function") {
          const stP = global.AzAphAssist.stopTourniquetTimer();
          trqTxt = "Torniquete " + (/\b(encerrar|finalizar)\b/.test(q) ? "encerrado" : "pausado") + " em " + stP.formatted + " (" + stP.region + ").";
        } else if (typeof global.AzAphAssist.startTourniquetTimer === "function") {
          const stS = global.AzAphAssist.startTourniquetTimer(detectedRegion ? { region: detectedRegion } : undefined);
          trqTxt = "Cronometro de torniquete iniciado em " + stS.region + ". Tempo ativo: " + stS.formatted + ".";
        }
      }
      if (typeof global.showView === "function" && global.azimuteCurrentViewId !== "saude") {
        global.showView("saude");
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "aph_tourniquet",
        title: "Torniquete M.A.R.C.H.",
        providerLabel: "CONTROLADOR APH",
        replyText: trqTxt,
        confirmed: [trqTxt],
        inferred: [],
        pending: [],
        actions: [
          { label: "Proximo Passo M.A.R.C.H.", actionId: "aph_march_next" },
          { label: "Abrir Camera APH", actionId: "aph_camera" }
        ]
      };
    }

    if (/\bmetronomo\b/.test(q) && /\b(iniciar|ligar|ativar|parar|pausar|rcp|comecar)\b/.test(q)) {
      if (typeof global.showView === "function") global.showView("saude");
      if (typeof global.azimuteLoadAphModule === "function") {
        try { await global.azimuteLoadAphModule(); } catch (_) {}
      }
      if (typeof global.toggleRcpMetronomeModuleBox === "function") global.toggleRcpMetronomeModuleBox(true);
      if (/\b(parar|pausar)\b/.test(q)) {
        if (typeof global.azStopAllAphMetronomes === "function") global.azStopAllAphMetronomes();
      } else if (typeof global.toggleRcpMetronome === "function") {
        global.toggleRcpMetronome("adult");
      }
      const stopCmd = /\b(parar|pausar)\b/.test(q);
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "aph_metronome",
        title: "Metronomo de RCP",
        providerLabel: "CONTROLADOR APH",
        replyText: stopCmd ? "Metronomo de RCP parado." : "Metronomo de RCP adulto ligado a 110 batimentos por minuto. Ciclo de 2 minutos ativo.",
        confirmed: [stopCmd ? "Metronomo desligado." : "Cadencia 110 BPM / 30:2 iniciada."],
        inferred: [],
        pending: [],
        actions: [{ label: "Ver APH / RCP", toolId: "saude" }]
      };
    }

    // 5) Guiar passos rapidos M.A.R.C.H. offline (M -> A -> R -> C -> H — Fonte Unica AzContracts)
    const marchStepMatch = q.match(/\b(?:etapa|letra|passo)\s+([march])\b/);
    const isBareMarchCmd = /^(?:m\.?a\.?r\.?c\.?h\.?|march|proximo\s*(?:passo|march|m\.?a\.?r\.?c\.?h\.?))$/i.test(q);
    const isMarchGuideCmd = isBareMarchCmd || Boolean(marchStepMatch) || /\b(guiar\s*m\.?a\.?r\.?c\.?h\.?|guiar\s*march|proximo\s*passo\s*(?:m\.?a\.?r\.?c\.?h|march|aph)|sugest(?:ao|oes)\s*(?:de\s*)?(?:aph|m\.?a\.?r\.?c\.?h)|passo\s*a\s*passo\s*(?:aph|m\.?a\.?r\.?c\.?h)|conduta\s*m\.?a\.?r\.?c\.?h)\b/.test(q);
    if (isMarchGuideCmd) {
      const marchSteps = getCanonicalMarchSteps();
      if (marchStepMatch) {
        const idxHit = marchSteps.findIndex(function (s) { return s.code === marchStepMatch[1].toUpperCase(); });
        if (idxHit >= 0) nexoMarchStepIdx = idxHit;
      } else if (/\bproximo\b/.test(q)) {
        nexoMarchStepIdx = (nexoMarchStepIdx + 1) % marchSteps.length;
      } else {
        nexoMarchStepIdx = 0;
      }
      let picked = marchSteps[nexoMarchStepIdx] || marchSteps[0];
      if (global.AzAphAssist && typeof global.AzAphAssist.selectMarchStep === "function") {
        const uiStep = global.AzAphAssist.selectMarchStep(picked.code, { speak: false });
        if (uiStep) picked = uiStep;
      }
      const replySpeech = picked.speechText || picked.speech || picked.body || picked.title;
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "aph_march_guide",
        title: "Guia M.A.R.C.H. (" + picked.code + ")",
        providerLabel: "APH M.A.R.C.H. OFFLINE",
        replyText: replySpeech,
        confirmed: [picked.title, replySpeech],
        inferred: [],
        pending: [],
        actions: [
          { label: "Proximo Passo M.A.R.C.H.", actionId: "aph_march_next" },
          { label: "Iniciar Torniquete", actionId: "aph_tourniquet_start" },
          { label: "Metronomo RCP", actionId: "aph_rcp_toggle" },
          { label: "Abrir Camera APH", actionId: "aph_camera" },
          { label: "Abrir APH", toolId: "saude" }
        ]
      };
    }

    // 6) Rolagem por voz e voltar em qualquer container ativo
    if (/\b(rolar\s*(?:para\s*)?(?:baixo|abaixo)|rola\s*(?:pra\s*|para\s*)?baixo|descer\s*(?:tela|pagina)?|mais\s*abaixo)\b|^descer$/.test(q)) {
      const scDown = performVoiceScroll("down");
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_scroll",
        title: "Rolagem para Baixo",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Descendo a tela (" + scDown.containerId + ").",
        confirmed: ["Rolagem aplicada em " + scDown.containerId],
        inferred: [],
        pending: [],
        actions: []
      };
    }
    if (/\b(rolar\s*(?:para\s*)?(?:cima|acima)|rola\s*(?:pra\s*|para\s*)?cima|subir\s*(?:tela|pagina)?|mais\s*acima)\b|^subir$/.test(q)) {
      const scUp = performVoiceScroll("up");
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_scroll",
        title: "Rolagem para Cima",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Subindo a tela (" + scUp.containerId + ").",
        confirmed: ["Rolagem aplicada em " + scUp.containerId],
        inferred: [],
        pending: [],
        actions: []
      };
    }
    if (/^\s*(?:ir\s+(?:para\s+o\s+)?)?topo(?:\s+da\s+pagina)?\s*$/.test(q) || /\b(subir\s*tudo|inicio\s*da\s*pagina)\b/.test(q)) {
      const scTop = performVoiceScroll("top");
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_scroll",
        title: "Topo da Pagina",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Retornando ao topo (" + scTop.containerId + ").",
        confirmed: ["Topo restaurado em " + scTop.containerId],
        inferred: [],
        pending: [],
        actions: []
      };
    }
    if (/^\s*(?:voltar|retornar|tela\s*anterior|fechar\s*(?:janela|tela|modal))\s*$/.test(q)) {
      const backRes = typeof global.azGoBackNavigation === "function" ? global.azGoBackNavigation() : "back";
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_back",
        title: "Voltar",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Voltando.",
        confirmed: ["Navegacao de retorno: " + backRes],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    // 6b) Controle de tamanho por voz do Visor Integrado ("Tela de TV") + abertura QAPP
    if (/\b(?:visor|tela)\b/.test(q) && /\b(?:aumentar|ampliar|expandir|maior|diminuir|reduzir|compactar|menor|compacto|medio|amplo|cheia|fechar)\b/.test(q) || /^\s*tela\s*cheia\s*$/.test(q)) {
      const evw = global.AzExternalViewer;
      let nextStage = null;
      let replyVisor = "Visor ajustado.";
      if (/\bfechar\b/.test(q)) {
        if (evw && typeof evw.closeInternalViewer === "function") evw.closeInternalViewer();
        replyVisor = "Visor fechado.";
      } else if (/\b(?:cheia|expandir|maximizar|tudo)\b/.test(q)) {
        if (evw && typeof evw.setViewerStage === "function") nextStage = evw.setViewerStage(4);
        replyVisor = "Visor em tela cheia.";
      } else if (/\bcompacto\b/.test(q)) {
        if (evw && typeof evw.setViewerStage === "function") nextStage = evw.setViewerStage(1);
        replyVisor = "Visor em modo compacto.";
      } else if (/\bmedio\b/.test(q)) {
        if (evw && typeof evw.setViewerStage === "function") nextStage = evw.setViewerStage(2);
        replyVisor = "Visor em modo medio.";
      } else if (/\bamplo\b/.test(q)) {
        if (evw && typeof evw.setViewerStage === "function") nextStage = evw.setViewerStage(3);
        replyVisor = "Visor em modo amplo.";
      } else if (/\b(?:diminuir|reduzir|compactar|menor)\b/.test(q)) {
        if (evw && typeof evw.stepViewerStage === "function") nextStage = evw.stepViewerStage(-1);
        replyVisor = "Tamanho do visor reduzido.";
      } else {
        if (evw && typeof evw.stepViewerStage === "function") nextStage = evw.stepViewerStage(1);
        replyVisor = "Tamanho do visor ampliado.";
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_visor_size",
        title: "Visor Integrado",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        stage: nextStage,
        replyText: replyVisor,
        confirmed: [replyVisor],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    if (/\b(?:abrir\s+(?:o\s+)?)?qapp\b/.test(q)) {
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openQapp === "function") {
        global.AzNexos.native.openQapp();
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "native_app_launch",
        title: "QAPP (PMMG)",
        providerLabel: "ABERTURA DIRETA",
        suppressHeadlessHud: true,
        replyText: "Abrindo aplicativo QAPP.",
        confirmed: ["QAPP acionado mantendo sessao do AZIMUTE preservada."],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    // 7) Abertura direta de abas e submodulos por voz (offline)
    let navTarget = null;
    if (/^(?:abrir\s+(?:a\s+|o\s+)?|ir\s+para\s+(?:a\s+|o\s+)?|entrar\s+(?:no|na|em)\s+|mostrar\s+(?:a\s+|o\s+)?)?(?:aba\s+)?(?:aph|saude)\s*$/i.test(q) || /\b(?:abrir\s+(?:o\s+|a\s+)?(?:aba\s+)?(?:aph|saude)|modulo\s*aph)\b/.test(q)) {
      navTarget = { view: "saude", label: "APH / Saude" };
    } else if (/\b(?:abrir\s+(?:a\s+|o\s+)?(?:aba\s+)?(?:hospitais|hospital|rede\s*hospitalar))\b/.test(q)) {
      navTarget = { view: "saude", label: "Hospitais no APH", openBox: "hospitals" };
    } else if (/^(?:abrir\s+(?:o\s+)?|ir\s+para\s+(?:o\s+)?)?(?:aba\s+)?(?:mapa|gps)\s*$/i.test(q) || /\b(?:abrir\s+(?:o\s+)?(?:aba\s+)?(?:mapa|gps))\b/.test(q)) {
      navTarget = { view: "gps", label: "Mapa" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:a\s+)?1a\s*rpm\b/.test(q)) {
      navTarget = { view: "rpm1", label: "1a RPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:a\s+)?2a\s*rpm\b/.test(q)) {
      navTarget = { view: "rpm2", label: "2a RPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:a\s+)?3a\s*rpm\b/.test(q)) {
      navTarget = { view: "rpm3", label: "3a RPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:as?\s+)?especializadas\b/.test(q)) {
      navTarget = { view: "especializadas", label: "Unidades Especializadas" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:o\s+)?18\s*(?:o\s*)?bpm\b/.test(q)) {
      navTarget = { view: "18bpm", label: "18o BPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:o\s+)?34\s*(?:o\s*)?bpm\b/.test(q)) {
      navTarget = { view: "34bpm", label: "34o BPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:o\s+)?5\s*(?:o\s*)?bpm\b/.test(q)) {
      navTarget = { view: "5bpm", label: "5o BPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:o\s+)?1\s*(?:o\s*)?bpm\b/.test(q)) {
      navTarget = { view: "1bpm", label: "1o BPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:o\s+)?41\s*(?:o\s*)?bpm\b/.test(q)) {
      navTarget = { view: "41bpm", label: "41o BPM" };
    } else if (/\b(?:abrir|ir\s+para|mostrar)\s+(?:o\s+)?49\s*(?:o\s*)?bpm\b/.test(q)) {
      navTarget = { view: "49bpm", label: "49o BPM" };
    } else if (/\b(?:abrir\s+(?:as?\s+)?(?:aba\s+)?(?:unidades|batalhoes)|ir\s+para\s+(?:as?\s+)?unidades)\b/.test(q)) {
      navTarget = { view: "regioes", label: "Unidades" };
    } else if (/\b(?:abrir\s+(?:as?\s+)?(?:aba\s+)?(?:ferramentas|funcoes|atalhos)|ir\s+para\s+(?:as?\s+)?(?:ferramentas|funcoes))\b/.test(q)) {
      navTarget = { view: "atalhos", label: "Ferramentas e Funcoes" };
    } else if (/\b(?:abrir\s+(?:a\s+)?(?:aba\s+)?alvos|planejamento\s+de\s+turno|mandados)\b/.test(q)) {
      navTarget = { view: "alvos", label: "ALVOS e Planejamento de Turno" };
    } else if (/\b(?:abrir\s+(?:o\s+|a\s+)?(?:inicio|home|tela\s*inicial|painel\s*inicial)|ir\s+para\s+(?:o\s+)?inicio)\b/.test(q)) {
      navTarget = { view: "home", label: "Inicio" };
    } else if (/\b(?:abrir\s+(?:os?\s+)?(?:estadios|arenas))\b/.test(q)) {
      navTarget = { view: "estadios", label: "Estadios" };
    } else if (/\b(?:abrir\s+(?:os?\s+)?(?:drones|rpas))\b/.test(q)) {
      navTarget = { view: "rpas", label: "Drones RPAS" };
    } else if (/\b(?:abrir\s+(?:os?\s+)?(?:ajustes|configuracoes))\b/.test(q)) {
      navTarget = { view: "configuracoes", label: "Ajustes" };
    } else if (/\b(?:abrir\s+(?:o\s+)?(?:nexo|nomad))\b/.test(q)) {
      navTarget = { view: "nexo", label: "NOMAD" };
    } else if (/\b(?:abrir\s+(?:o\s+)?scanner)\b/.test(q)) {
      if (global.AzPhotoNumbers && typeof global.AzPhotoNumbers.openModal === "function") {
        global.AzPhotoNumbers.openModal();
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_nav",
        title: "Scanner Offline",
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Abrindo Scanner offline.",
        confirmed: ["Modal do Scanner aberto."],
        inferred: [],
        pending: [],
        actions: []
      };
    }

    const imeiMatch = q.match(/\b(?:consultar|validar|checar)\s+imei\s*(\d{14,17})?\b/);
    if (imeiMatch) {
      const rawDigits = String(imeiMatch[1] || "").replace(/\D/g, "");
      if (!rawDigits) {
        if (typeof global.showView === "function") global.showView("atalhos");
        return {
          id: "nx_" + Date.now().toString(36),
          ts: Date.now(),
          query: prompt,
          intent: "imei_lookup",
          title: "Consulta IMEI (Luhn + Portal)",
          providerLabel: "ABORDAGEM OFFLINE",
          replyText: "Informe os 15 digitos ou use o Scanner e a aba Abordagem para validar o IMEI (Luhn), copiar e abrir o portal oficial com CAPTCHA humano.",
          confirmed: ["Validacao Luhn offline ativa antes de abrir portal externo."],
          inferred: [],
          pending: [],
          actions: [{ label: "Abrir Abordagem / IMEI", toolId: "atalhos" }]
        };
      }
      const luhnRes = (global.AzPhotoNumbers && typeof global.AzPhotoNumbers.lookupImeiWithLuhnAndCopy === "function")
        ? await global.AzPhotoNumbers.lookupImeiWithLuhnAndCopy(rawDigits, null, { openPortal: true })
        : { ok: false, validLuhn: false, imei: rawDigits, message: "Modulo IMEI indisponivel." };
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "imei_lookup",
        title: luhnRes.ok ? ("IMEI Valido (Luhn OK): " + luhnRes.imei) : ("IMEI Invalido: " + rawDigits),
        providerLabel: "LUHN + PORTAL ANATEL",
        replyText: luhnRes.message || (luhnRes.ok ? "IMEI validado e copiado." : "IMEI invalido."),
        confirmed: [luhnRes.message || luhnRes.imei],
        inferred: [],
        pending: [],
        actions: luhnRes.ok ? [] : [{ label: "Abrir Scanner IMEI", actionId: "open_scanner" }]
      };
    }

    if (navTarget) {
      if (typeof global.showView === "function") global.showView(navTarget.view);
      if (navTarget.view === "saude" && typeof global.azimuteLoadAphModule === "function") {
        try {
          await global.azimuteLoadAphModule();
          if (navTarget.openBox === "hospitals" && typeof global.toggleSaudeSmartHospitalBox === "function") {
            global.toggleSaudeSmartHospitalBox(true);
          }
        } catch (_) {}
      } else if (typeof global.azimuteLoadViewModule === "function") {
        try { await global.azimuteLoadViewModule(navTarget.view); } catch (_) {}
      }
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: prompt,
        intent: "ui_nav",
        title: "Aba " + navTarget.label,
        providerLabel: "CONTROLADOR OFFLINE",
        suppressHeadlessHud: true,
        replyText: "Abrindo " + navTarget.label + ".",
        confirmed: ["Tela ativa alterada para: " + navTarget.view],
        inferred: [],
        pending: [],
        actions: navTarget.view === "saude"
          ? [
              { label: "Guia M.A.R.C.H.", actionId: "aph_march_next" },
              { label: "Abrir Camera APH", actionId: "aph_camera" },
              { label: "Ligar SAMU 192", actionId: "samu_call" }
            ]
          : [{ label: "Conferir Endereco", actionId: "big_qth" }]
      };
    }

    return null;
  }

  async function runOfflineInterpret(rawInput, opts) {
    const prompt = String(rawInput || "").trim();
    const q = norm(prompt);
    const online = typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;
    const pos = readLivePosition();
    const liveQth = readLiveQthSummary(pos);

    const result = {
      id: "nx_" + Date.now().toString(36),
      ts: Date.now(),
      query: prompt,
      intent: "geral",
      title: "NEXO",
      providerLabel: (opts && opts.providerLabel) || "NEXO Copiloto",
      replyText: "",
      confirmed: [],
      inferred: [],
      pending: [],
      actions: []
    };

    if (!q) {
      result.title = "NEXO Pronto";
      result.confirmed.push("QTH atual: " + liveQth.street + " | Hospital: " + liveQth.hospital);
      result.replyText = "QTH atual: " + liveQth.street + ". Sistema pronto para comandos de voz, rotas, hospitais, especificacoes RPAS M3E, codigo Q, unidades e buscas na web.";
      result.actions.push({ label: "Abrir Mapa", toolId: "gps" });
      result.actions.push({ label: "Planejar Deslocamento", toolId: "deslocamento" });
      return result;
    }

    if (isShortAckOrGreeting(prompt)) {
      const ack = buildShortAckEntry(prompt);
      result.intent = ack.intent;
      result.title = ack.title;
      result.providerLabel = ack.providerLabel;
      result.replyText = ack.replyText;
      result.confirmed.push(ack.confirmed[0]);
      return result;
    }

    if (global.AzCatalog && typeof global.AzCatalog.isScopeOrIdentityQuery === "function" && global.AzCatalog.isScopeOrIdentityQuery(prompt)) {
      return buildScopeCapabilitiesEntry(prompt);
    }

    if (global.AzCatalog && typeof global.AzCatalog.isAphProtocolQuery === "function" && global.AzCatalog.isAphProtocolQuery(prompt)) {
      return buildStrictAphEntry(prompt);
    }

    if (opts && opts.missionDossier) {
      return buildMissionResultEntry(prompt, opts.missionDossier, result.providerLabel);
    }

    if (/\b(?:minhas?\s+notas|notas\s+salvas|listar\s+anotacoes|o\s+que\s+salvei)\b/.test(q)) {
      const notes = loadSavedNotes();
      result.intent = "saved_notes";
      result.title = "Notas Salvas (" + notes.length + ")";
      if (!notes.length) {
        result.replyText = "Nenhuma nota salva localmente ainda.";
      } else {
        result.confirmed = notes.slice(0, 5).map(function (n) { return n.title + ": " + n.text.slice(0, 140); });
        result.replyText = "Notas salvas no aparelho (" + notes.length + "): " + result.confirmed.join(" | ");
      }
      return result;
    }

    if (global.AzNexo && typeof global.AzNexo.parseMissionIntent === "function" && global.AzNexo.parseMissionIntent(prompt)) {
      try {
        const dossier = await global.AzNexo.executeMissionSkill(prompt, { online: online });
        if (dossier) return buildMissionResultEntry(prompt, dossier, result.providerLabel);
      } catch (_) {}
    }

    if (/\b(onde\s+(fica|esta|acho|abro|encontro)|como\s+(uso|usa|funciona|abre|faco)|qual\s+caminho|me\s+mostra\s+onde)\b/.test(q) && global.AzCatalog && typeof global.AzCatalog.findTools === "function") {
      const catHits = global.AzCatalog.findTools(prompt);
      if (catHits && catHits.length) {
        const top = catHits[0];
        result.intent = "catalog_help";
        result.title = top.name;
        result.confirmed.push("Onde encontrar: " + top.location);
        result.inferred.push(top.howToUse);
        result.replyText = top.name + " fica em " + top.location + ". " + top.howToUse;
        catHits.slice(0, 3).forEach(function (tool) {
          result.actions.push({ label: "Abrir " + tool.name.split("(")[0].trim(), toolId: tool.id });
        });
        return result;
      }
    }

    const isExplicitSentidoOrQth = /\b(onde\s+estou|meu\s+qth|qual\s+(?:o\s+|meu\s+)?sentido|sentido(?:\s+de)?\s+deslocamento|meu\s+rumo|qual\s+direcao|proximo\s+bairro)\b/.test(q) || q === "sentido";
    if (isExplicitSentidoOrQth && !/\b(?:para|pra)\s+[a-z]{3,}/.test(q)) {
      result.intent = "live_qth";
      result.title = "QTH & Sentido de Deslocamento (Offline)";
      result.providerLabel = "MODO LOCAL";
      const coordTxt = (typeof pos.lat === "number" && typeof pos.lon === "number")
        ? (pos.lat.toFixed(5) + ", " + pos.lon.toFixed(5))
        : "GPS sincronizando";
      const senseLine = liveQth.courseSummary || liveQth.sentidoVia || "Parado / sem deslocamento ativo";
      result.confirmed = [
        "QTH: " + liveQth.street,
        "Sentido: " + senseLine,
        liveQth.proxBairro ? ("Prox. bairro: " + liveQth.proxBairro) : ("Area/Rede: " + liveQth.area),
        "Coords: " + coordTxt
      ];
      const spokenSense = liveQth.moving && liveQth.courseSummary
        ? (" | " + liveQth.courseSummary.replace(/\(\s*0*(\d+)°\s*\)/g, "azimute $1 graus").replace(/\bPROX\./g, "proximo ao bairro"))
        : (liveQth.proxBairro ? (" | Parado, proximo ao bairro " + liveQth.proxBairro) : "");
      result.replyText = "QTH atual: " + liveQth.street + spokenSense + " | Area: " + liveQth.area + ".";
      result.actions.push({ label: "Abrir Mapa", toolId: "gps" });
      result.actions.push({ label: "Rota Hospital", actionId: "rota_hospital", toolId: "saude" });
      return result;
    }

    if (/viaj|viagem|desloc|ir para|ir pra|rota para|estrada|pedagi|combustiv/.test(q)) {
      if (global.AzNexo && typeof global.AzNexo.executeMissionSkill === "function") {
        try {
          const fallbackDossier = await global.AzNexo.executeMissionSkill(prompt, { online: online });
          if (fallbackDossier) return buildMissionResultEntry(prompt, fallbackDossier, result.providerLabel);
        } catch (_) {}
      }
      result.intent = "deslocamento";
      const destCity = extractDestinationCity(prompt);
      if (!destCity) {
        result.title = "Definir Destino";
        result.replyText = "Informe cidade ou endereco de destino para calcular rota, paradas e apoio regional.";
        result.actions.push({ label: "Abrir Planejador", toolId: "deslocamento" });
        return result;
      }
      result.title = "Deslocamento -> " + destCity;
      result.replyText = "Destino identificado: " + destCity + ". Planejador pronto abaixo.";
      result.actions.push({ label: "Abrir Deslocamento (" + destCity + ")", toolId: "deslocamento", arg: destCity });
      return result;
    }

    // Skill offline: Conversor de Radio Motorola <-> Baofeng UV-5R
    if (/\b(radio|baofeng|motorola|canal\s*\d+|subtom|ctcss|dcs|frequencia)\b/.test(q)) {
      const mCh = q.match(/canal\s*(\d{1,2})|\bch\s*(\d{1,2})/i);
      const mSub = q.match(/(?:subtom|codigo|code|sub)\s*(\d{1,3})/i);
      const chNum = mCh ? parseInt(mCh[1] || mCh[2], 10) : null;
      const subNum = mSub ? parseInt(mSub[1], 10) : 0;
      const lookup = global.AzRadioLookup || {
        CHANNELS: {
          1: "462.5625", 2: "462.5875", 3: "462.6125", 4: "462.6375", 5: "462.6625",
          6: "462.6875", 7: "462.7125", 8: "467.5625", 9: "467.5875", 10: "467.6125",
          11: "467.6375", 12: "467.6625", 13: "467.6875", 14: "467.7125", 15: "462.5500",
          16: "462.5750", 17: "462.6000", 18: "462.6250", 19: "462.6500", 20: "462.6750",
          21: "462.7000", 22: "462.7250", 23: "467.5500", 24: "467.5750", 25: "467.6000",
          26: "467.6250"
        }
      };
      if (chNum && chNum >= 1 && chNum <= 26 && lookup.CHANNELS && lookup.CHANNELS[chNum]) {
        const freq = lookup.CHANNELS[chNum];
        const subInfo = typeof lookup.describeCode === "function" ? lookup.describeCode(subNum) : { val: subNum ? String(subNum) : "OFF", detail: "Menus 10-13" };
        result.intent = "radio_converter";
        result.title = "Radio • Canal " + chNum + " -> " + freq + " MHz";
        result.confirmed.push("Baofeng UV-5R: " + freq + " MHz | Subtom: " + subInfo.detail);
        result.replyText = "Canal " + chNum + " Motorola" + (subNum ? (" subtom " + subNum) : "") + " corresponde a " + freq + " MHz no Baofeng (" + subInfo.val + ").";
      } else {
        result.intent = "radio_converter";
        result.title = "Conversor de Radio (Motorola <-> Baofeng)";
        result.replyText = "Conversor Motorola para Baofeng UV-5R ativo offline (canais 1 a 26). Informe o numero do canal ou abra o conversor abaixo.";
      }
      result.actions.push({ label: "Abrir Conversor Radio", toolId: "radio" });
      return result;
    }

    // Skill offline: Controle de Sala PTT / Equipe
    if (/\b(sala\s*(?:de)?\s*equipe|canal\s*(?:de)?\s*voz|ptt|radio\s*ptt|equipe\s*conectada|entrar\s*na\s*sala|sair\s*da\s*sala)\b/.test(q)) {
      const tac = (global.AzTac && global.AzTac.tac) || global.azTacState || {};
      const connected = Boolean(tac.roomCode);
      const peers = tac.teammates ? Object.keys(tac.teammates).length : 0;
      result.intent = "ptt_room";
      result.title = connected ? ("Sala Ativa • " + tac.roomCode) : "Radio / Sala de Equipe";
      result.confirmed.push(connected ? ("Conectado na sala " + tac.roomCode + " (" + (peers + 1) + " membro(s))") : "Nenhuma sala conectada no momento.");
      result.replyText = connected
        ? ("Sala " + tac.roomCode + " ativa com " + (peers + 1) + " integrante(s). Botao PTT disponivel.")
        : "Radio de equipe desconectado. Painel de Salas disponivel abaixo.";
      result.actions.push({ label: "Abrir Sala / Radio PTT", actionId: "open_team_comms" });
      return result;
    }

    // Skill offline: Jurisdicao / Batalhao / Unidade / Bairro / Via PMMG local
    if (/\b(batalhao|bpm|cia|companhia|jurisdicao|atende|unidade|comand|quartel)\b/.test(q)) {
      const dbDirectHit = queryLocalUnitsAndStreetsOffline(prompt);
      if (dbDirectHit) {
        result.intent = "unidades_offline";
        result.title = dbDirectHit.title;
        result.providerLabel = "MODO LOCAL";
        result.confirmed = dbDirectHit.confirmed;
        result.replyText = dbDirectHit.reply;
        result.actions.push({ label: "Abrir Unidades PMMG", toolId: dbDirectHit.toolId || "regioes" });
        return result;
      }
      result.intent = "unidades";
      result.title = "Consulta de Unidade / Jurisdicao";
      let unitSummary = "";
      if (global.AzDeslocamento && typeof global.AzDeslocamento.findCityProfile === "function") {
        const cleanCity = extractDestinationCity(prompt) || prompt;
        const prof = global.AzDeslocamento.findCityProfile(cleanCity);
        if (prof && prof.unit) {
          unitSummary = prof.nome + ": " + prof.unit + (prof.hospital ? (" | Ref. Saude: " + prof.hospital) : "");
        }
      }
      if (!unitSummary && liveQth && liveQth.area && liveQth.area !== "--") {
        unitSummary = "Area atual do QTH (" + liveQth.street + "): " + liveQth.area;
      }
      if (unitSummary) {
        result.confirmed.push(unitSummary);
        result.replyText = unitSummary + ".";
      } else {
        result.replyText = "Unidade nao localizada pelo nome informado; arvore completa disponivel em Unidades.";
      }
      result.actions.push({ label: "Abrir Unidades PMMG", toolId: "regioes" });
      return result;
    }

    // Skill offline: Diagnostico do Sistema e Pacotes Offline
    if (/\b(diagnostico|status\s*sistema|pacotes\s*offline|saude\s*sistema|cache\s*offline)\b/.test(q)) {
      const alerts = await computeSystemHealthAlerts();
      let pkgMsg = "Pacotes offline verificados.";
      if (global.AzNexo && typeof global.AzNexo.verifyOfflinePackages === "function") {
        try {
          const pkg = await global.AzNexo.verifyOfflinePackages();
          pkgMsg = "Shards: " + (pkg.shardsCount || 0) + " | PMTiles: " + (pkg.pmtilesCount || 0);
        } catch (_) {}
      }
      result.intent = "system_diag";
      result.title = "Diagnostico AZIMUTE";
      result.confirmed = alerts.map(function (a) { return a.text; }).concat([pkgMsg]);
      result.replyText = "Diagnostico: " + result.confirmed.join(" | ") + ".";
      result.actions.push({ label: "Abrir Ajustes / Cache", toolId: "configuracoes" });
      return result;
    }

    if (/hospital|emerg|socorro|ferid|upa|joao|odilon|cruz/.test(q)) {
      result.intent = "hospital";
      result.title = "Apoio Hospitalar";
      let hospTxt = "Hospital indicado: " + liveQth.hospital;
      if (typeof global.evaluateAzimuteHospitalRanking === "function") {
        try {
          const ev = global.evaluateAzimuteHospitalRanking(pos.lat, pos.lon);
          if (ev && ev.indicated) {
            hospTxt = ev.indicated.nome + " (~" + ev.indicated.roadKmStr + " km • ~" + ev.indicated.mins + " min)";
          }
        } catch (_) {}
      }
      result.confirmed.push("Hospital indicado: " + hospTxt);
      result.replyText = "Hospital indicado a partir do QTH atual: " + hospTxt + ".";
      result.actions.push({
        label: "Rota Hospital Agora",
        actionId: "rota_hospital",
        toolId: "saude",
        run: function () { if (typeof global.azOpenHospitalQuickRoute === "function") global.azOpenHospitalQuickRoute("nexo_orchestrator"); }
      });
      result.actions.push({ label: "Abrir APH", toolId: "saude" });
      return result;
    }

    if (/estadi|mineir|arena|mrv|independ|jogo|portao|torcid|evento/.test(q)) {
      result.intent = "estadios";
      result.title = "Estadios e Arenas";
      result.confirmed.push("Croquis offline carregados: Mineirao, Arena MRV e Independencia.");
      result.replyText = "Croquis offline carregados para Mineirao, Arena MRV e Independencia.";
      result.actions.push({ label: "Abrir Estadios", toolId: "estadios" });
      return result;
    }

    if (/drone|rpas|mavic|voo|vento|rajada|simulador|recon|m3e|m3t|foto/.test(q)) {
      result.intent = "recon_drone";
      result.title = "Drones / RPAS (Mavic 3 Enterprise)";
      result.confirmed.push("Aeronave: DJI Mavic 3 Enterprise (M3E) | Prefixo PP-373745025 | S/N 1581F5FHD233T00DH581 | Vento max 12 m/s (~43 km/h) | Autonomia 45 min | Sem protecao IP para chuva.");
      result.replyText = "Frota RPAS: DJI Mavic 3 Enterprise (M3E), prefixo PP-373745025, transmissao O3 Enterprise ate 15 km FCC / 8 km CE, zoom hibrido 56x (optico 7x), resistencia ao vento 12 m/s e autonomia de 45 min, sem protecao IP para chuva.";
      result.actions.push({ label: "Abrir Drones / RPAS", toolId: "rpas" });
      return result;
    }

    if (global.AzCatalog && typeof global.AzCatalog.findTools === "function") {
      const hits = global.AzCatalog.findTools(prompt);
      if (hits && hits.length) {
        const top = hits[0];
        result.intent = "catalog_help";
        result.title = top.name;
        result.confirmed.push("Onde encontrar: " + top.location);
        result.replyText = top.name + " (" + top.purpose + ") fica em " + top.location + ".";
        hits.slice(0, 2).forEach(function (tool) {
          result.actions.push({ label: "Abrir " + tool.name.split("(")[0].trim(), toolId: tool.id });
        });
        return result;
      }
    }

    // Skill offline: Codigo Q especifico / Alfabeto fonetico
    const matchedQKeys = Object.keys(OFFLINE_Q_CODES).filter(function (code) {
      return new RegExp("\\b" + code + "\\b").test(q);
    });
    if (matchedQKeys.length || /\b(codigo\s*q|alfabeto\s*fonetico|otan)\b/.test(q)) {
      result.intent = "codigo_q";
      result.title = matchedQKeys.length ? ("Codigo Q • " + matchedQKeys.map(function (k) { return k.toUpperCase(); }).join(", ")) : "Codigo Q Operacional";
      result.providerLabel = "MODO LOCAL";
      const items = matchedQKeys.length
        ? matchedQKeys.map(function (k) { return OFFLINE_Q_CODES[k]; })
        : ["QAP (Na escuta)", "QRV (Pronto)", "QSL (Confirmado)", "QTH (Endereco/Local)", "QTI (Destino)", "QTR (Hora)", "QRA (Operador)"];
      result.confirmed = items.slice(0, 4);
      result.replyText = items.slice(0, 4).join(" | ");
      result.actions.push({ label: "Abrir Codigo Q", toolId: "atalhos" });
      return result;
    }

    // Skill offline: Posicao atual / QTH / Rua / Bairro / Rede GPS local / Sentido
    if (/\b(onde\s+estou|meu\s+qth|sentido|rumo|proximo\s+bairro|qual\s+(?:a\s+|o\s+)?(?:rua|bairro|via|local|area|rede|unidade|setor)|localizacao\s+atual|posicao\s+atual|coordenada)\b/.test(q)) {
      result.intent = "live_qth";
      result.title = "QTH & Setor Atual (Offline)";
      result.providerLabel = "MODO LOCAL";
      const coordTxt = (typeof pos.lat === "number" && typeof pos.lon === "number")
        ? (pos.lat.toFixed(5) + ", " + pos.lon.toFixed(5))
        : "GPS sincronizando";
      const senseLine = liveQth.courseSummary || liveQth.sentidoVia || "Estacionario";
      result.confirmed = [
        "QTH: " + liveQth.street,
        "Sentido: " + senseLine,
        "Area/Rede: " + liveQth.area,
        "Hospital Ref.: " + liveQth.hospital,
        "Coords: " + coordTxt
      ];
      result.replyText = "QTH atual: " + liveQth.street + (liveQth.courseSummary ? (" | " + liveQth.courseSummary) : "") + " | Area: " + liveQth.area + " | Hospital mais proximo: " + liveQth.hospital + ".";
      result.actions.push({ label: "Abrir Mapa", toolId: "gps" });
      result.actions.push({ label: "Rota Hospital", actionId: "rota_hospital", toolId: "saude" });
      return result;
    }

    // Skill offline: Busca em toda a base de Unidades, Companhias, Bairros, Ruas, Abastecimento e Orgaos (RMBH)
    const unitDbHit = queryLocalUnitsAndStreetsOffline(prompt);
    if (unitDbHit) {
      result.intent = "unidades_offline";
      result.title = unitDbHit.title;
      result.providerLabel = "MODO LOCAL";
      result.confirmed = unitDbHit.confirmed;
      result.replyText = unitDbHit.reply;
      result.actions.push({ label: "Abrir Unidades PMMG", toolId: unitDbHit.toolId || "regioes" });
      return result;
    }

    if (global.AzCatalog && typeof global.AzCatalog.getRagContextForQuery === "function") {
      const ragHit = global.AzCatalog.getRagContextForQuery(prompt, { qth: liveQth, pos: pos });
      if (ragHit) {
        const cleanLines = String(ragHit).split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean);
        result.intent = "catalog_rag";
        result.title = "Base Interna AZIMUTE";
        result.providerLabel = "MODO LOCAL";
        result.confirmed = cleanLines.slice(0, 4);
        result.replyText = cleanLines.slice(0, 3).join(" | ");
        return result;
      }
    }

    // Online Open Web Search fallback apenas quando usuario perguntar algo externo e houver rede
    if (online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchLiveWebSearch === "function") {
      try {
        const webHit = await global.AzNexoCentral.fetchLiveWebSearch(prompt);
        if (webHit && webHit.ok && webHit.summary) {
          result.intent = "web_search";
          result.title = webHit.title || "Pesquisa Web";
          result.providerLabel = "NEXO Web (" + (webHit.sourceLabel || "Web") + ")";
          result.confirmed.push(webHit.summary);
          if (webHit.sourceUrl) result.confirmed.push("Fonte: " + webHit.sourceUrl);
          result.replyText = webHit.summary;
          return result;
        }
      } catch (_) {}
    }

    result.intent = "local_assist";
    result.title = "NEXO Offline Operacional";
    result.providerLabel = "MODO LOCAL";
    result.confirmed = [
      "QTH: " + liveQth.street + " | Rede: " + liveQth.area,
      "Base offline ativa: Unidades/Bairros/Vias PMMG, APH M.A.R.C.H., Hospitais, Drones M3E, Radio e Rotas."
    ];
    result.replyText = "Base offline AZIMUTE pronta. QTH atual: " + liveQth.street + " (" + liveQth.area + "). Informe nome de bairro, rua, unidade PMMG (ex.: 18º BPM, 131ª Cia), protocolo APH M.A.R.C.H., canal de radio, drone M3E ou destino para planejamento offline.";
    result.actions.push({ label: "Mapa Tatico", toolId: "gps" });
    result.actions.push({ label: "Unidades PMMG", toolId: "regioes" });
    result.actions.push({ label: "APH M.A.R.C.H.", toolId: "saude" });
    result.actions.push({ label: "Ajustes > Perfil IA", actionId: "connect_ai", run: function () { toggleAiConfigPanel(true); } });
    return result;
  }

  async function interpretAndExecute(rawInput, opts) {
    const params = opts || {};
    const prompt = String(rawInput || "").trim();
    const qNormClean = stripWakePrefixNorm(norm(prompt));
    const effectivePrompt = qNormClean || prompt;
    const pos = readLivePosition();
    const liveQth = readLiveQthSummary(pos);
    const online = typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;

    if (prompt && isShortAckOrGreeting(effectivePrompt)) {
      return buildShortAckEntry(prompt);
    }

    if (prompt && global.AzCatalog && typeof global.AzCatalog.isScopeOrIdentityQuery === "function" && global.AzCatalog.isScopeOrIdentityQuery(effectivePrompt)) {
      return buildScopeCapabilitiesEntry(prompt);
    }

    if (prompt) {
      const voiceCtrlRes = await tryHandleOfflineVoiceControl(prompt, pos, liveQth);
      if (voiceCtrlRes) return voiceCtrlRes;
    }

    if (prompt && global.AzCatalog && typeof global.AzCatalog.isAphProtocolQuery === "function" && global.AzCatalog.isAphProtocolQuery(effectivePrompt)) {
      return buildStrictAphEntry(effectivePrompt);
    }

    if (prompt) {
      const followUp = await detectFollowUpNavCommand(prompt);
      if (followUp) return followUp;
    }

    let missionDossier = null;
    if (prompt && global.AzNexo && typeof global.AzNexo.parseMissionIntent === "function" && global.AzNexo.parseMissionIntent(prompt)) {
      try {
        missionDossier = await global.AzNexo.executeMissionSkill(prompt, { online: online });
      } catch (_) {}
    }

    let internalRagContext = missionDossier ? missionDossier.promptContext : "";
    if (!internalRagContext && prompt && global.AzCatalog && typeof global.AzCatalog.getRagContextForQuery === "function") {
      internalRagContext = global.AzCatalog.getRagContextForQuery(prompt, { qth: liveQth, pos: pos }) || "";
    }

    if ((prompt || params.audioBlob) && global.AzNexoAi && typeof global.AzNexoAi.askAi === "function") {
      const brain = global.AzNexoAi.getActiveBrainProvider();
      if (brain !== "offline") {
        const aiRes = await global.AzNexoAi.askAi({
          prompt: prompt,
          audioBlob: params.audioBlob,
          audioMime: params.audioMime,
          missionDossier: internalRagContext,
          context: { street: liveQth.street, area: liveQth.area, hospital: liveQth.hospital, lat: pos.lat, lon: pos.lon },
          history: loadConversationLog().slice(-4)
        });
        if (aiRes && aiRes.ok) {
          transientLocalFallbackMode = false;
          transientFallbackReason = "";
          syncBrainStatusBadge();
          return {
            id: "nx_" + Date.now().toString(36),
            ts: Date.now(),
            query: prompt || aiRes.transcript || "(Comando de Voz)",
            intent: missionDossier ? "deslocamento" : "ai_chat",
            title: missionDossier ? ("Missao -> " + missionDossier.navPayload.destName) : (aiRes.providerLabel || "NEXO IA"),
            providerLabel: aiRes.providerLabel || "IA Conectada",
            replyText: dedupeReplyText(aiRes.text),
            confirmed: missionDossier ? missionDossier.confirmed : (Array.isArray(aiRes.sources) && aiRes.sources.length ? aiRes.sources : [aiRes.text]),
            inferred: [],
            pending: [],
            actions: mergeActions(missionDossier ? missionDossier.actions : [], aiRes.actions || [])
          };
        }
        if (aiRes && aiRes.reason && aiRes.reason !== "offline" && aiRes.reason !== "no_key") {
          if (missionDossier) {
            transientLocalFallbackMode = true;
            transientFallbackReason = aiRes.reason;
            syncBrainStatusBadge();
            return buildMissionResultEntry(
              prompt,
              missionDossier,
              "MODO LOCAL",
              [{ label: "Ajustes > Perfil IA", actionId: "connect_ai", run: function () { toggleAiConfigPanel(true); } }]
            );
          }
          const localFallback = await runOfflineInterpret(prompt, params);
          const hasLocalTool = Boolean(localFallback && localFallback.intent !== "pesquisa_externa" && localFallback.intent !== "local_assist" && localFallback.intent !== "geral");
          if (hasLocalTool || (localFallback && localFallback.intent === "web_search") || internalRagContext) {
            transientLocalFallbackMode = true;
            transientFallbackReason = aiRes.reason;
            syncBrainStatusBadge();
            const fallbackReply = (hasLocalTool || (localFallback && localFallback.intent === "web_search"))
              ? localFallback.replyText
              : String(internalRagContext).split(/\n+/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 3).join(" | ");
            return {
              id: "nx_" + Date.now().toString(36),
              ts: Date.now(),
              query: prompt || "(Comando de Voz)",
              intent: hasLocalTool ? localFallback.intent : ((localFallback && localFallback.intent === "web_search") ? "web_search" : "catalog_rag"),
              title: (localFallback && hasLocalTool ? localFallback.title : "Base Interna AZIMUTE"),
              providerLabel: "MODO LOCAL",
              replyText: fallbackReply,
              confirmed: (localFallback && Array.isArray(localFallback.confirmed) && localFallback.confirmed.length)
                ? localFallback.confirmed
                : String(internalRagContext || "").split(/\n+/).filter(Boolean).slice(0, 4),
              inferred: [],
              pending: [],
              actions: (localFallback && Array.isArray(localFallback.actions)) ? localFallback.actions : []
            };
          }
          if (aiRes.isRateLimit) {
            transientLocalFallbackMode = true;
            transientFallbackReason = aiRes.reason;
            syncBrainStatusBadge();
            return {
              id: "nx_" + Date.now().toString(36),
              ts: Date.now(),
              query: prompt || "(Comando de Voz)",
              intent: "local_rate_limit",
              transientOnly: true,
              title: "Modo Offline Local (IA Opcional em Cooldown)",
              providerLabel: "MODO LOCAL",
              replyText: "IA opcional atingiu limite de requisicoes (cooldown 60s). Consultas de RPAS M3E, hospitais, unidades, codigo Q, APH e rotas seguem ativas offline.",
              confirmed: ["Cooldown automatico de 60s ativado apos HTTP 429."],
              inferred: [],
              pending: ["Aguarde 60s ou siga no Modo Offline Local."],
              actions: [
                { label: "Tentar Novamente", actionId: "retry_prompt", arg: prompt },
                { label: "Ajustes > Perfil IA", actionId: "connect_ai", run: function () { toggleAiConfigPanel(true); } }
              ]
            };
          }
          transientLocalFallbackMode = false;
          transientFallbackReason = "";
          syncBrainStatusBadge();
          const actions = [
            {
              label: "Ajustes > Perfil IA",
              actionId: "connect_ai",
              run: function () { toggleAiConfigPanel(true); }
            },
            {
              label: "Tentar Novamente",
              actionId: "retry_prompt",
              arg: prompt
            },
            {
              label: "Usar Modo Offline",
              actionId: "switch_offline_mode",
              run: function () {
                if (global.AzNexoAi && typeof global.AzNexoAi.saveConfig === "function") {
                  global.AzNexoAi.saveConfig({ provider: "offline" });
                  transientLocalFallbackMode = false;
                  transientFallbackReason = "";
                  syncBrainStatusBadge();
                  if (typeof global.showToast === "function") global.showToast("NEXO alternado para Modo Offline Local.");
                }
              }
            }
          ];
          return {
            id: "nx_" + Date.now().toString(36),
            ts: Date.now(),
            query: prompt || "(Comando de Voz)",
            intent: "ai_error",
            transientOnly: true,
            title: "IA Opcional Indisponivel",
            providerLabel: "MODO LOCAL",
            replyText: "Chave opcional nao respondeu (" + aiRes.reason + "). O Modo Offline Local segue operacional.",
            confirmed: [aiRes.reason],
            inferred: [],
            pending: ["Confira a chave em Ajustes > Perfil IA ou clique em Usar Modo Offline."],
            actions: actions
          };
        }
      }
    }

    if (!prompt && params.audioBlob) {
      return {
        id: "nx_" + Date.now().toString(36),
        ts: Date.now(),
        query: "(Comando de Voz)",
        intent: "offline_voice_hint",
        transientOnly: true,
        title: "Entrada de Texto Offline",
        providerLabel: "MODO LOCAL",
        replyText: "Audio capturado sem transcricao de voz no aparelho. Digite o comando ou termo (rua, bairro, batalhao, APH, M3E) para consulta 100% offline.",
        confirmed: ["Base offline do AZIMUTE disponivel por texto sem internet e sem chave externa."],
        inferred: [],
        pending: [],
        actions: [
          { label: "Abrir Mapa", toolId: "gps" },
          { label: "Unidades PMMG", toolId: "regioes" }
        ]
      };
    }

    return runOfflineInterpret(prompt, Object.assign({}, params, { missionDossier: missionDossier }));
  }

  function formatReplySpeechText(res) {
    if (!res) return "";
    if (res.replyText) return dedupeReplyText(res.replyText);
    const parts = [res.title];
    if (res.confirmed && res.confirmed.length) parts.push(res.confirmed[0]);
    if (res.inferred && res.inferred.length) parts.push(res.inferred[0]);
    return dedupeReplyText(parts.join(". "));
  }

  function executeActionObj(act) {
    if (!act) return;
    if (typeof act.run === "function") { act.run(); return; }
    const aid = String(act.actionId || "").toLowerCase();
    const navMatch = aid.match(/^nav_(google_maps|waze|apple_maps|mapa|azimute)$/);
    if (navMatch) {
      const payload = parseMissionActionPayload(act.arg);
      if (typeof global.azOpenNavigationTarget === "function") {
        global.azOpenNavigationTarget(navMatch[1], payload);
      } else if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openNavigationTarget === "function") {
        global.AzNexos.native.openNavigationTarget(navMatch[1], payload);
      }
      return;
    }
    if (aid === "prepare_mission_offline") {
      const payload = parseMissionActionPayload(act.arg);
      if (global.AzNexo && typeof global.AzNexo.prepareMissionOffline === "function") {
        if (typeof global.showToast === "function") global.showToast("Baixando base e corredor offline...");
        global.AzNexo.prepareMissionOffline(payload).then(function (pr) {
          if (typeof global.showToast === "function") {
            global.showToast(pr && pr.ok
              ? ("Base offline gravada (" + (pr.tilesQueued || 0) + " blocos / ~" + (pr.estMb || 0) + " MB) para " + ((payload && payload.destName) || "destino") + ".")
              : "Nao foi possivel gravar a base offline agora.");
          }
        });
      }
      return;
    }
    if (aid === "save_tactical_note") {
      let noteData = null;
      try { noteData = act.arg ? JSON.parse(act.arg) : null; } catch (_) {}
      const pos = readLivePosition();
      const qth = readLiveQthSummary();
      const saved = saveTacticalNoteRecord({
        title: (noteData && noteData.title) || "Registro NEXO",
        text: (noteData && noteData.text) || String(act.arg || ""),
        qth: qth.street,
        lat: pos.lat,
        lon: pos.lon
      });
      if (typeof global.showToast === "function") {
        global.showToast(saved ? "Salvo nas notas offline do aparelho." : "Nada para salvar.");
      }
      return;
    }
    if (aid === "aph_camera") {
      if (typeof global.azOpenAphCamera === "function") global.azOpenAphCamera();
      return;
    }
    if (aid === "aph_camera_capture") {
      if (global.AzAphAssist && typeof global.AzAphAssist.capturePhotoToCase === "function") global.AzAphAssist.capturePhotoToCase();
      return;
    }
    if (aid === "aph_march_next") {
      if (typeof global.showView === "function" && global.azimuteCurrentViewId !== "saude") global.showView("saude");
      const loader = typeof global.azimuteLoadAphModule === "function" ? global.azimuteLoadAphModule() : Promise.resolve();
      loader.then(function () {
        if (global.AzAphAssist && typeof global.AzAphAssist.nextMarchStep === "function") {
          global.AzAphAssist.nextMarchStep({ speak: true });
        }
      });
      return;
    }
    if (aid === "aph_tourniquet_start") {
      if (typeof global.showView === "function" && global.azimuteCurrentViewId !== "saude") global.showView("saude");
      const loader = typeof global.azimuteLoadAphModule === "function" ? global.azimuteLoadAphModule() : Promise.resolve();
      loader.then(function () {
        if (global.AzAphAssist && typeof global.AzAphAssist.startTourniquetTimer === "function") {
          global.AzAphAssist.startTourniquetTimer();
        }
      });
      return;
    }
    if (aid === "aph_rcp_toggle") {
      if (typeof global.showView === "function" && global.azimuteCurrentViewId !== "saude") global.showView("saude");
      const loader = typeof global.azimuteLoadAphModule === "function" ? global.azimuteLoadAphModule() : Promise.resolve();
      loader.then(function () {
        if (typeof global.toggleRcpMetronomeModuleBox === "function") global.toggleRcpMetronomeModuleBox(true);
        if (typeof global.toggleRcpMetronome === "function") global.toggleRcpMetronome("adult");
      });
      return;
    }
    if (aid === "samu_call") {
      if (global.AzSafety && typeof global.AzSafety.dialSamuWithBigQth === "function") {
        global.AzSafety.dialSamuWithBigQth({ speakerphone: true });
      }
      return;
    }
    if (aid === "big_qth") {
      if (global.AzSafety && typeof global.AzSafety.showEnlargedQthOverlay === "function") {
        global.AzSafety.showEnlargedQthOverlay({ mode: "address_check" });
      }
      return;
    }
    if (aid === "open_nexo_view") {
      closeHeadlessHudCard();
      if (typeof global.showView === "function") global.showView("nexo");
      return;
    }
    if (aid === "retry_prompt" && act.arg) {
      submitUserPrompt(act.arg);
      return;
    }
    if (aid === "open_team_comms") {
      const mod = global.document && global.document.getElementById("azTeamCommsModal");
      if (mod) {
        mod.classList.add("is-open");
        mod.style.display = "flex";
      }
      return;
    }
    if (aid === "share_group") {
      let gOpts = {};
      try { gOpts = act.arg && String(act.arg).trim().startsWith("{") ? JSON.parse(act.arg) : { text: String(act.arg || "") }; } catch (_) { gOpts = { text: String(act.arg || "") }; }
      if (typeof global.azSendWaBridgeMessage === "function") {
        global.azSendWaBridgeMessage(gOpts.text || "", gOpts.lat, gOpts.lng);
      }
      const mod = global.document && global.document.getElementById("azWhatsappGroupModal");
      if (mod) mod.style.display = "flex";
      return;
    }
    if (aid === "nexo_web") {
      if (typeof global.azOpenNexoModal === "function") global.azOpenNexoModal("central");
      return;
    }
    if (aid === "radio_conv") {
      if (global.AzCatalog) global.AzCatalog.openToolById("radio");
      return;
    }
    if (act.actionId === "connect_ai" || /conectar.*ia/i.test(String(act.label || ""))) {
      if (typeof global.showView === "function" && global.document) {
        const vn = global.document.getElementById("view-nexo");
        if (vn && vn.classList.contains("hidden")) {
          try { global.showView("nexo"); } catch (_) {}
        }
      }
      toggleAiConfigPanel(true);
      return;
    }
    if (act.actionId === "rota_hospital" || (/rota\s*hospital/i.test(String(act.label || "")) && typeof global.azOpenHospitalQuickRoute === "function")) {
      if (typeof global.azOpenHospitalQuickRoute === "function") {
        global.azOpenHospitalQuickRoute("nexo_orchestrator");
        return;
      }
    }
    if (act.toolId === "deslocamento" && act.arg && global.AzNexoCentral && typeof global.AzNexoCentral.sendMissionToDeslocamento === "function") {
      global.AzNexoCentral.sendMissionToDeslocamento({ city: act.arg });
      return;
    }
    if (act.toolId && global.AzCatalog) global.AzCatalog.openToolById(act.toolId);
  }

  // ---- BOTAO COMPACTO FLUTUANTE TIPO META AI (#azNexoOrbBtn) ----
  function isCopilotEnabled() {
    try { return !(global.localStorage && global.localStorage.getItem(COPILOT_PREF_KEY) === "0"); } catch (_) { return true; }
  }

  function setCopilotEnabled(flag) {
    const on = Boolean(flag);
    try {
      if (global.localStorage) global.localStorage.setItem(COPILOT_PREF_KEY, on ? "1" : "0");
    } catch (_) {}
    syncCopilotWidgetUi();
    return on;
  }

  function syncCopilotWidgetUi() {
    const doc = global.document;
    if (!doc) return;
    const on = isCopilotEnabled();
    const wid = doc.getElementById("azNexoCopilotWidget");
    const chk = doc.getElementById("azChkNexoCopilot");
    const curView = (typeof global.azimuteCurrentViewId !== "undefined")
      ? global.azimuteCurrentViewId
      : ((doc.querySelector(".azimute-active-view") && doc.querySelector(".azimute-active-view").id) ? doc.querySelector(".azimute-active-view").id.replace(/^view-/, "") : "home");
    if (curView && curView !== "nexo") lastNonNexoView = curView;
    if (curView === "nexo" || !on) closeHeadlessHudCard();
    if (chk) chk.checked = on;
    if (wid) {
      wid.style.display = (on && curView !== "nexo") ? "flex" : "none";
      if (curView === "gps" && !doc.body.classList.contains("az-map-expanded")) {
        wid.style.left = "auto";
        wid.style.right = "14px";
        wid.style.bottom = "calc(126px + env(safe-area-inset-bottom,0px))";
      } else {
        wid.style.right = "auto";
        wid.style.left = "12px";
        wid.style.bottom = "calc(74px + env(safe-area-inset-bottom,0px))";
      }
    }
    syncBrainStatusBadge();
  }

  function syncBrainStatusBadge() {
    const doc = global.document;
    if (!doc) return;
    const badge = doc.getElementById("nexoActiveBrainBadge");
    const ajBadge = doc.getElementById("azAjustesNexoStatusBadge");
    const noticeBar = doc.getElementById("nexoOfflineNoticeBar");
    const vChip = doc.getElementById("azNexoVoiceStatusChip");
    if (vChip && global.AzVoiceTactical && typeof global.AzVoiceTactical.getVoiceHudStatus === "function") {
      vChip.textContent = global.AzVoiceTactical.getVoiceHudStatus();
      vChip.setAttribute("data-voice-state", global.AzVoiceTactical.getVoiceState ? global.AzVoiceTactical.getVoiceState() : "idle");
    }
    const brain = (global.AzNexoAi && typeof global.AzNexoAi.getActiveBrainProvider === "function")
      ? global.AzNexoAi.getActiveBrainProvider() : "offline";
    if (noticeBar) {
      noticeBar.classList.toggle("hidden", brain !== "offline");
    }
    if (!badge && !ajBadge) return;
    const brainTxt = transientLocalFallbackMode
      ? "MODO LOCAL"
      : (brain === "offline"
          ? "Modo Offline Local"
          : (brain === "gemini" ? "IA Opcional (Gemini)" : (brain === "openai" ? "IA Opcional (ChatGPT)" : "IA Opcional (Groq)")));
    const fullText = brainTxt;
    if (badge) {
      badge.textContent = fullText;
      badge.setAttribute("data-fallback-mode", (transientLocalFallbackMode || brain === "offline") ? "local" : "normal");
      if (transientLocalFallbackMode && transientFallbackReason) badge.title = "Fallback local ativo: " + transientFallbackReason;
      else badge.removeAttribute("title");
    }
    if (ajBadge) {
      ajBadge.textContent = fullText;
      ajBadge.setAttribute("data-fallback-mode", (transientLocalFallbackMode || brain === "offline") ? "local" : "normal");
    }
  }

  function getFreedomLevel() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(FREEDOM_KEY);
      if (raw && Object.prototype.hasOwnProperty.call(FREEDOM_LABELS, raw)) return raw;
    } catch (_) {}
    return "turno";
  }

  function setFreedomLevel(level) {
    const clean = Object.prototype.hasOwnProperty.call(FREEDOM_LABELS, level) ? level : "turno";
    try {
      if (global.localStorage) global.localStorage.setItem(FREEDOM_KEY, clean);
    } catch (_) {}
    syncFreedomUi();
    return clean;
  }

  function shouldSpeakProactively(contextKind) {
    const lvl = getFreedomLevel();
    if (lvl === "sob_demanda") return false;
    if (lvl === "viagens") {
      if (contextKind === "trip") return true;
      return Boolean(global.AzDeslocamento && typeof global.AzDeslocamento.getActiveTrip === "function" && global.AzDeslocamento.getActiveTrip());
    }
    return true;
  }

  function syncFreedomUi() {
    const doc = global.document;
    if (!doc) return;
    const cur = getFreedomLevel();
    const badge = doc.getElementById("azNomadFreedomBadge");
    if (badge) badge.textContent = FREEDOM_LABELS[cur] || "Durante o Turno";
    doc.querySelectorAll("[data-nomad-freedom]").forEach(function (btn) {
      const val = btn.getAttribute("data-nomad-freedom") || "";
      const active = val === cur;
      btn.classList.toggle("bg-[#C5A869]", active);
      btn.classList.toggle("text-[#010101]", active);
      btn.classList.toggle("border-[#C5A869]", active);
      btn.classList.toggle("bg-[#161616]", !active);
      btn.classList.toggle("text-gray-300", !active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }

  function openNomadTab(tabName) {
    const doc = global.document;
    if (!doc) return "chat";
    const valid = { chat: true, central: true, calendario: true, config: true };
    const tab = valid[tabName] ? tabName : "chat";
    Object.keys(valid).forEach(function (k) {
      const pane = doc.getElementById("azNomadPane_" + k);
      if (pane) pane.classList.toggle("hidden", k !== tab);
    });
    doc.querySelectorAll("[data-nomad-tab]").forEach(function (btn) {
      const active = btn.getAttribute("data-nomad-tab") === tab;
      btn.classList.toggle("bg-[#C5A869]", active);
      btn.classList.toggle("text-[#010101]", active);
      btn.classList.toggle("border-[#C5A869]", active);
      btn.classList.toggle("bg-[#0D0D0D]", !active);
      btn.classList.toggle("text-gray-200", !active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
    if (tab === "calendario" && global.AzNomadCalendar && typeof global.AzNomadCalendar.renderInto === "function") {
      global.AzNomadCalendar.renderInto("azNomadCalendarMount");
    }
    if (tab === "config") {
      bindAiConfigUi();
      syncAiConfigInputs();
      syncFreedomUi();
      if (global.AzVoiceTactical && typeof global.AzVoiceTactical.bindUi === "function") {
        global.AzVoiceTactical.bindUi();
      }
    }
    return tab;
  }

  let _returnToNexoFromConfig = false;

  async function toggleAiConfigPanel(forceOpen) {
    const doc = global.document;
    if (!doc) return;
    const panel = doc.getElementById("nexoAiConfigPanel");
    if (!panel) return;
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : true;
    const nexoViewEl = doc.getElementById("view-nexo");
    if (shouldOpen) {
      _returnToNexoFromConfig = Boolean(nexoViewEl && !nexoViewEl.classList.contains("hidden"));
      if (typeof global.showView === "function") global.showView("nexo");
      openNomadTab("config");
      bindAiConfigUi();
      syncAiConfigInputs();
      syncFreedomUi();
      if (typeof panel.scrollIntoView === "function") {
        try { panel.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {}
      }
      const focusEl = doc.getElementById("azAiSingleKeyInp") || doc.getElementById("azAiGeminiKeyInp");
      if (focusEl && typeof focusEl.focus === "function") {
        try { focusEl.focus({ preventScroll: true }); } catch (_) {}
      }
    } else {
      openNomadTab("chat");
      if (!_returnToNexoFromConfig && typeof global.showView === "function" && lastNonNexoView && lastNonNexoView !== "nexo") {
        global.showView(lastNonNexoView);
      }
      _returnToNexoFromConfig = false;
    }
  }

  function syncAiConfigInputs() {
    const doc = global.document;
    if (!doc || !global.AzNexoAi) return;
    const cfg = global.AzNexoAi.loadConfig();
    const singleInp = doc.getElementById("azAiSingleKeyInp");
    const activeKey = cfg.provider === "offline" ? "" : (cfg.geminiKey || cfg.openaiKey || cfg.groqKey || "");
    if (singleInp && !singleInp.matches(":focus")) singleInp.value = activeKey;
    const provSel = doc.getElementById("azAiProviderSelect");
    const gemInp = doc.getElementById("azAiGeminiKeyInp");
    const oaiInp = doc.getElementById("azAiOpenAiKeyInp");
    const grqInp = doc.getElementById("azAiGroqKeyInp");
    const elvInp = doc.getElementById("azAiElevenKeyInp");
    const ttsSel = doc.getElementById("azAiOpenAiVoiceSel");
    if (provSel) provSel.value = cfg.provider || "offline";
    if (gemInp && !gemInp.matches(":focus")) gemInp.value = cfg.geminiKey || "";
    if (oaiInp && !oaiInp.matches(":focus")) oaiInp.value = cfg.openaiKey || "";
    if (grqInp && !grqInp.matches(":focus")) grqInp.value = cfg.groqKey || "";
    if (elvInp && !elvInp.matches(":focus")) elvInp.value = cfg.elevenKey || "";
    if (ttsSel) ttsSel.value = cfg.openaiTtsVoice || "onyx";
    if (global.AzVoiceTactical && typeof global.AzVoiceTactical.syncVoiceCloneUi === "function") {
      global.AzVoiceTactical.syncVoiceCloneUi();
    }
  }

  // ---- RENDERIZACAO CONVERSACIONAL LIMPA (#view-nexo) ----
  function renderResponseCard(entry, container) {
    const doc = global.document;
    const wrap = doc.createElement("div");
    wrap.className = "space-y-2";

    if (entry.query) {
      const uRow = doc.createElement("div");
      uRow.className = "flex justify-end";
      const uBubble = doc.createElement("div");
      uBubble.className = "max-w-[85%] rounded-2xl px-3.5 py-2.5 bg-pmmg-khakiBadge border border-pmmg-gold/60 text-xs text-gray-100 leading-relaxed";
      uBubble.textContent = entry.query;
      uRow.appendChild(uBubble);
      wrap.appendChild(uRow);
    }

    const aRow = doc.createElement("div");
    aRow.className = "flex justify-start";
    const card = doc.createElement("div");
    card.className = "max-w-[94%] bg-pmmg-card border border-pmmg-border rounded-2xl p-3.5 space-y-2.5 shadow";

    const head = doc.createElement("div");
    head.className = "flex items-center justify-between gap-2";
    const label = doc.createElement("span");
    label.className = "text-[10px] font-mono font-extrabold uppercase tracking-wider " + (entry.intent === "ai_error" ? "text-red-400" : "text-pmmg-khaki");
    label.textContent = entry.providerLabel || entry.title || "NEXO";
    const speakBtn = doc.createElement("button");
    speakBtn.type = "button";
    speakBtn.className = "px-3 py-2 min-h-[44px] min-w-[44px] rounded-lg bg-[#0D0D0D] border border-[#C5A869] text-[#C5A869] text-[10px] font-mono font-bold uppercase cursor-pointer";
    speakBtn.textContent = "Ouvir";
    speakBtn.addEventListener("click", function () {
      const spoken = formatReplySpeechText(entry);
      if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
        global.AzVoiceTactical.speakDynamic(spoken);
      } else if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakTts === "function") {
        global.AzVoiceTactical.speakTts(spoken);
      }
    });
    head.appendChild(label);
    head.appendChild(speakBtn);
    card.appendChild(head);

    const body = doc.createElement("p");
    body.className = "text-xs sm:text-[13px] text-gray-100 leading-relaxed whitespace-pre-line m-0";
    if (entry.id) body.setAttribute("data-nx-entry-id", String(entry.id));
    body.textContent = typeof entry._streamingText === "string"
      ? (entry._streamingText || "Sintetizando audio...")
      : formatReplySpeechText(entry);
    card.appendChild(body);

    if (entry.intent === "deslocamento" && Array.isArray(entry.confirmed) && entry.confirmed.length) {
      const dossierBox = doc.createElement("div");
      dossierBox.className = "rounded-xl bg-pmmg-black border border-pmmg-border px-2.5 py-2 space-y-1 text-[11px] font-mono text-gray-300";
      entry.confirmed.slice(0, 5).forEach(function (lineTxt) {
        const row = doc.createElement("div");
        row.className = "leading-snug";
        row.textContent = "> " + String(lineTxt || "");
        dossierBox.appendChild(row);
      });
      card.appendChild(dossierBox);
    }

    if (Array.isArray(entry.actions) && entry.actions.length) {
      const actWrap = doc.createElement("div");
      actWrap.className = "flex flex-wrap gap-1.5 pt-1";
      entry.actions.forEach(function (act) {
        const b = doc.createElement("button");
        b.type = "button";
        b.className = "px-3.5 py-2.5 min-h-[44px] rounded-xl bg-[#0D0D0D] border border-[#C5A869] text-[#C5A869] text-[11px] font-mono font-bold cursor-pointer";
        b.textContent = act.label;
        b.addEventListener("click", function () { executeActionObj(act); });
        actWrap.appendChild(b);
      });
      card.appendChild(actWrap);
    }

    aRow.appendChild(card);
    wrap.appendChild(aRow);
    container.appendChild(wrap);
  }

  function enrichContextualSaveActions(entry) {
    if (!entry || entry.transientOnly || entry.pendingReply || entry.intent === "ai_error" || entry.intent === "saved_notes") {
      return entry;
    }
    const text = String(entry.replyText || "");
    const worthSaving = entry.intent === "deslocamento" ||
      entry.intent === "web_search" ||
      entry.intent === "hospital" ||
      entry.intent === "unidades" ||
      (entry.intent === "ai_chat" && text.length >= 45) ||
      /(?:\b(?:rua|av\.?|avenida|rodovia|br-\d+|mg-\d+|bpm|cia|hospital|upa|cnpj|cpf|telefone|coordenada)\b|-1\d\.\d{3,}|-2\d\.\d{3,})/i.test(text);
    if (!worthSaving) return entry;
    const hasSaveAct = Array.isArray(entry.actions) && entry.actions.some(function (a) {
      return a && (a.actionId === "save_tactical_note" || a.actionId === "prepare_mission_offline");
    });
    if (!hasSaveAct) {
      const savePayload = JSON.stringify({
        title: entry.title || "Registro NEXO",
        text: (entry.query ? ("Pergunta: " + entry.query + " | ") : "") + text
      });
      entry.actions = mergeActions(entry.actions || [], [
        { label: "Salvar Nota Offline", actionId: "save_tactical_note", arg: savePayload }
      ]);
    }
    return entry;
  }

  function closeHeadlessHudCard() {
    const doc = global.document;
    if (!doc) return;
    const hud = doc.getElementById("azNexoHudPopup");
    if (hud) hud.style.display = "none";
  }

  function ensureHeadlessHudCard() {
    const doc = global.document;
    if (!doc || !doc.body) return null;
    let hud = doc.getElementById("azNexoHudPopup");
    if (hud) return hud;
    hud = doc.createElement("div");
    hud.id = "azNexoHudPopup";
    hud.setAttribute("role", "dialog");
    hud.setAttribute("aria-label", "NEXO Comando Rapido");
    hud.style.cssText = [
      "display:none",
      "position:fixed",
      "left:calc(12px + var(--az-safe-left, 0px))",
      "right:calc(12px + var(--az-safe-right, 0px))",
      "max-width:440px",
      "bottom:calc(132px + var(--az-safe-bottom, 0px))",
      "z-index:var(--az-z-map-popover, 100058)",
      "background:#0D0D0D",
      "border:1.5px solid #C5A869",
      "border-radius:14px",
      "padding:12px",
      "color:#F2F0EA",
      "font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace",
      "box-shadow:0 12px 32px rgba(0,0,0,0.88)"
    ].join(";");
    doc.body.appendChild(hud);
    return hud;
  }

  function renderHeadlessHudCard(entry) {
    const doc = global.document;
    if (!doc) return;
    latestHudEntry = entry || latestHudEntry;
    const curView = typeof global.azimuteCurrentViewId !== "undefined" ? global.azimuteCurrentViewId : "home";
    if (curView === "nexo") {
      closeHeadlessHudCard();
      return;
    }
    const hud = ensureHeadlessHudCard();
    if (!hud || !entry) return;
    hud.innerHTML = "";
    hud.style.display = "block";
    if (curView === "gps" && !doc.body.classList.contains("az-map-expanded")) {
      hud.style.left = "calc(12px + var(--az-safe-left, 0px))";
      hud.style.right = "calc(12px + var(--az-safe-right, 0px))";
      hud.style.marginLeft = "auto";
      hud.style.bottom = "calc(184px + var(--az-safe-bottom, 0px))";
    } else {
      hud.style.marginLeft = "0";
      hud.style.left = "calc(12px + var(--az-safe-left, 0px))";
      hud.style.right = "calc(12px + var(--az-safe-right, 0px))";
      hud.style.bottom = "calc(132px + var(--az-safe-bottom, 0px))";
    }

    const hdr = doc.createElement("div");
    hdr.style.cssText = "display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;border-bottom:1px solid #2E2B24;padding-bottom:8px;margin-bottom:8px;";
    const ttlWrap = doc.createElement("div");
    ttlWrap.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap;min-width:0;";
    const ttl = doc.createElement("span");
    ttl.style.cssText = "font-size:11px;font-weight:800;color:#C5A869;text-transform:uppercase;letter-spacing:0.4px;";
    ttl.textContent = entry.pendingReply ? "NOMAD • Processando..." : (entry.providerLabel || entry.title || "NOMAD");
    const voiceStateChip = doc.createElement("span");
    voiceStateChip.id = "azNexoHudVoiceState";
    voiceStateChip.style.cssText = "font-size:9.5px;font-weight:900;color:#C5A869;background:#161616;border:1px solid #3A362C;border-radius:6px;padding:2px 6px;";
    voiceStateChip.textContent = (global.AzVoiceTactical && typeof global.AzVoiceTactical.getVoiceHudStatus === "function")
      ? global.AzVoiceTactical.getVoiceHudStatus()
      : "OFFLINE PRONTO";
    ttlWrap.appendChild(ttl);
    ttlWrap.appendChild(voiceStateChip);
    const hdrBtns = doc.createElement("div");
    hdrBtns.id = "azNexoHudBtnGroup";
    hdrBtns.style.cssText = "display:flex;align-items:center;gap:6px;flex-wrap:wrap;flex-shrink:0;";

    if (!entry.pendingReply) {
      const speakBtn = doc.createElement("button");
      speakBtn.type = "button";
      speakBtn.style.cssText = "min-height:44px;min-width:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:800;text-transform:uppercase;cursor:pointer;";
      speakBtn.textContent = "Ouvir";
      speakBtn.addEventListener("click", function () {
        const spoken = formatReplySpeechText(entry);
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
          global.AzVoiceTactical.speakDynamic(spoken);
        }
      });
      hdrBtns.appendChild(speakBtn);

      const currentlySpeaking = Boolean((global.speechSynthesis && global.speechSynthesis.speaking) || (global.AzVoiceTactical && typeof global.AzVoiceTactical.getVoiceState === "function" && global.AzVoiceTactical.getVoiceState() === "speaking"));
      if (currentlySpeaking) {
        const stopVoiceBtn = doc.createElement("button");
        stopVoiceBtn.type = "button";
        stopVoiceBtn.id = "azNexoHudStopVoiceBtn";
        stopVoiceBtn.style.cssText = "min-height:44px;min-width:44px;padding:0 10px;border-radius:8px;background:#2A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:10px;font-weight:900;text-transform:uppercase;cursor:pointer;";
        stopVoiceBtn.textContent = "SILENCIAR";
        stopVoiceBtn.addEventListener("click", function () {
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopSpeech === "function") {
            global.AzVoiceTactical.stopSpeech();
          } else if (global.speechSynthesis) {
            try { global.speechSynthesis.cancel(); } catch (_) {}
          }
        });
        hdrBtns.appendChild(stopVoiceBtn);
      }
    }

    const chatBtn = doc.createElement("button");
    chatBtn.type = "button";
    chatBtn.style.cssText = "min-height:44px;min-width:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#F2F0EA;font-size:10.5px;font-weight:800;text-transform:uppercase;cursor:pointer;";
    chatBtn.textContent = "Chat NOMAD";
    chatBtn.addEventListener("click", function () {
      closeHeadlessHudCard();
      if (typeof global.showView === "function") global.showView("nexo");
    });
    hdrBtns.appendChild(chatBtn);

    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Fechar NOMAD HUD");
    closeBtn.style.cssText = "min-height:44px;min-width:44px;border-radius:8px;background:#1C0C0C;border:1px solid rgba(239,68,68,0.55);color:#FCA5A5;font-size:13px;font-weight:900;cursor:pointer;";
    closeBtn.textContent = "X";
    closeBtn.addEventListener("click", closeHeadlessHudCard);
    hdrBtns.appendChild(closeBtn);

    hdr.appendChild(ttlWrap);
    hdr.appendChild(hdrBtns);
    hud.appendChild(hdr);

    if (entry.query) {
      const qEl = doc.createElement("div");
      qEl.style.cssText = "font-size:11px;color:#C5A869;background:#161616;border:1px solid #2E2B24;border-radius:8px;padding:6px 8px;margin-bottom:8px;word-break:break-word;";
      qEl.textContent = "> " + entry.query;
      hud.appendChild(qEl);
    }

    const rEl = doc.createElement("div");
    rEl.style.cssText = "font-size:12px;line-height:1.45;color:#F2F0EA;max-height:145px;overflow-y:auto;white-space:pre-line;word-break:break-word;";
    if (entry.id) rEl.setAttribute("data-nx-hud-entry-id", String(entry.id));
    rEl.textContent = entry.pendingReply
      ? "Processando resposta..."
      : (typeof entry._streamingText === "string" ? (entry._streamingText || "Sintetizando audio...") : formatReplySpeechText(entry));
    hud.appendChild(rEl);

    if (!entry.pendingReply && Array.isArray(entry.actions) && entry.actions.length) {
      const actRow = doc.createElement("div");
      actRow.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;";
      entry.actions.slice(0, 4).forEach(function (act) {
        const b = doc.createElement("button");
        b.type = "button";
        b.style.cssText = "min-height:44px;min-width:44px;padding:0 10px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:800;cursor:pointer;";
        b.textContent = act.label;
        b.addEventListener("click", function () {
          closeHeadlessHudCard();
          executeActionObj(act);
        });
        actRow.appendChild(b);
      });
      hud.appendChild(actRow);
    }
  }

  async function renderConversationUi() {
    const doc = global.document;
    if (!doc) return;
    syncBrainStatusBadge();
    const feed = doc.getElementById("nexoCentralChatFeed");
    if (!feed) return;
    const log = loadConversationLog();
    const combined = log.slice(-10).concat(pendingEntries);
    if (!combined.length) {
      const intro = await interpretAndExecute("");
      feed.innerHTML = "";
      renderResponseCard(intro, feed);
    } else {
      feed.innerHTML = "";
      combined.forEach(function (item) { renderResponseCard(item, feed); });
    }
    feed.scrollTop = feed.scrollHeight;
  }

  function updateLiveEntryText(entryId, text) {
    const doc = global.document;
    if (!doc || !entryId) return;
    const targetTxt = String(text || "");
    const feedNodes = doc.querySelectorAll("[data-nx-entry-id]");
    for (let i = 0; i < feedNodes.length; i++) {
      if (feedNodes[i].getAttribute("data-nx-entry-id") === String(entryId)) {
        feedNodes[i].textContent = targetTxt;
      }
    }
    const hudNodes = doc.querySelectorAll("[data-nx-hud-entry-id]");
    for (let j = 0; j < hudNodes.length; j++) {
      if (hudNodes[j].getAttribute("data-nx-hud-entry-id") === String(entryId)) {
        hudNodes[j].textContent = targetTxt;
      }
    }
    const feed = doc.getElementById("nexoCentralChatFeed");
    if (feed) {
      const distFromBottom = (feed.scrollHeight || 0) - (feed.scrollTop || 0) - (feed.clientHeight || 0);
      if (distFromBottom < 90) {
        feed.scrollTop = feed.scrollHeight;
      }
    }
  }

  async function submitUserPrompt(text, opts) {
    const params = opts || {};
    const cleanTxt = String(text || "").trim();
    if (!cleanTxt && !params.audioBlob) return null;

    if (cleanTxt && global.AzSafety && typeof global.AzSafety.handleVoiceTranscriptIfSafety === "function") {
      const sHandled = global.AzSafety.handleVoiceTranscriptIfSafety(cleanTxt, { source: params.source || "nexo_prompt" });
      if (sHandled && sHandled.handled) {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.completeVoiceTurn === "function") {
          global.AzVoiceTactical.completeVoiceTurn({ openFollowUp: false });
        }
        return { ok: true, intent: "safety_" + sHandled.kind, silent: true, transientOnly: true };
      }
    }

    // 0ms optimistic render in chat feed AND in headless HUD when active
    const pendingId = "nx_pending_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6);
    const pendingItem = {
      id: pendingId,
      ts: Date.now(),
      query: cleanTxt || "(Audio enviado)",
      intent: "pending",
      title: "NOMAD",
      providerLabel: "Processando...",
      replyText: "Processando...",
      pendingReply: true,
      confirmed: [],
      inferred: [],
      pending: [],
      actions: []
    };
    pendingEntries.push(pendingItem);
    renderConversationUi();
    if (params.headlessHud) {
      renderHeadlessHudCard(pendingItem);
    }

    let res = null;
    try {
      res = await interpretAndExecute(cleanTxt, params);
    } finally {
      const pIdx = pendingEntries.findIndex(function (it) { return it.id === pendingId; });
      if (pIdx !== -1) pendingEntries.splice(pIdx, 1);
    }

    if (res && res.replyText) {
      res.replyText = dedupeReplyText(res.replyText);
    }
    enrichContextualSaveActions(res);

    const isTransient = Boolean(res && (res.intent === "ai_error" || res.transientOnly));
    let autoVoice = false;
    let sp = "";
    try {
      const vt = global.AzVoiceTactical;
      const vcfg = vt && typeof vt.getCloneConfig === "function" ? vt.getCloneConfig() : null;
      const autoEnabled = vcfg
        ? vcfg.autoReplyNexo !== false
        : (!(global.localStorage && global.localStorage.getItem("az_nexo_voice_auto_reply_v1") === "0"));
      const vtMuted = vt && typeof vt.isMuted === "function" ? vt.isMuted() : false;
      const freedomAllows = Boolean(params.forceSpeak) || shouldSpeakProactively(res && res.intent === "deslocamento" ? "trip" : "shift");
      autoVoice = !isTransient && !vtMuted && freedomAllows && Boolean(vt) && (Boolean(params.forceSpeak) || (autoEnabled && !(global.navigator && global.navigator.webdriver)));
      sp = formatReplySpeechText(res);
      if (autoVoice && sp && typeof vt.speakDynamic === "function") {
        res._streamingText = "Sintetizando audio...";
      }
    } catch (_) {}

    if (!isTransient) {
      saveConversationEntry(res);
      await renderConversationUi();
    } else {
      await renderConversationUi();
      const feed = global.document && global.document.getElementById("nexoCentralChatFeed");
      if (feed) {
        renderResponseCard(res, feed);
        feed.scrollTop = feed.scrollHeight;
      }
    }

    if (params.headlessHud) {
      if (res && res.suppressHeadlessHud) {
        closeHeadlessHudCard();
      } else {
        renderHeadlessHudCard(res);
      }
    }

    try {
      const vt = global.AzVoiceTactical;
      if (autoVoice && vt && sp) {
        if (typeof vt.speakDynamic === "function") {
          let revealedOnce = false;
          const safetyUnlock = setTimeout(function () {
            if (!revealedOnce && res) {
              delete res._streamingText;
              updateLiveEntryText(res.id, sp);
            }
          }, 9500);
          vt.speakDynamic(sp, {
            onProgress: function (prog) {
              if (!prog || !res) return;
              if (prog.phase === "pending") {
                if (!revealedOnce) {
                  res._streamingText = "Sintetizando audio...";
                  updateLiveEntryText(res.id, res._streamingText);
                }
                return;
              }
              if (prog.phase === "start" || prog.phase === "block" || prog.phase === "boundary") {
                const txtNow = prog.revealedText || sp;
                if (txtNow) {
                  revealedOnce = true;
                  res._streamingText = txtNow;
                  updateLiveEntryText(res.id, txtNow);
                }
                return;
              }
              if (prog.phase === "done") {
                revealedOnce = true;
                clearTimeout(safetyUnlock);
                delete res._streamingText;
                updateLiveEntryText(res.id, sp);
              }
            }
          }).then(function () {
            clearTimeout(safetyUnlock);
            if (res && res._streamingText !== undefined) {
              delete res._streamingText;
              updateLiveEntryText(res.id, sp);
            }
            if (typeof vt.completeVoiceTurn === "function") vt.completeVoiceTurn();
          }).catch(function () {
            clearTimeout(safetyUnlock);
            if (res) delete res._streamingText;
            updateLiveEntryText(res && res.id, sp);
            if (typeof vt.completeVoiceTurn === "function") vt.completeVoiceTurn();
          });
        } else {
          delete res._streamingText;
          updateLiveEntryText(res && res.id, sp);
          if (typeof vt.speakTts === "function") vt.speakTts(sp);
          if (typeof vt.completeVoiceTurn === "function") vt.completeVoiceTurn();
        }
      } else {
        if (res && res._streamingText !== undefined) {
          delete res._streamingText;
          updateLiveEntryText(res.id, sp);
        }
        if (vt && typeof vt.completeVoiceTurn === "function") vt.completeVoiceTurn();
      }
    } catch (_) {
      if (res) delete res._streamingText;
      updateLiveEntryText(res && res.id, sp);
      if (global.AzVoiceTactical && typeof global.AzVoiceTactical.completeVoiceTurn === "function") {
        global.AzVoiceTactical.completeVoiceTurn();
      }
    }
    return res;
  }

  function bindHoldToTalkButton(btn, onVisualState) {
    if (!btn || btn._azHoldBound) return;
    btn._azHoldBound = true;
    let holdTimer = null;
    let isHoldingAudio = false;
    let startTs = 0;

    const getCurView = function () {
      return typeof global.azimuteCurrentViewId !== "undefined" ? global.azimuteCurrentViewId : "home";
    };

    const finishRecordingAndSend = async function () {
      if (!isHoldingAudio) return;
      isHoldingAudio = false;
      if (typeof onVisualState === "function") onVisualState("thinking");
      try {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopAudioHoldCapture === "function") {
          const cap = await global.AzVoiceTactical.stopAudioHoldCapture();
          if (cap && (cap.transcript || cap.audioBlob)) {
            const useHeadless = (btn.id === "azNexoOrbBtn") && getCurView() !== "nexo";
            await submitUserPrompt(cap.transcript || "", {
              audioBlob: cap.audioBlob,
              audioMime: cap.audioMime,
              forceSpeak: true,
              headlessHud: useHeadless
            });
          } else if (typeof global.showToast === "function") {
            global.showToast("Nenhuma fala detectada.");
          }
        }
      } catch (_) {
        if (typeof global.showToast === "function") {
          global.showToast("Falha segura na captura de voz. Tente novamente.");
        }
      } finally {
        if (typeof onVisualState === "function") onVisualState("idle");
      }
    };

    btn.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    btn.addEventListener("pointerdown", function (ev) {
      if (ev.button && ev.button !== 0) return;
      startTs = Date.now();
      isHoldingAudio = false;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(async function () {
        isHoldingAudio = true;
        try {
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopSpeech === "function") {
            try { global.AzVoiceTactical.stopSpeech(false); } catch (_) {}
          }
          if (typeof onVisualState === "function") onVisualState("listening");
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.startAudioHoldCapture === "function") {
            const ok = await global.AzVoiceTactical.startAudioHoldCapture({
              onError: function (msg) {
                isHoldingAudio = false;
                if (typeof onVisualState === "function") onVisualState("idle");
                if (typeof global.showToast === "function") global.showToast(msg || "Microfone indisponivel.");
              }
            });
            if (!ok) {
              isHoldingAudio = false;
              if (typeof onVisualState === "function") onVisualState("idle");
            }
          } else {
            isHoldingAudio = false;
            if (typeof onVisualState === "function") onVisualState("idle");
          }
        } catch (_) {
          isHoldingAudio = false;
          if (typeof onVisualState === "function") onVisualState("idle");
          if (typeof global.showToast === "function") global.showToast("Microfone indisponivel no momento.");
        }
      }, 280);
    });

    btn.addEventListener("pointerup", function () {
      clearTimeout(holdTimer);
      if (isHoldingAudio) {
        finishRecordingAndSend().catch(function () {});
      } else if (Date.now() - startTs < 280) {
        const useHeadless = (btn.id === "azNexoOrbBtn") && getCurView() !== "nexo";
        if (btn.id === "azNexoOrbBtn") {
          const hud = global.document && global.document.getElementById("azNexoHudPopup");
          if (hud && hud.style.display !== "none") {
            closeHeadlessHudCard();
            return;
          }
        }
        const engineMode = (global.AzVoiceTactical && typeof global.AzVoiceTactical.getSpeechEngineMode === "function")
          ? global.AzVoiceTactical.getSpeechEngineMode()
          : ((global.SpeechRecognition || global.webkitSpeechRecognition) ? "web_speech_api" : "unavailable");
        const canSpeechRec = engineMode !== "unavailable";
        if (btn.id === "azNexoOrbBtn" && useHeadless) {
          renderHeadlessHudCard(canSpeechRec ? {
            id: "nx_hud_listening",
            query: "",
            providerLabel: "NOMAD Escuta Rapida",
            pendingReply: true,
            replyText: "Ouvindo comando... Fale ou toque em Chat NOMAD.",
            actions: []
          } : (latestHudEntry || {
            id: "nx_hud_ready",
            query: "",
            providerLabel: "NOMAD Comando Rapido",
            replyText: "Segure o botao NOMAD para falar sem sair desta tela ou toque em Chat NOMAD.",
            actions: []
          }));
        }
        if (canSpeechRec && global.AzVoiceTactical && typeof global.AzVoiceTactical.startListening === "function") {
          if (typeof onVisualState === "function") onVisualState("listening");
          try {
            global.AzVoiceTactical.startListening({
              onResult: function (spokenTxt) {
                if (typeof onVisualState === "function") onVisualState("idle");
                if (spokenTxt) submitUserPrompt(spokenTxt, { forceSpeak: true, headlessHud: useHeadless });
              },
              onError: function () {
                if (typeof onVisualState === "function") onVisualState("idle");
                if (btn.id === "azNexoOrbBtn" && useHeadless) {
                  renderHeadlessHudCard({
                    id: "nx_hud_ready",
                    query: "",
                    providerLabel: "NOMAD Comando Rapido",
                    replyText: "Segure o botao NOMAD para falar sem sair desta tela ou toque em Chat NOMAD.",
                    actions: []
                  });
                }
              }
            });
          } catch (_) {
            if (typeof onVisualState === "function") onVisualState("idle");
          }
        }
      }
    });

    btn.addEventListener("pointercancel", function () {
      clearTimeout(holdTimer);
      if (isHoldingAudio) finishRecordingAndSend().catch(function () {});
    });
  }

  function bindAiConfigUi() {
    const doc = global.document;
    if (!doc) return;
    const closeCfgBtn = doc.getElementById("nexoCloseConfigBtn");
    const visBtn = doc.getElementById("azToggleKeysVisBtn");
    const saveAiBtn = doc.getElementById("azAiSaveConfigBtn");
    const testConnBtn = doc.getElementById("azAiTestConnBtn");
    const clearKeyBtn = doc.getElementById("azAiClearKeyBtn");
    const offlineOnlyBtn = doc.getElementById("azAiOfflineOnlyBtn");
    if (closeCfgBtn && !closeCfgBtn._azAiBound) {
      closeCfgBtn._azAiBound = true;
      closeCfgBtn.addEventListener("click", function () { toggleAiConfigPanel(false); });
    }
    if (visBtn && !visBtn._azAiBound) {
      visBtn._azAiBound = true;
      visBtn.addEventListener("click", function () {
        const keyIds = ["azAiSingleKeyInp", "azAiGeminiKeyInp", "azAiOpenAiKeyInp", "azAiGroqKeyInp", "azAiElevenKeyInp"];
        const refInp = doc.getElementById("azAiSingleKeyInp") || doc.getElementById("azAiGeminiKeyInp");
        const nextType = (refInp && refInp.type === "password") ? "text" : "password";
        keyIds.forEach(function (kid) {
          const el = doc.getElementById(kid);
          if (el) el.type = nextType;
        });
        visBtn.textContent = nextType === "text" ? "Ocultar Chave" : "Mostrar Chave";
      });
    }
    const handleClearKeyAction = function () {
      if (!global.AzNexoAi) return;
      if (typeof global.AzNexoAi.applySingleKey === "function") {
        global.AzNexoAi.applySingleKey("");
      } else {
        global.AzNexoAi.saveConfig({ provider: "offline", geminiKey: "", openaiKey: "", groqKey: "" });
      }
      const singleInpEl = doc.getElementById("azAiSingleKeyInp");
      if (singleInpEl) singleInpEl.value = "";
      syncAiConfigInputs();
      transientLocalFallbackMode = false;
      transientFallbackReason = "";
      syncBrainStatusBadge();
      const diagBox = doc.getElementById("azAiConnStatusBox");
      if (diagBox) {
        diagBox.classList.remove("hidden");
        diagBox.className = "text-[11px] font-mono text-[#C5A869] bg-[#161616] border border-pmmg-border rounded-xl p-2.5";
        diagBox.textContent = "Chave removida do localStorage. Modo Offline Local ativo.";
      }
      if (typeof global.showToast === "function") global.showToast("Chave IA removida. Modo Offline Local ativo.");
    };
    if (clearKeyBtn && !clearKeyBtn._azAiBound) {
      clearKeyBtn._azAiBound = true;
      clearKeyBtn.addEventListener("click", handleClearKeyAction);
    }
    if (offlineOnlyBtn && !offlineOnlyBtn._azAiBound) {
      offlineOnlyBtn._azAiBound = true;
      offlineOnlyBtn.addEventListener("click", handleClearKeyAction);
    }
    if (testConnBtn && !testConnBtn._azAiBound) {
      testConnBtn._azAiBound = true;
      testConnBtn.addEventListener("click", async function () {
        if (!global.AzNexoAi) return;
        const singleInpEl = doc.getElementById("azAiSingleKeyInp");
        const typedVal = singleInpEl ? String(singleInpEl.value || "").trim() : "";
        if (typedVal && typeof global.AzNexoAi.applySingleKey === "function") {
          global.AzNexoAi.applySingleKey(typedVal);
        }
        syncBrainStatusBadge();
        const diagBox = doc.getElementById("azAiConnStatusBox");
        const brainNow = global.AzNexoAi.getActiveBrainProvider();
        if (brainNow === "offline") {
          if (diagBox) {
            diagBox.classList.remove("hidden");
            diagBox.className = "text-[11px] font-mono text-[#C5A869] bg-[#161616] border border-pmmg-border rounded-xl p-2.5";
            diagBox.textContent = "Nenhuma chave cadastrada. Cole sua chave Gemini acima para testar.";
          }
          return;
        }
        if (diagBox) {
          diagBox.classList.remove("hidden");
          diagBox.className = "text-[11px] font-mono text-pmmg-khaki bg-[#161616] border border-pmmg-border rounded-xl p-2.5 space-y-1";
          diagBox.textContent = "Testando conexao com a API...";
        }
        testConnBtn.disabled = true;
        const prevLabel = testConnBtn.textContent;
        testConnBtn.textContent = "Testando...";
        try {
          const diag = await global.AzNexoAi.testConnections();
          if (diagBox) {
            diagBox.innerHTML = "";
            if (!diag || !diag.online) {
              diagBox.textContent = "Sem internet no momento — Modo Offline segue operacional.";
            } else if (diag.results && diag.results.length) {
              diag.results.forEach(function (r) {
                const row = doc.createElement("div");
                row.className = r.ok ? "text-[#4ADE80]" : "text-red-400";
                row.textContent = (r.ok ? "[OK] " : "[FALHA] ") + r.name + ": " + r.message;
                diagBox.appendChild(row);
              });
            }
          }
        } finally {
          testConnBtn.disabled = false;
          testConnBtn.textContent = prevLabel || "Testar Conexao";
        }
      });
    }
    if (saveAiBtn && !saveAiBtn._azAiBound) {
      saveAiBtn._azAiBound = true;
      saveAiBtn.addEventListener("click", async function () {
        if (!global.AzNexoAi) return;
        const singleInp = doc.getElementById("azAiSingleKeyInp");
        if (singleInp && typeof global.AzNexoAi.applySingleKey === "function") {
          global.AzNexoAi.applySingleKey(singleInp.value || "");
        } else {
          const provSel = doc.getElementById("azAiProviderSelect");
          const ttsSel = doc.getElementById("azAiOpenAiVoiceSel");
          const gKey = (doc.getElementById("azAiGeminiKeyInp") && doc.getElementById("azAiGeminiKeyInp").value) || "";
          const oKey = (doc.getElementById("azAiOpenAiKeyInp") && doc.getElementById("azAiOpenAiKeyInp").value) || "";
          const qKey = (doc.getElementById("azAiGroqKeyInp") && doc.getElementById("azAiGroqKeyInp").value) || "";
          const eKey = (doc.getElementById("azAiElevenKeyInp") && doc.getElementById("azAiElevenKeyInp").value) || "";
          global.AzNexoAi.saveConfig({
            provider: provSel ? provSel.value : "auto",
            geminiKey: gKey,
            openaiKey: oKey,
            groqKey: qKey,
            elevenKey: eKey,
            openaiTtsVoice: ttsSel ? ttsSel.value : "onyx"
          });
        }
        syncAiConfigInputs();
        transientLocalFallbackMode = false;
        transientFallbackReason = "";
        if (typeof global.AzNexoAi.resetModelCooldowns === "function") {
          global.AzNexoAi.resetModelCooldowns();
        }
        syncBrainStatusBadge();
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.syncVoiceCloneUi === "function") {
          global.AzVoiceTactical.syncVoiceCloneUi();
        }

        const diagBox = doc.getElementById("azAiConnStatusBox");
        const activeBrain = global.AzNexoAi.getActiveBrainProvider();
        if (activeBrain === "offline") {
          if (diagBox) {
            diagBox.classList.remove("hidden");
            diagBox.className = "text-[11px] font-mono text-[#C5A869] bg-[#161616] border border-pmmg-border rounded-xl p-2.5";
            diagBox.textContent = "Modo Offline Local ativo por padrao (nenhuma chave externa configurada).";
          }
          if (typeof global.showToast === "function") global.showToast("Modo Offline Local confirmado.");
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
            global.AzVoiceTactical.speakDynamic("Modo offline local pronto.", { bypassMute: true }).catch(function () {});
          }
          return;
        }

        if (diagBox) {
          diagBox.classList.remove("hidden");
          diagBox.textContent = "Chave salva no aparelho. Validando conexao opcional...";
          diagBox.className = "text-[11px] font-mono text-pmmg-khaki bg-[#161616] border border-pmmg-border rounded-xl p-2.5 space-y-1";
        }
        saveAiBtn.disabled = true;
        saveAiBtn.textContent = "Salvando...";
        try {
          if (typeof global.AzNexoAi.testConnections === "function") {
            const diag = await global.AzNexoAi.testConnections();
            syncBrainStatusBadge();
            if (diagBox) {
              diagBox.innerHTML = "";
              if (!diag.online) {
                diagBox.textContent = "Chave salva localmente. Sem internet agora — Modo Offline segue operacional.";
              } else if (diag.results && diag.results.length) {
                diag.results.forEach(function (r) {
                  const row = doc.createElement("div");
                  row.className = r.ok ? "text-[#C5A869]" : "text-red-400";
                  row.textContent = (r.ok ? "[OK] " : "[FALHA] ") + r.name + ": " + r.message;
                  diagBox.appendChild(row);
                });
              }
            }
          }
          if (typeof global.showToast === "function") global.showToast("Chave salva localmente.");
          if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
            global.AzVoiceTactical.speakDynamic("Chave salva. Voz tatica do NOMAD pronta.", { bypassMute: true }).catch(function () {});
          }
        } finally {
          saveAiBtn.disabled = false;
          saveAiBtn.textContent = "Salvar Chave";
        }
      });
    }
    doc.querySelectorAll("[data-nomad-freedom]").forEach(function (fBtn) {
      if (fBtn._azFreedomBound) return;
      fBtn._azFreedomBound = true;
      fBtn.addEventListener("click", function () {
        const val = fBtn.getAttribute("data-nomad-freedom") || "turno";
        setFreedomLevel(val);
        if (typeof global.showToast === "function") {
          global.showToast("Liberdade de interacao NOMAD: " + (FREEDOM_LABELS[val] || val));
        }
      });
    });
    syncFreedomUi();
    syncAiConfigInputs();
    syncBrainStatusBadge();
  }

  function bindNexoCentralView() {
    const doc = global.document;
    if (!doc) return;
    bindAiConfigUi();
    const orbBtn = doc.getElementById("azNexoOrbBtn");
    const orbPill = doc.getElementById("azNexoOrbHoldPill");
    if (orbBtn && !orbBtn._azOrbBound) {
      orbBtn._azOrbBound = true;
      bindHoldToTalkButton(orbBtn, function (st) {
        orbBtn.classList.toggle("is-listening", st === "listening");
        orbBtn.classList.toggle("is-thinking", st === "thinking");
        if (orbPill) {
          orbPill.style.display = (st === "listening" || st === "thinking") ? "inline-flex" : "none";
          orbPill.textContent = st === "listening" ? "Ouvindo... Solte para enviar" : (st === "thinking" ? "Processando..." : "");
        }
      });
    }

    if (doc._azNexoCentralBound) return;
    const inp = doc.getElementById("nexoCentralPromptInput");
    const sendBtn = doc.getElementById("nexoCentralSendBtn");
    const micBtn = doc.getElementById("nexoCentralMicBtn");
    const clearBtn = doc.getElementById("nexoCentralClearBtn");
    const cfgBtn = doc.getElementById("nexoToggleConfigBtn");
    const backBtn = doc.getElementById("nexoCentralBackBtn");
    if (!inp || !sendBtn) return;
    doc._azNexoCentralBound = true;

    const doSend = function () {
      const val = inp.value.trim();
      if (!val) return;
      inp.value = "";
      submitUserPrompt(val);
    };

    sendBtn.addEventListener("click", doSend);
    inp.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter") { ev.preventDefault(); doSend(); }
    });

    if (clearBtn) clearBtn.addEventListener("click", clearConversationLog);
    if (cfgBtn) cfgBtn.addEventListener("click", function () { toggleAiConfigPanel(); });
    if (backBtn) backBtn.addEventListener("click", function () {
      if (typeof global.showView === "function") global.showView(lastNonNexoView && lastNonNexoView !== "nexo" ? lastNonNexoView : "home");
    });

    doc.querySelectorAll("[data-nexo-quick-ask]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const q = btn.getAttribute("data-nexo-quick-ask") || "";
        if (q) submitUserPrompt(q);
      });
    });

    if (micBtn) {
      bindHoldToTalkButton(micBtn, function (st) {
        micBtn.textContent = st === "listening" ? "Ouvindo..." : (st === "thinking" ? "..." : "Segurar Voz");
      });
    }

    syncCopilotWidgetUi();
    const nexoView = doc.getElementById("view-nexo");
    if (nexoView && !nexoView.classList.contains("hidden")) {
      renderConversationUi();
    }
  }

  function maybeSpeakOpeningGreeting() {
    // Execucao direta sem saudacao automatica ao abrir a aba.
  }

  global.azRefreshNexoCentralView = function () {
    closeHeadlessHudCard();
    bindNexoCentralView();
    renderConversationUi();
    syncCopilotWidgetUi();
  };

  global.azAskNexoFromHome = function (promptText, opts) {
    const o = opts || {};
    bindNexoCentralView();
    if (o.openView === true && typeof global.showView === "function") {
      global.showView("nexo");
      setTimeout(function () {
        if (promptText) submitUserPrompt(promptText);
      }, 30);
    } else if (promptText) {
      submitUserPrompt(promptText, { headlessHud: true, forceSpeak: o.forceSpeak !== false });
    }
  };

  // Wake-word 2 silabas ("Nexo" / "Azmu") evento global vindo do AzVoiceTactical
  if (typeof global.addEventListener === "function") {
    global.addEventListener("az:nexo-wake-word", function (ev) {
      const det = (ev && ev.detail) || {};
      const cmd = String(det.command || "").trim();
      const curView = typeof global.azimuteCurrentViewId !== "undefined" ? global.azimuteCurrentViewId : "home";
      const useHeadless = curView !== "nexo";
      if (cmd) {
        submitUserPrompt(cmd, { forceSpeak: true, headlessHud: useHeadless });
      } else if (global.AzVoiceTactical && typeof global.AzVoiceTactical.startListening === "function") {
        renderHeadlessHudCard({
          id: "nx_wake_listen",
          query: det.wakeWord || "NOMAD",
          providerLabel: "NOMAD Escuta",
          replyText: "Ouvindo comando...",
          pendingReply: true,
          actions: []
        });
        global.AzVoiceTactical.startListening({
          onResult: function (spokenTxt) {
            if (spokenTxt) {
              submitUserPrompt(spokenTxt, { forceSpeak: true, headlessHud: useHeadless });
            } else {
              closeHeadlessHudCard();
              if (global.AzVoiceTactical && typeof global.AzVoiceTactical.completeVoiceTurn === "function") {
                global.AzVoiceTactical.completeVoiceTurn();
              }
            }
          },
          onError: function () {
            closeHeadlessHudCard();
            if (global.AzVoiceTactical && typeof global.AzVoiceTactical.completeVoiceTurn === "function") {
              global.AzVoiceTactical.completeVoiceTurn();
            }
          }
        });
      }
    });
  }

  if (global.document) {
    if (global.document.readyState === "loading") {
      global.document.addEventListener("DOMContentLoaded", bindNexoCentralView);
    } else {
      bindNexoCentralView();
    }
  }

  const api = {
    interpretAndExecute,
    submitUserPrompt,
    loadConversationLog,
    saveConversationEntry,
    executeActionObj,
    computeSystemHealthAlerts,
    isCopilotEnabled,
    setCopilotEnabled,
    syncCopilotWidgetUi,
    openNomadTab,
    getFreedomLevel,
    setFreedomLevel,
    shouldSpeakProactively,
    syncFreedomUi,
    toggleAiConfigPanel,
    bindAiConfigUi,
    syncAiConfigInputs,
    syncBrainStatusBadge,
    clearConversationLog,
    formatReplySpeechText,
    dedupeReplyText,
    getTimeOfDayGreeting,
    isShortAckOrGreeting,
    detectFollowUpNavCommand,
    renderHeadlessHudCard,
    closeHeadlessHudCard,
    loadSavedNotes,
    saveTacticalNoteRecord,
    performVoiceScroll,
    getActiveScrollContainer
  };

  global.AzNexoOrchestrator = api;
  global.AzNomad = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
