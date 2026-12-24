export const FLOW_KINDS = {
  business: { label: 'Proceso de negocio', short: 'Negocio', codePrefix: 'PN' },
  software: { label: 'Flujo de software', short: 'Software', codePrefix: 'FS' }
};

export const FLOW_STATUSES = {
  draft: 'Borrador',
  validated: 'Validado',
  implemented: 'Implementado',
  obsolete: 'Obsoleto'
};

export const STEP_TYPES = {
  start: { label: 'Inicio', hint: 'Evento que dispara el flujo' },
  task: { label: 'Tarea', hint: 'Acción que realiza una persona' },
  system: { label: 'Sistema', hint: 'Acción automática del software' },
  decision: { label: 'Decisión', hint: 'Bifurca según una condición' },
  end: { label: 'Fin', hint: 'Resultado del flujo' }
};

export const RULE_CATEGORIES = {
  validation: 'Validación',
  calculation: 'Cálculo',
  permission: 'Permiso',
  constraint: 'Restricción',
  policy: 'Política',
  automation: 'Automatización'
};

export const RULE_STATUSES = {
  draft: 'Borrador',
  active: 'Vigente',
  deprecated: 'Derogada'
};

export const RULE_CODE_PREFIX = 'RN';

export const LOCAL_FLOWS_STORAGE_KEY = 'pathrimonio_business_flows_v1';

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`.toUpperCase();

const asArray = (value) => (Array.isArray(value) ? value.filter((v) => v !== null && v !== undefined && v !== '') : []);

export function nextCode(prefix, items) {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`, 'i');
  const max = (items || []).reduce((acc, item) => {
    const match = pattern.exec(String(item?.code || ''));
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return `${prefix}-${String(max + 1).padStart(3, '0')}`;
}

export function createStep(type = 'task', overrides = {}) {
  return normalizeStep({ id: uid('ST'), type, label: STEP_TYPES[type]?.label || 'Paso', ...overrides });
}

export function normalizeStep(step = {}) {
  const type = STEP_TYPES[step.type] ? step.type : 'task';
  return {
    id: String(step.id || uid('ST')),
    type,
    label: String(step.label || '').trim(),
    description: String(step.description || ''),
    actorId: step.actorId ? String(step.actorId) : null,
    interfaceId: step.interfaceId ? String(step.interfaceId) : null,
    dataModelIds: asArray(step.dataModelIds).map(String),
    ruleIds: asArray(step.ruleIds).map(String),
    next:
      type === 'end'
        ? []
        : (Array.isArray(step.next) ? step.next : [])
            .filter((edge) => edge && edge.to)
            .map((edge) => ({ to: String(edge.to), label: String(edge.label || '') }))
  };
}

export function createFlow({ projectId, kind = 'business', flows = [], author = null } = {}) {
  const start = createStep('start', { label: 'Inicio' });
  const task = createStep(kind === 'software' ? 'system' : 'task', { label: kind === 'software' ? 'Procesar solicitud' : 'Registrar solicitud' });
  const end = createStep('end', { label: 'Fin' });
  start.next = [{ to: task.id, label: '' }];
  task.next = [{ to: end.id, label: '' }];
  return normalizeFlow({
    id: uid('FLOW'),
    projectId,
    kind,
    code: nextCode(FLOW_KINDS[kind]?.codePrefix || 'PN', flows.filter((f) => f.kind === kind)),
    name: '',
    status: 'draft',
    author,
    steps: [start, task, end]
  });
}

// El código ya se muestra aparte: «PN-01: Modelado de datos» se lee «Modelado de datos».
const withoutCodePrefix = (name) => {
  const clean = String(name || '').trim();
  return clean.replace(/^(?:PN|FS|RN)-\d{1,4}\s*[:·–—-]\s*/i, '') || clean;
};

export function normalizeFlow(flow = {}) {
  const kind = FLOW_KINDS[flow.kind] ? flow.kind : 'business';
  return {
    id: String(flow.id || uid('FLOW')),
    projectId: flow.projectId ? String(flow.projectId) : null,
    code: String(flow.code || ''),
    kind,
    name: withoutCodePrefix(flow.name),
    objective: String(flow.objective || ''),
    module: String(flow.module || 'General'),
    triggerEvent: String(flow.triggerEvent || ''),
    expectedOutcome: String(flow.expectedOutcome || ''),
    ownerActorId: flow.ownerActorId ? String(flow.ownerActorId) : null,
    status: FLOW_STATUSES[flow.status] ? flow.status : 'draft',
    implementsFlowId: kind === 'software' && flow.implementsFlowId ? String(flow.implementsFlowId) : null,
    linkedStoryIds: asArray(flow.linkedStoryIds).map(String),
    steps: (Array.isArray(flow.steps) ? flow.steps : []).map(normalizeStep),
    author: flow.author || null,
    version: Number.isInteger(flow.version) && flow.version > 0 ? flow.version : 1,
    createdAt: flow.createdAt || null,
    updatedAt: flow.updatedAt || null
  };
}

export function createRule({ projectId, rules = [], author = null } = {}) {
  return normalizeRule({
    id: uid('RULE'),
    projectId,
    code: nextCode(RULE_CODE_PREFIX, rules),
    status: 'active',
    author
  });
}

export function normalizeRule(rule = {}) {
  return {
    id: String(rule.id || uid('RULE')),
    projectId: rule.projectId ? String(rule.projectId) : null,
    code: String(rule.code || ''),
    name: withoutCodePrefix(rule.name),
    statement: String(rule.statement || ''),
    category: RULE_CATEGORIES[rule.category] ? rule.category : 'validation',
    status: RULE_STATUSES[rule.status] ? rule.status : 'active',
    source: String(rule.source || ''),
    linkedStoryIds: asArray(rule.linkedStoryIds).map(String),
    linkedInterfaceIds: asArray(rule.linkedInterfaceIds).map(String),
    linkedDataModelIds: asArray(rule.linkedDataModelIds).map(String),
    author: rule.author || null,
    createdAt: rule.createdAt || null,
    updatedAt: rule.updatedAt || null
  };
}

// Al borrar un paso se quitan también las flechas que llegaban a él para no dejar conexiones colgantes.
export function removeStep(flow, stepId) {
  return {
    ...flow,
    steps: flow.steps
      .filter((s) => s.id !== stepId)
      .map((s) => ({ ...s, next: s.next.filter((edge) => edge.to !== stepId) }))
  };
}

export function reachableStepIds(flow) {
  const byId = new Map(flow.steps.map((s) => [s.id, s]));
  const starts = flow.steps.filter((s) => s.type === 'start');
  const seen = new Set();
  const queue = starts.map((s) => s.id);
  while (queue.length) {
    const id = queue.shift();
    if (seen.has(id) || !byId.has(id)) continue;
    seen.add(id);
    byId.get(id).next.forEach((edge) => queue.push(edge.to));
  }
  return seen;
}

export function validateFlow(flow) {
  const issues = [];
  const add = (code, severity, message, stepId = null) => issues.push({ code, severity, message, stepId });
  const ids = new Set(flow.steps.map((s) => s.id));
  const starts = flow.steps.filter((s) => s.type === 'start');
  const ends = flow.steps.filter((s) => s.type === 'end');

  if (!flow.name) add('NO_NAME', 'alta', 'El flujo no tiene nombre.');
  if (starts.length === 0) add('NO_START', 'alta', 'Falta un paso de Inicio.');
  if (starts.length > 1) add('MANY_STARTS', 'media', `Hay ${starts.length} pasos de Inicio; usa uno y una decisión si hay variantes.`);
  if (ends.length === 0) add('NO_END', 'alta', 'Falta al menos un paso de Fin.');

  const reachable = reachableStepIds(flow);
  for (const step of flow.steps) {
    const name = step.label || STEP_TYPES[step.type].label;
    step.next
      .filter((edge) => !ids.has(edge.to))
      .forEach(() => add('DANGLING_NEXT', 'alta', `"${name}" apunta a un paso que ya no existe.`, step.id));
    if (step.type !== 'end' && step.next.length === 0) {
      add('DEAD_END', 'alta', `"${name}" no continúa hacia ningún paso ni termina en Fin.`, step.id);
    }
    if (starts.length > 0 && !reachable.has(step.id)) {
      add('UNREACHABLE', 'media', `"${name}" no se alcanza desde el Inicio.`, step.id);
    }
    if (step.type === 'decision') {
      if (step.next.length < 2) add('DECISION_BRANCHES', 'alta', `La decisión "${name}" necesita al menos dos salidas.`, step.id);
      else if (step.next.some((edge) => !edge.label.trim())) {
        add('DECISION_UNLABELED', 'baja', `Etiqueta las salidas de la decisión "${name}" (p. ej. Sí / No).`, step.id);
      }
    }
    if (step.type === 'task' && !step.actorId) {
      add('TASK_NO_ACTOR', 'media', `La tarea "${name}" no tiene actor responsable.`, step.id);
    }
  }
  return issues;
}

const mermaidText = (text) => String(text || '').replace(/["\n\r]/g, ' ').trim() || ' ';

export function buildFlowMermaid(flow, { actorsById = new Map() } = {}) {
  const nodeId = (id) => `n_${String(id).replace(/[^A-Za-z0-9_]/g, '_')}`;
  const lines = ['flowchart TD'];
  for (const step of flow.steps) {
    const actor = step.actorId ? actorsById.get(step.actorId) : null;
    const label = mermaidText(actor ? `${step.label} · ${actor.name}` : step.label);
    const shape =
      step.type === 'decision'
        ? `{"${label}"}`
        : step.type === 'start' || step.type === 'end'
          ? `(["${label}"])`
          : step.type === 'system'
            ? `[["${label}"]]`
            : `["${label}"]`;
    lines.push(`  ${nodeId(step.id)}${shape}`);
  }
  for (const step of flow.steps) {
    for (const edge of step.next) {
      const arrow = edge.label ? ` -->|"${mermaidText(edge.label)}"| ` : ' --> ';
      lines.push(`  ${nodeId(step.id)}${arrow}${nodeId(edge.to)}`);
    }
  }
  return lines.join('\n');
}
