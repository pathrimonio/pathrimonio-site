-- Análisis del proyecto y versiones de procesos.
--
-- project_analyses guarda cada análisis (AN-###) con sus hallazgos.
-- business_flow_versions guarda versiones de un proceso o flujo: la propuesta
-- convive con la vigente (business_flows) hasta que alguien la adopta o la
-- descarta, y la versión reemplazada queda como historial.
--
-- Ambas tablas son privadas: solo las leen el equipo y los miembros del
-- proyecto, a diferencia de las tablas de requisitos.

-- 1. Análisis ----------------------------------------------------------------

create table if not exists public.project_analyses (
  id          text primary key,
  project_id  text not null references public.projects(id) on delete cascade,
  code        text not null,
  title       text not null,
  scope       text not null default '',
  summary     text not null default '',
  status      text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  findings    jsonb not null default '[]'::jsonb check (jsonb_typeof(findings) = 'array'),
  author      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (project_id, code)
);

create index if not exists idx_project_analyses_project on public.project_analyses(project_id, created_at desc);

drop trigger if exists trg_project_analyses_touch on public.project_analyses;
create trigger trg_project_analyses_touch before update on public.project_analyses
  for each row execute function public.touch_updated_at();

-- 2. Versiones de procesos ---------------------------------------------------

alter table public.business_flows add column if not exists version integer not null default 1;

-- flow_id no es llave foránea: una propuesta puede crear un proceso que aún no
-- existe, y el historial debe sobrevivir si el proceso se borra.
create table if not exists public.business_flow_versions (
  id                 text primary key,
  project_id         text not null references public.projects(id) on delete cascade,
  flow_id            text not null,
  flow_code          text not null,
  kind               text not null check (kind in ('business', 'software')),
  version_number     integer not null check (version_number >= 1),
  status             text not null default 'proposed' check (status in ('proposed', 'adopted', 'superseded', 'rejected')),
  name               text not null default '',
  objective          text not null default '',
  module             text not null default 'General',
  trigger_event      text not null default '',
  expected_outcome   text not null default '',
  owner_actor_id     text,
  flow_status        text not null default 'draft' check (flow_status in ('draft', 'validated', 'implemented', 'obsolete')),
  implements_flow_id text,
  linked_story_ids   text[] not null default '{}',
  steps              jsonb not null default '[]'::jsonb check (jsonb_typeof(steps) = 'array'),
  analysis_id        text references public.project_analyses(id) on delete set null,
  change_summary     text not null default '',
  author             text,
  created_at         timestamptz not null default now(),
  decided_at         timestamptz,
  decided_by         text,
  unique (project_id, flow_code, version_number)
);

create index if not exists idx_flow_versions_flow on public.business_flow_versions(project_id, flow_id, version_number desc);
create index if not exists idx_flow_versions_analysis on public.business_flow_versions(analysis_id);

-- 3. Permisos ----------------------------------------------------------------

alter table public.project_analyses enable row level security;
alter table public.business_flow_versions enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['project_analyses', 'business_flow_versions']
  loop
    execute format('drop policy if exists "member_read" on public.%I', t);
    execute format('drop policy if exists "member_insert" on public.%I', t);
    execute format('drop policy if exists "member_update" on public.%I', t);
    execute format('drop policy if exists "member_delete" on public.%I', t);
    execute format('create policy "member_read" on public.%I for select to authenticated using (public.is_portal_staff() or public.can_read_project(project_id))', t);
    execute format('create policy "member_insert" on public.%I for insert to authenticated with check (public.can_write_project(project_id))', t);
    execute format('create policy "member_update" on public.%I for update to authenticated using (public.can_write_project(project_id)) with check (public.can_write_project(project_id))', t);
    execute format('create policy "member_delete" on public.%I for delete to authenticated using (public.can_write_project(project_id))', t);
  end loop;
end $$;

revoke all on public.project_analyses, public.business_flow_versions from anon;
grant select, insert, update, delete on public.project_analyses, public.business_flow_versions to authenticated;
grant all on public.project_analyses, public.business_flow_versions to service_role;

-- 4. Adoptar una versión -----------------------------------------------------

-- Corre con los permisos de quien llama, así que las reglas de arriba también
-- se aplican a cada escritura; la revisión explícita solo da un error claro.
create or replace function public.adopt_business_flow_version(p_version_id text, p_decided_by text default null)
returns public.business_flows
language plpgsql
security invoker
set search_path = public
as $$
declare
  v public.business_flow_versions;
  current_flow public.business_flows;
  result public.business_flows;
  decider text := coalesce(nullif(auth.jwt() ->> 'email', ''), p_decided_by);
begin
  select * into v from public.business_flow_versions where id = p_version_id for update;
  if not found then
    raise exception 'La versión % no existe o no tienes acceso.', p_version_id using errcode = 'P0002';
  end if;
  if coalesce(auth.jwt() ->> 'role', '') <> 'service_role' and not public.can_write_project(v.project_id) then
    raise exception 'No tienes permiso para cambiar los procesos de este proyecto.' using errcode = '42501';
  end if;
  if v.status <> 'proposed' then
    raise exception 'Solo se puede adoptar una versión propuesta; esta está %.', v.status using errcode = '22023';
  end if;

  select * into current_flow from public.business_flows where id = v.flow_id for update;

  if found then
    if current_flow.version >= v.version_number then
      raise exception 'La versión % ya no es más nueva que la vigente (%).', v.version_number, current_flow.version using errcode = '22023';
    end if;

    update public.business_flow_versions
       set status = 'superseded'
     where project_id = v.project_id and flow_code = current_flow.code and version_number = current_flow.version;

    if not found then
      insert into public.business_flow_versions (
        id, project_id, flow_id, flow_code, kind, version_number, status,
        name, objective, module, trigger_event, expected_outcome, owner_actor_id,
        flow_status, implements_flow_id, linked_story_ids, steps,
        change_summary, author, created_at, decided_at, decided_by
      ) values (
        'FV-' || current_flow.id || '-V' || current_flow.version,
        current_flow.project_id, current_flow.id, current_flow.code, current_flow.kind, current_flow.version, 'superseded',
        current_flow.name, current_flow.objective, current_flow.module, current_flow.trigger_event, current_flow.expected_outcome,
        current_flow.owner_actor_id, current_flow.status, current_flow.implements_flow_id, current_flow.linked_story_ids,
        current_flow.steps, 'Versión vigente antes de adoptar la ' || v.version_number, current_flow.author,
        coalesce(current_flow.updated_at, now()), now(), decider
      );
    end if;

    update public.business_flows
       set name = v.name,
           objective = v.objective,
           module = v.module,
           trigger_event = v.trigger_event,
           expected_outcome = v.expected_outcome,
           owner_actor_id = v.owner_actor_id,
           status = v.flow_status,
           implements_flow_id = v.implements_flow_id,
           linked_story_ids = v.linked_story_ids,
           steps = v.steps,
           version = v.version_number,
           author = coalesce(v.author, author)
     where id = current_flow.id
     returning * into result;
  else
    insert into public.business_flows (
      id, project_id, code, kind, name, objective, module, trigger_event, expected_outcome,
      owner_actor_id, status, implements_flow_id, linked_story_ids, steps, author, version
    ) values (
      v.flow_id, v.project_id, v.flow_code, v.kind, v.name, v.objective, v.module, v.trigger_event, v.expected_outcome,
      v.owner_actor_id, v.flow_status, v.implements_flow_id, v.linked_story_ids, v.steps, v.author, v.version_number
    )
    returning * into result;
  end if;

  update public.business_flow_versions
     set status = 'adopted', decided_at = now(), decided_by = decider
   where id = v.id;

  return result;
end;
$$;

revoke all on function public.adopt_business_flow_version(text, text) from public;
grant execute on function public.adopt_business_flow_version(text, text) to authenticated, service_role;
