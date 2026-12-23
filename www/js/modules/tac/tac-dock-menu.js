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
      { id: "box_nav", name: "Navegação e Orientação", collapsed: false, items: ["sim_3d_tool", "toggle_ruler", "trail_tool", "draw_route", "clear_route_tool", "grg_tool", "drone_mode", "pilot_overlay_tool"] },
      { id: "box_layers", name: "Camadas e Cartografia", collapsed: false, items: ["toggle_sat", "mapeador_tool", "trace_escada", "trace_beco", "trace_cerca", "trace_barricada", "geom_tool", "circle_tool"] },
      { id: "box_actions", name: "Ações de Mapa", collapsed: false, items: ["clear_all", "kml_export_tool", "planta_tool", "qr_sync_tool", "gpe", "pin_edit", "vtr_pin", "photo_coord_pin", "flag_tool", "bloodhound_pick", "wasp_tool", "undo_redo_bar", "draw_free", "eraser_tool", "text_tool", "radio_conv_tool", "drone_live_pub_tool", "enlace_tool", "pinned_poll_tool", "wheel_settings"] }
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
      return buildGroupedByTypeLayout();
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

    const DOCK_VIEW_MODE_KEY = "az_tac_dock_view_mode_v1";
    let dockViewMode = "grade";
    try {
      const savedView = localStorage.getItem(DOCK_VIEW_MODE_KEY);
      if (savedView === "lista" || savedView === "grade") dockViewMode = savedView;
    } catch (_) {}
    let dockFilterText = "";

    function setTileSeqNumber(btn, seq) {
      if (!btn) return;
      let badge = btn.querySelector(".az-grid-num");
      if (!badge) {
        badge = document.createElement("span");
        badge.className = "az-grid-num";
        btn.insertBefore(badge, btn.firstChild);
      }
      badge.textContent = String(seq).padStart(2, "0");
    }

    function matchesDockFilter(btn, q) {
      if (!q) return true;
      const txt = (btn.textContent || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      return txt.includes(q);
    }

    function renderDockLayout() {
      tac.dockOrganizeMode = false;
      dockEl.classList.remove("is-organizing");
      const gridBtn = document.getElementById("azDockResetLayoutBtn");
      const listBtn = document.getElementById("azDockGroupByTypeBtn");
      const isListMode = dockViewMode === "lista";
      if (gridBtn) gridBtn.classList.toggle("is-active", !isListMode);
      if (listBtn) listBtn.classList.toggle("is-active", isListMode);

      mainGrid.innerHTML = "";
      mainGrid.style.display = "none";
      foldersWrap.innerHTML = "";
      hiddenDrawer.innerHTML = "";
      hiddenDrawer.style.display = "none";

      const normQ = String(dockFilterText || "").trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      let seqNum = 1;
      layout.folders.forEach(function (fld) {
        const visibleItems = [];
        fld.items.forEach(function (act) {
          const btn = tileByAct[act];
          if (!btn) return;
          const mySeq = seqNum++;
          if (matchesDockFilter(btn, normQ)) {
            visibleItems.push({ btn: btn, seq: mySeq });
          }
        });
        if (normQ && visibleItems.length === 0) return;

        const box = document.createElement("div");
        box.className = "az-dock-folder";

        const head = document.createElement("div");
        head.className = "az-dock-folder-head";
        const title = document.createElement("div");
        title.className = "az-dock-folder-title";
        title.style.color = "#9CA3AF";
        title.textContent = fld.name.toUpperCase();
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

        if (!fld.collapsed || normQ) {
          const container = document.createElement("div");
          container.className = isListMode ? "az-atak-list" : "az-atak-grid-3x3";
          visibleItems.forEach(function (entry) {
            setTileSeqNumber(entry.btn, entry.seq);
            container.appendChild(entry.btn);
          });
          box.appendChild(container);
        }
        foldersWrap.appendChild(box);
      });
      syncHamburgerAndDockToolsUi();
    }

    onClick("azDockGroupByTypeBtn", function () {
      dockViewMode = "lista";
      try { localStorage.setItem(DOCK_VIEW_MODE_KEY, "lista"); } catch (_) {}
      renderDockLayout();
    });
    onClick("azDockResetLayoutBtn", function () {
      dockViewMode = "grade";
      try { localStorage.setItem(DOCK_VIEW_MODE_KEY, "grade"); } catch (_) {}
      renderDockLayout();
    });
    const filterInp = document.getElementById("azDockFilterInput");
    if (filterInp) {
      filterInp.addEventListener("input", function () {
        dockFilterText = this.value || "";
        renderDockLayout();
      });
    }

    renderDockLayout();
  })();

  /* =====================================================================
     MENU RADIAL PAGINADO (< 1/N >), CONFIG REORGANIZAVEL, 360, OLHEIRO, BIQUEIRA, CRACOLANDIA
     ===================================================================== */
  (function initPaginatedRadialWheel() {
    if (typeof document === "undefined") return;
    const Az = window.AzTac;
    if (!Az || !Az.tac) return;
    const tac = Az.tac;
    const RADIAL_PAGES_KEY = "az_radial_pages_v1";

    const RADIAL_TOOLS = [
      { id: "new_ponto_futuro", label: "DESTINO", svg: '<svg viewBox="0 0 24 24"><path d="M12 2l7 7-7 7-7-7 7-7z"/><circle cx="12" cy="9" r="2.2"/><path d="M12 16v6"/></svg>' },
      { id: "sv360_tool", label: "360\u00B0", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M2 12h20"/><path d="M12 3a14 14 0 0 1 0 18"/><path d="M12 3a14 14 0 0 0 0 18"/></svg>' },
      { id: "olheiro_tool", label: "OLHEIRO", svg: '<svg viewBox="0 0 24 24"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>' },
      { id: "biqueira_tool", label: "BIQUEIRA", svg: '<svg viewBox="0 0 24 24"><rect x="2" y="13" width="16" height="4" rx="1"/><line x1="6" y1="13" x2="6" y2="17"/><path d="M20 13v4"/><path d="M19 10c0-1.5 1.5-1.5 1.5-3"/><path d="M22 10c0-1.5-1.2-2-1.2-3.5"/></svg>' },
      { id: "cracolandia_tool", label: "CRACOL\u00C2NDIA", svg: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><polyline points="3.3 8 12 13 20.7 8"/><line x1="12" y1="13" x2="12" y2="21"/></svg>' },
      { id: "new_pin", label: "PIN", svg: '<svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' },
      { id: "new_prio", label: "PRIO", svg: '<svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>' },
      { id: "new_photo", label: "FOTO", svg: '<svg viewBox="0 0 24 24"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>' },
      { id: "new_reagrupar", label: "REAGRUPAR", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5"/><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="10"/></svg>' },
      { id: "new_bloodhound", label: "C\u00C3O K9", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="2" x2="12" y2="6"/><line x1="12" y1="18" x2="12" y2="22"/><line x1="2" y1="12" x2="6" y2="12"/><line x1="18" y1="12" x2="22" y2="12"/><circle cx="12" cy="12" r="2"/></svg>' },
      { id: "new_circle", label: "DOMO", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/></svg>' },
      { id: "new_flag", label: "BANDEIRA", svg: '<svg viewBox="0 0 24 24"><path d="M4 21V4"/><path d="M4 4h11l-1.5 4L15 12H4"/></svg>' },
      { id: "orbit_point", label: "ORBITAR", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="3.6" y1="9" x2="20.4" y2="9"/><line x1="3.6" y1="15" x2="20.4" y2="15"/></svg>' },
      { id: "route_here", label: "ROTA", svg: '<svg viewBox="0 0 24 24"><circle cx="6" cy="19" r="3"/><path d="M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15"/><circle cx="18" cy="5" r="3"/></svg>' },
      { id: "clear_route", label: "APG ROTA", svg: '<svg viewBox="0 0 24 24"><circle cx="6" cy="18" r="2.2"/><path d="M8.5 16.5L13 12"/><line x1="15" y1="5" x2="21" y2="11"/><line x1="21" y1="5" x2="15" y2="11"/></svg>' },
      { id: "copy_qth", label: "QTH", svg: '<svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' },
      { id: "draw_free", label: "CANETA", svg: '<svg viewBox="0 0 24 24"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/></svg>' },
      { id: "toggle_ruler", label: "R\u00C9GUA", svg: '<svg viewBox="0 0 24 24"><path d="M21.3 8.7L8.7 21.3c-1 1-2.5 1-3.4 0l-2.6-2.6c-1-1-1-2.5 0-3.4L15.3 2.7c1-1 2.5-1 3.4 0l2.6 2.6c1 1 1 2.5 0 3.4z"/></svg>' },
      { id: "trail_tool", label: "PEGADAS", svg: '<svg viewBox="0 0 24 24"><circle cx="8" cy="8" r="2.5"/><circle cx="16" cy="14" r="2.5"/></svg>' },
      { id: "trace_escada", label: "ESCADA", svg: '<svg viewBox="0 0 24 24"><path d="M4 20h4v-4h4v-4h4V8h4V4"/></svg>' },
      { id: "trace_beco", label: "BECO", svg: '<svg viewBox="0 0 24 24"><path d="M5 20c0-6 6-4 6-10s6-4 6-6"/></svg>' },
      { id: "planta_tool", label: "PLANTA", svg: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="1"/><path d="M3 11h8v9"/></svg>' },
      { id: "wasp_tool", label: "WASP", svg: '<svg viewBox="0 0 24 24"><path d="M3 9l9-6 9 6v11a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>' },
      { id: "drone_mode", label: "DRONE", svg: '<svg viewBox="0 0 24 24"><circle cx="5" cy="5" r="2.5"/><circle cx="19" cy="5" r="2.5"/><circle cx="5" cy="19" r="2.5"/><circle cx="19" cy="19" r="2.5"/><rect x="10" y="10" width="4" height="4" rx="1"/></svg>' }
    ];

    const DEFAULT_RADIAL_PAGES = {
      p1: ["new_ponto_futuro", "sv360_tool", "olheiro_tool", "biqueira_tool", "cracolandia_tool", "new_pin", "new_prio"],
      p2: ["new_photo", "new_reagrupar", "new_bloodhound", "new_circle", "new_flag", "orbit_point", "route_here"],
      p3: ["clear_route", "copy_qth", "draw_free", "toggle_ruler", "trail_tool", "trace_escada", "trace_beco", "planta_tool", "wasp_tool", "drone_mode"]
    };

    function loadRadialPages() {
      try {
        const raw = JSON.parse(localStorage.getItem(RADIAL_PAGES_KEY) || "null");
        if (raw && Array.isArray(raw.p1) && Array.isArray(raw.p2)) {
          const p1 = raw.p1.slice(0, 7);
          const p2 = raw.p2.slice(0, 7);
          const overflow = raw.p1.slice(7).concat(raw.p2.slice(7));
          const p3 = (Array.isArray(raw.p3) ? raw.p3 : []).concat(overflow);
          return { p1: p1, p2: p2, p3: p3 };
        }
      } catch (_) {}
      return {
        p1: DEFAULT_RADIAL_PAGES.p1.slice(),
        p2: DEFAULT_RADIAL_PAGES.p2.slice(),
        p3: DEFAULT_RADIAL_PAGES.p3.slice()
      };
    }

    function saveRadialPages(pagesObj) {
      try { localStorage.setItem(RADIAL_PAGES_KEY, JSON.stringify(pagesObj)); } catch (_) {}
    }

    let radialPages = loadRadialPages();
    let currentRadialPage = 0;

    function getRadialChunks() {
      const p1 = radialPages.p1.slice(0, 7);
      const p2 = radialPages.p2.slice(0, 7);
      const rest = radialPages.p3.slice();
      const chunks = [p1, p2];
      for (let i = 0; i < rest.length; i += 7) {
        chunks.push(rest.slice(i, i + 7));
      }
      return chunks.filter(function (c) { return c.length > 0; });
    }

    function executeRadialTool(id) {
      const wheel = document.getElementById("azRadialWheel");
      if (wheel) wheel.classList.remove("is-open");
      const coords = tac.pendingPinCoords || (Az.getActiveMap() && Az.getActiveMap().getCenter ? Az.getActiveMap().getCenter() : null);
      const lat = coords ? Number(coords.lat) : null;
      const lng = coords ? Number(coords.lng) : null;

      if (id === "sv360_tool") {
        if (Number.isFinite(lat) && Number.isFinite(lng) && typeof window.azOpenStreetView360 === "function") {
          window.azOpenStreetView360(lat, lng);
        }
        return;
      }
      if (id === "olheiro_tool" || id === "biqueira_tool" || id === "cracolandia_tool") {
        const typeLabel = id === "olheiro_tool" ? "Olheiro" : (id === "biqueira_tool" ? "Biqueira" : "Cracol\u00E2ndia");
        if (window.AzPinsManager && typeof window.AzPinsManager.addStructuredPin === "function" && Number.isFinite(lat) && Number.isFinite(lng)) {
          window.AzPinsManager.addStructuredPin(typeLabel, lat, lng, {});
        }
        return;
      }
      if (id === "new_ponto_futuro") {
        window._azPendingDestino = true;
        window._azDestinoPickMode = true;
        if (typeof Az.showToast === "function") Az.showToast("Toque no mapa para definir o Destino", 2600);
        return;
      }
      if (id === "new_reagrupar") {
        if (window.AzTacReagrupar && typeof window.AzTacReagrupar.launch === "function" && Number.isFinite(lat) && Number.isFinite(lng)) {
          window.AzTacReagrupar.launch(lat, lng);
        }
        return;
      }
      if (id === "new_pin" && typeof Az.openPinEditorModal === "function") {
        Az.openPinEditorModal(null, coords, "custom");
        return;
      }
      if (id === "new_prio" && typeof Az.upsertTacticalPin === "function" && Number.isFinite(lat)) {
        Az.upsertTacticalPin({ id: "gpe_" + Date.now(), type: "gpe", label: "[PRIO] PRIORIDADE", rawTitle: "PRIORIDADE", colorHex: Az.getColorHex(tac.myColorId), lng: lng, lat: lat }, false);
        return;
      }
      if (id === "new_bloodhound" && typeof Az.setBloodhoundTarget === "function" && Number.isFinite(lat)) {
        Az.setBloodhoundTarget({ type: "point", id: "bh_" + Date.now(), label: lat.toFixed(5) + ", " + lng.toFixed(5), lat: lat, lng: lng });
        return;
      }
      if (id === "route_here" && Number.isFinite(lat) && typeof window.azimuteRequestRoute === "function") {
        window.azimuteRequestRoute(lat, lng, "DESTINO", { autoStart: true });
        return;
      }
      if (id === "clear_route" && typeof window.azimuteClearDestinationAndRoute === "function") {
        window.azimuteClearDestinationAndRoute();
        return;
      }
      if (id === "orbit_point" && typeof Az.startMapOrbitAround === "function" && Number.isFinite(lat)) {
        Az.startMapOrbitAround(lng, lat);
        return;
      }
      if (id === "copy_qth" && typeof window.copyCurrentQth === "function") {
        window.copyCurrentQth();
        return;
      }
      const gridFallback = document.querySelector('[data-grid-act="' + id + '"]');
      if (gridFallback) gridFallback.click();
    }

    function openRadialPageOrganizerModal() {
      const cfgModal = document.getElementById("azWheelConfigModal");
      if (!cfgModal) return;
      const favList = document.getElementById("azWheelMapFavList");
      const countBadge = document.getElementById("azWheelMapCountBadge");
      const saveBtn = document.getElementById("azSaveWheelCfgBtn");

      const orderedIds = [].concat(radialPages.p1, radialPages.p2, radialPages.p3);
      RADIAL_TOOLS.forEach(function (t) {
        if (orderedIds.indexOf(t.id) === -1) orderedIds.push(t.id);
      });
      const pageMap = {};
      radialPages.p1.forEach(function (id) { pageMap[id] = "p1"; });
      radialPages.p2.forEach(function (id) { pageMap[id] = "p2"; });
      radialPages.p3.forEach(function (id) { pageMap[id] = "p3"; });

      function renderOrgList() {
        const p1Count = orderedIds.filter(function (id) { return (pageMap[id] || "p3") === "p1"; }).length;
        const p2Count = orderedIds.filter(function (id) { return (pageMap[id] || "p3") === "p2"; }).length;
        const p3Count = orderedIds.filter(function (id) { return (pageMap[id] || "p3") === "p3"; }).length;
        if (countBadge) countBadge.textContent = "Menu 1: " + p1Count + "/7 \u2022 Menu 2: " + p2Count + "/7 \u2022 Menu 3: " + p3Count + "/7";
        if (!favList) return;
        const lpVal = (typeof localStorage !== "undefined" && (localStorage.getItem("az_map_hold_action") || localStorage.getItem("az_map_longpress_action_v1"))) || "radial";
        const rcVal = (typeof localStorage !== "undefined" && localStorage.getItem("az_map_rightclick_action_v1")) || "sv360";
        const gestureCfgHtml =
          '<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:8px;margin-bottom:8px;display:flex;flex-direction:column;gap:6px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<span style="font:700 11px system-ui,sans-serif;color:#E5DEC9;">Ao Segurar no Mapa:</span>' +
              '<select id="azCfgLongPressActionSel" style="background:#0D0D0D;color:#C5A869;border:1px solid #C5A869;border-radius:6px;padding:3px 6px;font:700 10.5px system-ui,sans-serif;max-width:190px;">' +
                '<option value="radial" selected>Menu Radial (com anel de Pins)</option>' +
              '</select>' +
            '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<span style="font:700 11px system-ui,sans-serif;color:#E5DEC9;">Bot\u00E3o Direito no Mapa:</span>' +
              '<select id="azCfgRightClickActionSel" style="background:#0D0D0D;color:#C5A869;border:1px solid #C5A869;border-radius:6px;padding:3px 6px;font:700 10.5px system-ui,sans-serif;max-width:190px;">' +
                '<option value="radial" selected>Abrir Menu Radial</option>' +
                '<option value="destino"' + (rcVal === "destino" ? " selected" : "") + '>Definir Destino</option>' +
              '</select>' +
            '</div>' +
          '</div>';
        favList.innerHTML = gestureCfgHtml + orderedIds.map(function (tid, idx) {
          const t = RADIAL_TOOLS.find(function (x) { return x.id === tid; });
          if (!t) return "";
          const curP = pageMap[tid] || "p3";
          const iconHtml = t.svg.replace("<svg ", '<svg width="16" height="16" fill="none" stroke="#C5A869" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;" ');
          return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;background:#161616;border:1px solid #28271F;border-radius:8px;">' +
            '<div style="flex:1;min-width:0;display:flex;align-items:center;gap:10px;">' +
              iconHtml +
              '<span style="font:700 11.5px system-ui,sans-serif;color:#E5DEC9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + t.label + '</span>' +
            '</div>' +
            '<div style="flex-shrink:0;display:flex;align-items:center;gap:6px;">' +
              '<button type="button" data-rad-mv="' + idx + ':-1" style="width:30px;height:30px;background:#0D0D0D;border:1px solid #2A2A2A;color:#C5A869;border-radius:6px;font:900 10px sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">\u25B2</button>' +
              '<button type="button" data-rad-mv="' + idx + ':1" style="width:30px;height:30px;background:#0D0D0D;border:1px solid #2A2A2A;color:#C5A869;border-radius:6px;font:900 10px sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;">\u25BC</button>' +
              '<select data-radial-page-sel="' + t.id + '" style="width:96px;height:30px;background:#0D0D0D;color:#C5A869;border:1px solid #C5A869;border-radius:6px;padding:2px 6px;font:700 10.5px system-ui,sans-serif;">' +
                '<option value="p1"' + (curP === "p1" ? " selected" : "") + '>Menu 1</option>' +
                '<option value="p2"' + (curP === "p2" ? " selected" : "") + '>Menu 2</option>' +
                '<option value="p3"' + (curP === "p3" ? " selected" : "") + '>Menu 3</option>' +
              '</select>' +
            '</div>' +
          '</div>';
        }).join("");

        favList.querySelectorAll("[data-rad-mv]").forEach(function (mb) {
          mb.onclick = function () {
            const parts = (mb.getAttribute("data-rad-mv") || "").split(":");
            const i = parseInt(parts[0], 10);
            const d = parseInt(parts[1], 10);
            const ni = i + d;
            if (ni < 0 || ni >= orderedIds.length) return;
            const tmp = orderedIds[i];
            orderedIds[i] = orderedIds[ni];
            orderedIds[ni] = tmp;
            renderOrgList();
          };
        });
        favList.querySelectorAll("[data-radial-page-sel]").forEach(function (sel) {
          sel.onchange = function () {
            pageMap[sel.getAttribute("data-radial-page-sel")] = sel.value || "p3";
            renderOrgList();
          };
        });
      }

      renderOrgList();

      if (saveBtn) {
        saveBtn.onclick = function () {
          const next = { p1: [], p2: [], p3: [] };
          orderedIds.forEach(function (tid) {
            const pg = pageMap[tid] || "p3";
            if (pg === "p1" && next.p1.length < 7) next.p1.push(tid);
            else if (pg === "p2" && next.p2.length < 7) next.p2.push(tid);
            else next.p3.push(tid);
          });
          radialPages = next;
          saveRadialPages(radialPages);
          try {
            const lpSel = document.getElementById("azCfgLongPressActionSel");
            const rcSel = document.getElementById("azCfgRightClickActionSel");
            if (lpSel && typeof localStorage !== "undefined") {
              const v = lpSel.value || "radial";
              localStorage.setItem("az_map_hold_action", v);
              localStorage.setItem("az_map_longpress_action_v1", v);
            }
            if (rcSel && typeof localStorage !== "undefined") localStorage.setItem("az_map_rightclick_action_v1", rcSel.value || "sv360");
          } catch (_) {}
          currentRadialPage = 0;
          cfgModal.classList.remove("is-open");
          const wheelNow = document.getElementById("azRadialWheel");
          if (wheelNow && wheelNow.classList.contains("is-open")) renderPaginatedRadialWheel();
          showToast("Menu radial salvo.");
        };
      }
      cfgModal.classList.add("is-open");
    }

    let _renderingWheel = false;
    function renderPaginatedRadialWheel() {
      const wheel = document.getElementById("azRadialWheel");
      if (!wheel || !wheel.classList.contains("is-open")) return;
      if (tac.wheelMode !== "new_press") {
        // Garante botao 360 e substitui qualquer P. FUTURO residual em existing_pin
        wheel.querySelectorAll("button, span").forEach(function (el) {
          if (el.textContent && /P\.\s*FUTU|PONTO\s+FUTURO/i.test(el.textContent)) {
            el.textContent = "DESTINO";
          }
        });
        if (!wheel.querySelector("[data-rad-360]") && tac.activePin) {
          const b360 = document.createElement("button");
          b360.type = "button";
          b360.setAttribute("data-rad-360", "1");
          b360.style.cssText = "position:absolute;left:50%;bottom:-34px;transform:translateX(-50%);background:#0D0D0D;border:1.5px solid #C5A869;color:#C5A869;border-radius:999px;padding:4px 12px;font:900 10px system-ui,sans-serif;cursor:pointer;white-space:nowrap;";
          b360.textContent = "360\u00B0";
          b360.onclick = function (ev) {
            ev.stopPropagation();
            wheel.classList.remove("is-open");
            if (typeof window.azOpenStreetView360 === "function") {
              window.azOpenStreetView360(tac.activePin.lat, tac.activePin.lng);
            }
          };
          wheel.appendChild(b360);
        }
        return;
      }

      _renderingWheel = true;
      try {
        const chunks = getRadialChunks();
        if (currentRadialPage >= chunks.length) currentRadialPage = 0;
        const pageIds = chunks[currentRadialPage] || [];
        const totalPages = Math.max(1, chunks.length);
        const radius = 94;
        const sectorLinesSvg = Array.from({ length: 7 }, function (_, idx) {
          const a = (-Math.PI / 2) + ((idx - 0.5) * (Math.PI * 2)) / 7;
          const x1 = (143 + Math.cos(a) * 46).toFixed(2);
          const y1 = (143 + Math.sin(a) * 46).toFixed(2);
          const x2 = (143 + Math.cos(a) * 142).toFixed(2);
          const y2 = (143 + Math.sin(a) * 142).toFixed(2);
          return '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2 + '" stroke="rgba(197,168,105,0.34)" stroke-width="1"/>';
        }).join("");

        const slotsHtml = pageIds.map(function (tid, idx) {
          const def = RADIAL_TOOLS.find(function (x) { return x.id === tid; });
          if (!def) return "";
          const angle = (-Math.PI / 2) + (idx * (Math.PI * 2)) / 7;
          const x = Math.round(Math.cos(angle) * radius);
          const y = Math.round(Math.sin(angle) * radius);
          return '<button type="button" data-az-rad-tool="' + def.id + '" title="' + def.label + '" style="position:absolute;left:50%;top:50%;transform:translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px));width:68px;height:48px;background:transparent;border:none;color:#E5DEC9;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0;cursor:pointer;z-index:3;">' +
            '<span style="width:20px;height:20px;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;">' + def.svg.replace("<svg ", '<svg width="19" height="19" fill="none" stroke="#C5A869" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ') + '</span>' +
            '<span style="font:700 10px/1.1 monospace;color:#E5DEC9;max-width:66px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + def.label + '</span>' +
          '</button>';
        }).join("");

        if (wheel.parentElement && wheel.parentElement !== document.body) {
          wheel.parentElement.style.overflow = "visible";
        }
        wheel.style.width = "286px";
        wheel.style.height = "286px";
        wheel.style.background = "transparent";
        wheel.style.border = "none";
        wheel.style.boxShadow = "none";
        wheel.style.overflow = "visible";

        wheel.innerHTML =
          '<div id="azRadialDisc" style="position:relative;width:286px;height:286px;border-radius:50%;background:#0E0E0E;border:1.5px solid rgba(197,168,105,0.65);overflow:visible;box-shadow:0 14px 36px rgba(0,0,0,0.9);">' +
            '<svg width="286" height="286" viewBox="0 0 286 286" style="position:absolute;inset:0;pointer-events:none;">' + sectorLinesSvg + '</svg>' +
            slotsHtml +
            '<button type="button" id="azRadialCenterConfigBtn" style="position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:92px;height:92px;border-radius:50%;background:#141414;border:1px solid rgba(197,168,105,0.5);color:#C5A869;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;padding:0;cursor:pointer;z-index:5;box-shadow:0 4px 18px rgba(0,0,0,0.9);">' +
              '<svg width="92" height="92" viewBox="0 0 92 92" style="position:absolute;inset:0;pointer-events:none;"><path d="M 2.5 46 A 43.5 43.5 0 0 1 53.5 3.1" fill="none" stroke="#C5A869" stroke-width="3.5" stroke-linecap="round"/></svg>' +
              '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>' +
              '<span style="font:900 10px monospace;color:#C5A869;letter-spacing:0.6px;">CONFIG</span>' +
            '</button>' +
          '</div>' +
          '<div id="azRadialPagerBar" style="position:absolute;top:calc(100% + 10px);left:50%;transform:translateX(-50%);z-index:30;display:inline-flex;align-items:center;gap:10px;background:#0D0D0D;border:1px solid rgba(197,168,105,0.55);border-radius:999px;padding:4px 12px;box-shadow:0 4px 14px rgba(0,0,0,0.85);white-space:nowrap;">' +
            '<button type="button" id="azRadialPrevPageBtn" style="background:none;border:none;color:#C5A869;font:900 13px sans-serif;cursor:pointer;padding:0 4px;">&lt;</button>' +
            '<span style="font:800 10px monospace;color:#E5DEC9;">' + (currentRadialPage + 1) + ' / ' + totalPages + '</span>' +
            '<button type="button" id="azRadialNextPageBtn" style="background:none;border:none;color:#C5A869;font:900 13px sans-serif;cursor:pointer;padding:0 4px;">&gt;</button>' +
          '</div>';

        wheel.querySelectorAll("[data-az-rad-tool]").forEach(function (b) {
          b.addEventListener("click", function (ev) {
            ev.stopPropagation();
            executeRadialTool(b.getAttribute("data-az-rad-tool"));
          });
        });
        const cfgBtn = document.getElementById("azRadialCenterConfigBtn");
        if (cfgBtn) {
          cfgBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            wheel.classList.remove("is-open");
            openRadialPageOrganizerModal();
          });
        }
        const prevBtn = document.getElementById("azRadialPrevPageBtn");
        const nextBtn = document.getElementById("azRadialNextPageBtn");
        if (prevBtn) {
          prevBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            currentRadialPage = (currentRadialPage - 1 + totalPages) % totalPages;
            renderPaginatedRadialWheel();
          });
        }
        if (nextBtn) {
          nextBtn.addEventListener("click", function (ev) {
            ev.stopPropagation();
            currentRadialPage = (currentRadialPage + 1) % totalPages;
            renderPaginatedRadialWheel();
          });
        }
      } finally {
        _renderingWheel = false;
      }
    }

    const wheelEl = document.getElementById("azRadialWheel");
    if (wheelEl && typeof MutationObserver !== "undefined") {
      const obs = new MutationObserver(function () {
        if (!_renderingWheel && wheelEl.classList.contains("is-open")) {
          if (tac.wheelMode === "new_press" && !window._azRadialHoldAuthorized) {
            wheelEl.classList.remove("is-open");
            return;
          }
          renderPaginatedRadialWheel();
        }
      });
      obs.observe(wheelEl, { attributes: true, attributeFilter: ["class"] });
    }

    window.azOpenRadialAtScreen = function (clientX, clientY, lat, lng, opts) {
      const w = document.getElementById("azRadialWheel");
      if (!w) return;
      tac.wheelMode = "new_press";
      tac.pendingCoords = { lat: lat, lng: lng };
      tac.activePin = null;
      const vw = window.innerWidth || 360;
      const vh = window.innerHeight || 640;
      const cx = Math.max(155, Math.min(vw - 155, Number(clientX) || vw / 2));
      const cy = Math.max(155, Math.min(vh - 185, Number(clientY) || vh / 2));
      w.style.position = "fixed";
      w.style.left = Math.round(cx - 143) + "px";
      w.style.top = Math.round(cy - 143) + "px";
      w.style.zIndex = "100080";
      window._azRadialHoldAuthorized = true;
      w.classList.add("is-open");
      renderPaginatedRadialWheel();
      if (opts && opts.startDrag && window.AzRadialGesture) {
        window.AzRadialGesture.startDrag(lat, lng);
      }
      setTimeout(function () { window._azRadialHoldAuthorized = false; }, 120);
    };

    const OUTER_PIN_TYPES = [
      { id: "pin", label: "PIN", svg: '<svg viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>' },
      { id: "olheiro", label: "OLHEIRO", svg: '<svg viewBox="0 0 24 24"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>' },
      { id: "biqueira", label: "BIQUEIRA", svg: '<svg viewBox="0 0 24 24"><rect x="2" y="13" width="16" height="4" rx="1"/><line x1="6" y1="13" x2="6" y2="17"/><path d="M20 13v4"/><path d="M19 10c0-1.5 1.5-1.5 1.5-3"/></svg>' },
      { id: "cracolandia", label: "CRACOL\u00C2NDIA", svg: '<svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><polyline points="3.3 8 12 13 20.7 8"/><line x1="12" y1="13" x2="12" y2="21"/></svg>' },
      { id: "destino", label: "DESTINO", svg: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/></svg>' },
      { id: "prio", label: "PRIO", svg: '<svg viewBox="0 0 24 24"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/></svg>' },
      { id: "bandeira", label: "BANDEIRA", svg: '<svg viewBox="0 0 24 24"><path d="M4 21V4"/><path d="M4 4h11l-1.5 4L15 12H4"/></svg>' }
    ];

    let _dragState = { active: false, lat: null, lng: null, outerOpen: false, selectedPinType: null, selectedSliceId: null, centerVisits: 0, inCenter: true, leftCenterOnce: false, cancelled: false };

    function getActiveOpColorForPin() {
      if (window.AzOperatorAccountIdentity && typeof window.AzOperatorAccountIdentity.getActiveOperatorColor === "function") {
        return window.AzOperatorAccountIdentity.getActiveOperatorColor();
      }
      try {
        if (typeof localStorage !== "undefined") {
          const c = localStorage.getItem("az_op_active_color") || localStorage.getItem("az_tac_marker_color_v1");
          if (c && /^#[0-9a-f]{6}$/i.test(c.trim())) return c.trim().toUpperCase();
        }
      } catch (_) {}
      return (typeof Az.getColorHex === "function" ? Az.getColorHex(tac.myColorId) : null) || "#C5A869";
    }

    function showOuterPinRing() {
      const disc = document.getElementById("azRadialDisc");
      if (!disc || document.getElementById("azRadialOuterPinRing")) return;
      _dragState.outerOpen = true;
      const ring = document.createElement("div");
      ring.id = "azRadialOuterPinRing";
      ring.style.cssText = "position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:410px;height:410px;border-radius:50%;border:1.5px solid rgba(197,168,105,0.65);background:radial-gradient(circle, transparent 142px, rgba(13,13,13,0.92) 144px);pointer-events:none;z-index:2;";
      const rOut = 174;
      ring.innerHTML = OUTER_PIN_TYPES.map(function (pt, idx) {
        const ang = (-Math.PI / 2) + (idx * (Math.PI * 2)) / OUTER_PIN_TYPES.length;
        const x = Math.round(Math.cos(ang) * rOut);
        const y = Math.round(Math.sin(ang) * rOut);
        return '<div data-outer-pin="' + pt.id + '" style="position:absolute;left:50%;top:50%;transform:translate(calc(-50% + ' + x + 'px), calc(-50% + ' + y + 'px));width:66px;height:48px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;color:#E5DEC9;">' +
          '<span style="width:18px;height:18px;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;">' + pt.svg.replace("<svg ", '<svg width="17" height="17" fill="none" stroke="#C5A869" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" ') + '</span>' +
          '<span style="font:700 9px/1 monospace;color:#E5DEC9;white-space:nowrap;">' + pt.label + '</span>' +
        '</div>';
      }).join("");
      disc.appendChild(ring);
    }

    function hideOuterPinRing() {
      _dragState.outerOpen = false;
      _dragState.selectedPinType = null;
      const ring = document.getElementById("azRadialOuterPinRing");
      if (ring) ring.remove();
    }

    function placePinImmediate(pinTypeId, lat, lng) {
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
      const col = getActiveOpColorForPin();
      if (pinTypeId === "olheiro" || pinTypeId === "biqueira" || pinTypeId === "cracolandia") {
        const lbl = pinTypeId === "olheiro" ? "Olheiro" : (pinTypeId === "biqueira" ? "Biqueira" : "Cracol\u00E2ndia");
        if (window.AzPinsManager && typeof window.AzPinsManager.addStructuredPin === "function") {
          window.AzPinsManager.addStructuredPin(lbl, lat, lng, { color: col });
        }
        return;
      }
      if (pinTypeId === "destino") {
        if (typeof window.azimuteRequestRoute === "function") {
          window.azimuteRequestRoute(lat, lng, lat.toFixed(5) + ", " + lng.toFixed(5), { autoStart: false });
        }
        return;
      }
      if (pinTypeId === "prio" && typeof Az.upsertTacticalPin === "function") {
        Az.upsertTacticalPin({ id: "gpe_" + Date.now(), type: "gpe", label: "[PRIO] PRIORIDADE", rawTitle: "PRIORIDADE", colorHex: col, lng: lng, lat: lat }, false);
        return;
      }
      if (pinTypeId === "bandeira" && typeof Az.upsertTacticalPin === "function") {
        Az.upsertTacticalPin({ id: "flag_" + Date.now(), type: "flag", label: "BANDEIRA", rawTitle: "BANDEIRA", iconId: "bandeira", colorHex: col, lng: lng, lat: lat }, false);
        return;
      }
      if (typeof Az.upsertTacticalPin === "function") {
        Az.upsertTacticalPin({ id: "pin_" + Date.now(), type: "custom", label: "PIN", rawTitle: "PIN", iconId: "padrao", colorHex: col, lng: lng, lat: lat }, false);
      }
    }

    window.AzRadialGesture = {
      startDrag: function (lat, lng) {
        _dragState = { active: true, lat: lat, lng: lng, outerOpen: false, selectedPinType: null, selectedSliceId: null, centerVisits: 0, inCenter: true, leftCenterOnce: false, cancelled: false };
      },
      updatePointer: function (clientX, clientY) {
        if (!_dragState.active) return;
        const disc = document.getElementById("azRadialDisc");
        if (!disc) return;
        const rect = disc.getBoundingClientRect();
        const cx = rect.left + rect.width / 2;
        const cy = rect.top + rect.height / 2;
        const dx = clientX - cx;
        const dy = clientY - cy;
        const dist = Math.hypot(dx, dy);

        if (dist <= 46) {
          if (!_dragState.inCenter && _dragState.leftCenterOnce) {
            _dragState.centerVisits++;
            _dragState.cancelled = true;
            hideOuterPinRing();
            _dragState.selectedSliceId = null;
          }
          _dragState.inCenter = true;
          const cfgBtn = document.getElementById("azRadialCenterConfigBtn");
          if (cfgBtn && _dragState.cancelled) cfgBtn.style.borderColor = "#EF4444";
          return;
        }

        _dragState.inCenter = false;
        _dragState.leftCenterOnce = true;
        if (_dragState.centerVisits >= 2) {
          _dragState.cancelled = true;
          return;
        }
        _dragState.cancelled = false;
        const cfgBtn = document.getElementById("azRadialCenterConfigBtn");
        if (cfgBtn) cfgBtn.style.borderColor = "rgba(197,168,105,0.5)";

        const ang = Math.atan2(dy, dx);
        const normAng = function (a) { while (a <= -Math.PI) a += Math.PI * 2; while (a > Math.PI) a -= Math.PI * 2; return a; };

        if (dist <= 145) {
          const chunks = getRadialChunks();
          const pageIds = chunks[currentRadialPage] || [];
          let bestIdx = 0, bestDiff = Infinity;
          for (let i = 0; i < Math.min(7, pageIds.length); i++) {
            const slotA = (-Math.PI / 2) + (i * (Math.PI * 2)) / 7;
            const d = Math.abs(normAng(ang - slotA));
            if (d < bestDiff) { bestDiff = d; bestIdx = i; }
          }
          const selId = pageIds[bestIdx] || null;
          _dragState.selectedSliceId = selId;
          _dragState.selectedPinType = null;
          disc.querySelectorAll("[data-az-rad-tool]").forEach(function (b) {
            b.style.background = b.getAttribute("data-az-rad-tool") === selId ? "rgba(197,168,105,0.22)" : "transparent";
            b.style.borderRadius = "10px";
          });
          if (selId === "new_pin") showOuterPinRing();
        } else if (_dragState.outerOpen) {
          let bestIdx = 0, bestDiff = Infinity;
          for (let i = 0; i < OUTER_PIN_TYPES.length; i++) {
            const slotA = (-Math.PI / 2) + (i * (Math.PI * 2)) / OUTER_PIN_TYPES.length;
            const d = Math.abs(normAng(ang - slotA));
            if (d < bestDiff) { bestDiff = d; bestIdx = i; }
          }
          const ptId = OUTER_PIN_TYPES[bestIdx].id;
          _dragState.selectedPinType = ptId;
          const ring = document.getElementById("azRadialOuterPinRing");
          if (ring) {
            ring.querySelectorAll("[data-outer-pin]").forEach(function (el) {
              const on = el.getAttribute("data-outer-pin") === ptId;
              el.style.background = on ? "#1E1A12" : "transparent";
              el.style.border = on ? "1.5px solid #C5A869" : "none";
            });
          }
        }
      },
      endPointer: function () {
        if (!_dragState.active) return false;
        const st = Object.assign({}, _dragState);
        _dragState.active = false;
        hideOuterPinRing();
        const wheel = document.getElementById("azRadialWheel");
        if (wheel) wheel.classList.remove("is-open");
        if (st.cancelled || st.centerVisits >= 2 || st.inCenter) return true;
        if (st.outerOpen && st.selectedPinType) {
          placePinImmediate(st.selectedPinType, st.lat, st.lng);
        } else if (st.selectedSliceId) {
          executeRadialTool(st.selectedSliceId);
        }
        return true;
      }
    };
  })();
