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
    const maxAcceptableAccM = Number.isFinite(Number(cfg.maxAcceptableAccM)) ? Number(cfg.maxAcceptableAccM) : 55.0;
    const walkNoiseCapM = Number.isFinite(Number(cfg.walkNoiseCapM)) ? Number(cfg.walkNoiseCapM) : 10.5;
    const walkNoiseRatio = Number.isFinite(Number(cfg.walkNoiseRatio)) ? Number(cfg.walkNoiseRatio) : 0.42;
    const noisyHighAccRatio = Number.isFinite(Number(cfg.noisyHighAccRatio)) ? Number(cfg.noisyHighAccRatio) : 0.55;

    const alleyAccRejectM = Number.isFinite(Number(cfg.alleyAccRejectM)) ? Number(cfg.alleyAccRejectM) : 35.0;
    const alleyJumpMaxMps = Number.isFinite(Number(cfg.alleyJumpMaxMps)) ? Number(cfg.alleyJumpMaxMps) : 14.0;
    let anchor = null;
    let provisionalAnchor = false;
    let kalmanLat = null;
    let kalmanLon = null;
    let velLat = 0;
    let velLon = 0;
    let varianceM2 = 100;
    let lastTs = 0;
    let lastAcc = 999;
    let lastForwardVec = null;
    let reversalConfirmCount = 0;

    function reset() {
      anchor = null;
      provisionalAnchor = false;
      kalmanLat = null;
      kalmanLon = null;
      velLat = 0;
      velLon = 0;
      varianceM2 = 100;
      lastTs = 0;
      lastAcc = 999;
      lastForwardVec = null;
      reversalConfirmCount = 0;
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
        provisionalAnchor = rawAcc > highAccGateM;
        kalmanLat = fix.lat;
        kalmanLon = fix.lon;
        varianceM2 = Math.max(16, rawAcc * rawAcc);
        lastTs = now;
        lastAcc = rawAcc;
        return {
          lat: fix.lat,
          lon: fix.lon,
          moved: true,
          stationaryLocked: false,
          suppressCourse: false,
          rejectedSpike: false,
          provisionalAnchor: provisionalAnchor,
          distanceFromAnchorM: 0,
          accuracy: rawAcc
        };
      }

      // Becos/vielas: multipath gera leituras com accuracy ruim e saltos laterais. Ignora accuracy > 35 m
      // quando existe historico recente valido (ultimas leituras <= 35 m em ate 20 s).
      const recentValidHistory = lastAcc <= alleyAccRejectM && (now - lastTs) <= 20000;
      if (!force && rawAcc > alleyAccRejectM && recentValidHistory) {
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

      // Salto multipath: deslocamento fisicamente impossivel para a velocidade reportada, com accuracy medio/ruim.
      // Nao trava deslocamento curto (distM < 25 m passa pela suavizacao normal).
      const reportedMps = speedMps !== null ? speedMps : 0;
      const impliedMps = distM / dtSec;
      if (!force && distM >= 25 && rawAcc > 15 && impliedMps > Math.max(alleyJumpMaxMps, reportedMps * 3 + 4) && dtSec <= 8 && lastAcc <= 45) {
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

      const accuracySignificantlyImproved = (provisionalAnchor && rawAcc <= highAccGateM)
        || (rawAcc <= 28 && lastAcc > rawAcc * 1.45)
        || (lastAcc - rawAcc >= 5 && rawAcc <= 35 && distM >= 4);
      const lowSpeed = speedMps !== null ? (speedMps < minSpeedMps) : (estSpeedMps < minSpeedMps);
      const noisyHighAcc = rawAcc > highAccGateM && distM < Math.max(minMoveM, rawAcc * noisyHighAccRatio);
      const withinDeadband = distM < minMoveM;
      const effSpeedMps = speedMps !== null ? speedMps : estSpeedMps;
      // Filtro anti-oscilacao a pe: suprime zigue-zague dentro da margem de erro GNSS em baixa velocidade
      const walkNoiseFloorM = Math.max(minMoveM, Math.min(walkNoiseCapM, rawAcc * walkNoiseRatio));
      const walkingJitter = !accuracySignificantlyImproved && effSpeedMps < 1.9 && rawAcc >= 14 && distM < walkNoiseFloorM;

      if (!force && !accuracySignificantlyImproved && ((lowSpeed && (withinDeadband || noisyHighAcc)) || walkingJitter)) {
        velLat = 0;
        velLon = 0;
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

      // Protecao contra recuo falso ("andar de re") por ruido GNSS em baixa velocidade
      if (!force && !accuracySignificantlyImproved && effSpeedMps < 2.6 && lastForwardVec && distM < Math.max(12, rawAcc * 0.78)) {
        const cosChk = Math.max(0.2, Math.cos((anchor.lat * Math.PI) / 180));
        const dN = (fix.lat - anchor.lat) * DEG_LAT_METERS;
        const dE = (fix.lon - anchor.lon) * DEG_LAT_METERS * cosChk;
        const mag = Math.hypot(dN, dE);
        if (mag > 0.5) {
          const dot = (dN / mag) * lastForwardVec.n + (dE / mag) * lastForwardVec.e;
          if (dot < -0.55) {
            reversalConfirmCount += 1;
            if (reversalConfirmCount < 2) {
              velLat = 0;
              velLon = 0;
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
          } else {
            reversalConfirmCount = 0;
          }
        }
      } else if (distM >= Math.max(12, rawAcc * 0.78) || force) {
        reversalConfirmCount = 0;
      }

      // Movimento confirmado ou jump: Kalman 2D com convergencia rapida e zero overshoot a pe
      const prevOutLat = kalmanLat;
      const prevOutLon = kalmanLon;
      let outLat = fix.lat;
      let outLon = fix.lon;
      if (!force && distM < 600) {
        const cosPred = Math.max(0.2, Math.cos((kalmanLat * Math.PI) / 180));
        // Extrapolacao de velocidade apenas em viatura (>= 2.4 m/s ~ 8.6 km/h); a pe evita zigue-zague/overshoot
        if (dtSec <= 5 && distM < 85 && effSpeedMps >= 2.4 && (velLat !== 0 || velLon !== 0)) {
          kalmanLat = kalmanLat + velLat * dtSec;
          kalmanLon = kalmanLon + velLon * dtSec;
        }
        const moveStepM = Math.max(distM, effSpeedMps * dtSec);
        const qPerSec = effSpeedMps >= 2.4
          ? Math.max(20.0, (moveStepM * moveStepM * 0.9) / dtSec)
          : (effSpeedMps >= 0.8 ? Math.max(8.0, (moveStepM * moveStepM * 0.55) / dtSec) : 3.2);
        varianceM2 = varianceM2 + qPerSec * dtSec;
        const measVar = Math.max(6, Math.min(2500, rawAcc * rawAcc));
        let gain = varianceM2 / (varianceM2 + measVar);
        if (distM >= 85) {
          gain = Math.max(gain, 0.94);
        } else if (effSpeedMps >= 6.0 && rawAcc <= 28) {
          gain = Math.max(gain, 0.85);
        } else if (effSpeedMps >= 2.4 && rawAcc <= 35) {
          gain = Math.max(gain, 0.72);
        } else if (distM >= minMoveM && rawAcc <= 16) {
          gain = Math.max(gain, 0.58);
        } else if (distM >= minMoveM && rawAcc <= 30) {
          gain = Math.max(gain, 0.44);
        }
        kalmanLat = kalmanLat + gain * (fix.lat - kalmanLat);
        kalmanLon = kalmanLon + gain * (fix.lon - kalmanLon);
        varianceM2 = (1 - gain) * varianceM2;
        outLat = kalmanLat;
        outLon = kalmanLon;
        if (distM >= 85 || effSpeedMps < 2.2) {
          velLat = 0;
          velLon = 0;
        } else if (dtSec >= 0.25 && dtSec <= 8) {
          const instVelLat = (outLat - prevOutLat) / dtSec;
          const instVelLon = (outLon - prevOutLon) / dtSec;
          let nextVelLat = velLat * 0.35 + instVelLat * 0.65;
          let nextVelLon = velLon * 0.35 + instVelLon * 0.65;
          const speedCapMps = Math.min(45, Math.max(2.0, effSpeedMps * 1.25));
          const vMagMps = Math.hypot(nextVelLat * DEG_LAT_METERS, nextVelLon * DEG_LAT_METERS * cosPred);
          if (vMagMps > speedCapMps && vMagMps > 0.01) {
            const scale = speedCapMps / vMagMps;
            nextVelLat *= scale;
            nextVelLon *= scale;
          }
          velLat = nextVelLat;
          velLon = nextVelLon;
        }
      } else {
        kalmanLat = fix.lat;
        kalmanLon = fix.lon;
        velLat = 0;
        velLon = 0;
        varianceM2 = rawAcc * rawAcc;
      }

      const cosLat = Math.max(0.2, Math.cos((outLat * Math.PI) / 180));
      const stepN = (outLat - anchor.lat) * DEG_LAT_METERS;
      const stepE = (outLon - anchor.lon) * DEG_LAT_METERS * cosLat;
      const kalmanMovedM = Math.hypot(stepN, stepE);
      if (kalmanMovedM >= Math.max(3.5, minMoveM * 0.7)) {
        lastForwardVec = { n: stepN / kalmanMovedM, e: stepE / kalmanMovedM };
        reversalConfirmCount = 0;
      }
      anchor = { lat: outLat, lon: outLon };
      if (rawAcc <= highAccGateM) provisionalAnchor = false;
      lastTs = now;
      lastAcc = rawAcc;

      return {
        lat: outLat,
        lon: outLon,
        moved: true,
        stationaryLocked: false,
        suppressCourse: !force && kalmanMovedM < minMoveM && (speedMps === null || speedMps < minSpeedMps),
        rejectedSpike: false,
        provisionalAnchor: provisionalAnchor,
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
