import { handleFormaliaCanvasTool, isAllProjectsScope, scopeCanvases } from './formaliaCanvasTool.js';
import { handleStoriesTool } from './storiesTool.js';
import { excludeSubprocessCanvases } from '../formalia/subprocessLinks.js';
import {
  DEFAULT_PATHCOM_MODULE_FLAGS,
  canExecutePathcomTool,
  isPathcomStaffRole
} from './rbacPolicy.js';
import { runPathcomWorkspaceIntelligence } from './intelligenceAnalyzer.js';
import { handleMemoryTool } from './memoryTool.js';
import { handleLocalRepoTool } from './localRepoTool.js';
import { handleFlowsTool } from './flowsTool.js';
import { handleListProjects, handleProjectStatus } from './projectStatusTool.js';
import { handleChangeRiskTool, runWithRiskGate } from './risk/riskGate.js';
import { findSameActor, pickPrimaryActor } from './actorMerge.js';
import { handleMergeDuplicateActors } from './actorsTool.js';

export function isValidIanaTimeZone(tz) {
  if (!tz || typeof tz !== 'string') return 'America/Lima';
  try {
    Intl.DateTimeFormat('es-PE', { timeZone: tz }).format(new Date());
    return tz;
  } catch (_) {
    return 'America/Lima';
  }
}

/**
 * Formatea una marca temporal ISO en hora local exacta (ej. "28 Nov · 02:16").
 */
export function formatPathTimestamp(isoString, clientTimezone = 'America/Lima') {
  const safeTz = isValidIanaTimeZone(clientTimezone);
  const date = isoString ? new Date(isoString) : new Date();
  if (Number.isNaN(date.getTime())) {
    return { dateLabel: '—', timeLabel: '--:--', compact: '— · --:--', timeZone: safeTz };
  }

  const datePart = new Intl.DateTimeFormat('es-PE', {
    timeZone: safeTz,
    day: '2-digit',
    month: 'short'
  })
    .format(date)
    .replace('.', '');

  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).format(date);

  const normalizedDate = datePart.replace(/\b([a-z])/g, (m) => m.toUpperCase());
  return {
    dateLabel: normalizedDate,
    timeLabel: timePart,
    compact: `${normalizedDate} · ${timePart}`,
    timeZone: safeTz
  };
}

/**
 * Normaliza un lienzo o sesión de Formalia con métricas de extensión y vista previa estructural.
 * Acepta tanto registros crudos de formalia_sessions/canvases como resúmenes precalculados.
 */
export function normalizeFormaliaCanvasSummary(session = {}, { includePlantUml = false, includeGraph = false } = {}) {
  const s = session || {};
  const graph = s.process_graph || s.process_graph_json || {};
  const actors = Array.isArray(graph.actors) ? graph.actors : [];
  const steps = Array.isArray(graph.steps) ? graph.steps : [];
  const edges = Array.isArray(graph.edges) ? graph.edges : [];
  const entities = Array.isArray(graph.entities) ? graph.entities : (Array.isArray(s.entities) ? s.entities : []);
  const apis = Array.isArray(graph.apis_or_capabilities)
    ? graph.apis_or_capabilities
    : (Array.isArray(s.apis_or_capabilities) ? s.apis_or_capabilities : []);
  const versions = Array.isArray(s.versions) ? s.versions : [];
  const artifacts = Array.isArray(s.generated_files) ? s.generated_files : [];
  const messages = Array.isArray(s.messages) ? s.messages : [];

  const actorsById = Object.fromEntries(actors.map((a) => [a.id, a.name || a.id]));
  const actorNames =
    actors.length > 0
      ? actors.map((a) => a.name).filter(Boolean)
      : (Array.isArray(s.actor_names) ? s.actor_names : []);

  const stepsPreview =
    steps.length > 0
      ? steps.map((st, idx) => ({
          order: idx + 1,
          id: st.id || `stp_${idx + 1}`,
          label: st.label || 'Paso sin etiqueta',
          actor_id: st.actor_id || null,
          actor_name: actorsById[st.actor_id] || st.actor_id || 'Sin rol',
          step_type: st.step_type || 'TASK',
          channel: st.channel || null,
          is_manual_bottleneck: Boolean(st.is_manual_bottleneck),
          automation_opportunity: st.automation_opportunity || null
        }))
      : (Array.isArray(s.steps_preview) ? s.steps_preview : []);

  const edgesPreview =
    edges.length > 0
      ? edges.map((e) => ({ from: e.from, to: e.to, condition: e.condition || null }))
      : (Array.isArray(s.edges_preview) ? s.edges_preview : []);

  const stepsCount = steps.length > 0 ? steps.length : (Number(s.steps_count) || stepsPreview.length);
  const actorsCount = actors.length > 0 ? actors.length : (Number(s.actors_count) || actorNames.length);
  const edgesCount = edges.length > 0 ? edges.length : (Number(s.edges_count) || edgesPreview.length);
  const bottlenecksCount =
    steps.length > 0
      ? steps.filter((st) => Boolean(st?.is_manual_bottleneck)).length
      : (Number(s.bottlenecks_count) || 0);
  const entitiesCount = entities.length > 0 ? entities.length : (Number(s.entities_count) || 0);
  const turnsCount = Number(s.turns_count) || messages.filter((m) => m?.role === 'user').length || 0;
  const versionsCount = versions.length > 0 ? versions.length : (Number(s.versions_count) || 0);
  const artifactsCount = artifacts.length > 0 ? artifacts.length : (Number(s.artifacts_count) || 0);
  const completenessScore = Number(s.completeness_score ?? graph.completeness_score ?? 0);

  const computedComplexity =
    stepsCount * 10 +
    edgesCount * 4 +
    actorsCount * 4 +
    bottlenecksCount * 2 +
    entitiesCount * 2 +
    turnsCount * 2 +
    versionsCount;
  const complexityScore = Number(s.complexity_score) || computedComplexity;

  const latestPlantUml =
    s.plantuml ||
    (versions.length > 0 ? versions[versions.length - 1]?.plantuml : null) ||
    artifacts.find((a) => a?.artifact_kind === 'puml' && a?.content_text)?.content_text ||
    null;

  const canvasTitle =
    s.canvas_title ||
    s.title ||
    graph?.workspace_meta?.canvas_title ||
    s.process_name ||
    graph?.business_context?.process_name ||
    'Lienzo sin título';

  return {
    session_id: s.session_id || s.id,
    canvas_title: canvasTitle,
    process_name: s.process_name || graph?.business_context?.process_name || canvasTitle,
    company_name: s.company_name || graph?.business_context?.company_name || null,
    industry: s.industry || graph?.business_context?.industry || null,
    workspace_id: s.workspace_id || graph?.workspace_meta?.workspace_id || null,
    workspace_name: s.workspace_name || graph?.workspace_meta?.workspace_name || 'Sin espacio',
    project_id: s.project_id ?? graph?.workspace_meta?.project_id ?? null,
    user_id: s.user_id || null,
    owner_email: s.owner_email || s.user_email || null,
    owner_name: s.owner_name || s.user_name || null,
    saved_to_account: Boolean(s.saved_to_account),
    steps_count: stepsCount,
    actors_count: actorsCount,
    edges_count: edgesCount,
    bottlenecks_count: bottlenecksCount,
    entities_count: entitiesCount,
    turns_count: turnsCount,
    versions_count: versionsCount,
    artifacts_count: artifactsCount,
    completeness_score: completenessScore,
    complexity_score: complexityScore,
    actor_names: actorNames,
    steps_preview: stepsPreview,
    edges_preview: edgesPreview,
    entities,
    apis_or_capabilities: apis,
    ...(includePlantUml && latestPlantUml ? { plantuml: latestPlantUml } : {}),
    // formalia_canvas_tool necesita el grafo para analizar pasos y subprocesos; el resto de salidas no lo exponen.
    ...(includeGraph && (s.process_graph || s.process_graph_json) ? { process_graph: graph } : {}),
    updated_at: s.updated_at || s.created_at || null
  };
}

function makeId(prefix) {
  const stamp = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.floor(100 + Math.random() * 900);
  return `${prefix}-${new Date().getUTCFullYear()}-${stamp}${rand}`;
}

const PROJECT_BOUND_TOOLS = new Set(['flows_tool', 'sdd_intelligence_tool', 'change_risk_tool']);

// Se completa al proponer, no al aplicar: la decisión pendiente queda atada al proyecto donde se pidió.
function withActiveProject({ toolName, args, scopeProjectId }) {
  if (isAllProjectsScope(scopeProjectId) || args.project_id || !PROJECT_BOUND_TOOLS.has(toolName)) return args;
  return { ...args, project_id: String(scopeProjectId) };
}

/**
 * Ejecuta una herramienta de Pathcom validando estrictamente RBAC antes de acceder al repositorio.
 */
export async function executePathcomTool({
  actor,
  toolName,
  operation,
  args: requestedArgs = {},
  repo,
  featureFlags = DEFAULT_PATHCOM_MODULE_FLAGS,
  confirmedDecision = null,
  riskSource = 'chat',
  scopeProjectId = null,
  userTurn = null
}) {
  const safeActor = actor || { roleCode: 'guest', userId: null, userEmail: null, userName: 'Visitante' };
  const args = withActiveProject({ toolName, args: requestedArgs, scopeProjectId });
  const authCheck = canExecutePathcomTool({
    roleCode: safeActor.roleCode,
    toolName,
    operation,
    featureFlags,
    targetUserId: args.user_id || null,
    actorUserId: safeActor.userId || null
  });

  if (!authCheck.allowed) {
    return {
      ok: false,
      rbac_denied: authCheck.code === 'RBAC_FORBIDDEN',
      code: authCheck.code,
      tool_name: toolName,
      operation,
      error: authCheck.reason
    };
  }

  if (toolName === 'change_risk_tool') {
    return handleChangeRiskTool({
      actor: safeActor,
      operation,
      args,
      repo,
      userTurn,
      scopeProjectId,
      // El alcance es el del selector al confirmar: si el usuario cambió de proyecto, la herramienta vuelve a filtrar.
      executeTool: (call) => executePathcomTool({ actor: safeActor, repo, featureFlags, riskSource, scopeProjectId, userTurn, ...call })
    });
  }

  return runWithRiskGate({
    actor: safeActor,
    toolName,
    operation,
    args,
    repo,
    confirmedDecision,
    source: riskSource,
    userTurn,
    execute: () => dispatchPathcomTool({ actor: safeActor, toolName, operation, args, repo, scopeProjectId })
  });
}

// Consultas cuyo alcance elige el modelo en project_id: con un proyecto seleccionado se leen siempre de ese.
const PROJECT_READS = new Set(['sdd_intelligence_tool.analyze_workspace_intelligence', 'flows_tool.list_flows']);

function scopeReadArgs({ toolName, operation, args, scopeProjectId }) {
  if (isAllProjectsScope(scopeProjectId) || !PROJECT_READS.has(`${toolName}.${operation}`)) return { args };
  const requested = String(args.project_id ?? '').trim();
  if (requested && requested !== 'all' && requested.toLowerCase() !== String(scopeProjectId).toLowerCase()) {
    return {
      denied: {
        ok: false,
        code: 'OUT_OF_PROJECT_SCOPE',
        tool_name: toolName,
        operation,
        error: `Solo puedo leer datos del proyecto seleccionado (${scopeProjectId}). Para revisar otro, elígelo en el selector de proyecto.`
      }
    };
  }
  return { args: { ...args, project_id: String(scopeProjectId) } };
}

async function dispatchPathcomTool({ actor: safeActor, toolName, operation, args: rawArgs, repo, scopeProjectId = null }) {
  const { args, denied } = scopeReadArgs({ toolName, operation, args: rawArgs, scopeProjectId });
  if (denied) return denied;
  if (toolName === 'path_log_tool') {
    return handlePathLogTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'market_curator_tool') {
    return handleMarketCuratorTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'projects_ops_tool') {
    return handleProjectsOpsTool({ actor: safeActor, operation, args, repo, scopeProjectId });
  }
  if (toolName === 'site_cms_tool') {
    return handleSiteCmsTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'pathway_bridge_tool') {
    return handlePathwayBridgeTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'sdd_intelligence_tool') {
    return handleSddIntelligenceTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'memory_tool') {
    return handleMemoryTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'local_repo_tool') {
    return handleLocalRepoTool({ operation, args, repo });
  }
  if (toolName === 'flows_tool') {
    return handleFlowsTool({ actor: safeActor, operation, args, repo });
  }
  if (toolName === 'formalia_canvas_tool') {
    return handleFormaliaCanvasTool({ actor: safeActor, operation, args, repo, scopeProjectId });
  }
  if (toolName === 'stories_tool') {
    return handleStoriesTool({ actor: safeActor, operation, args, repo, scopeProjectId });
  }

  return {
    ok: false,
    code: 'UNHANDLED_TOOL',
    tool_name: toolName,
    operation,
    error: `Herramienta "${toolName}" no implementada.`
  };
}

async function handlePathLogTool({ actor, operation, args, repo }) {
  if (operation === 'create_log') {
    const title = String(args.title || args.summary || '').trim();
    const content = String(args.content || args.description || title).trim();
    if (!title) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        tool_name: 'path_log_tool',
        operation,
        error: 'El título o descripción del avance es obligatorio.'
      };
    }

    // Sello temporal estrictamente asignado por servidor (se ignora cualquier fecha enviada por cliente)
    const serverRecordedAt = new Date().toISOString();
    const clientTimezone = isValidIanaTimeZone(args.client_timezone || actor.timezone);
    const parsedDuration =
      args.duration_minutes !== undefined && args.duration_minutes !== null && args.duration_minutes !== ''
        ? Math.max(0, Math.round(Number(args.duration_minutes) || 0))
        : null;
    const progressPercent = Math.min(100, Math.max(0, Math.round(Number(args.progress_percent ?? 25) || 0)));

    const logRecord = await repo.createPathLog({
      id: makeId('LOG'),
      user_id: actor.userId,
      user_email: actor.userEmail || null,
      user_name: actor.userName || actor.userEmail || 'Integrante Pathrimonio',
      market_path_id: args.market_path_id || null,
      title: title.slice(0, 140),
      content: content.slice(0, 1200),
      recorded_at: serverRecordedAt,
      client_timezone: clientTimezone,
      duration_minutes: parsedDuration,
      progress_percent: progressPercent,
      source: 'WEB',
      verified_timestamp: true,
      created_at: serverRecordedAt
    });

    const fmt = formatPathTimestamp(logRecord.recorded_at, logRecord.client_timezone);
    return {
      ok: true,
      tool_name: 'path_log_tool',
      operation,
      summary: `Avance registrado a las ${fmt.compact} (${fmt.timeZone}) · ${logRecord.progress_percent}%.`,
      data: { log: logRecord, formatted_time: fmt }
    };
  }

  if (operation === 'list_timeline') {
    const targetUserId = args.user_id || actor.userId || null;
    const isStaff = isPathcomStaffRole(actor.roleCode);
    const isOwner = Boolean(actor.userId && targetUserId && actor.userId === targetUserId);
    const publicOnly = !isStaff && !isOwner;

    const logs = await repo.listPathLogs({
      userId: targetUserId,
      marketPathId: args.market_path_id || null,
      publicOnly,
      order: args.order === 'asc' ? 'asc' : 'desc'
    });

    return {
      ok: true,
      tool_name: 'path_log_tool',
      operation,
      summary: `${logs.length} registro(s) cronológico(s) encontrados.`,
      data: { logs, total: logs.length }
    };
  }

  if (operation === 'summarize_progress') {
    const targetUserId = args.user_id || actor.userId;
    const logs = await repo.listPathLogs({ userId: targetUserId, order: 'asc' });
    const totalMinutes = logs.reduce((acc, item) => acc + (Number(item.duration_minutes) || 0), 0);
    const latestProgress = logs.length > 0 ? Number(logs[logs.length - 1].progress_percent || 0) : 0;
    const pathwayCount = logs.filter((item) => item.source === 'PATHWAY').length;

    return {
      ok: true,
      tool_name: 'path_log_tool',
      operation,
      summary: `${logs.length} registros · ${totalMinutes} min invertidos · progreso actual ${latestProgress}%.`,
      data: {
        total_logs: logs.length,
        total_duration_minutes: totalMinutes,
        latest_progress_percent: latestProgress,
        pathway_imported_count: pathwayCount,
        logs
      }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: 'path_log_tool', operation, error: 'Operación no soportada.' };
}

async function handleMarketCuratorTool({ actor, operation, args, repo }) {
  if (operation === 'list_market') {
    const isStaff = isPathcomStaffRole(actor.roleCode);
    const paths = await repo.listMarketPaths({
      category: args.category || null,
      includeDraftsForUserId: isStaff ? '__ALL__' : actor.userId || null
    });
    return {
      ok: true,
      tool_name: 'market_curator_tool',
      operation,
      summary: `${paths.length} ruta(s) disponible(s) en Pathrimonio Market.`,
      data: { paths }
    };
  }

  if (operation === 'get_market_path') {
    const pathItem = await repo.getMarketPathById(args.market_path_id || args.id);
    if (!pathItem) {
      return { ok: false, code: 'NOT_FOUND', tool_name: 'market_curator_tool', operation, error: 'Ruta no encontrada en el Market.' };
    }
    const validations = await repo.listPathValidations(pathItem.id);
    const logs = await repo.listPathLogs({ marketPathId: pathItem.id, order: 'asc' });
    return {
      ok: true,
      tool_name: 'market_curator_tool',
      operation,
      summary: `Ruta "${pathItem.title}" con ${logs.length} registro(s) auditables.`,
      data: { path: pathItem, validations, timeline_logs: logs }
    };
  }

  if (operation === 'compile_logs_to_path') {
    const userLogs = await repo.listPathLogs({ userId: actor.userId, order: 'asc' });
    const requestedIds = Array.isArray(args.log_ids) && args.log_ids.length > 0 ? new Set(args.log_ids) : null;
    const selectedLogs = requestedIds
      ? userLogs.filter((l) => requestedIds.has(l.id))
      : userLogs.slice(-10);

    if (selectedLogs.length === 0) {
      return {
        ok: false,
        code: 'EMPTY_LOGS',
        tool_name: 'market_curator_tool',
        operation,
        error: 'Primero registra al menos un avance en tu línea de tiempo antes de compilar una ruta.'
      };
    }

    const marketPathId = makeId('MP');
    const title = String(args.title || `Guía operativa: ${selectedLogs[selectedLogs.length - 1].title}`).trim().slice(0, 140);
    const totalMinutes = selectedLogs.reduce((acc, item) => acc + (Number(item.duration_minutes) || 0), 0);
    const stepsJson = selectedLogs.map((l) => ({
      log_id: l.id,
      title: l.title,
      content: l.content,
      recorded_at: l.recorded_at,
      client_timezone: l.client_timezone || 'America/Lima',
      duration_minutes: l.duration_minutes,
      progress_percent: l.progress_percent,
      source: l.source || 'WEB'
    }));

    const summary =
      String(args.summary || '').trim() ||
      `Ruta compilada a partir de ${selectedLogs.length} registro(s) reales (${totalMinutes} min acumulados).`;

    const savedPath = await repo.saveMarketPath({
      id: marketPathId,
      author_user_id: actor.userId,
      author_name: actor.userName || actor.userEmail || 'Integrante Pathrimonio',
      author_email: actor.userEmail || null,
      title,
      category: String(args.category || 'Operación PYME').trim(),
      summary,
      steps_json: stepsJson,
      status: args.submit_immediately ? 'PEER_REVIEW' : 'DRAFT',
      is_patrimonio_validated: false,
      avg_rating: 0,
      validations_count: 0,
      total_duration_minutes: totalMinutes,
      published_at: args.submit_immediately ? new Date().toISOString() : null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    await repo.linkLogsToMarketPath(
      selectedLogs.map((l) => l.id),
      marketPathId
    );

    return {
      ok: true,
      tool_name: 'market_curator_tool',
      operation,
      summary: `Guía "${savedPath.title}" (${savedPath.status}) compilada con ${selectedLogs.length} registros vinculados (${marketPathId}).`,
      data: { market_path: savedPath, linked_log_ids: selectedLogs.map((l) => l.id) }
    };
  }

  if (operation === 'submit_for_review') {
    const pathId = args.market_path_id || args.id;
    const existing = await repo.getMarketPathById(pathId);
    if (!existing) {
      return { ok: false, code: 'NOT_FOUND', tool_name: 'market_curator_tool', operation, error: 'Ruta no encontrada.' };
    }
    const isStaff = isPathcomStaffRole(actor.roleCode);
    if (existing.author_user_id !== actor.userId && !isStaff) {
      return {
        ok: false,
        rbac_denied: true,
        code: 'RBAC_FORBIDDEN',
        tool_name: 'market_curator_tool',
        operation,
        error: 'Solo el autor de la ruta o el equipo técnico puede enviarla a revisión.'
      };
    }

    if (args.request_patrimonio_validated) {
      const queued = await repo.enqueueAction({
        id: makeId('PAQ'),
        requested_by_user_id: actor.userId,
        requested_by_email: actor.userEmail || null,
        requested_by_role: actor.roleCode,
        tool_name: 'market_curator_tool',
        action_summary: `Certificar "${existing.title}" como PATRIMONIO_VALIDADO`,
        payload_json: {
          kind: 'certify_market_path',
          market_path_id: existing.id,
          requires_admin_certification: true
        },
        status: 'PENDING',
        created_at: new Date().toISOString()
      });

      return {
        ok: true,
        tool_name: 'market_curator_tool',
        operation,
        summary: `Solicitud de certificación PATRIMONIO_VALIDADO enviada a la Bandeja de Aprobaciones (${queued.id}).`,
        data: { queued_action: queued, market_path: existing }
      };
    }

    const updated = await repo.saveMarketPath({
      ...existing,
      status: 'PEER_REVIEW',
      published_at: existing.published_at || new Date().toISOString(),
      updated_at: new Date().toISOString()
    });

    return {
      ok: true,
      tool_name: 'market_curator_tool',
      operation,
      summary: `Ruta "${updated.title}" publicada en revisión por pares (PEER_REVIEW) en Pathrimonio Market.`,
      data: { market_path: updated }
    };
  }

  if (operation === 'record_validation') {
    const pathId = args.market_path_id || args.id;
    const existing = await repo.getMarketPathById(pathId);
    if (!existing) {
      return { ok: false, code: 'NOT_FOUND', tool_name: 'market_curator_tool', operation, error: 'Ruta no encontrada.' };
    }
    if (existing.author_user_id === actor.userId) {
      return {
        ok: false,
        code: 'SELF_VALIDATION_BLOCKED',
        tool_name: 'market_curator_tool',
        operation,
        error: 'No puedes calificar tu propia ruta en Pathrimonio Market.'
      };
    }

    const score = Math.min(5, Math.max(1, Math.round(Number(args.score) || 0)));
    if (score < 1 || score > 5) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        tool_name: 'market_curator_tool',
        operation,
        error: 'La calificación debe estar entre 1 y 5.'
      };
    }

    const weight = ['partner', 'collaborator', 'admin'].includes(actor.roleCode) ? 1.5 : 1.0;
    const savedValidation = await repo.savePathValidation({
      id: makeId('VAL'),
      market_path_id: existing.id,
      validator_user_id: actor.userId,
      validator_name: actor.userName || actor.userEmail || 'Validador Pathrimonio',
      validator_role: actor.roleCode,
      score,
      feedback: String(args.feedback || '').trim().slice(0, 600),
      validator_weight: weight,
      created_at: new Date().toISOString()
    });

    const refreshedPath = await repo.recomputeMarketPathRating(existing.id);
    return {
      ok: true,
      tool_name: 'market_curator_tool',
      operation,
      summary: `Calificación (${score}/5) registrada sobre "${existing.title}". Promedio actual: ${refreshedPath.avg_rating}/5.`,
      data: { validation: savedValidation, market_path: refreshedPath }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: 'market_curator_tool', operation, error: 'Operación no soportada.' };
}

async function handleProjectsOpsTool({ actor, operation, args, repo, scopeProjectId = null }) {
  if (operation === 'get_project_status') {
    return handleProjectStatus({ actor, operation, args, repo, scopeProjectId });
  }

  if (operation === 'list_projects') {
    return handleListProjects({ actor, operation, repo, scopeProjectId });
  }

  if (operation === 'update_project_draft') {
    const projectId = String(args.project_id || args.id || '').trim();
    if (!projectId) {
      return { ok: false, code: 'VALIDATION_ERROR', tool_name: 'projects_ops_tool', operation, error: 'Se requiere project_id.' };
    }
    const draft = await repo.saveSiteProjectDraft({
      id: projectId,
      draft_name: args.name || args.draft_name,
      draft_status: args.status || args.draft_status,
      draft_summary: args.summary || args.draft_summary || args.public_summary
    });
    return {
      ok: true,
      tool_name: 'projects_ops_tool',
      operation,
      summary: `Borrador DRAFT actualizado para "${draft.draft_name || draft.name}" sin alterar la portada pública.`,
      data: { project: draft }
    };
  }

  if (operation === 'get_formalia_summary' || operation === 'get_my_formalia_canvases') {
    const mineOnly = operation === 'get_my_formalia_canvases';
    const requestedProjectId = args.project_id ? String(args.project_id).trim() : null;
    if (
      !isAllProjectsScope(scopeProjectId) &&
      requestedProjectId &&
      requestedProjectId !== 'all' &&
      requestedProjectId !== String(scopeProjectId)
    ) {
      return {
        ok: false,
        code: 'OUT_OF_PROJECT_SCOPE',
        tool_name: 'projects_ops_tool',
        operation,
        error: `Solo puedo leer lienzos del proyecto seleccionado (${scopeProjectId}). Para revisar otros proyectos, elige «Todos los Proyectos» en el selector.`
      };
    }

    // Se leen todos los lienzos para detectar vínculos padre → subproceso aunque el padre
    // quede fuera del proyecto o del usuario. El alcance se aplica después de leer.
    const rawSessions = await repo.listFormaliaSessionsSummary({
      mineOnly: false,
      userId: actor.userId || null,
      userEmail: actor.userEmail || null
    });
    const allSessions = Array.isArray(rawSessions) ? rawSessions : [];
    const scoped = scopeCanvases(allSessions, { actor, scopeProjectId, requestedProjectId });
    const rootScoped = excludeSubprocessCanvases(scoped, allSessions);
    // Una consulta explícita por session_id puede abrir un subproceso; los listados solo muestran raíces.
    const listSource = args.session_id ? scoped : rootScoped;

    const cleanActorEmail = actor.userEmail ? String(actor.userEmail).trim().toLowerCase() : null;
    let normalized = listSource
      .map((s) => normalizeFormaliaCanvasSummary(s, { includePlantUml: Boolean(args.include_plantuml || args.session_id) }))
      .filter((s) => {
        if (!mineOnly) return true;
        if (actor.userId && s.user_id && s.user_id === actor.userId) return true;
        if (cleanActorEmail && s.owner_email && String(s.owner_email).trim().toLowerCase() === cleanActorEmail) {
          return true;
        }
        return false;
      });

    if (args.session_id) {
      const targetId = String(args.session_id).trim();
      normalized = normalized.filter((s) => s.session_id === targetId);
    }

    if (args.query) {
      const q = String(args.query).trim().toLowerCase();
      normalized = normalized.filter((s) =>
        [s.session_id, s.canvas_title, s.process_name, s.workspace_name, s.company_name, s.owner_email, s.owner_name]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(q))
      );
    }

    const totalCount = normalized.length;
    if (totalCount === 0) {
      return {
        ok: true,
        tool_name: 'projects_ops_tool',
        operation,
        summary: args.query || args.session_id
          ? 'No se encontraron lienzos de Formalia que coincidan con tu búsqueda.'
          : mineOnly
            ? 'Aún no tienes lienzos guardados en Formalia.'
            : 'No hay lienzos o expedientes de Formalia registrados todavía.',
        data: {
          total_count: 0,
          matched_count: 0,
          sort_by: args.sort_by || 'size',
          most_extensive_canvas: null,
          sessions: []
        }
      };
    }

    const bySizeDesc = [...normalized].sort((a, b) => {
      if (b.complexity_score !== a.complexity_score) return b.complexity_score - a.complexity_score;
      if (b.steps_count !== a.steps_count) return b.steps_count - a.steps_count;
      if (b.edges_count !== a.edges_count) return b.edges_count - a.edges_count;
      return new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();
    });

    const mostExtensive = bySizeDesc[0] || null;
    const sortBy = ['size', 'steps', 'completeness', 'recent'].includes(args.sort_by)
      ? args.sort_by
      : 'size';

    const ranked = [...normalized].sort((a, b) => {
      if (sortBy === 'steps') {
        if (b.steps_count !== a.steps_count) return b.steps_count - a.steps_count;
        return b.complexity_score - a.complexity_score;
      }
      if (sortBy === 'completeness') {
        if (b.completeness_score !== a.completeness_score) return b.completeness_score - a.completeness_score;
        return b.complexity_score - a.complexity_score;
      }
      if (sortBy === 'recent') {
        return new Date(b.updated_at || 0).getTime() - new Date(a.updated_at || 0).getTime();
      }
      return b.complexity_score - a.complexity_score;
    });

    const limit = Math.min(25, Math.max(1, Number(args.limit) || 12));
    const includeDetails = args.include_canvas_details !== false;
    const sliced = ranked.slice(0, limit).map((item, idx) => {
      if (includeDetails && idx < 3) return item;
      const { steps_preview: _sp, edges_preview: _ep, plantuml: _pu, ...compact } = item;
      return compact;
    });

    const lead = sortBy === 'recent' ? sliced[0] : mostExtensive;
    return {
      ok: true,
      tool_name: 'projects_ops_tool',
      operation,
      summary:
        totalCount === 1 && lead
          ? `1 lienzo de Formalia: "${lead.canvas_title}" (${lead.steps_count} pasos, ${lead.actors_count} roles, ${lead.edges_count} conexiones, ${lead.completeness_score}% completitud · espacio: ${lead.workspace_name}).`
          : `${totalCount} lienzos de Formalia analizados. Más extenso: "${mostExtensive.canvas_title}" (${mostExtensive.steps_count} pasos, ${mostExtensive.actors_count} roles, ${mostExtensive.edges_count} conexiones · espacio: ${mostExtensive.workspace_name}).`,
      data: {
        total_count: totalCount,
        matched_count: totalCount,
        sort_by: sortBy,
        most_extensive_canvas: mostExtensive,
        sessions: sliced
      }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: 'projects_ops_tool', operation, error: 'Operación no soportada.' };
}

async function handleSiteCmsTool({ actor, operation, args, repo }) {
  const projectId = String(args.project_id || args.id || 'core-hub').trim();

  if (operation === 'create_section_draft') {
    const draft = await repo.saveSiteProjectDraft({
      id: projectId,
      draft_name: args.draft_name || args.name,
      draft_status: args.draft_status || args.status,
      draft_summary: args.draft_summary || args.public_summary || args.summary
    });
    return {
      ok: true,
      tool_name: 'site_cms_tool',
      operation,
      summary: `Borrador CMS guardado en estado DRAFT para "${draft.draft_name || draft.name}". La portada pública permanece intacta hasta aprobarlo.`,
      data: { project: draft }
    };
  }

  if (operation === 'request_publish') {
    const all = await repo.listSiteProjects();
    const target = all.find((p) => p.id === projectId);
    const draft =
      target && (args.draft_name || args.draft_summary || args.draft_status)
        ? await repo.saveSiteProjectDraft({
            id: projectId,
            draft_name: args.draft_name || target.draft_name || target.name,
            draft_status: args.draft_status || target.draft_status || target.status,
            draft_summary: args.draft_summary || args.public_summary || target.draft_summary || target.public_summary
          })
        : target ||
          (await repo.saveSiteProjectDraft({
            id: projectId,
            draft_name: args.draft_name || args.name || 'Nuevo Proyecto Pathrimonio',
            draft_status: args.draft_status || args.status || 'IN_PROGRESS',
            draft_summary: args.draft_summary || args.public_summary || 'Proyecto operativo estructurado por roles.'
          }));

    const queued = await repo.enqueueAction({
      id: makeId('PAQ'),
      requested_by_user_id: actor.userId,
      requested_by_email: actor.userEmail || null,
      requested_by_role: actor.roleCode,
      tool_name: 'site_cms_tool',
      action_summary: `Publicar cambios web para proyecto "${draft.draft_name || draft.name}"`,
      payload_json: {
        kind: 'publish_site_project',
        project_id: draft.id,
        previous_live: {
          name: draft.name,
          status: draft.status,
          public_summary: draft.public_summary,
          is_published: Boolean(draft.is_published)
        },
        proposed_live: {
          name: draft.draft_name || draft.name,
          status: draft.draft_status || draft.status || 'LIVE',
          public_summary: draft.draft_summary || draft.public_summary,
          is_published: true
        }
      },
      status: 'PENDING',
      created_at: new Date().toISOString()
    });

    return {
      ok: true,
      tool_name: 'site_cms_tool',
      operation,
      summary: `Solicitud ${queued.id} encolada en pathcom_action_queue para aprobación humana antes de publicar en pathrimonio.site.`,
      data: { queued_action: queued, project_draft: draft }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: 'site_cms_tool', operation, error: 'Operación no soportada.' };
}

async function handlePathwayBridgeTool({ actor, operation, args, repo }) {
  const targetUserId = args.user_id && isPathcomStaffRole(actor.roleCode) ? args.user_id : actor.userId;
  const milestones = await repo.fetchPathwayMilestones({
    userId: targetUserId,
    userEmail: actor.userEmail
  });

  if (operation === 'fetch_user_milestones') {
    return {
      ok: true,
      tool_name: 'pathway_bridge_tool',
      operation,
      summary: `${milestones.length} hito(s) detectado(s) desde Pathway para sincronización.`,
      data: { milestones }
    };
  }

  if (operation === 'import_pathway_logs') {
    const existingLogs = await repo.listPathLogs({ userId: targetUserId, order: 'asc' });
    const seenExternalIds = new Set(existingLogs.map((l) => l.external_ref_id).filter(Boolean));
    const clientTz = isValidIanaTimeZone(args.client_timezone || actor.timezone);
    const imported = [];

    for (const m of milestones) {
      if (seenExternalIds.has(m.external_ref_id)) continue;
      const inserted = await repo.createPathLog({
        id: makeId('LOG'),
        user_id: targetUserId,
        user_email: actor.userEmail || null,
        user_name: actor.userName || actor.userEmail || 'Socio Pathway',
        market_path_id: null,
        title: m.title,
        content: m.content,
        recorded_at: m.recorded_at || new Date().toISOString(),
        client_timezone: m.client_timezone || clientTz,
        duration_minutes: m.duration_minutes ?? 30,
        progress_percent: m.progress_percent ?? 50,
        source: 'PATHWAY',
        external_ref_id: m.external_ref_id,
        verified_timestamp: true,
        created_at: new Date().toISOString()
      });
      imported.push(inserted);
    }

    return {
      ok: true,
      tool_name: 'pathway_bridge_tool',
      operation,
      summary:
        imported.length > 0
          ? `${imported.length} avance(s) importado(s) desde Pathway con su marca de tiempo original.`
          : 'Tus metas de Pathway ya estaban sincronizadas al día (sin duplicados).',
      data: { imported_logs: imported, total_milestones_checked: milestones.length }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: 'pathway_bridge_tool', operation, error: 'Operación no soportada.' };
}

function parseIdList(raw) {
  if (Array.isArray(raw)) return raw.map((v) => String(v).trim()).filter(Boolean);
  return String(raw || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);
}

// La limpieza nunca borra: marca como "Obsoleto" solo las tablas sin FKs entrantes, sin interfaces
// que las lean y sin columnas propias; el resto queda como plan de migración para el equipo.
async function cleanupRedundantTables({ actor, args, repo }) {
  const operation = 'cleanup_redundant_tables';
  const projectId = args.project_id ? String(args.project_id).trim() : 'all';
  const wantsApply = args.apply === true || args.apply === 'true';
  const onlyIds = new Set(parseIdList(args.data_model_ids));

  const snapshot = repo.listPortalWorkspaceSnapshot
    ? await repo.listPortalWorkspaceSnapshot({ projectId, actor })
    : { dataModels: [], interfaces: [] };
  const report = runPathcomWorkspaceIntelligence({ projectId, ...snapshot });
  const findings = report.dataModelHealth.redundantTables.filter(
    (f) => onlyIds.size === 0 || onlyIds.has(String(f.redundant.id))
  );
  const deprecable = findings.filter((f) => f.safeToDeprecate || f.autoMigratable);
  const blocked = findings.filter((f) => !f.safeToDeprecate && !f.autoMigratable);
  const fkRepoints = deprecable.flatMap((f) => (f.autoMigratable ? f.fkRepoints : []));
  const plan = { scope: report.scopeLabel, findings, deprecable, blocked };

  if (findings.length === 0) {
    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `No se detectaron tablas redundantes en ${report.scopeLabel} (${report.dataModelHealth.totalTables - report.dataModelHealth.analyticalTablesCount} tablas operativas analizadas, ${report.dataModelHealth.analyticalTablesCount} analíticas excluidas).`,
      data: { ...plan, applied: [], queued_action: null }
    };
  }

  if (!wantsApply || deprecable.length === 0) {
    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `Plan de limpieza (${report.scopeLabel}): ${findings.length} tabla(s) redundante(s) · ${deprecable.length} se pueden retirar${fkRepoints.length ? ` (repuntando ${fkRepoints.length} FK)` : ''} · ${blocked.length} requieren migración manual.`,
      data: { ...plan, applied: [], queued_action: null }
    };
  }

  const ids = deprecable.map((f) => String(f.redundant.id));
  const isStaff = isPathcomStaffRole(actor.roleCode);

  if (!isStaff) {
    const queued = await repo.enqueueAction({
      id: makeId('PAQ'),
      requested_by_user_id: actor.userId,
      requested_by_email: actor.userEmail || null,
      requested_by_role: actor.roleCode,
      tool_name: 'sdd_intelligence_tool',
      action_summary: `Marcar como obsoletas ${ids.length} tabla(s) redundante(s): ${deprecable.map((f) => f.redundant.tableName).join(', ')}`,
      payload_json: { kind: 'deprecate_data_models', project_id: projectId, data_model_ids: ids, fk_repoints: fkRepoints },
      status: 'PENDING',
      created_at: new Date().toISOString()
    });
    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `Solicitud enviada a la Bandeja de Aprobaciones (${queued.id}): ${ids.length} tabla(s) se marcarán como obsoletas al aprobarse${fkRepoints.length ? ` y ${fkRepoints.length} FK se repuntarán` : ''} · ${blocked.length} requieren migración manual.`,
      data: { ...plan, applied: [], queued_action: queued }
    };
  }

  if (!repo.deprecateDataModels || (fkRepoints.length > 0 && !repo.applyDataModelAttributeFix)) {
    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `Plan de limpieza (${report.scopeLabel}): ${deprecable.length} tabla(s) listas para retirar. Aplícalo desde Inteligencia & Gobernanza → Modelado de Datos.`,
      data: { ...plan, applied: [], queued_action: null, client_apply_required: true }
    };
  }

  for (const fix of fkRepoints) {
    await repo.applyDataModelAttributeFix(
      { dataModelId: fix.dataModelId, attribute: fix.attribute, fixType: 'set_foreign_key', foreignKey: fix.foreignKey },
      actor
    );
  }
  const applied = await repo.deprecateDataModels({ projectId, dataModelIds: ids }, actor);
  return {
    ok: true,
    tool_name: 'sdd_intelligence_tool',
    operation,
    summary: `Limpieza aplicada (${report.scopeLabel}): ${applied.length} tabla(s) marcadas como obsoletas${fkRepoints.length ? ` · ${fkRepoints.length} FK repuntadas` : ''} · ${blocked.length} requieren migración manual.`,
    data: { ...plan, applied, fk_repoints: fkRepoints, queued_action: null }
  };
}

async function handleSddIntelligenceTool({ actor, operation, args, repo }) {
  if (operation === 'analyze_workspace_intelligence') {
    const projectId = args.project_id ? String(args.project_id).trim() : 'all';
    const focus = ['roles', 'views', 'data_visibility', 'data_model', 'bi', 'all'].includes(args.focus)
      ? args.focus
      : 'all';

    const snapshot = repo.listPortalWorkspaceSnapshot
      ? await repo.listPortalWorkspaceSnapshot({ projectId, actor })
      : {
          projects: [],
          actors: [],
          stories: [],
          interfaces: [],
          dataModels: [],
          formaliaSessions: [],
          pathLogs: [],
          marketPaths: [],
          inboxItems: []
        };

    const report = runPathcomWorkspaceIntelligence({
      projectId,
      ...snapshot
    });

    const summary =
      `Auditoría Pathcom (${report.scopeLabel}): Salud global ${report.businessIntelligence.globalScore}/100 · ` +
      `Roles ${report.rolesGovernance.rolesHealthScore}% (${report.rolesGovernance.ghostRoles.length} sin ficha, ${report.rolesGovernance.orphanActors.length} sin asignación) · ` +
      `Eficiencia Vistas ${report.viewRedundancies.viewsEfficiencyScore}% (${report.viewRedundancies.redundantPairs.length} redundancias) · ` +
      `Datos visibles en UI ${report.dataVisibility.dataCoveragePct}% (${report.dataVisibility.unexposedCount} pendientes) · ` +
      `Modelo de Datos ${report.dataModelHealth.schemaHealthScore}% (${report.dataModelHealth.inferredMissingForeignKeys.length} FKs por vincular).` +
      (report.flowsGovernance?.hasData
        ? ` Procesos & Reglas ${report.flowsGovernance.flowsHealthScore}% (${report.flowsGovernance.businessWithoutSoftware.length} procesos sin flujo de software, ${report.flowsGovernance.unusedRules.length} reglas sin aplicar, ${report.flowsGovernance.storiesWithoutFlow.length} historias fuera de flujos).`
        : ' Sin procesos de negocio ni reglas modelados.') +
      (report.rolesGovernance.teamStaffing?.hasTeamData
        ? ` Equipo: ${report.rolesGovernance.teamStaffing.teamSize} miembro(s), ${report.rolesGovernance.teamStaffing.staffedRolesPct}% de roles con responsable.`
        : '') +
      (report.viewerWorkspace
        ? ` Tu espacio (${report.viewerWorkspace.projectRole || report.viewerWorkspace.name}): ${report.viewerWorkspace.interfaces.length} vista(s), ${report.viewerWorkspace.pendingStoriesCount} historia(s) pendiente(s), ${report.viewerWorkspace.hiddenRelevantFields.length} dato(s) relevantes sin mostrar.`
        : '');

    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary,
      data: {
        focus,
        report
      }
    };
  }

  if (operation === 'merge_duplicate_actors') {
    return handleMergeDuplicateActors({ actor, args, repo });
  }

  if (operation === 'register_missing_actor') {
    const name = String(args.name || args.role_name || '').trim();
    const projectId = String(args.project_id || '').trim();
    if (!name || !projectId) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: 'Se requieren project_id y name para registrar la ficha formal del rol.'
      };
    }

    if (!repo.upsertActorRecord) {
      return {
        ok: false,
        code: 'UNSUPPORTED_REPO',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: 'El repositorio actual no soporta escritura directa de actores.'
      };
    }

    const snapshot = !args.id && repo.listPortalWorkspaceSnapshot ? await repo.listPortalWorkspaceSnapshot({ projectId, actor }) : null;
    const same = findSameActor(snapshot?.actors, { name, kind: args.kind, projectId });
    if (same.length) {
      const existing = pickPrimaryActor(same, snapshot.businessFlows);
      return {
        ok: true,
        tool_name: 'sdd_intelligence_tool',
        operation,
        summary: `El rol «${existing.name}» ya tenía ficha (${same.map((a) => a.id).join(', ')}): no creé otra.${same.length > 1 ? ' Está repetido: puedo unificar sus fichas.' : ''}`,
        data: { actor: existing, already_applied: true, duplicate_ids: same.length > 1 ? same.map((a) => a.id) : [] }
      };
    }

    let saved;
    try {
      saved = await repo.upsertActorRecord(
        {
          id: args.id || makeId('ACT').slice(0, 14),
          projectId,
          name,
          kind: args.kind === 'software_role' ? 'software_role' : 'business',
          category: args.category || 'Operativo',
          permissionLevel: args.permission_level || 'Operación Estándar',
          systemAreas: Array.isArray(args.system_areas) ? args.system_areas : [],
          description: args.description || `Rol formalizado desde auditoría Pathcom (${name}).`,
          status: 'Activo'
        },
        actor
      );
    } catch (err) {
      return { ok: false, code: 'SAVE_FAILED', tool_name: 'sdd_intelligence_tool', operation, error: `No registré el rol «${name}». ${err?.message || ''}`.trim() };
    }

    if (saved?.rbac_denied) {
      return {
        ok: false,
        rbac_denied: true,
        code: 'RBAC_FORBIDDEN',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: saved.error || 'No tienes permiso para modificar actores en este proyecto.'
      };
    }

    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `Rol "${saved.name}" registrado formalmente en Actores & Roles (${saved.projectId || projectId}).`,
      data: { actor: saved }
    };
  }

  if (operation === 'bind_data_to_interface') {
    const interfaceId = String(args.interface_id || '').trim();
    const tableName = String(args.table_name || '').trim();
    const attribute = String(args.attribute || '').trim();
    if (!interfaceId || !tableName || !attribute) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: 'Se requieren interface_id, table_name y attribute para vincular datos en la interfaz.'
      };
    }

    if (!repo.bindInterfaceDataUsage) {
      return {
        ok: false,
        code: 'UNSUPPORTED_REPO',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: 'El repositorio actual no soporta vinculación de datos en interfaces.'
      };
    }

    const bound = await repo.bindInterfaceDataUsage(
      {
        interfaceId,
        dataModelId: args.data_model_id || null,
        attributeId: args.attribute_id || attribute,
        schema: args.schema || 'public',
        tableName,
        tableLabel: args.table_label || tableName,
        attribute,
        type: args.data_type || 'TEXT',
        isPrimary: Boolean(args.is_primary),
        foreignKey: args.foreign_key || null
      },
      actor
    );

    if (bound?.rbac_denied) {
      return {
        ok: false,
        rbac_denied: true,
        code: 'RBAC_FORBIDDEN',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: bound.error || 'No tienes permiso para editar esta interfaz.'
      };
    }

    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `Campo "${tableName}.${attribute}" vinculado a la interfaz ${bound.interfaceTitle || interfaceId}.`,
      data: { binding: bound }
    };
  }

  if (operation === 'cleanup_redundant_tables') {
    return cleanupRedundantTables({ actor, args, repo });
  }

  if (operation === 'apply_data_model_fix') {
    const dataModelId = String(args.data_model_id || '').trim();
    const attribute = String(args.attribute || '').trim();
    const fixType = String(args.fix_type || 'set_foreign_key').trim();
    if (!dataModelId || !attribute) {
      return {
        ok: false,
        code: 'VALIDATION_ERROR',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: 'Se requieren data_model_id y attribute.'
      };
    }

    if (!repo.applyDataModelAttributeFix) {
      return {
        ok: false,
        code: 'UNSUPPORTED_REPO',
        tool_name: 'sdd_intelligence_tool',
        operation,
        error: 'El repositorio actual no soporta edición directa del modelado de datos.'
      };
    }

    const updated = await repo.applyDataModelAttributeFix(
      {
        dataModelId,
        attribute,
        fixType,
        foreignKey: args.foreign_key || null
      },
      actor
    );

    return {
      ok: true,
      tool_name: 'sdd_intelligence_tool',
      operation,
      summary: `Corrección "${fixType}" aplicada sobre ${updated.tableName || dataModelId}.${attribute}.`,
      data: { model: updated }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: 'sdd_intelligence_tool', operation, error: 'Operación no soportada.' };
}
