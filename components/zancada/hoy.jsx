'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Dumbbell, Footprints, HeartPulse, Play, Ruler } from 'lucide-react'
import { rutinaPrevista, sesionActiva } from '@/lib/zancada/acciones.mjs'
import { planCardio } from '@/lib/zancada/cardio.mjs'
import { DIAS, diaSemana, fechaCorta, fechaLarga, hora, hoy, lunes, num, plural, reloj, sumarDias } from '@/lib/zancada/fechas.mjs'
import { resumen } from '@/lib/zancada/fuerza.mjs'
import { enlace, ir, useDiario, useRecuerdo } from './contexto'
import { FormCardio, FormCuerpo, FormPasos } from './cardio'
import { nombreDe } from './ejercicios'
import { duracion, tituloSesion, useEmpezar } from './entreno'
import { Acciones, Hoja } from './ui'

export function Hoy() {
  const estado = useDiario()
  const [hoja, abrir] = useState(null), [semana, setSemana] = useRecuerdo('semana', 0)
  const [empezar, dialogo] = useEmpezar()
  const dia = hoy(), activa = sesionActiva(estado), rutina = rutinaPrevista(estado, dia)
  const hechas = estado.sesiones.filter((s) => s.fecha === dia && s.estado === 'hecha')
  const ultimo = estado.sesiones.find((s) => s.estado === 'hecha')
  const plan = planCardio(estado.cardio, dia)
  const cerrar = () => abrir(null)
  const ini = sumarDias(lunes(dia), 7 * semana), fin = sumarDias(ini, 6), dentro = (f) => f >= ini && f <= fin
  const cs = estado.cardio.filter((c) => dentro(c.date)), g = estado.objetivos
  const pasos = estado.pasos.find((p) => p.id === dia)?.n ?? 0
  const r = activa && resumen(activa)
  const alternativas = <Acciones alElegir={cerrar} acciones={[...estado.rutinas.map((x) => ({ Icono: Dumbbell, texto: x.nombre, detalle: plural(x.ejercicios.length, 'ejercicio'), hacer: () => empezar({ rutina: x }) })), { Icono: Play, texto: 'Entrenamiento libre', detalle: 'Empieza vacío y añade ejercicios sobre la marcha', hacer: () => empezar() }]} />
  return <>
    <p className="fecha-hoy">{fechaLarga(dia)}</p>
    <section className="principal">
      {activa ? <>
        <small>En curso</small><h1>{tituloSesion(estado, activa)}</h1>
        <p>{r.marcadas} de {plural(r.total, 'serie')} · empezaste a las {hora(activa.inicio)}{activa.fecha !== dia ? ' del ' + fechaCorta(activa.fecha) : ''}</p>
        <progress value={r.marcadas} max={Math.max(1, r.total)} aria-label="Progreso" />
        <button className="primario grande" onClick={() => ir('entreno', activa.id)}><Play />Continuar</button>
      </> : rutina ? <>
        <small>{rutina.dias.length ? 'Rutina de hoy' : 'Siguiente rutina'}</small><h1>{rutina.nombre}</h1>
        <p>{plural(rutina.ejercicios.length, 'ejercicio')} · {plural(rutina.ejercicios.reduce((t, x) => t + x.series, 0), 'serie')}</p>
        <p className="previstos">{rutina.ejercicios.map((x) => nombreDe(estado, x.ejercicioId)).join(' · ')}</p>
        <button className="primario grande" onClick={() => empezar({ rutina })}><Play />Empezar</button>
        <button className="enlace centro" onClick={() => abrir('elegir')}>Elegir otro entrenamiento</button>
      </> : <>
        <small>{hechas.length ? 'Entrenamiento hecho' : 'Hoy'}</small><h1>{hechas.length ? '¡Listo por hoy!' : estado.rutinas.length ? 'Sin rutina prevista' : 'Tu primer entrenamiento'}</h1>
        <p>{hechas.length ? 'Puedes corregir lo registrado o empezar otra sesión.' : estado.rutinas.length ? `Ninguna rutina tiene asignado el ${DIAS[diaSemana(dia) - 1]}.` : 'Empieza sin rutina o añade una plantilla de cuatro días.'}</p>
        <button className="primario grande" onClick={() => (estado.rutinas.length ? abrir('elegir') : empezar())}><Play />Empezar</button>
        {hechas.length > 0 && <a className="enlace centro" href={enlace('sesion', hechas[0].id)}>Abrir el registro de hoy</a>}
        {!estado.rutinas.length && <a className="enlace centro" href={enlace('rutinas')}>Ver plantillas de rutina</a>}
      </>}
    </section>
    <div className="accesos"><button onClick={() => abrir('cardio')}><HeartPulse />Registrar cardio</button><button onClick={() => abrir('pasos')}><Footprints />{pasos ? num(pasos) + ' pasos' : 'Añadir pasos'}</button>{estado.ajustes.cuerpo && <button onClick={() => abrir('cuerpo')}><Ruler />Medidas</button>}</div>

    {ultimo && <section><h2>Último entrenamiento</h2><a className="fila-enlace" href={enlace('sesion', ultimo.id)}><Dumbbell /><span><b>{tituloSesion(estado, ultimo)}</b><small>{fechaCorta(ultimo.fecha, true)} · {plural(resumen(ultimo).series, 'serie')}{ultimo.inicio && ultimo.fin ? ' · ' + duracion(resumen(ultimo).segundos) : ''}</small></span><ChevronRight /></a></section>}

    <section className="semana"><div className="linea"><h2>{semana ? 'Semana' : 'Esta semana'}</h2><div className="periodo"><button aria-label="Semana anterior" onClick={() => setSemana(semana - 1)}><ChevronLeft /></button><span aria-live="polite">{fechaCorta(ini)} – {fechaCorta(fin)}</span><button aria-label="Semana siguiente" disabled={!semana} onClick={() => setSemana(semana + 1)}><ChevronRight /></button></div></div>
      <Meta nombre="Fuerza" n={estado.sesiones.filter((s) => dentro(s.fecha) && s.estado === 'hecha').length} max={g.fuerza} u="sesiones" />
      <Meta nombre="Cardio" n={cs.length} max={g.sesiones} u="sesiones" />
      <Meta nombre="Tiempo de cardio" n={Math.round(cs.reduce((t, c) => t + c.sec, 0) / 60)} max={g.minutos} u="min" />
      <Meta nombre="Distancia de cardio" n={cs.reduce((t, c) => t + c.km, 0)} max={g.km} u="km" />
      {!semana && <Meta nombre="Pasos de hoy" n={pasos} max={g.pasos} u="pasos" />}
      <a className="enlace" href={enlace('mas', 'objetivos')}>Cambiar objetivos</a></section>

    <section><div className="linea"><h2>Próxima carrera o caminata</h2></div>
      <button className="fila-enlace" onClick={() => abrir('plan')}><HeartPulse /><span><b>{plan.titulo}</b><small>{plan.dolor ? 'Recuperación' : `${plan.cuando} · ${plan.min} min · ritmo cómodo`}</small></span><ChevronRight /></button></section>

    {hoja === 'elegir' && <Hoja titulo="¿Qué entrenas hoy?" onCerrar={cerrar}>{alternativas}</Hoja>}
    {hoja === 'cardio' && <FormCardio onCerrar={cerrar} />}
    {hoja === 'pasos' && <FormPasos onCerrar={cerrar} />}
    {hoja === 'cuerpo' && <FormCuerpo onCerrar={cerrar} />}
    {hoja === 'hecho' && <FormCardio inicial={{ type: plan.tipo, min: plan.min, s: 0 }} onCerrar={cerrar} />}
    {hoja === 'plan' && <Hoja titulo={plan.titulo} onCerrar={cerrar}><p>{plan.motivo}</p>{!plan.dolor && <>{plan.partes.map(([m, t]) => <p className="caja parte" key={t}><b>{reloj(m * 60)}</b>{t}</p>)}<p>Deja al menos un día de descanso entre carreras. Si aparece dolor, para. No intentes recuperar sesiones pendientes.</p><button className="primario" onClick={() => abrir('hecho')}>Registrar al terminar</button></>}</Hoja>}
    {dialogo}
  </>
}
const Meta = ({ nombre, n, max, u }) => <div className="meta"><span>{nombre}</span><span><b>{num(n)}</b> de {num(max)} {u}{n >= max ? ' ✓' : ''}</span><progress value={Math.min(n, max)} max={max} aria-label={nombre} /></div>
