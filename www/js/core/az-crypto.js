/* ==========================================================================
   AZIMUTE v3.1.0 — www/js/core/az-crypto.js
   Criptografia AES-GCM-256 autenticada (Web Crypto API) com derivacao HKDF-SHA256
   e hash SHA-256 deterministico para topicos, salas e PINs locais.
   Sem fallback XOR inseguro (recusa downgrade az0:/texto claro).
   ========================================================================== */
(function (global) {
  "use strict";

  const keyCache = new Map();
  const MAG_AZ1 = [0x41, 0x5a, 0x31]; // "AZ1"
  const HKDF_SALT = "AZIMUTE_ROOM_SALT_V3";
  const HKDF_INFO = "azimute-room-aes256-gcm";

  const SHA256_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ]);

  function toUtf8Bytes(input) {
    if (input instanceof Uint8Array) return input;
    return new TextEncoder().encode(String(input == null ? "" : input));
  }

  function sha256BytesSync(input) {
    const msg = toUtf8Bytes(input);
    const bitLen = msg.length * 8;
    const padLen = ((msg.length + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(padLen);
    buf.set(msg, 0);
    buf[msg.length] = 0x80;
    const hi = Math.floor(bitLen / 0x100000000);
    const lo = bitLen >>> 0;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padLen - 8, hi, false);
    dv.setUint32(padLen - 4, lo, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);
    const rotr = function (n, x) { return (x >>> n) | (x << (32 - n)); };

    for (let off = 0; off < padLen; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
        const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
        const ch = (e & f) ^ ((~e) & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    const out = new Uint8Array(32);
    const outDv = new DataView(out.buffer);
    [h0, h1, h2, h3, h4, h5, h6, h7].forEach(function (hv, idx) { outDv.setUint32(idx * 4, hv, false); });
    return out;
  }

  function sha256HexSync(input) {
    const b = sha256BytesSync(input);
    let hex = "";
    for (let i = 0; i < b.length; i++) hex += b[i].toString(16).padStart(2, "0");
    return hex;
  }

  function hmacSha256Sync(keyInput, msgInput) {
    let key = toUtf8Bytes(keyInput);
    if (key.length > 64) key = sha256BytesSync(key);
    const ipad = new Uint8Array(64 + toUtf8Bytes(msgInput).length);
    const opad = new Uint8Array(64 + 32);
    for (let i = 0; i < 64; i++) {
      const kb = i < key.length ? key[i] : 0;
      ipad[i] = kb ^ 0x36;
      opad[i] = kb ^ 0x5c;
    }
    ipad.set(toUtf8Bytes(msgInput), 64);
    opad.set(sha256BytesSync(ipad), 64);
    return sha256BytesSync(opad);
  }

  function hkdfSha25632Sync(ikm, salt, info) {
    const prk = hmacSha256Sync(salt || HKDF_SALT, ikm);
    const infoB = toUtf8Bytes(info || HKDF_INFO);
    const t1 = new Uint8Array(infoB.length + 1);
    t1.set(infoB, 0);
    t1[infoB.length] = 0x01;
    return hmacSha256Sync(prk, t1);
  }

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
    const ikmBytes = toUtf8Bytes("AZIMUTE_AES_GCM_V3::" + norm);
    const saltBytes = toUtf8Bytes(HKDF_SALT);
    const infoBytes = toUtf8Bytes(HKDF_INFO);
    let key = null;
    try {
      const baseKey = await api.subtle.importKey("raw", ikmBytes, "HKDF", false, ["deriveKey"]);
      key = await api.subtle.deriveKey(
        { name: "HKDF", hash: "SHA-256", salt: saltBytes, info: infoBytes },
        baseKey,
        { name: "AES-GCM", length: 256 },
        false,
        ["encrypt", "decrypt"]
      );
    } catch (_) {
      const okm = hkdfSha25632Sync(ikmBytes, saltBytes, infoBytes);
      key = await api.subtle.importKey("raw", okm, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    }
    keyCache.set(norm, key);
    return key;
  }

  function roomTopicHashSync(roomCode, tenantPrefix) {
    const cleanRoom = String(roomCode || "").trim().toUpperCase();
    const ns = String(tenantPrefix || "azimute/v3").trim().toLowerCase().replace(/^\/+|\/+$/g, "") || "azimute/v3";
    return sha256HexSync("AZIMUTE_TOPIC_V3::" + ns + "::" + cleanRoom).slice(0, 16);
  }

  function hashPassSync(roomCode, pass) {
    const raw = "AZROOM_V3::" + String(roomCode || "").trim().toUpperCase() + "::" + String(pass || "");
    return sha256HexSync(raw).slice(0, 24);
  }

  function hashPinSync(userId, pin) {
    const raw = "AZ_LOCAL_PIN_V3::" + String(userId || "").trim().toUpperCase() + "::" + String(pin || "").trim();
    return sha256HexSync(raw);
  }

  async function encryptJson(obj, roomCode) {
    const jsonStr = JSON.stringify(obj || {});
    const api = getSubtle();
    const key = api ? await deriveRoomKey(roomCode) : null;
    if (!api || !key) {
      throw new Error("WebCrypto AES-GCM indisponível — transmissão insegura bloqueada.");
    }
    const iv = api.crypto.getRandomValues(new Uint8Array(12));
    const pt = new TextEncoder().encode(jsonStr);
    const ctBuf = await api.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, pt);
    return "az1:" + bytesToB64(iv) + ":" + bytesToB64(new Uint8Array(ctBuf));
  }

  async function decryptJson(token, roomCode) {
    if (!token || typeof token !== "string") return null;
    if (token.indexOf("az1:") !== 0) {
      return null;
    }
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

  async function encryptBytes(plainBytes, roomCode) {
    const src = plainBytes instanceof Uint8Array ? plainBytes : new Uint8Array(plainBytes || []);
    const api = getSubtle();
    const key = api ? await deriveRoomKey(roomCode) : null;
    if (!api || !key) {
      throw new Error("WebCrypto AES-GCM indisponível para áudio binário.");
    }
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
      return null;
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

  const DEVICE_ID_KEY = "az_crypto_device_identity_v5";
  const REVOKED_KEY = "az_crypto_revoked_devices_v5";
  let cachedDeviceIdentity = null;

  function bufToB64Url(buf) {
    const u8 = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function b64UrlToBuf(s) {
    const pad = String(s || "").replace(/-/g, "+").replace(/_/g, "/");
    const bin = atob(pad);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8.buffer;
  }

  async function ensureDeviceIdentity() {
    if (cachedDeviceIdentity && cachedDeviceIdentity.privateKey && cachedDeviceIdentity.publicKeyJwk) {
      return { deviceKeyId: cachedDeviceIdentity.deviceKeyId, publicKeyJwk: cachedDeviceIdentity.publicKeyJwk };
    }
    const api = getSubtle();
    if (!api) return null;
    try {
      const raw = global.localStorage ? global.localStorage.getItem(DEVICE_ID_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.privateKeyJwk && parsed.publicKeyJwk && parsed.deviceKeyId) {
          const priv = await api.subtle.importKey("jwk", parsed.privateKeyJwk, { name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
          cachedDeviceIdentity = {
            deviceKeyId: parsed.deviceKeyId,
            publicKeyJwk: parsed.publicKeyJwk,
            privateKey: priv
          };
          return { deviceKeyId: cachedDeviceIdentity.deviceKeyId, publicKeyJwk: cachedDeviceIdentity.publicKeyJwk };
        }
      }
    } catch (_) {}

    const kp = await api.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pubJwk = await api.subtle.exportKey("jwk", kp.publicKey);
    const privJwk = await api.subtle.exportKey("jwk", kp.privateKey);
    const devId = "dev_" + sha256HexSync(JSON.stringify(pubJwk)).slice(0, 16);
    cachedDeviceIdentity = { deviceKeyId: devId, publicKeyJwk: pubJwk, privateKey: kp.privateKey };
    const record = { deviceKeyId: devId, publicKeyJwk: pubJwk, privateKeyJwk: privJwk };
    try {
      if (global.localStorage) global.localStorage.setItem(DEVICE_ID_KEY, JSON.stringify(record));
      if (global.AzIdb && typeof global.AzIdb.saveState === "function") global.AzIdb.saveState(DEVICE_ID_KEY, record, false);
    } catch (_) {}
    return { deviceKeyId: devId, publicKeyJwk: pubJwk };
  }

  async function signEnvelope(pkt) {
    if (!pkt || typeof pkt !== "object") return pkt;
    const api = getSubtle();
    if (!api) return pkt;
    const id = await ensureDeviceIdentity();
    if (!id || !cachedDeviceIdentity || !cachedDeviceIdentity.privateKey) return pkt;
    const canonical = [pkt.kind || "", pkt.uid || "", pkt.ts || 0, id.deviceKeyId].join("|");
    const sigBuf = await api.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, cachedDeviceIdentity.privateKey, toUtf8Bytes(canonical));
    pkt._devId = id.deviceKeyId;
    pkt._pub = id.publicKeyJwk;
    pkt._sig = bufToB64Url(sigBuf);
    return pkt;
  }

  async function verifyEnvelope(pkt) {
    if (!pkt || !pkt._sig || !pkt._pub || !pkt._devId) return { valid: false, reason: "missing_sig" };
    const api = getSubtle();
    if (!api) return { valid: false, reason: "no_webcrypto" };
    try {
      const expectedId = "dev_" + sha256HexSync(JSON.stringify(pkt._pub)).slice(0, 16);
      if (expectedId !== pkt._devId) return { valid: false, reason: "key_id_mismatch" };
      const pubKey = await api.subtle.importKey("jwk", pkt._pub, { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
      const canonical = [pkt.kind || "", pkt.uid || "", pkt.ts || 0, pkt._devId].join("|");
      const ok = await api.subtle.verify({ name: "ECDSA", hash: "SHA-256" }, pubKey, b64UrlToBuf(pkt._sig), toUtf8Bytes(canonical));
      return { valid: Boolean(ok), deviceKeyId: pkt._devId };
    } catch (_) {
      return { valid: false, reason: "verify_error" };
    }
  }

  function readRevokedMap() {
    try { return JSON.parse((global.localStorage && global.localStorage.getItem(REVOKED_KEY)) || "{}") || {}; } catch (_) { return {}; }
  }
  function revokeDevice(roomCode, deviceKeyId) {
    const r = String(roomCode || "DEFAULT").trim().toUpperCase();
    const d = String(deviceKeyId || "").trim();
    if (!d) return false;
    const map = readRevokedMap();
    const list = Array.isArray(map[r]) ? map[r] : [];
    if (!list.includes(d)) list.push(d);
    map[r] = list;
    try { if (global.localStorage) global.localStorage.setItem(REVOKED_KEY, JSON.stringify(map)); } catch (_) {}
    return true;
  }
  function unrevokeDevice(roomCode, deviceKeyId) {
    const r = String(roomCode || "DEFAULT").trim().toUpperCase();
    const d = String(deviceKeyId || "").trim();
    const map = readRevokedMap();
    if (!Array.isArray(map[r])) return false;
    map[r] = map[r].filter(function (x) { return x !== d; });
    try { if (global.localStorage) global.localStorage.setItem(REVOKED_KEY, JSON.stringify(map)); } catch (_) {}
    return true;
  }
  function isDeviceRevoked(roomCode, deviceKeyId) {
    if (!deviceKeyId) return false;
    const r = String(roomCode || "DEFAULT").trim().toUpperCase();
    const map = readRevokedMap();
    return Array.isArray(map[r]) && map[r].includes(String(deviceKeyId).trim());
  }
  function listRevokedDevices(roomCode) {
    const r = String(roomCode || "DEFAULT").trim().toUpperCase();
    const map = readRevokedMap();
    return Array.isArray(map[r]) ? map[r].slice() : [];
  }

  // Nota regulatoria: o canal de fallback APRS/K1 em RF trafega em AX.25 aberto (sem criptografia de camada fisica)
  // por restricao do protocolo de radioamador/voz analogo; apenas o canal IP/MQTT aplica AES-GCM-256 + ECDSA.
  global.AzCrypto = {
    version: "5.0.0",
    hasAesGcm: function () { return Boolean(getSubtle()); },
    sha256HexSync: sha256HexSync,
    hkdfSha25632Sync: hkdfSha25632Sync,
    roomTopicHashSync: roomTopicHashSync,
    hashPassSync: hashPassSync,
    hashPinSync: hashPinSync,
    encryptJson: encryptJson,
    decryptJson: decryptJson,
    encryptBytes: encryptBytes,
    decryptBytes: decryptBytes,
    ensureDeviceIdentity: ensureDeviceIdentity,
    getCachedDeviceId: function () { return cachedDeviceIdentity ? cachedDeviceIdentity.deviceKeyId : ""; },
    signEnvelope: signEnvelope,
    verifyEnvelope: verifyEnvelope,
    revokeDevice: revokeDevice,
    unrevokeDevice: unrevokeDevice,
    isDeviceRevoked: isDeviceRevoked,
    listRevokedDevices: listRevokedDevices
  };
})(window);
