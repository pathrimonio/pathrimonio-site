import assert from 'node:assert/strict';
import test from 'node:test';
import { findMerge, NOT_SUBMITTED_LABEL, planVerification, safeUrl, taskVerification } from '../src/lib/verification/workStatus.js';
import { loadRepositoryData, UNAVAILABLE_MESSAGES } from '../src/lib/verification/loadFacts.js';
import { taskNarration } from '../src/lib/agentTasks/taskNarration.js';
import { planNarration } from '../src/lib/plans/planNarration.js';
import { buildResultDetails } from '../src/lib/agentTasks/qualityGates.js';
import { completeAgentTask } from '../mcp/workQueues.mjs';

const NOW = Date.parse('2026-03-10T12:00:00Z');
const at = (day, hour = 0) => new Date(Date.UTC(2026, 2, day, hour)).toISOString();

const repository = { id: 'r1', project_id: 'P1', github_full_name: 'demo-org/app', deploys: true, active: true, last_signal_at: at(10) };
let nextId = 1;
const event = (type, extra = {}) => ({
  id: nextId++,
  repository_id: 'r1',
  type,
  source: 'github',
  commits: ['aaaaaaa1'],
  pr_number: null,
  result: null,
  environment: null,
  url: 'https://github.example/x',
  plan_ids: [],
  task_ids: [],
  occurred_at: at(5),
  ...extra
});
const merge = (extra) => event('merge', { task_ids: ['TASK-A'], pr_number: 12, ...extra });
const ci = (result = 'success', extra) => event('ci', { result, occurred_at: at(5, 1), ...extra });
const live = (extra) => event('deployment', { result: 'success', environment: 'production', occurred_at: at(6), ...extra });
const task = (extra) => ({ id: 'TASK-A', project_id: 'P1', title: 'Tarea A', status: 'done', result_files: ['a.js'], ...extra });
const ready = (events, extra = {}) => ({ status: 'ready', repositories: [repository], events, links: [], linksAvailable: true, ...extra });
const verify = (item, data) => taskVerification(item, data, { now: NOW });
const approved = { result_details: { review: { verdict: 'approved', by: 'Persona Demo', at: at(7) } } };

test('el nivel sube con merge, CI, publicación y la revisión aprobada de una persona', () => {
  assert.equal(verify(task(), ready([merge()])).level, 'code');
  assert.equal(verify(task(), ready([merge(), ci()])).level, 'tested');
  assert.equal(verify(task(), ready([merge(), ci(), live()])).level, 'published');
  const confirmed = verify(task(approved), ready([merge(), ci(), live()]));
  assert.equal(confirmed.level, 'confirmed');
  assert.equal(confirmed.confirmedBy, 'Persona Demo');
});

test('lo que informa el agente no confirma ni prueba nada', () => {
  const details = buildResultDetails(task(), {
    details: { review: { verdict: 'approved', by: 'agente', at: at(7) }, delivery: { commit: 'aaaaaaa1' } },
    rows: [],
    reportedBy: 'agente',
    now: new Date(NOW)
  });
  assert.equal(details.review, undefined);
  assert.equal(verify(task({ result_details: details }), ready([])).level, 'none');
});

test('la aprobación sin prueba en el repositorio no confirma y se explica', () => {
  const result = verify(task(approved), ready([]));
  assert.equal(result.level, 'none');
  assert.match(result.reason, /La aprobó Persona Demo/);
});

test('un PR con varias tareas prueba cada una de las que cita', () => {
  const data = ready([merge({ task_ids: ['TASK-A', 'TASK-B'] })]);
  assert.equal(verify(task(), data).level, 'code');
  assert.equal(verify(task({ id: 'TASK-B' }), data).level, 'code');
});

test('un PR que cita solo el plan se avisa en la tarea sin subir su nivel', () => {
  const result = verify(task({ plan_id: 'PLAN-X' }), ready([merge({ task_ids: [], plan_ids: ['PLAN-X'] })]));
  assert.equal(result.level, 'none');
  assert.match(result.planNote, /sin tarea concreta/);
});

test('CI fallida y reversión', () => {
  const failed = verify(task(), ready([merge(), ci('failure')]));
  assert.equal(failed.level, 'code');
  assert.match(failed.reason, /fallan/);
  const reverted = verify(task(), ready([merge(), event('revert', { occurred_at: at(8) })]));
  assert.equal(reverted.level, 'none');
  assert.match(reverted.reason, /revirtió/);
  assert.equal(reverted.notSubmitted, false);
});

test('entregada sin subir solo con archivos, repositorio registrado, señal reciente y ningún hecho', () => {
  const unpublished = verify(task(), ready([]));
  assert.equal(unpublished.label, NOT_SUBMITTED_LABEL);
  assert.equal(unpublished.level, 'none');

  const cases = [
    [task({ result_files: [] }), ready([]), /No declara archivos/],
    [task(), ready([], { repositories: [] }), /no tiene un repositorio registrado/],
    [task(), ready([], { repositories: [{ ...repository, last_signal_at: at(1) }] }), /Sin señales recientes de demo-org\/app/],
    [task(), ready([], { repositories: [{ ...repository, last_signal_at: null }] }), /Sin señales recientes/],
    [task({ status: 'queued' }), ready([]), /ningún cambio/]
  ];
  for (const [item, data, reason] of cases) {
    const result = verify(item, data);
    assert.equal(result.label, 'Sin prueba');
    assert.match(result.reason, reason);
  }
});

test('con señal vieja un merge deja de contar como comprobado', () => {
  const result = verify(task(), ready([merge()], { repositories: [{ ...repository, last_signal_at: at(1) }] }));
  assert.equal(result.level, 'none');
  assert.equal(result.stale, true);
});

test('el enlace a mano cuenta, se atribuye y deja de contar al quitarlo', () => {
  const change = merge({ task_ids: [] });
  const link = { id: 7, task_id: 'TASK-A', event_id: change.id, linked_by_name: 'Persona Demo', linked_at: at(9) };
  const linked = verify(task(), ready([change, ci()], { links: [link] }));
  assert.equal(linked.level, 'tested');
  assert.equal(linked.evidence.find((item) => item.link).link.by, 'Persona Demo');
  assert.equal(verify(task(), ready([change], { links: [{ ...link, removed_at: at(9) }] })).level, 'none');
});

test('un proyecto no toma hechos del repositorio de otro', () => {
  const data = ready([merge()], { repositories: [{ ...repository, project_id: 'P2' }] });
  assert.equal(verify(task(), data).level, 'none');
});

test('sin datos de GitHub no hay nivel: no es lo mismo que sin prueba', () => {
  assert.equal(verify(task(), null), null);
  assert.equal(verify(task(), { status: 'inactive' }), null);
  assert.equal(planVerification({ id: 'PLAN-X' }, [], { status: 'network' }), null);
});

test('el plan vale lo que su tarea menos comprobada, sin contar las canceladas', () => {
  const plan = { id: 'PLAN-X', project_id: 'P1' };
  const tasks = [
    task({ plan_id: 'PLAN-X' }),
    task({ id: 'TASK-B', title: 'Tarea B', plan_id: 'PLAN-X' }),
    task({ id: 'TASK-C', plan_id: 'PLAN-X', status: 'cancelled' })
  ];
  const result = planVerification(plan, tasks, ready([merge(), ci(), live()]), { now: NOW });
  assert.equal(result.level, 'none');
  assert.match(result.reason, /Tarea B/);
  assert.equal(result.summary, '1 de 2 tareas con prueba en el repositorio');
});

test('un plan sin tareas usa los hechos que citan su código', () => {
  const plan = { id: 'PLAN-X', project_id: 'P1' };
  const data = ready([merge({ task_ids: [], plan_ids: ['PLAN-X'] }), ci()]);
  assert.equal(planVerification(plan, [], data, { now: NOW }).level, 'tested');
  assert.equal(planVerification({ ...plan, id: 'PLAN-Y' }, [], data, { now: NOW }).level, 'none');
});

test('solo se enlazan direcciones https', () => {
  assert.equal(safeUrl('https://github.example/a'), 'https://github.example/a');
  for (const url of ['http://github.example', 'javascript:alert(1)', 'data:text/html,x', '', null]) assert.equal(safeUrl(url), null);
});

test('buscar el cambio para enlazar por PR o por commit', () => {
  const change = merge({ commits: ['abc1234def'] });
  const data = ready([change, ci()]);
  assert.equal(findMerge('#12', data, 'P1').event.id, change.id);
  assert.equal(findMerge('ABC1234', data, 'P1').event.id, change.id);
  assert.match(findMerge('abc', data, 'P1').error, /Escribe/);
  assert.match(findMerge('99', data, 'P1').error, /No hay/);
  assert.match(findMerge('12', data, 'P2').error, /no tiene un repositorio/);
  const two = ready([change, merge({ repository_id: 'r2' })], { repositories: [repository, { ...repository, id: 'r2' }] });
  assert.match(findMerge('12', two, 'P1').error, /Coinciden varios/);
  assert.equal(findMerge('12', two, 'P1', 'r1').event.id, change.id);
});

test('la narración de tarea y de plan dicen el nivel comprobado', () => {
  const verification = verify(task(), ready([merge()]));
  const narration = taskNarration(task(), verification);
  assert.equal(narration.lines.find((line) => line.id === 'github').text, 'En el código');
  assert.equal(taskNarration(task()).lines.some((line) => line.id === 'github'), false);
  const plan = { id: 'PLAN-X', title: 'Plan', status: 'approved', version: 1, content: {} };
  const summary = { label: 'Probado', reason: 'Motivo.', summary: '1 de 1 tarea con prueba en el repositorio' };
  assert.match(planNarration(plan, { verification: summary }).lines.find((line) => line.id === 'verified').text, /^Probado/);
});

// Cliente mínimo: aplica filtros, orden y rango, y corta en 1000 filas como Supabase.
function fakeClient(tables, errors = {}) {
  const calls = [];
  return {
    calls,
    from(table) {
      const query = { filters: [], orders: [], from: 0, to: 999 };
      calls.push(table);
      const builder = {
        select: () => builder,
        eq: (column, value) => (query.filters.push((row) => row[column] === value), builder),
        in: (column, values) => (query.filters.push((row) => values.includes(row[column])), builder),
        is: (column, value) => (query.filters.push((row) => (row[column] ?? null) === value), builder),
        order: (column, { ascending = true } = {}) => (query.orders.push([column, ascending ? 1 : -1]), builder),
        limit: (count) => ((query.to = query.from + count - 1), builder),
        range: (start, end) => (Object.assign(query, { from: start, to: end }), builder),
        then(resolve) {
          if (errors[table]) return resolve({ data: null, error: errors[table] });
          const data = (tables[table] || [])
            .filter((row) => query.filters.every((keep) => keep(row)))
            .sort((a, b) => query.orders.reduce((sum, [column, sign]) => sum || sign * (a[column] > b[column] ? 1 : a[column] < b[column] ? -1 : 0), 0))
            .slice(query.from, Math.min(query.to + 1, query.from + 1000));
          return resolve({ data, error: null });
        }
      };
      return builder;
    }
  };
}

test('la carga pasa de 1000 filas, trae CI y despliegue por repositorio y no consulta por tarea', async () => {
  const many = Array.from({ length: 1500 }, (_, i) => merge({ commits: [`m${i}`], occurred_at: at(2) }));
  const runs = many.map((change, i) => ci('success', { commits: [`m${i}`], occurred_at: at(3) }));
  const client = fakeClient({ project_repositories: [repository], repository_events: [...many, ...runs.slice(0, 250), live()], work_event_links: [] });
  const data = await loadRepositoryData(client, { projectId: 'P1' });
  assert.equal(data.status, 'ready');
  assert.equal(data.events.filter((row) => row.type === 'merge').length, 1500);
  assert.equal(data.events.filter((row) => row.type === 'ci').length, 250);
  assert.equal(data.events.filter((row) => row.type === 'deployment').length, 1);
  assert.ok(client.calls.length < 12, `${client.calls.length} consultas`);
});

test('tabla inexistente, fallo de red y falta solo la tabla de enlaces', async () => {
  const missing = { code: 'PGRST205', message: "Could not find the table 'public.project_repositories' in the schema cache" };
  const inactive = await loadRepositoryData(fakeClient({}, { project_repositories: missing }));
  assert.deepEqual(inactive, { status: 'inactive', message: UNAVAILABLE_MESSAGES.inactive });
  const network = await loadRepositoryData(fakeClient({}, { project_repositories: { message: 'TypeError: Failed to fetch' } }));
  assert.equal(network.status, 'network');
  assert.equal(verify(task(), network), null);
  const denied = await loadRepositoryData(fakeClient({}, { project_repositories: { code: '500', message: 'algo falló' } }));
  assert.equal(denied.status, 'error');
  const noLinks = await loadRepositoryData(
    fakeClient({ project_repositories: [repository], repository_events: [] }, { work_event_links: { code: '42P01' } })
  );
  assert.equal(noLinks.status, 'ready');
  assert.equal(noLinks.linksAvailable, false);
});

test('rama, commit y PR del agente se guardan como declarados', async () => {
  const updates = [];
  const row = { id: 'TASK-A', project_id: 'P1', status: 'in_progress', title: 'A', criteria: [], result_details: {} };
  const supabase = {
    from() {
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        update: (values) => (updates.push(values), builder),
        maybeSingle: async () => ({ data: updates.length ? { ...row, ...updates.at(-1) } : row, error: null }),
        single: async () => ({ data: { ...row, ...updates.at(-1) }, error: null })
      };
      return builder;
    }
  };
  await completeAgentTask(supabase, {
    taskId: 'TASK-A',
    outcome: 'failed',
    summary: 'x',
    delivery: { branch: 'feat/x', commit: undefined, pull_request: '' }
  });
  const stored = updates.find((values) => values.result_details).result_details;
  assert.deepEqual(stored.delivery, { branch: 'feat/x' });
});
