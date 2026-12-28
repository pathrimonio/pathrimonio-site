-- Revierte supabase/migrations/20261227000500_agent_justifications.sql. No se pierden datos: get_development_status
-- pasa a avisar de que no tuvo en cuenta las justificaciones.
drop function if exists public.status_justifications(text);
