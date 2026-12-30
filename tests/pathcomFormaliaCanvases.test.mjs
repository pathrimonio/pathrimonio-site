import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGraphPatches, createInitialProcessGraph } from '../src/lib/formalia/schema.js';
import { buildLinkSubprocessPatches, withParentLink } from '../src/lib/formalia/subprocessLinks.js';
import { executePathcomTool, normalizeFormaliaCanvasSummary } from '../src/lib/pathcom/toolExecutor.js';
import { canvasProjectId, scopeCanvases } from '../src/lib/pathcom/formaliaCanvasTool.js';
import { GEMINI_FUNCTION_DECLARATIONS, toOpenAiTools } from '../src/lib/pathcom/agent/toolDeclarations.js';

const owner = { userId: 'u-1', userEmail: 'dueno@example.com' };

function canvas(id, title, projectId, steps = [], who = owner) {
  const meta = { workspace_id: `ws_proj_${projectId}`, workspace_name: projectId, project_id: projectId, canvas_title: title };
  const graph = createInitialProcessGraph(id, meta);
  graph.actors = [{ id: 'role_caja', name: 'Caja', type: 'INTERNAL_ADMIN_ROLE' }, { id: 'role_sin', name: 'Auditor', type: 'INTERNAL_ADMIN_ROLE' }];
  graph.steps = steps.map((label, i) => ({
    id: `stp_${id}_${i}`, actor_id: 'role_caja', label, step_type: 'TASK', channel: 'presencial', artifacts: [],
    is_manual_bottleneck: i === 0, automation_opportunity: i === 0 ? 'Digitalizar' : null
  }));
  return { session_id: id, ...meta, user_id: who.userId, user_email: who.userEmail, process_graph: graph };
}

function linked(parent, child) {
  const { stepId, patches } = buildLinkSubprocessPatches({ parentSession: parent, childSession: child, actorId: 'role_caja' });
  return [{ ...parent, process_graph: applyGraphPatches(parent.process_graph, patches) }, withParentLink(child, parent, stepId)];
}

const [ventas, cobranza] = linked(canvas('FIA-1', 'Ventas', 'pathway', ['Recibe pedido', 'Cotiza']), canvas('FIA-2', 'Cobranza', 'pathway', ['Cobra']));
const ajeno = canvas('FIA-3', 'Despacho SMATAD', 'smatad', ['Asigna ruta'], { userId: 'u-9', userEmail: 'otro@example.com' });
const sessions = [ventas, cobranza, ajeno].map((s) => normalizeFormaliaCanvasSummary(s, { includeGraph: true }));
const repo = { listFormaliaSessionsSummary: async () => sessions };

const run = (actor, operation, args, scopeProjectId) =>
  executePathcomTool({ actor, toolName: 'formalia_canvas_tool', operation, args, repo, scopeProjectId });

test('el resumen interno conserva el grafo solo cuando se pide', () => {
  assert.equal(normalizeFormaliaCanvasSummary(ventas).process_graph, undefined);
  assert.ok(sessions[0].process_graph.steps.some((s) => s.step_type === 'SUBPROCESS'));
  assert.equal(canvasProjectId(sessions[2]), 'smatad');
});

test('con un proyecto seleccionado solo lista lienzos de ese proyecto', async () => {
  const admin = { ...owner, roleCode: 'admin' };
  const res = await run(admin, 'list_canvases', {}, 'pathway');
  assert.equal(res.ok, true, res.error);
  assert.equal(res.data.scope, 'pathway');
  assert.deepEqual(res.data.canvases.map((c) => c.session_id), ['FIA-1']);
  const parent = res.data.canvases.find((c) => c.session_id === 'FIA-1');
  assert.deepEqual(parent.subprocesses, [{ session_id: 'FIA-2', title: 'Cobranza' }]);
});

test('get_formalia_summary respeta el proyecto y no cuenta subprocesos como lienzos independientes', async () => {
  const admin = { ...owner, roleCode: 'admin' };
  const summary = (scopeProjectId, args = {}) =>
    executePathcomTool({
      actor: admin,
      toolName: 'projects_ops_tool',
      operation: 'get_formalia_summary',
      args,
      repo,
      scopeProjectId
    });

  const scoped = await summary('pathway');
  assert.equal(scoped.ok, true, scoped.error);
  assert.equal(scoped.data.total_count, 1);
  assert.equal(scoped.data.most_extensive_canvas.session_id, 'FIA-1');

  const all = await summary('all');
  assert.equal(all.data.total_count, 2);
  assert.deepEqual(all.data.sessions.map((s) => s.session_id).sort(), ['FIA-1', 'FIA-3']);

  const mismatch = await summary('pathway', { project_id: 'smatad' });
  assert.equal(mismatch.ok, false);
  assert.equal(mismatch.code, 'OUT_OF_PROJECT_SCOPE');
});

test('el modelo no puede salir del proyecto seleccionado', async () => {
  const admin = { ...owner, roleCode: 'admin' };
  const other = await run(admin, 'list_canvases', { project_id: 'smatad' }, 'pathway');
  assert.equal(other.ok, false);
  assert.equal(other.code, 'OUT_OF_PROJECT_SCOPE');
  assert.match(other.error, /Todos los Proyectos/);

  const byId = await run(admin, 'analyze_canvas', { session_id: 'FIA-3' }, 'pathway');
  assert.equal(byId.ok, false);
  assert.equal(byId.code, 'CANVAS_NOT_FOUND');
});

test('con «Todos los Proyectos» lee los demás proyectos y puede filtrar', async () => {
  const admin = { ...owner, roleCode: 'admin' };
  const all = await run(admin, 'list_canvases', {}, 'all');
  assert.equal(all.data.total, 2);
  const filtered = await run(admin, 'list_canvases', { project_id: 'smatad' }, 'all');
  assert.deepEqual(filtered.data.canvases.map((c) => c.session_id), ['FIA-3']);
  const noScope = await run(admin, 'list_canvases', {}, null);
  assert.equal(noScope.data.total, 2);
});

test('quien no es staff solo ve sus lienzos, incluso con «Todos los Proyectos»', async () => {
  const user = { ...owner, roleCode: 'user' };
  const res = await run(user, 'list_canvases', {}, 'all');
  assert.deepEqual(res.data.canvases.map((c) => c.session_id), ['FIA-1']);
  assert.equal(scopeCanvases(sessions, { actor: { roleCode: 'user', userId: 'nadie' }, scopeProjectId: 'all' }).length, 0);
});

test('analyze_canvas reporta hallazgos, el padre y el detalle de los subprocesos', async () => {
  const admin = { ...owner, roleCode: 'admin' };
  const res = await run(admin, 'analyze_canvas', { query: 'ventas', include_subprocesses: true }, 'pathway');
  assert.equal(res.ok, true, res.error);
  const c = res.data.canvas;
  assert.equal(c.session_id, 'FIA-1');
  assert.deepEqual(c.findings.bottlenecks, ['Recibe pedido']);
  assert.deepEqual(c.findings.roles_without_steps, ['Auditor']);
  assert.ok(c.steps.some((s) => s.type === 'SUBPROCESS' && s.subprocess_canvas_id === 'FIA-2'));
  assert.equal(c.subprocesses[0].title, 'Cobranza');
  assert.equal(c.subprocess_details[0].session_id, 'FIA-2');

  const child = await run(admin, 'analyze_canvas', { session_id: 'FIA-2' }, 'pathway');
  assert.equal(child.data.canvas.parent.title, 'Ventas');
});

test('la herramienta está declarada para el modelo', () => {
  const decl = GEMINI_FUNCTION_DECLARATIONS.find((t) => t.name === 'formalia_canvas_tool');
  assert.ok(toOpenAiTools(GEMINI_FUNCTION_DECLARATIONS).some((t) => t.function?.name === 'formalia_canvas_tool'));
  assert.ok(decl);
});

// --- Agrupar lienzos: el cambio solo existe si una herramienta lo guardó y se relee ---

import { createMemoryPathcomRepo } from '../api/_lib/pathcomStore.js';
import { guardUnappliedClaims } from '../src/lib/pathcom/agent/replyGuard.js';
import { isAppliedChange } from '../src/lib/pathcom/workspaceChanges.js';

const editor = { ...owner, roleCode: 'user', userName: 'Dueño' };

function groupingRepo() {
  return createMemoryPathcomRepo({
    formaliaSessions: [
      canvas('FIA-10', 'Diseño y Composición', 'crearticulo', ['Arma maqueta']),
      canvas('FIA-11', 'Diseño v2', 'crearticulo', ['Ajusta']),
      canvas('FIA-12', 'Diseño v3', 'crearticulo', ['Revisa']),
      canvas('FIA-20', 'Otro proyecto', 'pathway', ['Paso'])
    ]
  });
}

const exec = (repo, operation, args, scopeProjectId = 'crearticulo', toolName = 'formalia_canvas_tool') =>
  executePathcomTool({ actor: editor, toolName, operation, args, repo, scopeProjectId, userTurn: { message: operation === 'confirm_change' ? 'confirmo' : '' } });

const graphOf = async (repo, id) => (await repo.listFormaliaSessionsSummary()).find((s) => s.session_id === id).process_graph;

test('agrupar queda pendiente de «confirmo» y no toca ningún lienzo antes', async () => {
  const repo = groupingRepo();
  const res = await exec(repo, 'group_subprocesses', { groups: [{ parent_session_id: 'FIA-10', child_session_ids: ['FIA-11', 'FIA-12'] }] });
  assert.equal(res.pending_confirmation, true);
  assert.equal(isAppliedChange(res), false);
  assert.match(res.summary, /No apliqué el cambio/);
  assert.equal((await graphOf(repo, 'FIA-10')).steps.some((s) => s.step_type === 'SUBPROCESS'), false);
});

test('al confirmar guarda los vínculos y solo informa los que relee guardados', async () => {
  const repo = groupingRepo();
  await exec(repo, 'group_subprocesses', { groups: [{ parent_session_id: 'FIA-10', child_session_ids: ['FIA-11', 'FIA-12', 'FIA-20', 'FIA-99'] }] });
  const done = await exec(repo, 'confirm_change', {}, 'crearticulo', 'change_risk_tool');
  assert.equal(done.ok, true, done.error);
  assert.deepEqual(done.data.linked.map((l) => l.child_session_id), ['FIA-11', 'FIA-12']);
  assert.equal(done.data.skipped.length, 2, 'el lienzo de otro proyecto y el inexistente se omiten con motivo');
  assert.ok(done.data.skipped.every((s) => s.reason));
  assert.equal(isAppliedChange(done), true);

  const parent = await graphOf(repo, 'FIA-10');
  assert.deepEqual(parent.steps.filter((s) => s.step_type === 'SUBPROCESS').map((s) => s.linked_session_id), ['FIA-11', 'FIA-12']);
  assert.equal((await graphOf(repo, 'FIA-11')).parent_link.parent_session_id, 'FIA-10');
  assert.equal((await graphOf(repo, 'FIA-20')).parent_link, undefined);

  const again = await exec(repo, 'confirm_change', {}, 'crearticulo', 'change_risk_tool');
  assert.equal(again.code, 'NO_PENDING_DECISION');
});

test('no informa vínculos si el guardado no se puede releer', async () => {
  const repo = groupingRepo();
  repo.saveFormaliaCanvasGraph = async () => null;
  await exec(repo, 'group_subprocesses', { parent_session_id: 'FIA-10', child_session_ids: 'FIA-11' });
  const done = await exec(repo, 'confirm_change', {}, 'crearticulo', 'change_risk_tool');
  assert.equal(done.ok, false);
  assert.equal(done.data.linked.length, 0);
  assert.match(done.data.skipped[0].reason, /No quedó guardado/);
  assert.equal(isAppliedChange(done), false);
});

test('se descarta la respuesta que afirma una reorganización que no ocurrió', () => {
  const invented = 'La reorganización de los lienzos de Crearticulo ha sido procesada. He consolidado la estructura de Formalia.';
  const noPending = { ok: false, code: 'NO_PENDING_DECISION', tool_name: 'change_risk_tool', operation: 'confirm_change', error: 'No tienes cambios esperando confirmación.' };
  const guarded = guardUnappliedClaims(invented, [noPending]);
  assert.doesNotMatch(guarded, /He consolidado/);
  assert.match(guarded, /no se aplicó ningún cambio/);
  assert.match(guarded, /No tienes cambios esperando confirmación/);

  const fakeConfirm = guardUnappliedClaims('Estado: PENDIENTE DE CONFIRMACIÓN. Responde "Confirmo" para aplicar.', []);
  assert.doesNotMatch(fakeConfirm, /Confirmo|PENDIENTE DE CONFIRMACIÓN/);
  assert.match(fakeConfirm, /todavía no preparé ningún cambio/);
});

// --- Confirmación repetida e historias de usuario ---

import { nextStoryIds } from '../api/_lib/pathcomStore.js';

test('reconfirmar una agrupación ya aplicada explica el estado real y no se trata como respuesta inventada', async () => {
  const repo = groupingRepo();
  const pending = await exec(repo, 'group_subprocesses', { parent_session_id: 'FIA-10', child_session_ids: ['FIA-11'] });
  const decisionId = pending.data.decision_id;
  await exec(repo, 'confirm_change', { decision_id: decisionId }, 'crearticulo', 'change_risk_tool');

  const again = await exec(repo, 'confirm_change', { decision_id: decisionId }, 'crearticulo', 'change_risk_tool');
  assert.equal(again.code, 'NO_PENDING_DECISION');
  assert.match(again.error, /ya está en estado «confirmed_executed»/);

  await exec(repo, 'group_subprocesses', { parent_session_id: 'FIA-10', child_session_ids: ['FIA-11'] });
  const repeat = await exec(repo, 'confirm_change', {}, 'crearticulo', 'change_risk_tool');
  assert.equal(repeat.ok, true);
  assert.equal(repeat.data.already_applied, true);
  assert.equal(guardUnappliedClaims('Los lienzos ya han quedado vinculados.', [repeat]), 'Los lienzos ya han quedado vinculados.');
});

const storyArgs = {
  stories: [
    { module: 'Diseño y Composición', role: 'Revisor visual', action: 'aprobar o rechazar la composición', benefit: 'publicar solo piezas validadas', priority: 'Alta', criteria: ['Ve la vista previa', 'Puede rechazar con comentario'] },
    { role: 'Dueño del negocio', action: 'registrar el rubro de su comercio' }
  ]
};

test('create_stories registra en Historias del proyecto seleccionado y verifica releyendo', async () => {
  const repo = createMemoryPathcomRepo({ portalStories: [{ id: 'US-201', project_id: 'pathway', role: 'X', action: 'Y', criteria: [] }] });
  const res = await exec(repo, 'create_stories', storyArgs, 'crearticulo', 'stories_tool');
  assert.equal(res.ok, true, res.error);
  assert.deepEqual(res.data.created.map((s) => s.id), ['US-202', 'US-203']);
  assert.ok(res.data.created.every((s) => s.project_id === 'crearticulo'));
  assert.deepEqual(res.data.created[0].criteria, ['Ve la vista previa', 'Puede rechazar con comentario']);
  assert.equal(isAppliedChange(res), true);

  const dup = await exec(repo, 'create_stories', storyArgs, 'crearticulo', 'stories_tool');
  assert.equal(dup.data.created.length, 0);
  assert.equal(dup.data.already_applied, true);

  const out = await exec(repo, 'create_stories', { ...storyArgs, project_id: 'pathway' }, 'crearticulo', 'stories_tool');
  assert.equal(out.code, 'OUT_OF_PROJECT_SCOPE');
});

test('create_stories no informa historias si el guardado falla o no se relee', async () => {
  const repo = createMemoryPathcomRepo({});
  repo.createProjectStories = async () => { throw new Error('RLS'); };
  const failed = await exec(repo, 'create_stories', storyArgs, 'crearticulo', 'stories_tool');
  assert.equal(failed.ok, false);
  assert.match(failed.error, /No se registró ninguna historia/);

  const ghost = createMemoryPathcomRepo({});
  ghost.createProjectStories = async () => ({ ids: ['US-900'] });
  const notSaved = await exec(ghost, 'create_stories', storyArgs, 'crearticulo', 'stories_tool');
  assert.equal(notSaved.ok, false);
  assert.equal(isAppliedChange(notSaved), false);
  assert.equal(nextStoryIds(['US-7', 'US-PS-10', 'US-12'], 2).join(), 'US-13,US-14');
});
