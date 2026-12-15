-- Relaciones que faltaban en el modelo de datos (auditoría del 14-12-2026).
--
-- Qué hace:
-- 1. Borra formalia_workspaces: duplicado vacío de workspaces que ningún flujo escribe.
-- 2. Limpia referencias rotas para que las llaves foráneas nuevas validen.
-- 3. Añade las llaves foráneas que el código ya asumía, con índice en cada columna referenciante.
-- 4. Deja leer los lienzos de FormalIA de un proyecto a quienes ya pueden leer ese proyecto.
--
-- Referencias que siguen sin llave foránea a propósito:
-- - implementation_requests.project_id: guarda el proyecto propuesto (cli-…), que no existe hasta que el
--   equipo lo crea.
-- - implementation_requests.session_id/workspace_id, ai_usage_ledger.session_id/workspace_id: apuntan a
--   lienzos de visitantes que pueden no guardarse nunca.
-- - business_flow_versions.flow_id/owner_actor_id/implements_flow_id: son una foto del proceso y deben
--   sobrevivir si el original se borra (ver 20261215000100).
-- - interface_data_usage.attribute_id: guarda el nombre de la columna, no el id de data_model_attributes.
-- - formalia_sessions.workspace_id y web_blueprints.workspace_id: un visitante sin cuenta tiene un espacio
--   (ws_general o ws_<negocio>_xxxx) que solo se guarda en workspaces cuando guarda el lienzo en su cuenta.
-- - Columnas *user_id en texto: mezclan auth.users y portal_users, así que no hay una sola tabla destino.
--
-- workspaces.project_id y formalia_sessions.project_id quedan para 20261216000200, que pide un cambio previo
-- en la API.

-- ── 1. formalia_workspaces ────────────────────────────────────────
do $$
begin
  if to_regclass('public.formalia_workspaces') is not null then
    if exists (select 1 from public.formalia_workspaces) then
      raise exception 'formalia_workspaces tiene filas: pásalas a workspaces antes de borrarla';
    end if;
    drop table public.formalia_workspaces;
  end if;
end $$;

-- ── 2. Referencias rotas ──────────────────────────────────────────
-- Lienzos cuya sesión ya no existe (2 filas al auditar): el lienzo se queda en su espacio.
update public.canvases c
set session_id = null
where c.session_id is not null
  and not exists (select 1 from public.formalia_sessions s where s.session_id = c.session_id);

-- Sesiones que apuntan a una cotización borrada (1 fila al auditar).
update public.formalia_sessions s
set linked_quote_id = null
where s.linked_quote_id is not null
  and not exists (select 1 from public.quotes q where q.quote_id = s.linked_quote_id);

update public.quotes q
set web_blueprint_id = null
where q.web_blueprint_id is not null
  and not exists (select 1 from public.web_blueprints b where b.id = q.web_blueprint_id);

update public.implementation_requests r
set quote_id = null
where r.quote_id is not null
  and not exists (select 1 from public.quotes q where q.quote_id = r.quote_id);

update public.credit_redemptions r
set target_project_id = null
where r.target_project_id is not null
  and not exists (select 1 from public.projects p where p.id = r.target_project_id);

update public.business_flows f
set owner_actor_id = null
where f.owner_actor_id is not null
  and not exists (select 1 from public.actors a where a.id = f.owner_actor_id);

update public.agent_tasks t
set audit_log_id = null
where t.audit_log_id is not null
  and not exists (select 1 from public.system_audit_logs l where l.id = t.audit_log_id);

-- project_inbox_items.project_id y los project_id de Pathcom no se limpian: al auditar no había filas
-- huérfanas, y si aparecen, la llave foránea debe fallar en vez de borrar o mover conversaciones.

-- ── 3. Llaves foráneas ────────────────────────────────────────────
alter table public.canvases drop constraint if exists canvases_workspace_id_fkey;
alter table public.canvases
  add constraint canvases_workspace_id_fkey
  foreign key (workspace_id) references public.workspaces(id) on delete cascade;

alter table public.canvases drop constraint if exists canvases_session_id_fkey;
alter table public.canvases
  add constraint canvases_session_id_fkey
  foreign key (session_id) references public.formalia_sessions(session_id) on delete set null;

alter table public.formalia_sessions drop constraint if exists formalia_sessions_linked_quote_id_fkey;
alter table public.formalia_sessions
  add constraint formalia_sessions_linked_quote_id_fkey
  foreign key (linked_quote_id) references public.quotes(quote_id) on delete set null;

alter table public.quotes drop constraint if exists quotes_web_blueprint_id_fkey;
alter table public.quotes
  add constraint quotes_web_blueprint_id_fkey
  foreign key (web_blueprint_id) references public.web_blueprints(id) on delete set null;

alter table public.implementation_requests drop constraint if exists implementation_requests_quote_id_fkey;
alter table public.implementation_requests
  add constraint implementation_requests_quote_id_fkey
  foreign key (quote_id) references public.quotes(quote_id) on delete set null;

alter table public.project_inbox_items drop constraint if exists project_inbox_items_project_id_fkey;
alter table public.project_inbox_items
  add constraint project_inbox_items_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;

alter table public.pathcom_chat_messages drop constraint if exists pathcom_chat_messages_project_id_fkey;
alter table public.pathcom_chat_messages
  add constraint pathcom_chat_messages_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;

alter table public.pathcom_memories drop constraint if exists pathcom_memories_project_id_fkey;
alter table public.pathcom_memories
  add constraint pathcom_memories_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;

alter table public.pathcom_change_decisions drop constraint if exists pathcom_change_decisions_project_id_fkey;
alter table public.pathcom_change_decisions
  add constraint pathcom_change_decisions_project_id_fkey
  foreign key (project_id) references public.projects(id) on delete cascade;

alter table public.credit_redemptions drop constraint if exists credit_redemptions_target_project_id_fkey;
alter table public.credit_redemptions
  add constraint credit_redemptions_target_project_id_fkey
  foreign key (target_project_id) references public.projects(id) on delete set null;

alter table public.business_flows drop constraint if exists business_flows_owner_actor_id_fkey;
alter table public.business_flows
  add constraint business_flows_owner_actor_id_fkey
  foreign key (owner_actor_id) references public.actors(id) on delete set null;

alter table public.agent_tasks drop constraint if exists agent_tasks_audit_log_id_fkey;
alter table public.agent_tasks
  add constraint agent_tasks_audit_log_id_fkey
  foreign key (audit_log_id) references public.system_audit_logs(id) on delete set null;

-- Sin estos índices, borrar un proyecto, un actor o una cotización recorre la tabla entera.
create index if not exists idx_quotes_web_blueprint on public.quotes(web_blueprint_id) where web_blueprint_id is not null;
create index if not exists idx_impl_requests_quote on public.implementation_requests(quote_id) where quote_id is not null;
create index if not exists idx_pathcom_chat_project on public.pathcom_chat_messages(project_id) where project_id is not null;
create index if not exists idx_pathcom_memories_project on public.pathcom_memories(project_id) where project_id is not null;
create index if not exists idx_credit_redemptions_project on public.credit_redemptions(target_project_id) where target_project_id is not null;
create index if not exists idx_business_flows_owner_actor on public.business_flows(owner_actor_id) where owner_actor_id is not null;
create index if not exists idx_business_flows_implements on public.business_flows(implements_flow_id) where implements_flow_id is not null;
create index if not exists idx_agent_tasks_audit_log on public.agent_tasks(audit_log_id) where audit_log_id is not null;
create index if not exists idx_interface_roles_actor on public.interface_roles(actor_id) where actor_id is not null;
create index if not exists idx_project_members_invited_by on public.project_members(invited_by) where invited_by is not null;

-- ── 4. Lectura por pertenencia al proyecto ────────────────────────
-- Antes solo leían el dueño del espacio y el equipo. Las escrituras siguen pasando por la API.
drop policy if exists "workspaces_project_read" on public.workspaces;
create policy "workspaces_project_read"
  on public.workspaces
  for select
  to authenticated
  using (public.can_read_project(project_id));

drop policy if exists "canvases_project_read" on public.canvases;
create policy "canvases_project_read"
  on public.canvases
  for select
  to authenticated
  using (
    exists (
      select 1 from public.workspaces w
      where w.id = canvases.workspace_id
        and public.can_read_project(w.project_id)
    )
  );

drop policy if exists "web_blueprints_project_read" on public.web_blueprints;
create policy "web_blueprints_project_read"
  on public.web_blueprints
  for select
  to authenticated
  using (
    exists (
      select 1 from public.workspaces w
      where w.id = web_blueprints.workspace_id
        and public.can_read_project(w.project_id)
    )
  );

drop policy if exists "formalia_sessions_project_read" on public.formalia_sessions;
create policy "formalia_sessions_project_read"
  on public.formalia_sessions
  for select
  to authenticated
  using (
    public.can_read_project(project_id)
    or exists (
      select 1 from public.workspaces w
      where w.id = formalia_sessions.workspace_id
        and public.can_read_project(w.project_id)
    )
  );

drop policy if exists "formalia_artifacts_project_read" on public.formalia_artifact_versions;
create policy "formalia_artifacts_project_read"
  on public.formalia_artifact_versions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.formalia_sessions s
      left join public.workspaces w on w.id = s.workspace_id
      where s.session_id = formalia_artifact_versions.session_id
        and (public.can_read_project(s.project_id) or public.can_read_project(w.project_id))
    )
  );
