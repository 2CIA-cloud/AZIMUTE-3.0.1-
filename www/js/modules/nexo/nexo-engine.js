/* AZIMUTE v3.0.2 — www/js/modules/nexo/nexo-engine.js
 * Motor NEXO Contextual Deterministico em 5 Estagios:
 * Perceber -> Pesquisar -> Interpretar -> Antecipar -> Comunicar
 * Custo Zero 100% offline: Projecao real de % na rota, sombra 4G/5G e integridade de pacotes.
 */
(function (global) {
  "use strict";

  const rt = global.AzRuntime;
  const contracts = global.AzContracts;
  const TOPICS = contracts ? contracts.TOPICS : {
    GPS_FIX: "gps:fix",
    NEXO_QTH_UPDATED: "nexo:qth_updated",
    NEXO_BRIEFING_READY: "nexo:briefing_ready",
    UI_MISSION_MODE: "ui:mission_mode",
    DRONE_TELEMETRY: "drone:telemetry"
  };

  function haversineMeters(lat1, lng1, lat2, lng2) {
    if (contracts && typeof contracts.haversineMeters === "function") {
      return contracts.haversineMeters(lat1, lng1, lat2, lng2);
    }
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  }

  /**
   * Projeta ponto [lat, lng] ortogonalmente na polilinha planejada `[[lng, lat], ...]`.
   * Calcula porcentagem real percorrida ao longo da rota planejada (0..100).
   */
  function calcRouteProgressPercent(lat, lng, coords) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Array.isArray(coords) || coords.length < 2) {
      return { active: false, percent: 0, distanceCoveredM: 0, totalLengthM: 0, remainingM: 0, deviationM: 0, nearestSegIdx: -1 };
    }
    const cosLat = Math.cos(lat * Math.PI / 180);
    const toXY = function (pLat, pLng) {
      return [pLng * 111320 * cosLat, pLat * 111320];
    };
    const pXY = toXY(lat, lng);

    let totalLen = 0;
    const segLengths = [];
    const cumStarts = [0];
    for (let i = 0; i < coords.length - 1; i++) {
      const a = coords[i];
      const b = coords[i + 1];
      const segM = haversineMeters(a[1], a[0], b[1], b[0]);
      segLengths.push(segM);
      totalLen += segM;
      cumStarts.push(totalLen);
    }

    if (totalLen < 1) {
      return { active: true, percent: 100, distanceCoveredM: 0, totalLengthM: 0, remainingM: 0, deviationM: 0, nearestSegIdx: 0 };
    }

    let bestDistSq = Infinity;
    let bestCovered = 0;
    let bestSeg = 0;

    for (let i = 0; i < coords.length - 1; i++) {
      const aXY = toXY(coords[i][1], coords[i][0]);
      const bXY = toXY(coords[i + 1][1], coords[i + 1][0]);
      const vx = bXY[0] - aXY[0];
      const vy = bXY[1] - aXY[1];
      const lenSq = vx * vx + vy * vy;
      let t = 0;
      if (lenSq > 0.0001) {
        t = ((pXY[0] - aXY[0]) * vx + (pXY[1] - aXY[1]) * vy) / lenSq;
        if (t < 0) t = 0;
        if (t > 1) t = 1;
      }
      const projX = aXY[0] + t * vx;
      const projY = aXY[1] + t * vy;
      const dx = pXY[0] - projX;
      const dy = pXY[1] - projY;
      const distSq = dx * dx + dy * dy;
      if (distSq < bestDistSq) {
        bestDistSq = distSq;
        bestSeg = i;
        bestCovered = cumStarts[i] + t * segLengths[i];
      }
    }

    const percent = Math.max(0, Math.min(100, Math.round((bestCovered / totalLen) * 100)));
    return {
      active: true,
      percent: percent,
      distanceCoveredM: Math.round(bestCovered),
      totalLengthM: Math.round(totalLen),
      remainingM: Math.max(0, Math.round(totalLen - bestCovered)),
      deviationM: Math.round(Math.sqrt(bestDistSq)),
      nearestSegIdx: bestSeg
    };
  }

  function evaluateSignalShadow() {
    const online = typeof navigator !== "undefined" ? navigator.onLine !== false : true;
    const conn = typeof navigator !== "undefined" ? (navigator.connection || navigator.mozConnection || navigator.webkitConnection || null) : null;
    const eff = conn && conn.effectiveType ? String(conn.effectiveType) : "unknown";
    const rtt = conn && typeof conn.rtt === "number" ? conn.rtt : null;
    const downlink = conn && typeof conn.downlink === "number" ? conn.downlink : null;

    let state = "nominal";
    let label = "ENLACE NOMINAL";
    if (!online) {
      state = "offline_shadow";
      label = "SOMBRA DE SINAL • OFFLINE";
    } else if (eff === "slow-2g" || eff === "2g" || (rtt !== null && rtt > 900) || (downlink !== null && downlink > 0 && downlink < 0.25)) {
      state = "weak_shadow";
      label = "SINAL FRACO / LATÊNCIA ALTA";
    }

    const outboxLen = global.AzNexos && global.AzNexos.sync ? global.AzNexos.sync.getOutbox().length : 0;
    return {
      online: online,
      state: state,
      label: label,
      effectiveType: eff,
      rttMs: rtt,
      outboxQueued: outboxLen
    };
  }

  async function verifyOfflinePackages() {
    const shards = global.AzIdb ? await global.AzIdb.getAll("shards") : [];
    const pmList = global.AzPmtiles
      ? (typeof global.AzPmtiles.listLoaded === "function"
          ? global.AzPmtiles.listLoaded()
          : (typeof global.AzPmtiles.listPackages === "function" ? global.AzPmtiles.listPackages() : []))
      : [];
    const now = Date.now();
    const expiredShards = shards.filter(function (s) {
      return s.validUntil && Number(s.validUntil) < now;
    }).map(function (s) { return s.id; });
    return {
      status: expiredShards.length ? "warn" : "ok",
      shardCount: shards.length,
      pmtilesCount: pmList.length,
      expiredShards: expiredShards
    };
  }

  let latestGps = null;
  let latestQth = null;
  let latestDrone = null;
  let latestBriefing = null;
  let runTimer = null;

  /* -------------------- Pipeline Determinístico 5 Estágios -------------------- */
  function perceive(customRouteCoords) {
    const tacState = global.AzTac && global.AzTac.tac ? global.AzTac.tac : null;
    let routeCoords = Array.isArray(customRouteCoords) ? customRouteCoords : null;
    if (!routeCoords && tacState && Array.isArray(tacState.breadcrumbs) && tacState.breadcrumbs.length >= 2) {
      routeCoords = tacState.breadcrumbs.map(function (c) { return [c.lng, c.lat]; });
    }
    return {
      gps: latestGps || (tacState && tacState.myPos ? { lat: tacState.myPos.lat, lng: tacState.myPos.lng } : null),
      qth: latestQth,
      drone: latestDrone,
      routeCoords: routeCoords,
      missionMode: typeof global.azGetMissionMode === "function" ? global.azGetMissionMode() : "tactical",
      signal: evaluateSignalShadow(),
      ts: Date.now()
    };
  }

  async function search(perceived) {
    const [pkgIntegrity, shardRecord] = await Promise.all([
      verifyOfflinePackages(),
      global.AzIdb ? global.AzIdb.get("shards", "rmbh-unidades-v1") : Promise.resolve(null)
    ]);
    let nearestHospital = null;
    if (perceived.gps && shardRecord && shardRecord.data && Array.isArray(shardRecord.data.hospitals)) {
      let bestM = Infinity;
      shardRecord.data.hospitals.forEach(function (h) {
        const d = haversineMeters(perceived.gps.lat, perceived.gps.lng, h.lat, h.lon);
        if (d < bestM) {
          bestM = d;
          nearestHospital = { nome: h.nome, distanceM: Math.round(d) };
        }
      });
    }
    return { pkgIntegrity: pkgIntegrity, nearestHospital: nearestHospital };
  }

  function interpret(perceived, researched) {
    const route = perceived.gps && perceived.routeCoords
      ? calcRouteProgressPercent(perceived.gps.lat, perceived.gps.lng, perceived.routeCoords)
      : { active: false, percent: 0, distanceCoveredM: 0, totalLengthM: 0, remainingM: 0, deviationM: 0 };

    const qthVal = perceived.qth && perceived.qth.value ? perceived.qth.value : perceived.qth;
    const street = (qthVal && (qthVal.fullAddress || qthVal.street)) || "Sem fixação QTH";
    return {
      street: street,
      route: route,
      signal: perceived.signal,
      packages: researched.pkgIntegrity,
      nearestHospital: researched.nearestHospital
    };
  }

  function anticipate(perceived, interpreted) {
    const warnings = [];
    if (interpreted.signal.state !== "nominal") {
      warnings.push(interpreted.signal.label + (interpreted.signal.outboxQueued ? " (" + interpreted.signal.outboxQueued + " na fila)" : ""));
    }
    if (interpreted.route.active && interpreted.route.deviationM > 120) {
      warnings.push("DESVIO DE ROTA (" + interpreted.route.deviationM + " m)");
    }
    if (interpreted.packages.expiredShards.length > 0) {
      warnings.push("PACOTES OFFLINE EXPIRADOS: " + interpreted.packages.expiredShards.join(", "));
    }
    if (perceived.missionMode === "aero" && interpreted.route.active) {
      warnings.push("MODO AERO EM ROTA ATIVA");
    }
    return {
      warnings: warnings,
      priorityAlert: warnings.length ? warnings[0] : "OPERACIONAL NORMAL"
    };
  }

  function communicate(perceived, interpreted, anticipated) {
    const payload = {
      missionMode: perceived.missionMode,
      street: interpreted.street,
      route: interpreted.route,
      signal: interpreted.signal,
      packages: interpreted.packages,
      nearestHospital: interpreted.nearestHospital,
      warnings: anticipated.warnings,
      priorityAlert: anticipated.priorityAlert
    };

    const trusted = contracts && typeof contracts.createTrustedDatum === "function"
      ? contracts.createTrustedDatum({
          value: payload,
          source: "nexo-engine-offline",
          confidence: perceived.gps ? "exact" : "fallback",
          ttlMs: 30000
        })
      : { value: payload, source: "nexo-engine-offline", confidence: "fallback", updatedAt: Date.now() };

    latestBriefing = trusted;

    if (typeof document !== "undefined") {
      const pctBadge = document.getElementById("azNexoRoutePctBadge");
      const alertEl = document.getElementById("azNexoStatusPill");
      if (pctBadge) {
        pctBadge.textContent = interpreted.route.active ? ("ROTA " + interpreted.route.percent + "%") : "NEXO OK";
      }
      if (alertEl) {
        alertEl.textContent = anticipated.priorityAlert;
        alertEl.classList.toggle("is-warn", anticipated.warnings.length > 0);
      }
    }

    if (rt && rt.events) {
      rt.events.emit(TOPICS.NEXO_BRIEFING_READY, trusted);
    }
    return trusted;
  }

  async function runCycle(customRouteCoords) {
    const p = perceive(customRouteCoords);
    const s = await search(p);
    const i = interpret(p, s);
    const a = anticipate(p, i);
    return communicate(p, i, a);
  }

  function scheduleCycle() {
    if (runTimer) clearTimeout(runTimer);
    runTimer = setTimeout(function () {
      runCycle();
    }, 320);
  }

  if (rt && rt.events) {
    rt.events.on(TOPICS.GPS_FIX, function (fix) {
      latestGps = fix;
      scheduleCycle();
    });
    rt.events.on(TOPICS.NEXO_QTH_UPDATED, function (qth) {
      latestQth = qth;
      scheduleCycle();
    });
    rt.events.on(TOPICS.UI_MISSION_MODE, function () {
      scheduleCycle();
    });
    rt.events.on(TOPICS.DRONE_TELEMETRY, function (d) {
      latestDrone = d;
    });
    rt.events.on("sim:session_completed", function (log) {
      if (global.AzIdb && log && log.id) {
        global.AzIdb.put("sim_logs", log);
      }
    });
  }

  if (typeof global.addEventListener === "function") {
    global.addEventListener("online", scheduleCycle);
    global.addEventListener("offline", scheduleCycle);
  }

  if (global.AzIdb) {
    global.AzIdb.hydrateCoreShards().then(function () {
      scheduleCycle();
    });
  }

  const MISSION_MEMORY_KEY = "az_nexo_last_mission_v1";

  function normMissionText(s) {
    return String(s || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function loadMissionMemory() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(MISSION_MEMORY_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function saveMissionMemory(m) {
    try {
      if (global.localStorage && m) global.localStorage.setItem(MISSION_MEMORY_KEY, JSON.stringify(m));
    } catch (_) {}
  }

  function parseMissionIntent(rawPrompt) {
    const prompt = String(rawPrompt || "").trim();
    const q = normMissionText(prompt);
    if (!q) return null;
    const isTripOrMission = /viaj|viagem|desloc|ir para|ir pra|rota para|missao\s+(?:para|em)|recobrimento|operacao\s+em|estrada|pedagi|combustiv/.test(q);
    if (!isTripOrMission) return null;

    let dest = "";
    const cityMatch = global.AzDeslocamento && typeof global.AzDeslocamento.findCityProfile === "function"
      ? global.AzDeslocamento.findCityProfile(prompt)
      : null;
    if (cityMatch && cityMatch.nome) {
      dest = cityMatch.nome;
    } else {
      const mDest = prompt.match(/(?:para|pra|ir\s+a|ate|até|destino|missao\s+em|operacao\s+em|cidade)\s+([A-Za-zÀ-ÿ0-9\s,.-]{3,65})/i);
      if (mDest && mDest[1]) {
        dest = mDest[1]
          .replace(/\s+(?:amanha|amanhã|hoje|depois\s+de\s+amanha|essa\s+semana|semana\s+que\s+vem|por\s+\d+|durante\s+\d+|e\s+ficar|ficando|para\s+servico|para\s+serviço|em\s+servico|em\s+serviço|em\s+missao|em\s+missão|em\s+recobrimento|de\s+recobrimento|a\s+servico|a\s+serviço).*$/i, "")
          .replace(/[?!.]+$/, "")
          .trim();
      }
    }

    const durMatch = q.match(/(\d{1,3})\s*dias?\b/);
    const durationDays = durMatch ? Math.max(1, Math.min(90, parseInt(durMatch[1], 10))) : 1;
    let dayOffset = 0;
    let whenLabel = "hoje";
    if (/depois\s+de\s+amanha/.test(q)) { dayOffset = 2; whenLabel = "depois de amanha"; }
    else if (/\bamanha\b/.test(q)) { dayOffset = 1; whenLabel = "amanha"; }
    else if (/\bsemana\s+que\s+vem\b/.test(q)) { dayOffset = 7; whenLabel = "proxima semana"; }

    let missionType = "deslocamento operacional";
    if (/recobrimento/.test(q)) missionType = "servico de recobrimento";
    else if (/evento|jogo|estadio/.test(q)) missionType = "apoio a evento";
    else if (/reconhec|drone|rpas/.test(q)) missionType = "reconhecimento";

    return {
      isMission: true,
      dest: dest || "",
      dayOffset: dayOffset,
      whenLabel: whenLabel,
      durationDays: durationDays,
      missionType: missionType
    };
  }

  function latLonToTile(lat, lon, z) {
    const n = Math.pow(2, z);
    const x = Math.floor(((lon + 180) / 360) * n);
    const latRad = (Math.max(-85, Math.min(85, lat)) * Math.PI) / 180;
    const y = Math.floor((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2 * n);
    return { x: Math.max(0, Math.min(n - 1, x)), y: Math.max(0, Math.min(n - 1, y)) };
  }

  function buildMissionCorridorTileUrls(mission, maxTiles) {
    const cap = Math.max(40, Math.min(600, Number(maxTiles) || 360));
    const destLat = Number(mission && mission.lat);
    const destLon = Number(mission && mission.lon);
    if (!Number.isFinite(destLat) || !Number.isFinite(destLon)) return [];

    const urls = [
      "https://tiles.openfreemap.org/styles/liberty",
      "https://tiles.openfreemap.org/styles/dark"
    ];
    const seen = new Set(urls);
    const addUrl = function (u) {
      if (urls.length >= cap || seen.has(u)) return;
      seen.add(u);
      urls.push(u);
    };

    const addBox = function (cLat, cLon, z, radiusKm, tpl) {
      const cosLat = Math.max(0.25, Math.cos((cLat * Math.PI) / 180));
      const dLat = radiusKm / 111.32;
      const dLon = radiusKm / (111.32 * cosLat);
      const tl = latLonToTile(cLat + dLat, cLon - dLon, z);
      const br = latLonToTile(cLat - dLat, cLon + dLon, z);
      for (let x = tl.x; x <= br.x; x++) {
        for (let y = tl.y; y <= br.y; y++) {
          addUrl(tpl.replace("{z}", z).replace("{x}", x).replace("{y}", y));
          if (urls.length >= cap) return;
        }
      }
    };

    // Waypoints ao longo da rota (ou segmento origem -> destino) para z10..z13
    const pts = [];
    if (Array.isArray(mission.routeCoords) && mission.routeCoords.length >= 2) {
      const step = Math.max(1, Math.floor(mission.routeCoords.length / 8));
      for (let i = 0; i < mission.routeCoords.length; i += step) {
        const c = mission.routeCoords[i];
        if (Array.isArray(c) && Number.isFinite(Number(c[1])) && Number.isFinite(Number(c[0]))) {
          pts.push([Number(c[1]), Number(c[0])]);
        }
      }
    } else if (Number.isFinite(Number(mission.origLat)) && Number.isFinite(Number(mission.origLon))) {
      for (let k = 0; k <= 4; k++) {
        const t = k / 4;
        pts.push([
          Number(mission.origLat) + (destLat - Number(mission.origLat)) * t,
          Number(mission.origLon) + (destLon - Number(mission.origLon)) * t
        ]);
      }
    }
    pts.forEach(function (pt) {
      [11, 12].forEach(function (z) {
        addBox(pt[0], pt[1], z, 3.5, "https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf");
      });
    });

    // Cobertura detalhada no destino (vetor z11..z14 + satelite z13..z15)
    [11, 12, 13, 14].forEach(function (z) {
      addBox(destLat, destLon, z, z <= 12 ? 6.0 : 3.5, "https://tiles.openfreemap.org/planet/{z}/{x}/{y}.pbf");
    });
    [13, 14, 15].forEach(function (z) {
      addBox(destLat, destLon, z, z === 15 ? 1.5 : 2.8, "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}");
    });
    return urls;
  }

  function postPrecacheChunkToSw(urls) {
    const swCtrl = global.navigator && global.navigator.serviceWorker && global.navigator.serviceWorker.controller;
    if (!swCtrl) return Promise.resolve({ ok: false, stored: 0 });
    return new Promise(function (resolve) {
      let settled = false;
      const done = function (res) {
        if (settled) return;
        settled = true;
        resolve(res || { ok: true, stored: 0 });
      };
      const timer = setTimeout(function () { done({ ok: true, stored: 0, timedOut: true }); }, 4000);
      try {
        if (typeof global.MessageChannel === "function") {
          const ch = new global.MessageChannel();
          ch.port1.onmessage = function (ev) {
            clearTimeout(timer);
            done(ev && ev.data);
          };
          swCtrl.postMessage({ type: "PRECACHE_MAP_URLS", urls: urls }, [ch.port2]);
        } else {
          swCtrl.postMessage({ type: "PRECACHE_MAP_URLS", urls: urls });
          clearTimeout(timer);
          done({ ok: true, stored: urls.length });
        }
      } catch (_) {
        clearTimeout(timer);
        done({ ok: false, stored: 0 });
      }
    });
  }

  async function prepareMissionOffline(missionTarget, onProgress) {
    const m = missionTarget && typeof missionTarget === "object" ? missionTarget : loadMissionMemory();
    if (!m || !Number.isFinite(Number(m.lat)) || !Number.isFinite(Number(m.lon))) {
      return { ok: false, error: "Sem destino de missao ativo para salvar offline." };
    }
    const urls = buildMissionCorridorTileUrls(m, 360);
    const estMb = +((urls.length * 22) / 1024).toFixed(1);
    let storedCount = 0;
    const chunkSize = 24;
    if (global.navigator && global.navigator.serviceWorker && global.navigator.serviceWorker.controller && (typeof global.navigator.onLine !== "boolean" || global.navigator.onLine)) {
      for (let i = 0; i < urls.length; i += chunkSize) {
        const chunk = urls.slice(i, i + chunkSize);
        const res = await postPrecacheChunkToSw(chunk);
        if (res && Number.isFinite(Number(res.stored))) storedCount += Number(res.stored);
        if (typeof onProgress === "function") {
          onProgress({ done: Math.min(urls.length, i + chunk.length), total: urls.length, stored: storedCount, estMb: estMb });
        }
      }
    }

    const pkg = {
      id: "mission_offline_" + normMissionText(m.label || m.destName || "dest").replace(/[^a-z0-9]+/g, "_"),
      type: "mission_pack",
      destName: m.label || m.destName,
      lat: Number(m.lat),
      lon: Number(m.lon),
      durationDays: m.durationDays || 1,
      weather: m.weather || null,
      unit: m.unit || "",
      hospital: m.hospital || "",
      axis: m.axis || "",
      tilesQueued: urls.length,
      tilesStored: storedCount,
      estMb: estMb,
      savedAt: Date.now()
    };
    let persisted = false;
    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try { persisted = await global.AzIdb.put("packages", pkg); } catch (_) {}
    }
    return { ok: true, pkg: pkg, persisted: persisted, tilesQueued: urls.length, tilesStored: storedCount, estMb: estMb };
  }

  async function executeMissionSkill(rawPrompt, opts) {
    const cfg = opts || {};
    const parsed = parseMissionIntent(rawPrompt) || {
      isMission: true,
      dest: String(rawPrompt || "").trim(),
      dayOffset: 0,
      whenLabel: "hoje",
      durationDays: 1,
      missionType: "deslocamento operacional"
    };
    if (!parsed.dest) return null;
    const online = typeof cfg.online === "boolean"
      ? cfg.online
      : (typeof global.navigator === "undefined" ? true : global.navigator.onLine !== false);

    let origLabel = "Belo Horizonte";
    const gpsFresh = latestGps && Number.isFinite(latestGps.lat) && Number.isFinite(latestGps.lng) &&
      (!contracts || typeof contracts.isDatumValid !== "function" || contracts.isDatumValid({ updatedAt: latestGps.ts, validUntil: (latestGps.ts || Date.now()) + 120000 }));
    if (gpsFresh) {
      origLabel = "gps";
    }

    const knownProfile = (global.AzDeslocamento && typeof global.AzDeslocamento.findCityProfile === "function")
      ? global.AzDeslocamento.findCityProfile(parsed.dest)
      : null;
    const forecastDays = Math.min(16, Math.max(3, parsed.durationDays + parsed.dayOffset));

    let tripPlan = null;
    let weatherRes = null;
    let webRes = null;

    if (knownProfile && Number.isFinite(Number(knownProfile.lat)) && Number.isFinite(Number(knownProfile.lon))) {
      const [planRes, wRes, wbRes] = await Promise.all([
        (global.AzDeslocamento && typeof global.AzDeslocamento.planTrip === "function")
          ? global.AzDeslocamento.planTrip({ origin: origLabel, dest: knownProfile.nome || parsed.dest, forceOffline: !online }).catch(function () { return null; })
          : Promise.resolve(null),
        (online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchWeatherBaseline === "function")
          ? global.AzNexoCentral.fetchWeatherBaseline(knownProfile.lat, knownProfile.lon, { forecastDays: forecastDays }).catch(function () { return null; })
          : Promise.resolve({ ok: false, label: "Clima indisponivel offline", dailySummary: "", tomorrowText: "" }),
        (online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchRegionalWebSummary === "function")
          ? global.AzNexoCentral.fetchRegionalWebSummary(knownProfile.nome || parsed.dest).catch(function () { return null; })
          : Promise.resolve({ ok: false, summary: "", sourceUrl: "" })
      ]);
      if (planRes && planRes.ok && planRes.plan && planRes.plan.value) tripPlan = planRes.plan.value;
      weatherRes = wRes;
      webRes = wbRes;
    } else if (global.AzDeslocamento && typeof global.AzDeslocamento.planTrip === "function") {
      try {
        const res = await global.AzDeslocamento.planTrip({ origin: origLabel, dest: parsed.dest, forceOffline: !online });
        if (res && res.ok && res.plan && res.plan.value) tripPlan = res.plan.value;
      } catch (_) {}
    }

    const destObj = (tripPlan && tripPlan.destination) || knownProfile || { nome: parsed.dest, lat: null, lon: null };
    const destName = destObj.nome || parsed.dest;
    const cityProfile = knownProfile || ((global.AzDeslocamento && typeof global.AzDeslocamento.findCityProfile === "function")
      ? global.AzDeslocamento.findCityProfile(destName)
      : null);

    if (!weatherRes || !webRes) {
      const pair = await Promise.all([
        weatherRes ? Promise.resolve(weatherRes)
          : ((online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchWeatherBaseline === "function" && Number.isFinite(Number(destObj.lat)))
              ? global.AzNexoCentral.fetchWeatherBaseline(destObj.lat, destObj.lon, { forecastDays: forecastDays })
              : Promise.resolve({ ok: false, label: "Clima indisponivel offline", dailySummary: "", tomorrowText: "" })),
        webRes ? Promise.resolve(webRes)
          : ((online && global.AzNexoCentral && typeof global.AzNexoCentral.fetchRegionalWebSummary === "function")
              ? global.AzNexoCentral.fetchRegionalWebSummary(destName)
              : Promise.resolve({ ok: false, summary: "", sourceUrl: "" }))
      ]);
      weatherRes = pair[0];
      webRes = pair[1];
    }

    const r0 = tripPlan && Array.isArray(tripPlan.routes) && tripPlan.routes[0] ? tripPlan.routes[0] : null;
    const origName = (tripPlan && tripPlan.origin && tripPlan.origin.nome) || "Belo Horizonte";
    const axisTxt = (cityProfile && cityProfile.axis) || (tripPlan && tripPlan.tollHints && tripPlan.tollHints[0]) || "Corredor rodoviario principal";
    const unitTxt = (cityProfile && cityProfile.unit) || "Consultar BPM regional ao chegar";
    const hospTxt = (cityProfile && cityProfile.hospital) || (tripPlan && tripPlan.supportPoints && tripPlan.supportPoints[0] ? tripPlan.supportPoints[0].nome : "Pronto-socorro / UPA municipal");
    const stopsTxt = (tripPlan && Array.isArray(tripPlan.stops) && tripPlan.stops.length)
      ? tripPlan.stops.map(function (s) { return s.km + " km (" + s.etaText + ")"; }).join(", ")
      : "Percurso direto";

    const confirmed = [];
    if (r0) {
      confirmed.push("Trajeto (" + origName + " -> " + destName + "): ~" + r0.distanceKm + " km • ~" + r0.durationText + " • ~" + r0.fuelLitersEst + " L.");
    } else {
      confirmed.push("Missao mapeada para " + destName + " (" + parsed.whenLabel + ", " + parsed.durationDays + " dia(s)).");
    }
    confirmed.push("Eixo e apoio: " + axisTxt + " | Paradas: " + stopsTxt + ".");
    confirmed.push("Unidade/Saude destino: " + unitTxt + " | " + hospTxt + ".");
    if (weatherRes && weatherRes.ok) {
      confirmed.push("Clima (" + destName + "): " + (weatherRes.tomorrowText || weatherRes.label) + (weatherRes.dailySummary ? " • " + weatherRes.dailySummary : "") + ".");
    }
    if (webRes && webRes.ok && webRes.summary) {
      confirmed.push("Panorama regional (" + (webRes.sourceLabel || "Web") + "): " + webRes.summary);
    }

    const navPayload = {
      label: destName,
      destName: destName,
      origin: origName,
      origLat: tripPlan && tripPlan.origin ? Number(tripPlan.origin.lat) : null,
      origLon: tripPlan && tripPlan.origin ? Number(tripPlan.origin.lon) : null,
      routeCoords: r0 && Array.isArray(r0.geometry) ? r0.geometry.slice(0, 64) : [],
      lat: Number(destObj.lat),
      lon: Number(destObj.lon),
      durationDays: parsed.durationDays,
      unit: unitTxt,
      hospital: hospTxt,
      axis: axisTxt,
      weather: weatherRes && weatherRes.ok ? (weatherRes.dailySummary || weatherRes.label) : ""
    };
    saveMissionMemory(navPayload);
    const navArg = JSON.stringify(navPayload);

    const actions = [];
    if (Number.isFinite(navPayload.lat) && Number.isFinite(navPayload.lon)) {
      actions.push({ label: "Google Maps", actionId: "nav_google_maps", arg: navArg });
      actions.push({ label: "Waze", actionId: "nav_waze", arg: navArg });
      actions.push({ label: "Mapa", actionId: "nav_mapa", arg: navArg });
      actions.push({ label: "AZIMUTE", actionId: "nav_azimute", arg: navArg });
      actions.push({ label: "Preparar Missao Offline", actionId: "prepare_mission_offline", arg: navArg });
    } else {
      actions.push({ label: "Planejar Deslocamento", toolId: "deslocamento", arg: destName });
    }

    const routePhrase = r0 ? (origName + " -> " + destName + ": ~" + r0.distanceKm + " km (" + r0.durationText + ") via " + axisTxt + ".") : ("Destino mapeado: " + destName + (parsed.durationDays > 1 ? (" (" + parsed.whenLabel + ", " + parsed.durationDays + " dias)") : "") + ".");
    const weatherPhrase = (weatherRes && weatherRes.ok)
      ? (" Clima " + parsed.durationDays + "d: " + (weatherRes.tomorrowText || weatherRes.label) + (weatherRes.dailySummary ? " (" + weatherRes.dailySummary + ")" : "") + ".")
      : "";
    const webPhrase = (webRes && webRes.ok && webRes.summary) ? (" Contexto: " + webRes.summary) : "";

    const replyText = [
      routePhrase + " Unidade: " + unitTxt + ". Hospital de referencia: " + hospTxt + ". Paradas: " + stopsTxt + "." + weatherPhrase + webPhrase,
      "Atalhos de rota e pacote offline disponiveis abaixo."
    ].join("\n\n");

    return {
      parsed: parsed,
      navPayload: navPayload,
      confirmed: confirmed,
      actions: actions,
      replyText: replyText,
      promptContext: confirmed.join("\n")
    };
  }

  function isShortAckOrGreeting(rawText) {
    const clean = String(rawText || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return false;
    const words = clean.split(" ");
    if (words.length > 5) return false;
    const remainder = (" " + clean + " ")
      .replace(/\b(bom dia|boa tarde|boa noite|tudo bem|como vai|e ai)\b/g, " ")
      .replace(/\b(oi|ola|nexo|azimute|copiloto|qap|qrv|qsl|ok|oka|alo|salve|teste|testando|positivo|entendido|copiado|beleza|valeu|obrigado|obrigada|pronto)\b/g, " ")
      .trim();
    return remainder.length === 0;
  }

  function buildLocalScopeCapabilities() {
    const summary = (global.AzCatalog && typeof global.AzCatalog.getSystemCapabilitiesSummary === "function")
      ? global.AzCatalog.getSystemCapabilitiesSummary()
      : "NEXO opera offline e online nos modulos reais do AZIMUTE: Mapa Tatico WebGL e QTH, Planejador de Deslocamento e Rotas, Unidades PMMG e Estadios, Protocolos APH M.A.R.C.H. offline e Rota Hospitalar, Drones RPAS DJI Mavic 3 Enterprise, Conversor de Radio/Sala PTT cifrada e Ajustes.";
    return {
      title: "Capacidades NEXO / AZIMUTE",
      summary: summary
    };
  }

  global.AzNexo = {
    version: "3.0.2",
    runCycle: runCycle,
    buildLocalScopeCapabilities: buildLocalScopeCapabilities,
    calcRouteProgressPercent: calcRouteProgressPercent,
    evaluateSignalShadow: evaluateSignalShadow,
    verifyOfflinePackages: verifyOfflinePackages,
    isShortAckOrGreeting: isShortAckOrGreeting,
    parseMissionIntent: parseMissionIntent,
    executeMissionSkill: executeMissionSkill,
    loadMissionMemory: loadMissionMemory,
    prepareMissionOffline: prepareMissionOffline,
    buildMissionCorridorTileUrls: buildMissionCorridorTileUrls,
    getLatestBriefing: function () { return latestBriefing; }
  };
})(typeof window !== "undefined" ? window : globalThis);
