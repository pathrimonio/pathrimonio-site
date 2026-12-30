/**
 * Qué datos del portal cambia cada operación de Pathcom. Lo usa el cliente para recargar solo lo que cambió
 * y el formateador de respuestas para saber si en el turno se aplicó algo de verdad.
 */
export const WORKSPACE_CHANGED_EVENT = 'pathrimonio:workspace-changed';

const MUTATIONS = {
  flows_tool: { create_flow: ['flows'], create_rule: ['rules'], delete_flow: ['flows'], move_flow: ['flows'], reassign_role: ['flows'] },
  sdd_intelligence_tool: {
    register_missing_actor: ['actors'],
    merge_duplicate_actors: ['actors', 'flows', 'interfaces'],
    bind_data_to_interface: ['interfaces'],
    apply_data_model_fix: ['dataModels'],
    cleanup_redundant_tables: ['dataModels']
  },
  projects_ops_tool: { update_project_draft: ['projects'] },
  site_cms_tool: { create_section_draft: ['projects'], request_publish: ['projects'] },
  path_log_tool: { create_log: ['pathLogs'] },
  memory_tool: { save_memory: ['memory'], forget_memory: ['memory'] },
  formalia_canvas_tool: { group_subprocesses: ['formaliaCanvases'] },
  stories_tool: { create_stories: ['stories'] }
};

export function entitiesChangedBy(execution) {
  if (!execution?.ok || execution.pending_confirmation || execution.data?.already_applied) return [];
  if (Array.isArray(execution.data?.results)) return [...new Set(execution.data.results.flatMap(entitiesChangedBy))];
  const entities = MUTATIONS[execution.tool_name]?.[execution.operation] || [];
  // cleanup_redundant_tables informa en data.applied las tablas que de verdad retiró; vacío = solo propuso o encoló.
  if (execution.operation === 'cleanup_redundant_tables' && Array.isArray(execution.data?.applied) && !execution.data.applied.length) return [];
  if (execution.operation === 'group_subprocesses' && !execution.data?.linked?.length) return [];
  if (execution.operation === 'create_stories' && !execution.data?.created?.length) return [];
  return entities;
}

export const isAppliedChange = (execution) => entitiesChangedBy(execution).length > 0;

/** «confirmo todos» aplica varios cambios en una sola ejecución: se listan las operaciones que de verdad cambiaron algo. */
export const appliedOperations = (execution) =>
  Array.isArray(execution?.data?.results) ? execution.data.results.flatMap(appliedOperations) : isAppliedChange(execution) ? [execution.operation] : [];

/** Resume los cambios reales de un turno: qué entidades y en qué proyectos. */
export function describeWorkspaceChanges(toolExecutions = [], contextProjectId = null) {
  const entities = new Set();
  const projectIds = new Set();
  for (const execution of toolExecutions || []) {
    const changed = entitiesChangedBy(execution);
    if (!changed.length) continue;
    changed.forEach((e) => entities.add(e));
    const data = execution.data || {};
    (data.results || []).forEach((r) => r.data?.target_project_id && projectIds.add(String(r.data.target_project_id)));
    [data.project_id, data.target_project_id, contextProjectId].filter((p) => p && p !== 'all').forEach((p) => projectIds.add(String(p)));
  }
  return { changed: entities.size > 0, entities: [...entities], projectIds: [...projectIds] };
}
