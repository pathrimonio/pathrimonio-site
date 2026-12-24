import test from 'node:test';
import assert from 'node:assert/strict';
import { applyGraphPatches, createInitialProcessGraph } from '../src/lib/formalia/schema.js';
import { extractProcessTurn, sanitizeExtractorPayload } from '../src/lib/formalia/extractorEngine.js';
import {
  PROPOSAL_STATUS,
  buildChangeProposal,
  buildContrast,
  describeDiff,
  diffGraphs,
  pendingProposalMessage,
  sanitizePatches,
  supersedePending
} from '../src/lib/formalia/changeProposal.js';
import { missingDetailPatches } from '../src/lib/formalia/stepDetails.js';
import { applyChangeProposal } from '../src/services/formaliaService.js';
import { formaliaFlowId, formaliaSoftwareFlowId } from '../src/lib/flows/formaliaImport.js';
import { planFormaliaRegistry } from '../src/lib/flows/formaliaRegistry.js';
import { syncFormaliaRegistry } from '../src/services/formaliaRegistryService.js';
import { validateFlow } from '../src/lib/flows/flowModel.js';
import { flowFromRow, flowToRow, ruleFromRow, ruleToRow } from '../src/lib/flows/flowRows.js';

const basePatches = [
  { op: 'set_context', process_name: 'Venta en mostrador', company_name: 'Ferretería Sol' },
  { op: 'add_role', actor: { id: 'act_cliente', name: 'Cliente', type: 'EXTERNAL_CUSTOMER' } },
  { op: 'add_role', actor: { id: 'role_caja', name: 'Caja', type: 'INTERNAL_ADMIN_ROLE' } },
  { op: 'add_role', actor: { id: 'role_almacen', name: 'Almacén', type: 'INTERNAL_ADMIN_ROLE' } },
  { op: 'add_step', step: { id: 's1', actor_id: 'act_cliente', label: 'Pide productos', step_type: 'TRIGGER', channel: 'presencial' } },
  { op: 'add_step', step: { id: 's2', actor_id: 'role_caja', label: 'Cobra el pedido', channel: 'web_portal', system_action: 'Emite la boleta electrónica' } },
  { op: 'add_step', step: { id: 's3', actor_id: 'role_almacen', label: 'Entrega los productos', step_type: 'END', channel: 'presencial' } },
  { op: 'add_edge', from: 's1', to: 's2' },
  { op: 'add_edge', from: 's2', to: 's3', condition: 'Pago confirmado' }
];
const canvas = () => applyGraphPatches(createInitialProcessGraph('FIA-T'), basePatches);
const sessionWith = (extra = {}) => ({
  session_id: 'FIA-T',
  canvas_title: 'Venta en mostrador',
  project_id: 'P1',
  process_graph: canvas(),
  messages: [],
  versions: [],
  ...extra
});

const memoryRepo = ({ flows = [], rules = [], tamper = false } = {}) => {
  const store = { flows: new Map(flows.map((f) => [f.id, flowToRow(f)])), rules: new Map(rules.map((r) => [r.id, ruleToRow(r)])), writes: [] };
  return {
    store,
    findFlowProject: async (id) => store.flows.get(id)?.project_id || null,
    load: async (projectId) => ({
      flows: [...store.flows.values()].filter((f) => f.project_id === projectId).map(flowFromRow),
      rules: [...store.rules.values()].filter((r) => r.project_id === projectId).map(ruleFromRow)
    }),
    listActors: async () => [{ id: 'ACT-1', name: 'caja' }],
    saveFlow: async (flow) => {
      store.writes.push(flow.id);
      if (!tamper) store.flows.set(flow.id, JSON.parse(JSON.stringify(flowToRow(flow))));
    },
    saveRule: async (rule) => {
      store.writes.push(rule.id);
      store.rules.set(rule.id, ruleToRow(rule));
    }
  };
};

test('un turno del chat propone y no toca el lienzo', async () => {
  const graph = createInitialProcessGraph('FIA-T');
  const snapshot = JSON.stringify(graph);
  const text = 'El cliente pide por WhatsApp, el vendedor registra la orden en Excel y caja cobra y emite la boleta';
  const extraction = await extractProcessTurn({ userMessage: text, currentGraph: graph });
  const { proposal } = buildChangeProposal({ baseGraph: graph, extraction, userMessage: text });
  assert.equal(proposal.status, PROPOSAL_STATUS.PENDING);
  assert.equal(JSON.stringify(graph), snapshot);
  assert.doesNotMatch(extraction.assistant_message, /\b(agregué|quité|dejé|descompuse)\b/i);
  assert.ok(applyGraphPatches(graph, proposal.patches).steps.every((s) => s.description));
});

test('una consulta sin cambios no genera sugerencia ni reemplaza la pendiente', () => {
  const result = buildChangeProposal({ baseGraph: canvas(), extraction: { graph_patch: [], completeness_score: 40 }, userMessage: '¿Cuántos pasos hay?' });
  assert.deepEqual(result, { changed: false, proposal: null });
});

test('la sugerencia nueva acumula la anterior sin aplicar', () => {
  const pending = [{ op: 'add_step', step: { id: 's4', actor_id: 'role_caja', label: 'Archiva la copia' } }];
  const { proposal } = buildChangeProposal({
    baseGraph: canvas(),
    pendingPatches: pending,
    extraction: { graph_patch: [{ op: 'update_step', id: 's4', label: 'Archiva la boleta' }], completeness_score: 50 }
  });
  const added = diffGraphs(canvas(), applyGraphPatches(canvas(), proposal.patches)).steps.filter((r) => r.status === 'added');
  assert.deepEqual(added.map((r) => r.after.title), ['Archiva la boleta']);

  const messages = supersedePending([{ id: 'm1', proposal: { status: 'pending' } }, { id: 'm2', proposal: { status: 'applied' } }]);
  assert.deepEqual(messages.map((m) => m.proposal.status), ['superseded', 'applied']);
  assert.equal(pendingProposalMessage(messages), null);
});

test('los detalles del modelo sobreviven a la limpieza y llegan al grafo', () => {
  const clean = sanitizeExtractorPayload(
    {
      assistant_message: 'Te propongo registrar el crédito',
      quick_replies: ['Sí'],
      completeness_score: 60,
      graph_patch: [
        { op: 'set_context', objective: 'Vender sin errores de stock' },
        { op: 'update_step', id: 's2', business_rules: ['Crédito máximo de S/ 500', ' crédito máximo de s/ 500 '], exceptions: ['Si rechaza la tarjeta, paga en efectivo'], duration: '5 minutos', data_fields: ['RUC'] },
        { op: 'add_note', note: { kind: 'meta', text: 'Atender 80 clientes por día' } }
      ]
    },
    canvas()
  );
  const graph = applyGraphPatches(canvas(), clean.graph_patch);
  const step = graph.steps.find((s) => s.id === 's2');
  assert.deepEqual(step.business_rules, ['Crédito máximo de S/ 500']);
  assert.equal(step.duration, '5 minutos');
  assert.equal(step.system_action, 'Emite la boleta electrónica');
  assert.equal(graph.business_context.objective, 'Vender sin errores de stock');
  assert.equal(graph.notes[0].text, 'Atender 80 clientes por día');
});

test('lo que el modelo omite se conserva como nota, sin duplicar lo que ya registró', () => {
  const text = 'Caja cobra el pedido. Solo se da crédito hasta S/ 500 por cliente. Los sábados cerramos a las 2 pm. ¿Qué te parece?';
  const missing = missingDetailPatches(text, canvas());
  assert.deepEqual(missing.map((p) => p.note.text), ['Solo se da crédito hasta S/ 500 por cliente', 'Los sábados cerramos a las 2 pm']);

  const covered = applyGraphPatches(canvas(), [{ op: 'update_step', id: 's2', business_rules: ['Crédito hasta S/ 500 por cliente'] }]);
  assert.deepEqual(missingDetailPatches(text, covered).map((p) => p.note.kind), ['plazo']);
  const twice = applyGraphPatches(applyGraphPatches(canvas(), missing), missing);
  assert.equal(twice.notes.length, 2);
});

test('el contraste alinea lo actual con lo propuesto y detalla cada campo', () => {
  const contrast = buildContrast(sessionWith(), [
    { op: 'update_step', id: 's2', channel: 'app_movil', duration: '5 minutos' },
    { op: 'remove_step', id: 's1' },
    { op: 'add_step', step: { id: 's4', actor_id: 'role_almacen', label: 'Alista el pedido' }, insert_after: 's2' }
  ]);
  assert.deepEqual(contrast.process.steps.map((r) => [r.id, r.status]), [['s1', 'removed'], ['s2', 'changed'], ['s4', 'added'], ['s3', 'same']]);
  assert.deepEqual(contrast.process.steps[1].changed, ['channel', 'duration']);
  assert.equal(contrast.process.steps[1].before.fields.find((f) => f.key === 'channel').value, 'Portal web');
  assert.equal(contrast.software.steps.find((r) => r.id === 's2').status, 'changed');
  assert.ok(contrast.flows.process.before && contrast.flows.software.after);
  assert.ok(describeDiff(contrast.process).some((l) => l.text === 'Nuevo paso «Alista el pedido», a cargo de Almacén'));
});

test('renombrar un paso no marca como cambiados a los que apuntan a él', () => {
  const diff = buildContrast(sessionWith(), [{ op: 'update_step', id: 's3', label: 'Entrega en mostrador' }]).process;
  assert.deepEqual(diff.counts, { added: 0, changed: 1, removed: 0, same: 2 });
});

test('aplicar cambia el lienzo una sola vez, crea versión y guarda qué cambió', () => {
  const session = sessionWith({
    messages: [{ id: 'm1', role: 'assistant', content: 'x', proposal: { status: 'pending', completeness_score: 77, requests: ['agrega alistado'], patches: [{ op: 'add_step', step: { id: 's4', actor_id: 'role_almacen', label: 'Alista el pedido' } }] } }]
  });
  const applied = applyChangeProposal(session, 'm1');
  assert.equal(applied.process_graph.steps.length, 4);
  assert.equal(applied.process_graph.completeness_score, 77);
  assert.equal(applied.versions.length, 1);
  assert.equal(applied.versions[0].change_summary, 'agrega alistado');
  const { proposal } = applied.messages[0];
  assert.equal(proposal.status, 'applied');
  assert.deepEqual(proposal.diff.process.steps.map((r) => r.id), ['s4']);
  assert.equal(applyChangeProposal(applied, 'm1'), applied);
});

test('los parches pendientes que llegan del navegador se validan', () => {
  assert.equal(sanitizePatches([{ op: 'remove_step', id: 's1' }, { op: 'drop_table' }, { op: 'add_step', step: { label: 3 } }, null]).length, 1);
  assert.deepEqual(sanitizePatches('nada'), []);
});

test('el lienzo se registra como PN, FS y reglas, y repetir no vuelve a escribir', async () => {
  const session = sessionWith();
  session.process_graph = applyGraphPatches(session.process_graph, [{ op: 'update_step', id: 's2', business_rules: ['Crédito máximo de S/ 500'] }]);
  const repo = memoryRepo();
  const result = await syncFormaliaRegistry(session, { repo });
  assert.equal(result.status, 'registered');
  assert.deepEqual(result.flows.map((f) => [f.code, f.action, f.verified]), [['PN-001', 'created', true], ['FS-001', 'created', true]]);

  const { flows, rules } = await repo.load('P1');
  const [pn, fs] = ['business', 'software'].map((kind) => flows.find((f) => f.kind === kind));
  assert.equal(fs.implementsFlowId, pn.id);
  assert.equal(rules[0].code, 'RN-001');
  assert.equal(rules[0].category, 'constraint');
  assert.deepEqual(pn.steps.find((s) => s.id === 's2').ruleIds, [rules[0].id]);
  assert.equal(pn.steps.find((s) => s.id === 's2').actorId, 'ACT-1');
  assert.deepEqual(fs.steps.map((s) => s.type), ['start', 'system', 'end']);
  assert.equal(fs.steps[1].label, 'Emite la boleta electrónica');
  for (const flow of [pn, fs]) assert.deepEqual(validateFlow(flow).filter((i) => i.severity === 'alta'), []);

  const writes = repo.store.writes.length;
  const again = await syncFormaliaRegistry(session, { repo });
  assert.deepEqual(again.flows.map((f) => f.action), ['unchanged', 'unchanged']);
  assert.equal(repo.store.writes.length, writes);
});

test('actualizar conserva enlaces, textos y pasos agregados a mano', async () => {
  const session = sessionWith();
  const repo = memoryRepo();
  await syncFormaliaRegistry(session, { repo });
  const pnId = formaliaFlowId('FIA-T');
  const row = repo.store.flows.get(pnId);
  row.status = 'validated';
  row.steps = row.steps.map((s) =>
    s.id === 's2'
      ? { ...s, label: 'Cobra y revisa billetes', interfaceId: 'INT-1', dataModelIds: ['T1'], description: `${s.description}\nPreguntar siempre por la propina`, next: [...s.next, { to: 'ST-MANO', label: 'Factura' }] }
      : s
  );
  row.steps.push({ id: 'ST-MANO', type: 'task', label: 'Emite factura', next: [{ to: 's3', label: '' }] });

  session.versions = [{ process_graph: session.process_graph }];
  session.process_graph = applyGraphPatches(session.process_graph, [
    { op: 'update_step', id: 's2', duration: '3 minutos' },
    { op: 'remove_step', id: 's1' },
    { op: 'update_step', id: 's3', label: 'Entrega y despide' }
  ]);
  const result = await syncFormaliaRegistry(session, { repo });
  assert.equal(result.status, 'registered');
  const pn = (await repo.load('P1')).flows.find((f) => f.id === pnId);
  const byId = new Map(pn.steps.map((s) => [s.id, s]));
  assert.equal(pn.status, 'validated');
  assert.equal(byId.get('s2').label, 'Cobra y revisa billetes');
  assert.equal(byId.get('s2').interfaceId, 'INT-1');
  assert.match(byId.get('s2').description, /Tiempo: 3 minutos[\s\S]*Preguntar siempre por la propina/);
  assert.ok(byId.get('s2').next.some((e) => e.to === 'ST-MANO'));
  assert.ok(byId.has('ST-MANO'));
  assert.equal(byId.has('s1'), false);
  assert.equal(byId.get('s3').label, 'Entrega y despide');
});

test('una regla que sale del lienzo se deroga y se desenlaza; si vuelve, revive', async () => {
  const session = sessionWith();
  const withRule = applyGraphPatches(session.process_graph, [{ op: 'update_step', id: 's2', business_rules: ['Solo efectivo'] }]);
  const repo = memoryRepo();
  await syncFormaliaRegistry({ ...session, process_graph: withRule }, { repo });
  await syncFormaliaRegistry(session, { repo });
  let data = await repo.load('P1');
  assert.equal(data.rules[0].status, 'deprecated');
  assert.deepEqual(data.flows.find((f) => f.id === formaliaFlowId('FIA-T')).steps.find((s) => s.id === 's2').ruleIds, []);
  await syncFormaliaRegistry({ ...session, process_graph: withRule }, { repo });
  data = await repo.load('P1');
  assert.deepEqual(data.rules.map((r) => r.status), ['active']);
});

test('un proceso modelado a mano con el mismo nombre no se sobrescribe', () => {
  const twin = { id: 'FLOW-MANO', projectId: 'P1', kind: 'business', code: 'PN-004', name: 'venta en mostrador', steps: [] };
  const plan = planFormaliaRegistry(sessionWith(), { projectId: 'P1', flows: [twin] });
  assert.deepEqual(plan.conflicts.map((f) => f.code), ['PN-004']);
  assert.deepEqual(plan.entries.map(({ flow }) => [flow.id, flow.implementsFlowId]), [[formaliaSoftwareFlowId('FIA-T'), 'FLOW-MANO']]);
});

test('el registro solo se da por hecho si la base lo devuelve', async () => {
  const lost = await syncFormaliaRegistry(sessionWith(), { repo: memoryRepo({ tamper: true }) });
  assert.equal(lost.status, 'failed');
  const denied = await syncFormaliaRegistry(sessionWith(), {
    repo: { ...memoryRepo(), saveFlow: async () => { throw Object.assign(new Error('new row violates row-level security policy'), { code: '42501' }); } }
  });
  assert.equal(denied.status, 'failed');
  assert.match(denied.error, /no puede editar/);
  assert.equal((await syncFormaliaRegistry(sessionWith({ project_id: null }), { repo: memoryRepo() })).status, 'no_project');
});

test('el flujo de software salta los pasos físicos y conserva las condiciones', () => {
  const graph = applyGraphPatches(canvas(), [
    { op: 'add_step', step: { id: 's5', actor_id: 'role_almacen', label: 'Avisa al cliente', system_action: 'Envía un WhatsApp automático' } },
    { op: 'add_edge', from: 's3', to: 's5', condition: 'Entregado' }
  ]);
  const { flows } = buildContrast({ ...sessionWith(), process_graph: graph }, []);
  const s2 = flows.software.after.steps.find((s) => s.id === 's2');
  assert.deepEqual(s2.next, [{ to: 's5', label: 'Pago confirmado · Entregado' }]);
});

test('una condición suelta se registra como regla del proyecto, no como un paso', async () => {
  const text = 'El cliente pide por WhatsApp y caja cobra el pedido. Solo se da crédito hasta S/ 500 por cliente.';
  const graph = createInitialProcessGraph('FIA-T');
  const extraction = await extractProcessTurn({ userMessage: text, currentGraph: graph });
  const { proposal } = buildChangeProposal({ baseGraph: graph, extraction, userMessage: text });
  const next = applyGraphPatches(graph, proposal.patches);
  assert.ok(next.steps.every((s) => !/500/.test(s.label)));
  assert.deepEqual(next.notes.map((n) => n.kind), ['regla']);
  const plan = planFormaliaRegistry(sessionWith({ process_graph: next }), { projectId: 'P1' });
  assert.deepEqual(plan.rules.map((r) => r.statement), ['Solo se da crédito hasta S/ 500 por cliente']);
});

test('un paso nuevo no hereda la identidad del que la misma sugerencia quita', () => {
  const { proposal } = buildChangeProposal({
    baseGraph: canvas(),
    pendingPatches: [{ op: 'remove_step', id: 's3' }],
    extraction: {
      graph_patch: [
        { op: 'add_step', step: { id: 's3', actor_id: 'role_almacen', label: 'Embala el pedido' } },
        { op: 'add_edge', from: 's2', to: 's3' }
      ]
    }
  });
  const next = applyGraphPatches(canvas(), proposal.patches);
  const diff = diffGraphs(canvas(), next);
  assert.deepEqual(diff.steps.filter((r) => ['added', 'removed'].includes(r.status)).map((r) => [r.status, (r.after || r.before).title]).sort(), [
    ['added', 'Embala el pedido'],
    ['removed', 'Entrega los productos']
  ]);
  assert.ok(next.transitions.some((e) => e.from === 's2' && e.to === 's3_2'));
});

test('un plazo suelto se conserva como nota y no como paso', async () => {
  const text = 'Almacén prepara el pedido y lo registra en el sistema. Demoramos 2 horas en alistar.';
  const graph = createInitialProcessGraph('FIA-T');
  const extraction = await extractProcessTurn({ userMessage: text, currentGraph: graph });
  const { proposal } = buildChangeProposal({ baseGraph: graph, extraction, userMessage: text });
  const next = applyGraphPatches(graph, proposal.patches);
  assert.ok(next.steps.every((s) => !/2 horas/.test(s.label)));
  assert.deepEqual(next.notes.map((n) => [n.kind, n.text]), [['plazo', 'Demoramos 2 horas en alistar']]);
});

test('un proceso que ya adoptó una versión nueva se actualiza y se verifica sin perderla', async () => {
  const repo = memoryRepo();
  await syncFormaliaRegistry(sessionWith(), { repo });
  // La base conserva la versión: flowToRow no la envía.
  const versions = new Map([[formaliaFlowId('FIA-T'), 2]]);
  const load = repo.load;
  repo.load = async (projectId) => {
    const data = await load(projectId);
    return { ...data, flows: data.flows.map((f) => ({ ...f, version: versions.get(f.id) || 1 })) };
  };
  const again = await syncFormaliaRegistry(sessionWith(), { repo });
  assert.deepEqual([again.status, ...again.flows.map((f) => f.action)], ['registered', 'unchanged', 'unchanged']);

  const changed = sessionWith();
  changed.process_graph = applyGraphPatches(changed.process_graph, [{ op: 'update_step', id: 's2', duration: '3 minutos' }]);
  const result = await syncFormaliaRegistry(changed, { repo });
  assert.equal(result.status, 'registered', result.error);
});
