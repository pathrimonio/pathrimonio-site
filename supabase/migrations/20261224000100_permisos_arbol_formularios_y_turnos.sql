-- ============================================================================
-- Permisos del árbol de archivos, de los formularios y tope de turnos de Formalia
-- ============================================================================
-- Antes de esta migración:
--   replace_project_tree y upsert_project_tree_nodes corren con permisos del dueño
--     y no revisan quién llama: con la clave pública del sitio, sin sesión, se
--     puede borrar o reescribir el árbol de cualquier proyecto (y sus firmas).
--   quotes, complaints y pathcom_action_queue: cualquier cuenta registrada lee
--     los datos de contacto y documentos de identidad de todos.
--   quotes no tiene regla de edición: la revisión de cotizaciones del portal falla.
--   formalia_sessions rechaza más de 15 turnos: el tope pasó a ser diario y por
--     rol, así que las conversaciones largas dejan de guardarse.
--
-- Después de esta migración:
--   Árbol: ambas funciones respetan las reglas de project_tree_nodes (equipo y
--     miembros con edición) y no se pueden llamar sin sesión.
--   Cotizaciones: las lee y revisa el equipo; cada cliente lee las suyas.
--   Reclamos: solo el administrador los lee.
--   Cola de aprobaciones: la leen el equipo y quien pidió la acción.
-- La API en Vercel y el MCP local usan la llave de servicio y no pasan por
-- estas reglas.
-- ============================================================================

-- 1. Árbol de archivos ---------------------------------------------------------

alter function public.replace_project_tree(text, text, jsonb) security invoker;
alter function public.upsert_project_tree_nodes(text, text, jsonb) security invoker;

-- Supabase concede EXECUTE a anon de forma explícita: revocar solo a public no basta.
revoke all on function public.replace_project_tree(text, text, jsonb) from public, anon;
revoke all on function public.upsert_project_tree_nodes(text, text, jsonb) from public, anon;
grant execute on function public.replace_project_tree(text, text, jsonb) to authenticated, service_role;
grant execute on function public.upsert_project_tree_nodes(text, text, jsonb) to authenticated, service_role;

-- 2. Cotizaciones --------------------------------------------------------------

drop policy if exists "quotes_public_select" on public.quotes;
drop policy if exists quotes_owner_or_staff_read on public.quotes;
create policy quotes_owner_or_staff_read on public.quotes
  for select to authenticated
  using (
    public.is_portal_staff()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and (
        lower(user_email) = lower(auth.jwt() ->> 'email')
        or lower(lead_contact ->> 'email') = lower(auth.jwt() ->> 'email')
      )
    )
  );

drop policy if exists quotes_staff_update on public.quotes;
create policy quotes_staff_update on public.quotes
  for update to authenticated
  using (public.is_portal_staff())
  with check (public.is_portal_staff());

-- 3. Libro de Reclamaciones ----------------------------------------------------

drop policy if exists "complaints_admin_select" on public.complaints;
create policy "complaints_admin_select" on public.complaints
  for select to authenticated
  using (public.is_portal_admin());

-- 4. Cola de aprobaciones de Pathcom -------------------------------------------

drop policy if exists "pathcom_queue_auth_select" on public.pathcom_action_queue;
create policy "pathcom_queue_auth_select" on public.pathcom_action_queue
  for select to authenticated
  using (
    public.is_portal_staff()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(requested_by_email) = lower(auth.jwt() ->> 'email')
    )
  );

-- 5. Turnos de Formalia --------------------------------------------------------

alter table public.formalia_sessions
  drop constraint if exists formalia_sessions_turns_count_check;
alter table public.formalia_sessions
  add constraint formalia_sessions_turns_count_check check (turns_count >= 0);
