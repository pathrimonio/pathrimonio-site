export const DECISION_LIST_LIMIT = 50;

export function upsertDecisionInList(list, decision) {
  const items = Array.isArray(list) ? list : [];
  const idx = items.findIndex((d) => d.id === decision.id);
  if (idx === -1) return [decision, ...items];
  const next = [...items];
  next[idx] = { ...items[idx], ...decision };
  return next;
}

export function filterDecisions(list, { userId = null, projectId = null, status = null, limit = DECISION_LIST_LIMIT, includeAllUsers = false } = {}) {
  const scopeId = projectId && projectId !== 'all' ? String(projectId) : null;
  return (Array.isArray(list) ? list : [])
    .filter((d) => includeAllUsers || !userId || d.user_id === userId)
    .filter((d) => !scopeId || d.project_id === scopeId)
    .filter((d) => !status || d.status === status)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
    .slice(0, Math.max(1, Math.min(Number(limit) || DECISION_LIST_LIMIT, 200)));
}

// Columnas de public.pathcom_change_decisions: el registro del motor ya usa estos nombres.
export const DECISION_COLUMNS = [
  'id',
  'user_id',
  'user_name',
  'project_id',
  'source',
  'tool_name',
  'operation',
  'args',
  'change_kind',
  'change_label',
  'target_label',
  'description',
  'risk_level',
  'risk_score',
  'reversible',
  'risks',
  'impact',
  'status',
  'result_summary',
  'created_at',
  'decided_at'
];

export const toDecisionRow = (decision) => Object.fromEntries(DECISION_COLUMNS.map((c) => [c, decision[c] ?? null]));
