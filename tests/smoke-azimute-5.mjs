import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const root = path.resolve(__dirname, '..');

function makeStorage() {
  const map = new Map();
  return {
    getItem(k) { return map.has(k) ? map.get(k) : null; },
    setItem(k, v) { map.set(String(k), String(v)); },
    removeItem(k) { map.delete(k); },
    clear() { map.clear(); }
  };
}

function makeEl(id, tag = 'div', registry = null) {
  const cls = new Set();
  const attrs = {};
  const listeners = {};
  let htmlVal = '';
  const el = {
    id,
    tagName: tag.toUpperCase(),
    value: '',
    textContent: '',
    get innerHTML() { return htmlVal; },
    set innerHTML(v) {
      htmlVal = String(v || '');
      if (registry) {
        const re = /\bid=["']([A-Za-z0-9_-]+)["']/g;
        let m;
        while ((m = re.exec(htmlVal)) !== null) {
          if (!registry.has(m[1])) registry.set(m[1], makeEl(m[1], 'div', registry));
        }
      }
    },
    style: {},
    dataset: {},
    children: [],
    classList: {
      add(...c) { c.forEach((x) => cls.add(x)); },
      remove(...c) { c.forEach((x) => cls.delete(x)); },
      toggle(c, f) {
        if (typeof f === 'boolean') { if (f) cls.add(c); else cls.delete(c); return f; }
        if (cls.has(c)) { cls.delete(c); return false; }
        cls.add(c); return true;
      },
      contains(c) { return cls.has(c); }
    },
    set className(v) { cls.clear(); String(v || '').split(/\s+/).filter(Boolean).forEach((x) => cls.add(x)); },
    get className() { return Array.from(cls).join(' '); },
    setAttribute(k, v) { attrs[k] = String(v); },
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
    appendChild(child) { el.children.push(child); return child; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    getBoundingClientRect() { return { left: 0, top: 0, right: 270, bottom: 470, width: 270, height: 470 }; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); }
  };
  return el;
}

function createSandbox() {
  const els = new Map();
  const ensureEl = (id, tag) => {
    if (!els.has(id)) els.set(id, makeEl(id, tag, els));
    return els.get(id);
  };

  // Pre-seed key DOM nodes used by APH, Biometrics, Integrity, SOS
  [
    'hudCurrentStreet', 'hudCurrentSuburb', 'aphTriageHr', 'aphTriageSpo2',
    'aphTriagePas', 'aphTriagePad', 'aphTriageWeight', 'aphTriageAge',
    'aphTriageBloodSelect', 'aphTriageAllergyInput', 'aphTriageStatusBadge',
    'aphTriageConductText', 'aphTriageIfakMatchBox', 'aphPatientModeBanner',
    'btnAphWatchPatientMode', 'aphWatchReadingMeta', 'aphTourniquetsList',
    'aphMultiTqHeaderLabel', 'aphTqAlertIntervalSelect', 'aphTourniquetAlertLine',
    'aphAnatomyViewport', 'aphAnatomyTransformLayer', 'aphAnatomyImg',
    'aphAnatomyOverlay', 'aphMannequinFrame', 'aphMannequinFrameStatus',
    'aphMannequinZoneTitle', 'aphMannequinZoneBadge', 'aphMannequinAdviceBox',
    'aphVictimsTabsRow', 'aphMannequinVictimLabel', 'aphAtendimentoSummarySub',
    'aphIfakItemsGrid', 'aphIfakReviewStatus', 'aphLeftIfakChips', 'aphLeftIfakNetworkNotice'
  ].forEach((id) => ensureEl(id));

  els.get('hudCurrentStreet').textContent = 'Rua Vinhedo';
  els.get('hudCurrentSuburb').textContent = 'Barreiro';

  const broadcasted = [];
  const meshSent = [];
  const renderCalls = { list: 0, inspector: 0, map: 0 };

  const localStorage = makeStorage();
  const document = {
    readyState: 'complete',
    activeElement: null,
    body: makeEl('body', 'body'),
    getElementById(id) { return els.get(id) || null; },
    createElement(tag) { return makeEl('dyn_' + Math.random().toString(36).slice(2, 6), tag, els); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener() {}
  };

  const sandbox = {
    window: null,
    self: null,
    globalThis: null,
    document,
    localStorage,
    navigator: { onLine: true, vibrate: () => true },
    Notification: { permission: 'denied' },
    AudioContext: null,
    webkitAudioContext: null,
    setTimeout,
    clearTimeout,
    setInterval: () => 1,
    clearInterval: () => {},
    console,
    Math, Date, JSON, Array, Object, String, Number, Boolean, Set, Map, RegExp, Error, Promise,
    Uint8Array, Uint32Array, DataView, ArrayBuffer,
    TextEncoder, TextDecoder, btoa, atob,
    crypto: globalThis.crypto,
    showToast: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    azUpdateSelfStatusBadge: () => {},
    AzMeshCodec: {
      transmitPacket(pkt) { meshSent.push(pkt); return true; }
    },
    AzTac: {
      tac: {
        myId: 'uid_self',
        myQra: 'ALFA01',
        roomCode: 'SALA01',
        myBatteryPct: 87,
        myPos: { lat: -19.985, lng: -44.045, speed: 0.2 },
        myHeading: 90,
        emergencyActive: false,
        maps: [{}],
        teammates: {
          uid_mate1: {
            uid: 'uid_mate1',
            qra: 'BRAVO02',
            lat: -19.986,
            lng: -44.046,
            ts: Date.now() - 5000,
            batteryPct: 72,
            emergency: false
          }
        }
      },
      broadcastPacket(pkt) { broadcasted.push(pkt); return true; },
      renderOnlineMembersList() { renderCalls.list += 1; },
      renderMateInspectorContent() { renderCalls.inspector += 1; },
      renderMateOnMap() { renderCalls.map += 1; }
    }
  };
  sandbox.AzTactical = sandbox.AzTac;
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;

  const ctx = vm.createContext(sandbox);
  for (const rel of [
    'www/js/core/az-contracts.js',
    'www/js/core/az-idb.js',
    'www/js/core/az-crypto.js',
    'www/js/modules/safety/biometric-telemetry.js',
    'www/js/modules/safety/integrity-check.js',
    'www/js/modules/safety/sos-priority.js',
    'www/js/modules/safety/operator-account.js',
    'www/js/modules/map/mate-inspector-ui.js',
    'www/js/modules/aph/aph-offline.js'
  ]) {
    const code = fs.readFileSync(path.join(root, rel), 'utf8');
    vm.runInContext(code, ctx, { filename: rel });
  }

  return { sandbox, els, broadcasted, meshSent, renderCalls, localStorage };
}

// 1) Biometria + Modo Paciente
{
  const { sandbox, els, broadcasted } = createSandbox();
  sandbox.AzBiometrics.updateReadings({ fc: 175, spo2: 87, temp: 35.1, batteryPct: 80 });
  const snap = sandbox.AzBiometrics.getSnapshot();
  assert.equal(snap.severity, 'critico', 'SpO2 < 90 deve classificar severidade critica');
  assert(broadcasted.some((p) => p.kind === 'biometrics' && p.severity === 'critico'), 'Leitura critica deve disparar broadcast imediato');

  sandbox.AzBiometrics.setPatientMode(true);
  sandbox.AzBiometrics.updateReadings({ fc: 112, spo2: 91, temp: 36.4 });
  assert.equal(els.get('aphTriageHr').value, '112', 'Modo Paciente deve transferir FC para triagem APH');
  assert.equal(els.get('aphTriageSpo2').value, '91', 'Modo Paciente deve transferir SpO2 para triagem APH');
  assert(els.get('aphTriageStatusBadge').textContent.includes('Atenção') || els.get('aphTriageStatusBadge').textContent.includes('Crítico'), 'Triagem APH deve classificar SpO2 91%');
  sandbox.AzBiometrics.setPatientMode(false);
}

// 2) Checagem de integridade em 2 camadas (Enlace + Integridade)
{
  const { sandbox, broadcasted, renderCalls } = createSandbox();
  const mate = sandbox.AzTac.tac.teammates.uid_mate1;
  const eval1 = sandbox.AzIntegrityCheck.evaluateMateLayers(mate);
  assert.equal(eval1.link.level, 'green', 'Link recente deve ser green');

  const pingId = sandbox.AzIntegrityCheck.requestCheck('uid_mate1');
  assert(pingId, 'requestCheck deve retornar pingId');
  assert.equal(mate.integrityStatus, 'PENDING', 'Mate deve ficar PENDING apos ping');
  assert(broadcasted.some((p) => p.kind === 'integrity_ping' && p.targetUid === 'uid_mate1'), 'Deve transmitir integrity_ping');

  sandbox.AzIntegrityCheck.handleIncomingPacket({
    kind: 'integrity_ack',
    uid: 'uid_mate1',
    pingId,
    status: 'ok',
    fc: 78,
    spo2: 98,
    temp: 36.6
  });
  assert.equal(mate.integrityStatus, 'OK', 'integrity_ack ok deve atualizar para OK');
  assert.equal(mate.biometrics.fc, 78, 'integrity_ack deve atualizar vitais do mate');
  assert(renderCalls.list > 0, 'Deve re-renderizar lista apos ACK');
}

// 3) Modo de Socorro: ativacao, coleta, fallback APRS offline, recebimento e encerramento
{
  const { sandbox, broadcasted, meshSent, renderCalls, localStorage } = createSandbox();
  localStorage.setItem('az_aph_tourniquets_v2', JSON.stringify([
    { id: 'tq_1', patientName: 'ALFA01', region: 'MID', running: true, startTs: Date.now() - 120000 }
  ]));
  sandbox.AzBiometrics.updateReadings({ fc: 148, spo2: 88, temp: 35.4 });

  // Forcar offline para validar fallback APRS
  Object.defineProperty(sandbox.navigator, 'onLine', { value: false, configurable: true });
  const bundle = sandbox.AzSosPriority.activate('VOZ_SOCORRO');
  assert.equal(bundle.origin, 'VOZ_SOCORRO');
  assert.equal(bundle.fc, 148);
  assert.equal(bundle.spo2, 88);
  assert(bundle.tourniquets.length >= 1, 'Pacote SOS deve coletar torniquetes ativos');
  assert(broadcasted.some((p) => p.kind === 'sos_priority' && p.active === true), 'Deve transmitir sos_priority');
  assert(meshSent.some((p) => String(p.aprsComment || '').startsWith('SOS:VOZ_SOCORRO')), 'Offline deve disparar pacote APRS SOS');

  // Receptor recebe SOS de outro integrante
  sandbox.AzSosPriority.handleIncomingPacket({
    kind: 'sos_priority',
    uid: 'uid_mate1',
    qra: 'BRAVO02',
    active: true,
    bundle: { origin: 'DISPARO', qth: 'Rua Vinhedo - Barreiro', fc: 162, spo2: 89, batteryPct: 70 }
  });
  const mate = sandbox.AzTac.tac.teammates.uid_mate1;
  assert.equal(mate.emergency, true, 'Receptor deve marcar mate.emergency = true');
  assert.equal(mate.status, 'MODO DE SOCORRO ATIVO');
  assert(renderCalls.map > 0 && renderCalls.list > 0, 'Deve atualizar mapa e lista');

  sandbox.AzSosPriority.deactivate();
  assert.equal(sandbox.AzTac.tac.emergencyActive, false, 'deactivate deve limpar emergencyActive');

  // Teste de pre-confirmacao 5s (anti-falso alarme)
  const scheduled = sandbox.AzSosPriority.schedulePreSos('DISPARO', 5);
  assert.equal(scheduled, true, 'schedulePreSos deve iniciar contagem regressiva');
  sandbox.AzSosPriority.cancelPreSos();
  assert.equal(sandbox.AzSosPriority.isActive(), false, 'cancelPreSos deve abortar disparo automatico');
}

// 4) APH Multi-Torniquete, Frente/Costas e Mapa Anatomico
{
  const { sandbox, els } = createSandbox();
  sandbox.AzAphAssist.addNewTourniquetCard();
  const listHtml = els.get('aphTourniquetsList').innerHTML;
  assert(listHtml.includes('TQ-01') && listHtml.includes('Conferir/Reapertar'), 'Multi-TQ deve renderizar card TQ-01 com Conferir/Reapertar');

  sandbox.AzAphAssist.setMannequinSide('back');
  assert(els.get('aphAnatomyImg').getAttribute('src').includes('anatomy-body-back.png'), 'Alternar para COSTAS deve atualizar src da imagem');
  sandbox.AzAphAssist.setMannequinSide('front');
  assert(els.get('aphAnatomyImg').getAttribute('src').includes('anatomy-body-front.png'), 'Alternar para FRENTE deve atualizar src da imagem');
}

// 5) Auditoria estatica de contratos de reconciliacao em map-layers.js / room-transport.js
{
  const mapLayersSrc = fs.readFileSync(path.join(root, 'www/js/modules/map-layers.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(root, 'www/js/modules/comms/room-transport.js'), 'utf8');
  assert(mapLayersSrc.includes('pkt.kind === "sos_priority"'), 'map-layers.js/room-transport.js deve rotear sos_priority');
  assert(mapLayersSrc.includes('pkt.kind === "integrity_ping"'), 'map-layers.js/room-transport.js deve rotear integrity_ping');
  assert(mapLayersSrc.includes('pkt.kind === "biometrics"'), 'map-layers.js/room-transport.js deve rotear biometrics');
  assert(mapLayersSrc.includes('azMateAttendAphBtn'), 'map-layers.js deve expor botao APH • ATENDER no inspetor');
}

// 6) Identidade criptografica ECDSA por aparelho + revogacao sem trocar senha da sala
{
  const { sandbox, localStorage } = createSandbox();
  const id = await sandbox.AzCrypto.ensureDeviceIdentity();
  assert(id && id.deviceKeyId && id.deviceKeyId.startsWith('dev_'), 'Deve gerar deviceKeyId ECDSA');
  const pkt = await sandbox.AzCrypto.signEnvelope({ kind: 'sos_priority', uid: 'uid_self', ts: Date.now() });
  const ver = await sandbox.AzCrypto.verifyEnvelope(pkt);
  assert.equal(ver.valid, true, 'Assinatura ECDSA do envelope deve ser valida');

  // Pacote adulterado deve falhar verificacao
  const tampered = Object.assign({}, pkt, { uid: 'uid_atacante' });
  const verTampered = await sandbox.AzCrypto.verifyEnvelope(tampered);
  assert.equal(verTampered.valid, false, 'Pacote adulterado deve falhar verifyEnvelope');

  sandbox.AzCrypto.revokeDevice('SALA01', id.deviceKeyId);
  assert.equal(sandbox.AzCrypto.isDeviceRevoked('SALA01', id.deviceKeyId), true, 'Dispositivo revogado deve constar na lista da sala');
  sandbox.AzCrypto.unrevokeDevice('SALA01', id.deviceKeyId);
  assert.equal(sandbox.AzCrypto.isDeviceRevoked('SALA01', id.deviceKeyId), false, 'unrevokeDevice deve remover revogacao');

  // Toggle administrativo az_room_strict_sig_v1 e validacao de modo compativel vs estrito
  assert.equal(sandbox.AzOperatorAccount.isStrictSignatureEnabled(), false, 'Modo estrito inicia desativado por padrao');
  sandbox.AzOperatorAccount.setStrictSignatureEnabled(true);
  assert.equal(localStorage.getItem('az_room_strict_sig_v1'), '1', 'Toggle deve persistir az_room_strict_sig_v1 = 1');
  assert.equal(sandbox.AzOperatorAccount.isStrictSignatureEnabled(), true, 'isStrictSignatureEnabled deve refletir modo estrito');
  sandbox.AzOperatorAccount.setStrictSignatureEnabled(false);
  assert.equal(localStorage.getItem('az_room_strict_sig_v1'), '0', 'Toggle deve retornar para modo compativel');
  const mlSrcStrict = fs.readFileSync(path.join(root, 'www/js/modules/map-layers.js'), 'utf8') + '\n' +
    fs.readFileSync(path.join(root, 'www/js/modules/comms/room-transport.js'), 'utf8');
  assert(mlSrcStrict.includes('localStorage.getItem("az_room_strict_sig_v1") === "1"') && mlSrcStrict.includes('if (strictSig && isCriticalKind) return;'), 'map-layers.js deve descartar pacotes criticos sem _sig quando az_room_strict_sig_v1=1');

  // Botao visual Revogar Aparelho no inspetor (apenas administrador) + atualizacao da lista de revogados
  const esc = (s) => String(s || '');
  const nonAdminBtn = sandbox.AzMateInspectorUi.buildRevokeDeviceBtnHtml({ lastDeviceId: 'dev_mate_99' }, 'SALA01', false, esc);
  assert.equal(nonAdminBtn, '', 'Botao Revogar Aparelho nao deve aparecer para nao-administrador');
  const adminBtn = sandbox.AzMateInspectorUi.buildRevokeDeviceBtnHtml({ lastDeviceId: 'dev_mate_99' }, 'SALA01', true, esc);
  assert(adminBtn.includes('azMateRevokeDeviceBtn') && adminBtn.includes('Revogar Aparelho'), 'Botao Revogar Aparelho deve aparecer para administrador');
  sandbox.AzCrypto.revokeDevice('SALA01', 'dev_mate_99');
  sandbox.AzOperatorAccount.syncAccountUiAll();
  assert(mlSrcStrict.includes('isDeviceRevoked(tac.roomCode, pkt._devId)'), 'map-layers.js deve descartar pacotes de aparelho revogado');
}

// 7) Repositorio versionado AzIdb (schema v5 + migracao automatica)
{
  const { sandbox, localStorage } = createSandbox();
  assert.equal(sandbox.AzIdb.SCHEMA_VERSION, 5, 'AzIdb deve estar em schemaVersion 5');
  localStorage.setItem('az_aph_ifak_v1', JSON.stringify({ tourniquet: 2 }));
  const mig = await sandbox.AzIdb.migrateLegacyKeys(['az_aph_ifak_v1']);
  assert.equal(mig.ok, true);
  const loaded = await sandbox.AzIdb.loadState('az_aph_ifak_v1', 'az_aph_ifak_v1');
  assert.equal(loaded.tourniquet, 2, 'AzIdb.loadState deve migrar e retornar dados legados');
}

console.log(JSON.stringify({
  smokeAzimute5: 'PASS',
  suites: ['biometrics_patient_mode', 'integrity_2_layers', 'sos_priority_and_aprs', 'aph_multi_tq_and_anatomy', 'map_layers_contracts', 'device_identity_ecdsa_revocation', 'az_idb_schema_v5_migration']
}, null, 2));
process.exit(0);
