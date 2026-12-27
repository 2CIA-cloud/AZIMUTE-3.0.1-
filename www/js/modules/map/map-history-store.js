(function (global) {
  "use strict";

  function cloneData(obj) {
    try { return JSON.parse(JSON.stringify(obj)); } catch (_) { return obj; }
  }

  function readLocalJson(key, fallback) {
    try {
      var raw = global.localStorage ? global.localStorage.getItem(key) : null;
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (_) {
      return fallback;
    }
  }

  function saveLocalJson(key, value) {
    if (global.AzIdb && typeof global.AzIdb.saveState === "function") {
      global.AzIdb.saveState(key, value, false);
      return;
    }
    try {
      if (global.localStorage) global.localStorage.setItem(key, JSON.stringify(value));
    } catch (_) {}
  }

  function pushUndo(undoStack, redoStack, entry, maxLen) {
    if (!Array.isArray(undoStack)) return;
    undoStack.push(entry);
    var limit = maxLen || 30;
    if (undoStack.length > limit) undoStack.shift();
    if (Array.isArray(redoStack)) redoStack.length = 0;
  }

  global.AzMapHistoryStore = {
    cloneData: cloneData,
    readLocalJson: readLocalJson,
    saveLocalJson: saveLocalJson,
    pushUndo: pushUndo
  };
})(window);
