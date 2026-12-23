// El mismo contrato que /api/registro, sobre las funciones de nube/zancada.sql en Supabase.
import { validarCambio } from './modelo.mjs'

const responder = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })
const ficha = (f) => ({ tipo: f.tipo, id: f.id, v: f.v, ...(f.borrada ? { borrada: true } : { dato: f.dato }) })
export const FALTA_SQL = 'Falta preparar la nube en Supabase.'

/**
 * @param {{url:string, clave:string, sesion:()=>Promise<{token?:string, red?:boolean}>, pedir?:typeof fetch}} o
 * `sesion` da un token vigente, `red: true` si no se pudo renovar por falta de conexión, o nada si hay que volver a entrar.
 */
export function crearNube({ url, clave, sesion, pedir = (...a) => fetch(...a) }) {
  return async (_url, o = {}) => {
    const s = await sesion()
    if (s.red) throw new TypeError('Sin conexión')
    if (!s.token) return responder({ error: 'Sin sesión' }, 401)
    const guardar = o.method === 'POST'
    let args = {}
    if (guardar) {
      const c = validarCambio(JSON.parse(o.body))
      if (!c.ok) return responder({ error: c.motivo }, 400)
      args = { cambio: c.id, entradas: c.entradas }
    }
    const r = await pedir(`${url}/rest/v1/rpc/zancada_${guardar ? 'guardar' : 'leer'}`, {
      method: 'POST', body: JSON.stringify(args), cache: 'no-store', ...(o.keepalive ? { keepalive: true } : {}),
      headers: { apikey: clave, Authorization: 'Bearer ' + s.token, 'Content-Type': 'application/json' },
    })
    const j = await r.json().catch(() => null)
    if (r.ok && Array.isArray(j?.fichas)) return responder({ ...j, fichas: j.fichas.map(ficha), ...(j.estado === 409 ? { error: 'Hay cambios de otro dispositivo' } : {}) }, j.estado ?? 200)
    if (r.status === 401) return responder({ error: 'Sin sesión' }, 401)
    if (r.status === 404 || j?.code === 'PGRST202') return responder({ error: FALTA_SQL }, 503)
    // 22xxx y 23xxx: el dato no es válido y repetirlo no sirve. Lo demás es pasajero.
    if (/^2[23]/.test(j?.code ?? '')) return responder({ error: 'La nube no acepta este dato.' }, 400)
    return responder({ error: 'La nube no responde. Se volverá a intentar.' }, 503)
  }
}

/** Parte de localStorage reservada a una cuenta: los datos de dos personas nunca se mezclan. */
export function apartado(disco, prefijo) {
  const claves = () => { const ks = []; for (let i = 0; i < disco.length; i++) { const k = disco.key(i); if (k.startsWith(prefijo)) ks.push(k.slice(prefijo.length)) } return ks }
  return {
    getItem: (k) => disco.getItem(prefijo + k), setItem: (k, v) => disco.setItem(prefijo + k, v), removeItem: (k) => disco.removeItem(prefijo + k),
    key: (i) => claves()[i] ?? null, get length() { return claves().length },
  }
}
