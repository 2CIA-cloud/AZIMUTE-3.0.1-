/**
 * AZIMUTE — Camada Leve de Armazenamento de Mensagens (IndexedDB), Outbox e Recibos
 * Stores: "messages" (historico por conversa) e "az_outbox" (fila offline com reenvio automatico).
 */
(function (global) {
  "use strict";

  const DB_NAME = "azimute_msg_v1";
  const DB_VERSION = 1;
  const STORE_MESSAGES = "messages";
  const STORE_OUTBOX = "az_outbox";

  const RECEIPT_STATUS = Object.freeze({
    PENDING: "pending",
    SENT: "sent",
    DELIVERED: "delivered",
    READ: "read"
  });

  const STATUS_RANK = Object.freeze({
    pending: 0,
    sent: 1,
    delivered: 2,
    read: 3
  });

  const RECEIPT_META = Object.freeze({
    pending: Object.freeze({ status: "pending", icon: "clock", checks: 0, color: "#9CA3AF", label: "Pendente" }),
    sent: Object.freeze({ status: "sent", icon: "check", checks: 1, color: "#9CA3AF", label: "Enviada" }),
    delivered: Object.freeze({ status: "delivered", icon: "check-check", checks: 2, color: "#9CA3AF", label: "Entregue" }),
    read: Object.freeze({ status: "read", icon: "check-check", checks: 2, color: "#C5A869", label: "Lida" })
  });

  let dbPromise = null;
  let flushRunning = false;
  const memMessages = new Map();
  const memOutbox = new Map();

  function emitRuntimeEvent(name, detail) {
    try {
      if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.emit === "function") {
        global.AzRuntime.events.emit(name, detail);
      }
    } catch (_) {}
  }

  function createMsgId(prefix) {
    const p = String(prefix || "msg").replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 12) || "msg";
    const tsPart = Date.now().toString(36);
    const cryptoObj = global.crypto || null;
    let randPart = "";
    if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
      const buf = new Uint8Array(6);
      cryptoObj.getRandomValues(buf);
      for (let i = 0; i < buf.length; i++) {
        randPart += buf[i].toString(36).padStart(2, "0");
      }
    } else {
      randPart = Math.floor(Math.random() * 0xFFFFFFFF).toString(36);
    }
    return p + "_" + tsPart + "_" + randPart.slice(0, 10);
  }

  function normalizeStatus(status) {
    const s = String(status || "").toLowerCase();
    return Object.prototype.hasOwnProperty.call(STATUS_RANK, s) ? s : RECEIPT_STATUS.PENDING;
  }

  function pickHigherStatus(currentStatus, nextStatus) {
    const cur = normalizeStatus(currentStatus);
    const nxt = normalizeStatus(nextStatus);
    return STATUS_RANK[nxt] >= STATUS_RANK[cur] ? nxt : cur;
  }

  function getReceiptMeta(status) {
    return RECEIPT_META[normalizeStatus(status)];
  }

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
          if (!db.objectStoreNames.contains(STORE_MESSAGES)) {
            const msgStore = db.createObjectStore(STORE_MESSAGES, { keyPath: "msgId" });
            msgStore.createIndex("by_conv", "convId", { unique: false });
            msgStore.createIndex("by_conv_ts", ["convId", "ts"], { unique: false });
          }
          if (!db.objectStoreNames.contains(STORE_OUTBOX)) {
            const outStore = db.createObjectStore(STORE_OUTBOX, { keyPath: "msgId" });
            outStore.createIndex("by_ts", "createdAt", { unique: false });
          }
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

  async function saveMessage(msg) {
    if (!msg || typeof msg !== "object") return null;
    const msgId = String(msg.msgId || msg.id || createMsgId("msg"));
    const convId = String(msg.convId || msg.roomCode || "global");
    const ts = Number(msg.ts) || Date.now();
    const existing = await getMessageById(msgId);
    const mergedStatus = existing
      ? pickHigherStatus(existing.status, msg.status || existing.status)
      : normalizeStatus(msg.status || RECEIPT_STATUS.PENDING);
    const record = Object.assign({}, existing || {}, msg, {
      msgId: msgId,
      id: msgId,
      convId: convId,
      ts: ts,
      status: mergedStatus,
      updatedAt: Date.now()
    });

    memMessages.set(msgId, record);
    const db = await openDb();
    if (db) {
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_MESSAGES, "readwrite");
          tx.objectStore(STORE_MESSAGES).put(record);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error("msg_save_err")); };
        });
      } catch (_) {}
    }
    return record;
  }

  async function getMessageById(msgId) {
    const id = String(msgId || "");
    if (!id) return null;
    const db = await openDb();
    if (db) {
      try {
        const res = await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_MESSAGES, "readonly");
          const req = tx.objectStore(STORE_MESSAGES).get(id);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { reject(req.error || new Error("msg_get_err")); };
        });
        if (res) memMessages.set(id, res);
        return res;
      } catch (_) {}
    }
    return memMessages.get(id) || null;
  }

  async function listMessages(convId, limit) {
    const cid = String(convId || "");
    const maxItems = Math.max(1, Number(limit) || 50);
    if (!cid) return [];
    const db = await openDb();
    if (db) {
      try {
        const rows = await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_MESSAGES, "readonly");
          const idx = tx.objectStore(STORE_MESSAGES).index("by_conv");
          const req = idx.getAll(cid);
          req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : []); };
          req.onerror = function () { reject(req.error || new Error("msg_list_err")); };
        });
        rows.sort(function (a, b) { return (Number(a.ts) || 0) - (Number(b.ts) || 0); });
        return rows.slice(-maxItems);
      } catch (_) {}
    }
    const list = [];
    memMessages.forEach(function (item) {
      if (item && item.convId === cid) list.push(item);
    });
    list.sort(function (a, b) { return (Number(a.ts) || 0) - (Number(b.ts) || 0); });
    return list.slice(-maxItems);
  }

  async function updateMessageStatus(msgId, status) {
    const id = String(msgId || "");
    if (!id) return null;
    const existing = await getMessageById(id);
    if (!existing) return null;
    const nextStatus = pickHigherStatus(existing.status, status);
    if (nextStatus === existing.status) return existing;
    const updated = Object.assign({}, existing, {
      status: nextStatus,
      updatedAt: Date.now()
    });
    memMessages.set(id, updated);
    const db = await openDb();
    if (db) {
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_MESSAGES, "readwrite");
          tx.objectStore(STORE_MESSAGES).put(updated);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error("msg_status_err")); };
        });
      } catch (_) {}
    }
    emitRuntimeEvent("msg-store:status", {
      msgId: id,
      convId: updated.convId,
      status: nextStatus,
      meta: getReceiptMeta(nextStatus)
    });
    return updated;
  }

  async function enqueueOutbox(entry) {
    if (!entry || typeof entry !== "object") return null;
    const msgId = String(entry.msgId || (entry.payload && (entry.payload.msgId || entry.payload.id)) || createMsgId("msg"));
    const item = {
      msgId: msgId,
      convId: String(entry.convId || ""),
      channel: entry.channel === "room" ? "room" : "direct",
      roomCode: String(entry.roomCode || ""),
      toUid: String(entry.toUid || ""),
      toId: String(entry.toId || ""),
      payload: Object.assign({}, entry.payload || {}, { msgId: msgId }),
      createdAt: Number(entry.createdAt) || Date.now(),
      attempts: Number(entry.attempts) || 0
    };
    memOutbox.set(msgId, item);
    const db = await openDb();
    if (db) {
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_OUTBOX, "readwrite");
          tx.objectStore(STORE_OUTBOX).put(item);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error("outbox_put_err")); };
        });
      } catch (_) {}
    }
    if (entry.messageRecord !== false) {
      await saveMessage(Object.assign({}, item.payload, {
        msgId: msgId,
        convId: item.convId || item.roomCode || item.toUid || "direct",
        ts: item.payload.ts || item.createdAt,
        status: RECEIPT_STATUS.PENDING
      }));
    }
    return item;
  }

  async function listOutbox() {
    const db = await openDb();
    if (db) {
      try {
        const rows = await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_OUTBOX, "readonly");
          const req = tx.objectStore(STORE_OUTBOX).getAll();
          req.onsuccess = function () { resolve(Array.isArray(req.result) ? req.result : []); };
          req.onerror = function () { reject(req.error || new Error("outbox_list_err")); };
        });
        rows.sort(function (a, b) { return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0); });
        return rows;
      } catch (_) {}
    }
    const list = Array.from(memOutbox.values());
    list.sort(function (a, b) { return (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0); });
    return list;
  }

  async function removeOutbox(msgId) {
    const id = String(msgId || "");
    if (!id) return false;
    memOutbox.delete(id);
    const db = await openDb();
    if (db) {
      try {
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_OUTBOX, "readwrite");
          tx.objectStore(STORE_OUTBOX).delete(id);
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error("outbox_del_err")); };
        });
      } catch (_) {}
    }
    return true;
  }

  async function markAsSent(msgId) {
    const id = String(msgId || "");
    if (!id) return null;
    await removeOutbox(id);
    return updateMessageStatus(id, RECEIPT_STATUS.SENT);
  }

  async function flushOutbox() {
    if (flushRunning) return 0;
    if (typeof global.navigator !== "undefined" && global.navigator.onLine === false) return 0;
    const tr = global.AzTransport;
    if (!tr) return 0;

    flushRunning = true;
    let sentCount = 0;
    try {
      const items = await listOutbox();
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (!item || !item.msgId || !item.payload) continue;
        let ok = false;
        if (item.channel === "room") {
          if (typeof tr.isRoomChannelConnected === "function" && tr.isRoomChannelConnected() && typeof tr.publishRoomMessage === "function") {
            ok = Boolean(tr.publishRoomMessage(item.roomCode || item.convId, item.payload));
          }
        } else {
          if (typeof tr.isInviteChannelConnected === "function" && tr.isInviteChannelConnected() && typeof tr.publishInviteSignal === "function") {
            ok = Boolean(tr.publishInviteSignal(item.payload));
          }
        }
        if (ok) {
          await markAsSent(item.msgId);
          sentCount++;
        }
      }
    } finally {
      flushRunning = false;
    }
    if (sentCount > 0) {
      emitRuntimeEvent("msg-store:outbox-flushed", { count: sentCount });
    }
    return sentCount;
  }

  async function clearConversation(convId) {
    const cid = String(convId || "");
    if (!cid) return false;
    memMessages.forEach(function (val, key) {
      if (val && val.convId === cid) memMessages.delete(key);
    });
    const db = await openDb();
    if (db) {
      try {
        const rows = await listMessages(cid, 5000);
        await new Promise(function (resolve, reject) {
          const tx = db.transaction(STORE_MESSAGES, "readwrite");
          const store = tx.objectStore(STORE_MESSAGES);
          for (let i = 0; i < rows.length; i++) {
            store.delete(rows[i].msgId);
          }
          tx.oncomplete = function () { resolve(); };
          tx.onerror = function () { reject(tx.error || new Error("msg_clear_err")); };
        });
      } catch (_) {}
    }
    return true;
  }

  function bindAutoFlush() {
    if (typeof global.addEventListener === "function") {
      global.addEventListener("online", function () { flushOutbox(); });
    }
    try {
      if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.on === "function") {
        global.AzRuntime.events.on("transport:invite-connected", function () { flushOutbox(); });
        global.AzRuntime.events.on("rede:room-connected", function () { flushOutbox(); });
      }
    } catch (_) {}
  }

  bindAutoFlush();

  global.AzMsgStore = {
    DB_NAME: DB_NAME,
    STORE_MESSAGES: STORE_MESSAGES,
    STORE_OUTBOX: STORE_OUTBOX,
    RECEIPT_STATUS: RECEIPT_STATUS,
    RECEIPT_META: RECEIPT_META,
    createMsgId: createMsgId,
    getReceiptMeta: getReceiptMeta,
    saveMessage: saveMessage,
    getMessageById: getMessageById,
    listMessages: listMessages,
    getMessages: listMessages,
    updateMessageStatus: updateMessageStatus,
    enqueueOutbox: enqueueOutbox,
    listOutbox: listOutbox,
    getOutbox: listOutbox,
    markAsSent: markAsSent,
    flushOutbox: flushOutbox,
    clearConversation: clearConversation
  };
})(typeof window !== "undefined" ? window : globalThis);
