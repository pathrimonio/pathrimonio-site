import {
  PLAN_CONTEXT_KEYS,
  PLAN_POINTS,
  PLAN_STATUSES,
  PLAN_STATUS_IDS,
  emptyPlanContent,
  makePlanId,
  missingPlanPoints,
  planAllowsTaskStart,
  planMissingMessage,
  taskBlockedByPlanMessage
} from '../src/lib/plans/planModel.js';
import { summarizeAgentTasks } from '../src/lib/agentTasks/agentTaskModel.js';
import { activePlanTasks } from '../src/lib/plans/planTasks.js';
import { createAgentTask } from './workQueues.mjs';

export { PLAN_STATUS_IDS };

// Regla 2 del SDD: el MCP nunca escribe estos campos. El conector remoto usa el token de la persona,
// y para el disparador de la base esa llamada cuenta como la persona: si una herramienta los
// escribiera, un agente podría aprobar en su nombre. Por eso se filtran aquí y no solo en la base.
const FORBIDDEN_PLAN_FIELDS = ['status', 'approved_by_user_id', 'approved_by_name', 'approved_at', 'approved_version', 'version'];
// Los únicos estados que el MCP puede escribir: crear un borrador y enviarlo a revisión.
const MCP_WRITABLE_STATUSES = new Set(['draft', 'in_review']);

const POINT_KEYS = new Set(PLAN_POINTS.map((point) => point.key));
const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const clean = (value) => String(value ?? '').trim();

export function assertMcpPlanWrite(row = {}) {
  if ('status' in row && !MCP_WRITABLE_STATUSES.has(row.status)) {
    throw new Error(
      `El MCP no puede dejar un plan en «${PLAN_STATUSES[row.status] || row.status}». Solo prepara borradores y los envía a revisión; una persona administradora lo aprueba en el portal.`
    );
  }
  const approvalFields = FORBIDDEN_PLAN_FIELDS.filter((field) => field !== 'status' && field in row);
  if (approvalFields.length) {
    throw new Error(`El MCP no escribe ${approvalFields.join(', ')} de un plan: esos datos los pone la aprobación en el portal.`);
  }
  return row;
}

/** Une los puntos enviados con el contenido actual: cada punto con campos se combina; listas y textos se reemplazan. */
export function mergePlanContent(current = {}, patch = {}) {
  const base = isObject(current) ? current : {};
  const ignored = [];
  const merged = { ...base };
  if (!isObject(patch)) return { content: merged, ignored };
  for (const [key, value] of Object.entries(patch)) {
    if (!POINT_KEYS.has(key)) {
      ignored.push(key);
      continue;
    }
    merged[key] = isObject(value) && isObject(base[key]) ? { ...base[key], ...value } : value;
  }
  return { content: merged, ignored };
}

function taskProgress(tasks = []) {
  const summary = summarizeAgentTasks(tasks);
  return {
    ...summary,
    tasks: tasks.map((task) => ({ id: task.id, title: task.title, status: task.status, claimed_by: task.claimed_by || null, completed_at: task.completed_at || null }))
  };
}

export function describePlan(plan, { tasks = null, versions = null } = {}) {
  const missing = missingPlanPoints(plan.content);
  const described = {
    ...plan,
    status_label: PLAN_STATUSES[plan.status] || plan.status,
    missing_points: missing.map((item) => item.message),
    ready_for_review: missing.length === 0,
    tasks_can_start: planAllowsTaskStart(plan.status)
  };
  if (tasks) described.progress = taskProgress(tasks);
  if (versions) described.versions = versions;
  return described;
}

function nextStepFor(plan) {
  const missing = missingPlanPoints(plan.content);
  switch (plan.status) {
    case 'draft':
      return missing.length
        ? 'Completa los puntos que faltan con update_plan y después envíalo con submit_plan_for_review.'
        : 'Está completo: envíalo con submit_plan_for_review para que una persona lo revise.';
    case 'in_review':
      return 'Espera la revisión. Solo una persona administradora lo aprueba o lo devuelve, desde el portal.';
    case 'approved':
    case 'in_progress':
      return 'Al aprobarlo, el portal crea sus tareas, una por fase: míralas con get_plan. Si no tiene ninguna, créalas con create_tasks_from_plan. Si lo editas, vuelve a revisión y hay que aprobarlo otra vez.';
    default:
      return 'Este plan ya no recibe cambios ni tareas.';
  }
}

async function readPlan(supabase, planId) {
  const { data, error } = await supabase.from('development_plans').select('*').eq('id', planId).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`No existe el plan ${planId}. Revisa list_plans.`);
  return data;
}

async function readPlanTasks(supabase, planIds) {
  if (!planIds.length) return [];
  const { data, error } = await supabase
    .from('agent_tasks')
    .select('id, plan_id, title, status, claimed_by, completed_at, created_at')
    .in('plan_id', planIds)
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data || [];
}

async function writePlan(supabase, planId, patch) {
  assertMcpPlanWrite(patch);
  const { data, error } = await supabase.from('development_plans').update(patch).eq('id', planId).select('*').maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`No se pudo guardar el plan ${planId}.`);
  return data;
}

export async function createPlan(supabase, { projectId, title, content = {}, agentName, audit = async () => null, now = new Date() }) {
  const cleanTitle = clean(title);
  if (!cleanTitle) throw new Error('El plan necesita un título.');
  const { data: project, error: projectErr } = await supabase.from('projects').select('id, name').eq('id', projectId).maybeSingle();
  if (projectErr) throw projectErr;
  if (!project) throw new Error(`El proyecto "${projectId}" no existe; revisa list_projects.`);

  const { content: merged, ignored } = mergePlanContent(emptyPlanContent(), content);
  const row = assertMcpPlanWrite({
    id: makePlanId(now.getTime()),
    project_id: project.id,
    title: cleanTitle,
    content: merged,
    status: 'draft',
    created_by_name: agentName || 'Agente IA / MCP',
    created_at: now.toISOString(),
    updated_at: now.toISOString()
  });
  const { data: saved, error } = await supabase.from('development_plans').insert(row).select('*').single();
  if (error) throw error;

  const auditRow = await audit({
    projectId: project.id,
    actionType: 'mcp_plan_create',
    targetId: saved.id,
    summary: `Preparó el plan ${saved.id} · ${saved.title} (borrador).`,
    metadata: { project_id: project.id, plan_id: saved.id }
  });
  return { plan: describePlan(saved), ignored_keys: ignored, next_step: nextStepFor(saved), audit_log_id: auditRow?.id || null };
}

export async function updatePlan(supabase, { planId, title, content, agentName, audit = async () => null }) {
  const current = await readPlan(supabase, planId);
  if (['done', 'cancelled'].includes(current.status)) {
    throw new Error(`El plan ${planId} está «${PLAN_STATUSES[current.status]}» y no se edita. Crea un plan nuevo si hace falta.`);
  }
  const patch = {};
  const cleanTitle = title === undefined ? undefined : clean(title);
  if (cleanTitle) patch.title = cleanTitle;
  const { content: merged, ignored } = mergePlanContent(current.content, content);
  if (content !== undefined) patch.content = merged;
  if (!Object.keys(patch).length) throw new Error('No hay cambios: envía title o content.');

  const saved = await writePlan(supabase, planId, patch);
  const reopened = ['approved', 'in_progress'].includes(current.status) && saved.status === 'in_review';
  const auditRow = await audit({
    projectId: saved.project_id,
    actionType: 'mcp_plan_update',
    targetId: saved.id,
    summary: `Actualizó el plan ${saved.id} · ${saved.title}${reopened ? ' (vuelve a revisión)' : ''}.`,
    metadata: { project_id: saved.project_id, plan_id: saved.id, version: saved.version, by: agentName || null }
  });
  return {
    plan: describePlan(saved),
    ignored_keys: ignored,
    ...(reopened ? { notice: `El plan estaba aprobado: el cambio creó la versión ${saved.version} y vuelve a revisión hasta que una persona lo apruebe otra vez.` } : {}),
    next_step: nextStepFor(saved),
    audit_log_id: auditRow?.id || null
  };
}

export async function listPlans(supabase, { projectId, status = 'all', limit = 20 }) {
  let query = supabase.from('development_plans').select('*').order('updated_at', { ascending: false }).limit(limit);
  if (projectId) query = query.eq('project_id', projectId);
  if (status && status !== 'all') query = query.eq('status', status);
  const { data, error } = await query;
  if (error) throw error;
  const plans = data || [];
  const tasks = await readPlanTasks(supabase, plans.map((plan) => plan.id));
  return plans.map((plan) => {
    const { progress, ...rest } = describePlan(plan, { tasks: tasks.filter((task) => task.plan_id === plan.id) });
    const { tasks: _list, ...counts } = progress;
    return { ...rest, content: undefined, progress: counts };
  });
}

export async function getPlan(supabase, { planId }) {
  const plan = await readPlan(supabase, planId);
  const [tasks, { data: versions, error }] = await Promise.all([
    readPlanTasks(supabase, [planId]),
    supabase
      .from('development_plan_versions')
      .select('version, event, status, note, actor_name, created_at')
      .eq('plan_id', planId)
      .order('created_at', { ascending: true })
  ]);
  if (error) throw error;
  return { plan: describePlan(plan, { tasks, versions: versions || [] }), next_step: nextStepFor(plan) };
}

export async function submitPlanForReview(supabase, { planId, agentName, audit = async () => null }) {
  const plan = await readPlan(supabase, planId);
  if (plan.status === 'in_review') {
    return { submitted: false, plan: describePlan(plan), next_step: nextStepFor(plan) };
  }
  if (plan.status !== 'draft') {
    throw new Error(
      `El plan ${planId} está «${PLAN_STATUSES[plan.status] || plan.status}». Solo se envía a revisión un borrador; un plan aprobado vuelve a revisión al editarlo con update_plan.`
    );
  }
  const missing = missingPlanPoints(plan.content);
  if (missing.length) {
    return {
      submitted: false,
      plan: describePlan(plan),
      missing_points: missing.map((item) => item.message),
      message: planMissingMessage(planId, plan.content),
      next_step: 'Sigue en borrador. Completa esos puntos con update_plan y vuelve a enviarlo.'
    };
  }
  const saved = await writePlan(supabase, planId, { status: 'in_review' });
  const auditRow = await audit({
    projectId: saved.project_id,
    actionType: 'mcp_plan_submit',
    targetId: saved.id,
    summary: `Envió a revisión el plan ${saved.id} · ${saved.title} (versión ${saved.version}).`,
    metadata: { project_id: saved.project_id, plan_id: saved.id, version: saved.version, by: agentName || null }
  });
  return { submitted: true, plan: describePlan(saved), next_step: nextStepFor(saved), audit_log_id: auditRow?.id || null };
}

function planContextRefs(content = {}) {
  const context = isObject(content.context) ? content.context : {};
  const snake = { storyIds: 'story_ids', interfaceIds: 'interface_ids', dataModelIds: 'data_model_ids', flowIds: 'flow_ids', ruleIds: 'rule_ids' };
  return Object.fromEntries(PLAN_CONTEXT_KEYS.filter((key) => Array.isArray(context[key]) && context[key].length).map((key) => [snake[key], context[key]]));
}

/** Crea las tareas de un plan aprobado con el mismo prompt, riesgo y puertas de calidad que create_agent_task. */
export async function createTasksFromPlan(supabase, { planId, tasks = [], addToExisting = false, agentName, audit = async () => null, now = new Date() }) {
  const plan = await readPlan(supabase, planId);
  if (!planAllowsTaskStart(plan.status)) {
    throw new Error(
      `El plan ${planId} está «${PLAN_STATUSES[plan.status] || plan.status}». Sus tareas se crean cuando una persona administradora lo aprueba en el portal.`
    );
  }
  if (!Array.isArray(tasks) || !tasks.length) throw new Error('Envía al menos una tarea en tasks.');
  // El portal crea las tareas al aprobar: sin este freno, un agente que espera la aprobación las duplicaría.
  const existing = activePlanTasks(await readPlanTasks(supabase, [planId]));
  if (existing.length && !addToExisting) {
    throw new Error(
      `El plan ${planId} ya tiene ${existing.length === 1 ? 'una tarea' : `${existing.length} tareas`}: ${existing.map((task) => `${task.id} · ${task.title}`).join('; ')}. Trabaja esas. Si falta alguna que no está en la lista, repite la llamada solo con ella y add_to_existing: true.`
    );
  }

  const header = `Plan ${plan.id} · ${plan.title} (aprobado, versión ${plan.approved_version || plan.version}).`;
  const problem = clean(plan.content?.problem?.statement);
  const results = [];
  for (const [index, task] of tasks.entries()) {
    try {
      const result = await createAgentTask(supabase, {
        input: {
          project_id: plan.project_id,
          title: task.title,
          instructions: `${header}\n\n${clean(task.instructions)}`,
          problem: clean(task.problem) || problem,
          acceptance_criteria: task.acceptance_criteria,
          context_refs: task.context_refs || planContextRefs(plan.content),
          priority: task.priority,
          target_agent: task.target_agent,
          risk_confirmed: task.risk_confirmed,
          agent_name: agentName
        },
        planId: plan.id,
        audit,
        now
      });
      results.push({ index, title: task.title, ...result });
    } catch (error) {
      results.push({ index, title: task.title, created: false, error: error?.message || String(error) });
    }
  }
  const created = results.filter((item) => item.created);
  return {
    plan: describePlan(plan),
    created: created.length,
    pending: results.length - created.length,
    results,
    next_step: created.length === results.length
      ? 'Las tareas quedaron en cola enlazadas al plan.'
      : 'Algunas tareas no se crearon: revisa results (riesgo que pide confirmación de la persona o datos que faltan). Para reintentar envía solo las que faltan, con add_to_existing: true.'
  };
}

/** claim_agent_task: antes de tomar una tarea de un plan, explica por qué no se puede si el plan no está aprobado. */
export async function planBlockForTask(supabase, taskId) {
  const { data: task, error } = await supabase.from('agent_tasks').select('id, plan_id').eq('id', taskId).maybeSingle();
  if (error) throw error;
  if (!task?.plan_id) return '';
  const { data: plan, error: planErr } = await supabase.from('development_plans').select('id, status').eq('id', task.plan_id).maybeSingle();
  if (planErr) throw planErr;
  if (!plan) return '';
  return taskBlockedByPlanMessage(taskId, plan);
}
