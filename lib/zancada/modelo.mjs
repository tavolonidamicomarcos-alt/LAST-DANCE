// Forma y límites de cada dato. Lo usan por igual el navegador y el servidor.
import { z } from 'zod'
import { BANDAS, CARGAS, GRUPOS } from './catalogo.mjs'

export const TIPOS = ['ejercicio', 'rutina', 'sesion', 'cardio', 'pasos', 'objetivos', 'cuerpo', 'ajustes']
export const SENSACIONES = ['Sin indicar', 'Con margen', 'Al límite', 'Técnica inestable', 'Dolor']
export const TIPOS_CARDIO = ['Carrera', 'Caminata', 'Caminar y correr']
export const ANIMOS = ['Sin indicar', 'Muy bien', 'Bien', 'Normal', 'Cansancio', 'Dolor']
export const MEDIDAS = [
  ['peso', 'Peso', 'kg'],
  ['cintura', 'Cintura', 'cm'],
  ['cadera', 'Cadera', 'cm'],
  ['pecho', 'Pecho', 'cm'],
  ['brazo', 'Brazo', 'cm'],
  ['muslo', 'Muslo', 'cm'],
]

const id = z.string().min(1).max(120)
const texto = (n) => z.string().max(n)
const fechaReal = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + 'T00:00:00Z')
    return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s && s >= '2000-01-01' && s <= '2100-12-31'
  }, 'Fecha no válida')
const instante = z.number().int().min(0).max(4102444800000).nullable()
const kilos = z.number().min(0).max(2000)
const reps = z.number().int().min(1).max(9999)
const descanso = z.number().int().min(0).max(1800)
const carga = z.enum(Object.keys(CARGAS))
const rango = (o) => o.max >= o.min
const sinRepetir = (xs) => new Set(xs.map((x) => x.id)).size === xs.length

export const serie = z
  .object({
    id,
    tipo: z.enum(['efectiva', 'calentamiento']).default('efectiva'),
    kg: kilos.nullable().default(null),
    reps: reps.nullable().default(null),
    seg: z.number().int().min(1).max(86400).nullable().default(null),
    banda: z.enum(BANDAS).nullable().default(null),
    rir: z.number().int().min(0).max(10).nullable().default(null),
    dolor: z.boolean().default(false),
    hecha: z.boolean(),
  })
  .refine((s) => !s.hecha || s.reps !== null || s.seg !== null, 'Una serie hecha necesita repeticiones o segundos')

export const bloque = z
  .object({
    id,
    ejercicioId: id,
    carga,
    min: reps,
    max: reps,
    descanso,
    saltado: z.boolean().default(false),
    sensacion: z.enum(SENSACIONES).default('Sin indicar'),
    nota: texto(600).default(''),
    series: z.array(serie).max(60).refine(sinRepetir, 'Series con el mismo identificador'),
  })
  .refine(rango, 'El máximo debe ser igual o superior al mínimo')

export const esquemas = {
  ejercicio: z
    .object({
      id,
      nombre: texto(70).refine((s) => s.trim().length > 0, 'Falta el nombre'),
      grupo: z.enum(GRUPOS),
      carga,
      secundarios: z.array(z.enum(GRUPOS)).max(8).default([]),
      propio: z.boolean(),
      archivado: z.boolean().default(false),
      paso: z.number().positive().max(200).nullable().default(null),
      pesos: z.array(kilos).max(80).default([]),
      min: reps,
      max: reps,
      descanso,
      nota: texto(400).default(''),
    })
    .refine(rango, 'El máximo debe ser igual o superior al mínimo'),
  rutina: z.object({
    id,
    nombre: texto(70).refine((s) => s.trim().length > 0, 'Falta el nombre'),
    dias: z.array(z.number().int().min(1).max(7)).max(7).default([]),
    orden: z.number().default(0),
    nota: texto(600).default(''),
    ejercicios: z
      .array(
        z
          .object({ id, ejercicioId: id, series: z.number().int().min(1).max(20), min: reps, max: reps, descanso })
          .refine(rango, 'El máximo debe ser igual o superior al mínimo'),
      )
      .max(60)
      .refine(sinRepetir, 'Ejercicios con el mismo identificador'),
  }),
  sesion: z
    .object({
      id,
      fecha: fechaReal,
      inicio: instante.default(null),
      fin: instante.default(null),
      estado: z.enum(['activa', 'hecha']),
      titulo: texto(70).default(''),
      rutinaId: id.nullable().default(null),
      nota: texto(2000).default(''),
      ejercicios: z.array(bloque).max(200).refine(sinRepetir, 'Ejercicios con el mismo identificador'),
    })
    .refine((s) => s.inicio === null || s.fin === null || s.fin >= s.inicio, 'La sesión termina antes de empezar'),
  cardio: z.object({
    id,
    date: fechaReal,
    type: z.enum(TIPOS_CARDIO),
    sec: z.number().positive().max(86400),
    km: z.number().positive().max(1000),
    mood: z.enum(ANIMOS).default('Sin indicar'),
    note: texto(600).default(''),
    estimated: z.boolean().default(false),
  }),
  pasos: z
    .object({ id: fechaReal, n: z.number().int().min(0).max(200000) }),
  objetivos: z.object({
    id: z.literal('semana'),
    sesiones: z.number().positive().max(1000),
    minutos: z.number().positive().max(100000),
    pasos: z.number().positive().max(1000000),
    km: z.number().positive().max(10000),
    fuerza: z.number().int().min(1).max(14).default(3),
  }),
  cuerpo: z
    .object({
      id,
      fecha: fechaReal,
      ...Object.fromEntries(MEDIDAS.map(([k]) => [k, z.number().positive().max(500).nullable().default(null)])),
      nota: texto(400).default(''),
    })
    .refine((c) => MEDIDAS.some(([k]) => c[k] !== null), 'Falta alguna medida'),
  ajustes: z.object({
    id: z.literal('ajustes'),
    tema: z.enum(['auto', 'claro', 'oscuro']).default('auto'),
    sonido: z.boolean().default(true),
    vibracion: z.boolean().default(true),
    cuerpo: z.boolean().default(false),
  }),
}

export const OBJETIVOS = { id: 'semana', sesiones: 3, minutos: 90, pasos: 10000, km: 8, fuerza: 3 }
export const AJUSTES = { id: 'ajustes', tema: 'auto', sonido: true, vibracion: true, cuerpo: false }

/** Devuelve { ok, dato } o { ok:false, motivo }. */
export function validar(tipo, dato) {
  const esquema = Object.hasOwn(esquemas, tipo) && esquemas[tipo]
  if (!esquema) return { ok: false, motivo: 'Tipo de dato desconocido' }
  const r = esquema.safeParse(dato)
  if (r.success) return { ok: true, dato: r.data }
  const e = r.error.issues[0]
  return { ok: false, motivo: `${e.path.join('.') || tipo}: ${e.message}` }
}

const entrada = z.object({
  tipo: z.enum(TIPOS),
  id,
  base: z.number().int().min(0),
  dato: z.unknown(),
})
const cambio = z.object({ id: z.string().min(8).max(80), entradas: z.array(entrada).min(1).max(20000) })

/** Valida un cambio completo recibido por el servidor. dato === null significa borrar. */
export function validarCambio(cuerpo) {
  const r = cambio.safeParse(cuerpo)
  if (!r.success) return { ok: false, motivo: 'Petición con formato incorrecto' }
  const vistos = new Set()
  const entradas = []
  for (const e of r.data.entradas) {
    const k = e.tipo + '/' + e.id
    if (vistos.has(k)) return { ok: false, motivo: 'Dato repetido en el mismo cambio: ' + k }
    vistos.add(k)
    if (e.dato === null || e.dato === undefined) {
      entradas.push({ ...e, dato: null })
      continue
    }
    const v = validar(e.tipo, e.dato)
    if (!v.ok) return { ok: false, motivo: k + ' · ' + v.motivo }
    if (v.dato.id !== e.id) return { ok: false, motivo: 'El identificador no coincide: ' + k }
    entradas.push({ ...e, dato: v.dato })
  }
  return { ok: true, id: r.data.id, entradas }
}
