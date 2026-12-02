export const INBOX_TYPES = [
  { id: 'report', label: 'Reporte / Bug', icon: 'bug_report', badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/35' },
  { id: 'suggestion', label: 'Sugerencia / Mejora', icon: 'lightbulb', badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' }
];

export const INBOX_STATUSES = [
  { id: 'open', label: 'Recibido', badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/35' },
  { id: 'in_review', label: 'En Revisión', badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/35' },
  { id: 'planned', label: 'Planificado', badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35' },
  { id: 'resolved', label: 'Resuelto', badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35' },
  { id: 'dismissed', label: 'Descartado', badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/35' }
];

export const INBOX_SEVERITIES = [
  { id: 'low', label: 'Baja', badgeClass: 'bg-slate-500/15 text-slate-300 border-slate-500/30' },
  { id: 'medium', label: 'Media', badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30' },
  { id: 'high', label: 'Alta', badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
  { id: 'critical', label: 'Crítica', badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/40' }
];

export const INBOX_ENVIRONMENTS = [
  { id: 'web', label: 'Web App' },
  { id: 'android', label: 'Android' },
  { id: 'ios', label: 'iOS' },
  { id: 'api', label: 'API / Backend' },
  { id: 'staging', label: 'Staging / Beta' },
  { id: 'production', label: 'Producción' }
];

export const INBOX_SOURCES = {
  portal: 'Portal',
  public_form: 'Formulario Público',
  api: 'API Externa'
};

const VALID_TYPES = new Set(INBOX_TYPES.map((t) => t.id));
const VALID_STATUSES = new Set(INBOX_STATUSES.map((s) => s.id));
const VALID_SEVERITIES = new Set(INBOX_SEVERITIES.map((s) => s.id));
const VALID_SOURCES = new Set(Object.keys(INBOX_SOURCES));

export function generateInboxItemId() {
  const year = new Date().getUTCFullYear();
  const suffix = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `BZN-${year}-${suffix}`;
}

export function validateInboxPayload(payload = {}) {
  const projectId = String(payload.project_id || payload.projectId || '').trim();
  const type = String(payload.type || 'report').trim().toLowerCase();
  const title = String(payload.title || '').trim();
  const description = String(payload.description || '').trim();
  const severity = String(payload.severity || 'medium').trim().toLowerCase();
  const status = String(payload.status || 'open').trim().toLowerCase();
  const source = String(payload.source || 'portal').trim().toLowerCase();
  const reporterName = String(payload.reporter_name || payload.reporterName || '').trim();
  const reporterEmail = String(payload.reporter_email || payload.reporterEmail || '').trim();

  if (!projectId || projectId === 'all') {
    return { ok: false, error: 'Debes seleccionar un proyecto válido para enviar al buzón.' };
  }
  if (!VALID_TYPES.has(type)) {
    return { ok: false, error: 'El tipo debe ser "report" o "suggestion".' };
  }
  if (title.length < 4) {
    return { ok: false, error: 'El título debe tener al menos 4 caracteres.' };
  }
  if (description.length < 10) {
    return { ok: false, error: 'La descripción debe tener al menos 10 caracteres.' };
  }
  if (!reporterName) {
    return { ok: false, error: 'Indica tu nombre o alias para registrar el reporte/sugerencia.' };
  }

  return {
    ok: true,
    value: {
      id: payload.id || generateInboxItemId(),
      project_id: projectId,
      type,
      title: title.slice(0, 180),
      description: description.slice(0, 4000),
      severity: VALID_SEVERITIES.has(severity) ? severity : 'medium',
      status: VALID_STATUSES.has(status) ? status : 'open',
      module: String(payload.module || '').trim().slice(0, 120),
      environment: String(payload.environment || 'web').trim().toLowerCase().slice(0, 40),
      app_version: String(payload.app_version || payload.appVersion || '').trim().slice(0, 40),
      source: VALID_SOURCES.has(source) ? source : 'portal',
      reporter_user_id: payload.reporter_user_id || payload.reporterUserId || null,
      reporter_name: reporterName.slice(0, 120),
      reporter_email: reporterEmail ? reporterEmail.slice(0, 160) : null,
      reporter_role: payload.reporter_role || payload.reporterRole || null,
      staff_response: payload.staff_response ? String(payload.staff_response).trim() : null,
      reviewed_by: payload.reviewed_by || null,
      reviewed_at: payload.reviewed_at || null,
      upvotes: Number.isFinite(Number(payload.upvotes)) ? Math.max(0, Number(payload.upvotes)) : 0,
      metadata_json: payload.metadata_json && typeof payload.metadata_json === 'object' ? payload.metadata_json : {}
    }
  };
}

export function filterInboxItems(items = [], filters = {}) {
  const {
    projectId = 'all',
    type = 'all',
    status = 'all',
    module = 'all',
    query = ''
  } = filters;
  const q = String(query || '').trim().toLowerCase();

  return (items || []).filter((item) => {
    if (projectId && projectId !== 'all' && item.project_id !== projectId) return false;
    if (type && type !== 'all' && item.type !== type) return false;
    if (status && status !== 'all' && item.status !== status) return false;
    if (module && module !== 'all' && (item.module || '') !== module) return false;
    if (q) {
      const hay = `${item.id || ''} ${item.title || ''} ${item.description || ''} ${item.reporter_name || ''} ${item.module || ''} ${item.staff_response || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export function computeInboxStats(items = []) {
  const list = items || [];
  return {
    total: list.length,
    open: list.filter((i) => i.status === 'open' || i.status === 'in_review').length,
    reports: list.filter((i) => i.type === 'report').length,
    suggestions: list.filter((i) => i.type === 'suggestion').length,
    resolved: list.filter((i) => i.status === 'resolved').length
  };
}
