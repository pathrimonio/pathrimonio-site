import assert from 'node:assert/strict';
import test from 'node:test';
import { countDifferences, decisionPayload, findDifferences, unplannedDifference } from '../src/lib/verification/differences.js';
import { taskVerification } from '../src/lib/verification/workStatus.js';
import { loadRepositoryData } from '../src/lib/verification/loadFacts.js';
import { differencesNarration } from '../src/lib/verification/differenceNarration.js';

const NOW = Date.parse('2026-03-10T12:00:00Z');
const at = (day, hour = 0) => new Date(Date.UTC(2026, 2, day, hour)).toISOString();
const repository = { id: 'r1', project_id: 'P1', github_full_name: 'demo-org/app', deploys: true, active: true, last_signal_at: at(10) };

let nextId = 1;
const event = (type, extra = {}) => ({
  id: nextId++, repository_id: 'r1', type, source: 'github', commits: ['aaaaaaa1'], pr_number: 3, result: null,
  environment: null, url: 'https://github.example/x', plan_ids: [], task_ids: [], historical: false, occurred_at: at(5), ...extra
});
const merge = (extra) => event('merge', { task_ids: ['TASK-A'], ...extra });
const revert = () => event('revert', { occurred_at: at(8) });
const ci = (result, extra) => event('ci', { result, occurred_at: at(5, 1), ...extra });
const task = (extra) => ({ id: 'TASK-A', project_id: 'P1', title: 'Tarea A', status: 'done', result_files: ['a.js'], completed_at: at(4), ...extra });
const plan = (extra) => ({ id: 'PLAN-X', project_id: 'P1', title: 'Plan X', status: 'in_progress', ...extra });
const ready = (events, extra = {}) => ({ status: 'ready', repositories: [repository], events, links: [], linksAvailable: true, decisions: [], ...extra });
const find = (input) => findDifferences({ now: NOW, ...input });
const only = (input) => {
  const { items } = find(input);
  assert.equal(items.length, 1, items.map((item) => item.kind).join());
  return items[0];
};
const approved = { result_details: { review: { verdict: 'approved', at: at(7) } } };

test('trabajo fusionado con la tarea aún abierta propone cerrarla', () => {
  for (const status of ['queued', 'in_progress']) {
    const difference = only({ tasks: [task({ status })], data: ready([merge()]) });
    assert.equal(difference.kind, 'merged_open');
    assert.equal(difference.proposal.status, 'done');
    assert.match(difference.sentence, /figura «.+», pero GitHub.+Se propone/);
  }
  assert.equal(find({ tasks: [task({ status: 'queued' })], data: ready([]) }).items.length, 0);
});

test('hecha: sin subir, revertida, CI fallida y por revisar', () => {
  assert.equal(only({ tasks: [task()], data: ready([]) }).kind, 'done_not_submitted');
  assert.equal(only({ tasks: [task()], data: ready([merge(), revert()]) }).kind, 'done_reverted');
  assert.equal(only({ tasks: [task()], data: ready([merge(), ci('failure')]) }).kind, 'done_ci_failed');
  const review = only({ tasks: [task()], data: ready([merge(), ci('success')]) });
  assert.equal(review.kind, 'done_unreviewed');
  assert.equal(review.review, true);
  assert.equal(review.proposal, null);
  assert.deepEqual(review.choices, []);
  assert.equal(countDifferences(find({ tasks: [task()], data: ready([merge()]) })), 0);
  assert.equal(find({ tasks: [task(approved)], data: ready([merge()]) }).items.length, 0);
});

test('rehacer lo revertido quita la diferencia', () => {
  const data = ready([merge(), revert(), merge({ commits: ['bbbbbbb2'], occurred_at: at(9) })]);
  assert.equal(find({ tasks: [task(approved)], data }).items.length, 0);
});

test('cancelada o fallida con cambios fusionados', () => {
  for (const status of ['cancelled', 'failed']) {
    assert.equal(only({ tasks: [task({ status })], data: ready([merge()]) }).kind, 'cancelled_merged');
  }
});

test('sin conexión, repositorio o señal reciente no hay diferencia: no se puede comprobar', () => {
  assert.equal(find({ tasks: [task()], data: { status: 'inactive' } }), null);
  const silent = { repositories: [{ ...repository, last_signal_at: at(1) }] };
  for (const events of [[], [merge()], [merge(), revert()], [merge(), ci('failure')]]) {
    for (const status of ['done', 'queued', 'cancelled']) {
      const result = find({ tasks: [task({ status })], data: ready(events, silent) });
      assert.equal(result.items.length, 0);
      assert.match(result.unverifiable[0].reason, /Sin señales recientes/);
    }
  }
  const none = find({ tasks: [task()], data: ready([], { repositories: [] }) });
  assert.equal(none.items.length, 0);
  assert.match(none.unverifiable[0].reason, /repositorio/);
});

test('diferencias de un plan', () => {
  const tasks = [task({ plan_id: 'PLAN-X', ...approved })];
  const live = event('deployment', { environment: 'production', result: 'success', occurred_at: at(6) });
  assert.equal(find({ plans: [plan()], tasks, data: ready([merge(), ci('success')]) }).items.length, 0, 'fusionado sin publicar sigue en curso');
  const internal = { repositories: [{ ...repository, deploys: false }] };
  assert.equal(find({ plans: [plan()], tasks, data: ready([merge()], internal) }).items[0].proposal.status, 'done');
  const open = find({ plans: [plan()], tasks, data: ready([merge(), ci('success'), live]) }).items[0];
  assert.equal(open.itemType, 'plan');
  assert.equal(open.kind, 'merged_open');
  assert.equal(open.proposal.status, 'done');
  assert.equal(find({ plans: [plan({ status: 'approved' })], tasks, data: ready([merge()]) }).items[0].proposal.status, 'in_progress');

  const done = plan({ status: 'done' });
  const kindOf = (events) => find({ plans: [done], tasks, data: ready(events) }).items.find((item) => item.itemType === 'plan')?.kind;
  assert.equal(kindOf([]), 'done_not_submitted');
  assert.equal(kindOf([merge(), revert()]), 'done_reverted');
  assert.equal(kindOf([merge(), ci('failure')]), 'done_ci_failed');
  assert.equal(kindOf([merge()]), undefined);
  assert.deepEqual(find({ plans: [done], tasks, data: ready([]) }).items.find((i) => i.itemType === 'plan').choices, []);

  const cancelled = only({ plans: [plan({ status: 'cancelled' })], data: ready([merge({ task_ids: [], plan_ids: ['PLAN-X'] })]) });
  assert.equal(cancelled.kind, 'cancelled_merged');
  const noTasks = only({ plans: [done], data: ready([merge({ task_ids: [], plan_ids: ['PLAN-X'] }), ci('failure')]) });
  assert.equal(noTasks.kind, 'done_ci_failed');
});

test('PR sin plan agrupado por repositorio, sin contar enlazados, revertidos ni justificados', () => {
  const loose = merge({ task_ids: [], commits: ['c1'], historical: true });
  const linked = merge({ task_ids: [], commits: ['c2'] });
  const undone = merge({ task_ids: [], commits: ['c3'] });
  const events = [loose, linked, undone, event('revert', { commits: ['c3'], occurred_at: at(8) })];
  const data = ready(events, { links: [{ task_id: 'TASK-A', event_id: linked.id }] });
  const [group] = find({ data }).unplanned;
  assert.equal(group.repository, 'demo-org/app');
  assert.deepEqual(group.changes.map((change) => [change.id, change.historical]), [[loose.id, true]]);

  const payload = decisionPayload(unplannedDifference(group, group.changes[0]), 'justified', { reason: 'Ajuste menor sin tarea' });
  assert.equal(payload.p_item_type, 'change');
  assert.equal(payload.p_expected_status, null);
  const decision = { action: 'justified', item_type: 'change', item_id: String(loose.id), kind: 'unplanned_merge', old_status: null, verified_level: 'code', event_ids: payload.p_event_ids, decided_at: at(9) };
  assert.equal(find({ data: { ...data, decisions: [decision] } }).unplanned.length, 0);
});

test('aceptar y corregir envían el estado visto y la prueba; justificar exige motivo', () => {
  const change = merge();
  const difference = only({ tasks: [task({ status: 'in_progress' })], data: ready([change]) });
  const accepted = decisionPayload(difference, 'accepted');
  assert.equal(accepted.p_expected_status, 'in_progress');
  assert.equal(accepted.p_new_status, 'done');
  assert.ok(accepted.p_event_ids.includes(change.id));
  assert.equal(decisionPayload(difference, 'corrected', { status: 'cancelled' }).p_new_status, 'cancelled');
  assert.throws(() => decisionPayload(difference, 'corrected'), /estado/);
  assert.throws(() => decisionPayload(difference, 'justified', { reason: 'corto' }), /motivo/);
});

const justify = (difference, extra = {}) => ({
  action: 'justified', item_type: difference.itemType, item_id: difference.itemId, kind: difference.kind,
  old_status: difference.declaredStatus, verified_level: difference.level, event_ids: difference.eventIds, decided_at: at(9), ...extra
});

test('una justificación calla la diferencia sin subir el nivel', () => {
  const data = ready([]);
  const decisions = [justify(only({ tasks: [task()], data }))];
  const result = find({ tasks: [task()], data: { ...data, decisions } });
  assert.equal(result.items.length, 0);
  assert.equal(result.justified, 1);
  assert.equal(taskVerification(task(), { ...data, decisions }, { now: NOW }).level, 'none');
});

test('una justificación caduca con un hecho nuevo, otro estado o una nueva entrega', () => {
  const change = merge();
  const events = [change, ci('failure')];
  const difference = only({ tasks: [task()], data: ready(events) });
  const decisions = [justify(difference)];
  const again = (more, extra) => find({ tasks: [task(extra)], data: ready([...events, ...more], { decisions }) }).items;
  assert.equal(again([]).length, 0);
  assert.equal(again([ci('failure', { occurred_at: at(9) })]).length, 1, 'otra ejecución fallida');
  assert.equal(again([revert()])[0].kind, 'done_reverted');
  assert.equal(again([], { completed_at: at(9, 5) }).length, 1, 'se volvió a entregar');
  assert.equal(again([], { status: 'queued' }).length, 1);
});

test('publicar de nuevo lo mismo no despierta la justificación', () => {
  const change = merge();
  const live = (day) => event('deployment', { result: 'success', environment: 'production', occurred_at: at(day) });
  const events = [change, live(6)];
  const decisions = [justify(only({ tasks: [task({ status: 'cancelled' })], data: ready(events) }))];
  assert.equal(find({ tasks: [task({ status: 'cancelled' })], data: ready([...events, live(9)], { decisions }) }).items.length, 0);
});

test('sin la tabla de decisiones las diferencias se ven pero no se puede decidir', async () => {
  const client = {
    from(table) {
      const rows = table === 'project_repositories' ? [repository] : [];
      const result = table === 'status_decisions' ? { data: null, error: { code: 'PGRST205' } } : { data: rows, error: null };
      const builder = new Proxy({}, { get: (_t, method) => (method === 'then' ? (resolve) => resolve(result) : () => builder) });
      return builder;
    }
  };
  const data = await loadRepositoryData(client);
  assert.equal(data.status, 'ready');
  assert.equal(data.decisionsAvailable, false);
});

test('la narración distingue «no hay» de «no se pudo comprobar»', () => {
  const name = (id) => id;
  const text = (input) => differencesNarration(find(input), name).lines.map((line) => line.text).join(' | ');
  assert.match(text({ tasks: [task(approved)], data: ready([merge()]) }), /Ninguna/);
  assert.match(text({ tasks: [task()], data: ready([], { repositories: [] }) }), /P1/);
  assert.match(text({ tasks: [task({ status: 'queued' })], data: ready([merge()]) }), /1 /);
});
