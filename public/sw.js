/* GesDoc service worker: only keeps the offline page available.
   Medical data is never cached here (it lives encrypted in localStorage). */
const CACHE = 'gesdoc-offline-v1';
const ASSETS = [
    '/hors-ligne',
    '/offline.js',
    '/manifest.webmanifest',
    '/favicon.svg',
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches
            .open(CACHE)
            .then((c) => c.addAll(ASSETS))
            .then(() => self.skipWaiting()),
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k !== CACHE)
                        .map((k) => caches.delete(k)),
                ),
            )
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') {
        return;
    }
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) {
        return;
    }
    if (ASSETS.includes(url.pathname)) {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(CACHE).then((c) => c.put(req, copy));
                    return res;
                })
                .catch(() => caches.match(req)),
        );
        return;
    }
    // Page navigations: network first, offline page when the network is down.
    if (req.mode === 'navigate') {
        event.respondWith(fetch(req).catch(() => caches.match('/hors-ligne')));
    }
});
