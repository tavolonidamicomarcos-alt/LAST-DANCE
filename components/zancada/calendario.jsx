'use client'
import { useEffect, useRef, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Dumbbell, Footprints, HeartPulse, PersonStanding, Play, Plus } from 'lucide-react'
import { DIAS, diaSemana, fechaCorta, fechaLarga, hora, hoy, lunes, mesDe, nombreMes, num, plural, reloj, sumarDias, sumarMeses } from '@/lib/zancada/fechas.mjs'
import { resumen, textoSerie } from '@/lib/zancada/fuerza.mjs'
import { TIPOS_CARDIO } from '@/lib/zancada/modelo.mjs'
import { cambiarRuta, enlace, ir, useDiario, useRecuerdo } from './contexto'
import { FormCardio, FormPasos } from './cardio'
import { nombreDe } from './ejercicios'
import { RegistrarFuerza, tituloSesion, useEmpezar } from './entreno'
import { Cabecera, Segmentos, Vacio } from './ui'

const camina = (c) => c.type === TIPOS_CARDIO[1]
export function Calendario({ dia: pedido }) {
  const estado = useDiario(), h = hoy()
  const dia = /^\d{4}-\d\d-\d\d$/.test(pedido ?? '') ? pedido : h
  const [ver, setVer] = useRecuerdo('vista', 'mes')
  return <>
    <Cabecera titulo="Calendario">{ver === 'mes' && dia !== h && <button className="secundario" onClick={() => cambiarRuta('calendario', h)}>Ir a hoy</button>}</Cabecera>
    <Segmentos etiqueta="Vista" valor={ver} onCambio={setVer} opciones={[['mes', 'Mes'], ['fuerza', 'Fuerza'], ['cardio', 'Cardio'], ['pasos', 'Pasos']]} />
    {ver === 'mes' ? <Mes {...{ estado, dia, h }} /> : ver === 'fuerza' ? <ListaFuerza estado={estado} /> : ver === 'cardio' ? <ListaCardio estado={estado} /> : <ListaPasos estado={estado} />}
  </>
}

function Mes({ estado, dia, h }) {
  const mes = mesDe(dia), ini = lunes(mes + '-01')
  const [hoja, abrir] = useState(null), [empezar, dialogo] = useEmpezar()
  const dias = Array.from({ length: 42 }, (_, i) => sumarDias(ini, i)).filter((d, i) => i < 35 || mesDe(sumarDias(ini, 35)) === mes)
  const de = (d) => {
    const fuerza = estado.sesiones.filter((s) => s.fecha === d), cardio = estado.cardio.filter((c) => c.date === d)
    const previstas = d >= h ? estado.rutinas.filter((r) => r.dias.includes(diaSemana(d)) && !fuerza.some((s) => s.rutinaId === r.id)) : []
    return { fuerza, cardio, previstas }
  }
  // Con teclado, las flechas recorren los días y el tabulador sale de la rejilla de una vez.
  const rejilla = useRef(null), conFlechas = useRef(false)
  const flechas = (e) => {
    const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
    if (!n) return
    e.preventDefault(); conFlechas.current = true; cambiarRuta('calendario', sumarDias(dia, n))
  }
  useEffect(() => { if (conFlechas.current) { conFlechas.current = false; rejilla.current?.querySelector('[aria-pressed=true]')?.focus() } }, [dia])
  const irMes = (n) => { const m = sumarMeses(mes, n); cambiarRuta('calendario', m === mesDe(h) ? h : m + '-01') }
  const x = de(dia), pasos = estado.pasos.find((p) => p.id === dia)
  const primero = [...estado.sesiones.map((s) => s.fecha), ...estado.cardio.map((c) => c.date)].sort()[0]
  return <>
    <section className="mes"><div className="linea"><button className="redondo" aria-label="Mes anterior" onClick={() => irMes(-1)}><ChevronLeft /></button><h2 aria-live="polite">{nombreMes(mes)}</h2><button className="redondo" aria-label="Mes siguiente" onClick={() => irMes(1)}><ChevronRight /></button></div>
      <div className="rejilla" ref={rejilla} role="group" aria-label="Días del mes" onKeyDown={flechas}>{DIAS.map((d) => <span key={d} aria-hidden="true">{d[0].toUpperCase()}</span>)}
        {dias.map((d) => { const y = de(d), corre = y.cardio.some((c) => !camina(c)), pasea = y.cardio.some(camina)
          const que = [y.fuerza.length && 'fuerza', corre && 'carrera', pasea && 'caminata', y.previstas.length && 'rutina prevista'].filter(Boolean)
          const nada = !que.length && d < h && primero && d >= primero
          return <button key={d} className={(mesDe(d) !== mes ? 'fuera ' : '') + (d === h ? 'hoy' : '')} aria-pressed={d === dia} aria-current={d === h ? 'date' : undefined} tabIndex={d === dia ? 0 : -1} aria-label={`${fechaLarga(d)}: ${que.join(', ') || (nada ? 'descanso' : 'sin actividad')}`} onClick={() => cambiarRuta('calendario', d)}>
            <span>{+d.slice(8)}</span><i>{y.fuerza.length > 0 && <b className="m-f">F</b>}{corre && <b className="m-c">C</b>}{pasea && <b className="m-p">P</b>}{y.previstas.length > 0 && <b className="m-r">R</b>}{nada && <b className="m-d">–</b>}</i></button> })}</div>
      <p className="leyenda"><span><b className="m-f">F</b> Fuerza</span><span><b className="m-c">C</b> Correr</span><span><b className="m-p">P</b> Pasear o caminar</span><span><b className="m-r">R</b> Rutina prevista</span><span><b className="m-d">–</b> Descanso</span></p></section>
    <section><h2 className="mayus">{fechaLarga(dia)}</h2>
      {x.fuerza.map((s) => <a key={s.id} className="fila-enlace" href={enlace(s.estado === 'activa' ? 'entreno' : 'sesion', s.id)}><Dumbbell /><span><b>{tituloSesion(estado, s)}{s.estado === 'activa' ? ' · en curso' : ''}</b><small>{s.inicio ? hora(s.inicio) + ' · ' : ''}{plural(resumen(s).series, 'serie')} · {s.ejercicios.map((b) => nombreDe(estado, b.ejercicioId)).join(', ')}</small></span><ChevronRight /></a>)}
      {x.cardio.map((c) => <FilaCardio key={c.id} c={c} onClick={() => abrir({ c })} />)}
      {x.previstas.map((r) => <div key={r.id} className="fila-enlace"><CalendarDays /><span><b>{r.nombre}</b><small>Rutina prevista · {plural(r.ejercicios.length, 'ejercicio')}</small></span>{dia === h && <button className="secundario" onClick={() => empezar({ rutina: r })}><Play />Empezar</button>}</div>)}
      {!x.fuerza.length && !x.cardio.length && !x.previstas.length && <p>{dia > h ? 'Nada previsto.' : 'Sin entrenamientos. Día de descanso.'}</p>}
      {dia <= h && <><button className="fila-enlace" onClick={() => abrir('pasos')}><Footprints /><span><b>{pasos ? num(pasos.n) + ' pasos' : 'Añadir pasos'}</b><small>Total del móvil. Incluye los de tus carreras y caminatas y no se suma a su distancia.</small></span><ChevronRight /></button>
        <div className="dos"><button className="secundario" onClick={() => abrir('fuerza')}><Plus />Fuerza</button><button className="secundario" onClick={() => abrir('cardio')}><Plus />Cardio</button></div></>}
    </section>
    {hoja === 'pasos' && <FormPasos fecha={dia} onCerrar={() => abrir(null)} />}
    {hoja === 'cardio' && <FormCardio inicial={{ date: dia }} onCerrar={() => abrir(null)} />}
    {hoja === 'fuerza' && <RegistrarFuerza fecha={dia} onCerrar={() => abrir(null)} />}
    {hoja?.c && <FormCardio cardio={hoja.c} onCerrar={() => abrir(null)} />}
    {dialogo}
  </>
}
export const FilaCardio = ({ c, onClick }) => <button className="fila-enlace" onClick={onClick}>{camina(c) ? <PersonStanding /> : <HeartPulse />}<span><b>{c.type} · {num(c.km)} km{c.estimated ? ' (estimada)' : ''}</b><small>{fechaCorta(c.date, true)} · {reloj(c.sec)} · {reloj(c.sec / c.km)} min/km · {num((3600 * c.km) / c.sec)} km/h{c.mood !== 'Sin indicar' ? ' · ' + c.mood : ''}</small></span><ChevronRight /></button>

const useMas = (n = 30) => { const [v, set] = useRecuerdo('cuantas', n); return [v, (total) => total > v && <button className="secundario ancho" onClick={() => set(v + n)}>Ver más ({total - v})</button>] }
function ListaFuerza({ estado }) {
  const [n, mas] = useMas(), ss = estado.sesiones
  return ss.length ? <section>{ss.slice(0, n).map((s) => <button key={s.id} className="fila-enlace" onClick={() => ir(s.estado === 'activa' ? 'entreno' : 'sesion', s.id)}><Dumbbell /><span><b>{tituloSesion(estado, s)}</b><small>{fechaCorta(s.fecha, true)}{s.inicio ? ' · ' + hora(s.inicio) : ''}{s.estado === 'activa' ? ' · en curso' : ''}</small>{s.ejercicios.map((b) => <small key={b.id}>{nombreDe(estado, b.ejercicioId)}: {b.series.filter((x) => x.hecha).map((x) => textoSerie(x, b.carga)).join(' · ') || 'sin hacer'}</small>)}</span><ChevronRight /></button>)}{mas(ss.length)}</section>
    : <Vacio Icono={Dumbbell} titulo="Aún no hay entrenamientos de fuerza"><p>Empieza uno desde Hoy o regístralo en un día del calendario.</p></Vacio>
}
export function ListaCardio({ estado }) {
  const [tipo, setTipo] = useRecuerdo('tipoLista', 'Todos'), [hoja, abrir] = useState(null), [n, mas] = useMas()
  const cs = estado.cardio.filter((c) => tipo === 'Todos' || c.type === tipo)
  return <><div className="linea"><select aria-label="Tipo de sesión" value={tipo} onChange={(e) => setTipo(e.target.value)}>{['Todos', ...TIPOS_CARDIO].map((t) => <option key={t}>{t}</option>)}</select><button className="primario" onClick={() => abrir('nuevo')}><Plus />Registrar</button></div>
    {cs.length ? <section>{cs.slice(0, n).map((c) => <FilaCardio key={c.id} c={c} onClick={() => abrir({ c })} />)}{mas(cs.length)}</section> : <Vacio Icono={HeartPulse} titulo="Aún no hay sesiones en esta selección" />}
    {hoja === 'nuevo' && <FormCardio onCerrar={() => abrir(null)} />}{hoja?.c && <FormCardio cardio={hoja.c} onCerrar={() => abrir(null)} />}</>
}
function ListaPasos({ estado }) {
  const [hoja, abrir] = useState(null), [n, mas] = useMas(60)
  return <><button className="primario ancho" onClick={() => abrir(hoy())}><Plus />Añadir pasos</button>
    {estado.pasos.length ? <section>{estado.pasos.slice(0, n).map((p) => <button key={p.id} className="fila-enlace" onClick={() => abrir(p.id)}><Footprints /><span><b>{num(p.n)} pasos</b><small>{fechaCorta(p.id, true)}{p.n >= estado.objetivos.pasos ? ' · objetivo cumplido ✓' : ''}</small></span><ChevronRight /></button>)}{mas(estado.pasos.length)}</section> : <Vacio Icono={Footprints} titulo="Aún no hay pasos"><p>Anota el total diario de tu móvil o reloj.</p></Vacio>}
    {hoja && <FormPasos fecha={hoja} onCerrar={() => abrir(null)} />}</>
}
