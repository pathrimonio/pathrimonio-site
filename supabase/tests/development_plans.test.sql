-- Pruebas de supabase/migrations/20261224001000_development_plans.sql en un Postgres local desechable.
-- Las corre scripts/test-plans-migration.sh: aplica el stub, agent_tasks y la migración dos veces, y luego esto.
-- Personas y proyecto inventados.
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P1', 'Proyecto de prueba'), ('P2', 'Otro proyecto') on conflict do nothing;
insert into public.portal_users (id, email, name, role) values
  ('U-ADMIN', 'admin@example.test', 'Ana Admin', 'Admin'),
  ('U-COLAB', 'colab@example.test', 'Carlos Colaborador', 'Colaborador'),
  ('U-OUT', 'cliente@example.test', 'Cliente Externo', 'Usuario Registrado')
on conflict do nothing;

create or replace function public.t_as(who text) returns void language plpgsql as $$
begin
  case who
    when 'admin' then
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","email":"admin@example.test","role":"authenticated"}', true);
    when 'colab' then
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","email":"colab@example.test","role":"authenticated"}', true);
    when 'outsider' then
      perform set_config('role', 'authenticated', true);
      perform set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000e","email":"cliente@example.test","role":"authenticated"}', true);
    when 'anon' then
      perform set_config('role', 'anon', true);
      perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    when 'service' then
      perform set_config('role', 'service_role', true);
      perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  end case;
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
    raise notice 'ok, rechazado: %', sqlerrm;
end;
$$;

create or replace function public.t_eq(actual anyelement, expected anyelement, what text) returns void language plpgsql as $$
begin
  if actual is distinct from expected then
    raise exception 'FALLA %: esperaba %, llegó %', what, expected, actual;
  end if;
  raise notice 'ok: %', what;
end;
$$;

grant execute on function public.t_as(text), public.t_fails(text, text) to anon, authenticated, service_role;
grant execute on function public.t_eq(anyelement, anyelement, text) to anon, authenticated, service_role;

-- Un plan completo, con los once puntos.
create or replace function public.t_full_plan() returns jsonb language sql immutable as $$
  select '{
    "problem": {"statement": "Se programa sin plan aprobado", "affected": "Equipo técnico"},
    "expected_result": {"statement": "Toda tarea nace de un plan", "measure": "Tareas con plan sobre el total"},
    "scope": {"includes": "Tablas y reglas", "excludes": "MCP y pantallas"},
    "context": {"dataModelIds": ["DM-agent_tasks"], "notes": ""},
    "acceptance_criteria": ["Un plan incompleto no pasa a revisión"],
    "technical_decision": {"chosen": "Disparadores", "discarded": "Solo en el código", "reason": "La llave de servicio se salta RLS"},
    "risks": {"level": "alto", "summary": "Bloquear tareas existentes; se evita con plan_id opcional"},
    "data_security": {"detail": "Dos tablas nuevas con RLS del equipo", "not_applicable": false},
    "tests": ["Migración dos veces en Postgres local"],
    "release": {"deploy": "Aplicar la migración", "rollback": "Ejecutar el archivo de reversión"},
    "open_questions": [{"question": "¿Quién aprueba?", "answer": "Administradores"}]
  }'::jsonb;
$$;
grant execute on function public.t_full_plan() to anon, authenticated, service_role;

-- 1. Un plan incompleto no pasa a revisión y dice qué falta ─────────────────
begin;
select public.t_as('colab');
insert into public.development_plans (id, project_id, title, content)
  values ('PLAN-INC', 'P1', 'Plan incompleto', '{"problem": {"statement": "Algo falla"}, "scope": {"includes": "x"}}');
select public.t_fails($$update public.development_plans set status = 'in_review' where id = 'PLAN-INC'$$,
  'no puede pasar a revisión porque le faltan estos puntos: Problema \(a quién afecta\); Resultado esperado \(qué resultado se espera y cómo se mide\); Alcance \(qué queda fuera\); Contexto');
select public.t_fails($$insert into public.development_plans (id, project_id, title, content, status) values ('PLAN-X', 'P1', 'x', '{}', 'approved')$$,
  'row-level security|nace como borrador');
commit;

begin;
select public.t_as('service');
select public.t_fails($$insert into public.development_plans (id, project_id, title, content, status) values ('PLAN-X', 'P1', 'x', '{}', 'in_review')$$,
  'nace como borrador');
select public.t_fails($$update public.development_plans set status = 'approved' where id = 'PLAN-INC'$$, 'no puede pasar de «Borrador» a «Aprobado»');
commit;

-- 2. Solo un administrador aprueba ──────────────────────────────────────────
begin;
select public.t_as('colab');
insert into public.development_plans (id, project_id, title, content) values ('PLAN-OK', 'P1', 'Plan completo', public.t_full_plan());
update public.development_plans set status = 'in_review' where id = 'PLAN-OK';
select public.t_fails($$update public.development_plans set status = 'approved' where id = 'PLAN-OK'$$, 'Solo una persona administradora');
commit;

begin;
select public.t_as('service');
select public.t_fails($$update public.development_plans set status = 'approved' where id = 'PLAN-OK'$$, 'llave de servicio no pueden aprobar');
commit;

begin;
select public.t_as('service');
update public.development_plans set approved_by_user_id = 'U-COLAB', approved_at = now() where id = 'PLAN-OK';
select public.t_eq((select approved_by_user_id from public.development_plans where id = 'PLAN-OK'), null::text, 'nadie se pone de aprobador a mano');
select public.t_eq((select created_by_user_id from public.development_plans where id = 'PLAN-OK'), 'U-COLAB', 'el autor lo pone la base');
commit;

-- 3. Una tarea de un plan sin aprobar no se toma, ni con la llave de servicio ─
begin;
select public.t_as('service');
insert into public.agent_tasks (id, project_id, title, instructions, prompt, plan_id)
  values ('TASK-PLAN', 'P1', 'Tarea del plan', 'Hacer algo', '# TASK-PLAN', 'PLAN-OK');
insert into public.agent_tasks (id, project_id, title, instructions, prompt)
  values ('TASK-SOLA', 'P1', 'Tarea sin plan', 'Hacer algo', '# TASK-SOLA');
select public.t_fails($$update public.agent_tasks set status = 'in_progress', claimed_by = 'Agente', claimed_at = now() where id = 'TASK-PLAN' and status = 'queued'$$,
  'La tarea TASK-PLAN pertenece al plan PLAN-OK, que está en estado «En revisión». Solo se puede tomar cuando una persona administradora aprueba el plan en el portal');
select public.t_fails($$insert into public.agent_tasks (id, project_id, title, instructions, prompt, plan_id, status) values ('TASK-DIRECTA', 'P1', 't', 'i', 'p', 'PLAN-OK', 'in_progress')$$,
  'pertenece al plan PLAN-OK');
select public.t_fails($$insert into public.agent_tasks (id, project_id, title, instructions, prompt, plan_id) values ('TASK-P2', 'P2', 't', 'i', 'p', 'PLAN-OK')$$,
  'es de otro proyecto');
-- 4. Una tarea sin plan se toma y se cierra igual que antes.
update public.agent_tasks set status = 'in_progress', claimed_by = 'Agente', claimed_at = now() where id = 'TASK-SOLA' and status = 'queued';
update public.agent_tasks set status = 'done', completed_at = now() where id = 'TASK-SOLA';
select public.t_eq((select status from public.agent_tasks where id = 'TASK-SOLA'), 'done', 'tarea sin plan tomada y cerrada');
commit;

begin;
select public.t_as('colab');
select public.t_fails($$update public.agent_tasks set status = 'in_progress' where id = 'TASK-PLAN'$$, 'pertenece al plan PLAN-OK');
commit;

-- El administrador aprueba; la tarea ya se puede tomar.
begin;
select public.t_as('admin');
update public.development_plans set status = 'approved' where id = 'PLAN-OK';
select public.t_eq((select approved_by_user_id from public.development_plans where id = 'PLAN-OK'), 'U-ADMIN', 'aprobó el administrador');
select public.t_eq((select approved_version from public.development_plans where id = 'PLAN-OK'), 1, 'aprobó la versión 1');
commit;

begin;
select public.t_as('service');
update public.agent_tasks set status = 'in_progress', claimed_by = 'Agente', claimed_at = now() where id = 'TASK-PLAN' and status = 'queued';
select public.t_eq((select status from public.agent_tasks where id = 'TASK-PLAN'), 'in_progress', 'tarea de plan aprobado tomada');
update public.agent_tasks set status = 'queued', claimed_by = null, claimed_at = null where id = 'TASK-PLAN';
commit;

-- 5. Editar un plan aprobado crea versión, vuelve a revisión y conserva la anterior ─
begin;
select public.t_as('colab');
update public.development_plans set content = jsonb_set(content, '{scope,excludes}', '"MCP, pantallas y GitHub"') where id = 'PLAN-OK';
select public.t_eq((select status from public.development_plans where id = 'PLAN-OK'), 'in_review', 'editar lo aprobado lo devuelve a revisión');
select public.t_eq((select version from public.development_plans where id = 'PLAN-OK'), 2, 'editar lo aprobado sube la versión');
select public.t_eq((select approved_by_user_id from public.development_plans where id = 'PLAN-OK'), null::text, 'la aprobación anterior ya no vale');
select public.t_eq((select content #>> '{scope,excludes}' from public.development_plan_versions where plan_id = 'PLAN-OK' and event = 'approved'),
  'MCP y pantallas', 'la versión aprobada sigue intacta');
select public.t_eq((select string_agg(version || ':' || event, ',' order by id) from public.development_plan_versions where plan_id = 'PLAN-OK'),
  '1:submitted,1:approved,2:changed', 'historial de versiones');
commit;

begin;
select public.t_as('service');
select public.t_fails($$update public.agent_tasks set status = 'in_progress' where id = 'TASK-PLAN'$$, 'que está en estado «En revisión»');
select public.t_fails($$update public.development_plan_versions set note = 'x' where plan_id = 'PLAN-OK'$$, 'no se modifican ni se borran');
select public.t_fails($$delete from public.development_plan_versions where plan_id = 'PLAN-OK'$$, 'no se modifican ni se borran');
select public.t_fails($$insert into public.development_plan_versions (plan_id, project_id, version, event, status, title, content) values ('PLAN-OK', 'P1', 9, 'approved', 'approved', 't', '{}')$$,
  'no se insertan a mano');
select public.t_fails($$truncate public.development_plan_versions$$, 'no se borran');
select public.t_fails($$update public.development_plans set content = '{}' where id = 'PLAN-OK'$$, 'le faltan estos puntos');
commit;

begin;
select public.t_as('admin');
select public.t_fails($$update public.development_plans set status = 'approved', title = 'Otro título' where id = 'PLAN-OK'$$, 'Guarda los cambios primero');
update public.development_plans set status = 'draft', review_note = 'Falta detallar la reversión' where id = 'PLAN-OK';
select public.t_eq((select note from public.development_plan_versions where plan_id = 'PLAN-OK' and event = 'returned'),
  'Falta detallar la reversión', 'la devolución guarda su nota');
select public.t_fails($$update public.development_plans set status = 'in_progress' where id = 'PLAN-OK'$$, 'no puede pasar de «Borrador» a «En curso»');
commit;

-- 6. Fuera del equipo y sin sesión: ni leer ni escribir ─────────────────────
begin;
select public.t_as('outsider');
select public.t_eq((select count(*) from public.development_plans), 0::bigint, 'usuario externo no lee planes');
select public.t_eq((select count(*) from public.development_plan_versions), 0::bigint, 'usuario externo no lee versiones');
select public.t_fails($$insert into public.development_plans (id, project_id, title) values ('PLAN-EXT', 'P1', 'x')$$, 'row-level security');
update public.development_plans set title = 'hackeado' where id = 'PLAN-OK';
commit;

begin;
select public.t_as('anon');
select public.t_fails($$select count(*) from public.development_plans$$, 'permission denied');
select public.t_fails($$select count(*) from public.development_plan_versions$$, 'permission denied');
select public.t_fails($$insert into public.development_plans (id, project_id, title) values ('PLAN-ANON', 'P1', 'x')$$, 'permission denied');
commit;

begin;
select public.t_as('colab');
select public.t_fails($$delete from public.development_plans where id = 'PLAN-OK'$$, 'permission denied');
select public.t_fails($$truncate public.development_plans$$, 'permission denied');
select public.t_eq((select title from public.development_plans where id = 'PLAN-OK'), 'Plan completo', 'nadie de fuera cambió el título');
commit;

-- Borrar el proyecto arrastra planes, versiones y tareas.
begin;
delete from public.projects where id = 'P1';
select public.t_eq((select count(*) from public.development_plan_versions), 0::bigint, 'borrar el proyecto arrastra el historial');
rollback;

\echo 'TODAS LAS PRUEBAS DE PLANES PASARON'
