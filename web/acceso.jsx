import { useState } from 'react'
import { Cloud } from 'lucide-react'
import { cuenta, entrar, seguirSinCuenta, sinCuenta, subido } from './cuenta.mjs'

export function Acceso({ onCerrar }) {
  const [usuario, setUsuario] = useState(cuenta()?.usuario ?? ''), [clave, setClave] = useState('')
  const [ocupado, setOcupado] = useState(false), [error, setError] = useState('')
  const enviar = async (e) => {
    e.preventDefault()
    if (ocupado) return
    setOcupado(true); setError('')
    try { await entrar(usuario, clave); location.reload() } catch (x) { setError(x.message); setOcupado(false) }
  }
  return <><header><div className="ancho-max"><span className="marca-app"><svg width="30" height="26" viewBox="0 0 37 32" fill="currentColor" aria-hidden="true"><path d="M1 28 16 4h8L9 28Zm12 0L28 4h8L21 28Zm12 0 6-10 5 10Z" /></svg>Zancada</span></div></header>
    <main className="ancho-max acceso"><section><h1>Entra en tu nube</h1><p>Usa el correo y la contraseña de tu usuario de Zancada. Tus entrenamientos se guardarán solos.</p>
      <form className="pila" onSubmit={enviar}>
        <label className="campo"><span>Correo</span><input name="username" type="email" inputMode="email" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required /></label>
        <label className="campo"><span>Contraseña</span><input name="password" type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required /></label>
        {error && <p role="alert">{error}</p>}
        <button className="primario" disabled={ocupado}><Cloud />{ocupado ? 'Entrando…' : 'Entrar'}</button>
        {onCerrar ? <button type="button" className="secundario" onClick={onCerrar}>Volver</button> : !subido() && !sinCuenta() && <button type="button" className="secundario" onClick={() => { seguirSinCuenta(); location.reload() }}>Usar sin cuenta, solo en este móvil</button>}
      </form>{!subido() && <p className="nota">Si ya tenías entrenamientos en este móvil, se subirán a tu cuenta al entrar.</p>}</section></main></>
}
