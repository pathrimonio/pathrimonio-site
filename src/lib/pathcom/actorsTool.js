import { planActorMerge } from './actorMerge.js';

const TOOL = 'sdd_intelligence_tool';

export async function handleMergeDuplicateActors({ actor, args, repo }) {
  const operation = 'merge_duplicate_actors';
  const fail = (code, error, extra = {}) => ({ ok: false, code, tool_name: TOOL, operation, error, ...extra });
  const projectId = String(args.project_id || '').trim();
  if (!projectId || projectId === 'all') return fail('PROJECT_REQUIRED', 'Elige un proyecto para unificar sus roles.');
  if (!repo?.mergeActorRecords || !repo.listPortalWorkspaceSnapshot) return fail('UNSUPPORTED_REPO', 'Este entorno no puede unificar fichas de roles.');

  const workspace = (await repo.listPortalWorkspaceSnapshot({ projectId, actor })) || {};
  const { groups, error } = planActorMerge({ workspace, projectId, args });
  if (error) return fail('NOTHING_TO_MERGE', error);

  const merged = [];
  const failed = [];
  for (const group of groups) {
    const removeIds = group.remove.map((a) => String(a.id));
    try {
      const saved = await repo.mergeActorRecords({ projectId, keepId: String(group.keep.id), removeIds, patch: group.patch }, actor);
      if (saved?.rbac_denied) return fail('RBAC_FORBIDDEN', saved.error, { rbac_denied: true });
      merged.push({ name: group.name, kept_id: group.keep.id, removed_ids: removeIds });
    } catch (err) {
      failed.push({ name: group.name, reason: err?.message || 'Error sin detalle' });
    }
  }

  const failedText = failed.map((f) => `«${f.name}»: ${f.reason}`).join('; ');
  const data = { project_id: projectId, merged, failed };
  if (!merged.length) return fail('MERGE_FAILED', `No se unificó ningún rol. ${failedText}`, { data });
  return {
    ok: true,
    tool_name: TOOL,
    operation,
    summary: `Unifiqué ${merged.map((m) => `«${m.name}» (queda ${m.kept_id}; eliminé ${m.removed_ids.join(', ')})`).join('; ')}. Sus procesos y pantallas apuntan a la ficha que queda.${failed.length ? ` No pude unificar ${failedText}` : ''}`,
    data
  };
}
