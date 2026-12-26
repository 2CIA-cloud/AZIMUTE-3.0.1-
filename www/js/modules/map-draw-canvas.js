/* AZIMUTE — www/js/modules/map-draw-canvas.js
 * Canvas 2D sobreposto para telestração em tempo real (zero delay na caneta).
 * Renderiza o traço via requestAnimationFrame durante pointermove e limpa no pointerup,
 * evitando re-tesselação GeoJSON do MapLibre a cada frame.
 */
(function (global) {
  "use strict";

  let activeCanvas = null;
  let activeCtx = null;
  let activeDpr = 1;
  let strokeColor = "#FACC15";
  let strokeWidth = 4;
  let points = [];
  let drawnUpTo = 0;
  let rafId = 0;

  function ensureCanvas(container) {
    if (!container || typeof container.querySelector !== "function") return null;
    let cv = container.querySelector("canvas.az-draw-live-canvas");
    if (!cv) {
      cv = container.ownerDocument.createElement("canvas");
      cv.className = "az-draw-live-canvas";
      cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:12;touch-action:none;";
      container.appendChild(cv);
    }
    const w = Math.max(1, container.clientWidth || 300);
    const h = Math.max(1, container.clientHeight || 300);
    activeDpr = Math.min(global.devicePixelRatio || 1, 2);
    const targetW = Math.round(w * activeDpr);
    const targetH = Math.round(h * activeDpr);
    if (cv.width !== targetW || cv.height !== targetH) {
      cv.width = targetW;
      cv.height = targetH;
    }
    activeCanvas = cv;
    activeCtx = cv.getContext("2d");
    return activeCtx;
  }

  function flushFrame() {
    rafId = 0;
    if (!activeCtx || points.length === 0) return;
    const ctx = activeCtx;
    ctx.save();
    ctx.scale(activeDpr, activeDpr);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const startIdx = Math.max(0, drawnUpTo - 1);
    if (points.length - startIdx >= 2) {
      ctx.beginPath();
      ctx.moveTo(points[startIdx][0], points[startIdx][1]);
      for (let i = startIdx + 1; i < points.length; i++) {
        ctx.lineTo(points[i][0], points[i][1]);
      }
      // Halo escuro para contraste
      ctx.strokeStyle = "#010101";
      ctx.lineWidth = strokeWidth + 4.5;
      ctx.globalAlpha = 0.92;
      ctx.stroke();

      // Traço principal
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth;
      ctx.globalAlpha = 1;
      ctx.stroke();
    } else if (points.length === 1) {
      ctx.fillStyle = strokeColor;
      ctx.beginPath();
      ctx.arc(points[0][0], points[0][1], Math.max(1.5, strokeWidth * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawnUpTo = points.length;
  }

  function scheduleFlush() {
    if (rafId) return;
    rafId = global.requestAnimationFrame(flushFrame);
  }

  function begin(container, opts) {
    const o = opts || {};
    const ctx = ensureCanvas(container);
    if (!ctx || !activeCanvas) return false;
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    ctx.clearRect(0, 0, activeCanvas.width, activeCanvas.height);
    strokeColor = String(o.color || "#FACC15");
    strokeWidth = Math.max(2, Math.min(16, Number(o.width) || 4));
    points = [];
    drawnUpTo = 0;
    if (Number.isFinite(o.x) && Number.isFinite(o.y)) {
      points.push([o.x, o.y]);
      scheduleFlush();
    }
    return true;
  }

  function addPoint(x, y) {
    if (!activeCtx || !Number.isFinite(x) || !Number.isFinite(y)) return;
    const last = points[points.length - 1];
    if (last && Math.hypot(x - last[0], y - last[1]) < 1.2) return;
    points.push([x, y]);
    scheduleFlush();
  }

  function end() {
    if (rafId) {
      global.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (activeCtx && activeCanvas) {
      activeCtx.clearRect(0, 0, activeCanvas.width, activeCanvas.height);
    }
    const out = points;
    points = [];
    drawnUpTo = 0;
    return out;
  }

  global.AzDrawCanvas = {
    begin: begin,
    addPoint: addPoint,
    end: end
  };
})(typeof window !== "undefined" ? window : globalThis);
