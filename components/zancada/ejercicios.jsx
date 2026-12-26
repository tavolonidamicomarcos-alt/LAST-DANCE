'use client'
import { useEffect, useRef, useState } from 'react'
import { Archive, ArchiveRestore, ChartNoAxesCombined, Merge, Pencil, Plus, Search, Trash2 } from 'lucide-react'
import { archivarEjercicio, eliminarEjercicio, fusionarEjercicios, guardarEjercicio, nuevoId, uso } from '@/lib/zancada/acciones.mjs'
import { CARGAS, GRUPOS, normal, usaKg } from '@/lib/zancada/catalogo.mjs'
import { fechaCorta, leerNumero, num, plural } from '@/lib/zancada/fechas.mjs'
import { enlace, estadoActual, guardar, ir, useBorrador, useDiario, useRecuerdo } from './contexto'
import { Cabecera, Campo, Confirmar, Hoja, Menu, Numero, Segmentos, Vacio } from './ui'

export const lista = (estado) => [...estado.ejercicios.values()].sort((a, b) => GRUPOS.indexOf(a.grupo) - GRUPOS.indexOf(b.grupo) || a.nombre.localeCompare(b.nombre, 'es'))
export const nombreDe = (estado, id) => estado.ejercicios.get(id)?.nombre ?? 'Ejercicio eliminado'

const NUEVO = { nombre: '', grupo: 'Pecho', carga: 'barra', secundarios: [], min: 8, max: 12, descanso: 90, paso: null, pesos: [], nota: '' }
const leerPesos = (t) => t.split(/[\s;]+/).filter(Boolean).map(leerNumero)

export function FormEjercicio({ ejercicio, inicial, onCerrar, onGuardado }) {
  const estado = useDiario()
  const { valor: f, cambiar, limpiar, recuperado, descartar } = useBorrador('ejercicio:' + (ejercicio?.id ?? 'nuevo'), {
    ...(ejercicio ?? { ...NUEVO, ...inicial }), pesosTexto: (ejercicio?.pesos ?? []).map((p) => String(p).replace('.', ',')).join('  '),
  })
  const [error, setError] = useState('')
  const repetido = f.nombre.trim() && lista(estado).find((e) => e.id !== ejercicio?.id && e.grupo === f.grupo && normal(e.nombre) === normal(f.nombre))
  const enviar = (ev) => {
    ev.preventDefault()
    if (repetido) return setError(`Ya existe «${repetido.nombre}» en ${repetido.grupo}${repetido.archivado ? ', archivado' : ''}. Usa otro nombre${ejercicio ? ' o fusiónalos desde el menú' : ''}.`)
    const pesos = leerPesos(f.pesosTexto)
    if (pesos.some(Number.isNaN)) return setError('Revisa los pesos disponibles. Sepáralos con espacios: 17,5 20 22,5.')
    if (!f.min || !f.max || f.max < f.min) return setError('El máximo debe ser igual o superior al mínimo.')
    const { pesosTexto, ...resto } = f
    void pesosTexto
    const e = { propio: true, archivado: false, ...resto, id: ejercicio?.id ?? nuevoId(), pesos: [...new Set(pesos)].sort((a, b) => a - b) }
    if (guardar(guardarEjercicio(e), ejercicio ? 'Ejercicio guardado' : `«${e.nombre.trim()}» creado`)) { limpiar(); onGuardado?.(e); onCerrar() }
  }
  const cerrar = () => { limpiar(); onCerrar() }
  const tiempo = f.carga === 'tiempo'
  return (
    <Hoja titulo={ejercicio ? 'Editar ejercicio' : 'Nuevo ejercicio'} onCerrar={cerrar}>
      <form onSubmit={enviar}>
        {recuperado && <p className="nota">Borrador recuperado. <button type="button" className="enlace" onClick={descartar}>Descartar</button></p>}
        <Campo etiqueta="Nombre"><input type="text" required maxLength={70} value={f.nombre} onChange={(e) => { setError(''); cambiar({ nombre: e.target.value }) }} /></Campo>
        <div className="dos">
          <Campo etiqueta="Grupo principal"><select value={f.grupo} onChange={(e) => cambiar({ grupo: e.target.value, secundarios: f.secundarios.filter((g) => g !== e.target.value) })}>{GRUPOS.map((g) => <option key={g}>{g}</option>)}</select></Campo>
          <Campo etiqueta="Tipo de carga"><select value={f.carga} onChange={(e) => cambiar({ carga: e.target.value, ...(e.target.value === 'tiempo' && !tiempo ? { min: 20, max: 60 } : tiempo ? { min: 8, max: 12 } : {}) })}>{Object.entries(CARGAS).map(([k, c]) => <option key={k} value={k}>{c.nombre}</option>)}</select></Campo>
        </div>
        {ejercicio && f.carga !== ejercicio.carga && <p className="nota">Los registros anteriores conservan su tipo de carga y no se compararán con los nuevos.</p>}
        <fieldset><legend>Grupos secundarios (opcional)</legend><div className="chips">{GRUPOS.filter((g) => g !== f.grupo).map((g) => <button type="button" key={g} aria-pressed={f.secundarios.includes(g)} onClick={() => cambiar({ secundarios: f.secundarios.includes(g) ? f.secundarios.filter((x) => x !== g) : [...f.secundarios, g] })}>{g}</button>)}</div></fieldset>
        <div className="tres">
          <Campo etiqueta={tiempo ? 'Mín. seg.' : 'Mín. reps'}><Numero entero min={1} valor={f.min} onCambio={(min) => cambiar({ min })} /></Campo>
          <Campo etiqueta={tiempo ? 'Máx. seg.' : 'Máx. reps'}><Numero entero min={1} valor={f.max} onCambio={(max) => cambiar({ max })} /></Campo>
          <Campo etiqueta="Descanso (s)"><Numero entero max={1800} valor={f.descanso} onCambio={(x) => cambiar({ descanso: x ?? 0 })} /></Campo>
        </div>
        {(usaKg(f.carga) || f.carga === 'corporal') && <>
          <Campo etiqueta="Incremento real (kg)" ayuda={`Lo mínimo que puedes añadir. Si lo dejas vacío se suponen ${num(CARGAS[f.carga].paso || 1.25)} kg.`}><Numero valor={f.paso} min={0.1} max={200} onCambio={(paso) => cambiar({ paso })} /></Campo>
          <Campo etiqueta="Pesos disponibles (kg)" ayuda="Opcional. Sepáralos con espacios. Solo se propondrán estos pesos."><input type="text" value={f.pesosTexto} placeholder="17,5 20 22,5" onChange={(e) => cambiar({ pesosTexto: e.target.value })} /></Campo>
        </>}
        <Campo etiqueta="Notas"><input type="text" maxLength={400} value={f.nota} placeholder="Ajuste del banco, agarre…" onChange={(e) => cambiar({ nota: e.target.value })} /></Campo>
        {error && <p role="alert">{error}</p>}
        <button className="primario">Guardar</button>
      </form>
    </Hoja>
  )
}

/** Menú «···» de un ejercicio. Se usa en todas las pantallas donde aparece. */
export function MenuEjercicio({ ejercicio: e, antes = [], sinVer }) {
  const [abierto, abrir] = useState('')
  const estado = useDiario()
  const u = uso(estado, e.id)
  const cerrar = () => abrir('')
  const archivar = (v) => { guardar(archivarEjercicio(e, v), v ? `«${e.nombre}» archivado. Su historial se conserva.` : `«${e.nombre}» restaurado`); cerrar() }
  return <>
    <Menu titulo={e.nombre} acciones={[
      ...antes,
      !sinVer && { Icono: ChartNoAxesCombined, texto: 'Ver progreso', hacer: () => ir('ejercicio', e.id) },
      { Icono: Pencil, texto: 'Editar ejercicio', detalle: 'Nombre, grupo, carga, descanso y material', hacer: () => abrir('editar') },
      { Icono: Merge, texto: 'Fusionar con otro', detalle: 'Para juntar duplicados', hacer: () => abrir('fusionar') },
      e.archivado ? { Icono: ArchiveRestore, texto: 'Restaurar ejercicio', hacer: () => archivar(false) } : { Icono: Archive, texto: 'Archivar ejercicio', detalle: 'Lo oculta y conserva su historial', hacer: () => archivar(true) },
      e.propio && { Icono: Trash2, texto: 'Eliminar ejercicio', detalle: 'Borra también todos sus registros', peligro: true, hacer: () => abrir('eliminar') },
    ]} />
    {abierto === 'editar' && <FormEjercicio ejercicio={e} onCerrar={cerrar} />}
    {abierto === 'fusionar' && <Fusionar origen={e} onCerrar={cerrar} />}
    {abierto === 'eliminar' && <Confirmar titulo="Eliminar ejercicio" boton="Eliminar para siempre" onNo={cerrar}
      onSi={() => { if (guardar(eliminarEjercicio(estadoActual(), e.id), `«${e.nombre}» eliminado`, { deshacer: false })) { cerrar(); if (window.location.hash.startsWith(enlace('ejercicio', e.id))) ir('mas', 'ejercicios') } }}
      extra={!e.archivado && <button type="button" className="secundario" onClick={() => archivar(true)}><Archive />Archivar y conservar historial</button>}>
      <p>Vas a eliminar <b>{e.nombre}</b>.</p>
      <p>{u.sesiones ? <>Se borrarán <b>{plural(u.series, 'serie')}</b> de <b>{plural(u.sesiones, 'sesión', 'sesiones')}</b>. </> : 'No tiene registros. '}{u.rutinas > 0 && <>Se quitará de {plural(u.rutinas, 'rutina')}. </>}Los demás ejercicios de esos días no cambian.</p>
      <p><b>Esta acción no se puede deshacer.</b></p>
    </Confirmar>}
  </>
}

function Fusionar({ origen, onCerrar }) {
  const estado = useDiario()
  const [destino, elegir] = useState('')
  const posibles = lista(estado).filter((e) => e.id !== origen.id)
  const { cambios, vista } = destino ? fusionarEjercicios(estado, origen.id, destino) : {}
  const d = estado.ejercicios.get(destino)
  return <Hoja titulo="Fusionar ejercicios" onCerrar={onCerrar}>
    <p>Los registros de <b>{origen.nombre}</b> pasarán al ejercicio que elijas.</p>
    <Campo etiqueta="Conservar este ejercicio"><select value={destino} onChange={(e) => elegir(e.target.value)}><option value="">Elige uno…</option>{GRUPOS.map((g) => <optgroup key={g} label={g}>{posibles.filter((e) => e.grupo === g).map((e) => <option key={e.id} value={e.id}>{e.nombre}{e.archivado ? ' (archivado)' : ''}</option>)}</optgroup>)}</select></Campo>
    {vista && <div className="caja"><h3>Vista previa</h3>
      <p>{plural(vista.sesiones, 'sesión', 'sesiones')} y {plural(vista.series, 'serie')} pasan a «{d.nombre}».{vista.rutinas ? ` Se actualiza${vista.rutinas === 1 ? '' : 'n'} ${plural(vista.rutinas, 'rutina')}.` : ''}</p>
      {vista.coincidencias.length > 0 && <><p><b>Días en los que coinciden:</b></p><ul>{vista.coincidencias.map((c, i) => <li key={i}>{fechaCorta(c.fecha, true)}: {c.modo === 'mismo registro' ? 'sus series se juntan en un solo registro' : c.modo === 'distinto equipo' ? 'usan distinto equipo y quedan como dos registros' : 'estaban en sesiones distintas y siguen separadas'}</li>)}</ul></>}
      {d.carga !== origen.carga && vista.sesiones > 0 && <p>Usan tipos de carga distintos ({CARGAS[origen.carga].nombre} y {CARGAS[d.carga].nombre}). No se compararán entre sí.</p>}
      <p>No se descarta ninguna serie. «{origen.nombre}» {origen.propio ? 'desaparece de la lista' : 'queda archivado'}.</p>
    </div>}
    <div className="pila"><button type="button" className="primario" disabled={!destino} onClick={() => { if (guardar(cambios, 'Ejercicios fusionados')) { onCerrar(); if (window.location.hash.startsWith(enlace('ejercicio', origen.id))) ir('ejercicio', destino) } }}>Fusionar</button><button type="button" className="secundario" onClick={onCerrar}>Cancelar</button></div>
  </Hoja>
}

const coincide = (e, q) => normal(e.nombre + ' ' + e.grupo).includes(normal(q))
export function GestionarEjercicios() {
  const estado = useDiario()
  const [q, buscar] = useRecuerdo('qe', ''), [ver, setVer] = useRecuerdo('ver', 'visibles'), [nuevo, crear] = useState(false)
  const todos = lista(estado), arch = todos.filter((e) => e.archivado)
  const salen = (ver === 'archivados' ? arch : todos.filter((e) => !e.archivado)).filter((e) => coincide(e, q))
  const enOtra = q && !salen.length && todos.some((e) => coincide(e, q))
  return <>
    <Cabecera titulo="Gestionar ejercicios" atras={['mas']}><button className="primario" onClick={() => crear(true)}><Plus />Nuevo</button></Cabecera>
    <Buscador valor={q} onCambio={buscar} n={salen.length} />
    <Segmentos etiqueta="Ejercicios que se muestran" valor={ver} onCambio={setVer} opciones={[['visibles', `Visibles (${todos.length - arch.length})`], ['archivados', `Archivados (${arch.length})`]]} />
    {GRUPOS.map((g) => { const es = salen.filter((e) => e.grupo === g); return es.length > 0 && <section key={g} className="lista"><h2>{g}</h2>{es.map((e) => {
      const u = uso(estado, e.id)
      return <div className="fila" key={e.id}><a href={enlace('ejercicio', e.id)}><b>{e.nombre}</b><small>{CARGAS[e.carga].nombre}{e.propio ? ' · Propio' : ''} · {u.sesiones ? plural(u.sesiones, 'sesión', 'sesiones') : 'Sin registros'}</small></a>
        {e.archivado && <button className="secundario" onClick={() => guardar(archivarEjercicio(e, false), `«${e.nombre}» restaurado`)}><ArchiveRestore />Restaurar</button>}
        <MenuEjercicio ejercicio={e} /></div>
    })}</section> })}
    {!salen.length && <Vacio titulo={q ? 'Ningún ejercicio coincide' : 'No hay ejercicios archivados'}>{enOtra ? <button className="enlace" onClick={() => setVer(ver === 'archivados' ? 'visibles' : 'archivados')}>Está en la otra lista. Verla</button> : <p>{q ? 'Prueba con otro nombre o crea uno nuevo.' : 'Los que archives aparecerán aquí y podrás restaurarlos.'}</p>}</Vacio>}
    {nuevo && <FormEjercicio inicial={{ nombre: q }} onCerrar={() => crear(false)} />}
  </>
}
export const Buscador = ({ valor, onCambio, n, ...resto }) => <div className="buscador"><Search /><input type="search" aria-label="Buscar ejercicio" placeholder="Buscar ejercicio o grupo" value={valor} onChange={(e) => onCambio(e.target.value)} {...resto} /><span className="oculto" role="status">{valor ? plural(n, 'resultado') : ''}</span></div>

/** Selector de ejercicio con buscador, filtro por grupo y creación rápida. */
export function ElegirEjercicio({ titulo = 'Añadir ejercicio', onElegir, onCerrar, grupo: inicial = '' }) {
  const estado = useDiario()
  const [q, buscar] = useState(''), [grupo, setGrupo] = useState(inicial), [nuevo, crear] = useState(false)
  const salen = lista(estado).filter((e) => !e.archivado && (!grupo || e.grupo === grupo) && coincide(e, q))
  const grupos = useRef(null)
  useEffect(() => { grupos.current?.querySelector('[aria-pressed=true]')?.scrollIntoView({ inline: 'center', block: 'nearest' }) }, [grupo])
  if (nuevo) return <FormEjercicio inicial={{ nombre: q, ...(grupo ? { grupo } : {}) }} onCerrar={() => crear(false)} onGuardado={(e) => onElegir(e)} />
  return <Hoja titulo={titulo} onCerrar={onCerrar}>
    <Buscador valor={q} onCambio={buscar} n={salen.length} />
    <div ref={grupos} className="chips desliza" role="group" aria-label="Grupo muscular"><button type="button" aria-pressed={!grupo} onClick={() => setGrupo('')}>Todos</button>{GRUPOS.map((g) => <button type="button" key={g} aria-pressed={g === grupo} onClick={() => setGrupo(g)}>{g}</button>)}</div>
    <div className="elegir">{salen.map((e) => <button type="button" key={e.id} onClick={() => onElegir(e)}><span><b>{e.nombre}</b><small>{e.grupo} · {CARGAS[e.carga].nombre}</small></span><Plus /></button>)}
      {!salen.length && <p>No hay ejercicios visibles con esa búsqueda.</p>}</div>
    <button type="button" className="secundario ancho" onClick={() => crear(true)}><Plus />Crear {q.trim() ? `«${q.trim()}»` : 'ejercicio nuevo'}</button>
  </Hoja>
}
