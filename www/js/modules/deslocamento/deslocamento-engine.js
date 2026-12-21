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
    { nome: "Belo Horizonte", aliases: ["bh", "belo horizonte", "centro bh"], lat: -19.9191, lon: -43.9386, unit: "1a/2a/3a RPM (Capital)", hospital: "HPS Joao XXIII / Odilon Behrens", axis: "Anel Rodoviario / BR-040 / BR-381 / BR-262" },
    { nome: "Contagem", aliases: ["contagem", "18 bpm"], lat: -19.9162, lon: -44.0809, unit: "18o BPM / 2a RPM", hospital: "Hospital Municipal de Contagem", axis: "Via Expressa / BR-040 / BR-381" },
    { nome: "Betim", aliases: ["betim", "33 bpm"], lat: -19.9678, lon: -44.1984, unit: "33o BPM / 2a RPM", hospital: "Hospital Regional de Betim", axis: "BR-381 / BR-262" },
    { nome: "Teofilo Otoni", aliases: ["teofilo otoni", "teofilo", "vale do mucuri", "19 bpm", "15 rpm"], lat: -17.8575, lon: -41.5053, unit: "19o BPM / 15a RPM (Vale do Mucuri)", hospital: "Hospital Santa Rosalia / UPA 24h Teofilo Otoni", axis: "BR-381 + BR-116 (Rio-Bahia) / MG-418" },
    { nome: "Governador Valadares", aliases: ["governador valadares", "gv", "6 bpm", "8 rpm"], lat: -18.8511, lon: -41.9494, unit: "6o BPM / 8a RPM (Vale do Rio Doce)", hospital: "Hospital Municipal de Governador Valadares", axis: "BR-381 + BR-116 / BR-259" },
    { nome: "Ipatinga", aliases: ["ipatinga", "vale do aco", "14 bpm", "12 rpm"], lat: -19.4683, lon: -42.5367, unit: "14o BPM / 12a RPM (Vale do Aco)", hospital: "Hospital Marcio Cunha / UPA Ipatinga", axis: "BR-381 / MG-425" },
    { nome: "Coronel Fabriciano", aliases: ["coronel fabriciano", "fabriciano"], lat: -19.5186, lon: -42.6289, unit: "58o BPM / 12a RPM", hospital: "Hospital Jose Maria Morais", axis: "BR-381" },
    { nome: "Timoteo", aliases: ["timoteo"], lat: -19.5825, lon: -42.6439, unit: "85a Cia PM / 12a RPM", hospital: "Hospital Vital Brazil", axis: "BR-381" },
    { nome: "Caratinga", aliases: ["caratinga", "62 bpm"], lat: -19.7897, lon: -42.1392, unit: "62o BPM / 12a RPM", hospital: "CASU / Hospital Nossa Senhora Auxiliadora", axis: "BR-262 + BR-116" },
    { nome: "Joao Monlevade", aliases: ["joao monlevade", "monlevade"], lat: -19.8103, lon: -43.1736, unit: "17a Cia Ind / 12a RPM", hospital: "Hospital Margarida", axis: "BR-381 / BR-262" },
    { nome: "Manhuacu", aliases: ["manhuacu", "11 bpm"], lat: -20.2581, lon: -42.0339, unit: "11o BPM / 12a RPM", hospital: "Hospital Cesar Leite", axis: "BR-262 / BR-116" },
    { nome: "Juiz de Fora", aliases: ["juiz de fora", "jf", "4 rpm"], lat: -21.7642, lon: -43.3503, unit: "2o / 27o BPM / 4a RPM", hospital: "HPS Dr. Mozart Teixeira / Santa Casa JF", axis: "BR-040" },
    { nome: "Muriae", aliases: ["muriae", "47 bpm"], lat: -21.1306, lon: -42.3664, unit: "47o BPM / 4a RPM", hospital: "Hospital Sao Paulo Muriae", axis: "BR-116 / BR-356" },
    { nome: "Uba", aliases: ["uba", "21 bpm"], lat: -21.1200, lon: -42.9428, unit: "21o BPM / 4a RPM", hospital: "Hospital Santa Isabel", axis: "BR-040 / MG-265" },
    { nome: "Barbacena", aliases: ["barbacena", "9 bpm", "13 rpm"], lat: -21.2258, lon: -43.7736, unit: "9o BPM / 13a RPM", hospital: "Hospital Regional de Barbacena", axis: "BR-040 / BR-265" },
    { nome: "Congonhas", aliases: ["congonhas"], lat: -20.4997, lon: -43.8578, unit: "9a Cia Ind / 13a RPM", hospital: "Hospital Bom Jesus", axis: "BR-040" },
    { nome: "Sete Lagoas", aliases: ["sete lagoas", "25 bpm", "19 rpm"], lat: -19.4658, lon: -44.2469, unit: "25o BPM / 19a RPM", hospital: "Hospital Municipal Monsenhor Flavio", axis: "BR-040 / MG-238" },
    { nome: "Curvelo", aliases: ["curvelo", "42 bpm", "14 rpm"], lat: -18.7561, lon: -44.4308, unit: "42o BPM / 14a RPM", hospital: "Hospital Imaculada Conceicao", axis: "BR-040 / BR-135" },
    { nome: "Diamantina", aliases: ["diamantina", "3 bpm"], lat: -18.2494, lon: -43.6003, unit: "3o BPM / 14a RPM", hospital: "Santa Casa de Diamantina", axis: "BR-367 / BR-135" },
    { nome: "Montes Claros", aliases: ["montes claros", "moc", "10 bpm", "11 rpm"], lat: -16.7286, lon: -43.8578, unit: "10o / 50o BPM / 11a RPM", hospital: "Santa Casa / Hospital Universitario Montes Claros", axis: "BR-135 / BR-251 / BR-365" },
    { nome: "Aracuai", aliases: ["aracuai"], lat: -16.8489, lon: -42.0692, unit: "70o BPM / 15a RPM (Vale do Jequitinhonha)", hospital: "Hospital Sao Vicente de Paula", axis: "BR-367 / MG-308" },
    { nome: "Almenara", aliases: ["almenara", "44 bpm"], lat: -16.1794, lon: -40.6944, unit: "44o BPM / 15a RPM", hospital: "Hospital Deraldo Guimaraes", axis: "BR-367 / BR-116" },
    { nome: "Itaobim", aliases: ["itaobim"], lat: -16.5625, lon: -41.5036, unit: "15a RPM (Eixo Rio-Bahia)", hospital: "Hospital Vale do Jequitinhonha", axis: "BR-116 / BR-367" },
    { nome: "Uberlandia", aliases: ["uberlandia", "17 bpm", "9 rpm"], lat: -18.9186, lon: -48.2772, unit: "17o / 32o BPM / 9a RPM", hospital: "HC-UFU / UAI Martins", axis: "BR-262 + BR-050 / BR-365" },
    { nome: "Patos de Minas", aliases: ["patos de minas", "15 bpm", "10 rpm"], lat: -18.5789, lon: -46.5181, unit: "15o BPM / 10a RPM", hospital: "Hospital Regional Antonio Dias", axis: "BR-262 + BR-354 / BR-365" },
    { nome: "Unai", aliases: ["unai", "28 bpm", "16 rpm"], lat: -16.3575, lon: -46.9061, unit: "28o BPM / 16a RPM", hospital: "Hospital Municipal Dr. Joaquim Brochado", axis: "BR-040 + BR-251" },
    { nome: "Divinopolis", aliases: ["divinopolis", "23 bpm", "7 rpm"], lat: -20.1386, lon: -44.8839, unit: "23o BPM / 7a RPM", hospital: "Complexo de Saude Sao Joao de Deus", axis: "MG-050 / BR-262" },
    { nome: "Para de Minas", aliases: ["para de minas"], lat: -19.8603, lon: -44.6083, unit: "19a Cia Ind / 7a RPM", hospital: "Hospital Nossa Senhora da Conceicao", axis: "BR-262 / BR-352" },
    { nome: "Passos", aliases: ["passos", "12 bpm"], lat: -20.7189, lon: -46.6097, unit: "12o BPM / 18a RPM", hospital: "Santa Casa de Passos", axis: "MG-050" },
    { nome: "Pouso Alegre", aliases: ["pouso alegre", "20 bpm", "17 rpm"], lat: -22.2300, lon: -45.9364, unit: "20o BPM / 17a RPM", hospital: "Hospital das Clinicas Samuel Libanio", axis: "BR-381 (Fernao Dias)" },
    { nome: "Varginha", aliases: ["varginha", "24 bpm", "6 rpm"], lat: -21.5514, lon: -45.4303, unit: "24o BPM / 6a RPM", hospital: "Hospital Bom Pastor", axis: "BR-381 / BR-491" },
    { nome: "Pocos de Caldas", aliases: ["pocos de caldas", "29 bpm", "18 rpm"], lat: -21.7878, lon: -46.5614, unit: "29o BPM / 18a RPM", hospital: "Santa Casa de Pocos de Caldas", axis: "BR-381 + MG-179 / BR-267" },
    { nome: "Lavras", aliases: ["lavras", "8 bpm"], lat: -21.2453, lon: -44.9997, unit: "8o BPM / 6a RPM", hospital: "UPA Lavras / Santa Casa", axis: "BR-381 / BR-265" },
    { nome: "Ouro Preto", aliases: ["ouro preto", "52 bpm"], lat: -20.3856, lon: -43.5036, unit: "52o BPM / 3a RPM", hospital: "Santa Casa de Ouro Preto", axis: "BR-040 + BR-356" },
    { nome: "Mariana", aliases: ["mariana"], lat: -20.3778, lon: -43.4161, unit: "52o BPM / 3a RPM", hospital: "Hospital Monsenhor Horta", axis: "MG-262 / BR-356" },
    { nome: "Nova Lima", aliases: ["nova lima", "1 cia"], lat: -19.9856, lon: -43.8469, unit: "1a Cia Ind / 3a RPM", hospital: "Hospital Nossa Senhora de Lourdes", axis: "MG-030 / BR-040" },
    { nome: "Sabara", aliases: ["sabara", "61 bpm"], lat: -19.8861, lon: -43.8069, unit: "61o BPM / 3a RPM", hospital: "Santa Casa de Sabara", axis: "MG-262 / BR-381" },
    { nome: "Santa Luzia", aliases: ["santa luzia", "35 bpm"], lat: -19.7697, lon: -43.8514, unit: "35o BPM / 3a RPM", hospital: "Hospital Sao Joao de Deus", axis: "MG-020 / Av. Brasilia" },
    { nome: "Vespasiano", aliases: ["vespasiano", "36 bpm"], lat: -19.6919, lon: -43.9233, unit: "36o BPM / 3a RPM", hospital: "UPA Vespasiano", axis: "MG-010 / MG-424" },
    { nome: "Lagoa Santa", aliases: ["lagoa santa"], lat: -19.6275, lon: -43.8897, unit: "36o BPM / 3a RPM", hospital: "Santa Casa Lagoa Santa", axis: "MG-010" }
  ];

  const HIGHWAYS_TOLL_HINTS = [
    { axis: "BR-040 (Sul / Juiz de Fora / Rio)", minLat: -22.2, maxLat: -20.0, minLon: -44.2, maxLon: -43.0, note: "Eixo BR-040 com pracas de pedagio (Itabirito/Conselheiro Lafaiete/Barbacena/Juiz de Fora)." },
    { axis: "BR-040 (Norte / Sete Lagoas / Curvelo / Moc)", minLat: -19.8, maxLat: -16.5, minLon: -45.5, maxLon: -43.5, note: "Eixo BR-040 / BR-135 Norte com controle rodoviario e pracas de pedagio." },
    { axis: "BR-381 (Fernao Dias / Sul)", minLat: -22.9, maxLat: -20.0, minLon: -46.8, maxLon: -44.0, note: "Eixo BR-381 Fernao Dias com pracas de pedagio e postos PRF ao longo do percurso." },
    { axis: "BR-381 + BR-116 (Leste / Vale do Aco / Valadares / Teofilo Otoni)", minLat: -20.2, maxLat: -16.2, minLon: -43.9, maxLon: -40.5, note: "Corredor BR-381 + BR-116 (Rio-Bahia): trechos de pista simples/serra entre Monlevade, Ipatinga, Valadares e Teofilo Otoni — atencao redobrada a ultrapassagens e neblina." },
    { axis: "BR-262 / MG-050 (Centro-Oeste / Triangulo)", minLat: -20.8, maxLat: -18.4, minLon: -48.6, maxLon: -44.1, note: "Corredor BR-262 / MG-050 com fluxo pesado de carga." }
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
    if (contracts && typeof contracts.haversineMeters === "function") {
      return contracts.haversineMeters(lat1, lon1, lat2, lon2);
    }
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
        return {
          nome: c.nome,
          lat: c.lat,
          lon: c.lon,
          unit: c.unit || "",
          hospital: c.hospital || "",
          axis: c.axis || "",
          source: "offline-catalog"
        };
      }
    }

    if (typeof fetch === "function" && (typeof navigator === "undefined" || navigator.onLine !== false)) {
      const ctrl = new AbortController();
      const timer = setTimeout(function () { ctrl.abort(); }, 6000);
      try {
        const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=" + encodeURIComponent(raw);
        const res = await fetch(url, { signal: ctrl.signal });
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
      } catch (_) {} finally {
        clearTimeout(timer);
      }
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
      .concat((data.units || data.unidades || []).map(function (u) { return { kind: "Unidade", nome: u.nome, lat: u.lat, lon: u.lon }; }));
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
    const rawDest = cfg.dest || cfg.destination || "";
    const [orig, dest] = await Promise.all([
      cfg.originCoords
        ? Promise.resolve({ nome: cfg.origin || "Origem", lat: Number(cfg.originCoords.lat), lon: Number(cfg.originCoords.lon), source: "custom" })
        : resolvePlace(cfg.origin || "gps"),
      cfg.destCoords
        ? Promise.resolve({ nome: rawDest || "Destino", lat: Number(cfg.destCoords.lat), lon: Number(cfg.destCoords.lon), source: "custom" })
        : resolvePlace(rawDest)
    ]);

    if (!orig || !dest || !Number.isFinite(orig.lat) || !Number.isFinite(dest.lat)) {
      return { ok: false, error: "Informe origem e destino validos (ex.: Belo Horizonte e Juiz de Fora)." };
    }

    const kmPerLiter = Math.max(3, Math.min(40, Number(cfg.kmPerLiter) || 11));
    const rawMode = String(cfg.mode || cfg.travelMode || "driving").trim().toLowerCase();
    const isFootMode = rawMode === "foot" || rawMode === "walking" || rawMode === "ape" || rawMode === "pedestrian";
    const osrmProfile = isFootMode ? "foot" : "driving";
    const departureIso = cfg.departureAt || new Date().toISOString();
    const depMs = Number.isFinite(Date.parse(departureIso)) ? Date.parse(departureIso) : Date.now();

    let routes = [];
    let sourceTag = "offline-geodesic";
    let confidence = "estimated";

    if (typeof fetch === "function" && (typeof navigator === "undefined" || navigator.onLine !== false) && !cfg.forceOffline) {
      const ctrl = new AbortController();
      const timer = setTimeout(function () { ctrl.abort(); }, 4500);
      try {
        const url = "https://router.project-osrm.org/route/v1/" + osrmProfile + "/" +
          orig.lon + "," + orig.lat + ";" + dest.lon + "," + dest.lat +
          "?overview=full&geometries=geojson&alternatives=true&steps=false";
        const res = await fetch(url, { signal: ctrl.signal });
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.routes) && data.routes.length) {
            sourceTag = isFootMode ? "osrm-foot" : "osrm-driving";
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
                fuelLitersEst: isFootMode ? 0 : +(distKm / kmPerLiter).toFixed(1),
                geometry: coords
              };
            });
          }
        }
      } catch (_) {} finally {
        clearTimeout(timer);
      }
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
    if (typeof global.azimuteClearDestinationAndRoute === "function") {
      try { global.azimuteClearDestinationAndRoute(); } catch (_) {}
    }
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
  function findCityProfile(query) {
    const n = normStr(query);
    if (!n) return null;
    for (let i = 0; i < LOCAL_CITIES_MG.length; i++) {
      const c = LOCAL_CITIES_MG[i];
      if (normStr(c.nome) === n || n.includes(normStr(c.nome)) || c.aliases.some(function (a) { return n.includes(a); })) {
        return Object.assign({}, c);
      }
    }
    return null;
  }

  /* ---------- FASE 3: MOTOR PONTO FUTURO (ETA DINAMICO + CACHE STREET VIEW + VIELAS) ---------- */
  const PF_ROUTE_CACHE_KEY = "az_pf_route_cache_v1";
  const PF_SV_CACHE_KEY = "az_pf_sv_cache_v1";
  const STANDARD_PACE_FOOT_MPS = 1.39;      // 5,0 km/h padrao a pe
  const STANDARD_PACE_VEHICLE_MPS = 11.11;  // 40,0 km/h padrao embarcado urbano
  const _pfRouteMemCache = new Map();
  const _pfSvMemCache = new Map();

  function readJsonCacheMap(lsKey) {
    try {
      if (typeof localStorage === "undefined") return {};
      const parsed = JSON.parse(localStorage.getItem(lsKey) || "{}");
      return (parsed && typeof parsed === "object" && !Array.isArray(parsed)) ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeJsonCacheEntry(lsKey, entryKey, val, maxEntries) {
    try {
      if (typeof localStorage === "undefined") return;
      const mapObj = readJsonCacheMap(lsKey);
      mapObj[entryKey] = Object.assign({}, val, { cachedAt: Date.now() });
      const keys = Object.keys(mapObj);
      if (keys.length > (maxEntries || 20)) {
        keys.sort(function (a, b) { return (Number(mapObj[a] && mapObj[a].cachedAt) || 0) - (Number(mapObj[b] && mapObj[b].cachedAt) || 0); });
        while (keys.length > (maxEntries || 20)) {
          const drop = keys.shift();
          delete mapObj[drop];
        }
      }
      localStorage.setItem(lsKey, JSON.stringify(mapObj));
    } catch (_) {}
  }

  function isAlleyRoadHint(roadName, explicitFlag) {
    if (explicitFlag === true) return true;
    const s = normStr(roadName || "");
    if (!s) return false;
    return /\b(beco|viela|escada|escadaria|travessa|passagem|servidao|trilha|pedestre|galeria)\b/.test(s);
  }

  function computePontoFuturoMetrics(opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const distM = Math.max(0, Number(o.distanceM) || 0);
    const mode = (o.mode === "carro" || o.mode === "embarcado") ? "embarcado" : "pe";
    const stdFootMps = STANDARD_PACE_FOOT_MPS;
    const stdVehicleMps = STANDARD_PACE_VEHICLE_MPS;
    const stdMps = mode === "embarcado" ? stdVehicleMps : stdFootMps;
    const etaFootSec = distM <= 5 ? 0 : Math.max(1, Math.round(distM / stdFootMps));
    const etaVehicleSec = distM <= 5 ? 0 : Math.max(1, Math.round(distM / stdVehicleMps));
    const rawSpd = Number(o.gpsSpeedMps);
    const realMps = (Number.isFinite(rawSpd) && rawSpd >= 0) ? rawSpd : 0;
    const hasMovingSpeed = realMps >= 0.42;
    const effectiveMps = hasMovingSpeed ? Math.min(48, Math.max(0.42, realMps)) : stdMps;
    const etaDynamicSec = distM <= 5 ? 0 : Math.max(1, Math.round(distM / effectiveMps));
    const nowMs = Number(o.nowMs) || Date.now();
    const stalledSec = (!hasMovingSpeed && distM > 25 && Number(o.stalledSinceMs) > 0)
      ? Math.max(0, Math.round((nowMs - Number(o.stalledSinceMs)) / 1000))
      : 0;
    const stopAlert = Boolean(distM > 25 && !hasMovingSpeed && stalledSec >= 20);
    const ratioVsModePct = hasMovingSpeed ? Math.round(((realMps - stdMps) / stdMps) * 100) : 0;
    const realSpeedKmh = Math.round(realMps * 36) / 10;
    const etaFootLabel = distM <= 5 ? "0 min" : formatDuration(etaFootSec);
    const etaVehicleLabel = distM <= 5 ? "0 min" : formatDuration(etaVehicleSec);
    const etaDynamicLabel = distM <= 5 ? "NO DESTINO" : formatDuration(etaDynamicSec);
    let paceComparisonText = "";
    if (distM <= 5) {
      paceComparisonText = "Destino alcancado (<= 5 m)";
    } else if (hasMovingSpeed) {
      const sign = ratioVsModePct >= 0 ? "+" : "";
      const refName = mode === "embarcado" ? "embarcado 40 km/h" : "a pe 5 km/h";
      paceComparisonText = realSpeedKmh.toFixed(1).replace(".", ",") + " km/h GPS (" + sign + ratioVsModePct + "% vs padrao " + refName + ")";
    } else if (stopAlert) {
      paceComparisonText = "PARADA DETECTADA (" + stalledSec + "s) | Padrao a pe " + etaFootLabel + " / emb. " + etaVehicleLabel;
    } else {
      paceComparisonText = "GPS 0,0 km/h | Padrao a pe " + etaFootLabel + " / emb. " + etaVehicleLabel;
    }
    return {
      distanceM: Math.round(distM),
      mode: mode,
      realSpeedMps: realMps,
      realSpeedKmh: realSpeedKmh,
      hasMovingSpeed: hasMovingSpeed,
      etaDynamicSec: etaDynamicSec,
      etaDynamicLabel: etaDynamicLabel,
      etaFootSec: etaFootSec,
      etaFootLabel: etaFootLabel,
      etaVehicleSec: etaVehicleSec,
      etaVehicleLabel: etaVehicleLabel,
      ratioVsModePct: ratioVsModePct,
      stalledSec: stalledSec,
      stopAlert: stopAlert,
      paceComparisonText: paceComparisonText
    };
  }

  function decimateLngLat(coords, maxPts) {
    if (!Array.isArray(coords) || coords.length <= (maxPts || 140)) return coords || [];
    const cap = Math.max(8, maxPts || 140);
    const out = [];
    const step = (coords.length - 1) / (cap - 1);
    for (let i = 0; i < cap; i++) out.push(coords[Math.round(i * step)]);
    return out;
  }

  async function tracePontoFuturoRoute(origLat, origLng, destLat, destLng, mode, opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const m = (mode === "carro" || mode === "embarcado") ? "embarcado" : "pe";
    if (![origLat, origLng, destLat, destLng].every(Number.isFinite)) {
      return { ok: false, reason: "invalid_coords", coordsLngLat: [], distanceM: 0, durationSec: 0, mode: m, source: "none" };
    }
    const rKey = "pfr_" + m + "_" + origLat.toFixed(4) + "_" + origLng.toFixed(4) + "_" + destLat.toFixed(4) + "_" + destLng.toFixed(4);
    const memHit = _pfRouteMemCache.get(rKey);
    const isOffline = Boolean(o.forceOffline) || (typeof navigator !== "undefined" && navigator.onLine === false);
    if (isOffline && memHit) return Object.assign({}, memHit, { source: "cache" });

    if (!isOffline) {
      let osrmRoute = null;
      if (typeof global.azimuteFetchRouteDirect === "function") {
        try { osrmRoute = await global.azimuteFetchRouteDirect(origLat, origLng, destLat, destLng, m === "pe"); } catch (_) {}
      } else if (typeof fetch === "function") {
        const profileUrl = m === "pe"
          ? ("https://router.project-osrm.org/route/v1/foot/" + origLng + "," + origLat + ";" + destLng + "," + destLat + "?overview=full&geometries=geojson&steps=true")
          : ("https://router.project-osrm.org/route/v1/driving/" + origLng + "," + origLat + ";" + destLng + "," + destLat + "?overview=full&geometries=geojson&steps=true");
        try {
          const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
          const tId = ctrl ? setTimeout(function () { ctrl.abort(); }, 4200) : null;
          const resp = await fetch(profileUrl, ctrl ? { signal: ctrl.signal } : undefined);
          if (tId) clearTimeout(tId);
          if (resp && resp.ok) {
            const data = await resp.json();
            if (data && Array.isArray(data.routes) && data.routes[0]) osrmRoute = data.routes[0];
          }
        } catch (_) {}
      }
      if (osrmRoute && osrmRoute.geometry && Array.isArray(osrmRoute.geometry.coordinates) && osrmRoute.geometry.coordinates.length >= 2) {
        const coords = decimateLngLat(osrmRoute.geometry.coordinates, 140);
        const rec = {
          ok: true,
          coordsLngLat: coords,
          distanceM: Math.max(1, Math.round(Number(osrmRoute.distance) || haversineMeters(origLat, origLng, destLat, destLng))),
          durationSec: Math.max(1, Math.round(Number(osrmRoute.duration) || 60)),
          mode: m,
          source: "osrm"
        };
        _pfRouteMemCache.set(rKey, rec);
        writeJsonCacheEntry(PF_ROUTE_CACHE_KEY, rKey, rec, 20);
        return rec;
      }
    }

    const lsMap = readJsonCacheMap(PF_ROUTE_CACHE_KEY);
    if (memHit || (lsMap[rKey] && Array.isArray(lsMap[rKey].coordsLngLat) && lsMap[rKey].coordsLngLat.length >= 2)) {
      const hit = memHit || lsMap[rKey];
      _pfRouteMemCache.set(rKey, hit);
      return Object.assign({}, hit, { ok: true, source: "cache" });
    }

    const geoCoords = buildOfflineGeometry({ lat: origLat, lon: origLng }, { lat: destLat, lon: destLng }, 1);
    const approxDistM = Math.max(1, Math.round(haversineMeters(origLat, origLng, destLat, destLng) * 1.12));
    const stdSpd = m === "embarcado" ? STANDARD_PACE_VEHICLE_MPS : STANDARD_PACE_FOOT_MPS;
    const fallbackRec = {
      ok: true,
      coordsLngLat: geoCoords,
      distanceM: approxDistM,
      durationSec: Math.max(1, Math.round(approxDistM / stdSpd)),
      mode: m,
      source: "offline"
    };
    _pfRouteMemCache.set(rKey, fallbackRec);
    writeJsonCacheEntry(PF_ROUTE_CACHE_KEY, rKey, fallbackRec, 20);
    return fallbackRec;
  }

  function buildSectorSchematicSvgDataUrl(lat, lng, meta) {
    const m = (meta && typeof meta === "object") ? meta : {};
    const accent = String(m.colorHex || "#C5A869").replace(/[^#A-Za-z0-9]/g, "") || "#C5A869";
    const isAlley = Boolean(m.isAlley);
    const roadRaw = String(m.roadName || (isAlley ? "VIELA / PASSAGEM ESTREITA" : "SETOR SEM CAPTURA VEICULAR")).slice(0, 38);
    const safeRoad = roadRaw.replace(/[&<>"']/g, "");
    const brg = Number.isFinite(Number(m.bearingDeg)) ? Math.round(((Number(m.bearingDeg) % 360) + 360) % 360) : 0;
    const badge = isAlley ? "FALLBACK VIELA / ACESSO ESTREITO" : (m.offline ? "CACHE ESQUEMATICO OFFLINE" : "ESQUEMA VETORIAL DE SETOR");
    const coordTxt = Number(lat).toFixed(5) + ", " + Number(lng).toFixed(5) + " | AZ " + String(brg).padStart(3, "0") + " GRAUS";
    const corridorWalls = isAlley
      ? '<line x1="128" y1="150" x2="162" y2="54" stroke="#C5A869" stroke-width="2" stroke-dasharray="5 3"/><line x1="232" y1="150" x2="198" y2="54" stroke="#C5A869" stroke-width="2" stroke-dasharray="5 3"/><rect x="86" y="42" width="42" height="108" fill="#161616" stroke="#2A2A2A" stroke-width="1"/><rect x="232" y="42" width="42" height="108" fill="#161616" stroke="#2A2A2A" stroke-width="1"/>'
      : '<line x1="76" y1="150" x2="152" y2="56" stroke="#C5A869" stroke-opacity="0.55" stroke-width="1.6"/><line x1="284" y1="150" x2="208" y2="56" stroke="#C5A869" stroke-opacity="0.55" stroke-width="1.6"/><line x1="180" y1="150" x2="180" y2="60" stroke="' + accent + '" stroke-width="1.6" stroke-dasharray="6 4"/>';
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="360" height="164" viewBox="0 0 360 164">' +
      '<rect width="360" height="164" fill="#0D0D0D"/>' +
      '<rect x="1" y="1" width="358" height="162" rx="8" fill="none" stroke="#262626" stroke-width="1.5"/>' +
      '<line x1="0" y1="54" x2="360" y2="54" stroke="#1F1F1F" stroke-width="1"/>' +
      '<line x1="40" y1="98" x2="320" y2="98" stroke="#191919" stroke-width="1"/>' +
      corridorWalls +
      '<polygon points="180,44 191,55 180,66 169,55" fill="' + accent + '" stroke="#0D0D0D" stroke-width="2"/>' +
      '<circle cx="180" cy="55" r="3" fill="#0D0D0D"/>' +
      '<rect x="8" y="8" width="234" height="20" rx="4" fill="#161616" stroke="#C5A869" stroke-width="1"/>' +
      '<text x="15" y="21" fill="#C5A869" font-family="monospace" font-size="9.5" font-weight="700">' + badge + '</text>' +
      '<rect x="294" y="8" width="58" height="20" rx="4" fill="#161616" stroke="' + accent + '" stroke-width="1"/>' +
      '<text x="323" y="21" text-anchor="middle" fill="' + accent + '" font-family="monospace" font-size="9.5" font-weight="700">AZ ' + String(brg).padStart(3, "0") + '</text>' +
      '<rect x="8" y="122" width="344" height="34" rx="5" fill="#161616" fill-opacity="0.94" stroke="#292929" stroke-width="1"/>' +
      '<text x="16" y="136" fill="#F5F5F5" font-family="system-ui,sans-serif" font-size="10.5" font-weight="700">' + safeRoad + '</text>' +
      '<text x="16" y="149" fill="#C5A869" font-family="monospace" font-size="9.2">' + coordTxt + '</text>' +
      '</svg>';
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  async function fetchImageAsDataUrl(url, timeoutMs) {
    if (typeof fetch !== "function") return null;
    try {
      const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, timeoutMs || 3800) : null;
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (timer) clearTimeout(timer);
      if (!res || !res.ok) return null;
      const cType = (res.headers && res.headers.get && res.headers.get("content-type")) || "image/jpeg";
      if (!/^image\//i.test(cType)) return null;
      if (typeof res.arrayBuffer === "function") {
        const buf = await res.arrayBuffer();
        if (!buf || buf.byteLength < 250 || buf.byteLength > 260000) return null;
        const bytes = new Uint8Array(buf);
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        if (typeof btoa === "function") return "data:" + cType + ";base64," + btoa(bin);
      }
    } catch (_) {}
    return null;
  }

  async function resolveStreetViewPreview(lat, lng, opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return { ok: false, imageUrl: "", cached: false, isAlleyFallback: true, source: "invalid", label: "COORDENADA INVALIDA" };
    }
    const svKey = "pfsv_" + Number(lat).toFixed(4) + "_" + Number(lng).toFixed(4);
    const roadName = String(o.roadName || "").trim();
    const alleyDetected = isAlleyRoadHint(roadName, o.isAlley);
    const bearingDeg = Number.isFinite(Number(o.bearingDeg)) ? Number(o.bearingDeg) : 0;
    const colorHex = o.colorHex || "#C5A869";

    let cachedEntry = _pfSvMemCache.get(svKey) || null;
    if (!cachedEntry) {
      const lsMap = readJsonCacheMap(PF_SV_CACHE_KEY);
      if (lsMap[svKey] && lsMap[svKey].imageUrl) cachedEntry = lsMap[svKey];
    }
    if (!cachedEntry && global.AzIdb && typeof global.AzIdb.get === "function") {
      try {
        const idbVal = await global.AzIdb.get("kv", svKey);
        if (idbVal && idbVal.imageUrl) cachedEntry = idbVal;
      } catch (_) {}
    }

    if (cachedEntry && cachedEntry.imageUrl && !o.bypassCache) {
      _pfSvMemCache.set(svKey, cachedEntry);
      return {
        ok: true,
        imageUrl: cachedEntry.imageUrl,
        cached: true,
        isAlleyFallback: Boolean(cachedEntry.isAlleyFallback),
        source: cachedEntry.isAlleyFallback ? "viela_cache" : "cache_offline",
        roadName: cachedEntry.roadName || roadName,
        label: cachedEntry.isAlleyFallback ? "CACHE LOCAL • FALLBACK VIELA" : "STREET VIEW • CACHE OFFLINE"
      };
    }

    async function persistPreviewEntry(rec) {
      _pfSvMemCache.set(svKey, rec);
      writeJsonCacheEntry(PF_SV_CACHE_KEY, svKey, rec, 18);
      if (global.AzIdb && typeof global.AzIdb.put === "function") {
        try { await global.AzIdb.put("kv", { key: svKey, imageUrl: rec.imageUrl, isAlleyFallback: rec.isAlleyFallback, roadName: rec.roadName, cachedAt: Date.now() }); } catch (_) {}
      }
    }

    if (alleyDetected) {
      const alleyUrl = buildSectorSchematicSvgDataUrl(lat, lng, { isAlley: true, roadName: roadName || "Viela / Beco sem acesso veicular", bearingDeg: bearingDeg, colorHex: colorHex });
      const rec = { imageUrl: alleyUrl, isAlleyFallback: true, roadName: roadName || "Viela / Beco", source: "viela_fallback" };
      await persistPreviewEntry(rec);
      return {
        ok: true,
        imageUrl: alleyUrl,
        cached: false,
        isAlleyFallback: true,
        source: "viela_fallback",
        roadName: rec.roadName,
        label: "FALLBACK VIELA • SEM COBERTURA VEICULAR"
      };
    }

    const isOffline = Boolean(o.forceOffline) || (typeof navigator !== "undefined" && navigator.onLine === false);
    if (!isOffline) {
      let gsvApiKey = "";
      try {
        gsvApiKey = String(global.AZIMUTE_GSV_KEY || (typeof localStorage !== "undefined" && localStorage.getItem("az_gsv_api_key")) || "").trim();
      } catch (_) {}
      if (gsvApiKey && typeof fetch === "function") {
        try {
          const metaUrl = "https://maps.googleapis.com/maps/api/streetview/metadata?location=" + lat + "," + lng + "&radius=35&source=outdoor&key=" + encodeURIComponent(gsvApiKey);
          const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
          const tm = ctrl ? setTimeout(function () { ctrl.abort(); }, 3200) : null;
          const mRes = await fetch(metaUrl, ctrl ? { signal: ctrl.signal } : undefined);
          if (tm) clearTimeout(tm);
          const mJson = (mRes && mRes.ok) ? await mRes.json() : null;
          if (mJson && mJson.status === "OK") {
            const imgUrl = "https://maps.googleapis.com/maps/api/streetview?size=360x164&location=" + lat + "," + lng + "&heading=" + Math.round(bearingDeg) + "&pitch=0&fov=85&source=outdoor&key=" + encodeURIComponent(gsvApiKey);
            const dataUrl = await fetchImageAsDataUrl(imgUrl, 4000);
            const finalImg = dataUrl || imgUrl;
            const rec = { imageUrl: finalImg, isAlleyFallback: false, roadName: roadName, source: "streetview_live" };
            await persistPreviewEntry(rec);
            return {
              ok: true,
              imageUrl: finalImg,
              cached: Boolean(dataUrl),
              isAlleyFallback: false,
              source: "streetview_live",
              roadName: roadName,
              label: "STREET VIEW • CACHE LOCAL ATIVO"
            };
          }
        } catch (_) {}
      }

      if (typeof fetch === "function") {
        try {
          const wikiUrl = "https://commons.wikimedia.org/w/api.php?origin=*&action=query&format=json&generator=geosearch&ggsprimary=all&ggsnamespace=6&ggsradius=95&ggscoord=" + lat + "|" + lng + "&ggslimit=1&prop=imageinfo&iiprop=url&iiurlwidth=360";
          const ctrlW = typeof AbortController !== "undefined" ? new AbortController() : null;
          const tmW = ctrlW ? setTimeout(function () { ctrlW.abort(); }, 3000) : null;
          const wRes = await fetch(wikiUrl, ctrlW ? { signal: ctrlW.signal } : undefined);
          if (tmW) clearTimeout(tmW);
          if (wRes && wRes.ok) {
            const wJson = await wRes.json();
            const pages = wJson && wJson.query && wJson.query.pages ? Object.values(wJson.query.pages) : [];
            const thumb = pages[0] && pages[0].imageinfo && pages[0].imageinfo[0] && (pages[0].imageinfo[0].thumburl || pages[0].imageinfo[0].url);
            if (thumb) {
              const dataUrl = await fetchImageAsDataUrl(thumb, 3800);
              if (dataUrl) {
                const rec = { imageUrl: dataUrl, isAlleyFallback: false, roadName: roadName, source: "street_photo_live" };
                await persistPreviewEntry(rec);
                return {
                  ok: true,
                  imageUrl: dataUrl,
                  cached: true,
                  isAlleyFallback: false,
                  source: "street_photo_live",
                  roadName: roadName,
                  label: "VISTA DE VIA • SALVA EM CACHE LOCAL"
                };
              }
            }
          }
        } catch (_) {}
      }
    }

    const fallbackSvg = buildSectorSchematicSvgDataUrl(lat, lng, {
      isAlley: !isOffline,
      offline: isOffline,
      roadName: roadName || (isOffline ? "Setor Offline (Cache Local)" : "Via Estreita / Sem Captura Street View"),
      bearingDeg: bearingDeg,
      colorHex: colorHex
    });
    const fallbackRec = {
      imageUrl: fallbackSvg,
      isAlleyFallback: true,
      roadName: roadName,
      source: isOffline ? "offline_schematic" : "viela_fallback"
    };
    await persistPreviewEntry(fallbackRec);
    return {
      ok: true,
      imageUrl: fallbackSvg,
      cached: false,
      isAlleyFallback: true,
      source: fallbackRec.source,
      roadName: roadName,
      label: isOffline ? "OFFLINE • ESQUEMA DE SETOR EM CACHE" : "SEM CAPTURA STREET VIEW • FALLBACK VIELA"
    };
  }

  function clearPontoFuturoCache() {
    _pfRouteMemCache.clear();
    _pfSvMemCache.clear();
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem(PF_ROUTE_CACHE_KEY);
        localStorage.removeItem(PF_SV_CACHE_KEY);
      }
    } catch (_) {}
  }

  /* ---------- FASE 5: PACOTES DE TERRENO DO SETOR (REDE FECHADA + PRE-CACHE OFFLINE) ---------- */
  const TERRAIN_PACKAGES_KEY = "az_terrain_packages_v1";

  function lon2tileX(lon, z) {
    return Math.floor(((lon + 180) / 360) * Math.pow(2, z));
  }

  function lat2tileY(lat, z) {
    const rad = (lat * Math.PI) / 180;
    return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z));
  }

  function buildSectorTileUrlList(centerLat, centerLng, radiusM, zooms) {
    const urls = [];
    const zList = Array.isArray(zooms) && zooms.length ? zooms : [14, 15, 16];
    const degDelta = Math.min(0.045, Math.max(0.004, (Number(radiusM) || 800) / 111320));
    for (let zi = 0; zi < zList.length; zi++) {
      const z = zList[zi];
      const xMin = lon2tileX(centerLng - degDelta, z);
      const xMax = lon2tileX(centerLng + degDelta, z);
      const yMin = lat2tileY(centerLat + degDelta, z);
      const yMax = lat2tileY(centerLat - degDelta, z);
      for (let x = xMin; x <= xMax && urls.length < 42; x++) {
        for (let y = yMin; y <= yMax && urls.length < 42; y++) {
          urls.push("https://tile.openstreetmap.org/" + z + "/" + x + "/" + y + ".png");
        }
      }
    }
    return urls;
  }

  function listTerrainPackages() {
    const mapObj = readJsonCacheMap(TERRAIN_PACKAGES_KEY);
    return Object.values(mapObj)
      .filter(function (p) { return p && p.id && Number.isFinite(Number(p.centerLat)) && Number.isFinite(Number(p.centerLng)); })
      .sort(function (a, b) { return (Number(b.createdAt) || 0) - (Number(a.createdAt) || 0); });
  }

  async function buildTerrainPackageForSector(opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const gps = getCurrentGpsPoint();
    const cLat = Number.isFinite(Number(o.centerLat)) ? Number(o.centerLat) : gps.lat;
    const cLng = Number.isFinite(Number(o.centerLng)) ? Number(o.centerLng) : gps.lon;
    const radiusM = Math.max(150, Math.min(5000, Number(o.radiusM) || 900));
    const tac = global.azTacState || global.azimuteTacState || {};
    const traces = Array.isArray(o.alleyTraces)
      ? o.alleyTraces
      : (Array.isArray(tac.terrainTraces) ? tac.terrainTraces.filter(function (t) {
          const c0 = t && Array.isArray(t.coords) && t.coords[0];
          return c0 && haversineMeters(cLat, cLng, c0[1], c0[0]) <= radiusM * 1.5;
        }).slice(0, 24) : []);
    const flags = Array.isArray(o.triggerFlags)
      ? o.triggerFlags
      : (Array.isArray(tac.flags) ? tac.flags.filter(function (f) {
          return f && Number.isFinite(f.lat) && haversineMeters(cLat, cLng, f.lat, f.lng) <= radiusM * 1.5;
        }).slice(0, 20) : []);
    const tileUrls = buildSectorTileUrlList(cLat, cLng, radiusM, o.zooms || [14, 15, 16]);
    const pkg = {
      id: String(o.id || ("pkg_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5))),
      name: String(o.name || ("SETOR " + cLat.toFixed(3) + " / " + cLng.toFixed(3))).trim().slice(0, 42),
      centerLat: cLat,
      centerLng: cLng,
      radiusM: radiusM,
      tileCount: tileUrls.length,
      tileUrls: tileUrls,
      alleyTraces: JSON.parse(JSON.stringify(traces)),
      triggerFlags: JSON.parse(JSON.stringify(flags)),
      corridorNotes: String(o.corridorNotes || "").trim().slice(0, 180),
      authorQra: String(o.authorQra || tac.myQra || "GUARNICAO").trim().slice(0, 24),
      createdAt: Date.now()
    };
    writeJsonCacheEntry(TERRAIN_PACKAGES_KEY, pkg.id, pkg, 16);
    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try { await global.AzIdb.put("kv", { key: "terrain_pkg_" + pkg.id, value: pkg, cachedAt: Date.now() }); } catch (_) {}
    }
    if (o.precacheTiles !== false) {
      precacheTerrainPackageTiles(pkg.id);
    }
    return pkg;
  }

  function precacheTerrainPackageTiles(pkgId) {
    const mapObj = readJsonCacheMap(TERRAIN_PACKAGES_KEY);
    const pkg = mapObj[pkgId];
    if (!pkg || !Array.isArray(pkg.tileUrls) || !pkg.tileUrls.length) return false;
    try {
      if (typeof navigator !== "undefined" && navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: "PRECACHE_MAP_URLS",
          urls: pkg.tileUrls
        });
        return true;
      }
    } catch (_) {}
    return false;
  }

  function importTerrainPackage(pkgObj, applyToMap) {
    if (!pkgObj || typeof pkgObj !== "object" || !Number.isFinite(Number(pkgObj.centerLat)) || !Number.isFinite(Number(pkgObj.centerLng))) {
      return { ok: false, error: "Pacote de terreno invalido." };
    }
    const clean = {
      id: String(pkgObj.id || ("pkg_imp_" + Date.now().toString(36))),
      name: String(pkgObj.name || "PACOTE DE SETOR").trim().slice(0, 42),
      centerLat: Number(pkgObj.centerLat),
      centerLng: Number(pkgObj.centerLng),
      radiusM: Math.max(150, Number(pkgObj.radiusM) || 900),
      tileCount: Array.isArray(pkgObj.tileUrls) ? pkgObj.tileUrls.length : (Number(pkgObj.tileCount) || 0),
      tileUrls: Array.isArray(pkgObj.tileUrls) ? pkgObj.tileUrls.slice(0, 48) : [],
      alleyTraces: Array.isArray(pkgObj.alleyTraces) ? pkgObj.alleyTraces.slice(0, 24) : [],
      triggerFlags: Array.isArray(pkgObj.triggerFlags) ? pkgObj.triggerFlags.slice(0, 20) : [],
      corridorNotes: String(pkgObj.corridorNotes || "").slice(0, 180),
      authorQra: String(pkgObj.authorQra || "REDE FECHADA").slice(0, 24),
      createdAt: Number(pkgObj.createdAt) || Date.now()
    };
    writeJsonCacheEntry(TERRAIN_PACKAGES_KEY, clean.id, clean, 16);
    precacheTerrainPackageTiles(clean.id);
    if (applyToMap !== false && global.AzTeamPanel && typeof global.AzTeamPanel.mergeRoomStateSnapshot === "function") {
      try {
        global.AzTeamPanel.mergeRoomStateSnapshot({
          terrainTraces: clean.alleyTraces,
          flags: clean.triggerFlags
        }, { silent: true });
      } catch (_) {}
    }
    return { ok: true, pkg: clean };
  }

  function deleteTerrainPackage(pkgId) {
    try {
      if (typeof localStorage === "undefined") return false;
      const mapObj = readJsonCacheMap(TERRAIN_PACKAGES_KEY);
      delete mapObj[pkgId];
      localStorage.setItem(TERRAIN_PACKAGES_KEY, JSON.stringify(mapObj));
      return true;
    } catch (_) {
      return false;
    }
  }

  global.AzDeslocamento = {
    listTerrainPackages: listTerrainPackages,
    buildTerrainPackageForSector: buildTerrainPackageForSector,
    precacheTerrainPackageTiles: precacheTerrainPackageTiles,
    importTerrainPackage: importTerrainPackage,
    deleteTerrainPackage: deleteTerrainPackage,
    version: "1.1.0",
    STANDARD_PACE_FOOT_MPS: STANDARD_PACE_FOOT_MPS,
    STANDARD_PACE_VEHICLE_MPS: STANDARD_PACE_VEHICLE_MPS,
    resolvePlace: resolvePlace,
    findCityProfile: findCityProfile,
    planTrip: planTrip,
    selectRouteIndex: selectRouteIndex,
    startActiveTrip: startActiveTrip,
    stopActiveTrip: stopActiveTrip,
    updateTripProgressFromFix: updateTripProgressFromFix,
    computePontoFuturoMetrics: computePontoFuturoMetrics,
    tracePontoFuturoRoute: tracePontoFuturoRoute,
    resolveStreetViewPreview: resolveStreetViewPreview,
    buildSectorSchematicSvgDataUrl: buildSectorSchematicSvgDataUrl,
    clearPontoFuturoCache: clearPontoFuturoCache,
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
