import { isAllProjectsScope } from './formaliaCanvasTool.js';

const TOOL = 'stories_tool';
const MAX_NEW_STORIES = 15;
const MAX_TEXT = 400;
const PRIORITIES = new Set(['Alta', 'Media', 'Baja']);

const clean = (v, max = MAX_TEXT) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const sameText = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

export function normalizeStoryDrafts(raw = []) {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, MAX_NEW_STORIES)
    .map((s) => ({
      module: clean(s?.module, 120) || null,
      role: clean(s?.role, 160),
      action: clean(s?.action),
      benefit: clean(s?.benefit),
      priority: PRIORITIES.has(s?.priority) ? s.priority : 'Media',
      criteria: (Array.isArray(s?.criteria) ? s.criteria : []).map((c) => clean(c)).filter(Boolean).slice(0, 12)
    }))
    .filter((s) => s.role && s.action);
}

const PAGE_SIZE = 40;
const pageStart = (args) => Math.max(0, Math.floor(Number(args.offset) || 0));

/**
 * Las historias se escriben en la sección «Historias de usuario» del proyecto del selector, nunca en otro.
 * Solo se informan como creadas las que se releen de la base después de guardar.
 */
export async function handleStoriesTool({ actor, operation, args = {}, repo, scopeProjectId = null }) {
  const projectId = isAllProjectsScope(scopeProjectId) ? clean(args.project_id, 80) || null : String(scopeProjectId);
  if (!isAllProjectsScope(scopeProjectId) && args.project_id && args.project_id !== 'all' && String(args.project_id) !== projectId) {
    return { ok: false, code: 'OUT_OF_PROJECT_SCOPE', tool_name: TOOL, operation, error: `Solo puedo trabajar con historias del proyecto seleccionado (${projectId}).` };
  }
  if (!projectId) {
    return { ok: false, code: 'PROJECT_REQUIRED', tool_name: TOOL, operation, error: 'Elige un proyecto en el selector (o indica project_id) para trabajar con sus historias de usuario.' };
  }
  if (typeof repo?.listProjectStories !== 'function') {
    return { ok: false, code: 'NOT_SUPPORTED', tool_name: TOOL, operation, error: 'Este entorno no puede leer ni guardar historias de usuario.' };
  }

  const existing = await repo.listProjectStories({ projectId });

  if (operation === 'list_stories') {
    const start = pageStart(args);
    const page = existing.slice(start, start + PAGE_SIZE);
    const nextOffset = start + page.length < existing.length ? start + page.length : null;
    return {
      ok: true,
      tool_name: TOOL,
      operation,
      summary: `${existing.length} historia(s) de usuario en ${projectId}.${page.length < existing.length ? ` Se muestran ${page.length}, desde la ${start + 1}.` : ''}`,
      data: { project_id: projectId, stories: page, total: existing.length, next_offset: nextOffset }
    };
  }

  if (operation === 'create_stories') {
    if (!actor?.userId) {
      return { ok: false, code: 'AUTH_REQUIRED', tool_name: TOOL, operation, error: 'Inicia sesión para registrar historias de usuario.' };
    }
    const drafts = normalizeStoryDrafts(args.stories);
    if (!drafts.length) {
      return { ok: false, code: 'INVALID_ARGS', tool_name: TOOL, operation, error: 'Cada historia necesita al menos rol (role) y acción (action).' };
    }
    const duplicates = drafts.filter((d) => existing.some((e) => sameText(e.role, d.role) && sameText(e.action, d.action)));
    const fresh = drafts.filter((d) => !duplicates.includes(d));
    if (!fresh.length) {
      return {
        ok: true,
        tool_name: TOOL,
        operation,
        summary: `Esas ${drafts.length} historia(s) ya estaban registradas en ${projectId}; no se creó ninguna nueva.`,
        data: { project_id: projectId, created: [], already_applied: true, duplicates: duplicates.map((d) => d.action) }
      };
    }

    let result;
    try {
      result = await repo.createProjectStories({ projectId, stories: fresh, author: actor.userName || actor.userEmail || 'Pathcom' }, actor);
    } catch (err) {
      return { ok: false, code: 'SAVE_FAILED', tool_name: TOOL, operation, error: `No se registró ninguna historia: ${err?.message || 'error al guardar'}.` };
    }
    if (result?.rbac_denied) return { ok: false, rbac_denied: true, code: 'RBAC_FORBIDDEN', tool_name: TOOL, operation, error: result.error };

    const reread = await repo.listProjectStories({ projectId });
    const requestedIds = new Set((result?.ids || []).map(String));
    const created = reread.filter((s) => requestedIds.has(String(s.id)));
    const missing = [...requestedIds].filter((id) => !created.some((s) => String(s.id) === id));
    return {
      ok: created.length > 0,
      tool_name: TOOL,
      operation,
      ...(created.length ? {} : { code: 'NOT_SAVED', error: 'La base de datos no devolvió las historias tras guardarlas; no se registró ninguna.' }),
      summary: `Historias registradas y verificadas en ${projectId}: ${created.map((s) => s.id).join(', ') || 'ninguna'}.${duplicates.length ? ` Omitidas por estar ya registradas: ${duplicates.length}.` : ''}${missing.length ? ` No se pudieron verificar: ${missing.join(', ')}.` : ''}`,
      data: { project_id: projectId, created, duplicates: duplicates.map((d) => d.action), not_verified: missing }
    };
  }

  return { ok: false, code: 'UNKNOWN_OPERATION', tool_name: TOOL, operation, error: `Operación "${operation}" no soportada.` };
}
