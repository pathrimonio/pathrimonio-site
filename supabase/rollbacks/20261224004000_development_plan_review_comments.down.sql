-- Revierte supabase/migrations/20261224004000_development_plan_review_comments.sql.
-- Borra los comentarios de los planes y quita la regla de devolución; los planes y sus versiones se conservan.
-- Ejecútalo antes que 20261224001000_development_plans.down.sql y solo con el sí de un administrador:
-- los comentarios borrados no se recuperan.
begin;

drop trigger if exists trg_development_plans_review_guard on public.development_plans;
drop function if exists public.development_plans_review_guard();

do $$
begin
  alter publication supabase_realtime drop table public.development_plan_comments;
exception when undefined_object or undefined_table then
  null;
end;
$$;

-- Sin quitar antes estos disparadores, el borrado de los comentarios se rechaza.
drop trigger if exists trg_development_plan_comments_guard on public.development_plan_comments;
drop trigger if exists trg_development_plan_comments_no_truncate on public.development_plan_comments;
drop table if exists public.development_plan_comments;
drop function if exists public.development_plan_comments_guard();
drop function if exists public.development_plan_comments_block_truncate();

commit;
