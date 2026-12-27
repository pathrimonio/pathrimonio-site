-- Pruebas de supabase/migrations/20261227000100_github_repository_events.sql en una base local desechable.
-- Las corre scripts/test-github-migration.sh tras el stub, agent_tasks (is_portal_staff) y la migración.
-- Personas, proyecto y repositorios inventados.
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P1', 'Proyecto de prueba') on conflict do nothing;
insert into public.portal_users (id, email, name, role) values
  ('U-ADMIN', 'admin@example.test', 'Ana Admin', 'Admin'),
  ('U-COLAB', 'colab@example.test', 'Carlos Colaborador', 'Colaborador'),
  ('U-OUT', 'cliente@example.test', 'Cliente Externo', 'Usuario Registrado')
on conflict do nothing;

create or replace function public.t_as(who text) returns void language plpgsql as $$
begin
  if who = 'anon' then
    perform set_config('role', 'anon', true);
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  elsif who = 'service' then
    perform set_config('role', 'service_role', true);
    perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  else
    perform set_config('role', 'authenticated', true);
    perform set_config('request.jwt.claims', format(
      '{"sub":"00000000-0000-0000-0000-00000000000a","email":"%s@example.test","role":"authenticated"}', who), true);
  end if;
end;
$$;

create or replace function public.t_fails(statement text, expected text) returns void language plpgsql as $$
begin
  execute statement;
  raise exception 'ESPERABA ERROR (%), pero pasó: %', expected, statement;
exception
  when others then
    if sqlerrm like 'ESPERABA ERROR%' then raise; end if;
    if sqlerrm !~* expected then
      raise exception 'Error distinto. Esperaba /%/ y llegó: %', expected, sqlerrm;
    end if;
end;
$$;

create or replace function public.t_eq(actual anyelement, expected anyelement, what text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FALLA %: esperaba %, llegó %', what, expected, actual;
  end if;
end;
$$;

create or replace function public.t_event(kind text, key text, commits text, tasks text, extra jsonb default '{}')
returns text language sql as $$
  select public.record_repository_event(jsonb_build_object(
    'repository_id', (select id from public.project_repositories where github_full_name = 'demo-org/demo_app'),
    'type', kind, 'dedupe_key', key, 'commits', string_to_array(commits, ','),
    'task_ids', case when tasks = '' then '[]'::jsonb else to_jsonb(string_to_array(tasks, ',')) end,
    'occurred_at', '2026-12-20T10:00:00Z') || extra);
$$;

grant execute on function public.t_as(text), public.t_fails(text, text), public.t_event(text, text, text, text, jsonb)
  to anon, authenticated, service_role;
grant execute on function public.t_eq(anyelement, anyelement, text) to anon, authenticated, service_role;

begin;
-- Solo una persona administradora registra repositorios, y no puede fingir una señal.
select public.t_as('admin');
insert into public.project_repositories (project_id, github_full_name) values ('P1', 'demo-org/demo_app');
select public.t_fails($q$insert into public.project_repositories (project_id, github_full_name) values ('P1', 'Demo-Org/Demo_App')$q$, 'unique|duplicate');
select public.t_fails($q$update public.project_repositories set last_signal_at = now()$q$, 'permission denied');
select public.t_fails($q$delete from public.project_repositories$q$, 'permission denied');
update public.project_repositories set ci_workflows = '{CI}';

select public.t_as('colab');
select public.t_eq((select count(*)::int from public.project_repositories), 1, 'el equipo lee repositorios');
select public.t_fails($q$insert into public.project_repositories (project_id, github_full_name) values ('P1', 'demo-org/otro')$q$, 'row-level security');
update public.project_repositories set active = false;
select public.t_eq((select active from public.project_repositories), true, 'un colaborador no cambia repositorios');

select public.t_as('cliente');
select public.t_eq((select count(*)::int from public.project_repositories), 0, 'fuera del equipo no se ve nada');
select public.t_as('anon');
select public.t_fails('select * from public.repository_events', 'permission denied');
select public.t_fails('select * from public.project_repositories', 'permission denied');

-- El servidor escribe: unión de códigos sin duplicar.
select public.t_as('service');
select public.t_eq(public.t_event('merge', 'k-merge', 'aaa', 'TASK-A'), 'inserted', 'primer guardado');
select public.t_eq(public.t_event('merge', 'k-merge', 'aaa', 'TASK-B,TASK-A', '{"pr_number": 7, "url": "https://example.test/pull/7"}'), 'updated', 'llega el PR');
select public.t_eq(public.t_event('merge', 'k-merge', 'aaa', 'TASK-A'), 'unchanged', 'aviso repetido');
select public.t_eq((select task_ids from public.repository_events where dedupe_key = 'k-merge'), '{TASK-A,TASK-B}'::text[], 'códigos unidos');
select public.t_eq((select commits from public.repository_events where dedupe_key = 'k-merge'), '{aaa}'::text[], 'commit sin repetir');
select public.t_eq((select pr_number from public.repository_events where dedupe_key = 'k-merge'), 7, 'conserva el PR');
select public.t_eq((select count(*)::int from public.repository_events), 1, 'una sola fila');
select public.t_eq((select historical from public.repository_events where dedupe_key = 'k-merge'), false, 'en vivo');
select public.t_event('merge', 'k-merge', 'aaa', '', '{"historical": true}');
select public.t_eq((select historical from public.repository_events where dedupe_key = 'k-merge'), false, 'la carga no lo vuelve histórico');

select public.t_event('ci', 'k-ci', 'ccc', '', '{"result": "success"}');
select public.t_event('ci', 'k-ci', 'ccc,aaa', '', '{"result": "success"}');
select public.t_eq((select commits from public.repository_events where dedupe_key = 'k-ci'), '{ccc,aaa}'::text[], 'la cobertura se suma y la señal va primero');

-- La reversión hereda códigos en cualquier orden.
select public.t_event('revert', 'k-rev', 'aaa', '');
select public.t_eq((select task_ids from public.repository_events where dedupe_key = 'k-rev'), '{TASK-A,TASK-B}'::text[], 'reversión después del merge');
select public.t_event('revert', 'k-rev2', 'bbb', '');
select public.t_event('merge', 'k-merge2', 'bbb', 'TASK-C');
select public.t_eq((select task_ids from public.repository_events where dedupe_key = 'k-rev2'), '{TASK-C}'::text[], 'reversión antes del merge');

select public.t_fails($q$select public.t_event('merge', 'k-mal', 'ddd', '', '{"result": "tal vez"}')$q$, 'check');

update public.project_repositories set last_signal_at = now();

-- Ninguna cuenta autenticada, ni administradora, escribe hechos.
select public.t_as('admin');
select public.t_eq((select count(*)::int from public.repository_events), 5, 'el equipo lee los hechos');
select public.t_fails($q$insert into public.repository_events (repository_id, type, dedupe_key, commits, occurred_at)
  select id, 'merge', 'k-falso', '{fff}', now() from public.project_repositories$q$, 'permission denied');
select public.t_fails($q$update public.repository_events set result = 'success'$q$, 'permission denied');
select public.t_fails('delete from public.repository_events', 'permission denied');
select public.t_fails('truncate public.repository_events', 'permission denied');
select public.t_fails($q$select public.record_repository_event('{}'::jsonb)$q$, 'permission denied');
select public.t_as('anon');
select public.t_fails($q$select public.record_repository_event('{}'::jsonb)$q$, 'permission denied');
rollback;
