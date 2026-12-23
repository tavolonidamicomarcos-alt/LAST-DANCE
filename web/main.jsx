// Entrada de la versión para GitHub Pages: el diario se guarda en el dispositivo y, con cuenta, también en la nube.
import { useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '../app/globals.css'
import App from '@/components/zancada/app'
import { avisar, configurar } from '@/components/zancada/contexto'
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
createRoot(document.getElementById('raiz')).render(<Raiz />)

if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js').catch(() => {})
// Pide al navegador que no borre lo guardado si falta espacio.
navigator.storage?.persist?.().catch(() => {})
