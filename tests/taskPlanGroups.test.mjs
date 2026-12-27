import test from 'node:test';
import assert from 'node:assert/strict';
import { groupTasksByPlan } from '../src/lib/plans/planView.js';
import { taskQueueNarration } from '../src/lib/agentTasks/taskNarration.js';

const task = (id, plan_id, title = id, status = 'queued') => ({ id, plan_id, title, status, project_id: 'demo', priority: 'normal' });
const PLANS = [
  { id: 'PLAN-A', title: 'Reservas en línea', status: 'approved' },
  { id: 'PLAN-B', title: 'Avisos por correo', status: 'in_review' }
];

test('agrupa por plan en el orden de la cola y deja al final las tareas sin plan', () => {
  const groups = groupTasksByPlan([task('1', null), task('2', 'PLAN-B'), task('3', 'PLAN-A'), task('4', 'PLAN-B')], undefined, PLANS);
  assert.deepEqual(groups.map((g) => [g.title, g.tasks.map((t) => t.id)]), [
    ['Avisos por correo', ['2', '4']],
    ['Reservas en línea', ['3']],
    ['Sin plan', ['1']]
  ]);
  assert.equal(groups[0].notice.blocked, true);
  assert.equal(groups[1].notice.blocked, false);
});

test('ordena por número de fase, también con diez o más', () => {
  const tasks = [task('x', 'PLAN-A', 'Extra'), task('10', 'PLAN-A', 'Fase 10: cierre'), task('2', 'PLAN-A', 'Reservas fase 2: base'), task('0', 'PLAN-A', 'Fase 0: preparar')];
  assert.deepEqual(groupTasksByPlan(tasks)[0].tasks.map((t) => t.id), ['0', '2', '10', 'x']);
});

test('el avance cuenta lo que oculta el filtro y no las canceladas', () => {
  const all = [task('1', 'PLAN-A'), task('2', 'PLAN-A', 'b', 'done'), task('3', 'PLAN-A', 'c', 'cancelled')];
  const [group] = groupTasksByPlan([all[0]], all, PLANS);
  assert.deepEqual([group.done, group.total, group.tasks.length], [1, 2, 1]);
});

test('sin permiso para leer el plan se agrupa igual, con su código', () => {
  const [group] = groupTasksByPlan([task('1', 'PLAN-Z')], undefined, []);
  assert.equal(group.title, 'PLAN-Z');
  assert.equal(group.statusLabel, '');
  assert.deepEqual(groupTasksByPlan([]), []);
});

test('la narración nombra cada plan y conserva qué tarea sigue en la cola', () => {
  const visible = [task('1', 'PLAN-A', 'Fase 2: pagos'), task('2', 'PLAN-A', 'Fase 1: agenda'), task('3', null, 'Suelta')];
  const { fullText, briefText } = taskQueueNarration(visible, visible, () => 'Demo', groupTasksByPlan(visible, visible, PLANS));
  assert.match(fullText, /Plan: Reservas en línea, 0 de 2 completadas/);
  assert.ok(fullText.indexOf('agenda') < fullText.indexOf('pagos'));
  assert.match(fullText, /Tareas sin plan/);
  assert.match(briefText, /Sigue:? .*pagos/);
});
