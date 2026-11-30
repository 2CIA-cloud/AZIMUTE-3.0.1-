/* AZIMUTE v3.0.2 — www/js/core/az-idb.js
 * Camada IndexedDB shardeada offline ("azimute_nexo_v1") com fallback localStorage/memória.
 */
(function (global) {
  "use strict";

  const DB_NAME = "azimute_nexo_v1";
  const DB_VERSION = 1;
  const STORES = ["shards", "packages", "sim_logs", "telemetry"];
  const FALLBACK_PREFIX = "az_idb_fb_";

  let dbPromise = null;
  const memoryFallback = new Map();

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      if (typeof indexedDB === "undefined") {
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
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function fbKey(store, id) {
    return FALLBACK_PREFIX + store + ":" + id;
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
          tx.onerror = function () { reject(tx.error); };
        });
        return true;
      } catch (_) {}
    }
    const k = fbKey(store, item.id);
    memoryFallback.set(k, item);
    try { global.localStorage.setItem(k, JSON.stringify(item)); } catch (_) {}
    return true;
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
    const items = [];
    memoryFallback.forEach(function (val, k) {
      if (k.startsWith(FALLBACK_PREFIX + store + ":")) items.push(val);
    });
    return items;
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

  global.AzIdb = {
    DB_NAME: DB_NAME,
    STORES: STORES.slice(),
    put: put,
    get: get,
    getAll: getAll,
    hydrateCoreShards: hydrateCoreShards
  };
})(window);
