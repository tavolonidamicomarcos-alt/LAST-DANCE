// Fusión a tres bandas: qué cambié yo y qué cambió la otra sesión desde la misma base.
const esObjeto = (x) => x !== null && typeof x === 'object' && !Array.isArray(x)
const conId = (x) => Array.isArray(x) && x.every((e) => esObjeto(e) && 'id' in e)

export function iguales(a, b) {
  if (a === b) return true
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => iguales(x, b[i]))
  if (!esObjeto(a) || !esObjeto(b)) return false
  const ks = new Set([...Object.keys(a), ...Object.keys(b)])
  return [...ks].every((k) => iguales(a[k], b[k]))
}

/**
 * Combina `mia` y `otra` partiendo de `antes`. Si las dos cambiaron lo mismo de forma
 * distinta, conserva `otra` y anota la ruta en `choques`: nunca pisa en silencio.
 */
export function fusionar(antes, mia, otra, ruta = '', choques = []) {
  let valor
  if (iguales(mia, otra) || iguales(mia, antes)) valor = otra
  else if (iguales(otra, antes)) valor = mia
  else if (esObjeto(mia) && esObjeto(otra)) {
    valor = {}
    const base = esObjeto(antes) ? antes : {}
    for (const k of new Set([...Object.keys(otra), ...Object.keys(mia)])) {
      const r = fusionar(base[k], mia[k], otra[k], ruta ? ruta + '.' + k : k, choques).valor
      if (r !== undefined) valor[k] = r
    }
  } else if (conId(mia) && conId(otra) && (antes === undefined || conId(antes))) {
    valor = listas(antes ?? [], mia, otra, ruta, choques)
  } else {
    choques.push(ruta || 'todo')
    valor = otra
  }
  return { valor, choques }
}

function listas(antes, mia, otra, ruta, choques) {
  const m = (xs) => new Map(xs.map((x) => [x.id, x]))
  const A = m(antes), M = m(mia), O = m(otra)
  const queda = new Map()
  for (const id of new Set([...O.keys(), ...M.keys()])) {
    const a = A.get(id), x = M.get(id), y = O.get(id)
    if (x && y) queda.set(id, fusionar(a, x, y, `${ruta}[${id}]`, choques).valor)
    else if (!a) queda.set(id, x ?? y) // añadido en un solo lado
    else if (iguales(a, x ?? y)) continue // borrado en un lado, intacto en el otro
    else {
      choques.push(`${ruta}[${id}]`) // borrado en un lado, editado en el otro: no se pierde
      queda.set(id, x ?? y)
    }
  }
  const orden = (xs) => xs.filter((x) => A.has(x.id)).map((x) => x.id)
  const comunes = orden(antes).filter((id) => M.has(id)).join()
  const mando = orden(mia).join() !== comunes ? [mia, otra] : [otra, mia] // manda quien reordenó
  const ids = mando[0].map((x) => x.id)
  for (const x of mando[1]) if (!ids.includes(x.id)) ids.push(x.id)
  return ids.filter((id) => queda.has(id)).map((id) => queda.get(id))
}
