// Acceso a D1. Cada cambio se aplica entero en una transacción o no se aplica.
import { desdeDiario } from './legado.mjs'
import { validarCambio } from './modelo.mjs'

const TROZO = 400_000 // caracteres por parámetro: D1 limita cada texto a 2 MB
const META = 'meta'

function trocear(filas) {
  const trozos = []
  let actual = [], largo = 0
  for (const f of filas) {
    const n = f.dato.length + f.id.length + 80
    if (actual.length && largo + n > TROZO) { trozos.push(actual); actual = []; largo = 0 }
    actual.push(f)
    largo += n
  }
  if (actual.length) trozos.push(actual)
  return trozos
}
const publica = (r) => ({ tipo: r.tipo, id: r.id, v: r.version, ...(r.borrada ? { borrada: true } : { dato: JSON.parse(r.dato) }) })

/**
 * Convierte el diario antiguo si tiene algo sin convertir. Se puede ejecutar cuantas veces haga falta:
 * los identificadores son deterministas, INSERT OR IGNORE no pisa nada y la tabla `diary` solo se lee.
 */
export async function migrar(db, ahora = Date.now()) {
  const viejo = await db.prepare('SELECT version, data FROM diary WHERE id = 1').first()
  const fila = await db.prepare('SELECT dato FROM fichas WHERE tipo = ? AND id = ?').bind(META, 'migracion').first()
  const meta = fila ? JSON.parse(fila.dato) : { version: 0, vistos: [], omitidos: [] }
  if (!viejo || viejo.version <= meta.version) return meta
  const vistos = new Set(meta.vistos)
  if (meta.version) {
    // Tras una vuelta atrás, el diario puede traer registros creados en esta versión: ya están y no se repiten.
    const { results } = await db.prepare(`SELECT json_extract(b.value,'$.id') AS id FROM fichas f, json_each(f.dato, '$.ejercicios') b WHERE f.tipo = 'sesion' AND f.borrada = 0`).all()
    for (const b of results) vistos.add('gym/' + b.id)
  }
  const r = desdeDiario(JSON.parse(viejo.data), vistos, meta.version ? '-v' + viejo.version : '')
  const nueva = { version: viejo.version, vistos: [...meta.vistos, ...r.vistos], omitidos: [...meta.omitidos, ...r.omitidos] }
  const filas = r.fichas.map((f) => ({ tipo: f.tipo, id: f.id, dato: JSON.stringify(f.dato) }))
  await db.batch([
    ...trocear(filas).map((t) =>
      db.prepare(`INSERT OR IGNORE INTO fichas (tipo, id, version, borrada, dato, actualizada)
        SELECT json_extract(value,'$.tipo'), json_extract(value,'$.id'), 1, 0, json_extract(value,'$.dato'), ? FROM json_each(?)`).bind(ahora, JSON.stringify(t))),
    db.prepare(`INSERT INTO fichas (tipo, id, version, borrada, dato, actualizada) VALUES (?, 'migracion', 1, 0, ?, ?)
      ON CONFLICT (tipo, id) DO UPDATE SET version = version + 1, dato = excluded.dato, actualizada = excluded.actualizada`).bind(META, JSON.stringify(nueva), ahora),
  ])
  return nueva
}

export async function leerTodo(db) {
  const meta = await migrar(db)
  const { results } = await db.prepare('SELECT tipo, id, version, borrada, dato FROM fichas WHERE tipo <> ?').bind(META).all()
  return { formato: 2, fichas: results.map(publica), omitidos: meta.omitidos }
}

async function leerClaves(db, entradas) {
  const claves = JSON.stringify(entradas.map(({ tipo, id }) => ({ tipo, id })))
  const { results } = await db.prepare(`SELECT f.tipo, f.id, f.version, f.borrada, f.dato FROM json_each(?) j
    JOIN fichas f ON f.tipo = json_extract(j.value,'$.tipo') AND f.id = json_extract(j.value,'$.id')`).bind(claves).all()
  return results.map(publica)
}
const aplicado = async (db, id) => !!(await db.prepare('SELECT 1 AS x FROM cambios WHERE id = ?').bind(id).first())

/** @returns {{estado:200|400|409, cuerpo:any}} */
export async function aplicar(db, cuerpo, ahora = Date.now()) {
  const c = validarCambio(cuerpo)
  if (!c.ok) return { estado: 400, cuerpo: { error: c.motivo } }
  const bien = async () => ({ estado: 200, cuerpo: { fichas: await leerClaves(db, c.entradas) } })
  if (await aplicado(db, c.id)) return bien()

  const bases = JSON.stringify(c.entradas.map(({ tipo, id, base }) => ({ tipo, id, base })))
  const filas = c.entradas.map((e) => ({ tipo: e.tipo, id: e.id, base: e.base, borrada: e.dato === null ? 1 : 0, dato: JSON.stringify(e.dato) }))
  try {
    await db.batch([
      // Si alguna ficha no está en la versión esperada, `valido` es NULL y la transacción entera se anula.
      db.prepare(`INSERT INTO cambios (id, creado, valido) SELECT ?, ?, CASE WHEN EXISTS (
          SELECT 1 FROM json_each(?) j LEFT JOIN fichas f ON f.tipo = json_extract(j.value,'$.tipo') AND f.id = json_extract(j.value,'$.id')
          WHERE COALESCE(f.version, 0) <> json_extract(j.value,'$.base')) THEN NULL ELSE 1 END`).bind(c.id, ahora, bases),
      ...trocear(filas).map((t) =>
        db.prepare(`INSERT INTO fichas (tipo, id, version, borrada, dato, actualizada)
          SELECT json_extract(value,'$.tipo'), json_extract(value,'$.id'), json_extract(value,'$.base') + 1, json_extract(value,'$.borrada'), json_extract(value,'$.dato'), ?
          FROM json_each(?) WHERE true
          ON CONFLICT (tipo, id) DO UPDATE SET version = excluded.version, borrada = excluded.borrada, dato = excluded.dato, actualizada = excluded.actualizada`).bind(ahora, JSON.stringify(t))),
      db.prepare('DELETE FROM cambios WHERE creado < ?').bind(ahora - 90 * 86400000),
    ])
  } catch (e) {
    if (!/constraint/i.test(String(e?.message ?? e))) throw e
    if (await aplicado(db, c.id)) return bien() // el mismo envío llegó dos veces a la vez
    return { estado: 409, cuerpo: { error: 'Hay cambios de otra sesión', fichas: await leerClaves(db, c.entradas) } }
  }
  return bien()
}
