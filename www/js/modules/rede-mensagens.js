/* ==========================================================================
   AZIMUTE — www/js/modules/rede-mensagens.js
   REDE / MENSAGENS: Aba fechada de comunicacao, coordenacao e terreno da guarnicao
   Paleta: #0D0D0D, #161616, #C5A869 | Zero emojis | Zero rede social publica
   ========================================================================== */
(function (global) {
  "use strict";

  const STORAGE_STATE_KEY = "az_rede_mensagens_state_v1";
  const STORAGE_PROFILE_KEY = "az_rede_operator_profile_v1";
  const MAX_PINNED_PER_CONV = 3;
  const DEFAULT_SHIFT_END_MS = 12 * 3600 * 1000;

  const TOPICS = [
    { id: "geral", label: "Geral" },
    { id: "posicoes", label: "Posições / QTH" },
    { id: "alvos_fotos", label: "Alvos & Fotos" },
    { id: "documentos", label: "Documentos" }
  ];

  const FUNCTION_ROLES = [
    { id: "01_CMT", label: "01 CMT", shape: "hexagono" },
    { id: "02_MOT", label: "02 MPT", shape: "circulo" },
    { id: "03_P1", label: "03 P1", shape: "triangulo" },
    { id: "04_P2", label: "04 P2", shape: "losango" },
    { id: "DRONE", label: "Drone", shape: "quadrado_cruz" },
    { id: "K9", label: "K9", shape: "quadrado" },
    { id: "INTEGRANTE_PE", label: "Integrante a Pé", shape: "circulo" }
  ];

  function getTac() { return global.azTacState || global.azimuteTacState || (global.AzTac && global.AzTac.tac) || null; }
  function getAz() { return global.AzTac || null; }
  function escHtml(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c];
    });
  }
  function makeId(prefix) { return (prefix || "rm") + "_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7); }
  function normalizeRoomCodeRede(code) {
    return String(code || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
  }

  function buildLocalQrSvg(text, sizePx) {
    const rawStr = String(text || "AZIMUTE");
    const bytes = [];
    for (let i = 0; i < rawStr.length; i++) {
      const c = rawStr.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) { bytes.push(192 | (c >> 6)); bytes.push(128 | (c & 63)); }
      else { bytes.push(224 | (c >> 12)); bytes.push(128 | ((c >> 6) & 63)); bytes.push(128 | (c & 63)); }
    }
    const specs = [
      { v: 1, size: 21, data: 19, ec: 7, align: [] },
      { v: 2, size: 25, data: 34, ec: 10, align: [6, 18] },
      { v: 3, size: 29, data: 55, ec: 15, align: [6, 22] },
      { v: 4, size: 33, data: 80, ec: 20, align: [6, 26] }
    ];
    let spec = specs[specs.length - 1];
    for (let i = 0; i < specs.length; i++) {
      if (bytes.length <= specs[i].data - 2) { spec = specs[i]; break; }
    }
    const maxDataBytes = spec.data - 2;
    const payload = bytes.slice(0, maxDataBytes);

    const bits = [];
    const pushBits = function (val, len) {
      for (let b = len - 1; b >= 0; b--) bits.push((val >> b) & 1);
    };
    pushBits(4, 4);
    pushBits(payload.length, 8);
    for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);
    pushBits(0, Math.min(4, spec.data * 8 - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const dataCw = [];
    for (let i = 0; i < bits.length; i += 8) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
      dataCw.push(b);
    }
    let padToggle = 0;
    while (dataCw.length < spec.data) {
      dataCw.push(padToggle ? 0x11 : 0xec);
      padToggle ^= 1;
    }

    const gfExp = new Uint8Array(512);
    const gfLog = new Uint8Array(256);
    let x = 1;
    for (let i = 0; i < 255; i++) {
      gfExp[i] = x;
      gfLog[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) gfExp[i] = gfExp[i - 255];
    const gfMul = function (a, b) {
      if (a === 0 || b === 0) return 0;
      return gfExp[gfLog[a] + gfLog[b]];
    };

    let gen = [1];
    for (let i = 0; i < spec.ec; i++) {
      const next = new Array(gen.length + 1).fill(0);
      const root = gfExp[i];
      for (let j = 0; j < gen.length; j++) {
        next[j] ^= gen[j];
        next[j + 1] ^= gfMul(gen[j], root);
      }
      gen = next;
    }
    const rsBuf = dataCw.concat(new Array(spec.ec).fill(0));
    for (let i = 0; i < dataCw.length; i++) {
      const factor = rsBuf[i];
      if (factor !== 0) {
        for (let j = 0; j < gen.length; j++) rsBuf[i + j] ^= gfMul(gen[j], factor);
      }
    }
    const allCw = dataCw.concat(rsBuf.slice(dataCw.length));

    const n = spec.size;
    const mat = Array.from({ length: n }, function () { return new Int8Array(n); });
    const resv = Array.from({ length: n }, function () { return new Uint8Array(n); });
    const setMod = function (r, c, dark) {
      if (r < 0 || c < 0 || r >= n || c >= n) return;
      mat[r][c] = dark ? 1 : 0;
      resv[r][c] = 1;
    };
    const drawFinder = function (r0, c0) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= n || c >= n) continue;
          const inBox = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inBox && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setMod(r, c, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) {
      setMod(6, i, i % 2 === 0);
      setMod(i, 6, i % 2 === 0);
    }
    setMod(4 * spec.v + 9, 8, true);
    if (spec.align.length >= 2) {
      const ap = spec.align[1];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
          setMod(ap + dr, ap + dc, dark);
        }
      }
    }
    for (let i = 0; i <= 8; i++) {
      if (i !== 6) {
        if (!resv[8][i]) resv[8][i] = 1;
        if (!resv[i][8]) resv[i][8] = 1;
      }
    }
    for (let i = 0; i < 8; i++) {
      resv[8][n - 1 - i] = 1;
      if (i < 7) resv[n - 1 - i][8] = 1;
    }

    const totalBits = allCw.length * 8;
    let bitIdx = 0;
    let dir = -1;
    for (let col = n - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < n; step++) {
        const row = dir === -1 ? (n - 1 - step) : step;
        for (let k = 0; k < 2; k++) {
          const c = col - k;
          if (!resv[row][c]) {
            let bit = 0;
            if (bitIdx < totalBits) {
              const cw = allCw[bitIdx >> 3];
              bit = (cw >> (7 - (bitIdx & 7))) & 1;
              bitIdx++;
            }
            if ((row + c) % 2 === 0) bit ^= 1;
            mat[row][c] = bit;
          }
        }
      }
      dir = -dir;
    }

    const fmtData = (1 << 3) | 0;
    let rem = fmtData << 10;
    for (let i = 14; i >= 10; i--) {
      if (rem & (1 << i)) rem ^= 0x537 << (i - 10);
    }
    const fmt = ((fmtData << 10) | rem) ^ 0x5412;
    const fmtBit = function (idx) { return (fmt >> idx) & 1; };
    const c1 = [0, 1, 2, 3, 4, 5, 7, 8];
    for (let i = 0; i < 8; i++) {
      mat[8][c1[i]] = fmtBit(14 - i);
      mat[n - 1 - i][8] = fmtBit(i);
    }
    const r2 = [7, 5, 4, 3, 2, 1, 0];
    for (let i = 0; i < 7; i++) {
      mat[r2[i]][8] = fmtBit(6 - i);
    }
    for (let i = 0; i < 8; i++) {
      mat[8][n - 8 + i] = fmtBit(7 + i);
    }

    const qz = 2;
    const vb = n + qz * 2;
    let dPath = "";
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) dPath += "M" + (c + qz) + "," + (r + qz) + "h1v1h-1z";
      }
    }
    const sz = Number(sizePx) || 84;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + vb + ' ' + vb + '" width="' + sz + '" height="' + sz + '" shape-rendering="crispEdges" aria-label="QR Code da Sala">' +
      '<rect width="' + vb + '" height="' + vb + '" fill="#C5A869"/>' +
      '<path d="' + dPath + '" fill="#0D0D0D"/>' +
    '</svg>';
  }

  function formatTimeShort(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }
  function formatTimeFull(ts) {
    const d = new Date(Number(ts) || Date.now());
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0") + ":" + String(d.getSeconds()).padStart(2, "0");
  }

  function resolveRoleMeta(roleIdOrText) {
    const r = String(roleIdOrText || "").trim().toUpperCase();
    if (r.indexOf("ADM") >= 0 || r.indexOf("COMANDO") >= 0 || r.indexOf("CMT") >= 0 || r.indexOf("01") === 0) return FUNCTION_ROLES[0];
    if (r.indexOf("MPT") >= 0 || r.indexOf("MOT") >= 0 || r.indexOf("VTR") >= 0 || r.indexOf("VIATURA") >= 0 || r.indexOf("02") === 0) return FUNCTION_ROLES[1];
    if (r.indexOf("P1") >= 0 || r.indexOf("03") === 0) return FUNCTION_ROLES[2];
    if (r.indexOf("P2") >= 0 || r.indexOf("04") === 0) return FUNCTION_ROLES[3];
    if (r.indexOf("DRONE") >= 0 || r.indexOf("RPAS") >= 0) return FUNCTION_ROLES[4];
    if (r.indexOf("K9") >= 0) return FUNCTION_ROLES[5];
    return FUNCTION_ROLES[6];
  }

  function renderRoleGeometrySvg(roleIdOrText, colorHex, sizePx) {
    const Az = getAz();
    const fallbackMeta = resolveRoleMeta(roleIdOrText);
    const shape = (Az && typeof Az.resolveShapeForFunctionRole === "function")
      ? Az.resolveShapeForFunctionRole(roleIdOrText, fallbackMeta.shape)
      : fallbackMeta.shape;
    const col = String(colorHex || "#C5A869");
    const sz = Number(sizePx) || 18;
    let inner = "";
    if (shape === "losango") {
      inner = '<polygon points="12,2 22,12 12,22 2,12" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else if (shape === "triangulo") {
      inner = '<polygon points="12,2.2 22,20.5 2,20.5" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else if (shape === "quadrado_cruz") {
      inner = '<rect x="3.5" y="3.5" width="17" height="17" rx="2.2" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>' +
              '<line x1="12" y1="6.8" x2="12" y2="17.2" stroke="#0D0D0D" stroke-width="2"/><line x1="6.8" y1="12" x2="17.2" y2="12" stroke="#0D0D0D" stroke-width="2"/>';
    } else if (shape === "quadrado") {
      inner = '<rect x="4" y="4" width="16" height="16" rx="2.5" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else if (shape === "hexagono") {
      inner = '<polygon points="12,2 20.8,7 20.8,17 12,22 3.2,17 3.2,7" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else {
      inner = '<circle cx="12" cy="12" r="8.8" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    }
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" data-role-shape="' + shape + '" style="flex-shrink:0;display:inline-block;vertical-align:middle;">' + inner + '</svg>';
  }

  function getMyUserCode() {
    if (global.AzTransport && typeof global.AzTransport.getUserCode === "function") {
      return global.AzTransport.getUserCode();
    }
    if (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function") {
      return global.AzTransport.getPersistentDeviceUid();
    }
    return myProfile.azCode || myProfile.uid || "";
  }

  function generateGroupToken6() {
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let out = "";
    const cryptoObj = global.crypto || null;
    if (cryptoObj && typeof cryptoObj.getRandomValues === "function") {
      const bytes = new Uint8Array(6);
      cryptoObj.getRandomValues(bytes);
      for (let i = 0; i < 6; i++) out += alphabet[bytes[i] & 31];
      return out;
    }
    for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * 32)];
    return out;
  }

  function ensureGroupInviteState(conv, forceRenew) {
    if (!conv || typeof conv !== "object") return null;
    const tac = getTac();
    const rawRoom = (tac && tac.roomCode) || conv.roomCode || conv.id || "GRUPO";
    const roomId = String(rawRoom).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "") || "GRUPO";
    if (forceRenew || !conv.inviteToken || !/^[A-Z0-9]{6}$/.test(String(conv.inviteToken))) {
      conv.inviteToken = generateGroupToken6();
      conv.inviteExp = Date.now() + (7 * 86400000);
      persistState();
    } else if (!conv.inviteExp || Number(conv.inviteExp) <= Date.now()) {
      conv.inviteExp = Date.now() + (7 * 86400000);
      persistState();
    }
    const uri = "azimute://g/" + roomId + "?k=" + encodeURIComponent(conv.inviteToken) + "&exp=" + String(conv.inviteExp);
    return { roomId: roomId, token: conv.inviteToken, exp: conv.inviteExp, uri: uri };
  }

  function copyUserCodeToClipboard(code) {
    const val = String(code || getMyUserCode() || "").trim();
    if (!val) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(val);
      } else if (typeof document !== "undefined") {
        const ta = document.createElement("textarea");
        ta.value = val;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
    } catch (_) {}
    const Az = getAz();
    if (Az && typeof Az.showToast === "function") Az.showToast("Codigo copiado: " + val, 2000);
  }

  function formatDateGroupLabel(ts) {
    const n = Number(ts) || Date.now();
    const d = new Date(n);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startMsg = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
    const diffDays = Math.round((startToday - startMsg) / 86400000);
    if (diffDays === 0) return "HOJE";
    if (diffDays === 1) return "ONTEM";
    return String(d.getDate()).padStart(2, "0") + "/" + String(d.getMonth() + 1).padStart(2, "0") + "/" + d.getFullYear();
  }

  function dispatchReadAcksForConv(convId) {
    const conv = state.conversations[convId];
    if (!conv || conv.kind !== "direct") return;
    if (!global.AzTransport || typeof global.AzTransport.sendMessageReceipt !== "function") return;
    const msgs = Array.isArray(conv.messages) ? conv.messages : [];
    let changed = false;
    for (let i = 0; i < msgs.length; i++) {
      const m = msgs[i];
      if (!m || m.mine || m._readAckSent) continue;
      const mid = String(m.msgId || m.id || "");
      const targetUid = String(m.uid || conv.peerUid || "");
      const targetId = String(m.userNumber || conv.peerUserNumber || "");
      if (!mid || (!targetUid && !targetId)) continue;
      m._readAckSent = true;
      changed = true;
      global.AzTransport.sendMessageReceipt("MSG_ACK_READ", targetUid, mid, conv.id, targetId);
    }
    if (changed) persistState();
  }

  function loadConversationFromStore(convId, limit, preserveScroll) {
    if (!global.AzMsgStore || typeof global.AzMsgStore.listMessages !== "function") return;
    const conv = state.conversations[convId];
    if (!conv) return;
    const lim = Math.max(50, Number(limit) || ui.chatHistoryLimit || 50);
    const scrollerBefore = (preserveScroll && typeof document !== "undefined") ? document.getElementById("azRedeMessagesScroller") : null;
    const prevHeight = scrollerBefore ? scrollerBefore.scrollHeight : 0;
    const prevTop = scrollerBefore ? scrollerBefore.scrollTop : 0;
    global.AzMsgStore.listMessages(convId, lim).then(function (storedList) {
      if (!Array.isArray(storedList) || !storedList.length) return;
      const existingMap = new Map();
      (conv.messages || []).forEach(function (m) {
        if (m && (m.msgId || m.id)) existingMap.set(String(m.msgId || m.id), m);
      });
      let added = false;
      for (let i = 0; i < storedList.length; i++) {
        const sm = storedList[i];
        const sid = String(sm && (sm.msgId || sm.id) || "");
        if (!sid) continue;
        const cur = existingMap.get(sid);
        if (!cur) {
          existingMap.set(sid, sm);
          added = true;
        } else if (sm.status && sm.status !== cur.status) {
          cur.status = sm.status;
          added = true;
        }
      }
      if (!added) return;
      const merged = Array.from(existingMap.values()).sort(function (a, b) {
        return (Number(a.ts) || 0) - (Number(b.ts) || 0);
      });
      conv.messages = merged;
      if (ui.convScreen === "chat" && ui.activeConvId === convId) {
        ui._preserveScrollDelta = preserveScroll ? { prevHeight: prevHeight, prevTop: prevTop } : null;
        renderView();
      }
    }).catch(function () {});
  }

  function renderReceiptTicksSvg(status) {
    const meta = (global.AzMsgStore && typeof global.AzMsgStore.getReceiptMeta === "function")
      ? global.AzMsgStore.getReceiptMeta(status === "queued" ? "pending" : status)
      : null;
    const st = meta ? meta.status : (status === "queued" ? "pending" : String(status || "sent"));
    if (st === "pending") {
      const col = meta ? meta.color : "#9CA3AF";
      return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" data-tick="pending"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/></svg>';
    }
    if (st === "sent") {
      const col = meta ? meta.color : "#9CA3AF";
      return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" data-tick="sent"><polyline points="4 13 9 18 20 6"/></svg>';
    }
    const isRead = st === "read";
    const strokeCol = isRead ? "#C5A869" : (meta ? meta.color : "#9CA3AF");
    return '<svg width="17" height="14" viewBox="0 0 24 24" fill="none" stroke="' + strokeCol + '" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" data-tick="' + (isRead ? 'read-gold' : 'delivered') + '"><polyline points="2 13 7 18 16 7"/><polyline points="8.5 13 13 18 22 7"/></svg>';
  }

  function detectLiveTransportMode() {
    const tac = getTac();
    const Az = getAz();
    const netOff = (typeof navigator !== "undefined" && navigator.onLine === false) ||
                   (Az && typeof Az.isLocalNetworkOffline === "function" && Az.isLocalNetworkOffline());
    const mqttRoomUp = Boolean(global.AzTransport && typeof global.AzTransport.isRoomChannelConnected === "function" && global.AzTransport.isRoomChannelConnected());
    const mqttInvUp = Boolean(global.AzTransport && typeof global.AzTransport.isInviteChannelConnected === "function" && global.AzTransport.isInviteChannelConnected());
    if (!netOff && ((tac && tac.ws && tac.ws.readyState === 1) || mqttRoomUp || mqttInvUp)) return "4G";
    const aprsUp = Boolean(global.AzTransport && typeof global.AzTransport.isAprsK1Active === "function" && global.AzTransport.isAprsK1Active());
    if (aprsUp) return "APRS";
    const radioUp = Boolean(global.AzMeshCodec && (
      global.AzMeshCodec.active ||
      (global.AzAudioRouteGuard && typeof global.AzAudioRouteGuard.getState === "function" && global.AzAudioRouteGuard.getState().hasHeadphones) ||
      (global.AzRadioConverter && global.AzRadioConverter.isActive)
    ));
    return radioUp ? "RADIO-P2" : "FILA-OFFLINE";
  }

  function renderTransportBadgeHtml(mode) {
    const m = String(mode || detectLiveTransportMode()).toUpperCase();
    const col = (m === "4G" || m === "MQTT")
      ? "#4ADE80"
      : ((m === "APRS" || m === "MESH" || m === "RADIO-P2") ? "#C5A869" : "#F59E0B");
    return '<span data-transport-badge="' + escHtml(m) + '" style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;background:#0D0D0D;border:1px solid ' + col + ';color:' + col + ';font:900 12px monospace;letter-spacing:.4px;">' + escHtml(m) + '</span>';
  }

  const SHARED_AVATAR_KEY = "az_user_avatar_v1";

  function isGroupConversation(conv) {
    if (!conv || typeof conv !== "object") return false;
    if (conv.tipo === "grupo") return true;
    if (conv.tipo === "individual" || conv.tipo === "comunicado") return false;
    if (String(conv.id || "").indexOf("dm_") === 0 || conv.kind === "direct") return false;
    return conv.kind === "garrison" || conv.kind === "group" || conv.id === "__GUARNICAO__";
  }

  function isDirectConversation(conv) {
    if (!conv || typeof conv !== "object") return false;
    return conv.tipo === "individual" || conv.kind === "direct" || String(conv.id || "").indexOf("dm_") === 0;
  }

  function loadProfile() {
    const tac = getTac();
    let saved = null;
    let sharedAvatar = "";
    try { saved = JSON.parse(localStorage.getItem(STORAGE_PROFILE_KEY) || "null"); } catch (_) {}
    try { sharedAvatar = localStorage.getItem(SHARED_AVATAR_KEY) || ""; } catch (_) {}
    return {
      uid: (tac && tac.myId) || (saved && saved.uid) || ("op_" + Date.now().toString(36)),
      indicativo: String((saved && saved.indicativo) || (tac && tac.myQra) || "OPERADOR").trim().toUpperCase().slice(0, 20),
      funcao: String((saved && saved.funcao) || (tac && tac.myCrewRole) || "VIATURA").trim().toUpperCase(),
      viaturaPrefixo: String((saved && saved.viaturaPrefixo) || "").trim().toUpperCase().slice(0, 20),
      emblemaDataUrl: String((saved && saved.emblemaDataUrl) || sharedAvatar || ""),
      status: String((saved && saved.status) || (tac && tac.myManualStatus) || "EM PATRULHA").trim().toUpperCase().slice(0, 32),
      isAdm: Boolean(saved && saved.isAdm)
    };
  }

  let myProfile = loadProfile();

  const STORAGE_USER_NUMBER_KEY = "az_rede_user_number_v1";
  function readCookieVal(name) {
    try {
      if (typeof document === "undefined" || !document.cookie) return "";
      const parts = document.cookie.split(";");
      for (let i = 0; i < parts.length; i++) {
        const kv = parts[i].trim().split("=");
        if (kv[0] === name) return decodeURIComponent(kv.slice(1).join("=") || "");
      }
    } catch (_) {}
    return "";
  }
  function writeCookieVal(name, val) {
    try {
      if (typeof document === "undefined") return;
      document.cookie = name + "=" + encodeURIComponent(String(val || "")) + "; max-age=315360000; path=/; SameSite=Lax";
    } catch (_) {}
  }
  function hashSeedTo8Digits(seed) {
    const s = String(seed || "azimute_op");
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return String(10000000 + (h % 90000000));
  }
  function getOrCreateUserNumber() {
    let num = "";
    try { num = String(localStorage.getItem(STORAGE_USER_NUMBER_KEY) || "").replace(/\D+/g, ""); } catch (_) {}
    if (!num || num.length < 6) {
      num = String(readCookieVal("az_user_num") || "").replace(/\D+/g, "");
    }
    if (!num || num.length < 6) {
      const devUid = (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function")
        ? global.AzTransport.getPersistentDeviceUid()
        : (function () { try { return localStorage.getItem("az_tac_device_uid_v1") || ""; } catch (_) { return ""; } })();
      const tacRef = getTac();
      const seed = devUid || (tacRef && tacRef.myId) || (typeof navigator !== "undefined" ? (navigator.userAgent + "|" + (navigator.language || "")) : "az_fixed");
      num = hashSeedTo8Digits(seed);
    }
    try { localStorage.setItem(STORAGE_USER_NUMBER_KEY, num); } catch (_) {}
    writeCookieVal("az_user_num", num);
    return num;
  }

  function fmtHora(ts) {
    const n = Number(ts || 0);
    if (!n) return "";
    try {
      const d = new Date(n);
      return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
    } catch (_) {
      return "";
    }
  }
  function mapConvKindToTipo(kind, id) {
    if (id === "__COMUNICADOS__" || kind === "comunicado" || kind === "announcement") return "comunicado";
    if (kind === "direct" || kind === "individual" || kind === "saved") return "individual";
    return "grupo";
  }

  function loadRedeState() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORAGE_STATE_KEY) || "null"); } catch (_) {}
    const base = (raw && typeof raw === "object") ? raw : {};
    if (!base.conversations || typeof base.conversations !== "object") base.conversations = {};
    if (!base.conversations["__GUARNICAO__"]) {
      base.conversations["__GUARNICAO__"] = { id: "__GUARNICAO__", kind: "garrison", tipo: "grupo", title: "Sala da Guarnição", pinnedConv: true, unread: 0, pinnedMsgIds: [], messages: [], createdAt: Date.now(), lastActivityAt: Date.now(), archived: false };
    }
    if (!base.conversations["__COMUNICADOS__"]) {
      base.conversations["__COMUNICADOS__"] = { id: "__COMUNICADOS__", kind: "comunicado", tipo: "comunicado", title: "Comunicados do Batalhão", pinnedConv: false, unread: 0, pinnedMsgIds: [], messages: [], createdAt: Date.now(), lastActivityAt: Date.now(), archived: false };
    }
    if (!base.conversations["__SAVED__"]) {
      base.conversations["__SAVED__"] = { id: "__SAVED__", kind: "saved", tipo: "individual", title: "Mensagens Salvas", pinnedConv: false, unread: 0, pinnedMsgIds: [], messages: [], createdAt: Date.now(), lastActivityAt: Date.now(), archived: false };
    }
    if (!Array.isArray(base.mural)) base.mural = [];
    if (!Array.isArray(base.pendingApprovals)) base.pendingApprovals = [];
    if (!Array.isArray(base.removedUids)) base.removedUids = [];
    if (!Array.isArray(base.receivedInvites)) base.receivedInvites = [];
    if (!Array.isArray(base.sentInvites)) base.sentInvites = [];
    if (!Array.isArray(base.friends)) base.friends = [];
    base.userNumber = getOrCreateUserNumber();

    // Camada relacional de 5 entidades independentes (USUARIOS, CONVERSAS, PARTICIPANTES, MENSAGENS, ANEXOS)
    if (!base.db || typeof base.db !== "object") base.db = {};
    if (!base.db.usuarios || typeof base.db.usuarios !== "object") base.db.usuarios = {};
    if (!base.db.conversas || typeof base.db.conversas !== "object") base.db.conversas = {};
    if (!Array.isArray(base.db.participantes)) base.db.participantes = [];
    if (!Array.isArray(base.db.mensagens)) base.db.mensagens = [];
    if (!Array.isArray(base.db.anexos)) base.db.anexos = [];

    // Migrar conversas e mensagens legadas para as 5 entidades sem duplicar usuarios
    Object.values(base.conversations).forEach(function (c) {
      if (!c || !c.id) return;
      const tipo = c.tipo || mapConvKindToTipo(c.kind, c.id);
      c.tipo = tipo;
      if (typeof c.archived !== "boolean") c.archived = false;
      if (!base.db.conversas[c.id]) {
        const msgs = Array.isArray(c.messages) ? c.messages : [];
        const lastTs = msgs.length ? Number(msgs[msgs.length - 1].ts || Date.now()) : Number(c.lastActivityAt || c.createdAt || Date.now());
        base.db.conversas[c.id] = {
          id: c.id,
          tipo: tipo,
          nome: c.title || "Conversa",
          criado_em: Number(c.createdAt || Date.now()),
          ultima_atividade: lastTs,
          arquivada: Boolean(c.archived),
          fixada: Boolean(c.pinnedConv),
          nao_lidas: Number(c.unread || 0)
        };
      }
      (c.messages || []).forEach(function (m) {
        if (!m || !m.id) return;
        const uid = String(m.uid || "op_anon");
        if (!base.db.usuarios[uid]) {
          base.db.usuarios[uid] = {
            id: uid,
            userNumber: String(m.userNumber || ""),
            nome: String(m.qra || "OPERADOR"),
            posto_graduacao: String(m.funcRole || ""),
            unidade: String(m.viaturaPrefixo || ""),
            foto: String(m.emblemaDataUrl || "")
          };
        }
        if (!base.db.mensagens.some(function (x) { return x.id === m.id; })) {
          base.db.mensagens.push({
            id: m.id,
            conversa_id: c.id,
            remetente_id: uid,
            conteudo: String(m.text || ""),
            tipo: String(m.type || "text"),
            enviado_em: Number(m.ts || Date.now()),
            status: String(m.status || "delivered")
          });
        }
        if ((m.imageData || m.pinAttachment) && !base.db.anexos.some(function (a) { return a.mensagem_id === m.id; })) {
          base.db.anexos.push({
            id: "anx_" + m.id,
            mensagem_id: m.id,
            conversa_id: c.id,
            arquivo: m.imageData || JSON.stringify(m.pinAttachment || {}),
            formato: m.imageData ? "image/jpeg" : "pin/geojson",
            nome: m.imageData ? "Foto" : ((m.pinAttachment && m.pinAttachment.label) || "Ponto no Mapa")
          });
        }
      });
    });

    return base;
  }

  const state = loadRedeState();
  const ui = {
    subView: "grupo",
    convScreen: "inbox",
    inboxFilter: "todas",
    inboxSearch: "",
    convInfoOpen: false,
    newConvModalOpen: false,
    lobbyOpen: false,
    infoTab: "informes",
    pdfCatFilter: "Todos",
    quickFilter: "todos",
    activeConvId: "__GUARNICAO__",
    activeTopic: "geral",
    barsCollapsed: false,
    lastScrollTop: 0,
    replyDraft: null,
    sendMode: "normal",
    ttlMode: "none",
    memberCardTarget: null,
    readDetailMsgId: null,
    profileModalOpen: false,
    activeInvite: null,
    pttRecording: false,
    plusMenuOpen: false,
    topDrawerOpen: false,
    activeMsgMenuId: null,
    forwardMsgDraft: null,
    convActionTarget: null,
    composerDraft: "",
    newGroupStep: 0,
    newGroupSearch: "",
    newGroupSelected: {},
    newGroupName: "",
    newGroupPhoto: "",
    mapCallOpen: false,
    mapCallTeamId: "",
    mapCallRoleId: "",
    mapCallEditOpen: false,
    activeMapCallConvId: (typeof localStorage !== "undefined" && localStorage.getItem("az_active_map_call_conv_v1")) || ""
  };

  const EXT_PROFILE_KEY = "az_member_ext_profile_v1";
  const RANK_OPTIONS = ["", "Sd 2\u00AA Cl", "Sd", "Cb", "3\u00BA Sgt", "2\u00BA Sgt", "1\u00BA Sgt", "Subten", "Asp", "2\u00BA Ten", "1\u00BA Ten", "Cap", "Maj", "Ten Cel", "Cel"];
  const SKILL_PRESETS = ["EBOCD", "Piloto de Drone", "CNH A/B", "CNH D/E", "APH", "K9"];
  const SYSTEM_PRESETS = ["REDS", "BNMP", "SIGOP", "C\u00F3rtex", "Helios"];
  const SHIFT_EQUIP_PRESETS = ["556", "12", "Bin\u00F3culo", "Drone", "Cabo APRS K1", "IFAK", "Spark"];

  function getExtendedProfile() {
    try {
      const raw = typeof localStorage !== "undefined" ? localStorage.getItem(EXT_PROFILE_KEY) : "";
      const p = raw ? JSON.parse(raw) : {};
      return {
        rank: String(p.rank || ""),
        secondaryRole: String(p.secondaryRole || ""),
        radioModel: String(p.radioModel || ""),
        radioNet: String(p.radioNet || ""),
        aprsK1: Boolean(p.aprsK1),
        skills: Array.isArray(p.skills) ? p.skills : [],
        systems: Array.isArray(p.systems) ? p.systems : [],
        equipments: Array.isArray(p.equipments) ? p.equipments : []
      };
    } catch (_) {
      return { rank: "", secondaryRole: "", radioModel: "", radioNet: "", aprsK1: false, skills: [], systems: [], equipments: [] };
    }
  }

  function saveExtendedProfile(next) {
    const cur = getExtendedProfile();
    const merged = Object.assign({}, cur, next || {});
    try {
      if (typeof localStorage !== "undefined") localStorage.setItem(EXT_PROFILE_KEY, JSON.stringify(merged));
    } catch (_) {}
    const tac = getTac();
    if (tac) {
      tac.myRank = merged.rank || "";
      tac.mySecondaryRole = merged.secondaryRole || "";
      tac.myRadioModel = merged.radioModel || "";
      tac.myRadioNet = merged.radioNet || "";
      tac.myAprsK1 = Boolean(merged.aprsK1);
      tac.mySkills = merged.skills || [];
      tac.mySystems = merged.systems || [];
      tac.myEquipments = merged.equipments || [];
    }
    return merged;
  }

  function upsertUsuario(u) {
    if (!u || !u.id) return null;
    const prev = state.db.usuarios[u.id] || { id: u.id };
    state.db.usuarios[u.id] = {
      id: String(u.id),
      userNumber: String(u.userNumber != null ? u.userNumber : (prev.userNumber || "")),
      nome: String(u.nome != null ? u.nome : (prev.nome || "OPERADOR")),
      posto_graduacao: String(u.posto_graduacao != null ? u.posto_graduacao : (prev.posto_graduacao || "")),
      unidade: String(u.unidade != null ? u.unidade : (prev.unidade || "")),
      foto: String(u.foto != null ? u.foto : (prev.foto || ""))
    };
    return state.db.usuarios[u.id];
  }

  function ensureParticipante(conversaId, usuarioId, funcao) {
    if (!conversaId || !usuarioId) return null;
    const pid = String(conversaId) + "__" + String(usuarioId);
    let p = state.db.participantes.find(function (x) { return x.id === pid; });
    if (!p) {
      p = { id: pid, conversa_id: String(conversaId), usuario_id: String(usuarioId), funcao: String(funcao || "OPERADOR"), entrou_em: Date.now() };
      state.db.participantes.push(p);
    } else if (funcao) {
      p.funcao = String(funcao);
    }
    return p;
  }

  function getParticipantesByConversa(conversaId) {
    return state.db.participantes.filter(function (p) { return p && p.conversa_id === conversaId; }).map(function (p) {
      const u = state.db.usuarios[p.usuario_id] || { id: p.usuario_id, nome: p.usuario_id, posto_graduacao: p.funcao, unidade: "", foto: "" };
      return Object.assign({}, p, { usuario: u });
    });
  }

  function ensureConversaEntity(opts) {
    const o = opts || {};
    const id = String(o.id || makeId("grp"));
    const tipo = o.tipo || mapConvKindToTipo(o.kind, id);
    const now = Date.now();
    if (!state.conversations[id]) {
      state.conversations[id] = {
        id: id,
        kind: tipo === "individual" ? "direct" : (tipo === "comunicado" ? "comunicado" : "garrison"),
        tipo: tipo,
        title: String(o.nome || o.title || "Conversa"),
        peerUid: o.peerUid || "",
        peerUserNumber: o.peerUserNumber || "",
        pinnedConv: Boolean(o.fixada),
        unread: 0,
        pinnedMsgIds: [],
        messages: [],
        createdAt: now,
        lastActivityAt: now,
        archived: false
      };
    } else if (o.nome) {
      state.conversations[id].title = String(o.nome);
    }
    if (!state.db.conversas[id]) {
      state.db.conversas[id] = {
        id: id,
        tipo: tipo,
        nome: String(o.nome || state.conversations[id].title || "Conversa"),
        criado_em: now,
        ultima_atividade: now,
        arquivada: Boolean(state.conversations[id].archived),
        fixada: Boolean(state.conversations[id].pinnedConv),
        nao_lidas: Number(state.conversations[id].unread || 0)
      };
    } else if (o.nome) {
      state.db.conversas[id].nome = String(o.nome);
    }
    ensureParticipante(id, myProfile.uid, myProfile.funcao || "OPERADOR");
    return state.conversations[id];
  }

  function recordRelationalMessage(conv, m) {
    if (!conv || !m || !m.id) return;
    upsertUsuario({
      id: m.uid || myProfile.uid,
      userNumber: m.userNumber || "",
      nome: m.qra || "OPERADOR",
      posto_graduacao: m.funcRole || "",
      unidade: m.viaturaPrefixo || "",
      foto: m.emblemaDataUrl || ""
    });
    ensureParticipante(conv.id, m.uid || myProfile.uid, m.funcRole || "OPERADOR");
    if (!state.db.conversas[conv.id]) ensureConversaEntity({ id: conv.id, tipo: conv.tipo || mapConvKindToTipo(conv.kind, conv.id), nome: conv.title });
    state.db.conversas[conv.id].ultima_atividade = Number(m.ts || Date.now());
    state.db.conversas[conv.id].nao_lidas = Number(conv.unread || 0);
    conv.lastActivityAt = Number(m.ts || Date.now());
    if (!state.db.mensagens.some(function (x) { return x.id === m.id; })) {
      state.db.mensagens.push({
        id: m.id,
        conversa_id: conv.id,
        remetente_id: String(m.uid || myProfile.uid),
        conteudo: String(m.text || ""),
        tipo: String(m.type || "text"),
        enviado_em: Number(m.ts || Date.now()),
        status: String(m.status || "delivered")
      });
      if (state.db.mensagens.length > 1500) state.db.mensagens = state.db.mensagens.slice(-1500);
    }
    if ((m.imageData || m.pinAttachment || m.type === "doc") && !state.db.anexos.some(function (a) { return a.mensagem_id === m.id; })) {
      state.db.anexos.push({
        id: "anx_" + m.id,
        mensagem_id: m.id,
        conversa_id: conv.id,
        arquivo: m.imageData || JSON.stringify(m.pinAttachment || {}),
        formato: m.imageData ? "image/jpeg" : (m.type === "doc" ? "documento" : "pin/geojson"),
        nome: m.imageData ? "Foto" : ((m.pinAttachment && m.pinAttachment.label) || String(m.text || "Anexo"))
      });
      if (state.db.anexos.length > 400) state.db.anexos = state.db.anexos.slice(-400);
    }
  }

  function getAnexosByConversa(conversaId) {
    return state.db.anexos.filter(function (a) { return a && a.conversa_id === conversaId; });
  }

  function getCaixaDeEntrada(filtro, busca) {
    const flt = String(filtro || "todas");
    const q = String(busca || "").trim().toLowerCase();
    return Object.values(state.conversations).filter(function (c) {
      if (!c || c.id === "__SAVED__") return false;
      const tipo = c.tipo || mapConvKindToTipo(c.kind, c.id);
      const isArch = Boolean(c.archived);
      if (flt === "arquivadas") { if (!isArch) return false; }
      else { if (isArch) return false; }
      if (flt === "individual" && tipo !== "individual") return false;
      if (flt === "grupo" && tipo !== "grupo") return false;
      if (flt === "comunicado" && tipo !== "comunicado") return false;
      if (flt === "nao_lidas" && !(c.unread > 0)) return false;
      if (q) {
        const titleMatch = String(c.title || "").toLowerCase().indexOf(q) >= 0;
        const msgMatch = (c.messages || []).some(function (m) {
          return String((m && m.text) || "").toLowerCase().indexOf(q) >= 0 ||
                 String((m && m.qra) || "").toLowerCase().indexOf(q) >= 0;
        });
        if (!titleMatch && !msgMatch) return false;
      }
      return true;
    }).sort(function (a, b) {
      if (Boolean(a.pinnedConv) !== Boolean(b.pinnedConv)) return a.pinnedConv ? -1 : 1;
      const ta = Number(a.lastActivityAt || (a.messages && a.messages.length ? a.messages[a.messages.length - 1].ts : 0) || a.createdAt || 0);
      const tb = Number(b.lastActivityAt || (b.messages && b.messages.length ? b.messages[b.messages.length - 1].ts : 0) || b.createdAt || 0);
      return tb - ta;
    });
  }

  function toggleArquivarConversa(conversaId) {
    const c = state.conversations[conversaId];
    if (!c) return false;
    c.archived = !c.archived;
    if (state.db.conversas[conversaId]) state.db.conversas[conversaId].arquivada = Boolean(c.archived);
    persistState();
    return c.archived;
  }

  function clearConversationHistory(conversaId) {
    const cid = String(conversaId || "");
    const c = state.conversations[cid];
    if (!c) return false;
    c.messages = [];
    c.pinnedMsgIds = [];
    c.unread = 0;
    if (state.db && state.db.mensagens) {
      Object.keys(state.db.mensagens).forEach(function (k) {
        if (state.db.mensagens[k] && state.db.mensagens[k].conversaId === cid) {
          delete state.db.mensagens[k];
        }
      });
    }
    if (global.AzMsgStore && typeof global.AzMsgStore.clearConversation === "function") {
      try { global.AzMsgStore.clearConversation(cid); } catch (_) {}
    }
    persistState();
    return true;
  }

  function deleteConversation(conversaId) {
    const cid = String(conversaId || "");
    if (!cid || cid === "__GUARNICAO__" || cid === "__MURAL__" || cid === "__INFORMES__") return false;
    delete state.conversations[cid];
    if (state.db && state.db.conversas) delete state.db.conversas[cid];
    if (state.db && state.db.mensagens) {
      Object.keys(state.db.mensagens).forEach(function (k) {
        if (state.db.mensagens[k] && state.db.mensagens[k].conversaId === cid) {
          delete state.db.mensagens[k];
        }
      });
    }
    if (global.AzMsgStore && typeof global.AzMsgStore.clearConversation === "function") {
      try { global.AzMsgStore.clearConversation(cid); } catch (_) {}
    }
    if (ui.activeConvId === cid) {
      ui.activeConvId = "__GUARNICAO__";
      ui.convScreen = "inbox";
      ui.convInfoOpen = false;
    }
    persistState();
    return true;
  }

  function persistState() { try { localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state)); } catch (_) {} }
  function persistProfile() { try { localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(myProfile)); } catch (_) {} }
  function saveUnifiedOperatorProfile(patch) {
    if (patch && typeof patch === "object") {
      if (patch.indicativo != null) myProfile.indicativo = String(patch.indicativo).trim().toUpperCase().slice(0, 20) || myProfile.indicativo;
      if (patch.funcao != null) myProfile.funcao = String(patch.funcao).trim().toUpperCase();
      if (patch.viaturaPrefixo != null) myProfile.viaturaPrefixo = String(patch.viaturaPrefixo).trim().toUpperCase().slice(0, 20);
      if (patch.emblemaDataUrl != null) {
        myProfile.emblemaDataUrl = String(patch.emblemaDataUrl).slice(0, 85000);
        try {
          if (myProfile.emblemaDataUrl) localStorage.setItem(SHARED_AVATAR_KEY, myProfile.emblemaDataUrl);
          else localStorage.removeItem(SHARED_AVATAR_KEY);
        } catch (_) {}
      }
      if (patch.status != null) myProfile.status = String(patch.status).trim().toUpperCase().slice(0, 32) || "EM PATRULHA";
      if (typeof patch.isAdm === "boolean") myProfile.isAdm = patch.isAdm;
    }
    persistProfile();
    const tac = getTac();
    const Az = getAz();
    const roleMeta = resolveRoleMeta(myProfile.funcao);
    if (tac) {
      myProfile.uid = tac.myId || myProfile.uid;
      tac.myQra = myProfile.indicativo;
      tac.myCrewRole = myProfile.funcao;
      tac.myShape = roleMeta.shape;
      tac.myManualStatus = myProfile.status;
      tac.myViaturaPrefixo = myProfile.viaturaPrefixo;
      tac.myEmblemaDataUrl = myProfile.emblemaDataUrl;
      try {
        localStorage.setItem("az_tac_my_qra", myProfile.indicativo);
        localStorage.setItem("az_tac_crew_role_v1", myProfile.funcao);
        localStorage.setItem("az_tac_my_status", myProfile.status);
        localStorage.setItem("az_op_codinome_funcao", myProfile.indicativo);
      } catch (_) {}
    }
    if (typeof global.azimuteApplyMyArrowShape === "function") {
      try { global.azimuteApplyMyArrowShape(roleMeta.shape); } catch (_) {}
    }
    if (Az && typeof Az.applyCrewRole === "function") {
      try { Az.applyCrewRole(myProfile.funcao); } catch (_) {}
    }
    if (global.AzOperatorAccount && typeof global.AzOperatorAccount.syncAccountUiAll === "function") {
      try { global.AzOperatorAccount.syncAccountUiAll(); } catch (_) {}
    }
    if (patch && patch.emblemaDataUrl != null) {
      emitRuntimeEvent("profile:avatar-updated", { avatarUrl: myProfile.emblemaDataUrl });
    }
    if (global.AzOperatorAccount && typeof global.AzOperatorAccount.saveProfile === "function") {
      try { global.AzOperatorAccount.saveProfile({ indicativo: myProfile.indicativo, platoonUnit: myProfile.viaturaPrefixo }); } catch (_) {}
    }
    broadcastRedeWirePacket({
      kind: "rede_profile_sync",
      uid: myProfile.uid,
      qra: myProfile.indicativo,
      funcRole: myProfile.funcao,
      viaturaPrefixo: myProfile.viaturaPrefixo,
      emblemaDataUrl: myProfile.emblemaDataUrl,
      status: myProfile.status,
      ts: Date.now()
    });
    renderView();
    return Object.assign({}, myProfile);
  }

  function broadcastRedeWirePacket(pkt) {
    const Az = getAz();
    const tac = getTac();
    const transport = detectLiveTransportMode();
    let sent4g = false;
    let sentRf = false;
    let sentAprs = false;
    if (Az && tac && tac.roomCode && typeof Az.broadcastPacket === "function") {
      try { sent4g = Boolean(Az.broadcastPacket(Object.assign({ urgentQueue: true }, pkt))); } catch (_) {}
    }
    const aprsCfg = (global.AzTransport && typeof global.AzTransport.getAprsConfig === "function")
      ? global.AzTransport.getAprsConfig()
      : null;
    const aprsReady = Boolean(global.AzTransport && typeof global.AzTransport.isAprsK1Active === "function" && global.AzTransport.isAprsK1Active());
    if (aprsReady && (transport === "APRS" || (!sent4g && aprsCfg && aprsCfg.mode === "auto"))) {
      try {
        const msgObj = pkt.msg || {};
        const hasCoords = Number.isFinite(Number(pkt.lat)) && Number.isFinite(Number(pkt.lng));
        if (hasCoords && !msgObj.text) {
          global.AzTransport.sendAprsEnvelope({
            type: "Q",
            msgId: msgObj.id || makeId("aprs"),
            qra: myProfile.indicativo,
            lat: Number(pkt.lat),
            lng: Number(pkt.lng)
          });
          sentAprs = true;
        } else if (msgObj.text) {
          global.AzTransport.sendAprsEnvelope({
            type: "T",
            msgId: msgObj.id || makeId("aprs"),
            qra: myProfile.indicativo,
            text: msgObj.text
          });
          sentAprs = true;
        }
      } catch (_) {}
    }
    if (!sentAprs && transport === "RADIO-P2" && global.AzMeshCodec && typeof global.AzMeshCodec.transmitPacket === "function") {
      try {
        const pos = (tac && tac.myPos) || { lat: pkt.lat || -19.9191, lng: pkt.lng || -43.9386 };
        global.AzMeshCodec.transmitPacket({
          eventType: pkt.priorityAlert === "REAGRUPAR" ? "REAGRUPAR" : (pkt.pinAttachment ? "PONTO_FUTURO" : "POS"),
          senderId: myProfile.uid,
          qra: myProfile.indicativo,
          lat: Number(pkt.lat || pos.lat || -19.9191),
          lng: Number(pkt.lng || pos.lng || -43.9386),
          ts: pkt.ts || Date.now(),
          ttl: 2
        });
        sentRf = true;
      } catch (_) {}
    }
    return {
      transport: sent4g && transport === "4G" ? "4G" : (sentAprs ? "APRS" : (sentRf ? "RADIO-P2" : transport)),
      deliveredImmediate: Boolean(sent4g || sentAprs || sentRf)
    };
  }

  function computeExpiryTimestamp(ttlMode) {
    const now = Date.now();
    if (ttlMode === "1h") return now + 3600 * 1000;
    if (ttlMode === "6h") return now + 6 * 3600 * 1000;
    if (ttlMode === "turno") return now + DEFAULT_SHIFT_END_MS;
    return 0;
  }

  function purgeExpiredMessages() {
    const now = Date.now();
    let changed = false;
    Object.keys(state.conversations).forEach(function (cid) {
      const conv = state.conversations[cid];
      if (!conv || !Array.isArray(conv.messages)) return;
      const before = conv.messages.length;
      conv.messages = conv.messages.filter(function (m) { return !m.expiresAt || Number(m.expiresAt) > now; });
      if (conv.messages.length !== before) {
        const validIds = new Set(conv.messages.map(function (m) { return m.id; }));
        conv.pinnedMsgIds = (conv.pinnedMsgIds || []).filter(function (id) { return validIds.has(id); });
        changed = true;
      }
    });
    if (changed) { persistState(); renderView(); }
    return changed;
  }

  const _ttlSweepTimer = setInterval(purgeExpiredMessages, 20000);
  if (_ttlSweepTimer && typeof _ttlSweepTimer.unref === "function") _ttlSweepTimer.unref();

  function ensureDirectConversation(peerUid, peerQra, peerRole, peerVtr) {
    const cleanUid = String(peerUid || "").trim();
    if (!cleanUid) return state.conversations["__GUARNICAO__"];
    const cid = "dm_" + cleanUid;
    if (!state.conversations[cid]) {
      state.conversations[cid] = {
        id: cid, kind: "direct", tipo: "individual", peerUid: cleanUid,
        title: String(peerQra || "INTEGRANTE").toUpperCase(),
        peerRole: String(peerRole || "VIATURA"),
        peerVtr: String(peerVtr || ""),
        pinnedConv: false, unread: 0, pinnedMsgIds: [], messages: []
      };
    } else {
      state.conversations[cid].kind = "direct";
      state.conversations[cid].tipo = "individual";
      if (peerQra) state.conversations[cid].title = String(peerQra).toUpperCase();
    }
    persistState();
    return state.conversations[cid];
  }

  function sendMessage(opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const convId = String(o.convId || ui.activeConvId || "__GUARNICAO__");
    const conv = state.conversations[convId] || state.conversations["__GUARNICAO__"];
    const text = String(o.text != null ? o.text : "").trim();
    if (!text && !o.poll && !o.pinAttachment && !o.isPttClip && !o.imageData && !o.videoData) return null;

    const ttl = o.ttlMode || ui.ttlMode || "none";
    const sendMode = o.sendMode || ui.sendMode || "normal";
    const msgId = o.id || ((global.AzMsgStore && typeof global.AzMsgStore.createMsgId === "function") ? global.AzMsgStore.createMsgId("msg") : makeId("rmsg"));
    const now = Date.now();
    const transportNow = detectLiveTransportMode();

    const myNum = getOrCreateUserNumber();
    const msg = {
      id: msgId,
      msgId: msgId,
      convId: conv.id,
      topic: conv.kind === "garrison" ? String(o.topic || ui.activeTopic || "geral") : "geral",
      uid: myProfile.uid,
      userNumber: myNum,
      qra: myProfile.indicativo,
      funcRole: myProfile.funcao,
      viaturaPrefixo: myProfile.viaturaPrefixo,
      emblemaDataUrl: myProfile.emblemaDataUrl,
      mine: true,
      type: o.type || (o.videoData ? "video" : (o.imageData ? "image" : "text")),
      imageData: o.imageData || "",
      videoData: o.videoData || "",
      videoMime: o.videoMime || "",
      text: text,
      ts: now,
      ttlMode: ttl,
      expiresAt: computeExpiryTimestamp(ttl),
      silentSend: sendMode === "silent" || Boolean(o.silentSend),
      priorityAlert: sendMode === "reagrupar" ? "REAGRUPAR" : (o.priorityAlert || ""),
      isPttClip: Boolean(o.isPttClip),
      pttDurationSec: Number(o.pttDurationSec) || 0,
      replyTo: o.replyTo || ui.replyDraft || null,
      poll: o.poll || null,
      pinAttachment: o.pinAttachment || null,
      transport: transportNow,
      status: transportNow === "FILA-OFFLINE" ? "pending" : "sent",
      readBy: []
    };

    conv.messages.push(msg);
    if (conv.messages.length > 250) conv.messages = conv.messages.slice(-250);
    recordRelationalMessage(conv, msg);
    ui.replyDraft = null;

    if (conv.id !== "__SAVED__") {
      const tacRoom = getTac();
      const activeRoomCode = normalizeRoomCodeRede(tacRoom && tacRoom.roomCode);
      let myRoomCol = myProfile.markerColor || "#C5A869";
      if (activeRoomCode && global.AzOperatorAccountIdentity && typeof global.AzOperatorAccountIdentity.assignAutoRoomColor === "function") {
        myRoomCol = global.AzOperatorAccountIdentity.assignAutoRoomColor(myProfile.uid, activeRoomCode, tacRoom && tacRoom.teammates) || myRoomCol;
      }
      msg.senderColor = myRoomCol;
      const wireMsg = Object.assign({}, msg, { mine: false, senderColor: myRoomCol, emblemaDataUrl: "" });
      let targetUserNum = "";
      if (conv.kind === "direct") {
        const peerUidStr = String(conv.peerUid || "");
        const matchedFriend = (state.friends || []).find(function (f) {
          return f && (
            f.uid === peerUidStr ||
            ("num_" + f.userNumber) === peerUidStr ||
            (conv.peerUserNumber && String(f.userNumber) === String(conv.peerUserNumber))
          );
        });
        targetUserNum = String(
          conv.peerUserNumber ||
          (matchedFriend && matchedFriend.userNumber) ||
          (peerUidStr.indexOf("num_") === 0 ? peerUidStr.slice(4) : "") ||
          ""
        ).replace(/\D+/g, "");
      }
      const dispatch = broadcastRedeWirePacket({
        kind: "rede_pkt",
        subKind: "chat_msg",
        conversaId: conv.id,
        conversaTipo: conv.tipo || mapConvKindToTipo(conv.kind, conv.id),
        conversaNome: conv.title || "Conversa",
        targetUid: conv.kind === "direct" ? (conv.peerUid || "") : "",
        targetUserNumber: conv.kind === "direct" ? targetUserNum : "",
        msg: wireMsg,
        lat: msg.pinAttachment ? msg.pinAttachment.lat : undefined,
        lng: msg.pinAttachment ? msg.pinAttachment.lng : undefined,
        priorityAlert: msg.priorityAlert,
        ts: now
      });
      const directSignalPayload = {
        type: "DIRECT_MSG",
        msgId: msgId,
        convId: conv.id,
        fromId: myNum,
        fromUid: getMyUserCode() || myProfile.uid,
        fromName: myProfile.indicativo,
        toId: targetUserNum,
        toUid: conv.peerUid || "",
        msg: wireMsg,
        timestamp: now
      };
      let sentDirectSignal = false;
      if (conv.kind === "direct" && (targetUserNum || conv.peerUid) && global.AzTransport && typeof global.AzTransport.publishInviteSignal === "function") {
        sentDirectSignal = Boolean(global.AzTransport.publishInviteSignal(directSignalPayload));
      }
      const roomPayload = {
        kind: "rede_room_msg",
        roomCode: activeRoomCode,
        conversaId: conv.id,
        conversaTipo: conv.tipo || mapConvKindToTipo(conv.kind, conv.id),
        conversaNome: conv.title || "Conversa",
        msg: wireMsg
      };
      let sentMqttRoom = false;
      if (conv.kind === "garrison" && activeRoomCode && global.AzTransport) {
        if (typeof global.AzTransport.joinRoomChannel === "function" &&
            typeof global.AzTransport.isRoomChannelConnected === "function" &&
            !global.AzTransport.isRoomChannelConnected()) {
          global.AzTransport.joinRoomChannel(activeRoomCode);
        }
        if (typeof global.AzTransport.publishRoomMessage === "function") {
          sentMqttRoom = global.AzTransport.publishRoomMessage(activeRoomCode, roomPayload);
        }
      }
      const isDirectBroker = conv.kind === "direct" && sentDirectSignal;
      const isRoomBroker = conv.kind === "garrison" && sentMqttRoom;
      if (isDirectBroker || isRoomBroker || dispatch.transport === "4G" || dispatch.deliveredImmediate) {
        msg.transport = (dispatch.transport === "RADIO-P2" && !sentMqttRoom && !sentDirectSignal) ? "RADIO-P2" : "4G";
        msg.status = "sent";
        if (global.AzMsgStore && typeof global.AzMsgStore.saveMessage === "function") {
          global.AzMsgStore.saveMessage(msg);
        }
      } else {
        msg.transport = dispatch.transport;
        msg.status = dispatch.transport === "RADIO-P2" ? "delivered" : "pending";
        if (msg.status === "pending" && global.AzMsgStore && typeof global.AzMsgStore.enqueueOutbox === "function") {
          global.AzMsgStore.enqueueOutbox({
            msgId: msgId,
            convId: conv.id,
            channel: conv.kind === "direct" ? "direct" : "room",
            roomCode: activeRoomCode,
            toUid: conv.peerUid || "",
            toId: targetUserNum || "",
            payload: conv.kind === "direct" ? directSignalPayload : roomPayload,
            messageRecord: false
          });
        }
        if (global.AzMsgStore && typeof global.AzMsgStore.saveMessage === "function") {
          global.AzMsgStore.saveMessage(msg);
        }
      }

      if (msg.priorityAlert === "REAGRUPAR") {
        const tac = getTac();
        const pLat = (msg.pinAttachment && msg.pinAttachment.lat) || (tac && tac.myPos && tac.myPos.lat);
        const pLng = (msg.pinAttachment && msg.pinAttachment.lng) || (tac && tac.myPos && tac.myPos.lng);
        if (Number.isFinite(pLat) && Number.isFinite(pLng) && global.AzTacReagrupar && typeof global.AzTacReagrupar.launch === "function") {
          global.AzTacReagrupar.launch(pLat, pLng);
        }
      }
    } else {
      msg.status = "read";
    }

    persistState();
    renderView();
    return msg;
  }

  function togglePinMessageInConv(convId, msgId) {
    const conv = state.conversations[convId || ui.activeConvId];
    if (!conv || !msgId) return [];
    if (!Array.isArray(conv.pinnedMsgIds)) conv.pinnedMsgIds = [];
    const idx = conv.pinnedMsgIds.indexOf(msgId);
    if (idx >= 0) conv.pinnedMsgIds.splice(idx, 1);
    else {
      if (conv.pinnedMsgIds.length >= MAX_PINNED_PER_CONV) conv.pinnedMsgIds.shift();
      conv.pinnedMsgIds.push(msgId);
    }
    persistState();
    broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "pin_sync", convId: conv.id, pinnedMsgIds: conv.pinnedMsgIds.slice() });
    renderView();
    return conv.pinnedMsgIds.slice();
  }

  function saveMessageToVault(msgId, convId) {
    const srcConv = state.conversations[convId || ui.activeConvId];
    if (!srcConv) return null;
    const found = (srcConv.messages || []).find(function (m) { return m.id === msgId; });
    if (!found) return null;
    const vault = state.conversations["__SAVED__"];
    const copy = Object.assign({}, JSON.parse(JSON.stringify(found)), {
      id: "svd_" + found.id, savedFromQra: found.qra, savedAt: Date.now(), status: "read", expiresAt: 0
    });
    vault.messages = vault.messages.filter(function (m) { return m.id !== copy.id; });
    vault.messages.push(copy);
    persistState();
    const Az = getAz();
    if (Az && typeof Az.showToast === "function") Az.showToast("Guardada em Mensagens Salvas.");
    renderView();
    return copy;
  }

  function createQuickPoll(question, optionsArr, convId) {
    const q = String(question || "").trim() || "Confirmacao rapida da guarnicao";
    const opts = (Array.isArray(optionsArr) && optionsArr.length >= 2 ? optionsArr : ["QAP / Pronto", "Em deslocamento", "Aguardando apoio"])
      .slice(0, 5)
      .map(function (lbl, idx) { return { id: "opt_" + idx, label: String(lbl).trim().slice(0, 48), votes: [] }; });
    return sendMessage({ convId: convId || ui.activeConvId, text: q, poll: { id: makeId("poll"), question: q, options: opts } });
  }

  function voteQuickPoll(convId, msgId, optionId, voterUid, voterQra, fromWire) {
    const conv = state.conversations[convId || ui.activeConvId];
    if (!conv) return false;
    const msg = (conv.messages || []).find(function (m) { return m.id === msgId && m.poll; });
    if (!msg || !msg.poll) return false;
    const uid = String(voterUid || myProfile.uid);
    const qra = String(voterQra || myProfile.indicativo);
    msg.poll.options.forEach(function (op) {
      op.votes = (op.votes || []).filter(function (v) { return v.uid !== uid; });
      if (op.id === optionId) op.votes.push({ uid: uid, qra: qra, at: Date.now() });
    });
    persistState();
    if (!fromWire) {
      broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "poll_vote", convId: conv.id, msgId: msgId, optionId: optionId, voterUid: uid, voterQra: qra });
    }
    renderView();
    return true;
  }

  function sendPinOrPontoFuturoMessage(opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const tac = getTac();
    const Az = getAz();
    const mapInst = Az && typeof Az.getActiveMap === "function" ? Az.getActiveMap() : null;
    const center = mapInst && typeof mapInst.getCenter === "function" ? mapInst.getCenter() : null;
    const lat = Number.isFinite(Number(o.lat)) ? Number(o.lat) : (tac && tac.myPos && Number.isFinite(tac.myPos.lat)) ? tac.myPos.lat : (center && Number.isFinite(center.lat)) ? center.lat : -19.9191;
    const lng = Number.isFinite(Number(o.lng)) ? Number(o.lng) : (tac && tac.myPos && Number.isFinite(tac.myPos.lng)) ? tac.myPos.lng : (center && Number.isFinite(center.lng)) ? center.lng : -43.9386;
    const pinKind = o.pinKind === "PIN" ? "PIN" : "PONTO_FUTURO";
    const label = String(o.label || (pinKind === "PONTO_FUTURO" ? ("Destino • " + myProfile.indicativo) : ("Pin • " + myProfile.indicativo))).slice(0, 48);
    return sendMessage({
      convId: o.convId || ui.activeConvId,
      topic: ui.activeTopic === "geral" ? "posicoes" : ui.activeTopic,
      text: label,
      pinAttachment: { kind: pinKind, label: label, lat: lat, lng: lng }
    });
  }

  function getTotalUnreadCount() {
    let total = 0;
    Object.values(state.conversations || {}).forEach(function (c) {
      if (c && !c.archived && Number(c.unread) > 0) total += Number(c.unread) || 0;
    });
    return total;
  }

  function syncRedeUnreadBadge() {
    if (typeof document === "undefined") return;
    const total = getTotalUnreadCount();
    const label = total > 99 ? "99+" : String(total);
    ["azBnavRedeNotifBadge", "azHeaderRedeNotifBadge", "azTopRedeNotifBadge"].forEach(function (id) {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = label;
      if (total > 0) {
        el.classList.remove("hidden");
        el.classList.add("is-visible");
      } else {
        el.classList.add("hidden");
        el.classList.remove("is-visible");
      }
    });
  }

  function markConversationMessagesRead(convId) {
    const conv = state.conversations[convId || ui.activeConvId];
    if (!conv) return 0;
    conv.unread = 0;
    const unreadIdsBySender = {};
    (conv.messages || []).forEach(function (m) {
      if (!m.mine && !m._ackedReadByMe) {
        m._ackedReadByMe = true;
        unreadIdsBySender[m.uid || "all"] = unreadIdsBySender[m.uid || "all"] || [];
        unreadIdsBySender[m.uid || "all"].push(m.id);
      }
    });
    Object.keys(unreadIdsBySender).forEach(function (senderUid) {
      broadcastRedeWirePacket({
        kind: "rede_pkt", subKind: "rede_read", targetUid: senderUid === "all" ? "" : senderUid,
        msgIds: unreadIdsBySender[senderUid], readerUid: myProfile.uid, readerQra: myProfile.indicativo, readAt: Date.now()
      });
    });
    persistState();
    syncRedeUnreadBadge();
    return Object.keys(unreadIdsBySender).length;
  }

  function markMessageReadFromNotification(msgId, senderUid) {
    if (!msgId) return false;
    Object.values(state.conversations).forEach(function (conv) {
      (conv.messages || []).forEach(function (m) {
        if (m.id === msgId) { m._ackedReadByMe = true; conv.unread = Math.max(0, (conv.unread || 1) - 1); }
      });
    });
    broadcastRedeWirePacket({
      kind: "rede_pkt", subKind: "rede_read", targetUid: senderUid || "",
      msgIds: [msgId], readerUid: myProfile.uid, readerQra: myProfile.indicativo, readAt: Date.now()
    });
    if (global.AzGroupComms && typeof global.AzGroupComms.markSpecificMessageRead === "function") {
      global.AzGroupComms.markSpecificMessageRead(msgId, senderUid);
    }
    persistState();
    renderView();
    return true;
  }

  function applyReceiptToLocalMessage(msgId, nextStatus, readerMeta) {
    if (!msgId) return false;
    let updated = false;
    Object.values(state.conversations).forEach(function (conv) {
      (conv.messages || []).forEach(function (m) {
        if (m.id !== msgId) return;
        if (nextStatus === "read" || m.status !== "read") m.status = nextStatus;
        if (nextStatus === "read" && readerMeta) {
          if (!Array.isArray(m.readBy)) m.readBy = [];
          const rUid = String(readerMeta.readerUid || readerMeta.uid || "peer");
          if (!m.readBy.some(function (r) { return r.uid === rUid; })) {
            m.readBy.push({ uid: rUid, qra: String(readerMeta.readerQra || readerMeta.qra || "INTEGRANTE"), at: Number(readerMeta.readAt || Date.now()) });
          }
        }
        updated = true;
      });
    });
    if (updated) { persistState(); renderView(); }
    return updated;
  }

  function connectTacticalRoomFromRede(roomCode, roomPass) {
    const rc = normalizeRoomCodeRede(roomCode);
    if (!rc) return { ok: false, reason: "missing_room" };
    const tacObj = getTac();
    const passClean = String(roomPass || (tacObj && tacObj.roomPassword) || "").trim() || rc;
    const qraClean = String(
      (tacObj && tacObj.myQra) ||
      myProfile.indicativo ||
      ("OP-" + String(myProfile.userNumber || "01").slice(-4))
    ).trim().toUpperCase();

    if (tacObj) {
      tacObj.roomCode = rc;
      tacObj.roomPassword = passClean;
      if (!tacObj.myQra) tacObj.myQra = qraClean;
    }

    if (global.AzOperatorAccountIdentity && typeof global.AzOperatorAccountIdentity.assignAutoRoomColor === "function") {
      const autoCol = global.AzOperatorAccountIdentity.assignAutoRoomColor(myProfile.uid, rc, tacObj && tacObj.teammates);
      myProfile.markerColor = autoCol;
      if (global.AzTac && typeof global.AzTac.setSelfMarkerColor === "function") {
        try { global.AzTac.setSelfMarkerColor(autoCol); } catch (_) {}
      }
    }

    if (global.AzTransport) {
      if (typeof global.AzTransport.joinRoomChannel === "function") global.AzTransport.joinRoomChannel(rc);
      if (typeof global.AzTransport.flushRoomOutbox === "function") global.AzTransport.flushRoomOutbox();
    }

    if (global.AzTac) {
      if (typeof global.AzTac.verifyAndJoinRoom === "function") {
        try {
          return global.AzTac.verifyAndJoinRoom({ qra: qraClean, room: rc, password: passClean });
        } catch (_) {}
      } else if (typeof global.AzTac.connectLiveRoom === "function") {
        try { global.AzTac.connectLiveRoom(); } catch (_) {}
      }
    }
    return { ok: true, room: rc };
  }

  function generateAdmInvite() {
    myProfile.isAdm = true;
    persistProfile();
    const tacObj = getTac();
    const passInp = typeof document !== "undefined" ? document.getElementById("azRedeSalaPassInp") : null;
    const codeInp = typeof document !== "undefined" ? document.getElementById("azRedeSalaCodeInp") : null;
    let roomCode = normalizeRoomCodeRede((tacObj && tacObj.roomCode) || (codeInp && codeInp.value));
    const roomPass = String((passInp && passInp.value) || (tacObj && tacObj.roomPassword) || "").trim();
    if (!roomCode) {
      roomCode = "TRN-" + Math.random().toString(36).slice(2, 8).toUpperCase();
    }
    const effectivePass = roomPass || roomCode;
    connectTacticalRoomFromRede(roomCode, effectivePass);
    const qrPayload = "AZIMUTE|ROOM|" + roomCode + "|" + effectivePass;
    const localSvg = buildLocalQrSvg(qrPayload, 84);
    if (global.AzQrSync && typeof global.AzQrSync.createShiftInvite === "function") {
      const ext = global.AzQrSync.createShiftInvite({ shiftHours: 12, requireAdmApproval: true, roomCode: roomCode }) || {};
      ui.activeInvite = Object.assign({}, ext, {
        roomCode: normalizeRoomCodeRede(ext.roomCode) || roomCode,
        tempCode: ext.tempCode || roomCode,
        password: effectivePass,
        qrPayload: ext.qrPayload || qrPayload,
        qrSvg: (ext.qrSvg && String(ext.qrSvg).indexOf("<svg") >= 0) ? ext.qrSvg : localSvg
      });
    } else {
      ui.activeInvite = {
        roomCode: roomCode,
        tempCode: roomCode,
        password: effectivePass,
        shiftHours: 12,
        qrPayload: qrPayload,
        qrSvg: localSvg
      };
    }
    ui.lobbyOpen = true;
    renderView();
    return ui.activeInvite;
  }

  function decideJoinApproval(candidateUid, approve) {
    const idx = state.pendingApprovals.findIndex(function (p) { return p.uid === candidateUid; });
    const entry = idx >= 0 ? state.pendingApprovals[idx] : { uid: candidateUid, qra: "INTEGRANTE" };
    if (idx >= 0) state.pendingApprovals.splice(idx, 1);
    if (approve) state.removedUids = state.removedUids.filter(function (u) { return u !== candidateUid; });
    else if (!state.removedUids.includes(candidateUid)) state.removedUids.push(candidateUid);
    persistState();
    broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "join_decision", targetUid: candidateUid, approved: Boolean(approve), byQra: myProfile.indicativo, ts: Date.now() });
    renderView();
    return { ok: true, approved: Boolean(approve), target: entry };
  }

  function removeGarrisonMember(targetUid, targetQra) {
    if (!targetUid) return false;
    if (!state.removedUids.includes(targetUid)) state.removedUids.push(targetUid);
    const tac = getTac();
    if (tac && tac.teammates && tac.teammates[targetUid]) {
      const tm = tac.teammates[targetUid];
      (tm.markers || []).forEach(function (mk) { try { mk.marker.remove(); } catch (_) {} });
      delete tac.teammates[targetUid];
    }
    persistState();
    broadcastRedeWirePacket({ kind: "rede_member_kick", targetUid: targetUid, targetQra: targetQra || "INTEGRANTE", byQra: myProfile.indicativo, ts: Date.now() });
    const Az = getAz();
    if (Az && typeof Az.showToast === "function") Az.showToast("Integrante removido: " + (targetQra || targetUid));
    renderView();
    return true;
  }

  function handleIncomingRedePacket(pkt) {
    if (!pkt || typeof pkt !== "object") return false;
    const tac = getTac();
    const myUid = (tac && tac.myId) || myProfile.uid;
    if (pkt.uid && state.removedUids.includes(pkt.uid)) return false;

    if (pkt.kind === "rede_member_kick") {
      if (pkt.targetUid === myUid) {
        const Az = getAz();
        if (Az && typeof Az.leaveRoom === "function") Az.leaveRoom();
        if (Az && typeof Az.showToast === "function") Az.showToast("Acesso encerrado pelo ADM da sala.", 4500, true);
      } else if (pkt.targetUid && tac && tac.teammates && tac.teammates[pkt.targetUid]) {
        delete tac.teammates[pkt.targetUid];
      }
      renderView();
      return true;
    }
    if (pkt.kind === "rede_profile_sync") { renderView(); return true; }
    if (pkt.kind !== "rede_pkt") return false;
    if (pkt.subKind === "rede_ack" && pkt.msgId) {
      if (!pkt.targetUid || pkt.targetUid === myUid) applyReceiptToLocalMessage(pkt.msgId, "delivered", pkt);
      return true;
    }
    if (pkt.subKind === "rede_read" && Array.isArray(pkt.msgIds)) {
      if (!pkt.targetUid || pkt.targetUid === myUid) pkt.msgIds.forEach(function (id) { applyReceiptToLocalMessage(id, "read", pkt); });
      return true;
    }
    if (pkt.subKind === "pin_sync" && pkt.convId && Array.isArray(pkt.pinnedMsgIds)) {
      const c = state.conversations[pkt.convId];
      if (c) { c.pinnedMsgIds = pkt.pinnedMsgIds.slice(0, MAX_PINNED_PER_CONV); persistState(); renderView(); }
      return true;
    }
    if (pkt.subKind === "poll_vote" && pkt.msgId) {
      voteQuickPoll(pkt.convId, pkt.msgId, pkt.optionId, pkt.voterUid, pkt.voterQra, true);
      return true;
    }
    if (pkt.subKind === "join_req" && pkt.candidate && pkt.candidate.uid !== myUid) {
      if (!state.pendingApprovals.some(function (x) { return x.uid === pkt.candidate.uid; })) {
        state.pendingApprovals.push(pkt.candidate);
        persistState(); renderView();
      }
      return true;
    }
    if (pkt.subKind === "mural_post" && pkt.post) {
      if (!state.mural.some(function (x) { return x.id === pkt.post.id; })) {
        state.mural.push(pkt.post);
        persistState(); renderView();
      }
      return true;
    }
    if (pkt.subKind === "friend_invite" && pkt.toUserNumber) {
      const myNum = getOrCreateUserNumber();
      if (String(pkt.toUserNumber) === myNum && String(pkt.fromUserNumber || "") !== myNum) {
        const alreadyFriend = (state.friends || []).some(function (f) { return String(f.userNumber) === String(pkt.fromUserNumber); });
        const alreadyInv = (state.receivedInvites || []).some(function (i) { return String(i.fromUserNumber) === String(pkt.fromUserNumber); });
        if (!alreadyFriend && !alreadyInv) {
          state.receivedInvites.unshift({
            id: pkt.id || makeId("inv"),
            fromUserNumber: String(pkt.fromUserNumber),
            fromUid: String(pkt.fromUid || ""),
            fromQra: String(pkt.fromQra || ("USER " + pkt.fromUserNumber)),
            fromRole: String(pkt.fromRole || ""),
            fromVtr: String(pkt.fromVtr || ""),
            ts: pkt.ts || Date.now()
          });
          persistState();
          const Az = getAz(); if (Az && Az.showToast) Az.showToast("Convite recebido de " + (pkt.fromQra || pkt.fromUserNumber), 2600);
          renderView();
        }
      }
      return true;
    }
    if (pkt.subKind === "friend_accept") {
      const myNum = getOrCreateUserNumber();
      if ((pkt.toUserNumber && String(pkt.toUserNumber) === myNum) || (pkt.toUid && pkt.toUid === myUid)) {
        const num = String(pkt.fromUserNumber || "");
        if (num && !(state.friends || []).some(function (f) { return String(f.userNumber) === num; })) {
          state.friends.unshift({
            userNumber: num,
            uid: String(pkt.fromUid || ("num_" + num)),
            qra: String(pkt.fromQra || ("USER " + num)),
            role: String(pkt.fromRole || ""),
            vtr: String(pkt.fromVtr || ""),
            addedAt: Date.now()
          });
        }
        state.sentInvites = (state.sentInvites || []).filter(function (s) { return String(s.toUserNumber) !== num; });
        persistState();
        const Az = getAz(); if (Az && Az.showToast) Az.showToast("Convite aceito por " + (pkt.fromQra || num), 2600);
        renderView();
      }
      return true;
    }
    if (pkt.subKind === "room_invite_friend" && pkt.roomCode) {
      const myNum = getOrCreateUserNumber();
      if ((pkt.toUserNumber && String(pkt.toUserNumber) === myNum) || (pkt.toUid && pkt.toUid === myUid)) {
        ui.activeInvite = { roomCode: String(pkt.roomCode), tempCode: String(pkt.roomCode), fromQra: String(pkt.fromQra || "AMIGO") };
        const Az = getAz(); if (Az && Az.showToast) Az.showToast("Convite para sala " + pkt.roomCode + " de " + (pkt.fromQra || "Amigo"), 3000);
        renderView();
      }
      return true;
    }
    if (pkt.subKind === "room_rename" && pkt.title) {
      const gConv = state.conversations["__GUARNICAO__"];
      if (gConv) {
        gConv.title = String(pkt.title).trim().slice(0, 32) || gConv.title;
        persistState();
        renderView();
      }
      return true;
    }
    if (pkt.subKind === "chat_msg" && pkt.msg) {
      const m = pkt.msg;
      const myNumNow = getOrCreateUserNumber();
      if (m.uid === myUid || (m.userNumber && String(m.userNumber) === myNumNow)) return false;
      const isDirectTargeted = Boolean(pkt.targetUid || pkt.targetUserNumber);
      if (isDirectTargeted) {
        const matchesMe = (pkt.targetUid && (pkt.targetUid === myUid || pkt.targetUid === ("num_" + myNumNow))) ||
          (pkt.targetUserNumber && String(pkt.targetUserNumber) === myNumNow);
        if (!matchesMe) return false;
      }
      const rxTransport = pkt._viaRadioAprsK1 ? "RADIO-P2" : "4G";
      let conv = null;
      if (isDirectTargeted) {
        conv = ensureDirectConversation(m.uid || ("num_" + m.userNumber), m.qra, m.funcRole, m.viaturaPrefixo);
      } else {
        const cid = String(pkt.conversaId || m.convId || "__GUARNICAO__");
        conv = state.conversations[cid] || ensureConversaEntity({
          id: cid,
          tipo: pkt.conversaTipo || mapConvKindToTipo("", cid),
          nome: pkt.conversaNome || (cid === "__COMUNICADOS__" ? "Comunicados do Batalhão" : "Sala da Guarnição")
        });
      }
      if ((conv.messages || []).some(function (x) { return x.id === m.id; })) return true;

      const storedMsg = Object.assign({}, m, { convId: conv.id, mine: false, transport: rxTransport, status: "delivered" });
      conv.messages.push(storedMsg);
      recordRelationalMessage(conv, storedMsg);

      const redeVisible = typeof document !== "undefined" && !document.hidden &&
        global.azimuteCurrentViewId === "rede" && ui.convScreen === "chat" && ui.activeConvId === conv.id;

      broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "rede_ack", msgId: storedMsg.id, targetUid: storedMsg.uid });

      if (redeVisible) {
        storedMsg._ackedReadByMe = true;
        broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "rede_read", targetUid: storedMsg.uid, msgIds: [storedMsg.id], readerUid: myUid, readerQra: myProfile.indicativo, readAt: Date.now() });
      } else {
        conv.unread = (conv.unread || 0) + 1;
        if (global.AzNotificationHub && typeof global.AzNotificationHub.notifyIncomingRoomEvent === "function") {
          global.AzNotificationHub.notifyIncomingRoomEvent({
            kind: storedMsg.priorityAlert === "REAGRUPAR" ? "alert" : (storedMsg.isPttClip ? "ptt" : "chat"),
            alertKind: storedMsg.priorityAlert || "",
            id: storedMsg.id,
            msgId: storedMsg.id,
            senderUid: storedMsg.uid,
            qra: storedMsg.qra || "INTEGRANTE",
            room: (tac && tac.roomCode) || "REDE",
            text: storedMsg.pinAttachment ? ("[MAPA] " + storedMsg.pinAttachment.label) : (storedMsg.isPttClip ? "Audio PTT curto recebido" : storedMsg.text),
            transport: rxTransport,
            silentSend: Boolean(storedMsg.silentSend),
            stealthMode: Boolean(tac && tac.stealthSilent),
            modalVisible: false,
            ts: storedMsg.ts
          });
        }
      }
      persistState();
      renderView();
      return true;
    }
    return false;
  }
  /* ---------- UI: Layout Vertical Maximizado, Recolhimento ao Rolar e 4 Sub-Visoes ---------- */
  function getFilteredConversationList() {
    const list = Object.values(state.conversations);
    const flt = ui.quickFilter;
    return list.filter(function (c) {
      if (!c) return false;
      if (flt === "fixados") return Boolean(c.pinnedConv || (c.pinnedMsgIds && c.pinnedMsgIds.length > 0));
      if (flt === "guarnicoes") return c.kind === "garrison";
      if (flt === "individuais") return c.kind === "direct" || c.kind === "saved";
      if (flt === "ptt") return (c.messages || []).some(function (m) { return Boolean(m.isPttClip); });
      return true;
    });
  }

  function getActiveOpColorUnified() {
    if (global.AzOperatorAccountIdentity && typeof global.AzOperatorAccountIdentity.getActiveOperatorColor === "function") {
      return global.AzOperatorAccountIdentity.getActiveOperatorColor();
    }
    try {
      if (typeof localStorage !== "undefined") {
        const c1 = localStorage.getItem("az_op_active_color") || localStorage.getItem("az_tac_marker_color_v1");
        if (c1 && /^#[0-9a-f]{6}$/i.test(c1.trim())) return c1.trim().toUpperCase();
      }
    } catch (_) {}
    const tac = getTac();
    if (myProfile && myProfile.markerColor) return String(myProfile.markerColor).toUpperCase();
    if (tac && tac.myColor) return String(tac.myColor).toUpperCase();
    return "#C5A869";
  }

  function normalizeCodinomeFuncaoRede(rawName, rawRole) {
    if (global.AzOperatorAccountIdentity && typeof global.AzOperatorAccountIdentity.formatCodinomeFuncao === "function") {
      return global.AzOperatorAccountIdentity.formatCodinomeFuncao(rawName, rawRole);
    }
    const clean = String(rawName || "").replace(/_/g, " - ").replace(/\s*-\s*/g, " - ").trim().toUpperCase();
    if (clean.indexOf(" - ") >= 0) return clean;
    const roleClean = String(rawRole || "").replace(/_/g, " ").trim().toUpperCase();
    return roleClean ? ((clean || "01") + " - " + roleClean) : (clean || "01 - MOT");
  }

  function getIndicativoColor(qra, isMine, senderColor) {
    if (senderColor && /^#[0-9a-f]{6}$/i.test(String(senderColor).trim())) return String(senderColor).trim().toUpperCase();
    if (isMine) return getActiveOpColorUnified();
    return "#C5A869";
  }

  function getRoomAvatarUrl(convId) {
    try {
      if (typeof localStorage === "undefined") return "";
      return localStorage.getItem("az_rede_room_avatar_" + String(convId || "__GUARNICAO__")) || "";
    } catch (_) { return ""; }
  }

  function setRoomAvatarUrl(convId, dataUrl) {
    try {
      if (typeof localStorage === "undefined") return;
      const k = "az_rede_room_avatar_" + String(convId || "__GUARNICAO__");
      if (dataUrl) localStorage.setItem(k, String(dataUrl));
      else localStorage.removeItem(k);
    } catch (_) {}
  }

  function resizeImageFileToDataUrl(file, size, cb) {
    if (!file || typeof FileReader === "undefined") return;
    const dim = Number(size) || 128;
    const rd = new FileReader();
    rd.onload = function () {
      const raw = String(rd.result || "");
      if (typeof Image === "undefined" || typeof document === "undefined") { cb(raw); return; }
      const img = new Image();
      img.onload = function () {
        try {
          const cv = document.createElement("canvas");
          cv.width = dim; cv.height = dim;
          const ctx = cv.getContext("2d");
          const s = Math.min(img.width || dim, img.height || dim);
          const sx = Math.max(0, ((img.width || dim) - s) / 2);
          const sy = Math.max(0, ((img.height || dim) - s) / 2);
          ctx.drawImage(img, sx, sy, s, s, 0, 0, dim, dim);
          cb(cv.toDataURL("image/jpeg", 0.82));
        } catch (_) { cb(raw); }
      };
      img.onerror = function () { cb(raw); };
      img.src = raw;
    };
    rd.readAsDataURL(file);
  }

  function renderBubbleAvatarHtml(msg, accentCol, tac) {
    const mate = (!msg.mine && tac && tac.teammates && msg.uid) ? tac.teammates[msg.uid] : null;
    const imgUrl = msg.emblemaDataUrl || (msg.mine ? myProfile.emblemaDataUrl : (mate && mate.emblemaDataUrl)) || "";
    if (imgUrl && /^data:image\/|^https?:\/\//i.test(imgUrl)) {
      return '<img src="' + escHtml(imgUrl) + '" alt="" style="width:28px;height:28px;border-radius:50%;object-fit:cover;border:1.5px solid ' + accentCol + ';background:#161616;display:block;flex-shrink:0;" />';
    }
    const initials = escHtml(String(msg.qra || "OP").replace(/[^A-Za-z0-9]/g, "").slice(0, 2).toUpperCase() || "OP");
    return '<div style="width:28px;height:28px;border-radius:50%;background:#161616;border:1.5px solid ' + accentCol + ';color:' + accentCol + ';display:flex;align-items:center;justify-content:center;font:900 12px system-ui,sans-serif;letter-spacing:.3px;flex-shrink:0;">' + initials + '</div>';
  }

  function renderConversasSubView(inpCss, btnCss) {
    const convs = getFilteredConversationList();
    const activeConv = state.conversations[ui.activeConvId] || state.conversations["__GUARNICAO__"];
    const msgsAll = Array.isArray(activeConv.messages) ? activeConv.messages : [];
    const msgs = msgsAll.filter(function (m) {
      if (!m) return false;
      if (ui.quickFilter === "ptt" && !m.isPttClip) return false;
      if (activeConv.kind === "garrison" && ui.activeTopic !== "geral") {
        return String(m.topic || "geral") === ui.activeTopic;
      }
      return true;
    });

    const pinnedMsgs = (activeConv.pinnedMsgIds || [])
      .map(function (pid) { return msgsAll.find(function (m) { return m.id === pid; }); })
      .filter(Boolean)
      .slice(0, MAX_PINNED_PER_CONV);

    const convChipsHtml = convs.map(function (c) {
      const on = c.id === activeConv.id;
      const badge = c.unread > 0 ? (' <span style="padding:0 5px;border-radius:99px;background:#C5A869;color:#0D0D0D;font-weight:900;">' + c.unread + '</span>') : '';
      return '<button type="button" data-rm-conv="' + escHtml(c.id) + '" style="flex-shrink:0;padding:5px 9px;border-radius:7px;border:1px solid ' + (on ? '#C5A869' : '#262626') + ';background:' + (on ? '#C5A869' : '#161616') + ';color:' + (on ? '#0D0D0D' : '#F5F5F5') + ';font:800 12px system-ui,sans-serif;cursor:pointer;">' +
        escHtml(c.title) + badge + '</button>';
    }).join("");

    const topicStripHtml = activeConv.kind === "garrison"
      ? ('<div style="display:flex;gap:4px;overflow-x:auto;padding:4px 0;">' +
          TOPICS.map(function (t) {
            const on = ui.activeTopic === t.id;
            return '<button type="button" data-rm-topic="' + t.id + '" style="flex-shrink:0;padding:3px 8px;border-radius:5px;border:1px solid ' + (on ? '#C5A869' : '#262626') + ';background:' + (on ? '#1F1B12' : '#0D0D0D') + ';color:' + (on ? '#C5A869' : '#9CA3AF') + ';font:800 12px monospace;cursor:pointer;"># ' + escHtml(t.label) + '</button>';
          }).join("") +
        '</div>')
      : '';

    const pinnedBarHtml = pinnedMsgs.length
      ? ('<div style="background:#161616;border-left:3px solid #C5A869;border-radius:6px;padding:4px 8px;margin-top:3px;display:flex;flex-direction:column;gap:2px;">' +
          pinnedMsgs.map(function (pm, idx) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:12px;">' +
              '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><strong style="color:#C5A869;">FIXADA ' + (idx + 1) + '/3 [' + escHtml(pm.qra) + ']:</strong> ' + escHtml(pm.text) + '</span>' +
              '<button type="button" data-rm-unpin="' + escHtml(pm.id) + '" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">X</button>' +
            '</div>';
          }).join("") +
        '</div>')
      : '';

    const tacRef = getTac();
    const isGroupChatView = isGroupConversation(activeConv);
    let lastDateLabel = "";
    const threadHtml = msgs.length ? msgs.map(function (m, idx) {
      const dateLabel = formatDateGroupLabel(m.ts);
      const showDateSep = dateLabel !== lastDateLabel;
      if (showDateSep) lastDateLabel = dateLabel;
      const dateSepHtml = showDateSep ? ('<div class="az-rede-date-sep">' + escHtml(dateLabel) + '</div>') : '';

      const prevM = idx > 0 ? msgs[idx - 1] : null;
      const sameAuthor = Boolean(!showDateSep && prevM && (
        (prevM.uid && m.uid && prevM.uid === m.uid) ||
        (prevM.qra && m.qra && prevM.qra === m.qra && Boolean(prevM.mine) === Boolean(m.mine))
      ));
      const liveMate = (!m.mine && tacRef && tacRef.teammates && m.uid) ? tacRef.teammates[m.uid] : null;
      const rawSenderName = m.mine
        ? (myProfile.indicativo || m.qra || "01 - MOT")
        : ((liveMate && liveMate.qra) || m.qra || "01 - MOT");
      const liveSenderRole = m.mine ? (myProfile.funcao || m.funcRole) : ((liveMate && (liveMate.funcRole || liveMate.crewRole)) || m.funcRole);
      const liveSenderName = normalizeCodinomeFuncaoRede(rawSenderName, liveSenderRole);
      const mateCol = (liveMate && (liveMate.colorHex || (getAz() && getAz().getColorHex && liveMate.colorId ? getAz().getColorHex(liveMate.colorId) : ""))) || "";
      const senderCol = getIndicativoColor(liveSenderName, Boolean(m.mine), m.senderColor || mateCol);
      const isPinned = (activeConv.pinnedMsgIds || []).includes(m.id);
      const menuOpen = ui.activeMsgMenuId === m.id;
      const avatarSlotHtml = !isGroupChatView
        ? ""
        : (sameAuthor
          ? '<div style="width:28px;flex-shrink:0;"></div>'
          : ('<button type="button" data-rm-member-card="' + escHtml(m.uid + '|' + liveSenderName + '|' + (liveSenderRole || '') + '|' + (m.viaturaPrefixo || '') + '|' + m.id + '|' + (m.mine ? '1' : '0')) + '" style="background:none;border:none;padding:0;cursor:pointer;flex-shrink:0;align-self:flex-end;">' + renderBubbleAvatarHtml(m, senderCol, tacRef) + '</button>'));

      const quoteHtml = m.replyTo
        ? ('<div style="padding:3px 6px;margin-bottom:4px;border-left:2px solid #C5A869;background:#0D0D0D;border-radius:4px;font-size:12px;color:#D1D5DB;"><strong>' + escHtml(m.replyTo.qra) + ':</strong> ' + escHtml(m.replyTo.excerpt) + '</div>')
        : '';
      const pollHtml = m.poll
        ? ('<div style="margin-top:5px;display:flex;flex-direction:column;gap:4px;">' +
            m.poll.options.map(function (op) {
              const cnt = (op.votes || []).length;
              return '<button type="button" data-rm-vote="' + escHtml(m.id + '|' + op.id) + '" style="display:flex;justify-content:space-between;padding:5px 8px;border-radius:5px;background:#0D0D0D;border:1px solid #C5A869;color:#F5F5F5;font:700 12px system-ui,sans-serif;cursor:pointer;">' +
                '<span>' + escHtml(op.label) + '</span><strong style="color:#C5A869;">' + cnt + ' voto(s)</strong></button>';
            }).join("") +
          '</div>')
        : '';
      const pinCardHtml = m.pinAttachment
        ? ('<button type="button" data-rm-jump-pin="' + escHtml(m.pinAttachment.lat + '|' + m.pinAttachment.lng + '|' + m.pinAttachment.kind + '|' + m.pinAttachment.label) + '" style="margin-top:5px;width:100%;padding:6px 8px;border-radius:6px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:flex;align-items:center;justify-content:space-between;font:800 12px monospace;cursor:pointer;">' +
            '<span>' + escHtml(m.pinAttachment.kind === "PONTO_FUTURO" ? "DESTINO" : "PIN MAPA") + ': ' + escHtml(m.pinAttachment.label) + '</span><span>VER MAPA</span>' +
          '</button>')
        : '';
      const ttlBadge = m.ttlMode && m.ttlMode !== "none"
        ? (' <span style="font:800 12px monospace;color:#C5A869;">[TTL ' + escHtml(m.ttlMode.toUpperCase()) + ']</span>')
        : '';
      const prioBadge = m.priorityAlert
        ? (' <span style="padding:1px 4px;border-radius:3px;background:#EF4444;color:#FFFFFF;font:900 12px monospace;">' + escHtml(m.priorityAlert) + '</span>')
        : (m.silentSend ? ' <span style="font:800 12px monospace;color:#9CA3AF;">[SILENCIOSO]</span>' : '');
      const readDetailOpen = ui.readDetailMsgId === m.id;
      const readInfoHtml = (readDetailOpen && Array.isArray(m.readBy) && m.readBy.length)
        ? ('<div style="margin-top:4px;padding:4px 6px;border-radius:4px;background:#0D0D0D;border:1px solid #C5A869;font:700 12px monospace;color:#C5A869;">Lido por: ' +
            m.readBy.map(function (r) { return escHtml(r.qra) + ' (' + formatTimeFull(r.at) + ')'; }).join(', ') +
          '</div>')
        : '';

      const compactMenuHtml = menuOpen
        ? ('<div id="azRedeMsgActionMenu" style="position:absolute;top:24px;' + (m.mine ? 'right:6px;' : 'left:6px;') + 'z-index:25;background:#0D0D0D;border:1px solid #C5A869;border-radius:7px;padding:3px;display:flex;flex-wrap:wrap;gap:3px;box-shadow:0 6px 16px rgba(0,0,0,0.8);">' +
            '<button type="button" data-rm-reply="' + escHtml(m.id) + '" style="background:#161616;border:1px solid #2A2A2A;border-radius:5px;color:#F5F5F5;font:800 12px monospace;padding:4px 7px;cursor:pointer;">CITAR</button>' +
            '<button type="button" data-rm-fwdmsg="' + escHtml(m.id) + '" style="background:#161616;border:1px solid #2A2A2A;border-radius:5px;color:#C5A869;font:800 12px monospace;padding:4px 7px;cursor:pointer;">ENCAMINHAR</button>' +
            '<button type="button" data-rm-pinmsg="' + escHtml(m.id) + '" style="background:#161616;border:1px solid #2A2A2A;border-radius:5px;color:' + (isPinned ? '#C5A869' : '#F5F5F5') + ';font:800 12px monospace;padding:4px 7px;cursor:pointer;">' + (isPinned ? 'DESAFIXAR' : 'FIXAR') + '</button>' +
            '<button type="button" data-rm-savemsg="' + escHtml(m.id) + '" style="background:#161616;border:1px solid #2A2A2A;border-radius:5px;color:#F5F5F5;font:800 12px monospace;padding:4px 7px;cursor:pointer;">SALVAR</button>' +
          '</div>')
        : '';

      const bubbleBg = m.mine ? "#1F1F1F" : "#161616";
      const bubbleBorder = m.mine ? "rgba(197,168,105,0.35)" : "rgba(255,255,255,0.08)";
      const bubbleRadius = m.mine
        ? (sameAuthor ? "16px 6px 6px 16px" : "16px 16px 4px 16px")
        : (sameAuthor ? "6px 16px 16px 6px" : "16px 16px 16px 4px");
      const showSenderRow = !sameAuthor;

      return dateSepHtml + '<div style="display:flex;flex-direction:' + (m.mine ? 'row-reverse' : 'row') + ';align-items:flex-end;gap:6px;width:100%;margin-top:' + (sameAuthor ? '2px' : '10px') + ';">' +
        avatarSlotHtml +
        '<article data-rm-msgid="' + escHtml(m.id) + '" style="position:relative;max-width:min(80%, 400px);min-width:92px;padding:9px 12px 7px;border-radius:' + bubbleRadius + ';background:' + bubbleBg + ';border:1px solid ' + bubbleBorder + ';user-select:none;">' +
          (showSenderRow ? (
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:3px;">' +
              '<button type="button" data-rm-member-card="' + escHtml(m.uid + '|' + liveSenderName + '|' + (liveSenderRole || '') + '|' + (m.viaturaPrefixo || '') + '|' + m.id + '|' + (m.mine ? '1' : '0')) + '" style="background:none;border:none;padding:0;display:inline-flex;align-items:center;gap:4px;color:' + senderCol + ';font:600 13px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;min-width:0;">' +
                renderRoleGeometrySvg(liveSenderRole, senderCol, 12) +
                '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(liveSenderName) + (m.viaturaPrefixo ? ' • ' + escHtml(m.viaturaPrefixo) : '') + '</span>' +
              '</button>' +
              '<div style="display:inline-flex;align-items:center;gap:4px;flex-shrink:0;">' +
                prioBadge + ttlBadge +
                '<button type="button" data-rm-msgmenu-btn="' + escHtml(m.id) + '" aria-label="Acoes da mensagem" style="background:none;border:none;color:#A8A8A8;font:700 14px/1 var(--az-font-sans,system-ui,sans-serif);padding:0 2px;cursor:pointer;">⋮</button>' +
              '</div>' +
            '</div>'
          ) : (
            (prioBadge || ttlBadge) ? ('<div style="display:flex;justify-content:flex-end;gap:4px;margin-bottom:2px;">' + prioBadge + ttlBadge + '</div>') : ''
          )) +
          compactMenuHtml +
          quoteHtml +
          (m.imageData ? ('<div style="margin-bottom:4px;"><img data-rm-view-img="' + escHtml(m.id) + '" src="' + escHtml(m.imageData) + '" alt="Imagem" style="max-width:100%;max-height:220px;border-radius:8px;border:1px solid rgba(197,168,105,0.45);display:block;object-fit:cover;cursor:zoom-in;" /></div>') : '') +
          (m.videoData ? ('<div style="margin-bottom:4px;"><video controls playsinline preload="metadata" src="' + escHtml(m.videoData) + '" style="max-width:100%;max-height:240px;border-radius:8px;border:1px solid rgba(197,168,105,0.45);display:block;background:#0D0D0D;"></video></div>') : '') +
          (m.text ? ('<div style="font-size:15px;line-height:1.45;color:#F2F2F2;word-break:break-word;white-space:pre-wrap;">' + escHtml(m.text) + '</div>') : '') +
          pollHtml + pinCardHtml + readInfoHtml +
          '<div style="display:flex;align-items:center;justify-content:flex-end;margin-top:4px;gap:4px;">' +
            (m.mine ? ('<button type="button" data-rm-delmsg="' + escHtml(m.id) + '" title="Apagar mensagem" aria-label="Apagar mensagem" style="background:none;border:none;padding:2px;color:#8A8A8A;cursor:pointer;display:inline-flex;align-items:center;"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg></button>') : '') +
            renderTransportBadgeHtml(m.transport) +
            '<button type="button" data-rm-readdetail="' + escHtml(m.id) + '" style="background:none;border:none;padding:0;display:inline-flex;align-items:center;gap:3px;color:#8A8A8A;font:500 12px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">' +
              '<span>' + formatTimeShort(m.ts) + '</span>' +
              (m.mine ? renderReceiptTicksSvg(m.status) : '') +
            '</button>' +
          '</div>' +
        '</article>' +
      '</div>';
    }).join("") : '<div style="margin:auto;padding:16px 14px;text-align:center;color:#8E8E93;font-size:12.5px;">Nenhuma mensagem neste canal ainda.</div>';
    const replyBarHtml = ui.replyDraft
      ? ('<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;background:#0D0D0D;border-left:3px solid #C5A869;border-radius:5px;font-size:12px;">' +
          '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><strong style="color:#C5A869;">Respondendo a ' + escHtml(ui.replyDraft.qra) + ':</strong> ' + escHtml(ui.replyDraft.excerpt) + '</span>' +
          '<button type="button" id="azRedeCancelReplyBtn" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">X</button>' +
        '</div>')
      : '';

    const collapseStyle = ui.barsCollapsed
      ? "max-height:0;opacity:0;overflow:hidden;padding:0;margin:0;transition:all .16s ease;"
      : "max-height:160px;opacity:1;overflow:hidden;padding:5px 8px;transition:all .16s ease;";

    const attachItem = function (id, lbl, svgInner) {
      return '<button type="button" data-rm-attach="' + id + '" style="background:none;border:none;padding:2px;display:flex;flex-direction:column;align-items:center;gap:5px;cursor:pointer;">' +
        '<span style="width:54px;height:38px;border-radius:19px;background:#161616;border:1px solid rgba(197,168,105,0.4);display:inline-flex;align-items:center;justify-content:center;color:#C5A869;">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' + svgInner + '</svg>' +
        '</span>' +
        '<span style="font:600 12px/1.1 system-ui,sans-serif;color:#D1D5DB;">' + lbl + '</span>' +
      '</button>';
    };
    const plusMenuHtml = ui.plusMenuOpen
      ? ('<div id="azRedePlusActionsTray" style="flex-shrink:0;background:#0D0D0D;border-top:1px solid rgba(197,168,105,0.25);padding:12px 10px;display:grid;grid-template-columns:repeat(4,1fr);gap:10px 6px;transition:all 0.18s ease;">' +
          attachItem("galeria", "Galeria", '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>') +
          attachItem("camera", "C\u00E2mera", '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>') +
          attachItem("localizacao", "Localiza\u00E7\u00E3o", '<path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>') +
          attachItem("contato", "Contato", '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>') +
          attachItem("documento", "Documento", '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/>') +
          attachItem("enquete", "Enquete", '<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>') +
          attachItem("evento", "Evento", '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>') +
          attachItem("rota_ponto", "Destino", '<circle cx="12" cy="12" r="3"/><path d="M3 12h6"/><path d="M15 12h6"/><path d="M12 3v6"/><path d="M12 15v6"/>') +
        '</div>')
      : '';

    ui._convDrawerHtml =
      '<div style="display:flex;flex-direction:column;gap:6px;">' +
        '<div style="font:900 12px monospace;color:#9CA3AF;letter-spacing:.4px;">CONVERSAS / CANAIS</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:5px;">' + convChipsHtml + '</div>' +
        (topicStripHtml ? ('<div style="font:900 12px monospace;color:#9CA3AF;letter-spacing:.4px;margin-top:2px;">TOPICOS</div>' + topicStripHtml) : '') +
      '</div>';

    const roomAvatarUrl = getRoomAvatarUrl(activeConv.id);
    const roomAvatarInner = (roomAvatarUrl && /^data:image\/|^https?:\/\//i.test(roomAvatarUrl))
      ? ('<img src="' + escHtml(roomAvatarUrl) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" />')
      : renderRoleGeometrySvg("VIATURA", "#C5A869", 14);
    const isGroupConv = isGroupConversation(activeConv);
    const activeTipo = isGroupConv ? "grupo" : (activeConv.tipo === "comunicado" ? "comunicado" : "individual");
    const tipoBadgeLabel = activeTipo === "individual" ? "PRIVADO" : (activeTipo === "comunicado" ? "COMUNICADO" : "GRUPO");
    const convParts = getParticipantesByConversa(activeConv.id);
    const convAnexos = getAnexosByConversa(activeConv.id);
    const grpInv = isGroupConv ? ensureGroupInviteState(activeConv, false) : null;
    const friendsListForGroup = isGroupConv && Array.isArray(state.friends) ? state.friends : [];
    const addFriendsPickerHtml = (isGroupConv && ui.groupAddFriendOpen)
      ? ('<div class="az-grupo-friends-list">' +
          (friendsListForGroup.length
            ? friendsListForGroup.map(function (fr) {
                const fUid = fr.uid || ("num_" + fr.userNumber);
                return '<label class="az-grupo-friend-row">' +
                  '<input type="checkbox" data-rm-group-friend-uid="' + escHtml(fUid) + '" data-rm-group-friend-name="' + escHtml(fr.qra || fUid) + '" data-rm-group-friend-num="' + escHtml(fr.userNumber || "") + '" />' +
                  '<span style="flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(fr.qra || ("USER " + fr.userNumber)) + '</span>' +
                  '<span style="font:700 12px monospace;color:#9CA3AF;">' + escHtml(fr.uid || ("#" + fr.userNumber)) + '</span>' +
                '</label>';
              }).join("")
            : '<div style="font:600 12px system-ui,sans-serif;color:#8E8E93;text-align:center;padding:6px;">Nenhum amigo salvo na Rede.</div>') +
          (friendsListForGroup.length
            ? '<button type="button" id="azRedeGroupAddSelectedBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;padding:6px 10px;margin-top:2px;">Adicionar selecionados</button>'
            : '') +
        '</div>')
      : '';
    const groupInviteSectionHtml = (isGroupConv && grpInv)
      ? ('<div class="az-grupo-convite-box">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
            '<span style="font:900 12px monospace;color:#C5A869;">MEMBROS E CONVITE</span>' +
            '<button type="button" id="azRedeGroupAddFriendToggleBtn" style="' + btnCss + 'padding:4px 8px;font-size:12px;background:#161616;">Adicionar amigo ao grupo</button>' +
          '</div>' +
          addFriendsPickerHtml +
          '<div class="az-grupo-qr-center">' +
            '<div class="az-meu-codigo-qr-wrap">' + buildLocalQrSvg(grpInv.uri, 132) + '</div>' +
            '<div style="font:800 12px monospace;color:#C5A869;letter-spacing:.5px;">' + escHtml(grpInv.roomId) + ' • k=' + escHtml(grpInv.token) + '</div>' +
          '</div>' +
          '<div class="az-meu-codigo-actions">' +
            '<button type="button" id="azRedeGroupCopyLinkBtn" class="az-meu-codigo-btn az-meu-codigo-btn--primary">Copiar link</button>' +
            '<button type="button" id="azRedeGroupShareLinkBtn" class="az-meu-codigo-btn az-meu-codigo-btn--secondary">Compartilhar</button>' +
          '</div>' +
          '<button type="button" id="azRedeGroupRenewTokenBtn" class="az-grupo-renew-btn">Renovar c\u00F3digo</button>' +
        '</div>')
      : '';
    const convInfoDrawerHtml = ui.convInfoOpen
      ? ('<div style="background:#0D0D0D;border:1px solid #2A2A2A;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:6px;max-height:340px;overflow-y:auto;">' +
          '<div style="font:900 12px monospace;color:#C5A869;">PARTICIPANTES (' + convParts.length + ')</div>' +
          '<div style="display:flex;flex-wrap:wrap;gap:4px;">' +
            (convParts.length ? convParts.map(function (p) {
              return '<span style="padding:2px 7px;border-radius:99px;background:#161616;border:1px solid #333;font:700 12px monospace;color:#E5DEC9;">' + escHtml(p.usuario.nome) + '</span>';
            }).join("") : '<span style="font-size:12px;color:#8E8E93;">Apenas você</span>') +
          '</div>' +
          '<div style="font:900 12px monospace;color:#C5A869;margin-top:2px;">ARQUIVOS E ANEXOS (' + convAnexos.length + ')</div>' +
          (convAnexos.length ? ('<div style="display:flex;gap:5px;overflow-x:auto;">' + convAnexos.slice(-8).map(function (a) {
            if (a.formato === "image/jpeg") return '<img src="' + escHtml(a.arquivo) + '" alt="" style="width:42px;height:42px;object-fit:cover;border-radius:6px;border:1px solid #C5A869;flex-shrink:0;" />';
            return '<span style="padding:4px 7px;border-radius:6px;background:#161616;border:1px solid #333;font:700 12px monospace;color:#D1D5DB;white-space:nowrap;">' + escHtml(a.nome || "Anexo") + '</span>';
          }).join("") + '</div>') : '<span style="font-size:12px;color:#8E8E93;">Nenhum arquivo enviado nesta conversa.</span>') +
          groupInviteSectionHtml +
          '<div style="display:flex;gap:8px;margin-top:4px;">' +
            '<button type="button" id="azRedeConvClearBtn" class="az-btn-secondary" style="flex:1;padding:7px 10px;font-size:12px;color:#EF4444;">Limpar mensagens</button>' +
            '<button type="button" id="azRedeConvArchiveBtn" class="az-btn-secondary" style="flex:1;padding:7px 10px;font-size:12px;">' + (activeConv.archived ? 'Desarquivar' : 'Arquivar') + '</button>' +
          '</div>' +
        '</div>')
      : '';
    const roomTitleHeaderHtml = isGroupConv
      ? ('<button type="button" id="azRedeRoomRenameBtn" title="Renomear grupo" style="background:none;border:none;padding:0;display:inline-flex;flex-direction:column;align-items:flex-start;min-width:0;cursor:pointer;color:#F5F5F5;">' +
          '<span style="display:inline-flex;align-items:center;gap:5px;max-width:100%;"><span style="font:800 12px system-ui,sans-serif;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(activeConv.title || "GRUPO") + '</span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg></span>' +
          '<span style="font:700 12px monospace;color:#C5A869;">' + tipoBadgeLabel + ' • ' + convParts.length + ' part.</span>' +
        '</button>')
      : ('<div style="display:inline-flex;flex-direction:column;align-items:flex-start;min-width:0;color:#F5F5F5;">' +
          '<span style="font:800 12px system-ui,sans-serif;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">' + escHtml(activeConv.title || "Conversa") + '</span>' +
          '<span style="font:700 12px monospace;color:#C5A869;">' + tipoBadgeLabel + '</span>' +
        '</div>');
    const mapCallState = isGroupConv ? ensureMapCallState(activeConv) : null;
    const isMapCallActiveHere = Boolean(isGroupConv && ui.activeMapCallConvId === activeConv.id);
    const selTeamId = (ui.mapCallTeamId && mapCallState && mapCallState.teams.some(function (t) { return t.id === ui.mapCallTeamId; }))
      ? ui.mapCallTeamId
      : (mapCallState && mapCallState.teams[0] ? mapCallState.teams[0].id : "eq1");
    const selTeamObj = (mapCallState && mapCallState.teams.find(function (t) { return t.id === selTeamId; })) || { id: "eq1", name: "Equipe 1", hex: "#3B82F6" };
    const selRoleId = ui.mapCallRoleId || resolveRoleMeta(myProfile.funcao).id;
    const mapCallDrawerHtml = (isGroupConv && ui.mapCallOpen && mapCallState)
      ? ('<div style="background:#0D0D0D;border:1px solid rgba(255,255,255,0.08);border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:12px;max-height:380px;overflow-y:auto;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<div>' +
              '<div style="font:600 15px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Chamada no Mapa</div>' +
              '<div style="font:400 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">' + (isMapCallActiveHere ? 'Ativa neste grupo (1 grupo por vez)' : 'Escolha equipe e fun\u00E7\u00E3o para entrar no mapa') + '</div>' +
            '</div>' +
            '<button type="button" id="azRedeMapCallEditToggleBtn" class="az-btn-secondary" style="min-height:38px;padding:6px 10px;font-size:12px;">' + (ui.mapCallEditOpen ? 'Pronto' : 'Equipes') + '</button>' +
          '</div>' +
          (ui.mapCallEditOpen ? (
            '<div style="background:#161616;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;">' +
              mapCallState.teams.map(function (tm, idx) {
                return '<div style="display:flex;align-items:center;gap:8px;">' +
                  '<span style="width:14px;height:14px;border-radius:50%;background:' + escHtml(tm.hex) + ';border:1.5px solid ' + escHtml(tm.stroke || 'rgba(255,255,255,0.2)') + ';flex-shrink:0;"></span>' +
                  '<input type="text" data-rm-mc-tname="' + escHtml(tm.id) + '" value="' + escHtml(tm.name) + '" maxlength="20" style="flex:1;min-width:0;min-height:38px;padding:6px 10px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:500 13px var(--az-font-sans,system-ui,sans-serif);" />' +
                  '<select data-rm-mc-tcolor="' + escHtml(tm.id) + '" style="min-height:38px;padding:6px 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:500 12px var(--az-font-sans,system-ui,sans-serif);">' +
                    MAP_CALL_TEAM_COLORS.map(function (c) {
                      return '<option value="' + c.id + '"' + (tm.colorId === c.id ? ' selected' : '') + '>' + c.label + '</option>';
                    }).join("") +
                  '</select>' +
                '</div>';
              }).join("") +
              '<button type="button" id="azRedeMapCallAddTeamBtn" class="az-btn-secondary" style="min-height:38px;font-size:13px;">+ Adicionar equipe</button>' +
            '</div>'
          ) : '') +
          '<div>' +
            '<div style="font:600 13px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;margin-bottom:6px;">1. Sua equipe</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
              mapCallState.teams.map(function (tm) {
                const on = tm.id === selTeamObj.id;
                const borderCol = on ? '#C5A869' : (tm.stroke || 'rgba(255,255,255,0.12)');
                return '<button type="button" data-rm-mc-team="' + escHtml(tm.id) + '" style="min-height:42px;padding:8px 12px;border-radius:10px;border:2px solid ' + borderCol + ';background:' + (on ? '#1F1F1F' : '#161616') + ';color:#F2F2F2;font:600 13px var(--az-font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;gap:8px;cursor:pointer;">' +
                  '<span style="width:12px;height:12px;border-radius:50%;background:' + escHtml(tm.hex) + ';border:1.5px solid ' + escHtml(tm.stroke || 'rgba(255,255,255,0.25)') + ';flex-shrink:0;"></span>' +
                  '<span>' + escHtml(tm.name) + '</span>' +
                '</button>';
              }).join("") +
            '</div>' +
          '</div>' +
          '<div>' +
            '<div style="font:600 13px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;margin-bottom:6px;">2. Sua fun\u00E7\u00E3o (formato no mapa)</div>' +
            '<div style="display:flex;flex-wrap:wrap;gap:8px;">' +
              FUNCTION_ROLES.map(function (fr) {
                const on = fr.id === selRoleId;
                return '<button type="button" data-rm-mc-role="' + escHtml(fr.id) + '" style="min-height:42px;padding:8px 12px;border-radius:10px;border:1.5px solid ' + (on ? '#C5A869' : 'rgba(255,255,255,0.12)') + ';background:' + (on ? '#1F1F1F' : '#161616') + ';color:' + (on ? '#F2F2F2' : '#A8A8A8') + ';font:600 13px var(--az-font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;gap:6px;cursor:pointer;">' +
                  renderRoleGeometrySvg(fr.id, selTeamObj.stroke || selTeamObj.hex, 14) +
                  '<span>' + escHtml(fr.label) + '</span>' +
                '</button>';
              }).join("") +
            '</div>' +
          '</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" id="azRedeMapCallJoinBtn" class="az-btn-primary" style="flex:1;">' + (isMapCallActiveHere ? 'Atualizar e ir para o Mapa' : 'Entrar no Mapa') + '</button>' +
            (isMapCallActiveHere ? '<button type="button" id="azRedeMapCallLeaveBtn" class="az-btn-secondary" style="flex-shrink:0;color:#C95B5B;">Sair</button>' : '') +
          '</div>' +
        '</div>')
      : '';
    const roomHeaderHtml =
      '<div id="azRedeRoomHeaderBar" style="flex-shrink:0;display:flex;flex-direction:column;gap:5px;padding:6px 10px;background:#161616;border-bottom:1px solid rgba(255,255,255,0.08);">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;">' +
          '<div style="display:flex;align-items:center;gap:6px;min-width:0;flex:1;">' +
            '<button type="button" id="azRedeBackToInboxBtn" aria-label="Voltar para Caixa de Entrada" title="Voltar para Mensagens" style="width:36px;height:36px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#C5A869;font:700 16px/1 sans-serif;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;">←</button>' +
            '<button type="button" id="azRedeRoomAvatarBtn" title="Foto da sala" aria-label="Foto da sala" style="width:36px;height:36px;border-radius:50%;border:1.5px solid #C5A869;background:#0D0D0D;padding:0;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;">' + roomAvatarInner + '</button>' +
            roomTitleHeaderHtml +
          '</div>' +
          (activeTipo === "individual" ? '<button type="button" id="azRedeAttendAphBtn" style="' + btnCss + 'padding:6px 10px;font-size:12px;border-color:#B71C1C;background:#2A1111;color:#FCA5A5;flex-shrink:0;">APH</button>' : '') +
          (isGroupConv ? ('<button type="button" id="azRedeGroupMapCallBtn" style="' + btnCss + 'padding:6px 10px;font-size:12px;flex-shrink:0;' + (isMapCallActiveHere ? 'background:#C5A869;color:#0D0D0D;border-color:#C5A869;' : 'border-color:rgba(197,168,105,0.45);color:#C5A869;') + '">' + (isMapCallActiveHere ? 'No Mapa' : 'Mapa') + '</button>') : '') +
          (isGroupConv ? '<button type="button" id="azRedeGroupQrQuickBtn" title="QR do grupo" aria-label="QR do grupo" style="width:36px;height:36px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;cursor:pointer;"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M20 14v7h-7"/></svg></button>' : '') +
          '<button type="button" id="azRedeConvInfoToggleBtn" style="' + btnCss + 'padding:6px 10px;font-size:12px;flex-shrink:0;">INFO (' + convAnexos.length + ')</button>' +
          '<input type="file" id="azRedeRoomPhotoInp" accept="image/*" style="display:none;" />' +
        '</div>' +
        convInfoDrawerHtml +
        mapCallDrawerHtml +
        '<div id="azRedeRoomPhotoMenu" style="display:none;gap:6px;align-items:center;padding:4px 0;">' +
          '<button type="button" id="azRedeViewRoomPhotoBtn" style="' + btnCss + 'padding:4px 9px;">Ver foto da sala</button>' +
          '<button type="button" id="azRedeEditRoomPhotoBtn" style="' + btnCss + 'padding:4px 9px;background:#C5A869;color:#0D0D0D;">Alterar foto da sala</button>' +
        '</div>' +
        (isGroupConv ? (
          '<div id="azRedeRoomRenameBox" style="display:none;gap:6px;align-items:center;padding:2px 0;">' +
            '<input id="azRedeRoomRenameInp" type="text" value="' + escHtml(activeConv.title || "") + '" maxlength="32" placeholder="Novo nome do grupo..." style="' + inpCss + 'flex:1;min-width:0;padding:5px 8px;" />' +
            '<button type="button" id="azRedeRoomRenameSaveBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;flex-shrink:0;">Renomear Grupo</button>' +
          '</div>'
        ) : '') +
      '</div>';

    const myRosterEntry = (isGroupConv && mapCallState && mapCallState.roster) ? mapCallState.roster[myProfile.uid] : null;
    const mySubTeam = myRosterEntry
      ? (mapCallState.teams.find(function (t) { return t.id === myRosterEntry.teamId; }) || { id: myRosterEntry.teamId, name: myRosterEntry.teamName || "Minha Equipe", hex: myRosterEntry.hex || "#C5A869" })
      : null;
    const subGroupBarHtml = (isGroupConv && mySubTeam)
      ? ('<div style="flex-shrink:0;display:flex;align-items:center;gap:8px;padding:6px 10px;background:#0D0D0D;border-bottom:1px solid rgba(255,255,255,0.08);overflow-x:auto;">' +
          '<button type="button" data-rm-topic="geral" style="min-height:34px;padding:4px 12px;border-radius:99px;border:1px solid ' + (ui.activeTopic === "geral" ? '#C5A869' : 'rgba(255,255,255,0.12)') + ';background:' + (ui.activeTopic === "geral" ? '#1F1F1F' : '#161616') + ';color:' + (ui.activeTopic === "geral" ? '#F2F2F2' : '#A8A8A8') + ';font:600 12px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">Geral</button>' +
          '<button type="button" data-rm-topic="team_' + escHtml(mySubTeam.id) + '" style="min-height:34px;padding:4px 12px;border-radius:99px;border:1px solid ' + (ui.activeTopic === ("team_" + mySubTeam.id) ? '#C5A869' : 'rgba(255,255,255,0.12)') + ';background:' + (ui.activeTopic === ("team_" + mySubTeam.id) ? '#1F1F1F' : '#161616') + ';color:' + (ui.activeTopic === ("team_" + mySubTeam.id) ? '#F2F2F2' : '#A8A8A8') + ';font:600 12px var(--az-font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;gap:6px;cursor:pointer;">' +
            '<span style="width:10px;height:10px;border-radius:50%;background:' + escHtml(mySubTeam.hex) + ';border:1px solid rgba(255,255,255,0.35);"></span>' +
            '<span>Subgrupo: ' + escHtml(mySubTeam.name) + '</span>' +
          '</button>' +
        '</div>')
      : '';

    return roomHeaderHtml +
      subGroupBarHtml +
      (pinnedBarHtml ? ('<div style="flex-shrink:0;padding:4px 8px;background:#0D0D0D;border-bottom:1px solid #1C1C1C;">' + pinnedBarHtml + '</div>') : '') +
      '<div id="azRedeMessagesWrap">' +
        '<div id="azRedeMessagesScroller">' +
          threadHtml +
        '</div>' +
        '<button type="button" id="azRedeScrollBottomBtn" aria-label="Ir para ultima mensagem" title="Descer para ultima mensagem">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' +
        '</button>' +
      '</div>' +
      (replyBarHtml ? ('<div style="flex-shrink:0;padding:4px 8px;background:#121212;border-top:1px solid #222;">' + replyBarHtml + '</div>') : '') +
      plusMenuHtml +
      '<input type="file" id="azRedeAttachGalleryInp" accept="image/*,video/*" style="display:none;" />' +
      '<input type="file" id="azRedeAttachCameraInp" accept="image/*" capture="environment" style="display:none;" />' +
      '<input type="file" id="azRedeAttachDocInp" accept="*/*" style="display:none;" />' +
      '<footer id="azRedeComposerFooter">' +
        '<div id="azRedeComposerPill">' +
          '<textarea id="azRedeComposerInput" rows="1" maxlength="900" autocorrect="on" spellcheck="true" autocapitalize="sentences" autocomplete="on" placeholder="Mensagem">' + escHtml(ui.composerDraft || '') + '</textarea>' +
          '<button type="button" id="azRedePlusMenuBtn" aria-label="Anexar" title="Anexar" style="flex-shrink:0;width:30px;height:30px;padding:0;border:none;background:transparent;color:' + (ui.plusMenuOpen ? '#FFFFFF' : '#C5A869') + ';display:inline-flex;align-items:center;justify-content:center;cursor:pointer;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"/></svg></button>' +
          '<button type="button" id="azRedeCamQuickBtn" aria-label="C\u00E2mera" title="C\u00E2mera" style="flex-shrink:0;width:30px;height:30px;padding:0;border:none;background:transparent;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg></button>' +
        '</div>' +
        '<button type="button" id="azRedeActionBtn" aria-label="' + ((ui.composerDraft || '').trim() ? 'Enviar' : 'Segure para falar') + '" title="' + ((ui.composerDraft || '').trim() ? 'Enviar' : 'Segure para falar') + '" style="flex-shrink:0;width:44px;height:44px;padding:0;border-radius:50%;border:none;background:' + (ui.pttRecording ? '#EF4444' : '#C5A869') + ';color:' + (ui.pttRecording ? '#FFFFFF' : '#0D0D0D') + ';display:inline-flex;align-items:center;justify-content:center;cursor:pointer;user-select:none;touch-action:none;">' +
          ((ui.composerDraft || '').trim()
            ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>'
            : '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>') +
        '</button>' +
      '</footer>';
  }
  function renderMuralSubView(inpCss, btnCss) {
    return '<div style="flex:1;min-height:0;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;background:#0D0D0D;">' +
      '<div style="background:#161616;border:1px solid #262626;border-radius:8px;padding:9px;">' +
        '<div style="font:900 12px monospace;color:#C5A869;margin-bottom:6px;">MURAL DA GUARNICAO</div>' +
        '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
          '<input id="azRedeMuralInp" type="text" placeholder="Registrar aviso no mural da guarnicao..." autocorrect="on" spellcheck="true" style="' + inpCss + 'flex:1;min-width:0;box-sizing:border-box;" />' +
          '<button type="button" id="azRedeMuralPostBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;flex-shrink:0;">PUBLICAR</button>' +
        '</div>' +
        (state.mural.length ? state.mural.slice(-15).reverse().map(function (b) {
          return '<div style="padding:6px 8px;border-radius:6px;background:#0D0D0D;border:1px solid #262626;margin-bottom:4px;font-size:12px;">' +
            '<div style="font:800 12px monospace;color:#C5A869;">' + escHtml(b.qra) + ' • ' + formatTimeShort(b.ts) + '</div>' +
            '<div style="color:#F5F5F5;margin-top:2px;">' + escHtml(b.text) + '</div>' +
          '</div>';
        }).join("") : '<div style="font-size:12px;color:#8E8E93;">Nenhum registro publicado no mural.</div>') +
      '</div>' +
    '</div>';
  }

  const REDE_PDFS_INDEX_KEY = "az_rede_pdfs_index_v1";
  let _redePdfsCache = null;

  function loadRedePdfsSync() {
    if (Array.isArray(_redePdfsCache)) return _redePdfsCache;
    try {
      const raw = JSON.parse(localStorage.getItem(REDE_PDFS_INDEX_KEY) || "[]");
      _redePdfsCache = Array.isArray(raw) ? raw : [];
    } catch (_) {
      _redePdfsCache = [];
    }
    if (global.AzIdb && typeof global.AzIdb.get === "function") {
      global.AzIdb.get("packages", REDE_PDFS_INDEX_KEY).then(function (rec) {
        if (rec && Array.isArray(rec.items) && rec.items.length >= _redePdfsCache.length) {
          _redePdfsCache = rec.items;
          if (ui.subView === "info" || ui.subView === "informes") renderView();
        }
      }).catch(function () {});
    }
    return _redePdfsCache;
  }

  function saveRedePdfs(list) {
    _redePdfsCache = Array.isArray(list) ? list : [];
    try { localStorage.setItem(REDE_PDFS_INDEX_KEY, JSON.stringify(_redePdfsCache)); } catch (_) {}
    if (global.AzIdb && typeof global.AzIdb.put === "function") {
      try { global.AzIdb.put("packages", { id: REDE_PDFS_INDEX_KEY, items: _redePdfsCache, updatedAt: Date.now() }); } catch (_) {}
    }
  }

  function renderInformesSubView(inpCss, btnCss) {
    const pkgs = (global.AzDeslocamento && typeof global.AzDeslocamento.listTerrainPackages === "function")
      ? global.AzDeslocamento.listTerrainPackages() : [];
    const allPdfs = loadRedePdfsSync();
    const pdfs = allPdfs.filter(function (doc) {
      return ui.pdfCatFilter === "Todos" || doc.category === ui.pdfCatFilter;
    });
    const cats = ["Todos", "Alvos / Pilas", "BNMP", "Geral"];
    const uploadCats = ["Alvos / Pilas", "BNMP", "Geral"];
    const activeUploadCat = ui.pdfUploadCat || "Alvos / Pilas";

    return '<div style="flex:1;min-height:0;overflow-y:auto;padding:12px 14px;display:flex;flex-direction:column;gap:14px;background:#0D0D0D;">' +
      '<div style="background:#161616;border-radius:12px;padding:12px;display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<div style="font:700 13px system-ui,sans-serif;color:#F5F5F5;">Enviar documento PDF</div>' +
          '<button type="button" id="azRedeDownloadOfflinePkgBtn" class="az-btn-secondary az-btn-secondary--gold" style="padding:6px 10px;font-size:12px;">Baixar offline</button>' +
        '</div>' +
        '<input id="azRedePdfTitleInp" type="text" placeholder="T\u00EDtulo do documento" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid #2A2A2E;background:#0D0D0D;color:#F5F5F5;font:500 13px system-ui,sans-serif;outline:none;" />' +
        '<div class="az-rede-chip-group">' +
          uploadCats.map(function (uc) {
            const on = activeUploadCat === uc;
            return '<button type="button" data-rm-pdf-upload-cat="' + escHtml(uc) + '" class="az-rede-chip' + (on ? ' is-active' : '') + '">' + escHtml(uc) + '</button>';
          }).join("") +
        '</div>' +
        '<input id="azRedePdfFileInp" type="file" accept="application/pdf" style="display:none;" />' +
        '<button type="button" id="azRedePdfUploadBtn" class="az-btn-primary" style="width:100%;">Selecionar e enviar PDF</button>' +
      '</div>' +

      '<div class="az-rede-chip-group">' +
        cats.map(function (c) {
          const on = ui.pdfCatFilter === c;
          return '<button type="button" data-rm-pdf-cat="' + escHtml(c) + '" class="az-rede-chip' + (on ? ' is-active' : '') + '">' + escHtml(c) + '</button>';
        }).join("") +
      '</div>' +

      (pdfs.length ? ('<div style="display:flex;flex-direction:column;">' + pdfs.map(function (doc) {
        return '<div style="padding:12px 2px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;justify-content:space-between;align-items:center;gap:10px;">' +
          '<div style="min-width:0;flex:1;">' +
            '<div style="font:600 12px system-ui,sans-serif;color:#C5A869;">' + escHtml(doc.category || "Geral") + ' \u2022 ' + (doc.sizeKb || 0) + ' KB</div>' +
            '<div style="font:600 13.5px system-ui,sans-serif;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(doc.title || doc.fileName || "Documento.pdf") + '</div>' +
          '</div>' +
          '<div style="display:flex;gap:6px;flex-shrink:0;">' +
            '<button type="button" data-rm-pdf-view="' + escHtml(doc.id) + '" class="az-btn-secondary" style="padding:6px 10px;font-size:12px;">Abrir</button>' +
            '<button type="button" data-rm-pdf-dl="' + escHtml(doc.id) + '" class="az-btn-primary" style="padding:6px 10px;font-size:12px;">Baixar</button>' +
          '</div>' +
        '</div>';
      }).join("") + '</div>') : '<div style="padding:20px 12px;text-align:center;color:#8E8E93;font:500 13px system-ui,sans-serif;">Nenhum PDF salvo nesta categoria.</div>') +

      (pkgs.length ? ('<div style="margin-top:4px;font:700 12px system-ui,sans-serif;color:#9CA3AF;">Pacotes salvos offline</div>' + pkgs.map(function (p) {
        return '<div style="padding:10px 2px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div><div style="font:600 13px system-ui,sans-serif;color:#F5F5F5;">' + escHtml(p.name) + '</div>' +
          '<div style="font:500 12px system-ui,sans-serif;color:#C5A869;">Raio ' + p.radiusM + 'm \u2022 ' + (p.tileCount || 0) + ' quadrantes</div></div>' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" data-rm-pkg-map="' + p.centerLat + '|' + p.centerLng + '" class="az-btn-secondary" style="padding:6px 10px;font-size:12px;">Mapa</button>' +
            '<button type="button" data-rm-pkg-send="' + escHtml(p.id) + '" class="az-btn-primary" style="padding:6px 10px;font-size:12px;">Enviar</button>' +
          '</div></div>';
      }).join("")) : '') +
    '</div>';
  }

  function renderInfoSubView(inpCss, btnCss) {
    const curTab = "informes";
    return '<div style="flex:1;min-height:0;display:flex;flex-direction:column;">' +
      renderInformesSubView(inpCss, btnCss) +
    '</div>';
  }

  const MAP_CALL_TEAM_COLORS = [
    { id: "azul", label: "Azul", hex: "#3B82F6" },
    { id: "amarelo", label: "Amarelo", hex: "#EAB308" },
    { id: "verde", label: "Verde", hex: "#22C55E" },
    { id: "preto", label: "Preto", hex: "#1A1A1A", stroke: "#F2F2F2" },
    { id: "laranja", label: "Laranja", hex: "#F97316" },
    { id: "ciano", label: "Ciano", hex: "#06B6D4" },
    { id: "roxo", label: "Roxo", hex: "#A855F7" }
  ];

  function ensureMapCallState(conv) {
    if (!conv) return null;
    if (!conv.mapCall || !Array.isArray(conv.mapCall.teams) || !conv.mapCall.teams.length) {
      conv.mapCall = {
        teams: [
          { id: "eq1", name: "Equipe 1", colorId: "azul", hex: "#3B82F6" },
          { id: "eq2", name: "Equipe 2", colorId: "amarelo", hex: "#EAB308" },
          { id: "eq3", name: "Equipe 3", colorId: "verde", hex: "#22C55E" },
          { id: "eq4", name: "Equipe 4", colorId: "preto", hex: "#1A1A1A", stroke: "#F2F2F2" },
          { id: "eq5", name: "Equipe 5", colorId: "laranja", hex: "#F97316" }
        ],
        roster: {}
      };
    }
    if (!conv.mapCall.roster || typeof conv.mapCall.roster !== "object") conv.mapCall.roster = {};
    return conv.mapCall;
  }

  function renderAddSubView(inpCss, btnCss) {
    const friendsList = Array.isArray(state.friends) ? state.friends : [];

    if (ui.newGroupStep === 1) {
      const q = String(ui.newGroupSearch || "").trim().toLowerCase();
      const selMap = ui.newGroupSelected || {};
      const selCount = Object.keys(selMap).filter(function (k) { return Boolean(selMap[k]); }).length;
      const filtered = friendsList.filter(function (fr) {
        if (!q) return true;
        return (String(fr.qra || "") + " " + String(fr.uid || "")).toLowerCase().indexOf(q) >= 0;
      });
      const pickRowsHtml = filtered.length
        ? filtered.map(function (fr) {
            const key = String(fr.uid || fr.userNumber || "");
            const checked = Boolean(selMap[key]);
            const frName = String(fr.qra || "Contato");
            const frInit = frName.trim().slice(0, 2).toUpperCase() || "AZ";
            const frCode = (fr.uid && fr.uid.indexOf("num_") !== 0) ? fr.uid : "";
            return '<label style="padding:10px 4px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;gap:12px;cursor:pointer;">' +
              '<input type="checkbox" data-rm-ng-pick="' + escHtml(key) + '" ' + (checked ? 'checked' : '') + ' style="width:18px;height:18px;accent-color:#C5A869;flex-shrink:0;" />' +
              '<span style="width:40px;height:40px;border-radius:50%;background:#1F1F1F;border:1px solid rgba(197,168,105,0.35);color:#C5A869;font:700 13px var(--az-font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' + escHtml(frInit) + '</span>' +
              '<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">' +
                '<span style="font:600 15px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(frName) + '</span>' +
                (frCode ? '<span class="az-rede-code-mono" style="font-size:13px;color:#A8A8A8;">' + escHtml(frCode) + '</span>' : '') +
              '</span>' +
            '</label>';
          }).join("")
        : '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#8A8A8A;padding:16px 4px;text-align:center;">Nenhum contato encontrado. Você pode avançar e enviar o QR Code do grupo depois.</div>';

      return '<div style="flex:1;min-height:0;display:flex;flex-direction:column;background:#0D0D0D;">' +
        '<div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,0.08);background:#161616;">' +
          '<button type="button" id="azRedeNgBackBtn" style="min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:700 16px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">←</button>' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font:600 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Novo grupo</div>' +
            '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">' + selCount + ' selecionado(s)</div>' +
          '</div>' +
          '<button type="button" id="azRedeNgNextBtn" class="az-btn-primary">Avançar</button>' +
        '</div>' +
        '<div style="padding:10px 14px;">' +
          '<input id="azRedeNgSearchInp" type="search" value="' + escHtml(ui.newGroupSearch || "") + '" placeholder="Buscar contatos..." style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:400 15px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
        '</div>' +
        '<div style="flex:1;min-height:0;overflow-y:auto;padding:0 14px 20px;">' + pickRowsHtml + '</div>' +
      '</div>';
    }

    if (ui.newGroupStep === 2) {
      const selMap = ui.newGroupSelected || {};
      const selCount = Object.keys(selMap).filter(function (k) { return Boolean(selMap[k]); }).length;
      const hasNgPhoto = Boolean(ui.newGroupPhoto && /^data:image\//i.test(ui.newGroupPhoto));
      return '<div style="flex:1;min-height:0;display:flex;flex-direction:column;background:#0D0D0D;">' +
        '<div style="display:flex;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid rgba(255,255,255,0.08);background:#161616;">' +
          '<button type="button" id="azRedeNgBackBtn" style="min-width:44px;min-height:44px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:700 16px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">←</button>' +
          '<div style="flex:1;min-width:0;">' +
            '<div style="font:600 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Dados do grupo</div>' +
            '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">' + selCount + ' participante(s)</div>' +
          '</div>' +
        '</div>' +
        '<div style="padding:18px 14px;display:flex;flex-direction:column;gap:16px;">' +
          '<div style="display:flex;align-items:center;gap:14px;background:#161616;border-radius:12px;padding:14px;">' +
            '<label style="width:56px;height:56px;border-radius:50%;background:#1F1F1F;border:1.5px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;overflow:hidden;cursor:pointer;flex-shrink:0;">' +
              (hasNgPhoto
                ? ('<img src="' + escHtml(ui.newGroupPhoto) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" />')
                : '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>') +
              '<input id="azRedeNgPhotoInp" type="file" accept="image/*" style="display:none;" />' +
            '</label>' +
            '<input id="azRedeNgNameInp" type="text" maxlength="36" value="' + escHtml(ui.newGroupName || "") + '" placeholder="Nome do grupo (ex.: Turno Manhã)" style="flex:1;min-width:0;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:500 15px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
          '</div>' +
          '<button type="button" id="azRedeNgCreateBtn" class="az-btn-primary" style="width:100%;">Criar grupo e gerar QR</button>' +
        '</div>' +
      '</div>';
    }

    const myCode = getMyUserCode();
    const recList = Array.isArray(state.receivedInvites) ? state.receivedInvites : [];
    const sentList = Array.isArray(state.sentInvites) ? state.sentInvites : [];

    const recHtml = recList.length
      ? recList.map(function (inv) {
          const invCode = inv.fromUid || "";
          return '<div style="padding:12px 2px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
            '<div style="min-width:0;">' +
              '<div style="font:600 15px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(inv.fromQra || "Novo contato") + '</div>' +
              (invCode ? '<div class="az-rede-code-mono" style="font-size:13px;color:#C5A869;">' + escHtml(invCode) + '</div>' : '') +
            '</div>' +
            '<div style="display:flex;gap:8px;flex-shrink:0;">' +
              '<button type="button" data-rm-inv-accept="' + escHtml(inv.id) + '" class="az-btn-primary" style="min-height:44px;padding:8px 14px;font-size:13px;">Aceitar</button>' +
              '<button type="button" data-rm-inv-reject="' + escHtml(inv.id) + '" class="az-btn-secondary" style="min-height:44px;padding:8px 12px;font-size:13px;">Recusar</button>' +
            '</div>' +
          '</div>';
        }).join("")
      : '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#8A8A8A;padding:8px 2px;">Nenhum convite recebido.</div>';

    const friendsHtml = friendsList.length
      ? friendsList.map(function (fr) {
          const frName = String(fr.qra || "Contato");
          const frInit = frName.trim().slice(0, 2).toUpperCase() || "AZ";
          const frCode = (fr.uid && fr.uid.indexOf("num_") !== 0) ? fr.uid : "";
          const frKey = escHtml(fr.userNumber || fr.uid);
          return '<div style="padding:10px 2px;border-bottom:1px solid rgba(255,255,255,0.08);display:flex;align-items:center;gap:12px;">' +
            '<button type="button" data-rm-friend-dm="' + frKey + '" style="flex:1;min-width:0;min-height:44px;background:none;border:none;padding:0;display:flex;align-items:center;gap:12px;text-align:left;cursor:pointer;">' +
              '<span style="width:42px;height:42px;border-radius:50%;background:#1F1F1F;border:1px solid rgba(197,168,105,0.35);color:#C5A869;font:700 13px var(--az-font-sans,system-ui,sans-serif);display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' + escHtml(frInit) + '</span>' +
              '<span style="min-width:0;display:flex;flex-direction:column;gap:2px;">' +
                '<span style="font:600 15px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(frName) + '</span>' +
                (frCode ? '<span class="az-rede-code-mono" style="font-size:13px;color:#A8A8A8;">' + escHtml(frCode) + '</span>' : '') +
              '</span>' +
            '</button>' +
            '<button type="button" data-rm-unfriend="' + frKey + '" class="az-btn-ghost" style="min-height:44px;padding:8px 10px;font-size:13px;color:#C95B5B;flex-shrink:0;">Remover</button>' +
          '</div>';
        }).join("")
      : '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#8A8A8A;padding:10px 2px;">Nenhum contato adicionado ainda.</div>';

    const actionRow = function (id, title, subtitle, svgInner, rightHtml) {
      return '<div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.08);">' +
        '<button type="button" id="' + id + '" style="flex:1;min-width:0;min-height:44px;background:none;border:none;padding:0;display:flex;align-items:center;gap:12px;text-align:left;cursor:pointer;">' +
          '<span style="width:42px;height:42px;border-radius:50%;background:#C5A869;color:#0D0D0D;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' +
            '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + svgInner + '</svg>' +
          '</span>' +
          '<span style="min-width:0;display:flex;flex-direction:column;gap:2px;">' +
            '<span style="font:600 15px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">' + escHtml(title) + '</span>' +
            '<span style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(subtitle) + '</span>' +
          '</span>' +
        '</button>' +
        (rightHtml || '') +
      '</div>';
    };

    return '<div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:#0D0D0D;">' +
      '<div style="flex:1;min-height:0;overflow-y:auto;padding:12px 14px 82px;display:flex;flex-direction:column;gap:16px;">' +
        '<div style="background:#161616;border-radius:12px;overflow:hidden;">' +
          actionRow("azRedeAddNewGroupRow", "Novo grupo", "Criar ou entrar em sala por c\u00F3digo", '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>') +
          actionRow("azRedeAddQrBtn", "Novo contato por QR Code", "Abrir c\u00E2mera para escanear", '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>') +
          actionRow("azRedeAddMyQrRow", "Meu c\u00F3digo", myCode, '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M20 14v7h-7"/>', '<button type="button" id="azRedeCopyProfileCodeBtn" class="az-btn-secondary" style="min-height:40px;padding:6px 12px;font-size:13px;flex-shrink:0;">Copiar</button>') +
        '</div>' +
        '<div style="background:#161616;border-radius:12px;padding:14px;display:flex;flex-direction:column;gap:10px;">' +
          '<div style="font:600 14px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Adicionar por c\u00F3digo</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<input id="azRedeAddNumInp" type="text" inputmode="text" placeholder="Digite o c\u00F3digo AZ-XXXX" style="flex:1;min-width:0;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:500 15px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
            '<button type="button" id="azRedeSendFriendInvBtn" class="az-btn-primary" style="flex-shrink:0;">Enviar</button>' +
          '</div>' +
          (sentList.length ? ('<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Pendentes: ' + sentList.map(function (s) { return escHtml(s.toUid || "Pendente"); }).join(', ') + '</div>') : '') +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:4px;">' +
          '<div style="font:600 13px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">Convites recebidos (' + recList.length + ')</div>' +
          recHtml +
        '</div>' +
        '<div style="display:flex;flex-direction:column;gap:4px;">' +
          '<div style="font:600 13px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">Contatos na Rede (' + friendsList.length + ')</div>' +
          friendsHtml +
        '</div>' +
      '</div>' +
      '<button type="button" id="azRedeFabAddBtn" class="az-rede-fab" aria-label="Adicionar contato ou escanear QR" title="Adicionar contato ou escanear QR">' +
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>' +
      '</button>' +
    '</div>';
  }

  function renderPttSubView(inpCss, btnCss) {
    return '<div style="flex:1;min-height:0;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;background:#0D0D0D;">' +
      '<div style="background:#161616;border:1px solid #262626;border-radius:8px;padding:12px;display:flex;flex-direction:column;gap:8px;align-items:stretch;">' +
        '<div style="font:900 12px monospace;color:#C5A869;">PTT / RADIO DA GUARNICAO</div>' +
        '<div style="font-size:12px;color:#8E8E93;">Segure o botao abaixo ou o fone P2 para transmitir audio cifrado na sala ativa.</div>' +
        '<button type="button" id="azPttHoldBtn" style="' + btnCss + 'width:100%;padding:14px 10px;background:#C5A869;color:#0D0D0D;font-size:12px;">TRANSMITIR PTT (OU FONE P2)</button>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">' +
          '<button type="button" id="azAudioMuteToggleBtn" style="background:none;border:none;color:#4ADE80;font-size:12px;font-weight:900;cursor:pointer;padding:0;">AUDIO ATIVO</button>' +
          '<button type="button" class="az-atak-tool-btn" id="azTestSpeakerBtn" style="min-height:34px;font-size:12px;' + btnCss + '">TESTAR SOM</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderGrupoSubView(inpCss, btnCss) {
    if (ui.convScreen === "chat") {
      return '<div style="flex:1;min-height:0;display:flex;flex-direction:column;">' + renderConversasSubView(inpCss, btnCss) + '</div>';
    }
    const tac = getTac();
    const Az = getAz();
    const curCode = normalizeRoomCodeRede(tac && tac.roomCode);
    const onlineCnt = curCode
      ? ((Az && typeof Az.getRoomOnlineCount === "function") ? Az.getRoomOnlineCount() : 1)
      : 0;
    const myCode = getMyUserCode();

    const headerBarHtml =
      '<div style="flex-shrink:0;background:#0D0D0D;padding:10px 14px 6px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
        '<div style="display:flex;align-items:center;gap:8px;min-width:0;">' +
          '<span style="font:700 18px/1.2 system-ui,sans-serif;color:#F5F5F5;">Conversas</span>' +
          (curCode ? ('<button type="button" id="azRedeRoomBadgeBtn" style="padding:3px 9px;border-radius:999px;border:1px solid rgba(197,168,105,0.35);background:#161616;color:#C5A869;font:600 12px system-ui,sans-serif;cursor:pointer;white-space:nowrap;">' + escHtml(curCode) + ' \u2022 ' + String(onlineCnt) + '</button>') : '') +
        '</div>' +
        '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">' +
          '<button type="button" id="azRedeHeaderAprsBtn" title="Configurar enlace APRS K1" style="display:inline-flex;align-items:center;gap:4px;padding:5px 9px;border-radius:999px;border:1px solid ' + ((global.AzTransport && typeof global.AzTransport.isAprsK1Active === "function" && global.AzTransport.isAprsK1Active()) ? '#C5A869' : '#2A2A2E') + ';background:#161616;color:' + ((global.AzTransport && typeof global.AzTransport.isAprsK1Active === "function" && global.AzTransport.isAprsK1Active()) ? '#C5A869' : '#9CA3AF') + ';font:700 12px monospace;cursor:pointer;">' + ((global.AzTransport && typeof global.AzTransport.isAprsK1Active === "function" && global.AzTransport.isAprsK1Active()) ? 'APRS ON' : 'APRS K1') + '</button>' +
          '<button type="button" id="azRedeCopyHeaderCodeBtn" title="Copiar seu c\u00F3digo" style="display:inline-flex;align-items:center;gap:5px;padding:5px 10px;border-radius:999px;border:1px solid #2A2A2E;background:#161616;color:#C5A869;font:700 12px system-ui,sans-serif;cursor:pointer;flex-shrink:0;">' +
            '<span class="az-rede-code-mono">' + escHtml(myCode) + '</span>' +
            '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>' +
          '</button>' +
        '</div>' +
      '</div>';

    const fltChip = function (id, lbl) {
      const on = ui.inboxFilter === id;
      return '<button type="button" data-rm-inbox-flt="' + id + '" class="az-rede-chip' + (on ? ' is-active' : '') + '" style="flex-shrink:0;padding:6px 12px;font-size:12px;">' + escHtml(lbl) + '</button>';
    };

    const inboxList = getCaixaDeEntrada(ui.inboxFilter, ui.inboxSearch);
    const tipoIconSvg = function (tipo, col) {
      if (tipo === "individual") {
        return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>';
      }
      if (tipo === "comunicado") {
        return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
      }
      return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>';
    };

    const inboxRowsHtml = inboxList.length ? inboxList.map(function (c) {
      const tipo = c.tipo || mapConvKindToTipo(c.kind, c.id);
      const accentCol = tipo === "individual" ? "#C5A869" : (tipo === "comunicado" ? "#F59E0B" : "#9CA3AF");
      const msgs = Array.isArray(c.messages) ? c.messages : [];
      const last = msgs.length ? msgs[msgs.length - 1] : null;
      const previewText = last
        ? ((last.qra && !last.mine ? (last.qra + ": ") : "") + (last.videoData ? "Vídeo" : (last.imageData ? "Foto" : (last.isPttClip ? "\u00C1udio" : (last.pinAttachment ? "Localiza\u00E7\u00E3o" : (last.text || ""))))))
        : "Sem mensagens ainda";
      const timeStr = last && last.ts ? fmtHora(last.ts) : "";
      const hasPinned = Array.isArray(c.pinnedMsgIds) && c.pinnedMsgIds.length > 0;
      const pinIconHtml = hasPinned
        ? '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#8E8E93" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/></svg>'
        : '';
      const lastTicksHtml = (last && last.mine) ? renderReceiptTicksSvg(last.status) : '';
      const unreadBadge = (c.unread > 0)
        ? '<span style="min-width:20px;height:20px;padding:0 6px;border-radius:999px;background:#C5A869;color:#0D0D0D;font:700 12px/20px var(--az-font-sans,system-ui,sans-serif);text-align:center;flex-shrink:0;">' + c.unread + '</span>'
        : '';
      return '<button type="button" data-rm-open-conv="' + escHtml(c.id) + '" class="az-rede-conv-row" style="border-bottom:1px solid rgba(255,255,255,0.08);">' +
        '<div style="width:44px;height:44px;border-radius:50%;background:#1F1F1F;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' +
          tipoIconSvg(tipo, accentCol) +
        '</div>' +
        '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:3px;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<span style="font:600 15px/1.3 var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(c.title || "Conversa") + '</span>' +
            '<span style="font:500 12px var(--az-font-sans,system-ui,sans-serif);color:' + (c.unread > 0 ? '#C5A869' : '#8A8A8A') + ';flex-shrink:0;">' + escHtml(timeStr) + '</span>' +
          '</div>' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<span style="display:inline-flex;align-items:center;gap:4px;min-width:0;font:400 13px/1.35 var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">' +
              lastTicksHtml +
              '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(previewText) + '</span>' +
            '</span>' +
            '<span style="display:inline-flex;align-items:center;gap:6px;flex-shrink:0;">' + pinIconHtml + unreadBadge + '</span>' +
          '</div>' +
        '</div>' +
      '</button>';
    }).join("") : '<div style="margin:auto;padding:28px 18px;text-align:center;color:#A8A8A8;font:500 14px var(--az-font-sans,system-ui,sans-serif);">Nenhuma conversa neste filtro.</div>';

    const recInvsInbox = Array.isArray(state.receivedInvites) ? state.receivedInvites : [];
    const inboxInvitesHtml = recInvsInbox.length
      ? ('<div style="flex-shrink:0;background:#161616;border-bottom:1px solid rgba(255,255,255,0.08);padding:10px 14px;display:flex;flex-direction:column;gap:8px;">' +
          '<div style="font:700 12px var(--az-font-sans,system-ui,sans-serif);color:#C5A869;">Convites pendentes (' + recInvsInbox.length + ')</div>' +
          recInvsInbox.map(function (inv) {
            return '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<div style="min-width:0;">' +
                '<div style="font:600 14px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(inv.fromQra || "Novo contato") + '</div>' +
                (inv.fromUid ? '<div class="az-rede-code-mono" style="font-size:12px;color:#A8A8A8;">' + escHtml(inv.fromUid) + '</div>' : '') +
              '</div>' +
              '<div style="display:flex;gap:6px;flex-shrink:0;">' +
                '<button type="button" data-rm-inv-accept="' + escHtml(inv.id) + '" class="az-btn-primary" style="min-height:44px;padding:8px 12px;font-size:13px;">Aceitar</button>' +
                '<button type="button" data-rm-inv-reject="' + escHtml(inv.id) + '" class="az-btn-secondary" style="min-height:44px;padding:8px 12px;font-size:13px;">Recusar</button>' +
              '</div>' +
            '</div>';
          }).join("") +
        '</div>')
      : '';

    return '<div style="position:relative;flex:1;min-height:0;display:flex;flex-direction:column;background:#0D0D0D;">' +
      headerBarHtml +
      inboxInvitesHtml +
      '<div style="flex-shrink:0;padding:6px 14px 8px;">' +
        '<input id="azRedeInboxSearchInp" type="text" value="' + escHtml(ui.inboxSearch || "") + '" placeholder="Buscar conversas ou mensagens" style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#1F1F1F;color:#F2F2F2;font:400 15px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
      '</div>' +
      '<div style="flex-shrink:0;display:flex;flex-wrap:nowrap;gap:6px;overflow-x:auto;white-space:nowrap;-webkit-overflow-scrolling:touch;scrollbar-width:none;padding:2px 14px 10px;border-bottom:1px solid rgba(255,255,255,0.08);">' +
        fltChip("todas", "Todas") +
        fltChip("individual", "Privadas") +
        fltChip("grupo", "Grupos") +
        fltChip("comunicado", "Comunicados") +
        fltChip("nao_lidas", "N\u00E3o lidas") +
        fltChip("arquivadas", "Arquivadas") +
      '</div>' +
      '<div class="az-rede-conv-list">' +
        inboxRowsHtml +
      '</div>' +
    '</div>';
  }
  function renderSalaSubView(inpCss, btnCss) { return renderGrupoSubView(inpCss, btnCss); }

  function renderAjustesSubView(inpCss, btnCss) {
    const rawInd = String(myProfile.indicativo || "").trim();
    const parts = rawInd.split(/\s*-\s*/);
    const codinomeVal = ui._draftProfQra !== undefined ? ui._draftProfQra : (parts[0] || rawInd);
    const roleLabel = resolveRoleMeta(myProfile.funcao).label;
    const hasPhoto = Boolean(myProfile.emblemaDataUrl && /^data:image\/|^https?:\/\//i.test(myProfile.emblemaDataUrl));
    const myCode = getMyUserCode() || "";
    const activeEngine = (typeof localStorage !== "undefined" && localStorage.getItem("az_ptt_engine")) || "pcm_binary";
    const engineLabel = activeEngine === "webm_blocks"
      ? "Modo padr\u00E3o (economia)"
      : (activeEngine === "webrtc_p2p" ? "Chamada direta" : "\u00C1udio de alta clareza");

    const settingsRow = function (id, title, subtitle, svgInner) {
      return '<button type="button" data-rm-settings-open="' + id + '" class="az-rede-settings-row">' +
        '<span style="width:36px;height:36px;border-radius:10px;background:#161616;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' +
          '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + svgInner + '</svg>' +
        '</span>' +
        '<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">' +
          '<span style="font:600 14.5px system-ui,sans-serif;color:#F5F5F5;">' + escHtml(title) + '</span>' +
          '<span style="font:400 12.5px system-ui,sans-serif;color:#8E8E93;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(subtitle) + '</span>' +
        '</span>' +
        '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8E8E93" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>' +
      '</button>';
    };

    return '<div id="azRedeAjustesScrollWrap" style="flex:1;min-height:0;overflow-y:auto;background:#0D0D0D;display:flex;flex-direction:column;">' +
      '<div style="display:flex;align-items:center;gap:12px;padding:16px;border-bottom:1px solid rgba(255,255,255,0.08);background:#0D0D0D;">' +
        '<button type="button" id="azRedeProfAvatarTrigger" title="Foto do perfil" style="width:56px;height:56px;border-radius:50%;border:2px solid #C5A869;background:#161616;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;flex-shrink:0;">' +
          (hasPhoto
            ? ('<img id="azRedeProfPhotoPreview" src="' + escHtml(myProfile.emblemaDataUrl) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" />')
            : renderRoleGeometrySvg(myProfile.funcao, "#C5A869", 24)) +
        '</button>' +
        '<div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">' +
          '<div style="font:700 16px system-ui,sans-serif;color:#F5F5F5;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml((codinomeVal || "01") + " \u2022 " + roleLabel) + '</div>' +
          '<div class="az-rede-code-mono" style="font-size:13px;font-weight:700;color:#C5A869;">' + escHtml(myCode) + '</div>' +
        '</div>' +
        '<button type="button" id="azRedeProfQrBtn" aria-label="Meu QR Code" title="Meu QR Code" style="width:40px;height:40px;border-radius:10px;border:1px solid rgba(197,168,105,0.35);background:#161616;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">' +
          '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3z"/><path d="M20 14v7h-7"/><path d="M20 21h1"/></svg>' +
        '</button>' +
      '</div>' +
      '<input type="file" id="azRedeProfPhotoInp" accept="image/*" style="display:none;" />' +
      '<div class="az-rede-settings-list">' +
        settingsRow("profile", "Perfil e Identidade", "Nome, foto e fun\u00E7\u00E3o na rede", '<path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>') +
        settingsRow("audio", "\u00C1udio e R\u00E1dio", engineLabel + " \u2022 Teste de som", '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14"/>') +
        settingsRow("security", "Seguran\u00E7a e Sess\u00E3o", "C\u00F3digo fixo, dispositivo e conex\u00E3o", '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>') +
        '<button type="button" data-rm-subview="info" class="az-rede-settings-row">' +
          '<span style="width:36px;height:36px;border-radius:10px;background:#1F1F1F;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0;">' +
            '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/></svg>' +
          '</span>' +
          '<span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;">' +
            '<span style="font:600 15px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Informes e Pacotes</span>' +
            '<span style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Resumo da sala e pacotes compartilhados</span>' +
          '</span>' +
          '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8A8A8A" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><polyline points="9 18 15 12 9 6"/></svg>' +
        '</button>' +
      '</div>' +
    '</div>';
  }
  function focusLatLngOnMainMap(lat, lng, zoom) {
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (typeof global.showView === "function") global.showView("gps");
    const Az = getAz();
    const mp = (Az && typeof Az.getActiveMap === "function" ? Az.getActiveMap() : null) || global.azGeoMap;
    if (mp && typeof mp.flyTo === "function") mp.flyTo({ center: [lng, lat], zoom: zoom || 16.5 });
  }

  function renderQuickPttButtonHtml() {
    const rec = Boolean(ui.pttRecording);
    return '<button type="button" id="azRedeFloatPttBtn" title="Segure para falar" style="flex-shrink:0;width:54px;height:54px;padding:2px;border-radius:50%;border:1.5px solid #C5A869;background:' + (rec ? '#EF4444' : '#161616') + ';color:' + (rec ? '#FFFFFF' : '#C5A869') + ';display:inline-flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;cursor:pointer;user-select:none;touch-action:none;">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>' +
      '<span style="font:800 12px/1 system-ui,sans-serif;letter-spacing:.2px;text-align:center;">SEGURE PTT</span></button>';
  }

  function deleteMessageInConv(convId, msgId) {
    const conv = state.conversations[convId || ui.activeConvId];
    if (!conv || !Array.isArray(conv.messages)) return false;
    const before = conv.messages.length;
    conv.messages = conv.messages.filter(function (x) { return x.id !== msgId; });
    if (conv.messages.length === before) return false;
    if (Array.isArray(conv.pinnedIds)) conv.pinnedIds = conv.pinnedIds.filter(function (id) { return id !== msgId; });
    persistState();
    renderView();
    return true;
  }
  function renderPacotesTerrenoSubView(inpCss, btnCss) {
    const pkgs = (global.AzDeslocamento && typeof global.AzDeslocamento.listTerrainPackages === "function")
      ? global.AzDeslocamento.listTerrainPackages() : [];
    return '<div style="flex:1;min-height:0;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;background:#0D0D0D;">' +
      '<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:9px;">' +
        '<div style="font:900 12px monospace;color:#C5A869;margin-bottom:6px;">PACOTES DE TERRENO DO SETOR (CACHE OFFLINE + COMPARTILHAMENTO)</div>' +
        '<div style="display:flex;gap:5px;">' +
          '<input id="azRedePkgNameInp" type="text" placeholder="Identificacao do setor (ex: Quadrante Norte)..." autocorrect="on" spellcheck="true" style="' + inpCss + 'flex:1;" />' +
          '<button type="button" id="azRedeCreatePkgBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">GERAR PACOTE</button>' +
        '</div>' +
      '</div>' +
      (pkgs.length ? pkgs.map(function (p) {
        return '<div style="background:#161616;border:1px solid #262626;border-radius:8px;padding:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div><div style="font:800 12px system-ui,sans-serif;color:#F5F5F5;">' + escHtml(p.name) + '</div>' +
          '<div style="font:700 12px monospace;color:#C5A869;">Raio ' + p.radiusM + 'm • ' + (p.tileCount || 0) + ' quadrantes • ' + (p.alleyTraces ? p.alleyTraces.length : 0) + ' becos</div></div>' +
          '<div style="display:flex;gap:5px;">' +
            '<button type="button" data-rm-pkg-map="' + p.centerLat + '|' + p.centerLng + '" style="' + btnCss + '">MAPA</button>' +
            '<button type="button" data-rm-pkg-send="' + escHtml(p.id) + '" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">ENVIAR</button>' +
          '</div></div>';
      }).join("") : '<div style="padding:14px;text-align:center;background:#161616;border:1px solid #262626;border-radius:8px;color:#9CA3AF;font-size:12px;">Nenhum pacote de terreno salvo neste dispositivo.</div>') +
    '</div>';
  }
  function triggerQuickFloatingPtt(active) {
    const next = Boolean(active);
    if (next === ui.pttRecording) return ui.pttRecording;
    ui.pttRecording = next;
    global._azSilentRedePtt = next;
    const Az = getAz();
    if (next) {
      ui._pttStartedAt = Date.now();
      if (Az && typeof Az.startSelectedPtt === "function") { try { Az.startSelectedPtt(); } catch (_) {} }
    } else {
      if (Az && typeof Az.stopSelectedPtt === "function") { try { Az.stopSelectedPtt(); } catch (_) {} }
      const heldMs = Date.now() - (ui._pttStartedAt || Date.now());
      if (heldMs >= 400) {
        const dur = Math.max(1, Math.round(heldMs / 1000));
        sendMessage({ isPttClip: true, pttDurationSec: dur, text: "Audio PTT transmitido (" + dur + "s)" });
      }
    }
    const btn = typeof document !== "undefined" ? document.getElementById("azRedeFloatPttBtn") : null;
    if (btn) {
      btn.style.background = next ? "#EF4444" : "#161616";
      btn.style.color = next ? "#FFFFFF" : "#C5A869";
    }
    return ui.pttRecording;
  }

  function renderView() {
    syncRedeUnreadBadge();
    if (typeof document === "undefined") return;
    const host = document.getElementById("view-rede");
    if (!host) return;

    const inpCss = "padding:6px 8px;border-radius:6px;border:1px solid #C5A869;background:#0D0D0D;color:#F5F5F5;outline:none;";
    const btnCss = "padding:6px 9px;border-radius:6px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:900 12px system-ui,sans-serif;letter-spacing:.4px;cursor:pointer;";
    const tac = getTac();
    const roomName = (tac && tac.roomCode) ? ("SALA " + tac.roomCode) : "SALA FECHADA";

    if (ui.subView === "mapa" || ui.subView === "conversas" || ui.subView === "sala") ui.subView = "grupo";
    if (host.classList.contains("azimute-active-view")) {
      host.style.setProperty("display", "flex", "important");
    }
    host.style.flexDirection = "column";
    host.style.height = "var(--az-vv-h, 100dvh)";
    host.style.overflow = "hidden";

    const subTabBtn = function (id, lbl) {
      const isGrupoTab = id === "grupo" && (ui.subView === "grupo" || ui.subView === "conversas" || ui.subView === "sala");
      const on = ui.subView === id || isGrupoTab;
      return '<button type="button" data-rm-subview="' + id + '" style="flex:1;min-width:0;min-height:44px;display:flex;align-items:center;justify-content:center;padding:0 12px;border:none;border-bottom:2px solid ' + (on ? '#C5A869' : 'transparent') + ';background:#0D0D0D;color:' + (on ? '#F2F2F2' : '#A8A8A8') + ';font:600 15px/1.2 var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">' +
        '<span style="white-space:nowrap;">' + lbl + '</span>' +
      '</button>';
    };
    const subIconBtn = function (id, title, svgPath, activeIds) {
      const on = activeIds.indexOf(ui.subView) !== -1;
      return '<button type="button" data-rm-subview="' + id + '" title="' + title + '" aria-label="' + title + '" style="flex:0 0 44px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;border:none;border-bottom:2px solid ' + (on ? '#C5A869' : 'transparent') + ';background:#0D0D0D;color:' + (on ? '#C5A869' : '#A8A8A8') + ';cursor:pointer;">' +
        '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">' + svgPath + '</svg>' +
      '</button>';
    };
    const subTabsBarHtml =
      '<nav id="azRedeSubTabsBar" style="flex-shrink:0;display:flex;align-items:stretch;background:#0D0D0D;border-bottom:1px solid rgba(255,255,255,0.08);padding:0 4px;">' +
        subTabBtn("feed", "Feed") +
        subTabBtn("grupo", "Mensagens") +
        subIconBtn("add", "Contatos", '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>', ["add"]) +
        subIconBtn("ajustes", "Opções", '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.604.852.997 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>', ["ajustes", "info", "informes", "mural", "pacotes"]) +
      '</nav>';

    const fltChip = function (id, lbl) {
      const on = ui.quickFilter === id;
      return '<button type="button" data-rm-qfilter="' + id + '" style="flex-shrink:0;padding:3px 8px;border-radius:99px;border:1px solid ' + (on ? '#C5A869' : '#282828') + ';background:' + (on ? '#C5A869' : '#161616') + ';color:' + (on ? '#0D0D0D' : '#D1D5DB') + ';font:800 12px monospace;cursor:pointer;">' + lbl + '</button>';
    };

    ui._convDrawerHtml = "";
    let bodyHtml = "";
    try {
      if (ui.subView === "info" || ui.subView === "informes" || ui.subView === "mural" || ui.subView === "pacotes") {
        if (ui.subView === "mural") ui.infoTab = "mural";
        else if (ui.subView === "informes" || ui.subView === "pacotes") ui.infoTab = "informes";
        bodyHtml = renderInfoSubView(inpCss, btnCss);
      }
      else if (ui.subView === "feed") bodyHtml = '<div id="azRedeFeedHost" style="flex:1;min-height:0;overflow-y:auto;background:#0D0D0D;"></div>';
      else if (ui.subView === "add") bodyHtml = renderAddSubView(inpCss, btnCss);
      else if (ui.subView === "ptt") bodyHtml = renderPttSubView(inpCss, btnCss);
      else if (ui.subView === "ajustes") bodyHtml = renderAjustesSubView(inpCss, btnCss);
      else bodyHtml = renderGrupoSubView(inpCss, btnCss);
    } catch (renderErr) {
      if (typeof console !== "undefined" && console.error) console.error("[AZIMUTE REDE] render error:", renderErr);
      ui.convScreen = "inbox";
      bodyHtml = '<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:16px;color:#F5F5F5;">' +
        '<div style="font:800 12px monospace;color:#EF4444;">Falha ao renderizar conversa</div>' +
        '<button type="button" onclick="window.AzRedeMensagens && window.AzRedeMensagens.open(\'grupo\')" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">Recarregar Rede</button>' +
      '</div>';
    }

    const activeConvObj = state.conversations[ui.activeConvId] || state.conversations["__GUARNICAO__"];
    const headerLabel = (ui.subView === "info" || ui.subView === "mural" || ui.subView === "informes" || ui.subView === "pacotes")
      ? "INFO"
      : (ui.subView === "add"
        ? "ADD"
        : (ui.subView === "ptt"
          ? "PTT / R\u00C1DIO"
          : (ui.subView === "ajustes" ? "AJUSTES" : ((activeConvObj && activeConvObj.title) || roomName))));
    const drawerHtml = ui.topDrawerOpen
      ? ('<div id="azRedeTopMenuDrawer" style="position:absolute;top:46px;left:8px;right:8px;z-index:35;background:#161616;border:1.5px solid #C5A869;border-radius:10px;padding:10px;display:flex;flex-direction:column;gap:8px;box-shadow:0 10px 26px rgba(0,0,0,0.85);max-height:70dvh;overflow-y:auto;">' +
          ((ui.subView === "conversas" || ui.subView === "sala") ? (
            '<div style="display:flex;flex-direction:column;gap:5px;">' +
              '<div style="font:900 12px monospace;color:#8E8E93;letter-spacing:.4px;">FILTROS</div>' +
              '<div style="display:flex;flex-wrap:wrap;gap:5px;">' +
                fltChip("todos", "TODOS") + fltChip("fixados", "FIXADOS") + fltChip("guarnicoes", "GUARNICOES") + fltChip("individuais", "INDIVIDUAIS") + fltChip("ptt", "PTT") +
              '</div>' +
            '</div>' + (ui._convDrawerHtml || '')
          ) : '<div style="font:700 12px monospace;color:#8E8E93;">' + escHtml(headerLabel) + ' • ' + escHtml(roomName) + '</div>') +
          '<button type="button" id="azRedeMenuRoomPhotoBtn" style="' + btnCss + 'width:100%;text-align:center;">Foto da Sala</button>' +
        '</div>')
      : '';

    const ct = ui.memberCardTarget;
    const ctMate = (ct && tac && tac.teammates) ? tac.teammates[ct.uid] : null;
    const ctPhoto = (ctMate && ctMate.emblemaDataUrl) || "";
    const ctConv = state.conversations[ui.activeConvId];
    const ctCanKick = Boolean(ctConv && isGroupConversation(ctConv) && (myProfile.isAdm || ctConv.createdByMe || ctConv.kind === "garrison"));
    const memberModalHtml = ct
      ? ('<div id="azRedeMemberQuickCard" style="position:absolute;inset:0;z-index:40;background:rgba(13,13,13,0.82);display:flex;align-items:center;justify-content:center;padding:14px;">' +
          '<div style="width:min(320px,100%);background:#161616;border:1.5px solid #C5A869;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;align-items:center;">' +
            '<button type="button" id="azRedeCloseMemberCardBtn" style="align-self:flex-end;background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">X</button>' +
            '<button type="button" id="azRedeMemberAvatarViewBtn" title="Ver foto" style="width:64px;height:64px;border-radius:50%;border:2px solid #C5A869;background:#0D0D0D;overflow:hidden;display:inline-flex;align-items:center;justify-content:center;padding:0;cursor:pointer;">' +
              (ctPhoto ? ('<img src="' + escHtml(ctPhoto) + '" alt="" style="width:100%;height:100%;object-fit:cover;display:block;" />') : renderRoleGeometrySvg(ct.role, "#C5A869", 26)) +
            '</button>' +
            '<div style="font:900 13px system-ui,sans-serif;color:#C5A869;">' + escHtml(ct.qra) + '</div>' +
            '<div style="font:700 12px monospace;color:#D1D5DB;">Fun\u00E7\u00E3o: ' + escHtml(resolveRoleMeta(ct.role).label) + (ct.vtr ? ' • ' + escHtml(ct.vtr) : '') + '</div>' +
            '<button type="button" id="azRedeCardOpenDmBtn" style="' + btnCss + 'width:100%;background:#C5A869;color:#0D0D0D;">MENSAGEM DIRETA</button>' +
            '<button type="button" id="azRedeCardSeeMapBtn" style="' + btnCss + 'width:100%;">VER NO MAPA</button>' +
            (ctCanKick ? ('<button type="button" data-rm-kick="' + escHtml(ct.uid + "|" + ct.qra) + '" style="' + btnCss + 'width:100%;border-color:#EF4444;color:#EF4444;">REMOVER DO GRUPO</button>') : '') +
          '</div></div>')
      : '';

    let settingsSheetHtml = "";
    if (ui.settingsSheet === "profile") {
      const activeRoleId = ui._draftProfRole || resolveRoleMeta(myProfile.funcao).id;
      const rawInd = String(myProfile.indicativo || "").trim();
      const parts = rawInd.split(/\s*-\s*/);
      const codinomeVal = ui._draftProfQra !== undefined ? ui._draftProfQra : (parts[0] || rawInd);
      const pelVal = myProfile.pel || (typeof localStorage !== "undefined" ? (localStorage.getItem("az_prof_pel") || "") : "");
      const extProf = ui._draftExtProf || getExtendedProfile();
      if (!ui._draftExtProf) ui._draftExtProf = Object.assign({}, extProf);
      const toggleListChips = function (list, presets, attrName) {
        return presets.map(function (it) {
          const on = Array.isArray(list) && list.indexOf(it) >= 0;
          return '<button type="button" ' + attrName + '="' + escHtml(it) + '" class="az-rede-chip' + (on ? ' is-active' : '') + '">' + escHtml(it) + '</button>';
        }).join("");
      };
      settingsSheetHtml =
        '<div id="azRedeSettingsSheet" class="az-rede-sheet-backdrop">' +
          '<div class="az-rede-sheet" style="max-height:88dvh;overflow-y:auto;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;">' +
              '<span style="font:700 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Perfil e Recursos</span>' +
              '<button type="button" id="azRedeSheetCloseBtn" class="az-btn-secondary" style="padding:6px 12px;font-size:12px;">Fechar</button>' +
            '</div>' +
            '<div style="display:flex;gap:8px;">' +
              '<button type="button" id="azRedeViewOwnPhotoBtn" class="az-btn-secondary" style="flex:1;">Ver foto</button>' +
              '<button type="button" id="azRedeProfPhotoBtn" class="az-btn-secondary az-btn-secondary--gold" style="flex:1;">Alterar foto</button>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 120px;gap:8px;">' +
              '<div style="display:flex;flex-direction:column;gap:4px;">' +
                '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Nome / QRA</label>' +
                '<input id="azRedeProfQra" type="text" value="' + escHtml(codinomeVal) + '" placeholder="Nome ou QRA" autocorrect="on" spellcheck="true" data-native-kb="1" style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 14px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
              '</div>' +
              '<div style="display:flex;flex-direction:column;gap:4px;">' +
                '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Antiguidade</label>' +
                '<select id="azRedeProfRank" style="width:100%;min-height:44px;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 13px var(--az-font-sans,system-ui,sans-serif);">' +
                  RANK_OPTIONS.map(function (rk) {
                    return '<option value="' + escHtml(rk) + '"' + (extProf.rank === rk ? ' selected' : '') + '>' + escHtml(rk || "Opcional") + '</option>';
                  }).join("") +
                '</select>' +
              '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Fun\u00E7\u00E3o principal na equipe</label>' +
              '<div class="az-rede-chip-group">' +
                FUNCTION_ROLES.map(function (r) {
                  return '<button type="button" data-rm-role-pick="' + escHtml(r.id) + '" class="az-rede-chip' + (activeRoleId === r.id ? ' is-active' : '') + '">' + escHtml(r.label) + '</button>';
                }).join("") +
              '</div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<div style="display:flex;flex-direction:column;gap:4px;">' +
                '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Fun\u00E7\u00E3o secund\u00E1ria</label>' +
                '<select id="azRedeProfSecRole" style="width:100%;min-height:44px;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 13px var(--az-font-sans,system-ui,sans-serif);">' +
                  '<option value="">Nenhuma</option>' +
                  FUNCTION_ROLES.map(function (r) {
                    return '<option value="' + escHtml(r.label) + '"' + (extProf.secondaryRole === r.label ? ' selected' : '') + '>' + escHtml(r.label) + '</option>';
                  }).join("") +
                '</select>' +
              '</div>' +
              '<div style="display:flex;flex-direction:column;gap:4px;">' +
                '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Equipe / Setor</label>' +
                '<input id="azRedeProfPel" type="text" value="' + escHtml(pelVal) + '" placeholder="Ex: 1\u00BA Setor" style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 14px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
              '</div>' +
            '</div>' +
            '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
              '<div style="display:flex;flex-direction:column;gap:4px;">' +
                '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Rede copiando</label>' +
                '<input id="azRedeProfRadioNet" type="text" value="' + escHtml(extProf.radioNet || "") + '" placeholder="Ex: 16\u00BA BPM A / COPOM" style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 13px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
              '</div>' +
              '<div style="display:flex;flex-direction:column;gap:4px;">' +
                '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">R\u00E1dio adicional</label>' +
                '<input id="azRedeProfRadioModel" type="text" value="' + escHtml(extProf.radioModel || "") + '" placeholder="Ex: Baofeng / Motorola" style="width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 13px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
              '</div>' +
            '</div>' +
            '<label style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;background:#0D0D0D;border:1px solid rgba(255,255,255,0.08);font:500 13px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;cursor:pointer;">' +
              '<input type="checkbox" id="azRedeProfAprsK1"' + (extProf.aprsK1 ? ' checked' : '') + ' style="accent-color:#C5A869;width:18px;height:18px;" />' +
              '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2"><path d="M4 10v4a2 2 0 0 0 2 2h2l3 3V5L8 8H6a2 2 0 0 0-2 2z"/><path d="M15 9a4 4 0 0 1 0 6"/></svg>' +
              '<span>Possui cabo APRS K1 (enlace por r\u00E1dio)</span>' +
            '</label>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Equipamentos do turno</label>' +
              '<div class="az-rede-chip-group">' + toggleListChips(extProf.equipments, SHIFT_EQUIP_PRESETS, "data-rm-ext-equip") + '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Capacita\u00E7\u00F5es fixas</label>' +
              '<div class="az-rede-chip-group">' + toggleListChips(extProf.skills, SKILL_PRESETS, "data-rm-ext-skill") + '</div>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<label style="font:600 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Sistemas com acesso</label>' +
              '<div class="az-rede-chip-group">' + toggleListChips(extProf.systems, SYSTEM_PRESETS, "data-rm-ext-sys") + '</div>' +
            '</div>' +
            '<button type="button" id="azRedeProfSaveBtn" class="az-btn-primary" style="width:100%;padding:11px;">Salvar perfil</button>' +
          '</div>' +
        '</div>';
    } else if (ui.settingsSheet === "audio") {
      const beepOn = typeof localStorage !== "undefined" && localStorage.getItem("az_radio_beep") === "true";
      const curEng = (typeof localStorage !== "undefined" && localStorage.getItem("az_ptt_engine")) || "pcm_binary";
      const audioModes = [
        { id: "pcm_binary", label: "\u00C1udio de alta clareza" },
        { id: "webm_blocks", label: "Modo padr\u00E3o (economia)" },
        { id: "webrtc_p2p", label: "Chamada direta" }
      ];
      settingsSheetHtml =
        '<div id="azRedeSettingsSheet" class="az-rede-sheet-backdrop">' +
          '<div class="az-rede-sheet">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;">' +
              '<span style="font:700 16px system-ui,sans-serif;color:#F5F5F5;">\u00C1udio e R\u00E1dio</span>' +
              '<button type="button" id="azRedeSheetCloseBtn" class="az-btn-secondary" style="padding:6px 12px;font-size:12px;">Fechar</button>' +
            '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;">' +
              '<button type="button" id="azAudioMuteToggleBtn" class="az-btn-secondary" style="flex:1;">\u00C1udio ativo</button>' +
              '<button type="button" id="azTestSpeakerBtn" class="az-btn-secondary az-btn-secondary--gold" style="flex:1;">Testar som</button>' +
            '</div>' +
            '<label style="display:flex;align-items:center;gap:10px;padding:8px 0;font:500 13.5px system-ui,sans-serif;color:#F5F5F5;cursor:pointer;">' +
              '<input type="checkbox" id="azRadioBeepToggle"' + (beepOn ? ' checked' : '') + ' style="accent-color:#C5A869;width:16px;height:16px;" /> Bip ao finalizar transmiss\u00E3o' +
            '</label>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<label style="font:600 12px system-ui,sans-serif;color:#9CA3AF;">Qualidade de transmiss\u00E3o</label>' +
              '<div class="az-rede-chip-group">' +
                audioModes.map(function (am) {
                  return '<button type="button" data-rm-audio-pick="' + am.id + '" class="az-rede-chip' + (curEng === am.id ? ' is-active' : '') + '">' + escHtml(am.label) + '</button>';
                }).join("") +
              '</div>' +
            '</div>' +
            '<button type="button" id="azPttHoldBtn" class="az-btn-primary" style="width:100%;padding:12px;">Segure para transmitir</button>' +
          '</div>' +
        '</div>';
    } else if (ui.settingsSheet === "security") {
      const myCode = getMyUserCode();
      const parsedCode = (global.AzTransport && typeof global.AzTransport.parseUserCode === "function")
        ? global.AzTransport.parseUserCode(myCode)
        : null;
      const curSuffix = parsedCode ? (parsedCode.suffix || "") : "";
      const suffixes = [
        { id: "", label: "Padr\u00E3o" },
        { id: "1", label: "Principal (-1)" },
        { id: "2", label: "Secund\u00E1rio (-2)" },
        { id: "3", label: "Base (-3)" }
      ];
      const connOk = Boolean(global.AzTransport && typeof global.AzTransport.isInviteChannelConnected === "function" && global.AzTransport.isInviteChannelConnected());
      settingsSheetHtml =
        '<div id="azRedeSettingsSheet" class="az-rede-sheet-backdrop">' +
          '<div class="az-rede-sheet">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;">' +
              '<span style="font:700 16px system-ui,sans-serif;color:#F5F5F5;">Seguran\u00E7a e Sess\u00E3o</span>' +
              '<button type="button" id="azRedeSheetCloseBtn" class="az-btn-secondary" style="padding:6px 12px;font-size:12px;">Fechar</button>' +
            '</div>' +
            '<div style="background:#0D0D0D;border-radius:10px;padding:12px;display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
              '<div>' +
                '<div style="font:500 12px system-ui,sans-serif;color:#8E8E93;">C\u00F3digo fixo do perfil</div>' +
                '<div class="az-rede-code-mono" style="font-size:18px;font-weight:800;color:#C5A869;">' + escHtml(myCode) + '</div>' +
              '</div>' +
              '<span style="font:600 12px system-ui,sans-serif;color:' + (connOk ? '#C5A869' : '#8E8E93') + ';">' + (connOk ? 'Conectado' : 'Offline') + '</span>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:6px;">' +
              '<label style="font:600 12px system-ui,sans-serif;color:#9CA3AF;">Identifica\u00E7\u00E3o do aparelho</label>' +
              '<div class="az-rede-chip-group">' +
                suffixes.map(function (sf) {
                  return '<button type="button" data-rm-suffix-pick="' + sf.id + '" class="az-rede-chip' + (curSuffix === sf.id ? ' is-active' : '') + '">' + escHtml(sf.label) + '</button>';
                }).join("") +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';
    }

    let forwardModalHtml = "";
    if (ui.forwardMsgDraft) {
      const targetConvs = getFilteredConversationList();
      forwardModalHtml =
        '<div id="azRedeForwardModal" class="az-rede-sheet-backdrop">' +
          '<div class="az-rede-sheet" style="max-height:76vh;overflow-y:auto;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;">' +
              '<span style="font:700 16px system-ui,sans-serif;color:#F5F5F5;">Encaminhar mensagem</span>' +
              '<button type="button" id="azRedeForwardCloseBtn" class="az-btn-secondary" style="padding:5px 10px;font-size:12px;">Cancelar</button>' +
            '</div>' +
            '<div style="font:400 12px system-ui,sans-serif;color:#9CA3AF;background:#0D0D0D;padding:8px 10px;border-radius:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' +
              escHtml(ui.forwardMsgDraft.text || (ui.forwardMsgDraft.imageData ? "Foto" : "Anexo")) +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:4px;">' +
              targetConvs.map(function (tc) {
                const subLbl = isGroupConversation(tc) ? "Grupo" : "Conversa direta";
                return '<button type="button" data-rm-fwd-target="' + escHtml(tc.id) + '" style="width:100%;text-align:left;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#161616;color:#F5F5F5;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;">' +
                  '<span style="font:600 13.5px system-ui,sans-serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(tc.title || tc.id) + '</span>' +
                  '<span style="font:500 12px system-ui,sans-serif;color:#C5A869;flex-shrink:0;">' + subLbl + '</span>' +
                '</button>';
              }).join("") +
            '</div>' +
          '</div>' +
        '</div>';
    }

    let convActionModalHtml = "";
    if (ui.convActionTarget && state.conversations[ui.convActionTarget]) {
      const targetC = state.conversations[ui.convActionTarget];
      const canDeleteConv = targetC.id !== "__GUARNICAO__" && targetC.id !== "__MURAL__" && targetC.id !== "__INFORMES__";
      convActionModalHtml =
        '<div id="azRedeConvActionModal" class="az-rede-sheet-backdrop">' +
          '<div class="az-rede-sheet">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;">' +
              '<span style="font:700 15px system-ui,sans-serif;color:#F5F5F5;">' + escHtml(targetC.title || "Conversa") + '</span>' +
              '<button type="button" id="azRedeConvActionCloseBtn" class="az-btn-secondary" style="padding:5px 10px;font-size:12px;">Fechar</button>' +
            '</div>' +
            '<button type="button" id="azRedeConvActionClearBtn" class="az-btn-secondary" style="width:100%;justify-content:center;">Limpar mensagens</button>' +
            '<button type="button" id="azRedeConvActionArchiveBtn" class="az-btn-secondary" style="width:100%;justify-content:center;">' + (targetC.archived ? "Desarquivar conversa" : "Arquivar conversa") + '</button>' +
            (canDeleteConv ? '<button type="button" id="azRedeConvActionDeleteBtn" class="az-btn-secondary" style="width:100%;justify-content:center;color:#EF4444;border-color:rgba(239,68,68,0.4);">Apagar conversa</button>' : '') +
          '</div>' +
        '</div>';
    }

    host.innerHTML =
      '<div id="azRedeShell" style="position:relative;flex:1;min-height:0;width:100%;display:flex;flex-direction:column;background:#0D0D0D;color:#F5F5F5;overflow:hidden;">' +
        subTabsBarHtml +
        drawerHtml +
        bodyHtml +
        settingsSheetHtml +
        memberModalHtml +
        forwardModalHtml +
        convActionModalHtml +
      '</div>';

    bindRedeDomEvents(host);
    if (ui.subView === "feed" && global.AzMapMural && typeof global.AzMapMural.renderInto === "function") {
      global.AzMapMural.renderInto(document.getElementById("azRedeFeedHost"));
    }
  }

  function bindRedeDomEvents(host) {
    const byId = function (id) { return document.getElementById(id); };
    const topMenuBtn = byId("azRedeTopMenuBtn");
    if (topMenuBtn) {
      topMenuBtn.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        ui.topDrawerOpen = !ui.topDrawerOpen;
        renderView();
      };
    }

    const scroller = byId("azRedeMessagesScroller");
    const scrollBottomBtn = byId("azRedeScrollBottomBtn");
    const syncScrollBottomBtn = function () {
      if (!scroller || !scrollBottomBtn) return;
      const distFromBottom = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight;
      if (distFromBottom > 120) scrollBottomBtn.classList.add("is-visible");
      else scrollBottomBtn.classList.remove("is-visible");
    };
    if (scrollBottomBtn && scroller) {
      scrollBottomBtn.onclick = function () {
        scroller.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
      };
    }
    if (scroller) {
      if (ui._preserveScrollDelta) {
        const deltaH = scroller.scrollHeight - ui._preserveScrollDelta.prevHeight;
        scroller.scrollTop = Math.max(0, ui._preserveScrollDelta.prevTop + Math.max(0, deltaH));
        ui._preserveScrollDelta = null;
      } else {
        scroller.scrollTop = scroller.scrollHeight;
      }
      ui.lastScrollTop = scroller.scrollTop;
      syncScrollBottomBtn();
      scroller.addEventListener("scroll", function () {
        const cur = scroller.scrollTop;
        const delta = cur - ui.lastScrollTop;
        ui.lastScrollTop = cur;
        syncScrollBottomBtn();
        if (cur <= 20 && delta < 0 && !ui._loadingMoreHistory && ui.activeConvId) {
          ui._loadingMoreHistory = true;
          ui.chatHistoryLimit = (ui.chatHistoryLimit || 50) + 50;
          loadConversationFromStore(ui.activeConvId, ui.chatHistoryLimit, true);
          setTimeout(function () { ui._loadingMoreHistory = false; }, 350);
        }
        if (delta > 10 && cur > 24 && !ui.barsCollapsed) {
          ui.barsCollapsed = true;
          const b1 = byId("azRedeSecondaryBars"), b2 = byId("azRedeConvTopCollapse");
          if (b1) { b1.style.maxHeight = "0px"; b1.style.opacity = "0"; }
          if (b2) { b2.style.maxHeight = "0px"; b2.style.opacity = "0"; b2.style.padding = "0px"; }
        } else if ((delta < -10 || cur <= 8) && ui.barsCollapsed) {
          ui.barsCollapsed = false;
          const b1 = byId("azRedeSecondaryBars"), b2 = byId("azRedeConvTopCollapse");
          if (b1) { b1.style.maxHeight = "92px"; b1.style.opacity = "1"; }
          if (b2) { b2.style.maxHeight = "160px"; b2.style.opacity = "1"; b2.style.padding = "5px 8px"; }
        }
      }, { passive: true });
    }

    host.querySelectorAll("[data-rm-subview]").forEach(function (b) { b.onclick = function () { ui.subView = b.getAttribute("data-rm-subview") || "conversas"; ui.topDrawerOpen = false; renderView(); }; });
    host.querySelectorAll("[data-rm-infotab]").forEach(function (b) { b.onclick = function () { ui.infoTab = b.getAttribute("data-rm-infotab") || "informes"; renderView(); }; });
    host.querySelectorAll("[data-rm-pdf-cat]").forEach(function (b) { b.onclick = function () { ui.pdfCatFilter = b.getAttribute("data-rm-pdf-cat") || "Todos"; renderView(); }; });
    host.querySelectorAll("[data-rm-pdf-upload-cat]").forEach(function (b) { b.onclick = function () { ui.pdfUploadCat = b.getAttribute("data-rm-pdf-upload-cat") || "Alvos / Pilas"; renderView(); }; });
    const pdfUpBtn = byId("azRedePdfUploadBtn"), pdfFileInp = byId("azRedePdfFileInp");
    if (pdfUpBtn && pdfFileInp) {
      pdfUpBtn.onclick = function () { pdfFileInp.click(); };
      pdfFileInp.onchange = function () {
        const f = pdfFileInp.files && pdfFileInp.files[0]; if (!f) return;
        const titleVal = String(byId("azRedePdfTitleInp")?.value || "").trim() || f.name.replace(/\.pdf$/i, "");
        const catVal = ui.pdfUploadCat || "Alvos / Pilas";
        const reader = new FileReader();
        reader.onload = function (ev) {
          const list = loadRedePdfsSync().slice();
          list.unshift({
            id: "pdf_" + Date.now().toString(36),
            title: titleVal,
            category: catVal,
            fileName: f.name,
            sizeKb: Math.max(1, Math.round(f.size / 1024)),
            dataUrl: ev.target.result,
            createdAt: Date.now()
          });
          saveRedePdfs(list);
          const Az = getAz(); if (Az && Az.showToast) Az.showToast("PDF salvo em " + catVal, 2200);
          renderView();
        };
        reader.readAsDataURL(f);
      };
    }
    host.querySelectorAll("[data-rm-pdf-view]").forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute("data-rm-pdf-view");
        const doc = loadRedePdfsSync().find(function (x) { return x.id === id; });
        if (!doc || !doc.dataUrl) return;
        let ov = byId("azRedePdfViewerOverlay");
        if (!ov) {
          ov = document.createElement("div");
          ov.id = "azRedePdfViewerOverlay";
          ov.style.cssText = "position:fixed;inset:0;z-index:100160;background:rgba(0,0,0,0.92);display:flex;flex-direction:column;padding:12px;";
          document.body.appendChild(ov);
        }
        ov.innerHTML =
          '<div style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#0D0D0D;border:1px solid #C5A869;border-radius:10px 10px 0 0;">' +
            '<span style="font:800 12px system-ui,sans-serif;color:#C5A869;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(doc.title || doc.fileName) + '</span>' +
            '<button type="button" id="azClosePdfViewerBtn" style="padding:5px 10px;border-radius:6px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:800 12px system-ui,sans-serif;cursor:pointer;">Fechar</button>' +
          '</div>' +
          '<iframe src="' + escHtml(doc.dataUrl) + '" style="flex:1;width:100%;border:1px solid #C5A869;border-top:none;border-radius:0 0 10px 10px;background:#161616;"></iframe>';
        ov.style.display = "flex";
        const cl = byId("azClosePdfViewerBtn");
        if (cl) cl.onclick = function () { ov.style.display = "none"; ov.innerHTML = ""; };
      };
    });
    host.querySelectorAll("[data-rm-pdf-dl]").forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute("data-rm-pdf-dl");
        const doc = loadRedePdfsSync().find(function (x) { return x.id === id; });
        if (!doc || !doc.dataUrl) return;
        const a = document.createElement("a");
        a.href = doc.dataUrl;
        a.download = doc.fileName || (doc.title + ".pdf");
        document.body.appendChild(a);
        a.click();
        a.remove();
      };
    });
    const copyHeaderCodeBtn = byId("azRedeCopyHeaderCodeBtn");
    if (copyHeaderCodeBtn) {
      copyHeaderCodeBtn.onclick = function () { copyUserCodeToClipboard(getMyUserCode()); };
    }
    const grpAddFriendToggle = byId("azRedeGroupAddFriendToggleBtn");
    if (grpAddFriendToggle) {
      grpAddFriendToggle.onclick = function () {
        ui.groupAddFriendOpen = !ui.groupAddFriendOpen;
        renderView();
      };
    }
    const grpAddSelBtn = byId("azRedeGroupAddSelectedBtn");
    if (grpAddSelBtn) {
      grpAddSelBtn.onclick = function () {
        const conv = state.conversations[ui.activeConvId];
        if (!conv) return;
        const checks = host.querySelectorAll("[data-rm-group-friend-uid]:checked");
        let addedCount = 0;
        checks.forEach(function (chk) {
          const fUid = chk.getAttribute("data-rm-group-friend-uid") || "";
          const fName = chk.getAttribute("data-rm-group-friend-name") || fUid;
          const fNum = chk.getAttribute("data-rm-group-friend-num") || "";
          if (!fUid) return;
          ensureParticipante(conv.id, fUid, "MEMBRO");
          if (global.AzTransport && typeof global.AzTransport.publishInviteSignal === "function") {
            const invInfo = ensureGroupInviteState(conv, false);
            global.AzTransport.publishInviteSignal({
              type: "FRIEND_REQUEST",
              fromId: getOrCreateUserNumber(),
              fromUid: getMyUserCode(),
              fromName: myProfile.indicativo,
              toId: fNum,
              toUid: fUid,
              groupInvite: invInfo ? invInfo.uri : "",
              timestamp: Date.now()
            });
          }
          addedCount++;
        });
        ui.groupAddFriendOpen = false;
        persistState();
        const Az = getAz();
        if (Az && typeof Az.showToast === "function") {
          Az.showToast(addedCount > 0 ? (addedCount + " amigo(s) adicionado(s) ao grupo.") : "Selecione ao menos um amigo.", 2000);
        }
        renderView();
      };
    }
    const grpCopyLinkBtn = byId("azRedeGroupCopyLinkBtn");
    if (grpCopyLinkBtn) {
      grpCopyLinkBtn.onclick = function () {
        const conv = state.conversations[ui.activeConvId];
        const inv = ensureGroupInviteState(conv, false);
        if (inv) copyUserCodeToClipboard(inv.uri);
      };
    }
    const grpShareLinkBtn = byId("azRedeGroupShareLinkBtn");
    if (grpShareLinkBtn) {
      grpShareLinkBtn.onclick = function () {
        const conv = state.conversations[ui.activeConvId];
        const inv = ensureGroupInviteState(conv, false);
        if (!inv) return;
        if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
          navigator.share({
            title: "AZIMUTE \u2014 Convite de Grupo",
            text: "Entre no grupo " + (conv.title || inv.roomId) + " no AZIMUTE",
            url: inv.uri
          }).catch(function () {
            copyUserCodeToClipboard(inv.uri);
          });
        } else {
          copyUserCodeToClipboard(inv.uri);
        }
      };
    }
    const grpRenewBtn = byId("azRedeGroupRenewTokenBtn");
    if (grpRenewBtn) {
      grpRenewBtn.onclick = function () {
        const conv = state.conversations[ui.activeConvId];
        if (!conv) return;
        ensureGroupInviteState(conv, true);
        const Az = getAz();
        if (Az && typeof Az.showToast === "function") Az.showToast("C\u00F3digo do grupo renovado. Link anterior invalidado.", 2200);
        renderView();
      };
    }
    const openRedeQrModal = function (initialTab, mode) {
      if (!global.AzQrModal || typeof global.AzQrModal.open !== "function") return;
      const myCode = getMyUserCode();
      const tac = getTac();
      global.AzQrModal.open({
        initialTab: initialTab || "scan",
        mode: mode || "tabs",
        myCode: myCode,
        qrSvg: myCode ? buildLocalQrSvg("azimute://u/" + myCode, 160) : "",
        currentRoomCode: normalizeRoomCodeRede(tac && tac.roomCode),
        resolveProfile: function (code) {
          const norm = String(code || "").trim().toUpperCase();
          const fr = (state.friends || []).find(function (f) { return f && String(f.uid || "").toUpperCase() === norm; });
          if (fr) return { qra: fr.qra || norm, photoUrl: fr.photoUrl || "", role: fr.funcRole || "" };
          const dbU = state.db && state.db.usuarios ? Object.values(state.db.usuarios).find(function (u) { return u && String(u.id || "").toUpperCase() === norm; }) : null;
          if (dbU) return { qra: dbU.nome || norm, photoUrl: dbU.foto || "", role: dbU.posto_graduacao || "" };
          return null;
        },
        onCopy: function (txt) {
          const Az = getAz();
          if (Az && typeof Az.showToast === "function") Az.showToast("Copiado: " + txt, 2000);
        },
        onAddUser: function (parsed) {
          if (!parsed || !parsed.code) return;
          if (!(state.sentInvites || []).some(function (s) { return s && (s.toUid === parsed.code || s.toUserNumber === parsed.code); })) {
            state.sentInvites = state.sentInvites || [];
            state.sentInvites.unshift({
              toUserNumber: "",
              toUid: parsed.code,
              ts: Date.now()
            });
          }
          if (global.AzTransport) {
            if (typeof global.AzTransport.startUserInviteChannel === "function") global.AzTransport.startUserInviteChannel();
            if (typeof global.AzTransport.flushInviteOutbox === "function") global.AzTransport.flushInviteOutbox();
          }
          const conv = ensureDirectConversation(parsed.code, parsed.code, "", "");
          if (conv) {
            ui.activeConvId = conv.id;
            ui.convScreen = "chat";
            ui.convInfoOpen = false;
            ui.chatHistoryLimit = 50;
            loadConversationFromStore(conv.id, 50, false);
            persistState();
            renderView();
          }
          const Az = getAz();
          if (Az && typeof Az.showToast === "function") Az.showToast("Convite enviado para " + parsed.code, 2200);
        },
        onJoinGroup: function (parsed) {
          if (!parsed || !parsed.roomId) return;
          const Az = getAz();
          if (parsed.exp && Number(parsed.exp) > 0 && Date.now() > Number(parsed.exp)) {
            if (Az && typeof Az.showToast === "function") Az.showToast("Convite expirado para o grupo " + parsed.roomId, 2600);
            return;
          }
          const existingConv = Object.values(state.conversations || {}).find(function (c) {
            if (!c || c.kind === "direct") return false;
            const rc = String(c.roomCode || c.id || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
            return rc === parsed.roomId;
          });
          if (existingConv && existingConv.inviteToken && parsed.token && String(existingConv.inviteToken) !== String(parsed.token)) {
            if (Az && typeof Az.showToast === "function") Az.showToast("C\u00F3digo de grupo inv\u00E1lido ou renovado.", 2600);
            return;
          }
          if (global.AzTransport && typeof global.AzTransport.joinRoomChannel === "function") {
            global.AzTransport.joinRoomChannel(parsed.roomId);
          }
          let targetConv = existingConv;
          if (!targetConv) {
            const cid = "grp_" + parsed.roomId;
            targetConv = state.conversations[cid] || {
              id: cid,
              kind: "garrison",
              tipo: "grupo",
              title: parsed.roomId,
              roomCode: parsed.roomId,
              inviteToken: parsed.token || "",
              inviteExp: parsed.exp || 0,
              unread: 0,
              pinnedMsgIds: [],
              messages: []
            };
            state.conversations[cid] = targetConv;
          } else if (parsed.token) {
            targetConv.inviteToken = parsed.token;
            if (parsed.exp) targetConv.inviteExp = parsed.exp;
          }
          ui.activeConvId = targetConv.id;
          ui.convScreen = "chat";
          ui.convInfoOpen = false;
          ui.chatHistoryLimit = 50;
          persistState();
          loadConversationFromStore(targetConv.id, 50, false);
          if (Az && typeof Az.showToast === "function") Az.showToast("Entrando no grupo " + parsed.roomId, 2200);
          renderView();
        },
        onJoinRoomForm: function (rc, pw) {
          const code = normalizeRoomCodeRede(rc);
          if (!code) return;
          const Az = getAz();
          if (Az && typeof Az.joinRoom === "function") {
            Az.joinRoom(code, pw || "");
          } else if (global.AzTransport && typeof global.AzTransport.joinRoomChannel === "function") {
            global.AzTransport.joinRoomChannel(code);
          }
          if (Az && typeof Az.showToast === "function") Az.showToast("Conectando na sala " + code, 2000);
          renderView();
        },
        onNewGroup: function () {
          const title = "Novo Grupo";
          const gid = makeId("grp");
          const roomCode = ("GRP-" + Math.random().toString(36).slice(2, 6)).toUpperCase();
          state.conversations[gid] = {
            id: gid,
            kind: "garrison",
            tipo: "grupo",
            title: title,
            roomCode: roomCode,
            unread: 0,
            pinnedMsgIds: [],
            messages: []
          };
          ui.activeConvId = gid;
          ui.convScreen = "chat";
          ui.convInfoOpen = true;
          persistState();
          renderView();
        }
      });
    };
    const headerAprsBtn = byId("azRedeHeaderAprsBtn");
    if (headerAprsBtn) headerAprsBtn.onclick = function () { openAprsK1Modal(); };
    const headerQrBtn = byId("azRedeHeaderQrBtn");
    if (headerQrBtn) headerQrBtn.onclick = function () { openRedeQrModal("scan", "scan_only"); };
    const fabAddBtn = byId("azRedeFabAddBtn");
    if (fabAddBtn) fabAddBtn.onclick = function () { openRedeQrModal("scan", "scan_only"); };
    const roomBadgeBtn = byId("azRedeRoomBadgeBtn");
    if (roomBadgeBtn) roomBadgeBtn.onclick = function () { openRedeQrModal("room"); };
    const profQrBtn = byId("azRedeProfQrBtn");
    if (profQrBtn) profQrBtn.onclick = function () { openRedeQrModal("mycode", "mycode_only"); };
    const addQrBtn = byId("azRedeAddQrBtn");
    if (addQrBtn) addQrBtn.onclick = function () { openRedeQrModal("scan", "scan_only"); };
    const addNewGroupRow = byId("azRedeAddNewGroupRow");
    if (addNewGroupRow) {
      addNewGroupRow.onclick = function () {
        ui.newGroupStep = 1;
        ui.newGroupSearch = "";
        ui.newGroupSelected = {};
        ui.newGroupName = "";
        ui.newGroupPhoto = "";
        renderView();
      };
    }
    const addMyQrRow = byId("azRedeAddMyQrRow");
    if (addMyQrRow) addMyQrRow.onclick = function () { openRedeQrModal("mycode", "mycode_only"); };

    // Novo grupo em 2 passos (estilo WhatsApp)
    const ngBackBtn = byId("azRedeNgBackBtn");
    if (ngBackBtn) {
      ngBackBtn.onclick = function () {
        ui.newGroupStep = ui.newGroupStep === 2 ? 1 : 0;
        renderView();
      };
    }
    const ngNextBtn = byId("azRedeNgNextBtn");
    if (ngNextBtn) ngNextBtn.onclick = function () { ui.newGroupStep = 2; renderView(); };
    const ngSearchInp = byId("azRedeNgSearchInp");
    if (ngSearchInp) {
      ngSearchInp.oninput = function () {
        ui.newGroupSearch = ngSearchInp.value;
        renderView();
        const el = byId("azRedeNgSearchInp");
        if (el) { el.focus(); try { el.setSelectionRange(el.value.length, el.value.length); } catch (_) {} }
      };
    }
    host.querySelectorAll("[data-rm-ng-pick]").forEach(function (cb) {
      cb.onchange = function () {
        const k = cb.getAttribute("data-rm-ng-pick");
        if (!k) return;
        ui.newGroupSelected = ui.newGroupSelected || {};
        ui.newGroupSelected[k] = Boolean(cb.checked);
        renderView();
      };
    });
    const ngPhotoInp = byId("azRedeNgPhotoInp");
    if (ngPhotoInp) {
      ngPhotoInp.onchange = function () {
        const f = ngPhotoInp.files && ngPhotoInp.files[0];
        if (!f) return;
        const rd = new FileReader();
        rd.onload = function () {
          const img = new Image();
          img.onload = function () {
            const cv = document.createElement("canvas");
            cv.width = 160; cv.height = 160;
            cv.getContext("2d").drawImage(img, 0, 0, 160, 160);
            ui.newGroupPhoto = cv.toDataURL("image/jpeg", 0.72);
            renderView();
          };
          img.src = String(rd.result || "");
        };
        rd.readAsDataURL(f);
      };
    }
    const ngNameInp = byId("azRedeNgNameInp");
    if (ngNameInp) ngNameInp.oninput = function () { ui.newGroupName = ngNameInp.value; };
    const ngCreateBtn = byId("azRedeNgCreateBtn");
    if (ngCreateBtn) {
      ngCreateBtn.onclick = function () {
        const rawName = String((ngNameInp ? ngNameInp.value : ui.newGroupName) || "").trim() || ("Grupo " + String(Date.now()).slice(-4));
        const gid = "grp_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 5);
        const roomCode = ("GRP" + gid.slice(-5)).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
        const conv = {
          id: gid,
          kind: "garrison",
          tipo: "grupo",
          title: rawName.slice(0, 36),
          roomCode: roomCode,
          unread: 0,
          pinnedMsgIds: [],
          messages: []
        };
        state.conversations[gid] = conv;
        ensureGroupInviteState(conv, true);
        ensureMapCallState(conv);
        if (ui.newGroupPhoto) setRoomAvatarUrl(gid, ui.newGroupPhoto);
        const selKeys = Object.keys(ui.newGroupSelected || {}).filter(function (k) { return Boolean(ui.newGroupSelected[k]); });
        selKeys.forEach(function (k) {
          const fr = (state.friends || []).find(function (f) { return f && String(f.uid || f.userNumber) === k; });
          if (fr) {
            upsertUsuario({ id: fr.uid || k, userNumber: fr.userNumber || "", nome: fr.qra || k, posto_graduacao: fr.funcRole || "" });
            upsertParticipante(gid, fr.uid || k, "membro");
          }
        });
        ui.newGroupStep = 0;
        ui.newGroupSelected = {};
        ui.newGroupName = "";
        ui.newGroupPhoto = "";
        ui.subView = "grupo";
        ui.convScreen = "chat";
        ui.activeConvId = gid;
        ui.convInfoOpen = false;
        ui.mapCallOpen = false;
        persistState();
        renderView();
      };
    }

    // Chamada no Mapa (1 grupo ativo por vez)
    const mapCallBtn = byId("azRedeGroupMapCallBtn");
    if (mapCallBtn) {
      mapCallBtn.onclick = function () {
        ui.mapCallOpen = !ui.mapCallOpen;
        if (ui.mapCallOpen) ui.convInfoOpen = false;
        renderView();
      };
    }
    const grpQrQuickBtn = byId("azRedeGroupQrQuickBtn");
    if (grpQrQuickBtn) {
      grpQrQuickBtn.onclick = function () {
        ui.convInfoOpen = true;
        ui.mapCallOpen = false;
        renderView();
      };
    }
    const mcEditToggle = byId("azRedeMapCallEditToggleBtn");
    if (mcEditToggle) {
      mcEditToggle.onclick = function () {
        ui.mapCallEditOpen = !ui.mapCallEditOpen;
        renderView();
      };
    }
    host.querySelectorAll("[data-rm-mc-tname]").forEach(function (inp) {
      inp.onchange = function () {
        const conv = state.conversations[ui.activeConvId];
        const mc = ensureMapCallState(conv);
        const tid = inp.getAttribute("data-rm-mc-tname");
        const tm = mc && mc.teams.find(function (t) { return t.id === tid; });
        if (tm) { tm.name = String(inp.value || tm.name).trim().slice(0, 20) || tm.name; persistState(); }
      };
    });
    host.querySelectorAll("[data-rm-mc-tcolor]").forEach(function (sel) {
      sel.onchange = function () {
        const conv = state.conversations[ui.activeConvId];
        const mc = ensureMapCallState(conv);
        const tid = sel.getAttribute("data-rm-mc-tcolor");
        const tm = mc && mc.teams.find(function (t) { return t.id === tid; });
        const colObj = MAP_CALL_TEAM_COLORS.find(function (c) { return c.id === sel.value; });
        if (tm && colObj) {
          tm.colorId = colObj.id;
          tm.hex = colObj.hex;
          tm.stroke = colObj.stroke || "";
          persistState();
          renderView();
        }
      };
    });
    const mcAddTeamBtn = byId("azRedeMapCallAddTeamBtn");
    if (mcAddTeamBtn) {
      mcAddTeamBtn.onclick = function () {
        const conv = state.conversations[ui.activeConvId];
        const mc = ensureMapCallState(conv);
        if (!mc) return;
        const idx = mc.teams.length;
        const colObj = MAP_CALL_TEAM_COLORS[idx % MAP_CALL_TEAM_COLORS.length];
        mc.teams.push({
          id: "eq" + (idx + 1) + "_" + Date.now().toString(36),
          name: "Equipe " + (idx + 1),
          colorId: colObj.id,
          hex: colObj.hex,
          stroke: colObj.stroke || ""
        });
        persistState();
        renderView();
      };
    }
    host.querySelectorAll("[data-rm-mc-team]").forEach(function (b) {
      b.onclick = function () {
        ui.mapCallTeamId = b.getAttribute("data-rm-mc-team") || "";
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-mc-role]").forEach(function (b) {
      b.onclick = function () {
        ui.mapCallRoleId = b.getAttribute("data-rm-mc-role") || "";
        renderView();
      };
    });
    const mcJoinBtn = byId("azRedeMapCallJoinBtn");
    if (mcJoinBtn) {
      mcJoinBtn.onclick = function () {
        const conv = state.conversations[ui.activeConvId];
        const mc = ensureMapCallState(conv);
        if (!conv || !mc) return;
        const tm = mc.teams.find(function (t) { return t.id === ui.mapCallTeamId; }) || mc.teams[0];
        const roleMeta = resolveRoleMeta(ui.mapCallRoleId || myProfile.funcao);
        const Az = getAz();
        const tac = getTac();
        myProfile.funcao = roleMeta.id;
        try {
          localStorage.setItem("az_tac_crew_role_v1", roleMeta.id);
          localStorage.setItem("az_tac_my_shape", roleMeta.shape);
          localStorage.setItem("az_tac_my_color_hex", tm.hex);
          localStorage.setItem("az_active_map_call_conv_v1", conv.id);
        } catch (_) {}
        if (tac) {
          tac.myCrewRole = roleMeta.id;
          tac.myShape = roleMeta.shape;
          tac.myColorHex = tm.hex;
          tac.mySubroomId = tm.id;
          tac.mySubroomName = tm.name;
        }
        if (Az && typeof Az.setCrewRole === "function") {
          try { Az.setCrewRole(roleMeta.id); } catch (_) {}
        }
        const roomCode = normalizeRoomCodeRede(conv.roomCode || conv.id);
        if (global.AzTransport && typeof global.AzTransport.joinRoomChannel === "function") {
          try { global.AzTransport.joinRoomChannel(roomCode); } catch (_) {}
        }
        ui.activeMapCallConvId = conv.id;
        ui.mapCallOpen = false;
        mc.roster[myProfile.uid] = { qra: myProfile.indicativo, teamId: tm.id, teamName: tm.name, hex: tm.hex, role: roleMeta.id, ts: Date.now() };
        sendMessage({ text: "Entrou na Chamada no Mapa • " + tm.name + " (" + roleMeta.label + ")" });
        persistState();
        if (typeof global.showView === "function") global.showView("gps");
        if (Az && typeof Az.showToast === "function") Az.showToast("Chamada ativa: " + conv.title + " • " + tm.name, 2400);
      };
    }
    const mcLeaveBtn = byId("azRedeMapCallLeaveBtn");
    if (mcLeaveBtn) {
      mcLeaveBtn.onclick = function () {
        ui.activeMapCallConvId = "";
        ui.mapCallOpen = false;
        try { localStorage.removeItem("az_active_map_call_conv_v1"); } catch (_) {}
        const Az = getAz();
        if (Az && typeof Az.showToast === "function") Az.showToast("Saiu da Chamada no Mapa.", 1800);
        renderView();
      };
    }
    const convClearBtn = byId("azRedeConvClearBtn");
    if (convClearBtn) {
      convClearBtn.onclick = function () {
        const cid = ui.activeConvId;
        if (!cid) return;
        const ok = (typeof global.confirm === "function") ? global.confirm("Apagar todas as mensagens desta conversa?") : true;
        if (!ok) return;
        clearConversationHistory(cid);
        ui.convInfoOpen = false;
        const Az = getAz();
        if (Az && Az.showToast) Az.showToast("Mensagens apagadas.", 1800);
        renderView();
      };
    }
    const convArchiveBtn = byId("azRedeConvArchiveBtn");
    if (convArchiveBtn) {
      convArchiveBtn.onclick = function () {
        const cid = ui.activeConvId;
        if (!cid) return;
        const archivedNow = toggleArquivarConversa(cid);
        ui.convInfoOpen = false;
        ui.convScreen = "inbox";
        const Az = getAz();
        if (Az && Az.showToast) Az.showToast(archivedNow ? "Conversa arquivada." : "Conversa restaurada.", 1800);
        renderView();
      };
    }
    const copyProfCodeBtn = byId("azRedeCopyProfileCodeBtn");
    if (copyProfCodeBtn) {
      copyProfCodeBtn.onclick = function () { copyUserCodeToClipboard(getMyUserCode()); };
    }
    const copyNumBtn = byId("azRedeCopyUserNumBtn");
    if (copyNumBtn) {
      copyNumBtn.onclick = function () {
        const num = getOrCreateUserNumber();
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(num);
        } catch (_) {}
        const Az = getAz(); if (Az && Az.showToast) Az.showToast("Número copiado: " + num, 2000);
      };
    }
    const sendFriendInvBtn = byId("azRedeSendFriendInvBtn");
    if (sendFriendInvBtn) {
      sendFriendInvBtn.onclick = function () {
        const inp = byId("azRedeAddNumInp");
        const rawInput = String(inp ? inp.value : "").trim();
        const parsedCode = (global.AzTransport && typeof global.AzTransport.parseUserCode === "function")
          ? global.AzTransport.parseUserCode(rawInput)
          : null;
        const targetNum = parsedCode ? "" : rawInput.replace(/\D+/g, "");
        const myNum = getOrCreateUserNumber();
        const myCode = getMyUserCode();
        const myParsed = (global.AzTransport && typeof global.AzTransport.parseUserCode === "function")
          ? global.AzTransport.parseUserCode(myCode)
          : null;
        const Az = getAz();
        if (!parsedCode && (!targetNum || targetNum.length < 4)) {
          if (Az && Az.showToast) Az.showToast("Digite um c\u00F3digo AZ-XXXX v\u00E1lido ou n\u00FAmero.", 2000);
          return;
        }
        if ((parsedCode && myParsed && parsedCode.baseCode === myParsed.baseCode) || (targetNum && targetNum === myNum)) {
          if (Az && Az.showToast) Az.showToast("Este j\u00E1 \u00E9 o seu c\u00F3digo de usu\u00E1rio.", 2000);
          return;
        }
        const alreadyFriend = (state.friends || []).some(function (f) {
          if (!f) return false;
          if (targetNum && String(f.userNumber) === targetNum) return true;
          if (parsedCode && f.uid) {
            const fp = (global.AzTransport && typeof global.AzTransport.parseUserCode === "function")
              ? global.AzTransport.parseUserCode(f.uid)
              : null;
            return Boolean(fp && fp.baseCode === parsedCode.baseCode) || String(f.uid) === parsedCode.fullCode;
          }
          return false;
        });
        if (alreadyFriend) {
          if (Az && Az.showToast) Az.showToast("Usu\u00E1rio j\u00E1 est\u00E1 na sua lista de amigos.", 2000);
          return;
        }
        const myQra = (myProfile.indicativo || "USUARIO") + (myProfile.funcao ? (" - " + myProfile.funcao) : "");
        const invId = makeId("finv");
        if (parsedCode) {
          if (!(state.sentInvites || []).some(function (s) { return String(s.toUid || "") === parsedCode.fullCode; })) {
            state.sentInvites.unshift({ id: invId, toUid: parsedCode.fullCode, toUserNumber: "", ts: Date.now(), status: "pending" });
          }
        } else if (!(state.sentInvites || []).some(function (s) { return String(s.toUserNumber) === targetNum; })) {
          state.sentInvites.unshift({ id: invId, toUserNumber: targetNum, ts: Date.now(), status: "pending" });
        }
        persistState();
        if (global.AzTransport && typeof global.AzTransport.publishInviteSignal === "function") {
          global.AzTransport.publishInviteSignal({
            type: "FRIEND_REQUEST",
            fromId: myNum,
            fromUid: myCode || myProfile.uid,
            fromName: myQra,
            fromAvatar: myProfile.emblemaDataUrl || "",
            toId: targetNum,
            toUid: parsedCode ? parsedCode.fullCode : "",
            timestamp: Date.now()
          });
        }
        broadcastRedeWirePacket({
          kind: "rede_pkt",
          subKind: "friend_invite",
          id: invId,
          toUserNumber: targetNum,
          fromUserNumber: myNum,
          fromUid: myUid,
          fromQra: myQra,
          fromRole: myProfile.funcao || "",
          fromVtr: myProfile.viaturaPrefixo || "",
          ts: Date.now()
        });
        if (inp) inp.value = "";
        if (Az && Az.showToast) Az.showToast("Convite enviado para #" + targetNum, 2200);
        renderView();
      };
    }
    host.querySelectorAll("[data-rm-inv-accept]").forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute("data-rm-inv-accept");
        const inv = (state.receivedInvites || []).find(function (x) { return x.id === id; });
        if (!inv) return;
        state.receivedInvites = (state.receivedInvites || []).filter(function (x) { return x.id !== id; });
        if (!(state.friends || []).some(function (f) { return String(f.userNumber) === String(inv.fromUserNumber); })) {
          state.friends.unshift({
            userNumber: String(inv.fromUserNumber),
            uid: String(inv.fromUid || ("num_" + inv.fromUserNumber)),
            qra: String(inv.fromQra || ("USER " + inv.fromUserNumber)),
            role: String(inv.fromRole || ""),
            vtr: String(inv.fromVtr || ""),
            addedAt: Date.now()
          });
        }
        ensureDirectConversation(inv.fromUid || ("num_" + inv.fromUserNumber), inv.fromQra || ("USER " + inv.fromUserNumber), inv.fromRole || "", inv.fromVtr || "");
        const tacObj = getTac();
        const myUid = (tacObj && tacObj.myId) || myProfile.uid;
        const myNum = getOrCreateUserNumber();
        const myQra = (myProfile.indicativo || "OPERADOR") + (myProfile.funcao ? (" - " + myProfile.funcao) : "");
        persistState();
        if (global.AzTransport && typeof global.AzTransport.publishInviteSignal === "function") {
          global.AzTransport.publishInviteSignal({
            type: "FRIEND_ACCEPT",
            fromId: myNum,
            fromUid: getMyUserCode() || myUid,
            fromName: myQra,
            fromAvatar: myProfile.emblemaDataUrl || "",
            toId: String(inv.fromUserNumber || ""),
            toUid: String(inv.fromUid || ""),
            timestamp: Date.now()
          });
        }
        broadcastRedeWirePacket({
          kind: "rede_pkt",
          subKind: "friend_accept",
          toUserNumber: String(inv.fromUserNumber),
          toUid: String(inv.fromUid || ""),
          fromUserNumber: myNum,
          fromUid: myUid,
          fromQra: myQra,
          fromRole: myProfile.funcao || "",
          fromVtr: myProfile.viaturaPrefixo || "",
          ts: Date.now()
        });
        const Az = getAz(); if (Az && Az.showToast) Az.showToast("Amigo adicionado: " + (inv.fromQra || inv.fromUserNumber), 2200);
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-inv-reject]").forEach(function (b) {
      b.onclick = function () {
        const id = b.getAttribute("data-rm-inv-reject");
        state.receivedInvites = (state.receivedInvites || []).filter(function (x) { return x.id !== id; });
        persistState();
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-friend-dm]").forEach(function (b) {
      b.onclick = function () {
        const key = b.getAttribute("data-rm-friend-dm");
        const fr = (state.friends || []).find(function (f) {
          return (f.userNumber && String(f.userNumber) === String(key)) || String(f.uid) === String(key);
        });
        if (!fr) return;
        const dm = ensureDirectConversation(fr.uid || ("num_" + fr.userNumber), fr.qra || fr.uid || ("USER " + fr.userNumber), fr.role || "", fr.vtr || "");
        ui.activeConvId = dm.id;
        ui.subView = "conversas";
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-friend-room]").forEach(function (b) {
      b.onclick = function () {
        const num = b.getAttribute("data-rm-friend-room");
        const fr = (state.friends || []).find(function (f) { return String(f.userNumber) === String(num); });
        if (!fr) return;
        const tacObj = getTac();
        const roomCode = (tacObj && tacObj.roomCode) ? String(tacObj.roomCode) : "";
        const Az = getAz();
        if (!roomCode) {
          if (Az && Az.showToast) Az.showToast("Entre ou crie uma sala na aba Salas antes de convidar.", 2400);
          return;
        }
        const myQra = (myProfile.indicativo || "OPERADOR") + (myProfile.funcao ? (" - " + myProfile.funcao) : "");
        broadcastRedeWirePacket({
          kind: "rede_pkt",
          subKind: "room_invite_friend",
          toUserNumber: String(fr.userNumber),
          toUid: String(fr.uid || ""),
          roomCode: roomCode,
          fromQra: myQra,
          ts: Date.now()
        });
        if (Az && Az.showToast) Az.showToast("Convite de sala (" + roomCode + ") enviado para " + (fr.qra || ("#" + fr.userNumber)), 2400);
      };
    });
    host.querySelectorAll("[data-rm-qfilter]").forEach(function (b) { b.onclick = function () { ui.quickFilter = b.getAttribute("data-rm-qfilter") || "todos"; ui.topDrawerOpen = false; renderView(); }; });
    host.querySelectorAll("[data-rm-conv]").forEach(function (b) { b.onclick = function () { ui.activeConvId = b.getAttribute("data-rm-conv") || "__GUARNICAO__"; ui.topDrawerOpen = false; markConversationMessagesRead(ui.activeConvId); renderView(); }; });
    host.querySelectorAll("[data-rm-topic]").forEach(function (b) {
      b.onclick = function () {
        const nextTopic = b.getAttribute("data-rm-topic") || "geral";
        ui.activeTopic = nextTopic;
        ui.topDrawerOpen = false;
        const tac = getTac();
        if (tac) {
          tac.commsScope = nextTopic.indexOf("team_") === 0 ? "subroom" : "all";
        }
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-unpin]").forEach(function (b) { b.onclick = function () { togglePinMessageInConv(ui.activeConvId, b.getAttribute("data-rm-unpin")); }; });
    host.querySelectorAll("[data-rm-msgmenu-btn]").forEach(function (b) {
      b.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        const mid = b.getAttribute("data-rm-msgmenu-btn");
        ui.activeMsgMenuId = ui.activeMsgMenuId === mid ? null : mid;
        renderView();
      };
    });
    host.querySelectorAll("article[data-rm-msgid]").forEach(function (art) {
      let pressTimer = null;
      const mid = art.getAttribute("data-rm-msgid");
      const clearTimer = function () { if (pressTimer) { clearTimeout(pressTimer); pressTimer = null; } };
      art.onpointerdown = function (ev) {
        if (ev && ev.target && ev.target.closest && ev.target.closest("button")) return;
        clearTimer();
        pressTimer = setTimeout(function () { ui.activeMsgMenuId = mid; renderView(); }, 420);
      };
      art.onpointerup = clearTimer;
      art.onpointercancel = clearTimer;
      art.onpointermove = clearTimer;
      art.oncontextmenu = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        clearTimer();
        ui.activeMsgMenuId = mid;
        renderView();
      };
    });
    if (ui.activeMsgMenuId) {
      host.onclick = function (ev) {
        if (ev && ev.target && ev.target.closest && (ev.target.closest("#azRedeMsgActionMenu") || ev.target.closest("[data-rm-msgmenu-btn]"))) return;
        ui.activeMsgMenuId = null;
        renderView();
      };
    } else {
      host.onclick = null;
    }
    host.querySelectorAll("[data-rm-pinmsg]").forEach(function (b) { b.onclick = function () { ui.activeMsgMenuId = null; togglePinMessageInConv(ui.activeConvId, b.getAttribute("data-rm-pinmsg")); }; });
    host.querySelectorAll("[data-rm-savemsg]").forEach(function (b) { b.onclick = function () { ui.activeMsgMenuId = null; saveMessageToVault(b.getAttribute("data-rm-savemsg"), ui.activeConvId); }; });
    host.querySelectorAll("[data-rm-fwdmsg]").forEach(function (b) {
      b.onclick = function () {
        const mid = b.getAttribute("data-rm-fwdmsg");
        const conv = state.conversations[ui.activeConvId];
        const m = conv && (conv.messages || []).find(function (x) { return x.id === mid; });
        ui.activeMsgMenuId = null;
        if (m) {
          ui.forwardMsgDraft = {
            text: m.text || "",
            imageData: m.imageData || "",
            pinAttachment: m.pinAttachment || null,
            type: m.type || "text"
          };
          renderView();
        }
      };
    });
    const fwdCloseBtn = byId("azRedeForwardCloseBtn");
    if (fwdCloseBtn) fwdCloseBtn.onclick = function () { ui.forwardMsgDraft = null; renderView(); };
    host.querySelectorAll("[data-rm-fwd-target]").forEach(function (b) {
      b.onclick = function () {
        const targetId = b.getAttribute("data-rm-fwd-target");
        const draft = ui.forwardMsgDraft;
        ui.forwardMsgDraft = null;
        if (targetId && draft && state.conversations[targetId]) {
          sendMessage({
            convId: targetId,
            text: draft.text,
            imageData: draft.imageData,
            pinAttachment: draft.pinAttachment,
            type: draft.type
          });
          ui.activeConvId = targetId;
          ui.convScreen = "chat";
          const Az = getAz();
          if (Az && Az.showToast) Az.showToast("Mensagem encaminhada.", 1800);
        }
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-reply]").forEach(function (b) {
      b.onclick = function () {
        const mid = b.getAttribute("data-rm-reply");
        const conv = state.conversations[ui.activeConvId];
        const m = conv && (conv.messages || []).find(function (x) { return x.id === mid; });
        ui.activeMsgMenuId = null;
        if (m) { ui.replyDraft = { msgId: m.id, qra: m.qra, excerpt: String(m.text || "").slice(0, 72) }; renderView(); const inp = byId("azRedeComposerInput"); if (inp) inp.focus(); }
      };
    });
    const cancelRep = byId("azRedeCancelReplyBtn");
    if (cancelRep) cancelRep.onclick = function () { ui.replyDraft = null; renderView(); };
    host.querySelectorAll("[data-rm-readdetail]").forEach(function (b) { b.onclick = function () { const mid = b.getAttribute("data-rm-readdetail"); ui.readDetailMsgId = ui.readDetailMsgId === mid ? null : mid; renderView(); }; });
    host.querySelectorAll("[data-rm-vote]").forEach(function (b) { b.onclick = function () { const p = String(b.getAttribute("data-rm-vote") || "").split("|"); if (p[0] && p[1]) voteQuickPoll(ui.activeConvId, p[0], p[1]); }; });
    host.querySelectorAll("[data-rm-jump-pin]").forEach(function (b) {
      b.onclick = function () {
        const p = String(b.getAttribute("data-rm-jump-pin") || "").split("|");
        const lat = Number(p[0]), lng = Number(p[1]), kind = p[2], lbl = p[3] || "DESTINO";
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
        if (kind === "PONTO_FUTURO" && global.AzTacPontoFuturo && typeof global.AzTacPontoFuturo.launch === "function") global.AzTacPontoFuturo.launch(lat, lng);
        focusLatLngOnMainMap(lat, lng, 16.5);
        const Az = getAz(); if (Az && typeof Az.showToast === "function") Az.showToast("Mapa focado em " + lbl);
      };
    });
    host.querySelectorAll("[data-rm-member-card]").forEach(function (b) {
      b.onclick = function () {
        const p = String(b.getAttribute("data-rm-member-card") || "").split("|");
        const targetUid = String(p[0] || "").trim();
        const isMineFlag = p[5] === "1";
        const myCode = getMyUserCode();
        const myDevUid = (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function")
          ? global.AzTransport.getPersistentDeviceUid()
          : "";
        const myNum = getOrCreateUserNumber();
        const isMe = isMineFlag || Boolean(targetUid && (
          targetUid === myProfile.uid ||
          (myCode && targetUid === myCode) ||
          (myDevUid && targetUid === myDevUid) ||
          (myNum && targetUid === ("num_" + myNum))
        ));
        if (isMe) {
          ui.memberCardTarget = null;
          ui.subView = "ajustes";
          ui.settingsSheet = "profile";
          renderView();
          return;
        }
        const conv = state.conversations[ui.activeConvId];
        const refM = conv && (conv.messages || []).find(function (x) { return x.id === p[4]; });
        ui.memberCardTarget = { uid: targetUid, qra: p[1], role: p[2], vtr: p[3], refMsg: refM ? { msgId: refM.id, qra: refM.qra, excerpt: String(refM.text || "").slice(0, 72) } : null };
        renderView();
      };
    });
    const closeMc = byId("azRedeCloseMemberCardBtn");
    if (closeMc) closeMc.onclick = function () { ui.memberCardTarget = null; renderView(); };
    const openDmBtn = byId("azRedeCardOpenDmBtn");
    if (openDmBtn && ui.memberCardTarget) {
      openDmBtn.onclick = function () {
        const t = ui.memberCardTarget;
        const dm = ensureDirectConversation(t.uid, t.qra, t.role, t.vtr);
        ui.activeConvId = dm.id; ui.replyDraft = t.refMsg || null; ui.memberCardTarget = null; ui.subView = "conversas";
        renderView();
      };
    }
    const seeMapBtn = byId("azRedeCardSeeMapBtn");
    if (seeMapBtn && ui.memberCardTarget) {
      seeMapBtn.onclick = function () {
        const uid = ui.memberCardTarget.uid;
        ui.memberCardTarget = null; renderView();
        const tac = getTac(); const m = tac && tac.teammates && tac.teammates[uid];
        if (m && Number.isFinite(m.lat) && Number.isFinite(m.lng)) focusLatLngOnMainMap(m.lat, m.lng, 16.5);
        else if (typeof global.showView === "function") global.showView("gps");
      };
    }

    const plusBtn = byId("azRedePlusMenuBtn");
    if (plusBtn) {
      plusBtn.onclick = function () {
        ui.composerDraft = byId("azRedeComposerInput")?.value || "";
        ui.plusMenuOpen = !ui.plusMenuOpen;
        renderView();
      };
    }
    const sendModeSel = byId("azRedeSendModeSel"); if (sendModeSel) sendModeSel.onchange = function () { ui.sendMode = sendModeSel.value; };
    const ttlSel = byId("azRedeTtlSel"); if (ttlSel) ttlSel.onchange = function () { ui.ttlMode = ttlSel.value; };
    const pollBtn = byId("azRedeQuickPollBtn");
    if (pollBtn) {
      pollBtn.onclick = function () {
        const q = (byId("azRedeComposerInput")?.value || "").trim() || "Situacao imediata no setor?";
        ui.plusMenuOpen = false;
        ui.composerDraft = "";
        createQuickPoll(q);
      };
    }
    const pinBtn = byId("azRedeSendPinBtn");
    if (pinBtn) {
      pinBtn.onclick = function () {
        ui.plusMenuOpen = false;
        sendPinOrPontoFuturoMessage({ pinKind: "PONTO_FUTURO" });
      };
    }
    const actBtn = byId("azRedeActionBtn"), compInp = byId("azRedeComposerInput");
    const micSvg = '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><line x1="12" y1="19" x2="12" y2="23"/></svg>';
    const sendSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>';
    const syncActionBtnIcon = function () {
      if (!actBtn || !compInp) return;
      const hasTxt = Boolean(compInp.value.trim());
      actBtn.innerHTML = hasTxt ? sendSvg : micSvg;
      actBtn.setAttribute("aria-label", hasTxt ? "Enviar" : "Segure para falar");
      actBtn.title = hasTxt ? "Enviar" : "Segure para falar";
    };
    const autoResizeComposer = function () {
      if (!compInp) return;
      compInp.style.height = "auto";
      const nextH = Math.min(88, Math.max(22, compInp.scrollHeight || 22));
      compInp.style.height = nextH + "px";
    };
    const sendCurrentText = function () {
      if (!compInp) return;
      const v = compInp.value.trim();
      if (!v) return;
      compInp.value = "";
      ui.composerDraft = "";
      ui.plusMenuOpen = false;
      autoResizeComposer();
      syncActionBtnIcon();
      sendMessage({ text: v });
    };
    if (compInp) {
      autoResizeComposer();
      compInp.oninput = function () { ui.composerDraft = compInp.value; autoResizeComposer(); syncActionBtnIcon(); };
      compInp.onkeydown = function (ev) {
        if (ev.key === "Enter" && !ev.shiftKey) {
          ev.preventDefault();
          sendCurrentText();
        }
      };
    }
    const galInp = byId("azRedeAttachGalleryInp"), camInp = byId("azRedeAttachCameraInp"), docInp = byId("azRedeAttachDocInp");
    const camQuickBtn = byId("azRedeCamQuickBtn");
    if (camQuickBtn && camInp) camQuickBtn.onclick = function () { camInp.click(); };
    [galInp, camInp].forEach(function (inpEl) {
      if (!inpEl) return;
      inpEl.onchange = function () {
        const f = inpEl.files && inpEl.files[0]; if (!f) return;
        ui.plusMenuOpen = false;
        const isVideo = (f.type && f.type.indexOf("video/") === 0) || /\.(mp4|webm|mov|m4v|3gp)$/i.test(String(f.name || ""));
        if (isVideo) {
          if (f.size > 15 * 1024 * 1024) {
            const Az = getAz(); if (Az && Az.showToast) Az.showToast("Vídeo excede o limite de 15 MB.", 2600);
            inpEl.value = "";
            return;
          }
          const vReader = new FileReader();
          vReader.onload = function () {
            sendMessage({ type: "video", videoData: String(vReader.result || ""), videoMime: f.type || "video/mp4", text: f.name || "Vídeo" });
          };
          vReader.readAsDataURL(f);
          inpEl.value = "";
          return;
        }
        const reader = new FileReader();
        reader.onload = function () {
          const img = new Image();
          img.onload = function () {
            const maxDim = 640;
            let w = img.width || 640, h = img.height || 640;
            if (w > maxDim || h > maxDim) {
              const sc = Math.min(maxDim / w, maxDim / h);
              w = Math.max(1, Math.round(w * sc));
              h = Math.max(1, Math.round(h * sc));
            }
            const cv = document.createElement("canvas");
            cv.width = w; cv.height = h;
            cv.getContext("2d").drawImage(img, 0, 0, w, h);
            const dataUrl = cv.toDataURL("image/jpeg", 0.58);
            sendMessage({ type: "image", imageData: dataUrl, text: "" });
          };
          img.src = String(reader.result || "");
        };
        reader.readAsDataURL(f);
        inpEl.value = "";
      };
    });
    if (docInp) {
      docInp.onchange = function () {
        const f = docInp.files && docInp.files[0]; if (!f) return;
        ui.plusMenuOpen = false;
        sendMessage({ text: "[Documento] " + String(f.name || "arquivo") });
        docInp.value = "";
      };
    }
    host.querySelectorAll("[data-rm-attach]").forEach(function (b) {
      b.onclick = function () {
        const kind = b.getAttribute("data-rm-attach");
        ui.plusMenuOpen = false;
        if (kind === "galeria" && galInp) { galInp.click(); return; }
        if (kind === "camera" && camInp) { camInp.click(); return; }
        if (kind === "documento" && docInp) { docInp.click(); return; }
        if (kind === "localizacao") {
          const tacRef = getTac();
          const p = (tacRef && tacRef.myPos) || global.azimuteCurrentGps || null;
          if (p && Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
            sendMessage({ text: "Localizacao GNSS atual", pinAttachment: { kind: "PIN", label: "Minha Posicao", lat: Number(p.lat), lng: Number(p.lng) } });
          } else {
            const Az = getAz(); if (Az && Az.showToast) Az.showToast("Aguardando sinal GNSS...", 2000);
            renderView();
          }
          return;
        }
        if (kind === "contato") {
          const tacRef = getTac();
          const mates = (tacRef && tacRef.teammates) ? Object.values(tacRef.teammates).filter(function (m) { return m && m.qra; }).map(function (m) { return m.qra; }) : [];
          sendMessage({ text: mates.length ? ("Contatos na sala: " + mates.join(", ")) : ("Contato: " + myProfile.indicativo) });
          return;
        }
        if (kind === "enquete") {
          const q = (compInp && compInp.value.trim()) || "Confirmar situacao no setor?";
          if (compInp) compInp.value = "";
          ui.composerDraft = "";
          createQuickPoll(q);
          return;
        }
        if (kind === "evento") {
          const txt = (compInp && compInp.value.trim()) || "Evento registrado no setor";
          if (compInp) compInp.value = "";
          ui.composerDraft = "";
          sendMessage({ priorityAlert: "EVENTO", text: txt });
          return;
        }
        if (kind === "rota_ponto") {
          sendPinOrPontoFuturoMessage({ pinKind: "PONTO_FUTURO" });
        }
      };
    });
    if (actBtn) {
      const cancelHold = function () { if (ui._pttHoldTimer) { clearTimeout(ui._pttHoldTimer); ui._pttHoldTimer = null; } };
      actBtn.onpointerdown = function (ev) {
        if (compInp && compInp.value.trim()) return;
        if (ev && ev.preventDefault) ev.preventDefault();
        cancelHold();
        ui._pttPressDownAt = Date.now();
        ui._pttHoldTimer = setTimeout(function () {
          ui._pttHoldTimer = null;
          triggerQuickFloatingPtt(true);
          actBtn.style.background = "#EF4444";
          actBtn.style.color = "#FFFFFF";
        }, 400);
      };
      const releaseAct = function (isTapUp) {
        if (compInp && compInp.value.trim()) {
          if (isTapUp) sendCurrentText();
          return;
        }
        cancelHold();
        const heldMs = Date.now() - (ui._pttPressDownAt || Date.now());
        if (ui.pttRecording) {
          triggerQuickFloatingPtt(false);
          actBtn.style.background = "#C5A869";
          actBtn.style.color = "#0D0D0D";
        } else if (isTapUp && heldMs < 400) {
          const Az = getAz();
          if (Az && typeof Az.showToast === "function") Az.showToast("Segure para falar", 2000);
        }
      };
      actBtn.onpointerup = function () { releaseAct(true); };
      actBtn.onpointercancel = function () { releaseAct(false); };
      actBtn.onpointerleave = function () { if (ui.pttRecording || ui._pttHoldTimer) releaseAct(false); };
    }

    const openFullscreenPhoto = function (src) {
      if (!src) return;
      let ov = byId("azRedePhotoFullscreen");
      if (!ov) {
        ov = document.createElement("div");
        ov.id = "azRedePhotoFullscreen";
        ov.style.cssText = "position:fixed;inset:0;z-index:100095;background:rgba(13,13,13,0.96);display:flex;align-items:center;justify-content:center;padding:16px;";
        document.body.appendChild(ov);
      }
      ov.innerHTML = '<button type="button" id="azRedeCloseFsPhotoBtn" style="position:absolute;top:16px;right:16px;width:36px;height:36px;border-radius:50%;border:1px solid #C5A869;background:#161616;color:#C5A869;font:900 16px sans-serif;cursor:pointer;">\u00D7</button><img src="' + escHtml(src) + '" alt="Foto" style="max-width:100%;max-height:90dvh;border-radius:10px;border:1.5px solid #C5A869;object-fit:contain;" />';
      ov.style.display = "flex";
      const cl = byId("azRedeCloseFsPhotoBtn");
      if (cl) cl.onclick = function () { ov.style.display = "none"; };
      ov.onclick = function (ev) { if (ev.target === ov) ov.style.display = "none"; };
    };
    host.querySelectorAll("[data-rm-view-img]").forEach(function (imgEl) {
      imgEl.onclick = function () { openFullscreenPhoto(imgEl.getAttribute("src")); };
    });
    const memberAvBtn = byId("azRedeMemberAvatarViewBtn");
    if (memberAvBtn) {
      memberAvBtn.onclick = function () {
        const im = memberAvBtn.querySelector("img");
        if (im && im.getAttribute("src")) openFullscreenPhoto(im.getAttribute("src"));
      };
    }

    host.querySelectorAll("[data-rm-settings-open]").forEach(function (b) {
      b.onclick = function () {
        ui.settingsSheet = b.getAttribute("data-rm-settings-open") || "";
        renderView();
      };
    });
    const sheetEl = byId("azRedeSettingsSheet");
    const sheetCloseBtn = byId("azRedeSheetCloseBtn");
    if (sheetCloseBtn) {
      sheetCloseBtn.onclick = function () { ui.settingsSheet = ""; renderView(); };
    }
    if (sheetEl) {
      sheetEl.onclick = function (ev) {
        if (ev.target === sheetEl) { ui.settingsSheet = ""; renderView(); }
      };
    }
    host.querySelectorAll("[data-rm-role-pick]").forEach(function (b) {
      b.onclick = function () {
        ui._draftProfRole = b.getAttribute("data-rm-role-pick") || myProfile.funcao;
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-audio-pick]").forEach(function (b) {
      b.onclick = function () {
        const eng = b.getAttribute("data-rm-audio-pick") || "pcm_binary";
        try { if (typeof localStorage !== "undefined") localStorage.setItem("az_ptt_engine", eng); } catch (_) {}
        const Az = getAz();
        if (Az && typeof Az.setPttEngineMode === "function") Az.setPttEngineMode(eng);
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-suffix-pick]").forEach(function (b) {
      b.onclick = function () {
        const sf = b.getAttribute("data-rm-suffix-pick") || "";
        if (global.AzTransport && typeof global.AzTransport.setDeviceCodeSuffix === "function") {
          global.AzTransport.setDeviceCodeSuffix(sf);
        }
        renderView();
      };
    });

    const avTrigger = byId("azRedeProfAvatarTrigger");
    const viewOwnBtn = byId("azRedeViewOwnPhotoBtn");
    if (avTrigger) {
      avTrigger.onclick = function () {
        ui.settingsSheet = "profile";
        renderView();
      };
    }
    if (viewOwnBtn) {
      viewOwnBtn.onclick = function () {
        if (myProfile.emblemaDataUrl) openFullscreenPhoto(myProfile.emblemaDataUrl);
      };
    }
    const profQraInp = byId("azRedeProfQra"), profRoleSel = byId("azRedeProfRole"), ajustesScroll = byId("azRedeAjustesScrollWrap");
    if (profQraInp) {
      profQraInp.onfocus = function () {
        if (ajustesScroll) ajustesScroll.style.paddingBottom = "260px";
        setTimeout(function () { try { profQraInp.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (_) {} }, 60);
      };
      profQraInp.oninput = function () { ui._draftProfQra = profQraInp.value; };
      profQraInp.onblur = function () { if (ajustesScroll) ajustesScroll.style.paddingBottom = "10px"; };
    }
    if (profRoleSel) {
      profRoleSel.onchange = function () { ui._draftProfRole = profRoleSel.value; };
    }
    const bindExtToggle = function (attrName, fieldName) {
      host.querySelectorAll("[" + attrName + "]").forEach(function (b) {
        b.onclick = function () {
          const val = b.getAttribute(attrName);
          if (!val) return;
          if (!ui._draftExtProf) ui._draftExtProf = Object.assign({}, getExtendedProfile());
          const arr = Array.isArray(ui._draftExtProf[fieldName]) ? ui._draftExtProf[fieldName].slice() : [];
          const idx = arr.indexOf(val);
          if (idx >= 0) arr.splice(idx, 1); else arr.push(val);
          ui._draftExtProf[fieldName] = arr;
          renderView();
        };
      });
    };
    bindExtToggle("data-rm-ext-equip", "equipments");
    bindExtToggle("data-rm-ext-skill", "skills");
    bindExtToggle("data-rm-ext-sys", "systems");
    const saveProfBtn = byId("azRedeProfSaveBtn");
    if (saveProfBtn) {
      saveProfBtn.onclick = function () {
        const rawCod = String(byId("azRedeProfQra")?.value || "").trim().split(/\s*-\s*/)[0].trim() || "01";
        const roleVal = byId("azRedeProfRole")?.value || ui._draftProfRole || myProfile.funcao || "MOT";
        const roleLbl = resolveRoleMeta(roleVal).label.replace(/^\d+\s+/, "");
        const formattedInd = rawCod + " - " + roleLbl;
        const pelVal = String(byId("azRedeProfPel")?.value || "").trim();
        const draftExt = Object.assign({}, ui._draftExtProf || getExtendedProfile(), {
          rank: String(byId("azRedeProfRank")?.value || ""),
          secondaryRole: String(byId("azRedeProfSecRole")?.value || ""),
          radioNet: String(byId("azRedeProfRadioNet")?.value || "").trim(),
          radioModel: String(byId("azRedeProfRadioModel")?.value || "").trim(),
          aprsK1: Boolean(byId("azRedeProfAprsK1")?.checked)
        });
        saveExtendedProfile(draftExt);
        myProfile.pel = pelVal;
        ui._draftProfQra = undefined;
        ui._draftProfRole = undefined;
        ui._draftExtProf = undefined;
        ui.settingsSheet = "";
        try { if (typeof localStorage !== "undefined") localStorage.setItem("az_prof_pel", pelVal); } catch (_) {}
        saveUnifiedOperatorProfile({ indicativo: formattedInd, funcao: roleVal });
        const Az = getAz(); if (Az && typeof Az.showToast === "function") Az.showToast("Perfil salvo: " + formattedInd);
        renderView();
      };
    }
    const meuCodigoCopyBtn = byId("azRedeMeuCodigoCopyBtn");
    if (meuCodigoCopyBtn) {
      meuCodigoCopyBtn.onclick = function () { copyUserCodeToClipboard(getMyUserCode()); };
    }
    const meuCodigoShareBtn = byId("azRedeMeuCodigoShareBtn");
    if (meuCodigoShareBtn) {
      meuCodigoShareBtn.onclick = function () {
        const code = getMyUserCode();
        const shareUrl = "azimute://u/" + code;
        if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
          navigator.share({
            title: "AZIMUTE \u2014 Meu C\u00F3digo",
            text: "Conecte-se comigo no AZIMUTE usando o c\u00F3digo " + code,
            url: shareUrl
          }).catch(function () {
            copyUserCodeToClipboard(code);
          });
        } else {
          copyUserCodeToClipboard(code);
        }
      };
    }
    const clearNomadBtn = byId("azRedeClearNomadVoiceBtn");
    if (clearNomadBtn) {
      clearNomadBtn.onclick = function () {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.stopSpeech === "function") {
          try { global.AzVoiceTactical.stopSpeech(); } catch (_) {}
        }
        try { if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel(); } catch (_) {}
        const Az = getAz(); if (Az && typeof Az.showToast === "function") Az.showToast("Voz Nomad encerrada.", 1800);
      };
    }
    const beepToggle = byId("azRadioBeepToggle");
    if (beepToggle) {
      beepToggle.onchange = function () {
        try { if (typeof localStorage !== "undefined") localStorage.setItem("az_radio_beep", beepToggle.checked ? "true" : "false"); } catch (_) {}
      };
    }
    const dlOfflineBtn = byId("azRedeDownloadOfflinePkgBtn");
    if (dlOfflineBtn) {
      dlOfflineBtn.onclick = function () {
        if (typeof global.azStartSectorDownload === "function") global.azStartSectorDownload(true);
        else if (global.AzDeslocamento && typeof global.AzDeslocamento.buildTerrainPackageForSector === "function") {
          global.AzDeslocamento.buildTerrainPackageForSector({}).then(function () { renderView(); });
        }
      };
    }
    function openProfilePhotoCropperModal(file) {
      if (!file || typeof FileReader === "undefined") return;
      const reader = new FileReader();
      reader.onload = function (ev) {
        const img = new Image();
        img.onload = function () {
          let zoom = 1.0, offX = 0, offY = 0;
          let ov = byId("azRedePhotoCropOverlay");
          if (!ov) {
            ov = document.createElement("div");
            ov.id = "azRedePhotoCropOverlay";
            ov.style.cssText = "position:fixed;inset:0;z-index:100150;background:rgba(0,0,0,0.92);display:flex;align-items:center;justify-content:center;padding:16px;font-family:system-ui,sans-serif;";
            document.body.appendChild(ov);
          }
          ov.innerHTML =
            '<div style="width:min(340px,94vw);background:#0D0D0D;border:1.5px solid #C5A869;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;color:#F5F5F5;">' +
              '<div style="font:900 13px system-ui,sans-serif;color:#C5A869;text-align:center;">Ajustar Foto</div>' +
              '<div style="display:flex;justify-content:center;">' +
                '<canvas id="azCropPreviewCanvas" width="180" height="180" style="width:180px;height:180px;border-radius:50%;border:2px solid #C5A869;background:#161616;touch-action:none;cursor:grab;"></canvas>' +
              '</div>' +
              '<label style="font:700 12px system-ui,sans-serif;color:#D1D5DB;">Zoom (<span id="azCropZoomLbl">1.0x</span>)<input id="azCropZoomSlider" type="range" min="1" max="3" step="0.05" value="1" style="width:100%;accent-color:#C5A869;" /></label>' +
              '<label style="font:700 12px system-ui,sans-serif;color:#D1D5DB;">Posi\u00E7\u00E3o Horizontal (X)<input id="azCropXSlider" type="range" min="-100" max="100" step="1" value="0" style="width:100%;accent-color:#C5A869;" /></label>' +
              '<label style="font:700 12px system-ui,sans-serif;color:#D1D5DB;">Posi\u00E7\u00E3o Vertical (Y)<input id="azCropYSlider" type="range" min="-100" max="100" step="1" value="0" style="width:100%;accent-color:#C5A869;" /></label>' +
              '<div style="display:flex;gap:8px;margin-top:4px;">' +
                '<button type="button" id="azCropCancelBtn" style="flex:1;padding:9px;border-radius:8px;border:1px solid #2A2A2A;background:#161616;color:#D1D5DB;font:800 12px system-ui,sans-serif;cursor:pointer;">Cancelar</button>' +
                '<button type="button" id="azCropSaveBtn" style="flex:1;padding:9px;border-radius:8px;border:none;background:#C5A869;color:#0D0D0D;font:900 12px system-ui,sans-serif;cursor:pointer;">Salvar Foto</button>' +
              '</div>' +
            '</div>';
          ov.style.display = "flex";
          const cv = byId("azCropPreviewCanvas");
          const ctx = cv ? cv.getContext("2d") : null;
          function drawCrop(targetCtx, size) {
            if (!targetCtx) return;
            targetCtx.clearRect(0, 0, size, size);
            const baseScale = Math.max(size / img.width, size / img.height);
            const sc = baseScale * zoom;
            const dw = img.width * sc;
            const dh = img.height * sc;
            const dx = (size - dw) / 2 + (offX / 100) * (size * 0.5);
            const dy = (size - dh) / 2 + (offY / 100) * (size * 0.5);
            targetCtx.drawImage(img, dx, dy, dw, dh);
          }
          drawCrop(ctx, 180);
          const zSl = byId("azCropZoomSlider"), xSl = byId("azCropXSlider"), ySl = byId("azCropYSlider"), zLbl = byId("azCropZoomLbl");
          const syncDraw = function () {
            zoom = Number(zSl.value) || 1;
            offX = Number(xSl.value) || 0;
            offY = Number(ySl.value) || 0;
            if (zLbl) zLbl.textContent = zoom.toFixed(1) + "x";
            drawCrop(ctx, 180);
          };
          if (zSl) zSl.oninput = syncDraw;
          if (xSl) xSl.oninput = syncDraw;
          if (ySl) ySl.oninput = syncDraw;
          if (cv) {
            let drag = false, lx = 0, ly = 0;
            cv.onpointerdown = function (e) { drag = true; lx = e.clientX; ly = e.clientY; try { cv.setPointerCapture(e.pointerId); } catch (_) {} };
            cv.onpointermove = function (e) {
              if (!drag) return;
              offX = Math.max(-100, Math.min(100, offX + (e.clientX - lx) * 0.8));
              offY = Math.max(-100, Math.min(100, offY + (e.clientY - ly) * 0.8));
              lx = e.clientX; ly = e.clientY;
              if (xSl) xSl.value = String(Math.round(offX));
              if (ySl) ySl.value = String(Math.round(offY));
              drawCrop(ctx, 180);
            };
            cv.onpointerup = cv.onpointercancel = function () { drag = false; };
          }
          const cBtn = byId("azCropCancelBtn"), sBtn = byId("azCropSaveBtn");
          if (cBtn) cBtn.onclick = function () { ov.style.display = "none"; };
          if (sBtn) sBtn.onclick = function () {
            const out = document.createElement("canvas");
            out.width = 256; out.height = 256;
            drawCrop(out.getContext("2d"), 256);
            const dataUrl = out.toDataURL("image/jpeg", 0.78);
            ov.style.display = "none";
            saveUnifiedOperatorProfile({ emblemaDataUrl: dataUrl });
            renderView();
          };
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    }

    const photoBtn = byId("azRedeProfPhotoBtn"), photoInp = byId("azRedeProfPhotoInp");
    if (photoBtn && photoInp) {
      photoBtn.onclick = function () {
        if (ownMenu) ownMenu.style.display = "none";
        photoInp.click();
      };
      photoInp.onchange = function () {
        const f = photoInp.files && photoInp.files[0]; if (!f) return;
        openProfilePhotoCropperModal(f);
      };
    }
    const roomAvBtn = byId("azRedeRoomAvatarBtn"), roomMenuPhotoBtn = byId("azRedeMenuRoomPhotoBtn"), roomPhotoInp = byId("azRedeRoomPhotoInp");
    const roomPhotoMenu = byId("azRedeRoomPhotoMenu"), viewRoomPhotoBtn = byId("azRedeViewRoomPhotoBtn"), editRoomPhotoBtn = byId("azRedeEditRoomPhotoBtn");
    const roomRenameBtn = byId("azRedeRoomRenameBtn"), roomRenameBox = byId("azRedeRoomRenameBox"), roomRenameSaveBtn = byId("azRedeRoomRenameSaveBtn");
    if (roomAvBtn && roomPhotoMenu) {
      roomAvBtn.onclick = function () {
        roomPhotoMenu.style.display = roomPhotoMenu.style.display === "flex" ? "none" : "flex";
        if (roomRenameBox) roomRenameBox.style.display = "none";
      };
    }
    if (viewRoomPhotoBtn) {
      viewRoomPhotoBtn.onclick = function () {
        if (roomPhotoMenu) roomPhotoMenu.style.display = "none";
        const u = getRoomAvatarUrl(ui.activeConvId);
        if (u) openFullscreenPhoto(u);
        else { const Az = getAz(); if (Az && Az.showToast) Az.showToast("Nenhuma foto definida para esta sala.", 1800); }
      };
    }
    if (editRoomPhotoBtn && roomPhotoInp) {
      editRoomPhotoBtn.onclick = function () {
        if (roomPhotoMenu) roomPhotoMenu.style.display = "none";
        roomPhotoInp.click();
      };
    }
    if (roomRenameBtn && roomRenameBox) {
      roomRenameBtn.onclick = function () {
        roomRenameBox.style.display = roomRenameBox.style.display === "flex" ? "none" : "flex";
        if (roomPhotoMenu) roomPhotoMenu.style.display = "none";
        const rInp = byId("azRedeRoomRenameInp");
        if (rInp && roomRenameBox.style.display === "flex") rInp.focus();
      };
    }
    if (roomRenameSaveBtn) {
      roomRenameSaveBtn.onclick = function () {
        const newTitle = String(byId("azRedeRoomRenameInp")?.value || "").trim().slice(0, 32);
        if (!newTitle) return;
        const conv = state.conversations[ui.activeConvId];
        if (conv && isGroupConversation(conv)) {
          conv.title = newTitle;
          persistState();
          if (conv.id === "__GUARNICAO__") {
            const tacObj = getTac();
            const rc = normalizeRoomCodeRede(tacObj && tacObj.roomCode);
            broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "room_rename", title: newTitle, roomCode: rc, ts: Date.now() });
            if (rc && global.AzTransport && typeof global.AzTransport.publishRoomMessage === "function") {
              global.AzTransport.publishRoomMessage(rc, { kind: "room_rename", title: newTitle, roomCode: rc, ts: Date.now() });
            }
          }
          const Az = getAz(); if (Az && Az.showToast) Az.showToast("Grupo renomeado: " + newTitle, 2000);
          renderView();
        }
      };
    }
    if (roomPhotoInp) {
      if (roomMenuPhotoBtn) roomMenuPhotoBtn.onclick = function () { roomPhotoInp.click(); };
      roomPhotoInp.onchange = function () {
        const f = roomPhotoInp.files && roomPhotoInp.files[0]; if (!f) return;
        resizeImageFileToDataUrl(f, 256, function (dataUrl) {
          setRoomAvatarUrl(ui.activeConvId, dataUrl);
          ui.topDrawerOpen = false;
          renderView();
        });
      };
    } else if (roomMenuPhotoBtn) {
      roomMenuPhotoBtn.onclick = function () { ui.subView = "conversas"; ui.topDrawerOpen = false; renderView(); };
    }
    const applyFooterCollapse = function () {
      const nav = byId("mobileBottomNav");
      if (nav) nav.style.display = ui.footerCollapsed ? "none" : "";
      host.style.paddingBottom = ui.footerCollapsed
        ? "6px"
        : "calc(var(--az-bnav-h, 58px) + var(--az-safe-bottom, env(safe-area-inset-bottom, 0px)) + 6px)";
    };
    applyFooterCollapse();
    const toggleFooterBtn = byId("azRedeToggleFooterBtn");
    if (toggleFooterBtn) {
      toggleFooterBtn.onclick = function () {
        ui.footerCollapsed = !ui.footerCollapsed;
        applyFooterCollapse();
        renderView();
      };
    }
    const toggleLobbyBtn = byId("azRedeToggleLobbyBtn");
    if (toggleLobbyBtn) {
      toggleLobbyBtn.onclick = function () {
        ui.lobbyOpen = !ui.lobbyOpen;
        renderView();
      };
    }
    const genInvBtn = byId("azRedeGenInvBtn"); if (genInvBtn) genInvBtn.onclick = generateAdmInvite;
    const salaGenInvBtn = byId("azRedeSalaGenInvBtn"); if (salaGenInvBtn) salaGenInvBtn.onclick = generateAdmInvite;
    const copyInvBtn = byId("azRedeCopyInviteBtn");
    if (copyInvBtn && ui.activeInvite) {
      copyInvBtn.onclick = function () {
        const inv = ui.activeInvite;
        const rc = inv.roomCode || inv.tempCode || "";
        const txt = "Sala: " + rc + (inv.password ? (" | Senha: " + inv.password) : "");
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
        } catch (_) {}
        const Az = getAz();
        if (Az && typeof Az.showToast === "function") Az.showToast("Convite copiado: " + rc, 2200);
      };
    }
    const salaJoinBtn = byId("azRedeSalaJoinBtn");
    if (salaJoinBtn) {
      salaJoinBtn.onclick = function () {
        const code = normalizeRoomCodeRede(byId("azRedeSalaCodeInp")?.value);
        const pass = (byId("azRedeSalaPassInp")?.value || "").trim();
        const Az = getAz();
        if (!code) {
          if (Az && typeof Az.showToast === "function") Az.showToast("Informe o codigo da sala.", 2000);
          return;
        }
        const joinRes = connectTacticalRoomFromRede(code, pass);
        if (joinRes && joinRes.ok === false) {
          if (Az && typeof Az.showToast === "function") Az.showToast(joinRes.error || "Falha ao entrar na sala.", 3000, true);
          return;
        }
        ui.lobbyOpen = false;
        if (Az && typeof Az.showToast === "function") Az.showToast("Sala ativa: " + code, 2000);
        renderView();
      };
    }
    const salaLeaveBtn = byId("azRedeSalaLeaveBtn");
    if (salaLeaveBtn) {
      salaLeaveBtn.onclick = function () {
        if (global.AzTac && typeof global.AzTac.leaveRoom === "function") {
          try { global.AzTac.leaveRoom(); } catch (_) {}
        }
        if (global.AzTransport && typeof global.AzTransport.leaveRoomChannel === "function") {
          try { global.AzTransport.leaveRoomChannel(); } catch (_) {}
        }
        ui.activeInvite = null;
        ui.lobbyOpen = true;
        const Az = getAz();
        if (Az && typeof Az.showToast === "function") Az.showToast("Você saiu da sala.", 2000);
        renderView();
      };
    }
    const shareInvBtn = byId("azRedeShareInvBtn"); if (shareInvBtn && ui.activeInvite && global.AzQrSync && typeof global.AzQrSync.shareShiftInviteLink === "function") shareInvBtn.onclick = function () { global.AzQrSync.shareShiftInviteLink(ui.activeInvite); };
    const reqJoinBtn = byId("azRedeReqJoinBtn");
    if (reqJoinBtn) {
      reqJoinBtn.onclick = function () {
        const raw = (byId("azRedeJoinCodeInp")?.value || "").trim(); if (!raw) return;
        if (global.AzQrSync && typeof global.AzQrSync.acceptShiftInvite === "function") {
          const r = global.AzQrSync.acceptShiftInvite(raw, { indicativo: myProfile.indicativo, crewRole: myProfile.funcao });
          const Az = getAz(); if (!r.ok && Az && Az.showToast) Az.showToast(r.error, 3600, true);
        }
        broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "join_req", candidate: { uid: myProfile.uid, qra: myProfile.indicativo, funcRole: myProfile.funcao } });
      };
    }
    host.querySelectorAll("[data-rm-approve]").forEach(function (b) { b.onclick = function () { decideJoinApproval(b.getAttribute("data-rm-approve"), true); }; });
    host.querySelectorAll("[data-rm-reject]").forEach(function (b) { b.onclick = function () { decideJoinApproval(b.getAttribute("data-rm-reject"), false); }; });
    const backInboxBtn = byId("azRedeBackToInboxBtn");
    if (backInboxBtn) {
      backInboxBtn.onclick = function () {
        ui.convScreen = "inbox";
        ui.convInfoOpen = false;
        ui.plusMenuOpen = false;
        renderView();
      };
    }
    const convInfoToggleBtn = byId("azRedeConvInfoToggleBtn");
    if (convInfoToggleBtn) {
      convInfoToggleBtn.onclick = function () {
        ui.convInfoOpen = !ui.convInfoOpen;
        renderView();
      };
    }
    const attendAphBtn = byId("azRedeAttendAphBtn");
    if (attendAphBtn) {
      attendAphBtn.onclick = function () {
        const curConv = state.conversations[ui.activeConvId];
        if (!curConv) return;
        const pUid = curConv.peerUid || String(curConv.id || "").replace(/^dm_/, "");
        const pQra = curConv.peerQra || curConv.title || "Operador";
        const tacObj = getTac();
        const mate = tacObj && tacObj.teammates ? tacObj.teammates[pUid] : null;
        let rosterOp = null;
        if (!mate && global.AzOperatorAccount && typeof global.AzOperatorAccount.readRecurrentRoster === "function") {
          try {
            rosterOp = global.AzOperatorAccount.readRecurrentRoster().find(function (op) {
              return op && (op.uid === pUid || String(op.indicativo || "").toUpperCase() === String(pQra).toUpperCase());
            }) || null;
          } catch (_) {}
        }
        const payload = mate
          ? { uid: mate.uid, qra: mate.qra, phone: mate.phone, medicalSummary: mate.medicalSummary || {}, biometrics: mate.biometrics || null }
          : (rosterOp || { uid: pUid, qra: pQra });
        if (global.AzAphAssist && typeof global.AzAphAssist.attendOperator === "function") {
          global.AzAphAssist.attendOperator(payload);
        } else if (typeof global.showView === "function") {
          global.showView("saude");
          setTimeout(function () {
            if (global.AzAphAssist && typeof global.AzAphAssist.attendOperator === "function") {
              global.AzAphAssist.attendOperator(payload);
            }
          }, 450);
        }
      };
    }
    const inboxSearchInp = byId("azRedeInboxSearchInp");
    if (inboxSearchInp) {
      inboxSearchInp.oninput = function () {
        ui.inboxSearch = inboxSearchInp.value || "";
        const curPos = inboxSearchInp.selectionStart;
        renderView();
        const reInp = byId("azRedeInboxSearchInp");
        if (reInp) {
          reInp.focus();
          try { if (typeof curPos === "number") reInp.setSelectionRange(curPos, curPos); } catch (_) {}
        }
      };
    }
    host.querySelectorAll("[data-rm-inbox-flt]").forEach(function (b) {
      b.onclick = function () {
        ui.inboxFilter = b.getAttribute("data-rm-inbox-flt") || "todas";
        renderView();
      };
    });
    host.querySelectorAll("[data-rm-open-conv]").forEach(function (b) {
      const cid = b.getAttribute("data-rm-open-conv");
      let lpTimer = null;
      let lpTriggered = false;
      const cancelLp = function () {
        if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; }
      };
      b.onpointerdown = function () {
        lpTriggered = false;
        cancelLp();
        lpTimer = setTimeout(function () {
          lpTimer = null;
          lpTriggered = true;
          if (cid && state.conversations[cid]) {
            ui.convActionTarget = cid;
            renderView();
          }
        }, 480);
      };
      b.onpointerup = cancelLp;
      b.onpointercancel = cancelLp;
      b.onpointermove = cancelLp;
      b.oncontextmenu = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        cancelLp();
        if (cid && state.conversations[cid]) {
          ui.convActionTarget = cid;
          renderView();
        }
      };
      b.onclick = function () {
        if (lpTriggered) { lpTriggered = false; return; }
        if (!cid || !state.conversations[cid]) return;
        ui.activeConvId = cid;
        ui.convScreen = "chat";
        ui.convInfoOpen = false;
        ui.chatHistoryLimit = 50;
        markConversationMessagesRead(cid);
        dispatchReadAcksForConv(cid);
        loadConversationFromStore(cid, 50, false);
        renderView();
      };
    });
    const convActClose = byId("azRedeConvActionCloseBtn");
    if (convActClose) convActClose.onclick = function () { ui.convActionTarget = null; renderView(); };
    const convActClear = byId("azRedeConvActionClearBtn");
    if (convActClear) {
      convActClear.onclick = function () {
        const cid = ui.convActionTarget;
        ui.convActionTarget = null;
        if (!cid) { renderView(); return; }
        const ok = (typeof global.confirm === "function") ? global.confirm("Apagar todas as mensagens desta conversa?") : true;
        if (ok) {
          clearConversationHistory(cid);
          const Az = getAz();
          if (Az && Az.showToast) Az.showToast("Mensagens apagadas.", 1800);
        }
        renderView();
      };
    }
    const convActArchive = byId("azRedeConvActionArchiveBtn");
    if (convActArchive) {
      convActArchive.onclick = function () {
        const cid = ui.convActionTarget;
        ui.convActionTarget = null;
        if (cid) {
          const archivedNow = toggleArquivarConversa(cid);
          const Az = getAz();
          if (Az && Az.showToast) Az.showToast(archivedNow ? "Conversa arquivada." : "Conversa restaurada.", 1800);
        }
        renderView();
      };
    }
    const convActDelete = byId("azRedeConvActionDeleteBtn");
    if (convActDelete) {
      convActDelete.onclick = function () {
        const cid = ui.convActionTarget;
        ui.convActionTarget = null;
        if (!cid) { renderView(); return; }
        const ok = (typeof global.confirm === "function") ? global.confirm("Apagar esta conversa e todo o hist\u00F3rico?") : true;
        if (ok) {
          deleteConversation(cid);
          const Az = getAz();
          if (Az && Az.showToast) Az.showToast("Conversa apagada.", 1800);
        }
        renderView();
      };
    }
    host.querySelectorAll("[data-rm-arch]").forEach(function (b) {
      b.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        const cid = b.getAttribute("data-rm-arch");
        if (!cid) return;
        const archivedNow = toggleArquivarConversa(cid);
        const Az = getAz();
        if (Az && Az.showToast) Az.showToast(archivedNow ? "Conversa arquivada." : "Conversa restaurada.", 1800);
        renderView();
      };
    });
    const newGroupBtn = byId("azRedeNewGroupBtn");
    if (newGroupBtn) {
      newGroupBtn.onclick = function () {
        const nm = (typeof global.prompt === "function" ? global.prompt("Nome do novo grupo (ex: Pelotão / Flamma 2):", "") : "") || "";
        const clean = nm.trim().slice(0, 32);
        if (!clean) return;
        const conv = ensureConversaEntity({ id: "grp_" + Date.now().toString(36), tipo: "grupo", nome: clean });
        persistState();
        ui.activeConvId = conv.id;
        ui.convScreen = "chat";
        renderView();
      };
    }
    host.querySelectorAll("[data-rm-kick]").forEach(function (b) { b.onclick = function () { const p = String(b.getAttribute("data-rm-kick") || "").split("|"); removeGarrisonMember(p[0], p[1]); ui.memberCardTarget = null; renderView(); }; });
    host.querySelectorAll("[data-rm-unfriend]").forEach(function (b) {
      b.onclick = function () {
        const num = String(b.getAttribute("data-rm-unfriend") || "");
        if (!num) return;
        const fr = (state.friends || []).find(function (f) { return String(f.userNumber) === num; });
        state.friends = (state.friends || []).filter(function (f) { return String(f.userNumber) !== num; });
        const dmId = "dm_" + ((fr && fr.uid) ? fr.uid : ("num_" + num));
        if (state.conversations[dmId]) delete state.conversations[dmId];
        if (state.conversations["dm_num_" + num]) delete state.conversations["dm_num_" + num];
        if (ui.activeConvId === dmId || ui.activeConvId === ("dm_num_" + num)) ui.activeConvId = "__GUARNICAO__";
        persistState();
        const Az = getAz();
        if (Az && Az.showToast) Az.showToast("Amigo excluído.", 2000);
        renderView();
      };
    });
    const muralBtn = byId("azRedeMuralPostBtn");
    if (muralBtn) {
      muralBtn.onclick = function () {
        const txt = (byId("azRedeMuralInp")?.value || "").trim(); if (!txt) return;
        const post = { id: makeId("mur"), uid: myProfile.uid, qra: myProfile.indicativo, text: txt, ts: Date.now() };
        state.mural.push(post); persistState(); broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "mural_post", post: post }); renderView();
      };
    }
    const createPkgBtn = byId("azRedeCreatePkgBtn");
    if (createPkgBtn && global.AzDeslocamento && typeof global.AzDeslocamento.buildTerrainPackageForSector === "function") {
      createPkgBtn.onclick = function () { const nm = (byId("azRedePkgNameInp")?.value || "").trim(); global.AzDeslocamento.buildTerrainPackageForSector({ name: nm || undefined }).then(function () { renderView(); }); };
    }
    host.querySelectorAll("[data-rm-pkg-map]").forEach(function (b) {
      b.onclick = function () { const p = String(b.getAttribute("data-rm-pkg-map") || "").split("|"); focusLatLngOnMainMap(Number(p[0]), Number(p[1]), 15.5); };
    });
    host.querySelectorAll("[data-rm-pkg-send]").forEach(function (b) {
      b.onclick = function () {
        const pid = b.getAttribute("data-rm-pkg-send");
        const pkg = (global.AzDeslocamento && global.AzDeslocamento.listTerrainPackages() || []).find(function (x) { return x.id === pid; });
        if (pkg) { sendMessage({ convId: "__GUARNICAO__", topic: "posicoes", text: "Pacote de Terreno: " + pkg.name + " (" + pkg.tileCount + " quadrantes)", pinAttachment: { kind: "PIN", label: pkg.name, lat: pkg.centerLat, lng: pkg.centerLng } }); ui.subView = "conversas"; renderView(); }
      };
    });

    const pttSel = byId("azPttEngineSelect"), pttHint = byId("azPttEngineHint");
    if (pttSel) {
      const savedEng = (typeof localStorage !== "undefined" && localStorage.getItem("az_tac_ptt_engine")) || "pcm_binary";
      pttSel.value = savedEng;
      const syncHint = function (v) {
        if (!pttHint) return;
        pttHint.textContent = v === "webm_blocks"
          ? "Blocos Opus WebM cifrados AES-GCM."
          : (v === "webrtc_p2p" ? "WebRTC P2P Opus com fallback AES-GCM." : "AudioWorklet + AES-GCM fora da UI thread.");
      };
      syncHint(pttSel.value);
      pttSel.onchange = function () {
        if (typeof localStorage !== "undefined") localStorage.setItem("az_tac_ptt_engine", pttSel.value);
        const tac = getTac(); if (tac) tac.pttEngine = pttSel.value;
        syncHint(pttSel.value);
      };
    }
    const pttHoldBtn = byId("azPttHoldBtn");
    if (pttHoldBtn) {
      pttHoldBtn.onclick = function () { triggerQuickFloatingPtt(!ui.pttRecording); };
    }
    const spkBtn = byId("azTestSpeakerBtn");
    if (spkBtn) {
      spkBtn.onclick = function () {
        const Az = getAz();
        if (Az && typeof Az.unlockAudioOutput === "function") Az.unlockAudioOutput();
        if (Az && typeof Az.playTone === "function") Az.playTone(660, 990, 0.28, 0.24);
        if (Az && typeof Az.showToast === "function") Az.showToast("Audio de teste emitido.", 2000);
      };
    }
    const muteBtn = byId("azAudioMuteToggleBtn");
    if (muteBtn) {
      muteBtn.onclick = function () {
        const tac = getTac();
        const nextMuted = !(tac && tac.audioMuted);
        if (tac) tac.audioMuted = nextMuted;
        muteBtn.textContent = nextMuted ? "AUDIO MUDO" : "AUDIO ATIVO";
        muteBtn.style.color = nextMuted ? "#EF4444" : "#4ADE80";
      };
    }
    const ttsBtn = byId("azDockTestTtsBtn");
    if (ttsBtn) {
      ttsBtn.onclick = function () {
        if (global.AzVoiceTactical && typeof global.AzVoiceTactical.speak === "function") {
          global.AzVoiceTactical.speak("Teste de voz da rede concluido.");
        }
      };
    }
    host.querySelectorAll("[data-rm-delmsg]").forEach(function (b) {
      b.onclick = function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        deleteMessageInConv(ui.activeConvId, b.getAttribute("data-rm-delmsg"));
      };
    });
    const pttBtn = byId("azRedeFloatPttBtn");
    if (pttBtn) {
      const cancelHoldTimer = function () {
        if (ui._pttHoldTimer) { clearTimeout(ui._pttHoldTimer); ui._pttHoldTimer = null; }
      };
      pttBtn.onpointerdown = function (ev) {
        if (ev && ev.preventDefault) ev.preventDefault();
        cancelHoldTimer();
        ui._pttPressDownAt = Date.now();
        ui._pttHoldTimer = setTimeout(function () {
          ui._pttHoldTimer = null;
          triggerQuickFloatingPtt(true);
        }, 400);
      };
      const releasePtt = function (showShortToast) {
        cancelHoldTimer();
        const heldMs = Date.now() - (ui._pttPressDownAt || Date.now());
        if (ui.pttRecording) {
          triggerQuickFloatingPtt(false);
        } else if (showShortToast && heldMs < 400) {
          const Az = getAz();
          if (Az && typeof Az.showToast === "function") Az.showToast("Segure para falar", 2000);
        }
      };
      pttBtn.onpointerup = function () { releasePtt(true); };
      pttBtn.onpointercancel = function () { releasePtt(false); };
      pttBtn.onpointerleave = function () { if (ui.pttRecording || ui._pttHoldTimer) releasePtt(false); };
    }
  }

  function openDirectChat(peerUid, peerQra, refMsg) {
    const dm = ensureDirectConversation(peerUid, peerQra);
    ui.activeConvId = dm.id;
    if (refMsg) ui.replyDraft = refMsg;
    ui.subView = "grupo";
    ui.convScreen = "chat";
    if (typeof global.showView === "function") global.showView("rede");
    else renderView();
    return dm;
  }

  global.AzRedeMensagens = {
    TOPICS: TOPICS,
    FUNCTION_ROLES: FUNCTION_ROLES,
    onShowView: function () {
      const host = typeof document !== "undefined" ? document.getElementById("view-rede") : null;
      if (host) {
        host.style.setProperty("display", "flex", "important");
        host.style.flexDirection = "column";
        host.style.height = "100dvh";
        host.style.overflow = "hidden";
      }
      const orb = typeof document !== "undefined" ? document.getElementById("azNexoCopilotWidget") : null; if (orb) orb.style.display = "none"; markConversationMessagesRead(ui.activeConvId);
      renderView();
    },
    open: function (subView) { if (subView && subView !== "mapa") ui.subView = subView; if (typeof global.showView === "function") global.showView("rede"); else renderView(); },
    openDirectChat: openDirectChat,
    openInvitePrompt: function (inv) { ui.activeInvite = inv; ui.subView = "ajustes"; if (typeof global.showView === "function") global.showView("rede"); else renderView(); },
    saveProfile: saveUnifiedOperatorProfile,
    getProfile: function () { return Object.assign({}, myProfile); },
    getExtendedProfile: getExtendedProfile,
    saveExtendedProfile: saveExtendedProfile,
    openProfileSettings: function () {
      ui.subView = "ajustes";
      ui.settingsSheet = "profile";
      if (typeof global.showView === "function") global.showView("rede"); else renderView();
    },
    sendMessage: sendMessage,
    togglePinMessage: togglePinMessageInConv,
    saveToVault: saveMessageToVault,
    createQuickPoll: createQuickPoll,
    voteQuickPoll: voteQuickPoll,
    sendPinOrPontoFuturo: sendPinOrPontoFuturoMessage,
    generateAdmInvite: generateAdmInvite,
    decideJoinApproval: decideJoinApproval,
    removeMember: removeGarrisonMember,
    handlePacket: handleIncomingRedePacket,
    handleFriendSignal: handleFriendSignal,
    getProfilePhoto: function () { return myProfile.emblemaDataUrl || ""; },
    setProfilePhoto: function (dataUrl) {
      saveUnifiedOperatorProfile({ emblemaDataUrl: String(dataUrl || "") });
      renderView();
      return myProfile.emblemaDataUrl || "";
    },
    handleRoomMessage: handleRoomMessage,
    onExternalReceipt: applyReceiptToLocalMessage,
    markMessageReadFromNotification: markMessageReadFromNotification,
    sendQuickReplyFromNotification: function (replyText, meta) {
      const targetConv = (meta && meta.senderUid && state.conversations["dm_" + meta.senderUid]) ? ("dm_" + meta.senderUid) : "__GUARNICAO__";
      return Boolean(sendMessage({ convId: targetConv, text: replyText }));
    },
    focusQuickReply: function () {
      if (typeof global.showView === "function") global.showView("rede");
      ui.subView = "conversas"; renderView();
      const inp = typeof document !== "undefined" ? document.getElementById("azRedeComposerInput") : null;
      if (inp) inp.focus();
    },
    renderRoleGeometrySvg: renderRoleGeometrySvg,
    renderReceiptTicksSvg: renderReceiptTicksSvg,
    detectLiveTransportMode: detectLiveTransportMode,
    triggerQuickPtt: triggerQuickFloatingPtt,
    getState: function () { return state; },
    getUiState: function () { return Object.assign({}, ui); }
  };

  function markQueuedRoomMessagesDelivered(msgIds) {
    const conv = state.conversations["__GUARNICAO__"];
    if (!conv || !Array.isArray(conv.messages)) return false;
    const idSet = Array.isArray(msgIds) && msgIds.length ? new Set(msgIds.map(String)) : null;
    let changed = false;
    conv.messages.forEach(function (m) {
      if (!m || !m.mine) return;
      if (idSet && !idSet.has(String(m.id))) return;
      if (m.status === "queued" || m.transport === "FILA-OFFLINE") {
        m.transport = "4G";
        m.status = "delivered";
        changed = true;
      }
    });
    if (changed) {
      persistState();
      renderView();
    }
    return changed;
  }

  function handleRoomMessage(pkt) {
    if (!pkt || typeof pkt !== "object") return false;
    if (pkt.kind === "room_rename" && pkt.title) {
      const gConv = state.conversations["__GUARNICAO__"];
      if (gConv) {
        gConv.title = String(pkt.title).trim().slice(0, 32) || gConv.title;
        persistState();
        renderView();
      }
      return true;
    }
    if (!pkt.msg) return false;
    const m = pkt.msg;
    const mid = String(m.id || m.msgId || "");
    const tac = getTac();
    const myUid = (tac && tac.myId) || myProfile.uid;
    const myNum = getOrCreateUserNumber();
    if (!mid || m.uid === myUid || (m.userNumber && String(m.userNumber) === myNum)) return false;
    const conv = state.conversations["__GUARNICAO__"];
    if (!conv) return false;
    if ((conv.messages || []).some(function (x) { return String(x.id) === mid; })) return true;
    const roomCode = normalizeRoomCodeRede(pkt.roomCode || (tac && tac.roomCode));
    let senderColor = m.senderColor || "";
    if ((!senderColor || senderColor === "#C5A869") && roomCode && global.AzOperatorAccountIdentity && typeof global.AzOperatorAccountIdentity.assignAutoRoomColor === "function") {
      senderColor = global.AzOperatorAccountIdentity.assignAutoRoomColor(m.uid, roomCode, tac && tac.teammates) || senderColor;
    }
    const storedMsg = Object.assign({}, m, {
      id: mid,
      convId: conv.id,
      mine: false,
      senderColor: senderColor || "#C5A869",
      transport: "4G",
      status: "delivered"
    });
    conv.messages.push(storedMsg);
    if (conv.messages.length > 250) conv.messages = conv.messages.slice(-250);
    persistState();
    renderView();
    return true;
  }

  function handleFriendSignal(pkt) {
    if (!pkt || typeof pkt !== "object") return false;
    const myNum = getOrCreateUserNumber();
    const tacRef = getTac();
    const myUidNow = (tacRef && tacRef.myId) || myProfile.uid || "";
    const myDevUid = (global.AzTransport && typeof global.AzTransport.getPersistentDeviceUid === "function")
      ? global.AzTransport.getPersistentDeviceUid()
      : "";
    const myCodeNow = getMyUserCode() || myDevUid;
    const parseCodeFn = (global.AzTransport && typeof global.AzTransport.parseUserCode === "function")
      ? global.AzTransport.parseUserCode
      : null;
    const myParsed = parseCodeFn ? parseCodeFn(myCodeNow) : null;

    const toId = String(pkt.toId || "").trim();
    const toUid = String(pkt.toUid || "").trim();
    const fromId = String(pkt.fromId || "").trim();
    const fromUid = String(pkt.fromUid || "").trim();
    const toParsed = parseCodeFn ? parseCodeFn(toUid) : null;
    const fromParsed = parseCodeFn ? parseCodeFn(fromUid) : null;

    const matchesMyNum = Boolean(toId && myNum && toId === myNum);
    const matchesMyCode = Boolean(myParsed && toParsed && (toParsed.compact === myParsed.compact || toParsed.baseCompact === myParsed.baseCompact));
    const matchesMyUid = Boolean(toUid && (toUid === myUidNow || toUid === myDevUid || toUid === myCodeNow || toUid === ("num_" + myNum) || matchesMyCode));
    if (!matchesMyNum && !matchesMyUid) return false;
    if ((fromId && myNum && fromId === myNum && !toUid) || (fromUid && (fromUid === myUidNow || fromUid === myDevUid || fromUid === myCodeNow)) || (myParsed && fromParsed && fromParsed.compact === myParsed.compact)) return false;

    const sameSender = function (itemUid, itemNum) {
      if (fromUid && itemUid) {
        if (String(itemUid) === fromUid) return true;
        if (fromParsed && parseCodeFn) {
          const ip = parseCodeFn(itemUid);
          if (ip && (ip.compact === fromParsed.compact || ip.baseCompact === fromParsed.baseCompact)) return true;
        }
      }
      if (fromId && itemNum && String(itemNum) === fromId) return true;
      return false;
    };

    const Az = getAz();
    if (pkt.type === "FRIEND_REQUEST") {
      const alreadyFriend = (state.friends || []).some(function (f) { return f && sameSender(f.uid, f.userNumber); });
      const alreadyInv = (state.receivedInvites || []).some(function (i) { return i && sameSender(i.fromUid, i.fromUserNumber); });
      if (!alreadyFriend && !alreadyInv) {
        state.receivedInvites.unshift({
          id: makeId("inv"),
          fromUserNumber: fromId,
          fromUid: fromUid || (fromId ? ("num_" + fromId) : ""),
          fromQra: String(pkt.fromName || fromUid || ("USER " + fromId)),
          fromAvatar: String(pkt.fromAvatar || ""),
          fromRole: "",
          fromVtr: "",
          ts: Number(pkt.timestamp) || Date.now()
        });
        persistState();
        if (Az && typeof Az.showToast === "function") Az.showToast("Novo convite de " + (pkt.fromName || fromUid || "contato"), 3200);
        renderView();
      }
      return true;
    }
    if (pkt.type === "FRIEND_ACCEPT") {
      const peerKey = fromUid || (fromId ? ("num_" + fromId) : "");
      if (!(state.friends || []).some(function (f) { return f && sameSender(f.uid, f.userNumber); })) {
        state.friends.unshift({
          userNumber: fromId,
          uid: peerKey,
          qra: String(pkt.fromName || fromUid || ("USER " + fromId)),
          avatar: String(pkt.fromAvatar || ""),
          role: "",
          vtr: "",
          addedAt: Date.now()
        });
      }
      state.sentInvites = (state.sentInvites || []).filter(function (s) {
        return !(s && sameSender(s.toUid, s.toUserNumber));
      });
      ensureDirectConversation(peerKey, String(pkt.fromName || fromUid || ("USER " + fromId)), "", "");
      persistState();
      if (Az && typeof Az.showToast === "function") Az.showToast("Convite aceito por " + (pkt.fromName || fromUid || ("#" + fromId)), 2800);
      renderView();
      return true;
    }
    if (pkt.type === "DIRECT_MSG" && pkt.msg) {
      const m = pkt.msg;
      const mid = String(m.id || "");
      const senderNum = String(fromId || m.userNumber || "");
      const senderUid = String(m.uid || fromUid || "");
      if (!mid || (senderUid && (senderUid === myUidNow || senderUid === myDevUid)) || (senderNum && senderNum === myNum)) return false;
      let conv = null;
      const convValues = Object.values(state.conversations || {});
      conv = convValues.find(function (c) {
        if (!c || c.kind !== "direct") return false;
        if (senderUid && (c.peerUid === senderUid || c.id === ("dm_" + senderUid))) return true;
        if (senderNum && (c.peerUserNumber === senderNum || c.peerUid === ("num_" + senderNum) || c.id === ("dm_num_" + senderNum))) return true;
        return false;
      });
      if (!conv) {
        conv = ensureDirectConversation(senderUid || ("num_" + senderNum), String(pkt.fromName || m.qra || ("USER " + senderNum)), m.funcRole || "", m.viaturaPrefixo || "");
      }
      if (senderNum && !conv.peerUserNumber) conv.peerUserNumber = senderNum;
      if (senderUid && (!conv.peerUid || conv.peerUid.indexOf("num_") === 0)) conv.peerUid = senderUid;
      if (senderNum && Array.isArray(state.friends)) {
        const fr = state.friends.find(function (f) { return f && String(f.userNumber) === senderNum; });
        if (fr && senderUid && (!fr.uid || fr.uid.indexOf("num_") === 0)) fr.uid = senderUid;
      }
      if ((conv.messages || []).some(function (x) { return String(x.id) === mid; })) return true;
      const storedMsg = Object.assign({}, m, { id: mid, msgId: mid, convId: conv.id, mine: false, transport: "4G", status: "delivered" });
      conv.messages.push(storedMsg);
      if (conv.messages.length > 250) conv.messages = conv.messages.slice(-250);
      if (global.AzMsgStore && typeof global.AzMsgStore.saveMessage === "function") {
        global.AzMsgStore.saveMessage(storedMsg);
      }
      recordRelationalMessage(conv, storedMsg);
      const isViewingThisConv = global.azimuteCurrentViewId === "rede" && ui.convScreen === "chat" && ui.activeConvId === conv.id && (typeof document === "undefined" || !document.hidden);
      if (isViewingThisConv) {
        dispatchReadAcksForConv(conv.id);
      } else {
        conv.unread = (conv.unread || 0) + 1;
        if (Az && typeof Az.showToast === "function") {
          Az.showToast("DM de " + (pkt.fromName || m.qra || ("#" + senderNum)) + ": " + String(m.text || "Nova mensagem").slice(0, 48), 3200);
        }
      }
      persistState();
      renderView();
      return true;
    }
    return false;
  }

  function applyReceiptStatusToState(msgId, nextStatus) {
    const id = String(msgId || "");
    const st = String(nextStatus || "");
    if (!id || !st) return;
    let changed = false;
    Object.values(state.conversations || {}).forEach(function (conv) {
      if (!conv || !Array.isArray(conv.messages)) return;
      for (let i = 0; i < conv.messages.length; i++) {
        const m = conv.messages[i];
        if (m && (String(m.msgId || "") === id || String(m.id || "") === id)) {
          if (m.status !== st) {
            m.status = st;
            changed = true;
          }
        }
      }
    });
    if (changed) {
      persistState();
      if (typeof document !== "undefined") {
        const art = document.querySelector('article[data-rm-msgid="' + id.replace(/"/g, '\\"') + '"]');
        if (art) {
          const tickEl = art.querySelector("[data-tick]");
          if (tickEl && tickEl.parentElement) {
            const btn = tickEl.parentElement;
            const timeSpan = btn.querySelector("span");
            btn.innerHTML = (timeSpan ? timeSpan.outerHTML : "") + renderReceiptTicksSvg(st);
            return;
          }
        }
      }
      renderView();
    }
  }

  function bindNavVisibilitySync() {
    if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.on === "function" && !ui._navSyncBound) {
      ui._navSyncBound = true;
      global.AzRuntime.events.on("rede:friend-signal", function (pkt) { handleFriendSignal(pkt); });
      global.AzRuntime.events.on("rede:room-msg", function (pkt) { handleRoomMessage(pkt); });
      global.AzRuntime.events.on("rede:room-flushed", function (ev) { markQueuedRoomMessagesDelivered(ev && ev.msgIds); });
      global.AzRuntime.events.on("msg-store:status", function (ev) {
        if (ev && ev.msgId && ev.status) applyReceiptStatusToState(ev.msgId, ev.status);
      });
      global.AzRuntime.events.on("rede:msg-ack", function (ev) {
        if (ev && ev.msgId && ev.status) applyReceiptStatusToState(ev.msgId, ev.status);
      });
      global.AzRuntime.events.on("rede:msg-sent", function (ev) {
        if (ev && ev.msgId) applyReceiptStatusToState(ev.msgId, "sent");
      });
      global.AzRuntime.events.on("rede:room-connected", function () {
        if (global.AzTransport && typeof global.AzTransport.flushRoomOutbox === "function") {
          global.AzTransport.flushRoomOutbox();
        }
      });
      try {
        const rawInbox = typeof localStorage !== "undefined" ? localStorage.getItem("az_rede_invite_inbox_v1") : null;
        if (rawInbox) {
          const list = JSON.parse(rawInbox);
          localStorage.removeItem("az_rede_invite_inbox_v1");
          if (Array.isArray(list)) list.forEach(function (pkt) { handleFriendSignal(pkt); });
        }
      } catch (_) {}
      global.AzRuntime.events.on("nav:changed", function (ev) {
        const host = typeof document !== "undefined" ? document.getElementById("view-rede") : null;
        if (!host || !ev) return;
        const orb = document.getElementById("azNexoCopilotWidget"); if (orb) orb.style.display = (ev.to === "rede") ? "none" : "flex"; if (ev.to === "rede") {
          host.style.setProperty("display", "flex", "important");
          host.style.flexDirection = "column";
          host.style.height = "100dvh";
          host.style.overflow = "hidden";
        } else {
          host.classList.add("hidden");
          host.classList.remove("azimute-active-view", "app-screen-animate");
          host.style.setProperty("display", "none", "important"); const navEl = document.getElementById("mobileBottomNav"); if (navEl) navEl.style.display = "";
        }
      });
    }
  }

  function bindViewportKeyboardSync() {
    if (typeof window === "undefined" || typeof document === "undefined" || ui._vvKbBound) return;
    ui._vvKbBound = true;
    let baselineInnerH = window.innerHeight || 0;
    const syncVv = function () {
      const vv = window.visualViewport;
      const curInnerH = window.innerHeight || 0;
      if (curInnerH > baselineInnerH) baselineInnerH = curInnerH;
      const vvH = vv ? Math.round(vv.height) : curInnerH;
      const kbInset = vv ? Math.max(0, Math.round(curInnerH - vv.height - (vv.offsetTop || 0))) : 0;
      const resizeDelta = Math.max(0, baselineInnerH - curInnerH);
      const activeEl = document.activeElement;
      const isRedeInput = Boolean(activeEl && activeEl.id === "azRedeComposerInput");
      const isKbOpen = kbInset > 80 || resizeDelta > 120 || isRedeInput;
      const rootEl = document.documentElement;
      if (rootEl && rootEl.style) {
        rootEl.style.setProperty("--az-vv-h", vvH + "px");
        rootEl.style.setProperty("--az-kb-inset", kbInset + "px");
      }
      const host = document.getElementById("view-rede");
      const isRedeActive = Boolean(host && host.classList.contains("azimute-active-view"));
      if (document.body) {
        document.body.classList.toggle("az-rede-kb-open", Boolean(isRedeActive && isKbOpen));
      }
      if (isRedeActive) {
        const tkbOpen = document.body && document.body.classList.contains("az-tactical-kb-open");
        const tkbH = tkbOpen ? (parseInt(rootEl.style.getPropertyValue("--az-tkb-h"), 10) || 166) : 0;
        if (tkbOpen) {
          host.style.height = Math.max(220, vvH - tkbH) + "px";
          host.style.paddingBottom = "0px";
        } else if (isKbOpen) {
          host.style.height = vvH + "px";
          host.style.paddingBottom = "0px";
        } else {
          host.style.height = vvH + "px";
          host.style.paddingBottom = "calc(var(--az-bnav-h, 58px) + var(--az-safe-bottom, env(safe-area-inset-bottom, 0px)) + 6px)";
        }
        const scroller = document.getElementById("azRedeMessagesScroller");
        if (scroller && isKbOpen) scroller.scrollTop = scroller.scrollHeight;
      }
    };
    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", syncVv);
      window.visualViewport.addEventListener("scroll", syncVv);
    }
    window.addEventListener("resize", syncVv);
    document.addEventListener("focusin", function (ev) {
      const t = ev && ev.target;
      if (!t || !t.matches || !t.matches("input, textarea, select")) return;
      syncVv();
      setTimeout(function () {
        syncVv();
        if (t.closest && (t.closest("#view-rede") || t.closest("#azAuthGate") || t.closest("#azAdminManagementSection") || t.closest("[role='dialog']"))) {
          try { t.scrollIntoView({ block: "center", behavior: "smooth" }); } catch (_) {}
        }
      }, 140);
    }, true);
    document.addEventListener("focusout", function () {
      setTimeout(syncVv, 120);
    }, true);
  }

  function openAprsK1Modal() {
    if (typeof document === "undefined") return;
    let modal = document.getElementById("azRedeAprsModal");
    if (!modal) {
      modal = document.createElement("div");
      modal.id = "azRedeAprsModal";
      modal.style.cssText = "position:fixed;inset:0;z-index:100060;background:rgba(0,0,0,0.78);display:flex;align-items:center;justify-content:center;padding:14px;";
      document.body.appendChild(modal);
    }
    const cfg = (global.AzTransport && typeof global.AzTransport.getAprsConfig === "function")
      ? global.AzTransport.getAprsConfig()
      : { callsign: "AZIMUT", ssid: 7, path: "WIDE1-1", mode: "auto", preambleMs: 450, gain: 0.55 };
    const active = Boolean(global.AzTransport && typeof global.AzTransport.isAprsK1Active === "function" && global.AzTransport.isAprsK1Active());
    const stats = (global.AzTransport && typeof global.AzTransport.getAprsK1Stats === "function")
      ? global.AzTransport.getAprsK1Stats()
      : { rxCount: 0, txCount: 0, ackRx: 0 };

    modal.innerHTML =
      '<div style="width:100%;max-width:420px;background:#0D0D0D;border:1px solid #C5A869;border-radius:12px;padding:14px;color:#F5F5F5;font-family:system-ui,sans-serif;display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;">' +
          '<span style="font:800 13px monospace;color:#C5A869;letter-spacing:.06em;">ENLACE APRS K1</span>' +
          '<button type="button" id="azAprsCloseBtn" style="width:28px;height:28px;border-radius:6px;border:1px solid #2A2A2E;background:#161616;color:#9CA3AF;font-weight:700;cursor:pointer;">X</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:2fr 1fr;gap:8px;">' +
          '<label style="font-size:12px;color:#9CA3AF;">Indicativo<input id="azAprsCallInp" value="' + escHtml(cfg.callsign) + '" maxlength="6" style="width:100%;margin-top:3px;padding:7px 8px;border-radius:6px;border:1px solid #2A2A2E;background:#161616;color:#F5F5F5;font:700 12px monospace;text-transform:uppercase;"></label>' +
          '<label style="font-size:12px;color:#9CA3AF;">SSID (0-15)<input id="azAprsSsidInp" type="number" min="0" max="15" value="' + String(cfg.ssid) + '" style="width:100%;margin-top:3px;padding:7px 8px;border-radius:6px;border:1px solid #2A2A2E;background:#161616;color:#F5F5F5;font:700 12px monospace;"></label>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<label style="font-size:12px;color:#9CA3AF;">Modo de Envio<select id="azAprsModeSel" style="width:100%;margin-top:3px;padding:7px 8px;border-radius:6px;border:1px solid #2A2A2E;background:#161616;color:#F5F5F5;font-size:12px;">' +
            '<option value="auto"' + (cfg.mode === "auto" ? " selected" : "") + '>Auto Failover</option>' +
            '<option value="manual"' + (cfg.mode === "manual" ? " selected" : "") + '>Manual</option>' +
          '</select></label>' +
          '<label style="font-size:12px;color:#9CA3AF;">Preâmbulo VOX (ms)<input id="azAprsPreInp" type="number" min="100" max="1500" step="50" value="' + String(cfg.preambleMs) + '" style="width:100%;margin-top:3px;padding:7px 8px;border-radius:6px;border:1px solid #2A2A2E;background:#161616;color:#F5F5F5;font:700 12px monospace;"></label>' +
        '</div>' +
        '<label style="font-size:12px;color:#9CA3AF;">Ganho TX: <strong id="azAprsGainLbl" style="color:#C5A869;">' + Math.round(cfg.gain * 100) + '%</strong>' +
          '<input id="azAprsGainInp" type="range" min="10" max="95" value="' + Math.round(cfg.gain * 100) + '" style="width:100%;accent-color:#C5A869;margin-top:4px;">' +
        '</label>' +
        '<div style="padding:8px 10px;border-radius:8px;background:#161616;border:1px solid #2A2A2E;display:flex;align-items:center;justify-content:space-between;font:600 12px monospace;">' +
          '<span id="azAprsRxLvlTxt" style="color:#C5A869;">RX Nível: 0%</span>' +
          '<span style="color:#9CA3AF;">TX:' + stats.txCount + ' • RX:' + stats.rxCount + ' • ACK:' + stats.ackRx + '</span>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<button type="button" id="azAprsToggleBtn" style="height:36px;border-radius:8px;border:1px solid #C5A869;background:' + (active ? 'rgba(197,168,105,0.2)' : '#C5A869') + ';color:' + (active ? '#C5A869' : '#0D0D0D') + ';font:800 12px monospace;cursor:pointer;">' + (active ? 'DESARMAR K1' : 'ARMAR K1') + '</button>' +
          '<button type="button" id="azAprsToneBtn" style="height:36px;border-radius:8px;border:1px solid #2A2A2E;background:#161616;color:#F5F5F5;font:700 12px monospace;cursor:pointer;">TOM VOX (1200 Hz)</button>' +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
          '<button type="button" id="azAprsTestPktBtn" style="height:34px;border-radius:8px;border:1px solid #2A2A2E;background:#161616;color:#C5A869;font:700 12px monospace;cursor:pointer;">ENVIAR PACOTE TESTE</button>' +
          '<button type="button" id="azAprsSaveBtn" style="height:34px;border-radius:8px;border:1px solid rgba(197,168,105,0.5);background:#161616;color:#F5F5F5;font:700 12px monospace;cursor:pointer;">SALVAR</button>' +
        '</div>' +
      '</div>';

    modal.style.display = "flex";
    let pollTimer = null;
    const closeModal = function () {
      if (pollTimer) clearInterval(pollTimer);
      modal.style.display = "none";
    };
    const readInputs = function () {
      return {
        callsign: document.getElementById("azAprsCallInp").value,
        ssid: Number(document.getElementById("azAprsSsidInp").value),
        mode: document.getElementById("azAprsModeSel").value,
        preambleMs: Number(document.getElementById("azAprsPreInp").value),
        gain: Number(document.getElementById("azAprsGainInp").value) / 100
      };
    };

    document.getElementById("azAprsCloseBtn").onclick = closeModal;
    document.getElementById("azAprsGainInp").oninput = function (e) {
      document.getElementById("azAprsGainLbl").textContent = e.target.value + "%";
    };
    document.getElementById("azAprsSaveBtn").onclick = function () {
      if (global.AzTransport && typeof global.AzTransport.saveAprsConfig === "function") {
        global.AzTransport.saveAprsConfig(readInputs());
      }
      const Az = getAz();
      if (Az && Az.showToast) Az.showToast("Configuração APRS K1 salva.", 1600);
      closeModal();
      renderView();
    };
    document.getElementById("azAprsToggleBtn").onclick = async function () {
      if (global.AzTransport && typeof global.AzTransport.saveAprsConfig === "function") {
        global.AzTransport.saveAprsConfig(readInputs());
      }
      if (active) {
        if (global.AzTransport && global.AzTransport.stopAprsK1Link) await global.AzTransport.stopAprsK1Link();
      } else {
        if (global.AzTransport && global.AzTransport.startAprsK1Link) await global.AzTransport.startAprsK1Link();
      }
      closeModal();
      renderView();
    };
    document.getElementById("azAprsToneBtn").onclick = function () {
      const inp = readInputs();
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.testAprsTone === "function") {
        global.AzNexos.native.testAprsTone({ freqHz: 1200, durationMs: 650, gain: inp.gain });
      }
    };
    document.getElementById("azAprsTestPktBtn").onclick = function () {
      if (global.AzTransport && typeof global.AzTransport.saveAprsConfig === "function") {
        global.AzTransport.saveAprsConfig(readInputs());
      }
      if (global.AzTransport && typeof global.AzTransport.sendAprsEnvelope === "function") {
        global.AzTransport.sendAprsEnvelope({ type: "T", qra: myProfile.indicativo, text: "Teste K1 AZIMUTE" });
      }
    };
    pollTimer = setInterval(async function () {
      if (modal.style.display === "none") { clearInterval(pollTimer); return; }
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.getAprsStatus === "function") {
        const st = await global.AzNexos.native.getAprsStatus();
        const el = document.getElementById("azAprsRxLvlTxt");
        if (el && st && st.ok) el.textContent = "RX Nível: " + String(st.rxLevel || 0) + "%";
      }
    }, 400);
  }

  function handleIncomingAprsPacket(decoded) {
    if (!decoded) return;
    const conv = state.conversations["__GUARNICAO__"] || Object.values(state.conversations)[0];
    if (!conv) return;
    if (!Array.isArray(conv.messages)) conv.messages = [];
    if (conv.messages.some(function (m) { return m && m.id === decoded.msgId; })) return;

    const text = decoded.type === "Q" && Number.isFinite(decoded.lat) && Number.isFinite(decoded.lng)
      ? ("QTH via APRS: " + decoded.lat.toFixed(5) + ", " + decoded.lng.toFixed(5))
      : String(decoded.text || "");
    if (!text) return;

    conv.messages.push({
      id: decoded.msgId,
      msgId: decoded.msgId,
      convId: conv.id,
      topic: "geral",
      uid: "aprs_" + String(decoded.src || "rx"),
      qra: decoded.qra || decoded.src || "APRS",
      mine: false,
      type: "text",
      text: text,
      ts: decoded.timestampMs || Date.now(),
      transport: "APRS",
      status: "delivered",
      readBy: []
    });
    if (conv.messages.length > 250) conv.messages = conv.messages.slice(-250);
    persistState();
    renderView();
  }

  function handleIncomingAprsAck(ack) {
    if (!ack || !ack.msgId) return;
    let changed = false;
    Object.keys(state.conversations).forEach(function (cid) {
      const conv = state.conversations[cid];
      if (!conv || !Array.isArray(conv.messages)) return;
      conv.messages.forEach(function (m) {
        if (m && (m.id === ack.msgId || m.msgId === ack.msgId)) {
          m.status = "delivered";
          changed = true;
        }
      });
    });
    if (changed) {
      persistState();
      renderView();
    }
  }

  if (typeof document !== "undefined") {
    const bootRede = function () {
      bindNavVisibilitySync();
      bindViewportKeyboardSync();
      if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.on === "function") {
        global.AzRuntime.events.on("aprs:packet", handleIncomingAprsPacket);
        global.AzRuntime.events.on("aprs:ack", handleIncomingAprsAck);
        global.AzRuntime.events.on("aprs:status", function () { renderView(); });
      }
      const savedAprs = (global.AzTransport && typeof global.AzTransport.getAprsConfig === "function") ? global.AzTransport.getAprsConfig() : null;
      if (savedAprs && savedAprs.enabled && global.AzTransport && typeof global.AzTransport.startAprsK1Link === "function") {
        global.AzTransport.startAprsK1Link();
      }
      const tacObj = getTac();
      const savedRoom = normalizeRoomCodeRede(tacObj && tacObj.roomCode);
      if (savedRoom && global.AzTransport && typeof global.AzTransport.joinRoomChannel === "function") {
        global.AzTransport.joinRoomChannel(savedRoom);
      }
      renderView();
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bootRede);
    else bootRede();
  }
})(typeof window !== "undefined" ? window : globalThis);