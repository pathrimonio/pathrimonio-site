import {
  FLOW_KINDS,
  RULE_CODE_PREFIX,
  createFlow,
  nextCode,
  normalizeFlow,
  normalizeRule,
  validateFlow
} from '../src/lib/flows/flowModel.js';
import { flowFromRow, flowToRow, ruleFromRow, ruleToRow } from '../src/lib/flows/flowRows.js';

// Las fuentes de una RN son referencias (ruta#símbolo), nunca fragmentos de código: el MCP no sube cuerpos de archivos.
export const MAX_RULE_SOURCE_LENGTH = 300;

// DANGLING_NEXT y los ids repetidos rompen el grafo que dibuja el portal; el resto de avisos deja guardar borradores.
const BLOCKING_FLOW_ISSUES = new Set(['DANGLING_NEXT']);

const pick = (value, fallback) => (value !== undefined ? value : fallback);

const projectSlug = (projectId) => String(projectId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function defaultFlowId(projectId, code) {
  return `FLOW-${projectSlug(projectId)}-${code}`;
}

export function defaultRuleId(projectId, code) {
  return `RULE-${projectSlug(projectId)}-${code}`;
}

function assertCodePrefix(code, prefix, label) {
  if (!new RegExp(`^${prefix}-\\d+$`).test(code)) {
    throw new Error(`El código "${code}" no es válido para ${label}; usa ${prefix}-001, ${prefix}-002…`);
  }
}

export function assertSourceReference(source) {
  const text = String(source || '');
  if (text.length > MAX_RULE_SOURCE_LENGTH || /[\r\n]/.test(text)) {
    throw new Error(
      `"source" debe ser una referencia corta (ruta#símbolo, una línea, máx. ${MAX_RULE_SOURCE_LENGTH} caracteres), no el código de la regla.`
    );
  }
}

export function stepFromInput(step = {}) {
  return {
    id: step.id,
    type: step.type,
    label: step.label,
    description: step.description,
    actorId: step.actor_id,
    interfaceId: step.interface_id,
    dataModelIds: step.data_model_ids,
    ruleIds: step.rule_ids,
    next: step.next
  };
}

function duplicateStepIds(steps) {
  const seen = new Set();
  const dupes = new Set();
  for (const step of steps) {
    if (seen.has(step.id)) dupes.add(step.id);
    seen.add(step.id);
  }
  return [...dupes];
}

// existing: fila actual de business_flows (o null); siblings: filas {code, kind} del proyecto para numerar.
export function buildBusinessFlowRow({ input, existing = null, siblings = [] }) {
  const current = existing ? flowFromRow(existing) : null;
  const kind = pick(input.kind, current?.kind ?? 'business');
  if (current && current.kind !== kind) {
    throw new Error(`El flujo ${current.code} es de tipo "${current.kind}"; no se puede convertir en "${kind}". Crea uno nuevo.`);
  }
  const prefix = FLOW_KINDS[kind].codePrefix;
  const code = pick(input.code, current?.code) || nextCode(prefix, siblings.filter((f) => f.kind === kind));
  assertCodePrefix(code, prefix, FLOW_KINDS[kind].label.toLowerCase());

  const name = pick(input.name, current?.name);
  if (!String(name || '').trim()) throw new Error(`El flujo ${code} necesita "name".`);
  if (kind === 'business' && input.implements_flow_id) {
    throw new Error('Solo un flujo de software (FS) puede implementar un proceso de negocio.');
  }

  const steps = Array.isArray(input.steps)
    ? input.steps.map(stepFromInput)
    : current?.steps ?? createFlow({ projectId: input.project_id, kind }).steps;

  const flow = normalizeFlow({
    id: pick(input.id, current?.id) || defaultFlowId(input.project_id, code),
    projectId: input.project_id,
    kind,
    code,
    name,
    objective: pick(input.objective, current?.objective),
    module: pick(input.module, current?.module),
    triggerEvent: pick(input.trigger_event, current?.triggerEvent),
    expectedOutcome: pick(input.expected_outcome, current?.expectedOutcome),
    ownerActorId: pick(input.owner_actor_id, current?.ownerActorId),
    status: pick(input.status, current?.status),
    implementsFlowId: pick(input.implements_flow_id, current?.implementsFlowId),
    linkedStoryIds: pick(input.linked_story_ids, current?.linkedStoryIds),
    steps,
    author: pick(input.author, current?.author ?? 'Agente IA / MCP')
  });

  const dupes = duplicateStepIds(flow.steps);
  if (dupes.length) throw new Error(`Hay pasos con id repetido: ${dupes.join(', ')}.`);

  const issues = validateFlow(flow);
  const blocking = issues.filter((issue) => BLOCKING_FLOW_ISSUES.has(issue.code));
  if (blocking.length) throw new Error(blocking.map((issue) => issue.message).join(' '));

  return { row: flowToRow(flow), flow, issues };
}

export function buildBusinessRuleRow({ input, existing = null, siblings = [] }) {
  const current = existing ? ruleFromRow(existing) : null;
  const code = pick(input.code, current?.code) || nextCode(RULE_CODE_PREFIX, siblings);
  assertCodePrefix(code, RULE_CODE_PREFIX, 'una regla de negocio');

  const name = pick(input.name, current?.name);
  const statement = pick(input.statement, current?.statement);
  if (!String(name || '').trim()) throw new Error(`La regla ${code} necesita "name".`);
  if (!String(statement || '').trim()) throw new Error(`La regla ${code} necesita "statement" (el enunciado).`);

  const source = pick(input.source, current?.source);
  assertSourceReference(source);

  const rule = normalizeRule({
    id: pick(input.id, current?.id) || defaultRuleId(input.project_id, code),
    projectId: input.project_id,
    code,
    name,
    statement,
    category: pick(input.category, current?.category),
    status: pick(input.status, current?.status),
    source,
    linkedStoryIds: pick(input.linked_story_ids, current?.linkedStoryIds),
    linkedInterfaceIds: pick(input.linked_interface_ids, current?.linkedInterfaceIds),
    linkedDataModelIds: pick(input.linked_data_model_ids, current?.linkedDataModelIds),
    author: pick(input.author, current?.author ?? 'Agente IA / MCP')
  });

  return { row: ruleToRow(rule), rule };
}

const uniq = (values) => [...new Set(values.filter(Boolean))];

// Tabla de Supabase → ids que el flujo o la regla dice usar; el servidor comprueba que existan en el proyecto.
export function flowReferenceIds(flow) {
  return {
    actors: uniq([flow.ownerActorId, ...flow.steps.map((s) => s.actorId)]),
    interfaces: uniq(flow.steps.map((s) => s.interfaceId)),
    data_models: uniq(flow.steps.flatMap((s) => s.dataModelIds)),
    business_rules: uniq(flow.steps.flatMap((s) => s.ruleIds)),
    stories: uniq(flow.linkedStoryIds)
  };
}

export function ruleReferenceIds(rule) {
  return {
    stories: uniq(rule.linkedStoryIds),
    interfaces: uniq(rule.linkedInterfaceIds),
    data_models: uniq(rule.linkedDataModelIds)
  };
}

export function missingReferences(refs, foundByTable) {
  const missing = {};
  for (const [table, ids] of Object.entries(refs)) {
    const found = foundByTable[table] || new Set();
    const absent = ids.filter((id) => !found.has(id));
    if (absent.length) missing[table] = absent;
  }
  return missing;
}
