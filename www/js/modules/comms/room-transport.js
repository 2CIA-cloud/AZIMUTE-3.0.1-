(function (global) {
  "use strict";

  var ROOM_META_KEY = "az_tac_room_meta_v1";
  var ROOM_META_TTL_MS = 12 * 3600 * 1000;
  var packetHandlers = new Map();

  function computeRoomPassHashSync(room, pass) {
    if (global.AzCrypto && typeof global.AzCrypto.hashPassSync === "function") {
      return global.AzCrypto.hashPassSync(room, pass);
    }
    return String(room || "").trim().toUpperCase() + "::" + String(pass || "");
  }

  function roomTopicHash(room, topicPrefix) {
    if (global.AzCrypto && typeof global.AzCrypto.roomTopicHashSync === "function") {
      return global.AzCrypto.roomTopicHashSync(room, topicPrefix);
    }
    return String(room || "").trim().toUpperCase();
  }

  function readRoomMetaRegistry() {
    try { return JSON.parse(localStorage.getItem(ROOM_META_KEY) || "{}") || {}; } catch (_) { return {}; }
  }

  function writeRoomMetaEntry(room, entry) {
    try {
      var reg = readRoomMetaRegistry();
      reg[String(room || "").trim().toUpperCase()] = entry;
      localStorage.setItem(ROOM_META_KEY, JSON.stringify(reg));
    } catch (_) {}
  }

  function clearRoomMetaEntry(room) {
    try {
      var reg = readRoomMetaRegistry();
      delete reg[String(room || "").trim().toUpperCase()];
      localStorage.setItem(ROOM_META_KEY, JSON.stringify(reg));
    } catch (_) {}
  }

  function registerHandler(kind, fn) {
    if (!kind || typeof fn !== "function") return function () {};
    packetHandlers.set(String(kind), fn);
    return function () { packetHandlers.delete(String(kind)); };
  }

  function dispatchRegistered(pkt) {
    if (!pkt || !pkt.kind) return false;
    var fn = packetHandlers.get(String(pkt.kind));
    if (!fn) return false;
    fn(pkt);
    return true;
  }

  global.AzRoomTransport = {
    ROOM_META_TTL_MS: ROOM_META_TTL_MS,
    computeRoomPassHashSync: computeRoomPassHashSync,
    roomTopicHash: roomTopicHash,
    readRoomMetaRegistry: readRoomMetaRegistry,
    writeRoomMetaEntry: writeRoomMetaEntry,
    clearRoomMetaEntry: clearRoomMetaEntry,
    registerHandler: registerHandler,
    dispatchRegistered: dispatchRegistered
  };
})(window);
