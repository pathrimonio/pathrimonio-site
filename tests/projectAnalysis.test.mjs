import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analysisFromRow,
  analysisToRow,
  createAnalysis,
  filterFindings,
  nextAnalysisCode,
  normalizeAnalysis,
  normalizeFinding,
  sortFindings,
  summarizeFindings,
  validateAnalysis
} from '../src/lib/analysis/projectAnalysis.js';

const findings = [
  { id: 'H-03', area: 'Cotizar', kind: 'confuso', severity: 'baja', priority: 'P3', title: 'Texto poco claro' },
  { id: 'H-01', area: 'Entrar', kind: 'falla', severity: 'critica', priority: 'P0', title: 'No deja entrar' },
  { id: 'H-02', area: 'Entrar', kind: 'hueco', severity: 'alta', priority: 'P0', title: 'Falta recuperar la cuenta', flow_codes: ['PN-004'] }
].map(normalizeFinding);

test('normalizeFinding completa valores por defecto y acepta flow_codes', () => {
  const f = normalizeFinding({ title: '  Algo  ', kind: 'RIESGO', severity: 'rara', flow_codes: ['PN-001', ''] }, 4);
  assert.equal(f.id, 'H-05');
  assert.equal(f.title, 'Algo');
  assert.equal(f.kind, 'riesgo');
  assert.equal(f.severity, 'media');
  assert.equal(f.priority, 'P2');
  assert.equal(f.area, 'General');
  assert.deepEqual(f.flowCodes, ['PN-001']);
});

test('nextAnalysisCode sigue la numeración AN-###', () => {
  assert.equal(nextAnalysisCode([]), 'AN-001');
  assert.equal(nextAnalysisCode([{ code: 'AN-002' }, { code: 'AN-010' }, { code: 'X-99' }]), 'AN-011');
  const a = createAnalysis({ projectId: 'p1', analyses: [{ code: 'AN-001' }] });
  assert.equal(a.code, 'AN-002');
  assert.equal(a.status, 'draft');
});

test('validateAnalysis pide proyecto concreto, título y hallazgos con título único', () => {
  assert.deepEqual(validateAnalysis(normalizeAnalysis({ projectId: 'p1', title: 'Ok', findings })), []);
  const problems = validateAnalysis(
    normalizeAnalysis({ projectId: 'all', findings: [{ id: 'H-01', title: 'a' }, { id: 'H-01', title: '' }] })
  );
  assert.ok(problems.some((p) => p.includes('proyecto concreto')));
  assert.ok(problems.some((p) => p.includes('título')));
  assert.ok(problems.some((p) => p.includes('repetido')));
});

test('sortFindings ordena por prioridad, gravedad y código', () => {
  assert.deepEqual(sortFindings(findings).map((f) => f.id), ['H-01', 'H-02', 'H-03']);
});

test('summarizeFindings cuenta por prioridad, gravedad, tipo y área', () => {
  const s = summarizeFindings(findings);
  assert.equal(s.total, 3);
  assert.equal(s.byPriority.P0, 2);
  assert.equal(s.byPriority.P3, 1);
  assert.equal(s.bySeverity.critica, 1);
  assert.equal(s.byKind.hueco, 1);
  assert.deepEqual(s.areas, ['Cotizar', 'Entrar']);
});

test('filterFindings combina filtros y búsqueda', () => {
  assert.deepEqual(filterFindings(findings, { area: 'Entrar' }).map((f) => f.id), ['H-01', 'H-02']);
  assert.deepEqual(filterFindings(findings, { query: 'recuperar' }).map((f) => f.id), ['H-02']);
  assert.deepEqual(filterFindings(findings, { priority: 'P3', kind: 'confuso' }).map((f) => f.id), ['H-03']);
  assert.equal(filterFindings(findings, { severity: 'media' }).length, 0);
});

test('analysisToRow y analysisFromRow conservan el análisis', () => {
  const analysis = normalizeAnalysis({ id: 'A1', projectId: 'p1', code: 'AN-001', title: 'Flujos', status: 'published', findings });
  const row = analysisToRow(analysis);
  assert.equal(row.project_id, 'p1');
  assert.deepEqual(row.findings[2].flow_codes, ['PN-004']);
  assert.equal('flowCodes' in row.findings[0], false);
  const back = analysisFromRow({ ...row, created_at: 't1', updated_at: 't2' });
  assert.equal(back.title, 'Flujos');
  assert.equal(back.status, 'published');
  assert.deepEqual(back.findings, analysis.findings);
});
