-- Revierte supabase/migrations/20261224001000_development_plans.sql.
-- Borra los planes y su historial de versiones, y quita plan_id de agent_tasks (las tareas se conservan).
-- Ejecútalo en una sola transacción y solo con el sí de un administrador: lo borrado no se recupera.
begin;

drop trigger if exists trg_agent_tasks_require_approved_plan on public.agent_tasks;
drop function if exists public.agent_tasks_require_approved_plan();

alter table public.agent_tasks drop constraint if exists agent_tasks_plan_id_fkey;
drop index if exists public.idx_agent_tasks_plan;
alter table public.agent_tasks drop column if exists plan_id;

do $$
begin
  alter publication supabase_realtime drop table public.development_plans;
exception when undefined_object or undefined_table then
  null;
end;
$$;

-- Sin quitar antes estos disparadores, el borrado de las versiones se rechaza.
drop trigger if exists trg_development_plan_versions_guard on public.development_plan_versions;
drop trigger if exists trg_development_plan_versions_no_truncate on public.development_plan_versions;
drop table if exists public.development_plan_versions;
drop table if exists public.development_plans;

drop function if exists public.development_plan_versions_guard();
drop function if exists public.development_plan_versions_block_truncate();
drop function if exists public.development_plans_record_version();
drop function if exists public.development_plans_guard();
drop function if exists public.development_plan_status_label(text);
drop function if exists public.development_plan_missing_points(jsonb);
drop function if exists public.plan_join_parts(text[]);
drop function if exists public.plan_list_filled(jsonb);
drop function if exists public.plan_text_filled(jsonb);

commit;
