/* AZIMUTE / NEXOS v3.0 — js/modules/dji-m3e-ingest.js
 * Receptor real para imagens e streams do DJI Mavic 3 Enterprise / Mavic 3 Thermal (DJI Pilot 2):
 *  - Parser binário EXIF GPS (TIFF IFD) + Metadados XMP drone-dji:* (Drone GPS, Altitude, Gimbal Yaw/Pitch, Laser Rangefinder LRF)
 *  - Receptor de Stream ao vivo (WebRTC WHEP, HLS .m3u8 / Video, HTTP Snapshot/MJPEG) + Telemetria WebSocket (DJI Cloud API / Nexos)
 *  - Plotagem direta no MapLibre (posição Drone + cone visual + ponto LRF Laser + envio ao K9 / Outbox Nexos)
 */
(function (global) {
  "use strict";

  const M3E_SRC_ID = "az-dji-m3e-src";
  const M3E_LINE_LAYER = "az-dji-m3e-lrf-line";
  const M3E_FOV_LAYER = "az-dji-m3e-fov-fill";
  const M3E_DRONE_LAYER = "az-dji-m3e-drone-pt";
  const M3E_LRF_LAYER = "az-dji-m3e-lrf-pt";
  const M3E_LBL_LAYER = "az-dji-m3e-labels";

  let activePc = null;
  let activeWs = null;
  let snapshotTimer = null;
  let currentMode = "whep";
  let lastGeoState = null;

  /* -------------------- Parser Binário JPEG APP1 (EXIF GPS + DJI XMP) -------------------- */
  function readAscii(view, offset, len) {
    let s = "";
    const max = Math.min(view.byteLength, offset + len);
    for (let i = offset; i < max; i++) {
      const ch = view.getUint8(i);
      if (ch === 0) break;
      s += String.fromCharCode(ch);
    }
    return s;
  }

  function decodeRational(view, offset, littleEndian) {
    if (offset + 8 > view.byteLength) return NaN;
    const num = view.getUint32(offset, littleEndian);
    const den = view.getUint32(offset + 4, littleEndian);
    return den === 0 ? 0 : num / den;
  }

  function parseExifSegment(view, tiffStart) {
    if (tiffStart + 8 > view.byteLength) return null;
    const endianMark = view.getUint16(tiffStart, false);
    const le = endianMark === 0x4949; // "II" vs "MM"
    if (!le && endianMark !== 0x4d4d) return null;
    if (view.getUint16(tiffStart + 2, le) !== 42) return null;
    const ifd0Rel = view.getUint32(tiffStart + 4, le);
    const ifd0 = tiffStart + ifd0Rel;
    if (ifd0 + 2 > view.byteLength) return null;

    const entries0 = view.getUint16(ifd0, le);
    let gpsIfdRel = null;
    for (let i = 0; i < entries0; i++) {
      const ent = ifd0 + 2 + i * 12;
      if (ent + 12 > view.byteLength) break;
      const tag = view.getUint16(ent, le);
      if (tag === 0x8825) {
        gpsIfdRel = view.getUint32(ent + 8, le);
        break;
      }
    }
    if (gpsIfdRel === null) return null;

    const gpsIfd = tiffStart + gpsIfdRel;
    if (gpsIfd + 2 > view.byteLength) return null;
    const gpsEntries = view.getUint16(gpsIfd, le);

    let latRef = "N", lngRef = "E", altRef = 0;
    let latDms = null, lngDms = null, altVal = null, imgDir = null;

    for (let i = 0; i < gpsEntries; i++) {
      const ent = gpsIfd + 2 + i * 12;
      if (ent + 12 > view.byteLength) break;
      const tag = view.getUint16(ent, le);
      const count = view.getUint32(ent + 4, le);
      const valOff = tiffStart + view.getUint32(ent + 8, le);

      if (tag === 1) {
        latRef = String.fromCharCode(view.getUint8(ent + 8)) || "N";
      } else if (tag === 2 && count >= 3) {
        latDms = [
          decodeRational(view, valOff, le),
          decodeRational(view, valOff + 8, le),
          decodeRational(view, valOff + 16, le)
        ];
      } else if (tag === 3) {
        lngRef = String.fromCharCode(view.getUint8(ent + 8)) || "E";
      } else if (tag === 4 && count >= 3) {
        lngDms = [
          decodeRational(view, valOff, le),
          decodeRational(view, valOff + 8, le),
          decodeRational(view, valOff + 16, le)
        ];
      } else if (tag === 5) {
        altRef = view.getUint8(ent + 8);
      } else if (tag === 6 && count >= 1) {
        altVal = decodeRational(view, valOff, le);
        if (altRef === 1 && Number.isFinite(altVal)) altVal = -altVal;
      } else if (tag === 17 && count >= 1) {
        imgDir = decodeRational(view, valOff, le);
      }
    }

    const toDec = (dms, ref) => {
      if (!dms || dms.some((n) => !Number.isFinite(n))) return null;
      let val = dms[0] + dms[1] / 60 + dms[2] / 3600;
      if (ref === "S" || ref === "W") val = -Math.abs(val);
      return Number.isFinite(val) ? val : null;
    };

    const lat = toDec(latDms, latRef);
    const lng = toDec(lngDms, lngRef);
    return {
      lat: lat,
      lng: lng,
      absAltM: Number.isFinite(altVal) ? altVal : null,
      imgDirectionDeg: Number.isFinite(imgDir) ? imgDir : null
    };
  }

  function extractDjiXmpFields(xmlText) {
    if (!xmlText || typeof xmlText !== "string") return null;
    const readTagOrAttr = (name) => {
      const attrRe = new RegExp(`drone-dji:${name}=["']([^"']+)["']`, "i");
      const m1 = xmlText.match(attrRe);
      if (m1) return m1[1].trim();
      const elRe = new RegExp(`<drone-dji:${name}>([^<]+)</drone-dji:${name}>`, "i");
      const m2 = xmlText.match(elRe);
      return m2 ? m2[1].trim() : null;
    };
    const num = (v) => {
      if (v === null || v === undefined || v === "") return null;
      const n = Number(String(v).replace(",", "."));
      return Number.isFinite(n) ? n : null;
    };

    const gLat = num(readTagOrAttr("GpsLatitude") ?? readTagOrAttr("GPSLatitude"));
    const gLng = num(readTagOrAttr("GpsLongitude") ?? readTagOrAttr("GPSLongitude"));
    const absAlt = num(readTagOrAttr("AbsoluteAltitude"));
    const relAlt = num(readTagOrAttr("RelativeAltitude"));
    const gimbalYaw = num(readTagOrAttr("GimbalYawDegree"));
    const gimbalPitch = num(readTagOrAttr("GimbalPitchDegree"));
    const gimbalRoll = num(readTagOrAttr("GimbalRollDegree"));
    const flightYaw = num(readTagOrAttr("FlightYawDegree"));
    const lrfLat = num(readTagOrAttr("LRFTargetLat"));
    const lrfLng = num(readTagOrAttr("LRFTargetLon") ?? readTagOrAttr("LRFTargetLng"));
    const lrfDist = num(readTagOrAttr("LRFTargetDistance"));
    const lrfAlt = num(readTagOrAttr("LRFTargetAbsAlt"));
    const imageSource = readTagOrAttr("ImageSource") || null;

    let model = null;
    const modM = xmlText.match(/tiff:Model=["']([^"']+)["']|<tiff:Model>([^<]+)<\/tiff:Model>/i);
    if (modM) model = (modM[1] || modM[2] || "").trim();

    if (
      gLat === null && gLng === null && absAlt === null && relAlt === null &&
      gimbalYaw === null && lrfLat === null && !imageSource && !model
    ) {
      return null;
    }

    return {
      model: model,
      imageSource: imageSource,
      lat: gLat,
      lng: gLng,
      absAltM: absAlt,
      relAltM: relAlt,
      gimbalYawDeg: gimbalYaw,
      gimbalPitchDeg: gimbalPitch,
      gimbalRollDeg: gimbalRoll,
      flightYawDeg: flightYaw,
      lrfTarget: (lrfLat !== null && lrfLng !== null) ? {
        lat: lrfLat,
        lng: lrfLng,
        absAltM: lrfAlt,
        distanceM: lrfDist
      } : null
    };
  }

  function parseDjiJpegMetadata(buffer, filename) {
    const view = buffer instanceof DataView
      ? buffer
      : new DataView(buffer instanceof Uint8Array ? buffer.buffer : buffer, buffer instanceof Uint8Array ? buffer.byteOffset : 0, buffer.byteLength);
    if (view.byteLength < 4 || view.getUint16(0, false) !== 0xffd8) {
      return { validJpeg: false, filename: filename || "" };
    }

    let exifData = null;
    let xmpData = null;
    let offset = 2;
    const decoder = typeof TextDecoder !== "undefined" ? new TextDecoder("utf-8", { fatal: false }) : null;

    while (offset + 4 <= view.byteLength) {
      if (view.getUint8(offset) !== 0xff) break;
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffda || marker === 0xffd9) break; // SOS / EOI
      if (marker >= 0xffd0 && marker <= 0xffd7) continue;
      if (offset + 2 > view.byteLength) break;
      const segLen = view.getUint16(offset, false);
      if (segLen < 2 || offset + segLen > view.byteLength) break;

      if (marker === 0xffe1) {
        const payloadStart = offset + 2;
        const payloadLen = segLen - 2;
        const head6 = readAscii(view, payloadStart, 6);
        if (head6 === "Exif" && payloadLen > 6 && !exifData) {
          exifData = parseExifSegment(view, payloadStart + 6);
        } else if (payloadLen > 12) {
          const slice = new Uint8Array(view.buffer, view.byteOffset + payloadStart, payloadLen);
          const txt = decoder ? decoder.decode(slice) : String.fromCharCode.apply(null, Array.from(slice.slice(0, 8192)));
          if (txt.includes("drone-dji:") || txt.includes("adobe.com/xap")) {
            const parsedXmp = extractDjiXmpFields(txt);
            if (parsedXmp) xmpData = Object.assign(xmpData || {}, parsedXmp);
          }
        }
      }
      offset += segLen;
    }

    const fName = String(filename || "");
    const upperName = fName.toUpperCase();
    const cameraType = (xmpData && xmpData.imageSource)
      || (upperName.includes("_T.") || upperName.includes("THERM") || upperName.includes("IR_") ? "InfraredCamera"
      : upperName.includes("_Z.") ? "ZoomCamera"
      : "WideCamera");

    const lat = xmpData && Number.isFinite(xmpData.lat) ? xmpData.lat : (exifData ? exifData.lat : null);
    const lng = xmpData && Number.isFinite(xmpData.lng) ? xmpData.lng : (exifData ? exifData.lng : null);
    const absAltM = xmpData && Number.isFinite(xmpData.absAltM) ? xmpData.absAltM : (exifData ? exifData.absAltM : null);
    const gimbalYawDeg = xmpData && Number.isFinite(xmpData.gimbalYawDeg)
      ? xmpData.gimbalYawDeg
      : (exifData && Number.isFinite(exifData.imgDirectionDeg) ? exifData.imgDirectionDeg : 0);

    return {
      validJpeg: true,
      filename: fName,
      model: (xmpData && xmpData.model) || "DJI Mavic 3 Enterprise",
      cameraType: cameraType,
      isThermal: /infrared|therm|\b_T\./i.test(cameraType + " " + fName),
      lat: lat,
      lng: lng,
      absAltM: absAltM,
      relAltM: xmpData ? xmpData.relAltM : null,
      gimbalYawDeg: gimbalYawDeg,
      gimbalPitchDeg: xmpData && Number.isFinite(xmpData.gimbalPitchDeg) ? xmpData.gimbalPitchDeg : -45,
      flightYawDeg: xmpData && Number.isFinite(xmpData.flightYawDeg) ? xmpData.flightYawDeg : gimbalYawDeg,
      lrfTarget: xmpData ? xmpData.lrfTarget : null,
      hasGeo: Number.isFinite(lat) && Number.isFinite(lng)
    };
  }

  /* -------------------- Plotagem Tática no MapLibre -------------------- */
  function projectDestPoint(lat, lng, bearingDeg, distMeters) {
    if (global.AzContracts && typeof global.AzContracts.projectPoint === "function") {
      return global.AzContracts.projectPoint(lat, lng, bearingDeg, distMeters);
    }
    const R = 6371000;
    const br = (bearingDeg * Math.PI) / 180;
    const p1 = (lat * Math.PI) / 180;
    const l1 = (lng * Math.PI) / 180;
    const d = distMeters / R;
    const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(br));
    const l2 = l1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
    return [(l2 * 180) / Math.PI, (p2 * 180) / Math.PI];
  }

  function buildM3eGeoJson(state) {
    const features = [];
    if (!state || !Number.isFinite(state.lat) || !Number.isFinite(state.lng)) {
      return { type: "FeatureCollection", features: features };
    }
    const yaw = Number(state.gimbalYawDeg) || 0;
    const rangeM = Math.max(40, Math.min(350, (Number(state.relAltM) || 60) * 2.2));
    const leftPt = projectDestPoint(state.lat, state.lng, yaw - 28, rangeM);
    const rightPt = projectDestPoint(state.lat, state.lng, yaw + 28, rangeM);

    features.push({
      type: "Feature",
      geometry: { type: "Polygon", coordinates: [[[state.lng, state.lat], leftPt, rightPt, [state.lng, state.lat]]] },
      properties: { kind: "fov" }
    });

    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [state.lng, state.lat] },
      properties: {
        kind: "drone",
        label: (state.isThermal ? "M3T TÉRMICA" : "DJI M3E") + (state.relAltM ? ` • ${Math.round(state.relAltM)}m` : ""),
        lat: state.lat,
        lng: state.lng
      }
    });

    if (state.lrfTarget && Number.isFinite(state.lrfTarget.lat) && Number.isFinite(state.lrfTarget.lng)) {
      const t = state.lrfTarget;
      features.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: [[state.lng, state.lat], [t.lng, t.lat]] },
        properties: { kind: "lrf_line" }
      });
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [t.lng, t.lat] },
        properties: {
          kind: "lrf_target",
          label: `ALVO LRF${t.distanceM ? ` (${Math.round(t.distanceM)}m)` : ""}`,
          lat: t.lat,
          lng: t.lng
        }
      });
    }
    return { type: "FeatureCollection", features: features };
  }

  function ensureM3eLayersOnMap(m) {
    if (!m || typeof m.getStyle !== "function") return false;
    try {
      const st = m.getStyle();
      if (!st || !Array.isArray(st.layers) || !st.layers.length) return false;
      const gj = buildM3eGeoJson(lastGeoState);
      if (m.getSource(M3E_SRC_ID)) {
        m.getSource(M3E_SRC_ID).setData(gj);
      } else {
        m.addSource(M3E_SRC_ID, { type: "geojson", data: gj });
        m.addLayer({
          id: M3E_FOV_LAYER,
          type: "fill",
          source: M3E_SRC_ID,
          filter: ["==", ["get", "kind"], "fov"],
          paint: { "fill-color": "#38BDF8", "fill-opacity": 0.18 }
        });
        m.addLayer({
          id: M3E_LINE_LAYER,
          type: "line",
          source: M3E_SRC_ID,
          filter: ["==", ["get", "kind"], "lrf_line"],
          paint: { "line-color": "#F59E0B", "line-width": 2.6, "line-dasharray": [2, 2] }
        });
        m.addLayer({
          id: M3E_DRONE_LAYER,
          type: "circle",
          source: M3E_SRC_ID,
          filter: ["==", ["get", "kind"], "drone"],
          paint: {
            "circle-radius": 8,
            "circle-color": "#38BDF8",
            "circle-stroke-color": "#010101",
            "circle-stroke-width": 2.4
          }
        });
        m.addLayer({
          id: M3E_LRF_LAYER,
          type: "circle",
          source: M3E_SRC_ID,
          filter: ["==", ["get", "kind"], "lrf_target"],
          paint: {
            "circle-radius": 8,
            "circle-color": "#F59E0B",
            "circle-stroke-color": "#010101",
            "circle-stroke-width": 2.4
          }
        });
        m.addLayer({
          id: M3E_LBL_LAYER,
          type: "symbol",
          source: M3E_SRC_ID,
          filter: ["has", "label"],
          layout: {
            "text-field": ["get", "label"],
            "text-size": 11,
            "text-offset": [0, 1.35],
            "text-anchor": "top",
            "text-allow-overlap": true
          },
          paint: {
            "text-color": "#F8FAFC",
            "text-halo-color": "#010101",
            "text-halo-width": 2.2
          }
        });

        if (!m._azM3eBound) {
          m._azM3eBound = true;
          [M3E_DRONE_LAYER, M3E_LRF_LAYER].forEach((lid) => {
            m.on("click", lid, (e) => {
              const f = e.features && e.features[0];
              if (!f) return;
              const props = f.properties || {};
              const [lng, lat] = f.geometry.coordinates;
              const safeLbl = String(props.label || "DJI M3E").replace(/'/g, "");
              const html = `<div class="az-geo-popup-card"><strong>${safeLbl}</strong>
                <div style="font-size:12px;color:#9CA3AF;margin-top:2px;">${lat.toFixed(6)}, ${lng.toFixed(6)}</div>
                <div class="az-geo-popup-actions">
                  <button type="button" onclick="window.azimuteSetBloodhoundTarget && window.azimuteSetBloodhoundTarget('${safeLbl}', ${lat}, ${lng}, 'point', 'm3e_${Date.now()}')">TRAVAR K9</button>
                  <button type="button" class="primary-route" onclick="window.azimuteGeoRouteTo && window.azimuteGeoRouteTo(${lat}, ${lng}, '${safeLbl}', false)">ROTA</button>
                </div></div>`;
              new global.maplibregl.Popup({ offset: 14 }).setLngLat([lng, lat]).setHTML(html).addTo(m);
            });
          });
        }
      }
      return true;
    } catch (_) {
      return false;
    }
  }

  let isPublishingTelemetry = false;

  function plotTelemetryOnMap(state, flyToPoint, fromBus) {
    if (!state || !Number.isFinite(state.lat) || !Number.isFinite(state.lng)) return false;
    lastGeoState = state;
    if (!fromBus && global.AzNexosBridge && global.AzNexosBridge.drone) {
      isPublishingTelemetry = true;
      try {
        global.AzNexosBridge.drone.pushTelemetry(state);
      } finally {
        isPublishingTelemetry = false;
      }
    }
    const m = global.azGeoMap;
    if (m) {
      ensureM3eLayersOnMap(m);
      if (flyToPoint && typeof m.easeTo === "function") {
        const target = state.lrfTarget ? [state.lrfTarget.lng, state.lrfTarget.lat] : [state.lng, state.lat];
        m.easeTo({ center: target, zoom: Math.max(m.getZoom(), 16.5), duration: 500 });
      }
    }
    updateUiReadout(state);
    return true;
  }

  function clearMapLayers() {
    lastGeoState = null;
    const m = global.azGeoMap;
    if (m && m.getSource && m.getSource(M3E_SRC_ID)) {
      try { m.getSource(M3E_SRC_ID).setData({ type: "FeatureCollection", features: [] }); } catch (_) {}
    }
    updateUiReadout(null);
  }

  let activeHls = null;
  let customEls = {};

  function resolveStreamEls(targetEls) {
    const t = targetEls || customEls || {};
    return {
      videoEl: t.videoEl || document.getElementById("djiM3eLiveVideo"),
      imgEl: t.imgEl || document.getElementById("djiM3eLiveImg"),
      statusEl: t.statusEl || document.getElementById("djiM3eStreamStatusBadge")
    };
  }

  /* -------------------- Receptor de Stream Ao Vivo (WHEP / HLS / Snapshot / WS) -------------------- */
  function stopStream(targetEls) {
    if (activePc) {
      try { activePc.close(); } catch (_) {}
      activePc = null;
    }
    if (activeWs) {
      try { activeWs.close(); } catch (_) {}
      activeWs = null;
    }
    if (activeHls) {
      try { activeHls.destroy(); } catch (_) {}
      activeHls = null;
    }
    if (snapshotTimer) {
      clearInterval(snapshotTimer);
      snapshotTimer = null;
    }
    const { videoEl: vid, imgEl: img } = resolveStreamEls(targetEls);
    if (vid) {
      try { vid.pause(); } catch (_) {}
      vid.srcObject = null;
      vid.removeAttribute("src");
      vid.style.display = "none";
    }
    if (img) {
      img.removeAttribute("src");
      img.style.display = "none";
    }
    customEls = {};
    setStreamStatus("DESCONECTADO", "#9CA3AF", targetEls);
  }

  function setStreamStatus(label, colorHex, targetEls) {
    const { statusEl: el } = resolveStreamEls(targetEls);
    if (el) {
      el.textContent = label;
      if (colorHex) el.style.color = colorHex;
    }
  }

  async function connectStream(url, mode, targetEls) {
    stopStream(targetEls);
    customEls = targetEls || {};
    const cleanUrl = String(url || "").trim();
    const proto = mode || currentMode || "whep";
    if (!cleanUrl) {
      setStreamStatus("INFORME URL DO STREAM", "#F87171", targetEls);
      return false;
    }
    const { videoEl: vid, imgEl: img } = resolveStreamEls(targetEls);

    if (proto === "ws") {
      try {
        setStreamStatus("CONECTANDO WS...", "#FBBF24", targetEls);
        activeWs = new WebSocket(cleanUrl);
        activeWs.onopen = () => setStreamStatus("TELEMETRIA WS ATIVA", "#4ADE80", targetEls);
        activeWs.onerror = () => setStreamStatus("ERRO WS", "#F87171", targetEls);
        activeWs.onmessage = (ev) => {
          try {
            const msg = JSON.parse(ev.data);
            const payload = msg.data || msg.telemetry || msg;
            plotTelemetryOnMap(payload, false);
            if (payload.frameDataUrl && global.AzNexosBridge?.drone) {
              global.AzNexosBridge.drone.pushMediaFrame({ dataUrl: payload.frameDataUrl, telemetry: payload, filename: payload.filename || "ws-frame.jpg" });
            }
          } catch (_) {}
        };
        return true;
      } catch (err) {
        setStreamStatus("FALHA WS", "#F87171", targetEls);
        return false;
      }
    }

    if (proto === "snapshot") {
      if (img) {
        img.style.display = "block";
        const loadFrame = () => {
          const sep = cleanUrl.includes("?") ? "&" : "?";
          img.src = cleanUrl + sep + "_t=" + Date.now();
        };
        img.onload = () => setStreamStatus("SNAPSHOT ATIVO", "#4ADE80", targetEls);
        img.onerror = () => setStreamStatus("AGUARDANDO SNAPSHOT...", "#FBBF24", targetEls);
        loadFrame();
        snapshotTimer = setInterval(loadFrame, 1000);
        return true;
      }
      return false;
    }

    if (proto === "hls") {
      if (!vid) return false;
      vid.style.display = "block";
      if (typeof global.Hls !== "undefined" && global.Hls.isSupported()) {
        activeHls = new global.Hls({ lowLatencyMode: true });
        activeHls.loadSource(cleanUrl);
        activeHls.attachMedia(vid);
        activeHls.on(global.Hls.Events.MANIFEST_PARSED, () => { vid.play().catch(() => {}); setStreamStatus("HLS ATIVO", "#4ADE80", targetEls); });
      } else {
        vid.src = cleanUrl;
        vid.play().then(() => setStreamStatus("VÍDEO/HLS ATIVO", "#4ADE80", targetEls)).catch(() => setStreamStatus("TOQUE NO PLAYER", "#FBBF24", targetEls));
      }
      return true;
    }

    // Padrão WebRTC WHEP (MediaMTX / Ant Media / SRS com stream RTMP/RTSP vindo do DJI Pilot 2)
    if (!vid || typeof RTCPeerConnection === "undefined") {
      setStreamStatus("WEBRTC INDISPONÍVEL", "#F87171", targetEls);
      return false;
    }
    try {
      setStreamStatus("NEGOCIANDO WHEP...", "#FBBF24", targetEls);
      vid.style.display = "block";
      const iceServers = (global.AzTransport && typeof global.AzTransport.getIceServers === "function")
        ? global.AzTransport.getIceServers()
        : [];
      activePc = new RTCPeerConnection({ iceServers: iceServers });
      activePc.addTransceiver("video", { direction: "recvonly" });
      activePc.addTransceiver("audio", { direction: "recvonly" });
      activePc.ontrack = (ev) => {
        if (ev.streams && ev.streams[0]) {
          vid.srcObject = ev.streams[0];
          vid.play().catch(() => {});
          setStreamStatus("WEBRTC LIVE", "#4ADE80", targetEls);
        }
      };
      const offer = await activePc.createOffer();
      await activePc.setLocalDescription(offer);
      const res = await fetch(cleanUrl, {
        method: "POST",
        headers: { "Content-Type": "application/sdp" },
        body: offer.sdp
      });
      if (!res.ok) throw new Error("WHEP HTTP " + res.status);
      const ansSdp = await res.text();
      await activePc.setRemoteDescription({ type: "answer", sdp: ansSdp });
      return true;
    } catch (err) {
      setStreamStatus("ERRO WHEP (VER URL/CORS)", "#F87171", targetEls);
      return false;
    }
  }

  function captureStreamFrame(targetEls) {
    const { videoEl: vid, imgEl: img } = resolveStreamEls(targetEls);
    const cv = document.createElement("canvas");
    let dataUrl = null;
    try {
      if (vid && vid.style.display !== "none" && vid.videoWidth > 0) {
        cv.width = vid.videoWidth;
        cv.height = vid.videoHeight;
        cv.getContext("2d").drawImage(vid, 0, 0);
        dataUrl = cv.toDataURL("image/jpeg", 0.85);
      } else if (img && img.style.display !== "none" && img.naturalWidth > 0) {
        cv.width = img.naturalWidth;
        cv.height = img.naturalHeight;
        cv.getContext("2d").drawImage(img, 0, 0);
        dataUrl = cv.toDataURL("image/jpeg", 0.85);
      }
    } catch (_) {}

    const baseTel = lastGeoState || (global.AzNexosBridge?.drone?.getLastTelemetry()) || (global.azimuteCurrentGps ? {
      lat: global.azimuteCurrentGps.lat,
      lng: global.azimuteCurrentGps.lng,
      relAltM: null,
      gimbalYawDeg: 0
    } : null);

    const frame = global.AzNexosBridge?.drone?.pushMediaFrame({
      filename: "M3E_CAP_" + new Date().toISOString().replace(/[:.]/g, "-") + ".jpg",
      dataUrl: dataUrl,
      telemetry: baseTel,
      cameraType: "LiveStreamCapture"
    });
    if (baseTel) plotTelemetryOnMap(baseTel, false);
    renderMediaFeedUi();
    return frame;
  }

  async function ingestFile(file) {
    if (!file) return null;
    const buf = await file.arrayBuffer();
    const parsed = parseDjiJpegMetadata(buf, file.name);
    let dataUrl = null;
    try {
      const blobUrl = URL.createObjectURL(file);
      dataUrl = blobUrl;
    } catch (_) {}
    if (global.AzNexosBridge?.drone) {
      global.AzNexosBridge.drone.pushMediaFrame({
        filename: file.name,
        dataUrl: dataUrl,
        cameraType: parsed.cameraType,
        isThermal: parsed.isThermal,
        telemetry: parsed.hasGeo ? parsed : null
      });
    }
    if (parsed.hasGeo) {
      plotTelemetryOnMap(parsed, true);
    } else {
      updateUiReadout(parsed);
    }
    renderMediaFeedUi();
    return parsed;
  }

  /* -------------------- Atualização da UI no Card RPAS -------------------- */
  function updateUiReadout(st) {
    const outEl = document.getElementById("djiM3eTelemetryReadout");
    const badgeEl = document.getElementById("rpasDjiM3eHeaderBadge");
    if (badgeEl) {
      badgeEl.textContent = st && st.hasGeo !== false && Number.isFinite(st?.lat)
        ? (st.isThermal ? "M3T TÉRMICA OK" : "M3E FIX OK")
        : "PRONTO M3E";
    }
    if (!outEl) return;
    if (!st) {
      outEl.innerHTML = `<span class="text-gray-400">Nenhuma foto ou telemetria DJI M3E carregada.</span>`;
      return;
    }
    const coordTxt = Number.isFinite(st.lat) ? `${st.lat.toFixed(6)}, ${st.lng.toFixed(6)}` : "Sem coordenadas GPS";
    const altTxt = Number.isFinite(st.relAltM) ? `${st.relAltM.toFixed(1)}m rel` + (Number.isFinite(st.absAltM) ? ` / ${Math.round(st.absAltM)}m abs` : "") : (Number.isFinite(st.absAltM) ? `${Math.round(st.absAltM)}m abs` : "--");
    const lrfTxt = st.lrfTarget ? `${st.lrfTarget.lat.toFixed(6)}, ${st.lrfTarget.lng.toFixed(6)}${st.lrfTarget.distanceM ? ` (${Math.round(st.lrfTarget.distanceM)}m)` : ""}` : "Sem leitura LRF";
    outEl.innerHTML = `
      <div class="grid grid-cols-2 gap-1.5 text-[12px] font-mono">
        <div class="bg-[#0D0D0D] p-2 rounded border border-pmmg-border"><span class="text-gray-400 block text-[12px]">DRONE / CÂMERA</span><strong class="text-white">${String(st.cameraType || "M3E").replace(/</g, "&lt;")}</strong></div>
        <div class="bg-[#0D0D0D] p-2 rounded border border-pmmg-border"><span class="text-gray-400 block text-[12px]">ALTITUDE / GIMBAL</span><strong class="text-pmmg-khaki">${altTxt} • ${Math.round(st.gimbalYawDeg || 0)}°</strong></div>
        <div class="bg-[#0D0D0D] p-2 rounded border border-pmmg-border col-span-2"><span class="text-gray-400 block text-[12px]">GPS DA AERONAVE</span><strong class="text-sky-400">${coordTxt}</strong></div>
        <div class="bg-[#0D0D0D] p-2 rounded border border-pmmg-border col-span-2"><span class="text-gray-400 block text-[12px]">ALVO LASER (LRF)</span><strong class="text-amber-400">${lrfTxt}</strong></div>
      </div>`;
  }

  function renderMediaFeedUi() {
    const feedEl = document.getElementById("djiM3eMediaFeed");
    if (!feedEl || !global.AzNexosBridge?.drone) return;
    const items = global.AzNexosBridge.drone.getMediaFeed();
    if (!items.length) {
      feedEl.innerHTML = "";
      return;
    }
    feedEl.innerHTML = items.slice(0, 6).map((it, idx) => {
      const geo = it.telemetry && Number.isFinite(it.telemetry.lat)
        ? `${it.telemetry.lat.toFixed(5)}, ${it.telemetry.lng.toFixed(5)}`
        : "Sem GPS";
      return `<div class="flex items-center justify-between gap-2 bg-[#0D0D0D] p-2 rounded-lg border border-pmmg-border text-[12px]">
        <div class="flex items-center gap-2 min-w-0">
          ${it.dataUrl ? `<img src="${it.dataUrl}" alt="" class="w-10 h-10 object-cover rounded border border-[#C5A869]/40 shrink-0" />` : ""}
          <div class="min-w-0">
            <strong class="text-white block truncate">${String(it.filename || "Quadro M3E").replace(/</g, "&lt;")}</strong>
            <span class="text-[12px] font-mono text-gray-400">${String(it.cameraType || "M3E")} • ${geo}</span>
          </div>
        </div>
        ${it.telemetry ? `<button type="button" data-m3e-focus="${idx}" class="px-2 py-1 rounded bg-[#161616] border border-[#C5A869] text-[#C5A869] font-bold text-[12px] shrink-0">MAPA</button>` : ""}
      </div>`;
    }).join("");

    feedEl.querySelectorAll("[data-m3e-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.getAttribute("data-m3e-focus"), 10);
        const item = items[idx];
        if (item && item.telemetry) {
          if (typeof global.showView === "function") global.showView("gps");
          setTimeout(() => plotTelemetryOnMap(item.telemetry, true), 180);
        }
      });
    });
  }

  function bindUi() {
    const fileInp = document.getElementById("djiM3eFileInput");
    if (fileInp && !fileInp._azBound) {
      fileInp._azBound = true;
      fileInp.addEventListener("change", async function () {
        const list = Array.from(this.files || []);
        for (const f of list) { await ingestFile(f); }
      });
    }

    const modeSel = document.getElementById("djiM3eStreamMode");
    if (modeSel && !modeSel._azBound) {
      modeSel._azBound = true;
      modeSel.addEventListener("change", () => { currentMode = modeSel.value || "whep"; });
    }

    const connBtn = document.getElementById("djiM3eConnectStreamBtn");
    if (connBtn && !connBtn._azBound) {
      connBtn._azBound = true;
      connBtn.addEventListener("click", () => {
        const u = document.getElementById("djiM3eStreamUrl")?.value || "";
        const m = document.getElementById("djiM3eStreamMode")?.value || currentMode;
        connectStream(u, m);
      });
    }

    const stopBtn = document.getElementById("djiM3eStopStreamBtn");
    if (stopBtn && !stopBtn._azBound) {
      stopBtn._azBound = true;
      stopBtn.addEventListener("click", stopStream);
    }

    const capBtn = document.getElementById("djiM3eCaptureFrameBtn");
    if (capBtn && !capBtn._azBound) {
      capBtn._azBound = true;
      capBtn.addEventListener("click", captureStreamFrame);
    }

    const plotBtn = document.getElementById("djiM3ePlotMapBtn");
    if (plotBtn && !plotBtn._azBound) {
      plotBtn._azBound = true;
      plotBtn.addEventListener("click", () => {
        if (!lastGeoState) return;
        if (typeof global.showView === "function") global.showView("gps");
        setTimeout(() => plotTelemetryOnMap(lastGeoState, true), 180);
      });
    }

    const k9Btn = document.getElementById("djiM3eSendK9Btn");
    if (k9Btn && !k9Btn._azBound) {
      k9Btn._azBound = true;
      k9Btn.addEventListener("click", () => {
        if (!lastGeoState) return;
        const t = lastGeoState.lrfTarget || lastGeoState;
        const lbl = lastGeoState.lrfTarget ? "LRF M3E" : "DRONE M3E";
        if (typeof global.azimuteSetBloodhoundTarget === "function") {
          global.azimuteSetBloodhoundTarget(lbl, t.lat, t.lng, "point", "m3e_k9_" + Date.now());
        }
      });
    }

    const clrBtn = document.getElementById("djiM3eClearMapBtn");
    if (clrBtn && !clrBtn._azBound) {
      clrBtn._azBound = true;
      clrBtn.addEventListener("click", clearMapLayers);
    }
  }

  // Reaplica camada DJI M3E caso o usuário troque de tema no MapLibre
  if (global.AzRuntime && global.AzRuntime.events) {
    global.AzRuntime.events.on("map:core_ready", function (ev) {
      if (ev && ev.map) {
        ev.map.on("style.load", () => { if (lastGeoState) ensureM3eLayersOnMap(ev.map); });
      }
    });
    global.AzRuntime.events.on("drone:telemetry", function (tel) {
      if (isPublishingTelemetry) return;
      plotTelemetryOnMap(tel, false, true);
    });
  }

  global.toggleRpasDjiM3eBox = function (forceOpen = null) {
    const body = document.getElementById("rpasDjiM3eExpandableBody");
    const lbl = document.getElementById("lblRpasDjiM3eToggle");
    const icon = document.getElementById("iconRpasDjiM3eChevron");
    if (!body) return;
    const open = forceOpen !== null ? forceOpen : body.classList.contains("hidden");
    body.classList.toggle("hidden", !open);
    if (lbl) lbl.textContent = open ? "Fechar" : "Abrir";
    if (icon) icon.style.transform = open ? "rotate(180deg)" : "rotate(0deg)";
    if (open) bindUi();
  };

  global.azOpenDjiM3ePanel = function () {
    if (typeof global.showView === "function") global.showView("rpas");
    setTimeout(() => {
      global.toggleRpasDjiM3eBox(true);
      document.getElementById("rpasDjiM3eReceiverCard")?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  };

  global.AzDjiM3e = {
    parseDjiJpegMetadata: parseDjiJpegMetadata,
    ingestFile: ingestFile,
    connectStream: connectStream,
    stopStream: stopStream,
    captureStreamFrame: captureStreamFrame,
    plotTelemetry: plotTelemetryOnMap,
    clearMapLayers: clearMapLayers,
    openPanel: global.azOpenDjiM3ePanel,
    getState: function () { return lastGeoState; }
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(window);
