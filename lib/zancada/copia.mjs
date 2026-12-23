// Copia de seguridad: JSON versionado, CSV para Excel e importación con vista previa.
import { CARGAS, normal } from './catalogo.mjs'
import { hora } from './fechas.mjs'
import { iguales } from './fusion.mjs'
import { desdeDiario } from './legado.mjs'
import { MEDIDAS, TIPOS, validar } from './modelo.mjs'

export const FORMATO = 2
export const NOMBRES = {
  ejercicio: 'Ejercicios', rutina: 'Rutinas', sesion: 'Sesiones de fuerza', cardio: 'Carreras y caminatas',
  pasos: 'Días con pasos', objetivos: 'Objetivos', cuerpo: 'Medidas corporales', ajustes: 'Ajustes',
}

export function totales(fichas) {
  const t = Object.fromEntries(TIPOS.map((k) => [k, 0]))
  Object.assign(t, { series: 0, kilometros: 0, segundos: 0, totalPasos: 0 })
  for (const [k, d] of fichas) {
    if (!d) continue
    const tipo = k.slice(0, k.indexOf('/'))
    t[tipo]++
    if (tipo === 'sesion') t.series += d.ejercicios.reduce((n, b) => n + b.series.filter((s) => s.hecha).length, 0)
    if (tipo === 'cardio') { t.kilometros += d.km; t.segundos += d.sec }
    if (tipo === 'pasos') t.totalPasos += d.n
  }
  t.kilometros = Math.round(t.kilometros * 1000) / 1000
  return t
}

export function exportar(fichas, ahora = new Date()) {
  const datos = Object.fromEntries(TIPOS.map((t) => [t, []]))
  for (const [k, d] of [...fichas].sort((a, b) => (a[0] < b[0] ? -1 : 1))) if (d) datos[k.slice(0, k.indexOf('/'))].push(d)
  return { app: 'zancada', formato: FORMATO, exportado: ahora.toISOString(), totales: totales(fichas), datos }
}

const firmaCardio = (c) => [c.date, c.type, Math.round(c.sec), Math.round(c.km * 100)].join('|')
const firmaSesion = (s) => s.fecha + '|' + s.ejercicios.map((b) => b.ejercicioId + ':' + b.series.filter((x) => x.hecha).map((x) => [x.kg, x.reps, x.seg].join('x')).join(',')).sort().join(';')
const firmaCuerpo = (c) => [c.fecha, ...MEDIDAS.map(([k]) => c[k])].join('|')

/** Analiza un archivo sin escribir nada. Lanza un error legible si no se reconoce. */
export function analizar(texto, actuales) {
  let j
  try { j = JSON.parse(texto) } catch { throw Error('El archivo no es un JSON válido.') }
  if (!j || typeof j !== 'object' || Array.isArray(j)) throw Error('El archivo no contiene un diario de Zancada.')
  let leidas = [], rechazados = [], antiguo = false
  if (j.app === 'zancada') {
    if (j.formato > FORMATO) throw Error(`La copia es de una versión más nueva (formato ${j.formato}). Actualiza Zancada antes de importarla.`)
    if (!j.datos || typeof j.datos !== 'object') throw Error('La copia está incompleta: faltan los datos.')
    for (const tipo of TIPOS)
      for (const d of Array.isArray(j.datos[tipo]) ? j.datos[tipo] : []) {
        const v = validar(tipo, d)
        if (v.ok) leidas.push({ tipo, id: v.dato.id, dato: v.dato })
        else rechazados.push({ que: `${NOMBRES[tipo]}: ${d?.nombre ?? d?.fecha ?? d?.date ?? d?.id ?? '?'}`, motivo: v.motivo })
      }
  } else if (Array.isArray(j.runs) && j.steps) {
    antiguo = true
    const r = desdeDiario(j)
    leidas = r.fichas
    rechazados = r.omitidos
  } else throw Error('El archivo no contiene un diario de Zancada.')

  const unicas = new Map()
  for (const f of leidas) {
    const k = f.tipo + '/' + f.id
    if (unicas.has(k)) rechazados.push({ que: k, motivo: 'Aparece dos veces en el archivo. Se usa la primera.' })
    else unicas.set(k, f)
  }
  // Un ejercicio propio con el mismo nombre y grupo es el mismo ejercicio: se reutiliza el existente.
  const existentes = new Map()
  for (const [k, d] of actuales) if (d && k.startsWith('ejercicio/') && d.propio) existentes.set(d.grupo + '|' + normal(d.nombre), d.id)
  const alias = new Map()
  for (const [k, f] of unicas) {
    if (f.tipo !== 'ejercicio' || !f.dato.propio || actuales.get(k)) continue
    const otro = existentes.get(f.dato.grupo + '|' + normal(f.dato.nombre))
    if (otro) { alias.set(f.id, otro); unicas.delete(k) }
  }
  const re = (x) => (alias.has(x.ejercicioId) ? { ...x, ejercicioId: alias.get(x.ejercicioId) } : x)
  const firmas = { cardio: new Set(), sesion: new Set(), cuerpo: new Set() }
  const firma = { cardio: firmaCardio, sesion: firmaSesion, cuerpo: firmaCuerpo }
  for (const [k, d] of actuales) { const t = k.slice(0, k.indexOf('/')); if (d && firmas[t]) firmas[t].add(firma[t](d)) }

  const r = { antiguo, nuevos: [], distintos: [], repetidos: [], iguales: 0, rechazados, unidos: alias.size, porTipo: {} }
  for (const [k, f] of unicas) {
    const dato = f.dato.ejercicios ? { ...f.dato, ejercicios: f.dato.ejercicios.map(re) } : f.dato
    const g = { ...f, dato }, hay = actuales.get(k)
    const cuenta = (r.porTipo[f.tipo] ??= { nuevos: 0, distintos: 0, repetidos: 0, iguales: 0 })
    if (hay) {
      if (iguales(hay, dato)) { r.iguales++; cuenta.iguales++ } else { r.distintos.push(g); cuenta.distintos++ }
    } else if (firmas[f.tipo]?.has(firma[f.tipo](dato))) { r.repetidos.push(g); cuenta.repetidos++ }
    else { r.nuevos.push(g); cuenta.nuevos++ }
  }
  return r
}

/** Fichas que se escribirían según lo elegido en la vista previa. */
export const fichasAImportar = (a, { reemplazar = false, repetidos = false } = {}) => [
  ...a.nuevos, ...(reemplazar ? a.distintos : []), ...(repetidos ? a.repetidos : []),
]

// ---------- CSV (punto y coma, coma decimal y BOM: así lo abre Excel en español) ----------
const celda = (v) => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'number') return String(Math.round(v * 1000) / 1000).replace('.', ',')
  let s = String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s // evita que Excel lo interprete como fórmula
  return /[";\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s
}
export const csv = (filas) => '\ufeff' + filas.map((f) => f.map(celda).join(';')).join('\r\n') + '\r\n'

export function csvFuerza(estado) {
  const filas = [['Fecha', 'Hora', 'Sesión', 'Grupo', 'Ejercicio', 'Tipo de carga', 'Serie', 'Tipo de serie', 'Carga (kg)', 'Banda', 'Repeticiones', 'Segundos', 'Reps en reserva', 'Esfuerzo', 'Dolor', 'Notas']]
  for (const s of [...estado.sesiones].reverse())
    for (const b of s.ejercicios) {
      const e = estado.ejercicios.get(b.ejercicioId)
      b.series.filter((x) => x.hecha).forEach((x, i) =>
        filas.push([s.fecha, s.inicio ? hora(s.inicio) : '', s.titulo, e?.grupo ?? '', e?.nombre ?? 'Ejercicio eliminado', CARGAS[b.carga].nombre, i + 1, x.tipo === 'calentamiento' ? 'Calentamiento' : 'Efectiva', x.kg, x.banda, x.reps, x.seg, x.rir, b.sensacion, x.dolor || b.sensacion === 'Dolor' ? 'Sí' : 'No', b.nota]))
    }
  return csv(filas)
}
export const csvCardio = (estado) =>
  csv([['Fecha', 'Tipo', 'Minutos', 'Kilómetros', 'Ritmo (min/km)', 'Sensaciones', 'Distancia estimada', 'Notas'],
    ...[...estado.cardio].reverse().map((c) => [c.date, c.type, c.sec / 60, c.km, c.sec / 60 / c.km, c.mood, c.estimated ? 'Sí' : 'No', c.note])])
export const csvPasos = (estado) => csv([['Fecha', 'Pasos del día'], ...[...estado.pasos].reverse().map((p) => [p.id, p.n])])
export const csvCuerpo = (estado) =>
  csv([['Fecha', ...MEDIDAS.map(([, n, u]) => `${n} (${u})`), 'Notas'], ...[...estado.cuerpo].reverse().map((c) => [c.fecha, ...MEDIDAS.map(([k]) => c[k]), c.nota])])
