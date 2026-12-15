import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeFlow } from '../src/lib/flows/flowModel.js';
import { flowFromRow, flowToRow } from '../src/lib/flows/flowRows.js';
import {
  buildProposal,
  describeDiff,
  diffFlows,
  nextVersionNumber,
  normalizeVersion,
  versionFromRow,
  versionToFlow,
  versionToRow,
  versionsOfFlow
} from '../src/lib/flows/flowVersions.js';

const current = normalizeFlow({
  id: 'F1',
  projectId: 'p1',
  code: 'PN-002',
  kind: 'business',
  name: 'Cotizar',
  version: 2,
  steps: [
    { id: 's1', type: 'start', label: 'Inicio', next: [{ to: 's2' }] },
    { id: 's2', type: 'task', label: 'Llenar datos', next: [{ to: 's3' }] },
    { id: 's3', type: 'end', label: 'Fin' }
  ]
});

const proposed = normalizeFlow({
  ...current,
  name: 'Cotizar mi sistema',
  steps: [
    { id: 's1', type: 'start', label: 'Inicio', next: [{ to: 's2' }] },
    { id: 's2', type: 'task', label: 'Llenar datos básicos', next: [{ to: 's4' }] },
    { id: 's4', type: 'task', label: 'Ver precio', next: [{ to: 's3' }] },
    { id: 's3', type: 'end', label: 'Fin' }
  ]
});

test('normalizeFlow guarda versión 1 por defecto', () => {
  assert.equal(normalizeFlow({ name: 'x' }).version, 1);
  assert.equal(normalizeFlow({ name: 'x', version: 0 }).version, 1);
  assert.equal(current.version, 2);
});

test('flowToRow no escribe la versión y flowFromRow sí la lee', () => {
  assert.equal('version' in flowToRow(current), false);
  assert.equal(flowFromRow({ ...flowToRow(current), version: 3 }).version, 3);
});

test('diffFlows separa datos, pasos nuevos, quitados y cambiados', () => {
  const diff = diffFlows(current, proposed);
  assert.equal(diff.isNew, false);
  assert.equal(diff.hasChanges, true);
  assert.deepEqual(diff.fields.map((f) => f.field), ['name']);
  assert.deepEqual(diff.steps.added.map((s) => s.id), ['s4']);
  assert.deepEqual(diff.steps.removed, []);
  assert.deepEqual(diff.steps.changed.map((c) => c.step.id), ['s2']);
  assert.match(describeDiff(diff), /1 dato/);
  assert.match(describeDiff(diff), /1 paso nuevo/);
  assert.equal(diffFlows(current, current).hasChanges, false);
  assert.equal(describeDiff(diffFlows(null, proposed)), 'Proceso nuevo');
});

test('buildProposal numera después de la vigente y de las propuestas previas', () => {
  const first = buildProposal({ proposedFlow: proposed, currentFlow: current, changeSummary: 'Más simple' });
  assert.equal(first.versionNumber, 3);
  assert.equal(first.status, 'proposed');
  assert.equal(first.flowId, 'F1');
  assert.equal(first.flowCode, 'PN-002');
  assert.equal(first.changeSummary, 'Más simple');
  const second = buildProposal({ proposedFlow: proposed, currentFlow: current, versions: [first] });
  assert.equal(second.versionNumber, 4);
});

test('una propuesta de proceso nuevo no repite número con otra del mismo código', () => {
  const fresh = normalizeFlow({ id: 'F9', projectId: 'p1', code: 'PN-009', name: 'Nuevo', steps: proposed.steps });
  const a = buildProposal({ proposedFlow: fresh });
  assert.equal(a.versionNumber, 1);
  const b = buildProposal({ proposedFlow: fresh, versions: [a] });
  assert.equal(b.versionNumber, 2);
  assert.equal(nextVersionNumber(null, [a, b], 'PN-010'), 1);
});

test('versionsOfFlow filtra por proceso y ordena de la más nueva a la más vieja', () => {
  const v3 = normalizeVersion({ id: 'v3', flowId: 'F1', flowCode: 'PN-002', versionNumber: 3, name: 'a' });
  const v4 = normalizeVersion({ id: 'v4', flowId: 'F1', flowCode: 'PN-002', versionNumber: 4, name: 'a' });
  const other = normalizeVersion({ id: 'o', flowId: 'F2', flowCode: 'PN-003', versionNumber: 9, name: 'a' });
  assert.deepEqual(versionsOfFlow([v3, other, v4], current).map((v) => v.id), ['v4', 'v3']);
  assert.deepEqual(versionsOfFlow([v3, other, v4], 'PN-003').map((v) => v.id), ['o']);
});

test('versionToFlow muestra el proceso como quedaría al adoptarse', () => {
  const version = buildProposal({ proposedFlow: proposed, currentFlow: current, changeSummary: 'x' });
  const flow = versionToFlow(version, current);
  assert.equal(flow.id, 'F1');
  assert.equal(flow.name, 'Cotizar mi sistema');
  assert.equal(flow.version, 3);
  assert.equal(flow.steps.length, 4);
});

test('versionToRow y versionFromRow conservan la versión', () => {
  const version = buildProposal({ proposedFlow: proposed, currentFlow: current, analysisId: 'AN1', changeSummary: 'x', author: 'Jhan' });
  const row = versionToRow(version);
  assert.equal(row.flow_code, 'PN-002');
  assert.equal(row.version_number, 3);
  assert.equal(row.analysis_id, 'AN1');
  assert.equal(row.owner_actor_id, null);
  const back = versionFromRow(row);
  assert.equal(back.versionNumber, 3);
  assert.equal(back.analysisId, 'AN1');
  assert.deepEqual(back.steps, version.steps);
});
