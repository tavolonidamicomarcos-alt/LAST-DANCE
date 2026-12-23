// Guardado en el navegador: primero en el dispositivo y después en el servidor.
// Cada cambio espera en una cola persistente hasta que el servidor confirma que lo tiene.
import { componer } from './estado.mjs'
import { fusionar, iguales } from './fusion.mjs'
import { validar } from './modelo.mjs'

const COPIA = 'zancada:copia', COLA = 'zancada:cola:', CHOQUES = 'zancada:choques'
const clave = (x) => x.tipo + '/' + x.id

export class Almacen {
  /** @param {{local?:Storage|null, pedir?:typeof fetch, espera?:number, reloj?:()=>number, bloqueo?:any}} [o] */
  constructor({ local = null, pedir, espera = 700, reloj = Date.now, bloqueo = null } = {}) {
    Object.assign(this, { local, pedir, espera, reloj, bloqueo })
    this.servidor = new Map() // clave → { v, dato } confirmado
    this.cola = [] // cambios sin confirmar, en orden
    this.choques = []
    this.oyentes = new Set()
    this.foto = { listo: false, estado: null, sync: 'cargando', pendientes: 0, error: '', choques: [], omitidos: [], sinDisco: false }
    this.omitidos = []
    this.listo = false
    this.error = ''
    this.sync = 'cargando'
    this.sinDisco = false
    this.caducada = false
    this.intentos = 0
    this.ultimo = 0
  }

  // ---------- Suscripción ----------
  suscribir = (f) => { this.oyentes.add(f); return () => this.oyentes.delete(f) }
  leer = () => this.foto
  avisar() {
    const vista = new Map()
    for (const [k, x] of this.servidor) if (x.dato) vista.set(k, x.dato)
    for (const c of this.cola) for (const e of c.entradas) if (e.dato) vista.set(clave(e), e.dato); else vista.delete(clave(e))
    const sync = this.cola.length && this.sync === 'guardado' ? 'pendiente' : this.sync
    this.foto = {
      listo: this.listo, estado: componer(vista), sync, pendientes: this.cola.length, error: this.error,
      choques: this.choques, omitidos: this.omitidos, sinDisco: this.sinDisco, caducada: this.caducada, rechazado: this.cola.find((c) => c.rechazado)?.rechazado ?? '',
    }
    for (const f of this.oyentes) f()
  }

  // ---------- Disco ----------
  escribir(k, v) {
    if (!this.local) return
    try {
      if (v === null) this.local.removeItem(k); else this.local.setItem(k, JSON.stringify(v))
      if (k !== COPIA) this.sinDisco = false
    } catch {
      // La copia del servidor se puede volver a pedir. Se sacrifica para que quepa lo pendiente.
      if (k === COPIA) { try { this.local.removeItem(COPIA) } catch {} return }
      try { this.local.removeItem(COPIA); this.local.setItem(k, JSON.stringify(v)) } catch { this.sinDisco = true }
    }
  }
  leerDisco(k) { try { return JSON.parse(this.local?.getItem(k) ?? 'null') } catch { return null } }
  leerCola() {
    if (!this.local || this.sinDisco) return
    const ks = []
    try { for (let i = 0; i < this.local.length; i++) { const k = this.local.key(i); if (k.startsWith(COLA)) ks.push(k) } } catch { return }
    this.cola = ks.sort().map((k) => ({ ...this.leerDisco(k), k })).filter((c) => c.entradas)
  }
  guardarCambio(c) { const { k, ...resto } = c; this.escribir(k, resto) }
  guardarCopia() { this.escribir(COPIA, { omitidos: this.omitidos, fichas: [...this.servidor] }) }
  leerCopia() {
    const c = this.leerDisco(COPIA)
    if (!c) return false
    for (const [k, x] of c.fichas) if (!(this.servidor.get(k)?.v > x.v)) this.servidor.set(k, x)
    this.omitidos = c.omitidos ?? []
    return true
  }
  /** Otra pestaña ha escrito en el disco. */
  otraPestana(k) {
    if (k !== null && !k.startsWith('zancada:c')) return
    this.leerCopia(); this.leerCola()
    this.choques = this.leerDisco(CHOQUES) ?? []
    if (!this.cola.length && this.sync === 'pendiente') this.sync = 'guardado'
    this.avisar()
  }

  // ---------- Arranque ----------
  async iniciar() {
    if (this.leerCopia()) this.listo = true
    this.leerCola()
    this.choques = this.leerDisco(CHOQUES) ?? []
    this.avisar()
    await this.refrescar()
    await this.sincronizar()
  }

  async llamar(opciones) {
    let r
    try { r = await this.pedir('/api/registro', { ...opciones, headers: { Accept: 'application/json', ...opciones?.headers } }) } catch { throw Object.assign(Error('Sin conexión'), { red: true }) }
    let cuerpo = null
    if ((r.headers.get('content-type') || '').includes('json')) { try { cuerpo = await r.json() } catch { throw Object.assign(Error('Sin conexión'), { red: true }) } }
    if (r.status === 401 || (r.ok && !cuerpo) || (r.status === 403 && !cuerpo)) throw Object.assign(Error('La sesión ha caducado. Recarga la página para volver a entrar. Lo pendiente sigue en este dispositivo.'), { sesion: true })
    return { status: r.status, cuerpo }
  }

  async refrescar() {
    try {
      const { status, cuerpo } = await this.llamar({ cache: 'no-store' })
      if (status !== 200) throw Error(cuerpo?.error || 'El servidor no responde.')
      this.recibir(cuerpo.fichas)
      this.omitidos = cuerpo.omitidos ?? []
      this.guardarCopia()
      this.listo = true
      this.caducada = false
      this.error = ''
      this.sync = 'guardado'
    } catch (e) { this.fallo(e) }
    this.avisar()
  }
  recibir(fichas) {
    for (const f of fichas) {
      const k = clave(f)
      if (!(this.servidor.get(k)?.v > f.v)) this.servidor.set(k, { v: f.v, dato: f.borrada ? null : f.dato })
    }
  }
  fallo(e) {
    this.caducada = !!e.sesion
    this.sync = e.red ? 'sin-conexion' : 'error'
    this.error = e.red ? '' : e.message
  }

  // ---------- Escritura ----------
  actual(k) {
    for (let i = this.cola.length - 1; i >= 0; i--) {
      const e = this.cola[i].entradas.find((x) => clave(x) === k)
      if (e) return { v: e.base + 1, dato: e.dato }
    }
    return this.servidor.get(k) ?? { v: 0, dato: null }
  }

  /**
   * Guarda un conjunto de fichas como un único cambio. Devuelve lo necesario para deshacerlo.
   * @param {{tipo:string,id:string,dato:any}[]} fichas
   */
  aplicar(fichas) {
    const entradas = []
    for (const f of fichas) {
      let dato = f.dato
      if (dato) {
        const v = validar(f.tipo, dato)
        if (!v.ok) throw Error(v.motivo)
        dato = v.dato
      }
      const a = this.actual(clave(f))
      if (iguales(a.dato, dato)) continue
      entradas.push({ tipo: f.tipo, id: f.id, base: a.v, antes: a.dato, dato })
    }
    if (!entradas.length) return null
    const ult = this.cola.at(-1), e = entradas[0]
    const enDisco = ult && this.local && !this.sinDisco ? this.leerDisco(ult.k) : ult
    if (ult && enDisco && !enDisco.enviado && !ult.enviado && ult.entradas.length === 1 && entradas.length === 1 && clave(ult.entradas[0]) === clave(e)) {
      ult.entradas = [{ ...ult.entradas[0], dato: e.dato }] // varios toques seguidos: un solo envío
      this.guardarCambio(ult)
    } else {
      this.ultimo = Math.max(this.reloj(), this.ultimo + 1)
      const id = crypto.randomUUID()
      const c = { id, k: `${COLA}${String(this.ultimo).padStart(15, '0')}:${id.slice(0, 8)}`, entradas }
      this.cola.push(c)
      this.guardarCambio(c)
    }
    if (this.sync === 'guardado') this.sync = 'pendiente'
    this.avisar()
    this.programar(this.espera)
    return entradas.map(({ tipo, id, antes, dato }) => ({ tipo, id, antes, dato }))
  }

  /** Revierte un cambio conservando lo que se haya editado después. */
  deshacer(hecho) {
    return this.aplicar(hecho.map(({ tipo, id, antes, dato }) => {
      const ahora = this.actual(tipo + '/' + id).dato
      return { tipo, id, dato: antes && dato && ahora ? fusionar(dato, antes, ahora).valor : antes }
    }))
  }

  // ---------- Envío ----------
  programar(ms) {
    if (typeof setTimeout === 'undefined' || !this.pedir) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => this.sincronizar(), ms)
  }
  sincronizar(opciones) {
    if (this.enCurso) { this.otraVuelta = true; return this.enCurso }
    const f = () => this.vaciar(opciones)
    this.enCurso = Promise.resolve(this.bloqueo ? this.bloqueo.request('zancada-cola', f) : f()).catch((e) => { this.fallo(e); this.avisar() }).finally(() => {
      this.enCurso = null
      if (this.otraVuelta) { this.otraVuelta = false; if (this.cola.length && this.sync !== 'error') this.programar(0) }
    })
    return this.enCurso
  }
  async vaciar({ salida = false } = {}) {
    clearTimeout(this.timer)
    this.leerCola()
    let vueltas = 0
    while (this.cola.length && vueltas++ < 200) {
      const c = this.cola[0]
      if (c.rechazado) { this.sync = 'error'; this.error = c.rechazado; this.avisar(); return }
      if (!c.enviado) { c.enviado = true; this.guardarCambio(c) }
      const body = JSON.stringify({ id: c.id, entradas: c.entradas.map(({ tipo, id, base, dato }) => ({ tipo, id, base, dato })) })
      let r
      try {
        r = await this.llamar({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body, ...(salida && body.length < 60000 ? { keepalive: true } : {}) })
        if (r.status >= 500) throw Error(r.cuerpo?.error || 'El servidor no responde. Se volverá a intentar.')
      } catch (e) {
        this.fallo(e)
        this.avisar()
        this.programar(Math.min(60000, 2000 * 2 ** this.intentos++))
        return
      }
      this.intentos = 0
      if (r.status === 200) {
        this.recibir(r.cuerpo.fichas)
        this.sacar(c)
        this.guardarCopia()
      } else if (r.status === 409 && r.cuerpo?.fichas) this.rebasar(c, r.cuerpo.fichas)
      else { c.rechazado = r.cuerpo?.error || 'El servidor rechazó el cambio.'; this.guardarCambio(c); continue }
      this.sync = this.cola.length ? 'pendiente' : 'guardado'
      this.error = ''
      this.avisar()
    }
    if (!this.cola.length && this.sync === 'pendiente') { this.sync = 'guardado'; this.avisar() }
  }
  sacar(c) {
    this.cola = this.cola.filter((x) => x !== c && x.id !== c.id)
    this.escribir(c.k, null)
  }

  /** Otra sesión guardó antes: se combinan los cambios y lo que choque se deja a elección del usuario. */
  rebasar(c, fichas) {
    this.recibir(fichas)
    const entradas = [], nuevos = []
    for (const e of c.entradas) {
      const s = this.servidor.get(clave(e)) ?? { v: 0, dato: null }
      if (iguales(s.dato, e.dato)) continue
      let { valor, choques } = fusionar(e.antes, e.dato, s.dato)
      if (valor && !validar(e.tipo, valor).ok) { valor = s.dato; choques = ['todo'] }
      if (choques.length) nuevos.push({ id: crypto.randomUUID(), tipo: e.tipo, ficha: e.id, antes: e.antes, mia: e.dato, otra: s.dato, cuando: this.reloj() })
      if (!iguales(valor, s.dato)) entradas.push({ ...e, base: s.v, antes: s.dato, dato: valor })
    }
    if (nuevos.length) this.anotarChoques(nuevos)
    this.guardarCopia()
    if (!entradas.length) return this.sacar(c)
    c.id = crypto.randomUUID()
    c.entradas = entradas
    c.enviado = false
    this.guardarCambio(c)
  }

  anotarChoques(xs) {
    this.choques = [...this.choques, ...xs.map((x) => ({ id: crypto.randomUUID(), cuando: this.reloj(), ...x }))]
    this.escribir(CHOQUES, this.choques)
    this.avisar()
  }
  resolver(id, dato) {
    const ch = this.choques.find((x) => x.id === id)
    if (!ch) return
    if (dato !== undefined) this.aplicar([{ tipo: ch.tipo, id: dato?.id ?? ch.ficha, dato }])
    this.choques = this.choques.filter((x) => x.id !== id)
    this.escribir(CHOQUES, this.choques.length ? this.choques : null)
    this.avisar()
  }
  /** Un cambio que el servidor no acepta bloquea la cola hasta que se reintenta o se descarta. */
  reintentar() {
    for (const c of this.cola) if (c.rechazado) { delete c.rechazado; this.guardarCambio(c) }
    this.intentos = 0
    return this.sincronizar()
  }
  descartarRechazado() {
    const c = this.cola.find((x) => x.rechazado)
    if (c) this.sacar(c)
    this.error = ''
    this.sync = this.cola.length ? 'pendiente' : 'guardado'
    this.avisar()
    return this.sincronizar()
  }
}
