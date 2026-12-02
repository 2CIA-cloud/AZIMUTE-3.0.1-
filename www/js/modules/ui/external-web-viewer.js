/* AZIMUTE — Visor Interno Ampliável + Aviso de Redirecionamento por Site/Domínio */
(function initAzimuteExternalWebViewer(global) {
  "use strict";

  const doc = global.document;
  if (!doc) return;

  const PREF_KEY = "az_ext_site_always_redirect_v1";
  const HOST_ATTR_SKIP = "data-az-skip-viewer";

  if (!global.__azNativeWindowOpen && typeof global.open === "function") {
    global.__azNativeWindowOpen = global.open.bind(global);
  }

  let activeUrl = "";
  let activeTitle = "";
  let activeSiteKey = "";
  let loadSeq = 0;

  function normalizeSiteHost(rawUrl) {
    try {
      const u = new URL(String(rawUrl || "").trim(), global.location ? global.location.href : "https://azimute.local/");
      return String(u.host || u.hostname || "").replace(/^www\./i, "").toLowerCase();
    } catch (_) {
      return "";
    }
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

  function getAlwaysRedirectMap() {
    try {
      const parsed = JSON.parse(global.localStorage.getItem(PREF_KEY) || "{}");
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) return parsed;
    } catch (_) {}
    return {};
  }

  function saveAlwaysRedirectMap(mapObj) {
    try {
      global.localStorage.setItem(PREF_KEY, JSON.stringify(mapObj || {}));
    } catch (_) {}
  }

  function isAlwaysRedirect(rawUrlOrHost) {
    const key = rawUrlOrHost && !String(rawUrlOrHost).includes("://")
      ? String(rawUrlOrHost).replace(/^www\./i, "").toLowerCase().trim()
      : normalizeSiteHost(rawUrlOrHost);
    if (!key) return false;
    const map = getAlwaysRedirectMap();
    return map[key] === true;
  }

  function setAlwaysRedirect(rawUrlOrHost, enabled) {
    const key = rawUrlOrHost && !String(rawUrlOrHost).includes("://")
      ? String(rawUrlOrHost).replace(/^www\./i, "").toLowerCase().trim()
      : normalizeSiteHost(rawUrlOrHost);
    if (!key) return false;
    const map = getAlwaysRedirectMap();
    if (enabled) {
      map[key] = true;
    } else {
      delete map[key];
    }
    saveAlwaysRedirectMap(map);
    return true;
  }

  function clearSitePref(rawUrlOrHost) {
    return setAlwaysRedirect(rawUrlOrHost, false);
  }

  function listSavedRedirectSites() {
    const map = getAlwaysRedirectMap();
    return Object.keys(map).filter(function (k) { return map[k] === true; });
  }

  async function openExternally(url) {
    const targetUrl = String(url || "").trim();
    if (!targetUrl) return false;
    try {
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.openExternalUrl === "function") {
        const res = await global.AzNexos.native.openExternalUrl(targetUrl);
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

  function ensureViewerDom() {
    let viewer = doc.getElementById("azInternalWebViewerModal");
    if (!viewer) {
      viewer = doc.createElement("div");
      viewer.id = "azInternalWebViewerModal";
      viewer.setAttribute("role", "dialog");
      viewer.setAttribute("aria-modal", "true");
      viewer.setAttribute("aria-labelledby", "azWebViewerTitle");
      viewer.style.cssText = "display:none;position:fixed;inset:0;z-index:100080;background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:10px;font-family:'JetBrains Mono',ui-monospace,monospace;";
      viewer.innerHTML = [
        '<div id="azWebViewerCard" style="width:100%;max-width:980px;height:84dvh;max-height:84dvh;background:#0D0D0D;border:2px solid #C5A869;border-radius:14px;display:flex;flex-direction:column;overflow:hidden;box-shadow:0 18px 48px rgba(0,0,0,0.92);">',
          '<div id="azWebViewerHead" style="background:#161616;border-bottom:1px solid #C5A869;padding:8px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;">',
            '<div style="min-width:0;flex:1;">',
              '<div id="azWebViewerTitle" style="font-size:12px;font-weight:800;color:#F2F0EA;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">VISOR INTERNO</div>',
              '<div style="display:flex;align-items:center;gap:6px;margin-top:2px;min-width:0;">',
                '<span id="azWebViewerDomain" style="font-size:10px;color:#C5A869;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">--</span>',
                '<span id="azWebViewerBadge" style="font-size:9px;color:#9A968B;background:#0D0D0D;border:1px solid #2A2820;border-radius:5px;padding:1px 6px;flex-shrink:0;">VISOR</span>',
              '</div>',
            '</div>',
            '<div style="display:flex;align-items:center;gap:6px;flex-shrink:0;">',
              '<button type="button" id="azWebViewerMaxBtn" aria-pressed="false" title="Ampliar ou reduzir visor interno" style="min-height:44px;min-width:44px;padding:0 10px;border-radius:9px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer;">',
                '<svg id="azWebViewerMaxSvg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>',
                '<span id="azWebViewerMaxLbl">Ampliar</span>',
              '</button>',
              '<button type="button" id="azWebViewerExtBtn" title="Abrir no navegador externo" style="min-height:44px;padding:0 10px;border-radius:9px;background:#0D0D0D;border:1px solid #3A362C;color:#F2F0EA;font-size:11px;font-weight:800;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer;">',
                '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>',
                '<span>Externo</span>',
              '</button>',
              '<button type="button" id="azWebViewerCloseBtn" aria-label="Fechar visor interno" style="min-height:44px;min-width:44px;padding:0 10px;border-radius:9px;background:#1A1010;border:1px solid #EF4444;color:#FCA5A5;font-size:12px;font-weight:900;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;">Fechar</button>',
            '</div>',
          '</div>',
          '<div id="azWebViewerFrameWrap" style="position:relative;flex:1;background:#0D0D0D;overflow:hidden;">',
            '<iframe id="azWebViewerFrame" title="Conteudo Externo AZIMUTE" style="width:100%;height:100%;border:0;background:#0D0D0D;display:block;" referrerpolicy="no-referrer-when-downgrade" allow="geolocation; camera; clipboard-read; clipboard-write"></iframe>',
          '</div>',
          '<div id="azWebViewerFooterBar" style="background:#161616;border-top:1px solid #2A2820;padding:6px 10px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0;">',
            '<span style="font-size:10px;color:#B0ACA1;line-height:1.3;">Se o site bloquear visualizacao interna (X-Frame-Options/CSP), abra externamente.</span>',
            '<button type="button" id="azWebViewerFallbackBtn" style="min-height:44px;padding:0 12px;border-radius:8px;background:#0D0D0D;border:1px solid #C5A869;color:#C5A869;font-size:10.5px;font-weight:800;white-space:nowrap;cursor:pointer;">Abrir no Navegador</button>',
          '</div>',
        '</div>'
      ].join("");
      doc.body.appendChild(viewer);

      doc.getElementById("azWebViewerCloseBtn").addEventListener("click", closeInternalViewer);
      doc.getElementById("azWebViewerMaxBtn").addEventListener("click", function () {
        toggleViewerMaximized();
      });
      doc.getElementById("azWebViewerExtBtn").addEventListener("click", function () {
        const cur = activeUrl;
        const lbl = activeTitle;
        closeInternalViewer();
        openRedirectPrompt(cur, lbl);
      });
      doc.getElementById("azWebViewerFallbackBtn").addEventListener("click", function () {
        const cur = activeUrl;
        const lbl = activeTitle;
        closeInternalViewer();
        openRedirectPrompt(cur, lbl);
      });
      viewer.addEventListener("click", function (ev) {
        if (ev.target === viewer && !viewer.classList.contains("is-maximized")) {
          closeInternalViewer();
        }
      });

      const frame = doc.getElementById("azWebViewerFrame");
      frame.addEventListener("error", function () {
        if (!activeUrl || viewer.style.display === "none") return;
        const cur = activeUrl;
        const lbl = activeTitle;
        closeInternalViewer();
        openRedirectPrompt(cur, lbl, { reason: "frame-error" });
      });
      frame.addEventListener("load", function () {
        if (!activeUrl || viewer.style.display === "none") return;
        const curSrc = frame.getAttribute("src") || "";
        if (!curSrc || curSrc === "about:blank") return;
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
        if (blockedByBlankOrErrorDoc) {
          const cur = activeUrl;
          const lbl = activeTitle;
          closeInternalViewer();
          openRedirectPrompt(cur, lbl, { reason: "blocked-frame-doc" });
          return;
        }
        const badge = doc.getElementById("azWebViewerBadge");
        if (badge) {
          badge.textContent = "VISOR INTERNO";
          badge.style.color = "#4ADE80";
          badge.style.borderColor = "#4ADE80";
        }
      });
    }
    return viewer;
  }

  function ensureRedirectDom() {
    let modal = doc.getElementById("azRedirectNoticeModal");
    if (!modal) {
      modal = doc.createElement("div");
      modal.id = "azRedirectNoticeModal";
      modal.setAttribute("role", "dialog");
      modal.setAttribute("aria-modal", "true");
      modal.setAttribute("aria-labelledby", "azRedirectModalTitle");
      modal.style.cssText = "display:none;position:fixed;inset:0;z-index:100085;background:rgba(1,1,1,0.92);align-items:center;justify-content:center;padding:16px;font-family:'JetBrains Mono',ui-monospace,monospace;";
      modal.innerHTML = [
        '<div style="width:100%;max-width:460px;background:#161616;border:2px solid #C5A869;border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 42px rgba(0,0,0,0.95);color:#F2F0EA;">',
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid #2A2820;padding-bottom:10px;">',
            '<div>',
              '<div style="font-size:10px;font-weight:800;color:#C5A869;letter-spacing:0.6px;text-transform:uppercase;">Navegador Externo</div>',
              '<h3 id="azRedirectModalTitle" style="margin:2px 0 0;font-size:15px;font-weight:900;color:#FFFFFF;">Você será redirecionado</h3>',
            '</div>',
            '<button type="button" id="azRedirectCloseXBtn" aria-label="Cancelar" style="min-width:44px;min-height:44px;border-radius:9px;background:#0D0D0D;border:1px solid #2A2820;color:#D1D5DB;font-weight:900;cursor:pointer;">X</button>',
          '</div>',
          '<div style="background:#0D0D0D;border:1px solid #C5A869;border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:4px;">',
            '<span style="font-size:10px;color:#9A968B;text-transform:uppercase;">Site de destino</span>',
            '<strong id="azRedirectSiteLabel" style="font-size:12.5px;color:#C5A869;word-break:break-all;">--</strong>',
            '<span id="azRedirectUrlPreview" style="font-size:10px;color:#B0ACA1;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">--</span>',
          '</div>',
          '<p style="margin:0;font-size:11.5px;color:#D6D3C9;line-height:1.45;">Este site bloqueia abertura em janela interna (X-Frame-Options/CSP) ou exige abertura direta no navegador externo do aparelho.</p>',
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
        openExternally(target);
      });
      modal.addEventListener("click", function (ev) {
        if (ev.target === modal) closeRedirectPrompt();
      });
    }
    return modal;
  }

  function setViewerMaximized(max) {
    const viewer = ensureViewerDom();
    const card = doc.getElementById("azWebViewerCard");
    const btn = doc.getElementById("azWebViewerMaxBtn");
    const lbl = doc.getElementById("azWebViewerMaxLbl");
    const svg = doc.getElementById("azWebViewerMaxSvg");
    const isMax = Boolean(max);
    viewer.classList.toggle("is-maximized", isMax);
    if (isMax) {
      viewer.style.padding = "0";
      if (card) {
        card.style.maxWidth = "100vw";
        card.style.width = "100vw";
        card.style.height = "100dvh";
        card.style.maxHeight = "100dvh";
        card.style.borderRadius = "0";
      }
    } else {
      viewer.style.padding = "10px";
      if (card) {
        card.style.maxWidth = "980px";
        card.style.width = "100%";
        card.style.height = "84dvh";
        card.style.maxHeight = "84dvh";
        card.style.borderRadius = "14px";
      }
    }
    if (btn) btn.setAttribute("aria-pressed", isMax ? "true" : "false");
    if (lbl) lbl.textContent = isMax ? "Reduzir" : "Ampliar";
    if (svg) {
      svg.innerHTML = isMax
        ? '<polyline points="4 14 10 14 10 20"/><polyline points="20 10 14 10 14 4"/><line x1="14" y1="10" x2="21" y2="3"/><line x1="3" y1="21" x2="10" y2="14"/>'
        : '<polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/>';
    }
  }

  function toggleViewerMaximized() {
    const viewer = doc.getElementById("azInternalWebViewerModal");
    const currentlyMax = viewer ? viewer.classList.contains("is-maximized") : false;
    setViewerMaximized(!currentlyMax);
  }

  function closeInternalViewer() {
    loadSeq += 1;
    const viewer = doc.getElementById("azInternalWebViewerModal");
    if (!viewer) return;
    viewer.style.display = "none";
    viewer.classList.remove("is-open", "is-maximized");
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

  async function detectIfOriginBlocksFraming(url, seqId) {
    const targetUrl = String(url || "").trim();
    if (!targetUrl || seqId !== loadSeq) return false;

    try {
      if (global.AzNexos && global.AzNexos.native && typeof global.AzNexos.native.probeExternalUrl === "function") {
        const res = await global.AzNexos.native.probeExternalUrl(targetUrl);
        if (seqId !== loadSeq) return false;
        if (res && res.ok && res.blocked) {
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
        if (xfo.includes("deny")) return true;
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

    if (!cfg.forceNotice && siteKey && isAlwaysRedirect(siteKey)) {
      await openExternally(raw);
      return { redirected: true, skippedNotice: true, siteKey: siteKey };
    }

    if (cfg.forceRedirectNotice) {
      openRedirectPrompt(raw, cfg.title || siteKey);
      return { redirected: false, promptShown: true, siteKey: siteKey };
    }

    const viewer = ensureViewerDom();
    const titleEl = doc.getElementById("azWebViewerTitle");
    const domEl = doc.getElementById("azWebViewerDomain");
    const badgeEl = doc.getElementById("azWebViewerBadge");
    const frame = doc.getElementById("azWebViewerFrame");

    loadSeq += 1;
    const mySeq = loadSeq;
    activeUrl = raw;
    activeTitle = String(cfg.title || siteKey || "VISOR INTERNO").trim();
    activeSiteKey = siteKey;

    if (titleEl) titleEl.textContent = activeTitle;
    if (domEl) domEl.textContent = siteKey || raw;
    if (badgeEl) {
      badgeEl.textContent = "CARREGANDO...";
      badgeEl.style.color = "#C5A869";
      badgeEl.style.borderColor = "#C5A869";
    }

    setViewerMaximized(Boolean(cfg.maximized));
    viewer.style.display = "flex";
    viewer.classList.add("is-open");

    const blocked = await detectIfOriginBlocksFraming(raw, mySeq);
    if (blocked && mySeq === loadSeq && viewer.style.display !== "none") {
      closeInternalViewer();
      openRedirectPrompt(raw, activeTitle);
      return { redirected: false, blockedToPrompt: true, siteKey: siteKey };
    }

    if (mySeq === loadSeq && viewer.style.display !== "none" && frame) {
      frame.setAttribute("src", raw);
    }

    return { redirected: false, viewerOpen: true, siteKey: siteKey };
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
    openUrl(anchor.href, { title: title });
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
    toggleViewerMaximized: toggleViewerMaximized,
    setViewerMaximized: setViewerMaximized,
    isAlwaysRedirect: isAlwaysRedirect,
    setAlwaysRedirect: setAlwaysRedirect,
    clearSitePref: clearSitePref,
    listSavedRedirectSites: listSavedRedirectSites,
    normalizeSiteHost: normalizeSiteHost,
    isMapOrNativeScheme: isMapOrNativeScheme,
    openExternally: openExternally,
    closeAnyModalOnBack: closeAnyModalOnBack
  };
  global.azOpenExternalUrl = openUrl;
})(window);
