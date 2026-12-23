'use client'
// Avisos propios de la versión sin servidor: instalarla y no perder el diario.
import { useState } from 'react'
import { DatabaseBackup, Smartphone } from 'lucide-react'
import { escribirLocal, ir, leerLocal, useDiario } from './contexto'

const K = 'zancada:avisos', DIA = 86400000
export const ultimaCopia = () => leerLocal(K)?.copia ?? null
export const anotarCopia = () => escribirLocal(K, { ...leerLocal(K), copia: Date.now() })

export function AvisosLocales() {
  const estado = useDiario()
  const [ahora] = useState(Date.now)
  const [x, poner] = useState(() => leerLocal(K) ?? {})
  const [instalada] = useState(() => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches)
  const [movil] = useState(() => matchMedia('(pointer: coarse)').matches)
  const cambiar = (c) => { const n = { ...leerLocal(K), ...c }; escribirLocal(K, n); poner(n) }
  const registros = estado.sesiones.length + estado.cardio.length
  const iphone = /iPhone|iPad|Macintosh/.test(navigator.userAgent)
  if (!instalada && movil && !x.instalar) return <section className="aviso-local"><h2><Smartphone />Instálala antes de empezar</h2><p>{iphone ? 'En Safari, toca Compartir y «Añadir a pantalla de inicio». Ábrela siempre desde ese icono: lo que apuntes aquí en Safari no aparece allí.' : 'En el menú ⋮ del navegador, toca «Instalar aplicación» o «Añadir a pantalla de inicio».'}</p><button className="secundario ancho" onClick={() => cambiar({ instalar: true })}>Entendido</button></section>
  if (registros >= 3 && ahora - (x.copia ?? 0) > 14 * DIA && ahora > (x.luego ?? 0)) return <section className="aviso-local"><h2><DatabaseBackup />Guarda una copia</h2><p>{x.copia ? 'Hace más de dos semanas de la última.' : 'Tu diario solo está en este dispositivo.'} Si pierdes el móvil o borras los datos del navegador, la necesitarás.</p><div className="pila"><button className="primario" onClick={() => ir('mas', 'copia')}>Hacer copia</button><button className="secundario" onClick={() => cambiar({ luego: Date.now() + 3 * DIA })}>Más tarde</button></div></section>
  return null
}
