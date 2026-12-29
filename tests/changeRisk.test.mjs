import test from 'node:test';
import assert from 'node:assert/strict';
import { assessChangeRisk, changeFromProposal, changeFromToolCall, formatRiskForChat } from '../src/lib/pathcom/risk/changeRisk.js';
import { parseChangeProposalText, parseRiskConfirmation } from '../src/lib/pathcom/risk/proposalParser.js';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { runPathcomAgentTurn } from '../src/lib/pathcom/agentEngine.js';
import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';

const workspace = {
  actors: [
    { id: 'A1', projectId: 'P1', name: 'Cajero', usesSystem: true, softwareRoleIds: ['R1'] },
    { id: 'A2', projectId: 'P1', name: 'Supervisor', usesSystem: true, softwareRoleIds: ['R1'], assignedWorker: 'sup@pyme.pe' },
    { id: 'R1', projectId: 'P1', kind: 'software_role', name: 'Operador de caja', roleKey: 'operador_caja', permissionLevel: 'Operación Estándar', systemAreas: ['Caja'] }
  ],
  stories: [{ id: 'S1', projectId: 'P1', role: 'Cajero', action: 'cobrar una venta' }],
  interfaces: [
    { id: 'I1', projectId: 'P1', title: 'Caja', roles: ['Operador de caja'], dataUsage: [{ tableName: 'ventas', attribute: 'total' }] },
    { id: 'I2', projectId: 'P1', title: 'Perfil', roles: ['Operador de caja', 'Supervisor', 'Cliente'], dataUsage: [] }
  ],
  dataModels: [
    { id: 'T1', projectId: 'P1', tableName: 'clientes', attributes: [{ name: 'id', isPrimary: true }, { name: 'email' }, { name: 'password_hash' }] },
    {
      id: 'T2',
      projectId: 'P1',
      tableName: 'ventas',
      attributes: [{ name: 'id', isPrimary: true }, { name: 'cliente_id', foreignKey: 'clientes(id)' }, { name: 'total' }]
    },
    { id: 'T3', projectId: 'P1', tableName: 'ventas_copia', attributes: [{ name: 'id', isPrimary: true }] }
  ],
  businessFlows: [
    { id: 'F1', projectId: 'P1', name: 'Venta en tienda', kind: 'business', status: 'implemented', steps: [{ id: 'st1', type: 'task', actorId: 'R1', interfaceId: 'I1', dataModelIds: ['T2'], ruleIds: ['RN1'] }] }
  ],
  businessRules: [{ id: 'RN1', projectId: 'P1', code: 'RN-001', name: 'Tope de descuento', category: 'policy', linkedInterfaceIds: ['I1'] }]
};

const assess = (change) => assessChangeRisk({ change: { projectId: 'P1', ...change }, workspace });

test('eliminar un rol del software con actores y pantallas es crítico y pide confirmación', () => {
  const a = assess({ kind: 'actor.delete', target: { name: 'Operador de caja' } });
  assert.equal(a.level, 'critico');
  assert.equal(a.requiresConfirmation, true);
  assert.equal(a.reversible, false);
  assert.deepEqual(a.impact.interfaces.map((i) => i.id).sort(), ['I1', 'I2']);
  assert.deepEqual(a.impact.flows.map((f) => f.id), ['F1']);
  assert.ok(a.risks.some((r) => r.category === 'continuidad' && r.severity === 'critico'));
  assert.ok(a.risks.every((r) => r.mitigation));
});

test('mostrar datos en pantalla: secreto crítico, dato personal según audiencia, dato normal bajo', () => {
  assert.equal(assess({ kind: 'interface.bind_field', target: { interfaceId: 'I1', tableName: 'clientes', attribute: 'password_hash' } }).level, 'critico');
  const email = assess({ kind: 'interface.bind_field', target: { interfaceId: 'I2', tableName: 'clientes', attribute: 'email' } });
  assert.equal(email.level, 'alto', 'tres roles verán el correo');
  assert.equal(assess({ kind: 'interface.bind_field', target: { interfaceId: 'I1', tableName: 'ventas', attribute: 'total' } }).level, 'bajo');
});

test('una FK hacia una columna que no es PK ni UNIQUE es riesgo alto', () => {
  const a = assess({ kind: 'data.set_foreign_key', target: { dataModelId: 'T2', attribute: 'cliente_id', foreignKey: 'clientes(email)' } });
  assert.equal(a.level, 'alto');
  assert.ok(a.risks.some((r) => r.title === 'Destino sin clave única'));
});

test('retirar tablas: sin uso es bajo y reversible; con pantallas y FKs es alto', () => {
  assert.equal(assess({ kind: 'data.deprecate_tables', target: { dataModelIds: ['T3'] } }).level, 'bajo');
  const used = assess({ kind: 'data.deprecate_tables', target: { dataModelIds: ['T1', 'T2'] } });
  assert.ok(['alto', 'critico'].includes(used.level));
  assert.ok(used.impact.interfaces.some((i) => i.id === 'I1'));
});

test('eliminar una columna referenciada por una FK es crítico', () => {
  const a = assess({ kind: 'data.drop_column', target: { tableName: 'clientes', attribute: 'id' } });
  assert.equal(a.level, 'critico');
  assert.ok(a.risks.some((r) => /FK/.test(r.title)));
  assert.match(formatRiskForChat(a), /^Riesgo CRÍTICO/);
});

test('una entidad que no existe se reporta en lugar de asumir que no hay impacto', () => {
  const a = assess({ kind: 'actor.delete', target: { name: 'Inexistente' } });
  assert.equal(a.targetFound, false);
  assert.ok(a.risks.some((r) => r.title === 'Entidad no encontrada'));
});

test('el parser tipifica preguntas de riesgo y confirmaciones', () => {
  assert.deepEqual(
    (({ change_type, table_name, attribute }) => ({ change_type, table_name, attribute }))(
      parseChangeProposalText('¿Qué riesgos tiene borrar la columna email de la tabla clientes?')
    ),
    { change_type: 'data.drop_column', table_name: 'clientes', attribute: 'email' }
  );
  assert.equal(parseChangeProposalText('qué pasa si elimino el rol «Operador de caja»').change_type, 'actor.delete');
  assert.equal(parseChangeProposalText('qué pasa si elimino el rol «Operador de caja»').target, 'Operador de caja');
  assert.equal(parseChangeProposalText('¿qué impacto tiene renombrar ventas.total?').change_type, 'data.rename');
  assert.equal(parseChangeProposalText('elimina el rol Cajero'), null, 'una orden directa no es una consulta de riesgo');
  assert.equal(parseChangeProposalText('elimina el rol Cajero', { imperative: true }).change_type, 'actor.delete');
  assert.equal(parseChangeProposalText('elimina las tablas duplicadas', { imperative: true }), null, 'la limpieza tiene su herramienta');
  assert.equal(parseChangeProposalText('borrador de la landing', { imperative: true }), null);
  assert.deepEqual(parseRiskConfirmation('Sí, confirmo'), { operation: 'confirm_change', decisionId: null });
  assert.deepEqual(parseRiskConfirmation('confirmo DEC-ABC123'), { operation: 'confirm_change', decisionId: 'DEC-ABC123' });
  assert.equal(parseRiskConfirmation('cancelar').operation, 'cancel_change');
  assert.equal(parseRiskConfirmation('confirmo que el cliente pidió tres pantallas nuevas para el lunes'), null);
});

test('changeFromProposal acepta tabla.columna en target', () => {
  const change = changeFromProposal({ change_type: 'data.drop_column', target: 'clientes.email', project_id: 'P1' });
  assert.equal(change.target.tableName, 'clientes');
  assert.equal(change.target.attribute, 'email');
});

function makeRepo() {
  return createMemoryPathcomRepo({
    portalProjects: [{ id: 'P1', name: 'Tienda' }],
    portalActors: workspace.actors,
    portalStories: workspace.stories,
    portalInterfaces: JSON.parse(JSON.stringify(workspace.interfaces)),
    portalDataModels: workspace.dataModels,
    portalBusinessFlows: workspace.businessFlows,
    portalBusinessRules: workspace.businessRules
  });
}
const admin = { authenticated: true, roleCode: 'admin', userId: 'USR-ADMIN', userEmail: 'admin@pyme.pe', userName: 'Admin' };
const other = { ...admin, userId: 'USR-OTRO', userName: 'Otro' };

test('un cambio de riesgo crítico queda pendiente y solo su autor puede confirmarlo', async () => {
  const repo = makeRepo();
  const bindArgs = { project_id: 'P1', interface_id: 'I1', table_name: 'clientes', attribute: 'password_hash' };
  const pending = await executePathcomTool({ actor: admin, toolName: 'sdd_intelligence_tool', operation: 'bind_data_to_interface', args: bindArgs, repo });
  assert.equal(pending.pending_confirmation, true);
  assert.equal(pending.data.risk_assessment.level, 'critico');
  const iface = (await repo.listPortalWorkspaceSnapshot({ projectId: 'P1', actor: admin })).interfaces.find((i) => i.id === 'I1');
  assert.equal(iface.dataUsage.some((u) => u.attribute === 'password_hash'), false, 'no se aplicó antes de confirmar');

  const stolen = await executePathcomTool({ actor: other, toolName: 'change_risk_tool', operation: 'confirm_change', args: { decision_id: pending.data.decision_id }, repo, userTurn: { message: 'confirmo' } });
  assert.equal(stolen.rbac_denied, true);

  const confirmed = await executePathcomTool({ actor: admin, toolName: 'change_risk_tool', operation: 'confirm_change', args: {}, repo, userTurn: { message: 'confirmo' } });
  assert.equal(confirmed.ok, true);
  assert.equal(confirmed.confirmed_decision_id, pending.data.decision_id);
  assert.equal((await repo.getChangeDecision(pending.data.decision_id)).status, 'confirmed_executed');

  const again = await executePathcomTool({ actor: admin, toolName: 'change_risk_tool', operation: 'confirm_change', args: {}, repo, userTurn: { message: 'confirmo' } });
  assert.equal(again.code, 'NO_PENDING_DECISION');
});

test('los argumentos del modelo no saltan la confirmación', async () => {
  const repo = makeRepo();
  const res = await executePathcomTool({
    actor: admin,
    toolName: 'sdd_intelligence_tool',
    operation: 'bind_data_to_interface',
    args: { interface_id: 'I1', table_name: 'clientes', attribute: 'password_hash', risk_confirmed: true, confirmedDecision: { id: 'X' } },
    repo
  });
  assert.equal(res.pending_confirmation, true);
});

test('cancelar descarta el cambio y los de bajo riesgo se ejecutan con su riesgo registrado', async () => {
  const repo = makeRepo();
  await executePathcomTool({ actor: admin, toolName: 'sdd_intelligence_tool', operation: 'bind_data_to_interface', args: { interface_id: 'I1', table_name: 'clientes', attribute: 'password_hash' }, repo });
  const cancelled = await executePathcomTool({ actor: admin, toolName: 'change_risk_tool', operation: 'cancel_change', args: {}, repo });
  assert.equal(cancelled.data.decision.status, 'cancelled');

  const low = await executePathcomTool({ actor: admin, toolName: 'sdd_intelligence_tool', operation: 'bind_data_to_interface', args: { project_id: 'P1', interface_id: 'I1', table_name: 'ventas', attribute: 'total' }, repo });
  assert.equal(low.ok, true);
  assert.equal(low.pending_confirmation, undefined);
  assert.equal(low.data.risk_assessment.level, 'bajo');
  const log = await repo.listChangeDecisions({ userId: admin.userId });
  assert.deepEqual(log.map((d) => d.status).sort(), ['cancelled', 'executed']);
});

test('Pathcom responde con riesgos a "qué pasa si…" sin modificar nada', async () => {
  const repo = makeRepo();
  const turn = await runPathcomAgentTurn({ message: '¿Qué riesgos tiene eliminar el rol «Operador de caja»?', actor: admin, repo, contextProjectId: 'P1' });
  const exec = turn.tool_executions[0];
  assert.equal(exec.tool_name, 'change_risk_tool');
  assert.equal(exec.operation, 'assess_change');
  assert.equal(exec.data.risk_assessment.level, 'critico');
  assert.match(turn.reply_text, /Riesgo CRÍTICO/);
  assert.match(turn.reply_text, /Mitigación|→/);
  assert.equal((await repo.listPortalWorkspaceSnapshot({ projectId: 'P1', actor: admin })).actors.some((a) => a.id === 'R1'), true);
  assert.equal((await repo.listChangeDecisions({ userId: admin.userId }))[0].status, 'assessed');
});

test('una orden directa sin herramienta se evalúa en vez de ignorarse', async () => {
  const repo = makeRepo();
  const turn = await runPathcomAgentTurn({ message: 'elimina la tabla ventas', actor: admin, repo, contextProjectId: 'P1' });
  const exec = turn.tool_executions[0];
  assert.equal(exec.operation, 'assess_change');
  assert.equal(exec.data.risk_assessment.change.kind, 'data.drop_table');
  assert.equal(exec.data.risk_assessment.level, 'critico');
});

test('la limpieza sin ids evalúa las tablas redundantes que retirará, no un objetivo vacío', () => {
  const twin = [{ name: 'id', isPrimary: true }, { name: 'email' }, { name: 'nombre' }];
  const ws = {
    dataModels: [
      { id: 'T1', projectId: 'P1', tableName: 'clientes', attributes: twin },
      { id: 'T2', projectId: 'P1', tableName: 'cliente', attributes: twin }
    ],
    interfaces: []
  };
  const change = changeFromToolCall('sdd_intelligence_tool', 'cleanup_redundant_tables', { project_id: 'P1', apply: true });
  const assessment = assessChangeRisk({ change, workspace: ws });
  assert.equal(assessment.targetFound, true);
  assert.equal(assessment.risks.some((r) => r.title === 'Entidad no encontrada'), false);
  assert.ok(assessment.impact.dataModels.length >= 1);
});

for (const [caso, name] of [
  ['código', 'PN-01'],
  ['código en minúsculas', 'pn-01'],
  ['código dentro de una frase', 'el proceso PN-01 de tienda'],
  ['nombre', 'Venta'],
  ['nombre con código entre paréntesis', 'Venta (PN-01)'],
  ['nombre con una aclaración entre paréntesis', '«Venta» (principal)'],
  ['nombre entre comillas tipográficas', '“Venta”'],
  ['id', 'F1']
]) {
  test(`eliminar o mover un proceso citado por ${caso} detecta el proceso y sus dependencias`, () => {
    const ws = {
      businessFlows: [
        { id: 'F0', projectId: 'P1', code: 'PN-02', name: 'Compra', steps: [] },
        { id: 'F1', projectId: 'P1', code: 'PN-01', name: 'Venta', steps: [] },
        { id: 'F2', projectId: 'P1', code: 'FS-01', name: 'Cobro en caja', implementsFlowId: 'F1', steps: [] }
      ]
    };
    for (const operation of ['delete_flow', 'move_flow']) {
      const change = changeFromToolCall('flows_tool', operation, { project_id: 'P1', flow: name, target_project_id: 'P2' });
      const a = assessChangeRisk({ change, workspace: ws });
      assert.equal(a.targetFound, true, operation);
      assert.deepEqual(a.impact.flows.map((f) => f.id), ['F1', 'F2'], operation);
      assert.ok(a.risks.some((r) => r.title === 'Flujos de software lo implementan'), operation);
    }
  });
}

test('un nombre repetido no elige un proceso ni dice que no hay dependencias', () => {
  const ws = {
    businessFlows: [
      { id: 'F1', projectId: 'P1', code: 'PN-01', name: 'Venta', steps: [] },
      { id: 'F2', projectId: 'P1', code: 'PN-02', name: 'Venta', steps: [] },
      { id: 'F3', projectId: 'P1', code: 'FS-01', name: 'Cobro', implementsFlowId: 'F2', steps: [] }
    ]
  };
  for (const operation of ['delete_flow', 'move_flow']) {
    const assessRef = (flow) =>
      assessChangeRisk({ change: changeFromToolCall('flows_tool', operation, { project_id: 'P1', flow, target_project_id: 'P2' }), workspace: ws });
    const a = assessRef('Venta');
    assert.equal(a.targetFound, false, operation);
    assert.deepEqual(a.ambiguousTargets.map((t) => t.code), ['PN-01', 'PN-02'], operation);
    assert.equal(a.impactCount, 0, operation);
    assert.doesNotMatch(a.summary, /sin dependencias/, operation);
    assert.match(a.summary, /impacto sin evaluar.*PN-01 «Venta», PN-02 «Venta»/, operation);
    assert.ok(a.risks.some((r) => r.title === 'Nombre repetido'), operation);
    assert.equal(a.risks.some((r) => r.title === 'Entidad no encontrada'), false, operation);

    assert.deepEqual(assessRef('Venta (PN-02)').impact.flows.map((f) => f.id), ['F2', 'F3'], operation);
  }
});

test('un proceso inexistente se informa como no encontrado en vez de tomar otro', () => {
  const ws = {
    businessFlows: [
      { id: 'F1', projectId: 'P1', code: 'PN-01', name: 'Venta', steps: [] },
      { id: 'F2', projectId: 'P1', code: 'PN-02', name: '', steps: [] }
    ]
  };
  for (const name of ['PN-09', 'Despacho', '(principal)']) {
    const a = assessChangeRisk({ change: { kind: 'flow.delete', projectId: 'P1', target: { name } }, workspace: ws });
    assert.equal(a.targetFound, false, name);
    assert.doesNotMatch(a.summary, /sin dependencias/, name);
  }
});
