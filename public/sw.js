// Mancala Coach offline service worker.
// - Page loads (navigations) are network-first, so a new deploy shows up on the next open,
//   with the cached page as the offline fallback.
// - Other same-origin files (content-hashed build assets, icons) are cache-first.
// - The cache name carries the build id, and the built asset list is stamped in at build time (vite.config.ts),
//   so a new worker installs the complete new build before dropping the old cache. Offline works after one visit.
const CACHE_NAME = 'mancala-__BUILD_ID__';
const BUILD_ASSETS = [/*__BUILD_ASSETS__*/];
const PRECACHE_URLS = ['./', './index.html', './manifest.json', './icon.svg', ...BUILD_ASSETS];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // cache: 'reload' bypasses the browser's HTTP cache, so a fresh deploy never precaches a stale page.
      .then((cache) => cache.addAll(PRECACHE_URLS.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mancala-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function cachePut(request, response) {
  if (response && response.status === 200 && response.type === 'basic') {
    const copy = response.clone();
    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // never touch other origins (e.g. the sync API)

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => cachePut('./index.html', res))
        .catch(() => caches.match('./index.html', { ignoreVary: true }))
    );
    return;
  }

  event.respondWith(
    // ignoreVary: module scripts are requested with an Origin header (crossorigin), and servers that send
    // "Vary: Origin" would otherwise make every precached asset miss offline.
    caches.match(req, { ignoreVary: true }).then((cached) => cached || fetch(req).then((res) => cachePut(req, res)))
  );
});
