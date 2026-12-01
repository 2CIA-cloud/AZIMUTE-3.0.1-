/* AZIMUTE — www/js/modules/ui/tactical-landscape-kb.js
 * Teclado Tatico Translucido em Paisagem (lazy-rendered, input solido, sem bloquear mapa).
 */
(function (global) {
  "use strict";

  const UI_SETTINGS_KEY = "azimute_ui_settings_v3";
  let kbEl = null;
  let activeInput = null;
  let shiftOn = false;
  let isOpen = false;
  let blurTimer = 0;
  let repeatTimer = 0;

  const ROWS = [
    ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
    ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
    ["a", "s", "d", "f", "g", "h", "j", "k", "l", "-"],
    ["SHIFT", "z", "x", "c", "v", "b", "n", "m", ".", "BKSP"],
    ["SYS", "/", "SPACE", ",", "ENTER"]
  ];

  function isEnabled() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(UI_SETTINGS_KEY);
      if (!raw) return true;
      const parsed = JSON.parse(raw);
      return parsed && parsed.landscapeTacticalKb !== false;
    } catch (_) {
      return true;
    }
  }

  function setEnabled(val) {
    const next = Boolean(val);
    if (!next && isOpen) close();
    if (typeof global.getAzimuteUiSettings === "function" && typeof global.saveAzimuteUiSettingsToStorage === "function") {
      try {
        const s = global.getAzimuteUiSettings();
        s.landscapeTacticalKb = next;
        global.saveAzimuteUiSettingsToStorage(s);
      } catch (_) {}
    } else {
      try {
        const raw = global.localStorage && global.localStorage.getItem(UI_SETTINGS_KEY);
        const obj = raw ? (JSON.parse(raw) || {}) : {};
        obj.landscapeTacticalKb = next;
        if (global.localStorage) global.localStorage.setItem(UI_SETTINGS_KEY, JSON.stringify(obj));
      } catch (_) {}
    }
    return next;
  }

  function isLandscapeCompactViewport() {
    return global.innerWidth > global.innerHeight && global.innerHeight <= 560;
  }

  function isEditableTextField(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.getAttribute && el.getAttribute("data-no-tkb") === "1") return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "TEXTAREA") return true;
    if (tag !== "INPUT") return false;
    const t = String(el.type || "text").toLowerCase();
    return ["text", "search", "url", "tel", "email", "number", "password"].includes(t);
  }

  function emitInputEvents(el) {
    try { el.dispatchEvent(new Event("input", { bubbles: true })); } catch (_) {}
    try { el.dispatchEvent(new Event("change", { bubbles: true })); } catch (_) {}
  }

  function insertChar(ch) {
    if (!activeInput) return false;
    const el = activeInput;
    const val = String(el.value || "");
    const start = typeof el.selectionStart === "number" ? el.selectionStart : val.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : val.length;
    const outChar = shiftOn ? String(ch).toUpperCase() : String(ch);
    el.value = val.slice(0, start) + outChar + val.slice(end);
    const caret = start + outChar.length;
    try { el.setSelectionRange(caret, caret); } catch (_) {}
    emitInputEvents(el);
    return true;
  }

  function pressBackspace() {
    if (!activeInput) return false;
    const el = activeInput;
    const val = String(el.value || "");
    if (!val.length) return false;
    const start = typeof el.selectionStart === "number" ? el.selectionStart : val.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : val.length;
    if (start !== end) {
      el.value = val.slice(0, start) + val.slice(end);
      try { el.setSelectionRange(start, start); } catch (_) {}
    } else if (start > 0) {
      el.value = val.slice(0, start - 1) + val.slice(start);
      try { el.setSelectionRange(start - 1, start - 1); } catch (_) {}
    }
    emitInputEvents(el);
    return true;
  }

  function submitTarget() {
    if (!activeInput) return false;
    const el = activeInput;
    try {
      const ev = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true });
      el.dispatchEvent(ev);
    } catch (_) {}
    const id = el.id || "";
    const btnMap = {
      azGeoSearchInput: "azGeoSearchBtn",
      nexoCentralPromptInput: "nexoCentralSendBtn",
      azWaMsgInput: "azWaSendTextBtn"
    };
    const btnId = btnMap[id];
    if (btnId && id !== "azWaMsgInput" && id !== "nexoCentralPromptInput") {
      const btn = global.document.getElementById(btnId);
      if (btn) btn.click();
    }
    return true;
  }

  function syncBodyMetrics() {
    const doc = global.document;
    if (!doc || !doc.body) return;
    if (isOpen && kbEl) {
      doc.body.classList.add("az-tactical-kb-open");
      const h = kbEl.offsetHeight || 170;
      doc.documentElement.style.setProperty("--az-tkb-h", h + "px");
    } else {
      doc.body.classList.remove("az-tactical-kb-open");
      doc.documentElement.style.removeProperty("--az-tkb-h");
    }
  }

  function ensureKbDom() {
    const doc = global.document;
    if (!doc || !doc.body) return null;
    if (kbEl && kbEl.parentElement) return kbEl;
    kbEl = doc.createElement("div");
    kbEl.id = "azTacticalLandscapeKb";
    kbEl.setAttribute("role", "group");
    kbEl.setAttribute("aria-label", "Teclado Tatico Paisagem");

    const head = doc.createElement("div");
    head.className = "az-tkb-head";
    const title = doc.createElement("span");
    title.className = "az-tkb-title";
    title.id = "azTkbFieldTitle";
    title.textContent = "TECLADO TATICO PAISAGEM";
    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "az-tkb-key is-fn";
    closeBtn.style.cssText = "flex:0 0 auto;min-width:64px;min-height:32px;padding:0 10px;";
    closeBtn.textContent = "OCULTAR";
    closeBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    closeBtn.addEventListener("click", function () { close(true); });
    head.appendChild(title);
    head.appendChild(closeBtn);
    kbEl.appendChild(head);

    ROWS.forEach(function (row) {
      const rowEl = doc.createElement("div");
      rowEl.className = "az-tkb-row";
      row.forEach(function (token) {
        const b = doc.createElement("button");
        b.type = "button";
        b.className = "az-tkb-key";
        b.setAttribute("data-tkb-key", token);
        if (token === "SPACE") {
          b.className += " is-wide";
          b.textContent = "ESPACO";
        } else if (token === "SHIFT") {
          b.className += " is-fn";
          b.textContent = "CAPS";
        } else if (token === "BKSP") {
          b.className += " is-fn";
          b.textContent = "APAGAR";
        } else if (token === "SYS") {
          b.className += " is-fn";
          b.textContent = "SIS KB";
          b.title = "Alternar para teclado nativo do aparelho";
        } else if (token === "ENTER") {
          b.className += " is-submit";
          b.textContent = "ENTER";
        } else {
          b.textContent = token;
        }
        b.addEventListener("pointerdown", function (ev) {
          ev.preventDefault();
          clearTimeout(blurTimer);
          if (token === "BKSP") {
            pressBackspace();
            clearInterval(repeatTimer);
            repeatTimer = setInterval(pressBackspace, 90);
          }
        });
        b.addEventListener("pointerup", function () { clearInterval(repeatTimer); });
        b.addEventListener("pointercancel", function () { clearInterval(repeatTimer); });
        b.addEventListener("click", function (ev) {
          ev.preventDefault();
          clearTimeout(blurTimer);
          if (token === "BKSP") return;
          if (token === "SHIFT") {
            shiftOn = !shiftOn;
            updateShiftLabels();
          } else if (token === "SPACE") {
            insertChar(" ");
          } else if (token === "SYS") {
            switchToSystemKeyboard();
          } else if (token === "ENTER") {
            submitTarget();
          } else {
            insertChar(token);
          }
        });
        rowEl.appendChild(b);
      });
      kbEl.appendChild(rowEl);
    });

    doc.body.appendChild(kbEl);
    return kbEl;
  }

  function updateShiftLabels() {
    if (!kbEl) return;
    kbEl.querySelectorAll(".az-tkb-key").forEach(function (k) {
      const raw = k.getAttribute("data-tkb-key") || "";
      if (raw.length === 1 && /[a-z]/.test(raw)) {
        k.textContent = shiftOn ? raw.toUpperCase() : raw;
      } else if (raw === "SHIFT") {
        k.style.borderColor = shiftOn ? "#C5A869" : "";
      }
    });
  }

  function open(inputEl) {
    if (!isEditableTextField(inputEl)) return false;
    activeInput = inputEl;
    if (!inputEl.hasAttribute("data-prev-inputmode")) {
      inputEl.setAttribute("data-prev-inputmode", inputEl.getAttribute("inputmode") || "");
    }
    inputEl.setAttribute("inputmode", "none");
    const el = ensureKbDom();
    if (!el) return false;
    const titleEl = global.document.getElementById("azTkbFieldTitle");
    if (titleEl) {
      titleEl.textContent = "PAISAGEM: " + (inputEl.placeholder || inputEl.id || "CAMPO").slice(0, 34);
    }
    el.classList.add("is-open");
    isOpen = true;
    updateShiftLabels();
    syncBodyMetrics();
    try { inputEl.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (_) {}
    return true;
  }

  function restoreInputMode(el) {
    if (!el || !el.hasAttribute("data-prev-inputmode")) return;
    const prev = el.getAttribute("data-prev-inputmode");
    el.removeAttribute("data-prev-inputmode");
    if (prev) el.setAttribute("inputmode", prev);
    else el.removeAttribute("inputmode");
  }

  function close(blurField) {
    clearInterval(repeatTimer);
    clearTimeout(blurTimer);
    if (activeInput) {
      restoreInputMode(activeInput);
      if (blurField && typeof activeInput.blur === "function") {
        try { activeInput.blur(); } catch (_) {}
      }
    }
    activeInput = null;
    isOpen = false;
    if (kbEl) kbEl.classList.remove("is-open");
    syncBodyMetrics();
  }

  function switchToSystemKeyboard() {
    const target = activeInput;
    close(false);
    if (!target) return false;
    target._azUseSystemKbOnce = true;
    try {
      target.blur();
      setTimeout(function () {
        target.focus();
      }, 40);
    } catch (_) {}
    return true;
  }

  if (global.document) {
    global.document.addEventListener("focusin", function (ev) {
      clearTimeout(blurTimer);
      const t = ev && ev.target;
      if (!isEditableTextField(t)) return;
      if (t._azUseSystemKbOnce) {
        t._azUseSystemKbOnce = false;
        return;
      }
      if (isEnabled() && isLandscapeCompactViewport()) {
        open(t);
      }
    });
    global.document.addEventListener("focusout", function () {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(function () {
        const ae = global.document.activeElement;
        if (kbEl && kbEl.contains(ae)) return;
        if (!isEditableTextField(ae) || !isLandscapeCompactViewport() || !isEnabled()) {
          close(false);
        }
      }, 140);
    });
    global.addEventListener("resize", function () {
      if (isOpen && (!isLandscapeCompactViewport() || !isEnabled())) {
        close(false);
      } else if (isOpen) {
        syncBodyMetrics();
      }
    });
  }

  const api = {
    version: "1.0.0",
    isEnabled,
    setEnabled,
    isLandscapeCompactViewport,
    isOpen: function () { return isOpen; },
    open,
    close,
    insertChar,
    pressBackspace,
    submitTarget,
    switchToSystemKeyboard
  };

  global.AzTacticalKeyboard = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
