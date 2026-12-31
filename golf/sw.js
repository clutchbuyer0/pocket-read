/* Caddie offline support, built for patchy signal (a car, a train):
   - the page and version file try the network for a few seconds, then use the saved copy, and are refreshed behind;
   - everything else comes straight from the saved copy and is refreshed behind;
   - the whole game (code, fonts, voices) is saved at install, so after one visit it plays with no signal at all. */
const CACHE = 'caddie-v2', WAIT = 3000;
const CORE = ['./', './version.txt', './manifest.webmanifest', './icon-192.png', './icon-180.png', '../vendor/three.bundle.js', '../shared/fonts.css',
  '../shared/fonts/barlow-500.woff2', '../shared/fonts/barlow-600.woff2', '../shared/fonts/barlow-700.woff2', '../shared/fonts/teko.woff2',
  './voice/w.json', './voice/j.json', './voice/w.bin', './voice/j.bin', './sfx/cup.mp3', './bodies/bodies.json', './bodies/bodies.bin'];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => Promise.all(CORE.map(u => c.add(u).catch(() => {}))))); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
/* keep one copy of each versioned file (golf.js?v=...), so the saved game doesn't grow with every update */
async function put(c, req, r){ const u = new URL(typeof req === 'string' ? req : req.url, location.href); if (u.search){ for (const k of await c.keys()){ const ku = new URL(k.url); if (ku.pathname === u.pathname && ku.search !== u.search && /[?&]v=/.test(ku.search)) await c.delete(k); } } await c.put(req, r); }
/* the page sends the files it loaded (code with its version tag), so they are kept for offline play too */
self.addEventListener('message', e => { const L = ((e.data && e.data.cache) || []).filter(u => !/version\.txt\?/.test(u)); e.waitUntil(caches.open(CACHE).then(c => Promise.all(L.map(u => c.match(u).then(h => h || fetch(u).then(r => { if (r.ok) return put(c, u, r); }).catch(() => {})))))); });
const timeout = (p, ms) => new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('slow')), ms); p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); }); });
self.addEventListener('fetch', e => {
  const req = e.request; if (req.method !== 'GET') return;
  const url = new URL(req.url); if (url.origin !== location.origin || url.pathname.includes('/crazygames/')) return; /* the portal build looks after itself */
  const isVer = url.pathname.endsWith('/version.txt'), fresh = req.mode === 'navigate' || isVer, key = isVer ? './version.txt' : req;
  if (fresh){ e.respondWith((async () => { const c = await caches.open(CACHE), net = fetch(req).then(async r => { if (r.ok) await put(c, isVer ? './version.txt' : (req.mode === 'navigate' ? './' : req), r.clone()); return r; });
      e.waitUntil(net.catch(() => {}));
      try { return await timeout(net, WAIT); } catch(err){ const m = await c.match(key, {ignoreSearch:true}) || await c.match('./'); return m || net; } })()); return; }
  e.respondWith((async () => { const c = await caches.open(CACHE), hit = await c.match(req) || (url.search ? null : await c.match(req, {ignoreSearch:true}));
    const net = fetch(req).then(async r => { if (r.ok) await put(c, req, r.clone()); return r; });
    if (hit){ e.waitUntil(net.catch(() => {})); return hit; } return net; })());
});
