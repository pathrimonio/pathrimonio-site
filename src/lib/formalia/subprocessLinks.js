import { extractWorkspaceMeta } from './schema.js';

export const SUBPROCESS_STEP_TYPE = 'SUBPROCESS';

// Presupuesto para el bloque de contexto relacionado: ~2400 caracteres ≈ 600 tokens,
// suficiente para orientar al agente sin desplazar el grafo del lienzo actual.
export const RELATED_CONTEXT_MAX_CHARS = 2400;
const MAX_STEPS_PER_CANVAS = 8;
const MAX_ACTORS_PER_CANVAS = 6;
const MAX_CHILDREN = 6;
const MAX_LABEL_CHARS = 90;

export const LINK_ERRORS = {
  self: 'Un lienzo no puede ser subproceso de sí mismo.',
  missing: 'El lienzo elegido ya no existe.',
  other_workspace: 'Solo se pueden vincular lienzos del mismo espacio de trabajo.',
  already_linked: 'Ese lienzo ya es subproceso de este lienzo.',
  has_parent: 'Ese lienzo ya es subproceso de otro lienzo; desvincúlalo primero.',
  cycle: 'Vincularlo crearía un ciclo: ese lienzo ya contiene (directa o indirectamente) al lienzo actual.',
  no_lane: 'Agrega al menos un rol al lienzo para ubicar el subproceso en su carril.'
};

function graphOf(session) {
  return session?.process_graph || session || {};
}

export function canvasTitleOf(session) {
  if (!session) return 'Lienzo';
  return extractWorkspaceMeta(session).canvas_title || 'Lienzo';
}

export function isSubprocessStep(step) {
  return Boolean(step && step.step_type === SUBPROCESS_STEP_TYPE && step.linked_session_id);
}

export function getLinkedChildIds(sessionOrGraph) {
  const steps = graphOf(sessionOrGraph).steps || [];
  return [...new Set(steps.filter(isSubprocessStep).map((s) => String(s.linked_session_id)))];
}

export function toSessionMap(sessions = []) {
  const map = new Map();
  sessions.forEach((s) => {
    if (s && s.session_id) map.set(s.session_id, s);
  });
  return map;
}

/**
 * El padre válido es el lienzo que hoy contiene un nodo SUBPROCESS apuntando al hijo.
 * parent_link en el hijo es solo una pista: si el padre borró el nodo, el vínculo ya no existe.
 */
export function resolveParentSession(childSessionId, sessionsById) {
  for (const candidate of sessionsById.values()) {
    if (candidate.session_id === childSessionId) continue;
    if (getLinkedChildIds(candidate).includes(childSessionId)) return candidate;
  }
  return null;
}

/**
 * IDs que ya viven como subproceso dentro de otro lienzo. Se calcula sobre todos los
 * lienzos disponibles para que un hijo no reaparezca como raíz aunque su padre quede
 * fuera del alcance del proyecto activo.
 */
export function collectSubprocessIds(sessions = []) {
  const ids = new Set();
  sessions.forEach((session) => {
    getLinkedChildIds(session).forEach((id) => ids.add(String(id)));
  });
  return ids;
}

/** Deja solo los lienzos raíz: los que no son subproceso de ningún otro lienzo. */
export function excludeSubprocessCanvases(sessions = [], allSessions = sessions) {
  const childIds = collectSubprocessIds(allSessions);
  return sessions.filter((s) => s?.session_id && !childIds.has(String(s.session_id)));
}

function collectDescendants(rootId, sessionsById) {
  const seen = new Set();
  const stack = [rootId];
  while (stack.length > 0) {
    const current = stack.pop();
    const session = sessionsById.get(current);
    if (!session) continue;
    for (const childId of getLinkedChildIds(session)) {
      if (seen.has(childId)) continue;
      seen.add(childId);
      stack.push(childId);
    }
  }
  return seen;
}

export function wouldCreateCycle(parentId, childId, sessionsById) {
  if (parentId === childId) return true;
  return collectDescendants(childId, sessionsById).has(parentId);
}

function shareWorkspace(a, b) {
  const metaA = extractWorkspaceMeta(a);
  const metaB = extractWorkspaceMeta(b);
  if (metaA.project_id && metaA.project_id === metaB.project_id) return true;
  return metaA.workspace_id === metaB.workspace_id;
}

/** Devuelve null si el vínculo es válido o el código de error de LINK_ERRORS. */
export function validateSubprocessLink({ parentSession, childSessionId, sessions = [] }) {
  const sessionsById = toSessionMap([...sessions, parentSession]);
  const parentId = parentSession?.session_id;
  if (!parentId || !childSessionId) return 'missing';
  if (parentId === childSessionId) return 'self';
  const child = sessionsById.get(childSessionId);
  if (!child) return 'missing';
  if (!shareWorkspace(child, parentSession)) return 'other_workspace';
  if (getLinkedChildIds(parentSession).includes(childSessionId)) return 'already_linked';
  const currentParent = resolveParentSession(childSessionId, sessionsById);
  if (currentParent && currentParent.session_id !== parentId) return 'has_parent';
  if (wouldCreateCycle(parentId, childSessionId, sessionsById)) return 'cycle';
  if ((graphOf(parentSession).actors || []).length === 0) return 'no_lane';
  return null;
}

export function listLinkableCanvases({ currentSession, sessions = [] }) {
  return sessions
    .filter((s) => s && s.session_id && s.session_id !== currentSession?.session_id)
    .map((s) => {
      const reason = validateSubprocessLink({
        parentSession: currentSession,
        childSessionId: s.session_id,
        sessions
      });
      return { session_id: s.session_id, title: canvasTitleOf(s), blocked_reason: reason === 'no_lane' ? null : reason };
    })
    .filter((entry) => entry.blocked_reason !== 'other_workspace' && entry.blocked_reason !== 'already_linked');
}

/** Patches para el lienzo padre: un nodo SUBPROCESS en el carril elegido que apunta al hijo. */
export function buildLinkSubprocessPatches({ parentSession, childSession, actorId, insertAfter = null }) {
  const graph = graphOf(parentSession);
  const actors = graph.actors || [];
  const laneId = actors.some((a) => a.id === actorId) ? actorId : actors[0]?.id;
  const stepId = `stp_sub_${String(childSession.session_id).replace(/[^A-Za-z0-9]/g, '').toLowerCase()}`;
  const steps = graph.steps || [];
  const afterId = insertAfter && steps.some((s) => s.id === insertAfter) ? insertAfter : steps[steps.length - 1]?.id || null;
  const patches = [
    {
      op: 'add_step',
      step: {
        id: stepId,
        actor_id: laneId,
        label: canvasTitleOf(childSession),
        step_type: SUBPROCESS_STEP_TYPE,
        channel: 'sistema_externo',
        linked_session_id: childSession.session_id,
        artifacts: [],
        is_manual_bottleneck: false
      },
      ...(afterId ? { insert_after: afterId } : {})
    }
  ];
  if (afterId) patches.push({ op: 'add_edge', from: afterId, to: stepId, condition: null });
  return { stepId, patches };
}

export function buildUnlinkSubprocessPatches(parentSession, childSessionId) {
  return (graphOf(parentSession).steps || [])
    .filter((s) => isSubprocessStep(s) && s.linked_session_id === childSessionId)
    .map((s) => ({ op: 'remove_step', id: s.id }));
}

export function withParentLink(childSession, parentSession, anchorStepId = null) {
  const graph = graphOf(childSession);
  return {
    ...childSession,
    process_graph: {
      ...graph,
      parent_link: parentSession
        ? {
            parent_session_id: parentSession.session_id,
            parent_title: canvasTitleOf(parentSession),
            anchor_step_id: anchorStepId,
            linked_at: new Date().toISOString()
          }
        : null
    },
    updated_at: new Date().toISOString()
  };
}

function clip(text, max = MAX_LABEL_CHARS) {
  const clean = String(text ?? '')
    .replace(/[\u0000-\u001F\u007F]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
}

function summarizeCanvas(session, { anchorStepId = null } = {}) {
  const graph = graphOf(session);
  const steps = graph.steps || [];
  const actors = graph.actors || [];
  const actorName = new Map(actors.map((a) => [a.id, a.name]));
  const anchor = anchorStepId ? steps.find((s) => s.id === anchorStepId) : null;
  return {
    session_id: session.session_id,
    title: clip(canvasTitleOf(session)),
    process_name: clip(graph.business_context?.process_name || ''),
    actors: actors.slice(0, MAX_ACTORS_PER_CANVAS).map((a) => clip(a.name, 40)),
    steps: steps.slice(0, MAX_STEPS_PER_CANVAS).map((s) => {
      const lane = actorName.get(s.actor_id);
      const kind = s.step_type === SUBPROCESS_STEP_TYPE ? ' [subproceso]' : '';
      return clip(`${lane ? `${lane}: ` : ''}${s.label}${kind}`);
    }),
    steps_count: steps.length,
    ...(anchor ? { anchor_label: clip(anchor.label) } : {})
  };
}

/**
 * Resumen estructurado del padre y de los subprocesos directos del lienzo actual.
 * Solo usa lienzos presentes en `sessions`; los vínculos a lienzos borrados se marcan como no disponibles.
 */
export function buildRelatedProcessSummary({ session, sessions = [] }) {
  if (!session?.session_id) return null;
  const sessionsById = toSessionMap([...sessions, session]);
  const parent = resolveParentSession(session.session_id, sessionsById);
  const anchorInParent = parent
    ? (graphOf(parent).steps || []).find((s) => isSubprocessStep(s) && s.linked_session_id === session.session_id)
    : null;

  const childIds = getLinkedChildIds(session);
  const children = childIds.slice(0, MAX_CHILDREN).map((id) => {
    const child = sessionsById.get(id);
    if (!child) return { session_id: id, title: 'Lienzo no disponible', missing: true };
    return summarizeCanvas(child);
  });

  if (!parent && children.length === 0) return null;
  return {
    parent: parent ? summarizeCanvas(parent, { anchorStepId: anchorInParent?.id || null }) : null,
    children,
    omitted_children: Math.max(0, childIds.length - MAX_CHILDREN)
  };
}

function formatCanvasLines(entry, heading) {
  const lines = [`${heading}: «${clip(entry.title)}»${entry.process_name ? ` (proceso: ${clip(entry.process_name)})` : ''}`];
  if (entry.missing) {
    lines.push('  - El lienzo vinculado ya no está disponible.');
    return lines;
  }
  if (entry.anchor_label) lines.push(`  - Este lienzo aparece ahí como el nodo «${clip(entry.anchor_label)}».`);
  const actors = Array.isArray(entry.actors) ? entry.actors.slice(0, MAX_ACTORS_PER_CANVAS).map((a) => clip(a, 40)) : [];
  if (actors.length > 0) lines.push(`  - Roles: ${actors.join(', ')}`);
  const steps = Array.isArray(entry.steps) ? entry.steps.slice(0, MAX_STEPS_PER_CANVAS) : [];
  steps.forEach((s, i) => lines.push(`  ${i + 1}. ${clip(s)}`));
  const total = Number(entry.steps_count) || steps.length;
  if (total > steps.length) lines.push(`  … y ${total - steps.length} pasos más.`);
  return lines;
}

/**
 * Texto para el prompt del agente. Acepta datos del cliente, así que vuelve a recortar cada campo
 * y corta el bloque completo en `maxChars`.
 */
export function formatRelatedProcessContext(summary, { maxChars = RELATED_CONTEXT_MAX_CHARS } = {}) {
  if (!summary || typeof summary !== 'object') return '';
  const parent = summary.parent && typeof summary.parent === 'object' ? summary.parent : null;
  const children = Array.isArray(summary.children) ? summary.children.filter((c) => c && typeof c === 'object') : [];
  if (!parent && children.length === 0) return '';

  const lines = [];
  if (parent) lines.push(...formatCanvasLines(parent, 'Proceso padre'));
  children.slice(0, MAX_CHILDREN).forEach((child) => lines.push(...formatCanvasLines(child, 'Subproceso vinculado')));
  const omitted = Number(summary.omitted_children) || Math.max(0, children.length - MAX_CHILDREN);
  if (omitted > 0) lines.push(`(+${omitted} subprocesos vinculados más)`);

  let text = lines.join('\n');
  if (text.length > maxChars) text = `${text.slice(0, maxChars - 1)}…`;
  return text;
}
