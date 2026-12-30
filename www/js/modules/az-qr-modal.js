/**
 * AZIMUTE — Modal Nativo de QR Code, Meu Codigo, Adicao e Entrada em Sala
 * Suporta Meu Codigo, camera via BarcodeDetector nativo, imagem da galeria,
 * entrada manual de codigo AZ-XXXX e entrada/criacao de sala/grupo.
 */
(function (global) {
  "use strict";

  const OVERLAY_ID = "azQrScannerOverlay";
  let _stream = null;
  let _scanTimer = null;
  let _detector = null;
  let _activeOpts = {};

  function escHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function emitRuntimeEvent(name, detail) {
    try {
      if (global.AzRuntime && global.AzRuntime.events && typeof global.AzRuntime.events.emit === "function") {
        global.AzRuntime.events.emit(name, detail);
      }
    } catch (_) {}
  }

  function parseUserCodeFallback(raw) {
    const compact = String(raw || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
    const m = /^AZ([0-9A-HJKMNP-TV-Z]{4}|[0-9A-HJKMNP-TV-Z]{8})([123])?$/.exec(compact);
    if (!m) return null;
    const base = m[1].length === 8
      ? ("AZ-" + m[1].slice(0, 4) + "-" + m[1].slice(4, 8))
      : ("AZ-" + m[1]);
    return {
      baseCode: base,
      suffix: m[2] || "",
      fullCode: m[2] ? (base + "-" + m[2]) : base
    };
  }

  /**
   * Interpreta links azimute://u/<codigo>, azimute://g/<roomId>?k=<token>&exp=<ts> ou codigo AZ-XXXX.
   */
  function parseQrPayload(rawInput) {
    const raw = String(rawInput || "").trim();
    if (!raw) return { kind: "invalid", raw: "" };

    const userUriMatch = /^azimute:\/\/u\/([A-Za-z0-9_-]+)\/?(?:\?.*)?$/i.exec(raw);
    const candidateUser = userUriMatch ? userUriMatch[1] : raw;
    const parsedUser = (global.AzTransport && typeof global.AzTransport.parseUserCode === "function")
      ? global.AzTransport.parseUserCode(candidateUser)
      : parseUserCodeFallback(candidateUser);
    if (parsedUser && parsedUser.fullCode) {
      return {
        kind: "user",
        code: parsedUser.fullCode,
        baseCode: parsedUser.baseCode,
        raw: raw
      };
    }

    const groupMatch = /^azimute:\/\/g\/([A-Za-z0-9_-]+)(?:\?([^\s]+))?$/i.exec(raw);
    if (groupMatch) {
      const roomId = String(groupMatch[1] || "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g, "");
      const queryStr = groupMatch[2] || "";
      let token = "";
      let exp = 0;
      if (queryStr) {
        try {
          const params = new URLSearchParams(queryStr);
          token = String(params.get("k") || "").trim();
          exp = Number(params.get("exp") || 0) || 0;
        } catch (_) {
          const kM = /(?:^|&)k=([^&]+)/i.exec(queryStr);
          const eM = /(?:^|&)exp=(\d+)/i.exec(queryStr);
          if (kM) token = decodeURIComponent(kM[1]);
          if (eM) exp = Number(eM[1]) || 0;
        }
      }
      if (!roomId) return { kind: "invalid", raw: raw };
      if (exp > 0 && Date.now() > exp) {
        return { kind: "group_expired", roomId: roomId, token: token, exp: exp, raw: raw };
      }
      return { kind: "group", roomId: roomId, token: token, exp: exp, raw: raw };
    }

    return { kind: "invalid", raw: raw };
  }

  function stopCamera() {
    if (_scanTimer) { clearTimeout(_scanTimer); _scanTimer = null; }
    if (_stream) {
      try {
        const tracks = _stream.getTracks();
        for (let i = 0; i < tracks.length; i++) {
          try { tracks[i].stop(); } catch (_) {}
        }
      } catch (_) {}
      _stream = null;
    }
    const vid = typeof document !== "undefined" ? document.getElementById("azQrVideoPreview") : null;
    if (vid) {
      try { vid.srcObject = null; } catch (_) {}
      vid.style.display = "none";
    }
  }

  function close() {
    stopCamera();
    if (typeof document !== "undefined") {
      document.querySelectorAll("#" + OVERLAY_ID).forEach(function (el) {
        try { el.remove(); } catch (_) {}
      });
    }
  }

  function getDetector() {
    if (_detector) return _detector;
    if (typeof global.BarcodeDetector !== "function") return null;
    try {
      _detector = new global.BarcodeDetector({ formats: ["qr_code"] });
      return _detector;
    } catch (_) {
      try {
        _detector = new global.BarcodeDetector();
        return _detector;
      } catch (_) {
        return null;
      }
    }
  }

  function setStatusMessage(msg, isError) {
    const el = typeof document !== "undefined" ? document.getElementById("azQrStatusMsg") : null;
    if (!el) return;
    el.textContent = msg || "";
    el.style.color = isError ? "#EF4444" : "#9CA3AF";
  }

  function copyText(val) {
    const txt = String(val || "").trim();
    if (!txt) return;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt);
    } catch (_) {}
    if (typeof _activeOpts.onCopy === "function") _activeOpts.onCopy(txt);
  }

  function dispatchAddUser(parsed) {
    const tr = global.AzTransport;
    if (tr && typeof tr.publishInviteSignal === "function") {
      const myUid = (typeof tr.getUserCode === "function" ? tr.getUserCode() : "") ||
        (typeof tr.getPersistentDeviceUid === "function" ? tr.getPersistentDeviceUid() : "");
      const myNum = typeof tr.getUserNumber === "function" ? tr.getUserNumber() : "";
      let myName = "Usuario";
      try {
        const rawProf = global.localStorage && global.localStorage.getItem("az_rede_operator_profile_v1");
        if (rawProf) {
          const p = JSON.parse(rawProf);
          if (p && p.indicativo) myName = String(p.indicativo);
        }
      } catch (_) {}
      tr.publishInviteSignal({
        type: "FRIEND_REQUEST",
        fromId: myNum,
        fromUid: myUid,
        fromName: myName,
        toUid: parsed.code,
        timestamp: Date.now()
      });
    }
    if (typeof _activeOpts.onAddUser === "function") _activeOpts.onAddUser(parsed);
    emitRuntimeEvent("rede:qr-add-user", parsed);
  }

  function dispatchJoinGroup(parsed) {
    if (typeof _activeOpts.onJoinGroup === "function") _activeOpts.onJoinGroup(parsed);
    emitRuntimeEvent("rede:qr-join-group", parsed);
  }

  function showConfirmation(rawVal) {
    const box = typeof document !== "undefined" ? document.getElementById("azQrConfirmBox") : null;
    if (!box) return;
    const parsed = parseQrPayload(rawVal);

    if (parsed.kind === "user") {
      stopCamera();
      const prof = (typeof _activeOpts.resolveProfile === "function") ? (_activeOpts.resolveProfile(parsed.code) || {}) : {};
      const dispName = String(prof.qra || prof.nome || parsed.code).trim();
      const initTxt = dispName.slice(0, 2).toUpperCase() || "AZ";
      const avatarHtml = (prof.photoUrl && /^data:image\/|^https?:\/\//i.test(prof.photoUrl))
        ? ('<img src="' + escHtml(prof.photoUrl) + '" alt="" style="width:52px;height:52px;border-radius:50%;object-fit:cover;border:1.5px solid #C5A869;flex-shrink:0;" />')
        : ('<div style="width:52px;height:52px;border-radius:50%;background:#1F1F1F;border:1.5px solid #C5A869;color:#C5A869;font:700 16px var(--az-font-sans,system-ui,sans-serif);display:flex;align-items:center;justify-content:center;flex-shrink:0;">' + escHtml(initTxt) + '</div>');
      box.style.display = "flex";
      box.innerHTML =
        '<div style="display:flex;align-items:center;gap:12px;">' +
          avatarHtml +
          '<div style="min-width:0;display:flex;flex-direction:column;gap:2px;">' +
            '<div style="font:600 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">' + escHtml(dispName) + '</div>' +
            '<div class="az-rede-code-mono" style="font-size:13px;color:#C5A869;">' + escHtml(parsed.code) + '</div>' +
            (prof.role ? ('<div style="font:400 12px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">' + escHtml(prof.role) + '</div>') : '') +
          '</div>' +
        '</div>' +
        '<div style="display:flex;gap:8px;width:100%;margin-top:6px;">' +
          '<button type="button" id="azQrConfirmCancelBtn" class="az-btn-secondary" style="flex:1;">Cancelar</button>' +
          '<button type="button" id="azQrConfirmOkBtn" class="az-btn-primary" style="flex:1;">Adicionar e conversar</button>' +
        '</div>';
      const cancelBtn = document.getElementById("azQrConfirmCancelBtn");
      const okBtn = document.getElementById("azQrConfirmOkBtn");
      if (cancelBtn) cancelBtn.onclick = function () { box.style.display = "none"; box.innerHTML = ""; startCameraScan(false); };
      if (okBtn) okBtn.onclick = function () { dispatchAddUser(parsed); close(); };
      return;
    }

    if (parsed.kind === "group") {
      stopCamera();
      const grpLabel = String(parsed.title || parsed.roomId || "Grupo").trim();
      box.style.display = "flex";
      box.innerHTML =
        '<div style="font:600 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">Deseja ingressar no grupo <span style="color:#C5A869;">' + escHtml(grpLabel) + '</span>?</div>' +
        '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Convite válido para entrar na sala e participar da chamada no mapa.</div>' +
        '<div style="display:flex;gap:8px;width:100%;margin-top:6px;">' +
          '<button type="button" id="azQrConfirmCancelBtn" class="az-btn-secondary" style="flex:1;">Cancelar</button>' +
          '<button type="button" id="azQrConfirmOkBtn" class="az-btn-primary" style="flex:1;">Entrar no grupo</button>' +
        '</div>';
      const cancelBtn = document.getElementById("azQrConfirmCancelBtn");
      const okBtn = document.getElementById("azQrConfirmOkBtn");
      if (cancelBtn) cancelBtn.onclick = function () { box.style.display = "none"; box.innerHTML = ""; startCameraScan(false); };
      if (okBtn) okBtn.onclick = function () { dispatchJoinGroup(parsed); close(); };
      return;
    }

    if (parsed.kind === "group_expired") {
      stopCamera();
      box.style.display = "flex";
      box.innerHTML =
        '<div style="font:600 14px var(--az-font-sans,system-ui,sans-serif);color:#C95B5B;">Convite expirado para o grupo ' + escHtml(parsed.roomId) + '.</div>' +
        '<div style="font:400 13px var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Solicite um novo QR Code de convite.</div>';
      return;
    }

    setStatusMessage("Código ou link inválido. Use AZ-XXXX ou azimute://...", true);
  }

  let _scanCanvas = null;
  async function detectQrFromSource(source, w, h) {
    const detector = getDetector();
    if (detector) {
      try {
        const codes = await detector.detect(source);
        if (Array.isArray(codes) && codes.length && codes[0].rawValue) return codes[0].rawValue;
      } catch (_) {}
    }
    if (typeof global.jsQR === "function" && typeof document !== "undefined") {
      try {
        const cw = Math.min(640, Math.max(160, Number(w) || 480));
        const ch = Math.min(640, Math.max(160, Number(h) || 480));
        if (!_scanCanvas) _scanCanvas = document.createElement("canvas");
        if (_scanCanvas.width !== cw) _scanCanvas.width = cw;
        if (_scanCanvas.height !== ch) _scanCanvas.height = ch;
        const ctx = _scanCanvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(source, 0, 0, cw, ch);
          const imgData = ctx.getImageData(0, 0, cw, ch);
          const decoded = global.jsQR(imgData.data, cw, ch, { inversionAttempts: "dontInvert" });
          if (decoded && decoded.data) return decoded.data;
        }
      } catch (_) {}
    }
    return "";
  }

  async function startCameraScan(fromUserClick) {
    const canDecode = Boolean(getDetector() || typeof global.jsQR === "function");
    const vid = document.getElementById("azQrVideoPreview");
    const camFallbackInp = document.getElementById("azQrNativeCamInp");
    if (!global.navigator || !global.navigator.mediaDevices || typeof global.navigator.mediaDevices.getUserMedia !== "function") {
      if (fromUserClick && camFallbackInp) {
        camFallbackInp.click();
        return;
      }
      setStatusMessage("Toque em Abrir câmera para usar a câmera do aparelho ou digite o código.", false);
      return;
    }
    if (!vid) return;
    stopCamera();
    setStatusMessage("Abrindo câmera...", false);
    try {
      _stream = await global.navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      vid.srcObject = _stream;
      vid.style.display = "block";
      await vid.play();
      setStatusMessage(
        canDecode
          ? "Aponte a câmera para o QR Code."
          : "Câmera ativa. Aponte para o QR Code ou digite o código abaixo.",
        false
      );

      if (canDecode) {
        const tick = async function () {
          if (!_stream || !vid || vid.readyState < 2) {
            if (_stream) _scanTimer = setTimeout(tick, 220);
            return;
          }
          const rawQr = await detectQrFromSource(vid, vid.videoWidth || 480, vid.videoHeight || 480);
          if (rawQr) {
            stopCamera();
            showConfirmation(rawQr);
            return;
          }
          if (_stream) _scanTimer = setTimeout(tick, 220);
        };
        _scanTimer = setTimeout(tick, 220);
      }
    } catch (_) {
      stopCamera();
      if (fromUserClick && camFallbackInp) {
        camFallbackInp.click();
        return;
      }
      setStatusMessage("Toque em Abrir câmera ou digite o código abaixo.", false);
    }
  }

  async function scanGalleryFile(file) {
    if (!file) return;
    setStatusMessage("Lendo QR Code da imagem...", false);
    try {
      let source = null;
      if (typeof global.createImageBitmap === "function") {
        source = await global.createImageBitmap(file);
      } else {
        source = await new Promise(function (resolve, reject) {
          const img = new Image();
          const url = URL.createObjectURL(file);
          img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
          img.onerror = function (err) { URL.revokeObjectURL(url); reject(err); };
          img.src = url;
        });
      }
      const rawQr = await detectQrFromSource(source, source.width || 480, source.height || 480);
      if (source && typeof source.close === "function") source.close();
      if (rawQr) {
        showConfirmation(rawQr);
      } else {
        setStatusMessage("Nenhum QR Code encontrado nesta imagem.", true);
      }
    } catch (_) {
      setStatusMessage("Não foi possível ler a imagem selecionada.", true);
    }
  }

  function open(options) {
    if (typeof document === "undefined") return;
    _activeOpts = options || {};
    close();

    const modalMode = String(_activeOpts.mode || "tabs");
    const myCode = String(_activeOpts.myCode ||
      (global.AzTransport && typeof global.AzTransport.getUserCode === "function" ? global.AzTransport.getUserCode() : "") ||
      "").trim();
    const initialTab = modalMode === "mycode_only" && myCode
      ? "mycode"
      : (modalMode === "scan_only"
          ? "scan"
          : (_activeOpts.initialTab === "mycode" && myCode
              ? "mycode"
              : (_activeOpts.initialTab === "room" ? "room" : "scan")));
    let currentTab = initialTab;

    const ov = document.createElement("div");
    ov.id = OVERLAY_ID;
    ov.style.cssText = "position:fixed;inset:0;z-index:100180;background:rgba(13,13,13,0.88);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";

    const renderBody = function () {
      const tabBtn = function (id, label) {
        const on = currentTab === id;
        return '<button type="button" data-azqr-tab="' + id + '" class="' + (on ? 'az-btn-primary' : 'az-btn-secondary') + '" style="flex:1;padding:8px 6px;font-size:12px;">' + escHtml(label) + '</button>';
      };

      const isSingleMode = modalMode === "scan_only" || modalMode === "mycode_only";
      const modalTitle = modalMode === "mycode_only"
        ? "Meu código"
        : (modalMode === "scan_only" ? "Escanear QR Code" : "Conectar");
      const tabsRow = isSingleMode ? "" : ('<div style="display:flex;gap:6px;">' +
        (myCode ? tabBtn("mycode", "Meu C\u00F3digo") : '') +
        tabBtn("scan", "Escanear") +
        tabBtn("room", "Sala / Grupo") +
      '</div>');

      let panelHtml = "";
      if (currentTab === "mycode" && myCode) {
        panelHtml =
          '<div style="display:flex;flex-direction:column;align-items:center;gap:12px;padding:8px 0;">' +
            '<div class="az-meu-codigo-qr-wrap">' + (_activeOpts.qrSvg || '') + '</div>' +
            '<div class="az-meu-codigo-val az-rede-code-mono">' + escHtml(myCode) + '</div>' +
            '<div style="display:flex;gap:8px;width:100%;">' +
              '<button type="button" id="azQrMyCopyBtn" class="az-btn-primary" style="flex:1;">Copiar</button>' +
              '<button type="button" id="azQrMyShareBtn" class="az-btn-secondary az-btn-secondary--gold" style="flex:1;">Compartilhar</button>' +
            '</div>' +
          '</div>';
      } else if (currentTab === "room") {
        panelHtml =
          '<div style="display:flex;flex-direction:column;gap:10px;">' +
            '<div style="font:600 13px system-ui,sans-serif;color:#D1D5DB;">Entrar em uma sala existente</div>' +
            '<input id="azQrRoomCodeInp" type="text" value="' + escHtml(_activeOpts.currentRoomCode || "") + '" placeholder="C\u00F3digo da sala" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid #2A2A2E;background:#0D0D0D;color:#F5F5F5;font:600 13px system-ui,sans-serif;outline:none;" />' +
            '<input id="azQrRoomPassInp" type="password" placeholder="Senha da sala (opcional)" style="width:100%;box-sizing:border-box;padding:10px 12px;border-radius:10px;border:1px solid #2A2A2E;background:#0D0D0D;color:#F5F5F5;font:600 13px system-ui,sans-serif;outline:none;" />' +
            '<div style="display:flex;gap:8px;">' +
              '<button type="button" id="azQrJoinRoomBtn" class="az-btn-primary" style="flex:1;">Entrar na sala</button>' +
              '<button type="button" id="azQrNewGroupBtn" class="az-btn-secondary az-btn-secondary--gold" style="flex:1;">Novo grupo</button>' +
            '</div>' +
          '</div>';
      } else {
        panelHtml =
          '<video id="azQrVideoPreview" playsinline muted autoplay style="display:none;width:100%;max-height:220px;border-radius:10px;background:#0D0D0D;object-fit:cover;"></video>' +
          '<div id="azQrStatusMsg" style="font:400 13px/1.4 var(--az-font-sans,system-ui,sans-serif);color:#A8A8A8;">Abrindo c\u00E2mera...</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<button type="button" id="azQrOpenCamBtn" class="az-btn-primary" style="flex:1;">Abrir c\u00E2mera</button>' +
            '<input type="file" id="azQrNativeCamInp" accept="image/*" capture="environment" style="display:none;" />' +
          '</div>' +
          '<div style="display:flex;gap:8px;">' +
            '<input id="azQrManualInp" type="text" placeholder="C\u00F3digo AZ-XXXX ou link" style="flex:1;min-width:0;min-height:44px;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:#0D0D0D;color:#F2F2F2;font:500 14px var(--az-font-sans,system-ui,sans-serif);outline:none;" />' +
            '<button type="button" id="azQrManualSubmitBtn" class="az-btn-primary" style="flex-shrink:0;">Validar</button>' +
          '</div>' +
          '<div id="azQrConfirmBox" style="display:none;flex-direction:column;gap:8px;padding:12px;border-radius:10px;background:#0D0D0D;"></div>';
      }

      ov.innerHTML =
        '<div style="width:min(380px,100%);background:#161616;border:1px solid rgba(255,255,255,0.08);border-radius:16px;padding:16px;display:flex;flex-direction:column;gap:12px;color:#F2F2F2;box-shadow:0 16px 36px rgba(0,0,0,0.75);box-sizing:border-box;">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
            '<span style="font:600 16px var(--az-font-sans,system-ui,sans-serif);color:#F2F2F2;">' + escHtml(modalTitle) + '</span>' +
            '<button type="button" id="azQrCloseBtn" aria-label="Fechar" style="min-height:44px;min-width:44px;padding:8px 14px;border-radius:10px;border:1px solid rgba(255,255,255,0.12);background:#1F1F1F;color:#F2F2F2;font:600 13px var(--az-font-sans,system-ui,sans-serif);cursor:pointer;">Fechar</button>' +
          '</div>' +
          tabsRow +
          panelHtml +
        '</div>';

      const closeBtn = ov.querySelector("#azQrCloseBtn");
      if (closeBtn) {
        closeBtn.addEventListener("click", function (ev) {
          ev.preventDefault();
          ev.stopPropagation();
          close();
        });
      }

      ov.querySelectorAll("[data-azqr-tab]").forEach(function (b) {
        b.onclick = function () {
          stopCamera();
          currentTab = b.getAttribute("data-azqr-tab") || "scan";
          renderBody();
        };
      });

      const myCopyBtn = ov.querySelector("#azQrMyCopyBtn");
      if (myCopyBtn) myCopyBtn.onclick = function () { copyText(myCode); };
      const myShareBtn = ov.querySelector("#azQrMyShareBtn");
      if (myShareBtn) {
        myShareBtn.onclick = function () {
          const url = "azimute://u/" + myCode;
          if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
            navigator.share({ title: "AZIMUTE", text: "Meu codigo AZIMUTE: " + myCode, url: url }).catch(function () { copyText(myCode); });
          } else {
            copyText(myCode);
          }
        };
      }

      const camBtn = ov.querySelector("#azQrOpenCamBtn");
      const nativeCamInp = ov.querySelector("#azQrNativeCamInp");
      if (camBtn) camBtn.onclick = function () { startCameraScan(true); };
      if (nativeCamInp) {
        nativeCamInp.onchange = function () {
          const f = nativeCamInp.files && nativeCamInp.files[0];
          if (f) scanGalleryFile(f);
        };
      }
      if (currentTab === "scan") {
        setTimeout(function () { startCameraScan(false); }, 40);
      }

      const manualInp = document.getElementById("azQrManualInp");
      const manualSubmitBtn = document.getElementById("azQrManualSubmitBtn");
      if (manualSubmitBtn && manualInp) {
        manualSubmitBtn.onclick = function () { showConfirmation(manualInp.value); };
        manualInp.onkeydown = function (ev) {
          if (ev.key === "Enter") { ev.preventDefault(); showConfirmation(manualInp.value); }
        };
      }

      const joinRoomBtn = document.getElementById("azQrJoinRoomBtn");
      if (joinRoomBtn) {
        joinRoomBtn.onclick = function () {
          const rc = String(document.getElementById("azQrRoomCodeInp")?.value || "").trim().toUpperCase();
          const pw = String(document.getElementById("azQrRoomPassInp")?.value || "").trim();
          if (!rc) return;
          if (typeof _activeOpts.onJoinRoomForm === "function") {
            _activeOpts.onJoinRoomForm(rc, pw);
          }
          close();
        };
      }

      const newGroupBtn = document.getElementById("azQrNewGroupBtn");
      if (newGroupBtn) {
        newGroupBtn.onclick = function () {
          close();
          if (typeof _activeOpts.onNewGroup === "function") _activeOpts.onNewGroup();
          emitRuntimeEvent("rede:new-group-request", {});
        };
      }
    };

    document.body.appendChild(ov);
    ov.onclick = function (ev) { if (ev.target === ov) close(); };
    renderBody();
  }

  global.AzQrModal = {
    open: open,
    close: close,
    parseQrPayload: parseQrPayload
  };
})(typeof window !== "undefined" ? window : globalThis);
