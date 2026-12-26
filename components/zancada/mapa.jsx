'use client'
import { diasEntre, fechaCorta, hoy, lunes, plural, sumarDias } from '@/lib/zancada/fechas.mjs'
import { musculos } from '@/lib/zancada/fuerza.mjs'
import { GRUPOS } from '@/lib/zancada/catalogo.mjs'
import { enlace, useDiario, useRecuerdo } from './contexto'
import { ChevronLeft, ChevronRight } from 'lucide-react'

const nivel = (n) => (!n ? 0 : n < 5 ? 1 : n < 10 ? 2 : 3)
// Cada zona se dibuja a la izquierda y se refleja a la derecha (eje x = 80).
const FRENTE = {
  Hombros: 'M50 62q-14 1-17 17q9 3 17-4z', Pecho: 'M52 62h26v26q-16 6-27-7z', Bíceps: 'M33 82q8 3 15-3q1 18-6 31h-12q-1-16 3-28z',
  Abdomen: 'M56 92q12 4 22 0v46q-12 0-20-8z', Piernas: 'M54 146q12 4 24 2l-3 56q-8 5-15 0q-9-28-6-58z',
}
const ESPALDA = {
  Hombros: FRENTE.Hombros, Espalda: 'M52 60h26v66q-14 0-21-8z', Tríceps: FRENTE.Bíceps,
  Glúteos: 'M55 132q12-6 23 0v26q-14 7-25-2z', Piernas: 'M54 164q12 5 24 0l-3 82q-7 5-12 0q-11-42-9-82z',
}
function Figura({ zonas, nombre, datos, sel, elegir }) {
  const cuerpo = 'M80 14a16 18 0 1 0 .1 0zM72 48h16v10h-16z', silueta = 'M52 58q-18 0-22 20l-8 62q-1 10 5 10t7-9l12-50l6 40q-6 30-1 66l6 66q-6 9 4 9h12q4-2 3-8l4-108l4 108q-1 6 3 8h12q10 0 4-9l6-66q5-36-1-66l6-40l12 50q1 9 7 9t5-10l-8-62q-4-20-22-20z'
  return <figure className="figura"><svg viewBox="10 5 140 275" role="group" aria-label={'Vista ' + nombre.toLowerCase()}><path d={cuerpo + silueta} className="silueta" />
    {Object.entries(zonas).map(([g, d]) => { const n = datos[g]?.directas ?? 0; return <g key={g} role="button" tabIndex={0} aria-pressed={sel === g} aria-label={`${g}: ${plural(n, 'serie directa', 'series directas')}`} className={'zona n' + nivel(n)} onClick={() => elegir(g)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); elegir(g) } }}><path d={d} /><path d={d} transform="matrix(-1 0 0 1 160 0)" /></g> })}
  </svg><figcaption>{nombre}</figcaption></figure>
}
export function MapaMuscular() {
  const estado = useDiario(), [sem, setSem] = useRecuerdo('semMapa', 0), [sel, elegir] = useRecuerdo('grupo', 'Pecho')
  const ini = sumarDias(lunes(hoy()), sem * 7), fin = sumarDias(ini, 6), datos = musculos(estado.sesiones, estado.ejercicios, ini, fin)
  const d = datos[sel] ?? { directas: 0, secundarias: 0, ultima: null }
  const cuando = (f) => (f ? `${fechaCorta(f, true)} (hace ${plural(diasEntre(f, hoy()), 'día')})` : 'sin registros')
  return <section><div className="linea"><h2>Series por grupo</h2><div className="periodo"><button aria-label="Semana anterior" onClick={() => setSem(sem - 1)}><ChevronLeft /></button><span aria-live="polite">{fechaCorta(ini)} – {fechaCorta(fin)}</span><button aria-label="Semana siguiente" disabled={!sem} onClick={() => setSem(sem + 1)}><ChevronRight /></button></div></div>
    <div className="mapa"><Figura zonas={FRENTE} nombre="Frontal" {...{ datos, sel, elegir }} /><Figura zonas={ESPALDA} nombre="Posterior" {...{ datos, sel, elegir }} /></div>
    <p className="leyenda"><span><i className="m0" />0</span><span><i className="m1" />1–4</span><span><i className="m2" />5–9</span><span><i className="m3" />10 o más series directas</span></p>
    <div className="caja" aria-live="polite"><h3>{sel}</h3><p>{plural(d.directas, 'serie directa', 'series directas')} esta semana. {plural(d.secundarias, 'serie', 'series')} más como grupo secundario.</p><p>Último entrenamiento directo: {cuando(d.ultima)}.</p></div>
    <div className="desliza"><table><thead><tr><th scope="col">Grupo</th><th scope="col">Directas</th><th scope="col">Secund.</th><th scope="col">Último día</th></tr></thead><tbody>{GRUPOS.map((g) => <tr key={g} className={g === sel ? 'sel' : ''}><th scope="row"><button className="enlace" onClick={() => elegir(g)}>{g}</button></th><td>{datos[g]?.directas ?? 0}</td><td>{datos[g]?.secundarias ?? 0}</td><td>{datos[g]?.ultima ? fechaCorta(datos[g].ultima) : '—'}</td></tr>)}</tbody></table></div>
    <p className="nota">Es la actividad que has registrado. No mide la recuperación ni la fatiga del músculo. Los grupos secundarios se definen en <a className="enlace" href={enlace('mas', 'ejercicios')}>Gestionar ejercicios</a>.</p></section>
}
