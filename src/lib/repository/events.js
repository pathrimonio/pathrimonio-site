import { extractCodes } from './codes.js';
import {
  isRevertBranch,
  quotedByRevert,
  revertedCommits,
  revertedPullRequests,
  withoutRevertQuotes
} from './reverts.js';

// Lógica pura: de los objetos de GitHub a filas de repository_events. La usan el aviso y el repaso diario,
// para que un mismo hecho tenga la misma clave llegue por donde llegue.

const lower = (value) => String(value ?? '').toLowerCase();
const includesName = (names, name) => (names ?? []).some((item) => lower(item) === lower(name));
const hasCodes = (codes) => codes.plan_ids.length + codes.task_ids.length > 0;
const MERGE_PR = /^Merge pull request #(\d+) from \S+/;

const CI_RESULTS = { success: 'success', failure: 'failure', timed_out: 'failure', startup_failure: 'failure' };
const DEPLOY_RESULTS = { success: 'success', failure: 'failure', error: 'failure' };

function fact(repo, type, key, fields) {
  return {
    repository_id: repo.id,
    type,
    dedupe_key: `${repo.id}:${key}`,
    pr_number: null,
    branch: null,
    result: null,
    environment: null,
    url: null,
    plan_ids: [],
    task_ids: [],
    ...fields
  };
}

const revertFact = (repo, sha, fields) => fact(repo, 'revert', `revert:${sha}`, { commits: [sha], ...fields });

/** Commits de los PR «Reverts #N»: quien llama los resuelve, porque el aviso no trae el commit revertido. */
export const pullRequestReverts = (repo, pr) => revertedPullRequests(pr?.body, repo.github_full_name);

export function pullRequestFacts(repo, pr, { commitMessages = [], revertedShas = [] } = {}) {
  if (!pr?.head?.sha) return [];
  const branch = pr.head.ref ?? null;
  const texts = [pr.title, pr.body, ...commitMessages];
  const branchForCodes = isRevertBranch(branch) ? '' : branch;
  const common = { pr_number: pr.number, branch, url: pr.html_url ?? null };
  const work = extractCodes(branchForCodes, texts.map(withoutRevertQuotes));

  if (!pr.merged_at) {
    if (pr.state === 'closed') return [];
    return [
      fact(repo, 'pull_request_opened', `pr_opened:${pr.number}`, {
        ...common,
        ...work,
        commits: [lower(pr.head.sha)],
        occurred_at: pr.created_at ?? pr.updated_at
      })
    ];
  }

  if (pr.base?.ref !== repo.default_branch || !pr.merge_commit_sha) return [];

  const sha = lower(pr.merge_commit_sha);
  const reverted = new Set([...revertedShas.map(lower), ...commitMessages.flatMap(revertedCommits), ...revertedCommits(pr.body)]);
  const isRevert = reverted.size > 0 || pullRequestReverts(repo, pr).length > 0 || /^Revert "(?!Revert )/.test(pr.title ?? '');
  const facts = [...reverted].map((revertedSha) =>
    revertFact(repo, revertedSha, { ...common, ...extractCodes(texts.map(quotedByRevert)), occurred_at: pr.merged_at })
  );
  if (!isRevert || hasCodes(work)) {
    facts.push(fact(repo, 'merge', `merge:${sha}`, { ...common, ...work, commits: [sha], occurred_at: pr.merged_at }));
  }
  return facts;
}

/**
 * Hechos de commits que ya están en la rama principal. `groups` reúne en cada commit de la rama principal
 * los mensajes de los commits que entraron con él.
 */
export function mainBranchFacts(repo, groups) {
  const facts = [];
  for (const { sha, messages, at, url } of groups) {
    const head = lower(sha);
    const prNumber = Number(MERGE_PR.exec(messages[0] ?? '')?.[1]) || null;
    for (const message of messages) {
      for (const reverted of revertedCommits(message)) {
        facts.push(
          revertFact(repo, reverted, { ...extractCodes(quotedByRevert(message)), branch: repo.default_branch, url, occurred_at: at })
        );
      }
    }
    const codes = extractCodes(messages.map(withoutRevertQuotes));
    if (!hasCodes(codes)) continue;
    facts.push(
      fact(repo, 'merge', `merge:${head}`, {
        ...codes,
        commits: [head],
        pr_number: prNumber,
        branch: repo.default_branch,
        url,
        occurred_at: at
      })
    );
  }
  return facts;
}

/** El aviso de push no dice los padres: solo se puede agrupar cuando es la fusión de un PR hecha en GitHub. */
export function pushGroups(payload) {
  const toGroup = (commit, messages) => ({ sha: commit.id, messages, at: commit.timestamp, url: commit.url ?? null });
  const commits = payload.commits ?? [];
  const head = payload.head_commit;
  if (head && MERGE_PR.test(head.message ?? '')) {
    const others = commits.filter((commit) => commit.id !== head.id);
    return [toGroup(head, [head.message, ...others.map((commit) => commit.message)])];
  }
  return commits.map((commit) => toGroup(commit, [commit.message]));
}

/** Con la lista de la API sí hay padres: cada commit de una rama se suma al que lo trajo a la principal. */
export function listedGroups(commits) {
  const toGroup = (commit, messages) => ({
    sha: commit.sha,
    messages,
    at: commit.commit?.committer?.date,
    url: commit.html_url ?? null
  });
  const bySha = new Map(commits.map((commit) => [commit.sha, commit]));
  const mainLine = new Set();
  for (let current = commits[0]; current; current = bySha.get(current.parents?.[0]?.sha)) mainLine.add(current.sha);

  const taken = new Set(mainLine);
  const grouped = [...mainLine].reverse().map((sha) => {
    const commit = bySha.get(sha);
    const messages = [commit.commit?.message ?? ''];
    const pending = (commit.parents ?? []).slice(1).map((parent) => parent.sha);
    while (pending.length) {
      const next = bySha.get(pending.pop());
      if (!next || taken.has(next.sha)) continue;
      taken.add(next.sha);
      messages.push(next.commit?.message ?? '');
      pending.push(...(next.parents ?? []).map((parent) => parent.sha));
    }
    return toGroup(commit, messages);
  });
  // `since` puede cortar la cadena de padres: lo que quede suelto también está en la rama principal.
  return [...grouped, ...commits.filter((commit) => !taken.has(commit.sha)).map((commit) => toGroup(commit, [commit.commit?.message ?? '']))];
}

export function workflowRunFacts(repo, run) {
  const result = CI_RESULTS[run?.conclusion];
  const ownRepository = !run?.head_repository?.full_name || lower(run.head_repository.full_name) === lower(repo.github_full_name);
  // Un PR desde la rama «main» de un fork también llega con head_branch = main.
  if (!result || run.head_branch !== repo.default_branch || run.event === 'pull_request' || !ownRepository) return [];

  const attempt = run.run_attempt ?? 1;
  const common = {
    commits: [lower(run.head_sha)],
    branch: run.head_branch,
    result,
    url: run.html_url ?? null,
    occurred_at: run.updated_at
  };
  const facts = [];
  if (includesName(repo.ci_workflows, run.name)) facts.push(fact(repo, 'ci', `ci:${run.id}:${attempt}`, common));
  if (repo.deploy_signal === 'workflow_run' && includesName(repo.deploy_workflows, run.name)) {
    facts.push(fact(repo, 'deployment', `deploy_run:${run.id}:${attempt}`, { ...common, environment: 'production' }));
  }
  return facts;
}

export const isProductionEnvironment = (repo, environment) => includesName(repo.deploy_environments, environment);

export function deploymentFacts(repo, deployment, status) {
  const result = DEPLOY_RESULTS[status?.state];
  if (repo.deploy_signal !== 'deployment_status' || !result || !deployment?.sha) return [];
  const environment = status.environment || deployment.environment || '';
  return [
    fact(repo, 'deployment', `deploy:${deployment.id}:${status.state}`, {
      commits: [lower(deployment.sha)],
      result,
      // El nivel comprobado solo entiende «production»; cada servicio lo llama a su manera.
      environment: isProductionEnvironment(repo, environment) ? 'production' : lower(environment) || 'desconocido',
      url: status.target_url || status.log_url || null,
      occurred_at: status.created_at ?? status.updated_at
    })
  ];
}
