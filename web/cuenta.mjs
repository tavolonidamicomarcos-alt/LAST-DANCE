// Cuenta de la nube y paso de los datos del dispositivo a ella.
import { GoTrueClient } from '@supabase/auth-js'
import { crearAlmacenLocal } from '@/lib/zancada/almacen-local.mjs'
import { Almacen } from '@/lib/zancada/almacen-cliente.mjs'
import { analizar, exportar } from '@/lib/zancada/copia.mjs'
import { iguales } from '@/lib/zancada/fusion.mjs'
import { apartado, crearNube, FALTA_SQL } from '@/lib/zancada/nube.mjs'
import { CLAVE_NUBE, DOMINIO, URL_NUBE } from './nube-config.js'

const CUENTA = 'zancada:cuenta', SUBIDO = 'zancada:subido', SIN = 'zancada:sin-cuenta'
let disco = null
try { disco = window.localStorage } catch {}
export { disco }
const leer = (k) => { try { return JSON.parse(disco?.getItem(k) ?? 'null') } catch { return null } }
const poner = (k, v) => { try { if (v === null) disco.removeItem(k); else disco.setItem(k, JSON.stringify(v)) } catch {} }
export const cuenta = () => leer(CUENTA)
/** Datos de este dispositivo ya pasados a una cuenta. */
export const subido = () => leer(SUBIDO)
export const sinCuenta = () => !!leer(SIN) && !subido()
export const seguirSinCuenta = () => poner(SIN, true)
export const prefijo = (c) => `nube:${c.id}:`

const auth = new GoTrueClient({ url: URL_NUBE + '/auth/v1', headers: { apikey: CLAVE_NUBE }, storageKey: 'zancada-sesion', persistSession: true, autoRefreshToken: true, detectSessionInUrl: false })
const deRed = (e) => e?.name === 'AuthRetryableFetchError' || e?.status >= 500 || !navigator.onLine
async function sesion() {
  const { data, error } = await auth.getSession()
  if (data?.session && data.session.user.id === (cuenta()?.id ?? data.session.user.id)) return { token: data.session.access_token }
  return error && deRed(error) ? { red: true } : {}
}
export const pedirNube = crearNube({ url: URL_NUBE, clave: CLAVE_NUBE, sesion })

/** Entra y comprueba que la nube responde antes de cambiar nada en el dispositivo. */
export async function entrar(nombre, contrasena) {
  const escrito = nombre.trim().toLowerCase(), previa = cuenta()
  // Las mismas reglas que Último Curso.
  const usuario = escrito.includes('@') ? escrito : escrito.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9._-]+/g, '.').replace(/^[._-]+|[._-]+$/g, '').slice(0, 32)
  const email = usuario.includes('@') ? usuario : usuario + '@' + DOMINIO
  const { data, error } = await auth.signInWithPassword({ email, password: contrasena })
  if (error) throw Error(deRed(error) ? 'No hay conexión con la nube. Inténtalo de nuevo.' : error.status === 429 ? 'Demasiados intentos. Espera unos minutos.' : 'Usuario o contraseña incorrectos.')
  poner(CUENTA, { id: data.user.id, usuario })
  const mal = async (t) => { poner(CUENTA, previa); if (!previa) await auth.signOut({ scope: 'local' }).catch(() => {}); throw Error(t) }
  let r
  try { r = await pedirNube('') } catch { return mal('No hay conexión con la nube. Inténtalo de nuevo.') }
  if (!r.ok) { const { error: t } = await r.json(); return mal(t === FALTA_SQL ? 'La cuenta es correcta, pero falta un paso: ejecuta nube/zancada.sql en Supabase.' : 'La nube no responde. Inténtalo de nuevo.') }
}

export async function salir() {
  const c = cuenta()
  await auth.signOut({ scope: 'local' }).catch(() => {})
  const a = apartado(disco, prefijo(c)), ks = []
  for (let i = 0; i < a.length; i++) ks.push(a.key(i))
  ks.forEach((k) => a.removeItem(k))
  // Borradores y descanso no llevan cuenta: tampoco deben quedar para la siguiente persona.
  const sueltas = []
  for (let i = 0; i < disco.length; i++) { const k = disco.key(i); if (/^zancada:(borrador|descanso)/.test(k)) sueltas.push(k) }
  sueltas.forEach((k) => disco.removeItem(k))
  poner(CUENTA, null)
  location.reload()
}

/** Diario guardado en el dispositivo antes de tener cuenta. */
export async function diarioLocal() {
  const a = new Almacen({ local: disco, pedir: crearAlmacenLocal({ idb: window.indexedDB, disco }) })
  await a.iniciar()
  if (a.sync !== 'guardado') throw Error(a.error)
  return a.leer().estado.fichas
}

/**
 * Sube una sola vez lo que hubiera en el dispositivo. Se puede interrumpir y repetir: lo ya subido no se duplica,
 * lo borrado en la nube no vuelve y lo que difiera se enseña para elegir. El original local no se borra.
 */
export function subirLocal(almacen, avisar) {
  const c = cuenta()
  if (subido()) return
  let ocupado = false, puesto = false
  const mirar = async () => {
    const f = almacen.leer()
    if (ocupado || !f.listo || f.sync !== 'guardado' || f.pendientes) return
    if (puesto) { parar(); return poner(SUBIDO, c.id) }
    ocupado = true
    try {
      const mio = await diarioLocal()
      if (mio.size) {
        const hay = almacen.leer().estado.fichas, r = analizar(JSON.stringify(exportar(mio)), hay)
        const nuevas = r.nuevos.filter((x) => !almacen.servidor.has(x.tipo + '/' + x.id))
        const distintas = r.distintos.filter((x) => !['ajustes', 'objetivos'].includes(x.tipo) && !almacen.choques.some((y) => y.ficha === x.id && iguales(y.mia, x.dato)))
        if (distintas.length) almacen.anotarChoques(distintas.map((x) => ({ tipo: x.tipo, ficha: x.id, antes: null, mia: x.dato, otra: hay.get(x.tipo + '/' + x.id) })))
        if (nuevas.length) { almacen.aplicar(nuevas); avisar(nuevas.length) }
      }
      puesto = true
    } catch (e) { console.warn('No se pudo leer el diario del dispositivo', e); parar(); return }
    ocupado = false
    mirar()
  }
  const parar = almacen.suscribir(mirar)
  mirar()
  return parar
}
