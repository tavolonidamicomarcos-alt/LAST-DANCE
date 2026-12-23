// El mismo contrato que /api/registro, sobre IndexedDB y sin servidor. Cada cambio se aplica entero o no se aplica.
import { validarCambio } from './modelo.mjs'

const clave = (x) => x.tipo + '/' + x.id
const responder = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'content-type': 'application/json' } })
const promesa = (r) => new Promise((ok, mal) => { r.onsuccess = () => ok(r.result); r.onerror = () => mal(r.error) })
const publica = (f) => ({ tipo: f.tipo, id: f.id, v: f.v, ...(f.borrada ? { borrada: true } : { dato: f.dato }) })

/** @param {{idb:IDBFactory, disco?:Storage|null, nombre?:string}} o @returns {(url:string, o?:any)=>Promise<Response>} */
export function crearAlmacenLocal({ idb, disco = null, nombre = 'zancada' }) {
  let base
  const abrir = () => (base ??= new Promise((ok, mal) => {
    const r = idb.open(nombre, 1)
    r.onupgradeneeded = () => { r.result.createObjectStore('fichas', { keyPath: 'k' }); r.result.createObjectStore('cambios', { keyPath: 'id' }) }
    r.onerror = () => mal(r.error)
    r.onsuccess = () => {
      const db = r.result
      const cerrar = () => { base = undefined }
      db.onversionchange = () => { db.close(); cerrar() }
      db.onclose = cerrar
      ok(db)
    }
  }).catch((e) => { base = undefined; throw e }))

  /** Ejecuta `f` en una transacción y espera a que esté escrita de verdad en el disco. */
  async function transaccion(modo, f) {
    const tx = (await abrir()).transaction(['fichas', 'cambios'], modo, { durability: 'strict' })
    const fin = new Promise((ok, mal) => { tx.oncomplete = ok; tx.onabort = tx.onerror = () => mal(tx.error ?? Error('Transacción anulada')) })
    fin.catch(() => {})
    let r
    try { r = await f(tx.objectStore('fichas'), tx.objectStore('cambios')) } catch (e) { try { tx.abort() } catch {} throw e }
    await fin
    return r
  }

  /** Si el navegador perdió la base pero queda la copia rápida, se recupera de ella. */
  function copiaRapida() {
    try { return JSON.parse(disco?.getItem('zancada:copia') ?? 'null')?.fichas ?? [] } catch { return [] }
  }
  const leer = () => transaccion('readwrite', async (fichas) => {
    let filas = await promesa(fichas.getAll())
    if (!filas.length) {
      filas = copiaRapida().map(([k, x]) => ({ k, tipo: k.slice(0, k.indexOf('/')), id: k.slice(k.indexOf('/') + 1), v: x.v, borrada: !x.dato, dato: x.dato }))
      for (const f of filas) fichas.put(f)
    }
    return { formato: 2, fichas: filas.map(publica), omitidos: [] }
  })

  async function escribir(cuerpo) {
    const c = validarCambio(cuerpo)
    if (!c.ok) return responder({ error: c.motivo }, 400)
    const ahora = Date.now()
    return transaccion('readwrite', async (fichas, cambios) => {
      const hay = async () => (await Promise.all(c.entradas.map((e) => promesa(fichas.get(clave(e)))))).filter(Boolean)
      const actuales = await hay()
      if (await promesa(cambios.get(c.id))) return responder({ fichas: actuales.map(publica) })
      const version = new Map(actuales.map((f) => [f.k, f.v]))
      if (c.entradas.some((e) => (version.get(clave(e)) ?? 0) !== e.base)) return responder({ error: 'Hay cambios de otra pestaña', fichas: actuales.map(publica) }, 409)
      const nuevas = c.entradas.map((e) => ({ k: clave(e), tipo: e.tipo, id: e.id, v: e.base + 1, borrada: e.dato === null, dato: e.dato }))
      for (const f of nuevas) fichas.put(f)
      cambios.put({ id: c.id, creado: ahora })
      for (const x of await promesa(cambios.getAll())) if (x.creado < ahora - 30 * 86400000) cambios.delete(x.id)
      return responder({ fichas: nuevas.map(publica) })
    })
  }

  return async (_url, o = {}) => {
    try { return o.method === 'POST' ? await escribir(JSON.parse(o.body)) : responder(await leer()) } catch (e) {
      return responder({ error: e?.name === 'QuotaExceededError' ? 'No queda espacio en el dispositivo. Libera espacio y vuelve a intentarlo.' : 'Este navegador no deja guardar en el dispositivo. Sal del modo privado o usa otro navegador.' }, 503)
    }
  }
}
