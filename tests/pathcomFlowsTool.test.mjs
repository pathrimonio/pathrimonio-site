import test from 'node:test';
import assert from 'node:assert/strict';
import { buildFlowFromSpec } from '../src/lib/pathcom/flowsTool.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { validateFlow } from '../src/lib/flows/flowModel.js';
import { parseDeterministicIntent } from '../src/lib/pathcom/agent/intentRouter.js';

const workspace = () => ({
  actors: [
    { id: 'A1', projectId: 'P1', name: 'Cajero' },
    { id: 'A2', projectId: 'P1', name: 'Supervisor' }
  ],
  interfaces: [{ id: 'I1', projectId: 'P1', title: 'Caja' }],
  dataModels: [{ id: 'T1', projectId: 'P1', tableName: 'ventas' }],
  businessFlows: [{ id: 'F0', projectId: 'P1', kind: 'business', code: 'PN-001', name: 'Apertura de caja', steps: [] }],
  businessRules: [{ id: 'R1', projectId: 'P1', code: 'RN-001', name: 'Descuento máximo' }]
});

test('un proceso descrito en pasos queda enlazado, con inicio y fin, y avisa lo que no existe', () => {
  const { flow, unresolved, updated } = buildFlowFromSpec({
    projectId: 'P1',
    workspace: workspace(),
    spec: {
      kind: 'business',
      name: 'Cobro en caja',
      trigger_event: 'Cliente llega a pagar',
      steps: [
        { label: 'Registrar venta', type: 'task', actor: 'cajero', interface: 'Caja', tables: ['ventas'], rules: ['RN-001'] },
        { label: 'Autorizar descuento', type: 'task', actor: 'Gerente' }
      ]
    }
  });
  assert.equal(updated, false);
  assert.equal(flow.code, 'PN-002');
  assert.deepEqual(flow.steps.map((s) => s.type), ['start', 'task', 'task', 'end']);
  assert.equal(flow.steps[0].label, 'Cliente llega a pagar');
  const venta = flow.steps[1];
  assert.equal(venta.actorId, 'A1');
  assert.equal(venta.interfaceId, 'I1');
  assert.deepEqual(venta.dataModelIds, ['T1']);
  assert.deepEqual(venta.ruleIds, ['R1']);
  flow.steps.slice(0, -1).forEach((s, i) => assert.equal(s.next[0].to, flow.steps[i + 1].id));
  assert.deepEqual(unresolved.actors, ['Gerente']);
});

test('las decisiones usan las ramas indicadas y el flujo pasa la validación estructural', () => {
  const { flow } = buildFlowFromSpec({
    projectId: 'P1',
    workspace: workspace(),
    spec: {
      kind: 'business',
      name: 'Venta con stock',
      steps: [
        { label: 'Recibir pedido', type: 'start' },
        { label: '¿Hay stock?', type: 'decision', next: [{ step: 3, label: 'Sí' }, { step: 4, label: 'No' }] },
        { label: 'Despachar', type: 'task', next: [{ step: 5 }] },
        { label: 'Avisar al cliente', type: 'task', next: [{ step: 5 }] },
        { label: 'Pedido atendido', type: 'end' }
      ]
    }
  });
  const decision = flow.steps[1];
  assert.deepEqual(decision.next.map((e) => e.label), ['Sí', 'No']);
  assert.equal(flow.steps.length, 5);
  assert.deepEqual(validateFlow(flow).filter((i) => i.severity === 'alta'), []);
});

test('el flujo de software se enlaza al proceso que implementa y repetir el nombre lo actualiza', () => {
  const ws = workspace();
  const first = buildFlowFromSpec({
    projectId: 'P1',
    workspace: ws,
    spec: { kind: 'software', name: 'Registro de apertura', implements: 'apertura de caja', steps: [{ label: 'Guardar apertura' }] }
  });
  assert.equal(first.flow.code, 'FS-001');
  assert.equal(first.flow.implementsFlowId, 'F0');
  assert.equal(first.flow.steps[1].type, 'system');

  ws.businessFlows.push(first.flow);
  const again = buildFlowFromSpec({
    projectId: 'P1',
    workspace: ws,
    spec: { kind: 'software', name: 'Registro de Apertura', steps: [{ label: 'Validar turno' }, { label: 'Guardar apertura' }] }
  });
  assert.equal(again.updated, true);
  assert.equal(again.flow.id, first.flow.id);
  assert.equal(again.flow.code, 'FS-001');
  assert.equal(again.flow.implementsFlowId, 'F0');
});

function memoryRepo() {
  const ws = workspace();
  return {
    listPortalWorkspaceSnapshot: async () => ws,
    upsertBusinessFlow: async (flow) => {
      ws.businessFlows = [...ws.businessFlows.filter((f) => f.id !== flow.id), flow];
      return flow;
    },
    upsertBusinessRule: async (rule) => {
      ws.businessRules = [...ws.businessRules.filter((r) => r.id !== rule.id), rule];
      return rule;
    }
  };
}

test('desde el chat se crean procesos, flujos y reglas, y luego se listan', async () => {
  const repo = memoryRepo();
  const actor = { roleCode: 'collaborator', userId: 'U1', userName: 'Ana' };
  const run = (operation, args) => executePathcomTool({ actor, toolName: 'flows_tool', operation, args: { project_id: 'P1', ...args }, repo });

  const created = await run('create_flow', { kind: 'business', name: 'Cierre de caja', steps: [{ label: 'Contar efectivo', actor: 'Cajero' }] });
  assert.equal(created.ok, true);
  assert.match(created.summary, /Creé el proceso de negocio PN-002 «Cierre de caja» con 3 pasos/);

  const software = await run('create_flow', { kind: 'software', name: 'Cierre automático', implements: 'PN-002', steps: [{ label: 'Calcular diferencia' }] });
  assert.match(software.summary, /FS-001.*Implementa PN-002/);

  const rule = await run('create_rule', { name: 'Diferencia tolerada', statement: 'La diferencia de caja no supera S/ 5.', category: 'constraint' });
  assert.match(rule.summary, /RN-002/);

  const list = await run('list_flows', {});
  assert.match(list.summary, /PN-002 «Cierre de caja»/);
  assert.match(list.summary, /FS-001 «Cierre automático» \(3 pasos, implementa PN-002\)/);
  assert.deepEqual(list.data.catalog.actors, ['Cajero', 'Supervisor']);

  const guest = await executePathcomTool({ actor: { roleCode: 'guest' }, toolName: 'flows_tool', operation: 'create_flow', args: { project_id: 'P1' }, repo });
  assert.equal(guest.rbac_denied, true);

  const noProject = await executePathcomTool({ actor, toolName: 'flows_tool', operation: 'list_flows', args: { project_id: 'all' }, repo });
  assert.equal(noProject.code, 'PROJECT_REQUIRED');
});

test('una regla con el enunciado en description o con el código como nombre se guarda con un nombre legible', async () => {
  const { buildRuleFromSpec } = await import('../src/lib/pathcom/flowsTool.js');
  const { rule } = buildRuleFromSpec({
    projectId: 'P1',
    workspace: workspace(),
    spec: { name: 'RN-001', description: 'Diferencia tolerada: el cierre no puede diferir más de S/ 5.' }
  });
  assert.equal(rule.name, 'Diferencia tolerada');
  assert.equal(rule.code, 'RN-002');
  assert.match(rule.statement, /S\/ 5/);
});

test('sin modelo, pedir los flujos del proyecto lista sus procesos y no los lienzos de Formalia', () => {
  const admin = { roleCode: 'admin', userId: 'U1' };
  const flows = parseDeterministicIntent('Diagrama los flujos principales', 'America/Lima', admin, 'P1');
  assert.equal(flows.toolName, 'flows_tool');
  assert.equal(flows.args.project_id, 'P1');
  assert.equal(parseDeterministicIntent('Muéstrame el diagrama del lienzo de Formalia', 'America/Lima', admin, 'P1').toolName, 'projects_ops_tool');
});
