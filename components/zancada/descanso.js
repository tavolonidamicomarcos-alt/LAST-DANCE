'use client'
// Cuenta atrás basada en la hora de fin: al volver del bloqueo el tiempo sigue siendo correcto.
import { useSyncExternalStore } from 'react'
import { escribirLocal, estadoActual, leerLocal, valorCompartido } from './contexto'

const K = 'zancada:descanso'
const v = valorCompartido(null)
let leido = false, timer, audio
const leer = () => {
  if (!leido) { leido = true; const d = leerLocal(K); if (d && (d.pausado != null || Date.now() - d.fin < 300000)) { v.poner({ ...d, avisado: d.avisado || (d.pausado == null && d.fin < Date.now()) }); programar() } }
  return v.leer()
}
export const useDescanso = () => useSyncExternalStore(v.suscribir, leer, () => null)
const poner = (d) => { v.poner(d); escribirLocal(K, d); programar() }
function programar() {
  clearTimeout(timer)
  const d = v.leer()
  if (!d || d.pausado != null || d.avisado) return
  timer = setTimeout(() => {
    const x = v.leer()
    if (!x || x.pausado != null || x.avisado) return
    if (x.fin > Date.now() + 50) return programar()
    if (Date.now() - x.fin < 5000) senal()
    poner({ ...x, avisado: true })
  }, Math.max(0, d.fin - Date.now()))
}
function senal() {
  const a = estadoActual()?.ajustes
  if (a?.vibracion) navigator.vibrate?.([200, 100, 200])
  if (!a?.sonido || !audio) return
  try {
    for (const [t, f] of [[0, 660], [0.22, 880]]) {
      const o = audio.createOscillator(), g = audio.createGain()
      o.frequency.value = f
      g.gain.setValueAtTime(0.25, audio.currentTime + t)
      g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + t + 0.2)
      o.connect(g).connect(audio.destination)
      o.start(audio.currentTime + t)
      o.stop(audio.currentTime + t + 0.22)
    }
  } catch {}
}
export function empezarDescanso(segundos, nombre, sesionId) {
  // Los navegadores solo permiten sonido si se prepara durante un toque del usuario.
  try { if (estadoActual()?.ajustes.sonido) { audio ??= new (window.AudioContext || window.webkitAudioContext)(); audio.resume() } } catch {}
  if (segundos > 0) poner({ fin: Date.now() + segundos * 1000, total: segundos, nombre, sesionId, pausado: null, avisado: false })
}
export const saltarDescanso = () => poner(null)
export const pausarDescanso = () => {
  const d = v.leer()
  if (d) poner(d.pausado != null ? { ...d, fin: Date.now() + d.pausado, pausado: null } : { ...d, pausado: Math.max(0, d.fin - Date.now()) })
}
export const ajustarDescanso = (s) => {
  const d = v.leer()
  if (!d) return
  if (d.pausado != null) poner({ ...d, pausado: Math.max(0, d.pausado + s * 1000) })
  else { const fin = Math.max(Date.now(), Math.max(d.fin, Date.now()) + s * 1000); poner({ ...d, fin, total: Math.max(d.total, Math.round((fin - Date.now()) / 1000)), avisado: s < 0 ? d.avisado : false }) }
}
