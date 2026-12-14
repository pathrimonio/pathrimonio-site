import { countApiUsageEventsToday, recordApiUsageEvent } from '../_lib/store.js';
import {
  changeLogExists,
  createDocsFollowup,
  listProjectsWithRoots,
  loadProjectEntities,
  saveChangeLog
} from '../_lib/devlogStore.js';
import { fetchPullRequestFiles, handleGithubWebhook, summarizePrWithClaude } from '../../src/lib/devlog/prWebhook.js';

// Registro automático: GitHub avisa cuando se une un PR y aquí se anota en la bitácora del proyecto.
// Se usa la firma Web (Request) para leer el cuerpo crudo, que es lo que GitHub firma.

const json = (status, body) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8' } });

export async function POST(request) {
  const rawBody = await request.text();
  try {
    const { status, body } = await handleGithubWebhook({
      rawBody,
      headers: request.headers,
      env: process.env,
      deps: {
        listProjects: listProjectsWithRoots,
        changeLogExists,
        fetchPrFiles: (pr) => fetchPullRequestFiles(pr, { token: process.env.GITHUB_TOKEN || '' }),
        countCallsToday: countApiUsageEventsToday,
        loadEntities: loadProjectEntities,
        summarize: summarizePrWithClaude,
        recordUsage: recordApiUsageEvent,
        saveChangeLog,
        createDocsFollowup
      }
    });
    return json(status, body);
  } catch (err) {
    console.error('[github-webhook]', err?.message || err);
    return json(500, { ok: false, error: 'No se pudo registrar el PR.' });
  }
}

export function GET() {
  return json(200, {
    ok: true,
    configured: Boolean(process.env.GITHUB_WEBHOOK_SECRET),
    ai: Boolean(process.env.ANTHROPIC_API_KEY)
  });
}
