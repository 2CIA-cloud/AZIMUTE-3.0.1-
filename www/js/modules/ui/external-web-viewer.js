/* AZIMUTE — Visor Integrado ("Tela de TV") em 4 Estagios + Custom Tabs / Janela Dedicada */
(function initAzimuteExternalWebViewer(global) {
  "use strict";

  const doc = global.document;
  if (!doc) return;

  const PREF_KEY = "az_ext_site_always_redirect_v1";
  const BLOCKED_CACHE_KEY = "az_ext_site_frame_blocked_v1";
  const STAGE_BY_TOOL_KEY = "az_visor_stage_by_tool_v1";
  const HOST_ATTR_SKIP = "data-az-skip-viewer";

  const STAGE_RATIOS = {
    1: 0.30, // Compacto
    2: 0.60, // Medio
    3: 0.90, // Amplo
    4: 1.00  // Tela cheia (oculta cabecalho/rodape temporariamente)
  };

  // Portais governamentais / SSO / anti-frame que exigem Custom Tab ou janela dedicada para login e CAPTCHA
  const KNOWN_FRAME_BLOCKED_HOSTS = new Set([
    "consultaaparelhoimpedido.com.br",
    "portalbnmp.cnj.jus.br",
    "api-sso.sids.mg.gov.br",
    "web.sids.mg.gov.br",
    "diao.sids.mg.gov.br",
    "helios.policiamilitar.mg.gov.br",
    "intranet.policiamilitar.mg.gov.br",
    "ementario.policiamilitar.mg.gov.br",
    "chatgpt.com",
    "chat.openai.com",
    "notebooklm.google.com",
    "notebook.google.com",
    "accounts.google.com"
  ]);

  if (!global.__azNativeWindowOpen && typeof global.open === "function") {
    global.__azNativeWindowOpen = global.open.bind(global);
  }

  let activeUrl = "";
  let activeTitle = "";
  let activeSiteKey = "";
  let activeToolKey = "default";
  let currentStage = 2;
  let lastNonFullscreenStage = 2;
  let loadSeq = 0;
  let winPos = { left: null, top: null };

  function isCapacitorNative() {
    return Boolean(global.Capacitor && (typeof global.Capacitor.isNativePlatform === "function" ? global.Capacitor.isNativePlatform() : global.Capacitor.isNative));
  }

  function normalizeSiteHost(rawUrl) {
    try {
      const u = new URL(String(rawUrl || "").trim(), global.location ? global.location.href : "https://azimute.local/");
      return String(u.host || u.hostname || "").replace(/^www\./i, "").toLowerCase();
    } catch (_) {
      return "";
    }
  }

  function resolveToolKey(rawUrl, cfg, siteKey) {
    const rawKey = (cfg && (cfg.toolId || cfg.title)) || siteKey || rawUrl || "visor";
    return String(rawKey)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "") || "visor";
  }

  function isMapOrNativeScheme(rawUrl) {
    const s = String(rawUrl || "").trim();
    if (!s || s === "#" || s.startsWith("javascript:") || s.startsWith("data:") || s.startsWith("blob:")) {
      return true;
    }
    if (/^(tel|mailto|sms|geo|google\.navigation|waze|maps|intent):/i.test(s)) {
      return true;
    }
    try {
      const u = new URL(s, global.location ? global.location.href : "https://azimute.local/");
      if (u.protocol !== "http:" && u.protocol !== "https:") return true;
      const h = (u.hostname || "").toLowerCase();
      const p = (u.pathname || "").toLowerCase();
      if (
        h === "waze.com" || h.endsWith(".waze.com") ||
        h === "maps.google.com" || h === "maps.app.goo.gl" ||
        h === "maps.apple.com" ||
        ((h === "google.com" || h === "www.google.com") && p.startsWith("/maps"))
      ) {
        return true;
      }
      if (global.location && u.origin === global.location.origin && !p.startsWith("/test-viewer")) {
        return true;
      }
    } catch (_) {
      return true;
    }
    return false;
  }

  function readJsonMap(key) {
    try {
      const parsed = JSON.parse(global.localStorage.getItem(key) || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (_) {}
    return {};
  }

  function writeJsonMap(key, mapObj) {
    try {
      global.localStorage.setItem(key, JSON.stringify(mapObj || {}));
    } catch (_) {}
  }

  function clampStage(st) {
    const n = Math.round(Number(st));
    if (n <= 1) return 1;
    if (n >= 4) return 4;
    return n;
  }

  function getSavedStageForTool(toolKey) {
    const k = String(toolKey || "visor").trim() || "visor";
    const map = readJsonMap(STAGE_BY_TOOL_KEY);
    return map[k] ? clampStage(map[k]) : 2;
  }

  function saveStageForTool(toolKey, stage) {
    const k = String(toolKey || "visor").trim() || "visor";
    const st = clampStage(stage);
    const map = readJsonMap(STAGE_BY_TOOL_KEY);
    map[k] = st;
    writeJsonMap(STAGE_BY_TOOL_KEY, map);
    return st;
  }

  function isAlwaysRedirect(rawUrlOrHost) {
    const key = rawUrlOrHost && !String(rawUrlOrHost).includes("://")
      ? String(rawUrlOrHost).replace(/^www\./i, "").toLowerCase().trim()
      : normalizeSiteHost(rawUrlOrHost);
    if (!key) return false;
    const map = readJsonMap(PREF_KEY);
    return map[key] === true;
  }

  function setAlwaysRedirect(rawUrlOrHost, enabled) {
    const key = rawUrlOrHost && !String(rawUrlOrHost).includes("://")
      ? String(rawUrlOrHost).replace(/^www\./i, "").toLowerCase().trim()
      : normalizeSiteHost(rawUrlOrHost);
    if (!key) return false;
    const map = readJsonMap(PREF_KEY);
    if (enabled) map[key] = true;
    else delete map[key];
    writeJsonMap(PREF_KEY, map);
    return true;
  }

  function clearSitePref(rawUrlOrHost) {
    return setAlwaysRedirect(rawUrlOrHost, false);
  }

  function listSavedRedirectSites() {
    const map = readJsonMap(PREF_KEY);
    return Object.keys(map).filter(function (k) { return map[k] === true; });
  }

  function markSiteFrameBlocked(siteKey) {
    if (!siteKey || /^(127\.0\.0\.1|localhost)(:\d+)?$/i.test(siteKey)) return;
    const map = readJsonMap(BLOCKED_CACHE_KEY);
    map[siteKey] = true;
    writeJsonMap(BLOCKED_CACHE_KEY, map);
  }

  function isKnownFrameBlockedSite(siteKey) {
    if (!siteKey) return false;
    if (KNOWN_FRAME_BLOCKED_HOSTS.has(siteKey)) return true;
    const cached = readJsonMap(BLOCKED_CACHE_KEY);
    return cached[siteKey] === true;
  }

  async function openExternally(url, opts) {
    const targetUrl = String(url || "").trim();
    if (!targetUrl) return false;
    const o = opts || {};
    try {
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openExternalUrl === "function") {
        const res = await global.AzNexos.native.openExternalUrl(targetUrl, { useCustomTab: o.useCustomTab !== false });
        if (res && res.ok) return true;
      }
    } catch (_) {}
    try {
      const opener = global.__azNativeWindowOpen || global.open;
      if (typeof opener === "function") {
        opener.call(global, targetUrl, "_blank", "noopener,noreferrer");
        return true;
      }
    } catch (_) {}
    return false;
  }

  function clampViewerPosition(left, top, w, h) {
    const vw = global.innerWidth || doc.documentElement.clientWidth || 390;
    const vh = global.innerHeight || doc.documentElement.clientHeight || 844;
    const maxL = Math.max(4, vw - w - 4);
    const maxT = Math.max(4, vh - h - 4);
    return {
      left: Math.min(Math.max(4, Math.round(left)), maxL),
      top: Math.min(Math.max(4, Math.round(top)), maxT)
    };
  }

  function buildExpandSvgMarkup(isFull) {
    return isFull
      ? '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>'
      : '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>';
  }

  function syncTvButtonsUi() {
    const isFull = currentStage === 4;
    const viewer = doc.getElementById("azInternalWebViewerModal");
    if (viewer) {
      viewer.classList.toggle("is-maximized", isFull);
      viewer.classList.toggle("is-compact", currentStage === 1);
      viewer.setAttribute("data-tv-stage", String(currentStage));
    }
    if (doc.body) {
      doc.body.classList.toggle("az-tv-visor-fullscreen", Boolean(viewer && viewer.style.display === "block" && isFull));
    }
    const topBtn = doc.getElementById("azWebViewerCornerExpandTopBtn");
    const botBtn = doc.getElementById("azWebViewerCornerExpandBottomBtn");
    const topSvg = doc.getElementById("azWebViewerCornerExpandTopSvg");
    const botSvg = doc.getElementById("azWebViewerCornerExpandBottomSvg");
    const downBtn = doc.getElementById("azWebViewerStageDownBtn");
    const upBtn = doc.getElementById("azWebViewerStageUpBtn");
    const svgInner = buildExpandSvgMarkup(isFull);
    if (topSvg) topSvg.innerHTML = svgInner;
    if (botSvg) botSvg.innerHTML = svgInner;
    if (topBtn) topBtn.setAttribute("aria-pressed", isFull ? "true" : "false");
    if (botBtn) botBtn.setAttribute("aria-pressed", isFull ? "true" : "false");
    if (downBtn) {
      downBtn.disabled = currentStage <= 1;
      downBtn.style.opacity = currentStage <= 1 ? "0.45" : "1";
    }
    if (upBtn) {
      upBtn.disabled = currentStage >= 4;
      upBtn.style.opacity = currentStage >= 4 ? "0.45" : "1";
    }
  }

  function applyViewerGeometry() {
    const viewer = doc.getElementById("azInternalWebViewerModal");
    const card = doc.getElementById("azWebViewerCard");
    if (!viewer || !card) return;
    const vw = global.innerWidth || doc.documentElement.clientWidth || 390;
    const vh = global.innerHeight || doc.documentElement.clientHeight || 844;
    const stage = clampStage(currentStage);
    const ratio = STAGE_RATIOS[stage] || 0.60;

    if (stage === 4) {
      viewer.style.pointerEvents = "auto";
      viewer.style.background = "rgba(1,1,1,0.96)";
      card.style.left = "0px";
      card.style.top = "0px";
      card.style.width = "100vw";
      card.style.height = "100dvh";
      card.style.maxWidth = "100vw";
      card.style.maxHeight = "100dvh";
      card.style.borderRadius = "0px";
      syncTvButtonsUi();
      return;
    }

    // Estagios 1..3 mantem a tela ao redor clicavel para conferir/copiar dados
    viewer.style.pointerEvents = "none";
    viewer.style.background = "transparent";

    const ww = stage === 3
      ? Math.min(1120, Math.round(vw * 0.94))
      : Math.min(stage === 1 ? 680 : 820, vw - 16);
    const wh = Math.max(stage === 1 ? 186 : 260, Math.round(vh * ratio));

    if (winPos.left === null || winPos.top === null || stage === 3) {
      winPos.left = Math.round((vw - ww) * 0.5);
      winPos.top = stage === 1
        ? 12
        : Math.max(8, Math.round((vh - wh) * 0.5));
    }
    const clamped = clampViewerPosition(winPos.left, winPos.top, ww, wh);
    winPos.left = clamped.left;
    winPos.top = clamped.top;
    card.style.left = clamped.left + "px";
    card.style.top = clamped.top + "px";
    card.style.width = ww + "px";
    card.style.height = wh + "px";
    card.style.maxWidth = "calc(100vw - 8px)";
    card.style.maxHeight = "calc(100dvh - 8px)";
    card.style.borderRadius = "14px";
    syncTvButtonsUi();
  }

  function bindViewerDrag() {
    const head = doc.getElementById("azWebViewerHead");
    const card = doc.getElementById("azWebViewerCard");
    const viewer = doc.getElementById("azInternalWebViewerModal");
    if (!head || !card || !viewer || head._azDragBound) return;
    head._azDragBound = true;

    let dragging = false;
    let startX = 0, startY = 0, origL = 0, origT = 0;

    head.addEventListener("pointerdown", function (ev) {
      if (currentStage === 4) return;
      if (ev.target && ev.target.closest && ev.target.closest("button")) return;
      dragging = true;
      startX = ev.clientX;
      startY = ev.clientY;
      const r = card.getBoundingClientRect();
      origL = r.left;
      origT = r.top;
      if (typeof head.setPointerCapture === "function") {
        try { head.setPointerCapture(ev.pointerId); } catch (_) {}
      }
      ev.preventDefault();
    });

    head.addEventListener("pointermove", function (ev) {
      if (!dragging) return;
      const r = card.getBoundingClientRect();
      const clamped = clampViewerPosition(origL + (ev.clientX - startX), origT + (ev.clientY - startY), r.width || 280, r.height || 190);
      winPos.left = clamped.left;
      winPos.top = clamped.top;
      card.style.left = clamped.left + "px";
      card.style.top = clamped.top + "px";
    });

    const stopDrag = function () { dragging = false; };
    head.addEventListener("pointerup", stopDrag);
    head.addEventListener("pointercancel", stopDrag);
  }

  function ensureViewerDom() {
    if (!doc || typeof doc.createElement !== "function") return null;
    let viewer = doc.getElementById("azInternalWebViewerModal");
    if (!viewer) {
      viewer = doc.createElement("div");
      viewer.id = "azInternalWebViewerModal";
      viewer.setAttribute("role", "dialog");
      viewer.setAttribute("aria-modal", "false");
      viewer.setAttribute("aria-labelledby", "azWebViewerTitle");
      viewer.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);pointer-events:none;font-family:'JetBrains Mono',ui-monospace,monospace;";
      // Botoes exclusivamente vetoriais SVG em caqui (#C5A869), zero numeros ou porcentagens visiveis
      viewer.innerHTML = [
        '<div id="azWebViewerCard" style="pointer-events:auto;position:fixed;background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 48px rgba(0,0,0,0.92);">',
          '<div id="azWebViewerHead" title="Arraste para mover o visor" style="background:#161616;border-bottom:1px solid #C5A869;padding:5px 7px;display:flex;align-items:center;justify-content:space-between;gap:6px;flex-shrink:0;cursor:move;touch-action:none;user-select:none;">',
            '<div style="min-width:0;flex:1;display:flex;align-items:center;gap:6px;">',
              '<button type="button" id="azWebViewerCornerExpandTopBtn" aria-label="Expandir ou recolher visor" aria-pressed="false" style="min-height:44px;min-width:44px;border-radius:9px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;flex-shrink:0;">',
                '<svg id="azWebViewerCornerExpandTopSvg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + buildExpandSvgMarkup(false) + '</svg>',
              '</button>',
              '<div style="min-width:0;flex:1;">',
                '<div id="azWebViewerTitle" style="font-size:11px;font-weight:800;color:#F2F0EA;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">VISOR INTEGRADO</div>',
                '<div id="azWebViewerDomain" style="font-size:9.5px;color:#C5A869;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">--</div>',
              '</div>',
            '</div>',
            '<div style="display:flex;align-items:center;gap:4px;flex-shrink:0;">',
              '<button type="button" id="azWebViewerStageDownBtn" aria-label="Reduzir visor" style="min-height:44px;min-width:44px;border-radius:9px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">',
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/></svg>',
              '</button>',
              '<button type="button" id="azWebViewerStageUpBtn" aria-label="Aumentar visor" style="min-height:44px;min-width:44px;border-radius:9px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">',
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
              '</button>',
              '<button type="button" id="azWebViewerExtBtn" aria-label="Abrir em janela dedicada" title="Abrir em janela dedicada / Custom Tab" style="min-height:44px;min-width:44px;border-radius:9px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">',
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
              '</button>',
              '<button type="button" id="azWebViewerCloseBtn" aria-label="Fechar visor integrado" style="min-height:44px;min-width:44px;border-radius:9px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">',
                '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
              '</button>',
            '</div>',
          '</div>',
          '<div id="azWebViewerFrameWrap" style="position:relative;flex:1;background:#0D0D0D;overflow:hidden;">',
            '<div id="azWebViewerLoadingMask" style="display:flex;position:absolute;inset:0;background:#0D0D0D;align-items:center;justify-content:center;color:#C5A869;font-size:11px;font-weight:800;letter-spacing:0.08em;z-index:2;pointer-events:none;">CARREGANDO VISOR...</div>',
            '<div id="azWebViewerBlockedBanner" style="display:none;position:absolute;inset:12px;z-index:4;background:rgba(13,13,13,0.96);border:1.5px solid #C5A869;border-radius:12px;padding:16px;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:10px;">',
              '<div style="font-size:11px;font-weight:900;color:#C5A869;letter-spacing:0.06em;text-transform:uppercase;">Aviso de Seguranca do Portal (X-Frame-Options)</div>',
              '<p id="azWebViewerBlockedMsg" style="margin:0;max-width:380px;font-size:11.5px;color:#E5E7EB;line-height:1.45;">O portal de destino bloqueia exibicao em quadro embutido neste navegador. Voce pode tentar recarregar no visor ou abrir em uma janela auxiliar mantendo sua sessao e CAPTCHA.</p>',
              '<div style="display:flex;flex-wrap:wrap;justify-content:center;gap:8px;">',
                '<button type="button" id="azWebViewerRetryFrameBtn" style="min-height:40px;padding:6px 12px;border-radius:8px;background:#161616;border:1px solid #C5A869;color:#E2CE99;font-size:11px;font-weight:800;cursor:pointer;">Tentar no Visor</button>',
                '<button type="button" id="azWebViewerAuxBtn" style="min-height:40px;padding:6px 14px;border-radius:8px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:11px;font-weight:900;cursor:pointer;">Abrir em Janela Auxiliar</button>',
              '</div>',
            '</div>',
            '<iframe id="azWebViewerFrame" sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-downloads" sandbox="allow-forms allow-modals allow-popups allow-popups-to-escape-sandbox allow-same-origin allow-scripts allow-downloads" title="Conteudo Externo AZIMUTE" style="width:100%;height:100%;border:0;background:#0D0D0D;display:block;" referrerpolicy="no-referrer-when-downgrade" allow="geolocation; camera; clipboard-read; clipboard-write"></iframe>',
            '<button type="button" id="azWebViewerCornerExpandBottomBtn" aria-label="Expandir ou recolher visor" aria-pressed="false" style="position:absolute;right:8px;bottom:8px;z-index:5;min-height:44px;min-width:44px;border-radius:9px;background:#0D0D0D;border:1.5px solid #C5A869;color:#C5A869;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;box-shadow:0 4px 12px rgba(0,0,0,0.75);">',
              '<svg id="azWebViewerCornerExpandBottomSvg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#C5A869" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + buildExpandSvgMarkup(false) + '</svg>',
            '</button>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(viewer);

      doc.getElementById("azWebViewerCloseBtn").addEventListener("click", closeInternalViewer);
      doc.getElementById("azWebViewerStageDownBtn").addEventListener("click", function () { stepViewerStage(-1); });
      doc.getElementById("azWebViewerStageUpBtn").addEventListener("click", function () { stepViewerStage(1); });
      doc.getElementById("azWebViewerCornerExpandTopBtn").addEventListener("click", toggleViewerCornerExpand);
      doc.getElementById("azWebViewerCornerExpandBottomBtn").addEventListener("click", toggleViewerCornerExpand);
      doc.getElementById("azWebViewerExtBtn").addEventListener("click", function () {
        const cur = activeUrl;
        openExternally(cur, { useCustomTab: true });
      });
      doc.getElementById("azWebViewerAuxBtn").addEventListener("click", function () { const b = doc.getElementById("azWebViewerBlockedBanner"); if (b) b.style.display = "none"; if (currentStage < 3) { currentStage = 3; applyViewerGeometry(); } });
      });
      doc.getElementById("azWebViewerRetryFrameBtn").addEventListener("click", function () {
        const ban = doc.getElementById("azWebViewerBlockedBanner");
        const frm = doc.getElementById("azWebViewerFrame");
        if (ban) ban.style.display = "none";
        if (frm && activeUrl) frm.setAttribute("src", activeUrl);
      });

      const frame = doc.getElementById("azWebViewerFrame");
      frame.addEventListener("error", function () {
        if (!activeUrl || viewer.style.display === "none") return;
        markSiteFrameBlocked(activeSiteKey);
        const mask = doc.getElementById("azWebViewerLoadingMask");
        const ban = doc.getElementById("azWebViewerBlockedBanner");
        if (mask) mask.style.display = "none";
        if (ban) ban.style.display = "flex";
      });
      frame.addEventListener("load", function () {
        if (!activeUrl || viewer.style.display === "none") return;
        const curSrc = frame.getAttribute("src") || "";
        if (!curSrc || curSrc === "about:blank") return;
        const mask = doc.getElementById("azWebViewerLoadingMask");
        let blockedByBlankOrErrorDoc = false;
        try {
          const fDoc = frame.contentDocument;
          if (fDoc) {
            const docUrl = String(fDoc.URL || "");
            const bodyTxt = fDoc.body ? String(fDoc.body.innerText || "").trim() : "";
            const bodyHtml = fDoc.body ? String(fDoc.body.innerHTML || "").trim() : "";
            if (
              docUrl === "about:blank" ||
              docUrl.startsWith("chrome-error://") ||
              (!bodyHtml && !bodyTxt && !(fDoc.head && fDoc.head.innerHTML.trim()))
            ) {
              blockedByBlankOrErrorDoc = true;
            }
          }
        } catch (_) {}
        if (mask) mask.style.display = "none";
        if (blockedByBlankOrErrorDoc) {
          markSiteFrameBlocked(activeSiteKey);
          const ban = doc.getElementById("azWebViewerBlockedBanner");
          if (ban) ban.style.display = "flex";
        }
      });

      bindViewerDrag();
      global.addEventListener("resize", applyViewerGeometry);
    }
    return viewer;
  }

  function ensureRedirectDom() {
    if (!doc || typeof doc.createElement !== "function") return null;
    let modal = doc.getElementById("azRedirectNoticeModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azRedirectNoticeModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "azRedirectModalTitle");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:var(--az-z-modal-mid,100085);background:rgba(1,1,1,0.94);align-items:center;justify-content:center;padding:max(16px,var(--az-safe-top,0px)) max(16px,var(--az-safe-right,0px)) max(16px,var(--az-safe-bottom,0px)) max(16px,var(--az-safe-left,0px));font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:460px;background:#161616;border:2px solid #C5A869;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 42px rgba(0,0,0,0.95);color:#F2F0EA;">',
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #2A2820;padding-bottom:10px;">',
            '<div>',
              '<div style="font-size:10px;font-weight:800;color:#C5A869;letter-spacing:0.6px;text-transform:uppercase;">Abertura Compativel (Login / CAPTCHA)</div>',
              '<h3 id="azRedirectModalTitle" style="margin:2px 0 0;font-size:15px;font-weight:900;color:#FFFFFF;">Você será redirecionado</h3>',
            '</div>',
            '<button type="button" id="azRedirectCloseXBtn" aria-label="Cancelar" style="min-width:44px;min-height:44px;border-radius:9px;background:#0D0D0D;border:1px solid #2A2820;color:#D1D5DB;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div style="background:#0D0D0D;border:1px solid #C5A869;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:4px;">',
            '<span style="font-size:10px;color:#9A968B;text-transform:uppercase;">Site de destino</span>',
            '<strong id="azRedirectSiteLabel" style="font-size:12.5px;color:#C5A869;word-break:break-all;">--</strong>',
            '<span id="azRedirectUrlPreview" style="font-size:10px;color:#B0ACA1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">--</span>',
          '</div>',
          '<p style="margin:0;font-size:11.5px;color:#D6D3C9;line-height:1.45;">Este portal exige abertura em Custom Tab / janela dedicada para concluir login e CAPTCHA sem tela branca.</p>',
          '<label for="azRedirectAlwaysChk" style="min-height:44px;background:#0D0D0D;border:1px solid #2A2820;border-radius:10px;padding:8px 12px;display:flex;align-items:center;gap:10px;cursor:pointer;user-select:none;">',
            '<input type="checkbox" id="azRedirectAlwaysChk" style="width:20px;height:20px;accent-color:#C5A869;background:#161616;border:1px solid #C5A869;flex-shrink:0;cursor:pointer;">',
            '<span style="display:flex;flex-direction:column;gap:2px;">',
              '<strong style="font-size:12px;color:#F2F0EA;">Sempre redirecionar</strong>',
              '<span id="azRedirectScopeHint" style="font-size:10px;color:#9A968B;">Aplicar somente para este site</span>',
            '</span>',
          '</label>',
          '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;padding-top:2px;">',
            '<button type="button" id="azRedirectCancelBtn" style="min-height:44px;border-radius:10px;background:#0D0D0D;border:1px solid #3A362C;color:#E5E7EB;font-size:12px;font-weight:800;cursor:pointer;">Cancelar</button>',
            '<button type="button" id="azRedirectConfirmBtn" style="min-height:44px;border-radius:10px;background:#C5A869;border:1px solid #C5A869;color:#010101;font-size:12px;font-weight:900;cursor:pointer;">Continuar</button>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(modal);

      doc.getElementById("azRedirectCloseXBtn").addEventListener("click", closeRedirectPrompt);
      doc.getElementById("azRedirectCancelBtn").addEventListener("click", closeRedirectPrompt);
      doc.getElementById("azRedirectConfirmBtn").addEventListener("click", function () {
        const chk = doc.getElementById("azRedirectAlwaysChk");
        const target = activeUrl;
        const hostKey = activeSiteKey;
        if (chk && chk.checked && hostKey) {
          setAlwaysRedirect(hostKey, true);
        }
        closeRedirectPrompt();
        openExternally(target, { useCustomTab: true });
      });
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal) closeRedirectPrompt();
      });
    }
    return modal;
  }

  function setViewerStage(stageNum, opts) {
    const o = opts || {};
    const nextStage = clampStage(stageNum);
    if (nextStage < 4) {
      lastNonFullscreenStage = nextStage;
    } else if (currentStage < 4) {
      lastNonFullscreenStage = currentStage;
    }
    currentStage = nextStage;
    if (o.persist !== false) {
      saveStageForTool(activeToolKey, currentStage);
    }
    if (ensureViewerDom()) {
      applyViewerGeometry();
    }
    return currentStage;
  }

  function stepViewerStage(delta) {
    const d = Number(delta) || 0;
    const target = clampStage(currentStage + d);
    return setViewerStage(target, { persist: true });
  }

  function toggleViewerCornerExpand() {
    if (currentStage === 4) {
      return setViewerStage(lastNonFullscreenStage < 4 ? lastNonFullscreenStage : 2, { persist: true });
    }
    lastNonFullscreenStage = currentStage;
    return setViewerStage(4, { persist: true });
  }

  function setViewerMinimized(min) {
    return setViewerStage(min ? 1 : 2, { persist: true });
  }

  function toggleViewerMinimized() {
    return setViewerStage(currentStage === 1 ? 2 : 1, { persist: true });
  }

  function setViewerMaximized(max) {
    if (max) {
      if (currentStage < 4) lastNonFullscreenStage = currentStage;
      return setViewerStage(4, { persist: true });
    }
    return setViewerStage(lastNonFullscreenStage < 4 ? lastNonFullscreenStage : 2, { persist: true });
  }

  function toggleViewerMaximized() {
    return toggleViewerCornerExpand();
  }

  function isViewerOpen() {
    const viewer = doc.getElementById("azInternalWebViewerModal");
    return Boolean(viewer && viewer.style.display === "block" && viewer.classList.contains("is-open"));
  }

  function closeInternalViewer() {
    loadSeq += 1;
    if (doc.body) doc.body.classList.remove("az-tv-visor-fullscreen");
    const viewer = doc.getElementById("azInternalWebViewerModal");
    if (!viewer) return;
    viewer.style.display = "none";
    viewer.classList.remove("is-open", "is-maximized", "is-compact");
    const mask = doc.getElementById("azWebViewerLoadingMask");
    if (mask) mask.style.display = "flex";
    const frame = doc.getElementById("azWebViewerFrame");
    if (frame) {
      try { frame.setAttribute("src", "about:blank"); } catch (_) {}
    }
  }

  function openRedirectPrompt(url, title) {
    const targetUrl = String(url || "").trim();
    if (!targetUrl) return;
    const siteKey = normalizeSiteHost(targetUrl);
    activeUrl = targetUrl;
    activeTitle = String(title || siteKey || "Link Externo").trim();
    activeSiteKey = siteKey;

    const modal = ensureRedirectDom();
    if (!modal) {
      openExternally(targetUrl, { useCustomTab: true });
      return;
    }
    const siteEl = doc.getElementById("azRedirectSiteLabel");
    const urlEl = doc.getElementById("azRedirectUrlPreview");
    const chk = doc.getElementById("azRedirectAlwaysChk");
    const hint = doc.getElementById("azRedirectScopeHint");

    if (siteEl) siteEl.textContent = siteKey || targetUrl;
    if (urlEl) urlEl.textContent = targetUrl;
    if (chk) chk.checked = false;
    if (hint) hint.textContent = siteKey ? ("Aplicar somente para: " + siteKey) : "Aplicar somente para este site";

    modal.style.display = "flex";
    modal.classList.add("is-open");
  }

  function closeRedirectPrompt() {
    const modal = doc.getElementById("azRedirectNoticeModal");
    if (!modal) return;
    modal.style.display = "none";
    modal.classList.remove("is-open");
  }

  async function detectIfOriginBlocksFraming(url, seqId, siteKey) {
    const targetUrl = String(url || "").trim();
    if (!targetUrl || seqId !== loadSeq) return false;

    try {
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.probeExternalUrl === "function") {
        const res = await global.AzNexos.native.probeExternalUrl(targetUrl);
        if (seqId !== loadSeq) return false;
        if (res && res.ok && res.blocked) {
          markSiteFrameBlocked(siteKey);
          return true;
        }
      }
    } catch (_) {}

    try {
      const parsed = new URL(targetUrl, global.location ? global.location.href : "https://azimute.local/");
      if (global.location && parsed.origin === global.location.origin && typeof global.fetch === "function") {
        const headRes = await global.fetch(parsed.href, { method: "HEAD", cache: "no-store" });
        if (seqId !== loadSeq) return false;
        const xfo = String(headRes.headers.get("x-frame-options") || "").toLowerCase();
        const csp = String(headRes.headers.get("content-security-policy") || "").toLowerCase();
        if (xfo.includes("deny") || xfo.includes("sameorigin") && parsed.origin !== global.location.origin) return true;
        if (csp.includes("frame-ancestors")) {
          const match = csp.match(/frame-ancestors([^;]+)/);
          const dir = match ? match[1] : "";
          if (dir.includes("'none'")) return true;
        }
      }
    } catch (_) {}

    return false;
  }

  async function openUrl(url, opts) {
    const raw = String(url || "").trim();
    if (!raw) return false;
    const cfg = opts || {};
    const siteKey = normalizeSiteHost(raw);
    const toolKey = resolveToolKey(raw, cfg, siteKey);

    // No APK Android, usa WebView integrada dentro da tela do AZIMUTE com suporte total ao CAPTCHA humano interativo
    const nat = global.Capacitor && global.Capacitor.Plugins && global.Capacitor.Plugins.AzimuteNative;
    if (isCapacitorNative() && nat && typeof nat.openInAppWebView === "function" && !cfg.forceRedirectNotice) {
      activeUrl = raw;
      activeTitle = String(cfg.title || siteKey || "VISOR INTEGRADO").trim();
      activeSiteKey = siteKey;
      activeToolKey = toolKey;
      try {
        const res = await nat.openInAppWebView({ url: raw, title: activeTitle });
        if (res && res.ok) {
          return { redirected: false, viewerOpen: true, inAppWebView: true, toolKey: activeToolKey, siteKey: siteKey };
        }
      } catch (_) {}
    }

    if (!cfg.forceRedirectNotice && !cfg.preferInternalTv && siteKey && isAlwaysRedirect(siteKey)) {
      await openExternally(raw, { useCustomTab: true });
      return { redirected: true, skippedNotice: true, siteKey: siteKey };
    }

    if (cfg.forceRedirectNotice) {
      openRedirectPrompt(raw, cfg.title || siteKey);
      return { redirected: false, promptShown: true, siteKey: siteKey };
    }

    const viewer = ensureViewerDom();
    const titleEl = doc.getElementById("azWebViewerTitle");
    const domEl = doc.getElementById("azWebViewerDomain");
    const frame = doc.getElementById("azWebViewerFrame");
    const mask = doc.getElementById("azWebViewerLoadingMask");
    const blockedBanner = doc.getElementById("azWebViewerBlockedBanner");

    loadSeq += 1;
    const mySeq = loadSeq;
    activeUrl = raw;
    activeTitle = String(cfg.title || siteKey || "VISOR INTEGRADO").trim();
    activeSiteKey = siteKey;
    activeToolKey = toolKey;

    if (titleEl) titleEl.textContent = activeTitle;
    if (domEl) domEl.textContent = siteKey || raw;
    if (mask) mask.style.display = "flex";
    if (blockedBanner) blockedBanner.style.display = "none";

    winPos = { left: null, top: null };
    const initialStage = cfg.stage ? clampStage(cfg.stage) : (cfg.maximized ? 4 : getSavedStageForTool(toolKey));
    currentStage = initialStage;
    if (initialStage < 4) lastNonFullscreenStage = initialStage;

    viewer.style.display = "block";
    viewer.classList.add("is-open");
    applyViewerGeometry();

    if (frame) {
      frame.setAttribute("src", raw);
      setTimeout(function () {
        if (mySeq === loadSeq && mask) mask.style.display = "none";
      }, 1800);
    }

    const blocked = await detectIfOriginBlocksFraming(raw, mySeq, siteKey);
    if (blocked && mySeq === loadSeq && viewer.style.display !== "none") {
      if (mask) mask.style.display = "none";
      if (blockedBanner) blockedBanner.style.display = "flex";
      return { redirected: false, viewerOpen: true, blockedHintVisible: true, siteKey: siteKey };
    }

    return { redirected: false, viewerOpen: true, stage: currentStage, toolKey: activeToolKey, siteKey: siteKey };
  }

  doc.addEventListener("click", function (ev) {
    if (!ev || ev.defaultPrevented) return;
    if (ev.button && ev.button !== 0) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const anchor = ev.target && ev.target.closest ? ev.target.closest("a[href]") : null;
    if (!anchor) return;
    if (anchor.hasAttribute(HOST_ATTR_SKIP) || anchor.hasAttribute("download")) return;
    const rawHref = anchor.getAttribute("href") || "";
    if (!rawHref || isMapOrNativeScheme(rawHref)) return;

    const targetAttr = String(anchor.getAttribute("target") || "").toLowerCase();
    let isCrossOrigin = false;
    try {
      const parsed = new URL(anchor.href, global.location ? global.location.href : "https://azimute.local/");
      isCrossOrigin = Boolean(global.location && parsed.origin !== global.location.origin);
    } catch (_) {}

    if (!isCrossOrigin && targetAttr !== "_blank") return;

    ev.preventDefault();
    ev.stopPropagation();

    const lblNode = anchor.querySelector("h3, strong, span");
    const title = (anchor.getAttribute("data-az-viewer-title") || (lblNode ? lblNode.textContent : anchor.textContent) || "").replace(/\s+/g, " ").trim();
    const toolId = anchor.getAttribute("data-az-tool-id") || "";
    openUrl(anchor.href, { title: title, toolId: toolId });
  }, true);

  function closeAnyModalOnBack() {
    const notice = doc.getElementById("azRedirectNoticeModal");
    if (notice && notice.style.display !== "none" && notice.classList.contains("is-open")) {
      closeRedirectPrompt();
      return true;
    }
    const viewer = doc.getElementById("azInternalWebViewerModal");
    if (viewer && viewer.style.display !== "none" && viewer.classList.contains("is-open")) {
      closeInternalViewer();
      return true;
    }
    return false;
  }

  global.AzExternalViewer = {
    openUrl: openUrl,
    openRedirectPrompt: openRedirectPrompt,
    closeRedirectPrompt: closeRedirectPrompt,
    closeInternalViewer: closeInternalViewer,
    isViewerOpen: isViewerOpen,
    setViewerStage: setViewerStage,
    stepViewerStage: stepViewerStage,
    getViewerStage: function () { return currentStage; },
    getSavedStageForTool: getSavedStageForTool,
    toggleViewerCornerExpand: toggleViewerCornerExpand,
    toggleViewerMaximized: toggleViewerMaximized,
    setViewerMaximized: setViewerMaximized,
    toggleViewerMinimized: toggleViewerMinimized,
    setViewerMinimized: setViewerMinimized,
    isAlwaysRedirect: isAlwaysRedirect,
    setAlwaysRedirect: setAlwaysRedirect,
    clearSitePref: clearSitePref,
    listSavedRedirectSites: listSavedRedirectSites,
    normalizeSiteHost: normalizeSiteHost,
    isMapOrNativeScheme: isMapOrNativeScheme,
    isKnownFrameBlockedSite: isKnownFrameBlockedSite,
    openExternally: openExternally,
    closeAnyModalOnBack: closeAnyModalOnBack
  };
  global.azOpenExternalUrl = openUrl;
})(window);
