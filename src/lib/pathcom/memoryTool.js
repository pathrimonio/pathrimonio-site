import {
  MEMORY_SEARCH_LIMIT,
  MEMORY_TYPE_LABELS,
  buildMemoryRecord,
  summarizeMemoryForClient
} from './memory.js';

const TOOL = 'memory_tool';

const fail = (operation, code, error) => ({ ok: false, code, tool_name: TOOL, operation, error });

const listLine = (m) => `• ${MEMORY_TYPE_LABELS[m.type] || m.type}: ${m.title}${m.topic_key ? ` (${m.topic_key})` : ''}`;

export async function handleMemoryTool({ actor, operation, args = {}, repo }) {
  if (!actor?.userId) return fail(operation, 'AUTH_REQUIRED', 'Inicia sesión para usar la memoria de Pathcom.');
  if (typeof repo?.saveMemory !== 'function') {
    return fail(operation, 'MEMORY_UNAVAILABLE', 'La memoria de Pathcom no está disponible en este entorno.');
  }
  const projectId = args.project_id ?? null;

  if (operation === 'save_memory') {
    const built = buildMemoryRecord({ actor, projectId, args });
    if (!built.ok) return fail(operation, 'VALIDATION_ERROR', built.error);
    const { memory, updated } = await repo.saveMemory(built.memory);
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      summary: updated
        ? `Memoria actualizada (revisión ${memory.revision_count}): ${memory.title}.`
        : `Memoria guardada: ${memory.title}.`,
      data: { memory: summarizeMemoryForClient(memory), updated }
    };
  }

  if (operation === 'search_memory' || operation === 'list_memories') {
    const query = operation === 'search_memory' ? String(args.query || '').trim() : '';
    const memories = await repo.listMemories({
      userId: actor.userId,
      projectId,
      query,
      type: args.type || null,
      limit: Math.min(30, Number(args.limit) || MEMORY_SEARCH_LIMIT)
    });
    const header = memories.length
      ? `${memories.length} memoria(s)${query ? ` para "${query}"` : ''}:`
      : query
        ? `No hay memorias que coincidan con "${query}".`
        : 'Aún no hay memorias guardadas en este alcance.';
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      summary: [header, ...memories.map(listLine)].join('\n'),
      data: { memories: memories.map(summarizeMemoryForClient), total: memories.length }
    };
  }

  if (operation === 'forget_memory') {
    const id = String(args.memory_id || '').trim();
    if (!id) return fail(operation, 'VALIDATION_ERROR', 'Indica memory_id para olvidar una memoria.');
    const removed = await repo.forgetMemory({ userId: actor.userId, id });
    if (!removed) return fail(operation, 'NOT_FOUND', 'No encontré esa memoria entre las tuyas.');
    return { ok: true, tool_name: TOOL, operation, summary: 'Memoria olvidada.', data: { id } };
  }

  return fail(operation, 'UNKNOWN_OPERATION', 'Operación no soportada.');
}
