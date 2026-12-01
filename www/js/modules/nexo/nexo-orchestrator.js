/* AZIMUTE — www/js/modules/nexo/nexo-orchestrator.js
 * NEXO Unificado e Fluido:
 * - Botao compacto tipo Meta AI (#azNexoOrbBtn): clique abre, segurar grava audio e envia ao soltar.
 * - Integracao direta de APIs da IA do usuario (Gemini / ChatGPT / Groq / ElevenLabs) + fallback local offline.
 * - Interface conversacional limpa estilo ChatGPT/Gemini em #view-nexo.
 */
(function (global) {
  "use strict";

  const COPILOT_PREF_KEY = "az_nexo_copilot_float_v1";
  const HIST_CHAT_KEY = "az_nexo_chat_log_v1";
  const MAX_LOG = 20;
  let lastNonNexoView = "home";
  let lastGreetedBand = "";

  function getGreetingBand(hourOverride) {
    const h = (typeof hourOverride === "number" && Number.isFinite(hourOverride))
      ? hourOverride
      : new Date().getHours();
    if (h >= 5 && h < 12) return "bom_dia";
    if (h >= 12 && h < 18) return "boa_tarde";
    return "boa_noite";
  }

  function getTimeOfDayGreeting(hourOverride) {
    const band = getGreetingBand(hourOverride);
    if (band === "bom_dia") return "Bom dia, senhor.";
    if (band === "boa_tarde") return "Boa tarde, senhor.";
    return "Boa noite, senhor.";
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
      .toLowerCase()
      .trim();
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

  function readLiveQthSummary() {
    const doc = global.document;
    if (!doc) return { street: "--", area: "--", hospital: "--" };
    const st = (doc.getElementById("statusBarQth") && doc.getElementById("statusBarQth").textContent) || "--";
    const rede = (doc.getElementById("statusBarRedeText") && doc.getElementById("statusBarRedeText").textContent) || "--";
    const hosp = (doc.getElementById("homeClosestHospitalCardName") && doc.getElementById("homeClosestHospitalCardName").textContent) || "--";
    return { street: st.trim(), area: rede.trim(), hospital: hosp.trim() };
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
          ? ("Pacote offline de " + mem.destName + " gravado com seguranca para os " + (mem.durationDays || 1) + " dias de missao, senhor. Unidade de referencia (" + (mem.unit || "regional") + "), apoio hospitalar e dados da regiao estao acessiveis offline. Deseja que eu trace a rota agora em qual navegador?")
          : ("Nao foi possivel gravar o pacote offline completo para " + mem.destName + ", senhor, mas os parametros da missao seguem ativos."),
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
      replyText: "Permita-me executar agora, senhor. A rota para " + mem.destName + " foi acionada diretamente no " + label + ". Caso queira alternar o aplicativo ou preparar o pacote offline para toda a permanencia, os atalhos permanecem logo abaixo.",
      confirmed: ["Rota acionada (" + label + "): " + mem.destName + (openedRes && openedRes.target ? " [" + openedRes.target + "]" : "")],
      inferred: [],
      pending: [],
      actions: baseActions
    };
  }

  async function runOfflineInterpret(rawInput, opts) {
    const prompt = String(rawInput || "").trim();
    const q = norm(prompt);
    const online = typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;
    const pos = readLivePosition();
    const liveQth = readLiveQthSummary();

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
      const greeting = getTimeOfDayGreeting();
      result.title = greeting.replace(/\.$/, "");
      result.confirmed.push("QTH atual: " + liveQth.street + " • Hospital: " + liveQth.hospital);
      result.replyText = greeting + " Estou conectado ao seu QTH atual (" + liveQth.street + ") e pronto para apoiar a missao. Informe um deslocamento, solicite apoio hospitalar ou acione qualquer modulo — executo o levantamento completo e gero a rota diretamente.";
      result.actions.push({ label: "Abrir Mapa", toolId: "gps" });
      result.actions.push({ label: "Planejar Deslocamento", toolId: "deslocamento" });
      return result;
    }

    if (opts && opts.missionDossier) {
      return buildMissionResultEntry(prompt, opts.missionDossier, result.providerLabel);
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
        result.replyText = "Senhor, " + top.name + " fica em " + top.location + ". " + top.howToUse + " Deseja que eu abra o modulo agora?";
        catHits.slice(0, 3).forEach(function (tool) {
          result.actions.push({ label: "Abrir " + tool.name.split("(")[0].trim(), toolId: tool.id });
        });
        return result;
      }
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
        result.replyText = "Senhor, informe o nome da cidade ou endereco de destino para que eu calcule a rota, paradas e apoio regional.";
        result.actions.push({ label: "Abrir Planejador", toolId: "deslocamento" });
        return result;
      }
      result.title = "Deslocamento -> " + destCity;
      result.replyText = "Permita-me estruturar o deslocamento para " + destCity + ", senhor. Deseja abrir o planejador tatico agora?";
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
        result.replyText = "Senhor, para falar com Motorola no canal " + chNum + (subNum ? (" subtom " + subNum) : "") + ", ajuste o Baofeng na frequencia " + freq + " MHz (" + subInfo.val + ").";
      } else {
        result.intent = "radio_converter";
        result.title = "Conversor de Radio (Motorola <-> Baofeng)";
        result.replyText = "Senhor, o conversor Motorola para Baofeng UV-5R opera 100% offline. Informe o numero do canal (1 a 26) ou abra o conversor completo abaixo.";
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
        ? ("Senhor, a comunicacao tatica esta ativa na sala " + tac.roomCode + " com " + (peers + 1) + " integrante(s). O botao PTT segue visivel para transmissao imediata.")
        : "Senhor, o radio de equipe esta desconectado. Deseja abrir o painel de Salas & Equipe para conectar ou criar um turno?";
      result.actions.push({ label: "Abrir Sala / Radio PTT", actionId: "open_team_comms" });
      return result;
    }

    // Skill offline: Jurisdicao / Batalhao / Unidade PMMG local
    if (/\b(batalhao|bpm|cia|companhia|jurisdicao|atende|unidade|comand|quartel)\b/.test(q)) {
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
        result.replyText = "Senhor, nos registros locais: " + unitSummary + ". Deseja abrir a arvore completa de Unidades?";
      } else {
        result.replyText = "Senhor, nao localizei essa unidade na consulta rapida. Deseja abrir o modulo de Unidades RMBH e Especializadas?";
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
      result.replyText = "Senhor, diagnostico concluido: " + result.confirmed.join(" | ") + ".";
      result.actions.push({ label: "Abrir Ajustes / Cache", toolId: "configuracoes" });
      return result;
    }

    if (/hospital|emerg|socorro|aph|ferid|upa|joao|odilon|cruz/.test(q)) {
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
      result.replyText = "Senhor, a unidade hospitalar mais indicada a partir do QTH atual e " + hospTxt + ". Deseja que eu trace a rota imediata ou abra os protocolos APH?";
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
      result.replyText = "Senhor, os mapas e croquis offline dos estadios estao carregados no sistema. Permita-me abrir o modulo de Estadios agora, caso deseje inspecionar os portoes.";
      result.actions.push({ label: "Abrir Estadios", toolId: "estadios" });
      return result;
    }

    if (/drone|rpas|voo|vento|rajada|simulador|recon|m3e|m3t|foto/.test(q)) {
      result.intent = "recon_drone";
      result.title = "Drones / RPAS";
      result.confirmed.push("Janela meteorologica, receptor DJI M3E/M3T e Simulador 3D USB disponiveis.");
      result.replyText = "Senhor, a telemetria meteorologica para RPAS, o receptor DJI e o Simulador 3D estao prontos. Deseja que eu abra o painel de Drones e RPAS agora?";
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
        result.replyText = "Senhor, " + top.name + " (" + top.purpose + ") esta acessivel em " + top.location + ". Deseja abrir agora?";
        hits.slice(0, 2).forEach(function (tool) {
          result.actions.push({ label: "Abrir " + tool.name.split("(")[0].trim(), toolId: tool.id });
        });
        return result;
      }
    }

    result.intent = "pesquisa_externa";
    result.title = "Conectar IA Externa";
    result.replyText = "Senhor, estou operando com os dados locais do AZIMUTE neste momento. Conecte sua chave do Google Gemini, ChatGPT ou Groq em Conectar IA para respostas externas completas, ou informe um deslocamento para eu executar o levantamento operacional.";
    result.actions.push({
      label: "Conectar Minha IA",
      actionId: "connect_ai",
      run: function () { toggleAiConfigPanel(true); }
    });
    return result;
  }

  async function interpretAndExecute(rawInput, opts) {
    const params = opts || {};
    const prompt = String(rawInput || "").trim();
    const pos = readLivePosition();
    const liveQth = readLiveQthSummary();
    const online = typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false;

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

    if ((prompt || params.audioBlob) && global.AzNexoAi && typeof global.AzNexoAi.askAi === "function") {
      const brain = global.AzNexoAi.getActiveBrainProvider();
      if (brain !== "offline") {
        const aiRes = await global.AzNexoAi.askAi({
          prompt: prompt,
          audioBlob: params.audioBlob,
          audioMime: params.audioMime,
          missionDossier: missionDossier ? missionDossier.promptContext : "",
          context: { street: liveQth.street, area: liveQth.area, hospital: liveQth.hospital, lat: pos.lat, lon: pos.lon },
          history: loadConversationLog()
        });
        if (aiRes && aiRes.ok) {
          return {
            id: "nx_" + Date.now().toString(36),
            ts: Date.now(),
            query: prompt || aiRes.transcript || "(Comando de Voz)",
            intent: missionDossier ? "deslocamento" : "ai_chat",
            title: missionDossier ? ("Missao -> " + missionDossier.navPayload.destName) : (aiRes.providerLabel || "NEXO IA"),
            providerLabel: aiRes.providerLabel || "IA Conectada",
            replyText: aiRes.text,
            confirmed: missionDossier ? missionDossier.confirmed : [aiRes.text],
            inferred: [],
            pending: [],
            actions: mergeActions(missionDossier ? missionDossier.actions : [], aiRes.actions || [])
          };
        }
        if (aiRes && aiRes.reason && aiRes.reason !== "offline" && aiRes.reason !== "no_key") {
          if (missionDossier) {
            return buildMissionResultEntry(
              prompt,
              Object.assign({}, missionDossier, {
                replyText: missionDossier.replyText + "\n\n(Nota: IA externa indisponivel agora: " + aiRes.reason + ".)"
              }),
              "NEXO Copiloto",
              [{ label: "Conectar Minha IA", actionId: "connect_ai", run: function () { toggleAiConfigPanel(true); } }]
            );
          }
          const localFallback = await runOfflineInterpret(prompt, params);
          const hasLocalTool = localFallback && localFallback.intent !== "pesquisa_externa" && localFallback.intent !== "geral";
          const actions = [
            {
              label: "Conectar Minha IA",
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
                  syncBrainStatusBadge();
                  if (typeof global.showToast === "function") global.showToast("NEXO alternado para Modo Local Offline.");
                }
              }
            }
          ];
          if (hasLocalTool && Array.isArray(localFallback.actions)) {
            localFallback.actions.forEach(function (a) { actions.push(a); });
          }
          return {
            id: "nx_" + Date.now().toString(36),
            ts: Date.now(),
            query: prompt || "(Comando de Voz)",
            intent: "ai_error",
            transientOnly: true,
            title: "Erro na IA Conectada",
            providerLabel: "Falha API",
            replyText: hasLocalTool
              ? (localFallback.replyText + " (IA externa falhou: " + aiRes.reason + ")")
              : ("Senhor, houve falha ao chamar a IA conectada (" + aiRes.reason + "). Toque em Tentar Novamente ou ative o Modo Offline."),
            confirmed: [aiRes.reason],
            inferred: hasLocalTool ? (localFallback.confirmed || []) : [],
            pending: ["Confira se a chave completa foi colada em Ajustes/Voz e clique Salvar e Testar."],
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
        title: "Voz sem transcricao offline",
        providerLabel: "NEXO Local",
        replyText: "Senhor, o modo offline ou navegador atual nao transcreveu sua fala localmente. Digite seu comando abaixo ou conecte Gemini/Groq em Ajustes.",
        confirmed: [],
        inferred: [],
        pending: [],
        actions: [
          { label: "Conectar Minha IA", actionId: "connect_ai", run: function () { toggleAiConfigPanel(true); } }
        ]
      };
    }

    return runOfflineInterpret(prompt, Object.assign({}, params, { missionDossier: missionDossier }));
  }

  function formatReplySpeechText(res) {
    if (!res) return "";
    if (res.replyText) return res.replyText;
    const parts = [res.title];
    if (res.confirmed && res.confirmed.length) parts.push(res.confirmed[0]);
    if (res.inferred && res.inferred.length) parts.push(res.inferred[0]);
    return parts.join(". ");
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
              ? ("Base offline gravada (" + (pr.tilesQueued || 0) + " blocos / ~" + (pr.estMb || 0) + " MB) para " + ((payload && payload.destName) || "o destino") + ", senhor.")
              : "Nao foi possivel gravar a base offline agora.");
          }
        });
      }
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
    if (!badge) return;
    const brain = (global.AzNexoAi && typeof global.AzNexoAi.getActiveBrainProvider === "function")
      ? global.AzNexoAi.getActiveBrainProvider() : "offline";
    const voice = (global.AzNexoAi && typeof global.AzNexoAi.getActiveVoiceProvider === "function")
      ? global.AzNexoAi.getActiveVoiceProvider() : "local";
    const brainTxt = brain === "gemini" ? "Gemini" : (brain === "openai" ? "ChatGPT" : (brain === "groq" ? "Groq" : "Modo Local"));
    const voiceTxt = voice === "elevenlabs"
      ? "Voz Clonada"
      : (voice === "openai_tts" ? "Voz Neural ChatGPT" : (voice === "gemini_tts" ? "Voz Fixa + Gemini Neural" : "Voz Fixa NEXO"));
    badge.textContent = brainTxt + " • " + voiceTxt;
    const ajBadge = doc.getElementById("azAjustesNexoStatusBadge");
    if (ajBadge) ajBadge.textContent = brainTxt + " • " + voiceTxt;
  }

  let _returnToNexoFromConfig = false;

  async function toggleAiConfigPanel(forceOpen) {
    const doc = global.document;
    if (!doc) return;
    let panel = doc.getElementById("nexoAiConfigPanel");
    if (!panel && forceOpen !== false && typeof global.azimuteLoadViewModule === "function") {
      try { await global.azimuteLoadViewModule("configuracoes"); } catch (_) {}
      panel = doc.getElementById("nexoAiConfigPanel");
    }
    if (!panel) return;
    const hasAjustesBlock = Boolean(doc.getElementById("boxAjustesSec-nexo_voz"));
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : panel.classList.contains("hidden");
    const nexoViewEl = doc.getElementById("view-nexo");
    if (shouldOpen && hasAjustesBlock) {
      _returnToNexoFromConfig = Boolean(nexoViewEl && !nexoViewEl.classList.contains("hidden"));
      if (typeof global.showView === "function") global.showView("configuracoes");
      if (typeof global.toggleAjustesSectionBox === "function") global.toggleAjustesSectionBox("nexo_voz", true);
    }
    panel.classList.toggle("hidden", !shouldOpen);
    const toggleBtn = doc.getElementById("nexoToggleConfigBtn");
    if (toggleBtn && typeof toggleBtn.setAttribute === "function") {
      toggleBtn.setAttribute("aria-expanded", shouldOpen ? "true" : "false");
    }
    const closeCfgBtn = doc.getElementById("nexoCloseConfigBtn");
    if (closeCfgBtn) {
      closeCfgBtn.textContent = (shouldOpen && _returnToNexoFromConfig) ? "Voltar ao NEXO" : "Fechar";
    }
    if (shouldOpen) {
      syncAiConfigInputs();
      if (typeof panel.scrollIntoView === "function") {
        try { panel.scrollIntoView({ behavior: "smooth", block: "nearest" }); } catch (_) {}
      }
      const focusEl = doc.getElementById("azAiGeminiKeyInp") || doc.getElementById("azAiProviderSelect");
      if (focusEl && typeof focusEl.focus === "function") {
        try { focusEl.focus({ preventScroll: true }); } catch (_) {}
      }
    } else if (hasAjustesBlock) {
      if (typeof global.toggleAjustesSectionBox === "function") global.toggleAjustesSectionBox("nexo_voz", false);
      if (_returnToNexoFromConfig && typeof global.showView === "function") {
        _returnToNexoFromConfig = false;
        global.showView("nexo");
      }
    }
  }

  function syncAiConfigInputs() {
    const doc = global.document;
    if (!doc || !global.AzNexoAi) return;
    const cfg = global.AzNexoAi.loadConfig();
    const provSel = doc.getElementById("azAiProviderSelect");
    const gemInp = doc.getElementById("azAiGeminiKeyInp");
    const oaiInp = doc.getElementById("azAiOpenAiKeyInp");
    const grqInp = doc.getElementById("azAiGroqKeyInp");
    const elvInp = doc.getElementById("azAiElevenKeyInp");
    const ttsSel = doc.getElementById("azAiOpenAiVoiceSel");
    if (provSel) provSel.value = cfg.provider || "auto";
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
    body.textContent = formatReplySpeechText(entry);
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

  async function renderConversationUi() {
    const doc = global.document;
    if (!doc) return;
    syncBrainStatusBadge();
    const feed = doc.getElementById("nexoCentralChatFeed");
    if (!feed) return;
    const log = loadConversationLog();
    if (!log.length) {
      const intro = await interpretAndExecute("");
      feed.innerHTML = "";
      renderResponseCard(intro, feed);
    } else {
      feed.innerHTML = "";
      log.slice(-10).forEach(function (item) { renderResponseCard(item, feed); });
    }
    feed.scrollTop = feed.scrollHeight;
  }

  async function submitUserPrompt(text, opts) {
    const params = opts || {};
    const cleanTxt = String(text || "").trim();
    if (!cleanTxt && !params.audioBlob) return null;
    const res = await interpretAndExecute(cleanTxt, params);
    const isTransient = Boolean(res && (res.intent === "ai_error" || res.transientOnly));
    if (!isTransient) {
      saveConversationEntry(res);
      renderConversationUi();
    } else {
      await renderConversationUi();
      const feed = global.document && global.document.getElementById("nexoCentralChatFeed");
      if (feed) {
        renderResponseCard(res, feed);
        feed.scrollTop = feed.scrollHeight;
      }
    }

    try {
      const vt = global.AzVoiceTactical;
      const vcfg = vt && typeof vt.getCloneConfig === "function" ? vt.getCloneConfig() : null;
      const autoEnabled = vcfg
        ? vcfg.autoReplyNexo !== false
        : (!(global.localStorage && global.localStorage.getItem("az_nexo_voice_auto_reply_v1") === "0"));
      const autoVoice = !isTransient && (Boolean(params.forceSpeak) || (autoEnabled && !(global.navigator && global.navigator.webdriver)));
      if (autoVoice && vt) {
        const sp = formatReplySpeechText(res);
        if (typeof vt.speakDynamic === "function") vt.speakDynamic(sp);
        else if (typeof vt.speakTts === "function") vt.speakTts(sp);
      }
    } catch (_) {}
    return res;
  }

  function bindHoldToTalkButton(btn, onVisualState) {
    if (!btn || btn._azHoldBound) return;
    btn._azHoldBound = true;
    let holdTimer = null;
    let isHoldingAudio = false;
    let startTs = 0;

    const finishRecordingAndSend = async function () {
      if (!isHoldingAudio) return;
      isHoldingAudio = false;
      if (typeof onVisualState === "function") onVisualState("thinking");
      try {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopAudioHoldCapture === "function") {
          const cap = await global.AzVoiceTactical.stopAudioHoldCapture();
          if (cap && (cap.transcript || cap.audioBlob)) {
            if (typeof global.showView === "function") global.showView("nexo");
            await submitUserPrompt(cap.transcript || "", { audioBlob: cap.audioBlob, audioMime: cap.audioMime, forceSpeak: true });
          } else if (typeof global.showToast === "function") {
            global.showToast("Nenhuma fala detectada.");
          }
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
        }
      }, 280);
    });

    btn.addEventListener("pointerup", function () {
      clearTimeout(holdTimer);
      if (isHoldingAudio) {
        finishRecordingAndSend();
      } else if (Date.now() - startTs < 280) {
        if (btn.id === "azNexoOrbBtn") {
          if (typeof global.showView === "function") global.showView("nexo");
        } else if (global.AzVoiceTactical && typeof global.AzVoiceTactical.startListening === "function") {
          if (typeof onVisualState === "function") onVisualState("listening");
          global.AzVoiceTactical.startListening({
            onResult: function (spokenTxt) {
              if (typeof onVisualState === "function") onVisualState("idle");
              if (spokenTxt) submitUserPrompt(spokenTxt, { forceSpeak: true });
            },
            onError: function (msg) {
              if (typeof onVisualState === "function") onVisualState("idle");
              if (typeof global.showToast === "function") global.showToast(msg || "Microfone indisponivel.");
            }
          });
        }
      }
    });

    btn.addEventListener("pointercancel", function () {
      clearTimeout(holdTimer);
      if (isHoldingAudio) finishRecordingAndSend();
    });
  }

  function bindAiConfigUi() {
    const doc = global.document;
    if (!doc) return;
    const closeCfgBtn = doc.getElementById("nexoCloseConfigBtn");
    const visBtn = doc.getElementById("azToggleKeysVisBtn");
    const saveAiBtn = doc.getElementById("azAiSaveConfigBtn");
    const provSel = doc.getElementById("azAiProviderSelect");
    const ttsSel = doc.getElementById("azAiOpenAiVoiceSel");
    if (closeCfgBtn && !closeCfgBtn._azAiBound) {
      closeCfgBtn._azAiBound = true;
      closeCfgBtn.addEventListener("click", function () { toggleAiConfigPanel(false); });
    }
    if (visBtn && !visBtn._azAiBound) {
      visBtn._azAiBound = true;
      visBtn.addEventListener("click", function () {
        const keyIds = ["azAiGeminiKeyInp", "azAiOpenAiKeyInp", "azAiGroqKeyInp", "azAiElevenKeyInp"];
        const gInp = doc.getElementById("azAiGeminiKeyInp");
        const nextType = (gInp && gInp.type === "password") ? "text" : "password";
        keyIds.forEach(function (kid) {
          const el = doc.getElementById(kid);
          if (el) el.type = nextType;
        });
        visBtn.textContent = nextType === "text" ? "Ocultar Chaves" : "Mostrar Chaves";
      });
    }
    if (saveAiBtn && !saveAiBtn._azAiBound) {
      saveAiBtn._azAiBound = true;
      saveAiBtn.addEventListener("click", async function () {
        if (!global.AzNexoAi) return;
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
        syncAiConfigInputs();
        syncBrainStatusBadge();
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.syncVoiceCloneUi === "function") {
          global.AzVoiceTactical.syncVoiceCloneUi();
        }

        const diagBox = doc.getElementById("azAiConnStatusBox");
        if (diagBox) {
          diagBox.classList.remove("hidden");
          diagBox.textContent = "Testando conexao com os servidores de IA e voz...";
          diagBox.className = "text-[11px] font-mono text-pmmg-khaki bg-pmmg-card border border-pmmg-border rounded-xl p-2.5 space-y-1";
        }
        saveAiBtn.disabled = true;
        saveAiBtn.textContent = "Testando...";
        try {
          if (typeof global.AzNexoAi.testConnections === "function") {
            const diag = await global.AzNexoAi.testConnections();
            syncBrainStatusBadge();
            if (global.AzVoiceTactical && typeof global.AzVoiceTactical.syncVoiceCloneUi === "function") {
              global.AzVoiceTactical.syncVoiceCloneUi();
            }
            if (diagBox) {
              diagBox.innerHTML = "";
              if (!diag.online) {
                diagBox.textContent = "Sem internet no momento — chaves salvas neste aparelho.";
              } else if (!diag.results || !diag.results.length) {
                diagBox.textContent = "Nenhuma chave preenchida. Cole sua chave Google Gemini (gratis no AI Studio) acima e clique Salvar e Testar.";
              } else {
                diag.results.forEach(function (r) {
                  const row = doc.createElement("div");
                  row.className = r.ok ? "text-[#C5A869]" : "text-red-400";
                  row.textContent = (r.ok ? "[OK] " : "[FALHA] ") + r.name + ": " + r.message;
                  diagBox.appendChild(row);
                });
              }
            }
            const results = (diag && diag.results) || [];
            const brainFail = results.filter(function (r) { return !r.ok && r.id !== "elevenlabs"; });
            const brainOk = results.filter(function (r) { return r.ok && r.id !== "elevenlabs"; });
            if (typeof global.showToast === "function") {
              if (!diag.online) global.showToast("Chaves salvas offline.");
              else if (brainOk.length && !brainFail.length) global.showToast("IA conectada e verificada!");
              else if (brainFail.length) global.showToast("Falha no " + brainFail[0].name + " — veja detalhes no painel.");
              else global.showToast("Configuracao salva.");
            }
          }
        } finally {
          saveAiBtn.disabled = false;
          saveAiBtn.textContent = "Salvar e Testar";
        }
      });
    }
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
    renderConversationUi();
  }

  function maybeSpeakOpeningGreeting() {
    const band = getGreetingBand();
    if (lastGreetedBand === band) return;
    lastGreetedBand = band;
    try {
      if (global.navigator && global.navigator.webdriver) return;
      const vt = global.AzVoiceTactical;
      if (!vt) return;
      const vcfg = typeof vt.getCloneConfig === "function" ? vt.getCloneConfig() : null;
      const autoOn = vcfg
        ? vcfg.autoReplyNexo !== false
        : (!(global.localStorage && global.localStorage.getItem("az_nexo_voice_auto_reply_v1") === "0"));
      if (!autoOn) return;
      const greetingText = getTimeOfDayGreeting() + " Sistemas operacionais ativos. Em que posso ser util?";
      if (typeof vt.speakDynamic === "function") vt.speakDynamic(greetingText);
      else if (typeof vt.speakTts === "function") vt.speakTts(greetingText);
    } catch (_) {}
  }

  global.azRefreshNexoCentralView = function () {
    bindNexoCentralView();
    renderConversationUi();
    syncCopilotWidgetUi();
    maybeSpeakOpeningGreeting();
  };

  global.azAskNexoFromHome = function (promptText) {
    if (typeof global.showView === "function") global.showView("nexo");
    setTimeout(function () {
      bindNexoCentralView();
      if (promptText) submitUserPrompt(promptText);
    }, 40);
  };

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
    toggleAiConfigPanel,
    bindAiConfigUi,
    syncAiConfigInputs,
    syncBrainStatusBadge,
    clearConversationLog,
    formatReplySpeechText,
    getTimeOfDayGreeting,
    detectFollowUpNavCommand
  };

  global.AzNexoOrchestrator = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
