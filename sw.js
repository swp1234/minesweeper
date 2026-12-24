const CACHE_NAME = 'minesweeper-v13-fair-boards';
const SCOPE = '/minesweeper/';
const ASSETS = [
  SCOPE,
  SCOPE + 'css/style.css?v=20261225',
  SCOPE + 'js/i18n.js?v=20261225',
  SCOPE + 'js/mines.js?v=20261225',
  SCOPE + 'js/app.js?v=20261225',
  SCOPE + 'manifest.json',
  SCOPE + 'icon-192.svg'
];
self.addEventListener('install', event => event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS)).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('minesweeper-') && key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE)) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(SCOPE, copy)); }
      return response;
    }).catch(() => caches.match(SCOPE)));
    return;
  }
  event.respondWith(caches.match(request).then(hit => hit || fetch(request).then(response => {
    if (response.ok) { const copy = response.clone(); caches.open(CACHE_NAME).then(cache => cache.put(request, copy)); }
    return response;
  })));
});
