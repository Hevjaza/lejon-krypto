// Lejon Krypto service worker: nätverk först (alltid färsk data), cache bara som reserv offline.
const CACHE = 'lejon-krypto-v19';
const SHELL = ['./', './index.html', './style.css?v=22', './app.js?v=11', './gratis.js?v=3', './memecoin.js?v=13', './skanna.js?v=1', './aigraf.js?v=2', './botar.js?v=2', './gratis.json', './manifest.json', './icon-192.png', './apple-touch-icon.png', './data.json'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-store' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
