/* AZIMUTE — www/js/modules/ui/embedded-player-bridge.js
 * Janela Embutida Estilo Player (Mini / Meia Tela / Expandido + YouTube/Mapa/CSP Watchdog)
 * + Ponte unica WhatsApp (wa.me) & Chat Interno Criptografado (AzBridgeShare).
 */
(function (global) {
  "use strict";

  let currentOpts = { title: "Janela Tatica", url: "", textPayload: "", lat: null, lng: null, size: "mini" };
  let frameTimer = 0;
  let uiBound = false;

  const BLOCKED_FRAME_HOSTS = [
    "sids.mg.gov.br",
    "cnj.jus.br",
    "helios.policiamilitar.mg.gov.br",
    "chatgpt.com",
    "wa.me",
    "whatsapp.com",
    "consultaaparelhoimpedido.com.br"
  ];

  function toEmbedUrl(rawUrl) {
    const raw = String(rawUrl || "").trim();
    if (!raw) return { url: "", mode: "CARD", frameBlockedLikely: false };
    if (raw.startsWith("./") || raw.startsWith("/")) {
      return { url: raw, mode: "LOCAL", frameBlockedLikely: false };
    }
    try {
      const u = new URL(raw, (global.location && global.location.href) || "https://localhost");
      const host = String(u.hostname || "").toLowerCase();
      if (host.includes("youtube.com") || host.includes("youtu.be")) {
        let vid = "";
        if (host.includes("youtu.be")) {
          vid = u.pathname.replace(/^\/+/, "").split("/")[0];
        } else if (u.pathname.startsWith("/shorts/")) {
          vid = u.pathname.split("/")[2] || "";
        } else if (u.pathname.startsWith("/embed/")) {
          vid = u.pathname.split("/")[2] || "";
        } else {
          vid = u.searchParams.get("v") || "";
        }
        if (vid && /^[A-Za-z0-9_-]{6,20}$/.test(vid)) {
          return {
            url: "https://www.youtube-nocookie.com/embed/" + encodeURIComponent(vid) + "?rel=0&modestbranding=1",
            mode: "YOUTUBE",
            frameBlockedLikely: false
          };
        }
      }
      const blocked = BLOCKED_FRAME_HOSTS.some(function (h) { return host === h || host.endsWith("." + h); });
      return {
        url: u.href,
        mode: blocked ? "EXT_GUARD" : "WEB",
        frameBlockedLikely: blocked
      };
    } catch (_) {
      return { url: "", mode: "CARD", frameBlockedLikely: false };
    }
  }

  function formatPayloadText(payload) {
    const p = payload && typeof payload === "object" ? payload : { text: String(payload || "") };
    const lines = [];
    if (p.title) lines.push("[" + String(p.title).trim() + "]");
    if (p.text) lines.push(String(p.text).trim());
    if (p.url) lines.push(String(p.url).trim());
    if (Number.isFinite(Number(p.lat)) && Number.isFinite(Number(p.lng))) {
      const lat = Number(p.lat).toFixed(5);
      const lng = Number(p.lng).toFixed(5);
      lines.push("Coordenadas: " + lat + ", " + lng);
      lines.push("Mapa: https://maps.google.com/?q=" + lat + "," + lng);
    }
    return lines.filter(Boolean).join("\n").trim();
  }

  function openExternalWithOverlay(url) {
    const targetUrl = String(url || "").trim();
    if (!targetUrl) return false;
    try {
      const nat = global.AzNexos && global.AzNexos.native;
      if (nat && typeof nat.openExternalUrl === "function") {
        nat.openExternalUrl(targetUrl);
        return true;
      }
    } catch (_) {}
    try {
      global.open(targetUrl, "_blank", "noopener,noreferrer");
      return true;
    } catch (_) {
      return false;
    }
  }

  function sendToWhatsApp(payload) {
    const formatted = formatPayloadText(payload);
    if (!formatted) return false;
    const waUrl = "https://wa.me/?text=" + encodeURIComponent(formatted);
    openExternalWithOverlay(waUrl);
    if (typeof global.showToast === "function") global.showToast("Ponte WhatsApp pronta para envio.");
    return { ok: true, url: waUrl, text: formatted };
  }

  function sendToTeamChat(payload) {
    const doc = global.document;
    const formatted = formatPayloadText(payload);
    if (!formatted || !doc) return { ok: false, reason: "empty" };
    const lat = payload && Number.isFinite(Number(payload.lat)) ? Number(payload.lat) : null;
    const lng = payload && Number.isFinite(Number(payload.lng)) ? Number(payload.lng) : null;
    const modal = doc.getElementById("azWhatsappGroupModal");
    const inp = doc.getElementById("azWaMsgInput");
    const singleLine = formatted.replace(/\s*\n+\s*/g, " | ").slice(0, 140);
    if (inp) inp.value = singleLine;
    if (typeof global.azSendWaBridgeMessage === "function" && global.AzTac && global.AzTac.tac && global.AzTac.tac.roomCode) {
      const sentOk = global.azSendWaBridgeMessage(singleLine, lat, lng);
      if (sentOk) {
        if (modal) modal.style.display = "flex";
        return { ok: true, sentDirect: true, text: formatted };
      }
    }
    if (modal) {
      modal.style.display = "flex";
      const qraInp = doc.getElementById("azWaQraInput");
      if (qraInp) {
        try { qraInp.focus(); } catch (_) {}
      }
    }
    if (typeof global.showToast === "function") {
      global.showToast("Texto carregado no Chat da Equipe — conecte uma sala para enviar.");
    }
    return { ok: true, sentDirect: false, text: formatted };
  }

  function setSize(size) {
    const doc = global.document;
    const ovl = doc && doc.getElementById("azEmbeddedPlayerOverlay");
    if (!ovl) return;
    const clean = ["mini", "half", "full"].includes(size) ? size : "mini";
    currentOpts.size = clean;
    ovl.setAttribute("data-size", clean);
    if (clean !== "mini") {
      ovl.style.left = "";
      ovl.style.top = "";
      ovl.style.right = "";
      ovl.style.bottom = "";
    }
    const mapBtns = {
      mini: doc.getElementById("azPlayerSizeMiniBtn"),
      half: doc.getElementById("azPlayerSizeHalfBtn"),
      full: doc.getElementById("azPlayerSizeFullBtn")
    };
    Object.keys(mapBtns).forEach(function (k) {
      if (mapBtns[k]) mapBtns[k].classList.toggle("is-active", k === clean);
    });
  }

  function bindOverlayEvents() {
    const doc = global.document;
    if (!doc || uiBound) return;
    const ovl = doc.getElementById("azEmbeddedPlayerOverlay");
    if (!ovl) return;
    uiBound = true;

    doc.getElementById("azPlayerSizeMiniBtn")?.addEventListener("click", function () { setSize("mini"); });
    doc.getElementById("azPlayerSizeHalfBtn")?.addEventListener("click", function () { setSize("half"); });
    doc.getElementById("azPlayerSizeFullBtn")?.addEventListener("click", function () { setSize("full"); });
    doc.getElementById("azPlayerCloseBtn")?.addEventListener("click", close);

    const openExtAction = function () {
      const extUrl = currentOpts.rawUrl || currentOpts.url;
      if (extUrl) openExternalWithOverlay(extUrl);
      else if (typeof global.showToast === "function") global.showToast("Nenhuma URL externa definida.");
    };
    doc.getElementById("azPlayerOpenExtBtn")?.addEventListener("click", openExtAction);
    doc.getElementById("azPlayerBannerExtBtn")?.addEventListener("click", openExtAction);

    doc.getElementById("azPlayerLoadUrlBtn")?.addEventListener("click", function () {
      const inp = doc.getElementById("azPlayerQuickUrlInp");
      const val = String((inp && inp.value) || "").trim();
      if (!val) return;
      if (/^(https?:\/\/|\.\/|\/)/i.test(val) || /youtu\.?be/i.test(val)) {
        open({ url: val, title: "Link no Player", size: currentOpts.size });
      } else {
        open({ title: "Nota / Ponte", textPayload: val, size: currentOpts.size });
      }
    });

    doc.getElementById("azPlayerBridgeGroupBtn")?.addEventListener("click", function () {
      const customInp = String((doc.getElementById("azPlayerQuickUrlInp")?.value || "")).trim();
      sendToTeamChat({
        title: currentOpts.title,
        text: customInp || currentOpts.textPayload,
        url: currentOpts.rawUrl || currentOpts.url,
        lat: currentOpts.lat,
        lng: currentOpts.lng
      });
    });

    doc.getElementById("azPlayerBridgeWaBtn")?.addEventListener("click", function () {
      const customInp = String((doc.getElementById("azPlayerQuickUrlInp")?.value || "")).trim();
      sendToWhatsApp({
        title: currentOpts.title,
        text: customInp || currentOpts.textPayload,
        url: currentOpts.rawUrl || currentOpts.url,
        lat: currentOpts.lat,
        lng: currentOpts.lng
      });
    });

    // Drag em modo MINI
    const dragHead = doc.getElementById("azPlayerDragHead");
    if (dragHead) {
      let dragging = false, sx = 0, sy = 0, sl = 0, st = 0;
      dragHead.addEventListener("pointerdown", function (ev) {
        if (currentOpts.size !== "mini" || (ev.target && ev.target.closest("button"))) return;
        dragging = true;
        const r = ovl.getBoundingClientRect();
        sx = ev.clientX;
        sy = ev.clientY;
        sl = r.left;
        st = r.top;
        try { dragHead.setPointerCapture(ev.pointerId); } catch (_) {}
      });
      dragHead.addEventListener("pointermove", function (ev) {
        if (!dragging) return;
        const nx = Math.max(4, Math.min(global.innerWidth - ovl.offsetWidth - 4, sl + (ev.clientX - sx)));
        const ny = Math.max(4, Math.min(global.innerHeight - ovl.offsetHeight - 4, st + (ev.clientY - sy)));
        ovl.style.left = nx + "px";
        ovl.style.top = ny + "px";
        ovl.style.right = "auto";
        ovl.style.bottom = "auto";
      });
      const stopDrag = function () { dragging = false; };
      dragHead.addEventListener("pointerup", stopDrag);
      dragHead.addEventListener("pointercancel", stopDrag);
    }
  }

  async function ensureMounted() {
    const doc = global.document;
    if (!doc) return null;
    if (!doc.getElementById("azEmbeddedPlayerOverlay") && typeof global.azimuteLoadFragment === "function") {
      try { await global.azimuteLoadFragment("azEmbeddedPlayerMount"); } catch (_) {}
    }
    bindOverlayEvents();
    return doc.getElementById("azEmbeddedPlayerOverlay");
  }

  async function open(opts) {
    const params = opts && typeof opts === "object" ? opts : { url: String(opts || "") };
    const ovl = await ensureMounted();
    if (!ovl) return false;
    clearTimeout(frameTimer);

    const parsed = toEmbedUrl(params.url);
    currentOpts = {
      title: params.title || (parsed.mode === "YOUTUBE" ? "Instrucao em Video" : "Janela Embutida"),
      rawUrl: params.url || "",
      url: parsed.url || "",
      textPayload: params.textPayload || params.text || "",
      lat: Number.isFinite(Number(params.lat)) ? Number(params.lat) : null,
      lng: Number.isFinite(Number(params.lng)) ? Number(params.lng) : null,
      size: params.size || "mini"
    };

    const doc = global.document;
    const titleEl = doc.getElementById("azPlayerTitle");
    const badgeEl = doc.getElementById("azPlayerModeBadge");
    const frameEl = doc.getElementById("azEmbeddedPlayerFrame");
    const readerEl = doc.getElementById("azPlayerCardReader");
    const bannerEl = doc.getElementById("azPlayerFallbackBanner");

    if (titleEl) titleEl.textContent = currentOpts.title;
    if (badgeEl) badgeEl.textContent = params.badge || parsed.mode;
    if (bannerEl) bannerEl.style.display = parsed.frameBlockedLikely ? "flex" : "none";

    if (currentOpts.url && !parsed.frameBlockedLikely) {
      if (readerEl) readerEl.style.display = "none";
      if (frameEl) {
        frameEl.style.display = "block";
        frameEl.onload = function () { clearTimeout(frameTimer); };
        frameEl.src = currentOpts.url;
        if (parsed.mode === "WEB") {
          frameTimer = setTimeout(function () {
            if (bannerEl) bannerEl.style.display = "flex";
          }, 3500);
        }
      }
    } else {
      if (frameEl) {
        frameEl.style.display = "none";
        frameEl.removeAttribute("src");
      }
      if (readerEl) {
        readerEl.style.display = "block";
        readerEl.textContent = currentOpts.textPayload
          || formatPayloadText(currentOpts)
          || "Cole um link (YouTube, pagina local) ou digite texto abaixo para enviar ao Grupo ou WhatsApp.";
      }
    }

    setSize(currentOpts.size);
    ovl.classList.add("is-open");
    return true;
  }

  function openMapCrop(loc) {
    const p = loc || {};
    const lat = Number.isFinite(Number(p.lat)) ? Number(p.lat) : -19.9191;
    const lng = Number.isFinite(Number(p.lng)) ? Number(p.lng) : -43.9386;
    const label = p.label || "Recorte de Mapa";
    return open({
      title: "Recorte: " + label,
      badge: "MAPA",
      size: p.size || "half",
      lat: lat,
      lng: lng,
      textPayload: p.summary || (label + "\nLat: " + lat.toFixed(5) + " | Lng: " + lng.toFixed(5))
    });
  }

  function close() {
    clearTimeout(frameTimer);
    const doc = global.document;
    const ovl = doc && doc.getElementById("azEmbeddedPlayerOverlay");
    const frameEl = doc && doc.getElementById("azEmbeddedPlayerFrame");
    if (frameEl) {
      try { frameEl.src = "about:blank"; } catch (_) {}
      frameEl.style.display = "none";
    }
    if (ovl) ovl.classList.remove("is-open");
  }

  global.AzBridgeShare = {
    version: "1.0.0",
    formatPayloadText,
    sendToWhatsApp,
    sendToTeamChat,
    openExternalWithOverlay
  };

  global.AzEmbeddedPlayer = {
    version: "1.0.0",
    toEmbedUrl,
    open,
    openMapCrop,
    setSize,
    close
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = { AzEmbeddedPlayer: global.AzEmbeddedPlayer, AzBridgeShare: global.AzBridgeShare };
  }
})(typeof window !== "undefined" ? window : globalThis);
