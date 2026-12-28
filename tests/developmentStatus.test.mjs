import { test } from 'node:test';
import assert from 'node:assert/strict';
import { register } from 'node:module';
import { findDifferences } from '../src/lib/verification/differences.js';
import { loadStatusInputs } from '../src/lib/verification/loadStatus.js';
import { STATUS_BUCKETS, decisionsNeeded, developmentStatus, statusReport } from '../src/lib/verification/status.js';
import { statusNarration } from '../src/lib/verification/statusNarration.js';
import { NOW, fakeClient, statusTables } from './helpers/statusFixtures.mjs';

register('./helpers/missingDepsLoader.mjs', import.meta.url);

const load = async (projectId = 'all', options) => {
  const client = fakeClient(statusTables(), options);
  return { client, inputs: { ...(await loadStatusInputs(client, projectId)), now: NOW } };
};
const projectOf = (status, id = 'demo') => status.projects.find((project) => project.projectId === id);
const sum = (counts) => Object.values(counts).reduce((a, b) => a + b, 0);

test('cada elemento cae en un solo grupo y las cifras cuadran con la lista', async () => {
  const { inputs } = await load();
  const status = developmentStatus(inputs);
  for (const project of status.projects) {
    assert.equal(sum(project.counts), project.items.length);
    for (const bucket of Object.keys(STATUS_BUCKETS)) {
      assert.equal(project.counts[bucket], project.items.filter((item) => item.bucket === bucket).length);
    }
  }
  const demo = projectOf(status);
  assert.deepEqual(demo.counts, { published: 1, code: 0, declared: 2, blind: 0, pending: 2 });
  assert.ok(!demo.items.some((item) => item.id === 'TASK-D'), 'lo descartado no se cuenta');
});

test('las diferencias son las del portal, no otro cálculo', async () => {
  const { inputs } = await load();
  const status = developmentStatus(inputs);
  const portal = findDifferences(inputs);
  assert.deepEqual(
    status.projects.flatMap((project) => [...project.differences, ...project.reviews]).map((d) => d.key).sort(),
    portal.items.map((d) => d.key).sort()
  );
  const demo = projectOf(status);
  assert.deepEqual(demo.differences.map((d) => d.kind).sort(), ['done_not_submitted', 'merged_open']);
  assert.equal(demo.unplannedCount, 1);
  assert.equal(decisionsNeeded(demo), 3);
});

test('el informe, el resumen y la narración dan las mismas cifras', async () => {
  const { inputs } = await load();
  const status = developmentStatus(inputs);
  const demo = projectOf(status);
  const report = statusReport(status, 'demo');
  assert.equal(report.resumen.Publicado, demo.counts.published);
  assert.equal(report.resumen['Solo declarado hecho'], demo.counts.declared);
  assert.equal(report.resumen['Necesitan una decisión'], decisionsNeeded(demo));
  assert.equal(report.diferencias.abiertas, demo.differences.length);
  assert.equal(report.cambiosSinPlan.total, demo.unplannedCount);
  const narration = statusNarration([demo], (id) => id);
  assert.match(narration.fullText, /1 publicados/);
  assert.match(narration.fullText, /2 solo declarados como hechos/);
  assert.match(narration.fullText, /3 que necesitan una decisión/);
});

test('el informe separa declarado de comprobado y no lleva nombres ni correos', async () => {
  const { inputs } = await load('demo');
  const report = statusReport(developmentStatus(inputs), 'demo');
  assert.match(report.comoLeer, /no puedes resolver/i);
  assert.equal(report.avance.Tarea.declarado.Hecho, 1);
  assert.equal(report.avance.Tarea.comprobado.Publicado, 1);
  assert.doesNotMatch(JSON.stringify(report), /@example\.test/);
  assert.equal(report.recortado, null);
});

test('las listas se recortan con aviso y los totales siguen completos', async () => {
  const { inputs } = await load('demo');
  const report = statusReport(developmentStatus(inputs), 'demo', { maxItems: 1 });
  assert.equal(report.hechoSinPrueba.total, 2);
  assert.equal(report.hechoSinPrueba.ejemplos.length, 1);
  assert.equal(report.diferencias.principales.length, 1);
  assert.match(report.recortado, /hechoSinPrueba \(1 de 2\)/);
});

test('una diferencia justificada no cuenta como abierta y se dice cuántas hay', async () => {
  const open = findDifferences((await load()).inputs).items.find((d) => d.kind === 'merged_open');
  const justification = {
    id: 1,
    project_id: 'demo',
    item_type: 'task',
    item_id: open.itemId,
    kind: open.kind,
    action: 'justified',
    old_status: open.declaredStatus,
    verified_level: open.level,
    event_ids: open.eventIds,
    decided_at: '2026-07-01T07:00:00Z'
  };
  const { inputs, client } = await load('demo', { justifications: [justification] });
  const report = statusReport(developmentStatus(inputs), 'demo');
  assert.equal(report.diferencias.abiertas, 1);
  assert.equal(report.diferencias.justificadasNoIncluidas, 1);
  assert.ok(client.calls.some((call) => call.rpc === 'status_justifications' && call.params.p_project_id === 'demo'));
  assert.ok(!client.calls.some((call) => call.table === 'status_decisions'));
});

test('sin la migración de lectura avisa de que no miró las justificaciones', async () => {
  const { inputs } = await load('demo', { justifications: null });
  const report = statusReport(developmentStatus(inputs), 'demo');
  assert.match(report.noSePuedeComprobar.join(' '), /No se tuvieron en cuenta las justificaciones/);
});

test('sin conexión, sin repositorio o sin señal no se afirma que falte la prueba', () => {
  const tables = statusTables();
  const base = { tasks: tables.agent_tasks, now: NOW };
  const offline = developmentStatus({ ...base, data: { status: 'network', message: 'Fallo de red.' } });
  assert.equal(projectOf(offline).counts.blind, 1);
  assert.equal(projectOf(offline).counts.declared, 0);
  assert.equal(projectOf(offline).differences.length, 0);

  const ready = { status: 'ready', events: [], links: [], decisions: [], decisionsAvailable: true, anchorsAvailable: true, anchors: [], anchorChecks: [] };
  const none = developmentStatus({ ...base, data: { ...ready, repositories: [] } });
  assert.equal(projectOf(none).counts.blind, 1);
  assert.match(projectOf(none).unverifiable[0], /repositorio/);

  const silent = tables.project_repositories.map((repo) => ({ ...repo, last_signal_at: '2026-06-01T00:00:00Z' }));
  const stale = developmentStatus({ ...base, data: { ...ready, repositories: silent } });
  assert.equal(projectOf(stale).counts.blind, 1);
  assert.match(projectOf(stale).unverifiable[0], /Sin señales recientes/);
  assert.equal(statusReport(stale, 'demo').repositorios[0].sinSenalReciente, true);
});

test('get_development_status solo lee, y en el remoto es del equipo', async () => {
  const { toolRegistry } = await import('../mcp/pathrimonio-mcp-server.mjs');
  const { runWithRequestContext } = await import('../mcp/requestContext.mjs');
  const { authorizeToolCall } = await import('../mcp/remote/toolPolicy.mjs');
  const tool = toolRegistry.tools.find((item) => item.name === 'get_development_status');
  const client = fakeClient();

  const result = await runWithRequestContext({ supabase: client, authMode: 'service_role' }, () => tool.handler({ project_id: 'demo' }, {}));
  assert.equal(JSON.parse(result.content[0].text).projectId, 'demo');
  const methods = new Set(client.calls.filter((call) => call.table).map((call) => call.method));
  assert.deepEqual([...methods].filter((method) => !['select', 'eq', 'is', 'in', 'order', 'range', 'limit'].includes(method)), []);
  assert.deepEqual([...new Set(client.calls.filter((call) => call.rpc).map((call) => call.rpc))], ['status_justifications']);

  const actor = (isStaff) => ({ isStaff, memberships: new Map([['demo', 'developer']]), ownedProjectIds: new Set(['demo']) });
  assert.equal(authorizeToolCall(actor(true), tool.name, { project_id: 'demo' }).ok, true);
  assert.equal(authorizeToolCall(actor(false), tool.name, { project_id: 'demo' }).ok, false);
});
