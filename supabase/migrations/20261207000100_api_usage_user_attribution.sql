-- Atribuye cada llamada a la IA al usuario y al turno de chat que la originó, para medir el consumo
-- por usuario frente al tope de su rol. Columnas opcionales: los registros previos quedan sin usuario.
alter table public.api_usage_logs
  add column if not exists user_id   text,
  add column if not exists user_email text,
  add column if not exists user_role text,
  add column if not exists ip_hash   text,
  add column if not exists turn_id   text;

create index if not exists idx_api_usage_logs_date_user
  on public.api_usage_logs(usage_date desc, user_id);
