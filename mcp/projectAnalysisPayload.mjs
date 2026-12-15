import { FLOW_KINDS, nextCode, normalizeFlow, validateFlow } from '../src/lib/flows/flowModel.js';
import { flowFromRow } from '../src/lib/flows/flowRows.js';
import { buildProposal, versionFromRow, versionToRow } from '../src/lib/flows/flowVersions.js';
import { analysisFromRow, analysisToRow, nextAnalysisCode, normalizeAnalysis, validateAnalysis } from '../src/lib/analysis/projectAnalysis.js';
import { defaultFlowId, stepFromInput } from './businessFlowsPayload.mjs';

const pick = (value, fallback) => (value !== undefined ? value : fallback);

const projectSlug = (projectId) => String(projectId).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function defaultAnalysisId(projectId, code) {
  return `ANALYSIS-${projectSlug(projectId)}-${code}`;
}

export function findingFromInput(finding = {}) {
  return {
    id: finding.id,
    area: finding.area,
    kind: finding.kind,
    severity: finding.severity,
    priority: finding.priority,
    title: finding.title,
    detail: finding.detail,
    evidence: finding.evidence,
    recommendation: finding.recommendation,
    flowCodes: finding.flow_codes
  };
}

// existing: fila actual de project_analyses (o null); siblings: filas {code} del proyecto para numerar.
export function buildProjectAnalysisRow({ input, existing = null, siblings = [] }) {
  const current = existing ? analysisFromRow(existing) : null;
  const code = pick(input.code, current?.code) || nextAnalysisCode(siblings);
  if (!/^AN-\d+$/.test(code)) throw new Error(`El código "${code}" no es válido para un análisis; usa AN-001, AN-002…`);
  const analysis = normalizeAnalysis({
    id: current?.id || input.id || defaultAnalysisId(input.project_id, code),
    projectId: input.project_id,
    code,
    title: pick(input.title, current?.title),
    scope: pick(input.scope, current?.scope),
    summary: pick(input.summary, current?.summary),
    status: pick(input.status, current?.status ?? 'draft'),
    findings: input.findings !== undefined ? input.findings.map(findingFromInput) : current?.findings || [],
    author: pick(input.author, current?.author ?? null)
  });
  const problems = validateAnalysis(analysis);
  if (problems.length) throw new Error(problems.join(' '));
  return { row: analysisToRow(analysis), analysis };
}

const FLOW_FIELDS = [
  ['name', 'name'],
  ['objective', 'objective'],
  ['module', 'module'],
  ['trigger_event', 'triggerEvent'],
  ['expected_outcome', 'expectedOutcome'],
  ['owner_actor_id', 'ownerActorId'],
  ['status', 'status'],
  ['implements_flow_id', 'implementsFlowId'],
  ['linked_story_ids', 'linkedStoryIds']
];

// currentFlowRow: fila vigente de business_flows (o null para un proceso nuevo);
// versionRows: versiones ya guardadas de ese proceso; siblingCodes: {code, kind} de procesos y propuestas del proyecto.
export function buildFlowVersionRow({ input, currentFlowRow = null, versionRows = [], siblingCodes = [], analysisId = null }) {
  const current = currentFlowRow ? flowFromRow(currentFlowRow) : null;
  const changeSummary = String(input.change_summary || '').trim();
  if (!changeSummary) throw new Error('change_summary es obligatorio: di qué cambia y por qué.');

  const kind = current?.kind || input.kind || 'business';
  if (current && input.kind && input.kind !== current.kind) {
    throw new Error(`${current.code} es de tipo "${current.kind}"; una versión no puede cambiarlo.`);
  }
  const prefix = FLOW_KINDS[kind].codePrefix;
  const code = current?.code || input.flow_code || nextCode(prefix, siblingCodes.filter((s) => s.kind === kind));
  if (!new RegExp(`^${prefix}-\\d+$`).test(code)) throw new Error(`El código "${code}" no es válido; usa ${prefix}-001, ${prefix}-002…`);

  const merged = { ...(current || {}), id: current?.id || defaultFlowId(input.project_id, code), projectId: input.project_id, code, kind };
  for (const [inputKey, flowKey] of FLOW_FIELDS) {
    if (input[inputKey] !== undefined) merged[flowKey] = input[inputKey];
  }
  if (input.steps !== undefined) merged.steps = input.steps.map(stepFromInput);
  const proposed = normalizeFlow(merged);
  if (!proposed.name) throw new Error('La versión necesita un nombre (name) cuando el proceso es nuevo.');
  if (!proposed.steps.length) throw new Error('La versión necesita pasos (steps) cuando el proceso es nuevo.');

  const ids = proposed.steps.map((s) => s.id);
  const dupes = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dupes.length) throw new Error(`Hay pasos con el mismo id: ${[...new Set(dupes)].join(', ')}.`);
  const issues = validateFlow(proposed);
  const dangling = issues.filter((i) => i.code === 'DANGLING_NEXT');
  if (dangling.length) throw new Error(dangling.map((i) => i.message).join(' '));

  const version = buildProposal({
    proposedFlow: proposed,
    currentFlow: current,
    versions: versionRows.map(versionFromRow),
    analysisId,
    changeSummary,
    author: input.author || null
  });
  return { row: versionToRow(version), version, issues, isNewFlow: !current };
}
