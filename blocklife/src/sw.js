// BlockLife service worker: lets the installed app start offline and pick up new versions.
// vite.config.ts copies this to dist/sw.js after each build and fills in the build id and the
// list of files. Pages (index.html) come from the network first, so an online launch always gets
// the newest version; the hashed game files never change, so they come from the cache first.
const VERSION = '__BUILD_ID__';
const PRECACHE = __PRECACHE__;
const CACHE = 'blocklife-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('blocklife-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.endsWith('/version.json') || url.pathname.endsWith('/sw.js')) return;
  if (req.mode === 'navigate') {
    // network first, so updates arrive on the next launch; the saved page when offline or when
    // the network takes more than a few seconds
    e.respondWith(
      (async () => {
        const cache = await caches.open(CACHE);
        const net = fetch(req.url, { cache: 'no-cache', credentials: 'same-origin' }).then((res) => {
          if (res.ok) cache.put('./', res.clone());
          return res;
        });
        const saved = await cache.match('./');
        if (!saved) return net;
        try {
          return await Promise.race([net, new Promise((_, fail) => setTimeout(() => fail(new Error('slow')), 4000))]);
        } catch {
          return saved;
        }
      })(),
    );
    return;
  }
  e.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(req);
      if (hit) return hit;
      const net = await fetch(req);
      if (net.ok && url.pathname.includes('/assets/')) cache.put(req, net.clone());
      return net;
    })(),
  );
});
