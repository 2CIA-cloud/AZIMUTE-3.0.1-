/* AZIMUTE v3.0.1 — www/js/core/az-contracts.js
 * Contratos oficiais de eventos, Modos de Missão e metadados de confiança/validade.
 * Mantém AzRuntime.events como barramento único (expõe alias window.AZIMUTE_BUS).
 */
(function (global) {
  "use strict";

  const TOPICS = Object.freeze({
    GPS_FIX: "gps:fix",
    GPS_ERROR: "gps:error",
    GPS_UNAVAILABLE: "gps:unavailable",
    COMPASS_HEADING: "compass:heading",
    MAP_CORE_READY: "map:core_ready",
    UI_MISSION_MODE: "ui:mission_mode",
    NEXO_QTH_UPDATED: "nexo:qth_updated",
    NEXO_BRIEFING_READY: "nexo:briefing_ready",
    NEXO_MISSION_READY: "nexo:mission_ready",
    DESLOCAMENTO_PLAN_READY: "deslocamento:plan_ready",
    DESLOCAMENTO_PROGRESS: "deslocamento:progress",
    DRONE_TELEMETRY: "drone:telemetry",
    DRONE_FRAME: "drone:frame",
    COMMS_PTT_STATE: "comms:ptt_state",
    NEXOS_READY: "nexos:ready",
    NEXOS_OUTBOX_UPDATED: "nexos:outbox_updated",
    NEXOS_COMMAND: "nexos:command"
  });

  const MISSION_MODES = Object.freeze({
    patrol: Object.freeze({ id: "patrol", label: "Patrulha", short: "PATRULHA" }),
    tactical: Object.freeze({ id: "tactical", label: "Tático K9", short: "TÁTICO" }),
    aero: Object.freeze({ id: "aero", label: "AERO M3E", short: "AERO" })
  });

  /**
   * Encapsula um dado operacional com fonte, validade e confiança (Premissa v3.0).
   */
  function createTrustedDatum(opts) {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const now = Date.now();
    const ttlMs = Number.isFinite(Number(cfg.ttlMs)) ? Math.max(0, Number(cfg.ttlMs)) : 300000;
    const confidence = cfg.confidence === "exact" || cfg.confidence === "estimated" || cfg.confidence === "fallback"
      ? cfg.confidence
      : "fallback";
    return {
      value: cfg.value !== undefined ? cfg.value : null,
      source: String(cfg.source || "local"),
      confidence: confidence,
      updatedAt: now,
      validUntil: ttlMs > 0 ? now + ttlMs : null
    };
  }

  function isDatumValid(datum, nowMs) {
    if (!datum || typeof datum !== "object") return false;
    if (datum.validUntil === null || datum.validUntil === undefined) return true;
    return (nowMs || Date.now()) <= Number(datum.validUntil);
  }

  function sanitizeQthPart(raw) {
    if (raw === null || raw === undefined) return "";
    const s = String(raw).trim();
    if (!s || /^(?:undefined|null|nan|n\/a|--)$/i.test(s)) return "";
    return s;
  }

  function sanitizeHouseNumber(raw) {
    const clean = sanitizeQthPart(raw)
      .replace(/^(?:alt\.?\s*)?n[°º.]?\s*~?\s*/i, "")
      .replace(/^[,;\s]+|[,;\s]+$/g, "")
      .trim();
    if (!clean || /^(?:s\/?n|undefined|null|nan)$/i.test(clean)) return "";
    return clean;
  }

  function formatStreetWithNumber(streetRaw, numberRaw, cornerRaw) {
    let street = sanitizeQthPart(streetRaw).replace(/^QTH:\s*/i, "").replace(/,\s*$/g, "").trim();
    if (!street) return "Via não identificada";
    const corner = sanitizeQthPart(cornerRaw);
    street = street.replace(/,\s*(?:alt\.?\s*)?n[°º.]?\s*~?\s*([^,(•]+)$/i, ", $1").trim();
    const num = sanitizeHouseNumber(numberRaw);
    const hasTrailingNum = /,\s*[0-9A-Za-z-]{1,10}(?:\s*\(esq\.|$)/.test(street);
    let out = (num && !hasTrailingNum) ? (street + ", " + num) : street;
    if (corner && !out.toLowerCase().includes(corner.toLowerCase())) {
      out += " (esq. " + corner + ")";
    }
    return out;
  }

  function formatUnifiedQthDisplay(parts) {
    const p = parts && typeof parts === "object" ? parts : {};
    const head = formatStreetWithNumber(p.street || p.road, p.number || p.resolvedNumber, p.corner);
    const subParts = [];
    const subRaw = sanitizeQthPart(p.suburb);
    const cityRaw = sanitizeQthPart(p.city || p.neighborhood);
    if (subRaw) {
      subRaw.replace(/\s*•\s*CEP:.*$/i, "").split("•").forEach(function (tok) {
        const clean = sanitizeQthPart(tok);
        if (clean) subParts.push(clean);
      });
    }
    if (cityRaw && !subParts.some(function (x) { return x.toLowerCase() === cityRaw.toLowerCase(); })) {
      subParts.push(cityRaw);
    }
    const tail = subParts.join(" - ");
    if (!tail || head.toLowerCase().includes(tail.toLowerCase())) return head;
    return head + " • " + tail;
  }

  function formatQthText(parts) {
    if (!parts || typeof parts !== "object") return "QTH indisponível";
    if (parts.style === "compact") {
      return formatUnifiedQthDisplay(parts);
    }
    const street = sanitizeQthPart(parts.street);
    const number = sanitizeHouseNumber(parts.number);
    const numberKind = parts.numberKind === "estimated" ? "estimated" : "none";
    const resolvedKind = parts.numberKind === "exact" ? "exact" : numberKind;
    const neighborhood = sanitizeQthPart(parts.neighborhood);

    let head = street || "Via não identificada";
    const corner = sanitizeQthPart(parts.corner);
    if (number) {
      head += resolvedKind === "estimated" ? `, alt. nº ~${number}` : `, nº ${number}`;
    }
    if (corner) {
      head += ` (esq. ${corner})`;
    }
    return neighborhood ? `${head} — ${neighborhood}` : head;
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

  /**
   * Seleciona o melhor numeral predial a partir de elementos Overpass (nós ou edifícios) próximos ao GPS.
   */
  function pickHouseNumberFromOverpass(elements, lat, lon, roadName) {
    if (!Array.isArray(elements) || !elements.length) return null;
    const normRoad = String(roadName || "").trim().toLowerCase();
    let bestSameRoad = null;
    let bestAny = null;

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      const tags = el && el.tags;
      const num = tags && tags["addr:housenumber"] ? String(tags["addr:housenumber"]).trim() : "";
      if (!num) continue;
      const eLat = Number(el.lat !== undefined ? el.lat : (el.center && el.center.lat));
      const eLon = Number(el.lon !== undefined ? el.lon : (el.center && el.center.lon));
      if (!Number.isFinite(eLat) || !Number.isFinite(eLon)) continue;

      const distM = haversineMeters(lat, lon, eLat, eLon);
      const elStreet = tags["addr:street"] ? String(tags["addr:street"]).trim().toLowerCase() : "";
      const matchesRoad = Boolean(elStreet && normRoad && (elStreet.includes(normRoad) || normRoad.includes(elStreet)));
      const item = { number: num, distM: distM, kind: distM <= 26 ? "exact" : "estimated" };

      if (matchesRoad && (!bestSameRoad || distM < bestSameRoad.distM)) {
        bestSameRoad = item;
      }
      if (!bestAny || distM < bestAny.distM) {
        bestAny = item;
      }
    }
    return bestSameRoad || bestAny;
  }

  function resolveStreetFromSegments(lat, lon, headingDeg, segmentGroups, opts) {
    const latN = Number(lat);
    const lonN = Number(lon);
    if (!Number.isFinite(latN) || !Number.isFinite(lonN) || !Array.isArray(segmentGroups) || !segmentGroups.length) {
      return null;
    }
    const cfg = opts && typeof opts === "object" ? opts : {};
    const maxDistM = Number.isFinite(Number(cfg.maxDistM)) ? Number(cfg.maxDistM) : 55;
    const cornerMaxDistM = Number.isFinite(Number(cfg.cornerMaxDistM)) ? Number(cfg.cornerMaxDistM) : 48;
    const hVal = headingDeg !== null && headingDeg !== undefined && headingDeg !== "" ? Number(headingDeg) : NaN;
    const hasHeading = Number.isFinite(hVal);
    const cosLat = Math.max(0.2, Math.cos((latN * Math.PI) / 180));
    const mPerLon = 111320 * cosLat;
    const byRoad = new Map();

    for (let i = 0; i < segmentGroups.length; i++) {
      const grp = segmentGroups[i];
      const name = grp && grp.name ? String(grp.name).trim() : "";
      const lines = grp && Array.isArray(grp.lines) ? grp.lines : [];
      if (!name || !lines.length) continue;

      let bestDistM = Infinity;
      let bestAngleDiff = 45;
      for (let j = 0; j < lines.length; j++) {
        const pair = lines[j];
        if (!Array.isArray(pair) || pair.length < 2) continue;
        const a = pair[0];
        const b = pair[1];
        if (!a || !b) continue;
        const dx = (b[1] - a[1]) * mPerLon;
        const dy = (b[0] - a[0]) * 111320;
        const px = (lonN - a[1]) * mPerLon;
        const py = (latN - a[0]) * 111320;
        const lenSq = dx * dx + dy * dy;
        let t = lenSq > 0.25 ? (px * dx + py * dy) / lenSq : 0;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const cx = t * dx;
        const cy = t * dy;
        const distM = Math.hypot(px - cx, py - cy);

        let angleDiff = 45;
        if (hasHeading && lenSq > 2) {
          const segBearing = ((Math.atan2(dx, dy) * 180) / Math.PI + 360) % 360;
          const d1 = Math.abs((((segBearing - hVal) % 360) + 540) % 360 - 180);
          const d2 = Math.abs((((segBearing + 180 - hVal) % 360) + 540) % 360 - 180);
          angleDiff = Math.min(d1, d2);
        }

        const alignPenalty = hasHeading ? Math.pow(Math.sin((angleDiff * Math.PI) / 180), 2) * 22 : 0;
        const score = distM + alignPenalty;
        const prev = byRoad.get(name.toLowerCase());
        if (distM < bestDistM) {
          bestDistM = distM;
          bestAngleDiff = angleDiff;
        }
        if (!prev || score < prev.score) {
          byRoad.set(name.toLowerCase(), {
            name: name,
            distM: distM,
            angleDiff: angleDiff,
            score: score
          });
        }
      }
      const saved = byRoad.get(name.toLowerCase());
      if (saved && bestDistM < saved.distM) {
        saved.distM = bestDistM;
        saved.angleDiff = bestAngleDiff;
      }
    }

    const candidates = Array.from(byRoad.values())
      .filter(function (c) { return c.distM <= maxDistM; })
      .sort(function (a, b) { return a.score - b.score; });
    if (!candidates.length) return null;

    const top = candidates[0];
    const corner = candidates.slice(1).find(function (c) {
      return c.distM <= cornerMaxDistM && c.name.toLowerCase() !== top.name.toLowerCase();
    });
    return {
      street: top.name,
      distM: Math.round(top.distM * 10) / 10,
      angleDiff: Math.round(top.angleDiff),
      aligned: hasHeading ? top.angleDiff <= 32 : false,
      cornerRoad: corner ? corner.name : null,
      candidates: candidates
    };
  }

  function pointToSegmentClosest(pLat, pLng, aLat, aLng, bLat, bLng) {
    const cosLat = Math.cos((pLat * Math.PI) / 180);
    const ax = (aLng - pLng) * cosLat;
    const ay = aLat - pLat;
    const bx = (bLng - pLng) * cosLat;
    const by = bLat - pLat;
    const dx = bx - ax;
    const dy = by - ay;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 0) {
      t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / lenSq));
    }
    const cLat = aLat + t * (bLat - aLat);
    const cLng = aLng + t * (bLng - aLng);
    return {
      distKm: haversineMeters(pLat, pLng, cLat, cLng) / 1000,
      lat: cLat,
      lng: cLng
    };
  }

  // O AZIMUTE inicia sempre com todos os modulos ativos (Mapa, Unidades, APH, NEXO, Drones).
  // Estes perfis apenas identificam o prefixo de sala MQTT/P2P e subtitulo de vertical quando configurados.
  const TENANT_PROFILES = Object.freeze({
    nomad: { id: "nomad", label: "Nômade / Expedição", topicPrefix: "azimute/nomad", appSubtitle: "ORIENTAÇÃO, ROTAS & APH OFFLINE" },
    patrol: { id: "patrol", label: "Segurança / Patrulha", topicPrefix: "azimute/v3", appSubtitle: "PATRULHA TÁTICA & QTH OFFLINE" },
    aph: { id: "aph", label: "APH / Resgate", topicPrefix: "azimute/aph", appSubtitle: "PROTOCOLO APH, RCP & HOSPITAIS" },
    rpas: { id: "rpas", label: "UAS / Drones RPAS", topicPrefix: "azimute/rpas", appSubtitle: "MISSAO AEREA, FOV & PILOT 2" }
  });

  function normalizeSearchText(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  function calcBearingDeg(lat1, lon1, lat2, lon2) {
    const p1 = (lat1 * Math.PI) / 180;
    const p2 = (lat2 * Math.PI) / 180;
    const dl = ((lon2 - lon1) * Math.PI) / 180;
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
  }

  function projectPoint(lat, lng, bearingDeg, distMeters) {
    const r = 6371000;
    const br = (bearingDeg * Math.PI) / 180;
    const p1 = (lat * Math.PI) / 180;
    const l1 = (lng * Math.PI) / 180;
    const d = distMeters / r;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(br));
    const l2 = l1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [(l2 * 180) / Math.PI, (p2 * 180) / Math.PI];
  }

  const contractsApi = {
    version: "3.1.0",
    TOPICS: TOPICS,
    MISSION_MODES: MISSION_MODES,
    TENANT_PROFILES: TENANT_PROFILES,
    createTrustedDatum: createTrustedDatum,
    isDatumValid: isDatumValid,
    formatQthText: formatQthText,
    formatStreetWithNumber: formatStreetWithNumber,
    formatUnifiedQthDisplay: formatUnifiedQthDisplay,
    sanitizeHouseNumber: sanitizeHouseNumber,
    normalizeSearchText: normalizeSearchText,
    haversineMeters: haversineMeters,
    calcBearingDeg: calcBearingDeg,
    projectPoint: projectPoint,
    pointToSegmentClosest: pointToSegmentClosest,
    pickHouseNumberFromOverpass: pickHouseNumberFromOverpass,
    resolveStreetFromSegments: resolveStreetFromSegments
  };

  global.AzContracts = contractsApi;

  if (global.AzRuntime && global.AzRuntime.events) {
    global.AZIMUTE_BUS = global.AzRuntime.events;
  }
})(window);
