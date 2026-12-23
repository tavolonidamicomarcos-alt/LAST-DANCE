import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Almacen } from '../lib/zancada/almacen-cliente.mjs'
import { aplicar, leerTodo } from '../lib/zancada/almacen-servidor.mjs'
import { aDiario } from '../lib/zancada/legado.mjs'
import { sqlDeVuelta } from '../scripts/volver-atras.mjs'
import { baseDePrueba, diarioAntiguo, disco, red, sesion } from './ayuda.mjs'

const B = 'cat-press-de-banca'
const pasos = (id, n) => ({ tipo: 'pasos', id, dato: { id, n } })
const meterDiario = (db, d, v = 7) => db.sql.prepare('INSERT INTO diary VALUES (1, ?, ?) ON CONFLICT DO UPDATE SET version = excluded.version, data = excluded.data').run(v, JSON.stringify(d))
async function cliente(r, local = disco()) {
  const a = new Almacen({ local, pedir: (...x) => r.pedir(...x), espera: 1e6 })
  await a.iniciar()
  return a
}

test('migración: aditiva, idempotente y sin tocar el diario original', async () => {
  const db = baseDePrueba({ migrada: false })
  meterDiario(db, diarioAntiguo())
  const original = db.sql.prepare('SELECT * FROM diary').get()
  db.migrar()
  const uno = await leerTodo(db), dos = await leerTodo(db)
  assert.deepEqual(uno, dos)
  assert.equal(uno.fichas.length, 1 + 2 + 2 + 1 + 2)
  assert.deepEqual(db.sql.prepare('SELECT * FROM diary').get(), original)
  assert.deepEqual(uno.fichas.filter((f) => f.tipo === 'cardio').map((f) => f.dato.id).sort(), ['r1', 'r2'])
})
test('migración: si se vuelve atrás y se añade algo, después solo entra lo nuevo', async () => {
  const db = baseDePrueba()
  meterDiario(db, diarioAntiguo())
  await leerTodo(db)
  await aplicar(db, { id: 'borrado-1', entradas: [{ tipo: 'cardio', id: 'r1', base: 1, dato: null }] })
  const d = diarioAntiguo()
  d.runs.unshift({ ...d.runs[0], id: 'r3', date: '2026-05-03' })
  d.gym.unshift({ ...d.gym[0], id: 'g5' })
  meterDiario(db, d, 8)
  const { fichas } = await leerTodo(db)
  assert.deepEqual(fichas.filter((f) => f.tipo === 'cardio' && !f.borrada).map((f) => f.id).sort(), ['r2', 'r3'])
  assert.equal(fichas.filter((f) => f.tipo === 'sesion').length, 3)
})
test('vuelta atrás con datos nuevos y avance de nuevo: no se duplica nada', async () => {
  const db = baseDePrueba()
  meterDiario(db, diarioAntiguo())
  const a = await cliente(red(db)), s = sesion('2026-05-09', B, [[60, 8]])
  a.aplicar([{ tipo: 'sesion', id: s.id, dato: s }]); await a.sincronizar(); clearTimeout(a.timer)
  const antes = (await leerTodo(db)).fichas
  db.sql.exec(sqlDeVuelta(JSON.stringify(aDiario(a.leer().estado).diario)))
  const fila = db.sql.prepare('SELECT * FROM diary').get()
  assert.equal(fila.version, 8)
  assert.equal(JSON.parse(fila.data).gym.length, 5)
  assert.deepEqual((await leerTodo(db)).fichas, antes)
})
test('servidor: valida, y un cambio con un conflicto no se aplica a medias', async () => {
  const db = baseDePrueba()
  const mal = await aplicar(db, { id: 'cambio-malo', entradas: [{ tipo: 'pasos', id: '2026-05-01', base: 0, dato: { id: '2026-05-01', n: -4 } }] })
  assert.equal(mal.estado, 400)
  assert.equal((await aplicar(db, { hola: 1 })).estado, 400)
  assert.equal((await aplicar(db, { id: 'cambio-0001', entradas: [{ ...pasos('2026-05-01', 10), base: 0 }] })).estado, 200)
  const r = await aplicar(db, { id: 'cambio-0002', entradas: [{ ...pasos('2026-05-02', 5), base: 0 }, { ...pasos('2026-05-01', 5), base: 0 }] })
  assert.equal(r.estado, 409)
  assert.equal(r.cuerpo.fichas[0].dato.n, 10)
  assert.equal((await leerTodo(db)).fichas.length, 1)
})
test('doble envío del mismo cambio: se aplica una vez', async () => {
  const db = baseDePrueba(), c = { id: 'cambio-doble', entradas: [{ ...pasos('2026-05-01', 10), base: 0 }] }
  await aplicar(db, c)
  const r = await aplicar(db, c)
  assert.equal(r.estado, 200)
  assert.equal(r.cuerpo.fichas[0].v, 1)
})

test('sin conexión: lo pendiente sobrevive a cerrar la página y se envía al volver', async () => {
  const db = baseDePrueba(), r = red(db), local = disco()
  const a = await cliente(r, local)
  r.conexion = false
  const s = sesion('2026-05-01', B, [[50, 10]])
  a.aplicar([{ tipo: 'sesion', id: s.id, dato: s }])
  await a.sincronizar()
  assert.equal(a.leer().sync, 'sin-conexion')
  assert.equal(a.leer().pendientes, 1)
  clearTimeout(a.timer)
  const b = await cliente(r, local) // se reabre todavía sin conexión
  assert.equal(b.leer().estado.sesiones.length, 1)
  assert.equal(b.leer().listo, true)
  r.conexion = true
  await b.sincronizar()
  assert.equal(b.leer().sync, 'guardado')
  assert.equal((await leerTodo(db)).fichas.length, 1)
  clearTimeout(b.timer)
})
test('respuesta perdida: reintenta sin duplicar ni crear un conflicto', async () => {
  const db = baseDePrueba(), r = red(db), a = await cliente(r)
  a.aplicar([pasos('2026-05-01', 100)])
  r.fallos = ['despues']
  await a.sincronizar()
  assert.equal(a.leer().sync, 'sin-conexion')
  a.aplicar([pasos('2026-05-01', 200)]) // editar mientras tanto no altera el envío en duda
  await a.sincronizar()
  clearTimeout(a.timer)
  assert.deepEqual([a.leer().sync, a.leer().choques.length], ['guardado', 0])
  assert.equal((await leerTodo(db)).fichas[0].dato.n, 200)
})
test('dos pestañas: los cambios distintos se combinan', async () => {
  const db = baseDePrueba(), r = red(db)
  const a = await cliente(r)
  const s = sesion('2026-05-01', B, [[50, 10], [50, 9]])
  a.aplicar([{ tipo: 'sesion', id: s.id, dato: s }]); await a.sincronizar()
  const b = await cliente(r)
  const x = structuredClone(s), y = structuredClone(s)
  x.ejercicios[0].series[0].kg = 60; y.ejercicios[0].series[1].kg = 40
  a.aplicar([{ tipo: 'sesion', id: s.id, dato: x }]); await a.sincronizar()
  b.aplicar([{ tipo: 'sesion', id: s.id, dato: y }]); await b.sincronizar()
  assert.deepEqual(b.leer().estado.sesiones[0].ejercicios[0].series.map((z) => z.kg), [60, 40])
  assert.equal(b.leer().choques.length, 0)
  clearTimeout(a.timer); clearTimeout(b.timer)
})
test('dos pestañas: si chocan no se pisa la otra y la mía se puede recuperar', async () => {
  const db = baseDePrueba(), r = red(db)
  const a = await cliente(r), b = await cliente(r)
  a.aplicar([pasos('2026-05-01', 100)]); await a.sincronizar()
  b.aplicar([pasos('2026-05-01', 999)]); await b.sincronizar()
  assert.equal(b.leer().estado.pasos[0].n, 100)
  const [c] = b.leer().choques
  assert.equal(c.mia.n, 999)
  b.resolver(c.id, c.mia); await b.sincronizar()
  assert.equal((await leerTodo(db)).fichas[0].dato.n, 999)
  clearTimeout(a.timer); clearTimeout(b.timer)
})
test('deshacer recupera lo borrado y respeta lo editado después', async () => {
  const db = baseDePrueba(), a = await cliente(red(db))
  const s = sesion('2026-05-01', B, [[50, 10], [51, 9], [52, 8]])
  a.aplicar([{ tipo: 'sesion', id: s.id, dato: s }]); await a.sincronizar()
  const sin = structuredClone(s); sin.ejercicios[0].series.splice(1, 1)
  const hecho = a.aplicar([{ tipo: 'sesion', id: s.id, dato: sin }]); await a.sincronizar()
  assert.deepEqual(a.leer().estado.sesiones[0].ejercicios[0].series.map((x) => x.kg), [50, 52])
  a.aplicar([{ tipo: 'sesion', id: s.id, dato: { ...sin, nota: 'después' } }])
  a.deshacer(hecho)
  const f = a.leer().estado.sesiones[0]
  assert.deepEqual(f.ejercicios[0].series.map((x) => x.kg), [50, 51, 52])
  assert.equal(f.nota, 'después')
  const borrado = a.aplicar([{ tipo: 'sesion', id: s.id, dato: null }]); await a.sincronizar()
  a.deshacer(borrado); await a.sincronizar()
  assert.equal(a.leer().estado.sesiones.length, 1)
  assert.equal(a.leer().sync, 'guardado')
  clearTimeout(a.timer)
})
test('sesión caducada y disco lleno se avisan sin perder lo pendiente', async () => {
  const db = baseDePrueba(), r = red(db), a = await cliente(r)
  a.aplicar([pasos('2026-05-01', 1)])
  r.fallos = ['login']
  await a.sincronizar()
  assert.match(a.leer().error, /caducado/)
  assert.equal(a.leer().pendientes, 1)
  clearTimeout(a.timer)
  const lleno = await cliente(red(baseDePrueba()), disco(10))
  lleno.aplicar([pasos('2026-05-01', 1)])
  assert.equal(lleno.leer().sinDisco, true)
  await lleno.sincronizar()
  assert.equal(lleno.leer().sync, 'guardado')
  clearTimeout(lleno.timer)
})
test('importación grande: miles de fichas en un solo cambio', async () => {
  const db = baseDePrueba(), a = await cliente(red(db))
  a.aplicar(Array.from({ length: 1500 }, (_, i) => { const s = sesion('2026-05-01', B, [[i % 90, 10], [50, 9], [50, 9]]); return { tipo: 'sesion', id: s.id, dato: s } }))
  await a.sincronizar()
  assert.equal(a.leer().sync, 'guardado')
  assert.equal((await leerTodo(db)).fichas.length, 1500)
  clearTimeout(a.timer)
})
