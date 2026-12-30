/**
 * AZIMUTE - Comparador de Conflitos antes de Mesclar (Mapa A vs Mapa B)
 */
(function (global) {
  "use strict";

  function projectPointToSegM(pLon, pLat, aLon, aLat, bLon, bLat) {
    const cosLat = Math.cos((pLat * Math.PI) / 180);
    const mLat = 111320;
    const mLon = 111320 * Math.max(0.2, cosLat);
    const ax = aLon * mLon, ay = aLat * mLat;
    const bx = bLon * mLon, by = bLat * mLat;
    const px = pLon * mLon, py = pLat * mLat;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = 0;
    if (len2 > 1e-6) t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
    return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
  }

  function minPolylineDistanceM(ptsA, ptsB) {
    if (!Array.isArray(ptsA) || ptsA.length < 2 || !Array.isArray(ptsB) || ptsB.length < 2) return Infinity;
    let minD = Infinity;
    for (let i = 0; i < ptsA.length; i++) {
      for (let j = 0; j < ptsB.length - 1; j++) {
        const d = projectPointToSegM(ptsA[i][0], ptsA[i][1], ptsB[j][0], ptsB[j][1], ptsB[j + 1][0], ptsB[j + 1][1]);
        if (d < minD) minD = d;
      }
    }
    for (let i = 0; i < ptsB.length; i++) {
      for (let j = 0; j < ptsA.length - 1; j++) {
        const d = projectPointToSegM(ptsB[i][0], ptsB[i][1], ptsA[j][0], ptsA[j][1], ptsA[j + 1][0], ptsA[j + 1][1]);
        if (d < minD) minD = d;
      }
    }
    return minD;
  }

  function extractSegmentsFromItems(items, originLabel) {
    const out = [];
    (Array.isArray(items) ? items : []).forEach(function (item, idx) {
      if (!item) return;
      if (item.type === "Feature" && item.geometry && item.geometry.type === "LineString") {
        const p = item.properties || {};
        if (Array.isArray(p.segmentos) && p.segmentos.length) {
          p.segmentos.forEach(function (seg, sIdx) {
            out.push({
              refTrackId: String(p.id || ("tr_" + idx)),
              segId: String(seg.id || ("seg_" + sIdx)),
              name: String(p.name || "Trecho"),
              tipo: String(seg.tipo || p.kind || "beco"),
              larguraM: Number.isFinite(Number(seg.larguraM)) ? Number(seg.larguraM) : 1.5,
              inclinacao: String(seg.inclinacao || p.inclinacao || "nivel"),
              temSaida: p.temSaida !== false,
              pontos: Array.isArray(seg.pontos) ? seg.pontos : item.geometry.coordinates,
              origin: originLabel
            });
          });
        } else {
          out.push({
            refTrackId: String(p.trackId || p.id || ("tr_" + idx)),
            segId: String(p.segmentId || "seg_1"),
            name: String(p.name || "Trecho"),
            tipo: String(p.kind || "beco"),
            larguraM: Number.isFinite(Number(p.larguraM)) ? Number(p.larguraM) : 1.5,
            inclinacao: String(p.inclinacao || "nivel"),
            temSaida: p.temSaida !== false,
            pontos: item.geometry.coordinates || [],
            origin: originLabel
          });
        }
      }
    });
    return out;
  }

  function normSlope(s) {
    return s === "plano" ? "nivel" : String(s || "nivel");
  }

  function detectConflicts(localTracks, incomingFeatures, bufferM) {
    const buf = Number.isFinite(Number(bufferM)) ? Number(bufferM) : 6.5;
    const segsA = extractSegmentsFromItems(localTracks, "A");
    const segsB = extractSegmentsFromItems(incomingFeatures, "B");
    const conflicts = [];
    const matchedB = new Set();

    segsA.forEach(function (a, aIdx) {
      segsB.forEach(function (b, bIdx) {
        if (matchedB.has(bIdx)) return;
        const d = minPolylineDistanceM(a.pontos, b.pontos);
        if (d > buf) return;

        const diffs = [];
        if (a.tipo !== b.tipo) diffs.push("tipo");
        if (Math.abs((a.larguraM || 1.5) - (b.larguraM || 1.5)) >= 0.3) diffs.push("larguraM");
        if (normSlope(a.inclinacao) !== normSlope(b.inclinacao)) diffs.push("inclinacao");
        if (Boolean(a.temSaida) !== Boolean(b.temSaida)) diffs.push("temSaida");

        if (diffs.length > 0) {
          matchedB.add(bIdx);
          conflicts.push({
            id: "conf_" + aIdx + "_" + bIdx,
            distanceM: Number(d.toFixed(1)),
            diffs: diffs,
            a: a,
            b: b,
            summaryA: a.tipo + " • " + (a.temSaida ? "com saída" : "sem saída") + " • " + Number(a.larguraM || 1.5).toFixed(1) + "m • " + normSlope(a.inclinacao),
            summaryB: b.tipo + " • " + (b.temSaida ? "com saída" : "sem saída") + " • " + Number(b.larguraM || 1.5).toFixed(1) + "m • " + normSlope(b.inclinacao)
          });
        }
      });
    });

    const nonConflictingB = segsB.filter(function (_, idx) { return !matchedB.has(idx); });
    return { conflicts: conflicts, nonConflictingB: nonConflictingB };
  }

  function resolveConflicts(localTracks, conflicts, choicesMap, nonConflictingB) {
    const nextTracks = JSON.parse(JSON.stringify(Array.isArray(localTracks) ? localTracks : []));
    let pendingReviewCount = 0;

    (Array.isArray(conflicts) ? conflicts : []).forEach(function (c) {
      const choice = (choicesMap && choicesMap[c.id]) || "keep_a";
      const targetTrack = nextTracks.find(function (t) {
        return t && t.properties && String(t.properties.id) === String(c.a.refTrackId);
      });
      if (!targetTrack || !targetTrack.properties) return;
      const segs = Array.isArray(targetTrack.properties.segmentos) ? targetTrack.properties.segmentos : [];
      const targetSeg = segs.find(function (s) { return String(s.id) === String(c.a.segId); }) || segs[0];

      if (choice === "use_b") {
        if (targetSeg) {
          targetSeg.tipo = c.b.tipo;
          targetSeg.larguraM = c.b.larguraM;
          targetSeg.inclinacao = c.b.inclinacao;
          targetSeg.pontos = Array.isArray(c.b.pontos) && c.b.pontos.length >= 2 ? c.b.pontos.slice() : targetSeg.pontos;
        }
        targetTrack.properties.kind = c.b.tipo;
        targetTrack.properties.temSaida = c.b.temSaida;
        targetTrack.properties.conferenciaPendente = false;
      } else if (choice === "mark_review") {
        targetTrack.properties.conferenciaPendente = true;
        if (targetSeg) targetSeg.conferenciaPendente = true;
        pendingReviewCount++;
      } else {
        // keep_a: preserva local
        targetTrack.properties.conferenciaPendente = false;
      }
    });

    (Array.isArray(nonConflictingB) ? nonConflictingB : []).forEach(function (b, idx) {
      if (!Array.isArray(b.pontos) || b.pontos.length < 2) return;
      nextTracks.push({
        type: "Feature",
        geometry: { type: "LineString", coordinates: b.pontos.slice() },
        properties: {
          id: "merged_" + Date.now().toString(36) + "_" + idx,
          name: b.name || "Trecho importado",
          createdAt: new Date().toISOString(),
          kind: b.tipo || "beco",
          status: "revisado",
          temSaida: b.temSaida !== false,
          segmentos: [{
            id: "seg_1",
            tipo: b.tipo || "beco",
            larguraM: b.larguraM || 1.5,
            inclinacao: b.inclinacao || "nivel",
            pontos: b.pontos.slice()
          }],
          source: "mapeador"
        }
      });
    });

    return { mergedTracks: nextTracks, pendingReviewCount: pendingReviewCount };
  }

  function highlightConflictsOnMap(conflicts) {
    const maps = global.AzTac && Array.isArray(global.AzTac.maps) ? global.AzTac.maps : [];
    const featsA = [];
    const featsB = [];
    (conflicts || []).forEach(function (c) {
      if (c.a && Array.isArray(c.a.pontos)) {
        featsA.push({ type: "Feature", geometry: { type: "LineString", coordinates: c.a.pontos }, properties: { id: c.id } });
      }
      if (c.b && Array.isArray(c.b.pontos)) {
        featsB.push({ type: "Feature", geometry: { type: "LineString", coordinates: c.b.pontos }, properties: { id: c.id } });
      }
    });
    maps.forEach(function (m) {
      if (!m || typeof m.getSource !== "function") return;
      try {
        if (!m.getSource("az-conflict-a-src")) {
          m.addSource("az-conflict-a-src", { type: "geojson", data: { type: "FeatureCollection", features: featsA } });
          m.addLayer({ id: "az-conflict-a-layer", type: "line", source: "az-conflict-a-src", paint: { "line-color": "#C5A869", "line-width": 6, "line-opacity": 0.9 } });
        } else {
          m.getSource("az-conflict-a-src").setData({ type: "FeatureCollection", features: featsA });
        }
        if (!m.getSource("az-conflict-b-src")) {
          m.addSource("az-conflict-b-src", { type: "geojson", data: { type: "FeatureCollection", features: featsB } });
          m.addLayer({ id: "az-conflict-b-layer", type: "line", source: "az-conflict-b-src", paint: { "line-color": "#E07A5F", "line-width": 4, "line-dasharray": [2, 1.5], "line-opacity": 0.95 } });
        } else {
          m.getSource("az-conflict-b-src").setData({ type: "FeatureCollection", features: featsB });
        }
      } catch (_) {}
    });
  }

  function clearConflictHighlights() {
    highlightConflictsOnMap([]);
  }

  function escapeHtml(s) {
    return String(s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function openConflictReviewModal(localTracks, incomingFeatures, onConfirmMerge, opts) {
    const bufferM = opts && opts.bufferM ? opts.bufferM : 6.5;
    const detected = detectConflicts(localTracks, incomingFeatures, bufferM);
    const conflicts = detected.conflicts;
    if (!conflicts.length) {
      const resNoConf = resolveConflicts(localTracks, [], {}, detected.nonConflictingB);
      if (typeof onConfirmMerge === "function") onConfirmMerge(resNoConf);
      return;
    }

    highlightConflictsOnMap(conflicts);
    const choices = {};
    conflicts.forEach(function (c) { choices[c.id] = "keep_a"; });

    const existing = document.getElementById("azConflictMergeModal");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);

    const wrap = document.createElement("div");
    wrap.id = "azConflictMergeModal";
    wrap.style.cssText = "position:fixed;inset:0;z-index:99995;background:rgba(0,0,0,0.78);display:flex;align-items:flex-end;justify-content:center;padding:12px;";

    function renderModal() {
      const cardsHtml = conflicts.map(function (c, idx) {
        const cur = choices[c.id] || "keep_a";
        const btnStyle = function (k) {
          const act = cur === k;
          return "min-height:36px;padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;cursor:pointer;"
            + (act ? "background:#C5A869;color:#0D0D0D;border:1px solid #C5A869;" : "background:#161616;color:#F2F2F2;border:1px solid rgba(255,255,255,0.08);");
        };
        return [
          '<div style="background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:10px;padding:10px;space-y:6px;">',
          '  <div style="font-size:12px;font-weight:800;color:#C5A869;">Conflito #' + (idx + 1) + ' (' + c.distanceM + ' m)</div>',
          '  <div style="font-size:12px;color:#F2F2F2;margin-top:4px;"><strong>Mapa A (Local):</strong> ' + escapeHtml(c.summaryA) + '</div>',
          '  <div style="font-size:12px;color:#E07A5F;margin-top:2px;"><strong>Mapa B (Novo):</strong> ' + escapeHtml(c.summaryB) + '</div>',
          '  <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;">',
          '    <button type="button" data-conf-id="' + escapeHtml(c.id) + '" data-conf-choice="keep_a" style="' + btnStyle("keep_a") + '">Manter A</button>',
          '    <button type="button" data-conf-id="' + escapeHtml(c.id) + '" data-conf-choice="use_b" style="' + btnStyle("use_b") + '">Usar B</button>',
          '    <button type="button" data-conf-id="' + escapeHtml(c.id) + '" data-conf-choice="mark_review" style="' + btnStyle("mark_review") + '">Marcar para conferência</button>',
          '  </div>',
          '</div>'
        ].join("");
      }).join("");

      wrap.innerHTML = [
        '<div style="width:100%;max-width:560px;max-height:85vh;background:#0D0D0D;border:1px solid #C5A869;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;overflow:hidden;">',
        '  <div style="display:flex;justify-content:space-between;align-items:center;">',
        '    <span style="font-size:14px;font-weight:800;color:#C5A869;">Revisão de Conflitos (Mapa A vs Mapa B)</span>',
        '    <button type="button" id="azConfCancelBtn" style="padding:6px 10px;border-radius:8px;background:#161616;color:#A8A8A8;font-size:12px;cursor:pointer;">Cancelar</button>',
        '  </div>',
        '  <div style="display:flex;gap:8px;">',
        '    <button type="button" id="azConfAllABtn" style="flex:1;min-height:38px;border-radius:8px;background:#161616;color:#C5A869;border:1px solid rgba(255,255,255,0.08);font-size:12px;font-weight:700;cursor:pointer;">Manter todos A</button>',
        '    <button type="button" id="azConfAllBBtn" style="flex:1;min-height:38px;border-radius:8px;background:#161616;color:#E07A5F;border:1px solid rgba(255,255,255,0.08);font-size:12px;font-weight:700;cursor:pointer;">Usar todos B</button>',
        '  </div>',
        '  <div style="overflow-y:auto;display:flex;flex-direction:column;gap:8px;padding-right:2px;">' + cardsHtml + '</div>',
        '  <button type="button" id="azConfApplyBtn" style="width:100%;min-height:44px;border-radius:10px;background:#C5A869;color:#0D0D0D;font-size:13px;font-weight:800;cursor:pointer;">Concluir mesclagem</button>',
        '</div>'
      ].join("");

      wrap.querySelectorAll("button[data-conf-id]").forEach(function (btn) {
        btn.addEventListener("click", function () {
          choices[btn.getAttribute("data-conf-id")] = btn.getAttribute("data-conf-choice");
          renderModal();
        });
      });
      wrap.querySelector("#azConfAllABtn").addEventListener("click", function () {
        conflicts.forEach(function (c) { choices[c.id] = "keep_a"; });
        renderModal();
      });
      wrap.querySelector("#azConfAllBBtn").addEventListener("click", function () {
        conflicts.forEach(function (c) { choices[c.id] = "use_b"; });
        renderModal();
      });
      wrap.querySelector("#azConfCancelBtn").addEventListener("click", function () {
        clearConflictHighlights();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      });
      wrap.querySelector("#azConfApplyBtn").addEventListener("click", function () {
        const result = resolveConflicts(localTracks, conflicts, choices, detected.nonConflictingB);
        clearConflictHighlights();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        if (typeof onConfirmMerge === "function") onConfirmMerge(result);
      });
    }

    document.body.appendChild(wrap);
    renderModal();
  }

  global.AzMapConflictMerge = {
    detectConflicts: detectConflicts,
    resolveConflicts: resolveConflicts,
    openConflictReviewModal: openConflictReviewModal,
    clearConflictHighlights: clearConflictHighlights
  };
})(typeof window !== "undefined" ? window : globalThis);
