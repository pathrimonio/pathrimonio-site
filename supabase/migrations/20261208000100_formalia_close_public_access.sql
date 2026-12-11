-- Cierra el acceso público a los lienzos de Formalia.
-- Antes: "formalia_sessions_public_rw" y "formalia_artifacts_public_rw" (anon y authenticated, using true)
-- dejaban leer, escribir y borrar cualquier lienzo con la clave pública del sitio.
-- Después: solo el dueño autenticado lee sus lienzos directo; las escrituras pasan por la API, que usa la
-- service role y valida al dueño (api/v1/formalia/archive.js).
-- REQUISITO antes de aplicar: SUPABASE_SERVICE_ROLE_KEY configurada en el servidor (Vercel y local). Sin ella
-- la API usa la clave anónima y dejaría de poder guardar o leer lienzos.

drop policy if exists "formalia_sessions_public_rw" on public.formalia_sessions;

drop policy if exists "formalia_sessions_owner_select" on public.formalia_sessions;
create policy "formalia_sessions_owner_select"
  on public.formalia_sessions
  for select
  to authenticated
  using (
    user_id = auth.uid()
    or lower(coalesce(user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists "formalia_artifacts_public_rw" on public.formalia_artifact_versions;
drop policy if exists "formalia_artifacts_owner_select" on public.formalia_artifact_versions;
create policy "formalia_artifacts_owner_select"
  on public.formalia_artifact_versions
  for select
  to authenticated
  using (
    exists (
      select 1 from public.formalia_sessions s
      where s.session_id = formalia_artifact_versions.session_id
        and (s.user_id = auth.uid() or lower(coalesce(s.user_email, '')) = lower(coalesce(auth.jwt() ->> 'email', '')))
    )
  );

-- Los espacios de trabajo no guardan datos de clientes, pero no hay motivo para que un visitante sin sesión los edite.
drop policy if exists "auth_rw_formalia_workspaces" on public.formalia_workspaces;
create policy "auth_rw_formalia_workspaces"
  on public.formalia_workspaces
  for all
  to authenticated
  using (true)
  with check (true);
