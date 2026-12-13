// Roman Bot service worker: precaches the app shell + game assets for offline
// fallback, and serves every same-origin GET NETWORK-FIRST (fetch from the
// network, update the cache with the fresh response; only fall back to the
// cache when the network fetch fails). Requests with a Range header, non-GET
// and cross-origin requests pass straight through to the network untouched.
//
// RELEASING: when you change anything under docs/, bump CACHE below (e.g.
// 'roman-bot-v1' -> 'roman-bot-v2'). Old caches are deleted on activate, so
// users pick up the new files on their next visit.

const CACHE = 'roman-bot-v2'; // <-- bump on release (see note above)

// App shell + game assets, relative to this script's directory (the SW scope).
const PRECACHE = [
  './',
  './index.html',
  './style.css',
  './manifest.webmanifest',
  './js/main.js',
  './js/render.js',
  './js/game.js',
  './js/world.js',
  './js/input.js',
  './js/audio.js',
  './js/screens.js',
  './js/asset-manifest.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
  './assets/attack.webp',
  './assets/bg.webp',
  './assets/bg2.webp',
  './assets/heart-lose.webp',
  './assets/heart.webp',
  './assets/idle.webp',
  './assets/star.webp',
];

const INDEX_URL = new URL('./index.html', self.location).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Tolerant precache: one failed/404 asset must not fail the install.
    await Promise.allSettled(PRECACHE.map((p) => cache.add(new URL(p, self.location).href)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return; // pass non-GET straight through
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // pass cross-origin through
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  if (req.headers.has('range')) return; // never intercept ranged (streaming) requests
  event.respondWith(networkFirst(req));
});

// NETWORK-FIRST: always fetch from the network; cache the fresh response and
// return it. Only when the network fetch fails (rejects) fall back to the
// cache. The page-side registration asks the browser to re-check this worker
// and calls registration.update() on load, so a new version activates quickly.
async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res && res.ok && res.status === 200 && !res.headers.has('content-range')) {
      const cache = await caches.open(CACHE);
      cache.put(req, res.clone()).catch(() => {});
    }
    return res;
  } catch {
    const cache = await caches.open(CACHE);
    return (await cache.match(req)) || (await cache.match(req.url)) ||
      (await cache.match(INDEX_URL)) ||
      new Response('offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}