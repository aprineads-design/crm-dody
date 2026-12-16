const CACHE = 'dody-crm-offline-v1';
const OFFLINE = '/offline.html';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([OFFLINE, '/icons/icon-192x192.png']);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('fhrcar-cache-') || (key.startsWith('dody-crm-offline-') && key !== CACHE)) {
        await caches.delete(key);
      }
    }
    await self.clients.claim();
  })());
});

// Never store authenticated responses, API requests or CRM pages.
self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || request.method !== 'GET') return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).catch(async () =>
      (await caches.match(OFFLINE, { cacheName: CACHE })) ||
      new Response('Dody CRM memerlukan koneksi internet.', { status: 503 })
    ));
  } else if (url.pathname === '/icons/icon-192x192.png') {
    event.respondWith(caches.match(url.pathname, { cacheName: CACHE }).then(hit => hit || fetch(request)));
  }
});
