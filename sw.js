/* CubaGo · Service Worker
   ACTUALIZAR LA APP: sube tus archivos nuevos a GitHub y cambia VERSION (p. ej. v2 -> v3).
   Así el navegador borra la caché vieja y descarga todo de nuevo.
   ACTUALIZAR DEPENDENCIAS: cambia la URL en DEPENDENCIAS (y la del <script> en index.html) y sube VERSION. */
const VERSION = 'v2';
const CACHE = 'cubago-' + VERSION;

/* Archivos propios (todos en la misma carpeta) */
const APP = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.ico',
  './favicon-16.png',
  './favicon-32.png',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-192.png',
  './icon-maskable-512.png'
];

/* Dependencias externas (CDN). Se guardan para que la app abra aun sin internet. */
const DEPENDENCIAS = [
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js',
  'https://fonts.googleapis.com/css2?family=Montserrat:wght@800;900&display=swap'
];

/* Hosts de CDN que se guardan en caché mientras se usan */
const CDN_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(CACHE);
    /* Lo propio es obligatorio; las dependencias externas son "mejor esfuerzo" para no romper la instalación */
    await c.addAll(APP.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    await Promise.all(DEPENDENCIAS.map(function (u) {
      return fetch(u, { mode: 'cors' }).then(function (r) { if (r.ok) return c.put(u, r); }).catch(function () {});
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.filter(function (k) { return k.indexOf('cubago-') === 0 && k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
    await self.clients.claim();
  })());
});

self.addEventListener('message', function (e) {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  /* Supabase (datos, login, tiempo real): siempre directo a la red, nunca en caché */
  if (url.hostname.slice(-12) === 'supabase.co' || url.protocol === 'wss:') return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  /* Páginas: red primero (así siempre ves la última versión); sin internet, la copia guardada */
  if (req.mode === 'navigate') {
    e.respondWith((async function () {
      try {
        const r = await fetch(req);
        if (r && r.ok) { const c = await caches.open(CACHE); c.put('./index.html', r.clone()); }
        return r;
      } catch (err) {
        const c = await caches.open(CACHE);
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  /* Archivos propios y CDN: caché primero y se refresca en segundo plano */
  const mismo = url.origin === self.location.origin;
  if (mismo || CDN_HOSTS.indexOf(url.hostname) !== -1) {
    e.respondWith((async function () {
      const c = await caches.open(CACHE);
      const hit = await c.match(req, { ignoreSearch: mismo });
      const red = fetch(req).then(function (r) {
        if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone());
        return r;
      }).catch(function () { return null; });
      if (hit) { e.waitUntil(red); return hit; }
      return (await red) || Response.error();
    })());
  }
});

/* Al tocar una notificación, abre o enfoca la app */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil((async function () {
    const lista = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of lista) { if ('focus' in c) return c.focus(); }
    if (self.clients.openWindow) return self.clients.openWindow('./index.html');
  })());
});
