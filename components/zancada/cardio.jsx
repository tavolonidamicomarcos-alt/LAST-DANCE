'use client'
import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { nuevoId } from '@/lib/zancada/acciones.mjs'
import { completar } from '@/lib/zancada/cardio.mjs'
import { fechaCorta, hoy, leerNumero, num, reloj } from '@/lib/zancada/fechas.mjs'
import { ANIMOS, MEDIDAS, TIPOS_CARDIO } from '@/lib/zancada/modelo.mjs'
import { guardar, useBorrador, useDiario } from './contexto'
import { Campo, Confirmar, Hoja, Numero } from './ui'

const Recuperado = ({ si, descartar }) => si && <p className="nota">Borrador recuperado. <button type="button" className="enlace" onClick={descartar}>Descartar</button></p>
const ritmoDe = (t) => { const m = /^(\d{1,4}):([0-5]\d)$/.exec(t.trim()); return m ? +m[1] * 60 + +m[2] : 0 }

export function FormCardio({ cardio, inicial, onCerrar }) {
  const [nuevo] = useState(nuevoId)
  const { valor: f, cambiar, limpiar, recuperado, descartar } = useBorrador('cardio:' + (cardio?.id ?? 'nuevo'), {
    id: cardio?.id ?? nuevo, date: cardio?.date ?? hoy(), type: cardio?.type ?? TIPOS_CARDIO[0], mood: cardio?.mood ?? ANIMOS[0], note: cardio?.note ?? '', estimated: cardio?.estimated ?? false,
    min: cardio ? Math.floor(Math.round(cardio.sec) / 60) : null, s: cardio ? Math.round(cardio.sec) % 60 : null, km: cardio ? String(Math.round(cardio.km * 1000) / 1000).replace('.', ',') : '', ritmo: '', ...inicial,
  })
  const [error, setError] = useState(''), [borrar, setBorrar] = useState(false)
  const segundos = (f.min ?? 0) * 60 + (f.s ?? 0), km = leerNumero(f.km), ritmo = ritmoDe(f.ritmo)
  const c = completar({ segundos, km: km || 0, ritmo })
  const enviar = (e) => {
    e.preventDefault()
    if ((f.ritmo && !ritmo) || (f.km && !(km > 0)) || !c.valido) return setError(!c.cuadra ? 'El tiempo, la distancia y el ritmo no coinciden. Borra uno y se calculará.' : 'Introduce dos datos válidos entre tiempo, distancia y ritmo (min:ss).')
    // Si no se ha tocado el tiempo ni la distancia, se conservan los valores exactos guardados.
    const igual = cardio && !ritmo && segundos === Math.round(cardio.sec) && km === Math.round(cardio.km * 1000) / 1000
    const dato = { id: f.id, date: f.date, type: f.type, sec: igual ? cardio.sec : c.segundos, km: igual ? cardio.km : c.km, mood: f.mood, note: f.note, estimated: f.estimated }
    if (guardar([{ tipo: 'cardio', id: dato.id, dato }], cardio ? 'Sesión actualizada' : 'Sesión guardada')) { limpiar(); onCerrar() }
  }
  const cerrar = () => { limpiar(); onCerrar() }
  if (borrar) return <Confirmar titulo="Borrar sesión" boton="Borrar" onNo={() => setBorrar(false)} onSi={() => { if (guardar([{ tipo: 'cardio', id: cardio.id, dato: null }], 'Sesión borrada')) cerrar() }}><p>¿Borrar {cardio.type.toLowerCase()} del {fechaCorta(cardio.date, true)}? Los demás registros de ese día no cambian.</p></Confirmar>
  return <Hoja titulo={cardio ? 'Editar sesión' : 'Registrar cardio'} onCerrar={cerrar}><form onSubmit={enviar}>
    <Recuperado si={recuperado} descartar={descartar} />
    <div className="dos"><Campo etiqueta="Tipo"><select value={f.type} onChange={(e) => cambiar({ type: e.target.value })}>{TIPOS_CARDIO.map((t) => <option key={t}>{t}</option>)}</select></Campo>
      <Campo etiqueta="Fecha"><input type="date" required min="2000-01-01" max={hoy()} value={f.date} onChange={(e) => cambiar({ date: e.target.value })} /></Campo></div>
    <small>Rellena dos datos y se calculará el tercero.</small>
    <div className="dos"><Campo etiqueta="Minutos"><Numero entero max={1440} valor={f.min} placeholder="0" onCambio={(min) => cambiar({ min })} /></Campo><Campo etiqueta="Segundos"><Numero entero max={59} valor={f.s} placeholder="0" onCambio={(s) => cambiar({ s })} /></Campo>
      <Campo etiqueta="Distancia (km)"><input type="text" inputMode="decimal" value={f.km} placeholder={segundos && ritmo ? num(c.km, 3) : '3,3'} onChange={(e) => cambiar({ km: e.target.value })} /></Campo>
      <Campo etiqueta="Ritmo (min/km)"><input type="text" value={f.ritmo} placeholder={segundos && km > 0 ? reloj(segundos / km) : 'min:ss'} onChange={(e) => cambiar({ ritmo: e.target.value })} /></Campo></div>
    {c.valido && <p className="caja">{reloj(c.segundos)} · {num(c.km)} km · {reloj(c.segundos / c.km)} min/km · {num((c.km * 3600) / c.segundos)} km/h</p>}
    <label className="casilla"><input type="checkbox" checked={f.estimated} onChange={(e) => cambiar({ estimated: e.target.checked })} />Distancia estimada</label>
    <Campo etiqueta="Sensaciones"><select value={f.mood} onChange={(e) => cambiar({ mood: e.target.value })}>{ANIMOS.map((t) => <option key={t}>{t}</option>)}</select></Campo>
    <Campo etiqueta="Notas"><input type="text" maxLength={600} value={f.note} placeholder="¿Cómo te ha ido?" onChange={(e) => cambiar({ note: e.target.value })} /></Campo>
    {error && <p role="alert">{error}</p>}
    <div className="pila"><button className="primario">Guardar</button>{cardio && <button type="button" className="secundario peligro" onClick={() => setBorrar(true)}><Trash2 />Borrar sesión</button>}</div>
  </form></Hoja>
}

export function FormPasos({ fecha = hoy(), onCerrar }) {
  const estado = useDiario()
  const [dia, setDia] = useState(fecha)
  const hay = estado.pasos.find((p) => p.id === dia)
  return <Hoja titulo="Pasos del día" onCerrar={onCerrar}>
    <Campo etiqueta="Fecha"><input type="date" min="2000-01-01" max={hoy()} value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} /></Campo>
    <PasosDelDia key={dia} {...{ dia, hay, onCerrar }} />
  </Hoja>
}
function PasosDelDia({ dia, hay, onCerrar }) {
  const { valor: f, cambiar, limpiar } = useBorrador('pasos:' + dia, { n: hay?.n ?? null })
  return <form onSubmit={(e) => { e.preventDefault(); if (f.n !== null && guardar([{ tipo: 'pasos', id: dia, dato: { id: dia, n: f.n } }], 'Pasos guardados')) { limpiar(); onCerrar() } }}>
    <Campo etiqueta="Total de pasos" ayuda="El total de tu móvil o reloj. Ya incluye los de tus carreras y caminatas, por eso no se suma a ellas. Sustituye el valor anterior del día."><Numero entero max={200000} valor={f.n} placeholder="Ej. 7500" onCambio={(n) => cambiar({ n })} /></Campo>
    <div className="pila"><button className="primario" disabled={f.n === null}>Guardar</button>{hay && <button type="button" className="secundario peligro" onClick={() => { if (guardar([{ tipo: 'pasos', id: dia, dato: null }], 'Pasos borrados')) { limpiar(); onCerrar() } }}><Trash2 />Borrar los pasos de este día</button>}</div>
  </form>
}

export function FormCuerpo({ medida, onCerrar }) {
  const [nuevo] = useState(nuevoId)
  const { valor: f, cambiar, limpiar, recuperado, descartar } = useBorrador('cuerpo:' + (medida?.id ?? 'nuevo'), medida ?? { id: nuevo, fecha: hoy(), nota: '', ...Object.fromEntries(MEDIDAS.map(([k]) => [k, null])) })
  const cerrar = () => { limpiar(); onCerrar() }
  return <Hoja titulo={medida ? 'Editar medidas' : 'Registrar medidas'} onCerrar={cerrar}><form onSubmit={(e) => { e.preventDefault(); if (guardar([{ tipo: 'cuerpo', id: f.id, dato: f }], 'Medidas guardadas')) cerrar() }}>
    <Recuperado si={recuperado} descartar={descartar} />
    <Campo etiqueta="Fecha"><input type="date" required min="2000-01-01" max={hoy()} value={f.fecha} onChange={(e) => cambiar({ fecha: e.target.value })} /></Campo>
    <small>Rellena solo lo que quieras seguir.</small>
    <div className="dos">{MEDIDAS.map(([k, n, u]) => <Campo key={k} etiqueta={`${n} (${u})`}><Numero min={0.1} max={500} valor={f[k]} onCambio={(x) => cambiar({ [k]: x })} /></Campo>)}</div>
    <div className="pila"><button className="primario" disabled={MEDIDAS.every(([k]) => f[k] === null)}>Guardar</button>{medida && <button type="button" className="secundario peligro" onClick={() => { if (guardar([{ tipo: 'cuerpo', id: medida.id, dato: null }], 'Medidas borradas')) cerrar() }}><Trash2 />Borrar</button>}</div>
  </form></Hoja>
}
