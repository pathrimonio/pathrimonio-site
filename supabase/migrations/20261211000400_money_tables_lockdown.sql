-- Cierra tres tablas que hoy acepta escrituras de cualquiera:
--   platform_settings: cualquier persona con sesión podía cambiar tarifas,
--     impacto comunitario, talleres y banderas de funciones.
--   referral_records y credit_redemptions: cualquiera, incluso sin sesión,
--     podía leer, crear, cambiar o borrar referidos y canjes (con correos).
--
-- Después de esta migración:
--   platform_settings: todos siguen leyendo; solo un administrador escribe.
--   referral_records: cada socio ve y registra sus propios referidos, siempre
--     como pendientes de pago y por el monto estándar; aprobar, cambiar o borrar
--     queda para el administrador, que además ve todos.
--   credit_redemptions: cada socio ve y registra sus propios canjes; cambiar o
--     borrar queda para el administrador, que además ve todos.
-- El servidor usa la llave de servicio y no pasa por estas reglas.
-- Usa public.is_portal_admin() (migración 20261209000100_portal_users_lockdown).

-- 1. Configuración global -----------------------------------------------------

drop policy if exists platform_settings_write on public.platform_settings;
drop policy if exists platform_settings_admin_write on public.platform_settings;
create policy platform_settings_admin_write on public.platform_settings
  for all to authenticated
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- 2. Referidos -----------------------------------------------------------------

drop policy if exists auth_rw_referral_records on public.referral_records;
drop policy if exists referral_records_owner_read on public.referral_records;
drop policy if exists referral_records_owner_insert on public.referral_records;
drop policy if exists referral_records_admin_write on public.referral_records;

create policy referral_records_owner_read on public.referral_records
  for select to authenticated
  using (
    public.is_portal_admin()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(referrer_email) = lower(auth.jwt() ->> 'email')
    )
  );

create policy referral_records_owner_insert on public.referral_records
  for insert to authenticated
  with check (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(referrer_email) = lower(auth.jwt() ->> 'email')
    and status = 'pendiente_pago'
    and approved_by is null
    and approved_at is null
    and payment_amount_usd <= 30
    and credits_awarded_usd <= 30
    and role_months_awarded <= 1
  );

create policy referral_records_admin_write on public.referral_records
  for all to authenticated
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

-- 3. Canjes de créditos --------------------------------------------------------

drop policy if exists auth_rw_credit_redemptions on public.credit_redemptions;
drop policy if exists credit_redemptions_owner_read on public.credit_redemptions;
drop policy if exists credit_redemptions_owner_insert on public.credit_redemptions;
drop policy if exists credit_redemptions_admin_write on public.credit_redemptions;

create policy credit_redemptions_owner_read on public.credit_redemptions
  for select to authenticated
  using (
    public.is_portal_admin()
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(partner_email) = lower(auth.jwt() ->> 'email')
    )
  );

create policy credit_redemptions_owner_insert on public.credit_redemptions
  for insert to authenticated
  with check (
    coalesce(auth.jwt() ->> 'email', '') <> ''
    and lower(partner_email) = lower(auth.jwt() ->> 'email')
    and credits_used_usd > 0
    and role_months_extended > 0
  );

create policy credit_redemptions_admin_write on public.credit_redemptions
  for all to authenticated
  using (public.is_portal_admin())
  with check (public.is_portal_admin());
