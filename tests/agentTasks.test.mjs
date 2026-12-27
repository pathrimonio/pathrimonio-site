import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assessAgentTaskRisk,
  buildAgentTaskRecord,
  parseCriteria,
  sortAgentTaskQueue,
  summarizeAgentTasks,
  validateAgentTaskDraft
} from '../src/lib/agentTasks/agentTaskModel.js';

const project = { id: 'P1', name: 'Tienda' };
const workspace = {
  actors: [{ id: 'R1', projectId: 'P1', kind: 'software_role', name: 'Operador de caja' }],
  stories: [{ id: 'US-1', projectId: 'P1', role: 'Cajero', action: 'cobrar una venta', benefit: 'cerrar la caja' }],
  interfaces: [{ id: 'I1', projectId: 'P1', title: 'Caja', roles: ['Operador de caja'], dataUsage: [{ tableName: 'ventas', attribute: 'total' }] }],
  dataModels: [{ id: 'T1', projectId: 'P1', tableName: 'ventas', attributes: [{ name: 'id', isPrimary: true }, { name: 'total' }] }],
  flows: [{ id: 'F1', projectId: 'P1', code: 'BP-01', name: 'Venta', steps: [] }],
  rules: [{ id: 'BR-1', projectId: 'P1', code: 'BR-01', name: 'Caja cuadrada', statement: 'El cierre exige cuadre', linkedDataModelIds: ['T1'] }]
};

test('los criterios se separan por línea y pierden viñetas', () => {
  assert.deepEqual(parseCriteria('- El filtro persiste\n2) Tests verdes\n\n[ ] Sin errores'), ['El filtro persiste', 'Tests verdes', 'Sin errores']);
});

test('un borrador sin proyecto concreto ni instrucciones no se despacha', () => {
  const result = validateAgentTaskDraft({ projectId: 'all', title: 'ok', instructions: 'corto' });
  assert.equal(result.ok, false);
  assert.deepEqual(Object.keys(result.errors).sort(), ['acceptanceCriteria', 'instructions', 'projectId', 'title']);
});

test('el registro lleva el prompt con contexto SDD, criterios, riesgo y el protocolo de cierre', () => {
  const draft = {
    projectId: 'P1',
    title: 'Mostrar el total del día en Caja',
    instructions: 'Agrega en la interfaz Caja un resumen del total vendido hoy usando la tabla ventas.',
    acceptanceCriteria: ['El total coincide con ventas'],
    priority: 'high',
    contextRefs: { storyIds: ['US-1'], interfaceIds: ['I1'], dataModelIds: ['T1'], ruleIds: ['BR-1'] }
  };
  const assessment = assessAgentTaskRisk({ title: draft.title, instructions: draft.instructions, projectId: 'P1', workspace });
  const record = buildAgentTaskRecord({ draft, project, workspace, actor: { id: 'USR-1', name: 'Ana' }, assessment, now: new Date('2026-12-06T10:00:00Z') });

  assert.match(record.id, /^TASK-/);
  assert.equal(record.status, 'queued');
  assert.equal(record.priority, 'high');
  assert.equal(record.created_by_name, 'Ana');
  assert.equal(record.risk_level, assessment.level);
  assert.match(record.prompt, new RegExp(`# ${record.id} · Mostrar el total del día en Caja`));
  assert.match(record.prompt, /- \[ \] El total coincide con ventas/);
  assert.match(record.prompt, /US-1: Como Cajero quiero cobrar una venta para cerrar la caja/);
  assert.match(record.prompt, /BR-01: Caja cuadrada — El cierre exige cuadre/);
  assert.match(record.prompt, /Riesgo [A-ZÍ]+ \(\d+\/100\)/);
  assert.match(record.prompt, new RegExp(`complete_agent_task\\\` \\(task_id: ${record.id}\\)`));
});

test('una tarea destructiva sale con riesgo crítico y exige confirmación antes de encolarla', () => {
  const assessment = assessAgentTaskRisk({ title: 'Limpieza', instructions: 'Elimina la tabla ventas, ya no se usa.', projectId: 'P1', workspace });
  assert.equal(assessment.change.kind, 'data.drop_table');
  assert.equal(assessment.level, 'critico');
  assert.equal(assessment.requiresConfirmation, true);
});

test('las tareas creadas a la vez se toman por número de fase', () => {
  const at = '2026-12-01T10:00:00Z';
  const task = (id, title, created_at = at) => ({ id, title, priority: 'normal', created_at });
  const queue = sortAgentTaskQueue([task('x', 'Suelta'), task('10', 'Fase 10: cierre'), task('2', 'Ventas fase 2: base'), task('0', 'Fase 0: preparar'), task('old', 'Fase 9: anterior', '2026-11-01T10:00:00Z')]);
  assert.deepEqual(queue.map((t) => t.id), ['old', '0', '2', '10', 'x']);
});

test('la cola se ordena por prioridad y luego por antigüedad', () => {
  const queue = sortAgentTaskQueue([
    { id: 'a', priority: 'normal', created_at: '2026-12-01' },
    { id: 'b', priority: 'urgent', created_at: '2026-12-03' },
    { id: 'c', priority: 'normal', created_at: '2026-11-30' }
  ]);
  assert.deepEqual(queue.map((t) => t.id), ['b', 'c', 'a']);
  assert.deepEqual(summarizeAgentTasks([{ status: 'queued' }, { status: 'done' }, { status: 'queued' }]), {
    total: 3,
    queued: 2,
    in_progress: 0,
    done: 1,
    failed: 0,
    cancelled: 0
  });
});
