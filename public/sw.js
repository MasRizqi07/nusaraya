const CACHE = 'nusaraya-offline-v3';
const SHELL = ['/', '/nusa.svg', '/manifest.json', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.allSettled(SHELL.map((url) => cache.add(url)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith('nusaraya-offline-') && key !== CACHE)
          .map((key) => caches.delete(key))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data?.type !== 'CACHE_SHELL' || !Array.isArray(event.data.assets)) return;
  const files = event.data.assets.filter(
    (path) =>
      path === '/terraces.webp' ||
      (typeof path === 'string' &&
        /^\/_next\/static\/[\w./%\[\]-]+\.(css|js)$/.test(path) &&
        !path.includes('..'))
  );
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => Promise.allSettled(files.map((file) => cache.add(file))))
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const { origin, pathname, search } = new URL(request.url);
  if (origin !== self.location.origin || search || request.headers.has('RSC')) return;

  const home = pathname === '/' && request.mode === 'navigate';
  const asset =
    pathname.startsWith('/_next/static/') ||
    pathname.startsWith('/catalog/') ||
    ['/nusa.svg', '/manifest.json', '/terraces.webp', '/icon-192.png', '/icon-512.png'].includes(
      pathname
    );
  if (!home && !asset) return;

  const response = (async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(pathname, { ignoreVary: true });
    if (cached && (!self.navigator.onLine || pathname.startsWith('/_next/static/'))) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh.ok) {
        const copy = fresh.clone();
        event.waitUntil(
          cache.put(pathname, copy).catch((error) => console.warn('Cache unavailable', error.name))
        );
      }
      return fresh;
    } catch {
      return cached || Response.error();
    }
  })();
  event.respondWith(response);
});
