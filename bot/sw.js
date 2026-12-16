// Lejon Bot: nätverk först (alltid färsk), cache bara som reserv offline. Data hämtas aldrig via cachen.
const CACHE = 'lejon-bot-v15';
const SHELL = ['./', './index.html', './app.css?v=23', './app.js?v=23', './manifest.json', './icon-192.png', './apple-touch-icon.png'];
const DATA = 'lejon-bot-data'; // senaste bots.json – bara reserv om nätet saknas
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE && x !== DATA).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method === 'GET' && u.hostname === 'raw.githubusercontent.com' && u.pathname.endsWith('/bots.json')) {
    const key = u.origin + u.pathname;
    e.respondWith(fetch(e.request).then(r => { if (r.ok) { const c = r.clone(); caches.open(DATA).then(x => x.put(key, c)); } return r; }).catch(() => caches.match(key).then(m => m || Response.error())));
    return;
  }
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-store' }).then(r => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
