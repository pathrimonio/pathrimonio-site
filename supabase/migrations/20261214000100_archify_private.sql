-- Archify deja de ser público.
-- Antes, la política "read_all" dejaba leer cualquier diagrama de arquitectura con la clave anónima del sitio.
-- Ahora solo lo lee quien inició sesión y es dueño o miembro del proyecto, o es del equipo del portal.
-- La escritura no cambia (can_write_project, de la migración 20261211000300).

alter table public.project_architecture_artifacts enable row level security;

drop policy if exists "read_all" on public.project_architecture_artifacts;
drop policy if exists "read_project_members" on public.project_architecture_artifacts;
create policy "read_project_members" on public.project_architecture_artifacts
  for select to authenticated
  using (public.is_portal_staff() or public.can_read_project(project_id));

revoke select on public.project_architecture_artifacts from anon;
