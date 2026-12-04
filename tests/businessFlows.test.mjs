import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFlowMermaid,
  createFlow,
  createRule,
  createStep,
  nextCode,
  normalizeFlow,
  removeStep,
  validateFlow
} from '../src/lib/flows/flowModel.js';
import { computeFlowLayout } from '../src/lib/flows/flowLayout.js';
import { analyzeFlows } from '../src/lib/flows/flowAnalysis.js';
import { flowFromRow } from '../src/lib/flows/flowRows.js';
import { runPathcomWorkspaceIntelligence } from '../src/lib/pathcom/intelligenceAnalyzer.js';

function flowOf(kind, steps, extra = {}) {
  return normalizeFlow({ id: extra.id || `F-${kind}`, projectId: 'P1', kind, code: extra.code || 'PN-001', name: 'Flujo', steps, ...extra });
}

const linear = (ids, types = []) =>
  ids.map((id, i) => ({
    id,
    type: types[i] || (i === 0 ? 'start' : i === ids.length - 1 ? 'end' : 'system'),
    label: id,
    next: i < ids.length - 1 ? [{ to: ids[i + 1] }] : []
  }));

const codes = (issues) => issues.map((i) => i.code).sort();

test('nextCode continúa la numeración existente', () => {
  assert.equal(nextCode('PN', []), 'PN-001');
  assert.equal(nextCode('PN', [{ code: 'PN-002' }, { code: 'PN-010' }, { code: 'FS-099' }]), 'PN-011');
});

test('createFlow produce un flujo cerrado Inicio → paso → Fin con código del tipo', () => {
  const flow = createFlow({ projectId: 'P1', kind: 'software', flows: [{ kind: 'software', code: 'FS-003' }] });
  assert.equal(flow.code, 'FS-004');
  assert.deepEqual(flow.steps.map((s) => s.type), ['start', 'system', 'end']);
  assert.deepEqual(codes(validateFlow({ ...flow, name: 'Checkout' })), []);
  assert.equal(createRule({ projectId: 'P1', rules: [{ code: 'RN-007' }] }).code, 'RN-008');
});

test('validateFlow detecta pasos sin salida, inalcanzables, decisiones incompletas y conexiones colgantes', () => {
  const flow = flowOf('business', [
    { id: 'A', type: 'start', label: 'Inicio', next: [{ to: 'B' }] },
    { id: 'B', type: 'decision', label: '¿Aprobado?', next: [{ to: 'C' }] },
    { id: 'C', type: 'task', label: 'Revisar', next: [{ to: 'X' }] },
    { id: 'D', type: 'task', label: 'Huérfano', actorId: 'ACT-1', next: [] },
    { id: 'E', type: 'end', label: 'Fin' }
  ]);
  const found = codes(validateFlow(flow));
  for (const code of ['DECISION_BRANCHES', 'DANGLING_NEXT', 'DEAD_END', 'UNREACHABLE', 'TASK_NO_ACTOR']) {
    assert.ok(found.includes(code), `falta ${code}: ${found}`);
  }
});

test('validateFlow pide etiquetar las salidas de una decisión completa', () => {
  const flow = flowOf('software', [
    { id: 'A', type: 'start', next: [{ to: 'B' }] },
    { id: 'B', type: 'decision', label: '¿Stock?', next: [{ to: 'C', label: 'Sí' }, { to: 'D' }] },
    { id: 'C', type: 'end' },
    { id: 'D', type: 'end' }
  ]);
  assert.deepEqual(codes(validateFlow(flow)), ['DECISION_UNLABELED']);
});

test('removeStep quita también las flechas que llegaban al paso', () => {
  const flow = flowOf('software', linear(['A', 'B', 'C']));
  const next = removeStep(flow, 'B');
  assert.deepEqual(next.steps.map((s) => s.id), ['A', 'C']);
  assert.deepEqual(next.steps[0].next, []);
});

test('normalizeFlow descarta salidas del Fin y el vínculo "implementa" en procesos de negocio', () => {
  const flow = normalizeFlow({ kind: 'business', implementsFlowId: 'X', steps: [{ id: 'E', type: 'end', next: [{ to: 'A' }] }] });
  assert.equal(flow.implementsFlowId, null);
  assert.deepEqual(flow.steps[0].next, []);
});

test('computeFlowLayout ordena por capas y un bucle de corrección no baja el paso', () => {
  const flow = flowOf('business', [
    { id: 'A', type: 'start', next: [{ to: 'B' }] },
    { id: 'B', type: 'decision', next: [{ to: 'C', label: 'Sí' }, { to: 'D', label: 'No' }] },
    { id: 'C', type: 'end' },
    { id: 'D', type: 'task', next: [{ to: 'B', label: 'Corregir' }] }
  ]);
  const pos = computeFlowLayout(flow);
  assert.equal(pos.get('A').y, 0);
  assert.ok(pos.get('B').y > pos.get('A').y);
  assert.equal(pos.get('C').y, pos.get('D').y);
  assert.notEqual(pos.get('C').x, pos.get('D').x);
});

test('buildFlowMermaid genera formas por tipo y flechas etiquetadas', () => {
  const flow = flowOf('business', [
    { id: 'A', type: 'start', label: 'Pedido "web"', next: [{ to: 'B' }] },
    { id: 'B', type: 'decision', label: '¿Pago?', next: [{ to: 'C', label: 'Sí' }, { to: 'C', label: 'No' }] },
    { id: 'C', type: 'end', label: 'Fin' }
  ]);
  const text = buildFlowMermaid(flow);
  assert.match(text, /^flowchart TD/);
  assert.match(text, /n_A\(\["Pedido  web"\]\)/);
  assert.match(text, /n_B\{"¿Pago\?"\}/);
  assert.match(text, /n_B -->\|"Sí"\| n_C/);
});

test('flowFromRow mapea columnas snake_case', () => {
  const flow = flowFromRow({ id: 'F', project_id: 'P', kind: 'software', implements_flow_id: 'B', linked_story_ids: null, steps: null, trigger_event: 'x' });
  assert.equal(flow.projectId, 'P');
  assert.equal(flow.implementsFlowId, 'B');
  assert.deepEqual(flow.linkedStoryIds, []);
  assert.deepEqual(flow.steps, []);
  assert.equal(flow.triggerEvent, 'x');
});

function sampleWorkspace() {
  const actors = [
    { id: 'ACT-1', projectId: 'P1', name: 'Vendedor', status: 'Activo' },
    { id: 'ACT-2', projectId: 'P1', name: 'Auditor', status: 'Activo' }
  ];
  const stories = [
    { id: 'US-1', projectId: 'P1', action: 'Registrar pedido' },
    { id: 'US-2', projectId: 'P1', action: 'Ver reportes' }
  ];
  const interfaces = [{ id: 'UI-1', projectId: 'P1', title: 'Pedidos' }];
  const dataModels = [{ id: 'DM-1', projectId: 'P1', tableName: 'orders', attributes: [] }];
  const rules = [
    { id: 'R1', projectId: 'P1', code: 'RN-001', name: 'Stock positivo', statement: 'x', linkedStoryIds: ['US-1'] },
    { id: 'R2', projectId: 'P1', code: 'RN-002', name: 'Sin uso', statement: 'y' },
    { id: 'R3', projectId: 'P1', code: 'RN-003', name: 'Derogada', statement: 'z', status: 'deprecated' }
  ];
  const business = flowOf(
    'business',
    [
      { id: 'A', type: 'start', next: [{ to: 'B' }] },
      { id: 'B', type: 'task', label: 'Tomar pedido', actorId: 'ACT-1', ruleIds: ['R1'], next: [{ to: 'C' }] },
      { id: 'C', type: 'end' }
    ],
    { id: 'BF-1', code: 'PN-001', linkedStoryIds: ['US-1'] }
  );
  const orphanBusiness = flowOf('business', linear(['A', 'B', 'C'], ['start', 'task', 'end']), { id: 'BF-2', code: 'PN-002' });
  const software = flowOf(
    'software',
    [
      { id: 'A', type: 'start', next: [{ to: 'B' }] },
      { id: 'B', type: 'system', label: 'Guardar', interfaceId: 'UI-1', dataModelIds: ['DM-1', 'DM-GONE'], next: [{ to: 'C' }] },
      { id: 'X', type: 'system', label: 'Sin enlace', next: [{ to: 'C' }] },
      { id: 'C', type: 'end' }
    ],
    { id: 'SF-1', code: 'FS-001', implementsFlowId: 'BF-1' }
  );
  const obsolete = flowOf('software', linear(['A', 'B']), { id: 'SF-OLD', code: 'FS-002', status: 'obsolete' });
  return { actors, stories, interfaces, dataModels, rules, flows: [business, orphanBusiness, software, obsolete] };
}

test('analyzeFlows cruza procesos, software, reglas e historias', () => {
  const ws = sampleWorkspace();
  const result = analyzeFlows(ws);

  assert.equal(result.hasData, true);
  assert.deepEqual(result.counts, { businessFlows: 2, softwareFlows: 1, rules: 2, steps: 10, decisions: 0 });
  assert.deepEqual(result.businessWithoutSoftware.map((f) => f.id), ['BF-2']);
  assert.deepEqual(result.softwareWithoutBusiness, []);
  assert.deepEqual(result.unusedRules.map((r) => r.id), ['R2']);
  assert.deepEqual(result.rulesWithoutStory.map((r) => r.id), ['R2']);
  assert.deepEqual(result.storiesWithoutFlow.map((s) => s.id), ['US-2']);
  assert.deepEqual(result.actorsWithoutFlow.map((a) => a.id), ['ACT-2']);
  assert.deepEqual(result.brokenReferences.map((r) => `${r.refType}:${r.refId}`), ['dataModel:DM-GONE']);
  assert.deepEqual(result.softwareStepsWithoutBinding.map((s) => s.stepId), ['X']);
  assert.deepEqual(result.coverage, { businessImplementedPct: 50, storiesCoveragePct: 50, rulesUsagePct: 50, structuralPct: 100 });

  const trace = result.trace.find((t) => t.flow.id === 'BF-1');
  assert.deepEqual(trace.implementations.map((f) => f.id), ['SF-1']);
  assert.deepEqual(trace.ruleIds, ['R1']);
  assert.deepEqual(trace.interfaceIds, ['UI-1']);
  assert.deepEqual(trace.dataModelIds.sort(), ['DM-1', 'DM-GONE']);
});

test('analyzeFlows sin datos no inventa salud', () => {
  const result = analyzeFlows({ stories: [{ id: 'US-1' }] });
  assert.equal(result.hasData, false);
  assert.equal(result.flowsHealthScore, 0);
});

test('Pathcom: sin procesos la nota global no cambia y sugiere modelarlos', () => {
  const ws = sampleWorkspace();
  const base = { projectId: 'P1', actors: ws.actors, stories: ws.stories, interfaces: ws.interfaces, dataModels: ws.dataModels };
  const without = runPathcomWorkspaceIntelligence(base);
  assert.equal(without.flowsGovernance.hasData, false);
  assert.ok(without.priorityActions.some((a) => a.id === 'ACT-FLOWS-MISSING' && a.targetTab === 'flows'));

  const withFlows = runPathcomWorkspaceIntelligence({ ...base, businessFlows: ws.flows, businessRules: ws.rules });
  assert.equal(withFlows.counts.businessFlows, 4);
  assert.equal(withFlows.flowsGovernance.businessWithoutSoftware.length, 1);
  const ids = withFlows.priorityActions.map((a) => a.id);
  assert.ok(ids.includes('ACT-FLOWS-UNIMPLEMENTED'));
  assert.ok(ids.includes('ACT-FLOWS-STRUCTURE'));
  assert.ok(ids.includes('ACT-RULES-UNUSED'));
  assert.ok(!ids.includes('ACT-FLOWS-MISSING'));

  const fourPillars = [
    withFlows.rolesGovernance.rolesHealthScore,
    withFlows.viewRedundancies.viewsEfficiencyScore,
    withFlows.dataVisibility.dataCoveragePct,
    withFlows.dataModelHealth.schemaHealthScore
  ];
  const expected = Math.round([...fourPillars, withFlows.flowsGovernance.flowsHealthScore].reduce((a, b) => a + b, 0) / 5);
  assert.ok(Math.abs(withFlows.businessIntelligence.globalScore - expected) <= 1);
});

test('Pathcom: los flujos de otro proyecto no entran en el análisis', () => {
  const ws = sampleWorkspace();
  const other = createFlow({ projectId: 'P2', kind: 'business' });
  const report = runPathcomWorkspaceIntelligence({ projectId: 'P1', stories: ws.stories, businessFlows: [other] });
  assert.equal(report.flowsGovernance.hasData, false);
});

test('createStep normaliza el tipo desconocido a tarea', () => {
  assert.equal(createStep('foo').type, 'task');
});

test('roles guardados reciben el módulo nuevo, salvo que se haya quitado a propósito', async () => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  const { loadRoleDefinitions, ROLE_PERMISSIONS_STORAGE_KEY } = await import('../src/auth/permissionsConfig.js');

  store.set(ROLE_PERMISSIONS_STORAGE_KEY, JSON.stringify({ 'Usuario Registrado': { allowedTabs: ['actors', 'stories'] } }));
  const legacy = loadRoleDefinitions()['Usuario Registrado'];
  assert.deepEqual(legacy.allowedTabs, ['actors', 'stories', 'flows']);
  assert.ok(legacy.seenTabs.includes('flows'));

  store.set(ROLE_PERMISSIONS_STORAGE_KEY, JSON.stringify({ 'Usuario Registrado': { ...legacy, allowedTabs: ['actors'] } }));
  assert.deepEqual(loadRoleDefinitions()['Usuario Registrado'].allowedTabs, ['actors']);
  delete globalThis.localStorage;
});
