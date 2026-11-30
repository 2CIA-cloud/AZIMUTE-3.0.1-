/* ==========================================================================
   AZIMUTE v3.0.1 — www/js/core/az-crypto.js
   Criptografia AES-GCM gratuita e nativa (Web Crypto API) para salas MQTT e payloads.
   Sem chaves no servidor; cada sala deriva chave simétrica localmente via SHA-256.
   ========================================================================== */
(function (global) {
  "use strict";

  const keyCache = new Map();
  const MAG_AZ1 = [0x41, 0x5a, 0x31]; // "AZ1"

  function getSubtle() {
    const c = global.crypto || (typeof window !== "undefined" ? window.crypto : null);
    return (c && c.subtle) ? { crypto: c, subtle: c.subtle } : null;
  }

  function bytesToB64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
  }

  function b64ToBytes(b64) {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  async function deriveRoomKey(roomCode) {
    const norm = String(roomCode || "AZIMUTE").trim().toUpperCase();
    if (keyCache.has(norm)) return keyCache.get(norm);
    const api = getSubtle();
    if (!api) return null;
    const raw = new TextEncoder().encode("AZIMUTE_AES_GCM_V3::" + norm);
    const hash = await api.subtle.digest("SHA-256", raw);
    const key = await api.subtle.importKey("raw", hash, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    keyCache.set(norm, key);
    return key;
  }

  function xorFallback(str, keyStr) {
    const k = String(keyStr || "AZIMUTE");
    let out = "";
    for (let i = 0; i < str.length; i++) out += String.fromCharCode(str.charCodeAt(i) ^ k.charCodeAt(i % k.length));
    return out;
  }

  async function encryptJson(obj, roomCode) {
    const jsonStr = JSON.stringify(obj || {});
    const api = getSubtle();
    const key = api ? await deriveRoomKey(roomCode) : null;
    if (!api || !key) {
      return "az0:" + btoa(xorFallback(unescape(encodeURIComponent(jsonStr)), roomCode || "AZIMUTE"));
    }
    const iv = api.crypto.getRandomValues(new Uint8Array(12));
    const pt = new TextEncoder().encode(jsonStr);
    const ctBuf = await api.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, pt);
    return "az1:" + bytesToB64(iv) + ":" + bytesToB64(new Uint8Array(ctBuf));
  }

  async function decryptJson(token, roomCode) {
    if (!token || typeof token !== "string") return null;
    if (token.indexOf("az1:") === 0) {
      const parts = token.split(":");
      if (parts.length !== 3) return null;
      const api = getSubtle();
      const key = api ? await deriveRoomKey(roomCode) : null;
      if (!api || !key) return null;
      try {
        const iv = b64ToBytes(parts[1]);
        const ct = b64ToBytes(parts[2]);
        const ptBuf = await api.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ct);
        return JSON.parse(new TextDecoder().decode(new Uint8Array(ptBuf)));
      } catch (_) {
        return null;
      }
    }
    if (token.indexOf("az0:") === 0) {
      try {
        return JSON.parse(decodeURIComponent(escape(xorFallback(atob(token.slice(4)), roomCode || "AZIMUTE"))));
      } catch (_) {
        return null;
      }
    }
    try {
      return JSON.parse(decodeURIComponent(escape(xorFallback(atob(token), roomCode || "AZIMUTE"))));
    } catch (_) {
      return null;
    }
  }

  async function encryptBytes(plainBytes, roomCode) {
    const src = plainBytes instanceof Uint8Array ? plainBytes : new Uint8Array(plainBytes || []);
    const api = getSubtle();
    const key = api ? await deriveRoomKey(roomCode) : null;
    if (!api || !key) return src;
    const iv = api.crypto.getRandomValues(new Uint8Array(12));
    const ctBuf = await api.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, src);
    const ct = new Uint8Array(ctBuf);
    const out = new Uint8Array(3 + 12 + ct.length);
    out[0] = MAG_AZ1[0]; out[1] = MAG_AZ1[1]; out[2] = MAG_AZ1[2];
    out.set(iv, 3);
    out.set(ct, 15);
    return out;
  }

  async function decryptBytes(packetBytes, roomCode) {
    const src = packetBytes instanceof Uint8Array ? packetBytes : new Uint8Array(packetBytes || []);
    if (src.length < 18 || src[0] !== MAG_AZ1[0] || src[1] !== MAG_AZ1[1] || src[2] !== MAG_AZ1[2]) {
      return src;
    }
    const api = getSubtle();
    const key = api ? await deriveRoomKey(roomCode) : null;
    if (!api || !key) return null;
    try {
      const iv = src.slice(3, 15);
      const ct = src.slice(15);
      const ptBuf = await api.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ct);
      return new Uint8Array(ptBuf);
    } catch (_) {
      return null;
    }
  }

  global.AzCrypto = {
    version: "3.0.1",
    hasAesGcm: function () { return Boolean(getSubtle()); },
    encryptJson: encryptJson,
    decryptJson: decryptJson,
    encryptBytes: encryptBytes,
    decryptBytes: decryptBytes
  };
})(window);
