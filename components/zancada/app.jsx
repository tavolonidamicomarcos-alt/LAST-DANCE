'use client'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { CalendarDays, ChartNoAxesCombined, CircleCheck, ClipboardList, CloudOff, House, Menu as MenuIcono, RefreshCw, TriangleAlert, X } from 'lucide-react'
import { alturaGuardada, aplicarTamano, arrancar, cerrarAviso, elAlmacen, enlace, esWeb, guardarAltura, laNube, suave, useAviso, useFoto, useRuta, vigilarRuta } from './contexto'
import { Calendario } from './calendario'
import { Choques } from './choques'
import { GestionarEjercicios } from './ejercicios'
import { BarraDescanso, Entreno, Resumen } from './entreno'
import { Hoy } from './hoy'
import { AvisosLocales } from './local'
import { Copia, Mas, Objetivos } from './mas'
import { Ejercicio, Progreso } from './progreso'
import { EditarRutina, Rutinas } from './rutinas'

const NAV = [['hoy', 'Hoy', House], ['rutinas', 'Rutinas', ClipboardList], ['calendario', 'Calendario', CalendarDays], ['progreso', 'Progreso', ChartNoAxesCombined], ['mas', 'Más', MenuIcono]]
const SECCION = { entreno: 'hoy', resumen: 'hoy', sesion: 'calendario', ejercicio: 'progreso' }

function Pantalla({ ruta: [a, b] }) {
  switch (a) {
    case 'entreno': case 'sesion': return <Entreno key={b} id={b} />
    case 'resumen': return <Resumen key={b} id={b} />
    case 'rutinas': return b ? <EditarRutina key={b} id={b} /> : <Rutinas />
    case 'calendario': return <Calendario dia={b} />
    case 'progreso': return <Progreso pestana={b} />
    case 'ejercicio': return <Ejercicio key={b} id={b} />
    case 'mas': return b === 'ejercicios' ? <GestionarEjercicios /> : b === 'objetivos' ? <Objetivos /> : b === 'copia' ? <Copia /> : <Mas />
    default: return <Hoy />
  }
}

const SYNC = {
  guardado: [CircleCheck, 'Guardado'], pendiente: [RefreshCw, 'Pendiente'], 'sin-conexion': [CloudOff, 'Sin conexión'],
  error: [TriangleAlert, 'Sin guardar'], cargando: [RefreshCw, 'Cargando'],
}
function Guardado({ foto }) {
  const [I, t] = SYNC[foto.sync]
  return <a className={'sync ' + foto.sync} href={enlace('mas')}><span className="oculto">Estado del diario: </span><I />{t}{foto.pendientes > 0 && foto.sync !== 'pendiente' ? ` · ${foto.pendientes} pend.` : ''}</a>
}
function Aviso() {
  const a = useAviso()
  return <div className="avisos" aria-live="polite">{a && <div className={'aviso' + (a.error ? ' error' : '')} role={a.error ? 'alert' : undefined}><span>{a.texto}</span>{a.deshacer && <button onClick={a.deshacer}>Deshacer</button>}<button aria-label="Cerrar aviso" onClick={cerrarAviso}><X /></button></div>}</div>
}

export default function App() {
  const foto = useFoto(), ruta = useRuta(), r = ruta.join('/')
  const tema = foto.estado?.ajustes.tema ?? 'auto'
  useEffect(() => { const a = arrancar(), b = vigilarRuta(); return () => { a(); b() } }, [])
  useEffect(() => { 
    if (esWeb() || process.env.NODE_ENV !== 'production' || !navigator.serviceWorker) return
    navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready).then((reg) => {
      const archivos = performance.getEntriesByType('resource').map((x) => new URL(x.name)).filter((u) => u.origin === location.origin && u.pathname.startsWith('/_next/static/')).map((u) => u.pathname)
      reg.active?.postMessage({ archivos: ['/', '/favicon.svg', ...archivos] })
    }).catch(() => {})
  }, [])
  useEffect(() => { const raiz = document.documentElement; if (tema === 'auto') delete raiz.dataset.tema; else raiz.dataset.tema = tema }, [tema])
  useEffect(() => { aplicarTamano() }, [])
  // Al volver atrás se recupera el punto exacto. Al abrir una pantalla nueva se empieza arriba.
  const pantalla = ['calendario', 'progreso'].includes(ruta[0]) ? ruta[0] : r, antes = useRef(null)
  useEffect(() => {
    window.history.scrollRestoration = 'manual'
    window.addEventListener('scroll', guardarAltura, { passive: true })
    return () => window.removeEventListener('scroll', guardarAltura)
  }, [])
  useLayoutEffect(() => { if (foto.listo && !(r.startsWith('calendario') && antes.current === pantalla)) window.scrollTo(0, alturaGuardada()) }, [r, pantalla, foto.listo])
  // Los lectores de pantalla anuncian la pantalla nueva y el teclado sigue desde su título.
  useEffect(() => {
    if (!foto.listo) return
    const h1 = document.querySelector('main h1')
    document.title = (pantalla === 'hoy' ? 'Hoy' : h1?.textContent || 'Mis entrenamientos') + ' · Zancada'
    if (antes.current !== null && antes.current !== pantalla && h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }) }
    antes.current = pantalla
  }, [pantalla, foto.listo])
  // Con el teclado abierto, la barra inferior no debe tapar el campo que se edita.
  useEffect(() => {
    const v = window.visualViewport
    if (!v) return
    const medir = () => {
      const editando = document.activeElement?.matches?.('input:not([type=checkbox]),textarea')
      document.documentElement.toggleAttribute('data-teclado', !!editando && (window.innerHeight - v.height > 140 || v.height < 420))
    }
    v.addEventListener('resize', medir)
    document.addEventListener('focusin', medir)
    document.addEventListener('focusout', medir)
    return () => { v.removeEventListener('resize', medir); document.removeEventListener('focusin', medir); document.removeEventListener('focusout', medir) }
  }, [])
  const activa = SECCION[ruta[0]] ?? ruta[0]
  return <>
    <a className="saltar" href="#contenido" onClick={(e) => { e.preventDefault(); document.getElementById('contenido')?.focus() }}>Saltar al contenido</a>
    <header><div className="ancho-max"><a className="marca-app" href={enlace('hoy')}><svg width="30" height="26" viewBox="0 0 37 32" fill="currentColor" aria-hidden="true"><path d="M1 28 16 4h8L9 28Zm12 0L28 4h8L21 28Zm12 0 6-10 5 10Z" /></svg>Zancada</a><Guardado foto={foto} /></div></header>
    <p className="oculto" role="status">{foto.sync === 'sin-conexion' ? 'Sin conexión. Los cambios se guardan en este dispositivo.' : ''}</p>
    <main id="contenido" data-pantalla={ruta[0]} tabIndex={-1} className="ancho-max">
      {foto.sinDisco && <p className="franja error" role="alert"><TriangleAlert />Este navegador no deja guardar en el dispositivo. No cierres la página hasta ver «Guardado».</p>}
      {foto.sync === 'error' && <div className="franja error" role="alert"><TriangleAlert /><span>{foto.caducada && laNube() ? 'La sesión ha caducado. Lo pendiente sigue en este dispositivo.' : foto.error}</span>{foto.caducada && laNube() ? <button onClick={laNube().entrar}>Volver a entrar</button> : <button onClick={() => (foto.listo ? elAlmacen().reintentar() : elAlmacen().refrescar())}>Reintentar</button>}{foto.rechazado && <button onClick={() => { if (window.confirm('¿Descartar el cambio que no se puede guardar? Se perderá.')) elAlmacen().descartarRechazado() }}>Descartar cambio</button>}</div>}
      {foto.listo && <Choques />}
      {foto.listo && esWeb() && ruta[0] === 'hoy' && <AvisosLocales />}
      {foto.listo ? <Pantalla ruta={ruta} /> : <p className="cargando" role="status">{foto.sync === 'sin-conexion' ? 'Sin conexión. Conéctate una primera vez para cargar tu diario en este dispositivo.' : foto.sync === 'error' ? 'No se pudo cargar tu diario.' : 'Cargando tu diario…'}</p>}
    </main>
    <Aviso />
    {foto.listo && <BarraDescanso ruta={ruta} />}
    <nav aria-label="Principal">{NAV.map(([k, t, I]) => <a key={k} href={enlace(k)} aria-current={activa === k ? 'page' : undefined} onClick={(e) => { if (r === k) { e.preventDefault(); window.scrollTo({ top: 0, behavior: suave() }) } }}><I /><span>{t}</span></a>)}</nav>
  </>
}
