import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { loadRepositoryData } from '../lib/verification/loadFacts';

const client = () => (isSupabaseConfigured ? supabase : null);

export const getRepositoryData = (projectId) => loadRepositoryData(client(), { projectId });

function explain(error) {
  const message = error?.message || String(error);
  if (error?.code === '23505') return 'Ese cambio ya está enlazado a esta tarea.';
  if (/row-level security|permission denied/i.test(message)) return 'Solo una persona del equipo puede enlazar cambios.';
  return message;
}

export async function linkTaskEvent(taskId, eventId) {
  const { error } = await client().from('work_event_links').insert({ task_id: taskId, event_id: eventId });
  if (error) throw new Error(explain(error));
}

export async function unlinkTaskEvent(linkId) {
  // La base fija quién y cuándo; la fecha enviada solo marca que se quiere quitar.
  const { error } = await client().from('work_event_links').update({ removed_at: new Date().toISOString() }).eq('id', linkId);
  if (error) throw new Error(explain(error));
}
