import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { canTransitionPlan, missingPlanPoints, planMissingMessage } from '../lib/plans/planModel';

const LOCAL_PLANS_KEY = 'pathrimonio_development_plans_v1';
const LOCAL_VERSIONS_KEY = 'pathrimonio_development_plan_versions_v1';
const LOCAL_COMMENTS_KEY = 'pathrimonio_development_plan_comments_v1';

const remoteAvailable = () => Boolean(isSupabaseConfigured && supabase);

export const developmentPlanSource = () => (remoteAvailable() ? 'supabase' : 'local');

function readLocal(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocal(key, rows) {
  try {
    localStorage.setItem(key, JSON.stringify(rows.slice(0, 300)));
  } catch {
    // Cuota llena: el modo local es solo para desarrollo sin Supabase.
  }
}

// Los disparadores de la base ya explican en español por qué rechazan algo; solo se traducen los errores técnicos.
export function explainPlanError(error) {
  const message = error?.message || String(error);
  if (/development_plan/.test(message) && /(does not exist|not find|schema cache)/i.test(message)) {
    return 'Las tablas de planes aún no existen en Supabase: aplica la migración 20261224001000_development_plans.sql.';
  }
  if (/development_plan_comments/.test(message) && /(does not exist|not find|schema cache)/i.test(message)) {
    return 'Los comentarios aún no existen en Supabase: aplica la migración 20261224004000_development_plan_review_comments.sql.';
  }
  if (/row-level security|permission denied/i.test(message)) {
    return 'Tu usuario no tiene permiso para preparar planes. Solo el equipo (Admin y Colaboradores) puede hacerlo.';
  }
  return message;
}

export async function listDevelopmentPlans(projectId = 'all') {
  if (!remoteAvailable()) {
    const local = readLocal(LOCAL_PLANS_KEY);
    return projectId === 'all' ? local : local.filter((p) => p.project_id === projectId);
  }
  let query = supabase.from('development_plans').select('*').order('updated_at', { ascending: false }).limit(200);
  if (projectId && projectId !== 'all') query = query.eq('project_id', projectId);
  const { data, error } = await query;
  if (error) throw new Error(explainPlanError(error));
  return data || [];
}

export async function listDevelopmentPlanVersions(planId) {
  if (!remoteAvailable()) {
    return readLocal(LOCAL_VERSIONS_KEY).filter((v) => v.plan_id === planId);
  }
  const { data, error } = await supabase
    .from('development_plan_versions')
    .select('*')
    .eq('plan_id', planId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(explainPlanError(error));
  return data || [];
}

export async function createDevelopmentPlan(record) {
  if (!remoteAvailable()) {
    const now = new Date().toISOString();
    const saved = { ...record, status: 'draft', version: 1, created_at: now, updated_at: now };
    writeLocal(LOCAL_PLANS_KEY, [saved, ...readLocal(LOCAL_PLANS_KEY)]);
    return saved;
  }
  const { data, error } = await supabase.from('development_plans').insert(record).select('*').single();
  if (error) throw new Error(explainPlanError(error));
  return data;
}

/**
 * Guarda un cambio solo si nadie tocó el plan desde que se abrió (updated_at). Sin esto, una aprobación
 * podría caer sobre un contenido distinto del que se revisó.
 */
export async function updateDevelopmentPlan(plan, patch, actor = {}) {
  if (!remoteAvailable()) return updateLocalPlan(plan, patch, actor);
  const { data, error } = await supabase
    .from('development_plans')
    .update(patch)
    .eq('id', plan.id)
    .eq('updated_at', plan.updated_at)
    .select('*')
    .maybeSingle();
  if (error) throw new Error(explainPlanError(error));
  if (!data) throw new Error('Otra persona cambió este plan desde que lo abriste. Recarga para ver su versión; lo que escribiste sigue guardado en este navegador.');
  return data;
}

// Imita las reglas de la base para poder probar la pantalla sin Supabase. No es una barrera: la barrera es la base.
function updateLocalPlan(plan, patch, actor) {
  const plans = readLocal(LOCAL_PLANS_KEY);
  const current = plans.find((p) => p.id === plan.id);
  if (!current || current.updated_at !== plan.updated_at) {
    throw new Error('Otra persona cambió este plan desde que lo abriste. Recarga para ver su versión.');
  }
  const next = { ...current, ...patch };
  const contentChanged =
    JSON.stringify(next.content) !== JSON.stringify(current.content) || next.title !== current.title;
  const versions = readLocal(LOCAL_VERSIONS_KEY);
  const versionSaved = versions.some((v) => v.plan_id === current.id && v.version === current.version);
  if (contentChanged && versionSaved) next.version = current.version + 1;
  if (contentChanged && ['approved', 'in_progress'].includes(current.status) && next.status !== 'cancelled') next.status = 'in_review';
  if (!canTransitionPlan(current.status, next.status)) {
    throw new Error(`El plan ${current.id} no puede pasar de «${current.status}» a «${next.status}».`);
  }
  if (['in_review', 'approved', 'in_progress', 'done'].includes(next.status) && missingPlanPoints(next.content).length) {
    throw new Error(planMissingMessage(current.id, next.content));
  }
  if (current.status === 'in_review' && next.status === 'draft') {
    if (!actor.isAdmin) throw new Error(`Solo una persona administradora del portal puede devolver el plan ${current.id}.`);
    if (String(next.review_note || '').trim().length < 10) {
      throw new Error(`Para devolver el plan ${current.id} escribe una nota de al menos 10 caracteres con lo que hay que cambiar.`);
    }
  }
  if (next.status === 'in_review' && current.status !== 'in_review') next.review_note = null;
  let event = null;
  if (next.status === 'approved' && current.status !== 'approved') {
    if (!actor.isAdmin) throw new Error(`Solo una persona administradora del portal puede aprobar el plan ${current.id}.`);
    Object.assign(next, { approved_by_name: actor.name, approved_at: new Date().toISOString(), approved_version: next.version });
    event = 'approved';
  } else if (next.status === 'in_review' && contentChanged) event = 'changed';
  else if (next.status === 'in_review' && current.status === 'draft') event = 'submitted';
  else if (next.status === 'in_review' && current.status !== 'in_review') event = 'reopened';
  else if (next.status === 'draft' && current.status === 'in_review') event = 'returned';
  if (['draft', 'in_review'].includes(next.status)) {
    Object.assign(next, { approved_by_name: null, approved_at: null, approved_version: null });
  }
  next.updated_at = new Date().toISOString();
  writeLocal(LOCAL_PLANS_KEY, plans.map((p) => (p.id === next.id ? next : p)));
  if (event) {
    writeLocal(LOCAL_VERSIONS_KEY, [
      ...versions,
      {
        id: Date.now(),
        plan_id: next.id,
        project_id: next.project_id,
        version: next.version,
        event,
        status: next.status,
        title: next.title,
        content: next.content,
        note: event === 'returned' ? next.review_note : null,
        actor_name: actor.name || 'local',
        created_at: next.updated_at
      }
    ]);
  }
  return next;
}

export async function listDevelopmentPlanComments(planId) {
  if (!remoteAvailable()) {
    return readLocal(LOCAL_COMMENTS_KEY).filter((c) => c.plan_id === planId);
  }
  const { data, error } = await supabase
    .from('development_plan_comments')
    .select('*')
    .eq('plan_id', planId)
    .order('created_at', { ascending: true });
  if (error) throw new Error(explainPlanError(error));
  return data || [];
}

// El autor, el proyecto y la versión los pone la base; aquí solo viajan el plan y el texto.
export async function addDevelopmentPlanComment(plan, body, actor = {}) {
  const text = String(body || '').trim();
  if (!text) throw new Error('Escribe el comentario antes de enviarlo.');
  if (text.length > 4000) throw new Error('El comentario es demasiado largo: el máximo son 4000 caracteres.');
  if (!remoteAvailable()) {
    const saved = {
      id: Date.now(),
      plan_id: plan.id,
      project_id: plan.project_id,
      plan_version: plan.version,
      body: text,
      author_name: actor.name || 'local',
      created_at: new Date().toISOString()
    };
    writeLocal(LOCAL_COMMENTS_KEY, [...readLocal(LOCAL_COMMENTS_KEY), saved]);
    return saved;
  }
  const { data, error } = await supabase
    .from('development_plan_comments')
    .insert({ plan_id: plan.id, project_id: plan.project_id, body: text })
    .select('*')
    .single();
  if (error) throw new Error(explainPlanError(error));
  return data;
}

export function subscribeDevelopmentPlanComments(planId, onChange) {
  if (!remoteAvailable()) return () => {};
  const channel = supabase
    .channel(`development-plan-comments:${planId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'development_plan_comments', filter: `plan_id=eq.${planId}` }, () => onChange?.())
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

export function subscribeDevelopmentPlans(projectId, onChange) {
  if (!remoteAvailable()) return () => {};
  const filter = projectId && projectId !== 'all' ? `project_id=eq.${projectId}` : undefined;
  const channel = supabase
    .channel(`development-plans-live:${projectId || 'all'}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'development_plans', ...(filter ? { filter } : {}) }, () => onChange?.())
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
