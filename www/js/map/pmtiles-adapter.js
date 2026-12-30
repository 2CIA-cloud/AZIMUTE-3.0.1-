/* ==========================================================================
   AZIMUTE v3.0.1 — www/js/map/pmtiles-adapter.js
   Leitor puro JS de arquivos PMTiles v3 (locais File/IndexedDB ou HTTP Range).
   Zero dependências externas; usa DecompressionStream("gzip") nativo + BigInt Hilbert.
   ========================================================================== */
(function (global) {
  "use strict";

  const DB_NAME = "az_pmtiles_db_v1";
  const STORE_NAME = "archives";
  const COMP_NONE = 1;
  const COMP_GZIP = 2;

  const localRegistry = new Map();
  let protocolBound = false;

  /* -------------------- Matematica Hilbert v3 (BigInt segura ate Z=22) -------------------- */
  function rotateHilbert(n, x, y, rx, ry) {
    if (ry === 0n) {
      if (rx === 1n) {
        x = (n - 1n) - x;
        y = (n - 1n) - y;
      }
      return [y, x];
    }
    return [x, y];
  }

  function zxyToTileId(z, x, y) {
    const zi = BigInt(z);
    if (zi === 0n) return 0;
    const base = ((1n << (2n * zi)) - 1n) / 3n;
    const n = 1n << zi;
    let xi = BigInt(x);
    let yi = BigInt(y);
    let d = 0n;
    for (let s = n >> 1n; s > 0n; s >>= 1n) {
      const rx = (xi & s) > 0n ? 1n : 0n;
      const ry = (yi & s) > 0n ? 1n : 0n;
      d += s * s * ((3n * rx) ^ ry);
      const rot = rotateHilbert(n, xi, yi, rx, ry);
      xi = rot[0];
      yi = rot[1];
    }
    return Number(base + d);
  }

  function readVarint(bytes, state) {
    let val = 0;
    let shift = 0;
    while (state.pos < bytes.length) {
      const b = bytes[state.pos++];
      val += (b & 0x7f) * Math.pow(2, shift);
      if ((b & 0x80) === 0) return val;
      shift += 7;
    }
    return val;
  }

  function readUint64LE(dv, offset) {
    const lo = dv.getUint32(offset, true);
    const hi = dv.getUint32(offset + 4, true);
    return hi * 4294967296 + lo;
  }

  function parseHeader(bufBytes) {
    const bytes = bufBytes instanceof Uint8Array ? bufBytes : new Uint8Array(bufBytes);
    if (bytes.length < 127) throw new Error("PMTiles header menor que 127 bytes");
    const magic = String.fromCharCode(bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6]);
    if (magic !== "PMTiles") throw new Error("Arquivo inválido: assinatura PMTiles ausente");
    const version = bytes[7];
    if (version !== 3) throw new Error("Versão PMTiles não suportada: v" + version);

    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    return {
      version: version,
      rootDirOffset: readUint64LE(dv, 8),
      rootDirLength: readUint64LE(dv, 16),
      metadataOffset: readUint64LE(dv, 24),
      metadataLength: readUint64LE(dv, 32),
      leafDirsOffset: readUint64LE(dv, 40),
      leafDirsLength: readUint64LE(dv, 48),
      tileDataOffset: readUint64LE(dv, 56),
      tileDataLength: readUint64LE(dv, 64),
      internalCompression: bytes[97],
      tileCompression: bytes[98],
      tileType: bytes[99],
      minZoom: bytes[100],
      maxZoom: bytes[101]
    };
  }

  function parseDirectory(bytes) {
    const state = { pos: 0 };
    const n = readVarint(bytes, state);
    const entries = new Array(n);

    let lastId = 0;
    for (let i = 0; i < n; i++) {
      lastId += readVarint(bytes, state);
      entries[i] = { tileId: lastId, offset: 0, length: 0, runLength: 0 };
    }
    for (let i = 0; i < n; i++) entries[i].runLength = readVarint(bytes, state);
    for (let i = 0; i < n; i++) entries[i].length = readVarint(bytes, state);
    for (let i = 0; i < n; i++) {
      const rawOff = readVarint(bytes, state);
      if (rawOff === 0 && i > 0) {
        entries[i].offset = entries[i - 1].offset + entries[i - 1].length;
      } else {
        entries[i].offset = rawOff > 0 ? rawOff - 1 : 0;
      }
    }
    return entries;
  }

  function findTileEntry(entries, tileId) {
    let lo = 0;
    let hi = entries.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const e = entries[mid];
      if (tileId < e.tileId) {
        hi = mid - 1;
      } else if (e.runLength === 0) {
        if (mid + 1 < entries.length && tileId >= entries[mid + 1].tileId) lo = mid + 1;
        else return e;
      } else if (tileId >= e.tileId + e.runLength) {
        lo = mid + 1;
      } else {
        return e;
      }
    }
    return null;
  }

  async function decompressBytes(bytes, compression) {
    if (!bytes || !bytes.length) return bytes;
    if (compression === COMP_NONE || !compression) return bytes;
    if (compression === COMP_GZIP) {
      if (typeof global.azCustomGunzip === "function") return global.azCustomGunzip(bytes);
      if (typeof DecompressionStream !== "undefined") {
        const ds = new DecompressionStream("gzip");
        const stream = new Blob([bytes]).stream().pipeThrough(ds);
        const ab = await new Response(stream).arrayBuffer();
        return new Uint8Array(ab);
      }
      throw new Error("Navegador sem suporte para gzip PMTiles.");
    }
    if (compression === COMP_BROTLI) {
      if (typeof global.azCustomBrotli === "function") return global.azCustomBrotli(bytes);
      if (typeof DecompressionStream !== "undefined") {
        try {
          const ds = new DecompressionStream("br");
          const stream = new Blob([bytes]).stream().pipeThrough(ds);
          const ab = await new Response(stream).arrayBuffer();
          return new Uint8Array(ab);
        } catch (_) {}
      }
      throw new Error("PMTiles comprimido em Brotli nao suportado offline neste aparelho.");
    }
    if (compression === COMP_ZSTD) {
      if (typeof global.azCustomZstd === "function") return global.azCustomZstd(bytes);
      throw new Error("PMTiles comprimido em Zstd nao suportado offline neste aparelho.");
    }
    return bytes;
  }

  function createRangeReader(source) {
    if (source && typeof source.slice === "function") {
      return async function readBlobRange(offset, length) {
        const ab = await source.slice(offset, offset + length).arrayBuffer();
        return new Uint8Array(ab);
      };
    }
    if (typeof source === "string") {
      return async function readHttpRange(offset, length) {
        const end = offset + length - 1;
        const ctrl = typeof global.AbortController === "function" ? new global.AbortController() : null;
        const timer = ctrl ? setTimeout(function () { try { ctrl.abort(); } catch (_) {} }, 8000) : null;
        try {
          const res = await fetch(source, {
            headers: { Range: `bytes=${offset}-${end}` },
            signal: ctrl ? ctrl.signal : undefined
          });
          if (!res.ok) throw new Error("HTTP Range falhou: " + res.status);
          if (res.status !== 206) {
            const cLen = Number(res.headers && res.headers.get && res.headers.get("content-length"));
            if (!Number.isFinite(cLen) || cLen > Math.max(262144, length * 3)) {
              throw new Error("Servidor ignorou HTTP 206 Range (status " + res.status + ").");
            }
          }
          return new Uint8Array(await res.arrayBuffer());
        } finally {
          if (timer) clearTimeout(timer);
        }
      };
    }
    if (source && typeof source.readRange === "function") {
      return source.readRange;
    }
    throw new Error("Fonte PMTiles inválida");
  }

  async function openArchive(source, metaName) {
    const readRange = createRangeReader(source);
    const headBytes = await readRange(0, 16384);
    const header = parseHeader(headBytes.subarray(0, 127));

    const rootRaw = (header.rootDirOffset + header.rootDirLength <= headBytes.length)
      ? headBytes.subarray(header.rootDirOffset, header.rootDirOffset + header.rootDirLength)
      : await readRange(header.rootDirOffset, header.rootDirLength);
    const rootDec = await decompressBytes(rootRaw, header.internalCompression);
    const rootEntries = parseDirectory(rootDec);

    let metadata = {};
    if (header.metadataLength > 0 && header.metadataLength < 512000) {
      try {
        const metaRaw = (header.metadataOffset + header.metadataLength <= headBytes.length)
          ? headBytes.subarray(header.metadataOffset, header.metadataOffset + header.metadataLength)
          : await readRange(header.metadataOffset, header.metadataLength);
        const metaDec = await decompressBytes(metaRaw, header.internalCompression);
        metadata = JSON.parse(new TextDecoder().decode(metaDec));
      } catch (_) {}
    }

    const leafCache = new Map();

    async function getTileBytes(z, x, y) {
      if (z < header.minZoom || z > header.maxZoom) return null;
      const tid = zxyToTileId(z, x, y);
      let entry = findTileEntry(rootEntries, tid);
      let guard = 0;
      while (entry && entry.runLength === 0 && guard < 3) {
        guard++;
        const leafKey = entry.offset + ":" + entry.length;
        let leafEntries = leafCache.get(leafKey);
        if (!leafEntries) {
          const leafRaw = await readRange(header.leafDirsOffset + entry.offset, entry.length);
          const leafDec = await decompressBytes(leafRaw, header.internalCompression);
          leafEntries = parseDirectory(leafDec);
          leafCache.set(leafKey, leafEntries);
        }
        entry = findTileEntry(leafEntries, tid);
      }
      if (!entry || entry.runLength === 0 || entry.length <= 0) return null;
      const rawTile = await readRange(header.tileDataOffset + entry.offset, entry.length);
      return await decompressBytes(rawTile, header.tileCompression);
    }

    return {
      name: metaName || metadata.name || "mapa.pmtiles",
      header: header,
      metadata: metadata,
      blob: (source && typeof source.slice === "function") ? source : null,
      getTileBytes: getTileBytes
    };
  }

  /* -------------------- Persistencia IndexedDB -------------------- */
  function openIdb() {
    return new Promise(function (resolve, reject) {
      if (typeof indexedDB === "undefined") { reject(new Error("IndexedDB indisponível")); return; }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function () {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: "id" });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error); };
    });
  }

  async function saveArchiveIdb(id, name, blob) {
    if (!blob) return false;
    try {
      const db = await openIdb();
      await new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put({ id: id, name: name, blob: blob, savedAt: Date.now() });
        tx.oncomplete = resolve;
        tx.onerror = reject;
      });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function restoreArchivesFromIdb() {
    try {
      const db = await openIdb();
      const rows = await new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).getAll();
        req.onsuccess = function () { resolve(req.result || []); };
        req.onerror = reject;
      });
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (r && r.id && r.blob && !localRegistry.has(r.id)) {
          try {
            const arch = await openArchive(r.blob, r.name);
            localRegistry.set(r.id, arch);
          } catch (_) {}
        }
      }
      return Array.from(localRegistry.keys());
    } catch (_) {
      return [];
    }
  }

  async function clearSavedArchives() {
    localRegistry.clear();
    try {
      const db = await openIdb();
      await new Promise(function (resolve, reject) {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = resolve;
        tx.onerror = reject;
      });
    } catch (_) {}
  }

  /* -------------------- Protocolo MapLibre -------------------- */
  function parsePmtilesUrl(url) {
    const clean = String(url || "").replace(/^pmtiles:\/\//, "");
    const m = clean.match(/^(.+)\/(\d+)\/(\d+)\/(\d+)$/);
    if (!m) return null;
    return { base: m[1], z: parseInt(m[2], 10), x: parseInt(m[3], 10), y: parseInt(m[4], 10) };
  }

  function registerMapLibreProtocol(maplibreglRef) {
    const ml = maplibreglRef || global.maplibregl;
    if (!ml || typeof ml.addProtocol !== "function" || protocolBound) return false;
    protocolBound = true;

    ml.addProtocol("pmtiles", async function (params) {
      const parsed = parsePmtilesUrl(params && params.url);
      if (!parsed) return { data: new ArrayBuffer(0) };

      let archive = null;
      if (parsed.base.indexOf("local/") === 0) {
        const id = parsed.base.slice(6);
        archive = localRegistry.get(id) || null;
      } else {
        archive = localRegistry.get(parsed.base) || null;
        if (!archive) {
          archive = await openArchive(parsed.base, parsed.base);
          localRegistry.set(parsed.base, archive);
        }
      }
      if (!archive) return { data: new ArrayBuffer(0) };

      const tileBytes = await archive.getTileBytes(parsed.z, parsed.x, parsed.y);
      if (!tileBytes) return { data: new ArrayBuffer(0) };
      return { data: tileBytes.buffer.slice(tileBytes.byteOffset, tileBytes.byteOffset + tileBytes.byteLength) };
    });
    return true;
  }

  function applyArchiveToMap(m, archiveId) {
    const arch = localRegistry.get(archiveId);
    if (!m || !arch || typeof m.getStyle !== "function") return false;
    registerMapLibreProtocol();

    const srcId = "az-pmtiles-src-" + archiveId;
    const isVector = arch.header.tileType === 1;
    const urlTpl = `pmtiles://local/${archiveId}/{z}/{x}/{y}`;

    if (!m.getSource(srcId)) {
      m.addSource(srcId, {
        type: isVector ? "vector" : "raster",
        tiles: [urlTpl],
        minzoom: arch.header.minZoom || 0,
        maxzoom: arch.header.maxZoom || 18,
        tileSize: isVector ? 512 : 256
      });
    }

    const st = m.getStyle() || {};
    const firstSymbol = (st.layers || []).find(function (l) { return l.type === "symbol"; });
    const beforeId = firstSymbol ? firstSymbol.id : undefined;

    if (!isVector) {
      const layerId = "az-pmtiles-raster-" + archiveId;
      if (!m.getLayer(layerId)) {
        m.addLayer({ id: layerId, type: "raster", source: srcId, paint: { "raster-opacity": 0.94 } }, beforeId);
      }
    } else {
      const vLayers = Array.isArray(arch.metadata && arch.metadata.vector_layers) ? arch.metadata.vector_layers : [];
      const roadLayer = vLayers.find(function (l) { return /road|street|transport|via|logradouro/i.test(l.id); });
      const numLayer = vLayers.find(function (l) { return /house|num|addr|endereco/i.test(l.id); });
      if (roadLayer && !m.getLayer("az-pmtiles-roads-" + archiveId)) {
        m.addLayer({
          id: "az-pmtiles-roads-" + archiveId,
          type: "line",
          source: srcId,
          "source-layer": roadLayer.id,
          paint: { "line-color": "#C5A869", "line-width": 1.6, "line-opacity": 0.72 }
        }, beforeId);
      }
      if (numLayer && !m.getLayer("az-pmtiles-num-" + archiveId)) {
        m.addLayer({
          id: "az-pmtiles-num-" + archiveId,
          type: "symbol",
          source: srcId,
          "source-layer": numLayer.id,
          minzoom: 16,
          layout: {
            "text-field": ["to-string", ["coalesce", ["get", "housenumber"], ["get", "numero"], ["get", "num"], ""]],
            "text-size": 11,
            "text-allow-overlap": false
          },
          paint: { "text-color": "#FDE68A", "text-halo-color": "#0D0D0D", "text-halo-width": 1.6 }
        });
      }
    }
    return true;
  }

  async function importLocalFile(file) {
    if (!file) return null;
    const id = "pm_" + file.name.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 28);
    const arch = await openArchive(file, file.name);
    localRegistry.set(id, arch);
    await saveArchiveIdb(id, file.name, file);
    if (global.azGeoMap && typeof global.azGeoMap.getStyle === "function") {
      applyArchiveToMap(global.azGeoMap, id);
    }
    updateStatusBadge();
    return { id: id, name: arch.name, header: arch.header, metadata: arch.metadata };
  }

  function updateStatusBadge() {
    const el = document.getElementById("azPmtilesStatusBadge");
    const listBox = document.getElementById("azPmtilesListBox");
    const list = Array.from(localRegistry.entries());
    if (el) {
      el.textContent = list.length
        ? (list.length === 1
            ? `Offline PMTiles: ${list[0][1].name} (Z${list[0][1].header.minZoom}-${list[0][1].header.maxZoom})`
            : `Offline PMTiles: ${list.length} arquivos regionais carregados`)
        : "Nenhum .pmtiles offline";
    }
    if (listBox) {
      if (!list.length) {
        listBox.innerHTML = '<div class="text-[12px] font-mono text-gray-400">Nenhum pacote regional (.pmtiles) importado.</div>';
      } else {
        listBox.innerHTML = list.map(function (pair) {
          const id = pair[0];
          const arch = pair[1];
          const typ = arch.header.tileType === 1 ? "Vetor MVT" : "Raster";
          return '<div class="flex items-center justify-between gap-2 bg-pmmg-card border border-pmmg-border rounded-xl px-3 py-2 text-[12px] font-mono">'
            + '<div class="min-w-0 truncate"><strong class="text-pmmg-khaki">' + String(arch.name).replace(/</g, "&lt;") + '</strong>'
            + '<span class="block text-[12px] text-gray-400">' + typ + ' • Z' + arch.header.minZoom + '-Z' + arch.header.maxZoom + '</span></div>'
            + '<button type="button" data-remove-pmtiles="' + String(id).replace(/"/g, "") + '" class="min-h-[44px] min-w-[44px] px-3 rounded-lg bg-pmmg-black border border-red-500/45 text-red-400 text-[12px] font-bold uppercase shrink-0">Remover</button>'
            + '</div>';
        }).join("");
        listBox.querySelectorAll("[data-remove-pmtiles]").forEach(function (btn) {
          btn.addEventListener("click", function () {
            removeArchive(btn.getAttribute("data-remove-pmtiles"));
          });
        });
      }
    }
  }

  async function removeArchive(id) {
    if (!id) return false;
    localRegistry.delete(id);
    try {
      const db = await openIdb();
      await new Promise(function (resolve) {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(id);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) {}
    updateStatusBadge();
    return true;
  }

  function bindUi() {
    const btn = document.getElementById("azPmtilesImportBtn");
    const inp = document.getElementById("azPmtilesFileInput");
    const clr = document.getElementById("azPmtilesClearBtn");
    if (btn && inp && !btn._azBound) {
      btn._azBound = true;
      btn.addEventListener("click", async function () {
        const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
        const isNative = Boolean(global.Capacitor && typeof global.Capacitor.isNativePlatform === "function" && global.Capacitor.isNativePlatform());
        if (isNative && plug && typeof plug.importPmtilesFromPicker === "function") {
          try {
            const res = await plug.importPmtilesFromPicker();
            if (res && res.imported) {
              const arch = await openNativeFilesDirArchive("bh-rmbh.pmtiles", "az-bh-rmbh");
              if (arch && global.azGeoMap) applyArchiveToMap(global.azGeoMap, "az-bh-rmbh");
              if (global.AzMapOffline && typeof global.AzMapOffline.syncSettingsUi === "function") {
                global.AzMapOffline.syncSettingsUi();
              }
              if (typeof global.azShowToast === "function") {
                global.azShowToast("PMTiles nativo importado: bh-rmbh.pmtiles");
              }
            }
          } catch (err) {
            if (typeof global.azShowToast === "function") global.azShowToast("Erro ao importar PMTiles: " + (err && err.message ? err.message : "falha"));
          }
          return;
        }
        inp.click();
      });
      inp.addEventListener("change", async function () {
        const f = inp.files && inp.files[0];
        if (!f) return;
        try {
          const info = await importLocalFile(f);
          if (info && typeof global.azShowToast === "function") {
            global.azShowToast(`PMTiles carregado: ${info.name}`);
          }
        } catch (err) {
          if (typeof global.azShowToast === "function") global.azShowToast("Erro ao ler PMTiles: " + err.message);
        }
        inp.value = "";
      });
    }
    if (clr && !clr._azBound) {
      clr._azBound = true;
      clr.addEventListener("click", async function () {
        const m = global.azGeoMap;
        Array.from(localRegistry.keys()).forEach(function (id) {
          if (m && typeof m.getStyle === "function") {
            ["az-pmtiles-raster-", "az-pmtiles-roads-", "az-pmtiles-num-"].forEach(function (pfx) {
              try { if (m.getLayer(pfx + id)) m.removeLayer(pfx + id); } catch (_) {}
            });
            try { if (m.getSource("az-pmtiles-src-" + id)) m.removeSource("az-pmtiles-src-" + id); } catch (_) {}
          }
        });
        await clearSavedArchives();
        updateStatusBadge();
      });
    }
    updateStatusBadge();
  }

  async function openNativeFilesDirArchive(fileName, id) {
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (!plug || typeof plug.getOfflineMapPackStatus !== "function" || typeof plug.readPmtilesRange !== "function") {
      return null;
    }
    try {
      const st = await plug.getOfflineMapPackStatus();
      if (!st || !st.exists || !st.sizeBytes) return null;
      const safeName = String(fileName || "bh-rmbh.pmtiles");
      const nativeSource = {
        readRange: async function (offset, length) {
          const res = await plug.readPmtilesRange({ fileName: safeName, offset: Number(offset) || 0, length: Number(length) || 0 });
          const b64 = res && res.data ? String(res.data) : "";
          const bin = atob(b64);
          const out = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
          return out;
        }
      };
      const key = id || "az-bh-rmbh";
      localRegistry.delete(key);
      const arch = await openArchive(nativeSource, safeName);
      arch.size = Number(st.sizeBytes) || 0;
      localRegistry.set(key, arch);
      updateStatusBadge();
      return arch;
    } catch (_) {
      return null;
    }
  }

  if (global.AzRuntime && global.AzRuntime.events) {
    global.AzRuntime.events.on("map:core_ready", function (ev) {
      if (!ev || !ev.map) return;
      registerMapLibreProtocol();
      Promise.all([
        restoreArchivesFromIdb(),
        openNativeFilesDirArchive("bh-rmbh.pmtiles", "az-bh-rmbh")
      ]).then(function (res) {
        const ids = Array.isArray(res[0]) ? res[0] : [];
        if (res[1] && !ids.includes("az-bh-rmbh")) ids.push("az-bh-rmbh");
        ids.forEach(function (id) { applyArchiveToMap(ev.map, id); });
        updateStatusBadge();
        if (global.AzMapOffline && typeof global.AzMapOffline.syncSettingsUi === "function") {
          global.AzMapOffline.syncSettingsUi();
        }
      });
      ev.map.on("style.load", function () {
        Array.from(localRegistry.keys()).forEach(function (id) { applyArchiveToMap(ev.map, id); });
      });
    });
  }

  global.AzPmtiles = {
    version: "3.0.3",
    zxyToTileId: zxyToTileId,
    parseHeader: parseHeader,
    parseDirectory: parseDirectory,
    findTileEntry: findTileEntry,
    openArchive: openArchive,
    openNativeFilesDirArchive: openNativeFilesDirArchive,
    importLocalFile: importLocalFile,
    removeArchive: removeArchive,
    clearSavedArchives: clearSavedArchives,
    registerMapLibreProtocol: registerMapLibreProtocol,
    applyArchiveToMap: applyArchiveToMap,
    updateStatusBadge: updateStatusBadge,
    bindUi: bindUi,
    listLoaded: function () { return Array.from(localRegistry.keys()); },
    listArchivesMeta: function () {
      return Array.from(localRegistry.entries()).map(function (pair) {
        const a = pair[1] || {};
        return { id: pair[0], name: a.name || pair[0], size: Number(a.size) || 0, header: a.header || null };
      });
    }
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(window);
