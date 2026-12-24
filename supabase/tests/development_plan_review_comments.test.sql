-- Pruebas de supabase/migrations/20261224004000_development_plan_review_comments.sql en un Postgres local desechable.
-- Las corre scripts/test-plans-migration.sh después de development_plans.test.sql, que deja t_as, t_fails,
-- t_eq y t_full_plan. Personas y proyecto inventados.
\set ON_ERROR_STOP on

insert into public.projects (id, name) values ('P3', 'Proyecto de comentarios') on conflict do nothing;

begin;
select public.t_as('colab');
insert into public.development_plans (id, project_id, title, content) values ('PLAN-REV', 'P3', 'Plan para devolver', public.t_full_plan());
update public.development_plans set status = 'in_review' where id = 'PLAN-REV';
commit;

-- 1. Un colaborador no devuelve, ni con nota ─────────────────────────────────
begin;
select public.t_as('colab');
select public.t_fails($$update public.development_plans set status = 'draft', review_note = 'No me convence el alcance' where id = 'PLAN-REV'$$,
  'Solo una persona administradora del portal puede devolver el plan PLAN-REV');
commit;

-- 2. La llave de servicio (agentes y MCP) tampoco ──────────────────────────────
begin;
select public.t_as('service');
select public.t_fails($$update public.development_plans set status = 'draft', review_note = 'Devuelto por un agente' where id = 'PLAN-REV'$$,
  'llave de servicio no pueden devolver planes');
commit;

-- 3. El administrador devuelve solo con una nota de verdad ─────────────────────
begin;
select public.t_as('admin');
select public.t_fails($$update public.development_plans set status = 'draft' where id = 'PLAN-REV'$$, 'nota de al menos 10 caracteres');
select public.t_fails($$update public.development_plans set status = 'draft', review_note = '   corto  ' where id = 'PLAN-REV'$$, 'nota de al menos 10 caracteres');
update public.development_plans set status = 'draft', review_note = '  Falta decir quién revierte la migración  ' where id = 'PLAN-REV';
select public.t_eq((select review_note from public.development_plans where id = 'PLAN-REV'), 'Falta decir quién revierte la migración', 'la nota se guarda sin espacios sobrantes');
select public.t_eq((select note from public.development_plan_versions where plan_id = 'PLAN-REV' and event = 'returned'),
  'Falta decir quién revierte la migración', 'el historial guarda la nota de la devolución');
commit;

-- 4. Volver a enviar borra la nota: la siguiente devolución necesita la suya ───
begin;
select public.t_as('colab');
update public.development_plans set status = 'in_review' where id = 'PLAN-REV';
select public.t_eq((select review_note from public.development_plans where id = 'PLAN-REV'), null::text, 'al reenviar se borra la nota anterior');
commit;

begin;
select public.t_as('admin');
select public.t_fails($$update public.development_plans set status = 'draft' where id = 'PLAN-REV'$$, 'nota de al menos 10 caracteres');
-- Aprobar sigue igual que antes.
update public.development_plans set status = 'approved' where id = 'PLAN-REV';
select public.t_eq((select approved_by_user_id from public.development_plans where id = 'PLAN-REV'), 'U-ADMIN', 'el administrador aprueba');
commit;

-- 5. El equipo comenta; el autor y la versión los pone la base ──────────────────
begin;
select public.t_as('colab');
insert into public.development_plan_comments (plan_id, project_id, body, author_user_id, author_name, plan_version)
  values ('PLAN-REV', 'OTRO', '  ¿Probamos la reversión en staging?  ', 'U-ADMIN', 'Ana Admin', 99);
select public.t_eq((select author_user_id from public.development_plan_comments where plan_id = 'PLAN-REV'), 'U-COLAB', 'el autor lo pone la base');
select public.t_eq((select author_name from public.development_plan_comments where plan_id = 'PLAN-REV'), 'Carlos Colaborador', 'nombre del autor');
select public.t_eq((select project_id from public.development_plan_comments where plan_id = 'PLAN-REV'), 'P3', 'el proyecto sale del plan');
select public.t_eq((select plan_version from public.development_plan_comments where plan_id = 'PLAN-REV'), 1, 'la versión sale del plan');
select public.t_eq((select body from public.development_plan_comments where plan_id = 'PLAN-REV'), '¿Probamos la reversión en staging?', 'texto sin espacios sobrantes');
select public.t_fails($$insert into public.development_plan_comments (plan_id, project_id, body) values ('PLAN-REV', 'P3', '   ')$$, 'check');
select public.t_fails($$insert into public.development_plan_comments (plan_id, project_id, body) values ('PLAN-NO', 'P3', 'Hola')$$, 'no existe');
select public.t_fails($$update public.development_plan_comments set body = 'cambiado' where plan_id = 'PLAN-REV'$$, 'permission denied');
select public.t_fails($$delete from public.development_plan_comments where plan_id = 'PLAN-REV'$$, 'permission denied');
commit;

begin;
select public.t_as('admin');
insert into public.development_plan_comments (plan_id, project_id, body) values ('PLAN-REV', 'P3', 'Aprobado: la reversión ya está escrita.');
select public.t_eq((select count(*) from public.development_plan_comments where plan_id = 'PLAN-REV'), 2::bigint, 'el administrador también comenta');
commit;

begin;
select public.t_as('service');
insert into public.development_plan_comments (plan_id, project_id, body) values ('PLAN-REV', 'P3', 'Comentario de un agente');
select public.t_eq((select author_name from public.development_plan_comments where body = 'Comentario de un agente'), 'agente', 'sin persona, el autor es «agente»');
select public.t_fails($$update public.development_plan_comments set body = 'x' where plan_id = 'PLAN-REV'$$, 'no se editan ni se borran');
select public.t_fails($$delete from public.development_plan_comments where plan_id = 'PLAN-REV'$$, 'no se editan ni se borran');
select public.t_fails($$truncate public.development_plan_comments$$, 'no se borran');
commit;

-- 6. Fuera del equipo y sin sesión: ni leer ni comentar ─────────────────────────
begin;
select public.t_as('outsider');
select public.t_eq((select count(*) from public.development_plan_comments), 0::bigint, 'usuario externo no lee comentarios');
select public.t_fails($$insert into public.development_plan_comments (plan_id, project_id, body) values ('PLAN-REV', 'P3', 'Hola')$$, 'row-level security');
commit;

begin;
select public.t_as('anon');
select public.t_fails($$select count(*) from public.development_plan_comments$$, 'permission denied');
select public.t_fails($$insert into public.development_plan_comments (plan_id, project_id, body) values ('PLAN-REV', 'P3', 'Hola')$$, 'permission denied');
commit;

-- Borrar el proyecto arrastra el plan y sus comentarios.
begin;
delete from public.projects where id = 'P3';
select public.t_eq((select count(*) from public.development_plan_comments), 0::bigint, 'borrar el proyecto arrastra los comentarios');
rollback;

\echo 'TODAS LAS PRUEBAS DE DEVOLUCIÓN Y COMENTARIOS PASARON'
