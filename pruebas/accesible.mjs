// Accesibilidad y comodidad al moverse, sobre docs/. Usa axe-core en todas las pantallas.
// Uso: npm run build:web && npm run test:accesible      (FOTOS=carpeta guarda capturas)
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { diarioAntiguo } from './ayuda.mjs'
import { servirDocs } from './docs.mjs'

const requiere = createRequire(import.meta.url), axe = readFileSync(requiere.resolve('axe-core/axe.min.js'), 'utf8')
const { url, cerrar } = await servirDocs()
const navegador = await requiere('playwright').chromium.launch()
const dia = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') }
const diario = JSON.stringify(diarioAntiguo()).replaceAll('2026-04-01', dia(-35)).replaceAll('2026-05-02', dia(-3))
let fallos = 0
const ir = (p, r) => p.evaluate((x) => { location.hash = '#/' + x }, r)
const altura = (p) => p.evaluate(() => Math.round(scrollY))
const quieta = async (p) => { let a = -1, b = await altura(p); while (a !== b) { await p.waitForTimeout(120); a = b; b = await altura(p) } return b }

async function abrir(opciones, texto) {
  const c = await navegador.newContext({ locale: 'es-ES', bypassCSP: true, ...opciones }), p = await c.newPage(), errores = []
  p.setDefaultTimeout(7000); p.on('pageerror', (e) => errores.push(e.message))
  await p.goto(url); await p.getByRole('button', { name: /Usar sin cuenta/ }).click(); await p.locator('.principal').waitFor()
  await ir(p, 'mas/copia'); await p.getByText('Pegar el texto de una copia').click(); await p.getByLabel('Texto de la copia').fill(diario)
  await p.getByRole('button', { name: 'Revisar texto' }).click(); await p.locator('dialog[open]').getByRole('button', { name: /^Importar \d/ }).click()
  if (texto) { await ir(p, 'mas'); await p.getByRole('button', { name: texto, exact: true }).click() }
  await ir(p, 'rutinas'); await p.getByRole('button', { name: 'Añadir a mis rutinas' }).first().click()
  await p.locator('.rutina').first().getByRole('button', { name: 'Empezar' }).click(); await p.waitForURL(/entreno/)
  return { c, p, errores, entreno: p.url().split('#/')[1] }
}
async function paso(t, f) { try { await f(); console.log('✔ ' + t) } catch (e) { fallos++; console.log(`✖ ${t}\n${e.stack}`) } }

const movil = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, pc = { viewport: { width: 1280, height: 800 } }
async function pantallas(nombre, opciones, texto) {
  const { c, p, errores, entreno } = await abrir(opciones, texto)
  await p.evaluate(axe)
  const malas = []
  const mirar = async (r) => {
    const x = await p.evaluate(async () => ({
      ancho: document.documentElement.scrollWidth - innerWidth,
      fijas: (() => { const [d, a] = ['.descanso', '.aviso'].map((s) => document.querySelector(s)?.getBoundingClientRect()); return [d && (d.right > innerWidth + 1 || d.left < 0) && 'la barra se sale', d && a && a.bottom > d.top + 1 && 'el aviso tapa la barra'].filter(Boolean) })(),
      axe: (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] })).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 120)} ${v.nodes[0].any[0]?.message ?? ''}`),
    }))
    if (x.ancho > 0 || x.axe.length || x.fijas.length) malas.push([r, x])
    if (process.env.FOTOS) await p.screenshot({ path: join(process.env.FOTOS, `${nombre}-${r.replaceAll('/', '_')}.png`) })
  }
  for (const r of ['hoy', entreno, 'rutinas', 'calendario', 'progreso', 'ejercicio/cat-press-de-banca', 'progreso/mes', 'progreso/musculos', 'progreso/cardio', 'progreso/cuerpo', 'mas', 'mas/ejercicios', 'mas/copia', 'mas/objetivos']) { await ir(p, r); await p.waitForTimeout(150); await mirar(r === entreno ? 'entreno' : r) }
  await ir(p, entreno)
  await p.locator('.bloque').first().getByRole('button', { name: /Marcar como hecha la serie 1/ }).click(); await p.waitForTimeout(400); await mirar('descanso')
  await p.locator('.bloque').first().getByRole('button', { name: /Opciones de la serie 1 / }).click(); await mirar('hoja-serie')
  await p.getByRole('button', { name: 'Cerrar', exact: true }).click(); await p.getByRole('button', { name: 'Añadir ejercicio' }).click(); await mirar('hoja-ejercicio')
  await c.close()
  assert.deepEqual([malas, errores], [[], []])
}

await Promise.all([
  paso('móvil claro: 14 pantallas y 3 paneles sin fallos', () => pantallas('claro', movil)),
  paso('móvil oscuro', () => pantallas('oscuro', { ...movil, colorScheme: 'dark' })),
  paso('ordenador', () => pantallas('pc', pc)),
  paso('móvil pequeño con letra muy grande', () => pantallas('letra', { ...movil, viewport: { width: 360, height: 640 } }, 'Muy grande')),
  paso('móvil tumbado', () => pantallas('tumbado', { ...movil, viewport: { width: 844, height: 390 } })),
  (async () => {
    const { c, p, errores, entreno } = await abrir(movil)
    await paso('al cambiar de pantalla, el foco va al título y cambia el nombre de la página', async () => {
      await p.getByRole('link', { name: 'Progreso', exact: true }).click(); await p.waitForTimeout(150)
      assert.deepEqual(await p.evaluate(() => [document.activeElement.textContent, document.title]), ['Progreso', 'Progreso · Zancada'])
    })
    await paso('volver atrás conserva la posición y la búsqueda', async () => {
      await ir(p, 'mas/ejercicios'); await p.getByLabel('Buscar ejercicio').fill('e'); await p.evaluate(() => scrollTo(0, 900)); const y = await quieta(p); assert.ok(y > 500)
      await p.locator('.fila a').nth(12).evaluate((e) => e.click()); await p.waitForURL(/ejercicio\//); assert.equal(await quieta(p), 0)
      await p.goBack(); await p.waitForURL(/mas\/ejercicios/)
      assert.ok(Math.abs(await quieta(p) - y) < 3, `${await altura(p)} en vez de ${y}`); assert.equal(await p.getByLabel('Buscar ejercicio').inputValue(), 'e')
    })
    await paso('tocar la pestaña abierta sube al principio', async () => {
      await p.getByRole('link', { name: 'Rutinas', exact: true }).click(); await p.evaluate(() => scrollTo(0, 500)); await quieta(p)
      await p.getByRole('link', { name: 'Rutinas', exact: true }).click(); assert.equal(await quieta(p), 0)
    })
    await paso('desde cualquier pantalla se vuelve al entrenamiento en curso', async () => {
      await p.getByRole('button', { name: /Continuar/ }).click(); await p.waitForURL(/entreno/); assert.equal(p.url().split('#/')[1], entreno)
    })
    await paso('la lista de ejercicios lleva al elegido', async () => {
      await p.getByRole('button', { name: 'Ejercicios', exact: true }).click(); const h = p.locator('.bloque').nth(4), n = await h.locator('h2').innerText()
      await p.locator('dialog[open]').getByRole('button', { name: n }).click(); await quieta(p)
      const [b, bar] = [await h.boundingBox(), await p.locator('.barra-entreno').boundingBox()]
      assert.ok(b.y >= bar.y + bar.height - 1 && b.y < 400, JSON.stringify([b, bar])); assert.equal(await p.evaluate(() => document.activeElement.textContent), n)
    })
    await paso('al marcar una serie, la siguiente queda señalada y a la vista, aunque antes haya pendientes', async () => {
      for (let i = 0; i < 3; i++) {
        const m = p.locator('.bloque').nth(2 + i).locator('.serie:not(.titulos)').last()
        const n = m.locator('.numero'); if (await n.count() > 1) { await n.nth(0).fill('20'); await n.nth(1).fill('10') } else await n.first().fill('10')
        await m.locator('.marca').click(); await quieta(p)
        assert.equal(await p.locator('.bloque').nth(3 + i).locator('.serie.foco').count(), 1)
        const [f, bar, d] = [await p.locator('.serie.foco').boundingBox(), await p.locator('.barra-entreno').boundingBox(), await p.locator('.descanso').boundingBox()]
        assert.ok(f.y >= bar.y + bar.height - 1 && f.y + f.height <= d.y + 1, JSON.stringify([f, bar, d])); await p.waitForTimeout(500)
      }
      await p.evaluate(() => scrollTo(0, 0)); await quieta(p); await p.locator('.descanso .tiempo').click(); assert.ok(await quieta(p) > 200)
    })
    await paso('el tamaño de letra se aplica y se recuerda al reabrir', async () => {
      await ir(p, 'mas'); await p.getByRole('button', { name: 'Grande', exact: true }).click(); await p.waitForTimeout(400); await p.reload(); await p.locator('main h1').waitFor()
      assert.equal(await p.evaluate(() => getComputedStyle(document.body).fontSize), '18px')
    })
    assert.deepEqual(errores, []); await c.close()
  })(),
  (async () => {
    const { c, p } = await abrir(pc)
    await paso('ordenador: menú a la izquierda, calendario y día a la vez, y flechas del teclado', async () => {
      const nav = await p.locator('nav').boundingBox(); assert.ok(nav.x === 0 && nav.height === 800 && nav.width < 260)
      await ir(p, 'calendario/2026-05-31'); const m = await p.locator('.mes').boundingBox(), d = await p.locator('.mes + section').boundingBox(); assert.ok(d.x >= m.x + m.width && Math.abs(d.y - m.y) < 2)
      await p.locator('.rejilla [aria-pressed=true]').focus(); await p.keyboard.press('ArrowRight'); await p.waitForURL(/2026-06-01/)
      await p.waitForTimeout(100); assert.match(await p.evaluate(() => document.activeElement.ariaLabel), /1 de junio/)
      await p.getByRole('button', { name: 'Ir a hoy' }).click(); assert.equal(await p.getByRole('button', { name: 'Ir a hoy' }).count(), 0)
    })
    await c.close()
  })(),
])
await navegador.close(); cerrar()
if (fallos) process.exitCode = 1
else console.log('Todo correcto')
