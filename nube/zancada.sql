-- Zancada en la nube. Pégalo entero en Supabase → SQL Editor → Run. Se puede ejecutar más de una vez.
-- Solo crea tablas y funciones que empiezan por «zancada_». No toca nada de tus otras aplicaciones.
begin;

create table if not exists public.zancada_fichas (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  tipo text not null check (tipo in ('ejercicio','rutina','sesion','cardio','pasos','objetivos','cuerpo','ajustes')),
  id text not null check (char_length(id) between 1 and 120),
  version integer not null check (version > 0),
  borrada boolean not null default false,
  dato jsonb,
  actualizada timestamptz not null default now(),
  primary key (user_id, tipo, id),
  constraint zancada_dato_valido check (
    case when borrada then dato is null
    else dato is not null and jsonb_typeof(dato) = 'object' and (dato->>'id') is not distinct from id and pg_column_size(dato) < 500000 end)
);
-- Cambios ya aplicados: si un envío llega dos veces, solo cuenta una.
create table if not exists public.zancada_cambios (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  id text not null check (char_length(id) between 8 and 80),
  creado timestamptz not null default now(),
  primary key (user_id, id)
);

-- Cada persona solo ve y escribe lo suyo. Sin iniciar sesión no se ve nada.
alter table public.zancada_fichas enable row level security;
alter table public.zancada_cambios enable row level security;
revoke all on public.zancada_fichas, public.zancada_cambios from public, anon, authenticated;
grant select, insert, update on public.zancada_fichas to authenticated;
grant select, insert, delete on public.zancada_cambios to authenticated;
drop policy if exists "zancada: lo propio" on public.zancada_fichas;
create policy "zancada: lo propio" on public.zancada_fichas for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "zancada: lo propio" on public.zancada_cambios;
create policy "zancada: lo propio" on public.zancada_cambios for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create or replace function public.zancada_leer() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('formato', 2, 'omitidos', '[]'::jsonb, 'fichas', coalesce(jsonb_agg(
    jsonb_build_object('tipo', f.tipo, 'id', f.id, 'v', f.version, 'borrada', f.borrada, 'dato', f.dato)), '[]'::jsonb))
  from public.zancada_fichas f where f.user_id = (select auth.uid())
$$;

-- Aplica un cambio entero o nada. Si otro dispositivo guardó antes, no escribe y devuelve lo que hay.
create or replace function public.zancada_guardar(cambio text, entradas jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  yo uuid := auth.uid();
  estado integer := 200;
  fichas jsonb;
begin
  if yo is null then raise exception 'Falta iniciar sesión' using errcode = '42501'; end if;
  if jsonb_typeof(entradas) is distinct from 'array' or jsonb_array_length(entradas) not between 1 and 20000 then
    raise exception 'Petición con formato incorrecto' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('zancada:' || yo::text, 0));
  if not exists (select 1 from public.zancada_cambios c where c.user_id = yo and c.id = cambio) then
    if exists (
      select 1 from jsonb_array_elements(entradas) e
      left join public.zancada_fichas f on f.user_id = yo and f.tipo = e->>'tipo' and f.id = e->>'id'
      where coalesce(f.version, 0) is distinct from (e->>'base')::integer
    ) then
      estado := 409;
    else
      insert into public.zancada_fichas as f (user_id, tipo, id, version, borrada, dato, actualizada)
        select yo, e->>'tipo', e->>'id', (e->>'base')::integer + 1, jsonb_typeof(e->'dato') is not distinct from 'null', nullif(e->'dato', 'null'::jsonb), now()
        from jsonb_array_elements(entradas) e
        on conflict (user_id, tipo, id) do update
          set version = excluded.version, borrada = excluded.borrada, dato = excluded.dato, actualizada = excluded.actualizada;
      insert into public.zancada_cambios (user_id, id) values (yo, cambio);
      delete from public.zancada_cambios c where c.user_id = yo and c.creado < now() - interval '90 days';
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('tipo', f.tipo, 'id', f.id, 'v', f.version, 'borrada', f.borrada, 'dato', f.dato)), '[]'::jsonb)
    into fichas
    from jsonb_array_elements(entradas) e
    join public.zancada_fichas f on f.user_id = yo and f.tipo = e->>'tipo' and f.id = e->>'id';
  return jsonb_build_object('estado', estado, 'fichas', fichas);
end $$;

revoke all on function public.zancada_leer(), public.zancada_guardar(text, jsonb) from public, anon;
grant execute on function public.zancada_leer(), public.zancada_guardar(text, jsonb) to authenticated;
notify pgrst, 'reload schema';
commit;
select 'Zancada: la nube está lista' as resultado;
