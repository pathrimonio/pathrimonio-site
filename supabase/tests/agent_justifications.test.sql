-- Pruebas de supabase/migrations/20261227000500_agent_justifications.sql en una base local desechable.
-- Se corre después de las demás pruebas (usa sus ayudantes).
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P1', 'Proyecto de prueba') on conflict do nothing;

begin;
insert into public.stories (id, project_id, status) values ('US-JUST', 'P1', 'Pendiente');

select public.t_as('colab');
select public.resolve_status_difference('P1', 'story', 'US-JUST', 'anchor_published', 'justified', 'Pendiente', null,
  'published', array[]::bigint[], 'Motivo inventado de prueba');

-- El agente del equipo lee la justificación por la función, pero la tabla le sigue vacía y no puede escribir.
select public.t_agent('admin');
select public.t_eq((select count(*)::int from public.status_justifications('P1') where item_id = 'US-JUST'), 1, 'agente lee');
select public.t_eq((select count(*)::int from public.status_decisions), 0, 'la tabla sigue cerrada al agente');
select public.t_fails($q$update public.status_decisions set reason = 'x'$q$, 'permission denied');
select public.t_fails($q$select public.resolve_status_difference('P1', 'story', 'US-JUST', 'k', 'justified', 'Pendiente', null, 'none', array[]::bigint[], 'Motivo inventado de prueba')$q$, 'agentes');

select public.t_as('service');
select public.t_eq((select count(*)::int from public.status_justifications() where item_id = 'US-JUST'), 1, 'llave de servicio lee');

select public.t_as('cliente');
select public.t_eq((select count(*)::int from public.status_justifications()), 0, 'fuera del equipo no ve nada');
select public.t_as('anon');
select public.t_fails('select * from public.status_justifications()', 'permission denied');
reset role;
select public.t_eq(
  (select string_agg(a, ',' order by a) from unnest((select proargnames from pg_proc where proname = 'status_justifications')) a where a in ('reason', 'decided_by_name')),
  null::text, 'sin motivo ni nombres');
rollback;
