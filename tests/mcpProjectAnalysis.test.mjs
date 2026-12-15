import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlowVersionRow, buildProjectAnalysisRow, defaultAnalysisId } from '../mcp/projectAnalysisPayload.mjs';
import { flowToRow } from '../src/lib/flows/flowRows.js';
import { normalizeFlow } from '../src/lib/flows/flowModel.js';

const currentFlowRow = {
  ...flowToRow(
    normalizeFlow({
      id: 'F1',
      projectId: 'p1',
      code: 'PN-002',
      kind: 'business',
      name: 'Cotizar',
      module: 'Ventas',
      steps: [
        { id: 's1', type: 'start', label: 'Inicio', next: [{ to: 's2' }] },
        { id: 's2', type: 'end', label: 'Fin' }
      ]
    })
  ),
  version: 1
};

test('buildProjectAnalysisRow numera, valida y guarda hallazgos en snake_case', () => {
  const { row, analysis } = buildProjectAnalysisRow({
    input: { project_id: 'p1', title: 'Flujos', findings: [{ title: 'Uno', flow_codes: ['PN-004'], priority: 'P0' }] },
    siblings: [{ code: 'AN-001' }]
  });
  assert.equal(analysis.code, 'AN-002');
  assert.equal(row.id, defaultAnalysisId('p1', 'AN-002'));
  assert.equal(row.status, 'draft');
  assert.deepEqual(row.findings[0].flow_codes, ['PN-004']);
  assert.equal(row.findings[0].id, 'H-01');
});

test('buildProjectAnalysisRow conserva lo que no se envía al actualizar', () => {
  const existing = { id: 'A1', project_id: 'p1', code: 'AN-001', title: 'Viejo', summary: 'Resumen', status: 'published', findings: [{ id: 'H-01', title: 'x' }] };
  const { row } = buildProjectAnalysisRow({ input: { project_id: 'p1', id: 'A1', title: 'Nuevo' }, existing });
  assert.equal(row.id, 'A1');
  assert.equal(row.title, 'Nuevo');
  assert.equal(row.summary, 'Resumen');
  assert.equal(row.status, 'published');
  assert.equal(row.findings.length, 1);
});

test('buildProjectAnalysisRow rechaza código inválido y análisis sin título', () => {
  assert.throws(() => buildProjectAnalysisRow({ input: { project_id: 'p1', code: 'X-1', title: 't' } }), /no es válido/);
  assert.throws(() => buildProjectAnalysisRow({ input: { project_id: 'p1' } }), /título/);
});

test('buildFlowVersionRow copia la vigente y numera la propuesta', () => {
  const { row, isNewFlow } = buildFlowVersionRow({
    input: { project_id: 'p1', flow_code: 'PN-002', name: 'Cotizar mi sistema', change_summary: 'Nombre más claro' },
    currentFlowRow,
    analysisId: 'A1'
  });
  assert.equal(isNewFlow, false);
  assert.equal(row.flow_id, 'F1');
  assert.equal(row.version_number, 2);
  assert.equal(row.status, 'proposed');
  assert.equal(row.name, 'Cotizar mi sistema');
  assert.equal(row.module, 'Ventas');
  assert.equal(row.steps.length, 2);
  assert.equal(row.analysis_id, 'A1');
});

test('buildFlowVersionRow pide change_summary y no cambia el tipo', () => {
  assert.throws(() => buildFlowVersionRow({ input: { project_id: 'p1', name: 'x' }, currentFlowRow }), /change_summary/);
  assert.throws(
    () => buildFlowVersionRow({ input: { project_id: 'p1', kind: 'software', change_summary: 'x' }, currentFlowRow }),
    /no puede cambiarlo/
  );
});

test('buildFlowVersionRow para un proceso nuevo exige nombre y pasos y numera el código', () => {
  assert.throws(() => buildFlowVersionRow({ input: { project_id: 'p1', change_summary: 'x' } }), /nombre/);
  const steps = [
    { id: 'a', type: 'start', label: 'Inicio', next: [{ to: 'b' }] },
    { id: 'b', type: 'end', label: 'Fin' }
  ];
  const { row, isNewFlow } = buildFlowVersionRow({
    input: { project_id: 'p1', name: 'Entrar al portal', change_summary: 'Nuevo', steps },
    siblingCodes: [{ code: 'PN-002', kind: 'business' }, { code: 'PN-004', kind: 'business' }, { code: 'FS-009', kind: 'software' }]
  });
  assert.equal(isNewFlow, true);
  assert.equal(row.flow_code, 'PN-005');
  assert.equal(row.version_number, 1);
});

test('buildFlowVersionRow rechaza pasos repetidos y enlaces a pasos que no existen', () => {
  const base = { project_id: 'p1', name: 'x', change_summary: 'x' };
  assert.throws(
    () => buildFlowVersionRow({ input: { ...base, steps: [{ id: 'a', type: 'start' }, { id: 'a', type: 'end' }] } }),
    /mismo id/
  );
  assert.throws(
    () => buildFlowVersionRow({ input: { ...base, steps: [{ id: 'a', type: 'start', label: 'I', next: [{ to: 'zz' }] }, { id: 'b', type: 'end', label: 'F' }] } })
  );
});
