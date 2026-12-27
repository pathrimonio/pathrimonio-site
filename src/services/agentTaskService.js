import { supabase, isSupabaseConfigured } from '../lib/supabase';

const LOCAL_KEY = 'pathrimonio_agent_tasks_v1';
const LOCAL_CAP = 200;

const remoteAvailable = () => Boolean(isSupabaseConfigured && supabase);

function readLocal() {
  try {
    const parsed = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(tasks) {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(tasks.slice(0, LOCAL_CAP)));
  } catch {
    // Cuota llena: la cola local es solo para desarrollo sin Supabase.
  }
}

// Una tarea "enviada" que ningún agente puede leer es peor que un error visible:
// con Supabase configurado nunca se cae al almacenamiento local.
function explainRemoteError(error) {
  const message = error?.message || String(error);
  if (/agent_tasks/.test(message) && /(does not exist|not find|schema cache)/i.test(message)) {
    return 'La tabla agent_tasks aún no existe en Supabase: aplica la migración 20261206000100_agent_tasks.sql.';
  }
  if (/row-level security|permission denied/i.test(message)) {
    return 'Tu usuario no tiene permiso para despachar tareas a agentes (solo Admin y Colaboradores).';
  }
  return message;
}

export const agentTaskSource = () => (remoteAvailable() ? 'supabase' : 'local');

export async function listAgentTasks(projectId = 'all') {
  if (!remoteAvailable()) {
    const local = readLocal();
    return projectId === 'all' ? local : local.filter((t) => t.project_id === projectId);
  }
  let query = supabase.from('agent_tasks').select('*').order('created_at', { ascending: false }).limit(200);
  if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
  const { data, error } = await query;
  if (error) throw new Error(explainRemoteError(error));
  return data || [];
}

export async function createAgentTask(record) {
  if (!remoteAvailable()) {
    writeLocal([record, ...readLocal()]);
    return record;
  }
  const { data, error } = await supabase.from('agent_tasks').insert(record).select('*').single();
  if (error) throw new Error(explainRemoteError(error));
  return data;
}

/**
 * Crea juntas las tareas de un plan, o ninguna. Consulta antes la cola completa del plan porque la vista solo
 * carga las 200 más recientes: si ya tiene tareas, no las duplica y devuelve una lista vacía.
 */
export async function createPlanTasks(planId, records) {
  if (!remoteAvailable()) {
    const local = readLocal();
    if (local.some((t) => t.plan_id === planId && t.status !== 'cancelled')) return [];
    writeLocal([...records, ...local]);
    return records;
  }
  const { data: existing, error: readError } = await supabase
    .from('agent_tasks')
    .select('id')
    .eq('plan_id', planId)
    .neq('status', 'cancelled')
    .limit(1);
  if (readError) throw new Error(explainRemoteError(readError));
  if (existing?.length) return [];
  const { data, error } = await supabase.from('agent_tasks').insert(records).select('*');
  if (error) throw new Error(explainRemoteError(error));
  return data || [];
}

export async function cancelAgentTask(id) {
  const patch = { status: 'cancelled', completed_at: new Date().toISOString() };
  if (!remoteAvailable()) {
    const next = readLocal().map((t) => (t.id === id && t.status === 'queued' ? { ...t, ...patch } : t));
    writeLocal(next);
    return next.find((t) => t.id === id) || null;
  }
  // Solo se cancela lo que sigue en cola: si un agente ya la tomó, cancelarla dejaría trabajo a medias sin dueño.
  const { data, error } = await supabase.from('agent_tasks').update(patch).eq('id', id).eq('status', 'queued').select('*').maybeSingle();
  if (error) throw new Error(explainRemoteError(error));
  if (!data) throw new Error('La tarea ya no está en cola: un agente la tomó o ya se cerró.');
  return data;
}

export async function requeueAgentTask(id) {
  const patch = { status: 'queued', claimed_by: null, claimed_at: null, completed_at: null };
  if (!remoteAvailable()) {
    const next = readLocal().map((t) => (t.id === id && ['failed', 'cancelled'].includes(t.status) ? { ...t, ...patch } : t));
    writeLocal(next);
    return next.find((t) => t.id === id) || null;
  }
  const { data, error } = await supabase
    .from('agent_tasks')
    .update(patch)
    .eq('id', id)
    .in('status', ['failed', 'cancelled'])
    .select('*')
    .maybeSingle();
  if (error) throw new Error(explainRemoteError(error));
  if (!data) throw new Error('Solo se pueden reenviar tareas fallidas o canceladas.');
  return data;
}

/** Aprueba o devuelve una tarea; si alguien la cambió desde que se abrió, no pisa esa revisión. */
export async function reviewAgentTask(task, patch) {
  if (!remoteAvailable()) {
    const next = readLocal().map((t) => (t.id === task.id ? { ...t, ...patch, updated_at: new Date().toISOString() } : t));
    writeLocal(next);
    return next.find((t) => t.id === task.id) || null;
  }
  const { data, error } = await supabase
    .from('agent_tasks')
    .update(patch)
    .eq('id', task.id)
    .eq('status', 'done')
    .eq('updated_at', task.updated_at)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(explainRemoteError(error));
  if (!data) throw new Error('Otra persona ya revisó o cambió esta tarea. Recarga para ver su estado.');
  return data;
}

export function subscribeAgentTasks(projectId, onChange) {
  if (!remoteAvailable()) return () => {};
  const filter = projectId && projectId !== 'all' ? `project_id=eq.${projectId}` : undefined;
  const channel = supabase
    .channel(`agent-tasks-live:${projectId || 'all'}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'agent_tasks', ...(filter ? { filter } : {}) }, () => onChange?.())
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
