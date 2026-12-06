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

  function sanitizeHouseNumber(raw, opts) {
    const allowSn = Boolean(opts && opts.allowSn);
    const clean = sanitizeQthPart(raw)
      .replace(/^(?:alt\.?\s*)?n[°º.]?\s*~?\s*/i, "")
      .replace(/^[,;\s]+|[,;\s]+$/g, "")
      .trim();
    if (!clean || /^(?:undefined|null|nan)$/i.test(clean)) return "";
    if (/^s\/?n$/i.test(clean)) return allowSn ? "S/N" : "";
    return clean;
  }

  function formatStreetWithNumber(streetRaw, numberRaw, cornerRaw, opts) {
    const allowSn = Boolean(opts && opts.allowSn);
    let street = sanitizeQthPart(streetRaw).replace(/^QTH:\s*/i, "").replace(/,\s*$/g, "").trim();
    if (!street) return "Via não identificada";
    const corner = sanitizeQthPart(cornerRaw);
    street = street.replace(/,\s*(?:alt\.?\s*)?n[°º.]?\s*~?\s*([^,(•]+)$/i, ", $1").trim();
    const realNum = sanitizeHouseNumber(numberRaw, { allowSn: false });
    if (realNum) {
      street = street.replace(/,\s*s\/?n(\s*\(esq\.|$)/i, "$1").trim();
    }
    const num = realNum || (allowSn ? (sanitizeHouseNumber(numberRaw, { allowSn: true }) || "S/N") : "");
    const hasTrailingRealNum = /,\s*[0-9]+[0-9A-Za-z-\/]*(?:\s*\(esq\.|$)/.test(street);
    const hasTrailingSn = /,\s*s\/?n(?:\s*\(esq\.|$)/i.test(street);
    let out = street;
    if (num && !hasTrailingRealNum && !(hasTrailingSn && num === "S/N")) {
      if (hasTrailingSn) {
        out = street.replace(/,\s*s\/?n(?=\s*\(esq\.|$)/i, ", " + num);
      } else {
        out = street + ", " + num;
      }
    } else if (!allowSn && hasTrailingSn && !realNum) {
      out = street.replace(/,\s*s\/?n(?=\s*\(esq\.|$)/i, "").trim();
    }
    if (corner && !out.toLowerCase().includes(corner.toLowerCase())) {
      out += " (esq. " + corner + ")";
    }
    return out;
  }

  function formatUnifiedQthDisplay(parts) {
    const p = parts && typeof parts === "object" ? parts : {};
    const allowSn = Boolean(
      p.baseVerifiedNoNumber ||
      p.allowSn ||
      p.numberKind === "unnumbered" ||
      /^s\/?n$/i.test(String(p.number || p.resolvedNumber || "").trim()) ||
      /,\s*s\/?n(?:\s*\(esq\.|$)/i.test(String(p.street || p.road || ""))
    );
    const head = formatStreetWithNumber(p.street || p.road, p.number || p.resolvedNumber, p.corner, { allowSn: allowSn });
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
    const allowSn = Boolean(parts.baseVerifiedNoNumber || parts.allowSn || parts.numberKind === "unnumbered" || /^s\/?n$/i.test(String(parts.number || "").trim()));
    const number = sanitizeHouseNumber(parts.number, { allowSn: allowSn });
    const numberKind = parts.numberKind === "estimated" ? "estimated" : "none";
    const resolvedKind = parts.numberKind === "exact" ? "exact" : numberKind;
    const neighborhood = sanitizeQthPart(parts.neighborhood);

    let head = street || "Via não identificada";
    const corner = sanitizeQthPart(parts.corner);
    if (number) {
      head += number === "S/N" ? ", S/N" : (resolvedKind === "estimated" ? `, alt. nº ~${number}` : `, nº ${number}`);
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

  function normalizeRoadNameCore(raw) {
    let s = String(raw || "")
      .replace(/^QTH:\s*/i, "")
      .split("•")[0]
      .replace(/\(esq\..*$/i, "")
      .replace(/,\s*(?:alt\.?\s*)?(?:n[°º.]?\s*~?\s*)?(?:s\/?n|[0-9]+[0-9A-Za-z-\/]*)$/i, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\bav\.?\b/g, "avenida")
      .replace(/\br\.?\b/g, "rua")
      .replace(/\bpc\.?\b/g, "praca")
      .replace(/\bpca\.?\b/g, "praca")
      .replace(/\bal\.?\b/g, "alameda")
      .replace(/\btv\.?\b/g, "travessa")
      .replace(/\bdr\.?\b/g, "doutor")
      .replace(/\bdra\.?\b/g, "doutora")
      .replace(/\bprof\.?\b/g, "professor")
      .replace(/\bpres\.?\b/g, "presidente")
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return s.replace(/^(?:rua|avenida|beco|viela|travessa|alameda|praca|largo|estrada|rodovia)\s+/i, "").trim();
  }

  function isSameNormalizedRoad(roadA, roadB) {
    const ca = normalizeRoadNameCore(roadA);
    const cb = normalizeRoadNameCore(roadB);
    if (!ca || !cb) return false;
    if (ca === cb) return true;
    if ((ca.length >= 5 && cb.includes(ca)) || (cb.length >= 5 && ca.includes(cb))) return true;
    for (let i = 0; i < AZ_SCOPED_STREET_OVERRIDES.length; i++) {
      const rule = AZ_SCOPED_STREET_OVERRIDES[i];
      const normCanon = normalizeRoadNameCore(rule.canonicalRoad);
      const normAlias = normalizeRoadNameCore(rule.originalAlias);
      if ((ca === normCanon && cb === normAlias) || (ca === normAlias && cb === normCanon)) {
        return true;
      }
    }
    return false;
  }

  function extractHouseNumberFromReverseData(data, targetRoad) {
    if (!data || typeof data !== "object") return "";
    const addr = (data.address && typeof data.address === "object") ? data.address : {};
    const extra = (data.extratags && typeof data.extratags === "object") ? data.extratags : {};
    const props = (data.properties && typeof data.properties === "object") ? data.properties : {};
    const directCandidates = [
      addr.house_number,
      addr.housenumber,
      addr.street_number,
      addr.building_number,
      extra["addr:housenumber"],
      extra.housenumber,
      props.housenumber,
      data.house_number,
      data.housenumber
    ];
    for (let i = 0; i < directCandidates.length; i++) {
      const clean = sanitizeHouseNumber(directCandidates[i], { allowSn: false });
      if (clean && !/^\d{5}-?\d{3}$/.test(clean) && clean.length <= 12) return clean;
    }
    const textSources = [data.name, data.display_name];
    for (let j = 0; j < textSources.length; j++) {
      const txt = sanitizeQthPart(textSources[j]);
      if (!txt) continue;
      const parts = txt.split(",").map(function (p) { return p.trim(); }).filter(Boolean);
      if (parts.length >= 2) {
        if (/^[0-9]{1,5}[A-Za-z]?$/.test(parts[0]) && (!targetRoad || isSameNormalizedRoad(parts[1], targetRoad))) {
          return parts[0];
        }
        if (/^[0-9]{1,5}[A-Za-z]?$/.test(parts[1]) && (!targetRoad || isSameNormalizedRoad(parts[0], targetRoad))) {
          return parts[1];
        }
      }
    }
    return "";
  }

  /**
   * Seleciona o melhor numeral predial a partir de elementos Overpass (nos ou edificios) proximos ao GPS.
   */
  function pickHouseNumberFromOverpass(elements, lat, lon, roadName) {
    if (!Array.isArray(elements) || !elements.length) return null;
    const normRoad = String(roadName || "").trim();
    let bestSameRoad = null;
    let bestUntagged = null;
    let bestAny = null;

    for (let i = 0; i < elements.length; i++) {
      const el = elements[i];
      const tags = el && el.tags;
      const rawNum = tags && (tags["addr:housenumber"] || tags.housenumber);
      const num = sanitizeHouseNumber(rawNum, { allowSn: false });
      if (!num || num === "0" || /^\d{5}-?\d{3}$/.test(num)) continue;
      const eLat = Number(el.lat !== undefined ? el.lat : (el.center && el.center.lat));
      const eLon = Number(el.lon !== undefined ? el.lon : (el.center && el.center.lon));
      if (!Number.isFinite(eLat) || !Number.isFinite(eLon)) continue;

      const distM = haversineMeters(lat, lon, eLat, eLon);
      const elStreet = tags && tags["addr:street"] ? String(tags["addr:street"]).trim() : "";
      const matchesRoad = Boolean(elStreet && normRoad && isSameNormalizedRoad(elStreet, normRoad));
      const item = { number: num, distM: distM, kind: distM <= 26 ? "exact" : "estimated", road: elStreet || normRoad };

      if (matchesRoad && (!bestSameRoad || distM < bestSameRoad.distM)) {
        bestSameRoad = item;
      }
      if (!elStreet && distM <= 75 && (!bestUntagged || distM < bestUntagged.distM)) {
        bestUntagged = item;
      }
      if (!bestAny || distM < bestAny.distM) {
        bestAny = item;
      }
    }
    if (bestSameRoad && bestSameRoad.distM <= 260) return bestSameRoad;
    if (bestUntagged && bestUntagged.distM <= 75) return bestUntagged;
    if (bestAny && bestAny.distM <= 65) return bestAny;
    return bestSameRoad || bestUntagged || null;
  }

  function pickHouseNumberFromPhoton(features, lat, lon, roadName) {
    if (!Array.isArray(features) || !features.length) return null;
    const normRoad = String(roadName || "").trim();
    let bestSameRoad = null;
    let bestNearby = null;

    for (let i = 0; i < features.length; i++) {
      const f = features[i];
      const props = (f && f.properties) || {};
      const num = sanitizeHouseNumber(props.housenumber, { allowSn: false });
      if (!num || num === "0" || /^\d{5}-?\d{3}$/.test(num)) continue;
      const coords = (f && f.geometry && Array.isArray(f.geometry.coordinates)) ? f.geometry.coordinates : [];
      const fLng = Number(coords[0]);
      const fLat = Number(coords[1]);
      if (!Number.isFinite(fLat) || !Number.isFinite(fLng)) continue;

      const distM = haversineMeters(lat, lon, fLat, fLng);
      const featStreet = String(props.street || props.name || "").trim();
      const matchesRoad = Boolean(featStreet && normRoad && isSameNormalizedRoad(featStreet, normRoad));
      const item = { number: num, distM: distM, kind: distM <= 26 ? "exact" : "estimated", road: featStreet || normRoad, source: "photon-housenumber" };

      if (matchesRoad && distM <= 260 && (!bestSameRoad || distM < bestSameRoad.distM)) {
        bestSameRoad = item;
      }
      if (distM <= 85 && (!bestNearby || distM < bestNearby.distM)) {
        bestNearby = item;
      }
    }
    return bestSameRoad || bestNearby;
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

  const CARDINAL_DIRS = Object.freeze([
    { full: "Norte", abbr: "N" },
    { full: "Nordeste", abbr: "NE" },
    { full: "Leste", abbr: "L" },
    { full: "Sudeste", abbr: "SE" },
    { full: "Sul", abbr: "S" },
    { full: "Sudoeste", abbr: "SO" },
    { full: "Oeste", abbr: "O" },
    { full: "Noroeste", abbr: "NO" }
  ]);

  const AZ_LOCALITY_ANCHORS = Object.freeze([
    { nome: "Centro", cidade: "Belo Horizonte", hub: true, bpm: "1o BPM", lat: -19.9191, lon: -43.9386 },
    { nome: "Savassi", cidade: "Belo Horizonte", hub: true, bpm: "1o BPM", lat: -19.9369, lon: -43.9344 },
    { nome: "Funcionarios", cidade: "Belo Horizonte", hub: false, bpm: "1o BPM", lat: -19.9325, lon: -43.9305 },
    { nome: "Barro Preto", cidade: "Belo Horizonte", hub: false, bpm: "1o BPM", lat: -19.9235, lon: -43.9495 },
    { nome: "Lourdes", cidade: "Belo Horizonte", hub: false, bpm: "1o BPM", lat: -19.9312, lon: -43.9412 },
    { nome: "Carlos Prates", cidade: "Belo Horizonte", hub: false, bpm: "1o BPM", lat: -19.9135, lon: -43.9615 },
    { nome: "Floresta", cidade: "Belo Horizonte", hub: false, bpm: "1o BPM", lat: -19.9148, lon: -43.9278 },
    { nome: "Prado", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9248, lon: -43.9632 },
    { nome: "Gutierrez", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9355, lon: -43.9565 },
    { nome: "Calafate", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9212, lon: -43.9725 },
    { nome: "Barroca", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9318, lon: -43.9668 },
    { nome: "Grajau", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9415, lon: -43.9635 },
    { nome: "Nova Suissa", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9412, lon: -43.9742 },
    { nome: "Morro das Pedras", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9478, lon: -43.9648 },
    { nome: "Santa Lucia", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9562, lon: -43.9415 },
    { nome: "Santo Antonio", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9425, lon: -43.9412 },
    { nome: "Serra", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9395, lon: -43.9145 },
    { nome: "Mangabeiras", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9515, lon: -43.9112 },
    { nome: "Belvedere", cidade: "Belo Horizonte", hub: true, bpm: "22o BPM", lat: -19.9748, lon: -43.9445 },
    { nome: "Santa Efigenia", cidade: "Belo Horizonte", hub: false, bpm: "22o BPM", lat: -19.9242, lon: -43.9228 },
    { nome: "Santa Tereza", cidade: "Belo Horizonte", hub: false, bpm: "16o BPM", lat: -19.9083, lon: -43.9178 },
    { nome: "Horto", cidade: "Belo Horizonte", hub: false, bpm: "16o BPM", lat: -19.9055, lon: -43.9035 },
    { nome: "Cidade Nova", cidade: "Belo Horizonte", hub: false, bpm: "16o BPM", lat: -19.8878, lon: -43.9278 },
    { nome: "Sagrada Familia", cidade: "Belo Horizonte", hub: false, bpm: "16o BPM", lat: -19.8992, lon: -43.9212 },
    { nome: "Gameleira", cidade: "Belo Horizonte", hub: true, bpm: "5o BPM", lat: -19.9320, lon: -43.9930 },
    { nome: "Padre Eustaquio", cidade: "Belo Horizonte", hub: false, bpm: "5o BPM", lat: -19.9098, lon: -43.9792 },
    { nome: "Coracao Eucaristico", cidade: "Belo Horizonte", hub: false, bpm: "5o BPM", lat: -19.9228, lon: -43.9922 },
    { nome: "California / Arena MRV", cidade: "Belo Horizonte", hub: false, bpm: "5o BPM", lat: -19.9299, lon: -44.0148 },
    { nome: "Betania", cidade: "Belo Horizonte", hub: false, bpm: "5o BPM", lat: -19.9598, lon: -43.9892 },
    { nome: "Buritis", cidade: "Belo Horizonte", hub: false, bpm: "5o BPM", lat: -19.9695, lon: -43.9678 },
    { nome: "Caicara", cidade: "Belo Horizonte", hub: false, bpm: "34o BPM", lat: -19.8875, lon: -43.9722 },
    { nome: "Pampulha / Mineirao", cidade: "Belo Horizonte", hub: true, bpm: "34o BPM", lat: -19.8658, lon: -43.9711 },
    { nome: "Castelo", cidade: "Belo Horizonte", hub: false, bpm: "34o BPM", lat: -19.8842, lon: -43.9985 },
    { nome: "Alipio de Melo", cidade: "Belo Horizonte", hub: false, bpm: "34o BPM", lat: -19.8975, lon: -44.0062 },
    { nome: "Barreiro", cidade: "Belo Horizonte", hub: true, bpm: "41o BPM", lat: -19.9760, lon: -44.0180 },
    { nome: "Planalto", cidade: "Belo Horizonte", hub: false, bpm: "13o BPM", lat: -19.8320, lon: -43.9450 },
    { nome: "Venda Nova", cidade: "Belo Horizonte", hub: true, bpm: "49o BPM", lat: -19.8140, lon: -43.9680 },
    { nome: "Centro Contagem", cidade: "Contagem", hub: true, bpm: "18o BPM", lat: -19.9162, lon: -44.0809 },
    { nome: "Eldorado", cidade: "Contagem", hub: true, bpm: "39o BPM", lat: -19.9422, lon: -44.0535 },
    { nome: "Industrial", cidade: "Contagem", hub: true, bpm: "39o BPM", lat: -19.9540, lon: -44.0320 },
    { nome: "Riacho das Pedras", cidade: "Contagem", hub: false, bpm: "39o BPM", lat: -19.9522, lon: -44.0695 },
    { nome: "Ressaca", cidade: "Contagem", hub: false, bpm: "18o BPM", lat: -19.8885, lon: -44.0405 },
    { nome: "Sao Joaquim", cidade: "Contagem", hub: false, bpm: "18o BPM", lat: -19.8842, lon: -44.0358 },
    { nome: "Nacional / Ceasa", cidade: "Contagem", hub: false, bpm: "18o BPM", lat: -19.8690, lon: -44.0430 },
    { nome: "Petrolandia", cidade: "Contagem", hub: false, bpm: "18o BPM", lat: -19.9340, lon: -44.1180 },
    { nome: "Nova Contagem", cidade: "Contagem", hub: true, bpm: "18o BPM", lat: -19.8350, lon: -44.1480 },
    { nome: "Betim Centro", cidade: "Betim", hub: true, bpm: "33o BPM", lat: -19.9670, lon: -44.1980 },
    { nome: "Ribeirao das Neves", cidade: "Ribeirao das Neves", hub: true, bpm: "40o BPM", lat: -19.7670, lon: -44.0860 },
    { nome: "Ibirite", cidade: "Ibirite", hub: true, bpm: "48o BPM", lat: -20.0210, lon: -44.0580 },
    { nome: "Santa Luzia", cidade: "Santa Luzia", hub: true, bpm: "35o BPM", lat: -19.7697, lon: -43.8514 },
    { nome: "Sabara", cidade: "Sabara", hub: true, bpm: "61o BPM", lat: -19.8861, lon: -43.8069 },
    { nome: "Nova Lima", cidade: "Nova Lima", hub: true, bpm: "1a Cia Ind", lat: -19.9858, lon: -43.8469 }
  ]);

  function shortestAngleDiffDeg(a, b) {
    return ((((Number(a) || 0) - (Number(b) || 0)) % 360) + 540) % 360 - 180;
  }

  function bearingToCardinal(deg, prevIdx) {
    const b = ((Number(deg) || 0) % 360 + 360) % 360;
    let idx = Math.round(b / 45) % 8;
    if (typeof prevIdx === "number" && prevIdx >= 0 && prevIdx < 8 && idx !== prevIdx) {
      const prevCenter = prevIdx * 45;
      if (Math.abs(shortestAngleDiffDeg(b, prevCenter)) < 28.5) {
        idx = prevIdx;
      }
    }
    return {
      idx: idx,
      full: CARDINAL_DIRS[idx].full,
      abbr: CARDINAL_DIRS[idx].abbr
    };
  }

  function createCourseTracker(options) {
    const cfg = options && typeof options === "object" ? options : {};
    const minSpeedMps = Number.isFinite(Number(cfg.minSpeedMps)) ? Number(cfg.minSpeedMps) : 1.15;
    const minStepDistM = Number.isFinite(Number(cfg.minStepDistM)) ? Number(cfg.minStepDistM) : 6.0;
    const maxAccuracyM = Number.isFinite(Number(cfg.maxAccuracyM)) ? Number(cfg.maxAccuracyM) : 65.0;
    const steadyAlpha = Number.isFinite(Number(cfg.steadyAlpha)) ? Number(cfg.steadyAlpha) : 0.34;
    const turnAlpha = Number.isFinite(Number(cfg.turnAlpha)) ? Number(cfg.turnAlpha) : 0.68;
    const maxSamples = 12;

    let samples = [];
    let sinVec = 0;
    let cosVec = 1;
    let hasSmoothed = false;
    let smoothedBearing = null;
    let lastCardinalIdx = null;
    let pendingReversalCount = 0;
    let state = {
      moving: false,
      bearingDeg: null,
      cardinal: "",
      cardinalAbbr: "",
      speedMps: 0,
      speedKmh: 0,
      lat: null,
      lng: null,
      ts: 0
    };

    function reset() {
      samples = [];
      sinVec = 0;
      cosVec = 1;
      hasSmoothed = false;
      smoothedBearing = null;
      lastCardinalIdx = null;
      pendingReversalCount = 0;
      state = { moving: false, bearingDeg: null, cardinal: "", cardinalAbbr: "", speedMps: 0, speedKmh: 0, lat: null, lng: null, ts: 0 };
    }

    function update(rawFix) {
      if (!rawFix || typeof rawFix !== "object") return Object.assign({}, state);
      const lat = Number(rawFix.lat !== undefined ? rawFix.lat : rawFix.latitude);
      const lng = Number(rawFix.lng !== undefined ? rawFix.lng : (rawFix.lon !== undefined ? rawFix.lon : rawFix.longitude));
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return Object.assign({}, state);
      if (rawFix.rejectedSpike) return Object.assign({}, state);

      const now = Number.isFinite(Number(rawFix.ts)) ? Number(rawFix.ts) : Date.now();
      const acc = Number.isFinite(Number(rawFix.accuracy)) ? Number(rawFix.accuracy) : 18;
      const explicitSpeed = (typeof rawFix.speed === "number" && !Number.isNaN(rawFix.speed) && rawFix.speed >= 0) ? rawFix.speed : null;
      const chipHeading = (typeof rawFix.heading === "number" && !Number.isNaN(rawFix.heading) && rawFix.heading >= 0 && rawFix.heading <= 360)
        ? ((rawFix.heading % 360 + 360) % 360)
        : null;

      if (rawFix.stationaryLocked || rawFix.suppressCourse || (explicitSpeed !== null && explicitSpeed < minSpeedMps && !rawFix.moved)) {
        state = {
          moving: false,
          bearingDeg: null,
          cardinal: "",
          cardinalAbbr: "",
          speedMps: 0,
          speedKmh: 0,
          lat: lat,
          lng: lng,
          ts: now
        };
        if (samples.length === 0 || haversineMeters(samples[samples.length - 1].lat, samples[samples.length - 1].lng, lat, lng) <= 25) {
          samples.push({ lat: lat, lng: lng, ts: now });
          if (samples.length > maxSamples) samples.shift();
        }
        return Object.assign({}, state);
      }

      if (acc > maxAccuracyM && samples.length > 0) {
        const jumpM = haversineMeters(samples[samples.length - 1].lat, samples[samples.length - 1].lng, lat, lng);
        if (jumpM < 20) return Object.assign({}, state);
      }

      // Escolhe ancora recente estavel (preferencia por trecho entre 8m e 35m nos ultimos 25s)
      let anchor = null;
      let anchorDist = 0;
      for (let i = samples.length - 1; i >= 0; i--) {
        const s = samples[i];
        if ((now - s.ts) > 25000) break;
        const d = haversineMeters(s.lat, s.lng, lat, lng);
        if (d >= minStepDistM) {
          anchor = s;
          anchorDist = d;
          if (d >= 10) break;
        }
      }

      samples.push({ lat: lat, lng: lng, ts: now });
      if (samples.length > maxSamples) samples.shift();

      let confirmedMoving = false;
      let speedMps = explicitSpeed !== null ? explicitSpeed : 0;
      let instBearing = null;

      if (anchor) {
        const dtSec = Math.max(0.25, (now - anchor.ts) / 1000);
        const pathSpeed = anchorDist / dtSec;
        if (explicitSpeed === null) speedMps = pathSpeed;
        if (speedMps >= minSpeedMps && pathSpeed <= 50) {
          confirmedMoving = true;
          const pathBearing = calcBearingDeg(anchor.lat, anchor.lon !== undefined ? anchor.lon : anchor.lng, lat, lng);
          if (chipHeading !== null && speedMps >= 3.5 && Math.abs(shortestAngleDiffDeg(pathBearing, chipHeading)) <= 65) {
            const pRad = (pathBearing * Math.PI) / 180;
            const cRad = (chipHeading * Math.PI) / 180;
            instBearing = ((Math.atan2(0.68 * Math.sin(pRad) + 0.32 * Math.sin(cRad), 0.68 * Math.cos(pRad) + 0.32 * Math.cos(cRad)) * 180) / Math.PI + 360) % 360;
          } else {
            instBearing = pathBearing;
          }
        }
      } else if (explicitSpeed !== null && explicitSpeed >= minSpeedMps && chipHeading !== null) {
        confirmedMoving = true;
        instBearing = chipHeading;
      }

      if (!confirmedMoving || instBearing === null) {
        state = {
          moving: false,
          bearingDeg: null,
          cardinal: "",
          cardinalAbbr: "",
          speedMps: speedMps < minSpeedMps ? 0 : Number(speedMps.toFixed(1)),
          speedKmh: speedMps < minSpeedMps ? 0 : Math.round(speedMps * 3.6),
          lat: lat,
          lng: lng,
          ts: now
        };
        return Object.assign({}, state);
      }

      // Suavizacao circular adaptativa (firma em reta, acompanha em curvas e bloqueia inversao falsa de 180 graus por ruido GNSS)
      const rad = (instBearing * Math.PI) / 180;
      if (!hasSmoothed || smoothedBearing === null) {
        sinVec = Math.sin(rad);
        cosVec = Math.cos(rad);
        hasSmoothed = true;
        pendingReversalCount = 0;
      } else {
        const turnDelta = Math.abs(shortestAngleDiffDeg(instBearing, smoothedBearing));
        const isSuspiciousFlip = turnDelta >= 125 && speedMps < 3.5 && anchorDist < Math.max(16, acc * 0.85);
        if (isSuspiciousFlip && pendingReversalCount < 1) {
          pendingReversalCount += 1;
        } else {
          pendingReversalCount = 0;
          const alpha = turnDelta >= 35 ? turnAlpha : steadyAlpha;
          sinVec = (1 - alpha) * sinVec + alpha * Math.sin(rad);
          cosVec = (1 - alpha) * cosVec + alpha * Math.cos(rad);
        }
      }
      smoothedBearing = ((Math.atan2(sinVec, cosVec) * 180) / Math.PI + 360) % 360;
      const card = bearingToCardinal(smoothedBearing, lastCardinalIdx);
      lastCardinalIdx = card.idx;

      state = {
        moving: true,
        bearingDeg: Math.round(smoothedBearing) % 360,
        cardinal: card.full,
        cardinalAbbr: card.abbr,
        speedMps: Number(speedMps.toFixed(1)),
        speedKmh: Math.round(speedMps * 3.6),
        lat: lat,
        lng: lng,
        ts: now
      };
      return Object.assign({}, state);
    }

    return {
      update: update,
      reset: reset,
      getState: function () { return Object.assign({}, state); }
    };
  }

  function evaluateMovementReference(courseState, ctx) {
    const cs = courseState && typeof courseState === "object" ? courseState : {};
    const c = ctx && typeof ctx === "object" ? ctx : {};
    const lat = Number(cs.lat !== undefined ? cs.lat : c.lat);
    const lng = Number(cs.lng !== undefined ? cs.lng : (c.lng !== undefined ? c.lng : c.lon));
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
    const moving = Boolean(cs.moving && Number.isFinite(Number(cs.bearingDeg)));
    const bearingDeg = moving ? (Math.round(Number(cs.bearingDeg)) % 360 + 360) % 360 : null;
    const card = bearingDeg !== null ? bearingToCardinal(bearingDeg) : null;
    const curSubNorm = normalizeSearchText(c.suburb || "");

    const refs = AZ_LOCALITY_ANCHORS.slice();
    if (Array.isArray(c.extraRefs)) {
      c.extraRefs.forEach(function (r) {
        if (r && r.nome && Number.isFinite(Number(r.lat)) && Number.isFinite(Number(r.lon !== undefined ? r.lon : r.lng))) {
          refs.push({
            nome: String(r.nome).trim(),
            cidade: String(r.cidade || ""),
            hub: Boolean(r.hub),
            lat: Number(r.lat),
            lon: Number(r.lon !== undefined ? r.lon : r.lng)
          });
        }
      });
    }

    let directionTarget = "";
    let directionScore = -1;
    let proxBairro = "";
    let bestProxDist = Infinity;

    if (hasCoords) {
      const scoredNeighbors = [];
      for (let i = 0; i < refs.length; i++) {
        const ref = refs[i];
        const normName = normalizeSearchText(ref.nome);
        if (curSubNorm && normName && (normName === curSubNorm || normName.indexOf(curSubNorm + " ") === 0 || curSubNorm.indexOf(normName + " ") === 0)) {
          continue;
        }
        const dKm = haversineMeters(lat, lng, ref.lat, ref.lon) / 1000;
        if (dKm < 0.25 || dKm > 20) continue;
        const az = calcBearingDeg(lat, lng, ref.lat, ref.lon);
        const angDiff = bearingDeg !== null ? Math.abs(shortestAngleDiffDeg(bearingDeg, az)) : 90;

        if (dKm <= 4.5) {
          // Proximidade de bairro: prioriza bairro imediatamente adiante ou na vizinhanca imediata
          const weightDist = (bearingDeg !== null && angDiff <= 85) ? dKm * 0.72 : dKm;
          scoredNeighbors.push({ nome: ref.nome, dKm: dKm, angDiff: angDiff, scoreDist: weightDist });
        }

        if (moving && bearingDeg !== null && angDiff <= 50 && dKm >= 0.6 && dKm <= 16) {
          const alignFactor = Math.max(0, 1 - angDiff / 55);
          const distSweetSpot = dKm >= 1.0 && dKm <= 7.5 ? 1.15 : (dKm < 1.0 ? 0.9 : 0.75);
          const hubBoost = ref.hub ? 1.35 : 1.0;
          const sc = alignFactor * distSweetSpot * hubBoost;
          if (sc > directionScore) {
            directionScore = sc;
            directionTarget = ref.nome;
          }
        }
      }
      scoredNeighbors.sort(function (a, b) { return a.scoreDist - b.scoreDist; });
      if (scoredNeighbors.length > 0) {
        const distinct = scoredNeighbors.find(function (x) {
          return normalizeSearchText(x.nome) !== normalizeSearchText(directionTarget);
        });
        const picked = distinct || scoredNeighbors[0];
        proxBairro = picked.nome;
        bestProxDist = picked.dKm;
      }
    }

    const streetClean = sanitizeQthPart(c.street || c.road || "").replace(/^QTH:\s*/i, "").trim();
    const cardinalLabel = card ? card.full : "";
    const cardinalAbbr = card ? card.abbr : "";
    const bStr = bearingDeg !== null ? (String(bearingDeg).padStart(3, "0") + " deg") : "";
    const bDegSym = bearingDeg !== null ? (String(bearingDeg).padStart(3, "0") + "°") : "";
    const refDirUpper = directionTarget
      ? (directionTarget.toUpperCase() + (bDegSym ? (" (" + bDegSym + ")") : ""))
      : (cardinalLabel ? (cardinalLabel.toUpperCase() + (bDegSym ? (" (" + bDegSym + ")") : "")) : "");

    const proxSameAsDir = normalizeSearchText(proxBairro) && normalizeSearchText(proxBairro) === normalizeSearchText(directionTarget);
    const sensePart = (moving && refDirUpper) ? ("SENTIDO " + refDirUpper) : "";
    const proxPart = (proxBairro && !proxSameAsDir) ? ("PROX. " + proxBairro.toUpperCase()) : "";
    const courseSummary = [sensePart, proxPart].filter(Boolean).join(" • ");
    const fullReference = [streetClean, sensePart, proxPart].filter(Boolean).join(" • ");
    const sentidoVia = (moving && cardinalLabel)
      ? ("Sentido " + cardinalLabel + (directionTarget ? (" / " + directionTarget) : "") + " (" + bStr + ")" + (proxBairro && !proxSameAsDir ? (" • Prox. " + proxBairro) : ""))
      : (proxBairro ? ("Estacionario • Prox. " + proxBairro) : "");

    return {
      moving: moving,
      bearingDeg: bearingDeg,
      cardinal: cardinalLabel,
      cardinalAbbr: cardinalAbbr,
      speedKmh: Number(cs.speedKmh || 0),
      directionTarget: directionTarget || cardinalLabel,
      proxBairro: proxBairro,
      proxDistKm: Number.isFinite(bestProxDist) ? Math.round(bestProxDist * 10) / 10 : null,
      courseSummary: courseSummary,
      fullReference: fullReference || streetClean,
      sentidoVia: sentidoVia
    };
  }

  const MARCH_PROTOCOL_STEPS = Object.freeze([
    Object.freeze({
      code: "M",
      title: "M — Hemorragia Macica",
      shortBullet: "Hemorragia Exsanguinante (Massive Hemorrhage): torniquete imediato (5 a 7 cm acima da lesao) ou empacotamento juncional com pressao direta (3 a 5 min).",
      body: "Avalie sangramento pulsativo, jato ou poca em expansao. Extremidade: aplique torniquete 5 a 7 cm acima da lesao (evite articulacao) e aperte ate cessar pulso distal; registre horario. Juncional (pescoco, axila, virilha): empacotamento profundo com gaze e pressao direta por 3 a 5 minutos.",
      speechText: "Letra M, hemorragia macica. Verifique sangramento arterial. Em extremidades aplique torniquete cinco a sete centimetros acima da lesao e trave a haste registrando o horario. Em areas juncionais faca empacotamento e pressao direta por tres a cinco minutos."
    }),
    Object.freeze({
      code: "A",
      title: "A — Vias Aereas",
      shortBullet: "Via Aerea (Airway): desobstruir cavidade oral, manobra Chin Lift ou Jaw Thrust e canula nasofaringea se necessario.",
      body: "Inspecione e desobstrua cavidade oral. Sem suspeita cervical use Chin Lift; com suspeita cervical use Jaw Thrust. Se inconsciente sem reflexo de vomito (sem suspeita de fratura de base de cranio), considere canula nasofaringea medida do nariz ao lobulo da orelha.",
      speechText: "Letra A, vias aereas. Inspecione e desobstrua a boca. Mantenha estabilizacao cervical com Jaw Thrust se houver suspeita de trauma de coluna. Avalie canula nasofaringea se nao houver sinal de base de cranio."
    }),
    Object.freeze({
      code: "R",
      title: "R — Respiracao / Torax",
      shortBullet: "Respiracao (Respiration): inspecionar torax bilateral, aplicar selo de torax em ferimento soprante e vigiar pneumotorax.",
      body: "Exponha e inspecione torax frente e dorso buscando assimetria ou ferimento soprante. Em ferida toracica aberta aplique selo de torax valvulado (ou 3 pontas como contingencia) na expiracao. Vigie sinais de pneumotorax hipertensivo (desconforto progressivo, turgencia jugular).",
      speechText: "Letra R, respiracao. Exponha e examine o torax por completo. Se houver ferimento soprante aplique selo de torax valvulado na expiracao. Vigie assimetria respiratoria e sinais de pneumotorax hipertensivo."
    }),
    Object.freeze({
      code: "C",
      title: "C — Circulacao / Choque",
      shortBullet: "Circulacao (Circulation): reavaliar todos os torniquetes, conter sangramentos menores, checar pulso radial, enchimento capilar e choque.",
      body: "Reavalie torniquetes e curativos aplicados na fase M. Contenha sangramentos secundarios, confira pulso radial, cor da pele e tempo de enchimento capilar (> 2 s indica hipoperfusao). Considere cinta pelvica na suspeita de trauma pelvico e agilize evacuacao.",
      speechText: "Letra C, circulacao. Reavalie o aperto do torniquete e curativos de pressao. Cheque pulso radial, enchimento capilar e sinais de choque. Se houver suspeita pelvica imobilize a pelve e priorize evacuacao."
    }),
    Object.freeze({
      code: "H",
      title: "H — Hipotermia / Cabeca",
      shortBullet: "Hipotermia e TCE (Hypothermia / Head): remover roupas umidas, cobrir com manta termica e monitorar Glasgow e pupilas.",
      body: "Mesmo em clima quente, o paciente traumatizado em choque desenvolve hipotermia letal. Remova roupas molhadas, isole do chao e cubra com manta termica. Em suspeita de TCE, monitore Glasgow, pupilas e eleve cabeceira (se nao houver contraindicacao medular).",
      speechText: "Letra H, hipotermia e traumatismo craniano. Remova roupas molhadas, isole do solo e envolva o paciente com manta termica aluminizada. Avalie nivel de consciencia e pupilas antes do repasse ao SAMU."
    })
  ]);

  function getMarchStep(codeOrIdx) {
    if (typeof codeOrIdx === "number" && Number.isFinite(codeOrIdx)) {
      const idx = ((Math.trunc(codeOrIdx) % MARCH_PROTOCOL_STEPS.length) + MARCH_PROTOCOL_STEPS.length) % MARCH_PROTOCOL_STEPS.length;
      return MARCH_PROTOCOL_STEPS[idx];
    }
    const target = String(codeOrIdx || "").toUpperCase().trim();
    return MARCH_PROTOCOL_STEPS.find(function (s) { return s.code === target; }) || MARCH_PROTOCOL_STEPS[0];
  }

  function getMarchProtocolSummary() {
    return "Protocolo M.A.R.C.H. (Fonte Unica AZIMUTE APH / TCCC): " +
      MARCH_PROTOCOL_STEPS.map(function (s) { return s.code + " = " + s.shortBullet; }).join(" ") +
      " Regra critica do torniquete: 5 a 7 cm acima da lesao, nunca afrouxar em campo (se persistir, 2o torniquete acima do 1o). Juncionais: empacotamento e pressao direta por 3 a 5 minutos.";
  }

  const AZ_SCOPED_STREET_OVERRIDES = Object.freeze([
    Object.freeze({
      id: "bh_ppl_beco_arauto",
      matchRe: /\bbeco\s+arauj?o\b/i,
      canonicalRoad: "Beco Arauto",
      originalAlias: "Beco Araujo",
      queryTriggerRe: /\b(?:beco\s+)?arauto\b/i,
      aliasQuery: "Beco Araujo, Belo Horizonte, MG",
      sectorHints: Object.freeze([
        "pedreira prado lopes",
        "prado lopes",
        "santo andre",
        "sao cristovao",
        "sumare",
        "lagoinha",
        "ermelinda",
        "pedro ii",
        "belo horizonte"
      ]),
      bbox: Object.freeze({ minLat: -19.914, maxLat: -19.888, minLng: -43.972, maxLng: -43.936 })
    })
  ]);

  const AZ_SEARCH_RETAIL_POI_RE = /\b(?:drogaria|farmacia|supermercado|mercado|mercearia|padaria|restaurante|lanchonete|bar|loja|banco|posto|clinica|consultorio|hospital|shopping|academia|salao|otica|pizzaria|sorveteria|hotel|motel)\b/i;
  const AZ_SEARCH_STOPWORDS = new Set([
    "rua", "r", "av", "avenida", "beco", "viela", "travessa", "tv", "alameda", "al",
    "pr", "praca", "pc", "largo", "rodovia", "estr", "estrada", "br", "mg", "bh",
    "belo", "horizonte", "minas", "gerais", "brasil", "n", "no", "num", "numero",
    "de", "da", "do", "dos", "das", "e"
  ]);
  const AZ_SEARCH_ROAD_PREFIX_RE = /^(?:rua|r\.?|avenida|av\.?|beco|viela|travessa|tv\.?|alameda|al\.?|praca|pc\.?|largo|rodovia|estrada)\s+/i;

  function isCandidateInsideScopedSector(rule, candidate, contextText) {
    if (!rule) return false;
    const rawPoi = normalizeSearchText((candidate && candidate.poiName) || "");
    const rawRoad = normalizeSearchText((candidate && (candidate.roadName || candidate.title)) || "");
    if (AZ_SEARCH_RETAIL_POI_RE.test(rawPoi) && !rule.matchRe.test(rawRoad)) {
      return false;
    }
    const lat = Number(candidate && candidate.lat);
    const lng = Number(candidate && (candidate.lng !== undefined ? candidate.lng : candidate.lon));
    const hasCoords = Number.isFinite(lat) && Number.isFinite(lng);
    if (hasCoords && rule.bbox) {
      const inBox = lat >= rule.bbox.minLat && lat <= rule.bbox.maxLat && lng >= rule.bbox.minLng && lng <= rule.bbox.maxLng;
      if (!inBox) return false;
      const normCtx = normalizeSearchText(contextText || "");
      if (!normCtx) return true;
      return rule.sectorHints.some(function (h) { return normCtx.includes(h); }) || inBox;
    }
    const normCtx = normalizeSearchText(contextText || "");
    return Boolean(normCtx && rule.sectorHints.some(function (h) { return normCtx.includes(h); }));
  }

  /**
   * Aplica dicionário de logradouro estritamente ao setor correspondente, sem busca reversa.
   */
  function applyScopedStreetDictionary(candidate) {
    if (!candidate || typeof candidate !== "object") return candidate;
    const out = Object.assign({}, candidate);
    if (candidate.houseNumber !== undefined) out.houseNumber = candidate.houseNumber;
    if (candidate.resolvedNumber !== undefined) out.resolvedNumber = candidate.resolvedNumber;
    const roadStr = String(out.roadName || out.shortName || out.title || "");
    const titleStr = String(out.title || out.shortName || "");
    const ctxStr = [out.subtitle, out.display_name, out.rawRoad, out.roadName].filter(Boolean).join(" ");

    for (let i = 0; i < AZ_SCOPED_STREET_OVERRIDES.length; i++) {
      const rule = AZ_SCOPED_STREET_OVERRIDES[i];
      const matchesRoad = rule.matchRe.test(roadStr) || rule.matchRe.test(titleStr);
      if (!matchesRoad) continue;
      if (!isCandidateInsideScopedSector(rule, out, ctxStr)) continue;
      if (out.roadName) out.roadName = String(out.roadName).replace(rule.matchRe, rule.canonicalRoad);
      if (out.shortName) out.shortName = String(out.shortName).replace(rule.matchRe, rule.canonicalRoad);
      if (out.title) out.title = String(out.title).replace(rule.matchRe, rule.canonicalRoad);
      if (out.display_name && rule.matchRe.test(out.display_name)) {
        out.display_name = String(out.display_name).replace(rule.matchRe, rule.canonicalRoad);
      }
      out.correctedFrom = rule.originalAlias;
      out.isScopedOverride = true;
      break;
    }
    return out;
  }

  function buildScopedAddressQueries(rawQuery) {
    const q = String(rawQuery || "").trim();
    const qNorm = normalizeSearchText(q);
    const aliases = [];
    AZ_SCOPED_STREET_OVERRIDES.forEach(function (rule) {
      if (rule.queryTriggerRe && rule.queryTriggerRe.test(qNorm) && rule.aliasQuery) {
        if (!aliases.includes(rule.aliasQuery)) aliases.push(rule.aliasQuery);
      }
    });
    return { primary: q, scopedAliasQueries: aliases };
  }

  function formatPhotonSearchFeature(feat, fallbackQuery) {
    const props = (feat && feat.properties) || {};
    const coords = (feat && feat.geometry && Array.isArray(feat.geometry.coordinates)) ? feat.geometry.coordinates : [];
    const lng = parseFloat(coords[0]);
    const lat = parseFloat(coords[1]);
    if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

    const rawName = String(props.name || "").trim();
    const rawStreet = String(props.street || "").trim();
    const number = props.housenumber ? `, ${props.housenumber}` : "";
    const osmKey = String(props.osm_key || "").toLowerCase();
    const osmValue = String(props.osm_value || "").toLowerCase();

    const normName = normalizeSearchText(rawName);
    const normStreet = normalizeSearchText(rawStreet);
    const hasDistinctStreetAndName = Boolean(rawStreet && rawName && normStreet !== normName);
    const isPoiFeature = Boolean(
      hasDistinctStreetAndName &&
      (/^shop$|^amenity$|^healthcare$|^tourism$|^leisure$|^office$|^craft$|^building$/.test(osmKey) ||
        !AZ_SEARCH_ROAD_PREFIX_RE.test(normName))
    );

    const bairro = props.district || props.suburb || props.locality || "";
    const cidade = props.city || props.county || "";
    const uf = props.state && String(props.state).toLowerCase().includes("minas gerais") ? "MG" : (props.state || "");

    let title = "";
    let roadName = rawStreet || rawName;
    let poiName = "";
    const subParts = [];

    if (isPoiFeature) {
      poiName = rawName;
      title = `${rawName}${number}`;
      roadName = rawStreet;
      if (rawStreet) subParts.push(rawStreet);
    } else {
      const road = rawStreet || rawName || String(fallbackQuery || "");
      roadName = road;
      title = `${road}${number}`;
    }

    if (bairro) subParts.push(bairro);
    if (cidade) subParts.push(cidade);
    if (uf) subParts.push(uf);

    return applyScopedStreetDictionary({
      title: title,
      shortName: isPoiFeature ? rawName : roadName,
      subtitle: subParts.filter(Boolean).join(" — "),
      roadName: roadName,
      poiName: poiName,
      osmCategory: osmKey,
      osmType: osmValue,
      lat: lat,
      lng: lng
    });
  }

  function hasWholeWordToken(text, tok) {
    if (!text || !tok) return false;
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|[^a-z0-9])${escaped}(?:$|[^a-z0-9])`).test(text);
  }

  function splitNormalizedWords(text) {
    return normalizeSearchText(text).split(/[^a-z0-9]+/).filter(Boolean);
  }

  function scoreAddressCandidate(candidate, rawQuery) {
    const qNorm = normalizeSearchText(rawQuery);
    const qAllTokens = splitNormalizedWords(qNorm);
    const numMatch = qNorm.match(/(?:^|[\s,])(\d{1,5})(?:\s|$)/);
    const qHouseNum = numMatch ? numMatch[1] : "";
    const qPrimary = qAllTokens.filter(function (t) {
      return t.length >= 2 && !AZ_SEARCH_STOPWORDS.has(t) && !/^\d+$/.test(t);
    });
    const effectiveTokens = qPrimary.length ? qPrimary : qAllTokens.filter(function (t) { return !/^\d+$/.test(t); });
    if (!effectiveTokens.length) return candidate && Number.isFinite(Number(candidate.lat)) ? 1000 : 0;

    const qPrefixTokens = qAllTokens.filter(function (t) { return /^(?:rua|av|avenida|beco|viela|travessa|alameda|praca|hospital)$/.test(t); });
    const titleRaw = String((candidate && (candidate.title || candidate.shortName)) || "");
    const titleNoNum = titleRaw.replace(/,\s*[0-9A-Za-z-]{1,10}$/, "").trim();
    const roadNorm = normalizeSearchText((candidate && candidate.roadName) || titleNoNum);
    const roadCoreNorm = roadNorm.replace(AZ_SEARCH_ROAD_PREFIX_RE, "").trim();
    const titleNorm = normalizeSearchText(titleNoNum);
    const fullTitleNorm = normalizeSearchText(titleRaw);
    const poiNorm = normalizeSearchText((candidate && candidate.poiName) || "");
    const subNorm = normalizeSearchText((candidate && candidate.subtitle) || "");

    const roadHasAll = effectiveTokens.every(function (t) { return roadNorm.includes(t); });
    const titleHasAll = effectiveTokens.every(function (t) { return titleNorm.includes(t) || fullTitleNorm.includes(t); });
    const poiHasAll = Boolean(poiNorm) && effectiveTokens.every(function (t) { return poiNorm.includes(t); });
    const subHasAll = Boolean(subNorm) && effectiveTokens.every(function (t) { return subNorm.includes(t); });
    const localMatch = Boolean(candidate && candidate.isLocalDataset && effectiveTokens.every(function (t) {
      return (titleNorm + " " + subNorm).includes(t);
    }));

    // Se nenhum campo exibido contem os termos principais (ex.: Drogaria Araujo na Carlos Luz para "Arauto"), descarta falso positivo
    if (!roadHasAll && !titleHasAll && !poiHasAll && !subHasAll && !localMatch) {
      return 0;
    }

    const qCoreNorm = qAllTokens.filter(function (t) { return !AZ_SEARCH_STOPWORDS.has(t) && !/^\d+$/.test(t); }).join(" ");
    const roadWordsExact = effectiveTokens.every(function (t) { return hasWholeWordToken(roadNorm, t); });
    const titleWordsExact = effectiveTokens.every(function (t) { return hasWholeWordToken(titleNorm, t); });
    const isStreetEntity = Boolean(roadNorm) && !poiNorm;
    let score = 0;

    if (roadHasAll && isStreetEntity) {
      if (roadNorm === qNorm || (qCoreNorm && roadCoreNorm === qCoreNorm)) {
        score = 12000;
      } else if (roadWordsExact) {
        score = 10000;
      } else if (roadCoreNorm.startsWith(effectiveTokens[0])) {
        score = 8200;
      } else {
        score = 7200;
      }
    } else if (roadHasAll) {
      score = roadWordsExact ? 8600 : 6800;
    } else if (titleHasAll && !poiNorm) {
      score = titleWordsExact ? 9200 : 6600;
    } else if (localMatch) {
      score = titleWordsExact ? 6200 : 5200;
    } else if (poiHasAll || (titleHasAll && poiNorm)) {
      score = effectiveTokens.every(function (t) { return hasWholeWordToken(poiNorm || titleNorm, t); }) ? 4400 : 3400;
    } else if (subHasAll) {
      score = effectiveTokens.every(function (t) { return hasWholeWordToken(subNorm, t); }) ? 2200 : 1400;
    }

    if (qPrefixTokens.length && roadHasAll) {
      const normalizedQueryPrefixMatch = qPrefixTokens.some(function (p) {
        if (p === "av" || p === "avenida") return /\b(?:av|avenida)\b/.test(roadNorm);
        return hasWholeWordToken(roadNorm, p);
      });
      if (normalizedQueryPrefixMatch) score += 600;
    }
    if (qHouseNum && fullTitleNorm.includes(qHouseNum)) {
      score += 250;
    }
    return score;
  }

  function rankAndFilterAddressResults(rawOptions, rawQuery, opts) {
    const cfg = opts && typeof opts === "object" ? opts : {};
    const refLat = Number.isFinite(Number(cfg.refLat)) ? Number(cfg.refLat) : -19.9191;
    const refLng = Number.isFinite(Number(cfg.refLng)) ? Number(cfg.refLng) : -43.9386;
    const dedupMap = new Map();

    (Array.isArray(rawOptions) ? rawOptions : []).forEach(function (raw) {
      if (!raw || typeof raw !== "object") return;
      const lat = Number(raw.lat);
      const lng = Number(raw.lng !== undefined ? raw.lng : raw.lon);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;

      const opt = applyScopedStreetDictionary(Object.assign({}, raw, { lat: lat, lng: lng }));
      const score = scoreAddressCandidate(opt, rawQuery);
      if (score <= 0) return;

      const lineKm = haversineMeters(refLat, refLng, lat, lng) / 1000;
      opt.relevanceScore = score;
      opt.lineKm = lineKm;
      opt.sortKey = lineKm;

      const dedupKey = `${normalizeSearchText(opt.title || opt.shortName || "")}|${lat.toFixed(3)}|${lng.toFixed(3)}`;
      const prev = dedupMap.get(dedupKey);
      if (!prev || opt.relevanceScore > prev.relevanceScore || (opt.relevanceScore === prev.relevanceScore && lineKm < prev.lineKm)) {
        dedupMap.set(dedupKey, opt);
      }
    });

    let ranked = Array.from(dedupMap.values());
    const hasHighMatch = ranked.some(function (it) { return it.relevanceScore >= 6600; });
    if (hasHighMatch) {
      ranked = ranked.filter(function (it) { return it.relevanceScore >= 3400; });
    }

    ranked.sort(function (a, b) {
      if (b.relevanceScore !== a.relevanceScore) return b.relevanceScore - a.relevanceScore;
      const distA = typeof a.roadKm === "number" ? a.roadKm : a.lineKm;
      const distB = typeof b.roadKm === "number" ? b.roadKm : b.lineKm;
      return distA - distB;
    });
    return ranked;
  }

  const contractsApi = {
    version: "3.1.0",
    TOPICS: TOPICS,
    MISSION_MODES: MISSION_MODES,
    TENANT_PROFILES: TENANT_PROFILES,
    AZ_LOCALITY_ANCHORS: AZ_LOCALITY_ANCHORS,
    MARCH_PROTOCOL_STEPS: MARCH_PROTOCOL_STEPS,
    AZ_SCOPED_STREET_OVERRIDES: AZ_SCOPED_STREET_OVERRIDES,
    getMarchStep: getMarchStep,
    getMarchProtocolSummary: getMarchProtocolSummary,
    createTrustedDatum: createTrustedDatum,
    isDatumValid: isDatumValid,
    formatQthText: formatQthText,
    formatStreetWithNumber: formatStreetWithNumber,
    formatUnifiedQthDisplay: formatUnifiedQthDisplay,
    sanitizeHouseNumber: sanitizeHouseNumber,
    normalizeSearchText: normalizeSearchText,
    normalizeRoadNameCore: normalizeRoadNameCore,
    isSameNormalizedRoad: isSameNormalizedRoad,
    extractHouseNumberFromReverseData: extractHouseNumberFromReverseData,
    applyScopedStreetDictionary: applyScopedStreetDictionary,
    buildScopedAddressQueries: buildScopedAddressQueries,
    formatPhotonSearchFeature: formatPhotonSearchFeature,
    scoreAddressCandidate: scoreAddressCandidate,
    rankAndFilterAddressResults: rankAndFilterAddressResults,
    haversineMeters: haversineMeters,
    calcBearingDeg: calcBearingDeg,
    shortestAngleDiffDeg: shortestAngleDiffDeg,
    bearingToCardinal: bearingToCardinal,
    createCourseTracker: createCourseTracker,
    evaluateMovementReference: evaluateMovementReference,
    projectPoint: projectPoint,
    pointToSegmentClosest: pointToSegmentClosest,
    pickHouseNumberFromOverpass: pickHouseNumberFromOverpass,
    pickHouseNumberFromPhoton: pickHouseNumberFromPhoton,
    resolveStreetFromSegments: resolveStreetFromSegments
  };

  global.AzContracts = contractsApi;

  if (global.AzRuntime && global.AzRuntime.events) {
    global.AZIMUTE_BUS = global.AzRuntime.events;
  }
})(window);
