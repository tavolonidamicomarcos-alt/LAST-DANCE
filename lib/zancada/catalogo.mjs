// Catálogo inicial. Los identificadores son fijos: el nombre puede cambiar, el id nunca.
export const GRUPOS = ['Pecho', 'Espalda', 'Hombros', 'Bíceps', 'Tríceps', 'Piernas', 'Glúteos', 'Abdomen']

/** Tipos de carga. `familia` decide qué series se pueden comparar entre sí. */
export const CARGAS = {
  barra: { nombre: 'Barra (peso total)', corta: 'kg totales', familia: 'barra', paso: 2.5 },
  mancuerna: { nombre: 'Mancuerna (peso por mano)', corta: 'kg por mano', familia: 'mancuerna', paso: 2 },
  maquina: { nombre: 'Máquina, polea u otro peso', corta: 'kg', familia: 'maquina', paso: 5 },
  corporal: { nombre: 'Peso corporal', corta: 'sin carga', familia: 'corporal', paso: 0 },
  lastre: { nombre: 'Peso corporal con lastre', corta: 'kg de lastre', familia: 'corporal', paso: 1.25 },
  asistencia: { nombre: 'Con asistencia (kg de ayuda)', corta: 'kg de ayuda', familia: 'asistencia', paso: 5 },
  banda: { nombre: 'Banda elástica', corta: 'banda', familia: 'banda', paso: 0 },
  tiempo: { nombre: 'Por tiempo (segundos)', corta: 'segundos', familia: 'tiempo', paso: 0 },
}
export const BANDAS = ['Muy ligera', 'Ligera', 'Media', 'Fuerte', 'Muy fuerte']
/** Cargas cuyo peso se anota en kilos levantados (cuentan para el volumen y los récords de carga). */
export const conPeso = (c) => ['barra', 'mancuerna', 'maquina', 'lastre'].includes(c)
export const usaKg = (c) => conPeso(c) || c === 'asistencia'

const lista = {
  Pecho: [
    ['press-de-banca', 'Press de banca', 'barra', ['Tríceps', 'Hombros']],
    ['press-inclinado-con-mancuernas', 'Press inclinado con mancuernas', 'mancuerna', ['Hombros', 'Tríceps']],
    ['aperturas', 'Aperturas', 'mancuerna', ['Hombros']],
    ['flexiones', 'Flexiones', 'corporal', ['Tríceps', 'Hombros']],
    ['fondos-en-paralelas', 'Fondos en paralelas', 'corporal', ['Tríceps', 'Hombros']],
  ],
  Espalda: [
    ['dominadas', 'Dominadas', 'corporal', ['Bíceps']],
    ['remo-con-mancuerna', 'Remo con mancuerna', 'mancuerna', ['Bíceps']],
    ['jalon-al-pecho', 'Jalón al pecho', 'maquina', ['Bíceps']],
    ['remo-con-barra', 'Remo con barra', 'barra', ['Bíceps']],
    ['remo-con-banda', 'Remo con banda', 'banda', ['Bíceps']],
  ],
  Hombros: [
    ['press-militar', 'Press militar', 'barra', ['Tríceps']],
    ['elevaciones-laterales', 'Elevaciones laterales', 'mancuerna', []],
    ['pajaros-con-mancuernas', 'Pájaros con mancuernas', 'mancuerna', ['Espalda']],
    ['elevaciones-frontales', 'Elevaciones frontales', 'mancuerna', []],
  ],
  Bíceps: [
    ['curl-con-mancuernas', 'Curl con mancuernas', 'mancuerna', []],
    ['curl-martillo', 'Curl martillo', 'mancuerna', []],
    ['curl-con-barra', 'Curl con barra', 'barra', []],
    ['curl-concentrado', 'Curl concentrado', 'mancuerna', []],
  ],
  Tríceps: [
    ['extension-en-polea', 'Extensión en polea', 'maquina', []],
    ['press-frances', 'Press francés', 'barra', []],
    ['extension-sobre-la-cabeza', 'Extensión sobre la cabeza', 'mancuerna', []],
    ['fondos-en-banco', 'Fondos en banco', 'corporal', ['Pecho', 'Hombros']],
  ],
  Piernas: [
    ['sentadilla', 'Sentadilla', 'barra', ['Glúteos']],
    ['prensa', 'Prensa', 'maquina', ['Glúteos']],
    ['zancadas', 'Zancadas', 'mancuerna', ['Glúteos']],
    ['peso-muerto-rumano', 'Peso muerto rumano', 'barra', ['Glúteos', 'Espalda']],
    ['extension-de-cuadriceps', 'Extensión de cuádriceps', 'maquina', []],
    ['curl-femoral', 'Curl femoral', 'maquina', []],
    ['elevacion-de-gemelos', 'Elevación de gemelos', 'maquina', []],
  ],
  Glúteos: [
    ['empuje-de-cadera', 'Empuje de cadera', 'barra', ['Piernas']],
    ['puente-de-gluteos', 'Puente de glúteos', 'corporal', ['Piernas']],
    ['sentadilla-bulgara', 'Sentadilla búlgara', 'mancuerna', ['Piernas']],
    ['patada-de-gluteo', 'Patada de glúteo', 'maquina', []],
    ['abduccion-de-cadera', 'Abducción de cadera', 'maquina', []],
  ],
  Abdomen: [
    ['encogimientos', 'Encogimientos', 'corporal', []],
    ['elevacion-de-piernas', 'Elevación de piernas', 'corporal', []],
    ['rueda-abdominal', 'Rueda abdominal', 'corporal', []],
    ['giros-rusos', 'Giros rusos', 'corporal', []],
    ['plancha', 'Plancha', 'tiempo', []],
  ],
}

export const CATALOGO = Object.entries(lista).flatMap(([grupo, xs]) =>
  xs.map(([id, nombre, carga, secundarios]) => ({
    id: 'cat-' + id,
    nombre,
    grupo,
    carga,
    secundarios,
    propio: false,
    archivado: false,
    paso: null,
    pesos: [],
    min: carga === 'tiempo' ? 20 : 8,
    max: carga === 'tiempo' ? 60 : 12,
    descanso: 90,
    nota: '',
  })),
)
const porId = new Map(CATALOGO.map((e) => [e.id, e]))
export const delCatalogo = (id) => porId.get(id)

/** Une el catálogo con lo guardado: lo guardado manda sobre el valor inicial. */
export function ejerciciosDe(guardados) {
  const mapa = new Map(porId)
  for (const e of guardados) mapa.set(e.id, { ...porId.get(e.id), ...e, propio: !porId.has(e.id) })
  return mapa
}

export const normal = (s) =>
  s.trim().replace(/\s+/g, ' ').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')

/** Plantillas opcionales. Se copian a «Mis rutinas» y desde ahí son del usuario. */
const f = (id, series, min, max, descanso) => ({ ejercicioId: 'cat-' + id, series, min, max, descanso })
export const PLANTILLAS = [
  {
    id: 'torso-pierna',
    nombre: 'Torso y pierna · 4 días',
    detalle: 'Lunes, martes, jueves y viernes. Cada grupo se trabaja dos veces por semana.',
    rutinas: [
      { nombre: 'Torso A', dias: [1], ejercicios: [f('press-de-banca', 3, 6, 10, 150), f('remo-con-barra', 3, 6, 10, 150), f('press-militar', 3, 8, 12, 120), f('jalon-al-pecho', 3, 8, 12, 90), f('curl-con-barra', 2, 8, 12, 75), f('extension-en-polea', 2, 10, 15, 75)] },
      { nombre: 'Pierna A', dias: [2], ejercicios: [f('sentadilla', 3, 6, 10, 180), f('peso-muerto-rumano', 3, 8, 12, 150), f('extension-de-cuadriceps', 3, 10, 15, 90), f('elevacion-de-gemelos', 3, 10, 15, 60), f('plancha', 3, 20, 60, 60)] },
      { nombre: 'Torso B', dias: [4], ejercicios: [f('press-inclinado-con-mancuernas', 3, 8, 12, 120), f('dominadas', 3, 5, 10, 150), f('elevaciones-laterales', 3, 12, 15, 60), f('remo-con-mancuerna', 3, 8, 12, 90), f('curl-martillo', 2, 10, 12, 75), f('press-frances', 2, 10, 12, 75)] },
      { nombre: 'Pierna B', dias: [5], ejercicios: [f('prensa', 3, 8, 12, 150), f('empuje-de-cadera', 3, 8, 12, 120), f('curl-femoral', 3, 10, 15, 90), f('zancadas', 2, 10, 12, 90), f('elevacion-de-piernas', 3, 8, 15, 60)] },
    ],
  },
  {
    id: 'grupos',
    nombre: 'Por grupos · 4 días',
    detalle: 'Lunes, martes, jueves y viernes. Un día para cada zona principal.',
    rutinas: [
      { nombre: 'Pecho y tríceps', dias: [1], ejercicios: [f('press-de-banca', 4, 6, 10, 150), f('press-inclinado-con-mancuernas', 3, 8, 12, 120), f('aperturas', 3, 10, 15, 75), f('extension-en-polea', 3, 10, 15, 75), f('press-frances', 2, 8, 12, 75)] },
      { nombre: 'Espalda y bíceps', dias: [2], ejercicios: [f('dominadas', 3, 5, 10, 150), f('remo-con-barra', 3, 8, 12, 120), f('jalon-al-pecho', 3, 8, 12, 90), f('curl-con-mancuernas', 3, 8, 12, 75), f('curl-martillo', 2, 10, 12, 75)] },
      { nombre: 'Piernas y glúteos', dias: [4], ejercicios: [f('sentadilla', 4, 6, 10, 180), f('peso-muerto-rumano', 3, 8, 12, 150), f('empuje-de-cadera', 3, 8, 12, 120), f('curl-femoral', 3, 10, 15, 90), f('elevacion-de-gemelos', 3, 10, 15, 60)] },
      { nombre: 'Hombros y abdomen', dias: [5], ejercicios: [f('press-militar', 4, 6, 10, 150), f('elevaciones-laterales', 3, 12, 15, 60), f('pajaros-con-mancuernas', 3, 12, 15, 60), f('encogimientos', 3, 10, 20, 60), f('plancha', 3, 20, 60, 60)] },
    ],
  },
]
