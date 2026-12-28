-- Pruebas de supabase/migrations/20261227000400_element_anchors.sql en una base local desechable.
-- Las corre scripts/test-anchors-migration.sh después de las demás pruebas (usa sus ayudantes).
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P1', 'Proyecto de prueba'), ('P2', 'Otro proyecto') on conflict do nothing;

begin;
insert into public.project_repositories (project_id, github_full_name) values ('P1', 'demo-org/anclas'), ('P2', 'demo-org/lejano');
insert into public.stories (id, project_id, status) values ('US-DEMO1', 'P1', 'Pendiente'), ('US-AJENA', 'P2', 'Pendiente');
insert into public.business_flows (id, project_id, status) values ('BF-DEMO1', 'P1', 'validated');
insert into public.business_rules (id, project_id, status) values ('RN-DEMO1', 'P1', 'active');
insert into public.data_models (id, project_id, status) values ('DM-DEMO1', 'P1', 'Implementada');

create or replace function public.t_anchor(item_type text, item text, file text, confirm text default 'null', project text default 'P1')
returns text language sql as $$
  select format('insert into public.element_anchors (project_id, item_type, item_id, repository_id, path, confirmed_at) '
    || 'select %L, %L, %L, id, %L, %s from public.project_repositories where github_full_name = %L',
    project, item_type, item, file, confirm, 'demo-org/anclas');
$$;
grant execute on function public.t_anchor(text, text, text, text, text) to authenticated, anon, service_role;

-- Un agente con cuenta del equipo y la llave de servicio solo proponen.
select public.t_agent('admin');
do $$ begin execute public.t_anchor('story', 'US-DEMO1', 'src/agente.js', 'now()'); end $$;
select public.t_as('service');
do $$ begin perform public.propose_element_anchor('P1', 'story', 'US-DEMO1', 'DEMO-ORG/anclas', 'src/servicio.js', 'hacer', 'Agente demo'); end $$;
select public.t_fails($q$update public.element_anchors set confirmed_at = now()$q$, 'permission denied');
select public.t_fails($q$delete from public.element_anchors$q$, 'permission denied');
reset role;
select public.t_eq((select count(*)::int from public.element_anchors where confirmed_at is null and confirmed_by_name is null), 2, 'ninguna queda confirmada');
select public.t_eq((select count(*)::int from public.element_anchors where proposed_by_agent), 2, 'se sabe que las propuso un agente');

select public.t_agent('admin');
-- La política no le deja ver filas que actualizar.
update public.element_anchors set confirmed_at = now();
reset role;
select public.t_eq((select count(*)::int from public.element_anchors where confirmed_at is not null), 0, 'el agente no confirma');

select public.t_as('cliente');
select public.t_fails($q$insert into public.element_anchors (project_id, item_type, item_id, repository_id, path) values ('P1', 'story', 'US-DEMO1', gen_random_uuid(), 'src/x.js')$q$, 'row-level security|no está registrado');
select public.t_as('anon');
select public.t_fails(public.t_anchor('story', 'US-DEMO1', 'src/x.js'), 'permission denied');

select public.t_as('colab');
select public.t_fails(public.t_anchor('story', 'US-AJENA', 'src/x.js'), 'No existe');
select public.t_fails(public.t_anchor('story', 'US-DEMO1', '../secreto'), 'check constraint');
select public.t_fails(public.t_anchor('story', 'US-DEMO1', 'src/../x.js'), 'check constraint');
select public.t_fails(public.t_anchor('story', 'US-DEMO1', '/src/x.js'), 'check constraint');
do $$ begin
  execute public.t_anchor('story', 'US-DEMO1', 'src/persona.js', 'now()');
  execute public.t_anchor('flow', 'BF-DEMO1', 'src/flujo.js', 'now()');
  execute public.t_anchor('rule', 'RN-DEMO1', 'src/regla.js', 'now()');
  execute public.t_anchor('data_model', 'DM-DEMO1', 'supabase/migrations/1_demo.sql', 'now()');
end $$;
select public.t_fails(public.t_anchor('story', 'US-DEMO1', 'src/persona.js'), 'uq_element_anchors_active');
update public.element_anchors set confirmed_at = now() where path = 'src/agente.js';
select public.t_eq((select confirmed_by_name from public.element_anchors where path = 'src/agente.js'), 'Carlos Colaborador', 'quién confirmó');
select public.t_fails($q$update public.element_anchors set path = 'otra.js'$q$, 'permission denied');
update public.element_anchors set removed_at = now() where path = 'src/agente.js';
select public.t_eq((select removed_by_name from public.element_anchors where path = 'src/agente.js'), 'Carlos Colaborador', 'quién quitó');
select public.t_fails($q$update public.element_anchors set removed_at = now() where path = 'src/agente.js'$q$, 'ya se quitó');
select public.t_fails($q$insert into public.anchor_checks (anchor_id, state) select id, 'present' from public.element_anchors limit 1$q$, 'permission denied');
select public.t_fails('select public.applied_migration_names()', 'permission denied');

select public.t_as('service');
insert into public.anchor_checks (anchor_id, state, commit_sha, checked_at)
select id, 'present', 'abc', now() from public.element_anchors where path = 'src/persona.js';

-- Decisiones sobre los elementos.
reset role;
create or replace function public.t_element(item_type text, item text, act text, expected text, target text, why text default null)
returns text language sql as $$
  select format('select public.resolve_status_difference(%L, %L, %L, %L, %L, %L, %L, %L, array[]::bigint[], %L)',
    'P1', item_type, item, 'anchor_published', act, expected, target, 'published', why);
$$;
grant execute on function public.t_element(text, text, text, text, text, text) to authenticated, anon, service_role;

select public.t_agent('admin');
select public.t_fails(public.t_element('story', 'US-DEMO1', 'accepted', 'Pendiente', 'Implementada'), 'agentes');
select public.t_as('colab');
select public.t_fails(public.t_element('story', 'US-DEMO1', 'accepted', 'En Progreso', 'Implementada'), 'cambió desde que se mostró');
select public.t_fails(public.t_element('story', 'US-DEMO1', 'corrected', 'Pendiente', 'done'), 'no pasa a');
select public.t_fails(public.t_element('flow', 'BF-DEMO1', 'accepted', 'validated', 'implemented'), 'Procesos');
do $$ begin
  execute public.t_element('story', 'US-DEMO1', 'accepted', 'Pendiente', 'Implementada');
  execute public.t_element('rule', 'RN-DEMO1', 'corrected', 'active', 'draft');
  execute public.t_element('data_model', 'DM-DEMO1', 'corrected', 'Implementada', 'Aprobado por Arquitectura');
  execute public.t_element('flow', 'BF-DEMO1', 'justified', 'validated', null, 'Se adopta con la próxima versión');
end $$;
select public.t_eq((select status from public.stories where id = 'US-DEMO1'), 'Implementada', 'historia');
select public.t_eq((select status from public.business_rules where id = 'RN-DEMO1'), 'draft', 'regla');
select public.t_eq((select status from public.data_models where id = 'DM-DEMO1'), 'Aprobado por Arquitectura', 'tabla');
select public.t_eq((select status from public.business_flows where id = 'BF-DEMO1'), 'validated', 'el proceso no cambia');
select public.t_eq((select anchor_fingerprint like '%:present:abc' from public.status_decisions where item_id = 'US-DEMO1'), true, 'huella de las anclas');
reset role;
rollback;
