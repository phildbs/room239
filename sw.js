// Always load the newest version of Room 239 after an update.
// GitHub Pages lets browsers reuse saved copies of files for up to 10 minutes, so right after an
// update a browser could mix old and new files and show a blank page. This worker asks the server
// whether each file changed before using it (a quick "not modified" when nothing did), and keeps
// the latest copy so the app still opens when the school internet drops.
// The files it hands to the page are marked "check before reusing", because otherwise the tab's own
// memory would keep reusing a file for those same 10 minutes without asking this worker.
// It only handles this site's own files. Firebase, fonts and other sites go straight to the network.
const CACHE = 'room239-files';
const recheck = r => {
  const h = new Headers(r.headers); h.set('Cache-Control', 'no-cache');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
};

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith((async () => {
    const key = url.origin + url.pathname;
    try {
      const res = await fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' });
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(key, copy)).catch(() => {}); }
      return recheck(res);
    } catch (err) {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(key) || (req.mode === 'navigate' && (await cache.match(url.origin + '/') || await cache.match(url.origin + '/index.html')));
      if (hit) return recheck(hit);
      throw err;
    }
  })());
});
