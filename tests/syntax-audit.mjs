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
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'data' || ent.name === 'android') continue;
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

const assetRefs = [...indexHtml.matchAll(/(?:src|href)=["'](\.\/(?:js|css)\/[^"']+)["']/g)].map(m => m[1]);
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
  './js/modules/aph/aph-view.html',
  './js/modules/aph/aph-offline.js',
  './js/modules/comms/ptt-worklet.js',
  './js/modules/voice/voice-tactical.js',
  './js/map/pmtiles-adapter.js',
  './js/core/az-crypto.js'
];
for (const ref of lazyAssets) {
  const diskPath = path.join(wwwDir, ref.slice(2));
  if (!fs.existsSync(diskPath)) throw new Error('Missing lazy module file: ' + ref);
  if (!swJs.includes(`'${ref}'`) && !swJs.includes(`"${ref}"`)) {
    throw new Error('Lazy module missing from www/sw.js ASSETS: ' + ref);
  }
}
if (indexHtml.includes('id="offlineAphProtocolModal"')) {
  throw new Error('APH modal DOM should be loaded lazily from aph-view.html, not embedded in index.html');
}

console.log(JSON.stringify({
  syntaxCheckedFiles: files.map(f => path.relative(root, f).replace(/\\/g, '/')),
  indexAssetsInSwCount: assetRefs.length,
  missingInSwCount: missingInSw.length,
  status: 'PASS'
}, null, 2));
