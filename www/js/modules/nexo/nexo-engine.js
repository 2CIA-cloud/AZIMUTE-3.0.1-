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
    const pmList = global.AzPmtiles && typeof global.AzPmtiles.listPackages === "function" ? global.AzPmtiles.listPackages() : [];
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

  global.AzNexo = {
    version: "3.0.2",
    runCycle: runCycle,
    calcRouteProgressPercent: calcRouteProgressPercent,
    evaluateSignalShadow: evaluateSignalShadow,
    verifyOfflinePackages: verifyOfflinePackages,
    getLatestBriefing: function () { return latestBriefing; }
  };
})(window);
