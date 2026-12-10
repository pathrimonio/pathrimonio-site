import { isPathcomStaffRole } from './rbacPolicy.js';
import {
  buildRelatedProcessSummary,
  canvasTitleOf,
  getLinkedChildIds,
  isSubprocessStep,
  resolveParentSession,
  toSessionMap
} from '../formalia/subprocessLinks.js';

const TOOL = 'formalia_canvas_tool';
const ALL_PROJECTS = 'all';
const MAX_LISTED = 40;
const MAX_STEPS_ANALYZED = 40;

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
  const scoped = scopeCanvases(Array.isArray(raw) ? raw : [], { actor, scopeProjectId, requestedProjectId });
  const sessionsById = toSessionMap(scoped);
  const scope = isAllProjectsScope(scopeProjectId) ? (requestedProjectId || ALL_PROJECTS) : String(scopeProjectId);

  if (operation === 'list_canvases') {
    const canvases = scoped.slice(0, MAX_LISTED).map((s) => summarizeForList(s, sessionsById));
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      data: { scope, total: scoped.length, canvases, truncated: scoped.length > MAX_LISTED }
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

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: TOOL, operation, error: `Operación "${operation}" no soportada.` };
}
