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

  function formatQthText(parts) {
    if (!parts || typeof parts !== "object") return "QTH indisponível";
    const street = String(parts.street || "").trim();
    const number = String(parts.number || "").trim();
    const numberKind = parts.numberKind === "exact" ? "exact" : (parts.numberKind === "estimated" ? "estimated" : "none");
    const neighborhood = String(parts.neighborhood || "").trim();

    let head = street || "Via não identificada";
    const corner = String(parts.corner || "").trim();
    if (number) {
      head += numberKind === "estimated" ? `, alt. nº ~${number}` : `, nº ${number}`;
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

  const contractsApi = {
    version: "3.0.1",
    TOPICS: TOPICS,
    MISSION_MODES: MISSION_MODES,
    createTrustedDatum: createTrustedDatum,
    isDatumValid: isDatumValid,
    formatQthText: formatQthText,
    pickHouseNumberFromOverpass: pickHouseNumberFromOverpass
  };

  global.AzContracts = contractsApi;

  if (global.AzRuntime && global.AzRuntime.events) {
    global.AZIMUTE_BUS = global.AzRuntime.events;
  }
})(window);
