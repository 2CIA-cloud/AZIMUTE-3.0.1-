const CACHE_NAME = 'azimute-app-shell-v7.77';
const MAP_CACHE_NAME = 'azimute-map-tiles-v1';
let swNomadAlarmsState = { silencedByActiveGroup: false, alarms: [] };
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
  './js/core/gps-kalman-filter.js',
  './js/core/az-crypto.js',
  './js/core/az-transport.js',
  './js/core/nav-manager.js',
  './js/core/notification-audio-hub.js',
  './js/core/az-idb.js',
  './js/core/nexos-sdk.js',
  './js/core/storage-state.js',
  './js/core/firebase-persistence.js',
  './js/ui/mission-modes.js',
  './js/app.js',
  './js/modules/territory-units.js',
  './js/modules/orientation-orbe.js',
  './js/map/pmtiles-adapter.js',
  './js/modules/map-core.js',
  './js/modules/voice/voice-tactical.js',
  './js/modules/map-layers.js',
  './js/modules/nexo/nexo-engine.js',
  './js/modules/nexo/az-catalog.js',
  './js/modules/nexo/nexo-central.js',
  './js/modules/nexo/nexo-ai-provider.js',
  './js/modules/nexo/nexo-orchestrator.js',
  './js/modules/nexo/nomad-calendar.js',
  './js/modules/deslocamento/deslocamento-engine.js',
  './js/modules/tac/tac-planta-ui.js',
  './js/modules/tac/tac-dock-menu.js',
  './js/modules/tac/tac-pen-controls.js',
  './js/modules/tac/tac-team-panel.js',
  './js/modules/tac/tac-qr-sync.js',
  './js/modules/tac/tac-kml-export.js',
  './js/modules/aph/aph-view.html',
  './js/modules/aph/aph-offline.js',
  './js/modules/comms/ptt-worklet.js',
  './js/modules/dji-m3e-ingest.js',
  './js/modules/drone-live-rx.js',
  './js/modules/radio-converter.js',
  './js/modules/perf-ui.js',
  './js/modules/group-comms.js',
  './js/modules/shake-action.js',
  './js/modules/ui/tactical-landscape-kb.js',
  './js/modules/ui/external-web-viewer.js',
  './js/modules/ui/photo-numbers-extractor.js',
  './js/modules/ui/qualificacao-transito.js',
  './js/modules/ui/alvos-turno.js',
  './js/modules/safety/auth-access.js',
  './js/modules/safety/remote-device.js',
  './js/modules/safety/operator-account.js',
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
              cache.put(event.request, networkResp.clone()).then(() => trimMapCache(cache)).catch(() => {});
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
        caches.match(event.request, { ignoreSearch: true }).then((cached) => cached || new Response('', { status: 504 }))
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
  }
});

self.addEventListener('notificationclick', (event) => {
  try { event.notification.close(); } catch (_) {}
  const payload = (event.notification && event.notification.data) || {};
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientsArr) => {
      for (const client of clientsArr) {
        if ('focus' in client) {
          client.focus();
        }
        try {
          client.postMessage({
            type: 'AZ_OPEN_GROUP_CHAT',
            roomCode: payload.roomCode || '',
            kind: payload.kind || 'chat'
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
