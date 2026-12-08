-- Migración 12: el nivel de permiso de cada IA conectada por MCP (D39).
--
-- Cada persona elige, para cada IA, uno de tres niveles:
--   · 'read'  Solo leer
--   · 'write' Leer y anotar: además puede crear filas
--   · 'full'  Control total: además puede editar y borrar, como en la app
--
-- El nivel lo hace cumplir la BASE, no la Edge Function: el token que recibe
-- una IA es un JWT normal de la persona y con él se podría hablar directo con
-- la API, saltándose la función. Por eso cada tabla gana tres políticas
-- RESTRICTIVAS (se suman con AND a las que ya existen): con una sesión normal
-- de la app no cambian nada; con un token de OAuth (el JWT trae `client_id`)
-- piden el nivel que corresponde.
--
-- RLS entre cuentas no cambia: una IA con control total sigue sin ver ni
-- tocar nada de otra persona.

-- ---------------------------------------------------------------------------
-- 1 · mcp_grants: el nivel de cada IA de cada persona
-- ---------------------------------------------------------------------------
create table public.mcp_grants (
  id         uuid        primary key default gen_random_uuid(),
  user_id    uuid        not null references auth.users (id) on delete cascade,

  -- El id del cliente OAuth (el `client_id` del token). Texto: lo pone Supabase Auth.
  client_id  text        not null check (char_length(client_id) between 1 and 100),
  level      text        not null default 'read'
                         check (level in ('read', 'write', 'full')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint mcp_grants_user_client_key unique (user_id, client_id)
);

comment on table public.mcp_grants is
  'Nivel de permiso de cada IA conectada por MCP (D39). Sin fila, la IA solo lee.';

create trigger mcp_grants_set_updated_at
  before update on public.mcp_grants
  for each row execute function public.set_updated_at();

alter table public.mcp_grants enable row level security;

create policy "mcp_grants_select" on public.mcp_grants
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "mcp_grants_insert" on public.mcp_grants
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "mcp_grants_update" on public.mcp_grants
  for update to authenticated using ((select auth.uid()) = user_id)
                              with check ((select auth.uid()) = user_id);
create policy "mcp_grants_delete" on public.mcp_grants
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.mcp_grants to authenticated;
revoke all on public.mcp_grants from anon;

-- Una persona no conecta cientos de IA. El tope evita llenar la base a propósito (regla 9).
create trigger mcp_grants_row_cap
  after insert on public.mcp_grants
  referencing new table as new_rows
  for each statement execute function public.enforce_row_cap('50');

-- ---------------------------------------------------------------------------
-- 2 · mcp_allows(acción): ¿puede este token hacer esto?
-- ---------------------------------------------------------------------------
-- · Sin `client_id` en el JWT (la sesión normal de la app): siempre sí.
-- · Con `client_id` (una IA): según su nivel. Sin fila en mcp_grants, 'read'.
-- · 'admin' (cambiar niveles): nunca para una IA. Si no, una IA de solo
--   lectura podría subirse a sí misma a control total.
--
-- security invoker: lee mcp_grants con la sesión de quien llama, así que RLS
-- garantiza que solo mira los niveles de esa persona. stable + el `(select …)`
-- de las políticas hace que se evalúe una vez por consulta y no por fila (D19).
create function public.mcp_allows(action text)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select case
    when (select auth.jwt() ->> 'client_id') is null then true
    when action = 'admin' then false
    else coalesce(
      (select case action
                when 'insert' then g.level in ('write', 'full')
                else g.level = 'full'
              end
       from public.mcp_grants g
       where g.user_id = (select auth.uid())
         and g.client_id = (select auth.jwt() ->> 'client_id')),
      false)
  end
$$;

-- La llaman las políticas con los permisos de quien consulta: authenticated
-- necesita execute. No revela nada: responde sobre el propio token.
revoke execute on function public.mcp_allows(text) from public, anon;
grant execute on function public.mcp_allows(text) to authenticated;

-- ---------------------------------------------------------------------------
-- 3 · Las políticas restrictivas, tres por tabla
-- ---------------------------------------------------------------------------
-- Leer no se restringe: los tres niveles leen.
do $$
declare
  t text;
begin
  foreach t in array array[
    'profiles', 'imports', 'envelopes', 'movements', 'period_closures',
    'schedule_blocks', 'schedule_slots', 'task_categories', 'tasks',
    'exercises', 'routines', 'routine_exercises', 'workouts', 'workout_sets',
    'body_measurements'
  ] loop
    execute format(
      'create policy %I on public.%I as restrictive for insert to authenticated
         with check ((select public.mcp_allows(''insert'')))',
      t || '_mcp_insert', t);
    execute format(
      'create policy %I on public.%I as restrictive for update to authenticated
         using ((select public.mcp_allows(''update''))) with check ((select public.mcp_allows(''update'')))',
      t || '_mcp_update', t);
    execute format(
      'create policy %I on public.%I as restrictive for delete to authenticated
         using ((select public.mcp_allows(''delete'')))',
      t || '_mcp_delete', t);
  end loop;
end
$$;

-- mcp_grants: una IA no cambia niveles, ni el suyo ni el de otra.
create policy "mcp_grants_mcp_insert" on public.mcp_grants as restrictive
  for insert to authenticated with check ((select public.mcp_allows('admin')));
create policy "mcp_grants_mcp_update" on public.mcp_grants as restrictive
  for update to authenticated using ((select public.mcp_allows('admin')))
                              with check ((select public.mcp_allows('admin')));
create policy "mcp_grants_mcp_delete" on public.mcp_grants as restrictive
  for delete to authenticated using ((select public.mcp_allows('admin')));

-- ---------------------------------------------------------------------------
-- 4 · Borrar la cuenta no se delega
-- ---------------------------------------------------------------------------
-- Igual que en la migración 11, más una línea: con un token de una IA, ni
-- siquiera con control total. Borrar la cuenta (y exportar) son de la
-- persona, con su doble confirmación en la app (D30, D39).
-- `create or replace` conserva los permisos que puso la migración 11.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := (select auth.uid());
begin
  if me is null then
    raise exception 'Hace falta una sesión para borrar la cuenta'
      using errcode = '42501';
  end if;
  if (select auth.jwt() ->> 'client_id') is not null then
    raise exception 'La cuenta solo se borra desde la app, no desde una IA conectada'
      using errcode = '42501';
  end if;
  delete from auth.users where id = me;
end;
$$;
