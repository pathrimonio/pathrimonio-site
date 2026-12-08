const CACHE_NAME = 'sihay-web-shell-v5';
const SHELL_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/brand/SiHay_horizontal.png', '/brand/SiHay_isologo.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  // Solo se cachea la propia web. La API (Supabase, otro origen) y los mapas externos van siempre
  // directo a la red: así nunca quedan datos de una sesión guardados en el dispositivo.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) {
    return;
  }
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(event.request, clone));
        }
        return res;
      })
      .catch(() =>
        caches
          .match(event.request)
          // Sin conexión, cualquier enlace de la web (p. ej. /<slug-del-negocio>) abre la app guardada.
          .then((cached) => cached || (event.request.mode === 'navigate' ? caches.match('/index.html') : undefined))
      )
  );
});
