// Vista del diario a partir de las fichas sueltas.
import { ejerciciosDe } from './catalogo.mjs'
import { AJUSTES, OBJETIVOS } from './modelo.mjs'
import { ordenar } from './fuerza.mjs'

/** @param {Map<string, any>} fichas  clave "tipo/id" → dato */
export function componer(fichas) {
  const g = { ejercicio: [], rutina: [], sesion: [], cardio: [], pasos: [], objetivos: [], cuerpo: [], ajustes: [] }
  for (const [k, dato] of fichas) if (dato) g[k.slice(0, k.indexOf('/'))]?.push(dato)
  return {
    ejercicios: ejerciciosDe(g.ejercicio),
    guardados: g.ejercicio,
    rutinas: g.rutina.sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre)),
    sesiones: ordenar(g.sesion),
    cardio: g.cardio.sort((a, b) => b.date.localeCompare(a.date)),
    pasos: g.pasos.sort((a, b) => b.id.localeCompare(a.id)),
    objetivos: { ...OBJETIVOS, ...g.objetivos[0] },
    cuerpo: g.cuerpo.sort((a, b) => b.fecha.localeCompare(a.fecha)),
    ajustes: { ...AJUSTES, ...g.ajustes[0] },
    fichas,
  }
}
