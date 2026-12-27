(function (global) {
  "use strict";

  var lastMicPermanentDenialAt = 0;

  function getIceServers(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (window.AzTransport && typeof window.AzTransport.getIceServers === "function") {
      return window.AzTransport.getIceServers(ctx);
    }
    return [];
  }

  function speakReceivedTacticalText(ctx, text) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.hasHeadphones === "function" && false) {
      return;
    }
    if (typeof window.azSpeakTacticalText === "function") window.azSpeakTacticalText(text);
  }

  function unlockAudioOutput(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (!tac.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) tac.audioCtx = new AudioCtx();
    }
    if (tac.audioCtx && tac.audioCtx.state === "suspended") {
      tac.audioCtx.resume().catch(function () {});
    }
    if (!tac.rxAudioEl) {
      tac.rxAudioEl = new Audio();
      tac.rxAudioEl.preload = "auto";
    }
  }

  function playTone(ctx, f1, f2, dur, vol, isManual) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    return false;
  }

  function syncRadioPriorityState(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const now = Date.now();
    const active = Boolean(
      tac.isRecordingPtt ||
      tac.rxPlaying ||
      (tac._pcmRxUntilMs && now < tac._pcmRxUntilMs) ||
      (tac.rtcRemoteTxUntilMs && now < tac.rtcRemoteTxUntilMs)
    );
    if (window.AzVoiceJarvis && typeof window.AzVoiceJarvis.setRadioActive === "function") {
      window.AzVoiceJarvis.setRadioActive(active);
    }
    if (window.AzVoiceTactical && typeof window.AzVoiceTactical.syncRadioMuteState === "function") {
      window.AzVoiceTactical.syncRadioMuteState(active);
    }
  }

  function setSpeakerBanner(ctx, qra, show) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const b = document.getElementById("azActiveSpeakerBanner");
    const t = document.getElementById("azActiveSpeakerText");
    if (!b || !t) return;
    if (show && qra) { t.textContent = `${qra} TRANSMITINDO`; b.classList.add("is-on"); }
    else b.classList.remove("is-on");
  }

  function updateEngineHint(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const hint = document.getElementById("azPttEngineHint");
    if (!hint) return;
    if (tac.pttEngine === "pcm_binary") {
      hint.textContent = "Modo 2 ativo: AudioWorklet 16kHz + VAD cifrado AES-GCM fora da UI.";
    } else if (tac.pttEngine === "webrtc_p2p") {
      hint.textContent = "Modo 3 ativo: WebRTC P2P Opus com fallback automático Opus AES-GCM.";
    } else {
      hint.textContent = "Modo 1 ativo: blocos curtos Opus WebM cifrados em AES-GCM.";
    }
  }

  function syncPttUi(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const fb = document.getElementById("azFloatingMapPttBtn");
    const db = document.getElementById("azPttHoldBtn");
    const wb = document.getElementById("azWaPttBtn");
    const txActive = Boolean(tac.isRecordingPtt || tac._pttStarting);
    if (fb) { fb.classList.toggle("is-tx", txActive); fb.textContent = txActive ? "TX ATIVO" : "PTT"; }
    if (db) { db.classList.toggle("is-tx", txActive); db.textContent = txActive ? "NO AR • CLIQUE P/ ENCERRAR" : "TRANSMITIR PTT (OU FONE P2)"; }
    if (wb) { wb.classList.toggle("is-tx", txActive); wb.textContent = txActive ? "TX ATIVO" : "PTT"; }
    try {
      if (typeof navigator !== "undefined" && navigator.mediaSession && tac.roomCode) {
        navigator.mediaSession.playbackState = txActive ? "playing" : "paused";
      }
    } catch (_) {}
    syncRadioPriorityState(ctx);
  }

  function dataUrlToBlob(ctx, dataUrl) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const parts = dataUrl.split(",");
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : "audio/webm";
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  }

  function notifyIncomingPttThrottled(ctx, qra, subroomId) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (!window.AzNotificationHub || typeof window.AzNotificationHub.notifyIncomingRoomEvent !== "function") return;
    if (typeof document === "undefined" || !document.hidden) return;
    const now = Date.now();
    if (tac._lastPttNotifAt && now - tac._lastPttNotifAt < 5000) return;
    tac._lastPttNotifAt = now;
    window.AzNotificationHub.notifyIncomingRoomEvent({
      kind: "ptt",
      qra: qra || "OPERADOR",
      room: tac.roomCode || "SALA",
      subroomId: subroomId || "geral",
      text: "Transmissao de Voz PTT"
    });
  }

  function hasHeadphonesForAutoGroupAudio(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (window.AzAudioRouteGuard && typeof window.AzAudioRouteGuard.hasHeadphones === "function") {
      return true;
    }
    return true;
  }

  function enqueueWebmChunk(ctx, dataUrl, qra, uid, subroomId, scope) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (tac.audioMuted || !dataUrl) return;
    if (uid && tac.audioBlockedUids && tac.audioBlockedUids.has(uid)) return;
    const mate = uid && tac.teammates ? tac.teammates[uid] : null;
    if (!isIncomingCommsAllowed(subroomId || (mate && mate.subroomId), scope, mate && mate.emergency)) return;
    notifyIncomingPttThrottled(ctx, qra || (mate && mate.qra), subroomId);
    if (!hasHeadphonesForAutoGroupAudio(ctx)) {
      setSpeakerBanner(ctx, (qra || "OPERADOR") + " (SIGILO SEM FONE)", true);
      clearTimeout(tac._pcmBannerTimer);
      tac._pcmBannerTimer = setTimeout(function () { setSpeakerBanner(ctx, "", false); }, 1600);
      return;
    }
    tac.rxAudioQueue.push({ dataUrl: dataUrl, qra: qra });
    drainWebmQueue(ctx);
  }

  async function drainWebmQueue(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (tac.rxPlaying || tac.rxAudioQueue.length === 0) return;
    tac.rxPlaying = true;
    syncRadioPriorityState(ctx);
    const item = tac.rxAudioQueue.shift();
    setSpeakerBanner(ctx, item.qra, true);
    let objUrl = null;
    try {
      unlockAudioOutput(ctx);
      const blob = dataUrlToBlob(ctx, item.dataUrl);
      objUrl = URL.createObjectURL(blob);
      const player = tac.rxAudioEl || new Audio();
      player.src = objUrl;
      player.volume = 1.0;
      await new Promise(function (resolve) {
        const done = function () { player.onended = null; player.onerror = null; resolve(); };
        player.onended = done;
        player.onerror = done;
        const p = player.play();
        if (p && typeof p.catch === "function") p.catch(done);
      });
    } catch (_) {}
    if (objUrl) try { URL.revokeObjectURL(objUrl); } catch (_) {}
    tac.rxPlaying = false;
    if (tac.rxAudioQueue.length > 0) drainWebmQueue(ctx);
    else {
      setSpeakerBanner(ctx, "", false);
      syncRadioPriorityState(ctx);
    }
  }

  function recordSingleWebmSegment(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (!tac.isRecordingPtt || !tac.pttStream) return;
    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : (MediaRecorder.isTypeSupported("audio/mp4") ? "audio/mp4" : "");
    const rec = mime ? new MediaRecorder(tac.pttStream, { mimeType: mime, audioBitsPerSecond: 16000 }) : new MediaRecorder(tac.pttStream);
    const chunks = [];
    tac.activeSegmentRec = rec;

    rec.ondataavailable = function (e) { if (e.data && e.data.size > 0) chunks.push(e.data); };
    rec.onstop = function () {
      if (tac.isRecordingPtt) recordSingleWebmSegment(ctx);
      const blob = new Blob(chunks, { type: rec.mimeType || mime || "audio/webm" });
      if (blob.size > 160) {
        const reader = new FileReader();
        reader.onloadend = function () {
          const dataUrl = String(reader.result || "");
          if (dataUrl) broadcastPacket({
            kind: "ptt_chunk",
            audio: dataUrl,
            subroomId: tac.mySubroomId || "geral",
            scope: tac.commsScope || "all"
          });
        };
        reader.readAsDataURL(blob);
      }
    };
    rec.start();
    clearTimeout(tac.pttSegmentTimer);
    tac.pttSegmentTimer = setTimeout(function () {
      if (rec.state !== "inactive") { try { rec.stop(); } catch (_) {} }
    }, 480);
  }

  function downsampleTo16kInt16(ctx, float32Buf, inSampleRate) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const outRate = 16000;
    const ratio = inSampleRate / outRate;
    const newLen = Math.round(float32Buf.length / ratio);
    const result = new Int16Array(newLen);
    let offsetResult = 0, offsetBuffer = 0;
    while (offsetResult < result.length) {
      const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
      let accum = 0, count = 0;
      for (let i = offsetBuffer; i < nextOffsetBuffer && i < float32Buf.length; i++) {
        accum += float32Buf[i];
        count++;
      }
      const s = Math.max(-1, Math.min(1, count > 0 ? accum / count : 0));
      result[offsetResult] = s < 0 ? s * 0x8000 : s * 0x7FFF;
      offsetResult++;
      offsetBuffer = nextOffsetBuffer;
    }
    return new Uint8Array(result.buffer);
  }

  function pushRamPttReplay(ctx, qra, pcmBytes) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (!tac.rxRamReplay) tac.rxRamReplay = [];
    tac.rxRamReplay.push({ ts: Date.now(), qra: qra || "OPERADOR", pcm: pcmBytes });
    if (tac.rxRamReplay.length > 250) tac.rxRamReplay.shift();
  }

  function broadcastBinaryPcmFrame(ctx, pcmBytes) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (!tac.roomCode || !pcmBytes || !pcmBytes.length) return;
    const header = new Uint8Array(48);
    const enc = new TextEncoder();
    header.set(enc.encode(tac.myId.slice(0, 16)), 0);
    header.set(enc.encode((tac.myQra || "OPERADOR").slice(0, 16)), 16);
    header[32] = 0x41; // 'A'
    header[33] = 0x5A; // 'Z'
    header[34] = tac.commsScope === "subroom" ? 1 : 0;
    header.set(enc.encode(String(tac.mySubroomId || "geral").slice(0, 12)), 35);
    const plainFrame = new Uint8Array(48 + pcmBytes.length);
    plainFrame.set(header, 0);
    plainFrame.set(pcmBytes, 48);

    const sendWire = function (wireFrame) {
      if (!tac.roomCode) return;
      if (tac.bc) {
        tac.bc.postMessage({ room: tac.roomCode.toUpperCase(), pcmFrame: wireFrame });
      }
      if (tac.ws && tac.ws.readyState === 1) {
        const pcmTopic = getTopicPrefix() + "/pcm/" + roomTopicHash(tac.roomCode);
        tac.ws.send(buildMqttPublishFrame(pcmTopic, wireFrame));
      }
    };

    if (window.AzCrypto && typeof window.AzCrypto.encryptBytes === "function") {
      window.AzCrypto.encryptBytes(plainFrame, getRoomSecretKey()).then(sendWire).catch(function () {});
    }
  }

  async function playBinaryPcmFrame(ctx, rawBytes) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (tac.audioMuted || !rawBytes || rawBytes.length <= 34) return;
    let frameBytes = rawBytes;
    if (window.AzCrypto && typeof window.AzCrypto.decryptBytes === "function") {
      frameBytes = await window.AzCrypto.decryptBytes(rawBytes, getRoomSecretKey());
      if (!frameBytes || frameBytes.length <= 34) return;
    }
    const dec = new TextDecoder();
    const senderUid = dec.decode(frameBytes.slice(0, 16)).replace(/\0/g, "").trim();
    if (!senderUid || senderUid === tac.myId) return;
    if (tac.audioBlockedUids && tac.audioBlockedUids.has(senderUid)) return;
    const senderQra = dec.decode(frameBytes.slice(16, 32)).replace(/\0/g, "").trim() || "OPERADOR";
    let hdrSize = 32;
    let senderScope = "all";
    let senderSubroomId = (tac.teammates[senderUid] && tac.teammates[senderUid].subroomId) || "geral";
    if (frameBytes.length > 50 && frameBytes[32] === 0x41 && frameBytes[33] === 0x5A) {
      hdrSize = 48;
      senderScope = frameBytes[34] === 1 ? "subroom" : "all";
      const decSub = dec.decode(frameBytes.slice(35, 48)).replace(/\0/g, "").trim();
      if (decSub) senderSubroomId = decSub;
    }
    const mateRef = tac.teammates[senderUid];
    if (!isIncomingCommsAllowed(senderSubroomId, senderScope, mateRef && mateRef.emergency)) return;

    const pcmRaw = frameBytes.slice(hdrSize);
    pushRamPttReplay(ctx, senderQra, pcmRaw);
    notifyIncomingPttThrottled(ctx, senderQra, senderSubroomId);
    if (!hasHeadphonesForAutoGroupAudio(ctx)) {
      setSpeakerBanner(ctx, senderQra + " (SIGILO SEM FONE)", true);
      clearTimeout(tac._pcmBannerTimer);
      tac._pcmBannerTimer = setTimeout(function () { setSpeakerBanner(ctx, "", false); }, 1600);
      return;
    }
    scheduleInt16PcmPlayback(ctx, pcmRaw, senderQra);
  }

  function scheduleInt16PcmPlayback(ctx, pcmRaw, senderQra) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const alignedLen = pcmRaw.byteLength - (pcmRaw.byteLength % 2);
    if (alignedLen <= 0) return;
    const view = new DataView(pcmRaw.buffer, pcmRaw.byteOffset, alignedLen);
    const samples = alignedLen / 2;

    unlockAudioOutput(ctx);
    const audioCtx = tac.audioCtx;
    if (!audioCtx) return;
    if (audioCtx.state === "suspended") audioCtx.resume().catch(function () {});

    const audioBuf = audioCtx.createBuffer(1, samples, 16000);
    const ch = audioBuf.getChannelData(0);
    for (let i = 0; i < samples; i++) ch[i] = view.getInt16(i * 2, true) / 32768;

    const src = audioCtx.createBufferSource();
    src.buffer = audioBuf;
    src.connect(audioCtx.destination);

    const now = audioCtx.currentTime;
    if (!tac.pcmNextPlayTime || tac.pcmNextPlayTime < now || tac.pcmNextPlayTime > now + 1.5) {
      tac.pcmNextPlayTime = now + 0.04;
    }
    src.start(tac.pcmNextPlayTime);
    tac.pcmNextPlayTime += audioBuf.duration;

    const holdMs = Math.max(550, Math.round((tac.pcmNextPlayTime - audioCtx.currentTime) * 1000) + 300);
    tac._pcmRxUntilMs = Date.now() + holdMs;
    syncRadioPriorityState(ctx);
    setSpeakerBanner(ctx, senderQra, true);
    clearTimeout(tac._pcmBannerTimer);
    tac._pcmBannerTimer = setTimeout(function () {
      tac._pcmRxUntilMs = 0;
      setSpeakerBanner(ctx, "", false);
      syncRadioPriorityState(ctx);
    }, holdMs);
  }

  async function startPcmBinaryStream(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    unlockAudioOutput(ctx);
    const audioCtx = tac.audioCtx;
    if (!audioCtx) throw new Error("AudioContext indisponível");
    if (audioCtx.state === "suspended") {
      try { await audioCtx.resume(); } catch (_) {}
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
    if (!tac.isRecordingPtt || tac._pttCancelRequested) {
      try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      return;
    }
    tac.pttStream = stream;
    const source = audioCtx.createMediaStreamSource(stream);
    const silentGain = audioCtx.createGain();
    silentGain.gain.value = 0;

    if (audioCtx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
      try {
        if (!audioCtx._azPttWorkletReady) {
          await audioCtx.audioWorklet.addModule("./js/modules/comms/ptt-worklet.js");
          audioCtx._azPttWorkletReady = true;
        }
        const workletNode = new AudioWorkletNode(audioCtx, "az-ptt-processor");
        workletNode.port.onmessage = function (ev) {
          if (ev.data && ev.data.pcm) broadcastBinaryPcmFrame(ctx, ev.data.pcm); if (ev.data && ev.data.meshBurstPcm && window.AzMeshCodec && typeof window.AzMeshCodec.ingestPcmBurst === "function") window.AzMeshCodec.ingestPcmBurst(ev.data.meshBurstPcm, 16000);
        };
        source.connect(workletNode);
        workletNode.connect(silentGain);
        silentGain.connect(audioCtx.destination);
        tac.pcmSource = source;
        tac.pcmProcessor = workletNode;
        tac.pcmSilentGain = silentGain;
        return;
      } catch (_) {}
    }

    const processor = audioCtx.createScriptProcessor(4096, 1, 1);
    processor.onaudioprocess = function (ev) {
      if (!tac.isRecordingPtt) return;
      const input = ev.inputBuffer.getChannelData(0);
      broadcastBinaryPcmFrame(ctx, downsampleTo16kInt16(ctx, input, audioCtx.sampleRate));
    };
    source.connect(processor);
    processor.connect(silentGain);
    silentGain.connect(audioCtx.destination);
    tac.pcmSource = source;
    tac.pcmProcessor = processor;
    tac.pcmSilentGain = silentGain;
  }

  function stopPcmBinaryStream(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (tac.pcmProcessor) {
      try {
        if (tac.pcmProcessor.port && typeof tac.pcmProcessor.port.postMessage === "function") {
          tac.pcmProcessor.port.postMessage({ cmd: "flush" });
        }
      } catch (_) {}
      try { tac.pcmProcessor.disconnect(); } catch (_) {}
      tac.pcmProcessor = null;
    }
    if (tac.pcmSource) { try { tac.pcmSource.disconnect(); } catch (_) {} tac.pcmSource = null; }
    if (tac.pcmSilentGain) { try { tac.pcmSilentGain.disconnect(); } catch (_) {} tac.pcmSilentGain = null; }
  }

  function closeAllRtcPeers(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    Object.values(tac.rtcPeers).forEach(function (pc) { try { pc.close(); } catch (_) {} });
    tac.rtcPeers = {};
    if (tac.rtcLocalStream) {
      try { tac.rtcLocalStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      tac.rtcLocalStream = null;
    }
  }

  async function ensureRtcLocalStream(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (!tac.rtcLocalStream) {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
      });
      if (!tac.isRecordingPtt || tac._pttCancelRequested) {
        try { stream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
        throw new Error("PTT cancelado durante captura de áudio");
      }
      tac.rtcLocalStream = stream;
    }
    return tac.rtcLocalStream;
  }

  function getOrCreateRtcPeer(ctx, remoteUid, remoteQra) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (tac.rtcPeers[remoteUid]) return tac.rtcPeers[remoteUid];
    const pc = new RTCPeerConnection({
      iceServers: getIceServers(ctx)
    });
    tac.rtcPeers[remoteUid] = pc;

    pc.onicecandidate = function (ev) {
      if (ev.candidate) {
        broadcastPacket({ kind: "rtc_ice", targetUid: remoteUid, candidate: ev.candidate });
      }
    };

    pc.oniceconnectionstatechange = function () {
      if ((pc.iceConnectionState === "failed" || pc.iceConnectionState === "disconnected") && tac.isRecordingPtt && !tac.activeSegmentRec) {
        recordSingleWebmSegment(ctx);
      }
    };
    pc.ontrack = function (ev) {
      if (tac.audioMuted) return;
      if (tac.audioBlockedUids && tac.audioBlockedUids.has(remoteUid)) return;
      const mateRef = tac.teammates && tac.teammates[remoteUid];
      if (!isIncomingCommsAllowed(mateRef && mateRef.subroomId, mateRef && mateRef._lastRtcScope, mateRef && mateRef.emergency)) return;
      const remoteAudio = new Audio();
      remoteAudio.srcObject = ev.streams[0];
      remoteAudio.autoplay = true;
      remoteAudio.play().catch(function () {});
      tac.rtcRemoteTxUntilMs = Date.now() + 8000;
      syncRadioPriorityState(ctx);
      setSpeakerBanner(ctx, remoteQra || "ALIADO P2P", true);
    };

    return pc;
  }

  async function startWebRtcPtt(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const stream = await ensureRtcLocalStream(ctx);
    stream.getAudioTracks().forEach(function (t) { t.enabled = true; });
    const mates = Object.values(tac.teammates).filter(function (m) {
      if (!m || (tac.audioBlockedUids && tac.audioBlockedUids.has(m.uid))) return false;
      if (tac.commsScope === "subroom" && !m.emergency) {
        return String(m.subroomId || "geral").toLowerCase() === String(tac.mySubroomId || "geral").toLowerCase();
      }
      return true;
    });
    for (let i = 0; i < mates.length; i++) {
      const m = mates[i];
      const pc = getOrCreateRtcPeer(ctx, m.uid, m.qra);
      if (pc.getSenders().length === 0) {
        stream.getTracks().forEach(function (tr) { pc.addTrack(tr, stream); });
      }
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      broadcastPacket({
        kind: "rtc_offer",
        targetUid: m.uid,
        sdp: offer,
        subroomId: tac.mySubroomId || "geral",
        scope: tac.commsScope || "all"
      });
    }
    broadcastPacket({
      kind: "rtc_tx_state",
      speaking: true,
      subroomId: tac.mySubroomId || "geral",
      scope: tac.commsScope || "all"
    });
  }

  function stopWebRtcPtt(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    if (tac.rtcLocalStream) {
      tac.rtcLocalStream.getAudioTracks().forEach(function (t) { t.enabled = false; });
    }
    broadcastPacket({ kind: "rtc_tx_state", speaking: false });
  }

  async function ensureNativePttMicPermission(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const cap = window.Capacitor;
    const isNative = Boolean(cap && typeof cap.isNativePlatform === "function" && cap.isNativePlatform());
    if (!isNative) {
      return { granted: true, permanentlyDenied: false, reason: "" };
    }
    if (window.AzVoiceTactical && typeof window.AzVoiceTactical.ensureMicrophoneAccess === "function") {
      return await window.AzVoiceTactical.ensureMicrophoneAccess();
    }
    const plug = cap && cap.Plugins && cap.Plugins.AzimuteNative;
    if (!plug || typeof plug.ensureMicrophonePermission !== "function") {
      return {
        granted: false,
        permanentlyDenied: false,
        reason: "Ponte nativa de microfone indisponível no APK."
      };
    }
    try {
      const res = await plug.ensureMicrophonePermission();
      if (!res || res.granted !== true) {
        return {
          granted: false,
          permanentlyDenied: Boolean(res && res.permanentlyDenied),
          reason: (res && res.error) || "Permissão RECORD_AUDIO negada no Android."
        };
      }
      return { granted: true, permanentlyDenied: false, reason: "" };
    } catch (e) {
      return {
        granted: false,
        permanentlyDenied: false,
        reason: (e && e.message) ? String(e.message) : "Falha ao validar permissão nativa de microfone."
      };
    }
  }

  async function startSelectedPtt(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    const nowPtt = Date.now();
    if (tac._pttStarting && !tac.isRecordingPtt && tac._pttStartTs && (nowPtt - tac._pttStartTs > 6000)) {
      tac._pttStarting = false;
    }
    if (tac.isRecordingPtt || tac._pttStarting) return;
    unlockAudioOutput(ctx);
    if (!tac.roomCode) { showToast("Entre na equipe antes de acionar o PTT."); return; }
    if (!tac.ws || tac.ws.readyState !== 1) {
      connectLiveRoom();
      showToast("Rede desconectada — reconectando sala...", 2600, true);
      return;
    }

    tac._pttStarting = true;
    tac._pttStartTs = nowPtt;
    tac._pttCancelRequested = false;
    syncPttUi(ctx);

    try {
      const nativeMic = await ensureNativePttMicPermission(ctx);
      if (tac._pttCancelRequested) {
        tac._pttStarting = false;
        syncPttUi(ctx);
        return;
      }
      if (!nativeMic.granted) {
        tac._pttStarting = false;
        syncPttUi(ctx);
        if (nativeMic.permanentlyDenied) {
          const now = Date.now();
          const plug = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.AzimuteNative;
          if (now - lastMicPermanentDenialAt < 8000 && plug && typeof plug.openAppSettings === "function") {
            lastMicPermanentDenialAt = 0;
            try { await plug.openAppSettings(); } catch (_) {}
            showToast("Abrindo Configurações do App para liberar o microfone.", 3200, true);
          } else {
            lastMicPermanentDenialAt = now;
            showToast("Microfone bloqueado no Android. Toque novamente no PTT para abrir Configurações.", 4200, true);
          }
          return;
        }
        showToast(nativeMic.reason || "Autorize o microfone nas configurações do Android.", 3600, true);
        return;
      }
      if (window.AzVoiceTactical && typeof window.AzVoiceTactical.releaseMicrophoneForPtt === "function") {
        await window.AzVoiceTactical.releaseMicrophoneForPtt();
      }
      if (tac._pttCancelRequested) {
        tac._pttStarting = false;
        syncPttUi(ctx);
        return;
      }
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== "function") {
        tac._pttStarting = false;
        syncPttUi(ctx);
        showToast(window.isSecureContext ? "API de microfone indisponível na WebView." : "Microfone exige acesso seguro (HTTPS).", 3400, true);
        return;
      }

      tac.isRecordingPtt = true;
      tac._pttStarting = false;
      syncPttUi(ctx);
      setSpeakerBanner(ctx, `${tac.myQra || "VOCÊ"}`, true);
      vibratePattern(35);

      if (tac.pttEngine === "pcm_binary") {
        await startPcmBinaryStream(ctx);
      } else if (tac.pttEngine === "webrtc_p2p") {
        await startWebRtcPtt(ctx);
      } else {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        tac.pttStream = stream;
        if (tac.isRecordingPtt && !tac._pttCancelRequested) {
          recordSingleWebmSegment(ctx);
        }
      }

      if (!tac.isRecordingPtt || tac._pttCancelRequested) {
        tac._pttCancelRequested = false;
        if (tac.pttStream) {
          try { tac.pttStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
          tac.pttStream = null;
        }
        if (tac.isRecordingPtt) stopSelectedPtt(ctx);
        else syncPttUi(ctx);
        return;
      }

      tac.pttAutoStopTimer = setTimeout(stopSelectedPtt, 25000);
    } catch (err) {
      tac._pttStarting = false;
      tac._pttCancelRequested = false;
      tac.isRecordingPtt = false;
      syncPttUi(ctx);
      setSpeakerBanner(ctx, "", false);
      const errName = (err && err.name) || "";
      const errDetail = (err && err.message) ? String(err.message).slice(0, 80) : "";
      if (typeof console !== "undefined" && console.warn) {
        console.warn("[AZIMUTE PTT] getUserMedia/audio error:", errName, errDetail, err);
      }
      let msg = "Microfone indisponível" + (errName ? ` (${errName})` : ".");
      if (!window.isSecureContext) msg = "Microfone exige acesso seguro (HTTPS).";
      else if (errName === "NotAllowedError" || errName === "PermissionDeniedError") msg = "Permissão de microfone negada na WebView/sistema.";
      else if (errName === "NotFoundError" || errName === "DevicesNotFoundError") msg = "Nenhum microfone encontrado no aparelho.";
      else if (errName === "NotReadableError" || errName === "TrackStartError") msg = "Microfone em uso por outro app/chamada.";
      else if (errName === "SecurityError") msg = "Contexto de segurança bloqueou o microfone.";
      showToast(msg, 3600, true);
    }
  }

  function stopSelectedPtt(ctx) {
    var tac = ctx.tac, showToast = ctx.showToast, broadcastPacket = ctx.broadcastPacket, isIncomingCommsAllowed = ctx.isIncomingCommsAllowed, isLocalOnlineInRoom = ctx.isLocalOnlineInRoom, syncSinglePttMode = ctx.syncSinglePttMode, getMyCallsign = ctx.getMyCallsign;
    try { window.AzPttBridge?.resetHardwareHoldState?.(); } catch (_) {}
    if (tac._pttStarting && !tac.isRecordingPtt) {
      tac._pttCancelRequested = true;
      tac._pttStarting = false;
      syncPttUi(ctx);
      return;
    }
    if (!tac.isRecordingPtt) return;
    tac._pttStarting = false;
    tac._pttCancelRequested = false;
    tac.isRecordingPtt = false;
    clearTimeout(tac.pttSegmentTimer);
    clearTimeout(tac.pttAutoStopTimer);

    if (tac.pttEngine === "pcm_binary") {
      stopPcmBinaryStream(ctx);
    } else if (tac.pttEngine === "webrtc_p2p") {
      stopWebRtcPtt(ctx);
    } else if (tac.activeSegmentRec && tac.activeSegmentRec.state !== "inactive") {
      try { tac.activeSegmentRec.stop(); } catch (_) {}
    }
    tac.activeSegmentRec = null;

    if (tac.pttStream) {
      try { tac.pttStream.getTracks().forEach(function (t) { t.stop(); }); } catch (_) {}
      tac.pttStream = null;
    }
    syncPttUi(ctx);
    setSpeakerBanner(ctx, "", false);
    vibratePattern(20);
  }

  global.AzWebRtcPtt = {
    getIceServers: getIceServers,
    speakReceivedTacticalText: speakReceivedTacticalText,
    unlockAudioOutput: unlockAudioOutput,
    playTone: playTone,
    syncRadioPriorityState: syncRadioPriorityState,
    setSpeakerBanner: setSpeakerBanner,
    updateEngineHint: updateEngineHint,
    syncPttUi: syncPttUi,
    dataUrlToBlob: dataUrlToBlob,
    notifyIncomingPttThrottled: notifyIncomingPttThrottled,
    hasHeadphonesForAutoGroupAudio: hasHeadphonesForAutoGroupAudio,
    enqueueWebmChunk: enqueueWebmChunk,
    drainWebmQueue: drainWebmQueue,
    recordSingleWebmSegment: recordSingleWebmSegment,
    downsampleTo16kInt16: downsampleTo16kInt16,
    pushRamPttReplay: pushRamPttReplay,
    broadcastBinaryPcmFrame: broadcastBinaryPcmFrame,
    playBinaryPcmFrame: playBinaryPcmFrame,
    scheduleInt16PcmPlayback: scheduleInt16PcmPlayback,
    startPcmBinaryStream: startPcmBinaryStream,
    stopPcmBinaryStream: stopPcmBinaryStream,
    closeAllRtcPeers: closeAllRtcPeers,
    ensureRtcLocalStream: ensureRtcLocalStream,
    getOrCreateRtcPeer: getOrCreateRtcPeer,
    startWebRtcPtt: startWebRtcPtt,
    stopWebRtcPtt: stopWebRtcPtt,
    ensureNativePttMicPermission: ensureNativePttMicPermission,
    startSelectedPtt: startSelectedPtt,
    stopSelectedPtt: stopSelectedPtt
  };
})(window);
