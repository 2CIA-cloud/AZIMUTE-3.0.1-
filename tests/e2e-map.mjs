import http from 'http';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import net from 'net';
import crypto from 'crypto';
import assert from 'assert';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const wwwRoot = path.join(root, 'www');

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium'
  ].filter(Boolean);
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Chromium executable not found. Set CHROME_PATH.');
}

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json'
};

const http404s = [];
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  if (urlPath === '/test-viewer/embed-ok.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<!DOCTYPE html><html><body style="background:#0D0D0D;color:#C5A869;font-family:monospace;">OK_EMBED_VIEWER</body></html>');
    return;
  }
  if (urlPath === '/test-viewer/xfo-deny.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY' });
    res.end('<!DOCTYPE html><html><body>BLOCKED_XFO</body></html>');
    return;
  }
  const filePath = path.join(wwwRoot, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (urlPath !== '/favicon.ico') http404s.push(urlPath);
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

await new Promise(r => server.listen(0, '127.0.0.1', r));
const httpPort = server.address().port;
const debugPort = 9240 + Math.floor(Math.random() * 50);
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'azimute-e2e-'));

const proc = spawn(findChrome(), [
  '--headless=new',
  '--mute-audio',
  '--enable-webgl',
  '--use-gl=angle',
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--window-size=412,915',
  `http://127.0.0.1:${httpPort}/index.html`
], { stdio: 'ignore' });

async function waitForDevTools(tries = 40) {
  for (let i = 0; i < tries; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json();
      const page = targets.find(t => t.type === 'page');
      if (page) return page;
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('DevTools did not start');
}

function cdpConnect(wsUrl) {
  const u = new URL(wsUrl);
  return new Promise((resolve, reject) => {
    const sock = net.createConnection({ host: u.hostname, port: Number(u.port) });
    const key = crypto.randomBytes(16).toString('base64');
    sock.on('connect', () => {
      sock.write(
        `GET ${u.pathname} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n\r\n`
      );
    });
    let buf = Buffer.alloc(0);
    let handshake = false;
    let msgId = 1;
    const handlers = new Map();
    const exceptions = [];
    const consoleErrors = [];

    function send(method, params = {}) {
      const id = msgId++;
      const payload = Buffer.from(JSON.stringify({ id, method, params }));
      const mask = crypto.randomBytes(4);
      let hdr;
      if (payload.length < 126) {
        hdr = Buffer.alloc(6);
        hdr[0] = 0x81;
        hdr[1] = 0x80 | payload.length;
        mask.copy(hdr, 2);
      } else if (payload.length < 65536) {
        hdr = Buffer.alloc(8);
        hdr[0] = 0x81;
        hdr[1] = 0x80 | 126;
        hdr.writeUInt16BE(payload.length, 2);
        mask.copy(hdr, 4);
      } else {
        hdr = Buffer.alloc(14);
        hdr[0] = 0x81;
        hdr[1] = 0x80 | 127;
        hdr.writeBigUInt64BE(BigInt(payload.length), 2);
        mask.copy(hdr, 10);
      }
      const masked = Buffer.alloc(payload.length);
      for (let i = 0; i < payload.length; i++) masked[i] = payload[i] ^ mask[i % 4];
      sock.write(Buffer.concat([hdr, masked]));
      return new Promise(res => handlers.set(id, res));
    }

    sock.on('data', chunk => {
      buf = Buffer.concat([buf, chunk]);
      if (!handshake) {
        const idx = buf.indexOf('\r\n\r\n');
        if (idx >= 0) {
          handshake = true;
          buf = buf.subarray(idx + 4);
          resolve({ send, exceptions, consoleErrors, close: () => sock.destroy() });
        } else return;
      }
      while (buf.length >= 2) {
        const b0 = buf[0];
        const b1 = buf[1];
        let len = b1 & 0x7f;
        let off = 2;
        if (len === 126) {
          if (buf.length < 4) break;
          len = buf.readUInt16BE(2);
          off = 4;
        } else if (len === 127) {
          if (buf.length < 10) break;
          len = Number(buf.readBigUInt64BE(2));
          off = 10;
        }
        if (buf.length < off + len) break;
        const msg = buf.subarray(off, off + len).toString('utf8');
        buf = buf.subarray(off + len);
        if ((b0 & 0x0f) === 1) {
          const parsed = JSON.parse(msg);
          if (parsed.id && handlers.has(parsed.id)) {
            handlers.get(parsed.id)(parsed);
            handlers.delete(parsed.id);
          } else if (parsed.method === 'Runtime.exceptionThrown') {
            const d = parsed.params?.exceptionDetails;
            exceptions.push(d?.exception?.description || d?.text || 'Unknown exception');
          } else if (parsed.method === 'Runtime.consoleAPICalled' && parsed.params?.type === 'error') {
            consoleErrors.push(parsed.params.args?.map(a => a.value ?? a.description).join(' ') || 'console.error');
          }
        }
      }
    });
    sock.on('error', reject);
  });
}

let cdp;
try {
  const page = await waitForDevTools();
  cdp = await cdpConnect(page.webSocketDebuggerUrl);
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      window.__azGeoWatchCount = 0;
      const origWatch = navigator.geolocation.watchPosition.bind(navigator.geolocation);
      navigator.geolocation.watchPosition = function(...args) {
        window.__azGeoWatchCount++;
        return origWatch(...args);
      };
      try {
        if (window.speechSynthesis && typeof window.speechSynthesis.speak === 'function') {
          window.speechSynthesis.speak = function(utterance) {
            if (utterance && typeof utterance.onend === 'function') {
              setTimeout(() => { try { utterance.onend(new Event('end')); } catch (_) {} }, 10);
            }
          };
          window.speechSynthesis.cancel = function() {};
        }
      } catch (_) {}
    })();`
  });
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.send('Browser.grantPermissions', {
    origin: `http://127.0.0.1:${httpPort}`,
    permissions: ['geolocation']
  });
  await cdp.send('Emulation.setGeolocationOverride', {
    latitude: -19.9191,
    longitude: -43.9386,
    accuracy: 8
  });
  await cdp.send('Emulation.setTouchEmulationEnabled', {
    enabled: true,
    maxTouchPoints: 5
  });

  const evalJs = async expr => {
    const r = await cdp.send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true
    });
    if (r.error) throw new Error('CDP error: ' + r.error.message);
    if (r.result?.exceptionDetails) {
      throw new Error('JS exception: ' + (r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text));
    }
    return r.result?.result?.value;
  };

  let appReady = false;
  for (let i = 0; i < 60; i++) {
    try {
      if (await evalJs(`document.readyState === 'complete' && typeof showView === 'function' && !!window.AzRuntime`)) {
        appReady = true;
        break;
      }
    } catch {}
    await new Promise(r => setTimeout(r, 250));
  }
  if (!appReady) {
    const diag = await evalJs(`({
      readyState: document.readyState,
      showView: typeof showView,
      AzRuntime: typeof window.AzRuntime,
      AzNexos: typeof window.AzNexos,
      AzTac: typeof window.AzTac,
      AzDjiM3e: typeof window.AzDjiM3e
    })`).catch(e => ({ evalErr: e.message }));
    throw new Error('App boot timed out: ' + JSON.stringify({ diag, exceptions: cdp.exceptions, consoleErrors: cdp.consoleErrors }));
  }
  await new Promise(r => setTimeout(r, 400));
  const domDiag = await evalJs(`({
    total: document.querySelectorAll('*').length,
    htmlNonSvg: document.querySelectorAll('*:not(svg):not(path):not(circle):not(rect):not(line):not(polygon):not(polyline):not(g)').length,
    heavy: Array.from(document.querySelectorAll('[id]')).map(e => ({ id: e.id, n: e.querySelectorAll('*').length })).sort((a,b) => b.n - a.n).slice(0, 12)
  })`);
  const initialDomCount = domDiag.total;
  assert(initialDomCount < 3500, 'Initial DOM element budget exceeded (< 3500): ' + JSON.stringify(domDiag));

  async function sampleMapPixels() {
    const rect = await evalJs(`(() => {
      const b = document.getElementById('azGeoMap')?.getBoundingClientRect();
      return b ? { x: b.left, y: b.top, width: b.width, height: b.height } : null;
    })()`);
    if (!rect || rect.width < 10 || rect.height < 10) {
      throw new Error('azGeoMap bounding rect invalid for screenshot: ' + JSON.stringify(rect));
    }
    const shot = await cdp.send('Page.captureScreenshot', {
      format: 'png',
      clip: { x: rect.x, y: rect.y, width: Math.min(rect.width, 412), height: Math.min(rect.height, 600), scale: 1 }
    });
    if (!shot?.result?.data) {
      throw new Error('captureScreenshot failed: ' + JSON.stringify(shot));
    }
    return evalJs(`(async () => {
      const img = new Image();
      img.src = 'data:image/png;base64,${shot.result.data}';
      await new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
      const c = document.createElement('canvas');
      c.width = img.width; c.height = img.height;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let nonBlack = 0, nonWhite = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 12 || data[i+1] > 12 || data[i+2] > 12) nonBlack++;
        if (data[i] < 242 || data[i+1] < 242 || data[i+2] < 242) nonWhite++;
      }
      const pxCount = data.length / 4;
      return { width: c.width, height: c.height, nonBlackRatio: +(nonBlack / pxCount).toFixed(4), nonWhiteRatio: +(nonWhite / pxCount).toFixed(4) };
    })()`);
  }

  // 1) Boot + Auth Gate (Cadastro PENDENTE -> PIN Master Comando 190190) + DOM budget (< 3500) + Single geolocation watch check
  const boot = await evalJs(`(async () => {
    const initialDomElements = document.querySelectorAll('*').length;
    window.__azVoiceEvents = [];
    window.AzRuntime?.events?.on?.('voice:state', ev => window.__azVoiceEvents.push(ev));
    const bootVoiceChipVal = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim();

    const authGateEl = document.getElementById('azAuthGate');
    let authBootLocked = false;
    for (let _i = 0; _i < 60; _i++) {
      authBootLocked = Boolean(authGateEl && !authGateEl.classList.contains('hidden') && document.body.classList.contains('az-auth-locked'));
      if (authBootLocked) break;
      await new Promise(r => setTimeout(r, 25));
    }
    document.getElementById('azAuthTabRegister')?.click();
    document.getElementById('azAuthRegName').value = 'Cb E2E';
    document.getElementById('azAuthRegPol').value = '8877665';
    document.getElementById('azAuthRegPhone').value = '(31) 99888-7777';
    document.getElementById('azAuthRegIce').value = '(31) 97777-6666';
    document.getElementById('azAuthRegPass').value = 'test123';
    if (document.getElementById('azAuthRegDeviceRole')) document.getElementById('azAuthRegDeviceRole').value = 'colete';
    if (document.getElementById('azAuthRegRecoveryPin')) document.getElementById('azAuthRegRecoveryPin').value = '4455';
    document.getElementById('azAuthRegBlood').value = 'AB+';
    document.getElementById('azAuthRegAllergies').value = 'Sulfa';
    document.getElementById('azAuthRegBtn')?.click();
    let pendCardVisible = false;
    for (let _i = 0; _i < 60; _i++) {
      pendCardVisible = Boolean(
        !document.getElementById('azAuthPendingCard')?.classList.contains('hidden') &&
        (document.getElementById('azAuthPendingMsg')?.textContent || '').includes('Aguardando autorização do Comando')
      );
      if (pendCardVisible) break;
      await new Promise(r => setTimeout(r, 25));
    }
    document.getElementById('azAuthPendingBackBtn')?.click();
    document.getElementById('azAuthToggleMasterBtn')?.click();
    document.getElementById('azAuthMasterPinInput').value = '190190';
    document.getElementById('azAuthMasterPinBtn')?.click();
    let authUnlockedOk = false;
    for (let _i = 0; _i < 60; _i++) {
      authUnlockedOk = Boolean(
        authBootLocked &&
        pendCardVisible &&
        authGateEl?.classList.contains('hidden') &&
        !document.body.classList.contains('az-auth-locked') &&
        window.AzAuth?.isAuthenticated?.() === true &&
        window.AzAuth?.isAdmin?.() === true
      );
      if (authUnlockedOk) break;
      await new Promise(r => setTimeout(r, 25));
    }
    if (!authUnlockedOk) {
      throw new Error('Auth Gate boot/registration/master unlock check failed: ' + JSON.stringify({
        authBootLocked,
        pendCardVisible,
        gateHidden: Boolean(authGateEl?.classList.contains('hidden')),
        bodyUnlocked: !document.body.classList.contains('az-auth-locked'),
        isAuth: Boolean(window.AzAuth?.isAuthenticated?.()),
        isAdmin: Boolean(window.AzAuth?.isAdmin?.()),
        feedback: (document.getElementById('azAuthFeedback')?.textContent || '').trim(),
        pendingMsg: (document.getElementById('azAuthPendingMsg')?.textContent || '').trim(),
        masterWrapHidden: Boolean(document.getElementById('azAuthMasterPinWrap')?.classList.contains('hidden'))
      }));
    }

    const directNoLoginModal = !document.getElementById('azimuteLoginModal') && !document.getElementById('azNavChevronToggleBtn') && !document.getElementById('view-home')?.classList.contains('hidden');
    showView('gps');
    await new Promise(r => setTimeout(r, 120));
    const _rStage = document.getElementById('azGeoStage')?.getBoundingClientRect();
    const _hudEl = document.getElementById('azTopHudShell');
    const _fabEl = document.getElementById('azGeoCenterFab');
    const defaultStageRect = _rStage ? {
      width: Math.round(_rStage.width),
      height: Math.round(_rStage.height),
      top: Math.round(_rStage.top),
      bottom: Math.round(_rStage.bottom),
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      hudDisp: _hudEl ? getComputedStyle(_hudEl).display : 'missing',
      fabDisp: _fabEl ? getComputedStyle(_fabEl).display : 'missing',
      hasFsClass: document.body.classList.contains('az-map-fullscreen')
    } : null;
    const defaultFullscreenOk = Boolean(
      defaultStageRect &&
      defaultStageRect.width >= window.innerWidth - 2 &&
      defaultStageRect.height >= window.innerHeight * 0.72 &&
      defaultStageRect.hudDisp !== 'none' &&
      defaultStageRect.fabDisp !== 'none'
    );
    const drawerClosedByDefault = !document.getElementById('azGeoDrawerBody')?.classList.contains('is-open');
    document.getElementById('azGeoDrawerToggle')?.click();
    for (let i = 0; i < 40; i++) {
      if (window.azGeoMap && typeof window.azGeoMap.loaded === 'function' && window.azGeoMap.loaded()) break;
      await new Promise(r => setTimeout(r, 250));
    }
    const m = window.azGeoMap;
    let cmdReceived = null;
    const unsubCmd = window.AzNexosBridge.onCommand(ev => { cmdReceived = ev; });
    window.AzNexosBridge.registerAdapter('nexos-host', { ping: () => 'pong' });
    window.AzNexosBridge.dispatchCommand('SYNC_TEST', { ok: true });
    unsubCmd();
    return {
      initialDomElements,
      bootVoiceChipVal,
      runtimeVersion: window.AzRuntime?.version,
      defaultFullscreenOk,
      defaultStageRect,
      drawerClosedByDefault,
      nexosSnapshotOk: Boolean(window.AzNexosBridge?.getSnapshot()?.camera),
      nexosAdapterOk: window.AzNexosBridge.getAdapter('nexos-host')?.ping?.() === 'pong',
      nexosCommandOk: cmdReceived?.command === 'SYNC_TEST' && cmdReceived?.payload?.ok === true,
      geoWatchCount: window.__azGeoWatchCount,
      dragRotateEnabled: m.dragRotate.isEnabled(),
      touchZoomRotateEnabled: m.touchZoomRotate.isEnabled(),
      savedSrc: !!m.getSource('az-saved-pins-src'),
      localSrc: !!m.getSource('az-local-src')
    };
  })()`);
  assert.strictEqual(cdp.exceptions.length, 0, 'Boot runtime exceptions: ' + cdp.exceptions.join(' | '));
  assert.strictEqual(cdp.consoleErrors.length, 0, 'Boot console errors: ' + cdp.consoleErrors.join(' | '));
  assert(boot.initialDomElements < 3500, 'Initial boot DOM must stay below 3500 elements for fast startup; got ' + boot.initialDomElements);
  assert.strictEqual(boot.bootVoiceChipVal, 'OFFLINE PRONTO', 'Expected #azNexoVoiceStatusChip to start as OFFLINE PRONTO; got ' + boot.bootVoiceChipVal);
  assert.strictEqual(boot.defaultFullscreenOk, true, 'Expected #azGeoStage fullscreen by default on showView(gps): ' + JSON.stringify(boot.defaultStageRect));
  assert.strictEqual(boot.drawerClosedByDefault, true, 'Expected #azGeoDrawerBody closed by default on showView(gps)');
  assert.strictEqual(boot.geoWatchCount, 1, 'Expected exactly 1 unified navigator.geolocation.watchPosition');
  assert.strictEqual(boot.nexosSnapshotOk, true, 'Expected AzNexosBridge snapshot to include camera');
  assert.strictEqual(boot.nexosAdapterOk && boot.nexosCommandOk, true, 'Expected AzNexosBridge adapter and command bus to work');
  assert.strictEqual(boot.dragRotateEnabled && boot.touchZoomRotateEnabled, true);
  assert.strictEqual(boot.savedSrc && boot.localSrc, true, 'Expected map sources: ' + JSON.stringify(boot));

  const pxLight = await sampleMapPixels();
  assert(pxLight.nonBlackRatio > 0.5, `Light map black screen check failed: ${pxLight.nonBlackRatio}`);
  assert(pxLight.nonWhiteRatio > 0.08, `Light map 100% white blank check failed: ${pxLight.nonWhiteRatio}`);

  // 2) Zoom buttons + Expand + 2D/3D
  const zoomRes = await evalJs(`(async () => {
    const m = window.azGeoMap;
    const z0 = m.getZoom();
    document.getElementById('azGeoZoomInBtn').click();
    await new Promise(r => setTimeout(r, 400));
    const zIn = m.getZoom();
    document.getElementById('azGeoZoomOutBtn').click();
    await new Promise(r => setTimeout(r, 400));
    const zOut = m.getZoom();
    document.getElementById('azExpandMapScreenBtn').click();
    await new Promise(r => setTimeout(r, 400));
    const expanded = document.body.classList.contains('az-map-expanded');
    const tilt = document.getElementById('azGeoTiltBadge');
    tilt.click();
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 100));
      if (m.getPitch() >= 50 && !m.isMoving()) break;
    }
    const pitch3d = m.getPitch();
    const has3d = !!m.getLayer('az-3d-buildings');
    tilt.click();
    for (let i = 0; i < 30; i++) {
      await new Promise(r => setTimeout(r, 100));
      if (m.getPitch() < 5 && !m.isMoving()) break;
    }
    const pitch2d = m.getPitch();
    return { z0, zIn, zOut, expanded, pitch3d, has3d, pitch2d };
  })()`);
  assert(zoomRes.zIn > zoomRes.z0 && zoomRes.zOut < zoomRes.zIn);
  assert.strictEqual(zoomRes.expanded && zoomRes.has3d, true);
  assert(zoomRes.pitch3d >= 45 && zoomRes.pitch2d < 5, 'Pitch transition unexpected: ' + JSON.stringify(zoomRes));

  // 3) 2-Finger Pinch & Rotation
  const mc = await evalJs(`(async () => {
    await new Promise(r => setTimeout(r, 150));
    if (window.azGeoMap && window.azGeoMap.isMoving()) window.azGeoMap.stop();
    const r = document.getElementById('azGeoMap').getBoundingClientRect();
    return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, zoomBefore: window.azGeoMap.getZoom() };
  })()`);
  const sendTouch = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: pts.map((p, idx) => ({ x: Math.round(p.x), y: Math.round(p.y), id: idx + 1, radiusX: 10, radiusY: 10, force: 1 }))
    });
  await sendTouch('touchStart', [{ x: mc.cx - 48, y: mc.cy }, { x: mc.cx + 48, y: mc.cy }]);
  for (let s = 1; s <= 12; s++) {
    const d = 48 + s * 10;
    await sendTouch('touchMove', [{ x: mc.cx - d, y: mc.cy }, { x: mc.cx + d, y: mc.cy }]);
    await new Promise(r => setTimeout(r, 20));
  }
  await sendTouch('touchEnd', []);
  await new Promise(r => setTimeout(r, 450));
  const pinchDiag = await evalJs(`(() => {
    const el = document.elementFromPoint(${Math.round(1)}, ${Math.round(1)});
    const r = document.getElementById('azGeoMap').getBoundingClientRect();
    const mid = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    const cvs = document.querySelector('#azGeoMap canvas');
    return {
      zoom: window.azGeoMap.getZoom(),
      pitch: window.azGeoMap.getPitch(),
      moving: window.azGeoMap.isMoving(),
      tzr: !!(window.azGeoMap.touchZoomRotate && window.azGeoMap.touchZoomRotate.isEnabled()),
      midId: mid ? (mid.tagName + '#' + (mid.id || '') + '.' + (mid.className || '')) : 'null',
      midTa: mid ? getComputedStyle(mid).touchAction : '',
      cvsTa: cvs ? getComputedStyle(cvs).touchAction : ''
    };
  })()`);
  const zoomAfterPinch = pinchDiag.zoom;
  assert(zoomAfterPinch > mc.zoomBefore + 0.5, `Pinch zoom did not zoom in: before=${mc.zoomBefore}, after=${zoomAfterPinch}, cx=${mc.cx}, cy=${mc.cy}, diag=${JSON.stringify(pinchDiag)}`);

  const p1 = a => ({ x: mc.cx + 110 * Math.cos(a), y: mc.cy + 110 * Math.sin(a) });
  const p2 = a => ({ x: mc.cx - 110 * Math.cos(a), y: mc.cy - 110 * Math.sin(a) });
  await sendTouch('touchStart', [p1(0), p2(0)]);
  for (let s = 1; s <= 16; s++) {
    const a = (Math.PI / 4) * (s / 16);
    await sendTouch('touchMove', [p1(a), p2(a)]);
    await new Promise(r => setTimeout(r, 20));
  }
  await sendTouch('touchEnd', []);
  await new Promise(r => setTimeout(r, 450));
  const bearingAfterRotate = await evalJs('window.azGeoMap.getBearing()');
  assert(Math.abs(bearingAfterRotate) > 10, `Two-finger rotate failed: bearing=${bearingAfterRotate}`);

  // 4) Centralizar + AzRuntime GPS walking + DeviceOrientation + Pulse
  const navCheck = await evalJs(`(async () => {
    const m = window.azGeoMap;
    window.AzRuntime.gps.pushExternalFix({ latitude: -19.9191, longitude: -43.9386, accuracy: 10, speed: 0 });
    m.jumpTo({ center: [-43.965, -19.945], bearing: 37, pitch: 20 });
    await new Promise(r => setTimeout(r, 150));
    document.getElementById('azGeoCenterFab').click();
    await new Promise(r => setTimeout(r, 700));
    const centered = m.getCenter();
    const ev = new Event('deviceorientation');
    Object.defineProperty(ev, 'alpha', { value: 215 });
    Object.defineProperty(ev, 'absolute', { value: true });
    window.dispatchEvent(ev);
    await new Promise(r => setTimeout(r, 550));
    const bearingCompass = m.getBearing();
    window.AzRuntime.gps.pushExternalFix({ latitude: -19.9178, longitude: -43.9372, accuracy: 15, speed: 1.5, heading: 65 });
    await new Promise(r => setTimeout(r, 1100));
    const centerWalk = m.getCenter();
    const markerWalk = window._azGetGpsMarkerLngLat();
    const pulseAnim = getComputedStyle(document.querySelector('.az-smooth-pulse')).animationName;
    // Testar que clicar no botao azul centralizar (#azGeoCenterFab) gira o mapa para o norte/frente do operador mesmo apos desativar rota por toque
    const evRotateTest = new Event('deviceorientationabsolute');
    Object.defineProperty(evRotateTest, 'alpha', { value: 265 });
    Object.defineProperty(evRotateTest, 'absolute', { value: true });
    window.dispatchEvent(evRotateTest);
    await new Promise(r => setTimeout(r, 120));
    m.jumpTo({ center: [-43.965, -19.945], zoom: 13, bearing: 5 });
    await new Promise(r => setTimeout(r, 80));
    document.getElementById('azGeoCenterFab').click();
    const centerFabTriggeredPulse = Boolean(document.getElementById('azOrbeRecenterBtn')?.classList.contains('is-pinging'));
    await new Promise(r => setTimeout(r, 560));
    const bearingImmediateBlueFab = m.getBearing();
    const zoomImmediateBlueFab = m.getZoom();
    window.AzRuntime.gps.pushExternalFix({ latitude: -19.9178, longitude: -43.9372, accuracy: 12, speed: 1.5, heading: 65 });
    await new Promise(r => setTimeout(r, 350));
    const bearingAfterBlueFab = m.getBearing();
    const zoomAfterBlueFab = m.getZoom();
    document.getElementById('azOrbeRecenterBtn')?.click();
    const orbePing = document.getElementById('azOrbeRecenterBtn')?.classList.contains('is-pinging');
    document.getElementById('azGeoNorthBadge').click();
    for (let i = 0; i < 25; i++) {
      await new Promise(r => setTimeout(r, 100));
      if (Math.abs(m.getBearing()) < 0.05 && !m.isMoving()) break;
    }
    return {
      centeredLat: +centered.lat.toFixed(4),
      bearingCompass: +bearingCompass.toFixed(1),
      bearingImmediateBlueFab: +bearingImmediateBlueFab.toFixed(1),
      zoomImmediateBlueFab: +zoomImmediateBlueFab.toFixed(2),
      bearingAfterBlueFab: +bearingAfterBlueFab.toFixed(1),
      zoomAfterBlueFab: +zoomAfterBlueFab.toFixed(2),
      centerFabTriggeredPulse,
      walkLat: +centerWalk.lat.toFixed(4),
      markerLat: +markerWalk.lat.toFixed(4),
      pulseAnim,
      orbePing,
      northBearing: +m.getBearing().toFixed(1)
    };
  })()`);
  assert(Math.abs(navCheck.centeredLat - (-19.9191)) <= 0.0002, `Expected center near -19.9191, got ${navCheck.centeredLat}`);
  assert(Math.abs(navCheck.walkLat - (-19.9178)) <= 0.0002, `Expected walk center near -19.9178, got ${navCheck.walkLat}`);
  assert(Math.abs(navCheck.markerLat - (-19.9178)) <= 0.0002, `Expected marker near -19.9178, got ${navCheck.markerLat}`);
  assert.strictEqual(navCheck.pulseAnim, 'azMarkerRipple');
  assert.strictEqual(navCheck.orbePing, true);
  assert.strictEqual(navCheck.centerFabTriggeredPulse, true, 'Center FAB should trigger Pulso sonar cycle as well');
  assert.strictEqual(navCheck.northBearing, 0);
  assert(Math.abs(navCheck.bearingImmediateBlueFab - 95) < 30, `Center button failed immediate Orbe bearing rotation: ${navCheck.bearingImmediateBlueFab}`);
  assert(navCheck.zoomImmediateBlueFab >= 16.5, `Center button failed immediate zoom to cursor: ${navCheck.zoomImmediateBlueFab}`);
  assert(Math.abs(navCheck.bearingAfterBlueFab - 95) < 30, `Blue center button failed to rotate map to facing direction: ${navCheck.bearingAfterBlueFab}`);
  assert(navCheck.zoomAfterBlueFab >= 16.5, `Blue center button failed to zoom to cursor: ${navCheck.zoomAfterBlueFab}`);

  // 5) Dark theme + Satellite + Clusters + Optional layers + K9 + APH + Radio
  const feat = await evalJs(`(async () => {
    if (document.body.classList.contains('az-map-expanded')) document.getElementById('azExpandMapScreenBtn').click();
    await new Promise(r => setTimeout(r, 250));
    window.azApplyMapTheme('dark');
    const m = window.azGeoMap;
    for (let i = 0; i < 35; i++) {
      await new Promise(r => setTimeout(r, 150));
      if (m.getStyle() && m.getSource('az-local-src') && m.getSource('az-saved-pins-src')) break;
    }
    window.AzTac.toggleSatelliteMode();
    await new Promise(r => setTimeout(r, 350));
    window.AzTac.toggleSatelliteMode();
    await new Promise(r => setTimeout(r, 350));
    document.querySelector('#azGeoLayerChips [data-layer="relevo"]').click();
    const houseChip = document.querySelector('#azGeoLayerChips [data-layer="housenumber"]');
    const houseStartedOn = houseChip?.classList.contains('is-on');
    if (houseChip && !houseStartedOn) houseChip.click();
    await new Promise(r => setTimeout(r, 300));
    window.azimuteSetBloodhoundTarget('Alpha', -19.915, -43.935, 'pin', 'k1');
    window.azimuteSetBloodhoundTarget('Bravo', -19.923, -43.942, 'pin', 'k2');
    for (let i = 0; i < 15; i++) {
      if ((m.getSource('az-bloodhound-src')?._data?.features?.length || 0) === 2) break;
      await new Promise(r => setTimeout(r, 100));
    }
    const k9Lines = m.getSource('az-bloodhound-src')?._data?.features?.length;
    document.getElementById('azStopBloodhoundBtn')?.click();
    const aphNotInInitialDom = !document.getElementById('offlineAphProtocolModal');
    await window.azimuteLoadAphModule();
    window.openOfflineAphProtocol('hemorragia');
    const aphVisible = !document.getElementById('offlineAphProtocolModal')?.classList.contains('hidden');
    window.closeOfflineAphProtocol();
    window.azOpenRadioConvModal();
    const radioOpen = document.getElementById('azRadioConvModal').classList.contains('is-open');
    document.getElementById('azCloseRadioConvBtn')?.click();
    // AzCrypto AES-GCM + AzVoiceTactical + AzPmtiles + Adaptive GPU/3D check
    const cryptoCipher = await window.AzCrypto.encryptJson({ ok: true, num: 412 }, 'PMMG01');
    const cryptoDec = await window.AzCrypto.decryptJson(cryptoCipher, 'PMMG01');
    const cryptoOk = cryptoCipher.startsWith('az1:') && cryptoDec?.num === 412;
    const voiceOk = window.AzVoiceTactical?.version === '3.2.0' && window.AzVoiceJarvis?.toNatoPhonetic('Ponto B') === 'Ponto Bravo';
    const pmtilesOk = window.AzPmtiles?.version === '3.0.2' && window.AzPmtiles?.zxyToTileId(1, 1, 1) === 3;
    window.azSetMapQualityMode('eco');
    const qualityEco = window.azGetMapQualityMode() === 'eco';
    const pixelRatioEco = m.getPixelRatio();
    window.azSetMapQualityMode('high');
    const pixelRatioHigh = m.getPixelRatio();
    const expectedHighPr = Math.min(window.devicePixelRatio || 1.75, 2.0);
    window.azSetMapQualityMode('auto');
    const pixelRatioAuto = m.getPixelRatio();
    // Nexos SDK v3.0 & DJI M3E plotting + RPAS UI check
    const nexosOk = window.AzNexos?.version === '3.0.0';
    window.AzNexos.sync.clearOutbox();
    window.AzNexos.sync.enqueue('e2e_check', { ok: true });
    const outboxLen = window.AzNexos.sync.getOutbox().length;
    window.AzNexos.sync.clearOutbox();
    const m3eOk = window.AzDjiM3e?.plotTelemetry({
      lat: -19.9188,
      lng: -43.9382,
      relAltM: 65,
      gimbalYawDeg: 110,
      isThermal: true,
      lrfTarget: { lat: -19.9205, lng: -43.9360, distanceM: 295 }
    }, false);
    const m3eSrcFeatures = m.getSource('az-dji-m3e-src')?._data?.features?.length || 0;
    window.AzDjiM3e?.clearMapLayers();
    window.toggleRpasDjiM3eBox(true);
    const m3ePanelOpen = !document.getElementById('rpasDjiM3eExpandableBody')?.classList.contains('hidden');
    window.toggleRpasDjiM3eBox(false);
    // Mission Modes + QTH Trusted Badge UI check
    window.azSetMissionMode('patrol');
    const patrolHiddenDraw = getComputedStyle(document.getElementById('azLockMapDrawBtn')).display === 'none';
    window.azSetMissionMode('aero');
    const aeroShortcutVisible = getComputedStyle(document.getElementById('azMissionAeroShortcutBtn')).display !== 'none';
    window.azSetMissionMode('tactical');
    window.AzRuntime.events.emit(window.AzContracts.TOPICS.NEXO_QTH_UPDATED, window.AzContracts.createTrustedDatum({
      value: { fullAddress: 'Rua da Bahia, nº 1420', numberKind: 'exact' },
      source: 'unit-e2e',
      confidence: 'exact'
    }));
    const qthBannerText = document.getElementById('hudMapQthLine')?.textContent || '';
    const qthBadgeExact = document.getElementById('hudMapQthConfBadge')?.classList.contains('is-exact');

    // QR Tatico Offline dialog + import + P2P snapshot merge + NEXO 5-stage real route % + Sim log pickup
    window.AzQrSync.openShareModal({ kind: 'PIN', lat: -19.9191, lng: -43.9386, label: 'PONTO QR', colorHex: '#EF4444' });
    const qrDialogOpen = document.getElementById('azQrSyncDialog')?.open === true;
    const qrSvgLen = document.querySelectorAll('#azQrSvgContainer svg rect').length;
    document.getElementById('azQrCloseBtn')?.click();

    const pinsBeforeQr = window.AzTac.tac.pins.length;
    const qrImportRes = window.AzQrSync.applyImportedTarget('AZQR1|LRF|-19.9165|-44.0812|ALVO QR E2E|#EF4444|gpe|alvo');
    const pinsAfterQr = window.AzTac.tac.pins.length;

    await window.AzTac.handleIncomingPacket({
      kind: 'sync_snapshot',
      uid: 'peer_e2e',
      pins: [{ id: 'snap_pin_1', type: 'custom', label: 'PIN P2P SNAP', rawTitle: 'PIN P2P SNAP', colorHex: '#22C55E', lng: -43.937, lat: -19.918 }]
    });
    const pinsAfterSnap = window.AzTac.tac.pins.length;
    await window.AzTac.handleIncomingPacket({
      kind: 'sync_snapshot',
      uid: 'peer_e2e',
      pins: [{ id: 'snap_pin_1', type: 'custom', label: 'PIN P2P SNAP', rawTitle: 'PIN P2P SNAP', colorHex: '#22C55E', lng: -43.937, lat: -19.918 }]
    });
    const pinsAfterDupSnap = window.AzTac.tac.pins.length;

    const briefing = await window.AzNexo.runCycle([[-43.9400, -19.9178], [-43.9344, -19.9178]]);
    const nexoPctBadgeText = document.getElementById('azNexoRoutePctBadge')?.textContent || '';

    let simEventReceived = false;
    window.AzRuntime.events.on('sim:session_completed', function (log) {
      if (log && log.id === 'sim_e2e_1') simEventReceived = true;
    });
    localStorage.setItem('az_sim_last_completed_v1', JSON.stringify({ id: 'sim_e2e_1', score: 200, targetsLocked: 2, _consumed: false }));
    window.AzNexos.native.flushPendingSimLog();

    document.getElementById('azOpenLockQthDialogBtn')?.click();
    const lockDialogOpen = document.getElementById('azLockQthDialog')?.open === true;
    const lockStreetText = document.getElementById('azLockQthStreetVal')?.textContent || '';
    const lockSuburbText = document.getElementById('azLockQthSuburbVal')?.textContent || '';
    document.getElementById('azLockQthCloseBtn')?.click();

    // Drone Live Opt-In Banner + Floating PiP + Geo Snapshot + Publisher check
    const liveStreamUrl = window.location.origin + '/icon-192x192.png';
    await window.AzTac.handleIncomingPacket({
      kind: 'drone_live_meta',
      uid: 'pilot_e2e',
      broadcasterUid: 'pilot_e2e',
      broadcasterQra: 'AGUIA-01',
      streamId: 'dlv_e2e_1',
      mode: 'snapshot',
      url: liveStreamUrl,
      active: true
    });
    const optInVisibleBeforeWatch = getComputedStyle(document.getElementById('azDroneLiveOptInBanner')).display === 'flex';
    const pipClosedBeforeWatch = !document.getElementById('azDroneLivePip').classList.contains('is-open');
    document.getElementById('azDroneLiveWatchBtn')?.click();
    await new Promise(r => setTimeout(r, 350));
    const pipOpenAfterWatch = document.getElementById('azDroneLivePip').classList.contains('is-open');
    const pinsBeforeDroneSnap = window.AzTac.tac.pins.length;
    document.getElementById('azDronePipSnapBtn')?.click();
    const pinsAfterDroneSnap = window.AzTac.tac.pins.length;
    document.getElementById('azDronePipCloseBtn')?.click();
    const pipClosedAfterClose = !document.getElementById('azDroneLivePip').classList.contains('is-open');
    const optInRestored = getComputedStyle(document.getElementById('azDroneLiveOptInBanner')).display === 'flex';
    await window.AzTac.handleIncomingPacket({ kind: 'drone_live_stop', uid: 'pilot_e2e', broadcasterUid: 'pilot_e2e', streamId: 'dlv_e2e_1' });

    window.AzTac.tac.roomCode = 'PMMG01';
    await window.azTogglePilotOverlayHud();
    const pilotOvlActiveEco = window.AzNexos.native.isPilotOverlayActive() && window.azGetMapQualityMode() === 'eco';
    await window.azTogglePilotOverlayHud();
    const pilotOvlStopped = !window.AzNexos.native.isPilotOverlayActive();
    window.AzTac.tac.roomCode = '';
    window.azSetMapQualityMode('auto');

    // KML / KMZ Pilot 2 Export + Offline QTH cache check in Chromium
    const kmzExportRes = window.AzKmlExport.exportMissionFile('kmz', {
      title: 'E2E PILOT2',
      pins: [{ id: 'ep1', label: 'ALVO KML', type: 'gpe', lat: -19.9191, lng: -43.9386 }]
    });
    await window.AzIdb.recordAddressSample({ lat: -19.92500, lon: -43.95000, street: 'Av. Contorno', number: '100', suburb: 'Prado', city: 'BH' });
    await window.AzIdb.recordAddressSample({ lat: -19.92500, lon: -43.94840, street: 'Av. Contorno', number: '300', suburb: 'Prado', city: 'BH' });
    const e2eOffQth = await window.AzIdb.lookupOfflineQth(-19.92500, -43.94920);

    // Unified boot check (AuthGate unlocked, no legacy login modal, no footer collapse/discrete back), Stadiums, Limpeza de Dados
    const directUnifiedBootOk = !document.getElementById('azimuteLoginModal')
      && window.AzAuth?.isAuthenticated?.() === true
      && !document.getElementById('azNavChevronToggleBtn')
      && !document.getElementById('azDiscreteBackBtn')
      && !document.getElementById('azFooterCollapseBtn')
      && !document.getElementById('nexoCentralBackBtn')
      && Boolean(document.getElementById('azUnifiedBackBtn'));

    await Promise.all([
      window.azimuteLoadViewModule?.('estadios'),
      window.azimuteLoadViewModule?.('configuracoes'),
      window.azimuteLoadViewModule?.('atalhos'),
      window.azimuteLoadViewModule?.('regioes')
    ]);

    const minSvg = document.querySelector('#sub-min-mapa svg');
    const mrvSvg = document.querySelector('#sub-mrv-mapa svg');
    const indSvg = document.querySelector('#sub-ind-mapa svg');
    const minSvgHtml = minSvg?.outerHTML || '';
    const mrvSvgHtml = mrvSvg?.outerHTML || '';
    const indSvgHtml = indSvg?.outerHTML || '';
    const stadiumMapsOk = (
      minSvgHtml.includes('PORTÃO E • LARANJA') &&
      minSvgHtml.includes('PORTÃO F • VERMELHO NORTE') &&
      minSvgHtml.includes('AV. REI PELÉ') &&
      mrvSvgHtml.includes('CRISTINA M. DE ASSIS') &&
      mrvSvgHtml.includes('R. WALFRIDO MENDES') &&
      indSvgHtml.includes('BLOCO PITANGUI (NORTE)') &&
      indSvgHtml.includes('EDIFÍCIO') &&
      !minSvg?.querySelector('text[transform]') &&
      !mrvSvg?.querySelector('text[transform]') &&
      !indSvg?.querySelector('text[transform]') &&
      (document.getElementById('sub-ind-interna')?.textContent || '').includes('Rua Ismênia Tunes')
    );

    window.azOpenStadiumFullscreen?.('mineirao', 'Mineirao Teste', 'svgMapaMineirao');
    const stadiumFsOpen = document.getElementById('azStadiumFullscreenModal')?.open === true;
    document.getElementById('azStadiumFsZoomInBtn')?.click();
    const stadiumFsTransform = document.getElementById('azStadiumFsCanvasWrap')?.style.transform || '';
    window.azCloseStadiumFullscreen?.();
    const stadiumFullscreenOk = stadiumFsOpen && stadiumFsTransform.includes('scale(1.5');

    const ajustesNewControlsOk = (
      Boolean(document.getElementById('azChkImmersiveFullscreen')) &&
      document.getElementById('azChkImmersiveFullscreen').checked === true &&
      Boolean(document.getElementById('azChkBlockExternalNotifs')) &&
      Boolean(document.getElementById('azHospPrefSelect')) &&
      Boolean(document.getElementById('azNavAppPrefSelect'))
    );
    const navMultiUrlIos = (() => {
      const orig = window.azBuildExternalNavUrl?.(-19.9242, -43.9317, 'HPS');
      return typeof orig === 'string' && orig.includes('-19.9242');
    })();

    const waSubTxt = document.getElementById('azWaGroupSubtitle')?.textContent || '';
    const waRmPh = document.getElementById('azWaRoomInput')?.getAttribute('placeholder') || '';
    const hasPassInp = Boolean(document.getElementById('azWaRoomPassInput') && document.getElementById('azDockRoomPassInput'));
    const rJoinOk = window.AzTac.verifyAndJoinRoom({ qra: 'OP1', room: 'SALA-TESTE-E2E', password: 'PASS1', connect: false });
    const rWrongPass = window.AzTac.verifyAndJoinRoom({ qra: 'OP2', room: 'SALA-TESTE-E2E', password: 'ERRADA', connect: false });
    const rRightPass = window.AzTac.verifyAndJoinRoom({ qra: 'OP2', room: 'SALA-TESTE-E2E', password: 'PASS1', connect: false });
    window.AzTac.clearRoomMetaEntry('SALA-TESTE-E2E');
    window.AzTac.tac.roomCode = '';
    window.AzTac.tac.roomPassHash = '';
    const roomAuthOk = !waSubTxt.includes('PMMG01') && !waRmPh.includes('PMMG01') && hasPassInp && rJoinOk.ok === true && rJoinOk.created === true && rWrongPass.ok === false && rWrongPass.reason === 'wrong_password' && rRightPass.ok === true;

    const nexoBtnInFuncoes = Boolean(document.querySelector('#view-atalhos #azFuncoesNexoBtn'));
    window.azOpenNexoModal?.();
    const nexoModalOpen = document.getElementById('azNexoModal')?.open === true;
    window.AzNexoCentral?.switchModalSubTab?.('central');
    const nexoCityInp = document.getElementById('azNexoWebCityInput');
    if (nexoCityInp) nexoCityInp.value = 'Juiz de Fora, MG';
    document.getElementById('azNexoWebPrepareBtn')?.click();
    let nexoPromptGenerated = false;
    for (let i = 0; i < 20; i++) {
      if ((document.getElementById('azNexoWebPromptOut')?.value || '').includes('Juiz de Fora')) {
        nexoPromptGenerated = true;
        break;
      }
      await new Promise(r => setTimeout(r, 150));
    }
    window.AzNexoCentral?.switchModalSubTab?.('ia');
    const nexoReportA = document.getElementById('azNexoWebReportAInput');
    if (nexoReportA) {
      nexoReportA.value = JSON.stringify({
        resumo: 'Juiz de Fora verificada via ponte web.',
        territorio: ['BR-040 acesso principal'],
        fontes: ['IBGE', 'INMET'],
        pontos: [{ nome: 'Centro JF', lat: -21.7642, lon: -43.3503, categoria: 'apoio' }]
      });
    }
    document.getElementById('azNexoWebConsolidateBtn')?.click();
    let nexoSavedMission = false;
    for (let i = 0; i < 25; i++) {
      nexoSavedMission = (window.AzNexoCentral?.listMissions?.() || []).some(ms => String(ms.city || '').includes('Juiz de Fora'));
      if (nexoSavedMission && document.getElementById('azNexoWebPreviewBox')?.style.display === 'flex') break;
      await new Promise(r => setTimeout(r, 150));
    }
    const nexoPreviewShown = document.getElementById('azNexoWebPreviewBox')?.style.display === 'flex';
    window.azCloseNexoModal?.();
    const nexoFuncoesOk = nexoBtnInFuncoes && nexoModalOpen && nexoPromptGenerated && nexoSavedMission && nexoPreviewShown;

    const deslocBtnInFuncoes = Boolean(document.querySelector('#view-atalhos #azFuncoesDeslocamentoBtn'));
    window.azOpenDeslocamentoModal?.();
    const deslocPlanRes = await window.AzDeslocamento?.planTrip({ origin: 'Belo Horizonte', dest: 'Juiz de Fora', kmPerLiter: 11, forceOffline: true });
    window.AzDeslocamento?.selectRouteIndex(1);
    const deslocRoutesRendered = document.querySelectorAll('#azDeslocRoutesList [data-desloc-route-idx]').length >= 2;
    const deslocModalOpen = document.getElementById('azDeslocamentoModal')?.open === true;
    window.azCloseDeslocamentoModal?.();
    const deslocamentoOk = deslocBtnInFuncoes && deslocModalOpen && deslocPlanRes?.ok === true && deslocRoutesRendered;

    const rpasSimCard = document.querySelector('#view-rpas #rpasSim3dCard');
    const rpasSimPenultimateOk = Boolean(
      rpasSimCard &&
      rpasSimCard.nextElementSibling?.id === 'rpasPilotMaterialsCard' &&
      !rpasSimCard.nextElementSibling.nextElementSibling
    );
    const rpasSimClosedDefaultOk = Boolean(document.getElementById('rpasSim3dExpandableBody')?.classList.contains('hidden'));
    window.azLaunchEmbeddedSim3d?.();
    const simFrameSrc = document.getElementById('rpasSim3dFrame')?.getAttribute('src') || '';
    const rpasSimOk = Boolean(rpasSimCard) && rpasSimPenultimateOk && rpasSimClosedDefaultOk && simFrameSrc.includes('simulador.html?embed=1');
    window.toggleRpasSim3dBox?.(false);

    const shakeBoxExists = Boolean(document.getElementById('boxAjustesSec-nav_emergencia'))
      && ['nav_emergencia', 'nexo_voz', 'mapas_offline', 'inicio_exibicao', 'seguranca_aparelho'].every(k => Boolean(document.getElementById('boxAjustesSec-' + k)))
      && !document.getElementById('boxAjustesSec-sistema_drones')
      && document.querySelectorAll('#azTestTtsVoiceBtn').length === 1
      && (document.getElementById('azShakeModeSelect')?.value === 'hospital');
    window.AzTac.tac.roomCode = 'SALA-PTT';
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'u', code: 'KeyU', keyCode: 85, which: 85, bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'U', code: 'KeyU', keyCode: 85, which: 85, bubbles: true }));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', code: 'KeyO', keyCode: 79, which: 79, bubbles: true }));
    const uKeyBlockedOk = window.AzTac.tac.isRecordingPtt === false;
    const p2ArmOk = typeof window.AzPttBridge?.armP2HeadsetSession === 'function' && window.AzPttBridge.armP2HeadsetSession() === true && Boolean(navigator.mediaSession?.metadata?.title?.includes('AZIMUTE'));
    const p2MatchOk = typeof window.AzPttBridge?.isP2HeadsetKeyEvent === 'function'
      && window.AzPttBridge.isP2HeadsetKeyEvent({ key: 'HeadsetHook', code: '', keyCode: 79 }) === true
      && window.AzPttBridge.isP2HeadsetKeyEvent({ key: 'Unidentified', code: '', keyCode: 179 }) === true
      && window.AzPttBridge.isP2HeadsetKeyEvent({ key: 'u', code: 'KeyU', keyCode: 85 }) === false;
    const hwDownOk = window.AzPttBridge?.handleHardwarePttEvent('down', 79, { fromNative: true }) === true;
    const hwUpOk = window.AzPttBridge?.handleHardwarePttEvent('up', 79, { fromNative: true }) === true;
    const hwPttOk = uKeyBlockedOk && p2ArmOk && p2MatchOk && hwDownOk && hwUpOk;
    window.AzTac.tac.roomCode = '';
    if (window.AzTac.tac.isRecordingPtt) window.AzTac.stopSelectedPtt();
    window.AzPttBridge?.resetHardwareHoldState?.();

    localStorage.setItem('azimute_auth', 'ok');
    localStorage.setItem('az_geo_pins_v1', '[{"id":"p_test"}]');
    window.toggleAjustesSectionBox('limpeza_dados', true);
    await window.azExecuteDataCleanup('tactical_state');
    await window.azExecuteDataCleanup('offline_qth');
    const cleanupOk = (
      localStorage.getItem('azimute_auth') === 'ok' &&
      localStorage.getItem('az_geo_pins_v1') === null &&
      !document.getElementById('boxAjustesSec-limpeza_dados').classList.contains('hidden') &&
      (document.getElementById('azCleanQthVal')?.textContent || '').startsWith('0 reg.')
    );

    // 5 Fixed Corridors Footer + Territories / NOMAD hub
    const unidadesEstadiosOk = Boolean(document.querySelector('#view-regioes #unidadesCardEstadios'));
    const bnavGpsBtn = document.getElementById('bnav-gps');
    const bnavRegBtn = document.getElementById('bnav-regioes');
    const visibleFooterIds = Array.from(document.querySelectorAll('#mobileBottomNavGrid > button'))
      .filter(el => !el.classList.contains('hidden'))
      .map(el => el.id);
    const expectedFooterOrder = ['bnav-home', 'bnav-regioes', 'bnav-gps', 'bnav-saude', 'bnav-nexo', 'bnav-atalhos', 'bnav-configuracoes'];
    const footerNexoSlotOk = Boolean(
      bnavGpsBtn && !bnavGpsBtn.classList.contains('hidden') &&
      bnavRegBtn && !bnavRegBtn.classList.contains('hidden') &&
      !document.getElementById('azFooterCollapseBtn') &&
      JSON.stringify(visibleFooterIds) === JSON.stringify(expectedFooterOrder)
    );
    window.showView('estadios');
    const estadiosHighlightsUnidadesOk = Boolean(
      document.getElementById('bnav-regioes')?.classList.contains('bnav-active') === true &&
      !document.getElementById('azUnifiedBackBtn')?.classList.contains('hidden')
    );

    window.showView('home');
    window.renderQuickAccessGrid?.();
    const qaLabels = Array.from(document.querySelectorAll('#homeQuickAccessGrid button, #homeQuickAccessGrid a')).map(b => (b.textContent || '').trim());
    const homeQuickAccessOk = qaLabels.length >= 6 &&
      qaLabels.includes('SCANNER') &&
      qaLabels.some(t => /^EST[AÁ]DIOS$/i.test(t)) &&
      !qaLabels.some(t => /^Drones$/i.test(t)) &&
      qaLabels.every(t => t === t.toUpperCase());
    // Verify Home has NO bulky NEXO box, NO duplicated radio card, and ZERO visible white fallback borders
    const whiteBorderEls = Array.from(document.querySelectorAll('#view-home *')).filter(el => {
      const cs = getComputedStyle(el);
      if (parseFloat(cs.borderTopWidth) <= 0 || cs.borderTopStyle === 'none') return false;
      return cs.borderTopColor === 'rgb(255, 255, 255)' || cs.borderTopColor === 'rgb(229, 231, 235)' || cs.borderTopColor === 'rgb(242, 240, 234)';
    }).map(el => el.id || el.className);
    const hasWhiteBorderOnHome = whiteBorderEls.length > 0;
    const homeUiUxOk = document.getElementById('homeNexoEntryCard') === null && document.getElementById('homeQuickRadio')?.classList.contains('hidden') === true && !hasWhiteBorderOnHome;

    // Compact Meta-AI orb visible on Home: short tap triggers headless HUD without leaving Home, Chat NEXO button opens view-nexo explicitly
    window.AzNexoOrchestrator?.clearConversationLog?.();
    const defaultVoiceChipBeforeOrbVal = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim();
    const voiceEventsBeforeOrb = (window.__azVoiceEvents || []).slice(-6);
    const defaultVoiceChipBeforeOrbOk = defaultVoiceChipBeforeOrbVal === 'OFFLINE PRONTO' || defaultVoiceChipBeforeOrbVal === 'FALANDO';
    const orbBtn = document.getElementById('azNexoOrbBtn');
    const copilotOrbVisibleHome = Boolean(orbBtn && document.getElementById('azNexoCopilotWidget')?.style.display === 'flex');
    if (orbBtn) {
      orbBtn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0 }));
      orbBtn.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0 }));
    }
    const stayedOnHomeAfterOrbTap = !document.getElementById('view-home')?.classList.contains('hidden');
    const headlessHudPopupOpenOk = document.getElementById('azNexoHudPopup')?.style.display === 'block';
    const chatNexoHudBtn = Array.from(document.querySelectorAll('#azNexoHudPopup button')).find(b => /Chat N(EXO|OMAD)|Abrir NOMAD/i.test(b.textContent || ''));
    if (chatNexoHudBtn) chatNexoHudBtn.click();
    else window.showView('nexo');
    const nexoTabVisibleOk = stayedOnHomeAfterOrbTap && headlessHudPopupOpenOk && !document.getElementById('view-nexo')?.classList.contains('hidden');
    let nexoIntroGreetingOk = false;
    let nexoIntroSample = '';
    for (let i = 0; i < 30; i++) {
      const introTxt = document.getElementById('nexoCentralChatFeed')?.textContent || '';
      nexoIntroSample = introTxt.slice(0, 160);
      if (introTxt.includes('QTH atual') && !/\\b(Bom dia|Boa tarde|Boa noite|senhor|operador|Permita-me)\\b/i.test(introTxt)) {
        nexoIntroGreetingOk = true;
        break;
      }
      await new Promise(r => setTimeout(r, 40));
    }
    const voiceFixedDefaultsOk = Boolean(
      document.getElementById('azVoiceCloneEnabledChk')?.checked === true &&
      document.getElementById('azVoiceAutoNexoChk')?.checked === true &&
      document.getElementById('azChkNexoWakeWord')
    );
    window.AzVoiceTactical?.setCloneConfig({ autoReplyNexo: false });
    const nPromptInp = document.getElementById('nexoCentralPromptInput');
    if (nPromptInp) nPromptInp.value = 'Vou viajar para Teofilo Otoni amanha e ficar 15 dias em servico de recobrimento';
    document.getElementById('nexoCentralSendBtn')?.click();
    // 0ms optimistic render: user prompt bubble & Processando card must appear immediately right after synchronous click
    const nexoOptimisticImmediateOk = (document.getElementById('nexoCentralChatFeed')?.textContent || '').includes('Teofilo Otoni');
    let nexoMissionSkillE2eOk = false;
    let nexoMissionSample = '';
    for (let i = 0; i < 120; i++) {
      await new Promise(r => setTimeout(r, 60));
      const feedTxt = document.getElementById('nexoCentralChatFeed')?.textContent || '';
      const btnLabels = Array.from(document.querySelectorAll('#nexoCentralChatFeed button')).map(b => (b.textContent || '').trim());
      nexoMissionSample = JSON.stringify({ txt: feedTxt.slice(-220), btns: btnLabels });
      if (
        nexoOptimisticImmediateOk &&
        feedTxt.includes('Teofilo Otoni') &&
        feedTxt.includes('19o BPM') &&
        btnLabels.includes('Google Maps') &&
        btnLabels.includes('Waze') &&
        btnLabels.includes('Mapa') &&
        btnLabels.includes('AZIMUTE') &&
        btnLabels.includes('Preparar Missao Offline')
      ) {
        nexoMissionSkillE2eOk = true;
        break;
      }
    }
    if (nPromptInp) nPromptInp.value = 'Onde fica o mapa dos estadios?';
    document.getElementById('nexoCentralSendBtn')?.click();
    let nexoOrchestratorReplyOk = false;
    for (let i = 0; i < 15; i++) {
      await new Promise(r => setTimeout(r, 40));
      const feedTxt = document.getElementById('nexoCentralChatFeed')?.textContent || '';
      if (feedTxt.includes('Unidades') && feedTxt.includes('Estadios')) {
        nexoOrchestratorReplyOk = true;
        break;
      }
    }
    window.AzNexoOrchestrator?.setCopilotEnabled(false);
    window.showView('home');
    const copilotHiddenAfterOff = document.getElementById('azNexoCopilotWidget')?.style.display === 'none';
    window.AzNexoOrchestrator?.setCopilotEnabled(true);
    window.AzNexoOrchestrator?.clearConversationLog();

    // Regression: NEXO tab is 100% operational without config chrome; discrete shortcut opens Ajustes > Perfil / Integracao IA (#boxAjustesSec-conta_medica)
    window.showView('nexo');
    window.AzNexoOrchestrator?.syncBrainStatusBadge?.();
    const defaultOfflineBadgeOk = /Modo Offline Local/i.test(document.getElementById('nexoActiveBrainBadge')?.textContent || '');
    const nexoTabCleanOk = document.getElementById('nexoToggleConfigBtn') === null &&
      document.getElementById('nexoOfflineNoticeBar')?.classList.contains('hidden') === false &&
      Boolean(document.getElementById('nexoOpenAiSettingsBtn'));
    const defaultVoiceChipActual = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim();
    const defaultVoiceChipOk = defaultVoiceChipBeforeOrbOk && (defaultVoiceChipActual === 'OFFLINE PRONTO' || defaultVoiceChipActual === 'ERRO PERMISSAO MICROFONE');
    const _prevFetchLiveWeb = window.AzNexoCentral?.fetchLiveWebSearch;
    if (window.AzNexoCentral) window.AzNexoCentral.fetchLiveWebSearch = async () => ({ ok: false });
    if (nPromptInp) nPromptInp.value = 'Me conte uma curiosidade sobre astronomia';
    document.getElementById('nexoCentralSendBtn')?.click();
    let connectAiBubbleBtn = null;
    for (let i = 0; i < 40; i++) {
      await new Promise(r => setTimeout(r, 40));
      connectAiBubbleBtn = Array.from(document.querySelectorAll('#nexoCentralChatFeed button')).find(b => /Ajustes|Perfil IA/i.test(b.textContent || ''));
      if (connectAiBubbleBtn) break;
    }
    if (window.AzNexoCentral && _prevFetchLiveWeb) window.AzNexoCentral.fetchLiveWebSearch = _prevFetchLiveWeb;
    const feedBtnsSnapshot = Array.from(document.querySelectorAll('#nexoCentralChatFeed button')).map(b => (b.textContent || '').trim());
    const aiPanelClosedBeforeBtn = window.azimuteCurrentViewId === 'nexo' && document.getElementById('azNomadPane_config')?.classList.contains('hidden') === true;
    if (connectAiBubbleBtn) connectAiBubbleBtn.click();
    let aiPanelOpenAfterBtn = false;
    for (let i = 0; i < 15; i++) {
      await new Promise(r => setTimeout(r, 40));
      if (
        window.azimuteCurrentViewId === 'nexo' &&
        document.getElementById('azNomadPane_config')?.classList.contains('hidden') === false &&
        document.getElementById('nexoAiConfigPanel')
      ) {
        aiPanelOpenAfterBtn = true;
        break;
      }
    }
    const nexoConnectAiButtonOk = Boolean(
      nexoTabCleanOk &&
      connectAiBubbleBtn &&
      aiPanelClosedBeforeBtn &&
      aiPanelOpenAfterBtn
    );
    window.AzNexoOrchestrator?.openNomadTab?.('chat');
    window.AzNexoOrchestrator?.clearConversationLog();

    document.getElementById('nexoOpenAiSettingsBtn')?.click();
    await new Promise(r => setTimeout(r, 80));
    const aiPanelOpenOk = window.azimuteCurrentViewId === 'nexo' &&
      document.getElementById('azNomadPane_config')?.classList.contains('hidden') === false;
    const visBtn = document.getElementById('azToggleKeysVisBtn');
    const singleKeyInpEl = document.getElementById('azAiSingleKeyInp');
    const singleKeyBg = singleKeyInpEl ? getComputedStyle(singleKeyInpEl).backgroundColor : '';
    const singleKeySolidOk = singleKeyBg === 'rgb(22, 22, 22)';
    const keyVisTypeBefore = singleKeyInpEl?.type;
    visBtn?.click();
    const keyVisTypeAfterShow = singleKeyInpEl?.type;
    visBtn?.click();
    const keyVisToggleOk = Boolean(visBtn && keyVisTypeBefore === 'password' && keyVisTypeAfterShow === 'text' && singleKeyInpEl?.type === 'password');
    window.AzNexoAi?.applySingleKey?.('AIza' + 'E2eTempKey1');
    const singleKeyGeminiDetected = window.AzNexoAi?.getActiveBrainProvider?.() === 'gemini';
    document.getElementById('azAiClearKeyBtn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const singleKeyOfflineResetOk = window.AzNexoAi?.getActiveBrainProvider?.() === 'offline' && (singleKeyInpEl?.value || '') === '';
    const aiDiagUiOk = Boolean(
      singleKeyInpEl &&
      singleKeySolidOk &&
      document.getElementById('azAiTestConnBtn') &&
      document.getElementById('azAiClearKeyBtn') &&
      document.getElementById('azAiConnStatusBox') &&
      /Salvar Chave/i.test(document.getElementById('azAiSaveConfigBtn')?.textContent || '') &&
      keyVisToggleOk &&
      singleKeyGeminiDetected &&
      singleKeyOfflineResetOk
    );
    await window.AzVoiceTactical?.saveVoiceSampleFile('data:audio/mpeg;base64,SUQzAw==', 'voz_tatica_21s.mp3');
    let saveBtnSpokeCount = 0;
    const origSpeakDynamic = window.AzVoiceTactical?.speakDynamic;
    if (window.AzVoiceTactical && typeof origSpeakDynamic === 'function') {
      window.AzVoiceTactical.speakDynamic = async function (txt, opts) {
        if (opts && opts.bypassMute) saveBtnSpokeCount += 1;
        return origSpeakDynamic.apply(this, arguments);
      };
    }
    document.getElementById('azAiSaveConfigBtn')?.click();
    await new Promise(r => setTimeout(r, 80));
    if (window.AzVoiceTactical && typeof origSpeakDynamic === 'function') {
      window.AzVoiceTactical.speakDynamic = origSpeakDynamic;
    }
    const voiceAutoEnabledOk = Boolean(
      document.getElementById('azVoiceCloneEnabledChk')?.checked === true &&
      (document.getElementById('azVoiceCloneStatusTxt')?.textContent || '').includes('voz_tatica_21s.mp3') &&
      saveBtnSpokeCount >= 1
    );
    await window.AzVoiceTactical?.clearVoiceProfile();
    window.AzVoiceTactical?.stop?.();
    window.AzNexoOrchestrator?.openNomadTab?.('chat');
    window.showView('nexo');

    const nexoVoiceUiDiag = {
      noLegacyCloneEndpoint: document.getElementById('azVoiceCloneEndpointInput') === null,
      noLegacyGemini: document.getElementById('azAiGeminiKeyInp') === null,
      noLegacyOpenAi: document.getElementById('azAiOpenAiKeyInp') === null,
      noLegacyGroq: document.getElementById('azAiGroqKeyInp') === null,
      noLegacyEleven: document.getElementById('azAiElevenKeyInp') === null,
      noLegacyProvSel: document.getElementById('azAiProviderSelect') === null,
      defaultOfflineBadgeOk,
      defaultVoiceChipBeforeOrbOk,
      defaultVoiceChipBeforeOrbVal,
      voiceEventsBeforeOrb,
      voiceEventsAtDiag: (window.__azVoiceEvents || []).slice(-8),
      defaultVoiceChipOk,
      defaultVoiceChipActual,
      voiceStateActual: window.AzVoiceTactical?.getVoiceState?.(),
      aiPanelOpenOk,
      aiDiagUiOk,
      singleKeySolidOk,
      singleKeyBg,
      keyVisToggleOk,
      singleKeyGeminiDetected,
      singleKeyOfflineResetOk,
      voiceFixedDefaultsOk,
      nexoConnectAiButtonOk,
      connectAiBtnTxt: connectAiBubbleBtn?.textContent || null,
      aiPanelClosedBeforeBtn,
      aiPanelOpenAfterBtn,
      feedBtnsSnapshot,
      hasSingleKeyInp: Boolean(singleKeyInpEl),
      hasVoiceClonePick: Boolean(document.getElementById('azVoiceClonePickBtn')),
      hasVoiceCloneFile: Boolean(document.getElementById('azVoiceCloneFileInput')),
      hasVoiceCloneChk: Boolean(document.getElementById('azVoiceCloneEnabledChk')),
      hasVoiceAutoChk: Boolean(document.getElementById('azVoiceAutoNexoChk')),
      hasTestTtsBtn: Boolean(document.getElementById('azTestTtsVoiceBtn')),
      hasClearVoiceBtn: Boolean(document.getElementById('azVoiceCloneClearBtn')),
      voiceAutoEnabledOk
    };
    const nexoVoiceUiOk = Boolean(
      nexoVoiceUiDiag.noLegacyCloneEndpoint &&
      nexoVoiceUiDiag.noLegacyGemini &&
      nexoVoiceUiDiag.noLegacyOpenAi &&
      nexoVoiceUiDiag.noLegacyGroq &&
      nexoVoiceUiDiag.noLegacyEleven &&
      nexoVoiceUiDiag.noLegacyProvSel &&
      defaultOfflineBadgeOk &&
      defaultVoiceChipOk &&
      aiPanelOpenOk &&
      aiDiagUiOk &&
      voiceFixedDefaultsOk &&
      nexoConnectAiButtonOk &&
      singleKeyInpEl &&
      nexoVoiceUiDiag.hasVoiceClonePick &&
      nexoVoiceUiDiag.hasVoiceCloneFile &&
      nexoVoiceUiDiag.hasVoiceCloneChk &&
      nexoVoiceUiDiag.hasVoiceAutoChk &&
      nexoVoiceUiDiag.hasTestTtsBtn &&
      nexoVoiceUiDiag.hasClearVoiceBtn &&
      voiceAutoEnabledOk
    );

    // Map font-guard + Scroll lock prevention + Vehicle GPS cruise dedup checks
    window.showView('gps');
    if (!document.getElementById('azGeoDrawerBody')?.classList.contains('is-open')) {
      document.getElementById('azGeoDrawerToggle')?.click();
    }
    m.setZoom(16.8);
    await new Promise(r => setTimeout(r, 200));
    const houseFont = m.getLayoutProperty('az-housenumber-layer', 'text-font');
    const mapFontGuardOk = Array.isArray(houseFont) && houseFont.length > 0 && !String(houseFont[0]).includes('Open Sans');

    // Sequential vehicle cruise fixes must keep Rumo GPS active without false stationary drop
    window.AzRuntime.gps.pushExternalFix({ latitude: -19.9175, longitude: -43.9370, accuracy: 10, speed: 12.5, heading: 90 });
    window.AzRuntime.gps.pushExternalFix({ latitude: -19.9173, longitude: -43.9368, accuracy: 10, speed: 12.5, heading: 90 });
    await new Promise(r => setTimeout(r, 450));
    const cruiseStatusTxt = document.getElementById('azGeoStatus')?.textContent || '';
    const vehicleCruiseOk = cruiseStatusTxt.includes('Rumo GPS') && !cruiseStatusTxt.includes('Parado');

    // Locking map pan enables touch-action: pan-y so user can scroll vertically across locked map
    const lockBtn = document.getElementById('azLockMapDrawBtn');
    lockBtn?.click();
    const lockPanClassOk = document.body.classList.contains('az-map-pan-locked') && getComputedStyle(document.getElementById('azGeoMap')).touchAction === 'pan-y';
    lockBtn?.click();

    // Expanding map and switching tabs must auto-clean az-map-expanded & leave vertical page scroll unblocked
    document.getElementById('azExpandMapScreenBtn')?.click();
    const wasExpBeforeSwitch = document.body.classList.contains('az-map-expanded');
    window.showView('configuracoes');
    const expCleanedOnTabLeave = wasExpBeforeSwitch && !document.body.classList.contains('az-map-expanded');
    const rootOverflowOk = getComputedStyle(document.documentElement).overflowX === 'clip' && getComputedStyle(document.body).overflowX === 'clip';
    window.scrollTo(0, 140);
    await new Promise(r => setTimeout(r, 80));
    const verticalScrollWorksOk = document.documentElement.scrollHeight > window.innerHeight ? window.scrollY > 0 : true;
    window.scrollTo(0, 0);
    window.showView('gps');
    if (!document.getElementById('azGeoDrawerBody')?.classList.contains('is-open')) {
      document.getElementById('azGeoDrawerToggle')?.click();
    }
    await new Promise(r => setTimeout(r, 150));

    return {
      darkLocal: !!m.getSource('az-local-src'),
      darkSaved: !!m.getSource('az-saved-pins-src'),
      hillshade: !!m.getLayer('az-hillshade-layer'),
      housenumberMinzoom: m.getLayer('az-housenumber-layer')?.minzoom,
      k9Lines,
      aphNotInInitialDom,
      aphVisible,
      radioOpen,
      cryptoOk,
      voiceOk,
      pmtilesOk,
      qualityEco,
      pixelRatioOk: pixelRatioEco === 1.0 && pixelRatioHigh === expectedHighPr && pixelRatioAuto === 1.25,
      pixelRatioEco,
      pixelRatioHigh,
      pixelRatioAuto,
      nexosOk,
      outboxLen,
      m3eOk,
      m3eSrcFeatures,
      m3ePanelOpen,
      patrolHiddenDraw,
      aeroShortcutVisible,
      qthBannerText,
      qthBadgeExact,
      qrDialogOpen,
      qrSvgLen,
      qrImportOk: qrImportRes.ok === true && pinsAfterQr === pinsBeforeQr + 1,
      snapIdempotent: pinsAfterSnap === pinsAfterQr + 1 && pinsAfterDupSnap === pinsAfterSnap,
      nexoRoutePct: briefing?.value?.route?.percent,
      nexoPctBadgeText,
      simEventReceived,
      lockDialogOpen,
      lockStreetText,
      lockSuburbText,
      roomAuthOk,
      nexoFuncoesOk,
      deslocamentoOk,
      rpasSimOk,
      shakeBoxExists,
      hwPttOk,
      droneLiveOptInOk: optInVisibleBeforeWatch && pipClosedBeforeWatch && pipOpenAfterWatch && pinsAfterDroneSnap === pinsBeforeDroneSnap + 1 && pipClosedAfterClose && optInRestored,
      pilotOverlayOk: pilotOvlActiveEco && pilotOvlStopped,
      kmlExportOk: kmzExportRes.ok === true && kmzExportRes.byteLength > 200,
      offlineQthInterpOk: e2eOffQth?.numberKind === 'estimated' && Number(e2eOffQth.number) >= 185 && Number(e2eOffQth.number) <= 215,
      directUnifiedBootOk,
      stadiumMapsOk,
      stadiumFullscreenOk,
      ajustesNewControlsOk,
      navMultiUrlIos,
      houseStartedOn,
      cleanupOk,
      unidadesEstadiosOk,
      footerNexoSlotOk,
      estadiosHighlightsUnidadesOk,
      homeQuickAccessOk,
      homeUiUxOk,
      nexoTabVisibleOk,
      nexoIntroGreetingOk,
      nexoIntroSample,
      nexoMissionSkillE2eOk,
      nexoMissionSample,
      nexoOrchestratorReplyOk,
      copilotToggleOk: copilotOrbVisibleHome && copilotHiddenAfterOff,
      nexoVoiceUiOk,
      nexoVoiceUiDiag,
      mapFontGuardOk,
      vehicleCruiseOk,
      scrollUnlockOk: lockPanClassOk && expCleanedOnTabLeave && rootOverflowOk && verticalScrollWorksOk,
      lockPanClassOk,
      expCleanedOnTabLeave,
      rootOverflowOk,
      verticalScrollWorksOk
    };
  })()`);
  const pxDark = await sampleMapPixels();
  assert(pxDark.nonBlackRatio > 0.5, `Dark map black screen check failed: ${pxDark.nonBlackRatio}`);
  assert.strictEqual(feat.darkLocal && feat.darkSaved && feat.hillshade && feat.aphNotInInitialDom && feat.aphVisible && feat.radioOpen, true);
  assert.strictEqual(feat.cryptoOk && feat.voiceOk && feat.pmtilesOk && feat.qualityEco && feat.pixelRatioOk, true);
  assert.strictEqual(feat.nexosOk && feat.m3eOk && feat.m3ePanelOpen, true);
  assert.strictEqual(feat.patrolHiddenDraw && feat.aeroShortcutVisible && feat.qthBadgeExact, true);
  assert.strictEqual(feat.qthBannerText, 'Rua da Bahia, nº 1420');
  assert.strictEqual(feat.outboxLen, 1);
  assert.strictEqual(feat.m3eSrcFeatures, 4);
  assert.strictEqual(feat.houseStartedOn, true, 'Housenumber layer should start ON by default');
  assert.strictEqual(feat.housenumberMinzoom, 15.8);
  assert.strictEqual(feat.k9Lines, 2);
  assert.strictEqual(feat.qrDialogOpen && feat.qrSvgLen > 80 && feat.qrImportOk, true);
  assert.strictEqual(feat.snapIdempotent && feat.simEventReceived && feat.lockDialogOpen, true);
  assert.strictEqual(feat.nexoRoutePct, 50);
  assert.strictEqual(feat.nexoPctBadgeText, 'ROTA 50%');
  assert.strictEqual(feat.lockStreetText, 'Rua da Bahia, nº 1420');
  assert(feat.lockSuburbText && !feat.lockSuburbText.includes('BAIRRO:') && !feat.lockStreetText.includes('QTH:'), 'Lock screen QTH must not duplicate BAIRRO: or QTH: labels: ' + JSON.stringify({ s: feat.lockStreetText, sub: feat.lockSuburbText }));
  assert.strictEqual(feat.roomAuthOk && feat.nexoFuncoesOk && feat.deslocamentoOk && feat.rpasSimOk && feat.shakeBoxExists && feat.hwPttOk, true, JSON.stringify({
    roomAuthOk: feat.roomAuthOk,
    nexoFuncoesOk: feat.nexoFuncoesOk,
    deslocamentoOk: feat.deslocamentoOk,
    rpasSimOk: feat.rpasSimOk,
    shakeBoxExists: feat.shakeBoxExists,
    hwPttOk: feat.hwPttOk
  }));
  assert.strictEqual(feat.droneLiveOptInOk && feat.pilotOverlayOk && feat.kmlExportOk && feat.offlineQthInterpOk, true);
  assert.strictEqual(feat.directUnifiedBootOk && feat.stadiumMapsOk && feat.stadiumFullscreenOk && feat.ajustesNewControlsOk && feat.navMultiUrlIos && feat.cleanupOk, true, JSON.stringify({
    directUnifiedBootOk: feat.directUnifiedBootOk,
    stadiumMapsOk: feat.stadiumMapsOk,
    stadiumFullscreenOk: feat.stadiumFullscreenOk,
    ajustesNewControlsOk: feat.ajustesNewControlsOk,
    navMultiUrlIos: feat.navMultiUrlIos,
    cleanupOk: feat.cleanupOk
  }));
  assert.strictEqual(
    feat.unidadesEstadiosOk && feat.footerNexoSlotOk && feat.estadiosHighlightsUnidadesOk && feat.homeQuickAccessOk && feat.homeUiUxOk && feat.nexoTabVisibleOk && feat.nexoIntroGreetingOk && feat.nexoMissionSkillE2eOk && feat.nexoOrchestratorReplyOk && feat.copilotToggleOk && feat.nexoVoiceUiOk && feat.mapFontGuardOk && feat.vehicleCruiseOk && feat.scrollUnlockOk,
    true,
    JSON.stringify({
      unidadesEstadiosOk: feat.unidadesEstadiosOk,
      footerNexoSlotOk: feat.footerNexoSlotOk,
      estadiosHighlightsUnidadesOk: feat.estadiosHighlightsUnidadesOk,
      homeQuickAccessOk: feat.homeQuickAccessOk,
      homeUiUxOk: feat.homeUiUxOk,
      nexoTabVisibleOk: feat.nexoTabVisibleOk,
      nexoIntroGreetingOk: feat.nexoIntroGreetingOk,
      nexoIntroSample: feat.nexoIntroSample,
      nexoMissionSkillE2eOk: feat.nexoMissionSkillE2eOk,
      nexoMissionSample: feat.nexoMissionSample,
      nexoOrchestratorReplyOk: feat.nexoOrchestratorReplyOk,
      copilotToggleOk: feat.copilotToggleOk,
      nexoVoiceUiOk: feat.nexoVoiceUiOk,
      nexoVoiceUiDiag: feat.nexoVoiceUiDiag,
      mapFontGuardOk: feat.mapFontGuardOk,
      vehicleCruiseOk: feat.vehicleCruiseOk,
      scrollUnlockOk: feat.scrollUnlockOk,
      lockPanClassOk: feat.lockPanClassOk,
      expCleanedOnTabLeave: feat.expCleanedOnTabLeave,
      rootOverflowOk: feat.rootOverflowOk,
      verticalScrollWorksOk: feat.verticalScrollWorksOk
    })
  );

  // ================= AUDITORIA TOTAL DO MODULO MAPAS (BUSCA, ORBITAR, DRONE/RECON, LAPIS E BOTOES) =================
  console.error('[E2E] starting Map Total Audit (Portrait 412x915)');
  const mapSearchDronePenOrbitCheck = await evalJs(`(async () => {
    window.showView('gps');
    await new Promise(r => setTimeout(r, 160));
    const m = window.azGeoMap;
    const tState = (window.AzTac && window.AzTac.tac) || window.azTacState;
    if (document.body.classList.contains('az-map-expanded')) document.getElementById('azExpandMapScreenBtn')?.click();
    await new Promise(r => setTimeout(r, 120));

    // Mock scoped Fetch apenas para Photon/Nominatim mantendo respostas deterministicas (ex.: Arauto vs Carlos Luz)
    const origFetch = window.fetch.bind(window);
    window.__azOrigAuditFetch = origFetch;
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.includes('photon.komoot.io/api/')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            type: 'FeatureCollection',
            features: [
              {
                geometry: { type: 'Point', coordinates: [-43.9631, -19.8951] },
                properties: { osm_key: 'shop', osm_value: 'chemist', name: 'Drogaria Araujo', street: 'Avenida Presidente Carlos Luz', district: 'Caiçaras', city: 'Belo Horizonte', state: 'Minas Gerais', countrycode: 'br' }
              },
              {
                geometry: { type: 'Point', coordinates: [-43.9588, -19.9082] },
                properties: { osm_key: 'shop', osm_value: 'chemist', name: 'Drogaria Araujo', street: 'Avenida Dom Pedro II', district: 'Carlos Prates', city: 'Belo Horizonte', state: 'Minas Gerais', countrycode: 'br' }
              },
              {
                geometry: { type: 'Point', coordinates: [-43.9534, -19.8992] },
                properties: { osm_key: 'highway', osm_value: 'footway', name: 'Beco Araujo', street: 'Beco Araujo', district: 'Pedreira Prado Lopes', city: 'Belo Horizonte', state: 'Minas Gerais', countrycode: 'br' }
              },
              {
                geometry: { type: 'Point', coordinates: [-44.0852, -19.9391] },
                properties: { osm_key: 'highway', osm_value: 'residential', name: 'Beco Araujo', street: 'Beco Araujo', district: 'Eldorado', city: 'Contagem', state: 'Minas Gerais', countrycode: 'br' }
              }
            ]
          })
        };
      }
      if (url.includes('nominatim.openstreetmap.org/search')) {
        return {
          ok: true,
          status: 200,
          json: async () => ([
            {
              lat: '-19.8951', lon: '-43.9631', category: 'shop', type: 'chemist', name: 'Drogaria Araujo',
              display_name: 'Drogaria Araujo, Avenida Presidente Carlos Luz, Caiçaras, Belo Horizonte, MG',
              address: { road: 'Avenida Presidente Carlos Luz', suburb: 'Caiçaras', city: 'Belo Horizonte' }
            },
            {
              lat: '-19.8992', lon: '-43.9534', category: 'highway', type: 'footway', name: 'Beco Araujo',
              display_name: 'Beco Araujo, Pedreira Prado Lopes, Belo Horizonte, MG',
              address: { road: 'Beco Araujo', suburb: 'Pedreira Prado Lopes', city: 'Belo Horizonte' }
            },
            {
              lat: '-19.8450', lon: '-44.0150', category: 'highway', type: 'residential', name: 'Rua Arauto',
              display_name: 'Rua Arauto, Nacional, Contagem, MG',
              address: { road: 'Rua Arauto', suburb: 'Nacional', city: 'Contagem' }
            }
          ])
        };
      }
      if (url.includes('overpass-api.de')) {
        return { ok: true, status: 200, json: async () => ({ elements: [] }) };
      }
      return origFetch(input, init);
    };

    try {
      // 1. Centraliza no operador perto da Carlos Luz (-19.896, -43.962) ANTES de pesquisar
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.896, longitude: -43.962, accuracy: 8, speed: 0 });
      await new Promise(r => setTimeout(r, 150));
      document.getElementById('azGeoCenterFab')?.click();
      await new Promise(r => setTimeout(r, 450));

      // 2. Busca "Arauto" na barra lateral (#azGeoSearchInput) -> verifica ranking + zero "Carlos Luz"/"Dom Pedro II"
      const drawerBody = document.getElementById('azGeoDrawerBody');
      if (drawerBody && !drawerBody.classList.contains('is-open')) document.getElementById('azGeoDrawerToggle')?.click();
      const sInp = document.getElementById('azGeoSearchInput');
      sInp.value = 'Arauto';
      document.getElementById('azGeoSearchBtn').click();
      await new Promise(r => setTimeout(r, 250));
      const resItems = Array.from(document.querySelectorAll('#azGeoSearchResults .az-geo-result-title')).map(el => el.textContent.trim());
      const searchDrawerRelevanceOk = resItems[0] === 'Beco Arauto' &&
        resItems.some(x => x === 'Rua Arauto') &&
        !resItems.some(x => /Carlos Luz|Dom Pedro II|Drogaria Araujo/i.test(x));

      // Fecha drawer apos clicar no resultado 1 e verifica camera estacionada SEM retorno ao GPS e SEM linha reta
      document.querySelector('#azGeoSearchResults .az-geo-result-item')?.click();
      if (drawerBody?.classList.contains('is-open')) document.getElementById('azGeoDrawerToggle')?.click();
      await new Promise(r => setTimeout(r, 700));
      const afterDestClickCenter = m.getCenter();
      // Injeta novos ticks GPS e bussola para provar que a camera NAO volta pro GPS
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.8961, longitude: -43.9621, accuracy: 6, speed: 0 });
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.8962, longitude: -43.9622, accuracy: 6, speed: 0 });
      const evComp = new Event('deviceorientation');
      Object.defineProperty(evComp, 'alpha', { value: 140 });
      Object.defineProperty(evComp, 'absolute', { value: true });
      window.dispatchEvent(evComp);
      await new Promise(r => setTimeout(r, 400));
      const afterGpsTickCenter = m.getCenter();
      const routeLenAfterSearch = (m.getSource('az-route-src')?._data?.features?.length) || 0;
      const geomLenAfterSearch = (m.getSource('az-search-geom-src')?._data?.features?.length) || 0;
      const geoLineLenAfterSearch = (m.getSource('az-geo-search-line-src')?._data?.features?.length) || 0;
      const destPopupOpen = Boolean(document.querySelector('#azGeoMap .maplibregl-popup'));
      const searchCameraHeldNoLineOk =
        Math.abs(afterDestClickCenter.lat - (-19.8992)) < 0.002 &&
        Math.abs(afterGpsTickCenter.lat - (-19.8992)) < 0.002 &&
        routeLenAfterSearch === 0 && geomLenAfterSearch === 0 && geoLineLenAfterSearch === 0 && destPopupOpen;

      // 3. Busca "Arauto" na Lupa do HUD (#azHudSearchToggleBtn -> #azMapAddressInput)
      document.getElementById('azHudSearchToggleBtn').click();
      await new Promise(r => setTimeout(r, 120));
      document.getElementById('azMapAddressInput').value = 'Arauto';
      document.getElementById('azRunAddressSearchBtn').click();
      await new Promise(r => setTimeout(r, 250));
      const hudItems = Array.from(document.querySelectorAll('#azAddressResultsList [data-sr]')).map(el => el.textContent.trim());
      const hudSearchRelevanceOk = hudItems.length >= 1 && /Beco Arauto/i.test(hudItems[0]) && !hudItems.some(x => /Carlos Luz|Dom Pedro II|Drogaria Araujo/i.test(x));
      document.querySelector('#azAddressResultsList [data-sr="0"]')?.click();
      await new Promise(r => setTimeout(r, 650));
      const hudAfterClick = m.getCenter();
      const hudClickStayedOk = Math.abs(hudAfterClick.lat - (-19.8992)) < 0.002;

      // Centralizar no operador desfaz travamento da busca e volta ao GPS
      document.getElementById('azGeoCenterFab').click();
      await new Promise(r => setTimeout(r, 450));
      const backToGpsOk = Math.abs(m.getCenter().lat - (-19.8962)) < 0.002;

      // 4. Funcao ORBITAR desde estado frio (testa lazy-load automatico, bearing, CCW/CW, Pause por drag, Resume, Close)
      window.AzTac.startMapOrbitAround(-43.9534, -19.8992);
      for (let i = 0; i < 20; i++) {
        if (tState._orbitActive && document.getElementById('azOrbitStopPill')?.classList.contains('is-open')) break;
        await new Promise(r => setTimeout(r, 150));
      }
      await new Promise(r => setTimeout(r, 500));
      const orbB0 = m.getBearing();
      const orbPitch = m.getPitch();
      await new Promise(r => setTimeout(r, 450));
      const orbB1 = m.getBearing();
      document.getElementById('azOrbitDirCcwBtn')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      document.querySelector('#azOrbitStopPill [data-orbit-speed="60"]')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      m.fire('dragstart', { originalEvent: new MouseEvent('mousedown') });
      const pausedByDragOk = Boolean(tState._orbitPaused);
      document.getElementById('azOrbitResumeBtn')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      const resumedOk = !tState._orbitPaused;
      document.getElementById('azOrbitCloseBtn')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      await new Promise(r => setTimeout(r, 480));
      const orbitClosedOk = !tState._orbitActive && !document.getElementById('azOrbitStopPill')?.classList.contains('is-open');
      const orbitOk = Boolean(orbPitch >= 45 && Math.abs(orbB1 - orbB0) > 2 && pausedByDragOk && resumedOk && orbitClosedOk);

      // 5. DRONE & RECON completos (Voo Livre + Gimbal + Escolta + Recon + varredura em movimento)
      document.getElementById('azAtakHamburgerBtn').click();
      await new Promise(r => setTimeout(r, 100));
      document.querySelector('[data-grid-act="drone_mode"]').click();
      for (let i = 0; i < 15; i++) {
        if (document.getElementById('azDroneHudBar')?.classList.contains('is-open')) break;
        await new Promise(r => setTimeout(r, 100));
      }
      const droneBarOpenOk = Boolean(tState.droneMode && document.getElementById('azDroneHudBar')?.classList.contains('is-open'));
      document.getElementById('azDroneGimbalBtn')?.click();
      document.getElementById('azGimbalPitchUpBtn')?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }));
      document.getElementById('azGimbalPitchUpBtn')?.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      document.getElementById('azGimbalResetBtn')?.click();
      document.getElementById('azGimbalBackBtn')?.click();
      const dSel = document.getElementById('azDroneTypeSelect');
      dSel.value = 'escolta';
      dSel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 150));
      document.getElementById('azEscoltaAltUpBtn')?.click();
      dSel.value = 'recon';
      dSel.dispatchEvent(new Event('change'));
      await new Promise(r => setTimeout(r, 150));
      document.getElementById('azReconDestInput').value = 'Arauto';
      document.getElementById('azReconDestSearchBtn').click();
      await new Promise(r => setTimeout(r, 350));
      const reconSetorOk = document.getElementById('azReconPhaseBadge')?.textContent === 'SETOR MARCADO';
      document.getElementById('azReconAreaPlusBtn')?.click();
      document.getElementById('azReconAreaMinusBtn')?.click();
      document.querySelector('[data-recon-depth="superficial"]')?.click();
      document.getElementById('azReconSweepBtn')?.click();
      await new Promise(r => setTimeout(r, 650));
      const reconActive = Boolean(tState.reconRaf) || Boolean(tState._droneCraftPos);
      const reconPctText = document.getElementById('azDroneReconPctBadge')?.textContent || '';
      document.getElementById('azReconPauseBtn')?.click();
      document.getElementById('azDroneCloseBtn')?.click();
      await new Promise(r => setTimeout(r, 250));
      const droneClosedOk = !tState.droneMode && !document.getElementById('azDroneHudBar')?.classList.contains('is-open');

      return {
        resItems, searchDrawerRelevanceOk, searchCameraHeldNoLineOk,
        hudItems, hudSearchRelevanceOk, hudClickStayedOk, backToGpsOk,
        orbB0: +orbB0.toFixed(1), orbB1: +orbB1.toFixed(1), orbPitch: +orbPitch.toFixed(1),
        pausedByDragOk, resumedOk, orbitClosedOk, orbitOk,
        droneBarOpenOk, reconSetorOk, reconActive, reconPctText, droneClosedOk,
        hasStartOrbitFn: typeof window._azStartMapOrbitAround,
        hasOpenDroneFn: typeof window._azOpenDroneMode,
        orbitActiveAfterCall: Boolean(tState._orbitActive),
        activeMapValid: Boolean(window.AzTac?.getActiveMap?.())
      };
    } finally {
      if (window.__azOrigAuditFetch) {
        window.fetch = window.__azOrigAuditFetch;
        delete window.__azOrigAuditFetch;
      }
    }
  })()`);
  assert(
    mapSearchDronePenOrbitCheck.searchDrawerRelevanceOk &&
    mapSearchDronePenOrbitCheck.searchCameraHeldNoLineOk &&
    mapSearchDronePenOrbitCheck.hudSearchRelevanceOk &&
    mapSearchDronePenOrbitCheck.hudClickStayedOk &&
    mapSearchDronePenOrbitCheck.backToGpsOk,
    'Search relevance/camera-hold check failed: ' + JSON.stringify({ mapSearchDronePenOrbitCheck, exceptions: cdp.exceptions, consoleErrors: cdp.consoleErrors })
  );
  assert(mapSearchDronePenOrbitCheck.orbitOk, 'Orbitar function check failed: ' + JSON.stringify({ mapSearchDronePenOrbitCheck, exceptions: cdp.exceptions, consoleErrors: cdp.consoleErrors }));
  assert(
    mapSearchDronePenOrbitCheck.droneBarOpenOk &&
    mapSearchDronePenOrbitCheck.reconSetorOk &&
    mapSearchDronePenOrbitCheck.reconActive &&
    mapSearchDronePenOrbitCheck.droneClosedOk,
    'Drone/Recon E2E check failed: ' + JSON.stringify(mapSearchDronePenOrbitCheck)
  );

  // 6. Ferramenta LAPIS E2E real com CDP touch & mouse drag + Pan-Lock ATIVO
  const penSetup = await evalJs(`(() => {
    const lockBtn = document.getElementById('azLockMapDrawBtn');
    if (lockBtn && !window.azimuteTacState.mapLocked) lockBtn.click();
    document.getElementById('azAtakHamburgerBtn').click();
    document.querySelector('[data-grid-act="draw_free"]').click();
    const cv = document.querySelector('#azGeoMap .maplibregl-canvas');
    const geo = document.getElementById('azGeoMap');
    const r = geo.getBoundingClientRect();
    const cx = Math.round(r.left + r.width / 2);
    const cy = Math.round(r.top + r.height / 2);
    return {
      panLockedCls: document.body.classList.contains('az-map-pan-locked'),
      penCls: document.body.classList.contains('az-pen-drawing'),
      drawActive: Boolean(window.azimuteTacState.drawActive),
      penBarOpen: Boolean(document.getElementById('azPenActiveChipBar')?.classList.contains('is-open')),
      touchAction: cv ? getComputedStyle(cv).touchAction : null,
      cx,
      cy
    };
  })()`);
  assert(
    penSetup.panLockedCls && penSetup.penCls && penSetup.drawActive && penSetup.penBarOpen && penSetup.touchAction === 'none',
    'Lapis activation over pan-lock failed: ' + JSON.stringify(penSetup)
  );

  await sendTouch('touchStart', [{ x: penSetup.cx - 55, y: penSetup.cy + 20 }]);
  for (let i = 1; i <= 6; i++) {
    await sendTouch('touchMove', [{ x: penSetup.cx - 55 + i * 16, y: penSetup.cy + 20 + (i % 2 ? 12 : -8) }]);
    await new Promise(r => setTimeout(r, 15));
  }
  await sendTouch('touchEnd', []);
  await new Promise(r => setTimeout(r, 140));

  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: penSetup.cx, y: penSetup.cy + 65, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: penSetup.cx, y: penSetup.cy + 65, button: 'left', buttons: 0, clickCount: 1 });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await new Promise(r => setTimeout(r, 150));

  const penDrawCheck = await evalJs(`(() => {
    const t = window.azimuteTacState;
    const m = window.azGeoMap;
    const srcData = m.getSource('az-tac-draw')?._data;
    const strokesBeforeUndo = (t.drawStrokes || []).length;
    const allLineCoordsValid = Boolean(srcData && Array.isArray(srcData.features) && srcData.features.length >= 2 && srcData.features.every(f => f.geometry?.type === 'LineString' && Array.isArray(f.geometry.coordinates) && f.geometry.coordinates.length >= 2));
    document.querySelector('#azPenActiveChipBar [data-pen-preset="7"]')?.click();
    const widthUpdatedOk = t.penWidth === 7;
    document.getElementById('azPenBarUndoBtn')?.click();
    const afterUndoCount = (t.drawStrokes || []).length;
    document.getElementById('azPenBarRedoBtn')?.click();
    const afterRedoCount = (t.drawStrokes || []).length;
    document.getElementById('azPenBarClearBtn')?.click();
    const afterClearCount = (t.drawStrokes || []).length;
    document.getElementById('azPenBarCloseBtn')?.click();
    const penClosedOk = !t.drawActive && !document.body.classList.contains('az-pen-drawing');
    const lockBtn = document.getElementById('azLockMapDrawBtn');
    if (lockBtn && t.mapLocked) lockBtn.click();
    return { strokesBeforeUndo, allLineCoordsValid, widthUpdatedOk, afterUndoCount, afterRedoCount, afterClearCount, penClosedOk };
  })()`);
  assert(
    penDrawCheck.strokesBeforeUndo >= 2 &&
    penDrawCheck.allLineCoordsValid &&
    penDrawCheck.widthUpdatedOk &&
    penDrawCheck.afterUndoCount === penDrawCheck.strokesBeforeUndo - 1 &&
    penDrawCheck.afterRedoCount === penDrawCheck.strokesBeforeUndo &&
    penDrawCheck.afterClearCount === 0 &&
    penDrawCheck.penClosedOk,
    'Lapis draw/undo/redo/clear E2E failed: ' + JSON.stringify({ penSetup, penDrawCheck })
  );

  // 6b. Lapis de Texto (text_pick) sobre Pan-Lock com toque CDP real + persistencia local + limpar contextual
  const textToolSetup = await evalJs(`(() => {
    const lockBtn = document.getElementById('azLockMapDrawBtn');
    if (lockBtn && !window.azimuteTacState.mapLocked) lockBtn.click();
    document.getElementById('azAtakHamburgerBtn')?.click();
    document.querySelector('[data-grid-act="text_tool"]')?.click();
    const cv = document.querySelector('#azGeoMap .maplibregl-canvas');
    const r = document.getElementById('azGeoMap').getBoundingClientRect();
    return {
      armedCls: document.body.classList.contains('az-tool-armed'),
      toolMode: window.azimuteTacState.toolMode,
      touchAction: cv ? getComputedStyle(cv).touchAction : null,
      x: Math.round(r.left + r.width * 0.45),
      y: Math.round(r.top + r.height * 0.45)
    };
  })()`);
  assert(
    textToolSetup.armedCls && textToolSetup.toolMode === 'text_pick' && textToolSetup.touchAction === 'none',
    'text_tool activation over pan-lock failed: ' + JSON.stringify(textToolSetup)
  );
  await sendTouch('touchStart', [{ x: textToolSetup.x, y: textToolSetup.y }]);
  await sendTouch('touchMove', [{ x: textToolSetup.x + 3, y: textToolSetup.y + 4 }]);
  await sendTouch('touchEnd', []);
  await new Promise(r => setTimeout(r, 120));
  const textPlotCheck = await evalJs(`(() => {
    const compOpen = Boolean(document.getElementById('azMapTextComposer')?.classList.contains('is-open'));
    const inp = document.getElementById('azMapTextInput');
    if (inp) inp.value = 'PONTO TACTICO E2E';
    document.getElementById('azSaveMapTextBtn')?.click();
    const t = window.azimuteTacState;
    const savedRaw = localStorage.getItem('az_tac_texts_v1') || '';
    const hasUpdatedAt = Boolean(Array.isArray(t.mapTexts) && t.mapTexts.length >= 1 && Number(t.mapTexts[0].updatedAt || 0) > 0);
    document.getElementById('azAtakHamburgerBtn')?.click();
    document.querySelector('[data-grid-act="text_tool"]')?.click();
    document.getElementById('azPenBarClearBtn')?.click();
    const clearedCount = (t.mapTexts || []).length;
    document.getElementById('azPenBarCloseBtn')?.click();
    const lockBtn = document.getElementById('azLockMapDrawBtn');
    if (lockBtn && t.mapLocked) lockBtn.click();
    return { compOpen, savedLocalOk: savedRaw.includes('PONTO TACTICO E2E'), hasUpdatedAt, clearedCount };
  })()`);
  assert(
    textPlotCheck.compOpen && textPlotCheck.savedLocalOk && textPlotCheck.hasUpdatedAt && textPlotCheck.clearedCount === 0,
    'text_tool touch composer / persistence / clear failed: ' + JSON.stringify(textPlotCheck)
  );

  // 7. Varredura 1-por-1 de TODOS os botoes da tela do Mapa (hit-test sem sobreposicao + sem erro)
  async function auditAllMapButtons(label) {
    return evalJs(`(async () => {
      window.showView('gps');
      await new Promise(r => setTimeout(r, 120));
      const ids = [
        'azQuickHospitalRouteBtn', 'azTeamSummaryOpenBtn', 'azWhatsappGroupOpenBtn', 'azSlimLayersBtn', 'azExpandMapScreenBtn',
        'azHudStealthBtn', 'azAtakHamburgerBtn',
        'azMapControlsDrawerBtn', 'azHudSearchToggleBtn',
        'azGeoZoomInBtn', 'azGeoZoomOutBtn', 'azSatToggleBtn', 'azLockMapDrawBtn', 'azGeoPlusFiltersBtn',
        'azGeoLockBadge', 'azGeoNorthBadge', 'azGeoTiltBadge', 'azK9HudBtn', 'azGeoCalHudBtn',
        'azFloatingMapPttBtn', 'azGeoCenterFab', 'azGeoDrawerToggle', 'azMapScrollDownBtn'
      ];
      const occluded = [];
      const tested = [];
      for (const id of ids) {
        const el = document.getElementById(id);
        if (!el) continue;
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 4 || r.height < 4) continue;
        const cx = Math.min(window.innerWidth - 2, Math.max(2, r.left + r.width / 2));
        const cy = Math.min(window.innerHeight - 2, Math.max(2, r.top + r.height / 2));
        const topEl = document.elementFromPoint(cx, cy);
        if (topEl && topEl !== el && !el.contains(topEl)) {
          const topLbl = topEl.id || (typeof topEl.className === 'string' && topEl.className) || (topEl.closest && topEl.closest('[id]')?.id) || topEl.tagName;
          occluded.push({ id, topId: String(topLbl || topEl.tagName), r: { t: Math.round(r.top), b: Math.round(r.bottom) } });
        }
        tested.push(id);
      }
      const z0 = window.azGeoMap?.getZoom?.() || 16;
      document.getElementById('azGeoZoomInBtn')?.click();
      document.getElementById('azGeoZoomOutBtn')?.click();
      document.getElementById('azGeoPlusFiltersBtn')?.click();
      const filtersOpened = document.getElementById('azGeoLayersBox')?.classList.contains('is-open');
      document.getElementById('azGeoPlusFiltersBtn')?.click();
      document.getElementById('azK9HudBtn')?.click();
      const k9Opened = document.getElementById('azK9Popover')?.classList.contains('is-open');
      document.getElementById('azK9ClosePopoverBtn')?.click();
      document.getElementById('azGeoCalHudBtn')?.click();
      const calOpened = document.getElementById('azGeoCfgBox')?.classList.contains('is-open');
      document.getElementById('azGeoCfgCloseBtn')?.click();
      document.getElementById('azGeoLockBadge')?.click();
      const lockToggled = document.getElementById('azGeoLockBadge')?.classList.contains('is-locked');
      document.getElementById('azGeoLockBadge')?.click();
      document.getElementById('azGeoNorthBadge')?.click();
      document.getElementById('azGeoTiltBadge')?.click();
      document.getElementById('azGeoTiltBadge')?.click();
      document.getElementById('azSatToggleBtn')?.click();
      document.getElementById('azSatToggleBtn')?.click();
      document.getElementById('azMapControlsDrawerBtn')?.click();
      const controlsCollapsed = document.getElementById('azGeoLeftOverlayCol')?.classList.contains('az-controls-collapsed');
      document.getElementById('azMapControlsDrawerBtn')?.click();
      document.getElementById('azHudStealthBtn')?.click();
      const stealthMuted = document.getElementById('azHudStealthBtn')?.classList.contains('is-active');
      document.getElementById('azHudStealthBtn')?.click();
      document.getElementById('azWhatsappGroupOpenBtn')?.click();
      const groupModalOpened = document.getElementById('azWhatsappGroupModal')?.style.display === 'flex';
      document.getElementById('azCloseWaGroupBtn')?.click();

      const drBody = document.getElementById('azGeoDrawerBody');
      if (!drBody?.classList.contains('is-open')) document.getElementById('azGeoDrawerToggle')?.click();
      document.getElementById('azGeoMunToggleBtn')?.click();
      const munOpened = document.getElementById('azGeoMunBox')?.classList.contains('is-open');
      document.getElementById('azGeoMunToggleBtn')?.click();
      document.getElementById('azGeoCfgToggleBtn')?.click();
      document.getElementById('azGeoCfgToggleBtn')?.click();
      document.getElementById('azGeoHeadingUpBtn')?.click();
      document.getElementById('azGeoHeadingUpBtn')?.click();
      document.getElementById('azGeoElevToggleBtn')?.click();
      document.getElementById('azGeoElevToggleBtn')?.click();
      if (drBody?.classList.contains('is-open')) document.getElementById('azGeoDrawerToggle')?.click();

      document.getElementById('azAtakHamburgerBtn')?.click();
      const dockOpened = document.getElementById('azAtakRightDock')?.classList.contains('is-open');
      document.querySelector('[data-grid-act="grg_tool"]')?.click();
      const grgOpened = document.getElementById('azGrgModal')?.classList.contains('is-open');
      document.getElementById('azCloseGrgModalBtn')?.click();
      document.querySelector('[data-grid-act="geom_tool"]')?.click();
      const geomOpened = document.getElementById('azGeomModal')?.classList.contains('is-open');
      document.getElementById('azCloseGeomModalBtn')?.click();
      document.querySelector('[data-grid-act="wheel_settings"]')?.click();
      const wheelCfgOpened = document.getElementById('azWheelConfigModal')?.classList.contains('is-open');
      document.getElementById('azCloseWheelCfgBtn')?.click();
      document.querySelector('[data-grid-act="toggle_ruler"]')?.click();
      const rulerArmed = Boolean(window.azimuteTacState?.rulerActive);
      document.querySelector('[data-grid-act="toggle_ruler"]')?.click();
      document.getElementById('azAtakHamburgerBtn')?.click();
      document.querySelector('[data-grid-act="undo_redo_bar"]')?.click();
      const floatingUndoOpened = Boolean(
        document.getElementById('azFloatingUndoRedoBar')?.classList.contains('is-open') &&
        !document.getElementById('azAtakRightDock')?.classList.contains('is-open')
      );
      document.getElementById('azFloatUndoBtn')?.click();
      document.getElementById('azFloatRedoBtn')?.click();
      document.getElementById('azFloatUndoCloseBtn')?.click();
      const floatingUndoClosed = !document.getElementById('azFloatingUndoRedoBar')?.classList.contains('is-open');
      document.getElementById('azCloseDockXBtn')?.click();
      window.AzRuntime?.gps?.resetFilter?.();
      window.AzRuntime?.gps?.pushExternalFix?.({ latitude: -19.9191, longitude: -43.9386, accuracy: 8, speed: 0 });
      window.azRefreshMovementReferenceUi?.({ moving: false, bearingDeg: null, speedKmh: 0, lat: -19.9191, lng: -43.9386 });

      return {
        label: '${label}',
        testedCount: tested.length,
        occluded,
        filtersOpened,
        k9Opened,
        calOpened,
        lockToggled,
        controlsCollapsed,
        stealthMuted,
        groupModalOpened,
        munOpened,
        dockOpened,
        grgOpened,
        geomOpened,
        wheelCfgOpened,
        rulerArmed,
        floatingUndoOpened,
        floatingUndoClosed,
        z0
      };
    })()`);
  }
  const mapButtonsAuditPortrait = await auditAllMapButtons('portrait_412x915');
  assert(
    mapButtonsAuditPortrait.testedCount >= 18 &&
    mapButtonsAuditPortrait.occluded.length === 0 &&
    mapButtonsAuditPortrait.filtersOpened &&
    mapButtonsAuditPortrait.k9Opened &&
    mapButtonsAuditPortrait.calOpened &&
    mapButtonsAuditPortrait.lockToggled &&
    mapButtonsAuditPortrait.controlsCollapsed &&
    mapButtonsAuditPortrait.stealthMuted &&
    mapButtonsAuditPortrait.groupModalOpened &&
    mapButtonsAuditPortrait.munOpened &&
    mapButtonsAuditPortrait.dockOpened &&
    mapButtonsAuditPortrait.grgOpened &&
    mapButtonsAuditPortrait.geomOpened &&
    mapButtonsAuditPortrait.wheelCfgOpened &&
    mapButtonsAuditPortrait.rulerArmed &&
    mapButtonsAuditPortrait.floatingUndoOpened &&
    mapButtonsAuditPortrait.floatingUndoClosed,
    'Portrait Map button audit failed: ' + JSON.stringify(mapButtonsAuditPortrait)
  );
  console.error('[E2E] Map Total Audit Portrait PASS, running onda1..landscape');

  // 10B) Auditoria QTH Numero Predial no PC (Nominatim + Fallback Overpass/Photon + Estabilizacao/Ancora + S/N)
  const qthReversePcHouseNumCheck = await evalJs(`(async () => {
    const origFetch = window.fetch.bind(window);
    const prevCache = localStorage.getItem('azimute_last_valid_qth_v1');
    const prevCacheLegacy = localStorage.getItem('azimute_last_valid_qth');
    let revScenario = 'platina_exact';
    window.fetch = async function (input, init) {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (url.includes('viacep.com.br/ws/')) {
        return { ok: true, status: 200, json: async () => [] };
      }
      if (url.includes('nominatim.openstreetmap.org/reverse')) {
        if (revScenario === 'platina_exact') {
          return {
            ok: true, status: 200,
            json: async () => ({
              address: { road: 'Rua Platina', house_number: '1250', suburb: 'Calafate', city: 'Belo Horizonte', 'ISO3166-2-lvl4': 'BR-MG' }
            })
          };
        }
        if (revScenario === 'platina_nom_no_num') {
          return {
            ok: true, status: 200,
            json: async () => ({
              address: { road: 'Rua Platina', suburb: 'Calafate', city: 'Belo Horizonte', 'ISO3166-2-lvl4': 'BR-MG' }
            })
          };
        }
        if (revScenario === 'beco_ov_fallback') {
          return {
            ok: true, status: 200,
            json: async () => ({
              address: { road: 'Beco Araujo', suburb: 'Pedreira Prado Lopes', city: 'Belo Horizonte', 'ISO3166-2-lvl4': 'BR-MG' }
            })
          };
        }
        if (revScenario === 'truly_unnumbered') {
          return {
            ok: true, status: 200,
            json: async () => ({
              address: { road: 'Alameda Parque Verde', suburb: 'Pampulha', city: 'Belo Horizonte', 'ISO3166-2-lvl4': 'BR-MG' }
            })
          };
        }
      }
      if (url.includes('overpass-api.de/api/interpreter') || url.includes('overpass.kumi.systems/api/interpreter')) {
        if (revScenario === 'beco_ov_fallback') {
          return {
            ok: true, status: 200,
            json: async () => ({
              elements: [
                { type: 'node', lat: -19.8986, lon: -43.9534, tags: { 'addr:housenumber': '45', 'addr:street': 'Beco Araujo' } }
              ]
            })
          };
        }
        return { ok: true, status: 200, json: async () => ({ elements: [] }) };
      }
      if (url.includes('photon.komoot.io/')) {
        return { ok: true, status: 200, json: async () => ({ type: 'FeatureCollection', features: [] }) };
      }
      return origFetch(input, init);
    };

    try {
      window.showView('home');
      await new Promise(r => setTimeout(r, 80));

      const waitForQth = async (pred, maxMs = 1800) => {
        const deadline = Date.now() + maxMs;
        while (Date.now() < deadline) {
          const sb = document.getElementById('statusBarQth')?.textContent?.trim() || '';
          const hd = document.getElementById('hudCurrentStreet')?.textContent?.trim() || '';
          if (pred(sb, hd)) return { sb, hd };
          await new Promise(r => setTimeout(r, 40));
        }
        return {
          sb: document.getElementById('statusBarQth')?.textContent?.trim() || '',
          hd: document.getElementById('hudCurrentStreet')?.textContent?.trim() || ''
        };
      };

      // Caso 1: Fix PC com house_number explicitamente retornado -> Rua Platina, 1250
      revScenario = 'platina_exact';
      window.AzRuntime.gps.resetFilter();
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.9355, longitude: -43.9565, accuracy: 120, speed: 0, force: true });
      const r1 = await waitForQth((sb, hd) => sb === 'Rua Platina, 1250 • Calafate - Belo Horizonte' && hd === 'Rua Platina, 1250');
      const c1Status = r1.sb;
      const c1Hud = r1.hd;

      // Caso 2: Jitter PC (~56m >= gate) na mesma via sem house_number no Nominatim -> ancora + IDB preservam 1250
      revScenario = 'platina_nom_no_num';
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.9360, longitude: -43.9565, accuracy: 110, speed: 0, force: true });
      await new Promise(r => setTimeout(r, 380));
      const c2Status = document.getElementById('statusBarQth')?.textContent?.trim() || '';
      const c2Hud = document.getElementById('hudCurrentStreet')?.textContent?.trim() || '';

      // Caso 3: Nominatim sem house_number em Beco Araujo -> Overpass (raio PC estendido) encontra 45 + override scoped Beco Arauto preserva 45
      revScenario = 'beco_ov_fallback';
      window.AzRuntime.gps.resetFilter();
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.8992, longitude: -43.9534, accuracy: 95, speed: 0, force: true });
      const r3 = await waitForQth((sb, hd) => sb.includes('Beco Arauto, 45') && hd === 'Beco Arauto, 45');
      const c3Status = r3.sb;
      const c3Hud = r3.hd;

      // Caso 4: Logradouro realmente sem numero na base apos consultas OK -> exibe Alameda Parque Verde, S/N
      revScenario = 'truly_unnumbered';
      window.AzRuntime.gps.resetFilter();
      window.AzRuntime.gps.pushExternalFix({ latitude: -19.8550, longitude: -44.0100, accuracy: 80, speed: 0, force: true });
      const r4 = await waitForQth((sb, hd) => sb === 'Alameda Parque Verde, S/N • Pampulha - Belo Horizonte' && hd === 'Alameda Parque Verde, S/N');
      const c4Status = r4.sb;
      const c4Hud = r4.hd;

      return {
        c1Ok: c1Status === 'Rua Platina, 1250 • Calafate - Belo Horizonte' && c1Hud === 'Rua Platina, 1250',
        c2Ok: c2Status === 'Rua Platina, 1250 • Calafate - Belo Horizonte' && c2Hud === 'Rua Platina, 1250',
        c3Ok: c3Status.includes('Beco Arauto, 45') && c3Hud === 'Beco Arauto, 45',
        c4Ok: c4Status === 'Alameda Parque Verde, S/N • Pampulha - Belo Horizonte' && c4Hud === 'Alameda Parque Verde, S/N',
        c1Status, c2Status, c3Status, c4Status
      };
    } finally {
      window.fetch = origFetch;
      if (prevCache === null) localStorage.removeItem('azimute_last_valid_qth_v1');
      else localStorage.setItem('azimute_last_valid_qth_v1', prevCache);
      if (prevCacheLegacy === null) localStorage.removeItem('azimute_last_valid_qth');
      else localStorage.setItem('azimute_last_valid_qth', prevCacheLegacy);
      window.AzRuntime.gps.resetFilter();
      window.azApplyResolvedQthUi?.({
        road: 'Av. Afonso Pena',
        resolvedNumber: '1277',
        numberKind: 'exact',
        suburb: 'Centro',
        city: 'Belo Horizonte',
        qthSource: 'e2e-reset',
        lat: -19.9191,
        lon: -43.9386,
        acc: 8
      });
      window.showView('gps');
    }
  })()`);
  assert(
    qthReversePcHouseNumCheck.c1Ok &&
    qthReversePcHouseNumCheck.c2Ok &&
    qthReversePcHouseNumCheck.c3Ok &&
    qthReversePcHouseNumCheck.c4Ok,
    'QTH PC house number reverse-geocode audit failed: ' + JSON.stringify(qthReversePcHouseNumCheck)
  );

  // 11) Onda 1 Regression: ESPECTRO removed, Dual Session/PTT Rule (disconnected vs connected), Back Nav, Z-index
  const onda1Check = await evalJs(`(async () => {
    const espectroRemoved = !document.getElementById('azTerrainModal')
      && !document.getElementById('azGeoIncursionBtn')
      && !document.getElementById('azTerrain3dCanvas')
      && (document.body.innerHTML.match(/2\\. Espectro Eletromagnético &amp; RF|2\\. Espectro Eletromagnético & RF/g) || []).length === 3;

    // Force disconnected state first
    const tac = window.AzTac.tac;
    tac.roomCode = '';
    tac.roomJoined = false;
    window.AzTac.syncSinglePttMode();
    if (window.AzTac.renderTeamCommsModal) window.AzTac.renderTeamCommsModal();
    const pttGroup = document.getElementById('azFloatingPttGroup');
    const dockPtt = document.getElementById('azPttHoldBtn');
    const waPtt = document.getElementById('azWaPttBtn');
    const endBtn = document.getElementById('azEndSessionBtn');
    const commsLeave = document.getElementById('azCommsLeaveBtn');
    const disconnectedHiddenOk = !pttGroup.classList.contains('is-visible')
      && getComputedStyle(pttGroup).display === 'none'
      && getComputedStyle(dockPtt).display === 'none'
      && getComputedStyle(waPtt).display === 'none'
      && getComputedStyle(endBtn).display === 'none'
      && getComputedStyle(commsLeave).display === 'none';

    // Simulate connected room with 1 operator online (no >= 2 gate!)
    tac.roomCode = 'OND1TST';
    tac.roomJoined = true;
    showView('home');
    await new Promise(r => setTimeout(r, 120));
    const pttRectHome = pttGroup.getBoundingClientRect();
    const connectedHomeFloatOk = pttGroup.classList.contains('is-visible')
      && pttGroup.classList.contains('is-global-float')
      && pttRectHome.width >= 44 && pttRectHome.height >= 44
      && pttRectHome.left >= 0 && pttRectHome.right <= window.innerWidth + 1;

    showView('saude');
    await new Promise(r => setTimeout(r, 120));
    const connectedSaudeFloatOk = pttGroup.classList.contains('is-visible') && pttGroup.classList.contains('is-global-float');

    // Back handler test on modal + view
    window.openGeoConnectivitySubpage();
    const modalRect = document.querySelector('#geoConnectivitySubpage > div').getBoundingClientRect();
    const connBackOk = window.azHandleAndroidBack() === true && document.getElementById('geoConnectivitySubpage').classList.contains('hidden');
    const tabBackOk = window.azHandleAndroidBack() === true && window.azimuteCurrentViewId === 'home';

    // Disconnect while keeping local pins
    const prevPinCount = tac.pins.length;
    const origConfirm = window.confirm;
    let confCall = 0;
    window.confirm = () => (++confCall === 1);
    document.getElementById('azEndSessionBtn').click();
    window.confirm = origConfirm;
    const afterLeaveHiddenOk = !pttGroup.classList.contains('is-visible')
      && getComputedStyle(endBtn).display === 'none'
      && tac.pins.length === prevPinCount;

    // Onda 2 E2E checks: APH mute & internal route button, Ajustes 5 blocks persistence, zero clipping/non-mono/transparent inputs
    showView('saude');
    if (typeof window.azimuteLoadAphModule === 'function') {
      await window.azimuteLoadAphModule();
    }
    await new Promise(r => setTimeout(r, 150));
    const rcpMuteBtn = document.getElementById('btnToggleRcpAudioMute');
    const muteBefore = typeof window.azIsRcpAudioMuted === 'function' ? window.azIsRcpAudioMuted() : false;
    rcpMuteBtn?.click();
    const muteAfter = typeof window.azIsRcpAudioMuted === 'function' ? window.azIsRcpAudioMuted() : false;
    if (muteAfter !== muteBefore) rcpMuteBtn?.click();
    const aphRouteBtn = document.getElementById('saudeIndicatedRouteBtn');
    const aphChecksOk = Boolean(rcpMuteBtn && muteAfter !== muteBefore && aphRouteBtn);

    showView('configuracoes');
    await window.azimuteLoadViewModule?.('configuracoes');
    window.toggleAjustesSectionBox('nexo_voz', true);
    await new Promise(r => setTimeout(r, 60));
    const ajNexoOpen = !document.getElementById('boxAjustesSec-nexo_voz')?.classList.contains('hidden');
    window.toggleAjustesSectionBox('mapas_offline', true);
    await new Promise(r => setTimeout(r, 60));
    const ajAccClosedPrev = document.getElementById('boxAjustesSec-nexo_voz')?.classList.contains('hidden') === true;
    const ajPmtilesUiOk = Boolean(
      document.getElementById('azPmtilesListBox') &&
      document.getElementById('azAjustesDownloadSectorBtn') &&
      document.getElementById('azMapPrecacheDataSelect') &&
      document.getElementById('azGeoOfflineDownloadBtn') &&
      getComputedStyle(document.getElementById('azGeoMap')).backgroundColor === 'rgb(13, 13, 13)'
    );
    window.toggleAjustesSectionBox('mapas_offline', false);
    window.toggleAjustesSectionBox('inicio_exibicao', true);
    await new Promise(r => setTimeout(r, 60));
    window.azApplyColeteProfile?.('economia_tatica', false);
    const coleteEcoOk = Boolean(
      window.AzRuntime?.gps?.getGpsProfile?.() === 'eco' &&
      window.AzTac?.isMqttRadioEnabled?.() === false &&
      window.AzShakeAction?.getConfig?.()?.enabled === false
    );
    window.azApplyColeteProfile?.('recobrimento_patrulha', false);
    const coleteRestoredOk = Boolean(
      !document.getElementById('boxAjustesSec-sistema_drones') &&
      coleteEcoOk &&
      window.AzRuntime?.gps?.getGpsProfile?.() === 'balanced' &&
      window.AzTac?.isMqttRadioEnabled?.() === true &&
      window.AzShakeAction?.getConfig?.()?.enabled === true &&
      Boolean(document.getElementById('azDiagBatteryVal')?.textContent) &&
      Boolean(document.getElementById('azDiagModulesVal')?.textContent) &&
      Boolean(document.getElementById('azCfgWebAppLink')?.getAttribute('href')?.includes('preeminent-taffy-437c0a.netlify.app'))
    );
    window.toggleAjustesSectionBox('inicio_exibicao', false);

    showView('home');
    await new Promise(r => setTimeout(r, 100));
    const homeClipped = Array.from(document.querySelectorAll('#view-home *')).filter(el => {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || el.children.length > 0) return false;
      const r = el.getBoundingClientRect();
      return r.width > 16 && el.scrollWidth > el.clientWidth + 3 && (cs.overflowX === 'hidden' || cs.textOverflow === 'ellipsis');
    }).length;
    const nonMonoHome = Array.from(document.querySelectorAll('#view-home *')).filter(el => {
      if (el.children.length > 0 || !String(el.innerText || '').trim()) return false;
      return !/JetBrains Mono|monospace/i.test(getComputedStyle(el).fontFamily);
    }).length;

    return {
      espectroRemoved, disconnectedHiddenOk, connectedHomeFloatOk, connectedSaudeFloatOk,
      modalVisible: modalRect.height > 100, connBackOk, tabBackOk, afterLeaveHiddenOk,
      aphChecksOk, ajNexoOpen, ajAccClosedPrev, ajPmtilesUiOk, coleteRestoredOk, homeClipped, nonMonoHome
    };
  })()`);
  assert.strictEqual(onda1Check.espectroRemoved && onda1Check.disconnectedHiddenOk && onda1Check.connectedHomeFloatOk && onda1Check.connectedSaudeFloatOk && onda1Check.modalVisible && onda1Check.connBackOk && onda1Check.tabBackOk && onda1Check.afterLeaveHiddenOk, true, 'Onda 1 E2E checks failed: ' + JSON.stringify(onda1Check));
  assert.strictEqual(onda1Check.aphChecksOk && onda1Check.ajNexoOpen && onda1Check.ajPmtilesUiOk && onda1Check.coleteRestoredOk && onda1Check.homeClipped === 0 && onda1Check.nonMonoHome === 0, true, 'Onda 2 E2E checks failed: ' + JSON.stringify(onda1Check));

  // Onda 3 checks: Multi-tenant security, pure-JS offline QR decode without BarcodeDetector, IDB floorplans + KMZ round-trip, lazy HTML HTTP 200 coverage, and Landscape viewport
  const onda3Check = await evalJs(`(async () => {
    await Promise.all([
      window.azimuteLoadViewModule?.('rpm1'),
      window.azimuteLoadViewModule?.('rpm2'),
      window.azimuteLoadViewModule?.('rpm3'),
      window.azimuteLoadViewModule?.('especializadas'),
      window.azimuteLoadViewModule?.('skeleton'),
      window.azimuteLoadViewModule?.('18bpm'),
      window.azimuteLoadFragment?.('pcSidebar'),
      window.azimuteLoadFragment?.('qcodeModal')
    ]);

    const brokerCfg = window.AzTac?.getBrokerConfig?.();
    const tenantHashDiffers = window.AzCrypto?.roomTopicHashSync?.('SALA99', 'tenant-alpha') !== window.AzCrypto?.roomTopicHashSync?.('SALA99', 'tenant-beta');
    const az0Rejected = (await window.AzCrypto?.decryptJson?.('az0:e30=', 'SALA99')) === null;
    const radioHydratedOk = (() => {
      window.azOpenRadioConvModal?.();
      const chCount = document.getElementById('azRadioChanSelect')?.options?.length || 0;
      const cdCount = document.getElementById('azRadioCodeSelect')?.options?.length || 0;
      const stCount = document.getElementById('azRadioSubtoneSelect')?.options?.length || 0;
      document.getElementById('azRadioConvModal')?.classList.remove('is-open');
      return chCount === 26 && cdCount === 122 && stCount === 122;
    })();

    const qrPayload = 'AZQR1|PIN|-19.9162|-44.0809|TESTE QR|#EF4444|vtr|';
    const mat = window.AzQrSync.generateQrMatrix(qrPayload);
    const scale = 6, qz = 4;
    const size = (mat.size + qz * 2) * scale;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#010101';
    for (let y = 0; y < mat.size; y++) {
      for (let x = 0; x < mat.size; x++) {
        if (mat.modules[y][x]) ctx.fillRect((x + qz) * scale, (y + qz) * scale, scale, scale);
      }
    }
    const prevBD = window.BarcodeDetector;
    window.BarcodeDetector = undefined;
    let qrPureDecoded = '';
    try {
      qrPureDecoded = window.AzQrSync.decodeImageData(ctx.getImageData(0, 0, size, size)) || '';
    } finally {
      window.BarcodeDetector = prevBD;
    }

    localStorage.setItem('az_tac_floorplans_v1', JSON.stringify([{
      id: 'fp_e2e_1',
      label: 'PLANTA E2E',
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
      centerLat: -19.92,
      centerLng: -43.93,
      halfW_m: 30,
      halfH_m: 20,
      angleDeg: 15
    }]));
    const loadedFps = await window.AzIdb.loadFloorplans();
    const legacyLsPruned = localStorage.getItem('az_tac_floorplans_v1') === null;
    const pkg = window.AzKmlExport.buildTacticalPackage({
      room: 'E2E-ROOM',
      pins: [{ id: 'p1', label: 'POSTO A', lat: -19.92, lng: -43.93, category: 'cmd' }],
      floorplans: loadedFps
    }, true);
    const kmz = window.AzKmlExport.buildKmzUint8(pkg.kml, pkg.extraFiles);
    const parsedKmz = await window.AzKmlExport.parseKmzBytes(kmz);

    showView('gps');
    const mqttCollapsedInitially = Boolean(document.getElementById('azAdvancedMqttBody')?.classList.contains('hidden'));
    return {
      brokerTlsOk: Number(brokerCfg?.tlsPort) === 8883 && tenantHashDiffers && az0Rejected,
      radioHydratedOk,
      qrPureDecodedOk: qrPureDecoded === qrPayload,
      idbFloorplanOk: legacyLsPruned && loadedFps.length === 1 && parsedKmz.pins.length === 1 && parsedKmz.floorplans.length === 1,
      tenantUiPresent: Boolean(document.getElementById('azTenantProfileSelect') && document.getElementById('azBrokerWsUrlInput') && mqttCollapsedInitially),
      initialDomCountOk: document.querySelectorAll('*').length
    };
  })()`);
  assert.strictEqual(
    onda3Check.brokerTlsOk && onda3Check.radioHydratedOk && onda3Check.qrPureDecodedOk && onda3Check.idbFloorplanOk && onda3Check.tenantUiPresent,
    true,
    'Onda 3 E2E checks failed: ' + JSON.stringify(onda3Check)
  );

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  const portraitCheck = await evalJs(`(async () => {
    window.dispatchEvent(new Event('resize'));
    await new Promise(r => setTimeout(r, 100));
    window.AzNexoOrchestrator?.renderHeadlessHudCard?.({
      id: 'nx_port_hud',
      query: 'Drone',
      providerLabel: 'NEXO',
      replyText: 'DJI Mavic 3 Enterprise PP-373745025.',
      actions: [{ label: 'Abrir Drones / RPAS', toolId: 'rpas' }]
    });
    const hudEl = document.getElementById('azNexoHudPopup');
    const hudRect = hudEl ? hudEl.getBoundingClientRect() : null;
    const hudBtnsOk = Array.from(document.querySelectorAll('#azNexoHudPopup button')).every(b => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44;
    });
    const nexoHudFitsPortrait = Boolean(hudRect && hudRect.width > 100 && hudRect.left >= 0 && hudRect.right <= window.innerWidth + 2 && hudRect.top >= 0 && hudRect.bottom <= window.innerHeight + 2 && hudBtnsOk);
    window.AzNexoOrchestrator?.closeHeadlessHudCard?.();

    // Parte 2 E2E Portrait: Contrast 2 profiles + Header/Estadios spacing + Clock/Battery in header + Controls moved to Ajustes
    window.showView('home');
    await new Promise(r => setTimeout(r, 80));
    const hdrClockRect = document.getElementById('fullscreenDateTimeBadge')?.getBoundingClientRect();
    const hdrRedeRect = document.getElementById('statusBarBtnRede')?.getBoundingClientRect();
    const hdrHospRect = document.getElementById('statusBarBtnHosp')?.getBoundingClientRect();
    const headerMovedBtnsOutOk = Boolean(
      !document.querySelector('#mainTopHeader #headerBtnReloadPage') &&
      !document.querySelector('#mainTopHeader #btnHeaderContrast') &&
      !document.querySelector('#mainTopHeader #btnHeaderFullscreen') &&
      hdrClockRect && hdrClockRect.width > 0 && hdrClockRect.height > 0
    );
    const headerNoOverlapOk = Boolean(hdrRedeRect && hdrClockRect && hdrHospRect && hdrRedeRect.right <= hdrClockRect.left + 1 && hdrClockRect.right <= hdrHospRect.left + 1);
    const estadiosLabelEl = Array.from(document.querySelectorAll('#homeQuickAccessGrid span')).find(el => /Est[aá]dios/i.test(el.textContent || ''));
    const estadiosRange = estadiosLabelEl ? (() => {
      const r = document.createRange();
      r.selectNodeContents(estadiosLabelEl);
      return r.getClientRects().length;
    })() : 99;
    const estadiosSingleLineOk = estadiosRange === 1;

    window.showView('configuracoes');
    await new Promise(r => setTimeout(r, 140));
    await window.toggleAjustesSectionBox?.('inicio_exibicao', true);
    await new Promise(r => setTimeout(r, 60));
    const hdrContrastRect = document.getElementById('btnHeaderContrast')?.getBoundingClientRect();
    const hdrFsBeforeRect = document.getElementById('btnHeaderFullscreen')?.getBoundingClientRect();
    window.showView('home');
    await new Promise(r => setTimeout(r, 60));

    const pureAccent = getComputedStyle(document.querySelector('#view-home h1, .text-pmmg-khaki')).color;
    document.getElementById('toast')?.classList.add('hidden');
    const tacHudToast = document.getElementById('azTacHudToast');
    if (tacHudToast) tacHudToast.style.display = 'none';
    window.azSetContrastProfile?.('tactical_gray', true);
    const toastAfterContrastGray = Boolean(!document.getElementById('toast')?.classList.contains('hidden') || (tacHudToast && getComputedStyle(tacHudToast).display !== 'none'));
    const tacBg = getComputedStyle(document.body).backgroundColor;
    const tacAccent = getComputedStyle(document.querySelector('#view-home h1, .text-pmmg-khaki')).color;
    const negFallbackVal = window.azSetContrastProfile?.('negative_gray', true);
    window.azCycleContrastProfile?.();
    const toastAfterCycle = Boolean(!document.getElementById('toast')?.classList.contains('hidden') || (tacHudToast && getComputedStyle(tacHudToast).display !== 'none'));
    window.azSetContrastProfile?.('pure_black', true);
    const contrastDiag = {
      hdrOk: Boolean(headerMovedBtnsOutOk && hdrContrastRect && hdrContrastRect.width >= 44 && hdrContrastRect.height >= 44),
      pureAccent,
      tacBg,
      tacAccent,
      negFallbackVal,
      toastAfterContrastGray,
      toastAfterCycle,
      finalAttr: document.documentElement.getAttribute('data-az-contrast')
    };
    const contrastProfilesOk = Boolean(
      contrastDiag.hdrOk &&
      tacBg !== 'rgb(1, 1, 1)' && tacAccent !== pureAccent &&
      negFallbackVal === 'pure_black' &&
      !toastAfterContrastGray && !toastAfterCycle &&
      contrastDiag.finalAttr === 'pure_black'
    );

    await window.AzFullscreenManager?.enter?.();
    await new Promise(r => setTimeout(r, 60));
    const fsActiveHome = document.body.classList.contains('is-fullscreen');
    const fsContainerRect = document.getElementById('mainContainer')?.getBoundingClientRect();
    const hdrFsActiveRect = hdrFsBeforeRect;
    window.showView('nexo');
    await new Promise(r => setTimeout(r, 40));
    const nexoTopRect = document.querySelector('#view-nexo > div')?.getBoundingClientRect();
    window.showView('regioes');
    await new Promise(r => setTimeout(r, 60));
    const regRect = document.getElementById('view-regioes')?.getBoundingClientRect();
    const fsExitBtnEl = document.getElementById('azGlobalFsExitBtn');
    const fsExitHidden = !fsExitBtnEl || getComputedStyle(fsExitBtnEl).display === 'none';
    const regPadRight = parseFloat(getComputedStyle(document.getElementById('mainContainer')).paddingRight || '0');
    await window.AzFullscreenManager?.exit?.();
    const fullscreenUnifiedOk = Boolean(
      fsActiveHome &&
      fsContainerRect && fsContainerRect.width >= window.innerWidth - 8 &&
      hdrFsBeforeRect && hdrFsBeforeRect.width >= 44 && hdrFsBeforeRect.height >= 44 &&
      hdrFsActiveRect && hdrFsActiveRect.width >= 44 && hdrFsActiveRect.height >= 44 &&
      fsExitHidden && regPadRight < 40 &&
      nexoTopRect && nexoTopRect.top <= 24 &&
      regRect && regRect.top <= 24 &&
      !document.body.classList.contains('is-fullscreen')
    );

    // Expanded Map Blue FAB & Real Fullscreen Single Button (hides #mobileBottomNav in expanded full, restores on collapse)
    window.showView('gps');
    await new Promise(r => setTimeout(r, 80));
    const singleExpandBtnOk = Boolean(
      !document.getElementById('azGlobalFsExitBtn') &&
      document.querySelectorAll('#azExpandMapScreenBtn').length === 1
    );
    const navBeforeExpandDisp = getComputedStyle(document.getElementById('mobileBottomNav')).display;
    if (!document.body.classList.contains('az-map-expanded')) {
      document.getElementById('azExpandMapScreenBtn')?.click();
    }
    await new Promise(r => setTimeout(r, 150));
    const navDuringExpandDisp = getComputedStyle(document.getElementById('mobileBottomNav')).display;
    const expandedStageRect = document.getElementById('azGeoStage')?.getBoundingClientRect();
    const expBlueFabRect = document.getElementById('azGeoCenterFab')?.getBoundingClientRect();
    window.azGeoMap?.jumpTo?.({ center: [-43.965, -19.945], zoom: 13 });
    document.getElementById('azGeoCenterFab')?.click();
    await new Promise(r => setTimeout(r, 550));
    const expandedBlueFabOk = Boolean(
      singleExpandBtnOk &&
      navBeforeExpandDisp !== 'none' &&
      navDuringExpandDisp === 'none' &&
      expandedStageRect && expandedStageRect.width >= window.innerWidth - 2 && expandedStageRect.height >= window.innerHeight - 2 &&
      document.body.classList.contains('az-map-expanded') &&
      expBlueFabRect && expBlueFabRect.width >= 48 && expBlueFabRect.height >= 48 &&
      expBlueFabRect.bottom <= window.innerHeight + 2 &&
      (window.azGeoMap?.getZoom?.() || 0) >= 16.2
    );
    document.getElementById('azExpandMapScreenBtn')?.click();
    await new Promise(r => setTimeout(r, 80));
    const navRestoredAfterCollapseOk = getComputedStyle(document.getElementById('mobileBottomNav')).display !== 'none';

    // Visor Integrado ("Tela de TV") em 4 estagios SVG caqui (sem porcentagens/numeros), persistencia por ferramenta e voz NEXO + redirect IMEI/BNMP
    window.__azExtOpenLog = [];
    window.__azNativeWindowOpen = (u) => { window.__azExtOpenLog.push(u); return null; };
    await window.AzExternalViewer?.openUrl?.('/test-viewer/embed-ok.html', { title: 'REDS TESTE', toolId: 'reds_teste' });
    await new Promise(r => setTimeout(r, 100));
    const viewerModal = document.getElementById('azInternalWebViewerModal');
    const viewerCard = document.getElementById('azWebViewerCard');
    const viewerOpenedOk = Boolean(
      viewerModal &&
      viewerModal.style.display === 'block' &&
      getComputedStyle(viewerModal).pointerEvents === 'none' &&
      document.getElementById('azWebViewerCornerExpandTopBtn') &&
      document.getElementById('azWebViewerCornerExpandBottomBtn') &&
      document.getElementById('azWebViewerStageDownBtn') &&
      document.getElementById('azWebViewerStageUpBtn') &&
      document.getElementById('azWebViewerCloseBtn') &&
      !/%|\\b\\d\\x2f\\d\\b/.test(viewerModal.textContent || '')
    );
    const beforeDragR = viewerCard?.getBoundingClientRect();
    const headEl = document.getElementById('azWebViewerHead');
    if (headEl && beforeDragR) {
      headEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: beforeDragR.left + 80, clientY: beforeDragR.top + 15, pointerId: 1 }));
      headEl.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, clientX: beforeDragR.left + 105, clientY: beforeDragR.top + 42, pointerId: 1 }));
      headEl.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, pointerId: 1 }));
    }
    const afterDragR = viewerCard?.getBoundingClientRect();
    const viewerMovedOk = Boolean(beforeDragR && afterDragR && (Math.abs(afterDragR.left - beforeDragR.left) >= 10 || Math.abs(afterDragR.top - beforeDragR.top) >= 10));

    document.getElementById('azWebViewerStageDownBtn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const minCardH = viewerCard?.getBoundingClientRect()?.height || 999;
    const viewerMinimizedOk = Boolean(window.AzExternalViewer?.getViewerStage?.() === 1 && minCardH <= Math.max(220, Math.round(window.innerHeight * 0.35)));
    document.getElementById('azWebViewerStageUpBtn')?.click();
    await new Promise(r => setTimeout(r, 40));
    document.getElementById('azWebViewerStageUpBtn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const stage3SavedOk = window.AzExternalViewer?.getViewerStage?.() === 3 && window.AzExternalViewer?.getSavedStageForTool?.('reds_teste') === 3;

    document.getElementById('azWebViewerCornerExpandBottomBtn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const viewerMaxRect = viewerCard?.getBoundingClientRect();
    const navHiddenInStage4 = getComputedStyle(document.getElementById('mobileBottomNav')).display === 'none';
    const viewerMaximizedOk = Boolean(
      stage3SavedOk &&
      viewerModal?.classList.contains('is-maximized') &&
      navHiddenInStage4 &&
      viewerMaxRect && viewerMaxRect.width >= window.innerWidth - 4 && viewerMaxRect.height >= window.innerHeight - 4
    );
    document.getElementById('azWebViewerCloseBtn')?.click();
    const navRestoredAfterClose = getComputedStyle(document.getElementById('mobileBottomNav')).display !== 'none';
    window.AzExternalViewer?.setViewerStage?.(2, { persist: true });

    // Portal REDS / Externo sempre abre Visor Interno ("TV") primeiro (com botao opcional de janela auxiliar caso X-Frame-Options bloqueie)
    const rBlockedTv = await window.AzExternalViewer?.openUrl?.('https://api-sso.sids.mg.gov.br/authenticationendpoint/login.do', { title: 'REDS PMMG' });
    await new Promise(r => setTimeout(r, 80));
    const tvModalNow = document.getElementById('azInternalWebViewerModal');
    const redirectNoticeOk = Boolean(
      navRestoredAfterClose &&
      rBlockedTv && rBlockedTv.redirected === false && rBlockedTv.viewerOpen === true &&
      tvModalNow && tvModalNow.style.display === 'block' &&
      Boolean(document.getElementById('azWebViewerAuxBtn'))
    );
    window.AzExternalViewer?.closeInternalViewer?.();

    // forceRedirectNotice: true preserva aviso opcional de redirecionamento e preferencia por site
    window.AzExternalViewer?.openUrl?.('https://www.consultaaparelhoimpedido.com.br/public-web/home?cid=174624', { title: 'CONSULTAR IMEI', forceRedirectNotice: true });
    await new Promise(r => setTimeout(r, 40));
    document.getElementById('azRedirectCancelBtn')?.click();

    // Per-site preference isolation: save ONLY for site-a.aztest, keep site-b.aztest unaffected
    window.AzExternalViewer?.openUrl?.('https://site-a.aztest/imei', { title: 'SITE A', forceRedirectNotice: true });
    const chkSiteA = document.getElementById('azRedirectAlwaysChk');
    if (chkSiteA) chkSiteA.checked = true;
    document.getElementById('azRedirectConfirmBtn')?.click();
    await new Promise(r => setTimeout(r, 40));
    const rA2 = await window.AzExternalViewer?.openUrl?.('https://www.site-a.aztest/outra', { title: 'SITE A2' });
    const rB = await window.AzExternalViewer?.openUrl?.('https://site-b.aztest/bnmp', { title: 'SITE B', forceRedirectNotice: true });
    const siteIsolationOk = Boolean(
      window.__azExtOpenLog.length === 2 &&
      rA2 && rA2.skippedNotice === true &&
      rB && rB.promptShown === true &&
      !window.AzExternalViewer?.isAlwaysRedirect?.('https://site-b.aztest/bnmp')
    );
    window.AzExternalViewer?.closeRedirectPrompt?.();
    window.AzExternalViewer?.clearSitePref?.('site-a.aztest');

    // Scanner (zero Tatico/Operacional) + Nitidez/Contraste + Guia Documentos + Native ML Kit bridge + Certainty % + Dynamic Hints (<90%) + Nome/Mae/Pai/CPF/RG/CNH/VIN/IMEI + History
    window.showView('atalhos');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('atalhos');
    await new Promise(r => setTimeout(r, 50));
    const photoBtn = document.getElementById('azFuncoesPhotoNumbersBtn');
    const photoBtnTxt = (photoBtn?.textContent || '').trim();
    const scannerRenamedOk = Boolean(photoBtn && /^Scanner\\b/i.test(photoBtnTxt) && !/(t[aá]tic|operacional)/i.test(photoBtnTxt));
    const atalhosBoxesClosedOk = Boolean(
      document.getElementById('boxAtalhosSafetyBody')?.classList.contains('hidden') &&
      document.getElementById('boxAtalhosAccountBody')?.classList.contains('hidden')
    );
    window.toggleAtalhosModuleBox?.('safety', true);
    const nativeAppsUiOk = Boolean(
      document.getElementById('azNativeAppsLaunchBox') &&
      document.getElementById('azLaunchAppQappBtn') &&
      document.getElementById('azLaunchAppCameraBtn') &&
      document.getElementById('azLaunchAppBrowserBtn') &&
      (document.getElementById('boxApoioCat-abordagem')?.textContent || '').includes('Visor Web') &&
      (document.getElementById('boxApoioCat-abordagem')?.textContent || '').includes('App Direto')
    );
    const manualSafetyBtnsOk = Boolean(
      atalhosBoxesClosedOk &&
      nativeAppsUiOk &&
      (document.getElementById('azManualEmergencyBtn')?.getBoundingClientRect()?.height || 0) >= 44 &&
      (document.getElementById('azManualStealthRecBtn')?.getBoundingClientRect()?.height || 0) >= 44 &&
      (document.getElementById('azStealthRecListBtn')?.getBoundingClientRect()?.height || 0) >= 44
    );
    window.toggleAtalhosModuleBox?.('safety', false);
    photoBtn?.click();
    await new Promise(r => setTimeout(r, 40));
    const modalTitleTxt = (document.getElementById('azPhotoNumModalTitle')?.textContent || '').trim();
    const modalFullTxt = document.getElementById('azPhotoNumbersModal')?.textContent || '';
    const scannerEnhanceOk = Boolean(
      document.getElementById('azScannerEnhanceBar') &&
      document.getElementById('azScannerSharpRange') &&
      document.getElementById('azScannerSharpPlusBtn') &&
      document.getElementById('azScannerContrastBtn') &&
      document.getElementById('azScannerDocGuideBtn')
    );
    document.getElementById('azScannerDocGuideBtn')?.click();
    const guideTxt = document.getElementById('azScannerDocGuideBox')?.textContent || '';
    const scannerGuideOk = guideTxt.includes('CNH') && guideTxt.includes('RG') && guideTxt.includes('CPF') && guideTxt.includes('IMEI');
    const modalRenamedOk = Boolean(/^Scanner$/i.test(modalTitleTxt) && !/(t[aá]tic|operacional)/i.test(modalFullTxt) && scannerEnhanceOk && scannerGuideOk);

    // Dark low-contrast canvas triggers certainty < 90% and guidance pills
    const dimCanvas = document.createElement('canvas');
    dimCanvas.width = 240; dimCanvas.height = 90;
    const dCtx = dimCanvas.getContext('2d');
    dCtx.fillStyle = '#181818';
    dCtx.fillRect(0, 0, 240, 90);
    dCtx.fillStyle = '#2A2A2A';
    dCtx.font = '600 18px sans-serif';
    dCtx.fillText('12345', 30, 50);
    const dimBlob = await new Promise(res => dimCanvas.toBlob(res, 'image/png'));
    await window.AzPhotoNumbers?.processFile?.(new File([dimBlob], 'dim.png', { type: 'image/png' }));
    const dimCertText = document.getElementById('azPhotoNumCertBadge')?.textContent || '';
    const dimHintsText = document.getElementById('azPhotoNumHintsBox')?.textContent || '';
    const dimHintsOk = /CERTEZA \\d+%/.test(dimCertText) && Number((dimCertText.match(/\\d+/) || [100])[0]) < 90 && dimHintsText.includes('Ilumine melhor');

    // Clear crisp canvas extraction + structured reparse + Save History
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 560; pCanvas.height = 140;
    const pCtx = pCanvas.getContext('2d');
    pCtx.fillStyle = '#0D0D0D';
    pCtx.fillRect(0, 0, 560, 140);
    pCtx.fillStyle = '#FFFFFF';
    pCtx.font = '700 30px monospace';
    pCtx.fillText('IMEI 358912047651238', 24, 58);
    pCtx.fillText('TEL 31998765432', 24, 108);
    const pngBlob = await new Promise(res => pCanvas.toBlob(res, 'image/png'));
    const extractedList = await window.AzPhotoNumbers?.processFile?.(new File([pngBlob], 'imei.png', { type: 'image/png' }));

    const rawBox = document.getElementById('azPhotoNumRawTextEdit');
    const rawCollapsedDefaultOk = document.getElementById('azPhotoNumRawBody')?.style?.display === 'none';
    if (rawBox) {
      rawBox.value = 'REGISTRO GERAL: MG-15.432.198 SSP MG\\nDATA DE EXPEDICAO: 09/08/2010\\nADAO ADELMO RODRIGUES\\nFILIACAO\\nOZY RODRIGUES\\nCATARINA BRAZIL RODRIGUES\\nDATA DE NASCIMENTO: 01/01/1952\\nCPF: 52998224725\\n14320 01011952';
      document.getElementById('azPhotoNumReparseBtn')?.click();
    }
    const rgDocBannerOk = (document.getElementById('azScannerDocTypeVal')?.textContent || '').trim() === 'RG';
    const rgListTxt = document.getElementById('azPhotoNumList')?.textContent || '';
    const rgCleanNoJunkOk = rgDocBannerOk &&
      rgListTxt.includes('ADAO ADELMO RODRIGUES') &&
      rgListTxt.includes('01/01/1952') &&
      rgListTxt.includes('09/08/2010') &&
      !rgListTxt.includes('Chassi') &&
      !rgListTxt.includes('Placa') &&
      !rgListTxt.includes('CEP / TEL') &&
      !rgListTxt.includes('TEL / DOC') &&
      !rgListTxt.includes('NUMERO (');

    if (rawBox) {
      rawBox.value = 'NOME: OPERADOR ALFA\\nNOME DA MAE: MARIA ALFA\\nNOME DO PAI: JOAO ALFA\\nRG: 18492031\\nCPF: 52998224725\\nREGISTRO: 04829103890\\nPLACA: BRA2E19\\nCHASSI: 9BWZZZ377VT0O425I\\nIMEI: 358912047651238';
      document.getElementById('azPhotoNumReparseBtn')?.click();
    }
    const cardSummaryTxt = document.getElementById('azPhotoNumList')?.textContent || '';
    const cmpInpEl = document.getElementById('azScannerCompareInput');
    let scannerConfrontoOk = false;
    if (cmpInpEl) {
      cmpInpEl.value = '9BWZZZ377VT004251';
      cmpInpEl.dispatchEvent(new Event('input', { bubbles: true }));
      const hitTxt = document.getElementById('azScannerCompareResult')?.textContent || '';
      cmpInpEl.value = '9BWZZZ377VT0O4259';
      cmpInpEl.dispatchEvent(new Event('input', { bubbles: true }));
      const diffTxt = document.getElementById('azScannerCompareResult')?.textContent || '';
      scannerConfrontoOk = hitTxt.includes('BATE 100%') && diffTxt.includes('DIVERGÊNCIA DETECTADA') && (document.getElementById('azPhotoNumCloseBtn')?.textContent || '').trim() === '✕';
      document.getElementById('azScannerCompareClearBtn')?.click();
    }
    const civilSplitOk = rawCollapsedDefaultOk && rgCleanNoJunkOk && scannerConfrontoOk && cardSummaryTxt.includes('Nome da Mãe') && cardSummaryTxt.includes('MARIA ALFA') && cardSummaryTxt.includes('Nome do Pai') && cardSummaryTxt.includes('JOAO ALFA') && cardSummaryTxt.includes('04829103890') && cardSummaryTxt.includes('529.982.247-25');
    const copyBtns = Array.from(document.querySelectorAll('#azPhotoNumList .az-photo-num-copy-btn'));
    const copyBtnH = copyBtns[0] ? Math.round(copyBtns[0].getBoundingClientRect().height) : 0;
    if (copyBtns[0]) copyBtns[0].click();

    const obsInp = document.getElementById('azPhotoNumObsInput');
    if (obsInp) obsInp.value = 'Abordagem setor norte viatura PMMG';
    document.getElementById('azPhotoNumSaveBtn')?.click();
    document.getElementById('azPhotoNumTabHist')?.click();
    let histTxt = '';
    for (let _hi = 0; _hi < 15; _hi++) {
      await new Promise(r => setTimeout(r, 40));
      histTxt = document.getElementById('azPhotoNumHistoryList')?.textContent || '';
      if (histTxt.includes('Abordagem setor norte viatura PMMG') && histTxt.includes('9BWZZZ377VT004251')) break;
    }
    const historySavedOk = histTxt.includes('Abordagem setor norte viatura PMMG') && histTxt.includes('9BWZZZ377VT004251');
    // Testar ponte nativa ML Kit offline simulada (com retorno espacial multi-coluna CNH + Nome/Mae/Pai/CPF/RG/CNH/IMEI)
    let mlKitBridgeOk = false;
    const prevCap = window.Capacitor;
    try {
      window.Capacitor = Object.assign({}, prevCap || {}, {
        Plugins: Object.assign({}, (prevCap && prevCap.Plugins) || {}, {
          AzimuteNative: Object.assign({}, (prevCap && prevCap.Plugins && prevCap.Plugins.AzimuteNative) || {}, {
            recognizeDocumentText: async () => ({
              ok: true,
              engine: 'mlkit_offline',
              avgConfidence: 0.96,
              lines: [
                { text: '2 e 1 NOME E SOBRENOME', left: 20, top: 20, width: 180, height: 14, right: 200, bottom: 34, confidence: 0.96 },
                { text: 'CARLOS EDUARDO ALMEIDA', left: 20, top: 38, width: 210, height: 16, right: 230, bottom: 54, confidence: 0.97 },
                { text: '6 FILIACAO', left: 20, top: 70, width: 110, height: 14, right: 130, bottom: 84, confidence: 0.95 },
                { text: 'JOSE CARLOS ALMEIDA', left: 20, top: 88, width: 190, height: 16, right: 210, bottom: 104, confidence: 0.96 },
                { text: 'MARIA HELENA SOUZA', left: 20, top: 108, width: 180, height: 16, right: 200, bottom: 124, confidence: 0.96 },
                { text: '4d CPF', left: 260, top: 70, width: 70, height: 14, right: 330, bottom: 84, confidence: 0.96 },
                { text: '529.982.247-25', left: 260, top: 88, width: 110, height: 16, right: 370, bottom: 104, confidence: 0.98 },
                { text: '5 Nº REGISTRO', left: 260, top: 115, width: 110, height: 14, right: 370, bottom: 129, confidence: 0.95 },
                { text: '04829103890', left: 260, top: 134, width: 110, height: 16, right: 370, bottom: 150, confidence: 0.97 },
                { text: 'RG: MG-15.432.198 SSP MG', left: 20, top: 155, width: 220, height: 16, right: 240, bottom: 171, confidence: 0.95 },
                { text: 'IMEI: 35-891204-765123-8', left: 20, top: 180, width: 220, height: 16, right: 240, bottom: 196, confidence: 0.97 }
              ],
              barcodes: []
            })
          })
        })
      });
      const mlOut = await window.AzPhotoNumbers?.extractFullFromCanvas?.(pCanvas);
      const mlTypes = Object.fromEntries((mlOut?.cards || []).map(c => [c.type, c.value]));
      mlKitBridgeOk = Boolean(
        mlOut?.engine === 'mlkit_offline' &&
        mlTypes.nome === 'CARLOS EDUARDO ALMEIDA' &&
        mlTypes.nome_pai === 'JOSE CARLOS ALMEIDA' &&
        mlTypes.nome_mae === 'MARIA HELENA SOUZA' &&
        mlTypes.cpf === '529.982.247-25' &&
        mlTypes.cnh_reg === '04829103890' &&
        mlTypes.rg === 'MG-15.432.198' &&
        mlTypes.imei === '358912047651238'
      );
    } finally {
      if (prevCap === undefined) delete window.Capacitor;
      else window.Capacitor = prevCap;
    }

    // Test Fluxo C contextual buttons & Facial 1:1 tab inside Scanner before closing modal
    const fluxoCBtns = Array.from(document.querySelectorAll('#azPhotoNumList .az-fluxo-c-btn'));
    const fluxoTargetsFound = fluxoCBtns.map(b => b.getAttribute('data-fluxo-target'));
    const fluxoCButtonsOk = fluxoTargetsFound.includes('bnmp') && fluxoTargetsFound.includes('senatran') && fluxoTargetsFound.includes('qapp') && fluxoTargetsFound.includes('reds');

    document.getElementById('azPhotoNumTabFace')?.click();
    const faceCanvasRef = document.createElement('canvas');
    faceCanvasRef.width = 120; faceCanvasRef.height = 120;
    const fCtx = faceCanvasRef.getContext('2d');
    fCtx.fillStyle = '#0D0D0D'; fCtx.fillRect(0, 0, 120, 120);
    fCtx.fillStyle = '#D9B38C'; fCtx.beginPath(); fCtx.arc(60, 60, 32, 0, Math.PI * 2); fCtx.fill();
    fCtx.fillStyle = '#161616'; fCtx.fillRect(45, 48, 8, 6); fCtx.fillRect(67, 48, 8, 6); fCtx.fillRect(48, 72, 24, 5);
    window.AzPhotoNumbers?.setFaceSlotCanvas?.('ref', faceCanvasRef);
    window.AzPhotoNumbers?.setFaceSlotCanvas?.('probe', faceCanvasRef);
    document.getElementById('azFaceCompareBtn')?.click();
    const faceScoreTxt = document.getElementById('azFaceScoreBadge')?.textContent || '';
    const faceAlertTxt = document.getElementById('azFaceHumanAlert')?.textContent || '';
    const facePct = Number((faceScoreTxt.match(/\\d+/) || [0])[0]);
    const face1to1Ok = facePct >= 80 && faceAlertTxt.includes('CONFERENCIA HUMANA OBRIGATORIA');
    document.getElementById('azPhotoNumTabScan')?.click();

    const histList = await window.AzPhotoNumbers?.loadOcrHistory?.();
    if (Array.isArray(histList) && histList[0]?.id) await window.AzPhotoNumbers?.deleteHistoryRecord?.(histList[0].id);
    window.AzPhotoNumbers?.closeModal?.();

    // Test Modo Qualificacao & Inteligencia de Transito via Funcoes card
    let qualifTransitoOk = false;
    const qualifBtn = document.getElementById('azFuncoesQualificacaoBtn');
    if (qualifBtn && window.AzQualificacao) {
      qualifBtn.click();
      await new Promise(r => setTimeout(r, 30));
      document.getElementById('azQualifImportScannerBtn')?.click();
      const qNomeVal = document.getElementById('azQualifNome')?.value || '';
      const qPlacaVal = document.getElementById('azQualifPlaca')?.value || '';
      document.getElementById('azQualifAddEnvolvidoBtn')?.click();
      document.getElementById('azQualifAddVeiculoBtn')?.click();
      document.getElementById('azQualifSaveBtn')?.click();
      const savedQList = window.AzQualificacao.loadDossiersList() || [];
      document.getElementById('azQualifTabTransito')?.click();
      await new Promise(r => setTimeout(r, 20));
      const tNotes = document.getElementById('azTransitoNotesInput');
      if (tNotes) tNotes.value = 'pneu careca';
      document.getElementById('azTransitoAnalyzeBtn')?.click();
      await new Promise(r => setTimeout(r, 20));
      const aiResTxt = document.getElementById('azTransitoAiResultText')?.textContent || '';
      qualifTransitoOk = Boolean(
        qNomeVal === 'OPERADOR ALFA' &&
        qPlacaVal === 'BRA2E19' &&
        savedQList.length >= 1 &&
        aiResTxt.includes('Art. 230 XVIII') &&
        (document.getElementById('azTransitoPatiosList')?.textContent || '').includes('Gameleira')
      );
      if (savedQList[0]?.id) window.AzQualificacao.deleteDossier(savedQList[0].id);
      window.AzQualificacao.closeModal();
    }

    // Test Aba ALVOS & Planejamento de Turno (importacao JSON, geocodificacao, itinerario, radar)
    let alvosTurnoOk = false;
    const alvosBtn = document.getElementById('azFuncoesAlvosBtn');
    if (alvosBtn && window.AzAlvos) {
      alvosBtn.click();
      await new Promise(r => setTimeout(r, 40));
      const wImp = await window.AzAlvos.importWarrantsJson([
        {
          nome: 'ALVO E2E PAMPULHA',
          crime: 'Art. 155 CP',
          mandadoNumero: 'E2E-001',
          cidadeExpedicao: 'Belo Horizonte',
          turno: 'futuro',
          enderecos: [
            { tipo: 'principal', endereco: 'Av. Antonio Carlos, Pampulha, Belo Horizonte' },
            { tipo: 'familiar', endereco: 'Rua Platina, Prado, Belo Horizonte' }
          ]
        }
      ], { skipNetworkGeocode: true });
      const tgtE2e = (wImp.targets || [])[0];
      const pin0 = tgtE2e?.pins?.[0];
      const proxHit = pin0 ? window.AzAlvos.checkProximity(pin0.lat, pin0.lng, { ignoreCooldown: true, silent: true }) : [];
      const itOut = tgtE2e ? window.AzAlvos.buildLogicalItinerary([tgtE2e.id], { lat: pin0?.lat || -19.91, lng: pin0?.lng || -43.93 }) : { ok: false, stops: [] };
      alvosTurnoOk = Boolean(
        window.azimuteCurrentViewId === 'alvos' &&
        wImp.ok &&
        wImp.geocodedPins >= 2 &&
        proxHit.some(h => h.targetId === tgtE2e.id) &&
        itOut.ok &&
        itOut.stops.length >= 2
      );
      if (tgtE2e?.id) window.AzAlvos.deleteTarget(tgtE2e.id);
      window.showView('atalhos');
    }

    const photoNumbersDiag = {
      photoBtn: Boolean(photoBtn),
      scannerRenamedOk,
      manualSafetyBtnsOk,
      modalRenamedOk,
      rgDocBannerOk,
      rgCleanNoJunkOk,
      rawCollapsedDefaultOk,
      civilSplitOk,
      mlKitBridgeOk,
      viewerOpenedOk,
      viewerMovedOk,
      viewerMinimizedOk,
      viewerMaximizedOk,
      redirectNoticeOk,
      siteIsolationOk,
      dimHintsOk,
      extractedDigits: Array.isArray(extractedList) ? extractedList.map(x => x.digits) : [],
      copyBtnH,
      historySavedOk,
      fluxoCButtonsOk,
      face1to1Ok,
      qualifTransitoOk,
      alvosTurnoOk,
      navRestoredAfterCollapseOk
    };
    const photoNumbersOk = Boolean(
      photoBtn && scannerRenamedOk && manualSafetyBtnsOk && modalRenamedOk && civilSplitOk && mlKitBridgeOk &&
      viewerOpenedOk && viewerMovedOk && viewerMinimizedOk && viewerMaximizedOk &&
      redirectNoticeOk && siteIsolationOk && dimHintsOk &&
      fluxoCButtonsOk && face1to1Ok && qualifTransitoOk && alvosTurnoOk &&
      Array.isArray(extractedList) &&
      extractedList.some(x => x.digits === '358912047651238') &&
      copyBtnH >= 44 && historySavedOk &&
      navRestoredAfterCollapseOk
    );

    // Verify embedded player, WhatsApp-bounce and redundant buttons are cleanly removed while Group remains intact
    window.showView('atalhos');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('atalhos');
    await new Promise(r => setTimeout(r, 40));
    const playerBridgeOk = Boolean(
      !window.AzEmbeddedPlayer &&
      !document.getElementById('azEmbeddedPlayerOverlay') &&
      !document.getElementById('azFuncoesEmbeddedPlayerBtn') &&
      !document.getElementById('azWaForwardWhatsappBtn') &&
      document.getElementById('azWhatsappGroupOpenBtn') &&
      document.getElementById('azWhatsappGroupModal')
    );
    const playerBridgeDiag = { playerRemoved: playerBridgeOk };

    // Verify 18bpm companies are closed accordions by default & expand cleanly on tap
    window.showView('18bpm');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('18bpm');
    await new Promise(r => setTimeout(r, 40));
    const cia131ClosedInitially = Boolean(document.getElementById('ciaBody-131')?.classList.contains('hidden'));
    window.toggle18CiaAccordion?.('131');
    const cia131OpenedOnTap = Boolean(!document.getElementById('ciaBody-131')?.classList.contains('hidden'));
    window.toggle18CiaAccordion?.('131');
    const companiesAccordionOk = cia131ClosedInitially && cia131OpenedOnTap;

    window.showView('configuracoes');
    await window.azimuteLoadViewModule?.('configuracoes');
    await new Promise(r => setTimeout(r, 40));
    const perfChk = document.getElementById('azPerfNoBlurChk');
    let perfToggleLiveOk = false;
    if (perfChk && typeof window.azGetMapQualityMode === 'function') {
      const initPerf = perfChk.checked && document.body.classList.contains('az-perf-noblur');
      perfChk.click();
      const offOk = !perfChk.checked && !document.body.classList.contains('az-perf-noblur') && window.azGetMapQualityMode() === 'high';
      perfChk.click();
      const onOk = perfChk.checked && document.body.classList.contains('az-perf-noblur') && window.azGetMapQualityMode() === 'eco';
      window.azSetMapQualityMode?.('auto');
      perfToggleLiveOk = initPerf && offOk && onOk;
    }
    await window.toggleAjustesSectionBox?.('conta_medica', true);
    await new Promise(r => setTimeout(r, 30));
    const ajustesContaBoxOk = Boolean(
      document.getElementById('azCfgAcctIdInput') &&
      document.getElementById('azCfgDeviceRoleSelect') &&
      document.getElementById('azCfgMedBloodSelect') &&
      (document.getElementById('azCfgAcctConnectBtn')?.getBoundingClientRect()?.height || 0) >= 44
    );
    await window.toggleAjustesSectionBox?.('conta_medica', false);
    await window.toggleAjustesSectionBox?.('nav_emergencia', true);
    await new Promise(r => setTimeout(r, 30));
    const ajustesContrastControlsOk = Boolean(
      ajustesContaBoxOk &&
      document.getElementById('btnContrast-pure_black') &&
      document.getElementById('btnContrast-tactical_gray') &&
      !document.getElementById('btnContrast-negative_gray') &&
      document.getElementById('chkLandscapeTacticalKb') &&
      document.getElementById('azEmergContactsInput') &&
      document.getElementById('azEmergAutoDialSelect') &&
      document.getElementById('azStealthCustomKwInput') &&
      document.getElementById('azStealthAutoDndChk') &&
      document.getElementById('azWatchFallChk') &&
      (document.getElementById('azTestWatchAlertBtn')?.getBoundingClientRect()?.height || 0) >= 44 &&
      (document.getElementById('azStealthDndPermBtn')?.getBoundingClientRect()?.height || 0) >= 44 &&
      (document.getElementById('azSafetyPermsBtn')?.getBoundingClientRect()?.height || 0) >= 44 &&
      Array.from(document.querySelectorAll('#azShakeModeSelect option')).some(o => o.value === 'emergency_protocol') &&
      perfToggleLiveOk &&
      (document.getElementById('azAjustesTopLockQthBtn')?.getBoundingClientRect()?.height || 0) >= 44
    );
    await window.toggleAjustesSectionBox?.('conta_medica', false);
    await window.toggleAjustesSectionBox?.('nav_emergencia', false);

    // Verify Unidades: 2a RPM Acessar single-line + 1a RPM opens battalions & closed company accordions + NEXO prompt width
    window.showView('regioes');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('regioes');
    await new Promise(r => setTimeout(r, 60));
    const rmbhClosedDefaultOk = Boolean(document.getElementById('rmbhUnitsBody')?.classList.contains('hidden'));
    document.querySelector('#view-regioes button[onclick*="rmbhUnitsBody"]')?.click();
    await new Promise(r => setTimeout(r, 40));
    const rpm2AcessarSpan = Array.from(document.querySelectorAll('#view-regioes span')).find(s => /^Acessar/i.test((s.textContent || '').trim()));
    const rpmAcessarRange = rpm2AcessarSpan ? (() => { const r = document.createRange(); r.selectNodeContents(rpm2AcessarSpan.firstChild || rpm2AcessarSpan); return r.getClientRects().length; })() : 99;
    document.querySelector('#view-regioes [onclick*="rpm1"]')?.click();
    await new Promise(r => setTimeout(r, 120));
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('rpm1');
    const b1Btn = document.querySelector('#view-rpm1 [data-rpm1-bpm="22º BPM"]');
    if (b1Btn) b1Btn.click();
    await new Promise(r => setTimeout(r, 160));
    const sk1Title = document.getElementById('skeletonTitle')?.textContent || '';
    const skCiaClosed = Boolean(document.getElementById('drawerCiaBody-drawer_0')?.classList.contains('hidden'));
    window.toggleDrawerCiaAccordion?.('drawer_0');
    const skCiaOpened = Boolean(!document.getElementById('drawerCiaBody-drawer_0')?.classList.contains('hidden'));
    window.showView('nexo');
    await new Promise(r => setTimeout(r, 40));
    const nexoInpW = document.getElementById('nexoCentralPromptInput')?.getBoundingClientRect()?.width || 0;
    const unitsAndNexoOk = rmbhClosedDefaultOk && rpmAcessarRange === 1 && sk1Title.includes('22º BPM') && skCiaClosed && skCiaOpened && nexoInpW >= 150;

    // Verify ORBE button removed from map, '+' config button replaces gear, Scroll-down button works cleanly & zero bottom control overlap
    window.showView('gps');
    await new Promise(r => setTimeout(r, 120));
    const orbeRemovedFromMapOk = Boolean(!document.getElementById('azHudOrbeBtn') && !document.getElementById('azMapQuickOrbeBtn'));
    const cfgBtnEl = document.getElementById('azGeoCfgToggleBtn');
    const cfgPlusBtnOk = Boolean(cfgBtnEl && (cfgBtnEl.textContent || '').includes('+') && !(cfgBtnEl.innerHTML || '').includes('19.4 15'));
    const drawerBtnR = document.getElementById('azGeoDrawerToggle')?.getBoundingClientRect();
    const scrollBtnR = document.getElementById('azMapScrollDownBtn')?.getBoundingClientRect();
    const orbBtnR = (document.getElementById('azNexoOrbBtn') || document.getElementById('azNexoCopilotWidget'))?.getBoundingClientRect();
    const centerFabR = document.getElementById('azGeoCenterFab')?.getBoundingClientRect();
    const rectsDisjoint = (a, b) => !a || !b || a.right <= b.left + 1 || b.right <= a.left + 1 || a.bottom <= b.top + 1 || b.bottom <= a.top + 1;
    const toBox = (r) => r ? { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) } : null;

    // Test discrete scroll-down button reaches below-the-fold Lockscreen controls cleanly and restores back to top
    window.scrollTo(0, 0);
    await new Promise(r => setTimeout(r, 40));
    document.getElementById('azMapScrollDownBtn')?.click();
    await new Promise(r => setTimeout(r, 450));
    const scrollDownMovedOk = (window.scrollY || 0) > 80 && document.body.classList.contains('az-gps-scrolled-down');
    document.getElementById('azMapScrollDownBtn')?.click();
    await new Promise(r => setTimeout(r, 450));
    window.scrollTo(0, 0);
    const mapHudNoOverlapDiag = {
      orbeRemovedFromMapOk,
      cfgPlusBtnOk,
      scrollDownMovedOk,
      drawerBtnR: toBox(drawerBtnR),
      scrollBtnR: toBox(scrollBtnR),
      orbBtnR: toBox(orbBtnR),
      centerFabR: toBox(centerFabR),
      d_o: rectsDisjoint(drawerBtnR, orbBtnR),
      d_c: rectsDisjoint(drawerBtnR, centerFabR),
      o_c: rectsDisjoint(orbBtnR, centerFabR),
      d_s: rectsDisjoint(drawerBtnR, scrollBtnR),
      s_c: rectsDisjoint(scrollBtnR, centerFabR),
      s_o: rectsDisjoint(scrollBtnR, orbBtnR)
    };
    const mapHudNoOverlapOk = orbeRemovedFromMapOk && cfgPlusBtnOk && scrollDownMovedOk && mapHudNoOverlapDiag.d_o && mapHudNoOverlapDiag.d_c && mapHudNoOverlapDiag.o_c && mapHudNoOverlapDiag.d_s && mapHudNoOverlapDiag.s_c && mapHudNoOverlapDiag.s_o;

    // Verify Big QTH modal, Account (Colete/Bolso) + Medical Privacy Rule, Watch Alert Countdown, Emergency SMS+Token, Companion Web URL & Red Flashing Marker
    const acctReg = await window.AzOperatorAccount?.registerOrLogin?.({
      accountId: 'sgt_e2e',
      syncPass: 'E2E2026',
      deviceRole: 'bolso',
      profile: {
        indicativo: 'SGT E2E',
        unitBpmCia: '1o BPM - 6a Cia',
        bloodType: 'O+',
        allergies: 'Penicilina',
        medicalConditions: 'Hipertensao leve',
        emergencyContacts: ['+5531988887777'],
        shareMedicalMode: 'guarnicao'
      }
    });
    const dockBadgeBolsoOk = (document.getElementById('azDockDeviceRoleBadge')?.textContent || '').includes('BOLSO');
    window.AzOperatorAccount?.setDeviceRole?.('colete');
    const dockBadgeColeteOk = (document.getElementById('azDockDeviceRoleBadge')?.textContent || '').includes('COLETE');

    // Watch Alert cancellable countdown banner
    await window.AzSafety?.handleWatchAlert?.({ kind: 'immobilization', countdownMs: 8000, force: true });
    const watchBannerOpenOk = document.getElementById('azWatchCountdownBanner')?.style?.display === 'flex';
    document.getElementById('azWatchCancelBtn')?.click();
    const watchBannerCancelOk = document.getElementById('azWatchCountdownBanner')?.style?.display === 'none';

    const bigQthBtn = document.getElementById('azOpenBigQthBtn');
    bigQthBtn?.click();
    await new Promise(r => setTimeout(r, 30));
    const bigQthOpenedOk = document.getElementById('azBigQthModal')?.style?.display === 'flex';
    const bigQthBackClosedOk = Boolean(window.azHandleAndroidBack?.()) && document.getElementById('azBigQthModal')?.style?.display === 'none';

    const emRes = await window.AzSafety?.triggerEmergency?.({ source: 'watch_fall', keyword: 'PRIORIDADE' });
    await new Promise(r => setTimeout(r, 40));
    const selfMarkerEl = document.querySelector('.az-smooth-marker');
    const selfRedMarkerOn = Boolean(selfMarkerEl?.classList?.contains('is-emergency-alert') && document.getElementById('azSelfStatusMapBadge')?.textContent === 'PRIORIDADE SOS');
    const localFeatOk = String(emRes?.webUrl || '').includes('feat=');
    const emergActiveOk = Boolean(
      emRes?.ok &&
      emRes?.viewerToken &&
      Array.isArray(emRes?.contactsUsed) && emRes.contactsUsed.includes('+5531988887777') &&
      String(emRes?.smsText || '').includes('Sangue O+') &&
      String(emRes?.smsText || '').includes('Penicilina') &&
      /Sentido|Estacionario/i.test(String(emRes?.smsText || '')) &&
      window.AzSafety?.isEmergencyActive?.() &&
      document.getElementById('azBigQthModal')?.style?.display === 'flex'
    );
    const stealthAutoStartedOk = Boolean(window.AzSafety?.isStealthRecordingActive?.());
    await window.AzSafety?.stopEmergency?.();
    window.AzSafety?.closeEnlargedQthOverlay?.();
    const selfRedMarkerOk = Boolean(selfRedMarkerOn && !selfMarkerEl?.classList?.contains('is-emergency-alert'));
    const emergStoppedOk = Boolean(!window.AzSafety?.isEmergencyActive?.() && !window.AzSafety?.isStealthRecordingActive?.());

    // Offline cache fallback merge: cached recurrent operator enriches teammate inspector when live telemetry omits medicalSummary
    window.AzOperatorAccount?.upsertRecurrentOperator?.({
      uid: 'u_off_e2e',
      indicativo: 'SD OFF',
      unitBpmCia: '22o BPM',
      bloodType: 'B+',
      allergies: 'Iodo',
      medicalConditions: 'Hipertensao',
      authorizedGuarnicao: true,
      shareMedicalMode: 'guarnicao'
    }, { skipSync: true });
    const offMate = { uid: 'u_off_e2e', qra: 'SD OFF', colorId: 'verde', lat: -19.9191, lng: -43.9386, heading: 0, status: 'EM PATRULHA', emergency: false, markers: [] };
    if (window.AzTac?.tac?.teammates) window.AzTac.tac.teammates['u_off_e2e'] = offMate;
    window.AzTac?.openMateInspector?.(offMate);
    const inspOffTxt = document.getElementById('azMateInspectBody')?.textContent || '';
    const offlineMedMergeOk = inspOffTxt.includes('B+') && inspOffTxt.includes('Iodo') && inspOffTxt.includes('Hipertensao');
    document.getElementById('azCloseMateInspectBtn')?.click();
    if (window.AzTac?.tac?.teammates) delete window.AzTac.tac.teammates['u_off_e2e'];
    window.AzOperatorAccount?.removeRecurrentOperator?.('u_off_e2e');

    await window.azimuteLoadViewModule?.('configuracoes');
    window.AzOperatorAccount?.syncAccountUiAll?.();
    const cfgContactsSyncOk = String(document.getElementById('azCfgMedContactsInput')?.value || '').includes('+5531988887777');
    const prioModalBridgeOk = Boolean(document.getElementById('prioritySosTriggerSafetyBtn'));

    // Medical Privacy rule inside Inspector: restricted outside emergency, released on emergency
    const privMate = {
      uid: 'u_priv_e2e',
      qra: 'CB PRIV',
      colorId: 'ciano',
      lat: -19.9191,
      lng: -43.9386,
      heading: 0,
      status: 'EM PATRULHA',
      emergency: false,
      unitBpmCia: '1o BPM',
      shareMedicalMode: 'emergencia_only',
      medicalSummary: { bloodType: 'AB-', allergies: 'Sulfa', medicalConditions: 'Diabetico' },
      ts: Date.now(),
      staticSince: Date.now(),
      markers: []
    };
    if (window.AzTac?.tac?.teammates) window.AzTac.tac.teammates['u_priv_e2e'] = privMate;
    window.AzTac?.openMateInspector?.(privMate);
    const inspPrivTxt = document.getElementById('azMateInspectBody')?.textContent || '';
    const medPrivHiddenOk = !inspPrivTxt.includes('AB-') && !inspPrivTxt.includes('Sulfa') && inspPrivTxt.includes('protegida');
    privMate.emergency = true;
    window.AzTac?.openMateInspector?.(privMate);
    const inspEmergTxt = document.getElementById('azMateInspectBody')?.textContent || '';
    const medEmergUnlockedOk = inspEmergTxt.includes('AB-') && inspEmergTxt.includes('Sulfa');
    document.getElementById('azCloseMateInspectBtn')?.click();
    if (window.AzTac?.tac?.teammates) delete window.AzTac.tac.teammates['u_priv_e2e'];

    const expiredOk = window.AzSafety?.checkCompanionUrlBoot?.('?emerg=1&room=SOS99&pass=EM99&exp=' + (Date.now() - 900000)) === false;
    const compOk = Boolean(
      window.AzSafety?.checkCompanionUrlBoot?.('?emerg=1&room=SOS99&login=sgt_bravo&pass=EM99&vt=VTOK1&exp=' + (Date.now() + 3600000) + '&target=BRAVO&uid=u_sos_e2e&lat=-19.9191&lng=-43.9386&bat=37&qth=Av%20Brasil,%20500&dir=Sentido%20Norte%20(015%20deg)&suburb=Funcionarios&bpm=1o%20BPM&bt=O%2B&alg=Dipirona&med=Asma&tr=-19.91850,-43.93800;-19.91910,-43.93860')
    );
    await new Promise(r => setTimeout(r, 40));
    const compPanelTxt = document.getElementById('azEmergencyCompanionPanel')?.textContent || '';
    const compLoginOk = window.AzSafety?.getCompanionState?.()?.login === 'sgt_bravo';
    const compTrailUrlOk = compPanelTxt.includes('2 ponto(s) no rastro recente') && compPanelTxt.includes('-19.91910, -43.93860');
    await window.AzTac?.handleIncomingPacket?.({
      kind: 'emergency_sos',
      uid: 'u_sos_e2e',
      qra: 'BRAVO',
      active: true,
      lat: -19.9194,
      lng: -43.9389,
      batteryPct: 35,
      qth: 'Av Brasil, 550',
      trail: [[-19.9185, -43.9380, Date.now() - 5000], [-19.9191, -43.9386, Date.now() - 2000], [-19.9194, -43.9389, Date.now()]]
    });
    await new Promise(r => setTimeout(r, 30));
    const compLivePanelTxt = document.getElementById('azEmergencyCompanionPanel')?.textContent || '';
    const mateRec = window.AzTac?.tac?.teammates?.['u_sos_e2e'];
    const redMarkerOk = Boolean(mateRec?.emergency && mateRec?.colorId === 'vermelho' && mateRec?.markers?.some(m => m.el?.classList?.contains('is-emergency-alert')));
    const compLiveTrailOk = Boolean(
      (window.AzTac?.tac?.matePassivePegadas?.['u_sos_e2e']?.points?.length || 0) >= 3 &&
      window.AzTac?.tac?.visiblePegadasUids?.['u_sos_e2e'] === true &&
      compLivePanelTxt.includes('-19.91940, -43.93890') &&
      compLivePanelTxt.includes('35%')
    );
    document.getElementById('azCompCloseBtn')?.click();
    if (mateRec?.markers) mateRec.markers.forEach(m => { try { m.marker?.remove?.(); } catch (_) {} });
    if (window.AzTac?.tac?.teammates) delete window.AzTac.tac.teammates['u_sos_e2e'];
    if (window.AzTac?.tac?.matePassivePegadas) delete window.AzTac.tac.matePassivePegadas['u_sos_e2e'];
    if (window.AzTac?.tac?.visiblePegadasUids) delete window.AzTac.tac.visiblePegadasUids['u_sos_e2e'];
    window.AzTac?.renderPegadasOnMaps?.();
    await window.AzOperatorAccount?.logoutAccountKeepCache?.();

    const prevQthCache = localStorage.getItem('azimute_last_valid_qth_v1');
    let lastNexoQth = null;
    const unsubQthEvt = window.AzRuntime?.events?.on?.(window.AzContracts.TOPICS.NEXO_QTH_UPDATED, d => {
      lastNexoQth = d;
    });
    window.azApplyResolvedQthUi?.({
      road: 'Rua Perimetral',
      resolvedNumber: '204',
      numberKind: 'estimated',
      suburb: 'Prado',
      city: 'Belo Horizonte',
      qthSource: 'idb-numeral-interpolated',
      lat: -19.921,
      lon: -43.962,
      acc: 8
    });
    const qthHomeWithNum = document.getElementById('statusBarQth')?.textContent?.trim() || '';
    const qthQuickWithNum = document.getElementById('homeQuickQth')?.textContent?.trim() || '';
    const qthHudStreetWithNum = document.getElementById('hudCurrentStreet')?.textContent?.trim() || '';
    const qthHudBannerWithNum = document.getElementById('azHudStreetLine')?.textContent?.trim() || '';
    const qthLockStreetWithNum = window.AzNexos?.native?.getLastLockQth?.()?.street || '';
    const qthLockFullWithNum = lastNexoQth?.value?.fullAddress || '';
    const qthWithNumOk = qthHomeWithNum === 'Rua Perimetral, 204 • Prado - Belo Horizonte'
      && qthQuickWithNum === 'Rua Perimetral, 204'
      && qthHudBannerWithNum === qthHomeWithNum
      && qthHudStreetWithNum === 'Rua Perimetral, 204'
      && qthLockStreetWithNum === 'Rua Perimetral, 204'
      && qthLockFullWithNum === 'Rua Perimetral, 204';

    window.azApplyResolvedQthUi?.({
      road: 'Rua Perimetral,',
      resolvedNumber: undefined,
      numberKind: 'none',
      suburb: 'Prado',
      city: 'Belo Horizonte',
      qthSource: 'nominatim-reverse',
      lat: -19.921,
      lon: -43.962,
      acc: 8
    });
    const qthHomeNoNum = document.getElementById('statusBarQth')?.textContent?.trim() || '';
    const qthLockStreetNoNum = window.AzNexos?.native?.getLastLockQth?.()?.street || '';
    const qthNoNumOk = qthHomeNoNum === 'Rua Perimetral • Prado - Belo Horizonte'
      && !qthHomeNoNum.includes('undefined')
      && !qthHomeNoNum.includes(', •')
      && lastNexoQth?.value?.street === 'Rua Perimetral'
      && qthLockStreetNoNum === 'Rua Perimetral';

    window.dispatchEvent(new CustomEvent('az:native-qth', {
      detail: { road: 'Rua Perimetral', number: '310', suburb: 'Prado', city: 'Belo Horizonte', lat: -19.921, lon: -43.962 }
    }));
    await new Promise(r => setTimeout(r, 40));
    const qthHomeNative = document.getElementById('statusBarQth')?.textContent?.trim() || '';
    const qthLockStreetNative = window.AzNexos?.native?.getLastLockQth?.()?.street || '';
    const qthNativeBridgeOk = qthHomeNative === 'Rua Perimetral, 310 • Prado - Belo Horizonte'
      && lastNexoQth?.value?.fullAddress === 'Rua Perimetral, 310'
      && qthLockStreetNative === 'Rua Perimetral, 310';
    const qthDiag = {
      qthHomeWithNum, qthQuickWithNum, qthHudStreetWithNum, qthHudBannerWithNum, qthLockStreetWithNum, qthLockFullWithNum,
      qthHomeNoNum, qthLockStreetNoNum, qthHomeNative, qthLockStreetNative
    };
    if (typeof unsubQthEvt === 'function') unsubQthEvt();
    if (prevQthCache === null) localStorage.removeItem('azimute_last_valid_qth_v1');
    else localStorage.setItem('azimute_last_valid_qth_v1', prevQthCache);

    // Sentido de deslocamento + proximidade de bairro no HUD, tela inicial, overlay, equipe, web/SMS e NEXO
    window.showView('gps');
    await new Promise(r => setTimeout(r, 60));
    window.azApplyResolvedQthUi?.({
      road: 'Av. Amazonas',
      resolvedNumber: '2400',
      numberKind: 'exact',
      suburb: 'Prado',
      city: 'Belo Horizonte',
      qthSource: 'local',
      lat: -19.9248,
      lon: -43.9632,
      acc: 5
    });
    window.AzRuntime?.gps?.resetFilter?.();
    const mvBaseTs = Date.now() - 25000;
    window.AzRuntime?.gps?.pushExternalFix?.({ latitude: -19.9248, longitude: -43.9632, accuracy: 5, speed: 8.0, timestamp: mvBaseTs });
    await new Promise(r => setTimeout(r, 25));
    window.AzRuntime?.gps?.pushExternalFix?.({ latitude: -19.9245, longitude: -43.9620, accuracy: 5, speed: 8.5, timestamp: mvBaseTs + 15000 });
    await new Promise(r => setTimeout(r, 40));
    window.azRefreshMovementReferenceUi?.();
    const mvCourseState = window.AzRuntime?.gps?.getCourseState?.();
    const mvHudBox = document.getElementById('azMicroTelemetryHud');
    const mvHudCourseEl = document.getElementById('azHudCourseLine');
    const mvHomeCourseEl = document.getElementById('statusBarCourseLine');
    const mvDetCourseEl = document.getElementById('hudCurrentCourseLine');
    const mvHudText = mvHudCourseEl?.textContent?.trim() || '';
    const mvHomeText = mvHomeCourseEl?.textContent?.trim() || '';
    const mvDetText = mvDetCourseEl?.textContent?.trim() || '';
    const mvStreetKeepOk = document.getElementById('statusBarQth')?.textContent?.trim() === 'Av. Amazonas, 2400 • Prado - Belo Horizonte'
      && document.getElementById('azHudStreetLine')?.textContent?.trim() === 'Av. Amazonas, 2400 • Prado - Belo Horizonte';
    const mvMovingHudOk = Boolean(
      mvCourseState?.moving &&
      mvHudBox?.classList?.contains('has-course') &&
      mvHudText.includes('SENTIDO ') &&
      mvHudText.includes('PROX. ') &&
      mvHomeText === mvHudText &&
      !mvHomeCourseEl?.classList?.contains('hidden') &&
      mvDetText === mvHudText &&
      mvStreetKeepOk
    );

    window.AzSafety?.showEnlargedQthOverlay?.();
    await new Promise(r => setTimeout(r, 25));
    const mvBigQthTxt = document.getElementById('azBigQthCourseText')?.textContent?.trim() || '';
    const mvBigQthOk = mvBigQthTxt === mvHudText && mvBigQthTxt.includes('SENTIDO ');
    window.AzSafety?.closeEnlargedQthOverlay?.();

    const mvEmUrl = window.AzSafety?.buildEmergencyWebUrl?.({
      room: 'SOSMV',
      pass: '1234',
      qra: 'ALFA01',
      login: 'ALFA_E2E',
      qth: 'Av. Amazonas, 2400',
      sentidoVia: window.azLatestMovementRef?.sentidoVia || '',
      proxBairro: window.azLatestMovementRef?.proxBairro || '',
      lat: -19.9242,
      lng: -43.9600,
      batteryPct: 68,
      token: 'TMV1'
    }) || '';
    const mvEmSms = window.AzSafety?.buildEmergencySmsText?.({
      qra: 'ALFA01',
      login: 'ALFA_E2E',
      qth: 'Av. Amazonas, 2400',
      sentidoVia: window.azLatestMovementRef?.sentidoVia || '',
      proxBairro: window.azLatestMovementRef?.proxBairro || '',
      suburb: 'Prado',
      lat: -19.9242,
      lng: -43.9600,
      webUrl: mvEmUrl,
      room: 'SOSMV',
      pass: '1234'
    }) || '';
    const mvWebSmsOk = mvEmUrl.includes('dir=') && mvEmUrl.includes('prox=') && mvEmSms.includes('Sentido ') && mvEmSms.includes('Prox.');

    await window.AzTac?.handleIncomingPacket?.({
      kind: 'pos',
      uid: 'u_course_e2e',
      qra: 'BRAVO-02',
      lat: -19.9240,
      lng: -43.9585,
      sentidoVia: 'Sentido Leste / Centro (078 deg) • Prox. Barro Preto',
      proxBairro: 'Barro Preto',
      moving: true,
      batteryPct: 71
    });
    const mvMate = window.AzTac?.tac?.teammates?.['u_course_e2e'];
    if (mvMate) window.AzTac?.openMateInspector?.(mvMate);
    await new Promise(r => setTimeout(r, 20));
    const mvMateBodyTxt = document.getElementById('azMateInspectBody')?.textContent || '';
    const mvMateInspectorOk = Boolean(mvMate && mvMateBodyTxt.includes('Desloc.:') && mvMateBodyTxt.includes('Sentido Leste / Centro') && mvMateBodyTxt.includes('Barro Preto') && !mvMateBodyTxt.includes('Prox. Barro Preto • Próx. Barro Preto'));
    document.getElementById('azMateInspectModal')?.classList?.remove('is-open');
    if (mvMate?.markers) mvMate.markers.forEach(m => { try { m.marker?.remove?.(); } catch (_) {} });
    if (window.AzTac?.tac?.teammates) delete window.AzTac.tac.teammates['u_course_e2e'];

    const mvCurStreetMain = (document.getElementById('statusBarQth')?.textContent || window.azimuteLastStreet || '').split('•')[0].trim();
    const mvNexoRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('sentido');
    const mvNexoOk = Boolean(mvNexoRes && mvNexoRes.intent === 'live_qth' && mvCurStreetMain && mvNexoRes.replyText?.includes(mvCurStreetMain) && /SENTIDO/i.test(mvNexoRes.replyText || ''));

    // Stationary fix must suppress HUD/home direction flicker while keeping detail proximity
    window.AzRuntime?.gps?.pushExternalFix?.({ latitude: -19.9245, longitude: -43.9620, accuracy: 8, speed: 0.1, timestamp: mvBaseTs + 20000 });
    await new Promise(r => setTimeout(r, 35));
    window.azRefreshMovementReferenceUi?.();
    const mvStopSuppressedOk = Boolean(
      !mvHudBox?.classList?.contains('has-course') &&
      mvHudCourseEl?.style?.display === 'none' &&
      mvHomeCourseEl?.classList?.contains('hidden') &&
      (mvDetCourseEl?.textContent || '').includes('Proximo ao bairro')
    );
    window.AzRuntime?.gps?.resetFilter?.();

    const movementCourseDiag = {
      mvMovingHudOk,
      mvBigQthOk,
      mvWebSmsOk,
      mvMateInspectorOk,
      mvNexoOk,
      mvStopSuppressedOk,
      mvHudText
    };
    const movementCourseE2eOk = Boolean(mvMovingHudOk && mvBigQthOk && mvWebSmsOk && mvMateInspectorOk && mvNexoOk && mvStopSuppressedOk);

    // Controlador NEXO Offline por Voz: Navegacao, Rolagem, SAMU 192 + Endereco Gigante, MARCH + Torniquete e Camera APH
    const navToolsRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir ferramentas');
    await new Promise(r => setTimeout(r, 30));
    const navToolsOk = navToolsRes?.intent === 'ui_nav' && window.azimuteCurrentViewId === 'atalhos';
    const navUnitsRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir unidades');
    await new Promise(r => setTimeout(r, 30));
    const navUnitsOk = navUnitsRes?.intent === 'ui_nav' && window.azimuteCurrentViewId === 'regioes';
    const navHomeRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir inicio');
    await new Promise(r => setTimeout(r, 30));
    const navHomeOk = navHomeRes?.intent === 'ui_nav' && window.azimuteCurrentViewId === 'home';
    const navAphRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir aph');
    await new Promise(r => setTimeout(r, 60));
    const navAphOk = Boolean(navAphRes?.intent === 'ui_nav' && window.azimuteCurrentViewId === 'saude' && document.getElementById('aphTacticalAssistSection'));

    const mGuide1 = await window.AzNexoOrchestrator?.interpretAndExecute?.('guiar march');
    const mGuide2 = await window.AzNexoOrchestrator?.interpretAndExecute?.('proximo passo march');
    const marchStepTxt = document.getElementById('aphMarchStepTitle')?.textContent || '';
    const marchVoiceOk = mGuide1?.intent === 'aph_march_guide' && mGuide2?.intent === 'aph_march_guide' && marchStepTxt.startsWith('A ') && marchStepTxt.includes('Vias Aereas');

    const trqStartRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('iniciar torniquete');
    const trqRunningOk = Boolean(trqStartRes?.intent === 'aph_tourniquet' && window.AzAphAssist?.getTourniquetState?.()?.running);
    window.AzAphAssist?.resetTourniquetTimer?.();

    const camOpenRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir camera');
    await new Promise(r => setTimeout(r, 40));
    const camMod = document.getElementById('aphCameraModal');
    const aphCamOpenedOk = Boolean(camOpenRes?.intent === 'aph_camera' && camMod && !camMod.classList.contains('hidden'));
    const camNoteInp = document.getElementById('aphCamVoiceNoteInput');
    if (camNoteInp) camNoteInp.value = 'Hemorragia controlada no MIE';
    const capturedRec = await window.AzAphAssist?.capturePhotoToCase?.();
    const caseListTxt = document.getElementById('aphCaseEntriesList')?.textContent || '';
    const aphCaseSavedOk = Boolean(
      capturedRec &&
      String(capturedRec.imageDataUrl || '').startsWith('data:image/') &&
      String(capturedRec.qth || '').length > 4 &&
      caseListTxt.includes('Hemorragia controlada no MIE')
    );
    await window.AzAphAssist?.clearCaseRecords?.();
    window.AzAphAssist?.closeCamera?.();

    // Rolagem em modal rolavel (protocolo APH) e retorno por voz ('voltar')
    await window.openOfflineAphProtocol?.('hemorragia');
    await new Promise(r => setTimeout(r, 40));
    const protoMod = document.getElementById('offlineAphProtocolModal');
    const protoCard = protoMod ? protoMod.querySelector(':scope > div') : null;
    if (protoCard) protoCard.scrollTop = 0;
    const scrollDownRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('rolar para baixo');
    const scrollTopRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('topo');
    const scrollBackRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('voltar');
    const voiceScrollOk = Boolean(
      scrollDownRes?.intent === 'ui_scroll' &&
      scrollTopRes?.intent === 'ui_scroll' &&
      scrollBackRes?.intent === 'ui_back' &&
      protoMod?.classList?.contains('hidden')
    );

    // Conferencia de endereco gigante + Ligacao SAMU 192 mantendo tela gigante aberta
    const bigAddrRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('conferir endereco');
    await new Promise(r => setTimeout(r, 60));
    const bigModalEl = document.getElementById('azBigQthModal');
    const bigStreetTxt = document.getElementById('azBigQthStreetText')?.textContent?.trim() || '';
    const bigBpmTxt = document.getElementById('azBigQthBpmText')?.textContent?.trim() || '';
    const bigHospTxt = document.getElementById('azBigQthHospText')?.textContent?.trim() || '';
    const bigAddressOk = Boolean(
      bigAddrRes?.intent === 'address_check' &&
      bigModalEl && bigModalEl.style.display === 'flex' &&
      bigStreetTxt.length > 5 &&
      bigBpmTxt.length > 2 && bigBpmTxt !== '--' &&
      bigHospTxt.includes('km')
    );

    const samuRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('ligar para o samu');
    await new Promise(r => setTimeout(r, 60));
    const samuAttempt = window.AzSafety?.getLastCallAttempt?.();
    const samuBannerTxt = document.getElementById('azBigQthModeTag')?.textContent || '';
    const samuCallOk = Boolean(
      samuRes?.intent === 'samu_call' &&
      samuAttempt && samuAttempt.number === '192' &&
      samuAttempt.speakerphone === true &&
      samuAttempt.bigQthVisible === true &&
      bigModalEl && bigModalEl.style.display === 'flex' &&
      samuBannerTxt.includes('SAMU 192')
    );
    window.AzSafety?.closeEnlargedQthOverlay?.();
    window.showView('gps');
    await new Promise(r => setTimeout(r, 40));

    const voiceControllerDiag = {
      navToolsOk,
      navUnitsOk,
      navHomeOk,
      navAphOk,
      marchVoiceOk,
      m1Intent: mGuide1?.intent || '',
      m2Intent: mGuide2?.intent || '',
      marchStepTxt,
      trqRunningOk,
      aphCamOpenedOk,
      aphCaseSavedOk,
      voiceScrollOk,
      bigAddressOk,
      samuCallOk,
      bigStreetTxt,
      bigBpmTxt,
      bigHospTxt,
      speechEngineMode: window.AzVoiceTactical?.getSpeechEngineMode?.() || ''
    };
    const voiceControllerE2eOk = Boolean(
      navToolsOk && navUnitsOk && navHomeOk && navAphOk &&
      marchVoiceOk && trqRunningOk && aphCamOpenedOk && aphCaseSavedOk &&
      voiceScrollOk && bigAddressOk && samuCallOk
    );

    const safetyProtocolDiag = {
      acctReg: Boolean(acctReg?.ok),
      dockBadgeBolsoOk,
      dockBadgeColeteOk,
      watchBannerOpenOk,
      watchBannerCancelOk,
      bigQthOpenedOk,
      bigQthBackClosedOk,
      emergActiveOk,
      stealthAutoStartedOk,
      emergStoppedOk,
      medPrivHiddenOk,
      medEmergUnlockedOk,
      expiredOk,
      compOk,
      compBat: compPanelTxt.includes('37%'),
      compQth: compPanelTxt.includes('Av Brasil, 500'),
      compMed: compPanelTxt.includes('Dipirona'),
      compLoginOk,
      compTrailUrlOk,
      compLiveTrailOk,
      redMarkerOk,
      selfRedMarkerOk,
      localFeatOk,
      offlineMedMergeOk,
      cfgContactsSyncOk,
      prioModalBridgeOk,
      qthWithNumOk,
      qthNoNumOk,
      qthNativeBridgeOk,
      qthDiag
    };
    const safetyProtocolE2eOk = Object.values(safetyProtocolDiag).every(Boolean);

    // Offline NEXO Voice Engine & Tactical Voice Triggers (normalized, 300ms restart, state HUD, single optional key default offline)
    window.AzVoiceTactical?.setVoiceState?.('listening', 'ESCUTA ATIVA');
    const chipListenOk = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim() === 'ESCUTA ATIVA';
    window.AzVoiceTactical?.setVoiceState?.('processing', 'PROCESSANDO');
    const chipProcessOk = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim() === 'PROCESSANDO';
    window.AzVoiceTactical?.setVoiceState?.('speaking', 'FALANDO');
    const chipSpeakOk = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim() === 'FALANDO';
    window.AzVoiceTactical?.setVoiceState?.('idle', 'OFFLINE PRONTO');
    const chipIdleOk = (document.getElementById('azNexoVoiceStatusChip')?.textContent || '').trim() === 'OFFLINE PRONTO';
    const restartDelay300Ok = window.AzVoiceTactical?.getAutoRestartDelayMs?.() === 300;
    const pedraoCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('  nexo, Pedrão! ');
    const stopRecCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('parar gravacao');
    const flashOnCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('ligar lanterna');
    const flashOffCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('desligar lanterna');
    const pegOnCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('mostrar pegadas');
    const pegOffCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('ocultar pegadas');
    const socorroCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('socorro!');
    await new Promise(r => setTimeout(r, 40));
    const cancelEmergCmdRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('cancelar emergencia');
    await window.AzSafety?.stopEmergency?.();
    await window.AzSafety?.stopStealthRecording?.();
    window.AzSafety?.closeEnlargedQthOverlay?.();
    if (window.AzTac?.tac && /^SOS/.test(window.AzTac.tac.roomCode || '')) {
      window.AzTac.tac.roomCode = '';
    }
    const nexoVoiceEngineDiag = {
      chipListenOk,
      chipProcessOk,
      chipSpeakOk,
      chipIdleOk,
      restartDelay300Ok,
      pedraoIntentOk: pedraoCmdRes?.intent === 'safety_recording',
      stopRecIntentOk: stopRecCmdRes?.intent === 'safety_recording',
      flashOnIntentOk: flashOnCmdRes?.intent === 'ui_flashlight',
      flashOffIntentOk: flashOffCmdRes?.intent === 'ui_flashlight',
      pegOnIntentOk: pegOnCmdRes?.intent === 'ui_pegadas',
      pegOffIntentOk: pegOffCmdRes?.intent === 'ui_pegadas',
      socorroIntentOk: socorroCmdRes?.intent === 'safety_emergency',
      cancelEmergIntentOk: cancelEmergCmdRes?.intent === 'safety_emergency'
    };
    const nexoVoiceEngineE2eOk = Object.values(nexoVoiceEngineDiag).every(Boolean);

    const allViewIds = ['home','gps','atalhos','unidades','regioes','34bpm','saude','operacional','legislacao','drones','radio','deslocamento','nexo','estadios','configuracoes'];
    const viewSweepAnomalies = [];
    for (const vid of allViewIds) {
      window.showView(vid);
      if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule(vid);
      await new Promise(r => setTimeout(r, 25));
      const ovX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
      const transpCnt = Array.from(document.querySelectorAll('#view-' + vid + ' input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]), #view-' + vid + ' select, #view-' + vid + ' textarea')).filter(el => {
        const s = getComputedStyle(el);
        if (s.display === 'none' || s.visibility === 'hidden' || el.offsetParent === null) return false;
        return parseFloat(s.opacity || '1') < 0.9 || s.backgroundColor === 'rgba(0, 0, 0, 0)' || s.backgroundColor === 'transparent';
      }).length;
      if (ovX > 1 || transpCnt > 0) viewSweepAnomalies.push({ vid, ovX, transpCnt });
    }
    const allViewsSweepOk = viewSweepAnomalies.length === 0;

    // Auditoria de Campo E2E: MARCH unico, icones a esquerda, Mineirao/34 BPM, IMEI Luhn e NEXO Alexa
    window.showView('saude');
    if (window.azimuteLoadAphModule) await window.azimuteLoadAphModule();
    await new Promise(r => setTimeout(r, 40));
    const aphIconsOk = Boolean(
      document.getElementById('aphProntuarioModuleBox') &&
      document.querySelector('#azAphOpenMedAccountBtn svg, #azAphOpenMedAccountBtn [data-lucide]') &&
      document.querySelector('#azAphOpenGuarnicaoBtn svg, #azAphOpenGuarnicaoBtn [data-lucide]')
    );
    const marchUnifiedOk = Boolean(
      window.AzContracts?.MARCH_PROTOCOL_STEPS?.length === 5 &&
      window.AzAphAssist?.MARCH_STEPS === window.AzContracts?.MARCH_PROTOCOL_STEPS
    );
    window.showView('atalhos');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('atalhos');
    await new Promise(r => setTimeout(r, 40));
    const atalhosStartClosedOk = Boolean(
      document.getElementById('boxAtalhosSafetyBody')?.classList.contains('hidden') &&
      document.getElementById('boxAtalhosAccountBody')?.classList.contains('hidden')
    );
    window.toggleAtalhosModuleBox?.('safety', true);
    const safetyBtnHeightOk = (document.getElementById('azManualEmergencyBtn')?.getBoundingClientRect().height || 0) >= 44;
    window.toggleAtalhosModuleBox?.('safety', false);

    // Verifica APH com caixas principais fechadas por padrao
    window.showView('saude');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('saude');
    await new Promise(r => setTimeout(r, 40));
    const aphClosedDefaultOk = Boolean(
      document.getElementById('aphProntuarioBody')?.classList.contains('hidden') &&
      document.getElementById('aphTacticalAssistBody')?.classList.contains('hidden')
    );

    // Verifica Ajustes: cabecalho Lock QTH em caqui (nao branco) e numeracao 1..6 sem 0.
    window.showView('configuracoes');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('configuracoes');
    await new Promise(r => setTimeout(r, 40));
    const lockTitleEl = document.querySelector('#azAjustesLockQthTopCard strong');
    const ajustesBtns = Array.from(document.querySelectorAll('#configuracoesMainContainer button[id^="btnToggleAjustesSec-"]'));
    const ajustesTitles = ajustesBtns.map(b => (b.textContent || '').trim());
    const ajustesUiOk = Boolean(
      lockTitleEl &&
      !lockTitleEl.classList.contains('text-white') &&
      lockTitleEl.classList.contains('text-pmmg-khaki') &&
      ajustesTitles.length === 6 &&
      !ajustesTitles.some(t => t.startsWith('0.')) &&
      [1, 2, 3, 4, 5, 6].every((n, i) => ajustesTitles[i]?.startsWith(String(n) + '.'))
    );

    // Verifica 5o BPM E2E completo (navegacao RPM1, 6 abas, Cias fechadas, busca "Estoril", Voz e Jurisdicao)
    window.showView('regioes');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('regioes');
    await new Promise(r => setTimeout(r, 40));
    const bpm5Trigger = document.querySelector('[data-rpm1-bpm="5º BPM"]');
    if (bpm5Trigger) bpm5Trigger.click();
    else window.showView('5bpm');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('5bpm');
    await new Promise(r => setTimeout(r, 50));
    const v5 = document.getElementById('view-5bpm');
    const cia10Body = document.getElementById('ciaBody-5-10');
    const cia10ClosedInitially = Boolean(cia10Body?.classList.contains('hidden'));
    window.toggle5CiaAccordion?.('5-10');
    const cia10OpenedOnClick = Boolean(cia10Body && !cia10Body.classList.contains('hidden'));
    window.toggle5CiaAccordion?.('5-10');
    const s5 = document.getElementById('internalSearch5');
    let search5Ok = false;
    if (s5) {
      s5.value = 'Estoril';
      window.filter5BpmContent?.();
      search5Ok = Boolean(
        !document.querySelector('[data-cia-card="5-126"]')?.classList.contains('hidden') &&
        document.querySelector('[data-cia-card="5-10"]')?.classList.contains('hidden')
      );
      window.clear5Search?.();
    }
    const jurPalmeiras = window.resolveTerritorialJurisdiction?.('Palmeiras', 'Belo Horizonte');
    const jurBuritis = window.resolveTerritorialJurisdiction?.('Buritis', 'Belo Horizonte');
    const nexo5Res = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir 5 bpm', { silent: true });
    const bpm5OverflowOk = document.documentElement.scrollWidth <= window.innerWidth + 1;
    const bpm5E2eOk = Boolean(
      v5 && !v5.classList.contains('hidden') &&
      v5.querySelectorAll('button[id^="tab-5-"]').length === 6 &&
      cia10ClosedInitially && cia10OpenedOnClick &&
      search5Ok &&
      jurPalmeiras?.battalion === '5º BPM' && jurPalmeiras?.cia === '10ª Cia' &&
      jurBuritis?.battalion === '5º BPM' && jurBuritis?.cia === '126ª Cia' &&
      nexo5Res?.intent === 'ui_nav' && (nexo5Res?.confirmed || []).some(c => String(c).includes('5bpm')) &&
      bpm5OverflowOk
    );

    // Verifica 1o, 41o e 49o BPM E2E (6 abas, Cias fechadas, busca, voz e overflow)
    let bpmBatchOk = true;
    for (const [num, ciaKey, searchTerm, showCard, hideCard] of [
      ['1', '1-4', 'Savassi', '1-4', '1-6'],
      ['41', '41-11', 'Tirol', '41-12', '41-11'],
      ['49', '49-14', 'Mantiqueira', '49-14', '49-15']
    ]) {
      window.showView(num + 'bpm');
      if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule(num + 'bpm');
      await new Promise(r => setTimeout(r, 40));
      const vw = document.getElementById('view-' + num + 'bpm');
      const body = document.getElementById('ciaBody-' + ciaKey);
      const closed0 = Boolean(body?.classList.contains('hidden'));
      window['toggle' + num + 'CiaAccordion']?.(ciaKey);
      const opened1 = Boolean(body && !body.classList.contains('hidden'));
      window['toggle' + num + 'CiaAccordion']?.(ciaKey);
      const inp = document.getElementById('internalSearch' + num);
      let sOk = false;
      if (inp) {
        inp.value = searchTerm;
        window['filter' + num + 'BpmContent']?.();
        sOk = Boolean(
          !document.querySelector('[data-cia-card="' + showCard + '"]')?.classList.contains('hidden') &&
          document.querySelector('[data-cia-card="' + hideCard + '"]')?.classList.contains('hidden')
        );
        window['clear' + num + 'Search']?.();
      }
      const nRes = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir ' + num + ' bpm', { silent: true });
      const ovOk = document.documentElement.scrollWidth <= window.innerWidth + 1;
      if (!(vw && !vw.classList.contains('hidden') && vw.querySelectorAll('button[id^="tab-' + num + '-"]').length === 6 && closed0 && opened1 && sOk && nRes?.intent === 'ui_nav' && ovOk)) {
        bpmBatchOk = false;
      }
    }

    const atalhosCardsOk = Boolean(
      document.getElementById('atalhosSafetyModuleCard') &&
      document.getElementById('atalhosAccountModuleCard') &&
      document.querySelector('#azOpenAccountProfileBtn svg, #azOpenAccountProfileBtn [data-lucide]') &&
      atalhosStartClosedOk &&
      safetyBtnHeightOk &&
      aphClosedDefaultOk &&
      ajustesUiOk &&
      bpm5E2eOk &&
      bpmBatchOk
    );
    window.toggleApoioCategoryBox?.('abordagem');
    const luhnCheckUi = window.AzPhotoNumbers?.syncQuickImeiUi?.('490154203237518');
    const imeiUiOk = Boolean(luhnCheckUi?.validLuhn && (document.getElementById('azQuickImeiLuhnBadge')?.textContent || '').includes('LUHN OK'));
    window.toggleApoioCategoryBox?.('abordagem');

    window.showView('estadios');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('estadios');
    await new Promise(r => setTimeout(r, 40));
    const estadiosBtnOk = Boolean(document.getElementById('btnMinOpenInteractiveMap'));
    const focusMin = window.azFocusStadiumOnInteractiveMap?.('mineirao');
    await new Promise(r => setTimeout(r, 120));
    const dsAfterMin = window.azimuteGetGeoDatasets?.() || {};
    const pmp34Ok = Array.isArray(dsAfterMin.unidades) && dsAfterMin.unidades.some(u => /34/.test(u.name) && Math.abs(u.lat - (-19.9032)) < 0.005);
    const estadiosLayerOk = Array.isArray(dsAfterMin.estadios) && dsAfterMin.estadios.some(e => /Mineir/i.test(e.name));
    const mineiraoMapOk = Boolean(estadiosBtnOk && focusMin && Math.abs(focusMin.lat - (-19.8658)) < 0.001 && pmp34Ok && estadiosLayerOk);

    const bareTrqE2e = await window.AzNexoOrchestrator?.interpretAndExecute?.('torniquete');
    window.AzAphAssist?.stopTourniquetTimer?.();
    window.AzAphAssist?.resetTourniquetTimer?.();
    const trqQstE2e = await window.AzNexoOrchestrator?.interpretAndExecute?.('Como aplicar torniquete no protocolo MARCH do APH?');
    const nexoBareVoiceOk = Boolean(bareTrqE2e?.intent === 'aph_tourniquet' && trqQstE2e?.intent === 'aph_protocol' && trqQstE2e?.replyText?.includes('5 a 7 cm'));
    const auditoriaCampoDiag = { aphIconsOk, marchUnifiedOk, atalhosCardsOk, imeiUiOk, mineiraoMapOk, pmp34Ok, estadiosLayerOk, nexoBareVoiceOk };
    const auditoriaCampoE2eOk = Object.values(auditoriaCampoDiag).every(Boolean);

    // 34o BPM padronizado no modelo do 18o BPM
    window.showView('rpm1');
    if (window.azimuteLoadViewModule) await window.azimuteLoadViewModule('rpm1');
    await new Promise(r => setTimeout(r, 40));
    const rpm1Card34 = document.querySelector('#view-rpm1 [data-rpm1-bpm="34º BPM"]');
    rpm1Card34?.click();
    await new Promise(r => setTimeout(r, 80));
    const view34 = document.getElementById('view-34bpm');
    const view34Visible = Boolean(view34 && !view34.classList.contains('hidden'));
    const unitHeader34Ok = Boolean(window.azimuteCurrentViewId === '34bpm' && (view34?.querySelector('h2')?.textContent || '').includes('34º') && document.getElementById('bnav-regioes')?.classList.contains('bnav-active'));
    const body34_8 = document.getElementById('ciaBody-34-8');
    const cia34ClosedInit = Boolean(body34_8 && body34_8.classList.contains('hidden'));
    document.getElementById('ciaHdr-34-8')?.click();
    const cia34OpenedTap = Boolean(body34_8 && !body34_8.classList.contains('hidden'));
    window.switch34Tab?.('contatos');
    const sub34ContatosOk = Boolean(!document.getElementById('sub34-contatos')?.classList.contains('hidden'));
    window.switch34Tab?.('cias');
    const search34Inp = document.getElementById('internalSearch34');
    if (search34Inp) {
      search34Inp.value = 'Ouro Preto';
      window.filter34BpmContent?.();
    }
    const cia17CardVisible = Boolean(document.getElementById('ciaHdr-34-17')?.closest('.bg-pmmg-card') && !document.getElementById('ciaHdr-34-17').closest('.bg-pmmg-card').classList.contains('hidden'));
    const cia8CardHidden = Boolean(document.getElementById('ciaHdr-34-8')?.closest('.bg-pmmg-card')?.classList.contains('hidden'));
    window.clear34Search?.();
    const cia34ResetClosed = Boolean(body34_8 && body34_8.classList.contains('hidden'));
    await window.openBattalionPlaceholder?.('34º BPM', 'Belo Horizonte', 'Av. Américo Vespúcio, 2391');
    await new Promise(r => setTimeout(r, 40));
    const placeholderRoutes34Ok = Boolean(view34 && !view34.classList.contains('hidden') && document.getElementById('view-skeleton')?.classList.contains('hidden'));
    const nexoOpen34 = await window.AzNexoOrchestrator?.interpretAndExecute?.('abrir 34 bpm');
    const nexoOpen34Ok = Boolean(nexoOpen34?.intent === 'ui_nav' && window.azimuteCurrentViewId === '34bpm');
    const juris34_9 = window.resolveTerritorialJurisdiction?.('Padre Eustáquio', 'Belo Horizonte');
    const juris34_17 = window.resolveTerritorialJurisdiction?.('Ouro Preto', 'Belo Horizonte');
    const juris34Ok = Boolean(juris34_9?.battalion === '34º BPM' && /9ª/.test(juris34_9?.cia || '') && juris34_17?.battalion === '34º BPM' && /17ª/.test(juris34_17?.cia || ''));
    const bpm34Diag = { view34Visible, unitHeader34Ok, cia34ClosedInit, cia34OpenedTap, sub34ContatosOk, cia17CardVisible, cia8CardHidden, cia34ResetClosed, placeholderRoutes34Ok, nexoOpen34Ok, juris34Ok };
    const bpm34E2eOk = Object.values(bpm34Diag).every(Boolean);

    window.showView('gps');
    await new Promise(r => setTimeout(r, 80));

    return {
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      headerNoOverlapOk,
      estadiosSingleLineOk,
      companiesAccordionOk,
      nexoHudFitsPortrait,
      contrastProfilesOk,
      contrastDiag,
      fullscreenUnifiedOk,
      expandedBlueFabOk,
      photoNumbersOk,
      photoNumbersDiag,
      playerBridgeOk,
      playerBridgeDiag,
      ajustesContrastControlsOk,
      unitsAndNexoOk,
      mapHudNoOverlapOk,
      mapHudNoOverlapDiag,
      movementCourseE2eOk,
      movementCourseDiag,
      voiceControllerE2eOk,
      voiceControllerDiag,
      safetyProtocolE2eOk,
      safetyProtocolDiag,
      nexoVoiceEngineE2eOk,
      nexoVoiceEngineDiag,
      auditoriaCampoE2eOk,
      auditoriaCampoDiag,
      bpm34E2eOk,
      bpm34Diag,
      allViewsSweepOk,
      viewSweepAnomalies
    };
  })()`);
  assert(
    portraitCheck.overflowX <= 1 &&
    portraitCheck.headerNoOverlapOk &&
    portraitCheck.estadiosSingleLineOk &&
    portraitCheck.companiesAccordionOk &&
    portraitCheck.nexoHudFitsPortrait &&
    portraitCheck.contrastProfilesOk &&
    portraitCheck.fullscreenUnifiedOk &&
    portraitCheck.expandedBlueFabOk &&
    portraitCheck.photoNumbersOk &&
    portraitCheck.playerBridgeOk &&
    portraitCheck.ajustesContrastControlsOk &&
    portraitCheck.unitsAndNexoOk &&
    portraitCheck.mapHudNoOverlapOk &&
    portraitCheck.movementCourseE2eOk &&
    portraitCheck.voiceControllerE2eOk &&
    portraitCheck.safetyProtocolE2eOk &&
    portraitCheck.nexoVoiceEngineE2eOk &&
    portraitCheck.auditoriaCampoE2eOk &&
    portraitCheck.bpm34E2eOk &&
    portraitCheck.allViewsSweepOk,
    'Portrait layout or Parte 2 E2E failed 390x844: ' + JSON.stringify(portraitCheck)
  );

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  const landscapeCheck = await evalJs(`(async () => {
    window.dispatchEvent(new Event('resize'));
    await new Promise(r => setTimeout(r, 120));
    window.AzNexoOrchestrator?.renderHeadlessHudCard?.({
      id: 'nx_land_hud',
      query: 'Drone',
      providerLabel: 'NEXO',
      replyText: 'DJI Mavic 3 Enterprise PP-373745025.',
      actions: [{ label: 'Abrir Drones / RPAS', toolId: 'rpas' }]
    });
    const hudEl = document.getElementById('azNexoHudPopup');
    const hudRect = hudEl ? hudEl.getBoundingClientRect() : null;
    const nexoHudFitsLandscape = Boolean(hudRect && hudRect.width > 100 && hudRect.left >= 0 && hudRect.right <= window.innerWidth + 2 && hudRect.top >= 0 && hudRect.bottom <= window.innerHeight + 2);
    window.AzNexoOrchestrator?.closeHeadlessHudCard?.();
    const secPanel = document.getElementById('azSectorAnalysisPanel');
    const secRect = secPanel ? secPanel.getBoundingClientRect() : null;

    // Landscape 844x390: Expanded Map Blue FAB >= 48px + hides #mobileBottomNav + Translucent Tactical Keyboard on input focus
    window.showView('gps');
    if (!document.body.classList.contains('az-map-expanded')) {
      document.getElementById('azExpandMapScreenBtn')?.click();
    }
    await new Promise(r => setTimeout(r, 140));
    const landNavHiddenOk = getComputedStyle(document.getElementById('mobileBottomNav')).display === 'none';
    const landBlueFabRect = document.getElementById('azGeoCenterFab')?.getBoundingClientRect();
    const landscapeBlueFabOk = Boolean(landNavHiddenOk && landBlueFabRect && landBlueFabRect.width >= 48 && landBlueFabRect.height >= 48 && landBlueFabRect.bottom <= window.innerHeight + 2);
    document.getElementById('azExpandMapScreenBtn')?.click();
    await new Promise(r => setTimeout(r, 60));

    window.showView('nexo');
    await new Promise(r => setTimeout(r, 80));
    const nInp = document.getElementById('nexoCentralPromptInput');
    if (nInp) {
      nInp.value = '';
      nInp.focus();
      nInp.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    }
    await new Promise(r => setTimeout(r, 80));
    const tkbEl = document.getElementById('azTacticalLandscapeKb');
    const tkbRect = tkbEl ? tkbEl.getBoundingClientRect() : null;
    window.AzTacticalKeyboard?.insertChar?.('b');
    window.AzTacticalKeyboard?.insertChar?.('h');
    const tkbTypedOk = Boolean(nInp && nInp.value === 'bh' && nInp.getAttribute('inputmode') === 'none');
    const tkbKeys = tkbEl ? Array.from(tkbEl.querySelectorAll('.az-tkb-key')) : [];
    const tkbNoClipOk = Boolean(
      tkbEl && tkbRect && tkbKeys.length >= 30 &&
      tkbRect.bottom <= window.innerHeight + 1 &&
      tkbKeys.every(k => {
        const kr = k.getBoundingClientRect();
        return kr.height >= 24 && kr.top >= tkbRect.top - 1 && kr.bottom <= tkbRect.bottom + 1 && kr.bottom <= window.innerHeight + 1;
      }) &&
      tkbEl.querySelector('[data-tkb-key="BKSP"]') &&
      tkbEl.querySelector('[data-tkb-key="SPACE"]') &&
      tkbEl.querySelector('[data-tkb-key="ENTER"]') &&
      tkbEl.querySelector('[data-tkb-key="MODE_123"]')
    );
    tkbEl?.querySelector('[data-tkb-key="MODE_123"]')?.click();
    await new Promise(r => setTimeout(r, 20));
    tkbEl?.querySelector('[data-tkb-key="1"]')?.click();
    const afterDigit = nInp ? nInp.value : '';
    window.AzTacticalKeyboard?.pressBackspace?.();
    const afterBksp = nInp ? nInp.value : '';
    const tkbModeSwitchOk = afterDigit === 'bh1' && afterBksp === 'bh' && Boolean(tkbEl?.querySelector('[data-tkb-key="ALT"]'));
    const tkbBg = tkbEl ? getComputedStyle(tkbEl).backgroundColor : '';
    const nInpBg = nInp ? getComputedStyle(nInp).backgroundColor : '';
    const liveTkbKeys = tkbEl ? Array.from(tkbEl.querySelectorAll('.az-tkb-key')) : [];
    const liveTkbRect = tkbEl ? tkbEl.getBoundingClientRect() : null;
    const landscapeKbDiag = {
      isOpen: Boolean(tkbEl?.classList.contains('is-open')),
      tkbH: liveTkbRect ? Math.round(liveTkbRect.height) : 0,
      tkbBot: liveTkbRect ? Math.round(liveTkbRect.bottom) : 0,
      winH: window.innerHeight,
      tkbTypedOk,
      tkbNoClipOk,
      tkbModeSwitchOk,
      afterDigit,
      afterBksp,
      minKeyH: liveTkbKeys.length ? Math.round(Math.min(...liveTkbKeys.map(k => k.getBoundingClientRect().height))) : 0,
      maxKeyBot: liveTkbKeys.length ? Math.round(Math.max(...liveTkbKeys.map(k => k.getBoundingClientRect().bottom))) : 0
    };
    const landscapeKbOk = Boolean(
      tkbEl?.classList.contains('is-open') &&
      tkbRect && tkbRect.height > 80 && tkbRect.height <= window.innerHeight * 0.46 &&
      /rgba/.test(tkbBg) &&
      !/rgba\(0,\s*0,\s*0,\s*0\)/.test(nInpBg) &&
      tkbTypedOk && tkbNoClipOk && tkbModeSwitchOk
    );
    window.AzTacticalKeyboard?.close?.(true);
    if (nInp) nInp.value = '';

    window.showView('gps');
    await new Promise(r => setTimeout(r, 60));
    const mvLandTs = Date.now() - 25000;
    window.AzRuntime?.gps?.resetFilter?.();
    window.AzRuntime?.gps?.pushExternalFix?.({ latitude: -19.9248, longitude: -43.9632, accuracy: 5, speed: 8.0, timestamp: mvLandTs });
    window.AzRuntime?.gps?.pushExternalFix?.({ latitude: -19.9242, longitude: -43.9600, accuracy: 5, speed: 8.5, timestamp: mvLandTs + 15000 });
    window.azRefreshMovementReferenceUi?.();
    await new Promise(r => setTimeout(r, 30));
    window.azRefreshMovementReferenceUi?.();
    const landCourseHud = document.getElementById('azMicroTelemetryHud');
    const landCourseLine = document.getElementById('azHudCourseLine');
    const landCourseRect = landCourseHud ? landCourseHud.getBoundingClientRect() : null;
    const landCourseDiag = {
      hasClass: Boolean(landCourseHud?.classList?.contains('has-course')),
      txt: landCourseLine?.textContent || '',
      rect: landCourseRect ? {
        top: Math.round(landCourseRect.top),
        right: Math.round(landCourseRect.right),
        bottom: Math.round(landCourseRect.bottom),
        left: Math.round(landCourseRect.left),
        h: Math.round(landCourseRect.height),
        w: Math.round(landCourseRect.width)
      } : null,
      winW: window.innerWidth,
      winH: window.innerHeight,
      emergActive: window.AzSafety?.isEmergencyActive?.() || false
    };
    const landCourseHudOk = Boolean(
      landCourseHud?.classList?.contains('has-course') &&
      (landCourseLine?.textContent || '').includes('SENTIDO ') &&
      landCourseRect &&
      landCourseRect.right <= window.innerWidth + 2 &&
      landCourseRect.bottom <= window.innerHeight + 2
    );
    window.AzRuntime?.gps?.resetFilter?.();
    window.azRefreshMovementReferenceUi?.({ moving: false, bearingDeg: null, speedKmh: 0, lat: -19.9242, lng: -43.9600 });

    await window.AzFullscreenManager?.enter?.();
    await new Promise(r => setTimeout(r, 80));
    window.showView('regioes');
    await new Promise(r => setTimeout(r, 80));
    const mainC = document.getElementById('mainContainer');
    const mainPadRight = mainC ? parseFloat(getComputedStyle(mainC).paddingRight || '0') : 0;
    const landExitEl = document.getElementById('azGlobalFsExitBtn');
    const landFsExitClearOk = mainPadRight < 40 && (!landExitEl || getComputedStyle(landExitEl).display === 'none');
    await window.AzFullscreenManager?.exit?.();

    return {
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      secPanelOk: !secPanel || secPanel.classList.contains('hidden') || !secRect || secRect.right <= window.innerWidth + 2,
      nexoHudFitsLandscape,
      landscapeBlueFabOk,
      landscapeKbOk,
      landscapeKbDiag,
      landCourseHudOk,
      landCourseDiag,
      landFsExitClearOk
    };
  })()`);
  assert(
    landscapeCheck.overflowX <= 1 &&
    landscapeCheck.secPanelOk &&
    landscapeCheck.nexoHudFitsLandscape &&
    landscapeCheck.landscapeBlueFabOk &&
    landscapeCheck.landscapeKbOk &&
    landscapeCheck.landCourseHudOk &&
    landscapeCheck.landFsExitClearOk,
    'Landscape layout or Onda 2 E2E failed 844x390: ' + JSON.stringify(landscapeCheck)
  );

  // Auditoria de layout da aba NOMAD (Calendario Anual Dobradinha) em Retrato (390x844) e Paisagem (844x390)
  const auditNomadLayoutFn = `(async () => {
    window.showView('nexo');
    await new Promise(r => setTimeout(r, 80));
    const backBtn = document.getElementById('azNomadHeaderBackBtn');
    const backBtnOk = Boolean(backBtn && !backBtn.classList.contains('hidden') && backBtn.getBoundingClientRect().width >= 50);
    window.AzNexoOrchestrator?.openNomadTab?.('calendario');
    await new Promise(r => setTimeout(r, 100));
    const scaleSel = document.getElementById('azNomadCalScale');
    const defaultDobradinhaOk = Boolean(scaleSel && scaleSel.value === 'dobradinha');
    const matchDayBtn = document.querySelector('#azNomadCalendarMount [data-az-cal-date="2026-05-10"]');
    if (matchDayBtn) matchDayBtn.click();
    await new Promise(r => setTimeout(r, 50));
    const inspTxt = (document.getElementById('azNomadCalInspector')?.textContent || '');
    const cassacaoSpellingOk = inspTxt.includes('Risco de Cassação de Folga');
    const rectsOverlap = (a, b) => !(a.right <= b.left + 1 || a.left >= b.right - 1 || a.bottom <= b.top + 1 || a.top >= b.bottom - 1);
    const ctrlEls = ['azNomadCalYear', 'azNomadCalScale', 'azNomadCalAnchor', 'azNomadCalShiftHour']
      .map(id => document.getElementById(id)).filter(Boolean);
    let ctrlOverlaps = 0;
    for (let i = 0; i < ctrlEls.length; i++) {
      const ra = ctrlEls[i].getBoundingClientRect();
      for (let j = i + 1; j < ctrlEls.length; j++) {
        if (rectsOverlap(ra, ctrlEls[j].getBoundingClientRect())) ctrlOverlaps++;
      }
    }
    const monthCards = Array.from(document.querySelectorAll('#azNomadCalendarMount .az-nomad-cal-month-card'));
    let monthOverlaps = 0;
    let dayOverlaps = 0;
    for (let i = 0; i < monthCards.length; i++) {
      const ma = monthCards[i].getBoundingClientRect();
      for (let j = i + 1; j < monthCards.length; j++) {
        if (rectsOverlap(ma, monthCards[j].getBoundingClientRect())) monthOverlaps++;
      }
      const cells = Array.from(monthCards[i].querySelectorAll('.az-nomad-cal-day-cell'));
      for (let ci = 0; ci < cells.length; ci++) {
        const ca = cells[ci].getBoundingClientRect();
        for (let cj = ci + 1; cj < cells.length; cj++) {
          if (rectsOverlap(ca, cells[cj].getBoundingClientRect())) dayOverlaps++;
        }
      }
    }
    const overflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    window.AzNexoOrchestrator?.openNomadTab?.('chat');
    return { backBtnOk, defaultDobradinhaOk, cassacaoSpellingOk, monthCount: monthCards.length, ctrlOverlaps, monthOverlaps, dayOverlaps, overflowX };
  })()`;

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 120));
  const nomadPortraitAudit = await evalJs(auditNomadLayoutFn);
  assert(
    nomadPortraitAudit.backBtnOk &&
    nomadPortraitAudit.defaultDobradinhaOk &&
    nomadPortraitAudit.cassacaoSpellingOk &&
    nomadPortraitAudit.monthCount === 12 &&
    nomadPortraitAudit.ctrlOverlaps === 0 &&
    nomadPortraitAudit.monthOverlaps === 0 &&
    nomadPortraitAudit.dayOverlaps === 0 &&
    nomadPortraitAudit.overflowX === 0,
    'NOMAD Portrait (390x844) layout audit failed: ' + JSON.stringify(nomadPortraitAudit)
  );

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 120));
  const nomadLandscapeAudit = await evalJs(auditNomadLayoutFn);
  assert(
    nomadLandscapeAudit.backBtnOk &&
    nomadLandscapeAudit.defaultDobradinhaOk &&
    nomadLandscapeAudit.cassacaoSpellingOk &&
    nomadLandscapeAudit.monthCount === 12 &&
    nomadLandscapeAudit.ctrlOverlaps === 0 &&
    nomadLandscapeAudit.monthOverlaps === 0 &&
    nomadLandscapeAudit.dayOverlaps === 0 &&
    nomadLandscapeAudit.overflowX === 0,
    'NOMAD Landscape (844x390) layout audit failed: ' + JSON.stringify(nomadLandscapeAudit)
  );

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 150));
  const mapButtonsAuditLandscape = await auditAllMapButtons('landscape_844x390');
  assert(
    mapButtonsAuditLandscape.testedCount >= 16 &&
    mapButtonsAuditLandscape.occluded.length === 0,
    'Landscape Map button audit failed: ' + JSON.stringify(mapButtonsAuditLandscape)
  );

  // Compact landscape 667x360: verify tactical keyboard rows/keys remain unclipped and map stays fullscreen
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 667, height: 360, deviceScaleFactor: 2, mobile: true });
  const compactLandCheck = await evalJs(`(async () => {
    window.dispatchEvent(new Event('resize'));
    await new Promise(r => setTimeout(r, 80));
    window.showView('gps');
    await new Promise(r => setTimeout(r, 120));
    const stRaw = document.getElementById('azGeoStage')?.getBoundingClientRect();
    const stR = stRaw ? {
      width: Math.round(stRaw.width),
      height: Math.round(stRaw.height),
      top: Math.round(stRaw.top),
      bottom: Math.round(stRaw.bottom),
      innerW: window.innerWidth,
      innerH: window.innerHeight,
      bnavH: getComputedStyle(document.documentElement).getPropertyValue('--az-bnav-h').trim(),
      vvH: getComputedStyle(document.documentElement).getPropertyValue('--az-vv-h').trim(),
      bodyCls: document.body.className
    } : null;
    const mapCompactFsOk = Boolean(stR && stR.width >= window.innerWidth - 2 && stR.height >= window.innerHeight * 0.72);
    window.showView('nexo');
    await new Promise(r => setTimeout(r, 60));
    const nInp = document.getElementById('nexoCentralPromptInput');
    if (nInp) { nInp.focus(); nInp.dispatchEvent(new FocusEvent('focusin', { bubbles: true })); }
    await new Promise(r => setTimeout(r, 80));
    const tkb = document.getElementById('azTacticalLandscapeKb');
    const r = tkb ? tkb.getBoundingClientRect() : null;
    const kbRect = r ? { height: Math.round(r.height), bottom: Math.round(r.bottom) } : null;
    const keys = tkb ? Array.from(tkb.querySelectorAll('.az-tkb-key')) : [];
    const compactKbOk = Boolean(
      tkb?.classList.contains('is-open') && r && r.height <= window.innerHeight * 0.46 && r.bottom <= window.innerHeight + 1 &&
      keys.every(k => { const kr = k.getBoundingClientRect(); return kr.height >= 24 && kr.bottom <= r.bottom + 1 && kr.bottom <= window.innerHeight + 1; })
    );
    window.AzTacticalKeyboard?.close?.(true);
    return { mapCompactFsOk, compactKbOk, stR, kbRect };
  })()`);
  assert(
    compactLandCheck.mapCompactFsOk && compactLandCheck.compactKbOk,
    'Compact landscape 667x360 failed: ' + JSON.stringify(compactLandCheck)
  );

  // Auditoria E2E: Scroll NOMAD, Botoes Retornar em todas as views, Padronizacao Visual/Fonte, Mensagem/Foto Grupo + Ticks + Badge Notificacao + Margem Proximidade 15cm/20m
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 412, height: 915, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 120));
  const nexoScrollBackThemeGroupE2eCheck = await evalJs(`(async () => {
    window.dispatchEvent(new Event('resize'));
    // 1. NOMAD Scroll & Header Back Button
    window.showView('nexo');
    await new Promise(r => setTimeout(r, 250));
    const feed = document.getElementById('nexoCentralChatFeed');
    for (let i = 0; i < 20; i++) {
      const d = document.createElement('div');
      d.style.padding = '16px';
      d.textContent = 'MSG_NEXO_SCROLL_' + i;
      feed.appendChild(d);
    }
    await new Promise(r => setTimeout(r, 80));
    const feedCs = getComputedStyle(feed);
    const prevTop = feed.scrollTop;
    feed.scrollTop = 180;
    const midTop = feed.scrollTop;
    feed.scrollTop = 0;
    const resetTop = feed.scrollTop;
    const feedScrollableOk = Boolean(feedCs.maxHeight !== 'none' && feed.scrollHeight > feed.clientHeight && midTop > 40 && resetTop < midTop);

    // 2. Navegacao Unificada (#azUnifiedBackBtn apenas em subpastas) + APH Saude Efetivo + Admin Ajustes + NOMAD Calendario/Config/Voz + Radio "1"
    const unifiedBackSubfoldersOk = {};
    for (const vw of ['rpas', 'alvos', 'estadios', '34bpm', 'rpm1']) {
      window.showView(vw);
      await new Promise(r => setTimeout(r, 120));
      const ub = document.getElementById('azUnifiedBackBtn');
      const rc = ub ? ub.getBoundingClientRect() : null;
      unifiedBackSubfoldersOk[vw] = Boolean(ub && !ub.classList.contains('hidden') && rc && rc.width >= 40 && rc.height >= 32);
    }
    window.showView('home');
    await new Promise(r => setTimeout(r, 80));
    const unifiedBackHiddenOnHome = Boolean(document.getElementById('azUnifiedBackBtn')?.classList.contains('hidden'));
    window.showView('rpas');
    await new Promise(r => setTimeout(r, 120));
    const backFloatR = document.getElementById('azUnifiedBackBtn')?.getBoundingClientRect();
    const orbFloatR = document.getElementById('azNexoOrbBtn')?.getBoundingClientRect();
    const backNoOrbCollision = Boolean(
      backFloatR && backFloatR.width > 0 &&
      (!orbFloatR || orbFloatR.width === 0 || backFloatR.right < orbFloatR.left || backFloatR.left > orbFloatR.right || backFloatR.bottom < orbFloatR.top || backFloatR.top > orbFloatR.bottom)
    );
    window.showView('nexo');
    await new Promise(r => setTimeout(r, 80));
    const nomStopVoiceBtnOk = Boolean(document.getElementById('azNexoStopVoiceBtn'));
    document.getElementById('azNexoStopVoiceBtn')?.click();
    window.AzNexoOrchestrator?.openNomadTab?.('calendario');
    await new Promise(r => setTimeout(r, 60));
    const nomadCalRenderedE2eOk = Boolean((document.getElementById('azNomadCalendarMount')?.querySelectorAll('[data-az-cal-date]') || []).length >= 360);
    window.AzNexoOrchestrator?.openNomadTab?.('chat');

    window.showView('rpas');
    await new Promise(r => setTimeout(r, 60));
    const navBackFnType = typeof window.azimuteNavigateBack;
    const backNavAction = window.azimuteNavigateBack?.();
    await new Promise(r => setTimeout(r, 100));
    const backNavReturned = Boolean(nomadCalRenderedE2eOk && window.azimuteCurrentViewId && window.azimuteCurrentViewId !== 'rpas');

    window.azOpenRadioConvModal?.();
    await new Promise(r => setTimeout(r, 40));
    const radioInitOneOk = document.getElementById('azRadioMotoQuickInput')?.value === '1';
    document.getElementById('azCloseRadioConvBtn')?.click();

    window.showView('configuracoes');
    await new Promise(r => setTimeout(r, 120));
    window.AzAuth?.syncUi?.();
    const pendingListOk = Boolean(!document.getElementById('azAdminManagementSection')?.classList.contains('hidden') && (document.getElementById('azAdminPanelList')?.textContent || '').includes('8877665'));
    document.querySelector('#azAdminPanelList [data-admin-act="auth"][data-pol="8877665"]')?.click();
    document.querySelector('#azAdminManagementSection [data-admin-filter="AUTORIZADO"]')?.click();
    const adminPanelOk = Boolean(pendingListOk && (document.getElementById('azAdminPanelList')?.textContent || '').includes('8877665'));
    window.showView('saude');
    await new Promise(r => setTimeout(r, 120));
    window.AzAuth?.renderAphEfetivoHealthCards?.();
    const aphHealthCardsOk = Boolean((document.getElementById('aphEfetivoHealthCardList')?.textContent || '').includes('Cb E2E') && (document.getElementById('aphEfetivoHealthCardList')?.textContent || '').includes('AB+'));
    // Limpa registro sintetico de teste apos validar Cartao de Saude
    window.AzAuth?.adminDeleteUser?.('8877665');
    window.AzAuth?.renderAphEfetivoHealthCards?.();
    const aphHealthCleanedOk = !(document.getElementById('aphEfetivoHealthCardList')?.textContent || '').includes('Cb E2E');
    window.AzAudioRouteGuard?.setMockState?.({ hasHeadphones: false, kind: 'speaker', label: 'Speaker' });
    const badgeMutedTxt = document.getElementById('azHeadphoneRouteBadge')?.textContent?.trim();
    window.AzAudioRouteGuard?.setMockState?.({ hasHeadphones: true, kind: 'bluetooth', label: 'Buds' });
    const badgeActiveTxt = document.getElementById('azHeadphoneRouteBadge')?.textContent?.trim();
    window.AzAudioRouteGuard?.setMockState?.(null);
    const hpGuardBadgeOk = badgeMutedTxt === 'SEM FONE (MUDO)' && badgeActiveTxt === 'FONE ATIVO';
    const backBtnIds = unifiedBackSubfoldersOk;
    if (!unifiedBackHiddenOnHome || !nomStopVoiceBtnOk || !radioInitOneOk || !aphHealthCardsOk || !aphHealthCleanedOk || !adminPanelOk || !hpGuardBadgeOk) {
      throw new Error('Etapa 7 E2E checks failed: ' + JSON.stringify({ unifiedBackHiddenOnHome, nomStopVoiceBtnOk, radioInitOneOk, aphHealthCardsOk, aphHealthCleanedOk, adminPanelOk, hpGuardBadgeOk, badgeMutedTxt, badgeActiveTxt }));
    }

    // 3. Padronizacao de Fontes & Inputs Solidos
    window.showView('home');
    await new Promise(r => setTimeout(r, 120));
    const gs = document.getElementById('globalSearch');
    const gsCs = gs ? getComputedStyle(gs) : null;
    const bodyFont = getComputedStyle(document.body).fontFamily || '';
    const tokenCard = getComputedStyle(document.documentElement).getPropertyValue('--az-surface-card').trim().toUpperCase();
    const themeStdOk = Boolean(
      /JetBrains Mono/i.test(bodyFont) &&
      tokenCard === '#161616' &&
      gsCs && gsCs.backgroundColor === 'rgb(22, 22, 22)' && gsCs.opacity === '1'
    );

    // 4. Grupo: Mensagem + Chunked Foto + SVG Ticks + Notificacao Badge + Proximidade 15cm/20m
    const resJoin = window.AzTac?.verifyAndJoinRoom?.({ qra: 'ALFA1', room: 'SALA99', password: '123', connect: false });
    window.AzTac.tac.ws = { readyState: 1, send: function () {} };
    window.AzTac.tac.roomJoined = true;
    const mySentOk = window.AzGroupComms?.sendText?.('QTH confirmado no cerco', false);
    await new Promise(r => setTimeout(r, 120));
    const histMine = window.AzGroupComms?.getHistory?.() || [];
    const lastMine = histMine[histMine.length - 1];
    const sentTickHtml = document.querySelector('[data-wa-ticks-for="' + lastMine.msgId + '"]')?.innerHTML || '';
    await window.AzTac.handleIncomingPacket({ kind: 'msg_ack', uid: 'mate_2', targetUid: window.AzTac.tac.myId, msgId: lastMine.msgId });
    const ackTickHtml = document.querySelector('[data-wa-ticks-for="' + lastMine.msgId + '"]')?.innerHTML || '';
    await window.AzTac.handleIncomingPacket({ kind: 'msg_read', uid: 'mate_2', targetUid: window.AzTac.tac.myId, msgIds: [lastMine.msgId] });
    const readTickHtml = document.querySelector('[data-wa-ticks-for="' + lastMine.msgId + '"]')?.innerHTML || '';

    // Fecha modal (se aberto), recebe msg + photo_chunk e valida badges de notificacao
    const waModal = document.getElementById('azWhatsappGroupModal');
    if (waModal) waModal.style.display = 'none';
    await window.AzTac.handleIncomingPacket({ kind: 'msg', msgId: 'peer_txt_1', uid: 'mate_2', qra: 'BRAVO2', colorId: 'ciano', text: 'Visual positivo no portao', ts: Date.now() });
    const sampleImg = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEB';
    const half = Math.ceil(sampleImg.length / 2);
    await window.AzTac.handleIncomingPacket({ kind: 'photo_chunk', msgId: 'peer_pic_1', idx: 0, total: 2, data: sampleImg.slice(0, half), uid: 'mate_2', qra: 'BRAVO2', colorId: 'ciano', text: 'Placa veiculo', ts: Date.now() });
    await window.AzTac.handleIncomingPacket({ kind: 'photo_chunk', msgId: 'peer_pic_1', idx: 1, total: 2, data: sampleImg.slice(half), uid: 'mate_2', qra: 'BRAVO2', colorId: 'ciano', text: '', ts: Date.now() });

    const unreadBeforeOpen = window.AzGroupComms?.getUnreadCount?.();
    const topBadgeTxt = document.getElementById('azTopNotifBadge')?.textContent;
    const pillVisible = document.getElementById('azFloatingNotifPill')?.classList.contains('is-visible');
    document.getElementById('azTopNotifBtn')?.click();
    await new Promise(r => setTimeout(r, 80));
    const unreadAfterOpen = window.AzGroupComms?.getUnreadCount?.();
    const modalOpenedOnNotifTap = waModal && waModal.style.display === 'flex';
    const chatBoxText = document.getElementById('azWaChatMessages')?.textContent || '';
    const chatHasPeerMsgAndPhoto = chatBoxText.includes('Visual positivo no portao') && Boolean(document.querySelector('#azWaChatMessages [data-wa-chat-photo]'));
    document.getElementById('azCloseWaGroupBtn')?.click();

    // 5. Distancia 15cm / 20m com margem GPS/Wi-Fi
    window.AzTac.tac.myPos = { lat: -19.9191, lng: -43.9386, accuracy: 8 };
    const proxNear = window.AzTac.formatMateProximity?.({ lat: -19.91928, lng: -43.9386, accuracyM: 25 });

    // 6. Auditoria Cartao Aliado: tempo em min/h, offline/modo aviao vs sinal fraco, telefone clicavel, botoes sem sobreposicao e auto-enlace 60s
    await window.AzOperatorAccount?.saveProfile?.({ phone: '+55 31 99123-4567' });
    await window.azimuteLoadViewModule?.('configuracoes');
    window.AzOperatorAccount?.syncAccountUiAll?.();
    const cfgPhoneSyncedOk = document.getElementById('azCfgMedPhoneInput')?.value === '+55 31 99123-4567';

    const dur2641 = window.AzTac.formatElapsedDurationPt?.(2641) || '';
    const dur3660 = window.AzTac.formatElapsedDurationPt?.(3660) || '';
    const sigWeak = window.AzTac.getSignalVisuals?.({ ts: Date.now() - 60000 });
    const sigOfflineRemote = window.AzTac.getSignalVisuals?.({ ts: Date.now() - 2641000 });
    let sigLocalAirplane = null;
    const origOnLineDesc = Object.getOwnPropertyDescriptor(Navigator.prototype, 'onLine');
    try {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
      sigLocalAirplane = window.AzTac.getSignalVisuals?.({ ts: Date.now() - 3000 });
    } finally {
      try {
        delete navigator.onLine;
        if (origOnLineDesc) Object.defineProperty(Navigator.prototype, 'onLine', origOnLineDesc);
      } catch (_) {}
    }

    const mateOff = {
      uid: 'u_off_phone_e2e',
      qra: 'CELULAR-OFF',
      colorId: 'ciano',
      lat: -19.91853,
      lng: -43.96668,
      heading: 0,
      status: 'EM PATRULHA',
      unitBpmCia: '18o BPM',
      phone: '+55 31 98765-4321',
      batteryPct: 37,
      ts: Date.now() - 2641000,
      staticSince: Date.now() - 2657000,
      emergency: false,
      markers: []
    };
    window.AzTac.tac.teammates['u_off_phone_e2e'] = mateOff;
    window.AzTac.openMateInspector?.(mateOff);
    await new Promise(r => setTimeout(r, 40));
    const inspOffEl = document.getElementById('azMateInspectModal');
    const inspOffBody = document.getElementById('azMateInspectBody');
    const inspOffText = inspOffBody?.textContent || '';
    const inspTelLink = Boolean(inspOffBody?.querySelector('a[href="tel:+5531987654321"]'));
    const inspActionBtns = [
      'azMateInspectBloodhoundBtn',
      'azMateFollowDroneBtn',
      'azMateInspectPegadasBtn',
      'azMateInspectRouteBtn',
      'azMateRemoveAudioBtn'
    ].map(id => {
      const b = document.getElementById(id);
      const r = b?.getBoundingClientRect?.();
      return r ? { id, l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width, h: r.height } : null;
    });
    let inspBtnsNoOverlap = inspActionBtns.every(b => b && b.w >= 44 && b.h >= 44);
    for (let i = 0; i < inspActionBtns.length && inspBtnsNoOverlap; i++) {
      for (let j = i + 1; j < inspActionBtns.length; j++) {
        const A = inspActionBtns[i], B = inspActionBtns[j];
        const sep = A.r <= B.l + 1 || B.r <= A.l + 1 || A.b <= B.t + 1 || B.b <= A.t + 1;
        if (!sep) inspBtnsNoOverlap = false;
      }
    }

    // Auto-enlace apos 60s estatico: dispara enlace_ping e confirma via enlace_ack
    const prevWs = window.AzTac.tac.ws;
    window.AzTac.tac.roomCode = 'ROOM_ENLACE_E2E';
    window.AzTac.tac.ws = { readyState: 1, send: () => {} };
    const mateStatic60 = {
      uid: 'u_static_60_e2e',
      qra: 'CB ESTATICO',
      colorId: 'verde',
      lat: -19.9190,
      lng: -43.9385,
      heading: 0,
      status: 'EM PATRULHA',
      ts: Date.now() - 4000,
      staticSince: Date.now() - 65000,
      markers: []
    };
    window.AzTac.tac.teammates['u_static_60_e2e'] = mateStatic60;
    const sweepUids = window.AzTac.runAutoStaticEnlaceSweep?.() || [];
    const pendingEntries = Object.entries(window.AzTac.tac._autoEnlacePending || {});
    const autoPingForMate = pendingEntries.find(([, v]) => v && v.uid === 'u_static_60_e2e');
    let autoEnlaceAckOk = false;
    if (autoPingForMate) {
      await window.AzTac.handleIncomingPacket({ kind: 'enlace_ack', pingId: autoPingForMate[0], uid: 'u_static_60_e2e', qra: 'CB ESTATICO' });
      autoEnlaceAckOk = Boolean(
        String(mateStatic60.autoEnlaceStatusText || '').includes('ENLACE CONFIRMADO') &&
        mateStatic60.enlaceFailed === false
      );
    }
    window.AzTac.tac.ws = prevWs;
    window.AzTac.tac.roomCode = '';
    if (inspOffEl) inspOffEl.classList.remove('is-open');
    delete window.AzTac.tac.teammates['u_off_phone_e2e'];
    delete window.AzTac.tac.teammates['u_static_60_e2e'];

    return {
      feedScrollableOk,
      backBtnIds,
      backNoOrbCollision,
      navBackFnType,
      backNavAction,
      backNavReturned,
      themeStdOk,
      joinedOk: Boolean(resJoin && resJoin.ok),
      mySentOk: Boolean(mySentOk),
      tickStagesOk: sentTickHtml.includes('Enviado') && ackTickHtml.includes('Entregue') && readTickHtml.includes('#4ADE80') && readTickHtml.includes('Visualizado'),
      unreadBeforeOpen,
      topBadgeTxt,
      pillVisible,
      unreadAfterOpen,
      modalOpenedOnNotifTap,
      chatHasPeerMsgAndPhoto,
      proxNear,
      cfgPhoneSyncedOk,
      dur2641,
      dur3660,
      sigWeakLabel: sigWeak?.label || '',
      sigOfflineLabel: sigOfflineRemote?.label || '',
      sigLocalAirplaneLabel: sigLocalAirplane?.label || '',
      inspOffText,
      inspTelLink,
      inspBtnsNoOverlap,
      sweepUids,
      autoEnlaceAckOk
    };
  })()`);
  assert(nexoScrollBackThemeGroupE2eCheck.feedScrollableOk, 'NOMAD scroll failed: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck));
  assert(Object.values(nexoScrollBackThemeGroupE2eCheck.backBtnIds).every(Boolean), 'Missing Retornar header button in view: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck.backBtnIds));
  assert(nexoScrollBackThemeGroupE2eCheck.backNoOrbCollision && nexoScrollBackThemeGroupE2eCheck.navBackFnType === 'function' && nexoScrollBackThemeGroupE2eCheck.backNavReturned, 'Back navigation check failed: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck));
  assert(nexoScrollBackThemeGroupE2eCheck.themeStdOk, 'Theme/font standardization check failed: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck));
  assert(
    nexoScrollBackThemeGroupE2eCheck.joinedOk &&
    nexoScrollBackThemeGroupE2eCheck.mySentOk &&
    nexoScrollBackThemeGroupE2eCheck.tickStagesOk &&
    nexoScrollBackThemeGroupE2eCheck.unreadBeforeOpen === 2 &&
    nexoScrollBackThemeGroupE2eCheck.topBadgeTxt === '2' &&
    nexoScrollBackThemeGroupE2eCheck.pillVisible === true &&
    nexoScrollBackThemeGroupE2eCheck.unreadAfterOpen === 0 &&
    nexoScrollBackThemeGroupE2eCheck.modalOpenedOnNotifTap === true &&
    nexoScrollBackThemeGroupE2eCheck.chatHasPeerMsgAndPhoto === true,
    'Group delivery/ticks/notification E2E failed: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck)
  );
  assert(
    nexoScrollBackThemeGroupE2eCheck.proxNear &&
    nexoScrollBackThemeGroupE2eCheck.proxNear.samePlaceLikely === true &&
    nexoScrollBackThemeGroupE2eCheck.proxNear.compactDist.includes('±33m'),
    'Co-location proximity uncertainty margin failed: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck.proxNear)
  );
  assert(
    nexoScrollBackThemeGroupE2eCheck.cfgPhoneSyncedOk &&
    nexoScrollBackThemeGroupE2eCheck.dur2641 === '44 min 1s' &&
    nexoScrollBackThemeGroupE2eCheck.dur3660 === '1h 1min' &&
    nexoScrollBackThemeGroupE2eCheck.sigWeakLabel.includes('FRACO') &&
    nexoScrollBackThemeGroupE2eCheck.sigOfflineLabel.includes('SEM SINAL') &&
    nexoScrollBackThemeGroupE2eCheck.sigLocalAirplaneLabel.includes('MODO AVIÃO') &&
    nexoScrollBackThemeGroupE2eCheck.inspOffText.includes('44 min 1s') &&
    nexoScrollBackThemeGroupE2eCheck.inspOffText.includes('44 min 17s') &&
    nexoScrollBackThemeGroupE2eCheck.inspOffText.includes('SEM SINAL') &&
    !nexoScrollBackThemeGroupE2eCheck.inspOffText.includes('2641s') &&
    !nexoScrollBackThemeGroupE2eCheck.inspOffText.includes('2657s') &&
    nexoScrollBackThemeGroupE2eCheck.inspTelLink === true &&
    nexoScrollBackThemeGroupE2eCheck.inspBtnsNoOverlap === true &&
    nexoScrollBackThemeGroupE2eCheck.sweepUids.includes('u_static_60_e2e') &&
    nexoScrollBackThemeGroupE2eCheck.autoEnlaceAckOk === true,
    'Mate inspector min/h, offline vs airplane differentiation, tel link, non-overlapping buttons, and 60s auto-enlace check failed: ' + JSON.stringify(nexoScrollBackThemeGroupE2eCheck)
  );

  // ==================== E2E SUBSALAS, FORMAS, TRAVA DE COR, SYNC LATE-JOIN, CONTRASTE E EFETIVO ====================
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 120));
  const portrait390Audit = await auditAllMapButtons('portrait_390x844');
  assert.strictEqual(portrait390Audit.occluded.length, 0, '390x844 portrait map buttons occluded: ' + JSON.stringify(portrait390Audit));

  const teamFeaturesE2e = await evalJs(`(async () => {
    window.showView('gps');
    await new Promise(r => setTimeout(r, 150));
    const tac = window.AzTac.tac;
    const joinRes = window.AzTac.verifyAndJoinRoom({ qra: 'ALFA-01', room: 'TURNO22', password: '123', connect: false });
    tac.roomJoined = true;
    const prevColor = tac.myColorId;

    // 1. Trava de cor pos-entrada no modal de Comunicacao & Dock
    window.AzTac.openTeamCommsModal();
    await new Promise(r => setTimeout(r, 60));
    const commsWrap = document.getElementById('azCommsColorSwatches');
    const lockedAttr = commsWrap?.getAttribute('data-color-locked');
    const hasLockBadge = Boolean(commsWrap?.querySelector('.az-color-lock-badge'));
    const otherSwatch = commsWrap?.querySelector('[data-op-color]:not([data-op-color="' + prevColor + '"])');
    const hadOtherSwatch = Boolean(otherSwatch);
    if (otherSwatch) otherSwatch.click();
    const colorUnchangedWhileInRoom = tac.myColorId === prevColor;

    // 2. Subsala CRUD + Forma Geometrica Quadrado + Escopo de Chat/PTT
    const subNew = window.AzTeamPanel.addOrRenameSubroom(null, 'ROCAM E2E', true);
    window.AzTeamPanel.setMyShape('quadrado');
    const selfSvgRect = Boolean(document.querySelector('.az-smooth-svg rect'));
    window.AzTeamPanel.setCommsScope('subroom');

    // Simular aliado em outra subsala (bravo) e outro na mesma (subNew)
    window.AzTac.handleIncomingPacket({
      kind: 'pos', uid: 'u_bravo_e2e', qra: 'BRAVO-01', colorId: 'verde',
      shape: 'circulo', subroomId: 'bravo', subroomName: 'BRAVO',
      lat: -19.9205, lng: -43.9385, batteryPct: 82, qth: 'Av. Afonso Pena, 900'
    });
    const chatCountBeforeOtherSub = document.querySelectorAll('#azWaChatMessages [data-wa-msg-id]').length;
    window.AzTac.onIncomingPacket && window.dispatchEvent(new Event('resize'));
    // Enviar msg via barramento de entrada simulada em bravo vs emergencia
    window.AzTac.handleIncomingPacket({
      kind: 'pos', uid: 'u_emerg_e2e', qra: 'ALFA-SOS', colorId: 'ciano',
      shape: 'triangulo', subroomId: 'alfa', subroomName: 'ALFA',
      lat: -19.9195, lng: -43.9375, batteryPct: 45, emergency: true, qth: 'Rua da Bahia, 1200'
    });
    const emergMate = tac.teammates['u_emerg_e2e'];
    const emergIsRedEverywhere = Boolean(
      emergMate && emergMate.colorId === 'vermelho' &&
      emergMate.markers.some(mk => mk.el.classList.contains('is-emergency-alert'))
    );
    const otherSubAllowedNormal = window.AzTac.isIncomingCommsAllowed('bravo', 'subroom', false);
    const otherSubAllowedEmerg = window.AzTac.isIncomingCommsAllowed('bravo', 'subroom', true);
    document.getElementById('azCloseTeamCommsBtn')?.click();

    // 3. Sem K9 automatico ao entrar na sala + 4+ operadores na mesma sala + K9 explicito sob demanda
    const k9AutoOffOnEntry = Boolean(
      tac.bloodhoundList.length === 0 &&
      !document.getElementById('azK9HudBtn')?.classList.contains('has-targets') &&
      !document.getElementById('azK9Popover')?.classList.contains('is-open')
    );
    window.AzTac.handleIncomingPacket({
      kind: 'pos', uid: 'u_op3_e2e', qra: 'BRAVO-03', colorId: 'laranja',
      shape: 'triangulo', subroomId: 'bravo', subroomName: 'BRAVO',
      lat: -19.9212, lng: -43.9392, batteryPct: 79, qth: 'Rua da Bahia, 1400'
    });
    window.AzTac.handleIncomingPacket({
      kind: 'pos', uid: 'u_op4_e2e', qra: 'CHARLIE-04', colorId: 'ouro',
      shape: 'quadrado', subroomId: 'alfa', subroomName: 'ALFA',
      lat: -19.9218, lng: -43.9396, batteryPct: 84, qth: 'Av. Brasil, 500'
    });
    const fiveOpsOnlineOk = window.AzTac.getRoomOnlineCount() >= 5 && Boolean(tac.teammates['u_op4_e2e']);
    const bravoPin = tac.teammates['u_bravo_e2e']?.markers?.[0]?.el;
    const bravoHasCircSvg = Boolean(bravoPin?.querySelector('.az-mate-arrow-svg circle'));
    const k9ChipBtn = bravoPin?.querySelector('.az-pin-k9-chip');
    const k9HiddenByDefaultOk = Boolean(
      k9ChipBtn &&
      getComputedStyle(k9ChipBtn).opacity === '0' &&
      getComputedStyle(k9ChipBtn).pointerEvents === 'none'
    );
    document.getElementById('azMateInspectModal')?.classList.remove('is-open');
    k9ChipBtn?.click();
    const directK9Activated = Boolean(
      window.AzTac.isUidTrackedByBloodhound('u_bravo_e2e') &&
      k9ChipBtn?.classList.contains('is-active') &&
      getComputedStyle(k9ChipBtn).opacity === '1' &&
      !document.getElementById('azMateInspectModal')?.classList.contains('is-open')
    );

    // 4. Late-Join state_sync_res + IndexedDB recovery
    await window.AzTeamPanel.handleStateSyncRes({
      kind: 'state_sync_res',
      payload: {
        pins: [{ id: 'pin_lj_e2e', type: 'custom', label: 'P1 LATEJOIN', colorHex: '#F59E0B', lat: -19.921, lng: -43.939, updatedAt: Date.now() }],
        terrainTraces: [{ id: 'trc_lj_e2e', kind: 'beco', label: 'BECO LATEJOIN', coords: [[-43.939, -19.921], [-43.9398, -19.9216]], color: '#38BDF8', width: 7, updatedAt: Date.now() }]
      }
    });
    const lateJoinRecoveredOk = Boolean(
      tac.pins.some(p => p.id === 'pin_lj_e2e') &&
      tac.terrainTraces.some(t => t.id === 'trc_lj_e2e')
    );
    await window.AzTeamPanel.saveRoomStateIdbNow();
    tac.pins = tac.pins.filter(p => p.id !== 'pin_lj_e2e');
    const idbRes = await window.AzTeamPanel.restoreRoomStateFromIdb(tac.roomCode);
    const idbRecoveredPin = tac.pins.some(p => p.id === 'pin_lj_e2e');

    // 5. Tracado de Beco + Barra ativa (#azPenActiveChipBar + Cor + Espessura + FINALIZAR) + Halo escuro
    document.querySelector('[data-grid-act="trace_beco"]')?.click();
    await new Promise(r => setTimeout(r, 80));
    const traceBarOpen = document.getElementById('azPenActiveChipBar')?.classList.contains('is-open');
    const traceCloseTxt = document.getElementById('azPenBarCloseBtn')?.textContent?.trim();
    const amberSwatch = document.querySelector('#azDrawColorSwatches [data-draw-col="#F59E0B"]');
    amberSwatch?.click();
    const pickedDrawColOk = tac.activeDrawColor === '#F59E0B';
    const gm = window.azGeoMap;
    const becoHaloExists = Boolean(gm && gm.getLayer && gm.getLayer('az-trc-beco-halo') && gm.getLayer('az-trc-beco-dash'));
    document.getElementById('azPenBarCloseBtn')?.click();
    await new Promise(r => setTimeout(r, 60));
    const barClosedAfterFinalizar = !document.getElementById('azPenActiveChipBar')?.classList.contains('is-open');
    const mapPanUnlockedAfterFinalizar = Boolean(gm && gm.dragPan && gm.dragPan.isEnabled && gm.dragPan.isEnabled());

    // 6. Painel EFETIVO / RESUMO agrupado por subsala, sem blur, responsivo
    document.getElementById('azTeamSummaryOpenBtn')?.click();
    await new Promise(r => setTimeout(r, 80));
    const sumModal = document.getElementById('azTeamSummaryModal');
    const sumOpen = Boolean(sumModal?.classList.contains('is-open'));
    const sumCs = sumModal ? getComputedStyle(sumModal) : null;
    const sumNoBlur = Boolean(sumCs && (sumCs.backdropFilter === 'none' || !sumCs.backdropFilter));
    const sumRows = Array.from(document.querySelectorAll('#azTeamSummaryBody .az-summary-row'));
    const firstRowEmerg = Boolean(sumRows[0]?.classList.contains('is-emergency'));
    const overflowPortrait390 = document.documentElement.scrollWidth - window.innerWidth;
    sumRows[0]?.click();
    await new Promise(r => setTimeout(r, 60));
    const sumClosedOnTap = !sumModal?.classList.contains('is-open');

    return {
      joinedOk: Boolean(joinRes && joinRes.ok),
      lockedAttr, hasLockBadge, hadOtherSwatch, colorUnchangedWhileInRoom,
      subNewOk: Boolean(subNew && subNew.name === 'ROCAM E2E'),
      selfSvgRect,
      emergIsRedEverywhere,
      scopeIsolated: !otherSubAllowedNormal && otherSubAllowedEmerg,
      bravoHasCircSvg, k9AutoOffOnEntry, k9HiddenByDefaultOk, fiveOpsOnlineOk, directK9Activated,
      lateJoinRecoveredOk, idbRestoredOk: Boolean(idbRes.restored && idbRecoveredPin),
      traceBarOpen, traceCloseTxt, pickedDrawColOk, becoHaloExists,
      barClosedAfterFinalizar, mapPanUnlockedAfterFinalizar,
      sumOpen, sumNoBlur, firstRowEmerg, sumRowCount: sumRows.length,
      overflowPortrait390, sumClosedOnTap
    };
  })()`);
  assert(
    teamFeaturesE2e.joinedOk &&
    teamFeaturesE2e.lockedAttr === '1' &&
    teamFeaturesE2e.hasLockBadge &&
    teamFeaturesE2e.hadOtherSwatch &&
    teamFeaturesE2e.colorUnchangedWhileInRoom &&
    teamFeaturesE2e.subNewOk &&
    teamFeaturesE2e.selfSvgRect &&
    teamFeaturesE2e.emergIsRedEverywhere &&
    teamFeaturesE2e.scopeIsolated &&
    teamFeaturesE2e.bravoHasCircSvg &&
    teamFeaturesE2e.k9AutoOffOnEntry &&
    teamFeaturesE2e.k9HiddenByDefaultOk &&
    teamFeaturesE2e.fiveOpsOnlineOk &&
    teamFeaturesE2e.directK9Activated &&
    teamFeaturesE2e.lateJoinRecoveredOk &&
    teamFeaturesE2e.idbRestoredOk &&
    teamFeaturesE2e.traceBarOpen &&
    teamFeaturesE2e.traceCloseTxt === 'FINALIZAR' &&
    teamFeaturesE2e.pickedDrawColOk &&
    teamFeaturesE2e.becoHaloExists &&
    teamFeaturesE2e.barClosedAfterFinalizar &&
    teamFeaturesE2e.mapPanUnlockedAfterFinalizar &&
    teamFeaturesE2e.sumOpen &&
    teamFeaturesE2e.sumNoBlur &&
    teamFeaturesE2e.firstRowEmerg &&
    teamFeaturesE2e.sumRowCount >= 3 &&
    teamFeaturesE2e.overflowPortrait390 <= 1 &&
    teamFeaturesE2e.sumClosedOnTap,
    'Subsalas / Formas / Trava / Sync / Contraste / Efetivo E2E failed: ' + JSON.stringify(teamFeaturesE2e)
  );

  // Landscape 844x390 EFETIVO check
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 120));
  const summaryLandscapeOk = await evalJs(`(() => {
    document.getElementById('azTeamSummaryOpenBtn')?.click();
    const sumModal = document.getElementById('azTeamSummaryModal');
    const r = sumModal?.getBoundingClientRect();
    const ok = Boolean(sumModal?.classList.contains('is-open') && r && r.height > 150 && r.bottom <= window.innerHeight + 1 && (document.documentElement.scrollWidth - window.innerWidth) <= 1);
    document.getElementById('azCloseTeamSummaryBtn')?.click();
    return ok;
  })()`);
  assert.strictEqual(summaryLandscapeOk, true, 'Landscape 844x390 EFETIVO summary layout check failed');

  assert.strictEqual(http404s.length, 0, 'Unexpected HTTP 404 requests detected: ' + JSON.stringify(http404s));

  // Verify Drone Simulator: USB/BT Gamepad Mode 2, L1/R1 gimbal Tilt + Pan + Frame, 3D render pixels, all 4 objectives, fallback touch controls, portrait & landscape clean translucent HUD
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${httpPort}/sim/simulador.html` });
  let simReady = false;
  for (let i = 0; i < 30; i++) {
    if (await evalJs(`typeof window.AzSimulator?.persistCompletion === 'function'`)) { simReady = true; break; }
    await new Promise(r => setTimeout(r, 150));
  }
  assert.strictEqual(simReady, true, 'Isolated simulator failed to initialize');
  await new Promise(r => setTimeout(r, 150));

  const simUsbCheck = await evalJs(`(() => {
    // 1. Verifica que canvas 3D esta desenhando cenario e nao tela vazia/preta
    const c = document.getElementById('simCanvas');
    const ctx = c.getContext('2d');
    const pix = ctx.getImageData(Math.floor(c.width * 0.25), Math.floor(c.height * 0.45), Math.floor(c.width * 0.5), 40).data;
    let nonBlackPixels = 0;
    for (let i = 0; i < pix.length; i += 4) {
      if (pix[i] > 18 || pix[i + 1] > 18 || pix[i + 2] > 18) nonBlackPixels++;
    }

    // 2. Simula fallback sem controle fisico + sticks de toque presentes sem sobreposicao
    const stickL = document.getElementById('simStickLeft')?.getBoundingClientRect();
    const stickR = document.getElementById('simStickRight')?.getBoundingClientRect();
    const gimbalCluster = document.getElementById('simGimbalCluster')?.getBoundingClientRect();
    const hudNoCollidePortrait = Boolean(
      stickL && stickR && gimbalCluster &&
      stickL.right <= gimbalCluster.left + 2 &&
      gimbalCluster.right <= stickR.left + 2 &&
      stickR.right <= window.innerWidth + 1
    );

    // 3. Testa Modo 2 + L1/R1 Tilt (0..-90) + L1/R1 Pan (-60..+60) + Enquadramento via Gamepad API simulada (USB/BT)
    const startAlt = window.AzSimulator.state.alt;
    const startZ = window.AzSimulator.state.z;
    window.AzSimulator.stepInput(0.5, { connected: true, yaw: 0, throttle: 1, roll: 0, pitch: 1, gimbal: 0, pan: 0 });
    const deltaAlt = window.AzSimulator.state.alt - startAlt;
    const deltaZ = window.AzSimulator.state.z - startZ;

    window.AzSimulator.stepInput(2.5, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 0, gimbal: -1, pan: 0 });
    const nadirPitch = window.AzSimulator.state.gimbalPitchDeg;
    window.AzSimulator.stepInput(3.0, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 0, gimbal: 1, pan: 0 });
    const horizonPitch = window.AzSimulator.state.gimbalPitchDeg;

    // Simula Gamepad fisico BT/USB em navigator.getGamepads() usando botoes L1(4) / R1(5)
    let gpPanBtn5 = 0;
    const origGetGamepads = navigator.getGamepads;
    try {
      navigator.getGamepads = () => [{
        connected: true,
        id: 'Bluetooth Controller X (STANDARD GAMEPAD)',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, (_, idx) => ({ pressed: idx === 5, value: idx === 5 ? 1 : 0 }))
      }];
      window.AzSimulator.toggleGimbalMode(); // Muda L1/R1 para PAN
      window.AzSimulator.stepInput(0.5);
      gpPanBtn5 = window.AzSimulator.state.gimbalPanDeg;
      window.AzSimulator.toggleGimbalMode(); // Volta L1/R1 para TILT
    } finally {
      navigator.getGamepads = origGetGamepads;
    }

    // 4. Objetivo 1: PASSAR DENTRO DE ALGO (4 vaos em pass_through)
    window.AzSimulator.setMission('pass_through');
    for (let gi = 0; gi < 4; gi++) {
      const g = window.AzSimulator.state.gates[gi];
      window.AzSimulator.state.x = g.x;
      window.AzSimulator.state.alt = g.y;
      window.AzSimulator.state.z = g.z - 8;
      window.AzSimulator.state.headingDeg = g.yawDeg;
      window.AzSimulator.stepInput(0.5, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 1, gimbal: 0, pan: 0 });
    }
    const passDone = window.AzSimulator.state.completed && window.AzSimulator.state.mission === 'pass_through' && document.getElementById('simResultOverlay')?.classList.contains('is-open');

    // 5. Objetivo 2: MIRAR EM ALVO ESTATICO (3 alvos fixos + ENQ + L1/R1)
    window.AzSimulator.setMission('static_target');
    for (let si = 0; si < 3; si++) {
      window.AzSimulator.frameTarget();
      for (let f = 0; f < 10; f++) {
        window.AzSimulator.stepInput(0.15, { connected: false, yaw: 0, throttle: 0, roll: 0, pitch: 0, gimbal: 0, pan: 0 });
      }
      window.AzSimulator.lockActiveTarget();
    }
    const staticDone = window.AzSimulator.state.completed && window.AzSimulator.state.mission === 'static_target';

    // 6. Objetivo 3: MIRAR EM ALVO EM MOVIMENTO
    window.AzSimulator.setMission('moving_target');
    const mvStartX = window.AzSimulator.state.target.x;
    for (let m = 0; m < 10; m++) {
      window.AzSimulator.frameTarget();
      window.AzSimulator.stepInput(0.55, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 0, gimbal: 0, pan: 0 });
    }
    const movingTargetMoved = Math.abs(window.AzSimulator.state.target.x - mvStartX) > 1;
    const movingDone = movingTargetMoved && window.AzSimulator.state.completed && window.AzSimulator.state.mission === 'moving_target';

    // 7. Objetivo 4: MANTER A MIRA (com deriva de vento)
    window.AzSimulator.setMission('hold_aim');
    let hadWindDrift = false;
    for (let hStep = 0; hStep < 14; hStep++) {
      window.AzSimulator.frameTarget();
      window.AzSimulator.stepInput(0.5, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 0, gimbal: 0, pan: 0 });
      if (Math.hypot(window.AzSimulator.state.windVx, window.AzSimulator.state.windVz) > 0.5) hadWindDrift = true;
    }
    const holdDone = hadWindDrift && window.AzSimulator.state.completed && window.AzSimulator.state.mission === 'hold_aim';

    // 8. Bloco 7: R2 sobe / L2 desce gimbal, A/X marca POI/alvo sem tiro, Estadio Mineirao (4 POIs), obstaculos moveis e colisao
    window.AzSimulator.setPrefs({ sensitivity: 1.2, maxSpeed: 42, difficultyLevel: 2 });
    const simPrefsSaved = window.AzSimulator.getPrefs();
    window.AzSimulator.setMission('stadium_poi');
    const movingObstActive = Array.isArray(window.AzSimulator.state.movingObstacles) && window.AzSimulator.state.movingObstacles.length >= 2;
    const origGpR2 = navigator.getGamepads;
    let r2L2GimbalOk = false;
    try {
      // Verifica mecanica de guimbal: L2 desce (-), R2 sobe (+)
      const startPitchGp = window.AzSimulator.state.gimbalPitchDeg;
      navigator.getGamepads = () => [{
        connected: true,
        id: 'Gamepad Gimbal L2/R2',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, (_, idx) => ({ pressed: idx === 6, value: idx === 6 ? 1 : 0 }))
      }];
      for (let gDown = 0; gDown < 4; gDown++) window.AzSimulator.stepInput(0.15);
      const afterL2Pitch = window.AzSimulator.state.gimbalPitchDeg;
      navigator.getGamepads = () => [{
        connected: true,
        id: 'Gamepad Gimbal L2/R2',
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 16 }, (_, idx) => ({ pressed: idx === 7, value: idx === 7 ? 1 : 0 }))
      }];
      for (let gUp = 0; gUp < 6; gUp++) window.AzSimulator.stepInput(0.15);
      const afterR2Pitch = window.AzSimulator.state.gimbalPitchDeg;
      r2L2GimbalOk = afterL2Pitch < startPitchGp - 5 && afterR2Pitch > afterL2Pitch + 5;

      for (let pi = 0; pi < 4; pi++) {
        window.AzSimulator.frameTarget();
        for (let fs = 0; fs < 10; fs++) window.AzSimulator.stepInput(0.15, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 0, gimbal: 0, pan: 0 });
        navigator.getGamepads = () => [{
          connected: true,
          id: 'Gamepad Confirm POI',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 16 }, (_, idx) => ({ pressed: idx === 0, value: idx === 0 ? 1 : 0 }))
        }];
        window.AzSimulator.stepInput(0.05);
        navigator.getGamepads = () => [{
          connected: true,
          id: 'Gamepad Confirm POI',
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
        }];
        window.AzSimulator.stepInput(0.05);
      }
    } finally {
      navigator.getGamepads = origGpR2;
    }
    const stadiumPoiDone = r2L2GimbalOk && window.AzSimulator.state.completed && window.AzSimulator.state.mission === 'stadium_poi';

    window.AzSimulator.setMission('free');
    window.AzSimulator.state.x = -115;
    window.AzSimulator.state.alt = 10;
    window.AzSimulator.state.z = 75;
    window.AzSimulator.stepInput(0.05, { connected: true, yaw: 0, throttle: 0, roll: 0, pitch: 1, gimbal: 0, pan: 0 });
    const collisionTriggered = window.AzSimulator.state.collisions >= 1;
    window.AzSimulator.setPrefs({ sensitivity: 1.0, maxSpeed: 38, difficultyLevel: 1 });

    window.AzSimulator.setMission('free');
    return {
      nonBlackPixels,
      hudNoCollidePortrait,
      deltaAlt,
      deltaZ,
      hasGimbalBtns: Boolean(document.getElementById('simGimbalDownBtn') && document.getElementById('simGimbalUpBtn') && document.getElementById('simGimbalFrameBtn')),
      nadirPitch,
      horizonPitch,
      gpPanBtn5,
      passDone,
      staticDone,
      movingDone,
      holdDone,
      stadiumPoiDone,
      movingObstActive,
      collisionTriggered,
      prefsSavedOk: Boolean(simPrefsSaved && simPrefsSaved.difficultyLevel === 2 && simPrefsSaved.maxSpeed === 42),
      noLegacyClutter: !/Modo 2 Padrao|DISTÂNCIA AO ALVO/i.test(document.body.textContent || ''),
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      log: window.AzSimulator.persistCompletion()
    };
  })()`);
  assert(simUsbCheck.nonBlackPixels > 25, 'Simulator canvas looks empty: ' + JSON.stringify(simUsbCheck));
  assert(simUsbCheck.hudNoCollidePortrait, 'Simulator portrait bottom sticks/L1-R1 overlap: ' + JSON.stringify(simUsbCheck));
  assert(simUsbCheck.deltaAlt > 5 && simUsbCheck.deltaZ > 5, 'USB Mode 2 axes failed to drive simulator: ' + JSON.stringify(simUsbCheck));
  assert(simUsbCheck.hasGimbalBtns && simUsbCheck.nadirPitch === -90 && simUsbCheck.horizonPitch === 0 && simUsbCheck.gpPanBtn5 > 10, 'L1/R1 gimbal Tilt/Pan failed: ' + JSON.stringify(simUsbCheck));
  assert(simUsbCheck.passDone && simUsbCheck.staticDone && simUsbCheck.movingDone && simUsbCheck.holdDone && simUsbCheck.stadiumPoiDone, 'One or more simulator training objectives failed: ' + JSON.stringify(simUsbCheck));
  assert(simUsbCheck.movingObstActive && simUsbCheck.collisionTriggered && simUsbCheck.prefsSavedOk, 'Simulator moving obstacles/collision/prefs check failed: ' + JSON.stringify(simUsbCheck));
  assert(simUsbCheck.noLegacyClutter, 'Legacy instructional clutter found in simulator DOM');
  assert(simUsbCheck.overflowX <= 1, 'Simulator overflowed portrait viewport: ' + JSON.stringify(simUsbCheck));
  assert.strictEqual(simUsbCheck.log.mode, 'M3E-SIM');

  // Simulator landscape sweep (844x390 & 667x360)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 667, height: 360, deviceScaleFactor: 2, mobile: true });
  await new Promise(r => setTimeout(r, 120));
  const simLandCheck = await evalJs(`(() => {
    window.dispatchEvent(new Event('resize'));
    const stickL = document.getElementById('simStickLeft')?.getBoundingClientRect();
    const stickR = document.getElementById('simStickRight')?.getBoundingClientRect();
    const gimbalCluster = document.getElementById('simGimbalCluster')?.getBoundingClientRect();
    const topHud = document.getElementById('simTopHud')?.getBoundingClientRect();
    return {
      overflowX: document.documentElement.scrollWidth - window.innerWidth,
      sticksOk: Boolean(stickL && stickR && gimbalCluster && stickL.right <= gimbalCluster.left + 2 && gimbalCluster.right <= stickR.left + 2 && stickR.bottom <= window.innerHeight + 1),
      topOk: Boolean(topHud && topHud.top >= 0 && topHud.bottom < window.innerHeight * 0.45)
    };
  })()`);
  assert(simLandCheck.overflowX <= 1 && simLandCheck.sticksOk && simLandCheck.topOk, 'Simulator landscape layout failed: ' + JSON.stringify(simLandCheck));

  assert.strictEqual(cdp.exceptions.length, 0, 'Uncaught runtime exceptions: ' + cdp.exceptions.join('; '));
  assert.strictEqual(cdp.consoleErrors.length, 0, 'Console errors: ' + cdp.consoleErrors.join('; '));

  console.log(JSON.stringify({ initialDomCount, boot, zoomRes, zoomAfterPinch, bearingAfterRotate, navCheck, feat, onda1Check, portraitCheck, landscapeCheck, mapSearchDronePenOrbitCheck, penDrawCheck, mapButtonsAuditPortrait, mapButtonsAuditLandscape, portrait390Audit, qthReversePcHouseNumCheck, nexoScrollBackThemeGroupE2eCheck, teamFeaturesE2e, summaryLandscapeOk, simUsbCheck, simLandCheck, pxLight, pxDark, status: 'PASS' }, null, 2));
} finally {
  if (cdp) cdp.close();
  proc.kill();
  server.close();
  try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch {}
}
