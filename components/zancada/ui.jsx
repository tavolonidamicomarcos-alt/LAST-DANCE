'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { ChevronLeft, Ellipsis, Minus, Plus, X } from 'lucide-react'
import { leerNumero, num } from '@/lib/zancada/fechas.mjs'
import { volver } from './contexto'

/** Panel inferior en móvil y ventana centrada en pantallas anchas. */
export function Hoja({ titulo, onCerrar, children, ancha }) {
  const ref = useRef(null), id = useId()
  useEffect(() => { const d = ref.current; if (!d.open) d.showModal(); return () => d.close() }, [])
  return (
    <dialog ref={ref} className={ancha ? 'hoja ancha' : 'hoja'} aria-labelledby={id} onCancel={(e) => { e.preventDefault(); onCerrar() }} onClick={(e) => { if (e.target === e.currentTarget) onCerrar() }}>
      <div className="hoja-dentro">
        <div className="linea"><h2 id={id}>{titulo}</h2><button type="button" className="redondo" aria-label="Cerrar" onClick={onCerrar}><X /></button></div>
        {children}
      </div>
    </dialog>
  )
}

/** Botón «···» que abre una lista de acciones. */
export function Menu({ titulo, acciones }) {
  const [abierto, abrir] = useState(false)
  return <>
    <button type="button" className="redondo" aria-haspopup="dialog" aria-label={'Más opciones de ' + titulo} onClick={() => abrir(true)}><Ellipsis /></button>
    {abierto && <Hoja titulo={titulo} onCerrar={() => abrir(false)}><Acciones acciones={acciones} alElegir={() => abrir(false)} /></Hoja>}
  </>
}
export const Acciones = ({ acciones, alElegir }) => (
  <div className="acciones">
    {acciones.filter(Boolean).map(({ clave, Icono, texto, detalle, peligro, hacer, inactiva }) => (
      <button type="button" key={clave ?? texto} className={peligro ? 'peligro' : ''} disabled={inactiva} onClick={() => { alElegir?.(); hacer() }}>
        {Icono && <Icono />}<span>{texto}{detalle && <small>{detalle}</small>}</span>
      </button>
    ))}
  </div>
)

const formato = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','))
/** Campo numérico con coma o punto. Avisa del valor válido a cada tecla. */
export function Numero({ valor, onCambio, entero, min = 0, max = 99999, className = '', onFocus, ...resto }) {
  const [texto, setTexto] = useState(null)
  const n = texto === null ? valor : leerNumero(texto)
  const mal = (x) => x !== null && x !== undefined && (Number.isNaN(x) || x < min || x > max || (entero && !Number.isInteger(x)))
  return (
    <input {...resto} type="text" inputMode={entero ? 'numeric' : 'decimal'} autoComplete="off" enterKeyHint="done" className={'numero ' + className} aria-invalid={mal(n) || undefined}
      value={texto ?? formato(valor)}
      onFocus={(e) => { setTexto(formato(valor)); e.target.select(); onFocus?.(e) }}
      onChange={(e) => { setTexto(e.target.value); const x = leerNumero(e.target.value); if (!mal(x)) onCambio(x) }}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
      onBlur={() => setTexto(null)} />
  )
}
/** Campo numérico con botones de reducir e incrementar. */
export function Ajustador({ etiqueta, valor, onCambio, paso = 1, min = 0, max = 9999, entero, unidad }) {
  const id = useId()
  const mover = (d) => onCambio(Math.min(max, Math.max(min, Math.round(((valor ?? (d > 0 ? min - paso : min)) + d * paso) * 100) / 100)))
  return (
    <div className="campo"><label htmlFor={id}>{etiqueta}</label>
      <div className="ajustador">
        <button type="button" aria-label={'Reducir ' + etiqueta} disabled={(valor ?? min) <= min} onClick={() => mover(-1)}><Minus /></button>
        <Numero id={id} valor={valor} entero={entero} min={min} max={max} onCambio={(x) => x !== null && onCambio(x)} />
        <button type="button" aria-label={'Aumentar ' + etiqueta} disabled={valor >= max} onClick={() => mover(1)}><Plus /></button>
      </div>{unidad && <small>{unidad}</small>}
    </div>
  )
}
export function Campo({ etiqueta, ayuda, children }) {
  return <label className="campo"><span>{etiqueta}</span>{children}{ayuda && <small>{ayuda}</small>}</label>
}
/** Texto que se guarda mientras se escribe, sin guardar nunca un valor obligatorio vacío. */
export function Texto({ valor, onCambio, obligatorio, largo = 600, varias, ...resto }) {
  const [t, setT] = useState(null)
  const E = varias ? 'textarea' : 'input'
  const falta = obligatorio && t !== null && !t.trim()
  return <E {...resto} {...(varias ? { rows: 3 } : { type: 'text' })} maxLength={largo} value={t ?? valor} aria-invalid={falta || undefined}
    onFocus={() => setT(valor)} onChange={(e) => { setT(e.target.value); if (!obligatorio || e.target.value.trim()) onCambio(e.target.value) }} onBlur={() => setT(null)} />
}
export function Segmentos({ opciones, valor, onCambio, etiqueta }) {
  return <div className="segmentos" role="group" aria-label={etiqueta}>{opciones.map((o) => {
    const [v, t] = Array.isArray(o) ? o : [o, o]
    return <button type="button" key={String(v)} aria-pressed={v === valor} onClick={() => onCambio(v)}>{t}</button>
  })}</div>
}
export function Interruptor({ etiqueta, detalle, valor, onCambio }) {
  return <label className="interruptor"><span>{etiqueta}{detalle && <small>{detalle}</small>}</span><input type="checkbox" role="switch" checked={valor} onChange={(e) => onCambio(e.target.checked)} /></label>
}
export function Cabecera({ titulo, atras, children, sub }) {
  return <div className="cabecera">
    {atras && <button type="button" className="redondo" aria-label="Volver" onClick={() => volver(...atras)}><ChevronLeft /></button>}
    <div className="cabecera-texto"><h1>{titulo}</h1>{sub && <small>{sub}</small>}</div>{children}
  </div>
}
export const Vacio = ({ Icono, titulo, children }) => <div className="vacio">{Icono && <Icono />}<b>{titulo}</b>{children}</div>
export function Confirmar({ titulo, children, boton, onSi, onNo, extra, peligro = true }) {
  return <Hoja titulo={titulo} onCerrar={onNo}><div className="confirmar">{children}</div>
    <div className="pila">{extra}<button type="button" className={peligro ? 'primario rojo' : 'primario'} onClick={onSi}>{boton}</button><button type="button" className="secundario" onClick={onNo}>Cancelar</button></div></Hoja>
}
export const Dato = ({ nombre, valor, detalle }) => <div className="dato"><small>{nombre}</small><b>{typeof valor === 'number' ? num(valor) : valor}</b>{detalle && <small>{detalle}</small>}</div>
