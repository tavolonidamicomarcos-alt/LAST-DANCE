'use client'
import { useCallback, useState, useSyncExternalStore } from 'react'
import { Almacen } from '@/lib/zancada/almacen-cliente.mjs'

// ---------- Almacén único de la pestaña ----------
let almacen, opciones = {}
/** Se llama antes de pintar. `local`: todo en el dispositivo. `nube`: cuenta con la que se sincroniza. */
export const configurar = (o) => { opciones = o }
export const esLocal = () => !!opciones.local
/** Abre la pantalla de acceso desde el modo sin cuenta. */
export const laEntrada = () => opciones.entrar ?? null
export const laNube = () => opciones.nube ?? null
/** Versión estática, sin el servidor de Sites. */
export const esWeb = () => esLocal() || !!opciones.nube
export function elAlmacen() {
  if (!almacen) {
    let local = opciones.disco ?? null
    if (!opciones.disco) try { local = window.localStorage } catch {}
    almacen = new Almacen({ local, pedir: opciones.pedir ?? ((...a) => fetch(...a)), espera: opciones.espera, bloqueo: navigator.locks ?? null })
  }
  return almacen
}
const VACIA = { listo: false, estado: null, sync: 'cargando', pendientes: 0, error: '', choques: [], omitidos: [], sinDisco: false }
export const useFoto = () =>
  useSyncExternalStore((f) => elAlmacen().suscribir(f), () => elAlmacen().leer(), () => VACIA)
export const useDiario = () => useFoto().estado

export function arrancar() {
  const a = elAlmacen()
  const oculta = () => { if (document.visibilityState === 'hidden') a.sincronizar({ salida: true }); else a.refrescar().then(() => a.sincronizar()) }
  const vuelve = () => a.refrescar().then(() => a.sincronizar())
  const seVa = () => { if (esLocal()) return; a.sync = 'sin-conexion'; a.avisar() }
  const pre = opciones.prefijo ?? ''
  const otra = (e) => { if (e.key === null || e.key.startsWith(pre + 'zancada:')) a.otraPestana(e.key && e.key.slice(pre.length)) }
  const salir = () => a.sincronizar({ salida: true })
  document.addEventListener('visibilitychange', oculta)
  window.addEventListener('online', vuelve)
  window.addEventListener('offline', seVa)
  window.addEventListener('storage', otra)
  window.addEventListener('pagehide', salir)
  a.iniciar()
  const parar = opciones.alArrancar?.(a)
  return () => {
    parar?.()
    document.removeEventListener('visibilitychange', oculta)
    window.removeEventListener('online', vuelve)
    window.removeEventListener('offline', seVa)
    window.removeEventListener('storage', otra)
    window.removeEventListener('pagehide', salir)
  }
}

// ---------- Avisos con «Deshacer» ----------
function valorCompartido(inicial) {
  let v = inicial
  const oyentes = new Set()
  return {
    leer: () => v,
    poner: (x) => { v = x; for (const f of oyentes) f() },
    suscribir: (f) => { oyentes.add(f); return () => oyentes.delete(f) },
  }
}
const aviso = valorCompartido(null)
let tiempoAviso
export const useAviso = () => useSyncExternalStore(aviso.suscribir, aviso.leer, () => null)
export function avisar(texto, { deshacer, error = false } = {}) {
  clearTimeout(tiempoAviso)
  aviso.poner({ texto, error, deshacer })
  tiempoAviso = setTimeout(() => aviso.poner(null), deshacer || error ? 8000 : 3000)
}
export const cerrarAviso = () => { clearTimeout(tiempoAviso); aviso.poner(null) }

/** Guarda fichas como un único cambio. Con `mensaje` enseña el aviso con «Deshacer». */
export function guardar(fichas, mensaje, { deshacer = true } = {}) {
  const a = elAlmacen()
  try {
    const hecho = a.aplicar(fichas)
    if (mensaje) avisar(mensaje, { deshacer: hecho && deshacer ? () => { a.deshacer(hecho); avisar('Cambio deshecho') } : undefined })
    return true
  } catch (e) {
    avisar('No se guardó. ' + e.message, { error: true })
    return false
  }
}
export const estadoActual = () => elAlmacen().leer().estado
/** Edita siempre sobre lo último guardado, nunca sobre una copia vieja de la pantalla. */
export function editarFicha(tipo, id, cambio, mensaje) {
  const dato = estadoActual().fichas.get(tipo + '/' + id)
  if (!dato) return false
  return guardar([{ tipo, id, dato: cambio(dato) }], mensaje)
}

// ---------- Rutas en el fragmento (#/…): el botón «atrás» del móvil funciona ----------
const oirRuta = (f) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f) }
export const useRuta = () => {
  const h = useSyncExternalStore(oirRuta, () => window.location.hash, () => '')
  const p = h.replace(/^#\/?/, '').split('/').map(decodeURIComponent)
  return p[0] ? p : ['hoy']
}
export const enlace = (...p) => '#/' + p.map(encodeURIComponent).join('/')
// Cada entrada del historial recuerda su profundidad: «Volver» nunca saca al usuario de la aplicación.
let profundidad = 0
const anotar = () => {
  const z = window.history.state?.z
  if (z === undefined) window.history.replaceState({ ...window.history.state, z: ++profundidad }, '')
  else profundidad = z
}
export function vigilarRuta() {
  window.history.replaceState({ ...window.history.state, z: window.history.state?.z ?? 0 }, '')
  profundidad = window.history.state.z
  window.addEventListener('hashchange', anotar)
  return () => window.removeEventListener('hashchange', anotar)
}
export const ir = (...p) => { window.location.hash = enlace(...p) }
export const cambiarRuta = (...p) => { window.history.replaceState(window.history.state, '', enlace(...p)); window.dispatchEvent(new HashChangeEvent('hashchange')) }
export const volver = (...alternativa) => { if (window.history.state?.z > 0) window.history.back(); else cambiarRuta(...alternativa) }

// ---------- Reloj y borradores ----------
const latidos = new Map()
function latido(ms) {
  if (!latidos.has(ms)) {
    const v = valorCompartido(Date.now())
    let t, n = 0
    const tic = () => v.poner(Date.now())
    latidos.set(ms, {
      leer: v.leer,
      suscribir: (f) => {
        const quitar = v.suscribir(f)
        if (!n++) { t = setInterval(tic, ms); document.addEventListener('visibilitychange', tic); queueMicrotask(tic) }
        return () => { quitar(); if (!--n) { clearInterval(t); document.removeEventListener('visibilitychange', tic) } }
      },
    })
  }
  return latidos.get(ms)
}
export const useAhora = (ms = 1000) => { const l = latido(ms); return useSyncExternalStore(l.suscribir, l.leer, () => 0) }

const leerLocal = (k) => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }
export const escribirLocal = (k, v) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)) } catch {} }
/** Formulario que se guarda en el dispositivo a cada tecla y se recupera si la página se cierra. */
export function useBorrador(nombre, inicial) {
  const k = 'zancada:borrador:' + nombre
  const [{ valor, recuperado }, poner] = useState(() => {
    const b = leerLocal(k)
    return b ? { valor: { ...inicial, ...b }, recuperado: true } : { valor: inicial, recuperado: false }
  })
  const cambiar = useCallback((c) => poner((x) => {
    const valor = { ...x.valor, ...c }
    escribirLocal(k, valor)
    return { ...x, valor }
  }), [k])
  const limpiar = useCallback(() => escribirLocal(k, null), [k])
  const descartar = () => { limpiar(); poner({ valor: inicial, recuperado: false }) }
  return { valor, cambiar, limpiar, recuperado, descartar }
}
export { leerLocal, valorCompartido }
