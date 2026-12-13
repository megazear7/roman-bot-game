const CACHE_PREFIX = 'roman-bot-';
const CACHE_VERSION = 'v5'; // Bump on each release that changes docs/.
const CACHE = CACHE_PREFIX + CACHE_VERSION;
const SCOPE = self.registration.scope;
const INDEX_URL = new URL('./index.html', SCOPE).href;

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
  // Precache the app icons at install only. All image requests bypass fetch handling.
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-192.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];
const CORE_URLS = new Set(PRECACHE.map(path => new URL(path, SCOPE).href));
const MEDIA_PATH = /\.(png|jpg|jpeg|webp|gif|svg|ico|avif|mp4|webm|mp3|ogg|wav|m4a)$/i;

function eligible(request) {
  if (request.method !== 'GET' || request.headers.has('range')) return false;
  if (['image', 'video', 'audio'].includes(request.destination)) return false;
  return CORE_URLS.has(request.url) && !MEDIA_PATH.test(new URL(request.url).pathname);
}

function fullResponse(key, response) {
  return response && response.status === 200 && !response.redirected &&
    response.type !== 'opaque' && response.type !== 'opaqueredirect' &&
    !response.headers.has('content-range') &&
    // Don't let a host's HTML fallback replace a script, image, or stylesheet.
    !(/\.(js|css|webmanifest|png)$/i.test(new URL(key.url || key).pathname) &&
      /^text\/html/i.test(response.headers.get('content-type')));
}

// Keep the latest successful home navigation in the offline index entry.
function keyFor(request) {
  return request.url === SCOPE ? INDEX_URL : request;
}

async function save(request, response) {
  try {
    if (!fullResponse(request, response)) return;
    const copy = response.clone();
    const cache = await caches.open(CACHE);
    await cache.put(keyFor(request), copy);
  } catch { /* storage denied, full, or an incomplete body */ }
}

async function fallback(request) {
  try {
    const cache = await caches.open(CACHE);
    const key = keyFor(request);
    const response = await cache.match(key);
    if (fullResponse(key, response)) return response;
  } catch { /* treat a cache failure as a miss */ }
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.allSettled([...CORE_URLS].map(async url => {
    const request = new Request(url, { cache: 'reload' });
    await save(request, await fetch(request));
  })));
  event.waitUntil((async () => {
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

async function fetchCore(request) {
  const options = { cache: 'no-cache' };
  const response = await fetch(request, options);
  // Hosts may redirect index.html to the directory. Fetch that entry directly
  // so a navigation can still succeed without serving a redirect response.
  if (request.url === INDEX_URL && (response.redirected || response.type === 'opaqueredirect')) {
    return fetch(SCOPE, options);
  }
  return response;
}

async function networkFirst(request, network) {
  const response = await network;
  // Only a failed fetch permits offline fallback. A slow response or an HTTP
  // error must never silently substitute an older version of a core file.
  if (!response) return (await fallback(request)) || Response.error();
  return fullResponse(request, response) ? response : Response.error();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  try {
    if (!eligible(request)) return;
    const network = fetchCore(request).catch(() => null);
    // Clone before the caller consumes the body, without waiting for storage.
    event.waitUntil(network.then(response => save(request, response)).catch(() => {}));
    event.respondWith(networkFirst(request, network).catch(() => fetch(request)));
  } catch { /* let the browser handle the request directly */ }
});
