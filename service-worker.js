/*
 * Offline support. Files are fetched from the network first, so a new deployment is
 * picked up as soon as the device is online, and the cache is used only when the
 * network is slow or unavailable. No version string is needed to publish updates.
 *
 * The site may share an origin with other projects on GitHub Pages, so cache cleanup
 * touches only caches named "mealprep-*".
 */
const CACHE = 'mealprep-offline';
const NETWORK_TIMEOUT_MS = 4000;
/* A backup shared into the installed app is kept here until the app reads it (see js/main.js). */
const SHARE_KEY = './__share-import__';
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './css/themes.css', './css/mobile.css',
  './js/main.js', './js/ui.js', './js/logic.js', './js/state.js', './js/i18n.js', './js/dom.js', './js/theme.js', './js/picker.js', './js/nav.js', './js/starter.js', './js/scan.js', './js/gestures.js',
  './docs/HELP.html', './docs/ARCHITECTURE.html',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('mealprep-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function networkFirst(request) {
  return caches.open(CACHE).then((cache) => {
    // 'no-cache' makes the browser revalidate with the server instead of trusting its own HTTP cache.
    const network = fetch(request, { cache: 'no-cache' }).then((response) => {
      // Only complete 200 responses are cached: partial (206) and opaque ones cannot be stored.
      if (response.status === 200) cache.put(request, response.clone());
      return response;
    });
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS));
    return Promise.race([network, timeout]).catch(() =>
      cache.match(request, { ignoreSearch: request.mode === 'navigate' })
        .then((hit) => hit || (request.mode === 'navigate' ? cache.match('./index.html') : null) || network));
  });
}

/* Share target: Android posts the shared backup file here. Store it, then open the app to review it. */
function receiveShare(request) {
  return request.formData()
    .then(async (form) => {
      const file = form.get('backup');
      if (file && typeof file.text === 'function') {
        const cache = await caches.open(CACHE);
        await cache.put(SHARE_KEY, new Response(file, { headers: { 'Content-Type': 'application/json' } }));
      }
    })
    .catch(() => { /* a broken share still opens the app, which then reports nothing to review */ })
    .then(() => new Response(null, { status: 303, headers: { Location: './index.html?import=1' } }));
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.method === 'POST') {
    if (url.pathname.endsWith('/index.html')) event.respondWith(receiveShare(request));
    return;
  }
  if (request.method !== 'GET') return;
  event.respondWith(networkFirst(request));
});
