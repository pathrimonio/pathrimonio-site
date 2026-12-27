import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyPlanContent } from '../src/lib/plans/planModel.js';
import { buildPlanTaskRecords, canCreatePlanTasks, planPhases, previewPlanTasks } from '../src/lib/plans/planTasks.js';

const plan = (includes, overrides = {}) => ({
  id: 'PLAN-A',
  project_id: 'demo',
  title: 'Avisos por correo',
  status: 'approved',
  version: 3,
  approved_version: 2,
  content: {
    ...emptyPlanContent(),
    problem: { statement: 'Nadie se entera de los reclamos', affected: 'Equipo' },
    scope: { includes, excludes: 'Mensajes de texto' },
    context: { storyIds: ['HU-1'], notes: '' },
    acceptance_criteria: ['El correo llega en un minuto', 'No se repite'],
    tests: ['Envío de prueba']
  },
  ...overrides
});

test('las fases se reconocen con coma o dos puntos, y se titulan con su nombre', () => {
  const phases = planPhases(
    'Fase 0, base: guardar las fechas (hoy se pierden) y tomar la línea base. Fase 1: prueba en el lugar. Fase 2, separar puntos (RN-011, US-35): tabla nueva. Se ofrece al terminar la fase 1.'
  );
  assert.deepEqual(phases.map((p) => p.title), ['Fase 0: base', 'Fase 1: prueba en el lugar', 'Fase 2: separar puntos (RN-011, US-35)']);
  assert.match(phases[2].text, /tabla nueva\. Se ofrece al terminar la fase 1\.$/);
  assert.equal(planPhases('Fase 1, IA: esquema. Fase 2: cierre.')[0].title, 'Fase 1: IA');
  assert.equal(planPhases('- Fase 1: tablas\n- Fase 2: pantallas').length, 2);
});

test('sin fases claras el plan es una sola tarea', () => {
  assert.deepEqual(planPhases('Un aviso por cada reclamo nuevo'), []);
  assert.deepEqual(planPhases('Fase 1: todo'), []);
  assert.deepEqual(planPhases('Fase 1: tablas. Fase 1: repetida'), []);
  const [task, ...rest] = buildPlanTaskRecords(plan('Un aviso por cada reclamo nuevo'));
  assert.equal(rest.length, 0);
  assert.equal(task.title, 'Avisos por correo');
  assert.deepEqual(task.acceptance_criteria, ['El correo llega en un minuto', 'No se repite']);
});

test('cada fase genera una tarea en cola, enlazada al plan y en orden', () => {
  const tasks = buildPlanTaskRecords(plan('Fase 1, tablas: crear la cola. Fase 2, envío: mandar el correo.'), {
    project: { id: 'demo', name: 'Demo' },
    actor: { id: 'u1', name: 'Ana' }
  });
  assert.deepEqual(tasks.map((t) => t.title), ['Fase 1: tablas', 'Fase 2: envío']);
  assert.ok(tasks.every((t) => t.plan_id === 'PLAN-A' && t.status === 'queued' && t.project_id === 'demo' && t.target_agent === 'any'));
  assert.notEqual(tasks[0].id, tasks[1].id);
  assert.ok(tasks[0].created_at < tasks[1].created_at);
  assert.match(tasks[0].instructions, /^Plan PLAN-A · Avisos por correo \(aprobado, versión 2\)\./);
  assert.match(tasks[0].instructions, /crear la cola/);
  assert.doesNotMatch(tasks[0].instructions, /mandar el correo/);
  assert.match(tasks[0].prompt, /Nadie se entera de los reclamos/);
  assert.ok(tasks[0].context_refs.qualityGates.length > 0);
  assert.deepEqual(tasks[0].context_refs.storyIds, ['HU-1']);
});

test('los criterios del plan se exigen en la última fase; las anteriores los llevan como referencia', () => {
  const [first, last] = buildPlanTaskRecords(plan('Fase 1: tablas. Fase 2: envío.'));
  assert.deepEqual(first.acceptance_criteria, ['Lo descrito en la Fase 1 queda hecho y comprobado']);
  assert.match(first.instructions, /cumple los que correspondan a esta fase:\n- El correo llega en un minuto/);
  assert.deepEqual(last.acceptance_criteria, ['Lo descrito en la Fase 2 queda hecho y comprobado', 'El correo llega en un minuto', 'No se repite']);
});

test('quien aprueba ve qué tareas piden aceptar un riesgo, y lo excluido no lo dispara', () => {
  const base = plan('Fase 1: agregar un aviso. Fase 2: eliminar la tabla vieja.');
  base.content.scope.excludes = 'Eliminar cuentas';
  const [safe, risky] = previewPlanTasks(base);
  assert.equal(safe.needsConfirmation, false);
  assert.equal(risky.needsConfirmation, true);
});

test('solo se crean tareas en un plan aprobado que no tiene ninguna activa', () => {
  const approved = plan('x');
  assert.equal(canCreatePlanTasks(approved, []), true);
  assert.equal(canCreatePlanTasks(approved, [{ status: 'cancelled' }]), true);
  assert.equal(canCreatePlanTasks(approved, [{ status: 'done' }]), false);
  assert.equal(canCreatePlanTasks({ ...approved, status: 'in_review' }, []), false);
});
