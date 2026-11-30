/* ==========================================================================
   AZIMUTE — www/js/modules/deslocamento/deslocamento-engine.js
   Modulo aditivo DESLOCAMENTO: Planejamento e acompanhamento de viagens
   - Custo Zero (OSRM publico quando online + corredor geodesico offline).
   - Integrado ao NEXO (calcRouteProgressPercent), NEXO VOZ e AzIdb.
   - Zero alteracao em layout principal, Orbe ou navegacao existente.
   ========================================================================== */
(function (global) {
  "use strict";

  const STORAGE_KEY = "az_deslocamento_active_v1";
  const HISTORY_KEY = "az_deslocamento_history_v1";

  const LOCAL_CITIES_MG = [
    { nome: "Belo Horizonte", aliases: ["bh", "belo horizonte", "centro bh"], lat: -19.9191, lon: -43.9386 },
    { nome: "Contagem", aliases: ["contagem", "18 bpm"], lat: -19.9162, lon: -44.0809 },
    { nome: "Betim", aliases: ["betim"], lat: -19.9678, lon: -44.1984 },
    { nome: "Juiz de Fora", aliases: ["juiz de fora", "jf"], lat: -21.7642, lon: -43.3503 },
    { nome: "Sete Lagoas", aliases: ["sete lagoas"], lat: -19.4658, lon: -44.2469 },
    { nome: "Ouro Preto", aliases: ["ouro preto"], lat: -20.3856, lon: -43.5036 },
    { nome: "Mariana", aliases: ["mariana"], lat: -20.3778, lon: -43.4161 },
    { nome: "Nova Lima", aliases: ["nova lima"], lat: -19.9856, lon: -43.8469 },
    { nome: "Sabara", aliases: ["sabara"], lat: -19.8861, lon: -43.8069 },
    { nome: "Santa Luzia", aliases: ["santa luzia"], lat: -19.7697, lon: -43.8514 },
    { nome: "Vespasiano", aliases: ["vespasiano"], lat: -19.6919, lon: -43.9233 },
    { nome: "Lagoa Santa", aliases: ["lagoa santa"], lat: -19.6275, lon: -43.8897 },
    { nome: "Divinopolis", aliases: ["divinopolis"], lat: -20.1386, lon: -44.8839 },
    { nome: "Montes Claros", aliases: ["montes claros", "moc"], lat: -16.7286, lon: -43.8578 },
    { nome: "Uberlandia", aliases: ["uberlandia"], lat: -18.9186, lon: -48.2772 },
    { nome: "Governador Valadares", aliases: ["governador valadares", "gv"], lat: -18.8511, lon: -41.9494 },
    { nome: "Ipatinga", aliases: ["ipatinga", "vale do aco"], lat: -19.4683, lon: -42.5367 },
    { nome: "Pouso Alegre", aliases: ["pouso alegre"], lat: -22.2300, lon: -45.9364 },
    { nome: "Barbacena", aliases: ["barbacena"], lat: -21.2258, lon: -43.7736 },
    { nome: "Congonhas", aliases: ["congonhas"], lat: -20.4997, lon: -43.8578 }
  ];

  const HIGHWAYS_TOLL_HINTS = [
    { axis: "BR-040 (Sul / Juiz de Fora / Rio)", minLat: -22.2, maxLat: -20.0, minLon: -44.2, maxLon: -43.0, note: "Eixo BR-040 com pracas de pedagio (Itabirito/Conselheiro Lafaiete/Barbacena/Juiz de Fora)." },
    { axis: "BR-040 (Norte / Sete Lagoas / Brasilia)", minLat: -19.8, maxLat: -16.5, minLon: -45.5, maxLon: -43.8, note: "Eixo BR-040 Norte com controle rodoviario e pracas de pedagio." },
    { axis: "BR-381 (Fernao Dias / Sul)", minLat: -22.9, maxLat: -20.0, minLon: -46.8, maxLon: -44.0, note: "Eixo BR-381 Fernao Dias com pracas de pedagio ao longo do percurso." },
    { axis: "BR-262 / BR-381 (Leste)", minLat: -20.2, maxLat: -18.8, minLon: -43.8, maxLon: -41.5, note: "Corredor Leste com trechos de serra e fiscalizacao rodoviaria." }
  ];

  const rt = global.AzRuntime || null;
  const contracts = global.AzContracts || null;
  const TOPICS = contracts ? contracts.TOPICS : {
    GPS_FIX: "gps:fix",
    DESLOCAMENTO_PLAN_READY: "deslocamento:plan_ready",
    DESLOCAMENTO_PROGRESS: "deslocamento:progress"
  };

  let currentPlan = null;
  let activeTrip = loadSavedActiveTrip();
  let spokenMilestones = new Set();
  let lastDeviationAlertMs = 0;

  function normStr(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .trim()
      .toLowerCase();
  }

  function haversineMeters(lat1, lon1, lat2, lon2) {
    const r = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return r * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDuration(sec) {
    const totalMin = Math.max(1, Math.round(Number(sec || 0) / 60));
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    return h > 0 ? (h + "h " + String(m).padStart(2, "0") + "min") : (m + " min");
  }

  function getCurrentGpsPoint() {
    const fix = rt && rt.gps ? rt.gps.getLastFix() : null;
    if (fix && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)) {
      return { nome: "GPS Atual", lat: fix.lat, lon: fix.lng, source: "gps" };
    }
    const tacPos = global.AzTac && global.AzTac.tac ? global.AzTac.tac.myPos : null;
    if (tacPos && Number.isFinite(tacPos.lat) && Number.isFinite(tacPos.lng)) {
      return { nome: "GPS Atual", lat: tacPos.lat, lon: tacPos.lng, source: "tac" };
    }
    if (typeof global.azimuteLastGeoLat === "number" && typeof global.azimuteLastGeoLon === "number") {
      return { nome: "Posicao Atual", lat: global.azimuteLastGeoLat, lon: global.azimuteLastGeoLon, source: "global" };
    }
    return { nome: "Belo Horizonte (Padrao)", lat: -19.9191, lon: -43.9386, source: "default" };
  }

  async function resolvePlace(query) {
    const raw = String(query || "").trim();
    const n = normStr(raw);
    if (!n || n === "gps" || n === "gps atual" || n === "minha posicao" || n === "atual") {
      return getCurrentGpsPoint();
    }

    const coordMatch = raw.match(/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (coordMatch) {
      return {
        nome: coordMatch[1] + ", " + coordMatch[2],
        lat: parseFloat(coordMatch[1]),
        lon: parseFloat(coordMatch[2]),
        source: "coords"
      };
    }

    for (let i = 0; i < LOCAL_CITIES_MG.length; i++) {
      const c = LOCAL_CITIES_MG[i];
      if (normStr(c.nome) === n || c.aliases.some(function (a) { return n.includes(a); })) {
        return { nome: c.nome, lat: c.lat, lon: c.lon, source: "offline-catalog" };
      }
    }

    if (typeof fetch === "function" && (typeof navigator === "undefined" || navigator.onLine !== false)) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, 6000);
        const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=" + encodeURIComponent(raw);
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          const rows = await res.json();
          if (Array.isArray(rows) && rows.length && rows[0].lat && rows[0].lon) {
            return {
              nome: String(rows[0].display_name || raw).split(",")[0].trim(),
              lat: parseFloat(rows[0].lat),
              lon: parseFloat(rows[0].lon),
              source: "nominatim"
            };
          }
        }
      } catch (_) {}
    }

    return null;
  }

  function buildOfflineGeometry(orig, dest, curveSign) {
    const steps = 10;
    const coords = [];
    const dLat = dest.lat - orig.lat;
    const dLon = dest.lon - orig.lon;
    const offsetScale = curveSign ? (0.04 * curveSign) : 0;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const arch = Math.sin(t * Math.PI) * offsetScale;
      coords.push([
        +(orig.lon + dLon * t - dLat * arch).toFixed(6),
        +(orig.lat + dLat * t + dLon * arch).toFixed(6)
      ]);
    }
    return coords;
  }

  function detectTollAndHighwayHints(orig, dest, distanceKm) {
    if (distanceKm < 25) return ["Trecho urbano/metropolitano — sem previsao de pedagio rodoviario."];
    const midLat = (orig.lat + dest.lat) / 2;
    const midLon = (orig.lon + dest.lon) / 2;
    const matches = HIGHWAYS_TOLL_HINTS.filter(function (h) {
      return midLat >= h.minLat && midLat <= h.maxLat && midLon >= h.minLon && midLon <= h.maxLon;
    }).map(function (h) { return h.note; });
    if (!matches.length) {
      matches.push("Trecho intermunicipal (~" + Math.round(distanceKm) + " km): confira eventuais pracas de pedagio e postos na via.");
    }
    return matches;
  }

  function buildPlannedStops(distanceKm, durationSec) {
    const stops = [];
    const intervalKm = 150;
    if (distanceKm >= 140) {
      const count = Math.floor(distanceKm / intervalKm);
      for (let i = 1; i <= count; i++) {
        const frac = (i * intervalKm) / distanceKm;
        stops.push({
          km: Math.round(i * intervalKm),
          etaText: formatDuration(durationSec * frac),
          label: "Parada recomendada #" + i + " (abastecimento / descanso)"
        });
      }
    }
    return stops;
  }

  async function findCorridorSupportPoints(coords) {
    if (!Array.isArray(coords) || coords.length < 2) return [];
    const pts = [];
    const shard = global.AzIdb ? await global.AzIdb.get("shards", "rmbh-unidades-v1") : null;
    const data = shard && shard.data ? shard.data : {};
    const candidates = []
      .concat((data.hospitals || []).map(function (h) { return { kind: "Hospital", nome: h.nome, lat: h.lat, lon: h.lon }; }))
      .concat((data.unidades || []).map(function (u) { return { kind: "Unidade", nome: u.nome, lat: u.lat, lon: u.lon }; }));
    if (!candidates.length) return pts;

    const sampleIdx = [0, Math.floor(coords.length / 2), coords.length - 1];
    const seen = new Set();
    candidates.forEach(function (c) {
      if (!Number.isFinite(c.lat) || !Number.isFinite(c.lon) || seen.has(c.nome)) return;
      let minM = Infinity;
      sampleIdx.forEach(function (idx) {
        const pt = coords[idx];
        const d = haversineMeters(pt[1], pt[0], c.lat, c.lon);
        if (d < minM) minM = d;
      });
      if (minM <= 18000) {
        seen.add(c.nome);
        pts.push({ kind: c.kind, nome: c.nome, distanceKm: +(minM / 1000).toFixed(1), lat: c.lat, lon: c.lon });
      }
    });
    pts.sort(function (a, b) { return a.distanceKm - b.distanceKm; });
    return pts.slice(0, 6);
  }

  async function planTrip(opts) {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const orig = cfg.originCoords
      ? { nome: cfg.origin || "Origem", lat: Number(cfg.originCoords.lat), lon: Number(cfg.originCoords.lon), source: "custom" }
      : await resolvePlace(cfg.origin || "gps");
    const dest = cfg.destCoords
      ? { nome: cfg.dest || "Destino", lat: Number(cfg.destCoords.lat), lon: Number(cfg.destCoords.lon), source: "custom" }
      : await resolvePlace(cfg.dest || "");

    if (!orig || !dest || !Number.isFinite(orig.lat) || !Number.isFinite(dest.lat)) {
      return { ok: false, error: "Informe origem e destino validos (ex.: Belo Horizonte e Juiz de Fora)." };
    }

    const kmPerLiter = Math.max(3, Math.min(40, Number(cfg.kmPerLiter) || 11));
    const departureIso = cfg.departureAt || new Date().toISOString();
    const depMs = Number.isFinite(Date.parse(departureIso)) ? Date.parse(departureIso) : Date.now();

    let routes = [];
    let sourceTag = "offline-geodesic";
    let confidence = "estimated";

    if (typeof fetch === "function" && (typeof navigator === "undefined" || navigator.onLine !== false) && !cfg.forceOffline) {
      try {
        const ctrl = new AbortController();
        const timer = setTimeout(function () { ctrl.abort(); }, 8000);
        const url = "https://router.project-osrm.org/route/v1/driving/" +
          orig.lon + "," + orig.lat + ";" + dest.lon + "," + dest.lat +
          "?overview=full&geometries=geojson&alternatives=true&steps=false";
        const res = await fetch(url, { signal: ctrl.signal });
        clearTimeout(timer);
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.routes) && data.routes.length) {
            sourceTag = "osrm-driving";
            confidence = "exact";
            routes = data.routes.slice(0, 3).map(function (r, idx) {
              const distKm = +(Number(r.distance || 0) / 1000).toFixed(1);
              const durSec = Math.round(Number(r.duration || 0));
              const coords = r.geometry && Array.isArray(r.geometry.coordinates) ? r.geometry.coordinates : buildOfflineGeometry(orig, dest, 0);
              return {
                id: "route_" + idx,
                label: idx === 0 ? "Rota Principal" : ("Alternativa " + idx),
                distanceKm: distKm,
                durationSec: durSec,
                durationText: formatDuration(durSec),
                etaIso: new Date(depMs + durSec * 1000).toISOString(),
                fuelLitersEst: +(distKm / kmPerLiter).toFixed(1),
                geometry: coords
              };
            });
          }
        }
      } catch (_) {}
    }

    if (!routes.length) {
      const linearKm = haversineMeters(orig.lat, orig.lon, dest.lat, dest.lon) / 1000;
      const roadKm = +(Math.max(1, linearKm * 1.24)).toFixed(1);
      const altRoadKm = +(Math.max(1, linearKm * 1.33)).toFixed(1);
      const speedKmh = roadKm > 45 ? 72 : 36;
      const durMain = Math.round((roadKm / speedKmh) * 3600);
      const durAlt = Math.round((altRoadKm / (speedKmh * 0.96)) * 3600);
      routes = [
        {
          id: "route_0",
          label: "Corredor Principal (Offline Est.)",
          distanceKm: roadKm,
          durationSec: durMain,
          durationText: formatDuration(durMain),
          etaIso: new Date(depMs + durMain * 1000).toISOString(),
          fuelLitersEst: +(roadKm / kmPerLiter).toFixed(1),
          geometry: buildOfflineGeometry(orig, dest, 0)
        },
        {
          id: "route_1",
          label: "Alternativa Secundaria (Offline Est.)",
          distanceKm: altRoadKm,
          durationSec: durAlt,
          durationText: formatDuration(durAlt),
          etaIso: new Date(depMs + durAlt * 1000).toISOString(),
          fuelLitersEst: +(altRoadKm / kmPerLiter).toFixed(1),
          geometry: buildOfflineGeometry(orig, dest, 1)
        }
      ];
    }

    const primary = routes[0];
    const [supportPoints] = await Promise.all([findCorridorSupportPoints(primary.geometry)]);
    const tollHints = detectTollAndHighwayHints(orig, dest, primary.distanceKm);
    const stops = buildPlannedStops(primary.distanceKm, primary.durationSec);

    const planValue = {
      id: "trip_" + Date.now().toString(36),
      createdAt: Date.now(),
      departureAt: new Date(depMs).toISOString(),
      origin: orig,
      destination: dest,
      selectedIndex: 0,
      routes: routes,
      tollHints: tollHints,
      stops: stops,
      supportPoints: supportPoints
    };

    const wrapped = contracts && typeof contracts.createTrustedDatum === "function"
      ? contracts.createTrustedDatum({
          value: planValue,
          source: sourceTag,
          confidence: confidence,
          ttlMs: 3600000
        })
      : { value: planValue, source: sourceTag, confidence: confidence, updatedAt: Date.now() };

    currentPlan = wrapped;
    if (rt && rt.events) {
      rt.events.emit(TOPICS.DESLOCAMENTO_PLAN_READY, wrapped);
    }
    return { ok: true, plan: wrapped };
  }

  function selectRouteIndex(idx) {
    if (!currentPlan || !currentPlan.value || !Array.isArray(currentPlan.value.routes)) return null;
    const i = Number(idx);
    if (!Number.isInteger(i) || i < 0 || i >= currentPlan.value.routes.length) return null;
    currentPlan.value.selectedIndex = i;
    renderModalState();
    return currentPlan.value.routes[i];
  }

  function loadSavedActiveTrip() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  }

  function saveActiveTrip(trip) {
    activeTrip = trip || null;
    try {
      if (activeTrip) global.localStorage.setItem(STORAGE_KEY, JSON.stringify(activeTrip));
      else global.localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}
  }

  function recordTripHistory(entry) {
    try {
      const prev = JSON.parse(global.localStorage.getItem(HISTORY_KEY) || "[]") || [];
      prev.unshift(entry);
      global.localStorage.setItem(HISTORY_KEY, JSON.stringify(prev.slice(0, 20)));
    } catch (_) {}
  }

  async function startActiveTrip(routeIdx) {
    if (!currentPlan || !currentPlan.value) return { ok: false, error: "Calcule uma viagem primeiro." };
    const pv = currentPlan.value;
    const idx = Number.isInteger(routeIdx) ? routeIdx : (pv.selectedIndex || 0);
    const r = pv.routes[idx] || pv.routes[0];
    if (!r) return { ok: false, error: "Rota selecionada invalida." };

    const trip = {
      id: pv.id,
      startedAt: Date.now(),
      originName: pv.origin.nome,
      destName: pv.destination.nome,
      originLat: pv.origin.lat,
      originLon: pv.origin.lon,
      destLat: pv.destination.lat,
      destLon: pv.destination.lon,
      routeLabel: r.label,
      distanceKm: r.distanceKm,
      durationText: r.durationText,
      geometry: r.geometry,
      lastProgress: { active: true, percent: 0, remainingM: Math.round(r.distanceKm * 1000), deviationM: 0 }
    };

    spokenMilestones = new Set();
    saveActiveTrip(trip);
    recordTripHistory({
      id: trip.id,
      startedAt: trip.startedAt,
      route: trip.originName + " -> " + trip.destName,
      distanceKm: trip.distanceKm
    });

    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try {
        await global.AzIdb.put("packages", {
          id: "deslocamento_active",
          trip: trip,
          updatedAt: Date.now()
        });
      } catch (_) {}
    }

    if (global.AzNexo && typeof global.AzNexo.runCycle === "function") {
      try { await global.AzNexo.runCycle(trip.geometry); } catch (_) {}
    }

    if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speakTts === "function") {
      global.AzVoiceTactical.speakTts(
        "Deslocamento iniciado para " + trip.destName + ". Distancia estimada de " + trip.distanceKm + " quilometros."
      );
    }

    if (typeof global.azimuteGeoRouteTo === "function" || (global.AzTac && typeof global.AzTac.generateRouteToTarget === "function")) {
      if (typeof global.showView === "function") {
        try { global.showView("gps"); } catch (_) {}
      }
      if (global.AzTac && typeof global.AzTac.generateRouteToTarget === "function") {
        global.AzTac.generateRouteToTarget(trip.destLat, trip.destLon, trip.destName);
      } else {
        global.azimuteGeoRouteTo(trip.destLat, trip.destLon, trip.destName, false);
      }
    }

    renderModalState();
    return { ok: true, trip: trip };
  }

  function stopActiveTrip() {
    saveActiveTrip(null);
    spokenMilestones = new Set();
    if (global.AzNexo && typeof global.AzNexo.runCycle === "function") {
      try { global.AzNexo.runCycle([]); } catch (_) {}
    }
    renderModalState();
    return { ok: true };
  }

  function updateTripProgressFromFix(fix) {
    if (!activeTrip || !fix || !Number.isFinite(fix.lat) || !Number.isFinite(fix.lng)) return null;
    if (!global.AzNexo || typeof global.AzNexo.calcRouteProgressPercent !== "function") return null;

    const prog = global.AzNexo.calcRouteProgressPercent(fix.lat, fix.lng, activeTrip.geometry);
    activeTrip.lastProgress = prog;
    saveActiveTrip(activeTrip);

    if (typeof global.AzNexo.runCycle === "function") {
      try { global.AzNexo.runCycle(activeTrip.geometry); } catch (_) {}
    }

    const evtPayload = {
      tripId: activeTrip.id,
      destName: activeTrip.destName,
      progress: prog,
      ts: Date.now()
    };
    if (rt && rt.events) {
      rt.events.emit(TOPICS.DESLOCAMENTO_PROGRESS, evtPayload);
    }

    const speak = global.AzVoiceTactical && typeof global.AzVoiceTactical.speakTts === "function"
      ? global.AzVoiceTactical.speakTts
      : null;

    if (speak && prog.active) {
      const milestones = [25, 50, 75, 90];
      milestones.forEach(function (ms) {
        if (prog.percent >= ms && !spokenMilestones.has(ms)) {
          spokenMilestones.add(ms);
          const remKm = (prog.remainingM / 1000).toFixed(1);
          speak("Deslocamento em " + ms + " por cento. Restam " + remKm + " quilometros para " + activeTrip.destName + ".");
        }
      });
      if (prog.deviationM > 280 && (Date.now() - lastDeviationAlertMs > 45000)) {
        lastDeviationAlertMs = Date.now();
        speak("Atencao: desvio de " + prog.deviationM + " metros em relacao ao trajeto planejado.");
      }
    }

    renderModalState();
    return prog;
  }

  function renderModalState() {
    if (typeof document === "undefined") return;
    const statusBadge = document.getElementById("azDeslocStatusBadge");
    const routesWrap = document.getElementById("azDeslocRoutesList");
    const stopsWrap = document.getElementById("azDeslocDetailsBox");
    const startBtn = document.getElementById("azDeslocStartMapBtn");
    const stopBtn = document.getElementById("azDeslocStopBtn");

    if (activeTrip) {
      const pct = activeTrip.lastProgress ? activeTrip.lastProgress.percent : 0;
      const remKm = activeTrip.lastProgress ? (activeTrip.lastProgress.remainingM / 1000).toFixed(1) : activeTrip.distanceKm;
      if (statusBadge) {
        statusBadge.textContent = "EM VIAGEM: " + activeTrip.destName.toUpperCase() + " • " + pct + "% (RESTAM " + remKm + " KM)";
        statusBadge.style.color = "#4ADE80";
      }
      if (stopBtn) stopBtn.style.display = "inline-flex";
    } else if (currentPlan && currentPlan.value) {
      if (statusBadge) {
        statusBadge.textContent = "PLANO PRONTO: " + currentPlan.value.origin.nome.toUpperCase() + " -> " + currentPlan.value.destination.nome.toUpperCase();
        statusBadge.style.color = "#C5A869";
      }
      if (stopBtn) stopBtn.style.display = "none";
    } else {
      if (statusBadge) {
        statusBadge.textContent = "AGUARDANDO ORIGEM E DESTINO";
        statusBadge.style.color = "#B0ACA1";
      }
      if (stopBtn) stopBtn.style.display = "none";
    }

    if (routesWrap) {
      if (currentPlan && currentPlan.value && currentPlan.value.routes.length) {
        const pv = currentPlan.value;
        routesWrap.innerHTML = pv.routes.map(function (r, idx) {
          const active = idx === pv.selectedIndex;
          return '<button type="button" data-desloc-route-idx="' + idx + '" style="width:100%;text-align:left;padding:8px 10px;border-radius:8px;border:1px solid ' +
            (active ? '#C5A869' : '#332E24') + ';background:' + (active ? '#1C1912' : '#010101') +
            ';color:#F2F0EA;cursor:pointer;display:flex;justify-content:space-between;align-items:center;gap:8px;font-family:monospace;">' +
            '<span><strong style="color:' + (active ? '#C5A869' : '#F2F0EA') + ';">' + r.label + '</strong><br>' +
            '<span style="font-size:10px;color:#B0ACA1;">' + r.distanceKm + ' km • ' + r.durationText + ' • ~' + r.fuelLitersEst + ' L</span></span>' +
            '<span style="font-size:10px;font-weight:900;color:' + (active ? '#C5A869' : '#9CA3AF') + ';">' + (active ? 'SELECIONADA' : 'ESCOLHER') + '</span>' +
            '</button>';
        }).join("");
        routesWrap.querySelectorAll("[data-desloc-route-idx]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            selectRouteIndex(parseInt(btn.getAttribute("data-desloc-route-idx"), 10));
          });
        });
        if (startBtn) startBtn.disabled = false;
      } else {
        routesWrap.innerHTML = '<div style="font-size:11px;color:#9CA3AF;">Preencha origem e destino para calcular rotas e alternativas.</div>';
        if (startBtn) startBtn.disabled = Boolean(!activeTrip);
      }
    }

    if (stopsWrap) {
      if (currentPlan && currentPlan.value) {
        const pv = currentPlan.value;
        const lines = [];
        if (pv.tollHints.length) {
          lines.push('<div><strong style="color:#C5A869;">RODOVIA / PEDAGIO:</strong> ' + pv.tollHints.join(" ") + '</div>');
        }
        if (pv.stops.length) {
          lines.push('<div><strong style="color:#C5A869;">PARADAS SUGERIDAS:</strong> ' + pv.stops.map(function (s) { return s.km + "km (" + s.etaText + ")"; }).join(" | ") + '</div>');
        }
        if (pv.supportPoints.length) {
          lines.push('<div><strong style="color:#4ADE80;">APOIO NO CORREDOR:</strong> ' + pv.supportPoints.map(function (p) { return p.nome + " (~" + p.distanceKm + " km)"; }).slice(0, 3).join(" • ") + '</div>');
        }
        stopsWrap.innerHTML = lines.join("") || "Trajeto local direto.";
      } else {
        stopsWrap.innerHTML = "Informacoes de pedagios, paradas e apoio aparecem apos o calculo.";
      }
    }
  }

  function bindUi() {
    if (typeof document === "undefined") return;
    const calcBtn = document.getElementById("azDeslocCalcBtn");
    const startBtn = document.getElementById("azDeslocStartMapBtn");
    const stopBtn = document.getElementById("azDeslocStopBtn");
    const closeBtn = document.getElementById("azDeslocCloseBtn");

    if (calcBtn && !calcBtn._azBound) {
      calcBtn._azBound = true;
      calcBtn.addEventListener("click", async function () {
        const orig = (document.getElementById("azDeslocOriginInput")?.value || "").trim() || "gps";
        const dest = (document.getElementById("azDeslocDestInput")?.value || "").trim();
        const kmL = Number(document.getElementById("azDeslocFuelInput")?.value || 11) || 11;
        const statusBadge = document.getElementById("azDeslocStatusBadge");
        if (statusBadge) { statusBadge.textContent = "CALCULANDO ROTA..."; statusBadge.style.color = "#C5A869"; }
        const res = await planTrip({ origin: orig, dest: dest, kmPerLiter: kmL });
        if (!res.ok && statusBadge) {
          statusBadge.textContent = res.error;
          statusBadge.style.color = "#F87171";
        }
        renderModalState();
      });
    }
    if (startBtn && !startBtn._azBound) {
      startBtn._azBound = true;
      startBtn.addEventListener("click", async function () {
        const res = await startActiveTrip();
        if (res.ok) closeModal();
      });
    }
    if (stopBtn && !stopBtn._azBound) {
      stopBtn._azBound = true;
      stopBtn.addEventListener("click", function () {
        stopActiveTrip();
      });
    }
    if (closeBtn && !closeBtn._azBound) {
      closeBtn._azBound = true;
      closeBtn.addEventListener("click", closeModal);
    }
    renderModalState();
  }

  function openModal() {
    if (typeof document === "undefined") return;
    const dlg = document.getElementById("azDeslocamentoModal");
    if (!dlg) return;
    renderModalState();
    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "open");
    }
  }

  function closeModal() {
    if (typeof document === "undefined") return;
    const dlg = document.getElementById("azDeslocamentoModal");
    if (!dlg) return;
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
  }

  if (rt && rt.events) {
    rt.events.on(TOPICS.GPS_FIX, updateTripProgressFromFix);
  }

  global.azOpenDeslocamentoModal = openModal;
  global.azCloseDeslocamentoModal = closeModal;
  global.AzDeslocamento = {
    version: "1.0.0",
    resolvePlace: resolvePlace,
    planTrip: planTrip,
    selectRouteIndex: selectRouteIndex,
    startActiveTrip: startActiveTrip,
    stopActiveTrip: stopActiveTrip,
    updateTripProgressFromFix: updateTripProgressFromFix,
    getCurrentPlan: function () { return currentPlan; },
    getActiveTrip: function () { return activeTrip; },
    openModal: openModal,
    closeModal: closeModal
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(window);
