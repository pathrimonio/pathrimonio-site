import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  MAX_RULE_SOURCE_LENGTH,
  buildBusinessFlowRow,
  buildBusinessRuleRow,
  defaultFlowId,
  defaultRuleId,
  flowReferenceIds,
  missingReferences,
  ruleReferenceIds
} from '../mcp/businessFlowsPayload.mjs';

const P = 'pathrimonio-site';

const dispatchSteps = [
  { id: 'ST-01', type: 'start', label: 'Hay trabajo para un agente', next: [{ to: 'ST-02' }] },
  {
    id: 'ST-02',
    type: 'task',
    label: 'Redactar tarea',
    actor_id: 'ACT-PS-10',
    interface_id: 'INT-PS-30',
    data_model_ids: ['DM-agent_tasks'],
    rule_ids: ['RULE-pathrimonio-site-RN-001'],
    next: [{ to: 'ST-03' }]
  },
  { id: 'ST-03', type: 'end', label: 'Tarea en cola' }
];

test('buildBusinessFlowRow crea un PN numerado, con id determinista y pasos en el formato del portal', () => {
  const { row, issues } = buildBusinessFlowRow({
    input: { project_id: P, name: 'Despachar trabajo a un agente', module: 'Tareas para Agentes & Cola MCP', steps: dispatchSteps },
    siblings: [{ code: 'PN-002', kind: 'business' }, { code: 'FS-007', kind: 'software' }]
  });
  assert.equal(row.code, 'PN-003');
  assert.equal(row.kind, 'business');
  assert.equal(row.id, defaultFlowId(P, 'PN-003'));
  assert.equal(row.project_id, P);
  assert.equal(row.module, 'Tareas para Agentes & Cola MCP');
  assert.equal(row.status, 'draft');
  assert.equal(row.implements_flow_id, null);
  const task = row.steps.find((s) => s.id === 'ST-02');
  assert.equal(task.actorId, 'ACT-PS-10');
  assert.equal(task.interfaceId, 'INT-PS-30');
  assert.deepEqual(task.dataModelIds, ['DM-agent_tasks']);
  assert.deepEqual(row.steps.find((s) => s.id === 'ST-03').next, []);
  assert.deepEqual(issues, []);
});

test('buildBusinessFlowRow conserva campos omitidos al actualizar y solo reemplaza pasos si se envían', () => {
  const existing = {
    id: 'FLOW-X',
    project_id: P,
    code: 'FS-001',
    kind: 'software',
    name: 'Cola MCP',
    objective: 'Objetivo previo',
    module: 'Tareas para Agentes & Cola MCP',
    status: 'implemented',
    implements_flow_id: 'FLOW-PN',
    linked_story_ids: ['HU-1'],
    steps: dispatchSteps.map((s) => ({ ...s, actorId: s.actor_id, next: s.next || [] })),
    author: 'Equipo'
  };
  const { row } = buildBusinessFlowRow({ input: { project_id: P, id: 'FLOW-X', objective: 'Nuevo objetivo' }, existing });
  assert.equal(row.objective, 'Nuevo objetivo');
  assert.equal(row.name, 'Cola MCP');
  assert.equal(row.status, 'implemented');
  assert.equal(row.implements_flow_id, 'FLOW-PN');
  assert.deepEqual(row.linked_story_ids, ['HU-1']);
  assert.equal(row.steps.length, 3);
  assert.equal(row.author, 'Equipo');
});

test('buildBusinessFlowRow crea un esqueleto Inicio → paso → Fin si un flujo nuevo no trae pasos', () => {
  const { row } = buildBusinessFlowRow({ input: { project_id: P, kind: 'software', name: 'FS nuevo' } });
  assert.equal(row.code, 'FS-001');
  assert.deepEqual(row.steps.map((s) => s.type), ['start', 'system', 'end']);
});

test('buildBusinessFlowRow rechaza código del tipo equivocado, cambio de tipo, PN que implementa y grafos rotos', () => {
  assert.throws(
    () => buildBusinessFlowRow({ input: { project_id: P, kind: 'software', code: 'PN-001', name: 'x' } }),
    /FS-001/
  );
  assert.throws(
    () =>
      buildBusinessFlowRow({
        input: { project_id: P, kind: 'software' },
        existing: { id: 'F1', project_id: P, code: 'PN-001', kind: 'business', name: 'x', steps: [] }
      }),
    /no se puede convertir/
  );
  assert.throws(
    () => buildBusinessFlowRow({ input: { project_id: P, name: 'x', implements_flow_id: 'F0' } }),
    /Solo un flujo de software/
  );
  assert.throws(() => buildBusinessFlowRow({ input: { project_id: P, steps: dispatchSteps } }), /necesita "name"/);
  assert.throws(
    () =>
      buildBusinessFlowRow({
        input: { project_id: P, name: 'x', steps: [{ id: 'A', type: 'start', label: 'A', next: [{ to: 'NOPE' }] }] }
      }),
    /ya no existe/
  );
  assert.throws(
    () =>
      buildBusinessFlowRow({
        input: { project_id: P, name: 'x', steps: [{ id: 'A', type: 'start', label: 'A', next: [{ to: 'A' }] }, { id: 'A', type: 'end', label: 'B' }] }
      }),
    /id repetido: A/
  );
});

test('buildBusinessFlowRow devuelve como avisos los problemas que no rompen el grafo', () => {
  const { issues } = buildBusinessFlowRow({
    input: {
      project_id: P,
      name: 'Sin actor',
      steps: [
        { id: 'A', type: 'start', label: 'A', next: [{ to: 'B' }] },
        { id: 'B', type: 'task', label: 'B', next: [{ to: 'C' }] },
        { id: 'C', type: 'end', label: 'C' }
      ]
    }
  });
  assert.deepEqual(issues.map((i) => i.code), ['TASK_NO_ACTOR']);
});

test('buildBusinessRuleRow numera RN, exige enunciado y solo admite una referencia corta como source', () => {
  const { row } = buildBusinessRuleRow({
    input: {
      project_id: P,
      name: 'Una tarea solo la toma un agente',
      statement: 'claim_agent_task solo pasa a in_progress una tarea en estado queued.',
      category: 'constraint',
      source: 'mcp/pathrimonio-mcp-server.mjs#claim_agent_task'
    },
    siblings: [{ code: 'RN-004' }]
  });
  assert.equal(row.code, 'RN-005');
  assert.equal(row.id, defaultRuleId(P, 'RN-005'));
  assert.equal(row.category, 'constraint');
  assert.equal(row.status, 'active');
  assert.equal(row.source, 'mcp/pathrimonio-mcp-server.mjs#claim_agent_task');

  assert.throws(() => buildBusinessRuleRow({ input: { project_id: P, name: 'x' } }), /statement/);
  assert.throws(() => buildBusinessRuleRow({ input: { project_id: P, code: 'BR-1', name: 'x', statement: 'y' } }), /RN-001/);
  assert.throws(
    () => buildBusinessRuleRow({ input: { project_id: P, name: 'x', statement: 'y', source: 'if (a) {\n  return b;\n}' } }),
    /referencia corta/
  );
  assert.throws(
    () => buildBusinessRuleRow({ input: { project_id: P, name: 'x', statement: 'y', source: 'a'.repeat(MAX_RULE_SOURCE_LENGTH + 1) } }),
    /referencia corta/
  );
});

test('buildBusinessRuleRow conserva enlaces y campos omitidos al actualizar', () => {
  const existing = {
    id: 'RULE-1',
    project_id: P,
    code: 'RN-001',
    name: 'Regla',
    statement: 'Enunciado',
    category: 'permission',
    status: 'active',
    source: 'src/a.js#f',
    linked_story_ids: ['HU-1'],
    linked_interface_ids: ['INT-1'],
    linked_data_model_ids: ['DM-1'],
    author: 'Equipo'
  };
  const { row } = buildBusinessRuleRow({ input: { project_id: P, id: 'RULE-1', status: 'deprecated' }, existing });
  assert.equal(row.status, 'deprecated');
  assert.equal(row.category, 'permission');
  assert.deepEqual(row.linked_interface_ids, ['INT-1']);
  assert.equal(row.author, 'Equipo');
});

test('flowReferenceIds, ruleReferenceIds y missingReferences listan lo que no existe en el proyecto', () => {
  const { flow } = buildBusinessFlowRow({
    input: { project_id: P, name: 'x', owner_actor_id: 'ACT-PS-10', linked_story_ids: ['HU-9'], steps: dispatchSteps }
  });
  const refs = flowReferenceIds(flow);
  assert.deepEqual(refs.actors, ['ACT-PS-10']);
  assert.deepEqual(refs.interfaces, ['INT-PS-30']);
  assert.deepEqual(refs.business_rules, ['RULE-pathrimonio-site-RN-001']);
  const missing = missingReferences(refs, {
    actors: new Set(['ACT-PS-10']),
    interfaces: new Set(),
    data_models: new Set(['DM-agent_tasks']),
    business_rules: new Set(['RULE-pathrimonio-site-RN-001'])
  });
  assert.deepEqual(missing, { interfaces: ['INT-PS-30'], stories: ['HU-9'] });

  const { rule } = buildBusinessRuleRow({
    input: { project_id: P, name: 'x', statement: 'y', linked_data_model_ids: ['DM-agent_tasks', 'DM-agent_tasks'] }
  });
  assert.deepEqual(ruleReferenceIds(rule), { stories: [], interfaces: [], data_models: ['DM-agent_tasks'] });
});

test('el servidor MCP expone upsert_business_flow y upsert_business_rule y valida la entrada antes de tocar Supabase', async () => {
  const transport = new StdioClientTransport({
    command: 'node',
    args: [join(process.cwd(), 'mcp', 'pathrimonio-mcp-server.mjs')]
  });
  const client = new Client({ name: 'test-business-flows', version: '1.0.0' });
  try {
    await client.connect(transport);
    const { tools } = await client.listTools();
    const flowTool = tools.find((t) => t.name === 'upsert_business_flow');
    const ruleTool = tools.find((t) => t.name === 'upsert_business_rule');
    assert.ok(flowTool && ruleTool);
    assert.deepEqual(flowTool.inputSchema.required, ['project_id']);
    assert.deepEqual(ruleTool.inputSchema.required, ['project_id']);
    for (const field of ['kind', 'code', 'steps', 'implements_flow_id', 'module']) assert.ok(flowTool.inputSchema.properties[field], field);
    for (const field of ['statement', 'category', 'source', 'linked_data_model_ids']) assert.ok(ruleTool.inputSchema.properties[field], field);

    const res = await client.callTool({
      name: 'upsert_business_rule',
      arguments: { project_id: P, name: 'x', statement: 'y', source: 'línea 1\nlínea 2' }
    });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /source/);
  } finally {
    await client.close();
  }
});
