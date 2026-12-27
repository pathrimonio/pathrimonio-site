-- ============================================================================
-- Conexión con GitHub (fase 1 de «comprobar lo marcado como hecho»)
-- ============================================================================
-- project_repositories dice qué repositorios se escuchan y cómo reconocer sus señales.
-- repository_events guarda hechos comprobados: identificadores, rama, commit, resultado y fechas.
-- No guarda títulos, descripciones, autores, mensajes de commit ni el aviso de GitHub.
--
-- Los hechos solo los escribe el servidor (service_role). Si una persona o un agente con cuenta del equipo
-- pudiera escribirlos, el nivel comprobado dejaría de ser una comprobación.
--
-- Idempotente: se puede ejecutar dos veces. Se revierte con
-- supabase/rollbacks/20261227000100_github_repository_events.down.sql.
-- ============================================================================

-- ── 1. Tablas ───────────────────────────────────────────────────────────────
create table if not exists public.project_repositories (
  id                  uuid primary key default gen_random_uuid(),
  project_id          text not null references public.projects(id) on delete cascade,
  github_full_name    text not null check (github_full_name ~ '^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$'),
  default_branch      text not null default 'main' check (length(btrim(default_branch)) > 0),
  root_name           text,
  deploys             boolean not null default true,
  -- Sin nombres aquí no cuenta ningún flujo: dar por probado algo por un flujo cualquiera sería inventarlo.
  ci_workflows        text[] not null default '{}',
  deploy_signal       text not null default 'deployment_status'
                      check (deploy_signal in ('deployment_status', 'workflow_run', 'none')),
  deploy_environments text[] not null default '{production}',
  deploy_workflows    text[] not null default '{}',
  active              boolean not null default true,
  last_signal_at      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create unique index if not exists uq_project_repositories_full_name
  on public.project_repositories (lower(github_full_name));
create index if not exists idx_project_repositories_project
  on public.project_repositories (project_id);

drop trigger if exists trg_project_repositories_touch on public.project_repositories;
create trigger trg_project_repositories_touch before update on public.project_repositories
  for each row execute function public.touch_updated_at();

create table if not exists public.repository_events (
  id             bigint generated always as identity primary key,
  repository_id  uuid not null references public.project_repositories(id) on delete cascade,
  type           text not null check (type in ('pull_request_opened', 'merge', 'revert', 'ci', 'deployment')),
  source         text not null default 'github' check (source = 'github'),
  dedupe_key     text not null unique,
  delivery_id    text,
  commits        text[] not null check (cardinality(commits) > 0),
  pr_number      integer,
  branch         text,
  result         text check (result in ('success', 'failure')),
  environment    text,
  url            text,
  plan_ids       text[] not null default '{}',
  task_ids       text[] not null default '{}',
  historical     boolean not null default false,
  occurred_at    timestamptz not null,
  created_at     timestamptz not null default now()
);

create index if not exists idx_repository_events_repository
  on public.repository_events (repository_id, type, occurred_at desc);
create index if not exists idx_repository_events_plans
  on public.repository_events using gin (plan_ids);
create index if not exists idx_repository_events_tasks
  on public.repository_events using gin (task_ids);
create index if not exists idx_repository_events_commits
  on public.repository_events using gin (commits);

-- ── 2. Guardado sin duplicar ────────────────────────────────────────────────
-- Conserva el orden de `a` (en un merge, commits[1] es el commit que entró en la rama principal).
create or replace function public.repository_array_union(a text[], b text[])
returns text[]
language sql
immutable
set search_path = public
as $$
  select coalesce(array_agg(value order by first_position), '{}')
  from (
    select value, min(position) as first_position
    from unnest(coalesce(a, '{}') || coalesce(b, '{}')) with ordinality as t(value, position)
    group by value
  ) unique_values;
$$;

create or replace function public.repository_json_texts(value jsonb)
returns text[]
language sql
immutable
set search_path = public
as $$
  select coalesce(array_agg(item order by position), '{}')
  from jsonb_array_elements_text(case when jsonb_typeof(value) = 'array' then value else '[]'::jsonb end)
    with ordinality as t(item, position);
$$;

-- El PR fusionado y su push llegan por separado, en cualquier orden y a veces a la vez. La unión de códigos
-- va en el ON CONFLICT, que bloquea la fila: hacerla en el servidor (leer y luego escribir) perdería códigos.
-- security invoker: solo puede escribir quien ya tenga permiso sobre la tabla, es decir, el servidor.
create or replace function public.record_repository_event(p_event jsonb)
returns text
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_row public.repository_events;
  v_inserted boolean;
begin
  insert into public.repository_events as e (
    repository_id, type, dedupe_key, delivery_id, commits, pr_number, branch, result, environment, url,
    plan_ids, task_ids, historical, occurred_at
  ) values (
    (p_event ->> 'repository_id')::uuid,
    p_event ->> 'type',
    p_event ->> 'dedupe_key',
    p_event ->> 'delivery_id',
    public.repository_json_texts(p_event -> 'commits'),
    (p_event ->> 'pr_number')::integer,
    p_event ->> 'branch',
    p_event ->> 'result',
    p_event ->> 'environment',
    p_event ->> 'url',
    public.repository_json_texts(p_event -> 'plan_ids'),
    public.repository_json_texts(p_event -> 'task_ids'),
    coalesce((p_event ->> 'historical')::boolean, false),
    (p_event ->> 'occurred_at')::timestamptz
  )
  on conflict (dedupe_key) do update set
    commits     = public.repository_array_union(e.commits, excluded.commits),
    plan_ids    = public.repository_array_union(e.plan_ids, excluded.plan_ids),
    task_ids    = public.repository_array_union(e.task_ids, excluded.task_ids),
    pr_number   = coalesce(e.pr_number, excluded.pr_number),
    branch      = coalesce(e.branch, excluded.branch),
    url         = case when excluded.pr_number is not null and e.pr_number is null then excluded.url
                       else coalesce(e.url, excluded.url) end,
    -- Lo que ya se vio en vivo no pasa a histórico porque lo vuelva a leer una carga.
    historical  = e.historical and excluded.historical,
    occurred_at = least(e.occurred_at, excluded.occurred_at)
  where not (
        e.commits @> excluded.commits
    and e.plan_ids @> excluded.plan_ids
    and e.task_ids @> excluded.task_ids
    and (e.pr_number is not null or excluded.pr_number is null)
    and (e.branch is not null or excluded.branch is null)
    and (e.url is not null or excluded.url is null)
    and (not e.historical or excluded.historical)
    and e.occurred_at <= excluded.occurred_at
  )
  returning (e.xmax = 0) into v_inserted;

  -- Una reversión hereda los códigos de lo que revierte, llegue antes o después que el merge.
  select * into v_row from public.repository_events where dedupe_key = p_event ->> 'dedupe_key';
  if v_row.type = 'revert' then
    update public.repository_events r set
      plan_ids = public.repository_array_union(r.plan_ids, m.plan_ids),
      task_ids = public.repository_array_union(r.task_ids, m.task_ids)
    from public.repository_events m
    where r.id = v_row.id and m.repository_id = r.repository_id and m.type = 'merge'
      and m.commits[1] = any (r.commits);
  elsif v_row.type = 'merge' then
    update public.repository_events r set
      plan_ids = public.repository_array_union(r.plan_ids, v_row.plan_ids),
      task_ids = public.repository_array_union(r.task_ids, v_row.task_ids)
    where r.repository_id = v_row.repository_id and r.type = 'revert'
      and r.commits @> array[v_row.commits[1]];
  end if;

  return case when v_inserted then 'inserted' when v_inserted is null then 'unchanged' else 'updated' end;
end;
$$;

revoke all on function public.record_repository_event(jsonb) from public, anon, authenticated;
grant execute on function public.record_repository_event(jsonb) to service_role;

-- ── 3. Permisos ─────────────────────────────────────────────────────────────
alter table public.project_repositories enable row level security;
alter table public.repository_events enable row level security;

drop policy if exists project_repositories_staff_read on public.project_repositories;
create policy project_repositories_staff_read
  on public.project_repositories for select to authenticated
  using (public.is_portal_staff());

drop policy if exists project_repositories_admin_insert on public.project_repositories;
create policy project_repositories_admin_insert
  on public.project_repositories for insert to authenticated
  with check (public.is_portal_admin());

drop policy if exists project_repositories_admin_update on public.project_repositories;
create policy project_repositories_admin_update
  on public.project_repositories for update to authenticated
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

drop policy if exists repository_events_staff_read on public.repository_events;
create policy repository_events_staff_read
  on public.repository_events for select to authenticated
  using (public.is_portal_staff());

-- Sin permiso de borrado: quitar un repositorio arrastraría sus hechos. Se desactiva con active = false.
revoke all on public.project_repositories from anon, authenticated;
revoke all on public.repository_events from anon, authenticated;
grant select on public.project_repositories, public.repository_events to authenticated;
-- Por columnas, para que last_signal_at solo lo escriba el servidor.
grant insert (project_id, github_full_name, default_branch, root_name, deploys, ci_workflows, deploy_signal,
  deploy_environments, deploy_workflows, active) on public.project_repositories to authenticated;
grant update (project_id, github_full_name, default_branch, root_name, deploys, ci_workflows, deploy_signal,
  deploy_environments, deploy_workflows, active) on public.project_repositories to authenticated;
grant all on public.project_repositories, public.repository_events to service_role;
