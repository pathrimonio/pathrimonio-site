export const ACTIVITY_VIEWS = [
  { id: 'all', label: 'Todo', icon: 'timeline' },
  { id: 'inbox', label: 'Buzón', icon: 'inbox' },
  { id: 'progress', label: 'Avances', icon: 'schedule' },
  { id: 'audit', label: 'Bitácora', icon: 'history' }
];

const ACTIVITY_VIEW_IDS = ACTIVITY_VIEWS.map((v) => v.id);
const ACTIVITY_VIEW_STORAGE_KEY = 'pathrimonio_activity_view_v1';

export function readActivityView() {
  try {
    const saved = localStorage.getItem(ACTIVITY_VIEW_STORAGE_KEY);
    return ACTIVITY_VIEW_IDS.includes(saved) ? saved : 'all';
  } catch {
    return 'all';
  }
}

export function rememberActivityView(view) {
  if (!ACTIVITY_VIEW_IDS.includes(view)) return;
  try {
    localStorage.setItem(ACTIVITY_VIEW_STORAGE_KEY, view);
  } catch {
    // Sin almacenamiento la vista vuelve a «Todo» en la próxima visita.
  }
}

// La bitácora guarda el proyecto en metadata.project_id cuando lo registra un agente por MCP,
// y en target_id cuando lo registra el propio portal.
export const auditLogProjectId = (log) => log?.metadata?.project_id || log?.target_id || null;

// Cada archivo que un agente sincroniza deja una fila: en la línea general taparían los cambios con sentido.
// Siguen visibles en la vista Bitácora.
export const ROUTINE_AUDIT_TYPES = ['mcp_file_sync'];

// Se filtra en la consulta y no después: con un tope de filas, una sesión larga de sincronizaciones dejaría fuera los cierres.
export const excludeRoutineAudit = (query) =>
  ROUTINE_AUDIT_TYPES.reduce((q, type) => q.neq('action_type', type), query);

const timeOf = (iso) => {
  const t = new Date(iso || 0).getTime();
  return Number.isFinite(t) ? t : 0;
};

const inPortalProject = (projectId) => (rowProjectId) =>
  !projectId || projectId === 'all' || rowProjectId === projectId;

/**
 * Une el buzón, los avances con hora y la bitácora de agentes en una sola línea, de lo más reciente a lo más antiguo.
 * Los avances son de la ruta del usuario y no llevan proyecto, así que se muestran en cualquier proyecto.
 */
export function buildActivityFeed({
  inboxItems = [],
  pathLogs = [],
  auditLogs = [],
  projectId = 'all',
  limit = 80,
  includeRoutineAudit = false
} = {}) {
  const matchesProject = inPortalProject(projectId);

  const inbox = inboxItems
    .filter((item) => matchesProject(item.project_id))
    .map((item) => ({
      key: `inbox:${item.id}`,
      kind: 'inbox',
      at: item.created_at,
      title: item.title,
      tag: item.type === 'suggestion' ? 'Sugerencia' : 'Reporte',
      detail: item.module || null,
      projectId: item.project_id || null
    }));

  const progress = pathLogs.map((log, idx) => ({
    key: `progress:${log.id || log.log_id || idx}`,
    kind: 'progress',
    at: log.recorded_at || log.created_at,
    title: log.title || log.content,
    tag: String(log.source || 'WEB').toUpperCase() === 'PATHWAY' ? 'Pathway' : 'Avance',
    detail: Number.isFinite(Number(log.progress_percent)) ? `${Number(log.progress_percent)}%` : null,
    projectId: null
  }));

  const audit = auditLogs
    .filter((log) => matchesProject(auditLogProjectId(log)))
    .filter((log) => includeRoutineAudit || !ROUTINE_AUDIT_TYPES.includes(log.action_type))
    .map((log) => ({
      key: `audit:${log.id}`,
      kind: 'audit',
      at: log.created_at,
      title: log.summary,
      tag: log.action_type || 'cambio',
      detail: log.actor_email || null,
      projectId: auditLogProjectId(log)
    }));

  return [...inbox, ...progress, ...audit]
    .filter((entry) => entry.title)
    .sort((a, b) => timeOf(b.at) - timeOf(a.at))
    .slice(0, limit);
}
