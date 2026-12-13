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
    { id: "ADM_COMANDO", label: "ADM / Comando", shape: "losango" },
    { id: "VIATURA", label: "Viatura", shape: "triangulo" },
    { id: "DRONE", label: "Drone", shape: "quadrado_cruz" },
    { id: "K9", label: "K9", shape: "hexagono" },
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
    if (r.indexOf("ADM") >= 0 || r.indexOf("COMANDO") >= 0 || r.indexOf("CMT") === 0) return FUNCTION_ROLES[0];
    if (r.indexOf("DRONE") >= 0 || r.indexOf("RPAS") >= 0) return FUNCTION_ROLES[2];
    if (r.indexOf("K9") >= 0) return FUNCTION_ROLES[3];
    if ((r.indexOf("PE") >= 0 || r.indexOf("PÉ") >= 0 || r === "P1" || r === "P2") && r.indexOf("VTR") < 0 && r.indexOf("VIATURA") < 0) return FUNCTION_ROLES[4];
    if (r.indexOf("VTR") >= 0 || r.indexOf("VIATURA") >= 0 || r === "MOT") return FUNCTION_ROLES[1];
    return FUNCTION_ROLES[4];
  }

  function renderRoleGeometrySvg(roleIdOrText, colorHex, sizePx) {
    const meta = resolveRoleMeta(roleIdOrText);
    const col = String(colorHex || "#C5A869");
    const sz = Number(sizePx) || 18;
    let inner = "";
    if (meta.shape === "losango") {
      inner = '<polygon points="12,2 22,12 12,22 2,12" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else if (meta.shape === "triangulo") {
      inner = '<polygon points="12,2.2 22,20.5 2,20.5" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else if (meta.shape === "quadrado_cruz") {
      inner = '<rect x="3.5" y="3.5" width="17" height="17" rx="2.2" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>' +
              '<line x1="12" y1="6.8" x2="12" y2="17.2" stroke="#0D0D0D" stroke-width="2"/><line x1="6.8" y1="12" x2="17.2" y2="12" stroke="#0D0D0D" stroke-width="2"/>';
    } else if (meta.shape === "hexagono") {
      inner = '<polygon points="12,2 20.8,7 20.8,17 12,22 3.2,17 3.2,7" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    } else {
      inner = '<circle cx="12" cy="12" r="8.8" fill="' + col + '" stroke="#0D0D0D" stroke-width="1.8"/>';
    }
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 24 24" data-role-shape="' + meta.shape + '" style="flex-shrink:0;display:inline-block;vertical-align:middle;">' + inner + '</svg>';
  }

  function renderReceiptTicksSvg(status) {
    const st = String(status || "sent");
    if (st === "queued" || st === "sent") {
      const col = st === "queued" ? "#9CA3AF" : "#B0ACA1";
      return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="' + col + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" data-tick="single"><polyline points="4 13 9 18 20 6"/></svg>';
    }
    const isRead = st === "read";
    const strokeCol = isRead ? "#C5A869" : "#E5E7EB";
    return '<svg width="17" height="14" viewBox="0 0 24 24" fill="none" stroke="' + strokeCol + '" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" data-tick="' + (isRead ? 'read-gold' : 'delivered') + '"><polyline points="2 13 7 18 16 7"/><polyline points="8.5 13 13 18 22 7"/></svg>';
  }

  function detectLiveTransportMode() {
    const tac = getTac();
    const Az = getAz();
    const netOff = (typeof navigator !== "undefined" && navigator.onLine === false) ||
                   (Az && typeof Az.isLocalNetworkOffline === "function" && Az.isLocalNetworkOffline());
    if (!netOff && tac && tac.ws && tac.ws.readyState === 1) return "4G";
    const radioUp = Boolean(global.AzMeshCodec && (
      global.AzMeshCodec.active ||
      (global.AzAudioRouteGuard && typeof global.AzAudioRouteGuard.getState === "function" && global.AzAudioRouteGuard.getState().hasHeadphones) ||
      (global.AzRadioConverter && global.AzRadioConverter.isActive)
    ));
    return radioUp ? "RADIO-P2" : "FILA-OFFLINE";
  }

  function renderTransportBadgeHtml(mode) {
    const m = String(mode || detectLiveTransportMode()).toUpperCase();
    const col = m === "4G" ? "#4ADE80" : (m === "RADIO-P2" ? "#C5A869" : "#F59E0B");
    return '<span data-transport-badge="' + escHtml(m) + '" style="display:inline-flex;align-items:center;padding:1px 6px;border-radius:4px;background:#0D0D0D;border:1px solid ' + col + ';color:' + col + ';font:900 9px monospace;letter-spacing:.4px;">' + escHtml(m) + '</span>';
  }

  function loadProfile() {
    const tac = getTac();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(STORAGE_PROFILE_KEY) || "null"); } catch (_) {}
    return {
      uid: (tac && tac.myId) || (saved && saved.uid) || ("op_" + Date.now().toString(36)),
      indicativo: String((saved && saved.indicativo) || (tac && tac.myQra) || "OPERADOR").trim().toUpperCase().slice(0, 20),
      funcao: String((saved && saved.funcao) || (tac && tac.myCrewRole) || "VIATURA").trim().toUpperCase(),
      viaturaPrefixo: String((saved && saved.viaturaPrefixo) || "").trim().toUpperCase().slice(0, 20),
      emblemaDataUrl: String((saved && saved.emblemaDataUrl) || ""),
      status: String((saved && saved.status) || (tac && tac.myManualStatus) || "EM PATRULHA").trim().toUpperCase().slice(0, 32),
      isAdm: Boolean(saved && saved.isAdm)
    };
  }

  let myProfile = loadProfile();

  function loadRedeState() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORAGE_STATE_KEY) || "null"); } catch (_) {}
    const base = (raw && typeof raw === "object") ? raw : {};
    if (!base.conversations || typeof base.conversations !== "object") base.conversations = {};
    if (!base.conversations["__GUARNICAO__"]) {
      base.conversations["__GUARNICAO__"] = { id: "__GUARNICAO__", kind: "garrison", title: "Sala da Guarnição", pinnedConv: true, unread: 0, pinnedMsgIds: [], messages: [] };
    }
    if (!base.conversations["__SAVED__"]) {
      base.conversations["__SAVED__"] = { id: "__SAVED__", kind: "saved", title: "Mensagens Salvas", pinnedConv: true, unread: 0, pinnedMsgIds: [], messages: [] };
    }
    if (!Array.isArray(base.mural)) base.mural = [];
    if (!Array.isArray(base.pendingApprovals)) base.pendingApprovals = [];
    if (!Array.isArray(base.removedUids)) base.removedUids = [];
    return base;
  }

  const state = loadRedeState();
  const ui = {
    subView: "conversas",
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
    embeddedMap: null
  };

  function persistState() { try { localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(state)); } catch (_) {} }
  function persistProfile() { try { localStorage.setItem(STORAGE_PROFILE_KEY, JSON.stringify(myProfile)); } catch (_) {} }
  function saveUnifiedOperatorProfile(patch) {
    if (patch && typeof patch === "object") {
      if (patch.indicativo != null) myProfile.indicativo = String(patch.indicativo).trim().toUpperCase().slice(0, 20) || myProfile.indicativo;
      if (patch.funcao != null) myProfile.funcao = String(patch.funcao).trim().toUpperCase();
      if (patch.viaturaPrefixo != null) myProfile.viaturaPrefixo = String(patch.viaturaPrefixo).trim().toUpperCase().slice(0, 20);
      if (patch.emblemaDataUrl != null) myProfile.emblemaDataUrl = String(patch.emblemaDataUrl).slice(0, 85000);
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
      } catch (_) {}
    }
    if (typeof global.azimuteApplyMyArrowShape === "function") {
      try { global.azimuteApplyMyArrowShape(roleMeta.shape); } catch (_) {}
    }
    if (Az && typeof Az.applyCrewRole === "function") {
      try { Az.applyCrewRole(myProfile.funcao); } catch (_) {}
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
    if (Az && tac && tac.roomCode && typeof Az.broadcastPacket === "function") {
      try { sent4g = Boolean(Az.broadcastPacket(Object.assign({ urgentQueue: true }, pkt))); } catch (_) {}
    }
    if (transport === "RADIO-P2" && global.AzMeshCodec && typeof global.AzMeshCodec.transmitPacket === "function") {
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
      transport: sent4g && transport === "4G" ? "4G" : (sentRf ? "RADIO-P2" : transport),
      deliveredImmediate: Boolean(sent4g || sentRf)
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
        id: cid, kind: "direct", peerUid: cleanUid,
        title: String(peerQra || "INTEGRANTE").toUpperCase(),
        peerRole: String(peerRole || "VIATURA"),
        peerVtr: String(peerVtr || ""),
        pinnedConv: false, unread: 0, pinnedMsgIds: [], messages: []
      };
    } else if (peerQra) {
      state.conversations[cid].title = String(peerQra).toUpperCase();
    }
    persistState();
    return state.conversations[cid];
  }

  function sendMessage(opts) {
    const o = (opts && typeof opts === "object") ? opts : {};
    const convId = String(o.convId || ui.activeConvId || "__GUARNICAO__");
    const conv = state.conversations[convId] || state.conversations["__GUARNICAO__"];
    const text = String(o.text != null ? o.text : "").trim();
    if (!text && !o.poll && !o.pinAttachment && !o.isPttClip) return null;

    const ttl = o.ttlMode || ui.ttlMode || "none";
    const sendMode = o.sendMode || ui.sendMode || "normal";
    const msgId = o.id || makeId("rmsg");
    const now = Date.now();
    const transportNow = detectLiveTransportMode();

    const msg = {
      id: msgId,
      convId: conv.id,
      topic: conv.kind === "garrison" ? String(o.topic || ui.activeTopic || "geral") : "geral",
      uid: myProfile.uid,
      qra: myProfile.indicativo,
      funcRole: myProfile.funcao,
      viaturaPrefixo: myProfile.viaturaPrefixo,
      emblemaDataUrl: myProfile.emblemaDataUrl,
      mine: true,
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
      status: transportNow === "FILA-OFFLINE" ? "queued" : "sent",
      readBy: []
    };

    conv.messages.push(msg);
    if (conv.messages.length > 250) conv.messages = conv.messages.slice(-250);
    ui.replyDraft = null;

    if (conv.id !== "__SAVED__") {
      const dispatch = broadcastRedeWirePacket({
        kind: "rede_pkt",
        subKind: "chat_msg",
        targetUid: conv.kind === "direct" ? (conv.peerUid || "") : "",
        msg: Object.assign({}, msg, { mine: false }),
        lat: msg.pinAttachment ? msg.pinAttachment.lat : undefined,
        lng: msg.pinAttachment ? msg.pinAttachment.lng : undefined,
        priorityAlert: msg.priorityAlert,
        ts: now
      });
      msg.transport = dispatch.transport;
      msg.status = dispatch.transport === "FILA-OFFLINE" ? "queued" : (dispatch.transport === "RADIO-P2" ? "delivered" : "sent");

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
    const label = String(o.label || (pinKind === "PONTO_FUTURO" ? ("Ponto Futuro • " + myProfile.indicativo) : ("Pin • " + myProfile.indicativo))).slice(0, 48);
    return sendMessage({
      convId: o.convId || ui.activeConvId,
      topic: ui.activeTopic === "geral" ? "posicoes" : ui.activeTopic,
      text: label,
      pinAttachment: { kind: pinKind, label: label, lat: lat, lng: lng }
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

  function generateAdmInvite() {
    myProfile.isAdm = true;
    persistProfile();
    if (global.AzQrSync && typeof global.AzQrSync.createShiftInvite === "function") {
      ui.activeInvite = global.AzQrSync.createShiftInvite({ shiftHours: 12, requireAdmApproval: true });
    } else {
      const code = "TRN-" + Math.random().toString(36).slice(2, 8).toUpperCase();
      ui.activeInvite = { roomCode: (getTac() && getTac().roomCode) || "GUARNICAO", tempCode: code, shiftHours: 12, qrPayload: "AZINV1|" + code, qrSvg: "" };
    }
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
    if (pkt.subKind === "chat_msg" && pkt.msg) {
      const m = pkt.msg;
      if (m.uid === myUid || (pkt.targetUid && pkt.targetUid !== myUid)) return false;
      const rxTransport = pkt._viaRadioAprsK1 ? "RADIO-P2" : "4G";
      const conv = pkt.targetUid ? ensureDirectConversation(m.uid, m.qra, m.funcRole, m.viaturaPrefixo) : state.conversations["__GUARNICAO__"];
      if ((conv.messages || []).some(function (x) { return x.id === m.id; })) return true;

      const storedMsg = Object.assign({}, m, { convId: conv.id, mine: false, transport: rxTransport, status: "delivered" });
      conv.messages.push(storedMsg);

      const redeVisible = typeof document !== "undefined" && !document.hidden &&
        global.azimuteCurrentViewId === "rede" && ui.subView === "conversas" && ui.activeConvId === conv.id;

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
      return '<button type="button" data-rm-conv="' + escHtml(c.id) + '" style="flex-shrink:0;padding:5px 9px;border-radius:7px;border:1px solid ' + (on ? '#C5A869' : '#262626') + ';background:' + (on ? '#C5A869' : '#161616') + ';color:' + (on ? '#0D0D0D' : '#F5F5F5') + ';font:800 10px system-ui,sans-serif;cursor:pointer;">' +
        escHtml(c.title) + badge + '</button>';
    }).join("");

    const topicStripHtml = activeConv.kind === "garrison"
      ? ('<div style="display:flex;gap:4px;overflow-x:auto;padding:4px 0;">' +
          TOPICS.map(function (t) {
            const on = ui.activeTopic === t.id;
            return '<button type="button" data-rm-topic="' + t.id + '" style="flex-shrink:0;padding:3px 8px;border-radius:5px;border:1px solid ' + (on ? '#C5A869' : '#262626') + ';background:' + (on ? '#1F1B12' : '#0D0D0D') + ';color:' + (on ? '#C5A869' : '#9CA3AF') + ';font:800 9.5px monospace;cursor:pointer;"># ' + escHtml(t.label) + '</button>';
          }).join("") +
        '</div>')
      : '';

    const pinnedBarHtml = pinnedMsgs.length
      ? ('<div style="background:#161616;border-left:3px solid #C5A869;border-radius:6px;padding:4px 8px;margin-top:3px;display:flex;flex-direction:column;gap:2px;">' +
          pinnedMsgs.map(function (pm, idx) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px;font-size:10px;">' +
              '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><strong style="color:#C5A869;">FIXADA ' + (idx + 1) + '/3 [' + escHtml(pm.qra) + ']:</strong> ' + escHtml(pm.text) + '</span>' +
              '<button type="button" data-rm-unpin="' + escHtml(pm.id) + '" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">X</button>' +
            '</div>';
          }).join("") +
        '</div>')
      : '';

    const threadHtml = msgs.length ? msgs.map(function (m) {
      const isPinned = (activeConv.pinnedMsgIds || []).includes(m.id);
      const quoteHtml = m.replyTo
        ? ('<div style="padding:3px 6px;margin-bottom:4px;border-left:2px solid #C5A869;background:#0D0D0D;border-radius:4px;font-size:9.5px;color:#D1D5DB;"><strong>' + escHtml(m.replyTo.qra) + ':</strong> ' + escHtml(m.replyTo.excerpt) + '</div>')
        : '';
      const pollHtml = m.poll
        ? ('<div style="margin-top:5px;display:flex;flex-direction:column;gap:4px;">' +
            m.poll.options.map(function (op) {
              const cnt = (op.votes || []).length;
              return '<button type="button" data-rm-vote="' + escHtml(m.id + '|' + op.id) + '" style="display:flex;justify-content:space-between;padding:5px 8px;border-radius:5px;background:#0D0D0D;border:1px solid #C5A869;color:#F5F5F5;font:700 10px system-ui,sans-serif;cursor:pointer;">' +
                '<span>' + escHtml(op.label) + '</span><strong style="color:#C5A869;">' + cnt + ' voto(s)</strong></button>';
            }).join("") +
          '</div>')
        : '';
      const pinCardHtml = m.pinAttachment
        ? ('<button type="button" data-rm-jump-pin="' + escHtml(m.pinAttachment.lat + '|' + m.pinAttachment.lng + '|' + m.pinAttachment.kind + '|' + m.pinAttachment.label) + '" style="margin-top:5px;width:100%;padding:6px 8px;border-radius:6px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:flex;align-items:center;justify-content:space-between;font:800 10px monospace;cursor:pointer;">' +
            '<span>' + escHtml(m.pinAttachment.kind) + ': ' + escHtml(m.pinAttachment.label) + '</span>' +
            '<span>' + Number(m.pinAttachment.lat).toFixed(4) + ', ' + Number(m.pinAttachment.lng).toFixed(4) + ' &rarr;</span>' +
          '</button>')
        : '';
      const ttlBadge = m.ttlMode && m.ttlMode !== "none"
        ? (' <span style="font:800 8.5px monospace;color:#C5A869;">[TTL ' + escHtml(m.ttlMode.toUpperCase()) + ']</span>')
        : '';
      const prioBadge = m.priorityAlert
        ? (' <span style="padding:1px 4px;border-radius:3px;background:#EF4444;color:#FFFFFF;font:900 8.5px monospace;">' + escHtml(m.priorityAlert) + '</span>')
        : (m.silentSend ? ' <span style="font:800 8.5px monospace;color:#9CA3AF;">[SILENCIOSO]</span>' : '');
      const readDetailOpen = ui.readDetailMsgId === m.id;
      const readInfoHtml = (readDetailOpen && Array.isArray(m.readBy) && m.readBy.length)
        ? ('<div style="margin-top:4px;padding:4px 6px;border-radius:4px;background:#0D0D0D;border:1px solid #C5A869;font:700 9px monospace;color:#C5A869;">Lido por: ' +
            m.readBy.map(function (r) { return escHtml(r.qra) + ' (' + formatTimeFull(r.at) + ')'; }).join(', ') +
          '</div>')
        : '';

      return '<article data-rm-msgid="' + escHtml(m.id) + '" style="align-self:' + (m.mine ? 'flex-end' : 'flex-start') + ';width:min(92%, 440px);padding:7px 9px;border-radius:9px;background:#161616;border:1px solid ' + (m.mine ? '#C5A869' : '#282828') + ';">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:3px;">' +
          '<button type="button" data-rm-member-card="' + escHtml(m.uid + '|' + m.qra + '|' + (m.funcRole || '') + '|' + (m.viaturaPrefixo || '') + '|' + m.id) + '" style="background:none;border:none;padding:0;display:inline-flex;align-items:center;gap:5px;color:#C5A869;font:900 10.5px system-ui,sans-serif;cursor:pointer;">' +
            renderRoleGeometrySvg(m.funcRole, m.mine ? "#C5A869" : "#4ADE80", 14) +
            '<span>' + escHtml(m.qra) + (m.viaturaPrefixo ? ' • ' + escHtml(m.viaturaPrefixo) : '') + '</span>' +
          '</button>' +
          '<div style="display:inline-flex;align-items:center;gap:4px;">' +
            renderTransportBadgeHtml(m.transport) +
            prioBadge + ttlBadge +
          '</div>' +
        '</div>' +
        quoteHtml +
        '<div style="font-size:12px;line-height:1.38;color:#F5F5F5;word-break:break-word;">' + escHtml(m.text) + '</div>' +
        pollHtml + pinCardHtml + readInfoHtml +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:5px;gap:6px;">' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" data-rm-reply="' + escHtml(m.id) + '" style="background:none;border:none;color:#9CA3AF;font:800 9px monospace;padding:0;cursor:pointer;">CITAR</button>' +
            '<button type="button" data-rm-pinmsg="' + escHtml(m.id) + '" style="background:none;border:none;color:' + (isPinned ? '#C5A869' : '#9CA3AF') + ';font:800 9px monospace;padding:0;cursor:pointer;">' + (isPinned ? 'DESAFIXAR' : 'FIXAR') + '</button>' +
            '<button type="button" data-rm-savemsg="' + escHtml(m.id) + '" style="background:none;border:none;color:#9CA3AF;font:800 9px monospace;padding:0;cursor:pointer;">SALVAR</button>' +
          '</div>' +
          '<button type="button" data-rm-readdetail="' + escHtml(m.id) + '" style="background:none;border:none;padding:0;display:inline-flex;align-items:center;gap:4px;color:#9CA3AF;font:700 9.5px monospace;cursor:pointer;">' +
            '<span>' + formatTimeShort(m.ts) + '</span>' +
            (m.mine ? renderReceiptTicksSvg(m.status) : '') +
          '</button>' +
        '</div>' +
      '</article>';
    }).join("") : '<div style="margin:auto;padding:14px;text-align:center;color:#9CA3AF;font-size:11.5px;background:#161616;border:1px solid #262626;border-radius:8px;">Fio limpo neste canal/topico • Teclado nativo com corretor pronto abaixo.</div>';

    const replyBarHtml = ui.replyDraft
      ? ('<div style="display:flex;justify-content:space-between;align-items:center;padding:4px 8px;background:#0D0D0D;border-left:3px solid #C5A869;border-radius:5px;font-size:10px;">' +
          '<span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"><strong style="color:#C5A869;">Respondendo a ' + escHtml(ui.replyDraft.qra) + ':</strong> ' + escHtml(ui.replyDraft.excerpt) + '</span>' +
          '<button type="button" id="azRedeCancelReplyBtn" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">X</button>' +
        '</div>')
      : '';

    const collapseStyle = ui.barsCollapsed
      ? "max-height:0;opacity:0;overflow:hidden;padding:0;margin:0;transition:all .16s ease;"
      : "max-height:160px;opacity:1;overflow:hidden;padding:5px 8px;transition:all .16s ease;";

    return '<div id="azRedeConvTopCollapse" style="background:#0D0D0D;border-bottom:1px solid #222;' + collapseStyle + '">' +
        '<div style="display:flex;gap:5px;overflow-x:auto;padding-bottom:3px;">' + convChipsHtml + '</div>' +
        topicStripHtml +
        pinnedBarHtml +
      '</div>' +
      '<div id="azRedeMessagesScroller" style="flex:1;min-height:0;overflow-y:auto;padding:8px 10px;display:flex;flex-direction:column;gap:7px;background:#0D0D0D;">' +
        threadHtml +
      '</div>' +
      '<div style="background:#161616;border-top:1px solid #C5A869;padding:6px 8px;display:flex;flex-direction:column;gap:5px;">' +
        replyBarHtml +
        '<div style="display:flex;gap:4px;overflow-x:auto;align-items:center;">' +
          '<select id="azRedeSendModeSel" style="' + inpCss + 'padding:3px 6px;font-size:10px;">' +
            '<option value="normal"' + (ui.sendMode === 'normal' ? ' selected' : '') + '>Envio Normal</option>' +
            '<option value="silent"' + (ui.sendMode === 'silent' ? ' selected' : '') + '>Envio Silencioso</option>' +
            '<option value="reagrupar"' + (ui.sendMode === 'reagrupar' ? ' selected' : '') + '>Alerta Reagrupar</option>' +
          '</select>' +
          '<select id="azRedeTtlSel" style="' + inpCss + 'padding:3px 6px;font-size:10px;">' +
            '<option value="none"' + (ui.ttlMode === 'none' ? ' selected' : '') + '>Sem autodestruicao</option>' +
            '<option value="1h"' + (ui.ttlMode === '1h' ? ' selected' : '') + '>Autodestruir: 1h</option>' +
            '<option value="6h"' + (ui.ttlMode === '6h' ? ' selected' : '') + '>Autodestruir: 6h</option>' +
            '<option value="turno"' + (ui.ttlMode === 'turno' ? ' selected' : '') + '>Fim do turno</option>' +
          '</select>' +
          '<button type="button" id="azRedeQuickPollBtn" style="' + btnCss + 'padding:4px 7px;font-size:9.5px;">ENQUETE 1-TOQUE</button>' +
          '<button type="button" id="azRedeSendPinBtn" style="' + btnCss + 'padding:4px 7px;font-size:9.5px;">PIN / P. FUTURO</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;align-items:flex-end;">' +
          '<textarea id="azRedeComposerInput" rows="1" maxlength="900" autocorrect="on" spellcheck="true" autocapitalize="sentences" autocomplete="on" data-native-kb="1" data-no-tkb="1" placeholder="Mensagem na Rede Fechada..." style="' + inpCss + 'flex:1;min-height:38px;max-height:88px;resize:none;font-size:12.5px;line-height:1.35;"></textarea>' +
          '<button type="button" id="azRedeSendMsgBtn" style="' + btnCss + 'height:38px;padding:0 13px;background:#C5A869;color:#0D0D0D;">ENVIAR</button>' +
        '</div>' +
      '</div>';
  }
  function renderMuralAndAccessSubView(inpCss, btnCss) {
    const tac = getTac();
    const mates = (tac && tac.teammates) ? Object.values(tac.teammates).filter(function (m) { return m && m.uid && m.uid !== myProfile.uid && !state.removedUids.includes(m.uid); }) : [];
    const inv = ui.activeInvite;
    const rolesOpts = FUNCTION_ROLES.map(function (r) {
      const sel = resolveRoleMeta(myProfile.funcao).id === r.id ? " selected" : "";
      return '<option value="' + r.id + '"' + sel + '>' + escHtml(r.label) + '</option>';
    }).join("");

    return '<div style="flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;background:#0D0D0D;">' +
      '<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:9px;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">' +
          '<span style="font:900 10.5px monospace;color:#C5A869;">PERFIL UNICO DO OPERADOR (MENSAGENS + MAPA)</span>' +
          renderRoleGeometrySvg(myProfile.funcao, "#C5A869", 18) +
        '</div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-bottom:6px;">' +
          '<input id="azRedeProfQra" type="text" value="' + escHtml(myProfile.indicativo) + '" placeholder="Indicativo" autocorrect="on" spellcheck="true" data-native-kb="1" style="' + inpCss + '" />' +
          '<select id="azRedeProfRole" style="' + inpCss + '">' + rolesOpts + '</select>' +
          '<input id="azRedeProfVtr" type="text" value="' + escHtml(myProfile.viaturaPrefixo) + '" placeholder="Viatura / Prefixo (ex: VP-1842)" style="' + inpCss + '" />' +
          '<input id="azRedeProfStatus" type="text" value="' + escHtml(myProfile.status) + '" placeholder="Status" autocorrect="on" spellcheck="true" data-native-kb="1" style="' + inpCss + '" />' +
        '</div>' +
        '<div style="display:flex;gap:6px;align-items:center;">' +
          '<input type="file" id="azRedeProfPhotoInp" accept="image/*" style="display:none;" />' +
          '<button type="button" id="azRedeProfPhotoBtn" style="' + btnCss + '">FOTO / EMBLEMA</button>' +
          '<button type="button" id="azRedeProfSaveBtn" style="' + btnCss + 'flex:1;background:#C5A869;color:#0D0D0D;">ATUALIZAR PERFIL NO MAPA E REDE</button>' +
        '</div>' +
      '</div>' +

      '<div style="background:#161616;border:1px solid #2A2A2A;border-radius:8px;padding:9px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">' +
          '<span style="font:900 10.5px monospace;color:#C5A869;">ACESSO FECHADO ADM (QR CODE + CODIGO TEMPORARIO)</span>' +
          '<button type="button" id="azRedeGenInvBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">GERAR CONVITE</button>' +
        '</div>' +
        (inv ? (
          '<div style="display:flex;gap:8px;align-items:center;padding:7px;background:#0D0D0D;border:1px solid #C5A869;border-radius:7px;margin-bottom:6px;">' +
            '<div style="width:84px;height:84px;background:#C5A869;padding:3px;border-radius:5px;flex-shrink:0;display:flex;align-items:center;justify-content:center;">' + (inv.qrSvg || '') + '</div>' +
            '<div style="flex:1;min-width:0;">' +
              '<div style="font:900 11px monospace;color:#C5A869;">CODIGO: ' + escHtml(inv.tempCode) + '</div>' +
              '<div style="font-size:10px;color:#D1D5DB;margin-top:2px;">Sala: ' + escHtml(inv.roomCode) + ' • Turno ' + inv.shiftHours + 'h</div>' +
              '<button type="button" id="azRedeShareInvBtn" style="' + btnCss + 'margin-top:5px;width:100%;">COPIAR / COMPARTILHAR</button>' +
            '</div>' +
          '</div>'
        ) : '') +
        '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
          '<input id="azRedeJoinCodeInp" type="text" placeholder="Ingresso por codigo TRN-... ou payload QR" style="' + inpCss + 'flex:1;" />' +
          '<button type="button" id="azRedeReqJoinBtn" style="' + btnCss + '">INGRESSAR</button>' +
        '</div>' +
        (state.pendingApprovals.length ? state.pendingApprovals.map(function (c) {
          return '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;background:#0D0D0D;border:1px solid #C5A869;border-radius:6px;margin-bottom:4px;font-size:10.5px;">' +
            '<span><strong>' + escHtml(c.qra) + '</strong> (' + escHtml(c.funcRole || 'INTEGRANTE') + ')</span>' +
            '<div style="display:flex;gap:4px;">' +
              '<button type="button" data-rm-approve="' + escHtml(c.uid) + '" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">APROVAR</button>' +
              '<button type="button" data-rm-reject="' + escHtml(c.uid) + '" style="' + btnCss + 'border-color:#EF4444;color:#EF4444;">RECUSAR</button>' +
            '</div>' +
          '</div>';
        }).join("") : '<div style="font-size:10px;color:#9CA3AF;">Fila de aprovacao ADM sem pendencias.</div>') +
        (mates.length ? ('<div style="margin-top:6px;display:flex;flex-direction:column;gap:4px;">' +
          mates.map(function (m) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;padding:5px 7px;background:#0D0D0D;border:1px solid #262626;border-radius:6px;font-size:10.5px;">' +
              '<span style="display:inline-flex;align-items:center;gap:5px;">' + renderRoleGeometrySvg(m.funcRole || m.crewRole, "#4ADE80", 14) + '<strong>' + escHtml(m.qra || m.uid) + '</strong></span>' +
              '<button type="button" data-rm-kick="' + escHtml(m.uid + '|' + (m.qra || '')) + '" style="' + btnCss + 'border-color:#EF4444;color:#EF4444;padding:3px 7px;">REMOVER</button>' +
            '</div>';
          }).join("") + '</div>') : '') +
      '</div>' +

      '<div style="background:#161616;border:1px solid #2A2A2A;border-radius:8px;padding:9px;">' +
        '<div style="font:900 10.5px monospace;color:#C5A869;margin-bottom:6px;">MURAL / INFORME DA GUARNICAO</div>' +
        '<div style="display:flex;gap:5px;margin-bottom:6px;">' +
          '<input id="azRedeMuralInp" type="text" placeholder="Registrar informe para toda a guarnicao..." autocorrect="on" spellcheck="true" data-native-kb="1" style="' + inpCss + 'flex:1;" />' +
          '<button type="button" id="azRedeMuralPostBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">PUBLICAR</button>' +
        '</div>' +
        (state.mural.length ? state.mural.slice(-15).reverse().map(function (b) {
          return '<div style="padding:6px 8px;border-radius:6px;background:#0D0D0D;border:1px solid #262626;margin-bottom:4px;font-size:11px;">' +
            '<div style="font:800 9.5px monospace;color:#C5A869;">' + escHtml(b.qra) + ' • ' + formatTimeShort(b.ts) + '</div>' +
            '<div style="color:#F5F5F5;margin-top:2px;">' + escHtml(b.text) + '</div>' +
          '</div>';
        }).join("") : '<div style="font-size:10.5px;color:#9CA3AF;">Nenhum informe publicado neste turno.</div>') +
      '</div>' +
    '</div>';
  }

  function renderMapaIntegradoSubView(btnCss) {
    const tac = getTac();
    const mates = (tac && tac.teammates) ? Object.values(tac.teammates).filter(function (m) { return m && Number.isFinite(m.lat) && Number.isFinite(m.lng); }) : [];
    const pins = (tac && Array.isArray(tac.pins)) ? tac.pins.slice(-8) : [];
    const pfs = (tac && tac.pontosFuturos) ? Object.values(tac.pontosFuturos).filter(function (p) { return p && p.active; }) : [];

    return '<div style="flex:1;display:flex;flex-direction:column;min-height:0;background:#0D0D0D;padding:8px;gap:7px;">' +
      '<div id="azRedeEmbeddedMapCanvas" style="flex:1;min-height:240px;border-radius:9px;border:1.5px solid #C5A869;background:#161616;position:relative;overflow:hidden;"></div>' +
      '<div style="background:#161616;border:1px solid #262626;border-radius:8px;padding:7px;max-height:132px;overflow-y:auto;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:5px;">' +
          '<span style="font:900 10px monospace;color:#C5A869;">GUARNICAO, ENLACES E MARCADORES ATIVOS</span>' +
          '<button type="button" id="azRedeExpandMainMapBtn" style="' + btnCss + 'padding:3px 8px;">ABRIR TELA MAPAS</button>' +
        '</div>' +
        '<div style="display:flex;flex-wrap:wrap;gap:5px;">' +
          '<span style="padding:3px 7px;border-radius:5px;background:#0D0D0D;border:1px solid #C5A869;font:800 9.5px monospace;color:#C5A869;display:inline-flex;align-items:center;gap:4px;">' +
            renderRoleGeometrySvg(myProfile.funcao, "#C5A869", 13) + escHtml(myProfile.indicativo) + ' (VOCE)' +
          '</span>' +
          mates.map(function (m) {
            return '<button type="button" data-rm-fly="' + m.lat + '|' + m.lng + '" style="padding:3px 7px;border-radius:5px;background:#0D0D0D;border:1px solid #2A2A2A;color:#F5F5F5;font:800 9.5px monospace;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">' +
              renderRoleGeometrySvg(m.funcRole || m.crewRole, "#4ADE80", 13) + escHtml(m.qra || "INTEGRANTE") + '</button>';
          }).join("") +
          pfs.map(function (pf) {
            return '<button type="button" data-rm-fly="' + pf.lat + '|' + pf.lng + '" style="padding:3px 7px;border-radius:5px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;font:800 9.5px monospace;cursor:pointer;">P. FUTURO • ' + escHtml(pf.qra || '') + '</button>';
          }).join("") +
          pins.map(function (p) {
            return '<button type="button" data-rm-fly="' + p.lat + '|' + p.lng + '" style="padding:3px 7px;border-radius:5px;background:#0D0D0D;border:1px solid #333;color:#D1D5DB;font:800 9.5px monospace;cursor:pointer;">PIN • ' + escHtml(p.label || 'MARCADOR') + '</button>';
          }).join("") +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function mountEmbeddedMapLibre() {
    if (typeof document === "undefined") return;
    const slot = document.getElementById("azRedeEmbeddedMapCanvas");
    if (!slot) return;
    const tac = getTac();
    const Az = getAz();
    const centerLat = (tac && tac.myPos && Number.isFinite(tac.myPos.lat)) ? tac.myPos.lat : -19.9191;
    const centerLng = (tac && tac.myPos && Number.isFinite(tac.myPos.lng)) ? tac.myPos.lng : -43.9386;

    if (global.maplibregl && typeof global.maplibregl.Map === "function") {
      try {
        if (ui.embeddedMap && typeof ui.embeddedMap.remove === "function") {
          try {
            if (tac && Array.isArray(tac.maps)) tac.maps = tac.maps.filter(function (m) { return m !== ui.embeddedMap; });
            ui.embeddedMap.remove();
          } catch (_) {}
          ui.embeddedMap = null;
        }
        const mainMap = Az && typeof Az.getActiveMap === "function" ? Az.getActiveMap() : global.azGeoMap;
        const sharedStyle = (mainMap && typeof mainMap.getStyle === "function" && mainMap.getStyle()) || {
          version: 8,
          sources: { osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256 } },
          layers: [{ id: "osm-base", type: "raster", source: "osm" }]
        };
        ui.embeddedMap = new global.maplibregl.Map({ container: slot, style: sharedStyle, center: [centerLng, centerLat], zoom: 15, attributionControl: false });
        ui.embeddedMap.on("load", function () {
          if (tac && Array.isArray(tac.maps) && !tac.maps.includes(ui.embeddedMap)) {
            tac.maps.push(ui.embeddedMap);
            if (tac.teammates) {
              Object.values(tac.teammates).forEach(function (m) {
                if (m && Az && typeof Az.renderMateOnMap === "function") Az.renderMateOnMap(m, ui.embeddedMap);
              });
            }
          }
        });
        return;
      } catch (_) {}
    }
    slot.innerHTML = '<div style="height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#C5A869;font:800 11px monospace;gap:6px;">' +
      renderRoleGeometrySvg(myProfile.funcao, "#C5A869", 26) +
      '<span>MAPA INTEGRADO • QTH ' + centerLat.toFixed(5) + ', ' + centerLng.toFixed(5) + '</span></div>';
  }

  function renderPacotesTerrenoSubView(inpCss, btnCss) {
    const pkgs = (global.AzDeslocamento && typeof global.AzDeslocamento.listTerrainPackages === "function")
      ? global.AzDeslocamento.listTerrainPackages() : [];
    return '<div style="flex:1;overflow-y:auto;padding:10px;display:flex;flex-direction:column;gap:8px;background:#0D0D0D;">' +
      '<div style="background:#161616;border:1px solid #C5A869;border-radius:8px;padding:9px;">' +
        '<div style="font:900 10.5px monospace;color:#C5A869;margin-bottom:6px;">PACOTES DE TERRENO DO SETOR (CACHE OFFLINE + COMPARTILHAMENTO)</div>' +
        '<div style="display:flex;gap:5px;">' +
          '<input id="azRedePkgNameInp" type="text" placeholder="Identificacao do setor (ex: Quadrante Norte)..." autocorrect="on" spellcheck="true" data-native-kb="1" style="' + inpCss + 'flex:1;" />' +
          '<button type="button" id="azRedeCreatePkgBtn" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">GERAR PACOTE</button>' +
        '</div>' +
      '</div>' +
      (pkgs.length ? pkgs.map(function (p) {
        return '<div style="background:#161616;border:1px solid #262626;border-radius:8px;padding:8px;display:flex;justify-content:space-between;align-items:center;gap:8px;">' +
          '<div><div style="font:800 11.5px system-ui,sans-serif;color:#F5F5F5;">' + escHtml(p.name) + '</div>' +
          '<div style="font:700 9.5px monospace;color:#C5A869;">Raio ' + p.radiusM + 'm • ' + (p.tileCount || 0) + ' quadrantes • ' + (p.alleyTraces ? p.alleyTraces.length : 0) + ' becos</div></div>' +
          '<div style="display:flex;gap:5px;">' +
            '<button type="button" data-rm-pkg-map="' + p.centerLat + '|' + p.centerLng + '" style="' + btnCss + '">MAPA</button>' +
            '<button type="button" data-rm-pkg-send="' + escHtml(p.id) + '" style="' + btnCss + 'background:#C5A869;color:#0D0D0D;">ENVIAR</button>' +
          '</div></div>';
      }).join("") : '<div style="padding:14px;text-align:center;background:#161616;border:1px solid #262626;border-radius:8px;color:#9CA3AF;font-size:11px;">Nenhum pacote de terreno salvo neste dispositivo.</div>') +
    '</div>';
  }
  function triggerQuickFloatingPtt(active) {
    const next = Boolean(active);
    if (next === ui.pttRecording) return ui.pttRecording;
    ui.pttRecording = next;
    const Az = getAz();
    if (next) {
      ui._pttStartedAt = Date.now();
      if (Az && typeof Az.unlockAudioOutput === "function") Az.unlockAudioOutput();
      if (Az && typeof Az.startSelectedPtt === "function") { try { Az.startSelectedPtt(); } catch (_) {} }
    } else {
      if (Az && typeof Az.stopSelectedPtt === "function") { try { Az.stopSelectedPtt(); } catch (_) {} }
      const dur = Math.max(1, Math.round((Date.now() - (ui._pttStartedAt || Date.now())) / 1000));
      sendMessage({ isPttClip: true, pttDurationSec: dur, text: "Audio PTT transmitido (" + dur + "s)" });
    }
    const btn = typeof document !== "undefined" ? document.getElementById("azRedeFloatPttBtn") : null;
    if (btn) {
      btn.style.background = next ? "#EF4444" : "#C5A869";
      btn.style.color = next ? "#FFFFFF" : "#0D0D0D";
    }
    return ui.pttRecording;
  }

  function renderView() {
    if (typeof document === "undefined") return;
    const host = document.getElementById("view-rede");
    if (!host) return;

    const inpCss = "padding:6px 8px;border-radius:6px;border:1px solid #C5A869;background:#0D0D0D;color:#F5F5F5;outline:none;";
    const btnCss = "padding:6px 9px;border-radius:6px;border:1px solid #C5A869;background:#161616;color:#C5A869;font:900 10px system-ui,sans-serif;letter-spacing:.4px;cursor:pointer;";
    const tac = getTac();
    const roomName = (tac && tac.roomCode) ? ("SALA " + tac.roomCode) : "SALA FECHADA";

    const subTabBtn = function (id, lbl) {
      const on = ui.subView === id;
      return '<button type="button" data-rm-subview="' + id + '" style="flex:1;padding:6px 4px;border:none;border-bottom:2px solid ' + (on ? '#C5A869' : 'transparent') + ';background:' + (on ? '#161616' : '#0D0D0D') + ';color:' + (on ? '#C5A869' : '#9CA3AF') + ';font:900 9.5px system-ui,sans-serif;letter-spacing:.3px;cursor:pointer;">' + lbl + '</button>';
    };
    const fltChip = function (id, lbl) {
      const on = ui.quickFilter === id;
      return '<button type="button" data-rm-qfilter="' + id + '" style="flex-shrink:0;padding:3px 8px;border-radius:99px;border:1px solid ' + (on ? '#C5A869' : '#282828') + ';background:' + (on ? '#C5A869' : '#161616') + ';color:' + (on ? '#0D0D0D' : '#D1D5DB') + ';font:800 9px monospace;cursor:pointer;">' + lbl + '</button>';
    };

    const barCollapseCss = ui.barsCollapsed
      ? "max-height:0;opacity:0;overflow:hidden;transition:all .16s ease;"
      : "max-height:92px;opacity:1;overflow:hidden;transition:all .16s ease;";

    let bodyHtml = "";
    if (ui.subView === "mural") bodyHtml = renderMuralAndAccessSubView(inpCss, btnCss);
    else if (ui.subView === "mapa") bodyHtml = renderMapaIntegradoSubView(btnCss);
    else if (ui.subView === "pacotes") bodyHtml = renderPacotesTerrenoSubView(inpCss, btnCss);
    else bodyHtml = renderConversasSubView(inpCss, btnCss);

    const ct = ui.memberCardTarget;
    const memberModalHtml = ct
      ? ('<div id="azRedeMemberQuickCard" style="position:absolute;inset:0;z-index:40;background:rgba(13,13,13,0.82);display:flex;align-items:center;justify-content:center;padding:14px;">' +
          '<div style="width:min(320px,100%);background:#161616;border:1.5px solid #C5A869;border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px;">' +
            '<div style="display:flex;align-items:center;justify-content:space-between;">' +
              '<span style="display:inline-flex;align-items:center;gap:6px;font:900 12px system-ui,sans-serif;color:#C5A869;">' + renderRoleGeometrySvg(ct.role, "#C5A869", 18) + escHtml(ct.qra) + '</span>' +
              '<button type="button" id="azRedeCloseMemberCardBtn" style="background:none;border:none;color:#9CA3AF;font-weight:900;cursor:pointer;">X</button>' +
            '</div>' +
            '<div style="font:700 10px monospace;color:#D1D5DB;">Funcao: ' + escHtml(resolveRoleMeta(ct.role).label) + (ct.vtr ? ' • VTR ' + escHtml(ct.vtr) : '') + '</div>' +
            '<button type="button" id="azRedeCardOpenDmBtn" style="' + btnCss + 'width:100%;background:#C5A869;color:#0D0D0D;">MENSAGEM DIRETA</button>' +
            '<button type="button" id="azRedeCardSeeMapBtn" style="' + btnCss + 'width:100%;">VER NO MAPA</button>' +
          '</div></div>')
      : '';

    host.innerHTML =
      '<div style="position:relative;height:calc(100dvh - var(--az-bnav-h, 58px) - 6px);min-height:420px;display:flex;flex-direction:column;background:#0D0D0D;color:#F5F5F5;border:1px solid #222;border-radius:10px;overflow:hidden;">' +
        '<header id="azRedeTopHeader" style="padding:7px 10px;background:#161616;border-bottom:1px solid #C5A869;display:flex;align-items:center;justify-content:space-between;gap:8px;cursor:pointer;">' +
          '<div style="display:flex;align-items:center;gap:7px;min-width:0;">' +
            renderRoleGeometrySvg(myProfile.funcao, "#C5A869", 18) +
            '<div style="min-width:0;">' +
              '<div style="font:900 11.5px system-ui,sans-serif;color:#C5A869;letter-spacing:.5px;">REDE / MENSAGENS</div>' +
              '<div style="font:700 9px monospace;color:#D1D5DB;">' + escHtml(roomName) + ' • ' + escHtml(myProfile.indicativo) + (myProfile.viaturaPrefixo ? ' (' + escHtml(myProfile.viaturaPrefixo) + ')' : '') + '</div>' +
            '</div>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:6px;">' + renderTransportBadgeHtml() + '</div>' +
        '</header>' +
        '<div id="azRedeSecondaryBars" style="background:#0D0D0D;' + barCollapseCss + '">' +
          '<div style="display:flex;border-bottom:1px solid #222;">' +
            subTabBtn("conversas", "CONVERSAS") +
            subTabBtn("mural", "MURAL / INFORME") +
            subTabBtn("mapa", "MAPA INTEGRADO") +
            subTabBtn("pacotes", "PACOTES DE TERRENO") +
          '</div>' +
          (ui.subView === "conversas" ? (
            '<div style="display:flex;gap:5px;overflow-x:auto;padding:5px 8px;border-bottom:1px solid #1C1C1C;">' +
              fltChip("todos", "TODOS") + fltChip("fixados", "FIXADOS") + fltChip("guarnicoes", "GUARNICOES") + fltChip("individuais", "INDIVIDUAIS") + fltChip("ptt", "PTT") +
            '</div>'
          ) : '') +
        '</div>' +
        bodyHtml +
        '<button type="button" id="azRedeFloatPttBtn" title="PTT Rapido" style="position:absolute;right:12px;bottom:' + (ui.subView === 'conversas' ? '92px' : '16px') + ';z-index:30;padding:9px 12px;border-radius:999px;border:1.5px solid #0D0D0D;background:#C5A869;color:#0D0D0D;font:900 10px system-ui,sans-serif;letter-spacing:.5px;box-shadow:0 6px 18px rgba(0,0,0,0.75);display:inline-flex;align-items:center;gap:5px;cursor:pointer;user-select:none;">' +
          '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/></svg>' +
          '<span>PTT RÁPIDO</span></button>' +
        memberModalHtml +
      '</div>';

    bindRedeDomEvents(host);
    if (ui.subView === "mapa") mountEmbeddedMapLibre();
  }

  function bindRedeDomEvents(host) {
    const byId = function (id) { return document.getElementById(id); };
    host.querySelectorAll("input[type='text'], textarea").forEach(function (inp) {
      if (typeof global.azBindNativeAutocorrectInput === "function") global.azBindNativeAutocorrectInput(inp);
    });
    const topHdr = byId("azRedeTopHeader");
    if (topHdr) topHdr.onclick = function () { if (ui.barsCollapsed) { ui.barsCollapsed = false; renderView(); } };

    const scroller = byId("azRedeMessagesScroller");
    if (scroller) {
      scroller.scrollTop = scroller.scrollHeight;
      ui.lastScrollTop = scroller.scrollTop;
      scroller.addEventListener("scroll", function () {
        const cur = scroller.scrollTop;
        const delta = cur - ui.lastScrollTop;
        ui.lastScrollTop = cur;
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

    host.querySelectorAll("[data-rm-subview]").forEach(function (b) { b.onclick = function () { ui.subView = b.getAttribute("data-rm-subview") || "conversas"; ui.barsCollapsed = false; renderView(); }; });
    host.querySelectorAll("[data-rm-qfilter]").forEach(function (b) { b.onclick = function () { ui.quickFilter = b.getAttribute("data-rm-qfilter") || "todos"; renderView(); }; });
    host.querySelectorAll("[data-rm-conv]").forEach(function (b) { b.onclick = function () { ui.activeConvId = b.getAttribute("data-rm-conv") || "__GUARNICAO__"; markConversationMessagesRead(ui.activeConvId); renderView(); }; });
    host.querySelectorAll("[data-rm-topic]").forEach(function (b) { b.onclick = function () { ui.activeTopic = b.getAttribute("data-rm-topic") || "geral"; renderView(); }; });
    host.querySelectorAll("[data-rm-unpin]").forEach(function (b) { b.onclick = function () { togglePinMessageInConv(ui.activeConvId, b.getAttribute("data-rm-unpin")); }; });
    host.querySelectorAll("[data-rm-pinmsg]").forEach(function (b) { b.onclick = function () { togglePinMessageInConv(ui.activeConvId, b.getAttribute("data-rm-pinmsg")); }; });
    host.querySelectorAll("[data-rm-savemsg]").forEach(function (b) { b.onclick = function () { saveMessageToVault(b.getAttribute("data-rm-savemsg"), ui.activeConvId); }; });
    host.querySelectorAll("[data-rm-reply]").forEach(function (b) {
      b.onclick = function () {
        const mid = b.getAttribute("data-rm-reply");
        const conv = state.conversations[ui.activeConvId];
        const m = conv && (conv.messages || []).find(function (x) { return x.id === mid; });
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
        ui.subView = "mapa"; renderView();
        if (ui.embeddedMap && typeof ui.embeddedMap.flyTo === "function") ui.embeddedMap.flyTo({ center: [lng, lat], zoom: 16.5 });
        const Az = getAz(); if (Az && typeof Az.showToast === "function") Az.showToast("Mapa focado em " + lbl);
      };
    });
    host.querySelectorAll("[data-rm-member-card]").forEach(function (b) {
      b.onclick = function () {
        const p = String(b.getAttribute("data-rm-member-card") || "").split("|");
        const conv = state.conversations[ui.activeConvId];
        const refM = conv && (conv.messages || []).find(function (x) { return x.id === p[4]; });
        ui.memberCardTarget = { uid: p[0], qra: p[1], role: p[2], vtr: p[3], refMsg: refM ? { msgId: refM.id, qra: refM.qra, excerpt: String(refM.text || "").slice(0, 72) } : null };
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
        ui.memberCardTarget = null; ui.subView = "mapa"; renderView();
        const tac = getTac(); const m = tac && tac.teammates && tac.teammates[uid];
        if (m && Number.isFinite(m.lat) && ui.embeddedMap && typeof ui.embeddedMap.flyTo === "function") ui.embeddedMap.flyTo({ center: [m.lng, m.lat], zoom: 16.5 });
      };
    }

    const sendModeSel = byId("azRedeSendModeSel"); if (sendModeSel) sendModeSel.onchange = function () { ui.sendMode = sendModeSel.value; };
    const ttlSel = byId("azRedeTtlSel"); if (ttlSel) ttlSel.onchange = function () { ui.ttlMode = ttlSel.value; };
    const pollBtn = byId("azRedeQuickPollBtn"); if (pollBtn) pollBtn.onclick = function () { createQuickPoll((byId("azRedeComposerInput")?.value || "").trim() || "Situacao imediata no setor?"); };
    const pinBtn = byId("azRedeSendPinBtn"); if (pinBtn) pinBtn.onclick = function () { sendPinOrPontoFuturoMessage({ pinKind: "PONTO_FUTURO" }); };
    const sendBtn = byId("azRedeSendMsgBtn"), compInp = byId("azRedeComposerInput");
    if (sendBtn && compInp) {
      sendBtn.onclick = function () { const v = compInp.value.trim(); if (!v) return; compInp.value = ""; sendMessage({ text: v }); };
    }

    const saveProfBtn = byId("azRedeProfSaveBtn");
    if (saveProfBtn) {
      saveProfBtn.onclick = function () {
        saveUnifiedOperatorProfile({ indicativo: byId("azRedeProfQra")?.value, funcao: byId("azRedeProfRole")?.value, viaturaPrefixo: byId("azRedeProfVtr")?.value, status: byId("azRedeProfStatus")?.value });
        const Az = getAz(); if (Az && typeof Az.showToast === "function") Az.showToast("Perfil unico atualizado na Rede e no Mapa.");
      };
    }
    const photoBtn = byId("azRedeProfPhotoBtn"), photoInp = byId("azRedeProfPhotoInp");
    if (photoBtn && photoInp) {
      photoBtn.onclick = function () { photoInp.click(); };
      photoInp.onchange = function () {
        const f = photoInp.files && photoInp.files[0]; if (!f || typeof FileReader === "undefined") return;
        const rd = new FileReader(); rd.onload = function () { saveUnifiedOperatorProfile({ emblemaDataUrl: String(rd.result || "") }); }; rd.readAsDataURL(f);
      };
    }
    const genInvBtn = byId("azRedeGenInvBtn"); if (genInvBtn) genInvBtn.onclick = generateAdmInvite;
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
    host.querySelectorAll("[data-rm-kick]").forEach(function (b) { b.onclick = function () { const p = String(b.getAttribute("data-rm-kick") || "").split("|"); removeGarrisonMember(p[0], p[1]); }; });
    const muralBtn = byId("azRedeMuralPostBtn");
    if (muralBtn) {
      muralBtn.onclick = function () {
        const txt = (byId("azRedeMuralInp")?.value || "").trim(); if (!txt) return;
        const post = { id: makeId("mur"), uid: myProfile.uid, qra: myProfile.indicativo, text: txt, ts: Date.now() };
        state.mural.push(post); persistState(); broadcastRedeWirePacket({ kind: "rede_pkt", subKind: "mural_post", post: post }); renderView();
      };
    }
    const expMapBtn = byId("azRedeExpandMainMapBtn"); if (expMapBtn) expMapBtn.onclick = function () { if (typeof global.showView === "function") global.showView("gps"); };
    host.querySelectorAll("[data-rm-fly]").forEach(function (b) { b.onclick = function () { const p = String(b.getAttribute("data-rm-fly") || "").split("|"); if (ui.embeddedMap && typeof ui.embeddedMap.flyTo === "function") ui.embeddedMap.flyTo({ center: [Number(p[1]), Number(p[0])], zoom: 16.5 }); }; });
    const createPkgBtn = byId("azRedeCreatePkgBtn");
    if (createPkgBtn && global.AzDeslocamento && typeof global.AzDeslocamento.buildTerrainPackageForSector === "function") {
      createPkgBtn.onclick = function () { const nm = (byId("azRedePkgNameInp")?.value || "").trim(); global.AzDeslocamento.buildTerrainPackageForSector({ name: nm || undefined }).then(function () { renderView(); }); };
    }
    host.querySelectorAll("[data-rm-pkg-map]").forEach(function (b) {
      b.onclick = function () { const p = String(b.getAttribute("data-rm-pkg-map") || "").split("|"); ui.subView = "mapa"; renderView(); if (ui.embeddedMap && typeof ui.embeddedMap.flyTo === "function") ui.embeddedMap.flyTo({ center: [Number(p[1]), Number(p[0])], zoom: 15.5 }); };
    });
    host.querySelectorAll("[data-rm-pkg-send]").forEach(function (b) {
      b.onclick = function () {
        const pid = b.getAttribute("data-rm-pkg-send");
        const pkg = (global.AzDeslocamento && global.AzDeslocamento.listTerrainPackages() || []).find(function (x) { return x.id === pid; });
        if (pkg) { sendMessage({ convId: "__GUARNICAO__", topic: "posicoes", text: "Pacote de Terreno: " + pkg.name + " (" + pkg.tileCount + " quadrantes)", pinAttachment: { kind: "PIN", label: pkg.name, lat: pkg.centerLat, lng: pkg.centerLng } }); ui.subView = "conversas"; renderView(); }
      };
    });

    const pttBtn = byId("azRedeFloatPttBtn");
    if (pttBtn) {
      pttBtn.onpointerdown = function (ev) { if (ev.preventDefault) ev.preventDefault(); triggerQuickFloatingPtt(true); };
      pttBtn.onpointerup = function () { triggerQuickFloatingPtt(false); };
      pttBtn.onpointercancel = function () { triggerQuickFloatingPtt(false); };
      pttBtn.onpointerleave = function () { if (ui.pttRecording) triggerQuickFloatingPtt(false); };
    }
  }

  function openDirectChat(peerUid, peerQra, refMsg) {
    const dm = ensureDirectConversation(peerUid, peerQra);
    ui.activeConvId = dm.id;
    if (refMsg) ui.replyDraft = refMsg;
    ui.subView = "conversas";
    if (typeof global.showView === "function") global.showView("rede");
    else renderView();
    return dm;
  }

  global.AzRedeMensagens = {
    TOPICS: TOPICS,
    FUNCTION_ROLES: FUNCTION_ROLES,
    onShowView: function () { markConversationMessagesRead(ui.activeConvId); renderView(); },
    open: function (subView) { if (subView) ui.subView = subView; if (typeof global.showView === "function") global.showView("rede"); else renderView(); },
    openDirectChat: openDirectChat,
    openInvitePrompt: function (inv) { ui.activeInvite = inv; ui.subView = "mural"; if (typeof global.showView === "function") global.showView("rede"); else renderView(); },
    saveProfile: saveUnifiedOperatorProfile,
    getProfile: function () { return Object.assign({}, myProfile); },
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

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", renderView);
    else renderView();
  }
})(typeof window !== "undefined" ? window : globalThis);