-- ============================================================================
-- Libro de Reclamaciones: respuesta del equipo (TASK-MY1SWFOEDQ)
-- ============================================================================
-- Antes: public.complaints guardaba la hoja, pero no había dónde anotar la
-- respuesta ni regla de edición, y el portal no podía mostrarla.
--
-- Después de esta migración:
--   * Columnas nuevas: response_text, responded_at y responded_by_email.
--   * Estados: registrado (por defecto), en_revision y respondido. Una hoja
--     "respondido" exige el texto de la respuesta y su fecha.
--   * Solo un administrador (is_portal_admin) puede editar, y solo el estado y
--     la respuesta (permisos por columna). responded_by_email lo pone la base
--     de datos con el correo de la sesión: nadie lo elige.
--   * Lo que escribió el consumidor no se puede cambiar con ninguna llave: el
--     disparador complaints_guard_update rechaza el cambio.
--   * El formulario público solo puede crear hojas en "registrado" y sin
--     respuesta. La API en Vercel usa la llave de servicio y ya envía eso.
--   * Nadie puede borrar ni vaciar la tabla desde el cliente (TRUNCATE no pasa
--     por las reglas de fila, así que se quita el permiso).
--
-- Se puede ejecutar varias veces: cada paso comprueba o reemplaza lo anterior.
--
-- Cómo se revierte (en el editor SQL de Supabase, como dueño de la base):
--   drop trigger if exists complaints_guard_update on public.complaints;
--   drop function if exists public.complaints_guard_update();
--   drop policy if exists "complaints_admin_update" on public.complaints;
--   drop policy if exists "complaints_public_insert" on public.complaints;
--   create policy "complaints_public_insert" on public.complaints
--     for insert to anon, authenticated with check (privacy_policy_accepted = true);
--   alter table public.complaints drop constraint if exists complaints_response_check;
--   alter table public.complaints drop constraint if exists complaints_status_check;
--   grant update, delete on public.complaints to anon, authenticated;
--   -- TRUNCATE no se devuelve: vaciaba la tabla saltándose las reglas.
--   -- Borra las respuestas guardadas; solo si se quiere volver del todo atrás:
--   alter table public.complaints
--     drop column if exists responded_by_email,
--     drop column if exists responded_at,
--     drop column if exists response_text;
-- La regla de lectura (complaints_admin_select) no cambia aquí.
-- ============================================================================

alter table public.complaints add column if not exists response_text text;
alter table public.complaints add column if not exists responded_at timestamptz;
alter table public.complaints add column if not exists responded_by_email text;

update public.complaints
   set status = 'registrado'
 where status is null or status not in ('registrado', 'en_revision', 'respondido');

alter table public.complaints drop constraint if exists complaints_status_check;
alter table public.complaints
  add constraint complaints_status_check
  check (status in ('registrado', 'en_revision', 'respondido'));

alter table public.complaints drop constraint if exists complaints_response_check;
alter table public.complaints
  add constraint complaints_response_check
  check (
    (response_text is null or char_length(response_text) <= 4000)
    and (
      status <> 'respondido'
      or (char_length(btrim(coalesce(response_text, ''))) > 0 and responded_at is not null)
    )
  );

-- Negocio: la hoja es el registro legal de lo que dijo el consumidor. Solo
-- cambian el estado y la respuesta; si hiciera falta corregir una hoja, el
-- dueño de la base desactiva este disparador a mano y deja constancia.
create or replace function public.complaints_guard_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_editable constant text[] := array['status', 'response_text', 'responded_at', 'responded_by_email'];
  v_session_email text := lower(nullif(coalesce(auth.jwt() ->> 'email', ''), ''));
begin
  if (to_jsonb(new) - v_editable) is distinct from (to_jsonb(old) - v_editable) then
    raise exception 'La hoja de reclamación no se puede modificar: solo se registra su estado y la respuesta.'
      using errcode = '42501';
  end if;

  if auth.uid() is not null
     and (
       new.response_text is distinct from old.response_text
       or new.responded_at is distinct from old.responded_at
       or (new.status = 'respondido' and old.status is distinct from 'respondido')
     ) then
    new.responded_by_email := v_session_email;
  end if;

  if new.status = 'respondido' then
    if new.responded_at is null then
      new.responded_at := now();
    end if;
    -- Margen por relojes de equipo un poco adelantados.
    if new.responded_at > now() + interval '10 minutes' then
      raise exception 'La fecha de respuesta no puede estar en el futuro.' using errcode = '22007';
    end if;
    if new.responded_at < date_trunc('day', old.created_at at time zone 'America/Lima') at time zone 'America/Lima' then
      raise exception 'La fecha de respuesta no puede ser anterior a la hoja.' using errcode = '22007';
    end if;
  end if;

  return new;
end;
$$;

revoke all on function public.complaints_guard_update() from public;

drop trigger if exists complaints_guard_update on public.complaints;
create trigger complaints_guard_update
  before update on public.complaints
  for each row execute function public.complaints_guard_update();

revoke update, delete, truncate on public.complaints from anon, authenticated;
grant update (status, response_text, responded_at) on public.complaints to authenticated;

drop policy if exists "complaints_admin_update" on public.complaints;
create policy "complaints_admin_update" on public.complaints
  for update to authenticated
  using (public.is_portal_admin())
  with check (public.is_portal_admin());

drop policy if exists "complaints_public_insert" on public.complaints;
create policy "complaints_public_insert" on public.complaints
  for insert to anon, authenticated
  with check (
    privacy_policy_accepted = true
    and status = 'registrado'
    and response_text is null
    and responded_at is null
    and responded_by_email is null
  );
