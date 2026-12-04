/*
 * Lobby TV service worker (scope /tv/). Generated at build time from src/display/sw.js:
 * the build fills in BUILD_ID and the exact list of files the TV page needs.
 *
 * Its only job is to let the TV page start with no internet: the page itself, its
 * scripts, styles and fonts are saved on install and always served from the saved copy.
 * A new version is picked up when a new build is deployed (the page then reloads itself).
 * Pictures and videos are saved separately by the page (see media-cache.ts).
 */
const BUILD_ID = '__BUILD_ID__';
const PRECACHE = '__PRECACHE__';
const SHELL = 'lobbytv-shell-' + BUILD_ID;
const PAGE = '/tv/index.html';
// Hosts may add headers such as "Vary: Origin"; the saved files are the same either way.
const MATCH = { ignoreVary: true, ignoreSearch: true };

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('lobbytv-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // Supabase requests go straight to the network

  // Any TV address (/tv/482915, /tv/?code=...) gets the saved page.
  if (request.mode === 'navigate' && url.pathname.startsWith('/tv/')) {
    event.respondWith(
      caches.open(SHELL).then((cache) =>
        cache.match(PAGE, MATCH).then((saved) => saved || fetch(request).catch(() => offlinePage())),
      ),
    );
    return;
  }

  if (url.pathname.startsWith('/assets/') || url.pathname === '/favicon.svg') {
    event.respondWith(
      caches.match(request, MATCH).then(
        (saved) =>
          saved ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(SHELL).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});

function offlinePage() {
  const html =
    '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0;background:#0b1f3a;color:#fff;' +
    'font-family:Arial,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;cursor:none;text-align:center">' +
    '<div><h1 style="font-size:5vw;margin:0">Waiting for the internet</h1><p style="font-size:2.4vw;opacity:.8">' +
    'This screen will start by itself when it can connect.</p></div>' +
    '<script>setTimeout(function(){location.reload()},30000)</script>';
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}
