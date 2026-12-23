// Convierte la descarga «formato antiguo» en el SQL que la escribe en la tabla `diary`.
// Uso: node scripts/volver-atras.mjs zancada-formato-antiguo-AAAA-MM-DD.json > vuelta.sql
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function sqlDeVuelta(texto) {
  const d = JSON.parse(texto)
  if (!Array.isArray(d.runs) || !d.steps || d.goals?.length !== 4) throw Error('No es un diario con el formato antiguo.')
  const data = JSON.stringify(d).replaceAll("'", "''")
  return `INSERT INTO diary (id, version, data) VALUES (1, 1, '${data}') ON CONFLICT (id) DO UPDATE SET version = diary.version + 1, data = excluded.data;\n`
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) process.stdout.write(sqlDeVuelta(readFileSync(process.argv[2], 'utf8')))
