-- Revierte supabase/migrations/20261227000400_element_anchors.sql. Se pierden las anclas y sus comprobaciones.
-- Las decisiones ya guardadas se conservan (la tabla solo admite añadir) y los estados cambiados no se deshacen.
drop function if exists public.propose_element_anchor(text, text, text, text, text, text, text);
drop function if exists public.applied_migration_names();
drop table if exists public.anchor_checks;
drop table if exists public.element_anchors;
drop function if exists public.element_anchors_guard();
drop function if exists public.anchor_element_project(text, text);

alter table public.status_decisions drop constraint if exists status_decisions_item_type_check;
-- «not valid»: las decisiones sobre elementos quedan, pero no se admiten nuevas.
alter table public.status_decisions add constraint status_decisions_item_type_check
  check (item_type in ('task', 'plan', 'change')) not valid;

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
    if p_item_type = 'task' then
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

  insert into public.status_decisions
    (project_id, item_type, item_id, kind, action, old_status, new_status, verified_level, event_ids, reason)
  values
    (p_project_id, p_item_type, p_item_id, p_kind, p_action, v_status, v_new, p_level, v_events, nullif(btrim(coalesce(p_reason, '')), ''))
  returning * into v_row;
  return v_row;
end;
$$;

revoke all on function public.resolve_status_difference(text, text, text, text, text, text, text, text, bigint[], text) from public, anon;
grant execute on function public.resolve_status_difference(text, text, text, text, text, text, text, text, bigint[], text) to authenticated;

alter table public.status_decisions drop column if exists anchor_fingerprint;
