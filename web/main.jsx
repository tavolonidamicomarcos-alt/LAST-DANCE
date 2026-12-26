// Entrada de la versión para GitHub Pages: el diario se guarda en el dispositivo y, con cuenta, también en la nube.
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../app/globals.css'
import App from '@/components/zancada/app'
import { aplicarTamano, avisar, configurar } from '@/components/zancada/contexto'
import { crearAlmacenLocal } from '@/lib/zancada/almacen-local.mjs'
import { apartado } from '@/lib/zancada/nube.mjs'
import { Acceso } from './acceso'
import { cuenta, disco, pedirNube, prefijo, salir, sinCuenta, subirLocal } from './cuenta.mjs'

const c = cuenta()
const entrar = () => window.dispatchEvent(new Event('zancada-acceso'))
if (c) configurar({
  nube: { usuario: c.usuario, entrar, salir }, pedir: pedirNube, disco: apartado(disco, prefijo(c)), prefijo: prefijo(c),
  alArrancar: (a) => subirLocal(a, (n) => avisar(n === 1 ? 'Subiendo a tu nube 1 dato de este móvil' : `Subiendo a tu nube ${n} datos de este móvil`)),
})
else configurar({ local: true, pedir: crearAlmacenLocal({ idb: window.indexedDB, disco }), espera: 100, entrar })

function Raiz() {
  const [acceso, setAcceso] = useState(!c && !sinCuenta())
  useEffect(() => { const f = () => setAcceso(true); window.addEventListener('zancada-acceso', f); return () => window.removeEventListener('zancada-acceso', f) }, [])
  return acceso ? <Acceso onCerrar={c || sinCuenta() ? () => setAcceso(false) : undefined} /> : <App />
}
/**
 * Pasa a la versión nueva sin que haya que cerrar la aplicación: en cuanto llega si aún no se ha tocado nada,
 * o al dejar la aplicación en segundo plano. Nunca recarga mientras se está usando.
 */
function actualizarSola(sw) {
  const habia = !!sw.controller
  let tocada = false, espera = false
  const tocar = () => { tocada = true }
  for (const e of ['pointerdown', 'keydown']) window.addEventListener(e, tocar, { once: true, capture: true })
  sw.addEventListener('controllerchange', () => { if (!habia || espera) return; espera = true; if (!tocada || document.hidden) location.reload() })
  const registro = sw.register('./sw.js', { updateViaCache: 'none' }).catch(() => null)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (espera) location.reload() } else registro.then((r) => r?.update()).catch(() => {})
  })
}
aplicarTamano()
createRoot(document.getElementById('raiz')).render(<Raiz />)

if (import.meta.env.PROD && navigator.serviceWorker) actualizarSola(navigator.serviceWorker)
// Pide al navegador que no borre lo guardado si falta espacio.
navigator.storage?.persist?.().catch(() => {})
