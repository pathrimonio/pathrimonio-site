-- Historial de Pathcom por proyecto: cada conversación queda ligada al proyecto activo del portal.
-- project_id null = conversación general (alcance "Todos los proyectos"); incluye el historial previo.
alter table public.pathcom_chat_messages
  add column if not exists project_id text;

create index if not exists idx_pathcom_chat_user_project
  on public.pathcom_chat_messages(user_id, project_id, created_at desc);
