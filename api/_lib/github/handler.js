import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { deploymentFacts, mainBranchFacts, pushGroups, workflowRunFacts } from '../../../src/lib/repository/events.js';
import { touchedPaths } from '../../../src/lib/repository/anchors.js';
import { checkAnchors, linkAnchorCommits } from './anchors.js';
import { createGitHubClient } from './client.js';
import { createRecorder } from './ingest.js';
import { reconcileRepository } from './reconcile.js';
import { storeFromEnv } from './store.js';

// Las funciones de Vercel no reciben cuerpos mayores.
export const MAX_BODY_BYTES = 4.5 * 1024 * 1024;
export const HISTORY_START = '2026-12-01';
// GitHub abandona un aviso a los 10 s; el repaso deja margen sobre el maxDuration de vercel.json.
const WEBHOOK_BUDGET_MS = 7_000;
const RECONCILE_BUDGET_MS = 50_000;

const reply = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

export function validSignature(secret, rawBody, header) {
  const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(rawBody).digest('hex')}`);
  const received = Buffer.from(String(header ?? ''));
  return received.length === expected.length && timingSafeEqual(received, expected);
}

function sameSecret(received, expected) {
  const digest = (value) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(received), digest(expected));
}

/** Lee los bytes tal como llegaron, que es lo que GitHub firma, y corta si pasan del límite. */
async function readRawBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request.body ?? []) {
    size += chunk.byteLength;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function defaultDeps(env) {
  return {
    store: await storeFromEnv(env),
    github: createGitHubClient({ appId: env.GITHUB_APP_ID, privateKey: env.GITHUB_APP_PRIVATE_KEY })
  };
}

async function handleWebhook(request, { env, now, ...deps }) {
  if (!env.GITHUB_WEBHOOK_SECRET) return reply(503, { error: 'La conexión con GitHub no está configurada.' });
  const rawBody = await readRawBody(request);
  if (!rawBody) return reply(413, { error: 'Aviso demasiado grande.' });
  if (!validSignature(env.GITHUB_WEBHOOK_SECRET, rawBody, request.headers.get('x-hub-signature-256'))) {
    return reply(401, { error: 'Firma ausente o no válida.' });
  }

  const event = request.headers.get('x-github-event');
  if (event === 'ping') return reply(200, { ok: true });

  let payload;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    return reply(400, { error: 'El aviso debe enviarse como application/json.' });
  }

  const { store, github } = deps.store !== undefined ? deps : await defaultDeps(env);
  if (!store) return reply(503, { error: 'La conexión con GitHub no está configurada.' });
  const repo = await store.findRepository(payload?.repository?.full_name);
  if (!repo) return reply(202, { ignored: true });

  const started = Date.now();
  const outOfTime = () => Date.now() - started > WEBHOOK_BUDGET_MS;
  const recorder = createRecorder({ store, github, repo, deliveryId: request.headers.get('x-github-delivery'), outOfTime });

  if (event === 'pull_request') {
    const { action, pull_request: pr } = payload;
    if (action === 'opened' || action === 'reopened' || (action === 'closed' && pr?.merged)) await recorder.savePullRequest(pr);
  } else if (event === 'push' && payload.ref === `refs/heads/${repo.default_branch}`) {
    await recorder.save(mainBranchFacts(repo, pushGroups(payload)));
    await recheckAnchors({ store, github, repo, payload, now, outOfTime });
  } else if (event === 'workflow_run' && payload.action === 'completed') {
    await recorder.save(workflowRunFacts(repo, payload.workflow_run));
  } else if (event === 'deployment_status') {
    await recorder.save(deploymentFacts(repo, payload.deployment, payload.deployment_status));
  }

  await store.touchRepository(repo.id, new Date(now).toISOString());
  return reply(200, { ok: true, ...recorder.counts });
}

/** Vuelve a mirar las anclas que el push tocó. Si falla, el repaso diario lo recupera. */
async function recheckAnchors({ store, github, repo, payload, now, outOfTime }) {
  try {
    const anchors = (await store.listAnchors?.(repo.id)) ?? [];
    const { paths, all } = touchedPaths(payload);
    const affected = all ? anchors : anchors.filter((anchor) => paths.has(anchor.path));
    if (!affected.length) return;
    await checkAnchors({ store, github, repo, anchors: affected, now, outOfTime });
    await linkAnchorCommits({ store, github, repo, outOfTime });
  } catch (error) {
    console.error('[github] anclas', repo.id, error.message);
  }
}

async function handleReconcile(request, { env, now, ...deps }) {
  if (!env.CRON_SECRET) return reply(503, { error: 'El repaso no está configurado.' });
  if (!sameSecret(request.headers.get('authorization') ?? '', `Bearer ${env.CRON_SECRET}`)) {
    return reply(401, { error: 'No autorizado.' });
  }

  const params = new URL(request.url, 'http://localhost').searchParams;
  let since = null;
  if (params.has('desde')) {
    const value = params.get('desde');
    since = new Date(`${value}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !(since.getTime() >= Date.parse(HISTORY_START) && since.getTime() <= now)) {
      return reply(400, { error: `«desde» debe ser una fecha AAAA-MM-DD entre ${HISTORY_START} y hoy.` });
    }
  }

  const { store, github } = deps.store !== undefined ? deps : await defaultDeps(env);
  if (!store || !github) return reply(503, { error: 'El repaso no está configurado.' });

  const only = params.get('repositorio')?.toLowerCase();
  // Primero el que lleva más sin señal, para que el límite de tiempo no deje siempre fuera al mismo.
  const repositories = (await store.listActiveRepositories())
    .filter((repo) => !only || repo.github_full_name.toLowerCase() === only)
    .sort((a, b) => (Date.parse(a.last_signal_at) || 0) - (Date.parse(b.last_signal_at) || 0));

  const started = Date.now();
  const outOfTime = () => Date.now() - started > RECONCILE_BUDGET_MS;
  const results = [];
  for (const repo of repositories) {
    const repository = repo.github_full_name;
    if (outOfTime()) {
      results.push({ repository, ok: true, complete: false });
      continue;
    }
    try {
      results.push({ repository, ok: true, ...(await reconcileRepository({ store, github, repo, now, since, outOfTime })) });
    } catch (error) {
      console.error('[github] repaso fallido', repo.id, error.message);
      results.push({ repository, ok: false, complete: false, status: error.status ?? null });
    }
  }
  // Un 502 hace visible en Vercel que algún repositorio falló.
  const failed = results.some((result) => !result.ok);
  return reply(failed ? 502 : 200, { ok: !failed, historical: Boolean(since), repositories: results });
}

export async function handleGithubRequest(request, { env = process.env, now = Date.now(), ...deps } = {}) {
  try {
    if (request.method === 'POST') return await handleWebhook(request, { env, now, ...deps });
    if (request.method === 'GET') return await handleReconcile(request, { env, now, ...deps });
    return reply(405, { error: 'Método no permitido.' });
  } catch (error) {
    console.error('[github] error', error.message);
    return reply(500, { error: 'No se pudo procesar la solicitud.' });
  }
}
