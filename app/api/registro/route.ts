import {env} from 'cloudflare:workers'
import {aplicar,leerTodo} from '@/lib/zancada/almacen-servidor.mjs'
export const dynamic='force-dynamic'

const MAXIMO=12_000_000
const cabeceras={'Cache-Control':'private, no-store'}
const responder=(cuerpo:unknown,status=200)=>Response.json(cuerpo,{status,headers:cabeceras})
const fallo=(e:unknown)=>{
  console.error(e)
  const sinTabla=/no such table/i.test(String(e))||!env.DB
  return responder({error:sinTabla?'Falta aplicar la migración de la base de datos.':'Error interno al acceder al diario.'},503)
}

export async function GET(){
  try{return responder(await leerTodo(env.DB))}catch(e){return fallo(e)}
}

export async function POST(req:Request){
  if((req.headers.get('content-type')||'').split(';')[0]!=='application/json'||(req.headers.get('sec-fetch-site')||'same-origin')!=='same-origin')return responder({error:'Origen no permitido'},403)
  const texto=await req.text()
  if(texto.length>MAXIMO)return responder({error:'El envío es demasiado grande'},413)
  let cuerpo
  try{cuerpo=JSON.parse(texto)}catch{return responder({error:'JSON no válido'},400)}
  // Una pestaña con la versión anterior envía el diario entero. 409 le hace pedir que se recargue.
  if(cuerpo&&typeof cuerpo==='object'&&'runs' in cuerpo)return responder({error:'Recarga la página para usar la nueva versión'},409)
  try{const r=await aplicar(env.DB,cuerpo);return responder(r.cuerpo,r.estado)}catch(e){return fallo(e)}
}
