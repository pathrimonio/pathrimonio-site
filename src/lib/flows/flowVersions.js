import { FLOW_STATUSES, STEP_TYPES, normalizeFlow, normalizeStep } from './flowModel.js';

export const VERSION_STATUSES = {
  proposed: 'Propuesta',
  adopted: 'Vigente',
  superseded: 'Reemplazada',
  rejected: 'Descartada'
};

const SNAPSHOT_FIELDS = [
  ['name', 'Nombre'],
  ['objective', 'Objetivo'],
  ['module', 'Módulo'],
  ['triggerEvent', 'Disparador'],
  ['expectedOutcome', 'Resultado esperado'],
  ['ownerActorId', 'Dueño'],
  ['status', 'Estado'],
  ['implementsFlowId', 'Implementa'],
  ['linkedStoryIds', 'Historias']
];

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.toUpperCase();

const flowVersionOf = (flow) => (Number.isInteger(flow?.version) && flow.version > 0 ? flow.version : 1);

export function normalizeVersion(version = {}) {
  const flow = normalizeFlow({
    ...version,
    id: version.flowId,
    code: version.flowCode,
    status: version.flowStatus
  });
  return {
    id: String(version.id || uid('FV')),
    projectId: version.projectId ? String(version.projectId) : null,
    flowId: flow.id,
    flowCode: flow.code,
    kind: flow.kind,
    versionNumber: Number.isInteger(version.versionNumber) && version.versionNumber > 0 ? version.versionNumber : 1,
    status: VERSION_STATUSES[version.status] ? version.status : 'proposed',
    name: flow.name,
    objective: flow.objective,
    module: flow.module,
    triggerEvent: flow.triggerEvent,
    expectedOutcome: flow.expectedOutcome,
    ownerActorId: flow.ownerActorId,
    flowStatus: flow.status,
    implementsFlowId: flow.implementsFlowId,
    linkedStoryIds: flow.linkedStoryIds,
    steps: flow.steps,
    analysisId: version.analysisId ? String(version.analysisId) : null,
    changeSummary: String(version.changeSummary || '').trim(),
    author: version.author || null,
    createdAt: version.createdAt || null,
    decidedAt: version.decidedAt || null,
    decidedBy: version.decidedBy || null
  };
}

// Devuelve el proceso tal como quedaría si se adopta la versión.
export function versionToFlow(version, currentFlow = null) {
  return normalizeFlow({
    ...(currentFlow || {}),
    id: version.flowId,
    projectId: version.projectId,
    code: version.flowCode,
    kind: version.kind,
    name: version.name,
    objective: version.objective,
    module: version.module,
    triggerEvent: version.triggerEvent,
    expectedOutcome: version.expectedOutcome,
    ownerActorId: version.ownerActorId,
    status: version.flowStatus,
    implementsFlowId: version.implementsFlowId,
    linkedStoryIds: version.linkedStoryIds,
    steps: version.steps,
    version: version.versionNumber
  });
}

export function versionsOfFlow(versions = [], flowOrCode) {
  const code = typeof flowOrCode === 'string' ? flowOrCode : flowOrCode?.code;
  const id = typeof flowOrCode === 'string' ? null : flowOrCode?.id;
  return versions
    .filter((v) => (id && v.flowId === id) || (code && v.flowCode === code))
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

// Sin proceso vigente se cuentan las propuestas que ya usan ese código, para no repetir número.
export function nextVersionNumber(currentFlow, versions = [], code = null) {
  const target = currentFlow || code;
  const related = target ? versionsOfFlow(versions, target) : [];
  const highest = related.reduce((max, v) => Math.max(max, v.versionNumber), currentFlow ? flowVersionOf(currentFlow) : 0);
  return highest + 1;
}

// Una propuesta nunca toca business_flows: se guarda aparte hasta que alguien la adopta.
export function buildProposal({ proposedFlow, currentFlow = null, versions = [], analysisId = null, changeSummary = '', author = null }) {
  const flow = normalizeFlow(proposedFlow);
  return normalizeVersion({
    id: uid('FV'),
    projectId: flow.projectId,
    flowId: currentFlow?.id || flow.id,
    flowCode: currentFlow?.code || flow.code,
    kind: currentFlow?.kind || flow.kind,
    versionNumber: nextVersionNumber(currentFlow, versions, currentFlow ? null : flow.code),
    status: 'proposed',
    name: flow.name,
    objective: flow.objective,
    module: flow.module,
    triggerEvent: flow.triggerEvent,
    expectedOutcome: flow.expectedOutcome,
    ownerActorId: flow.ownerActorId,
    flowStatus: flow.status,
    implementsFlowId: flow.implementsFlowId,
    linkedStoryIds: flow.linkedStoryIds,
    steps: flow.steps,
    analysisId,
    changeSummary,
    author
  });
}

const sameValue = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

const stepSignature = (step) => {
  const s = normalizeStep(step);
  return {
    type: s.type,
    label: s.label,
    description: s.description,
    actorId: s.actorId,
    interfaceId: s.interfaceId,
    dataModelIds: [...s.dataModelIds].sort(),
    ruleIds: [...s.ruleIds].sort(),
    next: s.next.map((e) => `${e.to}|${e.label}`).sort()
  };
};

const STEP_FIELD_LABELS = {
  type: 'Tipo',
  label: 'Nombre',
  description: 'Descripción',
  actorId: 'Actor',
  interfaceId: 'Interfaz',
  dataModelIds: 'Tablas',
  ruleIds: 'Reglas',
  next: 'Conexiones'
};

// Compara dos versiones de un proceso: campos generales y pasos por id.
export function diffFlows(before, after) {
  const a = before ? normalizeFlow(before) : null;
  const b = after ? normalizeFlow(after) : null;
  const fields = SNAPSHOT_FIELDS.filter(([key]) => !sameValue(a?.[key], b?.[key])).map(([key, label]) => ({
    field: key,
    label,
    before: a ? a[key] : null,
    after: b ? b[key] : null
  }));

  const beforeSteps = new Map((a?.steps || []).map((s) => [s.id, s]));
  const afterSteps = new Map((b?.steps || []).map((s) => [s.id, s]));
  const added = (b?.steps || []).filter((s) => !beforeSteps.has(s.id));
  const removed = (a?.steps || []).filter((s) => !afterSteps.has(s.id));
  const changed = (b?.steps || [])
    .filter((s) => beforeSteps.has(s.id))
    .map((s) => {
      const oldSig = stepSignature(beforeSteps.get(s.id));
      const newSig = stepSignature(s);
      const changedFields = Object.keys(newSig)
        .filter((k) => !sameValue(oldSig[k], newSig[k]))
        .map((k) => STEP_FIELD_LABELS[k]);
      return changedFields.length ? { step: s, before: beforeSteps.get(s.id), fields: changedFields } : null;
    })
    .filter(Boolean);

  return {
    fields,
    steps: { added, removed, changed },
    isNew: !a,
    hasChanges: !a || fields.length > 0 || added.length > 0 || removed.length > 0 || changed.length > 0
  };
}

export function describeDiff(diff) {
  if (diff.isNew) return 'Proceso nuevo';
  if (!diff.hasChanges) return 'Sin cambios';
  const parts = [];
  if (diff.fields.length) parts.push(`${diff.fields.length} ${diff.fields.length === 1 ? 'dato' : 'datos'}`);
  if (diff.steps.added.length) parts.push(`${diff.steps.added.length} ${diff.steps.added.length === 1 ? 'paso nuevo' : 'pasos nuevos'}`);
  if (diff.steps.removed.length) parts.push(`${diff.steps.removed.length} ${diff.steps.removed.length === 1 ? 'paso quitado' : 'pasos quitados'}`);
  if (diff.steps.changed.length) parts.push(`${diff.steps.changed.length} ${diff.steps.changed.length === 1 ? 'paso cambiado' : 'pasos cambiados'}`);
  return parts.join(' · ');
}

export function formatFieldValue(field, value, { actorsById = new Map(), flowsById = new Map() } = {}) {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'status') return FLOW_STATUSES[value] || value;
  if (field === 'ownerActorId') return actorsById.get(String(value))?.name || value;
  if (field === 'implementsFlowId') {
    const f = flowsById.get(String(value));
    return f ? `${f.code} · ${f.name}` : value;
  }
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  return String(value);
}

export const stepTypeLabel = (type) => STEP_TYPES[type]?.label || type;

export const versionFromRow = (row) =>
  normalizeVersion({
    id: row.id,
    projectId: row.project_id,
    flowId: row.flow_id,
    flowCode: row.flow_code,
    kind: row.kind,
    versionNumber: row.version_number,
    status: row.status,
    name: row.name,
    objective: row.objective,
    module: row.module,
    triggerEvent: row.trigger_event,
    expectedOutcome: row.expected_outcome,
    ownerActorId: row.owner_actor_id,
    flowStatus: row.flow_status,
    implementsFlowId: row.implements_flow_id,
    linkedStoryIds: row.linked_story_ids || [],
    steps: Array.isArray(row.steps) ? row.steps : [],
    analysisId: row.analysis_id,
    changeSummary: row.change_summary,
    author: row.author,
    createdAt: row.created_at,
    decidedAt: row.decided_at,
    decidedBy: row.decided_by
  });

const orNull = (value) => (value === undefined || value === '' ? null : value);

export const versionToRow = (v) => ({
  id: v.id,
  project_id: v.projectId,
  flow_id: v.flowId,
  flow_code: v.flowCode,
  kind: v.kind,
  version_number: v.versionNumber,
  status: v.status,
  name: v.name,
  objective: v.objective || '',
  module: v.module || 'General',
  trigger_event: v.triggerEvent || '',
  expected_outcome: v.expectedOutcome || '',
  owner_actor_id: orNull(v.ownerActorId),
  flow_status: v.flowStatus,
  implements_flow_id: orNull(v.implementsFlowId),
  linked_story_ids: v.linkedStoryIds || [],
  steps: v.steps || [],
  analysis_id: orNull(v.analysisId),
  change_summary: v.changeSummary || '',
  author: orNull(v.author)
});
