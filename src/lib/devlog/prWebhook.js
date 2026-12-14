import {
  PR_SUMMARY_SCHEMA,
  PR_SUMMARY_SYSTEM,
  buildChangeLogRow,
  buildPrSummaryPrompt,
  deterministicChangeId,
  fallbackPrSummary,
  parseMergedPullRequest,
  resolveProjectForRepo,
  sanitizePrSummary,
  verifyGithubSignature
} from './prChangelog.js';
import {
  createAnthropicClient,
  estimateHaikuCostUsd,
  getAnthropicModel,
  readAnthropicKey,
  readAnthropicUsage,
  readPositiveIntEnv,
  textFromAnthropicContent
} from '../ai/anthropicConfig.js';

export const PR_LOG_SOURCE_MODULE = 'github_webhook';
export const DEFAULT_PR_LOG_DAILY_LIMIT = 40;
export const DEFAULT_ANTHROPIC_DAILY_CALL_LIMIT = 300;

const header = (headers, name) => {
  if (!headers) return '';
  if (typeof headers.get === 'function') return headers.get(name) || '';
  return headers[name] || headers[name.toLowerCase()] || '';
};

/** Pide a GitHub la lista de archivos del PR (con parche). Sin token solo sirve para repos públicos. */
export async function fetchPullRequestFiles(pr, { token = '', fetchImpl = fetch, maxPages = 3 } = {}) {
  const files = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const res = await fetchImpl(
      `https://api.github.com/repos/${pr.repoFullName}/pulls/${pr.number}/files?per_page=100&page=${page}`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'pathrimonio-registro-automatico',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
      }
    );
    if (!res.ok) break;
    const batch = await res.json();
    if (!Array.isArray(batch) || !batch.length) break;
    files.push(
      ...batch.map((f) => ({
        filename: f.filename,
        status: f.status,
        additions: f.additions,
        deletions: f.deletions,
        patch: typeof f.patch === 'string' ? f.patch : ''
      }))
    );
    if (batch.length < 100) break;
  }
  return files;
}

/** Una llamada a Haiku con salida JSON garantizada por esquema. */
export async function summarizePrWithClaude({ apiKey, model, prompt, client = null }) {
  const anthropic = client || createAnthropicClient({ apiKey, timeoutMs: 45000, maxRetries: 1 });
  const started = Date.now();
  const response = await anthropic.messages.create({
    model,
    max_tokens: 1500,
    system: PR_SUMMARY_SYSTEM,
    messages: [{ role: 'user', content: prompt }],
    output_config: { effort: 'low', format: { type: 'json_schema', schema: PR_SUMMARY_SCHEMA } }
  });
  const latencyMs = Date.now() - started;
  if (response.stop_reason === 'refusal') {
    const err = new Error('Claude no quiso resumir este PR');
    err.usage = response.usage;
    err.latencyMs = latencyMs;
    throw err;
  }
  const text = textFromAnthropicContent(response.content);
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  return { parsed, usage: response.usage || {}, latencyMs, model: response.model || model };
}

/**
 * Atiende un webhook de GitHub. Todo lo que toca la red o la base llega por deps para poder probarlo.
 * Devuelve { status, body }.
 */
export async function handleGithubWebhook({ rawBody, headers, env = process.env, deps }) {
  const secret = String(env.GITHUB_WEBHOOK_SECRET || '').trim();
  if (!secret) return { status: 503, body: { ok: false, error: 'GITHUB_WEBHOOK_SECRET no está configurado.' } };

  if (!verifyGithubSignature(rawBody, header(headers, 'x-hub-signature-256'), secret)) {
    return { status: 401, body: { ok: false, error: 'Firma inválida.' } };
  }

  const event = header(headers, 'x-github-event');
  if (event === 'ping') return { status: 200, body: { ok: true, pong: true } };

  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return { status: 400, body: { ok: false, error: 'El cuerpo no es JSON.' } };
  }

  const pr = parseMergedPullRequest(event, payload);
  if (!pr) return { status: 202, body: { ok: true, ignored: 'no_es_un_pr_unido_a_la_rama_principal' } };

  const projects = await deps.listProjects();
  const projectId = resolveProjectForRepo({
    repoFullName: pr.repoFullName,
    repoName: pr.repoName,
    mapJson: env.PATHRIMONIO_REPO_PROJECTS || '',
    projects
  });
  if (!projectId) return { status: 202, body: { ok: true, ignored: 'repositorio_sin_proyecto', repo: pr.repoFullName } };

  const changeId = deterministicChangeId(pr);
  if (await deps.changeLogExists(changeId)) {
    return { status: 200, body: { ok: true, duplicate: true, id: changeId, project_id: projectId } };
  }

  let files = [];
  try {
    files = await deps.fetchPrFiles(pr);
  } catch {
    files = [];
  }

  const apiKey = readAnthropicKey(env);
  const model = getAnthropicModel(env);
  let summary = null;
  let ai = null;
  let skippedReason = null;

  if (!apiKey) {
    skippedReason = 'sin_clave_anthropic';
  } else {
    const prLimit = readPositiveIntEnv('PR_LOG_DAILY_LIMIT', DEFAULT_PR_LOG_DAILY_LIMIT, env);
    const globalLimit = readPositiveIntEnv('ANTHROPIC_DAILY_CALL_LIMIT', DEFAULT_ANTHROPIC_DAILY_CALL_LIMIT, env);
    const [prCalls, allCalls] = await Promise.all([
      deps.countCallsToday({ provider: 'anthropic', sourceModule: PR_LOG_SOURCE_MODULE }),
      deps.countCallsToday({ provider: 'anthropic' })
    ]);
    if (prLimit === 0 || globalLimit === 0 || prCalls >= prLimit || allCalls >= globalLimit) {
      skippedReason = 'tope_diario';
    }
  }

  if (!skippedReason) {
    const entities = await deps.loadEntities(projectId).catch(() => ({}));
    const prompt = buildPrSummaryPrompt({ pr, files, projectId, entities });
    try {
      const result = await deps.summarize({ apiKey, model, prompt });
      summary = sanitizePrSummary(result.parsed, entities);
      const tokens = readAnthropicUsage(result.usage);
      const costUsd = estimateHaikuCostUsd(result.usage);
      await deps.recordUsage({
        provider: 'anthropic',
        key_id: 'server_anthropic',
        key_label: 'Anthropic Claude API (Servidor Pathcom y bitácora)',
        model: result.model,
        source_module: PR_LOG_SOURCE_MODULE,
        http_status: summary ? 200 : 422,
        success: Boolean(summary),
        prompt_tokens: tokens.prompt,
        output_tokens: tokens.output,
        total_tokens: tokens.total,
        latency_ms: result.latencyMs,
        error_message: summary ? null : 'Respuesta sin el formato esperado',
        rate_limit_info: { cost_usd: costUsd }
      }).catch(() => null);
      if (summary) ai = { model: result.model, costUsd };
      else skippedReason = 'respuesta_invalida';
    } catch (err) {
      skippedReason = 'error_ia';
      const tokens = readAnthropicUsage(err?.usage || {});
      await deps.recordUsage({
        provider: 'anthropic',
        key_id: 'server_anthropic',
        key_label: 'Anthropic Claude API (Servidor Pathcom y bitácora)',
        model,
        source_module: PR_LOG_SOURCE_MODULE,
        http_status: Number(err?.status) || 500,
        success: false,
        prompt_tokens: tokens.prompt,
        output_tokens: tokens.output,
        total_tokens: tokens.total,
        latency_ms: Number(err?.latencyMs) || 0,
        error_message: String(err?.message || 'Error con Claude')
      }).catch(() => null);
    }
  }

  if (!summary) summary = { ...fallbackPrSummary(pr, files), skippedReason };

  const row = buildChangeLogRow({ pr, projectId, files, summary, ai });
  await deps.saveChangeLog(row);

  let followup = null;
  if (summary.docs_followup) {
    followup = await deps.createDocsFollowup({ projectId, pr, text: summary.docs_followup }).catch(() => null);
  }

  return {
    status: 201,
    body: {
      ok: true,
      id: row.id,
      project_id: projectId,
      ai: Boolean(ai),
      ...(skippedReason ? { ai_skipped_reason: skippedReason } : {}),
      ...(followup ? { followup_id: followup.id } : {})
    }
  };
}
