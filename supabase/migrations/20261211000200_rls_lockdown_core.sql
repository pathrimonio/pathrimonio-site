-- ============================================================================
-- Cierre de acceso público: bitácora, buzón, solicitudes de implementación,
-- cuotas y uso de la API
-- ============================================================================
-- Hoy estas tablas aceptan lectura y escritura de cualquiera con la clave
-- pública del sitio (políticas "using (true) / with check (true)" para anon y
-- authenticated). Después de esta migración:
--
--   system_audit_logs (bitácora): solo se agregan registros, nadie los edita
--     ni borra desde el navegador. Cada registro queda sellado con el correo de
--     la sesión que lo escribió (metadata.recorded_by_email). Lo leen el equipo,
--     quien lo escribió o figura como actor, y los dueños o miembros del
--     proyecto al que pertenece.
--   project_inbox_items (buzón): sin sesión no se toca la tabla; la página
--     pública lee, crea y vota por la API. Con sesión: se crean registros
--     abiertos y sin respuesta; los lee quien lo reportó, el equipo y los
--     dueños o miembros del proyecto; solo el equipo edita o borra.
--   implementation_requests (solicitudes): cada usuario crea y lee las suyas;
--     el equipo lee y gestiona todas.
--   api_key_quotas y api_usage_logs (cuotas y uso): solo la API con la llave
--     de servicio escribe; el equipo puede leer.
--
-- La API en Vercel y el MCP local usan la llave de servicio y no pasan por
-- estas reglas (requiere SUPABASE_SERVICE_ROLE_KEY en Vercel).
-- Usa public.is_portal_staff() y public.current_portal_user_id(), que ya
-- existen en la base.
-- ============================================================================

-- ¿La sesión actual es dueña o miembro del proyecto?
create or replace function public.can_read_project(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(target_project_id, '') <> ''
    and coalesce(auth.jwt() ->> 'email', '') <> ''
    and (
      exists (
        select 1 from public.projects p
        where p.id = target_project_id
          and (
            lower(coalesce(p.owner_email, '')) = lower(auth.jwt() ->> 'email')
            or (auth.uid() is not null and p.owner_user_id = auth.uid()::text)
          )
      )
      or exists (
        select 1 from public.project_members pm
        where pm.project_id = target_project_id
          and (
            pm.user_id = public.current_portal_user_id()
            or (auth.uid() is not null and pm.user_id = auth.uid()::text)
          )
      )
    );
$$;

revoke all on function public.can_read_project(text) from public;
grant execute on function public.can_read_project(text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- system_audit_logs (bitácora)
-- ----------------------------------------------------------------------------
create or replace function public.system_audit_logs_stamp_author()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is not null and coalesce(auth.jwt() ->> 'role', '') <> 'service_role' then
    new.metadata := coalesce(new.metadata, '{}'::jsonb)
      || jsonb_build_object('recorded_by_email', lower(coalesce(auth.jwt() ->> 'email', '')));
  end if;
  return new;
end;
$$;

drop trigger if exists system_audit_logs_stamp_author on public.system_audit_logs;
create trigger system_audit_logs_stamp_author
  before insert on public.system_audit_logs
  for each row execute function public.system_audit_logs_stamp_author();

alter table public.system_audit_logs enable row level security;

drop policy if exists auth_rw_system_audit_logs on public.system_audit_logs;
drop policy if exists system_audit_logs_insert on public.system_audit_logs;
drop policy if exists system_audit_logs_read on public.system_audit_logs;

create policy system_audit_logs_insert on public.system_audit_logs
  for insert to authenticated
  with check (true);

create policy system_audit_logs_read on public.system_audit_logs
  for select to authenticated
  using (
    public.is_portal_staff()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and (
        lower(coalesce(actor_email, '')) = lower(auth.jwt() ->> 'email')
        or lower(coalesce(metadata ->> 'recorded_by_email', '')) = lower(auth.jwt() ->> 'email')
      )
    )
    or public.can_read_project(coalesce(metadata ->> 'project_id', target_id))
  );

-- ----------------------------------------------------------------------------
-- project_inbox_items (buzón)
-- ----------------------------------------------------------------------------
alter table public.project_inbox_items enable row level security;

drop policy if exists project_inbox_select_all on public.project_inbox_items;
drop policy if exists project_inbox_insert_all on public.project_inbox_items;
drop policy if exists project_inbox_update_all on public.project_inbox_items;
drop policy if exists project_inbox_delete_all on public.project_inbox_items;
drop policy if exists project_inbox_read on public.project_inbox_items;
drop policy if exists project_inbox_insert on public.project_inbox_items;
drop policy if exists project_inbox_staff_insert on public.project_inbox_items;
drop policy if exists project_inbox_staff_update on public.project_inbox_items;
drop policy if exists project_inbox_staff_delete on public.project_inbox_items;

create policy project_inbox_read on public.project_inbox_items
  for select to authenticated
  using (
    public.is_portal_staff()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(coalesce(reporter_email, '')) = lower(auth.jwt() ->> 'email')
    )
    or public.can_read_project(project_id)
  );

-- Cualquier usuario con sesión reporta o sugiere, pero el registro nace
-- abierto, sin respuesta del equipo y sin votos.
create policy project_inbox_insert on public.project_inbox_items
  for insert to authenticated
  with check (
    coalesce(status, 'open') = 'open'
    and staff_response is null
    and reviewed_by is null
    and reviewed_at is null
    and coalesce(upvotes, 0) = 0
  );

create policy project_inbox_staff_insert on public.project_inbox_items
  for insert to authenticated
  with check (public.is_portal_staff());

create policy project_inbox_staff_update on public.project_inbox_items
  for update to authenticated
  using (public.is_portal_staff())
  with check (public.is_portal_staff());

create policy project_inbox_staff_delete on public.project_inbox_items
  for delete to authenticated
  using (public.is_portal_staff());

-- ----------------------------------------------------------------------------
-- implementation_requests (solicitudes de implementación web)
-- ----------------------------------------------------------------------------
alter table public.implementation_requests enable row level security;

drop policy if exists auth_rw_implementation_requests on public.implementation_requests;
drop policy if exists implementation_requests_owner_read on public.implementation_requests;
drop policy if exists implementation_requests_owner_insert on public.implementation_requests;
drop policy if exists implementation_requests_staff_rw on public.implementation_requests;

create policy implementation_requests_owner_read on public.implementation_requests
  for select to authenticated
  using (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(coalesce(user_email, '')) = lower(auth.jwt() ->> 'email')
  );

-- El usuario envía su solicitud; el estado lo mueve el equipo.
create policy implementation_requests_owner_insert on public.implementation_requests
  for insert to authenticated
  with check (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(coalesce(user_email, '')) = lower(auth.jwt() ->> 'email')
    and coalesce(status, 'enviada') = 'enviada'
    and assigned_collaborator is null
  );

create policy implementation_requests_staff_rw on public.implementation_requests
  for all to authenticated
  using (public.is_portal_staff())
  with check (public.is_portal_staff());

-- ----------------------------------------------------------------------------
-- api_key_quotas y api_usage_logs (cuotas y uso de la API de IA)
-- ----------------------------------------------------------------------------
alter table public.api_key_quotas enable row level security;
alter table public.api_usage_logs enable row level security;

drop policy if exists api_key_quotas_rw on public.api_key_quotas;
drop policy if exists api_key_quotas_staff_read on public.api_key_quotas;
drop policy if exists api_usage_logs_rw on public.api_usage_logs;
drop policy if exists api_usage_logs_staff_read on public.api_usage_logs;

create policy api_key_quotas_staff_read on public.api_key_quotas
  for select to authenticated
  using (public.is_portal_staff());

create policy api_usage_logs_staff_read on public.api_usage_logs
  for select to authenticated
  using (public.is_portal_staff());
