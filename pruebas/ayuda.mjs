import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { aplicar, leerTodo } from '../lib/zancada/almacen-servidor.mjs'

/** D1 mínimo sobre SQLite en memoria, con las migraciones reales del proyecto. */
export function baseDePrueba({ migrada = true } = {}) {
  const sql = new DatabaseSync(':memory:')
  const correr = (f) => { for (const s of readFileSync(new URL('../drizzle/' + f, import.meta.url), 'utf8').split('--> statement-breakpoint')) sql.exec(s) }
  correr('0000_lucky_rattler.sql')
  if (migrada) correr('0001_fichas_independientes.sql')
  const prep = (q, args = []) => ({
    bind: (...a) => prep(q, a),
    first: async () => sql.prepare(q).get(...args) ?? null,
    all: async () => ({ results: sql.prepare(q).all(...args) }),
    correr: () => sql.prepare(q).run(...args),
  })
  return {
    sql, migrar: () => correr('0001_fichas_independientes.sql'),
    prepare: (q) => prep(q),
    batch: async (xs) => {
      sql.exec('BEGIN')
      try { for (const x of xs) x.correr(); sql.exec('COMMIT') } catch (e) { sql.exec('ROLLBACK'); throw e }
    },
  }
}

/** `fetch` conectado al almacén del servidor. `fallos` simula errores de red. */
export function red(db) {
  const r = { fallos: [], envios: 0, conexion: true }
  const json = (c, s = 200) => new Response(JSON.stringify(c), { status: s, headers: { 'content-type': 'application/json' } })
  r.pedir = async (_url, o = {}) => {
    const fallo = r.fallos.shift()
    if (!r.conexion || fallo === 'antes') throw new TypeError('Failed to fetch')
    if (fallo === 'login') return new Response('<html>', { headers: { 'content-type': 'text/html' } })
    if (o.method !== 'POST') return json(await leerTodo(db))
    r.envios++
    const x = await aplicar(db, JSON.parse(o.body))
    if (fallo === 'despues') throw new TypeError('Failed to fetch')
    return json(x.cuerpo, x.estado)
  }
  return r
}

export function disco(limite = Infinity) {
  const m = new Map()
  return {
    m,
    get length() { return m.size },
    key: (i) => [...m.keys()][i],
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { if (v.length > limite) throw Error('QuotaExceededError'); m.set(k, v) },
    removeItem: (k) => m.delete(k),
  }
}

/** Diario ficticio con el formato de la versión 2. */
export const diarioAntiguo = () => ({
  goals: [4, 120, 9000, 12],
  steps: { '2026-04-01': 8000, '2026-05-02': 10500 },
  runs: [
    { id: 'r2', date: '2026-05-02', type: 'Caminata', sec: 2400, km: 3.2, mood: 'Bien', note: 'Por el río', estimated: true },
    { id: 'r1', date: '2026-04-01', type: 'Carrera', sec: 1500, km: 4.1, mood: 'Normal', note: '', estimated: false },
  ],
  gym: [
    { id: 'g4', date: '2026-05-02', group: 'Pecho', name: 'Press de banca', low: 8, high: 12, feel: 'Con margen', note: '', sets: [{ kg: 55, reps: 10 }, { kg: 55, reps: 9 }] },
    { id: 'g3', date: '2026-05-02', group: 'Espalda', name: 'Mi remo raro', low: 6, high: 10, feel: 'Dolor', note: 'Molestia lumbar', sets: [{ kg: 30, reps: 8 }] },
    { id: 'g2', date: '2026-04-01', group: 'Espalda', name: 'Mi remo raro', low: 6, high: 10, feel: 'Sin indicar', note: '', sets: [{ kg: 25, reps: 8 }, { kg: 25, reps: 8 }, { kg: 25, reps: 7 }] },
    { id: 'g1', date: '2026-04-01', group: 'Pecho', name: 'Press de banca', low: 8, high: 12, feel: 'Al límite', note: 'Banco 3', sets: [{ kg: 50, reps: 10 }] },
  ],
})

let n = 0
/** Sesión hecha con un solo ejercicio. series: [kg, reps] */
export function sesion(fecha, ejercicioId, series, { carga = 'barra', min = 8, max = 12, sensacion = 'Sin indicar', ...resto } = {}) {
  const i = ++n
  return {
    id: 's' + i, fecha, inicio: null, fin: null, estado: 'hecha', titulo: '', rutinaId: null, nota: '', ...resto,
    ejercicios: [{
      id: 'b' + i, ejercicioId, carga, min, max, descanso: 90, saltado: false, sensacion, nota: '',
      series: series.map(([kg, reps, extra], j) => ({ id: `b${i}s${j}`, tipo: 'efectiva', kg, reps: carga === 'tiempo' ? null : reps, seg: carga === 'tiempo' ? reps : null, banda: null, rir: null, dolor: false, hecha: true, ...extra })),
    }],
  }
}
