// Permite abrir la aplicación sin conexión. Nunca guarda respuestas de /api: los datos van aparte.
const CACHE = 'zancada-v3'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zancada-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('message', (e) => {
  // La primera visita carga los archivos antes de que exista este proceso: la página se los envía.
  if (e.data?.archivos) e.waitUntil(caches.open(CACHE).then((c) => Promise.all(e.data.archivos.map((u) => c.match(u).then((r) => r || c.add(u).catch(() => {}))))))
})
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url)
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return
  if (e.request.mode === 'navigate') {
    if (u.pathname !== '/') return
    e.respondWith(fetch(e.request).then((r) => {
      if (r.ok && !r.redirected && (r.headers.get('content-type') || '').includes('text/html')) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put('/', copia))) }
      return r
    }).catch(() => caches.match('/').then((r) => r || Response.error())))
    return
  }
  if (!/^\/(assets|_next\/static)\/|\.(svg|webmanifest)$/.test(u.pathname)) return
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((n) => {
    if (n.ok) { const copia = n.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copia))) }
    return n
  })))
})
