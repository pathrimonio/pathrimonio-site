-- ============================================================
-- PATHRIMONIO — Procesos de negocio, flujos de software y reglas de negocio por proyecto
-- business_flows: pasos estructurados (jsonb) de un proceso de negocio o del flujo de software que lo implementa.
-- business_rules: catálogo de reglas enlazado a historias, interfaces y tablas.
-- ============================================================

create table if not exists public.business_flows (
  id                  text primary key,
  project_id          text not null references public.projects(id) on delete cascade,
  code                text not null,
  kind                text not null default 'business' check (kind in ('business', 'software')),
  name                text not null,
  objective           text not null default '',
  module              text not null default 'General',
  trigger_event       text not null default '',
  expected_outcome    text not null default '',
  owner_actor_id      text,
  status              text not null default 'draft'
                      check (status in ('draft', 'validated', 'implemented', 'obsolete')),
  implements_flow_id  text references public.business_flows(id) on delete set null,
  linked_story_ids    text[] not null default '{}'::text[],
  steps               jsonb not null default '[]'::jsonb,
  author              text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create index if not exists idx_business_flows_project on public.business_flows(project_id, kind);

create table if not exists public.business_rules (
  id                     text primary key,
  project_id             text not null references public.projects(id) on delete cascade,
  code                   text not null,
  name                   text not null,
  statement              text not null default '',
  category               text not null default 'validation'
                         check (category in ('validation', 'calculation', 'permission', 'constraint', 'policy', 'automation')),
  status                 text not null default 'active' check (status in ('draft', 'active', 'deprecated')),
  source                 text not null default '',
  linked_story_ids       text[] not null default '{}'::text[],
  linked_interface_ids   text[] not null default '{}'::text[],
  linked_data_model_ids  text[] not null default '{}'::text[],
  author                 text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists idx_business_rules_project on public.business_rules(project_id);

drop trigger if exists trg_business_flows_touch on public.business_flows;
create trigger trg_business_flows_touch before update on public.business_flows
  for each row execute function public.touch_updated_at();

drop trigger if exists trg_business_rules_touch on public.business_rules;
create trigger trg_business_rules_touch before update on public.business_rules
  for each row execute function public.touch_updated_at();

alter table public.business_flows enable row level security;
alter table public.business_rules enable row level security;

-- Mismo criterio que actors/stories: lectura pública del portal y escritura para usuarios autenticados.
do $$
declare
  t text;
begin
  foreach t in array array['business_flows', 'business_rules']
  loop
    execute format('drop policy if exists "read_all" on public.%I', t);
    execute format('create policy "read_all" on public.%I for select to anon, authenticated using (true)', t);
    execute format('drop policy if exists "write_authenticated" on public.%I', t);
    execute format('create policy "write_authenticated" on public.%I for all to authenticated using (true) with check (true)', t);
    execute format('alter table public.%I replica identity full', t);
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end;
$$;

grant select on public.business_flows, public.business_rules to anon, authenticated;
grant insert, update, delete on public.business_flows, public.business_rules to authenticated;
