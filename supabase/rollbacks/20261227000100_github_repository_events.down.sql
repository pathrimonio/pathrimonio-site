-- Revierte 20261227000100_github_repository_events.sql. Borra los hechos registrados: se pueden recuperar de
-- GitHub con la carga histórica (docs/Conexion_GitHub.md), pero hay que volver a registrar los repositorios.
drop function if exists public.record_repository_event(jsonb);
drop table if exists public.repository_events;
drop table if exists public.project_repositories;
drop function if exists public.repository_json_texts(jsonb);
drop function if exists public.repository_array_union(text[], text[]);
