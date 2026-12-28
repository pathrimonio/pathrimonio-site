import {
  AGENT_TARGETS,
  AGENT_TASK_PRIORITIES,
  assessAgentTaskRisk,
  buildAgentTaskRecord,
  validateAgentTaskDraft
} from '../src/lib/agentTasks/agentTaskModel.js';
import { buildResultDetails, checkClosingEvidence, describeGates, agentGates, taskQualityGates } from '../src/lib/agentTasks/qualityGates.js';
import { taskBlockedByPlanMessage } from '../src/lib/plans/planModel.js';

export const AGENT_TASK_PRIORITY_KEYS = Object.keys(AGENT_TASK_PRIORITIES);
export const AGENT_TARGET_KEYS = Object.keys(AGENT_TARGETS);

// Mismos valores que el CHECK de public.project_inbox_items.status.
export const INBOX_STATUSES = ['open', 'in_review', 'planned', 'resolved', 'dismissed'];

// Copia de IMPLEMENTATION_STATUS_STEPS (src/services/platformService.js), que no se puede importar
// aquí porque arrastra el cliente de Supabase del navegador. Un test compara ambas listas.
export const IMPLEMENTATION_STATUS_STEPS = [
  { id: 'enviada', label: 'Solicitud Enviada' },
  { id: 'en_revision', label: 'En Revisión Técnica' },
  { id: 'revisada_cotizada', label: 'Revisada · Procede a Pago' },
  { id: 'pago_aprobado', label: 'Pago Confirmado' },
  { id: 'en_desarrollo', label: 'Solución en Desarrollo' },
  { id: 'entregada', label: 'Entregada / En Producción' }
];
export const IMPLEMENTATION_STATUS_IDS = IMPLEMENTATION_STATUS_STEPS.map((s) => s.id);

const CONTEXT_REF_KEYS = {
  story_ids: ['storyIds', 'stories'],
  interface_ids: ['interfaceIds', 'interfaces'],
  data_model_ids: ['dataModelIds', 'dataModels'],
  flow_ids: ['flowIds', 'flows'],
  rule_ids: ['ruleIds', 'rules'],
  actor_ids: ['actorIds', 'actors']
};

export function toContextRefs(input = {}) {
  const refs = {};
  for (const [snake, [camel]] of Object.entries(CONTEXT_REF_KEYS)) {
    const ids = [...new Set((input[snake] || []).map(String).filter(Boolean))];
    if (ids.length) refs[camel] = ids;
  }
  return refs;
}

export function unknownContextRefs(contextRefs = {}, workspace = {}) {
  const missing = {};
  for (const [snake, [camel, source]] of Object.entries(CONTEXT_REF_KEYS)) {
    const known = new Set((workspace[source] || []).map((item) => String(item.id)));
    const absent = (contextRefs[camel] || []).filter((id) => !known.has(id));
    if (absent.length) missing[snake] = absent;
  }
  return missing;
}

/** Filas de Supabase con los alias camelCase que esperan el prompt y el motor de riesgo del portal. */
export function toTaskWorkspace({ actors = [], stories = [], interfaces = [], dataModels = [], flows = [], rules = [] } = {}) {
  return {
    actors,
    stories,
    interfaces: interfaces.map((row) => ({ ...row, fullName: row.full_name ?? row.fullName })),
    dataModels: dataModels.map((row) => ({
      ...row,
      tableName: row.table_name ?? row.tableName,
      attributes: row.attributes ?? row.data_model_attributes ?? []
    })),
    flows,
    rules
  };
}

async function selectProjectRows(supabase, table, columns, projectId) {
  const { data, error } = await supabase.from(table).select(columns).eq('project_id', projectId);
  if (error) throw error;
  return data || [];
}

export async function loadTaskWorkspace(supabase, projectId) {
  const [actors, stories, interfaces, dataModels, flows, rules] = await Promise.all([
    selectProjectRows(supabase, 'actors', '*', projectId),
    selectProjectRows(supabase, 'stories', 'id, project_id, module, priority, status, role, action, benefit', projectId),
    selectProjectRows(supabase, 'interfaces', 'id, project_id, title, full_name, module, status, linked_story_id', projectId),
    selectProjectRows(supabase, 'data_models', '*, data_model_attributes(*)', projectId),
    selectProjectRows(supabase, 'business_flows', '*', projectId),
    selectProjectRows(supabase, 'business_rules', '*', projectId)
  ]);
  return toTaskWorkspace({ actors, stories, interfaces, dataModels, flows, rules });
}

/**
 * Encola una tarea con el mismo prompt, riesgo y forma de registro que el compositor del portal.
 * Si el riesgo pide confirmación, no se crea hasta que la persona lo confirme (risk_confirmed: true).
 */
export async function createAgentTask(supabase, { input, planId = null, audit = async () => null, now = new Date() }) {
  const draft = {
    projectId: input.project_id,
    title: String(input.title || '').trim(),
    instructions: String(input.instructions || '').trim(),
    problem: String(input.problem || '').trim(),
    acceptanceCriteria: (input.acceptance_criteria || []).map((c) => String(c).trim()).filter(Boolean),
    contextRefs: toContextRefs(input.context_refs || {}),
    priority: input.priority || 'normal',
    targetAgent: input.target_agent || 'claude-code'
  };
  const validation = validateAgentTaskDraft(draft);
  if (!validation.ok) throw new Error(Object.values(validation.errors).join(' '));

  const { data: project, error: projectErr } = await supabase.from('projects').select('id, name').eq('id', draft.projectId).maybeSingle();
  if (projectErr) throw projectErr;
  if (!project) throw new Error(`El proyecto "${draft.projectId}" no existe; revisa list_projects.`);

  const workspace = await loadTaskWorkspace(supabase, project.id);
  const unknownReferences = unknownContextRefs(draft.contextRefs, workspace);
  const assessment = assessAgentTaskRisk({ title: draft.title, instructions: draft.instructions, projectId: project.id, workspace });
  const risk = {
    level: assessment?.level || null,
    level_label: assessment?.levelLabel || null,
    score: assessment?.score ?? null,
    summary: assessment?.summary || null,
    requires_confirmation: Boolean(assessment?.requiresConfirmation)
  };

  if (risk.requires_confirmation && input.risk_confirmed !== true) {
    return {
      created: false,
      risk,
      unknown_references: unknownReferences,
      next_step: 'El riesgo de esta tarea pide confirmación. Muéstralo a la persona y, si lo aprueba, vuelve a llamar con risk_confirmed: true.'
    };
  }

  const record = buildAgentTaskRecord({
    draft,
    project,
    workspace,
    actor: { name: input.agent_name || 'Agente IA / MCP' },
    assessment,
    riskConfirmed: risk.requires_confirmation,
    now
  });
  // plan_id llega solo desde create_tasks_from_plan, que ya comprobó que el plan está aprobado.
  if (planId) record.plan_id = planId;

  const { data: saved, error } = await supabase.from('agent_tasks').insert(record).select('*').single();
  if (error) throw error;

  const auditRow = await audit({
    projectId: project.id,
    actionType: 'mcp_agent_task_create',
    targetId: project.id,
    summary: `Encoló ${saved.id} · ${saved.title} (prioridad ${AGENT_TASK_PRIORITIES[saved.priority] || saved.priority}, riesgo ${risk.level_label || 'sin evaluar'}).`,
    metadata: {
      project_id: project.id,
      task_id: saved.id,
      priority: saved.priority,
      target_agent: saved.target_agent,
      risk_level: saved.risk_level,
      ...(planId ? { plan_id: planId } : {})
    }
  });

  return { created: true, task: saved, risk, unknown_references: unknownReferences, audit_log_id: auditRow?.id || null };
}

export const claimedTaskGuide = (task) => {
  const gates = describeGates(agentGates(taskQualityGates(task)));
  return gates.length
    ? { quality_gates: gates, next_step: 'Reúne la evidencia de cada puerta mientras trabajas: complete_agent_task la exige en `evidence`.' }
    : {};
};

/** Cierra una tarea tomada. "done" exige evidencia de cada puerta; aprobarla sigue siendo de una persona en el portal. */
export async function completeAgentTask(
  supabase,
  { taskId, outcome = 'done', summary, files = [], evidence = [], agentName, actionType = 'agent_change', details = {}, delivery = {}, audit = async () => null, now = new Date() }
) {
  const { data: task, error: readErr } = await supabase.from('agent_tasks').select('*').eq('id', taskId).maybeSingle();
  if (readErr) throw readErr;
  if (!task) throw new Error(`No existe la tarea ${taskId}.`);
  if (!['queued', 'in_progress'].includes(task.status)) {
    throw new Error(`La tarea ${taskId} ya está cerrada (estado: ${task.status}).`);
  }
  if (!['done', 'failed'].includes(outcome)) throw new Error(`Desenlace no válido: ${outcome}. Usa done o failed.`);
  // Una tarea en cola también se puede cerrar sin tomarla: sin esto, cerrar sería una forma de
  // trabajar una tarea cuyo plan nadie aprobó (regla 1 del SDD de agentes).
  if (task.plan_id) {
    const { data: plan, error: planErr } = await supabase.from('development_plans').select('id, status').eq('id', task.plan_id).maybeSingle();
    if (planErr) throw planErr;
    const blocked = plan ? taskBlockedByPlanMessage(taskId, plan) : '';
    if (blocked) throw new Error(blocked);
  }

  const check = checkClosingEvidence(task, evidence, outcome);
  if (!check.ok) {
    throw new Error(
      `La tarea ${taskId} no se cerró: falta evidencia de calidad.\n- ${check.problems.join('\n- ')}\n` +
        'Envíala en `evidence`. Si algo no se pudo comprobar, usa status "pending" y explica por qué; no lo des por hecho.'
    );
  }

  const reportedBy = agentName || task.claimed_by || null;
  // Lo que el agente dice haber subido se guarda para mostrarlo; el nivel comprobado solo mira lo que avisa GitHub.
  const declared = Object.fromEntries(Object.entries(delivery).filter(([, value]) => String(value ?? '').trim()));
  const ownDetails = Object.keys(declared).length ? { ...details, delivery: declared } : details;
  const auditRow = await audit({
    projectId: task.project_id,
    actorEmail: reportedBy || 'agente-mcp@pathrimonio.site',
    actionType: outcome === 'done' ? actionType : 'agent_task_failed',
    targetId: task.project_id,
    summary: `${task.id} · ${task.title}: ${summary}`,
    metadata: {
      ...(ownDetails || {}),
      task_id: task.id,
      outcome,
      ...(files.length ? { files } : {}),
      ...(check.rows.length ? { evidence: check.rows } : {})
    }
  });

  const { data: closed, error } = await supabase
    .from('agent_tasks')
    .update({
      status: outcome,
      claimed_by: task.claimed_by || agentName || null,
      claimed_at: task.claimed_at || now.toISOString(),
      completed_at: now.toISOString(),
      result_summary: summary,
      result_files: files,
      result_details: buildResultDetails(task, { details: ownDetails, rows: check.rows, reportedBy, now }),
      audit_log_id: auditRow?.id || null
    })
    .eq('id', taskId)
    .in('status', ['queued', 'in_progress'])
    .select('*')
    .maybeSingle();
  if (error) throw error;
  if (!closed) throw new Error(`La tarea ${taskId} cambió de estado mientras se cerraba.`);
  return { task: closed, audit_log_id: auditRow?.id || null };
}

export function buildInboxStatusPatch(item, { status, staffResponse, reviewedBy, now = new Date() }) {
  if (!INBOX_STATUSES.includes(status)) throw new Error(`Estado de buzón no válido: ${status}. Usa ${INBOX_STATUSES.join(', ')}.`);
  const iso = now.toISOString();
  return {
    status,
    ...(staffResponse !== undefined ? { staff_response: staffResponse } : {}),
    reviewed_by: reviewedBy || 'Agente IA / MCP',
    reviewed_at: iso,
    updated_at: iso
  };
}

export function buildImplementationStatusPatch(request, { status, note, by, now = new Date() }) {
  const step = IMPLEMENTATION_STATUS_STEPS.find((s) => s.id === status);
  if (!step) throw new Error(`Estado de solicitud no válido: ${status}. Usa ${IMPLEMENTATION_STATUS_IDS.join(', ')}.`);
  const iso = now.toISOString();
  const cleanNote = String(note || '').trim();
  const entry = {
    status,
    label: step.label,
    by: by || 'Agente IA / MCP',
    at: iso,
    note: cleanNote || `Estado actualizado a "${step.label}".`
  };
  const history = Array.isArray(request.status_history) ? request.status_history : [];
  return {
    patch: {
      status,
      tech_notes: cleanNote || request.tech_notes || '',
      status_history: [...history, entry],
      updated_at: iso
    },
    entry
  };
}

async function findRow(supabase, table, id, projectId, label) {
  const { data, error } = await supabase.from(table).select('*').eq('id', id).maybeSingle();
  if (error) throw error;
  if (!data) throw new Error(`No existe ${label} ${id}.`);
  if (projectId && data.project_id !== projectId) {
    throw new Error(`${label} ${id} pertenece al proyecto "${data.project_id}", no a "${projectId}".`);
  }
  return data;
}

export async function updateInboxItemStatus(supabase, { id, projectId, status, staffResponse, agentName, audit = async () => null, now = new Date() }) {
  const item = await findRow(supabase, 'project_inbox_items', id, projectId, 'El reporte');
  const patch = buildInboxStatusPatch(item, { status, staffResponse, reviewedBy: agentName, now });
  const { data: saved, error } = await supabase.from('project_inbox_items').update(patch).eq('id', id).select('*').maybeSingle();
  if (error) throw error;
  if (!saved) throw new Error(`No se pudo actualizar el reporte ${id}.`);

  const auditRow = await audit({
    projectId: item.project_id,
    actionType: 'mcp_inbox_status_update',
    targetId: item.project_id,
    summary: `Cambió ${id} «${item.title}» de ${item.status} a ${status}.`,
    metadata: { project_id: item.project_id, inbox_item_id: id, previous_status: item.status, status, responded: staffResponse !== undefined }
  });
  return { item: saved, previous_status: item.status, audit_log_id: auditRow?.id || null };
}

export async function updateImplementationRequestStatus(supabase, { id, projectId, status, note, agentName, audit = async () => null, now = new Date() }) {
  const request = await findRow(supabase, 'implementation_requests', id, projectId, 'La solicitud');
  const { patch, entry } = buildImplementationStatusPatch(request, { status, note, by: agentName, now });
  const { data: saved, error } = await supabase.from('implementation_requests').update(patch).eq('id', id).select('*').maybeSingle();
  if (error) throw error;
  if (!saved) throw new Error(`No se pudo actualizar la solicitud ${id}.`);

  const auditRow = await audit({
    projectId: request.project_id,
    actionType: 'advance_implementation_status',
    targetId: id,
    summary: `Cambió estado de ${id} a "${entry.label}".`,
    metadata: { project_id: request.project_id, request_id: id, previous_status: request.status, status }
  });
  return { request: saved, previous_status: request.status, history_entry: entry, audit_log_id: auditRow?.id || null };
}
