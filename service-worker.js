/*
 * Offline support. Files are fetched from the network first, so a new deployment is
 * picked up as soon as the device is online, and the cache is used only when the
 * network is slow or unavailable. No version string is needed to publish updates.
 */
const CACHE = 'mealprep-offline';
const NETWORK_TIMEOUT_MS = 4000;
const ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './css/themes.css', './css/mobile.css',
  './js/main.js', './js/ui.js', './js/logic.js', './js/state.js', './js/i18n.js', './js/dom.js', './js/theme.js',
  './docs/HELP.html', './docs/ARCHITECTURE.html',
  './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-192.png', './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function networkFirst(request) {
  return caches.open(CACHE).then((cache) => {
    // 'no-cache' makes the browser revalidate with the server instead of trusting its own HTTP cache.
    const network = fetch(request, { cache: 'no-cache' }).then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    });
    const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), NETWORK_TIMEOUT_MS));
    return Promise.race([network, timeout]).catch(() =>
      cache.match(request, { ignoreSearch: request.mode === 'navigate' })
        .then((hit) => hit || (request.mode === 'navigate' ? cache.match('./index.html') : null) || network));
  });
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
