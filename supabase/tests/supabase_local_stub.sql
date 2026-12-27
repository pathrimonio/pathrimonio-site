-- Lo mínimo de Supabase para probar migraciones en un Postgres local desechable (nunca en producción).
-- Roles, auth.uid()/auth.jwt() leídos de request.jwt.claims como hace PostgREST, y las tablas de las que
-- dependen agent_tasks y development_plans. Datos de ejemplo inventados.
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

create schema if not exists auth;
grant usage on schema auth, public to anon, authenticated, service_role;

create or replace function auth.jwt() returns jsonb language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
$$;
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(auth.jwt() ->> 'sub', '')::uuid;
$$;
grant execute on all functions in schema auth to anon, authenticated, service_role;

do $$
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
end $$;

-- Como en Supabase: todo lo nuevo de public queda concedido a los tres roles.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;

create table if not exists public.projects (id text primary key, name text);
create table if not exists public.portal_users (id text primary key, email text, name text, role text);

create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.current_portal_user_id() returns text language sql stable security definer
set search_path = public as $$
  select id from public.portal_users where lower(email) = lower(auth.jwt() ->> 'email') limit 1;
$$;

create or replace function public.is_portal_admin() returns boolean language sql stable security definer
set search_path = public as $$
  select exists (
    select 1 from public.portal_users pu
    where lower(pu.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(coalesce(pu.role, '')) in ('admin', 'administrador', 'administrador sistémico')
  );
$$;
grant execute on function public.current_portal_user_id(), public.is_portal_admin() to anon, authenticated, service_role;
