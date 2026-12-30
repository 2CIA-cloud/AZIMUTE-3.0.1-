/**
 * AZIMUTE - Pacotes Vetoriais Offline (.azmap.json / KML / KMZ)
 * Arquitetura de camadas vetoriais leves sobre mapa base regional unico.
 */
(function (global) {
  'use strict';

  var SCHEMA_VERSION = 'azmap-v1';
  var IDB_STORE_PACKAGES = 'packages';
  var IDB_STORE_STATE = 'app_state';
  var IDB_PREFIX = 'azmap:';
  var STATE_KEY = 'azmap_state_v1';
  var SOURCE_PREFIX = 'az-azmap-src-';
  var DEFAULT_COLOR = '#C5A869';

  var _state = {
    enabled: {},
    opacity: {}
  };
  var _packsCache = [];
  var _initialized = false;
  var _popoverOpen = false;
  var _boundMap = null;

  function sanitizeText(str, maxLen) {
    var s = String(str == null ? '' : str);
    s = s.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, ' ');
    s = s.replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, ' ');
    s = s.replace(/on\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, ' ');
    s = s.replace(/<[^>]+>/g, ' ');
    s = s.replace(/javascript:/gi, '');
    s = s.replace(/\s+/g, ' ').trim();
    if (maxLen && s.length > maxLen) s = s.slice(0, maxLen).trim();
    return s;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function slugId(raw) {
    var s = String(raw || 'pacote').toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    return (s || 'pacote') + '-' + Math.random().toString(36).slice(2, 7);
  }

  async function computeSha256(text) {
    try {
      if (global.crypto && global.crypto.subtle && global.TextEncoder) {
        var buf = new global.TextEncoder().encode(String(text || ''));
        var hash = await global.crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(hash))
          .map(function (b) { return b.toString(16).padStart(2, '0'); })
          .join('');
      }
    } catch (_) {}
    var h = 2166136261;
    var s = String(text || '');
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return 'fnv1a-' + (h >>> 0).toString(16);
  }

  function computeBbox(features) {
    var minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    function scanCoord(c) {
      if (!Array.isArray(c) || c.length < 2) return;
      if (typeof c[0] === 'number' && typeof c[1] === 'number') {
        if (isFinite(c[0]) && isFinite(c[1])) {
          if (c[0] < minLng) minLng = c[0];
          if (c[0] > maxLng) maxLng = c[0];
          if (c[1] < minLat) minLat = c[1];
          if (c[1] > maxLat) maxLat = c[1];
        }
        return;
      }
      for (var i = 0; i < c.length; i++) scanCoord(c[i]);
    }
    var list = Array.isArray(features) ? features : [];
    for (var i = 0; i < list.length; i++) {
      var g = list[i] && list[i].geometry;
      if (g && g.coordinates) scanCoord(g.coordinates);
    }
    if (!isFinite(minLng)) return null;
    return [minLng, minLat, maxLng, maxLat];
  }

  function kmlColorToHex(kmlColor) {
    var raw = String(kmlColor || '').replace(/[^0-9a-fA-F]/g, '');
    if (raw.length !== 8) return { hex: DEFAULT_COLOR, alpha: 1 };
    var aa = parseInt(raw.slice(0, 2), 16) / 255;
    var bb = raw.slice(2, 4);
    var gg = raw.slice(4, 6);
    var rr = raw.slice(6, 8);
    return {
      hex: ('#' + rr + gg + bb).toLowerCase(),
      alpha: Math.max(0.15, Math.min(1, Number(aa.toFixed(2)) || 1))
    };
  }

  function parseKmlCoords(rawText) {
    var pts = [];
    var tokens = String(rawText || '').trim().split(/\s+/);
    for (var i = 0; i < tokens.length; i++) {
      var parts = tokens[i].split(',');
      if (parts.length >= 2) {
        var lng = Number(parts[0]);
        var lat = Number(parts[1]);
        if (isFinite(lng) && isFinite(lat) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
          pts.push([lng, lat]);
        }
      }
    }
    return pts;
  }

  function parseKmlToPack(kmlString, fileName) {
    var parser = new global.DOMParser();
    var doc = parser.parseFromString(String(kmlString || ''), 'text/xml');
    if (doc.querySelector('parsererror')) {
      throw new Error('Arquivo KML invalido ou corrompido.');
    }

    var styles = {};
    var styleEls = doc.getElementsByTagName('Style');
    for (var i = 0; i < styleEls.length; i++) {
      var st = styleEls[i];
      var sid = st.getAttribute('id');
      if (!sid) continue;
      var lineColorEl = st.querySelector('LineStyle > color');
      var polyColorEl = st.querySelector('PolyStyle > color');
      var iconColorEl = st.querySelector('IconStyle > color');
      var lineWidthEl = st.querySelector('LineStyle > width');
      var picked = lineColorEl || polyColorEl || iconColorEl;
      var parsed = picked ? kmlColorToHex(picked.textContent) : { hex: DEFAULT_COLOR, alpha: 1 };
      styles['#' + sid] = {
        color: parsed.hex,
        alpha: parsed.alpha,
        width: lineWidthEl ? Math.max(1.5, Math.min(8, Number(lineWidthEl.textContent) || 2.5)) : 2.5
      };
    }

    var styleMaps = {};
    var smEls = doc.getElementsByTagName('StyleMap');
    for (var m = 0; m < smEls.length; m++) {
      var sm = smEls[m];
      var smId = sm.getAttribute('id');
      if (!smId) continue;
      var pairs = sm.getElementsByTagName('Pair');
      for (var p = 0; p < pairs.length; p++) {
        var keyEl = pairs[p].getElementsByTagName('key')[0];
        var urlEl = pairs[p].getElementsByTagName('styleUrl')[0];
        if (keyEl && urlEl && keyEl.textContent.trim() === 'normal') {
          styleMaps['#' + smId] = urlEl.textContent.trim();
          break;
        }
      }
    }

    function resolveStyle(styleUrl) {
      var ref = String(styleUrl || '').trim();
      if (styleMaps[ref]) ref = styleMaps[ref];
      return styles[ref] || { color: DEFAULT_COLOR, alpha: 0.9, width: 2.5 };
    }

    var docNameEl = doc.querySelector('Document > name') || doc.querySelector('Folder > name');
    var docName = sanitizeText(docNameEl ? docNameEl.textContent : '', 64) ||
      sanitizeText(String(fileName || 'My Maps').replace(/\.(kml|kmz)$/i, ''), 64) ||
      'Camada My Maps';

    var features = [];
    var placemarks = doc.getElementsByTagName('Placemark');
    for (var k = 0; k < placemarks.length; k++) {
      var pm = placemarks[k];
      var nameEl = pm.getElementsByTagName('name')[0];
      var descEl = pm.getElementsByTagName('description')[0];
      var styleUrlEl = pm.getElementsByTagName('styleUrl')[0];
      var folderName = '';
      if (pm.parentNode && pm.parentNode.tagName === 'Folder') {
        var fn = pm.parentNode.getElementsByTagName('name')[0];
        if (fn) folderName = sanitizeText(fn.textContent, 40);
      }

      var label = sanitizeText(nameEl ? nameEl.textContent : '', 80) || ('Item ' + (k + 1));
      var desc = sanitizeText(descEl ? descEl.textContent : '', 240);
      var stInfo = resolveStyle(styleUrlEl ? styleUrlEl.textContent : '');
      var props = {
        name: label,
        description: desc,
        folder: folderName,
        color: stInfo.color,
        opacity: stInfo.alpha,
        width: stInfo.width
      };

      var pointEls = pm.getElementsByTagName('Point');
      for (var pIdx = 0; pIdx < pointEls.length; pIdx++) {
        var coordEl = pointEls[pIdx].getElementsByTagName('coordinates')[0];
        var pts = parseKmlCoords(coordEl ? coordEl.textContent : '');
        if (pts.length > 0) {
          features.push({
            type: 'Feature',
            properties: Object.assign({}, props),
            geometry: { type: 'Point', coordinates: pts[0] }
          });
        }
      }

      var lineEls = pm.getElementsByTagName('LineString');
      for (var lIdx = 0; lIdx < lineEls.length; lIdx++) {
        var lCoordEl = lineEls[lIdx].getElementsByTagName('coordinates')[0];
        var lPts = parseKmlCoords(lCoordEl ? lCoordEl.textContent : '');
        if (lPts.length >= 2) {
          features.push({
            type: 'Feature',
            properties: Object.assign({}, props),
            geometry: { type: 'LineString', coordinates: lPts }
          });
        }
      }

      var polyEls = pm.getElementsByTagName('Polygon');
      for (var gIdx = 0; gIdx < polyEls.length; gIdx++) {
        var outerEl = polyEls[gIdx].querySelector('outerBoundaryIs LinearRing coordinates');
        if (!outerEl) outerEl = polyEls[gIdx].getElementsByTagName('coordinates')[0];
        var ring = parseKmlCoords(outerEl ? outerEl.textContent : '');
        if (ring.length >= 3) {
          var first = ring[0], last = ring[ring.length - 1];
          if (first[0] !== last[0] || first[1] !== last[1]) ring.push([first[0], first[1]]);
          features.push({
            type: 'Feature',
            properties: Object.assign({}, props),
            geometry: { type: 'Polygon', coordinates: [ring] }
          });
        }
      }
    }

    if (!features.length) {
      throw new Error('Nenhuma geometria valida encontrada no arquivo KML/KMZ.');
    }

    var nowIso = new Date().toISOString();
    return {
      schema: SCHEMA_VERSION,
      id: slugId(docName),
      title: docName,
      author: getLocalAuthorName(),
      unit: getLocalUnitName(),
      level: 'custom',
      source: 'mymaps',
      version: '1.0',
      createdAt: nowIso,
      updatedAt: nowIso,
      lastUsedAt: nowIso,
      note: 'Importado offline de ' + sanitizeText(fileName || 'KML/KMZ', 60),
      bbox: computeBbox(features),
      features: { type: 'FeatureCollection', features: features }
    };
  }

  async function extractKmzWebFallback(arrayBuffer) {
    var u8 = new Uint8Array(arrayBuffer);
    var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    var pos = 0;
    var foundDoc = null;
    while (pos + 30 <= u8.length) {
      if (dv.getUint32(pos, true) !== 0x04034b50) break;
      var method = dv.getUint16(pos + 8, true);
      var compSize = dv.getUint32(pos + 18, true);
      var nameLen = dv.getUint16(pos + 26, true);
      var extraLen = dv.getUint16(pos + 28, true);
      var nameStart = pos + 30;
      var dataStart = nameStart + nameLen + extraLen;
      var entryName = new TextDecoder('utf-8').decode(u8.subarray(nameStart, nameStart + nameLen));
      if (compSize === 0xffffffff || dataStart + compSize > u8.length) break;
      var slice = u8.subarray(dataStart, dataStart + compSize);
      if (/\.kml$/i.test(entryName)) {
        var kmlBytes = null;
        if (method === 0) {
          kmlBytes = slice;
        } else if (method === 8 && typeof global.DecompressionStream === 'function') {
          var ds = new global.DecompressionStream('deflate-raw');
          var writer = ds.writable.getWriter();
          writer.write(slice);
          writer.close();
          var resp = new Response(ds.readable);
          kmlBytes = new Uint8Array(await resp.arrayBuffer());
        }
        if (kmlBytes) {
          var text = new TextDecoder('utf-8').decode(kmlBytes);
          if (/doc\.kml$/i.test(entryName)) return text;
          if (!foundDoc) foundDoc = text;
        }
      }
      pos = dataStart + compSize;
    }
    if (!foundDoc) throw new Error('Arquivo KMZ nao contem doc.kml suportado neste navegador.');
    return foundDoc;
  }

  function arrayBufferToBase64(buf) {
    var bytes = new Uint8Array(buf);
    var chunks = [];
    var step = 0x8000;
    for (var i = 0; i < bytes.length; i += step) {
      chunks.push(String.fromCharCode.apply(null, bytes.subarray(i, i + step)));
    }
    return global.btoa(chunks.join(''));
  }

  async function extractKmzToKmlString(file) {
    var buf = await file.arrayBuffer();
    try {
      var cap = global.Capacitor;
      var plugin = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plugin && typeof plugin.extractKmzDocKml === 'function') {
        var res = await plugin.extractKmzDocKml({ base64: arrayBufferToBase64(buf) });
        if (res && res.kml) return String(res.kml);
      }
    } catch (_) {}
    return extractKmzWebFallback(buf);
  }

  function getLocalAuthorName() {
    try {
      if (global.AzOperatorAccount && typeof global.AzOperatorAccount.getProfile === 'function') {
        var p = global.AzOperatorAccount.getProfile();
        if (p && p.name) return sanitizeText(p.name, 48);
      }
    } catch (_) {}
    return 'AZIMUTE';
  }

  function getLocalUnitName() {
    try {
      var el = document.getElementById('azTopUnitBadge');
      if (el && el.textContent) return sanitizeText(el.textContent, 36);
    } catch (_) {}
    return '';
  }

  async function loadPersistedState() {
    try {
      if (global.AzIdb && typeof global.AzIdb.get === 'function') {
        var rec = await global.AzIdb.get(IDB_STORE_STATE, STATE_KEY);
        if (rec && rec.value && typeof rec.value === 'object') {
          _state.enabled = rec.value.enabled && typeof rec.value.enabled === 'object' ? rec.value.enabled : {};
          _state.opacity = rec.value.opacity && typeof rec.value.opacity === 'object' ? rec.value.opacity : {};
          return;
        }
      }
    } catch (_) {}
  }

  async function savePersistedState() {
    try {
      if (global.AzIdb && typeof global.AzIdb.put === 'function') {
        await global.AzIdb.put(IDB_STORE_STATE, {
          key: STATE_KEY,
          value: { enabled: _state.enabled, opacity: _state.opacity },
          updatedAt: Date.now()
        });
      }
    } catch (_) {}
  }

  async function reloadPacksFromIdb() {
    var list = [];
    try {
      if (global.AzIdb && typeof global.AzIdb.getAll === 'function') {
        var rows = await global.AzIdb.getAll(IDB_STORE_PACKAGES);
        for (var i = 0; i < rows.length; i++) {
          var row = rows[i];
          if (row && String(row.id || '').indexOf(IDB_PREFIX) === 0 && row.pack) {
            list.push(row.pack);
          }
        }
      }
    } catch (_) {}
    list.sort(function (a, b) {
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
    _packsCache = list;
    return list;
  }

  async function savePackToIdb(pack) {
    var normalized = Object.assign({}, pack);
    var fcJson = JSON.stringify(normalized.features || { type: 'FeatureCollection', features: [] });
    normalized.sha256 = normalized.sha256 || await computeSha256(fcJson);
    normalized.sizeBytes = new TextEncoder().encode(JSON.stringify(normalized)).length;
    normalized.updatedAt = new Date().toISOString();
    normalized.lastUsedAt = normalized.lastUsedAt || normalized.updatedAt;

    var existing = _packsCache.find(function (p) {
      return p.id === normalized.id || (p.sha256 && p.sha256 === normalized.sha256);
    });
    if (existing) {
      normalized.id = existing.id;
      normalized.createdAt = existing.createdAt || normalized.createdAt;
    }

    if (global.AzIdb && typeof global.AzIdb.put === 'function') {
      await global.AzIdb.put(IDB_STORE_PACKAGES, {
        id: IDB_PREFIX + normalized.id,
        pack: normalized,
        updatedAt: Date.now()
      });
    }
    await reloadPacksFromIdb();
    return normalized;
  }

  async function deletePack(id) {
    if (!id) return false;
    delete _state.enabled[id];
    delete _state.opacity[id];
    await savePersistedState();
    removePackFromMap(_boundMap, id);
    try {
      if (global.AzIdb && typeof global.AzIdb.delete === 'function') {
        await global.AzIdb.delete(IDB_STORE_PACKAGES, IDB_PREFIX + id);
      } else if (global.AzIdb && typeof global.AzIdb.open === 'function') {
        var db = await global.AzIdb.open();
        await new Promise(function (resolve) {
          var tx = db.transaction(IDB_STORE_PACKAGES, 'readwrite');
          tx.objectStore(IDB_STORE_PACKAGES).delete(IDB_PREFIX + id);
          tx.oncomplete = resolve;
          tx.onerror = resolve;
        });
      }
    } catch (_) {}
    await reloadPacksFromIdb();
    renderPopover();
    notifyPackChange();
    return true;
  }

  function notifyPackChange() {
    try {
      global.dispatchEvent(new CustomEvent('az:packs_updated', {
        detail: { count: _packsCache.length, totalBytes: getTotalSizeBytes() }
      }));
    } catch (_) {}
  }

  function getTotalSizeBytes() {
    var total = 0;
    for (var i = 0; i < _packsCache.length; i++) {
      total += Number(_packsCache[i].sizeBytes || 0);
    }
    return total;
  }

  function buildGeoJsonFromAzTac() {
    var tac = (global.AzTac && global.AzTac.tac) || {};
    var features = [];

    if (Array.isArray(tac.pins)) {
      tac.pins.forEach(function (pin, idx) {
        if (!pin || typeof pin.lng !== 'number' || typeof pin.lat !== 'number') return;
        features.push({
          type: 'Feature',
          properties: {
            kind: 'pin',
            name: sanitizeText(pin.label || pin.name || ('Marcacao ' + (idx + 1)), 80),
            description: sanitizeText(pin.note || pin.desc || '', 200),
            color: pin.color || DEFAULT_COLOR
          },
          geometry: { type: 'Point', coordinates: [pin.lng, pin.lat] }
        });
      });
    }

    if (Array.isArray(tac.flags)) {
      tac.flags.forEach(function (flag, idx) {
        if (!flag || typeof flag.lng !== 'number' || typeof flag.lat !== 'number') return;
        features.push({
          type: 'Feature',
          properties: {
            kind: 'flag',
            name: sanitizeText(flag.label || ('Ponto ' + (idx + 1)), 80),
            color: flag.color || DEFAULT_COLOR
          },
          geometry: { type: 'Point', coordinates: [flag.lng, flag.lat] }
        });
      });
    }

    if (Array.isArray(tac.breadcrumbs) && tac.breadcrumbs.length >= 2) {
      var bcCoords = tac.breadcrumbs
        .filter(function (c) { return c && isFinite(c.lng) && isFinite(c.lat); })
        .map(function (c) { return [c.lng, c.lat]; });
      if (bcCoords.length >= 2) {
        features.push({
          type: 'Feature',
          properties: { kind: 'trail', name: 'Trilha registrada', color: DEFAULT_COLOR, width: 2.5 },
          geometry: { type: 'LineString', coordinates: bcCoords }
        });
      }
    }

    if (Array.isArray(tac.drawStrokes)) {
      tac.drawStrokes.forEach(function (stroke, idx) {
        var pts = Array.isArray(stroke && stroke.points) ? stroke.points : (Array.isArray(stroke) ? stroke : []);
        var coords = pts
          .filter(function (p) { return p && isFinite(p.lng) && isFinite(p.lat); })
          .map(function (p) { return [p.lng, p.lat]; });
        if (coords.length >= 2) {
          features.push({
            type: 'Feature',
            properties: {
              kind: 'stroke',
              name: sanitizeText((stroke && stroke.label) || ('Traco ' + (idx + 1)), 60),
              color: (stroke && stroke.color) || DEFAULT_COLOR,
              width: 3
            },
            geometry: { type: 'LineString', coordinates: coords }
          });
        }
      });
    }

    if (Array.isArray(tac.terrainTraces)) {
      tac.terrainTraces.forEach(function (tr, idx) {
        var pts = Array.isArray(tr && tr.points) ? tr.points : [];
        var coords = pts
          .filter(function (p) { return p && isFinite(p.lng) && isFinite(p.lat); })
          .map(function (p) { return [p.lng, p.lat]; });
        if (coords.length >= 2) {
          features.push({
            type: 'Feature',
            properties: {
              kind: 'terrain',
              name: sanitizeText((tr && tr.label) || ('Linha de terreno ' + (idx + 1)), 60),
              color: (tr && tr.color) || DEFAULT_COLOR,
              width: 2.5
            },
            geometry: { type: 'LineString', coordinates: coords }
          });
        }
      });
    }

    if (Array.isArray(tac.geoms)) {
      tac.geoms.forEach(function (gm, idx) {
        if (gm && gm.type === 'Feature' && gm.geometry) {
          features.push(gm);
        } else if (gm && gm.geometry) {
          features.push({
            type: 'Feature',
            properties: { name: sanitizeText(gm.label || ('Area ' + (idx + 1)), 60), color: gm.color || DEFAULT_COLOR },
            geometry: gm.geometry
          });
        }
      });
    }

    if (tac.circleCenter && isFinite(tac.circleCenter.lng) && isFinite(tac.circleCenter.lat) && Number(tac.circleRadius) > 0) {
      var ring = [];
      var rMeters = Number(tac.circleRadius);
      var latRad = tac.circleCenter.lat * Math.PI / 180;
      for (var deg = 0; deg <= 360; deg += 12) {
        var rad = deg * Math.PI / 180;
        var dLat = (rMeters * Math.cos(rad)) / 111320;
        var dLng = (rMeters * Math.sin(rad)) / (111320 * Math.max(0.1, Math.cos(latRad)));
        ring.push([tac.circleCenter.lng + dLng, tac.circleCenter.lat + dLat]);
      }
      features.push({
        type: 'Feature',
        properties: { kind: 'circle', name: 'Perimetro (' + Math.round(rMeters) + ' m)', color: DEFAULT_COLOR },
        geometry: { type: 'Polygon', coordinates: [ring] }
      });
    }

    return features;
  }

  async function exportFromAz(meta) {
    var title = sanitizeText(meta && meta.title, 64) || 'Levantamento de Campo';
    var unit = sanitizeText(meta && meta.unit, 40) || getLocalUnitName();
    var version = sanitizeText(meta && meta.version, 16) || '1.0';
    var note = sanitizeText(meta && meta.note, 200);
    var features = buildGeoJsonFromAzTac();
    if (!features.length) {
      throw new Error('Nao ha marcacoes, pins ou desenhos ativos no mapa para exportar.');
    }
    var nowIso = new Date().toISOString();
    var pack = {
      schema: SCHEMA_VERSION,
      id: slugId(title),
      title: title,
      author: getLocalAuthorName(),
      unit: unit,
      level: 'custom',
      source: 'azimute',
      version: version,
      createdAt: nowIso,
      updatedAt: nowIso,
      lastUsedAt: nowIso,
      note: note,
      bbox: computeBbox(features),
      features: { type: 'FeatureCollection', features: features }
    };
    var saved = await savePackToIdb(pack);
    _state.enabled[saved.id] = true;
    await savePersistedState();
    syncEnabledPacksToMap(_boundMap);
    renderPopover();
    notifyPackChange();

    try {
      var blob = new Blob([JSON.stringify(saved, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = saved.id + '.azmap.json';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 600);
    } catch (_) {}
    return saved;
  }

  async function importSingleFile(file) {
    if (!file) throw new Error('Nenhum arquivo selecionado.');
    var name = String(file.name || '').toLowerCase();
    var pack = null;

    if (name.endsWith('.json') || name.endsWith('.azmap')) {
      var text = await file.text();
      var parsed = JSON.parse(text);
      if (!parsed || !parsed.features || !Array.isArray(parsed.features.features)) {
        throw new Error('Arquivo .azmap.json invalido.');
      }
      var cleanFeatures = parsed.features.features.map(function (f) {
        var props = Object.assign({}, f.properties || {});
        if (props.name) props.name = sanitizeText(props.name, 80);
        if (props.description) props.description = sanitizeText(props.description, 240);
        if (!props.color) props.color = DEFAULT_COLOR;
        return { type: 'Feature', properties: props, geometry: f.geometry };
      });
      var nowIso = new Date().toISOString();
      pack = {
        schema: SCHEMA_VERSION,
        id: sanitizeText(parsed.id || '', 48) || slugId(parsed.title || file.name),
        title: sanitizeText(parsed.title || file.name.replace(/\.azmap\.json$/i, ''), 64) || 'Pacote AZ',
        author: sanitizeText(parsed.author || '', 48) || 'AZIMUTE',
        unit: sanitizeText(parsed.unit || '', 40),
        level: sanitizeText(parsed.level || 'custom', 24),
        source: parsed.source === 'mymaps' ? 'mymaps' : 'azimute',
        version: sanitizeText(parsed.version || '1.0', 16),
        createdAt: parsed.createdAt || nowIso,
        updatedAt: nowIso,
        lastUsedAt: nowIso,
        note: sanitizeText(parsed.note || '', 200),
        bbox: parsed.bbox || computeBbox(cleanFeatures),
        features: { type: 'FeatureCollection', features: cleanFeatures }
      };
    } else if (name.endsWith('.kml')) {
      pack = parseKmlToPack(await file.text(), file.name);
    } else if (name.endsWith('.kmz')) {
      var kml = await extractKmzToKmlString(file);
      pack = parseKmlToPack(kml, file.name);
    } else {
      throw new Error('Formato nao suportado. Use .azmap.json, .kml ou .kmz.');
    }

    var saved = await savePackToIdb(pack);
    _state.enabled[saved.id] = true;
    if (!_state.opacity[saved.id]) _state.opacity[saved.id] = 1;
    await savePersistedState();
    syncEnabledPacksToMap(_boundMap);
    renderPopover();
    notifyPackChange();
    return saved;
  }

  /*
   * Contrato tecnico — Link compacto futuro (iPhone / Web sem anexo):
   *   Formato: azmap://v1?d=<base64url(deflate_raw(json_minimo))> ou https://.../#azlink=<base64url>
   *   Limite recomendado: <= 1.8 KB apos compressao (ate ~15 pontos/linhas simplificados).
   *   Campos minimos no JSON compacto: { s: "azmap-v1", t: titulo, u: unidade, f: FeatureCollection }.
   */
  async function signPackIfPossible(pack) {
    try {
      if (global.AzCrypto && typeof global.AzCrypto.signEnvelope === 'function') {
        var env = {
          kind: 'azmap',
          uid: pack.id,
          ts: Date.parse(pack.updatedAt || pack.createdAt || '') || Date.now()
        };
        var signed = await global.AzCrypto.signEnvelope(env);
        if (signed && signed._sig && signed._pub && signed._devId) {
          pack.signature = {
            alg: 'ECDSA-P256-SHA256',
            devId: signed._devId,
            pub: signed._pub,
            sig: signed._sig,
            ts: signed.ts
          };
        }
      }
    } catch (_) {}
    return pack;
  }

  async function verifyPackSignature(pack) {
    try {
      var s = pack && pack.signature;
      if (!s || !s.sig || !s.pub || !s.devId) {
        return { valid: false, reason: 'unsigned' };
      }
      if (global.AzCrypto && typeof global.AzCrypto.verifyEnvelope === 'function') {
        return await global.AzCrypto.verifyEnvelope({
          kind: 'azmap',
          uid: pack.id,
          ts: s.ts || Date.parse(pack.updatedAt || pack.createdAt || '') || 0,
          _devId: s.devId,
          _pub: s.pub,
          _sig: s.sig
        });
      }
    } catch (_) {}
    return { valid: false, reason: 'unavailable' };
  }

  function parsePackFromText(text, fileName) {
    var lower = String(fileName || '').toLowerCase();
    if (lower.endsWith('.kml')) {
      return parseKmlToPack(text, fileName);
    }
    var parsed = JSON.parse(text);
    if (!parsed || !parsed.features || !Array.isArray(parsed.features.features)) {
      throw new Error('Arquivo .azmap.json invalido.');
    }
    var cleanFeatures = parsed.features.features.map(function (f) {
      var props = Object.assign({}, f.properties || {});
      if (props.name) props.name = sanitizeText(props.name, 80);
      if (props.description) props.description = sanitizeText(props.description, 240);
      if (!props.color) props.color = DEFAULT_COLOR;
      return { type: 'Feature', properties: props, geometry: f.geometry };
    });
    var nowIso = new Date().toISOString();
    return {
      schema: SCHEMA_VERSION,
      id: sanitizeText(parsed.id || '', 48) || slugId(parsed.title || fileName),
      title: sanitizeText(parsed.title || String(fileName || '').replace(/\.azmap(\.json)?$/i, ''), 64) || 'Pacote AZ',
      author: sanitizeText(parsed.author || '', 48) || 'AZIMUTE',
      unit: sanitizeText(parsed.unit || '', 40),
      level: sanitizeText(parsed.level || 'custom', 24),
      source: parsed.source === 'mymaps' ? 'mymaps' : 'azimute',
      version: sanitizeText(parsed.version || '1.0', 16),
      createdAt: parsed.createdAt || nowIso,
      updatedAt: parsed.updatedAt || nowIso,
      lastUsedAt: nowIso,
      note: sanitizeText(parsed.note || '', 200),
      sha256: parsed.sha256 || '',
      signature: parsed.signature || null,
      bbox: parsed.bbox || computeBbox(cleanFeatures),
      features: { type: 'FeatureCollection', features: cleanFeatures }
    };
  }

  function buildPackShareSummary(pack) {
    var featCount = pack && pack.features && Array.isArray(pack.features.features) ? pack.features.features.length : 0;
    var centerTxt = '--';
    if (Array.isArray(pack && pack.bbox) && pack.bbox.length === 4) {
      var cLat = ((Number(pack.bbox[1]) + Number(pack.bbox[3])) / 2).toFixed(5);
      var cLng = ((Number(pack.bbox[0]) + Number(pack.bbox[2])) / 2).toFixed(5);
      centerTxt = cLat + ', ' + cLng;
    }
    var revDate = String((pack && (pack.updatedAt || pack.createdAt)) || '').slice(0, 10) || '--';
    var lines = [
      'AZIMUTE • Pacote .azmap',
      'Titulo: ' + (pack.title || pack.id),
      'Centro: ' + centerTxt + ' | Itens: ' + featCount + ' | Rev.: ' + revDate
    ];
    if (pack.note) lines.push('Nota: ' + pack.note);
    return lines.join('\n');
  }

  async function sharePack(idOrPack) {
    var pack = typeof idOrPack === 'string'
      ? _packsCache.find(function (p) { return p.id === idOrPack; })
      : idOrPack;
    if (!pack) throw new Error('Pacote nao encontrado.');
    var clone = Object.assign({}, pack);
    await signPackIfPossible(clone);
    var jsonContent = JSON.stringify(clone, null, 2);
    var fileName = (clone.id || 'pacote') + '.azmap.json';
    var summaryText = buildPackShareSummary(clone);

    try {
      var cap = global.Capacitor;
      var plugin = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plugin && typeof plugin.shareAzmapPack === 'function') {
        await plugin.shareAzmapPack({
          fileName: fileName,
          jsonContent: jsonContent,
          summaryText: summaryText
        });
        return true;
      }
    } catch (_) {}

    try {
      var fileObj = new File([jsonContent], fileName, { type: 'application/json' });
      if (global.navigator && typeof global.navigator.share === 'function' &&
          (!global.navigator.canShare || global.navigator.canShare({ files: [fileObj] }))) {
        await global.navigator.share({
          title: clone.title || 'Pacote AZ',
          text: summaryText,
          files: [fileObj]
        });
        return true;
      }
    } catch (_) {}

    try {
      var blob = new Blob([jsonContent], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        URL.revokeObjectURL(url);
        if (a.parentNode) a.parentNode.removeChild(a);
      }, 600);
      setStatusMessage('Arquivo baixado localmente para envio.', false);
    } catch (_) {}
    return true;
  }

  function previewPackSession(pack) {
    if (!pack || !pack.features) return false;
    var previewId = 'preview-' + (pack.id || 'tmp');
    var previewPack = Object.assign({}, pack, { id: previewId });
    _state.opacity[previewId] = 1;
    var target = _boundMap || global.AzGeoMap;
    if (target) {
      if (typeof global.showView === 'function') {
        try { global.showView('gps'); } catch (_) {}
      }
      mountPackOnMap(target, previewPack);
      if (pack.bbox && typeof target.fitBounds === 'function') {
        try {
          target.fitBounds([[pack.bbox[0], pack.bbox[1]], [pack.bbox[2], pack.bbox[3]]], {
            padding: 48, maxZoom: 16, duration: 600
          });
        } catch (_) {}
      }
    }
    return true;
  }

  async function incorporatePack(pack) {
    var saved = await savePackToIdb(pack);
    _state.enabled[saved.id] = true;
    if (!_state.opacity[saved.id]) _state.opacity[saved.id] = 1;
    await savePersistedState();
    syncEnabledPacksToMap(_boundMap);
    renderPopover();
    notifyPackChange();
    await focusPack(saved.id);
    return saved;
  }

  async function openImportConfirmationModal(pack) {
    if (!pack) return;
    var existing = _packsCache.find(function (p) { return p.id === pack.id; });
    var fcJson = JSON.stringify(pack.features || { type: 'FeatureCollection', features: [] });
    var incomingSha = pack.sha256 || await computeSha256(fcJson);
    pack.sha256 = incomingSha;
    var sigRes = await verifyPackSignature(pack);
    var originLabel = sigRes.valid
      ? 'Assinado / Verificado (ECDSA P-256)'
      : (pack.source === 'mymaps' ? 'Origem externa (My Maps)' : 'Sem assinatura verificada');
    var featCount = pack.features && Array.isArray(pack.features.features) ? pack.features.features.length : 0;
    var revStr = String(pack.updatedAt || pack.createdAt || '').slice(0, 16).replace('T', ' ') || '--';

    var existingModal = document.getElementById('azMapPackIncomingModal');
    if (existingModal) existingModal.remove();

    var wrap = document.createElement('div');
    wrap.id = 'azMapPackIncomingModal';
    wrap.className = 'az-map-pack-modal-backdrop';
    var hasDiffExisting = Boolean(existing && (existing.sha256 !== incomingSha || existing.version !== pack.version));
    var warnHtml = existing
      ? '<div class="text-[12px] px-2.5 py-1.5 rounded border border-[#C5A869]/50 bg-[#161616] text-[#C5A869]">' +
          (hasDiffExisting
            ? ('Ja existe versao local (' + escapeHtml(existing.version || '1.0') + ') para este ID.')
            : 'Este pacote ja esta salvo com o mesmo conteudo na colcha.') +
        '</div>'
      : '';

    wrap.innerHTML =
      '<div class="az-map-pack-modal" role="dialog" aria-modal="true" aria-label="Incorporar pacote">' +
        '<div class="az-map-pack-modal-hdr">' +
          '<span>Pacote Recebido (.azmap)</span>' +
          '<button type="button" id="azIncomingCloseBtn" aria-label="Fechar">X</button>' +
        '</div>' +
        '<div class="text-xs font-bold text-white">' + escapeHtml(pack.title || pack.id) + '</div>' +
        '<div class="text-[12px] text-gray-300 space-y-0.5">' +
          '<div>Autor: <strong class="text-white">' + escapeHtml(pack.author || '--') + '</strong> • Unidade: <strong class="text-white">' + escapeHtml(pack.unit || '--') + '</strong></div>' +
          '<div>Revisao: <strong class="text-white">' + escapeHtml(revStr) + '</strong> • Itens: <strong class="text-[#C5A869]">' + featCount + '</strong></div>' +
          '<div>Origem: <strong class="text-[#C5A869]">' + escapeHtml(originLabel) + '</strong></div>' +
        '</div>' +
        warnHtml +
        '<div class="flex flex-col gap-1.5 pt-1">' +
          '<button type="button" id="azIncomingIncorpBtn" class="az-btn-pri" style="width:100%;">Incorporar na colcha</button>' +
          '<button type="button" id="azIncomingPreviewBtn" class="az-btn-sec" style="width:100%;">Só visualizar</button>' +
          (existing ? '<button type="button" id="azIncomingUpdateBtn" class="az-btn-sec" style="width:100%;border-color:#C5A869;color:#C5A869;">Atualizar existente</button>' : '') +
        '</div>' +
      '</div>';

    document.body.appendChild(wrap);
    var closeIt = function () { if (wrap.parentNode) wrap.parentNode.removeChild(wrap); };
    wrap.querySelector('#azIncomingCloseBtn').addEventListener('click', closeIt);
    wrap.querySelector('#azIncomingIncorpBtn').addEventListener('click', async function () {
      var feats = pack && pack.features && Array.isArray(pack.features.features) ? pack.features.features : [];
      var localTracks = (global.AzMapeador && typeof global.AzMapeador.getRawTracks === 'function')
        ? global.AzMapeador.getRawTracks()
        : [];
      if (localTracks.length && feats.length && global.AzMapConflictMerge && typeof global.AzMapConflictMerge.detectConflicts === 'function') {
        var det = global.AzMapConflictMerge.detectConflicts(localTracks, feats, 6.5);
        if (det.conflicts && det.conflicts.length > 0) {
          closeIt();
          global.AzMapConflictMerge.openConflictReviewModal(localTracks, feats, async function (res) {
            if (global.AzMapeador && typeof global.AzMapeador.applyConflictMergeResult === 'function') {
              await global.AzMapeador.applyConflictMergeResult(res.mergedTracks);
            }
            await incorporatePack(pack);
          });
          return;
        }
      }
      await incorporatePack(pack);
      closeIt();
    });
    wrap.querySelector('#azIncomingPreviewBtn').addEventListener('click', function () {
      previewPackSession(pack);
      closeIt();
    });
    var updBtn = wrap.querySelector('#azIncomingUpdateBtn');
    if (updBtn) {
      updBtn.addEventListener('click', async function () {
        await incorporatePack(pack);
        closeIt();
      });
    }
  }

  async function handleIncomingUri(uri) {
    if (!uri) return;
    try {
      var cap = global.Capacitor;
      var plugin = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (!plugin || typeof plugin.readIncomingPackUri !== 'function') return;
      var res = await plugin.readIncomingPackUri({ uri: uri });
      if (!res || !res.text) return;
      var pack = parsePackFromText(res.text, res.fileName || 'anexo.azmap.json');
      await openImportConfirmationModal(pack);
    } catch (err) {
      if (typeof global.showToast === 'function') {
        global.showToast('Falha ao abrir pacote: ' + (err && err.message ? err.message : 'erro'), 3500);
      }
    }
  }

  function layerIdsForPack(id) {
    var src = SOURCE_PREFIX + id;
    return {
      source: src,
      fill: src + '-fill',
      line: src + '-line',
      circle: src + '-pt',
      label: src + '-lbl'
    };
  }

  function removePackFromMap(map, id) {
    if (!map || typeof map.getLayer !== 'function') return;
    var ids = layerIdsForPack(id);
    [ids.label, ids.circle, ids.line, ids.fill].forEach(function (lid) {
      try { if (map.getLayer(lid)) map.removeLayer(lid); } catch (_) {}
    });
    try { if (map.getSource(ids.source)) map.removeSource(ids.source); } catch (_) {}
  }

  function mountPackOnMap(map, pack) {
    if (!map || !pack || !pack.features) return;
    var ids = layerIdsForPack(pack.id);
    var opacity = Number(_state.opacity[pack.id] || 1);
    if (!isFinite(opacity) || opacity <= 0) opacity = 1;

    try {
      var existingSrc = map.getSource(ids.source);
      if (existingSrc && typeof existingSrc.setData === 'function') {
        existingSrc.setData(pack.features);
      } else {
        map.addSource(ids.source, { type: 'geojson', data: pack.features });
      }

      if (!map.getLayer(ids.fill)) {
        map.addLayer({
          id: ids.fill,
          type: 'fill',
          source: ids.source,
          filter: ['==', ['geometry-type'], 'Polygon'],
          paint: {
            'fill-color': ['coalesce', ['get', 'color'], DEFAULT_COLOR],
            'fill-opacity': 0.22 * opacity
          }
        });
      } else {
        map.setPaintProperty(ids.fill, 'fill-opacity', 0.22 * opacity);
      }

      if (!map.getLayer(ids.line)) {
        map.addLayer({
          id: ids.line,
          type: 'line',
          source: ids.source,
          filter: ['in', ['geometry-type'], ['literal', ['LineString', 'Polygon']]],
          paint: {
            'line-color': ['coalesce', ['get', 'color'], DEFAULT_COLOR],
            'line-width': ['coalesce', ['get', 'width'], 2.5],
            'line-opacity': 0.9 * opacity
          }
        });
      } else {
        map.setPaintProperty(ids.line, 'line-opacity', 0.9 * opacity);
      }

      if (!map.getLayer(ids.circle)) {
        map.addLayer({
          id: ids.circle,
          type: 'circle',
          source: ids.source,
          filter: ['==', ['geometry-type'], 'Point'],
          paint: {
            'circle-radius': 6,
            'circle-color': ['coalesce', ['get', 'color'], DEFAULT_COLOR],
            'circle-stroke-width': 1.5,
            'circle-stroke-color': '#0D0D0D',
            'circle-opacity': opacity,
            'circle-stroke-opacity': opacity
          }
        });
      } else {
        map.setPaintProperty(ids.circle, 'circle-opacity', opacity);
        map.setPaintProperty(ids.circle, 'circle-stroke-opacity', opacity);
      }

      if (!map.getLayer(ids.label)) {
        map.addLayer({
          id: ids.label,
          type: 'symbol',
          source: ids.source,
          filter: ['has', 'name'],
          layout: {
            'text-field': ['get', 'name'],
            'text-font': ['Noto Sans Regular'],
            'text-size': 11,
            'text-offset': [0, 1.15],
            'text-anchor': 'top'
          },
          paint: {
            'text-color': '#F2EFE6',
            'text-halo-color': '#0D0D0D',
            'text-halo-width': 1.4,
            'text-opacity': opacity
          }
        });
      } else {
        map.setPaintProperty(ids.label, 'text-opacity', opacity);
      }
    } catch (_) {}
  }

  function syncEnabledPacksToMap(map) {
    var target = map || _boundMap || (global.AzGeoMap || null);
    if (!target || typeof target.getSource !== 'function') return;
    _boundMap = target;
    if (typeof target.isStyleLoaded === 'function' && !target.isStyleLoaded()) {
      target.once('style.load', function () { syncEnabledPacksToMap(target); });
      return;
    }
    for (var i = 0; i < _packsCache.length; i++) {
      var p = _packsCache[i];
      if (_state.enabled[p.id]) {
        mountPackOnMap(target, p);
      } else {
        removePackFromMap(target, p.id);
      }
    }
  }

  async function togglePack(id, enabled) {
    _state.enabled[id] = Boolean(enabled);
    if (enabled) {
      var pack = _packsCache.find(function (p) { return p.id === id; });
      if (pack) {
        pack.lastUsedAt = new Date().toISOString();
        await savePackToIdb(pack);
      }
    }
    await savePersistedState();
    syncEnabledPacksToMap(_boundMap);
    renderPopover();
    notifyPackChange();
  }

  async function setPackOpacity(id, opacity) {
    var val = Number(opacity);
    if (!isFinite(val) || val <= 0) val = 1;
    _state.opacity[id] = val;
    await savePersistedState();
    syncEnabledPacksToMap(_boundMap);
    renderPopover();
  }

  async function focusPack(id) {
    var pack = _packsCache.find(function (p) { return p.id === id; });
    if (!pack) return;
    if (!_state.enabled[id]) {
      _state.enabled[id] = true;
      await savePersistedState();
      syncEnabledPacksToMap(_boundMap);
    }
    pack.lastUsedAt = new Date().toISOString();
    await savePackToIdb(pack);

    var target = _boundMap || global.AzGeoMap;
    if (target && pack.bbox && typeof target.fitBounds === 'function') {
      try {
        target.fitBounds([[pack.bbox[0], pack.bbox[1]], [pack.bbox[2], pack.bbox[3]]], {
          padding: 48,
          maxZoom: 16,
          duration: 700
        });
      } catch (_) {}
    }
    closePopover();
  }

  function formatKb(bytes) {
    var n = Number(bytes || 0);
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
  }

  function ensureUiDom() {
    if (!document.getElementById('azMapPacksPopover')) {
      var pop = document.createElement('div');
      pop.id = 'azMapPacksPopover';
      pop.className = 'az-map-packs-popover';
      pop.hidden = true;
      document.body.appendChild(pop);
    }
    if (!document.getElementById('azMapPacksFileInput')) {
      var inp = document.createElement('input');
      inp.id = 'azMapPacksFileInput';
      inp.type = 'file';
      inp.accept = '.json,.azmap,.kml,.kmz';
      inp.multiple = true;
      inp.hidden = true;
      inp.addEventListener('change', async function () {
        if (!inp.files || !inp.files.length) return;
        var okCount = 0;
        var errMsgs = [];
        for (var i = 0; i < inp.files.length; i++) {
          try {
            await importSingleFile(inp.files[i]);
            okCount++;
          } catch (e) {
            errMsgs.push(e && e.message ? e.message : 'Falha na importacao');
          }
        }
        inp.value = '';
        setStatusMessage(
          okCount > 0 ? (okCount + ' pacote(s) importado(s).') : errMsgs.join(' | '),
          okCount === 0
        );
      });
      document.body.appendChild(inp);
    }
    if (!document.getElementById('azMapPackExportModal')) {
      var modal = document.createElement('div');
      modal.id = 'azMapPackExportModal';
      modal.className = 'az-map-pack-modal-backdrop';
      modal.hidden = true;
      modal.innerHTML =
        '<div class="az-map-pack-modal" role="dialog" aria-modal="true" aria-label="Exportar desenhos do AZ">' +
          '<div class="az-map-pack-modal-hdr">' +
            '<span>Exportar desenhos (.azmap.json)</span>' +
            '<button type="button" id="azExportPackCloseBtn" aria-label="Fechar">X</button>' +
          '</div>' +
          '<label class="az-map-pack-field"><span>Título</span><input id="azExportPackTitle" type="text" maxlength="64" placeholder="Ex.: Croqui 125a Cia"></label>' +
          '<label class="az-map-pack-field"><span>Unidade / Setor</span><input id="azExportPackUnit" type="text" maxlength="40" placeholder="Ex.: 22o BPM - 125a Cia"></label>' +
          '<label class="az-map-pack-field"><span>Versão</span><input id="azExportPackVersion" type="text" maxlength="16" value="1.0"></label>' +
          '<label class="az-map-pack-field"><span>Observação</span><textarea id="azExportPackNote" rows="2" maxlength="200" placeholder="Notas de campo"></textarea></label>' +
          '<div id="azExportPackMsg" class="az-map-pack-msg"></div>' +
          '<div class="az-map-pack-modal-actions">' +
            '<button type="button" id="azExportPackCancelBtn" class="az-btn-sec">Cancelar</button>' +
            '<button type="button" id="azExportPackConfirmBtn" class="az-btn-pri">Salvar e baixar</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(modal);

      document.getElementById('azExportPackCloseBtn').addEventListener('click', closeExportModal);
      document.getElementById('azExportPackCancelBtn').addEventListener('click', closeExportModal);
      document.getElementById('azExportPackConfirmBtn').addEventListener('click', async function () {
        var msgEl = document.getElementById('azExportPackMsg');
        try {
          var saved = await exportFromAz({
            title: document.getElementById('azExportPackTitle').value,
            unit: document.getElementById('azExportPackUnit').value,
            version: document.getElementById('azExportPackVersion').value,
            note: document.getElementById('azExportPackNote').value
          });
          if (msgEl) msgEl.textContent = 'Exportado: ' + saved.title;
          setTimeout(closeExportModal, 600);
        } catch (err) {
          if (msgEl) msgEl.textContent = err && err.message ? err.message : 'Erro ao exportar.';
        }
      });
    }
  }

  function setStatusMessage(msg, isError) {
    var el = document.getElementById('azMapPacksStatusMsg');
    if (!el) return;
    el.textContent = msg || '';
    el.style.color = isError ? '#e06c65' : '#C5A869';
  }

  function openExportModal() {
    ensureUiDom();
    closePopover();
    var modal = document.getElementById('azMapPackExportModal');
    var unitEl = document.getElementById('azExportPackUnit');
    var msgEl = document.getElementById('azExportPackMsg');
    if (unitEl && !unitEl.value) unitEl.value = getLocalUnitName();
    if (msgEl) msgEl.textContent = '';
    if (modal) modal.hidden = false;
  }

  function closeExportModal() {
    var modal = document.getElementById('azMapPackExportModal');
    if (modal) modal.hidden = true;
  }

  function renderPopover() {
    ensureUiDom();
    var pop = document.getElementById('azMapPacksPopover');
    if (!pop) return;

    var itemsHtml = '';
    if (!_packsCache.length) {
      itemsHtml = '<div class="az-map-pack-empty">Nenhum pacote vetorial salvo. Importe .azmap.json, KML ou KMZ do Google My Maps.</div>';
    } else {
      itemsHtml = _packsCache.map(function (p) {
        var on = Boolean(_state.enabled[p.id]);
        var op = Number(_state.opacity[p.id] || 1);
        var featCount = p.features && Array.isArray(p.features.features) ? p.features.features.length : 0;
        var badge = p.source === 'mymaps' ? 'My Maps' : 'AZ';
        return (
          '<div class="az-map-pack-row" data-pack-id="' + escapeHtml(p.id) + '">' +
            '<div class="az-map-pack-row-top">' +
              '<label class="az-map-pack-switch">' +
                '<input type="checkbox" data-act="toggle" ' + (on ? 'checked' : '') + '>' +
                '<span class="az-map-pack-title">' + escapeHtml(p.title) + '</span>' +
              '</label>' +
              '<span class="az-map-pack-badge">' + badge + '</span>' +
            '</div>' +
            '<div class="az-map-pack-meta">' +
              '<span>' + featCount + ' itens · ' + formatKb(p.sizeBytes) + '</span>' +
              '<div class="az-map-pack-ctrls">' +
                '<select data-act="opacity" aria-label="Opacidade">' +
                  '<option value="1"' + (op === 1 ? ' selected' : '') + '>100%</option>' +
                  '<option value="0.65"' + (op === 0.65 ? ' selected' : '') + '>65%</option>' +
                  '<option value="0.35"' + (op === 0.35 ? ' selected' : '') + '>35%</option>' +
                '</select>' +
                '<button type="button" data-act="focus">Ir</button>' +
                '<button type="button" data-act="share">Enviar</button>' +
                '<button type="button" data-act="delete" class="az-danger">Excluir</button>' +
              '</div>' +
            '</div>' +
          '</div>'
        );
      }).join('');
    }

    pop.innerHTML =
      '<div class="az-map-packs-hdr">' +
        '<span>Pacotes de Campo (' + _packsCache.length + ')</span>' +
        '<button type="button" id="azMapPacksCloseBtn" aria-label="Fechar">X</button>' +
      '</div>' +
      '<div class="az-map-packs-list">' + itemsHtml + '</div>' +
      '<div id="azMapPacksStatusMsg" class="az-map-packs-status"></div>' +
      '<div class="az-map-packs-actions">' +
        '<button type="button" id="azMapPacksImportBtn">+ Importar (.azmap / .kml / .kmz)</button>' +
        '<button type="button" id="azMapPacksExportBtn">Exportar desenhos do AZ</button>' +
        '<button type="button" id="azMapPacksOfflineGuideBtn">Configurar Mapas Offline</button>' +
      '</div>';

    var closeBtn = document.getElementById('azMapPacksCloseBtn');
    if (closeBtn) closeBtn.addEventListener('click', closePopover);

    var impBtn = document.getElementById('azMapPacksImportBtn');
    if (impBtn) {
      impBtn.addEventListener('click', function () {
        var inp = document.getElementById('azMapPacksFileInput');
        if (inp) inp.click();
      });
    }

    var expBtn = document.getElementById('azMapPacksExportBtn');
    if (expBtn) expBtn.addEventListener('click', openExportModal);

    var guideBtn = document.getElementById('azMapPacksOfflineGuideBtn');
    if (guideBtn) {
      guideBtn.addEventListener('click', function () {
        closePopover();
        if (typeof global.showView === 'function') {
          global.showView('ajustes');
        }
        setTimeout(function () {
          var target = document.getElementById('offlineMapsGuideContent');
          if (target) {
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        }, 180);
      });
    }

    pop.querySelectorAll('.az-map-pack-row').forEach(function (row) {
      var id = row.getAttribute('data-pack-id');
      var cb = row.querySelector('input[data-act="toggle"]');
      var sel = row.querySelector('select[data-act="opacity"]');
      var focusBtn = row.querySelector('button[data-act="focus"]');
      var shareBtn = row.querySelector('button[data-act="share"]');
      var delBtn = row.querySelector('button[data-act="delete"]');
      if (cb) cb.addEventListener('change', function () { togglePack(id, cb.checked); });
      if (sel) sel.addEventListener('change', function () { setPackOpacity(id, sel.value); });
      if (focusBtn) focusBtn.addEventListener('click', function () { focusPack(id); });
      if (shareBtn) shareBtn.addEventListener('click', function () { sharePack(id); });
      if (delBtn) delBtn.addEventListener('click', function () { deletePack(id); });
    });
  }

  function positionPopover() {
    var pop = document.getElementById('azMapPacksPopover');
    var btn = document.getElementById('azMapPacksBtn');
    if (!pop || !btn) return;
    var r = btn.getBoundingClientRect();
    var left = Math.max(8, Math.min(window.innerWidth - 316, r.right + 8));
    var top = Math.max(8, Math.min(window.innerHeight - 360, r.top));
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
  }

  function openPopover() {
    ensureUiDom();
    renderPopover();
    var pop = document.getElementById('azMapPacksPopover');
    if (pop) {
      pop.hidden = false;
      _popoverOpen = true;
      positionPopover();
    }
  }

  function closePopover() {
    var pop = document.getElementById('azMapPacksPopover');
    if (pop) pop.hidden = true;
    _popoverOpen = false;
  }

  function togglePopover() {
    if (_popoverOpen) closePopover();
    else openPopover();
  }

  function getProtectedIds() {
    var set = new Set();
    Object.keys(_state.enabled).forEach(function (k) {
      if (_state.enabled[k]) set.add(k);
    });
    return set;
  }

  function getPacksForCleanup(maxAgeDays) {
    var days = Number(maxAgeDays || 30);
    var cutoff = Date.now() - days * 86400000;
    var prot = getProtectedIds();
    return _packsCache.filter(function (p) {
      if (prot.has(p.id)) return false;
      var ts = Date.parse(p.lastUsedAt || p.updatedAt || p.createdAt || '');
      return !isFinite(ts) || ts < cutoff;
    });
  }

  async function init() {
    if (_initialized) return;
    _initialized = true;
    await loadPersistedState();
    await reloadPacksFromIdb();
    ensureUiDom();

    var btn = document.getElementById('azMapPacksBtn');
    if (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        togglePopover();
      });
    }

    document.addEventListener('click', function (e) {
      if (!_popoverOpen) return;
      var pop = document.getElementById('azMapPacksPopover');
      var btnEl = document.getElementById('azMapPacksBtn');
      if (pop && !pop.contains(e.target) && (!btnEl || !btnEl.contains(e.target))) {
        closePopover();
      }
    });

    global.addEventListener('az:map_core_ready', function (e) {
      if (e && e.detail && e.detail.map) {
        _boundMap = e.detail.map;
        syncEnabledPacksToMap(_boundMap);
      }
    });

    global.addEventListener('az:incoming-pack-uri', function (e) {
      if (e && e.detail && e.detail.uri) {
        handleIncomingUri(e.detail.uri);
      }
    });

    try {
      var cap = global.Capacitor;
      var plugin = cap && cap.Plugins && cap.Plugins.AzimuteNative;
      if (plugin && typeof plugin.consumePendingIncomingPackUri === 'function') {
        var pend = await plugin.consumePendingIncomingPackUri();
        if (pend && pend.uri) {
          await handleIncomingUri(pend.uri);
        }
      }
    } catch (_) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.AzMapPacks = {
    init: init,
    listPacks: function () { return _packsCache.slice(); },
    getTotalSizeBytes: getTotalSizeBytes,
    importSingleFile: importSingleFile,
    exportFromAz: exportFromAz,
    togglePack: togglePack,
    setPackOpacity: setPackOpacity,
    focusPack: focusPack,
    deletePack: deletePack,
    syncEnabledPacksToMap: syncEnabledPacksToMap,
    openPopover: openPopover,
    closePopover: closePopover,
    togglePopover: togglePopover,
    openExportModal: openExportModal,
    getProtectedIds: getProtectedIds,
    getPacksForCleanup: getPacksForCleanup,
    sharePack: sharePack,
    previewPackSession: previewPackSession,
    incorporatePack: incorporatePack,
    openImportConfirmationModal: openImportConfirmationModal,
    parsePackFromText: parsePackFromText,
    verifyPackSignature: verifyPackSignature,
    signPackIfPossible: signPackIfPossible,
    handleIncomingUri: handleIncomingUri
  };
})(typeof window !== 'undefined' ? window : globalThis);
