export const ANALYSIS_STATUSES = {
  draft: 'Borrador',
  published: 'Publicado',
  archived: 'Archivado'
};

export const FINDING_KINDS = {
  falla: { label: 'Falla', hint: 'Algo que no funciona como dice' },
  hueco: { label: 'Falta', hint: 'Algo que la persona necesita y no existe' },
  confuso: { label: 'Confuso', hint: 'Funciona, pero la persona no lo entiende' },
  riesgo: { label: 'Riesgo', hint: 'Puede causar daño, pérdida o un problema legal' }
};

export const FINDING_SEVERITIES = {
  critica: { label: 'Crítica', rank: 0 },
  alta: { label: 'Alta', rank: 1 },
  media: { label: 'Media', rank: 2 },
  baja: { label: 'Baja', rank: 3 }
};

export const FINDING_PRIORITIES = {
  P0: 'Urgente',
  P1: 'Importante',
  P2: 'Mejora',
  P3: 'Detalle'
};

export const ANALYSIS_CODE_PREFIX = 'AN';

const text = (value) => String(value ?? '').trim();

const pick = (value, allowed, fallback) => {
  const key = text(value).toLowerCase();
  const match = Object.keys(allowed).find((k) => k.toLowerCase() === key);
  return match || fallback;
};

const uid = (prefix) => `${prefix}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`.toUpperCase();

export function normalizeFinding(finding = {}, index = 0) {
  return {
    id: text(finding.id) || `H-${String(index + 1).padStart(2, '0')}`,
    area: text(finding.area) || 'General',
    kind: pick(finding.kind, FINDING_KINDS, 'falla'),
    severity: pick(finding.severity, FINDING_SEVERITIES, 'media'),
    priority: pick(finding.priority, FINDING_PRIORITIES, 'P2'),
    title: text(finding.title),
    detail: text(finding.detail),
    evidence: text(finding.evidence),
    recommendation: text(finding.recommendation),
    flowCodes: (Array.isArray(finding.flowCodes) ? finding.flowCodes : Array.isArray(finding.flow_codes) ? finding.flow_codes : [])
      .map(text)
      .filter(Boolean)
  };
}

export function normalizeAnalysis(analysis = {}) {
  const findings = (Array.isArray(analysis.findings) ? analysis.findings : []).map(normalizeFinding);
  return {
    id: text(analysis.id) || uid('AN'),
    projectId: analysis.projectId ? String(analysis.projectId) : null,
    code: text(analysis.code),
    title: text(analysis.title),
    scope: text(analysis.scope),
    summary: text(analysis.summary),
    status: pick(analysis.status, ANALYSIS_STATUSES, 'draft'),
    findings,
    author: analysis.author || null,
    createdAt: analysis.createdAt || null,
    updatedAt: analysis.updatedAt || null
  };
}

export function nextAnalysisCode(analyses = []) {
  const pattern = new RegExp(`^${ANALYSIS_CODE_PREFIX}-(\\d+)$`, 'i');
  const max = analyses.reduce((acc, a) => {
    const match = pattern.exec(text(a?.code));
    return match ? Math.max(acc, Number(match[1])) : acc;
  }, 0);
  return `${ANALYSIS_CODE_PREFIX}-${String(max + 1).padStart(3, '0')}`;
}

export function createAnalysis({ projectId, analyses = [], author = null } = {}) {
  return normalizeAnalysis({ projectId, code: nextAnalysisCode(analyses), status: 'draft', author });
}

export function validateAnalysis(analysis) {
  const problems = [];
  if (!analysis.projectId || analysis.projectId === 'all') problems.push('Elige un proyecto concreto.');
  if (!analysis.title) problems.push('El análisis necesita un título.');
  const ids = new Set();
  analysis.findings.forEach((f) => {
    if (!f.title) problems.push(`El hallazgo ${f.id} no tiene título.`);
    if (ids.has(f.id)) problems.push(`El código ${f.id} está repetido.`);
    ids.add(f.id);
  });
  return problems;
}

const severityRank = (f) => FINDING_SEVERITIES[f.severity]?.rank ?? 9;
const priorityRank = (f) => Object.keys(FINDING_PRIORITIES).indexOf(f.priority);

export function sortFindings(findings) {
  return [...findings].sort(
    (a, b) => priorityRank(a) - priorityRank(b) || severityRank(a) - severityRank(b) || a.id.localeCompare(b.id, 'es', { numeric: true })
  );
}

export function summarizeFindings(findings = []) {
  const count = (key, allowed) =>
    Object.fromEntries(Object.keys(allowed).map((k) => [k, findings.filter((f) => f[key] === k).length]));
  return {
    total: findings.length,
    byPriority: count('priority', FINDING_PRIORITIES),
    bySeverity: count('severity', FINDING_SEVERITIES),
    byKind: count('kind', FINDING_KINDS),
    areas: Array.from(new Set(findings.map((f) => f.area))).sort((a, b) => a.localeCompare(b, 'es'))
  };
}

export function filterFindings(findings = [], { priority = '', severity = '', kind = '', area = '', query = '' } = {}) {
  const q = text(query).toLowerCase();
  return sortFindings(
    findings.filter(
      (f) =>
        (!priority || f.priority === priority) &&
        (!severity || f.severity === severity) &&
        (!kind || f.kind === kind) &&
        (!area || f.area === area) &&
        (!q || `${f.id} ${f.title} ${f.detail} ${f.recommendation} ${f.area}`.toLowerCase().includes(q))
    )
  );
}

export const analysisFromRow = (row) =>
  normalizeAnalysis({
    id: row.id,
    projectId: row.project_id,
    code: row.code,
    title: row.title,
    scope: row.scope,
    summary: row.summary,
    status: row.status,
    findings: row.findings,
    author: row.author,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  });

const findingToRow = (f) => ({
  id: f.id,
  area: f.area,
  kind: f.kind,
  severity: f.severity,
  priority: f.priority,
  title: f.title,
  detail: f.detail,
  evidence: f.evidence,
  recommendation: f.recommendation,
  flow_codes: f.flowCodes
});

export const analysisToRow = (analysis) => ({
  id: analysis.id,
  project_id: analysis.projectId,
  code: analysis.code,
  title: analysis.title,
  scope: analysis.scope || '',
  summary: analysis.summary || '',
  status: analysis.status,
  findings: (analysis.findings || []).map(findingToRow),
  author: analysis.author || null
});
