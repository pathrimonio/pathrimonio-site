import { isSupabaseConfigured, supabase } from '../lib/supabase.js';
import { fetchProjectFlowsAndRules, saveBusinessFlow, saveBusinessRule } from '../lib/supabaseData.js';
import { LOCAL_FLOWS_STORAGE_KEY, normalizeFlow, normalizeRule } from '../lib/flows/flowModel.js';
import { formaliaFlowId } from '../lib/flows/formaliaImport.js';
import { planFormaliaRegistry, sameRecord } from '../lib/flows/formaliaRegistry.js';
import { FLOWS_CHANGED_EVENT } from '../lib/pathcom/flowsTool.js';

const inProject = (projectId) => (item) => String(item.projectId) === String(projectId);

function localRepo() {
  const read = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(LOCAL_FLOWS_STORAGE_KEY) || '{}');
      return { flows: parsed.flows || [], rules: parsed.rules || [] };
    } catch {
      return { flows: [], rules: [] };
    }
  };
  const upsert = (key, item) => {
    const cache = read();
    const list = cache[key].filter((x) => x.id !== item.id);
    localStorage.setItem(LOCAL_FLOWS_STORAGE_KEY, JSON.stringify({ ...cache, [key]: [item, ...list] }));
  };
  return {
    findFlowProject: async (flowId) => read().flows.find((f) => f.id === flowId)?.projectId || null,
    load: async (projectId) => {
      const { flows, rules } = read();
      return { flows: flows.filter(inProject(projectId)), rules: rules.filter(inProject(projectId)) };
    },
    listActors: async () => [],
    saveFlow: async (flow) => upsert('flows', flow),
    saveRule: async (rule) => upsert('rules', rule)
  };
}

const unwrap = ({ data, error }) => {
  if (error) throw error;
  return data;
};

const remoteRepo = () => ({
  findFlowProject: async (flowId) =>
    unwrap(await supabase.from('business_flows').select('project_id').eq('id', flowId).maybeSingle())?.project_id || null,
  load: fetchProjectFlowsAndRules,
  listActors: async (projectId) => unwrap(await supabase.from('actors').select('*').eq('project_id', projectId)) || [],
  saveFlow: saveBusinessFlow,
  saveRule: saveBusinessRule
});

const describeFailure = (error) =>
  /row-level security|permission denied|42501/i.test(`${error?.code} ${error?.message}`)
    ? 'Tu cuenta no puede editar los procesos de este proyecto.'
    : error?.message || String(error);

/**
 * Lleva el lienzo a Procesos y Flujos y vuelve a leer lo guardado: solo informa como registrado lo que
 * la base devuelve igual a lo que se envió.
 */
export async function syncFormaliaRegistry(session, { author = null, repo = null } = {}) {
  const at = new Date().toISOString();
  if (!session?.process_graph?.steps?.length) return { status: 'empty', at, flows: [], rules: 0, conflicts: [] };
  const db = repo || (isSupabaseConfigured && supabase ? remoteRepo() : localRepo());

  try {
    // Un lienzo pudo importarse antes en otro proyecto: se actualiza su registro donde ya vive, sin duplicarlo.
    const projectId = (await db.findFlowProject(formaliaFlowId(session.session_id))) || session.project_id;
    if (!projectId || projectId === 'all') return { status: 'no_project', at, flows: [], rules: 0, conflicts: [] };

    const [current, actors] = await Promise.all([db.load(projectId), db.listActors(projectId).catch(() => [])]);
    const plan = planFormaliaRegistry(session, {
      projectId,
      flows: current.flows.map(normalizeFlow),
      rules: current.rules.map(normalizeRule),
      actors,
      author
    });
    for (const rule of plan.rules) await db.saveRule(rule);
    const pending = plan.entries.filter((entry) => entry.action !== 'unchanged');
    // El FS apunta al PN por llave foránea: el PN va primero en plan.entries.
    for (const { flow } of pending) await db.saveFlow(flow);

    const reread = pending.length || plan.rules.length ? await db.load(projectId) : current;
    const savedFlows = new Map(reread.flows.map((f) => [f.id, f]));
    const savedRules = new Map(reread.rules.map((r) => [r.id, r]));
    const flows = plan.entries.map(({ flow, action }) => ({
      id: flow.id,
      code: flow.code,
      kind: flow.kind,
      name: flow.name,
      steps: flow.steps.length,
      action,
      verified: savedFlows.has(flow.id) && sameRecord(savedFlows.get(flow.id), flow)
    }));
    const rulesVerified = plan.rules.every((r) => savedRules.has(r.id) && sameRecord(savedRules.get(r.id), r, normalizeRule));

    if (pending.length || plan.rules.length) {
      globalThis.window?.dispatchEvent(new CustomEvent(FLOWS_CHANGED_EVENT, { detail: { projectId } }));
    }
    const ok = rulesVerified && flows.every((f) => f.verified);
    return {
      status: ok ? 'registered' : 'failed',
      at,
      project_id: projectId,
      flows,
      rules: plan.rules.length,
      conflicts: plan.conflicts.map(({ id, code, name }) => ({ id, code, name })),
      ...(ok ? {} : { error: 'La base no devolvió lo mismo que se guardó.' })
    };
  } catch (error) {
    return { status: 'failed', at, flows: [], rules: 0, conflicts: [], error: describeFailure(error) };
  }
}
