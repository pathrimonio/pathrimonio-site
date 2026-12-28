-- ============================================================================
-- Enlaces a mano entre tareas y cambios ya registrados (fase 2)
-- ============================================================================
-- Para el trabajo que no citó su código. No crea hechos ni cambia repository_events.
-- Solo los pone o los quita una persona del equipo desde el portal; quién y cuándo los fija la base.
--
-- Idempotente. Necesita 20261227000100_github_repository_events.sql. Se revierte con
-- supabase/rollbacks/20261227000200_work_event_links.down.sql.
-- ============================================================================

-- Una sesión de persona: ni la llave de servicio, ni un token emitido a un cliente OAuth, que es como entran
-- los agentes por el conector remoto (trae el claim client_id aunque la cuenta sea de una persona).
create or replace function public.is_person_session()
returns boolean
language sql
stable
set search_path = public
as $$
  select auth.uid() is not null
    and coalesce(auth.jwt() ->> 'role', '') <> 'service_role'
    and coalesce(auth.jwt() ->> 'client_id', '') = '';
$$;
grant execute on function public.is_person_session() to authenticated, service_role;

create table if not exists public.work_event_links (
  id                  bigint generated always as identity primary key,
  task_id             text not null references public.agent_tasks(id) on delete cascade,
  event_id            bigint not null references public.repository_events(id) on delete cascade,
  linked_by_user_id   text,
  linked_by_name      text,
  linked_at           timestamptz not null default now(),
  removed_by_user_id  text,
  removed_by_name     text,
  removed_at          timestamptz
);

create unique index if not exists uq_work_event_links_active
  on public.work_event_links (task_id, event_id) where removed_at is null;
create index if not exists idx_work_event_links_event on public.work_event_links (event_id);

create or replace function public.work_event_links_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id text;
  v_name text;
begin
  if not public.is_person_session() or not public.is_portal_staff() then
    raise exception 'Solo una persona del equipo puede enlazar o desenlazar cambios, desde el portal. Los agentes no.';
  end if;
  v_user_id := public.current_portal_user_id();
  v_name := (select coalesce(pu.name, pu.email) from public.portal_users pu where pu.id = v_user_id);

  if tg_op = 'INSERT' then
    if not exists (
      select 1
      from public.agent_tasks t
      join public.repository_events e on e.id = new.event_id
      join public.project_repositories r on r.id = e.repository_id
      where t.id = new.task_id and r.project_id = t.project_id and e.type = 'merge'
    ) then
      raise exception 'Solo se enlaza un cambio fusionado de un repositorio del mismo proyecto que la tarea.';
    end if;
    new.linked_by_user_id := v_user_id;
    new.linked_by_name := v_name;
    new.linked_at := now();
    new.removed_by_user_id := null;
    new.removed_by_name := null;
    new.removed_at := null;
    return new;
  end if;

  if old.removed_at is not null or new.removed_at is null then
    raise exception 'Un enlace solo admite quitarse, y una sola vez.';
  end if;
  new := old;
  new.removed_by_user_id := v_user_id;
  new.removed_by_name := v_name;
  new.removed_at := now();
  return new;
end;
$$;

drop trigger if exists trg_work_event_links_guard on public.work_event_links;
create trigger trg_work_event_links_guard before insert or update on public.work_event_links
  for each row execute function public.work_event_links_guard();

alter table public.work_event_links enable row level security;

drop policy if exists work_event_links_staff_read on public.work_event_links;
create policy work_event_links_staff_read
  on public.work_event_links for select to authenticated
  using (public.is_portal_staff());

drop policy if exists work_event_links_staff_insert on public.work_event_links;
create policy work_event_links_staff_insert
  on public.work_event_links for insert to authenticated
  with check (public.is_portal_staff() and public.is_person_session());

drop policy if exists work_event_links_staff_update on public.work_event_links;
create policy work_event_links_staff_update
  on public.work_event_links for update to authenticated
  using (public.is_portal_staff() and public.is_person_session())
  with check (public.is_portal_staff() and public.is_person_session());

revoke all on public.work_event_links from anon, authenticated;
grant select on public.work_event_links to authenticated;
grant insert (task_id, event_id) on public.work_event_links to authenticated;
grant update (removed_at) on public.work_event_links to authenticated;
grant all on public.work_event_links to service_role;

-- La revisión aprobada cuenta como confirmación de una persona: ni un agente ni la llave de servicio la escriben.
-- Quitarla (reencolar, pedir cambios) sigue permitido.
create or replace function public.agent_tasks_protect_review()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_review jsonb := new.result_details -> 'review';
begin
  if v_review is not null
     and v_review is distinct from (case when tg_op = 'UPDATE' then old.result_details -> 'review' end)
     and not public.is_person_session() then
    raise exception 'La revisión de la tarea % la escribe una persona desde el portal, no un agente.', new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_agent_tasks_protect_review on public.agent_tasks;
create trigger trg_agent_tasks_protect_review before insert or update of result_details on public.agent_tasks
  for each row execute function public.agent_tasks_protect_review();
