/* AZIMUTE — www/js/modules/hybrid-search.js
 * Busca híbrida estilo Google Maps: barra pílula com menu hambúrguer,
 * autocomplete em tempo real (>= 2 chars, 150-180ms) com fuzzy/Levenshtein,
 * histórico em localStorage (azimute_search_history), locais salvos (azimute_saved_places),
 * compartilhamento nativo/clipboard, cartão de destino 2D e vetor offline em #C5A869.
 */
(function (global) {
  "use strict";

  const LOCAL_DEBOUNCE_MS = 150;
  const ONLINE_DEBOUNCE_MS = 180;
  const MIN_QUERY_LEN = 2;
  const BH_VIEWBOX = "-44.55,-19.45,-43.45,-20.30";
  const HISTORY_KEY = "azimute_search_history";
  const HISTORY_MAX = 5;
  const HISTORY_VISIBLE = 3;
  const SAVED_KEY = "azimute_saved_places";

  let localInputTimer = null;
  let onlineTimer = null;
  let onlineAbort = null;
  let activeSearchSeq = 0;
  let currentSearchQuery = "";
  let shardCache = null;
  let streetSessionCache = [];
  let activeDest = null;
  let vectorEnabled = false;
  let destMarker = null;
  let gpsInterval = null;
  let toastTimer = null;

  function normPlain(str) {
    return String(str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normText(str) {
    return normPlain(str)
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

  function levenshtein(a, b) {
    const s = String(a || "");
    const t = String(b || "");
    const m = s.length;
    const n = t.length;
    if (m === 0) return n;
    if (n === 0) return m;
    const prev = new Array(n + 1);
    const curr = new Array(n + 1);
    for (let j = 0; j <= n; j++) prev[j] = j;
    for (let i = 1; i <= m; i++) {
      curr[0] = i;
      const sc = s.charCodeAt(i - 1);
      for (let j = 1; j <= n; j++) {
        const cost = sc === t.charCodeAt(j - 1) ? 0 : 1;
        curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      }
      for (let j = 0; j <= n; j++) prev[j] = curr[j];
    }
    return prev[n];
  }

  function computeFuzzyMatch(qNorm, title, subtitle) {
    const tNorm = normText(title);
    const hNorm = normText(`${title} ${subtitle || ""}`);
    if (!qNorm || !hNorm) return { matched: false, exact: false, dist: 99, score: -999 };

    if (tNorm.startsWith(qNorm)) {
      return { matched: true, exact: true, dist: 0, score: 120 };
    }
    if (tNorm.includes(qNorm)) {
      return { matched: true, exact: true, dist: 0, score: 95 };
    }
    if (hNorm.includes(qNorm)) {
      return { matched: true, exact: true, dist: 0, score: 75 };
    }

    const qTokens = qNorm.split(" ").filter((x) => x.length >= 2);
    if (qTokens.length > 1 && qTokens.every((tk) => hNorm.includes(tk))) {
      return { matched: true, exact: true, dist: 0, score: 70 };
    }

    const maxAllowed = qNorm.length <= 4 ? 1 : 2;
    const words = hNorm.split(/[^a-z0-9]+/).filter((w) => w.length >= 2);
    let bestDist = 99;
    for (const w of words) {
      if (w.startsWith(qNorm)) {
        return { matched: true, exact: true, dist: 0, score: 90 };
      }
      const dFull = levenshtein(qNorm, w);
      if (dFull < bestDist) bestDist = dFull;
      if (w.length > qNorm.length && qNorm.length >= 4) {
        const dPref = levenshtein(qNorm, w.slice(0, qNorm.length));
        if (dPref < bestDist) bestDist = dPref;
      }
    }

    if (bestDist <= maxAllowed) {
      return { matched: true, exact: false, dist: bestDist, score: 55 - bestDist * 18 };
    }
    return { matched: false, exact: false, dist: bestDist, score: -999 };
  }

  function showSearchToast(msg) {
    if (typeof global.showToast === "function") {
      try {
        global.showToast(msg, 2200);
        return;
      } catch (_) {}
    }
    if (typeof document === "undefined") return;
    let el = document.getElementById("azSearchToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "azSearchToast";
      el.className = "az-search-toast";
      document.body.appendChild(el);
    }
    el.textContent = msg;
    el.style.display = "block";
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (el) el.style.display = "none";
    }, 2200);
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
    const map = getActiveMapInstance();
    if (map && typeof map.getCenter === "function") {
      try {
        const c = map.getCenter();
        if (c && Number.isFinite(c.lat) && Number.isFinite(c.lng)) {
          return { lat: Number(c.lat), lng: Number(c.lng) };
        }
      } catch (_) {}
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

  function getActiveMapInstance() {
    const tac = (global.AzTac && global.AzTac.tac) || global.azTacState || {};
    if (Array.isArray(tac.maps) && tac.maps.length) {
      return tac.maps.find((m) => m && typeof m.flyTo === "function") || tac.maps[0];
    }
    return global.azTacMap || null;
  }

  /* ==================== HISTÓRICO (localStorage) ==================== */
  function getSearchHistory() {
    try {
      const raw = global.localStorage.getItem(HISTORY_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function setSearchHistory(list) {
    try {
      global.localStorage.setItem(HISTORY_KEY, JSON.stringify((list || []).slice(0, HISTORY_MAX)));
    } catch (_) {}
  }

  function saveToSearchHistory(item) {
    if (!item || !item.title) return;
    const list = getSearchHistory();
    const key = `${normText(item.title)}_${Number(item.lat || 0).toFixed(4)}_${Number(item.lng || 0).toFixed(4)}`;
    const filtered = list.filter((it) => {
      const itKey = `${normText(it.title)}_${Number(it.lat || 0).toFixed(4)}_${Number(it.lng || 0).toFixed(4)}`;
      return itKey !== key;
    });
    filtered.unshift({
      title: String(item.title).trim(),
      subtitle: String(item.subtitle || "").trim(),
      lat: Number(item.lat),
      lng: Number(item.lng),
      badge: item.badge || "",
      ts: Date.now()
    });
    setSearchHistory(filtered.slice(0, HISTORY_MAX));
  }

  function removeFromSearchHistory(index) {
    const list = getSearchHistory();
    if (index < 0 || index >= list.length) return list;
    list.splice(index, 1);
    setSearchHistory(list);
    return list;
  }

  /* ==================== LOCAIS SALVOS (localStorage) ==================== */
  function getSavedPlaces() {
    try {
      const raw = global.localStorage.getItem(SAVED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function setSavedPlaces(list) {
    try {
      global.localStorage.setItem(SAVED_KEY, JSON.stringify(list || []));
    } catch (_) {}
  }

  function findSavedIndex(item) {
    if (!item) return -1;
    const list = getSavedPlaces();
    const tNorm = normText(item.title);
    const lt = Number(item.lat);
    const ln = Number(item.lng);
    return list.findIndex((s) => {
      if (Number.isFinite(lt) && Number.isFinite(ln) && Number.isFinite(Number(s.lat)) && Number.isFinite(Number(s.lng))) {
        if (Math.abs(Number(s.lat) - lt) < 0.0002 && Math.abs(Number(s.lng) - ln) < 0.0002) {
          return true;
        }
      }
      return tNorm && normText(s.title) === tNorm;
    });
  }

  function isPlaceSaved(item) {
    return findSavedIndex(item) !== -1;
  }

  function toggleSavedPlace(item) {
    if (!item || !item.title || !Number.isFinite(Number(item.lat)) || !Number.isFinite(Number(item.lng))) {
      return false;
    }
    const list = getSavedPlaces();
    const idx = findSavedIndex(item);
    if (idx !== -1) {
      list.splice(idx, 1);
      setSavedPlaces(list);
      showSearchToast("Local removido dos salvos");
      return false;
    }
    list.unshift({
      title: String(item.title).trim(),
      subtitle: String(item.subtitle || "").trim(),
      lat: Number(item.lat),
      lng: Number(item.lng),
      badge: item.badge || "",
      savedAt: Date.now()
    });
    setSavedPlaces(list);
    showSearchToast("Local salvo");
    return true;
  }

  function removeSavedPlace(index) {
    const list = getSavedPlaces();
    if (index < 0 || index >= list.length) return list;
    list.splice(index, 1);
    setSavedPlaces(list);
    return list;
  }

  /* ==================== COMPARTILHAMENTO ==================== */
  async function shareLocation(place) {
    if (!place || !Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lng))) return;
    const lat = Number(place.lat).toFixed(6);
    const lng = Number(place.lng).toFixed(6);
    const title = place.title || "Local no AZIMUTE";
    const addr = place.subtitle || "";
    const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    const text = [title, addr, `Coords: ${lat}, ${lng}`, mapsUrl].filter(Boolean).join("\n");

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: mapsUrl });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      showSearchToast("Link copiado");
    } catch (_) {
      showSearchToast("Não foi possível copiar o link");
    }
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

  function buildLocalCandidates(query) {
    const qNorm = normText(query);
    if (qNorm.length < MIN_QUERY_LEN) return [];
    const gps = getCurrentGps();
    const out = [];
    const seen = new Set();

    const addItem = (title, subtitle, lat, lng, explicitBadge, category) => {
      const lt = Number(lat);
      const ln = Number(lng);
      if (!title || !Number.isFinite(lt) || !Number.isFinite(ln)) return;
      const key = `${normText(title)}_${lt.toFixed(4)}_${ln.toFixed(4)}`;
      if (seen.has(key)) return;

      const match = computeFuzzyMatch(qNorm, title, `${subtitle || ""} ${explicitBadge || ""}`);
      if (!match.matched) return;

      seen.add(key);
      const badge = explicitBadge || resolveBadge(`${title} ${subtitle || ""}`, "", lt, ln);
      const distKm = haversineKm(gps.lat, gps.lng, lt, ln);
      const score = match.score - Math.min(18, distKm * 0.45);

      out.push({
        title: String(title).trim(),
        subtitle: String(subtitle || "").trim(),
        lat: lt,
        lng: ln,
        badge,
        category: category || "Local",
        distKm,
        score,
        isExactMatch: match.exact,
        fuzzyDist: match.dist,
        source: "offline"
      });
    };

    // 0. Locais salvos, histórico e cache de ruas da sessão
    getSavedPlaces().forEach((s) => addItem(s.title, s.subtitle, s.lat, s.lng, s.badge || "", "Salvo"));
    getSearchHistory().forEach((h) => addItem(h.title, h.subtitle, h.lat, h.lng, h.badge || "", "Recente"));
    streetSessionCache.forEach((c) => addItem(c.title, c.subtitle, c.lat, c.lng, c.badge || "", c.category || "Rua"));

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

    // 4. Índice verificado de bairros -> BPM / Cia
    if (global.AzTerritoryLookup && Array.isArray(global.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX)) {
      global.AzTerritoryLookup.VERIFIED_BAIRROS_INDEX.forEach((entry) => {
        const badge = entry.cia ? `${entry.bpm} • ${entry.cia}` : entry.bpm;
        (entry.bairros || []).forEach((bairro) => {
          const match = computeFuzzyMatch(qNorm, bairro, `${entry.cidade} ${entry.bpm} ${entry.cia}`);
          if (!match.matched) return;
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

  async function fetchPhotonRaw(queryText, signal) {
    const gps = getCurrentGps();
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(queryText)}&lat=${gps.lat.toFixed(4)}&lon=${gps.lng.toFixed(4)}&limit=8`;
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
    if (!res.ok) return [];
    const data = await res.json();
    const feats = Array.isArray(data && data.features) ? data.features : [];
    const hits = [];
    for (const f of feats) {
      const pr = f.properties || {};
      const cc = String(pr.countrycode || "").toUpperCase();
      if (cc && cc !== "BR") continue;
      const st = normPlain(pr.state || "");
      if (st && !st.includes("minas gerais") && st !== "mg") continue;
      const coords = (f.geometry && f.geometry.coordinates) || [];
      const ln = Number(coords[0]);
      const lt = Number(coords[1]);
      if (!Number.isFinite(lt) || !Number.isFinite(ln)) continue;
      const road = pr.street || pr.name || "";
      const num = pr.housenumber ? `, ${pr.housenumber}` : "";
      const title = `${road}${num}`.trim() || pr.name || queryText;
      const suburb = pr.district || pr.suburb || pr.locality || "";
      const city = pr.city || pr.county || "RMBH";
      const subtitle = [suburb, city].filter(Boolean).join(" - ");
      const badge = resolveBadge(`${suburb} ${city}`, city, lt, ln);
      hits.push({
        title,
        subtitle,
        lat: lt,
        lng: ln,
        badge,
        category: "Rua",
        distKm: haversineKm(gps.lat, gps.lng, lt, ln),
        source: "photon"
      });
    }
    return hits;
  }

  async function fetchNominatimRaw(queryText, signal) {
    const qNorm = normPlain(queryText);
    const hasUfOrCity = /\b(mg|minas gerais|belo horizonte|contagem|betim|ibirite|sabara|nova lima|ribeirao das neves|santa luzia|vespasiano)\b/.test(qNorm);
    const fullQ = hasUfOrCity ? queryText : `${queryText}, Minas Gerais, Brasil`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=6&countrycodes=br&viewbox=${BH_VIEWBOX}&bounded=1&accept-language=pt-BR&q=${encodeURIComponent(fullQ)}`;
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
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

  async function queryOnlineAutocomplete(query) {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return [];
    if (onlineAbort) {
      try { onlineAbort.abort(); } catch (_) {}
    }
    const ctrl = new AbortController();
    onlineAbort = ctrl;

    let hits = [];
    try {
      hits = await fetchPhotonRaw(query, ctrl.signal);
    } catch (err) {
      if (err && err.name === "AbortError") throw err;
    }

    if (!hits.length && !ctrl.signal.aborted) {
      try {
        hits = await fetchNominatimRaw(query, ctrl.signal);
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
      }
    }

    // Fallback para erros de digitação (ex.: "vinedo" -> "vine", "vinhefo" -> "vinhe")
    if (!hits.length && query.trim().length >= 4 && !ctrl.signal.aborted) {
      const trimmed = query.trim();
      const prefixTry = trimmed.slice(0, Math.max(3, trimmed.length - 2));
      try {
        hits = await fetchPhotonRaw(prefixTry, ctrl.signal);
      } catch (err) {
        if (err && err.name === "AbortError") throw err;
      }
    }

    const qNorm = normText(query);
    hits.forEach((h) => {
      const m = computeFuzzyMatch(qNorm, h.title, h.subtitle);
      h.isExactMatch = m.exact;
      h.fuzzyDist = m.dist;
      h.score = (m.matched ? m.score : 20) - Math.min(18, (h.distKm || 0) * 0.45);
      // Cache na sessão para buscas futuras instantâneas
      const exists = streetSessionCache.some((c) => normText(c.title) === normText(h.title) && Math.abs(c.lat - h.lat) < 0.0005);
      if (!exists && streetSessionCache.length < 100) {
        streetSessionCache.push(h);
      }
    });

    return hits;
  }

  /* ==================== RENDERIZAÇÃO DE HISTÓRICO & RESULTADOS ==================== */
  function renderSearchHistory(listEl, opts) {
    if (!listEl) return;
    const limit = (opts && opts.limit) || HISTORY_VISIBLE;
    const history = getSearchHistory().slice(0, limit);

    if (!history.length) {
      listEl.innerHTML = `<div class="az-hybrid-empty">Nenhuma busca recente.</div>`;
      return;
    }

    listEl.innerHTML = history
      .map((item, idx) => {
        const sub = item.subtitle ? escapeHtml(item.subtitle) : `${Number(item.lat).toFixed(4)}, ${Number(item.lng).toFixed(4)}`;
        return `
          <div class="az-search-hist-item">
            <button type="button" class="az-search-hist-main" data-hist-idx="${idx}">
              <span class="az-search-icon-circle">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
              </span>
              <div class="az-search-hist-texts">
                <div class="az-search-hist-title">${escapeHtml(item.title)}</div>
                <div class="az-search-hist-sub">${sub}</div>
              </div>
            </button>
            <button type="button" class="az-search-hist-del" data-hist-del="${idx}" title="Remover do histórico" aria-label="Remover do histórico">✕</button>
          </div>
        `;
      })
      .join("");

    listEl.querySelectorAll("[data-hist-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.getAttribute("data-hist-idx"), 10);
        const item = history[idx];
        if (item) selectDestination2D(item);
      });
    });

    listEl.querySelectorAll("[data-hist-del]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute("data-hist-del"), 10);
        removeFromSearchHistory(idx);
        renderSearchHistory(listEl, opts);
      });
    });
  }

  function renderResultsList(listEl, results, onSelect, opts) {
    if (!listEl) return;
    const isLoading = Boolean(opts && opts.loading);
    const emptyMsg = (opts && opts.emptyMsg) || "Nenhum endereço encontrado.";
    const query = (opts && opts.query) || "";
    const qNorm = normText(query);

    if (!results.length) {
      listEl.innerHTML = isLoading
        ? `<div class="az-hybrid-loading">Buscando ruas...</div>`
        : `<div class="az-hybrid-empty">${escapeHtml(emptyMsg)}</div>`;
      return;
    }

    const hasExact = results.some((r) => r.isExactMatch || (qNorm && normText(r.title).includes(qNorm)));
    const didYouMeanHtml = !hasExact && results[0]
      ? `<button type="button" class="az-search-didyoumean" data-didyoumean="0">Você quis dizer: <strong>${escapeHtml(results[0].title)}</strong>?</button>`
      : "";

    listEl.innerHTML =
      didYouMeanHtml +
      results
        .map((it, idx) => {
          const badgeHtml = it.badge
            ? `<span class="az-bpm-badge">${escapeHtml(it.badge)}</span>`
            : "";
          const distHtml = Number.isFinite(it.distKm)
            ? `<span class="az-hybrid-dist">${formatDistKm(it.distKm)}</span>`
            : "";
          const saved = isPlaceSaved(it);
          return `
            <div class="az-search-res-row">
              <button type="button" class="az-search-res-item az-hybrid-res-item" data-hyb-idx="${idx}" data-sr="${idx}">
                <span class="az-search-icon-circle">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                </span>
                <div class="az-hybrid-res-texts">
                  <div class="az-hybrid-row-top">
                    <span class="az-hybrid-title">${escapeHtml(it.title)}</span>
                    ${badgeHtml}
                  </div>
                  <div class="az-hybrid-row-sub">
                    <span>${escapeHtml(it.subtitle || it.category || "Local")}</span>
                    ${distHtml}
                  </div>
                </div>
              </button>
              <button type="button" class="az-search-res-save-btn ${saved ? "is-saved" : ""}" data-res-save="${idx}">${saved ? "Salvo" : "Salvar"}</button>
            </div>
          `;
        })
        .join("") +
      (isLoading ? `<div class="az-hybrid-loading">Buscando mais ruas...</div>` : "");

    const dymBtn = listEl.querySelector("[data-didyoumean]");
    if (dymBtn) {
      dymBtn.addEventListener("click", () => {
        if (results[0]) onSelect(results[0]);
      });
    }

    listEl.querySelectorAll("[data-hyb-idx]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.getAttribute("data-hyb-idx"), 10);
        if (results[idx]) onSelect(results[idx]);
      });
    });

    listEl.querySelectorAll("[data-res-save]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute("data-res-save"), 10);
        const item = results[idx];
        if (!item) return;
        const nowSaved = toggleSavedPlace(item);
        btn.classList.toggle("is-saved", nowSaved);
        btn.textContent = nowSaved ? "Salvo" : "Salvar";
        if (activeDest && findSavedIndex(activeDest) !== -1 === nowSaved) {
          syncDestCardSaveBtn();
        }
      });
    });
  }

  /* ==================== MENU HAMBÚRGUER ==================== */
  function closeHamburgerMenu() {
    const menu = document.getElementById("azSearchHamburgerMenu");
    const btn = document.getElementById("azSearchHamburgerBtn");
    if (menu) menu.style.display = "none";
    if (btn) {
      btn.classList.remove("is-active");
      btn.setAttribute("aria-expanded", "false");
    }
  }

  function renderHamburgerRoot() {
    const menu = document.getElementById("azSearchHamburgerMenu");
    if (!menu) return;
    const savedCount = getSavedPlaces().length;
    const histCount = getSearchHistory().length;

    menu.innerHTML = `
      <button type="button" class="az-search-menu-item" id="azMenuSavedPlacesBtn">
        <span class="az-search-menu-item-left">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
          <span>Locais salvos</span>
        </span>
        <span class="az-search-menu-count">${savedCount}</span>
      </button>
      <button type="button" class="az-search-menu-item" id="azMenuHistoryBtn">
        <span class="az-search-menu-item-left">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>
          <span>Histórico de buscas</span>
        </span>
        <span class="az-search-menu-count">${histCount}</span>
      </button>
      <button type="button" class="az-search-menu-item" id="azMenuShareCurrentBtn">
        <span class="az-search-menu-item-left">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          <span>Compartilhar local atual</span>
        </span>
      </button>
    `;

    document.getElementById("azMenuSavedPlacesBtn").addEventListener("click", renderHamburgerSavedView);
    document.getElementById("azMenuHistoryBtn").addEventListener("click", renderHamburgerHistoryView);
    document.getElementById("azMenuShareCurrentBtn").addEventListener("click", () => {
      const gps = getCurrentGps();
      shareLocation({
        title: "Local atual (AZIMUTE)",
        subtitle: "Posição GPS/Mapa",
        lat: gps.lat,
        lng: gps.lng
      });
      closeHamburgerMenu();
    });
  }

  function renderHamburgerSavedView() {
    const menu = document.getElementById("azSearchHamburgerMenu");
    if (!menu) return;
    const saved = getSavedPlaces();

    menu.innerHTML = `
      <div class="az-search-menu-subhead">
        <span>Locais salvos (${saved.length})</span>
        <button type="button" class="az-search-menu-back" id="azMenuBackRootBtn">Voltar</button>
      </div>
      ${
        saved.length
          ? saved
              .map((s, idx) => `
                <div class="az-search-hist-item">
                  <button type="button" class="az-search-hist-main" data-saved-focus="${idx}">
                    <div class="az-search-hist-texts">
                      <div class="az-search-hist-title">${escapeHtml(s.title)}</div>
                      <div class="az-search-hist-sub">${escapeHtml(s.subtitle || `${Number(s.lat).toFixed(4)}, ${Number(s.lng).toFixed(4)}`)}</div>
                    </div>
                  </button>
                  <button type="button" class="az-search-res-save-btn" data-saved-share="${idx}" style="padding:4px 7px;">Compart.</button>
                  <button type="button" class="az-search-hist-del" data-saved-del="${idx}" title="Remover" aria-label="Remover">✕</button>
                </div>
              `)
              .join("")
          : `<div style="font-size:11px;color:#8E8A7E;padding:8px;">Nenhum local salvo ainda.</div>`
      }
    `;

    document.getElementById("azMenuBackRootBtn").addEventListener("click", renderHamburgerRoot);
    menu.querySelectorAll("[data-saved-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.getAttribute("data-saved-focus"), 10);
        if (saved[idx]) {
          closeHamburgerMenu();
          selectDestination2D(saved[idx]);
        }
      });
    });
    menu.querySelectorAll("[data-saved-share]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute("data-saved-share"), 10);
        if (saved[idx]) shareLocation(saved[idx]);
      });
    });
    menu.querySelectorAll("[data-saved-del]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute("data-saved-del"), 10);
        removeSavedPlace(idx);
        renderHamburgerSavedView();
        syncDestCardSaveBtn();
      });
    });
  }

  function renderHamburgerHistoryView() {
    const menu = document.getElementById("azSearchHamburgerMenu");
    if (!menu) return;
    const hist = getSearchHistory();

    menu.innerHTML = `
      <div class="az-search-menu-subhead">
        <span>Histórico de buscas (${hist.length})</span>
        <button type="button" class="az-search-menu-back" id="azMenuBackRootBtn">Voltar</button>
      </div>
      ${
        hist.length
          ? hist
              .map((h, idx) => `
                <div class="az-search-hist-item">
                  <button type="button" class="az-search-hist-main" data-hmenu-focus="${idx}">
                    <div class="az-search-hist-texts">
                      <div class="az-search-hist-title">${escapeHtml(h.title)}</div>
                      <div class="az-search-hist-sub">${escapeHtml(h.subtitle || `${Number(h.lat).toFixed(4)}, ${Number(h.lng).toFixed(4)}`)}</div>
                    </div>
                  </button>
                  <button type="button" class="az-search-hist-del" data-hmenu-del="${idx}" title="Remover" aria-label="Remover">✕</button>
                </div>
              `)
              .join("")
          : `<div style="font-size:11px;color:#8E8A7E;padding:8px;">Histórico vazio.</div>`
      }
    `;

    document.getElementById("azMenuBackRootBtn").addEventListener("click", renderHamburgerRoot);
    menu.querySelectorAll("[data-hmenu-focus]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = parseInt(btn.getAttribute("data-hmenu-focus"), 10);
        if (hist[idx]) {
          closeHamburgerMenu();
          selectDestination2D(hist[idx]);
        }
      });
    });
    menu.querySelectorAll("[data-hmenu-del]").forEach((btn) => {
      btn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute("data-hmenu-del"), 10);
        removeFromSearchHistory(idx);
        renderHamburgerHistoryView();
        const inp = document.getElementById("azMapAddressInput");
        const lst = document.getElementById("azAddressResultsList");
        if (inp && lst && !(inp.value || "").trim()) {
          renderSearchHistory(lst, { limit: HISTORY_VISIBLE });
        }
      });
    });
  }

  function toggleHamburgerMenu() {
    const menu = document.getElementById("azSearchHamburgerMenu");
    const btn = document.getElementById("azSearchHamburgerBtn");
    if (!menu || !btn) return;
    const isOpen = menu.style.display !== "none";
    if (isOpen) {
      closeHamburgerMenu();
    } else {
      renderHamburgerRoot();
      menu.style.display = "flex";
      btn.classList.add("is-active");
      btn.setAttribute("aria-expanded", "true");
    }
  }

  /* ==================== CARTÃO DE DESTINO 2D ==================== */
  function syncDestCardSaveBtn() {
    const btn = document.getElementById("azDestBtnSave");
    const lbl = document.getElementById("azDestBtnSaveLabel");
    if (!btn || !lbl || !activeDest) return;
    const saved = isPlaceSaved(activeDest);
    btn.classList.toggle("is-saved", saved);
    lbl.textContent = saved ? "Salvo" : "Salvar";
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
        <button type="button" class="az-dest-card-close" id="azDestCardClose" title="Fechar destino">✕</button>
      </div>
      <div class="az-dest-card-meta">
        <span id="azDestCardVectorText" class="az-dest-vector-text">-- km • Azimute --°</span>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="az-dest-vector-btn" id="azDestBtnFachada">Fachada</button>
          <button type="button" class="az-dest-vector-btn" id="azDestVectorToggle">Vetor Offline</button>
        </div>
      </div>
      <div class="az-dest-card-actions">
        <button type="button" class="az-dest-action-item is-primary" id="azDestBtnMaps">
          <span class="az-dest-action-circle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><polygon points="3 11 22 2 13 21 11 13 3 11"/></svg>
          </span>
          <span class="az-dest-action-label">Maps</span>
        </button>
        <button type="button" class="az-dest-action-item is-primary" id="azDestBtnWaze">
          <span class="az-dest-action-circle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M12 2C8 2 5 5 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-4-3-7-7-7z"/><circle cx="12" cy="9" r="2.5"/></svg>
          </span>
          <span class="az-dest-action-label">Waze</span>
        </button>
        <button type="button" class="az-dest-action-item" id="azDestBtnSave">
          <span class="az-dest-action-circle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
          </span>
          <span class="az-dest-action-label" id="azDestBtnSaveLabel">Salvar</span>
        </button>
        <button type="button" class="az-dest-action-item" id="azDestBtnCenter">
          <span class="az-dest-action-circle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/><line x1="2" y1="12" x2="5" y2="12"/><line x1="19" y1="12" x2="22" y2="12"/></svg>
          </span>
          <span class="az-dest-action-label">Centralizar</span>
        </button>
        <button type="button" class="az-dest-action-item" id="azDestBtnShare">
          <span class="az-dest-action-circle">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/></svg>
          </span>
          <span class="az-dest-action-label">Compartilhar</span>
        </button>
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
    document.getElementById("azDestBtnSave").addEventListener("click", () => {
      if (!activeDest) return;
      toggleSavedPlace(activeDest);
      syncDestCardSaveBtn();
    });
    document.getElementById("azDestBtnCenter").addEventListener("click", () => {
      if (!activeDest) return;
      const map = getActiveMapInstance();
      if (map && typeof map.flyTo === "function") {
        map.flyTo({ center: [activeDest.lng, activeDest.lat], zoom: 17, pitch: 0, essential: true });
      }
    });
    document.getElementById("azDestBtnShare").addEventListener("click", () => {
      if (!activeDest) return;
      shareLocation(activeDest);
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

  function resetSearchInputState() {
    clearTimeout(localInputTimer);
    clearTimeout(onlineTimer);
    if (onlineAbort) {
      try { onlineAbort.abort(); } catch (_) {}
    }
    activeSearchSeq += 1;
    currentSearchQuery = "";
    closeHamburgerMenu();

    ["azMapAddressInput", "azGeoSearchInput"].forEach((id) => {
      const inp = document.getElementById(id);
      if (inp) {
        inp.value = "";
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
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

    saveToSearchHistory(activeDest);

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

    syncDestCardSaveBtn();
    vectorEnabled = typeof navigator !== "undefined" && navigator.onLine === false;
    document.getElementById("azDestVectorToggle").classList.toggle("is-active", vectorEnabled);
    card.classList.remove("hidden");

    updateDestVectorTelemetry();
    syncOfflineVectorLine();

    if (gpsInterval) clearInterval(gpsInterval);
    gpsInterval = setInterval(updateDestVectorTelemetry, 2000);

    const ov = document.getElementById("azMapSearchOverlay");
    if (ov) ov.classList.remove("is-open");
    const tog = document.getElementById("azHudSearchToggleBtn");
    if (tog) tog.classList.remove("is-active");
    closeHamburgerMenu();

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
    resetSearchInputState();
  }

  function wireHybridInput(inputEl, listEl) {
    if (!inputEl || !listEl || inputEl.dataset.azHybridWired === "1") return;
    inputEl.dataset.azHybridWired = "1";

    inputEl.addEventListener("input", () => {
      clearTimeout(localInputTimer);
      clearTimeout(onlineTimer);
      if (onlineAbort) {
        try { onlineAbort.abort(); } catch (_) {}
      }
      const seq = ++activeSearchSeq;
      const q = (inputEl.value || "").trim();
      currentSearchQuery = q;

      if (q.length === 0) {
        renderSearchHistory(listEl, { limit: HISTORY_VISIBLE });
        return;
      }

      if (q.length < MIN_QUERY_LEN) {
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
        try {
          const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
          if (plug && typeof plug.searchOfflineQthIndex === "function" && q.length >= 3) {
            const natSearch = await plug.searchOfflineQthIndex({ query: q, limit: 8 }).catch(() => null);
            if (seq !== activeSearchSeq) return;
            if (natSearch && natSearch.available && Array.isArray(natSearch.items) && natSearch.items.length) {
              const gps = getCurrentGps();
              const seenLocal = new Set(localHits.map((x) => `${normText(x.title)}_${x.lat.toFixed(4)}`));
              natSearch.items.forEach((it) => {
                const lt = Number(it.lat), ln = Number(it.lng);
                if (!it.title || !Number.isFinite(lt) || !Number.isFinite(ln)) return;
                const key = `${normText(it.title)}_${lt.toFixed(4)}`;
                if (seenLocal.has(key)) return;
                seenLocal.add(key);
                const distKm = haversineKm(gps.lat, gps.lng, lt, ln);
                localHits.push({
                  title: String(it.title).trim(),
                  subtitle: [it.suburb, it.city].filter(Boolean).join(" • "),
                  lat: lt,
                  lng: ln,
                  badge: resolveBadge(`${it.title} ${it.suburb || ""}`, "", lt, ln),
                  category: "Logradouro",
                  distKm,
                  score: 70 - Math.min(18, distKm * 0.45),
                  isExactMatch: false,
                  fuzzyDist: 1,
                  source: "sqlite-offline"
                });
              });
              localHits.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.distKm || 0) - (b.distKm || 0));
            }
          }
        } catch (_) {}
        const shouldQueryOnline = isOnline && q.length >= MIN_QUERY_LEN;

        renderResultsList(listEl, localHits, selectDestination2D, {
          loading: shouldQueryOnline && localHits.length < 3,
          query: q,
          emptyMsg: isOnline ? "Buscando endereços..." : "Nenhum local encontrado na base offline."
        });

        // 2. Complemento automático online (Photon + Nominatim, 180 ms)
        if (shouldQueryOnline) {
          onlineTimer = setTimeout(async () => {
            if (seq !== activeSearchSeq) return;
            try {
              const onlineHits = await queryOnlineAutocomplete(q);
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
              merged.sort((a, b) => (b.score || 0) - (a.score || 0) || (a.distKm || 0) - (b.distKm || 0));
              renderResultsList(listEl, merged.slice(0, 8), selectDestination2D, {
                loading: false,
                query: q,
                emptyMsg: "Nenhum endereço encontrado na RMBH."
              });
            } catch (err) {
              if (err && err.name === "AbortError") return;
              if (seq !== activeSearchSeq) return;
              renderResultsList(listEl, localHits, selectDestination2D, {
                loading: false,
                query: q,
                emptyMsg: "Nenhum endereço encontrado."
              });
            }
          }, ONLINE_DEBOUNCE_MS);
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

    const hamBtn = document.getElementById("azSearchHamburgerBtn");
    if (hamBtn && !hamBtn.dataset.azHamWired) {
      hamBtn.dataset.azHamWired = "1";
      hamBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        toggleHamburgerMenu();
      });
    }

    const closeSearchOverlay = () => {
      const ov = document.getElementById("azMapSearchOverlay");
      const tog = document.getElementById("azHudSearchToggleBtn");
      const inp = document.getElementById("azMapAddressInput");
      if (ov) ov.classList.remove("is-open");
      if (tog) tog.classList.remove("is-active");
      closeHamburgerMenu();
      if (inp && typeof inp.blur === "function") inp.blur();
    };

    const closeSearchBtn = document.getElementById("azCloseAddressSearchBtn");
    if (closeSearchBtn && !closeSearchBtn.dataset.azHybClear) {
      closeSearchBtn.dataset.azHybClear = "1";
      closeSearchBtn.addEventListener("click", (ev) => {
        ev.stopPropagation();
        const inp = document.getElementById("azMapAddressInput");
        const lst = document.getElementById("azAddressResultsList");
        const hasText = inp && (inp.value || "").trim().length > 0;
        if (hasText) {
          resetSearchInputState();
          if (lst) renderSearchHistory(lst, { limit: HISTORY_VISIBLE });
          if (inp) inp.focus();
          return;
        }
        closeSearchOverlay();
      });
    }

    if (typeof document !== "undefined" && !document._azSearchOutsideBound) {
      document._azSearchOutsideBound = true;
      document.addEventListener("pointerdown", (ev) => {
        const ov = document.getElementById("azMapSearchOverlay");
        if (!ov || !ov.classList.contains("is-open")) return;
        const tog = document.getElementById("azHudSearchToggleBtn");
        const target = ev.target;
        if (
          ov.contains(target) ||
          (tog && tog.contains(target)) ||
          (target && target.closest && target.closest("#azTacticalLandscapeKb, #azTacticalKeyboard, #azMapSearchOverlay, #azHudSearchToggleBtn, .az-tkb-wrap, .az-tkb-rows-wrap, .az-tkb-key, .az-tkb-sug-btn, .az-tactical-kb, [data-az-kb]"))
        ) return;
        closeSearchOverlay();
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
    normPlain,
    levenshtein,
    buildLocalCandidates,
    selectDestination2D,
    clearActiveDestination,
    resetSearchInputState,
    renderSearchHistory,
    getSearchHistory,
    saveToSearchHistory,
    removeFromSearchHistory,
    getSavedPlaces,
    toggleSavedPlace,
    shareLocation
  };
})(typeof window !== "undefined" ? window : globalThis);
