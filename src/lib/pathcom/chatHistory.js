import { stripSystemNotices } from './agent/replyGuard.js';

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

const TOOL_NOTE_MAX_CHARS = 600;

/** Códigos y resultados de un turno, para que el siguiente entienda «borra el segundo» sin repetir la consulta. */
export function describeTurnTools(toolExecutions) {
  const notes = (Array.isArray(toolExecutions) ? toolExecutions : [])
    .map((t) => String((t?.ok ? t.summary : t?.error) || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  return notes.join(' | ').slice(0, TOOL_NOTE_MAX_CHARS);
}

export function withToolNotes(message) {
  if (!message || message.sender === 'user' || message.role === 'user') return message;
  const note = message.tool_note || describeTurnTools(message.tool_executions);
  const content = message.content ? stripSystemNotices(message.content) : message.content;
  return { ...message, content: note ? `${content}\n(Datos consultados en ese turno: ${note})` : content };
}

export const CLIENT_HISTORY_MAX_MESSAGES = 12;
const CLIENT_HISTORY_MAX_CHARS = 4000;

// Lo que el usuario ve en pantalla es el contexto al que se refiere ("1", "la segunda"): se acota en tamaño y
// solo se aceptan turnos user/assistant para que el cliente no pueda inyectar mensajes de sistema.
export function sanitizeClientHistory(raw, { max = CLIENT_HISTORY_MAX_MESSAGES } = {}) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m) => m && (m.sender === 'user' || m.sender === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-max)
    .map((m) => {
      const note = m.sender === 'assistant' ? String(m.tool_note || describeTurnTools(m.tool_executions)).slice(0, TOOL_NOTE_MAX_CHARS) : '';
      return { sender: m.sender, content: m.content.slice(0, CLIENT_HISTORY_MAX_CHARS), ...(note ? { tool_note: note } : {}) };
    });
}

export function pickTurnHistory({ clientHistory = [], storedHistory = [] } = {}) {
  return clientHistory.length ? clientHistory : storedHistory;
}

// La bienvenida y los errores de conexión son solo de la interfaz: no forman parte de la conversación.
export function toClientHistoryPayload(messages) {
  return sanitizeClientHistory(
    (Array.isArray(messages) ? messages : []).filter((m) => !String(m?.id || '').includes('welcome') && !String(m?.id || '').includes('-err-'))
  );
}

// El servidor es la fuente principal; si no devolvió nada (persistencia caída o sin migrar) se usa la copia del navegador.
export function pickDisplayedHistory({ serverMessages = [], localMessages = [] } = {}) {
  return serverMessages.length ? serverMessages : localMessages;
}
