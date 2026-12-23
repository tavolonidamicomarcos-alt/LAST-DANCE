// Cálculos de fuerza. Solo cuentan las series efectivas marcadas como hechas.
import { CARGAS, conPeso, usaKg } from './catalogo.mjs'
import { diasEntre, num, reloj, sumarMeses } from './fechas.mjs'

export const familia = (carga) => CARGAS[carga]?.familia ?? carga
export const efectivas = (bloque) => bloque.series.filter((s) => s.hecha && s.tipo !== 'calentamiento')
const maximo = (xs) => xs.reduce((m, x) => Math.max(m, x), -Infinity)
const minimo = (xs) => xs.reduce((m, x) => Math.min(m, x), Infinity)

/** Sesiones de la más reciente a la más antigua. */
export const ordenar = (sesiones) =>
  [...sesiones].sort((a, b) => b.fecha.localeCompare(a.fecha) || (b.inicio ?? 0) - (a.inicio ?? 0) || b.id.localeCompare(a.id))

/** Registros de un ejercicio, del más reciente al más antiguo. */
export function historial(sesiones, ejercicioId, { hastaSesion } = {}) {
  let lista = ordenar(sesiones)
  if (hastaSesion) {
    const corte = ordenar([...lista.filter((s) => s.id !== hastaSesion.id), hastaSesion]).findIndex((s) => s.id === hastaSesion.id)
    lista = lista.filter((s) => s.id !== hastaSesion.id).slice(corte)
  }
  const filas = []
  for (const sesion of lista) {
    if (sesion.estado !== 'hecha') continue
    for (const bloque of sesion.ejercicios) {
      if (bloque.ejercicioId !== ejercicioId) continue
      const series = efectivas(bloque)
      if (series.length) filas.push({ sesion, bloque, fecha: sesion.fecha, carga: bloque.carga, series })
    }
  }
  return filas
}

export const volumenDe = (carga, series) => (conPeso(carga) ? series.reduce((t, s) => t + (s.kg ?? 0) * (s.reps ?? 0), 0) : 0)

export function textoSerie(s, carga) {
  if (carga === 'tiempo') return s.seg ? (s.kg ? num(s.kg) + ' kg · ' : '') + reloj(s.seg) : '—'
  if (!s.reps) return '—'
  if (carga === 'banda') return `${s.banda ? s.banda + ' × ' : ''}${s.reps}`
  if (carga === 'asistencia') return `−${num(s.kg ?? 0)} kg × ${s.reps}`
  if (s.kg) return `${carga === 'lastre' ? '+' : ''}${num(s.kg)} kg × ${s.reps}`
  return `${s.reps} reps`
}

// ---------- Comparación mensual ----------
export const variacion = (antes, ahora) => (antes > 0 ? Math.round((ahora / antes - 1) * 1000) / 10 : null)
export const textoPct = (p) => (p > 0 ? '+' : p < 0 ? '−' : '') + num(Math.abs(p), 1) + ' %'
const ok = (antes, ahora, pct, mejora) => ({ estado: 'ok', antes, ahora, pct, variacion: textoPct(pct), mejora })
const signo = (n) => Math.sign(n)

/** Compara un mes con el anterior usando solo series equivalentes (equipo, unidad y repeticiones). */
export function compararMes(filas, mes) {
  const previo = sumarMeses(mes, -1)
  const de = (m) => filas.filter((f) => f.fecha.startsWith(m))
  const a = de(mes), b = de(previo)
  const base = { sesiones: new Set(a.map((f) => f.sesion.id)).size, sesionesAntes: new Set(b.map((f) => f.sesion.id)).size }
  if (!a.length) return { ...base, estado: 'sin-mes', texto: 'Sin series este mes', antes: b.length ? mejorTexto(b) : null }
  if (!b.length) return { ...base, estado: 'sin-anterior', texto: 'Falta el mes anterior', ahora: mejorTexto(a) }
  const familias = [...new Set(a.map((f) => familia(f.carga)))].filter((x) => b.some((f) => familia(f.carga) === x))
  if (!familias.length)
    return { ...base, estado: 'cambio-equipo', texto: 'Cambio de equipo: no hay series equivalentes', antes: mejorTexto(b), ahora: mejorTexto(a) }
  let resto
  for (const fam of familias) {
    const s = (fs) => fs.filter((f) => familia(f.carga) === fam).flatMap((f) => f.series)
    const r = compararSeries(fam, s(a), s(b))
    if (r.estado === 'ok' || r.estado === 'desde-cero') return { ...base, ...r }
    resto ??= r
  }
  return { ...base, ...resto, antes: mejorTexto(b), ahora: mejorTexto(a) }
}
const mejorTexto = (filas) => {
  const f = filas[0]
  const signoCarga = f.carga === 'asistencia' ? -1 : 1
  const s = [...f.series].sort((x, y) => signoCarga * ((y.kg ?? 0) - (x.kg ?? 0)) || (y.reps ?? y.seg ?? 0) - (x.reps ?? x.seg ?? 0))[0]
  return textoSerie(s, f.carga)
}

function compararSeries(fam, a, b) {
  const falta = (texto) => ({ estado: 'sin-equivalentes', texto })
  if (fam === 'tiempo') {
    const pesos = [...new Set(b.map((s) => s.kg ?? 0))].filter((k) => a.some((s) => (s.kg ?? 0) === k)).sort((x, y) => y - x)
    if (!pesos.length) return falta('Faltan series con el mismo peso añadido')
    const t = (xs) => maximo(xs.filter((s) => (s.kg ?? 0) === pesos[0]).map((s) => s.seg ?? 0))
    const x = t(b), y = t(a)
    return ok(reloj(x), reloj(y), variacion(x, y), signo(y - x))
  }
  if (fam === 'banda') {
    const banda = [...new Set(b.map((s) => s.banda))].find((k) => a.some((s) => s.banda === k))
    if (banda === undefined) return falta('Faltan series con la misma banda')
    const t = (xs) => maximo(xs.filter((s) => s.banda === banda).map((s) => s.reps ?? 0))
    const x = t(b), y = t(a), n = banda ? banda + ' × ' : ''
    return ok(n + x, n + y + (n ? '' : ' reps'), variacion(x, y), signo(y - x))
  }
  const comunes = [...new Set(b.map((s) => s.reps))].filter((r) => r && a.some((s) => s.reps === r))
  if (fam === 'asistencia') {
    const pares = comunes.map((reps) => ({ reps, x: minimo(b.filter((s) => s.reps === reps).map((s) => s.kg ?? 0)), y: minimo(a.filter((s) => s.reps === reps).map((s) => s.kg ?? 0)) }))
    const p = pares.sort((m, n) => m.x - n.x || n.reps - m.reps)[0]
    if (!p) return falta('Faltan series con las mismas repeticiones')
    // Menos ayuda es mejor: se informa en kilos, porque un porcentaje aquí se leería al revés.
    const d = p.y - p.x
    return {
      estado: 'ok', antes: `−${num(p.x)} kg × ${p.reps}`, ahora: `−${num(p.y)} kg × ${p.reps}`, pct: null, mejora: -signo(d),
      variacion: d ? `${num(Math.abs(d))} kg ${d < 0 ? 'menos' : 'más'} de ayuda` : 'Misma ayuda',
    }
  }
  const mejor = (xs, reps) => maximo(xs.filter((s) => s.reps === reps).map((s) => s.kg ?? 0))
  const pares = comunes.map((reps) => ({ reps, x: mejor(b, reps), y: mejor(a, reps) }))
  const conBase = pares.filter((p) => p.x > 0 && p.y > 0).sort((m, n) => n.x - m.x || n.reps - m.reps)[0]
  const mas = fam === 'corporal' ? '+' : ''
  if (conBase) return ok(`${mas}${num(conBase.x)} kg × ${conBase.reps}`, `${mas}${num(conBase.y)} kg × ${conBase.reps}`, variacion(conBase.x, conBase.y), signo(conBase.y - conBase.x))
  const sinCarga = (xs) => xs.filter((s) => !s.kg).map((s) => s.reps ?? 0)
  if (sinCarga(a).length && sinCarga(b).length) {
    const x = maximo(sinCarga(b)), y = maximo(sinCarga(a))
    return ok(x + ' reps', y + ' reps', variacion(x, y), signo(y - x))
  }
  const cero = pares.find((p) => p.x === 0 && p.y > 0)
  if (cero)
    return { estado: 'desde-cero', antes: `0 kg × ${cero.reps}`, ahora: `${mas}${num(cero.y)} kg × ${cero.reps}`, pct: null, mejora: 1, variacion: `+${num(cero.y)} kg`, texto: 'Sin porcentaje: la referencia es 0 kg' }
  const reps = [...new Set(b.map((s) => s.reps))].sort((x, y) => x - y).join(', ')
  return falta(`Faltan series equivalentes: repite alguna de ${reps} reps`)
}

// ---------- Progresión ----------
/** Siguiente peso que existe de verdad con el material del usuario. */
export function siguientePeso(kg, ejercicio, carga = ejercicio.carga) {
  const sentido = carga === 'asistencia' ? -1 : 1
  if (ejercicio.pesos?.length) {
    const otros = ejercicio.pesos.filter((p) => (p - kg) * sentido > 1e-9)
    return otros.length ? (sentido > 0 ? Math.min(...otros) : Math.max(...otros)) : null
  }
  const paso = ejercicio.paso ?? CARGAS[carga].paso
  if (!paso) return null
  const n = Math.round((kg + sentido * paso) * 100) / 100
  return n >= 0 ? n : kg > 0 ? 0 : null
}

const PAUSA_LARGA = 21
export const hayDolor = (f) => f.bloque.sensacion === 'Dolor' || f.bloque.series.some((s) => s.dolor)
const conMargen = (f) => {
  const rir = f.series.map((s) => s.rir).filter((r) => r !== null && r !== undefined)
  if (rir.some((r) => r < 2)) return false
  return f.bloque.sensacion === 'Con margen' || (rir.length === f.series.length && f.bloque.sensacion === 'Sin indicar')
}

/**
 * Orientación para la próxima sesión. `subir` solo es true con dos sesiones comparables,
 * completas, con margen, sin dolor, y si el salto que permite el material no supera el 5 %.
 */
export function recomendar(filas, ejercicio, hoy) {
  const [r, p] = filas
  const di = (titulo, motivo, falta = [], extra = {}) => ({ titulo, motivo, falta, subir: false, ...extra })
  if (!r) return di('Empieza con una carga cómoda', 'Registra las series efectivas y marca aparte el calentamiento.')
  if (hayDolor(r)) return di('Pausa el ejercicio', 'Registraste dolor la última vez. Evita repetirlo mientras duela. Si persiste, consulta a un profesional.')
  const pausa = diasEntre(r.fecha, hoy)
  if (pausa > PAUSA_LARGA)
    return di('Reevalúa la carga', `Han pasado ${pausa} días. Empieza por debajo de tu última carga y ajusta según cómo salga la primera serie.`)
  const { min, max } = r.bloque
  const unidad = (s) => (r.carga === 'tiempo' ? s.seg : s.reps) ?? 0
  const u = r.carga === 'tiempo' ? 'segundos' : 'repeticiones'
  if (r.bloque.sensacion === 'Técnica inestable' || r.series.some((s) => unidad(s) < min)) {
    const cortas = r.series.filter((s) => unidad(s) < min).length
    return di('No subas la carga', 'Reduce la dificultad si lo necesitas para completar las series con control.', [
      cortas ? `${cortas === 1 ? 'Una serie se quedó' : cortas + ' series se quedaron'} por debajo de ${min} ${u}.` : 'La técnica fue inestable.',
    ])
  }
  const kg = r.series[0].kg ?? 0
  if (usaKg(r.carga) && r.series.some((s) => (s.kg ?? 0) !== kg))
    return di('Mantén las cargas', 'Usaste pesos distintos.', ['Haz todas las series efectivas con el mismo peso para poder valorar una subida.'])

  // Lista de lo que falta, para que la recomendación se pueda comprobar.
  const falta = []
  const incompletas = r.series.filter((s) => unidad(s) < max).length
  if (r.series.length < 2) falta.push('Haz al menos dos series efectivas.')
  if (incompletas) falta.push(`${incompletas === 1 ? 'Falta una serie' : `Faltan ${incompletas} series`} por llegar a ${max} ${u}.`)
  if (!conMargen(r)) falta.push('Termina con margen para dos repeticiones más y buena técnica, y anótalo.')
  const comparable =
    p && !hayDolor(p) && p.fecha !== r.fecha && p.carga === r.carga && p.bloque.min === min && p.bloque.max === max &&
    p.series.length === r.series.length && p.series.every((s) => (s.kg ?? 0) === kg && s.banda === r.series[0].banda && unidad(s) >= max) &&
    conMargen(p) && diasEntre(p.fecha, r.fecha) <= PAUSA_LARGA
  if (!comparable) falta.push('Repite ese resultado en dos sesiones seguidas con el mismo peso, rango y número de series.')
  const listo = !falta.length

  if (!usaKg(r.carga) || (r.carga === 'lastre' && !kg)) {
    if (listo) return di('Progresa con control', r.carga === 'banda' ? 'Valora una banda algo más fuerte o una serie más.' : r.carga === 'tiempo' ? 'Valora una variante un poco más difícil.' : 'Valora una variante un poco más difícil o un lastre pequeño.')
    return di(r.carga === 'tiempo' ? 'Intenta aguantar un poco más' : 'Intenta sumar una repetición', 'Sin perder técnica.', falta)
  }
  const sig = siguientePeso(kg, ejercicio, r.carga)
  if (r.carga === 'asistencia') {
    if (!listo) return di(`Mantén ${num(kg)} kg de ayuda`, 'Reducir la ayuda es progresar.', falta)
    return sig === null
      ? di('Prueba sin ayuda', 'Has completado dos sesiones con margen y sin ayuda que reducir.')
      : di(`Prueba con ${num(sig)} kg de ayuda`, `Dos sesiones completas con margen. Vuelve a ${min} repeticiones.`, [], { subir: true, kg: sig })
  }
  if (!listo) return di(`Mantén ${num(kg)} kg`, 'Todavía no se cumplen todas las condiciones para subir.', falta)
  if (sig === null) return di(`Mantén ${num(kg)} kg`, 'No tienes un peso mayor en tu material. Progresa sumando repeticiones o una serie.')
  if (!kg || sig > kg * 1.05 + 1e-9)
    return di(`Mantén ${num(kg)} kg`, `Has cumplido las condiciones, pero tu siguiente peso es ${num(sig)} kg${kg ? ` (${textoPct(variacion(kg, sig))})` : ''}, un salto superior al 5 %. Suma repeticiones o una serie antes de probarlo.`, [], { siguiente: sig })
  return di(`Prueba con ${num(sig)} kg`, `Dos sesiones completas con margen. Vuelve a ${min} repeticiones y comprueba la técnica.`, [], { subir: true, kg: sig })
}

/** Varias sesiones comparables seguidas sin mejora de carga ni de repeticiones. */
export function estancamiento(filas, n = 4) {
  const ult = filas.slice(0, n)
  if (ult.length < n || ult.some((f) => f.carga !== ult[0].carga || (f.carga === 'banda' && f.series[0].banda !== ult[0].series[0].banda))) return null
  const s = ult.map((f) => {
    const sent = f.carga === 'asistencia' ? -1 : 1
    const kg = usaKg(f.carga) ? maximo(f.series.map((x) => sent * (x.kg ?? 0))) : 0
    const u = f.series.filter((x) => !usaKg(f.carga) || sent * (x.kg ?? 0) === kg).map((x) => x.reps ?? x.seg ?? 0)
    return [kg, maximo(u), u.reduce((a, b) => a + b, 0)]
  })
  const mejora = (x, y) => x[0] > y[0] || (x[0] === y[0] && (x[1] > y[1] || (x[1] === y[1] && x[2] > y[2])))
  return s.slice(0, -1).some((x) => mejora(x, s.at(-1))) ? null : { sesiones: n, desde: ult.at(-1).fecha }
}

// ---------- Récords ----------
export function records(filas, fam) {
  const r = { carga: null, reps: null, volumen: null }
  for (const f of [...filas].reverse()) {
    if (familia(f.carga) !== fam) continue
    const sent = fam === 'asistencia' ? -1 : 1
    const ref = { fecha: f.fecha, sesionId: f.sesion.id }
    for (const s of f.series) {
      const u = s.reps ?? s.seg ?? 0
      if (fam === 'asistencia' ? s.kg !== null : conPeso(f.carga) && s.kg > 0) {
        const c = r.carga
        if (!c || sent * s.kg > sent * c.kg || (s.kg === c.kg && u > c.u)) r.carga = { ...ref, kg: s.kg, u, texto: textoSerie(s, f.carga) }
      }
      if (!r.reps || u > r.reps.u) r.reps = { ...ref, u, texto: textoSerie(s, f.carga) }
    }
    const v = volumenDe(f.carga, f.series)
    if (v > (r.volumen?.v ?? 0)) r.volumen = { ...ref, v, texto: num(v, 0) + ' kg' }
  }
  return r
}

/** Récords batidos en una sesión respecto a todo lo anterior. La primera vez es una referencia, no un récord. */
export function recordsDeSesion(sesion, sesiones) {
  const salen = []
  for (const id of new Set(sesion.ejercicios.map((b) => b.ejercicioId))) {
    const previas = historial(sesiones, id, { hastaSesion: sesion })
    const hoy = historial([{ ...sesion, estado: 'hecha' }], id)
    for (const fam of new Set(hoy.map((f) => familia(f.carga)))) {
      const a = records(previas, fam), b = records(hoy, fam)
      if (!a.reps) continue
      const sent = fam === 'asistencia' ? -1 : 1
      if (b.carga && a.carga && sent * b.carga.kg > sent * a.carga.kg) salen.push({ ejercicioId: id, tipo: 'Carga', texto: b.carga.texto, antes: a.carga.texto })
      if (b.reps.u > a.reps.u) salen.push({ ejercicioId: id, tipo: fam === 'tiempo' ? 'Tiempo' : 'Repeticiones', texto: b.reps.texto, antes: a.reps.texto })
      if (b.volumen && a.volumen && b.volumen.v > a.volumen.v) salen.push({ ejercicioId: id, tipo: 'Volumen', texto: b.volumen.texto, antes: a.volumen.texto })
    }
  }
  return salen
}

/** Repetición máxima estimada (Epley): kg × (1 + reps / 30). Solo con 2 a 10 repeticiones y carga externa. */
export function estimar1RM(filas) {
  let m = null
  const fam = filas[0]?.carga
  if (!['barra', 'mancuerna', 'maquina'].includes(fam)) return null
  for (const f of filas)
    if (f.carga === fam)
      for (const s of f.series)
        if (s.kg > 0 && s.reps >= 2 && s.reps <= 10) {
          const kg = s.kg * (1 + s.reps / 30)
          if (!m || kg > m.kg) m = { kg, serie: textoSerie(s, f.carga), fecha: f.fecha }
        }
  return m
}

// ---------- Series para gráficas ----------
export function metricas(carga) {
  const fam = familia(carga)
  const pri = { asistencia: ['Ayuda mínima', 'kg'], tiempo: ['Tiempo máximo', 's'], banda: ['Máximo de reps', 'reps'] }[fam] ?? ['Carga máxima', 'kg']
  return [
    { id: 'carga', nombre: pri[0], unidad: pri[1] },
    ...(usaKg(carga) || fam === 'corporal' ? [{ id: 'reps', nombre: 'Reps a carga fija', unidad: 'reps' }] : []),
    { id: 'series', nombre: 'Series efectivas', unidad: 'series' },
    ...(conPeso(carga) || fam === 'corporal' ? [{ id: 'volumen', nombre: 'Volumen', unidad: 'kg' }] : []),
  ]
}
export const cargasUsadas = (filas) => {
  const n = new Map()
  for (const f of filas) for (const s of f.series) if (s.reps) n.set(s.kg ?? 0, (n.get(s.kg ?? 0) ?? 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1] || b[0] - a[0]).map(([kg]) => kg)
}
/** Puntos del más antiguo al más reciente. Solo mezcla registros de la misma familia de carga. */
export function puntos(filas, metrica, { fam, kgFijo, desde } = {}) {
  return filas
    .filter((f) => familia(f.carga) === fam && (!desde || f.fecha >= desde))
    .map((f) => {
      const s = f.series
      const v =
        metrica === 'series' ? s.length
        : metrica === 'volumen' ? volumenDe(f.carga, s)
        : metrica === 'reps' ? maximo(s.filter((x) => (x.kg ?? 0) === kgFijo).map((x) => x.reps ?? 0))
        : fam === 'tiempo' ? maximo(s.map((x) => x.seg ?? 0))
        : fam === 'banda' ? maximo(s.map((x) => x.reps ?? 0))
        : fam === 'asistencia' ? minimo(s.map((x) => x.kg ?? 0))
        : maximo(s.map((x) => x.kg ?? 0))
      return { fecha: f.fecha, sesionId: f.sesion.id, bloqueId: f.bloque.id, valor: v, detalle: s.map((x) => textoSerie(x, f.carga)).join(' · ') }
    })
    .filter((p) => Number.isFinite(p.valor))
    .reverse()
}

// ---------- Sesión y músculos ----------
export function resumen(sesion, ahora = Date.now()) {
  const bloques = sesion.ejercicios
  const hechas = bloques.map((b) => efectivas(b))
  const pendientes = bloques.filter((b) => !b.saltado).flatMap((b) => b.series).filter((s) => !s.hecha).length
  const todas = bloques.filter((b) => !b.saltado || b.series.some((s) => s.hecha)).flatMap((b) => (b.saltado ? b.series.filter((s) => s.hecha) : b.series))
  return {
    ejercicios: hechas.filter((s) => s.length).length,
    series: hechas.reduce((t, s) => t + s.length, 0),
    marcadas: todas.filter((s) => s.hecha).length,
    total: todas.length,
    pendientes,
    volumen: bloques.reduce((t, b, i) => t + volumenDe(b.carga, hechas[i]), 0),
    segundos: sesion.inicio ? ((sesion.fin ?? (sesion.estado === 'activa' ? ahora : sesion.inicio)) - sesion.inicio) / 1000 : null,
  }
}

export function musculos(sesiones, ejercicios, desde, hasta) {
  const r = {}
  for (const s of ordenar(sesiones))
    for (const b of s.ejercicios) {
      const e = ejercicios.get(b.ejercicioId), n = efectivas(b).length
      if (!e || !n) continue
      const suma = (g, k) => {
        const x = (r[g] ??= { directas: 0, secundarias: 0, ultima: null })
        if (s.fecha >= desde && s.fecha <= hasta) x[k] += n
        if (k === 'directas' && (!x.ultima || s.fecha > x.ultima)) x.ultima = s.fecha
      }
      suma(e.grupo, 'directas')
      for (const g of e.secundarios) if (g !== e.grupo) suma(g, 'secundarias')
    }
  return r
}
