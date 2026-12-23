import assert from 'node:assert/strict'
import { test } from 'node:test'
import { delCatalogo } from '../lib/zancada/catalogo.mjs'
import * as F from '../lib/zancada/fuerza.mjs'
import { musculos } from '../lib/zancada/fuerza.mjs'
import { ejerciciosDe } from '../lib/zancada/catalogo.mjs'
import { leerNumero, sumarMeses, lunes } from '../lib/zancada/fechas.mjs'
import { sesion } from './ayuda.mjs'

const B = 'cat-press-de-banca'
const banca = delCatalogo(B)
const comparar = (ss, mes, id = B) => F.compararMes(F.historial(ss, id), mes)
const consejo = (ss, hoy, e = banca) => F.recomendar(F.historial(ss, e.id), e, hoy)

test('mejora mensual: 50 × 10 → 55 × 10 es +10 %', () => {
  const r = comparar([sesion('2026-04-10', B, [[50, 10]]), sesion('2026-05-10', B, [[55, 10], [60, 6]])], '2026-05')
  assert.equal(r.estado, 'ok')
  assert.equal(r.pct, 10)
  assert.equal(r.variacion, '+10 %')
  assert.deepEqual([r.sesionesAntes, r.sesiones], [1, 1])
})
test('mejora mensual: porcentaje negativo', () => {
  const r = comparar([sesion('2026-04-10', B, [[50, 10]]), sesion('2026-05-10', B, [[45, 10]])], '2026-05')
  assert.equal(r.pct, -10)
  assert.equal(r.variacion, '−10 %')
  assert.equal(r.mejora, -1)
})
test('mejora mensual: 55 × 6 frente a 50 × 10 pide series equivalentes', () => {
  const r = comparar([sesion('2026-04-10', B, [[50, 10]]), sesion('2026-05-10', B, [[55, 6]])], '2026-05')
  assert.equal(r.estado, 'sin-equivalentes')
  assert.equal(r.pct, undefined)
  assert.match(r.texto, /equivalentes.*10 reps/)
})
test('mejora mensual: referencia de 0 kg no divide entre cero', () => {
  const r = comparar([sesion('2026-04-10', B, [[0, 10]]), sesion('2026-05-10', B, [[5, 10]])], '2026-05')
  assert.equal(r.estado, 'desde-cero')
  assert.equal(r.pct, null)
  assert.equal(r.mejora, 1)
})
test('mejora mensual: meses sin datos', () => {
  const abril = sesion('2026-04-10', B, [[50, 10]])
  assert.equal(comparar([abril], '2026-05').estado, 'sin-mes')
  assert.equal(comparar([abril], '2026-04').estado, 'sin-anterior')
  assert.equal(comparar([], '2026-04').estado, 'sin-mes')
})
test('mejora mensual: enero se compara con diciembre del año anterior', () => {
  assert.equal(sumarMeses('2027-01', -1), '2026-12')
  assert.equal(sumarMeses('2026-12', 1), '2027-01')
  assert.equal(comparar([sesion('2026-12-30', B, [[40, 8]]), sesion('2027-01-02', B, [[42, 8]])], '2027-01').pct, 5)
})
test('mejora mensual: el cambio de equipo no se compara', () => {
  const r = comparar([sesion('2026-04-10', B, [[50, 10]]), sesion('2026-05-10', B, [[30, 10]], { carga: 'mancuerna' })], '2026-05')
  assert.equal(r.estado, 'cambio-equipo')
})
test('mejora mensual: peso corporal compara repeticiones, tiempo compara segundos', () => {
  assert.equal(comparar([sesion('2026-04-10', B, [[null, 10]], { carga: 'corporal' }), sesion('2026-05-10', B, [[null, 12]], { carga: 'corporal' })], '2026-05').pct, 20)
  const t = comparar([sesion('2026-04-10', B, [[null, 60]], { carga: 'tiempo' }), sesion('2026-05-10', B, [[null, 90]], { carga: 'tiempo' })], '2026-05')
  assert.equal(t.pct, 50)
  assert.equal(t.ahora, '1:30')
})
test('mejora mensual: menos asistencia es mejora y no da un porcentaje negativo', () => {
  const r = comparar([sesion('2026-04-10', B, [[30, 8]], { carga: 'asistencia' }), sesion('2026-05-10', B, [[20, 8]], { carga: 'asistencia' })], '2026-05')
  assert.equal(r.mejora, 1)
  assert.equal(r.pct, null)
  assert.equal(r.variacion, '10 kg menos de ayuda')
})
test('mejora mensual: calentamiento y series pendientes no cuentan', () => {
  const r = comparar([sesion('2026-04-10', B, [[50, 10]]), sesion('2026-05-10', B, [[80, 10, { tipo: 'calentamiento' }], [90, 10, { hecha: false }], [55, 10]])], '2026-05')
  assert.equal(r.pct, 10)
})

const dos = (kg, extra = {}) => ['2026-05-04', '2026-05-07'].map((d) => sesion(d, B, [[kg, 12], [kg, 12], [kg, 12]], { sensacion: 'Con margen', ...extra }))
test('progresión: sube con dos sesiones completas y con margen', () => {
  const r = consejo(dos(50), '2026-05-10')
  assert.equal(r.subir, true)
  assert.equal(r.kg, 52.5)
})
test('progresión: con 20 y 22,5 kg disponibles nunca propone 20,5 ni redondea al alza', () => {
  const e = { ...delCatalogo('cat-curl-martillo'), pesos: [22.5, 20, 17.5] }
  const ss = ['2026-05-04', '2026-05-07'].map((d) => sesion(d, e.id, [[20, 12], [20, 12]], { sensacion: 'Con margen', carga: 'mancuerna' }))
  const r = consejo(ss, '2026-05-10', e)
  assert.equal(r.subir, false)
  assert.equal(r.titulo, 'Mantén 20 kg')
  assert.match(r.motivo, /22,5 kg \(\+12,5 %\)/)
  assert.doesNotMatch(r.titulo + r.motivo, /20,5/)
})
test('progresión: usa el siguiente peso real si el salto es pequeño y avisa si no hay más', () => {
  assert.equal(consejo(dos(60), '2026-05-10', { ...banca, pesos: [60, 61, 70] }).kg, 61)
  const tope = consejo(dos(60), '2026-05-10', { ...banca, pesos: [50, 60] })
  assert.equal(tope.subir, false)
  assert.match(tope.motivo, /No tienes un peso mayor/)
})
test('progresión: el dolor nunca permite subir, en la serie, en el ejercicio o en la sesión previa', () => {
  const [a, b] = dos(50)
  const conDolor = structuredClone(b); conDolor.ejercicios[0].series[1].dolor = true
  assert.equal(consejo([a, conDolor], '2026-05-10').titulo, 'Pausa el ejercicio')
  const calentando = structuredClone(b); calentando.ejercicios[0].series.push({ ...calentando.ejercicios[0].series[0], id: 'c', tipo: 'calentamiento', dolor: true })
  assert.equal(consejo([a, calentando], '2026-05-10').subir, false)
  const ejercicio = structuredClone(b); ejercicio.ejercicios[0].sensacion = 'Dolor'
  assert.equal(consejo([a, ejercicio], '2026-05-10').subir, false)
  const previa = structuredClone(a); previa.ejercicios[0].series[0].dolor = true
  assert.equal(consejo([previa, b], '2026-05-10').subir, false)
})
test('progresión: explica qué falta', () => {
  const r = consejo([sesion('2026-05-07', B, [[50, 12], [50, 11], [50, 10]], { sensacion: 'Al límite' })], '2026-05-08')
  assert.equal(r.subir, false)
  assert.equal(r.titulo, 'Mantén 50 kg')
  assert.match(r.falta.join(' '), /Faltan 2 series por llegar a 12/)
  assert.match(r.falta.join(' '), /margen/)
  assert.match(r.falta.join(' '), /dos sesiones seguidas/)
})
test('progresión: técnica inestable, series cortas, pesos distintos y RIR bajo no suben', () => {
  assert.equal(consejo(dos(50, { sensacion: 'Técnica inestable' }), '2026-05-10').subir, false)
  assert.equal(consejo([sesion('2026-05-07', B, [[50, 5], [50, 12]])], '2026-05-08').titulo, 'No subas la carga')
  assert.equal(consejo([sesion('2026-05-07', B, [[50, 12], [45, 12]])], '2026-05-08').titulo, 'Mantén las cargas')
  const [a, b] = dos(50); b.ejercicios[0].series[2].rir = 0
  assert.equal(consejo([a, b], '2026-05-10').subir, false)
})
test('progresión: el RIR ≥ 2 en todas las series vale como margen', () => {
  const ss = ['2026-05-04', '2026-05-07'].map((d) => sesion(d, B, [[50, 12, { rir: 2 }], [50, 12, { rir: 3 }]]))
  assert.equal(consejo(ss, '2026-05-10').subir, true)
})
test('progresión: tras una pausa larga pide reevaluar', () => {
  assert.equal(consejo(dos(50), '2026-07-01').titulo, 'Reevalúa la carga')
})
test('progresión: con asistencia se propone reducir la ayuda', () => {
  const ss = ['2026-05-04', '2026-05-07'].map((d) => sesion(d, B, [[30, 12], [30, 12]], { sensacion: 'Con margen', carga: 'asistencia' }))
  assert.equal(consejo(ss, '2026-05-10', { ...banca, carga: 'asistencia' }).kg, 25)
})
test('estancamiento: cuatro sesiones iguales avisan; con una mejora, no', () => {
  const ds = ['2026-05-01', '2026-05-04', '2026-05-07', '2026-05-10']
  const iguales = ds.map((d) => sesion(d, B, [[50, 8], [50, 8]]))
  assert.equal(F.estancamiento(F.historial(iguales, B)).sesiones, 4)
  const mejora = [...iguales.slice(0, 3), sesion('2026-05-10', B, [[50, 9], [50, 8]])]
  assert.equal(F.estancamiento(F.historial(mejora, B)), null)
  assert.equal(F.estancamiento(F.historial(iguales.slice(1), B)), null)
  const menosAyuda = ds.map((d, i) => sesion(d, B, [[30 - i * 5, 8]], { carga: 'asistencia' }))
  assert.equal(F.estancamiento(F.historial(menosAyuda, B)), null)
})
test('récords: carga, repeticiones y volumen por separado; la primera vez no es récord', () => {
  const a = sesion('2026-05-01', B, [[50, 10], [50, 10]]), b = sesion('2026-05-04', B, [[60, 5]]), c = sesion('2026-05-07', B, [[40, 15]])
  const r = F.records(F.historial([a, b, c], B), 'barra')
  assert.deepEqual([r.carga.kg, r.reps.u, r.volumen.v], [60, 15, 1000])
  assert.deepEqual(F.recordsDeSesion(a, [a]), [])
  assert.deepEqual(F.recordsDeSesion(b, [a, b]).map((x) => x.tipo), ['Carga'])
  assert.deepEqual(F.recordsDeSesion(c, [a, b, c]).map((x) => x.tipo), ['Repeticiones'])
})
test('1RM estimada: Epley y solo con 2 a 10 repeticiones', () => {
  const r = F.estimar1RM(F.historial([sesion('2026-05-01', B, [[60, 10], [40, 20]])], B))
  assert.equal(Math.round(r.kg), 80)
  assert.equal(r.serie, '60 kg × 10')
  assert.equal(F.estimar1RM(F.historial([sesion('2026-05-01', B, [[null, 10]], { carga: 'corporal' })], B)), null)
})
test('gráficas: no mezclan familias de carga y ordenan por fecha', () => {
  const filas = F.historial([sesion('2026-05-01', B, [[50, 10]]), sesion('2026-05-04', B, [[20, 10]], { carga: 'mancuerna' }), sesion('2026-04-01', B, [[45, 10]])], B)
  assert.deepEqual(F.puntos(filas, 'carga', { fam: 'barra' }).map((p) => p.valor), [45, 50])
  assert.deepEqual(F.puntos(filas, 'reps', { fam: 'barra', kgFijo: 50 }).map((p) => p.valor), [10])
  assert.deepEqual(F.puntos(filas, 'volumen', { fam: 'barra', desde: '2026-04-15' }).map((p) => p.valor), [500])
})
test('mapa muscular: series directas y secundarias de la semana', () => {
  const m = musculos([sesion('2026-05-06', B, [[50, 10], [50, 10]]), sesion('2026-04-01', B, [[50, 10]])], ejerciciosDe([]), '2026-05-04', '2026-05-10')
  assert.deepEqual(m.Pecho, { directas: 2, secundarias: 0, ultima: '2026-05-06' })
  assert.equal(m.Tríceps.secundarias, 2)
  assert.equal(m.Tríceps.ultima, null)
})
test('números con coma o punto y semanas de lunes a domingo', () => {
  assert.equal(leerNumero('22,5'), 22.5)
  assert.equal(leerNumero('22.5'), 22.5)
  assert.equal(leerNumero(' '), null)
  assert.ok(Number.isNaN(leerNumero('2o')))
  assert.equal(lunes('2027-01-03'), '2026-12-28')
})
