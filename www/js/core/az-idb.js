/* AZIMUTE v3.0.2 — www/js/core/az-idb.js
 * Camada IndexedDB shardeada offline ("azimute_nexo_v1") com fallback localStorage/memória.
 */
(function (global) {
  "use strict";

  const DB_NAME = "azimute_nexo_v1";
  const DB_VERSION = 2;
  const SCHEMA_VERSION = 5;
  const STORES = ["shards", "packages", "sim_logs", "telemetry", "app_state"];
  const FALLBACK_PREFIX = "az_idb_fb_";

  let dbPromise = null;
  const memoryFallback = new Map();

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (typeof indexedDB === "undefined") {
        dbPromise = null;
        resolve(null);
        return;
      }
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (ev) {
          const db = ev.target.result;
          STORES.forEach(function (name) {
            if (!db.objectStoreNames.contains(name)) {
              db.createObjectStore(name, { keyPath: "id" });
            }
          });
        };
        req.onsuccess = function () {
          const db = req.result;
          if (db) {
            db.onversionchange = function () {
              try { db.close(); } catch (_) {}
              dbPromise = null;
            };
            db.onclose = function () { dbPromise = null; };
          }
          resolve(db);
        };
        req.onerror = function () { dbPromise = null; resolve(null); };
        req.onblocked = function () { dbPromise = null; resolve(null); };
      } catch (_) {
        dbPromise = null;
        resolve(null);
      }
    });
    return dbPromise;
  }

  function fbKey(store, id) {
    return FALLBACK_PREFIX + store + ":" + id;
  }

  function isQuotaError(err) {
    return Boolean(err && (err.name === "QuotaExceededError" || err.code === 22 || err.code === 1014 || /quota/i.test(String(err.message || err))));
  }

  async function put(store, record) {
    if (!STORES.includes(store) || !record || !record.id) return false;
    const item = Object.assign({ updatedAt: Date.now() }, record);
    const db = await openDb();
    if (db) {
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(store, "readwrite");
          tx.objectStore(store).put(item);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error("idb_tx_error")); };
          tx.onabort = function () { reject(tx.error || new Error("idb_tx_abort")); };
        });
        return true;
      } catch (err) {
        if (isQuotaError(err)) return false;
      }
    }
    const k = fbKey(store, item.id);
    try {
      if (global.localStorage) {
        global.localStorage.setItem(k, JSON.stringify(item));
      }
      memoryFallback.set(k, item);
      return true;
    } catch (err2) {
      if (isQuotaError(err2)) return false;
      memoryFallback.set(k, item);
      return true;
    }
  }

  async function get(store, id) {
    if (!STORES.includes(store) || !id) return null;
    const db = await openDb();
    if (db) {
      try {
        return await new Promise(function (resolve) {
          const tx = db.transaction(store, "readonly");
          const req = tx.objectStore(store).get(id);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { resolve(null); };
        });
      } catch (_) {}
    }
    const k = fbKey(store, id);
    if (memoryFallback.has(k)) return memoryFallback.get(k);
    try {
      const raw = global.localStorage.getItem(k);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  async function getAll(store) {
    if (!STORES.includes(store)) return [];
    const db = await openDb();
    if (db) {
      try {
        return await new Promise(function (resolve) {
          const tx = db.transaction(store, "readonly");
          const req = tx.objectStore(store).getAll();
          req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : []); };
          req.onerror = function () { resolve([]); };
        });
      } catch (_) {}
    }
    const seen = new Map();
    const prefix = FALLBACK_PREFIX + store + ":";
    try {
      if (global.localStorage && typeof global.localStorage.length === "number") {
        for (let i = 0; i < global.localStorage.length; i++) {
          const k = global.localStorage.key(i);
          if (k && k.startsWith(prefix)) {
            const raw = global.localStorage.getItem(k);
            if (raw) seen.set(k, JSON.parse(raw));
          }
        }
      }
    } catch (_) {}
    memoryFallback.forEach(function (val, k) {
      if (k.startsWith(prefix) && !seen.has(k)) seen.set(k, val);
    });
    return Array.from(seen.values());
  }

  async function hydrateCoreShards() {
    const cached = await get("shards", "rmbh-unidades-v1");
    if (cached && cached.data) return cached;
    if (typeof fetch !== "function") return null;
    try {
      const resp = await fetch("./data/shards/unidades-rmbh.json", { cache: "no-store" });
      if (!resp.ok) return null;
      const data = await resp.json();
      const record = {
        id: data.shardId || "rmbh-unidades-v1",
        updatedAt: Date.now(),
        validUntil: data.validUntil ? Date.parse(data.validUntil) : (Date.now() + 365 * 86400000),
        source: data.source || "offline-shard-rmbh",
        data: data
      };
      await put("shards", record);
      return record;
    } catch (_) {
      return null;
    }
  }

  /* -------------------- Cache Espacial & Interpolacao Offline de Numerais -------------------- */
  const ADDR_CACHE_ID = "rmbh-numerals-cache-v1";
  const MAX_ADDR_POINTS = 600;
  let addrPointsMem = null;

  function haversineM(lat1, lon1, lat2, lon2) {
    if (global.AzContracts && typeof global.AzContracts.haversineMeters === "function") {
      return global.AzContracts.haversineMeters(lat1, lon1, lat2, lon2);
    }
    const R = 6371000;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  }

  async function loadAddressCache() {
    if (Array.isArray(addrPointsMem)) return addrPointsMem;
    const rec = await get("shards", ADDR_CACHE_ID);
    addrPointsMem = rec && Array.isArray(rec.items) ? rec.items : [];
    return addrPointsMem;
  }

  async function persistAddressCache() {
    if (!Array.isArray(addrPointsMem)) return;
    await put("shards", { id: ADDR_CACHE_ID, items: addrPointsMem });
  }

  function upsertAddrItem(list, sample) {
    if (!sample || !Number.isFinite(sample.lat) || !Number.isFinite(sample.lon) || !sample.street) return false;
    const normStreet = String(sample.street).trim();
    const rawNum = sample.number ? String(sample.number).trim() : "";
    const numStr = (rawNum && !/^(?:s\/?n|undefined|null|nan)$/i.test(rawNum)) ? rawNum : "";
    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      if (Math.abs(cur.lat - sample.lat) < 0.00012 && Math.abs(cur.lon - sample.lon) < 0.00012 &&
          String(cur.street).toLowerCase() === normStreet.toLowerCase()) {
        cur.number = numStr || cur.number;
        cur.suburb = sample.suburb || cur.suburb || "";
        cur.city = sample.city || cur.city || "";
        cur.corner = sample.corner || cur.corner || "";
        cur.ts = Date.now();
        return true;
      }
    }
    list.push({
      lat: Number(sample.lat),
      lon: Number(sample.lon),
      street: normStreet,
      number: numStr,
      suburb: String(sample.suburb || "").trim(),
      city: String(sample.city || "").trim(),
      corner: String(sample.corner || "").trim(),
      ts: Date.now()
    });
    if (list.length > MAX_ADDR_POINTS) {
      list.splice(0, list.length - MAX_ADDR_POINTS);
    }
    return true;
  }

  async function recordAddressSample(sample) {
    const list = await loadAddressCache();
    if (upsertAddrItem(list, sample)) {
      await persistAddressCache();
    }
    return list.length;
  }

  async function recordOverpassAddressElements(elements, primaryRoad, suburb, city, mainSample) {
    const list = await loadAddressCache();
    let changed = false;
    if (mainSample && upsertAddrItem(list, mainSample)) changed = true;
    if (Array.isArray(elements)) {
      for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        const tags = el && el.tags;
        const num = tags && tags["addr:housenumber"] ? String(tags["addr:housenumber"]).trim() : "";
        const st = (tags && tags["addr:street"]) || primaryRoad;
        if (!num || !st) continue;
        const eLat = Number(el.lat !== undefined ? el.lat : (el.center && el.center.lat));
        const eLon = Number(el.lon !== undefined ? el.lon : (el.center && el.center.lon));
        if (!Number.isFinite(eLat) || !Number.isFinite(eLon)) continue;
        if (upsertAddrItem(list, { lat: eLat, lon: eLon, street: st, number: num, suburb: suburb, city: city })) {
          changed = true;
        }
      }
    }
    if (changed) await persistAddressCache();
    return list.length;
  }

  /**
   * Resolucao QTH Offline em 3 camadas:
   *  1) Numeral exato em cache (<= 60 m)
   *  2) Interpolacao linear entre 2+ numerais conhecidos da mesma via (<= 220 m)
   *  3) Via / Bairro proximo em cache (<= 450 m)
   */
  async function lookupOfflineQth(lat, lon, opts) {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
    const list = await loadAddressCache();
    if (!list.length) return null;

    const cfg = (opts && typeof opts === "object") ? opts : {};
    const prefRoad = cfg.preferredRoad ? String(cfg.preferredRoad).trim() : "";
    const sameRoadFn = (global.AzContracts && typeof global.AzContracts.isSameNormalizedRoad === "function")
      ? global.AzContracts.isSameNormalizedRoad
      : function (a, b) { return String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase(); };
    const prefMaxM = Number.isFinite(Number(cfg.maxDistM)) ? Number(cfg.maxDistM) : 220;

    let nearestAny = null;
    let nearestAnyDist = Infinity;
    let nearestExact = null;
    let nearestExactDist = Infinity;
    let nearestPrefNumbered = null;
    let nearestPrefDist = Infinity;
    const byStreet = new Map();

    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const d = haversineM(lat, lon, it.lat, it.lon);
      if (d < nearestAnyDist) { nearestAnyDist = d; nearestAny = it; }
      const cleanNum = it.number && !/^(?:s\/?n|undefined|null|nan)$/i.test(String(it.number).trim()) ? String(it.number).trim() : "";
      if (cleanNum && d < nearestExactDist) { nearestExactDist = d; nearestExact = it; }
      if (prefRoad && cleanNum && d <= prefMaxM && sameRoadFn(it.street, prefRoad) && d < nearestPrefDist) {
        nearestPrefDist = d;
        nearestPrefNumbered = it;
      }
      const nInt = parseInt(String(cleanNum || "").replace(/\D+/g, ""), 10);
      if (Number.isFinite(nInt) && d <= 220) {
        const key = String(it.street).trim().toLowerCase();
        if (!byStreet.has(key)) byStreet.set(key, []);
        byStreet.get(key).push({ item: it, numInt: nInt, dist: d });
      }
    }

    // Camada 1: Exata <= 60m
    if (nearestExact && nearestExactDist <= 60) {
      return {
        street: nearestExact.street,
        number: nearestExact.number,
        numberKind: "exact",
        corner: nearestExact.corner || null,
        suburb: nearestExact.suburb || "",
        city: nearestExact.city || "",
        distanceM: Math.round(nearestExactDist),
        source: "idb-numeral-exact"
      };
    }

    // Camada 2: Interpolacao linear na via entre dois pontos com numeral
    const cosLat = Math.cos(lat * Math.PI / 180);
    let bestInterp = null;
    let bestInterpDist = Infinity;
    byStreet.forEach(function (pts) {
      pts.sort(function (a, b) { return a.dist - b.dist; });
      if (pts.length >= 2) {
        const a = pts[0], b = pts[1];
        if (a.dist < bestInterpDist && a.numInt !== b.numInt) {
          const ax = a.item.lon * 111320 * cosLat, ay = a.item.lat * 111320;
          const bx = b.item.lon * 111320 * cosLat, by = b.item.lat * 111320;
          const px = lon * 111320 * cosLat, py = lat * 111320;
          const vx = bx - ax, vy = by - ay;
          const lenSq = vx * vx + vy * vy;
          let t = lenSq > 1 ? ((px - ax) * vx + (py - ay) * vy) / lenSq : 0;
          if (t < 0) t = 0;
          if (t > 1) t = 1;
          const estNum = Math.max(1, Math.round(a.numInt + t * (b.numInt - a.numInt)));
          bestInterpDist = a.dist;
          bestInterp = {
            street: a.item.street,
            number: String(estNum),
            numberKind: "estimated",
            corner: a.item.corner || null,
            suburb: a.item.suburb || "",
            city: a.item.city || "",
            distanceM: Math.round(a.dist),
            source: "idb-numeral-interpolated"
          };
        }
      }
    });
    if (bestInterp) return bestInterp;

    // Camada 2B: Numeral mais proximo da mesma via (util no PC com baixa precisao IP/Wi-Fi)
    if (nearestPrefNumbered) {
      return {
        street: nearestPrefNumbered.street,
        number: nearestPrefNumbered.number,
        numberKind: nearestPrefDist <= 26 ? "exact" : "estimated",
        corner: nearestPrefNumbered.corner || null,
        suburb: nearestPrefNumbered.suburb || "",
        city: nearestPrefNumbered.city || "",
        distanceM: Math.round(nearestPrefDist),
        source: "idb-road-nearest"
      };
    }

    // Camada 3: Fallback de logradouro próximo <= 450m
    if (nearestAny && nearestAnyDist <= 450) {
      return {
        street: nearestAny.street,
        number: nearestAny.number || "",
        numberKind: nearestAny.number ? "estimated" : "none",
        corner: nearestAny.corner || null,
        suburb: nearestAny.suburb || "",
        city: nearestAny.city || "",
        distanceM: Math.round(nearestAnyDist),
        source: "idb-road-fallback"
      };
    }
    return null;
  }

  async function clearStore(store) {
    if (!STORES.includes(store)) return false;
    if (store === "shards") addrPointsMem = [];
    Array.from(memoryFallback.keys()).forEach(function (k) {
      if (k.startsWith(FALLBACK_PREFIX + store + ":")) memoryFallback.delete(k);
    });
    try {
      const prefix = FALLBACK_PREFIX + store + ":";
      for (let i = global.localStorage.length - 1; i >= 0; i--) {
        const k = global.localStorage.key(i);
        if (k && k.startsWith(prefix)) global.localStorage.removeItem(k);
      }
    } catch (_) {}
    const db = await openDb();
    if (db) {
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(store, "readwrite");
          tx.objectStore(store).clear();
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error); };
        });
      } catch (_) {}
    }
    return true;
  }

  async function clearAll() {
    for (let i = 0; i < STORES.length; i++) {
      await clearStore(STORES[i]);
    }
    addrPointsMem = [];
    return true;
  }

  async function getStats() {
    const counts = {};
    let total = 0;
    for (let i = 0; i < STORES.length; i++) {
      const s = STORES[i];
      const rows = await getAll(s);
      counts[s] = rows.length;
      total += rows.length;
    }
    const addrList = await loadAddressCache();
    counts.addressSamples = Array.isArray(addrList) ? addrList.length : 0;
    counts.total = total;
    return counts;
  }

  const FLOORPLANS_RECORD_ID = "az_tac_floorplans_idb_v1";
  const LEGACY_FLOORPLANS_LS_KEY = "az_tac_floorplans_v1";

  async function saveFloorplans(list) {
    const items = Array.isArray(list) ? list : [];
    const ok = await put("packages", { id: FLOORPLANS_RECORD_ID, items: items, updatedAt: Date.now() });
    if (ok) {
      try { if (global.localStorage) global.localStorage.removeItem(LEGACY_FLOORPLANS_LS_KEY); } catch (_) {}
    }
    return ok;
  }

  async function loadFloorplans() {
    const rec = await get("packages", FLOORPLANS_RECORD_ID);
    if (rec && Array.isArray(rec.items) && rec.items.length > 0) {
      return rec.items;
    }
    try {
      if (global.localStorage) {
        const legacyRaw = global.localStorage.getItem(LEGACY_FLOORPLANS_LS_KEY);
        if (legacyRaw) {
          const parsed = JSON.parse(legacyRaw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            await saveFloorplans(parsed);
            return parsed;
          }
        }
      }
    } catch (_) {}
    return rec && Array.isArray(rec.items) ? rec.items : [];
  }

  async function saveState(key, data, mirrorLegacyLs) {
    if (!key) return false;
    var ok = await put("app_state", {
      id: String(key),
      schemaVersion: SCHEMA_VERSION,
      data: data
    });
    if (mirrorLegacyLs && global.localStorage) {
      try {
        global.localStorage.setItem(String(key), JSON.stringify(data));
      } catch (_) {}
    }
    return ok;
  }

  async function loadState(key, legacyLsKey) {
    if (!key) return null;
    var rec = await get("app_state", String(key));
    if (rec && rec.data !== undefined) {
      return rec.data;
    }
    var lsKey = String(legacyLsKey || key);
    try {
      if (global.localStorage) {
        var raw = global.localStorage.getItem(lsKey);
        if (raw !== null && raw !== "") {
          var parsed = JSON.parse(raw);
          await saveState(key, parsed, false);
          return parsed;
        }
      }
    } catch (_) {}
    return null;
  }

  async function migrateLegacyKeys(keys) {
    var list = Array.isArray(keys) ? keys : [];
    var migrated = 0;
    for (var i = 0; i < list.length; i++) {
      var k = String(list[i] || "");
      if (!k) continue;
      var existing = await get("app_state", k);
      if (existing && existing.data !== undefined) continue;
      var val = await loadState(k, k);
      if (val !== null) migrated += 1;
    }
    return { ok: true, migrated: migrated, schemaVersion: SCHEMA_VERSION };
  }

  global.AzIdb = {
    DB_NAME: DB_NAME,
    SCHEMA_VERSION: SCHEMA_VERSION,
    STORES: STORES.slice(),
    put: put,
    get: get,
    getAll: getAll,
    clearStore: clearStore,
    clearAll: clearAll,
    getStats: getStats,
    saveState: saveState,
    loadState: loadState,
    migrateLegacyKeys: migrateLegacyKeys,
    hydrateCoreShards: hydrateCoreShards,
    saveFloorplans: saveFloorplans,
    loadFloorplans: loadFloorplans,
    recordAddressSample: recordAddressSample,
    recordOverpassAddressElements: recordOverpassAddressElements,
    lookupOfflineQth: lookupOfflineQth
  };

  if (typeof global.setTimeout === "function") {
    global.setTimeout(function () {
      migrateLegacyKeys([
        "az_aph_tourniquets_v2", "az_aph_victims_v1", "az_aph_ifak_v1", "az_aph_pharmacy_v1",
        "az_operator_account_v1", "az_biometric_cfg_v1", "az_biometric_last_v1",
        "az_integrity_cfg_v1", "az_tac_saved_pins_v1", "az_tac_geoms_v1"
      ]).catch(function () {});
    }, 1500);
  }
})(window);
