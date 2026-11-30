const CACHE_NAME = 'azimute-app-shell-v6.7';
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
  './data/shards/unidades-rmbh.json',
  './js/core/az-runtime.js',
  './js/core/az-contracts.js',
  './js/core/az-crypto.js',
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
  './js/modules/tac/tac-planta-ui.js',
  './js/modules/tac/tac-dock-menu.js',
  './js/modules/tac/tac-pen-controls.js',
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
  './js/modules/drones-reports.js'
];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request).catch(() => caches.match(event.request))
  );
});
