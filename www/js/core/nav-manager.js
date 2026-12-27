/* ==========================================================================
   AZIMUTE — www/js/core/nav-manager.js
   Gerenciador centralizado de navegacao (7 Abas Restauradas + Subpastas),
   modais, botao unico < VOLTAR (topo esquerdo) e backButton Android.
   Regra Zero: abrir uma tela ou modal fecha os anteriores sem duplicar listeners.
   ========================================================================== */
(function (global) {
  "use strict";

  if (global.AzNav && global.AzNav.__initialized) return;

  const CORRIDORS = ["home", "regioes", "gps", "saude", "nexo", "atalhos", "configuracoes"];
  const CORRIDOR_OF_VIEW = {
    home: "home",
    gps: "gps",
    regioes: "regioes",
    unidades: "regioes",
    estadios: "regioes",
    rpm1: "regioes",
    rpm2: "regioes",
    rpm3: "regioes",
    especializadas: "regioes",
    skeleton: "regioes",
    "18bpm": "regioes",
    "34bpm": "regioes",
    "5bpm": "regioes",
    "1bpm": "regioes",
    "16bpm": "regioes",
    "41bpm": "regioes",
    "49bpm": "regioes",
    nexo: "nexo",
    nomad: "nexo",
    atalhos: "atalhos",
    alvos: "atalhos",
    rpas: "atalhos",
    saude: "saude",
    configuracoes: "configuracoes",
    rede: "rede"
  };

  const SUBFOLDER_VIEWS = new Set([
    "estadios", "rpm1", "rpm2", "rpm3", "especializadas", "skeleton",
    "18bpm", "34bpm", "5bpm", "1bpm", "16bpm", "41bpm", "49bpm", "rpas", "alvos"
  ]);

  const modalRegistry = new Map();
  const modalStack = [];
  const subpageStack = [];
  const viewHistoryStack = [];
  let activeView = "home";
  let backBound = false;
  let customShowView = null;

  function normalizeViewId(viewId) {
    const raw = String(viewId || "home").trim();
    if (raw === "unidades") return "regioes";
    if (raw === "nomad") return "nexo";
    return raw || "home";
  }

  function getCorridorForView(viewId) {
    const v = normalizeViewId(viewId);
    return CORRIDOR_OF_VIEW[v] || "home";
  }

  function isSubfolderView(viewId) {
    return SUBFOLDER_VIEWS.has(normalizeViewId(viewId)) || subpageStack.length > 0;
  }

  function registerModal(id, handler) {
    if (!id || typeof handler !== "object") return;
    modalRegistry.set(id, handler);
  }

  function notifyModalOpened(id) {
    if (!id) return;
    closeAllModals(id);
    closeMapDrawers();
    const idx = modalStack.indexOf(id);
    if (idx !== -1) modalStack.splice(idx, 1);
    modalStack.push(id);
  }

  function notifyModalClosed(id) {
    const idx = modalStack.indexOf(id);
    if (idx !== -1) modalStack.splice(idx, 1);
  }

  function closeMapDrawers() {
    if (typeof document === "undefined") return;
    try {
      if (global.AzTac && global.AzTac._hooks && typeof global.AzTac._hooks.closeDock === "function") {
        global.AzTac._hooks.closeDock();
      } else {
        const dock = document.getElementById("azAtakRightDock");
        if (dock) dock.classList.remove("is-open");
        const ham = document.getElementById("azAtakHamburgerBtn");
        if (ham) ham.classList.remove("is-active");
      }
      const geoBody = document.getElementById("azGeoDrawerBody");
      const geoArrow = document.getElementById("azGeoDrawerArrow");
      if (geoBody && geoBody.classList.contains("is-open")) {
        geoBody.classList.remove("is-open");
        if (geoArrow) geoArrow.style.transform = "rotate(0deg)";
      }
      const undoBar = document.getElementById("azFloatingUndoRedoBar");
      if (undoBar) undoBar.classList.remove("is-open");
      const searchDrop = document.getElementById("globalSearchDropdown");
      if (searchDrop) searchDrop.classList.add("hidden");
    } catch (_) {}
  }

  function closeAllModals(exceptId) {
    const ids = Array.from(modalRegistry.keys());
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i];
      if (exceptId && id === exceptId) continue;
      const entry = modalRegistry.get(id);
      if (entry && typeof entry.close === "function") {
        try {
          if (typeof entry.isOpen !== "function" || entry.isOpen()) {
            entry.close();
          }
        } catch (_) {}
      }
      notifyModalClosed(id);
    }
    if (typeof document === "undefined") return;
    document.querySelectorAll(".is-open[role='dialog'], .az-comms-modal.is-open").forEach(function (el) {
      if (exceptId && el.id === exceptId) return;
      el.classList.remove("is-open");
    });
    document.querySelectorAll("dialog[open]").forEach(function (dlg) {
      if (exceptId && dlg.id === exceptId) return;
      try { dlg.close(); } catch (_) { dlg.removeAttribute("open"); }
    });
  }

  function pushSubpage(id, closeFn) {
    if (!id || typeof closeFn !== "function") return;
    const idx = subpageStack.findIndex(function (x) { return x.id === id; });
    if (idx !== -1) subpageStack.splice(idx, 1);
    subpageStack.push({ id: id, close: closeFn });
    syncBackButtonUi();
  }

  function popSubpage(id) {
    if (id) {
      const idx = subpageStack.findIndex(function (x) { return x.id === id; });
      if (idx !== -1) subpageStack.splice(idx, 1);
    } else if (subpageStack.length > 0) {
      subpageStack.pop();
    }
    syncBackButtonUi();
  }

  function syncCorridorNavUi(viewId) {
    if (typeof document === "undefined") return;
    const v = normalizeViewId(viewId);
    const corridor = getCorridorForView(v);
    CORRIDORS.forEach(function (cid) {
      const btn = document.getElementById("bnav-" + cid);
      if (!btn) return;
      const active = cid === corridor;
      btn.classList.toggle("bnav-active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });
  }

  function syncBackButtonUi() {
    if (typeof document === "undefined") return;
    const btn = document.getElementById("azUnifiedBackBtn") || document.getElementById("azDiscreteBackBtn");
    if (!btn) return;
    const authLocked = document.body && document.body.classList.contains("az-auth-locked");
    const show = !authLocked && activeView !== "gps" && isSubfolderView(activeView);
    btn.classList.toggle("hidden", !show);
    btn.setAttribute("aria-hidden", show ? "false" : "true");
  }

  function stopNomadSpeechIfLeaving(prevView, nextView) {
    const prev = normalizeViewId(prevView);
    const next = normalizeViewId(nextView);
    if (prev !== next && prev === "nexo") {
      try {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopSpeech === "function") {
          global.AzVoiceTactical.stopSpeech();
        } else if (global.speechSynthesis && typeof global.speechSynthesis.cancel === "function") {
          global.speechSynthesis.cancel();
        }
      } catch (_) {}
    }
  }

  function navigateTo(viewId, opts) {
    const options = opts || {};
    const prev = activeView;
    const next = normalizeViewId(viewId);
    stopNomadSpeechIfLeaving(prev, next);
    closeMapDrawers();
    if (!options.keepModals) closeAllModals();
    subpageStack.length = 0;
    if (!options.isBack) {
      if (options.resetStack || (next === "home") || (CORRIDORS.includes(next) && !SUBFOLDER_VIEWS.has(prev) && next !== "regioes")) {
        viewHistoryStack.length = 0;
      } else if (prev && prev !== next) {
        if (viewHistoryStack[viewHistoryStack.length - 1] !== prev) {
          viewHistoryStack.push(prev);
          if (viewHistoryStack.length > 24) viewHistoryStack.shift();
        }
      }
    }
    activeView = next;
    syncCorridorNavUi(next);
    syncBackButtonUi();
    if (typeof customShowView === "function" && !options.skipShowView) {
      customShowView(next, options);
    }
    if (global.AzRuntime && global.AzRuntime.events) {
      global.AzRuntime.events.emit("nav:changed", {
        from: prev,
        to: next,
        corridor: getCorridorForView(next)
      });
    }
    return next;
  }

  function handleBack() {
    if (typeof document !== "undefined") {
      // 1. Floating undo/redo or map drawers first
      const undoBar = document.getElementById("azFloatingUndoRedoBar");
      if (undoBar && undoBar.classList.contains("is-open")) {
        undoBar.classList.remove("is-open");
        return true;
      }
      const dock = document.getElementById("azAtakRightDock");
      if (dock && dock.classList.contains("is-open")) {
        closeMapDrawers();
        return true;
      }
      // 2. Registered open modals (LIFO)
      while (modalStack.length > 0) {
        const topId = modalStack.pop();
        const entry = modalRegistry.get(topId);
        if (entry && (!entry.isOpen || entry.isOpen())) {
          try { entry.close(); } catch (_) {}
          return true;
        }
      }
      // 3. Generic open modals / <dialog>
      const openOverlay = document.querySelector(".is-open[role='dialog'], .az-comms-modal.is-open");
      if (openOverlay) {
        openOverlay.classList.remove("is-open");
        return true;
      }
      const openDialog = document.querySelector("dialog[open]");
      if (openDialog) {
        try { openDialog.close(); } catch (_) { openDialog.removeAttribute("open"); }
        return true;
      }
    }

    // 4. Nested subpage (e.g., stadium detail, weather subpage)
    if (subpageStack.length > 0) {
      const sub = subpageStack.pop();
      try { sub.close(); } catch (_) {}
      syncBackButtonUi();
      return true;
    }

    // 5. Pilha hierárquica real de navegação (nível a nível)
    if (viewHistoryStack.length > 0) {
      const prevView = viewHistoryStack.pop();
      if (prevView && prevView !== activeView) {
        if (typeof global.showView === "function") {
          global.showView(prevView, { isBack: true });
        } else {
          navigateTo(prevView, { isBack: true });
        }
        return true;
      }
    }

    // 6. Subfolder view -> parent corridor (fallback caso a pilha esteja vazia)
    if (SUBFOLDER_VIEWS.has(activeView)) {
      const targetCorridor = getCorridorForView(activeView);
      if (typeof global.showView === "function") {
        global.showView(targetCorridor, { isBack: true });
      } else {
        navigateTo(targetCorridor, { isBack: true });
      }
      return true;
    }

    // 6. Corridor other than home -> home
    if (activeView !== "home") {
      if (typeof global.showView === "function") {
        global.showView("home");
      } else {
        navigateTo("home");
      }
      return true;
    }

    return false;
  }

  function bindBackHandlers() {
    if (backBound || typeof global.addEventListener !== "function") return;
    backBound = true;
    try {
      const capApp = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.App;
      if (capApp && typeof capApp.addListener === "function") {
        capApp.addListener("backButton", function () {
          handleBack();
        });
      }
    } catch (_) {}
  }

  global.AzNav = {
    __initialized: true,
    CORRIDORS: CORRIDORS,
    CORRIDOR_OF_VIEW: CORRIDOR_OF_VIEW,
    SUBFOLDER_VIEWS: SUBFOLDER_VIEWS,
    getActiveView: function () { return activeView; },
    getCorridorForView: getCorridorForView,
    isSubfolderView: isSubfolderView,
    setShowViewHandler: function (fn) { customShowView = fn; },
    navigateTo: navigateTo,
    registerModal: registerModal,
    notifyModalOpened: notifyModalOpened,
    notifyModalClosed: notifyModalClosed,
    closeAllModals: closeAllModals,
    closeMapDrawers: closeMapDrawers,
    pushSubpage: pushSubpage,
    popSubpage: popSubpage,
    syncCorridorNavUi: syncCorridorNavUi,
    syncBackButtonUi: syncBackButtonUi,
    handleBack: handleBack,
    bindBackHandlers: bindBackHandlers
  };
})(typeof window !== "undefined" ? window : globalThis);
