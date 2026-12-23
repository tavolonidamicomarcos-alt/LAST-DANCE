// Abre la aplicación desde el dispositivo, también sin conexión. El diario no pasa por aquí.
const CACHE = 'zancada-web-60eb04ce5fb2', ARCHIVOS = ["./","assets/index-D66x5pnG.css","assets/index-DsrWQ6vb.js","favicon.svg","icono-180.png","icono-192.png","icono-512.png","manifest.webmanifest","pista.svg"]
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('zancada-web-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return
  const pedido = e.request.mode === 'navigate' ? './' : e.request
  e.respondWith(caches.open(CACHE).then((c) => c.match(pedido, { ignoreSearch: true })).then((r) => r || fetch(e.request)))
})
