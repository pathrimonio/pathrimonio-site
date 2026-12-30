import { parseRiskConfirmation } from './proposalParser.js';
import { assessChangeRisk, buildDecisionRecord, changeFromProposal, changeFromToolCall, formatRiskForChat } from './changeRisk.js';

export const DECISION_CONFIRMATION_TTL_MS = 30 * 60 * 1000;

// Repos sin almacenamiento de decisiones (stubs de pruebas): la confirmación sigue funcionando dentro del proceso.
const volatileDecisions = new Map();

const makeDecisionId = () =>
  `DEC-${Date.now().toString(36).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`;

export async function saveDecision(repo, decision) {
  if (repo?.saveChangeDecision) return repo.saveChangeDecision(decision);
  volatileDecisions.set(decision.id, decision);
  return decision;
}

export async function getDecision(repo, id) {
  if (!id) return null;
  if (repo?.getChangeDecision) return repo.getChangeDecision(id);
  return volatileDecisions.get(id) || null;
}

export async function listDecisions(repo, query = {}) {
  if (repo?.listChangeDecisions) return repo.listChangeDecisions(query);
  return [...volatileDecisions.values()]
    .filter((d) => (!query.userId || d.user_id === query.userId) && (!query.status || d.status === query.status))
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
}

const PENDING_LOOKUP_LIMIT = 50;

/** Decisiones vigentes que un «confirmo» de esta persona aplicaría en el proyecto. */
export async function listActiveDecisions({ repo, actor, projectId = null }) {
  if (!actor?.userId) return [];
  const pending = await listDecisions(repo, { userId: actor.userId, status: 'pending_confirmation', limit: PENDING_LOOKUP_LIMIT });
  const scope = projectId && projectId !== 'all' ? String(projectId) : null;
  return pending.filter((d) => !isExpired(d) && (!scope || !d.project_id || d.project_id === scope));
}

// Pedir otra vez el mismo cambio reemplaza al anterior: si no, un «confirmo» encontraría dos iguales y no sabría cuál.
async function supersedeSameDecision({ repo, actor, decision }) {
  const same = (await listActiveDecisions({ repo, actor, projectId: decision.project_id })).filter(
    (d) => d.id !== decision.id && d.tool_name === decision.tool_name && d.operation === decision.operation && d.target_label === decision.target_label
  );
  for (const d of same) {
    await saveDecision(repo, { ...d, status: 'cancelled', decided_at: new Date().toISOString(), result_summary: `Reemplazada por ${decision.id}` });
  }
}

async function loadWorkspace({ repo, actor, projectId }) {
  if (!repo?.listPortalWorkspaceSnapshot) return {};
  try {
    return (await repo.listPortalWorkspaceSnapshot({ projectId: projectId || 'all', actor })) || {};
  } catch {
    return {};
  }
}

export async function assessToolCall({ repo, actor, toolName, operation, args }) {
  const change = changeFromToolCall(toolName, operation, args);
  if (!change) return null;
  const workspace = await loadWorkspace({ repo, actor, projectId: change.projectId });
  return assessChangeRisk({ change, workspace });
}

function withRisk(result, assessment, decisionId) {
  const data = result.data && typeof result.data === 'object' && !Array.isArray(result.data) ? result.data : {};
  return {
    ...result,
    summary: result.summary ? `${result.summary} · Riesgo ${assessment.levelLabel.toLowerCase()} (${assessment.score}/100).` : result.summary,
    data: { ...data, risk_assessment: assessment, decision_id: decisionId }
  };
}

/**
 * Evalúa el riesgo de un cambio antes de ejecutarlo. Con riesgo alto o crítico no ejecuta: deja la
 * decisión pendiente para que el usuario la confirme con change_risk_tool.confirm_change.
 * `confirmedDecision` solo llega desde confirm_change; nunca desde los argumentos del modelo.
 */
export async function runWithRiskGate({ actor, toolName, operation, args, repo, execute, confirmedDecision = null, source = 'chat', userTurn = null }) {
  const assessment = await assessToolCall({ repo, actor, toolName, operation, args });
  if (!assessment) return execute();

  // Sin saber cuál es, no se deja una decisión pendiente: al confirmarla se aplicaría un cambio cuyo riesgo nadie vio.
  if (assessment.ambiguousTargets.length && !confirmedDecision) {
    return { ok: false, code: 'AMBIGUOUS_TARGET', tool_name: toolName, operation, error: `No apliqué el cambio. ${assessment.summary}` };
  }

  if (assessment.blockedReason && !confirmedDecision) {
    return { ok: false, code: 'CHANGE_NOT_POSSIBLE', tool_name: toolName, operation, error: `No preparé ningún cambio. ${assessment.blockedReason}` };
  }

  const decisionId = confirmedDecision?.id || makeDecisionId();
  const base = { id: decisionId, actor, assessment, toolName, operation, args, source };

  if (assessment.requiresConfirmation && !confirmedDecision) {
    const decision = await saveDecision(repo, buildDecisionRecord({ ...base, status: 'pending_confirmation' }));
    await supersedeSameDecision({ repo, actor, decision });
    userTurn?.createdDecisionIds?.add(decisionId);
    return {
      ok: true,
      pending_confirmation: true,
      tool_name: toolName,
      operation,
      summary: `No apliqué el cambio todavía. ${assessment.summary} Responde «confirmo» para aplicarlo o «cancelar» para descartarlo (decisión ${decisionId}).`,
      data: { risk_assessment: assessment, decision_id: decisionId, decision }
    };
  }

  const result = await execute();
  const status = !result?.ok ? 'failed' : confirmedDecision ? 'confirmed_executed' : 'executed';
  await saveDecision(
    repo,
    buildDecisionRecord({
      ...base,
      status,
      resultSummary: result?.ok ? result.summary || null : result?.error || 'Error sin detalle'
    })
  );
  return result?.ok ? withRisk(result, assessment, decisionId) : { ...result, data: { ...(result?.data || {}), risk_assessment: assessment, decision_id: decisionId } };
}

const isExpired = (decision, now = Date.now()) => now - new Date(decision.created_at).getTime() > DECISION_CONFIRMATION_TTL_MS;

// `userCode` lo escribió la persona; `modelCode` lo eligió el modelo y no alcanza para decidir entre varias.
async function findPendingDecision({ repo, actor, userCode, modelCode, projectId }) {
  if (userCode) return { decision: await getDecision(repo, userCode) };
  const pending = (await listDecisions(repo, { userId: actor.userId, status: 'pending_confirmation', limit: 50 }))
    .filter((d) => !projectId || !d.project_id || d.project_id === projectId);
  const active = pending.filter((d) => !isExpired(d));
  if (active.length > 1) return { decision: null, candidates: active };
  if (modelCode) return { decision: await getDecision(repo, modelCode) };
  return { decision: active[0] || pending[0] || null };
}

async function confirmAll({ decisions, executeTool, projectId }) {
  const results = [];
  for (const d of [...decisions].reverse()) {
    results.push(await executeTool({ toolName: d.tool_name, operation: d.operation, args: d.args || {}, confirmedDecision: d }));
  }
  const text = results.map((r) => (r.ok ? r.summary : `No se aplicó ${r.operation}: ${r.error}`)).join(' ');
  const ok = results.some((r) => r.ok);
  return { ok, tool_name: 'change_risk_tool', operation: 'confirm_change', ...(ok ? { summary: text } : { code: 'CONFIRM_FAILED', error: text }), data: { project_id: projectId, results } };
}

export async function handleChangeRiskTool({ actor, operation, args, repo, executeTool, userTurn = null, scopeProjectId = null }) {
  const tool = 'change_risk_tool';
  if (!actor?.userId) {
    return { ok: false, code: 'AUTH_REQUIRED', tool_name: tool, operation, error: 'Inicia sesión para evaluar o confirmar cambios.' };
  }
  const projectId = args.project_id && args.project_id !== 'all' ? String(args.project_id) : null;

  if (operation === 'assess_change') {
    const change = changeFromProposal(args);
    const workspace = await loadWorkspace({ repo, actor, projectId });
    const assessment = assessChangeRisk({ change, workspace });
    const decision = await saveDecision(
      repo,
      buildDecisionRecord({ id: makeDecisionId(), actor, assessment, toolName: null, operation: null, args, status: 'assessed', source: 'proposal' })
    );
    return {
      ok: true,
      tool_name: tool,
      operation,
      summary: `Evaluación sin aplicar cambios. ${assessment.summary}`,
      data: { risk_assessment: assessment, decision_id: decision.id }
    };
  }

  if (operation === 'confirm_change' || operation === 'cancel_change') {
    // La confirmación se lee del mensaje de la persona: el modelo no puede confirmar por ella.
    const userDecision = parseRiskConfirmation(userTurn?.message);
    if (operation === 'confirm_change' && userDecision?.operation !== 'confirm_change') {
      return { ok: false, code: 'USER_CONFIRMATION_REQUIRED', tool_name: tool, operation, error: 'No apliqué nada: el último mensaje no es una confirmación. Si hay un cambio pendiente, se aplica cuando la persona responde «confirmo».' };
    }
    const pendingScope = scopeProjectId && scopeProjectId !== 'all' ? String(scopeProjectId) : projectId;
    if (operation === 'confirm_change' && userDecision.all) {
      const decisions = (await listActiveDecisions({ repo, actor, projectId: pendingScope })).filter((d) => !userTurn?.createdDecisionIds?.has(d.id));
      if (decisions.length) return confirmAll({ decisions, executeTool, projectId: pendingScope });
    }
    const { decision, candidates } = await findPendingDecision({
      repo,
      actor,
      userCode: userDecision?.decisionId || null,
      modelCode: args.decision_id || null,
      projectId: pendingScope
    });
    if (candidates) {
      const verb = operation === 'confirm_change' ? 'confirmo' : 'cancelar';
      const list = candidates.map((d) => `${d.id} (${d.change_label} «${d.target_label || ''}»)`).join('; ');
      return { ok: false, code: 'AMBIGUOUS_DECISION', tool_name: tool, operation, error: `Tienes ${candidates.length} cambios esperando confirmación: ${list}. Responde «${verb}» seguido del código, por ejemplo «${verb} ${candidates[0].id}»${operation === 'confirm_change' ? ', o «confirmo todos»' : ''}.` };
    }
    if (operation === 'confirm_change' && userTurn?.createdDecisionIds?.has(decision?.id)) {
      return { ok: false, code: 'USER_CONFIRMATION_REQUIRED', tool_name: tool, operation, error: `La decisión ${decision.id} se creó en este mismo mensaje: la persona debe ver sus riesgos y responder «confirmo».` };
    }
    if (!decision || decision.status !== 'pending_confirmation') {
      // Sin el estado real, el modelo inventa por qué no hubo nada que confirmar.
      const prior = decision
        ? ` La decisión ${decision.id} ya está en estado «${decision.status}»${decision.result_summary ? `: ${decision.result_summary}` : ''}.`
        : '';
      return { ok: false, code: 'NO_PENDING_DECISION', tool_name: tool, operation, error: `No tienes cambios esperando confirmación.${prior}`, data: { ...(decision ? { decision_status: decision.status, result_summary: decision.result_summary || null } : {}), next_step: 'Si la persona confirma un cambio que describiste antes, llama ahora a la herramienta que lo prepara y muéstrale el resultado. No le pidas que vuelva a escribir «confirmo» sin haberlo preparado.' } };
    }
    if (decision.user_id !== actor.userId) {
      return { ok: false, rbac_denied: true, code: 'RBAC_FORBIDDEN', tool_name: tool, operation, error: 'Solo quien pidió el cambio puede confirmarlo o cancelarlo.' };
    }
    if (operation === 'cancel_change') {
      const cancelled = await saveDecision(repo, { ...decision, status: 'cancelled', decided_at: new Date().toISOString() });
      return { ok: true, tool_name: tool, operation, summary: `Cambio descartado: ${decision.change_label} «${decision.target_label || ''}». No se modificó nada.`, data: { decision: cancelled } };
    }
    if (isExpired(decision)) {
      await saveDecision(repo, { ...decision, status: 'cancelled', decided_at: new Date().toISOString(), result_summary: 'Confirmación vencida' });
      return { ok: false, code: 'DECISION_EXPIRED', tool_name: tool, operation, error: 'La confirmación venció (30 min). Vuelve a pedir el cambio para reevaluar su riesgo con los datos actuales.' };
    }
    // Se ejecutan los argumentos guardados, no los que traiga el modelo, y el RBAC se vuelve a comprobar.
    const result = await executeTool({ toolName: decision.tool_name, operation: decision.operation, args: decision.args || {}, confirmedDecision: decision });
    return { ...result, confirmed_decision_id: decision.id };
  }

  if (operation === 'list_decisions') {
    const decisions = await listDecisions(repo, { userId: actor.userId, projectId, status: args.status || null, limit: Math.min(Number(args.limit) || 10, 50) });
    return {
      ok: true,
      tool_name: tool,
      operation,
      summary: decisions.length
        ? `${decisions.length} decisión(es) registradas: ${decisions.slice(0, 3).map((d) => `${d.change_label} «${d.target_label || ''}» (${d.risk_level}, ${d.status})`).join('; ')}.`
        : 'Aún no hay decisiones registradas en este proyecto.',
      data: { decisions }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: tool, operation, error: 'Operación no soportada.' };
}

export function describeRiskForReply(execResult) {
  const assessment = execResult?.data?.risk_assessment;
  if (!assessment) return '';
  const text = formatRiskForChat(assessment);
  return execResult.pending_confirmation ? `${text}\n¿Confirmas el cambio? Responde «confirmo» o «cancelar».` : text;
}
