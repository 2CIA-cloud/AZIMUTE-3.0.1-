/* AZIMUTE — Bloco 6: Planejamento de Turno, Importacao de Mandados, Aba ALVOS, Multiplos Alfinetes, Radar de Proximidade NEXO e Itinerario Logico */
(function initAzAlvosTurno(global) {
  "use strict";

  const doc = global.document;
  const TARGETS_KEY = "az_alvos_targets_v1";
  const RADAR_CFG_KEY = "az_alvos_radar_cfg_v1";
  const ITINERARY_KEY = "az_alvos_last_itinerary_v1";

  const PIN_TYPE_META = {
    principal: { label: "Endereco Principal", color: "#EF4444", short: "PRINC" },
    trabalho: { label: "Trabalho", color: "#38BDF8", short: "TRAB" },
    familiar: { label: "Vinculo Familiar", color: "#C5A869", short: "FAM" },
    ex: { label: "Ex-Companheiro(a)", color: "#F59E0B", short: "EX" },
    expedicao: { label: "Cidade Expedicao", color: "#A78BFA", short: "EXPED" }
  };

  const STATUS_META = {
    ativo: { label: "Ativo", bg: "#1A1010", color: "#FCA5A5", border: "#EF4444" },
    sem_exito: { label: "Sem exito", bg: "#1E190C", color: "#FBBF24", border: "#C5A869" },
    capturado: { label: "Capturado", bg: "#0B1910", color: "#4ADE80", border: "#4ADE80" }
  };

  // Centroides offline de referencia em MG / RMBH quando geocodificador Nominatim estiver sem rede
  const OFFLINE_MG_CENTROIDS = [
    { keys: ["barro preto", "lourdes", "centro", "savassi", "funcionarios", "av. amazonas", "augusto de lima"], lat: -19.9227, lng: -43.9451 },
    { keys: ["prado", "gutierrez", "calafate", "rua platina"], lat: -19.9255, lng: -43.9634 },
    { keys: ["gameleira", "nova suica", "cabana"], lat: -19.9325, lng: -43.9875 },
    { keys: ["antonio carlos", "sao francisco", "pampulha", "liberdade", "jaragua"], lat: -19.8634, lng: -43.9652 },
    { keys: ["venda nova", "vilarinho", "justinopolis"], lat: -19.8142, lng: -43.9685 },
    { keys: ["barreiro", "olinto meireles", "milionarios"], lat: -19.9754, lng: -44.0172 },
    { keys: ["flores", "floresta", "santa efigenia", "andadas", "andradas"], lat: -19.9182, lng: -43.9205 },
    { keys: ["contagem", "eldorado", "industrial", "ceasa"], lat: -19.9385, lng: -44.0539 },
    { keys: ["betim", "marco tulio"], lat: -19.9677, lng: -44.1984 },
    { keys: ["ribeirao das neves"], lat: -19.7669, lng: -44.0867 },
    { keys: ["santa luzia", "sao benedito"], lat: -19.7697, lng: -43.8514 },
    { keys: ["sabara"], lat: -19.8842, lng: -43.8069 },
    { keys: ["vespasiano"], lat: -19.6919, lng: -43.9233 },
    { keys: ["lagoa santa"], lat: -19.6272, lng: -43.8897 },
    { keys: ["juiz de fora"], lat: -21.7642, lng: -43.3503 },
    { keys: ["uberlandia"], lat: -18.9186, lng: -48.2772 },
    { keys: ["montes claros"], lat: -16.7282, lng: -43.8578 },
    { keys: ["belo horizonte", "bh"], lat: -19.9167, lng: -43.9345 }
  ];

  const DEFAULT_RADAR_CFG = {
    enabled: true,
    radiusM: 600,
    includeFutureShifts: true,
    voiceAlert: true
  };

  let mapMarkers = [];
  let selectedIdsForItinerary = new Set();
  const alertedPinTimestamps = {};
  let radarUnsub = null;
  let activeDossierId = null;

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function safeParse(raw, fallback) {
    try {
      const p = JSON.parse(raw);
      return p != null ? p : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function loadTargets() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(TARGETS_KEY) : "";
      const arr = raw ? safeParse(raw, []) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function saveTargets(list) {
    try {
      if (global.localStorage) global.localStorage.setItem(TARGETS_KEY, JSON.stringify(list || []));
      return true;
    } catch (_) {
      return false;
    }
  }

  function loadRadarCfg() {
    try {
      const raw = global.localStorage ? global.localStorage.getItem(RADAR_CFG_KEY) : "";
      const obj = raw ? safeParse(raw, {}) : {};
      return Object.assign({}, DEFAULT_RADAR_CFG, obj);
    } catch (_) {
      return Object.assign({}, DEFAULT_RADAR_CFG);
    }
  }

  function saveRadarCfg(patch) {
    const next = Object.assign(loadRadarCfg(), patch || {});
    try {
      if (global.localStorage) global.localStorage.setItem(RADAR_CFG_KEY, JSON.stringify(next));
    } catch (_) {}
    return next;
  }

  function haversineMeters(lat1, lng1, lat2, lng2) {
    const R = 6371000;
    const toRad = Math.PI / 180;
    const dLat = (lat2 - lat1) * toRad;
    const dLng = (lng2 - lng1) * toRad;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function normalizePinType(rawType) {
    const t = String(rawType || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/trab|empreg|servic|comerc/.test(t)) return "trabalho";
    if (/ex|ex-/.test(t)) return "ex";
    if (/fam|mae|pai|irma|conj|espos|parent/.test(t)) return "familiar";
    if (/exped|origem|comarca|forum/.test(t)) return "expedicao";
    return "principal";
  }

  function normalizeStatus(rawStatus) {
    const s = String(rawStatus || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (/capt|pres|cumpr/.test(s)) return "capturado";
    if (/sem_?exito|nao_?localiz|negativ/.test(s)) return "sem_exito";
    return "ativo";
  }

  function lookupOfflineCentroid(addressStr) {
    const q = String(addressStr || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    if (!q) return null;
    for (let i = 0; i < OFFLINE_MG_CENTROIDS.length; i++) {
      const entry = OFFLINE_MG_CENTROIDS[i];
      if (entry.keys.some(function (k) { return q.indexOf(k) >= 0; })) {
        // Pequeno hash deterministico para nao empilhar multiplos enderecos da mesma regiao no mesmo pixel
        let h = 0;
        for (let c = 0; c < q.length; c++) h = ((h * 31) + q.charCodeAt(c)) % 997;
        const jLat = ((h % 19) - 9) * 0.00045;
        const jLng = (((Math.floor(h / 19)) % 19) - 9) * 0.00045;
        return { lat: Number((entry.lat + jLat).toFixed(6)), lng: Number((entry.lng + jLng).toFixed(6)), source: "offline_centroid" };
      }
    }
    return null;
  }

  async function geocodeAddress(addressStr) {
    const clean = String(addressStr || "").trim();
    if (!clean) return null;
    const isOnline = global.navigator ? global.navigator.onLine !== false : true;
    if (isOnline && typeof global.fetch === "function") {
      try {
        const ctrl = typeof AbortController === "function" ? new AbortController() : null;
        const t = ctrl ? setTimeout(function () { ctrl.abort(); }, 4500) : null;
        const url = "https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=" + encodeURIComponent(clean + ", Minas Gerais, Brasil");
        const resp = await global.fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
        if (t) clearTimeout(t);
        if (resp && resp.ok) {
          const arr = await resp.json().catch(function () { return []; });
          if (Array.isArray(arr) && arr[0] && arr[0].lat && arr[0].lon) {
            return { lat: Number(arr[0].lat), lng: Number(arr[0].lon), source: "nominatim" };
          }
        }
      } catch (_) {}
    }
    return lookupOfflineCentroid(clean);
  }

  function normalizeTargetRecord(raw) {
    const r = raw || {};
    const id = String(r.id || ("alvo_" + Date.now().toString(36) + "_" + Math.floor(Math.random() * 9999)));
    const pins = [];
    const seenKeys = new Set();

    function pushPin(tipo, endereco, lat, lng, label) {
      const addr = String(endereco || "").trim();
      const hasCoords = typeof lat === "number" && Number.isFinite(lat) && typeof lng === "number" && Number.isFinite(lng);
      if (!addr && !hasCoords) return;
      const nType = normalizePinType(tipo);
      const dedupeKey = nType + "::" + addr.toLowerCase();
      if (seenKeys.has(dedupeKey)) return;
      seenKeys.add(dedupeKey);
      pins.push({
        pinId: id + "_" + pins.length,
        tipo: nType,
        label: String(label || (PIN_TYPE_META[nType] && PIN_TYPE_META[nType].label) || "Endereco"),
        endereco: addr || (hasCoords ? (lat.toFixed(5) + ", " + lng.toFixed(5)) : ""),
        lat: hasCoords ? Number(lat) : null,
        lng: hasCoords ? Number(lng) : null,
        geoSource: hasCoords ? "provided" : ""
      });
    }

    if (Array.isArray(r.enderecos)) {
      r.enderecos.forEach(function (e) {
        if (typeof e === "string") pushPin("principal", e);
        else if (e && typeof e === "object") {
          pushPin(e.tipo || e.type, e.endereco || e.address || e.logradouro, Number(e.lat), Number(e.lng), e.label);
        }
      });
    }
    if (r.enderecoPrincipal || r.endereco) pushPin("principal", r.enderecoPrincipal || r.endereco, Number(r.lat), Number(r.lng));
    if (r.enderecoTrabalho || r.trabalho) pushPin("trabalho", r.enderecoTrabalho || r.trabalho);
    if (r.enderecoFamiliar || r.vinculoFamiliar || r.familiar) pushPin("familiar", r.enderecoFamiliar || r.vinculoFamiliar || r.familiar);
    if (r.enderecoEx || r.ex) pushPin("ex", r.enderecoEx || r.ex);
    if (r.cidadeExpedicao) pushPin("expedicao", r.cidadeExpedicao);

    const tels = Array.isArray(r.telefones)
      ? r.telefones.map(function (t) { return String(t || "").trim(); }).filter(Boolean)
      : (r.telefone ? String(r.telefone).split(/[;,]/).map(function (x) { return x.trim(); }).filter(Boolean) : []);

    const diligencias = Array.isArray(r.diligencias) ? r.diligencias.slice() : [];

    return {
      id: id,
      nome: String(r.nome || r.alvo || "ALVO SEM NOME").trim(),
      alcunha: String(r.alcunha || "").trim(),
      documentos: String(r.documentos || r.cpf || r.rg || "").trim(),
      crime: String(r.crime || r.tipificacao || r.artigo || "Mandado de Prisao").trim(),
      mandadoNumero: String(r.mandadoNumero || r.processo || r.bnmp || "").trim(),
      dataExpedicao: String(r.dataExpedicao || r.data_expedicao || "").trim(),
      cidadeExpedicao: String(r.cidadeExpedicao || r.cidade_expedicao || "").trim(),
      telefones: tels,
      fotoDataUrl: String(r.fotoDataUrl || r.foto || "").trim(),
      status: normalizeStatus(r.status),
      turno: String(r.turno || "atual").toLowerCase(),
      pins: pins,
      diligencias: diligencias,
      updatedAt: new Date().toISOString()
    };
  }

  async function importWarrantsJson(rawInput, opts) {
    const o = opts || {};
    let parsed = typeof rawInput === "string" ? safeParse(rawInput.trim(), null) : rawInput;
    if (!parsed) return { ok: false, reason: "invalid_json", importedCount: 0, geocodedPins: 0 };

    const rawItems = Array.isArray(parsed)
      ? parsed
      : (Array.isArray(parsed.mandados) ? parsed.mandados : (Array.isArray(parsed.targets) ? parsed.targets : (Array.isArray(parsed.alvos) ? parsed.alvos : [parsed])));

    const existing = loadTargets();
    let importedCount = 0;
    let geocodedPins = 0;

    for (let i = 0; i < rawItems.length; i++) {
      const rec = normalizeTargetRecord(rawItems[i]);
      if (!rec.nome) continue;
      for (let p = 0; p < rec.pins.length; p++) {
        const pin = rec.pins[p];
        if ((typeof pin.lat !== "number" || typeof pin.lng !== "number") && pin.endereco) {
          const geo = o.skipNetworkGeocode ? lookupOfflineCentroid(pin.endereco) : await geocodeAddress(pin.endereco);
          if (geo && Number.isFinite(geo.lat) && Number.isFinite(geo.lng)) {
            pin.lat = geo.lat;
            pin.lng = geo.lng;
            pin.geoSource = geo.source || "geocoded";
            geocodedPins++;
          }
        }
      }
      const existingIdx = existing.findIndex(function (x) {
        return (rec.mandadoNumero && x.mandadoNumero && x.mandadoNumero === rec.mandadoNumero) || x.nome.toUpperCase() === rec.nome.toUpperCase();
      });
      if (existingIdx >= 0) {
        rec.id = existing[existingIdx].id;
        if (!rec.diligencias.length && Array.isArray(existing[existingIdx].diligencias)) {
          rec.diligencias = existing[existingIdx].diligencias;
        }
        existing[existingIdx] = rec;
      } else {
        existing.unshift(rec);
      }
      importedCount++;
    }

    saveTargets(existing);
    selectedIdsForItinerary = new Set(existing.filter(function (x) { return x.status !== "capturado"; }).map(function (x) { return x.id; }));
    renderTargetsList();
    syncMapMarkers();
    if (typeof global.showToast === "function" && importedCount > 0) {
      global.showToast(importedCount + " mandado(s) importado(s) • " + geocodedPins + " ponto(s) geocodificado(s).");
    }
    return { ok: importedCount > 0, importedCount: importedCount, geocodedPins: geocodedPins, targets: existing };
  }

  function updateTargetStatus(targetId, nextStatus) {
    const list = loadTargets();
    const target = list.find(function (t) { return t.id === targetId; });
    if (!target) return null;
    target.status = normalizeStatus(nextStatus);
    target.updatedAt = new Date().toISOString();
    saveTargets(list);
    renderTargetsList();
    syncMapMarkers();
    if (activeDossierId === targetId) openDossierModal(targetId);
    return target;
  }

  function addDiligenceNote(targetId, noteText) {
    const txt = String(noteText || "").trim();
    if (!txt) return null;
    const list = loadTargets();
    const target = list.find(function (t) { return t.id === targetId; });
    if (!target) return null;
    const now = new Date();
    const qth = String(global.azLatestTrustedQth || global.hudCurrentStreet || "Campo").trim();
    target.diligencias = Array.isArray(target.diligencias) ? target.diligencias : [];
    target.diligencias.unshift({
      id: "dil_" + Date.now().toString(36),
      at: now.toLocaleDateString("pt-BR") + " " + now.toTimeString().slice(0, 5),
      qth: qth,
      note: txt
    });
    target.updatedAt = now.toISOString();
    saveTargets(list);
    renderTargetsList();
    if (activeDossierId === targetId) openDossierModal(targetId);
    return target;
  }

  function deleteTarget(targetId) {
    const next = loadTargets().filter(function (t) { return t.id !== targetId; });
    saveTargets(next);
    selectedIdsForItinerary.delete(targetId);
    renderTargetsList();
    syncMapMarkers();
    closeDossierModal();
    return next;
  }

  /* ==================== MULTIPLOS ALFINETES NO MAPA ==================== */
  function clearMapMarkers() {
    mapMarkers.forEach(function (m) {
      try { m.remove(); } catch (_) {}
    });
    mapMarkers = [];
  }

  function createTargetPinElement(target, pin) {
    const meta = PIN_TYPE_META[pin.tipo] || PIN_TYPE_META.principal;
    const el = doc.createElement("button");
    el.type = "button";
    el.className = "az-alvo-map-pin";
    el.setAttribute("data-alvo-id", target.id);
    el.setAttribute("data-pin-tipo", pin.tipo);
    el.setAttribute("aria-label", target.nome + " - " + meta.label);
    el.title = target.nome + " (" + meta.label + ")";
    el.style.cssText = [
      "display:inline-flex;align-items:center;gap:4px;padding:3px 7px;border-radius:999px;",
      "background:#0D0D0D;border:2px solid " + meta.color + ";color:#FFFFFF;",
      "font-family:'JetBrains Mono',monospace;font-size:9.5px;font-weight:900;",
      "box-shadow:0 3px 10px rgba(0,0,0,0.85);cursor:pointer;white-space:nowrap;"
    ].join("");
    el.innerHTML =
      '<span style="width:7px;height:7px;border-radius:50%;background:' + meta.color + ';display:inline-block;flex-shrink:0;"></span>' +
      '<span>' + escapeHtml(meta.short + ": " + target.nome.split(/\s+/)[0].slice(0, 10)) + '</span>';
    el.addEventListener("click", function (ev) {
      ev.stopPropagation();
      openDossierModal(target.id);
    });
    return el;
  }

  function syncMapMarkers() {
    clearMapMarkers();
    const map = global.azGeoMap;
    const ML = global.maplibregl;
    if (!map || !ML || typeof ML.Marker !== "function") return 0;

    const includeCaptured = Boolean(doc && doc.getElementById("azAlvosShowCapturedChk") && doc.getElementById("azAlvosShowCapturedChk").checked);
    const list = loadTargets();
    let placed = 0;
    list.forEach(function (t) {
      if (!includeCaptured && t.status === "capturado") return;
      (t.pins || []).forEach(function (pin) {
        if (typeof pin.lat !== "number" || typeof pin.lng !== "number") return;
        const el = createTargetPinElement(t, pin);
        const mk = new ML.Marker({ element: el, anchor: "bottom" })
          .setLngLat([pin.lng, pin.lat])
          .addTo(map);
        mapMarkers.push(mk);
        placed++;
      });
    });
    return placed;
  }

  /* ==================== RADAR DE PROXIMIDADE NEXO ==================== */
  function checkProximity(lat, lng, opts) {
    const o = opts || {};
    const cfg = loadRadarCfg();
    if (!cfg.enabled && !o.force) return [];
    if (typeof lat !== "number" || typeof lng !== "number" || !Number.isFinite(lat) || !Number.isFinite(lng)) return [];

    const radiusM = Number(o.radiusM || cfg.radiusM || 600);
    const includeFuture = o.includeFutureShifts !== undefined ? Boolean(o.includeFutureShifts) : Boolean(cfg.includeFutureShifts);
    const now = typeof o.nowMs === "number" ? o.nowMs : Date.now();
    const targets = loadTargets();
    const hits = [];

    targets.forEach(function (t) {
      if (!t || t.status === "capturado") return;
      if (!includeFuture && t.turno && t.turno !== "atual") return;
      (t.pins || []).forEach(function (pin) {
        if (typeof pin.lat !== "number" || typeof pin.lng !== "number") return;
        const distM = Math.round(haversineMeters(lat, lng, pin.lat, pin.lng));
        if (distM <= radiusM) {
          const coolKey = t.id + "::" + pin.pinId;
          const lastAt = alertedPinTimestamps[coolKey] || 0;
          const cooldownExpired = o.ignoreCooldown || (now - lastAt >= 10 * 60000);
          hits.push({
            targetId: t.id,
            nome: t.nome,
            crime: t.crime,
            turno: t.turno,
            pinTipo: pin.tipo,
            pinLabel: (PIN_TYPE_META[pin.tipo] && PIN_TYPE_META[pin.tipo].label) || pin.label,
            endereco: pin.endereco,
            distanceM: distM,
            notified: cooldownExpired
          });
          if (cooldownExpired) {
            alertedPinTimestamps[coolKey] = now;
          }
        }
      });
    });

    hits.sort(function (a, b) { return a.distanceM - b.distanceM; });
    const toSpeak = hits.filter(function (h) { return h.notified; });
    if (toSpeak.length > 0 && o.silent !== true) {
      const top = toSpeak[0];
      const msg = "Radar NOMAD: alvo ativo " + top.nome + " (" + top.pinLabel + ") a " + top.distanceM + " metros. " + top.crime + ".";
      if (typeof global.showToast === "function") global.showToast(msg, 6000);
      const canSpeak = !global.AzNexoOrchestrator || typeof global.AzNexoOrchestrator.shouldSpeakProactively !== "function" || global.AzNexoOrchestrator.shouldSpeakProactively("shift");
      if (canSpeak && cfg.voiceAlert && global.AzVoiceTactical && typeof global.AzVoiceTactical.speakDynamic === "function") {
        try { global.AzVoiceTactical.speakDynamic(msg); } catch (_) {}
      }
      renderRadarStatusBadge(hits);
    }
    return hits;
  }

  function renderRadarStatusBadge(hits) {
    if (!doc) return;
    const el = doc.getElementById("azAlvosRadarStatus");
    if (!el) return;
    if (!hits || !hits.length) {
      el.textContent = "RADAR NEXO: Monitorando turnos atuais e viagens sem alvo no raio.";
      el.style.color = "#B0ACA1";
      return;
    }
    const h0 = hits[0];
    el.textContent = "ALERTA PROXIMIDADE: " + h0.nome + " (" + h0.pinLabel + ") a " + h0.distanceM + "m";
    el.style.color = "#EF4444";
  }

  /* ==================== GERADOR DE ITINERARIO LOGICO ==================== */
  function buildLogicalItinerary(targetIds, startCoords) {
    const allTargets = loadTargets();
    const idSet = new Set(Array.isArray(targetIds) && targetIds.length ? targetIds : Array.from(selectedIdsForItinerary));
    const chosen = allTargets.filter(function (t) {
      return t.status !== "capturado" && (idSet.size === 0 || idSet.has(t.id));
    });

    const priorityRank = { principal: 0, trabalho: 1, familiar: 2, ex: 3, expedicao: 4 };
    const candidates = [];
    chosen.forEach(function (t) {
      const pinsWithCoords = (t.pins || []).filter(function (p) { return typeof p.lat === "number" && typeof p.lng === "number"; });
      if (!pinsWithCoords.length) return;
      pinsWithCoords.sort(function (a, b) {
        return (priorityRank[a.tipo] ?? 9) - (priorityRank[b.tipo] ?? 9);
      });
      // Inclui todos os vinculos geocodificados dos alvos selecionados ordenados logicamente por corredor
      pinsWithCoords.forEach(function (p) {
        candidates.push({
          targetId: t.id,
          nome: t.nome,
          crime: t.crime,
          pinTipo: p.tipo,
          pinLabel: (PIN_TYPE_META[p.tipo] && PIN_TYPE_META[p.tipo].label) || p.label,
          endereco: p.endereco,
          lat: p.lat,
          lng: p.lng
        });
      });
    });

    if (!candidates.length) {
      return { ok: false, stops: [], totalDistanceKm: 0, message: "Nenhum ponto geocodificado selecionado." };
    }

    let curLat = startCoords && typeof startCoords.lat === "number"
      ? startCoords.lat
      : (global.lastGpsPos && typeof global.lastGpsPos.lat === "number" ? global.lastGpsPos.lat : candidates[0].lat);
    let curLng = startCoords && typeof startCoords.lng === "number"
      ? startCoords.lng
      : (global.lastGpsPos && typeof global.lastGpsPos.lng === "number" ? global.lastGpsPos.lng : candidates[0].lng);

    const remaining = candidates.slice();
    const ordered = [];
    let totalKm = 0;

    while (remaining.length > 0) {
      let bestIdx = 0;
      let bestScore = Infinity;
      let bestDistKm = 0;
      for (let i = 0; i < remaining.length; i++) {
        const dKm = haversineMeters(curLat, curLng, remaining[i].lat, remaining[i].lng) / 1000;
        const prioPenalty = (priorityRank[remaining[i].pinTipo] ?? 3) * 0.25;
        const sc = dKm + prioPenalty;
        if (sc < bestScore) {
          bestScore = sc;
          bestIdx = i;
          bestDistKm = dKm;
        }
      }
      const picked = remaining.splice(bestIdx, 1)[0];
      totalKm += bestDistKm;
      curLat = picked.lat;
      curLng = picked.lng;
      ordered.push(Object.assign({}, picked, {
        order: ordered.length + 1,
        legDistanceKm: Number(bestDistKm.toFixed(2)),
        cumDistanceKm: Number(totalKm.toFixed(2))
      }));
    }

    const plan = { ok: true, stops: ordered, totalDistanceKm: Number(totalKm.toFixed(2)), createdAt: new Date().toISOString() };
    try {
      if (global.localStorage) global.localStorage.setItem(ITINERARY_KEY, JSON.stringify(plan));
    } catch (_) {}
    renderItineraryBox(plan);
    return plan;
  }

  /* ==================== UI ABA ALVOS & MODAL DOSSIE ==================== */
  function ensureDossierModal() {
    if (!doc) return null;
    let m = doc.getElementById("azAlvoDossierModal");
    if (m) return m;
    m = doc.createElement("div");
    m.id = "azAlvoDossierModal";
    m.setAttribute("role", "dialog");
    m.setAttribute("aria-modal", "true");
    m.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:max(10px,var(--az-safe-top,0px)) max(10px,var(--az-safe-right,0px)) max(10px,var(--az-safe-bottom,0px)) max(10px,var(--az-safe-left,0px));font-family:'JetBrains Mono',monospace;";
    m.innerHTML = [
      '<div style="width:100%;max-width:580px;max-height:90dvh;background:#161616;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;color:#F2F0EA;">',
        '<div style="background:#0D0D0D;border-bottom:1px solid #C5A869;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;gap:8px;">',
          '<h3 id="azAlvoDossierTitle" style="margin:0;font-size:14px;font-weight:900;color:#C5A869;">Dossie do Alvo</h3>',
          '<button type="button" id="azAlvoDossierCloseBtn" style="min-width:44px;min-height:44px;border-radius:9px;background:#161616;border:1px solid #3A362C;color:#FFFFFF;font-weight:900;cursor:pointer;">X</button>',
        '</div>',
        '<div id="azAlvoDossierBody" style="padding:12px;overflow-y:auto;overscroll-behavior:contain;display:flex;flex-direction:column;gap:10px;"></div>',
      '</div>'
    ].join("");
    doc.body.appendChild(m);
    doc.getElementById("azAlvoDossierCloseBtn").addEventListener("click", closeDossierModal);
    m.addEventListener("click", function (ev) { if (ev.target === m) closeDossierModal(); });
    return m;
  }

  function closeDossierModal() {
    activeDossierId = null;
    if (!doc) return false;
    const m = doc.getElementById("azAlvoDossierModal");
    if (!m) return false;
    m.style.display = "none";
    return true;
  }

  function openDossierModal(targetId) {
    if (!doc) return false;
    const t = loadTargets().find(function (x) { return x.id === targetId; });
    if (!t) return false;
    activeDossierId = targetId;
    const m = ensureDossierModal();
    const title = doc.getElementById("azAlvoDossierTitle");
    const body = doc.getElementById("azAlvoDossierBody");
    if (title) title.textContent = t.nome + (t.alcunha ? (" (" + t.alcunha + ")") : "");

    const st = STATUS_META[t.status] || STATUS_META.ativo;
    const pinsHtml = (t.pins || []).map(function (p) {
      const pm = PIN_TYPE_META[p.tipo] || PIN_TYPE_META.principal;
      const canRoute = typeof p.lat === "number" && typeof p.lng === "number";
      return '<div style="background:#0D0D0D;border:1px solid ' + pm.color + ';border-radius:8px;padding:7px 9px;display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font-size:10px;font-weight:900;color:' + pm.color + ';">' + escapeHtml(pm.label) + '</div>' +
          '<div style="font-size:11px;color:#F2F0EA;">' + escapeHtml(p.endereco || "--") + '</div>' +
        '</div>' +
        (canRoute ? ('<button type="button" class="az-alvo-route-pin-btn" data-lat="' + p.lat + '" data-lng="' + p.lng + '" data-lbl="' + escapeHtml(t.nome + " • " + pm.short) + '" data-sub="' + escapeHtml(p.endereco || "") + '" style="min-height:36px;padding:0 10px;border-radius:7px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:10px;font-weight:900;cursor:pointer;">Mapa / Rota</button>') : '') +
      '</div>';
    }).join("");

    const dilHtml = (t.diligencias || []).length
      ? t.diligencias.map(function (d) {
        return '<div style="background:#0D0D0D;border:1px solid #2A2820;border-radius:7px;padding:6px 8px;font-size:10.5px;">' +
          '<strong style="color:#C5A869;">' + escapeHtml(d.at) + ' • ' + escapeHtml(d.qth || "") + '</strong><br>' +
          '<span style="color:#E5E7EB;">' + escapeHtml(d.note) + '</span></div>';
      }).join("")
      : '<div style="font-size:10.5px;color:#9A968B;">Sem diligencias registradas ainda.</div>';

    body.innerHTML = [
      '<div style="display:flex;gap:10px;align-items:flex-start;background:#0D0D0D;border:1px solid #3A362C;border-radius:10px;padding:9px;">',
        t.fotoDataUrl ? '<img src="' + escapeHtml(t.fotoDataUrl) + '" alt="Foto Alvo" style="width:74px;height:74px;object-fit:cover;border-radius:8px;border:1px solid #C5A869;flex-shrink:0;">' : '',
        '<div style="min-width:0;flex:1;font-size:11px;line-height:1.45;">',
          '<div><span style="padding:2px 7px;border-radius:6px;background:' + st.bg + ';border:1px solid ' + st.border + ';color:' + st.color + ';font-size:9.5px;font-weight:900;">' + escapeHtml(st.label.toUpperCase()) + '</span> • <strong style="color:#C5A869;">Turno: ' + escapeHtml(t.turno) + '</strong></div>',
          '<div style="margin-top:4px;"><strong style="color:#C5A869;">Crime:</strong> ' + escapeHtml(t.crime) + '</div>',
          '<div><strong style="color:#C5A869;">Mandado:</strong> ' + escapeHtml(t.mandadoNumero || "--") + ' | <strong style="color:#C5A869;">Expedicao:</strong> ' + escapeHtml((t.dataExpedicao || "--") + " " + (t.cidadeExpedicao || "")) + '</div>',
          '<div><strong style="color:#C5A869;">Documentos:</strong> ' + escapeHtml(t.documentos || "--") + '</div>',
          '<div><strong style="color:#C5A869;">Telefones:</strong> ' + escapeHtml((t.telefones || []).join(", ") || "--") + '</div>',
        '</div>',
      '</div>',
      '<div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:6px;">',
        '<button type="button" id="azAlvoStAtivo" style="min-height:40px;border-radius:8px;background:#1A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:10px;font-weight:900;cursor:pointer;">Ativo</button>',
        '<button type="button" id="azAlvoStSemExito" style="min-height:40px;border-radius:8px;background:#1E190C;border:1px solid #C5A869;color:#FBBF24;font-size:10px;font-weight:900;cursor:pointer;">Sem exito</button>',
        '<button type="button" id="azAlvoStCapturado" style="min-height:40px;border-radius:8px;background:#0B1910;border:1px solid #4ADE80;color:#4ADE80;font-size:10px;font-weight:900;cursor:pointer;">Capturado</button>',
      '</div>',
      '<div style="display:flex;flex-direction:column;gap:6px;">',
        '<strong style="font-size:10.5px;color:#C5A869;text-transform:uppercase;">Enderecos e Vinculos (Alfinetes)</strong>',
        pinsHtml || '<div style="font-size:10.5px;color:#9A968B;">Nenhum endereco cadastrado.</div>',
      '</div>',
      '<div style="display:flex;flex-direction:column;gap:6px;">',
        '<strong style="font-size:10.5px;color:#C5A869;text-transform:uppercase;">Historico de Diligencias</strong>',
        '<div style="display:flex;gap:6px;">',
          '<input id="azAlvoDilInput" type="text" placeholder="Registrar diligencia / verificacao em campo..." style="flex:1;min-height:40px;background:#161616;opacity:1;color:#FFFFFF;border:1px solid #3A362C;border-radius:8px;padding:6px 9px;font-size:11px;font-family:\'JetBrains Mono\',monospace;">',
          '<button type="button" id="azAlvoDilAddBtn" style="min-height:40px;padding:0 12px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:10.5px;font-weight:900;cursor:pointer;">Registrar</button>',
        '</div>',
        dilHtml,
      '</div>',
      '<button type="button" id="azAlvoDeleteBtn" style="min-height:38px;border-radius:8px;background:#161616;border:1px solid #3A362C;color:#FCA5A5;font-size:10px;font-weight:800;cursor:pointer;">Excluir Alvo da Lista</button>'
    ].join("");

    doc.getElementById("azAlvoStAtivo").addEventListener("click", function () { updateTargetStatus(t.id, "ativo"); });
    doc.getElementById("azAlvoStSemExito").addEventListener("click", function () { updateTargetStatus(t.id, "sem_exito"); });
    doc.getElementById("azAlvoStCapturado").addEventListener("click", function () { updateTargetStatus(t.id, "capturado"); });
    doc.getElementById("azAlvoDilAddBtn").addEventListener("click", function () {
      const val = doc.getElementById("azAlvoDilInput").value;
      if (val.trim()) addDiligenceNote(t.id, val);
    });
    doc.getElementById("azAlvoDeleteBtn").addEventListener("click", function () { deleteTarget(t.id); });
    body.querySelectorAll(".az-alvo-route-pin-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const lat = Number(btn.getAttribute("data-lat"));
        const lng = Number(btn.getAttribute("data-lng"));
        const lbl = btn.getAttribute("data-lbl") || t.nome;
        const sub = btn.getAttribute("data-sub") || "";
        closeDossierModal();
        if (typeof global.showView === "function") global.showView("gps");
        setTimeout(function () {
          if (typeof global.azimuteGeoShowDest === "function") global.azimuteGeoShowDest(lbl, sub, lat, lng);
        }, 120);
      });
    });

    m.style.display = "flex";
    return true;
  }

  function renderItineraryBox(plan) {
    if (!doc) return;
    const box = doc.getElementById("azAlvosItineraryBox");
    if (!box) return;
    const p = plan || safeParse(global.localStorage ? global.localStorage.getItem(ITINERARY_KEY) : "", null);
    if (!p || !Array.isArray(p.stops) || !p.stops.length) {
      box.innerHTML = '<div style="font-size:11px;color:#9A968B;">Marque os alvos abaixo e toque em Gerar Itinerario Logico.</div>';
      return;
    }
    box.innerHTML = '<div style="font-size:10.5px;font-weight:900;color:#C5A869;margin-bottom:6px;">PERCURSO SUGERIDO • ' + p.stops.length + ' PARADA(S) • ' + p.totalDistanceKm + ' KM</div>';
    p.stops.forEach(function (st) {
      const pm = PIN_TYPE_META[st.pinTipo] || PIN_TYPE_META.principal;
      const row = doc.createElement("div");
      row.style.cssText = "background:#0D0D0D;border:1px solid #3A362C;border-radius:8px;padding:7px 9px;display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:5px;";
      row.innerHTML =
        '<div style="min-width:0;flex:1;font-size:10.5px;">' +
          '<strong style="color:#C5A869;">' + st.order + '. ' + escapeHtml(st.nome) + '</strong> <span style="color:' + pm.color + ';font-weight:800;">[' + escapeHtml(pm.short) + ']</span><br>' +
          '<span style="color:#D6D3C9;">' + escapeHtml(st.endereco) + '</span> <span style="color:#9A968B;">(+' + st.legDistanceKm + ' km)</span>' +
        '</div>';
      const btn = doc.createElement("button");
      btn.type = "button";
      btn.textContent = "Ir";
      btn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:10.5px;font-weight:900;cursor:pointer;flex-shrink:0;";
      btn.addEventListener("click", function () {
        if (typeof global.showView === "function") global.showView("gps");
        setTimeout(function () {
          if (typeof global.azimuteGeoShowDest === "function") global.azimuteGeoShowDest(st.nome, st.endereco, st.lat, st.lng);
        }, 120);
      });
      row.appendChild(btn);
      box.appendChild(row);
    });
  }

  function renderTargetsList() {
    if (!doc) return;
    const container = doc.getElementById("azAlvosList");
    if (!container) return;
    const q = String((doc.getElementById("azAlvosSearchInput") || {}).value || "").toLowerCase().trim();
    const list = loadTargets().filter(function (t) {
      if (!q) return true;
      const hay = (t.nome + " " + t.crime + " " + t.documentos + " " + t.cidadeExpedicao + " " + (t.pins || []).map(function (p) { return p.endereco; }).join(" ")).toLowerCase();
      return hay.indexOf(q) >= 0;
    });

    if (!list.length) {
      container.innerHTML = '<div style="padding:14px;border:1px dashed #3A362C;border-radius:10px;text-align:center;font-size:11px;color:#9A968B;">Nenhum alvo/mandado cadastrado para o turno.</div>';
      return;
    }

    container.innerHTML = "";
    list.forEach(function (t) {
      const st = STATUS_META[t.status] || STATUS_META.ativo;
      const card = doc.createElement("div");
      card.style.cssText = "background:#0D0D0D;border:1px solid " + st.border + ";border-radius:10px;padding:9px;display:flex;flex-direction:column;gap:7px;";
      const top = doc.createElement("div");
      top.style.cssText = "display:flex;align-items:flex-start;gap:8px;";

      const chk = doc.createElement("input");
      chk.type = "checkbox";
      chk.checked = selectedIdsForItinerary.has(t.id) || t.status !== "capturado";
      if (chk.checked) selectedIdsForItinerary.add(t.id);
      chk.style.cssText = "width:18px;height:18px;margin-top:2px;accent-color:#C5A869;cursor:pointer;flex-shrink:0;";
      chk.addEventListener("change", function () {
        if (chk.checked) selectedIdsForItinerary.add(t.id);
        else selectedIdsForItinerary.delete(t.id);
      });
      top.appendChild(chk);

      const info = doc.createElement("div");
      info.style.cssText = "min-width:0;flex:1;font-size:11px;color:#F2F0EA;";
      info.innerHTML =
        '<div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;">' +
          '<strong style="color:#FFFFFF;font-size:12px;">' + escapeHtml(t.nome) + '</strong>' +
          '<span style="font-size:9.5px;font-weight:900;padding:1px 6px;border-radius:5px;background:' + st.bg + ';border:1px solid ' + st.border + ';color:' + st.color + ';">' + escapeHtml(st.label.toUpperCase()) + '</span>' +
        '</div>' +
        '<div style="color:#C5A869;font-size:10.5px;margin-top:2px;">' + escapeHtml(t.crime) + ' • ' + (t.pins || []).length + ' alfinete(s) • Turno: ' + escapeHtml(t.turno) + '</div>' +
        '<div style="color:#9A968B;font-size:10px;margin-top:2px;">' + escapeHtml((t.pins && t.pins[0] && t.pins[0].endereco) || t.cidadeExpedicao || "--") + '</div>';
      top.appendChild(info);
      card.appendChild(top);

      const row = doc.createElement("div");
      row.style.cssText = "display:flex;gap:6px;flex-wrap:wrap;";
      const dBtn = doc.createElement("button");
      dBtn.type = "button";
      dBtn.textContent = "Abrir Dossie";
      dBtn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#161616;border:1px solid #C5A869;color:#C5A869;font-size:10px;font-weight:900;cursor:pointer;";
      dBtn.addEventListener("click", function () { openDossierModal(t.id); });

      const mapBtn = doc.createElement("button");
      mapBtn.type = "button";
      mapBtn.textContent = "Ver no Mapa";
      mapBtn.style.cssText = "min-height:36px;padding:0 10px;border-radius:7px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:10px;font-weight:900;cursor:pointer;";
      mapBtn.addEventListener("click", function () {
        const pin = (t.pins || []).find(function (p) { return typeof p.lat === "number" && typeof p.lng === "number"; });
        if (typeof global.showView === "function") global.showView("gps");
        setTimeout(function () {
          syncMapMarkers();
          if (pin && global.azGeoMap && typeof global.azGeoMap.flyTo === "function") {
            global.azGeoMap.flyTo({ center: [pin.lng, pin.lat], zoom: 15 });
          }
        }, 120);
      });

      row.appendChild(dBtn);
      row.appendChild(mapBtn);
      card.appendChild(row);
      container.appendChild(card);
    });
  }

  function renderAlvosViewDom() {
    if (!doc) return;
    const host = doc.getElementById("view-alvos");
    if (!host || host._azAlvosBuilt) return;
    host._azAlvosBuilt = true;
    const cfg = loadRadarCfg();
    const inputCss = "width:100%;min-height:42px;background:#161616;opacity:1;color:#FFFFFF;border:1px solid #3A362C;border-radius:8px;padding:7px 9px;font-size:11.5px;font-family:'JetBrains Mono',monospace;";

    host.innerHTML = [
      '<div class="bg-[#161616] border border-[#C5A869]/55 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl font-mono">',
        '<div class="flex items-center justify-between gap-3 flex-wrap">',
          '<div class="flex items-center gap-3 min-w-0">',
            '<div class="p-2.5 rounded-xl bg-[#0D0D0D] text-[#C5A869] border border-[#C5A869]/45 shrink-0">',
              '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="5"/><line x1="12" y1="19" x2="12" y2="22"/></svg>',
            '</div>',
            '<div>',
              '<h2 class="text-lg sm:text-xl font-military text-white uppercase tracking-wide leading-none">ALVOS • Planejamento de Turno</h2>',
              '<p class="text-[11px] text-gray-400 mt-1">Criacao em 1 toque, alfinetes no mapa, radar NOMAD e itinerario logico</p>',
            '</div>',
          '</div>',
          '<div class="flex items-center gap-2 flex-wrap">',
            '<button type="button" id="azAlvosOpenMapBtn" class="min-h-[40px] px-3 py-2 rounded-xl bg-[#C5A869] text-[#010101] text-xs font-extrabold uppercase cursor-pointer">Ver Alfinetes no Mapa</button>',
          '</div>',
        '</div>',

        '<div class="bg-[#0D0D0D] border border-[#C5A869]/45 rounded-xl p-2.5 text-[11px] text-[#FDE68A]">',
          'Dica rapida: Crie um alvo ou ponto de patrulha abaixo com 1 toque (endereco ou GPS atual) e clique em Gerar Itinerario para organizar a sequencia logica.',
        '</div>',

        '<div class="bg-[#0D0D0D] border border-[#3A362C] rounded-xl p-3 space-y-2.5">',
          '<strong class="text-xs text-[#C5A869] uppercase block">Novo Alvo / Ponto de Patrulha (1 Toque)</strong>',
          '<div class="grid grid-cols-1 sm:grid-cols-3 gap-2">',
            '<input id="azAlvosQuickName" type="text" placeholder="Nome / Identificacao" style="' + inputCss + '">',
            '<select id="azAlvosQuickTipo" style="' + inputCss + '">',
              '<option value="principal">Alvo Principal</option>',
              '<option value="trabalho">Ponto de Patrulha</option>',
              '<option value="familiar">Familiar / Apoio</option>',
              '<option value="expedicao">Cerco / Vistoria</option>',
            '</select>',
            '<input id="azAlvosQuickAddr" type="text" placeholder="Endereco (ou use GPS atual)" style="' + inputCss + '">',
          '</div>',
          '<div class="grid grid-cols-1 sm:grid-cols-2 gap-2">',
            '<button type="button" id="azAlvosQuickAddBtn" class="min-h-[44px] rounded-xl bg-[#C5A869] text-[#010101] text-xs font-extrabold uppercase cursor-pointer">+ Criar Alvo &amp; Fixar no Mapa</button>',
            '<button type="button" id="azAlvosQuickUseGpsBtn" class="min-h-[44px] rounded-xl bg-[#161616] border border-[#C5A869] text-[#C5A869] text-xs font-extrabold uppercase cursor-pointer">Usar Minha Localizacao Atual</button>',
          '</div>',
        '</div>',

        '<details id="azAlvosJsonImportDetails" class="bg-[#0D0D0D] border border-[#3A362C] rounded-xl p-3 space-y-2.5">',
          '<summary class="text-xs text-[#C5A869] font-bold uppercase cursor-pointer">Importacao em Lote (Mandados JSON / Arquivo)</summary>',
          '<div class="space-y-2.5 pt-2">',
            '<div class="flex items-center justify-between gap-2 flex-wrap">',
              '<strong class="text-xs text-[#C5A869] uppercase">Importar JSON Estruturado</strong>',
              '<div class="flex gap-2">',
                '<button type="button" id="azAlvosSampleJsonBtn" class="min-h-[34px] px-2.5 rounded-lg bg-[#161616] border border-[#3A362C] text-[10px] text-[#C5A869] font-bold uppercase cursor-pointer">Modelo JSON</button>',
                '<button type="button" id="azAlvosFilePickBtn" class="min-h-[34px] px-2.5 rounded-lg bg-[#161616] border border-[#C5A869] text-[10px] text-white font-bold uppercase cursor-pointer">Arquivo .JSON</button>',
              '</div>',
            '</div>',
            '<input type="file" id="azAlvosImportFileInput" accept=".json,application/json" style="display:none;">',
            '<textarea id="azAlvosImportJsonTextarea" rows="3" placeholder=\'Cole JSON estruturado de mandados (nome, crime, mandadoNumero, dataExpedicao, cidadeExpedicao, telefones, enderecos: [{tipo, endereco}])...\' style="width:100%;background:#161616;opacity:1;color:#FFFFFF;border:1px solid #3A362C;border-radius:8px;padding:7px 9px;font-size:11px;font-family:\'JetBrains Mono\',monospace;"></textarea>',
            '<button type="button" id="azAlvosImportRunBtn" class="w-full min-h-[44px] rounded-xl bg-[#C5A869] text-[#010101] text-xs font-extrabold uppercase cursor-pointer">Importar &amp; Geocodificar Mandados</button>',
          '</div>',
        '</details>',

        '<div class="bg-[#0D0D0D] border border-[#3A362C] rounded-xl p-3 space-y-2.5">',
          '<div class="flex items-center justify-between gap-2 flex-wrap">',
            '<strong class="text-xs text-[#C5A869] uppercase">Radar de Proximidade (NOMAD) &amp; Itinerario</strong>',
            '<select id="azAlvosRadarRadiusSel" style="min-height:34px;background:#161616;color:#C5A869;border:1px solid #3A362C;border-radius:7px;padding:0 8px;font-size:10.5px;font-weight:800;">',
              '<option value="300"' + (cfg.radiusM === 300 ? ' selected' : '') + '>Raio 300m</option>',
              '<option value="600"' + (cfg.radiusM === 600 ? ' selected' : '') + '>Raio 600m</option>',
              '<option value="1000"' + (cfg.radiusM === 1000 ? ' selected' : '') + '>Raio 1km</option>',
              '<option value="2000"' + (cfg.radiusM === 2000 ? ' selected' : '') + '>Raio 2km</option>',
            '</select>',
          '</div>',
          '<div id="azAlvosRadarStatus" class="text-[11px] text-gray-300">RADAR NOMAD: Monitorando alvos ativos em turnos atuais e futuros.</div>',
          '<div class="flex flex-wrap gap-3 text-[11px] text-gray-300">',
            '<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="azAlvosRadarEnableChk"' + (cfg.enabled ? ' checked' : '') + ' style="accent-color:#C5A869;"> Voz NOMAD ao aproximar</label>',
            '<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="azAlvosFutureShiftsChk"' + (cfg.includeFutureShifts ? ' checked' : '') + ' style="accent-color:#C5A869;"> Turnos futuros / viagens</label>',
            '<label class="inline-flex items-center gap-1.5 cursor-pointer"><input type="checkbox" id="azAlvosShowCapturedChk" style="accent-color:#C5A869;"> Exibir capturados no mapa</label>',
          '</div>',
          '<button type="button" id="azAlvosBuildItineraryBtn" class="w-full min-h-[42px] rounded-xl bg-[#161616] border border-[#C5A869] text-[#C5A869] text-xs font-extrabold uppercase cursor-pointer">Gerar Itinerario Logico dos Selecionados</button>',
          '<div id="azAlvosItineraryBox" class="pt-1"></div>',
        '</div>',

        '<div class="space-y-2.5">',
          '<input id="azAlvosSearchInput" type="search" placeholder="Filtrar alvos por nome, crime, documento ou endereco..." style="' + inputCss + '">',
          '<div id="azAlvosList" class="space-y-2.5"></div>',
        '</div>',
      '</div>'
    ].join("");

    doc.getElementById("azAlvosOpenMapBtn").addEventListener("click", function () {
      if (typeof global.showView === "function") global.showView("gps");
      setTimeout(syncMapMarkers, 120);
    });
    doc.getElementById("azAlvosSampleJsonBtn").addEventListener("click", function () {
      const ta = doc.getElementById("azAlvosImportJsonTextarea");
      if (!ta) return;
      ta.value = JSON.stringify([
        {
          nome: "EXEMPLO ALVO SILVA",
          crime: "Art. 157 CP (Roubo)",
          mandadoNumero: "0045123-88.2025.8.13.0024",
          dataExpedicao: "15/05/2025",
          cidadeExpedicao: "Belo Horizonte",
          telefones: ["31999990001"],
          turno: "atual",
          enderecos: [
            { tipo: "principal", endereco: "Rua Platina, 580, Prado, Belo Horizonte" },
            { tipo: "familiar", endereco: "Av. Antonio Carlos, 6627, Pampulha, Belo Horizonte" }
          ]
        }
      ], null, 2);
    });
    const fileIn = doc.getElementById("azAlvosImportFileInput");
    doc.getElementById("azAlvosFilePickBtn").addEventListener("click", function () { fileIn.click(); });
    fileIn.addEventListener("change", function () {
      const f = this.files && this.files[0];
      if (!f) return;
      const rd = new FileReader();
      rd.onload = function () { importWarrantsJson(String(rd.result || "")); };
      rd.readAsText(f, "utf-8");
      this.value = "";
    });
    doc.getElementById("azAlvosImportRunBtn").addEventListener("click", function () {
      importWarrantsJson(doc.getElementById("azAlvosImportJsonTextarea").value);
    });
    doc.getElementById("azAlvosRadarRadiusSel").addEventListener("change", function () {
      saveRadarCfg({ radiusM: Number(this.value) || 600 });
    });
    doc.getElementById("azAlvosRadarEnableChk").addEventListener("change", function () {
      saveRadarCfg({ enabled: Boolean(this.checked) });
    });
    doc.getElementById("azAlvosFutureShiftsChk").addEventListener("change", function () {
      saveRadarCfg({ includeFutureShifts: Boolean(this.checked) });
    });
    doc.getElementById("azAlvosShowCapturedChk").addEventListener("change", syncMapMarkers);
    doc.getElementById("azAlvosBuildItineraryBtn").addEventListener("click", function () {
      buildLogicalItinerary(Array.from(selectedIdsForItinerary));
    });
    doc.getElementById("azAlvosSearchInput").addEventListener("input", renderTargetsList);

    const quickAddBtn = doc.getElementById("azAlvosQuickAddBtn");
    const quickGpsBtn = doc.getElementById("azAlvosQuickUseGpsBtn");
    if (quickAddBtn) {
      quickAddBtn.addEventListener("click", async function () {
        const name = (doc.getElementById("azAlvosQuickName")?.value || "").trim() || ("PONTO " + (loadTargets().length + 1));
        const pinTipo = doc.getElementById("azAlvosQuickTipo")?.value || "principal";
        const addr = (doc.getElementById("azAlvosQuickAddr")?.value || "").trim();
        await createQuickTarget({ name: name, pinTipo: pinTipo, address: addr, useGps: !addr, openMap: false });
        if (doc.getElementById("azAlvosQuickName")) doc.getElementById("azAlvosQuickName").value = "";
        if (doc.getElementById("azAlvosQuickAddr")) doc.getElementById("azAlvosQuickAddr").value = "";
      });
    }
    if (quickGpsBtn) {
      quickGpsBtn.addEventListener("click", async function () {
        const name = (doc.getElementById("azAlvosQuickName")?.value || "").trim() || ("PONTO GPS " + new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
        const pinTipo = doc.getElementById("azAlvosQuickTipo")?.value || "trabalho";
        await createQuickTarget({ name: name, pinTipo: pinTipo, useGps: true, openMap: true });
      });
    }

    renderTargetsList();
    renderItineraryBox();
  }

  async function createQuickTarget(opts) {
    const o = opts || {};
    const name = String(o.name || "PONTO DE PATRULHA").trim();
    const pinTipo = String(o.pinTipo || "principal").trim();
    const addr = String(o.address || "").trim();
    const fix = (global.AzRuntime && global.AzRuntime.gps && typeof global.AzRuntime.gps.getLastFix === "function")
      ? global.AzRuntime.gps.getLastFix()
      : (global.azimuteCurrentGps || null);
    let lat = typeof o.lat === "number" ? o.lat : (fix && typeof (fix.lat !== undefined ? fix.lat : fix.latitude) === "number" ? Number(fix.lat !== undefined ? fix.lat : fix.latitude) : -19.9191);
    let lng = typeof o.lng === "number" ? o.lng : (fix && typeof (fix.lng !== undefined ? fix.lng : fix.longitude) === "number" ? Number(fix.lng !== undefined ? fix.lng : fix.longitude) : -43.9386);
    const hasCustomAddr = Boolean(addr && !o.useGps);
    const entry = {
      nome: name,
      crime: pinTipo === "trabalho" ? "Ponto de Patrulha" : (pinTipo === "expedicao" ? "Cerco / Vistoria" : "Alvo Prioritario"),
      turno: o.turno || "atual",
      enderecos: [
        hasCustomAddr
          ? { tipo: pinTipo, endereco: addr }
          : { tipo: pinTipo, endereco: addr || ("GPS " + lat.toFixed(5) + ", " + lng.toFixed(5)), lat: lat, lng: lng }
      ]
    };
    const res = await importWarrantsJson([entry], { skipNetworkGeocode: Boolean(o.skipNetworkGeocode) });
    if (o.openMap && typeof global.showView === "function") {
      global.showView("gps");
      setTimeout(syncMapMarkers, 120);
    }
    return res;
  }

  function bindFuncoesQuickTargetBar() {
    if (!doc) return;
    const btn = doc.getElementById("azFuncoesQuickTargetCreateBtn");
    if (!btn || btn._azQuickBound) return;
    btn._azQuickBound = true;
    btn.addEventListener("click", async function () {
      const name = (doc.getElementById("azFuncoesQuickTargetName")?.value || "").trim() || ("ALVO " + (loadTargets().length + 1));
      const pinTipo = doc.getElementById("azFuncoesQuickTargetType")?.value || "principal";
      const addr = (doc.getElementById("azFuncoesQuickTargetAddr")?.value || "").trim();
      await createQuickTarget({ name: name, pinTipo: pinTipo, address: addr, useGps: !addr, openMap: true });
      if (doc.getElementById("azFuncoesQuickTargetName")) doc.getElementById("azFuncoesQuickTargetName").value = "";
      if (doc.getElementById("azFuncoesQuickTargetAddr")) doc.getElementById("azFuncoesQuickTargetAddr").value = "";
    });
  }

  function bindRuntimeHooks() {
    if (global.AzRuntime && global.AzRuntime.events) {
      global.AzRuntime.events.on("map:core_ready", function () {
        syncMapMarkers();
      });
    }
    if (global.AzRuntime && global.AzRuntime.gps && !radarUnsub) {
      radarUnsub = global.AzRuntime.gps.subscribe(function (fix) {
        if (!fix) return;
        const lat = Number(fix.lat !== undefined ? fix.lat : fix.latitude);
        const lng = Number(fix.lng !== undefined ? fix.lng : fix.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lng)) checkProximity(lat, lng);
      });
    }
  }

  if (doc) {
    if (doc.readyState === "loading") {
      doc.addEventListener("DOMContentLoaded", function () {
        renderAlvosViewDom();
        bindRuntimeHooks();
      });
    } else {
      renderAlvosViewDom();
      bindRuntimeHooks();
    }
  }

  global.AzAlvos = {
    PIN_TYPE_META: PIN_TYPE_META,
    STATUS_META: STATUS_META,
    loadTargets: loadTargets,
    saveTargets: saveTargets,
    importWarrantsJson: importWarrantsJson,
    geocodeAddress: geocodeAddress,
    lookupOfflineCentroid: lookupOfflineCentroid,
    updateTargetStatus: updateTargetStatus,
    addDiligenceNote: addDiligenceNote,
    deleteTarget: deleteTarget,
    syncMapMarkers: syncMapMarkers,
    openDossierModal: openDossierModal,
    closeDossierModal: closeDossierModal,
    checkProximity: checkProximity,
    buildLogicalItinerary: buildLogicalItinerary,
    loadRadarCfg: loadRadarCfg,
    saveRadarCfg: saveRadarCfg,
    createQuickTarget: createQuickTarget,
    bindFuncoesQuickTargetBar: bindFuncoesQuickTargetBar,
    renderAlvosView: renderAlvosViewDom,
    openAlvosView: function () {
      renderAlvosViewDom();
      if (typeof global.showView === "function") global.showView("alvos");
    }
  };
  global.azOpenAlvosView = global.AzAlvos.openAlvosView;
})(typeof window !== "undefined" ? window : globalThis);
