/* AZIMUTE v3.0.1 — www/js/modules/nexo/nexo-central.js
 * ENTREGA 1 — NEXO WEB (Central de Contextualizacao, Ponte IA, Comparacao & Historico)
 * Evolucao estritamente aditiva sobre AzRuntime, AzContracts, AzIdb e AzDeslocamento.
 */
(function (global) {
  "use strict";

  const IA_PREFS_KEY = "az_nexo_ia_prefs_v1";
  const MISSION_PREFIX = "az_nexo_missions_v1_";
  const MAX_MISSIONS = 25;

  const OBJECTIVES = Object.freeze({
    cidade: Object.freeze({
      id: "cidade",
      label: "Cidade",
      subtitle: "Perfil e infraestrutura",
      modules: ["NOMAD", "APOIO E SERVICOS", "CONECTIVIDADE"]
    }),
    deslocamento: Object.freeze({
      id: "deslocamento",
      label: "Deslocamento",
      subtitle: "Chegada e mobilidade",
      modules: ["DESLOCAMENTO", "APOIO E SERVICOS", "CONECTIVIDADE", "NEXO VOZ"]
    }),
    eventos: Object.freeze({
      id: "eventos",
      label: "Eventos",
      subtitle: "Programacao e acontecimentos",
      modules: ["EVENTOS E LOCAIS", "NOMAD", "APOIO E SERVICOS"]
    }),
    territorio: Object.freeze({
      id: "territorio",
      label: "Territorio",
      subtitle: "Mapas e reconhecimento",
      modules: ["NOMAD", "RECON", "MAPAS E CAMADAS", "MAPAS OFFLINE"]
    })
  });

  const IA_PROVIDERS = Object.freeze({
    chatgpt: Object.freeze({
      id: "chatgpt",
      label: "ChatGPT",
      urlBase: "https://chatgpt.com/?q="
    }),
    gemini: Object.freeze({
      id: "gemini",
      label: "Gemini",
      urlBase: "https://gemini.google.com/app"
    }),
    dupla: Object.freeze({
      id: "dupla",
      label: "Dupla Analise (ChatGPT + Gemini)",
      urlBase: "https://chatgpt.com/?q="
    })
  });

  const FALLBACK_PLACES = Object.freeze({
    "belo horizonte": { name: "Belo Horizonte, MG", lat: -19.9191, lon: -43.9386 },
    "juiz de fora": { name: "Juiz de Fora, MG", lat: -21.7642, lon: -43.3503 },
    "contagem": { name: "Contagem, MG", lat: -19.9321, lon: -44.0539 },
    "betim": { name: "Betim, MG", lat: -19.9678, lon: -44.1983 },
    "montes claros": { name: "Montes Claros, MG", lat: -16.7282, lon: -43.8638 },
    "uberlandia": { name: "Uberlandia, MG", lat: -18.9186, lon: -48.2772 },
    "governador valadares": { name: "Governador Valadares, MG", lat: -18.8511, lon: -41.9494 },
    "ipatinga": { name: "Ipatinga, MG", lat: -19.4683, lon: -42.5369 },
    "ouro preto": { name: "Ouro Preto, MG", lat: -20.3856, lon: -43.5036 },
    "mariana": { name: "Mariana, MG", lat: -20.3778, lon: -43.4161 },
    "sao paulo": { name: "Sao Paulo, SP", lat: -23.5505, lon: -46.6333 },
    "rio de janeiro": { name: "Rio de Janeiro, RJ", lat: -22.9068, lon: -43.1729 },
    "brasilia": { name: "Brasilia, DF", lat: -15.7939, lon: -47.8828 }
  });

  const SECTION_MAP = [
    { key: "territorio", title: "Territorio e Acessos", rx: /territor|geograf|bairr|relev|hidrograf|viari|rodov|acesso|mobilidad|br-|mg-/i },
    { key: "clima", title: "Meteorologia e Risco", rx: /clim|tempo|inmet|chuva|alagament|tempest|temperatura|vento|umidade/i },
    { key: "apoio", title: "Apoio, Saude e Servicos", rx: /hospital|upa|pronto|saude|posto|seguranc|polic|bombeir|hotel|servi/i },
    { key: "eventos", title: "Eventos e Concentracao", rx: /event|estadio|arena|show|festival|jog|festa|aglomera|agenda/i },
    { key: "conectividade", title: "Conectividade Movel", rx: /tim|vivo|claro|anatel|4g|5g|sinal|cobertura|antena|operadora|sombra/i },
    { key: "fontes", title: "Fontes e Referencias", rx: /fonte|referenc|ibge|osm|openstreetmap|prefeitura|concession|http/i },
    { key: "pendentes", title: "Pendentes de Validacao", rx: /pendent|nao confirm|nao foi possivel|validar|incert|sem dado|verificar/i }
  ];

  function safeStorageGet(key) {
    try {
      return typeof global.localStorage !== "undefined" ? global.localStorage.getItem(key) : null;
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(key, val) {
    try {
      if (typeof global.localStorage !== "undefined") {
        global.localStorage.setItem(key, val);
      }
    } catch (_) {}
  }

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function normalizeText(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function getCurrentOperatorKey() {
    let raw = "";
    try {
      if (typeof global.azTacGetState === "function") {
        const st = global.azTacGetState();
        if (st && st.myQra) raw = st.myQra;
      }
    } catch (_) {}
    if (!raw) {
      raw = safeStorageGet("azimute_tac_qra")
        || safeStorageGet("az_current_user")
        || (global.azTacState && global.azTacState.myQra)
        || "OPERADOR";
    }
    const slug = normalizeText(raw).replace(/[^a-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
    return slug || "operador";
  }

  function getCurrentOperatorLabel() {
    try {
      if (typeof global.azTacGetState === "function") {
        const st = global.azTacGetState();
        if (st && st.myQra) return String(st.myQra).trim();
      }
    } catch (_) {}
    return safeStorageGet("azimute_tac_qra") || "OPERADOR";
  }

  function getAiPrefs() {
    const fallback = { provider: "chatgpt", mode: "prompt_bridge", autoCompare: true };
    const raw = safeStorageGet(IA_PREFS_KEY);
    if (!raw) return fallback;
    try {
      const parsed = JSON.parse(raw);
      return {
        provider: IA_PROVIDERS[parsed.provider] ? parsed.provider : "chatgpt",
        mode: "prompt_bridge",
        autoCompare: parsed.autoCompare !== false
      };
    } catch (_) {
      return fallback;
    }
  }

  function setAiPrefs(next) {
    const cur = getAiPrefs();
    const merged = {
      provider: next && IA_PROVIDERS[next.provider] ? next.provider : cur.provider,
      mode: "prompt_bridge",
      autoCompare: next && typeof next.autoCompare === "boolean" ? next.autoCompare : cur.autoCompare
    };
    safeStorageSet(IA_PREFS_KEY, JSON.stringify(merged));
    return merged;
  }

  async function resolveContextPlace(cityQuery) {
    const q = String(cityQuery || "").trim();
    if (!q) {
      if (global.azimuteCurrentGps && Number.isFinite(Number(global.azimuteCurrentGps.lat))) {
        return {
          name: "Localizacao Atual (GPS)",
          lat: Number(global.azimuteCurrentGps.lat),
          lon: Number(global.azimuteCurrentGps.lng || global.azimuteCurrentGps.lon),
          source: "gps_atual"
        };
      }
      return null;
    }
    if (global.AzDeslocamento && typeof global.AzDeslocamento.resolvePlace === "function") {
      try {
        const found = await global.AzDeslocamento.resolvePlace(q);
        if (found && Number.isFinite(Number(found.lat)) && Number.isFinite(Number(found.lon))) {
          return {
            name: found.nome || found.name || q,
            lat: Number(found.lat),
            lon: Number(found.lon),
            source: found.source || "deslocamento_resolver"
          };
        }
      } catch (_) {}
    }
    const norm = normalizeText(q);
    for (const key of Object.keys(FALLBACK_PLACES)) {
      if (norm === key || norm.indexOf(key) !== -1) {
        const hit = FALLBACK_PLACES[key];
        return { name: hit.name, lat: hit.lat, lon: hit.lon, source: "tabela_offline" };
      }
    }
    return { name: q, lat: null, lon: null, source: "texto_usuario" };
  }

  async function fetchWeatherBaseline(lat, lon, opts) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
      return { ok: false, offline: true, label: "Sem coordenadas para telemetria climatica" };
    }
    if (typeof global.fetch !== "function") {
      return { ok: false, offline: true, label: "Ambiente sem fetch externo (modo offline)" };
    }
    const cfg = opts && typeof opts === "object" ? opts : {};
    const days = Math.min(16, Math.max(0, Number(cfg.forecastDays) || 0));
    let url = "https://api.open-meteo.com/v1/forecast?latitude=" + encodeURIComponent(lat)
      + "&longitude=" + encodeURIComponent(lon)
      + "&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code&timezone=America%2FSao_Paulo";
    if (days > 0) {
      url += "&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max&forecast_days=" + days;
    }
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), days > 0 ? 2800 : 1600) : null;
    try {
      const resp = await global.fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (!resp || !resp.ok) throw new Error("http_" + (resp ? resp.status : "fail"));
      const data = await resp.json();
      const c = data && data.current ? data.current : null;
      if (!c) throw new Error("empty_weather");
      const out = {
        ok: true,
        offline: false,
        tempC: c.temperature_2m,
        humidityPct: c.relative_humidity_2m,
        windKmh: c.wind_speed_10m,
        code: c.weather_code,
        source: "Open-Meteo",
        label: c.temperature_2m + " C | Umid. " + c.relative_humidity_2m + "% | Vento " + c.wind_speed_10m + " km/h",
        dailySummary: "",
        tomorrowText: ""
      };
      if (days > 0 && data.daily && Array.isArray(data.daily.temperature_2m_max) && data.daily.temperature_2m_max.length) {
        const d = data.daily;
        const mins = (d.temperature_2m_min || []).filter(Number.isFinite);
        const maxs = (d.temperature_2m_max || []).filter(Number.isFinite);
        const rains = (d.precipitation_sum || []).map(function (v) { return Number(v) || 0; });
        const rainDays = rains.filter(function (v) { return v >= 2.0; }).length;
        const maxWind = Math.max.apply(null, (d.wind_speed_10m_max || [0]).map(function (v) { return Number(v) || 0; }));
        if (d.temperature_2m_max.length > 1) {
          out.tomorrowText = "Amanha: " + Math.round(d.temperature_2m_min[1]) + " a " + Math.round(d.temperature_2m_max[1]) + " C" +
            (d.precipitation_probability_max ? (", chance chuva " + d.precipitation_probability_max[1] + "%") : "");
        }
        if (mins.length && maxs.length) {
          out.dailySummary = "Janela " + d.temperature_2m_max.length + "d: " +
            Math.round(Math.min.apply(null, mins)) + " a " + Math.round(Math.max.apply(null, maxs)) + " C | " +
            "Chuva relevante em " + rainDays + " dia(s) | Rajadas ate " + Math.round(maxWind) + " km/h";
        }
      }
      return out;
    } catch (_) {
      if (timer) clearTimeout(timer);
      return { ok: false, offline: true, label: "Clima externo indisponivel (modo offline)", dailySummary: "", tomorrowText: "" };
    }
  }

  async function fetchRegionalWebSummary(placeName) {
    const clean = String(placeName || "").split(",")[0].trim();
    if (!clean || typeof global.fetch !== "function" || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      return { ok: false, summary: "", sourceUrl: "" };
    }
    const slug = encodeURIComponent(clean.replace(/\s+/g, "_"));
    const url = "https://pt.wikipedia.org/api/rest_v1/page/summary/" + slug;
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), 2200) : null;
    try {
      const resp = await global.fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (!resp || !resp.ok) return { ok: false, summary: "", sourceUrl: "" };
      const j = await resp.json();
      const extract = String(j && j.extract ? j.extract : "").replace(/\s+/g, " ").trim();
      const pageUrl = (j && j.content_urls && j.content_urls.desktop && j.content_urls.desktop.page) || "";
      if (!extract) return { ok: false, summary: "", sourceUrl: "" };
      const shortExtract = extract.split(/(?<=[.!?])\s+/).slice(0, 2).join(" ");
      return { ok: true, summary: shortExtract, sourceUrl: pageUrl, sourceLabel: "Wikipedia PT" };
    } catch (_) {
      if (timer) clearTimeout(timer);
      return { ok: false, summary: "", sourceUrl: "" };
    }
  }

  async function fetchLiveWebSearch(rawQuery) {
    const cleanQ = String(rawQuery || "").replace(/[?!]+$/g, "").trim();
    if (!cleanQ || typeof global.fetch !== "function" || (typeof navigator !== "undefined" && navigator.onLine === false)) {
      return { ok: false, summary: "", sourceUrl: "", title: "" };
    }
    const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
    const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 2600) : null;
    try {
      const wikiUrl = "https://pt.wikipedia.org/w/api.php?action=opensearch&search=" + encodeURIComponent(cleanQ) + "&limit=3&namespace=0&format=json&origin=*";
      const ddgUrl = "https://api.duckduckgo.com/?q=" + encodeURIComponent(cleanQ) + "&format=json&no_html=1&skip_disambig=1";
      const [wikiRes, ddgRes] = await Promise.all([
        global.fetch(wikiUrl, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) { return r && r.ok ? r.json() : null; }).catch(function () { return null; }),
        global.fetch(ddgUrl, ctrl ? { signal: ctrl.signal } : undefined).then(function (r) { return r && r.ok ? r.json() : null; }).catch(function () { return null; })
      ]);
      if (timer) clearTimeout(timer);

      if (ddgRes && ddgRes.AbstractText && String(ddgRes.AbstractText).trim()) {
        return {
          ok: true,
          title: String(ddgRes.Heading || cleanQ),
          summary: String(ddgRes.AbstractText).trim(),
          sourceUrl: String(ddgRes.AbstractURL || ""),
          sourceLabel: String(ddgRes.AbstractSource || "Web")
        };
      }
      const wikiTitle = Array.isArray(wikiRes) && Array.isArray(wikiRes[1]) ? wikiRes[1][0] : "";
      if (wikiTitle) {
        const reg = await fetchRegionalWebSummary(wikiTitle);
        if (reg && reg.ok && reg.summary) {
          return {
            ok: true,
            title: wikiTitle,
            summary: reg.summary,
            sourceUrl: reg.sourceUrl || (Array.isArray(wikiRes[3]) ? wikiRes[3][0] : ""),
            sourceLabel: "Wikipedia PT"
          };
        }
      }
      return { ok: false, summary: "", sourceUrl: "", title: "" };
    } catch (_) {
      if (timer) clearTimeout(timer);
      return { ok: false, summary: "", sourceUrl: "", title: "" };
    }
  }

  async function inspectOfflineShardCoverage(cityName) {
    const res = { shardCount: 0, matchedUnits: 0, sampleHospitals: [] };
    if (!global.AzIdb || typeof global.AzIdb.getAll !== "function") return res;
    try {
      const shards = await global.AzIdb.getAll("shards");
      res.shardCount = Array.isArray(shards) ? shards.length : 0;
      const needle = normalizeText(String(cityName || "").split(",")[0]);
      if (Array.isArray(shards)) {
        for (const s of shards) {
          const items = [].concat(
            (s && Array.isArray(s.items)) ? s.items : [],
            (s && s.data && Array.isArray(s.data.units)) ? s.data.units : [],
            (s && s.data && Array.isArray(s.data.unidades)) ? s.data.unidades : [],
            (s && s.data && Array.isArray(s.data.hospitals)) ? s.data.hospitals : []
          );
          for (const it of items) {
            const hay = normalizeText((it.municipio || "") + " " + (it.cidade || "") + " " + (it.nome || "") + " " + (it.endereco || ""));
            if (!needle || hay.indexOf(needle) !== -1) {
              res.matchedUnits += 1;
              if (res.sampleHospitals.length < 4 && /hosp|upa|saude|pronto|pam|socorro/i.test(String(it.nome || it.categoria || ""))) {
                res.sampleHospitals.push(it.nome || it.sigla || "Unidade");
              }
            }
          }
        }
      }
    } catch (_) {}
    return res;
  }

  function buildResearchPrompt(opts) {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const city = String(cfg.city || "Municipio nao especificado").trim();
    const objId = OBJECTIVES[cfg.objective] ? cfg.objective : "cidade";
    const obj = OBJECTIVES[objId];
    const providerId = IA_PROVIDERS[cfg.provider] ? cfg.provider : "chatgpt";
    const nowIso = cfg.timestamp || new Date().toISOString().slice(0, 16).replace("T", " ");
    const coordsTxt = Number.isFinite(Number(cfg.lat)) && Number.isFinite(Number(cfg.lon))
      ? Number(cfg.lat).toFixed(4) + ", " + Number(cfg.lon).toFixed(4)
      : "nao informadas";
    const weatherNote = cfg.weatherLabel ? ("\n- Telemetria local AZIMUTE: " + cfg.weatherLabel) : "";

    return [
      "MISSAO CONTEXTUAL AZIMUTE / NEXO (Ponte Modo 1 - Custo Zero)",
      "Local/Destino: " + city,
      "Coordenadas de referencia: " + coordsTxt,
      "Data/Hora da consulta: " + nowIso,
      "Objetivo principal: " + obj.label + " (" + obj.subtitle + ")",
      "Modulos acionados: " + obj.modules.join(", ") + weatherNote,
      "IA selecionada: " + IA_PROVIDERS[providerId].label,
      "",
      "REGRAS OBRIGATORIAS DE RIGOR E FONTES:",
      "1. IA nao substitui fonte verificavel. Separe claramente FATOS VERIFICADOS de ITENS PENDENTES DE VALIDACAO.",
      "2. Nao invente nomes, datas, horarios, telefones, bloqueios viarios ou cobertura de sinal.",
      "3. Priorize fontes verificaveis: IBGE, INMET, ANATEL, OpenStreetMap, Prefeitura/Defesa Civil, Concessionarias/ANTT.",
      "4. Sempre que informar dado factual, cite a fonte e o periodo/data de referencia.",
      "",
      "ESTRUTURA SOLICITADA:",
      "- resumo: sintese operacional de 3 linhas.",
      "- territorio: relevo, hidrografia, bairros centrais, principais rodovias e vias de acesso.",
      "- clima: riscos meteorologicos, alerta de chuva/calor/vento e referencia INMET.",
      "- apoio: hospitais, UPAs, postos de seguranca, bases de apoio e vias de escoamento.",
      "- eventos: acontecimentos relevantes na data/periodo ou confirme se nao ha fonte oficial local.",
      "- conectividade: panorama de operadoras (TIM, Vivo, Claro) e possiveis zonas de sombra (ANATEL).",
      "- fontes: lista objetiva de orgaos e links publicos.",
      "- pendentes: lista do que precisa confirmacao manual antes da operacao.",
      "",
      "NO FINAL DA RESPOSTA, INCLUA TAMBEM ESTE BLOCO JSON PARA IMPORTACAO AUTOMATICA NO AZIMUTE:",
      "```json",
      "{",
      '  "resumo": "...",',
      '  "territorio": ["..."],',
      '  "clima": ["..."],',
      '  "apoio": ["..."],',
      '  "eventos": ["..."],',
      '  "conectividade": ["..."],',
      '  "fontes": ["IBGE", "INMET", "ANATEL", "OpenStreetMap"],',
      '  "pendentes": ["..."],',
      '  "pontos": [{ "nome": "Ponto de Referencia", "lat": -21.7642, "lon": -43.3503, "categoria": "apoio" }]',
      "}",
      "```"
    ].join("\n");
  }

  function extractJsonBlock(rawText) {
    const str = String(rawText || "").trim();
    if (!str) return null;
    const candidates = [str];
    const fenced = str.match(/```(?:json)?\s*([\s\S]*?)```/gi);
    if (fenced) {
      for (const block of fenced) {
        const inner = block.replace(/^```(?:json)?\s*/i, "").replace(/```$/, "").trim();
        candidates.unshift(inner);
      }
    }
    const firstBrace = str.indexOf("{");
    const lastBrace = str.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      candidates.push(str.slice(firstBrace, lastBrace + 1));
    }
    for (const c of candidates) {
      if (!c.startsWith("{")) continue;
      try {
        const parsed = JSON.parse(c);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          return parsed;
        }
      } catch (_) {}
    }
    return null;
  }

  function normalizeStringList(val) {
    if (!val) return [];
    if (Array.isArray(val)) {
      return val.map((x) => {
        if (typeof x === "string") return x.trim();
        if (x && typeof x === "object") return JSON.stringify(x);
        return "";
      }).filter(Boolean);
    }
    if (typeof val === "string") {
      return val.split(/\r?\n/).map((s) => s.replace(/^[-*\u2022\d.)\s]+/, "").trim()).filter(Boolean);
    }
    return [];
  }

  function extractCoordPins(rawText, jsonPins) {
    const pins = [];
    const seen = new Set();
    if (Array.isArray(jsonPins)) {
      for (const p of jsonPins) {
        const lat = Number(p && (p.lat !== undefined ? p.lat : p.latitude));
        const lon = Number(p && (p.lon !== undefined ? p.lon : p.lng !== undefined ? p.lng : p.longitude));
        if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
          const key = lat.toFixed(4) + "," + lon.toFixed(4);
          if (!seen.has(key)) {
            seen.add(key);
            pins.push({
              nome: String((p && (p.nome || p.name || p.title)) || "Ponto NEXO").slice(0, 60),
              lat,
              lon,
              categoria: String((p && p.categoria) || "referencia").slice(0, 24)
            });
          }
        }
      }
    }
    const coordRx = /(-?\d{1,2}\.\d{3,7})\s*[,;\s]\s*(-?\d{1,3}\.\d{3,7})/g;
    let match;
    while ((match = coordRx.exec(String(rawText || ""))) !== null && pins.length < 15) {
      const lat = Number(match[1]);
      const lon = Number(match[2]);
      if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
        const key = lat.toFixed(4) + "," + lon.toFixed(4);
        if (!seen.has(key)) {
          seen.add(key);
          pins.push({ nome: "Coord " + key, lat, lon, categoria: "extraida" });
        }
      }
    }
    return pins;
  }

  function parseAiReport(rawText, providerLabel) {
    const text = String(rawText || "").trim();
    const prov = String(providerLabel || "IA Externa");
    const sections = {
      territorio: [],
      clima: [],
      apoio: [],
      eventos: [],
      conectividade: [],
      fontes: [],
      pendentes: []
    };
    if (!text) {
      return {
        provider: prov,
        format: "empty",
        resumo: "",
        sections,
        pins: [],
        urls: [],
        numbers: []
      };
    }

    const jsonObj = extractJsonBlock(text);
    let resumo = "";
    let format = "text";

    if (jsonObj) {
      format = "json";
      resumo = String(jsonObj.resumo || jsonObj.summary || "").trim();
      sections.territorio = normalizeStringList(jsonObj.territorio || jsonObj.territory);
      sections.clima = normalizeStringList(jsonObj.clima || jsonObj.weather);
      sections.apoio = normalizeStringList(jsonObj.apoio || jsonObj.services || jsonObj.saude);
      sections.eventos = normalizeStringList(jsonObj.eventos || jsonObj.events);
      sections.conectividade = normalizeStringList(jsonObj.conectividade || jsonObj.connectivity);
      sections.fontes = normalizeStringList(jsonObj.fontes || jsonObj.sources);
      sections.pendentes = normalizeStringList(jsonObj.pendentes || jsonObj.unconfirmed);
    } else {
      const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      let activeKey = null;
      const summaryLines = [];
      for (const rawLine of lines) {
        if (/^```/.test(rawLine)) continue;
        const clean = rawLine.replace(/^#+\s*/, "").replace(/\*\*/g, "").trim();
        let switched = false;
        const looksHeading = /^#{1,4}\s/.test(rawLine) || /^\*\*[^*]+\*\*:?/.test(rawLine) || /^[A-Za-zÀ-ÿ\s,]{3,42}:$/.test(clean);
        for (const sec of SECTION_MAP) {
          if (looksHeading && sec.rx.test(clean)) {
            activeKey = sec.key;
            const afterColon = clean.split(":").slice(1).join(":").trim();
            if (afterColon) sections[activeKey].push(afterColon);
            switched = true;
            break;
          }
        }
        if (switched) continue;
        const bullet = clean.replace(/^[-*\u2022\d.)\s]+/, "").trim();
        if (!bullet) continue;
        if (activeKey && sections[activeKey]) {
          sections[activeKey].push(bullet);
        } else {
          let matched = false;
          for (const sec of SECTION_MAP) {
            if (sec.rx.test(bullet)) {
              sections[sec.key].push(bullet);
              matched = true;
              break;
            }
          }
          if (!matched && summaryLines.length < 3) summaryLines.push(bullet);
        }
      }
      resumo = summaryLines.join(" ").slice(0, 360);
      if (!resumo) resumo = lines[0].slice(0, 240);
    }

    const urlMatches = text.match(/https?:\/\/[^\s)>"']+/g) || [];
    const urls = Array.from(new Set(urlMatches));
    for (const u of urls) {
      if (sections.fontes.indexOf(u) === -1) sections.fontes.push(u);
    }
    const pins = extractCoordPins(text, jsonObj && (jsonObj.pontos || jsonObj.pins || jsonObj.pois));
    const numMatches = text.match(/\b\d+(?:[.,]\d+)?\s?(?:km|m|%|c|°c|mw|hab|mil)\b/gi) || [];

    return {
      provider: prov,
      format,
      resumo: resumo || "Relatorio importado com sucesso.",
      sections,
      pins,
      urls,
      numbers: Array.from(new Set(numMatches.map((x) => x.toLowerCase())))
    };
  }

  function extractTopicTokens(list) {
    const stop = new Set(["para", "com", "sem", "uma", "uns", "das", "dos", "que", "por", "em", "na", "no", "de", "da", "do", "as", "os", "e", "ou", "ao", "nas", "nos"]);
    const out = new Set();
    for (const item of (list || [])) {
      const words = normalizeText(item).split(/[^a-z0-9]+/);
      for (const w of words) {
        if (w.length >= 4 && !stop.has(w)) out.add(w);
      }
    }
    return out;
  }

  function compareDualResponses(parsedA, parsedB) {
    if (!parsedA || !parsedB || parsedB.format === "empty") {
      return {
        compared: false,
        consensos: [],
        divergencias: [],
        apenasA: [],
        apenasB: [],
        mergedSections: parsedA ? parsedA.sections : {}
      };
    }
    const consensos = [];
    const divergencias = [];
    const apenasA = [];
    const apenasB = [];
    const mergedSections = {};

    for (const sec of SECTION_MAP) {
      const arrA = (parsedA.sections && parsedA.sections[sec.key]) || [];
      const arrB = (parsedB.sections && parsedB.sections[sec.key]) || [];
      mergedSections[sec.key] = Array.from(new Set([].concat(arrA, arrB)));

      if (arrA.length && arrB.length) {
        const tokA = extractTopicTokens(arrA);
        const tokB = extractTopicTokens(arrB);
        let overlap = 0;
        for (const t of tokA) {
          if (tokB.has(t)) overlap += 1;
        }
        if (overlap > 0) {
          consensos.push(sec.title + ": ambas as IAs convergentes (" + overlap + " termos em comum)");
        } else {
          divergencias.push(sec.title + ": pontos distintos entre " + parsedA.provider + " e " + parsedB.provider + " (requer conferencia)");
        }
      } else if (arrA.length && !arrB.length) {
        apenasA.push(sec.title + ": citado apenas em " + parsedA.provider);
      } else if (!arrA.length && arrB.length) {
        apenasB.push(sec.title + ": citado apenas em " + parsedB.provider);
      }
    }

    const numsA = new Set(parsedA.numbers || []);
    const numsB = new Set(parsedB.numbers || []);
    for (const na of numsA) {
      if (!numsB.has(na)) {
        const unit = na.replace(/[\d.,\s]+/g, "");
        for (const nb of numsB) {
          if (nb.replace(/[\d.,\s]+/g, "") === unit && nb !== na) {
            divergencias.push("Divergencia numerica: " + parsedA.provider + " (" + na + ") vs " + parsedB.provider + " (" + nb + ")");
            break;
          }
        }
      }
    }

    if (apenasA.length || apenasB.length) {
      mergedSections.pendentes = Array.from(new Set(
        (mergedSections.pendentes || []).concat(apenasA, apenasB)
      ));
    }

    return {
      compared: true,
      consensos,
      divergencias,
      apenasA,
      apenasB,
      mergedSections
    };
  }

  function listMissions(operatorKey) {
    const key = MISSION_PREFIX + (operatorKey || getCurrentOperatorKey());
    const raw = safeStorageGet(key);
    if (!raw) return [];
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  async function saveMission(mission) {
    const owner = mission.owner || getCurrentOperatorKey();
    const list = listMissions(owner).filter((m) => m && m.id !== mission.id);
    list.unshift(mission);
    const trimmed = list.slice(0, MAX_MISSIONS);
    safeStorageSet(MISSION_PREFIX + owner, JSON.stringify(trimmed));

    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try {
        await global.AzIdb.put("packages", {
          id: "nexo_mission_" + owner + "_" + mission.id,
          type: "nexo_mission",
          owner,
          updatedAt: Date.now(),
          mission
        });
      } catch (_) {}
    }

    if (global.AzRuntime && global.AzRuntime.events && global.AzContracts && global.AzContracts.TOPICS) {
      try {
        const topic = global.AzContracts.TOPICS.NEXO_MISSION_READY || "nexo:mission_ready";
        const datum = global.AzContracts.createTrustedDatum({
          value: mission,
          source: "nexo_web",
          confidence: mission.comparison && mission.comparison.compared ? "exact" : "estimated",
          ttlMs: 3600000
        });
        global.AzRuntime.events.emit(topic, datum);
      } catch (_) {}
    }
    return mission;
  }

  function deleteMission(missionId, operatorKey) {
    const owner = operatorKey || getCurrentOperatorKey();
    const list = listMissions(owner).filter((m) => m && m.id !== missionId);
    safeStorageSet(MISSION_PREFIX + owner, JSON.stringify(list));
    return list;
  }

  async function consolidateMission(opts) {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const place = cfg.place || (await resolveContextPlace(cfg.city || ""));
    const objId = OBJECTIVES[cfg.objective] ? cfg.objective : "cidade";
    const provId = IA_PROVIDERS[cfg.provider] ? cfg.provider : getAiPrefs().provider;
    const weather = cfg.weather || (place && Number.isFinite(place.lat) ? await fetchWeatherBaseline(place.lat, place.lon) : { ok: false, offline: true, label: "Sem telemetria" });
    const shards = cfg.shards || await inspectOfflineShardCoverage(place ? place.name : cfg.city);

    const parsedA = parseAiReport(cfg.rawA || "", cfg.providerALabel || (provId === "gemini" ? "Gemini" : "ChatGPT"));
    const hasB = Boolean(String(cfg.rawB || "").trim());
    const parsedB = hasB ? parseAiReport(cfg.rawB, cfg.providerBLabel || "Gemini") : null;
    const comparison = compareDualResponses(parsedA, parsedB);
    const mergedSections = comparison.compared ? comparison.mergedSections : parsedA.sections;

    if (weather && weather.ok && (!mergedSections.clima || !mergedSections.clima.length)) {
      mergedSections.clima = ["Telemetria atual (" + weather.source + "): " + weather.label];
    }
    if (shards && shards.matchedUnits > 0) {
      mergedSections.apoio = Array.from(new Set([
        "Base offline AZIMUTE: " + shards.matchedUnits + " unidades cadastradas na regiao" + (shards.sampleHospitals.length ? " (" + shards.sampleHospitals.join(", ") + ")" : "")
      ].concat(mergedSections.apoio || [])));
    }

    const pins = []
      .concat(parsedA.pins || [])
      .concat(parsedB ? (parsedB.pins || []) : []);
    if (!pins.length && place && Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
      pins.push({
        nome: place.name || "Destino NEXO",
        lat: place.lat,
        lon: place.lon,
        categoria: "alvo"
      });
    }

    const mission = {
      id: "nxm_" + Date.now().toString(36),
      createdAt: Date.now(),
      createdAtIso: new Date().toISOString(),
      owner: getCurrentOperatorKey(),
      ownerLabel: getCurrentOperatorLabel(),
      city: (cfg.city && String(cfg.city).trim()) || (place && place.name) || "Destino",
      lat: place ? place.lat : null,
      lon: place ? place.lon : null,
      objective: objId,
      objectiveLabel: OBJECTIVES[objId].label,
      modules: OBJECTIVES[objId].modules,
      provider: provId,
      resumo: parsedA.resumo || ("Missao contextual registrada para " + ((place && place.name) || cfg.city || "destino")),
      weather,
      shards,
      sections: mergedSections,
      comparison,
      pins,
      sources: mergedSections.fontes || []
    };

    return saveMission(mission);
  }

  function plotMissionOnMap(mission) {
    if (!mission) return false;
    try {
      if (typeof global.showView === "function") {
        global.showView("gps");
      }
      if (Number.isFinite(Number(mission.lat)) && Number.isFinite(Number(mission.lon))) {
        if (typeof global.azShowGeoSearchGeometry === "function") {
          global.azShowGeoSearchGeometry({
            lat: mission.lat,
            lon: mission.lon,
            displayName: mission.city
          });
        } else if (global.azGeoMap && typeof global.azGeoMap.easeTo === "function") {
          global.azGeoMap.easeTo({ center: [Number(mission.lon), Number(mission.lat)], zoom: 12.2, duration: 550 });
        }
      }
      const gm = global.azGeoMap;
      if (gm && typeof gm.getSource === "function" && Array.isArray(mission.pins) && mission.pins.length) {
        const features = mission.pins.map((p, idx) => ({
          type: "Feature",
          properties: { nome: p.nome || ("POI " + (idx + 1)), categoria: p.categoria || "referencia" },
          geometry: { type: "Point", coordinates: [Number(p.lon), Number(p.lat)] }
        }));
        const fc = { type: "FeatureCollection", features };
        const src = gm.getSource("az-nexo-mission-pins");
        if (src && typeof src.setData === "function") {
          src.setData(fc);
        } else if (typeof gm.addSource === "function" && typeof gm.addLayer === "function") {
          gm.addSource("az-nexo-mission-pins", { type: "geojson", data: fc });
          gm.addLayer({
            id: "az-nexo-mission-pins-layer",
            type: "circle",
            source: "az-nexo-mission-pins",
            paint: {
              "circle-radius": 7,
              "circle-color": "#C5A869",
              "circle-stroke-width": 2,
              "circle-stroke-color": "#010101"
            }
          });
        }
      }
      if (typeof global.azCloseNexoModal === "function") {
        global.azCloseNexoModal();
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  function sendMissionToDeslocamento(mission) {
    if (!mission) return false;
    try {
      if (typeof global.azCloseNexoModal === "function") {
        global.azCloseNexoModal();
      }
      if (typeof global.azOpenDeslocamentoModal === "function") {
        global.azOpenDeslocamentoModal();
      }
      const destInp = global.document && global.document.getElementById("azDeslocDestInput");
      if (destInp && mission.city) {
        destInp.value = mission.city;
      }
      if (global.AzDeslocamento && typeof global.AzDeslocamento.planTrip === "function" && mission.city) {
        setTimeout(() => {
          global.AzDeslocamento.planTrip({ dest: mission.city }).catch(() => {});
        }, 60);
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  // ---- UI CONTROLLER DENTRO DO #azNexoModal (SOMENTE NO BROWSER) ----
  let uiBound = false;
  let activeSubTab = "monitor";
  let lastPreparedContext = null;

  function setStatusMsg(msg, isWarn) {
    const el = global.document && global.document.getElementById("azNexoWebStatusLine");
    if (!el) return;
    el.textContent = msg;
    el.style.color = isWarn ? "#FBBF24" : "#C5A869";
  }

  function switchModalSubTab(tabId) {
    activeSubTab = tabId;
    const doc = global.document;
    if (!doc) return;
    const tabs = ["monitor", "central", "ia", "historico"];
    tabs.forEach((t) => {
      const btn = doc.querySelector('[data-nexo-tab="' + t + '"]');
      const pane = doc.getElementById("azNexoPane_" + t);
      if (btn) btn.classList.toggle("is-active", t === tabId);
      if (pane) pane.style.display = t === tabId ? "flex" : "none";
    });
    if (tabId === "historico") renderHistoryList();
  }

  function renderDistributionCards(objId) {
    const doc = global.document;
    const box = doc && doc.getElementById("azNexoWebDistributionBox");
    if (!box) return;
    const obj = OBJECTIVES[objId] || OBJECTIVES.cidade;
    box.innerHTML = obj.modules.map((m) => (
      '<span style="display:inline-flex;align-items:center;padding:3px 7px;border-radius:6px;background:#161616;border:1px solid rgba(197,168,105,0.45);color:#F2F0EA;font-size:10px;font-weight:700;">'
      + escapeHtml(m) + "</span>"
    )).join("");
  }

  function renderAiUiState() {
    const doc = global.document;
    if (!doc) return;
    const prefs = getAiPrefs();
    const provSel = doc.getElementById("azNexoWebAiProvider");
    if (provSel) provSel.value = prefs.provider;
    const wrapB = doc.getElementById("azNexoWebReportBWrap");
    if (wrapB) wrapB.style.display = prefs.provider === "dupla" ? "flex" : "none";
  }

  function renderConsolidatedPreview(mission) {
    const doc = global.document;
    const box = doc && doc.getElementById("azNexoWebPreviewBox");
    if (!box || !mission) return;
    const secs = mission.sections || {};
    const rows = SECTION_MAP.map((s) => {
      const arr = secs[s.key] || [];
      if (!arr.length) return "";
      const highlight = s.key === "pendentes" ? "#FBBF24" : "#C5A869";
      return '<div style="border-left:2px solid ' + highlight + ';padding-left:8px;margin-top:4px;">'
        + '<div style="font-size:10px;font-weight:800;color:' + highlight + ';">' + escapeHtml(s.title.toUpperCase()) + "</div>"
        + '<div style="font-size:11px;color:#F2F0EA;line-height:1.35;">' + arr.slice(0, 3).map(escapeHtml).join("<br>") + "</div>"
        + "</div>";
    }).filter(Boolean).join("");

    let compHtml = "";
    if (mission.comparison && mission.comparison.compared) {
      const c = mission.comparison;
      compHtml = '<div style="margin-top:6px;padding:6px;background:#111111;border:1px solid #332E24;border-radius:6px;font-size:10.5px;">'
        + '<strong style="color:#4ADE80;">CONSENSO:</strong> ' + escapeHtml((c.consensos || []).join(" | ") || "Estruturas alinhadas")
        + (c.divergencias && c.divergencias.length
          ? '<br><strong style="color:#FBBF24;">DIVERGENCIAS:</strong> ' + escapeHtml(c.divergencias.join(" | "))
          : "")
        + "</div>";
    }

    box.style.display = "flex";
    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">'
      + '<strong style="color:#C5A869;font-size:11.5px;">' + escapeHtml(mission.city) + " • " + escapeHtml(mission.objectiveLabel.toUpperCase()) + "</strong>"
      + '<span style="font-size:10px;color:#4ADE80;">SALVO EM MINHAS PESQUISAS</span>'
      + "</div>"
      + '<div style="font-size:11px;color:#F2F0EA;">' + escapeHtml(mission.resumo) + "</div>"
      + compHtml
      + (rows || '<div style="font-size:10.5px;color:#B0ACA1;">Nenhuma secao estruturada detectada.</div>')
      + '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:6px;">'
      + '<button type="button" id="azNexoWebPlotLastBtn" class="az-atak-tool-btn is-active" style="min-height:38px;font-size:10.5px;">Ver Pinos no Mapa</button>'
      + '<button type="button" id="azNexoWebSendDeslocBtn" class="az-atak-tool-btn" style="min-height:38px;font-size:10.5px;">Ir p/ Deslocamento</button>'
      + "</div>";

    const plotBtn = doc.getElementById("azNexoWebPlotLastBtn");
    if (plotBtn) plotBtn.onclick = () => plotMissionOnMap(mission);
    const dslBtn = doc.getElementById("azNexoWebSendDeslocBtn");
    if (dslBtn) dslBtn.onclick = () => sendMissionToDeslocamento(mission);
  }

  function renderHistoryList() {
    const doc = global.document;
    const listEl = doc && doc.getElementById("azNexoWebHistoryList");
    if (!listEl) return;
    const ownerLabelEl = doc.getElementById("azNexoWebOwnerBadge");
    if (ownerLabelEl) ownerLabelEl.textContent = "SENHOR / QRA: " + getCurrentOperatorLabel().toUpperCase();
    const items = listMissions();
    if (!items.length) {
      listEl.innerHTML = '<div style="font-size:11px;color:#B0ACA1;padding:10px;border:1px dashed #332E24;border-radius:8px;text-align:center;">Nenhuma pesquisa salva para este perfil ainda.</div>';
      return;
    }
    listEl.innerHTML = items.map((m) => (
      '<div style="background:#010101;border:1px solid #332E24;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:5px;">'
      + '<div style="display:flex;justify-content:space-between;gap:6px;align-items:center;">'
      + '<strong style="color:#C5A869;font-size:11.5px;">' + escapeHtml(m.city) + '</strong>'
      + '<span style="font-size:9.5px;color:#B0ACA1;">' + escapeHtml(m.objectiveLabel || m.objective) + " • " + new Date(m.createdAt || Date.now()).toLocaleDateString("pt-BR") + "</span>"
      + "</div>"
      + '<div style="font-size:10.5px;color:#F2F0EA;line-height:1.3;">' + escapeHtml((m.resumo || "").slice(0, 140)) + "</div>"
      + '<div style="display:flex;gap:6px;flex-wrap:wrap;">'
      + '<button type="button" data-nexo-hist-open="' + escapeHtml(m.id) + '" class="az-atak-tool-btn is-active" style="min-height:34px;font-size:10px;padding:4px 8px;">Abrir</button>'
      + '<button type="button" data-nexo-hist-map="' + escapeHtml(m.id) + '" class="az-atak-tool-btn" style="min-height:34px;font-size:10px;padding:4px 8px;">Mapa</button>'
      + '<button type="button" data-nexo-hist-dsl="' + escapeHtml(m.id) + '" class="az-atak-tool-btn" style="min-height:34px;font-size:10px;padding:4px 8px;">Deslocamento</button>'
      + '<button type="button" data-nexo-hist-del="' + escapeHtml(m.id) + '" class="az-atak-tool-btn is-danger" style="min-height:34px;font-size:10px;padding:4px 8px;">Excluir</button>'
      + "</div>"
      + "</div>"
    )).join("");

    listEl.querySelectorAll("[data-nexo-hist-open]").forEach((b) => {
      b.onclick = () => {
        const hit = listMissions().find((x) => x.id === b.getAttribute("data-nexo-hist-open"));
        if (hit) {
          switchModalSubTab("ia");
          renderConsolidatedPreview(hit);
        }
      };
    });
    listEl.querySelectorAll("[data-nexo-hist-map]").forEach((b) => {
      b.onclick = () => {
        const hit = listMissions().find((x) => x.id === b.getAttribute("data-nexo-hist-map"));
        if (hit) plotMissionOnMap(hit);
      };
    });
    listEl.querySelectorAll("[data-nexo-hist-dsl]").forEach((b) => {
      b.onclick = () => {
        const hit = listMissions().find((x) => x.id === b.getAttribute("data-nexo-hist-dsl"));
        if (hit) sendMissionToDeslocamento(hit);
      };
    });
    listEl.querySelectorAll("[data-nexo-hist-del]").forEach((b) => {
      b.onclick = () => {
        deleteMission(b.getAttribute("data-nexo-hist-del"));
        renderHistoryList();
      };
    });
  }

  async function prepareMissionContextFromUi() {
    const doc = global.document;
    if (!doc) return null;
    const cityInp = doc.getElementById("azNexoWebCityInput");
    const objSel = doc.getElementById("azNexoWebObjectiveSelect");
    const provSel = doc.getElementById("azNexoWebAiProvider");
    const baseBox = doc.getElementById("azNexoWebBaselineBox");
    const promptBox = doc.getElementById("azNexoWebPromptOut");

    const cityQuery = cityInp ? cityInp.value.trim() : "";
    const objId = objSel ? objSel.value : "cidade";
    const provId = provSel ? provSel.value : getAiPrefs().provider;
    setStatusMsg("Resolvendo cidade e telemetria verificavel...", false);

    const place = await resolveContextPlace(cityQuery);
    const shards = await inspectOfflineShardCoverage(place ? place.name : cityQuery);
    let weather = { ok: false, offline: true, label: "Consultando Open-Meteo..." };

    const updateContextDom = (w) => {
      lastPreparedContext = { place, objective: objId, provider: provId, weather: w, shards };
      if (baseBox) {
        baseBox.style.display = "flex";
        baseBox.innerHTML =
          '<div><span style="color:#B0ACA1;">LOCAL RESOLVIDO:</span> <strong style="color:#F2F0EA;">'
          + escapeHtml((place && place.name) || cityQuery || "GPS")
          + (place && Number.isFinite(place.lat) ? (" (" + place.lat.toFixed(4) + ", " + place.lon.toFixed(4) + ")") : "")
          + "</strong></div>"
          + '<div><span style="color:#B0ACA1;">CLIMA VERIFICAVEL:</span> <strong style="color:' + (w.ok ? "#4ADE80" : "#FBBF24") + ';">'
          + escapeHtml(w.label) + "</strong></div>"
          + '<div><span style="color:#B0ACA1;">SHARDS OFFLINE NA REGIAO:</span> <strong style="color:#C5A869;">'
          + shards.matchedUnits + " unidades (" + shards.shardCount + " pacotes IDB)</strong></div>";
      }
      const promptText = buildResearchPrompt({
        city: (place && place.name) || cityQuery,
        lat: place ? place.lat : null,
        lon: place ? place.lon : null,
        objective: objId,
        provider: provId,
        weatherLabel: w.label
      });
      if (promptBox) promptBox.value = promptText;
    };

    renderDistributionCards(objId);
    updateContextDom(weather);

    if (place && Number.isFinite(place.lat)) {
      weather = await fetchWeatherBaseline(place.lat, place.lon);
      updateContextDom(weather);
    } else {
      weather = { ok: false, offline: true, label: "Informe ou busque um municipio para clima" };
      updateContextDom(weather);
    }
    setStatusMsg("Contexto pronto. Use Ponte Modo 1 ou gere missao local.", false);
    return lastPreparedContext;
  }

  function bindUi() {
    const doc = global.document;
    if (!doc || uiBound) return;
    const modal = doc.getElementById("azNexoModal");
    if (!modal) return;
    uiBound = true;

    doc.querySelectorAll("[data-nexo-tab]").forEach((btn) => {
      btn.addEventListener("click", () => switchModalSubTab(btn.getAttribute("data-nexo-tab")));
    });

    const objSel = doc.getElementById("azNexoWebObjectiveSelect");
    if (objSel) {
      objSel.addEventListener("change", () => renderDistributionCards(objSel.value));
    }

    const provSel = doc.getElementById("azNexoWebAiProvider");
    if (provSel) {
      provSel.addEventListener("change", () => {
        setAiPrefs({ provider: provSel.value });
        renderAiUiState();
      });
    }

    const gpsBtn = doc.getElementById("azNexoWebUseGpsBtn");
    if (gpsBtn) {
      gpsBtn.addEventListener("click", () => {
        const cityInp = doc.getElementById("azNexoWebCityInput");
        if (cityInp) cityInp.value = "";
        prepareMissionContextFromUi();
      });
    }

    const prepBtn = doc.getElementById("azNexoWebPrepareBtn");
    if (prepBtn) {
      prepBtn.addEventListener("click", () => prepareMissionContextFromUi());
    }

    const goIaBtn = doc.getElementById("azNexoWebToIaBtn");
    if (goIaBtn) {
      goIaBtn.addEventListener("click", async () => {
        await prepareMissionContextFromUi();
        switchModalSubTab("ia");
      });
    }

    const copyBtn = doc.getElementById("azNexoWebCopyPromptBtn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        if (!lastPreparedContext) await prepareMissionContextFromUi();
        const promptBox = doc.getElementById("azNexoWebPromptOut");
        if (promptBox && promptBox.value) {
          try {
            if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
              await global.navigator.clipboard.writeText(promptBox.value);
            }
          } catch (_) {}
          setStatusMsg("Prompt estruturado copiado para a area de transferencia.", false);
        }
      });
    }

    const openGptBtn = doc.getElementById("azNexoWebOpenChatGptBtn");
    if (openGptBtn) {
      openGptBtn.addEventListener("click", async () => {
        if (!lastPreparedContext) await prepareMissionContextFromUi();
        const promptBox = doc.getElementById("azNexoWebPromptOut");
        const q = promptBox ? promptBox.value.slice(0, 1800) : "";
        try {
          if (q && global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
            await global.navigator.clipboard.writeText(promptBox.value);
          }
        } catch (_) {}
        if (typeof global.open === "function") {
          global.open("https://chatgpt.com/?q=" + encodeURIComponent(q), "_blank", "noopener,noreferrer");
        }
        setStatusMsg("ChatGPT aberto em nova aba (prompt tambem copiado).", false);
      });
    }

    const openGemBtn = doc.getElementById("azNexoWebOpenGeminiBtn");
    if (openGemBtn) {
      openGemBtn.addEventListener("click", async () => {
        if (!lastPreparedContext) await prepareMissionContextFromUi();
        const promptBox = doc.getElementById("azNexoWebPromptOut");
        if (promptBox && promptBox.value) {
          try {
            if (global.navigator && global.navigator.clipboard && global.navigator.clipboard.writeText) {
              await global.navigator.clipboard.writeText(promptBox.value);
            }
          } catch (_) {}
        }
        if (typeof global.open === "function") {
          global.open("https://gemini.google.com/app", "_blank", "noopener,noreferrer");
        }
        setStatusMsg("Gemini aberto em nova aba e prompt copiado (Ctrl+V para colar).", false);
      });
    }

    const importBtn = doc.getElementById("azNexoWebConsolidateBtn");
    if (importBtn) {
      importBtn.addEventListener("click", async () => {
        if (!lastPreparedContext) await prepareMissionContextFromUi();
        const cityInp = doc.getElementById("azNexoWebCityInput");
        const objSel2 = doc.getElementById("azNexoWebObjectiveSelect");
        const rawAEl = doc.getElementById("azNexoWebReportAInput");
        const rawBEl = doc.getElementById("azNexoWebReportBInput");
        const mission = await consolidateMission({
          city: cityInp ? cityInp.value : "",
          place: lastPreparedContext ? lastPreparedContext.place : null,
          weather: lastPreparedContext ? lastPreparedContext.weather : null,
          shards: lastPreparedContext ? lastPreparedContext.shards : null,
          objective: objSel2 ? objSel2.value : "cidade",
          provider: getAiPrefs().provider,
          rawA: rawAEl ? rawAEl.value : "",
          rawB: rawBEl ? rawBEl.value : ""
        });
        renderConsolidatedPreview(mission);
        renderHistoryList();
        setStatusMsg("Missao consolidada e salva em Minhas Pesquisas.", false);
      });
    }

    renderAiUiState();
    renderDistributionCards("cidade");
    switchModalSubTab("monitor");
  }

  function refreshOnModalOpen() {
    bindUi();
    renderAiUiState();
    renderHistoryList();
  }

  if (global.document && global.document.readyState !== "loading") {
    bindUi();
  } else if (global.document && typeof global.document.addEventListener === "function") {
    global.document.addEventListener("DOMContentLoaded", bindUi);
  }

  const api = {
    OBJECTIVES,
    IA_PROVIDERS,
    getCurrentOperatorKey,
    getAiPrefs,
    setAiPrefs,
    resolveContextPlace,
    fetchWeatherBaseline,
    fetchRegionalWebSummary,
    fetchLiveWebSearch,
    inspectOfflineShardCoverage,
    buildResearchPrompt,
    parseAiReport,
    compareDualResponses,
    consolidateMission,
    listMissions,
    deleteMission,
    plotMissionOnMap,
    sendMissionToDeslocamento,
    switchModalSubTab,
    refreshOnModalOpen
  };

  global.AzNexoCentral = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
