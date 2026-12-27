-- ============================================================================
-- Planes de desarrollo: devolución solo por administrador y comentarios del equipo
-- (fase 1, parte 3 de docs/SDD_Desarrollo_con_Agentes_y_Claude_Duet.md)
-- ============================================================================
-- Completa 20261224001000_development_plans.sql, que ya dejaba aprobar solo a una persona administradora:
--   * Devolver un plan (in_review → draft) también es una decisión de revisión: solo la toma una persona
--     administradora desde el portal, nunca la llave de servicio ni un agente, y con una nota de al menos
--     10 caracteres (RETURN_NOTE_MIN en src/lib/plans/planView.js).
--   * Al enviar o volver a enviar un plan a revisión se borra la nota anterior, para que cada devolución
--     traiga su nota escrita en ese momento. Las notas viejas quedan en development_plan_versions.
--   * development_plan_comments: el equipo comenta un plan. Los comentarios no se editan ni se borran
--     (son parte de la revisión); el autor lo pone la base.
--
-- Idempotente: se puede ejecutar dos veces. Se revierte con
-- supabase/rollbacks/20261224004000_development_plan_review_comments.down.sql.
-- ============================================================================

-- ── 1. Devolver un plan ─────────────────────────────────────────────────────
create or replace function public.development_plans_review_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_end_user boolean := auth.uid() is not null and coalesce(auth.jwt() ->> 'role', '') <> 'service_role';
begin
  if new.status = 'in_review' and old.status is distinct from 'in_review' then
    new.review_note := null;
    return new;
  end if;

  if old.status = 'in_review' and new.status = 'draft' then
    if not v_end_user then
      raise exception 'Los agentes y la llave de servicio no pueden devolver planes. Una persona administradora debe revisar el plan % desde el portal.', old.id;
    end if;
    if not public.is_portal_admin() then
      raise exception 'Solo una persona administradora del portal puede devolver el plan %. Los colaboradores lo preparan y lo comentan.', old.id;
    end if;
    if length(btrim(coalesce(new.review_note, ''), E' \t\r\n\f\v')) < 10 then
      raise exception 'Para devolver el plan % escribe una nota de al menos 10 caracteres con lo que hay que cambiar.', old.id;
    end if;
    new.review_note := btrim(new.review_note, E' \t\r\n\f\v');
  end if;

  return new;
end;
$$;

-- Corre después de trg_development_plans_guard (orden alfabético), que ya validó la transición.
drop trigger if exists trg_development_plans_review_guard on public.development_plans;
create trigger trg_development_plans_review_guard before update on public.development_plans
  for each row execute function public.development_plans_review_guard();

-- ── 2. Comentarios del equipo ───────────────────────────────────────────────
create table if not exists public.development_plan_comments (
  id              bigint generated always as identity primary key,
  plan_id         text not null references public.development_plans(id) on delete cascade,
  project_id      text not null,
  plan_version    integer,
  body            text not null check (length(btrim(body)) between 1 and 4000),
  author_user_id  text,
  author_name     text,
  created_at      timestamptz not null default now()
);

create index if not exists idx_development_plan_comments_plan
  on public.development_plan_comments(plan_id, created_at);

create or replace function public.development_plan_comments_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_end_user boolean := auth.uid() is not null and coalesce(auth.jwt() ->> 'role', '') <> 'service_role';
  v_user_id text;
  v_plan record;
begin
  if tg_op = 'INSERT' then
    select p.project_id, p.version into v_plan from public.development_plans p where p.id = new.plan_id;
    if not found then
      raise exception 'El plan % no existe.', new.plan_id;
    end if;
    new.project_id := v_plan.project_id;
    new.plan_version := v_plan.version;
    new.body := btrim(new.body);
    new.created_at := now();
    if v_end_user then
      v_user_id := public.current_portal_user_id();
      new.author_user_id := v_user_id;
      new.author_name := (select coalesce(pu.name, pu.email) from public.portal_users pu where pu.id = v_user_id);
    else
      new.author_user_id := null;
      new.author_name := coalesce(nullif(btrim(new.author_name), ''), 'agente');
    end if;
    return new;
  end if;
  -- Borrar el plan arrastra sus comentarios; cuando llega ese borrado en cascada el plan ya no existe.
  if tg_op = 'DELETE' and not exists (select 1 from public.development_plans p where p.id = old.plan_id) then
    return old;
  end if;
  raise exception 'Los comentarios de un plan no se editan ni se borran (plan %). Escribe un comentario nuevo.', old.plan_id;
end;
$$;

drop trigger if exists trg_development_plan_comments_guard on public.development_plan_comments;
create trigger trg_development_plan_comments_guard before insert or update or delete on public.development_plan_comments
  for each row execute function public.development_plan_comments_guard();

create or replace function public.development_plan_comments_block_truncate()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'Los comentarios de los planes no se borran.';
end;
$$;

drop trigger if exists trg_development_plan_comments_no_truncate on public.development_plan_comments;
create trigger trg_development_plan_comments_no_truncate before truncate on public.development_plan_comments
  for each statement execute function public.development_plan_comments_block_truncate();

alter table public.development_plan_comments enable row level security;

drop policy if exists development_plan_comments_staff_read on public.development_plan_comments;
create policy development_plan_comments_staff_read
  on public.development_plan_comments for select to authenticated
  using (public.is_portal_staff());

drop policy if exists development_plan_comments_staff_insert on public.development_plan_comments;
create policy development_plan_comments_staff_insert
  on public.development_plan_comments for insert to authenticated
  with check (public.is_portal_staff());

-- Supabase da todos los permisos a anon y authenticated en tablas nuevas; TRUNCATE además se salta RLS.
revoke all on public.development_plan_comments from anon, authenticated;
grant select, insert on public.development_plan_comments to authenticated;

do $$
begin
  alter publication supabase_realtime add table public.development_plan_comments;
exception when duplicate_object then
  null;
end;
$$;
