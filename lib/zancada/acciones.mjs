// Operaciones sobre el diario. Son funciones puras: reciben el estado y devuelven las fichas que cambian.
// Cada resultado se guarda como un único cambio: o se aplica entero o no se aplica.
import { usaKg } from './catalogo.mjs'
import { hoy as diaDeHoy, diaSemana } from './fechas.mjs'
import { efectivas, historial } from './fuerza.mjs'

export const nuevoId = () => crypto.randomUUID()
const pon = (tipo, dato) => ({ tipo, id: dato.id, dato })
const quita = (tipo, id) => ({ tipo, id, dato: null })

// ---------- Ejercicios ----------
export function uso(estado, ejercicioId) {
  const sesiones = estado.sesiones.filter((s) => s.ejercicios.some((b) => b.ejercicioId === ejercicioId))
  const series = sesiones.flatMap((s) => s.ejercicios.filter((b) => b.ejercicioId === ejercicioId)).reduce((t, b) => t + b.series.filter((x) => x.hecha).length, 0)
  return { sesiones: sesiones.length, series, rutinas: estado.rutinas.filter((r) => r.ejercicios.some((x) => x.ejercicioId === ejercicioId)).length }
}
export const guardarEjercicio = (e) => [pon('ejercicio', { ...e, nombre: e.nombre.trim().replace(/\s+/g, ' ') })]
export const archivarEjercicio = (e, archivado = true) => [pon('ejercicio', { ...e, archivado })]

/** Borrado definitivo de un ejercicio propio. No toca ningún otro ejercicio. */
export function eliminarEjercicio(estado, id) {
  if (!estado.ejercicios.get(id)?.propio) throw Error('Los ejercicios del catálogo solo se pueden archivar')
  const cambios = [quita('ejercicio', id)]
  for (const s of estado.sesiones) {
    const quedan = s.ejercicios.filter((b) => b.ejercicioId !== id)
    if (quedan.length === s.ejercicios.length) continue
    cambios.push(quedan.length || s.estado === 'activa' ? pon('sesion', { ...s, ejercicios: quedan }) : quita('sesion', s.id))
  }
  for (const r of estado.rutinas) {
    const quedan = r.ejercicios.filter((x) => x.ejercicioId !== id)
    if (quedan.length !== r.ejercicios.length) cambios.push(pon('rutina', { ...r, ejercicios: quedan }))
  }
  return cambios
}

const PEOR = ['Dolor', 'Técnica inestable', 'Al límite', 'Sin indicar', 'Con margen']
/** Fusiona `origen` en `destino`. Devuelve también la vista previa para enseñarla antes de guardar. */
export function fusionarEjercicios(estado, origenId, destinoId) {
  const origen = estado.ejercicios.get(origenId)
  const cambios = [], coincidencias = []
  let sesiones = 0, series = 0, rutinas = 0
  const destinoEn = new Set(estado.sesiones.filter((s) => s.ejercicios.some((b) => b.ejercicioId === destinoId)).map((s) => s.fecha))
  for (const s of estado.sesiones) {
    if (!s.ejercicios.some((b) => b.ejercicioId === origenId)) continue
    sesiones++
    const lista = []
    let unidas = false
    for (const b of s.ejercicios.map((b) => (b.ejercicioId === origenId ? { ...b, ejercicioId: destinoId, _o: true } : b))) {
      if (b._o) series += b.series.length
      const { _o, ...limpio } = b
      const i = lista.findIndex((x) => x.b.ejercicioId === destinoId && b.ejercicioId === destinoId && x.b.carga === b.carga && (x.o || _o))
      if (i < 0) { lista.push({ b: limpio, o: !!_o }); continue }
      const a = lista[i].b
      const usados = new Set(a.series.map((x) => x.id))
      lista[i] = {
        o: true,
        b: {
          ...a,
          sensacion: PEOR.find((x) => x === a.sensacion || x === b.sensacion),
          nota: [a.nota, b.nota].filter(Boolean).join(' · ').slice(0, 600),
          saltado: a.saltado && b.saltado,
          series: [...a.series, ...b.series.map((x) => (usados.has(x.id) ? { ...x, id: nuevoId() } : x))],
        },
      }
      unidas = true
    }
    if (destinoEn.has(s.fecha)) coincidencias.push({ fecha: s.fecha, modo: unidas ? 'mismo registro' : s.ejercicios.some((b) => b.ejercicioId === destinoId) ? 'distinto equipo' : 'otra sesión' })
    cambios.push(pon('sesion', { ...s, ejercicios: lista.map((x) => x.b) }))
  }
  for (const r of estado.rutinas) {
    if (!r.ejercicios.some((x) => x.ejercicioId === origenId)) continue
    rutinas++
    const ya = r.ejercicios.some((x) => x.ejercicioId === destinoId)
    cambios.push(pon('rutina', {
      ...r, ejercicios: ya ? r.ejercicios.filter((x) => x.ejercicioId !== origenId) : r.ejercicios.map((x) => (x.ejercicioId === origenId ? { ...x, ejercicioId: destinoId } : x)),
    }))
  }
  cambios.push(origen.propio ? quita('ejercicio', origenId) : pon('ejercicio', { ...origen, archivado: true }))
  return { cambios, vista: { sesiones, series, rutinas, coincidencias } }
}

// ---------- Series y bloques ----------
export const serieNueva = (datos = {}) => ({ id: nuevoId(), tipo: 'efectiva', kg: null, reps: null, seg: null, banda: null, rir: null, dolor: false, hecha: false, ...datos })
export const mover = (xs, i, d) => {
  const j = i + d
  if (j < 0 || j >= xs.length) return xs
  const r = [...xs]
  ;[r[i], r[j]] = [r[j], r[i]]
  return r
}

/** Última vez que se hizo el ejercicio con un tipo de carga compatible, antes de la sesión dada. */
export function anterior(estado, ejercicioId, carga, hastaSesion) {
  return historial(estado.sesiones, ejercicioId, { hastaSesion }).find((f) => f.carga === carga) ?? null
}

/** Bloque nuevo con los valores anteriores precargados. Las series quedan siempre pendientes. */
export function bloqueNuevo(estado, ejercicio, plan = {}, hastaSesion) {
  const previo = anterior(estado, ejercicio.id, ejercicio.carga, hastaSesion)
  const n = plan.series ?? previo?.series.length ?? 3
  return {
    id: nuevoId(), ejercicioId: ejercicio.id, carga: ejercicio.carga,
    min: plan.min ?? previo?.bloque.min ?? ejercicio.min, max: plan.max ?? previo?.bloque.max ?? ejercicio.max,
    descanso: plan.descanso ?? ejercicio.descanso, saltado: false, sensacion: 'Sin indicar', nota: '',
    series: Array.from({ length: n }, (_, i) => {
      const p = previo && (previo.series[i] ?? previo.series.at(-1))
      return serieNueva(p ? { kg: p.kg, reps: p.reps, seg: p.seg, banda: p.banda } : {})
    }),
  }
}

// ---------- Sesiones ----------
export const sesionActiva = (estado) => estado.sesiones.find((s) => s.estado === 'activa') ?? null

export function crearSesion(estado, { rutina = null, ejercicioIds = [], fecha = diaDeHoy(), activa = true, ahora = Date.now() } = {}) {
  const s = {
    id: nuevoId(), fecha, inicio: activa ? ahora : null, fin: null, estado: activa ? 'activa' : 'hecha',
    titulo: rutina?.nombre ?? '', rutinaId: rutina?.id ?? null, nota: '', ejercicios: [],
  }
  const planes = rutina ? rutina.ejercicios : ejercicioIds.map((id) => ({ ejercicioId: id }))
  for (const p of planes) {
    const e = estado.ejercicios.get(p.ejercicioId)
    if (e && !e.archivado) s.ejercicios.push(bloqueNuevo(estado, e, p, s))
  }
  return s
}

/** Cambia un ejercicio por otro. Si ya había series hechas, se conservan en su ejercicio original. */
export function sustituir(estado, sesion, bloqueId, ejercicio) {
  const i = sesion.ejercicios.findIndex((b) => b.id === bloqueId)
  const b = sesion.ejercicios[i]
  const hechas = b.series.filter((s) => s.hecha)
  const pendientes = Math.max(1, b.series.length - hechas.length)
  const nuevo = bloqueNuevo(estado, ejercicio, { series: pendientes, descanso: b.descanso }, sesion)
  const lista = [...sesion.ejercicios]
  lista.splice(i, 1, ...(hechas.length ? [{ ...b, series: hechas }, nuevo] : [nuevo]))
  return { ...sesion, ejercicios: lista }
}

export const tieneSeries = (sesion) => sesion.ejercicios.some((b) => b.series.some((s) => s.hecha))

/** Falta algo para poder marcar la serie. Devuelve el motivo o null. */
export function faltaEnSerie(s, carga) {
  if (usaKg(carga) && s.kg === null) return 'Falta el peso. Usa 0 si no añadiste carga.'
  if (carga === 'tiempo' ? !s.seg : !s.reps) return carga === 'tiempo' ? 'Faltan los segundos.' : 'Faltan las repeticiones.'
  return null
}

export function rutinaDesdeSesion(estado, sesion, nombre) {
  return {
    id: nuevoId(), nombre, dias: [], orden: estado.rutinas.length ? Math.max(...estado.rutinas.map((r) => r.orden)) + 1 : 0, nota: '',
    ejercicios: sesion.ejercicios.filter((b) => estado.ejercicios.has(b.ejercicioId)).map((b) => ({
      id: nuevoId(), ejercicioId: b.ejercicioId, min: b.min, max: b.max, descanso: b.descanso,
      series: Math.min(20, Math.max(1, efectivas(b).length || b.series.filter((s) => s.tipo === 'efectiva').length)),
    })),
  }
}

/** Rutina que toca: la del día de la semana y, si ninguna tiene días, la siguiente a la última hecha. */
export function rutinaPrevista(estado, dia = diaDeHoy()) {
  const { rutinas } = estado
  const hechas = new Set(estado.sesiones.filter((s) => s.fecha === dia && s.estado === 'hecha').map((s) => s.rutinaId))
  const delDia = rutinas.filter((r) => r.dias.includes(diaSemana(dia)))
  if (delDia.length) return delDia.find((r) => !hechas.has(r.id)) ?? null
  if (!rutinas.length || rutinas.some((r) => r.dias.length)) return null
  const ult = estado.sesiones.find((s) => s.rutinaId && rutinas.some((r) => r.id === s.rutinaId))
  if (ult?.fecha === dia) return null
  return ult ? rutinas[(rutinas.findIndex((r) => r.id === ult.rutinaId) + 1) % rutinas.length] : rutinas[0]
}
