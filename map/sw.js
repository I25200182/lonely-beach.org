/* App shell only. Map tiles are cached by app.js in the "kr-tiles" cache. */
const SHELL = 'kr-shell-3';
const FILES = ['./', 'app.js', 'style.css', 'places.json', 'manifest.webmanifest', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/vt.js', 'icons/192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(SHELL).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('kr-shell-') && k !== SHELL).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  /* network first, so edits show up at once; saved copy when there is no signal */
  e.respondWith((async () => {
    const c = await caches.open(SHELL), ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 6000);
    try {
      const r = await fetch(e.request.url, {signal: ctl.signal, cache: 'no-cache'});
      if (r.ok) c.put(u.origin + u.pathname, r.clone());
      return r;
    } catch (err) { return (await c.match(u.origin + u.pathname)) || Response.error(); }
    finally { clearTimeout(t); }
  })());
});
