// Roman Bot service worker: precaches the app shell + game assets and serves
// the app offline. Video/audio files and HTTP Range requests bypass the worker
// entirely and go straight to the network (they are not cached).
//
// RELEASING: when you change anything under docs/, bump CACHE below (e.g.
// 'roman-bot-v1' -> 'roman-bot-v2'). Old caches are deleted on activate, so
// users pick up the new files on their next visit.

const CACHE = 'roman-bot-v1'; // <-- bump on release (see note above)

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
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  // Video/audio: don't intercept at all — let the browser go straight to the
  // network (Range requests for streaming aren't worth serving from cache).
  if (req.headers.has('range')) return;
  if (req.destination === 'video' || req.destination === 'audio') return;
  if (/\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(url.pathname)) return;
  event.respondWith(handle(req));
});

async function handle(req) {
  const isNav = req.mode === 'navigate' ||
    (req.headers.get('accept') || '').includes('text/html');
  if (isNav) return navigationFirst(req);
  return cacheFirst(req);
}

// Navigations: network first so deploys show up immediately; offline falls back
// to the cached index.html (either runtime-cached for this URL, or the
// precached one).
async function navigationFirst(req) {
  try {
    const res = await fetch(req);
    const cache = await caches.open(CACHE);
    cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch {
    const cache = await caches.open(CACHE);
    return (await cache.match(req.url)) || (await cache.match(INDEX_URL)) ||
      new Response('offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  }
}

// Same-origin assets: cache first, network fallback with runtime caching.
async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req.url);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(req, res.clone()).catch(() => {});
    return res;
  } catch (err) {
    return new Response('', { status: 504, statusText: 'offline' });
  }
}