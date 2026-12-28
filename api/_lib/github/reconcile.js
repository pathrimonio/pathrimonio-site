import {
  deploymentFacts,
  isProductionEnvironment,
  listedGroups,
  mainBranchFacts,
  workflowRunFacts
} from '../../../src/lib/repository/events.js';
import { checkAnchors, linkAnchorCommits } from './anchors.js';
import { createRecorder } from './ingest.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const MARGIN_DAYS = 3;
const FIRST_LOOKBACK_DAYS = 7;
const MAX_LOOKBACK_DAYS = 30;

export function sinceFor(repo, now) {
  const last = repo.last_signal_at ? Date.parse(repo.last_signal_at) : now - FIRST_LOOKBACK_DAYS * DAY_MS;
  return new Date(Math.max(last - MARGIN_DAYS * DAY_MS, now - MAX_LOOKBACK_DAYS * DAY_MS));
}

/** Vuelve a leer de GitHub lo que pudo perderse. Con `since` explícito es la carga histórica. */
export async function reconcileRepository({ store, github, repo, now, since = null, outOfTime }) {
  const historical = Boolean(since);
  const from = (since ?? sinceFor(repo, now)).getTime();
  const fromIso = new Date(from).toISOString();
  const recorder = createRecorder({ store, github, repo, historical, outOfTime });
  const fullName = repo.github_full_name;
  const branch = encodeURIComponent(repo.default_branch);
  const maxPages = historical ? 10 : 5;
  let truncated = false;

  const list = async (path, options = {}) => {
    const result = await github.list(fullName, path, { maxPages, ...options });
    truncated ||= result.truncated;
    return result.items;
  };
  const older = (key) => (batch) => Date.parse(batch.at(-1)?.[key]) < from;
  const stop = () => {
    const expired = outOfTime();
    truncated ||= expired;
    return expired;
  };

  const closed = await list(`/pulls?state=closed&base=${branch}&sort=updated&direction=desc`, { done: older('updated_at') });
  const open = await list('/pulls?state=open&sort=updated&direction=desc', { done: older('updated_at') });
  // Del más antiguo al más nuevo: una reversión necesita que el PR que revierte ya esté guardado.
  const merged = closed
    .filter((pr) => Date.parse(pr.merged_at) >= from)
    .sort((a, b) => Date.parse(a.merged_at) - Date.parse(b.merged_at));
  for (const pr of [...merged, ...open.filter((item) => Date.parse(item.updated_at) >= from)]) {
    if (stop()) break;
    // Lo ya leído como PR no se vuelve a pedir: así una carga cortada por tiempo avanza al repetirla.
    const known = pr.merged_at && (await recorder.storedMerges()).some((row) => row.commits[0] === pr.merge_commit_sha && row.url === pr.html_url);
    if (!known) await recorder.savePullRequest(pr);
  }

  const commits = await list(`/commits?sha=${branch}&since=${fromIso}`);
  if (!stop()) await recorder.save(mainBranchFacts(repo, listedGroups(commits)));

  const usesRuns = repo.ci_workflows?.length || (repo.deploy_signal === 'workflow_run' && repo.deploy_workflows?.length);
  if (usesRuns && !stop()) {
    const runs = await list(`/actions/runs?branch=${branch}&status=completed&created=${encodeURIComponent(`>=${fromIso}`)}`, {
      field: 'workflow_runs'
    });
    // La API los da del más nuevo al más antiguo, que es el orden que conviene si se acaba el tiempo.
    for (const run of runs) {
      if (stop()) break;
      await recorder.save(workflowRunFacts(repo, run));
    }
  }

  if (repo.deploy_signal === 'deployment_status' && !stop()) {
    let hasLive = false;
    // Además de lo nuevo, se busca siempre el despliegue en producción vigente, aunque sea anterior.
    const deployments = await list('/deployments', {
      done: (batch, all) => older('created_at')(batch) && all.some((item) => isProductionEnvironment(repo, item.environment))
    });
    for (const deployment of deployments) {
      const recent = Date.parse(deployment.created_at) >= from;
      if (!isProductionEnvironment(repo, deployment.environment) || (!recent && hasLive)) continue;
      if (stop()) break;
      const statuses = await github.get(fullName, `/deployments/${deployment.id}/statuses?per_page=100`);
      // Un despliegue reemplazado queda «inactive»: interesa su último resultado, no ese aviso.
      const facts = statuses.flatMap((status) => deploymentFacts(repo, deployment, status)).slice(0, 1);
      await recorder.save(facts);
      hasLive ||= facts[0]?.result === 'success';
    }
  }

  let anchorCounts = null;
  if (!stop()) {
    try {
      const anchors = (await store.listAnchors?.(repo.id)) ?? [];
      if (anchors.length) {
        anchorCounts = await checkAnchors({ store, github, repo, anchors, now, outOfTime });
        truncated ||= anchorCounts.pending > 0;
        await linkAnchorCommits({ store, github, repo, outOfTime });
      }
    } catch (error) {
      // Las anclas tienen su propia fecha de comprobación: su fallo no invalida el resto del repaso.
      console.error('[github] anclas', repo.id, error.message);
    }
  }

  const complete = !truncated && !recorder.coverageFailed;
  if (complete) await store.touchRepository(repo.id, new Date(now).toISOString());
  return { ...recorder.counts, complete, ...(anchorCounts && { anchors: anchorCounts }) };
}
