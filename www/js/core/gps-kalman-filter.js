/* AZIMUTE v3.0.2 — www/js/core/gps-kalman-filter.js
 * Filtro Kalman 2D leve + Âncora Estacionaria (Anti-Drift).
 * Trava posicao e rumo de deslocamento GPS quando o operador esta parado,
 * preservando a bussola magnetica 100% livre para girar no mesmo eixo/centro.
 */
(function (global) {
  "use strict";

  const DEG_LAT_METERS = 111320;

  function haversineMeters(lat1, lon1, lat2, lon2) {
    if (global.AzContracts && typeof global.AzContracts.haversineMeters === "function") {
      return global.AzContracts.haversineMeters(lat1, lon1, lat2, lon2);
    }
    const toRad = function (v) { return (v * Math.PI) / 180; };
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
      + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 6371000 * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function createStationaryKalmanFilter(options) {
    const cfg = options && typeof options === "object" ? options : {};
    const minMoveM = Number.isFinite(Number(cfg.minMoveM)) ? Number(cfg.minMoveM) : 5.0;
    const minSpeedKmh = Number.isFinite(Number(cfg.minSpeedKmh)) ? Number(cfg.minSpeedKmh) : 1.2;
    const minSpeedMps = minSpeedKmh / 3.6;
    const highAccGateM = Number.isFinite(Number(cfg.highAccGateM)) ? Number(cfg.highAccGateM) : 20.0;
    const maxAcceptableAccM = Number.isFinite(Number(cfg.maxAcceptableAccM)) ? Number(cfg.maxAcceptableAccM) : 180.0;

    let anchor = null;
    let kalmanLat = null;
    let kalmanLon = null;
    let varianceM2 = 100;
    let lastTs = 0;
    let lastAcc = 999;

    function reset() {
      anchor = null;
      kalmanLat = null;
      kalmanLon = null;
      varianceM2 = 100;
      lastTs = 0;
      lastAcc = 999;
    }

    function processFix(fix) {
      if (!fix || typeof fix.lat !== "number" || typeof fix.lon !== "number" || Number.isNaN(fix.lat) || Number.isNaN(fix.lon)) {
        return null;
      }
      const now = Number.isFinite(fix.ts) ? fix.ts : Date.now();
      const rawAcc = (typeof fix.accuracy === "number" && !Number.isNaN(fix.accuracy) && fix.accuracy > 0) ? fix.accuracy : 18;
      const hasSpeed = typeof fix.speed === "number" && !Number.isNaN(fix.speed) && fix.speed >= 0;
      const speedMps = hasSpeed ? fix.speed : null;
      const force = Boolean(fix.force);

      if (!anchor) {
        anchor = { lat: fix.lat, lon: fix.lon };
        kalmanLat = fix.lat;
        kalmanLon = fix.lon;
        varianceM2 = rawAcc * rawAcc;
        lastTs = now;
        lastAcc = rawAcc;
        return {
          lat: fix.lat,
          lon: fix.lon,
          moved: true,
          stationaryLocked: false,
          suppressCourse: false,
          rejectedSpike: false,
          distanceFromAnchorM: 0,
          accuracy: rawAcc
        };
      }

      if (!force && rawAcc > maxAcceptableAccM && lastAcc <= 45) {
        return {
          lat: anchor.lat,
          lon: anchor.lon,
          moved: false,
          stationaryLocked: true,
          suppressCourse: true,
          rejectedSpike: true,
          distanceFromAnchorM: 0,
          accuracy: lastAcc
        };
      }

      const distM = haversineMeters(anchor.lat, anchor.lon, fix.lat, fix.lon);
      const dtSec = Math.max(0.25, Math.min(30, (now - lastTs) / 1000));
      const estSpeedMps = speedMps !== null ? speedMps : (distM / dtSec);

      const accuracySignificantlyImproved = rawAcc <= 28 && lastAcc > rawAcc * 1.45;
      const lowSpeed = speedMps !== null ? (speedMps < minSpeedMps) : (estSpeedMps < minSpeedMps);
      const noisyHighAcc = rawAcc > highAccGateM && distM < Math.max(minMoveM, rawAcc * 0.55);
      const withinDeadband = distM < minMoveM;

      if (!force && !accuracySignificantlyImproved && lowSpeed && (withinDeadband || noisyHighAcc)) {
        lastTs = now;
        return {
          lat: anchor.lat,
          lon: anchor.lon,
          moved: false,
          stationaryLocked: true,
          suppressCourse: true,
          rejectedSpike: false,
          distanceFromAnchorM: distM,
          accuracy: lastAcc
        };
      }

      // Movimento confirmado ou jump/force: passo de Kalman 2D suavizando ruído
      let outLat = fix.lat;
      let outLon = fix.lon;
      if (!force && distM < 85) {
        const qPerSec = (speedMps !== null && speedMps >= 2.0) ? 5.0 : 1.8;
        varianceM2 = varianceM2 + qPerSec * dtSec;
        const measVar = Math.max(9, Math.min(2500, rawAcc * rawAcc));
        const gain = varianceM2 / (varianceM2 + measVar);
        kalmanLat = kalmanLat + gain * (fix.lat - kalmanLat);
        kalmanLon = kalmanLon + gain * (fix.lon - kalmanLon);
        varianceM2 = (1 - gain) * varianceM2;
        outLat = kalmanLat;
        outLon = kalmanLon;
      } else {
        kalmanLat = fix.lat;
        kalmanLon = fix.lon;
        varianceM2 = rawAcc * rawAcc;
      }

      const cosLat = Math.max(0.2, Math.cos((outLat * Math.PI) / 180));
      const kalmanMovedM = Math.hypot((outLat - anchor.lat) * DEG_LAT_METERS, (outLon - anchor.lon) * DEG_LAT_METERS * cosLat);
      anchor = { lat: outLat, lon: outLon };
      lastTs = now;
      lastAcc = rawAcc;

      return {
        lat: outLat,
        lon: outLon,
        moved: true,
        stationaryLocked: false,
        suppressCourse: !force && kalmanMovedM < minMoveM && (speedMps === null || speedMps < minSpeedMps),
        rejectedSpike: false,
        distanceFromAnchorM: kalmanMovedM,
        accuracy: rawAcc
      };
    }

    return {
      processFix,
      reset,
      getAnchor: function () { return anchor ? { lat: anchor.lat, lon: anchor.lon } : null; }
    };
  }

  const api = {
    createStationaryKalmanFilter,
    haversineMeters
  };

  global.AzGpsFilter = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
