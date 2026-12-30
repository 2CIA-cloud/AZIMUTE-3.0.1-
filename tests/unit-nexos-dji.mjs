import fs from 'fs';
import path from 'path';
import vm from 'vm';
import assert from 'assert';
import { webcrypto } from 'crypto';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import {
  parsePropertiesFile,
  validateVersionConfig,
  patchAppBuildGradle
} from '../native/android/configure-gradle.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const wwwDir = path.join(root, 'www');

function makeStorage() {
  const m = new Map();
  return {
    getItem: k => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => { m.set(String(k), String(v)); },
    removeItem: k => { m.delete(String(k)); }
  };
}

const spokenTexts = [];
const sandbox = {
  console,
  Date,
  Math,
  Number,
  String,
  Array,
  Object,
  Map,
  Set,
  JSON,
  Error,
  RegExp,
  DataView,
  Int8Array,
  Int16Array,
  Int32Array,
  Uint8Array,
  Uint32Array,
  Float32Array,
  ArrayBuffer,
  TextDecoder,
  TextEncoder,
  navigator: { onLine: true },
  SpeechSynthesisUtterance: function (text) {
    this.text = String(text || '');
    this.lang = 'pt-BR';
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
  },
  speechSynthesis: {
    getVoices: () => [{ lang: 'pt-BR', name: 'Luciana Natural', default: true }],
    cancel: () => {},
    speak: (u) => {
      spokenTexts.push(u.text);
      if (typeof u.onend === 'function') setTimeout(() => u.onend(), 0);
    }
  },
  btoa: s => Buffer.from(s, 'binary').toString('base64'),
  atob: s => Buffer.from(s, 'base64').toString('binary'),
  Blob,
  FormData,
  URL,
  URLSearchParams,
  crypto: webcrypto,
  azCustomGunzip: buf => new Uint8Array(zlib.gunzipSync(Buffer.from(buf))),
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  performance: { now: () => Date.now() },
  localStorage: makeStorage()
};
sandbox.window = sandbox;
sandbox.global = sandbox;
vm.createContext(sandbox);

['js/core/az-runtime.js', 'js/core/az-contracts.js', 'js/core/gps-kalman-filter.js', 'js/core/az-crypto.js', 'js/core/az-transport.js', 'js/core/az-idb.js', 'js/core/nexos-sdk.js', 'js/map/pmtiles-adapter.js', 'js/modules/dji-m3e-ingest.js', 'js/modules/drone-live-rx.js', 'js/modules/tac/tac-qr-sync.js', 'js/modules/tac/tac-kml-export.js', 'js/modules/radio-converter.js', 'js/modules/nexo/nexo-engine.js', 'js/modules/nexo/az-catalog.js', 'js/modules/deslocamento/deslocamento-engine.js', 'js/modules/nexo/nexo-central.js', 'js/modules/nexo/nexo-ai-provider.js', 'js/modules/nexo/nexo-orchestrator.js', 'js/modules/voice/voice-tactical.js', 'js/modules/shake-action.js', 'js/modules/ui/tactical-landscape-kb.js', 'js/modules/safety/operator-account.js', 'js/modules/safety/emergency-stealth.js'].forEach(rel => {
  const code = fs.readFileSync(path.join(wwwDir, rel), 'utf8');
  vm.runInContext(code, sandbox, { filename: 'www/' + rel });
});

// Verify AES-GCM encryption/decryption (JSON + binary PCM/Opus frames), SHA-256/HKDF & rejection of XOR az0: downgrade
assert.strictEqual(sandbox.AzCrypto.sha256HexSync('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
assert.notStrictEqual(sandbox.AzCrypto.roomTopicHashSync('SALA1', 'tenant-a'), sandbox.AzCrypto.roomTopicHashSync('SALA1', 'tenant-b'));
const encJson = await sandbox.AzCrypto.encryptJson({ qth: 'Rua da Bahia, 1420', pin: 1 }, 'PMMG01');
assert(encJson.startsWith('az1:'), 'Encrypted JSON must use az1: AES-GCM envelope');
const decOk = await sandbox.AzCrypto.decryptJson(encJson, 'PMMG01');
assert.strictEqual(decOk.qth, 'Rua da Bahia, 1420');
const decWrong = await sandbox.AzCrypto.decryptJson(encJson, 'OUTRASALA');
assert.strictEqual(decWrong, null, 'Wrong room key must fail AES-GCM decryption');
assert.strictEqual(await sandbox.AzCrypto.decryptJson('az0:e30=', 'PMMG01'), null, 'Legacy az0 XOR JSON downgrade must be rejected');

const rawAudio = new Uint8Array([10, 20, 30, 40, 50]);
const encBin = await sandbox.AzCrypto.encryptBytes(rawAudio, 'PMMG01');
assert.strictEqual(String.fromCharCode(encBin[0], encBin[1], encBin[2]), 'AZ1');
const decBin = await sandbox.AzCrypto.decryptBytes(encBin, 'PMMG01');
assert.deepStrictEqual(Array.from(decBin), [10, 20, 30, 40, 50]);
assert.strictEqual(await sandbox.AzCrypto.decryptBytes(new Uint8Array([0x41, 0x5a, 0x30, 9, 9]), 'PMMG01'), null, 'Legacy AZ0 XOR binary downgrade must be rejected');

// Verify PMTiles v3 binary parser + Hilbert tile ID + gzip tile extraction
function encVarint(n) {
  const out = [];
  let v = n;
  do {
    let b = v % 128;
    v = Math.floor(v / 128);
    if (v > 0) b |= 128;
    out.push(b);
  } while (v > 0);
  return out;
}
assert.strictEqual(sandbox.AzPmtiles.zxyToTileId(0, 0, 0), 0);
const tid111 = sandbox.AzPmtiles.zxyToTileId(1, 1, 1);
assert.strictEqual(tid111, 3);
const sampleTile = Buffer.from('MVT_PBH_TILE_DATA_OK', 'utf8');
const gzTile = zlib.gzipSync(sampleTile);
const gzMeta = zlib.gzipSync(Buffer.from(JSON.stringify({ name: 'PBH-Teste', vector_layers: [{ id: 'housenumber' }] })));
const dirPlain = Buffer.from([...encVarint(1), ...encVarint(tid111), ...encVarint(1), ...encVarint(gzTile.length), ...encVarint(1)]);
const gzDir = zlib.gzipSync(dirPlain);

const pmHdr = Buffer.alloc(127);
const pmDv = new DataView(pmHdr.buffer);
pmHdr.write('PMTiles', 0, 'ascii');
pmHdr[7] = 3;
const rootOff = 127;
const metaOff = rootOff + gzDir.length;
const tileOff = metaOff + gzMeta.length;
pmDv.setUint32(8, rootOff, true); pmDv.setUint32(16, gzDir.length, true);
pmDv.setUint32(24, metaOff, true); pmDv.setUint32(32, gzMeta.length, true);
pmDv.setUint32(56, tileOff, true); pmDv.setUint32(64, gzTile.length, true);
pmHdr[97] = 2; pmHdr[98] = 2; pmHdr[99] = 1; pmHdr[100] = 0; pmHdr[101] = 4;
const pmFull = Buffer.concat([pmHdr, gzDir, gzMeta, gzTile]);

const arch = await sandbox.AzPmtiles.openArchive({
  readRange: async (off, len) => new Uint8Array(pmFull.subarray(off, off + len))
}, 'pbh-local.pmtiles');
assert.strictEqual(arch.metadata.name, 'PBH-Teste');
const tileOut = await arch.getTileBytes(1, 1, 1);
assert.strictEqual(Buffer.from(tileOut).toString('utf8'), 'MVT_PBH_TILE_DATA_OK');

assert.strictEqual(sandbox.AZIMUTE_BUS, sandbox.AzRuntime.events, 'AZIMUTE_BUS alias must point directly to AzRuntime.events');
const qthExact = sandbox.AzContracts.formatQthText({
  street: 'Rua da Bahia',
  number: '1420',
  numberKind: 'exact',
  corner: 'Av. Álvares Cabral',
  neighborhood: 'Lourdes'
});
assert.strictEqual(qthExact, 'Rua da Bahia, nº 1420 (esq. Av. Álvares Cabral) — Lourdes');

assert.strictEqual(sandbox.AzContracts.formatStreetWithNumber('Rua Perimetral', '204'), 'Rua Perimetral, 204');
assert.strictEqual(sandbox.AzContracts.formatStreetWithNumber('Rua Perimetral,', undefined), 'Rua Perimetral');
assert.strictEqual(
  sandbox.AzContracts.formatUnifiedQthDisplay({ street: 'Rua Perimetral', number: '204', suburb: 'Prado', city: 'Belo Horizonte' }),
  'Rua Perimetral, 204 • Prado - Belo Horizonte'
);
assert.strictEqual(
  sandbox.AzContracts.formatUnifiedQthDisplay({ street: 'Rua Perimetral,', number: undefined, suburb: 'Prado', city: 'Belo Horizonte' }),
  'Rua Perimetral • Prado - Belo Horizonte'
);
assert.strictEqual(
  sandbox.AzContracts.formatUnifiedQthDisplay({ street: 'Rua Perimetral', number: 'null', suburb: 'undefined', city: 'Belo Horizonte' }),
  'Rua Perimetral • Belo Horizonte'
);

const pickedNum = sandbox.AzContracts.pickHouseNumberFromOverpass([
  { type: 'node', lat: -19.91915, lon: -43.93860, tags: { 'addr:housenumber': '412', 'addr:street': 'Rua da Bahia' } },
  { type: 'node', lat: -19.91950, lon: -43.93920, tags: { 'addr:housenumber': '99', 'addr:street': 'Rua Lateral' } }
], -19.91910, -43.93860, 'Rua da Bahia');
assert.strictEqual(pickedNum.number, '412');
assert.strictEqual(pickedNum.kind, 'exact');

const trustedDatum = sandbox.AzContracts.createTrustedDatum({ value: qthExact, source: 'overpass-housenumber', confidence: 'exact', ttlMs: 60000 });
assert.strictEqual(sandbox.AzContracts.isDatumValid(trustedDatum), true);

// 1) AzRuntime Event Bus + GPS normalization
let receivedFix = null;
sandbox.AzRuntime.events.on('custom:boom', () => { throw new Error('isolated'); });
let survived = false;
sandbox.AzRuntime.events.on('custom:boom', () => { survived = true; });
sandbox.AzRuntime.events.emit('custom:boom', {});
assert.strictEqual(survived, true, 'Event bus must isolate throwing listeners');

sandbox.AzRuntime.gps.subscribe(f => { receivedFix = f; });
sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9191, longitude: -43.9386, accuracy: 6, speed: 2.1, heading: 85 }, 'nexos-unit');
assert.strictEqual(receivedFix.lat, -19.9191);
assert.strictEqual(receivedFix.lng, -43.9386);
assert.strictEqual(receivedFix.source, 'nexos-unit');

// 2) AzNexos SDK session + offline outbox queue
assert.strictEqual(sandbox.AzNexos.version, '3.0.0');
sandbox.AzNexos.session.configure({ missionId: 'OP-ALPHA-01', operatorId: 'SGT-12', endpoint: 'https://nexos.local' });
assert.strictEqual(sandbox.AzNexos.session.get().missionId, 'OP-ALPHA-01');

sandbox.AzNexos.sync.clearOutbox();
sandbox.AzNexos.sync.enqueue('incident', { type: 'PERIMETER', lat: -19.919, lng: -43.938 });
assert.strictEqual(sandbox.AzNexos.sync.getOutbox().length, 1);

const failFlush = await sandbox.AzNexos.sync.flush(async () => { throw new Error('Offline'); });
assert.strictEqual(failFlush.flushed, 0);
assert.strictEqual(failFlush.remaining, 1, 'Outbox must retain items on failed transport');

let flushedCount = 0;
const okFlush = await sandbox.AzNexos.sync.flush(async items => { flushedCount = items.length; });
assert.strictEqual(okFlush.flushed, 1);
assert.strictEqual(flushedCount, 1);
assert.strictEqual(sandbox.AzNexos.sync.getOutbox().length, 0);

// 3) Build a genuine binary JPEG with BOTH Little-Endian TIFF EXIF GPS IFD AND DJI XMP drone-dji:* APP1
function buildDjiTestJpeg(options) {
  const { latDeg, latMin, latSec, latRef, lngDeg, lngMin, lngSec, lngRef, altM, xmpXml } = options;

  // Build EXIF TIFF block (Little Endian 'II')
  // Layout:
  // 0..7: TIFF Header ('II', 42, ifd0Off=8)
  // 8..25: IFD0 (1 entry: tag 0x8825 GPSInfo -> offset 26)
  // 26..: GPS IFD (6 entries: LatRef, Lat, LngRef, Lng, AltRef, Alt -> data area at offset 26 + 2 + 6*12 + 4 = 104)
  const tiff = new Uint8Array(220);
  const dv = new DataView(tiff.buffer);
  tiff[0] = 0x49; tiff[1] = 0x49; // II
  dv.setUint16(2, 42, true);
  dv.setUint32(4, 8, true);

  // IFD0 at 8
  dv.setUint16(8, 1, true);
  dv.setUint16(10, 0x8825, true); // GPSInfo
  dv.setUint16(12, 4, true); // LONG
  dv.setUint32(14, 1, true);
  dv.setUint32(18, 26, true);
  dv.setUint32(22, 0, true); // next IFD

  // GPS IFD at 26 (6 entries)
  const dataBase = 104;
  dv.setUint16(26, 6, true);
  const writeEnt = (idx, tag, type, count, valOrOff) => {
    const o = 28 + idx * 12;
    dv.setUint16(o, tag, true);
    dv.setUint16(o + 2, type, true);
    dv.setUint32(o + 4, count, true);
    dv.setUint32(o + 8, valOrOff, true);
  };
  const writeRat = (off, num, den) => {
    dv.setUint32(off, num, true);
    dv.setUint32(off + 4, den, true);
  };

  // Lat DMS at 104 (24 bytes), Lng DMS at 128 (24 bytes), Alt at 152 (8 bytes)
  writeEnt(0, 1, 2, 2, latRef.charCodeAt(0)); // LatRef inline in LE lowest byte
  writeEnt(1, 2, 5, 3, dataBase);
  writeEnt(2, 3, 2, 2, lngRef.charCodeAt(0));
  writeEnt(3, 4, 5, 3, dataBase + 24);
  writeEnt(4, 5, 1, 1, 0);
  writeEnt(5, 6, 5, 1, dataBase + 48);
  dv.setUint32(28 + 6 * 12, 0, true);

  writeRat(dataBase, latDeg, 1);
  writeRat(dataBase + 8, latMin, 1);
  writeRat(dataBase + 16, Math.round(latSec * 1000), 1000);
  writeRat(dataBase + 24, lngDeg, 1);
  writeRat(dataBase + 32, lngMin, 1);
  writeRat(dataBase + 40, Math.round(lngSec * 1000), 1000);
  writeRat(dataBase + 48, Math.round(altM * 10), 10);

  const exifHead = Buffer.from('Exif\0\0', 'ascii');
  const app1Exif = Buffer.concat([exifHead, Buffer.from(tiff)]);
  const app1Xmp = xmpXml ? Buffer.from('http://ns.adobe.com/xap/1.0/\0' + xmpXml, 'utf8') : null;

  const chunks = [Buffer.from([0xff, 0xd8])];
  const pushApp1 = payload => {
    const hdr = Buffer.alloc(4);
    hdr[0] = 0xff; hdr[1] = 0xe1;
    hdr.writeUInt16BE(payload.length + 2, 2);
    chunks.push(hdr, payload);
  };
  pushApp1(app1Exif);
  if (app1Xmp) pushApp1(app1Xmp);
  chunks.push(Buffer.from([0xff, 0xd9]));
  return Buffer.concat(chunks);
}

const djiXmp = `<x:xmpmeta xmlns:x="adobe:ns:meta/">
  <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
    <rdf:Description xmlns:drone-dji="http://www.dji.com/drone-dji/1.0/" xmlns:tiff="http://ns.adobe.com/tiff/1.0/"
      tiff:Model="M3T"
      drone-dji:GpsLatitude="-19.919100"
      drone-dji:GpsLongitude="-43.938600"
      drone-dji:AbsoluteAltitude="925.4"
      drone-dji:RelativeAltitude="68.5"
      drone-dji:GimbalYawDegree="122.4"
      drone-dji:GimbalPitchDegree="-38.2"
      drone-dji:FlightYawDegree="118.0"
      drone-dji:LRFTargetLat="-19.921000"
      drone-dji:LRFTargetLon="-43.935500"
      drone-dji:LRFTargetDistance="385.4"
      drone-dji:ImageSource="InfraredCamera" />
  </rdf:RDF>
</x:xmpmeta>`;

const jpegWithXmp = buildDjiTestJpeg({
  latDeg: 19, latMin: 55, latSec: 8.76, latRef: 'S',
  lngDeg: 43, lngMin: 56, lngSec: 18.96, lngRef: 'W',
  altM: 925.4,
  xmpXml: djiXmp
});

const parsedM3t = sandbox.AzDjiM3e.parseDjiJpegMetadata(new Uint8Array(jpegWithXmp), 'DJI_20261129_0012_T.JPG');
assert.strictEqual(parsedM3t.validJpeg, true);
assert.strictEqual(parsedM3t.hasGeo, true);
assert.strictEqual(parsedM3t.isThermal, true);
assert.strictEqual(parsedM3t.cameraType, 'InfraredCamera');
assert.strictEqual(parsedM3t.model, 'M3T');
assert(Math.abs(parsedM3t.lat - (-19.9191)) < 1e-5);
assert(Math.abs(parsedM3t.lng - (-43.9386)) < 1e-5);
assert.strictEqual(parsedM3t.relAltM, 68.5);
assert.strictEqual(parsedM3t.gimbalYawDeg, 122.4);
assert.strictEqual(parsedM3t.lrfTarget.lat, -19.921);
assert.strictEqual(parsedM3t.lrfTarget.lng, -43.9355);
assert.strictEqual(parsedM3t.lrfTarget.distanceM, 385.4);

// 4) Pure EXIF fallback without DJI XMP
const jpegExifOnly = buildDjiTestJpeg({
  latDeg: 19, latMin: 55, latSec: 0, latRef: 'S',
  lngDeg: 43, lngMin: 56, lngSec: 0, lngRef: 'W',
  altM: 842.0,
  xmpXml: null
});
const parsedExifOnly = sandbox.AzDjiM3e.parseDjiJpegMetadata(new Uint8Array(jpegExifOnly), 'DJI_0001_V.JPG');
assert.strictEqual(parsedExifOnly.validJpeg, true);
assert.strictEqual(parsedExifOnly.hasGeo, true);
assert.strictEqual(parsedExifOnly.isThermal, false);
assert(Math.abs(parsedExifOnly.lat - (-19.916667)) < 1e-4);
assert(Math.abs(parsedExifOnly.lng - (-43.933333)) < 1e-4);
assert(Math.abs(parsedExifOnly.absAltM - 842.0) < 0.2);

// 5) AzQrSync pure-JS ISO QR generator + AZQR1 codec roundtrip
const qrStr = sandbox.AzQrSync.encodeTacticalPayload({
  kind: 'LRF',
  lat: -19.921,
  lng: -43.9355,
  label: 'ALVO LRF 01',
  colorHex: '#EF4444',
  pinType: 'gpe',
  meta: 'alvo'
});
const qrDecoded = sandbox.AzQrSync.parseTacticalPayload(qrStr);
assert.strictEqual(qrDecoded.kind, 'LRF');
assert.strictEqual(qrDecoded.label, 'ALVO LRF 01');
assert(Math.abs(qrDecoded.lat - (-19.921)) < 1e-5);
const qrMat = sandbox.AzQrSync.generateQrMatrix(qrStr);
assert.strictEqual(qrMat.size, 17 + 4 * qrMat.version);
assert.strictEqual(qrMat.modules[0][0], 1, 'QR finder pattern top-left outer ring');
assert.strictEqual(qrMat.modules[1][1], 0, 'QR finder pattern top-left inner whitespace');
assert.strictEqual(qrMat.modules[2][2], 1, 'QR finder pattern top-left center block');
const qrSvg = sandbox.AzQrSync.renderQrSvg(qrStr);
assert(qrSvg.includes('<svg') && qrSvg.includes('viewBox="0 0 ' + (qrMat.size + 8)));

// 6) AzIdb + AzNexo 5-stage deterministic engine & polyline route % projection
await sandbox.AzIdb.put('shards', { id: 'rmbh-unidades-v1', data: { hospitals: [{ nome: 'Hosp. Municipal', lat: -19.9322, lon: -44.0758 }] } });
const idbRec = await sandbox.AzIdb.get('shards', 'rmbh-unidades-v1');
assert.strictEqual(idbRec.id, 'rmbh-unidades-v1');

const routeCoords = [[-44.0820, -19.9160], [-44.0780, -19.9160]];
const pctStart = sandbox.AzNexo.calcRouteProgressPercent(-19.9160, -44.0820, routeCoords);
const pctMid = sandbox.AzNexo.calcRouteProgressPercent(-19.9160, -44.0800, routeCoords);
const pctEnd = sandbox.AzNexo.calcRouteProgressPercent(-19.9160, -44.0780, routeCoords);
const pctOff = sandbox.AzNexo.calcRouteProgressPercent(-19.9180, -44.0800, routeCoords);
assert.strictEqual(pctStart.percent, 0);
assert.strictEqual(pctMid.percent, 50);
assert.strictEqual(pctEnd.percent, 100);
assert(pctOff.deviationM > 150, 'Expected deviation > 150m, got ' + pctOff.deviationM);

let nexoBriefing = null;
sandbox.AzRuntime.events.on('nexo:briefing_ready', d => { nexoBriefing = d; });
await sandbox.AzNexo.runCycle(routeCoords);
assert(nexoBriefing && nexoBriefing.value.route.active === true);
assert.strictEqual(nexoBriefing.value.packages.shardCount, 1);

// 7) AzNexos.native Lock-Screen QTH Android Capacitor mock plugin integration
const nativeCalls = [];
sandbox.Capacitor = {
  isNativePlatform: () => true,
  Plugins: {
    AzimuteNative: {
      startQthService: async p => { nativeCalls.push({ fn: 'start', ...p }); },
      updateLockScreenQth: async p => { nativeCalls.push({ fn: 'update', ...p }); },
      stopQthService: async () => { nativeCalls.push({ fn: 'stop' }); },
      startPilotOverlay: async p => { nativeCalls.push({ fn: 'ovlStart', ...p }); },
      updatePilotOverlayPosition: async p => { nativeCalls.push({ fn: 'ovlPos', ...p }); },
      stopPilotOverlay: async () => { nativeCalls.push({ fn: 'ovlStop' }); }
    }
  }
};
await sandbox.AzNexos.native.startQthService({ street: 'Av. Amazonas, nº 6455', suburb: 'Gameleira' });
await sandbox.AzNexos.native.updateLockScreenQth({ value: { fullAddress: 'Rua Platina, nº 580', suburb: 'Prado' } });
await sandbox.AzNexos.native.stopQthService();
assert.deepStrictEqual(nativeCalls.map(c => c.fn), ['start', 'update', 'stop']);
assert.strictEqual(nativeCalls[1].street, 'Rua Platina, nº 580');

const ovlRes = await sandbox.AzNexos.native.startPilotOverlay({
  roomCode: 'PMMG01',
  uid: 'pilot_01',
  lat: -19.9191,
  lng: -43.9386,
  pins: [{ id: 'p1', label: 'SUSPEITO', lat: -19.918, lng: -43.937 }]
});
assert.strictEqual(ovlRes.ok && ovlRes.native && ovlRes.pinsCount === 1, true);
assert.strictEqual(sandbox.AzNexos.native.isPilotOverlayActive(), true);
sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9201, longitude: -43.9395, accuracy: 8 }, 'ovl-test');
await sandbox.AzNexos.native.stopPilotOverlay();
assert.strictEqual(sandbox.AzNexos.native.isPilotOverlayActive(), false);
assert.deepStrictEqual(nativeCalls.slice(3).map(c => c.fn), ['ovlStart', 'ovlPos', 'ovlStop']);

// 8) AzDroneLiveRx isolated signaling & Opt-In guarantees
const emittedPkts = [];
sandbox.AzTac = {
  tac: { myId: 'op_self', myQra: 'OP-SELF', roomCode: 'PMMG01', roomJoined: true, rtcPeers: {} },
  broadcastPacket: p => { emittedPkts.push(p); return true; },
  showToast: () => {}
};
assert.strictEqual(sandbox.AzDroneLiveRx.MAX_P2P_VIEWERS, 3);
assert.strictEqual(sandbox.AzDroneLiveRx.MAX_P2P_BITRATE_BPS, 450000);
await sandbox.AzDroneLiveRx.handlePacket({
  kind: 'drone_live_meta',
  streamId: 'dlv_u1',
  broadcasterUid: 'pilot_1',
  broadcasterQra: 'AGUIA-01',
  mode: 'p2p',
  active: true
});
assert.strictEqual(sandbox.AzDroneLiveRx.getState().hasAvailableMeta, true);
assert.strictEqual(sandbox.AzDroneLiveRx.getState().watching, false, 'Opt-in: must NOT auto-watch before user clicks Assistir');
assert.strictEqual(Object.keys(sandbox.AzTac.tac.rtcPeers).length, 0, 'Drone video must stay isolated from audio PTT rtcPeers');
await sandbox.AzDroneLiveRx.handlePacket({ kind: 'drone_live_stop', streamId: 'dlv_u1', broadcasterUid: 'pilot_1' });
assert.strictEqual(sandbox.AzDroneLiveRx.getState().hasAvailableMeta, false);

const pubOk = await sandbox.AzDroneLiveRx.startBroadcast({ sourceType: 'url', streamMode: 'whep', url: 'https://relay.local/m3e/whep', label: 'M3E 01' });
assert.strictEqual(pubOk, true);
assert.strictEqual(emittedPkts.some(p => p.kind === 'drone_live_meta' && p.mode === 'whep'), true);
await sandbox.AzDroneLiveRx.stopBroadcast(true);
assert.strictEqual(emittedPkts.some(p => p.kind === 'drone_live_stop'), true);

// 9) AzKmlExport (KML 2.2 XML + binary PKZIP KMZ STORE)
const kmlSnap = {
  title: 'OP KML TEST',
  pins: [{ id: 'p1', label: 'BLOQUEIO & <ALFA>', type: 'gpe', colorHex: '#EF4444', lat: -19.9191, lng: -43.9386 }],
  breadcrumbs: [{ lat: -19.9191, lng: -43.9386 }, { lat: -19.9181, lng: -43.9376 }],
  droneTelemetry: { model: 'M3E', lat: -19.9188, lng: -43.9380, relAltM: 60, lrfTarget: { lat: -19.9201, lng: -43.9365 } }
};
const kmlStr = sandbox.AzKmlExport.buildTacticalKml(kmlSnap);
assert(kmlStr.includes('<Placemark>') && kmlStr.includes('&amp; &lt;ALFA&gt;') && kmlStr.includes('<LineString>'));
assert(kmlStr.includes('ALVO LRF DRONE'));
const kmzBytes = sandbox.AzKmlExport.buildKmzUint8(kmlStr);
assert.strictEqual(kmzBytes[0], 0x50); // 'P'
assert.strictEqual(kmzBytes[1], 0x4b); // 'K'
assert.strictEqual(kmzBytes[2], 0x03);
assert.strictEqual(kmzBytes[3], 0x04);
assert(Buffer.from(kmzBytes).toString('utf8').includes('doc.kml'));

// 10) AzIdb 3-layer offline QTH spatial numeral cache & linear street interpolation
await sandbox.AzIdb.recordOverpassAddressElements([
  { type: 'node', lat: -19.91900, lon: -43.93800, tags: { 'addr:housenumber': '100', 'addr:street': 'Rua da Bahia' } },
  { type: 'node', lat: -19.91900, lon: -43.93700, tags: { 'addr:housenumber': '200', 'addr:street': 'Rua da Bahia' } }
], 'Rua da Bahia', 'Lourdes', 'BH');
const offExact = await sandbox.AzIdb.lookupOfflineQth(-19.91902, -43.93802);
assert.strictEqual(offExact.numberKind, 'exact');
assert.strictEqual(offExact.number, '100');
const offInterp = await sandbox.AzIdb.lookupOfflineQth(-19.91900, -43.93730);
// distance from lon -43.93800 (100) to -43.93700 (200): mid -43.93730 is ~70m from a and 31m from b (>60m from both? wait: -43.93730 to -43.93700 is ~31m which triggers <=60m exact!)
// Use wider block span (~160m) to guarantee midpoint is >60m from both ends and hits Camada 2 interpolation cleanly!
await sandbox.AzIdb.recordAddressSample({ lat: -19.92100, lon: -43.94200, street: 'Av. Amazonas', number: '400', suburb: 'Centro', city: 'BH' });
await sandbox.AzIdb.recordAddressSample({ lat: -19.92100, lon: -43.94040, street: 'Av. Amazonas', number: '600', suburb: 'Centro', city: 'BH' });
const offInterpolated = await sandbox.AzIdb.lookupOfflineQth(-19.92100, -43.94120);
assert.strictEqual(offInterpolated.numberKind, 'estimated');
assert.strictEqual(offInterpolated.source, 'idb-numeral-interpolated');
assert(Number(offInterpolated.number) >= 480 && Number(offInterpolated.number) <= 520, 'Expected ~500, got ' + offInterpolated.number);
const unifiedFromIdb = sandbox.AzContracts.formatUnifiedQthDisplay({
  street: offInterpolated.street,
  number: offInterpolated.number,
  suburb: offInterpolated.suburb,
  city: offInterpolated.city
});
assert.strictEqual(unifiedFromIdb, `Av. Amazonas, ${offInterpolated.number} • Centro - BH`);

const statsBeforeClear = await sandbox.AzIdb.getStats();
assert(statsBeforeClear.total >= 1 && statsBeforeClear.addressSamples >= 2, 'Expected populated AzIdb stats before clear');
await sandbox.AzIdb.clearAll();
const statsAfterClear = await sandbox.AzIdb.getStats();
assert.strictEqual(statsAfterClear.total, 0, 'Expected AzIdb total === 0 after clearAll()');
assert.strictEqual(statsAfterClear.addressSamples, 0, 'Expected addressSamples === 0 after clearAll()');
assert.strictEqual(await sandbox.AzIdb.lookupOfflineQth(-19.92100, -43.94120), null, 'Expected null QTH after clearAll()');

// 11) AzShakeAction 3x chop-chop detector -> Hospital Reference Route + toggleable settings
const shakeRoutes = [];
sandbox.evaluateAzimuteHospitalRanking = () => ({ indicated: { nome: 'Hospital João XXIII', lat: -19.9242, lon: -43.9317 } });
sandbox.AzTac.generateRouteToTarget = (lat, lon, label) => { shakeRoutes.push({ lat, lon, label }); };
sandbox.AzShakeAction.resetDetector();
sandbox.AzShakeAction.setConfig({ enabled: true, mode: 'hospital' });
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18, 0, 0, 10000, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18, 0, 0, 10050, true), false, 'Debounce < 140ms must not double count');
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18, 0, 0, 10220, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18, 0, 0, 10440, true), true, 'Third shake within 1.5s must trigger');
await new Promise(r => setTimeout(r, 20));
assert.strictEqual(shakeRoutes.length, 1);
assert.strictEqual(shakeRoutes[0].label, 'Hospital João XXIII');
sandbox.AzShakeAction.resetDetector();
sandbox.AzShakeAction.setConfig({ enabled: false, mode: 'off' });
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(20, 0, 0, 20000, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(20, 0, 0, 20220, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(20, 0, 0, 20440, true), false, 'Disabled mode must suppress triggers');

// 12) Android native P2 Headset PTT & Expanded Street-First QTH Lockscreen checks
const mainActJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java'), 'utf8');
assert(mainActJava.includes('KEYCODE_HEADSETHOOK') && mainActJava.includes('MediaSession') && mainActJava.includes('az:hardware-ptt'));
const qthSvcJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteQthService.java'), 'utf8');
assert(
  qthSvcJava.includes('RelativeSizeSpan') &&
  qthSvcJava.includes('.setContentTitle(street)') &&
  qthSvcJava.includes('.setBigContentTitle(street)') &&
  qthSvcJava.includes('FOREGROUND_SERVICE_IMMEDIATE') &&
  !qthSvcJava.includes('Bairro: ') &&
  !qthSvcJava.includes('"QTH:') &&
  qthSvcJava.includes('IMPORTANCE_HIGH')
);

// 13) DESLOCAMENTO additive trip planner (BH -> Juiz de Fora offline + NEXO + NEXO VOZ)
const prevVoiceTactical = sandbox.AzVoiceTactical;
const spokenLines = [];
sandbox.AzVoiceTactical = { speakTts: txt => spokenLines.push(txt) };
const deslocPlan = await sandbox.AzDeslocamento.planTrip({ origin: 'Belo Horizonte', dest: 'Juiz de Fora', kmPerLiter: 10, forceOffline: true });
assert.strictEqual(deslocPlan.ok, true);
assert(deslocPlan.plan.value.routes.length >= 2, 'Expected primary + alternative routes');
assert(deslocPlan.plan.value.routes[0].distanceKm > 200, 'Expected ~260 km BH -> JF route');
assert(deslocPlan.plan.value.tollHints.some(h => h.includes('BR-040')), 'Expected BR-040 toll advisory');
assert(deslocPlan.plan.value.stops.length >= 1, 'Expected recommended stopover for >150 km trip');
await sandbox.AzDeslocamento.startActiveTrip(0);
assert(spokenLines.some(l => l.includes('Deslocamento iniciado para Juiz de Fora')));
const midFixLat = (-19.9191 + -21.7642) / 2;
const midFixLon = (-43.9386 + -43.3503) / 2;
const prog = sandbox.AzDeslocamento.updateTripProgressFromFix({ lat: midFixLat, lng: midFixLon });
assert(prog && prog.percent >= 45 && prog.percent <= 55, 'Expected ~50% midpoint progress, got ' + JSON.stringify(prog));
sandbox.AzDeslocamento.stopActiveTrip();
sandbox.AzVoiceTactical = prevVoiceTactical;

// 14) NEXO WEB (ENTREGA 1): Prompt Bridge, JSON+Text parser, Dupla Analise & Scoped History
let nexoMissionEv = null;
sandbox.AzRuntime.events.on('nexo:mission_ready', d => { nexoMissionEv = d; });
const promptJf = sandbox.AzNexoCentral.buildResearchPrompt({
  city: 'Juiz de Fora, MG',
  lat: -21.7642,
  lon: -43.3503,
  objective: 'deslocamento',
  provider: 'dupla',
  weatherLabel: '22 C | Vento 8 km/h'
});
assert(promptJf.includes('Juiz de Fora, MG') && promptJf.includes('IBGE') && promptJf.includes('INMET') && promptJf.includes('ANATEL'));
assert(promptJf.includes('IA nao substitui fonte verificavel'));

const rawChatGptJson = [
  'Resumo estruturado segue abaixo:',
  '```json',
  JSON.stringify({
    resumo: 'Corredor pela BR-040 com terreno serrano e apoio medico central.',
    territorio: ['Vale do Rio Paraibuna e acessos pela BR-040 km 790'],
    clima: ['Temperatura amena 22 C com possibilidade de garoa na serra'],
    apoio: ['HPS Juiz de Fora e UPA Norte', 'Posto KM 782 BR-040'],
    eventos: ['Sem grandes bloqueios oficiais confirmados no periodo'],
    conectividade: ['Cobertura 4G/5G TIM, Vivo e Claro na area urbana; sombra em trechos de serra'],
    fontes: ['IBGE', 'INMET', 'ANATEL', 'https://www.ibge.gov.br/cidades-e-estados/mg/juiz-de-fora.html'],
    pendentes: ['Confirmar obras na BR-040 com concessionaria antes da partida'],
    pontos: [{ nome: 'HPS Juiz de Fora', lat: -21.7611, lon: -43.3489, categoria: 'apoio' }]
  }),
  '```'
].join('\n');

const rawGeminiText = [
  '# Territorio e Acessos',
  '- Rio Paraibuna cruza o setor central e rodovia BR-040 apresenta 265 km a partir de BH.',
  '# Meteorologia e Risco',
  '- Vento moderado de 14 km/h e 18 C na madrugada (INMET).',
  '# Conectividade Movel',
  '- Sombra parcial em serra entre Santos Dumont e Juiz de Fora.',
  '# Fontes e Referencias',
  '- INMET e OpenStreetMap https://portal.inmet.gov.br/',
  'Coordenada de referencia -21.7642, -43.3503'
].join('\n');

const missionJf = await sandbox.AzNexoCentral.consolidateMission({
  city: 'Juiz de Fora, MG',
  objective: 'deslocamento',
  provider: 'dupla',
  rawA: rawChatGptJson,
  rawB: rawGeminiText,
  weather: { ok: true, offline: false, label: '22 C | Umid. 60% | Vento 8 km/h', source: 'Open-Meteo' }
});
assert.strictEqual(missionJf.city, 'Juiz de Fora, MG');
assert.strictEqual(missionJf.comparison.compared, true);
assert(missionJf.comparison.consensos.length >= 2, 'Expected consensus detection in dual analysis');
assert(missionJf.pins.some(p => p.nome === 'HPS Juiz de Fora'), 'Expected parsed JSON POI pin');
assert(missionJf.pins.some(p => Math.abs(p.lat - (-21.7642)) < 0.001), 'Expected regex coordinate extraction from text');
assert(nexoMissionEv && nexoMissionEv.value && nexoMissionEv.value.id === missionJf.id, 'Expected nexo:mission_ready event');
assert.strictEqual(sandbox.AzNexoCentral.listMissions().length, 1);

// 15) P2 Headset PTT guard: printable keyboard keys ('u'/'o'/'v') must NEVER trigger PTT
const gcCode = fs.readFileSync(path.join(wwwDir, 'js/modules/group-comms.js'), 'utf8');
assert(gcCode.includes('if (k.length === 1)'), 'Missing single-character keyboard PTT block');
const keyListeners = {};
const gcSandbox = {
  console, Date, Math, Number, String, Array, Object, Set, Map, JSON, Promise,
  setTimeout, clearTimeout, setInterval: () => 0, clearInterval: () => {},
  fetch: () => Promise.resolve({ ok: false, json: async () => [] }),
  onClick: () => {},
  showView: () => {},
  addEventListener: () => {},
  localStorage: makeStorage(),
  navigator: {},
  document: {
    body: { classList: { contains: () => true } },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => { (keyListeners[ev] = keyListeners[ev] || []).push(fn); }
  },
  AzTac: {
    tac: { roomCode: 'SALA-TESTE', myQra: '', isRecordingPtt: false, pttMode: 'hold', voiceList: [], terrainTraces: [], maps: [] },
    onClick: () => {},
    showToast: () => {},
    getColorHex: () => '#C5A869',
    isMapTabVisible: () => true,
    playTone: () => {},
    unlockAudioOutput: () => {},
    scanAndCaptureExistingMaps: () => {},
    syncPenDockUi: () => {},
    syncSinglePttMode: () => {},
    renderTerrainTracesOnMaps: () => {},
    connectLiveRoom: () => {},
    monitorGps: () => {},
    updateHud: () => {},
    startSelectedPtt: () => { gcSandbox.AzTac.tac.isRecordingPtt = true; return Promise.resolve(true); },
    stopSelectedPtt: () => { gcSandbox.AzTac.tac.isRecordingPtt = false; return Promise.resolve(true); },
    toggleSelectedPtt: () => { gcSandbox.AzTac.tac.isRecordingPtt = !gcSandbox.AzTac.tac.isRecordingPtt; }
  }
};
gcSandbox.window = gcSandbox;
vm.createContext(gcSandbox);
vm.runInContext(gcCode, gcSandbox, { filename: 'www/js/modules/group-comms.js' });
assert.strictEqual(gcSandbox.AzPttBridge.isP2HeadsetKeyEvent({ key: 'u', code: 'KeyU', keyCode: 85 }), false);
assert.strictEqual(gcSandbox.AzPttBridge.isP2HeadsetKeyEvent({ key: 'U', code: 'KeyU', keyCode: 85 }), false);
assert.strictEqual(gcSandbox.AzPttBridge.isP2HeadsetKeyEvent({ key: 'Unidentified', code: '', keyCode: 85 }), true);
assert.strictEqual(gcSandbox.AzPttBridge.isP2HeadsetKeyEvent({ key: 'HeadsetHook', code: '', keyCode: 79 }), true);
for (const fn of (keyListeners.keydown || [])) {
  fn({ key: 'u', code: 'KeyU', keyCode: 85, which: 85, preventDefault() {} });
  fn({ key: 'U', code: 'KeyU', keyCode: 85, which: 85, preventDefault() {} });
  fn({ key: 'o', code: 'KeyO', keyCode: 79, which: 79, preventDefault() {} });
  fn({ key: 'v', code: 'KeyV', keyCode: 86, which: 86, preventDefault() {} });
}
assert.strictEqual(gcSandbox.AzTac.tac.isRecordingPtt, false, 'Typing letters u/U/o/v must NEVER toggle PTT');
for (const fn of (keyListeners.keydown || [])) {
  fn({ key: 'HeadsetHook', code: '', keyCode: 79, which: 79, preventDefault() {} });
}
assert.strictEqual(gcSandbox.AzTac.tac.isRecordingPtt, true, 'Real HeadsetHook key MUST trigger hardware PTT');
gcSandbox.AzTac.stopSelectedPtt();

// 16) GPS Kalman + Deadband stationary lock (Anti-Drift without blocking compass spin)
const kf = sandbox.AzGpsFilter.createStationaryKalmanFilter({ minMoveM: 5.0, minSpeedKmh: 1.2, highAccGateM: 20.0 });
const k0 = kf.processFix({ lat: -19.91910, lon: -43.93860, accuracy: 12, speed: 0, ts: 1000 });
assert.strictEqual(k0.moved, true);
// 2.8m jitter at speed 0.2 m/s must stay anchored & suppress GPS course
const kJitter = kf.processFix({ lat: -19.919125, lon: -43.93860, accuracy: 18, speed: 0.2, ts: 3000 });
assert.strictEqual(kJitter.moved, false);
assert.strictEqual(kJitter.stationaryLocked, true);
assert.strictEqual(kJitter.suppressCourse, true);
assert.strictEqual(kJitter.lat, -19.91910);
// High inaccuracy drift (accuracy 36m, 11m swing, speed 0.1 m/s) stays locked
const kNoisy = kf.processFix({ lat: -19.91920, lon: -43.93860, accuracy: 36, speed: 0.1, ts: 5000 });
assert.strictEqual(kNoisy.moved, false);
// Real walking movement (> 15m, speed 1.8 m/s) unlocks cleanly via Kalman
const kWalk = kf.processFix({ lat: -19.91932, lon: -43.93860, accuracy: 8, speed: 1.8, ts: 7000 });
assert.strictEqual(kWalk.moved, true);
assert.strictEqual(kWalk.stationaryLocked, false);
// Manual recenter force bypasses deadband even < 5m
const kForce = kf.processFix({ lat: -19.91933, lon: -43.93861, accuracy: 14, speed: 0, force: true, ts: 8000 });
assert.strictEqual(kForce.moved, true);

// 17) Native Android Edge-to-Edge, DND, QTH Lockscreen v2 & Multi-platform Nav URL checks
assert(mainActJava.includes('LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES') && mainActJava.includes('WindowInsetsControllerCompat') && mainActJava.includes('INTERRUPTION_FILTER_ALARMS') && mainActJava.includes('shouldOverrideUrlLoading'));
assert(qthSvcJava.includes('azimute_qth_live_v3') && qthSvcJava.includes('IMPORTANCE_HIGH') && qthSvcJava.includes('setBypassDnd(true)') && qthSvcJava.includes('Geocoder'));
const savedUaNavUrl = sandbox.navigator.userAgent;
sandbox.navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)';
assert(sandbox.azBuildExternalNavUrl(-19.9242, -43.9317, 'HPS Joao XXIII').startsWith('maps://?daddr=-19.924200,-43.931700'));
sandbox.navigator.userAgent = 'Mozilla/5.0 (Linux; Android 14; Pixel 8)';
assert(sandbox.azBuildExternalNavUrl(-19.9242, -43.9317, 'HPS Joao XXIII').startsWith('google.navigation:q=-19.924200,-43.931700'));
sandbox.navigator.userAgent = savedUaNavUrl;

// 18) NEXO Catalog, Orchestrator, Copilot Toggle & Dynamic Voice Cloning Config + Sentence Fallback
const catHits = sandbox.AzCatalog.findTools('mapa dos estadios mineirao');
assert(catHits.length >= 1 && catHits[0].id === 'estadios', 'Catalog must rank estadios first');
let openedView = '';
sandbox.showView = v => { openedView = v; };
assert.strictEqual(sandbox.AzCatalog.openToolById('estadios'), true);
assert.strictEqual(openedView, 'estadios');

const orchCatalog = await sandbox.AzNexoOrchestrator.interpretAndExecute('Onde fica o mapa dos estadios?');
assert.strictEqual(orchCatalog.intent, 'catalog_help');
assert(orchCatalog.confirmed.some(c => c.includes('Unidades')), 'Catalog help must cite Unidades');

const orchTrip = await sandbox.AzNexoOrchestrator.interpretAndExecute('Vou viajar para Juiz de Fora');
assert.strictEqual(orchTrip.intent, 'deslocamento');
assert(orchTrip.confirmed.some(c => c.includes('km')), 'Deslocamento intent must calculate trip distance');

const orchHosp = await sandbox.AzNexoOrchestrator.interpretAndExecute('Preciso de hospital agora');
assert.strictEqual(orchHosp.intent, 'hospital');

assert.strictEqual(sandbox.AzNexoOrchestrator.isCopilotEnabled(), true, 'Compact Meta-AI orb should default ON');
assert.strictEqual(sandbox.AzNexoOrchestrator.setCopilotEnabled(false), false);
assert.strictEqual(sandbox.AzNexoOrchestrator.setCopilotEnabled(true), true);

// 19) AzNexoAi Direct API Bridge (Gemini, OpenAI TTS, ElevenLabs 21s voice cloning) & Map Font Guard
sandbox.AzNexoAi.saveConfig({ geminiKey: 'AIza' + 'Test123', elevenKey: 'elTest123', openaiKey: 'sk' + 'Test123', openaiTtsVoice: 'onyx' });
assert.strictEqual(sandbox.AzNexoAi.getActiveBrainProvider(), 'gemini');
const parsedAiAct = sandbox.AzNexoAi.parseActionsFromReply('Abrindo os estadios agora. [AZ_ACTION:estadios]');
assert.strictEqual(parsedAiAct.cleanText, 'Abrindo os estadios agora.');
assert.strictEqual(parsedAiAct.actions[0].toolId, 'estadios');

sandbox.fetch = async (url) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    return {
      ok: true,
      json: async () => ({ candidates: [{ content: { parts: [{ text: 'Pode ir direto para o Mineirao. [AZ_ACTION:estadios]' }] } }] })
    };
  }
  if (String(url).includes('api.elevenlabs.io/v1/voices/add')) {
    return { ok: true, json: async () => ({ voice_id: 'el_voice_21s_ok' }) };
  }
  if (String(url).includes('api.elevenlabs.io/v1/text-to-speech/el_voice_21s_ok')) {
    return { ok: true, blob: async () => new Blob([new Uint8Array(512).fill(77)], { type: 'audio/mpeg' }) };
  }
  return { ok: false, status: 503 };
};

const aiOrchRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Abrir Mineirao');
assert.strictEqual(aiOrchRes.intent, 'ai_chat');
assert(String(aiOrchRes.providerLabel || '').startsWith('Gemini'), 'Expected Gemini provider label, got: ' + aiOrchRes.providerLabel);
assert.strictEqual(aiOrchRes.actions[0].toolId, 'estadios');

const elClone = await sandbox.AzNexoAi.cloneVoiceInElevenLabs('data:audio/mpeg;base64,SUQzAw==', 'voz_21s.mp3');
assert.strictEqual(elClone.ok, true);
assert.strictEqual(elClone.voiceId, 'el_voice_21s_ok');
assert.strictEqual(sandbox.AzNexoAi.getActiveVoiceProvider(), 'elevenlabs');
const neuralAudio = await sandbox.AzNexoAi.synthesizeNeuralSentenceBlobUrl('QTH confirmado.', {});
assert(neuralAudio && neuralAudio.engine === 'elevenlabs' && neuralAudio.url);
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: '', openaiKey: '', groqKey: '', elevenKey: '', elevenVoiceId: '' });

// Regression: serialized offline action buttons ("IA Opcional" & "Rota Hospital Agora") must keep actionId across JSON round-trip
sandbox.AzNexoOrchestrator.clearConversationLog();
const noKeyRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Me conte uma curiosidade sobre astronomia');
assert.strictEqual(noKeyRes.intent, 'local_assist');
const connectAct = noKeyRes.actions.find(a => a.actionId === 'connect_ai');
assert(connectAct, 'Expected optional connect_ai action on local_assist');
sandbox.AzNexoOrchestrator.saveConversationEntry(noKeyRes);
const storedAfterNoKey = sandbox.AzNexoOrchestrator.loadConversationLog();
const savedConnectAct = storedAfterNoKey[storedAfterNoKey.length - 1].actions.find(a => a.actionId === 'connect_ai');
assert.strictEqual(savedConnectAct.actionId, 'connect_ai');
assert.strictEqual(typeof savedConnectAct.run, 'undefined', 'localStorage JSON serialization strips function closures');
let routedCfgView = '';
let configTabUnhidden = false;
let scrolledAiPanel = false;
const mockAiPanel = {
  classList: { contains: () => false, add: () => {}, remove: () => {}, toggle: () => {} },
  scrollIntoView: () => { scrolledAiPanel = true; }
};
const mockConfigTabPanel = {
  classList: {
    contains: () => true,
    add: () => {},
    remove: cls => { if (cls === 'hidden') configTabUnhidden = true; },
    toggle: (cls, force) => { if (cls === 'hidden' && force === false) configTabUnhidden = true; }
  }
};
const prevShowView766 = sandbox.showView;
sandbox.showView = v => { routedCfgView = v; };
sandbox.document = {
  getElementById: id => (id === 'nexoAiConfigPanel' ? mockAiPanel : (id === 'azNomadPane_config' ? mockConfigTabPanel : null)),
  querySelectorAll: () => []
};
await sandbox.AzNexoOrchestrator.executeActionObj(savedConnectAct);
assert.strictEqual(routedCfgView, 'nexo', 'Clicking persisted AI config action must navigate to NOMAD (nexo)');
assert.strictEqual(configTabUnhidden, true, 'Clicking persisted AI config action must unhide #azNomadPane_config');
assert.strictEqual(scrolledAiPanel, true, 'Must scroll #nexoAiConfigPanel into view');
delete sandbox.document;
if (prevShowView766 === undefined) delete sandbox.showView; else sandbox.showView = prevShowView766;
sandbox.AzNexoOrchestrator.clearConversationLog();

// 19b) Gemini AQ. header, 503/404 fallback + model cache, dynamic discovery, auto failover to ChatGPT, and explicit ai_error reporting
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: 'Chave: AQ.Ab8TestAuthKey99', openaiKey: 'sk-test-oai', groqKey: '' });
assert.strictEqual(sandbox.AzNexoAi.loadConfig().geminiKey, 'AQ.Ab8TestAuthKey99', 'cleanApiKey must extract AQ. token if label text pasted');
let sawXGoogHeader = false;
const gemUrlsCalled = [];
sandbox.fetch = async (url, init) => {
  const hdrs = (init && init.headers) || {};
  gemUrlsCalled.push(String(url));
  if (String(url).includes('gemini-flash-lite-latest') && hdrs['x-goog-api-key'] === 'AQ.Ab8TestAuthKey99') {
    sawXGoogHeader = true;
    return { ok: false, status: 503, json: async () => ({ error: { message: 'High demand 503' } }) };
  }
  if (String(url).includes('gemini-3.5-flash-lite') && hdrs['x-goog-api-key'] === 'AQ.Ab8TestAuthKey99') {
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Bom dia, senhor. Gemini 3.5 Lite pronto.' }] } }] }) };
  }
  return { ok: false, status: 404, json: async () => ({ error: { message: 'Model not found' } }) };
};
const gemFallbackRes = await sandbox.AzNexoAi.askAi({ prompt: 'Bom dia' });
assert.strictEqual(sawXGoogHeader, true, 'Gemini request must send AQ. key in x-goog-api-key header');
assert.strictEqual(gemFallbackRes.ok, true);
assert.strictEqual(gemFallbackRes.providerLabel, 'Gemini 3.5 Lite');
gemUrlsCalled.length = 0;
const gemCachedRes = await sandbox.AzNexoAi.askAi({ prompt: 'Confirmar QTH' });
assert.strictEqual(gemCachedRes.ok, true);
assert.strictEqual(gemUrlsCalled.length, 1, 'Working Gemini model must be cached for 1-hop fast follow-up calls');
assert(gemUrlsCalled[0].includes('gemini-3.5-flash-lite'));

sandbox.AzNexoAi.saveConfig({ geminiKey: 'AQ.Ab8DynDiscoveryKey' });
sandbox.fetch = async (url) => {
  if (String(url).includes('/v1beta/models?pageSize=')) {
    return { ok: true, json: async () => ({ models: [{ name: 'models/gemini-4.2-flash', supportedGenerationMethods: ['generateContent'] }] }) };
  }
  if (String(url).includes('gemini-4.2-flash:generateContent')) {
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Descoberto dinamicamente OK.' }] } }] }) };
  }
  return { ok: false, status: 404, json: async () => ({ error: { message: 'This model is no longer available' } }) };
};
const gemDynRes = await sandbox.AzNexoAi.askAi({ prompt: 'Teste descoberta dinamica' });
assert.strictEqual(gemDynRes.ok, true);
assert.strictEqual(gemDynRes.providerLabel, 'Gemini 4.2');
sandbox.AzNexoAi.saveConfig({ geminiKey: 'AQ.Ab8TestAuthKey99' });

sandbox.fetch = async (url) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    return { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) };
  }
  if (String(url).includes('api.openai.com/v1/chat/completions')) {
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'Bom dia via ChatGPT failover.' } }] }) };
  }
  return { ok: false, status: 500 };
};
const failoverOai = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual a altura do Pico da Bandeira?');
assert.strictEqual(failoverOai.intent, 'ai_chat');
assert(failoverOai.replyText.includes('ChatGPT failover'), 'auto provider must fail over to ChatGPT when Gemini rejects key');

sandbox.fetch = async (url) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    return { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) };
  }
  if (String(url).includes('api.openai.com/v1/chat/completions')) {
    return { ok: false, status: 429, json: async () => ({ error: { message: 'You exceeded your current quota' } }) };
  }
  return { ok: false, status: 500 };
};
const allFailOrch = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual a altura do Pico da Bandeira?');
assert.strictEqual(allFailOrch.intent, 'ai_error', 'Failed AI keys must surface explicit ai_error instead of lying local catalog');
assert(allFailOrch.replyText.includes('Gemini:') && allFailOrch.replyText.includes('Sem credito na API OpenAI'), 'ai_error must explain both failures');
assert.strictEqual(allFailOrch.actions[0].actionId, 'connect_ai');
const diagRes = await sandbox.AzNexoAi.testConnections();
assert.strictEqual(diagRes.results.length, 2);
assert.strictEqual(diagRes.results[0].ok, false);
assert.strictEqual(diagRes.results[1].ok, false);
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: '', openaiKey: '', groqKey: '', elevenKey: '', elevenVoiceId: '' });

assert.strictEqual(sandbox.AzVoiceTactical.version, '3.2.0');
assert(sandbox.AzVoiceTactical.getCloneConfig().endpointUrl.startsWith('https://'), 'Internal default Hugging Face cloud endpoint must be configured silently');
const cloneCfg = sandbox.AzVoiceTactical.setCloneConfig({ enabled: false, endpointUrl: 'https://example-space.hf.space/tts', autoNexo: true });
assert.strictEqual(cloneCfg.enabled, false);
assert.strictEqual(sandbox.AzVoiceTactical.getCloneConfig().endpointUrl, 'https://example-space.hf.space/tts');
const sampleSaved = await sandbox.AzVoiceTactical.saveVoiceSampleFile('data:audio/mpeg;base64,SUQzAwABAg==', 'AUDIO_21S.mp3');
assert(sampleSaved && sampleSaved.sampleName === 'AUDIO_21S.mp3' && sampleSaved.enabled === true, 'Attaching voice file must persist metadata and auto-enable personalized voice');
const sampleLoaded = await sandbox.AzVoiceTactical.getSavedVoiceSample();
assert(sampleLoaded && sampleLoaded.dataUrl.startsWith('data:audio/mpeg;base64,'));
// Force local calibrated TTS fallback (without server) and silent sentence-streaming fallback when endpoint unreachable
sandbox.AzVoiceTactical.setCloneConfig({ enabled: false });
spokenTexts.length = 0;
await sandbox.AzVoiceTactical.speakDynamic('Atencao patrulha. Rota livre.');
assert.strictEqual(spokenTexts.length, 1, 'speakDynamic local fallback must speak text');
sandbox.fetch = async () => ({ ok: false, status: 503 });
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://example-space.hf.space/tts' });
spokenTexts.length = 0;
await sandbox.AzVoiceTactical.speakDynamic('Atencao patrulha. Rota livre.');
assert.strictEqual(spokenTexts.length, 1, 'speakDynamic offline neural fallback must speak entire response in one native engine without mixing');

// Regression: never mix neural TTS + robotic speechSynthesis mid-speech when block 2 fails during pre-buffer
const longTwoBlockSpeech = [
  'Corredor principal pela rodovia BR-381 em Teofilo Otoni com previsao meteorologica favoravel no trecho completo.',
  'Pontos de apoio cadastrados no trajeto e rotas pelo Google Maps, Waze ou roteamento tatico do AZIMUTE prontos.'
].join(' ');
let neuralAudioPlayCount = 0;
sandbox.Audio = function (u) {
  this.src = u;
  this.onended = null;
  this.play = () => {
    neuralAudioPlayCount += 1;
    setTimeout(() => { if (this.onended) this.onended(); }, 0);
    return Promise.resolve();
  };
  this.pause = () => {};
};
let blockCallIdx = 0;
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://example-space.hf.space/tts' });
sandbox.fetch = async (url) => {
  if (String(url).includes('/tts')) {
    blockCallIdx += 1;
    if (blockCallIdx === 1) {
      return { ok: true, blob: async () => new Blob([new Uint8Array(600).fill(7)], { type: 'audio/wav' }) };
    }
    return { ok: false, status: 504 };
  }
  return { ok: false, status: 404 };
};
spokenTexts.length = 0;
neuralAudioPlayCount = 0;
await sandbox.AzVoiceTactical.speakDynamic(longTwoBlockSpeech);
assert.strictEqual(neuralAudioPlayCount, 1, 'Healthy block 0 plays immediately and partial block failure never invokes robotic speechSynthesis mid-speech');
assert.strictEqual(spokenTexts.length, 0, 'Partial block failure after neural block 0 must never mix in robotic speechSynthesis');

// When all blocks succeed via neural voice clone, every block plays sequentially on the same neural engine
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://example-space.hf.space/tts' });
sandbox.fetch = async (url) => {
  if (String(url).includes('/tts')) {
    return { ok: true, blob: async () => new Blob([new Uint8Array(600).fill(9)], { type: 'audio/wav' }) };
  }
  return { ok: false, status: 404 };
};
spokenTexts.length = 0;
neuralAudioPlayCount = 0;
await sandbox.AzVoiceTactical.speakDynamic(longTwoBlockSpeech + ' Missao pronta.');
assert(neuralAudioPlayCount >= 2, 'Multi-block response with healthy neural endpoint must pre-buffer and play every block on the same neural engine');
assert.strictEqual(spokenTexts.length, 0, 'Healthy multi-block neural playback must never touch native speechSynthesis');
delete sandbox.Audio;
// Verify instant offline sprite playback when AUDIO JARVIS 21 FALAS.mp3 is available via IndexedDB
let spritePlayedOffset = null;
sandbox.AudioContext = function () {
  this.state = 'running';
  this.destination = {};
  this.resume = async () => {};
  this.decodeAudioData = async () => ({ duration: 60.0 });
  this.createGain = () => ({ gain: { value: 1 }, connect: () => {} });
  this.createBufferSource = () => {
    const srcObj = {
      buffer: null,
      _srcOnEnded: null,
      connect: () => {},
      stop: () => {},
      start: (_w, off) => {
        spritePlayedOffset = off;
        setTimeout(() => { if (typeof srcObj._srcOnEnded === 'function') srcObj._srcOnEnded(); }, 0);
      },
      set onended(fn) { srcObj._srcOnEnded = fn; }
    };
    return srcObj;
  };
};
await sandbox.AzVoiceTactical.saveVoiceSampleFile('data:audio/mpeg;base64,SUQzAwABAg==', 'AUDIO JARVIS 21 FALAS.mp3');
spokenTexts.length = 0;
const playedOfflineClip = await sandbox.AzVoiceTactical.speakDynamic('Drone no ar. Iniciando reconhecimento.', { clipKey: 'recon_start' });
assert.strictEqual(playedOfflineClip, true);
assert.strictEqual(spritePlayedOffset, 0, 'Offline AUDIO JARVIS 21 FALAS.mp3 sprite must play instantly without TTS/server');
assert.strictEqual(spokenTexts.length, 0, 'Offline sprite playback should not fall back to robotic TTS when MP3 buffer decodes');
delete sandbox.AudioContext;
await sandbox.AzVoiceTactical.clearVoiceProfile();
const clearedSample = await sandbox.AzVoiceTactical.getSavedVoiceSample();
assert(!clearedSample || clearedSample.cleared === true || !clearedSample.dataUrl, 'Cleared voice profile must remove audio data');

// 20) Free Gemini TTS fallback (PCM L16->WAV) + single-block AI voice + localhost voice clone priority
sandbox.AzNexoAi.saveConfig({ geminiKey: 'AQ.Ab8VoiceTtsTest', openaiKey: '', elevenKey: '', elevenVoiceId: '' });
assert.strictEqual(sandbox.AzNexoAi.getActiveVoiceProvider(), 'gemini_tts');
let gemTtsFetchCalls = 0;
const capturedTtsBlobs = [];
sandbox.URL = {
  createObjectURL: (b) => { capturedTtsBlobs.push(b); return URL.createObjectURL(b); },
  revokeObjectURL: (u) => URL.revokeObjectURL(u)
};
sandbox.fetch = async (url) => {
  if (String(url).includes('gemini-2.5-flash-preview-tts:generateContent')) {
    gemTtsFetchCalls += 1;
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: { parts: [{ inlineData: { mimeType: 'audio/L16;codec=pcm;rate=24000', data: Buffer.alloc(400, 1).toString('base64') } }] }
        }]
      })
    };
  }
  return { ok: false, status: 404 };
};
const gemTtsAudio = await sandbox.AzNexoAi.synthesizeNeuralSentenceBlobUrl('QTH confirmado.', {});
assert(gemTtsAudio && gemTtsAudio.engine === 'gemini_tts' && gemTtsAudio.url);
assert(capturedTtsBlobs.length === 1 && capturedTtsBlobs[0].type === 'audio/wav', 'Gemini raw L16 PCM must be wrapped into audio/wav');
const wavBytes = new Uint8Array(await capturedTtsBlobs[0].arrayBuffer());
assert.strictEqual(String.fromCharCode(wavBytes[0], wavBytes[1], wavBytes[2], wavBytes[3]), 'RIFF');
assert.strictEqual(String.fromCharCode(wavBytes[8], wavBytes[9], wavBytes[10], wavBytes[11]), 'WAVE');
assert.strictEqual(wavBytes.byteLength, 44 + 400, 'RIFF/WAVE header (44B) + PCM payload must match exact size');

// Long reply (~398 chars) with active Gemini TTS must slice first short clause for <3s first audio + parallel rest without robotic mix
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://2cia-azimute-nexo-voice.hf.space/tts' });
gemTtsFetchCalls = 0;
spokenTexts.length = 0;
let gemPlayCount = 0;
sandbox.Audio = function (u) {
  this.src = u;
  this.onended = null;
  this.play = () => { gemPlayCount += 1; setTimeout(() => { if (this.onended) this.onended(); }, 0); return Promise.resolve(); };
  this.pause = () => {};
};
const longGeminiReply = 'Sistemas ativos no vale do aco. Corredor principal pela BR-381 com trezentos e vinte quilometros e cinco unidades de apoio prontas para despacho imediato. Siga pela faixa leste mantendo acompanhamento meteorologico no percurso completo ate o destino operacional cadastrado.';
await sandbox.AzVoiceTactical.speakDynamic(longGeminiReply);
assert(gemTtsFetchCalls >= 2, 'Long Gemini TTS reply must slice compact first clause for fast time-to-first-audio');
assert.strictEqual(gemPlayCount, gemTtsFetchCalls);
assert.strictEqual(spokenTexts.length, 0, 'Long Gemini TTS reply must never drop into robotic speechSynthesis');
sandbox.URL = URL;

// When hosted on localhost/127.0.0.1, AzVoiceTactical must prefer local MOSS voice clone endpoint :7860
sandbox.location = { hostname: '127.0.0.1' };
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://2cia-azimute-nexo-voice.hf.space/tts' });
let hitLocal7860 = false;
sandbox.fetch = async (url) => {
  if (String(url) === 'http://127.0.0.1:7860/tts') {
    hitLocal7860 = true;
    return { ok: true, blob: async () => new Blob([new Uint8Array(600).fill(5)], { type: 'audio/wav' }) };
  }
  return { ok: false, status: 404 };
};
sandbox.Audio = function (u) {
  this.src = u;
  this.onended = null;
  this.play = () => { setTimeout(() => { if (this.onended) this.onended(); }, 0); return Promise.resolve(); };
  this.pause = () => {};
};
await sandbox.AzVoiceTactical.speakDynamic('Sistema NEXO conectado.');
assert.strictEqual(hitLocal7860, true, 'On localhost/127.0.0.1, fixed voice clone server :7860 must run first');
delete sandbox.Audio;
delete sandbox.location;

// On hosted desktop HTTPS (e.g. GitHub Pages), probe 127.0.0.1:7860/health and use local cloned server when online; mobile skips loopback probe
sandbox.location = { hostname: '2cia-cloud.github.io' };
const savedUaLocalProbe = sandbox.navigator.userAgent;
sandbox.navigator.userAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36';
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://2cia-azimute-nexo-voice.hf.space/tts' });
let probedDesktopHealth = false;
let hitDesktopLocal7860 = false;
sandbox.fetch = async (url) => {
  if (String(url) === 'http://127.0.0.1:7860/health') {
    probedDesktopHealth = true;
    return { ok: true, json: async () => ({ ok: true, engine: 'MOSS-TTS-Nano-100M-ONNX' }) };
  }
  if (String(url) === 'http://127.0.0.1:7860/tts') {
    hitDesktopLocal7860 = true;
    return { ok: true, blob: async () => new Blob([new Uint8Array(600).fill(6)], { type: 'audio/wav' }) };
  }
  return { ok: false, status: 404 };
};
sandbox.Audio = function (u) {
  this.src = u;
  this.onended = null;
  this.play = () => { setTimeout(() => { if (this.onended) this.onended(); }, 0); return Promise.resolve(); };
  this.pause = () => {};
};
await sandbox.AzVoiceTactical.speakDynamic('Desktop PWA conectado.');
assert.strictEqual(probedDesktopHealth, true, 'Desktop browser on GitHub Pages must probe local 127.0.0.1:7860/health');
assert.strictEqual(hitDesktopLocal7860, true, 'Desktop browser must route to local MOSS clone server when /health is ok');

sandbox.navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)';
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://2cia-azimute-nexo-voice.hf.space/tts' });
let probedMobileHealth = false;
sandbox.fetch = async (url) => {
  if (String(url) === 'http://127.0.0.1:7860/health') probedMobileHealth = true;
  return { ok: false, status: 404 };
};
await sandbox.AzVoiceTactical.speakDynamic('Teste mobile.');
assert.strictEqual(probedMobileHealth, false, 'Mobile browsers must skip desktop loopback /health probe');
sandbox.navigator.userAgent = savedUaLocalProbe;
delete sandbox.Audio;
delete sandbox.location;

sandbox.AzNexoAi.saveConfig({ geminiKey: '', openaiKey: '', groqKey: '', elevenKey: '', elevenVoiceId: '' });

// 21) Direct NEXO Execution (Zero Greetings/Permita-me), Mavic 3E Internal RAG, Web Grounding, Wake Word & Contextual Save Notes
assert.strictEqual(sandbox.AzNexoOrchestrator.getTimeOfDayGreeting(8), '');
const emptyIntroCard = await sandbox.AzNexoOrchestrator.interpretAndExecute('');
assert(!/\b(bom dia|boa tarde|boa noite|senhor|operador|permita-me|sugiro que|deseja que)\b/i.test(emptyIntroCard.replyText), 'NEXO intro must omit artificial greetings and permission prompts');

const m3eRagCard = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual modelo e prefixo do drone cadastrado?');
assert(m3eRagCard.replyText.includes('Mavic 3 Enterprise') && m3eRagCard.replyText.includes('PP-373745025') && !/Matrice 3E/i.test(m3eRagCard.replyText), 'Drone RAG must cite Mavic 3 Enterprise PP-373745025 and never Matrice 3E');

assert.strictEqual(sandbox.AzVoiceTactical.isWakeWordEnabled(), false);
sandbox.AzVoiceTactical.setWakeWordEnabled(true);
assert.strictEqual(sandbox.AzVoiceTactical.isWakeWordEnabled(), true);
sandbox.AzVoiceTactical.setWakeWordEnabled(false);

sandbox.fetch = async (url) => {
  const u = String(url);
  if (u.includes('api.open-meteo.com')) {
    return {
      ok: true,
      json: async () => ({
        current: { temperature_2m: 26, wind_speed_10m: 12, weather_code: 1 },
        daily: { time: ['2026-12-01', '2026-12-02', '2026-12-03'], temperature_2m_min: [18, 17, 19], temperature_2m_max: [29, 30, 31], precipitation_probability_max: [10, 20, 15], weather_code: [1, 2, 0] }
      })
    };
  }
  if (u.includes('pt.wikipedia.org')) {
    return {
      ok: true,
      json: async () => ({
        title: 'Teofilo Otoni',
        extract: 'Teofilo Otoni e um municipio brasileiro no interior de Minas Gerais, polo do Vale do Mucuri.',
        content_urls: { desktop: { page: 'https://pt.wikipedia.org/wiki/Te%C3%B3filo_Otoni' } }
      })
    };
  }
  return { ok: false, status: 404 };
};

const jarvisMissionCard = await sandbox.AzNexoOrchestrator.interpretAndExecute('Vou viajar para Teofilo Otoni amanha e ficar 15 dias em servico de recobrimento');
assert.strictEqual(jarvisMissionCard.intent, 'deslocamento');
assert(jarvisMissionCard.replyText.includes('Teofilo Otoni') || jarvisMissionCard.replyText.includes('Teófilo Otoni'));
assert(!/\b(Permita-me|Sugiro que|Deseja que eu|Bom dia|Boa tarde|Boa noite|senhor|operador)\b/i.test(jarvisMissionCard.replyText), 'NEXO reply must execute directly without greetings or filler phrasing');
assert(jarvisMissionCard.confirmed.some(c => /19o BPM/i.test(c)) && jarvisMissionCard.confirmed.some(c => /Santa Rosalia/i.test(c)), 'NEXO active skill must include local battalion and hospital');
assert(jarvisMissionCard.confirmed.some(c => /Clima/i.test(c) && /29|30|18/.test(c)), 'NEXO active skill must attach Open-Meteo 15d weather outlook');
assert(jarvisMissionCard.confirmed.some(c => /Panorama regional/i.test(c) && /Vale do Mucuri/i.test(c)), 'NEXO active skill must attach regional web context');
const missionActIds = jarvisMissionCard.actions.map(a => a.actionId);
['nav_google_maps', 'nav_waze', 'nav_mapa', 'nav_azimute', 'prepare_mission_offline'].forEach(aid => {
  assert(missionActIds.includes(aid), 'Mission response must provide direct button: ' + aid);
});

const hospDirectCard = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual o hospital mais proximo?');
assert.strictEqual(hospDirectCard.intent, 'hospital');
sandbox.AzNexoOrchestrator.executeActionObj({ actionId: 'save_tactical_note', arg: JSON.stringify({ title: 'Hospital Teste', text: 'Joao XXIII Av Prof Alfredo Balena' }) });
assert.strictEqual(sandbox.AzNexoOrchestrator.loadSavedNotes().length >= 1, true);

const openedNavUrls = [];
sandbox.open = (u) => { openedNavUrls.push(u); return {}; };
const prevUa = sandbox.navigator.userAgent;
sandbox.navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X)';
const iosNavUrl = sandbox.AzNexos.native.buildTargetNavUrl('google_maps', -17.8575, -41.5053, 'Teofilo Otoni');
sandbox.navigator.userAgent = prevUa;
assert(typeof iosNavUrl === 'string' && iosNavUrl.startsWith('https://www.google.com/maps/dir/'), 'iOS Google Maps link must use safe HTTPS universal link without crashing when app missing');
const followWaze = await sandbox.AzNexoOrchestrator.interpretAndExecute('manda no waze');
assert.strictEqual(followWaze.intent, 'deslocamento');
assert(followWaze.title.includes('Waze') && followWaze.replyText.includes('Waze'));
assert(openedNavUrls.some(u => u.includes('waze.com/ul') && u.includes('-17.8575')), 'Follow-up "manda no waze" must execute Waze navigation directly');
const followOffline = await sandbox.AzNexoOrchestrator.interpretAndExecute('prepara offline da missao');
assert(followOffline.replyText.includes('offline') && followOffline.confirmed.some(c => /gravado/i.test(c)), 'Follow-up offline prep must persist mission pack');
delete sandbox.open;

// 22) Regression: Vehicle-speed Kalman zero-lag tracking + Vector street turn disambiguation (Contorno vs Andradas)
const fSeqA = sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9200, longitude: -43.9300, accuracy: 10, speed: 12 });
const fSeqB = sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9199, longitude: -43.9300, accuracy: 10, speed: 12 });
assert(fSeqB.seq === fSeqA.seq + 1, 'AzRuntime.gps must tag strictly monotonic seq per fix to prevent duplicate Kalman throttling');

const kfDrive = sandbox.AzGpsFilter.createStationaryKalmanFilter({ minMoveM: 5.0, minSpeedKmh: 1.2, highAccGateM: 20.0 });
let driveFix = null;
for (let step = 0; step < 6; step++) {
  const stepLat = -19.9250 + step * 0.00012; // ~13.3m/s (48 km/h) northward
  driveFix = kfDrive.processFix({ lat: stepLat, lon: -43.9380, accuracy: 18, speed: 13.3, ts: 10000 + step * 1000 });
}
const finalTargetLat = -19.9250 + 5 * 0.00012;
const lagMeters = sandbox.AzGpsFilter.haversineMeters(driveFix.lat, driveFix.lon, finalTargetLat, -43.9380);
assert.strictEqual(driveFix.moved, true);
assert(lagMeters <= 5.5, `Cruising Kalman filter lagged ${lagMeters.toFixed(1)}m behind patrol vehicle`);

const intersectionSegments = [
  {
    name: 'Avenida do Contorno',
    lines: [[[-19.9210, -43.9260], [-19.9190, -43.9260]]] // N-S (~0 deg)
  },
  {
    name: 'Rua dos Andradas',
    lines: [[[-19.9200, -43.9270], [-19.9200, -43.9240]]] // E-W (~90 deg)
  }
];
// Vehicle turned onto Rua dos Andradas heading East (~90 deg); temporarily 14m from Andradas and 12m from Contorno
const turnMatch = sandbox.AzContracts.resolveStreetFromSegments(-19.92012, -43.92588, 90, intersectionSegments);
assert(turnMatch && turnMatch.street === 'Rua dos Andradas', 'Heading-aware vector resolver must pick Rua dos Andradas over perpendicular Avenida do Contorno after turn');
assert(turnMatch.cornerRoad === 'Avenida do Contorno', 'Expected cross-street corner to identify Avenida do Contorno');

// 23) Onda 1 regression: NexoCentral shard inspection ("units"), gps view target, { dest }, and AzPmtiles.listLoaded
const rmbhShard = JSON.parse(fs.readFileSync(path.join(wwwDir, 'data/shards/unidades-rmbh.json'), 'utf8'));
await sandbox.AzIdb.put('shards', { id: 'rmbh-unidades-v1', data: rmbhShard, validUntil: Date.now() + 86400000 });
const pkgCheck = await sandbox.AzNexo.verifyOfflinePackages();
assert.strictEqual(pkgCheck.pmtilesCount >= 0, true);
assert(pkgCheck.status === 'ok', 'AzNexo verifyOfflinePackages must call AzPmtiles.listLoaded without dropping shard status: ' + JSON.stringify(pkgCheck));

const resolvedCanon = await sandbox.AzNexoCentral.resolveContextPlace('juiz de fora');
assert.strictEqual(resolvedCanon && resolvedCanon.name, 'Juiz de Fora', 'resolveContextPlace must read found.nome cleanly');

const offlineShardsCtg = await sandbox.AzNexoCentral.inspectOfflineShardCoverage('Contagem');
assert(offlineShardsCtg.matchedUnits >= 1, 'inspectOfflineShardCoverage must read shard.data.units & hospitals: ' + JSON.stringify(offlineShardsCtg));

let routedView = null;
sandbox.showView = (v) => { routedView = v; };
sandbox.AzNexoCentral.plotMissionOnMap({ city: 'Juiz de Fora', lat: -21.7642, lng: -43.3503, pins: [] });
assert.strictEqual(routedView, 'gps', 'plotMissionOnMap must route to view "gps" instead of non-existent "map"');

let planTripArg = null;
const origPlanTrip = sandbox.AzDeslocamento.planTrip;
sandbox.AzDeslocamento.planTrip = async (opts) => { planTripArg = opts; return { ok: true }; };
sandbox.AzNexoCentral.sendMissionToDeslocamento({ city: 'Teofilo Otoni' });
await new Promise(r => setTimeout(r, 90));
assert.strictEqual(planTripArg && planTripArg.dest, 'Teofilo Otoni', 'sendMissionToDeslocamento must pass { dest } to AzDeslocamento.planTrip');
sandbox.AzDeslocamento.planTrip = origPlanTrip;

// 24) Onda 2 validations: AzContracts.haversineMeters, unified Kalman via AzRuntime.gps, Radio mutex, IDB Quota guard, Mission offline tile builder, AzRadioLookup & offline radio skill
const distBhLib = sandbox.AzContracts.haversineMeters(-19.9191, -43.9386, -19.9320, -43.9380);
assert(distBhLib > 1300 && distBhLib < 1600, 'AzContracts.haversineMeters BH Praça7->Liberdade mismatch: ' + distBhLib);

sandbox.AzRuntime.gps.resetFilter();
const firstUni = sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9200, longitude: -43.9300, accuracy: 8, speed: 0 });
const stillUni = sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.92001, longitude: -43.93001, accuracy: 8, speed: 0.2 });
assert.strictEqual(firstUni.filtered, true, 'AzRuntime.gps.pushExternalFix must apply unified Kalman filtering');
assert.strictEqual(stillUni.stationaryLocked, true, 'Unified Kalman must lock sub-threshold stationary jitter');

sandbox.AzVoiceTactical.syncRadioMuteState(true);
assert.strictEqual(sandbox.AzVoiceJarvis.isRadioPriorityActive(), true, 'Radio mutex must activate when PTT active');
const spokenBeforeMutex = spokenTexts.length;
sandbox.AzVoiceTactical.speakTts('Teste abafado pelo PTT');
assert.strictEqual(spokenTexts.length, spokenBeforeMutex, 'Incoming TTS must yield when radio TX/RX mutex active');
sandbox.AzVoiceTactical.syncRadioMuteState(false);
assert.strictEqual(sandbox.AzVoiceJarvis.isRadioPriorityActive(), false, 'Radio mutex must clear when PTT released');

const swPrecacheMsgs = [];
sandbox.navigator.serviceWorker = {
  controller: { postMessage: m => swPrecacheMsgs.push(m) }
};
const offlinePrep = await sandbox.AzNexo.prepareMissionOffline({
  city: 'Ouro Preto',
  lat: -20.3856,
  lon: -43.5036
});
assert.strictEqual(offlinePrep.ok, true);
assert(offlinePrep.tilesQueued > 0 && swPrecacheMsgs.some(m => m.type === 'PRECACHE_MAP_URLS' && Array.isArray(m.urls) && m.urls.length > 0), 'prepareMissionOffline must generate and queue corridor/target XYZ tile URLs');

const radioRes = sandbox.AzRadioLookup.convert(5, 12);
assert(radioRes && radioRes.freqMhz === '462.6625' && radioRes.subtone && radioRes.subtone.val === '100.0 Hz', 'AzRadioLookup conversion check failed: ' + JSON.stringify(radioRes));
const radioOrch = await sandbox.AzNexoOrchestrator.interpretAndExecute('converter canal 5 motorola para baofeng com subtom 12');
assert.strictEqual(radioOrch.intent, 'radio_converter');
assert(radioOrch.replyText.includes('462.6625'), 'Offline NEXO radio skill must return frequency 462.6625 MHz');

// 25) Onda 3 validations: AzContracts geo/search helpers, IDB floorplans migration, KMZ GroundOverlay export + unzip round-trip
assert.strictEqual(sandbox.AzContracts.normalizeSearchText('  Av. José Cândido  '), 'av. jose candido');
const bearingNorth = sandbox.AzContracts.calcBearingDeg(-19.92, -43.93, -19.91, -43.93);
assert(bearingNorth >= 359 || bearingNorth <= 1, 'Expected ~0 deg North bearing: ' + bearingNorth);
const projPt = sandbox.AzContracts.projectPoint(-19.92, -43.93, 90, 1000);
assert(Array.isArray(projPt) && projPt[0] > -43.93 && Math.abs(projPt[1] - (-19.92)) < 0.0002, 'East projection failed: ' + JSON.stringify(projPt));

sandbox.localStorage.setItem('az_tac_floorplans_v1', JSON.stringify([
  {
    id: 'fp_unit_1',
    label: 'PLANTA SUBSOLO',
    dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==',
    centerLat: -19.919,
    centerLng: -43.938,
    halfW_m: 35,
    halfH_m: 20,
    angleDeg: 10
  }
]));
const migratedFps = await sandbox.AzIdb.loadFloorplans();
assert.strictEqual(migratedFps.length, 1);
assert.strictEqual(sandbox.localStorage.getItem('az_tac_floorplans_v1'), null, 'Legacy localStorage floorplans must be pruned after IDB migration');

const kmlPkg = sandbox.AzKmlExport.buildTacticalPackage({
  room: 'OP-TESTE',
  pins: [{ id: 'p_kmz', label: 'PC', lat: -19.9191, lng: -43.9386, category: 'cmd' }],
  floorplans: migratedFps
}, true);
assert(kmlPkg.kml.includes('<GroundOverlay>') && kmlPkg.kml.includes('files/floorplan_1.png'), 'KML export must serialize floorplans as GroundOverlay');
assert(Array.isArray(kmlPkg.extraFiles) && kmlPkg.extraFiles.length === 1);
const kmzFloorBytes = sandbox.AzKmlExport.buildKmzUint8(kmlPkg.kml, kmlPkg.extraFiles);
const parsedKmz = await sandbox.AzKmlExport.parseKmzBytes(kmzFloorBytes);
assert.strictEqual(parsedKmz.pins.length, 1);
assert.strictEqual(parsedKmz.pins[0].label, 'PC');
assert.strictEqual(parsedKmz.floorplans.length, 1);
assert.strictEqual(parsedKmz.floorplans[0].label, 'PLANTA SUBSOLO');
assert(parsedKmz.floorplans[0].dataUrl.startsWith('data:image/png;base64,'), 'KMZ parser must rehydrate GroundOverlay floorplan PNG');

// 26) Onda 1 Post-Onda 3 checks: Gemini Google Search Grounding + 400 fallback + fetchLiveWebSearch + /tts/stream NDJSON
sandbox.AzNexoAi.saveConfig({ geminiKey: 'AQ.Ab8GroundingKey' });
let groundingToolSeen = false;
let groundingRetrySeen = false;
sandbox.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('generativelanguage.googleapis.com')) {
    const body = JSON.parse((init && init.body) || '{}');
    if (Array.isArray(body.tools) && body.tools.some(t => t && t.google_search)) {
      groundingToolSeen = true;
      return { ok: false, status: 400, json: async () => ({ error: { message: 'tool google_search unsupported on test' } }) };
    }
    groundingRetrySeen = true;
    return {
      ok: true,
      json: async () => ({
        candidates: [{
          content: { parts: [{ text: 'Cotacao verificada em 01/12/2026.' }] },
          groundingMetadata: { groundingChunks: [{ web: { title: 'Banco Central', uri: 'https://bcb.gov.br' } }] }
        }]
      })
    };
  }
  return { ok: false, status: 404 };
};
const groundRes = await sandbox.AzNexoAi.askAi({ prompt: 'Qual cotacao do dolar hoje?' });
assert.strictEqual(groundRes.ok && groundingToolSeen && groundingRetrySeen, true, 'Gemini must request google_search grounding and retry cleanly without tools if rejected');
assert(Array.isArray(groundRes.sources) && groundRes.sources.includes('Banco Central'));
sandbox.AzNexoAi.saveConfig({ geminiKey: '' });

sandbox.fetch = async (url) => {
  const u = String(url);
  if (u.includes('api.duckduckgo.com')) {
    return { ok: true, json: async () => ({ Heading: 'Mavic 3 Enterprise', AbstractText: 'Drone compacto com sensor 4/3 CMOS e zoom hibrido 56x.', AbstractSource: 'DuckDuckGo', AbstractURL: 'https://dji.com/m3e' }) };
  }
  return { ok: false, status: 404 };
};
const liveWebHit = await sandbox.AzNexoCentral.fetchLiveWebSearch('Mavic 3 Enterprise especificacoes');
assert.strictEqual(liveWebHit.ok && liveWebHit.summary.includes('zoom hibrido 56x'), true);

// 27. Short greeting/ack 0ms local bypass + selective google_search grounding + HTTP 429 60s cooldown + clean MODO LOCAL fallback
sandbox.AzNexoAi.saveConfig({ provider: 'gemini', geminiKey: 'AQ.Ab8CooldownRoutingTest12', openaiKey: '', groqKey: '' });
if (typeof sandbox.AzNexoAi.resetModelCooldowns === 'function') sandbox.AzNexoAi.resetModelCooldowns();
let ackFetchCalls = 0;
sandbox.fetch = async () => { ackFetchCalls++; return { ok: true, json: async () => ({}) }; };
for (const greet of ['oi', 'olá', 'bom dia', 'boa tarde', 'boa noite', 'nexo', 'qap', 'ok', 'Oi Nexo!']) {
  const gRes = await sandbox.AzNexoOrchestrator.interpretAndExecute(greet);
  assert.strictEqual(gRes.intent, 'ack_local', 'Greeting must resolve locally as ack_local: ' + greet);
  assert.strictEqual(gRes.replyText, 'QAP. Pronto. Informe a demanda.', 'Expected crisp QAP greeting reply for: ' + greet);
}
assert.strictEqual(ackFetchCalls, 0, 'Short greetings/acks must never call external AI or fetchLiveWebSearch');

// Internal AzCatalog RAG query (M3E / Codigo Q) must NOT send google_search tool
const geminiPayloads = [];
sandbox.fetch = async (url, init) => {
  if (String(url).includes('generativelanguage.googleapis.com') && init && init.body) {
    geminiPayloads.push({ url: String(url), body: JSON.parse(init.body) });
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'M3E com autonomia de 45 min.' }] } }] }) };
  }
  return { ok: false, status: 404 };
};
const internalRagRes = await sandbox.AzNexoAi.askAi({ prompt: 'Qual a autonomia do drone M3E e significado de QRV no codigo Q?' });
assert.strictEqual(internalRagRes.ok, true);
assert.strictEqual(geminiPayloads.length, 1);
assert.strictEqual(Boolean(geminiPayloads[0].body.tools), false, 'Internal AzCatalog query must NOT enable google_search tools');

// Explicit external real-time query MUST enable google_search tool
geminiPayloads.length = 0;
const extLiveRes = await sandbox.AzNexoAi.askAi({ prompt: 'Qual o placar do jogo do Atletico hoje e previsao de transito?' });
assert.strictEqual(extLiveRes.ok, true);
assert.strictEqual(geminiPayloads.length, 1);
assert(Array.isArray(geminiPayloads[0].body.tools) && geminiPayloads[0].body.tools.some(t => t && t.google_search), 'Explicit external live query must enable google_search tools');

// Primary 429 -> 60s cooldown + secondary fallback without grounding -> subsequent request skips cooled-down model
if (typeof sandbox.AzNexoAi.resetModelCooldowns === 'function') sandbox.AzNexoAi.resetModelCooldowns();
const calledModels429 = [];
sandbox.fetch = async (url, init) => {
  const u = String(url);
  if (u.includes('generativelanguage.googleapis.com') && u.includes(':generateContent')) {
    const body = JSON.parse((init && init.body) || '{}');
    const modelMatch = u.match(/\/models\/([^:]+):generateContent/);
    const mName = modelMatch ? decodeURIComponent(modelMatch[1]) : '';
    calledModels429.push({ model: mName, hasTools: Boolean(body.tools) });
    if (mName === 'gemini-flash-lite-latest') {
      return { ok: false, status: 429, json: async () => ({ error: { message: 'Resource has been exhausted (429)' } }) };
    }
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Placar 2x1 confirmado no modelo secundario.' }] } }] }) };
  }
  return { ok: false, status: 404 };
};
const res429Secondary = await sandbox.AzNexoAi.askAi({ prompt: 'Qual o placar do jogo hoje?' });
assert.strictEqual(res429Secondary.ok, true, 'Primary HTTP 429 must fail over seamlessly to secondary Gemini model');
assert.strictEqual(calledModels429.length, 2);
assert.strictEqual(calledModels429[0].model, 'gemini-flash-lite-latest');
assert.strictEqual(calledModels429[0].hasTools, true);
assert.strictEqual(calledModels429[1].model, 'gemini-3.5-flash-lite');
assert.strictEqual(calledModels429[1].hasTools, false, 'Secondary retry after grounding 429 should skip grounding tools');
assert.strictEqual(sandbox.AzNexoAi.isGeminiModelInCooldown('gemini-flash-lite-latest'), true, 'Primary 429 model must enter 60s cooldown');
assert(sandbox.AzNexoAi.getModelCooldownRemainingMs('gemini-flash-lite-latest') > 50000);

// Immediate follow-up must skip primary cooled-down model altogether
calledModels429.length = 0;
const followUpAfterCooldown = await sandbox.AzNexoAi.askAi({ prompt: 'Qual o transito na Av Contorno hoje?' });
assert.strictEqual(followUpAfterCooldown.ok, true);
assert.strictEqual(calledModels429[0].model, 'gemini-3.5-flash-lite', 'Follow-up within 60s must skip cooled-down primary model');

// All models returning HTTP 429 on internal question must cleanly answer via AzCatalog / local engine without error text and show MODO LOCAL badge
if (typeof sandbox.AzNexoAi.resetModelCooldowns === 'function') sandbox.AzNexoAi.resetModelCooldowns();
const mockBadges = {
  nexoActiveBrainBadge: { textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } },
  azAjustesNexoStatusBadge: { textContent: '', attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, removeAttribute(k) { delete this.attrs[k]; } }
};
sandbox.document = { getElementById: (id) => mockBadges[id] || null };
sandbox.fetch = async (url) => {
  if (String(url).includes('generativelanguage.googleapis.com')) {
    return { ok: false, status: 429, json: async () => ({ error: { message: 'Quota exceeded 429' } }) };
  }
  return { ok: false, status: 404 };
};
const all429Internal = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual a autonomia do drone M3E?');
assert(all429Internal && /45 min|Mavic 3 Enterprise/i.test(all429Internal.replyText), 'All-429 fallback must deliver clean M3E local response');
assert(!/falhou|erro ao consultar|429/i.test(all429Internal.replyText), 'Clean local fallback reply must not be polluted with API error messages');
assert.strictEqual(all429Internal.providerLabel, 'MODO LOCAL');
assert(mockBadges.nexoActiveBrainBadge.textContent.startsWith('MODO LOCAL'), 'Top badge must discretely signal MODO LOCAL on 429 fallback');
delete sandbox.document;
if (typeof sandbox.AzNexoAi.resetModelCooldowns === 'function') sandbox.AzNexoAi.resetModelCooldowns();
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: '' });

// 28. Parte 2 Unit Tests: Tactical Keyboard + NEXO 100% Offline Base + Safe Native Mic Guard (no embedded player / no AI key blocker)
sandbox.AZIMUTE_DB = {
  all: [
    {
      nome: '18º BPM',
      cidade: 'Contagem',
      regiao: '2ª RPM',
      endereco_sede: 'Av. João César de Oliveira, 5400 - Beatriz',
      telefone_sou: '(31) 2191-6110',
      companhias: [
        {
          nome: '131ª Cia PM',
          setor: 'Ressaca / Laguna',
          endereco: 'Rua Diamante, 950 - São Joaquim',
          telefone: '(31) 3357-6111',
          bairros: ['Jardim Laguna', 'Ressaca', 'São Joaquim'],
          vias: ['Av. Severino Ballesteros', 'Av. João Gomes Cardoso']
        }
      ]
    }
  ]
};
sandbox.navigator = { onLine: false, userAgent: 'Android AZIMUTE APK' };
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: '', openaiKey: '', groqKey: '' });
const offlineLagunaRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual companhia atende o Jardim Laguna?');
assert.strictEqual(offlineLagunaRes.intent, 'unidades_offline', 'Offline NEXO must query AZIMUTE_DB bairros/companies without AI key');
assert(offlineLagunaRes.replyText.includes('131ª Cia PM') && offlineLagunaRes.replyText.includes('3357-6111'), 'Offline NEXO must return real company address/phone');
const offlineQapRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('O que significa QAP e QSL?');
assert.strictEqual(offlineQapRes.intent, 'codigo_q');
assert(/escuta/i.test(offlineQapRes.replyText) && /confirmada|entendido/i.test(offlineQapRes.replyText));
const offlineUnknownRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Resumo geral offline para patrulhamento agora');
assert(!/conecte chave gemini|pesquisa online ampliada/i.test(offlineUnknownRes.replyText), 'Offline NEXO must never block user demanding Gemini/ChatGPT API keys');

// Native Android mic permission denial guard on Hold-to-Talk
sandbox.Capacitor = {
  isNativePlatform: () => true,
  Plugins: { AzimuteNative: { ensureMicrophonePermission: async () => ({ granted: false }) } }
};
let micErrMsg = '';
const micOk = await sandbox.AzVoiceTactical.startAudioHoldCapture({ onError: (m) => { micErrMsg = m; } });
assert.strictEqual(micOk, false, 'Denied RECORD_AUDIO runtime permission must abort cleanly without native crash');
assert(/microfone/i.test(micErrMsg));
delete sandbox.Capacitor;
sandbox.navigator = { onLine: true, userAgent: 'NodeVM' };

const kbMockEl = {
  tagName: 'INPUT',
  type: 'text',
  value: '',
  disabled: false,
  readOnly: false,
  attrs: new Map(),
  setAttribute(k, v) { this.attrs.set(k, String(v)); },
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
  hasAttribute(k) { return this.attrs.has(k); },
  removeAttribute(k) { this.attrs.delete(k); },
  setSelectionRange(s, e) { this.selectionStart = s; this.selectionEnd = e; },
  dispatchEvent() {},
  scrollIntoView() {}
};
sandbox.AzTacticalKeyboard.setEnabled(true);
assert.strictEqual(sandbox.AzTacticalKeyboard.isEnabled(), true);
const mkNode = (tag) => {
  const n = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: '',
    type: '',
    className: '',
    textContent: '',
    children: [],
    style: { cssText: '', setProperty() {}, removeProperty() {} },
    attrs: new Map(),
    classList: {
      set: new Set(),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      contains(c) { return this.set.has(c); }
    },
    setAttribute(k, v) { this.attrs.set(k, String(v)); },
    getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
    hasAttribute(k) { return this.attrs.has(k); },
    removeAttribute(k) { this.attrs.delete(k); },
    appendChild(c) { c.parentElement = n; this.children.push(c); return c; },
    addEventListener() {},
    getBoundingClientRect() { return { top: 20, bottom: 80, height: 162 }; },
    querySelectorAll() { return []; },
    contains() { return false; }
  };
  return n;
};
const prevDoc = sandbox.document;
const mockBody = mkNode('BODY');
sandbox.document = {
  body: mockBody,
  documentElement: mkNode('HTML'),
  createElement: mkNode,
  getElementById: () => null
};
const kbTextArea = {
  tagName: 'TEXTAREA',
  type: 'textarea',
  value: 'Linha1',
  selectionStart: 6,
  selectionEnd: 6,
  disabled: false,
  readOnly: false,
  attrs: new Map(),
  setAttribute(k, v) { this.attrs.set(k, String(v)); },
  getAttribute(k) { return this.attrs.has(k) ? this.attrs.get(k) : null; },
  hasAttribute(k) { return this.attrs.has(k); },
  removeAttribute(k) { this.attrs.delete(k); },
  setSelectionRange(s, e) { this.selectionStart = s; this.selectionEnd = e; },
  getBoundingClientRect() { return { top: 20, bottom: 80 }; },
  dispatchEvent() { return true; },
  scrollIntoView() {}
};
assert.strictEqual(sandbox.AzTacticalKeyboard.open(kbTextArea), true);
if (typeof sandbox.AzTacticalKeyboard.getLayoutMode === 'function') {
  assert.strictEqual(sandbox.AzTacticalKeyboard.setLayoutMode('123'), '123');
  assert.strictEqual(sandbox.AzTacticalKeyboard.setLayoutMode('alt'), 'alt');
  assert.strictEqual(sandbox.AzTacticalKeyboard.setLayoutMode('abc'), 'abc');
}
sandbox.AzTacticalKeyboard.submitTarget();
assert.strictEqual(kbTextArea.value, 'Linha1\n', 'ENTER on TEXTAREA in landscape keyboard must insert newline');
sandbox.AzTacticalKeyboard.pressBackspace();
assert.strictEqual(kbTextArea.value, 'Linha1', 'BKSP must erase character before caret');
sandbox.AzTacticalKeyboard.close(false);
if (prevDoc) sandbox.document = prevDoc;
else delete sandbox.document;

// Voz seca / rapida / sem pausa entre periodos
const dryNormalized = sandbox.AzVoiceTactical.normalizeDryTacticalCadence('Com certeza! Rota livre pela BR-381... Pronto!');
assert.strictEqual(dryNormalized, 'Rota livre pela BR-381. Pronto.', 'normalizeDryTacticalCadence must strip cheerful openers and flatten exclamations/ellipses');
assert(!dryNormalized.includes('!') && !dryNormalized.includes('...'));
const dynLimits = await sandbox.AzVoiceTactical.computeDynamicSpeechBlockLimit();
assert(dynLimits.firstLimit <= 68 && dynLimits.restLimit >= 260, 'First voice block must stay short for fast startup while tail coalesces sentences');

// Multi-block sequential ordered lookahead (0, 1, 2...) on single-lock clone endpoint without robotic mix
const orderedCalls = [];
let multiAudioCount = 0;
sandbox.Audio = function (u) {
  this.src = u;
  this.onended = null;
  this.preload = '';
  this.load = () => {};
  this.play = () => {
    multiAudioCount += 1;
    setTimeout(() => { if (this.onended) this.onended(); }, 0);
    return Promise.resolve();
  };
  this.pause = () => {};
};
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://example-space.hf.space/tts' });
sandbox.fetch = async (url, init) => {
  if (String(url).includes('/tts')) {
    const parsed = JSON.parse(String((init && init.body) || '{}'));
    orderedCalls.push(parsed.text || '');
    return { ok: true, blob: async () => new Blob([new Uint8Array(600).fill(5)], { type: 'audio/wav' }) };
  }
  return { ok: false, status: 404 };
};
spokenTexts.length = 0;
const longThreePart = 'Setor centro liberado agora para deslocamento tatico rapido pela avenida principal da cidade. ' +
  'Pontos de apoio hospitalar cadastrados e equipes posicionadas nos cruzamentos principais do perimetro oeste com transmissao estavel. ' +
  'Confirmado contato continuo em frequencia tatica e registro de patrulha encerrado neste quadrante de operacao. ' +
  'Retorno programado pela via expressa norte sem bloqueios nem ocorrencias adicionais na malha viaria municipal.';
await sandbox.AzVoiceTactical.speakDynamic(longThreePart);
assert(orderedCalls.length >= 2 && multiAudioCount === orderedCalls.length, 'Ordered lookahead must fetch and play all neural blocks cleanly');
assert.strictEqual(spokenTexts.length, 0, 'Ordered neural lookahead must not mix native speechSynthesis');
delete sandbox.Audio;

// 21) Trava APH (M.A.R.C.H.) fechada na base local + Escopo em 0ms + Deduplicacao + Consistencia de Voz e leitura pos-ponto final
let aiCallsDuringStrictGate = 0;
sandbox.fetch = async () => { aiCallsDuringStrictGate += 1; return { ok: false, status: 500 }; };
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: 'AQ.Ab8StrictAphKey', openaiKey: '', groqKey: '' });
sandbox.document = {
  getElementById: (id) => {
    if (id === 'statusBarQth') return { textContent: 'Av. Bernardo Monteiro, 100' };
    if (id === 'statusBarRedeText') return { textContent: '1 BPM' };
    if (id === 'homeClosestHospitalCardName') return { textContent: 'Hospital Municipal Odilon Behrens' };
    return null;
  }
};
const aphTorniqueteRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Como aplicar torniquete no protocolo MARCH do APH?');
assert.strictEqual(aphTorniqueteRes.intent, 'aph_protocol');
assert(aphTorniqueteRes.replyText.includes('5 a 7 cm'), 'APH local card data must answer torniquete placement');
assert(!/odilon/i.test(aphTorniqueteRes.replyText), 'APH clinical response must never inject GPS hospital Odilon Behrens');

const aphDoseRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Qual dose de adrenalina aplicar no APH?');
assert.strictEqual(aphDoseRes.intent, 'aph_protocol');
assert.strictEqual(aphDoseRes.replyText, 'Dado não consta no protocolo APH carregado no AZIMUTE.', 'Out-of-scope APH dosage must fail closed without inventing values');

const aphRag = sandbox.AzCatalog.getRagContextForQuery('Qual o protocolo APH MARCH?', {
  qth: { street: 'Av. Bernardo Monteiro, 100', area: '1 BPM', hospital: 'Hospital Municipal Odilon Behrens' }
});
assert(!/odilon/i.test(aphRag), 'APH RAG context must omit GPS hospital telemetry');

const scopeRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('O que voce faz?');
assert.strictEqual(scopeRes.intent, 'system_scope');
assert.strictEqual(scopeRes.providerLabel, 'NOMAD Local');
assert(!/odilon/i.test(scopeRes.replyText), 'System scope reply must not confuse dynamic GPS hospital as fixed feature');
assert.strictEqual(aiCallsDuringStrictGate, 0, 'Closed APH gate and 0ms local scope must not invoke external AI HTTP calls');

const dedupedSample = sandbox.AzNexoOrchestrator.dedupeReplyText('QTH liberado agora. Rota ativa pela BR-381. QTH liberado agora.');
assert.strictEqual(dedupedSample, 'QTH liberado agora. Rota ativa pela BR-381.', 'dedupeReplyText must drop repeated sentences');

sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: '', openaiKey: '', groqKey: '' });
delete sandbox.document;

// Consistencia de voz unica por sessao + servidor remoto opcional explicito + leitura apos "."
sandbox.location = { hostname: 'azimute.app' };
sandbox.AzVoiceTactical.resetEndpointBackoffs();
sandbox.AzVoiceTactical.setCloneConfig({
  enabled: true,
  endpointUrl: 'https://2cia-azimute-nexo-voice.hf.space/tts',
  useRemoteCloneServer: false
});
assert.strictEqual(sandbox.AzVoiceTactical.resolveSessionVoiceEngine(), 'native_fixed', 'Default cloud clone URL must remain opt-in so native calibrated voice starts without 6-10s hang');

let remoteCloneHitsWhenOptOut = 0;
sandbox.fetch = async (url) => {
  if (String(url).includes('hf.space')) remoteCloneHitsWhenOptOut += 1;
  return { ok: false, status: 500 };
};
const syncProgressPhases = [];
let finalRevealedSync = '';
spokenTexts.length = 0;
await sandbox.AzVoiceTactical.speakDynamic('Atencao patrulha. Setor norte liberado.', {
  onProgress: (ev) => {
    syncProgressPhases.push(ev.phase);
    if (ev.revealedText) finalRevealedSync = ev.revealedText;
  }
});
assert.strictEqual(remoteCloneHitsWhenOptOut, 0, 'Default session must not block calling hf.space when useRemoteCloneServer is false');
assert(spokenTexts.length >= 1 && /Atencao patrulha\./.test(spokenTexts[0]) && /Setor norte liberado\./.test(spokenTexts[0]), 'Voice output must preserve sentence reading across periods');
assert(syncProgressPhases.includes('done') && finalRevealedSync.includes('Setor norte liberado.'), 'Progressive text-audio sync callback must conclude with complete text');

const pinnedUri1 = sandbox.AzVoiceTactical.getPinnedNativeVoiceUri();
sandbox.AzVoiceTactical.speakTts('Confirmado apoio em rota. QSL.');
const pinnedUri2 = sandbox.AzVoiceTactical.getPinnedNativeVoiceUri();
assert.strictEqual(pinnedUri1, pinnedUri2, 'Session native voice selection must remain locked across speakDynamic and speakTts');
assert.strictEqual(typeof sandbox.AzNexos.native.speakTts, 'function');
assert.strictEqual(typeof sandbox.AzNexos.native.stopTts, 'function');

// 22) Regra Principal + Itens 6 & 9: Lockscreen QTH clean hierarchy + Native Android TTS & Speech bridge + Hold-mic alreadyGranted=false guard + Wake-word mid-sentence trigger
const lockCleanRes = await sandbox.AzNexos.native.updateLockScreenQth({
  value: { fullAddress: 'QTH: Rua Perimetral, 204', suburb: 'Bairro: PRADO', unit: '125ª Cia / 22º BPM', acc: 'GPS ±11m' }
});
assert.strictEqual(lockCleanRes.payload.street, 'Rua Perimetral, 204');
assert.strictEqual(lockCleanRes.payload.suburb, 'PRADO');

const nativeSpeakCalls = [];
sandbox.Capacitor = {
  isNativePlatform: () => true,
  Plugins: {
    AzimuteNative: {
      ensureMicrophonePermission: async () => ({ granted: true, alreadyGranted: false }),
      speakTts: async (p) => { nativeSpeakCalls.push(p); return { ok: true, native: true }; },
      stopTts: async () => ({ ok: true })
    }
  }
};
const nativeTtsOut = await sandbox.AzNexos.native.speakTts('Teste de voz nativa salva.', { rate: 1.0, pitch: 0.88 });
assert.strictEqual(nativeTtsOut.ok && nativeTtsOut.native, true);
assert.strictEqual(nativeSpeakCalls.length, 1);

let justReqMsg = '';
const holdAfterPrompt = await sandbox.AzVoiceTactical.startAudioHoldCapture({ onError: (m) => { justReqMsg = m; } });
assert.strictEqual(holdAfterPrompt, false, 'First-time OS permission prompt must not launch concurrent MediaRecorder mid-gesture');
assert(/autorizado/i.test(justReqMsg));

// Bypass mute on explicit voice test
spokenTexts.length = 0;
sandbox.AzVoiceTactical.setStealth(true);
const bypassedPlayed = await sandbox.AzVoiceTactical.speakDynamic('Teste de audio apos salvar.', { bypassMute: true });
assert.strictEqual(bypassedPlayed, true);
assert.strictEqual(nativeSpeakCalls.length >= 2 || spokenTexts.length >= 1, true, 'Explicit Salvar e Testar / Testar Voz Agora must play audio even if stealth mute was left active');
sandbox.AzVoiceTactical.setStealth(false);
delete sandbox.Capacitor;

sandbox.location = { hostname: '127.0.0.1', origin: 'http://127.0.0.1', href: 'http://127.0.0.1/index.html' };

// 23) Visor externo (preferencia individual por site/dominio) + Extrator Offline Foto -> Numeros Copiaveis
sandbox.document = {
  addEventListener: () => {},
  getElementById: () => null,
  body: { appendChild: () => {}, removeChild: () => {} }
};
vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/ui/external-web-viewer.js'), 'utf8'), sandbox, { filename: 'www/js/modules/ui/external-web-viewer.js' });
vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/ui/photo-numbers-extractor.js'), 'utf8'), sandbox, { filename: 'www/js/modules/ui/photo-numbers-extractor.js' });

assert.strictEqual(sandbox.AzExternalViewer.normalizeSiteHost('https://www.portalbnmp.cnj.jus.br/#/captcha'), 'portalbnmp.cnj.jus.br');
sandbox.AzExternalViewer.setAlwaysRedirect('https://portalbnmp.cnj.jus.br/#/captcha', true);
assert.strictEqual(sandbox.AzExternalViewer.isAlwaysRedirect('https://www.portalbnmp.cnj.jus.br/pesquisa'), true, 'Domain match must ignore www prefix');
assert.strictEqual(sandbox.AzExternalViewer.isAlwaysRedirect('https://www.consultaaparelhoimpedido.com.br/public-web/home'), false, 'Per-site preference must not bleed to other domains');
assert.strictEqual(sandbox.AzExternalViewer.isAlwaysRedirect('https://api-sso.sids.mg.gov.br/'), false);
assert.deepStrictEqual(sandbox.AzExternalViewer.listSavedRedirectSites(), ['portalbnmp.cnj.jus.br']);
sandbox.AzExternalViewer.clearSitePref('portalbnmp.cnj.jus.br');
assert.strictEqual(sandbox.AzExternalViewer.isAlwaysRedirect('portalbnmp.cnj.jus.br'), false);
assert.strictEqual(sandbox.AzExternalViewer.isKnownFrameBlockedSite('www.consultaaparelhoimpedido.com.br'.replace(/^www\./, '')), true);
assert.strictEqual(sandbox.AzExternalViewer.isKnownFrameBlockedSite('portalbnmp.cnj.jus.br'), true);

// 24) Validador IMEI Luhn, Placa Mercosul/Antiga, Reconstrucao VIN 17c, Parser Civil/CNH e Certeza/Orientacao < 90%
assert.strictEqual(sandbox.AzPhotoNumbers.isValidLuhnImei('490154203237518'), true);
assert.strictEqual(sandbox.AzPhotoNumbers.isValidLuhnImei('490154203237519'), false);
assert.strictEqual(sandbox.AzPhotoNumbers.isValidCpf('52998224725'), true);
assert.strictEqual(sandbox.AzPhotoNumbers.isValidCpf('11111111111'), false);
assert.strictEqual(sandbox.AzPhotoNumbers.isValidCnh('04829103890'), true);
assert.strictEqual(sandbox.AzPhotoNumbers.isValidCnh('04829103899'), false);
assert.strictEqual(sandbox.AzPhotoNumbers.isValidCnh('11111111111'), false);

// CNH realista multi-coluna (espacial ML Kit): separa Nome, Nome do Pai, Nome da Mae, CPF, RG, CNH e IMEI agrupado
const cnhSpatialCards = sandbox.AzPhotoNumbers.parseOperationalDocument([
  { text: '2 e 1 NOME E SOBRENOME', left: 30, top: 40, width: 220, height: 16 },
  { text: 'CARLOS EDUARDO ALMEIDA', left: 30, top: 60, width: 240, height: 18 },
  { text: '4c DOC. IDENTIDADE / ORG. EMISSOR / UF', left: 260, top: 88, width: 230, height: 14 },
  { text: '18492031 PCMG MG', left: 260, top: 108, width: 170, height: 18 },
  { text: '4d CPF', left: 260, top: 136, width: 80, height: 14 },
  { text: '5 Nº REGISTRO', left: 390, top: 136, width: 120, height: 14 },
  { text: '529.982.247-25', left: 260, top: 156, width: 120, height: 18 },
  { text: '04829103890', left: 390, top: 156, width: 120, height: 18 },
  { text: '6 FILIAÇÃO / FILIATION', left: 260, top: 186, width: 190, height: 14 },
  { text: 'JOSE CARLOS ALMEIDA', left: 260, top: 206, width: 200, height: 18 },
  { text: 'MARIA HELENA SOUZA ALMEIDA', left: 260, top: 228, width: 230, height: 18 },
  { text: 'IMEI1: 35-891204-765123-8', left: 30, top: 270, width: 240, height: 18 }
], [], []);
const byTypeCnh = Object.fromEntries(cnhSpatialCards.map(c => [c.type, c]));
assert.strictEqual(byTypeCnh.nome?.value, 'CARLOS EDUARDO ALMEIDA');
assert.strictEqual(byTypeCnh.nome_pai?.value, 'JOSE CARLOS ALMEIDA');
assert.strictEqual(byTypeCnh.nome_mae?.value, 'MARIA HELENA SOUZA ALMEIDA');
assert.strictEqual(byTypeCnh.cpf?.value, '529.982.247-25');
assert.strictEqual(byTypeCnh.rg?.value, '18492031');
assert.strictEqual(byTypeCnh.cnh_reg?.value, '04829103890');
assert.strictEqual(byTypeCnh.imei?.value, '358912047651238');

// Rotulos explicitos de RG com Nome da Mae e Nome do Pai
const rgExplicitCards = sandbox.AzPhotoNumbers.parseOperationalDocument([
  'NOME: JOANA PEREIRA DA SILVA',
  'NOME DA MÃE: APARECIDA PEREIRA LIMA',
  'NOME DO PAI: ANTONIO LUIZ DA SILVA',
  'REGISTRO GERAL: MG-15.432.198 SSP MG',
  'CPF: 52998224725'
], [], []);
const byTypeRg = Object.fromEntries(rgExplicitCards.map(c => [c.type, c]));
assert.strictEqual(byTypeRg.nome?.value, 'JOANA PEREIRA DA SILVA');
assert.strictEqual(byTypeRg.nome_mae?.value, 'APARECIDA PEREIRA LIMA');
assert.strictEqual(byTypeRg.nome_pai?.value, 'ANTONIO LUIZ DA SILVA');
assert.strictEqual(byTypeRg.rg?.value, 'MG-15.432.198');
assert.strictEqual(byTypeRg.cpf?.value, '529.982.247-25');

const vinRec = sandbox.AzPhotoNumbers.reconstructVinCandidates('9BWZZZ377VT0O425I');
assert(vinRec && vinRec.vin.length === 17 && vinRec.uncertainCount >= 2, 'VIN reconstruction must normalize O/I and flag uncertain chars');

const cmpOk = sandbox.AzPhotoNumbers.compareIdentifiers('9BWZZZ377VT004251', '9bwzzz377vt004251');
assert(cmpOk && cmpOk.ready && cmpOk.exactMatch && cmpOk.label === 'BATE 100%' && cmpOk.confusionAlerts.length === 0, 'compareIdentifiers match failed');
const cmpDiff = sandbox.AzPhotoNumbers.compareIdentifiers('9BWZZZ377VT0O425I', '9BWZZZ377VT004251');
assert(cmpDiff && !cmpDiff.exactMatch && cmpDiff.label === 'DIVERGÊNCIA DETECTADA' && cmpDiff.mismatchCount === 2 && cmpDiff.confusionAlerts.some(a => a.pair === 'O/0'), 'compareIdentifiers confusion diff failed: ' + JSON.stringify(cmpDiff));
assert.strictEqual(vinRec.vin, '9BWZZZ377VT004251');

const plM = sandbox.AzPhotoNumbers.normalizePlateCandidate('BR42E19');
assert(plM && plM.plate === 'BRA2E19' && plM.format === 'MERCOSUL');
const plA = sandbox.AzPhotoNumbers.normalizePlateCandidate('ABC1234');
assert(plA && plA.plate === 'ABC-1234' && plA.format === 'ANTIGA');

const parsedDocCards = sandbox.AzPhotoNumbers.parseOperationalDocument([
  'NOME: CARLOS ALMEIDA',
  'FILIACAO: JOSE ALMEIDA',
  'RG: 12345678',
  'CPF: 529.982.247-25',
  'REGISTRO: 01234567890',
  'CATEGORIA: AB',
  'VALIDADE: 15/10/2030',
  'NASCIMENTO: 02/03/1990',
  'PLACA BRA2E19',
  'IMEI 490154203237518',
  'CHASSI 9BWZZZ377VT0O425I'
], [], []);
const cardTypes = new Set(parsedDocCards.map(c => c.type));
assert(['nome', 'filiacao', 'rg', 'cpf', 'cnh_reg', 'cnh_cat', 'cnh_val', 'nasc', 'placa', 'imei', 'chassi'].every(t => cardTypes.has(t)), 'Expected full structured civil/CNH/plate/IMEI/VIN extraction: ' + JSON.stringify(parsedDocCards));

// Qualidade de imagem baixa certeza (< 90%) aciona orientacoes contextuais ("Ilumine melhor", "Foque", "Remova o documento do plástico", "Limpe a superfície")
const darkGray = new Uint8Array(120 * 80).fill(28);
const darkQ = sandbox.AzPhotoNumbers.analyzeImageQuality(darkGray, 120, 80, 0.35);
assert(darkQ.certaintyPct < 90 && darkQ.hints.includes('Ilumine melhor') && darkQ.hints.includes('Foque'), 'Expected dark/blur image <90% with Ilumine melhor and Foque: ' + JSON.stringify(darkQ));

const glareGray = new Uint8Array(120 * 80).fill(80);
for (let y = 10; y < 40; y++) {
  for (let x = 20; x < 70; x++) glareGray[y * 120 + x] = 250;
}
const glareQ = sandbox.AzPhotoNumbers.analyzeImageQuality(glareGray, 120, 80, 0.45);
assert(glareQ.certaintyPct < 90 && glareQ.hints.includes('Remova o documento do plástico'), 'Expected glare blob to trigger plastic reflection hint: ' + JSON.stringify(glareQ));

const clutterGray = new Uint8Array(120 * 80).fill(180);
for (let y = 10; y < 70; y += 3) {
  for (let x = 10; x < 110; x += 3) clutterGray[y * 120 + x] = (x + y) % 2 === 0 ? 140 : 220;
}
const clutterQ = sandbox.AzPhotoNumbers.analyzeImageQuality(clutterGray, 120, 80, 0.4);
assert(clutterQ.certaintyPct < 90 && clutterQ.hints.includes('Limpe a superfície'), 'Expected noisy speckle image to trigger Limpe a superficie: ' + JSON.stringify(clutterQ));

// Sintetiza bitmap RGBA de digitos 5x7 em escala 4x ("358912047651238") e valida extracao offline pura
const TEST_BITMAPS = {
  '0': ['01110','10001','10011','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['00110','01000','10000','11110','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00010','01100']
};
const synthDigits = '358912047651238';
const pixScale = 4;
const charAdvX = 7 * pixScale;
const imgW = synthDigits.length * charAdvX + 40;
const imgH = 12 * pixScale + 40;
const rgba = new Uint8ClampedArray(imgW * imgH * 4);
rgba.fill(255);
for (let c = 0; c < synthDigits.length; c++) {
  const mat = TEST_BITMAPS[synthDigits[c]];
  const ox = 20 + c * charAdvX;
  const oy = 20;
  for (let r = 0; r < 7; r++) {
    for (let col = 0; col < 5; col++) {
      if (mat[r][col] !== '1') continue;
      for (let sy = 0; sy < pixScale; sy++) {
        for (let sx = 0; sx < pixScale; sx++) {
          const px = ox + col * pixScale + sx;
          const py = oy + r * pixScale + sy;
          const off = (py * imgW + px) * 4;
          rgba[off] = 10; rgba[off + 1] = 10; rgba[off + 2] = 10; rgba[off + 3] = 255;
        }
      }
    }
  }
}
const ocrUnitRes = sandbox.AzPhotoNumbers.extractNumbersFromImageData({ width: imgW, height: imgH, data: rgba });
assert(Array.isArray(ocrUnitRes) && ocrUnitRes.length >= 1, 'Expected OCR unit extraction from synthetic image data');
assert.strictEqual(ocrUnitRes[0].digits, synthDigits, 'Expected exact 15-digit IMEI extraction from synthetic bitmap');
assert.strictEqual(ocrUnitRes[0].tag, 'IMEI (15d)');

// RG verde 10 digitos com REGISTRO / GERAL empilhado + numero a direita + Filiacao (sem confundir com CNH)
const rgSpatialCards = sandbox.AzPhotoNumbers.parseOperationalDocument([
  { text: 'REGISTRO', left: 10, top: 18, width: 68, height: 12 },
  { text: 'GERAL', left: 10, top: 32, width: 46, height: 12 },
  { text: '6007014944', left: 95, top: 22, width: 104, height: 16 },
  { text: 'NOME', left: 10, top: 52, width: 42, height: 10 },
  { text: 'ADÃO ADELMO RODRIGUES', left: 10, top: 64, width: 196, height: 15 },
  { text: 'FILIAÇÃO', left: 10, top: 86, width: 64, height: 10 },
  { text: 'OZY RODRIGUES', left: 10, top: 98, width: 130, height: 13 },
  { text: 'CATARINA BRAZIL RODRIGUES', left: 10, top: 114, width: 210, height: 13 },
  { text: 'CPF', left: 10, top: 150, width: 32, height: 10 },
  { text: '529.982.247-25', left: 10, top: 164, width: 118, height: 15 }
], [], []);
const rgByType = Object.fromEntries(rgSpatialCards.map(c => [c.type, c.value]));
assert.strictEqual(rgByType.rg, '6007014944', 'Expected 10-digit RG extracted from stacked REGISTRO/GERAL');
assert.strictEqual(rgByType.cnh_reg, undefined, '10-digit RG must NEVER be misclassified as 11-digit CNH');
assert.strictEqual(rgByType.nome, 'ADÃO ADELMO RODRIGUES');
assert.strictEqual(rgByType.nome_pai, 'OZY RODRIGUES');
assert.strictEqual(rgByType.nome_mae, 'CATARINA BRAZIL RODRIGUES');
assert.strictEqual(rgByType.cpf, '529.982.247-25');

// Reformulacao Scanner: RG real completo nao pode gerar Chassi/Placa/IMEI nem caixas CEP/TEL/NUMERO; separa Nascimento vs Expedicao; detecta tipo visualmente
assert.strictEqual(rgSpatialCards.docClassification?.docType, 'RG');
assert.strictEqual(rgByType.placa, undefined, 'RG must never invent Placa');
assert.strictEqual(rgByType.chassi, undefined, 'RG must never invent Chassi VIN');
assert.strictEqual(rgByType.imei, undefined, 'RG must never invent IMEI');
assert.strictEqual(rgByType.numero, undefined, 'RG must never emit loose CEP/TEL/NUMERO cards');

const rgNoiseFree = sandbox.AzPhotoNumbers.parseOperationalDocument([
  { text: 'VALIDA EM TODO O TERRITORIO NACIONAL', left: 30, top: 10, width: 280, height: 12 },
  { text: 'REGISTRO GERAL 6007014944', left: 10, top: 28, width: 180, height: 14 },
  { text: 'DATA DE EXPEDICAO', left: 260, top: 24, width: 120, height: 10 },
  { text: '09/08/2010', left: 260, top: 36, width: 90, height: 14 },
  { text: 'ADAO ADELMO RODRIGUES', left: 10, top: 56, width: 210, height: 15 },
  { text: 'FILIACAO', left: 10, top: 76, width: 65, height: 10 },
  { text: 'OZY RODRIGUES', left: 10, top: 88, width: 120, height: 13 },
  { text: 'CATARINA BRAZIL RODRIGUES', left: 10, top: 103, width: 210, height: 13 },
  { text: 'DATA DE NASCIMENTO', left: 250, top: 112, width: 130, height: 10 },
  { text: '01/01/1952', left: 250, top: 124, width: 90, height: 14 },
  { text: 'DOC ORIGEM C NASC 14320 GUAIBA RS ZONA IV A11 FL 34', left: 10, top: 138, width: 220, height: 12 },
  { text: 'LEI N 7116 DE 290883 RO0R1G0 LEIN7116DE290883X', left: 10, top: 162, width: 230, height: 12 }
], [{ digits: '14320' }, { digits: '71162908' }, { digits: '01011952' }], []);
const rgNfMap = Object.fromEntries(rgNoiseFree.map(c => [c.type, c.value]));
assert.strictEqual(rgNoiseFree.docClassification?.docType, 'RG');
assert.strictEqual(rgNfMap.nome, 'ADAO ADELMO RODRIGUES', 'Prominent RG name must extract cleanly even without NOME label');
assert.strictEqual(rgNfMap.nasc, '01/01/1952');
assert.strictEqual(rgNfMap.expedicao, '09/08/2010');
assert.strictEqual(rgNfMap.placa, undefined);
assert.strictEqual(rgNfMap.chassi, undefined);
assert.strictEqual(rgNfMap.imei, undefined);
assert.strictEqual(rgNfMap.numero, undefined);

// Palavras de 7 letras ou 1 digito espúrio nunca viram placa
assert.strictEqual(sandbox.AzPhotoNumbers.normalizePlateCandidate('RODRIGO'), null);
assert.strictEqual(sandbox.AzPhotoNumbers.normalizePlateCandidate('CARL0S1'), null);

// Assinaturas visuais fisicas: RG papel-moeda verde, Placa Mercosul (faixa azul topo), Placa Cinza metalica
const greenRgBuf = new Uint8ClampedArray(120 * 80 * 4);
for (let i = 0; i < greenRgBuf.length; i += 4) { greenRgBuf[i] = 136; greenRgBuf[i + 1] = 176; greenRgBuf[i + 2] = 142; greenRgBuf[i + 3] = 255; }
assert.strictEqual(sandbox.AzPhotoNumbers.analyzeVisualTargetSignatures({ width: 120, height: 80, data: greenRgBuf }).isGreenPaperTint, true);

const mercBuf = new Uint8ClampedArray(180 * 60 * 4);
for (let y = 0; y < 60; y++) {
  for (let x = 0; x < 180; x++) {
    const o = (y * 180 + x) * 4;
    if (y < 16) { mercBuf[o] = 14; mercBuf[o + 1] = 56; mercBuf[o + 2] = 168; }
    else { mercBuf[o] = 242; mercBuf[o + 1] = 242; mercBuf[o + 2] = 242; }
    mercBuf[o + 3] = 255;
  }
}
assert.strictEqual(sandbox.AzPhotoNumbers.analyzeVisualTargetSignatures({ width: 180, height: 60, data: mercBuf }).hasMercosulBlueBand, true);

const grayPlateBuf = new Uint8ClampedArray(180 * 60 * 4);
for (let i = 0; i < grayPlateBuf.length; i += 4) { grayPlateBuf[i] = 136; grayPlateBuf[i + 1] = 136; grayPlateBuf[i + 2] = 136; grayPlateBuf[i + 3] = 255; }
assert.strictEqual(sandbox.AzPhotoNumbers.analyzeVisualTargetSignatures({ width: 180, height: 60, data: grayPlateBuf }).hasGrayMetallicPlateTone, true);

// Placa com reflexo nao instrui "Remova o documento do plastico"
const plateGlare = sandbox.AzPhotoNumbers.analyzeImageQuality(glareGray, 120, 80, 0.45, { hasMercosulBlueBand: true, isPlateTarget: true });
assert.strictEqual(plateGlare.hints.includes('Remova o documento do plástico'), false);

// CIN, Titulo de Eleitor e OAB
assert.strictEqual(sandbox.AzPhotoNumbers.classifyDocumentStructure(['CARTEIRA DE IDENTIDADE NACIONAL', 'CPF 529.982.247-25']).docType, 'CIN');
const titCards = sandbox.AzPhotoNumbers.parseOperationalDocument(['JUSTICA ELEITORAL', 'TITULO DE ELEITOR', 'INSCRICAO: 1234 5678 9012'], [], []);
assert.strictEqual(titCards.docClassification?.docType, 'TITULO_ELEITOR');
assert.strictEqual(titCards.find(c => c.type === 'titulo_eleitor')?.value, '123456789012');
const oabCards = sandbox.AzPhotoNumbers.parseOperationalDocument(['ORDEM DOS ADVOGADOS DO BRASIL', 'OAB/MG 142.890', 'NOME: MARCOS VIEIRA'], [], []);
assert.strictEqual(oabCards.docClassification?.docType, 'OAB');
assert.strictEqual(oabCards.find(c => c.type === 'oab')?.value, 'MG 142.890');

// AzSafety: Gatilhos de Emergencia ("PRIORIDADE"/"SOCORRO") e Gravacao Discreta ("PEDRAO" custom + fixos "FILMA"/"GRAVA")
assert(sandbox.AzSafety, 'AzSafety module should load');
assert.deepStrictEqual(
  sandbox.AzSafety.detectSafetyVoiceCommand('Prioridade agora na avenida')?.kind,
  'emergency'
);
assert.deepStrictEqual(
  sandbox.AzSafety.detectSafetyVoiceCommand('Socorro equipe no local')?.keyword,
  'SOCORRO'
);
assert.strictEqual(
  sandbox.AzSafety.detectSafetyVoiceCommand('Pedrao comeca agora')?.keyword,
  'PEDRAO'
);
sandbox.AzSafety.saveRecordingConfig({ customKeyword: 'ALFA REC' });
assert.strictEqual(sandbox.AzSafety.detectSafetyVoiceCommand('Alfa Rec iniciar')?.keyword, 'ALFA REC');
assert.strictEqual(sandbox.AzSafety.detectSafetyVoiceCommand('Filma essa abordagem')?.keyword, 'FILMA');
assert.strictEqual(sandbox.AzSafety.detectSafetyVoiceCommand('Grava tudo agora')?.keyword, 'GRAVA');
sandbox.AzSafety.saveRecordingConfig({ customKeyword: 'PEDRÃO' });

// AzOperatorAccount: Cadastro Unico (Colete/Bolso), Ficha Medica APH, Regra de Privacidade e Bundle Cifrado
assert(sandbox.AzOperatorAccount, 'AzOperatorAccount module should load');
const acctReg = await sandbox.AzOperatorAccount.registerOrLogin({
  accountId: 'sgt_silva',
  syncPass: 'PMMG2026',
  deviceRole: 'colete',
  profile: {
    indicativo: 'SGT SILVA',
    unitBpmCia: '18o BPM - 131a Cia',
    bloodType: 'O+',
    allergies: 'Dipirona',
    medicalConditions: 'Asma leve',
    emergencyContacts: ['+5531991112222'],
    shareMedicalMode: 'emergencia_only',
    stealthKeyword: 'PEDRAO'
  }
});
assert.strictEqual(acctReg.ok, true);
assert.strictEqual(acctReg.deviceRole.label, 'Secundário');
assert.strictEqual(sandbox.AzSafety.getEmergencyConfig().contacts[0], '+5531991112222', 'Emergency contacts must mirror from Cadastro Unico');

const encBundle = await sandbox.AzOperatorAccount.pushAccountSyncSnapshot();
assert(encBundle.ok && String(encBundle.encoded || '').startsWith('az1:'), 'Multi-device sync bundle must be AES-GCM encrypted');
const decBundle = await sandbox.AzOperatorAccount.decodeSyncBundle(encBundle.encoded);
assert.strictEqual(decBundle.account.profile.bloodType, 'O+');
assert.strictEqual(decBundle.emergencyCfg.contacts[0], '+5531991112222');

const bolsoRole = sandbox.AzOperatorAccount.setDeviceRole('bolso');
assert.strictEqual(bolsoRole.label, 'Primário');
const pcRole = sandbox.AzOperatorAccount.setDeviceRole('pc');
assert.strictEqual(pcRole.label, 'Base / PC');

const privNormal = sandbox.AzOperatorAccount.canViewMedicalData({ indicativo: 'CB ANA', shareMedicalMode: 'emergencia_only', emergency: false }, { inAuthorizedRoom: true, isEmergency: false });
assert.strictEqual(privNormal.allowed, false, 'Medical data with emergencia_only must remain private outside emergency');
const privEmerg = sandbox.AzOperatorAccount.canViewMedicalData({ indicativo: 'CB ANA', shareMedicalMode: 'emergencia_only', emergency: true }, { inAuthorizedRoom: false, isEmergency: true });
assert.strictEqual(privEmerg.allowed, true, 'Medical data must auto-unlock during emergency');
const guarnicaoAuth = sandbox.AzOperatorAccount.canViewMedicalData({ indicativo: 'SD LIMA', shareMedicalMode: 'guarnicao', emergency: false }, { inAuthorizedRoom: true, isEmergency: false });
assert.strictEqual(guarnicaoAuth.allowed, true, 'Medical data with guarnicao mode must be visible to authorized team');

const emUrl = sandbox.AzSafety.buildEmergencyWebUrl({
  room: 'SOS88',
  login: 'SGT_SILVA_PM',
  pass: 'EM1234',
  token: 'TK99',
  qra: 'SGT SILVA',
  lat: -19.9191,
  lng: -43.9386,
  batteryPct: 54,
  qth: 'Av Afonso Pena, 1200',
  sentidoVia: 'Sentido Norte (015 deg)',
  localFeatures: 'Desloc. 12 km/h • Terreno: BECO/ESCADA',
  suburb: 'Centro',
  bpmCia: '18o BPM - 131a Cia',
  bloodType: 'O+',
  allergies: 'Dipirona',
  medicalConditions: 'Asma leve',
  trail: [[-19.9188, -43.9382, 1000], [-19.9191, -43.9386, 2000]]
});
assert(emUrl.includes('emerg=1') && emUrl.includes('room=SOS88') && emUrl.includes('login=SGT_SILVA_PM') && emUrl.includes('vt=') && emUrl.includes('exp=') && emUrl.includes('bat=54') && emUrl.includes('tr=') && emUrl.includes('feat='), 'Emergency web URL must carry room, login, feat, trail, viewer token and telemetry');
const emSms = sandbox.AzSafety.buildEmergencySmsText({
  qra: 'SGT SILVA',
  login: 'SGT_SILVA_PM',
  qth: 'Av Afonso Pena, 1200',
  sentidoVia: 'Sentido Norte (015 deg)',
  localFeatures: 'Desloc. 12 km/h',
  suburb: 'Centro',
  bpmCia: '18o BPM - 131a Cia',
  bloodType: 'O+',
  allergies: 'Dipirona',
  medicalConditions: 'Asma leve',
  lat: -19.9191,
  lng: -43.9386,
  webUrl: emUrl,
  room: 'SOS88',
  pass: 'EM1234',
  token: 'VT123'
});
assert(emSms.includes('SOCORRO URGENTE') && emSms.includes('Login: SGT_SILVA_PM') && emSms.includes('Sentido Norte') && emSms.includes('Desloc. 12 km/h') && emSms.includes('Sangue O+') && emSms.includes('Dipirona') && emSms.includes('Sala: SOS88') && emSms.includes('emerg=1'), 'Emergency SMS payload malformed: ' + emSms);
delete sandbox.document;

// Simulador de Drone: contratos de HUD limpa, L1/R1 gimbal, 4 cenarios e launcher RPAS BT/USB/Toque
const simSourceHtml = fs.readFileSync(path.join(wwwDir, 'sim/simulador.html'), 'utf8');
for (const mId of ['free', 'pass_through', 'static_target', 'moving_target', 'hold_aim']) {
  assert(simSourceHtml.includes(`data-sim-mission="${mId}"`), 'Missing mission button in simulador.html: ' + mId);
}
for (const elId of ['simGimbalDownBtn', 'simGimbalUpBtn', 'simGimbalFrameBtn', 'simGimbalModeBtn', 'simStickLeft', 'simStickRight', 'simResultOverlay']) {
  assert(simSourceHtml.includes(`id="${elId}"`), 'Missing simulator HUD control: ' + elId);
}
assert(!simSourceHtml.includes('SIMULADOR M3E ISOLADO') && !simSourceHtml.includes('MODO 2 USB'), 'Legacy opaque HUD clutter labels should be removed from simulador.html');

const simMockEls = new Map();
function makeMockEl(id) {
  const cls = new Set(id === 'rpasSim3dExpandableBody' || id === 'rpasSim3dFrameWrap' ? ['hidden'] : []);
  const attrs = new Map(id === 'rpasSim3dFrame' ? [['data-src', './sim/simulador.html?embed=1']] : []);
  return {
    id,
    textContent: '',
    style: {},
    classList: {
      add: (...c) => c.forEach(x => cls.add(x)),
      remove: (...c) => c.forEach(x => cls.delete(x)),
      toggle: (c, f) => { const on = f !== undefined ? Boolean(f) : !cls.has(c); if (on) cls.add(c); else cls.delete(c); return on; },
      contains: (c) => cls.has(c)
    },
    getAttribute: (k) => (attrs.has(k) ? attrs.get(k) : null),
    setAttribute: (k, v) => { attrs.set(k, String(v)); },
    removeAttribute: (k) => { attrs.delete(k); },
    scrollIntoView: () => {},
    addEventListener: () => {}
  };
}
['rpasSim3dExpandableBody', 'lblRpasSim3dToggle', 'iconRpasSim3dChevron', 'rpasSim3dFrameWrap', 'rpasSim3dFrame', 'rpasSimUsbStatusBadge'].forEach(id => {
  simMockEls.set(id, makeMockEl(id));
});
let mockGamepads = [{ connected: true, id: 'DualSense Wireless Controller (BT)' }];
const mmListeners = {};
const mmCtx = {
  navigator: { getGamepads: () => mockGamepads },
  localStorage: makeStorage(),
  addEventListener: (ev, fn) => { mmListeners[ev] = fn; },
  document: {
    readyState: 'loading',
    body: { classList: { add: () => {}, remove: () => {} } },
    getElementById: (id) => simMockEls.get(id) || null,
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => { mmListeners['doc_' + ev] = fn; }
  },
  location: { href: '' },
  showView: () => {}
};
mmCtx.window = mmCtx;
vm.runInNewContext(fs.readFileSync(path.join(wwwDir, 'js/ui/mission-modes.js'), 'utf8'), mmCtx);
if (mmListeners.doc_DOMContentLoaded) mmListeners.doc_DOMContentLoaded();
assert(simMockEls.get('rpasSimUsbStatusBadge').textContent.includes('BT/USB:'), 'Gamepad connected should update RPAS badge: ' + simMockEls.get('rpasSimUsbStatusBadge').textContent);
mmCtx.azLaunchEmbeddedSim3d('hold_aim');
assert.strictEqual(simMockEls.get('rpasSim3dFrame').getAttribute('src'), './sim/simulador.html?embed=1&mission=hold_aim');
mockGamepads = [];
if (mmListeners.gamepaddisconnected) mmListeners.gamepaddisconnected();
assert.strictEqual(simMockEls.get('rpasSimUsbStatusBadge').textContent, 'BT / USB / TOQUE');

// Sentido de deslocamento filtrado + proximidade de bairro + NEXO ("SENTIDO" / "ONDE ESTOU")
const ct = sandbox.AzContracts.createCourseTracker({ minSpeedMps: 1.15, minStepDistM: 6 });
const ctStop0 = ct.update({ lat: -19.9248, lng: -43.9632, accuracy: 8, speed: 0.2, ts: 10000 });
assert.strictEqual(ctStop0.moving, false, 'Baixa velocidade deve permanecer sem sentido');
const ctLock = ct.update({ lat: -19.92478, lng: -43.96318, accuracy: 10, speed: 1.5, stationaryLocked: true, ts: 12000 });
assert.strictEqual(ctLock.moving, false, 'stationaryLocked deve suprimir oscilacao falsa');

// Deslocamento do Prado rumo Leste-Nordeste (Centro) seguido de conversao para Norte
ct.reset();
const m0 = ct.update({ lat: -19.9248, lng: -43.9632, accuracy: 6, speed: 6.5, ts: 20000 });
assert.strictEqual(m0.moving, false);
const m1 = ct.update({ lat: -19.9245, lng: -43.9620, accuracy: 6, speed: 8.5, ts: 35000 });
assert.strictEqual(m1.moving, true, 'Trecho > 6m a 8.5 m/s deve ativar sentido');
assert(m1.bearingDeg >= 60 && m1.bearingDeg <= 90, 'Esperado rumo Leste/ENE para Centro, obtido: ' + m1.bearingDeg);
const mTurn = ct.update({ lat: -19.9235, lng: -43.9620, accuracy: 6, speed: 9.0, ts: 47000 });
assert(mTurn.moving && Math.abs(sandbox.AzContracts.shortestAngleDiffDeg(mTurn.bearingDeg, 0)) < 55, 'Conversao para Norte deve responder rapidamente em cruzamentos: ' + mTurn.bearingDeg);

const movRef = sandbox.AzContracts.evaluateMovementReference(m1, {
  street: 'Av. Amazonas, 2400',
  suburb: 'Prado',
  city: 'Belo Horizonte'
});
assert.strictEqual(movRef.moving, true);
assert(movRef.courseSummary.includes('SENTIDO '), 'Esperado SENTIDO em courseSummary: ' + movRef.courseSummary);
assert(movRef.courseSummary.includes('PROX. '), 'Esperado PROX. bairro distinto em courseSummary: ' + movRef.courseSummary);
assert(movRef.fullReference.startsWith('Av. Amazonas, 2400 • SENTIDO '), 'fullReference fora do padrao: ' + movRef.fullReference);
assert(!movRef.proxBairro || sandbox.AzContracts.normalizeSearchText(movRef.proxBairro) !== 'prado', 'Bairro proximo deve excluir o bairro atual');

sandbox.AzRuntime.gps.resetFilter();
const baseRtTs = Date.now() - 25000;
sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9248, longitude: -43.9632, accuracy: 5, speed: 8.0, timestamp: baseRtTs });
const rtMoveFix = sandbox.AzRuntime.gps.pushExternalFix({ latitude: -19.9245, longitude: -43.9620, accuracy: 5, speed: 8.5, timestamp: baseRtTs + 15000 });
assert.strictEqual(rtMoveFix.courseMoving, true, 'AzRuntime.gps deve atualizar courseMoving ao deslocar');
assert(sandbox.AzRuntime.gps.getCourseState().moving, 'getCourseState() deve refletir deslocamento ativo');

sandbox.azimuteLastStreet = 'Av. Amazonas, 2400';
sandbox.azimuteCurrentSuburb = 'Prado';
sandbox.azimuteCurrentCity = 'Belo Horizonte';
const nexoSentido = await sandbox.AzNexoOrchestrator.interpretAndExecute('sentido');
assert.strictEqual(nexoSentido.intent, 'live_qth', 'Comando SENTIDO nao deve colidir com deslocamento rodoviario');
assert(nexoSentido.replyText.includes('Av. Amazonas, 2400') && /SENTIDO/i.test(nexoSentido.replyText) && nexoSentido.confirmed.some(c => c.includes('Prox. bairro:')), 'Resposta SENTIDO incompleta: ' + nexoSentido.replyText);
const nexoOnde = await sandbox.AzNexoOrchestrator.interpretAndExecute('onde estou');
assert.strictEqual(nexoOnde.intent, 'live_qth');
assert(nexoOnde.replyText.includes('Av. Amazonas, 2400') && /SENTIDO/i.test(nexoOnde.replyText));
sandbox.AzRuntime.gps.resetFilter();

// NEXO Controlador Offline por Voz: Android SpeechRecognizer prioritario + fallback Web Speech + guard PTT/Stealth + abas/rolagem/MARCH
const pluginJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
assert(pluginJava.includes('EXTRA_PREFER_OFFLINE') && pluginJava.includes('createOnDeviceSpeechRecognizer') && pluginJava.includes('getNativeSpeechCapabilities') && pluginJava.includes('START_CALL_WITH_SPEAKERPHONE'), 'Plugin Java deve suportar reconhecimento offline e viva-voz');

let natSpeechCalled = 0;
let natPreferOfflineArg = null;
let webSrCalled = 0;
let navLog = [];
sandbox.showView = v => { openedView = v; sandbox.azimuteCurrentViewId = v; navLog.push(v); };
sandbox.webkitSpeechRecognition = function () {
  this.start = () => { webSrCalled++; if (typeof this.onresult === 'function') this.onresult({ results: [[{ transcript: 'abrir mapa' }]] }); };
  this.abort = () => {};
  this.stop = () => {};
};
let failNextNativeSpeech = false;
sandbox.Capacitor = {
  isNativePlatform: () => true,
  Plugins: {
    AzimuteNative: {
      ensureMicrophonePermission: async () => ({ granted: true, alreadyGranted: true }),
      addListener: (_ev, _fn) => ({ remove: () => {} }),
      stopNativeSpeech: async () => ({ ok: true }),
      startNativeSpeech: async (opts) => {
        natSpeechCalled++;
        natPreferOfflineArg = opts && opts.preferOffline;
        if (failNextNativeSpeech) return { ok: false, reason: 'speech_unavailable' };
        return { ok: true, active: true };
      }
    }
  }
};
assert.strictEqual(sandbox.AzVoiceTactical.getSpeechEngineMode(), 'native_android_offline');
sandbox.AzVoiceTactical.startListening({ onResult: () => {}, onError: () => {} });
await new Promise(r => setTimeout(r, 20));
assert.strictEqual(natSpeechCalled, 1, 'No Android Capacitor deve priorizar startNativeSpeech antes de Web Speech API');
assert.strictEqual(natPreferOfflineArg, true, 'Deve solicitar preferOffline: true ao SpeechRecognizer');
assert.strictEqual(webSrCalled, 0, 'Web Speech API nao deve iniciar enquanto nativo estiver ok');

failNextNativeSpeech = true;
sandbox.AzVoiceTactical.startListening({ onResult: () => {}, onError: () => {} });
await new Promise(r => setTimeout(r, 20));
assert.strictEqual(webSrCalled, 1, 'Quando nativo falhar deve cair com fallback limpo para Web Speech API');

// Conflito com PTT deve bloquear escuta paralela
sandbox.AzTac = sandbox.AzTac || { tac: {} };
sandbox.AzTac.tac.isRecordingPtt = true;
assert.strictEqual(sandbox.AzVoiceTactical.isVoiceCaptureBlocked().blocked, true);
assert.strictEqual(sandbox.AzVoiceTactical.startListening({ onError: () => {} }), false, 'PTT ativo deve impedir captura concorrente');
sandbox.AzTac.tac.isRecordingPtt = false;
delete sandbox.Capacitor;
delete sandbox.webkitSpeechRecognition;

// Navegacao de abas, rolagem e M.A.R.C.H. offline via NEXO
for (const [cmd, expectedView] of [['abrir aph', 'saude'], ['abrir mapa', 'gps'], ['abrir unidades', 'regioes'], ['abrir ferramentas', 'atalhos'], ['abrir inicio', 'home']]) {
  const navRes = await sandbox.AzNexoOrchestrator.interpretAndExecute(cmd);
  assert.strictEqual(navRes.intent, 'ui_nav', 'Esperado ui_nav para ' + cmd);
  assert.strictEqual(openedView, expectedView, 'Esperada view ' + expectedView + ' para ' + cmd);
}
const scDown = await sandbox.AzNexoOrchestrator.interpretAndExecute('rolar para baixo');
assert.strictEqual(scDown.intent, 'ui_scroll');
const scTop = await sandbox.AzNexoOrchestrator.interpretAndExecute('topo');
assert.strictEqual(scTop.intent, 'ui_scroll');
const mStep1 = await sandbox.AzNexoOrchestrator.interpretAndExecute('guiar march');
assert.strictEqual(mStep1.intent, 'aph_march_guide');
assert(mStep1.title.includes('(M)'), 'Esperada etapa M inicial: ' + mStep1.title);
const mStep2 = await sandbox.AzNexoOrchestrator.interpretAndExecute('proximo passo march');
assert.strictEqual(mStep2.intent, 'aph_march_guide');
assert(mStep2.title.includes('(A)'), 'Esperada etapa A ao avancar: ' + mStep2.title);
// Preservar guardrail estrito APH para medicamentos/doses
const aphDoseGuard = await sandbox.AzNexoOrchestrator.interpretAndExecute('qual dose de adrenalina no aph?');
assert.strictEqual(aphDoseGuard.intent, 'aph_protocol');
assert(aphDoseGuard.replyText.includes('Dado não consta'));

// Simplificacao IA Offline-First (chave unica opcional) + Maquina de Estados / Anti-Eco / Restart 300ms / InvalidStateError
sandbox.AzNexoAi.applySingleKey('');
assert.strictEqual(sandbox.AzNexoAi.getActiveBrainProvider(), 'offline', 'Padrao sem chave deve ser offline imediato');
sandbox.AzNexoAi.applySingleKey('AIza' + 'UnitGemini99');
assert.strictEqual(sandbox.AzNexoAi.getActiveBrainProvider(), 'gemini', 'Chave Gemini unica deve autodetectar Gemini');
sandbox.AzNexoAi.applySingleKey('gsk_' + 'UnitGroqKey88');
assert.strictEqual(sandbox.AzNexoAi.getActiveBrainProvider(), 'groq', 'Chave gsk_ deve autodetectar Groq');
sandbox.AzNexoAi.applySingleKey('sk-' + 'UnitOpenAiKey77');
assert.strictEqual(sandbox.AzNexoAi.getActiveBrainProvider(), 'openai', 'Chave sk- deve autodetectar OpenAI');
sandbox.AzNexoAi.applySingleKey('');
assert.strictEqual(sandbox.AzNexoAi.getActiveBrainProvider(), 'offline', 'Chave vazia deve retornar imediatamente para Modo Offline Local');

assert.strictEqual(sandbox.AzVoiceTactical.getAutoRestartDelayMs(), 300, 'Restart automatico da escuta deve ser 300ms');
sandbox.AzVoiceTactical.setVoiceState('listening', 'ESCUTA ATIVA');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'listening');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceHudStatus(), 'ESCUTA ATIVA');
sandbox.AzVoiceTactical.setVoiceState('processing', 'PROCESSANDO');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'processing');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceHudStatus(), 'PROCESSANDO');
sandbox.AzVoiceTactical.setVoiceState('idle', 'OFFLINE PRONTO');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'idle');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceHudStatus(), 'OFFLINE PRONTO');

let invalidStartThrownCaught = false;
sandbox.webkitSpeechRecognition = function () {
  this.start = () => {
    invalidStartThrownCaught = true;
    throw Object.assign(new Error('already started'), { name: 'InvalidStateError' });
  };
  this.abort = () => {};
  this.stop = () => {};
};
let errCbCount = 0;
sandbox.AzVoiceTactical.startListening({ onResult: () => {}, onError: () => { errCbCount++; } });
await new Promise(r => setTimeout(r, 25));
assert.strictEqual(invalidStartThrownCaught, true);
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'idle', 'InvalidStateError deve ser capturado e recuperar estado idle');

let antiEcoAbortCount = 0;
sandbox.webkitSpeechRecognition = function () {
  this.start = () => {
    if (typeof this.onstart === 'function') this.onstart();
  };
  this.abort = () => { antiEcoAbortCount++; };
  this.stop = () => {};
};
sandbox.AzVoiceTactical.startListening({ onResult: () => {}, onError: () => {} });
await new Promise(r => setTimeout(r, 15));
sandbox.AzVoiceTactical.pauseRecognitionForTts();
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'speaking', 'Pause anti-eco para TTS deve mover estado para speaking');
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceHudStatus(), 'FALANDO');
assert(antiEcoAbortCount >= 1, 'Anti-eco deve abortar reconhecimento ativo enquanto TTS reproduz');
sandbox.AzVoiceTactical.resumeRecognitionAfterTts();
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'idle');
delete sandbox.webkitSpeechRecognition;
sandbox.AzVoiceTactical.setVoiceState('idle', 'OFFLINE PRONTO');

const prevTacForVoiceUnit = sandbox.AzTac;
sandbox.AzTac = Object.assign({ tac: { myId: 'u_unit', visiblePegadasUids: {} } }, sandbox.AzTac || {});
sandbox.AzTac.tac = sandbox.AzTac.tac || { myId: 'u_unit', visiblePegadasUids: {} };
sandbox.AzTac.tac.visiblePegadasUids = sandbox.AzTac.tac.visiblePegadasUids || {};
sandbox.AzTac.togglePegadasForUid = (uid) => {
  sandbox.AzTac.tac.visiblePegadasUids[uid] = !sandbox.AzTac.tac.visiblePegadasUids[uid];
};
sandbox.AzTac.clearAllVisiblePegadas = () => {
  sandbox.AzTac.tac.visiblePegadasUids = {};
};
const unitPedrao = await sandbox.AzNexoOrchestrator.interpretAndExecute('  nexo, Pedrão! ');
assert.strictEqual(unitPedrao.intent, 'safety_recording');
const unitStopRec = await sandbox.AzNexoOrchestrator.interpretAndExecute('parar gravacao');
assert.strictEqual(unitStopRec.intent, 'safety_recording');
const unitFlash = await sandbox.AzNexoOrchestrator.interpretAndExecute('ligar lanterna');
assert.strictEqual(unitFlash.intent, 'ui_flashlight');
const unitFlashOff = await sandbox.AzNexoOrchestrator.interpretAndExecute('desligar lanterna');
assert.strictEqual(unitFlashOff.intent, 'ui_flashlight');
const unitPegOn = await sandbox.AzNexoOrchestrator.interpretAndExecute('mostrar pegadas');
assert.strictEqual(unitPegOn.intent, 'ui_pegadas');
const unitPegOff = await sandbox.AzNexoOrchestrator.interpretAndExecute('ocultar pegadas');
assert.strictEqual(unitPegOff.intent, 'ui_pegadas');
const unitSocorro = await sandbox.AzNexoOrchestrator.interpretAndExecute('prioridade!');
assert.strictEqual(unitSocorro.intent, 'safety_emergency');
const unitCancelEmerg = await sandbox.AzNexoOrchestrator.interpretAndExecute('cancelar emergencia');
assert.strictEqual(unitCancelEmerg.intent, 'safety_emergency');
sandbox.AzTac = prevTacForVoiceUnit;

// 14) Auditoria M.A.R.C.H. Fonte Unica, Alexa Voz Continua, Shake Anti-Corrida/Native, Mineirao/34o BPM, IMEI Luhn & UI Consolidada
assert(Array.isArray(sandbox.AzContracts.MARCH_PROTOCOL_STEPS) && sandbox.AzContracts.MARCH_PROTOCOL_STEPS.length === 5, 'AzContracts.MARCH_PROTOCOL_STEPS must be canonical 5-step source');
assert.deepStrictEqual(Array.from(sandbox.AzContracts.MARCH_PROTOCOL_STEPS.map(s => s.code)), ['M', 'A', 'R', 'C', 'H']);
assert(sandbox.AzContracts.getMarchProtocolSummary().includes('5 a 7 cm'), 'Canonical MARCH summary must preserve tourniquet placement rule');
const aphOfflineSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/aph/aph-offline.js'), 'utf8');
const nexoOrchSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/nexo/nexo-orchestrator.js'), 'utf8');
assert(aphOfflineSrc.includes('AzContracts.MARCH_PROTOCOL_STEPS'), 'aph-offline must consume AzContracts.MARCH_PROTOCOL_STEPS');
assert(!nexoOrchSrc.includes('MARCH_GUIDE_FALLBACK'), 'nexo-orchestrator must not duplicate MARCH_GUIDE_FALLBACK');
const bareAphRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('aph');
assert.strictEqual(bareAphRes.intent, 'ui_nav', 'Bare voice command APH must navigate to APH');
const bareTrqRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('torniquete');
assert.strictEqual(bareTrqRes.intent, 'aph_tourniquet', 'Bare voice command torniquete must trigger tourniquet action');
const trqQuestionRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('Como aplicar torniquete no protocolo MARCH do APH?');
assert.strictEqual(trqQuestionRes.intent, 'aph_protocol', 'Clinical MARCH tourniquet question must stay in aph_protocol');
assert(trqQuestionRes.replyText.includes('5 a 7 cm'));

assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('aph').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('liga lanterna').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('torniquete').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('pegadas').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('rolar para baixo').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('pedrao').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('prioridade').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('aumentar visor').direct, true);
assert.strictEqual(sandbox.AzVoiceTactical.matchWakeWordCommand('tela cheia').direct, true);
const vSzUp = await sandbox.AzNexoOrchestrator.interpretAndExecute('aumentar visor');
assert.strictEqual(vSzUp.intent, 'ui_visor_size');
const qappCmd = await sandbox.AzNexoOrchestrator.interpretAndExecute('abrir qapp');
assert.strictEqual(qappCmd.intent, 'native_app_launch');
assert.strictEqual(sandbox.AzRuntime.gps.setGpsProfile('eco'), 'eco');
assert.strictEqual(sandbox.AzRuntime.gps.getGpsWatchOptions().maximumAge, 8000);
assert.strictEqual(sandbox.AzRuntime.gps.setGpsProfile('balanced'), 'balanced');
sandbox.AzVoiceTactical.setVoiceState('processing', 'PROCESSANDO');
sandbox.AzVoiceTactical.completeVoiceTurn();
assert.strictEqual(sandbox.AzVoiceTactical.getVoiceState(), 'idle', 'completeVoiceTurn must recover processing state for 300ms mic re-arm');

sandbox.AzShakeAction.resetDetector();
sandbox.AzShakeAction.setConfig({ enabled: true, mode: 'hospital', sensitivity: 'firm' });
for (let step = 0; step < 6; step++) {
  assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(6.5, 0, 0, 50000 + step * 160, true), false);
}
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18.5, 0, 0, 51100, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18.5, 0, 0, 51320, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(18.5, 0, 0, 51540, true), false, 'Walking/running cadence must raise threshold against false 3x triggers');
sandbox.AzShakeAction.resetDetector();
sandbox.AzShakeAction.setConfig({ enabled: true, mode: 'emergency_protocol', sensitivity: 'firm' });
let emergTriggeredByShake = false;
sandbox.AzSafety = Object.assign(sandbox.AzSafety || {}, { triggerEmergency: async () => { emergTriggeredByShake = true; return { ok: true }; } });
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(21, 0, 0, 60000, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(21, 0, 0, 60220, true), false);
assert.strictEqual(sandbox.AzShakeAction.processAccelerationSample(21, 0, 0, 60440, true), true);
assert.strictEqual(emergTriggeredByShake, true, 'emergency_protocol shake mode must execute without ReferenceError');

const nativePluginJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
assert(
  qthSvcJava.includes('SensorEventListener') &&
  qthSvcJava.includes('TYPE_LINEAR_ACCELERATION') &&
  qthSvcJava.includes('ACTION_NATIVE_SHAKE_3X') &&
  mainActJava.includes('az:native-shake-3x') &&
  mainActJava.includes('setShowWhenLocked') &&
  nativePluginJava.includes('setBackgroundShakeConfig') &&
  nativePluginJava.includes('bringAppToFront')
);

const shardRmbh = JSON.parse(fs.readFileSync(path.join(wwwDir, 'data/shards/unidades-rmbh.json'), 'utf8'));
const u34Shard = shardRmbh.units.find(u => u.id === '34bpm');
assert(u34Shard && Math.abs(u34Shard.lat - (-19.9032)) < 0.002 && Math.abs(u34Shard.lon - (-43.9636)) < 0.002, '34o BPM must point to Caicara HQ, not Mineirao');
assert(shardRmbh.units.some(u => u.id === 'mineirao-sede') && shardRmbh.hospitals.some(h => h.id === 'upa-pampulha'), 'Pampulha / Mineirao & UPA Pampulha must be in RMBH shard');

vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/ui/photo-numbers-extractor.js'), 'utf8'), sandbox, { filename: 'www/js/modules/ui/photo-numbers-extractor.js' });
const imeiOkRes = await sandbox.AzPhotoNumbers.lookupImeiWithLuhnAndCopy('490154203237518', null, { openPortal: false });
assert.strictEqual(imeiOkRes.ok, true);
assert.strictEqual(imeiOkRes.validLuhn, true);
const imeiBadRes = await sandbox.AzPhotoNumbers.lookupImeiWithLuhnAndCopy('490154203237519', null, { openPortal: false });
assert.strictEqual(imeiBadRes.ok, false);
assert.strictEqual(imeiBadRes.validLuhn, false);
const prevExtOpen = sandbox.azOpenExternalUrl;
const openedExternalUrls = [];
sandbox.azOpenExternalUrl = (u) => { openedExternalUrls.push(u); };
const nexoImeiRes = await sandbox.AzNexoOrchestrator.interpretAndExecute('consultar imei 490154203237518');
sandbox.azOpenExternalUrl = prevExtOpen;
assert.strictEqual(nexoImeiRes.intent, 'imei_lookup');
assert(nexoImeiRes.title.includes('Luhn OK'));
assert.strictEqual(openedExternalUrls.length, 1);
assert(openedExternalUrls[0].includes('consultaaparelhoimpedido.com.br'));

const atalhosHtml = fs.readFileSync(path.join(wwwDir, 'data/views/atalhos-view.html'), 'utf8');
const aphHtml = fs.readFileSync(path.join(wwwDir, 'js/modules/aph/aph-view.html'), 'utf8');
const estadiosHtml = fs.readFileSync(path.join(wwwDir, 'data/views/estadios-view.html'), 'utf8');
assert(atalhosHtml.includes('atalhosSafetyModuleCard') && atalhosHtml.includes('atalhosAccountModuleCard') && atalhosHtml.includes('azQuickImeiInput'));
assert(aphHtml.includes('aphProntuarioModuleBox') && aphHtml.includes('aphTacticalAssistSection') && aphHtml.includes('aphTourniquetCard') && aphHtml.includes('btnToggleMetro-adult'));
assert(estadiosHtml.includes('btnMinOpenInteractiveMap'));
const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u;
assert(!emojiRe.test(atalhosHtml) && !emojiRe.test(aphHtml), 'UI view modules must contain zero emojis');

// 15) Padronizacao do 34o BPM no modelo do 18o BPM: links, dedup, zero ruido PDF e jurisdicao
const view34Html = fs.readFileSync(path.join(wwwDir, 'data/views/34bpm-view.html'), 'utf8');
const rpm1Html = fs.readFileSync(path.join(wwwDir, 'data/views/rpm1-view.html'), 'utf8');
const pcSidebarHtml = fs.readFileSync(path.join(wwwDir, 'data/views/pc-sidebar.html'), 'utf8');
const view18Html = fs.readFileSync(path.join(wwwDir, 'data/views/18bpm-view.html'), 'utf8');
const swJsTxt = fs.readFileSync(path.join(wwwDir, 'sw.js'), 'utf8');
const indexMainHtml = fs.readFileSync(path.join(wwwDir, 'index.html'), 'utf8');

assert(indexMainHtml.includes('id="view-34bpm"') && indexMainHtml.includes('data-lazy-view="1"'), 'index.html must mount lazy #view-34bpm');
assert(swJsTxt.includes('./data/views/34bpm-view.html') && /azimute-app-shell-v7\.(3[89]|[4-9]\d)/.test(swJsTxt), 'sw.js must precache 34bpm-view.html and bump cache version');
assert(rpm1Html.includes('data-rpm1-bpm="34º BPM"') && rpm1Html.includes("showView('34bpm')"), 'rpm1 card for 34o BPM must open primary view 34bpm');
assert(pcSidebarHtml.includes("showView('34bpm')") && pcSidebarHtml.includes('34º BPM'), 'PC sidebar must link 34o BPM directly to 34bpm');
assert(view18Html.includes('(31) 2123-1300') && !view18Html.includes('3307-0500'), '18bpm-view 34o BPM Sede reference must use official (31) 2123-1300');
assert(!emojiRe.test(view34Html), '34bpm-view.html must contain zero emojis');

['tab-34-cias', 'tab-34-apoio', 'tab-34-divisas', 'tab-34-orgaos', 'tab-34-contatos', 'tab-34-rascunho'].forEach(tid => {
  assert(view34Html.includes(`id="${tid}"`), `34bpm-view.html missing tab ${tid}`);
});
['ciaBody-34-8', 'ciaBody-34-9', 'ciaBody-34-17', 'ciaBody-34-21', 'ciaBody-34-2tm'].forEach(bid => {
  const re = new RegExp(`id="${bid}"[^>]*class="[^"]*hidden`);
  assert(re.test(view34Html), `Accordion ${bid} must start closed (hidden)`);
});

const pdfNoiseRe = /(?:4,8 km|1,9 km|5,6 km|7,1 km|6,4 km|3,4 km|2,8 km|4,7 km|1,0 km|Você gostaria|Rich media|21\/09\/2017|04\/09\/2015|12\/03\/2015|06\/11\/2017|11\/08\/2016|22\/09\/2015|21\/06\/2018|28\/11\/2023|PINEHIRO|Polícia Estadual|Departamento de polícia|Repartição pública|Aberto\s*·|Fechado\s*·|Trajeto)/i;
assert(!pdfNoiseRe.test(view34Html), '34bpm-view.html must strip stray PDF distances, chat prompts, and dates');

const all34Hrefs = [...view34Html.matchAll(/href="([^"]+)"/g)].map(m => m[1]);
assert(all34Hrefs.length >= 100, '34bpm-view.html must include tel and Google Maps links matching 18o BPM');
for (const href of all34Hrefs) {
  if (href.startsWith('tel:')) {
    assert(/^tel:\d{3,12}$/.test(href), 'Invalid tel scheme link: ' + href);
  } else {
    const u = new URL(href);
    assert.strictEqual(u.hostname, 'www.google.com', 'Invalid external Maps hostname: ' + href);
    assert(Boolean(u.searchParams.get('query')), 'Missing Maps query param: ' + href);
  }
}

const contatos34Sec = view34Html.slice(view34Html.indexOf('id="sub34-contatos"'), view34Html.indexOf('id="sub34-rascunho"'));
const contatos34Tels = [...contatos34Sec.matchAll(/tel:(\d+)/g)].map(m => m[1]);
assert.strictEqual(contatos34Tels.length, new Set(contatos34Tels).size, 'Contatos table in 34bpm-view must have zero duplicate telephone numbers');

let nexoViewOpened = '';
const prevShowView = sandbox.showView;
sandbox.showView = (v) => { nexoViewOpened = v; };
const nexo34Voice = await sandbox.AzNexoOrchestrator.interpretAndExecute('abrir 34 bpm');
sandbox.showView = prevShowView;
assert.strictEqual(nexo34Voice.intent, 'ui_nav');
assert.strictEqual(nexoViewOpened, '34bpm', 'Voice command "abrir 34 bpm" must route to 34bpm');

const tuStore = {};
const tuSandbox = vm.createContext({
  window: null,
  document: { querySelectorAll: () => [], getElementById: () => null, addEventListener: () => {} },
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => true,
  navigator: { onLine: true, geolocation: null },
  localStorage: {
    getItem: k => Object.prototype.hasOwnProperty.call(tuStore, k) ? tuStore[k] : null,
    setItem: (k, v) => { tuStore[k] = String(v); },
    removeItem: k => { delete tuStore[k]; }
  },
  fetch: async () => ({ ok: false }),
  AzContracts: sandbox.AzContracts,
  setTimeout, clearTimeout, console
});
tuSandbox.window = tuSandbox;
vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/territory-units.js'), 'utf8'), tuSandbox, { filename: 'www/js/modules/territory-units.js' });
await new Promise(r => setTimeout(r, 20));
const tuDb = vm.runInContext('AZIMUTE_DB', tuSandbox);
const full34Unit = tuDb.all.find(u => u.nome === '34º BPM');
assert(full34Unit && full34Unit.isSummaryOnly === false && full34Unit.companhias.length === 5, 'AZIMUTE_DB 34o BPM must have full 5 companhias and isSummaryOnly=false');
const dupUnitTels = full34Unit.contatos.reduce((m, c) => {
  const k = String(c.telefone || '').trim();
  if (k) m[k] = (m[k] || 0) + 1;
  return m;
}, {});
assert(Object.values(dupUnitTels).every(v => v === 1), '34o BPM AZIMUTE_DB contatos must have zero duplicates');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Alípio de Melo', 'Belo Horizonte').cia, '8ª Cia');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Padre Eustáquio', 'Belo Horizonte').cia, '9ª Cia');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('João Pinheiro', 'Belo Horizonte').cia, '9ª Cia');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Ouro Preto', 'Belo Horizonte').cia, '17ª Cia');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Pedreira Prado Lopes', 'Belo Horizonte').cia, '21ª Cia');
const keep22Prado = tuSandbox.resolveTerritorialJurisdiction('Prado', 'Belo Horizonte');
assert.strictEqual(keep22Prado.battalion, '22º BPM');
assert.strictEqual(keep22Prado.cia, '125ª Cia');

// ==================== 16. 5o BPM STANDARDIZATION + UI/LAYOUT ADJUSTMENTS ====================
const html5Bpm = fs.readFileSync(path.join(wwwDir, 'data/views/5bpm-view.html'), 'utf8');
['tab-5-cias', 'tab-5-apoio', 'tab-5-divisas', 'tab-5-orgaos', 'tab-5-contatos', 'tab-5-rascunho'].forEach(id => {
  assert(html5Bpm.includes(`id="${id}"`), `5bpm-view must expose ${id}`);
});
['ciaBody-5-10', 'ciaBody-5-126', 'ciaBody-5-7tm'].forEach(id => {
  assert(new RegExp(`id="${id}"[^>]*class="[^"]*\\bhidden\\b`).test(html5Bpm), `5bpm Cia ${id} must start collapsed`);
});
assert(!/[\u{1F300}-\u{1FAFF}]/u.test(html5Bpm), '5bpm-view must contain zero emojis');
['Marabá', '4.8(21)', '4.6(5)', 'Aberto ·', 'Fechado ·'].forEach(noise => {
  assert(!html5Bpm.includes(noise), `5bpm-view must not contain PDF clutter "${noise}"`);
});
assert(html5Bpm.includes('href="tel:') && html5Bpm.includes('https://www.google.com/maps/search/?api=1&query='), '5bpm-view must expose valid tel: and Maps links');
const contatos5Section = html5Bpm.split('id="sub5-contatos"')[1]?.split('id="sub5-rascunho"')[0] || '';
const rows5Count = (contatos5Section.match(/<tr\b/g) || []).length;
assert(rows5Count >= 20, `5bpm contatos must have header + 20 unique rows, got ${rows5Count}`);

const swContent5 = fs.readFileSync(path.join(wwwDir, 'sw.js'), 'utf8');
assert(/azimute-app-shell-v7\.(39|[4-9]\d)/.test(swContent5) && swContent5.includes('./data/views/5bpm-view.html'), 'sw.js must precache 5bpm-view.html on v7.39+');
const rpm1Html5 = fs.readFileSync(path.join(wwwDir, 'data/views/rpm1-view.html'), 'utf8');
assert(rpm1Html5.includes("data-rpm1-bpm=\"5º BPM\"") && rpm1Html5.includes("showView('5bpm')"), 'rpm1-view must route 5o BPM card to showView(5bpm)');
const html18Bpm5 = fs.readFileSync(path.join(wwwDir, 'data/views/18bpm-view.html'), 'utf8');
assert(html18Bpm5.includes('(31) 2123-1165'), '18bpm-view must list verified 5o BPM phone (31) 2123-1165');
const html34Bpm5 = fs.readFileSync(path.join(wwwDir, 'data/views/34bpm-view.html'), 'utf8');
assert(html34Bpm5.includes("showView('5bpm')"), '34bpm-view divisa card must link to showView(5bpm)');
const pcSidebar5 = fs.readFileSync(path.join(wwwDir, 'data/views/pc-sidebar.html'), 'utf8');
assert(pcSidebar5.includes("showView('5bpm')"), 'pc-sidebar must link 5o BPM to showView(5bpm)');

const full5Unit = tuDb.all.find(u => u.nome === '5º BPM');
assert(full5Unit && full5Unit.isSummaryOnly === false && full5Unit.companhias.length === 3, 'AZIMUTE_DB 5o BPM must have full 3 companhias and isSummaryOnly=false');
const dup5Tels = full5Unit.contatos.reduce((m, c) => {
  const k = String(c.telefone || '').trim();
  if (k) m[k] = (m[k] || 0) + 1;
  return m;
}, {});
assert(Object.values(dup5Tels).every(v => v === 1), '5o BPM AZIMUTE_DB contatos must have zero duplicates');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Palmeiras', 'Belo Horizonte').battalion, '5º BPM');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Palmeiras', 'Belo Horizonte').cia, '10ª Cia');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Buritis', 'Belo Horizonte').battalion, '5º BPM');
assert.strictEqual(tuSandbox.resolveTerritorialJurisdiction('Buritis', 'Belo Horizonte').cia, '126ª Cia');

const orch5Bpm = await sandbox.AzNexoOrchestrator.interpretAndExecute('abrir 5 bpm', { silent: true });
assert(orch5Bpm.intent === 'ui_nav' && (orch5Bpm.confirmed || []).some(c => String(c).includes('5bpm')), 'AzNexoOrchestrator must route "abrir 5 bpm" to 5bpm');

const appJsSrc = fs.readFileSync(path.join(wwwDir, 'js/app.js'), 'utf8');
const footerCatMatch = appJsSrc.match(/const AZIMUTE_FOOTER_NAV_CATALOG = \[([\s\S]*?)\];/);
assert(footerCatMatch, 'app.js must define AZIMUTE_FOOTER_NAV_CATALOG');
const footerIdsOrder = Array.from(footerCatMatch[1].matchAll(/id:\s*'([^']+)'/g)).map(m => m[1]);
assert.deepStrictEqual(footerIdsOrder.slice(0, 7), ['home', 'regioes', 'gps', 'saude', 'rede', 'atalhos', 'configuracoes'], 'Footer catalog must follow 7 official tabs: Inicio, Unidades, Mapa, APH, Rede, Funcoes, Ajustes');

const qaCatMatch = appJsSrc.match(/const AZIMUTE_QUICK_ACCESS_CATALOG = \[([\s\S]*?)\];/);
assert(qaCatMatch, 'app.js must define AZIMUTE_QUICK_ACCESS_CATALOG');
const qaLabelsFound = Array.from(qaCatMatch[1].matchAll(/label:\s*'([^']+)'/g)).map(m => m[1]);
assert(qaLabelsFound.length >= 6 && qaLabelsFound.includes('SCANNER') && qaLabelsFound.every(l => l === l.toUpperCase()), 'All Quick Access labels must be UPPERCASE and include SCANNER');
assert(/id:\s*'foto_numeros'[\s\S]*?defaultEnabled:\s*true/.test(qaCatMatch[1]), 'SCANNER (foto_numeros) must be defaultEnabled: true');

const idxHtml5 = fs.readFileSync(path.join(wwwDir, 'index.html'), 'utf8');
assert(idxHtml5.includes('id="view-5bpm"'), 'index.html must include #view-5bpm');
const simCardPos = idxHtml5.indexOf('id="rpasSim3dCard"');
const pilCardPos = idxHtml5.indexOf('id="rpasPilotMaterialsCard"');
assert(simCardPos > 0 && pilCardPos > simCardPos, 'index.html must place rpasSim3dCard right before rpasPilotMaterialsCard (penultimate)');
assert(/id="rpasSim3dExpandableBody"[^>]*class="hidden/.test(idxHtml5), 'index.html rpasSim3dExpandableBody must start hidden');
const footerOrderIdx = ['bnav-home', 'bnav-regioes', 'bnav-gps', 'bnav-saude', 'bnav-rede', 'bnav-atalhos', 'bnav-configuracoes'].map(id => idxHtml5.indexOf(`id="${id}"`));
assert(footerOrderIdx.every((pos, i) => pos > 0 && (i === 0 || pos > footerOrderIdx[i - 1])), 'index.html footer must render 7 official corridors: home -> regioes -> gps -> saude -> rede -> atalhos -> configuracoes');
assert(!idxHtml5.includes('id="azFooterCollapseBtn"') && !idxHtml5.includes('id="azDiscreteBackBtn"'), 'Legacy footer collapse and discrete back buttons must not exist');
assert(idxHtml5.includes('id="azUnifiedBackBtn"') && idxHtml5.includes('id="azAuthGate"'), 'Unified back button and Auth Gate must exist in index.html');

const cfgHtml5 = fs.readFileSync(path.join(wwwDir, 'data/views/configuracoes-view.html'), 'utf8');
const lockCardSnippet = cfgHtml5.split('id="azAjustesLockQthTopCard"')[1]?.split('</div>')[0] || '';
assert(lockCardSnippet.includes('text-pmmg-khaki') && !lockCardSnippet.includes('text-white'), 'Lock QTH top card title must be khaki, not white');
assert(!cfgHtml5.includes('0. Conta do Operador') && ['1. ', '2. ', '3. ', '4. ', '5. ', '6. '].every(n => cfgHtml5.includes(n)), 'Ajustes boxes must preserve numbered sections');

const atalhosHtml5 = fs.readFileSync(path.join(wwwDir, 'data/views/atalhos-view.html'), 'utf8');
assert(/id="boxAtalhosSafetyBody"[^>]*class="hidden/.test(atalhosHtml5) && /id="boxAtalhosAccountBody"[^>]*class="hidden/.test(atalhosHtml5), 'Atalhos main boxes must start closed');

const aphHtml5 = fs.readFileSync(path.join(wwwDir, 'js/modules/aph/aph-view.html'), 'utf8');
assert(/id="aphProntuarioBody"[^>]*class="hidden/.test(aphHtml5) && /id="offlineAphGuideExpandableBody"[^>]*class="hidden/.test(aphHtml5), 'APH collapsible boxes must start closed');

// ==================== 17. 1o, 41o E 49o BPM STANDARDIZATION ====================
const batchSpecs = [
  { num: '1', name: '1º BPM', ciaCount: 5, cias: ['ciaBody-1-tm', 'ciaBody-1-3', 'ciaBody-1-4', 'ciaBody-1-5', 'ciaBody-1-6'], minRows: 22, bairro: 'Savassi', expCia: '4ª Cia' },
  { num: '41', name: '41º BPM', ciaCount: 3, cias: ['ciaBody-41-11', 'ciaBody-41-12', 'ciaBody-41-96tm'], minRows: 25, bairro: 'Teixeira Dias', expCia: '11ª Cia' },
  { num: '49', name: '49º BPM', ciaCount: 3, cias: ['ciaBody-49-14', 'ciaBody-49-15', 'ciaBody-49-228tm'], minRows: 20, bairro: 'Mantiqueira', expCia: '14ª Cia' }
];
assert(/azimute-app-shell-v7\.(4[0-9]|[5-9]\d)/.test(swContent5), 'sw.js must bump cache to v7.40+ for 1/41/49 BPM');
for (const sp of batchSpecs) {
  const vf = `${sp.num}bpm-view.html`;
  const h = fs.readFileSync(path.join(wwwDir, 'data/views', vf), 'utf8');
  ['cias', 'apoio', 'divisas', 'orgaos', 'contatos', 'rascunho'].forEach(t => {
    assert(h.includes(`id="tab-${sp.num}-${t}"`), `${vf} must expose tab-${sp.num}-${t}`);
  });
  sp.cias.forEach(cid => {
    assert(new RegExp(`id="${cid}"[^>]*class="[^"]*\\bhidden\\b`).test(h), `${vf} ${cid} must start collapsed`);
  });
  assert(!/[\u{1F300}-\u{1FAFF}]/u.test(h), `${vf} must contain zero emojis`);
  ['Aberto ·', 'Fechado ·', 'Rich media', 'Você gostaria'].forEach(n => {
    assert(!h.includes(n), `${vf} must not contain PDF clutter "${n}"`);
  });
  assert(swContent5.includes(`./data/views/${vf}`), `sw.js must precache ${vf}`);
  assert(idxHtml5.includes(`id="view-${sp.num}bpm"`), `index.html must include #view-${sp.num}bpm`);
  assert(rpm1Html5.includes(`data-rpm1-bpm="${sp.name}"`) && rpm1Html5.includes(`showView('${sp.num}bpm')`), `rpm1-view must link ${sp.name}`);
  assert(pcSidebar5.includes(`showView('${sp.num}bpm')`), `pc-sidebar must link ${sp.name}`);
  const dbU = tuDb.all.find(u => u.nome === sp.name);
  assert(dbU && dbU.isSummaryOnly === false && dbU.companhias.length === sp.ciaCount, `AZIMUTE_DB ${sp.name} must have ${sp.ciaCount} companhias and isSummaryOnly=false`);
  const dupT = dbU.contatos.reduce((m, c) => {
    const k = String(c.telefone || '').trim();
    if (k) m[k] = (m[k] || 0) + 1;
    return m;
  }, {});
  assert(Object.values(dupT).every(v => v === 1), `${sp.name} AZIMUTE_DB contatos must have zero duplicates`);
  const jur = tuSandbox.resolveTerritorialJurisdiction(sp.bairro, 'Belo Horizonte');
  assert.strictEqual(jur.battalion, sp.name);
  assert.strictEqual(jur.cia, sp.expCia);
  const orch = await sandbox.AzNexoOrchestrator.interpretAndExecute(`abrir ${sp.num} bpm`, { silent: true });
  assert(orch.intent === 'ui_nav' && (orch.confirmed || []).some(c => String(c).includes(`${sp.num}bpm`)), `NEXO must route "abrir ${sp.num} bpm"`);
}

// ==================== 18. WALKING ANTI-JITTER, NO-REVERSE & LIGHTWEIGHT MAP UPDATE ====================
const kfWalk = sandbox.AzGpsFilter.createStationaryKalmanFilter({ minMoveM: 5.0, minSpeedKmh: 1.2, highAccGateM: 20.0 });
const w0 = kfWalk.processFix({ lat: -19.92000, lon: -43.93800, accuracy: 12, speed: 1.2, ts: 1000 });
assert.strictEqual(w0.moved, true);
// Real walking step ~10m north (accuracy 12m) must converge swiftly without lag
const w1 = kfWalk.processFix({ lat: -19.91991, lon: -43.93800, accuracy: 12, speed: 1.3, ts: 9000 });
assert.strictEqual(w1.moved, true);
assert(w1.lat > -19.91996, 'Walking Kalman must advance promptly on real step');
// Lateral GNSS jitter (6m east with accuracy 20m at walking speed) must stay anchored
const wJitter = kfWalk.processFix({ lat: w1.lat, lon: w1.lon + 0.000055, accuracy: 20, speed: 1.1, ts: 12000 });
assert.strictEqual(wJitter.moved, false, 'Walking lateral GNSS noise inside accuracy margin must not zigzag');
assert.strictEqual(wJitter.suppressCourse, true);
// Single backtrack spike (~7m south while walking north) must NOT reverse marker
const wBack = kfWalk.processFix({ lat: w1.lat - 0.000063, lon: w1.lon, accuracy: 12, speed: 1.3, ts: 15000 });
assert.strictEqual(wBack.moved, false, 'Single GNSS backtrack spike must not make marker walk backwards');
assert.strictEqual(wBack.suppressCourse, true);

// CourseTracker must resist single 180-deg flip while walking north
const ctWalk = sandbox.AzContracts.createCourseTracker({ minSpeedMps: 1.15, minStepDistM: 6.0 });
ctWalk.update({ lat: -19.92000, lng: -43.93800, accuracy: 10, speed: 1.4, ts: 1000, moved: true });
ctWalk.update({ lat: -19.91990, lng: -43.93800, accuracy: 10, speed: 1.4, ts: 8000, moved: true });
const cNorth = ctWalk.update({ lat: -19.91980, lng: -43.93800, accuracy: 10, speed: 1.4, ts: 15000, moved: true });
assert(cNorth.moving && (cNorth.bearingDeg <= 20 || cNorth.bearingDeg >= 340), 'CourseTracker must lock northward heading');
const cFlipOnce = ctWalk.update({ lat: -19.91988, lng: -43.93800, accuracy: 14, speed: 1.3, ts: 20000, moved: true });
assert(cFlipOnce.bearingDeg <= 25 || cFlipOnce.bearingDeg >= 335, 'Single short backtrack must not invert course 180 deg');

const mapCoreSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/map-core.js'), 'utf8');
assert(mapCoreSrc.includes('scheduleHeavyGpsSideEffects') && mapCoreSrc.includes('maximumAge: 1000'), 'map-core.js must decouple heavy GPS side effects and use short maximumAge');
assert(/azimute-app-shell-v7\.(4[6-9]|[5-9]\d)/.test(swContent5), 'sw.js must bump cache to v7.46+');

// ==================== 19. BLOCO 5 — FLUXO C, QUALIFICACAO & INTELIGENCIA DE TRANSITO ====================
vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/ui/qualificacao-transito.js'), 'utf8'), sandbox, { filename: 'www/js/modules/ui/qualificacao-transito.js' });
assert.strictEqual(sandbox.AzPhotoNumbers.getFluxoCActionsForCard({ type: 'imei', value: '358912047651238' })[0], 'imei');
assert(sandbox.AzPhotoNumbers.getFluxoCActionsForCard({ type: 'cpf', value: '529.982.247-25' }).includes('bnmp'));
assert(sandbox.AzPhotoNumbers.getFluxoCActionsForCard({ type: 'placa', value: 'BRA2E19' }).includes('senatran'));

const qMap = sandbox.AzQualificacao.mapScannerPayloadToForm({
  cards: [
    { type: 'nome', label: 'Titular', value: 'CARLOS ALMEIDA' },
    { type: 'mae', label: 'Nome da Mae', value: 'MARIA ALMEIDA' },
    { type: 'cpf', label: 'CPF', value: '529.982.247-25' },
    { type: 'placa', label: 'Placa', value: 'BRA2E19' }
  ]
});
assert.strictEqual(qMap.nome, 'CARLOS ALMEIDA');
assert.strictEqual(qMap.mae, 'MARIA ALMEIDA');
assert.strictEqual(qMap.placa, 'BRA2E19');

const ctbHits = sandbox.AzQualificacao.searchCtbArticles('pneu');
assert(ctbHits.some(x => x.art === 'Art. 230 XVIII'), 'CTB search must find Art. 230 XVIII for pneu');
const patioHits = sandbox.AzQualificacao.getPatiosList('Barreiro');
assert(patioHits.length >= 1 && patioHits[0].nome.includes('Barreiro'), 'Patios offline lookup must resolve Barreiro');
const aiOfflineOut = await sandbox.AzQualificacao.analyzeVehiclePhotoAi({ notes: 'farol queimado e pneu careca' });
assert(aiOfflineOut.ok && aiOfflineOut.text.includes('APOIO AO MILITAR') && aiOfflineOut.text.includes('Art. 230'));
const almScheduled = sandbox.AzQualificacao.scheduleAlarm('10', 'Concluir DIAO unidade', { triggerAtMs: Date.now() - 500 });
const almDue = sandbox.AzQualificacao.checkDueAlarms(Date.now() + 100);
assert(almDue.some(a => a.id === almScheduled.id), 'Due Qualificacao alarm must trigger cleanly');
assert(swContent5.includes('./js/modules/ui/qualificacao-transito.js'), 'sw.js must precache qualificacao-transito.js');

// ==================== 20. BLOCO 6 & 7 — ALVOS / MANDADOS, RADAR NEXO, ITINERARIO & SIMULADOR 3D ====================
vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/ui/alvos-turno.js'), 'utf8'), sandbox, { filename: 'www/js/modules/ui/alvos-turno.js' });
const impRes = await sandbox.AzAlvos.importWarrantsJson([
  {
    nome: 'ALVO TESTE PRADO',
    crime: 'Art. 157 CP',
    mandadoNumero: '009911-22',
    dataExpedicao: '10/01/2026',
    cidadeExpedicao: 'Belo Horizonte',
    telefones: ['31988887777'],
    turno: 'futuro',
    enderecos: [
      { tipo: 'principal', endereco: 'Rua Platina, Prado, Belo Horizonte' },
      { tipo: 'familiar', endereco: 'Av. Antonio Carlos, Pampulha, Belo Horizonte' },
      { tipo: 'trabalho', endereco: 'Centro, Contagem' }
    ]
  }
], { skipNetworkGeocode: true });
assert(impRes.ok && impRes.importedCount === 1 && impRes.geocodedPins >= 3, 'Warrant JSON import must offline-geocode multi-pins');
const tgt0 = sandbox.AzAlvos.loadTargets()[0];
assert.strictEqual(tgt0.pins.length >= 4, true, 'Must split principal, familiar, trabalho and cidadeExpedicao pins');
const firstPin = tgt0.pins[0];
const proxHits = sandbox.AzAlvos.checkProximity(firstPin.lat, firstPin.lng, { ignoreCooldown: true, silent: true });
assert(proxHits.length >= 1 && proxHits[0].nome === 'ALVO TESTE PRADO', 'Radar NEXO must alert proximity including future shift targets');
const itPlan = sandbox.AzAlvos.buildLogicalItinerary([tgt0.id], { lat: firstPin.lat, lng: firstPin.lng });
assert(itPlan.ok && itPlan.stops.length >= 3 && Number.isFinite(itPlan.totalDistanceKm), 'Itinerary builder must order multi-pin corridor');
sandbox.AzAlvos.addDiligenceNote(tgt0.id, 'Diligencia negativa no periodo noturno');
sandbox.AzAlvos.updateTargetStatus(tgt0.id, 'sem_exito');
assert.strictEqual(sandbox.AzAlvos.loadTargets()[0].status, 'sem_exito');
const orchAlvos = await sandbox.AzNexoOrchestrator.interpretAndExecute('abrir alvos', { silent: true });
assert(orchAlvos.intent === 'ui_nav' && (orchAlvos.confirmed || []).some(c => String(c).toLowerCase().includes('alvos')), 'NEXO must route abrir alvos');
assert(swContent5.includes('./js/modules/ui/alvos-turno.js') && /azimute-app-shell-v7\.(4[7-9]|[5-9]\d)/.test(swContent5), 'sw.js must precache alvos-turno.js on v7.47+');

const simHtmlSrc = fs.readFileSync(path.join(wwwDir, 'sim/simulador.html'), 'utf8');
assert(simHtmlSrc.includes('triggerTilt') && simHtmlSrc.includes('btnConfirm') && simHtmlSrc.includes('stadium_poi') && simHtmlSrc.includes('STADIUM_BLOCKS'), 'Simulador 3D must include R2/L2 gimbal trigger tilt, POI confirm mapping and Mineirao stadium POI stage');
assert(simHtmlSrc.includes('checkWorldCollisions') && simHtmlSrc.includes('az_sim3d_prefs_v1') && simHtmlSrc.includes('movingObstacles'), 'Simulador 3D must include collisions, persistent prefs and moving obstacles');

// Regression: Android Capacitor APK (https://localhost + Android UA) must NEVER attempt desktop 127.0.0.1:7860 voice clone server
sandbox.location = { hostname: 'localhost' };
const savedUaApkVoice = sandbox.navigator.userAgent;
sandbox.navigator.userAgent = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36';
sandbox.AzNexoAi.saveConfig({ geminiKey: 'AQ.Ab8AndroidVoiceTest99', openaiKey: '', elevenKey: '', elevenVoiceId: '' });
sandbox.AzVoiceTactical.setCloneConfig({ enabled: true, endpointUrl: 'https://2cia-azimute-nexo-voice.hf.space/tts' });
let apkHitLocal7860 = false;
let apkHitGeminiTts = false;
sandbox.fetch = async (url) => {
  const u = String(url);
  if (u.includes('127.0.0.1:7860')) apkHitLocal7860 = true;
  if (u.includes('gemini-2.5-flash-preview-tts:generateContent')) {
    apkHitGeminiTts = true;
    const pcm = Buffer.alloc(400, 1).toString('base64');
    return {
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ inlineData: { data: pcm, mimeType: 'audio/L16;codec=pcm;rate=24000' } }] } }]
      })
    };
  }
  return { ok: false, status: 404 };
};
sandbox.Audio = function (u) {
  this.src = u;
  this.onended = null;
  this.play = () => { setTimeout(() => { if (this.onended) this.onended(); }, 0); return Promise.resolve(); };
  this.pause = () => {};
};
await sandbox.AzVoiceTactical.speakDynamic('QAP no vetor norte.');
assert.strictEqual(apkHitLocal7860, false, 'Android Capacitor https://localhost must NEVER call 127.0.0.1:7860');
assert.strictEqual(apkHitGeminiTts, true, 'Android Capacitor https://localhost with Gemini key must route straight to gemini_tts Orus');
sandbox.navigator.userAgent = savedUaApkVoice;
delete sandbox.Audio;
delete sandbox.location;

const terrSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/territory-units.js'), 'utf8');
assert(terrSrc.includes('azResolveCoreStyleAssets') && terrSrc.includes('hasWarmCoreCache') && terrSrc.includes('scheduleBootWarmup'), 'Map Aquecer Motor must resolve style/TileJSON/fonts and warm cold cache automatically on boot');

// 29) Auditoria de Busca de Enderecos (Relevancia, Falso Positivo "Arauto" vs "Carlos Luz" e Dicionario Scoped "Beco Araujo -> Beco Arauto")
assert.strictEqual(typeof sandbox.AzContracts.formatPhotonSearchFeature, 'function', 'AzContracts.formatPhotonSearchFeature must exist');
assert.strictEqual(typeof sandbox.AzContracts.applyScopedStreetDictionary, 'function', 'AzContracts.applyScopedStreetDictionary must exist');
assert.strictEqual(typeof sandbox.AzContracts.buildScopedAddressQueries, 'function', 'AzContracts.buildScopedAddressQueries must exist');
assert.strictEqual(typeof sandbox.AzContracts.rankAndFilterAddressResults, 'function', 'AzContracts.rankAndFilterAddressResults must exist');

// 29a) POI "Drogaria Araujo" na Av. Presidente Carlos Luz NAO deve mascarar a rua como se fosse resultado de "Arauto"
const poiCarlosLuz = sandbox.AzContracts.formatPhotonSearchFeature({
  geometry: { coordinates: [-43.9631, -19.8951] },
  properties: {
    osm_key: 'shop',
    osm_value: 'chemist',
    name: 'Drogaria Araujo',
    street: 'Avenida Presidente Carlos Luz',
    district: 'Caiçaras',
    city: 'Belo Horizonte',
    state: 'Minas Gerais'
  }
}, 'Arauto');
assert.strictEqual(poiCarlosLuz.title, 'Drogaria Araujo');
assert.strictEqual(poiCarlosLuz.roadName, 'Avenida Presidente Carlos Luz');
assert.strictEqual(poiCarlosLuz.isScopedOverride, undefined, 'Dicionario scoped nao deve reescrever comercio Drogaria Araujo');

// 29b) Dicionario Beco Araujo -> Beco Arauto aplica SOMENTE no setor Pedreira Prado Lopes/BH e nunca fora do setor
const scopedHitInPpl = sandbox.AzContracts.applyScopedStreetDictionary({
  title: 'Beco Araujo',
  roadName: 'Beco Araujo',
  subtitle: 'Pedreira Prado Lopes — Belo Horizonte — MG',
  lat: -19.8992,
  lng: -43.9534
});
assert.strictEqual(scopedHitInPpl.title, 'Beco Arauto');
assert.strictEqual(scopedHitInPpl.roadName, 'Beco Arauto');
assert.strictEqual(scopedHitInPpl.isScopedOverride, true);

const outOfSectorBecoAraujo = sandbox.AzContracts.applyScopedStreetDictionary({
  title: 'Beco Araujo',
  roadName: 'Beco Araujo',
  subtitle: 'Eldorado — Contagem — MG',
  lat: -19.9391,
  lng: -44.0852
});
assert.strictEqual(outOfSectorBecoAraujo.title, 'Beco Araujo', 'Fora do setor/bbox Beco Araujo deve permanecer inalterado');
assert.strictEqual(outOfSectorBecoAraujo.isScopedOverride, undefined);

// 29c) Ranking & Filtro: busca "Arauto" exclui falsos positivos "Carlos Luz" / "Dom Pedro II" / "Drogaria Araujo" mesmo mais perto do operador
const rankedArauto = sandbox.AzContracts.rankAndFilterAddressResults([
  poiCarlosLuz,
  {
    title: 'Avenida Dom Pedro II, 1200',
    roadName: 'Avenida Dom Pedro II',
    poiName: 'Drogaria Araujo',
    subtitle: 'Carlos Prates — Belo Horizonte — MG',
    lat: -19.9082,
    lng: -43.9588
  },
  {
    title: 'Beco Araujo',
    roadName: 'Beco Araujo',
    subtitle: 'Pedreira Prado Lopes — Belo Horizonte — MG',
    lat: -19.8992,
    lng: -43.9534
  },
  {
    title: 'Rua Arauto',
    roadName: 'Rua Arauto',
    subtitle: 'Nacional — Contagem — MG',
    lat: -19.845,
    lng: -44.015
  }
], 'Arauto', { refLat: -19.896, refLng: -43.962 });

assert(rankedArauto.length === 2, 'Falsos positivos sem "Arauto" no nome exibido devem ser filtrados; obtido=' + JSON.stringify(rankedArauto));
assert.strictEqual(rankedArauto[0].title, 'Beco Arauto', 'Logradouro exato mais proximo (Beco Arauto) deve ranquear #1');
assert.strictEqual(rankedArauto[1].title, 'Rua Arauto', 'Logradouro exato mais distante deve permanecer ordenado por proximidade no mesmo tier');

const aliasSpec = sandbox.AzContracts.buildScopedAddressQueries('Arauto');
assert(aliasSpec.scopedAliasQueries.some(q => /Beco Araujo/i.test(q)), 'Query Arauto deve incluir consulta alias scoped Beco Araujo');
const unrelatedAliasSpec = sandbox.AzContracts.buildScopedAddressQueries('Avenida Amazonas');
assert.strictEqual(unrelatedAliasSpec.scopedAliasQueries.length, 0, 'Consultas sem relacao nao disparam alias de Beco Araujo');

// 30) Auditoria de Numero Predial no QTH (extracao, normalizacao, fallback Overpass/Photon/IDB e S/N verificado)
assert.strictEqual(
  sandbox.AzContracts.extractHouseNumberFromReverseData({
    address: { road: 'Rua Platina', house_number: '1250', suburb: 'Calafate' }
  }, 'Rua Platina'),
  '1250',
  'Extrai address.house_number padrao'
);
assert.strictEqual(
  sandbox.AzContracts.extractHouseNumberFromReverseData({
    address: { road: 'Rua Platina', postcode: '30411-000' },
    extratags: { 'addr:housenumber': '1250' }
  }, 'Rua Platina'),
  '1250',
  'Extrai addr:housenumber via extratags ignorando CEP'
);
assert.strictEqual(
  sandbox.AzContracts.extractHouseNumberFromReverseData({
    address: { road: 'Rua Platina' },
    display_name: '1250, Rua Platina, Calafate, Belo Horizonte, 30411-000, Brasil'
  }, 'Rua Platina'),
  '1250',
  'Extrai numeral embutido no display_name correspondente a via'
);
assert.strictEqual(sandbox.AzContracts.isSameNormalizedRoad('R. Platina', 'Rua Platina, 1250'), true);
assert.strictEqual(sandbox.AzContracts.isSameNormalizedRoad('Beco Araujo', 'Beco Arauto'), true);
const ovAbbrevMatch = sandbox.AzContracts.pickHouseNumberFromOverpass([
  { type: 'node', lat: -19.9219, lon: -43.9639, tags: { 'addr:housenumber': '1250', 'addr:street': 'R. Platina' } },
  { type: 'node', lat: -19.9211, lon: -43.9641, tags: { 'addr:housenumber': '88', 'addr:street': 'Rua Outra' } }
], -19.9212, -43.9640, 'Rua Platina');
assert.strictEqual(ovAbbrevMatch.number, '1250', 'Overpass deve casar abreviacao R. Platina com Rua Platina dentro do raio estendido');

const phRevMatch = sandbox.AzContracts.pickHouseNumberFromPhoton([
  { geometry: { coordinates: [-43.9640, -19.9218] }, properties: { street: 'Rua Platina', housenumber: '1240' } },
  { geometry: { coordinates: [-43.9641, -19.9211] }, properties: { street: 'Rua Lateral', housenumber: '55' } }
], -19.9212, -43.9640, 'Rua Platina');
assert.strictEqual(phRevMatch.number, '1240', 'Photon reverse deve priorizar numeral da mesma via primaria');

assert.strictEqual(
  sandbox.AzContracts.formatUnifiedQthDisplay({
    street: 'Rua Platina',
    number: '1250',
    suburb: 'Calafate',
    city: 'Belo Horizonte'
  }),
  'Rua Platina, 1250 • Calafate - Belo Horizonte'
);
assert.strictEqual(
  sandbox.AzContracts.formatStreetWithNumber('Rua Platina, S/N', '1250'),
  'Rua Platina, 1250',
  'Numeral real deve substituir marcador S/N'
);
assert.strictEqual(
  sandbox.AzContracts.formatUnifiedQthDisplay({
    street: 'Alameda Parque Verde',
    number: 'S/N',
    numberKind: 'unnumbered',
    baseVerifiedNoNumber: true,
    suburb: 'Pampulha',
    city: 'Belo Horizonte'
  }),
  'Alameda Parque Verde, S/N • Pampulha - Belo Horizonte',
  'S/N exibido apenas quando baseVerifiedNoNumber estiver ativo'
);
const dictWithHouse = sandbox.AzContracts.applyScopedStreetDictionary({
  title: 'Beco Araujo, 45',
  roadName: 'Beco Araujo',
  subtitle: 'Pedreira Prado Lopes — Belo Horizonte',
  lat: -19.8992,
  lng: -43.9534,
  houseNumber: '45'
});
assert.strictEqual(dictWithHouse.roadName, 'Beco Arauto');
assert.strictEqual(dictWithHouse.title, 'Beco Arauto, 45');
assert.strictEqual(dictWithHouse.houseNumber, '45');

await sandbox.AzIdb.recordAddressSample({
  lat: -19.9355,
  lon: -43.9565,
  street: 'Rua Platina',
  number: '1250',
  suburb: 'Calafate',
  city: 'Belo Horizonte'
});
const idbPrefHit = await sandbox.AzIdb.lookupOfflineQth(-19.9365, -43.9565, { preferredRoad: 'Rua Platina', maxDistM: 180 });
assert(idbPrefHit && idbPrefHit.number === '1250', 'IDB deve recuperar numeral mais proximo da via preferida em triangulacao PC (~110m)');

// 29) Auditoria Final: Gemini key extraction/HTTP400 fallback/referrer msg, Group chunked photos & SVG ticks, GPS co-location margin, Notificacao lockscreen e Retornar
const cleanedQuotedKey = sandbox.AzNexoAi.saveConfig({ geminiKey: '"`AIzaSyUnitTestCleanKey_8889`"' });
assert.strictEqual(cleanedQuotedKey.geminiKey, 'AIzaSyUnitTestCleanKey_8889', 'cleanApiKey deve remover aspas/crases mesmo sem espacos');

sandbox.AzNexoAi.saveConfig({ provider: 'gemini', geminiKey: 'AIzaSyHttp400ModelRetryKey12' });
sandbox.fetch = async (url) => {
  if (String(url).includes('gemini-flash-lite-latest')) {
    return { ok: false, status: 400, json: async () => ({ error: { message: 'Invalid model argument for preview alias' } }) };
  }
  if (String(url).includes('gemini-2.0-flash:generateContent')) {
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Gemini 2.0 operacional via fallback.' }] } }] }) };
  }
  if (String(url).includes('/v1beta/models?pageSize=')) {
    return { ok: true, json: async () => ({ models: [{ name: 'models/gemini-2.0-flash', supportedGenerationMethods: ['generateContent'] }] }) };
  }
  return { ok: false, status: 404, json: async () => ({ error: { message: 'Model not found' } }) };
};
const gemNonKey400Res = await sandbox.AzNexoAi.askAi({ prompt: 'Teste fallback modelo 400' });
assert.strictEqual(gemNonKey400Res.ok, true, 'HTTP 400 de modelo/payload nao deve abortar fallback nem acusar chave invalida');
assert(gemNonKey400Res.text.includes('Gemini 2.0 operacional'));

sandbox.AzNexoAi.saveConfig({ provider: 'gemini', geminiKey: 'AIzaSyRefBlockedKey12345' });
sandbox.fetch = async () => ({
  ok: false,
  status: 403,
  json: async () => ({ error: { message: 'Requests from referer https://localhost/ are blocked (API_KEY_HTTP_REFERRER_BLOCKED)' } })
});
const gemRefBlocked = await sandbox.AzNexoAi.askAi({ prompt: 'Teste bloqueio referer' });
assert.strictEqual(gemRefBlocked.ok, false);
assert(gemRefBlocked.reason.includes('https://localhost'), 'Bloqueio HTTP Referer deve explicar restricao do app em localhost');

sandbox.AzNexoAi.saveConfig({ provider: 'gemini', geminiKey: 'AQ.Ab8VertexExpressRealKey99' });
sandbox.fetch = async (url) => {
  if (String(url).includes('aiplatform.googleapis.com') && String(url).includes('AQ.Ab8VertexExpressRealKey99')) {
    return { ok: true, json: async () => ({ candidates: [{ content: { parts: [{ text: 'Vertex Express OK' }] } }] }) };
  }
  return { ok: false, status: 400, json: async () => ({ error: { message: 'API key not valid' } }) };
};
const gemVertexAqRes = await sandbox.AzNexoAi.askAi({ prompt: 'Teste Vertex Express' });
assert.strictEqual(gemVertexAqRes.ok, true, 'Chave AQ. deve usar fallback Vertex Express quando generativelanguage recusar');
assert(gemVertexAqRes.text.includes('Vertex Express OK'));
sandbox.AzNexoAi.saveConfig({ provider: 'auto', geminiKey: '', openaiKey: '', groqKey: '' });

// Verificar contratos Android Lockscreen MessagingStyle + Intent OPEN_GROUP_CHAT + group-comms/map-layers
const plugJavaGroup = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
const mainJavaGroup = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java'), 'utf8');
assert(
  plugJavaGroup.includes('showGroupMessageNotification') &&
  plugJavaGroup.includes('clearGroupMessageNotifications') &&
  plugJavaGroup.includes('NotificationCompat.MessagingStyle') &&
  plugJavaGroup.includes('VISIBILITY_PUBLIC'),
  'AzimuteNativePlugin.java deve expor MessagingStyle VISIBILITY_PUBLIC para tela bloqueada e barra'
);
assert(
  mainJavaGroup.includes('br.com.azimute.app.OPEN_GROUP_CHAT') &&
  mainJavaGroup.includes('az_open_group_chat') &&
  mainJavaGroup.includes('onNewIntent'),
  'MainActivity.java deve abrir conversa do grupo ao tocar na notificacao'
);
const groupCommsSrc = fs.readFileSync(path.join(root, 'www/js/modules/group-comms.js'), 'utf8');
assert(
  groupCommsSrc.includes('onIncomingPacket') &&
  groupCommsSrc.includes('photo_chunk') &&
  groupCommsSrc.includes('msg_ack') &&
  groupCommsSrc.includes('msg_read') &&
  groupCommsSrc.includes('renderWaStatusTicksSvg'),
  'group-comms.js deve usar barramento onIncomingPacket, chunks de foto, ack/read e ticks SVG'
);
const mapLayersSrcAudit = fs.readFileSync(path.join(root, 'www/js/modules/map-layers.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/map/map-draw-geometries.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/map/map-floorplans-terrain.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/map/map-pins-editor.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/map/map-telemetry-ui.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/map/convergence-alerts.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/comms/webrtc-ptt.js'), 'utf8') + '\n' +
  fs.readFileSync(path.join(root, 'www/js/modules/comms/room-transport.js'), 'utf8');
assert(
  mapLayersSrcAudit.includes('buildMqttPublishFrame') &&
  !mapLayersSrcAudit.includes('[...mqttEncodeStr(topic)') &&
  mapLayersSrcAudit.includes('formatMateProximity') &&
  mapLayersSrcAudit.includes('formatElapsedDurationPt') &&
  mapLayersSrcAudit.includes('triggerAutoEnlaceCheckForMate') &&
  mapLayersSrcAudit.includes('runAutoStaticEnlaceSweep'),
  'map-layers.js deve montar frames MQTT sem spread estouro de pilha, formatar tempo em min/h e checar enlace automatico 60s'
);

// 30) Telefone clicavel no cartao APH/Operador + Grade 2x2 #azMateInspectActionsGrid + Config Telefonica
const profWithPhone = await sandbox.AzOperatorAccount.saveProfile({
  phone: '+55 31 99988-1122',
  emergencyContacts: ['+5531988880000']
});
assert.strictEqual(profWithPhone.phone, '+55 31 99988-1122', 'Perfil deve preservar telefone do operador');
const cardHtmlPhone = sandbox.AzOperatorAccount.buildMedicalCardHtml(
  {
    uid: 'op_phone_1',
    indicativo: 'SGT TEL',
    unitBpmCia: '18o BPM',
    phone: profWithPhone.phone,
    bloodType: 'O+',
    emergencyContacts: profWithPhone.emergencyContacts,
    authorizedGuarnicao: true
  },
  { inAuthorizedRoom: true }
);
assert(
  (cardHtmlPhone.includes('TELEFONE DO INTEGRANTE') || cardHtmlPhone.includes('TELEFONE DO OPERADOR')) &&
  cardHtmlPhone.includes('href="tel:+5531999881122"') &&
  cardHtmlPhone.includes('href="tel:+5531988880000"'),
  'buildMedicalCardHtml deve renderizar links tel: clicaveis para operador e contatos de emergencia'
);
const idxHtmlInspect = fs.readFileSync(path.join(root, 'www/index.html'), 'utf8');
const modCssInspect = fs.readFileSync(path.join(root, 'www/css/modules.css'), 'utf8');
const cfgHtmlPhone = fs.readFileSync(path.join(root, 'www/data/views/configuracoes-view.html'), 'utf8');
assert(
  idxHtmlInspect.includes('id="azMateInspectActionsGrid"') &&
  modCssInspect.includes('#azMateInspectActionsGrid') &&
  modCssInspect.includes('grid-template-columns: repeat(2, minmax(0, 1fr))') &&
  cfgHtmlPhone.includes('id="azCfgMedPhoneInput"'),
  'Grade 2x2 #azMateInspectActionsGrid e campo #azCfgMedPhoneInput devem estar configurados'
);
const swRaw3032 = fs.readFileSync(path.join(root, 'www/sw.js'), 'utf8');
assert(
  /azimute-app-shell-v7\.(6[5-9]|[7-9]\d)/.test(swRaw3032) &&
  swRaw3032.includes('./js/modules/tac/tac-team-panel.js') &&
  swRaw3032.includes('./js/core/az-transport.js') &&
  swRaw3032.includes('./js/core/nav-manager.js') &&
  swRaw3032.includes('./js/core/notification-audio-hub.js') &&
  swRaw3032.includes('./js/modules/safety/auth-access.js') &&
  swRaw3032.includes('./js/modules/nexo/nomad-calendar.js') &&
  swRaw3032.includes('./js/modules/safety/remote-device.js') &&
  swRaw3032.includes('notificationclick'),
  'sw.js deve estar atualizado para v7.65+ incluindo nomad-calendar e remote-device'
);

// Verificar Subsalas, Formas, Sync Late-Join (dedup + tombstones + IDB) e Trava/Tracados
await (async () => {
  const sentSyncPkts = [];
  const memPackages = new Map();
  const teamTac = {
    myId: 'u_late_1',
    myQra: 'ALFA-01',
    myColorId: 'azul',
    myShape: 'triangulo',
    mySubroomId: 'geral',
    mySubroomName: 'GERAL',
    commsScope: 'all',
    subrooms: [
      { id: 'geral', name: 'GERAL' },
      { id: 'alfa', name: 'EQUIPE 1 (ALFA)' }
    ],
    subroomsUpdatedAt: 1000,
    roomCode: 'TURNO22',
    roomJoined: true,
    roomJoinedAt: 1000,
    deletedIds: {},
    teammates: {},
    pins: [{ id: 'pin_local', label: 'LOCAL-NEW', lat: -19.92, lng: -43.93, updatedAt: 5000 }],
    terrainTraces: [],
    drawStrokes: [],
    tacticalGeoms: [],
    flags: [],
    mapTexts: [],
    circleCenter: null,
    circleRadius: 150,
    circleUpdatedAt: 0,
    waspItems: []
  };
  let mockTargets = [{ id: 'alv_local', title: 'ALVO 1', status: 'PENDENTE', lat: -19.91, lng: -43.94, updatedAt: 3000 }];
  const teamSandbox = vm.createContext({
    console, Date, Math, Set, Map, JSON, Promise, setTimeout, clearTimeout,
    localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } },
    AzIdb: {
      put: async (store, rec) => { memPackages.set(store + ':' + rec.id, JSON.parse(JSON.stringify(rec))); return true; },
      get: async (store, id) => { const v = memPackages.get(store + ':' + id); return v ? JSON.parse(JSON.stringify(v)) : null; }
    },
    AzAlvos: {
      loadTargets: () => mockTargets,
      saveTargets: (arr) => { mockTargets = arr; },
      syncMapMarkers: () => {}
    },
    AzTac: {
      tac: teamTac,
      TEAM_SHAPES: [
        { id: 'triangulo', label: 'Triângulo' },
        { id: 'quadrado', label: 'Quadrado' },
        { id: 'circulo', label: 'Círculo' }
      ],
      normalizeOperatorShape: (s) => (s === 'quadrado' || s === 'circulo' ? s : 'triangulo'),
      buildOperatorShapeSvg: (sh, hex) => `<svg data-sh="${sh}" fill="${hex}"></svg>`,
      getColorHex: (cid) => (cid === 'vermelho' ? '#EF4444' : '#3B82F6'),
      getEffectiveMyStatus: () => 'EM PATRULHA',
      getRoomOnlineCount: () => 2,
      isLocalOnlineInRoom: () => true,
      broadcastPacket: (pkt) => { sentSyncPkts.push(pkt); return true; },
      onClick: () => {},
      showToast: () => {},
      upsertTacticalPin: (p) => {
        const i = teamTac.pins.findIndex((x) => x.id === p.id);
        if (i === -1) teamTac.pins.push(p);
        else teamTac.pins[i] = p;
      },
      savePinsToStorage: () => {},
      saveTerrainTracesToStorage: () => {},
      renderTerrainTracesOnMaps: () => {},
      saveDrawStrokesToStorage: () => {},
      renderFreehandStrokes: () => {},
      renderTacticalGeomsOnMaps: () => {},
      renderFlagsOnMaps: () => {},
      renderMapTextsOnMaps: () => {},
      renderCircleOnMaps: (lng, lat, r) => { teamTac.circleCenter = { lng, lat }; teamTac.circleRadius = r; },
      serializeWaspItems: () => teamTac.waspItems,
      upsertWaspMarker: (w) => { if (!teamTac.waspItems.some((x) => x.id === w.id)) teamTac.waspItems.push(w); },
      saveWaspsToStorage: () => {},
      syncWaspHudBar: () => {},
      renderOnlineMembersList: () => {}
    },
    window: null,
    globalThis: null
  });
  teamSandbox.window = teamSandbox;
  teamSandbox.globalThis = teamSandbox;
  const tpCode = fs.readFileSync(path.join(wwwDir, 'js/modules/tac/tac-team-panel.js'), 'utf8');
  vm.runInContext(tpCode, teamSandbox, { filename: 'www/js/modules/tac/tac-team-panel.js' });
  const tp = teamSandbox.AzTeamPanel;
  assert(tp && typeof tp.addOrRenameSubroom === 'function', 'AzTeamPanel API deve existir');

  const createdSub = tp.addOrRenameSubroom(null, 'ROCAM TÁTICA', true);
  assert(createdSub && createdSub.name === 'ROCAM TÁTICA' && teamTac.mySubroomId === createdSub.id, 'Criacao de subsala customizada falhou');
  tp.addOrRenameSubroom(createdSub.id, 'EQUIPE BRAVO', true);
  assert.strictEqual(teamTac.mySubroomName, 'EQUIPE BRAVO', 'Renomeacao de subsala falhou');
  assert(sentSyncPkts.some((p) => p.kind === 'subrooms_sync'), 'Subsala deve transmitir subrooms_sync');

  // Testar merge idempotente (nao sobrescrever pin_local mais novo, aplicar trace/stroke/geom/alvo/circle novos e respeitar tombstone deletedIds)
  teamTac.deletedIds['pin_tombstone'] = 9000;
  const mergeRes = tp.mergeRoomStateSnapshot({
    subrooms: [{ id: 'geral', name: 'GERAL' }, { id: createdSub.id, name: 'EQUIPE BRAVO' }, { id: 'charlie', name: 'CHARLIE' }],
    subroomsUpdatedAt: Date.now(),
    pins: [
      { id: 'pin_local', label: 'STALE-OLDER', lat: -19.90, lng: -43.90, updatedAt: 1000 },
      { id: 'pin_new', label: 'BLOQUEIO', lat: -19.93, lng: -43.95, updatedAt: 6000 },
      { id: 'pin_tombstone', label: 'REMOVIDO', lat: -19.91, lng: -43.91, updatedAt: 4000 }
    ],
    terrainTraces: [{ id: 'trc_1', kind: 'beco', label: 'BECO 1', coords: [[-43.93, -19.92], [-43.931, -19.921]], color: '#38BDF8', width: 7, updatedAt: 7000 }],
    drawStrokes: [{ id: 'stk_1', coords: [[-43.93, -19.92], [-43.932, -19.922]], color: '#F59E0B', width: 6, updatedAt: 7000 }],
    tacticalGeoms: [{ id: 'g_1', shape: 'rect', lat: -19.92, lng: -43.93, widthM: 120, heightM: 80, color: '#22C55E', label: 'SETOR', updatedAt: 7000 }],
    circle: { center: { lng: -43.93, lat: -19.92 }, radius: 180, updatedAt: 7000 },
    alvos: [{ id: 'alv_2', title: 'ALVO COMPARTILHADO', status: 'EM ANDAMENTO', lat: -19.921, lng: -43.931, updatedAt: 7000 }]
  }, { silent: true });

  assert(mergeRes.mergedCount >= 6, 'Late-join merge deve sincronizar todos os novos artefatos: ' + JSON.stringify(mergeRes));
  assert.strictEqual(teamTac.pins.find((p) => p.id === 'pin_local').label, 'LOCAL-NEW', 'Merge nao deve sobrescrever marcador local mais recente');
  assert(!teamTac.pins.some((p) => p.id === 'pin_tombstone'), 'Tombstone deletedIds deve impedir ressurreicao de item excluido');
  assert(teamTac.terrainTraces.some((t) => t.id === 'trc_1' && t.width === 7), 'Terrain trace deve ser recuperado com espessura no late-join');
  assert(mockTargets.some((a) => a.id === 'alv_2'), 'Alvos devem ser recuperados no late-join');
  assert(teamTac.subrooms.some((s) => s.id === 'charlie'), 'Subsalas devem sincronizar no late-join');

  // IDB persistence round-trip
  const idbSaved = await tp.saveRoomStateIdbNow();
  assert.strictEqual(idbSaved, true, 'saveRoomStateIdbNow deve gravar snapshot no AzIdb');
  teamTac.pins = [];
  teamTac.terrainTraces = [];
  teamTac.drawStrokes = [];
  teamTac.circleCenter = null;
  const restoredIdb = await tp.restoreRoomStateFromIdb('TURNO22');
  assert(restoredIdb.restored && teamTac.pins.some((p) => p.id === 'pin_new') && teamTac.terrainTraces.some((t) => t.id === 'trc_1'), 'Restore offline IDB deve recuperar pinos e tracados');

  // Verificar contratos no codigo-fonte (halo escuro nos tracados, "vermelho" -> #EF4444, trava de cor e barra FINALIZAR)
  assert(
    mapLayersSrcAudit.includes('if (id === "vermelho") return "#EF4444"') &&
    mapLayersSrcAudit.includes('az-trc-beco-halo') &&
    mapLayersSrcAudit.includes('az-tac-draw-halo') &&
    mapLayersSrcAudit.includes('finishActiveTacticalTool') &&
    groupCommsSrc.includes('COR TRAVADA NA SALA') &&
    idxHtmlInspect.includes('FINALIZAR') &&
    idxHtmlInspect.includes('id="azTeamSummaryOpenBtn"'),
    'Contratos de tracados de alto contraste, prioridade vermelha global, trava de cor e barra FINALIZAR devem existir'
  );
})();

// Verificar motor de PTT pelo botao do fone P2 (JS bridge + guardas + nativo Android + manifest CI)
await (async () => {
  const p2StartIdx = groupCommsSrc.indexOf('let _hwPttDownAt = 0;');
  const p2EndMarker = 'window.AzPttBridge = {';
  const p2EndIdx = groupCommsSrc.indexOf(p2EndMarker, p2StartIdx);
  const p2CloseIdx = groupCommsSrc.indexOf('};', p2EndIdx);
  assert(p2StartIdx > 0 && p2EndIdx > p2StartIdx && p2CloseIdx > p2EndIdx, 'Bloco P2 AzPttBridge deve existir em group-comms.js');
  const p2BlockSrc = groupCommsSrc.slice(p2StartIdx, p2CloseIdx + 2);

  let fakeNow = 10000;
  let armNativeCalls = 0;
  let audioPlayCalls = 0;
  let rogerTones = [];
  let startPttCalls = 0;
  let stopPttCalls = 0;
  const docListeners = {};
  const winListeners = {};
  const mediaHandlers = {};
  const p2Tac = {
    roomCode: 'SALA-P2',
    isRecordingPtt: false,
    _pttStarting: false,
    _pttCancelRequested: false
  };
  const p2Store = new Map();
  const p2Sandbox = vm.createContext({
    console,
    Math,
    Number,
    Boolean,
    String,
    Uint8Array,
    localStorage: {
      getItem: (k) => (p2Store.has(k) ? p2Store.get(k) : null),
      setItem: (k, v) => { p2Store.set(k, String(v)); },
      removeItem: (k) => { p2Store.delete(k); }
    },
    btoa: (str) => Buffer.from(str, 'binary').toString('base64'),
    Date: Object.assign(function () { return new Date(fakeNow); }, { now: () => fakeNow }),
    Audio: function (url) {
      this.src = url;
      this.preload = '';
      this.volume = 1;
      this.play = () => { audioPlayCalls++; return Promise.resolve(); };
      this.pause = () => {};
    },
    tac: p2Tac,
    isMapTabVisible: () => true,
    showToast: () => {},
    startSelectedPtt: () => {
      startPttCalls++;
      p2Tac._pttStarting = true;
      p2Tac.isRecordingPtt = true;
      p2Tac._pttStarting = false;
    },
    stopSelectedPtt: () => {
      stopPttCalls++;
      p2Tac.isRecordingPtt = false;
      p2Tac._pttStarting = false;
      try { p2Sandbox.window.AzPttBridge?.resetHardwareHoldState?.(); } catch (_) {}
    },
    MediaMetadata: function (meta) { Object.assign(this, meta); },
    navigator: {
      mediaSession: {
        metadata: null,
        playbackState: 'none',
        setActionHandler: (act, fn) => { mediaHandlers[act] = fn; }
      }
    },
    document: {
      getElementById: () => null,
      addEventListener: (ev, fn) => { (docListeners[ev] = docListeners[ev] || []).push(fn); }
    },
    window: {
      Capacitor: {
        isNativePlatform: () => true,
        Plugins: {
          AzimuteNative: { armHardwarePtt: async () => { armNativeCalls++; return { ok: true }; } }
        }
      },
      AzTac: { playTone: (f1, f2, dur, gain) => rogerTones.push([f1, f2, dur, gain]) },
      addEventListener: (ev, fn) => { (winListeners[ev] = winListeners[ev] || []).push(fn); }
    }
  });
  p2Sandbox.window.MediaMetadata = p2Sandbox.MediaMetadata;
  vm.runInContext(p2BlockSrc, p2Sandbox, { filename: 'p2-headset-block.js' });

  const bridge = p2Sandbox.window.AzPttBridge;
  assert(bridge && typeof bridge.armP2HeadsetSession === 'function', 'AzPttBridge.armP2HeadsetSession deve ser exposto');
  assert.strictEqual(bridge.armP2HeadsetSession(), true, 'armP2HeadsetSession deve retornar true');
  await Promise.resolve();
  assert.strictEqual(armNativeCalls, 1, 'armP2HeadsetSession deve chamar AzimuteNative.armHardwarePtt()');
  assert(audioPlayCalls >= 1, 'armP2HeadsetSession deve desbloquear audio silencioso para foco de MediaSession');
  assert.strictEqual(p2Sandbox.navigator.mediaSession.metadata.title, 'AZIMUTE RÁDIO PTT');

  // Guardas contra teclas digitadas ('u', 'o', 'v') e aceitacao de botoes P2
  assert.strictEqual(bridge.isP2HeadsetKeyEvent({ key: 'u', code: 'KeyU', keyCode: 85 }), false);
  assert.strictEqual(bridge.isP2HeadsetKeyEvent({ key: 'o', code: 'KeyO', keyCode: 79 }), false);
  assert.strictEqual(bridge.isP2HeadsetKeyEvent({ key: 'v', code: 'KeyV', keyCode: 86 }), false);
  assert.strictEqual(bridge.isP2HeadsetKeyEvent({ key: 'HeadsetHook', code: '', keyCode: 79 }), true);
  assert.strictEqual(bridge.isP2HeadsetKeyEvent({ key: 'Unidentified', code: '', keyCode: 179 }), true);
  assert.strictEqual(bridge.isP2HeadsetKeyEvent({ key: 'MediaTrackNext', code: 'MediaTrackNext', keyCode: 87 }), true);

  // Toque rapido P2 (<350ms): dispara TX no down, ignora colisao mediaSession em +60ms, mantem latch no up, encerra no proximo down
  fakeNow = 20000;
  assert.strictEqual(bridge.handleHardwarePttEvent('down', 79, { fromNative: false }), true);
  assert.strictEqual(p2Tac.isRecordingPtt, true);
  assert.strictEqual(startPttCalls, 1);
  fakeNow = 20060;
  assert(typeof mediaHandlers.play === 'function', 'Handler play do mediaSession deve estar registrado');
  mediaHandlers.play();
  assert.strictEqual(p2Tac.isRecordingPtt, true, 'Colisao mediaSession < 380ms nao deve derrubar TX');
  fakeNow = 20150;
  bridge.handleHardwarePttEvent('up', 79, { fromNative: false });
  assert.strictEqual(p2Tac.isRecordingPtt, true, 'Toque rapido P2 (<350ms) deve manter TX em modo latch');
  fakeNow = 20600;
  bridge.handleHardwarePttEvent('down', 79, { fromNative: false });
  assert.strictEqual(p2Tac.isRecordingPtt, false, 'Segundo toque P2 deve encerrar TX');
  bridge.handleHardwarePttEvent('up', 79, { fromNative: false });

  // Segurar P2 (>=350ms): transmite enquanto pressionado e solta ao liberar
  fakeNow = 30000;
  bridge.handleHardwarePttEvent('down', 85, { fromNative: false });
  assert.strictEqual(p2Tac.isRecordingPtt, true);
  fakeNow = 30450;
  bridge.handleHardwarePttEvent('up', 85, { fromNative: false });
  assert.strictEqual(p2Tac.isRecordingPtt, false, 'Soltar apos >=350ms deve encerrar TX automaticamente');
  assert.strictEqual(p2Store.get('az_radio_beep'), 'false', 'Bip pos-cambio deve iniciar silenciado por padrao');
  assert.strictEqual(rogerTones.length, 0, 'Com az_radio_beep=false, roger beep nao deve ser reproduzido');

  // Bipes de radio e roger beep permanecem silenciados globalmente ate construcao da rede por sinal de radio
  p2Sandbox.localStorage.setItem('az_radio_beep', 'true');
  fakeNow = 31000;
  bridge.handleHardwarePttEvent('down', 85, { fromNative: false });
  assert.strictEqual(p2Tac.isRecordingPtt, true);
  fakeNow = 31450;
  bridge.handleHardwarePttEvent('up', 85, { fromNative: false });
  assert.strictEqual(p2Tac.isRecordingPtt, false);
  assert.strictEqual(rogerTones.length, 0, 'Roger beep permanece silenciado globalmente');

  // Verificar cancelamento sincrono caso pare antes da permissao async resolver + hook na entrada da sala
  assert(
    mapLayersSrcAudit.includes('tac._pttStarting = true;') &&
    mapLayersSrcAudit.includes('tac._pttCancelRequested = true;') &&
    mapLayersSrcAudit.includes('window.AzPttBridge.armP2HeadsetSession()') &&
    mapLayersSrcAudit.includes('window.AzPttBridge?.resetHardwareHoldState?.()'),
    'map-layers.js deve proteger corrida async _pttStarting/_pttCancelRequested e armar fone P2 ao entrar na sala'
  );

  // Verificar arquivos nativos Android e CI do APK
  const mainActSrc = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java'), 'utf8');
  const receiverSrc = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteMediaButtonReceiver.java'), 'utf8');
  const ovlSrc = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteOverlayService.java'), 'utf8');
  const nativePlugSrc = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
  const apkYmlSrc = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');
  assert(
    mainActSrc.includes('armP2AudioFocusAndSession()') &&
    mainActSrc.includes('requestAudioFocus') &&
    mainActSrc.includes('setMediaButtonReceiver') &&
    (mainActSrc.match(/(?:public|protected)\s+void\s+onNewIntent\s*\(/g) || []).length === 1 &&
    nativePlugSrc.includes('public void armHardwarePtt(') &&
    receiverSrc.includes('Intent.ACTION_MEDIA_BUTTON') &&
    ovlSrc.includes('initOverlayMediaSession()') &&
    ovlSrc.includes('dispatchExternalP2Key(') &&
    ovlSrc.includes('playOverlayRogerTone(') &&
    apkYmlSrc.includes('AzimuteMediaButtonReceiver'),
    'Camada nativa Android e build-apk.yml devem integrar MediaButtonReceiver, AudioFocus, OverlayService e MainActivity sem onNewIntent duplicado'
  );
})();

// Verificar parser multi-frame MQTT (CONNACK + SUBACK + multiplos PUBLISH) via AzTransport, K9 oculto por padrao e estabilidade de mapa
(() => {
  assert(
    mapLayersSrcAudit.includes('window.AzTransport.decodeMqttIncomingFrames') &&
    mapLayersSrcAudit.includes('window.AzTransport.buildMqttPublishFrame') &&
    mapLayersSrcAudit.includes('window.AzTransport.getBrokerConfig') &&
    mapLayersSrcAudit.includes('window.AzTransport.bindResumeLifecycle'),
    'map-layers.js deve delegar broker config, framing MQTT e retomada para window.AzTransport'
  );

  function makePublish(topic, payloadStr) {
    const tb = Buffer.from(topic, 'utf8');
    const pb = Buffer.from(payloadStr, 'utf8');
    const rem = 2 + tb.length + pb.length;
    assert(rem < 128);
    return Buffer.concat([
      Buffer.from([0x30, rem, (tb.length >> 8) & 0xff, tb.length & 0xff]),
      tb,
      pb
    ]);
  }

  // Quadro coalescido: CONNACK OK + SUBACK + 2 PUBLISH diferentes em um unico WebSocket frame
  const connackOk = Buffer.from([0x20, 0x02, 0x00, 0x00]);
  const suback = Buffer.from([0x90, 0x03, 0x00, 0x01, 0x00]);
  const pub1 = makePublish('azimute/v3/turno/abc123', '{"kind":"pos","uid":"u4"}');
  const pub2 = makePublish('azimute/v3/turno/abc123', '{"kind":"state_sync_res","ok":true}');
  const combined = new Uint8Array(Buffer.concat([connackOk, suback, pub1, pub2]));
  const decoded = sandbox.AzTransport.decodeMqttIncomingFrames(combined);
  assert.strictEqual(decoded.length, 4, 'Todos os 4 quadros MQTT coalescidos devem ser decodificados');
  assert.strictEqual(decoded[0].type, 'CONNACK');
  assert.strictEqual(decoded[0].returnCode, 0);
  assert.strictEqual(decoded[1].type, 'SUBACK');
  assert.strictEqual(decoded[2].type, 'PUBLISH');
  assert.strictEqual(Buffer.from(decoded[2].payload).toString('utf8'), '{"kind":"pos","uid":"u4"}');
  assert.strictEqual(decoded[3].type, 'PUBLISH');
  assert.strictEqual(Buffer.from(decoded[3].payload).toString('utf8'), '{"kind":"state_sync_res","ok":true}');

  // CONNACK recusado pelo broker (codigo 5)
  const rej = sandbox.AzTransport.decodeMqttIncomingFrames(new Uint8Array([0x20, 0x02, 0x00, 0x05]));
  assert.strictEqual(rej[0].type, 'CONNACK');
  assert.strictEqual(rej[0].returnCode, 5);

  const mapCoreSrcAudit = fs.readFileSync(path.join(root, 'www/js/modules/map-core.js'), 'utf8');
  const tokensCssAudit = fs.readFileSync(path.join(root, 'www/css/tokens.css'), 'utf8');
  assert(
    modCssInspect.includes('#azTacHudToast') &&
    modCssInspect.includes('var(--az-z-toast, 100120) !important') &&
    tokensCssAudit.includes('--az-z-toast: 100120;') &&
    modCssInspect.includes('pointer-events: none') &&
    mapCoreSrcAudit.includes('_lastCamEaseUntilMs') &&
    mapLayersSrcAudit.includes('_lastBhEmptyCleared') &&
    mapLayersSrcAudit.includes('_lastVisualSig') &&
    mapLayersSrcAudit.includes('clearRoomMetaEntry(oldRoom)'),
    'Toast visivel acima dos modais, chip K9 oculto por padrao, protecao de easing e limpeza de sessao devem existir'
  );
})();

// Verificar assinatura fixa Android, keystore.properties, .gitignore e versionamento incremental
(() => {
  const rootGitignore = fs.readFileSync(path.join(root, '.gitignore'), 'utf8');
  const androidGitignore = fs.readFileSync(path.join(root, 'native/android/android.gitignore'), 'utf8');
  const ksExample = fs.readFileSync(path.join(root, 'native/android/keystore.properties.example'), 'utf8');
  const verPropsRaw = fs.readFileSync(path.join(root, 'native/android/version.properties'), 'utf8');
  const capJson = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));
  const apkWorkflow = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');

  for (const gi of [rootGitignore, androidGitignore]) {
    for (const pat of ['*.jks', '*.keystore', 'keystore.properties']) {
      assert(gi.includes(pat), `Protecao Git obrigatoria ausente no .gitignore: ${pat}`);
    }
  }
  const ksExampleProps = parsePropertiesFile(ksExample);
  for (const reqField of ['storeFile', 'storePassword', 'keyAlias', 'keyPassword']) {
    assert(Boolean(ksExampleProps[reqField]), `Campo obrigatorio ausente em keystore.properties.example: ${reqField}`);
  }

  const parsedVer = parsePropertiesFile(verPropsRaw);
  const validVer = validateVersionConfig(parsedVer, capJson.appId);
  assert.strictEqual(validVer.applicationId, 'br.com.azimute.app');
  assert(validVer.versionCode >= 2, 'VERSION_CODE deve estar >= 2 para suportar atualizacao sobre builds anteriores');

  const sampleCapGradle = [
    "apply plugin: 'com.android.application'",
    '',
    'android {',
    '    namespace "br.com.azimute.app"',
    '    compileSdk rootProject.ext.compileSdkVersion',
    '    defaultConfig {',
    '        applicationId "br.com.azimute.app"',
    '        minSdkVersion rootProject.ext.minSdkVersion',
    '        targetSdkVersion rootProject.ext.targetSdkVersion',
    '        versionCode 1',
    '        versionName "1.0"',
    '    }',
    '    buildTypes {',
    '        debug {',
    '            minifyEnabled false',
    '        }',
    '        release {',
    '            minifyEnabled false',
    "            proguardFiles getDefaultProguardFile('proguard-android.txt'), 'proguard-rules.pro'",
    '        }',
    '    }',
    '}',
    '',
    'dependencies {',
    '    implementation "androidx.appcompat:appcompat:1.6.1"',
    '}'
  ].join('\n');

  const patchedOnce = patchAppBuildGradle(sampleCapGradle, validVer);
  assert(patchedOnce.includes('rootProject.file("keystore.properties")'), 'Deve ler android/keystore.properties via rootProject.file');
  assert(patchedOnce.includes('project.findProperty("az.signing.store.file")'), 'Deve manter suporte a -Paz.signing.store.file do CI');
  assert(patchedOnce.includes(`versionCode ${validVer.versionCode}`), 'Deve aplicar VERSION_CODE de version.properties');
  assert(patchedOnce.includes(`versionName "${validVer.versionName}"`), 'Deve aplicar VERSION_NAME de version.properties');

  // Garantir que signingConfig signingConfigs.release ficou dentro de buildTypes.release e NAO dentro de signingConfigs.release
  const signStart = patchedOnce.indexOf('signingConfigs {');
  const buildTypesStart = patchedOnce.indexOf('buildTypes {');
  assert(signStart > 0 && buildTypesStart > signStart, 'signingConfigs deve aparecer antes de buildTypes');
  const signSection = patchedOnce.slice(signStart, buildTypesStart);
  const buildTypesSection = patchedOnce.slice(buildTypesStart);
  assert(!signSection.includes('signingConfig signingConfigs.release'), 'signingConfigs.release nao pode referenciar a si mesmo');
  assert(buildTypesSection.includes('signingConfig signingConfigs.release'), 'buildTypes.release deve aplicar signingConfigs.release');
  assert(patchedOnce.includes('com.google.mlkit:text-recognition:16.0.1'), 'Dependencia ML Kit text-recognition preservada');
  assert(patchedOnce.includes('androidx.browser:browser:1.8.0'), 'Dependencia Custom Tabs androidx.browser preservada');

  // Idempotencia na segunda execucao (incrementando versao)
  const patchedTwice = patchAppBuildGradle(patchedOnce, {
    applicationId: 'br.com.azimute.app',
    versionCode: validVer.versionCode + 1,
    versionName: '3.0.2'
  });
  assert.strictEqual((patchedTwice.match(/signingConfigs\s*\{/g) || []).length, 1, 'Nao pode duplicar signingConfigs');
  assert.strictEqual((patchedTwice.match(/azKeystorePropertiesFile/g) || []).length > 0, true);
  assert.strictEqual((patchedTwice.match(/def azKeystorePropertiesFile/g) || []).length, 1, 'Nao pode duplicar loader');
  assert.strictEqual((patchedTwice.match(/Versionamento AZIMUTE/g) || []).length, 1, 'Nao pode duplicar comentario de versao');
  assert(patchedTwice.includes(`versionCode ${validVer.versionCode + 1}`));
  assert(patchedTwice.includes('versionName "3.0.2"'));

  assert(apkWorkflow.includes('node native/android/configure-gradle.mjs'), 'Workflow build-apk.yml deve invocar configure-gradle.mjs');
})();

// Etapa 1: Verificar AzTransport centralizado (broker config, AUTH MQTT, ICE/TURN, frame binario e retomada debounced)
await (async () => {
  const tr = sandbox.AzTransport;
  assert(tr && typeof tr.getBrokerConfig === 'function', 'AzTransport deve estar exposto no sandbox');

  const opAccSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/safety/operator-account.js'), 'utf8');
  const droneRxSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/drone-live-rx.js'), 'utf8');
  const djiIngestSrc = fs.readFileSync(path.join(wwwDir, 'js/modules/dji-m3e-ingest.js'), 'utf8');
  assert(
    opAccSrc.includes('AzTransport.createMqttClient') &&
    !opAccSrc.includes('mqttStrBytes') &&
    !opAccSrc.includes('mqttVarLen'),
    'operator-account.js deve usar AzTransport.createMqttClient sem duplicar parser MQTT'
  );
  assert(
    droneRxSrc.includes('AzTransport.getIceServers') &&
    !droneRxSrc.includes('stun.l.google.com') &&
    djiIngestSrc.includes('AzTransport.getIceServers') &&
    !djiIngestSrc.includes('stun.l.google.com') &&
    !mapLayersSrcAudit.includes('stun.l.google.com'),
    'Servidores ICE/STUN devem existir apenas em AzTransport'
  );

  // Configuracao de broker + evento no barramento runtime
  let updatedBrokerEv = null;
  const offBrokerEv = sandbox.AzRuntime.events.on('transport:broker-updated', (cfg) => { updatedBrokerEv = cfg; });
  const savedCfg = tr.saveBrokerConfig({
    wsUrl: 'wss://hivemq.azimute.local:8884/mqtt',
    tlsPort: 8884,
    username: 'pmmg_op',
    password: 'segredo_teste',
    tenantPrefix: '/18bpm/ops/'
  });
  offBrokerEv();
  assert.strictEqual(savedCfg.tlsHost, 'hivemq.azimute.local');
  assert.strictEqual(savedCfg.tlsPort, 8884);
  assert.strictEqual(savedCfg.tenantPrefix, '18bpm/ops');
  assert.strictEqual(savedCfg.customEnabled, true);
  assert.strictEqual(updatedBrokerEv && updatedBrokerEv.username, 'pmmg_op');

  // Quadro CONNECT MQTT 3.1.1 com flags username/password (0xC2) vs anonimo (0x02)
  const connAuth = tr.buildMqttConnectFrame('az_cli_1', savedCfg, 45);
  assert.strictEqual(connAuth[0], 0x10);
  // Variable header inicia apos fixed header + 1-byte remLen: protocolo MQTT (6 bytes) + level (1 byte) + flags (1 byte)
  assert.strictEqual(connAuth[9], 0xc2, 'CONNECT com username e password deve ativar flags 0x80 | 0x40 | 0x02');
  assert(Buffer.from(connAuth).includes(Buffer.from('pmmg_op', 'utf8')));
  assert(Buffer.from(connAuth).includes(Buffer.from('segredo_teste', 'utf8')));

  const connAnon = tr.buildMqttConnectFrame('az_cli_2', { username: '', password: '' }, 60);
  assert.strictEqual(connAnon[9], 0x02, 'CONNECT anonimo deve usar flags 0x02');

  // Quadro SUBSCRIBE + PUBLISH binario sem spread + round-trip decodeMqttIncomingFrames
  const subFrame = tr.buildMqttSubscribeFrame(3, '18bpm/ops/turno/h1', 0);
  assert.strictEqual(subFrame[0], 0x82);
  const binPcm = new Uint8Array([0xaa, 0xbb, 0xcc, 0xdd, 0xee]);
  const binPub = tr.buildMqttPublishFrame('18bpm/ops/pcm/h1', binPcm);
  const decBin = tr.decodeMqttIncomingFrames(binPub);
  assert.strictEqual(decBin.length, 1);
  assert.strictEqual(decBin[0].type, 'PUBLISH');
  assert.strictEqual(decBin[0].topic, '18bpm/ops/pcm/h1');
  assert.deepStrictEqual(Array.from(decBin[0].payload), [0xaa, 0xbb, 0xcc, 0xdd, 0xee]);

  // Servidores ICE / TURN centralizados e imutaveis por copia
  const defIce = tr.getIceServers();
  assert(defIce.length >= 2 && String(defIce[0].urls).includes('stun:'));
  tr.saveIceServers([{ urls: 'turn:turn.azimute.local:3478', username: 'u1', credential: 'c1' }]);
  const customIce = tr.getIceServers();
  assert.strictEqual(customIce.length, 1);
  assert.strictEqual(customIce[0].urls, 'turn:turn.azimute.local:3478');
  customIce[0].urls = 'mutated';
  assert.strictEqual(tr.getIceServers()[0].urls, 'turn:turn.azimute.local:3478');
  tr.saveIceServers([]);
  assert(tr.getIceServers().length >= 2, 'Reset vazio de ICE deve restaurar STUN padrao');

  // Ciclo de vida debounced: tempestade de visibility + pageshow + focus + online -> 1 unica retomada
  const makeEmitter = () => {
    const map = {};
    return {
      hidden: false,
      visibilityState: 'visible',
      addEventListener(ev, fn) { (map[ev] = map[ev] || []).push(fn); },
      removeEventListener(ev, fn) { if (map[ev]) map[ev] = map[ev].filter((x) => x !== fn); },
      emit(ev) { (map[ev] || []).forEach((fn) => fn()); }
    };
  };
  const mockWin = makeEmitter();
  const mockDoc = makeEmitter();
  let resumeCalls = 0;
  let lastResumeInfo = null;
  let offlineCalls = 0;
  let hiddenCalls = 0;
  const lc = tr.bindResumeLifecycle({
    win: mockWin,
    doc: mockDoc,
    debounceMs: 25,
    onHidden: () => { hiddenCalls++; },
    onOffline: () => { offlineCalls++; },
    onResume: (info) => { resumeCalls++; lastResumeInfo = info; }
  });
  mockWin.emit('offline');
  assert.strictEqual(offlineCalls, 1, 'Evento offline deve disparar imediatamente');
  mockDoc.emit('visibilitychange');
  mockWin.emit('pageshow');
  mockWin.emit('focus');
  mockWin.emit('online');
  await new Promise((resolve) => setTimeout(resolve, 65));
  assert.strictEqual(resumeCalls, 1, 'Burst simultaneo de retomada deve coalescer em 1 chamada');
  assert.strictEqual(lastResumeInfo && lastResumeInfo.fromOnline, true);
  mockDoc.hidden = true;
  mockDoc.visibilityState = 'hidden';
  mockDoc.emit('visibilitychange');
  assert.strictEqual(hiddenCalls, 1, 'Evento hidden deve cancelar animacoes imediatamente');
  lc.dispose();

  // Restaurar configuracao padrao de broker no localStorage de teste
  sandbox.localStorage.removeItem(tr.BROKER_CFG_KEY);
})();

// Etapa 2: Validar escala unica de z-index, Safe-Area combinada, desbloqueio de stacking contexts e Insets no MainActivity
(() => {
  const tokensCss = fs.readFileSync(path.join(wwwDir, 'css/tokens.css'), 'utf8');
  const baseCss = fs.readFileSync(path.join(wwwDir, 'css/base.css'), 'utf8');
  const layoutCss = fs.readFileSync(path.join(wwwDir, 'css/layout.css'), 'utf8');
  const idxHtml = fs.readFileSync(path.join(wwwDir, 'index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(wwwDir, 'js/app.js'), 'utf8');
  const mainJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java'), 'utf8');

  // Escala estritamente crescente em tokens.css
  const zOrder = [
    'map-base', 'map-markers', 'edge-indicators', 'map-hud', 'app-chrome',
    'map-controls', 'map-popover', 'dock', 'modal-low', 'modal-mid',
    'modal-high', 'keyboard', 'pip', 'toast'
  ];
  let prevZ = -1;
  for (const key of zOrder) {
    const m = tokensCss.match(new RegExp(`--az-z-${key}:\\s*(\\d+);`));
    assert(m, `Token --az-z-${key} deve existir em tokens.css`);
    const val = Number(m[1]);
    assert(val > prevZ, `Token --az-z-${key} (${val}) deve ser maior que anterior (${prevZ})`);
    prevZ = val;
  }
  assert(
    tokensCss.includes('--az-native-top:') &&
    tokensCss.includes('--az-safe-top: max(env(safe-area-inset-top, 0px), var(--az-native-top))') &&
    tokensCss.includes('--az-safe-bottom: max(env(safe-area-inset-bottom, 0px), var(--az-native-bottom))'),
    'tokens.css deve combinar env(safe-area-inset-*) com --az-native-*'
  );
  assert(
    baseCss.includes('.min-h-screen { min-height: 100dvh; }') &&
    baseCss.includes('.z-\\[100080\\]'),
    'base.css deve proteger 100dvh e definir .z-[100080]'
  );

  // Ordem CSS e desbloqueio de stacking contexts em index.html e layout.css
  const posTailwind = idxHtml.indexOf('./css/tailwind.min.css');
  const posBase = idxHtml.indexOf('./css/base.css');
  assert(posTailwind > 0 && posBase > posTailwind, 'tailwind.min.css deve carregar antes de base/layout/modules.css');
  assert(idxHtml.includes('<div id="az-geo-module" class="az-geo-module relative">'), '#az-geo-module nao deve prender z-10');
  const posDroneEnd = idxHtml.indexOf('<div id="azAllyFlyoverBanner"');
  const posReconSug = idxHtml.indexOf('id="azReconAddressSuggestions"');
  assert(posReconSug > posDroneEnd && posDroneEnd > 0, '#azReconAddressSuggestions deve ficar fora do #azDroneHudBar');
  assert(
    layoutCss.includes('html body.az-map-fullscreen #az-geo-module') &&
    layoutCss.includes('z-index: auto !important') &&
    layoutCss.includes('contain: none !important') &&
    layoutCss.includes('max(var(--az-bnav-h, 58px), var(--az-safe-bottom, 0px))'),
    'layout.css deve destravar stacking contexts do mapa e usar var(--az-safe-*)'
  );

  // Android MainActivity: cutout + systemBars + ime + pushNativeInsetsToWebView + pular requestFullscreen duplicado no nativo
  assert(
    mainJava.includes('WindowInsetsCompat.Type.displayCutout()') &&
    mainJava.includes('pushNativeInsetsToWebView') &&
    mainJava.includes('--az-native-top') &&
    mainJava.includes('onPageFinished') &&
    appJs.includes('if (!isNativeApp)'),
    'MainActivity.java deve propagar WindowInsets/displayCutout e app.js evitar requestFullscreen redundante no APK'
  );
})();

// Etapa 3: PTT, Permissoes WebView/Runtime Android, Handoff Wake Word e Gravacao Discreta (Stealth)
await (async () => {
  const mainJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java'), 'utf8');
  const nativePlugJava = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
  const buildApkYml = fs.readFileSync(path.join(root, '.github/workflows/build-apk.yml'), 'utf8');
  const stealthSrc = fs.readFileSync(path.join(root, 'www/js/modules/safety/emergency-stealth.js'), 'utf8');
  const voiceSrc = fs.readFileSync(path.join(root, 'www/js/modules/voice/voice-tactical.js'), 'utf8');

  assert(
    mainJava.includes('RequestMultiplePermissions') &&
    mainJava.includes('webPermissionLauncher') &&
    mainJava.includes('pendingWebPermissionRequest') &&
    mainJava.includes('resolveWebPermissionRequest') &&
    mainJava.includes('webPermissionLauncher.launch('),
    'MainActivity.java deve solicitar permissoes de runtime RECORD_AUDIO/CAMERA ao interceptar PermissionRequest no WebView'
  );
  assert(
    nativePlugJava.includes('call.getBoolean("destroy", false)') &&
    nativePlugJava.includes('nativeSpeechRecognizer.cancel()') &&
    nativePlugJava.includes('nativeSpeechRecognizer.destroy()') &&
    nativePlugJava.includes('ret.put("permanentlyDenied", permanentlyDenied)') &&
    nativePlugJava.includes('shouldShowRequestPermissionRationale') &&
    nativePlugJava.includes('public void openAppSettings(PluginCall call)') &&
    nativePlugJava.includes('Settings.ACTION_APPLICATION_DETAILS_SETTINGS'),
    'AzimuteNativePlugin.java deve encerrar SpeechRecognizer antes de resolver stopNativeSpeech, sinalizar permanentlyDenied e expor openAppSettings'
  );
  assert(
    buildApkYml.includes('android.hardware.microphone') &&
    buildApkYml.includes('<uses-feature android:name="${f.name}" android:required="${f.required}" />'),
    'build-apk.yml deve declarar uses-feature android.hardware.microphone opcional no AndroidManifest'
  );
  assert(
    mapLayersSrcAudit.includes('permanentlyDenied: Boolean(res && res.permanentlyDenied)') &&
    mapLayersSrcAudit.includes('window.AzVoiceTactical.releaseMicrophoneForPtt') &&
    mapLayersSrcAudit.includes('openAppSettings') &&
    !mapLayersSrcAudit.includes('} catch (e) {\n      return { granted: true, reason: "" };'),
    'map-layers.js deve validar permissao nativa sem bypass silencioso no catch e liberar SpeechRecognizer antes do PTT'
  );
  assert(
    stealthSrc.includes('releaseMicrophoneForPtt') &&
    stealthSrc.includes('ensureMicrophoneAccess'),
    'emergency-stealth.js deve liberar Wake Word e validar permissao nativa antes de chamar getUserMedia'
  );

  // Sandbox comportamental de voice-tactical.js para Etapa 3
  let permMode = 'denied_permanent';
  let stopResolvedOrder = [];
  const capMock = {
    isNativePlatform: () => true,
    Plugins: {
      AzimuteNative: {
        ensureMicrophonePermission: async () => {
          if (permMode === 'throw') throw new Error('bridge_offline');
          if (permMode === 'denied_permanent') {
            return { granted: false, alreadyGranted: false, permanentlyDenied: true, error: 'Bloqueado no Android' };
          }
          return { granted: true, alreadyGranted: true, permanentlyDenied: false };
        },
        stopNativeSpeech: (opts) => new Promise((resolve) => {
          setTimeout(() => {
            stopResolvedOrder.push('stopped:' + Boolean(opts && opts.destroy));
            resolve({ ok: true, destroyed: Boolean(opts && opts.destroy) });
          }, 15);
        }),
        startNativeSpeech: async () => ({ ok: true }),
        addListener: () => ({ remove: () => {} })
      }
    }
  };
  const vtCtx = {
    Capacitor: capMock,
    navigator: { userAgent: 'Android', webdriver: false },
    localStorage: { getItem: () => null, setItem: () => {} },
    CustomEvent: function (t, init) { this.type = t; this.detail = init && init.detail; },
    dispatchEvent: () => true,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    setTimeout,
    clearTimeout,
    URL: { revokeObjectURL: () => {} },
    Audio: function () {}
  };
  vtCtx.window = vtCtx;
  vtCtx.self = vtCtx;
  vtCtx.globalThis = vtCtx;
  vm.createContext(vtCtx);
  vm.runInContext(voiceSrc, vtCtx);

  const permBlocked = await vtCtx.AzVoiceTactical.ensureMicrophoneAccess();
  assert.strictEqual(permBlocked.granted, false, 'Negacao nativa nunca pode virar granted=true');
  assert.strictEqual(permBlocked.permanentlyDenied, true, 'permanentlyDenied deve ser preservado');

  permMode = 'throw';
  const permThrown = await vtCtx.AzVoiceTactical.ensureMicrophoneAccess();
  assert.strictEqual(permThrown.granted, false, 'Excecao em ensureMicrophonePermission no nativo nunca pode dar bypass granted=true');

  permMode = 'granted';
  const permOk = await vtCtx.AzVoiceTactical.ensureMicrophoneAccess();
  assert.strictEqual(permOk.granted, true);

  vtCtx.AzVoiceTactical.startListening({ onResult: () => {}, onError: () => {} });
  await new Promise((r) => setTimeout(r, 10));
  await vtCtx.AzVoiceTactical.releaseMicrophoneForPtt();
  stopResolvedOrder.push('after_release');
  assert.strictEqual(stopResolvedOrder[0], 'stopped:true', 'releaseMicrophoneForPtt deve disparar stopNativeSpeech({ destroy: true })');
  assert.strictEqual(stopResolvedOrder[stopResolvedOrder.length - 1], 'after_release', 'releaseMicrophoneForPtt deve aguardar encerramento antes de liberar getUserMedia');

  capMock.isNativePlatform = () => false;
  permMode = 'throw';
  const webPerm = await vtCtx.AzVoiceTactical.ensureMicrophoneAccess();
  assert.strictEqual(webPerm.granted, true, 'Web nao-nativo continua permitindo prompt padrao do navegador');
})();

// Etapa 4: Bussola 3D sem inversao, Sensor Nativo Android (ROTATION_VECTOR), Gate isAbsolute e Rotacao Relativa de Aliados
(() => {
  const runtimeSrc = fs.readFileSync(path.join(root, 'www/js/core/az-runtime.js'), 'utf8');
  const orbeSrc = fs.readFileSync(path.join(root, 'www/js/modules/orientation-orbe.js'), 'utf8');
  const mapCoreSrc = fs.readFileSync(path.join(root, 'www/js/modules/map-core.js'), 'utf8');
  const nativePlugSrc4 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');

  assert(
    nativePlugSrc4.includes('Sensor.TYPE_ROTATION_VECTOR') &&
    nativePlugSrc4.includes('computeAzimuthDegFromRotMatrix') &&
    nativePlugSrc4.includes('public void startCompassWatch(PluginCall call)') &&
    nativePlugSrc4.includes('public void stopCompassWatch(PluginCall call)') &&
    nativePlugSrc4.includes('protected void handleOnPause()') &&
    nativePlugSrc4.includes('protected void handleOnResume()') &&
    nativePlugSrc4.includes('unregisterNativeCompassListener()'),
    'AzimuteNativePlugin.java deve expor bussola hardware TYPE_ROTATION_VECTOR com ciclo de vida handleOnPause/Resume/Destroy'
  );
  assert(
    orbeSrc.includes('AzRuntime.compass.computeHeading') &&
    orbeSrc.includes('data.isAbsolute === false') &&
    !orbeSrc.includes('angle = 90;'),
    'orientation-orbe.js deve delegar computeHeading, rejeitar eventos relativos e nao forcar angle=90'
  );
  assert(
    mapCoreSrc.includes('const uiOn = headingUpMode;') &&
    mapCoreSrc.includes('const baseSensor = normalizeAngle(rawCompassHeading);') &&
    mapCoreSrc.includes('const compassVal = normalizeAngle(rawCompassHeading + getActiveCalibrationOffset());') &&
    mapCoreSrc.includes('if (!data || data.isAbsolute !== true) return;') &&
    mapCoreSrc.includes('applyIncomingCompassReading('),
    'map-core.js deve atualizar headingUpBtn via headingUpMode, evitar soma duplicada de screenAngle e exigir isAbsolute=true'
  );
  assert(
    mapLayersSrcAudit.includes('computeRelativeMateHeading') &&
    mapLayersSrcAudit.includes('bindMapRotateMateSync') &&
    mapLayersSrcAudit.includes('_absHeading'),
    'map-layers.js deve rotacionar --mate-heading relativo ao map.getBearing() e sincronizar em map.on("rotate")'
  );

  // Teste comportamental da matematica 3D W3C em AzRuntime.compass across 0/90/180/270 + pitch -75..+135 + native sensor
  const norm360 = (d) => ((Number(d) % 360) + 360) % 360;
  const angDiff = (a, b) => ((b - a + 540) % 360) - 180;
  const matMul = (A, B) => {
    const C = [0, 0, 0, 0, 0, 0, 0, 0, 0];
    for (let r = 0; r < 3; r++) {
      for (let c = 0; c < 3; c++) {
        C[r * 3 + c] = A[r * 3] * B[c] + A[r * 3 + 1] * B[3 + c] + A[r * 3 + 2] * B[6 + c];
      }
    }
    return C;
  };
  const rotX = (deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [1, 0, 0, 0, c, -s, 0, s, c]; };
  const rotZ = (deg) => { const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
  const extractW3C = (R) => ({
    alpha: norm360((Math.atan2(-R[1], R[4]) * 180) / Math.PI),
    beta: (Math.asin(Math.max(-1, Math.min(1, R[7]))) * 180) / Math.PI,
    gamma: (Math.atan2(-R[6], R[8]) * 180) / Math.PI
  });

  const compassListeners = {};
  let fakeScreenAngle = 0;
  const rtCtx = {
    localStorage: { getItem: () => null, setItem: () => {} },
    screen: { orientation: { get angle() { return fakeScreenAngle; } } },
    DeviceOrientationEvent: function () {},
    Capacitor: {
      isNativePlatform: () => true,
      Plugins: {
        AzimuteNative: {
          startCompassWatch: async () => ({ ok: true, available: true }),
          stopCompassWatch: async () => ({ ok: true }),
          addListener: (evt, cb) => {
            compassListeners[evt] = cb;
            return { remove: () => { delete compassListeners[evt]; } };
          }
        }
      }
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    setTimeout,
    clearTimeout,
    console: { log: () => {}, warn: () => {}, error: () => {} }
  };
  rtCtx.window = rtCtx;
  rtCtx.self = rtCtx;
  rtCtx.globalThis = rtCtx;
  vm.createContext(rtCtx);
  vm.runInContext(runtimeSrc, rtCtx);

  let worstErrDeg = 0;
  for (const sAng of [0, 90, 180, 270]) {
    for (let az = 0; az < 360; az += 30) {
      for (let pitch = -75; pitch <= 135; pitch += 15) {
        const R = matMul(matMul(rotZ(-az), rotX(pitch)), rotZ(sAng));
        if (Math.abs(Math.abs(R[7]) - 1) < 0.03) continue;
        const w3 = extractW3C(R);
        const got = rtCtx.AzRuntime.compass.computeHeading(w3, sAng);
        const err = Math.abs(angDiff(az, got));
        if (err > worstErrDeg) worstErrDeg = err;
      }
    }
  }
  assert(worstErrDeg < 0.01, `Erro maximo 3D W3C deve ser < 0.01°, obtido ${worstErrDeg}`);

  // Garantir que roll puro (gamma=55, beta=0) em portrait nao de salto de 90 graus
  const rollHeading = rtCtx.AzRuntime.compass.computeHeading({ alpha: 0, beta: 0, gamma: 55 }, 0);
  assert(Math.abs(angDiff(0, rollHeading)) < 0.01, `Roll lateral sem pitch deve manter 0°, obtido ${rollHeading}`);

  // Testar prioridade do sensor nativo TYPE_ROTATION_VECTOR sobre fallback web
  const emittedHeadings = [];
  rtCtx.AzRuntime.compass.subscribe((d) => emittedHeadings.push(d));
  rtCtx.AzRuntime.compass.start();
  assert.strictEqual(typeof compassListeners.nativeCompassHeading, 'function', 'Deve assinar evento nativo nativeCompassHeading no Android APK');
  compassListeners.nativeCompassHeading({ headingDeg: 142.5, screenAngle: 0, isAbsolute: true });
  const lastH = emittedHeadings[emittedHeadings.length - 1];
  assert(lastH && lastH.isAbsolute === true && Math.abs(lastH.headingDeg - 142.5) < 0.01 && lastH.source === 'native_rotation_vector');
  rtCtx.AzRuntime.compass.stop();
})();

// Etapa 5: Ferramentas de desenho, Lapis, touch-action, estilo offline e persistencia local completa
(() => {
  const modulesCss5 = fs.readFileSync(path.join(root, 'www/css/modules.css'), 'utf8');
  const mapCoreSrc5 = fs.readFileSync(path.join(root, 'www/js/modules/map-core.js'), 'utf8');
  const penControlsSrc5 = fs.readFileSync(path.join(root, 'www/js/modules/tac/tac-pen-controls.js'), 'utf8');
  const appJs5 = fs.readFileSync(path.join(root, 'www/js/app.js'), 'utf8');

  assert(
    modulesCss5.includes('body.az-tool-armed #azGeoStage') &&
    modulesCss5.includes('touch-action: none !important;'),
    'modules.css deve impor touch-action: none !important para body.az-tool-armed acima de az-map-pan-locked'
  );
  assert(
    mapCoreSrc5.includes('buildDarkOfflineFallbackStyle()') &&
    mapCoreSrc5.replace(/\r\n/g, '\n').includes('(navigator.onLine === false)\n    ? buildDarkOfflineFallbackStyle()') &&
    mapCoreSrc5.includes('navigator.onLine === false ? 800 : 4200'),
    'map-core.js deve inicializar imediatamente com estilo escuro offline quando offline e manter watchdog em rede travada'
  );
  assert(
    mapLayersSrcAudit.includes('isAnyCanvasInputToolArmed') &&
    mapLayersSrcAudit.includes('az-tool-armed') &&
    mapLayersSrcAudit.includes('scheduleStyleRehydrate') &&
    mapLayersSrcAudit.includes('saveLocalTacJson') &&
    mapLayersSrcAudit.includes('az_tac_texts_v1') &&
    mapLayersSrcAudit.includes('az_tac_flags_v1') &&
    mapLayersSrcAudit.includes('az_tac_crumbs_v1') &&
    mapLayersSrcAudit.includes('az_tac_geoms_v1') &&
    mapLayersSrcAudit.includes('az_tac_circle_v1') &&
    mapLayersSrcAudit.includes('clearActiveBarToolData') &&
    mapLayersSrcAudit.includes('ev.touches && ev.touches.length === 1 && isAnyCanvasInputToolArmed()') &&
    mapLayersSrcAudit.includes('container.addEventListener("touchmove"') &&
    mapLayersSrcAudit.includes('if (ev.isPrimary !== false && !isFreeDrawing && !isErasing)'),
    'map-layers.js deve travar touch-action/touchstart/touchmove para todas as ferramentas, reagendar style.load, limpar activePointers e persistir sem sala'
  );
  assert(
    penControlsSrc5.includes('Az.clearActiveBarToolData') &&
    penControlsSrc5.includes('st.updatedAt = Date.now()') &&
    appJs5.includes('window.AzTac.syncAllMapsToolLocks'),
    'tac-pen-controls.js deve limpar contextualmente e atualizar updatedAt; app.js deve ressincronizar locks ao entrar no mapa'
  );
})();

// Etapa 6: Validar migracao EMQX Cloud Serverless privado, credenciais padrao, camada nativa, mute E2E e VERSION_CODE=3
(() => {
  const tr = sandbox.AzTransport;
  sandbox.localStorage.removeItem(tr.BROKER_CFG_KEY);

  const defCfg = tr.getBrokerConfig();
  assert.strictEqual(defCfg.wsUrl, 'wss://gff110ff.aka.us-east-1.emqxsl.com:8084/mqtt');
  assert.strictEqual(defCfg.tlsHost, 'gff110ff.aka.us-east-1.emqxsl.com');
  assert.strictEqual(defCfg.tlsPort, 8883);
  assert.strictEqual(defCfg.username, 'azimute_op');
  assert.strictEqual(defCfg.password, 'BLACKLIST1');
  assert.strictEqual(defCfg.customEnabled, false);

  const connDef = tr.buildMqttConnectFrame('az_priv_1', defCfg, 60);
  assert.strictEqual(connDef[9], 0xc2, 'CONNECT padrao privado deve ativar username+password (0xC2)');
  assert(Buffer.from(connDef).includes(Buffer.from('azimute_op', 'utf8')));
  assert(Buffer.from(connDef).includes(Buffer.from('BLACKLIST1', 'utf8')));

  // Auto-migracao de localStorage legado apontando para broker.emqx.io preservando tenantPrefix
  sandbox.localStorage.setItem(tr.BROKER_CFG_KEY, JSON.stringify({
    wsUrl: 'wss://broker.emqx.io:8084/mqtt',
    tlsHost: 'broker.emqx.io',
    tlsPort: 8883,
    username: '',
    password: '',
    tenantPrefix: '18bpm/tatico',
    customEnabled: false
  }));
  const migratedCfg = tr.getBrokerConfig();
  assert.strictEqual(migratedCfg.wsUrl, 'wss://gff110ff.aka.us-east-1.emqxsl.com:8084/mqtt');
  assert.strictEqual(migratedCfg.tlsHost, 'gff110ff.aka.us-east-1.emqxsl.com');
  assert.strictEqual(migratedCfg.tlsPort, 8883);
  assert.strictEqual(migratedCfg.username, 'azimute_op');
  assert.strictEqual(migratedCfg.password, 'BLACKLIST1');
  assert.strictEqual(migratedCfg.tenantPrefix, '18bpm/tatico');
  assert.strictEqual(migratedCfg.customEnabled, false);
  const storedAfterMig = JSON.parse(sandbox.localStorage.getItem(tr.BROKER_CFG_KEY));
  assert.strictEqual(storedAfterMig.tlsHost, 'gff110ff.aka.us-east-1.emqxsl.com');
  assert.strictEqual(storedAfterMig.username, 'azimute_op');
  sandbox.localStorage.removeItem(tr.BROKER_CFG_KEY);

  // Fallbacks JS e View de Configuracoes sem broker.emqx.io
  const azTransSrc = fs.readFileSync(path.join(wwwDir, 'js/core/az-transport.js'), 'utf8');
  const appJs6 = fs.readFileSync(path.join(wwwDir, 'js/app.js'), 'utf8');
  const nexosSdk6 = fs.readFileSync(path.join(wwwDir, 'js/core/nexos-sdk.js'), 'utf8');
  const cfgHtml6 = fs.readFileSync(path.join(wwwDir, 'data/views/configuracoes-view.html'), 'utf8');
  assert(
    azTransSrc.includes('gff110ff.aka.us-east-1.emqxsl.com') &&
    !azTransSrc.includes('DEFAULT_WS_URL = "wss://broker.emqx.io') &&
    appJs6.includes('gff110ff.aka.us-east-1.emqxsl.com') &&
    !appJs6.includes("'broker.emqx.io'") &&
    !appJs6.includes('wss://broker.emqx.io:8084/mqtt') &&
    nexosSdk6.includes('gff110ff.aka.us-east-1.emqxsl.com') &&
    !nexosSdk6.includes('broker.emqx.io') &&
    cfgHtml6.includes('gff110ff.aka.us-east-1.emqxsl.com') &&
    !cfgHtml6.includes('broker.emqx.io'),
    'Camadas JS e Configuracoes devem usar o servidor privado EMQX Cloud sem fallbacks de broker.emqx.io'
  );

  // Camada nativa Android (MainActivity, AzimuteNativePlugin, AzimuteOverlayService)
  const mainJava6 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/MainActivity.java'), 'utf8');
  const pluginJava6 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
  const overlayJava6 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteOverlayService.java'), 'utf8');
  for (const [fname, src] of [['MainActivity.java', mainJava6], ['AzimuteNativePlugin.java', pluginJava6], ['AzimuteOverlayService.java', overlayJava6]]) {
    assert(src.includes('DEFAULT_BROKER_HOST = "gff110ff.aka.us-east-1.emqxsl.com"'), `${fname} deve definir DEFAULT_BROKER_HOST privado`);
    assert(src.includes('DEFAULT_BROKER_USER = "azimute_op"'), `${fname} deve definir DEFAULT_BROKER_USER`);
    assert(src.includes('DEFAULT_BROKER_PASS = "BLACKLIST1"'), `${fname} deve definir DEFAULT_BROKER_PASS`);
  }
  assert(overlayJava6.includes('SNIHostName'), 'AzimuteOverlayService.java deve configurar SNIHostName para TLS 8883 em *.emqxsl.com');

  // Versionamento Android e mute no E2E
  const verProps6 = fs.readFileSync(path.join(root, 'native/android/version.properties'), 'utf8');
  assert(verProps6.includes('APPLICATION_ID=br.com.azimute.app'), 'APPLICATION_ID deve permanecer fixo');
  assert(/VERSION_CODE\s*=\s*3\b/.test(verProps6), 'VERSION_CODE deve ser 3');
  assert(/VERSION_NAME\s*=\s*3\.1\.0\b/.test(verProps6), 'VERSION_NAME deve ser 3.1.0');

  const e2eSrc6 = fs.readFileSync(path.join(root, 'tests/e2e-map.mjs'), 'utf8');
  assert(
    e2eSrc6.includes("'--mute-audio'") &&
    e2eSrc6.includes('window.speechSynthesis.speak'),
    'tests/e2e-map.mjs deve ativar --mute-audio e stub em window.speechSynthesis.speak'
  );
})();

// Etapa 7: NavManager 5 Corredores, AudioRouteGuard + NotificationHub, AzAuth Gate/Saude/RBAC MQTT Retained, Radio=1, Sem Rosa/Pasta, AzimuteBgMqttService
await (async () => {
  const tr7 = sandbox.AzTransport;
  const uidA = tr7.getPersistentDeviceUid();
  const uidB = tr7.getPersistentDeviceUid();
  assert(uidA && uidA === uidB && uidA.length >= 7, 'getPersistentDeviceUid deve ser persistente');
  const cid1 = tr7.getPersistentDeviceClientId('live');
  const cid2 = tr7.getPersistentDeviceClientId('live');
  assert(cid1 && cid1 === cid2 && /^azimute_/.test(cid1), 'getPersistentDeviceClientId deve gerar clientId fixo por dispositivo');
  const pubNormal = tr7.buildMqttPublishFrame('azimute/sys/auth/123', 'AUTORIZADO');
  const pubRetain = tr7.buildMqttPublishFrame('azimute/sys/auth/123', 'AUTORIZADO', { retain: true });
  assert.strictEqual(pubNormal[0] & 0x01, 0, 'Publish padrao nao deve marcar RETAIN');
  assert.strictEqual(pubRetain[0] & 0x01, 1, 'Publish retained deve ligar bit RETAIN (0x01)');

  const ev7Sandbox = vm.createContext({
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Map,
    Set,
    JSON,
    Error,
    RegExp,
    Uint8Array,
    TextDecoder,
    TextEncoder,
    crypto: webcrypto,
    localStorage: makeStorage(),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Notification: Object.assign(
      function MockNotif(title, opts) { ev7Notifs.push({ title, opts }); },
      { permission: 'granted', requestPermission: async () => 'granted' }
    ),
    navigator: { onLine: true, mediaDevices: { addEventListener: () => {}, enumerateDevices: async () => [] } },
    addEventListener: () => {},
    AzTransport: tr7,
    AzRuntime: sandbox.AzRuntime
  });
  const ev7Notifs = [];
  ev7Sandbox.window = ev7Sandbox;
  ev7Sandbox.globalThis = ev7Sandbox;
  for (const rel7 of ['js/core/nav-manager.js', 'js/core/notification-audio-hub.js', 'js/modules/safety/auth-access.js']) {
    vm.runInContext(fs.readFileSync(path.join(wwwDir, rel7), 'utf8'), ev7Sandbox, { filename: 'www/' + rel7 });
  }

  // NavManager 7 Corredores Oficiais + mapeamento subpastas
  const nav = ev7Sandbox.AzNav;
  assert.deepStrictEqual(Array.from(nav.CORRIDORS), ['home', 'regioes', 'gps', 'saude', 'nexo', 'atalhos', 'configuracoes']);
  assert.strictEqual(nav.getCorridorForView('nexo'), 'nexo');
  assert.strictEqual(nav.getCorridorForView('18bpm'), 'regioes');
  assert.strictEqual(nav.getCorridorForView('atalhos'), 'atalhos');
  assert.strictEqual(nav.getCorridorForView('rpas'), 'atalhos');
  assert.strictEqual(nav.isSubfolderView('nexo'), false);
  assert.strictEqual(nav.isSubfolderView('rpas'), true);
  assert.strictEqual(nav.isSubfolderView('home'), false);

  // AudioRouteGuard + NotificationHub sigilo sem fone vs com fone
  const arg = ev7Sandbox.AzAudioRouteGuard;
  assert.strictEqual(arg.classifyMediaDevices([{ kind: 'audiooutput', label: 'Speaker' }]).hasHeadphones, false);
  const btRoute = arg.classifyMediaDevices([{ kind: 'audiooutput', label: 'Buds2 Pro Bluetooth Headset' }]);
  assert.strictEqual(btRoute.hasHeadphones, true);
  assert.strictEqual(btRoute.kind, 'bluetooth');

  arg.setMockState({ hasHeadphones: false, kind: 'speaker', label: 'Speaker' });
  assert.strictEqual(arg.canPlayGroupAudio(false), false, 'Sem fone: bloqueia audio automatico de grupo');
  assert.strictEqual(arg.canPlayGroupAudio(true), true, 'Sem fone: permite reproducao manual ao toque');
  ev7Sandbox.AzNotificationHub.notifyIncomingRoomEvent({ kind: 'alert', alertKind: 'CERCO', qra: 'ALFA1', room: 'OPS01', text: 'CERCO QTH', modalVisible: false });
  assert(ev7Notifs.length === 1 && ev7Notifs[0].opts.silent === true, 'Notificacao externa sem fone deve ir com silent=true');

  arg.setMockState({ hasHeadphones: true, kind: 'wired', label: 'Fone P2' });
  assert.strictEqual(arg.canPlayGroupAudio(false), true, 'Com fone: audio automatico de grupo liberado');

  // Auth Gate, Cadastro PENDENTE, SHA-256 (sem PIN texto plano), Aprovacao Master, Bloqueio, Cartao Saude
  const authSrcRaw = fs.readFileSync(path.join(wwwDir, 'js/modules/safety/auth-access.js'), 'utf8');
  assert(!authSrcRaw.includes('"190190"') && !authSrcRaw.includes("'190190'"), 'auth-access.js nao deve conter PIN Master em texto plano');
  const auth = ev7Sandbox.AzAuth;
  const regRes = await auth.submitRegistration({
    name: 'Sd Silva',
    policeNumber: '9988776',
    phone: '(31) 99999-1111',
    iceContact: '(31) 98888-2222',
    password: 'op9988',
    bloodType: 'O-',
    allergies: 'Dipirona',
    medicalConditions: 'Asma leve'
  });
  assert(regRes.ok && regRes.user.status === 'PENDENTE', 'Novo cadastro deve nascer PENDENTE');
  const pendLogin = await auth.loginOperator('9988776', 'op9988');
  assert(pendLogin && pendLogin.ok === false && pendLogin.status === 'PENDENTE', 'Operador PENDENTE nao pode entrar');
  const wrongMaster = await auth.loginMasterAdmin('000000');
  assert(wrongMaster && wrongMaster.ok === false, 'PIN Master errado deve falhar');
  const okMaster = await auth.loginMasterAdmin('190190');
  assert(okMaster && okMaster.ok === true && auth.isAdmin() === true, 'PIN Master valido deve liberar Administrador');
  assert.strictEqual(auth.adminAuthorizeUser('9988776'), true, 'Admin deve aprovar operador');
  const authCards = auth.getRegisteredUsers('AUTORIZADO');
  const opHtml = auth.buildOperatorHealthCardHtml(authCards.find(u => u.policeNumber === '9988776'));
  assert(opHtml.includes('O-') && opHtml.includes('Dipirona') && opHtml.includes('Asma leve') && opHtml.includes('tel:'), 'Cartao de Saude do Efetivo deve renderizar ABO, alergias, condicoes e link tel:');
  assert.strictEqual(auth.adminBlockUser('9988776'), true, 'Admin deve bloquear operador');
  const blkLogin = await auth.loginOperator('9988776', 'op9988');
  assert(blkLogin && blkLogin.ok === false && blkLogin.status === 'BLOQUEADO', 'Operador BLOQUEADO deve ser impedido de acessar');

  // Radio padrao "1", sem cores rosa/pasta no dock, e camada Android background MQTT
  const radioSrc7 = fs.readFileSync(path.join(wwwDir, 'js/modules/radio-converter.js'), 'utf8');
  assert(/cdSel\.value\s*=\s*["']0["']/.test(radioSrc7) && /renderM2B\s*\(\s*1\s*,\s*0\s*\)/.test(radioSrc7), 'radio-converter.js deve iniciar exatamente no canal 1 sem subtom');
  assert(!mapLayersSrcAudit.includes('#C084FC') && !mapLayersSrcAudit.includes('#FB7185'), 'map-layers.js nao deve conter tons rosa');
  const bgJava7 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteBgMqttService.java'), 'utf8');
  const pluginJava7 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteNativePlugin.java'), 'utf8');
  const overlayJava7 = fs.readFileSync(path.join(root, 'native/android/app/src/main/java/br/com/azimute/app/AzimuteOverlayService.java'), 'utf8');
  assert(bgJava7.includes('PARTIAL_WAKE_LOCK') && bgJava7.includes('hasConnectedHeadphones'), 'AzimuteBgMqttService deve manter TLS em segundo plano com guarda de fone');
  assert(pluginJava7.includes('AudioDeviceCallback') && pluginJava7.includes('azimute_group_msgs_silent_v2') && overlayJava7.includes('hasConnectedHeadphones'), 'AzimuteNativePlugin e OverlayService devem aplicar AudioRouteGuard e canais silencioso vs som');
  auth.logout();
})();

// ==================== 21. NOMAD FUSION, SOCIAL PROFILES, SHAPES, CALENDAR, REMOTE SECURITY & REDS TV ====================
await (async () => {
  const idxHtml21 = fs.readFileSync(path.join(wwwDir, 'index.html'), 'utf8');
  const cfgHtml21 = fs.readFileSync(path.join(wwwDir, 'data/views/configuracoes-view.html'), 'utf8');
  const atalhosHtml21 = fs.readFileSync(path.join(wwwDir, 'data/views/atalhos-view.html'), 'utf8');

  // 21a) NOMAD Config priority order (API -> Voz + PARAR VOZ -> Liberdade) & UI cleanup
  const posApi21 = idxHtml21.indexOf('1. Configurar API');
  const posVoz21 = idxHtml21.indexOf('2. Selecionar Voz');
  const posLib21 = idxHtml21.indexOf('3. Nível de Liberdade de Interação');
  assert(posApi21 > 0 && posVoz21 > posApi21 && posLib21 > posVoz21, 'NOMAD Config must be ordered 1. Configurar API -> 2. Selecionar Voz -> 3. Liberdade');
  assert(idxHtml21.includes('id="azNomadConfigStopVoiceBtn"'), 'NOMAD Config must include immediate PARAR VOZ button');
  assert(idxHtml21.includes('id="azNomadHeaderBackBtn"') && idxHtml21.includes('← VOLTAR'), 'NOMAD header must include functional VOLTAR button');
  const regHtml21 = fs.readFileSync(path.join(wwwDir, 'data/views/regioes-view.html'), 'utf8');
  assert(!regHtml21.includes('azTerritorioOpenNomadBtn') && !/\bNOMAD\b/.test(regHtml21), 'Unidades view must not contain any NOMAD card or reference');
  assert(/id="rmbhUnitsBody"[^>]*class="hidden/.test(regHtml21) && /id="boxAtalhosAlvosBody"[^>]*class="hidden/.test(atalhosHtml21), 'Expandable boxes (RMBH and ALVOS) must start collapsed');
  const layoutCss21 = fs.readFileSync(path.join(wwwDir, 'css/layout.css'), 'utf8');
  assert(layoutCss21.includes('#__netlify-drawer') && layoutCss21.includes('[data-netlify-deploy-id]'), 'CSS must hide Netlify floating drawer');
  assert(!cfgHtml21.includes('Colete Modular') && !cfgHtml21.includes('boxAjustesSec-sistema_drones'), 'Item 6 Colete Modular must be removed');
  assert(atalhosHtml21.includes('azFuncoesQuickTargetName') && atalhosHtml21.includes('azFuncoesQuickTargetCreateBtn'), 'Funcoes must expose 1-touch Alvos');

  const authGateSnippet = idxHtml21.slice(idxHtml21.indexOf('id="azAuthGate"'), idxHtml21.indexOf('id="mobileHeader"'));
  assert(!/SHA-256/i.test(authGateSnippet), 'Auth Gate UI must not display technical SHA-256 label');
  assert(authGateSnippet.includes('Acesso de Administradores') && authGateSnippet.includes('Nome de Guerra'), 'Auth Gate must use Acesso de Administradores and Nome de Guerra');

  // Freedom levels gating
  sandbox.AzNexoOrchestrator.setFreedomLevel('sob_demanda');
  assert.strictEqual(sandbox.AzNexoOrchestrator.shouldSpeakProactively('trip'), false);
  assert.strictEqual(sandbox.AzNexoOrchestrator.shouldSpeakProactively('patrol'), false);
  sandbox.AzNexoOrchestrator.setFreedomLevel('viagens');
  assert.strictEqual(sandbox.AzNexoOrchestrator.shouldSpeakProactively('trip'), true);
  assert.strictEqual(sandbox.AzNexoOrchestrator.shouldSpeakProactively('turn'), false);
  sandbox.AzNexoOrchestrator.setFreedomLevel('proativo');
  assert.strictEqual(sandbox.AzNexoOrchestrator.shouldSpeakProactively('turn'), true);

  // 21b) Auth password reset, reauth interval, social connection & shared shifts
  const secStore = new Map();
  const secSandbox = {
    window: null,
    globalThis: null,
    crypto: webcrypto,
    TextEncoder,
    TextDecoder,
    localStorage: {
      getItem: k => (secStore.has(k) ? secStore.get(k) : null),
      setItem: (k, v) => { secStore.set(k, String(v)); },
      removeItem: k => { secStore.delete(k); },
      clear: () => { secStore.clear(); },
      get length() { return secStore.size; },
      key: i => Array.from(secStore.keys())[i] || null
    },
    sessionStorage: { clear: () => {} },
    navigator: { onLine: false, geolocation: { getCurrentPosition: ok => ok({ coords: { latitude: -19.919, longitude: -43.938, accuracy: 8 } }) } },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    JSON,
    URL,
    Blob,
    WebSocket: undefined
  };
  secSandbox.window = secSandbox;
  secSandbox.globalThis = secSandbox;
  vm.createContext(secSandbox);
  for (const rel21 of [
    'js/core/az-runtime.js',
    'js/core/az-transport.js',
    'js/modules/safety/auth-access.js',
    'js/modules/safety/operator-account.js',
    'js/modules/nexo/nomad-calendar.js',
    'js/modules/safety/remote-device.js',
    'js/modules/tac/tac-team-panel.js'
  ]) {
    vm.runInContext(fs.readFileSync(path.join(wwwDir, rel21), 'utf8'), secSandbox, { filename: 'www/' + rel21 });
  }

  const a21 = secSandbox.AzAuth;
  await a21.submitRegistration({
    name: 'Sd Mendes',
    policeNumber: '5544332',
    phone: '(31) 99123-4567',
    iceContact: '(31) 98765-4321',
    password: 'oldPass21',
    recoveryPin: '7788',
    deviceRole: 'pc',
    bloodType: 'B+',
    allergies: 'Nenhuma'
  });
  await a21.submitRegistration({
    name: 'Cb Rocha',
    policeNumber: '6655443',
    phone: '(31) 99222-3344',
    iceContact: '(31) 98111-2233',
    password: 'matePass21',
    recoveryPin: '1122',
    deviceRole: 'colete'
  });
  await a21.loginMasterAdmin('190190');
  a21.adminAuthorizeUser('5544332');
  a21.adminAuthorizeUser('6655443');
  const badReset = await a21.resetPasswordWithPin({ policeNumber: '5544332', verifyCode: '0000', newPassword: 'newPass21' });
  assert.strictEqual(badReset.ok, false, 'Wrong PIN must not reset password');
  const goodReset = await a21.resetPasswordWithPin({ policeNumber: '5544332', verifyCode: '7788', newPassword: 'newPass21' });
  assert.strictEqual(goodReset.ok, true, 'Matching recovery PIN must reset password');
  const reLogin = await a21.loginOperator('5544332', 'newPass21');
  assert.strictEqual(reLogin.ok, true, 'Operator must log in with new reset password');
  assert.strictEqual(a21.findOperatorByPoliceNumber('6655443').length, 1, 'Social search must find partner by Nº de Policia');
  a21.setReauthIntervalHours(4);
  assert.strictEqual(a21.isReauthExpired(), false, 'Fresh login must not trigger reauth');

  // Automatic shared shifts & frequency/platoon counter
  const mateShift1 = secSandbox.AzOperatorAccount.recordSharedShiftWithMate({
    uid: 'u_mate_6655443',
    policeNumber: '6655443',
    qra: 'Cb Rocha',
    workFrequency: '3x semanal',
    platoonUnit: 'GTEPM',
    roomCode: 'TURNO21'
  });
  assert(mateShift1 && mateShift1.servicesTogether >= 1 && mateShift1.platoonUnit === 'GTEPM', 'Shared shift counter must track recurrent partners');

  // Editable geometric team names
  secSandbox.AzTac = { tac: { roomCode: 'TURNO21', teammates: {} } };
  const shDefault = secSandbox.AzTeamPanel.getShapeTeamNames();
  assert.strictEqual(shDefault.triangulo, 'Alfa');
  assert.strictEqual(shDefault.quadrado, 'Bravo');
  assert.strictEqual(shDefault.circulo, 'Charlie');
  secSandbox.AzTeamPanel.setShapeTeamName('triangulo', 'Alfa-Norte');
  assert.strictEqual(secSandbox.AzTeamPanel.getShapeTeamNames().triangulo, 'Alfa-Norte');

  // 21c) NOMAD Dynamic Annual Calendar (Dobradinha 2 default 2x2 cycle, other scales, vacations, Mineiro 2027, Cassacao spelling, group silence)
  const cal = secSandbox.AzNomadCalendar;
  assert.strictEqual(cal.loadConfig().scaleType, 'dobradinha2', 'Default calendar scale must be Dobradinha 2');
  const dobExpected = [
    ['2026-12-29', 'trabalho'], // Ter
    ['2026-12-30', 'trabalho'], // Qua
    ['2026-12-31', 'folga'],    // Qui
    ['2027-01-01', 'folga'],    // Sex
    ['2027-01-02', 'trabalho'], // Sab
    ['2027-01-03', 'trabalho'], // Dom
    ['2027-01-04', 'folga'],    // Seg
    ['2027-01-05', 'folga']     // Ter
  ];
  for (const [dtStr, expSt] of dobExpected) {
    assert.strictEqual(cal.getDayScheduleStatus(dtStr).status, expSt, `Dobradinha 2 mismatch on ${dtStr}`);
  }
  const calSrc21 = fs.readFileSync(path.join(wwwDir, 'js/modules/nexo/nomad-calendar.js'), 'utf8');
  assert(calSrc21.includes('Risco de Cassação de Folga') && !calSrc21.includes('Risco de Cassacao'), 'Calendar UI must spell Cassacao with cedilla and tilde (Cassação)');

  // Synthetic E2E test data purge on boot
  secStore.set('az_auth_registry_v1', JSON.stringify({
    '8877665': { policeNumber: '8877665', name: 'Cb E2E', phone: '(31) 99888-7777', status: 'AUTORIZADO' },
    '5544332': { policeNumber: '5544332', name: 'Sd Mendes', status: 'AUTORIZADO', passwordHash: await a21.hashOperatorPassword('5544332', 'newPass21') }
  }));
  const purged21 = a21.purgeSyntheticTestUsers();
  assert(purged21 >= 1 && !a21.getRegisteredUsers('ALL').some(u => u.policeNumber === '8877665'), 'purgeSyntheticTestUsers must remove synthetic Cb E2E / 8877665 records');

  cal.saveConfig({ year: 2026, scaleType: '12x36', anchorDate: '2026-06-01', shiftStartHour: '07:00', autoShiftAlarm: false, vacations: [] });
  assert.strictEqual(cal.getDayScheduleStatus('2026-06-01').status, 'trabalho');
  assert.strictEqual(cal.getDayScheduleStatus('2026-06-02').status, 'folga');
  cal.saveConfig({ year: 2026, scaleType: '24x72', anchorDate: '2026-06-01', autoShiftAlarm: false, vacations: [] });
  assert.strictEqual(cal.getDayScheduleStatus('2026-06-01').status, 'trabalho');
  assert.strictEqual(cal.getDayScheduleStatus('2026-06-02').status, 'folga');
  assert.strictEqual(cal.getDayScheduleStatus('2026-06-04').status, 'folga');
  assert.strictEqual(cal.getDayScheduleStatus('2026-06-05').status, 'trabalho');
  cal.addVacation('2026-07-10', '2026-07-20', 'Ferias Julho');
  assert.strictEqual(cal.getDayScheduleStatus('2026-07-15').status, 'ferias');
  const yearGrid = cal.getYearGridData(2026);
  assert.strictEqual(yearGrid.months.length, 12, 'Calendar must generate all 12 months');
  cal.addCustomEvent('2027-02-07', 'Atlético-MG x Cruzeiro (Clássico)', 'Arena MRV');
  const bhMatchDay = cal.getDayScheduleStatus('2027-02-07');
  assert.strictEqual(bhMatchDay.hasCassacaoRisk, true, 'Mineirao/Arena MRV derby must flag cassacao risk');
  assert.strictEqual(bhMatchDay.hasClassic, true, 'Atlético-MG x Cruzeiro must flag hasClassic');

  // Silence alarms when connected in an active group
  cal.addAlarm('2026-01-01', '06:00', 'Alarme Teste Turno', 0);
  secSandbox.AzTac = { isLocalOnlineInRoom: () => false };
  const loudEval = cal.evaluateAlarms(Date.now() + 60000);
  assert(loudEval.length >= 1 && loudEval[0].sounded === true, 'Alarm must sound outside active group');
  cal.addAlarm('2026-01-02', '06:00', 'Alarme Teste Grupo', 0);
  secSandbox.AzTac = { isLocalOnlineInRoom: () => true };
  const silentEval = cal.evaluateAlarms(Date.now() + 60000);
  assert(silentEval.length >= 1 && silentEval[0].sounded === false && silentEval[0].silencedReason === 'active_group', 'Alarm must auto-silence inside active group');

  // 21d) Remote Device Security: topic, locate, unverified wipe reject, verified wipe erase
  const rem = secSandbox.AzRemoteSecurity;
  assert.strictEqual(rem.getCommandTopic('554.433-2'), 'azimute/device/5544332/remote');
  const locRes = await rem.handleIncomingRemotePayload('azimute/device/5544332/remote', { action: 'locate', targetPol: '5544332', senderDeviceId: 'pc_ext', allowLoopback: true });
  assert(locRes.ok && locRes.pos && Math.abs(locRes.pos.lat - (-19.919)) < 0.01, 'Remote locate must resolve GPS position');
  const badWipe = await rem.handleIncomingRemotePayload('azimute/device/5544332/remote', { action: 'wipe', targetPol: '5544332', authHash: 'wronghash', senderDeviceId: 'pc_ext', allowLoopback: true });
  assert.strictEqual(badWipe.ok, false, 'Remote wipe must reject invalid auth hash');
  assert(secStore.size > 0, 'Storage must stay intact after rejected wipe');
  const validHash21 = await a21.hashOperatorPassword('5544332', 'newPass21');
  const okWipe = await rem.handleIncomingRemotePayload('azimute/device/5544332/remote', { action: 'wipe', targetPol: '5544332', authHash: validHash21, senderDeviceId: 'pc_ext', allowLoopback: true });
  assert.strictEqual(okWipe.wiped, true, 'Verified remote wipe must clear AZIMUTE storage');
  assert.strictEqual(secStore.size, 0, 'Verified wipe must erase local AZIMUTE storage');

  // 21e) Internal TV REDS first (Web & Android Capacitor InAppWebView)
  const webNodes = new Map();
  const makeStubEl = id => {
    if (!webNodes.has(id)) {
      webNodes.set(id, {
        id,
        style: {},
        attrs: {},
        classList: { toggle: () => {}, add: () => {}, remove: () => {}, contains: () => false },
        setAttribute: function (k, v) { this.attrs[k] = v; },
        getAttribute: function (k) { return this.attrs[k] || ''; },
        addEventListener: () => {},
        querySelector: () => null,
        appendChild: () => {}
      });
    }
    return webNodes.get(id);
  };
  const tvSandbox = {
    window: null,
    globalThis: null,
    location: { href: 'https://azimute.local/', origin: 'https://azimute.local' },
    URL,
    Set,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    setTimeout,
    clearTimeout,
    innerWidth: 390,
    innerHeight: 844,
    document: {
      documentElement: { clientWidth: 390, clientHeight: 844 },
      body: { appendChild: () => {}, classList: { toggle: () => {} } },
      getElementById: id => (id.startsWith('azInternalWeb') || id.startsWith('azWebViewer') || id.startsWith('azRedirect') ? makeStubEl(id) : null),
      createElement: () => makeStubEl('dyn_' + webNodes.size),
      addEventListener: () => {}
    },
    Capacitor: null
  };
  tvSandbox.window = tvSandbox;
  tvSandbox.globalThis = tvSandbox;
  vm.createContext(tvSandbox);
  vm.runInContext(fs.readFileSync(path.join(wwwDir, 'js/modules/ui/external-web-viewer.js'), 'utf8'), tvSandbox, { filename: 'www/js/modules/ui/external-web-viewer.js' });
  const redsUrl21 = 'https://api-sso.sids.mg.gov.br/authenticationendpoint/login.do';
  const tvWebOpen = await tvSandbox.AzExternalViewer.openUrl(redsUrl21, { title: 'REDS PMMG' });
  assert.strictEqual(tvWebOpen.redirected, false, 'Web REDS must NOT auto-redirect away from internal TV');
  assert.strictEqual(tvWebOpen.viewerOpen, true, 'Web REDS must open internal TV viewer first');
  let nativeWebViewUrl = '';
  tvSandbox.Capacitor = {
    isNativePlatform: () => true,
    Plugins: { AzimuteNative: { openInAppWebView: async o => { nativeWebViewUrl = o.url; return { ok: true, mode: 'in_app_webview' }; } } }
  };
  const tvApkOpen = await tvSandbox.AzExternalViewer.openUrl(redsUrl21, { title: 'REDS APK' });
  assert.strictEqual(tvApkOpen.inAppWebView, true, 'Android APK REDS must use embedded inAppWebView for human CAPTCHA');
  assert.strictEqual(nativeWebViewUrl, redsUrl21);
})();

// Verificar Catálogo de Ações e Parser OTAN (ANOTE)
const anoteSandbox = vm.createContext({
  console, Date, Math, Set, Map, JSON,
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } }
});
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/core/az-actions.js'), 'utf8'), anoteSandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/anote-parser.js'), 'utf8'), anoteSandbox);
const defCfg = anoteSandbox.AzActionsCatalog.loadConfig();
assert(
  defCfg.lock_btn_1 === 'quick_pin' &&
  defCfg.lock_btn_4 === 'empty' &&
  defCfg.active_profile === 'padrao' &&
  defCfg.vol_segurar === 'anote' &&
  defCfg.duplo_pulso_ms === 350 &&
  defCfg.segurar_ms === 900 &&
  defCfg.anote_silencio_ms === 2500,
  'AzActionsCatalog defaults devem corresponder ao contrato'
);
await anoteSandbox.AzActionsCatalog.applyProfile('becos');
const becosCfg = anoteSandbox.AzActionsCatalog.loadConfig();
assert(
  becosCfg.active_profile === 'becos' &&
  becosCfg.lock_btn_1 === 'mapper_toggle' &&
  becosCfg.lock_btn_4 === 'anote',
  'applyProfile(becos) deve atualizar slots e perfil ativo'
);
await anoteSandbox.AzActionsCatalog.saveCustomProfile('Patrulha Teste');
const customList = anoteSandbox.AzActionsCatalog.getAllProfiles();
assert(customList.some(p => p.name === 'Patrulha Teste'), 'saveCustomProfile deve registrar novo perfil');

// Verificar Calibracao Aclive/Declive/Nivel (janela 12m + zona morta 3.5% + override manual)
const slopeSandbox = vm.createContext({
  console, Date, Math, Set, Map, JSON,
  AzDemSampler: {
    samplePoints: async (pts) => pts.map((_, idx) => {
      if (idx === 0) return 800.0;
      if (idx === 1) return 800.3; // ~1.0% -> nivel
      return 800.4;
    })
  }
});
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/mapeador.js'), 'utf8'), slopeSandbox);
const segNivel = [{ id: 's1', tipo: 'beco', larguraM: 1.5, inclinacao: 'subida', inclinacaoManual: false, pontos: [[-43.9380, -19.9190], [-43.9378, -19.9190], [-43.9376, -19.9190]] }];
await slopeSandbox.AzMapeador.calibrateSegmentSlopes(segNivel);
assert(segNivel[0].inclinacao === 'nivel', 'Zona morta 3.5% deve classificar trecho plano como nivel, obteve: ' + segNivel[0].inclinacao);
const segManual = [{ id: 's2', tipo: 'escada', larguraM: 1.2, inclinacao: 'descida', inclinacaoManual: true, pontos: [[-43.9380, -19.9190], [-43.9376, -19.9190]] }];
await slopeSandbox.AzMapeador.calibrateSegmentSlopes(segManual);
assert(segManual[0].inclinacao === 'descida', 'Escolha manual deve ser preservada');

// Verificar Comparador de Conflitos (Mapa A: beco vs Mapa B: escada)
const confSandbox = vm.createContext({ console, Date, Math, Set, Map, JSON });
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/map/map-conflict-merge.js'), 'utf8'), confSandbox);
const mapA = [{
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: [[-43.96310, -19.92140], [-43.96324, -19.92152]] },
  properties: {
    id: 'tr_local_1',
    name: 'Beco Central',
    kind: 'beco',
    temSaida: false,
    segmentos: [{ id: 'seg_1', tipo: 'beco', larguraM: 1.2, inclinacao: 'nivel', pontos: [[-43.96310, -19.92140], [-43.96324, -19.92152]] }]
  }
}];
const mapB = [{
  type: 'Feature',
  geometry: { type: 'LineString', coordinates: [[-43.96311, -19.92141], [-43.96325, -19.92153]] },
  properties: { id: 'tr_new_1', name: 'Escada B', kind: 'escada', larguraM: 2.0, inclinacao: 'subida', temSaida: true }
}];
const detConf = confSandbox.AzMapConflictMerge.detectConflicts(mapA, mapB, 6.5);
assert(detConf.conflicts.length === 1 && detConf.conflicts[0].diffs.includes('tipo'), 'Deve detectar conflito beco vs escada');
const cid = detConf.conflicts[0].id;
const keepARes = confSandbox.AzMapConflictMerge.resolveConflicts(mapA, detConf.conflicts, { [cid]: 'keep_a' }, detConf.nonConflictingB);
assert(keepARes.mergedTracks[0].properties.segmentos[0].tipo === 'beco', 'Escolha Manter A deve preservar beco');
const useBRes = confSandbox.AzMapConflictMerge.resolveConflicts(mapA, detConf.conflicts, { [cid]: 'use_b' }, detConf.nonConflictingB);
assert(useBRes.mergedTracks[0].properties.segmentos[0].tipo === 'escada' && useBRes.mergedTracks[0].properties.temSaida === true, 'Escolha Usar B deve aplicar escada e com saida');
const revRes = confSandbox.AzMapConflictMerge.resolveConflicts(mapA, detConf.conflicts, { [cid]: 'mark_review' }, detConf.nonConflictingB);
assert(revRes.pendingReviewCount === 1 && revRes.mergedTracks[0].properties.conferenciaPendente === true, 'Escolha Marcar para conferencia deve sinalizar pendencia');

// Verificar NOMAD Conversor de Anúncio (Bloco 5)
const anuncioSandbox = vm.createContext({
  console, Date, Math, Set, Map, JSON,
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } }
});
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/nexo/nomad-anuncio.js'), 'utf8'), anuncioSandbox);
anuncioSandbox.AzNomadAnuncio.parseAndSaveSeniorityInput('Sgt Silva\nCb Costa\nSd João');
anuncioSandbox.AzNomadAnuncio.learnNameCorrection('SD JOAOO', 'Sd João');
const parsedTeams = anuncioSandbox.AzNomadAnuncio.parseScheduleText(
  'Equipe Alfa (PFX 101)\n- SD JOAOO\n- Sgt Silva\n- Cb Desconhecido\nEquipe Bravo\n- Cb Costa'
);
assert(parsedTeams.length === 2, 'Deve extrair 2 equipes');
const unknownMember = parsedTeams[0].integrantes.find(m => m.rawLido === 'Cb Desconhecido');
assert(unknownMember && unknownMember.pendenteRevisao === true, 'Item desconhecido deve ficar Pendente de revisão');
const learnedMember = parsedTeams[0].integrantes.find(m => m.rawLido === 'SD JOAOO');
assert(learnedMember && learnedMember.nome === 'Sd João' && learnedMember.pendenteRevisao === false, 'Aprendizado de correcao deve resolver SD JOAOO -> Sd João');
const reordered = anuncioSandbox.AzNomadAnuncio.applyTeamsAndSeniority(parsedTeams, {
  teamRules: [
    { from: 'Equipe Alfa', to: 'Setor Sul', prefixo: 'VP-202', order: 1 },
    { from: 'Equipe Bravo', to: 'Setor Norte', prefixo: 'VP-101', order: 0 }
  ]
});
assert(reordered[0].nome === 'Setor Norte' && reordered[1].nome === 'Setor Sul', 'Deve reordenar e renomear equipes');
assert(reordered[1].integrantes[0].nome === 'Sgt Silva' && reordered[1].integrantes[1].nome === 'Sd João', 'Deve ordenar integrantes por antiguidade');
const finalAnuncio = anuncioSandbox.AzNomadAnuncio.formatAnuncioText(reordered, 'ANÚNCIO');
assert(finalAnuncio.includes('Setor Norte (VP-101)') && finalAnuncio.includes('[Pendente de revisão]'), 'Texto final deve incluir prefixo editado e marcador Pendente de revisão');

// Verificar Versionamento Numerico e Changelog (Bloco 6)
const updSandbox = vm.createContext({ console, Date, Math, JSON });
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/app-updater.js'), 'utf8'), updSandbox);
assert(updSandbox.AzAppUpdater.compareSemver('v3.1.9', 'v3.1.10') < 0, 'Comparacao numerica deve garantir v3.1.9 < v3.1.10');
assert(updSandbox.AzAppUpdater.compareSemver('v3.2.0', 'v3.1.10') > 0, 'Comparacao numerica deve garantir v3.2.0 > v3.1.10');
assert(updSandbox.AzAppUpdater.compareSemver('v3.2.0', '3.2.0') === 0, 'Comparacao numerica deve ignorar prefixo v');
const chgJson = JSON.parse(fs.readFileSync(path.join(root, 'www/data/changelog.json'), 'utf8'));
assert(
  Array.isArray(chgJson.versoes) &&
  chgJson.versoes.length >= 1 &&
  Array.isArray(chgJson.versoes[0].novidades) &&
  chgJson.versoes[0].novidades.length > 0 &&
  Array.isArray(chgJson.versoes[0].correcoes) &&
  chgJson.versoes[0].correcoes.length > 0,
  'changelog.json deve conter novidades e correcoes estruturadas'
);

// Verificar Escala Dobradinha 1 e Dobradinha 2 (ciclo 2x2 ancorado em 29/12/2026)
const calSandbox = vm.createContext({
  console, Date, Math, Set, Map, JSON,
  localStorage: { _d: {}, getItem(k) { return this._d[k] || null; }, setItem(k, v) { this._d[k] = String(v); } },
  setInterval: () => 0
});
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/nexo/nomad-calendar.js'), 'utf8'), calSandbox);
const dob2Days = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map(
  d => calSandbox.AzNomadCalendar.getDayScheduleStatus(d, { scaleType: 'dobradinha2', vacations: [], customEvents: [] }).status
);
assert(
  dob2Days[0] === 'trabalho' &&
  dob2Days[1] === 'folga' &&
  dob2Days[2] === 'folga' &&
  dob2Days[3] === 'trabalho' &&
  dob2Days[4] === 'trabalho',
  'Dobradinha 2 deve seguir ciclo 2x2: 30/12 T, 31/12 F, 01/01 F, 02/01 T, 03/01 T; obteve: ' + dob2Days.join(',')
);
const dob1Days = ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03'].map(
  d => calSandbox.AzNomadCalendar.getDayScheduleStatus(d, { scaleType: 'dobradinha1', vacations: [], customEvents: [] }).status
);
assert(
  dob1Days[0] === 'folga' &&
  dob1Days[1] === 'trabalho' &&
  dob1Days[2] === 'trabalho' &&
  dob1Days[3] === 'folga' &&
  dob1Days[4] === 'folga',
  'Dobradinha 1 deve ser o inverso da Dobradinha 2; obteve: ' + dob1Days.join(',')
);
const pAntiga = anoteSandbox.AzAnoteParser.normalizeAnoteText('eh placa alfa bravo xarli um dois tres quatro');
assert(pAntiga.extracted === 'ABC-1234' && pAntiga.kind === 'placa_antiga', 'OTAN placa antiga falhou: ' + pAntiga.extracted);
const pMerc = anoteSandbox.AzAnoteParser.normalizeAnoteText('alfa bravo charli um delta dois tres');
assert(pMerc.extracted === 'ABC1D23' && pMerc.kind === 'placa_mercosul', 'OTAN placa Mercosul falhou: ' + pMerc.extracted);
const pInc = anoteSandbox.AzAnoteParser.normalizeAnoteText('alfa bravo charli um dois tres');
assert(pInc.extracted === 'ABC 123' && pInc.kind === 'placa_incompleta' && pInc.warning === 'Placa incompleta', 'OTAN placa incompleta falhou');
const pTel = anoteSandbox.AzAnoteParser.normalizeAnoteText('tres um nove nove oito oito sete sete seis seis cinco');
assert(pTel.extracted === '(31) 99887-7665' && pTel.kind === 'telefone', 'OTAN telefone falhou: ' + pTel.extracted);
const pComp = anoteSandbox.AzAnoteParser.normalizeAnoteText('cento e vinte e tres');
assert.strictEqual(pComp.extracted === '123', true, 'OTAN numero composto falhou: ' + pComp.extracted);

// APH / Mapa Corporal: caixa de conduta vazia sem regiao, sem Farmacia, nome editavel, status neutro, outdoor e zoom focal
const aphEls = new Map();
function mkAphEl(id, extra) {
  const cls = new Set();
  const el = Object.assign({
    id,
    textContent: '',
    innerHTML: '',
    value: '',
    className: '',
    style: {},
    attributes: {},
    clientWidth: 320,
    clientHeight: 450,
    offsetWidth: 270,
    offsetHeight: 420,
    classList: {
      add: (...a) => a.forEach(x => cls.add(x)),
      remove: (...a) => a.forEach(x => cls.delete(x)),
      toggle: (x, f) => { if (f === undefined) { if (cls.has(x)) cls.delete(x); else cls.add(x); } else if (f) cls.add(x); else cls.delete(x); },
      contains: x => cls.has(x)
    },
    setAttribute: (k, v) => { el.attributes[k] = String(v); },
    getAttribute: k => (k in el.attributes ? el.attributes[k] : null),
    addEventListener: () => {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 320, height: 450, right: 320, bottom: 450 }),
    focus: () => {},
    select: () => {}
  }, extra || {});
  aphEls.set(id, el);
  return el;
}
[
  'aphMannequinFrame', 'aphMannequinFrameStatus', 'aphMannequinVictimLabel', 'aphMannequinVictimLabelText',
  'aphMannequinVictimInlineInput', 'aphMannequinZoneTitle', 'aphMannequinZoneBadge', 'aphMannequinAdviceBox',
  'aphAnatomyViewport', 'aphAnatomyTransformLayer', 'aphAnatomyImg', 'aphAnatomyOverlay',
  'aphOutdoorVitalsText', 'aphOutdoorWatchDot', 'aphOutdoorVitalsEditor', 'aphOutdoorSpo2Input', 'aphOutdoorHrInput',
  'aphTriageSpo2', 'aphTriageHr', 'aphTriagePas', 'aphTriageStatusBadge', 'aphTriageConductText',
  'aphVictimsTabsRow', 'aphAtendimentoSummarySub'
].forEach(id => mkAphEl(id));

const aphStore = makeStorage();
aphStore.setItem('az_aph_pharmacy_v1', JSON.stringify([{ id: 'dipirona', label: 'DIPIRONA 500', qty: 8 }]));
const aphSandbox = {
  console, Date, Math, Number, String, Array, Object, Map, Set, JSON, Error, RegExp,
  setTimeout: (fn, ms, ...a) => { const t = setTimeout(fn, ms, ...a); if (t && typeof t.unref === 'function') t.unref(); return t; },
  clearTimeout,
  setInterval: (fn, ms, ...a) => { const t = setInterval(fn, ms, ...a); if (t && typeof t.unref === 'function') t.unref(); return t; },
  clearInterval,
  addEventListener: () => {},
  navigator: { onLine: true },
  localStorage: aphStore,
  document: {
    readyState: 'complete',
    getElementById: id => aphEls.get(id) || null,
    addEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => []
  }
};
aphSandbox.window = aphSandbox;
vm.createContext(aphSandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/core/az-contracts.js'), 'utf8'), aphSandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/safety/biometric-telemetry.js'), 'utf8'), aphSandbox);
vm.runInContext(fs.readFileSync(path.join(root, 'www/js/modules/aph/aph-offline.js'), 'utf8'), aphSandbox);

assert.strictEqual(aphEls.get('aphMannequinZoneTitle').textContent, 'Selecione uma região no mapa corporal');
assert.strictEqual(aphEls.get('aphMannequinAdviceBox').classList.contains('hidden'), true, 'Caixa de conduta deve iniciar oculta sem regiao selecionada');
assert.strictEqual(aphEls.get('aphMannequinAdviceBox').innerHTML, '', 'Caixa de conduta deve iniciar vazia');
assert.strictEqual(aphEls.get('aphMannequinFrameStatus').textContent, 'A avaliar', 'Sem leitura vital, status inicial deve ser A avaliar');

aphSandbox.AzAphAssist.selectMannequinZone('MSE');
assert.strictEqual(aphEls.get('aphMannequinAdviceBox').classList.contains('hidden'), false, 'Ao selecionar MSE, conduta deve aparecer');
assert.strictEqual(aphEls.get('aphMannequinAdviceBox').innerHTML.includes('Farmácia:'), false, 'Linha Farmacia nao deve aparecer na caixa de conduta');

aphSandbox.AzAphAssist.commitInlineVictimNameEdit('Cabo Silva');
assert.strictEqual(aphEls.get('aphMannequinVictimLabelText').textContent, 'Cabo Silva', 'Nome da vitima deve atualizar inline');
assert(JSON.parse(aphStore.getItem('az_aph_victims_v1')).some(v => v.name === 'Cabo Silva'), 'Nome editado deve persistir em localStorage');

const bioBeforeSlide = aphSandbox.AzAphAssist.getOutdoorVitalsState();
assert.strictEqual(bioBeforeSlide.editing, false);
aphSandbox.AzAphAssist.openOutdoorVitalsEditor();
assert.strictEqual(aphSandbox.AzAphAssist.getOutdoorVitalsState().editing, true, 'Abrir editor deve pausar rotacao outdoor');
assert.strictEqual(aphSandbox.AzAphAssist.stepOutdoorVitalsSlide(), false, 'Rotacao outdoor deve permanecer pausada durante edicao');
aphSandbox.AzAphAssist.saveOutdoorVitals(97, 82);
assert.strictEqual(aphSandbox.AzAphAssist.getOutdoorVitalsState().editing, false, 'Salvar deve retomar rotacao outdoor');
assert.strictEqual(aphEls.get('aphMannequinFrameStatus').textContent, 'Estável', 'Com SpO2 97 e FC 82, status deve atualizar para Estavel');
assert.strictEqual(aphSandbox.AzAphAssist.stepOutdoorVitalsSlide(), true, 'Apos salvar, outdoor deve voltar a alternar');

aphSandbox.AzBiometrics.updateReadings({ fc: 115, spo2: 91, temp: 36.7 });
const outdoorAfterWatch = aphSandbox.AzAphAssist.getOutdoorVitalsState();
assert(outdoorAfterWatch.slides.some(s => s.key === 'temp' && s.label.includes('36.7')), 'Outdoor deve exibir dados do relogio');

aphSandbox.AzAphAssist.zoomAnatomy(1, 260, 120);
const zoomState = aphSandbox.AzAphAssist.getAnatomyViewState();
assert(zoomState.zoom === 2 && zoomState.panX < 0 && zoomState.panY > 0, 'Zoom fora do centro deve deslocar pan para o ponto tocado');
aphSandbox.AzAphAssist.resetAnatomyView();
const resetState = aphSandbox.AzAphAssist.getAnatomyViewState();
assert.strictEqual(resetState.zoom, 1);
assert.strictEqual(resetState.panX, 0);
assert.strictEqual(resetState.panY, 0);

const tqSvg = aphSandbox.AzAphAssist.buildTourniquetSvg('#C5A869', 34, 15, false);
assert(tqSvg.includes('<svg') && tqSvg.includes('background:transparent'), 'Torniquete deve usar SVG vetorial transparente');

console.log(JSON.stringify({
  runtimeBus: 'PASS',
  azTransportCentralizationUnit: 'PASS',
  layeringAndSafeAreaUnit: 'PASS',
  pttMicAndroidAndStealthUnit: 'PASS',
  compassAndHeadingDirectionUnit: 'PASS',
  drawingToolsTouchAndPersistenceUnit: 'PASS',
  emqxServerlessMigrationUnit: 'PASS',
  nexosOutbox: 'PASS',
  gpsKalmanAntiDrift: 'PASS',
  nativeAndroidEdgeDndLock: 'PASS',
  qrTatico: { version: qrMat.version, size: qrMat.size, bytes: qrMat.byteLength },
  nexoRoutePct: { start: pctStart.percent, mid: pctMid.percent, end: pctEnd.percent, offDevM: pctOff.deviationM },
  nativeLockQth: 'PASS',
  droneLiveOptIn: 'PASS',
  shakeHospitalAction: shakeRoutes[0].label,
  deslocamentoTripKm: deslocPlan.plan.value.routes[0].distanceKm,
  nexoWebMission: { id: missionJf.id, city: missionJf.city, pins: missionJf.pins.length, consensos: missionJf.comparison.consensos.length },
  nexoOrchestratorAndVoice: { catalogTop: catHits[0].id, intents: [orchCatalog.intent, orchTrip.intent, orchHosp.intent], voiceVer: sandbox.AzVoiceTactical.version, sentencesSpoken: spokenTexts.length },
  pttLetterGuard: 'PASS',
  djiXmpThermalAndLrf: parsedM3t,
  exifFallback: { lat: +parsedExifOnly.lat.toFixed(6), lng: +parsedExifOnly.lng.toFixed(6), absAltM: parsedExifOnly.absAltM },
  externalViewerPerSitePref: 'PASS',
  photoNumbersOcrUnit: ocrUnitRes[0].digits,
  rg10DigitUnit: rgByType.rg,
  scannerDomainRulesUnit: 'PASS',
  operatorAccountSync: 'PASS',
  safetyEmergencyWebSms: 'PASS',
  qthNumberUnification: 'PASS',
  droneSimulatorUnit: 'PASS',
  movementCourseUnit: 'PASS',
  nexoVoiceControllerUnit: 'PASS',
  nexoVoiceEngineAndOfflineAiUnit: 'PASS',
  auditoriaCampoAndImeiUnit: 'PASS',
  bpm34StandardizationUnit: 'PASS',
  bpm5StandardizationAndUiUnit: 'PASS',
  bpm1_41_49StandardizationUnit: 'PASS',
  walkingAntiJitterAndNoReverseUnit: 'PASS',
  bloco5QualificacaoTransitoUnit: 'PASS',
  bloco6_7AlvosSim3dUnit: 'PASS',
  mapAddressSearchRelevanceUnit: 'PASS',
  qthReverseHouseNumberPcFallbackUnit: 'PASS',
  groupChatNotificationsAndGeminiUnit: 'PASS',
  mateInspectorSignalPhoneAndAutoEnlaceUnit: 'PASS',
  subsalasFormasLateJoinIdbAndContrastUnit: 'PASS',
  p2HeadsetPttBridgeAndNativeContractsUnit: 'PASS',
  mqttMultiFrameK9AndMapStabilityUnit: 'PASS',
  androidReleaseSigningAndVersioningUnit: 'PASS',
  etapa7SecurityAndNavUnit: 'PASS',
  v32NomadCalendarRemoteSecurityAndTvUnit: 'PASS',
  anoteOtanAndActionsCatalogUnit: 'PASS',
  status: 'PASS'
}, null, 2));
process.exit(0);
