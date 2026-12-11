-- Cierra la escritura de requisitos: hasta ahora cualquier persona con sesión
-- (incluidos quienes se registran solos) podía crear, cambiar o borrar
-- proyectos, actores, historias, tablas, interfaces, flujos, reglas y archivos
-- de cualquier proyecto.
--
-- Después de esta migración pueden escribir:
--   - el equipo (is_portal_staff()), en todos los proyectos;
--   - el dueño del proyecto (projects.owner_email u owner_user_id);
--   - los miembros con rol 'owner' o 'editor' en project_members.
-- La lectura no cambia (sigue abierta como hoy).
-- El servidor usa la llave de servicio y no pasa por estas reglas.

-- 1. Funciones de apoyo ------------------------------------------------------

create or replace function public.can_edit_project(target_project_id text)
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
          and pm.role in ('owner', 'editor')
          and (
            pm.user_id = public.current_portal_user_id()
            or (auth.uid() is not null and pm.user_id = auth.uid()::text)
          )
      )
    );
$$;

create or replace function public.can_write_project(target_project_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.is_portal_staff() or public.can_edit_project(target_project_id);
$$;

revoke all on function public.can_edit_project(text) from public;
revoke all on function public.can_write_project(text) from public;
grant execute on function public.can_edit_project(text) to authenticated, service_role;
grant execute on function public.can_write_project(text) to authenticated, service_role;

-- 2. Proyectos -----------------------------------------------------------------

-- Quien no es del equipo no puede pasarle su proyecto a otra persona.
create or replace function public.projects_guard_owner_fields()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(auth.jwt() ->> 'role', '') = 'service_role' or public.is_portal_staff() then
    return new;
  end if;
  new.owner_email := old.owner_email;
  new.owner_user_id := old.owner_user_id;
  return new;
end;
$$;

drop trigger if exists projects_guard_owner_fields on public.projects;
create trigger projects_guard_owner_fields
  before update on public.projects
  for each row execute function public.projects_guard_owner_fields();

drop policy if exists write_authenticated on public.projects;
drop policy if exists projects_insert on public.projects;
drop policy if exists projects_update on public.projects;
drop policy if exists projects_delete on public.projects;

-- Crear: el equipo, o cualquier persona con sesión si el proyecto queda a su nombre.
create policy projects_insert on public.projects
  for insert to authenticated
  with check (
    public.is_portal_staff()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(coalesce(owner_email, '')) = lower(auth.jwt() ->> 'email')
    )
  );

create policy projects_update on public.projects
  for update to authenticated
  using (public.can_write_project(id))
  with check (public.can_write_project(id));

-- Borrar: el equipo o el dueño (no los editores invitados).
create policy projects_delete on public.projects
  for delete to authenticated
  using (
    public.is_portal_staff()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and (
        lower(coalesce(owner_email, '')) = lower(auth.jwt() ->> 'email')
        or (auth.uid() is not null and owner_user_id = auth.uid()::text)
      )
    )
  );

-- 3. Tablas con project_id -------------------------------------------------

do $$
declare
  t text;
begin
  foreach t in array array[
    'actors', 'stories', 'data_models', 'interfaces', 'business_flows', 'business_rules',
    'files', 'file_records', 'project_tree_nodes', 'project_architecture_artifacts'
  ] loop
    if to_regclass(format('public.%I', t)) is null then
      continue;
    end if;
    execute format('drop policy if exists write_authenticated on public.%I', t);
    execute format('drop policy if exists %I on public.%I', t || '_project_write', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (public.can_write_project(project_id)) '
      'with check (public.can_write_project(project_id))',
      t || '_project_write', t
    );
  end loop;
end $$;

-- 4. Tablas hijas (sin project_id propio) ------------------------------------

drop policy if exists write_authenticated on public.story_criteria;
drop policy if exists story_criteria_project_write on public.story_criteria;
create policy story_criteria_project_write on public.story_criteria
  for all to authenticated
  using (exists (select 1 from public.stories s where s.id = story_id and public.can_write_project(s.project_id)))
  with check (exists (select 1 from public.stories s where s.id = story_id and public.can_write_project(s.project_id)));

drop policy if exists write_authenticated on public.data_model_attributes;
drop policy if exists data_model_attributes_project_write on public.data_model_attributes;
create policy data_model_attributes_project_write on public.data_model_attributes
  for all to authenticated
  using (exists (select 1 from public.data_models d where d.id = data_model_id and public.can_write_project(d.project_id)))
  with check (exists (select 1 from public.data_models d where d.id = data_model_id and public.can_write_project(d.project_id)));

drop policy if exists write_authenticated on public.interface_data_usage;
drop policy if exists interface_data_usage_project_write on public.interface_data_usage;
create policy interface_data_usage_project_write on public.interface_data_usage
  for all to authenticated
  using (exists (select 1 from public.interfaces i where i.id = interface_id and public.can_write_project(i.project_id)))
  with check (exists (select 1 from public.interfaces i where i.id = interface_id and public.can_write_project(i.project_id)));

drop policy if exists write_authenticated on public.interface_roles;
drop policy if exists interface_roles_project_write on public.interface_roles;
create policy interface_roles_project_write on public.interface_roles
  for all to authenticated
  using (exists (select 1 from public.interfaces i where i.id = interface_id and public.can_write_project(i.project_id)))
  with check (exists (select 1 from public.interfaces i where i.id = interface_id and public.can_write_project(i.project_id)));

-- 5. Módulos de interfaz (lista global de nombres) ---------------------------
-- Cualquier persona con sesión puede agregar un nombre; solo el equipo cambia o borra.

drop policy if exists write_authenticated on public.interface_modules;
drop policy if exists interface_modules_insert on public.interface_modules;
drop policy if exists interface_modules_staff_write on public.interface_modules;
create policy interface_modules_insert on public.interface_modules
  for insert to authenticated
  with check (coalesce(auth.jwt() ->> 'email', '') <> '');
create policy interface_modules_staff_write on public.interface_modules
  for all to authenticated
  using (public.is_portal_staff())
  with check (public.is_portal_staff());
