/* AZIMUTE — js/modules/tac/tac-dock-menu.js (Organizador Modular de Caixas/Atalhos do Menu Hambúrguer) */

  // ==================== MENU HAMBÚRGUER EM CAIXAS PERSONALIZÁVEIS (COR / ORDEM / OCULTAS) ====================
  (function initModularHamburgerDock() {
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
    const syncHamburgerAndDockToolsUi = (...a) => H.syncHamburgerAndDockToolsUi && H.syncHamburgerAndDockToolsUi(...a);
    const DOCK_STORAGE_KEY = "az_tac_dock_layout_v3";
    const DEFAULT_BOX_DEFS = [
      { id: "box_markers", name: "Marcadores & Alvos", collapsed: false, items: ["gpe", "pin_edit", "vtr_pin", "photo_coord_pin", "flag_tool", "bloodhound_pick", "wasp_tool"] },
      { id: "box_draw", name: "Desenho & Terreno", collapsed: false, items: ["undo_redo_bar", "draw_free", "eraser_tool", "text_tool", "geom_tool", "circle_tool", "trace_escada", "trace_beco", "trace_cerca", "trace_barricada", "planta_tool"] },
      { id: "box_nav", name: "Navegação & Rota", collapsed: false, items: ["draw_route", "clear_route_tool", "trail_tool", "toggle_ruler", "toggle_sat", "grg_tool", "drone_mode", "pilot_overlay_tool", "kml_export_tool", "sim_3d_tool"] },
      { id: "box_comms", name: "Comunicação & Equipe", collapsed: false, items: ["radio_conv_tool", "drone_live_pub_tool", "qr_sync_tool", "photo_numbers_tool", "enlace_tool", "pinned_poll_tool"] },
      { id: "box_sys", name: "Sistema", collapsed: false, items: ["wheel_settings", "clear_all"] }
    ];

    const dockEl = document.getElementById("azAtakRightDock");
    const mainGrid = document.getElementById("azDockMainGrid");
    const foldersWrap = document.getElementById("azDockFoldersWrap");
    const hiddenDrawer = document.getElementById("azDockHiddenDrawer");
    if (!dockEl || !mainGrid || !foldersWrap || !hiddenDrawer) return;

    const tileByAct = {};
    const defaultOrder = [];
    Array.from(mainGrid.querySelectorAll("button[data-grid-act]")).forEach(function (btn) {
      const act = btn.getAttribute("data-grid-act");
      if (act && !tileByAct[act]) {
        tileByAct[act] = btn;
        defaultOrder.push(act);
      }
    });

    function buildDefaultGridLayout() {
      return {
        mode: "grid",
        mainOrder: defaultOrder.slice(),
        hiddenIds: [],
        folders: []
      };
    }

    function buildGroupedByTypeLayout() {
      const used = new Set();
      const folders = DEFAULT_BOX_DEFS.map(function (b) {
        const valid = b.items.filter(function (id) {
          if (tileByAct[id] && !used.has(id)) { used.add(id); return true; }
          return false;
        });
        return { id: b.id, name: b.name, collapsed: false, items: valid };
      });
      const leftovers = [];
      defaultOrder.forEach(function (id) {
        if (!used.has(id)) { used.add(id); leftovers.push(id); }
      });
      if (leftovers.length > 0 && folders.length > 0) {
        folders[folders.length - 1].items = folders[folders.length - 1].items.concat(leftovers);
      }
      return {
        mode: "type",
        mainOrder: [],
        hiddenIds: [],
        folders: folders
      };
    }

    function loadDockLayout() {
      try {
        const raw = JSON.parse(localStorage.getItem(DOCK_STORAGE_KEY) || "null");
        if (raw && raw.mode === "type") return buildGroupedByTypeLayout();
      } catch (_) {}
      return buildDefaultGridLayout();
    }

    let layout = loadDockLayout();
    tac.dockOrganizeMode = false;

    function saveDockLayout() {
      try { localStorage.setItem(DOCK_STORAGE_KEY, JSON.stringify(layout)); } catch (_) {}
    }

    function removeActEverywhere(act) {
      layout.mainOrder = layout.mainOrder.filter(function (x) { return x !== act; });
      layout.hiddenIds = layout.hiddenIds.filter(function (x) { return x !== act; });
      layout.folders.forEach(function (f) {
        f.items = f.items.filter(function (x) { return x !== act; });
      });
    }

    function moveActToContainer(act, targetLoc, beforeAct) {
      if (!tileByAct[act]) return;
      removeActEverywhere(act);
      let arr = layout.mainOrder;
      if (targetLoc === "hidden") arr = layout.hiddenIds;
      else if (targetLoc !== "main") {
        const fld = layout.folders.find(function (f) { return f.id === targetLoc; });
        if (fld) arr = fld.items;
      }
      if (beforeAct && beforeAct !== act) {
        const idx = arr.indexOf(beforeAct);
        if (idx !== -1) { arr.splice(idx, 0, act); saveDockLayout(); renderDockLayout(); return; }
      }
      arr.push(act);
      saveDockLayout();
      renderDockLayout();
    }

    function stepActInList(arr, act, delta) {
      const idx = arr.indexOf(act);
      const next = idx + delta;
      if (idx === -1 || next < 0 || next >= arr.length) return;
      const tmp = arr[idx];
      arr[idx] = arr[next];
      arr[next] = tmp;
      saveDockLayout();
      renderDockLayout();
    }

    function attachTouchReorderGrip(gripEl, act, locId) {
      let dragging = false;
      let overTarget = null;
      gripEl.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        dragging = true;
        const card = gripEl.closest(".az-org-tile-wrap");
        if (card) card.classList.add("is-dragging");
        try { gripEl.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      gripEl.addEventListener("pointermove", function (ev) {
        if (!dragging) return;
        ev.preventDefault();
        document.querySelectorAll(".az-org-tile-wrap.is-drag-over, .az-dock-folder.is-drag-over, #azDockMainGrid.is-drag-over").forEach(function (el) {
          el.classList.remove("is-drag-over");
        });
        const hit = document.elementFromPoint(ev.clientX, ev.clientY);
        const tileTarget = hit && hit.closest ? hit.closest(".az-org-tile-wrap[data-org-act]") : null;
        const folderTarget = !tileTarget && hit && hit.closest ? hit.closest("[data-org-folder]") : null;
        overTarget = tileTarget || folderTarget || null;
        if (overTarget) overTarget.classList.add("is-drag-over");
      });
      function finishDrag() {
        if (!dragging) return;
        dragging = false;
        document.querySelectorAll(".az-org-tile-wrap.is-dragging, .az-org-tile-wrap.is-drag-over, .az-dock-folder.is-drag-over, #azDockMainGrid.is-drag-over").forEach(function (el) {
          el.classList.remove("is-dragging", "is-drag-over");
        });
        if (overTarget) {
          const targetAct = overTarget.getAttribute("data-org-act");
          const targetLoc = overTarget.getAttribute("data-org-loc") || overTarget.getAttribute("data-org-folder");
          if (targetAct && targetAct !== act && targetLoc) {
            moveActToContainer(act, targetLoc, targetAct);
          } else if (targetLoc && targetLoc !== locId) {
            moveActToContainer(act, targetLoc, null);
          }
        }
        overTarget = null;
      }
      gripEl.addEventListener("pointerup", finishDrag);
      gripEl.addEventListener("pointercancel", finishDrag);
    }

    function buildOrganizeCard(act, arrRef, locId) {
      const tileBtn = tileByAct[act];
      if (!tileBtn) return null;
      const wrap = document.createElement("div");
      wrap.className = "az-org-tile-wrap";
      wrap.setAttribute("data-org-act", act);
      wrap.setAttribute("data-org-loc", locId);
      wrap.appendChild(tileBtn);

      const ctrlRow = document.createElement("div");
      ctrlRow.className = "az-org-ctrl-row";

      const grip = document.createElement("button");
      grip.type = "button";
      grip.className = "az-org-drag-grip";
      grip.title = "Segurar e arrastar";
      grip.innerHTML = '<svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="5" r="2"/><circle cx="15" cy="5" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="9" cy="19" r="2"/><circle cx="15" cy="19" r="2"/></svg>';
      attachTouchReorderGrip(grip, act, locId);

      const leftBtn = document.createElement("button");
      leftBtn.type = "button"; leftBtn.className = "az-org-mini-btn"; leftBtn.textContent = "◀";
      leftBtn.title = "Mover antes";
      leftBtn.addEventListener("click", function () { stepActInList(arrRef, act, -1); });

      const rightBtn = document.createElement("button");
      rightBtn.type = "button"; rightBtn.className = "az-org-mini-btn"; rightBtn.textContent = "▶";
      rightBtn.title = "Mover depois";
      rightBtn.addEventListener("click", function () { stepActInList(arrRef, act, 1); });

      const eyeBtn = document.createElement("button");
      eyeBtn.type = "button"; eyeBtn.className = "az-org-mini-btn is-hide";
      const isHidden = locId === "hidden";
      eyeBtn.title = isHidden ? "Restaurar para Grade/Pasta" : "Ocultar para Arquivadas";
      eyeBtn.innerHTML = isHidden
        ? '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'
        : '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
      eyeBtn.addEventListener("click", function () {
        const restoreLoc = (layout.mainOrder.length > 0 || !layout.folders || layout.folders.length === 0) ? "main" : layout.folders[0].id;
        moveActToContainer(act, isHidden ? restoreLoc : "hidden", null);
      });

      ctrlRow.appendChild(grip);
      ctrlRow.appendChild(leftBtn);
      ctrlRow.appendChild(rightBtn);
      ctrlRow.appendChild(eyeBtn);
      wrap.appendChild(ctrlRow);

      const sel = document.createElement("select");
      sel.className = "az-org-move-sel";
      sel.innerHTML =
        `<option value="main"${locId === "main" ? " selected" : ""}>Grade 3×3</option>` +
        layout.folders.map(function (f) {
          return `<option value="${f.id}"${locId === f.id ? " selected" : ""}>Pasta: ${f.name.replace(/</g, "&lt;")}</option>`;
        }).join("") +
        `<option value="hidden"${locId === "hidden" ? " selected" : ""}>Ocultas</option>`;
      sel.addEventListener("change", function () {
        moveActToContainer(act, this.value, null);
      });
      wrap.appendChild(sel);
      return wrap;
    }

    function renderDockLayout() {
      tac.dockOrganizeMode = false;
      dockEl.classList.remove("is-organizing");
      const gridBtn = document.getElementById("azDockResetLayoutBtn");
      const typeBtn = document.getElementById("azDockGroupByTypeBtn");
      const isTypeMode = layout.mode === "type";
      if (gridBtn) gridBtn.classList.toggle("is-active", !isTypeMode);
      if (typeBtn) typeBtn.classList.toggle("is-active", isTypeMode);

      mainGrid.innerHTML = "";
      foldersWrap.innerHTML = "";
      hiddenDrawer.innerHTML = "";
      hiddenDrawer.style.display = "none";

      if (!isTypeMode) {
        mainGrid.style.display = "grid";
        mainGrid.className = "az-atak-grid-3x3";
        layout.mainOrder.forEach(function (act) {
          const btn = tileByAct[act];
          if (btn) mainGrid.appendChild(btn);
        });
      } else {
        mainGrid.style.display = "none";
        layout.folders.forEach(function (fld) {
          const box = document.createElement("div");
          box.className = "az-dock-folder";

          const head = document.createElement("div");
          head.className = "az-dock-folder-head";
          const title = document.createElement("div");
          title.className = "az-dock-folder-title";
          title.textContent = `${fld.name} (${fld.items.length})`;
          const chev = document.createElement("span");
          chev.style.fontSize = "9px";
          chev.style.fontWeight = "900";
          chev.style.color = "#9E9A8F";
          chev.textContent = fld.collapsed ? "▸" : "▾";
          head.appendChild(title);
          head.appendChild(chev);
          head.addEventListener("click", function () {
            fld.collapsed = !fld.collapsed;
            renderDockLayout();
          });
          box.appendChild(head);

          if (!fld.collapsed) {
            const fGrid = document.createElement("div");
            fGrid.className = "az-atak-grid-3x3";
            fld.items.forEach(function (act) {
              const btn = tileByAct[act];
              if (btn) fGrid.appendChild(btn);
            });
            box.appendChild(fGrid);
          }
          foldersWrap.appendChild(box);
        });
      }
      syncHamburgerAndDockToolsUi();
    }

    onClick("azDockGroupByTypeBtn", function () {
      layout = buildGroupedByTypeLayout();
      saveDockLayout();
      renderDockLayout();
      showToast("Ferramentas organizadas por tipo.");
    });
    onClick("azDockResetLayoutBtn", function () {
      layout = buildDefaultGridLayout();
      saveDockLayout();
      renderDockLayout();
      showToast("Menu exibido em Grade 3x3.");
    });

    renderDockLayout();
  })();
