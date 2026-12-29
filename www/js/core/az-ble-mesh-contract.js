/**
 * AZIMUTE - Contrato desacoplado BLE UART para modulos LoRa / MeshCore (Prioridade 3)
 * Completamente isolado do canal BLE GATT de batimento cardiaco (0x180D).
 * MTU curto alvo: 50 a 200 bytes.
 */
(function (global) {
  'use strict';

  var BLE_UART_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
  var BLE_UART_TX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
  var BLE_UART_RX_CHAR_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';
  var DEFAULT_MTU_PAYLOAD_BYTES = 180;

  var _adapter = null;
  var _connectedDevice = null;

  function registerAdapter(adapter) {
    if (!adapter || typeof adapter.sendBytes !== 'function') {
      throw new Error('Adapter BLE Mesh deve implementar sendBytes(uint8Array).');
    }
    _adapter = adapter;
    return true;
  }

  function isAvailable() {
    return Boolean(_adapter && _connectedDevice);
  }

  function encodeCompactFixFrame(fix) {
    if (!fix || typeof fix.lat !== 'number' || typeof fix.lng !== 'number') {
      throw new Error('Fix invalido para quadro BLE Mesh.');
    }
    var uid = String(fix.uid || 'AZ00').slice(0, 12);
    var tsSec = Math.floor(Number(fix.ts || Date.now()) / 1000);
    var emg = fix.emergency ? 1 : 0;
    var line = 'AZM|' + uid + '|' + fix.lat.toFixed(5) + ',' + fix.lng.toFixed(5) + '|' + tsSec + '|' + emg;
    var bytes = new TextEncoder().encode(line);
    if (bytes.length > DEFAULT_MTU_PAYLOAD_BYTES) {
      throw new Error('Quadro excede limite de MTU curto (' + bytes.length + ' > ' + DEFAULT_MTU_PAYLOAD_BYTES + ' bytes).');
    }
    return bytes;
  }

  async function sendCompactFix(fix) {
    if (!isAvailable()) {
      return { ok: false, reason: 'ble_mesh_not_connected' };
    }
    var payload = encodeCompactFixFrame(fix);
    return _adapter.sendBytes(payload);
  }

  function getStatus() {
    return {
      contractVersion: '1.0',
      serviceUuid: BLE_UART_SERVICE_UUID,
      txCharUuid: BLE_UART_TX_CHAR_UUID,
      rxCharUuid: BLE_UART_RX_CHAR_UUID,
      maxMtuPayloadBytes: DEFAULT_MTU_PAYLOAD_BYTES,
      isolatedFromHr0x180d: true,
      connected: isAvailable(),
      deviceName: (_connectedDevice && _connectedDevice.name) || ''
    };
  }

  global.AzBleMeshContract = {
    BLE_UART_SERVICE_UUID: BLE_UART_SERVICE_UUID,
    BLE_UART_TX_CHAR_UUID: BLE_UART_TX_CHAR_UUID,
    BLE_UART_RX_CHAR_UUID: BLE_UART_RX_CHAR_UUID,
    DEFAULT_MTU_PAYLOAD_BYTES: DEFAULT_MTU_PAYLOAD_BYTES,
    registerAdapter: registerAdapter,
    setConnectedDevice: function (dev) { _connectedDevice = dev || null; },
    isAvailable: isAvailable,
    encodeCompactFixFrame: encodeCompactFixFrame,
    sendCompactFix: sendCompactFix,
    getStatus: getStatus
  };
})(typeof window !== 'undefined' ? window : globalThis);
