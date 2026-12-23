// Sirve docs/ como GitHub Pages: archivos estáticos dentro de una subcarpeta.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const DOCS = fileURLToPath(new URL('../docs', import.meta.url)), SUB = '/LAST-DANCE/'
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
/** `cambiar(archivo, texto)` permite simular una versión nueva. */
export async function servirDocs({ cambiar = (_f, d) => d } = {}) {
  const s = createServer((q, r) => {
    const ruta = normalize(new URL(q.url, 'http://x').pathname)
    try {
      if (!ruta.startsWith(SUB)) throw 0
      const f = ruta.slice(SUB.length) || 'index.html', d = cambiar(f, readFileSync(join(DOCS, f)))
      r.writeHead(200, { 'content-type': TIPOS[extname(f)] ?? 'application/octet-stream' }).end(d)
    } catch { r.writeHead(404).end() }
  })
  await new Promise((ok) => s.listen(0, '127.0.0.1', ok))
  return { url: `http://127.0.0.1:${s.address().port}${SUB}`, cerrar: () => s.close() }
}
