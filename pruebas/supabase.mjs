// Supabase de mentira: el SQL real (nube/zancada.sql) sobre PostgreSQL en memoria, con cuentas ficticias.
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

export const ANA = '00000000-0000-4000-8000-00000000000a', BETO = '00000000-0000-4000-8000-00000000000b'
export const SQL = readFileSync(new URL('../nube/zancada.sql', import.meta.url), 'utf8')
export async function base({ preparada = true } = {}) {
  const db = new PGlite()
  await db.exec(`create role anon nologin; create role authenticated nologin; create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth, public to anon, authenticated; grant execute on all functions in schema auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    create table public.user_state (user_id uuid primary key, state jsonb); insert into public.user_state values ('${ANA}', '{"tareas":[1]}');
    insert into auth.users values ('${ANA}'), ('${BETO}');`)
  if (preparada) await db.exec(SQL)
  return db
}
/** Ejecuta una consulta como la haría la API: con el rol y la persona del token. */
export const como = (db, uid, sql, args = []) => db.transaction(async (tx) => {
  await tx.exec(`set local role ${uid ? 'authenticated' : 'anon'}; select set_config('request.jwt.claim.sub', '${uid ?? ''}', true);`)
  return (await tx.query(sql, args)).rows
})
/** Responde como PostgREST a /rest/v1/rpc/… */
export async function rpc(db, uid, nombre, args) {
  try {
    const [f] = nombre === 'zancada_leer' ? await como(db, uid, 'select public.zancada_leer() r') : await como(db, uid, 'select public.zancada_guardar($1, $2::text::jsonb) r', [args.cambio, JSON.stringify(args.entradas)])
    return [200, f.r]
  } catch (e) {
    if (e.code === '42883') return [404, { code: 'PGRST202', message: e.message }]
    return [e.code === '42501' ? (uid ? 403 : 401) : 400, { code: e.code, message: e.message }]
  }
}
