/* AZIMUTE — js/modules/tac/tac-planta-ui.js (Modal, Upload & Croqui Rubber-Sheet de Planta Baixa) */

  // ==================== CONTROLES DE MODAL, UPLOAD E CROQUI DE PLANTA (BLOCO 4) ====================
  (function initPlantaRubberSheetUi() {
    const Az = window.AzTac;
    if (!Az) return;
    const H = Az._hooks || {};
    const tac = Az.tac;
    const onClick = Az.onClick;
    const showToast = Az.showToast;
    const cloneTacData = Az.cloneTacData;
    const pushUndoAction = Az.pushUndoAction;
    const refreshLeftControls = Az.refreshLeftControls;
    const getActiveMap = Az.getActiveMap;
    const syncPenDockUi = Az.syncPenDockUi;
    const closeDock = (...a) => H.closeDock && H.closeDock(...a);
    const renderFreehandStrokes = (...a) => H.renderFreehandStrokes && H.renderFreehandStrokes(...a);
    const setCanetaMode = (...a) => H.setCanetaMode && H.setCanetaMode(...a);
    const renderFloorplansListModal = (...a) => H.renderFloorplansListModal && H.renderFloorplansListModal(...a);
    const renderFloorplansOnMaps = (...a) => H.renderFloorplansOnMaps && H.renderFloorplansOnMaps(...a);
    const syncFloorplanAdjustBar = (...a) => H.syncFloorplanAdjustBar && H.syncFloorplanAdjustBar(...a);
    const updateFloorplanSourceFast = (...a) => H.updateFloorplanSourceFast && H.updateFloorplanSourceFast(...a);
    const hexToRgb = (...a) => H.hexToRgb && H.hexToRgb(...a);
    const disarmAllTacticalTools = (...a) => H.disarmAllTacticalTools && H.disarmAllTacticalTools(...a);
    let rawUploadCanvas = null;
    let uploadFilterMode = "orig";
    let sketchTool = "free";
    let sketchColor = "#FFFFFF";
    let sketchWidth = 4;
    let sketchHistory = [];

    function switchPlantaTab(tabId) {
      const panes = { list: "azPlantaPaneList", upload: "azPlantaPaneUpload", sketch: "azPlantaPaneSketch" };
      Object.keys(panes).forEach(function (k) {
        const el = document.getElementById(panes[k]);
        if (el) el.style.display = k === tabId ? "flex" : "none";
      });
      document.querySelectorAll("[data-fp-tab]").forEach(function (b) {
        b.classList.toggle("is-active", b.getAttribute("data-fp-tab") === tabId);
      });
      if (tabId === "list") renderFloorplansListModal();
    }

    document.querySelectorAll("[data-fp-tab]").forEach(function (btn) {
      btn.addEventListener("click", function () { switchPlantaTab(btn.getAttribute("data-fp-tab")); });
    });
    onClick("azPlantaGoUploadBtn", function () { switchPlantaTab("upload"); });
    onClick("azPlantaGoSketchBtn", function () { switchPlantaTab("sketch"); });
    onClick("azClosePlantaModalBtn", function () {
      const m = document.getElementById("azPlantaModal");
      if (m) m.classList.remove("is-open");
      refreshLeftControls();
    });

    function canvasToCompactFloorplanUrl(cv, hasAlpha) {
      let cur = cv;
      for (let attempt = 0; attempt < 2; attempt++) {
        const url = hasAlpha ? cur.toDataURL("image/png") : cur.toDataURL("image/jpeg", attempt === 0 ? 0.76 : 0.62);
        if (url.length <= 290000 || attempt === 1) return url;
        const small = document.createElement("canvas");
        const sc = 0.72;
        small.width = Math.max(120, Math.round(cur.width * sc));
        small.height = Math.max(90, Math.round(cur.height * sc));
        const sctx = small.getContext("2d");
        sctx.drawImage(cur, 0, 0, small.width, small.height);
        cur = small;
      }
      return cur.toDataURL("image/png");
    }

    function applyUploadFilterPreview() {
      const pv = document.getElementById("azPlantaPreviewCanvas");
      const emptyEl = document.getElementById("azPlantaPreviewEmpty");
      const anchorBtn = document.getElementById("azPlantaAnchorUploadBtn");
      if (!pv || !rawUploadCanvas) return;
      pv.width = rawUploadCanvas.width;
      pv.height = rawUploadCanvas.height;
      const pctx = pv.getContext("2d");
      pctx.clearRect(0, 0, pv.width, pv.height);
      pctx.drawImage(rawUploadCanvas, 0, 0);

      if (uploadFilterMode === "transp" || uploadFilterMode === "contrast") {
        const imgData = pctx.getImageData(0, 0, pv.width, pv.height);
        const d = imgData.data;
        for (let i = 0; i < d.length; i += 4) {
          const r = d[i], g = d[i + 1], b = d[i + 2];
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
          const luma = 0.299 * r + 0.587 * g + 0.114 * b;
          const isPaper = luma > 188 && (mx - mn) < 42;
          if (uploadFilterMode === "transp") {
            if (isPaper) {
              d[i + 3] = 0;
            } else if (luma > 158 && (mx - mn) < 42) {
              d[i + 3] = Math.round(((188 - luma) / 30) * d[i + 3]);
            }
          } else {
            // Alto contraste p/ satélite: fundo claro vira transparente e traços ficam brancos nítidos
            if (luma > 165 && (mx - mn) < 45) {
              d[i + 3] = 0;
            } else {
              d[i] = 248; d[i + 1] = 250; d[i + 2] = 252;
              d[i + 3] = 255;
            }
          }
        }
        pctx.putImageData(imgData, 0, 0);
      }
      if (emptyEl) emptyEl.style.display = "none";
      if (anchorBtn) anchorBtn.disabled = false;
    }

    document.querySelectorAll("[data-fp-filter]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        uploadFilterMode = btn.getAttribute("data-fp-filter") || "orig";
        document.querySelectorAll("[data-fp-filter]").forEach(function (b) {
          b.classList.toggle("is-active", b === btn);
        });
        applyUploadFilterPreview();
      });
    });

    onClick("azPlantaPickFileBtn", function () {
      const inp = document.getElementById("azPlantaFileInput");
      if (inp) { inp.value = ""; inp.click(); }
    });

    const fileInp = document.getElementById("azPlantaFileInput");
    if (fileInp) {
      fileInp.addEventListener("change", function (e) {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        const reader = new FileReader();
        reader.onload = function (ev) {
          const img = new Image();
          img.onload = function () {
            const MAX_PX = 960;
            let w = img.naturalWidth || img.width || 600;
            let h = img.naturalHeight || img.height || 400;
            if (w > MAX_PX || h > MAX_PX) {
              const sc = MAX_PX / Math.max(w, h);
              w = Math.max(120, Math.round(w * sc));
              h = Math.max(90, Math.round(h * sc));
            }
            const c = document.createElement("canvas");
            c.width = w; c.height = h;
            c.getContext("2d").drawImage(img, 0, 0, w, h);
            rawUploadCanvas = c;
            const nameInp = document.getElementById("azPlantaUploadName");
            if (nameInp && !nameInp.value.trim()) {
              nameInp.value = `PLANTA ${(tac.floorplans || []).length + 1}`;
            }
            applyUploadFilterPreview();
          };
          img.src = ev.target.result;
        };
        reader.readAsDataURL(f);
      });
    }

    function anchorFloorplanOnMap(rawName, dataUrl, aspectRatio) {
      const m = getActiveMap();
      const c = m ? m.getCenter() : (tac.myPos ? { lng: tac.myPos.lng, lat: tac.myPos.lat } : { lng: -43.9352, lat: -19.9245 });
      let halfH = 16;
      if (m && typeof m.getBounds === "function") {
        const b = m.getBounds();
        const spanLatM = Math.abs(b.getNorth() - b.getSouth()) * 111320;
        halfH = Math.max(6, Math.min(280, Number((spanLatM * 0.22).toFixed(2))));
      }
      const asp = Math.max(0.25, Math.min(4, Number(aspectRatio) || 1.4));
      const fp = {
        id: "fp_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5),
        label: (rawName || "").trim().toUpperCase() || `PLANTA ${(tac.floorplans || []).length + 1}`,
        dataUrl: dataUrl,
        centerLng: Number(c.lng.toFixed(7)),
        centerLat: Number(c.lat.toFixed(7)),
        halfH_m: halfH,
        halfW_m: Number((halfH * asp).toFixed(2)),
        angleDeg: 0,
        opacity: 0.68,
        locked: false,
        visible: true,
        aspect: asp
      };
      tac.floorplans = tac.floorplans || [];
      tac.floorplans.push(fp);
      tac.activeFloorplanId = fp.id;
      tac.editingFloorplanId = fp.id;
      pushUndoAction({ type: "fp_add", fp: cloneTacData(fp) });
      renderFloorplansOnMaps(false);
      document.getElementById("azPlantaModal").classList.remove("is-open");
      document.getElementById("azPlantaAdjustBar").classList.add("is-open");
      syncFloorplanAdjustBar();
      refreshLeftControls();
      showToast(`"${fp.label}" ancorada! Arraste as alças sobre o telhado e toque em TRAVAR PLANTA.`);
    }

    onClick("azPlantaAnchorUploadBtn", function () {
      const pv = document.getElementById("azPlantaPreviewCanvas");
      if (!pv || !rawUploadCanvas) { showToast("Escolha uma imagem primeiro."); return; }
      const nameVal = document.getElementById("azPlantaUploadName")?.value || "";
      const hasAlpha = uploadFilterMode !== "orig";
      const dataUrl = canvasToCompactFloorplanUrl(pv, hasAlpha);
      anchorFloorplanOnMap(nameVal, dataUrl, pv.width / Math.max(1, pv.height));
    });

    // Canvas de Croqui Rápido Transparente
    const skCv = document.getElementById("azPlantaSketchCanvas");
    if (skCv) {
      const sctx = skCv.getContext("2d");
      let drawing = false;
      let startX = 0, startY = 0;
      let snapBeforeShape = null;

      function saveSketchSnapshot() {
        try {
          sketchHistory.push(sctx.getImageData(0, 0, skCv.width, skCv.height));
          if (sketchHistory.length > 25) sketchHistory.shift();
        } catch (_) {}
      }

      function getSkPt(ev) {
        const r = skCv.getBoundingClientRect();
        const cx = (ev.touches && ev.touches[0] ? ev.touches[0].clientX : ev.clientX);
        const cy = (ev.touches && ev.touches[0] ? ev.touches[0].clientY : ev.clientY);
        return {
          x: ((cx - r.left) / Math.max(1, r.width)) * skCv.width,
          y: ((cy - r.top) / Math.max(1, r.height)) * skCv.height
        };
      }

      function setupCtxStyle() {
        sctx.lineCap = "round";
        sctx.lineJoin = "round";
        sctx.lineWidth = sketchTool === "erase" ? Math.max(14, sketchWidth * 3) : sketchWidth;
        if (sketchTool === "erase") {
          sctx.globalCompositeOperation = "destination-out";
          sctx.strokeStyle = "rgba(0,0,0,1)";
        } else {
          sctx.globalCompositeOperation = "source-over";
          sctx.strokeStyle = sketchColor;
        }
      }

      skCv.addEventListener("pointerdown", function (ev) {
        ev.preventDefault();
        try { skCv.setPointerCapture(ev.pointerId); } catch (_) {}
        saveSketchSnapshot();
        const pt = getSkPt(ev);
        startX = pt.x; startY = pt.y;
        drawing = true;
        setupCtxStyle();
        if (sketchTool === "free" || sketchTool === "erase") {
          sctx.beginPath();
          sctx.moveTo(pt.x, pt.y);
          sctx.lineTo(pt.x + 0.1, pt.y + 0.1);
          sctx.stroke();
        } else {
          snapBeforeShape = sctx.getImageData(0, 0, skCv.width, skCv.height);
        }
      });

      skCv.addEventListener("pointermove", function (ev) {
        if (!drawing) return;
        ev.preventDefault();
        const pt = getSkPt(ev);
        setupCtxStyle();
        if (sketchTool === "free" || sketchTool === "erase") {
          sctx.lineTo(pt.x, pt.y);
          sctx.stroke();
        } else if (snapBeforeShape) {
          sctx.putImageData(snapBeforeShape, 0, 0);
          sctx.beginPath();
          if (sketchTool === "line") {
            sctx.moveTo(startX, startY);
            sctx.lineTo(pt.x, pt.y);
          } else if (sketchTool === "rect") {
            sctx.strokeRect(startX, startY, pt.x - startX, pt.y - startY);
          } else if (sketchTool === "door") {
            const rad = Math.max(8, Math.hypot(pt.x - startX, pt.y - startY));
            const ang = Math.atan2(pt.y - startY, pt.x - startX);
            sctx.moveTo(startX, startY);
            sctx.lineTo(startX + Math.cos(ang) * rad, startY + Math.sin(ang) * rad);
            sctx.moveTo(startX, startY);
            sctx.arc(startX, startY, rad, ang, ang + Math.PI * 0.5);
          }
          sctx.stroke();
        }
      });

      function endSk() {
        drawing = false;
        snapBeforeShape = null;
        sctx.globalCompositeOperation = "source-over";
      }
      skCv.addEventListener("pointerup", endSk);
      skCv.addEventListener("pointercancel", endSk);

      onClick("azSketchUndoBtn", function () {
        if (!sketchHistory.length) { showToast("Nada para desfazer no croqui."); return; }
        const prev = sketchHistory.pop();
        sctx.putImageData(prev, 0, 0);
      });

      onClick("azSketchClearBtn", function () {
        saveSketchSnapshot();
        sctx.clearRect(0, 0, skCv.width, skCv.height);
      });

      onClick("azPlantaAnchorSketchBtn", function () {
        const px = sctx.getImageData(0, 0, skCv.width, skCv.height).data;
        let hasInk = false;
        for (let i = 3; i < px.length; i += 4) {
          if (px[i] > 10) { hasInk = true; break; }
        }
        if (!hasInk) { showToast("Desenhe o croqui antes de ancorar no mapa."); return; }
        const nameVal = document.getElementById("azPlantaSketchName")?.value || `CROQUI ${(tac.floorplans || []).length + 1}`;
        const url = canvasToCompactFloorplanUrl(skCv, true);
        anchorFloorplanOnMap(nameVal, url, skCv.width / skCv.height);
      });
    }

    document.querySelectorAll("[data-sk-tool]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        sketchTool = btn.getAttribute("data-sk-tool") || "free";
        document.querySelectorAll("[data-sk-tool]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
      });
    });
    document.querySelectorAll("[data-sk-color]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        sketchColor = btn.getAttribute("data-sk-color") || "#FFFFFF";
        document.querySelectorAll("[data-sk-color]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
      });
    });
    document.querySelectorAll("[data-sk-width]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        sketchWidth = parseInt(btn.getAttribute("data-sk-width"), 10) || 4;
        document.querySelectorAll("[data-sk-width]").forEach(function (b) { b.classList.toggle("is-active", b === btn); });
      });
    });

    // Barra Flutuante de Ajuste Rubber Sheet
    function getBarTargetFp() {
      const id = tac.editingFloorplanId || tac.activeFloorplanId;
      return (tac.floorplans || []).find(function (x) { return x.id === id; }) || null;
    }

    const opSlider = document.getElementById("azFpOpacityRange");
    if (opSlider) {
      let opPrev = null;
      opSlider.addEventListener("pointerdown", function () {
        const fp = getBarTargetFp();
        opPrev = fp ? cloneTacData(fp) : null;
      });
      opSlider.addEventListener("input", function () {
        const fp = getBarTargetFp();
        if (!fp) return;
        fp.opacity = Math.max(0.1, Math.min(1, parseInt(this.value, 10) / 100));
        const valEl = document.getElementById("azFpOpacityVal");
        if (valEl) valEl.textContent = `${Math.round(fp.opacity * 100)}%`;
        updateFloorplanSourceFast(fp);
      });
      opSlider.addEventListener("change", function () {
        const fp = getBarTargetFp();
        if (!fp) return;
        if (opPrev) pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: opPrev, next: cloneTacData(fp) });
        opPrev = null;
        renderFloorplansOnMaps(false);
      });
    }

    const angSlider = document.getElementById("azFpAngleRange");
    if (angSlider) {
      let angPrev = null;
      angSlider.addEventListener("pointerdown", function () {
        const fp = getBarTargetFp();
        angPrev = fp ? cloneTacData(fp) : null;
      });
      angSlider.addEventListener("input", function () {
        const fp = getBarTargetFp();
        if (!fp) return;
        fp.angleDeg = ((parseInt(this.value, 10) || 0) % 360 + 360) % 360;
        const valEl = document.getElementById("azFpAngleVal");
        if (valEl) valEl.textContent = `${fp.angleDeg}°`;
        updateFloorplanSourceFast(fp);
      });
      angSlider.addEventListener("change", function () {
        const fp = getBarTargetFp();
        if (!fp) return;
        if (angPrev) pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: angPrev, next: cloneTacData(fp) });
        angPrev = null;
        renderFloorplansOnMaps(false);
      });
    }

    function stepFloorplanAngle(delta) {
      const fp = getBarTargetFp();
      if (!fp) return;
      const prev = cloneTacData(fp);
      fp.angleDeg = (((Number(fp.angleDeg) || 0) + delta) % 360 + 360) % 360;
      pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prev, next: cloneTacData(fp) });
      renderFloorplansOnMaps(false);
    }
    onClick("azFpAngleMinusBtn", function () { stepFloorplanAngle(-5); });
    onClick("azFpAnglePlusBtn", function () { stepFloorplanAngle(5); });
    onClick("azFpRot90Btn", function () { stepFloorplanAngle(90); });

    document.querySelectorAll("[data-fp-tint]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const fp = getBarTargetFp();
        if (!fp) return;
        const tint = btn.getAttribute("data-fp-tint") || "orig";
        if (!fp.origDataUrl) fp.origDataUrl = fp.dataUrl;
        if (tint === "orig") {
          const prev = cloneTacData(fp);
          fp.dataUrl = fp.origDataUrl;
          fp.tintColor = "orig";
          pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prev, next: cloneTacData(fp) });
          renderFloorplansOnMaps(false);
          showToast("Cor original da planta restaurada.");
          return;
        }
        const img = new Image();
        img.onload = function () {
          const cv = document.createElement("canvas");
          cv.width = img.naturalWidth || img.width || 520;
          cv.height = img.naturalHeight || img.height || 340;
          const ctx = cv.getContext("2d");
          ctx.drawImage(img, 0, 0, cv.width, cv.height);
          const idata = ctx.getImageData(0, 0, cv.width, cv.height);
          const d = idata.data;
          let hasAlpha = false;
          for (let i = 3; i < d.length; i += 4) {
            if (d[i] < 235) { hasAlpha = true; break; }
          }
          const rgb = hexToRgb(tint) || [255, 255, 255];
          for (let i = 0; i < d.length; i += 4) {
            if (hasAlpha) {
              if (d[i + 3] > 18) {
                d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2];
              }
            } else {
              const r = d[i], g = d[i + 1], b = d[i + 2];
              const luma = 0.299 * r + 0.587 * g + 0.114 * b;
              const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
              if (luma > 165 && (mx - mn) < 45) {
                d[i + 3] = 0;
              } else {
                d[i] = rgb[0]; d[i + 1] = rgb[1]; d[i + 2] = rgb[2]; d[i + 3] = 255;
              }
            }
          }
          ctx.putImageData(idata, 0, 0);
          const prev = cloneTacData(fp);
          fp.dataUrl = canvasToCompactFloorplanUrl(cv, true);
          fp.tintColor = tint;
          pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prev, next: cloneTacData(fp) });
          renderFloorplansOnMaps(false);
          showToast("Cor do croqui atualizada no mapa.");
        };
        img.src = fp.origDataUrl;
      });
    });

    function scaleFloorplanFactor(factor) {
      const fp = getBarTargetFp();
      if (!fp) return;
      const prev = cloneTacData(fp);
      fp.halfW_m = Math.max(3, Math.min(900, Number((fp.halfW_m * factor).toFixed(2))));
      fp.halfH_m = Math.max(3, Math.min(900, Number((fp.halfH_m * factor).toFixed(2))));
      pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prev, next: cloneTacData(fp) });
      renderFloorplansOnMaps(false);
    }
    onClick("azFpScaleMinusBtn", function () { scaleFloorplanFactor(0.9); });
    onClick("azFpScalePlusBtn", function () { scaleFloorplanFactor(1.1); });

    onClick("azFpLockToggleBtn", function () {
      const fp = getBarTargetFp();
      if (!fp) return;
      const prev = cloneTacData(fp);
      fp.locked = !fp.locked;
      if (fp.locked) {
        tac.editingFloorplanId = null;
        showToast("Planta travada sobre o imóvel. Toques passam direto para o mapa e WASP.");
      } else {
        tac.editingFloorplanId = fp.id;
        showToast("Planta destravada: ajuste posição, escala e rotação.");
      }
      pushUndoAction({ type: "fp_edit", fpId: fp.id, prev: prev, next: cloneTacData(fp) });
      renderFloorplansOnMaps(false);
      refreshLeftControls();
    });

    onClick("azFpOpenWaspBtn", function () {
      const fp = getBarTargetFp();
      if (fp && !fp.locked) {
        fp.locked = true;
        tac.editingFloorplanId = null;
        renderFloorplansOnMaps(false);
      }
      document.getElementById("azPlantaAdjustBar").classList.remove("is-open");
      disarmAllTacticalTools("wasp_tool");
      tac.toolMode = "wasp_pick";
      refreshLeftControls();
      showToast("Planta travada! Modo Varredura WASP ATIVO: toque nos cômodos para marcar.");
    });

    onClick("azFpCenterMapBtn", function () {
      const fp = getBarTargetFp();
      const m = getActiveMap();
      if (fp && m) m.flyTo({ center: [fp.centerLng, fp.centerLat], zoom: Math.max(m.getZoom(), 18.2), duration: 420 });
    });

    onClick("azFpOpenListBtn", function () {
      renderFloorplansListModal();
      document.getElementById("azPlantaModal").classList.add("is-open");
      switchPlantaTab("list");
    });

    onClick("azFpCloseBarBtn", function () {
      const fp = getBarTargetFp();
      if (fp && !fp.locked) {
        fp.locked = true;
        tac.editingFloorplanId = null;
        renderFloorplansOnMaps(false);
      }
      document.getElementById("azPlantaAdjustBar").classList.remove("is-open");
      refreshLeftControls();
    });
  })();
