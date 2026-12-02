-- ============================================================
-- PATHRIMONIO — Buzón de Reportes y Sugerencias por Proyecto
-- Tabla: project_inbox_items (Portal + API + Formulario Público)
-- ============================================================

create table if not exists public.project_inbox_items (
  id                text primary key,
  project_id        text not null,
  type              text not null check (type in ('report', 'suggestion')),
  title             text not null,
  description       text not null,
  severity          text not null default 'medium'
                    check (severity in ('low', 'medium', 'high', 'critical')),
  status            text not null default 'open'
                    check (status in ('open', 'in_review', 'planned', 'resolved', 'dismissed')),
  module            text not null default '',
  environment       text not null default 'web',
  app_version       text not null default '',
  source            text not null default 'portal'
                    check (source in ('portal', 'public_form', 'api')),
  reporter_user_id  text,
  reporter_name     text not null,
  reporter_email    text,
  reporter_role     text,
  staff_response    text,
  reviewed_by       text,
  reviewed_at       timestamptz,
  upvotes           integer not null default 0 check (upvotes >= 0),
  metadata_json     jsonb not null default '{}'::jsonb,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index if not exists idx_project_inbox_project_created
  on public.project_inbox_items(project_id, created_at desc);

create index if not exists idx_project_inbox_project_status_type
  on public.project_inbox_items(project_id, status, type);

alter table public.project_inbox_items enable row level security;

drop policy if exists "project_inbox_select_all" on public.project_inbox_items;
create policy "project_inbox_select_all"
  on public.project_inbox_items
  for select
  using (true);

drop policy if exists "project_inbox_insert_all" on public.project_inbox_items;
create policy "project_inbox_insert_all"
  on public.project_inbox_items
  for insert
  with check (true);

drop policy if exists "project_inbox_update_all" on public.project_inbox_items;
create policy "project_inbox_update_all"
  on public.project_inbox_items
  for update
  using (true)
  with check (true);

drop policy if exists "project_inbox_delete_all" on public.project_inbox_items;
create policy "project_inbox_delete_all"
  on public.project_inbox_items
  for delete
  using (true);

alter table public.project_inbox_items replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.project_inbox_items;
exception when duplicate_object then
  null;
end;
$$;
