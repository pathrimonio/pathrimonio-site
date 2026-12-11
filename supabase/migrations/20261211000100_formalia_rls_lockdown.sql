-- Cierra el acceso con la clave pública a las tablas de FormalIA. Completa a 20261208000100, que solo
-- cubría tres tablas; si esa ya corrió, esta reemplaza sus políticas, y si no, basta con aplicar esta.
--
-- Quién queda con acceso:
-- - La API (api/v1/formalia/*, api/v1/workspaces.js, Pathcom) y el MCP local usan la service role,
--   que no pasa por RLS: los visitantes sin sesión siguen creando lienzos y chateando con FormalIA por ahí.
-- - Una persona con sesión lee y escribe solo sus propias filas (dueño por auth.uid() o por correo).
-- - El equipo del portal (is_portal_staff) lee todo, para el panel y el conector remoto /api/mcp,
--   que consulta con el token de quien llama.
-- - anon ya no lee ni escribe nada directo en estas tablas.
--
-- REQUISITO antes de aplicar: SUPABASE_SERVICE_ROLE_KEY configurada en Vercel. Sin ella la API cae a la
-- clave anónima (api/_lib/store.js, getSupabaseServerClient) y dejaría de guardar lienzos.
--
-- canvases, workspaces, web_blueprints y ai_usage_ledger se crearon fuera de estas migraciones:
-- por eso sus bloques revisan que la tabla exista.

-- ── formalia_sessions ─────────────────────────────────────────────
alter table public.formalia_sessions enable row level security;

drop policy if exists "formalia_sessions_public_rw" on public.formalia_sessions;
drop policy if exists "formalia_sessions_owner_select" on public.formalia_sessions;
drop policy if exists "formalia_sessions_owner_rw" on public.formalia_sessions;
drop policy if exists "formalia_sessions_staff_read" on public.formalia_sessions;

-- El correo vacío del JWT nunca debe coincidir con filas sin correo.
create policy "formalia_sessions_owner_rw"
  on public.formalia_sessions
  for all
  to authenticated
  using (
    user_id = auth.uid()
    or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(user_email) = lower(auth.jwt() ->> 'email'))
  )
  with check (
    user_id = auth.uid()
    or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(user_email) = lower(auth.jwt() ->> 'email'))
  );

create policy "formalia_sessions_staff_read"
  on public.formalia_sessions
  for select
  to authenticated
  using (public.is_portal_staff());

-- ── formalia_artifact_versions ────────────────────────────────────
alter table public.formalia_artifact_versions enable row level security;

drop policy if exists "formalia_artifacts_public_rw" on public.formalia_artifact_versions;
drop policy if exists "formalia_artifacts_owner_select" on public.formalia_artifact_versions;
drop policy if exists "formalia_artifacts_owner_rw" on public.formalia_artifact_versions;
drop policy if exists "formalia_artifacts_staff_read" on public.formalia_artifact_versions;

create policy "formalia_artifacts_owner_rw"
  on public.formalia_artifact_versions
  for all
  to authenticated
  using (
    exists (
      select 1 from public.formalia_sessions s
      where s.session_id = formalia_artifact_versions.session_id
        and (
          s.user_id = auth.uid()
          or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(s.user_email) = lower(auth.jwt() ->> 'email'))
        )
    )
  )
  with check (
    exists (
      select 1 from public.formalia_sessions s
      where s.session_id = formalia_artifact_versions.session_id
        and (
          s.user_id = auth.uid()
          or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(s.user_email) = lower(auth.jwt() ->> 'email'))
        )
    )
  );

create policy "formalia_artifacts_staff_read"
  on public.formalia_artifact_versions
  for select
  to authenticated
  using (public.is_portal_staff());

-- ── formalia_workspaces ───────────────────────────────────────────
alter table public.formalia_workspaces enable row level security;

drop policy if exists "auth_rw_formalia_workspaces" on public.formalia_workspaces;
drop policy if exists "formalia_workspaces_owner_rw" on public.formalia_workspaces;
drop policy if exists "formalia_workspaces_staff_read" on public.formalia_workspaces;

create policy "formalia_workspaces_owner_rw"
  on public.formalia_workspaces
  for all
  to authenticated
  using (
    user_id = auth.uid()::text
    or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(user_email) = lower(auth.jwt() ->> 'email'))
  )
  with check (
    user_id = auth.uid()::text
    or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(user_email) = lower(auth.jwt() ->> 'email'))
  );

create policy "formalia_workspaces_staff_read"
  on public.formalia_workspaces
  for select
  to authenticated
  using (public.is_portal_staff());

-- ── formalia_daily_usage ──────────────────────────────────────────
-- El contador diario del navegador (src/services/platformService.js) guarda el correo en user_email.
-- El límite que de verdad frena el uso de IA lo aplica la API con ai_usage_ledger.
alter table public.formalia_daily_usage enable row level security;

drop policy if exists "formalia_daily_usage_rw" on public.formalia_daily_usage;
drop policy if exists "formalia_daily_usage_owner_rw" on public.formalia_daily_usage;
drop policy if exists "formalia_daily_usage_staff_read" on public.formalia_daily_usage;

create policy "formalia_daily_usage_owner_rw"
  on public.formalia_daily_usage
  for all
  to authenticated
  using (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(user_email) = lower(auth.jwt() ->> 'email'))
  with check (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(user_email) = lower(auth.jwt() ->> 'email'));

create policy "formalia_daily_usage_staff_read"
  on public.formalia_daily_usage
  for select
  to authenticated
  using (public.is_portal_staff());

-- ── Tablas de FormalIA v2 creadas fuera de las migraciones ────────
do $$
begin
  if to_regclass('public.workspaces') is not null then
    execute 'alter table public.workspaces enable row level security';
    execute 'drop policy if exists "workspaces_public_rw" on public.workspaces';
    execute 'drop policy if exists "workspaces_owner_read" on public.workspaces';
    execute 'drop policy if exists "workspaces_staff_read" on public.workspaces';
    execute $p$
      create policy "workspaces_owner_read" on public.workspaces
        for select to authenticated
        using (
          owner_user_id = auth.uid()::text
          or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(owner_email) = lower(auth.jwt() ->> 'email'))
        )
    $p$;
    execute 'create policy "workspaces_staff_read" on public.workspaces for select to authenticated using (public.is_portal_staff())';
  end if;

  if to_regclass('public.canvases') is not null then
    execute 'alter table public.canvases enable row level security';
    execute 'drop policy if exists "canvases_public_rw" on public.canvases';
    execute 'drop policy if exists "canvases_owner_read" on public.canvases';
    execute 'drop policy if exists "canvases_staff_read" on public.canvases';
    if to_regclass('public.workspaces') is not null then
      execute $p$
        create policy "canvases_owner_read" on public.canvases
          for select to authenticated
          using (
            exists (
              select 1 from public.workspaces w
              where w.id = canvases.workspace_id
                and (
                  w.owner_user_id = auth.uid()::text
                  or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(w.owner_email) = lower(auth.jwt() ->> 'email'))
                )
            )
          )
      $p$;
    end if;
    execute 'create policy "canvases_staff_read" on public.canvases for select to authenticated using (public.is_portal_staff())';
  end if;

  if to_regclass('public.web_blueprints') is not null then
    execute 'alter table public.web_blueprints enable row level security';
    execute 'drop policy if exists "web_blueprints_rw" on public.web_blueprints';
    execute 'drop policy if exists "web_blueprints_owner_read" on public.web_blueprints';
    execute 'drop policy if exists "web_blueprints_staff_read" on public.web_blueprints';
    if to_regclass('public.workspaces') is not null then
      execute $p$
        create policy "web_blueprints_owner_read" on public.web_blueprints
          for select to authenticated
          using (
            exists (
              select 1 from public.workspaces w
              where w.id = web_blueprints.workspace_id
                and (
                  w.owner_user_id = auth.uid()::text
                  or (coalesce(auth.jwt() ->> 'email', '') <> '' and lower(w.owner_email) = lower(auth.jwt() ->> 'email'))
                )
            )
          )
      $p$;
    end if;
    execute 'create policy "web_blueprints_staff_read" on public.web_blueprints for select to authenticated using (public.is_portal_staff())';
  end if;

  -- Registro de cuotas de IA: lo escribe solo la API; el detalle (correos, hash de IP) es para el equipo.
  if to_regclass('public.ai_usage_ledger') is not null then
    execute 'alter table public.ai_usage_ledger enable row level security';
    execute 'drop policy if exists "ai_usage_ledger_rw" on public.ai_usage_ledger';
    execute 'drop policy if exists "ai_usage_ledger_staff_read" on public.ai_usage_ledger';
    execute 'create policy "ai_usage_ledger_staff_read" on public.ai_usage_ledger for select to authenticated using (public.is_portal_staff())';
  end if;
end;
$$;
