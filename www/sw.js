const CACHE_NAME = 'azimute-app-shell-v7.99-92';
const MAP_CACHE_NAME = 'azimute-map-tiles-v1';
let swNomadAlarmsState = { silencedByActiveGroup: false, alarms: [] };
let swBgSessionState = { active: false, roomCode: '', qra: '', reagruparActive: false, lastFix: null, lastHeartbeatAt: 0, pendingAlerts: [] };
const MAP_CACHE_MAX = 6000;
const ASSETS = [
  './',
  './index.html',
  './sim/simulador.html',
  './manifest.webmanifest',
  './favicon-16x16.png',
  './favicon-32x32.png',
  './apple-touch-icon.png',
  './icon-192x192.png',
  './icon-512x512.png',
  './css/tailwind.min.css',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/modules.css',
  './vendor/lucide.min.js',
  './vendor/maplibre-gl.css',
  './vendor/maplibre-gl.js',
  './data/shards/unidades-rmbh.json',
  './data/prime-postos.js',
  './data/version.json',
  './data/changelog.json',
  './data/views/estadios-view.html',
  './data/views/atalhos-view.html',
  './data/views/regioes-view.html',
  './data/views/rpm1-view.html',
  './data/views/rpm2-view.html',
  './data/views/rpm3-view.html',
  './data/views/especializadas-view.html',
  './data/views/skeleton-view.html',
  './data/views/18bpm-view.html',
  './data/views/34bpm-view.html',
  './data/views/5bpm-view.html',
  './data/views/1bpm-view.html',
  './data/views/16bpm-view.html',
  './data/views/16bpm-view.html',
  './data/views/41bpm-view.html',
  './data/views/49bpm-view.html',
  './data/views/configuracoes-view.html',
  './data/views/qcode-modal.html',
  './data/views/pc-sidebar.html',
  './js/core/az-runtime.js',
  './js/core/az-contracts.js',
  './js/core/az-ble-mesh-contract.js',
  './js/core/gps-kalman-filter.js',
  './js/core/az-crypto.js',
  './js/core/az-transport.js',
  './js/core/az-msg-store.js',
  './js/core/nav-manager.js',
  './js/core/notification-audio-hub.js',
  './js/core/az-idb.js',
  './js/core/nexos-sdk.js',
  './js/core/storage-state.js',
  './js/core/theme-manager.js',
  './js/core/firebase-persistence.js',
  './js/ui/mission-modes.js',
  './js/app.js',
  './data/territory-lookup.js',
  './js/modules/territory-units.js',
  './js/modules/orientation-orbe.js',
  './js/map/pmtiles-adapter.js',
  './js/modules/map/map-offline.js',
  './js/modules/map/map-conflict-merge.js',
  './js/modules/map/map-packs.js',
  './js/modules/map/map-mural.js',
  './data/map/style-offline.json',
  './data/map/glyphs/Noto Sans Regular/0-255.pbf',
  './data/map/glyphs/Noto Sans Regular/256-511.pbf',
  './data/map/glyphs/Noto Sans Regular/8192-8447.pbf',
  './data/map/sprites/sprite.json',
  './data/map/sprites/sprite.png',
  './data/map/sprites/sprite@2x.json',
  './data/map/sprites/sprite@2x.png',
  './js/modules/map-core.js',
  './js/modules/voice/voice-tactical.js',
  './js/modules/map-draw-canvas.js',
  './js/modules/map/pin-enrichment.js',
  './js/modules/map/mate-inspector-ui.js',
  './js/modules/map/map-history-store.js',
  './js/modules/map/map-draw-geometries.js',
  './js/modules/map/map-floorplans-terrain.js',
  './js/modules/map/map-pins-editor.js',
  './js/modules/map/map-telemetry-ui.js',
  './js/modules/map/convergence-alerts.js',
  './js/modules/comms/webrtc-ptt.js',
  './js/modules/comms/room-transport.js',
  './js/modules/map-layers.js',
  './js/modules/hybrid-search.js',
  './js/modules/nexo/nexo-engine.js',
  './js/modules/nexo/az-catalog.js',
  './js/modules/nexo/nexo-central.js',
  './js/modules/nexo/nexo-ai-provider.js',
  './js/modules/nexo/nexo-orchestrator.js',
  './js/modules/nexo/nomad-calendar.js',
  './js/modules/nexo/nomad-anuncio.js',
  './js/modules/deslocamento/deslocamento-engine.js',
  './js/modules/tac/tac-planta-ui.js',
  './js/modules/tac/tac-dock-menu.js',
  './js/modules/tac/tac-pen-controls.js',
  './js/modules/tac/tac-team-panel.js',
  './js/modules/tac/tac-qr-sync.js',
  './js/modules/tac/tac-kml-export.js',
  './js/modules/mapeador.js',
  './js/modules/app-updater.js',
  './js/modules/aph/aph-view.html',
  './js/modules/aph/aph-offline.js',
  './assets/aph/anatomy-body-front.png',
  './assets/aph/anatomy-body-back.png',
  './js/modules/comms/ptt-worklet.js',
  './js/modules/dji-m3e-ingest.js',
  './js/modules/drone-live-rx.js',
  './js/modules/radio-converter.js',
  './js/modules/perf-ui.js',
  './js/modules/group-comms.js',
  './vendor/jsQR.min.js',
  './js/modules/az-qr-modal.js',
  './js/modules/rede-mensagens.js',
  './js/core/az-actions.js',
  './js/modules/anote-parser.js',
  './js/modules/shortcuts-settings.js',
  './js/modules/shake-action.js',
  './js/modules/ui/tactical-landscape-kb.js',
  './js/modules/ui/external-web-viewer.js',
  './js/modules/ui/photo-numbers-extractor.js',
  './js/modules/ui/qualificacao-transito.js',
  './js/modules/ui/alvos-turno.js',
  './js/modules/safety/auth-access.js',
  './js/modules/safety/remote-device.js',
  './js/modules/safety/operator-account.js',
  './js/modules/safety/field-sensors.js',
  './js/modules/safety/biometric-telemetry.js',
  './js/modules/safety/integrity-check.js',
  './js/modules/safety/sos-priority.js',
  './js/modules/safety/emergency-stealth.js',
  './js/modules/drones-reports.js',
  './AUDIO JARVIS/AUDIO JARVIS 21 FALAS.mp3'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(ASSETS.map((asset) => cache.add(asset)))
    )
  );
});

function isMapTileUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    const host = u.hostname.toLowerCase();
    if (
      host.includes('openfreemap.org') ||
      host.includes('arcgisonline.com') ||
      host.includes('cartocdn.com') ||
      host.includes('openstreetmap.org') ||
      host.includes('waze.com') ||
      host.includes('elevation-tiles-prod') ||
      host === 'mt0.google.com' ||
      host === 'mt1.google.com' ||
      host === 'mt2.google.com' ||
      host === 'mt3.google.com'
    ) {
      return true;
    }
    return /\.(pbf|mvt|png|jpe?g|webp|terrain)(\?.*)?$/i.test(u.pathname) && !host.endsWith(self.location.hostname);
  } catch (_) {
    return false;
  }
}

let _mapTrimPending = false;
let _mapTileWriteCount = 0;

function scheduleTrimMapCache(cache) {
  _mapTileWriteCount++;
  if (_mapTrimPending || (_mapTileWriteCount % 25) !== 0) return;
  _mapTrimPending = true;
  setTimeout(() => {
    trimMapCache(cache)
      .catch(() => {})
      .finally(() => { _mapTrimPending = false; });
  }, 500);
}

async function trimMapCache(cache) {
  const keys = await cache.keys();
  if (keys.length <= MAP_CACHE_MAX) return;
  const removeCount = keys.length - MAP_CACHE_MAX;
  for (let i = 0; i < removeCount; i++) {
    await cache.delete(keys[i]);
  }
}

async function computeMapCacheStats() {
  const cache = await caches.open(MAP_CACHE_NAME);
  const keys = await cache.keys();
  let totalBytes = 0;
  for (let i = 0; i < keys.length; i++) {
    const resp = await cache.match(keys[i]);
    if (!resp) continue;
    const lenHdr = resp.headers && resp.headers.get ? Number(resp.headers.get('content-length')) : 0;
    if (Number.isFinite(lenHdr) && lenHdr > 0) {
      totalBytes += lenHdr;
    } else if (resp.type === 'opaque') {
      totalBytes += 24576;
    } else {
      try {
        const buf = await resp.clone().arrayBuffer();
        totalBytes += buf.byteLength;
      } catch (_) {
        totalBytes += 18432;
      }
    }
  }
  return {
    count: keys.length,
    max: MAP_CACHE_MAX,
    mb: (totalBytes / (1024 * 1024)).toFixed(1)
  };
}

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k !== MAP_CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  if (isMapTileUrl(event.request.url)) {
    event.respondWith(
      caches.open(MAP_CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cached) => {
          if (cached) return cached;
          return fetch(event.request).then((networkResp) => {
            if (networkResp && (networkResp.ok || networkResp.type === 'opaque')) {
              cache.put(event.request, networkResp.clone()).then(() => scheduleTrimMapCache(cache)).catch(() => {});
            }
            return networkResp;
          }).catch(() => cached || new Response('', { status: 504 }));
        })
      )
    );
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((networkResp) => {
        if (networkResp && networkResp.ok) {
          const reqUrl = new URL(event.request.url);
          if (reqUrl.origin === self.location.origin) {
            const copy = networkResp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
          }
          return networkResp;
        }
        return caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || networkResp);
      })
      .catch(() =>
        caches.match(event.request, { ignoreSearch: true }).then((cached) => {
          if (cached) return cached;
          try {
            const dec = decodeURI(event.request.url);
            if (dec !== event.request.url) return caches.match(dec, { ignoreSearch: true });
          } catch (_) {}
          return null;
        }).then((hit) => hit || new Response('', { status: 504 }))
      )
  );
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  const port = event.ports && event.ports[0];
  const reply = (payload) => {
    try {
      if (port) port.postMessage(payload);
      else if (event.source && typeof event.source.postMessage === 'function') event.source.postMessage(payload);
    } catch (_) {}
  };

  if (data.type === 'GET_MAP_CACHE_STATS') {
    event.waitUntil(
      computeMapCacheStats()
        .then((stats) => reply({ ok: true, stats }))
        .catch(() => reply({ ok: false }))
    );
  } else if (data.type === 'CLEAR_MAP_CACHE') {
    event.waitUntil(
      caches.delete(MAP_CACHE_NAME)
        .then(() => caches.open(MAP_CACHE_NAME))
        .then(() => reply({ ok: true }))
        .catch(() => reply({ ok: false }))
    );
  } else if (data.type === 'PRECACHE_MAP_URLS' && Array.isArray(data.urls)) {
    event.waitUntil(
      caches.open(MAP_CACHE_NAME).then(async (cache) => {
        let stored = 0;
        for (const url of data.urls) {
          try {
            const hit = await cache.match(url);
            if (hit) { stored++; continue; }
            const resp = await fetch(url);
            if (resp && (resp.ok || resp.type === 'opaque')) {
              await cache.put(url, resp);
              stored++;
            }
          } catch (_) {}
        }
        await trimMapCache(cache).catch(() => {});
        reply({ ok: true, stored });
      }).catch(() => reply({ ok: false, stored: 0 }))
    );
  } else if (data.type === 'AZ_SYNC_NOMAD_ALARMS') {
    swNomadAlarmsState = {
      silencedByActiveGroup: Boolean(data.silencedByActiveGroup),
      alarms: Array.isArray(data.alarms) ? data.alarms : []
    };
    reply({ ok: true, count: swNomadAlarmsState.alarms.length, silenced: swNomadAlarmsState.silencedByActiveGroup });
  } else if (data.type === 'AZ_BG_TELEMETRY_HEARTBEAT') {
    swBgSessionState.active = true;
    swBgSessionState.roomCode = String(data.roomCode || swBgSessionState.roomCode || '');
    swBgSessionState.qra = String(data.qra || swBgSessionState.qra || '');
    swBgSessionState.reagruparActive = Boolean(data.reagruparActive);
    if (data.lastFix) swBgSessionState.lastFix = data.lastFix;
    swBgSessionState.lastHeartbeatAt = Date.now();
    reply({ ok: true, ts: swBgSessionState.lastHeartbeatAt, pendingAlerts: swBgSessionState.pendingAlerts.length });
  } else if (data.type === 'AZ_BG_CRITICAL_ALERT') {
    const alertId = String(data.id || ((data.alertKind || 'ALERTA') + '_' + (data.qra || 'OPR') + '_' + Math.floor((data.ts || Date.now()) / 10000)));
    swBgSessionState.pendingAlerts = swBgSessionState.pendingAlerts
      .filter((a) => a && a.id !== alertId && (Date.now() - (a.ts || 0) <= 2700000))
      .concat([{
        id: alertId,
        alertKind: String(data.alertKind || 'REAGRUPAR'),
        qra: String(data.qra || 'EQUIPE'),
        roomCode: String(data.roomCode || ''),
        text: String(data.text || 'Solicitacao critica de equipe'),
        lat: data.lat,
        lng: data.lng,
        ts: Number(data.ts || Date.now())
      }])
      .slice(-20);
    if (self.registration && typeof self.registration.showNotification === 'function') {
      const title = '[' + String(data.alertKind || 'ALERTA') + '] ' + String(data.qra || 'EQUIPE') + (data.roomCode ? (' • ' + data.roomCode) : '');
      event.waitUntil(
        self.registration.showNotification(title, {
          body: String(data.text || 'Solicitacao imediata da equipe'),
          tag: 'az-crit-' + String(data.alertKind || 'ALERTA'),
          renotify: true,
          requireInteraction: true,
          silent: Boolean(data.silent),
          vibrate: [500, 200, 500, 200, 800],
          icon: './icon-192x192.png',
          badge: './favicon-32x32.png',
          data: {
            kind: 'alert',
            alertKind: String(data.alertKind || 'REAGRUPAR'),
            roomCode: String(data.roomCode || ''),
            lat: data.lat,
            lng: data.lng
          }
        }).then(() => reply({ ok: true, shown: true })).catch(() => reply({ ok: true, shown: false }))
      );
    } else {
      reply({ ok: true, shown: false });
    }
  } else if (data.type === 'AZ_BG_RECONCILE_PULL') {
    const snap = Object.assign({}, swBgSessionState, { pendingAlerts: swBgSessionState.pendingAlerts.slice() });
    if (data.ackAlerts) swBgSessionState.pendingAlerts = [];
    reply({ ok: true, state: snap });
  }
});

function notifyClientsToReconcile(tag) {
  return self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
    for (const client of clientsArr) {
      try {
        client.postMessage({ type: 'AZ_SW_RECONCILE_OUTBOX', tag: String(tag || 'sync'), ts: Date.now() });
      } catch (_) {}
    }
  });
}

self.addEventListener('sync', (event) => {
  if (!event) return;
  if (event.tag === 'az-outbox-reconcile' || event.tag === 'az-telemetry-keepalive') {
    event.waitUntil(notifyClientsToReconcile(event.tag));
  }
});

self.addEventListener('notificationclick', (event) => {
  try { event.notification.close(); } catch (_) {}
  const payload = (event.notification && event.notification.data) || {};
  const act = String(event.action || '');
  if (act === 'mark_read') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
        for (const client of clientsArr) {
          try {
            client.postMessage({
              type: 'AZ_MARK_MSG_READ',
              roomCode: payload.roomCode || '',
              msgId: payload.msgId || '',
              senderUid: payload.senderUid || ''
            });
          } catch (_) {}
        }
      })
    );
    return;
  }
  const msgType = act === 'reply_quick'
    ? 'AZ_QUICK_REPLY_PROMPT'
    : (payload.kind === 'alert' ? 'AZ_OPEN_CRITICAL_ALERT' : 'AZ_OPEN_GROUP_CHAT');
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.focus();
        }
        try {
          client.postMessage({
            type: msgType,
            roomCode: payload.roomCode || '',
            kind: payload.kind || 'chat',
            alertKind: payload.alertKind || '',
            msgId: payload.msgId || '',
            senderUid: payload.senderUid || '',
            senderQra: payload.senderQra || '',
            lat: payload.lat,
            lng: payload.lng
          });
        } catch (_) {}
        return client;
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow('./index.html');
      }
      return null;
    })
  );
});
