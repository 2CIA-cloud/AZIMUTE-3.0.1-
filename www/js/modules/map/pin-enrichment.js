(function (global) {
  "use strict";

  function escapeHtmlLocal(s) {
    return String(s || "").replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" })[c];
    });
  }

  function hexToRgb(hex) {
    var h = String(hex || "").trim().replace(/^#/, "");
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16)
    ];
  }

  function getRelativeLuminance(hex) {
    var rgb = hexToRgb(hex);
    if (!rgb) return 0.5;
    var ch = rgb.map(function (v) {
      var s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  function calcContrastRatio(lumA, lumB) {
    var hi = Math.max(lumA, lumB);
    var lo = Math.min(lumA, lumB);
    return (hi + 0.05) / (lo + 0.05);
  }

  function isColorNearUsed(candidateHex, usedSet) {
    var candUp = String(candidateHex || "").toUpperCase();
    if (usedSet && usedSet.has(candUp)) return true;
    var cRgb = hexToRgb(candUp);
    if (!cRgb || !usedSet) return false;
    var conflict = false;
    usedSet.forEach(function (uHex) {
      var uRgb = hexToRgb(uHex);
      if (!uRgb) return;
      var dist = Math.hypot(cRgb[0] - uRgb[0], cRgb[1] - uRgb[1], cRgb[2] - uRgb[2]);
      if (dist < 42) conflict = true;
    });
    return conflict;
  }

  function resolveSmartDisplayColor(origHex, role, opts) {
    var o = opts || {};
    var raw = (origHex || "#C5A869").trim();
    var rgb = hexToRgb(raw);
    if (!rgb) return raw;
    var isDarkBg = Boolean(o.isDarkBg);
    var bgLum = isDarkBg ? 0.035 : 0.78;
    var colLum = getRelativeLuminance(raw);
    var ratio = calcContrastRatio(colLum, bgLum);
    var minRatio = role === "grg" ? 2.8 : 1.28;
    if (ratio >= minRatio) return raw;

    var lightBgSafe = ["#1D4ED8", "#991B1B", "#047857", "#B45309", "#9A3412", "#0F766E", "#0369A1", "#374151"];
    var darkBgSafe = ["#38BDF8", "#F8FAFC", "#FDE047", "#C5A869", "#06B6D4", "#4ADE80", "#FB923C", "#2DD4BF"];
    var pool = isDarkBg ? darkBgSafe : lightBgSafe;
    var used = o.usedSet || new Set();

    for (var i = 0; i < pool.length; i++) {
      if (!isColorNearUsed(pool[i], used)) return pool[i];
    }
    for (var j = 0; j < pool.length; j++) {
      if (!used.has(pool[j].toUpperCase())) return pool[j];
    }
    return pool[0];
  }

  function renderPinLocationInfo(locEl, addressStr, unitStr, loading) {
    if (!locEl) return;
    var addr = String(addressStr || "").trim();
    var unit = String(unitStr || "").trim();
    if (!addr && !unit && !loading) {
      locEl.innerHTML = "";
      locEl.style.display = "none";
      return;
    }
    var addrHtml = addr
      ? '<span class="az-pin-loc-addr">' + escapeHtmlLocal(addr) + '</span>'
      : (loading ? '<span class="az-pin-loc-addr" style="color:#9E9A8F;">Localizando rua e bairro...</span>' : "");
    var unitHtml = unit ? '<span class="az-pin-loc-unit">' + escapeHtmlLocal(unit) + '</span>' : "";
    locEl.innerHTML = addrHtml + unitHtml;
    locEl.style.display = (addrHtml || unitHtml) ? "flex" : "none";
  }

  function resolvePinUnitLabel(addressText, cityText, lat, lng) {
    if (typeof global.azResolveTerritoryBadge === "function") {
      try {
        var res = global.azResolveTerritoryBadge(addressText || "", cityText || "", lat, lng);
        if (res && res.label) return res.label;
      } catch (_) {}
    }
    return "";
  }

  function calcHaversineMeters(lat1, lon1, lat2, lon2) {
    var R = 6371000;
    var dLat = (lat2 - lat1) * Math.PI / 180;
    var dLon = (lon2 - lon1) * Math.PI / 180;
    var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
  }

  function findClosestPointFromList(list, lat, lng) {
    if (!Array.isArray(list) || !list.length || !Number.isFinite(lat) || !Number.isFinite(lng)) return null;
    var best = null;
    var bestD = Infinity;
    list.forEach(function (it) {
      var la = Number(it.lat);
      var ln = Number(it.lon !== undefined ? it.lon : it.lng);
      if (!Number.isFinite(la) || !Number.isFinite(ln)) return;
      var d = calcHaversineMeters(lat, lng, la, ln);
      if (d < bestD) {
        bestD = d;
        best = Object.assign({}, it, { distM: d });
      }
    });
    return best;
  }

  function findClosestFuelStation(cityHint, suburbHint) {
    var arr = Array.isArray(global.AZIMUTE_PRIME_POSTOS) ? global.AZIMUTE_PRIME_POSTOS : [];
    if (!arr.length) return null;
    var norm = function (s) {
      return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    };
    var cNorm = norm(cityHint || "belo horizonte");
    var sNorm = norm(suburbHint || "");
    var inCity = arr.filter(function (p) { return norm(p.cidade) === cNorm; });
    var pool = inCity.length ? inCity : arr;
    var inSuburb = sNorm ? pool.filter(function (p) { return norm(p.bairro).includes(sNorm) || sNorm.includes(norm(p.bairro)); }) : [];
    var pick = inSuburb[0] || pool[0];
    if (!pick) return null;
    return (pick.nomeFantasia || pick.razaoSocial) + " (" + (pick.bandeira || "Posto") + ") — " + (pick.enderecoCompleto || "") + ", " + (pick.bairro || "");
  }

  global.AzPinEnrichment = {
    hexToRgb: hexToRgb,
    getRelativeLuminance: getRelativeLuminance,
    calcContrastRatio: calcContrastRatio,
    isColorNearUsed: isColorNearUsed,
    resolveSmartDisplayColor: resolveSmartDisplayColor,
    renderPinLocationInfo: renderPinLocationInfo,
    resolvePinUnitLabel: resolvePinUnitLabel,
    findClosestPointFromList: findClosestPointFromList,
    findClosestFuelStation: findClosestFuelStation
  };
})(window);
