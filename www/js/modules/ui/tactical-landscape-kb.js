/* AZIMUTE — www/js/modules/ui/tactical-landscape-kb.js
 * Teclado Tatico Translucido em Paisagem (4 linhas compactas ABC/123/ALT, scroll seguro, input solido).
 */
(function (global) {
  "use strict";

  const UI_SETTINGS_KEY = "azimute_ui_settings_v3";
  const USER_WORDS_KEY = "az_tkb_user_words_v1";
  const BASE_DICT = [
    "Belo Horizonte", "Contagem", "Santa Tereza", "Floresta", "Lagoinha", "Savassi", "Barreiro",
    "Venda Nova", "Pampulha", "Gameleira", "Prado", "Goiânia", "Ressaca", "Eldorado", "Betim",
    "Ibirité", "Santa Luzia", "Vespasiano", "Ribeirão das Neves", "Cristiano Machado",
    "Antônio Carlos", "Amazonas", "Contorno", "Andradas", "Anel Rodoviário", "Silviano Brandão",
    "1º BPM", "5º BPM", "13º BPM", "16º BPM", "18º BPM", "22º BPM", "34º BPM", "41º BPM", "49º BPM", "66º BPM",
    "Viatura", "Ocorrência", "Machado", "Abordagem", "Guarnição", "Hospital", "João XXIII",
    "Odilon Behrens", "Beco", "Escada", "Sargenteação", "Comandante", "Observação",
    "Emergência", "Suspeito", "Veículo", "Placa", "Endereço", "Telefone", "Indicativo"
  ];
  let kbEl = null;
  let keysWrapEl = null;
  let suggestionsEl = null;
  let activeInput = null;
  let shiftOn = false;
  let layoutMode = "abc"; // "abc" | "123" | "alt"
  let isOpen = false;
  let blurTimer = 0;
  let repeatTimer = 0;

  function normAccents(s) {
    return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  }

  function loadUserWords() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(USER_WORDS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (_) {
      return [];
    }
  }

  function learnWordFromInput(el) {
    if (!el || String(el.type || "").toLowerCase() === "password") return;
    const val = String(el.value || "").trim();
    if (!val) return;
    const parts = val.split(/\s+/);
    const last = parts[parts.length - 1] || "";
    if (last.length < 3 || last.length > 32) return;
    const words = loadUserWords();
    if (!words.includes(last)) {
      words.unshift(last);
      try {
        if (global.localStorage) {
          global.localStorage.setItem(USER_WORDS_KEY, JSON.stringify(words.slice(0, 120)));
        }
      } catch (_) {}
    }
  }

  function getCurrentToken(el) {
    if (!el) return { token: "", start: 0, end: 0 };
    const val = String(el.value || "");
    const pos = typeof el.selectionStart === "number" ? el.selectionStart : val.length;
    const head = val.slice(0, pos);
    const m = head.match(/([^\s]+)$/);
    if (!m) return { token: "", start: pos, end: pos };
    return { token: m[1], start: pos - m[1].length, end: pos };
  }

  function getSuggestionsForToken(token) {
    const q = normAccents(token).trim();
    const pool = loadUserWords().concat(BASE_DICT);
    const seen = new Set();
    const out = [];
    for (let i = 0; i < pool.length; i++) {
      const w = String(pool[i] || "").trim();
      if (!w) continue;
      const nw = normAccents(w);
      if (seen.has(nw)) continue;
      if (!q || nw.startsWith(q)) {
        seen.add(nw);
        out.push(w);
        if (out.length >= 3) break;
      }
    }
    if (out.length < 3 && q.length >= 2) {
      for (let i = 0; i < pool.length; i++) {
        const w = String(pool[i] || "").trim();
        const nw = normAccents(w);
        if (!w || seen.has(nw)) continue;
        if (nw.includes(q)) {
          seen.add(nw);
          out.push(w);
          if (out.length >= 3) break;
        }
      }
    }
    return out;
  }

  function applySuggestion(word) {
    const el = resolveLiveActiveInput();
    if (!el || !word) return;
    const val = String(el.value || "");
    const tok = getCurrentToken(el);
    const replacement = word + " ";
    el.value = val.slice(0, tok.start) + replacement + val.slice(tok.end);
    const caret = tok.start + replacement.length;
    try { el.setSelectionRange(caret, caret); } catch (_) {}
    emitInputEvents(el);
    updateSuggestionsBar();
  }

  function updateSuggestionsBar() {
    if (!suggestionsEl) return;
    const el = resolveLiveActiveInput();
    if (el && String(el.type || "").toLowerCase() === "password") {
      suggestionsEl.innerHTML = "";
      suggestionsEl.style.display = "none";
      return;
    }
    suggestionsEl.style.display = "flex";
    const tok = getCurrentToken(el);
    const list = getSuggestionsForToken(tok.token);
    suggestionsEl.innerHTML = "";
    list.slice(0, 3).forEach(function (word) {
      const btn = global.document.createElement("button");
      btn.type = "button";
      btn.className = "az-tkb-sug-btn";
      btn.textContent = word;
      btn.addEventListener("pointerdown", function (e) { e.preventDefault(); });
      btn.addEventListener("click", function () { applySuggestion(word); });
      suggestionsEl.appendChild(btn);
    });
  }

  const LAYOUTS = {
    abc: [
      ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
      ["a", "s", "d", "f", "g", "h", "j", "k", "l", "-"],
      ["SHIFT", "z", "x", "c", "v", "b", "n", "m", ".", "BKSP"],
      ["MODE_123", "SYS", ",", "SPACE", "/", "ENTER"]
    ],
    "123": [
      ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
      ["@", "#", "/", ":", ";", "(", ")", "-", "+", "="],
      ["ALT", "_", "!", "?", "'", "*", "%", "&", ".", "BKSP"],
      ["MODE_ABC", "SYS", ",", "SPACE", ":", "ENTER"]
    ],
    alt: [
      ["á", "é", "í", "ó", "ú", "ã", "õ", "â", "ê", "ç"],
      ["ô", "à", "ü", "°", "§", "[", "]", "{", "}", "$"],
      ["SHIFT", "_", "\"", "~", "^", "<", ">", "|", "\\", "BKSP"],
      ["MODE_ABC", "MODE_123", "SYS", "SPACE", "-", "ENTER"]
    ]
  };

  function isEnabled() {
    try {
      const raw = global.localStorage && global.localStorage.getItem(UI_SETTINGS_KEY);
      if (!raw) return false;
      const parsed = JSON.parse(raw);
      return Boolean(parsed && parsed.landscapeTacticalKb === true);
    } catch (_) {
      return false;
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
    const vvH = (global.visualViewport && global.visualViewport.height) || global.innerHeight;
    return global.innerWidth > vvH && vvH <= 560;
  }

  function isTouchOrMobileViewport() {
    const vvH = (global.visualViewport && global.visualViewport.height) || global.innerHeight || 0;
    const w = global.innerWidth || 0;
    const hasTouch = Boolean(
      (global.matchMedia && global.matchMedia("(pointer: coarse)").matches) ||
      (typeof global.navigator !== "undefined" && global.navigator.maxTouchPoints > 0) ||
      ("ontouchstart" in global)
    );
    return hasTouch || Math.min(w, vvH) <= 900;
  }

  function isEditableTextField(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el.getAttribute && (el.getAttribute("data-no-tkb") === "1" || el.getAttribute("data-native-kb") === "1")) return false;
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

  function resolveLiveActiveInput() {
    if (activeInput && !activeInput.isConnected && activeInput.id && global.document) {
      const reattached = global.document.getElementById(activeInput.id);
      if (reattached) activeInput = reattached;
    }
    return activeInput;
  }

  function insertRawChar(ch) {
    const el = resolveLiveActiveInput();
    if (!el) return false;
    const val = String(el.value || "");
    const start = typeof el.selectionStart === "number" ? el.selectionStart : val.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : val.length;
    el.value = val.slice(0, start) + String(ch) + val.slice(end);
    const caret = start + String(ch).length;
    try { el.setSelectionRange(caret, caret); } catch (_) {}
    emitInputEvents(el);
    if (String(ch) === " ") learnWordFromInput(el);
    updateSuggestionsBar();
    return true;
  }

  function insertChar(ch) {
    if (!activeInput) return false;
    const raw = String(ch);
    const outChar = (shiftOn && /[a-z\u00e0-\u00ff]/i.test(raw)) ? raw.toUpperCase() : raw;
    return insertRawChar(outChar);
  }

  function pressBackspace() {
    const el = resolveLiveActiveInput();
    if (!el) return false;
    const val = String(el.value || "");
    if (!val.length) return false;
    const start = typeof el.selectionStart === "number" ? el.selectionStart : val.length;
    const end = typeof el.selectionEnd === "number" ? el.selectionEnd : val.length;
    if (start !== end) {
      el.value = val.slice(0, start) + val.slice(end);
      try { el.setSelectionRange(start, start); } catch (_) {}
    } else if (start > 0) {
      if (el._azImeComposing) return false;
      const nowBk = Date.now();
      if (el._azLastSyntheticBkspAt && (nowBk - el._azLastSyntheticBkspAt < 28)) return false;
      el._azLastSyntheticBkspAt = nowBk;
      const headChars = Array.from(val.slice(0, start));
      const dropped = headChars.pop() || "";
      const stepBack = dropped.length || 1;
      const nextPos = Math.max(0, start - stepBack);
      el.value = headChars.join("") + val.slice(start);
      try { el.setSelectionRange(nextPos, nextPos); } catch (_) {}
    }
    emitInputEvents(el);
    updateSuggestionsBar();
    return true;
  }

  function submitTarget() {
    const el = resolveLiveActiveInput();
    if (!el) return false;
    const tag = String(el.tagName || "").toUpperCase();
    if (tag === "TEXTAREA") {
      return insertRawChar("\n");
    }
    let notCanceled = true;
    try {
      const ev = new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true });
      notCanceled = el.dispatchEvent(ev);
    } catch (_) {}
    const id = el.id || "";
    const btnMap = {
      azGeoSearchInput: "azGeoSearchBtn",
      azHudSearchInput: "azHudSearchBtn",
      nexoCentralPromptInput: "nexoCentralSendBtn",
      azWaMsgInput: "azWaSendTextBtn",
      azRedeComposerInput: "azRedeActionBtn",
      azRedeMuralInp: "azRedeMuralPostBtn",
      azRedeRoomRenameInp: "azRedeRoomRenameSaveBtn",
      azRedeFriendSearchInp: "azRedeFriendAddBtn"
    };
    const btnId = btnMap[id];
    const hasVal = String(el.value || "").trim().length > 0;
    if (btnId && (notCanceled || hasVal)) {
      const btn = global.document && global.document.getElementById(btnId);
      if (btn) btn.click();
    } else if (notCanceled && el.form && typeof el.form.requestSubmit === "function") {
      try { el.form.requestSubmit(); } catch (_) {}
    }
    return true;
  }

  function ensureInputVisibleAboveKb() {
    const el = resolveLiveActiveInput();
    if (!isOpen || !el || !kbEl) return;
    try {
      const vvH = (global.visualViewport && global.visualViewport.height) || global.innerHeight;
      const kbH = kbEl.getBoundingClientRect().height || kbEl.offsetHeight || 162;
      const limit = vvH - kbH - 12;
      const anchor = (el.closest && (el.closest("#azRedeComposerFooter") || el.closest("footer"))) || el;
      const rect = anchor.getBoundingClientRect();
      if (rect.bottom > limit || rect.top < 4) {
        anchor.scrollIntoView({ block: "end", behavior: "auto" });
      }
      const scroller = global.document && global.document.getElementById("azRedeMessagesScroller");
      if (scroller && el.id === "azRedeComposerInput") {
        scroller.scrollTop = scroller.scrollHeight;
      }
    } catch (_) {}
  }

  function syncBodyMetrics() {
    const doc = global.document;
    if (!doc || !doc.body) return;
    const vvH = (global.visualViewport && global.visualViewport.height) || global.innerHeight;
    doc.documentElement.style.setProperty("--az-vv-h", Math.round(vvH) + "px");
    if (isOpen && kbEl) {
      doc.body.classList.add("az-tactical-kb-open");
      const h = Math.ceil(kbEl.getBoundingClientRect().height || kbEl.offsetHeight || 162);
      doc.documentElement.style.setProperty("--az-tkb-h", h + "px");
      ensureInputVisibleAboveKb();
    } else {
      doc.body.classList.remove("az-tactical-kb-open");
      doc.documentElement.style.removeProperty("--az-tkb-h");
    }
    const redeHost = doc.getElementById("view-rede");
    if (redeHost && redeHost.classList.contains("azimute-active-view")) {
      if (isOpen && kbEl) {
        const h2 = Math.ceil(kbEl.getBoundingClientRect().height || kbEl.offsetHeight || 162);
        redeHost.style.height = Math.max(220, Math.round(vvH) - h2) + "px";
        redeHost.style.paddingBottom = "4px";
      } else {
        redeHost.style.height = Math.round(vvH) + "px";
        redeHost.style.paddingBottom = "calc(var(--az-bnav-h, 58px) + var(--az-safe-bottom, env(safe-area-inset-bottom, 0px)) + 6px)";
      }
      const scroller = doc.getElementById("azRedeMessagesScroller");
      if (scroller) scroller.scrollTop = scroller.scrollHeight;
    }
  }

  function createKeyButton(doc, token) {
    const b = doc.createElement("button");
    b.type = "button";
    b.className = "az-tkb-key";
    b.setAttribute("data-tkb-key", token);
    if (token === "SPACE") {
      b.className += " is-wide";
      b.textContent = "ESPACO";
      b.setAttribute("aria-label", "Espaco");
    } else if (token === "SHIFT") {
      b.className += " is-fn";
      b.textContent = "CAPS";
      b.style.borderColor = shiftOn ? "#C5A869" : "";
    } else if (token === "BKSP") {
      b.className += " is-fn";
      b.textContent = "BKSP";
      b.setAttribute("aria-label", "Apagar caractere");
      b.title = "Apagar caractere";
    } else if (token === "SYS") {
      b.className += " is-fn";
      b.textContent = "SIS KB";
      b.title = "Alternar para teclado nativo do aparelho";
    } else if (token === "MODE_123") {
      b.className += " is-fn";
      b.textContent = "123";
      b.setAttribute("aria-label", "Numeros e simbolos");
    } else if (token === "MODE_ABC") {
      b.className += " is-fn";
      b.textContent = "ABC";
      b.setAttribute("aria-label", "Letras");
    } else if (token === "ALT") {
      b.className += " is-fn";
      b.textContent = "ALT";
      b.setAttribute("aria-label", "Acentos e simbolos extras");
    } else if (token === "ENTER") {
      b.className += " is-submit";
      b.textContent = (activeInput && String(activeInput.tagName || "").toUpperCase() === "TEXTAREA") ? "QUEBRA" : "ENTER";
    } else {
      b.textContent = (shiftOn && /[a-z\u00e0-\u00ff]/i.test(token)) ? token.toUpperCase() : token;
    }

    b.addEventListener("pointerdown", function (ev) {
      ev.preventDefault();
      clearTimeout(blurTimer);
      if (token === "BKSP") {
        pressBackspace();
        clearInterval(repeatTimer);
        repeatTimer = setInterval(pressBackspace, 85);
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
      } else if (token === "MODE_123") {
        setLayoutMode("123");
      } else if (token === "MODE_ABC") {
        setLayoutMode("abc");
      } else if (token === "ALT") {
        setLayoutMode(layoutMode === "alt" ? "123" : "alt");
      } else if (token === "SPACE") {
        insertRawChar(" ");
      } else if (token === "SYS") {
        switchToSystemKeyboard();
      } else if (token === "ENTER") {
        submitTarget();
      } else {
        insertChar(token);
      }
    });
    return b;
  }

  function renderKbRows() {
    const doc = global.document;
    if (!doc || !keysWrapEl) return;
    keysWrapEl.innerHTML = "";
    const rows = LAYOUTS[layoutMode] || LAYOUTS.abc;
    rows.forEach(function (row) {
      const rowEl = doc.createElement("div");
      rowEl.className = "az-tkb-row";
      row.forEach(function (token) {
        rowEl.appendChild(createKeyButton(doc, token));
      });
      keysWrapEl.appendChild(rowEl);
    });
  }

  function setLayoutMode(nextMode) {
    layoutMode = (nextMode === "123" || nextMode === "alt") ? nextMode : "abc";
    renderKbRows();
    if (isOpen) syncBodyMetrics();
    return layoutMode;
  }

  function ensureKbDom() {
    const doc = global.document;
    if (!doc || !doc.body) return null;
    if (kbEl && kbEl.parentElement) return kbEl;
    kbEl = doc.createElement("div");
    kbEl.id = "azTacticalLandscapeKb";
    kbEl.setAttribute("role", "group");
    kbEl.setAttribute("aria-label", "Teclado");

    const head = doc.createElement("div");
    head.className = "az-tkb-head";
    const title = doc.createElement("span");
    title.className = "az-tkb-title";
    title.id = "azTkbFieldTitle";
    title.textContent = "Digitar";
    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "az-tkb-key is-fn az-tkb-close";
    closeBtn.style.cssText = "flex:0 0 auto;min-width:60px;min-height:26px;height:26px;max-height:26px;padding:0 8px;font-size:12px;";
    closeBtn.textContent = "Ocultar";
    closeBtn.addEventListener("pointerdown", function (e) { e.preventDefault(); });
    closeBtn.addEventListener("click", function () { close(true); });
    head.appendChild(title);
    head.appendChild(closeBtn);
    kbEl.appendChild(head);

    suggestionsEl = doc.createElement("div");
    suggestionsEl.className = "az-tkb-suggestions";
    kbEl.appendChild(suggestionsEl);

    keysWrapEl = doc.createElement("div");
    keysWrapEl.className = "az-tkb-rows-wrap";
    kbEl.appendChild(keysWrapEl);
    renderKbRows();

    doc.body.appendChild(kbEl);
    return kbEl;
  }

  function updateShiftLabels() {
    if (!kbEl) return;
    kbEl.querySelectorAll(".az-tkb-key").forEach(function (k) {
      const raw = k.getAttribute("data-tkb-key") || "";
      if (raw.length === 1 && /[a-z\u00e0-\u00ff]/i.test(raw)) {
        k.textContent = shiftOn ? raw.toUpperCase() : raw.toLowerCase();
      } else if (raw === "SHIFT") {
        k.style.borderColor = shiftOn ? "#C5A869" : "";
      }
    });
  }

  function open(inputEl) {
    if (!isEditableTextField(inputEl)) return false;
    const el = ensureKbDom();
    if (!el) return false;
    activeInput = inputEl;
    if (!inputEl.hasAttribute("data-prev-inputmode")) {
      inputEl.setAttribute("data-prev-inputmode", inputEl.getAttribute("inputmode") || "");
    }
    inputEl.setAttribute("inputmode", "none");
    const isNumType = String(inputEl.type || "").toLowerCase() === "number" || String(inputEl.type || "").toLowerCase() === "tel";
    layoutMode = isNumType ? "123" : "abc";
    renderKbRows();
    const titleEl = global.document.getElementById("azTkbFieldTitle");
    if (titleEl) {
      titleEl.textContent = (inputEl.placeholder || inputEl.id || "Digitar").slice(0, 38);
    }
    updateSuggestionsBar();
    el.classList.add("is-open");
    isOpen = true;
    try {
      const inNativeDialog = Boolean(inputEl.closest && inputEl.closest("dialog[open]"));
      if (inNativeDialog && typeof el.showPopover === "function") {
        el.setAttribute("popover", "manual");
        if (!el.matches(":popover-open")) el.showPopover();
      } else if (typeof el.hidePopover === "function" && el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch (_) {}
    updateShiftLabels();
    syncBodyMetrics();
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
    if (kbEl) {
      try {
        if (typeof kbEl.hidePopover === "function" && kbEl.matches(":popover-open")) {
          kbEl.hidePopover();
        }
      } catch (_) {}
      kbEl.classList.remove("is-open");
    }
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

  function handleViewportMetricsChange() {
    if (isOpen && (!isTouchOrMobileViewport() || !isEnabled())) {
      close(false);
    } else if (isOpen) {
      syncBodyMetrics();
    }
  }

  function bindNativeAutocorrectInput(el) {
    if (!el || el._azNativeSpellGuardBound) return el;
    el._azNativeSpellGuardBound = true;
    el.setAttribute("data-native-kb", "1");
    el.setAttribute("data-no-tkb", "1");
    el.setAttribute("autocorrect", "on");
    el.setAttribute("spellcheck", "true");
    el.setAttribute("autocapitalize", "sentences");
    el.setAttribute("autocomplete", "on");
    if (el.getAttribute("inputmode") === "none") el.removeAttribute("inputmode");
    el.addEventListener("compositionstart", function () { el._azImeComposing = true; });
    el.addEventListener("compositionend", function () {
      el._azImeComposing = false;
      el._azImeEndedAt = Date.now();
    });
    el.addEventListener("keydown", function (ev) {
      if (!ev) return;
      if (ev.isComposing || ev.keyCode === 229 || el._azImeComposing) {
        if (ev.key === "Backspace") {
          el._azNativeImeBkspAt = Date.now();
        }
        return;
      }
      if (ev.key === "Backspace") {
        const now = Date.now();
        if (el._azNativeImeBkspAt && (now - el._azNativeImeBkspAt < 35)) {
          ev.preventDefault();
          return;
        }
        if (el._azImeEndedAt && (now - el._azImeEndedAt < 25) && ev.repeat) {
          ev.preventDefault();
          return;
        }
      }
    });
    return el;
  }

  global.azBindNativeAutocorrectInput = bindNativeAutocorrectInput;

  if (global.document) {
    global.document.addEventListener("focusin", function (ev) {
      clearTimeout(blurTimer);
      const t = ev && ev.target;
      if (!isEditableTextField(t)) return;
      if (t.getAttribute && t.getAttribute("inputmode") === "none") {
        t.removeAttribute("inputmode");
      }
      if (typeof t.scrollIntoView === "function") {
        setTimeout(function () {
          try {
            t.scrollIntoView({ block: "center", behavior: "smooth" });
          } catch (_) {}
        }, 120);
      }
    });
    global.document.addEventListener("focusout", function () {
      clearTimeout(blurTimer);
      blurTimer = setTimeout(function () {
        const ae = global.document.activeElement;
        if (kbEl && kbEl.contains(ae)) return;
        if (!isEditableTextField(ae) || !isTouchOrMobileViewport() || !isEnabled()) {
          close(false);
        }
      }, 140);
    });
    global.addEventListener("resize", handleViewportMetricsChange);
    if (global.visualViewport && typeof global.visualViewport.addEventListener === "function") {
      global.visualViewport.addEventListener("resize", handleViewportMetricsChange);
      global.visualViewport.addEventListener("scroll", function () { if (isOpen) syncBodyMetrics(); });
    }
  }

  const api = {
    version: "1.1.0",
    isEnabled,
    setEnabled,
    isLandscapeCompactViewport,
    isOpen: function () { return isOpen; },
    getLayoutMode: function () { return layoutMode; },
    setLayoutMode,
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
