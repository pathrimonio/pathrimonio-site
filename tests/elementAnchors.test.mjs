import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAnchors, linkAnchorCommits } from '../api/_lib/github/anchors.js';
import { handleGithubRequest } from '../api/_lib/github/handler.js';
import { reconcileRepository } from '../api/_lib/github/reconcile.js';
import { migrationNames, normalizePath, parseRuleSource, touchedPaths } from '../src/lib/repository/anchors.js';
import { decisionPayload, findDifferences } from '../src/lib/verification/differences.js';
import { anchorFingerprint, anchorGaps, anchorsOf, elementVerification } from '../src/lib/verification/elements.js';
import { SECRET, demoRepo, fakeGitHub, memoryStore, push, sha, webhook } from './helpers/githubFixtures.mjs';

const NOW = Date.parse('2026-07-01T12:00:00Z');
const repo = demoRepo();

const anchor = (id, path, extra = {}) => ({
  id,
  project_id: repo.project_id,
  item_type: 'story',
  item_id: 'US-1',
  repository_id: repo.id,
  path,
  symbol: null,
  confirmed_at: '2026-06-01T00:00:00Z',
  ...extra
});
const present = (id, commit, extra = {}) => ({
  anchor_id: id,
  state: 'present',
  commit_sha: commit,
  committed_at: '2026-06-10T00:00:00Z',
  checked_at: '2026-07-01T06:00:00Z',
  ...extra
});

/** GitHub simulado: árbol de la rama principal, último commit por ruta y contenido. */
function githubWith(files, { truncated = false, failing = () => false, inTree = () => true } = {}) {
  const calls = [];
  const error = (status) => Object.assign(new Error(`GitHub ${status}`), { status });
  return {
    calls,
    async get(_, path) {
      calls.push(path);
      if (failing(path)) throw error(500);
      if (path.startsWith('/git/trees/')) {
        return { truncated, tree: Object.keys(files).filter(inTree).map((file) => ({ path: file, type: 'blob' })) };
      }
      if (path.startsWith('/contents/')) {
        const file = decodeURIComponent(path.slice('/contents/'.length).split('?')[0]);
        if (!(file in files)) throw error(404);
        return { type: 'file', encoding: 'base64', content: Buffer.from(files[file].text ?? '').toString('base64') };
      }
      const file = new URLSearchParams(path.split('?')[1]).get('path');
      return [{ sha: files[file].commit, commit: { committer: { date: '2026-06-10T00:00:00Z' } } }];
    }
  };
}

function storeWith(anchors, applied = []) {
  const saved = new Map();
  return {
    saved,
    listAnchors: async () => anchors,
    appliedMigrations: async () => applied,
    saveAnchorCheck: async (row) => saved.set(row.anchor_id, { ...saved.get(row.anchor_id), ...row })
  };
}

const check = (store, github, anchors) => checkAnchors({ store, github, repo, anchors, now: NOW });

test('la ruta se normaliza, rechaza «..» y conserva mayúsculas', () => {
  assert.equal(normalizePath('./src\\lib\\Demo.js'), 'src/lib/Demo.js');
  assert.equal(normalizePath('/src/a.js'), 'src/a.js');
  for (const bad of ['', '../a', 'src/../a', 'src//a', 'src/', 'a\nb']) assert.equal(normalizePath(bad), null, JSON.stringify(bad));
  assert.deepEqual(parseRuleSource('src/lib/a.js#hacer'), { path: 'src/lib/a.js', symbol: 'hacer' });
  assert.equal(parseRuleSource('Acuerdo con el cliente'), null);
  assert.deepEqual(migrationNames('supabase/migrations/20260101000000_demo.sql'), ['20260101000000_demo', 'demo']);
  assert.deepEqual(migrationNames('src/demo.sql'), []);
});

test('archivo presente, ausente y con otras mayúsculas (renombrado)', async () => {
  const anchors = [anchor(1, 'src/a.js'), anchor(2, 'src/viejo.js'), anchor(3, 'src/A.js')];
  const store = storeWith(anchors);
  const github = githubWith({ 'src/a.js': { commit: sha('a') } });
  await check(store, github, anchors);
  assert.equal(store.saved.get(1).state, 'present');
  assert.equal(store.saved.get(1).commit_sha, sha('a'));
  assert.equal(store.saved.get(2).state, 'absent');
  assert.equal(store.saved.get(3).state, 'absent');
  assert.equal(github.calls.filter((path) => path.startsWith('/git/trees/')).length, 1);
});

test('la función anclada tiene que seguir en el archivo y el contenido no se guarda', async () => {
  const anchors = [anchor(1, 'src/a.js', { symbol: 'hacer' }), anchor(2, 'src/a.js', { symbol: 'hace' })];
  const store = storeWith(anchors);
  await check(store, githubWith({ 'src/a.js': { commit: sha('a'), text: 'export const hacer = () => 1;' } }), anchors);
  assert.equal(store.saved.get(1).state, 'present');
  assert.equal(store.saved.get(2).state, 'absent');
  assert.equal(store.saved.get(2).missing, 'symbol');
  assert.doesNotMatch(JSON.stringify([...store.saved.values()]), /export const/);
});

test('con el árbol truncado se pregunta por la ruta antes de darla por ausente', async () => {
  const files = { 'src/a.js': { commit: sha('a') }, 'src/lejos.js': { commit: sha('b') } };
  const anchors = [anchor(1, 'src/lejos.js'), anchor(2, 'src/no.js'), anchor(3, 'src/a.js')];
  const store = storeWith(anchors);
  await check(store, githubWith(files, { truncated: true, inTree: (file) => file === 'src/a.js' }), anchors);
  assert.deepEqual([1, 2, 3].map((id) => store.saved.get(id).state), ['present', 'absent', 'present']);
});

test('un fallo de la API nunca marca ausente', async () => {
  const anchors = [anchor(1, 'src/a.js')];
  for (const failing of [() => true, (path) => path.startsWith('/commits'), (path) => path.startsWith('/contents')]) {
    const store = storeWith(anchors);
    const result = await check(store, githubWith({ 'src/a.js': { commit: sha('a') } }, { failing, truncated: true, inTree: () => false }), anchors);
    assert.equal(result.failed, 1);
    assert.equal(store.saved.get(1).state, undefined);
    assert.ok(store.saved.get(1).failed_at);
  }
});

test('la migración solo consta aplicada si su nombre está en la base', async () => {
  const path = 'supabase/migrations/20260101000000_demo.sql';
  const anchors = [anchor(1, path, { item_type: 'data_model' })];
  for (const [applied, expected] of [[['demo'], true], [['otra'], false], [null, null]]) {
    const store = storeWith(anchors, applied);
    await check(store, githubWith({ [path]: { commit: sha('a') } }), anchors);
    assert.equal(store.saved.get(1).migration_applied, expected);
  }
});

// ── Nivel ───────────────────────────────────────────────────────────────────
const event = (id, type, commits, extra = {}) => ({
  id,
  repository_id: repo.id,
  type,
  commits,
  result: type === 'merge' ? null : 'success',
  environment: type === 'deployment' ? 'production' : null,
  occurred_at: '2026-06-20T00:00:00Z',
  ...extra
});

const data = ({ anchors = [], checks = [], events = [], decisions = [], deploys = true } = {}) => ({
  status: 'ready',
  anchorsAvailable: true,
  repositories: [{ ...repo, deploys, last_signal_at: '2026-07-01T06:00:00Z' }],
  events,
  links: [],
  decisions,
  anchors,
  anchorChecks: checks
});

const story = { id: 'US-1', project_id: repo.project_id, status: 'Implementada', title: 'Historia de prueba' };
const level = (facts, item = story, type = 'story') => elementVerification(type, item, data(facts), { now: NOW });

test('sin ancla o solo propuesta: sin prueba, nunca verdadero ni falso', () => {
  assert.equal(level({}).level, 'none');
  const proposed = level({
    anchors: [anchor(1, 'src/a.js', { confirmed_at: null })],
    checks: [present(1, sha('a'))],
    events: [event(1, 'ci', [sha('a')]), event(2, 'deployment', [sha('a')])]
  });
  assert.equal(proposed.level, 'none');
  assert.match(proposed.reason, /sin confirmar/);
});

test('la CI y el despliegue que cubren el commit del archivo suben el nivel; varias anclas, la menos comprobada', () => {
  const events = [event(1, 'ci', [sha('a')]), event(2, 'deployment', [sha('a')])];
  assert.equal(level({ anchors: [anchor(1, 'a.js')], checks: [present(1, sha('a'))], events }).level, 'published');
  const two = { anchors: [anchor(1, 'a.js'), anchor(2, 'b.js')], checks: [present(1, sha('a')), present(2, sha('b'))], events };
  assert.equal(level(two).level, 'code');
});

test('ancla ausente, sin comprobar o caducada deja el elemento sin prueba y dice por qué', () => {
  const anchors = [anchor(1, 'a.js'), anchor(2, 'b.js')];
  const gone = level({ anchors, checks: [present(1, sha('a')), { ...present(2, null), state: 'absent', missing: 'file' }] });
  assert.equal(gone.level, 'none');
  assert.match(gone.reason, /b\.js: no está en la rama principal/);
  assert.match(level({ anchors: [anchor(1, 'a.js')] }).reason, /aún sin comprobar/);
  const old = level({ anchors: [anchor(1, 'a.js')], checks: [present(1, sha('a'), { checked_at: '2026-06-01T00:00:00Z' })] });
  assert.equal(old.level, 'none');
});

test('una tabla anclada a su migración dice si consta aplicada', () => {
  const table = { id: 'DM-1', project_id: repo.project_id, status: 'Implementada' };
  const anchors = [anchor(1, 'supabase/migrations/1_demo.sql', { item_type: 'data_model', item_id: 'DM-1' })];
  const reason = (applied) => level({ anchors, checks: [present(1, sha('a'), { migration_applied: applied })] }, table, 'data_model').reason;
  assert.match(reason(null), /no prueba que la migración esté aplicada/);
  assert.match(reason(true), /Consta una migración/);
});

test('un ancla creada después de la CI y del despliegue se une a las señales vigentes', async () => {
  const store = memoryStore([repo]);
  const signal = (type, dedupe, environment) => ({
    repository_id: repo.id,
    type,
    dedupe_key: dedupe,
    delivery_id: dedupe,
    commits: [sha('f')],
    plan_ids: [],
    task_ids: [],
    result: 'success',
    environment,
    occurred_at: '2026-06-30T00:00:00Z'
  });
  await store.record(signal('ci', 'ci:1', null));
  await store.record(signal('deployment', 'deploy:1', 'production'));
  Object.assign(store, { anchorCommits: async () => [sha('a'), sha('e')] });
  const github = fakeGitHub({}, ['e', 'f', 'a']);
  assert.equal(await linkAnchorCommits({ store, github, repo }), 2);
  const rows = await store.signalRows(repo.id);
  assert.ok(rows.every((row) => row.commits.includes(sha('a')) && !row.commits.includes(sha('e'))));
});

// ── Diferencias ─────────────────────────────────────────────────────────────
const elements = (item = story, type = 'story') => ({ [type]: [item] });
const find = (item, facts, type = 'story') => findDifferences({ elements: elements(item, type), data: data(facts), now: NOW });
const published = {
  anchors: [anchor(1, 'a.js')],
  checks: [present(1, sha('a'))],
  events: [event(1, 'ci', [sha('a')]), event(2, 'deployment', [sha('a')])]
};

test('hecho y el archivo desapareció', () => {
  const [difference] = find(story, { anchors: [anchor(1, 'a.js')], checks: [{ ...present(1, null), state: 'absent' }] }).items;
  assert.equal(difference.kind, 'anchor_missing');
  assert.equal(difference.proposal.status, 'Pendiente');
});

test('hecho con la CI fallida', () => {
  const [difference] = find(story, { ...published, events: [event(1, 'ci', [sha('a')], { result: 'failure' })] }).items;
  assert.equal(difference.kind, 'anchor_ci_failed');
});

test('pendiente o aprobado con las anclas publicadas propone el «hecho» de su tipo', () => {
  const cases = [
    ['story', 'Aprobado por PO', 'Implementada'],
    ['story', 'En Progreso', 'Implementada'],
    ['data_model', 'Aprobado por Arquitectura', 'Implementada'],
    ['rule', 'draft', 'active'],
    ['flow', 'validated', undefined]
  ];
  for (const [type, status, target] of cases) {
    const item = { ...story, status };
    const result = find(item, { ...published, anchors: [anchor(1, 'a.js', { item_type: type })] }, type);
    assert.equal(result.items[0]?.kind, 'anchor_published', `${type} ${status}`);
    assert.equal(result.items[0].proposal?.status, target);
  }
  assert.equal(find(story, published).items.length, 0);
});

test('lo hecho sin ancla se resume y no entra como diferencia', () => {
  const list = { story: [story, { ...story, id: 'US-2' }, { ...story, id: 'US-3', status: 'Pendiente' }] };
  const result = findDifferences({ elements: list, data: data({ anchors: [anchor(1, 'a.js', { item_id: 'US-2', confirmed_at: null })] }), now: NOW });
  assert.equal(result.items.length, 0);
  assert.deepEqual([result.gaps[0].items.length, result.gaps[0].proposed], [2, 1]);
  assert.deepEqual(anchorGaps(list, { ...data(), anchorsAvailable: false }), []);
});

test('una justificación vale mientras no cambien el commit, la presencia ni las anclas', () => {
  const item = { ...story, status: 'Pendiente' };
  const [difference] = find(item, published).items;
  assert.equal(difference.fingerprint, `1:present:${sha('a')}`);
  const decision = {
    item_type: 'story',
    item_id: 'US-1',
    kind: 'anchor_published',
    action: 'justified',
    old_status: 'Pendiente',
    verified_level: difference.level,
    event_ids: [],
    anchor_fingerprint: difference.fingerprint
  };
  assert.equal(find(item, { ...published, decisions: [decision] }).justified, 1);
  const moved = { ...published, checks: [present(1, sha('b'))], events: [event(1, 'ci', [sha('b')]), event(2, 'deployment', [sha('b')])] };
  assert.equal(find(item, { ...moved, decisions: [decision] }).items.length, 1);
  const added = { ...published, anchors: [anchor(1, 'a.js'), anchor(2, 'b.js')], checks: [present(1, sha('a')), present(2, sha('a'))] };
  assert.equal(find(item, { ...added, decisions: [decision] }).items.length, 1);
  assert.equal(anchorFingerprint(anchorsOf('story', item, data(added), NOW)), `1:present:${sha('a')},2:present:${sha('a')}`);
  assert.equal(decisionPayload(difference, 'accepted').p_new_status, 'Implementada');
});

// ── Servidor ────────────────────────────────────────────────────────────────
test('un push repasa las anclas tocadas, o todas si la lista puede estar recortada', async () => {
  const commit = (i) => ({ modified: [`f${i}.js`] });
  assert.deepEqual([...touchedPaths({ commits: [commit(1)] }).paths], ['f1.js']);
  assert.equal(touchedPaths({ commits: Array.from({ length: 2048 }, (_, i) => commit(i)) }).all, true);
  assert.equal(touchedPaths({ commits: [commit(1)], forced: true }).all, true);

  const anchors = [anchor(1, 'src/a.js'), anchor(2, 'src/b.js')];
  const store = memoryStore([repo]);
  const checks = storeWith(anchors);
  Object.assign(store, checks, { anchorCommits: async () => [], signalRows: async () => [] });
  const payload = push([{ id: sha('a'), message: 'quitar', removed: ['src/a.js'] }]);
  const response = await handleGithubRequest(webhook('push', payload), {
    store,
    github: githubWith({ 'src/b.js': { commit: sha('b') } }),
    env: { GITHUB_WEBHOOK_SECRET: SECRET },
    now: NOW
  });
  assert.equal(response.status, 200);
  assert.equal(checks.saved.get(1).state, 'absent');
  assert.equal(checks.saved.has(2), false);
});

test('el repaso diario comprueba las anclas y su fallo no invalida el resto', async () => {
  const anchors = [anchor(1, 'src/a.js')];
  const store = memoryStore([repo]);
  const checks = storeWith(anchors);
  Object.assign(store, checks, { anchorCommits: async () => [], signalRows: async () => [] });
  const github = githubWith({ 'src/a.js': { commit: sha('a') } });
  github.list = async () => ({ items: [], truncated: false });
  const result = await reconcileRepository({ repo, store, github, now: NOW, outOfTime: () => false });
  assert.equal(result.complete, true);
  assert.equal(checks.saved.get(1).state, 'present');

  store.listAnchors = async () => {
    throw new Error('base de datos caída');
  };
  assert.equal((await reconcileRepository({ repo, store, github, now: NOW, outOfTime: () => false })).complete, true);
});
