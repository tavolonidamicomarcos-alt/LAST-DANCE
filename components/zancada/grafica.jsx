'use client'
import { useEffect, useId, useRef, useState } from 'react'
import { fecha, fechaCorta, num } from '@/lib/zancada/fechas.mjs'

function escala(min, max) {
  if (min === max) { min = Math.max(0, min - 1); max += 1 }
  const bruto = (max - min) / 3, p = 10 ** Math.floor(Math.log10(bruto))
  const paso = [1, 2, 2.5, 5, 10].map((x) => x * p).find((x) => x >= bruto)
  const a = Math.floor(min / paso) * paso, marcas = []
  for (let v = a; v < max + paso * 0.999; v += paso) marcas.push(Math.round(v * 1000) / 1000)
  return marcas
}

/** Línea de una sola serie. Tocar cerca de un punto abre su registro. La tabla ofrece lo mismo con teclado. */
export function Grafica({ puntos, unidad, formato = (v) => num(v), titulo, onAbrir }) {
  const caja = useRef(null), id = useId()
  const [ancho, setAncho] = useState(340), [cerca, setCerca] = useState(null)
  useEffect(() => { const o = new ResizeObserver(([e]) => setAncho(Math.max(240, e.contentRect.width))); o.observe(caja.current); return () => o.disconnect() }, [])
  const alto = 200, iz = 44, de = 16, ar = 26, ab = 26
  const vs = puntos.map((p) => p.valor), marcas = puntos.length ? escala(Math.min(...vs), Math.max(...vs)) : [0, 1]
  const t0 = puntos.length ? +fecha(puntos[0].fecha) : 0, t1 = puntos.length ? +fecha(puntos.at(-1).fecha) : 1
  const x = (p) => (t0 === t1 ? iz + (ancho - iz - de) / 2 : iz + ((+fecha(p.fecha) - t0) / (t1 - t0)) * (ancho - iz - de))
  const y = (v) => ar + (1 - (v - marcas[0]) / (marcas.at(-1) - marcas[0])) * (alto - ar - ab)
  const buscar = (e) => { const r = e.currentTarget.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; let m = 0, d = Infinity; puntos.forEach((p, i) => { const q = Math.hypot(x(p) - px, (y(p.valor) - py) * 0.4); if (q < d) { d = q; m = i } }); return m }
  const i = cerca ?? puntos.length - 1, p = puntos[i]
  return <figure className="grafica" ref={caja}>
    {puntos.length ? <>
      <svg style={{ width: ancho, height: alto }} role="img" aria-labelledby={id} onPointerMove={(e) => setCerca(buscar(e))} onPointerLeave={() => setCerca(null)} onClick={(e) => onAbrir?.(puntos[buscar(e)])}>
        <title id={id}>{`${titulo}: ${puntos.length} registros, de ${formato(vs[0])} a ${formato(vs.at(-1))} ${unidad}`}</title>
        {marcas.map((m) => <g key={m}><line x1={iz} x2={ancho - de} y1={y(m)} y2={y(m)} className="guia" /><text x={iz - 8} y={y(m) + 4} textAnchor="end">{formato(m)}</text></g>)}
        {cerca !== null && <line x1={x(p)} x2={x(p)} y1={ar} y2={alto - ab} className="cruz" />}
        <polyline points={puntos.map((q) => `${x(q)},${y(q.valor)}`).join(' ')} className="trazo" />
        {puntos.map((q, j) => (puntos.length <= 40 || j === i) && <circle key={j} cx={x(q)} cy={y(q.valor)} r={j === i ? 6 : 4} className="punto" />)}
        <text x={Math.min(ancho - de - 4, Math.max(iz + 30, x(p)))} y={y(p.valor) - 11} textAnchor={x(p) > ancho - 60 ? 'end' : 'middle'} className="valor">{formato(p.valor)}</text>
        <text x={iz} y={alto - 6}>{fechaCorta(puntos[0].fecha)}</text>{t0 !== t1 && <text x={ancho - de} y={alto - 6} textAnchor="end">{fechaCorta(puntos.at(-1).fecha)}</text>}
      </svg>
      <figcaption>{fechaCorta(p.fecha, true)}: <b>{formato(p.valor)} {unidad}</b>{p.detalle ? ' · ' + p.detalle : ''}{onAbrir && ' · Toca un punto para abrirlo'}</figcaption>
    </> : <p>Sin registros en este periodo.</p>}
  </figure>
}
export function TablaPuntos({ puntos, unidad, formato = (v) => num(v), columna, href }) {
  if (!puntos.length) return null
  return <details className="tabla"><summary>Ver como tabla</summary><div className="desliza"><table><thead><tr><th scope="col">Fecha</th><th scope="col">{columna} ({unidad})</th>{puntos[0].detalle && <th scope="col">Detalle</th>}</tr></thead>
    <tbody>{[...puntos].reverse().map((p, i) => <tr key={i}><td>{href ? <a href={href(p)}>{fechaCorta(p.fecha, true)}</a> : fechaCorta(p.fecha, true)}</td><td>{formato(p.valor)}</td>{p.detalle && <td>{p.detalle}</td>}</tr>)}</tbody></table></div></details>
}
