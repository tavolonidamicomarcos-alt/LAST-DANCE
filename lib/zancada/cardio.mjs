// Orientación para la próxima carrera o caminata. Mantiene el criterio de la versión 2.
import { fechaCorta, sumarDias } from './fechas.mjs'
import { TIPOS_CARDIO as T } from './modelo.mjs'

const suma = (a, k) => a.reduce((s, r) => s + r[k], 0)
/** @param a sesiones de cardio, de la más reciente a la más antigua */
export function planCardio(a, hoy) {
  const r = a[0]
  const mismas = a.filter((x) => x.type === r?.type)
  const ult = mismas.slice(0, 3)
  const dolor = r?.mood === 'Dolor', cansado = r?.mood === 'Cansancio'
  const pausa = !!r && r.date < sumarDias(hoy, -13)
  const base = r ? Math.min(r.sec, suma(ult, 'sec') / ult.length) / 60 : 15
  const bien = ult.length === 3 && ult.every((x) => ['Bien', 'Muy bien'].includes(x.mood) && x.date >= sumarDias(hoy, -21))
  const semana = a.filter((x) => x.date >= sumarDias(hoy, -6))
  const reposo = semana.length > 3 || r?.date === hoy
  const cambios = bien && base >= 16 && mismas.length % 2 === 0 && !reposo
  const factor = pausa || cansado ? 0.65 : !r || bien ? 1 : ult.length === 1 ? 0.9 : 1
  const min = Math.max(1, Math.floor(Math.min(60, base * factor + (bien && !cambios && !reposo ? Math.min(2, base * 0.05) : 0))))
  const caminar = !r || cansado || pausa || r.type === T[1]
  const mixta = !caminar && r.type === T[2]
  const borde = Math.min(5, Math.floor(min / 3))
  let sig = !r ? hoy : sumarDias(r.date, caminar ? 1 : 2)
  if (semana.length >= 3) sig = [sig, sumarDias(semana[2].date, 7)].sort().pop()
  return {
    titulo: dolor ? 'Descanso' : caminar ? 'Caminata suave' : mixta ? 'Caminar y correr' : cambios ? 'Carrera con cambios' : 'Carrera suave',
    min, dolor,
    cuando: sig <= hoy ? 'Hoy' : sig === sumarDias(hoy, 1) ? 'Mañana' : fechaCorta(sig),
    tipo: caminar ? T[1] : mixta ? T[2] : T[0],
    motivo: dolor ? 'Has registrado dolor. Descansa y evita correr mientras siga. Si persiste, consulta a un profesional.'
      : pausa ? 'Tras la pausa, retoma con una caminata más corta.'
      : cansado ? 'Tu última sesión te dejó cansancio. Reduce la duración y camina sin forzar.'
      : cambios ? 'Tras tres buenas sesiones, prueba dos cambios cortos sin alargar la sesión.'
      : bien && !reposo ? 'Tus sensaciones permiten añadir como máximo dos minutos sin acelerar.'
      : r ? 'Toma como referencia tus últimos tiempos. Mantén un ritmo que te permita conversar.'
      : 'Empieza caminando a un paso cómodo.',
    partes: [
      [borde, 'Camina despacio para calentar.'],
      [min - 2 * borde, cambios ? 'Incluye dos tramos de 20 segundos algo más rápidos, separados por 3 minutos suaves. El resto, a ritmo cómodo.'
        : caminar ? 'Camina a un paso cómodo.'
        : mixta ? 'Alterna un minuto de trote y dos caminando. Termina caminando.'
        : 'Trota suavemente. Camina cuando lo necesites.'],
      [borde, 'Termina caminando despacio.'],
    ].filter((x) => x[0]),
  }
}

/** Con dos datos de tiempo, distancia y ritmo calcula el tercero. */
export function completar({ segundos, km, ritmo }) {
  const seg = segundos || Math.round(km * ritmo)
  const dist = km || segundos / ritmo
  const valido = dist > 0 && dist <= 1000 && seg > 0 && seg <= 86400
  const cuadra = !(segundos && km && ritmo && Math.abs(segundos / km - ritmo) > 1)
  return { segundos: seg, km: dist, valido: valido && cuadra, cuadra }
}
