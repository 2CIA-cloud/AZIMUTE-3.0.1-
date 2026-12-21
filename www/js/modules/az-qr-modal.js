/**
 * AZIMUTE — Modal Leve de Leitura de QR Code e Entrada por Codigo
 * Suporta camera via BarcodeDetector nativo, imagem da galeria e entrada manual.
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
   * Interpreta links azimute://u/<codigo>, azimute://g/<roomId>?k=<token>&exp=<ts> ou codigo AZ-XXXX-XXXX.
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
        return {
          kind: "group_expired",
          roomId: roomId,
          token: token,
          exp: exp,
          raw: raw
        };
      }
      return {
        kind: "group",
        roomId: roomId,
        token: token,
        exp: exp,
        raw: raw
      };
    }

    return { kind: "invalid", raw: raw };
  }

  function stopCamera() {
    if (_scanTimer) {
      clearTimeout(_scanTimer);
      _scanTimer = null;
    }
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
      const ov = document.getElementById(OVERLAY_ID);
      if (ov) ov.remove();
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

  function dispatchAddUser(parsed) {
    const tr = global.AzTransport;
    if (tr && typeof tr.publishInviteSignal === "function") {
      const myUid = (typeof tr.getUserCode === "function" ? tr.getUserCode() : "") ||
        (typeof tr.getPersistentDeviceUid === "function" ? tr.getPersistentDeviceUid() : "");
      const myNum = typeof tr.getUserNumber === "function" ? tr.getUserNumber() : "";
      let myName = "USUARIO";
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
    if (typeof _activeOpts.onAddUser === "function") {
      _activeOpts.onAddUser(parsed);
    }
    emitRuntimeEvent("rede:qr-add-user", parsed);
  }

  function dispatchJoinGroup(parsed) {
    if (typeof _activeOpts.onJoinGroup === "function") {
      _activeOpts.onJoinGroup(parsed);
    }
    emitRuntimeEvent("rede:qr-join-group", parsed);
  }

  function showConfirmation(rawVal) {
    const box = typeof document !== "undefined" ? document.getElementById("azQrConfirmBox") : null;
    if (!box) return;
    const parsed = parseQrPayload(rawVal);

    if (parsed.kind === "user") {
      stopCamera();
      box.style.display = "flex";
      box.innerHTML =
        '<div style="font:800 13px system-ui,sans-serif;color:#F5F5F5;">Adicionar <span style="color:#C5A869;font-family:monospace;">' + escHtml(parsed.code) + '</span>?</div>' +
        '<div style="font:600 11px system-ui,sans-serif;color:#9CA3AF;">Abre a conversa direta e envia um convite de conexao.</div>' +
        '<div style="display:flex;gap:8px;width:100%;margin-top:4px;">' +
          '<button type="button" id="azQrConfirmCancelBtn" style="flex:1;padding:8px;border-radius:8px;border:1px solid #2A2A2E;background:#0D0D0D;color:#D1D5DB;font:700 11px system-ui,sans-serif;cursor:pointer;">Cancelar</button>' +
          '<button type="button" id="azQrConfirmOkBtn" style="flex:1;padding:8px;border-radius:8px;border:1px solid #C5A869;background:#C5A869;color:#0D0D0D;font:800 11px system-ui,sans-serif;cursor:pointer;">Confirmar</button>' +
        '</div>';
      const cancelBtn = document.getElementById("azQrConfirmCancelBtn");
      const okBtn = document.getElementById("azQrConfirmOkBtn");
      if (cancelBtn) cancelBtn.onclick = function () { box.style.display = "none"; box.innerHTML = ""; };
      if (okBtn) okBtn.onclick = function () { dispatchAddUser(parsed); close(); };
      return;
    }

    if (parsed.kind === "group") {
      stopCamera();
      box.style.display = "flex";
      box.innerHTML =
        '<div style="font:800 13px system-ui,sans-serif;color:#F5F5F5;">Entrar no grupo <span style="color:#C5A869;font-family:monospace;">' + escHtml(parsed.roomId) + '</span>?</div>' +
        '<div style="font:600 11px system-ui,sans-serif;color:#9CA3AF;">Convite valido para acesso ao canal do grupo.</div>' +
        '<div style="display:flex;gap:8px;width:100%;margin-top:4px;">' +
          '<button type="button" id="azQrConfirmCancelBtn" style="flex:1;padding:8px;border-radius:8px;border:1px solid #2A2A2E;background:#0D0D0D;color:#D1D5DB;font:700 11px system-ui,sans-serif;cursor:pointer;">Cancelar</button>' +
          '<button type="button" id="azQrConfirmOkBtn" style="flex:1;padding:8px;border-radius:8px;border:1px solid #C5A869;background:#C5A869;color:#0D0D0D;font:800 11px system-ui,sans-serif;cursor:pointer;">Entrar</button>' +
        '</div>';
      const cancelBtn = document.getElementById("azQrConfirmCancelBtn");
      const okBtn = document.getElementById("azQrConfirmOkBtn");
      if (cancelBtn) cancelBtn.onclick = function () { box.style.display = "none"; box.innerHTML = ""; };
      if (okBtn) okBtn.onclick = function () { dispatchJoinGroup(parsed); close(); };
      return;
    }

    if (parsed.kind === "group_expired") {
      stopCamera();
      box.style.display = "flex";
      box.innerHTML =
        '<div style="font:800 12.5px system-ui,sans-serif;color:#EF4444;">Convite expirado para o grupo ' + escHtml(parsed.roomId) + '.</div>' +
        '<div style="font:600 11px system-ui,sans-serif;color:#9CA3AF;">Solicite um novo QR Code de convite.</div>';
      return;
    }

    setStatusMessage("Codigo ou link invalido. Use AZ-XXXX-XXXX ou azimute://u/... / azimute://g/...", true);
  }

  async function startCameraScan() {
    const detector = getDetector();
    if (!detector) {
      setStatusMessage("Leitor nativo indisponivel neste navegador. Use a galeria ou digite o codigo.", true);
      return;
    }
    if (!global.navigator || !global.navigator.mediaDevices || typeof global.navigator.mediaDevices.getUserMedia !== "function") {
      setStatusMessage("Camera indisponivel. Use a galeria ou digite o codigo manualmente.", true);
      return;
    }
    const vid = document.getElementById("azQrVideoPreview");
    if (!vid) return;
    stopCamera();
    setStatusMessage("Abrindo camera...", false);
    try {
      _stream = await global.navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false
      });
      vid.srcObject = _stream;
      vid.style.display = "block";
      await vid.play();
      setStatusMessage("Aponte a camera para o QR Code.", false);

      const tick = async function () {
        if (!_stream || !vid || vid.readyState < 2) {
          if (_stream) _scanTimer = setTimeout(tick, 220);
          return;
        }
        try {
          const codes = await detector.detect(vid);
          if (Array.isArray(codes) && codes.length && codes[0].rawValue) {
            stopCamera();
            showConfirmation(codes[0].rawValue);
            return;
          }
        } catch (_) {}
        if (_stream) _scanTimer = setTimeout(tick, 220);
      };
      _scanTimer = setTimeout(tick, 220);
    } catch (_) {
      stopCamera();
      setStatusMessage("Permissao de camera negada ou indisponivel. Use a galeria ou digite o codigo.", true);
    }
  }

  async function scanGalleryFile(file) {
    if (!file) return;
    const detector = getDetector();
    if (!detector) {
      setStatusMessage("BarcodeDetector indisponivel para ler imagem. Cole ou digite o codigo manualmente.", true);
      return;
    }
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
      const codes = await detector.detect(source);
      if (source && typeof source.close === "function") source.close();
      if (Array.isArray(codes) && codes.length && codes[0].rawValue) {
        showConfirmation(codes[0].rawValue);
      } else {
        setStatusMessage("Nenhum QR Code encontrado nesta imagem.", true);
      }
    } catch (_) {
      setStatusMessage("Nao foi possivel ler a imagem selecionada.", true);
    }
  }

  function open(options) {
    if (typeof document === "undefined") return;
    _activeOpts = options || {};
    close();

    const hasDetector = Boolean(getDetector());
    const ov = document.createElement("div");
    ov.id = OVERLAY_ID;
    ov.style.cssText = "position:fixed;inset:0;z-index:100180;background:rgba(13,13,13,0.88);display:flex;align-items:center;justify-content:center;padding:14px;box-sizing:border-box;";
    ov.innerHTML =
      '<div style="width:min(380px,100%);background:#161618;border:1px solid rgba(197,168,105,0.45);border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px;color:#F5F5F5;box-shadow:0 12px 32px rgba(0,0,0,0.75);box-sizing:border-box;">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">' +
          '<span style="font:900 13px system-ui,sans-serif;color:#C5A869;letter-spacing:.4px;">QR / CONECTAR</span>' +
          '<button type="button" id="azQrCloseBtn" aria-label="Fechar" style="width:30px;height:30px;border-radius:8px;border:1px solid #2A2A2E;background:#0D0D0D;color:#D1D5DB;font:900 13px monospace;cursor:pointer;">X</button>' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" id="azQrOpenCamBtn" style="flex:1;padding:7px 8px;border-radius:8px;border:1px solid #C5A869;background:#C5A869;color:#0D0D0D;font:800 10.5px system-ui,sans-serif;cursor:pointer;">Escanear QR</button>' +
          '<button type="button" id="azQrFocusManualBtn" style="flex:1;padding:7px 8px;border-radius:8px;border:1px solid #2A2A2E;background:#0D0D0D;color:#F5F5F5;font:800 10.5px system-ui,sans-serif;cursor:pointer;">Digitar c\u00F3digo</button>' +
          '<button type="button" id="azQrNewGroupBtn" style="flex:1;padding:7px 8px;border-radius:8px;border:1px solid #2A2A2E;background:#0D0D0D;color:#C5A869;font:800 10.5px system-ui,sans-serif;cursor:pointer;">Novo grupo</button>' +
        '</div>' +
        '<video id="azQrVideoPreview" playsinline muted autoplay style="display:none;width:100%;max-height:220px;border-radius:10px;background:#0D0D0D;border:1px solid rgba(197,168,105,0.35);object-fit:cover;"></video>' +
        '<div id="azQrStatusMsg" style="font:600 11px/1.35 system-ui,sans-serif;color:#9CA3AF;min-height:16px;">' +
          (hasDetector ? 'Toque em "Escanear QR" para abrir a c\u00E2mera ou use a galeria/entrada manual.' : 'Leitor de c\u00E2mera nativo indispon\u00EDvel. Use a galeria ou digite o c\u00F3digo abaixo.') +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<button type="button" id="azQrGalleryBtn" style="width:100%;padding:8px 10px;border-radius:8px;border:1px solid rgba(197,168,105,0.35);background:#0D0D0D;color:#C5A869;font:800 11px system-ui,sans-serif;cursor:pointer;">Ler imagem da galeria</button>' +
          '<input type="file" id="azQrGalleryInp" accept="image/*" style="display:none;" />' +
        '</div>' +
        '<div style="display:flex;gap:6px;">' +
          '<input id="azQrManualInp" type="text" placeholder="AZ-XXXX ou azimute://..." style="flex:1;min-width:0;padding:8px 10px;border-radius:8px;border:1px solid rgba(197,168,105,0.35);background:#0D0D0D;color:#F5F5F5;font:700 12px monospace;outline:none;" />' +
          '<button type="button" id="azQrManualSubmitBtn" style="padding:8px 12px;border-radius:8px;border:1px solid #C5A869;background:#C5A869;color:#0D0D0D;font:800 11px system-ui,sans-serif;cursor:pointer;flex-shrink:0;">Validar</button>' +
        '</div>' +
        '<div id="azQrConfirmBox" style="display:none;flex-direction:column;gap:6px;padding:10px;border-radius:10px;background:#0D0D0D;border:1px solid #C5A869;"></div>' +
      '</div>';

    document.body.appendChild(ov);

    ov.onclick = function (ev) {
      if (ev.target === ov) close();
    };
    const closeBtn = document.getElementById("azQrCloseBtn");
    if (closeBtn) closeBtn.onclick = close;

    const camBtn = document.getElementById("azQrOpenCamBtn");
    if (camBtn) camBtn.onclick = function () { startCameraScan(); };

    const manualInp = document.getElementById("azQrManualInp");
    const focusManualBtn = document.getElementById("azQrFocusManualBtn");
    if (focusManualBtn && manualInp) {
      focusManualBtn.onclick = function () {
        stopCamera();
        manualInp.focus();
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

    const galBtn = document.getElementById("azQrGalleryBtn");
    const galInp = document.getElementById("azQrGalleryInp");
    if (galBtn && galInp) {
      galBtn.onclick = function () { galInp.click(); };
      galInp.onchange = function () {
        const f = galInp.files && galInp.files[0];
        if (f) scanGalleryFile(f);
      };
    }

    const manualSubmitBtn = document.getElementById("azQrManualSubmitBtn");
    if (manualSubmitBtn && manualInp) {
      manualSubmitBtn.onclick = function () { showConfirmation(manualInp.value); };
      manualInp.onkeydown = function (ev) {
        if (ev.key === "Enter") {
          ev.preventDefault();
          showConfirmation(manualInp.value);
        }
      };
    }
  }

  global.AzQrModal = {
    open: open,
    close: close,
    parseQrPayload: parseQrPayload
  };
})(typeof window !== "undefined" ? window : globalThis);
