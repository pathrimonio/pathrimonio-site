-- ============================================================
-- Pathcom — bitácora de decisiones y riesgos de cambios del software
-- ============================================================

-- Cada cambio que Pathcom ejecuta o evalúa desde un prompt queda con su nivel de riesgo, riesgos,
-- impacto y desenlace. Los de riesgo alto esperan aquí ('pending_confirmation') la confirmación del usuario.
create table if not exists public.pathcom_change_decisions (
  id              text primary key,
  user_id         text not null,
  user_name       text,
  project_id      text,
  source          text not null default 'chat' check (source in ('chat', 'proposal', 'intelligence_ui')),
  tool_name       text,
  operation       text,
  args            jsonb,
  change_kind     text not null,
  change_label    text,
  target_label    text,
  description     text,
  risk_level      text not null check (risk_level in ('bajo', 'medio', 'alto', 'critico')),
  risk_score      integer not null default 0,
  reversible      boolean,
  risks           jsonb not null default '[]'::jsonb,
  impact          jsonb not null default '{}'::jsonb,
  status          text not null check (status in ('assessed', 'pending_confirmation', 'executed', 'confirmed_executed', 'cancelled', 'failed')),
  result_summary  text,
  created_at      timestamptz not null default now(),
  decided_at      timestamptz,
  updated_at      timestamptz not null default now()
);

create index if not exists idx_pathcom_decisions_project on public.pathcom_change_decisions(project_id, created_at desc);
create index if not exists idx_pathcom_decisions_user_status on public.pathcom_change_decisions(user_id, status, created_at desc);

drop trigger if exists trg_pathcom_decisions_touch on public.pathcom_change_decisions;
create or replace function public.touch_pathcom_change_decisions()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger trg_pathcom_decisions_touch before update on public.pathcom_change_decisions
  for each row execute function public.touch_pathcom_change_decisions();

alter table public.pathcom_change_decisions enable row level security;

-- Igual que historial y memoria: el servidor guarda user_id = portal_users.id.
drop policy if exists "pathcom_decisions_owner_rw" on public.pathcom_change_decisions;
create policy "pathcom_decisions_owner_rw"
  on public.pathcom_change_decisions for all
  to authenticated
  using (user_id in (auth.uid()::text, public.current_portal_user_id()))
  with check (user_id in (auth.uid()::text, public.current_portal_user_id()));

grant select, insert, update on public.pathcom_change_decisions to authenticated;
