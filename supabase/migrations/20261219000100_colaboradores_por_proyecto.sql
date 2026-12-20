-- Colaboradores por proyecto (revisión del 19-12-2026).
--
-- 1. Cierra la lectura pública: la especificación de cada proyecto (historias, interfaces, datos, procesos,
--    reglas, archivos, arquitectura, miembros) solo la leen el equipo y quienes pertenecen al proyecto.
--    El servidor (Pathcom, FormalIA) y el MCP local leen con service_role y no cambian.
-- 2. Rol de proyecto "developer": edita la especificación, ve las vistas técnicas y toma las tareas para
--    agentes de ese proyecto, sin ser del equipo (que escribe en todos los proyectos).
-- 3. Solo el dueño del proyecto (o el equipo) administra a sus miembros; antes también podía un editor,
--    que así podía hacerse dueño o quitar al dueño.
-- 4. Invitar por correo: si la persona ya tiene cuenta entra al proyecto; si no, la invitación espera y
--    se convierte en membresía cuando crea su cuenta.

-- ── 1. Rol developer ──────────────────────────────────────────────
alter table public.project_members drop constraint if exists project_members_role_check;
alter table public.project_members
  add constraint project_members_role_check
  check (role in ('owner', 'editor', 'developer', 'viewer'));

-- ── 2. Funciones de acceso ────────────────────────────────────────
create or replace function public.project_member_role(target_project_id text)
returns text
language sql
stable security definer
set search_path to 'public'
as $$
  select pm.role
  from public.project_members pm
  where pm.project_id = target_project_id
    and (
      pm.user_id = public.current_portal_user_id()
      or (auth.uid() is not null and pm.user_id = auth.uid()::text)
    )
  limit 1;
$$;

create or replace function public.is_project_owner(target_project_id text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select coalesce(target_project_id, '') <> ''
    and coalesce(auth.jwt() ->> 'email', '') <> ''
    and (
      exists (
        select 1 from public.projects p
        where p.id = target_project_id
          and (
            lower(coalesce(p.owner_email, '')) = lower(auth.jwt() ->> 'email')
            or (auth.uid() is not null and p.owner_user_id = auth.uid()::text)
          )
      )
      or coalesce(public.project_member_role(target_project_id), '') = 'owner'
    );
$$;

create or replace function public.can_edit_project(target_project_id text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select public.is_project_owner(target_project_id)
    or coalesce(public.project_member_role(target_project_id), '') in ('editor', 'developer');
$$;

create or replace function public.can_develop_project(target_project_id text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select public.is_portal_staff()
    or coalesce(public.project_member_role(target_project_id), '') = 'developer';
$$;

create or replace function public.can_manage_project_members(target_project_id text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select coalesce(public.is_portal_staff() or public.is_project_owner(target_project_id), false);
$$;

create or replace function public.can_view_project(target_project_id text)
returns boolean
language sql
stable security definer
set search_path to 'public'
as $$
  select public.is_portal_staff() or public.can_read_project(target_project_id);
$$;

-- ── 3. Lectura solo para el equipo y los miembros ─────────────────
do $$
declare
  t text;
begin
  foreach t in array array[
    'actors', 'business_flows', 'business_rules', 'data_models', 'files', 'file_records', 'interfaces',
    'project_architecture_artifacts', 'project_members', 'project_tree_nodes', 'stories'
  ] loop
    execute format('drop policy if exists read_all on public.%I', t);
    execute format('drop policy if exists %I on public.%I', t || '_member_read', t);
    execute format(
      'create policy %I on public.%I for select to authenticated using (public.can_view_project(project_id))',
      t || '_member_read', t
    );
  end loop;
end $$;

drop policy if exists read_all on public.projects;
drop policy if exists projects_member_read on public.projects;
create policy projects_member_read
  on public.projects for select to authenticated
  using (public.can_view_project(id));

drop policy if exists read_all on public.story_criteria;
drop policy if exists story_criteria_member_read on public.story_criteria;
create policy story_criteria_member_read
  on public.story_criteria for select to authenticated
  using (exists (select 1 from public.stories s where s.id = story_criteria.story_id and public.can_view_project(s.project_id)));

drop policy if exists read_all on public.data_model_attributes;
drop policy if exists data_model_attributes_member_read on public.data_model_attributes;
create policy data_model_attributes_member_read
  on public.data_model_attributes for select to authenticated
  using (exists (select 1 from public.data_models d where d.id = data_model_attributes.data_model_id and public.can_view_project(d.project_id)));

drop policy if exists read_all on public.interface_roles;
drop policy if exists interface_roles_member_read on public.interface_roles;
create policy interface_roles_member_read
  on public.interface_roles for select to authenticated
  using (exists (select 1 from public.interfaces i where i.id = interface_roles.interface_id and public.can_view_project(i.project_id)));

drop policy if exists read_all on public.interface_data_usage;
drop policy if exists interface_data_usage_member_read on public.interface_data_usage;
create policy interface_data_usage_member_read
  on public.interface_data_usage for select to authenticated
  using (exists (select 1 from public.interfaces i where i.id = interface_data_usage.interface_id and public.can_view_project(i.project_id)));

-- El buzón público deja reportar sobre un proyecto sin cuenta: solo necesita su nombre y descripción.
create or replace function public.public_project_directory()
returns table (id text, name text, short_name text, subtitle text, description text, status text, version text)
language sql
stable security definer
set search_path to 'public'
as $$
  select p.id, p.name, p.short_name, p.subtitle, p.description, p.status, p.version
  from public.projects p
  order by p.name;
$$;
grant execute on function public.public_project_directory() to anon, authenticated;

-- ── 4. Tareas para agentes: equipo y desarrolladores del proyecto ──
drop policy if exists agent_tasks_staff_read on public.agent_tasks;
drop policy if exists agent_tasks_staff_insert on public.agent_tasks;
drop policy if exists agent_tasks_staff_update on public.agent_tasks;
drop policy if exists agent_tasks_developer_read on public.agent_tasks;
drop policy if exists agent_tasks_developer_insert on public.agent_tasks;
drop policy if exists agent_tasks_developer_update on public.agent_tasks;

create policy agent_tasks_developer_read
  on public.agent_tasks for select to authenticated
  using (public.can_develop_project(project_id));

create policy agent_tasks_developer_insert
  on public.agent_tasks for insert to authenticated
  with check (public.can_develop_project(project_id) and status = 'queued');

create policy agent_tasks_developer_update
  on public.agent_tasks for update to authenticated
  using (public.can_develop_project(project_id))
  with check (public.can_develop_project(project_id));

-- ── 5. Personas del proyecto e invitaciones ───────────────────────
-- portal_users solo deja ver la fila propia fuera del equipo; esto da a cada miembro los nombres de los demás.
create or replace function public.project_people(target_project_id text)
returns table (membership_id text, user_id text, name text, email text, role text, created_at timestamptz)
language sql
stable security definer
set search_path to 'public'
as $$
  select pm.id::text, pm.user_id, coalesce(pu.name, pu.email, pm.user_id), pu.email, pm.role, pm.created_at
  from public.project_members pm
  left join public.portal_users pu on pu.id = pm.user_id
  where pm.project_id = target_project_id
    and public.can_view_project(target_project_id)
  order by pm.created_at;
$$;
grant execute on function public.project_people(text) to authenticated;

create table if not exists public.project_invitations (
  id uuid primary key default gen_random_uuid(),
  project_id text not null references public.projects(id) on delete cascade,
  email text not null,
  role text not null check (role in ('owner', 'editor', 'developer', 'viewer')),
  invited_by text,
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  unique (project_id, email)
);
create index if not exists idx_project_invitations_email on public.project_invitations(lower(email)) where accepted_at is null;

alter table public.project_invitations enable row level security;

drop policy if exists project_invitations_manager_read on public.project_invitations;
create policy project_invitations_manager_read
  on public.project_invitations for select to authenticated
  using (public.can_manage_project_members(project_id));

drop policy if exists project_invitations_manager_delete on public.project_invitations;
create policy project_invitations_manager_delete
  on public.project_invitations for delete to authenticated
  using (public.can_manage_project_members(project_id));

-- Las altas pasan por invite_project_member, que valida el correo y el rol.
create or replace function public.invite_project_member(target_project_id text, invite_email text, invite_role text default 'editor')
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  v_email text := lower(trim(coalesce(invite_email, '')));
  v_user_id text;
  v_member public.project_members;
begin
  -- Un NULL no puede pasar como permiso: solo un true explícito deja invitar.
  if public.can_manage_project_members(target_project_id) is not true then
    raise exception 'Solo el dueño del proyecto o el equipo pueden invitar personas.' using errcode = '42501';
  end if;
  if invite_role not in ('owner', 'editor', 'developer', 'viewer') then
    raise exception 'Rol de proyecto no válido: %', invite_role using errcode = '22023';
  end if;
  if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'El correo % no es válido.', invite_email using errcode = '22023';
  end if;

  select pu.id into v_user_id from public.portal_users pu where lower(pu.email) = v_email limit 1;

  if v_user_id is not null then
    insert into public.project_members (project_id, user_id, role, invited_by)
    values (target_project_id, v_user_id, invite_role, public.current_portal_user_id())
    on conflict (project_id, user_id) do update set role = excluded.role
    returning * into v_member;
    return jsonb_build_object('status', 'added', 'membership_id', v_member.id::text, 'user_id', v_user_id, 'role', invite_role);
  end if;

  insert into public.project_invitations (project_id, email, role, invited_by)
  values (target_project_id, v_email, invite_role, public.current_portal_user_id())
  on conflict (project_id, email) do update set role = excluded.role, accepted_at = null, created_at = now();
  return jsonb_build_object('status', 'invited', 'email', v_email, 'role', invite_role);
end;
$$;
revoke all on function public.invite_project_member(text, text, text) from public, anon;
grant execute on function public.invite_project_member(text, text, text) to authenticated;

create or replace function public.accept_pending_project_invitations()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  insert into public.project_members (project_id, user_id, role, invited_by)
  select i.project_id, new.id, i.role, i.invited_by
  from public.project_invitations i
  where lower(i.email) = lower(new.email) and i.accepted_at is null
  on conflict (project_id, user_id) do nothing;

  update public.project_invitations
  set accepted_at = now()
  where lower(email) = lower(new.email) and accepted_at is null;
  return new;
end;
$$;

drop trigger if exists portal_users_accept_invitations on public.portal_users;
create trigger portal_users_accept_invitations
  after insert on public.portal_users
  for each row execute function public.accept_pending_project_invitations();
