import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { handleGithubRequest, validSignature, MAX_BODY_BYTES } from '../api/_lib/github/handler.js';
import { extractCodes } from '../src/lib/repository/codes.js';
import { toFact } from '../src/lib/repository/facts.js';
import { verifiedLevel } from '../src/lib/verification/verifiedLevel.js';
import {
  SECRET, ciRun, commit, demoRepo, deployStatus, fakeGitHub, memoryStore, mergedPr, push, sha, webhook
} from './helpers/githubFixtures.mjs';

const env = { GITHUB_WEBHOOK_SECRET: SECRET };
const NOW = Date.parse('2026-12-21T00:00:00Z');

async function send(store, request, github = null) {
  const response = await handleGithubRequest(request, { env, store, github, now: NOW });
  return { status: response.status, body: await response.json() };
}

const prClosed = (pr) => webhook('pull_request', { action: 'closed', pull_request: pr });
const levelOf = (store, task, options = {}) =>
  verifiedLevel(
    store.rows().filter((row) => row.task_ids.includes(task) || row.type === 'ci' || row.type === 'deployment')
      .map((row) => toFact(row, 'demo-org/demo_app')),
    { now: NOW, ...options }
  ).level;

test('la firma coincide con el ejemplo publicado por GitHub', () => {
  assert.ok(validSignature("It's a Secret to Everybody", 'Hello, World!',
    'sha256=757107ea0eb2509fc211221cce984b8a37570b6d7586c22c46f4379c8b043e17'));
});

test('firma válida, inválida y ausente', async () => {
  const store = memoryStore();
  const payload = { action: 'closed', pull_request: mergedPr() };
  for (const signature of [null, '', 'sha256=00', `sha256=${createHmac('sha256', 'otro').update('x').digest('hex')}`]) {
    assert.equal((await send(store, webhook('pull_request', payload, { signature }))).status, 401);
  }
  assert.equal(store.events.size, 0);
  assert.equal(store.repositories[0].last_signal_at, null);
  assert.equal((await send(store, webhook('pull_request', payload))).status, 200);
});

test('la firma se comprueba sobre los bytes recibidos, no sobre el JSON vuelto a escribir', async () => {
  const raw = '{ "repository" : {"full_name":"demo-org/demo_app"},  "zen": "ñ" }';
  assert.equal((await send(memoryStore(), webhook('estrella', {}, { raw }))).status, 200);
});

test('sin configuración 503, aviso enorme 413, ping 200 y repositorio desconocido o inactivo 202', async () => {
  const unconfigured = await handleGithubRequest(webhook('ping', {}), { env: {}, store: memoryStore() });
  assert.equal(unconfigured.status, 503);
  const huge = webhook('push', {}, { raw: 'x'.repeat(MAX_BODY_BYTES + 1) });
  assert.equal((await send(memoryStore(), huge)).status, 413);
  assert.equal((await send(memoryStore(), webhook('ping', {}))).status, 200);
  const unknown = webhook('push', { repository: { full_name: 'demo-org/otro' } });
  assert.equal((await send(memoryStore(), unknown)).status, 202);
  const inactive = memoryStore([demoRepo({ active: false })]);
  assert.equal((await send(inactive, prClosed(mergedPr()))).status, 202);
  assert.equal(inactive.events.size, 0);
});

test('un error interno no sale al cliente', async () => {
  const store = memoryStore();
  store.record = async () => {
    throw new Error('detalle de la base');
  };
  const original = console.error;
  console.error = () => {};
  const response = await send(store, prClosed(mergedPr()));
  console.error = original;
  assert.equal(response.status, 500);
  assert.doesNotMatch(JSON.stringify(response.body), /detalle/);
});

test('un PR fusionado sube el nivel y el aviso repetido no duplica nada', async () => {
  const store = memoryStore();
  assert.deepEqual((await send(store, prClosed(mergedPr()))).body, { ok: true, inserted: 1, updated: 0, unchanged: 0 });
  const before = structuredClone(store.rows());
  const again = await send(store, prClosed(mergedPr()));
  assert.equal(again.status, 200);
  assert.equal(again.body.unchanged, 1);
  assert.deepEqual(store.rows(), before);
  assert.equal(levelOf(store, 'TASK-DEMO00001'), 'code');
});

test('no se guardan títulos, descripciones, autores ni mensajes', async () => {
  const store = memoryStore();
  await send(store, prClosed(mergedPr({ title: 'Secreto TASK-DEMO00001', body: 'texto privado', user: { login: 'alguien' } })));
  await send(store, webhook('push', push([commit('c', 'mensaje privado TASK-DEMO00002')])));
  assert.doesNotMatch(JSON.stringify(store.rows()), /Secreto|texto privado|alguien|mensaje privado/);
});

test('el PR y su push dan un solo merge con todos los códigos, en cualquier orden', async () => {
  const pr = () => prClosed(mergedPr());
  // Fusión por squash: el push trae el mismo commit con otro código en el mensaje.
  const itsPush = () => webhook('push', push([commit('a', 'Lista (#7)\n\nTASK-DEMO00009')]));
  for (const order of [[pr, itsPush], [itsPush, pr]]) {
    const store = memoryStore();
    for (const make of order) await send(store, make());
    const [merge, ...rest] = store.rows('merge');
    assert.equal(rest.length, 0);
    assert.deepEqual(merge.task_ids.sort(), ['TASK-DEMO00001', 'TASK-DEMO00009']);
    assert.deepEqual(merge.plan_ids, ['PLAN-DEMO00001']);
    assert.equal(merge.pr_number, 7);
  }
});

test('un commit de fusión reúne los códigos de su rama sin crear un merge por cada commit', async () => {
  const store = memoryStore();
  const commits = [
    commit('c', 'paso 1 TASK-DEMO00002'),
    commit('d', 'paso 2 TASK-DEMO00003'),
    commit('a', 'Merge pull request #7 from demo-org/feat/lista\n\nLista')
  ];
  await send(store, webhook('push', push(commits)));
  assert.equal(store.rows('merge').length, 1);
  assert.deepEqual(store.rows('merge')[0].commits, [sha('a')]);
  assert.deepEqual(store.rows('merge')[0].task_ids, ['TASK-DEMO00002', 'TASK-DEMO00003']);
});

test('commits directos a la rama principal: un merge por cada uno que cite un código', async () => {
  const store = memoryStore();
  await send(store, webhook('push', push([commit('c', 'TASK-DEMO00002 uno'), commit('d', 'sin código'), commit('e', 'TASK-DEMO00003')])));
  assert.deepEqual(store.rows('merge').map((row) => row.commits[0]), [sha('c'), sha('e')]);
  await send(store, webhook('push', { ...push([commit('f', 'TASK-DEMO00004')]), ref: 'refs/heads/otra' }));
  assert.equal(store.rows('merge').length, 2);
});

test('varios códigos en rama, título, descripción y commits, sin repetir y en mayúsculas', async () => {
  const github = fakeGitHub({ '/pulls/7/commits': [{ commit: { message: 'task-demo00004 y TASK-DEMO00001' } }] });
  const store = memoryStore();
  await send(store, prClosed(mergedPr({ head: { ref: 'feat/x-task-demo00002', sha: sha('b') }, body: 'TASK-DEMO00003, PLAN-DEMO00001' })), github);
  assert.deepEqual(store.rows('merge')[0].task_ids.sort(), [1, 2, 3, 4].map((n) => `TASK-DEMO0000${n}`));
  assert.deepEqual(extractCodes('task-scheduler', 'subtask-DEMO00001', 'TASK-1'), { plan_ids: [], task_ids: [] });
});

test('CI fallida y reintento: son hechos distintos y manda el último', async () => {
  const store = memoryStore();
  await send(store, prClosed(mergedPr()));
  await send(store, webhook('workflow_run', ciRun('a', 'failure')));
  assert.equal(levelOf(store, 'TASK-DEMO00001'), 'code');
  await send(store, webhook('workflow_run', ciRun('a', 'success', { run_attempt: 2, updated_at: '2026-12-20T11:30:00Z' })));
  assert.equal(store.rows('ci').length, 2);
  assert.equal(levelOf(store, 'TASK-DEMO00001'), 'tested');
});

test('no cuentan flujos sin registrar, ejecuciones canceladas ni PR desde un fork', async () => {
  const store = memoryStore();
  for (const run of [
    ciRun('a', 'success', { name: 'Etiquetas' }),
    ciRun('a', 'cancelled'),
    ciRun('a', 'success', { event: 'pull_request' }),
    ciRun('a', 'success', { head_repository: { full_name: 'ajeno/demo_app' } })
  ]) await send(store, webhook('workflow_run', run));
  assert.equal(store.rows('ci').length, 0);
});

test('la publicación cubre los merges contenidos; la vista previa no publica', async () => {
  const store = memoryStore();
  await send(store, prClosed(mergedPr()));
  // El commit desplegado («c») es posterior al merge («a»).
  const github = fakeGitHub({}, ['c', 'a', 'z']);
  await send(store, webhook('deployment_status', deployStatus('c', 'Preview')), github);
  assert.equal(store.rows('deployment')[0].environment, 'preview');
  assert.equal(levelOf(store, 'TASK-DEMO00001'), 'code');
  const production = deployStatus('c');
  production.deployment.id = 56;
  await send(store, webhook('deployment_status', production), github);
  assert.deepEqual(store.rows('deployment')[1].commits, [sha('c'), sha('a')]);
  assert.equal(levelOf(store, 'TASK-DEMO00001'), 'published');
});

test('sin credenciales, o si el merge no es antecesor, la señal solo abarca su commit', async () => {
  for (const github of [null, fakeGitHub({}, ['c', 'd', 'z'])]) {
    const store = memoryStore();
    await send(store, prClosed(mergedPr()));
    await send(store, webhook('deployment_status', deployStatus('c')), github);
    assert.deepEqual(store.rows('deployment')[0].commits, [sha('c')]);
  }
});

test('publicación por flujo de Actions', async () => {
  const store = memoryStore([demoRepo({ deploy_signal: 'workflow_run', deploy_workflows: ['Publicar'], ci_workflows: [] })]);
  await send(store, webhook('workflow_run', ciRun('a', 'success', { name: 'publicar' })));
  await send(store, webhook('deployment_status', deployStatus('a')));
  assert.deepEqual(store.rows().map((row) => [row.type, row.environment]), [['deployment', 'production']]);
});

test('reversión de un commit directo, aunque llegue antes que el merge', async () => {
  const change = () => webhook('push', push([commit('c', 'Lista TASK-DEMO00001', '2026-12-20T09:00:00Z')]));
  const revert = () =>
    webhook('push', push([commit('d', `Revert "Lista TASK-DEMO00001"\n\nThis reverts commit ${sha('c')}.`)]));
  for (const order of [[change, revert], [revert, change]]) {
    const store = memoryStore();
    for (const make of order) await send(store, make());
    assert.equal(store.rows('merge').length, 1, 'la reversión no cuenta como trabajo nuevo');
    assert.equal(levelOf(store, 'TASK-DEMO00001'), 'none');
  }
});

test('el PR «Reverts #N» baja el nivel y no da el trabajo por hecho otra vez', async () => {
  const revertPr = mergedPr({
    number: 8,
    title: 'Revert "Lista de cosas TASK-DEMO00001"',
    body: 'Reverts demo-org/demo_app#7',
    merge_commit_sha: sha('e'),
    merged_at: '2026-12-20T12:00:00Z',
    head: { ref: 'revert-7-feat/lista-TASK-DEMO00001', sha: sha('f') }
  });
  for (const github of [null, fakeGitHub({ '/pulls/7$': { merge_commit_sha: sha('a') }, '/commits$': [] })]) {
    const store = memoryStore();
    await send(store, prClosed(mergedPr()), github);
    await send(store, prClosed(revertPr), github);
    assert.equal(store.rows('merge').length, 1);
    assert.deepEqual(store.rows('revert')[0].commits, [sha('a')]);
    assert.equal(levelOf(store, 'TASK-DEMO00001'), 'none');
  }
});

test('revertir la reversión vuelve a contar el trabajo', async () => {
  const store = memoryStore();
  await send(store, webhook('push', push([commit('c', `Reapply "Lista TASK-DEMO00001"\n\nThis reverts commit ${sha('d')}.`)])));
  assert.equal(store.rows('merge').length, 1);
  assert.equal(store.rows('revert').length, 0);
});

test('un PR abierto se registra y no cuenta como fusionado; uno fusionado a otra rama tampoco', async () => {
  const store = memoryStore();
  const open = mergedPr({ state: 'open', merged: false, merged_at: null, merge_commit_sha: null });
  await send(store, webhook('pull_request', { action: 'opened', pull_request: open }));
  assert.equal(store.rows('pull_request_opened').length, 1);
  assert.equal(levelOf(store, 'TASK-DEMO00001'), 'none');
  await send(store, prClosed(mergedPr({ base: { ref: 'otra' } })));
  await send(store, webhook('pull_request', { action: 'closed', pull_request: { ...open, state: 'closed' } }));
  assert.equal(store.rows('merge').length, 0);
});
