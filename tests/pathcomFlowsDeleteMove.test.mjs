import test from 'node:test';
import assert from 'node:assert/strict';
import { executePathcomTool } from '../src/lib/pathcom/toolExecutor.js';
import { findFlowByRef } from '../src/lib/pathcom/flowRef.js';
import { guardUnappliedClaims } from '../src/lib/pathcom/agent/replyFormatters.js';
import { describeWorkspaceChanges, isAppliedChange } from '../src/lib/pathcom/workspaceChanges.js';

function repoWith() {
  const ws = {
    projects: [
      { id: 'pathrimonio-site', name: 'Pathrimonio Site' },
      { id: 'sihay', name: 'SiHay' }
    ],
    actors: [],
    interfaces: [],
    dataModels: [],
    businessRules: [],
    businessFlows: [
      { id: 'F1', projectId: 'pathrimonio-site', kind: 'business', code: 'PN-003', name: 'Lienzo principal', steps: [] },
      { id: 'F2', projectId: 'pathrimonio-site', kind: 'business', code: 'PN-008', name: 'Lienzo principal', steps: [] },
      { id: 'F3', projectId: 'pathrimonio-site', kind: 'software', code: 'FS-001', name: 'Registro', implementsFlowId: 'F1', steps: [] },
      { id: 'F9', projectId: 'sihay', kind: 'business', code: 'PN-001', name: 'Catálogos', steps: [] }
    ]
  };
  const inScope = (projectId) => (item) => !projectId || projectId === 'all' || String(item.projectId) === String(projectId);
  return {
    ws,
    listPortalWorkspaceSnapshot: async ({ projectId }) => ({
      ...ws,
      projects: projectId === 'all' ? ws.projects : ws.projects.filter((p) => p.id === projectId),
      businessFlows: ws.businessFlows.filter(inScope(projectId))
    }),
    upsertBusinessFlow: async (flow) => {
      ws.businessFlows = [...ws.businessFlows.filter((f) => f.id !== flow.id), flow];
      return flow;
    },
    deleteBusinessFlow: async (flow) => {
      ws.businessFlows = ws.businessFlows.filter((f) => f.id !== flow.id);
      return { deleted: true };
    }
  };
}

const actor = { roleCode: 'admin', userId: 'U1', userName: 'Ana', authenticated: true };
const run = (repo, toolName, operation, args) =>
  executePathcomTool({ actor, toolName, operation, args: { project_id: 'pathrimonio-site', ...args }, repo, userTurn: { message: operation === 'confirm_change' ? 'confirmo' : '' } });

test('el código manda al identificar un proceso y un nombre repetido se informa como ambiguo', () => {
  const flows = repoWith().ws.businessFlows;
  assert.equal(findFlowByRef(flows, 'Lienzo principal (PN-003)').flow.id, 'F1');
  assert.equal(findFlowByRef(flows, '«Lienzo principal»').flow, null);
  assert.equal(findFlowByRef(flows, 'Lienzo principal').ambiguous.length, 2);
});

test('borrar un proceso queda pendiente y solo se aplica al confirmar', async () => {
  const repo = repoWith();
  const pending = await run(repo, 'flows_tool', 'delete_flow', { flow: 'PN-003' });
  assert.equal(pending.pending_confirmation, true);
  assert.ok(repo.ws.businessFlows.some((f) => f.id === 'F1'), 'no debe borrar antes de confirmar');
  assert.equal(isAppliedChange(pending), false);

  const confirmed = await run(repo, 'change_risk_tool', 'confirm_change', {});
  assert.equal(confirmed.ok, true);
  assert.match(confirmed.summary, /Eliminé PN-003/);
  assert.ok(!repo.ws.businessFlows.some((f) => f.id === 'F1'));
  assert.equal(repo.ws.businessFlows.find((f) => f.id === 'F3').implementsFlowId, null);
  assert.equal(isAppliedChange(confirmed), true);
});

test('citado por su id, se confirma el impacto del mismo proceso que se borra', async () => {
  const repo = repoWith();
  const pending = await run(repo, 'flows_tool', 'delete_flow', { flow: 'F1' });
  assert.equal(pending.pending_confirmation, true);
  assert.match(pending.summary, /impacta 2 procesos/);
  const confirmed = await run(repo, 'change_risk_tool', 'confirm_change', {});
  assert.equal(confirmed.data.deleted.id, 'F1');
});

test('con un nombre repetido no queda nada por confirmar y se piden los códigos', async () => {
  for (const operation of ['delete_flow', 'move_flow']) {
    const repo = repoWith();
    const actorSinPendientes = { ...actor, userId: `U-${operation}` };
    const call = (toolName, op, args) =>
      executePathcomTool({ actor: actorSinPendientes, toolName, operation: op, args: { project_id: 'pathrimonio-site', ...args }, repo, userTurn: { message: op === 'confirm_change' ? 'confirmo' : '' } });
    const result = await call('flows_tool', operation, { flow: 'Lienzo principal', target_project_id: 'SiHay' });
    assert.equal(result.ok, false, operation);
    assert.equal(result.code, 'AMBIGUOUS_TARGET', operation);
    assert.match(result.error, /No apliqué el cambio.*PN-003 «Lienzo principal», PN-008 «Lienzo principal».*indica el código/, operation);
    assert.doesNotMatch(result.error, /sin dependencias|confirmo/, operation);

    assert.equal((await call('change_risk_tool', 'confirm_change', {})).code, 'NO_PENDING_DECISION', operation);
    assert.equal(repo.ws.businessFlows.length, 4, operation);
  }
});

test('mover un proceso lo saca del origen y lo deja en el destino con código nuevo', async () => {
  const repo = repoWith();
  const pending = await run(repo, 'flows_tool', 'move_flow', { flow: 'PN-003', target_project_id: 'SiHay' });
  assert.equal(pending.pending_confirmation, true);
  const moved = await run(repo, 'change_risk_tool', 'confirm_change', {});
  assert.equal(moved.ok, true);
  assert.match(moved.summary, /Moví PN-003 «Lienzo principal» de pathrimonio-site a sihay, donde quedó como PN-002. En pathrimonio-site, FS-001 «Registro» quedó sin proceso/);
  assert.ok(!repo.ws.businessFlows.some((f) => f.projectId === 'pathrimonio-site' && f.code === 'PN-003'));
  assert.ok(repo.ws.businessFlows.some((f) => f.projectId === 'sihay' && f.code === 'PN-002' && f.name === 'Lienzo principal'));

  const changes = describeWorkspaceChanges([moved], 'pathrimonio-site');
  assert.deepEqual(changes.entities, ['flows']);
  assert.deepEqual(changes.projectIds.sort(), ['pathrimonio-site', 'sihay']);
});

test('un proyecto destino inexistente no deja el proceso colgado', async () => {
  const repo = repoWith();
  await run(repo, 'flows_tool', 'move_flow', { flow: 'PN-003', target_project_id: 'NoExiste' });
  const result = await run(repo, 'change_risk_tool', 'confirm_change', {});
  assert.equal(result.code, 'PROJECT_NOT_FOUND');
  assert.ok(repo.ws.businessFlows.some((f) => f.id === 'F1'));
});

test('si el modelo afirma un cambio que no se aplicó, la respuesta lo corrige', () => {
  const noPending = { ok: false, tool_name: 'change_risk_tool', operation: 'confirm_change', code: 'NO_PENDING_DECISION', error: 'No tienes cambios esperando confirmación.' };
  const text = 'El proceso duplicado PN-003 ha sido retirado de Pathrimonio Site.';
  const guarded = guardUnappliedClaims(text, [noPending]);
  assert.match(guarded, /no se aplicó ningún cambio/);
  assert.match(guarded, /No tienes cambios esperando confirmación/);

  const applied = { ok: true, tool_name: 'flows_tool', operation: 'delete_flow', data: { project_id: 'P1' } };
  assert.equal(guardUnappliedClaims('He eliminado el PN-003.', [applied]), 'He eliminado el PN-003.');
  assert.equal(guardUnappliedClaims('Estos son tus procesos.', []), 'Estos son tus procesos.');
});
