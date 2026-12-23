// Genera docs/: la versión autónoma que publica GitHub Pages.
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const ruta = (p) => fileURLToPath(new URL(p, import.meta.url))
/** Escribe sw.js con la lista exacta de archivos. Su nombre de caché cambia solo si cambia el contenido. */
const sinConexion = () => ({
  name: 'zancada-sin-conexion',
  apply: 'build',
  closeBundle() {
    const docs = ruta('./docs')
    const archivos = readdirSync(docs, { recursive: true, withFileTypes: true }).filter((f) => f.isFile() && !['.nojekyll', 'sw.js'].includes(f.name))
      .map((f) => join(f.parentPath, f.name).slice(docs.length + 1).replaceAll('\\', '/')).sort()
    const plantilla = readFileSync(ruta('./web/sw.js'), 'utf8'), h = createHash('sha256').update(plantilla)
    for (const a of archivos) h.update(a).update(readFileSync(join(docs, a)))
    writeFileSync(join(docs, 'sw.js'), plantilla.replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__ARCHIVOS__', JSON.stringify(['./', ...archivos.filter((a) => a !== 'index.html')])))
  },
})

export default defineConfig({
  root: ruta('./web'),
  base: './',
  resolve: { alias: { '@': ruta('.') } },
  css: { postcss: { plugins: [] } },
  plugins: [react(), sinConexion()],
  build: { outDir: ruta('./docs'), emptyOutDir: true, target: 'es2022' },
})
