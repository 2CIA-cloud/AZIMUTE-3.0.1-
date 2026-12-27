/* AZIMUTE — www/js/modules/hybrid-search.js
 * Busca híbrida offline-first (índice local + fallback Nominatim >= 1000 ms),
 * badge BPM • Cia via territory-lookup.js, cartão de destino 2D,
 * vetor offline de contingência em #C5A869 e disparo nativo (Maps/Waze/Fachada).
 */
(function (global) {
  "use strict";

  const LOCAL_DEBOUNCE_MS = 150;
  const NOMINATIM_DEBOUNCE_MS = 700;
  const NOMINATIM_MIN_GAP_MS = 1000;
  const BH_VIEWBOX = "-44.55,-19.45,-43.45,-20.30";

  let localInputTimer = null;
  let nominatimTimer = null;
  let nominatimAbort = null;
  let lastNominatimAt = 0;
  let activeSearchSeq = 0;
  let shardCache = null;
  let activeDest = null;
  let vectorEnabled = false;
  let destMarker = null;
  let gpsInterval = null;

  function normText(str) {
    return String(str || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/\b(r\.?|rua)\b/g, "rua")
      .replace(/\b(av\.?|avd\.?|avenida)\b/g, "avenida")
      .replace(/\b(al\.?|alameda)\b/g, "alameda")
      .replace(/\b(pca\.?|pça\.?|pc\.?|praca)\b/g, "praca")
      .replace(/\b(tv\.?|travessa)\b/g, "travessa")
      .replace(/\b(rod\.?|rodovia)\b/g, "rodovia")
      .replace(/\b(est\.?|estrada)\b/g, "estrada")
      .replace(/\s+/g, " ")
      .trim();
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getCurrentGps() {
    const tac = (global.AzTac && global.AzTac.tac) || global.azTacState || {};
    if (tac.myPos && Number.isFinite(Number(tac.myPos.lat)) && Number.isFinite(Number(tac.myPos.lng))) {
      return { lat: Number(tac.myPos.lat), lng: Number(tac.myPos.lng) };
    }
    const g = global.azimuteCurrentGps;
    if (g && Number.isFinite(Number(g.lat)) && Number.isFinite(Number(g.lon !== undefined ? g.lon : g.lng))) {
      return { lat: Number(g.lat), lng: Number(g.lon !== undefined ? g.lon : g.lng) };
    }
    return { lat: -19.9191, lng: -43.9386 };
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  }

  function calcAzimuthDeg(lat1, lng1, lat2, lng2) {
    const p1 = (lat1 * Math.PI) / 180;
    const p2 = (lat2 * Math.PI) / 180;
    const dl = ((lng2 - lng1) * Math.PI) / 180;
    const y = Math.sin(dl) * Math.cos(p2);
    const x = Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl);
    return Math.round((((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360);
  }

  function formatDistKm(km) {
    if (!Number.isFinite(km)) return "--";
    if (km < 1) return `${Math.round(km * 1000)} m`;
    return `${km.toFixed(1).replace(".", ",")} km`;
  }

  function resolveBadge(suburbOrText, cityStr, lat, lng) {
    if (typeof global.azResolveTerritoryBadge === "function") {
      const res = global.azResolveTerritoryBadge(suburbOrText, cityStr, lat, lng);
      if (res && res.label) return res.label;
    }
    if (global.AzTerritoryLookup && Array.isArray(global.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX)) {
      const norm = normText(suburbOrText);
      for (const entry of global.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX) {
        for (const b of entry.bairros || []) {
          const nb = normText(b);
          if (nb.length >= 4 && norm.includes(nb)) {
            return entry.cia ? `${entry.bpm} • ${entry.cia}` : entry.bpm;
          }
        }
      }
    }
    return "";
  }

  async function ensureShardLoaded() {
    if (shardCache) return shardCache;
    try {
      const res = await fetch("./data/shards/unidades-rmbh.json", { cache: "force-cache" });
      if (res.ok) {
        shardCache = await res.json();
        return shardCache;
      }
    } catch (_) {}
    shardCache = {};
    return shardCache;
  }

  function getActiveMapInstance() {
    const tac = (global.AzTac && global.AzTac.tac) || global.azTacState || {};
    if (Array.isArray(tac.maps) && tac.maps.length) {
      return tac.maps.find((m) => m && typeof m.flyTo === "function") || tac.maps[0];
    }
    return global.azTacMap || null;
  }

  function buildLocalCandidates(query) {
    const qNorm = normText(query);
    if (qNorm.length < 2) return [];
    const tokens = qNorm.split(" ").filter((t) => t.length >= 2);
    const gps = getCurrentGps();
    const out = [];
    const seen = new Set();

    const addItem = (title, subtitle, lat, lng, explicitBadge, category) => {
      const lt = Number(lat);
      const ln = Number(lng);
      if (!title || !Number.isFinite(lt) || !Number.isFinite(ln)) return;
      const key = `${normText(title)}_${lt.toFixed(4)}_${ln.toFixed(4)}`;
      if (seen.has(key)) return;

      const haystack = normText(`${title} ${subtitle || ""} ${explicitBadge || ""}`);
      const allMatch = tokens.every((tk) => haystack.includes(tk));
      if (!allMatch) return;

      seen.add(key);
      const badge = explicitBadge || resolveBadge(`${title} ${subtitle || ""}`, "", lt, ln);
      const distKm = haversineKm(gps.lat, gps.lng, lt, ln);
      const score =
        (normText(title).startsWith(qNorm) ? 50 : 0) +
        (normText(title).includes(qNorm) ? 25 : 0) -
        Math.min(20, distKm * 0.5);

      out.push({
        title: String(title).trim(),
        subtitle: String(subtitle || "").trim(),
        lat: lt,
        lng: ln,
        badge,
        category: category || "Local",
        distKm,
        score,
        source: "offline"
      });
    };

    // 1. Datasets carregados no mapa (unidades, hospitais, bscs, deplans)
    if (typeof global.azimuteGetGeoDatasets === "function") {
      const ds = global.azimuteGetGeoDatasets() || {};
      const catNames = { unidades: "Unidade", hospitais: "Hospital", bscs: "BSC", deplans: "Deplan" };
      Object.keys(catNames).forEach((cat) => {
        (ds[cat] || []).forEach((p) => addItem(p.name, p.subtitle, p.lat, p.lng, "", catNames[cat]));
      });
    }

    // 2. Constantes globais de unidades e hospitais
    if (typeof AZIMUTE_UNIDADES_POLICIAIS !== "undefined" && Array.isArray(AZIMUTE_UNIDADES_POLICIAIS)) {
      AZIMUTE_UNIDADES_POLICIAIS.forEach((u) => {
        addItem(u.nome, u.endereco, u.lat, u.lon !== undefined ? u.lon : u.lng, "", "Unidade");
      });
    }
    if (typeof AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS !== "undefined" && Array.isArray(AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS)) {
      AZIMUTE_HOSPITAIS_REFERENCIA_PRINCIPAIS.forEach((h) => {
        addItem(h.nome, h.endereco, h.lat, h.lon !== undefined ? h.lon : h.lng, "", "Hospital");
      });
    }

    // 3. Shard offline RMBH (unidades-rmbh.json)
    if (shardCache && typeof shardCache === "object") {
      Object.keys(shardCache).forEach((k) => {
        const arr = shardCache[k];
        if (!Array.isArray(arr)) return;
        arr.forEach((entry) => {
          const lt = entry.lat;
          const ln = entry.lon !== undefined ? entry.lon : entry.lng;
          addItem(entry.nome || entry.name, entry.endereco || entry.bairro || shardCache.region || "RMBH", lt, ln, entry.bpm || "", k);
        });
      });
    }

    // 4. Índice verificado de bairros -> BPM / Cia (para busca direta por bairro ou Cia)
    if (global.AzTerritoryLookup && Array.isArray(global.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX)) {
      global.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX.forEach((entry) => {
        const badge = entry.cia ? `${entry.bpm} • ${entry.cia}` : entry.bpm;
        (entry.bairros || []).forEach((bairro) => {
          const hay = normText(`${bairro} ${entry.cidade} ${entry.bpm} ${entry.cia}`);
          if (!tokens.every((tk) => hay.includes(tk))) return;
          // Vincula à unidade correspondente mais próxima se disponível
          let refLat = -19.9191;
          let refLng = -43.9386;
          if (typeof AZIMUTE_UNIDADES_POLICIAIS !== "undefined" && Array.isArray(AZIMUTE_UNIDADES_POLICIAIS)) {
            const bpmNum = (entry.bpm.match(/\d+/) || [""])[0];
            const unit = AZIMUTE_UNIDADES_POLICIAIS.find((u) => new RegExp(`\\b${bpmNum}\\s*[ºo°]?\\s*BPM\\b`, "i").test(u.nome || ""));
            if (unit) {
              refLat = Number(unit.lat);
              refLng = Number(unit.lon !== undefined ? unit.lon : unit.lng);
            }
          }
          addItem(bairro, `${entry.cidade} (Referência de área)`, refLat, refLng, badge, "Bairro");
        });
      });
    }

    out.sort((a, b) => b.score - a.score || a.distKm - b.distKm);
    return out.slice(0, 8);
  }

  async function queryNominatimFallback(query) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return [];
    if (nominatimAbort) {
      try { nominatimAbort.abort(); } catch (_) {}
    }
    const ctrl = new AbortController();
    nominatimAbort = ctrl;

    const now = Date.now();
    const waitMs = Math.max(0, NOMINATIM_MIN_GAP_MS - (now - lastNominatimAt));
    if (waitMs > 0) {
      await new Promise((r) => setTimeout(r, waitMs));
    }
    if (ctrl.signal.aborted) return [];
    lastNominatimAt = Date.now();

    const qNorm = normText(query);
    const hasUfOrCity = /\b(mg|minas gerais|belo horizonte|contagem|betim|ibirite|sabara|nova lima|ribeirao das neves|santa luzia|vespasiano)\b/.test(qNorm);
    const fullQ = hasUfOrCity ? query : `${query}, Minas Gerais, Brasil`;

    const url =
      `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=br&viewbox=${BH_VIEWBOX}&bounded=1&accept-language=pt-BR&q=${encodeURIComponent(fullQ)}`;

    const res = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: ctrl.signal
    });
    if (!res.ok) return [];
    const data = await res.json();
    const gps = getCurrentGps();

    return (Array.isArray(data) ? data : []).map((it) => {
      const addr = it.address || {};
      const road = addr.road || addr.pedestrian || addr.footway || it.name || (it.display_name || "").split(",")[0];
      const num = addr.house_number ? `, ${addr.house_number}` : "";
      const suburb = addr.suburb || addr.neighbourhood || addr.quarter || "";
      const city = addr.city || addr.town || addr.municipality || "RMBH";
      const lt = Number(it.lat);
      const ln = Number(it.lon);
      const badge = resolveBadge(suburb || it.display_name, city, lt, ln);
      return {
        title: `${road}${num}`.trim(),
        subtitle: [suburb, city].filter(Boolean).join(" - "),
        lat: lt,
        lng: ln,
        badge,
        category: "Rua",
        distKm: haversineKm(gps.lat, gps.lng, lt, ln),
        source: "nominatim"
      };
    });
  }

  function renderResultsList(listEl, results, onSelect, opts) {
    if (!listEl) return;
    const isLoading = Boolean(opts && opts.loading);
    const emptyMsg = (opts && opts.emptyMsg) || "Nenhum endereço encontrado.";

    if (!results.length) {
      listEl.innerHTML = isLoading
        ? `<div class="az-hybrid-loading">Buscando ruas...</div>`
        : `<div class="az-hybrid-empty">${escapeHtml(emptyMsg)}</div>`;
      return;
    }

    listEl.innerHTML = results
      .map((it, idx) => {
        const badgeHtml = it.badge
          ? `<span class="az-bpm-badge">${escapeHtml(it.badge)}</span>`
          : "";
        const distHtml = Number.isFinite(it.distKm)
          ? `<span class="az-hybrid-dist">${formatDistKm(it.distKm)}</span>`
          : "";
        return `
          <button type="button" class="az-search-res-item az-hybrid-res-item" data-hyb-idx="${idx}">
            <div class="az-hybrid-row-top">
              <span class="az-hybrid-title">${escapeHtml(it.title)}</span>
              ${badgeHtml}
            </div>
            <div class="az-hybrid-row-sub">
              <span>${escapeHtml(it.subtitle || it.category)}</span>
              ${distHtml}
            </div>
          </button>
        `;
      })
      .join("") + (isLoading ? `<div class="az-hybrid-loading">Buscando mais ruas...</div>` : "");

    listEl.querySelectorAll("[data-hyb-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.getAttribute("data-hyb-idx"), 10);
        if (results[idx]) onSelect(results[idx]);
      });
    });
  }

  function ensureDestCardDom() {
    let card = document.getElementById("azDestCard2d");
    if (card) return card;

    card = document.createElement("div");
    card.id = "azDestCard2d";
    card.className = "az-dest-card-2d hidden";
    card.innerHTML = `
      <div class="az-dest-card-head">
        <div class="az-dest-card-titles">
          <div class="az-dest-card-title" id="azDestCardTitle">--</div>
          <div class="az-dest-card-sub" id="azDestCardSub">--</div>
        </div>
        <span class="az-bpm-badge az-bpm-badge-lg hidden" id="azDestCardBadge"></span>
        <button type="button" class="az-dest-card-close" id="azDestCardClose" title="Fechar destino">X</button>
      </div>
      <div class="az-dest-card-meta">
        <span id="azDestCardVectorText" class="az-dest-vector-text">-- km • Azimute --°</span>
        <button type="button" class="az-dest-vector-btn" id="azDestVectorToggle">Vetor Offline</button>
      </div>
      <div class="az-dest-card-actions">
        <button type="button" class="az-dest-btn az-dest-btn-gold" id="azDestBtnMaps">Maps</button>
        <button type="button" class="az-dest-btn az-dest-btn-gold" id="azDestBtnWaze">Waze</button>
        <button type="button" class="az-dest-btn" id="azDestBtnFachada">Ver Fachada</button>
      </div>
    `;
    document.body.appendChild(card);

    document.getElementById("azDestCardClose").addEventListener("click", clearActiveDestination);
    document.getElementById("azDestVectorToggle").addEventListener("click", () => {
      vectorEnabled = !vectorEnabled;
      document.getElementById("azDestVectorToggle").classList.toggle("is-active", vectorEnabled);
      syncOfflineVectorLine();
    });
    document.getElementById("azDestBtnMaps").addEventListener("click", () => {
      if (!activeDest) return;
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openNavigation === "function") {
        global.AzNexos.native.openNavigation(activeDest.lat, activeDest.lng, "gmaps", activeDest.title);
      } else {
        global.open(`https://www.google.com/maps/dir/?api=1&destination=${activeDest.lat},${activeDest.lng}&travelmode=driving`, "_blank", "noopener,noreferrer");
      }
    });
    document.getElementById("azDestBtnWaze").addEventListener("click", () => {
      if (!activeDest) return;
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openNavigation === "function") {
        global.AzNexos.native.openNavigation(activeDest.lat, activeDest.lng, "waze", activeDest.title);
      } else {
        global.open(`https://waze.com/ul?ll=${activeDest.lat},${activeDest.lng}&navigate=yes`, "_blank", "noopener,noreferrer");
      }
    });
    document.getElementById("azDestBtnFachada").addEventListener("click", () => {
      if (!activeDest) return;
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openStreetView === "function") {
        global.AzNexos.native.openStreetView(activeDest.lat, activeDest.lng);
      } else {
        global.open(`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${activeDest.lat},${activeDest.lng}`, "_blank", "noopener,noreferrer");
      }
    });

    return card;
  }

  function updateDestVectorTelemetry() {
    if (!activeDest) return;
    const gps = getCurrentGps();
    const distKm = haversineKm(gps.lat, gps.lng, activeDest.lat, activeDest.lng);
    const azDeg = calcAzimuthDeg(gps.lat, gps.lng, activeDest.lat, activeDest.lng);
    const el = document.getElementById("azDestCardVectorText");
    if (el) {
      el.textContent = `${formatDistKm(distKm)} • Azimute ${azDeg}°`;
    }
    if (vectorEnabled) {
      syncOfflineVectorLine();
    }
  }

  function syncOfflineVectorLine() {
    const map = getActiveMapInstance();
    if (!map || typeof map.getSource !== "function") return;
    const gps = getCurrentGps();
    const data = vectorEnabled && activeDest
      ? {
          type: "FeatureCollection",
          features: [
            {
              type: "Feature",
              geometry: {
                type: "LineString",
                coordinates: [
                  [gps.lng, gps.lat],
                  [activeDest.lng, activeDest.lat]
                ]
              }
            }
          ]
        }
      : { type: "FeatureCollection", features: [] };

    try {
      if (!map.getSource("az-offline-dest-vector-src")) {
        map.addSource("az-offline-dest-vector-src", { type: "geojson", data });
      } else {
        map.getSource("az-offline-dest-vector-src").setData(data);
      }
      if (!map.getLayer("az-offline-dest-vector-line")) {
        map.addLayer({
          id: "az-offline-dest-vector-line",
          type: "line",
          source: "az-offline-dest-vector-src",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#C5A869",
            "line-width": 3,
            "line-dasharray": [2, 2],
            "line-opacity": 0.9
          }
        });
      }
    } catch (_) {}
  }

  function selectDestination2D(item) {
    if (!item || !Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lng))) return;
    activeDest = {
      title: item.title,
      subtitle: item.subtitle || "",
      badge: item.badge || resolveBadge(`${item.title} ${item.subtitle || ""}`, "", item.lat, item.lng),
      lat: Number(item.lat),
      lng: Number(item.lng)
    };

    // Centraliza o mapa 2D atual preservando camadas locais
    const map = getActiveMapInstance();
    if (map && typeof map.flyTo === "function") {
      map.flyTo({ center: [activeDest.lng, activeDest.lat], zoom: 17, pitch: 0, essential: true });
      if (typeof maplibregl !== "undefined") {
        if (destMarker) destMarker.remove();
        const pinEl = document.createElement("div");
        pinEl.className = "az-hybrid-dest-pin";
        destMarker = new maplibregl.Marker({ element: pinEl })
          .setLngLat([activeDest.lng, activeDest.lat])
          .addTo(map);
      }
    }

    // Abre cartão compacto no rodapé
    const card = ensureDestCardDom();
    document.getElementById("azDestCardTitle").textContent = activeDest.title;
    document.getElementById("azDestCardSub").textContent = activeDest.subtitle || "Belo Horizonte / RMBH";
    const badgeEl = document.getElementById("azDestCardBadge");
    if (activeDest.badge) {
      badgeEl.textContent = activeDest.badge;
      badgeEl.classList.remove("hidden");
    } else {
      badgeEl.classList.add("hidden");
    }

    // Ativa vetor offline automaticamente se estiver sem rede
    vectorEnabled = typeof navigator !== "undefined" && navigator.onLine === false;
    document.getElementById("azDestVectorToggle").classList.toggle("is-active", vectorEnabled);
    card.classList.remove("hidden");

    updateDestVectorTelemetry();
    syncOfflineVectorLine();

    if (gpsInterval) clearInterval(gpsInterval);
    gpsInterval = setInterval(updateDestVectorTelemetry, 2000);

    // Fecha o overlay de busca
    const ov = document.getElementById("azMapSearchOverlay");
    if (ov) ov.classList.remove("is-open");
    const tog = document.getElementById("azHudSearchToggleBtn");
    if (tog) tog.classList.remove("is-active");

    if (map && typeof map.on === "function" && !map._azDestCardClickBound) {
      map._azDestCardClickBound = true;
      map.on("click", (ev) => {
        if (!activeDest) return;
        const origTarget = ev && ev.originalEvent && ev.originalEvent.target;
        if (origTarget && origTarget.closest && origTarget.closest(".maplibregl-marker, .maplibregl-popup, #azDestCard2d")) {
          return;
        }
        clearActiveDestination();
      });
    }
  }

  function clearActiveDestination() {
    activeDest = null;
    vectorEnabled = false;
    if (gpsInterval) {
      clearInterval(gpsInterval);
      gpsInterval = null;
    }
    if (destMarker) {
      destMarker.remove();
      destMarker = null;
    }
    syncOfflineVectorLine();
    const card = document.getElementById("azDestCard2d");
    if (card) {
      card.classList.add("hidden");
      card.remove();
    }
  }

  function wireHybridInput(inputEl, listEl) {
    if (!inputEl || !listEl || inputEl.dataset.azHybridWired === "1") return;
    inputEl.dataset.azHybridWired = "1";

    inputEl.addEventListener("input", () => {
      clearTimeout(localInputTimer);
      clearTimeout(nominatimTimer);
      if (nominatimAbort) {
        try { nominatimAbort.abort(); } catch (_) {}
      }
      const seq = ++activeSearchSeq;
      const q = (inputEl.value || "").trim();
      if (q.length < 2) {
        listEl.innerHTML = "";
        return;
      }

      const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;

      // 1. Autocomplete instantâneo offline-first (150 ms)
      localInputTimer = setTimeout(async () => {
        if (seq !== activeSearchSeq) return;
        await ensureShardLoaded();
        if (seq !== activeSearchSeq) return;

        const localHits = buildLocalCandidates(q);
        const shouldQueryOnline = isOnline && q.length >= 3 && localHits.length < 3;

        renderResultsList(listEl, localHits, selectDestination2D, {
          loading: shouldQueryOnline,
          emptyMsg: isOnline ? "Nenhum endereço encontrado." : "Nenhum local encontrado na base offline."
        });

        // 2. Complemento automático online (Nominatim BH/RMBH) enquanto digita
        if (shouldQueryOnline) {
          nominatimTimer = setTimeout(async () => {
            if (seq !== activeSearchSeq) return;
            try {
              const onlineHits = await queryNominatimFallback(q);
              if (seq !== activeSearchSeq) return;
              const merged = [...localHits];
              const seen = new Set(localHits.map((x) => `${normText(x.title)}_${x.lat.toFixed(4)}`));
              onlineHits.forEach((oh) => {
                const k = `${normText(oh.title)}_${oh.lat.toFixed(4)}`;
                if (!seen.has(k)) {
                  seen.add(k);
                  merged.push(oh);
                }
              });
              renderResultsList(listEl, merged.slice(0, 8), selectDestination2D, {
                loading: false,
                emptyMsg: "Nenhum endereço encontrado na RMBH."
              });
            } catch (err) {
              if (err && err.name === "AbortError") return;
              if (seq !== activeSearchSeq) return;
              renderResultsList(listEl, localHits, selectDestination2D, {
                loading: false,
                emptyMsg: "Nenhum endereço encontrado."
              });
            }
          }, NOMINATIM_DEBOUNCE_MS);
        }
      }, LOCAL_DEBOUNCE_MS);
    });
  }

  function initHybridSearch() {
    ensureShardLoaded();
    wireHybridInput(
      document.getElementById("azMapAddressInput"),
      document.getElementById("azAddressResultsList")
    );
    wireHybridInput(
      document.getElementById("azGeoSearchInput"),
      document.getElementById("azGeoSearchResults")
    );
    const closeSearchBtn = document.getElementById("azCloseAddressSearchBtn");
    if (closeSearchBtn && !closeSearchBtn.dataset.azHybClear) {
      closeSearchBtn.dataset.azHybClear = "1";
      closeSearchBtn.addEventListener("click", () => {
        const inp = document.getElementById("azMapAddressInput");
        const lst = document.getElementById("azAddressResultsList");
        if (inp) inp.value = "";
        if (lst) lst.innerHTML = "";
        clearActiveDestination();
      });
    }
    global.addEventListener("hashchange", clearActiveDestination);
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", initHybridSearch);
    } else {
      initHybridSearch();
    }
  }

  global.AzHybridSearch = {
    normText,
    buildLocalCandidates,
    selectDestination2D,
    clearActiveDestination
  };
})(typeof window !== "undefined" ? window : globalThis);
