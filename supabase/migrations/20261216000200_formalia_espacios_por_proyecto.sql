-- Los espacios y lienzos de FormalIA pertenecen a un proyecto: llave foránea a projects.
--
-- REQUISITO antes de aplicar: desplegar la API con resolveStoredProjectId (api/_lib/store.js), que guarda
-- project_id = null cuando el proyecto no existe en projects. Con la API anterior, un lienzo guardado con un
-- proyecto que solo vive en el navegador pierde en silencio su espacio y su proyecto (reintenta sin esas columnas).
--
-- on delete set null: borrar un proyecto no debe borrar los lienzos de procesos del cliente; quedan en el
-- espacio y siguen visibles para su dueño.

-- Backfill: espacios cuyo proyecto ya no existe (1 al auditar: ws_proj_cli-transportes-del-norte-sac-fia-2026-4410,
-- un proyecto propuesto desde una solicitud de implementación que nunca se creó).
update public.workspaces w
set project_id = null
where w.project_id is not null
  and not exists (select 1 from public.projects p where p.id = w.project_id);

update public.formalia_sessions s
set project_id = null
where s.project_id is not null
  and not exists (select 1 from public.projects p where p.id = s.project_id);

alter table public.workspaces drop constraint if exists workspaces_project_id_fkey;
alter table public.workspaces
  add constraint workspaces_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;

create index if not exists idx_workspaces_project on public.workspaces(project_id) where project_id is not null;

alter table public.formalia_sessions drop constraint if exists formalia_sessions_project_id_fkey;
alter table public.formalia_sessions
  add constraint formalia_sessions_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete set null;
