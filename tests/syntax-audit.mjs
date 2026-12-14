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
  './js/core/nav-manager.js',
  './js/core/notification-audio-hub.js',
  './js/modules/nexo/nexo-engine.js',
  './js/modules/nexo/nomad-calendar.js',
  './js/modules/tac/tac-qr-sync.js',
  './js/modules/tac/tac-kml-export.js',
  './js/modules/drone-live-rx.js',
  './data/shards/unidades-rmbh.json',
  './sim/simulador.html',
  './js/modules/aph/aph-view.html',
  './js/modules/aph/aph-offline.js',
  './js/modules/comms/ptt-worklet.js',
  './js/modules/voice/voice-tactical.js',
  './js/modules/safety/auth-access.js',
  './js/modules/safety/remote-device.js',
  './js/map/pmtiles-adapter.js',
  './js/core/az-crypto.js',
  './vendor/maplibre-gl.js',
  './vendor/maplibre-gl.css',
  './vendor/lucide.min.js',
  './AUDIO JARVIS/AUDIO JARVIS 21 FALAS.mp3'
];
for (const ref of lazyAssets) {
  const diskPath = path.join(wwwDir, ref.slice(2));
  if (!fs.existsSync(diskPath)) throw new Error('Missing lazy module file: ' + ref);
  if (!swJs.includes(`'${ref}'`) && !swJs.includes(`"${ref}"`)) {
    throw new Error('Lazy module missing from www/sw.js ASSETS: ' + ref);
  }
}

const lazyViewsDir = path.join(wwwDir, 'data', 'views');
if (!fs.existsSync(lazyViewsDir)) throw new Error('Missing extracted lazy views directory: www/data/views');
const diskLazyViews = fs.readdirSync(lazyViewsDir).filter(f => f.endsWith('.html')).sort();
const requiredLazyViews = [
  'estadios-view.html', 'atalhos-view.html', 'regioes-view.html',
  'rpm1-view.html', 'rpm2-view.html', 'rpm3-view.html',
  'especializadas-view.html', 'skeleton-view.html', '18bpm-view.html', '34bpm-view.html', '5bpm-view.html', '1bpm-view.html', '41bpm-view.html', '49bpm-view.html',
  'configuracoes-view.html', 'qcode-modal.html', 'pc-sidebar.html'
];
for (const reqView of requiredLazyViews) {
  if (!diskLazyViews.includes(reqView)) throw new Error('Missing expected lazy view HTML: ' + reqView);
}
const lazyViewEntries = diskLazyViews.map(vf => {
  const ref = `./data/views/${vf}`;
  if (!swJs.includes(`'${ref}'`) && !swJs.includes(`"${ref}"`)) {
    throw new Error('Lazy HTML view missing from www/sw.js ASSETS: ' + ref);
  }
  return { rel: `www/data/views/${vf}`, content: fs.readFileSync(path.join(lazyViewsDir, vf), 'utf8') };
});
const allUiHtml = indexHtml + '\n' + lazyViewEntries.map(v => v.content).join('\n');

// Verify Android native QTH foreground lock-screen plugin files exist cleanly
const nativeJavaFiles = [
  'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteQthService.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteScreenCaptureService.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteOverlayService.java',
  'native/android/app/src/main/java/br/com/azimute/app/AzimuteBgMqttService.java'
];
for (const rel of nativeJavaFiles) {
  if (!fs.existsSync(path.join(root, rel))) throw new Error('Missing native Android Java source: ' + rel);
}
const apkWf = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');
if (!apkWf.includes('FOREGROUND_SERVICE_SPECIAL_USE') || !apkWf.includes('SYSTEM_ALERT_WINDOW') || !apkWf.includes('AzimuteOverlayService')) {
  throw new Error('Missing Android 14 Overlay permissions/service declaration in build-apk.yml');
}
const nativePlugJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
if (!nativePlugJava.includes('ensureMicrophonePermission')) {
  throw new Error('Missing ensureMicrophonePermission in AzimuteNativePlugin.java');
}
const nativeQthJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteQthService.java'), 'utf8');
if (
  !nativeQthJava.includes('azimute_qth_live_v3') ||
  !nativeQthJava.includes('IMPORTANCE_HIGH') ||
  !nativeQthJava.includes('.setContentTitle(street)') ||
  !nativeQthJava.includes('.setBigContentTitle(street)') ||
  nativeQthJava.includes('Bairro: ') ||
  nativeQthJava.includes('"QTH:')
) {
  throw new Error('Invalid lockscreen QTH hierarchy/dedupe in AzimuteQthService.java');
}
if (!nativePlugJava.includes('speakTts') || !nativePlugJava.includes('startNativeSpeech')) {
  throw new Error('Missing native Android TextToSpeech or SpeechRecognizer bridge in AzimuteNativePlugin.java');
}
const splashStylesV31 = fs.readFileSync(path.join(root, 'native/android/app/src/main/res/values-v31/styles.xml'), 'utf8');
if (splashStylesV31.includes('IconBackground') || splashStylesV31.includes('#0D0D0D')) {
  throw new Error('Android 12 splash styles must not draw gray IconBackground square');
}
const splashPngBuf = fs.readFileSync(path.join(root, 'native/android/app/src/main/res/drawable/splash.png'));
if (splashPngBuf.length < 64 || splashPngBuf.readUInt32BE(0) !== 0x89504e47 || splashPngBuf[25] !== 6) {
  throw new Error('splash.png must be valid RGBA PNG with transparent alpha channel (colorType=6)');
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
  'native/android/app/src/main/res/values-v31/styles.xml',
  'native/android/app/src/main/res/drawable/ic_stat_azimute.xml',
  'native/android/app/src/main/res/drawable/splash.png'
];
for (const rel of requiredAndroidRes) {
  if (!fs.existsSync(path.join(root, rel))) throw new Error('Missing Android resource: ' + rel);
}
if (!apkWf.includes('native/android/app/src/main/res/')) {
  throw new Error('Missing custom res copy step in build-apk.yml');
}

// Verify unified auth gate + unified top-left back navigation (no redundant view-level Voltar buttons or footer collapse)
if (indexHtml.includes('id="azimuteLoginModal"') || indexHtml.includes('id="azNavChevronToggleBtn"') || indexHtml.includes('id="nexoCentralBackBtn"') || indexHtml.includes('id="azDiscreteBackBtn"') || indexHtml.includes('id="azFooterCollapseBtn"')) {
  throw new Error('Legacy login modal, chevron toggle, discrete back, footer collapse, or nexoCentralBackBtn still present in www/index.html');
}
if (!indexHtml.includes('id="azAuthGate"') || !indexHtml.includes('id="azUnifiedBackBtn"') || !indexHtml.includes('id="azFloatingUndoRedoBar"') || !indexHtml.includes('id="azHeadphoneRouteBadge"')) {
  throw new Error('Required v3.1+ architecture elements missing in www/index.html (#azAuthGate, #azUnifiedBackBtn, #azFloatingUndoRedoBar, #azHeadphoneRouteBadge)');
}
if (allUiHtml.includes('Voltar ao Início') || allUiHtml.includes('Voltar às Unidades') || allUiHtml.includes('azNexoViewBackBtn')) {
  throw new Error('Redundant view-level Voltar buttons still present in UI HTML');
}

// Verify complete removal of legacy ESPECTRO / Incursao while preserving drone RF spec text
const layoutCss = fs.readFileSync(path.join(wwwDir, 'css/layout.css'), 'utf8');
const modulesCss = fs.readFileSync(path.join(wwwDir, 'css/modules.css'), 'utf8');
for (const deadId of ['id="azTerrainModal"', 'id="azGeoIncursionBtn"', 'id="azTerrain3dCanvas"', 'id="azTerrainSideCanvas"']) {
  if (allUiHtml.includes(deadId)) throw new Error('Legacy ESPECTRO/Incursion DOM still present in UI HTML: ' + deadId);
}
if ((indexHtml.match(/\bid\s*=\s*"toast"/g) || []).length !== 1) {
  throw new Error('Expected exact single id="toast" anchor in www/index.html');
}
if ((allUiHtml.match(/2\. Espectro Eletromagnético & RF/g) || []).length !== 3) {
  throw new Error('Expected 3 drone cards to preserve technical label "2. Espectro Eletromagnético & RF"');
}
for (const deadJs of ['elevationGrid5x5', 'startEspectro3dLoop', 'azimuteToggleIncursionMode', 'azimuteToggleTerrainModal']) {
  if (mapCoreJs.includes(deadJs)) throw new Error('Legacy ESPECTRO/Incursion code still in map-core.js: ' + deadJs);
}
if (layoutCss.includes('azIncursionOverlay') || modulesCss.includes('az-terrain-modal')) {
  throw new Error('Legacy ESPECTRO/Incursion CSS still present');
}
if (!apkWf.includes('FOREGROUND_SERVICE_MICROPHONE') || !apkWf.includes('specialUse|microphone|location') || !apkWf.includes('WAKE_LOCK') || !apkWf.includes('POST_NOTIFICATIONS') || !apkWf.includes('AzimuteBgMqttService')) {
  throw new Error('Invalid Android background service, WAKE_LOCK, POST_NOTIFICATIONS, or FGS declaration in build-apk.yml');
}
for (const svcFile of ['AzimuteQthService.java', 'AzimuteScreenCaptureService.java', 'AzimuteOverlayService.java', 'AzimuteBgMqttService.java']) {
  const svcSrc = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app', svcFile), 'utf8');
  if (!svcSrc.includes('R.drawable.ic_stat_azimute')) {
    throw new Error('Missing monochrome R.drawable.ic_stat_azimute icon in ' + svcFile);
  }
}
const capCfg = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
if (capCfg.android?.webContentsDebuggingEnabled !== false || (capCfg.server?.allowNavigation || []).includes('*')) {
  throw new Error('Unsafe Capacitor config: webContentsDebuggingEnabled must be false and allowNavigation must not use "*"');
}
for (const swMsg of ['GET_MAP_CACHE_STATS', 'CLEAR_MAP_CACHE', 'PRECACHE_MAP_URLS', 'azimute-map-tiles-v1']) {
  if (!swJs.includes(swMsg)) throw new Error('Missing Service Worker cache handler: ' + swMsg);
}
const appJs = fs.readFileSync(path.join(wwwDir, 'js/app.js'), 'utf8');
if (!appJs.includes('version="1.0" encoding="UTF-8"')) {
  throw new Error('Invalid SVG XML declaration in downloadStadiumMap (app.js)');
}
for (const blockId of ['boxAjustesSec-nav_emergencia', 'boxAjustesSec-nexo_voz', 'boxAjustesSec-mapas_offline', 'boxAjustesSec-limpeza_dados', 'boxAjustesSec-inicio_exibicao', 'boxAjustesSec-seguranca_aparelho']) {
  if (!allUiHtml.includes(`id="${blockId}"`)) {
    throw new Error('Missing consolidated Ajustes block #' + blockId + ' in extracted configuracoes view');
  }
}
if (allUiHtml.includes('id="boxAjustesSec-sistema_drones"')) {
  throw new Error('Removed Item 6 (#boxAjustesSec-sistema_drones) must not remain in configuracoes-view.html');
}
if (!allUiHtml.includes('https://2cia-cloud.github.io/AZIMUTE-3.0.1-/') || !allUiHtml.includes('id="azNomadCalendarMount"')) {
  throw new Error('Missing Netlify Web App link card or #azNomadCalendarMount in UI HTML');
}
const nativePluginJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
const bgMqttJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteBgMqttService.java'), 'utf8');
if (!nativePluginJava.includes('openInAppWebView') || !nativePluginJava.includes('playFindDeviceAlarm') || !bgMqttJava.includes('handleBackgroundRemoteSecurityCommand')) {
  throw new Error('Missing Android native InAppWebView, FindDeviceAlarm, or background remote security handler');
}

// Check security invariants: no hardcoded BEPE/COLISEU credentials, no XOR downgrade, no legacy PMMG retained topics
const storageJs = fs.readFileSync(path.join(wwwDir, 'js/core/storage-state.js'), 'utf8');
const fbJs = fs.readFileSync(path.join(wwwDir, 'js/core/firebase-persistence.js'), 'utf8');
const cryptoJs = fs.readFileSync(path.join(wwwDir, 'js/core/az-crypto.js'), 'utf8');
const mapLayersJs = fs.readFileSync(path.join(wwwDir, 'js/modules/map-layers.js'), 'utf8');
const overlayJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteOverlayService.java'), 'utf8');
if (/['"]BEPE['"]|['"]COLISEU['"]/.test(storageJs + fbJs + indexHtml)) {
  throw new Error('Hardcoded static credentials BEPE/COLISEU must not exist');
}
if (/xorFallback|xorCipher|['"]az0:/.test(cryptoJs + mapLayersJs)) {
  throw new Error('Insecure XOR cipher/az0 downgrade still present in crypto/map-layers');
}
if (/pmmg\/turno|pmmg\/pcm|pmmg\/meta/.test(mapLayersJs) || /decodePayload/.test(overlayJava)) {
  throw new Error('Legacy broker topic prefix or XOR fallback still present');
}

// Check duplicate HTML IDs & malformed adjacent attributes across www/index.html and all www/data/views/*.html
const htmlIdCounts = new Map();
for (const m of allUiHtml.matchAll(/\bid\s*=\s*"([^"]+)"/g)) {
  htmlIdCounts.set(m[1], (htmlIdCounts.get(m[1]) || 0) + 1);
}
const dupIds = [...htmlIdCounts.entries()].filter(([, c]) => c > 1);
if (dupIds.length > 0) {
  throw new Error('Duplicate HTML IDs across www/index.html and www/data/views/*.html: ' + JSON.stringify(dupIds));
}
for (const htmlDoc of [{ rel: 'www/index.html', content: indexHtml }, ...lazyViewEntries]) {
  if (/<[a-zA-Z0-9-]+[^<>]*?["'][a-z][a-zA-Z0-9:-]*=/.test(htmlDoc.content)) {
    throw new Error('Malformed adjacent HTML attribute without space in ' + htmlDoc.rel);
  }
}

// Check MAP_CACHE_MAX = 6000 parity across sw.js, app.js, territory-units.js, and configuracoes-view.html
const territoryJs = fs.readFileSync(path.join(wwwDir, 'js/modules/territory-units.js'), 'utf8');
if (!swJs.includes('const MAP_CACHE_MAX = 6000;') || !appJs.includes('max: 6000') || !territoryJs.includes('max: 6000') || !territoryJs.includes('0 / 6000') || !allUiHtml.includes('6.000 blocos')) {
  throw new Error('MAP_CACHE_MAX = 6000 parity mismatch across sw.js / app.js / territory-units.js / UI HTML');
}

// Verify zero picture emojis across entire repository HTML/CSS/JS/Java
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{2712}\u{2714}\u{2716}-\u{27BF}\u{2B1B}\u{2B1C}]/u;
for (const jsFile of files) {
  const txt = fs.readFileSync(jsFile, 'utf8');
  if (emojiRe.test(txt)) throw new Error('Emoji detected in JS/MJS: ' + path.relative(root, jsFile));
}
for (const htmlDoc of lazyViewEntries) {
  if (emojiRe.test(htmlDoc.content)) throw new Error('Emoji detected in lazy HTML view: ' + htmlDoc.rel);
}
for (const rel of ['www/index.html', 'www/css/base.css', 'www/css/layout.css', 'www/css/modules.css', 'www/css/tokens.css', 'www/js/modules/aph/aph-view.html', 'www/sim/simulador.html', ...nativeJavaFiles]) {
  const txt = fs.readFileSync(path.join(root, rel), 'utf8');
  if (emojiRe.test(txt)) throw new Error('Emoji detected in UI/native file: ' + rel);
}

console.log(JSON.stringify({
  syntaxCheckedFiles: files.map(f => path.relative(root, f).replace(/\\/g, '/')),
  lazyViewsCount: lazyViewEntries.length,
  indexAssetsInSwCount: assetRefs.length,
  missingInSwCount: missingInSw.length,
  status: 'PASS'
}, null, 2));
