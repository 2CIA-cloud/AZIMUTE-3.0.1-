/* AZIMUTE v3.0.3 — www/js/modules/tac/tac-kml-export.js
 * Exportador KML 2.2 e KMZ (PKZIP STORE puro JS, zero dependencias) para DJI Pilot 2 / ATAK / Earth.
 */
(function (global) {
  "use strict";

  const CRC_TABLE = (function () {
    const tbl = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      tbl[i] = c >>> 0;
    }
    return tbl;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function escapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");
  }

  function hexToKmlAbgr(hex, alphaHex) {
    const a = (alphaHex || "ff").toLowerCase();
    const clean = String(hex || "#C5A869").replace("#", "").trim();
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      const rr = clean.slice(0, 2);
      const gg = clean.slice(2, 4);
      const bb = clean.slice(4, 6);
      return (a + bb + gg + rr).toLowerCase();
    }
    return a + "69a8c5";
  }

  function collectCurrentTacticalSnapshot() {
    const tacApi = global.AzTac || {};
    const tac = tacApi.tac || {};
    const droneTel = global.AzNexosBridge && global.AzNexosBridge.drone
      ? global.AzNexosBridge.drone.getLastTelemetry()
      : null;

    return {
      title: "AZIMUTE " + (tac.roomCode || "MISSAO"),
      pins: (tac.pins || []).filter(function (p) { return p && !p.isGhost && Number.isFinite(p.lat) && Number.isFinite(p.lng); }),
      flags: (tac.flags || []).filter(function (f) { return f && Number.isFinite(f.lat) && Number.isFinite(f.lng); }),
      wasps: (tac.waspItems || []).filter(function (w) { return w && Number.isFinite(w.lat) && Number.isFinite(w.lng); }),
      breadcrumbs: (tac.breadcrumbs || []).filter(function (c) { return c && Number.isFinite(c.lat) && Number.isFinite(c.lng); }),
      traces: (tac.terrainTraces || []).filter(function (tr) { return tr && Array.isArray(tr.coords) && tr.coords.length >= 2; }),
      droneTelemetry: droneTel
    };
  }

  function buildTacticalKml(inputSnap) {
    const snap = inputSnap || collectCurrentTacticalSnapshot();
    const docName = escapeXml(snap.title || "AZIMUTE MISSAO");
    const lines = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<kml xmlns="http://www.opengis.net/kml/2.2">',
      '  <Document>',
      `    <name>${docName}</name>`,
      '    <Style id="azPinRed"><IconStyle><color>ff4444ef</color><scale>1.15</scale></IconStyle></Style>',
      '    <Style id="azPinGold"><IconStyle><color>ff69a8c5</color><scale>1.1</scale></IconStyle></Style>',
      '    <Style id="azRouteLine"><LineStyle><color>fff8bd38</color><width>4</width></LineStyle></Style>',
      '    <Style id="azTraceLine"><LineStyle><color>ff0bb5f5</color><width>3</width></LineStyle></Style>'
    ];

    const pins = Array.isArray(snap.pins) ? snap.pins : [];
    if (pins.length) {
      lines.push('    <Folder><name>Alvos e Marcadores</name>');
      pins.forEach(function (p) {
        const name = escapeXml(p.rawTitle || p.label || "PIN");
        const desc = escapeXml("Tipo: " + (p.type || "custom") + (p.iconId ? " | Icone: " + p.iconId : ""));
        const styleId = (p.type === "gpe" || p.colorHex === "#EF4444") ? "#azPinRed" : "#azPinGold";
        lines.push(`      <Placemark><name>${name}</name><description>${desc}</description><styleUrl>${styleId}</styleUrl><Point><coordinates>${Number(p.lng).toFixed(6)},${Number(p.lat).toFixed(6)},0</coordinates></Point></Placemark>`);
      });
      lines.push('    </Folder>');
    }

    const flags = Array.isArray(snap.flags) ? snap.flags : [];
    const wasps = Array.isArray(snap.wasps) ? snap.wasps : [];
    if (flags.length || wasps.length) {
      lines.push('    <Folder><name>Bandeiras e WASP</name>');
      flags.forEach(function (f) {
        lines.push(`      <Placemark><name>${escapeXml(f.label || "BANDEIRA")}</name><styleUrl>#azPinGold</styleUrl><Point><coordinates>${Number(f.lng).toFixed(6)},${Number(f.lat).toFixed(6)},0</coordinates></Point></Placemark>`);
      });
      wasps.forEach(function (w) {
        const wName = escapeXml((w.code || "WASP") + (w.state ? " (" + w.state + ")" : ""));
        lines.push(`      <Placemark><name>${wName}</name><description>${escapeXml(w.note || "")}</description><styleUrl>#azPinRed</styleUrl><Point><coordinates>${Number(w.lng).toFixed(6)},${Number(w.lat).toFixed(6)},0</coordinates></Point></Placemark>`);
      });
      lines.push('    </Folder>');
    }

    const crumbs = Array.isArray(snap.breadcrumbs) ? snap.breadcrumbs : [];
    if (crumbs.length) {
      lines.push('    <Folder><name>Rota e Waypoints Pilot 2</name>');
      crumbs.forEach(function (pt, idx) {
        lines.push(`      <Placemark><name>WP M${idx + 1}</name><styleUrl>#azPinGold</styleUrl><Point><coordinates>${Number(pt.lng).toFixed(6)},${Number(pt.lat).toFixed(6)},0</coordinates></Point></Placemark>`);
      });
      if (crumbs.length >= 2) {
        const coordText = crumbs.map(function (pt) { return `${Number(pt.lng).toFixed(6)},${Number(pt.lat).toFixed(6)},0`; }).join(" ");
        lines.push(`      <Placemark><name>Rota Tática</name><styleUrl>#azRouteLine</styleUrl><LineString><tessellate>1</tessellate><coordinates>${coordText}</coordinates></LineString></Placemark>`);
      }
      lines.push('    </Folder>');
    }

    const traces = Array.isArray(snap.traces) ? snap.traces : [];
    if (traces.length) {
      lines.push('    <Folder><name>Traçados de Terreno</name>');
      traces.forEach(function (tr) {
        const coordText = tr.coords.map(function (c) { return `${Number(c[0]).toFixed(6)},${Number(c[1]).toFixed(6)},0`; }).join(" ");
        lines.push(`      <Placemark><name>${escapeXml(tr.label || tr.kind || "TRACADO")}</name><styleUrl>#azTraceLine</styleUrl><LineString><tessellate>1</tessellate><coordinates>${coordText}</coordinates></LineString></Placemark>`);
      });
      lines.push('    </Folder>');
    }

    const dt = snap.droneTelemetry;
    if (dt && Number.isFinite(dt.lat) && Number.isFinite(dt.lng)) {
      lines.push('    <Folder><name>Aeronave M3E e Alvo LRF</name>');
      const dAlt = Number.isFinite(dt.relAltM) ? dt.relAltM : 0;
      lines.push(`      <Placemark><name>${escapeXml(dt.model || "DJI M3E")}</name><styleUrl>#azPinGold</styleUrl><Point><coordinates>${Number(dt.lng).toFixed(6)},${Number(dt.lat).toFixed(6)},${dAlt.toFixed(1)}</coordinates></Point></Placemark>`);
      if (dt.lrfTarget && Number.isFinite(dt.lrfTarget.lat) && Number.isFinite(dt.lrfTarget.lng)) {
        lines.push(`      <Placemark><name>ALVO LRF DRONE</name><styleUrl>#azPinRed</styleUrl><Point><coordinates>${Number(dt.lrfTarget.lng).toFixed(6)},${Number(dt.lrfTarget.lat).toFixed(6)},0</coordinates></Point></Placemark>`);
      }
      lines.push('    </Folder>');
    }

    lines.push('  </Document>');
    lines.push('</kml>');
    return lines.join("\n");
  }

  /** Empacota doc.kml em ZIP STORE (KMZ valido offline sem bibliotecas externas). */
  function buildKmzUint8(kmlText) {
    const nameBytes = new TextEncoder().encode("doc.kml");
    const dataBytes = new TextEncoder().encode(String(kmlText || ""));
    const crc = crc32(dataBytes);
    const localLen = 30 + nameBytes.length;
    const centralLen = 46 + nameBytes.length;
    const totalLen = localLen + dataBytes.length + centralLen + 22;
    const out = new Uint8Array(totalLen);
    const dv = new DataView(out.buffer);

    // Local File Header
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(8, 0, true); // method 0 = STORE
    dv.setUint32(14, crc, true);
    dv.setUint32(18, dataBytes.length, true);
    dv.setUint32(22, dataBytes.length, true);
    dv.setUint16(26, nameBytes.length, true);
    out.set(nameBytes, 30);
    out.set(dataBytes, localLen);

    // Central Directory Header
    const cdOff = localLen + dataBytes.length;
    dv.setUint32(cdOff, 0x02014b50, true);
    dv.setUint16(cdOff + 4, 20, true);
    dv.setUint16(cdOff + 6, 20, true);
    dv.setUint32(cdOff + 16, crc, true);
    dv.setUint32(cdOff + 20, dataBytes.length, true);
    dv.setUint32(cdOff + 24, dataBytes.length, true);
    dv.setUint16(cdOff + 28, nameBytes.length, true);
    dv.setUint32(cdOff + 42, 0, true);
    out.set(nameBytes, cdOff + 46);

    // End of Central Directory
    const eocdOff = cdOff + centralLen;
    dv.setUint32(eocdOff, 0x06054b50, true);
    dv.setUint16(eocdOff + 8, 1, true);
    dv.setUint16(eocdOff + 10, 1, true);
    dv.setUint32(eocdOff + 12, centralLen, true);
    dv.setUint32(eocdOff + 16, cdOff, true);

    return out;
  }

  function exportMissionFile(format, customSnap) {
    const fmt = String(format || "kml").toLowerCase() === "kmz" ? "kmz" : "kml";
    const snap = customSnap || collectCurrentTacticalSnapshot();
    const count = (snap.pins?.length || 0) + (snap.breadcrumbs?.length || 0) + (snap.flags?.length || 0) + (snap.wasps?.length || 0) + (snap.droneTelemetry ? 1 : 0);
    if (count === 0 && typeof document !== "undefined") {
      if (global.AzTac && global.AzTac.showToast) {
        global.AzTac.showToast("Nenhum marcador ou rota no mapa para exportar.", 3000, true);
      }
      return { ok: false, count: 0 };
    }

    const kml = buildTacticalKml(snap);
    const bytes = fmt === "kmz" ? buildKmzUint8(kml) : new TextEncoder().encode(kml);
    const mime = fmt === "kmz" ? "application/vnd.google-earth.kmz" : "application/vnd.google-earth.kml+xml";
    const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 12);
    const filename = "azimute-pilot2-" + stamp + "." + fmt;

    if (typeof document !== "undefined" && typeof Blob !== "undefined" && typeof URL !== "undefined") {
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { try { URL.revokeObjectURL(url); } catch (_) {} }, 1500);
      if (global.AzTac && global.AzTac.showToast) {
        global.AzTac.showToast("Arquivo " + fmt.toUpperCase() + " exportado (" + filename + ") para DJI Pilot 2.");
      }
    }

    return { ok: true, format: fmt, filename: filename, count: count, kmlLength: kml.length, byteLength: bytes.length };
  }

  global.AzKmlExport = {
    version: "3.0.3",
    hexToKmlAbgr: hexToKmlAbgr,
    buildTacticalKml: buildTacticalKml,
    buildKmzUint8: buildKmzUint8,
    exportMissionFile: exportMissionFile
  };
})(window);
