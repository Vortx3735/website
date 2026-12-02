// Keeps photos in the visitor's browser after the first time they load, so later pages and visits show them right away.
// Files in /_astro/ have a fingerprint in the name, so they never change and are used straight from the cache.
// The page also sends the list of every image on the site (precache.json). They are all saved in the background after the first visit,
// so opening any photo later, even the large expanded copies, is instant.
// Other images (logos, hero photo) show from the cache first and refresh quietly in the background.
const CACHE = 'vortx-images-v1';
const MAX = 800; // most photos kept; the oldest go first

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('vortx-images-') && k !== CACHE) await caches.delete(k);
  await self.clients.claim();
})()));

const isImage = (r, u) => r.destination === 'image' || /\.(png|jpe?g|webp|avif|gif|svg|ico)$/i.test(u.pathname);

async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX))) await cache.delete(k);
}

self.addEventListener('fetch', (e) => {
  const r = e.request;
  if (r.method !== 'GET' || r.headers.has('range')) return;
  const u = new URL(r.url);
  if (u.origin !== location.origin || !isImage(r, u)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(r);
    if (hit && u.pathname.includes('/_astro/')) return hit;
    const fresh = fetch(r).then(async (res) => {
      if (res.ok) { await cache.put(r, res.clone()); await trim(cache); }
      return res;
    });
    if (hit) { e.waitUntil(fresh.catch(() => {})); return hit; }
    return fresh;
  })());
});

// Save every image on the site, a few at a time, skipping the ones already saved.
let busy = false;
self.addEventListener('message', (e) => {
  if (e.data?.type !== 'precache' || busy) return;
  busy = true;
  e.waitUntil((async () => {
    try {
      const cache = await caches.open(CACHE);
      const queue = [...e.data.urls];
      const worker = async () => {
        for (let u; (u = queue.shift()); ) {
          try {
            if (await cache.match(u)) continue;
            const res = await fetch(u);
            if (res.ok) await cache.put(u, res);
          } catch { /* offline or blocked: try again next visit */ }
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      await trim(cache);
    } finally { busy = false; }
  })());
});
