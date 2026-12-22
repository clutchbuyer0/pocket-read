/* Caddie offline support: the page and version file come from the network when it is there (so updates show
   straight away) and from the cache when it is not; everything else is served from the cache and refreshed behind. */
const CACHE = 'caddie-v1';
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './version.txt', './manifest.webmanifest', './icon-192.png']).catch(() => {}))); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
/* the page sends the files it loaded before this worker took over, so they are kept for offline play too */
self.addEventListener('message', e => { const L = (e.data && e.data.cache) || []; e.waitUntil(caches.open(CACHE).then(c => Promise.all(L.map(u => c.match(u).then(h => h || fetch(u).then(r => { if (r.ok || r.type === 'opaque') return c.put(u, r); }).catch(() => {})))))); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url), same = url.origin === location.origin, font = /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname);
  if (!same && !font) return;
  const fresh = req.mode === 'navigate' || url.pathname.endsWith('/version.txt');
  if (fresh){ e.respondWith(fetch(req).then(r => { if (r.ok){ const cp = r.clone(); caches.open(CACHE).then(c => c.put(url.pathname.endsWith('/version.txt') ? './version.txt' : req, cp)); } return r; })
      .catch(() => caches.match(url.pathname.endsWith('/version.txt') ? './version.txt' : req, {ignoreSearch:true}).then(m => m || caches.match('./')))); return; }
  e.respondWith(caches.open(CACHE).then(async c => { const hit = await c.match(req);
    const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
    return hit || net; }));
});
