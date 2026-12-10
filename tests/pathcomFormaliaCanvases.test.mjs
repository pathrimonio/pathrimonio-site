import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGraphPatches, createInitialProcessGraph } from '../src/lib/formalia/schema.js';
import { buildLinkSubprocessPatches, withParentLink } from '../src/lib/formalia/subprocessLinks.js';
import { executePathcomTool, normalizeFormaliaCanvasSummary } from '../src/lib/pathcom/toolExecutor.js';
import { canvasProjectId, scopeCanvases } from '../src/lib/pathcom/formaliaCanvasTool.js';
import { GEMINI_FUNCTION_DECLARATIONS, OPENAI_TOOLS } from '../src/lib/pathcom/agent/toolDeclarations.js';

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
  assert.deepEqual(res.data.canvases.map((c) => c.session_id).sort(), ['FIA-1', 'FIA-2']);
  const parent = res.data.canvases.find((c) => c.session_id === 'FIA-1');
  assert.deepEqual(parent.subprocesses, [{ session_id: 'FIA-2', title: 'Cobranza' }]);
  assert.equal(res.data.canvases.find((c) => c.session_id === 'FIA-2').parent.session_id, 'FIA-1');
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
  assert.equal(all.data.total, 3);
  const filtered = await run(admin, 'list_canvases', { project_id: 'smatad' }, 'all');
  assert.deepEqual(filtered.data.canvases.map((c) => c.session_id), ['FIA-3']);
  const noScope = await run(admin, 'list_canvases', {}, null);
  assert.equal(noScope.data.total, 3);
});

test('quien no es staff solo ve sus lienzos, incluso con «Todos los Proyectos»', async () => {
  const user = { ...owner, roleCode: 'user' };
  const res = await run(user, 'list_canvases', {}, 'all');
  assert.deepEqual(res.data.canvases.map((c) => c.session_id).sort(), ['FIA-1', 'FIA-2']);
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
  assert.ok(OPENAI_TOOLS.some((t) => t.function?.name === 'formalia_canvas_tool'));
  assert.ok(decl);
});
