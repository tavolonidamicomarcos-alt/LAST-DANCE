'use client'
import { useRef, useState } from 'react'
import { ChevronRight, Cloud, DatabaseBackup, Download, Dumbbell, FileSpreadsheet, LogOut, RefreshCw, SlidersHorizontal, Target, Trash2, TriangleAlert, Upload } from 'lucide-react'
import { analizar, csvCardio, csvCuerpo, csvFuerza, csvPasos, exportar, fichasAImportar, NOMBRES, totales } from '@/lib/zancada/copia.mjs'
import { hoy, num, plural } from '@/lib/zancada/fechas.mjs'
import { aDiario } from '@/lib/zancada/legado.mjs'
import { avisar, elAlmacen, enlace, esLocal, esWeb, guardar, laEntrada, laNube, leerTamano, ponerTamano, TAMANOS, useDiario, useFoto } from './contexto'
import { anotarCopia, ultimaCopia } from './local'
import { Cabecera, Campo, Confirmar, Hoja, Interruptor, Numero, Segmentos } from './ui'

const TEXTO_SYNC = { guardado: 'Todo guardado', pendiente: 'Guardando…', 'sin-conexion': 'Sin conexión', error: 'No se pudo guardar', cargando: 'Cargando…' }
export function Mas() {
  const foto = useFoto(), { estado } = foto, a = estado.ajustes
  const [borrar, setBorrar] = useState(false), [salir, setSalir] = useState(false), [tamano, setTamano] = useState(leerTamano)
  const pon = (c) => guardar([{ tipo: 'ajustes', id: 'ajustes', dato: { ...a, ...c } }])
  return <><Cabecera titulo="Más" />
    <section>{[[Dumbbell, 'Gestionar ejercicios', 'Crear, renombrar, archivar, restaurar o eliminar', 'ejercicios'], [Target, 'Objetivos semanales', 'Fuerza, cardio y pasos', 'objetivos'], [DatabaseBackup, 'Copia de seguridad', 'Exportar, importar y CSV para Excel', 'copia']].map(([I, t, d, r]) => <a key={r} className="fila-enlace" href={enlace('mas', r)}><I /><span><b>{t}</b><small>{d}</small></span><ChevronRight /></a>)}</section>
    <section><h2><SlidersHorizontal />Ajustes</h2>
      <div className="campo"><span>Aspecto</span><Segmentos etiqueta="Aspecto" valor={a.tema} onCambio={(tema) => pon({ tema })} opciones={[['auto', 'Automático'], ['claro', 'Claro'], ['oscuro', 'Oscuro']]} /></div>
      <div className="campo"><span>Tamaño del texto</span><Segmentos etiqueta="Tamaño del texto" valor={tamano} onCambio={(t) => { setTamano(t); ponerTamano(t) }} opciones={TAMANOS} /><small>Solo en este dispositivo</small></div>
      <Interruptor etiqueta="Sonido al acabar el descanso" detalle="Con el móvil bloqueado el navegador puede no sonar" valor={a.sonido} onCambio={(sonido) => pon({ sonido })} />
      <Interruptor etiqueta="Vibrar al acabar el descanso" detalle="Solo si tu móvil y navegador lo admiten. Safari en iPhone no vibra" valor={a.vibracion} onCambio={(vibracion) => pon({ vibracion })} />
      <Interruptor etiqueta="Seguimiento corporal" detalle="Peso y perímetros. Ocultarlo no borra nada" valor={a.cuerpo} onCambio={(cuerpo) => pon({ cuerpo })} />
      {estado.cuerpo.length > 0 && <button className="secundario peligro ancho" onClick={() => setBorrar(true)}><Trash2 />Eliminar las medidas corporales</button>}</section>
    {esLocal() ? <section><h2>Guardado</h2><p><b>Tu diario está solo en este dispositivo.</b> No se envía a ningún sitio y no se comparte con tus otros aparatos. Haz una copia de vez en cuando.</p>{esLocal() && laEntrada() && <button className="secundario ancho" onClick={laEntrada()}><Cloud />Guardar en la nube</button>}</section> : <section><h2>{laNube() ? 'Tu nube' : 'Guardado'}</h2>{laNube() && <p>Cuenta: <b>{laNube().usuario}</b>. Todo se sube solo y aparece en cualquier aparato donde entres.</p>}<p><b>{TEXTO_SYNC[foto.sync]}.</b> {foto.pendientes ? `${plural(foto.pendientes, 'cambio')} sin enviar, guardado${foto.pendientes === 1 ? '' : 's'} en este dispositivo.` : 'No hay nada pendiente de enviar.'}</p><button className="secundario ancho" onClick={() => elAlmacen().refrescar().then(() => elAlmacen().reintentar())}><RefreshCw />Sincronizar ahora</button>{laNube() && <button className="secundario ancho" onClick={() => setSalir(true)}><LogOut />Cerrar sesión</button>}</section>}
    {salir && <Confirmar titulo="Cerrar sesión" boton="Cerrar sesión" onNo={() => setSalir(false)} onSi={laNube().salir}>{foto.pendientes ? <p><b>{plural(foto.pendientes, 'cambio')} sin subir se perderá{foto.pendientes === 1 ? '' : 'n'}.</b> Conéctate y espera a ver «Guardado» antes de salir.</p> : <p>Tu diario está en la nube. Se quitará de este dispositivo hasta que vuelvas a entrar.</p>}</Confirmar>}
    {borrar && <Confirmar titulo="Eliminar medidas corporales" boton="Eliminar para siempre" onNo={() => setBorrar(false)} onSi={() => { guardar(estado.cuerpo.map((c) => ({ tipo: 'cuerpo', id: c.id, dato: null })), 'Medidas eliminadas', { deshacer: false }); setBorrar(false) }}><p>Se borrarán {plural(estado.cuerpo.length, 'registro')} de peso y perímetros. El resto del diario no cambia. <b>No se puede deshacer.</b></p></Confirmar>}
  </>
}

export function Objetivos() {
  const g = useDiario().objetivos
  const pon = (c) => guardar([{ tipo: 'objetivos', id: 'semana', dato: { ...g, ...c } }])
  const campo = (k, t, entero = true) => <Campo key={k} etiqueta={t}><Numero entero={entero} min={entero ? 1 : 0.1} max={k === 'fuerza' ? 14 : k === 'sesiones' ? 1000 : k === 'km' ? 10000 : 100000} valor={g[k]} onCambio={(x) => x && pon({ [k]: x })} /></Campo>
  return <><Cabecera titulo="Objetivos" sub="Los cambios se guardan solos" atras={['mas']} /><section>{campo('fuerza', 'Sesiones de fuerza por semana')}{campo('sesiones', 'Sesiones de cardio por semana')}{campo('minutos', 'Minutos de cardio por semana')}{campo('km', 'Kilómetros de cardio por semana', false)}{campo('pasos', 'Pasos al día')}<p className="nota">Son referencias flexibles. Prioriza el descanso.</p></section></>
}

/** En el móvil abre «Compartir» (Archivos, Drive, correo…). En el ordenador descarga. Devuelve si se guardó. */
async function bajar(nombre, texto, tipo) {
  const archivo = new File([texto], nombre, { type: tipo })
  if (esWeb() && window.matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [archivo] })) {
    try { await navigator.share({ files: [archivo] }); return true } catch (e) { if (e.name === 'AbortError') return false }
  }
  const url = URL.createObjectURL(archivo), a = document.createElement('a')
  a.href = url
  a.download = nombre
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
  return true
}
export function Copia() {
  const foto = useFoto(), { estado } = foto, entrada = useRef(null)
  const [previa, setPrevia] = useState(null), [pegado, setPegado] = useState(''), [copia, setCopia] = useState(ultimaCopia)
  const t = totales(estado.fichas), j = (n, x) => bajar(`zancada-${n}-${hoy()}.json`, JSON.stringify(x, null, 1), 'application/json'), c = (n, x) => bajar(`zancada-${n}-${hoy()}.csv`, x, 'text/csv;charset=utf-8')
  const leer = async (ev) => {
    const f = ev.target.files[0]
    ev.target.value = ''
    if (!f) return
    try { if (f.size > 12e6) throw Error('El archivo supera los 12 MB.'); setPrevia({ nombre: f.name, a: analizar(await f.text(), estado.fichas) }) } catch (e) { avisar(e.message, { error: true }) }
  }
  const revisar = (nombre, texto) => { try { setPrevia({ nombre, a: analizar(texto, estado.fichas) }) } catch (e) { avisar(e.message, { error: true }) } }
  return <><Cabecera titulo="Copia de seguridad" atras={['mas']} />
    <section><h2>Exportar todo</h2><p>{plural(t.sesion, 'sesión', 'sesiones')} de fuerza con {plural(t.series, 'serie')}, {plural(t.cardio, 'carrera o caminata', 'carreras y caminatas')} ({num(t.kilometros)} km), {plural(t.pasos, 'día')} con pasos y {plural(t.rutina, 'rutina')}.</p>
      {foto.pendientes > 0 && <p className="nota">Incluye también lo que aún no se ha enviado.</p>}
      <button className="primario ancho" onClick={async () => { if (await j('copia', exportar(estado.fichas))) { anotarCopia(); setCopia(ultimaCopia()) } }}><Download />{esWeb() ? 'Guardar copia' : 'Descargar copia (JSON)'}</button>{esLocal() && <p className="nota">{copia ? `Última copia: ${new Date(copia).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Todavía no has hecho ninguna.'} Guárdala fuera del móvil, por ejemplo en Drive, iCloud o tu correo.</p>}</section>
    <section><h2>Importar</h2><p>Admite copias de Zancada y diarios de la versión anterior. Antes de escribir verás qué cambia y podrás cancelar.</p><input ref={entrada} type="file" accept=".json,application/json" hidden onChange={leer} data-prueba="archivo" /><button className="secundario ancho" onClick={() => entrada.current.click()}><Upload />Elegir archivo</button><details><summary>Pegar el texto de una copia</summary><label className="campo"><span>Texto de la copia</span><textarea rows={4} value={pegado} onChange={(e) => setPegado(e.target.value)} autoCapitalize="off" autoCorrect="off" spellCheck={false} /></label><button className="secundario ancho" disabled={!pegado.trim()} onClick={() => revisar('Texto pegado', pegado)}>Revisar texto</button></details></section>
    <section><h2>CSV para Excel</h2><p>Con punto y coma, coma decimal y tildes correctas.</p><div className="pila">{[['Fuerza, serie a serie', 'fuerza', csvFuerza, estado.sesiones], ['Carreras y caminatas', 'cardio', csvCardio, estado.cardio], ['Pasos', 'pasos', csvPasos, estado.pasos], ['Medidas corporales', 'cuerpo', csvCuerpo, estado.cuerpo]].map(([n, f, fn, xs]) => <button key={f} className="secundario" disabled={!xs.length} onClick={() => c(f, fn(estado))}><FileSpreadsheet />{n}</button>)}</div></section>
    {!esWeb() && <section><details><summary>Volver a la versión anterior</summary><p>Genera un diario con el formato antiguo. Conserva carreras, pasos, objetivos y series efectivas. Ese formato no admite rutinas, medidas, calentamientos, series por tiempo, bandas ni asistencia.</p><button className="secundario ancho" onClick={() => { const r = aDiario(estado); j('formato-antiguo', r.diario); if (r.avisos.length) avisar('Sin equivalente en el formato antiguo: ' + r.avisos.join(' y ') + '.', { error: true }) }}><Download />Descargar en formato antiguo</button></details></section>}
    {foto.omitidos.length > 0 && <section><h2><TriangleAlert />Datos antiguos sin convertir</h2><p>Estos registros del diario anterior tenían valores no válidos. Siguen intactos en la base de datos original.</p><ul>{foto.omitidos.map((o, i) => <li key={i}>{o.que}: {o.motivo}</li>)}</ul></section>}
    {previa && <Previa {...previa} onCerrar={() => { setPrevia(null); setPegado('') }} />}
  </>
}
function Previa({ nombre, a, onCerrar }) {
  const [reemplazar, setR] = useState(false), [repetidos, setD] = useState(false)
  const salen = fichasAImportar(a, { reemplazar, repetidos })
  return <Hoja titulo="Vista previa" onCerrar={onCerrar}><p><b>{nombre}</b>{a.antiguo ? ' · diario de la versión anterior' : ''}. Todavía no se ha escrito nada.</p>
    <div className="desliza"><table><thead><tr><th scope="col">Datos</th><th scope="col">Nuevos</th><th scope="col">Iguales</th><th scope="col">Distintos</th><th scope="col">Repetidos</th></tr></thead><tbody>{Object.entries(a.porTipo).map(([t, c]) => <tr key={t}><th scope="row">{NOMBRES[t]}</th><td>{c.nuevos}</td><td>{c.iguales}</td><td>{c.distintos}</td><td>{c.repetidos}</td></tr>)}</tbody></table></div>
    {a.unidos > 0 && <p className="nota">{plural(a.unidos, 'ejercicio propio', 'ejercicios propios')} con el mismo nombre y grupo se unirá{a.unidos === 1 ? '' : 'n'} al que ya tienes.</p>}
    {a.distintos.length > 0 && <Interruptor etiqueta="Reemplazar los distintos" detalle={`${a.distintos.length} ya existen con otro contenido. Si no lo activas, se conserva lo tuyo`} valor={reemplazar} onCambio={setR} />}
    {a.repetidos.length > 0 && <Interruptor etiqueta="Importar también los repetidos" detalle={`${a.repetidos.length} parecen el mismo registro con otro identificador`} valor={repetidos} onCambio={setD} />}
    {a.rechazados.length > 0 && <details open><summary>{plural(a.rechazados.length, 'dato no válido', 'datos no válidos')} que no se importará{a.rechazados.length === 1 ? '' : 'n'}</summary><ul>{a.rechazados.slice(0, 20).map((x, i) => <li key={i}>{x.que}: {x.motivo}</li>)}</ul></details>}
    <div className="pila"><button className="primario" disabled={!salen.length} onClick={() => { if (guardar(salen, `${plural(salen.length, 'dato importado', 'datos importados')}`)) onCerrar() }}>{salen.length ? `Importar ${num(salen.length)}` : 'Nada que importar'}</button><button className="secundario" onClick={onCerrar}>Cancelar</button></div></Hoja>
}
