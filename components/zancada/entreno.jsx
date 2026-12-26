'use client'
import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, BedDouble, Check, ChevronRight, Copy, Dumbbell, Flag, ListChecks, ListPlus, Minus, NotebookPen, Pause, Pencil, Play, Plus, Repeat, SkipForward, Timer, Trash2, Trophy, Undo2, X } from 'lucide-react'
import { anterior, bloqueNuevo, crearSesion, faltaEnSerie, mover, rutinaDesdeSesion, serieNueva, sesionActiva, sustituir, tieneSeries } from '@/lib/zancada/acciones.mjs'
import { BANDAS, CARGAS, usaKg } from '@/lib/zancada/catalogo.mjs'
import { fechaCorta, fechaLarga, hora, hoy, num, plural, reloj } from '@/lib/zancada/fechas.mjs'
import { historial, recomendar, recordsDeSesion, resumen, siguientePeso } from '@/lib/zancada/fuerza.mjs'
import { SENSACIONES } from '@/lib/zancada/modelo.mjs'
import { avisar, cambiarRuta, cerrarAviso, editarFicha, estadoActual, guardar, ir, suave, useAhora, useDiario } from './contexto'
import { ajustarDescanso, empezarDescanso, pausarDescanso, saltarDescanso, useDescanso } from './descanso'
import { ElegirEjercicio, MenuEjercicio, nombreDe } from './ejercicios'
import { Acciones, Ajustador, Cabecera, Campo, Confirmar, Dato, Hoja, Interruptor, Menu, Numero, Segmentos, Texto, Vacio } from './ui'

// ---------- Empezar ----------
export function empezar(opciones = {}) {
  const e = estadoActual(), ya = sesionActiva(e)
  if (ya) return ir('entreno', ya.id)
  const s = crearSesion(e, opciones)
  if (guardar([{ tipo: 'sesion', id: s.id, dato: s }])) ir('entreno', s.id)
}
/** Si ya se entrenó hoy, pregunta antes: abrir lo registrado o empezar otra sesión con su propia hora. */
export function useEmpezar() {
  const [pregunta, preguntar] = useState(null)
  const estado = useDiario()
  const lanzar = (opciones = {}) => {
    const e = estadoActual()
    if (!sesionActiva(e) && e.sesiones.some((s) => s.fecha === hoy() && s.estado === 'hecha')) preguntar(opciones)
    else empezar(opciones)
  }
  const dialogo = pregunta && <Hoja titulo="Ya has entrenado hoy" onCerrar={() => preguntar(null)}><Acciones alElegir={() => preguntar(null)} acciones={[
    ...estado.sesiones.filter((s) => s.fecha === hoy() && s.estado === 'hecha').map((s) => ({ Icono: Pencil, texto: 'Abrir ' + tituloSesion(estado, s) + (s.inicio ? ' · ' + hora(s.inicio) : ''), detalle: 'Añade o corrige series en ese registro', hacer: () => ir('sesion', s.id) })),
    { Icono: Plus, texto: 'Empezar otra sesión', detalle: 'Se guarda aparte, con su propia hora', hacer: () => empezar(pregunta) },
  ]} /></Hoja>
  return [lanzar, dialogo]
}
export const tituloSesion = (estado, s) => s.titulo || [...new Set(s.ejercicios.map((b) => estado.ejercicios.get(b.ejercicioId)?.grupo).filter(Boolean))].slice(0, 3).join(', ') || 'Entrenamiento'
export const duracion = (seg) => (seg >= 3600 ? `${Math.floor(seg / 3600)} h ${Math.floor((seg % 3600) / 60)} min` : `${Math.floor(seg / 60)} min`)

const corto = (s, carga) => !s ? '—' : carga === 'tiempo' ? reloj(s.seg ?? 0) : usaKg(carga) ? `${num(s.kg ?? 0)}×${s.reps}` : carga === 'banda' && s.banda ? `${s.banda.replace('Muy ', 'M. ')} ×${s.reps}` : `${s.reps}`

// Las barras fijas quedan fuera del cálculo gracias a `scroll-padding` en la hoja de estilos.
const llevarA = (el, block) => el?.scrollIntoView({ block, behavior: suave() })
const irAPendiente = () => llevarA(document.querySelector('.serie.foco')?.closest('.grupo-serie') ?? document.querySelector('.bloque'), 'center')

// ---------- Pantalla de sesión: en curso o ya terminada ----------
export function Entreno({ id }) {
  const estado = useDiario()
  const sesion = estado.sesiones.find((s) => s.id === id)
  const [elegida, elegir] = useState(null) // serie con los botones +/−
  const [error, setError] = useState(null)
  const [hoja, abrir] = useState(null)
  const toque = useRef({}), seguir = useRef(false)
  // Al marcar una serie, la siguiente entra sola en pantalla si no se veía.
  useEffect(() => { if (seguir.current) { seguir.current = false; llevarA(document.querySelector('.serie.foco')?.closest('.grupo-serie'), 'nearest') } }, [elegida])
  if (!sesion) return <><Cabecera titulo="Entrenamiento" atras={['hoy']} /><Vacio Icono={Dumbbell} titulo="Este registro ya no existe"><p>Puede que lo hayas borrado desde otra pestaña.</p></Vacio></>
  const activa = sesion.estado === 'activa'
  const r = resumen(sesion)
  const editar = (f, mensaje) => editarFicha('sesion', id, f, mensaje)
  const enBloque = (bid, f, mensaje) => editar((s) => ({ ...s, ejercicios: s.ejercicios.map((b) => (b.id === bid ? f(b) : b)) }), mensaje)
  const enSerie = (bid, sid, c) => enBloque(bid, (b) => ({ ...b, series: b.series.map((x) => (x.id === sid ? { ...x, ...c } : x)) }))
  const porHacer = sesion.ejercicios.filter((b) => !b.saltado).flatMap((b) => b.series)
  const pendiente = porHacer.find((s) => !s.hecha)
  const foco = elegida ?? (activa ? pendiente?.id : null)

  const marcar = (b, s, ev) => {
    if (ev.timeStamp - (toque.current[s.id] ?? -1000) < 450) return // un doble toque no la marca y desmarca
    if (s.hecha) { toque.current[s.id] = ev.timeStamp; enSerie(b.id, s.id, { hecha: false }); return }
    const falta = faltaEnSerie(s, b.carga)
    if (falta) { setError({ id: s.id, texto: falta }); elegir(s.id); return }
    toque.current[s.id] = ev.timeStamp // solo cuenta un toque que cambia algo
    setError(null); cerrarAviso()
    const siguiente = activa ? porHacer.slice(porHacer.findIndex((x) => x.id === s.id) + 1).find((x) => !x.hecha) : null
    seguir.current = !!siguiente; elegir(siguiente?.id ?? null)
    enSerie(b.id, s.id, { hecha: true })
    if (activa) empezarDescanso(b.descanso, nombreDe(estado, b.ejercicioId), id)
  }
  const anadir = (e) => { abrir(null); editar((s) => ({ ...s, ejercicios: [...s.ejercicios, bloqueNuevo(estadoActual(), e, {}, s)] }), `«${e.nombre}» añadido`) }

  return <div className="entreno">
    <div className="barra-entreno">
      <Cabecera titulo={tituloSesion(estado, sesion)} atras={activa ? ['hoy'] : ['calendario', sesion.fecha]} sub={activa ? <Cronometro sesion={sesion} /> : fechaLarga(sesion.fecha) + (sesion.inicio ? ' · ' + hora(sesion.inicio) : '')}>
        <Menu titulo="Entrenamiento" acciones={[
          { Icono: Pencil, texto: 'Editar datos', detalle: 'Nombre, fecha, hora y duración', hacer: () => abrir({ tipo: 'datos' }) },
          { Icono: ListPlus, texto: 'Convertir en rutina', inactiva: !sesion.ejercicios.length, hacer: () => abrir({ tipo: 'rutina' }) },
          !activa && { Icono: Flag, texto: 'Ver resumen', hacer: () => ir('resumen', id) },
          { Icono: Trash2, texto: activa ? 'Descartar entrenamiento' : 'Borrar este entrenamiento', detalle: plural(sesion.ejercicios.length, 'ejercicio') + ' y ' + plural(r.marcadas, 'serie hecha', 'series hechas'), peligro: true, hacer: () => abrir({ tipo: 'borrar' }) },
        ]} />
        {activa && <button className="primario" onClick={() => abrir({ tipo: 'terminar' })}>Terminar</button>}
      </Cabecera>
      <div className="avance"><span>{r.marcadas} de {plural(r.total, 'serie')}</span><progress value={r.marcadas} max={Math.max(1, r.total)} aria-label="Progreso del entrenamiento" />{sesion.ejercicios.length > 1 && <button className="enlace" aria-haspopup="dialog" onClick={() => abrir({ tipo: 'indice' })}><ListChecks />Ejercicios</button>}</div>
    </div>

    {sesion.ejercicios.map((b, i) => <Bloque key={b.id} {...{ estado, sesion, b, i, foco, error, activa, marcar, enBloque, enSerie, editar, abrir }} elegir={(x) => { elegir(x); setError(null) }} />)}
    {!sesion.ejercicios.length && <Vacio Icono={Dumbbell} titulo="Sin ejercicios todavía"><p>Añade el primero. Verás lo que hiciste la última vez.</p></Vacio>}
    <button className="secundario ancho" onClick={() => abrir({ tipo: 'anadir' })}><Plus />Añadir ejercicio</button>
    <Campo etiqueta="Notas del entrenamiento"><Texto varias largo={2000} valor={sesion.nota} placeholder="¿Cómo ha ido?" onCambio={(nota) => editar((s) => ({ ...s, nota }))} /></Campo>

    {hoja?.tipo === 'indice' && <Hoja titulo="Ir a un ejercicio" onCerrar={() => abrir(null)}><Acciones acciones={sesion.ejercicios.map((b, i) => {
      const hechas = b.series.filter((s) => s.hecha).length
      return { clave: b.id, Icono: b.saltado ? SkipForward : hechas === b.series.length ? Check : Dumbbell, texto: nombreDe(estado, b.ejercicioId), detalle: b.saltado ? 'Saltado hoy' : `${hechas} de ${plural(b.series.length, 'serie')}`, hacer: () => { abrir(null); requestAnimationFrame(() => { const h2 = document.querySelectorAll('.bloque')[i]?.querySelector('h2'); if (h2) { h2.tabIndex = -1; h2.focus({ preventScroll: true }); llevarA(h2.closest('.bloque'), 'start') } }) } }
    })} /></Hoja>}
    {hoja?.tipo === 'anadir' && <ElegirEjercicio onElegir={anadir} onCerrar={() => abrir(null)} />}
    {hoja?.tipo === 'sustituir' && <ElegirEjercicio titulo="Sustituir por…" grupo={estado.ejercicios.get(hoja.b.ejercicioId)?.grupo} onCerrar={() => abrir(null)} onElegir={(e) => { abrir(null); editar((s) => sustituir(estadoActual(), s, hoja.b.id, e), `Sustituido por «${e.nombre}»`) }} />}
    {hoja?.tipo === 'serie' && <HojaSerie {...{ sesion, enSerie, enBloque }} bid={hoja.b} sid={hoja.s} onCerrar={() => abrir(null)} />}
    {hoja?.tipo === 'ajustes' && <HojaBloque {...{ estado, sesion, enBloque }} bid={hoja.b} onCerrar={() => abrir(null)} />}
    {hoja?.tipo === 'datos' && <DatosSesion {...{ sesion, editar }} onCerrar={() => abrir(null)} />}
    {hoja?.tipo === 'rutina' && <ARutina sesion={sesion} onCerrar={() => abrir(null)} />}
    {hoja?.tipo === 'terminar' && <Terminar {...{ sesion, r }} onCerrar={() => abrir(null)} onDescartar={() => abrir({ tipo: 'borrar' })} />}
    {hoja?.tipo === 'borrar' && <Confirmar titulo={activa ? 'Descartar entrenamiento' : 'Borrar entrenamiento'} boton={activa ? 'Descartar' : 'Borrar'} onNo={() => abrir(null)} onSi={() => { if (guardar([{ tipo: 'sesion', id, dato: null }], 'Entrenamiento borrado')) { saltarDescanso(); cambiarRuta('hoy') } }}>
      <p>Se borra el registro completo del {fechaCorta(sesion.fecha, true)}: {plural(sesion.ejercicios.length, 'ejercicio')} y {plural(r.marcadas, 'serie hecha', 'series hechas')}. Tus rutinas y tus ejercicios no cambian.</p></Confirmar>}
  </div>
}

function Cronometro({ sesion }) {
  const ahora = useAhora(1000)
  return <span className="crono"><Timer />{reloj(Math.max(0, ahora - sesion.inicio) / 1000)}</span>
}

function Bloque({ estado, sesion, b, i, foco, elegir, error, activa, marcar, enBloque, enSerie, editar, abrir }) {
  const e = estado.ejercicios.get(b.ejercicioId)
  const nombre = nombreDe(estado, b.ejercicioId)
  const previo = anterior(estado, b.ejercicioId, b.carga, sesion)
  const consejo = activa && e ? recomendar(historial(estado.sesiones, b.ejercicioId, { hastaSesion: sesion }), e, sesion.fecha) : null
  const kg = usaKg(b.carga), banda = b.carga === 'banda', tiempo = b.carga === 'tiempo'
  const hechas = b.series.filter((s) => s.hecha).length
  let n = 0
  const filas = b.series.map((s) => ({ s, n: s.tipo === 'calentamiento' ? 'C' : ++n }))
  const quitar = () => {
    const ultimo = !activa && sesion.ejercicios.length === 1
    if (ultimo) { if (guardar([{ tipo: 'sesion', id: sesion.id, dato: null }], 'Registro borrado')) cambiarRuta('calendario', sesion.fecha) }
    else editar((s) => ({ ...s, ejercicios: s.ejercicios.filter((x) => x.id !== b.id) }), activa ? `«${nombre}» quitado de este entrenamiento` : `Registro de «${nombre}» borrado`)
  }
  const mueve = (d) => editar((s) => ({ ...s, ejercicios: mover(s.ejercicios, s.ejercicios.findIndex((x) => x.id === b.id), d) }))
  const propias = [
    b.saltado ? { Icono: Undo2, texto: 'Retomar ejercicio', hacer: () => enBloque(b.id, (x) => ({ ...x, saltado: false })) }
      : { Icono: SkipForward, texto: 'Saltar hoy', detalle: 'Sus series pendientes no cuentan', hacer: () => enBloque(b.id, (x) => ({ ...x, saltado: true }), `«${nombre}» saltado`) },
    { Icono: Repeat, texto: 'Sustituir', detalle: hechas ? 'Las series hechas se conservan' : undefined, hacer: () => abrir({ tipo: 'sustituir', b }) },
    { Icono: NotebookPen, texto: 'Descanso, rango y notas', hacer: () => abrir({ tipo: 'ajustes', b: b.id }) },
    { Icono: ArrowUp, texto: 'Subir', inactiva: !i, hacer: () => mueve(-1) },
    { Icono: ArrowDown, texto: 'Bajar', inactiva: i === sesion.ejercicios.length - 1, hacer: () => mueve(1) },
    { Icono: X, texto: activa ? 'Quitar de este entrenamiento' : 'Borrar este registro', detalle: (hechas ? plural(hechas, 'serie hecha', 'series hechas') + '. ' : '') + 'Los demás ejercicios no cambian', peligro: true, hacer: quitar },
  ]
  return <section className={'bloque' + (b.saltado ? ' saltado' : '')} aria-label={nombre}>
    <div className="linea"><div><h2>{nombre}</h2>
      <small>{b.min}–{b.max} {tiempo ? 'segundos' : 'reps'}{b.descanso ? ' · Descanso ' + reloj(b.descanso) : ''}{previo ? ' · Última vez ' + fechaCorta(previo.fecha) : ''}</small></div>
      {e ? <MenuEjercicio ejercicio={e} antes={propias} /> : <Menu titulo={nombre} acciones={propias} />}</div>
    {b.saltado ? <p className="nota">Saltado hoy{hechas ? `, con ${plural(hechas, 'serie hecha', 'series hechas')}` : ''}. <button className="enlace" onClick={() => enBloque(b.id, (x) => ({ ...x, saltado: false }))}>Retomar</button></p> : <>
      {consejo && previo && <p className="consejo"><b>{consejo.titulo}.</b> {consejo.falta[0] ?? consejo.motivo}</p>}
      {b.nota && <p className="nota">{b.nota}</p>}
      <div className={'series ' + (kg || banda ? '' : 'sin-kg')}>
        <div className="serie titulos" aria-hidden="true"><span>Serie</span><span>Anterior</span>{(kg || banda) && <span>{banda ? 'Banda' : b.carga === 'mancuerna' ? 'kg/mano' : b.carga === 'asistencia' ? 'Ayuda kg' : b.carga === 'lastre' ? 'Lastre kg' : 'kg'}</span>}<span>{tiempo ? 'Seg.' : 'Reps'}</span><span>Hecha</span></div>
        {filas.map(({ s, n }) => {
          const p = s.tipo === 'calentamiento' ? null : previo?.series[n - 1]
          const que = `serie ${n === 'C' ? 'de calentamiento' : n} de ${nombre}`
          const u = tiempo ? 'seg' : 'reps'
          const pone = (c) => enSerie(b.id, s.id, c)
          const paso = (d) => {
            const v = s.kg ?? 0
            const sube = d > 0 !== (b.carga === 'asistencia')
            const otro = sube ? siguientePeso(v, e ?? { pesos: [] }, b.carga) : bajar(v, e, b.carga)
            pone({ kg: otro ?? v })
          }
          const suma = (d) => pone({ [u]: Math.max(1, (s[u] ?? (tiempo ? 0 : b.min - d)) + d) })
          return <div className="grupo-serie" role="group" aria-label={(s.tipo === 'calentamiento' ? 'Calentamiento' : 'Serie ' + n) + (s.hecha ? ', hecha' : '')} key={s.id}>
            <div className={'serie' + (s.hecha ? ' hecha' : '') + (foco === s.id ? ' foco' : '')}>
              <span><button className={'num-serie ' + s.tipo} aria-label={'Opciones de la ' + que + (s.dolor ? ', con dolor' : '')} onClick={() => abrir({ tipo: 'serie', b: b.id, s: s.id })}>{n}{s.dolor && <i title="Con dolor">!</i>}</button></span>
              <span className="previa"><span className="oculto">Anterior: </span>{p ? corto(p, b.carga) : <><span aria-hidden="true">—</span><span className="oculto">sin datos</span></>}</span>
              {kg && <span><Numero aria-label={'Kilos, ' + que} valor={s.kg} max={2000} onFocus={() => elegir(s.id)} onCambio={(x) => (x !== null || !s.hecha) && pone({ kg: x })} /></span>}
              {banda && <span><select aria-label={'Banda, ' + que} value={s.banda ?? ''} onChange={(ev) => pone({ banda: ev.target.value || null })}><option value="">—</option>{BANDAS.map((x) => <option key={x}>{x}</option>)}</select></span>}
              <span><Numero entero min={1} max={9999} aria-label={(tiempo ? 'Segundos, ' : 'Repeticiones, ') + que} placeholder={`${b.min}–${b.max}`} valor={s[u]} onFocus={() => elegir(s.id)} onCambio={(x) => (x !== null || !s.hecha) && pone({ [u]: x })} /></span>
              <span><button className="marca" aria-pressed={s.hecha} aria-label={(s.hecha ? 'Desmarcar ' : 'Marcar como hecha la ') + que} onClick={(ev) => marcar(b, s, ev)}><Check /></button></span>
            </div>
            {error?.id === s.id && <p role="alert">{error.texto}</p>}
            {foco === s.id && <div className="ajustes-serie">
              {kg && <div className="ajustador"><button aria-label="Bajar peso" onClick={() => paso(-1)}><Minus /></button><span>kg</span><button aria-label="Subir peso" onClick={() => paso(1)}><Plus /></button></div>}
              <div className="ajustador"><button aria-label={tiempo ? 'Restar 5 segundos' : 'Restar una repetición'} onClick={() => suma(tiempo ? -5 : -1)}><Minus /></button><span>{tiempo ? 'seg.' : 'reps'}</span><button aria-label={tiempo ? 'Sumar 5 segundos' : 'Sumar una repetición'} onClick={() => suma(tiempo ? 5 : 1)}><Plus /></button></div>
            </div>}
            {s.rir !== null && <small className="rir">Reps en reserva: {s.rir}</small>}
          </div>
        })}
      </div>
      <div className="pie-bloque">
        <button className="enlace" onClick={() => enBloque(b.id, (x) => ({ ...x, series: [...x.series, copiaSerie(x.series.at(-1))] }))}><Plus />Añadir serie</button>
        {hechas > 0 && <label className="sensacion"><span className="oculto">¿Cómo terminaste {nombre}?</span><select value={b.sensacion} onChange={(ev) => { const sensacion = ev.target.value; enBloque(b.id, (x) => ({ ...x, sensacion })) }}>{SENSACIONES.map((x) => <option key={x} value={x}>{x === 'Sin indicar' ? '¿Cómo terminaste?' : x === 'Con margen' ? 'Con margen (2 reps más)' : x}</option>)}</select></label>}
      </div></>}
  </section>
}
/** Misma carga y repeticiones, pero pendiente y con identificador propio. */
const copiaSerie = (s) => ({ ...serieNueva(), ...(s && { tipo: s.tipo, kg: s.kg, reps: s.reps, seg: s.seg, banda: s.banda }) })
function bajar(kg, e, carga) {
  const ayuda = carga === 'asistencia'
  if (e?.pesos.length) {
    const xs = e.pesos.filter((p) => (ayuda ? p > kg : p < kg))
    return xs.length ? (ayuda ? Math.min(...xs) : Math.max(...xs)) : kg
  }
  const paso = e?.paso ?? CARGAS[carga].paso
  return Math.max(0, Math.round((kg + (ayuda ? paso : -paso)) * 100) / 100)
}

function HojaSerie({ sesion, bid, sid, enSerie, enBloque, onCerrar }) {
  const b = sesion.ejercicios.find((x) => x.id === bid), i = b?.series.findIndex((x) => x.id === sid) ?? -1
  if (i < 0) return null
  const s = b.series[i], pon = (c) => enSerie(bid, sid, c)
  const series = (f, m) => enBloque(bid, (x) => ({ ...x, series: f(x.series) }), m)
  return <Hoja titulo={'Serie ' + (i + 1)} onCerrar={onCerrar}>
    <Segmentos etiqueta="Tipo de serie" valor={s.tipo} onCambio={(tipo) => pon({ tipo })} opciones={[['efectiva', 'Efectiva'], ['calentamiento', 'Calentamiento']]} />
    <div className="campo"><span>Repeticiones en reserva (opcional)</span><div className="chips" role="group" aria-label="Repeticiones en reserva">{[null, 0, 1, 2, 3, 4, 5].map((r) => <button key={String(r)} aria-pressed={s.rir === r} onClick={() => pon({ rir: r })}>{r === null ? 'Sin anotar' : r === 5 ? '5 o más' : r}</button>)}</div></div>
    <Interruptor etiqueta="Sentí dolor" detalle="No se propondrá subir la carga" valor={s.dolor} onCambio={(dolor) => pon({ dolor })} />
    <Acciones acciones={[
      { Icono: Copy, texto: 'Duplicar serie', hacer: () => { series((xs) => { const j = xs.findIndex((x) => x.id === sid); return [...xs.slice(0, j + 1), copiaSerie(xs[j]), ...xs.slice(j + 1)] }); onCerrar() } },
      { Icono: ArrowUp, texto: 'Subir', inactiva: !i, hacer: () => series((xs) => mover(xs, xs.findIndex((x) => x.id === sid), -1)) },
      { Icono: ArrowDown, texto: 'Bajar', inactiva: i === b.series.length - 1, hacer: () => series((xs) => mover(xs, xs.findIndex((x) => x.id === sid), 1)) },
      { Icono: Trash2, texto: 'Borrar esta serie', detalle: 'Las demás series no cambian', peligro: true, hacer: () => { onCerrar(); series((xs) => xs.filter((x) => x.id !== sid), 'Serie borrada') } },
    ]} />
  </Hoja>
}

function HojaBloque({ estado, sesion, bid, enBloque, onCerrar }) {
  const b = sesion.ejercicios.find((x) => x.id === bid)
  if (!b) return null
  const pon = (c) => enBloque(bid, (x) => ({ ...x, ...c }))
  const u = b.carga === 'tiempo' ? 'segundos' : 'reps'
  return <Hoja titulo={nombreDe(estado, b.ejercicioId)} onCerrar={onCerrar}>
    <Ajustador etiqueta="Descanso" valor={b.descanso} paso={15} max={1800} entero unidad={reloj(b.descanso) + ' min, solo en esta sesión'} onCambio={(descanso) => pon({ descanso })} />
    <div className="dos"><Ajustador etiqueta={'Mínimo de ' + u} valor={b.min} min={1} entero onCambio={(min) => pon({ min, max: Math.max(min, b.max) })} /><Ajustador etiqueta={'Máximo de ' + u} valor={b.max} min={1} entero onCambio={(max) => pon({ max, min: Math.min(max, b.min) })} /></div>
    <Campo etiqueta="Tipo de carga usado" ayuda="Cámbialo si hoy usaste otro equipo. Solo se compara con series del mismo tipo."><select value={b.carga} onChange={(ev) => {
      const carga = ev.target.value
      if ((carga === 'tiempo') !== (b.carga === 'tiempo') && b.series.some((s) => s.hecha)) return avisar('Desmarca las series hechas antes de cambiar entre repeticiones y tiempo.', { error: true })
      pon({ carga })
    }}>{Object.entries(CARGAS).map(([k, c]) => <option key={k} value={k}>{c.nombre}</option>)}</select></Campo>
    <Campo etiqueta="Notas del ejercicio"><Texto valor={b.nota} placeholder="Ajuste del banco, material…" onCambio={(nota) => pon({ nota })} /></Campo>
  </Hoja>
}

function DatosSesion({ sesion, editar, onCerrar }) {
  const activa = sesion.estado === 'activa'
  const hhmm = sesion.inicio ? new Date(sesion.inicio).toTimeString().slice(0, 5) : ''
  const min = sesion.inicio && sesion.fin ? Math.round((sesion.fin - sesion.inicio) / 60000) : null
  const pon = (fecha, h, m) => editar((s) => {
    if (!h) return { ...s, fecha, inicio: null, fin: null }
    const inicio = +new Date(`${fecha}T${h}:00`)
    return { ...s, fecha, inicio, fin: activa ? null : inicio + (m ?? 0) * 60000 }
  })
  return <Hoja titulo="Datos del entrenamiento" onCerrar={onCerrar}>
    <Campo etiqueta="Nombre"><Texto largo={70} valor={sesion.titulo} placeholder="Ej. Torso A" onCambio={(titulo) => editar((s) => ({ ...s, titulo }))} /></Campo>
    <Campo etiqueta="Fecha"><input type="date" required min="2000-01-01" max={hoy()} value={sesion.fecha} onChange={(e) => e.target.value && e.target.value <= hoy() && pon(e.target.value, hhmm, min)} /></Campo>
    <div className="dos"><Campo etiqueta="Hora de inicio"><input type="time" required={activa} value={hhmm} onChange={(e) => (e.target.value || !activa) && pon(sesion.fecha, e.target.value, min)} /></Campo>
      {!activa && <Campo etiqueta="Duración (min)" ayuda={hhmm ? undefined : 'Indica antes la hora'}><Numero entero max={1440} disabled={!hhmm} valor={min} onCambio={(m) => pon(sesion.fecha, hhmm, m)} /></Campo>}</div>
  </Hoja>
}

export function ARutina({ sesion, onCerrar }) {
  const estado = useDiario()
  const [nombre, setNombre] = useState(sesion.titulo || tituloSesion(estado, sesion))
  return <Hoja titulo="Convertir en rutina" onCerrar={onCerrar}><form onSubmit={(e) => { e.preventDefault(); const r = rutinaDesdeSesion(estado, sesion, nombre.trim()); if (guardar([{ tipo: 'rutina', id: r.id, dato: r }], 'Rutina creada')) { onCerrar(); ir('rutinas', r.id) } }}>
    <p>Se copian los ejercicios, el número de series, el rango y el descanso. El registro no cambia.</p>
    <Campo etiqueta="Nombre de la rutina"><input type="text" required maxLength={70} value={nombre} onChange={(e) => setNombre(e.target.value)} /></Campo>
    <button className="primario">Crear rutina</button></form></Hoja>
}

function Terminar({ sesion, r, onCerrar, onDescartar }) {
  const hecho = tieneSeries(sesion)
  const acabar = () => {
    const fin = Math.max(Date.now(), sesion.inicio)
    if (editarFicha('sesion', sesion.id, (s) => ({ ...s, estado: 'hecha', fin }))) { saltarDescanso(); cambiarRuta('resumen', sesion.id) }
  }
  return <Hoja titulo="Terminar entrenamiento" onCerrar={onCerrar}>
    {hecho ? <>{r.pendientes > 0 ? <p>{r.pendientes === 1 ? 'Queda 1 serie pendiente' : `Quedan ${r.pendientes} series pendientes`}. Se guardará como sesión parcial y solo contará lo que has hecho.</p> : <p>Has completado todas las series.</p>}
      <div className="pila"><button className="primario" onClick={acabar}>{r.pendientes ? 'Guardar sesión parcial' : 'Guardar y terminar'}</button><button className="secundario" onClick={onCerrar}>Seguir entrenando</button></div></>
      : <><p>Aún no has marcado ninguna serie como hecha.</p><div className="pila"><button className="primario" onClick={onCerrar}>Seguir entrenando</button><button className="secundario" onClick={onDescartar}>Descartar entrenamiento</button></div></>}
  </Hoja>
}

// ---------- Cierre ----------
export function Resumen({ id }) {
  const estado = useDiario()
  const [rutina, setRutina] = useState(false)
  const s = estado.sesiones.find((x) => x.id === id)
  if (!s) return <><Cabecera titulo="Resumen" atras={['hoy']} /><Vacio titulo="Este registro ya no existe" /></>
  const r = resumen(s), rec = recordsDeSesion(s, estado.sesiones)
  return <>
    <Cabecera titulo={tituloSesion(estado, s)} sub={fechaLarga(s.fecha)} atras={['hoy']} />
    <div className="datos"><Dato nombre="Duración" valor={r.segundos === null ? '—' : duracion(r.segundos)} /><Dato nombre="Ejercicios" valor={r.ejercicios} /><Dato nombre="Series efectivas" valor={r.series} /><Dato nombre="Volumen" valor={num(r.volumen, 0) + ' kg'} detalle="Con mancuernas, por mano" /></div>
    {r.pendientes > 0 && <p className="nota">Sesión parcial: {plural(r.pendientes, 'serie')} sin hacer.</p>}
    <section><h2><Trophy />Récords</h2>{rec.length ? <ul className="records">{rec.map((x, i) => <li key={i}><b>{nombreDe(estado, x.ejercicioId)}</b><span>{x.tipo}: {x.texto} <small>antes {x.antes}</small></span></li>)}</ul> : <p>Sin récords en esta sesión. La primera vez de un ejercicio cuenta como referencia.</p>}</section>
    <Campo etiqueta="Notas"><Texto varias largo={2000} valor={s.nota} placeholder="¿Cómo ha ido?" onCambio={(nota) => editarFicha('sesion', id, (x) => ({ ...x, nota }))} /></Campo>
    <div className="pila"><button className="primario" onClick={() => ir('hoy')}>Volver a Hoy</button><button className="secundario" onClick={() => ir('sesion', id)}><Pencil />Ver y corregir series</button><button className="secundario" onClick={() => setRutina(true)}><ListPlus />Convertir en rutina</button></div>
    {rutina && <ARutina sesion={s} onCerrar={() => setRutina(false)} />}
  </>
}

// ---------- Barra de descanso ----------
export function BarraDescanso({ ruta }) {
  const d = useDescanso(), activa = sesionActiva(useDiario())
  // Fuera del entreno, y si no hay descanso en marcha, queda un acceso directo para volver a él.
  const seguir = activa && ruta[0] !== 'entreno' && ruta[0] !== 'hoy' ? <EnCurso sesion={activa} /> : null
  return <aside aria-label="Entrenamiento en curso"><p className="oculto" role="status">{d?.avisado ? 'Descanso terminado' : ''}</p>{d ? <Cuenta d={d} sinCuenta={seguir} enEntreno={ruta[0] === 'entreno' && ruta[1] === d.sesionId} /> : seguir}</aside>
}
function EnCurso({ sesion }) {
  const estado = useDiario(), r = resumen(sesion)
  return <div className="descanso"><button className="tiempo" onClick={() => ir('entreno', sesion.id)}><Dumbbell /><span><b className="nombre">{tituloSesion(estado, sesion)}</b><small>{r.marcadas} de {plural(r.total, 'serie')}</small></span><span className="seguir">Continuar<ChevronRight /></span></button></div>
}
function Cuenta({ d, sinCuenta, enEntreno }) {
  const ahora = useAhora(250)
  const pausa = d.pausado != null
  const queda = pausa ? d.pausado : d.fin - (ahora || d.fin)
  if (!pausa && queda < -300000) return sinCuenta
  const fin = !pausa && queda <= 0
  return <div className={'descanso' + (fin ? ' fin' : '')} role="timer" aria-label="Descanso">
    <i style={{ width: Math.max(0, Math.min(100, (queda / 1000 / d.total) * 100)) + '%' }} />
    <button className="tiempo" onClick={() => (enEntreno ? irAPendiente() : ir('entreno', d.sesionId))}><BedDouble /><span><b>{fin ? 'A por la siguiente' : reloj(Math.ceil(queda / 1000 - 0.25))}</b><small>{fin ? `Terminó hace ${reloj(-queda / 1000)}` : pausa ? 'En pausa' : 'Descanso'}</small></span></button>
    {!fin && <><button aria-label="Quitar 15 segundos" onClick={() => ajustarDescanso(-15)}>−15</button><button aria-label="Añadir 15 segundos" onClick={() => ajustarDescanso(15)}>+15</button><button aria-label={pausa ? 'Reanudar descanso' : 'Pausar descanso'} onClick={pausarDescanso}>{pausa ? <Play /> : <Pause />}</button></>}
    <button aria-label={fin ? 'Cerrar aviso de descanso' : 'Saltar descanso'} onClick={saltarDescanso}>{fin ? <X /> : <SkipForward />}</button>
  </div>
}
/** Registro a mano de una sesión pasada: se crea al elegir el primer ejercicio, nunca vacía. */
export function RegistrarFuerza({ fecha, onCerrar }) {
  return <ElegirEjercicio titulo={'Registrar fuerza · ' + fechaCorta(fecha)} onCerrar={onCerrar} onElegir={(e) => {
    const s = crearSesion(estadoActual(), { fecha, activa: false, ejercicioIds: [e.id] })
    onCerrar()
    if (guardar([{ tipo: 'sesion', id: s.id, dato: s }])) ir('sesion', s.id)
  }} />
}
