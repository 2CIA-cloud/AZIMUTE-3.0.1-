/**
 * AZIMUTE — Camada Unificada de Transporte, Configuracao de Broker, WebRTC ICE e Ciclo de Vida
 * Centraliza protocolo MQTT 3.1.1 sobre WebSocket, credenciais do broker, servidores STUN/TURN
 * e coordenacao debounced de retomada (foreground / online) para Web, PWA e APK Android.
 */
(function (global) {
  "use strict";

  const BROKER_CFG_KEY = "az_tac_broker_cfg_v1";
  const ICE_CFG_KEY = "az_tac_ice_cfg_v1";
  const DEVICE_UID_KEY = "az_device_uid_v1";
  const USER_PROFILE_KEY = "az_rede_operator_profile_v1";
  const USER_CODE_KEY = "az_user_code_v1";
  const CROCKFORD_B32_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  const DEVICE_SUFFIX_LABELS = Object.freeze({
    "1": "celular principal",
    "2": "secundario",
    "3": "base"
  });
  const DEFAULT_WS_URL = "wss://gff110ff.aka.us-east-1.emqxsl.com:8084/mqtt";
  const DEFAULT_TLS_HOST = "gff110ff.aka.us-east-1.emqxsl.com";
  const DEFAULT_TLS_PORT = 8883;
  const DEFAULT_BROKER_USER = "azimute_op";
  const DEFAULT_BROKER_PASS = "BLACKLIST1";
  const DEFAULT_TOPIC_PREFIX = "azimute/v3";

  const DEFAULT_ICE_SERVERS = Object.freeze([
    Object.freeze({ urls: "stun:stun.l.google.com:19302" }),
    Object.freeze({ urls: "stun:stun1.l.google.com:19302" })
  ]);

  let _cachedEncoder = null;
  let _cachedDecoder = null;

  function getTextEncoder() {
    if (_cachedEncoder) return _cachedEncoder;
    const Ctor = (typeof global.TextEncoder === "function")
      ? global.TextEncoder
      : (typeof TextEncoder === "function" ? TextEncoder : null);
    if (Ctor) _cachedEncoder = new Ctor();
    return _cachedEncoder;
  }

  function getTextDecoder() {
    if (_cachedDecoder) return _cachedDecoder;
    const Ctor = (typeof global.TextDecoder === "function")
      ? global.TextDecoder
      : (typeof TextDecoder === "function" ? TextDecoder : null);
    if (Ctor) _cachedDecoder = new Ctor();
    return _cachedDecoder;
  }

  function getStorage() {
    try {
      return global.localStorage || null;
    } catch (_) {
      return null;
    }
  }

  try {
    const _stBeep = getStorage();
    if (_stBeep) {
      _stBeep.setItem("az_radio_beep", "false");
      _stBeep.setItem("az_radio_audio_enabled", "false");
    }
  } catch (_) {}

  function isRadioBeepEnabled() {
    return false;
  }

  function emitRuntimeEvent(name, detail) {
    try {
      if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.emit === "function") {
        global.AzRuntime.events.emit(name, detail);
      }
    } catch (_) {}
  }

  function toUtf8Bytes(str) {
    const text = String(str == null ? "" : str);
    const enc = getTextEncoder();
    if (enc) return enc.encode(text);
    const uri = unescape(encodeURIComponent(text));
    const out = new Uint8Array(uri.length);
    for (let i = 0; i < uri.length; i++) out[i] = uri.charCodeAt(i);
    return out;
  }

  function decodeUtf8Bytes(bytes) {
    if (!bytes || !bytes.length) return "";
    const dec = getTextDecoder();
    if (dec) return dec.decode(bytes);
    let bin = "";
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    try {
      return decodeURIComponent(escape(bin));
    } catch (_) {
      return bin;
    }
  }

  function normalizeTopicPrefix(prefix, fallback) {
    const fb = String(fallback || DEFAULT_TOPIC_PREFIX);
    return String(prefix || fb).trim().replace(/^\/+|\/+$/g, "") || fb;
  }

  function resolveTlsHost(rawHost, wsUrl, fallbackHost) {
    const trimmed = String(rawHost || "").trim();
    if (trimmed) return trimmed;
    try {
      const host = new URL(wsUrl || DEFAULT_WS_URL).hostname;
      if (host) return host;
    } catch (_) {}
    return fallbackHost || DEFAULT_TLS_HOST;
  }

  /**
   * Retorna a configuracao ativa do broker MQTT mesclando perfil tenant e localStorage.
   */
  function getBrokerConfig() {
    const profilePrefix = (typeof global.azGetTenantProfile === "function" && global.azGetTenantProfile() && global.azGetTenantProfile().topicPrefix)
      || DEFAULT_TOPIC_PREFIX;
    const defaults = {
      wsUrl: DEFAULT_WS_URL,
      tlsHost: DEFAULT_TLS_HOST,
      tlsPort: DEFAULT_TLS_PORT,
      username: DEFAULT_BROKER_USER,
      password: DEFAULT_BROKER_PASS,
      tenantPrefix: profilePrefix,
      customEnabled: false
    };
    const ls = getStorage();
    if (!ls) return defaults;
    try {
      const raw = ls.getItem(BROKER_CFG_KEY);
      if (!raw) return defaults;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return defaults;
      const rawWsUrl = String(parsed.wsUrl || "").trim();
      const rawTlsHost = String(parsed.tlsHost || "").trim();
      const ns = normalizeTopicPrefix(parsed.tenantPrefix, defaults.tenantPrefix);
      const pointsToLegacyEmqx = /broker\.emqx\.io/i.test(rawWsUrl) || /broker\.emqx\.io/i.test(rawTlsHost);
      if (pointsToLegacyEmqx) {
        const migrated = {
          wsUrl: DEFAULT_WS_URL,
          tlsHost: DEFAULT_TLS_HOST,
          tlsPort: DEFAULT_TLS_PORT,
          username: DEFAULT_BROKER_USER,
          password: DEFAULT_BROKER_PASS,
          tenantPrefix: ns,
          customEnabled: false
        };
        try { ls.setItem(BROKER_CFG_KEY, JSON.stringify(migrated)); } catch (_) {}
        return migrated;
      }
      const wsUrl = rawWsUrl || defaults.wsUrl;
      const tlsHost = resolveTlsHost(parsed.tlsHost, wsUrl, defaults.tlsHost);
      const tlsPort = Math.max(1, Math.min(65535, parseInt(parsed.tlsPort, 10) || DEFAULT_TLS_PORT));
      const isDefaultServer = wsUrl === DEFAULT_WS_URL || tlsHost === DEFAULT_TLS_HOST;
      let username = parsed.username !== undefined ? String(parsed.username || "").trim() : DEFAULT_BROKER_USER;
      let password = parsed.password !== undefined ? String(parsed.password || "") : DEFAULT_BROKER_PASS;
      if (isDefaultServer && !username) {
        username = DEFAULT_BROKER_USER;
        if (!password) password = DEFAULT_BROKER_PASS;
      } else if (isDefaultServer && username === DEFAULT_BROKER_USER && !password) {
        password = DEFAULT_BROKER_PASS;
      }
      const isCustom = wsUrl !== DEFAULT_WS_URL ||
        tlsHost !== DEFAULT_TLS_HOST ||
        tlsPort !== DEFAULT_TLS_PORT ||
        username !== DEFAULT_BROKER_USER ||
        password !== DEFAULT_BROKER_PASS;
      return {
        wsUrl: wsUrl,
        tlsHost: tlsHost,
        tlsPort: tlsPort,
        username: username,
        password: password,
        tenantPrefix: ns,
        customEnabled: Boolean(isCustom || (parsed.customEnabled && (username !== DEFAULT_BROKER_USER || wsUrl !== DEFAULT_WS_URL)))
      };
    } catch (_) {
      return defaults;
    }
  }

  /**
   * Persiste configuracao do broker MQTT e notifica interessados no barramento runtime.
   */
  function saveBrokerConfig(nextCfg) {
    const cur = getBrokerConfig();
    const input = nextCfg || {};
    const merged = Object.assign({}, cur, input);
    const rawWs = String(merged.wsUrl || "").trim();
    const rawHost = input.tlsHost !== undefined ? String(input.tlsHost || "").trim() : "";
    const pointsToLegacyEmqx = /broker\.emqx\.io/i.test(rawWs) || /broker\.emqx\.io/i.test(rawHost);
    merged.wsUrl = (rawWs && !/broker\.emqx\.io/i.test(rawWs)) ? rawWs : DEFAULT_WS_URL;
    const rawExplicitHost = (input.tlsHost !== undefined && !pointsToLegacyEmqx)
      ? input.tlsHost
      : (merged.wsUrl !== cur.wsUrl ? "" : cur.tlsHost);
    merged.tlsHost = resolveTlsHost(rawExplicitHost, merged.wsUrl, DEFAULT_TLS_HOST);
    merged.tlsPort = Math.max(1, Math.min(65535, parseInt(merged.tlsPort, 10) || DEFAULT_TLS_PORT));
    merged.username = String(merged.username !== undefined ? merged.username : DEFAULT_BROKER_USER).trim();
    merged.password = String(merged.password !== undefined ? merged.password : DEFAULT_BROKER_PASS);
    const isDefaultServer = merged.wsUrl === DEFAULT_WS_URL || merged.tlsHost === DEFAULT_TLS_HOST;
    if (pointsToLegacyEmqx || (isDefaultServer && !merged.username)) {
      merged.username = DEFAULT_BROKER_USER;
      if (!merged.password || pointsToLegacyEmqx) merged.password = DEFAULT_BROKER_PASS;
    } else if (isDefaultServer && merged.username === DEFAULT_BROKER_USER && !merged.password) {
      merged.password = DEFAULT_BROKER_PASS;
    }
    merged.tenantPrefix = normalizeTopicPrefix(merged.tenantPrefix, DEFAULT_TOPIC_PREFIX);
    merged.customEnabled = Boolean(
      merged.wsUrl !== DEFAULT_WS_URL ||
      merged.tlsHost !== DEFAULT_TLS_HOST ||
      merged.tlsPort !== DEFAULT_TLS_PORT ||
      merged.username !== DEFAULT_BROKER_USER ||
      merged.password !== DEFAULT_BROKER_PASS
    );
    const ls = getStorage();
    if (ls) {
      try { ls.setItem(BROKER_CFG_KEY, JSON.stringify(merged)); } catch (_) {}
    }
    emitRuntimeEvent("transport:broker-updated", merged);
    return merged;
  }

  function getTopicPrefix() {
    return getBrokerConfig().tenantPrefix || DEFAULT_TOPIC_PREFIX;
  }

  function cloneIceEntry(entry) {
    if (!entry || typeof entry !== "object") return null;
    const urls = Array.isArray(entry.urls)
      ? entry.urls.map(function (u) { return String(u || "").trim(); }).filter(Boolean)
      : String(entry.urls || "").trim();
    if (!urls || (Array.isArray(urls) && !urls.length)) return null;
    const copy = { urls: urls };
    if (entry.username != null && String(entry.username) !== "") copy.username = String(entry.username);
    if (entry.credential != null && String(entry.credential) !== "") copy.credential = String(entry.credential);
    return copy;
  }

  /**
   * Retorna lista limpa de servidores ICE (STUN/TURN) para todas as sessoes WebRTC.
   */
  function getIceServers() {
    if (Array.isArray(global.AZIMUTE_ICE_SERVERS) && global.AZIMUTE_ICE_SERVERS.length) {
      const globalList = global.AZIMUTE_ICE_SERVERS.map(cloneIceEntry).filter(Boolean);
      if (globalList.length) return globalList;
    }
    const ls = getStorage();
    if (ls) {
      try {
        const raw = ls.getItem(ICE_CFG_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length) {
            const custom = parsed.map(cloneIceEntry).filter(Boolean);
            if (custom.length) return custom;
          }
        }
      } catch (_) {}
    }
    return DEFAULT_ICE_SERVERS.map(cloneIceEntry);
  }

  /**
   * Permite atualizar dinamicamente a lista de servidores STUN/TURN (ex.: migracao MediaMTX/TURN).
   */
  function saveIceServers(servers) {
    const clean = Array.isArray(servers) ? servers.map(cloneIceEntry).filter(Boolean) : [];
    const ls = getStorage();
    if (ls) {
      try {
        if (clean.length) ls.setItem(ICE_CFG_KEY, JSON.stringify(clean));
        else ls.removeItem(ICE_CFG_KEY);
      } catch (_) {}
    }
    emitRuntimeEvent("transport:ice-updated", clean);
    return getIceServers();
  }

  function encodeStrBytes(str) {
    const utf8 = toUtf8Bytes(str);
    const out = new Uint8Array(2 + utf8.length);
    out[0] = (utf8.length >> 8) & 0xff;
    out[1] = utf8.length & 0xff;
    out.set(utf8, 2);
    return out;
  }

  function mqttEncodeStr(str) {
    return Array.from(encodeStrBytes(str));
  }

  function mqttEncodeVarLen(len) {
    const out = [];
    let rem = Math.max(0, Number(len) || 0);
    do {
      let b = rem % 128;
      rem = Math.floor(rem / 128);
      if (rem > 0) b |= 128;
      out.push(b);
    } while (rem > 0);
    return out;
  }

  function concatUint8(parts) {
    let total = 0;
    for (let i = 0; i < parts.length; i++) {
      total += parts[i].length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (let i = 0; i < parts.length; i++) {
      out.set(parts[i], offset);
      offset += parts[i].length;
    }
    return out;
  }

  function buildMqttPacket(fixedHeaderByte, bodyParts) {
    const body = concatUint8(bodyParts);
    const varLen = new Uint8Array(mqttEncodeVarLen(body.length));
    const frame = new Uint8Array(1 + varLen.length + body.length);
    frame[0] = fixedHeaderByte & 0xff;
    frame.set(varLen, 1);
    frame.set(body, 1 + varLen.length);
    return frame;
  }

  /**
   * Monta quadro CONNECT MQTT 3.1.1 com suporte a autenticacao username/password e cleanSession.
   */
  function buildMqttConnectFrame(clientId, brokerCfg, keepAliveSec, options) {
    const cfg = (brokerCfg && typeof brokerCfg === "object") ? brokerCfg : getBrokerConfig();
    const opts = (options && typeof options === "object") ? options : {};
    const cid = String(clientId || ("az_" + Math.floor(1000 + Math.random() * 8999)));
    const ka = Math.max(10, Math.min(65535, parseInt(keepAliveSec, 10) || 60));
    const hasUser = Boolean(cfg && cfg.username);
    const hasPass = Boolean(hasUser && cfg && cfg.password);
    const cleanSession = opts.cleanSession !== undefined
      ? Boolean(opts.cleanSession)
      : (cfg && cfg.cleanSession !== undefined ? Boolean(cfg.cleanSession) : true);
    const flags = (cleanSession ? 0x02 : 0x00) | (hasUser ? 0x80 : 0) | (hasPass ? 0x40 : 0);
    const header = new Uint8Array([
      0x00, 0x04, 0x4d, 0x51, 0x54, 0x54,
      0x04, flags,
      (ka >> 8) & 0xff, ka & 0xff
    ]);
    const parts = [header, encodeStrBytes(cid)];
    if (hasUser) parts.push(encodeStrBytes(cfg.username));
    if (hasPass) parts.push(encodeStrBytes(cfg.password));
    return buildMqttPacket(0x10, parts);
  }

  /**
   * Monta quadro SUBSCRIBE MQTT 3.1.1 para um topico ou lista de topicos.
   */
  function buildMqttSubscribeFrame(packetId, topics, defaultQos) {
    const pid = Math.max(1, Math.min(65535, parseInt(packetId, 10) || 1));
    const qosFallback = (defaultQos === 1 || defaultQos === 2) ? defaultQos : 0;
    const list = Array.isArray(topics) ? topics : [topics];
    const parts = [new Uint8Array([(pid >> 8) & 0xff, pid & 0xff])];
    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      const topicStr = typeof item === "string" ? item : String(item && item.topic || "");
      if (!topicStr) continue;
      const qos = (typeof item === "object" && item && (item.qos === 0 || item.qos === 1 || item.qos === 2))
        ? item.qos
        : qosFallback;
      parts.push(encodeStrBytes(topicStr));
      parts.push(new Uint8Array([qos & 0x03]));
    }
    return buildMqttPacket(0x82, parts);
  }

  let _memoryUserCode = "";

  function generateCrockfordBase32(len) {
    const size = Math.max(1, Number(len) || 8);
    const cryptoObj = global.crypto || null;
    let out = "";
    if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
      const bytes = new Uint8Array(size);
      cryptoObj.getRandomValues(bytes);
      for (let i = 0; i < size; i++) {
        out += CROCKFORD_B32_ALPHABET[bytes[i] & 31];
      }
      return out;
    }
    for (let i = 0; i < size; i++) {
      out += CROCKFORD_B32_ALPHABET[Math.floor(Math.random() * 32)];
    }
    return out;
  }

  function normalizeDeviceSuffix(suffix) {
    const s = String(suffix == null ? "" : suffix).replace(/[^123]/g, "");
    return (s === "1" || s === "2" || s === "3") ? s : "";
  }

  /**
   * Valida e normaliza codigo no formato AZ-XXXX (ou legado AZ-XXXX-XXXX) Crockford Base32 com sufixo opcional (-1, -2, -3).
   */
  function parseUserCode(raw) {
    const compact = String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = /^AZ([0-9A-HJKMNP-TV-Z]{4}|[0-9A-HJKMNP-TV-Z]{8})([123])?$/.exec(compact);
    if (!m) return null;
    const body = m[1];
    const suffix = m[2] || "";
    const baseCode = body.length === 8
      ? ("AZ-" + body.slice(0, 4) + "-" + body.slice(4, 8))
      : ("AZ-" + body);
    const fullCode = suffix ? (baseCode + "-" + suffix) : baseCode;
    return {
      baseCode: baseCode,
      suffix: suffix,
      suffixLabel: suffix ? DEVICE_SUFFIX_LABELS[suffix] : "",
      fullCode: fullCode,
      baseCompact: "AZ" + body,
      compact: "AZ" + body + suffix
    };
  }

  function readLockedProfileCode(ls) {
    if (!ls) return null;
    try {
      const rawProf = ls.getItem(USER_PROFILE_KEY);
      if (rawProf) {
        const prof = JSON.parse(rawProf);
        if (prof && typeof prof === "object") {
          const parsedProf = parseUserCode(prof.azCode || prof.userCode || prof.uid);
          if (parsedProf) {
            const profSuffix = normalizeDeviceSuffix(prof.azDeviceSuffix || parsedProf.suffix);
            return parseUserCode(parsedProf.baseCode + (profSuffix ? ("-" + profSuffix) : ""));
          }
        }
      }
    } catch (_) {}
    try {
      const fromCodeKey = parseUserCode(ls.getItem(USER_CODE_KEY));
      if (fromCodeKey) return fromCodeKey;
    } catch (_) {}
    try {
      const fromDevKey = parseUserCode(ls.getItem(DEVICE_UID_KEY));
      if (fromDevKey) return fromDevKey;
    } catch (_) {}
    return null;
  }

  function persistLockedProfileCode(ls, parsed) {
    if (!ls || !parsed) return;
    try {
      let prof = {};
      const rawProf = ls.getItem(USER_PROFILE_KEY);
      if (rawProf) {
        const existing = JSON.parse(rawProf);
        if (existing && typeof existing === "object") prof = existing;
      }
      // Trava o codigo base imutavel no perfil: nunca sobrescreve um azCode valido ja gravado.
      const alreadyLocked = parseUserCode(prof.azCode || prof.userCode);
      const lockedBase = alreadyLocked ? alreadyLocked.baseCode : parsed.baseCode;
      const suffix = normalizeDeviceSuffix(parsed.suffix || prof.azDeviceSuffix);
      const finalCode = suffix ? (lockedBase + "-" + suffix) : lockedBase;
      prof.azCode = lockedBase;
      prof.azCodeLocked = true;
      if (suffix) prof.azDeviceSuffix = suffix;
      else delete prof.azDeviceSuffix;
      if (!prof.uid || !parseUserCode(prof.uid)) prof.uid = finalCode;
      ls.setItem(USER_PROFILE_KEY, JSON.stringify(prof));
      ls.setItem(USER_CODE_KEY, finalCode);
      ls.setItem(DEVICE_UID_KEY, finalCode);
    } catch (_) {}
  }

  /**
   * Retorna ou gera e trava no perfil do usuario o codigo fixo imutavel AZ-XXXX,
   * aceitando sufixo opcional de dispositivo (-1 celular principal, -2 secundario, -3 base).
   */
  function getOrLockUserCode(deviceSuffix) {
    const ls = getStorage();
    let parsed = readLockedProfileCode(ls);
    if (!parsed) {
      const memParsed = parseUserCode(_memoryUserCode);
      if (memParsed) {
        parsed = memParsed;
      } else {
        const body = generateCrockfordBase32(4);
        parsed = parseUserCode("AZ-" + body);
      }
    }
    const reqSuffix = normalizeDeviceSuffix(deviceSuffix);
    const activeSuffix = reqSuffix || parsed.suffix || "";
    const resolved = parseUserCode(parsed.baseCode + (activeSuffix ? ("-" + activeSuffix) : "")) || parsed;
    _memoryUserCode = resolved.fullCode;
    persistLockedProfileCode(ls, resolved);
    return resolved.fullCode;
  }

  function setDeviceCodeSuffix(deviceSuffix) {
    const ls = getStorage();
    const locked = parseUserCode(getOrLockUserCode());
    if (!locked) return "";
    const suffix = normalizeDeviceSuffix(deviceSuffix);
    const nextCode = suffix ? (locked.baseCode + "-" + suffix) : locked.baseCode;
    const nextParsed = parseUserCode(nextCode) || locked;
    _memoryUserCode = nextParsed.fullCode;
    if (ls) {
      try {
        let prof = {};
        const rawProf = ls.getItem(USER_PROFILE_KEY);
        if (rawProf) {
          const existing = JSON.parse(rawProf);
          if (existing && typeof existing === "object") prof = existing;
        }
        prof.azCode = locked.baseCode;
        prof.azCodeLocked = true;
        if (suffix) prof.azDeviceSuffix = suffix;
        else delete prof.azDeviceSuffix;
        prof.uid = nextParsed.fullCode;
        ls.setItem(USER_PROFILE_KEY, JSON.stringify(prof));
        ls.setItem(USER_CODE_KEY, nextParsed.fullCode);
        ls.setItem(DEVICE_UID_KEY, nextParsed.fullCode);
      } catch (_) {}
    }
    return nextParsed.fullCode;
  }

  /**
   * Retorna ou gera identificador unico persistente por aparelho no localStorage,
   * usando o codigo imutavel AZ-XXXX-XXXX travado no perfil do usuario.
   */
  function getPersistentDeviceUid() {
    return getOrLockUserCode();
  }

  function getPersistentDeviceClientId(channelTag) {
    const devUid = getPersistentDeviceUid();
    const tag = String(channelTag || "cli").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 10) || "cli";
    return ("azimute_" + devUid + "_" + tag).slice(0, 48);
  }

  function getWebClientId(uid) {
    const raw = String(uid || getPersistentDeviceUid() || "op").replace(/[^a-zA-Z0-9]/g, "").slice(0, 16) || "op";
    return "azweb_" + raw;
  }

  /**
   * Monta quadro PUBLISH MQTT 3.1.1 para texto ou binario com suporte opcional a retained/qos.
   */
  function buildMqttPublishFrame(topic, payload, options) {
    const opts = (options && typeof options === "object") ? options : {};
    const retainBit = (options === true || opts.retain === true) ? 0x01 : 0x00;
    const qos = opts.qos === 1 ? 1 : 0;
    const qosBits = qos === 1 ? 0x02 : 0x00;
    const topicPart = encodeStrBytes(topic);
    let payloadPart;
    if (payload instanceof Uint8Array) {
      payloadPart = payload;
    } else if (typeof ArrayBuffer !== "undefined" && payload instanceof ArrayBuffer) {
      payloadPart = new Uint8Array(payload);
    } else if (typeof ArrayBuffer !== "undefined" && ArrayBuffer.isView && ArrayBuffer.isView(payload)) {
      payloadPart = new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength);
    } else {
      payloadPart = toUtf8Bytes(payload);
    }
    const parts = [topicPart];
    if (qos > 0) {
      const pid = Math.max(1, Math.min(65535, parseInt(opts.packetId, 10) || 1));
      parts.push(new Uint8Array([(pid >> 8) & 0xff, pid & 0xff]));
    }
    parts.push(payloadPart);
    return buildMqttPacket(0x30 | qosBits | retainBit, parts);
  }

  function buildMqttPubackFrame(packetId) {
    const pid = Math.max(1, Math.min(65535, parseInt(packetId, 10) || 1));
    return new Uint8Array([0x40, 0x02, (pid >> 8) & 0xff, pid & 0xff]);
  }

  function buildMqttPingFrame() {
    return new Uint8Array([0xC0, 0x00]);
  }

  /**
   * Decodifica multiplos quadros MQTT coalescidos em um unico frame WebSocket.
   */
  function decodeMqttIncomingFrames(buf) {
    const frames = [];
    if (!buf || !buf.length) return frames;
    let off = 0;
    while (off + 2 <= buf.length) {
      const headerByte = buf[off];
      const ptype = (headerByte & 0xf0) >> 4;
      let lenIdx = off + 1;
      let mult = 1;
      let remLen = 0;
      let lenDone = false;
      while (lenIdx < buf.length) {
        const b = buf[lenIdx++];
        remLen += (b & 0x7f) * mult;
        mult *= 128;
        if ((b & 0x80) === 0) { lenDone = true; break; }
        if (mult > 2097152) break;
      }
      if (!lenDone) break;
      const end = lenIdx + remLen;
      if (end > buf.length) break;
      if (ptype === 2 && remLen >= 2) {
        frames.push({
          type: "CONNACK",
          flags: headerByte & 0x0f,
          sessionPresent: buf[lenIdx] & 0x01,
          returnCode: buf[lenIdx + 1]
        });
      } else if (ptype === 3 && remLen >= 3) {
        const tLen = (buf[lenIdx] << 8) | buf[lenIdx + 1];
        let pStart = lenIdx + 2 + tLen;
        const qos = (headerByte & 0x06) >> 1;
        let packetId = 0;
        if (pStart <= end) {
          const topic = decodeUtf8Bytes(buf.slice(lenIdx + 2, lenIdx + 2 + tLen));
          if (qos > 0 && pStart + 2 <= end) {
            packetId = (buf[pStart] << 8) | buf[pStart + 1];
            pStart += 2;
          }
          if (pStart <= end) {
            frames.push({
              type: "PUBLISH",
              flags: headerByte & 0x0f,
              qos: qos,
              packetId: packetId,
              topic: topic,
              payload: buf.slice(pStart, end)
            });
          }
        }
      } else if (ptype === 4 && remLen >= 2) {
        frames.push({
          type: "PUBACK",
          packetId: (buf[lenIdx] << 8) | buf[lenIdx + 1]
        });
      } else if (ptype === 9) {
        frames.push({ type: "SUBACK" });
      } else if (ptype === 13) {
        frames.push({ type: "PINGRESP" });
      } else if (ptype === 14) {
        frames.push({ type: "DISCONNECT" });
      }
      off = end;
    }
    return frames;
  }

  /**
   * Cria cliente MQTT WebSocket gerenciado com autenticacao automatica via getBrokerConfig(),
   * keepalive e reconexao simples para canais auxiliares (ex.: Account Sync).
   */
  function createMqttClient(options) {
    const opts = options || {};
    let ws = null;
    let pingTimer = null;
    let reconnectTimer = null;
    let disposed = false;
    let connacked = false;
    let nextPacketId = 1;

    function allocPacketId() {
      const pid = nextPacketId;
      nextPacketId = nextPacketId >= 65535 ? 1 : (nextPacketId + 1);
      return pid;
    }

    function clearTimers() {
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
      if (reconnectTimer) { clearTimeout(reconnectTimer); reconnectTimer = null; }
    }

    function connect() {
      if (disposed) return false;
      if (typeof opts.canConnect === "function" && !opts.canConnect()) return false;
      if (typeof global.WebSocket !== "function") return false;
      if (ws && (ws.readyState === 0 || ws.readyState === 1)) return true;

      const cfg = getBrokerConfig();
      const fixedCid = typeof opts.clientId === "function"
        ? String(opts.clientId() || "").trim()
        : String(opts.clientId || "").trim();
      const cidPrefix = String(opts.clientIdPrefix || "az_cli").replace(/[^a-zA-Z0-9_]/g, "");
      const suffix = typeof opts.clientIdSuffix === "function"
        ? String(opts.clientIdSuffix() || "").replace(/[^a-zA-Z0-9_]/g, "")
        : "";
      const clientId = fixedCid
        ? fixedCid.slice(0, 48)
        : (suffix
          ? (cidPrefix + "_" + getPersistentDeviceUid().slice(0, 8) + "_" + suffix).slice(0, 48)
          : getPersistentDeviceClientId(cidPrefix));
      const cleanSession = opts.cleanSession !== undefined ? Boolean(opts.cleanSession) : true;
      const defaultSubQos = (opts.defaultSubscribeQos === 1 || opts.defaultSubscribeQos === 2)
        ? opts.defaultSubscribeQos
        : 0;

      try {
        const sock = new global.WebSocket(cfg.wsUrl || DEFAULT_WS_URL, "mqtt");
        sock.binaryType = "arraybuffer";
        ws = sock;

        sock.onopen = function () {
          try {
            sock.send(buildMqttConnectFrame(clientId, cfg, opts.keepAliveSec || 60, { cleanSession: cleanSession }));
          } catch (_) {}
        };

        sock.onmessage = function (ev) {
          const raw = ev && ev.data ? new Uint8Array(ev.data) : null;
          if (!raw || !raw.length) return;
          const frames = decodeMqttIncomingFrames(raw);
          for (let i = 0; i < frames.length; i++) {
            const frm = frames[i];
            if (frm.type === "CONNACK") {
              if (frm.returnCode === 0) {
                connacked = true;
                const topics = typeof opts.getTopics === "function" ? opts.getTopics() : opts.topics;
                if (topics && (!Array.isArray(topics) || topics.length)) {
                  try { sock.send(buildMqttSubscribeFrame(2, topics, defaultSubQos)); } catch (_) {}
                }
                clearInterval(pingTimer);
                pingTimer = setInterval(function () {
                  if (sock.readyState === 1) {
                    try { sock.send(buildMqttPingFrame()); } catch (_) {}
                  }
                }, Math.max(5000, Number(opts.pingIntervalMs) || 28000));
                if (typeof opts.onConnack === "function") opts.onConnack(frm, sock);
              } else {
                try { sock.close(); } catch (_) {}
              }
            } else if (frm.type === "DISCONNECT") {
              try { sock.close(); } catch (_) {}
            } else if (frm.type === "PUBACK") {
              if (typeof opts.onPuback === "function") opts.onPuback(frm.packetId, frm);
            } else if (frm.type === "PUBLISH") {
              if (frm.qos === 1 && frm.packetId > 0 && sock.readyState === 1) {
                try { sock.send(buildMqttPubackFrame(frm.packetId)); } catch (_) {}
              }
              if (typeof opts.onPublish === "function") {
                opts.onPublish(frm.topic, decodeUtf8Bytes(frm.payload), frm);
              }
            }
          }
        };

        sock.onerror = function (err) {
          if (typeof opts.onError === "function") opts.onError(err);
        };

        sock.onclose = function () {
          connacked = false;
          clearInterval(pingTimer);
          pingTimer = null;
          if (ws === sock) ws = null;
          if (typeof opts.onClose === "function") opts.onClose(sock);
          if (disposed || sock._manual) return;
          if (typeof opts.shouldReconnect === "function" && !opts.shouldReconnect()) return;
          clearTimeout(reconnectTimer);
          reconnectTimer = setTimeout(connect, Math.max(1000, Number(opts.reconnectDelayMs) || 6000));
          if (reconnectTimer && typeof reconnectTimer.unref === "function") reconnectTimer.unref();
        };
        return true;
      } catch (_) {
        return false;
      }
    }

    function publish(topic, payload, options) {
      if (!ws || ws.readyState !== 1 || !connacked || !topic) return false;
      try {
        const pubOpts = (options && typeof options === "object")
          ? Object.assign({}, options)
          : (options === true ? { retain: true } : {});
        if (pubOpts.qos === 1 && !pubOpts.packetId) {
          pubOpts.packetId = allocPacketId();
        }
        ws.send(buildMqttPublishFrame(topic, payload, pubOpts));
        return true;
      } catch (_) {
        return false;
      }
    }

    function stop() {
      connacked = false;
      clearTimers();
      if (ws) {
        const closing = ws;
        ws = null;
        try { closing._manual = true; closing.close(); } catch (_) {}
      }
    }

    function dispose() {
      disposed = true;
      stop();
    }

    return {
      connect: connect,
      publish: publish,
      stop: stop,
      dispose: dispose,
      isConnected: function () { return Boolean(ws && ws.readyState === 1 && connacked); }
    };
  }

  /**
   * Consolida eventos redundantes de retomada (visibilitychange, online, pageshow, focus)
   * em um unico callback debounced, preservando resposta imediata para hidden e offline.
   */
  function bindResumeLifecycle(options) {
    const opts = options || {};
    const win = opts.win || (typeof global.window !== "undefined" ? global.window : global);
    const doc = opts.doc || global.document || null;
    const debounceMs = Math.max(0, Number(opts.debounceMs != null ? opts.debounceMs : 80));
    let timer = null;
    let disposed = false;
    let wasOffline = false;
    const pendingReasons = new Set();

    function flushResume() {
      timer = null;
      if (disposed) return;
      if (doc && doc.hidden) {
        pendingReasons.clear();
        return;
      }
      const reasons = Array.from(pendingReasons);
      pendingReasons.clear();
      const fromOnline = reasons.indexOf("online") !== -1 || wasOffline;
      wasOffline = false;
      if (typeof opts.onResume === "function") {
        opts.onResume({
          reason: reasons[reasons.length - 1] || "resume",
          reasons: reasons,
          fromOnline: fromOnline
        });
      }
    }

    function scheduleResume(reason) {
      if (disposed) return;
      if (doc && doc.hidden) return;
      pendingReasons.add(reason);
      if (debounceMs === 0) {
        flushResume();
        return;
      }
      if (timer) return;
      timer = setTimeout(flushResume, debounceMs);
    }

    function handleVisibility() {
      if (disposed || !doc) return;
      if (doc.hidden || doc.visibilityState === "hidden") {
        if (timer) { clearTimeout(timer); timer = null; }
        pendingReasons.clear();
        if (typeof opts.onHidden === "function") opts.onHidden();
        return;
      }
      scheduleResume("visibility");
    }

    function handleOffline() {
      if (disposed) return;
      wasOffline = true;
      if (timer) { clearTimeout(timer); timer = null; }
      pendingReasons.clear();
      if (typeof opts.onOffline === "function") opts.onOffline();
    }

    function handleOnline() { scheduleResume("online"); }
    function handlePageShow() { scheduleResume("pageshow"); }
    function handleFocus() { scheduleResume("focus"); }

    if (doc && typeof doc.addEventListener === "function") {
      doc.addEventListener("visibilitychange", handleVisibility);
    }
    if (win && typeof win.addEventListener === "function") {
      win.addEventListener("offline", handleOffline);
      win.addEventListener("online", handleOnline);
      win.addEventListener("pageshow", handlePageShow);
      win.addEventListener("focus", handleFocus);
    }

    return {
      dispose: function () {
        disposed = true;
        if (timer) { clearTimeout(timer); timer = null; }
        pendingReasons.clear();
        if (doc && typeof doc.removeEventListener === "function") {
          doc.removeEventListener("visibilitychange", handleVisibility);
        }
        if (win && typeof win.removeEventListener === "function") {
          win.removeEventListener("offline", handleOffline);
          win.removeEventListener("online", handleOnline);
          win.removeEventListener("pageshow", handlePageShow);
          win.removeEventListener("focus", handleFocus);
        }
      }
    };
  }

  const INVITE_OUTBOX_KEY = "az_rede_invite_outbox_v1";
  const INVITE_INBOX_KEY = "az_rede_invite_inbox_v1";
  const USER_NUMBER_KEY = "az_rede_user_number_v1";

  function getLocalUserNumber() {
    const st = getStorage();
    let num = "";
    try { num = st ? String(st.getItem(USER_NUMBER_KEY) || "").replace(/\D+/g, "") : ""; } catch (_) {}
    if (!num || num.length < 6) {
      num = String(Math.floor(10000000 + Math.random() * 90000000));
      try { if (st) st.setItem(USER_NUMBER_KEY, num); } catch (_) {}
    }
    return num;
  }

  function loadInviteQueue(key) {
    const st = getStorage();
    if (!st) return [];
    try {
      const parsed = JSON.parse(st.getItem(key) || "[]");
      return Array.isArray(parsed) ? parsed : [];
    } catch (_) {
      return [];
    }
  }

  function saveInviteQueue(key, list) {
    const st = getStorage();
    if (!st) return;
    try { st.setItem(key, JSON.stringify((list || []).slice(-40))); } catch (_) {}
  }

  let _inviteClient = null;
  function getInboxTopic(uid) {
    const raw = String(uid || getPersistentDeviceUid() || "").trim();
    const parsed = parseUserCode(raw);
    const clean = parsed ? parsed.compact : raw.replace(/[^a-zA-Z0-9]/g, "").slice(0, 16);
    return clean ? (getTopicPrefix() + "/inbox/" + clean) : "";
  }

  function isReceiptAckType(type) {
    return type === "MSG_ACK_DELIVERED" || type === "MSG_ACK_READ";
  }

  function flushInviteOutbox() {
    if (!_inviteClient || !_inviteClient.isConnected()) return 0;
    const queue = loadInviteQueue(INVITE_OUTBOX_KEY);
    if (!queue.length) return 0;
    const remaining = [];
    let sent = 0;
    for (let i = 0; i < queue.length; i++) {
      const msg = queue[i];
      if (!msg || (!msg.toId && !msg.toUid)) continue;
      const body = JSON.stringify(msg);
      const isDirect = msg.type === "DIRECT_MSG" || isReceiptAckType(msg.type);
      const okGlobal = isDirect ? false : _inviteClient.publish("azimute/invites", body);
      const okUser = msg.toId ? _inviteClient.publish("azimute/user/" + String(msg.toId), body, { qos: 1 }) : false;
      const okUid = (msg.toUid && String(msg.toUid) !== ("num_" + String(msg.toId || "")))
        ? _inviteClient.publish("azimute/user/" + String(msg.toUid), body, { qos: 1 })
        : false;
      const inboxTopic = (msg.toUid && String(msg.toUid) !== ("num_" + String(msg.toId || ""))) ? getInboxTopic(msg.toUid) : "";
      const okInbox = inboxTopic ? _inviteClient.publish(inboxTopic, body, { qos: 1 }) : false;
      if (okGlobal || okUser || okUid || okInbox) {
        sent++;
        if (msg.type === "DIRECT_MSG") {
          const msgId = String(msg.msgId || msg.id || "");
          if (msgId) {
            if (global.AzMsgStore && typeof global.AzMsgStore.markAsSent === "function") {
              global.AzMsgStore.markAsSent(msgId);
            }
            emitRuntimeEvent("rede:msg-sent", { msgId: msgId, convId: msg.convId || "" });
          }
        }
      } else {
        remaining.push(msg);
      }
    }
    saveInviteQueue(INVITE_OUTBOX_KEY, remaining);
    return sent;
  }

  function sendMessageReceipt(ackType, targetUid, msgId, convId, targetId) {
    if (!isReceiptAckType(ackType) || !msgId || (!targetUid && !targetId)) return false;
    const myUid = getPersistentDeviceUid();
    return publishInviteSignal({
      type: ackType,
      msgId: String(msgId),
      convId: String(convId || ""),
      fromUid: myUid,
      fromId: getLocalUserNumber(),
      toUid: String(targetUid || ""),
      toId: String(targetId || ""),
      ts: Date.now()
    });
  }

  function ensureInviteClient() {
    if (_inviteClient) return _inviteClient;
    _inviteClient = createMqttClient({
      clientId: function () {
        return getWebClientId(getPersistentDeviceUid());
      },
      cleanSession: false,
      defaultSubscribeQos: 1,
      canConnect: function () {
        return typeof global.WebSocket === "function" &&
          (typeof global.navigator === "undefined" || global.navigator.onLine !== false);
      },
      shouldReconnect: function () { return true; },
      getTopics: function () {
        const topics = ["azimute/user/" + getLocalUserNumber(), "azimute/invites"];
        const devUid = getPersistentDeviceUid();
        if (devUid) {
          const parsed = parseUserCode(devUid);
          const inboxTopic = getInboxTopic(devUid);
          if (inboxTopic) topics.unshift(inboxTopic);
          if (parsed && parsed.suffix) {
            const baseInbox = getInboxTopic(parsed.baseCode);
            if (baseInbox && baseInbox !== inboxTopic) topics.unshift(baseInbox);
          }
          topics.push("azimute/user/" + devUid);
          if (parsed && parsed.compact && parsed.compact !== devUid) {
            topics.push("azimute/user/" + parsed.compact);
          }
        }
        return topics;
      },
      onConnack: function () {
        flushInviteOutbox();
        emitRuntimeEvent("transport:invite-connected", {
          clientId: getWebClientId(getPersistentDeviceUid())
        });
      },
      onPublish: function (topic, payloadStr) {
        if (!payloadStr) return;
        let msg = null;
        try { msg = JSON.parse(payloadStr); } catch (_) {}
        if (!msg || (
          msg.type !== "FRIEND_REQUEST" &&
          msg.type !== "FRIEND_ACCEPT" &&
          msg.type !== "DIRECT_MSG" &&
          !isReceiptAckType(msg.type)
        )) return;
        const myNum = getLocalUserNumber();
        const myUid = getPersistentDeviceUid();
        const myParsed = parseUserCode(myUid);
        const toId = String(msg.toId || "");
        const toUid = String(msg.toUid || "");
        const toParsed = parseUserCode(toUid);
        const matchesCode = Boolean(
          myParsed && toParsed &&
          (toParsed.compact === myParsed.compact || toParsed.baseCompact === myParsed.baseCompact)
        );
        const isForMe = (toId && toId === myNum) ||
          (toUid && (toUid === myUid || toUid === ("num_" + myNum) || matchesCode));
        if (!isForMe) return;
        if (String(msg.fromId || "") === myNum && !toUid) return;
        if (msg.fromUid && String(msg.fromUid) === myUid) return;

        if (isReceiptAckType(msg.type)) {
          const ackMsgId = String(msg.msgId || "");
          const nextStatus = msg.type === "MSG_ACK_READ" ? "read" : "delivered";
          if (ackMsgId && global.AzMsgStore && typeof global.AzMsgStore.updateMessageStatus === "function") {
            global.AzMsgStore.updateMessageStatus(ackMsgId, nextStatus);
          }
          emitRuntimeEvent("rede:msg-ack", { msgId: ackMsgId, status: nextStatus, msg: msg });
          return;
        }

        if (msg.type === "DIRECT_MSG") {
          const rxMsgId = String(msg.msgId || msg.id || "");
          if (rxMsgId && (msg.fromUid || msg.fromId)) {
            sendMessageReceipt("MSG_ACK_DELIVERED", msg.fromUid || "", rxMsgId, msg.convId || "", msg.fromId || "");
          }
        }

        if (global.AzRedeMensagens && typeof global.AzRedeMensagens.handleFriendSignal === "function") {
          global.AzRedeMensagens.handleFriendSignal(msg);
        } else {
          const inbox = loadInviteQueue(INVITE_INBOX_KEY);
          inbox.push(msg);
          saveInviteQueue(INVITE_INBOX_KEY, inbox);
        }
        emitRuntimeEvent("rede:friend-signal", msg);
      }
    });
    return _inviteClient;
  }

  function startUserInviteChannel() {
    const cli = ensureInviteClient();
    return cli ? cli.connect() : false;
  }

  function publishInviteSignal(payload) {
    if (!payload || (!payload.toId && !payload.toUid)) return false;
    const cli = ensureInviteClient();
    if (cli && !cli.isConnected()) cli.connect();
    const queue = loadInviteQueue(INVITE_OUTBOX_KEY);
    queue.push(payload);
    saveInviteQueue(INVITE_OUTBOX_KEY, queue);
    if (cli && cli.isConnected()) {
      return flushInviteOutbox() > 0;
    }
    return true;
  }

  if (typeof global.document !== "undefined" && typeof global.WebSocket === "function") {
    if (global.document.readyState === "loading") {
      global.document.addEventListener("DOMContentLoaded", function () { startUserInviteChannel(); });
    } else {
      const _invBootTimer = setTimeout(startUserInviteChannel, 400);
      if (_invBootTimer && typeof _invBootTimer.unref === "function") _invBootTimer.unref();
    }
  }

  const ROOM_OUTBOX_KEY = "az_rede_room_outbox_v1";
  let _roomClient = null;
  let _activeRoomCode = "";

  function normalizeRoomCode(code) {
    return String(code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  }

  function flushRoomOutbox() {
    const rcActive = normalizeRoomCode(_activeRoomCode);
    if (!_roomClient || !_roomClient.isConnected() || !rcActive) return 0;
    const queue = loadInviteQueue(ROOM_OUTBOX_KEY);
    if (!queue.length) return 0;
    const remaining = [];
    const sentIds = [];
    let sent = 0;
    for (let i = 0; i < queue.length; i++) {
      const item = queue[i];
      if (!item || !item.roomCode || !item.payload) continue;
      const rc = normalizeRoomCode(item.roomCode);
      if (rc !== rcActive) {
        remaining.push(item);
        continue;
      }
      const ok = _roomClient.publish("azimute/room/" + rc, JSON.stringify(item.payload));
      if (ok) {
        sent++;
        if (item.payload && item.payload.msg && item.payload.msg.id) {
          sentIds.push(String(item.payload.msg.id));
        }
      } else {
        remaining.push(item);
      }
    }
    saveInviteQueue(ROOM_OUTBOX_KEY, remaining);
    if (sent > 0) {
      emitRuntimeEvent("rede:room-flushed", { roomCode: rcActive, count: sent, msgIds: sentIds });
    }
    return sent;
  }

  function joinRoomChannel(roomCode) {
    const rc = normalizeRoomCode(roomCode);
    if (!rc) return false;
    if (_activeRoomCode === rc && _roomClient) {
      if (_roomClient.isConnected()) {
        flushRoomOutbox();
        return true;
      }
      return _roomClient.connect();
    }
    _activeRoomCode = rc;
    if (_roomClient) {
      try { _roomClient.dispose(); } catch (_) {}
      _roomClient = null;
    }
    _roomClient = createMqttClient({
      clientIdPrefix: "az_rm",
      canConnect: function () {
        return Boolean(normalizeRoomCode(_activeRoomCode)) &&
          typeof global.WebSocket === "function" &&
          (typeof global.navigator === "undefined" || global.navigator.onLine !== false);
      },
      shouldReconnect: function () { return Boolean(normalizeRoomCode(_activeRoomCode)); },
      getTopics: function () {
        const topicRoom = normalizeRoomCode(_activeRoomCode);
        return topicRoom ? ["azimute/room/" + topicRoom] : [];
      },
      onConnack: function () {
        flushRoomOutbox();
        emitRuntimeEvent("rede:room-connected", { roomCode: normalizeRoomCode(_activeRoomCode) });
      },
      onPublish: function (topic, payloadStr) {
        if (!payloadStr) return;
        let pkt = null;
        try { pkt = JSON.parse(payloadStr); } catch (_) {}
        if (!pkt || typeof pkt !== "object") return;
        if (global.AzRedeMensagens && typeof global.AzRedeMensagens.handleRoomMessage === "function") {
          global.AzRedeMensagens.handleRoomMessage(pkt);
        }
        emitRuntimeEvent("rede:room-msg", pkt);
      }
    });
    return _roomClient.connect();
  }

  function publishRoomMessage(roomCode, payload) {
    const rc = normalizeRoomCode(roomCode || _activeRoomCode);
    if (!rc || !payload) return false;
    if (!_roomClient || _activeRoomCode !== rc) {
      joinRoomChannel(rc);
    } else if (!_roomClient.isConnected()) {
      _roomClient.connect();
    }
    if (_roomClient && _roomClient.isConnected()) {
      const ok = _roomClient.publish("azimute/room/" + rc, JSON.stringify(payload));
      if (ok) return true;
    }
    const queue = loadInviteQueue(ROOM_OUTBOX_KEY);
    queue.push({ roomCode: rc, payload: payload, ts: Date.now() });
    saveInviteQueue(ROOM_OUTBOX_KEY, queue);
    return false;
  }

  function leaveRoomChannel() {
    _activeRoomCode = "";
    if (_roomClient) {
      try { _roomClient.dispose(); } catch (_) {}
      _roomClient = null;
    }
    return true;
  }

  const APRS_CFG_KEY = "az_aprs_k1_cfg_v1";
  const APRS_SEEN_MAX = 512;
  const APRS_SEEN_TTL_MS = 600000;
  const _aprsSeenMap = new Map();
  const _aprsTxQueue = [];
  let _aprsTxBusy = false;
  let _aprsRxListenerOff = null;
  let _aprsActive = false;
  const _aprsStats = { txCount: 0, rxCount: 0, ackSent: 0, ackRx: 0, relaysSent: 0, duplicatesDropped: 0 };

  function getAprsConfig() {
    const ls = getStorage();
    const def = {
      enabled: false,
      callsign: "AZIMUT",
      ssid: 7,
      path: "WIDE1-1",
      mode: "auto",
      preambleMs: 450,
      gain: 0.55
    };
    if (!ls) return def;
    try {
      const raw = ls.getItem(APRS_CFG_KEY);
      if (!raw) return def;
      const parsed = JSON.parse(raw);
      return Object.assign({}, def, parsed || {});
    } catch (_) {
      return def;
    }
  }

  function saveAprsConfig(partial) {
    const merged = Object.assign({}, getAprsConfig(), partial || {});
    merged.callsign = String(merged.callsign || "AZIMUT").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6) || "AZIMUT";
    merged.ssid = Math.max(0, Math.min(15, parseInt(merged.ssid, 10) || 0));
    merged.preambleMs = Math.max(100, Math.min(1500, parseInt(merged.preambleMs, 10) || 450));
    merged.gain = Math.max(0.05, Math.min(0.95, Number(merged.gain) || 0.55));
    merged.mode = merged.mode === "manual" ? "manual" : "auto";
    const ls = getStorage();
    if (ls) {
      try { ls.setItem(APRS_CFG_KEY, JSON.stringify(merged)); } catch (_) {}
    }
    return merged;
  }

  function pruneAprsSeen(now) {
    if (_aprsSeenMap.size <= APRS_SEEN_MAX) return;
    _aprsSeenMap.forEach(function (ts, key) {
      if (now - ts > APRS_SEEN_TTL_MS || _aprsSeenMap.size > APRS_SEEN_MAX) {
        _aprsSeenMap.delete(key);
      }
    });
  }

  function encodeAprsEnvelope(pkt) {
    const p = pkt || {};
    const type = String(p.type || "T").toUpperCase().slice(0, 1);
    const msgId = String(p.msgId || p.id || Date.now().toString(36)).replace(/\|/g, "").slice(-10);
    const ttl = Math.max(0, Math.min(3, typeof p.ttl === "number" ? (p.ttl | 0) : 2));
    const qra = String(p.qra || p.senderQra || getOrLockUserCode() || "OP").replace(/\|/g, "").slice(0, 12);

    if (type === "Q" && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
      return `@AZ|Q|${msgId}|${ttl}|${qra}|${Number(p.lat).toFixed(5)},${Number(p.lng).toFixed(5)}`;
    }
    if (type === "A") {
      return `@AZ|A|${msgId}|0|${qra}|OK`;
    }
    const cleanText = String(p.text || p.info || "").replace(/[\r\n|]+/g, " ").trim().slice(0, 110);
    return `@AZ|T|${msgId}|${ttl}|${qra}|${cleanText}`;
  }

  function decodeAprsEnvelope(rawInfo, rawPacket) {
    const info = String(rawInfo || "").trim();
    const meta = rawPacket && typeof rawPacket === "object" ? rawPacket : {};
    if (!info) return null;

    if (info.indexOf("@AZ|") === 0) {
      const parts = info.split("|");
      if (parts.length >= 6) {
        const type = parts[1];
        const msgId = parts[2];
        const ttl = Math.max(0, Math.min(3, parseInt(parts[3], 10) || 0));
        const qra = parts[4] || meta.src || "APRS";
        const body = parts.slice(5).join("|");
        const out = {
          protocol: "AZ_APRS",
          type: type,
          msgId: msgId,
          ttl: ttl,
          qra: qra,
          src: meta.src || qra,
          transport: "APRS",
          timestampMs: meta.timestampMs || Date.now()
        };
        if (type === "Q") {
          const coords = body.split(",");
          const lt = parseFloat(coords[0]);
          const ln = parseFloat(coords[1]);
          if (Number.isFinite(lt) && Number.isFinite(ln)) {
            out.lat = lt;
            out.lng = ln;
          }
        } else {
          out.text = body;
        }
        return out;
      }
    }

    // Fallback para pacotes APRS padrao externos (!DDMM.MMN/DDDMM.MMW> ou texto livre)
    return {
      protocol: "RAW_APRS",
      type: "T",
      msgId: "raw_" + String(meta.timestampMs || Date.now()),
      ttl: 0,
      qra: meta.src || "APRS",
      src: meta.src || "APRS",
      text: info,
      transport: "APRS",
      timestampMs: meta.timestampMs || Date.now()
    };
  }

  function drainAprsTxQueue() {
    if (_aprsTxBusy || !_aprsTxQueue.length) return;
    const nat = global.AzNexos && global.AzNexos.native;
    if (!nat || typeof nat.sendAprsPacket !== "function") {
      _aprsTxQueue.length = 0;
      return;
    }
    _aprsTxBusy = true;
    const nextItem = _aprsTxQueue.shift();
    const cfg = getAprsConfig();
    nat.sendAprsPacket({
      srcCall: cfg.callsign,
      srcSsid: cfg.ssid,
      dstCall: "APAZM1",
      dstSsid: 0,
      path: cfg.path,
      info: nextItem.info,
      preambleMs: cfg.preambleMs,
      gain: cfg.gain
    }).then(function (res) {
      if (res && res.ok) _aprsStats.txCount++;
      if (typeof nextItem.resolve === "function") nextItem.resolve(res || { ok: false });
    }).catch(function () {
      if (typeof nextItem.resolve === "function") nextItem.resolve({ ok: false });
    }).finally(function () {
      setTimeout(function () {
        _aprsTxBusy = false;
        drainAprsTxQueue();
      }, 220);
    });
  }

  function sendAprsEnvelope(pkt) {
    const info = encodeAprsEnvelope(pkt);
    return new Promise(function (resolve) {
      _aprsTxQueue.push({ info: info, resolve: resolve });
      drainAprsTxQueue();
    });
  }

  async function startAprsK1Link() {
    const nat = global.AzNexos && global.AzNexos.native;
    if (!nat || typeof nat.startAprsK1 !== "function") {
      return { ok: false, running: false, reason: "aprs_native_unavailable" };
    }
    if (!_aprsRxListenerOff && typeof nat.onAprsPacket === "function") {
      _aprsRxListenerOff = nat.onAprsPacket(function (rawPkt) {
        const decoded = decodeAprsEnvelope(rawPkt && rawPkt.info, rawPkt);
        if (!decoded) return;
        const now = Date.now();
        const dedupKey = decoded.msgId + "|" + decoded.type;
        if (_aprsSeenMap.has(dedupKey)) {
          _aprsStats.duplicatesDropped++;
          return;
        }
        _aprsSeenMap.set(dedupKey, now);
        pruneAprsSeen(now);
        _aprsStats.rxCount++;

        if (decoded.type === "A") {
          _aprsStats.ackRx++;
          emitRuntimeEvent("aprs:ack", decoded);
        } else {
          emitRuntimeEvent("aprs:packet", decoded);
          if (decoded.type === "T" && decoded.protocol === "AZ_APRS") {
            _aprsStats.ackSent++;
            sendAprsEnvelope({ type: "A", msgId: decoded.msgId });
          }
          // Retransmissao Mesh multissalto (TTL > 0) com jitter CSMA/CA anti-colisao
          const myUid = String(getOrLockUserCode() || "");
          if (decoded.protocol === "AZ_APRS" && decoded.ttl > 0 && decoded.qra !== myUid) {
            const nextTtl = decoded.ttl - 1;
            const csmaJitterMs = 260 + Math.floor(Math.random() * 420);
            setTimeout(function () {
              if (!_aprsActive) return;
              _aprsStats.relaysSent++;
              sendAprsEnvelope({
                type: decoded.type,
                msgId: decoded.msgId,
                ttl: nextTtl,
                qra: decoded.qra,
                text: decoded.text,
                lat: decoded.lat,
                lng: decoded.lng
              });
            }, csmaJitterMs);
          }
        }
      });
    }
    const res = (typeof nat.startAprsBgK1 === "function") ? await nat.startAprsBgK1() : await nat.startAprsK1();
    _aprsActive = Boolean(res && (res.running || res.background || res.ok));
    saveAprsConfig({ enabled: _aprsActive });
    emitRuntimeEvent("aprs:status", { active: _aprsActive });
    if (_aprsActive) {
      const k1Tip = "Cabo K1 ativo: mantenha volume/ganho moderado (60-75%) e confira squelch/VOX do radio para nao cortar o preambulo.";
      emitRuntimeEvent("aprs:k1-notice", { message: k1Tip });
      if (typeof global.showToast === "function") {
        try { global.showToast(k1Tip, 5500); } catch (_) {}
      }
    }
    return res;
  }

  async function stopAprsK1Link() {
    _aprsActive = false;
    saveAprsConfig({ enabled: false });
    const nat = global.AzNexos && global.AzNexos.native;
    if (nat) {
      if (typeof nat.stopAprsBgK1 === "function") {
        try { await nat.stopAprsBgK1(); } catch (_) {}
      }
      if (typeof nat.stopAprsK1 === "function") {
        try { await nat.stopAprsK1(); } catch (_) {}
      }
    }
    emitRuntimeEvent("aprs:status", { active: false });
    return { ok: true, running: false };
  }

  let _lastBatteryExemptionWarnMs = 0;

  async function getNativeBackgroundTelemetry() {
    const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (!plug || typeof plug.getBackgroundReadinessJson !== "function") {
      return {
        available: false,
        isOffline: global.navigator ? (global.navigator.onLine === false) : false,
        pendingQueueCount: 0,
        lastFixTs: 0,
        activeProvider: "",
        isIgnoringBatteryOptimizations: true
      };
    }
    try {
      const raw = await plug.getBackgroundReadinessJson();
      const parsed = (typeof raw === "string") ? JSON.parse(raw || "{}") : (raw && typeof raw.json === "string" ? JSON.parse(raw.json || "{}") : (raw || {}));
      return {
        available: true,
        serviceRunning: Boolean(parsed.serviceRunning),
        webSocketReady: Boolean(parsed.webSocketReady),
        isOffline: Boolean(parsed.isOffline),
        pendingQueueCount: Number(parsed.pendingQueueCount) || 0,
        lastFixTs: Number(parsed.lastFixTs) || 0,
        activeProvider: String(parsed.activeProvider || ""),
        isIgnoringBatteryOptimizations: parsed.isIgnoringBatteryOptimizations !== undefined
          ? Boolean(parsed.isIgnoringBatteryOptimizations)
          : Boolean(parsed.ignoringBattery)
      };
    } catch (_) {
      return {
        available: false,
        isOffline: global.navigator ? (global.navigator.onLine === false) : false,
        pendingQueueCount: 0,
        lastFixTs: 0,
        activeProvider: "",
        isIgnoringBatteryOptimizations: true
      };
    }
  }

  async function checkLowBatteryExemptionWarning(batteryPct) {
    const pct = Number(batteryPct);
    if (!Number.isFinite(pct) || pct > 15) return { warned: false };
    const tel = await getNativeBackgroundTelemetry();
    if (!tel.available || tel.isIgnoringBatteryOptimizations) return { warned: false, telemetry: tel };
    const now = Date.now();
    if ((now - _lastBatteryExemptionWarnMs) < 120000) return { warned: false, telemetry: tel };
    _lastBatteryExemptionWarnMs = now;
    const msg = "Bateria em " + Math.round(pct) + "%. Defina a bateria do AZIMUTE como Irrestrito para manter o GPS com a tela bloqueada.";
    emitRuntimeEvent("transport:battery-exemption-warning", { batteryPct: pct, message: msg, telemetry: tel });
    if (typeof global.showToast === "function") {
      try { global.showToast(msg, 5500); } catch (_) {}
    }
    return { warned: true, message: msg, telemetry: tel };
  }

  const APRS_INTERVAL_KEY = "az_aprs_tx_interval_sec_v1";
  let _lastAprsFixSentMs = 0;
  let _lastDeliveryRouteState = {
    route: "MQTT",
    mode: "MQTT",
    lastSentAt: 0,
    pendingQueueCount: 0,
    batteryPct: -1,
    isIgnoringBatteryOptimizations: true
  };

  function getAprsTxIntervalSec() {
    try {
      const n = Number(getStorage() && getStorage().getItem(APRS_INTERVAL_KEY));
      if (Number.isFinite(n) && n >= 30 && n <= 60) return Math.round(n);
    } catch (_) {}
    return 45;
  }

  function setAprsTxIntervalSec(sec) {
    const val = Math.max(30, Math.min(60, Math.round(Number(sec) || 45)));
    try { if (getStorage()) getStorage().setItem(APRS_INTERVAL_KEY, String(val)); } catch (_) {}
    return val;
  }

  async function readLastBgFix() {
    try {
      const plug = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
      if (plug && typeof plug.getLastBgFix === "function") {
        const res = await plug.getLastBgFix();
        if (res) return res;
      }
    } catch (_) {}
    return {
      hasFix: false,
      isOffline: global.navigator ? (global.navigator.onLine === false) : false,
      pendingQueueCount: 0,
      batteryPct: -1,
      isIgnoringBatteryOptimizations: true
    };
  }

  function selectActiveTransport() {
    const online = !global.navigator || global.navigator.onLine !== false;
    const roomOn = Boolean(_roomClient && _roomClient.isConnected());
    if (roomOn || (online && !_aprsActive)) {
      return "MQTT";
    }
    if (_aprsActive) {
      return "APRS_K1";
    }
    if (global.AzBleMeshContract && typeof global.AzBleMeshContract.isAvailable === "function" && global.AzBleMeshContract.isAvailable()) {
      return "BLE_MESH";
    }
    return "LOCAL_QUEUE";
  }

  function getDeliveryRouteState() {
    return Object.assign({}, _lastDeliveryRouteState);
  }

  async function dispatchCompactFixWithSelector(opts) {
    const options = opts && typeof opts === "object" ? opts : {};
    const bg = await readLastBgFix();
    if (Number.isFinite(Number(bg.batteryPct)) && bg.batteryPct >= 0) {
      await checkLowBatteryExemptionWarning(bg.batteryPct);
    }
    const via = selectActiveTransport();
    const fix = {
      uid: String(options.uid || getOrLockUserCode() || ""),
      lat: Number.isFinite(Number(options.lat)) ? Number(options.lat) : Number(bg.lat),
      lng: Number.isFinite(Number(options.lng)) ? Number(options.lng) : Number(bg.lng),
      ts: Number(options.ts || bg.ts || Date.now()),
      emergency: Boolean(options.emergency)
    };

    _lastDeliveryRouteState = {
      route: via === "APRS_K1" ? "APRS K1" : (via === "BLE_MESH" ? "BLE Mesh" : (via === "LOCAL_QUEUE" ? "Fila local pendente" : "MQTT")),
      mode: via,
      lastSentAt: _lastDeliveryRouteState.lastSentAt,
      pendingQueueCount: Number(bg.pendingQueueCount) || 0,
      batteryPct: Number(bg.batteryPct),
      isIgnoringBatteryOptimizations: Boolean(bg.isIgnoringBatteryOptimizations)
    };

    if (via === "APRS_K1" && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)) {
      const now = Date.now();
      const minGapMs = getAprsTxIntervalSec() * 1000;
      if (_aprsTxBusy) {
        emitRuntimeEvent("transport:route-updated", getDeliveryRouteState());
        return { ok: false, route: via, reason: "aprs_tx_busy" };
      }
      if (!options.onDemand && !fix.emergency && (now - _lastAprsFixSentMs) < minGapMs) {
        emitRuntimeEvent("transport:route-updated", getDeliveryRouteState());
        return { ok: false, route: via, reason: "aprs_rate_limit" };
      }
      _lastAprsFixSentMs = now;
      const res = await sendAprsEnvelope({
        type: fix.emergency ? "E" : "P",
        qra: fix.uid,
        lat: fix.lat,
        lng: fix.lng,
        text: "ts:" + Math.floor(fix.ts / 1000) + (fix.emergency ? "|EMG" : "")
      });
      if (res && res.ok) _lastDeliveryRouteState.lastSentAt = Date.now();
      emitRuntimeEvent("transport:route-updated", getDeliveryRouteState());
      return Object.assign({ route: via }, res || { ok: false });
    }

    if (via === "BLE_MESH" && Number.isFinite(fix.lat) && Number.isFinite(fix.lng)) {
      const res = await global.AzBleMeshContract.sendCompactFix(fix);
      if (res && res.ok) _lastDeliveryRouteState.lastSentAt = Date.now();
      emitRuntimeEvent("transport:route-updated", getDeliveryRouteState());
      return Object.assign({ route: via }, res || { ok: false });
    }

    emitRuntimeEvent("transport:route-updated", getDeliveryRouteState());
    return { ok: via === "MQTT", route: via, pendingQueueCount: _lastDeliveryRouteState.pendingQueueCount };
  }

  global.AzTransport = {
    BROKER_CFG_KEY: BROKER_CFG_KEY,
    ICE_CFG_KEY: ICE_CFG_KEY,
    DEVICE_UID_KEY: DEVICE_UID_KEY,
    USER_PROFILE_KEY: USER_PROFILE_KEY,
    USER_CODE_KEY: USER_CODE_KEY,
    CROCKFORD_B32_ALPHABET: CROCKFORD_B32_ALPHABET,
    DEVICE_SUFFIX_LABELS: DEVICE_SUFFIX_LABELS,
    parseUserCode: parseUserCode,
    getUserCode: getOrLockUserCode,
    setDeviceCodeSuffix: setDeviceCodeSuffix,
    getPersistentDeviceUid: getPersistentDeviceUid,
    getPersistentDeviceClientId: getPersistentDeviceClientId,
    getWebClientId: getWebClientId,
    DEFAULT_WS_URL: DEFAULT_WS_URL,
    DEFAULT_TLS_HOST: DEFAULT_TLS_HOST,
    DEFAULT_TLS_PORT: DEFAULT_TLS_PORT,
    DEFAULT_TOPIC_PREFIX: DEFAULT_TOPIC_PREFIX,
    DEFAULT_ICE_SERVERS: DEFAULT_ICE_SERVERS,
    getBrokerConfig: getBrokerConfig,
    saveBrokerConfig: saveBrokerConfig,
    getTopicPrefix: getTopicPrefix,
    getIceServers: getIceServers,
    saveIceServers: saveIceServers,
    mqttEncodeStr: mqttEncodeStr,
    mqttEncodeVarLen: mqttEncodeVarLen,
    buildMqttConnectFrame: buildMqttConnectFrame,
    buildMqttSubscribeFrame: buildMqttSubscribeFrame,
    buildMqttPublishFrame: buildMqttPublishFrame,
    buildMqttPubackFrame: buildMqttPubackFrame,
    buildMqttPingFrame: buildMqttPingFrame,
    decodeMqttIncomingFrames: decodeMqttIncomingFrames,
    createMqttClient: createMqttClient,
    bindResumeLifecycle: bindResumeLifecycle,
    getUserNumber: getLocalUserNumber,
    connectInviteChannel: startUserInviteChannel,
    getInboxTopic: getInboxTopic,
    publishInviteSignal: publishInviteSignal,
    sendMessageReceipt: sendMessageReceipt,
    isInviteChannelConnected: function () { return Boolean(_inviteClient && _inviteClient.isConnected()); },
    joinRoomChannel: joinRoomChannel,
    leaveRoomChannel: leaveRoomChannel,
    publishRoomMessage: publishRoomMessage,
    flushRoomOutbox: flushRoomOutbox,
    normalizeRoomCode: normalizeRoomCode,
    isRoomChannelConnected: function () { return Boolean(_roomClient && _roomClient.isConnected()); },
    getAprsConfig: getAprsConfig,
    saveAprsConfig: saveAprsConfig,
    encodeAprsEnvelope: encodeAprsEnvelope,
    decodeAprsEnvelope: decodeAprsEnvelope,
    startAprsK1Link: startAprsK1Link,
    stopAprsK1Link: stopAprsK1Link,
    sendAprsEnvelope: sendAprsEnvelope,
    isAprsK1Active: function () { return _aprsActive; },
    getAprsK1Stats: function () { return Object.assign({ active: _aprsActive, queueDepth: _aprsTxQueue.length }, _aprsStats); },
    getNativeBackgroundTelemetry: getNativeBackgroundTelemetry,
    checkLowBatteryExemptionWarning: checkLowBatteryExemptionWarning,
    getAprsTxIntervalSec: getAprsTxIntervalSec,
    setAprsTxIntervalSec: setAprsTxIntervalSec,
    readLastBgFix: readLastBgFix,
    selectActiveTransport: selectActiveTransport,
    getDeliveryRouteState: getDeliveryRouteState,
    dispatchCompactFixWithSelector: dispatchCompactFixWithSelector
  };
})(typeof window !== "undefined" ? window : globalThis);
