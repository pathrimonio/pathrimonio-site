import { pullRequestFacts, pullRequestReverts } from '../../../src/lib/repository/events.js';
import { createCoverage } from './coverage.js';

const ORDER = ['pull_request_opened', 'merge', 'revert', 'ci', 'deployment'];

/** Guarda hechos de un repositorio. Lo comparten el aviso y el repaso para que se comporten igual. */
export function createRecorder({ store, github, repo, deliveryId = null, historical = false, outOfTime = () => false }) {
  const counts = { inserted: 0, updated: 0, unchanged: 0 };
  const covered = github ? createCoverage(github, repo.github_full_name, { outOfTime }) : null;
  let merges = null;
  let coverageFailed = false;

  const storedMerges = async () => (merges ??= await store.mergeRows(repo.id));

  async function withCoverage(fact) {
    const signalled = fact.type === 'ci' || (fact.type === 'deployment' && fact.environment === 'production');
    if (!signalled || !covered) return fact;
    try {
      const anchored = (await store.anchorCommits?.(repo.id)) ?? [];
      const shas = [...(await storedMerges()).map((row) => row.commits[0]), ...anchored];
      return { ...fact, commits: [...fact.commits, ...(await covered(fact.commits[0], shas))] };
    } catch (error) {
      // Se guarda la señal igual: el repaso diario vuelve a intentarlo y une los commits.
      coverageFailed = true;
      console.error('[github] sin cobertura', repo.id, error.message);
      return fact;
    }
  }

  return {
    counts,
    storedMerges,
    get coverageFailed() {
      return coverageFailed;
    },

    async save(facts) {
      for (const fact of [...facts].sort((a, b) => ORDER.indexOf(a.type) - ORDER.indexOf(b.type))) {
        const event = { ...(await withCoverage(fact)), delivery_id: deliveryId, historical };
        counts[await store.record(event)] += 1;
        if (fact.type === 'merge') merges = null;
      }
    },

    async savePullRequest(pr) {
      const number = Number(pr.number);
      let commitMessages = [];
      const revertedShas = [];
      if (github) {
        try {
          const { items } = await github.list(repo.github_full_name, `/pulls/${number}/commits`, { maxPages: 3 });
          commitMessages = items.map((item) => item.commit?.message ?? '');
        } catch (error) {
          // Rama, título y descripción ya bastan para enlazar; el push y el repaso traen los mensajes.
          console.error('[github] sin commits del PR', repo.id, error.message);
        }
      }
      for (const reverted of pr.merged_at ? pullRequestReverts(repo, pr) : []) {
        let sha = null;
        if (github) {
          try {
            sha = (await github.get(repo.github_full_name, `/pulls/${reverted}`)).merge_commit_sha;
          } catch (error) {
            console.error('[github] sin PR revertido', repo.id, error.message);
          }
        }
        sha ??= (await storedMerges()).find((row) => row.pr_number === reverted)?.commits[0];
        if (sha) revertedShas.push(sha);
      }
      await this.save(pullRequestFacts(repo, pr, { commitMessages, revertedShas }));
    }
  };
}
