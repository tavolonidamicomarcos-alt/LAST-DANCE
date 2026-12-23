import assert from 'node:assert/strict'
import { after, before, test } from 'node:test'
import { Almacen } from '../lib/zancada/almacen-cliente.mjs'
import { apartado, crearNube, FALTA_SQL } from '../lib/zancada/nube.mjs'
import { disco } from './ayuda.mjs'
import { ANA, base, BETO, como, rpc, SQL } from './supabase.mjs'

let db
before(async () => { db = await base() })
after(() => db.close())
const pasos = (id, n, v = 0) => ({ tipo: 'pasos', id, base: v, dato: { id, n } })
const guardar = (quien, id, entradas) => rpc(db, quien, 'zancada_guardar', { cambio: id, entradas })
const conectar = (quien, otra = db) => crearNube({ url: 'http://x', clave: 'k', sesion: async () => (quien ? { token: quien } : {}), pedir: async (u, o) => { const [s, c] = await rpc(otra, o.headers.Authorization.slice(7), u.split('/').pop(), JSON.parse(o.body)); return new Response(JSON.stringify(c), { status: s }) } })
const cliente = async (quien) => { const a = new Almacen({ local: disco(), pedir: conectar(quien) }); await a.iniciar(); return a }

test('cada cuenta solo ve y cambia lo suyo; sin sesión no hay nada', async () => {
  assert.equal((await guardar(ANA, 'cambio-a1', [pasos('2026-01-01', 100)]))[1].estado, 200)
  assert.equal((await guardar(BETO, 'cambio-b1', [pasos('2026-01-01', 7)]))[1].estado, 200)
  assert.deepEqual((await rpc(db, ANA, 'zancada_leer'))[1].fichas.map((f) => f.dato.n), [100])
  assert.deepEqual((await rpc(db, BETO, 'zancada_leer'))[1].fichas.map((f) => f.dato.n), [7])
  assert.equal((await como(db, BETO, `update public.zancada_fichas set version = 99 where user_id = '${ANA}' returning 1`)).length, 0)
  await assert.rejects(como(db, BETO, `insert into public.zancada_fichas (user_id, tipo, id, version, dato) values ('${ANA}', 'pasos', '2026-01-09', 1, '{"id":"2026-01-09"}')`), /row-level security/)
  await assert.rejects(como(db, null, 'select * from public.zancada_fichas'), /permission denied/)
  assert.equal((await rpc(db, null, 'zancada_leer'))[0], 401)
  assert.equal((await rpc(db, null, 'zancada_guardar', { cambio: 'cambio-x', entradas: [pasos('2026-01-01', 1)] }))[0], 401)
})
test('todo o nada: una versión antigua o un dato no válido no escriben nada', async () => {
  const r = await guardar(ANA, 'cambio-a2', [pasos('2026-01-02', 5), pasos('2026-01-01', 200, 0)])
  assert.equal(r[1].estado, 409); assert.equal(r[1].fichas[0].dato.n, 100)
  assert.equal((await guardar(ANA, 'cambio-a3', [pasos('2026-01-02', 5), { ...pasos('2026-01-03', 5), dato: { id: 'otro' } }]))[1].code, '23514')
  assert.equal((await guardar(ANA, 'cambio-a4', [{ ...pasos('x', 5), tipo: 'inventado' }]))[1].code, '23514')
  assert.equal((await rpc(db, ANA, 'zancada_leer'))[1].fichas.length, 1)
})
test('el mismo envío dos veces cuenta una, y borrar deja la marca', async () => {
  for (let i = 0; i < 2; i++) { const [, r] = await guardar(ANA, 'cambio-a5', [pasos('2026-01-01', 300, 1)]); assert.deepEqual([r.estado, r.fichas[0].v], [200, 2]) }
  const [, r] = await guardar(ANA, 'cambio-a6', [{ ...pasos('2026-01-01', 0, 2), dato: null }])
  assert.deepEqual([r.fichas[0].v, r.fichas[0].borrada, r.fichas[0].dato], [3, true, null])
})
test('ejecutar el SQL otra vez no cambia nada, ni toca otras tablas', async () => {
  const antes = (await rpc(db, BETO, 'zancada_leer'))[1]
  await db.exec(SQL)
  assert.deepEqual((await rpc(db, BETO, 'zancada_leer'))[1], antes)
  assert.deepEqual((await db.query('select state from public.user_state')).rows[0].state, { tareas: [1] })
})
test('dos dispositivos de la misma cuenta se combinan', async () => {
  const a = await cliente(BETO), b = await cliente(BETO), g = { id: 'semana', sesiones: 3, minutos: 90, pasos: 10000, km: 8, fuerza: 3 }
  a.aplicar([{ tipo: 'objetivos', id: 'semana', dato: g }]); await a.sincronizar(); await b.refrescar()
  a.aplicar([{ tipo: 'objetivos', id: 'semana', dato: { ...g, km: 12 } }]); b.aplicar([{ tipo: 'objetivos', id: 'semana', dato: { ...g, fuerza: 5 } }])
  await a.sincronizar(); await b.sincronizar(); await a.refrescar()
  for (const x of [a, b]) { const { objetivos: o } = x.leer().estado; assert.deepEqual([o.km, o.fuerza, x.leer().sync, x.leer().choques.length], [12, 5, 'guardado', 0]) }
})
test('sin sesión o sin preparar la nube no se pierde lo pendiente y se explica', async () => {
  const vacia = await base({ preparada: false }), a = new Almacen({ local: disco(), pedir: conectar(ANA, vacia) })
  await a.iniciar(); assert.equal(a.leer().error, FALTA_SQL); await vacia.close()
  const b = await cliente(BETO); b.pedir = conectar(null)
  b.aplicar([{ tipo: 'pasos', id: '2026-02-02', dato: { id: '2026-02-02', n: 9 } }]); await b.sincronizar()
  assert.deepEqual([b.leer().caducada, b.leer().pendientes, b.leer().estado.pasos[0].n], [true, 1, 9])
  b.pedir = conectar(BETO); await b.refrescar(); await b.sincronizar(); assert.deepEqual([b.leer().caducada, b.leer().pendientes], [false, 0])
})
test('lo guardado de cada cuenta queda apartado en el dispositivo', () => {
  const d = disco(), a = apartado(d, 'nube:a:'), b = apartado(d, 'nube:b:')
  a.setItem('x', '1'); b.setItem('x', '2'); b.setItem('y', '3')
  assert.deepEqual([a.length, b.length, a.getItem('x'), a.key(0), a.key(1)], [1, 2, '1', 'x', null])
  b.removeItem('x'); assert.equal(a.getItem('x'), '1')
})
