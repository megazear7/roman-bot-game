const CACHE_PREFIX = 'roman-bot-';
const CACHE_VERSION = 'v3'; // Bump on each release that changes docs/.
const CACHE = CACHE_PREFIX + CACHE_VERSION;
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('./index.html', SCOPE).href;
const TIMEOUT_MS = 5000;

const PRECACHE = [
  './', // Some hosts redirect index.html to the directory.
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

function eligible(request) {
  const url = new URL(request.url);
  return request.method === 'GET' && url.origin === self.location.origin &&
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    !request.headers.has('range') &&
    request.destination !== 'audio' && request.destination !== 'video' &&
    !/\.(mp4|webm|mp3|ogg|wav|m4a)$/i.test(url.pathname);
}

function fullResponse(key, response) {
  return response && response.status === 200 && !response.redirected &&
    response.type !== 'opaque' && response.type !== 'opaqueredirect' &&
    !response.headers.has('content-range') &&
    // Don't let a host's HTML fallback replace a script, image, or stylesheet.
    !(/\.(js|css|webmanifest|webp|png)$/i.test(new URL(key.url || key).pathname) &&
      /^text\/html/i.test(response.headers.get('content-type')));
}

// Keep the latest successful home navigation in the offline index entry.
function keyFor(request) {
  return request.url === SCOPE ? INDEX_URL : request;
}

async function save(request, response) {
  try {
    if (!eligible(request) || !fullResponse(request, response)) return;
    const copy = response.clone();
    const cache = await caches.open(CACHE);
    await cache.put(keyFor(request), copy);
  } catch { /* storage denied, full, or an incomplete body */ }
}

async function fallback(request) {
  try {
    const cache = await caches.open(CACHE);
    const key = request.mode === 'navigate' ? INDEX_URL : keyFor(request);
    const response = await cache.match(key);
    if (fullResponse(key, response)) return response;
  } catch { /* treat a cache failure as a miss */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    await Promise.allSettled(PRECACHE.map(async (path) => {
      const request = new Request(new URL(path, SCOPE), { cache: 'reload' });
      await save(request, await fetch(request));
    }));
    try { await self.skipWaiting(); } catch { /* normal activation still works */ }
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.allSettled(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE)
        .map(k => caches.delete(k)));
    } catch { /* cache storage is optional */ }
    try { await self.clients.claim(); } catch { /* control begins on the next navigation */ }
  })());
});

async function networkFirst(request, network) {
  let timer;
  try {
    const timeout = new Promise(resolve => { timer = setTimeout(resolve, TIMEOUT_MS); });
    const response = await Promise.race([network, timeout]);
    if (response && response.status < 500) return response;
    const cached = await fallback(request);
    if (cached) return cached;
    // A timeout without a cached copy must still wait for the original fetch.
    return (await network) || new Response('Offline', { status: 503 });
  } finally {
    clearTimeout(timer);
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  try {
    if (!eligible(request)) return;
    const network = fetch(request, { cache: 'no-cache' }).catch(() => null);
    // Clone before the caller can consume the body. Even if a timeout wins,
    // keep the network fetch and cache write alive without delaying the page.
    event.waitUntil(network.then(response => save(request, response)).catch(() => {}));
    event.respondWith(networkFirst(request, network).catch(() => fetch(request)));
  } catch {
    event.respondWith(fetch(request));
  }
});
