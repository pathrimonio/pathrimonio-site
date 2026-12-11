import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyGraphPatches,
  buildSplitCanvasGraphs,
  createInitialProcessGraph,
  segmentGraphIntoSubprocesses
} from '../src/lib/formalia/schema.js';
import { runDeterministicProcessExtractor } from '../src/lib/formalia/extractorEngine.js';
import { splitSessionIntoConciseCanvases } from '../src/services/formaliaService.js';

test('Extractor splits compound multi-process description into atomic tasks and detects concise subprocesses', () => {
  const initial = createInitialProcessGraph('FIA-SEG-01');
  const prompt =
    'El cliente pide cotización por WhatsApp, el vendedor revisa stock en Excel, cotiza al cliente y pasa a Caja para cobrar y emitir boleta; luego Almacén alista los bultos y Chofer entrega el pedido con foto.';

  const res = runDeterministicProcessExtractor(prompt, initial, 1, []);
  const nextGraph = applyGraphPatches(initial, res.graph_patch);

  assert.ok(nextGraph.steps.length >= 5, `Expected >= 5 atomic steps, got ${nextGraph.steps.length}`);
  assert.ok(
    nextGraph.steps.every((s) => s.label.length <= 56 && Boolean(s.subprocess)),
    'Every extracted step should have a concise label and subprocess tag'
  );
  assert.equal(res.split_recommended, false);
  assert.ok(Array.isArray(res.suggested_subprocesses) && res.suggested_subprocesses.length >= 2);
});

test('Explicit split request keeps existing steps grouped in the same canvas without duplicating them', () => {
  let graph = createInitialProcessGraph('FIA-SEG-02');
  graph = applyGraphPatches(graph, [
    { op: 'add_role', actor: { id: 'act_cliente', name: 'Cliente', type: 'EXTERNAL_CUSTOMER', is_field_role: false } },
    { op: 'add_role', actor: { id: 'role_ventas', name: 'Ventas', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false } },
    { op: 'add_role', actor: { id: 'role_caja', name: 'Caja', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false } },
    { op: 'add_role', actor: { id: 'role_compras', name: 'Compras', type: 'EXTERNAL_PARTNER', is_field_role: false } },
    { op: 'add_role', actor: { id: 'role_despacho', name: 'Despacho', type: 'INTERNAL_ADMIN_ROLE', is_field_role: true } },
    { op: 'add_step', step: { id: 's1', actor_id: 'act_cliente', label: 'Solicita cotización', step_type: 'TRIGGER', channel: 'whatsapp', artifacts: ['cotizacion'], is_manual_bottleneck: false } },
    { op: 'add_step', step: { id: 's2', actor_id: 'role_ventas', label: 'Registra pedido en Excel', step_type: 'TASK', channel: 'excel_manual', artifacts: ['orden_pedido'], is_manual_bottleneck: true } },
    { op: 'add_step', step: { id: 's3', actor_id: 'role_caja', label: 'Valida pago y emite factura', step_type: 'GATEWAY_OR_APPROVAL', channel: 'sistema_externo', artifacts: ['comprobante_pago'], is_manual_bottleneck: false } },
    { op: 'add_step', step: { id: 's4', actor_id: 'role_compras', label: 'Solicita reposición a proveedor', step_type: 'TASK', channel: 'correo', artifacts: ['orden_compra'], is_manual_bottleneck: false } },
    { op: 'add_step', step: { id: 's5', actor_id: 'role_compras', label: 'Registra ingreso de compra', step_type: 'TASK', channel: 'excel_manual', artifacts: ['registro_stock'], is_manual_bottleneck: true } },
    { op: 'add_step', step: { id: 's6', actor_id: 'role_despacho', label: 'Entrega pedido en ruta', step_type: 'END', channel: 'whatsapp', artifacts: ['evidencia_entrega'], is_manual_bottleneck: false } }
  ]);

  const res = runDeterministicProcessExtractor(
    'No me pongas todo en un solo lienzo, secciónalo en procesos concisos por separado',
    graph,
    2,
    []
  );
  const after = applyGraphPatches(graph, res.graph_patch);

  assert.equal(after.steps.length, 6);
  assert.equal(res.split_recommended, false);
  assert.ok(res.suggested_subprocesses.length >= 2);
  assert.match(res.assistant_message, /mismo lienzo/i);
});

test('segmentGraphIntoSubprocesses breaks monolithic 9-step untagged graph into concise stages and buildSplitCanvasGraphs creates valid independent canvases', async () => {
  let mono = createInitialProcessGraph('FIA-MONO-01', {
    workspace_id: 'ws_neg_demo',
    workspace_name: 'Ferretería Norte SAC',
    canvas_title: 'Lienzo principal'
  });

  const actors = [
    { id: 'act_cliente', name: 'Cliente', type: 'EXTERNAL_CUSTOMER', is_field_role: false },
    { id: 'role_ventas', name: 'Ventas', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false },
    { id: 'role_almacen', name: 'Almacén', type: 'INTERNAL_ADMIN_ROLE', is_field_role: false },
    { id: 'role_despacho', name: 'Chofer', type: 'INTERNAL_ADMIN_ROLE', is_field_role: true }
  ];
  const patches = actors.map((actor) => ({ op: 'add_role', actor }));
  for (let i = 1; i <= 9; i += 1) {
    patches.push({
      op: 'add_step',
      step: {
        id: `stp_${i}`,
        actor_id: actors[(i - 1) % actors.length].id,
        label: `Actividad operativa ${i}`,
        step_type: i === 1 ? 'TRIGGER' : i === 9 ? 'END' : 'TASK',
        channel: 'presencial',
        artifacts: [],
        is_manual_bottleneck: i % 4 === 0
      }
    });
    if (i > 1) {
      patches.push({ op: 'add_edge', from: `stp_${i - 1}`, to: `stp_${i}` });
    }
  }
  mono = applyGraphPatches(mono, patches);

  const segments = segmentGraphIntoSubprocesses(mono);
  assert.ok(segments.length >= 2, `Expected oversized 9-step graph to split into >= 2 segments, got ${segments.length}`);
  assert.ok(segments.every((s) => s.steps.length <= 5));

  const splitGraphs = buildSplitCanvasGraphs(mono, segments);
  assert.equal(splitGraphs.length, segments.length);

  const sessionIds = new Set(splitGraphs.map((g) => g.session_id));
  assert.equal(sessionIds.size, splitGraphs.length);
  splitGraphs.forEach((canvas) => {
    assert.ok(canvas.process_graph.steps.length >= 2);
    assert.ok(canvas.process_graph.transitions.length >= 1);
    const validIds = new Set(canvas.process_graph.steps.map((s) => s.id));
    assert.ok(canvas.process_graph.transitions.every((t) => validIds.has(t.from) && validIds.has(t.to)));
    assert.equal(canvas.process_graph.workspace_meta.workspace_id, 'ws_neg_demo');
  });

  const splitSessions = await splitSessionIntoConciseCanvases({
    session: {
      session_id: 'FIA-MONO-01',
      workspace_id: 'ws_neg_demo',
      workspace_name: 'Ferretería Norte SAC',
      canvas_title: 'Lienzo principal',
      process_graph: mono,
      messages: [],
      versions: [],
      generated_files: [],
      turns_count: 2
    },
    segments
  });
  assert.equal(splitSessions.length, segments.length);
  assert.equal(splitSessions[0].workspace_id, 'ws_neg_demo');
  assert.ok(splitSessions.every((s) => s.generated_files.length >= 1 && s.versions.length >= 1));
});
