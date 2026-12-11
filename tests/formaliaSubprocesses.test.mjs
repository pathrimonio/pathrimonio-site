import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGraphPatches, createInitialProcessGraph } from '../src/lib/formalia/schema.js';
import { graphToPlantUML, generateEngineeringHandoff } from '../src/lib/formalia/compilers.js';
import { buildConversationContents, runDeterministicProcessExtractor, sanitizeExtractorPayload } from '../src/lib/formalia/extractorEngine.js';
import {
  RELATED_CONTEXT_MAX_CHARS,
  buildLinkSubprocessPatches,
  buildRelatedProcessSummary,
  buildUnlinkSubprocessPatches,
  formatRelatedProcessContext,
  getLinkedChildIds,
  listLinkableCanvases,
  resolveParentSession,
  toSessionMap,
  validateSubprocessLink,
  withParentLink,
  wouldCreateCycle
} from '../src/lib/formalia/subprocessLinks.js';

const WS = { workspace_id: 'ws_neg_alfa', workspace_name: 'Distribuidora Alfa', project_id: null };

function canvas(id, title, steps = []) {
  const graph = createInitialProcessGraph(id, { ...WS, canvas_title: title });
  graph.actors = [{ id: 'role_ventas', name: 'Ventas', type: 'INTERNAL_ADMIN_ROLE' }];
  graph.steps = steps.map((label, i) => ({
    id: `stp_${id}_${i}`,
    actor_id: 'role_ventas',
    label,
    step_type: 'TASK',
    channel: 'presencial',
    artifacts: [],
    is_manual_bottleneck: false
  }));
  return { session_id: id, ...WS, canvas_title: title, process_graph: graph };
}

function link(parent, child) {
  const { stepId, patches } = buildLinkSubprocessPatches({ parentSession: parent, childSession: child, actorId: 'role_ventas' });
  return {
    parent: { ...parent, process_graph: applyGraphPatches(parent.process_graph, patches) },
    child: withParentLink(child, parent, stepId),
    stepId
  };
}

test('vincular agrega un nodo SUBPROCESS en el carril y el hijo recuerda a su padre', () => {
  const a = canvas('A', 'Ventas', ['Recibe pedido', 'Cotiza']);
  const b = canvas('B', 'Despacho', ['Arma ruta']);
  const { parent, child, stepId } = link(a, b);

  const node = parent.process_graph.steps.find((s) => s.id === stepId);
  assert.equal(node.step_type, 'SUBPROCESS');
  assert.equal(node.linked_session_id, 'B');
  assert.equal(node.label, 'Despacho');
  assert.equal(node.actor_id, 'role_ventas');
  assert.ok(parent.process_graph.transitions.some((t) => t.from === 'stp_A_1' && t.to === stepId));
  assert.deepEqual(getLinkedChildIds(parent), ['B']);
  assert.equal(child.process_graph.parent_link.parent_session_id, 'A');
  assert.equal(resolveParentSession('B', toSessionMap([parent, child])).session_id, 'A');

  const roundTrip = JSON.parse(JSON.stringify(parent.process_graph));
  assert.equal(roundTrip.steps.find((s) => s.id === stepId).linked_session_id, 'B');
});

test('los lienzos sin subprocesos siguen funcionando igual', () => {
  const legacy = canvas('L', 'Legado', ['Paso 1']);
  delete legacy.process_graph.parent_link;
  assert.deepEqual(getLinkedChildIds(legacy), []);
  assert.equal(buildRelatedProcessSummary({ session: legacy, sessions: [legacy] }), null);
  assert.equal(formatRelatedProcessContext(null), '');
  const patched = applyGraphPatches(legacy.process_graph, [
    { op: 'add_step', step: { id: 'x', actor_id: 'role_ventas', label: 'Nuevo', step_type: 'TASK', linked_session_id: 'Z' } }
  ]);
  assert.equal(patched.steps.find((s) => s.id === 'x').linked_session_id, undefined);
});

test('no se permiten ciclos, autovínculos, dobles padres ni otro espacio de trabajo', () => {
  const a = canvas('A', 'Ventas', ['Recibe pedido']);
  const b = canvas('B', 'Despacho', ['Arma ruta']);
  const c = canvas('C', 'Cobranza', ['Cobra']);
  const ab = link(a, b);
  const bc = link(ab.child, c);
  const sessions = [ab.parent, bc.parent, bc.child];
  const byId = toSessionMap(sessions);

  assert.equal(wouldCreateCycle('C', 'A', byId), true);
  assert.equal(validateSubprocessLink({ parentSession: bc.child, childSessionId: 'A', sessions }), 'cycle');
  assert.equal(validateSubprocessLink({ parentSession: bc.parent, childSessionId: 'A', sessions }), 'cycle');
  assert.equal(validateSubprocessLink({ parentSession: ab.parent, childSessionId: 'A', sessions }), 'self');
  assert.equal(validateSubprocessLink({ parentSession: ab.parent, childSessionId: 'B', sessions }), 'already_linked');
  assert.equal(validateSubprocessLink({ parentSession: ab.parent, childSessionId: 'C', sessions }), 'has_parent');

  const foreign = { ...canvas('F', 'Otro'), workspace_id: 'ws_otro', process_graph: { ...canvas('F', 'Otro').process_graph, workspace_meta: { workspace_id: 'ws_otro' } } };
  assert.equal(validateSubprocessLink({ parentSession: ab.parent, childSessionId: 'F', sessions: [...sessions, foreign] }), 'other_workspace');

  const empty = canvas('E', 'Vacío');
  empty.process_graph.actors = [];
  const d = canvas('D', 'Compras');
  assert.equal(validateSubprocessLink({ parentSession: empty, childSessionId: 'D', sessions: [empty, d] }), 'no_lane');

  const options = listLinkableCanvases({ currentSession: bc.child, sessions: [...sessions, d] });
  assert.equal(options.find((o) => o.session_id === 'A').blocked_reason, 'cycle');
  assert.equal(options.find((o) => o.session_id === 'D').blocked_reason, null);
  assert.equal(options.some((o) => o.session_id === 'C'), false);
});

test('desvincular quita el nodo y deja de resolver al padre', () => {
  const a = canvas('A', 'Ventas', ['Recibe pedido']);
  const b = canvas('B', 'Despacho');
  const ab = link(a, b);
  const unlinked = applyGraphPatches(ab.parent.process_graph, buildUnlinkSubprocessPatches(ab.parent, 'B'));
  const parentAfter = { ...ab.parent, process_graph: unlinked };
  assert.deepEqual(getLinkedChildIds(parentAfter), []);
  assert.equal(unlinked.transitions.some((t) => t.to === ab.stepId), false);
  assert.equal(resolveParentSession('B', toSessionMap([parentAfter, ab.child])), null);
  assert.equal(withParentLink(ab.child, null).process_graph.parent_link, null);
});

test('el resumen para el agente incluye padre e hijos y respeta el presupuesto de caracteres', () => {
  const longSteps = Array.from({ length: 30 }, (_, i) => `Paso ${i} ${'detalle '.repeat(30)}`);
  const a = canvas('A', 'Ventas', longSteps);
  const b = canvas('B', 'Despacho', ['Arma ruta', 'Entrega al cliente']);
  const ab = link(a, b);
  const sessions = [ab.parent, ab.child];

  const fromChild = buildRelatedProcessSummary({ session: ab.child, sessions });
  assert.equal(fromChild.parent.session_id, 'A');
  assert.equal(fromChild.parent.anchor_label, 'Despacho');
  assert.ok(fromChild.parent.steps.length <= 8);
  assert.equal(fromChild.parent.steps_count, 31);
  const childText = formatRelatedProcessContext(fromChild);
  assert.match(childText, /Proceso padre: «Ventas»/);
  assert.ok(childText.length <= RELATED_CONTEXT_MAX_CHARS);

  const fromParent = buildRelatedProcessSummary({ session: ab.parent, sessions });
  assert.equal(fromParent.parent, null);
  const parentText = formatRelatedProcessContext(fromParent);
  assert.match(parentText, /Subproceso vinculado: «Despacho»/);
  assert.match(parentText, /Entrega al cliente/);

  const missing = buildRelatedProcessSummary({ session: ab.parent, sessions: [ab.parent] });
  assert.equal(missing.children[0].missing, true);

  const hostile = { parent: { title: 'x'.repeat(5000), steps: Array(500).fill('y'.repeat(500)), actors: Array(100).fill('z') }, children: Array(50).fill({ title: 'h' }) };
  assert.ok(formatRelatedProcessContext(hostile).length <= RELATED_CONTEXT_MAX_CHARS);
  assert.ok(formatRelatedProcessContext(hostile, { maxChars: 300 }).length <= 300);
});

test('el contexto relacionado llega al prompt y el grafo sigue intacto', () => {
  const graph = canvas('A', 'Ventas', ['Recibe pedido']).process_graph;
  const contents = buildConversationContents([], 'Agrega cobranza', graph, 2, 'Proceso padre: «Operación»');
  const lastText = contents[contents.length - 1].parts[0].text;
  assert.match(lastText, /\[CONTEXTO DE PROCESOS RELACIONADOS — solo lectura\]\nProceso padre: «Operación»/);
  assert.match(lastText, /\[ESTADO ACTUAL DEL GRAFO — Turno 2\/15\]/);

  const plain = buildConversationContents([], 'Hola', graph, 1);
  assert.doesNotMatch(plain[plain.length - 1].parts[0].text, /CONTEXTO DE PROCESOS RELACIONADOS/);
});

test('PlantUML y las historias tratan el nodo de subproceso aparte', () => {
  const ab = link(canvas('A', 'Ventas', ['Recibe pedido']), canvas('B', 'Despacho'));
  const puml = graphToPlantUML(ab.parent.process_graph);
  assert.match(puml, /:Subproceso: Despacho;/);
  const handoff = generateEngineeringHandoff(ab.parent.process_graph);
  assert.equal(handoff.user_stories.some((s) => s.step_id === ab.stepId), false);
});

test('el motor local no toca los nodos de subproceso al seguir modelando', () => {
  const ab = link(canvas('A', 'Ventas', ['Recibe pedido', 'Cotiza']), canvas('B', 'Despacho'));
  const res = runDeterministicProcessExtractor('Luego caja cobra y emite la boleta', ab.parent.process_graph, 3, []);
  const next = applyGraphPatches(ab.parent.process_graph, res.graph_patch || []);
  const node = next.steps.find((s) => s.id === ab.stepId);
  assert.equal(node?.step_type, 'SUBPROCESS');
  assert.equal(node?.linked_session_id, 'B');
});

test('las respuestas del LLM no pueden editar, borrar ni fabricar nodos de subproceso', () => {
  const ab = link(canvas('A', 'Ventas', ['Recibe pedido']), canvas('B', 'Despacho'));
  const safe = sanitizeExtractorPayload(
    {
      assistant_message: 'Listo',
      graph_patch: [
        { op: 'remove_step', id: ab.stepId },
        { op: 'update_step', id: ab.stepId, label: 'Otro' },
        { op: 'add_step', step: { id: ab.stepId, actor_id: 'role_ventas', label: 'Pisado' } },
        { op: 'add_step', step: { id: 'stp_new', actor_id: 'role_ventas', label: 'Falso', step_type: 'SUBPROCESS', linked_session_id: 'A' } }
      ]
    },
    ab.parent.process_graph
  );
  assert.equal(safe.graph_patch.length, 1);
  assert.equal(safe.graph_patch[0].step.step_type, 'TASK');
  assert.equal(safe.graph_patch[0].step.linked_session_id, undefined);
});

test('guardar otro lienzo (hijo vinculado o renombrado) no cambia cuál está abierto', async () => {
  const store = new Map();
  const previous = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k)
  };
  try {
    const { saveLocalFormaliaSession, storeLocalCanvasCopy, loadLocalFormaliaSession, loadLocalFormaliaArchive } =
      await import('../src/services/formaliaService.js');
    saveLocalFormaliaSession(canvas('A', 'Ventas'));
    storeLocalCanvasCopy(canvas('B', 'Despacho'));
    assert.equal(loadLocalFormaliaSession().session_id, 'A');
    assert.ok(loadLocalFormaliaArchive().some((s) => s.session_id === 'B'));

    storeLocalCanvasCopy({ ...canvas('A', 'Ventas renombrado') });
    assert.equal(loadLocalFormaliaSession().canvas_title, 'Ventas renombrado');
  } finally {
    globalThis.localStorage = previous;
  }
});
