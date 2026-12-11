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

export const isImportedFromFormalia = (flow, sessionId) => flow?.id === formaliaFlowId(sessionId);

export const formaliaSessionName = (session) =>
  String(
    session?.canvas_title ||
      session?.process_name ||
      session?.process_graph?.business_context?.process_name ||
      ''
  ).trim();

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
  const byName = flows.find((flow) => normalizeName(flow?.name) === title);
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

function describeStep(step, actor, matchedActor) {
  const lines = [];
  if (actor && !matchedActor) lines.push(`Rol en Formalia: ${actor.name}`);
  if (step.channel) lines.push(`Canal actual: ${CHANNEL_LABELS[step.channel] || step.channel}`);
  if (step.artifacts?.length) lines.push(`Documentos: ${step.artifacts.join(', ')}`);
  if (step.is_manual_bottleneck) lines.push('Cuello de botella manual.');
  if (step.automation_opportunity) lines.push(`Oportunidad de automatizar: ${step.automation_opportunity}`);
  return lines.join('\n');
}

/**
 * Convierte un lienzo de Formalia (carriles por rol, pasos y transiciones) en un proceso de negocio (PN) del
 * modelo único de Procesos y Flujos. Los roles se enlazan con los actores del proyecto por nombre.
 */
export function formaliaSessionToFlow(session, { projectId, flows = [], actors = [], author = null } = {}) {
  const graph = session?.process_graph || {};
  const sourceSteps = Array.isArray(graph.steps) ? graph.steps : [];
  if (!session?.session_id || sourceSteps.length === 0) return null;

  const formaliaActors = new Map((graph.actors || []).map((a) => [a.id, a]));
  const projectActorsByName = new Map(actors.map((a) => [normalizeName(a.name || a.title), a]));
  const transitions = (graph.transitions || []).filter((t) => t?.from && t?.to);
  const stepIds = new Set(sourceSteps.map((s) => s.id));
  const outgoing = (id) => transitions.filter((t) => t.from === id && stepIds.has(t.to));

  const steps = sourceSteps.map((s) => {
    const actor = formaliaActors.get(s.actor_id) || null;
    const matchedActor = actor ? projectActorsByName.get(normalizeName(actor.name)) : null;
    const type = stepTypeFor(s, actor, outgoing(s.id).length);
    return {
      id: String(s.id),
      type,
      label: String(s.label || '').trim(),
      description: describeStep(s, actor, matchedActor),
      actorId: matchedActor ? String(matchedActor.id) : null,
      next: type === 'end' ? [] : outgoing(s.id).map((t) => ({ to: String(t.to), label: String(t.condition || '') }))
    };
  });

  // Los lienzos de Formalia suelen omitir disparador o cierre explícitos; el modelo de flujos los exige.
  if (!steps.some((s) => s.type === 'start')) {
    const targets = new Set(transitions.map((t) => String(t.to)));
    const entry = steps.find((s) => !targets.has(s.id)) || steps[0];
    steps.unshift({ id: `${formaliaFlowId(session.session_id)}-START`, type: 'start', label: 'Inicio', next: [{ to: entry.id, label: '' }] });
  }
  if (!steps.some((s) => s.type === 'end')) {
    const endId = `${formaliaFlowId(session.session_id)}-END`;
    steps.forEach((s) => {
      if (s.next.length === 0) s.next = [{ to: endId, label: '' }];
    });
    steps.push({ id: endId, type: 'end', label: 'Fin', next: [] });
  }

  const id = formaliaFlowId(session.session_id);
  const existing = flows.find((f) => f.id === id);
  const context = graph.business_context || {};
  const name = formaliaSessionName(session) || 'Proceso importado de Formalia';

  return normalizeFlow({
    id,
    projectId,
    kind: 'business',
    code: existing?.code || nextCode(FLOW_KINDS.business.codePrefix, flows.filter((f) => f.kind === 'business')),
    name,
    objective: context.company_name ? `Proceso de ${context.company_name} mapeado en Formalia.` : 'Proceso mapeado en Formalia.',
    module: existing?.module || 'General',
    triggerEvent: steps.find((s) => s.type === 'start')?.label || '',
    expectedOutcome: steps.find((s) => s.type === 'end')?.label || '',
    status: existing?.status || 'draft',
    linkedStoryIds: existing?.linkedStoryIds || [],
    author: existing?.author || author,
    createdAt: existing?.createdAt || null,
    steps
  });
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
