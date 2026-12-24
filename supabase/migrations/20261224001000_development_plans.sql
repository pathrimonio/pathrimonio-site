-- ============================================================================
-- Planes de desarrollo (fase 1, parte 1 de docs/SDD_Desarrollo_con_Agentes_y_Claude_Duet.md)
-- ============================================================================
-- Un plan reúne los once puntos de la sección 5 y pasa por draft → in_review → approved → in_progress → done.
-- Las reglas viven aquí, en disparadores, porque la API y el MCP escriben con la llave de servicio, que se
-- salta RLS:
--   * Un plan incompleto no puede estar en revisión, aprobado, en curso ni terminado.
--   * Solo aprueba una persona con is_portal_admin(); la llave de servicio y los agentes nunca.
--   * Editar un plan aprobado o en revisión crea una versión nueva y lo deja en revisión.
--   * development_plan_versions solo la escribe el disparador y no se edita ni se borra.
--   * Una tarea con plan_id no pasa a in_progress si su plan no está approved o in_progress.
-- Las tareas sin plan (plan_id null) no cambian.
--
-- Idempotente: se puede ejecutar dos veces. Se revierte con
-- supabase/rollbacks/20261224001000_development_plans.down.sql.
-- Los textos de development_plan_missing_points son los de src/lib/plans/planModel.js.
-- ============================================================================

-- ── 1. Tablas ───────────────────────────────────────────────────────────────
create table if not exists public.development_plans (
  id                   text primary key,
  project_id           text not null references public.projects(id) on delete cascade,
  title                text not null check (length(btrim(title)) > 0),
  content              jsonb not null default '{}'::jsonb check (jsonb_typeof(content) = 'object'),
  status               text not null default 'draft'
                       check (status in ('draft', 'in_review', 'approved', 'in_progress', 'done', 'cancelled')),
  version              integer not null default 1 check (version > 0),
  review_note          text,
  created_by_user_id   text,
  created_by_name      text,
  approved_by_user_id  text,
  approved_by_name     text,
  approved_at          timestamptz,
  approved_version     integer,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists idx_development_plans_project_status
  on public.development_plans(project_id, status, updated_at desc);

create table if not exists public.development_plan_versions (
  id             bigint generated always as identity primary key,
  plan_id        text not null references public.development_plans(id) on delete cascade,
  project_id     text not null,
  version        integer not null,
  event          text not null check (event in ('submitted', 'changed', 'reopened', 'returned', 'approved')),
  status         text not null,
  title          text not null,
  content        jsonb not null,
  note           text,
  actor_user_id  text,
  actor_name     text,
  created_at     timestamptz not null default now()
);

create index if not exists idx_development_plan_versions_plan
  on public.development_plan_versions(plan_id, version, created_at);

alter table public.agent_tasks add column if not exists plan_id text;
alter table public.agent_tasks drop constraint if exists agent_tasks_plan_id_fkey;
-- NO ACTION y no CASCADE: un plan con tareas no se borra solo; borrar el proyecto sí arrastra ambos.
alter table public.agent_tasks
  add constraint agent_tasks_plan_id_fkey
  foreign key (plan_id) references public.development_plans(id);
create index if not exists idx_agent_tasks_plan on public.agent_tasks(plan_id) where plan_id is not null;

drop trigger if exists trg_development_plans_touch on public.development_plans;
create trigger trg_development_plans_touch before update on public.development_plans
  for each row execute function public.touch_updated_at();

-- ── 2. Qué le falta a un plan ───────────────────────────────────────────────
create or replace function public.plan_text_filled(value jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_typeof(value) = 'string'
    and length(btrim(value #>> '{}', E' \t\r\n\f\v')) > 0, false);
$$;

create or replace function public.plan_list_filled(value jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select coalesce(jsonb_typeof(value) = 'array'
    and exists (select 1 from jsonb_array_elements(value) item where public.plan_text_filled(item)), false);
$$;

create or replace function public.plan_join_parts(parts text[])
returns text
language sql
immutable
set search_path = public
as $$
  select case
    when coalesce(cardinality(parts), 0) <= 1 then coalesce(parts[1], '')
    else array_to_string(parts[1:cardinality(parts) - 1], ', ') || ' y ' || parts[cardinality(parts)]
  end;
$$;

create or replace function public.development_plan_missing_points(plan_content jsonb)
returns text[]
language plpgsql
immutable
set search_path = public
as $$
declare
  c jsonb := case when jsonb_typeof(plan_content) = 'object' then plan_content else '{}'::jsonb end;
  missing text[] := '{}';
  parts text[];
  questions jsonb := c -> 'open_questions';
begin
  parts := '{}';
  if not public.plan_text_filled(c #> '{problem,statement}') then parts := parts || 'qué problema se resuelve'::text; end if;
  if not public.plan_text_filled(c #> '{problem,affected}') then parts := parts || 'a quién afecta'::text; end if;
  if cardinality(parts) > 0 then missing := missing || ('Problema (' || public.plan_join_parts(parts) || ')'); end if;

  parts := '{}';
  if not public.plan_text_filled(c #> '{expected_result,statement}') then parts := parts || 'qué resultado se espera'::text; end if;
  if not public.plan_text_filled(c #> '{expected_result,measure}') then parts := parts || 'cómo se mide'::text; end if;
  if cardinality(parts) > 0 then missing := missing || ('Resultado esperado (' || public.plan_join_parts(parts) || ')'); end if;

  parts := '{}';
  if not public.plan_text_filled(c #> '{scope,includes}') then parts := parts || 'qué incluye'::text; end if;
  if not public.plan_text_filled(c #> '{scope,excludes}') then parts := parts || 'qué queda fuera'::text; end if;
  if cardinality(parts) > 0 then missing := missing || ('Alcance (' || public.plan_join_parts(parts) || ')'); end if;

  if not (jsonb_typeof(c -> 'context') = 'object' and (
    public.plan_text_filled(c #> '{context,notes}')
    or public.plan_list_filled(c #> '{context,storyIds}')
    or public.plan_list_filled(c #> '{context,interfaceIds}')
    or public.plan_list_filled(c #> '{context,dataModelIds}')
    or public.plan_list_filled(c #> '{context,flowIds}')
    or public.plan_list_filled(c #> '{context,ruleIds}')
  )) is true then
    missing := missing || 'Contexto (historias, pantallas, tablas, procesos o reglas que toca, o una nota de que son nuevos)'::text;
  end if;

  if not public.plan_list_filled(c -> 'acceptance_criteria') then
    missing := missing || 'Criterios de aceptación (al menos un criterio verificable)'::text;
  end if;

  parts := '{}';
  if not public.plan_text_filled(c #> '{technical_decision,chosen}') then parts := parts || 'la opción elegida'::text; end if;
  if not public.plan_text_filled(c #> '{technical_decision,discarded}') then parts := parts || 'la alternativa descartada'::text; end if;
  if not public.plan_text_filled(c #> '{technical_decision,reason}') then parts := parts || 'el motivo'::text; end if;
  if cardinality(parts) > 0 then missing := missing || ('Decisión técnica (' || public.plan_join_parts(parts) || ')'); end if;

  parts := '{}';
  if not (jsonb_typeof(c #> '{risks,level}') = 'string'
    and (c #>> '{risks,level}') in ('bajo', 'medio', 'alto', 'critico')) is true then
    parts := parts || 'el nivel de riesgo evaluado'::text;
  end if;
  if not public.plan_text_filled(c #> '{risks,summary}') then parts := parts || 'los riesgos y cómo se atienden'::text; end if;
  if cardinality(parts) > 0 then missing := missing || ('Riesgos (' || public.plan_join_parts(parts) || ')'); end if;

  if not public.plan_text_filled(c #> '{data_security,detail}') then
    missing := missing || 'Datos y seguridad (migraciones, permisos y datos personales, o «no aplica» con su motivo)'::text;
  end if;

  if not public.plan_list_filled(c -> 'tests') then
    missing := missing || 'Pruebas (las pruebas que se harán)'::text;
  end if;

  parts := '{}';
  if not public.plan_text_filled(c #> '{release,deploy}') then parts := parts || 'cómo se despliega'::text; end if;
  if not public.plan_text_filled(c #> '{release,rollback}') then parts := parts || 'cómo se revierte'::text; end if;
  if cardinality(parts) > 0 then missing := missing || ('Publicación (' || public.plan_join_parts(parts) || ')'); end if;

  if questions is not null and jsonb_typeof(questions) <> 'null' and (
    jsonb_typeof(questions) <> 'array'
    or exists (
      select 1 from jsonb_array_elements(questions) q
      where jsonb_typeof(q) = 'object'
        and public.plan_text_filled(q -> 'question')
        and not public.plan_text_filled(q -> 'answer')
    )
  ) then
    missing := missing || 'Preguntas abiertas (responder todas las preguntas abiertas)'::text;
  end if;

  return missing;
end;
$$;

grant execute on function public.development_plan_missing_points(jsonb) to authenticated, service_role;

create or replace function public.development_plan_status_label(plan_status text)
returns text
language sql
immutable
set search_path = public
as $$
  select case plan_status
    when 'draft' then 'Borrador'
    when 'in_review' then 'En revisión'
    when 'approved' then 'Aprobado'
    when 'in_progress' then 'En curso'
    when 'done' then 'Terminado'
    when 'cancelled' then 'Cancelado'
    else coalesce(plan_status, 'desconocido')
  end;
$$;

-- ── 3. Reglas del plan ──────────────────────────────────────────────────────
create or replace function public.development_plans_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  -- La llave de servicio y el dueño de la base no traen auth.uid(): cuentan como agentes, no como personas.
  v_end_user boolean := auth.uid() is not null and coalesce(auth.jwt() ->> 'role', '') <> 'service_role';
  v_user_id text := case when v_end_user then public.current_portal_user_id() end;
  v_content_changed boolean;
  v_missing text[];
  v_allowed text[];
begin
  if tg_op = 'INSERT' then
    if new.status is distinct from 'draft' then
      raise exception 'Un plan nuevo nace como borrador (draft), no como «%». Complétalo y envíalo a revisión después.',
        public.development_plan_status_label(new.status);
    end if;
    new.version := 1;
    new.approved_by_user_id := null;
    new.approved_by_name := null;
    new.approved_at := null;
    new.approved_version := null;
    if v_end_user then
      new.created_by_user_id := v_user_id;
      new.created_by_name := (select coalesce(pu.name, pu.email) from public.portal_users pu where pu.id = v_user_id);
    end if;
    return new;
  end if;

  if new.id is distinct from old.id or new.project_id is distinct from old.project_id then
    raise exception 'El código y el proyecto de un plan no se cambian (plan %).', old.id;
  end if;

  new.version := old.version;
  new.created_at := old.created_at;
  new.created_by_user_id := old.created_by_user_id;
  new.created_by_name := old.created_by_name;
  new.approved_by_user_id := old.approved_by_user_id;
  new.approved_by_name := old.approved_by_name;
  new.approved_at := old.approved_at;
  new.approved_version := old.approved_version;

  v_content_changed := new.content is distinct from old.content or new.title is distinct from old.title;

  if v_content_changed then
    if old.status in ('done', 'cancelled') then
      raise exception 'El plan % está «%» y no se edita. Si hay que retomarlo, pásalo a borrador (solo desde cancelado) o crea un plan nuevo.',
        old.id, public.development_plan_status_label(old.status);
    end if;
    if new.status = 'approved' and old.status <> 'approved' then
      raise exception 'El plan % cambió en la misma operación que se aprobaba. Guarda los cambios primero y apruébalo después, para aprobar exactamente lo que se revisó.', old.id;
    end if;
    -- La versión sube solo si la actual ya quedó guardada; los retoques de un borrador nunca enviado no cuentan.
    if exists (select 1 from public.development_plan_versions v where v.plan_id = old.id and v.version = old.version) then
      new.version := old.version + 1;
    end if;
    if old.status in ('approved', 'in_progress') then
      if new.status not in (old.status, 'in_review', 'cancelled') then
        raise exception 'Al editar el plan % vuelve a revisión; no puede pasar a «%» en la misma operación.',
          old.id, public.development_plan_status_label(new.status);
      end if;
      if new.status <> 'cancelled' then
        new.status := 'in_review';
      end if;
    end if;
  end if;

  if new.status is distinct from old.status then
    v_allowed := case old.status
      when 'draft' then array['in_review', 'cancelled']
      when 'in_review' then array['draft', 'approved', 'cancelled']
      when 'approved' then array['in_progress', 'in_review', 'cancelled']
      when 'in_progress' then array['done', 'in_review', 'cancelled']
      when 'cancelled' then array['draft']
      else array[]::text[]
    end;
    if not (new.status = any(v_allowed)) then
      raise exception 'El plan % no puede pasar de «%» a «%».', old.id,
        public.development_plan_status_label(old.status), public.development_plan_status_label(new.status);
    end if;
  end if;

  if new.status = 'approved' and old.status <> 'approved' then
    if not v_end_user then
      raise exception 'Los agentes y la llave de servicio no pueden aprobar planes. Una persona administradora debe aprobar el plan % desde el portal.', old.id;
    end if;
    if not public.is_portal_admin() then
      raise exception 'Solo una persona administradora del portal puede aprobar el plan %. Los colaboradores lo preparan y lo revisan.', old.id;
    end if;
    new.approved_by_user_id := v_user_id;
    new.approved_by_name := (select coalesce(pu.name, pu.email) from public.portal_users pu where pu.id = v_user_id);
    new.approved_at := now();
    new.approved_version := new.version;
  elsif new.status in ('draft', 'in_review') then
    new.approved_by_user_id := null;
    new.approved_by_name := null;
    new.approved_at := null;
    new.approved_version := null;
  end if;

  if new.status in ('in_review', 'approved', 'in_progress', 'done') then
    v_missing := public.development_plan_missing_points(new.content);
    if cardinality(v_missing) > 0 then
      raise exception 'El plan % no puede pasar a revisión porque le faltan estos puntos: %. Complétalos y vuelve a enviarlo.',
        old.id, array_to_string(v_missing, '; ');
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_development_plans_guard on public.development_plans;
create trigger trg_development_plans_guard before insert or update on public.development_plans
  for each row execute function public.development_plans_guard();

create or replace function public.development_plans_record_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_end_user boolean := auth.uid() is not null and coalesce(auth.jwt() ->> 'role', '') <> 'service_role';
  v_user_id text := case when v_end_user then public.current_portal_user_id() end;
  v_content_changed boolean := new.content is distinct from old.content or new.title is distinct from old.title;
  v_event text;
begin
  if new.status = 'approved' and old.status <> 'approved' then
    v_event := 'approved';
  elsif new.status = 'in_review' and v_content_changed then
    v_event := 'changed';
  elsif new.status = 'in_review' and old.status = 'draft' then
    v_event := 'submitted';
  elsif new.status = 'in_review' and old.status <> 'in_review' then
    v_event := 'reopened';
  elsif new.status = 'draft' and old.status = 'in_review' then
    v_event := 'returned';
  else
    return null;
  end if;

  insert into public.development_plan_versions
    (plan_id, project_id, version, event, status, title, content, note, actor_user_id, actor_name)
  values (
    new.id, new.project_id, new.version, v_event, new.status, new.title, new.content,
    case when v_event = 'returned' then new.review_note end,
    v_user_id,
    coalesce(
      (select coalesce(pu.name, pu.email) from public.portal_users pu where pu.id = v_user_id),
      nullif(auth.jwt() ->> 'role', ''),
      'sistema'
    )
  );
  return null;
end;
$$;

drop trigger if exists trg_development_plans_record_version on public.development_plans;
create trigger trg_development_plans_record_version after update on public.development_plans
  for each row execute function public.development_plans_record_version();

-- ── 4. Versiones inmutables ─────────────────────────────────────────────────
create or replace function public.development_plan_versions_guard()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    -- Solo desde development_plans_record_version (profundidad 2): nadie, ni la llave de servicio, inventa versiones.
    if pg_trigger_depth() < 2 then
      raise exception 'Las versiones de un plan las guarda el propio plan al enviarlo, devolverlo, editarlo o aprobarlo; no se insertan a mano.';
    end if;
    return new;
  end if;
  -- Borrar el plan arrastra sus versiones; cuando llega ese borrado en cascada el plan ya no existe.
  if tg_op = 'DELETE' and not exists (select 1 from public.development_plans p where p.id = old.plan_id) then
    return old;
  end if;
  raise exception 'Las versiones guardadas de un plan no se modifican ni se borran (plan %, versión %).', old.plan_id, old.version;
end;
$$;

drop trigger if exists trg_development_plan_versions_guard on public.development_plan_versions;
create trigger trg_development_plan_versions_guard before insert or update or delete on public.development_plan_versions
  for each row execute function public.development_plan_versions_guard();

create or replace function public.development_plan_versions_block_truncate()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Las versiones guardadas de los planes no se borran.';
end;
$$;

drop trigger if exists trg_development_plan_versions_no_truncate on public.development_plan_versions;
create trigger trg_development_plan_versions_no_truncate before truncate on public.development_plan_versions
  for each statement execute function public.development_plan_versions_block_truncate();

-- ── 5. Tareas de un plan ────────────────────────────────────────────────────
create or replace function public.agent_tasks_require_approved_plan()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_plan record;
begin
  if new.plan_id is null then
    return new;
  end if;

  -- FOR SHARE: el plan no puede volver a revisión mientras se toma la tarea.
  select p.id, p.project_id, p.status into v_plan
  from public.development_plans p
  where p.id = new.plan_id
  for share;

  if not found then
    return new;
  end if;

  if v_plan.project_id is distinct from new.project_id then
    raise exception 'La tarea % es del proyecto % y el plan % es de otro proyecto (%).',
      new.id, new.project_id, v_plan.id, v_plan.project_id;
  end if;

  if new.status = 'in_progress'
     and (tg_op = 'INSERT' or old.status is distinct from 'in_progress' or old.plan_id is distinct from new.plan_id)
     and v_plan.status not in ('approved', 'in_progress') then
    raise exception 'La tarea % pertenece al plan %, que está en estado «%». Solo se puede tomar cuando una persona administradora aprueba el plan en el portal. No trabajes esta tarea; avisa a la persona.',
      new.id, v_plan.id, public.development_plan_status_label(v_plan.status);
  end if;

  return new;
end;
$$;

drop trigger if exists trg_agent_tasks_require_approved_plan on public.agent_tasks;
create trigger trg_agent_tasks_require_approved_plan
  before insert or update of status, plan_id, project_id on public.agent_tasks
  for each row execute function public.agent_tasks_require_approved_plan();

-- ── 6. Permisos: solo el equipo, como agent_tasks ───────────────────────────
alter table public.development_plans enable row level security;
alter table public.development_plan_versions enable row level security;

drop policy if exists development_plans_staff_read on public.development_plans;
create policy development_plans_staff_read
  on public.development_plans for select to authenticated
  using (public.is_portal_staff());

drop policy if exists development_plans_staff_insert on public.development_plans;
create policy development_plans_staff_insert
  on public.development_plans for insert to authenticated
  with check (public.is_portal_staff() and status = 'draft');

drop policy if exists development_plans_staff_update on public.development_plans;
create policy development_plans_staff_update
  on public.development_plans for update to authenticated
  using (public.is_portal_staff())
  with check (public.is_portal_staff());

drop policy if exists development_plan_versions_staff_read on public.development_plan_versions;
create policy development_plan_versions_staff_read
  on public.development_plan_versions for select to authenticated
  using (public.is_portal_staff());

-- Supabase da todos los permisos a anon y authenticated en tablas nuevas; TRUNCATE además se salta RLS.
revoke all on public.development_plans from anon, authenticated;
revoke all on public.development_plan_versions from anon, authenticated;
grant select, insert, update on public.development_plans to authenticated;
grant select on public.development_plan_versions to authenticated;

alter table public.development_plans replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.development_plans;
exception when duplicate_object then
  null;
end;
$$;
