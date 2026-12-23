'use client'
import { useState } from 'react'
import { GitMerge } from 'lucide-react'
import { nuevoId } from '@/lib/zancada/acciones.mjs'
import { NOMBRES } from '@/lib/zancada/copia.mjs'
import { fechaCorta, hora, num, plural, reloj } from '@/lib/zancada/fechas.mjs'
import { textoSerie } from '@/lib/zancada/fuerza.mjs'
import { fusionar, iguales } from '@/lib/zancada/fusion.mjs'
import { elAlmacen, useFoto } from './contexto'
import { nombreDe } from './ejercicios'
import { Hoja } from './ui'

function describir(estado, tipo, d, otra) {
  if (!d) return <p>Borrado</p>
  if (tipo === 'sesion') return <><p>{fechaCorta(d.fecha, true)}{d.titulo ? ' · ' + d.titulo : ''}{d.nota ? ' · ' + d.nota : ''}</p><ul>{d.ejercicios.map((b) => <li key={b.id} className={iguales(b, otra?.ejercicios.find((x) => x.id === b.id)) ? '' : 'difiere'}>{nombreDe(estado, b.ejercicioId)}: {b.series.map((s) => textoSerie(s, b.carga) + (s.hecha ? '' : ' (pendiente)')).join(' · ')}</li>)}</ul></>
  if (tipo === 'pasos') return <p>{num(d.n)} pasos el {fechaCorta(d.id, true)}</p>
  if (tipo === 'cardio') return <p>{d.type}, {fechaCorta(d.date, true)}: {num(d.km)} km en {reloj(d.sec)}. {d.mood}. {d.note}</p>
  return <ul>{Object.keys(d).filter((k) => k !== 'id' && !iguales(d[k], otra?.[k])).map((k) => <li key={k}>{k}: {typeof d[k] === 'object' && d[k] ? plural(d[k].length ?? 0, 'elemento') : String(d[k])}</li>)}</ul>
}
/** Dos sesiones cambiaron lo mismo: se enseñan las dos versiones y decide el usuario. */
export function Choques() {
  const { choques, estado } = useFoto(), [ver, setVer] = useState(false)
  if (!choques.length) return null
  const c = choques[0], a = elAlmacen(), actual = estado.fichas.get(c.tipo + '/' + c.ficha) ?? null
  const mia = c.mia && actual && c.antes ? (() => { const r = fusionar(c.antes, actual, c.mia).valor; return r })() : c.mia
  const copia = () => ({ ...c.mia, id: nuevoId(), estado: 'hecha', fin: c.mia.fin ?? (c.mia.inicio === null ? null : Math.max(c.mia.inicio, c.cuando)), titulo: (c.mia.titulo + ' (otra versión)').trim().slice(0, 70) })
  return <><button className="franja" onClick={() => setVer(true)}><GitMerge />{plural(choques.length, 'cambio coincide', 'cambios coinciden')} con otra sesión. Revisar</button>
    {ver && <Hoja titulo="Elige qué conservar" onCerrar={() => setVer(false)}><p>{NOMBRES[c.tipo]}: se editó lo mismo desde dos sitios{c.cuando ? ' (' + hora(c.cuando) + ')' : ''}. No se ha sobrescrito nada.</p>
      <div className="caja"><h3>Guardado ahora</h3>{describir(estado, c.tipo, actual, c.mia)}</div><div className="caja"><h3>Tu versión en este dispositivo</h3>{describir(estado, c.tipo, c.mia, actual)}</div>
      <div className="pila"><button className="primario" onClick={() => a.resolver(c.id)}>Dejar lo guardado</button><button className="secundario" onClick={() => a.resolver(c.id, mia)}>Usar mi versión</button>
        {c.tipo === 'sesion' && c.mia && actual && <button className="secundario" onClick={() => a.resolver(c.id, copia())}>Conservar las dos por separado</button>}</div></Hoja>}</>
}
