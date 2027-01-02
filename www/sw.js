/* Encerramento: apaga a cópia offline da versão antiga e se remove do aparelho. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    // O site novo usa o mesmo endereço-base: preserva o cache dele (v7.99-5xx) e os mapas salvos.
    await Promise.all(keys.filter((k) => /^azimute-app-shell/.test(k) && !/-v7\.99-5\d\d$/.test(k)).map((k) => caches.delete(k)));
    await self.registration.unregister();
    const pages = await self.clients.matchAll({ type: 'window' });
    await Promise.all(pages.map((c) => c.navigate(c.url).catch(() => null)));
  })());
});
