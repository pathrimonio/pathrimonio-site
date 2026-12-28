-- Pruebas de supabase/migrations/20261227000200_work_event_links.sql en una base local desechable.
-- Las corre scripts/test-links-migration.sh después de github_repository_events.test.sql (usa sus ayudantes).
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P1', 'Proyecto de prueba'), ('P2', 'Otro proyecto') on conflict do nothing;

create or replace function public.t_agent(who text) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims', format(
    '{"sub":"00000000-0000-0000-0000-00000000000a","email":"%s@example.test","role":"authenticated","client_id":"cliente-oauth"}', who), true);
end;
$$;
grant execute on function public.t_agent(text) to anon, authenticated, service_role;

begin;
insert into public.project_repositories (project_id, github_full_name) values ('P1', 'demo-org/demo_app'), ('P2', 'demo-org/otra');
insert into public.agent_tasks (id, project_id, title, instructions, prompt, status)
values ('TASK-DEMO00001', 'P1', 'Tarea demo', 'Hacer algo', 'prompt', 'queued');
insert into public.repository_events (repository_id, type, dedupe_key, commits, occurred_at)
select id, kind, id || kind, '{aaa}', now() from public.project_repositories, unnest(array['merge', 'ci']) kind;

create temp table t_ids as
select r.project_id, e.type, e.id from public.repository_events e join public.project_repositories r on r.id = e.repository_id;
grant select on t_ids to authenticated, anon, service_role;

create or replace function public.t_link(project text, kind text) returns text language sql as $$
  select format('insert into public.work_event_links (task_id, event_id) values (%L, %s)',
    'TASK-DEMO00001', (select id from t_ids where project_id = project and type = kind));
$$;
grant execute on function public.t_link(text, text) to authenticated, anon, service_role;

select public.t_as('colab');
select public.t_fails(public.t_link('P2', 'merge'), 'mismo proyecto');
select public.t_fails(public.t_link('P1', 'ci'), 'mismo proyecto');
select public.t_fails($q$insert into public.work_event_links (task_id, event_id, linked_by_name) values ('TASK-DEMO00001', 1, 'otro')$q$, 'permission denied');

select public.t_agent('admin');
select public.t_fails(public.t_link('P1', 'merge'), 'agentes|row-level security');
select public.t_as('service');
select public.t_fails(public.t_link('P1', 'merge'), 'agentes');
select public.t_as('cliente');
select public.t_fails(public.t_link('P1', 'merge'), 'equipo|row-level security');
select public.t_as('anon');
select public.t_fails('select * from public.work_event_links', 'permission denied');

select public.t_as('colab');
do $$ begin execute public.t_link('P1', 'merge'); end $$;
select public.t_eq((select linked_by_name from public.work_event_links), 'Carlos Colaborador', 'quién lo pone la base');
select public.t_eq((select linked_at is not null from public.work_event_links), true, 'cuándo lo pone la base');
select public.t_fails(public.t_link('P1', 'merge'), 'duplicate|unique');
select public.t_fails('delete from public.work_event_links', 'permission denied');
select public.t_fails('update public.work_event_links set task_id = ''x''', 'permission denied');

select public.t_agent('admin');
update public.work_event_links set removed_at = now();
select public.t_eq((select count(*)::int from public.work_event_links where removed_at is null), 1, 'un agente no quita enlaces');

select public.t_as('admin');
update public.work_event_links set removed_at = '2000-01-01';
select public.t_eq((select removed_by_name from public.work_event_links), 'Ana Admin', 'queda quién lo quitó');
select public.t_eq((select removed_at > '2026-01-01' from public.work_event_links), true, 'la fecha no la elige el cliente');
select public.t_fails('update public.work_event_links set removed_at = now()', 'una sola vez');
do $$ begin execute public.t_link('P1', 'merge'); end $$;
select public.t_eq((select count(*)::int from public.work_event_links), 2, 'el enlace quitado deja rastro');

-- La revisión de la tarea solo la escribe una persona.
update public.agent_tasks set status = 'done', result_details = '{"review": {"verdict": "approved"}}' where id = 'TASK-DEMO00001';
select public.t_as('service');
update public.agent_tasks set result_details = result_details || '{"nota": 1}' where id = 'TASK-DEMO00001';
update public.agent_tasks set result_details = '{}' where id = 'TASK-DEMO00001';
select public.t_fails($q$update public.agent_tasks set result_details = '{"review": {"verdict": "approved"}}' where id = 'TASK-DEMO00001'$q$, 'persona');
select public.t_agent('admin');
select public.t_fails($q$update public.agent_tasks set result_details = '{"review": {"verdict": "approved"}}' where id = 'TASK-DEMO00001'$q$, 'persona');
rollback;
