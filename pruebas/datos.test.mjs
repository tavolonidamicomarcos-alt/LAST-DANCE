import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as A from '../lib/zancada/acciones.mjs'
import { delCatalogo, PLANTILLAS } from '../lib/zancada/catalogo.mjs'
import * as C from '../lib/zancada/copia.mjs'
import { componer } from '../lib/zancada/estado.mjs'
import * as F from '../lib/zancada/fuerza.mjs'
import { fusionar } from '../lib/zancada/fusion.mjs'
import { aDiario, desdeDiario, idDeNombre } from '../lib/zancada/legado.mjs'
import { validar } from '../lib/zancada/modelo.mjs'
import { completar, planCardio } from '../lib/zancada/cardio.mjs'
import { diarioAntiguo, sesion } from './ayuda.mjs'

const B = 'cat-press-de-banca'
const mapa = (fichas) => new Map(fichas.map((f) => [f.tipo + '/' + f.id, f.dato]))
const aplicar = (m, cambios) => { const r = new Map(m); for (const c of cambios) if (c.dato) r.set(c.tipo + '/' + c.id, c.dato); else r.delete(c.tipo + '/' + c.id); return r }
const deSesiones = (...ss) => componer(new Map(ss.map((s) => ['sesion/' + s.id, s])))

test('diario antiguo: conserva identificadores, notas, fechas y series', () => {
  const r = desdeDiario(diarioAntiguo())
  assert.deepEqual(r.omitidos, [])
  const e = componer(mapa(r.fichas))
  assert.deepEqual(e.cardio, diarioAntiguo().runs)
  assert.equal(e.pasos.length, 2)
  assert.deepEqual([e.objetivos.sesiones, e.objetivos.minutos, e.objetivos.pasos, e.objetivos.km], [4, 120, 9000, 12])
  assert.equal(e.sesiones.length, 2)
  assert.deepEqual(e.sesiones.flatMap((s) => s.ejercicios.map((b) => b.id)).sort(), ['g1', 'g2', 'g3', 'g4'])
  const remo = F.historial(e.sesiones, idDeNombre('Espalda', 'mi REMO raro'))
  assert.equal(remo.length, 2)
  assert.equal(remo[0].bloque.nota, 'Molestia lumbar')
  assert.equal(remo[0].bloque.sensacion, 'Dolor')
  assert.deepEqual(desdeDiario(diarioAntiguo()).fichas, r.fichas)
})
test('diario antiguo: ida y vuelta sin pérdidas', () => {
  const d = diarioAntiguo()
  const { diario, avisos } = aDiario(componer(mapa(desdeDiario(d).fichas)))
  assert.deepEqual(avisos, [])
  assert.deepEqual(diario.runs, d.runs)
  assert.deepEqual(diario.steps, d.steps)
  assert.deepEqual(diario.goals, d.goals)
  const orden = (xs) => [...xs].sort((a, b) => a.id.localeCompare(b.id))
  assert.deepEqual(orden(diario.gym), orden(d.gym))
})
test('diario antiguo: sin gym, y con una fila dañada que no arrastra al resto', () => {
  const { gym, ...solo } = diarioAntiguo()
  assert.equal(desdeDiario(solo).fichas.filter((f) => f.tipo === 'sesion').length, 0)
  const r = desdeDiario({ ...solo, gym: [{ ...gym[0], sets: [{ kg: 5, reps: 0 }] }, gym[1]] })
  assert.equal(r.omitidos.length, 1)
  assert.equal(r.fichas.filter((f) => f.tipo === 'sesion').length, 1)
})

test('renombrar y mover de grupo conserva historial, récords y rutinas', () => {
  const m = mapa(desdeDiario(diarioAntiguo()).fichas)
  const id = idDeNombre('Espalda', 'Mi remo raro')
  const antes = componer(m)
  const despues = componer(aplicar(m, A.guardarEjercicio({ ...antes.ejercicios.get(id), nombre: ' Remo  propio ', grupo: 'Hombros' })))
  assert.equal(despues.ejercicios.get(id).nombre, 'Remo propio')
  assert.deepEqual(F.historial(despues.sesiones, id), F.historial(antes.sesiones, id))
})
test('eliminar un ejercicio propio no toca otro del mismo día', () => {
  const m = mapa(desdeDiario(diarioAntiguo()).fichas)
  const e = componer(m), id = idDeNombre('Espalda', 'Mi remo raro')
  assert.deepEqual(A.uso(e, id), { sesiones: 2, series: 4, rutinas: 0 })
  const d = componer(aplicar(m, A.eliminarEjercicio(e, id)))
  assert.equal(d.ejercicios.has(id), false)
  assert.equal(d.sesiones.length, 2)
  assert.deepEqual(F.historial(d.sesiones, B), F.historial(e.sesiones, B).map((f) => ({ ...f, sesion: { ...f.sesion, ejercicios: f.sesion.ejercicios.filter((b) => b.ejercicioId === B) } })))
  assert.throws(() => A.eliminarEjercicio(e, B))
})
test('fusionar duplicados conserva todas las series y junta las coincidencias', () => {
  const s = sesion('2026-05-01', B, [[50, 10], [50, 9]], { sensacion: 'Con margen' })
  s.ejercicios.push({ ...sesion('x', 'otro', [[52, 8]]).ejercicios[0], sensacion: 'Al límite' }, { ...sesion('x', 'ajeno', [[5, 5]]).ejercicios[0] })
  const t = sesion('2026-05-03', 'otro', [[51, 10]])
  const m = new Map([['sesion/' + s.id, s], ['sesion/' + t.id, t], ['ejercicio/otro', { ...delCatalogo(B), id: 'otro', nombre: 'Banca', propio: true }],
    ['rutina/r', { id: 'r', nombre: 'R', dias: [], orden: 0, nota: '', ejercicios: [{ id: 'a', ejercicioId: 'otro', series: 3, min: 8, max: 12, descanso: 60 }] }]])
  const { cambios, vista } = A.fusionarEjercicios(componer(m), 'otro', B)
  assert.deepEqual({ ...vista, coincidencias: vista.coincidencias.length }, { sesiones: 2, series: 2, rutinas: 1, coincidencias: 1 })
  const e = componer(aplicar(m, cambios))
  assert.equal(e.ejercicios.has('otro'), false)
  assert.deepEqual(F.historial(e.sesiones, B).flatMap((f) => f.series.map((x) => x.kg)), [51, 50, 50, 52])
  assert.equal(e.sesiones[1].ejercicios[0].sensacion, 'Al límite')
  assert.equal(e.sesiones[1].ejercicios.length, 2)
  assert.equal(e.rutinas[0].ejercicios[0].ejercicioId, B)
  for (const c of cambios) if (c.dato) assert.ok(validar(c.tipo, c.dato).ok)
})

test('empezar una rutina precarga lo anterior y deja las series pendientes', () => {
  const e = deSesiones(sesion('2026-05-01', B, [[50, 10], [55, 8]]))
  const rutina = { id: 'r', nombre: 'Empuje', dias: [], ejercicios: [{ ejercicioId: B, series: 3, min: 6, max: 10, descanso: 120 }] }
  const s = A.crearSesion(e, { rutina, fecha: '2026-05-08' })
  assert.deepEqual(s.ejercicios[0].series.map((x) => [x.kg, x.reps, x.hecha]), [[50, 10, false], [55, 8, false], [55, 8, false]])
  assert.equal(s.ejercicios[0].descanso, 120)
  assert.ok(validar('sesion', s).ok)
  rutina.ejercicios[0].series = 1
  assert.equal(s.ejercicios[0].series.length, 3)
})
test('las plantillas usan ejercicios del catálogo y son válidas', () => {
  for (const p of PLANTILLAS) {
    assert.equal(p.rutinas.length, 4)
    for (const r of p.rutinas) {
      for (const x of r.ejercicios) assert.ok(delCatalogo(x.ejercicioId), x.ejercicioId)
      const s = A.crearSesion(componer(new Map()), { rutina: { ...r, id: 'x' } })
      assert.ok(validar('sesion', s).ok)
    }
  }
})
test('sustituir conserva las series ya hechas', () => {
  const s = sesion('2026-05-01', B, [[50, 10], [50, 10, { hecha: false }]])
  const r = A.sustituir(deSesiones(), s, s.ejercicios[0].id, delCatalogo('cat-aperturas'))
  assert.equal(r.ejercicios.length, 2)
  assert.deepEqual(r.ejercicios.map((b) => b.series.length), [1, 1])
})
test('rutina prevista por día de la semana y por rotación', () => {
  const r = (id, orden, dias = []) => ({ id, nombre: id, dias, orden, nota: '', ejercicios: [] })
  const e = (rs, ss = []) => ({ rutinas: rs, sesiones: ss })
  assert.equal(A.rutinaPrevista(e([r('a', 0, [1]), r('b', 1, [5])]), '2026-05-08').id, 'b')
  assert.equal(A.rutinaPrevista(e([r('a', 0, [1])]), '2026-05-08'), null)
  assert.equal(A.rutinaPrevista(e([r('a', 0), r('b', 1)], [{ rutinaId: 'b', fecha: '2026-05-01', estado: 'hecha' }]), '2026-05-08').id, 'a')
})

test('fusión de cambios: combina lo distinto y señala lo que choca', () => {
  const s = sesion('2026-05-01', B, [[50, 10], [50, 9]])
  const yo = structuredClone(s), otro = structuredClone(s)
  yo.ejercicios[0].series[0].kg = 52
  yo.ejercicios[0].series.push({ ...s.ejercicios[0].series[0], id: 'nueva-mia' })
  otro.ejercicios[0].series[1].reps = 8
  otro.nota = 'desde otra pestaña'
  const r = fusionar(s, yo, otro)
  assert.deepEqual(r.choques, [])
  assert.deepEqual(r.valor.ejercicios[0].series.map((x) => [x.kg, x.reps]), [[52, 10], [50, 8], [50, 10]])
  assert.equal(r.valor.nota, 'desde otra pestaña')
  otro.ejercicios[0].series[0].kg = 60
  assert.deepEqual(fusionar(s, yo, otro).choques.length, 1)
  assert.equal(fusionar(s, null, otro).choques.length, 1)
})

test('exportar e importar en una base vacía conserva los totales', () => {
  const fichas = mapa(desdeDiario(diarioAntiguo()).fichas)
  fichas.set('ejercicio/' + B, { ...delCatalogo(B), archivado: true })
  const texto = JSON.stringify(C.exportar(fichas))
  const a = C.analizar(texto, new Map())
  assert.deepEqual([a.rechazados.length, a.distintos.length, a.repetidos.length], [0, 0, 0])
  const dentro = mapa(C.fichasAImportar(a))
  assert.deepEqual(C.totales(dentro), C.totales(fichas))
  assert.deepEqual(new Map([...dentro].sort()), new Map([...fichas].sort()))
  const otra = C.analizar(texto, dentro)
  assert.equal(otra.nuevos.length, 0)
  assert.equal(otra.iguales, fichas.size)
})
test('importar: detecta repetidos con otro id, valida y no acepta archivos ajenos', () => {
  const fichas = mapa(desdeDiario(diarioAntiguo()).fichas)
  const j = C.exportar(fichas)
  j.datos.cardio = [{ ...j.datos.cardio[0], id: 'otro-id' }, { id: 'malo', date: '2026-02-31', type: 'Carrera', sec: 1, km: 1 }]
  const a = C.analizar(JSON.stringify(j), fichas)
  assert.equal(a.repetidos.length, 1)
  assert.equal(a.rechazados.length, 1)
  assert.equal(C.fichasAImportar(a).length, 0)
  assert.throws(() => C.analizar('hola', fichas), /JSON/)
  assert.throws(() => C.analizar('{"a":1}', fichas), /Zancada/)
  assert.throws(() => C.analizar('{"app":"zancada","formato":9,"datos":{}}', fichas), /más nueva/)
  assert.equal(C.analizar(JSON.stringify(diarioAntiguo()), new Map()).antiguo, true)
})
test('importar: un ejercicio propio con el mismo nombre se une al existente', () => {
  const e = (id) => ({ ...delCatalogo(B), id, nombre: 'Banca rara', propio: true })
  const s = sesion('2026-05-01', 'nuevo', [[10, 10]])
  const a = C.analizar(JSON.stringify(C.exportar(new Map([['ejercicio/nuevo', e('nuevo')], ['sesion/' + s.id, s]]))), new Map([['ejercicio/viejo', e('viejo')]]))
  assert.equal(a.unidos, 1)
  assert.equal(a.nuevos.length, 1)
  assert.equal(a.nuevos[0].dato.ejercicios[0].ejercicioId, 'viejo')
})
test('CSV: coma decimal, punto y coma, BOM y sin fórmulas', () => {
  const s = sesion('2026-05-01', B, [[52.5, 10, { rir: 2 }]])
  s.ejercicios[0].nota = '=SUMA(A1);"x"'
  const t = C.csvFuerza(deSesiones(s))
  assert.ok(t.startsWith('\ufeffFecha;'))
  assert.match(t, /2026-05-01;;;Pecho;Press de banca;Barra \(peso total\);1;Efectiva;52,5;;10;;2;/)
  assert.match(t, /"'=SUMA\(A1\);""x"""/)
})
test('validación: rechaza fechas imposibles, rangos invertidos y series hechas vacías', () => {
  const s = sesion('2026-05-01', B, [[50, 10]])
  assert.ok(validar('sesion', s).ok)
  assert.equal(validar('sesion', { ...s, fecha: '2026-02-30' }).ok, false)
  assert.equal(validar('sesion', { ...s, ejercicios: [{ ...s.ejercicios[0], min: 12, max: 8 }] }).ok, false)
  assert.equal(validar('sesion', { ...s, ejercicios: [{ ...s.ejercicios[0], series: [{ id: 'a', hecha: true }] }] }).ok, false)
  assert.equal(validar('__proto__', {}).ok, false)
})
test('cardio: tercer dato y orientación con dolor', () => {
  assert.equal(completar({ segundos: 1800, km: 5 }).segundos, 1800)
  assert.equal(completar({ km: 5, ritmo: 360 }).segundos, 1800)
  assert.equal(completar({ segundos: 1800, km: 5, ritmo: 300 }).valido, false)
  assert.equal(planCardio([{ date: '2026-05-01', type: 'Carrera', sec: 1200, km: 3, mood: 'Dolor' }], '2026-05-02').titulo, 'Descanso')
  assert.equal(planCardio([], '2026-05-02').min, 15)
})
