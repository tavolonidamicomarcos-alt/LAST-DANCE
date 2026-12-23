'use client'
import { useState } from 'react'
import { ArrowDown, ArrowUp, ClipboardList, Copy, Pencil, Play, Plus, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { mover, nuevoId } from '@/lib/zancada/acciones.mjs'
import { PLANTILLAS } from '@/lib/zancada/catalogo.mjs'
import { DIAS, plural, reloj } from '@/lib/zancada/fechas.mjs'
import { cambiarRuta, editarFicha, enlace, guardar, ir, useDiario } from './contexto'
import { ElegirEjercicio, nombreDe } from './ejercicios'
import { useEmpezar } from './entreno'
import { Ajustador, Cabecera, Campo, Confirmar, Hoja, Menu, Texto, Vacio } from './ui'

const diasTexto = (dias) => (dias.length ? [...dias].sort().map((d) => DIAS[d - 1]).join(', ') : 'Sin día fijo')
const orden = (rs) => (rs.length ? Math.max(...rs.map((r) => r.orden)) + 1 : 0)
const nuevosIds = (r) => ({ ...r, id: nuevoId(), ejercicios: r.ejercicios.map((x) => ({ ...x, id: nuevoId() })) })
const pon = (r) => ({ tipo: 'rutina', id: r.id, dato: r })

export function Rutinas() {
  const estado = useDiario(), rs = estado.rutinas
  const [borrar, setBorrar] = useState(null)
  const [empezar, dialogo] = useEmpezar()
  const crear = () => { const r = { id: nuevoId(), nombre: 'Rutina nueva', dias: [], orden: orden(rs), nota: '', ejercicios: [] }; if (guardar([pon(r)])) ir('rutinas', r.id) }
  const mueve = (i, d) => guardar(mover(rs, i, d).map((r, n) => pon({ ...r, orden: n })))
  const copiar = (r) => { const c = nuevosIds({ ...r, nombre: (r.nombre + ' (copia)').slice(0, 70), dias: [], orden: orden(rs) }); guardar([pon(c)], 'Rutina copiada') }
  const usar = (p) => guardar(p.rutinas.map((r, i) => pon(nuevosIds({ nota: '', ...r, orden: orden(rs) + i }))), `Plantilla añadida: ${p.rutinas.length} rutinas`)
  return <>
    <Cabecera titulo="Rutinas"><button className="primario" onClick={crear}><Plus />Nueva</button></Cabecera>
    {rs.length ? rs.map((r, i) => <section key={r.id} className="rutina"><div className="linea"><a href={enlace('rutinas', r.id)}><h2>{r.nombre}</h2><small>{diasTexto(r.dias)} · {plural(r.ejercicios.length, 'ejercicio')}</small></a>
      <Menu titulo={r.nombre} acciones={[
        { Icono: Pencil, texto: 'Editar', hacer: () => ir('rutinas', r.id) }, { Icono: Copy, texto: 'Copiar', hacer: () => copiar(r) },
        { Icono: ArrowUp, texto: 'Subir', inactiva: !i, hacer: () => mueve(i, -1) }, { Icono: ArrowDown, texto: 'Bajar', inactiva: i === rs.length - 1, hacer: () => mueve(i, 1) },
        { Icono: Trash2, texto: 'Eliminar rutina', detalle: 'No borra ejercicios ni entrenamientos', peligro: true, hacer: () => setBorrar(r) }]} /></div>
      <p className="previstos">{r.ejercicios.map((x) => nombreDe(estado, x.ejercicioId)).join(' · ') || 'Todavía sin ejercicios'}</p>
      <button className="secundario ancho" disabled={!r.ejercicios.length} onClick={() => empezar({ rutina: r })}><Play />Empezar</button></section>)
      : <Vacio Icono={ClipboardList} titulo="Aún no tienes rutinas"><p>Crea una desde cero o parte de una plantilla. También puedes convertir en rutina un entrenamiento ya hecho.</p></Vacio>}
    <section><h2>Entrenamiento libre</h2><p>Empieza sin plan y añade ejercicios de cualquier grupo sobre la marcha.</p><button className="secundario ancho" onClick={() => empezar()}><Play />Empezar libre</button></section>
    <h2 className="titulillo">Plantillas opcionales</h2>
    {PLANTILLAS.map((p) => <section key={p.id}><h3>{p.nombre}</h3><p>{p.detalle}</p>
      <details><summary>Ver ejercicios</summary>{p.rutinas.map((r) => <p key={r.nombre}><b>{r.nombre}.</b> {r.ejercicios.map((x) => nombreDe(estado, x.ejercicioId)).join(', ')}.</p>)}</details>
      <button className="secundario ancho" onClick={() => usar(p)}><Plus />Añadir a mis rutinas</button></section>)}
    {borrar && <Confirmar titulo="Eliminar rutina" boton="Eliminar rutina" onNo={() => setBorrar(null)} onSi={() => { guardar([{ tipo: 'rutina', id: borrar.id, dato: null }], 'Rutina eliminada'); setBorrar(null) }}><p>Se elimina «{borrar.nombre}». Tus ejercicios y los entrenamientos que hiciste con ella se conservan.</p></Confirmar>}
    {dialogo}
  </>
}

export function EditarRutina({ id }) {
  const estado = useDiario()
  const r = estado.rutinas.find((x) => x.id === id)
  const [anadir, setAnadir] = useState(false), [detalle, setDetalle] = useState(null)
  const [empezar, dialogo] = useEmpezar()
  if (!r) return <><Cabecera titulo="Rutina" atras={['rutinas']} /><Vacio titulo="Esta rutina ya no existe"><button className="enlace" onClick={() => cambiarRuta('rutinas')}>Ver mis rutinas</button></Vacio></>
  const editar = (f, m) => editarFicha('rutina', id, f, m)
  const enEj = (x, c) => editar((s) => ({ ...s, ejercicios: s.ejercicios.map((y) => (y.id === x ? { ...y, ...c } : y)) }))
  const d = r.ejercicios.find((x) => x.id === detalle)
  return <>
    <Cabecera titulo="Editar rutina" sub="Los cambios se guardan solos" atras={['rutinas']}><button className="primario" disabled={!r.ejercicios.length} onClick={() => empezar({ rutina: r })}><Play />Empezar</button></Cabecera>
    <Campo etiqueta="Nombre"><Texto obligatorio largo={70} valor={r.nombre} onCambio={(nombre) => editar((s) => ({ ...s, nombre }))} /></Campo>
    <fieldset><legend>Días de la semana</legend><div className="dias">{DIAS.map((n, i) => <button key={n} aria-label={n} aria-pressed={r.dias.includes(i + 1)} onClick={() => editar((s) => ({ ...s, dias: s.dias.includes(i + 1) ? s.dias.filter((x) => x !== i + 1) : [...s.dias, i + 1].sort() }))}>{'LMXJVSD'[i]}</button>)}</div><small>{r.dias.length ? 'Aparecerá en Hoy ' + (r.dias.length === 1 ? 'cada ' : 'los días: ') + diasTexto(r.dias) + '.' : 'Sin día fijo. Si ninguna rutina tiene días, se irán alternando en orden.'}</small></fieldset>
    <h2 className="titulillo">Ejercicios</h2>
    {r.ejercicios.map((x, i) => { const e = estado.ejercicios.get(x.ejercicioId); return <section key={x.id} className="fila en-rutina">
      <button className="texto" onClick={() => setDetalle(x.id)}><b>{nombreDe(estado, x.ejercicioId)}</b><small>{e?.archivado ? 'Archivado: no se añadirá al empezar' : `${e?.grupo} · ${x.series} × ${x.min}–${x.max}${e?.carga === 'tiempo' ? ' s' : ''} · descanso ${reloj(x.descanso)}`}</small></button>
      <Menu titulo={nombreDe(estado, x.ejercicioId)} acciones={[
        { Icono: SlidersHorizontal, texto: 'Series, rango y descanso', hacer: () => setDetalle(x.id) },
        { Icono: ArrowUp, texto: 'Subir', inactiva: !i, hacer: () => editar((s) => ({ ...s, ejercicios: mover(s.ejercicios, i, -1) })) },
        { Icono: ArrowDown, texto: 'Bajar', inactiva: i === r.ejercicios.length - 1, hacer: () => editar((s) => ({ ...s, ejercicios: mover(s.ejercicios, i, 1) })) },
        { Icono: X, texto: 'Quitar de la rutina', detalle: 'El ejercicio y su historial se conservan', peligro: true, hacer: () => editar((s) => ({ ...s, ejercicios: s.ejercicios.filter((y) => y.id !== x.id) }), 'Quitado de la rutina') }]} />
    </section> })}
    {!r.ejercicios.length && <Vacio titulo="Rutina vacía"><p>Añade ejercicios de los grupos que quieras.</p></Vacio>}
    <button className="secundario ancho" onClick={() => setAnadir(true)}><Plus />Añadir ejercicio</button>
    <Campo etiqueta="Notas"><Texto varias valor={r.nota} onCambio={(nota) => editar((s) => ({ ...s, nota }))} /></Campo>
    <p className="nota">Cambiar esta rutina no modifica los entrenamientos que ya hiciste con ella.</p>
    {anadir && <ElegirEjercicio onCerrar={() => setAnadir(false)} onElegir={(e) => { setAnadir(false); editar((s) => ({ ...s, ejercicios: [...s.ejercicios, { id: nuevoId(), ejercicioId: e.id, series: 3, min: e.min, max: e.max, descanso: e.descanso }] }), `«${e.nombre}» añadido`) }} />}
    {d && <Hoja titulo={nombreDe(estado, d.ejercicioId)} onCerrar={() => setDetalle(null)}>
      <Ajustador etiqueta="Series" valor={d.series} min={1} max={20} entero onCambio={(series) => enEj(d.id, { series })} />
      <div className="dos"><Ajustador etiqueta="Mínimo" valor={d.min} min={1} entero onCambio={(min) => enEj(d.id, { min, max: Math.max(min, d.max) })} /><Ajustador etiqueta="Máximo" valor={d.max} min={1} entero onCambio={(max) => enEj(d.id, { max, min: Math.min(max, d.min) })} /></div>
      <Ajustador etiqueta="Descanso (segundos)" valor={d.descanso} paso={15} max={1800} entero unidad={reloj(d.descanso) + ' min'} onCambio={(descanso) => enEj(d.id, { descanso })} />
      <button className="primario" onClick={() => setDetalle(null)}>Listo</button></Hoja>}
    {dialogo}
  </>
}
