-- ============================================================
-- Actores & Roles — distinguir actores del negocio de roles de usuario del software
-- ============================================================

-- business      = persona, área o entidad que participa en el proceso (puede no usar el sistema).
-- software_role = perfil de acceso del software del proyecto (permisos, módulos, pantallas).
-- Los registros previos quedan como 'business': así se interpretaban en el portal.
alter table public.actors
  add column if not exists kind text not null default 'business';

alter table public.actors drop constraint if exists actors_kind_check;
alter table public.actors
  add constraint actors_kind_check check (kind in ('business', 'software_role'));

-- Mapeo actor del negocio → roles del software que usa; el lado del rol se deriva de aquí.
alter table public.actors
  add column if not exists uses_system boolean not null default true,
  add column if not exists software_role_ids text[] not null default '{}'::text[],
  add column if not exists role_key text;

create index if not exists idx_actors_project_kind on public.actors(project_id, kind);
