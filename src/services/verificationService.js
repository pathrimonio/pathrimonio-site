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

export async function addElementAnchor(anchor) {
  // Enviar `confirmed_at` pide confirmarla a la vez; la base pone quién y cuándo.
  const { error } = await client().from('element_anchors').insert({ ...anchor, confirmed_at: new Date().toISOString() });
  if (error) throw new Error(explainAnchor(error));
}

export async function updateElementAnchor(anchorId, change) {
  const { error } = await client()
    .from('element_anchors')
    .update({ [change === 'remove' ? 'removed_at' : 'confirmed_at']: new Date().toISOString() })
    .eq('id', anchorId);
  if (error) throw new Error(explainAnchor(error));
}

function explainAnchor(error) {
  const message = error?.message || String(error);
  if (error?.code === '23505') return 'Ese elemento ya tiene un ancla a ese archivo.';
  if (/row-level security|permission denied/i.test(message)) return 'Solo una persona del equipo puede confirmar o quitar anclas.';
  return message;
}

/** Sugerencias para la ruta: los archivos ya registrados en el portal. Sin ellas se escribe a mano. */
export async function listProjectPaths(projectId) {
  const { data } = await client()
    .from('project_tree_nodes')
    .select('path')
    .eq('project_id', projectId)
    .eq('is_directory', false)
    .order('path')
    .limit(1000);
  return [...new Set((data || []).map((node) => node.path))];
}

/** La base solo deja escribir a un administrador; un cambio filtrado por RLS no da error, solo no toca filas. */
export async function saveRepository(id, value) {
  const table = client().from('project_repositories');
  const { data, error } = await (id ? table.update(value).eq('id', id) : table.insert(value)).select('id');
  if (error?.code === '23505') throw new Error('Ese repositorio ya está registrado.');
  if (error && !/row-level security|permission denied/i.test(error.message)) throw new Error(error.message);
  if (error || !data?.length) throw new Error('Solo un administrador puede registrar o cambiar repositorios.');
}
