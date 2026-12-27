import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { handleGithubRequest } from '../api/_lib/github/handler.js';
import { appJwt, createGitHubClient } from '../api/_lib/github/client.js';
import { createCoverage } from '../api/_lib/github/coverage.js';
import { demoRepo, fakeGitHub, memoryStore, mergedPr, sha } from './helpers/githubFixtures.mjs';

const env = { CRON_SECRET: 'cron-de-prueba' };
const NOW = Date.parse('2026-12-21T08:00:00Z');
const request = (query = '', authorization = 'Bearer cron-de-prueba') =>
  new Request(`https://example.test/api/v1/github${query}`, { headers: authorization ? { authorization } : {} });

async function run(store, github, query, authorization) {
  const response = await handleGithubRequest(request(query, authorization), { env, store, github, now: NOW });
  return { status: response.status, body: await response.json() };
}

const listedCommit = (letter, message, parents = []) => ({
  sha: sha(letter),
  parents: parents.map((parent) => ({ sha: sha(parent) })),
  commit: { message, committer: { date: '2026-12-20T09:00:00Z' } }
});

function routes() {
  return {
    '/pulls\\?state=closed': [mergedPr()],
    '/pulls\\?state=open': [],
    '/pulls/7/commits': [],
    '/commits\\?sha=main': [
      listedCommit('d', 'directo TASK-DEMO00005', ['a']),
      listedCommit('a', 'Merge pull request #7 from demo-org/feat/lista', ['z', 'y']),
      listedCommit('y', 'en la rama TASK-DEMO00006', ['z']),
      listedCommit('z', 'base')
    ],
    '/commits\\?sha=[0-9a-f]{40}': [listedCommit('d', '', ['a']), listedCommit('a', '', ['z']), listedCommit('z', '')],
    '/actions/runs': {
      workflow_runs: [
        { id: 1, name: 'CI', event: 'push', head_branch: 'main', head_sha: sha('d'), conclusion: 'success', updated_at: '2026-12-20T11:00:00Z' }
      ]
    },
    '/deployments\\?': [],
    '/deployments/9/statuses': [
      { state: 'inactive', environment: 'Production', created_at: '2026-12-20T13:00:00Z' },
      { state: 'success', environment: 'Production', created_at: '2026-12-20T12:00:00Z' }
    ],
    '^/deployments$': [{ id: 9, sha: sha('d'), environment: 'Production', created_at: '2026-12-10T12:00:00Z' }]
  };
}

test('el repaso solo responde con CRON_SECRET', async () => {
  const store = memoryStore();
  for (const authorization of ['', 'Bearer otro', 'cron-de-prueba']) {
    assert.equal((await run(store, fakeGitHub(), '', authorization)).status, 401);
  }
  assert.equal((await handleGithubRequest(request(), { env: {}, store })).status, 503);
  assert.equal((await run(store, null)).status, 503);
  assert.equal((await run(store, fakeGitHub(), '?desde=2026-11-01')).status, 400);
  assert.equal((await run(store, fakeGitHub(), '?desde=ayer')).status, 400);
});

test('el repaso recupera PR, commits, CI y el despliegue vigente sin duplicar', async () => {
  const store = memoryStore();
  const github = fakeGitHub(routes());
  const first = await run(store, github);
  assert.equal(first.status, 200);
  assert.equal(first.body.repositories[0].complete, true);
  assert.deepEqual(store.rows('merge').map((row) => [row.commits[0], row.task_ids]), [
    [sha('a'), ['TASK-DEMO00001', 'TASK-DEMO00006']],
    [sha('d'), ['TASK-DEMO00005']]
  ]);
  assert.deepEqual(store.rows('ci')[0].commits, [sha('d'), sha('a')]);
  // El despliegue es anterior a la ventana y ya figura «inactive», pero es el vigente.
  assert.deepEqual(store.rows('deployment')[0].commits, [sha('d'), sha('a')]);
  assert.equal(store.rows('deployment')[0].result, 'success');
  assert.equal(store.rows().some((row) => row.historical), false);
  assert.equal(store.repositories[0].last_signal_at, new Date(NOW).toISOString());

  const size = store.events.size;
  const second = await run(store, github);
  assert.equal(second.body.repositories[0].inserted, 0);
  assert.equal(store.events.size, size);
});

test('la carga histórica marca lo nuevo como histórico y respeta lo ya visto en vivo', async () => {
  const store = memoryStore();
  await store.record({ dedupe_key: `R1:merge:${sha('d')}`, repository_id: 'R1', type: 'merge', commits: [sha('d')], plan_ids: [], task_ids: [], historical: false });
  const result = await run(store, fakeGitHub(routes()), '?desde=2026-12-01');
  assert.equal(result.body.historical, true);
  assert.equal(store.events.get(`R1:merge:${sha('a')}`).historical, true);
  assert.equal(store.events.get(`R1:merge:${sha('d')}`).historical, false);
});

test('un repositorio que falla no detiene a los demás ni actualiza su última señal', async () => {
  const store = memoryStore([demoRepo({ id: 'R0', github_full_name: 'demo-org/roto' }), demoRepo()]);
  const table = routes();
  const closed = table['/pulls\\?state=closed'];
  table['/pulls\\?state=closed'] = (repo) => {
    if (repo === 'demo-org/roto') throw Object.assign(new Error('GitHub respondió 500'), { status: 500 });
    return closed;
  };
  const original = console.error;
  console.error = () => {};
  const result = await run(store, fakeGitHub(table));
  console.error = original;
  assert.equal(result.status, 502);
  assert.deepEqual(result.body.repositories.map((r) => [r.repository, r.ok, r.status ?? null]), [
    ['demo-org/roto', false, 500],
    ['demo-org/demo_app', true, null]
  ]);
  assert.equal(store.repositories[0].last_signal_at, null);
  assert.notEqual(store.repositories[1].last_signal_at, null);
});

test('?repositorio limita el repaso a uno', async () => {
  const store = memoryStore([demoRepo({ id: 'R0', github_full_name: 'demo-org/otro' }), demoRepo()]);
  const result = await run(store, fakeGitHub(routes()), '?repositorio=Demo-Org/demo_app');
  assert.deepEqual(result.body.repositories.map((r) => r.repository), ['demo-org/demo_app']);
});

test('el cliente pide token de instalación y pagina hasta la última página', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization, body: init.body });
    const { pathname, searchParams } = new URL(url);
    let data;
    if (pathname.endsWith('/installation')) data = { id: 3 };
    else if (pathname.endsWith('/access_tokens')) data = { token: 'token-de-prueba' };
    else data = Array.from({ length: searchParams.get('page') === '3' ? 5 : 100 }, (_, index) => index);
    return { ok: true, status: 200, json: async () => data };
  };
  const client = createGitHubClient({ appId: '42', privateKey: pem.replace(/\n/g, '\\n'), fetchImpl });
  const all = await client.list('demo-org/demo_app', '/pulls?state=closed');
  assert.equal(all.items.length, 205);
  assert.equal(all.truncated, false);
  assert.equal((await client.list('demo-org/demo_app', '/pulls', { maxPages: 2 })).truncated, true);
  assert.equal(calls.filter((call) => call.url.endsWith('/access_tokens')).length, 1);
  assert.equal(calls.at(-1).auth, 'Bearer token-de-prueba');

  const [header, payload, signature] = appJwt('42', pem, NOW).split('.');
  assert.ok(createVerify('RSA-SHA256').update(`${header}.${payload}`).verify(publicKey, signature, 'base64url'));
  const claims = JSON.parse(Buffer.from(payload, 'base64url'));
  assert.equal(claims.iss, '42');
  assert.ok(claims.exp - claims.iat <= 600);
  assert.equal(createGitHubClient({ appId: '42' }), null);
});

test('lo que queda fuera del historial leído se comprueba con compare', async () => {
  const github = {
    async list(_repo, _path, { done }) {
      const items = [{ sha: sha('c'), parents: [{ sha: sha('b') }] }];
      done(items, items);
      return { items, truncated: true };
    },
    async get(_repo, path) {
      return { status: path.includes(`${sha('a')}...`) ? 'ahead' : 'diverged' };
    }
  };
  const covered = createCoverage(github, 'demo-org/demo_app');
  assert.deepEqual(await covered(sha('c'), [sha('a'), sha('e')]), [sha('a')]);
});

test('vercel.json programa el repaso una vez al día', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  assert.deepEqual(config.crons, [{ path: '/api/v1/github', schedule: '0 8 * * *' }]);
});
