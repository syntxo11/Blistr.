// Replaced by the build with a content hash and a complete list of shell files.
const prefix = 'blistr-static-portfolio-' + self.registration.scope + '|';
const CACHE = prefix + '__BUILD__';
const ASSETS = /*SHELL*/ [];
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then(async (cache) => {
        await Promise.allSettled(
          ASSETS.map(async (url) => {
            const response = await fetch(url, { cache: 'reload' });
            if (
              response.ok &&
              new URL(response.url).origin === self.location.origin &&
              response.type !== 'opaqueredirect'
            )
              await cache.put(url, response);
          }),
        );
      })
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(keys.filter((k) => k.startsWith(prefix) && k !== CACHE).map((k) => caches.delete(k))),
        ),
      self.clients.claim(),
    ]),
  );
});
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (
    !url.href.startsWith(self.registration.scope) ||
    url.origin !== self.location.origin ||
    url.search ||
    event.request.headers.has('Authorization')
  )
    return;
  const path = url.pathname.slice(new URL(self.registration.scope).pathname.length);
  if (
    !ASSETS.includes('./' + path) &&
    !/^(assets|icons|textures)\/[a-zA-Z0-9_./-]+\.(?:png|webp|svg|rgba)$/.test(path)
  )
    return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (
          response.ok &&
          new URL(response.url).origin === self.location.origin &&
          response.type !== 'opaqueredirect'
        ) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(event.request, copy)));
        }
        return response;
      })
      .catch(
        async () =>
          (await (await caches.open(CACHE)).match(event.request)) || new Response('Offline', { status: 503 }),
      ),
  );
});
