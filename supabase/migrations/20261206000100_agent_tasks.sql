-- ============================================================
-- PATHRIMONIO — Cola de tareas para agentes de desarrollo
-- El portal despacha tareas (prompt + contexto SDD + riesgo) y los agentes locales
-- (Claude Code vía MCP pathrimonio-files) las toman, ejecutan y cierran.
-- ============================================================

create table if not exists public.agent_tasks (
  id                   text primary key,
  project_id           text not null references public.projects(id) on delete cascade,
  title                text not null,
  instructions         text not null,
  acceptance_criteria  text[] not null default '{}'::text[],
  context_refs         jsonb not null default '{}'::jsonb,
  prompt               text not null,
  target_agent         text not null default 'claude-code',
  priority             text not null default 'normal'
                       check (priority in ('low', 'normal', 'high', 'urgent')),
  risk_level           text check (risk_level in ('bajo', 'medio', 'alto', 'critico')),
  risk_score           integer,
  risk_summary         text,
  risk_confirmed       boolean not null default false,
  status               text not null default 'queued'
                       check (status in ('queued', 'in_progress', 'done', 'failed', 'cancelled')),
  created_by_user_id   text,
  created_by_name      text,
  claimed_by           text,
  claimed_at           timestamptz,
  completed_at         timestamptz,
  result_summary       text,
  result_files         text[] not null default '{}'::text[],
  result_details       jsonb not null default '{}'::jsonb,
  audit_log_id         text,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);

create index if not exists idx_agent_tasks_project_status on public.agent_tasks(project_id, status, created_at desc);
create index if not exists idx_agent_tasks_queue on public.agent_tasks(status, priority, created_at) where status = 'queued';

drop trigger if exists trg_agent_tasks_touch on public.agent_tasks;
create trigger trg_agent_tasks_touch before update on public.agent_tasks
  for each row execute function public.touch_updated_at();

-- Mismos roles que isPathcomStaffRole/normalizeRoleCode en el frontend.
create or replace function public.is_portal_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.portal_users pu
    where lower(pu.email) = lower(auth.jwt() ->> 'email')
      and lower(coalesce(pu.role, '')) in (
        'admin', 'administrador', 'administrador sistémico',
        'collaborator', 'colaborador', 'desarrollador', 'fintech lead', 'auditora de impacto'
      )
  );
$$;

grant execute on function public.is_portal_staff() to authenticated;

alter table public.agent_tasks enable row level security;

-- Una tarea se convierte en instrucciones que un agente ejecuta en la máquina del equipo:
-- solo el staff la crea o cancela. Los agentes escriben con service_role desde el MCP.
drop policy if exists "agent_tasks_staff_read" on public.agent_tasks;
create policy "agent_tasks_staff_read" on public.agent_tasks
  for select to authenticated
  using (public.is_portal_staff());

drop policy if exists "agent_tasks_staff_insert" on public.agent_tasks;
create policy "agent_tasks_staff_insert" on public.agent_tasks
  for insert to authenticated
  with check (public.is_portal_staff() and status = 'queued');

drop policy if exists "agent_tasks_staff_update" on public.agent_tasks;
create policy "agent_tasks_staff_update" on public.agent_tasks
  for update to authenticated
  using (public.is_portal_staff())
  with check (public.is_portal_staff());

grant select, insert, update on public.agent_tasks to authenticated;

alter table public.agent_tasks replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.agent_tasks;
exception when duplicate_object then
  null;
end;
$$;
