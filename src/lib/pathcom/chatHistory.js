export const CHAT_HISTORY_LIMIT = 40;

// 'all' es el alcance "Todos los proyectos" del selector: se guarda como conversación general (project_id null).
export function normalizeChatProjectId(projectId) {
  const id = String(projectId ?? '').trim();
  return id && id !== 'all' ? id : null;
}

export function filterChatHistory(messages, { userId = null, projectId = null, limit = CHAT_HISTORY_LIMIT } = {}) {
  const scopeId = normalizeChatProjectId(projectId);
  return (Array.isArray(messages) ? messages : [])
    .filter((m) => (m.user_id ?? null) === (userId ?? null) && normalizeChatProjectId(m.project_id) === scopeId)
    .slice(-limit);
}

export function buildChatTurnMessages({ actor, projectId, message, turnResult, now = Date.now() }) {
  const base = {
    user_id: actor.userId,
    role_code: actor.roleCode,
    project_id: normalizeChatProjectId(projectId)
  };
  return [
    {
      ...base,
      id: `PMSG-${now}-U`,
      sender: 'user',
      content: message,
      tool_executions: [],
      rbac_denied: false,
      created_at: new Date(now).toISOString()
    },
    {
      ...base,
      id: `PMSG-${now}-A`,
      sender: 'assistant',
      content: turnResult.reply_text,
      tool_executions: turnResult.tool_executions || [],
      rbac_denied: Boolean(turnResult.rbac_denied),
      created_at: new Date(now + 1).toISOString()
    }
  ];
}
