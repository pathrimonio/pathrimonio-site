-- ============================================================
-- PATHrimonio — Realtime completo para cambios MCP de Agentes IA
-- Incluye actors, stories, story_criteria, data_models,
-- data_model_attributes y system_audit_logs
-- ============================================================

alter table public.actors                 replica identity full;
alter table public.stories                replica identity full;
alter table public.story_criteria         replica identity full;
alter table public.data_models            replica identity full;
alter table public.data_model_attributes  replica identity full;
alter table public.system_audit_logs      replica identity full;

do $$
declare
  t text;
begin
  foreach t in array array[
    'actors',
    'stories',
    'story_criteria',
    'data_models',
    'data_model_attributes',
    'system_audit_logs'
  ]
  loop
    begin
      execute format('alter publication supabase_realtime add table public.%I', t);
    exception when duplicate_object then
      null;
    end;
  end loop;
end;
$$;
