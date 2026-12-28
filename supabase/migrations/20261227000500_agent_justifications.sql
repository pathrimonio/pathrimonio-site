-- ============================================================================
-- Lectura de justificaciones para el estado del desarrollo (fase 5)
-- ============================================================================
-- get_development_status (MCP) calcula las mismas diferencias que el portal. status_decisions solo la lee una
-- sesión de persona, así que a un agente le llegaría vacía y daría por abiertas diferencias ya justificadas.
-- Esta función de solo lectura entrega al equipo lo justo para compararlas: sin motivo escrito ni quién decidió.
-- La tabla, su política y su escritura no cambian.
--
-- Aditiva e idempotente. Necesita 20261227000400_element_anchors.sql. Se revierte con
-- supabase/rollbacks/20261227000500_agent_justifications.down.sql.
-- ============================================================================

create or replace function public.status_justifications(p_project_id text default null)
returns table (
  id                 bigint,
  project_id         text,
  item_type          text,
  item_id            text,
  kind               text,
  action             text,
  old_status         text,
  verified_level     text,
  event_ids          bigint[],
  anchor_fingerprint text,
  decided_at         timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select d.id, d.project_id, d.item_type, d.item_id, d.kind, d.action, d.old_status, d.verified_level, d.event_ids,
         d.anchor_fingerprint, d.decided_at
  from public.status_decisions d
  where d.action = 'justified'
    and (p_project_id is null or d.project_id = p_project_id)
    and (coalesce(auth.jwt() ->> 'role', '') = 'service_role' or public.is_portal_staff())
  order by d.id;
$$;

revoke all on function public.status_justifications(text) from public, anon;
grant execute on function public.status_justifications(text) to authenticated, service_role;
