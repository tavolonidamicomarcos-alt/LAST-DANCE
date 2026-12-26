// Prueba docs/ como lo sirve GitHub Pages: archivos estáticos en una subcarpeta, sin servidor de datos.
// Uso: npm run build:web && npm run test:web      (FOTOS=carpeta guarda capturas)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { diarioAntiguo } from './ayuda.mjs'
import { servirDocs } from './docs.mjs'

const FOTOS = process.env.FOTOS
let version = ''
const { url: URL_APP, cerrar } = await servirDocs({ cambiar: (f, d) => (!version ? d : f === 'sw.js' ? String(d).replace(/zancada-web-\w+/, 'zancada-web-' + version) : f === 'index.html' ? String(d).replace('<html ', `<html data-v="${version}" `) : d) })

const { chromium } = createRequire(import.meta.url)('playwright')
const navegador = await chromium.launch(), errores = [], fuera = [], rotos = []
const movil = async (opciones = {}) => {
  const c = await navegador.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'es-ES', ...opciones })
  c.on('weberror', (e) => errores.push(e.error().message))
  c.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
  c.on('request', (q) => { if (!/^(data|blob):/.test(q.url()) && (!q.url().startsWith(URL_APP) || q.method() !== 'GET')) fuera.push(q.method() + ' ' + q.url()) })
  c.on('response', (r) => r.status() >= 400 && rotos.push(r.url()))
  const p = await c.newPage()
  p.setDefaultTimeout(7000)
  await p.goto(URL_APP); await p.getByRole('button', { name: /Usar sin cuenta/ }).click(); await p.locator('.principal').waitFor()
  return { c, p }
}
const foto = async (p, n) => { if (FOTOS) await p.screenshot({ path: join(FOTOS, 'web-' + n + '.png') }) }
const ir = (p, r) => p.evaluate((x) => { location.hash = '#/' + x }, r)
const ver = (p, t) => p.getByText(t).first().waitFor()
const guardado = async (p) => { await p.waitForTimeout(300); await p.locator('.sync.guardado').waitFor() }
/** Lo que hay de verdad en el disco, sin pasar por la aplicación. */
const enDisco = (p) => p.evaluate(() => new Promise((ok, mal) => { const r = indexedDB.open('zancada'); r.onerror = mal; r.onsuccess = () => { const q = r.result.transaction('fichas').objectStore('fichas').getAll(); q.onsuccess = () => { r.result.close(); ok(q.result.filter((f) => !f.borrada)) } } }))
const cuenta = async (p, t) => (await enDisco(p)).filter((f) => f.tipo === t).length
const importar = async (p, texto) => {
  await ir(p, 'mas/copia'); await p.getByText('Pegar el texto de una copia').click()
  await p.getByLabel('Texto de la copia').fill(texto); await p.getByRole('button', { name: 'Revisar texto' }).click()
  await ver(p, 'Todavía no se ha escrito nada'); await p.locator('dialog[open]').getByRole('button', { name: /^Importar \d/ }).click(); await guardado(p)
}
let fallos = 0
const paso = async (t, f) => { if (fallos) return; try { await f(); console.log('✔ web · ' + t) } catch (e) { fallos++; console.log(`✖ web · ${t}\n${e.stack}`) } }

const { c, p } = await movil()
let copia
await paso('empieza vacía y propone instalarla', async () => {
  await ver(p, 'Instálala antes de empezar'); await foto(p, 'inicio')
  await p.getByRole('button', { name: 'Entendido' }).click()
  assert.equal(await p.getByText('Instálala antes de empezar').count(), 0)
})
await paso('importa pegando el diario antiguo', async () => {
  await importar(p, JSON.stringify(diarioAntiguo()))
  assert.deepEqual([await cuenta(p, 'sesion'), await cuenta(p, 'cardio'), await cuenta(p, 'pasos')], [2, 2, 2])
})
await paso('recuerda hacer una copia, y la copia sale completa', async () => {
  await ir(p, 'hoy'); await ver(p, 'Guarda una copia'); await foto(p, 'recordatorio')
  await p.getByRole('button', { name: 'Hacer copia' }).click()
  await ver(p, 'Todavía no has hecho ninguna')
  const [d] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Guardar copia' }).click()])
  copia = readFileSync(await d.path(), 'utf8')
  assert.equal(JSON.parse(copia).totales.sesion, 2)
  await ver(p, 'Última copia:'); await foto(p, 'copia')
  await ir(p, 'hoy'); assert.equal(await p.getByText('Guarda una copia').count(), 0)
})
await paso('sin conexión: recargar, entrenar y conservarlo todo', async () => {
  await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(500)
  await c.setOffline(true); await p.reload(); await p.locator('.principal').waitFor()
  await ir(p, 'rutinas'); await p.getByRole('button', { name: 'Añadir a mis rutinas' }).first().click()
  await p.locator('.rutina').first().getByRole('button', { name: 'Empezar' }).click(); await p.waitForURL(/#\/entreno\//)
  const b = p.locator('.bloque').first()
  await b.locator('input.numero, .numero').first().fill('57,5')
  await b.getByRole('button', { name: /Marcar como hecha la serie 1/ }).click()
  await p.locator('.serie.hecha').waitFor(); await foto(p, 'entreno')
  await p.reload(); await p.locator('.serie.hecha').waitFor() // recarga inmediata, sin esperar al guardado
  await guardado(p)
  assert.ok((await enDisco(p)).some((f) => f.tipo === 'sesion' && f.dato.estado === 'activa' && f.dato.ejercicios[0].series[0].kg === 57.5 && f.dato.ejercicios[0].series[0].hecha))
  assert.equal(await p.locator('.sync.guardado').count(), 1)
  await c.setOffline(false)
})
await paso('dos pestañas abiertas no se pisan', async () => {
  const q = await c.newPage(); await q.goto(URL_APP + '#/mas/objetivos'); await q.getByLabel(/Sesiones de fuerza/).fill('5'); await q.keyboard.press('Tab')
  await ir(p, 'mas/objetivos'); await p.getByLabel(/Pasos al día/).fill('9000'); await p.keyboard.press('Tab')
  await guardado(q); await guardado(p)
  const g = (await enDisco(p)).find((f) => f.tipo === 'objetivos').dato
  assert.deepEqual([g.fuerza, g.pasos], [5, 9000]); await q.close()
})
await paso('restaura la copia en un móvil nuevo', async () => {
  const n = await movil(); await importar(n.p, copia)
  assert.deepEqual([await cuenta(n.p, 'sesion'), await cuenta(n.p, 'cardio'), await cuenta(n.p, 'pasos')], [2, 2, 2])
  await n.c.close()
})
await paso('si se pierde uno de los dos almacenes del navegador, se recupera del otro', async () => {
  const antes = (await enDisco(p)).length
  await p.evaluate(() => localStorage.clear()); await p.reload(); await p.getByRole('button', { name: /Usar sin cuenta/ }).click(); await p.locator('.sync.guardado').waitFor()
  assert.equal((await enDisco(p)).length, antes)
  await p.evaluate(() => new Promise((ok, mal) => { const r = indexedDB.deleteDatabase('zancada'); r.onsuccess = ok; r.onerror = mal }))
  await p.reload(); await p.locator('.sync.guardado').waitFor()
  assert.equal((await enDisco(p)).length, antes)
})
await paso('cabe a 320 px', async () => {
  await p.setViewportSize({ width: 320, height: 568 })
  for (const r of ['hoy', 'mas', 'mas/copia']) { await ir(p, r); await p.waitForTimeout(150); assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), r) }
})
await paso('una versión nueva entra sola, pero nunca mientras se usa', async () => {
  const titulo = (v) => p.waitForFunction((x) => document.documentElement.dataset.v === x, v)
  version = 'v2'; await p.reload(); await titulo('v2') // la primera carga aún es la antigua y se recarga sola
  await p.locator('main').waitFor(); await p.waitForTimeout(500); await p.keyboard.press('Shift')
  version = 'v3'; await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const llega = new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok, { once: true })); await r.update(); await llega })
  await p.waitForTimeout(700); assert.equal(await p.locator('html').getAttribute('data-v'), 'v2')
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true }); document.dispatchEvent(new Event('visibilitychange')) }); await titulo('v3')
})
await paso('no envía nada fuera, no falta ningún archivo y no hay errores', async () => {
  assert.deepEqual([fuera, rotos, errores], [[], [], []])
})
if (FOTOS && !fallos) { const o = await movil({ viewport: { width: 1200, height: 800 }, hasTouch: false, isMobile: false }); await foto(o.p, 'escritorio'); await o.c.close() }
await navegador.close(); cerrar()
process.exit(fallos ? 1 : 0)
