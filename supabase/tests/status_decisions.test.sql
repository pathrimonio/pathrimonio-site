-- Pruebas de supabase/migrations/20261227000300_status_decisions.sql en una base local desechable.
-- Las corre scripts/test-decisions-migration.sh después de work_event_links.test.sql (usa sus ayudantes).
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P1', 'Proyecto de prueba'), ('P2', 'Otro proyecto') on conflict do nothing;

begin;
insert into public.project_repositories (project_id, github_full_name) values ('P1', 'demo-org/decisiones'), ('P2', 'demo-org/ajeno');
insert into public.agent_tasks (id, project_id, title, instructions, prompt, status, result_details)
values ('TASK-DEMO00002', 'P1', 'Tarea demo', 'Hacer algo', 'prompt', 'in_progress', '{"review_history": [1]}');
insert into public.development_plans (id, project_id, title) values ('PLAN-DEMO01', 'P1', 'Plan demo');
insert into public.repository_events (repository_id, type, dedupe_key, commits, occurred_at)
select id, 'merge', id || 'decision', '{aaa}', now() from public.project_repositories where github_full_name like 'demo-org/%';

create temp table d_ids as
select r.project_id, e.id from public.repository_events e join public.project_repositories r on r.id = e.repository_id
where r.github_full_name in ('demo-org/decisiones', 'demo-org/ajeno');
grant select on d_ids to authenticated, anon, service_role;

create or replace function public.t_decide(item_type text, item text, act text, expected text, target text, event_project text default 'P1', why text default null)
returns text language sql as $$
  select format('select public.resolve_status_difference(%L, %L, %L, %L, %L, %L, %L, %L, array[%s]::bigint[], %L)',
    'P1', item_type, item, 'merged_open', act, expected, target, 'code',
    (select id from d_ids where project_id = event_project), why);
$$;
grant execute on function public.t_decide(text, text, text, text, text, text, text) to authenticated, anon, service_role;

select public.t_agent('admin');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'done'), 'agentes');
select public.t_as('service');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'done'), 'agentes|permission denied');
select public.t_fails($q$insert into public.status_decisions (project_id, item_type, item_id, kind, action, verified_level) values ('P1', 'task', 'x', 'k', 'accepted', 'none')$q$, 'agentes|permission denied');
select public.t_as('cliente');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'done'), 'equipo');
select public.t_as('anon');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'done'), 'permission denied');

select public.t_as('colab');
select public.t_fails($q$insert into public.status_decisions (project_id, item_type, item_id, kind, action, verified_level) values ('P1', 'task', 'x', 'k', 'accepted', 'none')$q$, 'permission denied');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'queued', 'done'), 'cambió desde que se mostró');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'done', 'P2'), 'otro proyecto');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'in_progress'), 'distinto');
select public.t_fails(public.t_decide('task', 'TASK-DEMO00002', 'justified', 'in_progress', null), 'status_decisions_reason_check');
select public.t_eq((select status from public.agent_tasks where id = 'TASK-DEMO00002'), 'in_progress', 'nada cambió tras los rechazos');
select public.t_eq((select count(*)::int from public.status_decisions), 0, 'los rechazos no dejan registro');

do $$ begin execute public.t_decide('task', 'TASK-DEMO00002', 'accepted', 'in_progress', 'done'); end $$;
select public.t_eq((select status from public.agent_tasks where id = 'TASK-DEMO00002'), 'done', 'aceptar cambia el estado');
select public.t_eq((select result_details ->> 'closed_by_difference' from public.agent_tasks where id = 'TASK-DEMO00002'), 'merged_open', 'origen anotado');
select public.t_eq((select result_details ? 'review' or result_details ? 'quality' from public.agent_tasks where id = 'TASK-DEMO00002'), false, 'ni revisión ni evidencia inventadas');
select public.t_eq((select result_details ? 'review_history' from public.agent_tasks where id = 'TASK-DEMO00002'), true, 'se conserva el historial');
select public.t_eq((select old_status || '>' || new_status || ' ' || decided_by_name from public.status_decisions), 'in_progress>done Carlos Colaborador', 'quién y qué');

do $$ begin execute public.t_decide('task', 'TASK-DEMO00002', 'corrected', 'done', 'queued'); end $$;
select public.t_eq((select completed_at is null and claimed_by is null from public.agent_tasks where id = 'TASK-DEMO00002'), true, 'vuelve a la cola');

-- Las reglas de estados de los planes siguen mandando.
select public.t_fails(public.t_decide('plan', 'PLAN-DEMO01', 'corrected', 'draft', 'done'), 'no puede pasar');
select public.t_fails(public.t_decide('plan', 'PLAN-DEMO01', 'corrected', 'draft', 'approved'), 'Planes');
do $$ begin execute public.t_decide('plan', 'PLAN-DEMO01', 'justified', 'draft', null, 'P1', 'Se hizo como prueba previa'); end $$;
select public.t_eq((select status from public.development_plans where id = 'PLAN-DEMO01'), 'draft', 'justificar no cambia el estado');

do $$ begin execute public.t_decide('change', (select id::text from d_ids where project_id = 'P1'), 'justified', null, null, 'P1', 'Ajuste menor sin tarea'); end $$;
select public.t_fails(public.t_decide('change', (select id::text from d_ids where project_id = 'P1'), 'accepted', null, 'done'), 'solo se enlaza');

select public.t_fails('update public.status_decisions set reason = ''x''', 'permission denied');
select public.t_fails('delete from public.status_decisions', 'permission denied');
select public.t_eq((select count(*)::int from public.status_decisions), 4, 'todas quedan');
reset role;
select public.t_fails('update public.status_decisions set reason = ''x''', 'no se modifican');
select public.t_fails('delete from public.status_decisions', 'no se modifican');
select public.t_fails('truncate public.status_decisions', 'no se borran');
select public.t_agent('admin');
select public.t_eq((select count(*)::int from public.status_decisions), 0, 'un agente no lee las decisiones');
rollback;
