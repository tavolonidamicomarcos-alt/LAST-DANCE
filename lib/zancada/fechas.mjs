// Fechas como texto local "aaaa-mm-dd". Se usa el mediodía para esquivar los cambios de hora.
export const clave = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const hoy = () => clave(new Date())
export const fecha = (s) => new Date(s + 'T12:00:00')
export const sumarDias = (s, n) => {
  const d = fecha(s)
  d.setDate(d.getDate() + n)
  return clave(d)
}
/** Lunes = 1 … domingo = 7 */
export const diaSemana = (s) => fecha(s).getDay() || 7
export const lunes = (s) => sumarDias(s, 1 - diaSemana(s))
export const mesDe = (s) => s.slice(0, 7)
export const sumarMeses = (mes, n = 0) =>
  clave(new Date(+mes.slice(0, 4), +mes.slice(5, 7) - 1 + n, 1, 12)).slice(0, 7)
export const diasEntre = (a, b) => Math.round((fecha(b) - fecha(a)) / 86400000)

export const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
export const fechaCorta = (s, conAnio = false) =>
  fecha(s).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: conAnio ? 'numeric' : undefined })
export const fechaLarga = (s) =>
  fecha(s).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
export const nombreMes = (m) => fecha(m + '-01').toLocaleDateString('es-ES', { month: 'long', year: 'numeric' })
export const hora = (ms) => new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })

export const num = (n, d = 2) => n.toLocaleString('es-ES', { maximumFractionDigits: d, useGrouping: 'always' })
/** 125 → "2:05"; 3725 → "1:02:05" */
export const reloj = (s) => {
  const t = Math.max(0, Math.round(s))
  const h = Math.floor(t / 3600)
  const m = Math.floor((t % 3600) / 60)
  const r = String(t % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`
}
/** Acepta coma o punto. Devuelve null si está vacío y NaN si no es un número. */
export const leerNumero = (s) => {
  const t = String(s ?? '').trim().replace(',', '.')
  if (!t) return null
  return /^\d+(\.\d*)?$|^\.\d+$/.test(t) ? Number(t) : NaN
}
export const plural = (n, uno, varios = uno + 's') => `${num(n)} ${n === 1 ? uno : varios}`
