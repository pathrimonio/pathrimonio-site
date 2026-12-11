import test from 'node:test';
import assert from 'node:assert/strict';
import { validateFlow } from '../src/lib/flows/flowModel.js';
import { findFormaliaFlowRepresentation, formaliaFlowId, formaliaSessionToFlow, importableFormaliaSessions } from '../src/lib/flows/formaliaImport.js';
import { parseDeterministicIntent } from '../src/lib/pathcom/agent/intentRouter.js';

const session = {
  session_id: 'FIA-2026-ABC',
  canvas_title: 'Despacho de pedidos',
  project_id: 'P1',
  process_graph: {
    business_context: { company_name: 'Ferretería Sol', process_name: 'Despacho' },
    actors: [
      { id: 'A1', name: 'Almacenero', type: 'INTERNAL_ADMIN_ROLE' },
      { id: 'A2', name: 'Cliente', type: 'EXTERNAL_CUSTOMER' },
      { id: 'A3', name: 'Sistema', type: 'AUTOMATED_SYSTEM' }
    ],
    steps: [
      { id: 'S1', actor_id: 'A2', label: 'Pide por WhatsApp', step_type: 'TASK', channel: 'whatsapp' },
      { id: 'S2', actor_id: 'A1', label: '¿Hay stock?', step_type: 'GATEWAY_OR_APPROVAL', channel: 'cuaderno_papel', is_manual_bottleneck: true },
      { id: 'S3', actor_id: 'A1', label: 'Prepara el pedido', step_type: 'TASK' },
      { id: 'S4', actor_id: 'A3', label: 'Avisa al cliente', step_type: 'NOTIFICATION' }
    ],
    transitions: [
      { from: 'S1', to: 'S2' },
      { from: 'S2', to: 'S3', condition: 'Sí' },
      { from: 'S2', to: 'S4', condition: 'No' },
      { from: 'S3', to: 'S4' }
    ]
  }
};

test('un lienzo de Formalia se convierte en un proceso de negocio válido', () => {
  const flow = formaliaSessionToFlow(session, { projectId: 'P1', flows: [], actors: [{ id: 'ACT-9', name: 'almacenero' }] });
  assert.equal(flow.id, formaliaFlowId('FIA-2026-ABC'));
  assert.equal(flow.kind, 'business');
  assert.equal(flow.code, 'PN-001');
  assert.equal(flow.name, 'Despacho de pedidos');

  const byId = new Map(flow.steps.map((s) => [s.id, s]));
  assert.equal(flow.steps[0].type, 'start');
  assert.equal(flow.steps[0].next[0].to, 'S1');
  assert.equal(byId.get('S2').type, 'decision');
  assert.deepEqual(byId.get('S2').next.map((e) => e.label), ['Sí', 'No']);
  assert.equal(byId.get('S2').actorId, 'ACT-9');
  assert.match(byId.get('S2').description, /Cuello de botella/);
  assert.match(byId.get('S1').description, /Rol en Formalia: Cliente/);
  assert.equal(byId.get('S4').type, 'system');
  assert.equal(flow.steps.at(-1).type, 'end');

  const blocking = validateFlow(flow).filter((i) => i.severity === 'alta');
  assert.deepEqual(blocking, []);
});

test('volver a importar el mismo lienzo actualiza su proceso y conserva código y estado', () => {
  const first = formaliaSessionToFlow(session, { projectId: 'P1', flows: [{ id: 'X', kind: 'business', code: 'PN-001' }] });
  assert.equal(first.code, 'PN-002');
  const again = formaliaSessionToFlow(session, { projectId: 'P1', flows: [{ ...first, status: 'validated' }] });
  assert.equal(again.code, 'PN-002');
  assert.equal(again.status, 'validated');
});

test('solo se ofrecen lienzos del proyecto seleccionado', () => {
  const withSteps = session.process_graph;
  const list = [
    session,
    { session_id: 'OTHER', project_id: 'P2', process_graph: withSteps },
    { session_id: 'MINE', user_email: 'ana@x.pe', process_graph: withSteps },
    { session_id: 'VISITOR', user_email: 'otro@x.pe', process_graph: withSteps },
    { session_id: 'EMPTY', project_id: 'P1', process_graph: { steps: [] } }
  ];
  const ids = importableFormaliaSessions(list, 'P1', { email: 'Ana@x.pe' }).map((s) => s.session_id);
  assert.deepEqual(ids, ['FIA-2026-ABC']);
});

test('un flujo de software con el mismo nombre ya representa al lienzo', () => {
  const software = {
    id: 'FLOW-SOFTWARE-1',
    projectId: 'P1',
    kind: 'software',
    code: 'FS-001',
    name: 'DESPACHO DE PEDIDOS'
  };
  const byName = findFormaliaFlowRepresentation(session, [software]);
  assert.equal(byName.flow, software);
  assert.equal(byName.exact, false);

  const exact = { id: formaliaFlowId(session.session_id), name: 'Otro nombre' };
  assert.equal(findFormaliaFlowRepresentation(session, [software, exact]).exact, true);
  assert.equal(findFormaliaFlowRepresentation(session, [{ ...software, name: 'Otra cosa' }]), null);
});

test('Pathcom manda los diagramas de procesos a Procesos y Flujos, no a Formalia', () => {
  const admin = { roleCode: 'admin', authenticated: true };
  assert.equal(parseDeterministicIntent('Haz un diagrama del proceso de despacho', 'America/Lima', admin, 'P1').toolName, 'flows_tool');
  assert.equal(parseDeterministicIntent('Diagramar la operación', 'America/Lima', admin, 'P1').toolName, 'flows_tool');
});
