// Pruebas de extremo a extremo con datos ficticios, sobre el Worker compilado y una D1 local desechable.
// Uso: npm run build && npm run test:navegador            (todas, en paralelo)
//      node pruebas/navegador.mjs ejercicios              (solo una parte)
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { diarioAntiguo } from './ayuda.mjs'

const RAIZ = fileURLToPath(new URL('..', import.meta.url))
const FOTOS = process.env.FOTOS
const clave = (n = 0) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE') }

// Diario antiguo con fechas relativas a hoy, para que «la última vez» sea reciente.
const diario = () => {
  const d = diarioAntiguo(), cambio = { '2026-04-01': clave(-35), '2026-05-02': clave(-3) }
  return JSON.parse(Object.entries(cambio).reduce((t, [a, b]) => t.replaceAll(a, b), JSON.stringify(d)))
}

async function servidor(puerto) {
  mkdirSync(join(RAIZ, '.wrangler'), { recursive: true })
  const estado = mkdtempSync(join(RAIZ, '.wrangler/prueba-'))
  const wr = ['--import', './scripts/sites-env.mjs', './node_modules/wrangler/bin/wrangler.js']
  const sql = (texto) => {
    const f = join(estado, 'x.sql')
    writeFileSync(f, texto)
    const r = spawnSync(process.execPath, [...wr, 'd1', 'execute', 'DB', '--local', '--json', '--config', 'dist/server/wrangler.json', '--persist-to', estado, '--file', f], { cwd: RAIZ, encoding: 'utf8' })
    if (r.status) throw Error(r.stderr + r.stdout)
  }
  const m = (f) => readFileSync(join(RAIZ, 'drizzle', f), 'utf8')
  sql(m('0000_lucky_rattler.sql') + `\nINSERT INTO diary VALUES (1, 5, '${JSON.stringify(diario()).replaceAll("'", "''")}');\n` + m('0001_fichas_independientes.sql'))
  const p = spawn(process.execPath, [...wr, 'dev', '--config', 'dist/server/wrangler.json', '--local', '--persist-to', estado, '--ip', '127.0.0.1', '--port', String(puerto), '--inspector-port', '0'], { cwd: RAIZ, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, CI: '1' } })
  let salida = ''
  p.stdout.on('data', (x) => (salida += x)); p.stderr.on('data', (x) => (salida += x))
  const url = `http://127.0.0.1:${puerto}`
  for (let i = 0; ; i++) {
    try { if ((await fetch(url + '/api/registro')).ok) break } catch {}
    if (i > 80) { p.kill(); throw Error('El servidor no arranca:\n' + salida) }
    await new Promise((r) => setTimeout(r, 250))
  }
  return { url, registro: () => salida, cerrar: async () => { p.kill(); await new Promise((r) => p.once('exit', r)); rmSync(estado, { recursive: true, force: true }) } }
}
const servidorDatos = async (url) => (await (await fetch(url + '/api/registro')).json()).fichas.filter((f) => !f.borrada)

const guardado = (p) => p.locator('.sync.guardado').waitFor({ timeout: 8000 })
const menu = async (p, nombre, accion) => { await p.getByRole('button', { name: 'Más opciones de ' + nombre, exact: true }).first().click(); await p.locator('dialog[open] .acciones').getByRole('button', { name: accion }).click() }
const ir = (p, ruta) => p.evaluate((r) => { location.hash = '#/' + r }, ruta)
const ver = (p, t, o) => p.getByText(t, o).first().waitFor({ timeout: 5000 })
const no = async (p, t) => assert.equal(await p.getByText(t, { exact: true }).count(), 0, `No debería verse «${t}»`)

const PARTES = {
  async ejercicios({ p, url, paso }) {
    await paso('abre un diario antiguo con todo su contenido', async () => {
      const f = await servidorDatos(url), n = (t) => f.filter((x) => x.tipo === t).length
      assert.deepEqual([n('sesion'), n('cardio'), n('pasos'), n('objetivos'), n('ejercicio')], [2, 2, 2, 1, 1])
      await ver(p, 'Último entrenamiento')
    })
    await paso('ocultar «Press de banca», recargar y restaurarlo', async () => {
      await ir(p, 'mas/ejercicios')
      await menu(p, 'Press de banca', /Archivar/)
      await no(p, 'Press de banca')
      await guardado(p)
      await p.reload(); await ver(p, 'Gestionar ejercicios')
      await no(p, 'Press de banca')
      await p.getByRole('button', { name: /^Archivados/ }).click()
      await ver(p, 'Press de banca', { exact: true })
      await ir(p, 'calendario/' + clave(-3))
      await ver(p, /Press de banca/) // sigue en el calendario
      await ir(p, 'mas/ejercicios')
      await p.getByRole('button', { name: /^Archivados/ }).click()
      await p.getByRole('button', { name: 'Restaurar' }).click()
      await p.getByRole('button', { name: /^Visibles/ }).click()
      await ver(p, 'Press de banca', { exact: true })
    })
    await paso('ocultar uno del catálogo que nunca se ha usado', async () => {
      await menu(p, 'Prensa', /Archivar/); await no(p, 'Prensa')
      await p.getByRole('button', { name: 'Deshacer' }).click(); await ver(p, 'Prensa', { exact: true })
    })
    await paso('renombrar un ejercicio propio conserva la gráfica', async () => {
      await menu(p, 'Mi remo raro', /Editar ejercicio/)
      await p.getByLabel('Nombre').fill('Remo en polea baja')
      await p.locator('dialog[open]').getByRole('button', { name: 'Guardar' }).click()
      await p.getByRole('link', { name: /Remo en polea baja/ }).click()
      await ver(p, 'Evolución')
      assert.equal(await p.locator('.grafica .punto').count(), 2)
      const tam = await p.locator('.grafica svg').boundingBox()
      assert.ok(tam.width > 300 && tam.height === 200, 'La gráfica debe verse: ' + JSON.stringify(tam))
      await foto(p, 'grafica')
      await p.getByText('Ver como tabla').click()
      assert.equal(await p.locator('details.tabla tbody tr').count(), 2)
    })
    await paso('tocar un punto abre el registro', async () => {
      await p.locator('.grafica svg').click({ position: { x: 50, y: 150 } })
      await p.waitForURL(/#\/sesion\//)
    })
    await paso('eliminar solo una de tres series, y deshacer', async () => {
      const b = p.locator('.bloque', { hasText: 'Remo en polea baja' })
      await b.waitFor(); assert.equal(await b.locator('.grupo-serie').count(), 3)
      const borrar = async () => { await b.getByRole('button', { name: /Opciones de la serie 2 / }).click(); await p.getByRole('button', { name: /Borrar esta serie/ }).click() }
      await borrar(); assert.equal(await b.locator('.grupo-serie').count(), 2)
      await p.getByRole('button', { name: 'Deshacer' }).click(); assert.equal(await b.locator('.grupo-serie').count(), 3)
      await borrar()
      assert.equal(await p.locator('.bloque', { hasText: 'Press de banca' }).locator('.grupo-serie').count(), 1)
      await guardado(p)
      const s = (await servidorDatos(url)).find((f) => f.id === 'leg-dia-' + clave(-35))
      assert.deepEqual(s.dato.ejercicios.map((x) => x.series.length).sort(), [1, 2])
    })
    await paso('eliminar definitivamente avisa del alcance y no toca el otro ejercicio del día', async () => {
      await ir(p, 'mas/ejercicios')
      await menu(p, 'Remo en polea baja', /Eliminar ejercicio/)
      const d = p.locator('dialog[open]')
      await ver(d, '3 series'); await ver(d, '2 sesiones'); await d.getByRole('button', { name: /Archivar y conservar/ }).waitFor()
      await foto(p, 'eliminar')
      await d.getByRole('button', { name: 'Eliminar para siempre' }).click()
      await no(p, 'Remo en polea baja'); await guardado(p)
      const f = await servidorDatos(url)
      assert.deepEqual(f.filter((x) => x.tipo === 'sesion').map((x) => x.dato.ejercicios.length), [1, 1])
      assert.deepEqual(f.filter((x) => x.tipo === 'cardio').length, 2)
    })
    await paso('fusionar duplicados con vista previa', async () => {
      await p.getByRole('button', { name: 'Nuevo' }).click()
      await p.getByLabel('Nombre').fill('Press  banca')
      await p.locator('dialog[open]').getByRole('button', { name: 'Guardar' }).click()
      await menu(p, 'Press de banca', /Fusionar/)
      await p.getByLabel('Conservar este ejercicio').selectOption({ label: 'Press banca' })
      await ver(p, /2 sesiones y 3 series pasan/); await foto(p, 'fusionar')
      await p.locator('dialog[open]').getByRole('button', { name: 'Fusionar' }).click()
      await ir(p, 'progreso'); await ver(p, 'Press banca', { exact: true })
    })
  },

  async entreno({ p, url, paso, contexto }) {
    const bloque = (n) => p.locator('.bloque', { hasText: n })
    await paso('añade una plantilla y crea una rutina con dos grupos', async () => {
      await ir(p, 'rutinas')
      await p.getByRole('button', { name: 'Añadir a mis rutinas' }).first().click()
      assert.equal(await p.locator('.rutina').count(), 4)
      await p.getByRole('button', { name: 'Nueva' }).click()
      await p.getByLabel('Nombre').fill('Prueba mixta')
      for (const n of ['Press de banca', 'Curl martillo']) { await p.getByRole('button', { name: 'Añadir ejercicio' }).click(); await p.getByLabel('Buscar ejercicio').fill(n); await p.locator('.elegir button').first().click() }
      await foto(p, 'rutina')
      await p.locator('.cabecera').getByRole('button', { name: 'Empezar' }).click()
      await p.waitForURL(/#\/entreno\//)
    })
    await paso('precarga lo anterior con las series pendientes', async () => {
      const b = bloque('Press de banca')
      assert.equal(await b.getByLabel('Kilos, serie 1 de Press de banca').inputValue(), '55')
      assert.match(await b.locator('.previa').first().innerText(), /^Anterior:\s+55×10$/)
      assert.equal(await p.locator('.serie.hecha').count(), 0)
    })
    await paso('acepta coma, +/−, y un doble toque marca una sola vez', async () => {
      const b = bloque('Press de banca')
      await b.getByLabel('Kilos, serie 1 de Press de banca').fill('57,5')
      await b.getByRole('button', { name: 'Subir peso' }).click()
      assert.equal(await b.getByLabel('Kilos, serie 1 de Press de banca').inputValue(), '60')
      await b.getByRole('button', { name: 'Bajar peso' }).click()
      await foto(p, 'entreno')
      await b.getByRole('button', { name: /Marcar como hecha la serie 1/ }).dblclick()
      assert.equal(await p.locator('.serie.hecha').count(), 1)
      await p.getByRole('timer').waitFor()
    })
    await paso('marcar sin datos explica qué falta', async () => {
      const b = bloque('Curl martillo')
      await b.getByRole('button', { name: /Marcar como hecha la serie 1/ }).click()
      await ver(b, /Falta el peso/)
      await b.getByLabel('Kilos, serie 1 de Curl martillo').fill('12.5')
      await b.getByLabel('Repeticiones, serie 1 de Curl martillo').fill('10')
      await b.getByRole('button', { name: /Marcar como hecha la serie 1/ }).click()
      assert.equal(await p.locator('.serie.hecha').count(), 2)
    })
    await paso('bloquear el móvil en el descanso y reabrir conserva tiempo y datos', async () => {
      const seg = async () => { const [m, s] = (await p.locator('.descanso .tiempo b').innerText()).split(':').map(Number); return m * 60 + s }
      await p.getByRole('button', { name: 'Añadir 15 segundos' }).click()
      const antes = await seg()
      assert.ok(antes > 100 && antes <= 105, 'descanso de 90 + 15: ' + antes)
      const ruta = p.url(), t = Date.now()
      await p.close()
      await new Promise((r) => setTimeout(r, 3000))
      p = await contexto.newPage(); await p.goto(ruta); await p.getByRole('timer').waitFor()
      const esperado = antes - (Date.now() - t) / 1000
      assert.ok(Math.abs((await seg()) - esperado) <= 2)
      assert.equal(await p.locator('.serie.hecha').count(), 2)
      await foto(p, 'descanso')
      await p.getByRole('button', { name: 'Pausar descanso' }).click(); await ver(p, 'En pausa')
      const q = await seg(); await p.waitForTimeout(1200); assert.equal(await seg(), q)
      await p.getByRole('button', { name: 'Saltar descanso' }).click(); assert.equal(await p.getByRole('timer').count(), 0)
    })
    await paso('sin conexión: sigue apuntando, se puede reabrir y al volver se envía', async () => {
      await guardado(p)
      await p.waitForFunction(async () => (await caches.keys()).length && (await (await caches.open('zancada-v3')).keys()).length > 3)
      await contexto.setOffline(true)
      await bloque('Press de banca').getByRole('button', { name: /Marcar como hecha la serie 2/ }).click()
      await p.locator('.sync.sin-conexion').waitFor(); await foto(p, 'sin-conexion')
      await p.reload(); await p.locator('.bloque').first().waitFor()
      assert.equal(await p.locator('.serie.hecha').count(), 3)
      await contexto.setOffline(false)
      await guardado(p)
      const s = (await servidorDatos(url)).find((f) => f.dato.estado === 'activa')
      assert.equal(s.dato.ejercicios.flatMap((b) => b.series).filter((x) => x.hecha).length, 3)
    })
    await paso('recupera el borrador de un formulario tras cerrar la página', async () => {
      await ir(p, 'hoy')
      await p.getByRole('button', { name: 'Registrar cardio' }).click()
      await p.getByLabel('Minutos').fill('31'); await p.getByLabel('Distancia (km)').fill('5,2')
      await p.reload(); await p.getByRole('button', { name: 'Registrar cardio' }).click()
      await ver(p, /Borrador recuperado/)
      assert.equal(await p.getByLabel('Minutos').inputValue(), '31')
      await p.locator('dialog[open]').getByRole('button', { name: 'Guardar' }).dblclick()
      await guardado(p)
      const c = (await servidorDatos(url)).filter((f) => f.tipo === 'cardio')
      assert.equal(c.length, 3)
      assert.equal(c.find((x) => x.dato.km === 5.2).dato.sec, 1860)
    })
    await paso('saltar y sustituir no pierden el resto', async () => {
      await ir(p, 'hoy'); await foto(p, 'hoy-continuar')
      await p.getByRole('button', { name: 'Continuar' }).click()
      await menu(p, 'Curl martillo', /Sustituir/)
      await p.getByLabel('Buscar ejercicio').fill('concentrado'); await p.locator('.elegir button').first().click()
      assert.equal(await p.locator('.bloque').count(), 3)
      await menu(p, 'Curl concentrado', /Saltar hoy/)
      assert.equal(await p.locator('.serie.hecha').count(), 3)
      await bloque('Press de banca').locator('.sensacion select').selectOption('Con margen')
    })
    await paso('terminar guarda una sesión parcial con récord y la convierte en rutina', async () => {
      await p.locator('.cabecera').getByRole('button', { name: 'Terminar' }).click()
      await ver(p, /sesión parcial/i)
      await p.getByRole('button', { name: 'Guardar sesión parcial' }).click()
      await p.waitForURL(/#\/resumen\//)
      await ver(p, /Carga: 57,5 kg × 10/); await foto(p, 'resumen')
      await p.getByLabel('Notas').fill('Buenas sensaciones')
      await p.getByRole('button', { name: 'Convertir en rutina' }).click()
      await p.getByRole('button', { name: 'Crear rutina' }).click()
      await p.waitForURL(/#\/rutinas\//); await guardado(p)
      const f = await servidorDatos(url)
      assert.equal(f.filter((x) => x.tipo === 'rutina').length, 6)
      assert.equal(f.find((x) => x.dato.nota === 'Buenas sensaciones').dato.estado, 'hecha')
    })
    await paso('cambiar la rutina no modifica la sesión pasada', async () => {
      const antes = JSON.stringify((await servidorDatos(url)).filter((f) => f.tipo === 'sesion'))
      await menu(p, 'Press de banca', /Quitar de la rutina/); await guardado(p); await p.waitForTimeout(900); await guardado(p)
      assert.equal(JSON.stringify((await servidorDatos(url)).filter((f) => f.tipo === 'sesion')), antes)
    })
    await paso('volver a entrenar hoy ofrece abrir el registro u otra sesión', async () => {
      await ir(p, 'rutinas'); await p.locator('.rutina').first().getByRole('button', { name: 'Empezar' }).click()
      await ver(p, 'Ya has entrenado hoy'); await foto(p, 'ya-entrenado')
      await p.getByRole('button', { name: /Empezar otra sesión/ }).click(); await p.waitForURL(/#\/entreno\//)
      await p.getByRole('button', { name: 'Volver' }).click(); await p.waitForURL(/#\/rutinas/)
    })
  },

  async datos({ p, url, paso, contexto, navegador }) {
    await paso('dos pestañas a la vez: se combinan sin perder nada', async () => {
      const otro = await navegador.newContext({ viewport: { width: 390, height: 844 }, locale: 'es-ES' }), q = await otro.newPage()
      const ruta = url + '/#/sesion/leg-dia-' + clave(-3)
      await q.goto(ruta); await p.goto(ruta)
      await q.getByLabel('Kilos, serie 1 de Press de banca').fill('56'); await guardado(q); await q.waitForTimeout(900); await guardado(q)
      await p.getByLabel('Repeticiones, serie 2 de Press de banca').fill('8'); await p.waitForTimeout(900); await guardado(p)
      const s = (await servidorDatos(url)).find((f) => f.id === 'leg-dia-' + clave(-3)).dato.ejercicios.find((b) => b.ejercicioId === 'cat-press-de-banca')
      assert.deepEqual(s.series.map((x) => [x.kg, x.reps]), [[56, 10], [55, 8]])
      // Ahora chocan de verdad: mismo campo, valores distintos.
      await q.getByLabel('Kilos, serie 1 de Press de banca').fill('70'); await q.waitForTimeout(900); await guardado(q)
      await p.getByLabel('Kilos, serie 1 de Press de banca').fill('60'); await ver(p, /cambio coincide/)
      await p.getByRole('button', { name: /Revisar/ }).click(); await foto(p, 'conflicto')
      await p.getByRole('button', { name: 'Usar mi versión' }).click(); await p.waitForTimeout(900); await guardado(p)
      const t = (await servidorDatos(url)).find((f) => f.id === 'leg-dia-' + clave(-3)).dato.ejercicios.find((b) => b.ejercicioId === 'cat-press-de-banca')
      assert.equal(t.series[0].kg, 60)
      await otro.close()
    })
    await paso('un error del servidor no pierde el cambio', async () => {
      await contexto.route('**/api/registro', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Fallo simulado"}' }) : r.continue()))
      await p.getByLabel('Kilos, serie 2 de Press de banca').fill('58'); await ver(p, 'Fallo simulado')
      await contexto.unroute('**/api/registro')
      await p.getByRole('button', { name: 'Reintentar' }).click(); await guardado(p)
      const t = (await servidorDatos(url)).find((f) => f.id === 'leg-dia-' + clave(-3)).dato.ejercicios.find((b) => b.ejercicioId === 'cat-press-de-banca')
      assert.equal(t.series[1].kg, 58)
    })
    await paso('editar fuerza deja intactos carreras, objetivos y pasos', async () => {
      const f = await servidorDatos(url), d = diario()
      const quitar = (x) => Object.fromEntries(Object.entries(x).sort())
      assert.deepEqual(f.filter((x) => x.tipo === 'cardio').map((x) => quitar(x.dato)).sort((a, b) => b.id.localeCompare(a.id)), d.runs.map(quitar))
      assert.deepEqual(Object.fromEntries(f.filter((x) => x.tipo === 'pasos').map((x) => [x.id, x.dato.n])), d.steps)
      const o = f.find((x) => x.tipo === 'objetivos').dato
      assert.deepEqual([o.sesiones, o.minutos, o.pasos, o.km], d.goals)
    })
    await paso('exportar, importar en una base vacía y comparar', async () => {
      await ir(p, 'mas/copia')
      const [baja] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Descargar copia/ }).click()])
      const ruta = await baja.path(), copia = JSON.parse(readFileSync(ruta, 'utf8'))
      const [ex] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: /Fuerza, serie a serie/ }).click()])
      const csv = readFileSync(await ex.path(), 'utf8')
      assert.equal(csv.trim().split('\r\n').length - 1, copia.totales.series)
      // Se vacía la base y se borra el almacenamiento del navegador: equivale a un dispositivo y un sitio nuevos.
      const antes = await servidorDatos(url), todo = (await (await fetch(url + '/api/registro')).json()).fichas
      const r = await fetch(url + '/api/registro', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: 'vaciar-prueba', entradas: todo.map((f) => ({ tipo: f.tipo, id: f.id, base: f.v, dato: null })) }) })
      assert.equal(r.status, 200); assert.equal((await servidorDatos(url)).length, 0)
      await p.evaluate(() => localStorage.clear()); await p.reload(); await ver(p, /0 sesiones/)
      const archivo = { name: 'copia.json', mimeType: 'application/json', buffer: readFileSync(ruta) }
      await p.setInputFiles('input[type=file]', archivo); await ver(p, 'Vista previa'); await foto(p, 'importar')
      await p.getByRole('button', { name: 'Cancelar' }).click(); assert.equal((await servidorDatos(url)).length, 0)
      await p.setInputFiles('input[type=file]', archivo); await p.getByRole('button', { name: /^Importar \d/ }).click(); await p.waitForTimeout(900); await guardado(p)
      const orden = (xs) => xs.map((f) => JSON.stringify([f.tipo, f.id, f.dato])).sort()
      assert.deepEqual(orden(await servidorDatos(url)), orden(antes))
      await p.setInputFiles('input[type=file]', archivo); await ver(p, 'Nada que importar'); await p.getByRole('button', { name: 'Cancelar' }).click()
    })
    await paso('medidas corporales: registrar, ocultar y eliminar', async () => {
      await ir(p, 'progreso/cuerpo'); await p.getByRole('button', { name: 'Mostrar' }).click()
      await p.getByRole('button', { name: 'Registrar medidas' }).click(); await p.getByLabel('Peso (kg)').fill('72,4')
      await p.locator('dialog[open]').getByRole('button', { name: 'Guardar' }).click(); await ver(p, /Peso 72,4 kg/)
      await ir(p, 'mas'); await p.getByRole('button', { name: /Eliminar las medidas/ }).click(); await p.getByRole('button', { name: 'Eliminar para siempre' }).click()
      await p.waitForTimeout(900); await guardado(p)
      assert.equal((await servidorDatos(url)).filter((f) => f.tipo === 'cuerpo').length, 0)
    })
  },

  // Todas las pantallas en tres anchos: sin desbordes, controles de 44 px y la acción principal a la vista.
  async pantallas({ p, paso }) {
    const sesion = 'sesion/leg-dia-' + clave(-3)
    await p.evaluate(() => (location.hash = '#/rutinas')); await p.getByRole('button', { name: 'Añadir a mis rutinas' }).first().click()
    await p.locator('.rutina').first().getByRole('button', { name: 'Empezar' }).click(); await p.waitForURL(/entreno/)
    const entreno = p.url().split('#/')[1]
    await p.locator('.bloque').first().getByRole('button', { name: /Marcar como hecha la serie 1/ }).click(); await guardado(p)
    const rutas = ['hoy', 'rutinas', entreno, sesion, 'calendario', 'progreso', 'ejercicio/cat-press-de-banca', 'progreso/mes', 'progreso/musculos', 'progreso/cardio', 'mas', 'mas/ejercicios', 'mas/copia', 'mas/objetivos']
    for (const [ancho, alto] of [[320, 568], [390, 844], [430, 932]]) await paso(`${ancho} px: ${rutas.length} pantallas`, async () => {
      await p.setViewportSize({ width: ancho, height: alto })
      const fallos = []
      for (const r of rutas) {
        await ir(p, r); await p.waitForTimeout(150)
        const x = await p.evaluate(() => ({
          ancho: document.documentElement.scrollWidth - innerWidth,
          pequenos: [...document.querySelectorAll('button,nav a,input,select,summary')].filter((e) => e.checkVisibility() && !e.closest('.nota,.saltar') && !e.matches('[type=checkbox],[type=file]')).map((e) => [e.getBoundingClientRect(), e]).filter(([b]) => b.width && (b.height < 43.5 || (b.width < 43.5 && !e_calendario(b)))).map(([b, e]) => `${e.className || e.tagName} «${(e.ariaLabel || e.textContent).slice(0, 25)}» ${Math.round(b.width)}×${Math.round(b.height)}`),
        })).catch((e) => ({ error: e.message }))
        if (x.error || x.ancho > 0 || x.pequenos.length) fallos.push([r, x])
        await foto(p, `${ancho}-${r.replaceAll('/', '_').replace(/entreno_.*/, 'entreno').replace(/sesion_.*/, 'sesion')}`, true)
      }
      assert.deepEqual(fallos, [])
      await ir(p, 'hoy'); const c = await p.getByRole('button', { name: 'Continuar' }).boundingBox()
      assert.ok(c.y + c.height < alto - 62, 'El botón principal queda fuera de la primera pantalla')
    })
    await paso('teclado abierto: el campo y «Anterior» siguen visibles y la barra se aparta', async () => {
      await ir(p, entreno); await p.setViewportSize({ width: 390, height: 844 })
      const campo = p.locator('.bloque').nth(3).locator('.numero').first()
      await campo.click(); await p.setViewportSize({ width: 390, height: 410 }); await p.waitForTimeout(200)
      await campo.evaluate((e) => e.scrollIntoView({ block: 'nearest' }))
      const b = await campo.boundingBox(), cab = await p.locator('.barra-entreno').boundingBox()
      assert.ok(b.y >= cab.y + cab.height - 1 && b.y + b.height <= 410, JSON.stringify([b, cab]))
      assert.equal(await p.locator('nav').isVisible(), false)
      assert.ok(await p.locator('.bloque').nth(3).locator('.previa').first().isVisible())
      await foto(p, 'teclado', false)
      await p.setViewportSize({ width: 390, height: 844 })
    })
    await paso('modo oscuro', async () => {
      await ir(p, 'mas'); await p.getByRole('button', { name: 'Oscuro' }).click()
      assert.equal(await p.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(12, 22, 19)')
      for (const r of ['hoy', entreno, 'ejercicio/cat-press-de-banca', 'progreso/musculos', 'calendario']) { await ir(p, r); await p.waitForTimeout(150); await foto(p, 'oscuro-' + r.split('/').slice(0, 1) + (r.includes('musc') ? '-musculos' : ''), true) }
    })
  },
}

const foto = async (p, nombre, entera = false) => { if (FOTOS) await p.screenshot({ path: join(FOTOS, nombre + '.png'), fullPage: entera }) }

async function parte(nombre, puerto) {
  const { chromium } = createRequire(import.meta.url)('playwright')
  const s = await servidor(puerto), navegador = await chromium.launch()
  let fallos = 0
  try {
    const contexto = await navegador.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: false, locale: 'es-ES', acceptDownloads: true })
    // Las columnas del calendario dependen del ancho: en 320 px miden unos 40 px y se compensan con 56 px de alto.
    await contexto.addInitScript(() => { window.e_calendario = (b) => b.height >= 44 && b.width >= 34 })
    const errores = []
    contexto.on('weberror', (e) => errores.push(e.error().message))
    contexto.on('console', (m) => m.type() === 'error' && !/Failed to load resource|ERR_INTERNET/.test(m.text()) && errores.push(m.text()))
    const p = await contexto.newPage()
    p.setDefaultTimeout(7000)
    await p.goto(s.url); await p.locator('.principal').waitFor()
    const paso = async (t, f) => {
      if (fallos) return
      try { await f(); console.log(`✔ ${nombre} · ${t}`) } catch (e) { fallos++; console.log(`✖ ${nombre} · ${t}\n${e.stack}`); for (const q of contexto.pages()) await q.screenshot({ path: join(FOTOS || join(RAIZ, '.wrangler'), 'fallo-' + nombre + '.png') }) }
    }
    await PARTES[nombre]({ p, url: s.url, paso, contexto, navegador })
    if (errores.length) { fallos++; console.log(`✖ ${nombre} · errores en la consola:\n` + [...new Set(errores)].join('\n')) }
  } finally { await navegador.close(); await s.cerrar() }
  return fallos
}

const pedida = process.argv[2]
if (pedida) process.exit((await parte(pedida, +(process.argv[3] || 8801))) ? 1 : 0)
const rs = await Promise.all(Object.keys(PARTES).map((n, i) => new Promise((ok) => spawn(process.execPath, [fileURLToPath(import.meta.url), n, String(8801 + i)], { stdio: 'inherit' }).on('exit', ok))))
process.exit(rs.some(Boolean) ? 1 : 0)
