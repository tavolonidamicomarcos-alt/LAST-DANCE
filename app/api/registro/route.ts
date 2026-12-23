import {getDb} from '@/db'
import {diary} from '@/db/schema'
import {eq} from 'drizzle-orm'
export const dynamic='force-dynamic'
export async function GET(){
const [row]=await getDb().select().from(diary)
return Response.json(row?{...JSON.parse(row.data),v:row.version}:{v:0,goals:[3,90,10000,8],steps:{},runs:[]},{headers:{'Cache-Control':'no-store'}})
}
export async function POST(req:Request){
if(req.headers.get('content-type')!=='application/json'||(req.headers.get('sec-fetch-site')||'same-origin')!=='same-origin')return new Response(null,{status:403})
const {v,...body}=await req.json()
if(!Array.isArray(body.runs)||!body.steps||body.goals?.length!==4)return new Response(null,{status:400})
const data=JSON.stringify(body),version=v+1
const rows=await getDb().insert(diary).values({id:1,data,version}).onConflictDoUpdate({target:diary.id,set:{version,data},setWhere:eq(diary.version,v)}).returning({version:diary.version})
return new Response(null,{status:rows.length?204:409})
}
