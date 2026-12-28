-- ============================================================================
-- Anclas de historias, procesos, reglas y tablas (fase 4)
-- ============================================================================
-- Un ancla dice qué archivo del repositorio implementa un elemento. No guarda contenido.
-- Un agente puede proponerla, pero solo cuenta cuando una persona la confirma: si no, podría subir el nivel
-- apuntando a cualquier archivo. La comprobación de que el archivo existe la escribe solo el servidor, en una
-- tabla aparte.
--
-- Aditiva e idempotente. Necesita 20261227000300_status_decisions.sql. Si se vuelve a ejecutar la 000300,
-- hay que volver a ejecutar esta. Se revierte con supabase/rollbacks/20261227000400_element_anchors.down.sql.
-- ============================================================================

-- ── 1. Anclas ───────────────────────────────────────────────────────────────
create table if not exists public.element_anchors (
  id                    bigint generated always as identity primary key,
  project_id            text not null references public.projects(id) on delete cascade,
  item_type             text not null check (item_type in ('story', 'flow', 'rule', 'data_model')),
  item_id               text not null,
  repository_id         uuid not null references public.project_repositories(id) on delete cascade,
  path                  text not null check (
                          length(path) between 1 and 400
                          and path !~ '(^/|/$|//|\\|[[:cntrl:]]|(^|/)\.{1,2}(/|$))'
                        ),
  symbol                text check (symbol ~ '^[A-Za-z_$][A-Za-z0-9_$.]{0,119}$'),
  proposed_by_name      text,
  proposed_by_agent     boolean not null default false,
  proposed_at           timestamptz not null default now(),
  confirmed_by_user_id  text,
  confirmed_by_name     text,
  confirmed_at          timestamptz,
  removed_by_user_id    text,
  removed_by_name       text,
  removed_at            timestamptz
);

create unique index if not exists uq_element_anchors_active
  on public.element_anchors (item_type, item_id, repository_id, path, (coalesce(symbol, ''))) where removed_at is null;
create index if not exists idx_element_anchors_repository on public.element_anchors (repository_id) where removed_at is null;

create or replace function public.anchor_element_project(p_item_type text, p_item_id text)
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_project text;
begin
  if p_item_type = 'story' then
    select project_id into v_project from public.stories where id = p_item_id;
  elsif p_item_type = 'flow' then
    select project_id into v_project from public.business_flows where id = p_item_id;
  elsif p_item_type = 'rule' then
    select project_id into v_project from public.business_rules where id = p_item_id;
  elsif p_item_type = 'data_model' then
    select project_id into v_project from public.data_models where id = p_item_id;
  end if;
  return v_project;
end;
$$;
revoke all on function public.anchor_element_project(text, text) from public, anon, authenticated;

create or replace function public.element_anchors_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_person boolean := false;
  v_user_id text;
  v_name text;
  v_row public.element_anchors;
begin
  if public.is_person_session() then
    v_person := public.is_portal_staff();
  end if;
  if v_person then
    v_user_id := public.current_portal_user_id();
    v_name := (select coalesce(pu.name, pu.email) from public.portal_users pu where pu.id = v_user_id);
  end if;

  if tg_op = 'INSERT' then
    if public.anchor_element_project(new.item_type, new.item_id) is distinct from new.project_id then
      raise exception 'No existe % en el proyecto indicado.', new.item_id;
    end if;
    if not exists (select 1 from public.project_repositories r where r.id = new.repository_id and r.project_id = new.project_id) then
      raise exception 'El repositorio no está registrado en este proyecto.';
    end if;
    new.proposed_at := now();
    new.proposed_by_agent := not public.is_person_session();
    if v_person then new.proposed_by_name := v_name; end if;
    -- Confirmar exige persona del equipo; cualquier otra alta queda como propuesta.
    if v_person and new.confirmed_at is not null then
      new.confirmed_at := now();
      new.confirmed_by_user_id := v_user_id;
      new.confirmed_by_name := v_name;
    else
      new.confirmed_at := null;
      new.confirmed_by_user_id := null;
      new.confirmed_by_name := null;
    end if;
    new.removed_at := null;
    new.removed_by_user_id := null;
    new.removed_by_name := null;
    return new;
  end if;

  if not v_person then
    raise exception 'Solo una persona del equipo confirma o quita un ancla, desde el portal. Los agentes no.';
  end if;
  if old.removed_at is not null then
    raise exception 'El ancla ya se quitó.';
  end if;
  v_row := old;
  if new.removed_at is not null then
    v_row.removed_at := now();
    v_row.removed_by_user_id := v_user_id;
    v_row.removed_by_name := v_name;
  elsif new.confirmed_at is not null and old.confirmed_at is null then
    v_row.confirmed_at := now();
    v_row.confirmed_by_user_id := v_user_id;
    v_row.confirmed_by_name := v_name;
  else
    raise exception 'Un ancla solo se confirma o se quita; para cambiar la ruta, quítala y crea otra.';
  end if;
  return v_row;
end;
$$;

drop trigger if exists trg_element_anchors_guard on public.element_anchors;
create trigger trg_element_anchors_guard before insert or update on public.element_anchors
  for each row execute function public.element_anchors_guard();

alter table public.element_anchors enable row level security;

drop policy if exists element_anchors_read on public.element_anchors;
create policy element_anchors_read
  on public.element_anchors for select to authenticated
  using (public.can_write_project(project_id));

drop policy if exists element_anchors_insert on public.element_anchors;
create policy element_anchors_insert
  on public.element_anchors for insert to authenticated
  with check (public.can_write_project(project_id));

drop policy if exists element_anchors_update on public.element_anchors;
create policy element_anchors_update
  on public.element_anchors for update to authenticated
  using (public.is_portal_staff() and public.is_person_session())
  with check (public.is_portal_staff() and public.is_person_session());

-- Sin borrado: quitar deja rastro.
revoke all on public.element_anchors from anon, authenticated, service_role;
grant select on public.element_anchors to authenticated, service_role;
grant insert (project_id, item_type, item_id, repository_id, path, symbol, proposed_by_name, confirmed_at)
  on public.element_anchors to authenticated, service_role;
grant update (confirmed_at, removed_at) on public.element_anchors to authenticated;

-- El MCP propone por aquí y por eso no necesita leer ni escribir las tablas.
create or replace function public.propose_element_anchor(
  p_project_id text,
  p_item_type text,
  p_item_id text,
  p_repository text,
  p_path text,
  p_symbol text default null,
  p_agent text default null
)
returns public.element_anchors
language plpgsql
security definer
set search_path = public
as $$
declare
  v_repository uuid;
  v_row public.element_anchors;
begin
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.can_write_project(p_project_id) then
    raise exception 'No tienes permiso sobre ese proyecto.';
  end if;
  select r.id into v_repository from public.project_repositories r
  where r.project_id = p_project_id and lower(r.github_full_name) = lower(btrim(p_repository));
  if v_repository is null then
    raise exception 'El repositorio % no está registrado en este proyecto.', p_repository;
  end if;
  insert into public.element_anchors (project_id, item_type, item_id, repository_id, path, symbol, proposed_by_name)
  values (p_project_id, p_item_type, p_item_id, v_repository, p_path, nullif(btrim(coalesce(p_symbol, '')), ''),
          coalesce(nullif(btrim(coalesce(p_agent, '')), ''), 'Agente sin nombre'))
  returning * into v_row;
  return v_row;
exception when unique_violation then
  raise exception 'Ese elemento ya tiene un ancla a % en ese repositorio.', p_path;
end;
$$;
revoke all on function public.propose_element_anchor(text, text, text, text, text, text, text) from public, anon;
grant execute on function public.propose_element_anchor(text, text, text, text, text, text, text) to authenticated, service_role;

-- ── 2. Comprobación: solo el servidor ───────────────────────────────────────
create table if not exists public.anchor_checks (
  anchor_id          bigint primary key references public.element_anchors(id) on delete cascade,
  state              text not null default 'unknown' check (state in ('present', 'absent', 'unknown')),
  missing            text check (missing in ('file', 'symbol')),
  commit_sha         text,
  committed_at       timestamptz,
  checked_at         timestamptz,
  failed_at          timestamptz,
  migration_applied  boolean
);

alter table public.anchor_checks enable row level security;

drop policy if exists anchor_checks_read on public.anchor_checks;
create policy anchor_checks_read
  on public.anchor_checks for select to authenticated
  using (exists (select 1 from public.element_anchors a where a.id = anchor_id and public.can_write_project(a.project_id)));

revoke all on public.anchor_checks from anon, authenticated;
grant select on public.anchor_checks to authenticated;
grant all on public.anchor_checks to service_role;

-- Nombres de las migraciones aplicadas en ESTA base: solo sirve para los repositorios que migran aquí.
create or replace function public.applied_migration_names()
returns text[]
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_names text[] := '{}';
begin
  if to_regclass('supabase_migrations.schema_migrations') is not null then
    execute 'select coalesce(array_agg(name::text), ''{}'') from supabase_migrations.schema_migrations where name is not null' into v_names;
  end if;
  return v_names;
end;
$$;
revoke all on function public.applied_migration_names() from public, anon, authenticated;
grant execute on function public.applied_migration_names() to service_role;

-- ── 3. Decisiones sobre estos elementos ─────────────────────────────────────
alter table public.status_decisions add column if not exists anchor_fingerprint text;
alter table public.status_decisions drop constraint if exists status_decisions_item_type_check;
alter table public.status_decisions add constraint status_decisions_item_type_check
  check (item_type in ('task', 'plan', 'change', 'story', 'flow', 'rule', 'data_model'));

-- security definer porque nadie tiene INSERT en status_decisions: así no se puede anotar una decisión sin pasar
-- por las comprobaciones. Por eso la función exige ella misma persona y equipo (RLS no la frena). Los disparadores
-- de agent_tasks y development_plans siguen corriendo y ven a la persona por auth.uid().
create or replace function public.resolve_status_difference(
  p_project_id text,
  p_item_type text,
  p_item_id text,
  p_kind text,
  p_action text,
  p_expected_status text,
  p_new_status text,
  p_level text,
  p_event_ids bigint[] default '{}',
  p_reason text default null
)
returns public.status_decisions
language plpgsql
security definer
set search_path = public
as $$
declare
  v_events bigint[] := coalesce(p_event_ids, '{}');
  v_status text;
  v_project text;
  v_new text;
  v_changes boolean := p_action in ('accepted', 'corrected');
  v_element boolean := p_item_type in ('story', 'flow', 'rule', 'data_model');
  v_fingerprint text;
  v_row public.status_decisions;
  v_stale constant text := 'El estado cambió desde que se mostró. Recarga y vuelve a revisar la diferencia.';
begin
  if not public.is_person_session() or not public.is_portal_staff() then
    raise exception 'Solo una persona del equipo decide sobre una diferencia, desde el portal. Los agentes no.';
  end if;
  if exists (
    select 1
    from unnest(v_events) as cited(id)
    where not exists (
      select 1
      from public.repository_events e
      join public.project_repositories r on r.id = e.repository_id
      where e.id = cited.id and r.project_id = p_project_id
    )
  ) then
    raise exception 'Alguno de los hechos citados no existe o es de otro proyecto. Recarga y vuelve a intentarlo.';
  end if;

  if p_item_type = 'task' then
    select t.status, t.project_id into v_status, v_project from public.agent_tasks t where t.id = p_item_id for update;
  elsif p_item_type = 'plan' then
    select p.status, p.project_id into v_status, v_project from public.development_plans p where p.id = p_item_id for update;
  elsif p_item_type = 'change' then
    if v_changes then raise exception 'Un cambio sin plan ni tarea solo se enlaza o se justifica.'; end if;
    select r.project_id into v_project
    from public.repository_events e
    join public.project_repositories r on r.id = e.repository_id
    where e.id::text = p_item_id and e.type = 'merge';
  elsif p_item_type = 'story' then
    select s.status, s.project_id into v_status, v_project from public.stories s where s.id = p_item_id for update;
  elsif p_item_type = 'data_model' then
    select d.status, d.project_id into v_status, v_project from public.data_models d where d.id = p_item_id for update;
  elsif p_item_type = 'rule' then
    select b.status, b.project_id into v_status, v_project from public.business_rules b where b.id = p_item_id for update;
  elsif p_item_type = 'flow' then
    -- El estado de un proceso se cambia con sus propuestas de versión, que no se saltan desde aquí.
    if v_changes then raise exception 'El estado de un proceso se cambia en Procesos, con sus versiones.'; end if;
    select f.status, f.project_id into v_status, v_project from public.business_flows f where f.id = p_item_id for update;
  else
    raise exception 'Tipo de elemento no admitido: %.', p_item_type;
  end if;

  if v_project is null or v_project is distinct from p_project_id then
    raise exception 'No existe % en el proyecto indicado.', p_item_id;
  end if;
  if v_status is distinct from p_expected_status then
    raise exception '%', v_stale;
  end if;

  v_new := v_status;
  if v_changes then
    if p_new_status is null or p_new_status = v_status then
      raise exception 'Elige un estado distinto del actual.';
    end if;
    if v_element then
      if not p_new_status = any (case p_item_type
        when 'story' then array['Pendiente', 'En Progreso', 'Implementada']
        when 'data_model' then array['Aprobado por Arquitectura', 'En Revisión', 'Borrador', 'Implementada']
        else array['draft', 'active', 'deprecated']
      end) then
        raise exception 'Desde una diferencia ese elemento no pasa a «%».', p_new_status;
      end if;
      if p_item_type = 'story' then
        update public.stories s set status = p_new_status where s.id = p_item_id;
      elsif p_item_type = 'data_model' then
        update public.data_models d set status = p_new_status where d.id = p_item_id;
      else
        update public.business_rules b set status = p_new_status where b.id = p_item_id;
      end if;
      v_new := p_new_status;
    elsif p_item_type = 'task' then
      if p_new_status not in ('queued', 'done', 'failed', 'cancelled') then
        raise exception 'Desde una diferencia una tarea no pasa a «%».', p_new_status;
      end if;
      -- No se inventa evidencia: una tarea cerrada así queda hecha y sin revisar, con su origen anotado.
      -- La aprobación anterior no vale para otro estado.
      update public.agent_tasks t set
        status = p_new_status,
        completed_at = case when p_new_status = 'queued' then null else now() end,
        claimed_by = case when p_new_status = 'queued' then null else t.claimed_by end,
        claimed_at = case when p_new_status = 'queued' then null else t.claimed_at end,
        result_details = (t.result_details - 'review' - 'closed_by_difference')
          || case when p_new_status = 'done' then jsonb_build_object('closed_by_difference', p_kind) else '{}'::jsonb end
      where t.id = p_item_id;
      v_new := p_new_status;
    else
      -- Aprobar y devolver un plan tienen su propia revisión de una persona administradora.
      if p_new_status = 'approved' or (v_status = 'in_review' and p_new_status = 'draft') then
        raise exception 'Aprobar o devolver un plan se hace en Planes, no desde una diferencia.';
      end if;
      update public.development_plans p set status = p_new_status where p.id = p_item_id returning p.status into v_new;
    end if;
  end if;

  -- Con qué anclas se decidió: si cambian, una justificación deja de valer.
  if v_element then
    select string_agg(a.id || ':' || coalesce(c.state, 'unknown') || ':' || coalesce(c.commit_sha, ''), ',' order by a.id)
    into v_fingerprint
    from public.element_anchors a
    left join public.anchor_checks c on c.anchor_id = a.id
    where a.item_type = p_item_type and a.item_id = p_item_id and a.confirmed_at is not null and a.removed_at is null;
  end if;

  insert into public.status_decisions
    (project_id, item_type, item_id, kind, action, old_status, new_status, verified_level, event_ids, reason, anchor_fingerprint)
  values
    (p_project_id, p_item_type, p_item_id, p_kind, p_action, v_status, v_new, p_level, v_events, nullif(btrim(coalesce(p_reason, '')), ''), v_fingerprint)
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.resolve_status_difference(text, text, text, text, text, text, text, text, bigint[], text) from public, anon;
grant execute on function public.resolve_status_difference(text, text, text, text, text, text, text, text, bigint[], text) to authenticated;
