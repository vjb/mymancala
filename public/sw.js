// Mancala Coach offline service worker.
// - Page loads (navigations) are network-first, so a new deploy shows up on the next open,
//   with the cached page as the offline fallback.
// - Other same-origin files (content-hashed build assets, icons) are cache-first.
// - The cache name carries the build id (stamped at build time), so old caches are dropped.
const CACHE_NAME = 'mancala-__BUILD_ID__';
const PRECACHE_URLS = ['./', './index.html', './manifest.json', './icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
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
        .catch(() => caches.match('./index.html'))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => cachePut(req, res)))
  );
});
