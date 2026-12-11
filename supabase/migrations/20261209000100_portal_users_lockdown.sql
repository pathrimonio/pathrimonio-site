-- ============================================================================
-- Cierre de public.portal_users (lista de usuarios y roles del portal)
-- ============================================================================
-- Problema: la política "write_authenticated" (ALL, using true / check true)
-- deja que cualquier cuenta con sesión cambie su propio rol a Admin o edite la
-- fila de otra persona, y "read_all" deja leer correos y saldos sin sesión.
-- Como el registro es público, cualquiera podía darse rol de administrador.
--
-- Después de esta migración:
--   * Sin sesión (anon): no lee ni escribe nada.
--   * Con sesión: lee y edita solo su propia fila (por el correo del token).
--     No puede cambiar rol, permisos, estado, saldo de créditos, meses de
--     bonificación, correo ni id: el disparador conserva los valores previos.
--   * Una cuenta nueva solo puede crear su propia fila, y siempre nace como
--     "Usuario Registrado", con créditos y bonificación en 0.
--   * El equipo (is_portal_staff) puede leer todas las filas.
--   * Solo un administrador (is_portal_admin) puede crear, editar o borrar
--     filas ajenas y cambiar roles o saldos.
--   * La API en Vercel y el MCP local usan la llave de servicio y no pasan por
--     estas reglas (requiere SUPABASE_SERVICE_ROLE_KEY en Vercel).
--
-- Es independiente de las migraciones de FormalIA y se puede aplicar antes.
-- ============================================================================

-- Administradores reales del portal (más estricto que is_portal_staff).
create or replace function public.is_portal_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.portal_users pu
    where lower(pu.email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      and coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(coalesce(pu.role, '')) in ('admin', 'administrador', 'administrador sistémico')
  );
$$;

revoke all on function public.is_portal_admin() from public;
grant execute on function public.is_portal_admin() to anon, authenticated, service_role;

-- Protege los campos sensibles cuando quien escribe es un usuario final que
-- no es administrador. La llave de servicio y el dueño de la base no pasan por
-- aquí (no traen auth.uid()).
create or replace function public.portal_users_guard_privileged_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_is_end_user boolean := auth.uid() is not null
    and coalesce(auth.jwt() ->> 'role', '') <> 'service_role';
begin
  if not v_is_end_user or public.is_portal_admin() then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.role := 'Usuario Registrado';
    new.status := 'active';
    new.credit_balance_usd := 0;
    new.bonus_role_months := 0;
    new.partner_since := null;
    new.permissions := array['read', 'write', 'create_workspace', 'implement_web', 'send_quote'];
    new.email := lower(trim(new.email));
  elsif tg_op = 'UPDATE' then
    new.id := old.id;
    new.email := old.email;
    new.role := old.role;
    new.permissions := old.permissions;
    new.status := old.status;
    new.credit_balance_usd := old.credit_balance_usd;
    new.bonus_role_months := old.bonus_role_months;
    new.partner_since := old.partner_since;
    new.referred_by_code := old.referred_by_code;
  end if;

  return new;
end;
$$;

drop trigger if exists portal_users_guard_privileged_fields on public.portal_users;
create trigger portal_users_guard_privileged_fields
  before insert or update on public.portal_users
  for each row execute function public.portal_users_guard_privileged_fields();

alter table public.portal_users enable row level security;

drop policy if exists read_all on public.portal_users;
drop policy if exists write_authenticated on public.portal_users;
drop policy if exists portal_users_self_read on public.portal_users;
drop policy if exists portal_users_staff_read on public.portal_users;
drop policy if exists portal_users_self_insert on public.portal_users;
drop policy if exists portal_users_self_update on public.portal_users;
drop policy if exists portal_users_admin_write on public.portal_users;

-- Leer: la propia fila.
create policy portal_users_self_read on public.portal_users
  for select to authenticated
  using (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(email) = lower(auth.jwt() ->> 'email')
  );

-- Leer: el equipo ve toda la lista (panel de administración, asignaciones).
create policy portal_users_staff_read on public.portal_users
  for select to authenticated
  using (public.is_portal_staff());

-- Crear: solo la propia fila, con el correo del token.
create policy portal_users_self_insert on public.portal_users
  for insert to authenticated
  with check (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(email) = lower(auth.jwt() ->> 'email')
  );

-- Editar: solo la propia fila (el disparador protege rol, permisos y saldos).
create policy portal_users_self_update on public.portal_users
  for update to authenticated
  using (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(email) = lower(auth.jwt() ->> 'email')
  )
  with check (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(email) = lower(auth.jwt() ->> 'email')
  );

-- Administradores: todo sobre cualquier fila.
create policy portal_users_admin_write on public.portal_users
  for all to authenticated
  using (public.is_portal_admin())
  with check (public.is_portal_admin());
