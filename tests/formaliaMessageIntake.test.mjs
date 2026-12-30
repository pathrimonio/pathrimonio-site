import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGraphPatches, createInitialProcessGraph } from '../src/lib/formalia/schema.js';
import { extractProcessTurn } from '../src/lib/formalia/extractorEngine.js';
import { readUserMessage, summarizeUserMessage } from '../src/lib/formalia/messageIntake.js';
import { buildChangeProposal, buildContrast, describeDiff } from '../src/lib/formalia/changeProposal.js';
import { formaliaSessionToFlow, formaliaSessionToSoftwareFlow } from '../src/lib/flows/formaliaImport.js';

const CHAT = `debo tomar en cuenta todos estos puntos: [6:12 p.m., 23/12/2026] Ana: mayor accesibilidad en los formularios, incluir botón de ver contraseña al ingresarlos
[6:19 p.m., 23/12/2026] Ana: al llegar a colocar la ubicación en el mapa, me debe mostrar el distrito ingresado más arriba
[6:21 p.m., 23/12/2026] Ana: no está instantaneo el estado de abierto o cerrado
[6:36 p.m., 23/12/2026] Ana: modificar la etiqueta de marca aparte al nombre`;

const graph = () =>
  applyGraphPatches(createInitialProcessGraph('FIA-C'), [
    { op: 'set_context', process_name: 'Producción de catálogo' },
    { op: 'add_role', actor: { id: 'r1', name: 'Ventas', type: 'INTERNAL_ADMIN_ROLE' } },
    { op: 'add_step', step: { id: 's1', actor_id: 'r1', label: 'Recibe el pedido', step_type: 'TRIGGER', channel: 'presencial' } },
    { op: 'add_step', step: { id: 's2', actor_id: 'r1', label: 'Registra el pedido', channel: 'web_portal' } },
    { op: 'add_edge', from: 's1', to: 's2' }
  ]);
const requirementsOf = (g) => (g.notes || []).filter((n) => n.kind === 'requisito').map((n) => n.text);

test('un chat de WhatsApp pegado se lee como pedidos, sin autores, horas ni fechas', () => {
  const { narrative, requests } = readUserMessage(CHAT);
  assert.equal(narrative, '');
  assert.deepEqual(requests, [
    'Mayor accesibilidad en los formularios',
    'Incluir botón de ver contraseña al ingresarlos',
    'Al llegar a colocar la ubicación en el mapa, me debe mostrar el distrito ingresado más arriba',
    'No está instantaneo el estado de abierto o cerrado',
    'Modificar la etiqueta de marca aparte al nombre'
  ]);
  assert.equal(summarizeUserMessage(CHAT), '5 pedidos de mejora');
});

test('un pedido de pocas palabras se queda con el siguiente en vez de quedar suelto', () => {
  const { requests } = readUserMessage('[6:12 p.m., 23/12/2026] Ana: más intuitivo, incluir botón de ver contraseña');
  assert.deepEqual(requests, ['Más intuitivo, incluir botón de ver contraseña']);
});

test('el chat exportado de Android se lee igual', () => {
  const { requests } = readUserMessage(
    '23/12/2026, 6:12 p. m. - Ana: incluir botón de ver contraseña\n23/12/2026, 6:19 p. m. - Ana: no está instantáneo el estado de abierto'
  );
  assert.deepEqual(requests, ['Incluir botón de ver contraseña', 'No está instantáneo el estado de abierto']);
});

test('una narración o una orden sobre el lienzo no se confunde con pedidos de mejora', () => {
  for (const text of [
    'El cliente pide por WhatsApp, el vendedor registra la orden en Excel y caja cobra y emite la boleta',
    'Agrega un paso de validación después del pago',
    'Quitar el rol Almacén y cambiar el paso 3 por Revisa el stock'
  ]) {
    assert.deepEqual(readUserMessage(text), { text, narrative: text, requests: [] });
  }
});

test('un chat donde se cuenta el proceso conserva la narración sin los encabezados', () => {
  const { narrative, requests } = readUserMessage(
    '[9:00 a.m., 23/12/2026] Ana: el cliente pide por WhatsApp\n[9:02 a.m., 23/12/2026] Ana: caja cobra y emite la boleta'
  );
  assert.deepEqual(requests, []);
  assert.equal(narrative, 'el cliente pide por WhatsApp\ncaja cobra y emite la boleta');
});

test('sin IA, los pedidos se proponen como requisitos y el flujo no cambia', async () => {
  const base = graph();
  const extraction = await extractProcessTurn({ userMessage: CHAT, currentGraph: base });
  assert.equal(extraction.ai_unavailable, true);

  const { proposal } = buildChangeProposal({ baseGraph: base, extraction, userMessage: CHAT });
  const after = applyGraphPatches(base, proposal.patches);
  assert.deepEqual(after.steps, base.steps);
  assert.deepEqual(after.transitions, base.transitions);
  assert.equal(requirementsOf(after).length, 5);
  assert.equal(after.notes.length, 5);

  const { process } = buildContrast({ process_graph: base, canvas_title: '' }, proposal.patches);
  assert.deepEqual(describeDiff(process, { groupNotes: true }), [{ status: 'added', text: '5 requisitos del software' }]);
  assert.equal(describeDiff(process)[1].text, 'Requisito del software: Incluir botón de ver contraseña al ingresarlos');
});

test('«p.m.» no parte la oración en dos pasos', async () => {
  const base = createInitialProcessGraph('FIA-H');
  const text = 'El cliente pide por WhatsApp hasta las 6:00 p.m. y el vendedor registra la orden en Excel';
  const extraction = await extractProcessTurn({ userMessage: text, currentGraph: base });
  const { proposal } = buildChangeProposal({ baseGraph: base, extraction, userMessage: text });
  const labels = applyGraphPatches(base, proposal.patches).steps.map((s) => s.label);
  assert.ok(labels.length >= 2);
  assert.ok(labels.every((label) => !/^m\b|^\W|p$/i.test(label)), labels.join(' | '));
});

test('los requisitos llegan al flujo de software; sin pasos de sistema, al proceso', () => {
  const note = { op: 'add_note', note: { kind: 'requisito', text: 'Botón de ver contraseña' } };
  const withSystem = { session_id: 'FIA-C', process_graph: applyGraphPatches(graph(), [note]) };
  const process = formaliaSessionToFlow(withSystem, { projectId: 'P1' });
  const software = formaliaSessionToSoftwareFlow(withSystem, { projectId: 'P1' });
  assert.doesNotMatch(process.objective, /Requisito/);
  assert.match(software.objective, /^Requisito: Botón de ver contraseña$/m);

  const onPaper = structuredClone(withSystem);
  onPaper.process_graph.steps.forEach((step) => (step.channel = 'presencial'));
  assert.equal(formaliaSessionToSoftwareFlow(onPaper, { projectId: 'P1' }), null);
  assert.match(formaliaSessionToFlow(onPaper, { projectId: 'P1' }).objective, /^Requisito: Botón de ver contraseña$/m);
});
