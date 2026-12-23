// Conversión entre el diario antiguo (un único JSON) y las fichas independientes.
// Es determinista: convertir dos veces el mismo diario produce los mismos identificadores.
import { CATALOGO, conPeso, delCatalogo, GRUPOS, normal } from './catalogo.mjs'
import { OBJETIVOS, SENSACIONES, validar } from './modelo.mjs'

function huella(s) {
  let h = 0xcbf29ce484222325n
  for (const b of new TextEncoder().encode(s)) h = BigInt.asUintN(64, (h ^ BigInt(b)) * 0x100000001b3n)
  return h.toString(36)
}
const cargaPorNombre = (nombre, series) => {
  const n = normal(nombre)
  if (/mancuerna/.test(n)) return 'mancuerna'
  if (/banda|goma/.test(n)) return 'banda'
  if (/barra/.test(n)) return 'barra'
  return series.some((s) => s.kg > 0) ? 'maquina' : 'corporal'
}

/** Identificador estable para un nombre antiguo: el del catálogo o uno propio derivado. */
export function idDeNombre(grupo, nombre) {
  const c = CATALOGO.find((e) => e.grupo === grupo && normal(e.nombre) === normal(nombre))
  return c ? c.id : 'leg-ej-' + huella(grupo + '|' + normal(nombre))
}

/**
 * @param {any} diario  { goals, steps, runs, gym? }
 * @param {Set<string>} [yaVistos] identificadores convertidos antes, que no se repiten
 * @returns {{fichas:{tipo:string,id:string,dato:any}[], omitidos:{que:string,motivo:string}[], vistos:string[]}}
 */
export function desdeDiario(diario, yaVistos = new Set(), sufijo = '') {
  const fichas = [], omitidos = [], vistos = []
  const meter = (tipo, dato, que) => {
    const v = validar(tipo, dato)
    if (!v.ok) { omitidos.push({ que, motivo: v.motivo }); return false }
    fichas.push({ tipo, id: v.dato.id, dato: v.dato })
    return true
  }
  const nuevo = (k) => {
    if (yaVistos.has(k)) return false
    vistos.push(k)
    return true
  }
  const g = diario.goals
  if (Array.isArray(g) && nuevo('objetivos')) {
    const [sesiones, minutos, pasos, km] = g.map(Number)
    meter('objetivos', { ...OBJETIVOS, sesiones, minutos, pasos, km: km || 8 }, 'Objetivos semanales')
  }
  for (const [d, n] of Object.entries(diario.steps || {}))
    if (nuevo('pasos/' + d)) meter('pasos', { id: d, n: Number(n) }, 'Pasos del ' + d)
  ;(diario.runs || []).forEach((r, i) => {
    const id = String(r?.id ?? 'leg-carrera-' + huella(i + JSON.stringify(r)))
    if (nuevo('cardio/' + id))
      meter('cardio', { ...r, id, mood: r?.mood || 'Sin indicar', note: r?.note || '', estimated: !!r?.estimated }, 'Carrera o caminata del ' + r?.date)
  })

  const filas = (diario.gym || []).map((r, i) => ({ ...r, id: String(r?.id ?? 'leg-gym-' + huella(i + JSON.stringify(r))) }))
  const porEjercicio = new Map()
  for (const r of filas) {
    if (typeof r.name !== 'string' || !GRUPOS.includes(r.group) || !Array.isArray(r.sets)) {
      if (nuevo('gym/' + r.id)) omitidos.push({ que: 'Registro de gimnasio ' + r.id, motivo: 'Falta el nombre, el grupo o las series' })
      continue
    }
    const eid = idDeNombre(r.group, r.name)
    if (!porEjercicio.has(eid)) porEjercicio.set(eid, [])
    porEjercicio.get(eid).push(r)
  }
  const dias = new Map()
  for (const [eid, rs] of porEjercicio) {
    const cat = delCatalogo(eid)
    const ultima = [...rs].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]
    const propia = cargaPorNombre(ultima.name, rs.flatMap((r) => r.sets))
    if (!cat && nuevo('ejercicio/' + eid))
      meter('ejercicio', {
        id: eid, nombre: ultima.name.trim().replace(/\s+/g, ' '), grupo: ultima.group, carga: propia, propio: true,
        min: +ultima.low || 8, max: +ultima.high || 12, descanso: 90,
      }, 'Ejercicio ' + ultima.name)
    for (const r of rs) {
      if (!nuevo('gym/' + r.id)) continue
      const hayPeso = r.sets.some((s) => +s.kg > 0)
      let carga = cat ? cat.carga : propia
      if (hayPeso && carga === 'corporal') carga = 'lastre'
      else if (hayPeso && !conPeso(carga)) carga = 'maquina'
      const bloque = {
        id: r.id, ejercicioId: eid, carga, min: +r.low || 8, max: +r.high || 12, descanso: cat?.descanso ?? 90,
        sensacion: SENSACIONES.includes(r.feel) ? r.feel : 'Sin indicar', nota: r.note || '',
        series: r.sets.map((s, i) => ({ id: `${r.id}-s${i + 1}`, tipo: 'efectiva', kg: Number(s.kg), reps: Number(s.reps), hecha: true })),
      }
      // Se comprueba cada registro por separado: uno dañado no debe arrastrar a los del mismo día.
      const prueba = validar('sesion', { id: 'x', fecha: r.date, estado: 'hecha', ejercicios: [bloque] })
      if (!prueba.ok) { omitidos.push({ que: `${r.name} del ${r.date}`, motivo: prueba.motivo }); continue }
      if (!dias.has(r.date)) dias.set(r.date, [])
      dias.get(r.date).push(bloque)
    }
  }
  const orden = new Map(filas.map((r, i) => [r.id, i])) // el diario antiguo guarda lo más reciente primero
  for (const [d, bloques] of dias)
    meter('sesion', {
      id: 'leg-dia-' + d + sufijo, fecha: d, estado: 'hecha', titulo: '',
      ejercicios: bloques.sort((a, b) => orden.get(b.id) - orden.get(a.id)),
    }, 'Gimnasio del ' + d)
  return { fichas, omitidos, vistos }
}

/** Camino de vuelta para usar la versión 2. Devuelve el diario y lo que ese formato no admite. */
export function aDiario({ ejercicios, sesiones, cardio, pasos, objetivos }) {
  const o = { ...OBJETIVOS, ...objetivos }
  const avisos = new Set()
  const gym = []
  for (const s of [...sesiones].sort((a, b) => b.fecha.localeCompare(a.fecha)))
    for (const b of [...s.ejercicios].reverse()) {
      const e = ejercicios.get(b.ejercicioId)
      const hechas = b.series.filter((x) => x.hecha && x.tipo === 'efectiva' && x.reps)
      if (hechas.length < b.series.filter((x) => x.hecha).length) avisos.add('calentamientos y series por tiempo')
      if (!hechas.length || !e) continue
      if (['asistencia', 'banda'].includes(b.carga)) avisos.add('kilos de asistencia y color de las bandas')
      gym.push({
        id: b.id, date: s.fecha, group: e.grupo, name: e.nombre, low: b.min, high: b.max,
        feel: hechas.some((x) => x.dolor) ? 'Dolor' : b.sensacion, note: b.nota,
        sets: hechas.map((x) => ({ kg: conPeso(b.carga) ? x.kg ?? 0 : 0, reps: x.reps })),
      })
    }
  return {
    diario: {
      goals: [o.sesiones, o.minutos, o.pasos, o.km],
      steps: Object.fromEntries(pasos.map((p) => [p.id, p.n])),
      runs: [...cardio].sort((a, b) => b.date.localeCompare(a.date)),
      gym,
    },
    avisos: [...avisos],
  }
}
