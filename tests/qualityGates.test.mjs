import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAgentTaskRecord } from '../src/lib/agentTasks/agentTaskModel.js';
import {
  buildApprovalPatch,
  buildChangeRequestPatch,
  checkClosingEvidence,
  countPendingReview,
  openGates,
  resolveQualityGates,
  suggestQualityGates,
  taskQualityGates,
  taskReviewState
} from '../src/lib/agentTasks/qualityGates.js';
import { claimedTaskGuide, completeAgentTask } from '../mcp/workQueues.mjs';
import { buildPendingSummary } from '../mcp/projectReadModels.mjs';

const NOW = new Date('2026-12-24T10:00:00Z');
const project = { id: 'P1', name: 'Tienda' };
const ok = (gate) => ({ gate, status: 'passed', detail: `Comprobado en la prueba de ${gate}` });
const BASE = ['criterios', 'pruebas', 'decision'];

const makeTask = (overrides = {}) => ({
  id: 'TASK-1',
  project_id: 'P1',
  title: 'Mostrar el vuelto',
  prompt: '# TASK-1',
  status: 'in_progress',
  claimed_by: 'Claude Code',
  context_refs: { qualityGates: [...BASE, 'usuario'] },
  result_files: [],
  result_details: {},
  ...overrides
});

function fakeSupabase(task) {
  const row = structuredClone(task);
  const from = () => {
    let patch = null;
    const filters = [];
    const builder = {
      select: () => builder,
      update: (value) => ((patch = value), builder),
      eq: (col, value) => (filters.push((r) => r[col] === value), builder),
      in: (col, values) => (filters.push((r) => values.includes(r[col])), builder),
      maybeSingle: async () => {
        if (!filters.every((f) => f(row))) return { data: null, error: null };
        if (patch) Object.assign(row, patch);
        return { data: structuredClone(row), error: null };
      }
    };
    return builder;
  };
  return { row, from };
}

test('toda tarea pide criterios, pruebas y decisión; lo demás sale del cambio', () => {
  assert.deepEqual(suggestQualityGates({ title: 'Corregir texto', instructions: 'Cambia el título de la portada.' }), BASE);
  const gates = suggestQualityGates({
    title: 'Agente de IA para reclamos',
    instructions: 'Agrega una migración, conecta la API de WhatsApp y protege los datos personales.'
  });
  assert.deepEqual(gates, [...BASE, 'datos', 'seguridad', 'integracion', 'evals']);
  assert.ok(suggestQualityGates({ assessment: { level: 'alto' } }).includes('operacion'));
  assert.ok(suggestQualityGates({ contextRefs: { interfaceIds: ['I1'] } }).includes('usuario'));
});

test('una palabra que contiene «ia» no pide EVALs', () => {
  assert.deepEqual(suggestQualityGates({ instructions: 'Envía la historia del día por la vía habitual.' }), BASE);
});

test('la persona ajusta las puertas, pero no puede quitar las básicas', () => {
  assert.deepEqual(resolveQualityGates([...BASE, 'datos'], { datos: false, evals: true, pruebas: false }), [...BASE, 'evals']);
});

test('la tarea guarda sus puertas y el prompt las explica junto al problema real', () => {
  const record = buildAgentTaskRecord({
    draft: {
      title: 'Agrega un filtro',
      problem: 'El almacenero revisa 80 reportes a mano.',
      instructions: 'Agrega un filtro por estado en la pantalla del buzón.',
      acceptanceCriteria: ['El filtro persiste']
    },
    project,
    now: NOW
  });
  assert.deepEqual(taskQualityGates(record), [...BASE, 'usuario']);
  assert.match(record.prompt, /## Problema real que resuelve\nEl almacenero revisa 80 reportes a mano\./);
  assert.match(record.prompt, /- `pruebas` · Pruebas:/);
  assert.match(record.prompt, /Lo confirma una persona en la revisión, no tú: Validación con un usuario real/);
  assert.deepEqual(claimedTaskGuide(record).quality_gates.map((g) => g.gate), BASE);
});

test('una tarea no se cierra como hecha sin evidencia concreta', async () => {
  const sb = fakeSupabase(makeTask());
  await assert.rejects(completeAgentTask(sb, { taskId: 'TASK-1', summary: 'Listo', evidence: [ok('criterios')] }), /Falta `pruebas`[\s\S]*Falta `decision`/);
  await assert.rejects(
    completeAgentTask(sb, { taskId: 'TASK-1', summary: 'Listo', evidence: [ok('criterios'), ok('decision'), { gate: 'pruebas', status: 'passed', detail: 'ok' }] }),
    /`pruebas` \(Pruebas\) necesita un detalle concreto/
  );
  await assert.rejects(
    completeAgentTask(sb, { taskId: 'TASK-1', summary: 'Listo', evidence: [ok('criterios'), ok('decision'), { ...ok('pruebas'), status: 'failed' }] }),
    /no cumple/
  );
  assert.equal(sb.row.status, 'in_progress');
});

test('con evidencia queda por revisar y el agente no puede aprobarse', async () => {
  const sb = fakeSupabase(makeTask());
  const log = [];
  const { task } = await completeAgentTask(sb, {
    taskId: 'TASK-1',
    summary: 'Vuelto agregado',
    evidence: BASE.map(ok),
    details: { commit: 'abc', review: { verdict: 'approved' }, review_history: [{ verdict: 'approved' }] },
    audit: async (entry) => (log.push(entry), { id: 'AUD-1' }),
    now: NOW
  });
  assert.equal(task.status, 'done');
  assert.equal(taskReviewState(task), 'pending');
  assert.equal(task.result_details.commit, 'abc');
  assert.equal(task.result_details.review_history, undefined);
  assert.equal(task.audit_log_id, 'AUD-1');
  assert.equal(log[0].metadata.evidence.length, 3);
  assert.equal(countPendingReview([task]), 1);
});

test('una tarea fallida o anterior a las puertas se cierra sin evidencia', async () => {
  assert.equal(checkClosingEvidence(makeTask(), [], 'failed').ok, true);
  const legacy = fakeSupabase(makeTask({ context_refs: {} }));
  const { task } = await completeAgentTask(legacy, { taskId: 'TASK-1', summary: 'Documentado' });
  assert.equal(task.status, 'done');
});

test('aprobar exige explicar lo que nadie comprobó', () => {
  const evidence = [ok('criterios'), ok('decision'), { gate: 'pruebas', status: 'pending', detail: 'Sin acceso a la base' }];
  const task = makeTask({ status: 'done', result_details: { quality: { evidence } } });
  assert.deepEqual(openGates(task), ['pruebas', 'usuario']);
  assert.throws(() => buildApprovalPatch(task, { note: '' }), /Pruebas, Validación con un usuario real/);
  const patch = buildApprovalPatch(task, { note: 'Rosa cobró 3 ventas reales en caja', reviewer: { name: 'Ana' }, now: NOW });
  const approved = { ...task, ...patch };
  assert.equal(taskReviewState(approved), 'approved');
  assert.deepEqual(approved.result_details.review.confirmed_gates, ['pruebas', 'usuario']);
  assert.throws(() => buildApprovalPatch(approved, { note: 'Otra vez por si acaso' }), /aún no se aprobó/);
});

test('pedir cambios devuelve la tarea a la cola con la nota y conserva el historial al volver a cerrar', async () => {
  const done = makeTask({ status: 'done', result_summary: 'Vuelto agregado', result_details: { quality: { evidence: BASE.map(ok) } } });
  assert.throws(() => buildChangeRequestPatch(done, { note: 'mal' }), /qué debe corregir/);
  const requeued = { ...done, ...buildChangeRequestPatch(done, { note: 'El vuelto sale negativo si pagan exacto', reviewer: { name: 'Ana' }, now: NOW }) };
  assert.equal(requeued.status, 'queued');
  assert.equal(requeued.claimed_by, null);
  assert.match(requeued.prompt, /## Cambios pedidos en la revisión 1\nEntrega anterior: Vuelto agregado\nAna pide: El vuelto sale negativo/);

  const sb = fakeSupabase(requeued);
  const { task } = await completeAgentTask(sb, { taskId: 'TASK-1', summary: 'Corregido', evidence: BASE.map(ok) });
  assert.equal(taskReviewState(task), 'pending');
  assert.equal(task.result_details.review_history[0].result_summary, 'Vuelto agregado');
});

test('el resumen del proyecto lista las tareas que esperan revisión', () => {
  const pending = buildPendingSummary({ agent_tasks: { items: [makeTask({ status: 'done' }), makeTask({ id: 'TASK-2' })] } });
  assert.deepEqual(pending.agent_tasks_to_review, [{ id: 'TASK-1', title: 'Mostrar el vuelto' }]);
});
