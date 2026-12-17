const CACHE = 'nusaraya-offline-v2';
const SHELL = ['/', '/nusa.svg', '/manifest.json'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(SHELL);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await caches.delete('nusaraya-offline-v1');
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
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(files)));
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
    ['/nusa.svg', '/manifest.json', '/terraces.webp'].includes(pathname);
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
