import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const wwwDir = path.join(root, 'www');

function walkJs(dir) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'data' || ent.name === 'android' || ent.name === '.venv' || ent.name === 'engine' || ent.name === 'models') continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkJs(full));
    else if (ent.isFile() && (ent.name.endsWith('.js') || ent.name.endsWith('.mjs'))) out.push(full);
  }
  return out;
}

const files = walkJs(root);
for (const file of files) {
  execFileSync(process.execPath, ['--check', file], { stdio: 'inherit' });
}

// Verify www/sw.js ASSETS covers all local CSS/JS assets referenced by www/index.html
const indexHtml = fs.readFileSync(path.join(wwwDir, 'index.html'), 'utf8');
const swJs = fs.readFileSync(path.join(wwwDir, 'sw.js'), 'utf8');

const assetRefs = [...indexHtml.matchAll(/(?:src|href)=["'](\.\/(?:js|css|vendor)\/[^"']+)["']/g)].map(m => m[1]);
const missingInSw = assetRefs.filter(ref => !swJs.includes(`'${ref}'`) && !swJs.includes(`"${ref}"`));
if (missingInSw.length > 0) {
  throw new Error('Assets referenced in www/index.html missing from www/sw.js ASSETS: ' + missingInSw.join(', '));
}

// Architectural hygiene checks
const mapCoreJs = fs.readFileSync(path.join(wwwDir, 'js/modules/map-core.js'), 'utf8');
if (mapCoreJs.includes('id = "azGeoSmoothStyle"')) {
  throw new Error('Inline CSS injection azGeoSmoothStyle should remain in css/modules.css, not map-core.js');
}

const azRuntimeJs = fs.readFileSync(path.join(wwwDir, 'js/core/az-runtime.js'), 'utf8');
if (!azRuntimeJs.includes('window.AzRuntime') && !azRuntimeJs.includes('global.AzRuntime')) {
  throw new Error('AzRuntime export missing from www/js/core/az-runtime.js');
}

const azContractsJs = fs.readFileSync(path.join(wwwDir, 'js/core/az-contracts.js'), 'utf8');
if (!azContractsJs.includes('AzContracts') || !azContractsJs.includes('AZIMUTE_BUS')) {
  throw new Error('AzContracts / AZIMUTE_BUS export missing from www/js/core/az-contracts.js');
}

// Verify lazy assets & offloaded DOM modules are present on disk and cached in sw.js
const lazyAssets = [
  './js/core/az-idb.js',
  './js/modules/nexo/nexo-engine.js',
  './js/modules/tac/tac-qr-sync.js',
  './js/modules/tac/tac-kml-export.js',
  './js/modules/drone-live-rx.js',
  './data/shards/unidades-rmbh.json',
  './sim/simulador.html',
  './js/modules/aph/aph-view.html',
  './js/modules/aph/aph-offline.js',
  './js/modules/comms/ptt-worklet.js',
  './js/modules/voice/voice-tactical.js',
  './js/map/pmtiles-adapter.js',
  './js/core/az-crypto.js',
  './vendor/maplibre-gl.js',
  './AUDIO JARVIS/AUDIO JARVIS 21 FALAS.mp3'
];
for (const ref of lazyAssets) {
  const diskPath = path.join(wwwDir, ref.slice(2));
  if (!fs.existsSync(diskPath)) throw new Error('Missing lazy module file: ' + ref);
  if (!swJs.includes(`'${ref}'`) && !swJs.includes(`"${ref}"`)) {
    throw new Error('Lazy module missing from www/sw.js ASSETS: ' + ref);
  }
}

// Verify Android native QTH foreground lock-screen plugin files exist cleanly
const nativeJavaFiles = [
  'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteQthService.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteScreenCaptureService.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteOverlayService.java'
];
for (const rel of nativeJavaFiles) {
  if (!fs.existsSync(path.join(root, rel))) throw new Error('Missing native Android Java source: ' + rel);
}
const apkWf = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');
if (!apkWf.includes('FOREGROUND_SERVICE_SPECIAL_USE') || !apkWf.includes('SYSTEM_ALERT_WINDOW') || !apkWf.includes('AzimuteOverlayService')) {
  throw new Error('Missing Android 14 Overlay permissions/service declaration in build-apk.yml');
}

// Verify isolated simulator HTML inline script syntax
const simHtml = fs.readFileSync(path.join(wwwDir, 'sim/simulador.html'), 'utf8');
const simScriptMatch = simHtml.match(/<script>([\s\S]*?)<\/script>/);
if (!simScriptMatch) throw new Error('Missing script block in www/sim/simulador.html');
new (await import('vm')).Script(simScriptMatch[1], { filename: 'www/sim/simulador.html' });

if (indexHtml.includes('id="offlineAphProtocolModal"')) {
  throw new Error('APH modal DOM should be loaded lazily from aph-view.html, not embedded in index.html');
}

// Verify Android custom icon resources & APK workflow resource sync
const requiredAndroidRes = [
  'native/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher.png',
  'native/android/app/src/main/res/mipmap-xxxhdpi/ic_launcher_foreground.png',
  'native/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
  'native/android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
  'native/android/app/src/main/res/values/ic_launcher_background.xml',
  'native/android/app/src/main/res/drawable/splash.png'
];
for (const rel of requiredAndroidRes) {
  if (!fs.existsSync(path.join(root, rel))) throw new Error('Missing Android resource: ' + rel);
}
if (!apkWf.includes('native/android/app/src/main/res/')) {
  throw new Error('Missing custom res copy step in build-apk.yml');
}

// Verify login footer neutrality, Service Worker message handlers, valid SVG XML header, and Limpeza de Dados UI
const loginStart = indexHtml.indexOf('id="azimuteLoginModal"');
const loginModalSlice = indexHtml.slice(loginStart, loginStart + 6000);
if (loginModalSlice.includes('Polícia Militar de Minas Gerais')) {
  throw new Error('Unwanted PMMG footer text still present in #azimuteLoginModal');
}

// Verify complete removal of legacy ESPECTRO / Incursao while preserving drone RF spec text
const layoutCss = fs.readFileSync(path.join(wwwDir, 'css/layout.css'), 'utf8');
const modulesCss = fs.readFileSync(path.join(wwwDir, 'css/modules.css'), 'utf8');
for (const deadId of ['id="azTerrainModal"', 'id="azGeoIncursionBtn"', 'id="azTerrain3dCanvas"', 'id="azTerrainSideCanvas"']) {
  if (indexHtml.includes(deadId)) throw new Error('Legacy ESPECTRO/Incursion DOM still in index.html: ' + deadId);
}
if ((indexHtml.match(/2\. Espectro Eletromagnético & RF/g) || []).length !== 3) {
  throw new Error('Expected 3 drone cards to preserve technical label "2. Espectro Eletromagnético & RF"');
}
for (const deadJs of ['elevationGrid5x5', 'startEspectro3dLoop', 'azimuteToggleIncursionMode', 'azimuteToggleTerrainModal']) {
  if (mapCoreJs.includes(deadJs)) throw new Error('Legacy ESPECTRO/Incursion code still in map-core.js: ' + deadJs);
}
if (layoutCss.includes('azIncursionOverlay') || modulesCss.includes('az-terrain-modal')) {
  throw new Error('Legacy ESPECTRO/Incursion CSS still present');
}
if (!apkWf.includes('FOREGROUND_SERVICE_MICROPHONE') || !apkWf.includes('specialUse|microphone|location')) {
  throw new Error('Missing overlay microphone/location FGS declaration in build-apk.yml');
}
for (const swMsg of ['GET_MAP_CACHE_STATS', 'CLEAR_MAP_CACHE', 'PRECACHE_MAP_URLS', 'azimute-map-tiles-v1']) {
  if (!swJs.includes(swMsg)) throw new Error('Missing Service Worker cache handler: ' + swMsg);
}
const appJs = fs.readFileSync(path.join(wwwDir, 'js/app.js'), 'utf8');
if (!appJs.includes('version="1.0" encoding="UTF-8"')) {
  throw new Error('Invalid SVG XML declaration in downloadStadiumMap (app.js)');
}
if (!indexHtml.includes('id="boxAjustesSec-limpeza_dados"')) {
  throw new Error('Missing Limpeza de Dados section (#boxAjustesSec-limpeza_dados) in view-configuracoes');
}

// Verify zero picture emojis in new v3 UI modules, native Java services, Estadios view, & Limpeza de Dados
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2B1B}\u{2B1C}]/u;
const uiCleanPaths = [
  'www/js/modules/drone-live-rx.js',
  'www/js/modules/tac/tac-qr-sync.js',
  'www/js/modules/tac/tac-kml-export.js',
  'www/js/modules/nexo/nexo-engine.js',
  'www/js/ui/mission-modes.js',
  ...nativeJavaFiles
];
for (const rel of uiCleanPaths) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf8');
  if (emojiRe.test(txt)) throw new Error('Emoji detected in tactical UI module: ' + rel);
}
const estadiosSlice = indexHtml.slice(indexHtml.indexOf('id="view-estadios"'), indexHtml.indexOf('id="estadio-content-independencia"') + 32000);
if (emojiRe.test(estadiosSlice)) throw new Error('Emoji detected in #view-estadios');

console.log(JSON.stringify({
  syntaxCheckedFiles: files.map(f => path.relative(root, f).replace(/\\/g, '/')),
  indexAssetsInSwCount: assetRefs.length,
  missingInSwCount: missingInSw.length,
  status: 'PASS'
}, null, 2));
