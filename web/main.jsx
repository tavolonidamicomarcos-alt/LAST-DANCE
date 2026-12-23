// Entrada de la versión para GitHub Pages: sin servidor, con el diario guardado en el dispositivo.
import { createRoot } from 'react-dom/client'
import '../app/globals.css'
import App from '@/components/zancada/app'
import { configurar } from '@/components/zancada/contexto'
import { crearAlmacenLocal } from '@/lib/zancada/almacen-local.mjs'

let disco = null
try { disco = window.localStorage } catch {}
configurar({ local: true, pedir: crearAlmacenLocal({ idb: window.indexedDB, disco }), espera: 100 })
createRoot(document.getElementById('raiz')).render(<App />)

if (import.meta.env.PROD) navigator.serviceWorker?.register('./sw.js').catch(() => {})
// Pide al navegador que no borre el diario si falta espacio.
navigator.storage?.persist?.().catch(() => {})
