/* AZIMUTE — js/modules/tac/tac-team-panel.js (Subsalas, Formas, Sync Late-Join/IDB e Resumo da Equipe) */
(function (global) {
  "use strict";

  const ROOM_IDB_PREFIX = "az_room_state_";
  const ROOM_LAST_KEY = "az_room_state_LAST";
  const TOMBSTONE_TTL_MS = 24 * 60 * 60 * 1000;
  const SYNC_COOLDOWN_MS = 1200;

  let persistTimer = null;
  let lastSyncReqAt = 0;
  let activeSummaryFilter = "ALL";
  const seenReqResponses = new Set();
  const pendingReqTimers = new Map();

  function getAz() {
    return global.AzTac || null;
  }

  function getTac() {
    const Az = getAz();
    return (Az && Az.tac) || global.azTacState || null;
  }

  function esc(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function slugifySubroomId(name) {
    const clean = String(name || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 12);
    return clean || ("sub_" + Date.now().toString(36).slice(-4));
  }

  function ensureSubroomsState(tac) {
    if (!tac) return [];
    if (!Array.isArray(tac.subrooms) || tac.subrooms.length === 0) {
      tac.subrooms = [
        { id: "geral", name: "GERAL" },
        { id: "alfa", name: "EQUIPE 1 (ALFA)" },
        { id: "bravo", name: "EQUIPE 2 (BRAVO)" }
      ];
    }
    if (!tac.mySubroomId || !tac.subrooms.some(function (s) { return s.id === tac.mySubroomId; })) {
      tac.mySubroomId = tac.subrooms[0].id;
    }
    const found = tac.subrooms.find(function (s) { return s.id === tac.mySubroomId; }) || tac.subrooms[0];
    tac.mySubroomName = found ? found.name : "GERAL";
    return tac.subrooms;
  }

  function saveSubroomsLocal(tac) {
    try {
      localStorage.setItem("az_tac_subrooms_v1", JSON.stringify(tac.subrooms || []));
      localStorage.setItem("az_tac_my_subroom_id", tac.mySubroomId || "geral");
      localStorage.setItem("az_tac_my_subroom_name", tac.mySubroomName || "GERAL");
      localStorage.setItem("az_tac_comms_scope", tac.commsScope === "subroom" ? "subroom" : "all");
      localStorage.setItem("az_tac_my_shape", tac.myShape || "triangulo");
    } catch (_) {}
  }

  function broadcastSelfPositionUpdate() {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac || !tac.roomCode || !tac.myPos) return;
    if (typeof Az.broadcastPacket !== "function") return;
    Az.broadcastPacket({
      kind: "pos",
      lat: tac.myPos.lat,
      lng: tac.myPos.lng,
      colorId: tac.emergencyActive ? "vermelho" : tac.myColorId,
      shape: tac.myShape || "triangulo",
      subroomId: tac.mySubroomId || "geral",
      subroomName: tac.mySubroomName || "GERAL",
      joinedAt: tac.roomJoinedAt || Date.now(),
      batteryPct: tac.myBatteryPct,
      status: tac.emergencyActive ? "PRIORIDADE SOCORRO" : (typeof Az.getEffectiveMyStatus === "function" ? Az.getEffectiveMyStatus() : "EM PATRULHA"),
      emergency: Boolean(tac.emergencyActive)
    });
  }

  function setMyShape(shapeId) {
    const Az = getAz();
    const tac = getTac();
    if (!tac) return;
    const norm = Az && typeof Az.normalizeOperatorShape === "function"
      ? Az.normalizeOperatorShape(shapeId)
      : (shapeId === "quadrado" || shapeId === "circulo" ? shapeId : "triangulo");
    tac.myShape = norm;
    saveSubroomsLocal(tac);
    if (typeof global.azimuteApplyMyArrowShape === "function") {
      global.azimuteApplyMyArrowShape(norm);
    }
    broadcastSelfPositionUpdate();
    if (Az && typeof Az.renderOnlineMembersList === "function") Az.renderOnlineMembersList();
    syncSubroomWidgets();
    renderSummary();
    scheduleSaveRoomState();
  }

  function setMySubroom(subroomId) {
    const Az = getAz();
    const tac = getTac();
    if (!tac) return;
    const list = ensureSubroomsState(tac);
    const hit = list.find(function (s) { return s.id === subroomId; }) || list[0];
    if (!hit) return;
    tac.mySubroomId = hit.id;
    tac.mySubroomName = hit.name;
    saveSubroomsLocal(tac);
    broadcastSelfPositionUpdate();
    if (Az && typeof Az.renderOnlineMembersList === "function") Az.renderOnlineMembersList();
    syncSubroomWidgets();
    renderSummary();
    scheduleSaveRoomState();
  }

  function addOrRenameSubroom(idOrNull, newNameRaw, switchToIt) {
    const Az = getAz();
    const tac = getTac();
    if (!tac) return null;
    const clean = String(newNameRaw || "").trim().toUpperCase().slice(0, 22);
    if (!clean) {
      if (Az && typeof Az.showToast === "function") Az.showToast("Informe o nome da subsala.");
      return null;
    }
    const list = ensureSubroomsState(tac);
    let target = idOrNull ? list.find(function (s) { return s.id === idOrNull; }) : null;
    if (target) {
      target.name = clean;
      if (tac.mySubroomId === target.id) tac.mySubroomName = clean;
    } else {
      let baseId = slugifySubroomId(clean);
      let uniqueId = baseId;
      let n = 2;
      while (list.some(function (s) { return s.id === uniqueId; })) {
        uniqueId = baseId.slice(0, 9) + "_" + (n++);
      }
      target = { id: uniqueId, name: clean };
      list.push(target);
      if (switchToIt !== false) {
        tac.mySubroomId = target.id;
        tac.mySubroomName = target.name;
      }
    }
    tac.subroomsUpdatedAt = Date.now();
    saveSubroomsLocal(tac);
    if (Az && tac.roomCode && typeof Az.broadcastPacket === "function") {
      Az.broadcastPacket({
        kind: "subrooms_sync",
        subrooms: tac.subrooms,
        updatedAt: tac.subroomsUpdatedAt
      });
      broadcastSelfPositionUpdate();
    }
    syncSubroomWidgets();
    renderSummary();
    scheduleSaveRoomState();
    return target;
  }

  function setCommsScope(scope) {
    const Az = getAz();
    const tac = getTac();
    if (!tac) return;
    tac.commsScope = scope === "subroom" ? "subroom" : "all";
    saveSubroomsLocal(tac);
    syncSubroomWidgets();
    if (Az && typeof Az.showToast === "function") {
      Az.showToast(
        tac.commsScope === "subroom"
          ? ("Áudio/Chat filtrado: apenas " + (tac.mySubroomName || "SUBSALA") + " (Emergência sempre geral)")
          : "Áudio/Chat: TODA A SALA (Geral)"
      );
    }
  }

  function handleSubroomsSync(pkt) {
    const tac = getTac();
    if (!tac || !pkt || !Array.isArray(pkt.subrooms)) return;
    const incomingTs = Number(pkt.updatedAt || 0) || Date.now();
    if (incomingTs < (tac.subroomsUpdatedAt || 0)) return;
    const valid = pkt.subrooms.filter(function (s) {
      return s && s.id && s.name;
    }).map(function (s) {
      return { id: String(s.id).slice(0, 16), name: String(s.name).trim().toUpperCase().slice(0, 22) };
    });
    if (!valid.length) return;
    tac.subrooms = valid;
    tac.subroomsUpdatedAt = incomingTs;
    const cur = valid.find(function (s) { return s.id === tac.mySubroomId; });
    if (cur) tac.mySubroomName = cur.name;
    saveSubroomsLocal(tac);
    syncSubroomWidgets();
    renderSummary();
    scheduleSaveRoomState();
  }

  function ensureShapeTeamNamesState(tac) {
    const def = { triangulo: "Alfa", quadrado: "Bravo", circulo: "Charlie" };
    if (!tac) return def;
    if (!tac.shapeTeamNames || typeof tac.shapeTeamNames !== "object") {
      try {
        const raw = JSON.parse(localStorage.getItem("az_tac_shape_names_v1") || "null");
        tac.shapeTeamNames = raw && typeof raw === "object"
          ? {
              triangulo: String(raw.triangulo || "Alfa").trim().slice(0, 18) || "Alfa",
              quadrado: String(raw.quadrado || "Bravo").trim().slice(0, 18) || "Bravo",
              circulo: String(raw.circulo || "Charlie").trim().slice(0, 18) || "Charlie"
            }
          : Object.assign({}, def);
      } catch (_) {
        tac.shapeTeamNames = Object.assign({}, def);
      }
    }
    return tac.shapeTeamNames;
  }

  function setShapeTeamName(shapeId, teamName) {
    const Az = getAz();
    const tac = getTac();
    if (!tac) return null;
    const names = ensureShapeTeamNamesState(tac);
    const sid = (shapeId === "quadrado" || shapeId === "circulo") ? shapeId : "triangulo";
    const defName = sid === "triangulo" ? "Alfa" : (sid === "quadrado" ? "Bravo" : "Charlie");
    const clean = String(teamName || "").trim().slice(0, 18) || defName;
    names[sid] = clean;
    tac.shapeNamesUpdatedAt = Date.now();
    try { localStorage.setItem("az_tac_shape_names_v1", JSON.stringify(names)); } catch (_) {}
    if (Az && tac.roomCode && typeof Az.broadcastPacket === "function") {
      Az.broadcastPacket({ kind: "shape_names_sync", shapeTeamNames: names, updatedAt: tac.shapeNamesUpdatedAt });
    }
    syncSubroomWidgets();
    renderSummary();
    return names;
  }

  function handleShapeNamesSync(pkt) {
    const tac = getTac();
    if (!tac || !pkt || !pkt.shapeTeamNames) return;
    const ts = Number(pkt.updatedAt || 0);
    if (ts >= (tac.shapeNamesUpdatedAt || 0)) {
      const cur = ensureShapeTeamNamesState(tac);
      ["triangulo", "quadrado", "circulo"].forEach(function (k) {
        if (pkt.shapeTeamNames[k]) cur[k] = String(pkt.shapeTeamNames[k]).trim().slice(0, 18);
      });
      tac.shapeNamesUpdatedAt = ts || Date.now();
      try { localStorage.setItem("az_tac_shape_names_v1", JSON.stringify(cur)); } catch (_) {}
      syncSubroomWidgets();
      renderSummary();
    }
  }

  function renderSubroomMount(mountEl) {
    const Az = getAz();
    const tac = getTac();
    if (!mountEl || !Az || !tac) return;
    const subrooms = ensureSubroomsState(tac);
    const shapeNames = ensureShapeTeamNamesState(tac);
    const shapeHex = tac.emergencyActive ? "#EF4444" : Az.getColorHex(tac.myColorId);
    const baseShapes = Array.isArray(Az.TEAM_SHAPES) ? Az.TEAM_SHAPES : [
      { id: "triangulo", label: "Triângulo" },
      { id: "quadrado", label: "Quadrado" },
      { id: "circulo", label: "Círculo" }
    ];
    const shapes = baseShapes.map(function (sh) {
      const fallback = sh.id === "triangulo" ? "Alfa" : (sh.id === "quadrado" ? "Bravo" : "Charlie");
      return { id: sh.id, label: sh.label, team: shapeNames[sh.id] || fallback };
    });
    const isSubScope = tac.commsScope === "subroom";
    const optsHtml = subrooms.map(function (s) {
      const sel = s.id === tac.mySubroomId ? " selected" : "";
      return `<option value="${esc(s.id)}"${sel}>${esc(s.name)}</option>`;
    }).join("");
    const shapesHtml = shapes.map(function (sh) {
      const act = sh.id === (tac.myShape || "triangulo");
      const svg = typeof Az.buildOperatorShapeSvg === "function"
        ? Az.buildOperatorShapeSvg(sh.id, shapeHex, 15, 0, { emergency: Boolean(tac.emergencyActive) })
        : "";
      return `<button type="button" class="az-shape-opt-btn${act ? " is-active" : ""}" data-az-shape-pick="${esc(sh.id)}" title="${esc(sh.label)} = ${esc(sh.team)}">${svg}<span>${esc(sh.label.toUpperCase())} (${esc(sh.team)})</span></button>`;
    }).join("");
    const shapeInputsHtml = shapes.map(function (sh) {
      return `<input type="text" class="az-team-input az-shape-name-inp" data-az-shape-name-inp="${esc(sh.id)}" value="${esc(sh.team)}" maxlength="18" placeholder="${esc(sh.label)}" title="Renomear equipe ${esc(sh.label)}" style="min-height:30px;font-size:12px;padding:2px 6px;">`;
    }).join("");

    mountEl.innerHTML =
      `<div class="az-subroom-widget">` +
        `<div class="az-subroom-hdr">` +
          `<span>SUBSALA / EQUIPE GEOMÉTRICA</span>` +
          `<span class="az-subroom-scope-pill${isSubScope ? " is-sub" : ""}">${isSubScope ? "CHAT/PTT: " + esc(tac.mySubroomName || "SUBSALA") : "CHAT/PTT: TODA SALA"}</span>` +
        `</div>` +
        `<div class="az-subroom-row">` +
          `<select class="az-team-input az-subroom-select" aria-label="Selecionar subsala">${optsHtml}</select>` +
          `<button type="button" class="az-atak-tool-btn az-subroom-rename-btn" title="Renomear subsala atual">EDITAR</button>` +
          `<button type="button" class="az-atak-tool-btn is-active az-subroom-add-btn" title="Criar nova subsala">+ EQUIPE</button>` +
        `</div>` +
        `<div class="az-subroom-edit-row" style="display:none;">` +
          `<input type="text" class="az-team-input az-subroom-name-inp" maxlength="22" placeholder="Ex: ALFA, BRAVO, ROCAM">` +
          `<button type="button" class="az-atak-tool-btn is-active az-subroom-save-btn">SALVAR</button>` +
          `<button type="button" class="az-atak-tool-btn az-subroom-cancel-btn">X</button>` +
        `</div>` +
        `<div class="az-shape-row">` +
          `<div class="az-shape-btns">${shapesHtml}</div>` +
          `<button type="button" class="az-atak-tool-btn az-scope-toggle-btn${isSubScope ? " is-active" : ""}" title="Alternar escopo entre Toda a Sala e Apenas Subsala">` +
            `${isSubScope ? "SÓ SUBSALA" : "TODA SALA"}` +
          `</button>` +
        `</div>` +
        `<div class="az-shape-team-names-row" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;margin-top:4px;">${shapeInputsHtml}</div>` +
      `</div>`;

    let pendingEditMode = "rename";
    const sel = mountEl.querySelector(".az-subroom-select");
    const editRow = mountEl.querySelector(".az-subroom-edit-row");
    const nameInp = mountEl.querySelector(".az-subroom-name-inp");
    if (sel) {
      sel.addEventListener("change", function () {
        setMySubroom(sel.value);
      });
    }
    const openEditor = function (mode) {
      pendingEditMode = mode;
      if (!editRow || !nameInp) return;
      editRow.style.display = "flex";
      nameInp.value = mode === "rename" ? (tac.mySubroomName || "") : "";
      nameInp.focus();
    };
    const rBtn = mountEl.querySelector(".az-subroom-rename-btn");
    const aBtn = mountEl.querySelector(".az-subroom-add-btn");
    const sBtn = mountEl.querySelector(".az-subroom-save-btn");
    const cBtn = mountEl.querySelector(".az-subroom-cancel-btn");
    if (rBtn) rBtn.addEventListener("click", function (ev) { ev.stopPropagation(); openEditor("rename"); });
    if (aBtn) aBtn.addEventListener("click", function (ev) { ev.stopPropagation(); openEditor("add"); });
    if (cBtn) cBtn.addEventListener("click", function (ev) { ev.stopPropagation(); if (editRow) editRow.style.display = "none"; });
    if (sBtn) {
      sBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        const val = nameInp ? nameInp.value : "";
        const res = addOrRenameSubroom(pendingEditMode === "rename" ? tac.mySubroomId : null, val, true);
        if (res && editRow) editRow.style.display = "none";
      });
    }
    mountEl.querySelectorAll("[data-az-shape-pick]").forEach(function (b) {
      b.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setMyShape(b.getAttribute("data-az-shape-pick"));
      });
    });
    mountEl.querySelectorAll("[data-az-shape-name-inp]").forEach(function (inp) {
      inp.addEventListener("change", function (ev) {
        ev.stopPropagation();
        setShapeTeamName(inp.getAttribute("data-az-shape-name-inp"), inp.value);
      });
    });
    const scBtn = mountEl.querySelector(".az-scope-toggle-btn");
    if (scBtn) {
      scBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        setCommsScope(tac.commsScope === "subroom" ? "all" : "subroom");
      });
    }
  }

  function isHostOpenForMount(mountId) {
    if (typeof document === "undefined") return false;
    if (mountId === "azDockSubroomMount") {
      const box = document.getElementById("azDockGroupBox");
      return Boolean(box && box.open);
    }
    if (mountId === "azCommsSubroomMount") {
      const m = document.getElementById("azTeamCommsModal");
      return Boolean(m && m.classList.contains("is-open"));
    }
    if (mountId === "azWaSubroomMount") {
      const w = document.getElementById("azWhatsappGroupModal");
      return Boolean(w && (w.classList.contains("is-open") || w.style.display === "flex"));
    }
    return false;
  }

  function syncSubroomWidgets(forceAll) {
    if (typeof document === "undefined") return;
    ["azDockSubroomMount", "azCommsSubroomMount", "azWaSubroomMount"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      if (forceAll || isHostOpenForMount(id)) {
        renderSubroomMount(el);
      } else {
        el.innerHTML = "";
      }
    });
    const topBadge = document.getElementById("azTopEfetivoCount");
    const Az = getAz();
    if (topBadge && Az && typeof Az.getRoomOnlineCount === "function") {
      topBadge.textContent = String(Az.getRoomOnlineCount());
    }
  }

  // ==================== LATE-JOIN SYNC & TOMBSTONE MERGE ====================
  function pruneDeletedIds(tac) {
    if (!tac.deletedIds || typeof tac.deletedIds !== "object") tac.deletedIds = {};
    const cutoff = Date.now() - TOMBSTONE_TTL_MS;
    Object.keys(tac.deletedIds).forEach(function (k) {
      const ts = Number(tac.deletedIds[k] || 0);
      if (ts > 1e12 && ts < cutoff) delete tac.deletedIds[k];
    });
    return tac.deletedIds;
  }

  function serializeCompactPins(pins, includeLargePhotos) {
    return (pins || []).filter(function (p) { return p && !p.isGhost && p.id; }).map(function (p) {
      const ph = p.photoUrl && (includeLargePhotos || String(p.photoUrl).length <= 2000) ? p.photoUrl : "";
      return {
        id: p.id,
        type: p.type,
        label: p.label,
        rawTitle: p.rawTitle,
        colorHex: p.colorHex,
        iconId: p.iconId || "padrao",
        camAngleDeg: p.camAngleDeg || 0,
        photoUrl: ph,
        lng: p.lng,
        lat: p.lat,
        updatedAt: p.updatedAt || 0
      };
    });
  }

  function buildRoomStateSnapshot(opts) {
    const Az = getAz();
    const tac = getTac();
    if (!tac) return null;
    const compactWire = Boolean(opts && opts.compactWire);
    const alvos = global.AzAlvos && typeof global.AzAlvos.loadTargets === "function"
      ? global.AzAlvos.loadTargets().map(function (t) {
        return {
          id: t.id,
          title: t.title || t.label || "ALVO",
          address: t.address || "",
          status: t.status || "PENDENTE",
          pinType: t.pinType || "alvo",
          notes: t.notes || "",
          lat: t.lat,
          lng: t.lng,
          updatedAt: t.updatedAt || t.createdAt || 0
        };
      })
      : [];
    const wasps = Az && typeof Az.serializeWaspItems === "function"
      ? Az.serializeWaspItems()
      : (tac.waspItems || []).map(function (w) {
        return {
          id: w.id, code: w.code, lat: w.lat, lng: w.lng, state: w.state,
          note: w.note || "", qra: w.qra || "", updatedAtStr: w.updatedAtStr || "",
          floorplanId: w.floorplanId || "", updatedAt: w.updatedAt || 0
        };
      });
    return {
      roomCode: tac.roomCode || "",
      savedAt: Date.now(),
      subrooms: ensureSubroomsState(tac),
      subroomsUpdatedAt: tac.subroomsUpdatedAt || 0,
      pins: serializeCompactPins(tac.pins, !compactWire),
      terrainTraces: (tac.terrainTraces || []).map(function (t) {
        return {
          id: t.id, kind: t.kind, label: t.label, coords: t.coords,
          distanceM: t.distanceM || 0, color: t.color, width: t.width || 5,
          tags: t.tags || [], notes: t.notes || "", updatedAt: t.updatedAt || 0
        };
      }),
      drawStrokes: (tac.drawStrokes || []).map(function (s) {
        return Array.isArray(s)
          ? { id: "stk_" + s.length, coords: s, color: Az ? Az.getColorHex(tac.myColorId) : "#C5A869", width: 4, updatedAt: 0 }
          : { id: s.id, coords: s.coords, color: s.color, width: s.width || s.strokeWidth || 4, updatedAt: s.updatedAt || 0 };
      }),
      tacticalGeoms: JSON.parse(JSON.stringify(tac.tacticalGeoms || [])),
      flags: JSON.parse(JSON.stringify(tac.flags || [])),
      mapTexts: JSON.parse(JSON.stringify(tac.mapTexts || [])),
      circle: tac.circleCenter ? { center: { lng: tac.circleCenter.lng, lat: tac.circleCenter.lat }, radius: tac.circleRadius || 150, updatedAt: tac.circleUpdatedAt || 0 } : null,
      wasps: wasps,
      alvos: alvos,
      deletedIds: Object.assign({}, pruneDeletedIds(tac))
    };
  }

  function hasAnySnapshotData(snap) {
    if (!snap) return false;
    return Boolean(
      (snap.pins && snap.pins.length) ||
      (snap.terrainTraces && snap.terrainTraces.length) ||
      (snap.drawStrokes && snap.drawStrokes.length) ||
      (snap.tacticalGeoms && snap.tacticalGeoms.length) ||
      (snap.flags && snap.flags.length) ||
      (snap.mapTexts && snap.mapTexts.length) ||
      snap.circle ||
      (snap.wasps && snap.wasps.length) ||
      (snap.alvos && snap.alvos.length) ||
      (snap.subroomsUpdatedAt && snap.subroomsUpdatedAt > 0)
    );
  }

  function mergeArrayByIdAndTs(localArr, incomingArr, deletedIds, getLocalTs) {
    const mapById = new Map();
    let changed = 0;
    (localArr || []).forEach(function (it) {
      if (!it || !it.id) return;
      const delTs = deletedIds[it.id] || 0;
      const locTs = getLocalTs(it);
      if (delTs > locTs) {
        changed++;
        return;
      }
      mapById.set(it.id, it);
    });
    (incomingArr || []).forEach(function (inc) {
      if (!inc || !inc.id) return;
      const incTs = getLocalTs(inc);
      const delTs = deletedIds[inc.id] || 0;
      if (delTs >= incTs && delTs > 0) return;
      const ex = mapById.get(inc.id);
      if (!ex) {
        mapById.set(inc.id, inc);
        changed++;
      } else {
        const exTs = getLocalTs(ex);
        if (incTs > exTs) {
          mapById.set(inc.id, Object.assign({}, ex, inc));
          changed++;
        }
      }
    });
    return { items: Array.from(mapById.values()), changed: changed };
  }

  function mergeRoomStateSnapshot(payload, opts) {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac || !payload) return { mergedCount: 0 };
    const options = opts || {};
    let mergedCount = 0;

    // 1. Merge deleted tombstones first
    const delMap = pruneDeletedIds(tac);
    if (payload.deletedIds && typeof payload.deletedIds === "object") {
      Object.keys(payload.deletedIds).forEach(function (id) {
        const ts = Number(payload.deletedIds[id] || 0);
        if (ts > (delMap[id] || 0)) delMap[id] = ts;
      });
    }

    // 2. Subrooms (uniao idempotente preservando renomeacoes mais recentes)
    if (Array.isArray(payload.subrooms) && payload.subrooms.length > 0) {
      const subTs = Number(payload.subroomsUpdatedAt || 0);
      const localList = ensureSubroomsState(tac);
      const isNewer = subTs > (tac.subroomsUpdatedAt || 0);
      let subChanged = false;
      const byId = new Map();
      localList.forEach(function (s) {
        if (s && s.id) byId.set(String(s.id), { id: String(s.id), name: String(s.name || "SUBSALA").toUpperCase() });
      });
      payload.subrooms.forEach(function (inc) {
        if (!inc || !inc.id) return;
        const sid = String(inc.id);
        const sname = String(inc.name || "SUBSALA").trim().toUpperCase().slice(0, 22);
        if (!sname) return;
        if (!byId.has(sid)) {
          if (subTs >= (tac.subroomsUpdatedAt || 0) || options.isIdbRestore) {
            byId.set(sid, { id: sid, name: sname });
            subChanged = true;
          }
        } else if (isNewer || options.isIdbRestore) {
          const exS = byId.get(sid);
          if (exS.name !== sname) {
            exS.name = sname;
            subChanged = true;
          }
        }
      });
      if (subChanged) {
        tac.subrooms = Array.from(byId.values());
        if (subTs > (tac.subroomsUpdatedAt || 0)) tac.subroomsUpdatedAt = subTs;
        const foundSub = tac.subrooms.find(function (s) { return s.id === tac.mySubroomId; });
        if (foundSub) tac.mySubroomName = foundSub.name;
        saveSubroomsLocal(tac);
        syncSubroomWidgets();
        mergedCount++;
      }
    }

    // 3. Pins
    if (Array.isArray(payload.pins)) {
      const localPins = (tac.pins || []).filter(function (p) { return !p.isGhost; });
      const resPins = mergeArrayByIdAndTs(localPins, payload.pins, delMap, function (p) { return Number(p.updatedAt || 0); });
      if (resPins.changed > 0 || options.isIdbRestore) {
        resPins.items.forEach(function (p) {
          if (typeof p.lat === "number" && typeof p.lng === "number") {
            Az.upsertTacticalPin(p, true, true);
          }
        });
        // Prune tombstoned pins from live array
        for (let i = tac.pins.length - 1; i >= 0; i--) {
          const lp = tac.pins[i];
          if (lp && !lp.isGhost && (delMap[lp.id] || 0) > (lp.updatedAt || 0)) {
            (lp.markers || []).forEach(function (m) { try { m.marker.remove(); } catch (_) {} });
            tac.pins.splice(i, 1);
          }
        }
        if (typeof Az.savePinsToStorage === "function") Az.savePinsToStorage();
        mergedCount += resPins.changed;
      }
    }

    // 4. Terrain traces
    if (Array.isArray(payload.terrainTraces)) {
      const resTrc = mergeArrayByIdAndTs(tac.terrainTraces || [], payload.terrainTraces, delMap, function (t) { return Number(t.updatedAt || 0); });
      if (resTrc.changed > 0) {
        tac.terrainTraces = resTrc.items;
        if (typeof Az.saveTerrainTracesToStorage === "function") Az.saveTerrainTracesToStorage();
        if (typeof Az.renderTerrainTracesOnMaps === "function") Az.renderTerrainTracesOnMaps(true, true);
        mergedCount += resTrc.changed;
      }
    }

    // 5. Freehand strokes
    if (Array.isArray(payload.drawStrokes)) {
      const resStk = mergeArrayByIdAndTs(tac.drawStrokes || [], payload.drawStrokes, delMap, function (s) { return Number(s.updatedAt || 0); });
      if (resStk.changed > 0) {
        tac.drawStrokes = resStk.items;
        if (typeof Az.saveDrawStrokesToStorage === "function") Az.saveDrawStrokesToStorage();
        if (typeof Az.renderFreehandStrokes === "function") Az.renderFreehandStrokes(true, true);
        mergedCount += resStk.changed;
      }
    }

    // 6. Tactical geoms
    if (Array.isArray(payload.tacticalGeoms)) {
      const resGeom = mergeArrayByIdAndTs(tac.tacticalGeoms || [], payload.tacticalGeoms, delMap, function (g) { return Number(g.updatedAt || 0); });
      if (resGeom.changed > 0) {
        tac.tacticalGeoms = resGeom.items;
        if (typeof Az.renderTacticalGeomsOnMaps === "function") Az.renderTacticalGeomsOnMaps();
        mergedCount += resGeom.changed;
      }
    }

    // 7. Flags
    if (Array.isArray(payload.flags)) {
      const resFlags = mergeArrayByIdAndTs(tac.flags || [], payload.flags, delMap, function (f) { return Number(f.updatedAt || 0); });
      if (resFlags.changed > 0) {
        tac.flags = resFlags.items;
        if (typeof Az.renderFlagsOnMaps === "function") Az.renderFlagsOnMaps(true);
        mergedCount += resFlags.changed;
      }
    }

    // 8. Map texts
    if (Array.isArray(payload.mapTexts)) {
      const resTexts = mergeArrayByIdAndTs(tac.mapTexts || [], payload.mapTexts, delMap, function (t) { return Number(t.updatedAt || 0); });
      if (resTexts.changed > 0) {
        tac.mapTexts = resTexts.items;
        if (typeof Az.renderMapTextsOnMaps === "function") Az.renderMapTextsOnMaps(true);
        mergedCount += resTexts.changed;
      }
    }

    // 9. Circle perimeter
    if (payload.circle && payload.circle.center && typeof Az.renderCircleOnMaps === "function") {
      const cTs = Number(payload.circle.updatedAt || 0);
      if (!tac.circleCenter || cTs > (tac.circleUpdatedAt || 0)) {
        tac.circleUpdatedAt = cTs;
        Az.renderCircleOnMaps(payload.circle.center.lng, payload.circle.center.lat, payload.circle.radius || 150, true, true);
        mergedCount++;
      }
    }

    // 10. WASP points
    if (Array.isArray(payload.wasps)) {
      const localWasps = Az && typeof Az.serializeWaspItems === "function" ? Az.serializeWaspItems() : (tac.waspItems || []);
      const resWasps = mergeArrayByIdAndTs(localWasps, payload.wasps, delMap, function (w) { return Number(w.updatedAt || 0); });
      if (resWasps.changed > 0 && typeof Az.upsertWaspMarker === "function") {
        resWasps.items.forEach(function (w) { Az.upsertWaspMarker(w, true); });
        if (typeof Az.saveWaspsToStorage === "function") Az.saveWaspsToStorage();
        if (typeof Az.syncWaspHudBar === "function") Az.syncWaspHudBar();
        mergedCount += resWasps.changed;
      }
    }

    // 11. Shared Alvos / Targets
    if (Array.isArray(payload.alvos) && global.AzAlvos && typeof global.AzAlvos.loadTargets === "function" && typeof global.AzAlvos.saveTargets === "function") {
      const localAlvos = global.AzAlvos.loadTargets();
      const resAlvos = mergeArrayByIdAndTs(localAlvos, payload.alvos, delMap, function (a) { return Number(a.updatedAt || a.createdAt || 0); });
      if (resAlvos.changed > 0) {
        global.AzAlvos.saveTargets(resAlvos.items);
        if (typeof global.AzAlvos.syncMapMarkers === "function") global.AzAlvos.syncMapMarkers();
        mergedCount += resAlvos.changed;
      }
    }

    if (mergedCount > 0) {
      renderSummary();
      scheduleSaveRoomState();
      if (!options.silent && typeof Az.showToast === "function") {
        Az.showToast("Sincronia de sala: " + mergedCount + " itens táticos atualizados.");
      }
    }
    return { mergedCount: mergedCount };
  }

  function requestRoomStateSync(reason) {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac || !tac.roomCode) return false;
    const now = Date.now();
    if (reason !== "force" && now - lastSyncReqAt < SYNC_COOLDOWN_MS) return false;
    lastSyncReqAt = now;
    const reqId = "sr_" + now + "_" + String(tac.myId || "").slice(0, 6);
    if (typeof Az.broadcastPacket === "function") {
      return Az.broadcastPacket({
        kind: "state_sync_req",
        reqId: reqId,
        sinceTs: now,
        joinedAt: tac.roomJoinedAt || now
      });
    }
    return false;
  }

  function isLowestJoinedResponder(tac, requesterUid) {
    const myJoined = Number(tac.roomJoinedAt || 0) || Date.now();
    const peers = Object.values(tac.teammates || {}).filter(function (m) {
      return m && m.uid && m.uid !== requesterUid && m.uid !== tac.myId && !m.offline;
    });
    for (let i = 0; i < peers.length; i++) {
      const p = peers[i];
      const pJoined = Number(p.joinedAt || p.ts || 0) || Date.now();
      if (pJoined < myJoined) return false;
      if (pJoined === myJoined && String(p.uid) < String(tac.myId)) return false;
    }
    return true;
  }

  function handleStateSyncReq(pkt) {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac || !pkt || pkt.uid === tac.myId || !tac.roomCode) return;
    const snap = buildRoomStateSnapshot({ compactWire: true });
    if (!hasAnySnapshotData(snap)) return;
    const reqId = String(pkt.reqId || ("req_" + (pkt.uid || "") + "_" + (pkt.sinceTs || "")));
    if (seenReqResponses.has(reqId)) return;

    const isPrimary = isLowestJoinedResponder(tac, pkt.uid);
    const delayMs = isPrimary ? 160 : (950 + Math.floor(Math.random() * 250));
    if (pendingReqTimers.has(reqId)) clearTimeout(pendingReqTimers.get(reqId));
    const tId = setTimeout(function () {
      pendingReqTimers.delete(reqId);
      if (seenReqResponses.has(reqId) || !tac.roomCode) return;
      seenReqResponses.add(reqId);
      Az.broadcastPacket({
        kind: "state_sync_res",
        reqId: reqId,
        targetUid: pkt.uid || "",
        payload: snap
      });
    }, delayMs);
    pendingReqTimers.set(reqId, tId);
  }

  function handleStateSyncRes(pkt) {
    const tac = getTac();
    if (!tac || !pkt) return;
    if (pkt.reqId) {
      seenReqResponses.add(String(pkt.reqId));
      const pTimer = pendingReqTimers.get(String(pkt.reqId));
      if (pTimer) {
        clearTimeout(pTimer);
        pendingReqTimers.delete(String(pkt.reqId));
      }
    }
    if (pkt.targetUid && pkt.targetUid !== tac.myId) return;
    const payload = pkt.payload || pkt;
    return mergeRoomStateSnapshot(payload, { isWire: true });
  }

  // ==================== INDEXEDDB ROOM SESSION PERSISTENCE ====================
  async function saveRoomStateIdbNow() {
    const tac = getTac();
    if (!tac || !tac.roomCode || !global.AzIdb || typeof global.AzIdb.put !== "function") return false;
    const room = String(tac.roomCode).trim().toUpperCase();
    const snap = buildRoomStateSnapshot({ compactWire: false });
    if (!snap) return false;
    snap.id = ROOM_IDB_PREFIX + room;
    snap.mySubroomId = tac.mySubroomId || "geral";
    snap.mySubroomName = tac.mySubroomName || "GERAL";
    snap.myShape = tac.myShape || "triangulo";
    snap.commsScope = tac.commsScope || "all";
    try {
      await global.AzIdb.put("packages", snap);
      await global.AzIdb.put("packages", { id: ROOM_LAST_KEY, roomCode: room, updatedAt: Date.now() });
      return true;
    } catch (_) {
      return false;
    }
  }

  function scheduleSaveRoomState() {
    const tac = getTac();
    if (!tac || !tac.roomCode) return;
    clearTimeout(persistTimer);
    persistTimer = setTimeout(function () {
      saveRoomStateIdbNow().catch(function () {});
    }, 260);
  }

  async function restoreRoomStateFromIdb(explicitRoomCode) {
    const tac = getTac();
    if (!tac || !global.AzIdb || typeof global.AzIdb.get !== "function") return { restored: false, mergedCount: 0 };
    let targetRoom = String(explicitRoomCode || tac.roomCode || localStorage.getItem("az_tac_room") || "").trim().toUpperCase();
    if (!targetRoom) {
      try {
        const lastPtr = await global.AzIdb.get("packages", ROOM_LAST_KEY);
        if (lastPtr && lastPtr.roomCode) targetRoom = String(lastPtr.roomCode).trim().toUpperCase();
      } catch (_) {}
    }
    if (!targetRoom) return { restored: false, mergedCount: 0 };
    try {
      const saved = await global.AzIdb.get("packages", ROOM_IDB_PREFIX + targetRoom);
      if (!saved) return { restored: false, mergedCount: 0 };
      if (saved.mySubroomId) tac.mySubroomId = saved.mySubroomId;
      if (saved.mySubroomName) tac.mySubroomName = saved.mySubroomName;
      if (saved.myShape) tac.myShape = saved.myShape;
      if (saved.commsScope) tac.commsScope = saved.commsScope;
      saveSubroomsLocal(tac);
      const res = mergeRoomStateSnapshot(saved, { isIdbRestore: true, silent: true });
      syncSubroomWidgets();
      renderSummary();
      return { restored: true, mergedCount: res.mergedCount, roomCode: targetRoom };
    } catch (_) {
      return { restored: false, mergedCount: 0 };
    }
  }

  function onRoomJoined(roomCode) {
    syncSubroomWidgets();
    renderSummary();
    restoreRoomStateFromIdb(roomCode).then(function () {
      scheduleSaveRoomState();
    }).catch(function () {});
  }

  // ==================== TEAM SUMMARY PANEL ("EFETIVO") ====================
  function getSelfLiveQthText() {
    const hudStreet = typeof document !== "undefined" ? document.getElementById("azHudStreetLine") : null;
    const streetTxt = hudStreet ? String(hudStreet.textContent || "").trim() : "";
    if (streetTxt && !/Localizando/i.test(streetTxt)) return streetTxt;
    const tac = getTac();
    if (tac && tac.myPos && typeof tac.myPos.lat === "number") {
      return `${tac.myPos.lat.toFixed(5)}, ${tac.myPos.lng.toFixed(5)}`;
    }
    return "Localizando QTH...";
  }

  const RANK_ORDER = [
    "CEL", "TEN CEL", "MAJ", "CAP", "1º TEN", "1 TEN", "2º TEN", "2 TEN",
    "ASP", "SUBTEN", "ST", "1º SGT", "1 SGT", "2º SGT", "2 SGT", "3º SGT", "3 SGT",
    "CB", "SD", "SD 2ª CL", "SD 2 CL", "SD 2A CL"
  ];
  function getRankWeight(rankStr) {
    const r = String(rankStr || "").trim().toUpperCase();
    if (!r) return 999;
    const exact = RANK_ORDER.indexOf(r);
    if (exact >= 0) return exact;
    if (r.indexOf("2ª CL") >= 0 || r.indexOf("2 CL") >= 0) return RANK_ORDER.indexOf("SD 2ª CL");
    if (r.indexOf("SD") >= 0) return RANK_ORDER.indexOf("SD");
    if (r.indexOf("CB") >= 0) return RANK_ORDER.indexOf("CB");
    if (r.indexOf("3") >= 0 && r.indexOf("SGT") >= 0) return RANK_ORDER.indexOf("3º SGT");
    if (r.indexOf("2") >= 0 && r.indexOf("SGT") >= 0) return RANK_ORDER.indexOf("2º SGT");
    if (r.indexOf("1") >= 0 && r.indexOf("SGT") >= 0) return RANK_ORDER.indexOf("1º SGT");
    if (r.indexOf("SUB") >= 0) return RANK_ORDER.indexOf("SUBTEN");
    if (r.indexOf("ASP") >= 0) return RANK_ORDER.indexOf("ASP");
    if (r.indexOf("2") >= 0 && r.indexOf("TEN") >= 0) return RANK_ORDER.indexOf("2º TEN");
    if (r.indexOf("1") >= 0 && r.indexOf("TEN") >= 0) return RANK_ORDER.indexOf("1º TEN");
    if (r.indexOf("CAP") >= 0) return RANK_ORDER.indexOf("CAP");
    if (r.indexOf("MAJ") >= 0) return RANK_ORDER.indexOf("MAJ");
    if (r.indexOf("TEN CEL") >= 0) return RANK_ORDER.indexOf("TEN CEL");
    if (r.indexOf("CEL") >= 0) return RANK_ORDER.indexOf("CEL");
    return 999;
  }
  function getRoleWeight(roleStr) {
    const r = String(roleStr || "").trim().toUpperCase();
    if (r.indexOf("CMT") >= 0 || r.indexOf("ADM") >= 0 || r.indexOf("01") === 0) return 0;
    if (r.indexOf("MOT") >= 0 || r.indexOf("MPT") >= 0 || r.indexOf("02") === 0) return 1;
    if (r.indexOf("P1") >= 0 || r.indexOf("03") === 0) return 2;
    if (r.indexOf("P2") >= 0 || r.indexOf("04") === 0) return 3;
    if (r.indexOf("DRONE") >= 0) return 4;
    if (r.indexOf("K9") >= 0) return 5;
    return 6;
  }
  function haversineDistM(lat1, lng1, lat2, lng2) {
    if (![lat1, lng1, lat2, lng2].every(Number.isFinite)) return null;
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  let activeSummarySort = "padrao";
  let activeSummarySort2 = "alfa";
  let activeDimFilter = "all";
  let activeDimSubValue = "ALL";

  function compareByCriterion(a, b, mode) {
    if (mode === "funcao") return getRoleWeight(a.crewRole) - getRoleWeight(b.crewRole);
    if (mode === "equipe") return String(a.subroomName || a.colorHex).localeCompare(String(b.subroomName || b.colorHex));
    if (mode === "perto") return (a.distM != null ? a.distM : 9e9) - (b.distM != null ? b.distM : 9e9);
    if (mode === "longe") return (b.distM != null ? b.distM : -1) - (a.distM != null ? a.distM : -1);
    if (mode === "sinal") return b.sigRank - a.sigRank;
    if (mode === "antiguidade") return getRankWeight(a.rank) - getRankWeight(b.rank);
    if (mode === "altitude_desc") return (b.altM != null ? b.altM : -9e9) - (a.altM != null ? a.altM : -9e9);
    if (mode === "altitude_asc") return (a.altM != null ? a.altM : 9e9) - (b.altM != null ? b.altM : 9e9);
    if (mode === "padrao") return (a.isSelf !== b.isSelf) ? (a.isSelf ? -1 : 1) : 0;
    return 0;
  }

  function openMemberProfileSummaryModal(op) {
    if (typeof document === "undefined" || !op) return;
    const old = document.getElementById("azMemberProfileSummaryOverlay");
    if (old) old.remove();
    const ov = document.createElement("div");
    ov.id = "azMemberProfileSummaryOverlay";
    ov.style.cssText = "position:fixed;inset:0;z-index:100220;background:rgba(13,13,13,0.88);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";
    const photoUrl = String(op.photoUrl || "").trim();
    const initTxt = String(op.qra || "AZ").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "AZ";
    const avatarHtml = (photoUrl && /^data:image\/|^https?:\/\//i.test(photoUrl))
      ? `<img src="${esc(photoUrl)}" alt="" style="width:58px;height:58px;border-radius:50%;object-fit:cover;border:2px solid ${esc(op.colorHex || "#C5A869")};flex-shrink:0;" />`
      : `<div style="width:58px;height:58px;border-radius:50%;background:#1F1F1F;border:2px solid ${esc(op.colorHex || "#C5A869")};color:#C5A869;font:700 18px var(--az-font-sans,system-ui,sans-serif);display:flex;align-items:center;justify-content:center;flex-shrink:0;">${esc(initTxt)}</div>`;
    const chipsHtml = function (arr, emptyTxt) {
      if (!Array.isArray(arr) || !arr.length) return `<span style="color:#8A8A8A;font-size:13px;">${emptyTxt}</span>`;
      return arr.map(function (it) {
        return `<span style="padding:4px 10px;border-radius:99px;background:#1F1F1F;border:1px solid rgba(255,255,255,0.1);color:#F2F2F2;font:600 12px var(--az-font-sans,system-ui,sans-serif);">${esc(it)}</span>`;
      }).join("");
    };
    const aprsSvg = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="${op.aprsK1 ? "#C5A869" : "#8A8A8A"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 10v4a2 2 0 0 0 2 2h2l3 3V5L8 8H6a2 2 0 0 0-2 2z"/><path d="M15 9a4 4 0 0 1 0 6"/><path d="M18 6a8 8 0 0 1 0 12"/></svg>`;
    ov.innerHTML =
      `<div style="width:min(410px,100%);max-height:88vh;overflow-y:auto;background:#161616;border:1px solid rgba(255,255,255,0.1);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:14px;color:#F2F2F2;box-shadow:0 18px 40px rgba(0,0,0,0.75);box-sizing:border-box;">` +
        `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">` +
          `<div style="display:flex;align-items:center;gap:12px;min-width:0;">` +
            avatarHtml +
            `<div style="min-width:0;">` +
              `<div style="font:700 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(op.qra)}</div>` +
              `<div style="font:500 13px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">${esc([op.rank, op.crewRole, op.subroomName].filter(Boolean).join(" • ") || "Integrante")}</div>` +
              (op.secondaryRole ? `<div style="font:400 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Fun\u00E7\u00E3o secund\u00E1ria: ${esc(op.secondaryRole)}</div>` : "") +
            `</div>` +
          `</div>` +
          `<button type="button" id="azCloseMemberProfBtn" class="az-btn-secondary" style="min-height:40px;padding:6px 12px;font-size:13px;">Fechar</button>` +
        `</div>` +
        `<div style="background:#0D0D0D;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:8px;">` +
          `<div style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">COMUNICA\u00C7\u00D5ES E R\u00C1DIO</div>` +
          `<div style="font-size:14px;color:#F2F2F2;">Rede copiando: <strong>${esc(op.radioNet || "N\u00E3o informada")}</strong></div>` +
          `<div style="font-size:14px;color:#F2F2F2;">R\u00E1dio adicional: <strong>${esc(op.radioModel || "Nenhum / Padr\u00E3o")}</strong></div>` +
          `<div style="display:flex;align-items:center;gap:8px;padding:8px 10px;border-radius:10px;background:#161616;border:1px solid ${op.aprsK1 ? "rgba(197,168,105,0.45)" : "rgba(255,255,255,0.08)"};">` +
            aprsSvg +
            `<div style="font-size:13px;color:${op.aprsK1 ? "#F2F2F2" : "#8A8A8A"};">${op.aprsK1 ? "Cabo APRS K1 dispon\u00EDvel (enlace via r\u00E1dio pronto)" : "Sem cabo APRS K1 informado"}</div>` +
          `</div>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:6px;">` +
          `<div style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">EQUIPAMENTOS DO TURNO</div>` +
          `<div style="display:flex;flex-wrap:wrap;gap:6px;">${chipsHtml(op.equipments, "Nenhum equipamento marcado")}</div>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:6px;">` +
          `<div style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">CAPACITA\u00C7\u00D5ES E HABILITA\u00C7\u00D5ES</div>` +
          `<div style="display:flex;flex-wrap:wrap;gap:6px;">${chipsHtml(op.skills, "Nenhuma informada")}</div>` +
        `</div>` +
        `<div style="display:flex;flex-direction:column;gap:6px;">` +
          `<div style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">SISTEMAS COM ACESSO</div>` +
          `<div style="display:flex;flex-wrap:wrap;gap:6px;">${chipsHtml(op.systems, "Nenhum informado")}</div>` +
        `</div>` +
        `<div style="display:flex;gap:8px;padding-top:4px;">` +
          `<button type="button" id="azMemberProfLocBtn" class="az-btn-primary" style="flex:1;">Ver no Mapa</button>` +
          (op.isSelf
            ? `<button type="button" id="azMemberProfEditBtn" class="az-btn-secondary" style="flex:1;">Editar Perfil</button>`
            : `<button type="button" id="azMemberProfInspBtn" class="az-btn-secondary" style="flex:1;">Detalhes / Enlace</button>`) +
        `</div>` +
      `</div>`;
    document.body.appendChild(ov);
    ov.addEventListener("click", function (ev) { if (ev.target === ov) ov.remove(); });
    const closeBtn = ov.querySelector("#azCloseMemberProfBtn");
    if (closeBtn) closeBtn.addEventListener("click", function () { ov.remove(); });
    const locBtn = ov.querySelector("#azMemberProfLocBtn");
    if (locBtn) {
      locBtn.addEventListener("click", function () {
        ov.remove();
        const modal = document.getElementById("azTeamSummaryModal");
        if (modal) modal.classList.remove("is-open");
        const Az = getAz();
        const m = Az && Az.getActiveMap && Az.getActiveMap();
        if (m && typeof op.lat === "number" && typeof op.lng === "number") {
          m.flyTo({ center: [op.lng, op.lat], zoom: Math.max(m.getZoom(), 17), essential: true });
        }
      });
    }
    const editBtn = ov.querySelector("#azMemberProfEditBtn");
    if (editBtn) {
      editBtn.addEventListener("click", function () {
        ov.remove();
        const modal = document.getElementById("azTeamSummaryModal");
        if (modal) modal.classList.remove("is-open");
        if (global.AzRedeMensagens && typeof global.AzRedeMensagens.openProfileSettings === "function") {
          global.AzRedeMensagens.openProfileSettings();
        } else if (typeof global.showView === "function") {
          global.showView("rede");
        }
      });
    }
    const inspBtn = ov.querySelector("#azMemberProfInspBtn");
    if (inspBtn) {
      inspBtn.addEventListener("click", function () {
        ov.remove();
        const Az = getAz();
        const modal = document.getElementById("azTeamSummaryModal");
        if (modal) modal.classList.remove("is-open");
        if (op.mateRef && Az && typeof Az.openMateInspector === "function") Az.openMateInspector(op.mateRef);
      });
    }
  }

  function buildOperatorSummaryList() {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac) return [];
    const extSelf = (global.AzRedeMensagens && typeof global.AzRedeMensagens.getExtendedProfile === "function")
      ? (global.AzRedeMensagens.getExtendedProfile() || {})
      : {};
    const selfPhoto = (global.AzRedeMensagens && typeof global.AzRedeMensagens.getProfilePhoto === "function")
      ? global.AzRedeMensagens.getProfilePhoto()
      : "";
    const list = [];
    const selfShape = typeof Az.normalizeOperatorShape === "function" ? Az.normalizeOperatorShape(tac.myShape) : (tac.myShape || "triangulo");
    const selfColorHex = tac.emergencyActive ? "#EF4444" : (tac.myColorHex || Az.getColorHex(tac.myColorId));
    const selfAlt = (tac.myPos && Number.isFinite(Number(tac.myPos.alt))) ? Number(tac.myPos.alt) : (Number.isFinite(Number(tac.myAlt)) ? Number(tac.myAlt) : null);
    list.push({
      isSelf: true,
      uid: tac.myId || "self",
      qra: (tac.myQra || "VOCÊ") + " (VOCÊ)",
      crewRole: tac.myCrewRole || "",
      colorHex: selfColorHex,
      shape: selfShape,
      subroomId: tac.mySubroomId || "geral",
      subroomName: tac.mySubroomName || "GERAL",
      emergency: Boolean(tac.emergencyActive),
      status: tac.emergencyActive ? "PRIORIDADE SOCORRO" : (typeof Az.getEffectiveMyStatus === "function" ? Az.getEffectiveMyStatus() : "EM PATRULHA"),
      qth: getSelfLiveQthText(),
      distText: "0 m",
      distM: 0,
      altM: selfAlt,
      sigRank: (Az.isLocalOnlineInRoom && Az.isLocalOnlineInRoom()) ? 3 : 1,
      rank: extSelf.rank || tac.myRank || "",
      secondaryRole: extSelf.secondaryRole || "",
      radioModel: extSelf.radioModel || "",
      radioNet: extSelf.radioNet || "",
      aprsK1: Boolean(extSelf.aprsK1),
      equipments: Array.isArray(extSelf.equipments) ? extSelf.equipments : [],
      skills: Array.isArray(extSelf.skills) ? extSelf.skills : [],
      systems: Array.isArray(extSelf.systems) ? extSelf.systems : [],
      photoUrl: selfPhoto || "",
      batteryPct: typeof tac.myBatteryPct === "number" ? tac.myBatteryPct : null,
      sigLabel: Az.isMqttRadioEnabled && !Az.isMqttRadioEnabled() ? "RÁDIO OFF" : (Az.isLocalOnlineInRoom && Az.isLocalOnlineInRoom() ? "AO VIVO" : "LOCAL"),
      sigColor: tac.emergencyActive ? "#EF4444" : (Az.isLocalOnlineInRoom && Az.isLocalOnlineInRoom() ? "#4ADE80" : "#F59E0B"),
      offline: false,
      lat: tac.myPos ? tac.myPos.lat : null,
      lng: tac.myPos ? tac.myPos.lng : null,
      phone: ""
    });

    Object.values(tac.teammates || {}).forEach(function (m) {
      if (!m || !m.uid) return;
      const sig = typeof Az.getSignalVisuals === "function" ? Az.getSignalVisuals(m) : { label: "ONLINE", color: "#4ADE80", offline: false };
      const prox = tac.myPos && typeof Az.formatMateProximity === "function" ? Az.formatMateProximity(m) : null;
      const distText = prox ? prox.fullText : (typeof m.lat === "number" ? "GPS ativo" : "--");
      const distM = (tac.myPos && typeof m.lat === "number" && typeof m.lng === "number")
        ? haversineDistM(tac.myPos.lat, tac.myPos.lng, m.lat, m.lng)
        : null;
      const mCol = m.emergency ? "#EF4444" : (m.colorHex || Az.getColorHex(m.colorId));
      const qthParts = [m.qth, m.sentidoVia, m.suburb].filter(Boolean);
      const qthStr = (prox && prox.sameWifiQth)
        ? ("Mesmo QTH (Wi-Fi PC)" + (m.qth ? (" • " + m.qth) : ""))
        : (qthParts.length ? qthParts[0] : (typeof m.lat === "number" ? `${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}` : "Sem coordenadas"));
      const ageSec = sig.ageSec != null ? sig.ageSec : 0;
      const sigRank = sig.offline ? 0 : (ageSec < 15 ? 3 : (ageSec < 45 ? 2 : 1));
      list.push({
        isSelf: false,
        uid: m.uid,
        qra: m.qra || "INTEGRANTE",
        crewRole: m.crewRole || "",
        colorHex: mCol,
        shape: typeof Az.normalizeOperatorShape === "function" ? Az.normalizeOperatorShape(m.shape) : (m.shape || "triangulo"),
        subroomId: m.subroomId || "geral",
        subroomName: m.subroomName || "GERAL",
        emergency: Boolean(m.emergency),
        status: m.emergency ? "PRIORIDADE SOCORRO" : (m.status || "EM PATRULHA"),
        qth: qthStr,
        distText: distText,
        distM: distM,
        altM: Number.isFinite(Number(m.alt)) ? Number(m.alt) : null,
        sigRank: sigRank,
        rank: m.rank || "",
        secondaryRole: m.secondaryRole || "",
        radioModel: m.radioModel || "",
        radioNet: m.radioNet || "",
        aprsK1: Boolean(m.aprsK1),
        equipments: Array.isArray(m.equipments) ? m.equipments : [],
        skills: Array.isArray(m.skills) ? m.skills : [],
        systems: Array.isArray(m.systems) ? m.systems : [],
        photoUrl: m.photoUrl || "",
        batteryPct: typeof m.batteryPct === "number" ? m.batteryPct : null,
        sigLabel: m.emergency ? "SOCORRO" : sig.label,
        sigColor: m.emergency ? "#EF4444" : sig.color,
        offline: Boolean(sig.offline),
        lat: m.lat,
        lng: m.lng,
        phone: m.phone || "",
        mateRef: m
      });
    });

    list.sort(function (a, b) {
      if (a.emergency !== b.emergency) return a.emergency ? -1 : 1;
      const d1 = compareByCriterion(a, b, activeSummarySort);
      if (d1 !== 0) return d1;
      if (activeSummarySort2 && activeSummarySort2 !== "alfa" && activeSummarySort2 !== activeSummarySort) {
        const d2 = compareByCriterion(a, b, activeSummarySort2);
        if (d2 !== 0) return d2;
      }
      return String(a.qra).localeCompare(String(b.qra));
    });
    return list;
  }

  function ensureSummaryModalShell() {
    if (typeof document === "undefined") return null;
    const Az = getAz();
    const modal = document.getElementById("azTeamSummaryModal");
    if (!modal || modal.dataset.azShellReady === "1") return modal;
    modal.dataset.azShellReady = "1";
    modal.innerHTML =
      `<div class="az-summary-modal-hdr">` +
        `<div style="display:flex;align-items:center;gap:8px;min-width:0;">` +
          `<span style="font-size:13px;font-weight:700;color:#C5A869;letter-spacing:0.5px;">EFETIVO</span>` +
          `<span id="azTeamSummaryOnlineBadge" style="font-size:12px;font-weight:700;color:#4ADE80;background:#0D0D0D;border:1px solid #C5A869;border-radius:999px;padding:2px 8px;">1 INTEGRANTE</span>` +
        `</div>` +
        `<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">` +
          `<button type="button" id="azTeamSummaryRefreshBtn" class="az-atak-tool-btn" style="min-height:36px !important;padding:0 9px !important;font-size:12px !important;border-color:#C5A869 !important;color:#C5A869 !important;">SINCRONIZAR</button>` +
          `<button type="button" id="azCloseTeamSummaryBtn" class="az-atak-tool-btn" style="min-height:36px !important;min-width:36px !important;padding:0 10px !important;" aria-label="Fechar resumo da equipe">✕</button>` +
        `</div>` +
      `</div>` +
      `<div id="azTeamSummaryRoomBar" style="display:none;padding:6px 12px;background:#161616;border-bottom:1px solid rgba(255,255,255,0.08);flex-wrap:wrap;gap:8px;align-items:center;justify-content:space-between;">` +
        `<span id="azTeamSumCallStatusTxt" style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;"></span>` +
        `<button type="button" id="azTeamSumLeaveBtn" style="min-height:32px;padding:4px 10px;border-radius:8px;border:1px solid #C95B5B;background:#161616;color:#C95B5B;font:600 12px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">Sair</button>` +
      `</div>` +
      `<div id="azTeamSummaryFilterRow" class="az-summary-filter-row" style="position:relative;"></div>` +
      `<div id="azTeamSummaryBody" class="az-summary-body"></div>` + `<div id="azTeamSummaryLastPosBox" style="padding:8px 12px;border-top:1px solid rgba(255,255,255,0.08);background:#0D0D0D;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:12px;"></div>`;
    if (Az && typeof Az.onClick === "function") {
      Az.onClick("azCloseTeamSummaryBtn", closeSummaryModal);
      Az.onClick("azTeamSummaryRefreshBtn", function () {
        renderSummary();
        requestRoomStateSync("force");
        const t = getTac();
        if (t && t.teammates && typeof Az.triggerAutoEnlaceCheckForMate === "function") {
          Object.values(t.teammates).forEach(function (m) {
            if (m && m.uid) {
              try { Az.triggerAutoEnlaceCheckForMate(m, "manual_sync"); } catch (_) {}
            }
          });
        }
        if (typeof Az.runAutoStaticEnlaceSweep === "function") {
          try { Az.runAutoStaticEnlaceSweep(); } catch (_) {}
        }
        if (typeof Az.showToast === "function") Az.showToast("Sincronizando e testando enlace...", 1800);
      });
      Az.onClick("azTeamSumLeaveBtn", function () {
        if (typeof Az.leaveRoom === "function") Az.leaveRoom();
        if (global.AzTransport && typeof global.AzTransport.leaveRoomChannel === "function") {
          global.AzTransport.leaveRoomChannel();
        }
        try { localStorage.removeItem("az_active_map_call_conv_v1"); } catch (_) {}
        renderSummary();
      });
    }
    return modal;
  }

  function renderSummary() {
    if (typeof document === "undefined") return;
    const Az = getAz();
    const tac = getTac();
    const topBadge = document.getElementById("azTopEfetivoCount");
    if (topBadge && Az && typeof Az.getRoomOnlineCount === "function") {
      topBadge.textContent = String(Az.getRoomOnlineCount());
    }
    const modal = document.getElementById("azTeamSummaryModal");
    if (!modal || !modal.classList.contains("is-open") || !Az || !tac) return;
    ensureSummaryModalShell();
    const lastPosBox = document.getElementById("azTeamSummaryLastPosBox");
    if (lastPosBox) {
      const mp = tac.myPos;
      const posTxt = (mp && Number.isFinite(mp.lat) && Number.isFinite(mp.lng))
        ? (mp.lat.toFixed(5) + ", " + mp.lng.toFixed(5))
        : "Sem GPS recente";
      lastPosBox.innerHTML =
        `<span style="color:#C5A869;font-weight:900;">ULTIMA POSICAO: <span style="color:#F5F5F5;font-family:monospace;">${posTxt}</span></span>` +
        `<span style="color:#9CA3AF;font-family:monospace;">Saida: ${tac.ghostEnabled ? "ATIVA" : "OFF"}</span>`;
    }
    const listWrap = document.getElementById("azTeamSummaryBody");
    if (!listWrap) return;

    const allOps = buildOperatorSummaryList();
    const countBadge = document.getElementById("azTeamSummaryOnlineBadge");
    if (countBadge) countBadge.textContent = `${allOps.length} INTEGRANTE${allOps.length === 1 ? "" : "S"}`;
    const roomBarEl = document.getElementById("azTeamSummaryRoomBar");
    const callTxtEl = document.getElementById("azTeamSumCallStatusTxt");
    if (roomBarEl) {
      roomBarEl.style.display = tac.roomCode ? "flex" : "none";
    }
    if (callTxtEl && tac.roomCode) {
      callTxtEl.textContent = "Grupo ativo: " + String(tac.roomCode).toUpperCase();
    }

    // Build single Explorer-style cascading menu button ("Filtros e Ordem")
    const filterWrap = document.getElementById("azTeamSummaryFilterRow");
    const subrooms = ensureSubroomsState(tac).slice();
    allOps.forEach(function (op) {
      if (op.subroomId && !subrooms.some(function (s) { return s.id === op.subroomId; })) {
        subrooms.push({ id: op.subroomId, name: op.subroomName || op.subroomId.toUpperCase() });
      }
    });
    if (activeSummaryFilter !== "ALL" && !subrooms.some(function (s) { return s.id === activeSummaryFilter; })) {
      activeSummaryFilter = "ALL";
    }
    if (filterWrap) {
      const sortLabels = {
        padrao: "Padrão", antiguidade: "Antiguidade", funcao: "Função", equipe: "Equipe",
        perto: "Mais perto", longe: "Mais longe", sinal: "Sinal", altitude_desc: "Mais altos", altitude_asc: "Mais baixos"
      };
      const activeParts = [];
      if (activeDimFilter === "funcao" && activeDimSubValue !== "ALL") activeParts.push(activeDimSubValue);
      else if (activeDimFilter === "equipe" && activeDimSubValue !== "ALL") {
        const tmObj = subrooms.find(function (s) { return s.id === activeDimSubValue; });
        activeParts.push(tmObj ? tmObj.name : activeDimSubValue);
      } else if (activeDimFilter === "sinal" && activeDimSubValue !== "ALL") activeParts.push(activeDimSubValue === "offline" ? "Sem sinal" : "Online");
      else if (activeDimFilter === "aprs") activeParts.push("APRS K1");
      else if (activeDimFilter === "556") activeParts.push("556");
      else if (activeDimFilter === "drone") activeParts.push("Drone");
      if (activeSummarySort !== "padrao") activeParts.push(sortLabels[activeSummarySort] || activeSummarySort);
      if (activeSummarySort2 !== "alfa") activeParts.push(sortLabels[activeSummarySort2] || activeSummarySort2);
      const isCustomized = activeParts.length > 0;
      const btnLabel = isCustomized ? ("Filtros: " + activeParts.join(" + ")) : "Filtros e Ordem";

      filterWrap.innerHTML =
        `<button type="button" id="azTeamCascadeTriggerBtn" style="min-height:36px;padding:6px 12px;border-radius:8px;border:1px solid ${isCustomized ? "#C5A869" : "rgba(255,255,255,0.14)"};background:#161616;color:${isCustomized ? "#C5A869" : "#F2F2F2"};font:600 12px var(--az-font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;gap:6px;cursor:pointer;">` +
          `<span>${esc(btnLabel)}</span><span style="opacity:0.8;">▾</span>` +
        `</button>` +
        (isCustomized ? `<button type="button" id="azTeamCascadeClearBtn" style="min-height:36px;padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:#1F1F1F;color:#A8A8A8;font:600 12px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">Limpar</button>` : "");

      const clearBtn = filterWrap.querySelector("#azTeamCascadeClearBtn");
      if (clearBtn) {
        clearBtn.addEventListener("click", function () {
          activeDimFilter = "all"; activeDimSubValue = "ALL"; activeSummarySort = "padrao"; activeSummarySort2 = "alfa";
          const oldM = document.getElementById("azTeamCascadeMenu"); if (oldM) oldM.remove();
          renderSummary();
        });
      }

      const trigBtn = filterWrap.querySelector("#azTeamCascadeTriggerBtn");
      if (trigBtn) {
        trigBtn.addEventListener("click", function (ev) {
          ev.stopPropagation();
          const existing = document.getElementById("azTeamCascadeMenu");
          if (existing) { existing.remove(); return; }
          const rect = trigBtn.getBoundingClientRect();
          const menuWrap = document.createElement("div");
          menuWrap.id = "azTeamCascadeMenu";
          menuWrap.style.cssText = `position:fixed;top:${Math.min(window.innerHeight - 280, rect.bottom + 6)}px;left:${Math.max(10, Math.min(window.innerWidth - 220, rect.left))}px;z-index:100230;display:flex;align-items:flex-start;gap:4px;`;

          const mainPanel = document.createElement("div");
          mainPanel.style.cssText = "width:196px;background:#161616;border:1px solid rgba(255,255,255,0.14);border-radius:10px;padding:4px;box-shadow:0 12px 30px rgba(0,0,0,0.75);display:flex;flex-direction:column;gap:2px;";
          const subPanel = document.createElement("div");
          subPanel.style.cssText = "display:none;width:176px;max-height:260px;overflow-y:auto;background:#1F1F1F;border:1px solid rgba(197,168,105,0.35);border-radius:10px;padding:4px;box-shadow:0 12px 30px rgba(0,0,0,0.8);flex-direction:column;gap:2px;";

          const itemCss = "width:100%;text-align:left;min-height:36px;padding:6px 10px;border-radius:7px;border:none;background:transparent;color:#F2F2F2;font:500 13px var(--az-font-sans,system-ui,sans-serif);display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;";
          const closeMenu = function () { menuWrap.remove(); };

          const openSub = function (items, onPick, activeVal) {
            subPanel.innerHTML = items.map(function (it) {
              const on = activeVal === it[0];
              return `<button type="button" data-sub-val="${esc(it[0])}" style="${itemCss}background:${on ? "rgba(197,168,105,0.18)" : "transparent"};color:${on ? "#C5A869" : "#F2F2F2"};"><span>${esc(it[1])}</span>${on ? "<span>✓</span>" : ""}</button>`;
            }).join("");
            subPanel.style.display = "flex";
            const spaceRight = window.innerWidth - (mainPanel.getBoundingClientRect().right + 184);
            if (spaceRight < 8) {
              menuWrap.style.left = Math.max(8, window.innerWidth - 384) + "px";
            }
            subPanel.querySelectorAll("[data-sub-val]").forEach(function (sb) {
              sb.addEventListener("click", function (e2) {
                e2.stopPropagation();
                onPick(sb.getAttribute("data-sub-val"));
                closeMenu();
                renderSummary();
              });
            });
          };

          const mainItems = [
            { id: "all", lbl: "Todos", action: function () { activeDimFilter = "all"; activeDimSubValue = "ALL"; closeMenu(); renderSummary(); } },
            { id: "funcao", lbl: "Por Função", arrow: true, sub: [["ALL", "Todas"], ["CMT", "01 · CMT"], ["MOT", "02 · MOT"], ["P1", "03 · P1"], ["P2", "04 · P2"], ["DRONE", "Drone"], ["K9", "K9"], ["INTEGRANTE", "Integrante"]], pick: function (v) { activeDimFilter = "funcao"; activeDimSubValue = v; }, cur: activeDimFilter === "funcao" ? activeDimSubValue : "" },
            { id: "equipe", lbl: "Por Equipe", arrow: true, sub: [["ALL", "Todas"]].concat(subrooms.map(function (s) { return [s.id, s.name]; })), pick: function (v) { activeDimFilter = "equipe"; activeDimSubValue = v; }, cur: activeDimFilter === "equipe" ? activeDimSubValue : "" },
            { id: "sinal", lbl: "Por Sinal", arrow: true, sub: [["ALL", "Todos"], ["online", "Online / Ao Vivo"], ["offline", "Sem sinal / Offline"]], pick: function (v) { activeDimFilter = "sinal"; activeDimSubValue = v; }, cur: activeDimFilter === "sinal" ? activeDimSubValue : "" },
            { id: "aprs", lbl: "Com Cabo APRS K1", action: function () { activeDimFilter = "aprs"; activeDimSubValue = "ALL"; closeMenu(); renderSummary(); } },
            { id: "556", lbl: "Com 556", action: function () { activeDimFilter = "556"; activeDimSubValue = "ALL"; closeMenu(); renderSummary(); } },
            { id: "drone", lbl: "Com Drone", action: function () { activeDimFilter = "drone"; activeDimSubValue = "ALL"; closeMenu(); renderSummary(); } },
            { sep: true },
            { id: "sort1", lbl: "Ordenar (1º)", arrow: true, sub: [["padrao", "Padrão"], ["antiguidade", "Antiguidade"], ["funcao", "Função"], ["equipe", "Equipe"], ["perto", "Mais perto"], ["longe", "Mais longe"], ["sinal", "Sinal / Enlace"], ["altitude_desc", "Pontos mais altos"], ["altitude_asc", "Pontos mais baixos"]], pick: function (v) { activeSummarySort = v; }, cur: activeSummarySort },
            { id: "sort2", lbl: "Desempate (2º)", arrow: true, sub: [["alfa", "Alfabética"], ["longe", "Mais distantes"], ["perto", "Mais perto"], ["altitude_desc", "Pontos mais altos"], ["altitude_asc", "Pontos mais baixos"], ["antiguidade", "Antiguidade"], ["funcao", "Função"], ["sinal", "Sinal"]], pick: function (v) { activeSummarySort2 = v; }, cur: activeSummarySort2 }
          ];

          mainPanel.innerHTML = mainItems.map(function (it, idx) {
            if (it.sep) return `<div style="height:1px;background:rgba(255,255,255,0.08);margin:2px 4px;"></div>`;
            const isAct = activeDimFilter === it.id;
            return `<button type="button" data-main-idx="${idx}" style="${itemCss}color:${isAct ? "#C5A869" : "#F2F2F2"};"><span>${esc(it.lbl)}</span>${it.arrow ? '<span style="color:#A8A8A8;">›</span>' : ""}</button>`;
          }).join("");

          mainPanel.querySelectorAll("[data-main-idx]").forEach(function (mb) {
            const idx = Number(mb.getAttribute("data-main-idx"));
            const it = mainItems[idx];
            if (!it) return;
            mb.addEventListener("click", function (e1) {
              e1.stopPropagation();
              mainPanel.querySelectorAll("[data-main-idx]").forEach(function (x) { x.style.background = "transparent"; });
              mb.style.background = "rgba(255,255,255,0.08)";
              if (it.arrow && it.sub) {
                openSub(it.sub, it.pick, it.cur);
              } else if (it.action) {
                it.action();
              }
            });
          });

          menuWrap.appendChild(mainPanel);
          menuWrap.appendChild(subPanel);
          document.body.appendChild(menuWrap);
          const onDocClick = function (evDoc) {
            if (!menuWrap.contains(evDoc.target)) {
              closeMenu();
              document.removeEventListener("click", onDocClick);
            }
          };
          setTimeout(function () { document.addEventListener("click", onDocClick); }, 10);
        });
      }
    }

    const filteredOps = allOps.filter(function (o) {
      if (activeSummaryFilter !== "ALL" && o.subroomId !== activeSummaryFilter) return false;
      if (activeDimFilter === "funcao" && activeDimSubValue !== "ALL") {
        const r = String(o.crewRole || "").toUpperCase();
        if (activeDimSubValue === "CMT") return r.indexOf("CMT") >= 0 || r.indexOf("ADM") >= 0 || r.indexOf("01") === 0;
        if (activeDimSubValue === "MOT") return r.indexOf("MOT") >= 0 || r.indexOf("MPT") >= 0 || r.indexOf("02") === 0;
        if (activeDimSubValue === "P1") return r.indexOf("P1") >= 0 || r.indexOf("03") === 0;
        if (activeDimSubValue === "P2") return r.indexOf("P2") >= 0 || r.indexOf("04") === 0;
        if (activeDimSubValue === "DRONE") return r.indexOf("DRONE") >= 0;
        if (activeDimSubValue === "K9") return r.indexOf("K9") >= 0;
        return r.indexOf("INTEGRANTE") >= 0 || !r;
      }
      if (activeDimFilter === "equipe" && activeDimSubValue !== "ALL") {
        return o.subroomId === activeDimSubValue;
      }
      if (activeDimFilter === "sinal" && activeDimSubValue !== "ALL") {
        return activeDimSubValue === "offline" ? Boolean(o.offline) : !o.offline;
      }
      if (activeDimFilter === "aprs") return Boolean(o.aprsK1);
      if (activeDimFilter === "556") return Array.isArray(o.equipments) && o.equipments.indexOf("556") >= 0;
      if (activeDimFilter === "drone") {
        const r = String(o.crewRole || "").toUpperCase();
        return r.indexOf("DRONE") >= 0 || (Array.isArray(o.equipments) && o.equipments.indexOf("Drone") >= 0) || (Array.isArray(o.skills) && o.skills.indexOf("Piloto de Drone") >= 0);
      }
      return true;
    });

    if (!filteredOps.length) {
      listWrap.innerHTML = `<div class="az-summary-empty">Nenhum operador nesta subsala.</div>`;
      return;
    }

    // Group rows by subsala
    const groups = new Map();
    filteredOps.forEach(function (op) {
      const gid = op.subroomId || "geral";
      if (!groups.has(gid)) groups.set(gid, { id: gid, name: op.subroomName || "GERAL", rows: [] });
      groups.get(gid).rows.push(op);
    });

    listWrap.innerHTML = Array.from(groups.values()).map(function (grp) {
      const hasEmGroup = grp.rows.some(function (r) { return r.emergency; });
      const rowsHtml = grp.rows.map(function (op) {
        const shapeSvg = typeof Az.buildOperatorShapeSvg === "function"
          ? Az.buildOperatorShapeSvg(op.shape, op.colorHex, 24, 0, { emergency: op.emergency })
          : "";
        const batText = typeof op.batteryPct === "number" ? `BAT ${op.batteryPct}%` : "BAT --";
        const aprsIcon = op.aprsK1
          ? `<span title="Cabo APRS K1 ativo" style="display:inline-flex;align-items:center;color:#C5A869;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M4 10v4a2 2 0 0 0 2 2h2l3 3V5L8 8H6a2 2 0 0 0-2 2z"/><path d="M15 9a4 4 0 0 1 0 6"/></svg></span>`
          : "";
        const altBadge = op.altM != null ? ` • ${Math.round(op.altM)}m` : "";
        const k9Active = !op.isSelf && Az.isUidTrackedByBloodhound && Az.isUidTrackedByBloodhound(op.uid);
        const actionsHtml = op.isSelf
          ? `<button type="button" class="az-atak-tool-btn" data-sum-act="card" data-sum-uid="self">FICHA</button>`
          : `<button type="button" class="az-atak-tool-btn ${k9Active ? "is-danger" : "is-active"}" data-sum-act="k9" data-sum-uid="${esc(op.uid)}">${k9Active ? "K9 ON" : "K9"}</button>` +
            `<button type="button" class="az-atak-tool-btn" data-sum-act="card" data-sum-uid="${esc(op.uid)}">PERFIL</button>` +
            (op.phone ? `<a class="az-atak-tool-btn az-sum-tel-link" href="tel:${esc(String(op.phone).replace(/[^+\d]/g, ""))}" data-sum-stop="1">TEL</a>` : "");

        return `<div class="az-summary-row${op.emergency ? " is-emergency" : ""}" data-sum-fly-uid="${esc(op.uid)}" style="border-left:4px solid ${op.colorHex};">` +
          `<div class="az-summary-row-main">` +
            `<div class="az-summary-shape${op.isSelf ? " az-summary-self-icon" : ""}" data-sum-act="card" data-sum-uid="${esc(op.uid)}" title="Ver resumo do perfil" style="cursor:pointer;">${shapeSvg}</div>` +
            `<div class="az-summary-info">` +
              `<div class="az-summary-top">` +
                `<span class="az-summary-qra">${esc(op.rank ? (op.rank + " " + op.qra) : op.qra)}${op.crewRole ? ` [${esc(op.crewRole)}]` : ""}</span>` +
                aprsIcon +
                `<span class="az-summary-sig" style="color:${op.sigColor};">${esc(op.sigLabel)}</span>` +
                `<span class="az-summary-bat">${esc(batText)}</span>` +
              `</div>` +
              `<div class="az-summary-qth">${esc(op.qth)}</div>` +
              `<div class="az-summary-meta">` +
                `<span style="color:${op.emergency ? "#FCA5A5" : "#C5A869"};">${esc(op.status)}</span>` +
                `<span>•</span>` +
                `<span>${esc(op.distText)}${esc(altBadge)}</span>` +
              `</div>` +
            `</div>` +
          `</div>` +
          `<div class="az-summary-actions">${actionsHtml}</div>` +
        `</div>`;
      }).join("");

      return `<div class="az-summary-group${hasEmGroup ? " is-emergency" : ""}">` +
        `<div class="az-summary-group-hdr"><span>${esc(grp.name)}</span><span>${grp.rows.length} OP</span></div>` +
        rowsHtml +
      `</div>`;
    }).join("");

    listWrap.querySelectorAll(".az-summary-self-icon").forEach(function (icEl) {
      icEl.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (typeof global.azOpenMyStatusModal === "function") global.azOpenMyStatusModal();
      });
    });

    listWrap.querySelectorAll("[data-sum-fly-uid]").forEach(function (rowEl) {
      rowEl.addEventListener("click", function () {
        const uid = rowEl.getAttribute("data-sum-fly-uid");
        const target = allOps.find(function (o) { return o.uid === uid; });
        if (!target) return;
        const m = Az.getActiveMap && Az.getActiveMap();
        if (m && typeof target.lat === "number" && typeof target.lng === "number") {
          m.flyTo({ center: [target.lng, target.lat], zoom: Math.max(m.getZoom(), 17), essential: true });
          modal.classList.remove("is-open");
        } else if (Az.showToast) {
          Az.showToast("Operador sem coordenada GPS ativa.");
        }
      });
    });

    listWrap.querySelectorAll("[data-sum-act]").forEach(function (btn) {
      btn.addEventListener("click", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const act = btn.getAttribute("data-sum-act");
        const uid = btn.getAttribute("data-sum-uid");
        if (act === "k9") {
          const mate = tac.teammates && tac.teammates[uid];
          if (mate && Az.toggleBloodhoundForMate) Az.toggleBloodhoundForMate(mate);
          renderSummary();
        } else if (act === "card") {
          const targetOp = allOps.find(function (o) { return o.uid === uid || (uid === "self" && o.isSelf); });
          if (targetOp) {
            openMemberProfileSummaryModal(targetOp);
          }
        }
      });
    });

    listWrap.querySelectorAll("[data-sum-stop]").forEach(function (el) {
      el.addEventListener("click", function (ev) { ev.stopPropagation(); });
    });
  }

  function openSummaryModal() {
    if (typeof document === "undefined") return;
    const modal = ensureSummaryModalShell();
    if (!modal) return;
    modal.classList.add("is-open");
    syncSubroomWidgets();
    renderSummary();
  }

  function closeSummaryModal() {
    if (typeof document === "undefined") return;
    const modal = document.getElementById("azTeamSummaryModal");
    if (modal) modal.classList.remove("is-open");
  }

  function init() {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac) return;
    ensureSubroomsState(tac);
    syncSubroomWidgets();

    const dockBox = document.getElementById("azDockGroupBox");
    if (dockBox && !dockBox._azSubroomToggleBound) {
      dockBox._azSubroomToggleBound = true;
      dockBox.addEventListener("toggle", function () {
        if (dockBox.open) syncSubroomWidgets();
      });
    }
    Az.onClick("azTeamSummaryOpenBtn", openSummaryModal);
    Az.onClick("azCommsOpenSummaryBtn", function () {
      const cm = document.getElementById("azTeamCommsModal");
      if (cm) cm.classList.remove("is-open");
      openSummaryModal();
    });
    Az.onClick("azWaOpenSummaryBtn", function () {
      const wa = document.getElementById("azWhatsappGroupModal");
      if (wa) wa.style.display = "none";
      if (typeof Az.syncSinglePttMode === "function") Az.syncSinglePttMode();
      openSummaryModal();
    });
    Az.onClick("azCloseTeamSummaryBtn", closeSummaryModal);
    Az.onClick("azTeamSummaryRefreshBtn", function () {
      renderSummary();
      requestRoomStateSync("force");
    });

    // Recover offline room snapshot on startup if offline or stored
    const savedRoom = (tac.roomCode || localStorage.getItem("az_tac_room") || "").trim().toUpperCase();
    if (savedRoom) {
      restoreRoomStateFromIdb(savedRoom).catch(function () {});
    }
    if (typeof initStructuredPinsAndModal === "function") initStructuredPinsAndModal();
  }

  /* =====================================================================
     MARCADORES NUMERADOS (#01, #02...), OLHEIRO, BIQUEIRA, CRACOLANDIA E TELA PINS
     ===================================================================== */
  const STRUCTURED_PINS_KEY = "az_structured_pins_v1";
  let _structuredPins = [];
  let _structuredMarkers = [];
  let _pinsFilterType = "Todos";
  let _pinsFilterRegion = "";

  function loadStructuredPins() {
    try {
      const raw = JSON.parse(localStorage.getItem(STRUCTURED_PINS_KEY) || "[]");
      _structuredPins = Array.isArray(raw) ? raw : [];
    } catch (_) {
      _structuredPins = [];
    }
  }

  function saveStructuredPins() {
    try { localStorage.setItem(STRUCTURED_PINS_KEY, JSON.stringify(_structuredPins)); } catch (_) {}
  }

  function escPinHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c];
    });
  }

  function getPinSvgIcon(type) {
    const t = String(type || "").toLowerCase();
    if (t === "olheiro") {
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    }
    if (t === "biqueira") {
      // Cigarro minimalista
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><rect x="2" y="13" width="16" height="4" rx="1"/><line x1="6" y1="13" x2="6" y2="17"/><path d="M20 13v4"/><path d="M19 10c0-1.5 1.5-1.5 1.5-3"/><path d="M22 10c0-1.5-1.2-2-1.2-3.5"/></svg>';
    }
    if (t === "cracol\u00E2ndia" || t === "cracolandia") {
      // Caixa de papelao minimalista
      return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" style="display:block;flex-shrink:0;"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><polyline points="3.3 8 12 13 20.7 8"/><line x1="12" y1="13" x2="12" y2="21"/></svg>';
    }
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2" style="display:block;flex-shrink:0;"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>';
  }

  function buildOlheiroConePoly(lng, lat, angleDeg, spreadDeg, rangeM) {
    const ang = Number.isFinite(Number(angleDeg)) ? Number(angleDeg) : 0;
    const spread = Number.isFinite(Number(spreadDeg)) ? Number(spreadDeg) : 60;
    const dist = Number.isFinite(Number(rangeM)) ? Number(rangeM) : 130;
    const half = spread / 2;
    const steps = 18;
    const cosLat = Math.max(0.2, Math.cos((lat * Math.PI) / 180));
    const ring = [[lng, lat]];
    for (let i = 0; i <= steps; i++) {
      const brg = ang - half + (spread * i) / steps;
      const rad = (brg * Math.PI) / 180;
      const dLat = (Math.cos(rad) * dist) / 111320;
      const dLng = (Math.sin(rad) * dist) / (111320 * cosLat);
      ring.push([lng + dLng, lat + dLat]);
    }
    ring.push([lng, lat]);
    return { type: "Feature", properties: { color: "#C5A869" }, geometry: { type: "Polygon", coordinates: [ring] } };
  }

  function getAllUnifiedPinsList() {
    const list = [];
    const seen = new Set();
    _structuredPins.forEach(function (p) {
      if (!p || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) return;
      seen.add(p.id);
      list.push(p);
    });
    try {
      const geoPins = JSON.parse(localStorage.getItem("az_geo_pins_v1") || "[]");
      if (Array.isArray(geoPins)) {
        geoPins.forEach(function (gp) {
          if (!gp || !Number.isFinite(Number(gp.lat)) || !Number.isFinite(Number(gp.lng)) || seen.has(gp.id)) return;
          seen.add(gp.id);
          list.push({
            id: gp.id || ("geo_" + Math.random().toString(36).slice(2, 7)),
            type: "Pin",
            name: gp.title || "Alfinete",
            region: gp.region || "",
            lat: Number(gp.lat),
            lng: Number(gp.lng),
            color: gp.color || "#C5A869",
            description: gp.note || "",
            source: "geo"
          });
        });
      }
    } catch (_) {}
    const tac = getTac();
    if (tac && Array.isArray(tac.pins)) {
      tac.pins.forEach(function (tp) {
        if (!tp || tp.isGhost || !Number.isFinite(Number(tp.lat)) || !Number.isFinite(Number(tp.lng)) || seen.has(tp.id)) return;
        seen.add(tp.id);
        list.push({
          id: tp.id,
          type: tp.type === "ponto_futuro" ? "Destino" : "Pin",
          name: tp.rawTitle || tp.label || "Marcador",
          region: tp.region || "",
          lat: Number(tp.lat),
          lng: Number(tp.lng),
          color: tp.colorHex || "#C5A869",
          description: tp.note || "",
          source: "tac"
        });
      });
    }
    if (tac && tac.pontosFuturos) {
      Object.values(tac.pontosFuturos).forEach(function (pf) {
        if (!pf || !pf.active || !Number.isFinite(Number(pf.lat)) || !Number.isFinite(Number(pf.lng)) || seen.has(pf.id)) return;
        seen.add(pf.id);
        list.push({
          id: pf.id,
          type: "Destino",
          name: pf.roadName || ("Destino " + (pf.qra || "")),
          region: pf.region || "",
          lat: Number(pf.lat),
          lng: Number(pf.lng),
          color: pf.colorHex || "#C5A869",
          description: "",
          source: "destino"
        });
      });
    }
    return list.map(function (item, idx) {
      const numStr = "#" + String(idx + 1).padStart(2, "0");
      return Object.assign({}, item, { seqNum: numStr });
    });
  }

  function updatePinsBadgeCount() {
    if (typeof global.azUpdatePinsCounter === "function") {
      global.azUpdatePinsCounter();
      return;
    }
    const badge = typeof document !== "undefined" ? document.getElementById("azTopPinsCount") : null;
    if (badge) badge.textContent = String(getAllUnifiedPinsList().length);
  }

  function renderStructuredPinsOnMap() {
    updatePinsBadgeCount();
    const tac = getTac();
    const maps = (tac && Array.isArray(tac.maps) && tac.maps.length) ? tac.maps : (global.azGeoMap ? [global.azGeoMap] : []);
    _structuredMarkers.forEach(function (mk) { try { mk.remove(); } catch (_) {} });
    _structuredMarkers = [];

    const allUnified = getAllUnifiedPinsList();
    const numMap = {};
    allUnified.forEach(function (it) { numMap[it.id] = it.seqNum; });

    const ml = global.maplibregl || (typeof maplibregl !== "undefined" ? maplibregl : null);
    const coneFeats = [];
    _structuredPins.forEach(function (p) {
      if (!p || !Number.isFinite(Number(p.lat)) || !Number.isFinite(Number(p.lng))) return;
      const numStr = numMap[p.id] || "#01";
      p.seqNum = numStr;
      if (String(p.type || "").toLowerCase() === "olheiro") {
        const cSpread = Math.max(15, Math.min(180, Number(p.coneSpreadDeg) || 60));
        const cRange = Math.max(20, Math.min(500, Number(p.coneRangeM) || 120));
        coneFeats.push(buildOlheiroConePoly(Number(p.lng), Number(p.lat), Number(p.coneDeg) || 0, cSpread, cRange));
      }
      if (!ml || typeof ml.Marker !== "function") return;
      maps.forEach(function (m) {
        if (!m) return;
        try {
          const el = document.createElement("div");
          el.className = "az-structured-pin";
          el.style.cssText = "position:relative;z-index:20;display:flex;flex-direction:column;align-items:center;cursor:pointer;user-select:none;pointer-events:auto;";
          const shortName = String(p.name || p.type || "PONTO").slice(0, 18);
          el.innerHTML =
            '<div style="padding:2px 7px;border-radius:6px;background:#0D0D0D;border:1.5px solid #C5A869;color:#F5F5F5;font:800 12px system-ui,sans-serif;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.85);">' +
              escPinHtml(numStr + " • " + shortName) +
            '</div>' +
            '<div style="width:30px;height:30px;margin-top:2px;border-radius:50%;background:#0D0D0D;border:1.5px solid #C5A869;color:#C5A869;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(0,0,0,0.85);">' +
              getPinSvgIcon(p.type) +
            '</div>';
          el.addEventListener("click", function (ev) {
            ev.stopPropagation();
            openStructuredPinDetailCard(p.id);
          });
          _structuredMarkers.push(new ml.Marker({ element: el, anchor: "bottom" }).setLngLat([Number(p.lng), Number(p.lat)]).addTo(m));
        } catch (_) {}
      });
    });

    const fc = { type: "FeatureCollection", features: coneFeats };
    maps.forEach(function (m) {
      if (!m || !m.isStyleLoaded || !m.isStyleLoaded()) return;
      try {
        if (m.getSource("az-olheiro-cones-src")) {
          m.getSource("az-olheiro-cones-src").setData(fc);
        } else {
          m.addSource("az-olheiro-cones-src", { type: "geojson", data: fc });
          m.addLayer({ id: "az-olheiro-cones-fill", type: "fill", source: "az-olheiro-cones-src", paint: { "fill-color": "#C5A869", "fill-opacity": 0.24 } });
          m.addLayer({ id: "az-olheiro-cones-line", type: "line", source: "az-olheiro-cones-src", paint: { "line-color": "#C5A869", "line-width": 1.6, "line-opacity": 0.85 } });
        }
      } catch (_) {}
    });
  }

  function openStructuredPinDetailCard(pinId) {
    if (typeof document === "undefined") return;
    const p = _structuredPins.find(function (x) { return x.id === pinId; });
    if (!p) return;
    let modal = document.getElementById("azStructuredPinCardModal");
    if (!modal) {
      modal = document.createElement("aside");
      modal.id = "azStructuredPinCardModal";
      modal.setAttribute("role", "dialog");
      modal.style.cssText = "position:fixed;inset:auto 12px 76px 12px;max-width:440px;max-height:74dvh;margin:0 auto;z-index:100085;background:#0D0D0D;border:1.5px solid #C5A869;border-radius:12px;padding:12px;color:#F5F5F5;overflow-y:auto;box-shadow:0 16px 38px rgba(0,0,0,0.9);font-family:system-ui,sans-serif;";
      document.body.appendChild(modal);
    }

    const detStyle = "background:#161616;border:1px solid #2A2A2A;border-radius:8px;padding:8px 10px;margin-top:8px;";
    const sumStyle = "font:800 12px system-ui,sans-serif;color:#C5A869;cursor:pointer;list-style:none;";
    const inpStyle = "width:100%;box-sizing:border-box;margin-top:4px;padding:6px 8px;border-radius:6px;border:1px solid #2E2B24;background:#0D0D0D;color:#F5F5F5;font:600 12px system-ui,sans-serif;";
    const lblStyle = "display:block;margin-top:6px;font:700 12px system-ui,sans-serif;color:#9CA3AF;";
    const abordados = Array.isArray(p.abordados) ? p.abordados : [];

    const dadosSection = p.type === "Olheiro"
      ? ('<details style="' + detStyle + '">' +
          '<summary style="' + sumStyle + '">Dados do Posto</summary>' +
          '<label style="' + lblStyle + '">Nome<input id="azSpNameInp" type="text" value="' + escPinHtml(p.name || "") + '" style="' + inpStyle + '"/></label>' +
          '<label style="' + lblStyle + '">Posto<input id="azSpPostoInp" type="text" value="' + escPinHtml(p.posto || "") + '" style="' + inpStyle + '"/></label>' +
          '<label style="' + lblStyle + '">Turno<select id="azSpTurnoSel" style="' + inpStyle + '">' +
            '<option value="Diurno"' + (p.turno === "Diurno" ? " selected" : "") + '>Diurno</option>' +
            '<option value="Noturno"' + (p.turno === "Noturno" ? " selected" : "") + '>Noturno</option>' +
            '<option value="24h"' + (p.turno === "24h" ? " selected" : "") + '>24h</option>' +
          '</select></label>' +
          '<label style="' + lblStyle + '">Canal de R\u00E1dio<input id="azSpRadioInp" type="text" value="' + escPinHtml(p.radio || "") + '" style="' + inpStyle + '"/></label>' +
          '<label style="' + lblStyle + '">Batalh\u00E3o / Regi\u00E3o<input id="azSpRegionInp" type="text" value="' + escPinHtml(p.region || "") + '" style="' + inpStyle + '"/></label>' +
          '<label style="' + lblStyle + '">Dire\u00E7\u00E3o do Cone (<span id="azSpConeVal">' + (Number(p.coneDeg) || 0) + '\u00B0</span>)<div style="display:flex;align-items:center;gap:6px;margin-top:4px;"><input id="azSpConeSlider" type="range" min="0" max="360" value="' + (Number(p.coneDeg) || 0) + '" style="flex:1;accent-color:#C5A869;"/><input id="azSpConeNum" type="number" min="0" max="360" value="' + (Number(p.coneDeg) || 0) + '" style="width:58px;padding:3px 5px;border-radius:5px;border:1px solid #2E2B24;background:#0D0D0D;color:#C5A869;font:700 12px monospace;"/></div></label>' +
          '<label style="' + lblStyle + '">\u00C2ngulo de Abertura (<span id="azSpSpreadVal">' + (Math.max(15, Math.min(180, Number(p.coneSpreadDeg) || 60))) + '\u00B0</span>)<div style="display:flex;align-items:center;gap:6px;margin-top:4px;"><input id="azSpSpreadSlider" type="range" min="15" max="180" value="' + (Math.max(15, Math.min(180, Number(p.coneSpreadDeg) || 60))) + '" style="flex:1;accent-color:#C5A869;"/><input id="azSpSpreadNum" type="number" min="15" max="180" value="' + (Math.max(15, Math.min(180, Number(p.coneSpreadDeg) || 60))) + '" style="width:58px;padding:3px 5px;border-radius:5px;border:1px solid #2E2B24;background:#0D0D0D;color:#C5A869;font:700 12px monospace;"/></div></label>' +
          '<label style="' + lblStyle + '">Alcance (<span id="azSpRangeVal">' + (Math.max(20, Math.min(500, Number(p.coneRangeM) || 120))) + ' m</span>)<div style="display:flex;align-items:center;gap:6px;margin-top:4px;"><input id="azSpRangeSlider" type="range" min="20" max="500" step="5" value="' + (Math.max(20, Math.min(500, Number(p.coneRangeM) || 120))) + '" style="flex:1;accent-color:#C5A869;"/><input id="azSpRangeNum" type="number" min="20" max="500" step="5" value="' + (Math.max(20, Math.min(500, Number(p.coneRangeM) || 120))) + '" style="width:58px;padding:3px 5px;border-radius:5px;border:1px solid #2E2B24;background:#0D0D0D;color:#C5A869;font:700 12px monospace;"/></div></label>' +
        '</details>')
      : ('<details style="' + detStyle + '">' +
          '<summary style="' + sumStyle + '">Dados do Ponto</summary>' +
          '<label style="' + lblStyle + '">Nome<input id="azSpNameInp" type="text" value="' + escPinHtml(p.name || "") + '" style="' + inpStyle + '"/></label>' +
          '<label style="' + lblStyle + '">Batalh\u00E3o / Regi\u00E3o<input id="azSpRegionInp" type="text" value="' + escPinHtml(p.region || "") + '" style="' + inpStyle + '"/></label>' +
          '<label style="' + lblStyle + '">Turno / Movimento<select id="azSpTurnoSel" style="' + inpStyle + '">' +
            '<option value="24h"' + (p.turno === "24h" ? " selected" : "") + '>24h</option>' +
            '<option value="Diurno"' + (p.turno === "Diurno" ? " selected" : "") + '>Diurno</option>' +
            '<option value="Noturno"' + (p.turno === "Noturno" ? " selected" : "") + '>Noturno</option>' +
          '</select></label>' +
        '</details>');

    modal.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding-bottom:8px;border-bottom:1px solid #262626;">' +
        '<div style="min-width:0;">' +
          '<div style="font:900 12px monospace;color:#C5A869;">' + escPinHtml((p.seqNum || "#01") + " • " + (p.type || "PONTO").toUpperCase()) + '</div>' +
          '<div style="font:800 13px system-ui,sans-serif;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escPinHtml(p.name || p.type) + '</div>' +
        '</div>' +
        '<div style="display:flex;gap:5px;flex-shrink:0;">' +
          '<button type="button" id="azSp360Btn" style="padding:5px 9px;border-radius:7px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:800 12px system-ui,sans-serif;cursor:pointer;">360\u00B0</button>' +
          '<button type="button" id="azSpDelBtn" style="padding:5px 9px;border-radius:7px;border:1px solid #EF4444;background:#161616;color:#EF4444;font:800 12px system-ui,sans-serif;cursor:pointer;">Excluir</button>' +
          '<button type="button" id="azSpCloseBtn" style="padding:5px 9px;border-radius:7px;border:1px solid #2A2A2A;background:#161616;color:#C5A869;font:900 12px sans-serif;cursor:pointer;">\u00D7</button>' +
        '</div>' +
      '</div>' +
      dadosSection +
      '<details style="' + detStyle + '">' +
        '<summary style="' + sumStyle + '">Abordados / Presos Vinculados (' + abordados.length + ')</summary>' +
        '<div id="azSpAbordList" style="margin-top:6px;display:flex;flex-direction:column;gap:4px;font-size:12px;color:#D1D5DB;">' +
          (abordados.length ? abordados.map(function (ab, i) {
            return '<div style="display:flex;justify-content:space-between;background:#0D0D0D;padding:4px 7px;border-radius:5px;"><span>' + escPinHtml(ab) + '</span><button type="button" data-sp-rm-ab="' + i + '" style="background:none;border:none;color:#EF4444;font-weight:900;cursor:pointer;">\u00D7</button></div>';
          }).join("") : '<span style="color:#8E8E93;">Nenhum registro vinculado.</span>') +
        '</div>' +
        '<div style="display:flex;gap:5px;margin-top:6px;">' +
          '<input id="azSpAbordAddInp" type="text" placeholder="Nome / CPF / ocorr\u00EAncia..." style="' + inpStyle + 'margin-top:0;flex:1;" />' +
          '<button type="button" id="azSpAbordAddBtn" style="padding:6px 10px;border-radius:6px;border:none;background:#C5A869;color:#0D0D0D;font:800 12px system-ui,sans-serif;cursor:pointer;">+</button>' +
        '</div>' +
      '</details>' +
      '<details style="' + detStyle + '">' +
        '<summary style="' + sumStyle + '">Descri\u00E7\u00E3o</summary>' +
        '<textarea id="azSpDescInp" rows="3" placeholder="Relate o que observam, pontos cegos, hor\u00E1rios, funcion\u00E1rios e rotas de fuga..." style="' + inpStyle + 'resize:vertical;">' + escPinHtml(p.description || "") + '</textarea>' +
      '</details>' +
      '<button type="button" id="azSpSaveBtn" style="margin-top:10px;width:100%;padding:9px;border-radius:8px;border:none;background:#C5A869;color:#0D0D0D;font:900 12px system-ui,sans-serif;cursor:pointer;">Salvar Altera\u00E7\u00F5es</button>';

    modal.style.display = "block";
    document.getElementById("azSpCloseBtn").onclick = function () { modal.style.display = "none"; };
    document.getElementById("azSp360Btn").onclick = function () {
      modal.style.display = "none";
      if (typeof global.azOpenStreetView360 === "function") global.azOpenStreetView360(p.lat, p.lng);
    };
    document.getElementById("azSpDelBtn").onclick = function () {
      _structuredPins = _structuredPins.filter(function (x) { return x.id !== p.id; });
      saveStructuredPins();
      renderStructuredPinsOnMap();
      modal.style.display = "none";
    };
    const coneSlider = document.getElementById("azSpConeSlider");
    const coneNum = document.getElementById("azSpConeNum");
    function syncConeDir(val) {
      p.coneDeg = Math.max(0, Math.min(360, Number(val) || 0));
      if (coneSlider) coneSlider.value = String(p.coneDeg);
      if (coneNum) coneNum.value = String(p.coneDeg);
      const valEl = document.getElementById("azSpConeVal");
      if (valEl) valEl.textContent = p.coneDeg + "\u00B0";
      renderStructuredPinsOnMap();
    }
    if (coneSlider) coneSlider.oninput = function () { syncConeDir(coneSlider.value); };
    if (coneNum) coneNum.oninput = function () { syncConeDir(coneNum.value); };

    const spreadSlider = document.getElementById("azSpSpreadSlider");
    const spreadNum = document.getElementById("azSpSpreadNum");
    function syncConeSpread(val) {
      p.coneSpreadDeg = Math.max(15, Math.min(180, Number(val) || 60));
      if (spreadSlider) spreadSlider.value = String(p.coneSpreadDeg);
      if (spreadNum) spreadNum.value = String(p.coneSpreadDeg);
      const valEl = document.getElementById("azSpSpreadVal");
      if (valEl) valEl.textContent = p.coneSpreadDeg + "\u00B0";
      renderStructuredPinsOnMap();
    }
    if (spreadSlider) spreadSlider.oninput = function () { syncConeSpread(spreadSlider.value); };
    if (spreadNum) spreadNum.oninput = function () { syncConeSpread(spreadNum.value); };

    const rangeSlider = document.getElementById("azSpRangeSlider");
    const rangeNum = document.getElementById("azSpRangeNum");
    function syncConeRange(val) {
      p.coneRangeM = Math.max(20, Math.min(500, Number(val) || 120));
      if (rangeSlider) rangeSlider.value = String(p.coneRangeM);
      if (rangeNum) rangeNum.value = String(p.coneRangeM);
      const valEl = document.getElementById("azSpRangeVal");
      if (valEl) valEl.textContent = p.coneRangeM + " m";
      renderStructuredPinsOnMap();
    }
    if (rangeSlider) rangeSlider.oninput = function () { syncConeRange(rangeSlider.value); };
    if (rangeNum) rangeNum.oninput = function () { syncConeRange(rangeNum.value); };
    document.getElementById("azSpAbordAddBtn").onclick = function () {
      const v = (document.getElementById("azSpAbordAddInp")?.value || "").trim();
      if (!v) return;
      if (!Array.isArray(p.abordados)) p.abordados = [];
      p.abordados.push(v);
      saveStructuredPins();
      openStructuredPinDetailCard(p.id);
    };
    modal.querySelectorAll("[data-sp-rm-ab]").forEach(function (rb) {
      rb.onclick = function () {
        const idx = parseInt(rb.getAttribute("data-sp-rm-ab"), 10);
        if (Array.isArray(p.abordados)) p.abordados.splice(idx, 1);
        saveStructuredPins();
        openStructuredPinDetailCard(p.id);
      };
    });
    document.getElementById("azSpSaveBtn").onclick = function () {
      p.name = (document.getElementById("azSpNameInp")?.value || "").trim() || p.type;
      p.region = (document.getElementById("azSpRegionInp")?.value || "").trim();
      p.turno = document.getElementById("azSpTurnoSel")?.value || p.turno || "24h";
      if (document.getElementById("azSpPostoInp")) p.posto = document.getElementById("azSpPostoInp").value.trim();
      if (document.getElementById("azSpRadioInp")) p.radio = document.getElementById("azSpRadioInp").value.trim();
      if (document.getElementById("azSpConeSlider")) p.coneDeg = Number(document.getElementById("azSpConeSlider").value) || 0;
      if (document.getElementById("azSpSpreadSlider")) p.coneSpreadDeg = Math.max(15, Math.min(180, Number(document.getElementById("azSpSpreadSlider").value) || 60));
      if (document.getElementById("azSpRangeSlider")) p.coneRangeM = Math.max(20, Math.min(500, Number(document.getElementById("azSpRangeSlider").value) || 120));
      p.description = (document.getElementById("azSpDescInp")?.value || "").trim();
      saveStructuredPins();
      renderStructuredPinsOnMap();
      modal.style.display = "none";
    };
  }

  function addStructuredPin(type, lat, lng, extra) {
    if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
    const all = getAllUnifiedPinsList();
    const seqNum = "#" + String(all.length + 1).padStart(2, "0");
    const item = Object.assign({
      id: "sp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
      type: type || "Olheiro",
      name: (extra && extra.name) || (type || "Ponto"),
      posto: "",
      turno: "24h",
      radio: "",
      region: "",
      coneDeg: 0,
      coneSpreadDeg: 60,
      coneRangeM: 120,
      abordados: [],
      description: "",
      lat: Number(lat),
      lng: Number(lng),
      createdAt: Date.now(),
      seqNum: seqNum
    }, extra || {});
    _structuredPins.push(item);
    saveStructuredPins();
    renderStructuredPinsOnMap();
    openStructuredPinDetailCard(item.id);
    return item;
  }

  const CUSTOM_AREAS_KEY = "az_tac_custom_areas_v1";
  const AREA_COLORS = ["#C5A869", "#EF4444", "#3B82F6", "#22C55E", "#F97316", "#06B6D4", "#F8FAFC"];
  let _customAreas = [];
  let _areaDrawActive = false;
  let _areaDraftPoints = [];
  let _areaDraftColor = "#C5A869";
  let _editingAreaId = null;

  function loadCustomAreas() {
    try {
      const raw = JSON.parse((typeof localStorage !== "undefined" && localStorage.getItem(CUSTOM_AREAS_KEY)) || "[]");
      _customAreas = Array.isArray(raw) ? raw.filter(function (a) { return a && a.id && Array.isArray(a.coords) && a.coords.length >= 3; }) : [];
    } catch (_) {
      _customAreas = [];
    }
  }

  function saveCustomAreas() {
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(CUSTOM_AREAS_KEY, JSON.stringify(_customAreas));
    } catch (_) {}
  }

  function getAreaCentroid(coords) {
    if (!coords || !coords.length) return [0, 0];
    let sx = 0, sy = 0;
    coords.forEach(function (c) { sx += c[0]; sy += c[1]; });
    return [sx / coords.length, sy / coords.length];
  }

  function getTargetMaps() {
    const tac = getTac();
    const list = (tac && Array.isArray(tac.maps) && tac.maps.length) ? tac.maps : (global.azGeoMap ? [global.azGeoMap] : []);
    return list.filter(function (m) { return m && typeof m.getSource === "function"; });
  }

  function renderCustomAreasOnMaps() {
    const polyFeatures = _customAreas.map(function (a) {
      const ring = a.coords.slice();
      if (ring.length >= 3) ring.push(ring[0]);
      return {
        type: "Feature",
        properties: { id: a.id, name: a.name || "Área", color: a.color || "#C5A869" },
        geometry: { type: "Polygon", coordinates: [ring] }
      };
    });
    const labelFeatures = _customAreas.map(function (a) {
      return {
        type: "Feature",
        properties: { name: a.name || "Área", color: a.color || "#C5A869" },
        geometry: { type: "Point", coordinates: getAreaCentroid(a.coords) }
      };
    });
    const draftLine = (_areaDrawActive && _areaDraftPoints.length >= 2)
      ? [{
          type: "Feature",
          properties: { color: _areaDraftColor || "#C5A869" },
          geometry: { type: "LineString", coordinates: _areaDraftPoints.concat(_areaDraftPoints.length >= 3 ? [_areaDraftPoints[0]] : []) }
        }]
      : [];
    const draftPts = (_areaDrawActive ? _areaDraftPoints : []).map(function (pt, idx) {
      return { type: "Feature", properties: { idx: String(idx + 1), color: _areaDraftColor || "#C5A869" }, geometry: { type: "Point", coordinates: pt } };
    });

    getTargetMaps().forEach(function (map) {
      try {
        if (!map.isStyleLoaded || !map.isStyleLoaded()) return;
        const fcPoly = { type: "FeatureCollection", features: polyFeatures };
        const fcLbl = { type: "FeatureCollection", features: labelFeatures };
        const fcDraft = { type: "FeatureCollection", features: draftLine.concat(draftPts) };

        if (!map.getSource("az-custom-areas-src")) {
          map.addSource("az-custom-areas-src", { type: "geojson", data: fcPoly });
          map.addLayer({ id: "az-custom-areas-fill", type: "fill", source: "az-custom-areas-src", paint: { "fill-color": ["get", "color"], "fill-opacity": 0.24 } });
          map.addLayer({ id: "az-custom-areas-line", type: "line", source: "az-custom-areas-src", paint: { "line-color": ["get", "color"], "line-width": 2.5, "line-opacity": 0.95 } });
        } else {
          map.getSource("az-custom-areas-src").setData(fcPoly);
        }

        if (!map.getSource("az-custom-areas-lbl-src")) {
          map.addSource("az-custom-areas-lbl-src", { type: "geojson", data: fcLbl });
          map.addLayer({
            id: "az-custom-areas-label",
            type: "symbol",
            source: "az-custom-areas-lbl-src",
            layout: { "text-field": ["get", "name"], "text-size": 12, "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"] },
            paint: { "text-color": "#FFFFFF", "text-halo-color": "#0D0D0D", "text-halo-width": 2 }
          });
        } else {
          map.getSource("az-custom-areas-lbl-src").setData(fcLbl);
        }

        if (!map.getSource("az-area-draft-src")) {
          map.addSource("az-area-draft-src", { type: "geojson", data: fcDraft });
          map.addLayer({ id: "az-area-draft-line", type: "line", source: "az-area-draft-src", filter: ["==", "$type", "LineString"], paint: { "line-color": ["get", "color"], "line-width": 2.5, "line-dasharray": [2, 2] } });
          map.addLayer({ id: "az-area-draft-pts", type: "circle", source: "az-area-draft-src", filter: ["==", "$type", "Point"], paint: { "circle-radius": 6, "circle-color": ["get", "color"], "circle-stroke-width": 2, "circle-stroke-color": "#0D0D0D" } });
        } else {
          map.getSource("az-area-draft-src").setData(fcDraft);
        }
      } catch (_) {}
    });
  }

  function calcMetersDistance(lat1, lng1, lat2, lng2) {
    const tac = getTac();
    if (tac && typeof tac.calcDistAndBearing === "function") {
      return tac.calcDistAndBearing(lat1, lng1, lat2, lng2).dist;
    }
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  const _webState = { active: false, selectedPins: [] };

  function renderWebOnMaps() {
    const lines = [];
    const labels = [];
    const pts = _webState.selectedPins || [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const distM = Math.round(calcMetersDistance(a.lat, a.lng, b.lat, b.lng));
      lines.push({
        type: "Feature",
        properties: { dist: distM + " m" },
        geometry: { type: "LineString", coordinates: [[a.lng, a.lat], [b.lng, b.lat]] }
      });
      labels.push({
        type: "Feature",
        properties: { dist: distM + " m" },
        geometry: { type: "Point", coordinates: [(a.lng + b.lng) / 2, (a.lat + b.lat) / 2] }
      });
    }
    getTargetMaps().forEach(function (map) {
      try {
        if (!map.isStyleLoaded || !map.isStyleLoaded()) return;
        const fcLine = { type: "FeatureCollection", features: lines };
        const fcLbl = { type: "FeatureCollection", features: labels };
        if (!map.getSource("az-pins-web-src")) {
          map.addSource("az-pins-web-src", { type: "geojson", data: fcLine });
          map.addLayer({ id: "az-pins-web-lines", type: "line", source: "az-pins-web-src", paint: { "line-color": "#C5A869", "line-width": 2.5, "line-dasharray": [2, 2] } });
        } else {
          map.getSource("az-pins-web-src").setData(fcLine);
        }
        if (!map.getSource("az-pins-web-lbl-src")) {
          map.addSource("az-pins-web-lbl-src", { type: "geojson", data: fcLbl });
          map.addLayer({
            id: "az-pins-web-labels",
            type: "symbol",
            source: "az-pins-web-lbl-src",
            layout: { "text-field": ["get", "dist"], "text-size": 11, "text-font": ["Open Sans Bold", "Arial Unicode MS Bold"] },
            paint: { "text-color": "#FFFFFF", "text-halo-color": "#0D0D0D", "text-halo-width": 2 }
          });
        } else {
          map.getSource("az-pins-web-lbl-src").setData(fcLbl);
        }
      } catch (_) {}
    });
  }

  function updateWebFloatingBar() {
    if (typeof document === "undefined") return;
    let bar = document.getElementById("azPinsWebFloatingBar");
    if (!_webState.active) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "azPinsWebFloatingBar";
      bar.style.cssText = "position:fixed;left:50%;bottom:calc(68px + var(--az-safe-bottom,0px));transform:translateX(-50%);z-index:100075;background:rgba(13,13,13,0.96);border:1px solid #C5A869;border-radius:12px;padding:8px 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;max-width:calc(100vw - 24px);box-sizing:border-box;font-family:system-ui,sans-serif;";
      document.body.appendChild(bar);
    }
    bar.innerHTML =
      '<span style="font:700 12px system-ui,sans-serif;color:#F5F5F5;">Teia: <strong style="color:#C5A869;">' + _webState.selectedPins.length + '</strong> pins</span>' +
      '<button type="button" id="azWebBarListBtn" style="padding:5px 9px;border-radius:7px;border:1px solid #262629;background:#141416;color:#F5F5F5;font:700 12px system-ui,sans-serif;cursor:pointer;">Lista</button>' +
      '<button type="button" id="azWebBarDoneBtn" style="padding:5px 10px;border-radius:7px;border:none;background:#C5A869;color:#0D0D0D;font:800 12px system-ui,sans-serif;cursor:pointer;">Concluir Teia</button>' +
      '<button type="button" id="azWebBarClearBtn" style="padding:5px 9px;border-radius:7px;border:1px solid #EF4444;background:#1C0C0C;color:#FCA5A5;font:700 12px system-ui,sans-serif;cursor:pointer;">Limpar Teia</button>';
    document.getElementById("azWebBarListBtn").onclick = function () {
      const modal = document.getElementById("azPinsSummaryModal");
      if (modal) { renderPinsSummaryModal(); modal.style.display = "flex"; }
    };
    document.getElementById("azWebBarDoneBtn").onclick = function () {
      _webState.active = false;
      updateWebFloatingBar();
    };
    document.getElementById("azWebBarClearBtn").onclick = function () {
      _webState.selectedPins = [];
      _webState.active = false;
      renderWebOnMaps();
      updateWebFloatingBar();
    };
  }

  global.AzPinsWebMode = {
    get active() { return _webState.active; },
    togglePin: function (pinObj) {
      if (!pinObj) return;
      const pid = pinObj.id;
      const idx = _webState.selectedPins.findIndex(function (p) { return p.id === pid; });
      if (idx >= 0) _webState.selectedPins.splice(idx, 1);
      else _webState.selectedPins.push({ id: pid, lat: pinObj.lat, lng: pinObj.lng, name: pinObj.rawTitle || pinObj.label || pinObj.name || "Pin" });
      renderWebOnMaps();
      updateWebFloatingBar();
      const modal = document.getElementById("azPinsSummaryModal");
      if (modal && modal.style.display === "flex") renderPinsSummaryModal();
    }
  };

  function updateAreaDrawBar() {
    if (typeof document === "undefined") return;
    let bar = document.getElementById("azAreaDrawFloatingBar");
    if (!_areaDrawActive) {
      if (bar) bar.remove();
      return;
    }
    if (!bar) {
      bar = document.createElement("div");
      bar.id = "azAreaDrawFloatingBar";
      bar.style.cssText = "position:fixed;left:50%;bottom:calc(68px + var(--az-safe-bottom,0px));transform:translateX(-50%);z-index:100075;background:rgba(13,13,13,0.96);border:1px solid #C5A869;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;width:min(360px,calc(100vw - 24px));box-sizing:border-box;font-family:system-ui,sans-serif;";
      document.body.appendChild(bar);
    }
    const existingName = (document.getElementById("azAreaDraftNameInp") && document.getElementById("azAreaDraftNameInp").value) || "";
    bar.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
        '<span style="font:800 12px system-ui,sans-serif;color:#C5A869;">DESENHAR ÁREA (' + _areaDraftPoints.length + ' vértices)</span>' +
        '<span style="font:500 12px system-ui,sans-serif;color:#9CA3AF;">Toque no mapa</span>' +
      '</div>' +
      '<input type="text" id="azAreaDraftNameInp" value="' + escPinHtml(existingName) + '" placeholder="Nome curto da área..." maxlength="28" style="width:100%;box-sizing:border-box;padding:6px 9px;border-radius:8px;border:1px solid #262629;background:#141416;color:#F5F5F5;font:600 12px system-ui,sans-serif;" />' +
      '<div style="display:flex;align-items:center;gap:6px;">' +
        AREA_COLORS.map(function (c) {
          const act = c.toUpperCase() === _areaDraftColor.toUpperCase();
          return '<button type="button" data-area-col="' + c + '" style="width:20px;height:20px;border-radius:50%;background:' + c + ';border:' + (act ? '2px solid #FFFFFF' : '1px solid #262629') + ';cursor:pointer;"></button>';
        }).join("") +
      '</div>' +
      '<div style="display:flex;gap:6px;">' +
        '<button type="button" id="azAreaUndoBtn" style="padding:6px 9px;border-radius:8px;border:1px solid #262629;background:#141416;color:#F5F5F5;font:700 12px system-ui,sans-serif;cursor:pointer;">Desfazer</button>' +
        '<button type="button" id="azAreaFinishBtn" style="flex:1;padding:6px 10px;border-radius:8px;border:none;background:' + (_areaDraftPoints.length >= 3 ? '#C5A869' : '#262629') + ';color:' + (_areaDraftPoints.length >= 3 ? '#0D0D0D' : '#6B7280') + ';font:800 12px system-ui,sans-serif;cursor:pointer;">Fechar Área</button>' +
        '<button type="button" id="azAreaCancelBtn" style="padding:6px 9px;border-radius:8px;border:1px solid #262629;background:#141416;color:#9CA3AF;font:700 12px system-ui,sans-serif;cursor:pointer;">Cancelar</button>' +
      '</div>';

    bar.querySelectorAll("[data-area-col]").forEach(function (b) {
      b.onclick = function () {
        _areaDraftColor = b.getAttribute("data-area-col") || "#C5A869";
        renderCustomAreasOnMaps();
        updateAreaDrawBar();
      };
    });
    document.getElementById("azAreaUndoBtn").onclick = function () {
      _areaDraftPoints.pop();
      renderCustomAreasOnMaps();
      updateAreaDrawBar();
    };
    document.getElementById("azAreaCancelBtn").onclick = function () {
      _areaDrawActive = false;
      _areaDraftPoints = [];
      renderCustomAreasOnMaps();
      updateAreaDrawBar();
    };
    document.getElementById("azAreaFinishBtn").onclick = function () {
      if (_areaDraftPoints.length < 3) return;
      const nm = ((document.getElementById("azAreaDraftNameInp") && document.getElementById("azAreaDraftNameInp").value) || "").trim() || ("Área " + (_customAreas.length + 1));
      _customAreas.push({ id: "area_" + Date.now(), name: nm, color: _areaDraftColor, coords: _areaDraftPoints.slice() });
      saveCustomAreas();
      _areaDrawActive = false;
      _areaDraftPoints = [];
      renderCustomAreasOnMaps();
      updateAreaDrawBar();
    };
  }

  function bindAreaMapClicks() {
    getTargetMaps().forEach(function (map) {
      if (map._azAreaClickBound) return;
      map._azAreaClickBound = true;
      map.on("click", function (ev) {
        if (!_areaDrawActive || !ev || !ev.lngLat) return;
        _areaDraftPoints.push([ev.lngLat.lng, ev.lngLat.lat]);
        renderCustomAreasOnMaps();
        updateAreaDrawBar();
      });
    });
  }

  function renderPinsSummaryModal() {
    if (typeof document === "undefined") return;
    const modal = document.getElementById("azPinsSummaryModal");
    if (!modal) return;
    modal.style.background = "#0D0D0D";
    modal.style.border = "1px solid #262629";
    const allPins = getAllUnifiedPinsList();
    updatePinsBadgeCount();

    const typeMap = new Map();
    allPins.forEach(function (p) {
      const rawType = String((p && p.type) || "Pin").trim() || "Pin";
      const key = rawType.toLowerCase();
      if (!typeMap.has(key)) typeMap.set(key, rawType);
    });
    const baseTypes = ["Todos"];
    ["Olheiro", "Casa"].forEach(function (t) {
      if (!typeMap.has(t.toLowerCase())) baseTypes.push(t);
    });
    Array.from(typeMap.values()).forEach(function (t) {
      if (baseTypes.every(function (b) { return b.toLowerCase() !== t.toLowerCase(); })) baseTypes.push(t);
    });
    baseTypes.push("Áreas");

    const normFilter = String(_pinsFilterType || "Todos").trim().toLowerCase();
    const q = _pinsFilterRegion.trim().toLowerCase();

    const filteredPins = normFilter === "áreas" ? [] : allPins.filter(function (p) {
      const pTypeNorm = String((p && p.type) || "Pin").trim().toLowerCase();
      if (normFilter !== "todos" && pTypeNorm !== normFilter) return false;
      if (q) {
        const hay = ((p.region || "") + " " + (p.name || "") + " " + (p.description || "") + " " + (p.type || "")).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });

    const filteredAreas = (normFilter === "todos" || normFilter === "áreas") ? _customAreas.filter(function (a) {
      if (!q) return true;
      return String(a.name || "").toLowerCase().indexOf(q) !== -1;
    }) : [];

    const filterBarHtml = '<div style="display:flex;flex-wrap:wrap;gap:5px;">' +
      baseTypes.map(function (tp) {
        const act = String(tp).trim().toLowerCase() === normFilter;
        return '<button type="button" data-pins-ftype="' + escPinHtml(tp) + '" style="padding:4px 10px;border-radius:999px;border:1px solid ' + (act ? '#C5A869' : '#262629') + ';background:' + (act ? '#C5A869' : '#141416') + ';color:' + (act ? '#0D0D0D' : '#D1D5DB') + ';font:700 12px system-ui,sans-serif;cursor:pointer;">' + escPinHtml(tp) + '</button>';
      }).join("") +
    '</div>';

    const pinsHtml = filteredPins.map(function (p) {
      const selIdx = _webState.selectedPins.findIndex(function (sp) { return sp.id === p.id; });
      const isSel = selIdx >= 0;
      const borderStyle = isSel ? '1.5px solid #C5A869' : '1px solid #262629';
      return '<button type="button" data-pins-jump="' + escPinHtml(p.id) + '" style="width:100%;text-align:left;background:#141416;border:' + borderStyle + ';border-radius:10px;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;color:#F5F5F5;box-sizing:border-box;">' +
        '<div style="min-width:0;flex:1;">' +
          '<div style="font:700 12px monospace;color:#C5A869;">' + escPinHtml((isSel ? ("#" + (selIdx + 1) + " • ") : "") + String(p.type || "Pin").toUpperCase() + (p.region ? (" • " + p.region) : "")) + '</div>' +
          '<div style="font:700 12.5px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escPinHtml(String(p.name || "").replace(/^\[FOTO\]\s*/i, "")) + '</div>' +
          '<div style="font:500 12px monospace;color:#9CA3AF;">' + p.lat.toFixed(5) + ', ' + p.lng.toFixed(5) + '</div>' +
        '</div>' +
        '<span style="font:700 12px system-ui,sans-serif;color:' + (isSel ? '#0D0D0D' : '#C5A869') + ';background:' + (isSel ? '#C5A869' : 'transparent') + ';border:1px solid #C5A869;border-radius:6px;padding:4px 8px;flex-shrink:0;">' + (_webState.active ? (isSel ? 'Selecionado' : 'Selecionar') : 'Ver') + '</span>' +
      '</button>';
    }).join("");

    const areasHtml = filteredAreas.map(function (a) {
      const isEditingThis = _editingAreaId === a.id;
      if (isEditingThis) {
        return '<div style="background:#141416;border:1px solid #C5A869;border-radius:10px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;">' +
          '<input type="text" id="azAreaEditNameInp" value="' + escPinHtml(a.name || "") + '" maxlength="28" style="width:100%;box-sizing:border-box;padding:6px 8px;border-radius:7px;border:1px solid #262629;background:#0D0D0D;color:#F5F5F5;font:600 12px system-ui,sans-serif;" />' +
          '<div style="display:flex;align-items:center;gap:5px;">' +
            AREA_COLORS.map(function (c) {
              const act = c.toUpperCase() === String(a.color || "#C5A869").toUpperCase();
              return '<button type="button" data-area-edit-col="' + c + '" style="width:18px;height:18px;border-radius:50%;background:' + c + ';border:' + (act ? '2px solid #FFFFFF' : '1px solid #262629') + ';cursor:pointer;"></button>';
            }).join("") +
            '<button type="button" id="azAreaEditSaveBtn" style="margin-left:auto;padding:4px 10px;border-radius:6px;border:none;background:#C5A869;color:#0D0D0D;font:800 12px system-ui,sans-serif;cursor:pointer;">Salvar</button>' +
          '</div>' +
        '</div>';
      }
      return '<div style="width:100%;background:#141416;border:1px solid #262629;border-radius:10px;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;box-sizing:border-box;">' +
        '<button type="button" data-area-jump="' + escPinHtml(a.id) + '" style="min-width:0;flex:1;text-align:left;background:none;border:none;color:#F5F5F5;cursor:pointer;display:flex;align-items:center;gap:8px;padding:0;">' +
          '<span style="width:12px;height:12px;border-radius:3px;background:' + escPinHtml(a.color || "#C5A869") + ';border:1px solid #262629;flex-shrink:0;"></span>' +
          '<div style="min-width:0;">' +
            '<div style="font:700 12px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escPinHtml(a.name || "Área") + '</div>' +
            '<div style="font:500 12px monospace;color:#9CA3AF;">Área • ' + a.coords.length + ' vértices</div>' +
          '</div>' +
        '</button>' +
        '<div style="display:flex;gap:4px;flex-shrink:0;">' +
          '<button type="button" data-area-edit="' + escPinHtml(a.id) + '" style="padding:4px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#C5A869;font:700 12px system-ui,sans-serif;cursor:pointer;">Editar</button>' +
          '<button type="button" data-area-del="' + escPinHtml(a.id) + '" style="padding:4px 8px;border-radius:6px;border:1px solid #262629;background:#0D0D0D;color:#EF4444;font:700 12px system-ui,sans-serif;cursor:pointer;">Excluir</button>' +
        '</div>' +
      '</div>';
    }).join("");

    const hasWeb = _webState.active || _webState.selectedPins.length > 0;
    modal.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:space-between;padding:10px 12px;background:#141416;border-bottom:1px solid #262629;">' +
        '<div style="display:flex;align-items:center;gap:8px;">' +
          '<span style="font:800 12.5px system-ui,sans-serif;color:#C5A869;letter-spacing:.4px;">PINS &amp; ÁREAS</span>' +
          '<span style="font:800 12px monospace;color:#C5A869;background:#0D0D0D;border:1px solid #262629;border-radius:999px;padding:2px 8px;">' + (allPins.length + _customAreas.length) + '</span>' +
        '</div>' +
        '<button type="button" id="azClosePinsSummaryBtn" style="min-width:34px;min-height:34px;border-radius:8px;border:1px solid #262629;background:#0D0D0D;color:#9CA3AF;font:800 14px sans-serif;cursor:pointer;">\u00D7</button>' +
      '</div>' +
      '<div style="padding:8px 12px;background:#0D0D0D;border-bottom:1px solid #262629;display:flex;flex-direction:column;gap:6px;">' +
        filterBarHtml +
        '<input id="azPinsRegionFilterInp" type="text" value="' + escPinHtml(_pinsFilterRegion) + '" placeholder="Filtrar por nome, região ou área..." style="width:100%;box-sizing:border-box;padding:7px 10px;border-radius:8px;border:1px solid #262629;background:#141416;color:#F5F5F5;font:500 12px system-ui,sans-serif;" />' +
      '</div>' +
      '<div style="flex:1;min-height:0;overflow-y:auto;padding:10px 12px;display:flex;flex-direction:column;gap:7px;">' +
        ((pinsHtml || areasHtml) ? (pinsHtml + areasHtml) : '<div style="padding:20px;text-align:center;color:#9CA3AF;font-size:12px;">Nenhum item encontrado.</div>') +
      '</div>' +
      '<div style="padding:10px 12px;background:#141416;border-top:1px solid #262629;display:flex;flex-direction:column;gap:6px;">' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">' +
          '<button type="button" id="azPinsWebStartBtn" style="min-height:38px;padding:6px 8px;border-radius:9px;border:none;background:#C5A869;color:#0D0D0D;font:800 12px system-ui,sans-serif;cursor:pointer;">Gerar Teia entre Pins</button>' +
          '<button type="button" id="azPinsDrawAreaBtn" style="min-height:38px;padding:6px 8px;border-radius:9px;border:1px solid #262629;background:#0D0D0D;color:#F5F5F5;font:700 12px system-ui,sans-serif;cursor:pointer;">Desenhar Área (Polígono)</button>' +
        '</div>' +
        (hasWeb ? '<div style="display:flex;gap:6px;">' +
          '<button type="button" id="azPinsWebDoneBtn" style="flex:1;min-height:32px;border-radius:8px;border:1px solid #C5A869;background:#0D0D0D;color:#C5A869;font:700 12px system-ui,sans-serif;cursor:pointer;">Concluir Teia</button>' +
          '<button type="button" id="azPinsWebClearBtn" style="flex:1;min-height:32px;border-radius:8px;border:1px solid #262629;background:#0D0D0D;color:#FCA5A5;font:700 12px system-ui,sans-serif;cursor:pointer;">Limpar Teia</button>' +
        '</div>' : '') +
      '</div>';

    document.getElementById("azClosePinsSummaryBtn").onclick = function () { modal.style.display = "none"; };
    modal.querySelectorAll("[data-pins-ftype]").forEach(function (b) {
      b.onclick = function () {
        _pinsFilterType = b.getAttribute("data-pins-ftype") || "Todos";
        renderPinsSummaryModal();
      };
    });
    const regInp = document.getElementById("azPinsRegionFilterInp");
    if (regInp) {
      regInp.oninput = function () {
        _pinsFilterRegion = regInp.value;
        renderPinsSummaryModal();
        const fInp = document.getElementById("azPinsRegionFilterInp");
        if (fInp) { fInp.focus(); fInp.setSelectionRange(fInp.value.length, fInp.value.length); }
      };
    }
    modal.querySelectorAll("[data-pins-jump]").forEach(function (jb) {
      jb.onclick = function () {
        const pid = jb.getAttribute("data-pins-jump");
        const target = allPins.find(function (x) { return x.id === pid; });
        if (!target) return;
        if (_webState.active) {
          global.AzPinsWebMode.togglePin(target);
          return;
        }
        modal.style.display = "none";
        const tac = getTac();
        if (tac) tac._searchCameraLock = true;
        if (typeof global.azPauseGpsFollow === "function") global.azPauseGpsFollow();
        const m = (tac && tac.maps && tac.maps[0]) || global.azGeoMap;
        if (m && typeof m.flyTo === "function") m.flyTo({ center: [target.lng, target.lat], zoom: 17, essential: true });
        if (_structuredPins.some(function (sp) { return sp.id === pid; })) {
          openStructuredPinDetailCard(pid);
        } else if (tac && typeof tac.openPinDetailCard === "function" && tac.pins) {
          const rawPin = tac.pins.find(function (rp) { return rp.id === pid; });
          if (rawPin) tac.openPinDetailCard(rawPin);
        } else if (target.type === "Destino" && typeof global.azimuteRequestRoute === "function") {
          global.azimuteRequestRoute(target.lat, target.lng, target.name, {});
        } else if (typeof global.azOpenStreetView360 === "function") {
          global.azOpenStreetView360(target.lat, target.lng);
        }
      };
    });

    modal.querySelectorAll("[data-area-jump]").forEach(function (ab) {
      ab.onclick = function () {
        const aid = ab.getAttribute("data-area-jump");
        const area = _customAreas.find(function (x) { return x.id === aid; });
        if (!area) return;
        modal.style.display = "none";
        const tacArea = getTac();
        if (tacArea) tacArea._searchCameraLock = true;
        if (typeof global.azPauseGpsFollow === "function") global.azPauseGpsFollow();
        const ctr = getAreaCentroid(area.coords);
        const m = getTargetMaps()[0];
        if (m && typeof m.flyTo === "function") m.flyTo({ center: ctr, zoom: 16.5, essential: true });
      };
    });
    modal.querySelectorAll("[data-area-del]").forEach(function (db) {
      db.onclick = function () {
        const aid = db.getAttribute("data-area-del");
        _customAreas = _customAreas.filter(function (x) { return x.id !== aid; });
        saveCustomAreas();
        renderCustomAreasOnMaps();
        renderPinsSummaryModal();
      };
    });
    modal.querySelectorAll("[data-area-edit]").forEach(function (eb) {
      eb.onclick = function () {
        _editingAreaId = eb.getAttribute("data-area-edit");
        renderPinsSummaryModal();
      };
    });
    modal.querySelectorAll("[data-area-edit-col]").forEach(function (cb) {
      cb.onclick = function () {
        const area = _customAreas.find(function (x) { return x.id === _editingAreaId; });
        if (area) area.color = cb.getAttribute("data-area-edit-col") || "#C5A869";
        renderCustomAreasOnMaps();
        renderPinsSummaryModal();
      };
    });
    const saveAreaBtn = document.getElementById("azAreaEditSaveBtn");
    if (saveAreaBtn) {
      saveAreaBtn.onclick = function () {
        const area = _customAreas.find(function (x) { return x.id === _editingAreaId; });
        const nmInp = document.getElementById("azAreaEditNameInp");
        if (area && nmInp && nmInp.value.trim()) area.name = nmInp.value.trim();
        _editingAreaId = null;
        saveCustomAreas();
        renderCustomAreasOnMaps();
        renderPinsSummaryModal();
      };
    }

    const webStartBtn = document.getElementById("azPinsWebStartBtn");
    if (webStartBtn) {
      webStartBtn.onclick = function () {
        _webState.active = true;
        modal.style.display = "none";
        updateWebFloatingBar();
      };
    }
    const webDoneBtn = document.getElementById("azPinsWebDoneBtn");
    if (webDoneBtn) {
      webDoneBtn.onclick = function () {
        _webState.active = false;
        updateWebFloatingBar();
        renderPinsSummaryModal();
      };
    }
    const webClearBtn = document.getElementById("azPinsWebClearBtn");
    if (webClearBtn) {
      webClearBtn.onclick = function () {
        _webState.selectedPins = [];
        _webState.active = false;
        renderWebOnMaps();
        updateWebFloatingBar();
        renderPinsSummaryModal();
      };
    }
    const drawAreaBtn = document.getElementById("azPinsDrawAreaBtn");
    if (drawAreaBtn) {
      drawAreaBtn.onclick = function () {
        modal.style.display = "none";
        _areaDrawActive = true;
        _areaDraftPoints = [];
        bindAreaMapClicks();
        renderCustomAreasOnMaps();
        updateAreaDrawBar();
      };
    }
  }

  function initStructuredPinsAndModal() {
    loadStructuredPins();
    loadCustomAreas();
    renderStructuredPinsOnMap();
    renderCustomAreasOnMaps();
    bindAreaMapClicks();
    const openBtn = typeof document !== "undefined" ? document.getElementById("azPinsSummaryOpenBtn") : null;
    if (openBtn && !openBtn._azBound) {
      openBtn._azBound = true;
      openBtn.addEventListener("click", function () {
        const modal = document.getElementById("azPinsSummaryModal");
        if (!modal) return;
        renderPinsSummaryModal();
        modal.style.display = "flex";
      });
    }
    if (typeof global !== "undefined") {
      global.addEventListener("az:map-style-load", function () {
        setTimeout(function () {
          renderStructuredPinsOnMap();
          renderCustomAreasOnMaps();
          renderWebOnMaps();
          bindAreaMapClicks();
        }, 120);
      });
    }
  }

  global.AzPinsManager = {
    addStructuredPin: addStructuredPin,
    openDetailCard: openStructuredPinDetailCard,
    renderOnMap: renderStructuredPinsOnMap,
    getAllPins: getAllUnifiedPinsList,
    openPinsModal: function () {
      const modal = document.getElementById("azPinsSummaryModal");
      if (!modal) return;
      renderPinsSummaryModal();
      modal.style.display = "flex";
    }
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", init);
    } else {
      init();
    }
  }

  global.AzTeamPanel = {
    setMyShape: setMyShape,
    setMySubroom: setMySubroom,
    getShapeTeamNames: function () { return ensureShapeTeamNamesState(getTac()); },
    setShapeTeamName: setShapeTeamName,
    handleShapeNamesSync: handleShapeNamesSync,
    addOrRenameSubroom: addOrRenameSubroom,
    setCommsScope: setCommsScope,
    syncSubroomWidgets: syncSubroomWidgets,
    renderSummary: renderSummary,
    openSummaryModal: openSummaryModal,
    closeSummaryModal: closeSummaryModal,
    buildRoomStateSnapshot: buildRoomStateSnapshot,
    mergeRoomStateSnapshot: mergeRoomStateSnapshot,
    requestRoomStateSync: requestRoomStateSync,
    handleStateSyncReq: handleStateSyncReq,
    handleStateSyncRes: handleStateSyncRes,
    handleSubroomsSync: handleSubroomsSync,
    saveRoomStateIdbNow: saveRoomStateIdbNow,
    scheduleSaveRoomState: scheduleSaveRoomState,
    restoreRoomStateFromIdb: restoreRoomStateFromIdb,
    onRoomJoined: onRoomJoined
  };
})(typeof window !== "undefined" ? window : globalThis);
