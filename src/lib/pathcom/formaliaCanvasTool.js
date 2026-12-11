import { isPathcomStaffRole } from './rbacPolicy.js';
import {
  LINK_ERRORS,
  buildLinkSubprocessPatches,
  buildRelatedProcessSummary,
  canvasTitleOf,
  excludeSubprocessCanvases,
  getLinkedChildIds,
  isSubprocessStep,
  resolveParentSession,
  toSessionMap,
  validateSubprocessLink,
  withParentLink
} from '../formalia/subprocessLinks.js';
import { applyGraphPatches } from '../formalia/schema.js';

const TOOL = 'formalia_canvas_tool';
const ALL_PROJECTS = 'all';
const MAX_LISTED = 40;
const MAX_STEPS_ANALYZED = 40;
const MAX_GROUPS = 10;
const MAX_LINKS_PER_CALL = 60;

const lower = (v) => String(v || '').trim().toLowerCase();

export function isAllProjectsScope(scopeProjectId) {
  return !scopeProjectId || scopeProjectId === ALL_PROJECTS;
}

export function canvasProjectId(session) {
  const graphMeta = session?.process_graph?.workspace_meta || {};
  const explicit = session?.project_id ?? graphMeta.project_id ?? null;
  if (explicit) return String(explicit);
  const wsId = String(session?.workspace_id || graphMeta.workspace_id || '');
  return wsId.startsWith('ws_proj_') ? wsId.slice('ws_proj_'.length) : null;
}

function ownsCanvas(session, actor) {
  if (actor?.userId && session?.user_id && session.user_id === actor.userId) return true;
  return Boolean(actor?.userEmail && lower(session?.user_email || session?.owner_email) === lower(actor.userEmail));
}

/**
 * Alcance de lectura: el selector del portal manda. Con un proyecto elegido solo se ven sus lienzos,
 * aunque el modelo pida otro; solo "Todos los Proyectos" abre la lectura cruzada.
 * Además, quien no es staff solo ve sus propios lienzos.
 */
export function scopeCanvases(sessions = [], { actor = null, scopeProjectId = null, requestedProjectId = null } = {}) {
  const staff = isPathcomStaffRole(actor?.roleCode);
  const visible = sessions.filter((s) => s?.session_id && (staff || ownsCanvas(s, actor)));
  if (!isAllProjectsScope(scopeProjectId)) {
    return visible.filter((s) => canvasProjectId(s) === String(scopeProjectId));
  }
  if (requestedProjectId && requestedProjectId !== ALL_PROJECTS) {
    return visible.filter((s) => canvasProjectId(s) === String(requestedProjectId));
  }
  return visible;
}

function summarizeForList(session, sessionsById) {
  const graph = session.process_graph || {};
  const steps = graph.steps || [];
  const parent = resolveParentSession(session.session_id, sessionsById);
  return {
    session_id: session.session_id,
    title: canvasTitleOf(session),
    project_id: canvasProjectId(session),
    workspace_name: session.workspace_name || graph.workspace_meta?.workspace_name || null,
    actors_count: (graph.actors || []).length,
    steps_count: steps.length,
    bottlenecks_count: steps.filter((s) => s.is_manual_bottleneck).length,
    subprocesses: getLinkedChildIds(session).map((id) => {
      const child = sessionsById.get(id);
      return child ? { session_id: id, title: canvasTitleOf(child) } : { session_id: id, title: null, outside_scope: true };
    }),
    parent: parent ? { session_id: parent.session_id, title: canvasTitleOf(parent) } : null,
    updated_at: session.updated_at || null
  };
}

function analyzeCanvas(session, scoped) {
  const graph = session.process_graph || {};
  const actors = graph.actors || [];
  const actorName = new Map(actors.map((a) => [a.id, a.name]));
  const steps = graph.steps || [];
  const transitions = graph.transitions || [];
  const stepIds = new Set(steps.map((s) => s.id));
  const withIncoming = new Set(transitions.map((t) => t.to));
  const withOutgoing = new Set(transitions.map((t) => t.from));
  const related = buildRelatedProcessSummary({ session, sessions: scoped });

  return {
    session_id: session.session_id,
    title: canvasTitleOf(session),
    project_id: canvasProjectId(session),
    process_name: graph.business_context?.process_name || null,
    completeness_score: Number(graph.completeness_score) || 0,
    actors: actors.map((a) => ({ name: a.name, type: a.type, steps: steps.filter((s) => s.actor_id === a.id).length })),
    steps: steps.slice(0, MAX_STEPS_ANALYZED).map((s, i) => ({
      order: i + 1,
      label: s.label,
      actor: actorName.get(s.actor_id) || s.actor_id,
      type: s.step_type,
      channel: s.channel || null,
      ...(isSubprocessStep(s) ? { subprocess_canvas_id: s.linked_session_id } : {}),
      ...(s.is_manual_bottleneck ? { bottleneck: s.automation_opportunity || true } : {})
    })),
    steps_omitted: Math.max(0, steps.length - MAX_STEPS_ANALYZED),
    findings: {
      bottlenecks: steps.filter((s) => s.is_manual_bottleneck).map((s) => s.label),
      roles_without_steps: actors.filter((a) => !steps.some((s) => s.actor_id === a.id)).map((a) => a.name),
      disconnected_steps:
        transitions.length === 0
          ? []
          : steps.filter((s) => !withIncoming.has(s.id) && !withOutgoing.has(s.id)).map((s) => s.label),
      broken_transitions: transitions.filter((t) => !stepIds.has(t.from) || !stepIds.has(t.to)).length,
      missing_subprocesses: (related?.children || []).filter((c) => c.missing).map((c) => c.session_id)
    },
    parent: related?.parent || null,
    subprocesses: (related?.children || []).filter((c) => !c.missing)
  };
}

function findCanvas(scoped, { session_id: sessionId, query } = {}) {
  if (sessionId) return scoped.find((s) => s.session_id === String(sessionId).trim()) || null;
  const q = lower(query);
  if (!q) return null;
  return (
    scoped.find((s) => lower(canvasTitleOf(s)) === q) ||
    scoped.find((s) => lower(canvasTitleOf(s)).includes(q) || lower(s.process_graph?.business_context?.process_name).includes(q)) ||
    null
  );
}

function toIdList(raw) {
  const list = Array.isArray(raw) ? raw : String(raw || '').split(',');
  return [...new Set(list.map((v) => String(v || '').trim()).filter(Boolean))];
}

/** Acepta `groups` o un único grupo en los campos de primer nivel. */
export function normalizeSubprocessGroups(args = {}) {
  const source = Array.isArray(args.groups) && args.groups.length ? args.groups : [args];
  return source
    .slice(0, MAX_GROUPS)
    .map((g) => ({
      parentId: g?.parent_session_id ? String(g.parent_session_id).trim() : null,
      parentQuery: g?.parent_query ? String(g.parent_query).trim() : null,
      childIds: toIdList(g?.child_session_ids),
      actorId: g?.actor_id ? String(g.actor_id) : null
    }))
    .filter((g) => (g.parentId || g.parentQuery) && g.childIds.length);
}

/**
 * Aplica los vínculos padre → subproceso y solo da por vinculado lo que se relee guardado.
 * El modelo no puede declarar éxito: el resultado lista lo vinculado y lo omitido con su motivo.
 */
async function groupSubprocesses({ actor, args, repo, scoped, scope }) {
  if (!actor?.userId) {
    return { ok: false, code: 'AUTH_REQUIRED', tool_name: TOOL, operation: 'group_subprocesses', error: 'Inicia sesión para reorganizar lienzos.' };
  }
  if (typeof repo?.saveFormaliaCanvasGraph !== 'function') {
    return { ok: false, code: 'NOT_SUPPORTED', tool_name: TOOL, operation: 'group_subprocesses', error: 'Este entorno no puede guardar lienzos de Formalia.' };
  }
  const groups = normalizeSubprocessGroups(args);
  if (!groups.length) {
    return { ok: false, code: 'INVALID_ARGS', tool_name: TOOL, operation: 'group_subprocesses', error: 'Indica el lienzo principal (parent_session_id) y los subprocesos (child_session_ids).' };
  }
  if (groups.reduce((n, g) => n + g.childIds.length, 0) > MAX_LINKS_PER_CALL) {
    return { ok: false, code: 'TOO_MANY_LINKS', tool_name: TOOL, operation: 'group_subprocesses', error: `Máximo ${MAX_LINKS_PER_CALL} vínculos por pedido; divide la reorganización en partes.` };
  }

  const pool = scoped.map((s) => ({ ...s }));
  const byId = () => toSessionMap(pool);
  const linked = [];
  const skipped = [];
  const touchedParents = new Set();
  const touchedChildren = new Map();

  for (const group of groups) {
    const parent = findCanvas(pool, { session_id: group.parentId, query: group.parentId ? null : group.parentQuery });
    if (!parent) {
      group.childIds.forEach((id) => skipped.push({ parent: group.parentId || group.parentQuery, child: id, reason: 'Lienzo principal no encontrado en el alcance actual.' }));
      continue;
    }
    for (const childId of group.childIds) {
      const sessions = [...byId().values()];
      const current = byId().get(parent.session_id);
      const reason = validateSubprocessLink({ parentSession: current, childSessionId: childId, sessions });
      if (reason === 'already_linked') {
        linked.push({ parent_session_id: parent.session_id, child_session_id: childId, already: true });
        continue;
      }
      if (reason) {
        skipped.push({
          parent: parent.session_id,
          child: childId,
          reason: reason === 'missing' ? 'El lienzo no existe en el proyecto seleccionado.' : LINK_ERRORS[reason] || reason
        });
        continue;
      }
      const child = byId().get(childId);
      const { stepId, patches } = buildLinkSubprocessPatches({ parentSession: current, childSession: child, actorId: group.actorId });
      const nextParent = { ...current, process_graph: applyGraphPatches(current.process_graph || {}, patches) };
      const nextChild = withParentLink(child, nextParent, stepId);
      pool.splice(pool.findIndex((s) => s.session_id === current.session_id), 1, nextParent);
      pool.splice(pool.findIndex((s) => s.session_id === childId), 1, nextChild);
      touchedParents.add(parent.session_id);
      touchedChildren.set(childId, parent.session_id);
      linked.push({ parent_session_id: parent.session_id, child_session_id: childId });
    }
  }

  const failedSaves = [];
  const stored = new Map();
  for (const id of new Set([...touchedParents, ...touchedChildren.keys()])) {
    try {
      const graph = await repo.saveFormaliaCanvasGraph({ sessionId: id, processGraph: byId().get(id).process_graph, actor });
      stored.set(id, graph || null);
    } catch (err) {
      failedSaves.push(id);
    }
  }

  const verified = linked.filter((l) => {
    if (l.already) return true;
    const parentGraph = stored.get(l.parent_session_id);
    const childGraph = stored.get(l.child_session_id);
    return (
      parentGraph && getLinkedChildIds(parentGraph).includes(l.child_session_id) &&
      childGraph?.parent_link?.parent_session_id === l.parent_session_id
    );
  });
  const unverified = linked.filter((l) => !verified.includes(l));
  unverified.forEach((l) => skipped.push({ parent: l.parent_session_id, child: l.child_session_id, reason: 'No quedó guardado: al releer el lienzo el vínculo no aparece.' }));

  const titleOf = (id) => canvasTitleOf(byId().get(id));
  const newlyLinked = verified.filter((l) => !l.already);
  return {
    ok: newlyLinked.length > 0 || (verified.length > 0 && skipped.length === 0),
    tool_name: TOOL,
    operation: 'group_subprocesses',
    ...(newlyLinked.length === 0 && skipped.length ? { code: 'NOTHING_LINKED', error: 'No se vinculó ningún lienzo.' } : {}),
    summary: `Vínculos guardados y verificados: ${newlyLinked.length}. Ya estaban vinculados: ${verified.length - newlyLinked.length}. Omitidos: ${skipped.length}.`,
    data: {
      scope,
      project_id: scope === ALL_PROJECTS ? null : scope,
      linked: newlyLinked.map((l) => ({ ...l, parent_title: titleOf(l.parent_session_id), child_title: titleOf(l.child_session_id) })),
      already_linked: verified.filter((l) => l.already).map((l) => l.child_session_id),
      already_applied: newlyLinked.length === 0 && verified.length > 0,
      skipped,
      failed_saves: failedSaves
    }
  };
}

export async function handleFormaliaCanvasTool({ actor, operation, args = {}, repo, scopeProjectId = null }) {
  const requestedProjectId = args.project_id ? String(args.project_id) : null;
  if (!isAllProjectsScope(scopeProjectId) && requestedProjectId && requestedProjectId !== ALL_PROJECTS && requestedProjectId !== String(scopeProjectId)) {
    return {
      ok: false,
      code: 'OUT_OF_PROJECT_SCOPE',
      tool_name: TOOL,
      operation,
      error: `Solo puedo leer lienzos del proyecto seleccionado (${scopeProjectId}). Para revisar otros proyectos, elige «Todos los Proyectos» en el selector.`
    };
  }

  const raw = await repo.listFormaliaSessionsSummary({ mineOnly: false, userId: actor?.userId || null, userEmail: actor?.userEmail || null });
  const allSessions = Array.isArray(raw) ? raw : [];
  const scoped = scopeCanvases(allSessions, { actor, scopeProjectId, requestedProjectId });
  const sessionsById = toSessionMap(scoped);
  const scope = isAllProjectsScope(scopeProjectId) ? (requestedProjectId || ALL_PROJECTS) : String(scopeProjectId);

  if (operation === 'list_canvases') {
    const roots = excludeSubprocessCanvases(scoped, allSessions);
    const canvases = roots.slice(0, MAX_LISTED).map((s) => summarizeForList(s, sessionsById));
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      data: { scope, total: roots.length, canvases, truncated: roots.length > MAX_LISTED }
    };
  }

  if (operation === 'analyze_canvas') {
    const target = findCanvas(scoped, args);
    if (!target) {
      return {
        ok: false,
        code: 'CANVAS_NOT_FOUND',
        tool_name: TOOL,
        operation,
        error: isAllProjectsScope(scopeProjectId)
          ? 'No encontré ese lienzo. Usa list_canvases para ver los disponibles.'
          : 'No encontré ese lienzo en el proyecto seleccionado. Si está en otro proyecto, elige «Todos los Proyectos» en el selector.'
      };
    }
    const analysis = analyzeCanvas(target, scoped);
    if (args.include_subprocesses) {
      analysis.subprocess_details = getLinkedChildIds(target)
        .map((id) => sessionsById.get(id))
        .filter(Boolean)
        .slice(0, 6)
        .map((child) => analyzeCanvas(child, scoped));
    }
    return { ok: true, tool_name: TOOL, operation, data: { scope, canvas: analysis } };
  }

  if (operation === 'group_subprocesses') {
    return groupSubprocesses({ actor, args, repo, scoped, scope });
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: TOOL, operation, error: `Operación "${operation}" no soportada.` };
}
