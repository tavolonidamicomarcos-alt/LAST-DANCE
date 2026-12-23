// La nube de punta a punta: docs/ en dos móviles contra el SQL real, con cuentas ficticias. Nunca llama a Supabase.
// Uso: npm run build:web && npm run test:nube      (FOTOS=carpeta guarda capturas)
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { URL_NUBE } from '../web/nube-config.js'
import { diarioAntiguo } from './ayuda.mjs'
import { servirDocs } from './docs.mjs'
import { ANA, base, BETO, rpc, SQL } from './supabase.mjs'

const FOTOS = process.env.FOTOS, { url: APP, cerrar } = await servirDocs()
const db = await base({ preparada: false })
const CUENTAS = { 'ana@example.com': [ANA, 'clave-de-ana'], 'beto@example.com': [BETO, 'clave-de-beto'] }
let caducar = false, dura = 3600, caida = false, renovadas = 0
const b64 = (x) => Buffer.from(JSON.stringify(x)).toString('base64url')
const sesion = (uid) => { const exp = Math.floor(Date.now() / 1000) + dura; return { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: uid, exp })}.x`, refresh_token: 'r-' + uid, token_type: 'bearer', expires_in: dura, expires_at: exp, user: { id: uid, aud: 'authenticated', email: 'x' } } }
async function supabase(r) {
  const q = r.request(), ruta = q.url().slice(URL_NUBE.length)
  const dar = (status, x) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(x), headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
  if (caida) return r.abort()
  if (q.method() === 'OPTIONS') return dar(200, {})
  const x = q.postDataJSON()
  if (ruta.startsWith('/auth/v1/token?grant_type=password')) { const c = CUENTAS[x.email]; return c?.[1] === x.password ? dar(200, sesion(c[0])) : dar(400, { code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }) }
  if (ruta.startsWith('/auth/v1/token?grant_type=refresh_token')) { if (caducar) return dar(400, { code: 400, error_code: 'refresh_token_not_found', msg: 'Invalid Refresh Token' }); renovadas++; return dar(200, sesion(x.refresh_token.slice(2))) }
  if (ruta.startsWith('/auth/v1/logout')) return dar(200, {})
  const t = JSON.parse(Buffer.from(q.headers().authorization.split('.')[1], 'base64url'))
  if (t.exp < Date.now() / 1000) return dar(401, { code: 'PGRST301', message: 'JWT expired' })
  return dar(...await rpc(db, t.sub, ruta.split('/').pop(), x))
}
const { chromium } = createRequire(import.meta.url)('playwright')
const navegador = await chromium.launch(), errores = [], fuera = []
async function movil() {
  const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'es-ES' })
  await c.route(URL_NUBE + '/**', supabase)
  c.on('weberror', (e) => errores.push(e.error().message))
  c.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errores.push(m.text()))
  c.on('request', (q) => { if (!/^(data|blob):/.test(q.url()) && !q.url().startsWith(APP) && !q.url().startsWith(URL_NUBE + '/')) fuera.push(q.url()) })
  const p = await c.newPage(); p.setDefaultTimeout(8000); await p.goto(APP)
  return { c, p }
}
const foto = async (p, n) => { if (FOTOS) await p.screenshot({ path: join(FOTOS, 'nube-' + n + '.png') }) }
const ir = (p, r) => p.evaluate((x) => { location.hash = '#/' + x }, r)
const ver = (p, t) => p.getByText(t).first().waitFor()
const listo = async (p) => { await p.waitForTimeout(900); await p.locator('.sync.guardado').waitFor() }
const entrar = async (p, u, c) => { await p.getByLabel('Correo').fill(u); await p.getByLabel('Contraseña').fill(c); await p.getByRole('button', { name: 'Entrar' }).click() }
const vivas = async (quien, tipo) => (await rpc(db, quien, 'zancada_leer'))[1].fichas.filter((f) => !f.borrada && (!tipo || f.tipo === tipo))
const volverAVer = (p) => p.evaluate(() => window.dispatchEvent(new Event('online')))
let fallos = 0
const paso = async (t, f) => { if (fallos) return; try { await f(); console.log('✔ nube · ' + t) } catch (e) { fallos++; console.log(`✖ nube · ${t}\n${e.stack}`); } }

const a = await movil(); let b
await paso('usa la aplicación sin cuenta y apunta algo', async () => {
  await ver(a.p, 'Entra en tu nube'); await foto(a.p, 'entrar')
  await a.p.getByRole('button', { name: /Usar sin cuenta/ }).click(); await a.p.locator('.principal').waitFor()
  await ir(a.p, 'mas/copia'); await a.p.getByText('Pegar el texto de una copia').click(); await a.p.getByLabel('Texto de la copia').fill(JSON.stringify(diarioAntiguo()))
  await a.p.getByRole('button', { name: 'Revisar texto' }).click(); await a.p.locator('dialog[open]').getByRole('button', { name: /^Importar \d/ }).click(); await listo(a.p)
})
await paso('contraseña mala y nube sin preparar se explican sin romper nada', async () => {
  await ir(a.p, 'mas'); await a.p.getByRole('button', { name: 'Guardar en la nube' }).click()
  await entrar(a.p, 'ana@example.com', 'mala'); await ver(a.p, 'Correo o contraseña incorrectos')
  await entrar(a.p, 'Ana@example.com', 'clave-de-ana'); await ver(a.p, 'falta un paso')
  await a.p.reload(); await a.p.getByText('Guardado', { exact: true }).first().waitFor()
  await db.exec(SQL)
})
await paso('al entrar, lo que había en el móvil sube solo', async () => {
  await ir(a.p, 'mas'); await a.p.getByRole('button', { name: 'Guardar en la nube' }).click()
  await entrar(a.p, 'ana@example.com', 'clave-de-ana'); await listo(a.p); await ver(a.p, 'Tu nube'); await foto(a.p, 'mas')
  assert.deepEqual([(await vivas(ANA, 'sesion')).length, (await vivas(ANA, 'cardio')).length, (await vivas(ANA, 'pasos')).length], [2, 2, 2])
  await a.p.waitForFunction(() => localStorage.getItem('zancada:subido'))
})
await paso('aparece en un segundo móvil, y los cambios van y vienen', async () => {
  b = await movil(); await entrar(b.p, 'ana@example.com', 'clave-de-ana'); await b.p.locator('.principal').waitFor(); await ver(b.p, 'Último entrenamiento')
  await ir(b.p, 'mas/objetivos'); await b.p.getByLabel(/Pasos al día/).fill('7000'); await b.p.keyboard.press('Tab'); await listo(b.p)
  await ir(a.p, 'mas/objetivos'); await volverAVer(a.p); await a.p.waitForFunction(() => /7\.?000/.test([...document.querySelectorAll('input')].map((x) => x.value).join()))
})
await paso('lo borrado en la nube no vuelve desde la copia antigua del móvil', async () => {
  const [s] = await vivas(ANA, 'cardio'); await rpc(db, ANA, 'zancada_guardar', { cambio: 'borrar-uno', entradas: [{ tipo: 'cardio', id: s.id, base: s.v, dato: null }] })
  await a.p.evaluate(() => localStorage.removeItem('zancada:subido')); await a.p.reload(); await listo(a.p); await a.p.waitForFunction(() => localStorage.getItem('zancada:subido'))
  assert.equal((await vivas(ANA, 'cardio')).length, 1); assert.equal((await vivas(ANA, 'sesion')).length, 2)
})
await paso('sin conexión sigue funcionando y al volver sube solo', async () => {
  await a.p.evaluate(() => navigator.serviceWorker.ready); await a.p.waitForTimeout(500)
  await a.c.setOffline(true); caida = true; await a.p.reload(); await a.p.locator('header').waitFor()
  await ir(a.p, 'rutinas'); await a.p.getByRole('button', { name: 'Añadir a mis rutinas' }).first().click()
  await a.p.locator('.rutina').first().getByRole('button', { name: 'Empezar' }).click(); await a.p.waitForURL(/entreno/)
  await a.p.locator('.bloque').first().getByRole('button', { name: /Marcar como hecha la serie 1/ }).click()
  await a.p.waitForTimeout(900); await a.p.locator('.sync.sin-conexion').waitFor(); await foto(a.p, 'sin-conexion')
  assert.equal((await vivas(ANA, 'rutina')).length, 0)
  await a.p.reload(); await a.p.locator('.serie.hecha').waitFor()
  caida = false; await a.c.setOffline(false); await a.p.locator('.sync.guardado').waitFor({ timeout: 15000 })
  assert.equal((await vivas(ANA, 'rutina')).length, 4); assert.equal((await vivas(ANA, 'sesion')).length, 3)
})
await paso('la sesión se renueva sola; si caduca, se vuelve a entrar sin perder lo pendiente', async () => {
  const vencer = () => a.p.evaluate(() => { const k = 'zancada-sesion', s = JSON.parse(localStorage.getItem(k)); s.expires_at = 1; localStorage.setItem(k, JSON.stringify(s)) })
  await vencer(); const n = renovadas; await a.p.reload(); await a.p.locator('.sync.guardado').waitFor(); assert.ok(renovadas > n)
  caducar = true; await vencer(); await a.p.reload(); await ver(a.p, 'La sesión ha caducado')
  await ir(a.p, 'mas/objetivos'); await a.p.getByLabel(/Pasos al día/).fill('6500'); await a.p.keyboard.press('Tab'); await a.p.waitForTimeout(300); await foto(a.p, 'caducada')
  caducar = false; await a.p.getByRole('button', { name: 'Volver a entrar' }).click(); await a.p.getByLabel('Contraseña').fill('clave-de-ana'); await a.p.getByRole('button', { name: 'Entrar' }).click()
  await a.p.locator('.sync.guardado').waitFor(); await a.p.waitForTimeout(900); assert.equal((await vivas(ANA, 'objetivos'))[0].dato.pasos, 6500)
})
await paso('cerrar sesión limpia el móvil y otra cuenta no ve ni recibe nada', async () => {
  await ir(a.p, 'mas'); await a.p.getByRole('button', { name: 'Cerrar sesión' }).click(); await a.p.locator('dialog[open]').getByRole('button', { name: 'Cerrar sesión' }).click()
  await ver(a.p, 'Entra en tu nube'); assert.equal(await a.p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('nube:')).length), 0)
  assert.equal(await a.p.getByRole('button', { name: /Usar sin cuenta/ }).count(), 0)
  await entrar(a.p, 'beto@example.com', 'clave-de-beto'); await ver(a.p, 'Tu nube'); await listo(a.p); await ir(a.p, 'hoy'); await ver(a.p, 'Tu primer entrenamiento')
  assert.equal((await vivas(BETO)).length, 0); assert.equal((await vivas(ANA, 'sesion')).length, 3)
})
await paso('solo habla con tu nube y no hay errores', async () => assert.deepEqual([fuera, errores], [[], []]))
await navegador.close(); cerrar(); await db.close()
process.exit(fallos ? 1 : 0)
