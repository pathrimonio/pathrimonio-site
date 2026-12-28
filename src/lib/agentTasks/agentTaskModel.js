import { assessChangeRisk, changeFromProposal, formatRiskForChat } from '../pathcom/risk/changeRisk.js';
import { parseChangeProposalText } from '../pathcom/risk/proposalParser.js';
import { buildQualityPromptLines, resolveQualityGates, suggestQualityGates } from './qualityGates.js';

export const AGENT_TASK_STATUSES = {
  queued: 'En cola',
  in_progress: 'En curso',
  done: 'Completada',
  failed: 'Fallida',
  cancelled: 'Cancelada'
};

export const AGENT_TASK_PRIORITIES = {
  urgent: 'Urgente',
  high: 'Alta',
  normal: 'Normal',
  low: 'Baja'
};

export const AGENT_TARGETS = {
  'claude-code': 'Claude Code',
  any: 'Cualquier agente'
};

const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 };

export const CONTEXT_KINDS = [
  { key: 'storyIds', label: 'Historias', source: 'stories' },
  { key: 'interfaceIds', label: 'Interfaces', source: 'interfaces' },
  { key: 'dataModelIds', label: 'Tablas', source: 'dataModels' },
  { key: 'flowIds', label: 'Procesos', source: 'flows' },
  { key: 'ruleIds', label: 'Reglas', source: 'rules' },
  { key: 'actorIds', label: 'Actores', source: 'actors' }
];

export const makeAgentTaskId = (now = Date.now()) =>
  `TASK-${now.toString(36).toUpperCase()}${Math.floor(Math.random() * 1296).toString(36).toUpperCase().padStart(2, '0')}`;

export const parseCriteria = (text) =>
  String(text || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)]|\[\s?\])\s*/, '').trim())
    .filter(Boolean);

export function describeEntity(kind, item = {}) {
  switch (kind) {
    case 'stories': {
      const sentence = [item.role && `Como ${item.role}`, item.action && `quiero ${item.action}`, item.benefit && `para ${item.benefit}`]
        .filter(Boolean)
        .join(' ');
      return `${item.id}: ${sentence || item.title || 'sin enunciado'}`;
    }
    case 'interfaces':
      return `${item.id}: ${item.title || item.fullName || 'sin título'}${item.module ? ` (${item.module})` : ''}`;
    case 'dataModels':
      return `${item.tableName || item.name}${item.name && item.tableName && item.name !== item.tableName ? ` — ${item.name}` : ''}`;
    case 'flows':
      return `${item.code || item.id}: ${item.name || 'sin nombre'}${item.kind === 'software' ? ' (flujo de software)' : ''}`;
    case 'rules':
      return `${item.code || item.id}: ${item.name || ''}${item.statement ? ` — ${item.statement}` : ''}`;
    case 'actors':
      return `${item.name || item.id}${item.kind === 'software_role' ? ' (rol del software)' : ''}`;
    default:
      return String(item.id || '');
  }
}

export function resolveContext(contextRefs = {}, workspace = {}) {
  return CONTEXT_KINDS.map(({ key, label, source }) => {
    const ids = new Set((contextRefs[key] || []).map(String));
    const items = (workspace[source] || []).filter((item) => ids.has(String(item.id)));
    return { key, label, source, items };
  }).filter((group) => group.items.length > 0);
}

/** El riesgo se estima con el mismo motor que Pathcom usa para los cambios pedidos en el chat. */
export function assessAgentTaskRisk({ title = '', instructions = '', projectId = null, workspace = {} }) {
  const text = `${title}. ${instructions}`.trim();
  const parsed = parseChangeProposalText(instructions, { projectId, imperative: true }) || parseChangeProposalText(title, { projectId, imperative: true });
  const proposal = parsed || { change_type: 'other', description: text, project_id: projectId, target: title };
  return assessChangeRisk({
    change: changeFromProposal({ ...proposal, description: text }),
    workspace: {
      actors: workspace.actors,
      stories: workspace.stories,
      interfaces: workspace.interfaces,
      dataModels: workspace.dataModels,
      businessFlows: workspace.flows,
      businessRules: workspace.rules
    }
  });
}

export function draftQualityGates(draft = {}, assessment = null) {
  return resolveQualityGates(
    suggestQualityGates({ title: draft.title, instructions: draft.instructions, contextRefs: draft.contextRefs, assessment }),
    draft.gateChoices
  );
}

export function buildAgentTaskPrompt({ taskId, project = {}, draft = {}, workspace = {}, assessment = null }) {
  const criteria = draft.acceptanceCriteria || [];
  const context = resolveContext(draft.contextRefs, workspace);
  const lines = [
    `# ${taskId} · ${draft.title}`,
    `Proyecto: ${project.name || project.id} (project_id: ${project.id}) · Prioridad: ${AGENT_TASK_PRIORITIES[draft.priority] || 'Normal'}`,
    ...(String(draft.problem || '').trim() ? ['', '## Problema real que resuelve', String(draft.problem).trim()] : []),
    '',
    '## Instrucciones',
    String(draft.instructions || '').trim()
  ];
  if (criteria.length) {
    lines.push('', '## Criterios de aceptación', ...criteria.map((c) => `- [ ] ${c}`));
  }
  if (context.length) {
    lines.push('', '## Contexto SDD del proyecto');
    for (const group of context) {
      lines.push(`### ${group.label}`, ...group.items.map((item) => `- ${describeEntity(group.source, item)}`));
    }
  }
  if (assessment) {
    lines.push('', '## Riesgo evaluado en PATHrimonio', formatRiskForChat(assessment, { maxRisks: 5 }));
  }
  lines.push(
    ...buildQualityPromptLines(draftQualityGates(draft, assessment)),
    '',
    '## Al empezar',
    `- Consulta \`get_development_status\` (project_id: ${draft.projectId}) para saber qué está comprobado y qué solo declarado.`,
    '',
    '## Al terminar',
    '- Sincroniza cada archivo creado o editado con `sync_modified_file` del MCP pathrimonio-files.',
    `- Cierra la tarea con \`complete_agent_task\` (task_id: ${taskId}) indicando resumen, archivos, tests ejecutados y la evidencia de cada puerta de calidad.`,
    '- No hagas commit, push ni despliegues salvo que estas instrucciones lo pidan.',
    `- Para poder comprobar la entrega, cita ${taskId} en la rama, el título o la descripción del PR, o en el mensaje del commit. Si subiste algo, indica al cerrar \`branch\`, \`commit\` o \`pull_request\`.`
  );
  return lines.join('\n');
}

export function validateAgentTaskDraft(draft = {}) {
  const errors = {};
  if (!draft.projectId || draft.projectId === 'all') errors.projectId = 'Elige un proyecto concreto.';
  if (String(draft.title || '').trim().length < 4) errors.title = 'Ponle un título de al menos 4 caracteres.';
  if (String(draft.instructions || '').trim().length < 15) errors.instructions = 'Describe qué debe hacer el agente (mínimo 15 caracteres).';
  if (!(draft.acceptanceCriteria || []).length) errors.acceptanceCriteria = 'Escribe al menos un criterio de aceptación: sin él nadie puede comprobar el resultado.';
  return { ok: Object.keys(errors).length === 0, errors };
}

export function buildAgentTaskRecord({ draft, project, workspace = {}, actor = {}, assessment = null, riskConfirmed = false, now = new Date() }) {
  const id = draft.id || makeAgentTaskId(now.getTime());
  const acceptanceCriteria = draft.acceptanceCriteria || [];
  return {
    id,
    project_id: project.id,
    title: String(draft.title).trim(),
    instructions: String(draft.instructions).trim(),
    acceptance_criteria: acceptanceCriteria,
    context_refs: { ...(draft.contextRefs || {}), qualityGates: draftQualityGates(draft, assessment) },
    prompt: buildAgentTaskPrompt({ taskId: id, project, draft: { ...draft, acceptanceCriteria }, workspace, assessment }),
    target_agent: draft.targetAgent || 'claude-code',
    priority: draft.priority || 'normal',
    risk_level: assessment?.level || null,
    risk_score: assessment?.score ?? null,
    risk_summary: assessment?.summary || null,
    risk_confirmed: Boolean(riskConfirmed),
    status: 'queued',
    created_by_user_id: actor.id || actor.email || null,
    created_by_name: actor.name || actor.email || null,
    created_at: now.toISOString(),
    updated_at: now.toISOString()
  };
}

export function taskPhaseNumber(task) {
  const match = /\bfase\s+(\d+)/i.exec(task?.title || '');
  return match ? Number(match[1]) : null;
}

/** Por número de fase; las tareas sin fase van después y conservan su orden. */
export function compareTaskPhase(a, b) {
  const [first, second] = [taskPhaseNumber(a), taskPhaseNumber(b)];
  if (first === null || second === null) return (first === null) - (second === null);
  return first - second;
}

// Las tareas de un plan se crean a la vez: sin la fase, un empate de fecha podía entregar la última antes que la primera.
export function sortAgentTaskQueue(tasks = []) {
  return [...tasks].sort(
    (a, b) =>
      (PRIORITY_RANK[a.priority] ?? 2) - (PRIORITY_RANK[b.priority] ?? 2) ||
      String(a.created_at || '').localeCompare(String(b.created_at || '')) ||
      compareTaskPhase(a, b)
  );
}

export function summarizeAgentTasks(tasks = []) {
  const counts = Object.fromEntries(Object.keys(AGENT_TASK_STATUSES).map((s) => [s, 0]));
  for (const task of tasks) counts[task.status] = (counts[task.status] || 0) + 1;
  return { total: tasks.length, ...counts };
}

export const isAgentTaskOpen = (task) => task?.status === 'queued' || task?.status === 'in_progress';
