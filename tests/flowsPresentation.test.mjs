import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFlowText } from '../src/lib/flows/flowText.js';
import { analyzeFlows } from '../src/lib/flows/flowAnalysis.js';
import { normalizeFlow, normalizeRule } from '../src/lib/flows/flowModel.js';
import { traceabilityNarration } from '../src/lib/flows/catalogNarration.js';
import { flowBriefText, flowNarrationText } from '../src/lib/flows/flowNarration.js';
import { isEmptyCanvas, pickProjectCanvas } from '../src/lib/formalia/canvasSelection.js';
import { computeStepColumns } from '../src/lib/formalia/laneLayout.js';
import { diffGraphs, describeDiff } from '../src/lib/formalia/changeProposal.js';
import { applyGraphPatches, createInitialProcessGraph } from '../src/lib/formalia/schema.js';

test('el texto de un proceso se separa en datos, junta los requisitos y omite el relleno', () => {
  const { plain, fields } = parseFlowText(
    'Implementa el proceso «Catálogo» mapeado en Formalia.\nAtiende pedidos por mayor\nSistemas: Excel · WhatsApp.\nRequisito: Ver contraseña\nRequisito: Mostrar distrito'
  );
  assert.deepEqual(plain, ['Atiende pedidos por mayor']);
  assert.deepEqual(fields, [
    { label: 'Sistemas', values: ['Excel', 'WhatsApp'] },
    { label: 'Requisitos', values: ['Ver contraseña', 'Mostrar distrito'] }
  ]);
  assert.deepEqual(parseFlowText('Proceso de Demo mapeado en Formalia.'), { plain: [], fields: [] });
});

test('sin nada que medir, la cobertura es nula y no 100 %', () => {
  const { coverage } = analyzeFlows({});
  assert.ok(Object.values(coverage).every((value) => value === null), JSON.stringify(coverage));
});

test('el código no se repite dentro del nombre', () => {
  assert.equal(normalizeFlow({ name: 'PN-01: Modelado de datos' }).name, 'Modelado de datos');
  assert.equal(normalizeRule({ name: 'RN-003 - Precio mínimo' }).name, 'Precio mínimo');
  assert.equal(normalizeFlow({ name: 'Venta' }).name, 'Venta');
});

test('un proyecto se abre con su último lienzo con pasos, nunca con el de otro', () => {
  const canvas = (id, projectId, steps, updatedAt) => ({
    session_id: id,
    project_id: projectId,
    updated_at: updatedAt,
    process_graph: { steps: Array.from({ length: steps }, (_, i) => ({ id: `s${i}`, label: 'x' })) }
  });
  const sessions = [canvas('A', 'P1', 3, '2026-12-01'), canvas('B', 'P1', 0, '2026-12-20'), canvas('C', 'P2', 5, '2026-12-22')];
  assert.equal(pickProjectCanvas(sessions, 'P1').session_id, 'A');
  assert.equal(pickProjectCanvas(sessions, 'P3'), null);
  assert.equal(isEmptyCanvas(sessions[1]), true);
  assert.equal(isEmptyCanvas(sessions[0]), false);
});

test('un paso que vuelve atrás no estira el diagrama', () => {
  const steps = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const edges = [['a', 'b'], ['b', 'c'], ['c', 'd'], ['d', 'c'], ['c', 'e']].map(([from, to]) => ({ from, to }));
  assert.deepEqual(Object.fromEntries(computeStepColumns(steps, edges)), { a: 0, b: 1, c: 2, d: 3, e: 3 });
});

test('las columnas cubren pasos sueltos, ciclos sin inicio y ramas de distinto largo', () => {
  const at = (ids, edges) => Object.fromEntries(computeStepColumns(ids.map((id) => ({ id })), edges.map(([from, to]) => ({ from, to }))));
  assert.deepEqual(at(['a', 'b'], []), { a: 0, b: 1 });
  assert.deepEqual(at(['a', 'b'], [['a', 'b'], ['b', 'a']]), { a: 0, b: 1 });
  assert.deepEqual(at(['a', 'b', 'x'], [['a', 'b'], ['b', 'nada']]), { a: 0, b: 1, x: 2 });
  assert.deepEqual(at(['a', 'b', 'c', 'd'], [['a', 'd'], ['a', 'b'], ['b', 'c'], ['c', 'd']]), { a: 0, b: 1, c: 2, d: 3 });
});

test('cada cambio se describe con su valor, no con el nombre del campo', () => {
  const before = applyGraphPatches(createInitialProcessGraph('FIA-D'), [
    { op: 'add_role', actor: { id: 'r1', name: 'Ventas', type: 'INTERNAL_ADMIN_ROLE' } },
    { op: 'add_role', actor: { id: 'r2', name: 'Diseño', type: 'INTERNAL_ADMIN_ROLE' } },
    { op: 'add_step', step: { id: 's1', actor_id: 'r1', label: 'Elige la plantilla' } }
  ]);
  const after = structuredClone(before);
  after.steps[0].actor_id = 'r2';
  const [line] = describeDiff(diffGraphs(before, after));
  assert.equal(line.status, 'changed');
  assert.match(line.text, /«Elige la plantilla» — Responsable: Ventas → Diseño/);
});

test('la narración no lee como cobertura lo que no se pudo medir', () => {
  const flow = normalizeFlow({ id: 'F1', code: 'PN-001', kind: 'business', name: 'Vender', steps: [{ id: 'S1', type: 'start', label: 'Llega' }] });
  const narration = traceabilityNarration(analyzeFlows({ flows: [flow] }), { story: (id) => id });
  const coverage = narration.lines.find((line) => line.id === 'coverage').text;
  assert.match(coverage, /^0% de procesos implementados y \d+% de flujos consistentes$/);
  assert.doesNotMatch(`${narration.briefText}\n${narration.fullText}`, /null|historias cubiertas/i);
});

test('un requisito no se lee como el para qué del proceso, pero sí en el guion completo', () => {
  const objective = 'Implementa el proceso «Catálogo» mapeado en Formalia.\nRequisito: Ver contraseña';
  const flow = normalizeFlow({ id: 'F2', code: 'FS-001', kind: 'software', name: 'Catálogo', objective });
  assert.doesNotMatch(flowBriefText(flow), /Para qué/);
  assert.match(flowNarrationText(flow), /^Requisito: Ver contraseña$/m);
  assert.match(flowBriefText({ ...flow, objective: `${objective}\nAtender pedidos por mayor` }), /Para qué: Atender pedidos por mayor/);
});
