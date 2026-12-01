/* AZIMUTE v3.1.0 — www/js/modules/tac/tac-kml-export.js
 * Exportador e Importador KML 2.2 / KMZ (PKZIP STORE + Unzip STORE/DEFLATE puro JS,
 * com suporte a Alvos, Rotas, Traçados e Plantas Baixas GroundOverlay).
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

  function unescapeXml(str) {
    return String(str == null ? "" : str)
      .replace(/&apos;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&gt;/g, ">")
      .replace(/&lt;/g, "<")
      .replace(/&amp;/g, "&");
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

  function dataUrlToUint8(dataUrl) {
    const str = String(dataUrl || "");
    const m = str.match(/^data:([^;]+);base64,([\s\S]+)$/);
    if (!m) return null;
    const mime = m[1].toLowerCase();
    const ext = mime.includes("png") ? "png" : (mime.includes("webp") ? "webp" : "jpg");
    const bin = atob(m[2]);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return { mime: mime, ext: ext, bytes: out };
  }

  function uint8ToDataUrl(bytes, extOrMime) {
    const ext = String(extOrMime || "png").toLowerCase();
    const mime = ext.includes("/") ? ext : (ext.includes("jpg") || ext.includes("jpeg") ? "image/jpeg" : "image/png");
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return "data:" + mime + ";base64," + btoa(bin);
  }

  function computeFloorplanLatLonBox(fp) {
    const cLat = Number(fp.centerLat) || -19.9245;
    const cLng = Number(fp.centerLng) || -43.9352;
    const hw = Math.max(2, Number(fp.halfW_m) || 22);
    const hh = Math.max(2, Number(fp.halfH_m) || 16);
    const mPerLat = 111320;
    const mPerLng = Math.max(1000, 111320 * Math.cos((cLat * Math.PI) / 180));
    const dLat = hh / mPerLat;
    const dLng = hw / mPerLng;
    const rot = -((Number(fp.angleDeg) || 0) % 360);
    return {
      north: cLat + dLat,
      south: cLat - dLat,
      east: cLng + dLng,
      west: cLng - dLng,
      rotation: rot
    };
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
      floorplans: (tac.floorplans || []).filter(function (fp) { return fp && Number.isFinite(Number(fp.centerLat)) && Number.isFinite(Number(fp.centerLng)); }),
      droneTelemetry: droneTel
    };
  }

  function buildTacticalPackage(inputSnap, forKmzArchive) {
    const snap = inputSnap || collectCurrentTacticalSnapshot();
    const docName = escapeXml(snap.title || "AZIMUTE MISSAO");
    const extraZipFiles = [];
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

    const floorplans = Array.isArray(snap.floorplans) ? snap.floorplans : [];
    if (floorplans.length) {
      lines.push('    <Folder><name>Plantas Baixas (GroundOverlay)</name>');
      floorplans.forEach(function (fp, idx) {
        const box = computeFloorplanLatLonBox(fp);
        const alphaHex = Math.round(Math.max(0.1, Math.min(1, Number(fp.opacity) || 0.65)) * 255).toString(16).padStart(2, "0");
        const parsedBin = dataUrlToUint8(fp.dataUrl);
        let href = String(fp.dataUrl || "");
        if (forKmzArchive && parsedBin) {
          href = `files/floorplan_${idx + 1}.${parsedBin.ext}`;
          extraZipFiles.push({ name: href, bytes: parsedBin.bytes });
        }
        lines.push(
          `      <GroundOverlay>` +
          `<name>${escapeXml(fp.label || "PLANTA")}</name>` +
          `<color>${alphaHex}ffffff</color>` +
          `<Icon><href>${escapeXml(href)}</href></Icon>` +
          `<LatLonBox><north>${box.north.toFixed(7)}</north><south>${box.south.toFixed(7)}</south><east>${box.east.toFixed(7)}</east><west>${box.west.toFixed(7)}</west><rotation>${box.rotation.toFixed(2)}</rotation></LatLonBox>` +
          `</GroundOverlay>`
        );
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
    return { kml: lines.join("\n"), extraFiles: extraZipFiles };
  }

  function buildTacticalKml(inputSnap) {
    return buildTacticalPackage(inputSnap, false).kml;
  }

  /** Empacota múltiplos arquivos em ZIP STORE (KMZ válido offline sem dependências). */
  function buildKmzEntriesUint8(entriesInput) {
    const enc = new TextEncoder();
    const list = (Array.isArray(entriesInput) ? entriesInput : []).map(function (ent) {
      const nameBytes = enc.encode(String(ent.name || "file.bin"));
      const dataBytes = ent.bytes instanceof Uint8Array ? ent.bytes : enc.encode(String(ent.data || ""));
      return { nameBytes: nameBytes, dataBytes: dataBytes, crc: crc32(dataBytes) };
    });

    let offset = 0;
    const localChunks = [];
    const cdChunks = [];
    list.forEach(function (item) {
      const localLen = 30 + item.nameBytes.length;
      const lf = new Uint8Array(localLen + item.dataBytes.length);
      const dv = new DataView(lf.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(8, 0, true);
      dv.setUint32(14, item.crc, true);
      dv.setUint32(18, item.dataBytes.length, true);
      dv.setUint32(22, item.dataBytes.length, true);
      dv.setUint16(26, item.nameBytes.length, true);
      lf.set(item.nameBytes, 30);
      lf.set(item.dataBytes, localLen);
      localChunks.push(lf);

      const cd = new Uint8Array(46 + item.nameBytes.length);
      const cdv = new DataView(cd.buffer);
      cdv.setUint32(0, 0x02014b50, true);
      cdv.setUint16(4, 20, true);
      cdv.setUint16(6, 20, true);
      cdv.setUint32(16, item.crc, true);
      cdv.setUint32(20, item.dataBytes.length, true);
      cdv.setUint32(24, item.dataBytes.length, true);
      cdv.setUint16(28, item.nameBytes.length, true);
      cdv.setUint32(42, offset, true);
      cd.set(item.nameBytes, 46);
      cdChunks.push(cd);

      offset += lf.length;
    });

    const cdSize = cdChunks.reduce(function (s, c) { return s + c.length; }, 0);
    const eocd = new Uint8Array(22);
    const edv = new DataView(eocd.buffer);
    edv.setUint32(0, 0x06054b50, true);
    edv.setUint16(8, list.length, true);
    edv.setUint16(10, list.length, true);
    edv.setUint32(12, cdSize, true);
    edv.setUint32(16, offset, true);

    const out = new Uint8Array(offset + cdSize + 22);
    let pos = 0;
    localChunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
    cdChunks.forEach(function (c) { out.set(c, pos); pos += c.length; });
    out.set(eocd, pos);
    return out;
  }

  function buildKmzUint8(kmlText, extraFiles) {
    const entries = [{ name: "doc.kml", data: String(kmlText || "") }];
    if (Array.isArray(extraFiles)) {
      extraFiles.forEach(function (ef) { if (ef && ef.name && ef.bytes) entries.push(ef); });
    }
    return buildKmzEntriesUint8(entries);
  }

  async function inflateRawBytes(compBytes) {
    if (typeof global.DecompressionStream === "function") {
      const ds = new global.DecompressionStream("deflate-raw");
      const w = ds.writable.getWriter();
      w.write(compBytes);
      w.close();
      const buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    throw new Error("DecompressionStream deflate-raw indisponivel para KMZ compactado.");
  }

  async function parseKmzBytes(zipBytesInput) {
    const raw = zipBytesInput instanceof Uint8Array ? zipBytesInput : new Uint8Array(zipBytesInput || []);
    if (raw.length < 22) throw new Error("Arquivo KMZ invalido ou truncado.");
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    let eocdPos = -1;
    for (let i = raw.length - 22; i >= Math.max(0, raw.length - 65558); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocdPos = i; break; }
    }
    const entries = {};
    if (eocdPos >= 0) {
      const cdOffset = dv.getUint32(eocdPos + 16, true);
      const totalEntries = dv.getUint16(eocdPos + 10, true);
      let cur = cdOffset;
      const dec = new TextDecoder();
      for (let i = 0; i < totalEntries && cur + 46 <= raw.length; i++) {
        if (dv.getUint32(cur, true) !== 0x02014b50) break;
        const method = dv.getUint16(cur + 10, true);
        const compSize = dv.getUint32(cur + 20, true);
        const nameLen = dv.getUint16(cur + 28, true);
        const extraLen = dv.getUint16(cur + 30, true);
        const cmtLen = dv.getUint16(cur + 32, true);
        const lfOff = dv.getUint32(cur + 42, true);
        const name = dec.decode(raw.slice(cur + 46, cur + 46 + nameLen));
        cur += 46 + nameLen + extraLen + cmtLen;
        if (lfOff + 30 > raw.length || dv.getUint32(lfOff, true) !== 0x04034b50) continue;
        const lfNameLen = dv.getUint16(lfOff + 26, true);
        const lfExtraLen = dv.getUint16(lfOff + 28, true);
        const dataStart = lfOff + 30 + lfNameLen + lfExtraLen;
        const slice = raw.slice(dataStart, dataStart + compSize);
        if (method === 0) entries[name] = slice;
        else if (method === 8) entries[name] = await inflateRawBytes(slice);
      }
    }
    const kmlName = entries["doc.kml"] ? "doc.kml" : Object.keys(entries).find(function (k) { return /\.kml$/i.test(k); });
    if (!kmlName) throw new Error("Nenhum arquivo KML encontrado dentro do KMZ.");
    const kmlText = new TextDecoder().decode(entries[kmlName]);
    return parseKmlText(kmlText, entries);
  }

  function parseCoordsString(coordStr) {
    return String(coordStr || "").trim().split(/\s+/).map(function (tok) {
      const p = tok.split(",");
      const lng = parseFloat(p[0]);
      const lat = parseFloat(p[1]);
      return (Number.isFinite(lat) && Number.isFinite(lng)) ? [lng, lat] : null;
    }).filter(Boolean);
  }

  function parseKmlText(kmlStr, zipEntries) {
    const src = String(kmlStr || "");
    const filesMap = zipEntries || {};
    const pins = [];
    const routes = [];
    const floorplans = [];

    const pmMatches = src.matchAll(/<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi);
    let idx = 0;
    for (const m of pmMatches) {
      const body = m[1];
      const nM = body.match(/<name>([\s\S]*?)<\/name>/i);
      const name = unescapeXml(nM ? nM[1].trim() : ("PONTO " + (++idx)));
      const ptM = body.match(/<Point\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i);
      const lnM = body.match(/<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i);
      if (ptM) {
        const pts = parseCoordsString(ptM[1]);
        if (pts.length) {
          pins.push({ id: "kml_pin_" + (pins.length + 1), label: name, rawTitle: name, lng: pts[0][0], lat: pts[0][1], type: "custom" });
        }
      } else if (lnM) {
        const coords = parseCoordsString(lnM[1]);
        if (coords.length >= 2) {
          routes.push({ label: name, coords: coords });
        }
      }
    }

    const goMatches = src.matchAll(/<GroundOverlay\b[^>]*>([\s\S]*?)<\/GroundOverlay>/gi);
    for (const g of goMatches) {
      const body = g[1];
      const nM = body.match(/<name>([\s\S]*?)<\/name>/i);
      const hrefM = body.match(/<href>([\s\S]*?)<\/href>/i);
      const nBox = function (tag, def) {
        const tm = body.match(new RegExp("<" + tag + ">\\s*([-0-9.eE+]+)\\s*<\\/" + tag + ">", "i"));
        return tm ? parseFloat(tm[1]) : def;
      };
      const north = nBox("north", NaN), south = nBox("south", NaN), east = nBox("east", NaN), west = nBox("west", NaN);
      const rotation = nBox("rotation", 0);
      if (![north, south, east, west].every(Number.isFinite)) continue;
      const cLat = (north + south) / 2;
      const cLng = (east + west) / 2;
      const halfH_m = Math.max(4, Math.abs(north - south) * 0.5 * 111320);
      const halfW_m = Math.max(4, Math.abs(east - west) * 0.5 * 111320 * Math.cos((cLat * Math.PI) / 180));
      let dataUrl = hrefM ? unescapeXml(hrefM[1].trim()) : "";
      if (dataUrl && !dataUrl.startsWith("data:") && filesMap[dataUrl]) {
        const extMatch = dataUrl.match(/\.([a-zA-Z0-9]+)$/);
        dataUrl = uint8ToDataUrl(filesMap[dataUrl], extMatch ? extMatch[1] : "png");
      }
      floorplans.push({
        id: "kml_fp_" + (floorplans.length + 1),
        label: unescapeXml(nM ? nM[1].trim() : "PLANTA KMZ"),
        dataUrl: dataUrl,
        centerLat: Number(cLat.toFixed(7)),
        centerLng: Number(cLng.toFixed(7)),
        halfW_m: Number(halfW_m.toFixed(2)),
        halfH_m: Number(halfH_m.toFixed(2)),
        angleDeg: ((-rotation % 360) + 360) % 360,
        opacity: 0.68,
        locked: true,
        visible: true
      });
    }

    return { ok: true, pins: pins, routes: routes, floorplans: floorplans, kmlLength: src.length };
  }

  async function importMissionBytes(input, applyToMap) {
    let parsed = null;
    if (typeof input === "string") {
      parsed = parseKmlText(input, {});
    } else {
      const u8 = input instanceof Uint8Array ? input : new Uint8Array(input);
      if (u8.length >= 2 && u8[0] === 0x50 && u8[1] === 0x4b) {
        parsed = await parseKmzBytes(u8);
      } else {
        parsed = parseKmlText(new TextDecoder().decode(u8), {});
      }
    }
    if (applyToMap !== false && global.AzTac && global.AzTac.tac) {
      const tacApi = global.AzTac;
      const tac = tacApi.tac;
      if (Array.isArray(parsed.pins)) {
        parsed.pins.forEach(function (p) {
          if (typeof tacApi.upsertTacticalPin === "function") tacApi.upsertTacticalPin(p, true);
        });
      }
      if (Array.isArray(parsed.floorplans) && parsed.floorplans.length) {
        tac.floorplans = (tac.floorplans || []).concat(parsed.floorplans);
        if (tacApi._hooks && typeof tacApi._hooks.renderFloorplansOnMaps === "function") {
          tacApi._hooks.renderFloorplansOnMaps(false);
        }
      }
    }
    return parsed;
  }

  function exportMissionFile(format, customSnap) {
    const fmt = String(format || "kml").toLowerCase() === "kmz" ? "kmz" : "kml";
    const snap = customSnap || collectCurrentTacticalSnapshot();
    const count = (snap.pins?.length || 0) + (snap.breadcrumbs?.length || 0) + (snap.flags?.length || 0) + (snap.wasps?.length || 0) + (snap.floorplans?.length || 0) + (snap.droneTelemetry ? 1 : 0);
    if (count === 0 && typeof document !== "undefined") {
      if (global.AzTac && global.AzTac.showToast) {
        global.AzTac.showToast("Nenhum marcador ou rota no mapa para exportar.", 3000, true);
      }
      return { ok: false, count: 0 };
    }

    const pkg = buildTacticalPackage(snap, fmt === "kmz");
    const kml = pkg.kml;
    const bytes = fmt === "kmz" ? buildKmzUint8(kml, pkg.extraFiles) : new TextEncoder().encode(kml);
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

    return { ok: true, format: fmt, filename: filename, count: count, kmlLength: kml.length, byteLength: bytes.length, floorplansCount: (snap.floorplans || []).length };
  }

  global.AzKmlExport = {
    version: "3.1.0",
    hexToKmlAbgr: hexToKmlAbgr,
    buildTacticalKml: buildTacticalKml,
    buildTacticalPackage: buildTacticalPackage,
    buildKmzUint8: buildKmzUint8,
    buildKmzEntriesUint8: buildKmzEntriesUint8,
    parseKmzBytes: parseKmzBytes,
    parseKmlText: parseKmlText,
    importMissionBytes: importMissionBytes,
    exportMissionFile: exportMissionFile
  };
})(window);
