-- Revierte 20261227000200_work_event_links.sql. Borra los enlaces puestos a mano y su rastro.
drop trigger if exists trg_agent_tasks_protect_review on public.agent_tasks;
drop function if exists public.agent_tasks_protect_review();
drop table if exists public.work_event_links;
drop function if exists public.work_event_links_guard();
drop function if exists public.is_person_session();
