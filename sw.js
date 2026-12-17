// KrediTrack : service worker. Garde l'application en mémoire pour qu'elle marche sans internet.
// Stratégie : d'abord le réseau (pour avoir les nouveautés), et si ça échoue ou tarde, la copie gardée.
importScripts('./precache.js');

const CACHE = 'kredtrack-' + self.KT_VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(self.KT_FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kredtrack-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function timeout(ms) { return new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms)); }

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/admin')) return; // le site admin n'est pas l'application : jamais de copie de l'accueil à sa place

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = url.origin + url.pathname; // sans les paramètres
    try {
      const res = await Promise.race([fetch(req.url, { cache: 'no-cache' }), timeout(2500)]);
      if (res && res.ok) cache.put(key, res.clone());
      return res;
    } catch (e) {
      const hit = (await cache.match(key)) || (await cache.match(req.url, { ignoreSearch: true }));
      if (hit) return hit;
      if (req.mode === 'navigate') {
        const home = (await cache.match('./index.html')) || (await cache.match(new URL('./index.html', self.location).href));
        if (home) return home;
      }
      return new Response('Hors ligne', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});
