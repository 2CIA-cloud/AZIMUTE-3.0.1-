/* AZIMUTE v3.0.2 — www/js/modules/drone-live-rx.js
 * Broadcast de Video Drone Sob Demanda na Sala (Opcao B Completa):
 * - Custo Zero: Sinalizacao isolada do PTT audio (drone_live_* / drone_rtc_*), AES-GCM via AzTac
 * - Publicador: Tela nativa Android MediaProjection (DJI Pilot 2), Web getDisplayMedia, Camera ou URL WHEP/HLS/Snapshot
 * - Espectador Opt-In: Aviso discreto "DRONE AO VIVO" (zero bytes antes do clique em Assistir) + PiP flutuante no mapa
 */
(function (global) {
  "use strict";

  const MAX_P2P_VIEWERS = 3;
  const MAX_P2P_BITRATE_BPS = 450000;
  const MAX_P2P_FPS = 15;
  const ANNOUNCE_INTERVAL_MS = 8000;
  function getIceServers() {
    if (global.AzTransport && typeof global.AzTransport.getIceServers === "function") {
      return global.AzTransport.getIceServers();
    }
    return [];
  }

  const state = {
    publishing: false,
    streamId: "",
    publishMode: "p2p", // "p2p" | "whep" | "hls" | "snapshot"
    sourceType: "screen", // "screen" | "camera" | "url"
    remoteUrl: "",
    label: "DRONE M3E",
    localStream: null,
    screenListenerHandle: null,
    screenStoppedHandle: null,
    screenCanvas: null,
    screenCtx: null,
    announceTimer: null,
    broadcasterPeers: new Map(), // viewerUid -> RTCPeerConnection
    availableMeta: null,
    dismissedStreamId: "",
    watching: false,
    watchMeta: null,
    viewerPc: null,
    lastToastedStreamId: ""
  };

  function getTac() {
    return global.AzTac || null;
  }

  function byId(id) {
    return typeof document !== "undefined" ? document.getElementById(id) : null;
  }

  function getMyIdentity() {
    const a = getTac();
    const t = a && a.tac ? a.tac : {};
    return {
      uid: t.myId || "local_op",
      qra: t.myQra || "OP",
      roomCode: t.roomCode || "",
      roomJoined: Boolean(t.roomJoined)
    };
  }

  function emitPacket(pkt) {
    const a = getTac();
    if (a && typeof a.broadcastPacket === "function") {
      return a.broadcastPacket(pkt);
    }
    return false;
  }

  function toast(msg, warn) {
    const a = getTac();
    if (a && typeof a.showToast === "function") {
      a.showToast(msg, 3400, Boolean(warn));
    }
  }

  function buildMetaPacket() {
    const me = getMyIdentity();
    return {
      kind: "drone_live_meta",
      streamId: state.streamId,
      broadcasterUid: me.uid,
      broadcasterQra: me.qra,
      mode: state.publishMode,
      sourceType: state.sourceType,
      url: state.publishMode === "p2p" ? "" : state.remoteUrl,
      label: state.label || "DRONE AO VIVO",
      p2pMaxViewers: MAX_P2P_VIEWERS,
      activeViewers: state.broadcasterPeers.size,
      active: true,
      ts: Date.now()
    };
  }

  function announceStream() {
    if (!state.publishing) return;
    if (typeof global.azSyncDroneCenterFabVisibility === "function") global.azSyncDroneCenterFabVisibility(true);
    emitPacket(buildMetaPacket());
    updatePubUi();
  }

  function applySenderCap(pc) {
    if (!pc || typeof pc.getSenders !== "function") return;
    pc.getSenders().forEach(function (sender) {
      if (!sender.track || sender.track.kind !== "video" || typeof sender.getParameters !== "function") return;
      try {
        const params = sender.getParameters() || {};
        if (!Array.isArray(params.encodings) || !params.encodings.length) {
          params.encodings = [{}];
        }
        params.encodings[0].maxBitrate = MAX_P2P_BITRATE_BPS;
        params.encodings[0].maxFramerate = MAX_P2P_FPS;
        sender.setParameters(params).catch(function () {});
      } catch (_) {}
    });
  }

  async function startNativeAndroidScreenStream() {
    const plugin = global.AzNexos && global.AzNexos.native ? global.AzNexos.native.getPlugin("AzimuteNative") : null;
    if (!plugin || typeof plugin.startScreenCapture !== "function") {
      return null;
    }
    const cv = document.createElement("canvas");
    cv.width = 480;
    cv.height = 854;
    const ctx = cv.getContext("2d");
    state.screenCanvas = cv;
    state.screenCtx = ctx;

    let drawing = false;
    if (typeof plugin.addListener === "function") {
      state.screenListenerHandle = await plugin.addListener("screenFrame", function (evt) {
        if (!state.publishing || !evt || !evt.dataUrl || drawing) return;
        drawing = true;
        const img = new Image();
        img.onload = function () {
          try {
            if (evt.width && evt.height && (cv.width !== evt.width || cv.height !== evt.height)) {
              cv.width = evt.width;
              cv.height = evt.height;
            }
            ctx.drawImage(img, 0, 0, cv.width, cv.height);
          } catch (_) {}
          drawing = false;
        };
        img.onerror = function () { drawing = false; };
        img.src = evt.dataUrl;
      });
      state.screenStoppedHandle = await plugin.addListener("screenStopped", function () {
        if (state.publishing && state.sourceType === "screen") stopBroadcast();
      });
    }

    await plugin.startScreenCapture({ maxWidth: 480, fps: 9, quality: 55 });
    if (typeof cv.captureStream !== "function") {
      throw new Error("Canvas captureStream indisponível nesta WebView.");
    }
    return cv.captureStream(10);
  }

  async function captureLocalVideoStream(sourceType) {
    if (sourceType === "screen") {
      const nativeStream = await startNativeAndroidScreenStream();
      if (nativeStream) return nativeStream;
      if (typeof navigator !== "undefined" && navigator.mediaDevices && typeof navigator.mediaDevices.getDisplayMedia === "function") {
        return await navigator.mediaDevices.getDisplayMedia({
          video: { width: { max: 854 }, height: { max: 480 }, frameRate: { max: MAX_P2P_FPS } },
          audio: false
        });
      }
      throw new Error("Captura de tela não suportada neste dispositivo. Use URL WHEP/HLS ou Câmera.");
    }

    if (typeof navigator !== "undefined" && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === "function") {
      return await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "environment",
          width: { ideal: 640, max: 854 },
          height: { ideal: 480, max: 480 },
          frameRate: { ideal: MAX_P2P_FPS, max: MAX_P2P_FPS }
        },
        audio: false
      });
    }
    throw new Error("Câmera indisponível neste navegador.");
  }

  async function startBroadcast(opts) {
    const cfg = opts || {};
    const me = getMyIdentity();
    if (!me.roomCode) {
      toast("Conecte-se a uma sala tática antes de publicar.", true);
      return false;
    }

    await stopBroadcast(true);

    const sourceType = cfg.sourceType || "screen";
    const label = String(cfg.label || "DRONE M3E").trim().slice(0, 32) || "DRONE M3E";

    if (sourceType === "url") {
      const cleanUrl = String(cfg.url || "").trim();
      if (!/^https?:\/\//i.test(cleanUrl)) {
        toast("Informe uma URL válida (WHEP / HLS .m3u8 / Snapshot).", true);
        return false;
      }
      state.publishing = true;
      state.streamId = "dlv_" + Date.now().toString(36);
      state.sourceType = "url";
      state.publishMode = ["whep", "hls", "snapshot"].includes(cfg.streamMode) ? cfg.streamMode : "whep";
      state.remoteUrl = cleanUrl;
      state.label = label;
    } else {
      try {
        state.publishing = true;
        state.sourceType = sourceType;
        state.publishMode = "p2p";
        state.remoteUrl = "";
        state.label = label;
        state.streamId = "dlv_" + Date.now().toString(36);
        const stream = await captureLocalVideoStream(sourceType);
        state.localStream = stream;
        const vTrack = stream.getVideoTracks()[0];
        if (vTrack) {
          vTrack.onended = function () {
            if (state.publishing) stopBroadcast(false);
          };
        }
      } catch (err) {
        state.publishing = false;
        await cleanupNativeScreenListeners();
        toast(err && err.message ? err.message : "Falha ao iniciar captura.", true);
        updatePubUi();
        return false;
      }
    }

    announceStream();
    clearInterval(state.announceTimer);
    state.announceTimer = setInterval(announceStream, ANNOUNCE_INTERVAL_MS);
    updatePubUi();
    toast("DRONE AO VIVO publicado para a sala (" + state.publishMode.toUpperCase() + ").");
    return true;
  }

  async function cleanupNativeScreenListeners() {
    if (state.screenListenerHandle && typeof state.screenListenerHandle.remove === "function") {
      try { await state.screenListenerHandle.remove(); } catch (_) {}
    }
    if (state.screenStoppedHandle && typeof state.screenStoppedHandle.remove === "function") {
      try { await state.screenStoppedHandle.remove(); } catch (_) {}
    }
    state.screenListenerHandle = null;
    state.screenStoppedHandle = null;
    state.screenCanvas = null;
    state.screenCtx = null;
    const plugin = global.AzNexos && global.AzNexos.native ? global.AzNexos.native.getPlugin("AzimuteNative") : null;
    if (plugin && typeof plugin.stopScreenCapture === "function") {
      try { await plugin.stopScreenCapture(); } catch (_) {}
    }
  }

  async function stopBroadcast(silent) {
    const wasPublishing = state.publishing;
    const prevId = state.streamId;
    state.publishing = false;
    state.streamId = "";
    clearInterval(state.announceTimer);
    state.announceTimer = null;

    state.broadcasterPeers.forEach(function (pc) {
      try { pc.close(); } catch (_) {}
    });
    state.broadcasterPeers.clear();

    if (state.localStream) {
      state.localStream.getTracks().forEach(function (t) { try { t.stop(); } catch (_) {} });
      state.localStream = null;
    }
    await cleanupNativeScreenListeners();

    if (wasPublishing) {
      emitPacket({ kind: "drone_live_stop", streamId: prevId, broadcasterUid: getMyIdentity().uid });
      if (!silent) toast("Transmissão de vídeo encerrada.");
    }
    updatePubUi();
  }

  /* -------------------- Sinalização WebRTC P2P Isolada -------------------- */
  async function handleBroadcasterWatchRequest(pkt) {
    if (!state.publishing || state.publishMode !== "p2p" || !state.localStream) return;
    if (pkt.streamId && pkt.streamId !== state.streamId) return;
    const viewerUid = pkt.viewerUid || pkt.uid;
    if (!viewerUid || viewerUid === getMyIdentity().uid) return;

    if (!state.broadcasterPeers.has(viewerUid) && state.broadcasterPeers.size >= MAX_P2P_VIEWERS) {
      emitPacket({
        kind: "drone_live_full",
        targetUid: viewerUid,
        streamId: state.streamId,
        maxViewers: MAX_P2P_VIEWERS
      });
      return;
    }

    if (state.broadcasterPeers.has(viewerUid)) {
      try { state.broadcasterPeers.get(viewerUid).close(); } catch (_) {}
      state.broadcasterPeers.delete(viewerUid);
    }

    if (typeof RTCPeerConnection === "undefined") return;
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    state.broadcasterPeers.set(viewerUid, pc);

    state.localStream.getTracks().forEach(function (track) {
      pc.addTrack(track, state.localStream);
    });
    applySenderCap(pc);

    pc.onicecandidate = function (ev) {
      if (ev.candidate) {
        emitPacket({ kind: "drone_rtc_ice", targetUid: viewerUid, streamId: state.streamId, candidate: ev.candidate });
      }
    };
    pc.oniceconnectionstatechange = function () {
      if (pc.iceConnectionState === "failed" || pc.iceConnectionState === "closed" || pc.iceConnectionState === "disconnected") {
        if (state.broadcasterPeers.get(viewerUid) === pc) {
          try { pc.close(); } catch (_) {}
          state.broadcasterPeers.delete(viewerUid);
          updatePubUi();
        }
      }
    };

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      emitPacket({
        kind: "drone_rtc_offer",
        targetUid: viewerUid,
        streamId: state.streamId,
        sdp: offer
      });
      updatePubUi();
    } catch (_) {}
  }

  function setPipStatus(label, colorHex) {
    const el = byId("azDronePipStatusBadge");
    if (el) {
      el.textContent = label;
      if (colorHex) el.style.color = colorHex;
    }
  }

  async function watchStream(metaArg) {
    const meta = metaArg || state.availableMeta;
    if (!meta || !meta.active) return false;

    stopWatching(true);
    state.watching = true;
    state.watchMeta = meta;
    renderOptInBanner();
    showPipWindow(meta);

    const videoEl = byId("azDronePipVideo");
    const imgEl = byId("azDronePipImg");
    const statusEl = byId("azDronePipStatusBadge");

    if (meta.mode === "whep" || meta.mode === "hls" || meta.mode === "snapshot") {
      if (global.AzDjiM3e && typeof global.AzDjiM3e.connectStream === "function") {
        return global.AzDjiM3e.connectStream(meta.url, meta.mode, {
          videoEl: videoEl,
          imgEl: imgEl,
          statusEl: statusEl
        });
      }
      return false;
    }

    if (typeof RTCPeerConnection === "undefined") {
      setPipStatus("WEBRTC INDISPONÍVEL", "#F87171");
      return false;
    }

    setPipStatus("NEGOCIANDO P2P...", "#FBBF24");
    const pc = new RTCPeerConnection({ iceServers: getIceServers() });
    state.viewerPc = pc;
    pc.addTransceiver("video", { direction: "recvonly" });

    pc.onicecandidate = function (ev) {
      if (ev.candidate) {
        emitPacket({ kind: "drone_rtc_ice", targetUid: meta.broadcasterUid, streamId: meta.streamId, candidate: ev.candidate });
      }
    };
    pc.ontrack = function (ev) {
      if (videoEl && ev.streams && ev.streams[0]) {
        if (imgEl) imgEl.style.display = "none";
        videoEl.style.display = "block";
        videoEl.srcObject = ev.streams[0];
        videoEl.play().catch(function () {});
        setPipStatus("P2P AO VIVO", "#4ADE80");
      }
    };
    pc.oniceconnectionstatechange = function () {
      if (pc.iceConnectionState === "failed" || pc.iceConnectionState === "disconnected") {
        setPipStatus("FALHA NAT / SINAL", "#F87171");
      }
    };

    const me = getMyIdentity();
    emitPacket({
      kind: "drone_rtc_watch",
      targetUid: meta.broadcasterUid,
      streamId: meta.streamId,
      viewerUid: me.uid,
      viewerQra: me.qra
    });
    return true;
  }

  function stopWatching(silent) {
    state.watching = false;
    state.watchMeta = null;
    if (state.viewerPc) {
      try { state.viewerPc.close(); } catch (_) {}
      state.viewerPc = null;
    }
    const videoEl = byId("azDronePipVideo");
    const imgEl = byId("azDronePipImg");
    const statusEl = byId("azDronePipStatusBadge");
    if (typeof document !== "undefined" && global.AzDjiM3e && typeof global.AzDjiM3e.stopStream === "function") {
      global.AzDjiM3e.stopStream({ videoEl: videoEl, imgEl: imgEl, statusEl: statusEl });
    }
    if (videoEl) {
      try { videoEl.pause(); } catch (_) {}
      videoEl.srcObject = null;
      videoEl.removeAttribute("src");
      videoEl.style.display = "none";
    }
    if (imgEl) {
      imgEl.removeAttribute("src");
      imgEl.style.display = "none";
    }
    const pip = byId("azDroneLivePip");
    if (pip) {
      if (typeof document !== "undefined" && document.fullscreenElement === pip && typeof document.exitFullscreen === "function") {
        document.exitFullscreen().catch(function () {});
      }
      pip.classList.remove("is-open", "is-fullscreen");
    }
    renderOptInBanner();
    if (!silent) setPipStatus("ENCERRADO", "#B0ACA1");
  }

  async function handlePacket(pkt) {
    if (!pkt || typeof pkt !== "object" || !pkt.kind) return false;
    const me = getMyIdentity();
    if (pkt.uid && pkt.uid === me.uid) return false;

    if (pkt.kind === "drone_live_meta") {
      if (pkt.broadcasterUid === me.uid) return true;
      state.availableMeta = pkt;
      if (state.lastToastedStreamId !== pkt.streamId) {
        state.lastToastedStreamId = pkt.streamId;
        toast("DRONE AO VIVO: " + (pkt.broadcasterQra || "OP") + " (" + String(pkt.mode || "p2p").toUpperCase() + ")");
      }
      renderOptInBanner();
      return true;
    }

    if (pkt.kind === "drone_live_stop") {
      if (state.availableMeta && (!pkt.streamId || state.availableMeta.streamId === pkt.streamId)) {
        state.availableMeta = null;
        if (state.watching) {
          stopWatching(true);
          toast("Transmissão de drone encerrada pelo operador.");
        } else {
          renderOptInBanner();
        }
      }
      return true;
    }

    if (pkt.kind === "drone_live_full" && pkt.targetUid === me.uid) {
      setPipStatus("LIMITE " + (pkt.maxViewers || MAX_P2P_VIEWERS) + " P2P", "#F87171");
      toast("Limite P2P (" + (pkt.maxViewers || MAX_P2P_VIEWERS) + ") atingido. Peça URL WHEP/HLS.", true);
      return true;
    }

    if (pkt.kind === "drone_rtc_watch" && pkt.targetUid === me.uid) {
      await handleBroadcasterWatchRequest(pkt);
      return true;
    }

    if (pkt.kind === "drone_rtc_offer" && pkt.targetUid === me.uid && pkt.sdp && state.viewerPc) {
      try {
        await state.viewerPc.setRemoteDescription(new RTCSessionDescription(pkt.sdp));
        const ans = await state.viewerPc.createAnswer();
        await state.viewerPc.setLocalDescription(ans);
        emitPacket({ kind: "drone_rtc_answer", targetUid: pkt.uid, streamId: pkt.streamId, sdp: ans });
      } catch (_) {}
      return true;
    }

    if (pkt.kind === "drone_rtc_answer" && pkt.targetUid === me.uid && pkt.sdp) {
      const pc = state.broadcasterPeers.get(pkt.uid);
      if (pc) {
        try { await pc.setRemoteDescription(new RTCSessionDescription(pkt.sdp)); } catch (_) {}
      }
      return true;
    }

    if (pkt.kind === "drone_rtc_ice" && pkt.targetUid === me.uid && pkt.candidate) {
      const targetPc = (state.watchMeta && state.watchMeta.broadcasterUid === pkt.uid && state.viewerPc)
        ? state.viewerPc
        : state.broadcasterPeers.get(pkt.uid);
      if (targetPc) {
        try { await targetPc.addIceCandidate(new RTCIceCandidate(pkt.candidate)); } catch (_) {}
      }
      return true;
    }

    return false;
  }

  /* -------------------- Captura de Snapshot Georreferenciado no Mapa -------------------- */
  function captureGeoSnapshot() {
    const videoEl = byId("azDronePipVideo");
    const imgEl = byId("azDronePipImg");
    const a = getTac();
    const tac = a && a.tac ? a.tac : {};

    let capturedFrame = null;
    if (typeof document !== "undefined" && global.AzDjiM3e && typeof global.AzDjiM3e.captureStreamFrame === "function") {
      capturedFrame = global.AzDjiM3e.captureStreamFrame({ videoEl: videoEl, imgEl: imgEl });
    }

    const droneTel = global.AzNexosBridge && global.AzNexosBridge.drone ? global.AzNexosBridge.drone.getLastTelemetry() : null;
    const matePos = state.watchMeta && tac.teammates ? tac.teammates[state.watchMeta.broadcasterUid] : null;
    const mapCenter = a && typeof a.getActiveMap === "function" && a.getActiveMap() ? a.getActiveMap().getCenter() : null;

    let lat = null, lng = null, srcLabel = "SNAPSHOT DRONE";
    if (droneTel && droneTel.lrfTarget && Number.isFinite(droneTel.lrfTarget.lat)) {
      lat = droneTel.lrfTarget.lat;
      lng = droneTel.lrfTarget.lng;
      srcLabel = "CAP LRF DRONE";
    } else if (droneTel && Number.isFinite(droneTel.lat)) {
      lat = droneTel.lat;
      lng = droneTel.lng;
      srcLabel = "CAP DRONE GPS";
    } else if (matePos && Number.isFinite(matePos.lat)) {
      lat = matePos.lat;
      lng = matePos.lng;
      srcLabel = "CAP " + (matePos.qra || "PILOTO");
    } else if (tac.myPos && Number.isFinite(tac.myPos.lat)) {
      lat = tac.myPos.lat;
      lng = tac.myPos.lng;
    } else if (mapCenter) {
      lat = mapCenter.lat;
      lng = mapCenter.lng;
    }

    if (a && typeof a.upsertTacticalPin === "function" && Number.isFinite(lat) && Number.isFinite(lng)) {
      const hhmm = new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
      a.upsertTacticalPin({
        id: "drone_snap_" + Date.now().toString(36),
        type: "photo_pin",
        label: srcLabel + " " + hhmm,
        rawTitle: srcLabel + " " + hhmm,
        colorHex: "#38BDF8",
        iconId: "camera",
        photoUrl: capturedFrame && capturedFrame.dataUrl ? capturedFrame.dataUrl : "",
        lat: lat,
        lng: lng
      }, false);
      toast("Snapshot georreferenciado plotado no mapa (" + lat.toFixed(5) + ", " + lng.toFixed(5) + ")");
    }
    return { ok: Number.isFinite(lat), lat: lat, lng: lng, frame: capturedFrame };
  }

  /* -------------------- UI: Banner Opt-In + PiP Arrastavel + Dialog Publicador -------------------- */
  function renderOptInBanner() {
    const banner = byId("azDroneLiveOptInBanner");
    if (!banner) return;
    const meta = state.availableMeta;
    const shouldShow = Boolean(meta && meta.active && !state.watching && state.dismissedStreamId !== meta.streamId);
    banner.style.display = shouldShow ? "flex" : "none";
    if (!shouldShow) return;

    const lbl = byId("azDroneLiveOptInText");
    if (lbl) {
      const mTag = String(meta.mode || "p2p").toUpperCase();
      lbl.textContent = "DRONE AO VIVO • " + (meta.broadcasterQra || "OP") + " [" + mTag + "]";
    }
  }

  function showPipWindow(meta) {
    const pip = byId("azDroneLivePip");
    if (!pip) return;
    const titleEl = byId("azDronePipTitle");
    if (titleEl) {
      titleEl.textContent = "DRONE • " + ((meta && meta.broadcasterQra) || "AO VIVO");
    }
    pip.classList.add("is-open");
  }

  function updatePubUi() {
    const startBtn = byId("azDronePubStartBtn");
    const stopBtn = byId("azDronePubStopBtn");
    const statusEl = byId("azDronePubStatusText");
    if (startBtn) startBtn.disabled = state.publishing;
    if (stopBtn) stopBtn.disabled = !state.publishing;
    if (statusEl) {
      statusEl.textContent = state.publishing
        ? ("TRANSMITINDO [" + state.publishMode.toUpperCase() + "] • " + state.broadcasterPeers.size + "/" + MAX_P2P_VIEWERS + " P2P")
        : "INATIVO • ZERO CONSUMO";
      statusEl.classList.toggle("is-live", state.publishing);
    }
  }

  function bindDragAndResize(pip) {
    const head = document.getElementById("azDronePipHead");
    const resizeHandle = document.getElementById("azDronePipResize");

    if (head && !head._azBound) {
      head._azBound = true;
      let dragging = false, startX = 0, startY = 0, startL = 0, startT = 0;
      head.addEventListener("pointerdown", function (ev) {
        if (ev.target && ev.target.closest("button")) return;
        dragging = true;
        const rect = pip.getBoundingClientRect();
        pip.style.left = rect.left + "px";
        pip.style.top = rect.top + "px";
        pip.style.right = "auto";
        pip.style.bottom = "auto";
        startX = ev.clientX; startY = ev.clientY;
        startL = rect.left; startT = rect.top;
        try { head.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      head.addEventListener("pointermove", function (ev) {
        if (!dragging) return;
        const maxL = Math.max(8, global.innerWidth - pip.offsetWidth - 8);
        const maxT = Math.max(8, global.innerHeight - pip.offsetHeight - 8);
        pip.style.left = Math.max(8, Math.min(maxL, startL + (ev.clientX - startX))) + "px";
        pip.style.top = Math.max(8, Math.min(maxT, startT + (ev.clientY - startY))) + "px";
      });
      const endDrag = function () { dragging = false; };
      head.addEventListener("pointerup", endDrag);
      head.addEventListener("pointercancel", endDrag);
    }

    if (resizeHandle && !resizeHandle._azBound) {
      resizeHandle._azBound = true;
      let resizing = false, rx0 = 0, ry0 = 0, rw0 = 0, rh0 = 0;
      resizeHandle.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        resizing = true;
        rx0 = ev.clientX; ry0 = ev.clientY;
        rw0 = pip.offsetWidth; rh0 = pip.offsetHeight;
        try { resizeHandle.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      resizeHandle.addEventListener("pointermove", function (ev) {
        if (!resizing) return;
        const maxW = Math.min(680, global.innerWidth - 20);
        const maxH = Math.min(480, global.innerHeight - 20);
        pip.style.width = Math.max(230, Math.min(maxW, rw0 + (ev.clientX - rx0))) + "px";
        pip.style.height = Math.max(170, Math.min(maxH, rh0 + (ev.clientY - ry0))) + "px";
      });
      const endRes = function () { resizing = false; };
      resizeHandle.addEventListener("pointerup", endRes);
      resizeHandle.addEventListener("pointercancel", endRes);
    }
  }

  function openBroadcastDialog() {
    const dlg = document.getElementById("azDroneBroadcastDialog");
    if (!dlg) return;
    updatePubUi();
    if (typeof dlg.showModal === "function") {
      if (!dlg.open) dlg.showModal();
    } else {
      dlg.setAttribute("open", "open");
    }
  }

  function bindUi() {
    const pip = document.getElementById("azDroneLivePip");
    if (pip) bindDragAndResize(pip);

    const watchBtn = document.getElementById("azDroneLiveWatchBtn");
    if (watchBtn && !watchBtn._azBound) {
      watchBtn._azBound = true;
      watchBtn.addEventListener("click", function () { watchStream(state.availableMeta); });
    }

    const dismissBtn = document.getElementById("azDroneLiveDismissBtn");
    if (dismissBtn && !dismissBtn._azBound) {
      dismissBtn._azBound = true;
      dismissBtn.addEventListener("click", function () {
        if (state.availableMeta) state.dismissedStreamId = state.availableMeta.streamId;
        renderOptInBanner();
      });
    }

    const closePipBtn = document.getElementById("azDronePipCloseBtn");
    if (closePipBtn && !closePipBtn._azBound) {
      closePipBtn._azBound = true;
      closePipBtn.addEventListener("click", function () { stopWatching(false); });
    }

    const snapBtn = document.getElementById("azDronePipSnapBtn");
    if (snapBtn && !snapBtn._azBound) {
      snapBtn._azBound = true;
      snapBtn.addEventListener("click", captureGeoSnapshot);
    }

    const fsBtn = document.getElementById("azDronePipFullscreenBtn");
    if (fsBtn && pip && !fsBtn._azBound) {
      fsBtn._azBound = true;
      fsBtn.addEventListener("click", function () {
        if (document.fullscreenElement === pip && typeof document.exitFullscreen === "function") {
          document.exitFullscreen().catch(function () {});
        } else if (typeof pip.requestFullscreen === "function") {
          pip.requestFullscreen().catch(function () { pip.classList.toggle("is-fullscreen"); });
        } else {
          pip.classList.toggle("is-fullscreen");
        }
      });
    }

    const pubCloseBtn = document.getElementById("azDronePubCloseBtn");
    const pubDlg = document.getElementById("azDroneBroadcastDialog");
    if (pubCloseBtn && pubDlg && !pubCloseBtn._azBound) {
      pubCloseBtn._azBound = true;
      pubCloseBtn.addEventListener("click", function () {
        if (typeof pubDlg.close === "function") pubDlg.close();
        else pubDlg.removeAttribute("open");
      });
    }

    const sourceSel = document.getElementById("azDronePubSourceSelect");
    const urlBox = document.getElementById("azDronePubUrlWrap");
    if (sourceSel && urlBox && !sourceSel._azBound) {
      sourceSel._azBound = true;
      sourceSel.addEventListener("change", function () {
        urlBox.style.display = sourceSel.value === "url" ? "flex" : "none";
      });
    }

    const startBtn = document.getElementById("azDronePubStartBtn");
    if (startBtn && !startBtn._azBound) {
      startBtn._azBound = true;
      startBtn.addEventListener("click", async function () {
        const srcVal = document.getElementById("azDronePubSourceSelect")?.value || "screen";
        const protoVal = document.getElementById("azDronePubUrlProtoSelect")?.value || "whep";
        const urlVal = document.getElementById("azDronePubUrlInput")?.value || "";
        const lblVal = document.getElementById("azDronePubLabelInput")?.value || "DRONE M3E";
        const ok = await startBroadcast({ sourceType: srcVal, streamMode: protoVal, url: urlVal, label: lblVal });
        if (ok && pubDlg && typeof pubDlg.close === "function") pubDlg.close();
      });
    }

    const stopBtn = document.getElementById("azDronePubStopBtn");
    if (stopBtn && !stopBtn._azBound) {
      stopBtn._azBound = true;
      stopBtn.addEventListener("click", function () { stopBroadcast(false); });
    }
  }

  global.AzDroneLiveRx = {
    version: "3.0.2",
    MAX_P2P_VIEWERS: MAX_P2P_VIEWERS,
    MAX_P2P_BITRATE_BPS: MAX_P2P_BITRATE_BPS,
    startBroadcast: startBroadcast,
    stopBroadcast: stopBroadcast,
    watchStream: watchStream,
    stopWatching: stopWatching,
    captureGeoSnapshot: captureGeoSnapshot,
    handlePacket: handlePacket,
    openBroadcastDialog: openBroadcastDialog,
    getState: function () {
      return {
        publishing: state.publishing,
        streamId: state.streamId,
        publishMode: state.publishMode,
        sourceType: state.sourceType,
        p2pViewersCount: state.broadcasterPeers.size,
        watching: state.watching,
        hasAvailableMeta: Boolean(state.availableMeta)
      };
    }
  };

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bindUi);
    else bindUi();
  }
})(window);
