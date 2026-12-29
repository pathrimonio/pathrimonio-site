-- Detalle técnico de cada llamada a la IA: motivo de fin, tokens de razonamiento y en caché, herramientas,
-- si la respuesta sirvió y versión de prompt y de código. Nunca guarda mensajes ni argumentos.
alter table public.api_usage_logs add column if not exists call_details jsonb;
