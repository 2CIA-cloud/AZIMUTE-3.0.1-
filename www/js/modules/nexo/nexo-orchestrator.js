/* AZIMUTE — www/js/modules/nexo/nexo-orchestrator.js
 * Etapas 2, 4 e 8 (NEXO PDF):
 * Aba Central NEXO orientada por intencao + Orquestrador Local + Memoria/Alertas + Copiloto Flutuante Opcional.
 * Preserva integralmente AzNexo (5 Estagios), AzNexoCentral (IA Ponte Modo 1) e AzDeslocamento.
 */
(function (global) {
  "use strict";

  const COPILOT_PREF_KEY = "az_nexo_copilot_float_v1";
  const HIST_CHAT_KEY = "az_nexo_chat_log_v1";
  const MAX_LOG = 20;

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
    const cur = global.azimuteCurrentGps;
    if (cur && Number.isFinite(Number(cur.lat)) && Number.isFinite(Number(cur.lng))) {
      return { lat: Number(cur.lat), lon: Number(cur.lng), hasLive: true };
    }
    if (typeof global.azimuteLastGeoLat === "number" && typeof global.azimuteLastGeoLon === "number") {
      return { lat: global.azimuteLastGeoLat, lon: global.azimuteLastGeoLon, hasLive: false };
    }
    return { lat: -19.9191, lon: -43.9386, hasLive: false };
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
    if (m && m[1]) {
      return m[1].replace(/[?!.]+$/, "").trim();
    }
    return "";
  }

  function loadConversationLog() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(HIST_CHAT_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveConversationEntry(entry) {
    const list = loadConversationLog();
    list.push(entry);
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
    if (!online) {
      alerts.push({ level: "warn", text: "Sem internet: usando apenas bases locais e mapas em cache offline." });
    }
    if (global.AzNexos && global.AzNexos.sync && typeof global.AzNexos.sync.getOutbox === "function") {
      const ob = global.AzNexos.sync.getOutbox();
      if (ob && ob.length > 0) {
        alerts.push({ level: "warn", text: ob.length + " evento(s) na fila Outbox aguardando sincronizacao." });
      }
    }
    if (global.AzNexoCentral && typeof global.AzNexoCentral.listMissions === "function") {
      const missions = global.AzNexoCentral.listMissions();
      const stale = missions.filter(function (m) {
        return m && m.createdAt && (Date.now() - Number(m.createdAt)) > 24 * 3600 * 1000;
      });
      if (stale.length > 0) {
        alerts.push({ level: "info", text: stale.length + " pesquisa(s) salva(s) ha mais de 24h (atualizar antes da operacao)." });
      }
    }
    if (!alerts.length) {
      alerts.push({ level: "ok", text: "Sistemas principais prontos (GPS, rotas locais e base offline sincronizados)." });
    }
    return alerts;
  }

  async function interpretAndExecute(rawInput) {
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
      title: "Orientacao NEXO",
      confirmed: [],
      inferred: [],
      pending: [],
      actions: []
    };

    if (!q) {
      result.title = "Resumo Situacional Atual";
      result.confirmed.push("QTH atual: " + liveQth.street + " (" + liveQth.area + ")");
      result.confirmed.push("Hospital de referencia indicado: " + liveQth.hospital);
      result.inferred.push("Escreva ou dite o que deseja fazer (ex.: 'viagem para Juiz de Fora', 'mapa dos estadios', 'hospital mais proximo').");
      result.actions.push({ label: "Abrir Mapa", toolId: "gps" });
      result.actions.push({ label: "Planejar Deslocamento", toolId: "deslocamento" });
      return result;
    }

    // 0) Perguntas diretas sobre localizacao/funcionamento de ferramentas -> Catalogo Interno primeiro
    if (/\b(onde\s+(fica|esta|acho|abro|encontro)|como\s+(uso|usa|funciona|abre|faco)|qual\s+caminho|me\s+mostra\s+onde)\b/.test(q) && global.AzCatalog && typeof global.AzCatalog.findTools === "function") {
      const catHits = global.AzCatalog.findTools(prompt);
      if (catHits && catHits.length) {
        const top = catHits[0];
        result.intent = "catalog_help";
        result.title = top.name;
        result.confirmed.push("Onde encontrar: " + top.location);
        result.confirmed.push("Como funciona: " + top.purpose);
        result.inferred.push("Uso pratico: " + top.howToUse + " (Offline: " + (top.offlineReady ? "Sim" : "Requer internet") + ").");
        catHits.slice(0, 3).forEach(function (tool) {
          result.actions.push({ label: "Abrir " + tool.name.split("(")[0].trim(), toolId: tool.id });
        });
        return result;
      }
    }

    // 1) Intencao de Deslocamento / Viagem / Clima de destino
    if (/viaj|viagem|desloc|ir para|ir pra|rota para|estrada|pedagi|combustiv/.test(q)) {
      result.intent = "deslocamento";
      const destCity = extractDestinationCity(prompt) || "Juiz de Fora, MG";
      result.title = "Orquestracao de Deslocamento -> " + destCity;
      result.confirmed.push("Origem base: " + (pos.hasLive ? (pos.lat.toFixed(4) + ", " + pos.lon.toFixed(4)) : "Belo Horizonte (GPS padrao)") + " • QTH: " + liveQth.street);

      let weatherData = null;
      if (global.AzDeslocamento && typeof global.AzDeslocamento.planTrip === "function") {
        try {
          const trip = await global.AzDeslocamento.planTrip({ origin: "Belo Horizonte", dest: destCity, forceOffline: !online });
          if (trip && trip.ok && trip.plan && trip.plan.value && trip.plan.value.routes && trip.plan.value.routes.length) {
            const r0 = trip.plan.value.routes[0];
            result.confirmed.push("Trajeto estimado (" + r0.label + "): ~" + r0.distanceKm + " km • ~" + r0.durationMin + " min.");
            if (trip.plan.value.tollHints && trip.plan.value.tollHints.length) {
              result.confirmed.push("Referencia viaria: " + trip.plan.value.tollHints[0]);
            }
          }
        } catch (_) {}
      }

      if (online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchWeatherBaseline === "function") {
        try {
          const place = await global.AzNexoCentral.resolveContextPlace(destCity);
          if (place && Number.isFinite(place.lat)) {
            weatherData = await global.AzNexoCentral.fetchWeatherBaseline(place.lat, place.lon);
            if (weatherData && weatherData.ok) {
              result.confirmed.push("Clima atual no destino (Open-Meteo): " + weatherData.label);
            }
          }
        } catch (_) {}
      }
      if (!weatherData || !weatherData.ok) {
        result.pending.push(online ? "Clima em tempo real nao respondeu; confira previsao local." : "Offline: meteorologia em tempo real e bloqueios de rodovia precisam de internet.");
      }

      result.inferred.push("Equipamento proporcional sugerido: agua/hidratacao, lanterna/powerbank e mapa offline da regiao.");
      if (weatherData && Number(weatherData.tempC) <= 18) {
        result.inferred.push("Temperatura baixa (" + weatherData.tempC + " C): leve agasalho termico e segunda pele.");
      }
      result.pending.push("Confirmar comunicacao da operadora movel (TIM/Vivo/Claro) e obras na via antes da saida.");
      result.actions.push({ label: "Abrir Planejador Deslocamento", toolId: "deslocamento", run: function () {
        if (global.AzNexoCentral && typeof global.AzNexoCentral.sendMissionToDeslocamento === "function") {
          global.AzNexoCentral.sendMissionToDeslocamento({ city: destCity });
        } else {
          global.AzCatalog && global.AzCatalog.openToolById("deslocamento");
        }
      }});
      result.actions.push({ label: "Gerar Pesquisa IA Ponte (" + destCity + ")", toolId: "nexo_web", run: function () {
        if (typeof global.azOpenNexoModal === "function") global.azOpenNexoModal();
        if (global.AzNexoCentral && typeof global.AzNexoCentral.switchModalSubTab === "function") {
          const inp = global.document && global.document.getElementById("azNexoWebCityInput");
          if (inp) inp.value = destCity;
          global.AzNexoCentral.switchModalSubTab("central");
        }
      }});
      return result;
    }

    // 2) Intencao Hospital / Emergencia / Cruz Vermelha
    if (/hospital|emerg|socorro|aph|ferid|upa|joao|odilon|cruz/.test(q)) {
      result.intent = "hospital";
      result.title = "Apoio Hospitalar e APH";
      if (typeof global.evaluateAzimuteHospitalRanking === "function") {
        try {
          const ev = global.evaluateAzimuteHospitalRanking(pos.lat, pos.lon);
          if (ev && ev.indicated) {
            result.confirmed.push("Hospital indicado agora: " + ev.indicated.nome + " (~" + ev.indicated.roadKmStr + " km • ~" + ev.indicated.mins + " min • " + (ev.indicated.clockEta || "") + ").");
            result.confirmed.push("Endereco: " + ev.indicated.endereco);
          }
        } catch (_) {}
      } else {
        result.confirmed.push("Hospital no painel: " + liveQth.hospital);
      }
      result.inferred.push("Voce pode acionar a rota externa no app nativo pelo botao Cruz Vermelha no topo ou sacudindo o celular 3x.");
      result.actions.push({ label: "Tracando Rota Hospital (App Nativo)", toolId: "saude", run: function () {
        if (typeof global.azOpenHospitalQuickRoute === "function") global.azOpenHospitalQuickRoute("nexo_orchestrator");
      }});
      result.actions.push({ label: "Abrir Aba APH / Protocolos", toolId: "saude" });
      return result;
    }

    // 3) Intencao Estadios / Eventos
    if (/estadi|mineir|arena|mrv|independ|jogo|portao|torcid|evento/.test(q)) {
      result.intent = "estadios";
      result.title = "Estadios e Operacao de Eventos";
      result.confirmed.push("Estadios disponiveis em Unidades -> Estadios (ou Acesso Rapido -> Estadios): Mineirao (34o BPM), Arena MRV e Independencia.");
      result.inferred.push("Os croquis mostram setores, portoes de mandante/visitante e vias de acesso. Toque no mapa para dar zoom interativo.");
      result.pending.push("Confirmar escala oficial e portoes extras especificos do dia da partida.");
      result.actions.push({ label: "Abrir Estadios", toolId: "estadios" });
      result.actions.push({ label: "Tela Cheia Mineirao", toolId: "estadios", run: function () {
        if (typeof global.showView === "function") global.showView("estadios");
        if (typeof global.openStadiumScreen === "function") global.openStadiumScreen("mineirao");
        if (typeof global.azOpenStadiumFullscreen === "function") {
          setTimeout(function () { global.azOpenStadiumFullscreen("mineirao", "Mineirao • Setores e Portoes", "svgMapaMineirao"); }, 80);
        }
      }});
      return result;
    }

    // 4) Intencao Reconhecimento / Drone / Clima / Vento
    if (/drone|rpas|voo|vento|rajada|simulador|recon|m3e|m3t|foto/.test(q)) {
      result.intent = "recon_drone";
      result.title = "RECON / Drone e Janela de Voo";
      if (online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchWeatherBaseline === "function") {
        try {
          const w = await global.AzNexoCentral.fetchWeatherBaseline(pos.lat, pos.lon);
          if (w && w.ok) {
            result.confirmed.push("Telemetria climatica no ponto (Open-Meteo): " + w.label);
          }
        } catch (_) {}
      }
      result.confirmed.push("Modulos ativos: avaliacao RPAS (ventos/rajadas), receptor DJI M3E/M3T (XMP/LRF) e Simulador 3D USB Modo 2.");
      result.inferred.push("O NEXO atua como copiloto analitico; o piloto autorizado mantem total responsabilidade pelo voo e legislacao DECEA/SARPAS.");
      result.actions.push({ label: "Abrir Drones / Avaliar Voo", toolId: "rpas" });
      result.actions.push({ label: "Abrir Simulador 3D", toolId: "rpas", run: function () {
        if (typeof global.showView === "function") global.showView("rpas");
        if (typeof global.azLaunchEmbeddedSim3d === "function") global.azLaunchEmbeddedSim3d();
      }});
      return result;
    }

    // 5) Perguntas de "onde esta / como usa" -> Catálogo Interno do AZIMUTE!
    if (global.AzCatalog && typeof global.AzCatalog.findTools === "function") {
      const hits = global.AzCatalog.findTools(prompt);
      if (hits && hits.length) {
        const top = hits[0];
        result.intent = "catalog_help";
        result.title = top.name;
        result.confirmed.push("Onde encontrar: " + top.location);
        result.confirmed.push("Como funciona: " + top.purpose);
        result.inferred.push("Uso pratico: " + top.howToUse + " (Offline: " + (top.offlineReady ? "Sim" : "Requer internet") + ").");
        hits.slice(0, 3).forEach(function (tool) {
          result.actions.push({ label: "Abrir " + tool.name.split("(")[0].trim(), toolId: tool.id });
        });
        return result;
      }
    }

    // 6) Fallback honesto + Ponte IA Modo 1
    result.intent = "pesquisa_externa";
    result.title = "Consulta Contextual: " + prompt;
    result.confirmed.push("QTH atual: " + liveQth.street + " • Status: " + (online ? "Online" : "Offline"));
    result.pending.push("Este assunto nao esta fechado nos modulos locais. Use a IA Ponte (ChatGPT/Gemini) para pesquisar com fontes verificaveis sem inventar dados.");
    result.actions.push({ label: "Pesquisar via IA Ponte (Modo 1)", run: function () {
      if (typeof global.azOpenNexoModal === "function") global.azOpenNexoModal();
      if (global.AzNexoCentral && typeof global.AzNexoCentral.switchModalSubTab === "function") {
        global.AzNexoCentral.switchModalSubTab("ia");
      }
    }});
    result.actions.push({ label: "Ver Todas Ferramentas (Funcoes)", run: function () {
      if (typeof global.showView === "function") global.showView("atalhos");
    }});
    return result;
  }

  function formatReplySpeechText(res) {
    if (!res) return "";
    const parts = [res.title];
    if (res.confirmed && res.confirmed.length) parts.push(res.confirmed[0]);
    if (res.inferred && res.inferred.length) parts.push(res.inferred[0]);
    else if (res.pending && res.pending.length) parts.push(res.pending[0]);
    return parts.join(". ");
  }

  // ---- COPILOTO FLUTUANTE OPCIONAL ----
  function isCopilotEnabled() {
    try { return global.localStorage && global.localStorage.getItem(COPILOT_PREF_KEY) === "1"; } catch (_) { return false; }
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
    if (chk) chk.checked = on;
    if (wid) {
      wid.style.display = (on && curView !== "nexo") ? "flex" : "none";
    }
  }

  function updateCopilotSummary(text) {
    const el = global.document && global.document.getElementById("azNexoCopilotSummaryTxt");
    if (el && text) el.textContent = String(text).slice(0, 96);
  }

  // ---- RENDERIZACAO DA ABA CENTRAL NEXO (#view-nexo) ----
  function renderResponseCard(entry, container) {
    const card = global.document.createElement("div");
    card.className = "bg-[#161616] border border-[#332E24] rounded-2xl p-3.5 space-y-2.5 shadow-lg";
    const confHtml = (entry.confirmed || []).map(function (c) {
      return '<div class="text-xs text-[#F2F0EA] border-l-2 border-[#4ADE80] pl-2.5"><strong class="text-[#4ADE80] font-mono text-[10px] uppercase block">Confirmado</strong>' + escapeHtml(c) + "</div>";
    }).join("");
    const infHtml = (entry.inferred || []).map(function (c) {
      return '<div class="text-xs text-gray-200 border-l-2 border-[#C5A869] pl-2.5"><strong class="text-[#C5A869] font-mono text-[10px] uppercase block">Orientacao / Sugestao</strong>' + escapeHtml(c) + "</div>";
    }).join("");
    const pendHtml = (entry.pending || []).map(function (c) {
      return '<div class="text-xs text-amber-200 border-l-2 border-amber-400 pl-2.5"><strong class="text-amber-300 font-mono text-[10px] uppercase block">Pendente de Validacao</strong>' + escapeHtml(c) + "</div>";
    }).join("");

    card.innerHTML =
      '<div class="flex items-center justify-between gap-2 border-b border-[#2E2B24] pb-2">'
      + '<div class="min-w-0">'
      + (entry.query ? '<div class="text-[10.5px] font-mono text-gray-400 truncate">Voce: ' + escapeHtml(entry.query) + "</div>" : "")
      + '<strong class="text-sm font-military text-[#C5A869] uppercase tracking-wide block">' + escapeHtml(entry.title) + "</strong>"
      + "</div>"
      + '<button type="button" data-nexo-speak="1" class="px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] hover:bg-[#222] text-[#C5A869] border border-[#C5A869]/50 text-[10px] font-mono font-bold uppercase shrink-0 cursor-pointer">Ouvir</button>'
      + "</div>"
      + '<div class="space-y-2">' + confHtml + infHtml + pendHtml + "</div>"
      + '<div class="flex flex-wrap gap-2 pt-1" data-nexo-actions="1"></div>';

    const speakBtn = card.querySelector("[data-nexo-speak]");
    if (speakBtn) {
      speakBtn.addEventListener("click", function () {
        const spoken = formatReplySpeechText(entry);
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
          global.AzVoiceTactical.speakDynamic(spoken);
        } else if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakTts === "function") {
          global.AzVoiceTactical.speakTts(spoken);
        }
      });
    }

    const actWrap = card.querySelector("[data-nexo-actions]");
    if (actWrap && Array.isArray(entry.actions)) {
      entry.actions.forEach(function (act) {
        const b = global.document.createElement("button");
        b.type = "button";
        b.className = "px-3 py-2 min-h-[38px] rounded-xl bg-[#0D0D0D] hover:bg-[#221E15] text-[#F2F0EA] border border-[#C5A869]/60 text-[11px] font-bold cursor-pointer transition-all";
        b.textContent = act.label;
        b.addEventListener("click", function () {
          if (typeof act.run === "function") act.run();
          else if (act.toolId && global.AzCatalog) global.AzCatalog.openToolById(act.toolId);
        });
        actWrap.appendChild(b);
      });
    }
    container.appendChild(card);
  }

  async function renderConversationUi() {
    const doc = global.document;
    if (!doc) return;
    const feed = doc.getElementById("nexoCentralChatFeed");
    const healthBox = doc.getElementById("nexoCentralHealthStrip");
    if (healthBox) {
      const alerts = await computeSystemHealthAlerts();
      healthBox.innerHTML = alerts.map(function (a) {
        const col = a.level === "warn" ? "#FBBF24" : (a.level === "info" ? "#C5A869" : "#4ADE80");
        return '<div class="text-[11px] font-mono px-2.5 py-1.5 rounded-lg bg-[#0D0D0D] border border-[#2E2B24]" style="color:' + col + ';">' + escapeHtml(a.text) + "</div>";
      }).join("");
    }
    if (!feed) return;
    feed.innerHTML = "";
    const log = loadConversationLog();
    if (!log.length) {
      const intro = await interpretAndExecute("");
      renderResponseCard(intro, feed);
    } else {
      log.slice(-8).forEach(function (item) { renderResponseCard(item, feed); });
    }
    feed.scrollTop = feed.scrollHeight;
  }

  async function submitUserPrompt(text) {
    const res = await interpretAndExecute(text);
    saveConversationEntry(res);
    updateCopilotSummary(res.title + (res.confirmed[0] ? " • " + res.confirmed[0] : ""));
    renderConversationUi();

    try {
      const autoVoice = global.localStorage && global.localStorage.getItem("az_nexo_voice_auto_reply_v1") === "1";
      if (autoVoice && global.AzVoiceTactical) {
        const sp = formatReplySpeechText(res);
        if (typeof global.AzVoiceTactical.speakDynamic === "function") global.AzVoiceTactical.speakDynamic(sp);
        else if (typeof global.AzVoiceTactical.speakTts === "function") global.AzVoiceTactical.speakTts(sp);
      }
    } catch (_) {}
    return res;
  }

  function bindNexoCentralView() {
    const doc = global.document;
    if (!doc || doc._azNexoCentralBound) return;
    const inp = doc.getElementById("nexoCentralPromptInput");
    const sendBtn = doc.getElementById("nexoCentralSendBtn");
    const micBtn = doc.getElementById("nexoCentralMicBtn");
    const clearBtn = doc.getElementById("nexoCentralClearBtn");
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

    doc.querySelectorAll("[data-nexo-quick-ask]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const q = btn.getAttribute("data-nexo-quick-ask") || "";
        if (!q) return;
        submitUserPrompt(q);
      });
    });

    if (micBtn) {
      micBtn.addEventListener("click", function () {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.startListening === "function") {
          micBtn.textContent = "Ouvindo...";
          global.AzVoiceTactical.startListening({
            onResult: function (spokenTxt) {
              micBtn.textContent = "Falar";
              if (spokenTxt) {
                inp.value = spokenTxt;
                submitUserPrompt(spokenTxt);
              }
            },
            onError: function (msg) {
              micBtn.textContent = "Falar";
              if (typeof global.showToast === "function") global.showToast(msg || "Microfone indisponivel neste dispositivo.");
            }
          });
        } else if (typeof global.showToast === "function") {
          global.showToast("Reconhecimento de fala disponivel no Chrome/Android.");
        }
      });
    }

    syncCopilotWidgetUi();
    renderConversationUi();
  }

  global.azRefreshNexoCentralView = function () {
    bindNexoCentralView();
    renderConversationUi();
    syncCopilotWidgetUi();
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
    computeSystemHealthAlerts,
    isCopilotEnabled,
    setCopilotEnabled,
    syncCopilotWidgetUi,
    clearConversationLog,
    formatReplySpeechText
  };

  global.AzNexoOrchestrator = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
