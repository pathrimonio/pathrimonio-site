import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  verifyGithubSignature,
  parseMergedPullRequest,
  resolveProjectForRepo,
  sanitizePrSummary,
  buildPrSummaryPrompt,
  PR_PROMPT_LIMITS
} from '../src/lib/devlog/prChangelog.js';
import { handleGithubWebhook, summarizePrWithClaude } from '../src/lib/devlog/prWebhook.js';

const SECRET = 'secreto-de-prueba';
const sign = (body, secret = SECRET) => `sha256=${crypto.createHmac('sha256', secret).update(body).digest('hex')}`;

const mergedPayload = (overrides = {}) => ({
  action: 'closed',
  repository: { full_name: 'pathrimonio/sihay', name: 'sihay', default_branch: 'master', private: false },
  pull_request: {
    number: 7,
    title: 'Filtro por distrito',
    body: 'Agrega un filtro.',
    html_url: 'https://github.com/pathrimonio/sihay/pull/7',
    merged: true,
    merged_at: '2026-12-14T20:00:00Z',
    merge_commit_sha: 'abc123',
    user: { login: 'jhan' },
    base: { ref: 'master' },
    head: { ref: 'feature' },
    additions: 40,
    deletions: 3,
    changed_files: 2
  },
  ...overrides
});

const projects = [
  { id: 'sihay', roots: ['si_hay'] },
  { id: 'pathrimonio-site', roots: ['pathrimonio-site', 'SITIO_PATHRIMONIO'] }
];
const entities = {
  stories: [{ id: 'HU-12', label: 'Buscar negocios' }],
  interfaces: [{ id: 'INT-SH-01', label: 'Mapa' }],
  dataModels: [],
  flows: [{ id: 'FS-002', label: 'Búsqueda' }]
};

function makeDeps(overrides = {}) {
  const calls = { saved: [], usage: [], followups: [], summarize: 0 };
  const deps = {
    listProjects: async () => projects,
    changeLogExists: async () => false,
    fetchPrFiles: async () => [{ filename: 'src/Filtro.jsx', status: 'added', additions: 40, deletions: 0, patch: '+ const x = 1;' }],
    countCallsToday: async () => 0,
    loadEntities: async () => entities,
    summarize: async () => {
      calls.summarize += 1;
      return {
        parsed: {
          summary: 'Ahora se puede filtrar negocios por distrito.',
          action_type: 'feature',
          highlights: ['Filtro nuevo en el mapa'],
          related_ids: ['HU-12', 'NO-EXISTE'],
          docs_followup: 'Falta la pantalla del filtro en interfaces.'
        },
        usage: { input_tokens: 3000, output_tokens: 300 },
        latencyMs: 900,
        model: 'claude-haiku-5-5'
      };
    },
    recordUsage: async (e) => { calls.usage.push(e); },
    saveChangeLog: async (row) => { calls.saved.push(row); return row; },
    createDocsFollowup: async (f) => { calls.followups.push(f); return { id: 'BZN-1' }; },
    ...overrides
  };
  return { deps, calls };
}

const run = (payload, { env = {}, event = 'pull_request', deps, signature } = {}) => {
  const rawBody = JSON.stringify(payload);
  return handleGithubWebhook({
    rawBody,
    headers: { 'x-github-event': event, 'x-hub-signature-256': signature ?? sign(rawBody) },
    env: { GITHUB_WEBHOOK_SECRET: SECRET, ANTHROPIC_API_KEY: 'sk-prueba', ...env },
    deps
  });
};

test('la firma de GitHub se valida con el secreto y rechaza cualquier otra', () => {
  const body = '{"a":1}';
  assert.equal(verifyGithubSignature(body, sign(body), SECRET), true);
  assert.equal(verifyGithubSignature(body, sign(body, 'otro'), SECRET), false);
  assert.equal(verifyGithubSignature(body, 'sha256=corta', SECRET), false);
  assert.equal(verifyGithubSignature(body, sign(body), ''), false);
});

test('solo cuenta un PR cerrado con merge hacia la rama principal', () => {
  assert.ok(parseMergedPullRequest('pull_request', mergedPayload()));
  assert.equal(parseMergedPullRequest('push', mergedPayload()), null);
  assert.equal(parseMergedPullRequest('pull_request', { ...mergedPayload(), action: 'opened' }), null);
  const notMerged = mergedPayload();
  notMerged.pull_request.merged = false;
  assert.equal(parseMergedPullRequest('pull_request', notMerged), null);
  const otherBase = mergedPayload();
  otherBase.pull_request.base.ref = 'develop';
  assert.equal(parseMergedPullRequest('pull_request', otherBase), null);
});

test('el repositorio se asocia por mapa, por id de proyecto o por carpeta raíz', () => {
  assert.equal(resolveProjectForRepo({ repoFullName: 'pathrimonio/sihay', repoName: 'sihay', projects }), 'sihay');
  assert.equal(resolveProjectForRepo({ repoFullName: 'x/si-hay', repoName: 'si-hay', projects }), 'sihay');
  assert.equal(
    resolveProjectForRepo({ repoFullName: 'pathrimonio/web', repoName: 'web', mapJson: '{"pathrimonio/web":"pathrimonio-site"}', projects }),
    'pathrimonio-site'
  );
  assert.equal(resolveProjectForRepo({ repoFullName: 'x/otro', repoName: 'otro', mapJson: '{mal', projects }), null);
});

test('del resumen de Claude solo quedan ids que existen en el proyecto', () => {
  const clean = sanitizePrSummary({ summary: ' Hola ', action_type: 'inventado', highlights: [], related_ids: ['HU-12', 'X'], docs_followup: '' }, entities);
  assert.equal(clean.summary, 'Hola');
  assert.equal(clean.action_type, 'agent_change');
  assert.deepEqual(clean.related_ids, ['HU-12']);
  assert.equal(sanitizePrSummary({ summary: '' }, entities), null);
});

test('el texto que va a Claude tiene tope aunque el PR sea enorme', () => {
  const pr = parseMergedPullRequest('pull_request', mergedPayload());
  pr.body = 'x'.repeat(50000);
  const files = Array.from({ length: 200 }, (_, i) => ({ filename: `f${i}.js`, status: 'modified', patch: 'y'.repeat(10000) }));
  const prompt = buildPrSummaryPrompt({ pr, files, projectId: 'sihay', entities });
  assert.ok(prompt.length < PR_PROMPT_LIMITS.body + PR_PROMPT_LIMITS.patchTotal + 12000, `prompt de ${prompt.length}`);
  assert.match(prompt, /120 archivos más sin detalle/);
});

test('un PR unido queda en la bitácora con el resumen de Claude, el costo y lo que falta documentar', async () => {
  const { deps, calls } = makeDeps();
  const res = await run(mergedPayload(), { deps });
  assert.equal(res.status, 201);
  assert.equal(res.body.ai, true);
  const row = calls.saved[0];
  assert.equal(row.id, 'AUD-GH-pathrimonio-sihay-7');
  assert.equal(row.target_id, 'sihay');
  assert.equal(row.action_type, 'feature');
  assert.match(row.summary, /filtrar negocios por distrito[\s\S]*• Filtro nuevo/);
  assert.deepEqual(row.metadata.related_ids, ['HU-12']);
  assert.equal(row.metadata.entity_id, 'HU-12');
  assert.equal(row.metadata.pr_url, 'https://github.com/pathrimonio/sihay/pull/7');
  assert.equal(row.metadata.ai_model, 'claude-haiku-5-5');
  assert.equal(row.metadata.ai_cost_usd, 0.00045);
  assert.equal(calls.usage[0].source_module, 'github_webhook');
  assert.equal(calls.usage[0].provider, 'anthropic');
  assert.equal(calls.followups.length, 1);
});

test('sin clave de Anthropic o pasado el tope del día, el PR se anota igual sin IA', async () => {
  const noKey = makeDeps();
  const r1 = await run(mergedPayload(), { deps: noKey.deps, env: { ANTHROPIC_API_KEY: '' } });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.ai_skipped_reason, 'sin_clave_anthropic');
  assert.equal(noKey.calls.summarize, 0);
  assert.match(noKey.calls.saved[0].summary, /PR #7 unido: Filtro por distrito\. Archivos principales: src\/Filtro\.jsx/);

  const capped = makeDeps({ countCallsToday: async ({ sourceModule }) => (sourceModule ? 40 : 10) });
  const r2 = await run(mergedPayload(), { deps: capped.deps });
  assert.equal(r2.body.ai_skipped_reason, 'tope_diario');
  assert.equal(capped.calls.summarize, 0);

  const off = makeDeps();
  const r3 = await run(mergedPayload(), { deps: off.deps, env: { ANTHROPIC_DAILY_CALL_LIMIT: '0' } });
  assert.equal(r3.body.ai_skipped_reason, 'tope_diario');
});

test('si Claude falla, el PR se anota sin IA y el intento fallido queda en el uso', async () => {
  const failing = makeDeps({ summarize: async () => { const e = new Error('caído'); e.status = 529; throw e; } });
  const res = await run(mergedPayload(), { deps: failing.deps });
  assert.equal(res.status, 201);
  assert.equal(res.body.ai_skipped_reason, 'error_ia');
  assert.equal(failing.calls.usage[0].success, false);
  assert.equal(failing.calls.usage[0].http_status, 529);
  assert.equal(failing.calls.saved.length, 1);
});

test('firma mala, ping, otros eventos, repos sin proyecto y reenvíos no escriben nada', async () => {
  const { deps, calls } = makeDeps();
  assert.equal((await run(mergedPayload(), { deps, signature: 'sha256=00' })).status, 401);
  assert.equal((await run({ zen: 'hola' }, { deps, event: 'ping' })).body.pong, true);
  assert.equal((await run(mergedPayload(), { deps, event: 'push' })).status, 202);
  const unknown = mergedPayload({ repository: { full_name: 'otra/cosa', name: 'cosa', default_branch: 'main' } });
  unknown.pull_request.base.ref = 'main';
  assert.equal((await run(unknown, { deps })).body.ignored, 'repositorio_sin_proyecto');
  assert.equal(calls.saved.length, 0);

  const dup = makeDeps({ changeLogExists: async () => true });
  const res = await run(mergedPayload(), { deps: dup.deps });
  assert.equal(res.body.duplicate, true);
  assert.equal(dup.calls.summarize, 0);

  const noSecret = await handleGithubWebhook({ rawBody: '{}', headers: {}, env: {}, deps });
  assert.equal(noSecret.status, 503);
});

test('la llamada a Claude usa Haiku con salida JSON por esquema y esfuerzo bajo', async () => {
  let request = null;
  const client = {
    messages: {
      create: async (body) => {
        request = body;
        return {
          model: 'claude-haiku-5-5',
          stop_reason: 'end_turn',
          usage: { input_tokens: 10, output_tokens: 5 },
          content: [{ type: 'text', text: '{"summary":"ok","action_type":"bugfix","highlights":[],"related_ids":[],"docs_followup":""}' }]
        };
      }
    }
  };
  const out = await summarizePrWithClaude({ apiKey: 'k', model: 'claude-haiku-5-5', prompt: 'PR', client });
  assert.equal(request.model, 'claude-haiku-5-5');
  assert.equal(request.output_config.effort, 'low');
  assert.equal(request.output_config.format.type, 'json_schema');
  assert.equal('temperature' in request, false);
  assert.equal(out.parsed.action_type, 'bugfix');
});
