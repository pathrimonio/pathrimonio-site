-- Revierte 20261227000300_status_decisions.sql. Borra el historial de decisiones; los estados que cambiaron se quedan.
drop function if exists public.resolve_status_difference(text, text, text, text, text, text, text, text, bigint[], text);
drop table if exists public.status_decisions;
drop function if exists public.status_decisions_guard();
drop function if exists public.status_decisions_block_truncate();
