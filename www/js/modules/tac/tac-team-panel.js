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
      return `<input type="text" class="az-team-input az-shape-name-inp" data-az-shape-name-inp="${esc(sh.id)}" value="${esc(sh.team)}" maxlength="18" placeholder="${esc(sh.label)}" title="Renomear equipe ${esc(sh.label)}" style="min-height:30px;font-size:10px;padding:2px 6px;">`;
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

  function buildOperatorSummaryList() {
    const Az = getAz();
    const tac = getTac();
    if (!Az || !tac) return [];
    const list = [];
    const selfShape = typeof Az.normalizeOperatorShape === "function" ? Az.normalizeOperatorShape(tac.myShape) : (tac.myShape || "triangulo");
    const selfColorHex = tac.emergencyActive ? "#EF4444" : Az.getColorHex(tac.myColorId);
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
      const mCol = m.emergency ? "#EF4444" : Az.getColorHex(m.colorId);
      const qthParts = [m.qth, m.sentidoVia, m.suburb].filter(Boolean);
      const qthStr = (prox && prox.sameWifiQth)
        ? ("Mesmo QTH (Wi-Fi PC)" + (m.qth ? (" • " + m.qth) : ""))
        : (qthParts.length ? qthParts[0] : (typeof m.lat === "number" ? `${m.lat.toFixed(5)}, ${m.lng.toFixed(5)}` : "Sem coordenadas"));
      list.push({
        isSelf: false,
        uid: m.uid,
        qra: m.qra || "OPERADOR",
        crewRole: m.crewRole || "",
        colorHex: mCol,
        shape: typeof Az.normalizeOperatorShape === "function" ? Az.normalizeOperatorShape(m.shape) : (m.shape || "triangulo"),
        subroomId: m.subroomId || "geral",
        subroomName: m.subroomName || "GERAL",
        emergency: Boolean(m.emergency),
        status: m.emergency ? "PRIORIDADE SOCORRO" : (m.status || "EM PATRULHA"),
        qth: qthStr,
        distText: distText,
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
      if (a.isSelf !== b.isSelf) return a.isSelf ? -1 : 1;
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
          `<span style="font-size:12px;font-weight:900;color:#C5A869;letter-spacing:0.5px;">EFETIVO DA SALA</span>` +
          `<span id="azTeamSummaryOnlineBadge" style="font-size:9.5px;font-weight:900;color:#4ADE80;background:#0D0D0D;border:1px solid #C5A869;border-radius:999px;padding:2px 8px;">1 OPERADORES</span>` +
        `</div>` +
        `<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">` +
          `<button type="button" id="azTeamSummaryRefreshBtn" class="az-atak-tool-btn" style="min-height:36px !important;padding:0 9px !important;font-size:9px !important;border-color:#C5A869 !important;color:#C5A869 !important;">SINCRONIZAR</button>` +
          `<button type="button" id="azCloseTeamSummaryBtn" class="az-atak-tool-btn" style="min-height:36px !important;min-width:36px !important;padding:0 10px !important;" aria-label="Fechar resumo da equipe">✕</button>` +
        `</div>` +
      `</div>` +
      `<div id="azTeamSummaryFilterRow" class="az-summary-filter-row"></div>` +
      `<div id="azTeamSummaryBody" class="az-summary-body"></div>` + `<div id="azTeamSummaryLastPosBox" style="padding:8px 12px;border-top:1px solid #2A2A2A;background:#0D0D0D;display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:10.5px;"></div>`;
    if (Az && typeof Az.onClick === "function") {
      Az.onClick("azCloseTeamSummaryBtn", closeSummaryModal);
      Az.onClick("azTeamSummaryRefreshBtn", function () {
        renderSummary();
        requestRoomStateSync("force");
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
    if (countBadge) countBadge.textContent = `${allOps.length} OPERADORES`;

    // Build filter pills by subroom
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
      const showSubChips = subrooms.length > 1 || (subrooms[0] && subrooms[0].id !== "geral");
      filterWrap.innerHTML = `<button type="button" class="az-summary-filter-chip${activeSummaryFilter === "ALL" ? " is-active" : ""}" data-sum-filter="ALL">TODOS (${allOps.length})</button>` +
        (showSubChips ? subrooms.map(function (s) {
          const n = allOps.filter(function (o) { return o.subroomId === s.id; }).length;
          return `<button type="button" class="az-summary-filter-chip${activeSummaryFilter === s.id ? " is-active" : ""}" data-sum-filter="${esc(s.id)}">${esc(s.name)} (${n})</button>`;
        }).join("") : "");
      filterWrap.querySelectorAll("[data-sum-filter]").forEach(function (b) {
        b.addEventListener("click", function () {
          activeSummaryFilter = b.getAttribute("data-sum-filter") || "ALL";
          renderSummary();
        });
      });
    }

    const filteredOps = activeSummaryFilter === "ALL"
      ? allOps
      : allOps.filter(function (o) { return o.subroomId === activeSummaryFilter; });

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
        const k9Active = !op.isSelf && Az.isUidTrackedByBloodhound && Az.isUidTrackedByBloodhound(op.uid);
        const actionsHtml = op.isSelf
          ? `<button type="button" class="az-atak-tool-btn" data-sum-act="card" data-sum-uid="self">FICHA</button>`
          : `<button type="button" class="az-atak-tool-btn ${k9Active ? "is-danger" : "is-active"}" data-sum-act="k9" data-sum-uid="${esc(op.uid)}">${k9Active ? "K9 ON" : "K9"}</button>` +
            `<button type="button" class="az-atak-tool-btn" data-sum-act="card" data-sum-uid="${esc(op.uid)}">CARTÃO</button>` +
            (op.phone ? `<a class="az-atak-tool-btn az-sum-tel-link" href="tel:${esc(String(op.phone).replace(/[^+\d]/g, ""))}" data-sum-stop="1">TEL</a>` : "");

        return `<div class="az-summary-row${op.emergency ? " is-emergency" : ""}" data-sum-fly-uid="${esc(op.uid)}" style="border-left:4px solid ${op.colorHex};">` +
          `<div class="az-summary-row-main">` +
            `<div class="az-summary-shape${op.isSelf ? " az-summary-self-icon" : ""}" ${op.isSelf ? 'title="Toque para escolher função (CMT, P1, P2, MOT)" style="cursor:pointer;"' : ""}>${shapeSvg}</div>` +
            `<div class="az-summary-info">` +
              `<div class="az-summary-top">` +
                `<span class="az-summary-qra">${esc(op.qra)}${op.crewRole ? ` [${esc(op.crewRole)}]` : ""}</span>` +
                `<span class="az-summary-sig" style="color:${op.sigColor};">${esc(op.sigLabel)}</span>` +
                `<span class="az-summary-bat">${esc(batText)}</span>` +
              `</div>` +
              `<div class="az-summary-qth">${esc(op.qth)}</div>` +
              `<div class="az-summary-meta">` +
                `<span style="color:${op.emergency ? "#FCA5A5" : "#C5A869"};">${esc(op.status)}</span>` +
                `<span>•</span>` +
                `<span>${esc(op.distText)}</span>` +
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
          if (uid === "self") {
            modal.classList.remove("is-open");
            if (global.AzOperatorAccount && typeof global.AzOperatorAccount.openAccountModal === "function") {
              global.AzOperatorAccount.openAccountModal();
            }
          } else {
            const mate = tac.teammates && tac.teammates[uid];
            if (mate && typeof Az.openMateInspector === "function") {
              modal.classList.remove("is-open");
              Az.openMateInspector(mate);
            }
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
  }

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
