import { redactSecrets } from '../security/redactSecrets.js';
import { normalizeChatProjectId } from './chatHistory.js';

export const MEMORY_TYPES = ['decision', 'preference', 'fact', 'requirement', 'risk', 'todo', 'summary'];
export const MEMORY_SCOPES = ['project', 'personal'];
export const MEMORY_CONTEXT_LIMIT = 12;
export const MEMORY_SEARCH_LIMIT = 10;
export const LOCAL_MEMORY_CAP = 300;

export const MEMORY_TYPE_LABELS = {
  decision: 'Decisión',
  preference: 'Preferencia',
  fact: 'Dato',
  requirement: 'Requisito',
  risk: 'Riesgo',
  todo: 'Pendiente',
  summary: 'Resumen'
};

const MAX_TITLE = 140;
const MAX_CONTENT = 2000;

const foldText = (value) =>
  String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

// Formato estilo Engram ("modelo-datos/clientes"): estable entre turnos para que la misma idea se actualice.
export function normalizeTopicKey(value) {
  const key = foldText(value)
    .replace(/[^a-z0-9/_-]+/g, '-')
    .replace(/-*\/-*/g, '/')
    .replace(/-{2,}/g, '-')
    .replace(/\/{2,}/g, '/')
    .replace(/^[-/]+|[-/]+$/g, '')
    .slice(0, 80);
  return key || null;
}

const memoryId = (now) => `MEM-${now}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;

export function buildMemoryRecord({ actor, projectId = null, args = {}, now = Date.now() }) {
  const title = redactSecrets(args.title || '').trim().slice(0, MAX_TITLE);
  const content = redactSecrets(args.content || args.title || '').trim().slice(0, MAX_CONTENT);
  if (!actor?.userId) return { ok: false, error: 'Inicia sesión para que Pathcom guarde memoria.' };
  if (!title || !content) return { ok: false, error: 'La memoria necesita título y contenido.' };

  const scope = MEMORY_SCOPES.includes(args.scope) ? args.scope : 'project';
  const scopedProjectId = scope === 'personal' ? null : normalizeChatProjectId(args.project_id ?? projectId);
  const iso = new Date(now).toISOString();
  return {
    ok: true,
    memory: {
      id: memoryId(now),
      user_id: actor.userId,
      project_id: scopedProjectId,
      scope,
      type: MEMORY_TYPES.includes(args.type) ? args.type : 'fact',
      title,
      content,
      topic_key: normalizeTopicKey(args.topic_key),
      pinned: Boolean(args.pinned),
      revision_count: 1,
      source: 'pathcom',
      created_at: iso,
      updated_at: iso,
      deleted_at: null
    }
  };
}

const sameTopic = (a, b) =>
  Boolean(a.topic_key) &&
  a.topic_key === b.topic_key &&
  a.user_id === b.user_id &&
  (a.project_id ?? null) === (b.project_id ?? null) &&
  !a.deleted_at;

export function upsertMemoryInList(list, memory) {
  const existing = list.find((m) => sameTopic(m, memory));
  if (!existing) return { list: [...list, memory].slice(-LOCAL_MEMORY_CAP), memory, updated: false };
  const merged = {
    ...existing,
    type: memory.type,
    title: memory.title,
    content: memory.content,
    scope: memory.scope,
    pinned: memory.pinned || existing.pinned,
    revision_count: (existing.revision_count || 1) + 1,
    updated_at: memory.updated_at
  };
  return { list: list.map((m) => (m.id === existing.id ? merged : m)), memory: merged, updated: true };
}

export function isMemoryVisible(memory, { userId, projectId }) {
  if (!memory || memory.deleted_at || memory.user_id !== userId) return false;
  if (memory.scope === 'personal') return true;
  return normalizeChatProjectId(memory.project_id) === normalizeChatProjectId(projectId);
}

const sortMemories = (a, b) =>
  Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || String(b.updated_at).localeCompare(String(a.updated_at));

export function searchMemoriesInList(list, { userId, projectId = null, query = '', type = null, limit = MEMORY_SEARCH_LIMIT } = {}) {
  const visible = (Array.isArray(list) ? list : []).filter(
    (m) => isMemoryVisible(m, { userId, projectId }) && (!type || m.type === type)
  );
  const terms = foldText(query).split(/[^a-z0-9]+/).filter((t) => t.length > 2);
  if (!terms.length) return visible.sort(sortMemories).slice(0, limit);

  return visible
    .map((m) => {
      const haystack = foldText(`${m.title} ${m.content} ${m.topic_key || ''}`);
      const titleText = foldText(m.title);
      const score = terms.reduce((acc, t) => acc + (haystack.includes(t) ? 1 : 0) + (titleText.includes(t) ? 1 : 0), 0);
      return { m, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || sortMemories(a.m, b.m))
    .slice(0, limit)
    .map((x) => x.m);
}

export function buildMemoryContextBlock(memories = [], { maxChars = 2400 } = {}) {
  if (!Array.isArray(memories) || memories.length === 0) return '';
  const lines = [];
  let used = 0;
  for (const m of memories) {
    const scopeTag = m.scope === 'personal' ? 'personal' : 'proyecto';
    const line = `• [${MEMORY_TYPE_LABELS[m.type] || m.type} · ${scopeTag}${m.topic_key ? ` · ${m.topic_key}` : ''}] ${m.title}: ${String(m.content).replace(/\s+/g, ' ')}`;
    if (used + line.length > maxChars) continue;
    lines.push(line);
    used += line.length;
  }
  return lines.join('\n');
}

export function summarizeMemoryForClient(memory) {
  return {
    id: memory.id,
    project_id: memory.project_id ?? null,
    scope: memory.scope,
    type: memory.type,
    title: memory.title,
    content: memory.content,
    topic_key: memory.topic_key ?? null,
    pinned: Boolean(memory.pinned),
    revision_count: memory.revision_count || 1,
    updated_at: memory.updated_at
  };
}
