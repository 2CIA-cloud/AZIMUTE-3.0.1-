/* AZIMUTE — js/modules/tac/tac-pen-controls.js (Controles de Caneta e Editor de Traço) */

  // ==================== CONTROLES DE ESPESSURA DA CANETA (ANTES E DEPOIS) ====================
  (function initPenAndStrokeControls() {
    const Az = window.AzTac;
    if (!Az) return;
    const H = Az._hooks || {};
    const tac = Az.tac;
    const onClick = Az.onClick;
    const showToast = Az.showToast;
    const cloneTacData = Az.cloneTacData;
    const pushUndoAction = Az.pushUndoAction;
    const refreshLeftControls = Az.refreshLeftControls;
    const getActiveMap = Az.getActiveMap;
    const syncPenDockUi = Az.syncPenDockUi;
    const closeDock = (...a) => H.closeDock && H.closeDock(...a);
    const renderFreehandStrokes = (...a) => H.renderFreehandStrokes && H.renderFreehandStrokes(...a);
    const setCanetaMode = (...a) => H.setCanetaMode && H.setCanetaMode(...a);
    const renderFloorplansListModal = (...a) => H.renderFloorplansListModal && H.renderFloorplansListModal(...a);
    const renderFloorplansOnMaps = (...a) => H.renderFloorplansOnMaps && H.renderFloorplansOnMaps(...a);
    const syncFloorplanAdjustBar = (...a) => H.syncFloorplanAdjustBar && H.syncFloorplanAdjustBar(...a);
    const updateFloorplanSourceFast = (...a) => H.updateFloorplanSourceFast && H.updateFloorplanSourceFast(...a);
    function setPreferredPenWidth(px) {
      const w = Math.max(2, Math.min(16, parseInt(px, 10) || 4));
      tac.penWidth = w;
      try { localStorage.setItem("az_tac_pen_width_v1", String(w)); } catch (_) {}
      if (tac.activeTraceId && Array.isArray(tac.terrainTraces)) {
        const activeTrc = tac.terrainTraces.find(function (t) { return t && t.id === tac.activeTraceId; });
        if (activeTrc) {
          activeTrc.width = w;
          activeTrc.updatedAt = Date.now();
          if (typeof Az.renderTerrainTracesOnMaps === "function") Az.renderTerrainTracesOnMaps(false);
        }
      }
      syncPenDockUi();
    }

    function setActiveDrawColor(hex) {
      const cleanHex = String(hex || "").trim();
      tac.activeDrawColor = cleanHex;
      try { localStorage.setItem("az_tac_draw_color_v1", cleanHex); } catch (_) {}
      if (tac.activeTraceId && Array.isArray(tac.terrainTraces) && cleanHex) {
        const activeTrc = tac.terrainTraces.find(function (t) { return t && t.id === tac.activeTraceId; });
        if (activeTrc) {
          activeTrc.color = cleanHex;
          activeTrc.updatedAt = Date.now();
          if (typeof Az.renderTerrainTracesOnMaps === "function") Az.renderTerrainTracesOnMaps(false);
        }
      }
      syncPenDockUi();
    }

    document.querySelectorAll("[data-pen-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setPreferredPenWidth(btn.getAttribute("data-pen-preset"));
      });
    });

    const drawSwWrap = document.getElementById("azDrawColorSwatches");
    if (drawSwWrap) {
      drawSwWrap.addEventListener("click", function (ev) {
        const btn = ev.target && ev.target.closest ? ev.target.closest("[data-draw-col]") : null;
        if (!btn) return;
        setActiveDrawColor(btn.getAttribute("data-draw-col"));
      });
    }

    const penRange = document.getElementById("azPenWidthRange");
    if (penRange) {
      penRange.addEventListener("input", function () {
        setPreferredPenWidth(this.value);
      });
    }
    const penBarRange = document.getElementById("azPenBarRange");
    if (penBarRange) {
      penBarRange.addEventListener("input", function () {
        setPreferredPenWidth(this.value);
      });
    }
    onClick("azPenBarUndoBtn", function () {
      if (typeof Az.undoLastTacticalAction === "function") Az.undoLastTacticalAction();
    });
    onClick("azPenBarRedoBtn", function () {
      if (typeof Az.redoLastTacticalAction === "function") Az.redoLastTacticalAction();
    });
    onClick("azPenBarClearBtn", function () {
      if (typeof Az.clearActiveBarToolData === "function") {
        Az.clearActiveBarToolData();
      } else if (typeof Az.clearFreehandStrokes === "function") {
        Az.clearFreehandStrokes();
      }
    });
    onClick("azPenBarCloseBtn", function () {
      if (typeof Az.finishActiveTacticalTool === "function") {
        Az.finishActiveTacticalTool();
      } else {
        setCanetaMode(false);
        showToast("Caneta finalizada.");
      }
    });

    onClick("azPenQuickToggleBtn", function () {
      setCanetaMode(!tac.drawActive);
      if (tac.drawActive) {
        closeDock();
        showToast(`Caneta ativa (${tac.penWidth}px): risque sobre o mapa.`);
      } else {
        showToast("Caneta desativada.");
      }
    });

    // Popover de Edição de Traço Existente (Depois de Desenhar)
    function getEditingStroke() {
      if (!tac.editingStrokeId) return null;
      return (tac.drawStrokes || []).find(function (s) { return s && s.id === tac.editingStrokeId; }) || null;
    }

    function applyStrokeWidthLive(wPx, commitPrev) {
      const st = getEditingStroke();
      if (!st) return;
      const w = Math.max(2, Math.min(16, parseInt(wPx, 10) || 4));
      st.width = w;
      st.strokeWidth = w;
      st.updatedAt = Date.now();
      const rd = document.getElementById("azStrokeWidthReadout");
      const rng = document.getElementById("azStrokeWidthRange");
      if (rd) rd.textContent = `${w}px`;
      if (rng) rng.value = String(w);
      document.querySelectorAll("[data-st-preset]").forEach(function (btn) {
        btn.classList.toggle("is-active", parseInt(btn.getAttribute("data-st-preset"), 10) === w);
      });
      if (commitPrev) {
        pushUndoAction({ type: "stroke_edit", strokeId: st.id, prev: commitPrev, next: cloneTacData(st) });
        renderFreehandStrokes(false);
      } else {
        renderFreehandStrokes(false, true);
      }
    }

    document.querySelectorAll("[data-st-preset]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const st = getEditingStroke();
        if (!st) return;
        const prev = cloneTacData(st);
        applyStrokeWidthLive(btn.getAttribute("data-st-preset"), prev);
      });
    });

    const stRange = document.getElementById("azStrokeWidthRange");
    if (stRange) {
      let stPrev = null;
      stRange.addEventListener("pointerdown", function () {
        const st = getEditingStroke();
        stPrev = st ? cloneTacData(st) : null;
      });
      stRange.addEventListener("input", function () {
        applyStrokeWidthLive(this.value, null);
      });
      stRange.addEventListener("change", function () {
        const st = getEditingStroke();
        if (!st) return;
        st.updatedAt = Date.now();
        if (stPrev) pushUndoAction({ type: "stroke_edit", strokeId: st.id, prev: stPrev, next: cloneTacData(st) });
        stPrev = null;
        renderFreehandStrokes(false);
      });
    }

    document.querySelectorAll("[data-st-color]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const st = getEditingStroke();
        if (!st) return;
        const prev = cloneTacData(st);
        const col = btn.getAttribute("data-st-color") || "#FFFFFF";
        st.color = col;
        st.updatedAt = Date.now();
        document.querySelectorAll("[data-st-color]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        pushUndoAction({ type: "stroke_edit", strokeId: st.id, prev: prev, next: cloneTacData(st) });
        renderFreehandStrokes(false);
      });
    });

    onClick("azDeleteStrokeBtn", function () {
      const idx = (tac.drawStrokes || []).findIndex(function (s) { return s && s.id === tac.editingStrokeId; });
      if (idx === -1) return;
      const removed = cloneTacData(tac.drawStrokes[idx]);
      tac.drawStrokes.splice(idx, 1);
      pushUndoAction({ type: "del_strokes", strokes: [{ idx: idx, stroke: removed }] });
      renderFreehandStrokes(false);
      const pop = document.getElementById("azStrokeEditPopover");
      if (pop) pop.classList.remove("is-open");
      tac.editingStrokeId = null;
      showToast("Traço removido (use DESFAZER para recuperar).");
    });

    onClick("azCloseStrokeEditBtn", function () {
      const pop = document.getElementById("azStrokeEditPopover");
      if (pop) pop.classList.remove("is-open");
      tac.editingStrokeId = null;
    });

    syncPenDockUi();
  })();
