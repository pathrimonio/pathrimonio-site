import { createHmac } from 'node:crypto';

// Todo inventado: el repositorio es público.
export const SECRET = 'secreto-de-prueba';
export const sha = (letter) => letter.repeat(40);

export const demoRepo = (overrides = {}) => ({
  id: 'R1',
  project_id: 'demo',
  github_full_name: 'demo-org/demo_app',
  default_branch: 'main',
  deploys: true,
  ci_workflows: ['CI'],
  deploy_signal: 'deployment_status',
  deploy_environments: ['production'],
  deploy_workflows: [],
  active: true,
  last_signal_at: null,
  ...overrides
});

const union = (a, b) => [...new Set([...a, ...b])];

/** Imita record_repository_event; la función SQL real se prueba en supabase/tests. */
export function memoryStore(repositories = [demoRepo()]) {
  const events = new Map();
  return {
    repositories,
    events,
    rows: (type) => [...events.values()].filter((row) => !type || row.type === type),
    async listActiveRepositories() {
      return repositories.filter((repo) => repo.active);
    },
    async findRepository(name) {
      return (await this.listActiveRepositories()).find((r) => r.github_full_name.toLowerCase() === String(name).toLowerCase()) ?? null;
    },
    async record(event) {
      const old = events.get(event.dedupe_key);
      if (!old) {
        events.set(event.dedupe_key, structuredClone(event));
        return 'inserted';
      }
      const next = {
        ...old,
        commits: union(old.commits, event.commits),
        plan_ids: union(old.plan_ids, event.plan_ids),
        task_ids: union(old.task_ids, event.task_ids),
        pr_number: old.pr_number ?? event.pr_number,
        historical: old.historical && event.historical
      };
      const changed = JSON.stringify(next) !== JSON.stringify(old);
      events.set(event.dedupe_key, next);
      return changed ? 'updated' : 'unchanged';
    },
    async mergeRows(repositoryId) {
      return this.rows('merge').filter((row) => row.repository_id === repositoryId);
    },
    async signalRows(repositoryId) {
      return [...this.rows('deployment'), ...this.rows('ci')].filter((row) => row.repository_id === repositoryId);
    },
    async touchRepository(id, at) {
      repositories.find((repo) => repo.id === id).last_signal_at = at;
    }
  };
}

export function webhook(event, payload, { secret = SECRET, signature, raw } = {}) {
  const body = raw ?? JSON.stringify({ repository: { full_name: 'demo-org/demo_app' }, ...payload });
  const headers = { 'content-type': 'application/json', 'x-github-event': event, 'x-github-delivery': 'entrega-1' };
  const signed = signature === undefined ? `sha256=${createHmac('sha256', secret).update(body).digest('hex')}` : signature;
  if (signed !== null) headers['x-hub-signature-256'] = signed;
  return new Request('https://example.test/api/v1/github', { method: 'POST', headers, body });
}

export const mergedPr = (overrides = {}) => ({
  number: 7,
  title: 'Lista de cosas TASK-DEMO00001',
  body: 'Plan PLAN-DEMO00001',
  state: 'closed',
  merged: true,
  merged_at: '2026-12-20T10:00:00Z',
  updated_at: '2026-12-20T10:00:00Z',
  created_at: '2026-12-19T10:00:00Z',
  merge_commit_sha: sha('a'),
  html_url: 'https://github.com/demo-org/demo_app/pull/7',
  head: { ref: 'feat/lista', sha: sha('b') },
  base: { ref: 'main' },
  ...overrides
});

export const commit = (letter, message, at = '2026-12-20T10:00:00Z') => ({
  id: sha(letter),
  message,
  timestamp: at,
  url: `https://github.com/demo-org/demo_app/commit/${sha(letter)}`
});

export const push = (commits, head = commits.at(-1)) => ({ ref: 'refs/heads/main', commits, head_commit: head });

export const ciRun = (letter, conclusion, overrides = {}) => ({
  action: 'completed',
  workflow_run: {
    id: 100,
    run_attempt: 1,
    name: 'CI',
    event: 'push',
    head_branch: 'main',
    head_sha: sha(letter),
    conclusion,
    updated_at: '2026-12-20T11:00:00Z',
    html_url: 'https://github.com/demo-org/demo_app/actions/runs/100',
    ...overrides
  }
});

export const deployStatus = (letter, environment = 'Production', overrides = {}) => ({
  deployment: { id: 55, sha: sha(letter), environment },
  deployment_status: { state: 'success', environment, created_at: '2026-12-20T12:00:00Z', ...overrides }
});

/** GitHub simulado: `history` va del commit más nuevo al más antiguo, cada uno hijo del siguiente. */
export function fakeGitHub(routes = {}, history = []) {
  const calls = [];
  const linear = history.map((letter, index) => ({
    sha: sha(letter),
    parents: index + 1 < history.length ? [{ sha: sha(history[index + 1]) }] : []
  }));
  async function get(repo, path) {
    calls.push(path);
    for (const [pattern, answer] of Object.entries(routes)) {
      if (new RegExp(pattern).test(path)) return typeof answer === 'function' ? answer(repo, path) : answer;
    }
    const commitsFrom = /^\/commits\?sha=([0-9a-f]{40})/.exec(path);
    if (commitsFrom) return linear.slice(linear.findIndex((c) => c.sha === commitsFrom[1]));
    throw Object.assign(new Error('GitHub respondió 404'), { status: 404 });
  }
  return {
    calls,
    get,
    async list(repo, path, { field = null, done = () => false } = {}) {
      const data = await get(repo, path);
      const items = field ? data[field] : data;
      done(items, items);
      return { items, truncated: false };
    }
  };
}
