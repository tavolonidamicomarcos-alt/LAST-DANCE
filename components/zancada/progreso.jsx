'use client'
import { useState } from 'react'
import { ChevronLeft, ChevronRight, Dumbbell, HeartPulse, Info, Lightbulb, Plus, Ruler, TrendingDown, TrendingUp, Equal, Eye } from 'lucide-react'
import { bloqueNuevo, sesionActiva } from '@/lib/zancada/acciones.mjs'
import { CARGAS, GRUPOS, normal } from '@/lib/zancada/catalogo.mjs'
import { diasEntre, fechaCorta, hoy, lunes, mesDe, nombreMes, num, plural, reloj, sumarDias, sumarMeses } from '@/lib/zancada/fechas.mjs'
import { cargasUsadas, compararMes, estancamiento, estimar1RM, familia, historial, metricas, puntos, recomendar, records, textoSerie } from '@/lib/zancada/fuerza.mjs'
import { MEDIDAS, TIPOS_CARDIO } from '@/lib/zancada/modelo.mjs'
import { cambiarRuta, editarFicha, enlace, estadoActual, guardar, ir, useDiario, useRecuerdo } from './contexto'
import { FormCuerpo } from './cardio'
import { Buscador, MenuEjercicio, lista } from './ejercicios'
import { Grafica, TablaPuntos } from './grafica'
import { MapaMuscular } from './mapa'
import { useEmpezar } from './entreno'
import { Cabecera, Dato, Segmentos, Vacio } from './ui'

const PERIODOS = [[4, '4 sem.'], [12, '12 sem.'], [52, '52 sem.'], [0, 'Todo']]
const desdeDe = (sem) => (sem ? sumarDias(hoy(), -7 * sem) : undefined)

export function Progreso({ pestana = 'ejercicios' }) {
  return <><Cabecera titulo="Progreso" />
    <div className="desliza"><Segmentos etiqueta="Sección" valor={pestana} onCambio={(p) => cambiarRuta('progreso', p)} opciones={[['ejercicios', 'Ejercicios'], ['mes', 'Informe'], ['musculos', 'Músculos'], ['cardio', 'Cardio'], ['cuerpo', 'Cuerpo']]} /></div>
    {pestana === 'mes' ? <Informe /> : pestana === 'musculos' ? <MapaMuscular /> : pestana === 'cardio' ? <Cardio /> : pestana === 'cuerpo' ? <Cuerpo /> : <Ejercicios />}</>
}

function Ejercicios() {
  const estado = useDiario(), [q, buscar] = useRecuerdo('q', '')
  const usados = lista(estado).map((e) => ({ e, f: historial(estado.sesiones, e.id) })).filter((x) => x.f.length && normal(x.e.nombre + ' ' + x.e.grupo).includes(normal(q))).sort((a, b) => b.f[0].fecha.localeCompare(a.f[0].fecha))
  return <><Buscador valor={q} onCambio={buscar} n={usados.length} />
    {usados.length ? <section>{usados.map(({ e, f }) => <a key={e.id} className="fila-enlace" href={enlace('ejercicio', e.id)}><Dumbbell /><span><b>{e.nombre}{e.archivado ? ' (archivado)' : ''}</b><small>{e.grupo} · {fechaCorta(f[0].fecha, true)} · {textoSerie(f[0].series[0], f[0].carga)}</small></span><ChevronRight /></a>)}</section>
      : <Vacio Icono={Dumbbell} titulo={q ? 'Ningún ejercicio con registros coincide' : 'Aún no hay registros de fuerza'}><p>Al terminar tu primer entrenamiento verás aquí la evolución de cada ejercicio.</p></Vacio>}
    <a className="secundario ancho" href={enlace('mas', 'ejercicios')}>Ver todos los ejercicios</a></>
}

const Signo = ({ n }) => (n > 0 ? <TrendingUp className="sube" aria-label="Mejora" /> : n < 0 ? <TrendingDown className="baja" aria-label="Por debajo" /> : <Equal aria-label="Igual" />)
function SelectorMes({ mes, onCambio }) {
  const ahora = mesDe(hoy())
  return <div className="periodo"><button aria-label="Mes anterior" onClick={() => onCambio(sumarMeses(mes, -1))}><ChevronLeft /></button><span aria-live="polite">{nombreMes(mes)}</span><button aria-label="Mes siguiente" disabled={mes >= ahora} onClick={() => onCambio(sumarMeses(mes, 1))}><ChevronRight /></button></div>
}

export function Ejercicio({ id }) {
  const estado = useDiario()
  const [sem, setSem] = useRecuerdo('sem', 12), [met, setMet] = useRecuerdo('met', 'carga'), [kg, setKg] = useRecuerdo('kg', null), [mes, setMes] = useRecuerdo('mes', mesDe(hoy())), [todas, verTodas] = useRecuerdo('todas', false)
  const [lanzar, dialogo] = useEmpezar()
  const e = estado.ejercicios.get(id)
  if (!e) return <><Cabecera titulo="Ejercicio" atras={['progreso']} /><Vacio titulo="Este ejercicio ya no existe" /></>
  const filas = historial(estado.sesiones, id)
  const familias = [...new Set([familia(filas[0]?.carga ?? e.carga), ...filas.map((f) => familia(f.carga))])]
  const fam = familias[0], carga = filas[0]?.carga ?? e.carga, ms = metricas(carga)
  const kgs = cargasUsadas(filas.filter((f) => familia(f.carga) === fam)), kgFijo = kg ?? kgs[0]
  const m = ms.find((x) => x.id === met) ?? ms[0]
  const ps = puntos(filas, m.id, { fam, kgFijo, desde: desdeDe(sem) })
  const consejo = recomendar(filas, e, hoy()), parado = estancamiento(filas), rec = records(filas, fam), rm = estimar1RM(filas), cmp = compararMes(filas, mes)
  const ahora = mesDe(hoy()), delMes = filas.filter((f) => f.fecha.startsWith(mes))
  const f = m.unidad === 's' ? reloj : (v) => num(v)
  const entrenar = () => {
    const a = sesionActiva(estadoActual())
    if (!a) return lanzar({ ejercicioIds: [id] })
    if (!a.ejercicios.some((b) => b.ejercicioId === id)) editarFicha('sesion', a.id, (s) => ({ ...s, ejercicios: [...s.ejercicios, bloqueNuevo(estadoActual(), e, {}, s)] }), `«${e.nombre}» añadido al entrenamiento en curso`)
    ir('entreno', a.id)
  }
  return <>
    <Cabecera titulo={e.nombre} sub={`${e.grupo} · ${CARGAS[e.carga].nombre}${e.archivado ? ' · Archivado' : ''}`} atras={['progreso']}><MenuEjercicio ejercicio={e} sinVer /></Cabecera>
    {!e.archivado && <button className="primario ancho" onClick={entrenar}><Plus />Entrenar hoy</button>}
    <section className="consejo-grande"><Lightbulb /><div><small>Próxima sesión, según tus últimos registros</small><h2>{consejo.titulo}</h2><p>{consejo.motivo}</p>{consejo.falta.length > 0 && <ul>{consejo.falta.map((t) => <li key={t}>{t}</li>)}</ul>}
      {parado && !consejo.titulo.startsWith('Pausa') && <p className="nota"><b>{parado.sesiones} sesiones comparables sin mejora</b> desde el {fechaCorta(parado.desde)}. Puedes revisar el descanso entre series, la técnica o el objetivo de repeticiones. Una semana más suave también es una opción.</p>}
      <details><summary>Criterios para subir de peso</summary><p>Se necesitan dos sesiones seguidas con el mismo equipo, peso, rango y número de series (mínimo dos), todas en el máximo de repeticiones, con técnica estable, margen para dos más y sin dolor. Solo se proponen pesos que tienes, y nunca saltos superiores al 5 %. Tras más de 21 días sin hacerlo se pide reevaluar. Es una orientación.</p></details></div></section>
    <section><h2>Evolución</h2>
      <div className="desliza"><Segmentos etiqueta="Medida" valor={m.id} onCambio={setMet} opciones={ms.map((x) => [x.id, x.nombre])} /></div>
      <Segmentos etiqueta="Periodo" valor={sem} onCambio={setSem} opciones={PERIODOS} />
      {m.id === 'reps' && kgs.length > 0 && <label className="campo"><span>Carga fija</span><select value={kgFijo} onChange={(ev) => setKg(+ev.target.value)}>{kgs.map((k) => <option key={k} value={k}>{k ? num(k) + ' kg' : 'Sin carga'}</option>)}</select></label>}
      <Grafica puntos={ps} unidad={m.unidad === 's' ? '' : m.unidad} formato={f} titulo={`${m.nombre} de ${e.nombre}`} onAbrir={(p) => ir('sesion', p.sesionId)} />
      <TablaPuntos puntos={ps} columna={m.nombre} unidad={m.unidad === 's' ? 'min:s' : m.unidad} formato={f} href={(p) => enlace('sesion', p.sesionId)} />
      {familias.length > 1 && <p className="nota">Has usado otros equipos en este ejercicio. La gráfica y los récords muestran solo: {CARGAS[carga].nombre.toLowerCase()}.</p>}</section>
    <section><div className="linea"><h2>Comparación mensual</h2><SelectorMes mes={mes} onCambio={setMes} /></div>
      {cmp.estado === 'ok' || cmp.estado === 'desde-cero' ? <p className="comparacion"><Signo n={cmp.mejora} /><b>{cmp.variacion}</b><span>{cmp.antes} → {cmp.ahora}</span></p> : <p>{cmp.texto}.{cmp.antes && ` Mes anterior: ${cmp.antes}.`}{cmp.ahora && ` Este mes: ${cmp.ahora}.`}</p>}
      <p><small>{plural(cmp.sesiones, 'sesión', 'sesiones')} y {plural(delMes.reduce((t, x) => t + x.series.length, 0), 'serie')} en {nombreMes(mes)}{mes === ahora ? ' (mes en curso, todavía incompleto)' : ''}.</small></p></section>
    <section><h2>Récords</h2><div className="datos">{[[fam === 'asistencia' ? 'Menor ayuda' : 'Carga', rec.carga], [fam === 'tiempo' ? 'Tiempo' : 'Repeticiones', rec.reps], ['Volumen en una sesión', rec.volumen]].map(([n, r]) => (r || n !== 'Volumen en una sesión') && <Dato key={n} nombre={n} valor={r?.texto ?? '—'} detalle={r && <a href={enlace('sesion', r.sesionId)}>{fechaCorta(r.fecha, true)}</a>} />)}</div>
      {rm && <details><summary>Repetición máxima estimada: {num(rm.kg, 1)} kg</summary><p>Fórmula de Epley, kg × (1 + reps ÷ 30), con tu serie de {rm.serie} del {fechaCorta(rm.fecha, true)}. Solo usa series de 2 a 10 repeticiones y puede fallar bastante según el ejercicio y la persona. Sirve para comparar series distintas. <b>No es una carga que debas probar.</b></p></details>}</section>
    <section><h2>Todo el historial</h2>{filas.length ? <>{(todas ? filas : filas.slice(0, 8)).map((x) => <a key={x.bloque.id} className="fila-enlace" href={enlace('sesion', x.sesion.id)}><span><b>{fechaCorta(x.fecha, true)}</b><small>{x.series.map((s) => textoSerie(s, x.carga)).join(' · ')}</small>{(x.bloque.sensacion !== 'Sin indicar' || x.bloque.nota) && <small>{[x.bloque.sensacion !== 'Sin indicar' && x.bloque.sensacion, x.bloque.nota].filter(Boolean).join(' · ')}</small>}</span><ChevronRight /></a>)}{!todas && filas.length > 8 && <button className="secundario ancho" onClick={() => verTodas(true)}>Ver los {filas.length} registros</button>}</> : <p>Tu primera sesión aparecerá aquí.</p>}</section>
    {dialogo}
  </>
}

function Informe() {
  const estado = useDiario(), ahora = mesDe(hoy()), [mes, setMes] = useRecuerdo('informe', ahora)
  const filas = lista(estado).map((e) => ({ e, c: compararMes(historial(estado.sesiones, e.id), mes) })).filter((x) => x.c.sesiones || x.c.sesionesAntes)
  const cuenta = (n) => filas.filter((x) => (x.c.estado === 'ok' || x.c.estado === 'desde-cero') && x.c.mejora === n).length
  const comparables = cuenta(1) + cuenta(0) + cuenta(-1)
  const primera = estado.sesiones.filter((s) => s.estado === 'hecha').at(-1)?.fecha
  const previo = sumarMeses(mes, -1)
  return <section><div className="linea"><h2>Informe mensual</h2><SelectorMes mes={mes} onCambio={setMes} /></div>
    <p className="mayus">{nombreMes(mes)} frente a {nombreMes(previo)}.</p>
    {mes === ahora && <p className="nota"><Info />Mes en curso: faltan {diasEntre(hoy(), sumarMeses(mes, 1) + '-01')} días y los datos están incompletos.</p>}
    {primera && [mes, previo].includes(mesDe(primera)) && +primera.slice(8) > 7 && <p className="nota"><Info />Tus registros empiezan el {fechaCorta(primera, true)}: {nombreMes(mesDe(primera))} está incompleto.</p>}
    {filas.length ? <><p><b>{plural(comparables, 'ejercicio comparable', 'ejercicios comparables')}:</b> {cuenta(1)} mejoran, {cuenta(0)} igual, {cuenta(-1)} por debajo. No se calcula una media porque son ejercicios distintos.</p>
      {GRUPOS.map((g) => { const fs = filas.filter((x) => x.e.grupo === g); return fs.length > 0 && <div key={g} className="grupo-informe"><h3>{g}</h3><table className="informe"><thead><tr><th scope="col">Ejercicio</th><th scope="col">Antes</th><th scope="col">Ahora</th><th scope="col">Cambio</th></tr></thead><tbody>{fs.map(({ e, c }) => { const si = c.estado === 'ok' || c.estado === 'desde-cero'; return <tr key={e.id}><th scope="row"><a href={enlace('ejercicio', e.id)}>{e.nombre}</a><small>{plural(c.sesiones, 'sesión', 'sesiones')} (antes {c.sesionesAntes})</small></th><td>{c.antes ?? '—'}</td><td>{c.ahora ?? '—'}</td><td>{si ? <span className="cambio"><Signo n={c.mejora} />{c.variacion}</span> : <small>{c.texto}</small>}</td></tr> })}</tbody></table></div> })}</>
      : <Vacio Icono={Dumbbell} titulo="Sin entrenamientos en estos dos meses" />}
    <details><summary>Cómo se compara</summary><p>Se busca la mejor serie de cada mes con el mismo equipo, la misma unidad y las mismas repeticiones. Con peso corporal se comparan repeticiones, y por tiempo, segundos. Con asistencia, menos ayuda es una mejora y se indica en kilos. Si no hay series equivalentes, no se da un porcentaje.</p></details></section>
}

function Cardio() {
  const estado = useDiario()
  const [tipo, setTipo] = useRecuerdo('tipo', 'Todos'), [m, setM] = useRecuerdo('m', 'km'), [sem, setSem] = useRecuerdo('semCardio', 12)
  const M = { km: ['Distancia', 'km', (c) => c.km, num], min: ['Tiempo', 'min', (c) => c.sec, reloj], ritmo: ['Ritmo', 'min/km', (c) => c.sec / c.km, reloj], vel: ['Velocidad', 'km/h', (c) => (3600 * c.km) / c.sec, num] }
  const cs = estado.cardio.filter((c) => (tipo === 'Todos' || c.type === tipo) && (!sem || c.date >= desdeDe(sem)))
  const [nombre, unidad, valor, f] = M[m], ps = [...cs].reverse().map((c) => ({ fecha: c.date, valor: valor(c), detalle: c.type }))
  const total = { km: cs.reduce((t, c) => t + c.km, 0), sec: cs.reduce((t, c) => t + c.sec, 0) }
  return <section><div className="linea"><h2>Carreras y caminatas</h2></div>
    <select aria-label="Tipo de sesión" value={tipo} onChange={(e) => setTipo(e.target.value)}>{['Todos', ...TIPOS_CARDIO].map((t) => <option key={t}>{t}</option>)}</select>
    <Segmentos etiqueta="Medida" valor={m} onCambio={setM} opciones={Object.entries(M).map(([k, x]) => [k, x[0]])} /><Segmentos etiqueta="Periodo" valor={sem} onCambio={setSem} opciones={PERIODOS} />
    {cs.length ? <><p><b>{f(valor(total))} {unidad}</b> {m === 'km' || m === 'min' ? 'en total' : 'de media global'} · {plural(cs.length, 'sesión', 'sesiones')}</p><Grafica puntos={ps} unidad={unidad} formato={f} titulo={nombre} onAbrir={(p) => ir('calendario', p.fecha)} /><TablaPuntos puntos={ps} columna={nombre} unidad={unidad} formato={f} href={(p) => enlace('calendario', p.fecha)} />{m === 'ritmo' && <small>Menos min/km significa más rapidez.</small>}</> : <Vacio Icono={HeartPulse} titulo="Sin sesiones en este periodo" />}</section>
}

function Cuerpo() {
  const estado = useDiario(), [k, setK] = useState('peso'), [sem, setSem] = useState(12), [hoja, abrir] = useState(null)
  if (!estado.ajustes.cuerpo) return <Vacio Icono={Ruler} titulo="El seguimiento corporal está oculto"><p>Es opcional: peso, perímetros y tendencia semanal. {estado.cuerpo.length > 0 && `Tienes ${plural(estado.cuerpo.length, 'registro')} guardados.`}</p><button className="primario" onClick={() => guardar([{ tipo: 'ajustes', id: 'ajustes', dato: { ...estado.ajustes, cuerpo: true } }])}><Eye />Mostrar</button></Vacio>
  const [, nombre, unidad] = MEDIDAS.find((m) => m[0] === k)
  const semanas = new Map()
  for (const c of [...estado.cuerpo].reverse()) if (c[k] !== null && (!sem || c.fecha >= desdeDe(sem))) { const l = lunes(c.fecha); semanas.set(l, [...(semanas.get(l) ?? []), c[k]]) }
  const ps = [...semanas].map(([fecha, v]) => ({ fecha, valor: v.reduce((a, b) => a + b, 0) / v.length, detalle: v.length > 1 ? `media de ${v.length} medidas` : '' }))
  const dif = ps.length > 1 ? ps.at(-1).valor - ps[0].valor : null
  return <><button className="primario ancho" onClick={() => abrir({})}><Plus />Registrar medidas</button>
    <section><h2>Tendencia semanal</h2><div className="desliza"><Segmentos etiqueta="Medida" valor={k} onCambio={setK} opciones={MEDIDAS.map((m) => [m[0], m[1]])} /></div><Segmentos etiqueta="Periodo" valor={sem} onCambio={setSem} opciones={PERIODOS} />
      <Grafica puntos={ps} unidad={unidad} formato={(v) => num(v, 1)} titulo={nombre} />{dif !== null && <p>{dif > 0 ? '+' : dif < 0 ? '−' : ''}{num(Math.abs(dif), 1)} {unidad} entre la primera y la última semana del periodo.</p>}<TablaPuntos puntos={ps} columna={nombre} unidad={unidad} formato={(v) => num(v, 1)} /></section>
    {estado.cuerpo.length > 0 && <section><h2>Registros</h2>{estado.cuerpo.slice(0, 60).map((c) => <button key={c.id} className="fila-enlace" onClick={() => abrir({ c })}><span><b>{fechaCorta(c.fecha, true)}</b><small>{MEDIDAS.filter(([m]) => c[m] !== null).map(([m, n, u]) => `${n} ${num(c[m])} ${u}`).join(' · ')}</small></span><ChevronRight /></button>)}</section>}
    <p className="nota">Puedes ocultar, exportar o eliminar estos datos en <a className="enlace" href={enlace('mas')}>Más</a>.</p>
    {hoja && <FormCuerpo medida={hoja.c} onCerrar={() => abrir(null)} />}</>
}
