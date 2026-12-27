(function (global) {
  "use strict";

  function sanitizePfKey(uid) {
    return String(uid || "op").replace(/[^A-Za-z0-9_-]/g, "_");
  }

  function resolveMemberColorHex(uid, explicitHex, colorId, colorResolver) {
    if (explicitHex && /^#[0-9a-fA-F]{3,8}$/.test(String(explicitHex).trim())) {
      return String(explicitHex).trim();
    }
    if (typeof colorResolver === "function") {
      var c = colorResolver(colorId);
      if (c) return c;
    }
    return "#C5A869";
  }

  function getConvergenceLinkState(pf, isOnline) {
    if (!pf) return { label: "INATIVO", color: "#9CA3AF" };
    if (pf.converging) return { label: "CONVERGINDO", color: "#4ADE80" };
    if (!isOnline) return { label: "OFFLINE / RADIO", color: "#C5A869" };
    return { label: "ATIVO", color: "#C5A869" };
  }

  global.AzConvergenceAlerts = {
    sanitizePfKey: sanitizePfKey,
    resolveMemberColorHex: resolveMemberColorHex,
    getConvergenceLinkState: getConvergenceLinkState
  };
})(window);
