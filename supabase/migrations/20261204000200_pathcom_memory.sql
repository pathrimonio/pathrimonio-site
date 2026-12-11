-- ============================================================
-- Pathcom — historial resistente y memoria persistente (modelo Engram)
-- ============================================================

-- Repite 20261203000100 para que esta migración baste aunque aquella no se haya aplicado.
alter table public.pathcom_chat_messages
  add column if not exists project_id text;

create index if not exists idx_pathcom_chat_user_project
  on public.pathcom_chat_messages(user_id, project_id, created_at desc);

-- El servidor guarda user_id = portal_users.id (no auth.uid()); sin service role la política
-- anterior rechazaba cada insert del chat.
drop policy if exists "pathcom_chat_owner_rw" on public.pathcom_chat_messages;
create policy "pathcom_chat_owner_rw"
  on public.pathcom_chat_messages for all
  to authenticated
  using (user_id in (auth.uid()::text, public.current_portal_user_id()))
  with check (user_id in (auth.uid()::text, public.current_portal_user_id()));

-- Memoria de Pathcom: observaciones con type/title/content/topic_key/scope como Engram.
-- scope 'project' = ligada a project_id; 'personal' = preferencias del usuario en todos sus proyectos.
create table if not exists public.pathcom_memories (
  id              text primary key,
  user_id         text not null,
  project_id      text,
  scope           text not null default 'project' check (scope in ('project', 'personal')),
  type            text not null default 'fact'
                  check (type in ('decision', 'preference', 'fact', 'requirement', 'risk', 'todo', 'summary')),
  title           text not null,
  content         text not null,
  topic_key       text,
  pinned          boolean not null default false,
  revision_count  integer not null default 1,
  source          text not null default 'pathcom',
  search          tsvector generated always as (
                    to_tsvector('spanish', coalesce(title, '') || ' ' || coalesce(content, '') || ' ' || coalesce(topic_key, ''))
                  ) stored,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz
);

-- Igual que Engram: guardar con el mismo topic_key actualiza la memoria en vez de duplicarla.
create unique index if not exists uq_pathcom_memories_topic
  on public.pathcom_memories(user_id, coalesce(project_id, ''), topic_key)
  where topic_key is not null and deleted_at is null;

create index if not exists idx_pathcom_memories_scope
  on public.pathcom_memories(user_id, project_id, updated_at desc)
  where deleted_at is null;

create index if not exists idx_pathcom_memories_search
  on public.pathcom_memories using gin(search);

drop trigger if exists trg_pathcom_memories_touch on public.pathcom_memories;
create or replace function public.touch_pathcom_memories()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger trg_pathcom_memories_touch before update on public.pathcom_memories
  for each row execute function public.touch_pathcom_memories();

alter table public.pathcom_memories enable row level security;

drop policy if exists "pathcom_memories_owner_rw" on public.pathcom_memories;
create policy "pathcom_memories_owner_rw"
  on public.pathcom_memories for all
  to authenticated
  using (user_id in (auth.uid()::text, public.current_portal_user_id()))
  with check (user_id in (auth.uid()::text, public.current_portal_user_id()));

grant select, insert, update, delete on public.pathcom_memories to authenticated;
