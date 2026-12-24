// Replaced by the build with a content hash and a complete list of shell files.
const prefix = 'blistr-static-portfolio-' + self.registration.scope + '|';
const CACHE = prefix + 'a6a6b320b4309106';
const ASSETS = ["./","./app-styles.css","./app.js","./assets/Gradient-2.png","./assets/Gradient-3.png","./assets/art/hinode-front.webp","./assets/art/hinode-metal.webp","./assets/art/hinode-sky.webp","./assets/art/hinode.webp","./assets/goellner/glitter.png","./assets/ilett-mask.png","./assets/ilett-ramp.png","./assets/masks/coatings.png","./assets/masks/hinode-front-1.png","./assets/masks/hinode-front-2.png","./assets/masks/hinode-front.png","./assets/masks/hinode-sky-0.png","./assets/masks/hinode-sky-1.png","./assets/masks/hinode-sky-2.png","./assets/masks/hinode-sky.png","./assets/micro-map.rgba","./assets/optics/hinode-cast.webp","./assets/optics/round.webp","./assets/phase-map.rgba","./assets/spectrum.png","./assets/thin-film-lut.png","./assets/thumbs/hinode.webp","./components/navigation.js","./components/translations.js","./engine/backup.js","./engine/blister.js","./engine/collection-design.js","./engine/device-tilt.js","./engine/doses.js","./engine/foil-worker.js","./engine/materials.js","./engine/messages.js","./engine/pack-size.js","./engine/pocket-motion.js","./engine/pocket-optics.js","./engine/prints.js","./engine/profile.js","./engine/pulse.js","./engine/reminders.js","./engine/renderer.js","./engine/series.js","./engine/shaders.js","./engine/shuffle.js","./engine/skin.js","./engine/software.js","./engine/ui-motion.js","./engine/unified-shaders.js","./engine/unified.js","./engine/vault.js","./engine/wrappers.js","./focus-pack.js","./i18n.js","./icon.svg","./icons/mark-180.png","./icons/mark-192.png","./icons/mark-512.png","./index.html","./interface.css","./manifest.webmanifest","./medications/confirm.js","./medications/samples.js","./medications/schedule.js","./packs.css","./packs.js","./platform/haptics.js","./skin.css","./time-wheel.js","./vendor/focus-blister.css"];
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
