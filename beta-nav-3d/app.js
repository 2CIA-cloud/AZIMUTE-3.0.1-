(() => {
  const { createDarkVectorStyle, createFallbackRasterStyle } = window.AzimuteMapStyle;
  const { createVehicleElement, updateVehicleMode } = window.AzimuteVehicleIcon;
  const { PRESETS, searchBH, resolvePresetPoint, fetchRoute } = window.AzimuteRouting;

  // Ponto inicial padrão: Rua Perimetral, 930 - Prado, Belo Horizonte
  const DEFAULT_ORIGIN = PRESETS.ORIGIN_PERIMETRAL.coords;

  // Áreas / Batalhões de referência em Belo Horizonte para detecção de limite
  const BH_ZONES = [
    { name: "Prado • 5º BPM", coords: [-43.9634, -19.9278], radiusM: 900 },
    { name: "Calafate • 5º BPM", coords: [-43.9725, -19.9225], radiusM: 900 },
    { name: "Gameleira • 5º BPM", coords: [-43.9915, -19.9340], radiusM: 1200 },
    { name: "Barroca • 5º BPM", coords: [-43.9610, -19.9365], radiusM: 950 },
    { name: "Gutierrez • 5º BPM", coords: [-43.9565, -19.9410], radiusM: 950 },
    { name: "Carlos Prates • 34º BPM", coords: [-43.9640, -19.9140], radiusM: 1100 },
    { name: "Padre Eustáquio • 34º BPM", coords: [-43.9785, -19.9110], radiusM: 1200 },
    { name: "Barro Preto • 1º BPM", coords: [-43.9510, -19.9230], radiusM: 900 },
    { name: "Centro • 1º BPM", coords: [-43.9386, -19.9208], radiusM: 1200 },
    { name: "Lourdes • 1º BPM", coords: [-43.9430, -19.9310], radiusM: 950 },
    { name: "Santa Efigênia • 1º BPM", coords: [-43.9230, -19.9245], radiusM: 1200 }
  ];

  // Estado da aplicação
  const state = {
    map: null,
    styleLoaded: false,
    fallbackApplied: false,
    is3D: true,
    vehicleMarker: null,
    vehicleEl: null,
    originMarker: null,
    destMarker: null,
    currentOrigin: [...DEFAULT_ORIGIN],
    route: null,
    segments: [],
    totalDistance: 0,
    simStatus: "idle", // idle | running | paused
    speedMult: 1,
    traveledM: 0,
    currentSpeedKmh: 0,
    currentBearing: 0,
    currentPos: [...DEFAULT_ORIGIN],
    currentZone: "Prado • 5º BPM",
    lastTimestamp: null,
    rafId: null,
    zoneToastTimer: null,
    statusTimer: null
  };

  // Elementos DOM
  const dom = {
    searchInput: document.getElementById("searchInput"),
    searchBtn: document.getElementById("searchBtn"),
    searchResults: document.getElementById("searchResults"),
    btnRouteA: document.getElementById("btnRouteA"),
    btnRouteB: document.getElementById("btnRouteB"),
    btnToggleView: document.getElementById("btnToggleView"),
    viewModeLabel: document.getElementById("viewModeLabel"),
    maneuverBanner: document.getElementById("maneuverBanner"),
    maneuverIcon: document.getElementById("maneuverIcon"),
    maneuverInstruction: document.getElementById("maneuverInstruction"),
    maneuverStreet: document.getElementById("maneuverStreet"),
    maneuverDist: document.getElementById("maneuverDist"),
    zoneToast: document.getElementById("zoneToast"),
    zoneToastValue: document.getElementById("zoneToastValue"),
    speedValue: document.getElementById("speedValue"),
    regionValue: document.getElementById("regionValue"),
    remainingValue: document.getElementById("remainingValue"),
    btnStart: document.getElementById("btnStart"),
    btnPause: document.getElementById("btnPause"),
    btnStop: document.getElementById("btnStop"),
    multButtons: Array.from(document.querySelectorAll(".btn-mult")),
    statusPill: document.getElementById("statusPill")
  };

  // ================= INICIALIZAÇÃO DO MAPA =================
  function initMap() {
    state.map = new maplibregl.Map({
      container: "map",
      style: createDarkVectorStyle(),
      center: DEFAULT_ORIGIN,
      zoom: 17.2,
      pitch: 60,
      bearing: 0,
      antialias: true,
      maxPitch: 70
    });

    state.map.on("load", () => {
      state.styleLoaded = true;
      ensureRouteLayers();
      initVehicleMarker();
    });

    state.map.on("error", (e) => {
      // Caso o tile vetorial externo falhe por rede, aplica fallback escuro
      if (!state.styleLoaded && !state.fallbackApplied && e && e.error) {
        state.fallbackApplied = true;
        state.map.setStyle(createFallbackRasterStyle());
        state.map.once("style.load", () => {
          state.styleLoaded = true;
          ensureRouteLayers();
          initVehicleMarker();
        });
      }
    });
  }

  function ensureRouteLayers() {
    if (!state.map.getSource("az-route")) {
      state.map.addSource("az-route", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: []
        }
      });
    }

    if (!state.map.getLayer("az-route-casing")) {
      state.map.addLayer({
        id: "az-route-casing",
        type: "line",
        source: "az-route",
        layout: {
          "line-join": "round",
          "line-cap": "round"
        },
        paint: {
          "line-color": "rgba(197, 168, 105, 0.25)",
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 8, 17, 15]
        }
      });
    }

    if (!state.map.getLayer("az-route-line")) {
      state.map.addLayer({
        id: "az-route-line",
        type: "line",
        source: "az-route",
        layout: {
          "line-join": "round",
          "line-cap": "round"
        },
        paint: {
          "line-color": "#C5A869",
          "line-width": ["interpolate", ["linear"], ["zoom"], 12, 4, 17, 7.5],
          "line-opacity": 0.95
        }
      });
    }
  }

  function initVehicleMarker() {
    if (state.vehicleMarker) return;
    state.vehicleEl = createVehicleElement();
    state.vehicleMarker = new maplibregl.Marker({
      element: state.vehicleEl,
      rotationAlignment: "map",
      pitchAlignment: "map"
    })
      .setLngLat(state.currentPos)
      .addTo(state.map);
  }

  // ================= CÁLCULOS GEOGRÁFICOS =================
  function toRad(deg) {
    return (deg * Math.PI) / 180;
  }

  function toDeg(rad) {
    return (rad * 180) / Math.PI;
  }

  function haversineM(a, b) {
    const R = 6371000;
    const dLat = toRad(b[1] - a[1]);
    const dLon = toRad(b[0] - a[0]);
    const lat1 = toRad(a[1]);
    const lat2 = toRad(b[1]);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  function calcBearing(a, b) {
    const lon1 = toRad(a[0]);
    const lon2 = toRad(b[0]);
    const lat1 = toRad(a[1]);
    const lat2 = toRad(b[1]);
    const y = Math.sin(lon2 - lon1) * Math.cos(lat2);
    const x =
      Math.cos(lat1) * Math.sin(lat2) -
      Math.sin(lat1) * Math.cos(lat2) * Math.cos(lon2 - lon1);
    return (toDeg(Math.atan2(y, x)) + 360) % 360;
  }

  function lerpAngle(current, target, factor) {
    let diff = ((target - current + 540) % 360) - 180;
    return (current + diff * factor + 360) % 360;
  }

  function offsetPoint(coords, bearingDeg, distanceM) {
    const R = 6371000;
    const brng = toRad(bearingDeg);
    const lat1 = toRad(coords[1]);
    const lon1 = toRad(coords[0]);
    const dR = distanceM / R;

    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(dR) +
        Math.cos(lat1) * Math.sin(dR) * Math.cos(brng)
    );
    const lon2 =
      lon1 +
      Math.atan2(
        Math.sin(brng) * Math.sin(dR) * Math.cos(lat1),
        Math.cos(dR) - Math.sin(lat1) * Math.sin(lat2)
      );

    return [toDeg(lon2), toDeg(lat2)];
  }

  // ================= CARREGAMENTO E DESENHO DE ROTA =================
  function buildSegments(coords) {
    const segments = [];
    let acc = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      const start = coords[i];
      const end = coords[i + 1];
      const lengthM = haversineM(start, end);
      if (lengthM < 0.2) continue;
      segments.push({
        start,
        end,
        lengthM,
        startDistM: acc,
        endDistM: acc + lengthM,
        bearing: calcBearing(start, end)
      });
      acc += lengthM;
    }
    return { segments, totalDistance: acc };
  }

  function mapStepsToDistance(steps, segments) {
    if (!steps || !steps.length || !segments.length) return [];
    let segCursor = 0;

    return steps.map((step, idx) => {
      if (idx === steps.length - 1) {
        return { ...step, distAtM: state.totalDistance };
      }

      let bestDistM = segments[segCursor].startDistM;
      let minGap = Infinity;
      const limit = Math.min(segments.length, segCursor + 120);

      for (let i = segCursor; i < limit; i++) {
        const gap = haversineM(segments[i].start, step.maneuverLocation);
        if (gap < minGap) {
          minGap = gap;
          bestDistM = segments[i].startDistM;
          segCursor = i;
        }
      }
      return { ...step, distAtM: bestDistM };
    });
  }

  async function loadRoute(originCoords, destCoords, originLabel, destLabel) {
    stopSimulation(true);
    showStatus(`Calculando rota para ${destLabel}...`);

    try {
      const route = await fetchRoute(originCoords, destCoords);
      const { segments, totalDistance } = buildSegments(route.coordinates);

      if (!segments.length) {
        throw new Error("Geometria de rota inválida.");
      }

      state.totalDistance = totalDistance;
      state.segments = segments;
      route.steps = mapStepsToDistance(route.steps, segments);
      state.route = route;
      state.currentOrigin = [...originCoords];
      state.traveledM = 0;
      state.currentPos = [...segments[0].start];
      state.currentBearing = segments[0].bearing;
      state.currentSpeedKmh = 0;

      // Atualiza fita dourada no mapa
      if (state.styleLoaded && state.map.getSource("az-route")) {
        state.map.getSource("az-route").setData({
          type: "Feature",
          geometry: {
            type: "LineString",
            coordinates: route.coordinates
          }
        });
      }

      setEndpointMarkers(originCoords, destCoords);
      updateVehicleAt(state.currentPos, state.currentBearing, 0);
      fitRouteOverview(route.coordinates);

      dom.btnStart.disabled = false;
      dom.btnPause.disabled = true;
      dom.btnStop.disabled = false;
      dom.maneuverBanner.classList.remove("hidden");

      updateHUD(0);
      showStatus(`Rota carregada: ${(totalDistance / 1000).toFixed(2)} km`, 2500);
    } catch (err) {
      showStatus(err.message || "Erro ao calcular rota.", 4000);
    }
  }

  function setEndpointMarkers(originCoords, destCoords) {
    if (state.originMarker) state.originMarker.remove();
    if (state.destMarker) state.destMarker.remove();

    const originDot = document.createElement("div");
    originDot.style.cssText =
      "width:12px;height:12px;border-radius:50%;background:#0D0D0D;border:2.5px solid #C5A869;";

    const destPin = document.createElement("div");
    destPin.style.cssText =
      "width:14px;height:14px;border-radius:50%;background:#C5A869;border:2.5px solid #0D0D0D;box-shadow:0 0 12px rgba(197,168,105,0.8);";

    state.originMarker = new maplibregl.Marker({ element: originDot })
      .setLngLat(originCoords)
      .addTo(state.map);

    state.destMarker = new maplibregl.Marker({ element: destPin })
      .setLngLat(destCoords)
      .addTo(state.map);
  }

  function fitRouteOverview(coords) {
    const bounds = coords.reduce(
      (b, c) => b.extend(c),
      new maplibregl.LngLatBounds(coords[0], coords[0])
    );
    state.map.fitBounds(bounds, {
      padding: { top: 150, bottom: 110, left: 60, right: 60 },
      pitch: state.is3D ? 45 : 0,
      duration: 750
    });
  }

  // ================= MOTOR DE SIMULAÇÃO =================
  function startSimulation() {
    if (!state.route || !state.segments.length) return;
    if (state.simStatus === "running") return;

    if (state.traveledM >= state.totalDistance) {
      state.traveledM = 0;
    }

    state.simStatus = "running";
    state.lastTimestamp = null;

    dom.btnStart.disabled = true;
    dom.btnPause.disabled = false;
    dom.btnStop.disabled = false;

    state.map.easeTo({
      center: offsetPoint(state.currentPos, state.currentBearing, state.is3D ? 42 : 0),
      zoom: state.is3D ? 17.6 : 16,
      pitch: state.is3D ? 60 : 0,
      bearing: state.currentBearing,
      duration: 500
    });

    state.rafId = requestAnimationFrame(stepSimulation);
  }

  function pauseSimulation() {
    if (state.simStatus !== "running") return;
    state.simStatus = "paused";
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    state.currentSpeedKmh = 0;
    updateVehicleAt(state.currentPos, state.currentBearing, 0);
    dom.speedValue.textContent = "0";
    dom.btnStart.disabled = false;
    dom.btnPause.disabled = true;
  }

  function stopSimulation(silent = false) {
    state.simStatus = "idle";
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = null;
    }
    state.traveledM = 0;
    state.currentSpeedKmh = 0;

    if (state.segments.length) {
      state.currentPos = [...state.segments[0].start];
      state.currentBearing = state.segments[0].bearing;
      updateVehicleAt(state.currentPos, state.currentBearing, 0);
      updateHUD(0);
      if (!silent) {
        fitRouteOverview(state.route.coordinates);
      }
    }

    dom.speedValue.textContent = "0";
    dom.btnStart.disabled = !state.route;
    dom.btnPause.disabled = true;
  }

  function samplePositionAt(distM) {
    const segs = state.segments;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      if (distM <= s.endDistM || i === segs.length - 1) {
        const local = Math.max(0, Math.min(1, (distM - s.startDistM) / s.lengthM));
        const lon = s.start[0] + (s.end[0] - s.start[0]) * local;
        const lat = s.start[1] + (s.end[1] - s.start[1]) * local;
        return { coords: [lon, lat], bearing: s.bearing, segIndex: i };
      }
    }
    return null;
  }

  function computeTargetSpeedKmh(segIndex) {
    const segs = state.segments;
    if (state.traveledM < 35) return 26;
    if (state.totalDistance - state.traveledM < 45) return 20;

    const current = segs[segIndex];
    const next = segs[Math.min(segIndex + 1, segs.length - 1)];
    const angleDiff = Math.abs(((next.bearing - current.bearing + 540) % 360) - 180);

    if (angleDiff > 45) return 24;
    if (angleDiff > 20) return 36;
    return 48;
  }

  function stepSimulation(timestamp) {
    if (state.simStatus !== "running") return;

    if (state.lastTimestamp === null) {
      state.lastTimestamp = timestamp;
      state.rafId = requestAnimationFrame(stepSimulation);
      return;
    }

    const dtSec = Math.min(0.1, (timestamp - state.lastTimestamp) / 1000);
    state.lastTimestamp = timestamp;

    const sample = samplePositionAt(state.traveledM);
    if (!sample) {
      stopSimulation(true);
      return;
    }

    const targetSpeed = computeTargetSpeedKmh(sample.segIndex);
    state.currentSpeedKmh += (targetSpeed - state.currentSpeedKmh) * Math.min(1, dtSec * 3.5);

    const metersPerSec = (state.currentSpeedKmh / 3.6) * state.speedMult;
    state.traveledM += metersPerSec * dtSec;

    if (state.traveledM >= state.totalDistance) {
      state.traveledM = state.totalDistance;
      const endSample = samplePositionAt(state.totalDistance);
      state.currentPos = endSample.coords;
      state.currentSpeedKmh = 0;
      updateVehicleAt(state.currentPos, state.currentBearing, 0);
      updateHUD(state.totalDistance);
      state.simStatus = "idle";
      dom.btnStart.disabled = false;
      dom.btnPause.disabled = true;
      showStatus("Destino alcançado.", 3000);
      return;
    }

    const nextSample = samplePositionAt(state.traveledM);
    state.currentPos = nextSample.coords;
    state.currentBearing = lerpAngle(
      state.currentBearing,
      nextSample.bearing,
      Math.min(1, dtSec * 5.2)
    );

    updateVehicleAt(state.currentPos, state.currentBearing, state.currentSpeedKmh);
    updateCameraFollow();
    updateHUD(state.traveledM);

    state.rafId = requestAnimationFrame(stepSimulation);
  }

  function updateVehicleAt(coords, bearing, speedKmh) {
    if (!state.vehicleMarker || !state.vehicleEl) return;
    state.vehicleMarker.setLngLat(coords);
    state.vehicleMarker.setRotation(bearing);
    updateVehicleMode(state.vehicleEl, speedKmh);
  }

  function updateCameraFollow() {
    const camCenter = state.is3D
      ? offsetPoint(state.currentPos, state.currentBearing, 42)
      : state.currentPos;

    state.map.jumpTo({
      center: camCenter,
      bearing: state.currentBearing,
      pitch: state.is3D ? 60 : 0,
      zoom: state.is3D ? 17.6 : 16
    });
  }

  // ================= HUD: VELOCIDADE, MANOBRA E ÁREA =================
  function updateHUD(traveledM) {
    dom.speedValue.textContent = String(Math.round(state.currentSpeedKmh));

    const remainingM = Math.max(0, state.totalDistance - traveledM);
    const remainingKm = (remainingM / 1000).toFixed(2);
    const estMinutes = Math.max(1, Math.ceil(remainingM / (42 / 3.6) / 60));
    dom.remainingValue.textContent =
      remainingM < 5 ? "0.00 km • Chegada" : `${remainingKm} km • ${estMinutes} min`;

    updateManeuverBanner(traveledM);
    updateZoneIndicator(state.currentPos);
  }

  function updateManeuverBanner(traveledM) {
    if (!state.route || !state.route.steps.length) return;
    const steps = state.route.steps;

    let nextStep = steps[steps.length - 1];
    for (let i = 0; i < steps.length; i++) {
      if (steps[i].distAtM > traveledM + 8) {
        nextStep = steps[i];
        break;
      }
    }

    const distToManeuver = Math.max(0, Math.round(nextStep.distAtM - traveledM));
    dom.maneuverInstruction.textContent = nextStep.instruction;
    dom.maneuverStreet.textContent = nextStep.name || "Via local";
    dom.maneuverDist.textContent =
      distToManeuver >= 1000
        ? `${(distToManeuver / 1000).toFixed(1)} km`
        : `${distToManeuver} m`;
    dom.maneuverIcon.innerHTML = getManeuverSvg(nextStep.icon);
  }

  function getManeuverSvg(iconType) {
    switch (iconType) {
      case "left":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 14 4 9 9 4"></polyline><path d="M20 20v-7a4 4 0 0 0-4-4H4"></path></svg>`;
      case "right":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 14 20 9 15 4"></polyline><path d="M4 20v-7a4 4 0 0 1 4-4h12"></path></svg>`;
      case "slight-left":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="17" y1="19" x2="7" y2="6"></line><polyline points="7 14 7 6 15 6"></polyline></svg>`;
      case "slight-right":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="7" y1="19" x2="17" y2="6"></line><polyline points="9 6 17 6 17 14"></polyline></svg>`;
      case "uturn":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"></path><path d="M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5v0a5.5 5.5 0 0 1-5.5 5.5H11"></path></svg>`;
      case "roundabout":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="14" r="4"></circle><path d="M12 10V4"></path><polyline points="9 7 12 4 15 7"></polyline></svg>`;
      case "arrive":
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
      case "straight":
      default:
        return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="19" x2="12" y2="5"></line><polyline points="5 12 12 5 19 12"></polyline></svg>`;
    }
  }

  function updateZoneIndicator(coords) {
    let closest = BH_ZONES[0];
    let minD = Infinity;
    for (const z of BH_ZONES) {
      const d = haversineM(coords, z.coords);
      if (d < minD) {
        minD = d;
        closest = z;
      }
    }

    if (closest.name !== state.currentZone) {
      state.currentZone = closest.name;
      dom.regionValue.textContent = closest.name;
      dom.zoneToastValue.textContent = closest.name;
      dom.zoneToast.classList.remove("hidden");

      if (state.zoneToastTimer) clearTimeout(state.zoneToastTimer);
      state.zoneToastTimer = setTimeout(() => {
        dom.zoneToast.classList.add("hidden");
      }, 3800);
    }
  }

  function showStatus(msg, autoHideMs = 0) {
    dom.statusPill.textContent = msg;
    dom.statusPill.classList.remove("hidden");
    if (state.statusTimer) clearTimeout(state.statusTimer);
    if (autoHideMs > 0) {
      state.statusTimer = setTimeout(() => {
        dom.statusPill.classList.add("hidden");
      }, autoHideMs);
    }
  }

  // ================= EVENTOS DA INTERFACE =================
  function bindEvents() {
    // Alternância 3D / 2D
    dom.btnToggleView.addEventListener("click", () => {
      state.is3D = !state.is3D;
      dom.viewModeLabel.textContent = state.is3D ? "3D" : "2D";
      state.map.easeTo({
        pitch: state.is3D ? 60 : 0,
        zoom: state.is3D ? 17.6 : 16,
        duration: 420
      });
    });

    // Busca Nominatim
    let searchDebounce = null;
    dom.searchInput.addEventListener("input", () => {
      clearTimeout(searchDebounce);
      const val = dom.searchInput.value.trim();
      if (val.length < 3) {
        dom.searchResults.classList.add("hidden");
        return;
      }
      searchDebounce = setTimeout(() => performSearch(val), 400);
    });

    dom.searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        performSearch(dom.searchInput.value.trim());
      }
    });

    dom.searchBtn.addEventListener("click", () => {
      performSearch(dom.searchInput.value.trim());
    });

    document.addEventListener("click", (e) => {
      if (!e.target.closest(".search-box")) {
        dom.searchResults.classList.add("hidden");
      }
    });

    // Rotas rápidas pré-configuradas
    dom.btnRouteA.addEventListener("click", async () => {
      setQuickActive(dom.btnRouteA);
      const [origin, dest] = await Promise.all([
        resolvePresetPoint(PRESETS.ORIGIN_PERIMETRAL),
        resolvePresetPoint(PRESETS.DEST_5_BPM)
      ]);
      loadRoute(origin.coords, dest.coords, origin.label, dest.label);
    });

    dom.btnRouteB.addEventListener("click", async () => {
      setQuickActive(dom.btnRouteB);
      const [origin, dest] = await Promise.all([
        resolvePresetPoint(PRESETS.ORIGIN_PERIMETRAL),
        resolvePresetPoint(PRESETS.DEST_EFSD)
      ]);
      loadRoute(origin.coords, dest.coords, origin.label, dest.label);
    });

    // Controles de simulação
    dom.btnStart.addEventListener("click", startSimulation);
    dom.btnPause.addEventListener("click", pauseSimulation);
    dom.btnStop.addEventListener("click", () => stopSimulation(false));

    // Seletor 1x / 2x / 4x
    dom.multButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        dom.multButtons.forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.speedMult = Number(btn.dataset.mult) || 1;
      });
    });
  }

  function setQuickActive(activeBtn) {
    dom.btnRouteA.classList.remove("active");
    dom.btnRouteB.classList.remove("active");
    if (activeBtn) activeBtn.classList.add("active");
  }

  async function performSearch(query) {
    if (!query) return;
    try {
      const results = await searchBH(query, 5);
      renderSearchResults(results);
    } catch (err) {
      showStatus("Falha ao consultar endereços em Belo Horizonte.", 3000);
    }
  }

  function renderSearchResults(results) {
    dom.searchResults.innerHTML = "";
    if (!results.length) {
      dom.searchResults.innerHTML =
        '<div class="search-result-item"><span class="result-sub">Nenhum endereço encontrado em BH.</span></div>';
      dom.searchResults.classList.remove("hidden");
      return;
    }

    results.forEach((item) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "search-result-item";
      btn.innerHTML = `
        <span class="result-title">${escapeHtml(item.shortName)}</span>
        <span class="result-sub">${escapeHtml(item.displayName)}</span>
      `;
      btn.addEventListener("click", () => {
        dom.searchInput.value = item.shortName;
        dom.searchResults.classList.add("hidden");
        setQuickActive(null);
        loadRoute(state.currentPos, item.coords, "Posição Atual", item.shortName);
      });
      dom.searchResults.appendChild(btn);
    });

    dom.searchResults.classList.remove("hidden");
  }

  function escapeHtml(str) {
    return str
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Inicialização
  initMap();
  bindEvents();
})();
