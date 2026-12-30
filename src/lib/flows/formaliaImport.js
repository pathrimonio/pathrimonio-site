import { FLOW_KINDS, nextCode, normalizeFlow } from './flowModel.js';
import { excludeSubprocessCanvases } from '../formalia/subprocessLinks.js';

const CHANNEL_LABELS = {
  whatsapp: 'WhatsApp',
  excel_manual: 'Excel manual',
  cuaderno_papel: 'Cuaderno / papel',
  correo: 'Correo',
  llamada: 'Llamada',
  sistema_externo: 'Sistema externo',
  presencial: 'Presencial',
  web_portal: 'Portal web',
  app_movil: 'App móvil'
};

const normalizeName = (value) =>
  String(value || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

/** El id del flujo deriva de la sesión para que importar dos veces el mismo lienzo actualice en vez de duplicar. */
export const formaliaFlowId = (sessionId) => `FLOW-FRM-${String(sessionId).replace(/[^A-Za-z0-9_-]/g, '')}`.toUpperCase();

export const formaliaRulePrefix = (sessionId) => formaliaFlowId(sessionId).replace(/^FLOW-/, 'RULE-') + '-';

export const isImportedFromFormalia = (flow, sessionId) => flow?.id === formaliaFlowId(sessionId);

const GENERIC_TITLE = /^(lienzo principal|operaci[oó]n por mapear|proceso principal de operaci[oó]n)$/i;

/** «Lienzo principal» es el título por defecto: si el proceso ya tiene nombre propio, ese es el que se registra. */
export const formaliaSessionName = (session) => {
  const candidates = [session?.canvas_title, session?.process_name, session?.process_graph?.business_context?.process_name]
    .map((value) => String(value || '').trim())
    .filter(Boolean);
  return candidates.find((value) => !GENERIC_TITLE.test(value)) || candidates[0] || '';
};

/**
 * Un lienzo puede estar ya en Procesos y Flujos por importación directa (mismo id) o porque alguien
 * modeló el mismo proceso/flujo de software a mano con el mismo nombre. En ese segundo caso no hay
 * que volver a ofrecerlo como pendiente ni crear un duplicado.
 */
export function findFormaliaFlowRepresentation(session, flows = []) {
  const exactId = formaliaFlowId(session?.session_id);
  const exact = flows.find((flow) => flow?.id === exactId);
  if (exact) return { flow: exact, exact: true };

  const title = normalizeName(formaliaSessionName(session));
  if (!title) return null;
  // Dos lienzos distintos pueden compartir título: el registro de otro lienzo no representa a este.
  const byName = flows.find((flow) => !String(flow?.id || '').startsWith('FLOW-FRM-') && normalizeName(flow?.name) === title);
  return byName ? { flow: byName, exact: false } : null;
}

function stepTypeFor(step, actor, outgoingCount) {
  switch (step.step_type) {
    case 'TRIGGER':
      return 'start';
    case 'END':
      return 'end';
    case 'GATEWAY_OR_APPROVAL':
      return outgoingCount >= 2 ? 'decision' : 'task';
    case 'NOTIFICATION':
      return 'system';
    default:
      return actor?.type === 'AUTOMATED_SYSTEM' ? 'system' : 'task';
  }
}

// Cada línea que escribe Formalia lleva un prefijo conocido: así, al actualizar, lo que alguien escribió a mano
// en la descripción se distingue y se conserva.
const MACHINE_LINE = /^(Rol en Formalia: |Canal actual: |Documentos: |Cuello de botella manual\.|Oportunidad de automatizar: |Detalle: |Reglas: |Excepciones: |Sistemas: |Datos: |Tiempo: |El software debe: |Subproceso: |Nota: |Paso del proceso: )/;

const listLine = (prefix, items) => (items?.length ? [`${prefix}: ${items.join(' · ')}`] : []);

function describeStep(step, actor, matchedActor, notes = []) {
  const lines = [];
  if (actor && !matchedActor) lines.push(`Rol en Formalia: ${actor.name}`);
  if (step.subprocess) lines.push(`Subproceso: ${step.subprocess}`);
  if (step.description) lines.push(`Detalle: ${step.description}`);
  if (step.channel) lines.push(`Canal actual: ${CHANNEL_LABELS[step.channel] || step.channel}`);
  lines.push(
    ...listLine('Sistemas', step.systems),
    ...listLine('Datos', step.data_fields),
    ...listLine('Documentos', step.artifacts),
    ...listLine('Reglas', step.business_rules),
    ...listLine('Excepciones', step.exceptions)
  );
  if (step.duration) lines.push(`Tiempo: ${step.duration}`);
  if (step.is_manual_bottleneck) lines.push('Cuello de botella manual.');
  if (step.automation_opportunity) lines.push(`Oportunidad de automatizar: ${step.automation_opportunity}`);
  if (step.system_action) lines.push(`El software debe: ${step.system_action}`);
  notes.forEach((note) => lines.push(`Nota: ${note.text}`));
  return lines.join('\n');
}

function handWrittenLines(description) {
  return String(description || '')
    .split('\n')
    .filter((line) => line.trim() && !MACHINE_LINE.test(line));
}

const DEFAULT_OBJECTIVE = /mapeado en Formalia\.$/;

function withStartAndEnd(steps, flowId) {
  if (!steps.some((s) => s.type === 'start')) {
    const targets = new Set(steps.flatMap((s) => s.next.map((edge) => edge.to)));
    const entry = steps.find((s) => !targets.has(s.id)) || steps[0];
    steps.unshift({ id: `${flowId}-START`, type: 'start', label: 'Inicio', next: [{ to: entry.id, label: '' }] });
  }
  if (!steps.some((s) => s.type === 'end')) {
    const endId = `${flowId}-END`;
    steps.forEach((s) => {
      if (s.next.length === 0) s.next = [{ to: endId, label: '' }];
    });
    steps.push({ id: endId, type: 'end', label: 'Fin', next: [] });
  }
  return steps;
}

function canvasHistory(session) {
  return [session?.process_graph, ...(session?.versions || []).map((v) => v?.process_graph)].filter(Boolean);
}

/**
 * Trae el registro anterior al nuevo: el lienzo manda en pasos y conexiones, pero se conservan los enlaces a
 * interfaces, tablas, reglas y actores, los textos corregidos a mano y los pasos que alguien agregó en el editor.
 * «Editado a mano» = un texto que nunca salió de ninguna versión del lienzo.
 */
function mergeWithExisting(flow, existing, { stepIds, labels, objectives, rulePrefix }) {
  if (!existing) return flow;
  const previous = new Map((existing.steps || []).map((s) => [String(s.id), s]));
  const ownIds = new Set(flow.steps.map((s) => s.id));
  const extra = (existing.steps || []).filter(
    (s) => !ownIds.has(String(s.id)) && !stepIds.has(String(s.id)) && !String(s.id).startsWith(`${flow.id}-`)
  );
  const extraIds = new Set(extra.map((s) => String(s.id)));
  const allIds = new Set([...ownIds, ...extraIds]);

  const steps = flow.steps.map((step) => {
    const old = previous.get(step.id);
    if (!old) return step;
    const editedLabel = old.label && !labels.has(normalizeName(old.label));
    const manualLines = handWrittenLines(old.description);
    return {
      ...step,
      label: editedLabel ? old.label : step.label,
      description: [step.description, ...manualLines].filter(Boolean).join('\n'),
      actorId: step.actorId || old.actorId || null,
      interfaceId: old.interfaceId || null,
      dataModelIds: old.dataModelIds || [],
      ruleIds: [...new Set([...(old.ruleIds || []).filter((ruleId) => !String(ruleId).startsWith(rulePrefix)), ...(step.ruleIds || [])])],
      next: [...step.next, ...(old.next || []).filter((edge) => extraIds.has(String(edge.to)))]
    };
  });

  const editedObjective =
    existing.objective && !DEFAULT_OBJECTIVE.test(existing.objective) && !objectives.has(normalizeName(existing.objective));
  return {
    ...flow,
    code: existing.code || flow.code,
    status: existing.status === 'obsolete' && flow.kind === 'software' ? 'draft' : existing.status || flow.status,
    module: existing.module && existing.module !== 'General' ? existing.module : flow.module,
    ownerActorId: existing.ownerActorId || null,
    linkedStoryIds: existing.linkedStoryIds || [],
    author: existing.author || flow.author,
    version: existing.version,
    createdAt: existing.createdAt || null,
    objective: editedObjective ? existing.objective : flow.objective,
    steps: [
      ...steps,
      ...extra.map((s) => ({ ...s, next: (s.next || []).filter((edge) => allIds.has(String(edge.to))) }))
    ]
  };
}

const requirementLines = (notes, stepIds) =>
  notes.filter((n) => n.kind === 'requisito' && (!n.step_id || !stepIds.has(n.step_id))).map((n) => `Requisito: ${n.text}`);

/**
 * Convierte un lienzo de Formalia (carriles por rol, pasos y transiciones) en un proceso de negocio (PN) del
 * modelo único de Procesos y Flujos. Los roles se enlazan con los actores del proyecto por nombre.
 */
export function formaliaSessionToFlow(session, { projectId, flows = [], actors = [], author = null, ruleIdsByStep = new Map() } = {}) {
  const graph = session?.process_graph || {};
  const sourceSteps = Array.isArray(graph.steps) ? graph.steps : [];
  if (!session?.session_id || sourceSteps.length === 0) return null;

  const formaliaActors = new Map((graph.actors || []).map((a) => [a.id, a]));
  const projectActorsByName = new Map(actors.map((a) => [normalizeName(a.name || a.title), a]));
  const transitions = (graph.transitions || []).filter((t) => t?.from && t?.to);
  const sourceIds = new Set(sourceSteps.map((s) => s.id));
  const outgoing = (stepId) => transitions.filter((t) => t.from === stepId && sourceIds.has(t.to));
  const notes = Array.isArray(graph.notes) ? graph.notes : [];
  const id = formaliaFlowId(session.session_id);

  const steps = withStartAndEnd(
    sourceSteps.map((s) => {
      const actor = formaliaActors.get(s.actor_id) || null;
      const matchedActor = actor ? projectActorsByName.get(normalizeName(actor.name)) : null;
      const type = stepTypeFor(s, actor, outgoing(s.id).length);
      return {
        id: String(s.id),
        type,
        label: String(s.label || '').trim(),
        description: describeStep(s, actor, matchedActor, notes.filter((n) => n.step_id === s.id)),
        actorId: matchedActor ? String(matchedActor.id) : null,
        ruleIds: ruleIdsByStep.get(String(s.id)) || [],
        next: type === 'end' ? [] : outgoing(s.id).map((t) => ({ to: String(t.to), label: String(t.condition || '') }))
      };
    }),
    id
  );

  const context = graph.business_context || {};
  const generalNotes = notes.filter((n) => n.kind !== 'requisito' && (!n.step_id || !sourceIds.has(n.step_id))).map((n) => n.text);
  // Los requisitos son del software: si el lienzo no tiene pasos de sistema no hay FS donde guardarlos.
  const requirements = sourceSteps.some((s) => isSoftwareStep(s, formaliaActors.get(s.actor_id))) ? [] : requirementLines(notes, sourceIds);
  const base = context.objective || (context.company_name ? `Proceso de ${context.company_name} mapeado en Formalia.` : 'Proceso mapeado en Formalia.');
  const parentTitle = graph.parent_link?.parent_title;
  const objectiveOf = (text) =>
    [parentTitle ? `Subproceso de «${parentTitle}».` : '', text, generalNotes.length ? `Notas: ${generalNotes.join(' · ')}` : '', ...requirements]
      .filter(Boolean)
      .join('\n');
  const history = canvasHistory(session);

  const flow = {
    id,
    projectId,
    kind: 'business',
    code: nextCode(FLOW_KINDS.business.codePrefix, flows.filter((f) => f.kind === 'business')),
    name: formaliaSessionName(session) || 'Proceso importado de Formalia',
    objective: objectiveOf(base),
    module: parentTitle || 'General',
    triggerEvent: context.trigger_event || steps.find((s) => s.type === 'start')?.label || '',
    expectedOutcome: context.expected_outcome || steps.find((s) => s.type === 'end')?.label || '',
    status: 'draft',
    author,
    steps
  };
  return normalizeFlow(
    mergeWithExisting(flow, flows.find((f) => f.id === id), {
      rulePrefix: formaliaRulePrefix(session.session_id),
      stepIds: new Set(history.flatMap((g) => (g.steps || []).map((s) => String(s.id)))),
      labels: new Set([...history.flatMap((g) => (g.steps || []).map((s) => normalizeName(s.label))), 'inicio', 'fin']),
      // Las notas y requisitos se añaden al objetivo: si los trae, salió de Formalia, no de una persona.
      objectives: {
        has: (value) => /(^|\s)(notas|requisito): |^subproceso de «/.test(value) || history.some((g) => normalizeName(g.business_context?.objective) === value)
      }
    })
  );
}

export const formaliaSoftwareFlowId = (sessionId) => `${formaliaFlowId(sessionId)}-FS`;

const DIGITAL_CHANNELS = new Set(['sistema_externo', 'web_portal', 'app_movil']);

const softwareLabel = (step) => {
  const text = String(step.system_action || step.automation_opportunity || step.label || '').trim();
  return text.length > 90 ? `${text.slice(0, 87).trimEnd()}…` : text;
};

/** Un paso entra al flujo de software si el sistema hace algo en él; lo puramente físico se queda en el PN. */
export function isSoftwareStep(step, actor) {
  if (step.step_type === 'SUBPROCESS') return false;
  return Boolean(
    step.system_action || step.automation_opportunity || actor?.type === 'AUTOMATED_SYSTEM' || DIGITAL_CHANNELS.has(step.channel)
  );
}

function describeSoftwareStep(step, actor, notes) {
  const lines = [`Paso del proceso: ${step.label}`];
  if (actor) lines.push(`Rol en Formalia: ${actor.name}`);
  if (step.system_action) lines.push(`El software debe: ${step.system_action}`);
  if (step.description) lines.push(`Detalle: ${step.description}`);
  lines.push(
    ...listLine('Sistemas', step.systems),
    ...listLine('Datos', step.data_fields),
    ...listLine('Documentos', step.artifacts),
    ...listLine('Reglas', step.business_rules),
    ...listLine('Excepciones', step.exceptions)
  );
  if (step.duration) lines.push(`Tiempo: ${step.duration}`);
  notes.forEach((note) => lines.push(`Nota: ${note.text}`));
  return lines.join('\n');
}

/**
 * Flujo de software (FS) que implementa el PN del lienzo: solo los pasos donde interviene el sistema, más las
 * decisiones que los conectan. Los pasos físicos se saltan y sus condiciones pasan a la conexión resultante.
 */
export function formaliaSessionToSoftwareFlow(session, { projectId, flows = [], actors = [], author = null, ruleIdsByStep = new Map() } = {}) {
  const graph = session?.process_graph || {};
  const sourceSteps = Array.isArray(graph.steps) ? graph.steps : [];
  if (!session?.session_id) return null;
  const formaliaActors = new Map((graph.actors || []).map((a) => [a.id, a]));
  const projectActorsByName = new Map(actors.map((a) => [normalizeName(a.name || a.title), a]));
  const byId = new Map(sourceSteps.map((s) => [s.id, s]));
  const outgoing = (stepId) => (graph.transitions || []).filter((t) => t.from === stepId && byId.has(t.to));
  if (!sourceSteps.some((s) => isSoftwareStep(s, formaliaActors.get(s.actor_id)))) return null;

  const kept = new Set(
    sourceSteps
      .filter((s) => isSoftwareStep(s, formaliaActors.get(s.actor_id)) || (s.step_type === 'GATEWAY_OR_APPROVAL' && outgoing(s.id).length >= 2))
      .map((s) => s.id)
  );
  const id = formaliaSoftwareFlowId(session.session_id);
  const startId = `${id}-START`;
  const endId = `${id}-END`;

  const nextKept = (stepId) => {
    const found = new Map();
    const walk = (from, conditions, seen) => {
      const edges = outgoing(from);
      if (edges.length === 0) found.set(`${endId}|${conditions.join(' · ')}`, { to: endId, label: conditions.join(' · ') });
      for (const edge of edges) {
        const path = edge.condition ? [...conditions, edge.condition] : conditions;
        if (kept.has(edge.to)) found.set(`${edge.to}|${path.join(' · ')}`, { to: String(edge.to), label: path.join(' · ') });
        else if (!seen.has(edge.to)) walk(edge.to, path, new Set([...seen, edge.to]));
      }
    };
    walk(stepId, [], new Set([stepId]));
    return [...found.values()];
  };

  const notes = Array.isArray(graph.notes) ? graph.notes : [];
  const softwareSteps = sourceSteps.filter((s) => kept.has(s.id)).map((s) => {
    const actor = formaliaActors.get(s.actor_id) || null;
    const matchedActor = actor ? projectActorsByName.get(normalizeName(actor.name)) : null;
    const next = nextKept(s.id);
    return {
      id: String(s.id),
      type: s.step_type === 'GATEWAY_OR_APPROVAL' && next.length >= 2 ? 'decision' : 'system',
      label: softwareLabel(s),
      description: describeSoftwareStep(s, actor, notes.filter((n) => n.step_id === s.id)),
      actorId: matchedActor ? String(matchedActor.id) : null,
      ruleIds: ruleIdsByStep.get(String(s.id)) || [],
      next
    };
  });
  const targets = new Set(softwareSteps.flatMap((s) => s.next.map((edge) => edge.to)));
  const entries = softwareSteps.filter((s) => !targets.has(s.id));
  const steps = [
    {
      id: startId,
      type: 'start',
      label: 'Inicio',
      next: (entries.length ? entries : softwareSteps.slice(0, 1)).map((s) => ({ to: s.id, label: '' }))
    },
    ...softwareSteps,
    { id: endId, type: 'end', label: 'Fin', next: [] }
  ];

  const name = formaliaSessionName(session) || 'Proceso de Formalia';
  const apis = graph.engineering_artifacts?.external_apis_needed || [];
  const entities = graph.engineering_artifacts?.detected_entities || [];
  const history = canvasHistory(session);
  const flow = {
    id,
    projectId,
    kind: 'software',
    code: nextCode(FLOW_KINDS.software.codePrefix, flows.filter((f) => f.kind === 'software')),
    name: `${name} (software)`,
    objective: [
      `Implementa el proceso «${name}» mapeado en Formalia.`,
      entities.length ? `Entidades: ${entities.join(', ')}.` : '',
      apis.length ? `Integraciones: ${apis.join(', ')}.` : '',
      ...requirementLines(notes, kept)
    ]
      .filter(Boolean)
      .join('\n'),
    module: graph.parent_link?.parent_title || 'General',
    triggerEvent: graph.business_context?.trigger_event || '',
    expectedOutcome: graph.business_context?.expected_outcome || '',
    status: 'draft',
    implementsFlowId: formaliaFlowId(session.session_id),
    author,
    steps
  };
  return normalizeFlow(
    mergeWithExisting(flow, flows.find((f) => f.id === id), {
      rulePrefix: formaliaRulePrefix(session.session_id),
      stepIds: new Set(history.flatMap((g) => (g.steps || []).map((s) => String(s.id)))),
      labels: new Set([...history.flatMap((g) => (g.steps || []).map((s) => normalizeName(softwareLabel(s)))), 'inicio', 'fin']),
      objectives: { has: (value) => value.startsWith('implementa el proceso «') }
    })
  );
}

const ownedBy = (session, user) => {
  if (!user) return false;
  const email = String(user.email || '').trim().toLowerCase();
  return Boolean((user.id && session.user_id === user.id) || (email && String(session.user_email || '').trim().toLowerCase() === email));
};

/**
 * Lienzos de Formalia que se pueden traer al proyecto activo. Con un proyecto concreto solo entran los
 * asignados a ese proyecto: los que no tienen proyecto se ven en «Todos los Proyectos», nunca mezclados
 * en el proyecto de otro. En «Todos» también entran los propios sin proyecto.
 */
export function importableFormaliaSessions(sessions = [], projectId, currentUser = null) {
  return excludeSubprocessCanvases(sessions, sessions).filter((s) => {
    if (!s?.session_id || (s.process_graph?.steps || []).length === 0) return false;
    if (projectId && projectId !== 'all') return String(s.project_id || '') === String(projectId);
    return Boolean(s.project_id) || ownedBy(s, currentUser);
  });
}
