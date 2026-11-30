-- ============================================================
-- PATHrimonio — Bucket público en Supabase Storage para capturas
-- UI/UX de interfaces (MCP Playwright / Upload + Realtime)
-- ============================================================

-- 1. Crear bucket público 'interface-captures' (máx 10 MB por imagen)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'interface-captures',
  'interface-captures',
  true,
  10485760,
  array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 2. Políticas RLS idempotentes en storage.objects para 'interface-captures'
drop policy if exists "Public read interface-captures" on storage.objects;
create policy "Public read interface-captures"
  on storage.objects for select
  to public
  using (bucket_id = 'interface-captures');

drop policy if exists "Authenticated upload interface-captures" on storage.objects;
create policy "Authenticated upload interface-captures"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'interface-captures');

drop policy if exists "Authenticated update interface-captures" on storage.objects;
create policy "Authenticated update interface-captures"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'interface-captures')
  with check (bucket_id = 'interface-captures');

drop policy if exists "Authenticated delete interface-captures" on storage.objects;
create policy "Authenticated delete interface-captures"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'interface-captures');

-- 3. Garantizar publicación Realtime activa en interfaces y relaciones
alter table public.interfaces replica identity full;
alter table public.interface_roles replica identity full;
alter table public.interface_data_usage replica identity full;

do $$
begin
  alter publication supabase_realtime add table public.interfaces;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.interface_roles;
exception when duplicate_object then null;
end;
$$;

do $$
begin
  alter publication supabase_realtime add table public.interface_data_usage;
exception when duplicate_object then null;
end;
$$;
