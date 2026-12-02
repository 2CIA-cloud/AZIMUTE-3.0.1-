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
      { id: "box_draw", name: "Desenho & Terreno", collapsed: false, items: ["draw_free", "eraser_tool", "text_tool", "geom_tool", "circle_tool", "trace_escada", "trace_beco", "trace_cerca", "trace_barricada", "planta_tool"] },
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
        mainOrder: defaultOrder.slice(),
        hiddenIds: [],
        folders: [],
        hiddenCollapsed: true
      };
    }

    function buildGroupedByTypeLayout(preserveHiddenIds) {
      const hiddenSet = new Set(Array.isArray(preserveHiddenIds) ? preserveHiddenIds.filter(function (id) { return Boolean(tileByAct[id]); }) : []);
      const used = new Set(hiddenSet);
      const folders = DEFAULT_BOX_DEFS.map(function (b) {
        const valid = b.items.filter(function (id) {
          if (tileByAct[id] && !used.has(id)) { used.add(id); return true; }
          return false;
        });
        return { id: b.id, name: b.name, collapsed: Boolean(b.collapsed), items: valid };
      });
      const leftovers = [];
      defaultOrder.forEach(function (id) {
        if (!used.has(id)) { used.add(id); leftovers.push(id); }
      });
      if (leftovers.length > 0 && folders.length > 0) {
        folders[folders.length - 1].items = folders[folders.length - 1].items.concat(leftovers);
      }
      return {
        mainOrder: [],
        hiddenIds: Array.from(hiddenSet),
        folders: folders,
        hiddenCollapsed: true
      };
    }

    function loadDockLayout() {
      const base = buildDefaultGridLayout();
      try {
        const raw = JSON.parse(localStorage.getItem(DOCK_STORAGE_KEY) || "null");
        if (!raw || typeof raw !== "object") return base;
        const used = new Set();
        const cleanMain = (Array.isArray(raw.mainOrder) ? raw.mainOrder : []).filter(function (id) {
          if (tileByAct[id] && !used.has(id)) { used.add(id); return true; }
          return false;
        });
        const cleanFolders = (Array.isArray(raw.folders) ? raw.folders : []).map(function (fld, fIdx) {
          const items = (Array.isArray(fld.items) ? fld.items : []).filter(function (id) {
            if (tileByAct[id] && !used.has(id)) { used.add(id); return true; }
            return false;
          });
          return {
            id: fld.id || ("box_" + Date.now() + "_" + fIdx),
            name: (String(fld.name || "Pasta").trim() || "Pasta").slice(0, 22),
            collapsed: Boolean(fld.collapsed),
            items: items
          };
        });
        const cleanHidden = (Array.isArray(raw.hiddenIds) ? raw.hiddenIds : []).filter(function (id) {
          if (tileByAct[id] && !used.has(id)) { used.add(id); return true; }
          return false;
        });
        // Auto-anexa novas ferramentas futuras sem perder nenhuma
        defaultOrder.forEach(function (id) {
          if (!used.has(id)) {
            used.add(id);
            if (cleanMain.length === 0 && cleanFolders.length > 0) cleanFolders[cleanFolders.length - 1].items.push(id);
            else cleanMain.push(id);
          }
        });
        return {
          mainOrder: cleanMain,
          hiddenIds: cleanHidden,
          folders: cleanFolders,
          hiddenCollapsed: raw.hiddenCollapsed !== false
        };
      } catch (_) {
        return base;
      }
    }

    let layout = loadDockLayout();
    let folderFormMode = null;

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
      const isOrg = Boolean(tac.dockOrganizeMode);
      dockEl.classList.toggle("is-organizing", isOrg);
      const eyeTopBtn = document.getElementById("azDockOrganizeEyeBtn");
      if (eyeTopBtn) eyeTopBtn.classList.toggle("is-active", isOrg);

      // 1. Grade principal 3x3 (como tela inicial ou área livre do menu)
      mainGrid.innerHTML = "";
      mainGrid.setAttribute("data-org-folder", "main");
      if (layout.mainOrder.length === 0 && !isOrg) {
        mainGrid.style.display = "none";
      } else {
        mainGrid.style.display = "grid";
        mainGrid.className = isOrg ? "az-org-grid" : "az-atak-grid-3x3";
        if (layout.mainOrder.length === 0 && isOrg) {
          mainGrid.innerHTML = '<div style="grid-column:1/-1;font-size:8.5px;color:#9E9A8F;text-align:center;padding:8px;border:1px dashed #2E2D24;border-radius:8px;">Grade 3×3 principal — arraste ou mova ferramentas para cá</div>';
        } else {
          layout.mainOrder.forEach(function (act) {
            const btn = tileByAct[act];
            if (!btn) return;
            if (isOrg) {
              const card = buildOrganizeCard(act, layout.mainOrder, "main");
              if (card) mainGrid.appendChild(card);
            } else {
              mainGrid.appendChild(btn);
            }
          });
        }
      }

      // 2. Pastas / Caixas neutras estilo tela do celular (sem cores)
      foldersWrap.innerHTML = "";
      layout.folders.forEach(function (fld, fIdx) {
        const box = document.createElement("div");
        box.className = "az-dock-folder";
        box.setAttribute("data-org-folder", fld.id);

        const head = document.createElement("div");
        head.className = "az-dock-folder-head";
        const title = document.createElement("div");
        title.className = "az-dock-folder-title";
        title.innerHTML = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg><span>${fld.name.replace(/</g, "&lt;")} (${fld.items.length})</span>`;
        head.appendChild(title);

        if (isOrg) {
          const btns = document.createElement("div");
          btns.style.display = "flex";
          btns.style.gap = "3px";

          const upB = document.createElement("button");
          upB.type = "button"; upB.className = "az-org-mini-btn"; upB.textContent = "▲";
          upB.title = "Subir pasta";
          upB.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (fIdx > 0) {
              const t = layout.folders[fIdx]; layout.folders[fIdx] = layout.folders[fIdx - 1]; layout.folders[fIdx - 1] = t;
              saveDockLayout(); renderDockLayout();
            }
          });

          const dnB = document.createElement("button");
          dnB.type = "button"; dnB.className = "az-org-mini-btn"; dnB.textContent = "▼";
          dnB.title = "Descer pasta";
          dnB.addEventListener("click", function (ev) {
            ev.stopPropagation();
            if (fIdx < layout.folders.length - 1) {
              const t = layout.folders[fIdx]; layout.folders[fIdx] = layout.folders[fIdx + 1]; layout.folders[fIdx + 1] = t;
              saveDockLayout(); renderDockLayout();
            }
          });

          const renB = document.createElement("button");
          renB.type = "button"; renB.className = "az-org-mini-btn";
          renB.title = "Renomear pasta";
          renB.innerHTML = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';
          renB.addEventListener("click", function (ev) {
            ev.stopPropagation();
            openFolderInlineForm({ kind: "rename", folderId: fld.id }, fld.name);
          });

          const delB = document.createElement("button");
          delB.type = "button"; delB.className = "az-org-mini-btn is-danger"; delB.textContent = "✕";
          delB.title = "Excluir pasta (devolve ferramentas)";
          delB.addEventListener("click", function (ev) {
            ev.stopPropagation();
            fld.items.forEach(function (act) {
              if (!layout.mainOrder.includes(act)) layout.mainOrder.push(act);
            });
            layout.folders = layout.folders.filter(function (x) { return x.id !== fld.id; });
            saveDockLayout();
            renderDockLayout();
            showToast(`Pasta "${fld.name}" removida; ferramentas devolvidas à grade.`);
          });

          btns.appendChild(upB);
          btns.appendChild(dnB);
          btns.appendChild(renB);
          btns.appendChild(delB);
          head.appendChild(btns);
        } else {
          const chev = document.createElement("span");
          chev.style.fontSize = "9px";
          chev.style.fontWeight = "900";
          chev.style.color = "#9E9A8F";
          chev.textContent = fld.collapsed ? "▸" : "▾";
          head.appendChild(chev);
        }

        head.addEventListener("click", function () {
          fld.collapsed = !fld.collapsed;
          saveDockLayout();
          renderDockLayout();
        });
        box.appendChild(head);

        if (!fld.collapsed || isOrg) {
          const fGrid = document.createElement("div");
          fGrid.className = isOrg ? "az-org-grid" : "az-atak-grid-3x3";
          if (fld.items.length === 0) {
            fGrid.innerHTML = '<div style="grid-column:1/-1;font-size:8.5px;color:#9E9A8F;text-align:center;padding:6px;">Pasta vazia — arraste ou mova ícones para cá</div>';
          } else {
            fld.items.forEach(function (act) {
              const btn = tileByAct[act];
              if (!btn) return;
              if (isOrg) {
                const card = buildOrganizeCard(act, fld.items, fld.id);
                if (card) fGrid.appendChild(card);
              } else {
                fGrid.appendChild(btn);
              }
            });
          }
          box.appendChild(fGrid);
        }
        foldersWrap.appendChild(box);
      });

      // 3. Gaveta Ocultas (Arquivadas)
      hiddenDrawer.innerHTML = "";
      if (layout.hiddenIds.length === 0 && !isOrg) {
        hiddenDrawer.style.display = "none";
      } else {
        hiddenDrawer.style.display = "flex";
        const hHead = document.createElement("div");
        hHead.className = "az-dock-hidden-head";
        hHead.innerHTML = `<span style="display:inline-flex;align-items:center;gap:5px;"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><line x1="1" y1="1" x2="23" y2="23"/></svg>Ocultas (${layout.hiddenIds.length})</span><span>${(isOrg || !layout.hiddenCollapsed) ? "▾" : "▸"}</span>`;
        hHead.addEventListener("click", function () {
          layout.hiddenCollapsed = !layout.hiddenCollapsed;
          saveDockLayout();
          renderDockLayout();
        });
        hiddenDrawer.appendChild(hHead);

        if (isOrg || !layout.hiddenCollapsed) {
          const hGrid = document.createElement("div");
          hGrid.className = isOrg ? "az-org-grid" : "az-atak-grid-3x3";
          if (layout.hiddenIds.length === 0) {
            hGrid.innerHTML = '<div style="grid-column:1/-1;font-size:8.5px;color:#9E9A8F;text-align:center;padding:5px;">Nenhuma ferramenta arquivada.</div>';
          } else {
            layout.hiddenIds.forEach(function (act) {
              const btn = tileByAct[act];
              if (!btn) return;
              if (isOrg) {
                const card = buildOrganizeCard(act, layout.hiddenIds, "hidden");
                if (card) hGrid.appendChild(card);
              } else {
                const itemWrap = document.createElement("div");
                itemWrap.className = "az-dock-hidden-item";
                itemWrap.appendChild(btn);
                const unhideBtn = document.createElement("button");
                unhideBtn.type = "button";
                unhideBtn.className = "az-org-mini-btn";
                unhideBtn.style.width = "100%";
                unhideBtn.style.fontSize = "7.5px";
                unhideBtn.textContent = "Restaurar";
                unhideBtn.addEventListener("click", function (ev) {
                  ev.stopPropagation();
                  const restoreLoc = (layout.mainOrder.length > 0 || !layout.folders || layout.folders.length === 0) ? "main" : layout.folders[0].id;
                  moveActToContainer(act, restoreLoc, null);
                });
                itemWrap.appendChild(unhideBtn);
                hGrid.appendChild(itemWrap);
              }
            });
          }
          hiddenDrawer.appendChild(hGrid);
        }
      }
      syncHamburgerAndDockToolsUi();
    }

    function openFolderInlineForm(mode, prefill) {
      folderFormMode = mode;
      const row = document.getElementById("azDockFolderFormRow");
      const inp = document.getElementById("azDockFolderNameInput");
      if (row) row.style.display = "flex";
      if (inp) {
        inp.value = prefill || "";
        inp.focus();
      }
    }

    function closeFolderInlineForm() {
      folderFormMode = null;
      const row = document.getElementById("azDockFolderFormRow");
      if (row) row.style.display = "none";
    }

    onClick("azDockOrganizeEyeBtn", function () {
      tac.dockOrganizeMode = !tac.dockOrganizeMode;
      closeFolderInlineForm();
      renderDockLayout();
    });
    onClick("azDockDoneOrgBtn", function () {
      tac.dockOrganizeMode = false;
      closeFolderInlineForm();
      renderDockLayout();
    });
    onClick("azDockNewFolderBtn", function () {
      openFolderInlineForm({ kind: "new" }, "");
    });
    onClick("azDockFolderCancelBtn", closeFolderInlineForm);
    onClick("azDockFolderConfirmBtn", function () {
      const inp = document.getElementById("azDockFolderNameInput");
      const nm = (inp && inp.value || "").trim().slice(0, 22);
      if (!nm) { showToast("Digite um nome para a pasta."); return; }
      if (folderFormMode && folderFormMode.kind === "rename") {
        const fld = layout.folders.find(function (f) { return f.id === folderFormMode.folderId; });
        if (fld) fld.name = nm;
      } else {
        layout.folders.push({ id: "box_" + Date.now(), name: nm, collapsed: false, items: [] });
      }
      saveDockLayout();
      closeFolderInlineForm();
      renderDockLayout();
    });
    onClick("azDockGroupByTypeBtn", function () {
      layout = buildGroupedByTypeLayout(layout.hiddenIds);
      saveDockLayout();
      closeFolderInlineForm();
      renderDockLayout();
      showToast("Ferramentas agrupadas em pastas neutras por tipo.");
    });
    onClick("azDockResetLayoutBtn", function () {
      layout = buildDefaultGridLayout();
      saveDockLayout();
      closeFolderInlineForm();
      renderDockLayout();
      showToast("Menu restaurado para grade 3×3.");
    });

    renderDockLayout();
  })();
